import type { ModBundle } from '@/types/modding';
import { validateModBundle } from '@/game/modding/validation';
import { createEmptyModBundle } from '@/utils/modding';
import realWorldFilmIndustryMod from '../../examples/real-world-film-industry.mod.json';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

const STORAGE_KEY = 'studio-magnate-mod-bundle-v1';
const ACTIVE_SLOT_KEY = 'studio-magnate-mod-active-slot-v1';
const SLOTS_KEY = 'studio-magnate-mod-slots-v1';

const DEFAULT_SLOT = 'default';
export const REAL_WORLD_FILM_DATABASE_SLOT = 'real-world-film-industry';
const REAL_WORLD_FILM_MOD_ID = 'real-world-film-industry';

const keyForSlot = (slotId: string) => (slotId === DEFAULT_SLOT ? STORAGE_KEY : `${STORAGE_KEY}:${slotId}`);

const builtInModValidation = validateModBundle(realWorldFilmIndustryMod);
if (!builtInModValidation.valid) {
  throw new Error(`Built-in Real-World Film Industry mod is invalid: ${builtInModValidation.errors.join('; ')}`);
}
const BUILT_IN_MOD_BUNDLE = builtInModValidation.bundle;

export function getBuiltInRealWorldFilmBundle(): ModBundle {
  return BUILT_IN_MOD_BUNDLE;
}

const replacedTalentIds = new Set([
  'real-marlon-brando',
  'real-humphrey-bogart',
  'real-james-stewart',
  'real-katharine-hepburn',
  'real-audrey-hepburn',
  'real-sidney-poitier',
  'real-carrie-fisher',
  'real-jack-nicholson',
  'real-daniel-day-lewis',
  'real-stanley-kubrick',
  'real-alfred-hitchcock',
  'real-akira-kurosawa',
  'real-ingmar-bergman',
  'real-federico-fellini',
  'real-satyajit-ray',
  'real-jean-luc-godard',
  'real-yasujiro-ozu',
]);

function mergeUpdatedBuiltInBundle(storedBundle: ModBundle): ModBundle {
  const builtInMod = BUILT_IN_MOD_BUNDLE.mods.find((mod) => mod.id === REAL_WORLD_FILM_MOD_ID);
  const storedMod = storedBundle.mods.find((mod) => mod.id === REAL_WORLD_FILM_MOD_ID);
  if (!builtInMod || !storedMod || storedMod.version === builtInMod.version) return storedBundle;

  const patchesById = new Map(
    BUILT_IN_MOD_BUNDLE.patches.map((patch) => [patch.id, patch])
  );
  for (const patch of storedBundle.patches) {
    if (patch.modId === REAL_WORLD_FILM_MOD_ID && patch.entityType === 'talent') {
      const payload = patch.payload && typeof patch.payload === 'object' && !Array.isArray(patch.payload)
        ? patch.payload as Record<string, unknown>
        : undefined;
      const talentId = String(patch.target ?? payload?.id ?? '');
      if (replacedTalentIds.has(talentId)) continue;
    }
    patchesById.set(patch.id, patch);
  }

  const modsById = new Map(BUILT_IN_MOD_BUNDLE.mods.map((mod) => [mod.id, mod]));
  for (const mod of storedBundle.mods) {
    const baseMod = modsById.get(mod.id);
    modsById.set(mod.id, baseMod
      ? { ...mod, ...baseMod, enabled: mod.enabled, priority: mod.priority }
      : mod);
  }

  return {
    version: BUILT_IN_MOD_BUNDLE.version,
    mods: Array.from(modsById.values()),
    patches: Array.from(patchesById.values()),
  };
}

let cached: ModBundle | null = null;
let cachedSlot: string | null = null;

export function getModSlotLabel(slotId: string): string {
  return slotId === REAL_WORLD_FILM_DATABASE_SLOT ? 'Real-World Film Industry (Gift)' : slotId;
}

export function invalidateModBundleCache(): void {
  cached = null;
  cachedSlot = null;
}

function getStore(storage?: StorageLike): StorageLike | undefined {
  return storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
}

