import type { ModBundle, ModInfo, ModPatch } from '@/types/modding';

export const MOD_BUNDLE_VERSION = 1 as const;
export const MOD_API_VERSION = 1 as const;
const REAL_WORLD_FILM_MOD_ID = 'real-world-film-industry';

export function hasRealWorldFilmMod(bundle: ModBundle): boolean {
  return bundle.mods.some((mod) => mod.id === REAL_WORLD_FILM_MOD_ID && mod.enabled);
}

function isRealWorldFilmDatabase(patches: ModPatch[]): boolean {
  return patches.some((patch) => patch.modId === REAL_WORLD_FILM_MOD_ID);
}

export function createEmptyModBundle(): ModBundle {
  return { version: MOD_BUNDLE_VERSION, mods: [], patches: [] };
}

function normalizeModInfo(input: unknown): ModInfo | null {
  if (!input || typeof input !== 'object') return null;

  const m = input as Partial<ModInfo>;
  if (typeof m.id !== 'string' || !m.id.trim()) return null;

  const id = m.id.trim();

  return {
    id,
    name: typeof m.name === 'string' && m.name.trim() ? m.name : id,
    version: typeof m.version === 'string' && m.version.trim() ? m.version : '1.0.0',
    author: typeof m.author === 'string' && m.author.trim() ? m.author : undefined,
    description: typeof m.description === 'string' && m.description.trim() ? m.description : undefined,
    enabled: typeof m.enabled === 'boolean' ? m.enabled : true,
    apiVersion: typeof m.apiVersion === 'number' && Number.isInteger(m.apiVersion) ? m.apiVersion : undefined,
    dependencies: normalizeStringList(m.dependencies),
    conflicts: normalizeStringList(m.conflicts),
    priority: typeof m.priority === 'number' && Number.isFinite(m.priority) ? m.priority : undefined,
  };
}

function normalizeStringList(input: unknown): string[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const values = Array.from(new Set(input
    .filter((value): value is string => typeof value === 'string' && !!value.trim())
    .map((value) => value.trim())));
  return values.length ? values : undefined;
}

function normalizePatch(input: unknown): Omit<ModPatch, 'id'> & { id?: string } | null {
  if (!input || typeof input !== 'object') return null;

  const p = input as Partial<ModPatch>;
  if (typeof p.modId !== 'string' || !p.modId.trim()) return null;
  if (typeof p.entityType !== 'string' || !p.entityType.trim()) return null;
  if (!p.op || !['insert', 'update', 'delete'].includes(p.op)) return null;

  const target = typeof p.target === 'string' && p.target.trim() ? p.target.trim() : undefined;
  if ((p.op === 'update' || p.op === 'delete') && !target) return null;

  return {
    id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : undefined,
    modId: p.modId.trim(),
    entityType: p.entityType.trim(),
    op: p.op,
    target,
    payload: p.payload,
  };
}

export function normalizeModBundle(input: unknown): ModBundle {
  const empty = createEmptyModBundle();
  if (!input || typeof input !== 'object') return empty;

  const candidate = input as Partial<ModBundle>;

  // Treat missing version as v1 to reduce friction for hand-written mods.
  if (candidate.version !== MOD_BUNDLE_VERSION && candidate.version != null) return empty;

  const modsInput = Array.isArray(candidate.mods) ? candidate.mods : [];
  const patchesInput = Array.isArray(candidate.patches) ? candidate.patches : [];

  const normalizedMods = modsInput.map(normalizeModInfo).filter((m): m is ModInfo => !!m);
  const modsById = new Map<string, ModInfo>();
  for (const mod of normalizedMods) {
    modsById.set(mod.id, mod);
  }
  const mods = Array.from(modsById.values());

  const usedPatchIds = new Set<string>();
  const patches = patchesInput
    .map(normalizePatch)
    .filter((p): p is Omit<ModPatch, 'id'> & { id?: string } => !!p)
    .map((p, idx) => {
      let id = p.id;
      if (id && usedPatchIds.has(id)) id = undefined;

      if (!id) {
        let suffix = 1;
        do {
          id = `p-${idx + 1}-${suffix}`;
          suffix++;
        } while (usedPatchIds.has(id));
      }

      usedPatchIds.add(id);
      const { id: _id, ...rest } = p;
      return { id, ...rest };
    });

  // If no valid mods were provided, infer a mod list from patches so the bundle still works.
  if (mods.length === 0 && patches.length > 0) {
    const inferredMods: ModInfo[] = [];
    const seen = new Set<string>();

    for (const patch of patches) {
      if (seen.has(patch.modId)) continue;
      seen.add(patch.modId);
      inferredMods.push({ id: patch.modId, name: patch.modId, version: '1.0.0', enabled: true, priority: 0 });
    }

    return { version: MOD_BUNDLE_VERSION, mods: inferredMods, patches };
  }

  return { version: MOD_BUNDLE_VERSION, mods, patches };
}

