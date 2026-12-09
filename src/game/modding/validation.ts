/**
 * Mod validation for mod manifests and patches.
 *
 * Validates mod bundles before they're applied to game state.
 * Invalid mods are disabled with error messages instead of corrupting state.
 */

import { MOD_ENTITY_TYPES, type ModBundle, type ModInfo, type ModPatch } from '@/types/modding';
import { MOD_API_VERSION, normalizeModBundle } from '@/utils/modding';

const supportedEntityTypes = new Set<string>(MOD_ENTITY_TYPES);
const recordEntityTypes = new Set([
  'franchiseRoleSet',
  'parodyCharacterNames',
  'franchiseCharacterDb',
  'mediaHeadlineTemplates',
  'mediaContentTemplates',
  'playerCircleDramaConfig',
  'playerCircleDramaEvent',
  'playerCircleDramaMedia',
]);
const arrayPayloadEntityTypes = new Set(['franchiseRoleSet', 'franchiseCharacterDb']);
const entityKeyFields: Record<string, string> = {
  talent: 'id',
  franchise: 'id',
  publicDomainIP: 'id',
  providerDeal: 'id',
  awardShow: 'id',
  studioProfile: 'name',
  mediaSource: 'id',
};
const fixedRecordTargets: Record<string, Set<string>> = {
  playerCircleDramaConfig: new Set(['config']),
  playerCircleDramaEvent: new Set(['circle:poach', 'circle:feud']),
  playerCircleDramaMedia: new Set(['circle:poach:pr-spin', 'circle:feud:pr-shield']),
};
const dramaConfigRanges: Record<string, [number, number]> = {
  feudChemistryThreshold: [-100, 100],
  feudChemistryExplosive: [-100, 100],
  poachLoyaltyThreshold: [0, 100],
  poachLoyaltySevere: [0, 100],
  chanceFeudMax: [0, 1],
  chancePoachMax: [0, 1],
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export interface ModValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  /** The sanitized/normalized bundle (safe to use even if some mods had issues) */
  bundle: ModBundle;
}

/**
 * Validate a mod manifest entry.
 *
 * Intentionally forgiving: missing name/version/enabled become warnings and are filled by normalization.
 */
