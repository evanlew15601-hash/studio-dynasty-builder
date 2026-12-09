import { describe, expect, it } from 'vitest';
import type { StorageLike } from '@/utils/moddingStore';
import {
  clearModBundle,
  getActiveModSlot,
  getModSlotLabel,
  listModSlots,
  loadModBundleSlot,
  saveModBundleToSlot,
  setActiveModSlot,
} from '@/utils/moddingStore';
import type { ModBundle } from '@/types/modding';
import { getWorldFranchiseCatalog } from '@/data/FranchiseCatalog';
import { applyPatchesByKey, getPatchesForEntity } from '@/utils/modding';

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  setCalls: Array<{ key: string; value: string }> = [];
  removeCalls: string[] = [];

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
    this.setCalls.push({ key, value });
  }

  removeItem(key: string): void {
    this.map.delete(key);
    this.removeCalls.push(key);
  }
}

const BUNDLE: ModBundle = {
  version: 1,
  mods: [{ id: 'm1', name: 'm1', version: '1.0.0', enabled: true, priority: 0 }],
  patches: [],
};

describe('moddingStore slots (default read-only)', () => {
  it('does not persist writes to the default slot', () => {
    const store = new MemoryStorage();

    saveModBundleToSlot('default', BUNDLE, store);

    expect(store.setCalls.length).toBe(0);
    expect(store.getItem('studio-magnate-mod-bundle-v1')).toBeNull();
  });

  it('persists writes to non-default slots', () => {
    const store = new MemoryStorage();

    saveModBundleToSlot('my-slot', BUNDLE, store);

    expect(store.setCalls.length).toBeGreaterThan(0);
    expect(store.getItem('studio-magnate-mod-bundle-v1:my-slot')).toBeTypeOf('string');
  });

  it('allows edits to the real-world gift bundle and reloads them', () => {
    const store = new MemoryStorage();

    const builtInBundle = loadModBundleSlot('real-world-film-industry', store);
    expect(builtInBundle.patches.length).toBeGreaterThanOrEqual(380);
    const franchisePatch = builtInBundle.patches.find((patch) => patch.entityType === 'franchise');
    expect(franchisePatch).toBeDefined();
    if (!franchisePatch) return;

    const target = (franchisePatch.payload as { id: string }).id;
    const editPatch = {
      id: `franchise:${franchisePatch.modId}:${target}`,
      modId: franchisePatch.modId,
      entityType: 'franchise',
      op: 'update',
      target,
      payload: { title: 'Edited Franchise Title' },
    } as const;
    const editedBundle: ModBundle = {
      ...builtInBundle,
      patches: [...builtInBundle.patches, editPatch],
    };

    saveModBundleToSlot('real-world-film-industry', editedBundle, store);

    const reloaded = loadModBundleSlot('real-world-film-industry', store);
    const effectiveFranchises = applyPatchesByKey(
      getWorldFranchiseCatalog(999),
      getPatchesForEntity(reloaded, 'franchise'),
      (franchise) => franchise.id
    );
    expect(effectiveFranchises).toHaveLength(51);
    expect(effectiveFranchises.find((franchise) => franchise.id === target)?.title).toBe('Edited Franchise Title');
    expect(effectiveFranchises.some((franchise) => franchise.title === 'Starlight Rebellion')).toBe(false);

    const resetBundle = {
      ...reloaded,
      patches: reloaded.patches.filter((patch) => patch.id !== editPatch.id),
    };
    saveModBundleToSlot('real-world-film-industry', resetBundle, store);
    const reset = loadModBundleSlot('real-world-film-industry', store);
    const resetFranchise = applyPatchesByKey(
      getWorldFranchiseCatalog(999),
      getPatchesForEntity(reset, 'franchise'),
      (franchise) => franchise.id
    ).find((franchise) => franchise.id === target);
    expect(resetFranchise?.title).toBe((franchisePatch.payload as { title: string }).title);
  });

  it('updates stale built-in data while preserving saved franchise edits', () => {
    const store = new MemoryStorage();
    const currentBundle = loadModBundleSlot('real-world-film-industry', store);
    const franchisePatch = currentBundle.patches.find((patch) => patch.entityType === 'franchise');
    expect(franchisePatch).toBeDefined();
    if (!franchisePatch) return;

    const target = (franchisePatch.payload as { id: string }).id;
    const oldDeceasedTalentPatch = {
      id: 'talent-marlon-brando',
      modId: 'real-world-film-industry',
      entityType: 'talent',
      op: 'insert',
      payload: { id: 'real-marlon-brando', name: 'Marlon Brando', type: 'actor', contractStatus: 'retired' },
    } as const;
    const oldInactiveTalentPatch = {
      id: 'talent-jack-nicholson',
      modId: 'real-world-film-industry',
      entityType: 'talent',
      op: 'insert',
      payload: { id: 'real-jack-nicholson', name: 'Jack Nicholson', type: 'actor', contractStatus: 'available' },
    } as const;
    const franchiseEditPatch = {
      id: `franchise:real-world-film-industry:${target}`,
      modId: 'real-world-film-industry',
      entityType: 'franchise',
      op: 'update',
      target,
      payload: { title: 'User Franchise Edit' },
    } as const;
    const staleBundle: ModBundle = {
      ...currentBundle,
      mods: currentBundle.mods.map((mod) => ({ ...mod, version: '1.2.0' })),
      patches: [
        ...currentBundle.patches.filter((patch) => patch.entityType !== 'mediaSource'),
        oldDeceasedTalentPatch,
        oldInactiveTalentPatch,
        franchiseEditPatch,
      ],
    };
    store.setItem(
      'studio-magnate-mod-bundle-v1:real-world-film-industry',
      JSON.stringify(staleBundle)
    );

    const migrated = loadModBundleSlot('real-world-film-industry', store);
    expect(migrated.mods[0]?.version).toBe('1.9.0');
    expect(migrated.patches.filter((patch) => patch.entityType === 'mediaSource')).toHaveLength(12);
    expect(migrated.patches.some((patch) =>
      patch.entityType === 'talent' && (patch.payload as { id?: string }).id === 'real-marlon-brando'
    )).toBe(false);
    expect(migrated.patches.some((patch) =>
      patch.entityType === 'talent' && (patch.payload as { id?: string }).id === 'real-jack-nicholson'
    )).toBe(false);
    expect(migrated.patches.some((patch) => patch.id === franchisePatch.id)).toBe(true);
    const migratedFranchises = applyPatchesByKey(
      getWorldFranchiseCatalog(999),
      getPatchesForEntity(migrated, 'franchise'),
      (franchise) => franchise.id
    );
    expect(migratedFranchises.find((franchise) => franchise.id === target)?.title).toBe('User Franchise Edit');
    expect(migrated.patches.some((patch) => patch.id === franchiseEditPatch.id)).toBe(true);
    expect(migratedFranchises.some((franchise) => franchise.title === 'Starlight Rebellion')).toBe(false);
    expect(migratedFranchises.some((franchise) => franchise.id === target)).toBe(true);
    expect(migratedFranchises.find((franchise) => franchise.id === target)).toMatchObject({
      title: 'User Franchise Edit',
    });
  });

  it('does not clear the default slot', () => {
    const store = new MemoryStorage();

    // Simulate an existing old default save (from a previous version)
    store.setItem('studio-magnate-mod-bundle-v1', JSON.stringify(BUNDLE));
    setActiveModSlot('default', store);

    clearModBundle(store);

    expect(store.removeCalls.length).toBe(0);
    expect(store.getItem('studio-magnate-mod-bundle-v1')).toBeTypeOf('string');
  });

  it('provides the real-world mod as a separate pre-installed database', () => {
    const store = new MemoryStorage();

    expect(listModSlots(store)).toContain('real-world-film-industry');
    expect(getModSlotLabel('real-world-film-industry')).toBe('Real-World Film Industry (Gift)');

    const defaultBundle = loadModBundleSlot('default', store);
    expect(defaultBundle).toEqual({ version: 1, mods: [], patches: [] });
    expect(getActiveModSlot(store)).toBe('default');

    const giftBundle = loadModBundleSlot('real-world-film-industry', store);
    expect(giftBundle.mods.some((mod) => mod.id === 'real-world-film-industry' && mod.enabled)).toBe(true);
    expect(giftBundle.patches.some((patch) => patch.entityType === 'talent')).toBe(true);

    saveModBundleToSlot('existing-database', BUNDLE, store);
    const existingBundle = loadModBundleSlot('existing-database', store);
    expect(existingBundle).toEqual(BUNDLE);
  });

  it('sanitizes invalid mod bundle payloads on load', () => {
    const store = new MemoryStorage();

    store.setItem(
      'studio-magnate-mod-bundle-v1:my-slot',
      JSON.stringify({
        version: 1,
        mods: [{ id: 123 }],
        patches: [{ id: 'p1', modId: 'm1', entityType: 'providerDeal' }],
      })
    );

    const loaded = loadModBundleSlot('my-slot', store);

    expect(loaded).toEqual({ version: 1, mods: [], patches: [] });
  });
});
