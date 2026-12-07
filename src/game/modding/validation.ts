/**
 * Mod validation for mod manifests and patches.
 *
 * Validates mod bundles before they're applied to game state.
 * Invalid mods are disabled with error messages instead of corrupting state.
 */

import { MOD_ENTITY_TYPES, type ModBundle, type ModInfo, type ModPatch } from '@/types/modding';
import { normalizeModBundle } from '@/utils/modding';

const supportedEntityTypes = new Set<string>(MOD_ENTITY_TYPES);
const recordEntityTypes = new Set([
  'franchiseRoleSet',
  'parodyCharacterNames',
  'franchiseCharacterDb',
  'mediaHeadlineTemplates',
  'mediaContentTemplates',
]);
const entityKeyFields: Record<string, string> = {
  talent: 'id',
  franchise: 'id',
  publicDomainIP: 'id',
  providerDeal: 'id',
  awardShow: 'id',
  studioProfile: 'name',
  mediaSource: 'id',
};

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
  } else if (!supportedEntityTypes.has(p.entityType)) {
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
  if (p.op === 'insert' || p.op === 'update') {
    const payload = p.payload;
    const isRecordEntity = recordEntityTypes.has(p.entityType ?? '');
    const isObjectPayload = !!payload && typeof payload === 'object' && !Array.isArray(payload);
    const isArrayPayload = Array.isArray(payload);
    if (!isObjectPayload && !(isRecordEntity && isArrayPayload)) {
      errors.push(
        `Patch at index ${index}: "${p.op}" requires a ${isRecordEntity ? 'valid object or array' : 'valid object'} "payload"`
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

  for (let i = 0; i < rawMods.length; i++) {
    const result = validateModInfo(rawMods[i], i);
    errors.push(...result.errors);
    warnings.push(...result.warnings);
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

  // Check for duplicate mod ids
  const seenIds = new Set<string>();
  for (const mod of bundle.mods) {
    if (seenIds.has(mod.id)) {
      warnings.push(`Duplicate mod id "${mod.id}" — later entry wins`);
    }
    seenIds.add(mod.id);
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