function validateModInfo(mod: unknown, index: number): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!mod || typeof mod !== 'object' || Array.isArray(mod)) {
    errors.push(`Mod at index ${index}: not a valid object`);
    return { valid: false, errors, warnings };
  }

  const m = mod as Partial<ModInfo>;

  if (typeof m.id !== 'string' || !m.id.trim()) {
    errors.push(`Mod at index ${index}: missing or invalid "id"`);
  }
  if (!m.name || typeof m.name !== 'string') {
    warnings.push(`Mod "${m.id ?? `#${index}`}" is missing "name" — defaulted`);
  }
  if (!m.version || typeof m.version !== 'string') {
    warnings.push(`Mod "${m.id ?? `#${index}`}" is missing "version" — defaulted`);
  }
  if (typeof m.enabled !== 'boolean') {
    warnings.push(`Mod "${m.id ?? `#${index}`}" is missing "enabled" — defaulted to true`);
  }
  if (m.apiVersion !== undefined && (!Number.isInteger(m.apiVersion) || m.apiVersion < 1)) {
    errors.push(`Mod "${m.id ?? `#${index}`}" has an invalid "apiVersion"`);
  } else if (typeof m.apiVersion === 'number' && m.apiVersion > MOD_API_VERSION) {
    errors.push(`Mod "${m.id ?? `#${index}`}" requires unsupported mod API version ${m.apiVersion}`);
  }
  for (const field of ['dependencies', 'conflicts'] as const) {
    const values = m[field];
    if (values !== undefined && (!Array.isArray(values) || values.some((value) => typeof value !== 'string' || !value.trim()))) {
      errors.push(`Mod "${m.id ?? `#${index}`}" has an invalid "${field}" list`);
    }
    if (Array.isArray(values) && typeof m.id === 'string' && values.some((value) => value === m.id)) {
      errors.push(`Mod "${m.id}" cannot list itself in "${field}"`);
    }
  }
  if (m.priority !== undefined && (typeof m.priority !== 'number' || !Number.isFinite(m.priority))) {
    errors.push(`Mod "${m.id ?? `#${index}`}" has an invalid "priority"`);
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Validate a mod patch entry.
 *
 * Also forgiving: missing "id" is a warning (normalization will generate one).
 */
function validatePatch(patch: unknown, index: number): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    errors.push(`Patch at index ${index}: not a valid object`);
    return { valid: false, errors, warnings };
  }

  const p = patch as Partial<ModPatch>;

  if (typeof p.id !== 'string' || !p.id.trim()) {
    warnings.push(`Patch at index ${index}: missing "id" — will be generated`);
  }
  if (typeof p.modId !== 'string' || !p.modId.trim()) {
    errors.push(`Patch at index ${index}: missing "modId"`);
  }
  if (typeof p.entityType !== 'string' || !p.entityType.trim()) {
    errors.push(`Patch at index ${index}: missing "entityType"`);
  } else if (!supportedEntityTypes.has(p.entityType.trim())) {
    errors.push(`Patch at index ${index}: unsupported entity type "${p.entityType}"`);
  }
  if (!p.op || !['insert', 'update', 'delete'].includes(p.op)) {
    errors.push(`Patch at index ${index}: invalid "op" (must be insert|update|delete)`);
  }
  if (
    (p.op === 'update' || p.op === 'delete' || (p.op === 'insert' && recordEntityTypes.has(p.entityType ?? ''))) &&
    (typeof p.target !== 'string' || !p.target.trim())
  ) {
    errors.push(`Patch at index ${index}: "${p.op}" requires a "target"`);
  }
  const knownTargets = fixedRecordTargets[p.entityType ?? ''];
  if (knownTargets && typeof p.target === 'string' && !knownTargets.has(p.target.trim())) {
    errors.push(`Patch at index ${index}: unknown target "${p.target}" for "${p.entityType}"`);
  }
  if (p.op === 'insert' || p.op === 'update') {
    const payload = p.payload;
    const isRecordEntity = recordEntityTypes.has(p.entityType ?? '');
    const allowsArrayPayload = arrayPayloadEntityTypes.has(p.entityType ?? '');
    const isObjectPayload = isPlainRecord(payload);
    const isArrayPayload = Array.isArray(payload);
    if (!isObjectPayload && !(allowsArrayPayload && isArrayPayload)) {
      errors.push(
        `Patch at index ${index}: "${p.op}" requires a ${allowsArrayPayload ? 'valid object or array' : 'valid object'} "payload"`
      );
    } else if (p.op === 'insert' && !isRecordEntity) {
      const keyField = entityKeyFields[p.entityType ?? ''];
      if (keyField) {
        const key = (payload as Record<string, unknown>)[keyField];
        if (typeof key !== 'string' || !key.trim()) {
          errors.push(`Patch at index ${index}: insert payload for "${p.entityType}" requires a "${keyField}"`);
        }
      }
    }
    if (p.entityType === 'playerCircleDramaConfig' && isPlainRecord(payload)) {
      for (const [key, value] of Object.entries(payload)) {
        const range = dramaConfigRanges[key];
        if (!range) {
          errors.push(`Patch at index ${index}: unknown player-circle drama config field "${key}"`);
        } else if (typeof value !== 'number' || !Number.isFinite(value) || value < range[0] || value > range[1]) {
          errors.push(`Patch at index ${index}: "${key}" must be between ${range[0]} and ${range[1]}`);
        }
      }
    }
    if (p.entityType === 'playerCircleDramaEvent' && isPlainRecord(payload)) {
      for (const key of ['title', 'description']) {
        if (key in payload && typeof payload[key] !== 'string') {
          errors.push(`Patch at index ${index}: player-circle drama event "${key}" must be a string`);
        }
      }
    }
    if (p.entityType === 'playerCircleDramaMedia' && isPlainRecord(payload)) {
      for (const key of ['headline', 'content']) {
        if (key in payload && typeof payload[key] !== 'string') {
          errors.push(`Patch at index ${index}: player-circle drama media "${key}" must be a string`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Validate a complete mod bundle.
 * Returns a sanitized bundle with invalid entries removed.
 */
export function validateModBundle(raw: unknown): ModValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push('Database bundle must be a JSON object');
  }

  // Normalize first to guarantee a safe bundle shape for consumers.
  const bundle = normalizeModBundle(raw);

  // Validate raw entries (so we can report useful errors even if normalization drops them).
  const rawCandidate = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  if (rawCandidate.version != null && rawCandidate.version !== 1) {
    errors.push(`Unsupported database bundle version "${String(rawCandidate.version)}"`);
  }
  if (rawCandidate.mods !== undefined && !Array.isArray(rawCandidate.mods)) {
    errors.push('Database "mods" must be an array');
  }
  if (rawCandidate.patches !== undefined && !Array.isArray(rawCandidate.patches)) {
    errors.push('Database "patches" must be an array');
  }
  const rawMods: unknown[] = Array.isArray(rawCandidate.mods) ? rawCandidate.mods : [];
  const rawPatches: unknown[] = Array.isArray(rawCandidate.patches) ? rawCandidate.patches : [];

  const rawModIds = new Set<string>();
  for (let i = 0; i < rawMods.length; i++) {
    const result = validateModInfo(rawMods[i], i);
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    if (rawMods[i] && typeof rawMods[i] === 'object' && !Array.isArray(rawMods[i])) {
      const id = (rawMods[i] as Partial<ModInfo>).id;
      if (typeof id === 'string' && id.trim()) {
        const normalizedId = id.trim();
        if (rawModIds.has(normalizedId)) warnings.push(`Duplicate mod id "${normalizedId}" — later entry wins`);
        rawModIds.add(normalizedId);
      }
    }
  }

  const seenRawPatchIds = new Set<string>();
  for (let i = 0; i < rawPatches.length; i++) {
    const result = validatePatch(rawPatches[i], i);
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    if (
      rawPatches[i] &&
      typeof rawPatches[i] === 'object' &&
      typeof (rawPatches[i] as Partial<ModPatch>).id === 'string'
    ) {
      const id = (rawPatches[i] as Partial<ModPatch>).id as string;
      if (seenRawPatchIds.has(id)) warnings.push(`Duplicate patch id "${id}" — later entry will be renamed`);
      seenRawPatchIds.add(id);
    }
  }

  // Build a valid mod id set based on the normalized mods list.
  const validModIds = new Set<string>();
  for (let i = 0; i < bundle.mods.length; i++) {
    const result = validateModInfo(bundle.mods[i], i);
    if (result.valid) {
      validModIds.add(bundle.mods[i].id);
    } else {
      errors.push(...result.errors);
    }
  }

  // Filter out patches referencing unknown mods.
  const validPatches: ModPatch[] = [];
  for (let i = 0; i < bundle.patches.length; i++) {
    const result = validatePatch(bundle.patches[i], i);
    if (!result.valid) {
      // Errors/warnings for this entry were already emitted from the raw validation pass.
      continue;
    }
    if (!validModIds.has(bundle.patches[i].modId)) {
      warnings.push(`Patch "${bundle.patches[i].id}" references unknown mod "${bundle.patches[i].modId}" — skipped`);
      continue;
    }
    validPatches.push(bundle.patches[i]);
  }

  const modById = new Map(bundle.mods.map((mod) => [mod.id, mod]));
  const activeMods = bundle.mods.filter((mod) => mod.enabled);
  for (const mod of bundle.mods) {
    for (const dependencyId of mod.dependencies ?? []) {
      const dependency = modById.get(dependencyId);
      if (!dependency) {
        warnings.push(`Mod "${mod.id}" depends on missing mod "${dependencyId}"`);
      } else if (mod.enabled && !dependency.enabled) {
        warnings.push(`Mod "${mod.id}" depends on disabled mod "${dependencyId}"`);
      }
    }
  }
  const reportedConflicts = new Set<string>();
  for (const mod of activeMods) {
    for (const conflictId of mod.conflicts ?? []) {
      const conflict = modById.get(conflictId);
      const pair = [mod.id, conflictId].sort().join('\u0000');
      if (conflict?.enabled && !reportedConflicts.has(pair)) {
        warnings.push(`Enabled mods "${mod.id}" and "${conflictId}" conflict; higher priority wins`);
        reportedConflicts.add(pair);
      }
    }
  }

  const sanitized: ModBundle = {
    ...bundle,
    mods: bundle.mods.filter((m) => validModIds.has(m.id)),
    patches: validPatches,
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    bundle: sanitized,
  };
}

/**
 * Apply validated mods to game state.
 * Centralizes all mod application in one place.
 */
export { applyPatchesByKey, getPatchesForEntity } from '@/utils/modding';