export function createModPackage(bundle: ModBundle, modId: string): ModBundle | null {
  const mod = bundle.mods.find((entry) => entry.id === modId);
  if (!mod) return null;

  return {
    version: MOD_BUNDLE_VERSION,
    mods: [mod],
    patches: bundle.patches.filter((patch) => patch.modId === modId),
  };
}

export function mergeModPackage(bundle: ModBundle, modPackage: ModBundle): ModBundle {
  const packageModIds = new Set(modPackage.mods.map((mod) => mod.id));
  return normalizeModBundle({
    version: MOD_BUNDLE_VERSION,
    mods: [
      ...bundle.mods.filter((mod) => !packageModIds.has(mod.id)),
      ...modPackage.mods,
    ],
    patches: [
      ...bundle.patches.filter((patch) => !packageModIds.has(patch.modId)),
      ...modPackage.patches,
    ],
  });
}

export interface ModLoadDiagnostic {
  mod: ModInfo;
  loaded: boolean;
  reason?: string;
}

export function getModLoadDiagnostics(bundle: ModBundle): ModLoadDiagnostic[] {
  const allMods = (bundle.mods || []).filter((mod): mod is ModInfo => !!mod);
  const compareMods = (a: ModInfo, b: ModInfo) =>
    (a.priority ?? 0) - (b.priority ?? 0) || a.id.localeCompare(b.id);
  const enabled = allMods.filter((mod) => mod.enabled).slice().sort(compareMods);
  const allById = new Map(allMods.map((mod) => [mod.id, mod]));
  const skippedReasons = new Map<string, string>();

  for (const mod of allMods) {
    if (!mod.enabled) skippedReasons.set(mod.id, 'disabled');
  }

  const conflictWinners: ModInfo[] = [];
  for (const mod of [...enabled].reverse()) {
    const winner = conflictWinners.find((candidate) =>
      mod.conflicts?.includes(candidate.id) || candidate.conflicts?.includes(mod.id)
    );
    if (winner) {
      skippedReasons.set(mod.id, `conflicts with "${winner.id}"`);
    } else {
      conflictWinners.push(mod);
    }
  }
  const conflictFreeIds = new Set(conflictWinners.map((mod) => mod.id));
  const candidates = enabled.filter((mod) => conflictFreeIds.has(mod.id));
  const candidateById = new Map(candidates.map((mod) => [mod.id, mod]));
  const states = new Map<string, 'visiting' | 'resolved' | 'rejected'>();
  const accepted = new Set<string>();

  const resolveDependencies = (mod: ModInfo): boolean => {
    const state = states.get(mod.id);
    if (state === 'resolved') return true;
    if (state === 'rejected') return false;
    if (state === 'visiting') {
      skippedReasons.set(mod.id, 'dependency cycle');
      return false;
    }

    states.set(mod.id, 'visiting');
    for (const dependencyId of mod.dependencies ?? []) {
      const dependency = candidateById.get(dependencyId);
      if (!dependency) {
        const installedDependency = allById.get(dependencyId);
        const dependencyReason = skippedReasons.get(dependencyId);
        const reason = !installedDependency
          ? 'missing'
          : !installedDependency.enabled
            ? 'disabled'
            : dependencyReason
              ? `unavailable (${dependencyReason})`
              : 'unavailable';
        skippedReasons.set(mod.id, `depends on ${reason} mod "${dependencyId}"`);
        states.set(mod.id, 'rejected');
        return false;
      }
      if (!resolveDependencies(dependency)) {
        const dependencyReason = skippedReasons.get(dependencyId);
        if (!skippedReasons.has(mod.id)) {
          skippedReasons.set(
            mod.id,
            `depends on unavailable mod "${dependencyId}"${dependencyReason ? ` (${dependencyReason})` : ''}`
          );
        }
        states.set(mod.id, 'rejected');
        return false;
      }
    }

    states.set(mod.id, 'resolved');
    accepted.add(mod.id);
    return true;
  };

  for (const mod of candidates) resolveDependencies(mod);

  const ordered: ModInfo[] = [];
  const emitted = new Set<string>();
  const emitWithDependencies = (mod: ModInfo): void => {
    if (emitted.has(mod.id) || !accepted.has(mod.id)) return;
    for (const dependencyId of mod.dependencies ?? []) {
      const dependency = candidateById.get(dependencyId);
      if (dependency) emitWithDependencies(dependency);
    }
    emitted.add(mod.id);
    ordered.push(mod);
  };

  for (const mod of candidates) emitWithDependencies(mod);
  const loadedIds = new Set(ordered.map((mod) => mod.id));
  const toDiagnostic = (mod: ModInfo): ModLoadDiagnostic => ({
    mod,
    loaded: loadedIds.has(mod.id),
    reason: loadedIds.has(mod.id) ? undefined : skippedReasons.get(mod.id) ?? 'not loadable',
  });
  return [
    ...ordered.map(toDiagnostic),
    ...allMods
      .filter((mod) => !loadedIds.has(mod.id))
      .slice()
      .sort(compareMods)
      .map(toDiagnostic),
  ];
}