export function listModSlots(storage?: StorageLike): string[] {
  const store = getStore(storage);
  if (!store) return [DEFAULT_SLOT, REAL_WORLD_FILM_DATABASE_SLOT];

  try {
    const raw = store.getItem(SLOTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    const slots = Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string' && !!s.trim()) : [];
    const uniq = Array.from(new Set([DEFAULT_SLOT, REAL_WORLD_FILM_DATABASE_SLOT, ...slots]));
    return uniq;
  } catch {
    return [DEFAULT_SLOT, REAL_WORLD_FILM_DATABASE_SLOT];
  }
}

function saveSlotRegistry(slots: string[], storage?: StorageLike): void {
  const store = getStore(storage);
  if (!store) return;

  try {
    store.setItem(SLOTS_KEY, JSON.stringify(Array.from(new Set([DEFAULT_SLOT, REAL_WORLD_FILM_DATABASE_SLOT, ...slots]))));
  } catch {
    // ignore storage failures (e.g., third-party iframe restrictions)
  }
}

export function getActiveModSlot(storage?: StorageLike): string {
  const store = getStore(storage);
  if (!store) return DEFAULT_SLOT;

  let slot = DEFAULT_SLOT;
  try {
    slot = store.getItem(ACTIVE_SLOT_KEY) || DEFAULT_SLOT;
  } catch {
    slot = DEFAULT_SLOT;
  }

  const normalized = slot.trim() || DEFAULT_SLOT;

  // Ensure the slot appears in the registry.
  const slots = listModSlots(store);
  if (!slots.includes(normalized)) {
    saveSlotRegistry([...slots, normalized], store);
  }

  return normalized;
}

export function setActiveModSlot(slotId: string, storage?: StorageLike): void {
  const store = getStore(storage);
  if (!store) return;

  const normalized = slotId.trim() || DEFAULT_SLOT;

  try {
    store.setItem(ACTIVE_SLOT_KEY, normalized);
  } catch {
    return;
  }

  const slots = listModSlots(store);
  if (!slots.includes(normalized)) {
    saveSlotRegistry([...slots, normalized], store);
  }

  invalidateModBundleCache();
}

export function loadModBundleSlot(slotId: string, storage?: StorageLike): ModBundle {
  const store = getStore(storage);
  if (!store) return slotId === REAL_WORLD_FILM_DATABASE_SLOT ? BUILT_IN_MOD_BUNDLE : createEmptyModBundle();

  try {
    const raw = store.getItem(keyForSlot(slotId));
    if (!raw) return slotId === REAL_WORLD_FILM_DATABASE_SLOT ? BUILT_IN_MOD_BUNDLE : createEmptyModBundle();

    const parsed = JSON.parse(raw) as unknown;

    // Normalize and validate so malformed localStorage payloads can't corrupt gameplay.
    const validated = validateModBundle(parsed);
    return slotId === REAL_WORLD_FILM_DATABASE_SLOT
      ? validateModBundle(mergeUpdatedBuiltInBundle(validated.bundle)).bundle
      : validated.bundle;
  } catch {
    return slotId === REAL_WORLD_FILM_DATABASE_SLOT ? BUILT_IN_MOD_BUNDLE : createEmptyModBundle();
  }
}

export function loadModBundle(storage?: StorageLike): ModBundle {
  const slot = getActiveModSlot(storage);
  return loadModBundleSlot(slot, storage);
}

export function getModBundle(storage?: StorageLike): ModBundle {
  const slot = getActiveModSlot(storage);
  if (cached && cachedSlot === slot) return cached;

  cached = loadModBundleSlot(slot, storage);
  cachedSlot = slot;
  return cached;
}

export function saveModBundleToSlot(slotId: string, bundle: ModBundle, storage?: StorageLike): void {
  const store = getStore(storage);
  if (!store) return;

  const normalized = slotId.trim() || DEFAULT_SLOT;

  // TEW-style: keep the default slot as a safe baseline.
  // Users should create a new slot for their custom databases.
  if (normalized === DEFAULT_SLOT) {
    return;
  }

  store.setItem(keyForSlot(normalized), JSON.stringify(bundle));

  const slots = listModSlots(store);
  if (!slots.includes(normalized)) {
    saveSlotRegistry([...slots, normalized], store);
  }

  // Keep cache coherent if saving the active slot.
  if (cachedSlot === normalized) {
    cached = bundle;
  }
}

export function saveModBundle(bundle: ModBundle, storage?: StorageLike): void {
  const slot = getActiveModSlot(storage);
  saveModBundleToSlot(slot, bundle, storage);

  // Only update cache if the slot is actually writable.
  if (slot !== DEFAULT_SLOT) {
    cached = bundle;
    cachedSlot = slot;
  }
}

export function deleteModSlot(slotId: string, storage?: StorageLike): void {
  if (slotId === REAL_WORLD_FILM_DATABASE_SLOT) return;

  const store = getStore(storage);
  if (!store) return;

  const normalized = slotId.trim();
  if (!normalized || normalized === DEFAULT_SLOT) return;

  store.removeItem?.(keyForSlot(normalized));

  const nextSlots = listModSlots(store).filter((s) => s !== normalized);
  saveSlotRegistry(nextSlots, store);

  if (getActiveModSlot(store) === normalized) {
    setActiveModSlot(DEFAULT_SLOT, store);
  }

  invalidateModBundleCache();
}

export function clearModBundle(storage?: StorageLike): void {
  const store = getStore(storage);
  if (!store) return;

  const slot = getActiveModSlot(store);
  if (slot === DEFAULT_SLOT) {
    return;
  }

  store.removeItem?.(keyForSlot(slot));

  cached = slot === REAL_WORLD_FILM_DATABASE_SLOT ? BUILT_IN_MOD_BUNDLE : createEmptyModBundle();
  cachedSlot = slot;
}