export function getEnabledModsSorted(bundle: ModBundle): ModInfo[] {
  return getModLoadDiagnostics(bundle)
    .filter((diagnostic) => diagnostic.loaded)
    .map((diagnostic) => diagnostic.mod);
}

export function getPatchesForEntity(bundle: ModBundle, entityType: string): ModPatch[] {
  const enabledMods = getEnabledModsSorted(bundle);
  const enabledIds = new Set(enabledMods.map((m) => m.id));
  const modOrder = new Map<string, number>();
  enabledMods.forEach((m, idx) => modOrder.set(m.id, idx));

  return (bundle.patches || [])
    .filter((p) => !!p && p.entityType === entityType && enabledIds.has(p.modId))
    .slice()
    .sort((a, b) => {
      const ma = modOrder.get(a.modId) ?? 0;
      const mb = modOrder.get(b.modId) ?? 0;
      return ma - mb;
    });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function deepMerge<T>(base: T, patch: unknown): T {
  if (patch === undefined) return base;
  if (Array.isArray(patch)) return patch as T;

  if (!isPlainObject(base) || !isPlainObject(patch)) {
    return patch as T;
  }

  const result: Record<string, unknown> = { ...(base as any) };
  for (const [k, v] of Object.entries(patch)) {
    // Treat null as an explicit deletion marker in patch payloads.
    if (v === null) {
      if (k in result) delete (result as any)[k];
      continue;
    }

    const prev = (result as any)[k];
    if (Array.isArray(v)) {
      (result as any)[k] = v;
    } else if (isPlainObject(v) && isPlainObject(prev)) {
      (result as any)[k] = deepMerge(prev, v);
    } else {
      (result as any)[k] = v;
    }
  }

  return result as T;
}

export function applyPatchesByKey<T>(
  base: T[],
  patches: ModPatch[],
  getKey: (item: T) => string
): T[] {
  if (!patches.length) return base;

  let next = isRealWorldFilmDatabase(patches) ? [] : base.slice();

  for (const patch of patches) {
    if (patch.op === 'delete') {
      if (!patch.target) continue;
      next = next.filter((item) => getKey(item) !== patch.target);
      continue;
    }

    if (patch.op === 'insert') {
      const incoming = patch.payload as T | undefined;
      if (!incoming) continue;

      const key = getKey(incoming);
      const idx = next.findIndex((item) => getKey(item) === key);
      if (idx === -1) {
        next = [...next, incoming];
      } else {
        const merged = deepMerge(next[idx], incoming);
        const copy = next.slice();
        copy[idx] = merged;
        next = copy;
      }
      continue;
    }

    if (patch.op === 'update') {
      if (!patch.target) continue;
      const idx = next.findIndex((item) => getKey(item) === patch.target);
      if (idx === -1) continue;

      const merged = deepMerge(next[idx], patch.payload);
      const copy = next.slice();
      copy[idx] = merged;
      next = copy;
      continue;
    }
  }

  return next;
}

export function applyPatchesToRecord<T>(base: Record<string, T>, patches: ModPatch[]): Record<string, T> {
  if (!patches.length) return base;

  let next: Record<string, T> = isRealWorldFilmDatabase(patches) ? {} : { ...base };

  for (const patch of patches) {
    const key = patch.target;
    if (!key) continue;

    if (patch.op === 'delete') {
      if (key in next) {
        next = { ...next };
        delete next[key];
      }
      continue;
    }

    if (patch.op === 'insert' || patch.op === 'update') {
      const value = patch.payload as T | undefined;
      if (value === undefined) continue;

      if (key in next) {
        next = { ...next, [key]: deepMerge(next[key], value) };
      } else {
        next = { ...next, [key]: value };
      }
      continue;
    }
  }

  return next;
}
