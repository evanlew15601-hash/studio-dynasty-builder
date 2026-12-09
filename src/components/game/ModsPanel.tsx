import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PROVIDER_DEALS, type DealKind, type ProviderDealProfile, type ProviderId } from '@/data/ProviderDealsDatabase';
import { PublicDomainGenerator } from '@/data/PublicDomainGenerator';
import { getWorldFranchiseCatalog } from '@/data/FranchiseCatalog';
import { STUDIO_PROFILES, type StudioProfile } from '@/data/StudioGenerator';
import { MediaSourceGenerator } from '@/data/MediaSourceGenerator';
import { MediaContentGenerator } from '@/data/MediaContentGenerator';
import { AWARD_SHOWS, type AwardCategoryDefinition, type AwardShowDefinition, type AwardShowMedium } from '@/data/AwardsSchedule';
import { FRANCHISE_CHARACTER_DB, type FranchiseCharacterDef } from '@/data/FranchiseCharacterDB';
import { FRANCHISE_ROLE_SETS } from '@/data/RoleDatabase';
import { PARODY_CHARACTER_NAME_MAP, type ParodyCharacterNameMapEntry } from '@/data/ParodyCharacterNames';
import { generateInitialTalentPool } from '@/data/WorldGenerator';
import type { ActingSkills, DirectingSkills, Franchise, Genre, MediaSource, Project, PublicDomainIP, ScriptCharacter, TalentPerson } from '@/types/game';
import { getPlayerCircleDramaConfig, type PlayerCircleDramaConfig } from '@/game/systems/playerCircleDramaModding';
import { MOD_ENTITY_TYPES, type ModBundle, type ModInfo, type ModOp, type ModPatch } from '@/types/modding';
import { validateModBundle } from '@/game/modding/validation';
import { useToast } from '@/hooks/use-toast';
import {
  applyPatchesByKey,
  applyPatchesToRecord,
  createModPackage,
  hasRealWorldFilmMod,
  getModLoadDiagnostics,
  getPatchesForEntity,
  mergeModPackage,
  MOD_API_VERSION,
  normalizeModBundle,
} from '@/utils/modding';
import { parseCsv, toCsv } from '@/utils/csv';
import { parseFranchiseCsv, serializeFranchiseCsv } from '@/utils/franchiseCsv';
import { parseTalentCsv, serializeTalentCsv } from '@/utils/talentCsv';
import {
  isCompleteStudioProfileCsvUpdate,
  parseStudioProfileCsv,
  serializeStudioProfileCsv,
} from '@/utils/studioProfileCsv';
import { parseAwardShowCsv, serializeAwardShowCsv } from '@/utils/awardShowCsv';
import { parseProviderDealCsv, serializeProviderDealCsv } from '@/utils/providerDealCsv';
import {
  parseMediaTemplateCsv,
  serializeMediaTemplateCsv,
  type MediaTemplateCsvGroup,
} from '@/utils/mediaTemplateCsv';
import {
  parseFranchiseCharacterCsv,
  serializeFranchiseCharacterCsv,
} from '@/utils/franchiseCharacterCsv';
import { parseFranchiseRoleCsv, serializeFranchiseRoleCsv } from '@/utils/franchiseRoleCsv';
import { parseParodyNameCsv, serializeParodyNameCsv } from '@/utils/parodyNameCsv';
import {
  ACTING_SKILL_LABELS,
  DIRECTING_SKILL_LABELS,
  buildTalentSkills,
} from '@/utils/talentSkills';
import {
  clearModBundle,
  getBuiltInRealWorldFilmBundle,
  getActiveModSlot,
  getModBundle,
  getModSlotLabel,
  listModSlots,
  saveModBundle,
  setActiveModSlot,
} from '@/utils/moddingStore';
import { DatabaseManagerDialog } from './DatabaseManagerDialog';

const ENTITY_TYPES = MOD_ENTITY_TYPES;

const PROJECT_TYPES: Project['type'][] = ['feature', 'series', 'limited-series', 'documentary'];

const DEFAULT_MOD_VERSION = '1.0.0';
const PLAYER_CIRCLE_DRAMA_FIELDS: Array<{
  key: keyof PlayerCircleDramaConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'feudChemistryThreshold', label: 'Feud chemistry threshold', min: -100, max: 100, step: 1 },
  { key: 'feudChemistryExplosive', label: 'Explosive feud threshold', min: -100, max: 100, step: 1 },
  { key: 'poachLoyaltyThreshold', label: 'Poaching loyalty threshold', min: 0, max: 100, step: 1 },
  { key: 'poachLoyaltySevere', label: 'Severe poaching loyalty threshold', min: 0, max: 100, step: 1 },
  { key: 'chanceFeudMax', label: 'Maximum feud chance', min: 0, max: 1, step: 0.01 },
  { key: 'chancePoachMax', label: 'Maximum poaching chance', min: 0, max: 1, step: 0.01 },
];
const PLAYER_CIRCLE_DRAMA_EVENTS = [
  { target: 'circle:poach', label: 'Poaching rumor event' },
  { target: 'circle:feud', label: 'Production feud event' },
] as const;
const PLAYER_CIRCLE_DRAMA_MEDIA = [
  { target: 'circle:poach:pr-spin', label: 'Poaching PR response' },
  { target: 'circle:feud:pr-shield', label: 'Feud PR response' },
] as const;

type EntityType = (typeof ENTITY_TYPES)[number];

type TalentEdit = {
  id: string;
  name: string;
  type: TalentPerson['type'];
  age: number;
  gender?: TalentPerson['gender'];
  race?: TalentPerson['race'];
  nationality?: TalentPerson['nationality'];
  experience: number;
  reputation: number;
  marketValue: number;
  contractStatus: TalentPerson['contractStatus'];
  traits?: string[];
  specialties?: Genre[];
  genres: TalentPerson['genres'];
  actingSkills?: ActingSkills;
  directingSkills?: DirectingSkills;
  fame?: number;
  careerStage?: TalentPerson['careerStage'];
  careerStartYear?: number;
  archetype?: string;
  biography?: string;
};

type NameMappingRow = { key: string; value: string };

function makeDefaultMod(id: string): ModInfo {
  return { id, name: id, version: DEFAULT_MOD_VERSION, enabled: true, apiVersion: MOD_API_VERSION, priority: 0 };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b) return a === b;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  if (typeof a !== 'object' || typeof b !== 'object') return false;

  const ak = Object.keys(a as any).sort();
  const bk = Object.keys(b as any).sort();
  if (ak.length !== bk.length) return false;

  for (let i = 0; i < ak.length; i++) {
    if (ak[i] !== bk[i]) return false;
    if (!deepEqual((a as any)[ak[i]], (b as any)[bk[i]])) return false;
  }

  return true;
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function ensureMod(bundle: ModBundle, modId: string): ModBundle {
  const mods = bundle.mods || [];
  if (mods.some((m) => m.id === modId)) return bundle;
  return { ...bundle, mods: [...mods, makeDefaultMod(modId)] };
}

function upsertPatch(bundle: ModBundle, patch: ModPatch): ModBundle {
  const patches = bundle.patches || [];
  const idx = patches.findIndex((p) => p.id === patch.id);
  if (idx === -1) return { ...bundle, patches: [...patches, patch] };
  const next = patches.slice();
  next[idx] = patch;
  return { ...bundle, patches: next };
}

function removePatch(bundle: ModBundle, patchId: string): ModBundle {
  const patches = bundle.patches || [];
  if (!patches.some((p) => p.id === patchId)) return bundle;
  return { ...bundle, patches: patches.filter((p) => p.id !== patchId) };
}

function pickTalentEdit(t: TalentPerson): TalentEdit {
  return {
    id: t.id,
    name: t.name,
    type: t.type,
    age: t.age,
    gender: t.gender,
    race: t.race,
    nationality: t.nationality,
    experience: t.experience,
    reputation: t.reputation,
    marketValue: t.marketValue,
    contractStatus: t.contractStatus,
    traits: t.traits,
    specialties: t.specialties,
    genres: t.genres,
    actingSkills: t.actingSkills,
    directingSkills: t.directingSkills,
    fame: t.fame,
    careerStage: t.careerStage,
    careerStartYear: t.careerStartYear,
    archetype: t.archetype,
    biography: t.biography,
  };
}

function makeDefaultTalentEdit(id: string, name = 'New Talent'): TalentEdit {
  return {
    id,
    name,
    type: 'actor',
    age: 30,
    experience: 0,
    reputation: 50,
    marketValue: 2_000_000,
    contractStatus: 'available',
    genres: [],
  };
}

function makeDefaultFranchiseEdit(id: string, title = 'New Franchise'): Franchise {
  return {
    id,
    title,
    originDate: new Date().toISOString().slice(0, 10),
    creatorStudioId: 'world',
    genre: [],
    tone: 'serious',
    entries: [],
    status: 'active',
    franchiseTags: [],
    culturalWeight: 50,
    cost: 0,
  };
}

function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function isFranchiseRecord(value: unknown, expectedId: string): value is Franchise {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const franchise = value as Record<string, unknown>;
  return franchise.id === expectedId
    && typeof franchise.title === 'string'
    && typeof franchise.originDate === 'string'
    && typeof franchise.creatorStudioId === 'string'
    && Array.isArray(franchise.genre)
    && franchise.genre.every((genre) => typeof genre === 'string')
    && ['dark', 'light', 'pulpy', 'serious', 'comedic', 'epic'].includes(String(franchise.tone))
    && Array.isArray(franchise.entries)
    && franchise.entries.every((entry) => typeof entry === 'string')
    && ['active', 'dormant', 'rebooted', 'retired'].includes(String(franchise.status))
    && Array.isArray(franchise.franchiseTags)
    && franchise.franchiseTags.every((tag) => typeof tag === 'string')
    && typeof franchise.culturalWeight === 'number'
    && Number.isFinite(franchise.culturalWeight)
    && typeof franchise.cost === 'number'
    && Number.isFinite(franchise.cost);
}

function getPatchedArrayBase<T>(
  bundle: ModBundle,
  entityType: string,
  getKey: (entry: T) => string
): T[] {
  return applyPatchesByKey<T>([], getPatchesForEntity(bundle, entityType), getKey);
}

function getPatchedRecordBase<T>(bundle: ModBundle, entityType: string): Record<string, T> {
  return applyPatchesToRecord<T>({}, getPatchesForEntity(bundle, entityType));
}

function splitListCell(value: string): string[] {
  const v = value.trim();
  if (!v) return [];
  if (v.includes('|')) {
    return v
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return splitCsv(v);
}

function joinListCell(value: string[] | undefined): string {
  return (value || []).join('|');
}

function downloadTextFile(filename: string, text: string, mime: string): void {
  if (typeof window === 'undefined') return;

  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function nameRowsFromRecord(rec?: Record<string, string>): NameMappingRow[] {
  return Object.entries(rec || {})
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

function nameRecordFromRows(rows: NameMappingRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows) {
    const k = row.key.trim();
    const v = row.value.trim();
    if (!k || !v) continue;
    out[k] = v;
  }
  return out;
}

function namePatchRecordFromRows(base: Record<string, string> | undefined, rows: NameMappingRow[]): Record<string, string | null> | undefined {
  const baseRec = base || {};
  const next = nameRecordFromRows(rows);
  const out: Record<string, string | null> = { ...next };

  for (const key of Object.keys(baseRec)) {
    if (!(key in next)) out[key] = null;
  }

  return Object.keys(out).length ? out : undefined;
}

function patchKeyFor(bundle: ModBundle, modId: string, entityType: string): string {
  return (bundle.patches || [])
    .filter((p) => p.modId === modId && p.entityType === entityType)
    .map((p) => `${p.id}:${p.op}:${p.target}:${JSON.stringify(p.payload)}`)
    .join('|');
}

export interface ModsPanelProps {
  showDatabaseControls?: boolean;
}

export const ModsPanel: React.FC<ModsPanelProps> = ({ showDatabaseControls = true }) => {
  const { toast } = useToast();
  const importRef = useRef<HTMLInputElement | null>(null);
  const importPackageRef = useRef<HTMLInputElement | null>(null);
  const importPublicDomainCsvRef = useRef<HTMLInputElement | null>(null);
  const importMediaSourceCsvRef = useRef<HTMLInputElement | null>(null);
  const importFranchiseCsvRef = useRef<HTMLInputElement | null>(null);
  const importTalentCsvRef = useRef<HTMLInputElement | null>(null);
  const importStudioProfileCsvRef = useRef<HTMLInputElement | null>(null);
  const importAwardShowCsvRef = useRef<HTMLInputElement | null>(null);
  const importProviderDealCsvRef = useRef<HTMLInputElement | null>(null);
  const importMediaTemplateCsvRef = useRef<HTMLInputElement | null>(null);
  const importFranchiseCharacterCsvRef = useRef<HTMLInputElement | null>(null);
  const importParodyNameCsvRef = useRef<HTMLInputElement | null>(null);
  const importFranchiseRoleCsvRef = useRef<HTMLInputElement | null>(null);

  const [bundle, setBundle] = useState<ModBundle>(() => getModBundle());
  const [raw, setRaw] = useState<string>(() => JSON.stringify(getModBundle(), null, 2));
  const [savedRaw, setSavedRaw] = useState<string>(() => JSON.stringify(getModBundle(), null, 2));
  const [saveFailure, setSaveFailure] = useState<string | null>(null);

  const [activeSlot, setActiveSlot] = useState<string>(() => getActiveModSlot());
  const [dbManagerOpen, setDbManagerOpen] = useState(false);

  const isDirty = useMemo(() => raw !== savedRaw, [raw, savedRaw]);
  const databaseCheck = useMemo(() => {
    try {
      return validateModBundle(JSON.parse(raw));
    } catch {
      return { valid: false, errors: ['Invalid JSON syntax'], warnings: [] };
    }
  }, [raw]);
  const modLoadPlan = useMemo(
    () => ('bundle' in databaseCheck ? getModLoadDiagnostics(databaseCheck.bundle) : []),
    [databaseCheck]
  );
  const loadedModCount = useMemo(
    () => modLoadPlan.filter((diagnostic) => diagnostic.loaded).length,
    [modLoadPlan]
  );
  const usesRealWorldBaseline = hasRealWorldFilmMod(bundle);
  const builtInRealWorldBundle = getBuiltInRealWorldFilmBundle();

  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  type ConfirmState = {
    title: string;
    description: string;
    actionLabel: string;
    destructive?: boolean;
  };

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const confirmActionRef = useRef<(() => void) | null>(null);

  // Editor
  const [editorModId, setEditorModId] = useState('my-mod');
  const [dramaNumericDrafts, setDramaNumericDrafts] = useState<Partial<Record<keyof PlayerCircleDramaConfig, string>>>({});
  const [newModId, setNewModId] = useState('');
  const [isEditorDataReady, setIsEditorDataReady] = useState(false);

  const basePublicDomainIPs = useMemo(() => PublicDomainGenerator.getBasePublicDomainIPs(20), []);
  const baseProviderDeals = useMemo(
    () => usesRealWorldBaseline
      ? getPatchedArrayBase<ProviderDealProfile>(builtInRealWorldBundle, 'providerDeal', (provider) => provider.id)
      : PROVIDER_DEALS,
    [usesRealWorldBaseline, builtInRealWorldBundle]
  );
  const baseFranchises = useMemo(
    () => usesRealWorldBaseline
      ? getPatchedArrayBase<Franchise>(builtInRealWorldBundle, 'franchise', (franchise) => franchise.id)
      : getWorldFranchiseCatalog(999),
    [usesRealWorldBaseline, builtInRealWorldBundle]
  );
  const baseCoreTalent = useMemo(() => {
    if (usesRealWorldBaseline) {
      return getPatchedArrayBase<TalentPerson>(builtInRealWorldBundle, 'talent', (talent) => talent.id);
    }

    const all = generateInitialTalentPool({ currentYear: 2024, actorCount: 0, directorCount: 0 });
    return all.filter((t) => t.id.startsWith('core:'));
  }, [usesRealWorldBaseline, builtInRealWorldBundle]);
  const baseStudioProfiles = useMemo(
    () => usesRealWorldBaseline
      ? getPatchedArrayBase<StudioProfile>(builtInRealWorldBundle, 'studioProfile', (studio) => studio.name)
      : STUDIO_PROFILES,
    [usesRealWorldBaseline, builtInRealWorldBundle]
  );
  const baseAwardShows = useMemo(
    () => usesRealWorldBaseline
      ? getPatchedArrayBase<AwardShowDefinition>(builtInRealWorldBundle, 'awardShow', (show) => show.id)
      : AWARD_SHOWS,
    [usesRealWorldBaseline, builtInRealWorldBundle]
  );
  const baseMediaSources = useMemo(
    () => usesRealWorldBaseline
      ? getPatchedArrayBase<MediaSource>(builtInRealWorldBundle, 'mediaSource', (source) => source.id)
      : MediaSourceGenerator.getBaseMediaSources(),
    [usesRealWorldBaseline, builtInRealWorldBundle]
  );
  const baseFranchiseRoleSets = useMemo(
    () => usesRealWorldBaseline
      ? getPatchedRecordBase<ScriptCharacter[]>(builtInRealWorldBundle, 'franchiseRoleSet')
      : FRANCHISE_ROLE_SETS,
    [usesRealWorldBaseline, builtInRealWorldBundle]
  );
  const baseFranchiseCharacterDb = useMemo(
    () => usesRealWorldBaseline
      ? getPatchedRecordBase<FranchiseCharacterDef[]>(builtInRealWorldBundle, 'franchiseCharacterDb')
      : FRANCHISE_CHARACTER_DB,
    [usesRealWorldBaseline, builtInRealWorldBundle]
  );
  const baseParodyCharacterNameMap = useMemo(
    () => usesRealWorldBaseline
      ? getPatchedRecordBase<ParodyCharacterNameMapEntry>(builtInRealWorldBundle, 'parodyCharacterNames')
      : PARODY_CHARACTER_NAME_MAP,
    [usesRealWorldBaseline, builtInRealWorldBundle]
  );
  const baseMediaHeadlineTemplates = useMemo(() => MediaContentGenerator.getBaseHeadlineTemplates(), []);
  const baseMediaContentTemplates = useMemo(() => MediaContentGenerator.getBaseContentTemplates(), []);

  const baseProvidersById = useMemo(() => new Map(baseProviderDeals.map((p) => [p.id, p] as const)), [baseProviderDeals]);
  const basePublicDomainById = useMemo(() => new Map(basePublicDomainIPs.map((p) => [p.id, p] as const)), [basePublicDomainIPs]);
  const baseFranchiseById = useMemo(() => new Map(baseFranchises.map((f) => [f.id, f] as const)), [baseFranchises]);
  const baseTalentById = useMemo(() => new Map(baseCoreTalent.map((t) => [t.id, t] as const)), [baseCoreTalent]);
  const baseStudioByName = useMemo(() => new Map(baseStudioProfiles.map((s) => [s.name, s] as const)), [baseStudioProfiles]);
  const baseMediaById = useMemo(() => new Map(baseMediaSources.map((s) => [s.id, s] as const)), [baseMediaSources]);

  const [providerEdits, setProviderEdits] = useState<Record<string, ProviderDealProfile>>({});
  const [providerSearch, setProviderSearch] = useState('');
  const [providerKind, setProviderKind] = useState<DealKind>('streaming');
  const [selectedProviderId, setSelectedProviderId] = useState<ProviderId>(baseProviderDeals[0]?.id ?? 'streamflix');
  const [publicDomainSearch, setPublicDomainSearch] = useState('');
  const [publicDomainEdits, setPublicDomainEdits] = useState<Record<string, PublicDomainIP>>({});
  const [publicDomainCharactersKey, setPublicDomainCharactersKey] = useState<string>('pd-1');
  const [roleSetKey, setRoleSetKey] = useState<string>(() => Object.keys(baseFranchiseRoleSets)[0] ?? 'Star Saga');
  const [newRoleSetKey, setNewRoleSetKey] = useState('');
  const [roleSetRows, setRoleSetRows] = useState<ScriptCharacter[]>([]);
  const [characterDbKey, setCharacterDbKey] = useState<string>(() => Object.keys(baseFranchiseCharacterDb)[0] ?? 'Star Saga');
  const [newCharacterDbKey, setNewCharacterDbKey] = useState('');
  const [characterDbRows, setCharacterDbRows] = useState<FranchiseCharacterDef[]>([]);
  const [talentSearch, setTalentSearch] = useState('');
  const [talentEdits, setTalentEdits] = useState<Record<string, TalentEdit>>({});
  const [selectedTalentId, setSelectedTalentId] = useState<string | null>(null);
  const [talentProfileSection, setTalentProfileSection] = useState('profile');
  const [franchiseSearch, setFranchiseSearch] = useState('');
  const [franchiseEdits, setFranchiseEdits] = useState<Record<string, Franchise>>({});
  const [franchiseJsonEdit, setFranchiseJsonEdit] = useState<{ id: string; value: string } | null>(null);
  const [franchiseJsonError, setFranchiseJsonError] = useState<string | null>(null);
  const [studioSearch, setStudioSearch] = useState('');
  const [studioEdits, setStudioEdits] = useState<Record<string, StudioProfile>>({});
  const [mediaSourceSearch, setMediaSourceSearch] = useState('');
  const [mediaSourceEdits, setMediaSourceEdits] = useState<Record<string, MediaSource>>({});
  const [mediaTemplateKey, setMediaTemplateKey] = useState<string>(() => Object.keys(baseMediaHeadlineTemplates)[0] ?? 'casting_announcement');
  const [newMediaTemplateKey, setNewMediaTemplateKey] = useState('');
  const [mediaHeadlineTemplateEdits, setMediaHeadlineTemplateEdits] = useState<Record<string, string[]>>({});
  const [mediaContentTemplateEdits, setMediaContentTemplateEdits] = useState<Record<string, string[]>>({});
  const [parodyNamesKey, setParodyNamesKey] = useState<string>(() => Object.keys(baseParodyCharacterNameMap)[0] ?? 'Star Saga');
  const [newParodyNamesKey, setNewParodyNamesKey] = useState('');
  const [parodyByCharacterIdRows, setParodyByCharacterIdRows] = useState<NameMappingRow[]>([]);
  const [parodyByTemplateIdRows, setParodyByTemplateIdRows] = useState<NameMappingRow[]>([]);

  const [awardShowKey, setAwardShowKey] = useState<string>(() => baseAwardShows[0]?.id ?? '');
  const [awardShowSearch, setAwardShowSearch] = useState('');
  const [awardShowEdits, setAwardShowEdits] = useState<Record<string, AwardShowDefinition>>({});

  const [restorePublicDomainId, setRestorePublicDomainId] = useState('');
  const [restoreMediaSourceId, setRestoreMediaSourceId] = useState('');
  const [restoreStudioName, setRestoreStudioName] = useState('');
  const [restoreAwardShowId, setRestoreAwardShowId] = useState('');

  const [newStudioProfileName, setNewStudioProfileName] = useState('');

  // Quick patch builder
  const [quickModId, setQuickModId] = useState('my-mod');
  const [quickEntityType, setQuickEntityType] = useState<EntityType>('providerDeal');
  const [quickOp, setQuickOp] = useState<ModOp>('update');
  const [quickTarget, setQuickTarget] = useState('');
  const [quickPayload, setQuickPayload] = useState('');

  const syncFromBundle = (next: ModBundle, markSaved: boolean = false) => {
    setBundle(next);
    setSaveFailure(null);
    const nextRaw = JSON.stringify(next, null, 2);
    setRaw(nextRaw);
    if (markSaved) setSavedRaw(nextRaw);
  };

  const parseFromRawOrToast = (): ModBundle | null => {
    try {
      const parsed = JSON.parse(raw);
      const validation = validateModBundle(parsed);
      if (!validation.valid) {
        toast({
          title: 'Database check failed',
          description: validation.errors[0] ?? 'Fix the reported database errors before saving.',
          variant: 'destructive',
        });
        return null;
      }
      return normalizeModBundle(parsed);
    } catch {
      toast({ title: 'Invalid JSON', description: 'Could not parse the mod bundle JSON.', variant: 'destructive' });
      return null;
    }
  };

  const handleReload = () => {
    const b = getModBundle();
    syncFromBundle(b, true);
  };

  useEffect(() => {
    const current = getActiveModSlot();
    if (activeSlot !== current) {
      setActiveSlot(current);
      const b = getModBundle();
      syncFromBundle(b, true);
    }
  }, [activeSlot]);

  const handleDatabaseChange = (slotId: string) => {
    setActiveModSlot(slotId);
    const current = getActiveModSlot();
    setActiveSlot(current);
    const b = getModBundle();
    syncFromBundle(b, true);
  };

  const handleSave = () => {
    setSaveFailure(null);
    const normalized = parseFromRawOrToast();
    if (!normalized) return;

    if (activeSlot === 'default') {
      toast({
        title: 'Read-only database',
        description: 'The default database is read-only. Use Manage… to duplicate it into a writable database.',
      });
      return;
    }

    try {
      saveModBundle(normalized);
      syncFromBundle(normalized, true);
      toast({ title: 'Mods saved', description: `Saved to database "${getActiveModSlot()}".` });
    } catch (error) {
      console.error('Failed to save mod database', error);
      const message = error instanceof Error ? error.message : 'Storage rejected the write.';
      setSaveFailure(`Could not save this database: ${message}`);
      toast({ title: 'Database save failed', description: message, variant: 'destructive' });
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(raw);
      toast({ title: 'Copied', description: 'Mod bundle JSON copied to clipboard.' });
    } catch {
      toast({ title: 'Copy failed', description: 'Could not copy to clipboard.', variant: 'destructive' });
    }
  };

  const handleDownloadJson = () => {
    try {
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `studio-magnate-mod-${activeSlot}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast({ title: 'Download failed', description: 'Could not generate a download.', variant: 'destructive' });
    }
  };

  const handleImportClick = () => {
    importRef.current?.click();
  };

  const handleInstallPackageClick = () => {
    importPackageRef.current?.click();
  };

  const handleInstallPackage: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const incoming = validateModBundle(JSON.parse(String(reader.result || '')));
        if (!incoming.valid) {
          toast({
            title: 'Package validation failed',
            description: incoming.errors[0] ?? 'The package is not valid.',
            variant: 'destructive',
          });
          return;
        }
        if (incoming.bundle.mods.length === 0) {
          toast({ title: 'No mods found', description: 'The selected package does not contain any mods.', variant: 'destructive' });
          return;
        }

        const current = parseFromRawOrToast();
        if (!current) return;

        const incomingIds = new Set(incoming.bundle.mods.map((mod) => mod.id));
        const merged = validateModBundle(mergeModPackage(current, incoming.bundle));
        if (!merged.valid) {
          toast({
            title: 'Package install failed',
            description: merged.errors[0] ?? 'The package could not be merged into this database.',
            variant: 'destructive',
          });
          return;
        }

        const replaced = current.mods.filter((mod) => incomingIds.has(mod.id)).map((mod) => mod.id);
        const warning = merged.warnings[0] ?? incoming.warnings[0];
        const applyPackage = () => {
          syncFromBundle(merged.bundle);
          toast({
            title: replaced.length ? 'Package updated' : 'Package installed',
            description: [
              `${incoming.bundle.mods.length} mod(s) staged in the draft.`,
              replaced.length ? `Replaced: ${replaced.join(', ')}.` : '',
              warning ? `Warning: ${warning}` : 'Click Save to persist.',
            ].filter(Boolean).join(' '),
          });
        };
        if (replaced.length) {
          openConfirm(
            {
              title: 'Update installed mod package?',
              description: `This replaces ${replaced.join(', ')} and their patches, adds ${incoming.bundle.patches.length} package patch(es), and leaves unrelated mods unchanged. The change remains an unsaved draft.`,
              actionLabel: 'Update package',
              destructive: true,
            },
            applyPackage
          );
        } else {
          applyPackage();
        }
      } catch {
        toast({ title: 'Package install failed', description: 'The selected file is not valid JSON.', variant: 'destructive' });
      } finally {
        e.target.value = '';
      }
    };
    reader.onerror = () => {
      toast({ title: 'Package install failed', description: 'Could not read the selected file.', variant: 'destructive' });
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const handleExportSelectedMod = () => {
    const current = parseFromRawOrToast();
    if (!current) return;

    const modId = editorModId.trim();
    const modPackage = createModPackage(current, modId);
    if (!modPackage) {
      toast({ title: 'No mod selected', description: 'Select or create a mod before exporting a package.', variant: 'destructive' });
      return;
    }

    const packageJson = JSON.stringify(modPackage, null, 2);
    const safeId = modId.replace(/[^A-Za-z0-9._-]/g, '-');
    downloadTextFile(`mod-${safeId}.json`, packageJson, 'application/json');
    toast({ title: 'Package exported', description: `Exported "${modId}" as a portable JSON package.` });
  };

  const handleImportFile: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      try {
        const parsed = JSON.parse(text);
        const validation = validateModBundle(parsed);
        if (!validation.valid) {
          setRaw(JSON.stringify(parsed, null, 2));
          toast({
            title: 'Imported with validation errors',
            description: validation.errors[0] ?? 'Review the database health check before saving.',
            variant: 'destructive',
          });
          e.target.value = '';
          return;
        }

        syncFromBundle(validation.bundle);
        const warning = validation.warnings[0];
        toast({
          title: warning ? 'Imported with warnings' : 'Imported',
          description: warning ?? 'Imported mod bundle JSON. Click Save to persist.',
        });
      } catch {
        setRaw(text);
        toast({
          title: 'Imported (unformatted)',
          description: 'Could not parse JSON. The file contents were inserted as-is.',
          variant: 'destructive',
        });
      }

      e.target.value = '';
    };
    reader.onerror = () => {
      toast({ title: 'Import failed', description: 'Could not read the selected file.', variant: 'destructive' });
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  

  const doClearMods = () => {
    clearModBundle();
    handleReload();
    toast({ title: 'Cleared', description: `Cleared mods for database "${getActiveModSlot()}".` });
  };

  const handleClear = () => {
    if (activeSlot === 'default') {
      toast({ title: 'Read-only', description: 'The default database is read-only. Use Manage… to duplicate it into a writable database.' });
      return;
    }

    if (isDirty) {
      setClearConfirmOpen(true);
      return;
    }

    doClearMods();
  };

  const selectedMod = useMemo(() => {
    const modId = editorModId.trim();
    return (bundle.mods || []).find((m) => m.id === modId) ?? (modId ? makeDefaultMod(modId) : null);
  }, [bundle.mods, editorModId]);

  const handleCreateMod = () => {
    const nextId = newModId.trim();
    if (!nextId) return;

    const next = ensureMod(bundle, nextId);
    syncFromBundle(next);
    setEditorModId(nextId);
    setQuickModId(nextId);
    setNewModId('');
    toast({ title: 'Mod created', description: `Created mod "${nextId}".` });
  };

  const handleUpdateMod = (updates: Partial<ModInfo>) => {
    const modId = editorModId.trim();
    if (!modId) return;

    let next = ensureMod(bundle, modId);
    next = {
      ...next,
      mods: next.mods.map((m) => (m.id === modId ? ({ ...m, ...updates } as any) : m)),
    };

    syncFromBundle(next);
  };

  const editorBundle = useMemo(() => {
    const modId = editorModId.trim();
    if (!modId) return { version: 1, mods: [], patches: [] } as ModBundle;

    const modInfo = (bundle.mods || []).find((m) => m.id === modId) ?? makeDefaultMod(modId);
    return {
      version: 1,
      mods: [{ ...modInfo, enabled: true }],
      patches: (bundle.patches || []).filter((p) => p.modId === modId),
    } as ModBundle;
  }, [bundle.mods, bundle.patches, editorModId]);

  const roleSetKeys = useMemo(() => {
    const patches = getPatchesForEntity(editorBundle, 'franchiseRoleSet');
    const patched = applyPatchesToRecord(baseFranchiseRoleSets, patches);
    return Array.from(new Set([
      ...Object.keys(patched),
      ...patches.map((patch) => patch.target).filter((target): target is string => !!target),
    ])).sort((a, b) => a.localeCompare(b));
  }, [baseFranchiseRoleSets, editorBundle]);

  const characterDbKeys = useMemo(() => {
    const patches = getPatchesForEntity(editorBundle, 'franchiseCharacterDb');
    const patched = applyPatchesToRecord(baseFranchiseCharacterDb, patches);
    return Array.from(new Set([
      ...Object.keys(patched),
      ...patches.map((patch) => patch.target).filter((target): target is string => !!target),
    ])).sort((a, b) => a.localeCompare(b));
  }, [baseFranchiseCharacterDb, editorBundle]);

  const parodyNameKeys = useMemo(() => {
    const patches = getPatchesForEntity(editorBundle, 'parodyCharacterNames');
    const patched = applyPatchesToRecord(baseParodyCharacterNameMap, patches);
    return Array.from(new Set([
      ...Object.keys(patched),
      ...patches.map((patch) => patch.target).filter((target): target is string => !!target),
    ])).sort((a, b) => a.localeCompare(b));
  }, [baseParodyCharacterNameMap, editorBundle]);

  const selectedDramaConfig = useMemo(
    () => getPlayerCircleDramaConfig({ mods: editorBundle }),
    [editorBundle]
  );

  useEffect(() => {
    setDramaNumericDrafts({});
  }, [editorModId]);

  const updateDramaConfig = (field: keyof PlayerCircleDramaConfig, value: number) => {
    const modId = editorModId.trim();
    if (!modId) return;

    const existing = bundle.patches.find(
      (patch) => patch.modId === modId && patch.entityType === 'playerCircleDramaConfig' && patch.target === 'config'
    );
    const previousPayload =
      existing?.payload && typeof existing.payload === 'object' && !Array.isArray(existing.payload)
        ? existing.payload as Record<string, unknown>
        : {};
    const patch: ModPatch = {
      id: existing?.id ?? `${modId}:playerCircleDramaConfig:config`,
      modId,
      entityType: 'playerCircleDramaConfig',
      op: 'update',
      target: 'config',
      payload: { ...previousPayload, [field]: value },
    };

    syncFromBundle(upsertPatch(ensureMod(bundle, modId), patch));
    setDramaNumericDrafts((previous) => {
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  const updateDramaTextOverride = (
    entityType: 'playerCircleDramaEvent' | 'playerCircleDramaMedia',
    target: string,
    field: 'title' | 'description' | 'headline' | 'content',
    value: string
  ) => {
    const modId = editorModId.trim();
    if (!modId) return;

    const existing = bundle.patches.find(
      (patch) => patch.modId === modId && patch.entityType === entityType && patch.target === target
    );
    const previousPayload =
      existing?.payload && typeof existing.payload === 'object' && !Array.isArray(existing.payload)
        ? existing.payload as Record<string, unknown>
        : {};
    const payload = { ...previousPayload };
    if (value.trim()) payload[field] = value;
    else delete payload[field];

    if (Object.keys(payload).length === 0) {
      if (existing) syncFromBundle(removePatch(bundle, existing.id));
      return;
    }

    const patch: ModPatch = {
      id: existing?.id ?? `${modId}:${entityType}:${target}`,
      modId,
      entityType,
      op: 'update',
      target,
      payload,
    };
    syncFromBundle(upsertPatch(ensureMod(bundle, modId), patch));
  };

  const getDramaTextOverride = (
    entityType: 'playerCircleDramaEvent' | 'playerCircleDramaMedia',
    target: string,
    field: string
  ): string => {
    const patch = [...bundle.patches].reverse().find(
      (entry) => entry.modId === editorModId && entry.entityType === entityType && entry.target === target
    );
    if (!patch?.payload || typeof patch.payload !== 'object' || Array.isArray(patch.payload)) return '';
    const value = (patch.payload as Record<string, unknown>)[field];
    return typeof value === 'string' ? value : '';
  };

  const providerPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'providerDeal'), [bundle, editorModId]);
  const publicDomainPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'publicDomainIP'), [bundle, editorModId]);
  const franchisePatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'franchise'), [bundle, editorModId]);
  const talentPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'talent'), [bundle, editorModId]);
  const roleSetPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'franchiseRoleSet'), [bundle, editorModId]);
  const characterDbPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'franchiseCharacterDb'), [bundle, editorModId]);
  const studioProfilePatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'studioProfile'), [bundle, editorModId]);
  const mediaSourcePatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'mediaSource'), [bundle, editorModId]);
  const mediaHeadlineTemplatesPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'mediaHeadlineTemplates'), [bundle, editorModId]);
  const mediaContentTemplatesPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'mediaContentTemplates'), [bundle, editorModId]);
  const parodyNamesPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'parodyCharacterNames'), [bundle, editorModId]);
  const awardShowPatchKey = useMemo(() => patchKeyFor(bundle, editorModId, 'awardShow'), [bundle, editorModId]);

  useEffect(() => {
    const modId = editorModId.trim();
    if (!modId) return;

    setIsEditorDataReady(false);

    // Provider deals
    {
      const patched = applyPatchesByKey(baseProviderDeals, getPatchesForEntity(editorBundle, 'providerDeal'), (p) => p.id);
      const next: Record<string, ProviderDealProfile> = {};
      for (const p of patched) next[p.id] = stripUndefined(p);
      setProviderEdits(next);
    }

    // Public domain
    {
      const patched = applyPatchesByKey(basePublicDomainIPs, getPatchesForEntity(editorBundle, 'publicDomainIP'), (p) => p.id);
      const next: Record<string, PublicDomainIP> = {};
      for (const p of patched) next[p.id] = stripUndefined(p);
      setPublicDomainEdits(next);
      if (publicDomainCharactersKey && !next[publicDomainCharactersKey]) {
        setPublicDomainCharactersKey(patched[0]?.id ?? '');
      }
    }

    // Role sets
    {
      const patched = applyPatchesToRecord(baseFranchiseRoleSets, getPatchesForEntity(editorBundle, 'franchiseRoleSet'));
      const selectedKey = patched[roleSetKey] ? roleSetKey : Object.keys(patched)[0] ?? '';
      setRoleSetKey(selectedKey);
      setRoleSetRows(stripUndefined(patched[selectedKey] ?? []));
    }

    // Character DB
    {
      const patched = applyPatchesToRecord(baseFranchiseCharacterDb, getPatchesForEntity(editorBundle, 'franchiseCharacterDb'));
      const selectedKey = patched[characterDbKey] ? characterDbKey : Object.keys(patched)[0] ?? '';
      setCharacterDbKey(selectedKey);
      setCharacterDbRows(stripUndefined(patched[selectedKey] ?? []));
    }

    // Talent
    {
      const patched = applyPatchesByKey(baseCoreTalent, getPatchesForEntity(editorBundle, 'talent'), (t) => t.id);
      const next: Record<string, TalentEdit> = {};
      for (const t of patched) next[t.id] = pickTalentEdit(t);
      setTalentEdits(next);
    }

    // Franchises
    {
      const patched = applyPatchesByKey(baseFranchises, getPatchesForEntity(editorBundle, 'franchise'), (f) => f.id);
      const next: Record<string, Franchise> = {};
      for (const f of patched) next[f.id] = stripUndefined(f);
      setFranchiseEdits(next);
    }

    // Studio profiles
    {
      const patched = applyPatchesByKey(baseStudioProfiles, getPatchesForEntity(editorBundle, 'studioProfile'), (s) => s.name);
      const next: Record<string, StudioProfile> = {};
      for (const s of patched) next[s.name] = stripUndefined(s);
      setStudioEdits(next);
    }

    // Media sources
    {
      const patched = applyPatchesByKey(baseMediaSources, getPatchesForEntity(editorBundle, 'mediaSource'), (s) => s.id);
      const next: Record<string, MediaSource> = {};
      for (const s of patched) next[s.id] = stripUndefined(s);
      setMediaSourceEdits(next);
    }

    // Media templates
    {
      const patchedHeadlines = applyPatchesToRecord(
        baseMediaHeadlineTemplates as any,
        getPatchesForEntity(editorBundle, 'mediaHeadlineTemplates')
      ) as Record<string, string[]>;
      const patchedContent = applyPatchesToRecord(
        baseMediaContentTemplates as any,
        getPatchesForEntity(editorBundle, 'mediaContentTemplates')
      ) as Record<string, string[]>;

      const nextHeadlines: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(patchedHeadlines)) {
        nextHeadlines[k] = Array.isArray(v) ? v.slice() : [];
      }

      const nextContent: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(patchedContent)) {
        nextContent[k] = Array.isArray(v) ? v.slice() : [];
      }

      setMediaHeadlineTemplateEdits(nextHeadlines);
      setMediaContentTemplateEdits(nextContent);
    }

    // Parody names
    {
      const patched = applyPatchesToRecord(baseParodyCharacterNameMap, getPatchesForEntity(editorBundle, 'parodyCharacterNames'));
      const selectedKey = patched[parodyNamesKey] ? parodyNamesKey : Object.keys(patched)[0] ?? '';
      setParodyNamesKey(selectedKey);
      const entry = patched[selectedKey] ?? ({} as ParodyCharacterNameMapEntry);
      setParodyByCharacterIdRows(nameRowsFromRecord(entry.byCharacterId));
      setParodyByTemplateIdRows(nameRowsFromRecord(entry.byTemplateId));
    }

    // Award shows
    {
      const patched = applyPatchesByKey(baseAwardShows, getPatchesForEntity(editorBundle, 'awardShow'), (s) => s.id);
      const next: Record<string, AwardShowDefinition> = {};
      for (const s of patched) next[s.id] = stripUndefined(s);
      setAwardShowEdits(next);
    }

    setIsEditorDataReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    editorModId,
    roleSetKey,
    characterDbKey,
    parodyNamesKey,
    providerPatchKey,
    baseProviderDeals,
    baseFranchiseRoleSets,
    baseFranchiseCharacterDb,
    baseStudioProfiles,
    baseParodyCharacterNameMap,
    baseAwardShows,
    publicDomainPatchKey,
    franchisePatchKey,
    talentPatchKey,
    roleSetPatchKey,
    characterDbPatchKey,
    studioProfilePatchKey,
    mediaSourcePatchKey,
    mediaHeadlineTemplatesPatchKey,
    mediaContentTemplatesPatchKey,
    parodyNamesPatchKey,
    awardShowPatchKey,
  ]);

  useEffect(() => {
    if (awardShowKey && awardShowEdits[awardShowKey]) return;
    const first = Object.keys(awardShowEdits)[0] ?? '';
    if (first !== awardShowKey) setAwardShowKey(first);
  }, [awardShowEdits, awardShowKey]);

  useEffect(() => {
    if (publicDomainCharactersKey && publicDomainEdits[publicDomainCharactersKey]) return;
    const first = Object.keys(publicDomainEdits)[0] ?? '';
    if (first !== publicDomainCharactersKey) setPublicDomainCharactersKey(first);
  }, [publicDomainEdits, publicDomainCharactersKey]);

  useEffect(() => {
    const hasSelected =
      !!mediaTemplateKey &&
      (mediaHeadlineTemplateEdits[mediaTemplateKey] !== undefined || mediaContentTemplateEdits[mediaTemplateKey] !== undefined);
    if (hasSelected) return;

    const keys = Array.from(
      new Set([...Object.keys(mediaHeadlineTemplateEdits), ...Object.keys(mediaContentTemplateEdits), ...Object.keys(baseMediaHeadlineTemplates)])
    );
    const first = keys[0] ?? '';
    if (first && first !== mediaTemplateKey) setMediaTemplateKey(first);
  }, [baseMediaHeadlineTemplates, mediaContentTemplateEdits, mediaHeadlineTemplateEdits, mediaTemplateKey]);

  const updateProvider = (id: ProviderId, updates: Partial<ProviderDealProfile>) => {
    setProviderEdits((prev) => {
      const base = prev[id] ?? (baseProvidersById.get(id) as ProviderDealProfile);
      return { ...prev, [id]: stripUndefined({ ...base, ...updates }) };
    });
  };

  const handleProviderKindChange = (kind: DealKind) => {
    setProviderKind(kind);
    setProviderSearch('');
    const firstProvider = baseProviderDeals.find((provider) => provider.dealKind === kind);
    if (firstProvider) setSelectedProviderId(firstProvider.id);
  };

  const updateProviderCsv = (id: ProviderId, field: 'specialties' | 'requirements.preferredGenres', value: string) => {
    const list = splitCsv(value) as any;
    if (field === 'specialties') {
      updateProvider(id, { specialties: list.length ? list : undefined } as any);
      return;
    }

    setProviderEdits((prev) => {
      const base = prev[id] ?? (baseProvidersById.get(id) as ProviderDealProfile);
      const req = (base as any).requirements || {};
      return {
        ...prev,
        [id]: stripUndefined({ ...base, requirements: { ...req, preferredGenres: list.length ? list : undefined } }),
      } as any;
    });
  };

  const updatePublicDomain = (id: string, updates: Partial<PublicDomainIP>) => {
    setPublicDomainEdits((prev) => {
      const base = prev[id] ?? (basePublicDomainById.get(id) as PublicDomainIP);
      return { ...prev, [id]: stripUndefined({ ...base, ...updates }) };
    });
  };

  const updatePublicDomainList = (
    id: string,
    field: 'coreElements' | 'requiredElements' | 'genreFlexibility' | 'notableAdaptations',
    value: string
  ) => {
    const list = splitCsv(value);
    updatePublicDomain(id, { [field]: list.length ? list : undefined } as any);
  };

  const getPublicDomainCharacters = (id: string): ScriptCharacter[] => {
    const rec = publicDomainEdits[id] ?? basePublicDomainById.get(id);
    return ((rec?.suggestedCharacters as ScriptCharacter[] | undefined) || []).map((c) => stripUndefined(c));
  };

  const setPublicDomainCharacters = (id: string, rows: ScriptCharacter[]) => {
    updatePublicDomain(id, { suggestedCharacters: rows } as any);
  };

  const updatePublicDomainCharacterRow = (idx: number, updates: Partial<ScriptCharacter>) => {
    const id = publicDomainCharactersKey;
    if (!id) return;
    const current = getPublicDomainCharacters(id);
    const next = current.slice();
    next[idx] = stripUndefined({ ...next[idx], ...updates });
    setPublicDomainCharacters(id, next);
  };

  const handleAddPublicDomainCharacterRow = () => {
    const id = publicDomainCharactersKey;
    if (!id) return;

    const current = getPublicDomainCharacters(id);
    const existingIds = new Set(current.map((c) => c.id));
    let suffix = current.length + 1;
    let nextId = `pd-char-${suffix}`;
    while (existingIds.has(nextId)) {
      suffix++;
      nextId = `pd-char-${suffix}`;
    }

    setPublicDomainCharacters(id, [
      ...current,
      {
        id: nextId,
        name: 'New Character',
        importance: 'minor',
        requiredType: 'actor',
        ageRange: [20, 60],
      },
    ]);
  };

  const handleDeletePublicDomainCharacterRow = (idx: number) => {
    const id = publicDomainCharactersKey;
    if (!id) return;
    const current = getPublicDomainCharacters(id);
    const next = current.slice();
    next.splice(idx, 1);
    setPublicDomainCharacters(id, next);
  };

  const updateRoleRow = (idx: number, updates: Partial<ScriptCharacter>) => {
    setRoleSetRows((prev) => {
      const next = prev.slice();
      next[idx] = stripUndefined({ ...next[idx], ...updates });
      return next;
    });
  };

  const handleAddRoleRow = () => {
    setRoleSetRows((prev) => {
      const existingIds = new Set(prev.map((r) => r.id));
      let suffix = prev.length + 1;
      let id = `role-${suffix}`;
      while (existingIds.has(id)) {
        suffix++;
        id = `role-${suffix}`;
      }

      return [
        ...prev,
        {
          id,
          name: 'New Role',
          importance: 'minor',
          requiredType: 'actor',
          ageRange: [20, 60],
        },
      ];
    });
  };

  const handleDeleteRoleRow = (idx: number) => {
    setRoleSetRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleResetRoleSet = () => {
    const patched = applyPatchesToRecord(
      baseFranchiseRoleSets as any,
      getPatchesForEntity(editorBundle, 'franchiseRoleSet')
    ) as Record<string, ScriptCharacter[]>;
    setRoleSetRows(stripUndefined(patched[roleSetKey] ?? (baseFranchiseRoleSets as any)[roleSetKey] ?? []));
  };

  const handleAddRoleSetKey = () => {
    const key = newRoleSetKey.trim();
    if (!key) {
      toast({ title: 'Missing source key', description: 'Enter a parody source key first.', variant: 'destructive' });
      return;
    }
    if (roleSetKeys.includes(key) || key === roleSetKey) {
      toast({ title: 'Already exists', description: `Role set "${key}" already exists.`, variant: 'destructive' });
      return;
    }
    setRoleSetRows([]);
    setRoleSetKey(key);
    setNewRoleSetKey('');
  };

  const updateCharacterRow = (idx: number, updates: Partial<FranchiseCharacterDef>) => {
    setCharacterDbRows((prev) => {
      const next = prev.slice();
      next[idx] = stripUndefined({ ...next[idx], ...updates });
      return next;
    });
  };

  const handleAddCharacterRow = () => {
    setCharacterDbRows((prev) => {
      const existing = new Set(prev.map((c) => c.character_id));
      let suffix = prev.length + 1;
      let id = `char_${suffix}`;
      while (existing.has(id)) {
        suffix++;
        id = `char_${suffix}`;
      }

      return [
        ...prev,
        {
          character_id: id,
          name: 'New Character',
          role_template_id: 'supporting',
          importance: 'supporting',
          requiredType: 'actor',
          is_mandatory: false,
          ageRange: [20, 60],
        },
      ];
    });
  };

  const handleDeleteCharacterRow = (idx: number) => {
    setCharacterDbRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleResetCharacterDb = () => {
    const patched = applyPatchesToRecord(
      baseFranchiseCharacterDb as any,
      getPatchesForEntity(editorBundle, 'franchiseCharacterDb')
    ) as Record<string, FranchiseCharacterDef[]>;
    setCharacterDbRows(stripUndefined(patched[characterDbKey] ?? (baseFranchiseCharacterDb as any)[characterDbKey] ?? []));
  };

  const handleAddCharacterDbKey = () => {
    const key = newCharacterDbKey.trim();
    if (!key) {
      toast({ title: 'Missing franchise key', description: 'Enter a franchise key first.', variant: 'destructive' });
      return;
    }
    if (characterDbKeys.includes(key) || key === characterDbKey) {
      toast({ title: 'Already exists', description: `Character database "${key}" already exists.`, variant: 'destructive' });
      return;
    }
    setCharacterDbRows([]);
    setCharacterDbKey(key);
    setNewCharacterDbKey('');
  };

  const updateTalent = (id: string, updates: Partial<TalentEdit>) => {
    setTalentEdits((prev) => {
      const base = prev[id] ?? (baseTalentById.get(id) ? pickTalentEdit(baseTalentById.get(id) as TalentPerson) : ({} as TalentEdit));
      return { ...prev, [id]: stripUndefined({ ...base, ...updates }) };
    });
  };

  const updateTalentGenres = (id: string, value: string) => {
    updateTalent(id, { genres: splitCsv(value) as any });
  };

  const updateTalentSpecialties = (id: string, value: string) => {
    const specialties = splitCsv(value) as Genre[];
    updateTalent(id, { specialties: specialties.length ? specialties : undefined });
  };

  const updateTalentTraits = (id: string, value: string) => {
    const list = splitCsv(value);
    updateTalent(id, { traits: list.length ? list : undefined });
  };

  const updateFranchise = (id: string, updates: Partial<Franchise>) => {
    setFranchiseEdits((prev) => {
      const base = prev[id] ?? (baseFranchiseById.get(id) as Franchise);
      return { ...prev, [id]: stripUndefined({ ...base, ...updates }) };
    });
  };

  const updateFranchiseGenres = (id: string, value: string) => {
    updateFranchise(id, { genre: splitCsv(value) as any });
  };

  const openFranchiseJsonEditor = (franchise: Franchise) => {
    setFranchiseJsonError(null);
    setFranchiseJsonEdit({ id: franchise.id, value: JSON.stringify(franchise, null, 2) });
  };

  const applyFranchiseJsonEdit = () => {
    if (!franchiseJsonEdit) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(franchiseJsonEdit.value) as unknown;
    } catch (error) {
      setFranchiseJsonError(error instanceof Error ? error.message : 'Invalid JSON.');
      return;
    }

    if (!isFranchiseRecord(parsed, franchiseJsonEdit.id)) {
      setFranchiseJsonError('Keep the franchise ID and provide valid required fields: title, originDate, creatorStudioId, genre, tone, entries, status, franchiseTags, culturalWeight, and cost.');
      return;
    }

    setFranchiseEdits((previous) => ({ ...previous, [parsed.id]: stripUndefined(parsed) }));
    setFranchiseJsonEdit(null);
    setFranchiseJsonError(null);
  };

  const addTalentProfile = () => {
    const id = `custom:talent:${Date.now()}`;
    setTalentEdits((prev) => ({
      ...prev,
      [id]: makeDefaultTalentEdit(id),
    }));
    setSelectedTalentId(id);
    setTalentProfileSection('profile');
    setTalentSearch('');
  };

  const addFranchiseProfile = () => {
    const id = `custom:franchise:${Date.now()}`;
    const franchise = makeDefaultFranchiseEdit(id);
    setFranchiseEdits((prev) => ({ ...prev, [id]: franchise }));
    setFranchiseSearch('');
  };

  const updateStudio = (name: string, updates: Partial<StudioProfile>) => {
    setStudioEdits((prev) => {
      const base = prev[name] ?? (baseStudioByName.get(name) as StudioProfile);
      return { ...prev, [name]: stripUndefined({ ...base, ...updates }) };
    });
  };

  const handleResetStudiosView = () => {
    const patched = applyPatchesByKey(baseStudioProfiles, getPatchesForEntity(editorBundle, 'studioProfile'), (s) => s.name);
    const next: Record<string, StudioProfile> = {};
    for (const s of patched) next[s.name] = stripUndefined(s);
    setStudioEdits(next);
  };

  const handleAddStudioProfile = () => {
    const existing = new Set([...baseStudioProfiles.map((s) => s.name), ...Object.keys(studioEdits)]);

    let name = newStudioProfileName.trim();
    if (!name) {
      let suffix = 1;
      name = `Custom Studio ${suffix}`;
      while (existing.has(name)) {
        suffix++;
        name = `Custom Studio ${suffix}`;
      }
    }

    if (existing.has(name)) {
      toast({ title: 'Already exists', description: `Studio "${name}" already exists.`, variant: 'destructive' });
      return;
    }

    const profile: StudioProfile = {
      name,
      personality: 'Custom studio profile',
      budget: 50000000,
      reputation: 50,
      specialties: [],
      businessTendency: 'Custom studio business tendency',
      riskTolerance: 'moderate',
      releaseFrequency: 6,
      brandIdentity: 'Custom studio identity',
      biography: 'Custom studio biography',
    };

    setStudioEdits((prev) => ({ ...prev, [name]: stripUndefined(profile) }));
    setNewStudioProfileName('');
  };

  const handleDeleteStudioProfile = (name: string) => {
    setStudioEdits((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleRestoreStudioProfile = (name: string) => {
    const base = baseStudioByName.get(name);
    if (!base) return;
    setStudioEdits((prev) => ({ ...prev, [name]: stripUndefined(base) }));
  };

  const updateStudioSpecialties = (name: string, value: string) => {
    const list = splitCsv(value) as Genre[];
    updateStudio(name, { specialties: list.length ? list : ([] as any) } as any);
  };

  const updateMediaSource = (id: string, updates: Partial<MediaSource>) => {
    setMediaSourceEdits((prev) => {
      const base = prev[id] ?? (baseMediaById.get(id) as MediaSource);
      return { ...prev, [id]: stripUndefined({ ...base, ...updates }) };
    });
  };

  const updateMediaSourceSpecialties = (id: string, value: string) => {
    const list = splitCsv(value) as Genre[];
    updateMediaSource(id, { specialties: list.length ? list : ([] as any) } as any);
  };

  const handleResetMediaSourcesView = () => {
    const patched = applyPatchesByKey(baseMediaSources, getPatchesForEntity(editorBundle, 'mediaSource'), (s) => s.id);
    const next: Record<string, MediaSource> = {};
    for (const s of patched) next[s.id] = stripUndefined(s);
    setMediaSourceEdits(next);
  };

  const handleResetMediaTemplatesView = () => {
    const patchedHeadlines = applyPatchesToRecord(
      baseMediaHeadlineTemplates as any,
      getPatchesForEntity(editorBundle, 'mediaHeadlineTemplates')
    ) as Record<string, string[]>;
    const patchedContent = applyPatchesToRecord(
      baseMediaContentTemplates as any,
      getPatchesForEntity(editorBundle, 'mediaContentTemplates')
    ) as Record<string, string[]>;

    const nextHeadlines: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(patchedHeadlines)) nextHeadlines[k] = Array.isArray(v) ? v.slice() : [];

    const nextContent: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(patchedContent)) nextContent[k] = Array.isArray(v) ? v.slice() : [];

    setMediaHeadlineTemplateEdits(nextHeadlines);
    setMediaContentTemplateEdits(nextContent);
  };

  const handleResetMediaTemplateType = (key: string) => {
    const patchedHeadlines = applyPatchesToRecord(
      baseMediaHeadlineTemplates as any,
      getPatchesForEntity(editorBundle, 'mediaHeadlineTemplates')
    ) as Record<string, string[]>;
    const patchedContent = applyPatchesToRecord(
      baseMediaContentTemplates as any,
      getPatchesForEntity(editorBundle, 'mediaContentTemplates')
    ) as Record<string, string[]>;

    setMediaHeadlineTemplateEdits((prev) => ({
      ...prev,
      [key]: Array.isArray(patchedHeadlines[key]) ? patchedHeadlines[key].slice() : [],
    }));
    setMediaContentTemplateEdits((prev) => ({
      ...prev,
      [key]: Array.isArray(patchedContent[key]) ? patchedContent[key].slice() : [],
    }));
  };

  const handleAddMediaTemplateType = () => {
    const key = newMediaTemplateKey.trim();
    if (!key) return;

    setMediaHeadlineTemplateEdits((prev) => (prev[key] ? prev : { ...prev, [key]: ['New headline template'] }));
    setMediaContentTemplateEdits((prev) => (prev[key] ? prev : { ...prev, [key]: ['New content template'] }));
    setMediaTemplateKey(key);
    setNewMediaTemplateKey('');
  };

  const handleDeleteMediaTemplateType = (key: string) => {
    const isBaseKey = (baseMediaHeadlineTemplates as any)[key] !== undefined || (baseMediaContentTemplates as any)[key] !== undefined;
    if (isBaseKey) {
      handleResetMediaTemplateType(key);
      return;
    }

    setMediaHeadlineTemplateEdits((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setMediaContentTemplateEdits((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const updateMediaTemplateRow = (kind: 'headline' | 'content', key: string, idx: number, value: string) => {
    if (kind === 'headline') {
      setMediaHeadlineTemplateEdits((prev) => {
        const list = (prev[key] || []).slice();
        list[idx] = value;
        return { ...prev, [key]: list };
      });
      return;
    }

    setMediaContentTemplateEdits((prev) => {
      const list = (prev[key] || []).slice();
      list[idx] = value;
      return { ...prev, [key]: list };
    });
  };

  const handleAddMediaTemplateRow = (kind: 'headline' | 'content', key: string) => {
    if (kind === 'headline') {
      setMediaHeadlineTemplateEdits((prev) => ({ ...prev, [key]: [...(prev[key] || []), ''] }));
      return;
    }
    setMediaContentTemplateEdits((prev) => ({ ...prev, [key]: [...(prev[key] || []), ''] }));
  };

  const handleDeleteMediaTemplateRow = (kind: 'headline' | 'content', key: string, idx: number) => {
    if (kind === 'headline') {
      setMediaHeadlineTemplateEdits((prev) => {
        const list = (prev[key] || []).slice();
        list.splice(idx, 1);
        return { ...prev, [key]: list };
      });
      return;
    }

    setMediaContentTemplateEdits((prev) => {
      const list = (prev[key] || []).slice();
      list.splice(idx, 1);
      return { ...prev, [key]: list };
    });
  };

  const handleAddMediaSource = () => {
    const existing = new Set([...baseMediaSources.map((s) => s.id), ...Object.keys(mediaSourceEdits)]);
    let suffix = 1;
    let id = `source_custom_${suffix}`;
    while (existing.has(id)) {
      suffix++;
      id = `source_custom_${suffix}`;
    }

    const nextSource: MediaSource = {
      id,
      name: 'New Source',
      type: 'blog',
      credibility: 50,
      bias: 0,
      reach: 50,
      specialties: [],
      established: 2024,
    };

    setMediaSourceEdits((prev) => ({ ...prev, [id]: nextSource }));
  };

  const handleDeleteMediaSource = (id: string) => {
    setMediaSourceEdits((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleRestoreMediaSource = (id: string) => {
    const base = baseMediaById.get(id);
    if (!base) return;
    setMediaSourceEdits((prev) => ({ ...prev, [id]: stripUndefined(base) }));
  };

  const handleResetPublicDomainView = () => {
    const patched = applyPatchesByKey(basePublicDomainIPs, getPatchesForEntity(editorBundle, 'publicDomainIP'), (p) => p.id);
    const next: Record<string, PublicDomainIP> = {};
    for (const p of patched) next[p.id] = stripUndefined(p);
    setPublicDomainEdits(next);
  };

  const handleAddPublicDomainIP = () => {
    const existing = new Set([...basePublicDomainIPs.map((p) => p.id), ...Object.keys(publicDomainEdits)]);
    let suffix = 1;
    let id = `pd-custom-${suffix}`;
    while (existing.has(id)) {
      suffix++;
      id = `pd-custom-${suffix}`;
    }

    const ip: PublicDomainIP = {
      id,
      name: 'New Public Domain IP',
      domainType: 'literature',
      dateEnteredDomain: '1900-01-01',
      coreElements: [],
      genreFlexibility: [],
      notableAdaptations: [],
      reputationScore: 50,
      adaptationFatigue: 0,
      culturalRelevance: 50,
      requiredElements: [],
      suggestedCharacters: [],
      cost: 0,
    };

    setPublicDomainEdits((prev) => ({ ...prev, [id]: stripUndefined(ip) }));
    setPublicDomainCharactersKey(id);
  };

  const handleDeletePublicDomainIP = (id: string) => {
    setPublicDomainEdits((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleRestorePublicDomainIP = (id: string) => {
    const base = basePublicDomainById.get(id);
    if (!base) return;
    setPublicDomainEdits((prev) => ({ ...prev, [id]: stripUndefined(base) }));
  };

  const handleResetPublicDomainCharactersView = () => {
    const id = publicDomainCharactersKey;
    if (!id) return;

    const patched = applyPatchesByKey(basePublicDomainIPs, getPatchesForEntity(editorBundle, 'publicDomainIP'), (p) => p.id);
    const rec = patched.find((p) => p.id === id) ?? basePublicDomainById.get(id);
    setPublicDomainCharacters(id, ((rec?.suggestedCharacters as ScriptCharacter[] | undefined) || []).map((c) => stripUndefined(c)));
  };

  const handleResetAwardShowsView = () => {
    const patched = applyPatchesByKey(baseAwardShows, getPatchesForEntity(editorBundle, 'awardShow'), (s) => s.id);
    const next: Record<string, AwardShowDefinition> = {};
    for (const s of patched) next[s.id] = stripUndefined(s);
    setAwardShowEdits(next);
  };

  const handleAddAwardShow = () => {
    const existing = new Set([...baseAwardShows.map((s) => s.id), ...Object.keys(awardShowEdits)]);
    let suffix = 1;
    let id = `custom-show-${suffix}`;
    while (existing.has(id)) {
      suffix++;
      id = `custom-show-${suffix}`;
    }

    const show: AwardShowDefinition = {
      id,
      name: 'Custom Awards',
      medium: 'film',
      nominationWeek: 1,
      ceremonyWeek: 1,
      cooldownWeeks: 1,
      eligibilityCutoffWeek: 1,
      prestige: 5,
      momentumBonus: 5,
      categories: [],
    };

    setAwardShowEdits((prev) => ({ ...prev, [id]: stripUndefined(show) }));
    setAwardShowKey(id);
  };

  const handleDeleteAwardShow = (id: string) => {
    setAwardShowEdits((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleRestoreAwardShow = (id: string) => {
    const base = baseAwardShows.find((s) => s.id === id);
    if (!base) return;
    setAwardShowEdits((prev) => ({ ...prev, [id]: stripUndefined(base) }));
  };

  const updateParodyByCharacterIdRow = (idx: number, updates: Partial<NameMappingRow>) => {
    setParodyByCharacterIdRows((prev) => {
      const next = prev.slice();
      next[idx] = { ...next[idx], ...updates };
      return next;
    });
  };

  const updateParodyByTemplateIdRow = (idx: number, updates: Partial<NameMappingRow>) => {
    setParodyByTemplateIdRows((prev) => {
      const next = prev.slice();
      next[idx] = { ...next[idx], ...updates };
      return next;
    });
  };

  const handleAddParodyByCharacterIdRow = () => setParodyByCharacterIdRows((prev) => [...prev, { key: '', value: '' }]);
  const handleAddParodyByTemplateIdRow = () => setParodyByTemplateIdRows((prev) => [...prev, { key: '', value: '' }]);
  const handleDeleteParodyByCharacterIdRow = (idx: number) => setParodyByCharacterIdRows((prev) => prev.filter((_, i) => i !== idx));
  const handleDeleteParodyByTemplateIdRow = (idx: number) => setParodyByTemplateIdRows((prev) => prev.filter((_, i) => i !== idx));

  const handleAddParodyNamesKey = () => {
    const key = newParodyNamesKey.trim();
    if (!key) {
      toast({ title: 'Missing source key', description: 'Enter a parody source key first.', variant: 'destructive' });
      return;
    }
    if (parodyNameKeys.includes(key) || key === parodyNamesKey) {
      toast({ title: 'Already exists', description: `Parody name map "${key}" already exists.`, variant: 'destructive' });
      return;
    }
    setParodyByCharacterIdRows([]);
    setParodyByTemplateIdRows([]);
    setParodyNamesKey(key);
    setNewParodyNamesKey('');
  };

  const updateAwardShow = (id: string, updates: Partial<AwardShowDefinition>) => {
    setAwardShowEdits((prev) => {
      const base = prev[id] ?? (baseAwardShows.find((s) => s.id === id) as AwardShowDefinition);
      return { ...prev, [id]: stripUndefined({ ...base, ...updates }) };
    });
  };

  const updateAwardCategory = (showId: string, idx: number, updates: Partial<AwardCategoryDefinition>) => {
    setAwardShowEdits((prev) => {
      const base = prev[showId] ?? (baseAwardShows.find((s) => s.id === showId) as AwardShowDefinition);
      const categories = (base.categories || []).slice();
      categories[idx] = stripUndefined({ ...categories[idx], ...updates });
      return { ...prev, [showId]: stripUndefined({ ...base, categories }) };
    });
  };

  const updateAwardCategoryEligibility = (
    showId: string,
    idx: number,
    updates: NonNullable<AwardCategoryDefinition['eligibility']>
  ) => {
    const show = awardShowEdits[showId] ?? baseAwardShows.find((item) => item.id === showId);
    const eligibility = show?.categories[idx]?.eligibility ?? {};
    updateAwardCategory(showId, idx, { eligibility: { ...eligibility, ...updates } });
  };

  const handleAddAwardCategory = (showId: string) => {
    setAwardShowEdits((prev) => {
      const base = prev[showId] ?? (baseAwardShows.find((s) => s.id === showId) as AwardShowDefinition);
      const categories = (base.categories || []).slice();
      let suffix = categories.length + 1;
      let id = `category-${suffix}`;
      while (categories.some((category) => category.id === id)) {
        suffix++;
        id = `category-${suffix}`;
      }
      categories.push({ id, name: 'New Category', awardKind: 'studio' });
      return { ...prev, [showId]: stripUndefined({ ...base, categories }) };
    });
  };

  const handleDeleteAwardCategory = (showId: string, idx: number) => {
    setAwardShowEdits((prev) => {
      const base = prev[showId] ?? (baseAwardShows.find((s) => s.id === showId) as AwardShowDefinition);
      const categories = (base.categories || []).slice();
      categories.splice(idx, 1);
      return { ...prev, [showId]: stripUndefined({ ...base, categories }) };
    });
  };

  const handleAddQuickPatch = () => {
    const modId = quickModId.trim();
    if (!modId) return;

    const entityType = quickEntityType;
    const op = quickOp;

    const target = quickTarget.trim() || undefined;
    if ((op === 'update' || op === 'delete') && !target) {
      toast({ title: 'Missing target', description: 'Update/delete patches require a target.', variant: 'destructive' });
      return;
    }

    let payload: any = undefined;
    if (op !== 'delete') {
      const text = quickPayload.trim();
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          toast({ title: 'Invalid payload JSON', description: 'Payload must be valid JSON.', variant: 'destructive' });
          return;
        }
      }
    }

    const patch: Partial<ModPatch> = {
      modId,
      entityType,
      op,
      target,
      payload,
    };

    let next = ensureMod(bundle, modId);
    next = { ...next, patches: [...(next.patches || []), patch as any] };
    next = normalizeModBundle(next);
    syncFromBundle(next);

    toast({ title: 'Patch added', description: 'Added patch to the mod bundle JSON. Click Save to persist.' });
  };

  const applyProviderEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    let next = ensureMod(bundle, modId);
    const baseIds = new Set(baseProviderDeals.map((provider) => provider.id));

    for (const base of baseProviderDeals) {
      const edited = providerEdits[base.id] ?? base;
      const patchId = `providerDeal:${modId}:${base.id}`;
      if (deepEqual(stripUndefined(base), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'providerDeal',
        op: 'update',
        target: base.id,
        payload: stripUndefined(edited),
      });
    }

    for (const [id, edited] of Object.entries(providerEdits)) {
      if (baseIds.has(id)) continue;
      const patchId = `providerDeal:${modId}:${id}`;
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'providerDeal',
        op: 'insert',
        target: id,
        payload: stripUndefined(edited),
      });
    }

    for (const patch of next.patches || []) {
      if (patch.modId !== modId || patch.entityType !== 'providerDeal' || patch.op !== 'insert') continue;
      const target = String(patch.target || '');
      if (!baseIds.has(target) && !providerEdits[target]) next = removePatch(next, patch.id);
    }

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied provider deal edits as patches. Click Save to persist.' });
  };

  const applyPublicDomainEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    let next = ensureMod(bundle, modId);

    const baseIds = new Set(basePublicDomainIPs.map((p) => p.id));
    const desiredIds = new Set(Object.keys(publicDomainEdits));

    for (const base of basePublicDomainIPs) {
      const patchId = `publicDomainIP:${modId}:${base.id}`;
      const edited = publicDomainEdits[base.id];

      if (!edited) {
        next = upsertPatch(next, {
          id: patchId,
          modId,
          entityType: 'publicDomainIP',
          op: 'delete',
          target: base.id,
        });
        continue;
      }

      if (deepEqual(stripUndefined(base), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'publicDomainIP',
        op: 'update',
        target: base.id,
        payload: stripUndefined(edited),
      });
    }

    for (const [id, edited] of Object.entries(publicDomainEdits)) {
      if (baseIds.has(id)) continue;
      const patchId = `publicDomainIP:${modId}:${id}`;
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'publicDomainIP',
        op: 'insert',
        target: id,
        payload: stripUndefined(edited),
      });
    }

    for (const p of (next.patches || []).filter((p) => p.modId === modId && p.entityType === 'publicDomainIP')) {
      const id = String(p.target || p.id.split(':').slice(-1)[0] || '');
      if (!id) continue;
      if (!baseIds.has(id) && !desiredIds.has(id)) {
        next = removePatch(next, p.id);
      }
    }

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied public domain edits as patches. Click Save to persist.' });
  };

  const applyRoleSetEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    const base = baseFranchiseRoleSets[roleSetKey];
    const edited = roleSetRows;
    const patchId = `franchiseRoleSet:${modId}:${roleSetKey}`;

    let next = ensureMod(bundle, modId);
    if ((base && deepEqual(stripUndefined(base), stripUndefined(edited))) || (!base && edited.length === 0)) {
      next = removePatch(next, patchId);
    } else {
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'franchiseRoleSet',
        op: base ? 'update' : 'insert',
        target: roleSetKey,
        payload: stripUndefined(edited),
      });
    }

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied franchise role set edits as a patch. Click Save to persist.' });
  };

  const applyCharacterDbEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    const base = baseFranchiseCharacterDb[characterDbKey];
    const edited = characterDbRows;
    const patchId = `franchiseCharacterDb:${modId}:${characterDbKey}`;

    let next = ensureMod(bundle, modId);
    if ((base && deepEqual(stripUndefined(base), stripUndefined(edited))) || (!base && edited.length === 0)) {
      next = removePatch(next, patchId);
    } else {
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'franchiseCharacterDb',
        op: base ? 'update' : 'insert',
        target: characterDbKey,
        payload: stripUndefined(edited),
      });
    }

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied franchise character DB edits as a patch. Click Save to persist.' });
  };

  const applyTalentEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    let next = ensureMod(bundle, modId);

    for (const base of baseCoreTalent) {
      const baseEdit = pickTalentEdit(base);
      const edited = talentEdits[base.id] ?? baseEdit;
      const patchId = `talent:${modId}:${base.id}`;

      if (deepEqual(stripUndefined(baseEdit), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      const payload = stripUndefined({ ...base, ...edited, specialties: edited.specialties } as any);
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'talent',
        op: 'update',
        target: base.id,
        payload,
      });
    }

    const baseIds = new Set(baseCoreTalent.map((talent) => talent.id));
    for (const [id, edited] of Object.entries(talentEdits)) {
      if (baseIds.has(id)) continue;
      const patchId = `talent:${modId}:${id}`;
      const payload: TalentPerson = {
        ...edited,
        availability: {
          start: new Date('1970-01-01T00:00:00.000Z'),
          end: new Date('9999-12-31T23:59:59.999Z'),
        },
      };
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'talent',
        op: 'insert',
        target: id,
        payload: stripUndefined(payload),
      });
    }

    for (const patch of next.patches || []) {
      if (patch.modId !== modId || patch.entityType !== 'talent' || patch.op !== 'insert') continue;
      const target = String(patch.target || '');
      if (!baseIds.has(target) && !talentEdits[target]) next = removePatch(next, patch.id);
    }

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied talent edits as patches. Click Save to persist.' });
  };

  const applyFranchiseEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    let next = ensureMod(bundle, modId);

    for (const base of baseFranchises) {
      const edited = franchiseEdits[base.id] ?? base;
      const patchId = `franchise:${modId}:${base.id}`;

      if (deepEqual(stripUndefined(base), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'franchise',
        op: 'update',
        target: base.id,
        payload: stripUndefined(edited),
      });
    }

    const baseIds = new Set(baseFranchises.map((franchise) => franchise.id));
    for (const [id, edited] of Object.entries(franchiseEdits)) {
      if (baseIds.has(id)) continue;
      const patchId = `franchise:${modId}:${id}`;
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'franchise',
        op: 'insert',
        target: id,
        payload: stripUndefined(edited),
      });
    }

    for (const patch of next.patches || []) {
      if (patch.modId !== modId || patch.entityType !== 'franchise' || patch.op !== 'insert') continue;
      const target = String(patch.target || '');
      if (!baseIds.has(target) && !franchiseEdits[target]) next = removePatch(next, patch.id);
    }

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied franchise edits as patches. Click Save to persist.' });
  };

  const applyStudioEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    let next = ensureMod(bundle, modId);

    const baseNames = new Set(baseStudioProfiles.map((s) => s.name));

    for (const base of baseStudioProfiles) {
      const patchId = `studioProfile:${modId}:${base.name}`;
      const edited = studioEdits[base.name];

      if (!edited) {
        next = upsertPatch(next, {
          id: patchId,
          modId,
          entityType: 'studioProfile',
          op: 'delete',
          target: base.name,
        });
        continue;
      }

      if (deepEqual(stripUndefined(base), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'studioProfile',
        op: 'update',
        target: base.name,
        payload: stripUndefined(edited),
      });
    }

    for (const [name, edited] of Object.entries(studioEdits)) {
      if (baseNames.has(name)) continue;
      const patchId = `studioProfile:${modId}:${name}`;
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'studioProfile',
        op: 'insert',
        target: name,
        payload: stripUndefined(edited),
      });
    }

    // Prune stale insert patches for custom names that were deleted from the editor view.
    const toRemove: string[] = [];
    for (const p of next.patches || []) {
      if (p.modId !== modId) continue;
      if (p.entityType !== 'studioProfile') continue;
      const t = String(p.target || '');
      if (baseNames.has(t)) continue;
      if (studioEdits[t]) continue;
      toRemove.push(p.id);
    }
    for (const id of toRemove) next = removePatch(next, id);

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied studio profile edits as patches. Click Save to persist.' });
  };

  const applyMediaSourceEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    let next = ensureMod(bundle, modId);

    const baseIds = new Set(baseMediaSources.map((s) => s.id));

    for (const base of baseMediaSources) {
      const patchId = `mediaSource:${modId}:${base.id}`;
      const edited = mediaSourceEdits[base.id];

      if (!edited) {
        next = upsertPatch(next, {
          id: patchId,
          modId,
          entityType: 'mediaSource',
          op: 'delete',
          target: base.id,
        });
        continue;
      }

      if (deepEqual(stripUndefined(base), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'mediaSource',
        op: 'update',
        target: base.id,
        payload: stripUndefined(edited),
      });
    }

    for (const [id, edited] of Object.entries(mediaSourceEdits)) {
      if (baseIds.has(id)) continue;
      const patchId = `mediaSource:${modId}:${id}`;
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'mediaSource',
        op: 'insert',
        target: id,
        payload: stripUndefined(edited),
      });
    }

    // Prune stale insert patches for custom IDs that were deleted from the editor view.
    const toRemove: string[] = [];
    for (const p of next.patches || []) {
      if (p.modId !== modId) continue;
      if (p.entityType !== 'mediaSource') continue;
      const t = String(p.target || '');
      if (baseIds.has(t)) continue;
      if (mediaSourceEdits[t]) continue;
      toRemove.push(p.id);
    }
    for (const id of toRemove) next = removePatch(next, id);

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied media source edits as patches. Click Save to persist.' });
  };

  const applyMediaTemplateEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    let next = ensureMod(bundle, modId);

    const headlineKeys = new Set<string>([...Object.keys(baseMediaHeadlineTemplates), ...Object.keys(mediaHeadlineTemplateEdits)]);
    const contentKeys = new Set<string>([...Object.keys(baseMediaContentTemplates), ...Object.keys(mediaContentTemplateEdits)]);

    for (const p of next.patches || []) {
      if (p.modId !== modId) continue;
      if (p.entityType === 'mediaHeadlineTemplates' && p.target) headlineKeys.add(String(p.target));
      if (p.entityType === 'mediaContentTemplates' && p.target) contentKeys.add(String(p.target));
    }

    for (const key of Array.from(headlineKeys)) {
      const baseList = (baseMediaHeadlineTemplates as any)[key] as string[] | undefined;
      const edited = mediaHeadlineTemplateEdits[key];
      const patchId = `mediaHeadlineTemplates:${modId}:${key}`;

      if (edited === undefined) {
        next = removePatch(next, patchId);
        continue;
      }

      const op: ModOp = baseList !== undefined ? 'update' : 'insert';
      if (deepEqual(stripUndefined(baseList || []), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'mediaHeadlineTemplates',
        op,
        target: key,
        payload: edited,
      });
    }

    for (const key of Array.from(contentKeys)) {
      const baseList = (baseMediaContentTemplates as any)[key] as string[] | undefined;
      const edited = mediaContentTemplateEdits[key];
      const patchId = `mediaContentTemplates:${modId}:${key}`;

      if (edited === undefined) {
        next = removePatch(next, patchId);
        continue;
      }

      const op: ModOp = baseList !== undefined ? 'update' : 'insert';
      if (deepEqual(stripUndefined(baseList || []), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'mediaContentTemplates',
        op,
        target: key,
        payload: edited,
      });
    }

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied media template edits as patches. Click Save to persist.' });
  };

  const applyParodyNamesEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    const baseEntry = baseParodyCharacterNameMap[parodyNamesKey];
    const base = baseEntry ?? {};
    const nextByCharacterId = nameRecordFromRows(parodyByCharacterIdRows);
    const nextByTemplateId = nameRecordFromRows(parodyByTemplateIdRows);

    const edited: ParodyCharacterNameMapEntry = {
      byCharacterId: Object.keys(nextByCharacterId).length ? nextByCharacterId : undefined,
      byTemplateId: Object.keys(nextByTemplateId).length ? nextByTemplateId : undefined,
    };

    const patchPayload: ParodyCharacterNameMapEntry = {
      byCharacterId: namePatchRecordFromRows(base.byCharacterId, parodyByCharacterIdRows) as any,
      byTemplateId: namePatchRecordFromRows(base.byTemplateId, parodyByTemplateIdRows) as any,
    };

    const patchId = `parodyCharacterNames:${modId}:${parodyNamesKey}`;

    let next = ensureMod(bundle, modId);
    if (deepEqual(stripUndefined(base), stripUndefined(edited))) {
      next = removePatch(next, patchId);
    } else {
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'parodyCharacterNames',
        op: baseEntry ? 'update' : 'insert',
        target: parodyNamesKey,
        payload: stripUndefined(patchPayload),
      });
    }

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied parody name edits as a patch. Click Save to persist.' });
  };

  const applyAwardShowEdits = () => {
    const modId = editorModId.trim();
    if (!modId) return;
    if (!isEditorDataReady) return;

    let next = ensureMod(bundle, modId);

    const baseIds = new Set(baseAwardShows.map((s) => s.id));

    for (const base of baseAwardShows) {
      const patchId = `awardShow:${modId}:${base.id}`;
      const edited = awardShowEdits[base.id];

      if (!edited) {
        next = upsertPatch(next, {
          id: patchId,
          modId,
          entityType: 'awardShow',
          op: 'delete',
          target: base.id,
        });
        continue;
      }

      if (deepEqual(stripUndefined(base), stripUndefined(edited))) {
        next = removePatch(next, patchId);
        continue;
      }

      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'awardShow',
        op: 'update',
        target: base.id,
        payload: stripUndefined(edited),
      });
    }

    for (const [id, edited] of Object.entries(awardShowEdits)) {
      if (baseIds.has(id)) continue;
      const patchId = `awardShow:${modId}:${id}`;
      next = upsertPatch(next, {
        id: patchId,
        modId,
        entityType: 'awardShow',
        op: 'insert',
        target: id,
        payload: stripUndefined(edited),
      });
    }

    // Prune stale insert patches for custom IDs that were deleted from the editor view.
    const toRemove: string[] = [];
    for (const p of next.patches || []) {
      if (p.modId !== modId) continue;
      if (p.entityType !== 'awardShow') continue;
      const t = String(p.target || '');
      if (baseIds.has(t)) continue;
      if (awardShowEdits[t]) continue;
      toRemove.push(p.id);
    }
    for (const id of toRemove) next = removePatch(next, id);

    syncFromBundle(next);
    toast({ title: 'Applied', description: 'Applied award show edits as patches. Click Save to persist.' });
  };

  const changedProviderCount = useMemo(() => {
    let changed = 0;
    for (const base of baseProviderDeals) {
      const edited = providerEdits[base.id] ?? base;
      if (!deepEqual(stripUndefined(base), stripUndefined(edited))) changed++;
    }
    return changed;
  }, [baseProviderDeals, providerEdits]);

  const changedPublicDomainCount = useMemo(() => {
    let changed = 0;

    const baseIds = new Set(basePublicDomainIPs.map((p) => p.id));

    for (const base of basePublicDomainIPs) {
      const edited = publicDomainEdits[base.id];
      if (!edited) {
        changed++;
        continue;
      }

      if (!deepEqual(stripUndefined(base), stripUndefined(edited))) changed++;
    }

    for (const id of Object.keys(publicDomainEdits)) {
      if (!baseIds.has(id)) changed++;
    }

    return changed;
  }, [basePublicDomainIPs, publicDomainEdits]);

  const roleSetIsChanged = useMemo(() => {
    const base = (baseFranchiseRoleSets as any)[roleSetKey] ?? [];
    return !deepEqual(stripUndefined(base), stripUndefined(roleSetRows));
  }, [baseFranchiseRoleSets, roleSetKey, roleSetRows]);

  const characterDbIsChanged = useMemo(() => {
    const base = (baseFranchiseCharacterDb as any)[characterDbKey] ?? [];
    return !deepEqual(stripUndefined(base), stripUndefined(characterDbRows));
  }, [baseFranchiseCharacterDb, characterDbKey, characterDbRows]);

  const changedTalentCount = useMemo(() => {
    let changed = 0;
    const baseIds = new Set(baseCoreTalent.map((talent) => talent.id));
    for (const base of baseCoreTalent) {
      const baseEdit = pickTalentEdit(base);
      const edited = talentEdits[base.id] ?? baseEdit;
      if (!deepEqual(stripUndefined(baseEdit), stripUndefined(edited))) changed++;
    }
    for (const id of Object.keys(talentEdits)) {
      if (!baseIds.has(id)) changed++;
    }
    return changed;
  }, [baseCoreTalent, talentEdits]);

  const changedFranchiseCount = useMemo(() => {
    let changed = 0;
    const baseIds = new Set(baseFranchises.map((franchise) => franchise.id));
    for (const base of baseFranchises) {
      const edited = franchiseEdits[base.id] ?? base;
      if (!deepEqual(stripUndefined(base), stripUndefined(edited))) changed++;
    }
    for (const id of Object.keys(franchiseEdits)) {
      if (!baseIds.has(id)) changed++;
    }
    return changed;
  }, [baseFranchises, franchiseEdits]);

  const changedStudioCount = useMemo(() => {
    let changed = 0;

    const baseNames = new Set(baseStudioProfiles.map((s) => s.name));

    for (const base of baseStudioProfiles) {
      const edited = studioEdits[base.name];
      if (!edited) {
        changed++;
        continue;
      }

      if (!deepEqual(stripUndefined(base), stripUndefined(edited))) changed++;
    }

    for (const name of Object.keys(studioEdits)) {
      if (!baseNames.has(name)) changed++;
    }

    return changed;
  }, [baseStudioProfiles, studioEdits]);

  const changedMediaSourceCount = useMemo(() => {
    let changed = 0;

    const baseIds = new Set(baseMediaSources.map((s) => s.id));

    for (const base of baseMediaSources) {
      const edited = mediaSourceEdits[base.id];
      if (!edited) {
        changed++;
        continue;
      }

      if (!deepEqual(stripUndefined(base), stripUndefined(edited))) changed++;
    }

    for (const id of Object.keys(mediaSourceEdits)) {
      if (!baseIds.has(id)) changed++;
    }

    return changed;
  }, [baseMediaSources, mediaSourceEdits]);

  const changedMediaTemplateCount = useMemo(() => {
    let changed = 0;

    const keys = new Set<string>([
      ...Object.keys(baseMediaHeadlineTemplates),
      ...Object.keys(baseMediaContentTemplates),
      ...Object.keys(mediaHeadlineTemplateEdits),
      ...Object.keys(mediaContentTemplateEdits),
    ]);

    for (const key of keys) {
      const baseH = (baseMediaHeadlineTemplates as any)[key] as string[] | undefined;
      const baseC = (baseMediaContentTemplates as any)[key] as string[] | undefined;
      const editedH = mediaHeadlineTemplateEdits[key];
      const editedC = mediaContentTemplateEdits[key];

      const headlineChanged =
        editedH === undefined ? !!baseH : !deepEqual(stripUndefined(baseH || []), stripUndefined(editedH));
      const contentChanged = editedC === undefined ? !!baseC : !deepEqual(stripUndefined(baseC || []), stripUndefined(editedC));

      if (headlineChanged || contentChanged) changed++;
    }

    return changed;
  }, [baseMediaContentTemplates, baseMediaHeadlineTemplates, mediaContentTemplateEdits, mediaHeadlineTemplateEdits]);

  const parodyNamesIsChanged = useMemo(() => {
    const base = (baseParodyCharacterNameMap as any)[parodyNamesKey] ?? ({} as ParodyCharacterNameMapEntry);
    const edited: ParodyCharacterNameMapEntry = {
      byCharacterId: Object.keys(nameRecordFromRows(parodyByCharacterIdRows)).length ? nameRecordFromRows(parodyByCharacterIdRows) : undefined,
      byTemplateId: Object.keys(nameRecordFromRows(parodyByTemplateIdRows)).length ? nameRecordFromRows(parodyByTemplateIdRows) : undefined,
    };
    return !deepEqual(stripUndefined(base), stripUndefined(edited));
  }, [baseParodyCharacterNameMap, parodyNamesKey, parodyByCharacterIdRows, parodyByTemplateIdRows]);

  const awardShowIsChanged = useMemo(() => {
    const edited = awardShowEdits[awardShowKey];
    if (!edited) return false;

    const base = baseAwardShows.find((s) => s.id === awardShowKey);
    if (!base) return true;

    return !deepEqual(stripUndefined(base), stripUndefined(edited));
  }, [awardShowEdits, awardShowKey, baseAwardShows]);

  const awardShowRow = useMemo(() => {
    if (!awardShowKey) return undefined;
    return isEditorDataReady ? awardShowEdits[awardShowKey] : baseAwardShows.find((s) => s.id === awardShowKey);
  }, [awardShowEdits, awardShowKey, baseAwardShows, isEditorDataReady]);
  const awardShowCategories = awardShowRow?.categories ?? [];

  const awardShowsForEditor = useMemo(() => {
    return Object.values(awardShowEdits)
      .slice()
      .sort((a, b) => a.ceremonyWeek - b.ceremonyWeek || a.id.localeCompare(b.id));
  }, [awardShowEdits]);

  const filteredAwardShows = useMemo(() => {
    const query = awardShowSearch.trim().toLowerCase();
    const shows = isEditorDataReady ? awardShowsForEditor : baseAwardShows;
    if (!query) return shows;
    return shows.filter((show) => `${show.id} ${show.name} ${show.medium}`.toLowerCase().includes(query));
  }, [awardShowSearch, awardShowsForEditor, baseAwardShows, isEditorDataReady]);

  const filteredProviders = useMemo(() => {
    const query = providerSearch.trim().toLowerCase();
    return baseProviderDeals
      .filter((provider) => provider.dealKind === providerKind)
      .filter((provider) => {
        const edited = providerEdits[provider.id] ?? provider;
        return !query || `${provider.id} ${edited.name}`.toLowerCase().includes(query);
      });
  }, [baseProviderDeals, providerEdits, providerKind, providerSearch]);

  const handleExportMediaTemplateCsv = () => {
    try {
      const groups: MediaTemplateCsvGroup[] = [];
      for (const key of mediaTemplateKeys) {
        const headlines = mediaHeadlineTemplateEdits[key] ?? baseMediaHeadlineTemplates[key];
        const content = mediaContentTemplateEdits[key] ?? baseMediaContentTemplates[key];
        if (headlines !== undefined) groups.push({ type: 'headline', key, templates: headlines });
        if (content !== undefined) groups.push({ type: 'content', key, templates: content });
      }
      downloadTextFile(`media-templates-${activeSlot}.csv`, serializeMediaTemplateCsv(groups), 'text/csv');
    } catch (error) {
      console.error('Failed to export media template CSV', error);
      toast({ title: 'Export failed', description: 'Could not export media template CSV.', variant: 'destructive' });
    }
  };

  const handleImportMediaTemplateCsvClick = () => {
    importMediaTemplateCsvRef.current?.click();
  };

  const handleImportMediaTemplateCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseMediaTemplateCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Media template CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        if (!result.groups.length) {
          toast({ title: 'No media templates found', description: 'The CSV has headers but no template rows.', variant: 'destructive' });
          return;
        }

        setMediaHeadlineTemplateEdits((previous) => {
          const next = { ...previous };
          for (const group of result.groups) {
            if (group.type === 'headline') next[group.key] = group.templates;
          }
          return next;
        });
        setMediaContentTemplateEdits((previous) => {
          const next = { ...previous };
          for (const group of result.groups) {
            if (group.type === 'content') next[group.key] = group.templates;
          }
          return next;
        });
        setMediaTemplateKey(result.groups[0].key);
        toast({
          title: 'Imported',
          description: `Replaced ${result.groups.length} media template group(s). Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import media template CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const handleExportFranchiseCharacterCsv = () => {
    try {
      downloadTextFile(
        `franchise-characters-${activeSlot}.csv`,
        serializeFranchiseCharacterCsv(characterDbRows),
        'text/csv'
      );
    } catch (error) {
      console.error('Failed to export franchise character CSV', error);
      toast({ title: 'Export failed', description: 'Could not export franchise character CSV.', variant: 'destructive' });
    }
  };

  const handleImportFranchiseCharacterCsvClick = () => {
    importFranchiseCharacterCsvRef.current?.click();
  };

  const handleImportFranchiseCharacterCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseFranchiseCharacterCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Franchise character CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        if (!result.characters.length) {
          toast({ title: 'No characters found', description: 'The CSV has headers but no character rows.', variant: 'destructive' });
          return;
        }

        setCharacterDbRows(result.characters);
        toast({
          title: 'Imported',
          description: `Replaced ${result.characters.length} character row(s) for "${characterDbKey}". Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import franchise character CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const handleExportParodyNameCsv = () => {
    try {
      downloadTextFile(
        `parody-names-${activeSlot}.csv`,
        serializeParodyNameCsv({
          byCharacterId: nameRecordFromRows(parodyByCharacterIdRows),
          byTemplateId: nameRecordFromRows(parodyByTemplateIdRows),
        }),
        'text/csv'
      );
    } catch (error) {
      console.error('Failed to export parody name CSV', error);
      toast({ title: 'Export failed', description: 'Could not export parody name CSV.', variant: 'destructive' });
    }
  };

  const handleImportParodyNameCsvClick = () => {
    importParodyNameCsvRef.current?.click();
  };

  const handleImportParodyNameCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseParodyNameCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Parody name CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        const hasCharacterMap = result.entry.byCharacterId !== undefined;
        const hasTemplateMap = result.entry.byTemplateId !== undefined;
        if (!hasCharacterMap && !hasTemplateMap) {
          toast({ title: 'No mappings found', description: 'The CSV has headers but no mapping rows.', variant: 'destructive' });
          return;
        }

        if (hasCharacterMap) setParodyByCharacterIdRows(nameRowsFromRecord(result.entry.byCharacterId));
        if (hasTemplateMap) setParodyByTemplateIdRows(nameRowsFromRecord(result.entry.byTemplateId));
        toast({
          title: 'Imported',
          description: `Replaced the included mapping sets for "${parodyNamesKey}". Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import parody name CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const handleExportFranchiseRoleCsv = () => {
    try {
      downloadTextFile(
        `franchise-roles-${activeSlot}.csv`,
        serializeFranchiseRoleCsv(roleSetRows),
        'text/csv'
      );
    } catch (error) {
      console.error('Failed to export franchise role CSV', error);
      toast({ title: 'Export failed', description: 'Could not export franchise role CSV.', variant: 'destructive' });
    }
  };

  const handleImportFranchiseRoleCsvClick = () => {
    importFranchiseRoleCsvRef.current?.click();
  };

  const handleImportFranchiseRoleCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseFranchiseRoleCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Franchise role CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        if (!result.roles.length) {
          toast({ title: 'No roles found', description: 'The CSV has headers but no role rows.', variant: 'destructive' });
          return;
        }

        const existingById = new Map(roleSetRows.map((role) => [role.id, role]));
        setRoleSetRows(result.roles.map((role) => {
          const existing = existingById.get(role.id);
          return stripUndefined(existing ? { ...existing, ...role } : role);
        }));
        toast({
          title: 'Imported',
          description: `Replaced ${result.roles.length} role row(s) for "${roleSetKey}". Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import franchise role CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const handleExportProviderDealCsv = () => {
    try {
      const profiles = filteredProviders.map((provider) => providerEdits[provider.id] ?? provider);
      downloadTextFile(`providers-${providerKind}-${activeSlot}.csv`, serializeProviderDealCsv(profiles), 'text/csv');
    } catch (error) {
      console.error('Failed to export provider deal CSV', error);
      toast({ title: 'Export failed', description: 'Could not export provider deal CSV.', variant: 'destructive' });
    }
  };

  const handleImportProviderDealCsvClick = () => {
    importProviderDealCsvRef.current?.click();
  };

  const handleImportProviderDealCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseProviderDealCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Provider CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        if (!result.updates.length) {
          toast({ title: 'No provider rows found', description: 'The CSV has headers but no provider profiles.', variant: 'destructive' });
          return;
        }

        const incompatible = result.updates.find((update) => {
          const base = baseProvidersById.get(update.id);
          return !base || base.dealKind !== providerKind || (update.dealKind && update.dealKind !== base.dealKind);
        });
        if (incompatible) {
          toast({
            title: 'Provider type mismatch',
            description: `"${incompatible.id}" must remain in its original type and match the selected ${providerKind} tab.`,
            variant: 'destructive',
          });
          return;
        }

        setProviderEdits((previous) => {
          const next = { ...previous };
          for (const update of result.updates) {
            const existing = next[update.id] ?? baseProvidersById.get(update.id);
            if (!existing) continue;
            const { requirements, expectations, ...profile } = update;
            next[update.id] = stripUndefined({
              ...existing,
              ...profile,
              requirements: { ...existing.requirements, ...requirements },
              expectations: { ...existing.expectations, ...expectations },
            });
          }
          return next;
        });
        toast({
          title: 'Imported',
          description: `Merged ${result.updates.length} provider profile(s). Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import provider deal CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const selectedProvider = providerEdits[selectedProviderId] ?? baseProvidersById.get(selectedProviderId);

  const publicDomainIPsForEditor = useMemo(() => {
    return Object.values(publicDomainEdits)
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [publicDomainEdits]);

  const filteredPublicDomainIPs = useMemo(() => {
    const q = publicDomainSearch.trim().toLowerCase();
    const list = isEditorDataReady ? publicDomainIPsForEditor : basePublicDomainIPs;
    if (!q) return list;
    return list.filter((p) => `${p.id} ${p.name}`.toLowerCase().includes(q));
  }, [basePublicDomainIPs, isEditorDataReady, publicDomainSearch, publicDomainIPsForEditor]);

  const deletedBasePublicDomainIds = useMemo(() => {
    const out: string[] = [];
    for (const p of basePublicDomainIPs) {
      if (!publicDomainEdits[p.id]) out.push(p.id);
    }
    return out.sort();
  }, [basePublicDomainIPs, publicDomainEdits]);

  const deletedBaseMediaSourceIds = useMemo(() => {
    const out: string[] = [];
    for (const s of baseMediaSources) {
      if (!mediaSourceEdits[s.id]) out.push(s.id);
    }
    return out.sort();
  }, [baseMediaSources, mediaSourceEdits]);

  const deletedBaseStudioNames = useMemo(() => {
    const out: string[] = [];
    for (const s of baseStudioProfiles) {
      if (!studioEdits[s.name]) out.push(s.name);
    }
    return out.sort();
  }, [baseStudioProfiles, studioEdits]);

  const deletedBaseAwardShowIds = useMemo(() => {
    const out: string[] = [];
    for (const s of baseAwardShows) {
      if (!awardShowEdits[s.id]) out.push(s.id);
    }
    return out.sort();
  }, [awardShowEdits, baseAwardShows]);

  const filteredTalent = useMemo(() => {
    const q = talentSearch.trim().toLowerCase();
    const talent = Object.values(talentEdits).sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return talent;
    return talent.filter((person) => `${person.id} ${person.name}`.toLowerCase().includes(q));
  }, [talentEdits, talentSearch]);

  const selectedTalent = selectedTalentId ? talentEdits[selectedTalentId] ?? null : null;
  const selectedActingSkills = selectedTalent?.type === 'actor'
    ? selectedTalent.actingSkills ?? buildTalentSkills('actor', selectedTalent, selectedTalent.id)
    : null;
  const selectedDirectingSkills = selectedTalent?.type === 'director'
    ? selectedTalent.directingSkills ?? buildTalentSkills('director', selectedTalent, selectedTalent.id)
    : null;

  const handleExportTalentCsv = () => {
    try {
      downloadTextFile(`talent-${activeSlot}.csv`, serializeTalentCsv(filteredTalent), 'text/csv');
    } catch (error) {
      console.error('Failed to export talent CSV', error);
      toast({ title: 'Export failed', description: 'Could not export talent CSV.', variant: 'destructive' });
    }
  };

  const handleImportTalentCsvClick = () => {
    importTalentCsvRef.current?.click();
  };

  const handleImportTalentCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseTalentCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Talent CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        if (!result.updates.length) {
          toast({ title: 'No talent rows found', description: 'The CSV has headers but no profile rows.', variant: 'destructive' });
          return;
        }

        setTalentEdits((previous) => {
          const next = { ...previous };
          for (const update of result.updates) {
            const base = baseTalentById.get(update.id);
            const existing = next[update.id] ??
              (base ? pickTalentEdit(base) : makeDefaultTalentEdit(update.id, update.name || 'Imported Talent'));
            const { actingSkills: importedActingSkills, directingSkills: importedDirectingSkills, ...profileUpdate } = update;
            const merged: TalentEdit = { ...existing, ...profileUpdate };
            if (importedActingSkills) {
              merged.actingSkills = {
                ...(existing.actingSkills ?? buildTalentSkills('actor', existing, update.id)),
                ...importedActingSkills,
              };
            }
            if (importedDirectingSkills) {
              merged.directingSkills = {
                ...(existing.directingSkills ?? buildTalentSkills('director', existing, update.id)),
                ...importedDirectingSkills,
              };
            }
            next[update.id] = stripUndefined(merged);
          }
          return next;
        });
        toast({
          title: 'Imported',
          description: `Merged ${result.updates.length} talent profile(s). Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import talent CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const filteredFranchises = useMemo(() => {
    const q = franchiseSearch.trim().toLowerCase();
    const franchises = Object.values(franchiseEdits).sort((a, b) => a.title.localeCompare(b.title));
    if (!q) return franchises;
    return franchises.filter((franchise) => `${franchise.id} ${franchise.title}`.toLowerCase().includes(q));
  }, [franchiseEdits, franchiseSearch]);

  const handleExportFranchiseCsv = () => {
    try {
      downloadTextFile(`franchises-${activeSlot}.csv`, serializeFranchiseCsv(filteredFranchises), 'text/csv');
    } catch (error) {
      console.error('Failed to export franchise CSV', error);
      toast({ title: 'Export failed', description: 'Could not export franchise CSV.', variant: 'destructive' });
    }
  };

  const handleImportFranchiseCsvClick = () => {
    importFranchiseCsvRef.current?.click();
  };

  const handleImportFranchiseCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseFranchiseCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Franchise CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        if (!result.updates.length) {
          toast({ title: 'No franchise rows found', description: 'The CSV has headers but no franchise rows.', variant: 'destructive' });
          return;
        }

        setFranchiseEdits((previous) => {
          const next = { ...previous };
          for (const update of result.updates) {
            const existing = next[update.id] ?? baseFranchiseById.get(update.id) ??
              makeDefaultFranchiseEdit(update.id, update.title || 'Imported Franchise');
            next[update.id] = stripUndefined({ ...existing, ...update });
          }
          return next;
        });
        toast({
          title: 'Imported',
          description: `Merged ${result.updates.length} franchise profile(s). Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import franchise CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const studiosForEditor = useMemo(() => {
    return Object.values(studioEdits)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [studioEdits]);

  const filteredStudios = useMemo(() => {
    const q = studioSearch.trim().toLowerCase();
    const list = isEditorDataReady ? studiosForEditor : baseStudioProfiles;
    if (!q) return list;
    return list.filter((s) => s.name.toLowerCase().includes(q));
  }, [baseStudioProfiles, isEditorDataReady, studioSearch, studiosForEditor]);

  const handleExportStudioProfileCsv = () => {
    try {
      downloadTextFile(`studio-profiles-${activeSlot}.csv`, serializeStudioProfileCsv(filteredStudios), 'text/csv');
    } catch (error) {
      console.error('Failed to export studio profile CSV', error);
      toast({ title: 'Export failed', description: 'Could not export studio profile CSV.', variant: 'destructive' });
    }
  };

  const handleImportStudioProfileCsvClick = () => {
    importStudioProfileCsvRef.current?.click();
  };

  const handleImportStudioProfileCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseStudioProfileCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Studio profile CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        if (!result.updates.length) {
          toast({ title: 'No studio rows found', description: 'The CSV has headers but no studio profiles.', variant: 'destructive' });
          return;
        }

        const requiredForNew: Array<keyof StudioProfile> = [
          'personality',
          'budget',
          'reputation',
          'specialties',
          'businessTendency',
          'riskTolerance',
          'releaseFrequency',
          'brandIdentity',
        ];
        const missing = result.updates.flatMap((update) => {
          if (studioEdits[update.name] || baseStudioByName.has(update.name)) return [];
          return requiredForNew.filter((field) => update[field] === undefined).map((field) => `${update.name}: ${field}`);
        });
        if (missing.length) {
          toast({
            title: 'New studio profiles are incomplete',
            description: `Provide all required fields for new profiles: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ` (+${missing.length - 3} more)` : ''}.`,
            variant: 'destructive',
          });
          return;
        }

        setStudioEdits((previous) => {
          const next = { ...previous };
          for (const update of result.updates) {
            const existing = next[update.name] ?? baseStudioByName.get(update.name);
            if (existing) {
              next[update.name] = stripUndefined({ ...existing, ...update });
            } else if (isCompleteStudioProfileCsvUpdate(update)) {
              next[update.name] = stripUndefined(update);
            }
          }
          return next;
        });
        toast({
          title: 'Imported',
          description: `Merged ${result.updates.length} studio profile(s). Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import studio profile CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const handleExportAwardShowCsv = () => {
    try {
      downloadTextFile(`award-shows-${activeSlot}.csv`, serializeAwardShowCsv(filteredAwardShows), 'text/csv');
    } catch (error) {
      console.error('Failed to export award show CSV', error);
      toast({ title: 'Export failed', description: 'Could not export award show CSV.', variant: 'destructive' });
    }
  };

  const handleImportAwardShowCsvClick = () => {
    importAwardShowCsvRef.current?.click();
  };

  const handleImportAwardShowCsv: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    file.text()
      .then((text) => {
        const result = parseAwardShowCsv(text);
        if (result.errors.length) {
          toast({
            title: 'Award show CSV validation failed',
            description: `${result.errors[0]}${result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ''}`,
            variant: 'destructive',
          });
          return;
        }
        if (!result.shows.length) {
          toast({ title: 'No award shows found', description: 'The CSV has headers but no award show rows.', variant: 'destructive' });
          return;
        }

        setAwardShowEdits((previous) => {
          const next = { ...previous };
          for (const show of result.shows) next[show.id] = stripUndefined(show);
          return next;
        });
        toast({
          title: 'Imported',
          description: `Replaced ${result.shows.length} award show definition(s) by ID. Click Apply changes to stage them in this mod.`,
        });
      })
      .catch((error: unknown) => {
        console.error('Failed to import award show CSV', error);
        toast({ title: 'Import failed', description: 'Could not read the selected CSV file.', variant: 'destructive' });
      });
  };

  const mediaTemplateKeys = useMemo(() => {
    return Array.from(
      new Set([
        ...Object.keys(baseMediaHeadlineTemplates),
        ...Object.keys(baseMediaContentTemplates),
        ...Object.keys(mediaHeadlineTemplateEdits),
        ...Object.keys(mediaContentTemplateEdits),
      ])
    ).sort((a, b) => a.localeCompare(b));
  }, [baseMediaContentTemplates, baseMediaHeadlineTemplates, mediaContentTemplateEdits, mediaHeadlineTemplateEdits]);

  const mediaSourcesForEditor = useMemo(() => {
    return Object.values(mediaSourceEdits)
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [mediaSourceEdits]);

  const filteredMediaSources = useMemo(() => {
    const q = mediaSourceSearch.trim().toLowerCase();
    const list = isEditorDataReady ? mediaSourcesForEditor : baseMediaSources;
    if (!q) return list;
    return list.filter((s) => `${s.id} ${s.name}`.toLowerCase().includes(q));
  }, [baseMediaSources, isEditorDataReady, mediaSourceSearch, mediaSourcesForEditor]);

  const handleExportMediaSourcesCsv = () => {
    const headers = ['id', 'name', 'type', 'credibility', 'bias', 'reach', 'established', 'specialties'];
    const rows = filteredMediaSources.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      credibility: String(s.credibility),
      bias: String(s.bias),
      reach: String(s.reach),
      established: String(s.established),
      specialties: joinListCell((s.specialties || []) as any),
    }));

    const csv = toCsv(headers, rows);
    try {
      downloadTextFile(`media-sources-${activeSlot}.csv`, csv, 'text/csv');
    } catch {
      toast({ title: 'Export failed', description: 'Could not export CSV.', variant: 'destructive' });
    }
  };

  const handleImportMediaSourcesCsvClick = () => {
    importMediaSourceCsvRef.current?.click();
  };

  const handleImportMediaSourcesCsv: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    file
      .text()
      .then((text) => {
        const parsed = parseCsv(text);
        const rows = parsed.rows.map((r) => {
          const next: Record<string, string> = {};
          for (const [k, v] of Object.entries(r)) next[k.toLowerCase()] = v;
          return next;
        });

        const allowedTypes = new Set<MediaSource['type']>(['newspaper', 'magazine', 'blog', 'social_media', 'trade_publication', 'tv_network']);

        setMediaSourceEdits((prev) => {
          const next = { ...prev };

          for (const row of rows) {
            const id = (row.id || '').trim();
            if (!id) continue;

            const base = next[id] ?? baseMediaById.get(id);
            const incomingType = (row.type || '').trim();
            const type = (allowedTypes.has(incomingType as any) ? (incomingType as any) : undefined) ?? (base?.type ?? 'blog');

            const merged: MediaSource = {
              id,
              name: (row.name || base?.name || '').trim() || 'Media Source',
              type,
              credibility: Number(row.credibility || base?.credibility || 0) || 0,
              bias: Number(row.bias || base?.bias || 0) || 0,
              reach: Number(row.reach || base?.reach || 0) || 0,
              established: Number(row.established || base?.established || 0) || 0,
              specialties: splitListCell(row.specialties || joinListCell((base?.specialties || []) as any)) as any,
            };

            next[id] = stripUndefined(merged);
          }

          return next;
        });

        toast({ title: 'Imported', description: 'Imported media sources from CSV (merged). Click Apply to generate patches.' });
      })
      .catch(() => {
        toast({ title: 'Import failed', description: 'Could not read CSV file.', variant: 'destructive' });
      });
  };

  const handleExportPublicDomainCsv = () => {
    const headers = [
      'id',
      'name',
      'domainType',
      'reputationScore',
      'adaptationFatigue',
      'culturalRelevance',
      'dateEnteredDomain',
      'lastAdaptationDate',
      'cost',
      'genreFlexibility',
      'coreElements',
      'requiredElements',
      'notableAdaptations',
      'description',
    ];

    const rows = filteredPublicDomainIPs.map((p) => ({
      id: p.id,
      name: p.name,
      domainType: p.domainType,
      reputationScore: String(p.reputationScore),
      adaptationFatigue: String(p.adaptationFatigue ?? 0),
      culturalRelevance: String(p.culturalRelevance ?? 0),
      dateEnteredDomain: p.dateEnteredDomain,
      lastAdaptationDate: p.lastAdaptationDate ?? '',
      cost: String(p.cost ?? 0),
      genreFlexibility: joinListCell((p.genreFlexibility || []) as any),
      coreElements: joinListCell(p.coreElements || []),
      requiredElements: joinListCell(p.requiredElements || []),
      notableAdaptations: joinListCell(p.notableAdaptations || []),
      description: p.description ?? '',
    }));

    const csv = toCsv(headers, rows);
    try {
      downloadTextFile(`public-domain-${activeSlot}.csv`, csv, 'text/csv');
    } catch {
      toast({ title: 'Export failed', description: 'Could not export CSV.', variant: 'destructive' });
    }
  };

  const handleImportPublicDomainCsvClick = () => {
    importPublicDomainCsvRef.current?.click();
  };

  const handleImportPublicDomainCsv: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    file
      .text()
      .then((text) => {
        const parsed = parseCsv(text);
        const rows = parsed.rows.map((r) => {
          const next: Record<string, string> = {};
          for (const [k, v] of Object.entries(r)) next[k.toLowerCase()] = v;
          return next;
        });

        const allowedTypes = new Set(['literature', 'mythology', 'folklore', 'historical', 'religious']);

        setPublicDomainEdits((prev) => {
          const next = { ...prev };

          for (const row of rows) {
            const id = (row.id || '').trim();
            if (!id) continue;

            const base = next[id] ?? basePublicDomainById.get(id);
            const incomingType = (row.domaintype || '').trim();
            const domainType = (allowedTypes.has(incomingType) ? incomingType : undefined) ?? (base?.domainType ?? 'literature');

            const merged: PublicDomainIP = {
              id,
              name: (row.name || base?.name || '').trim() || 'Public Domain IP',
              domainType: domainType as any,
              reputationScore: Number(row.reputationscore || base?.reputationScore || 0) || 0,
              adaptationFatigue: Number(row.adaptationfatigue || base?.adaptationFatigue || 0) || 0,
              culturalRelevance: Number(row.culturalrelevance || base?.culturalRelevance || 0) || 0,
              dateEnteredDomain: (row.dateentereddomain || base?.dateEnteredDomain || '').trim() || '1900-01-01',
              lastAdaptationDate: (row.lastadaptationdate || base?.lastAdaptationDate || '').trim() || undefined,
              cost: Number(row.cost || base?.cost || 0) || 0,
              genreFlexibility: splitListCell(row.genreflexibility || joinListCell((base?.genreFlexibility || []) as any)) as any,
              coreElements: splitListCell(row.coreelements || joinListCell(base?.coreElements || [])),
              requiredElements: splitListCell(row.requiredelements || joinListCell(base?.requiredElements || [])),
              notableAdaptations: splitListCell(row.notableadaptations || joinListCell(base?.notableAdaptations || [])),
              suggestedCharacters: base?.suggestedCharacters || [],
              description: (row.description || base?.description || '').trim() || undefined,
            };

            next[id] = stripUndefined(merged);
          }

          return next;
        });

        toast({ title: 'Imported', description: 'Imported public domain IPs from CSV (merged). Click Apply to generate patches.' });
      })
      .catch(() => {
        toast({ title: 'Import failed', description: 'Could not read CSV file.', variant: 'destructive' });
      });
  };

  const handleResetProviderRow = (id: ProviderId) => {
    const base = baseProvidersById.get(id);
    if (!base) return;
    setProviderEdits((prev) => ({ ...prev, [id]: stripUndefined(base) }));
  };

  const handleResetPublicDomainRow = (id: string) => {
    const base = basePublicDomainById.get(id);
    setPublicDomainEdits((prev) => {
      if (base) return { ...prev, [id]: stripUndefined(base) };
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleResetTalentRow = (id: string) => {
    const base = baseTalentById.get(id);
    setTalentEdits((prev) => {
      if (base) return { ...prev, [id]: pickTalentEdit(base) };
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (!base && selectedTalentId === id) setSelectedTalentId(null);
  };

  const handleResetFranchiseRow = (id: string) => {
    const base = baseFranchiseById.get(id);
    setFranchiseEdits((prev) => {
      if (base) return { ...prev, [id]: stripUndefined(base) };
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleResetStudioRow = (name: string) => {
    const base = baseStudioByName.get(name);
    setStudioEdits((prev) => {
      if (base) return { ...prev, [name]: stripUndefined(base) };
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleResetMediaSourceRow = (id: string) => {
    const base = baseMediaById.get(id);
    setMediaSourceEdits((prev) => {
      if (base) return { ...prev, [id]: stripUndefined(base) };
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleResetParodyNames = () => {
    const patched = applyPatchesToRecord(
      baseParodyCharacterNameMap as any,
      getPatchesForEntity(editorBundle, 'parodyCharacterNames')
    ) as Record<string, ParodyCharacterNameMapEntry>;
    const base = patched[parodyNamesKey] ?? ({} as ParodyCharacterNameMapEntry);
    setParodyByCharacterIdRows(nameRowsFromRecord(base.byCharacterId));
    setParodyByTemplateIdRows(nameRowsFromRecord(base.byTemplateId));
  };

  const handleResetAwardShow = () => {
    const base = baseAwardShows.find((s) => s.id === awardShowKey);
    setAwardShowEdits((prev) => {
      if (base) return { ...prev, [awardShowKey]: stripUndefined(base) };
      const next = { ...prev };
      delete next[awardShowKey];
      return next;
    });
  };

  const openConfirm = (state: ConfirmState, onConfirm: () => void) => {
    confirmActionRef.current = onConfirm;
    setConfirmState(state);
    setConfirmOpen(true);
  };

  const closeConfirm = () => {
    setConfirmOpen(false);
    setConfirmState(null);
    confirmActionRef.current = null;
  };

  const handleConfirm = () => {
    const action = confirmActionRef.current;
    closeConfirm();
    action?.();
  };

  const confirmDelete = (description: string, onConfirm: () => void, title: string = 'Delete?', actionLabel: string = 'Delete') => {
    openConfirm(
      {
        title,
        description,
        actionLabel,
        destructive: true,
      },
      onConfirm
    );
  };

  return (
    <>
      {showDatabaseControls ? (
        <DatabaseManagerDialog
          open={dbManagerOpen}
          onOpenChange={setDbManagerOpen}
          onDatabaseChanged={(db) => handleDatabaseChange(db)}
        />
      ) : null}

      <AlertDialog open={clearConfirmOpen} onOpenChange={setClearConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes. Clearing will discard your edits for database "{activeSlot}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                setClearConfirmOpen(false);
                doClearMods();
              }}
            >
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeConfirm();
            return;
          }
          setConfirmOpen(true);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmState?.title ?? 'Confirm'}</AlertDialogTitle>
            <AlertDialogDescription>{confirmState?.description ?? ''}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={closeConfirm}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirmState?.destructive
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
              onClick={handleConfirm}
            >
              {confirmState?.actionLabel ?? 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={franchiseJsonEdit !== null}
        onOpenChange={(open) => {
          if (!open) {
            setFranchiseJsonEdit(null);
            setFranchiseJsonError(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit franchise data</DialogTitle>
            <DialogDescription>
              Edit every field in this franchise record. The ID is fixed so related characters and saves remain linked.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={franchiseJsonEdit?.value ?? ''}
            onChange={(event) => {
              setFranchiseJsonEdit((current) => current ? { ...current, value: event.target.value } : current);
              setFranchiseJsonError(null);
            }}
            className="min-h-[55vh] font-mono text-xs"
            spellCheck={false}
          />
          {franchiseJsonError ? (
            <p className="text-sm text-destructive" role="alert">{franchiseJsonError}</p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFranchiseJsonEdit(null)}>Cancel</Button>
            <Button onClick={applyFranchiseJsonEdit}>Apply record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Mods</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {activeSlot === 'default' ? <Badge variant="secondary">default (read-only)</Badge> : null}
            {isDirty ? <Badge variant="outline">unsaved</Badge> : null}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {showDatabaseControls ? (
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Database</Label>
              <Select value={activeSlot} onValueChange={handleDatabaseChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Select database" />
                </SelectTrigger>
                <SelectContent>
                  {listModSlots().map((slot) => (
                    <SelectItem key={slot} value={slot}>
                      {getModSlotLabel(slot)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="text-xs text-muted-foreground">
                Databases isolate mod bundles and saves. Use Manage… to duplicate/rename/delete.
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Database</Label>
              <Input value={activeSlot} readOnly />
            </div>
          )}

          <div className="flex flex-wrap items-end justify-end gap-2 lg:col-span-2">
            {showDatabaseControls ? (
              <Button size="sm" variant="secondary" onClick={() => setDbManagerOpen(true)}>
                Manage…
              </Button>
            ) : null}
            <Button size="sm" variant="secondary" onClick={handleReload}>
              Reload
            </Button>
            <Button size="sm" onClick={handleSave} disabled={activeSlot === 'default'}>
              Save
            </Button>
            <Button size="sm" variant="secondary" disabled={activeSlot === 'default'} onClick={handleClear}>
              Clear
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <Input ref={importRef} type="file" accept="application/json,.json" className="hidden" onChange={handleImportFile} />
        <Input ref={importPackageRef} type="file" accept="application/json,.json" className="hidden" onChange={handleInstallPackage} />
        <Input ref={importFranchiseCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportFranchiseCsv} />
        <Input ref={importTalentCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportTalentCsv} />
        <Input ref={importStudioProfileCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportStudioProfileCsv} />
        <Input ref={importAwardShowCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportAwardShowCsv} />
        <Input ref={importProviderDealCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportProviderDealCsv} />
        <Input ref={importMediaTemplateCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportMediaTemplateCsv} />
        <Input ref={importFranchiseCharacterCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportFranchiseCharacterCsv} />
        <Input ref={importParodyNameCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportParodyNameCsv} />
        <Input ref={importFranchiseRoleCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportFranchiseRoleCsv} />
        <Input ref={importMediaSourceCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportMediaSourcesCsv} />
        <Input ref={importPublicDomainCsvRef} type="file" accept="text/csv,.csv" className="hidden" onChange={handleImportPublicDomainCsv} />

        <Alert variant={databaseCheck.valid ? 'default' : 'destructive'}>
          <AlertTitle>
            Database health check: {databaseCheck.valid ? 'Passed' : 'Failed'}
            {databaseCheck.valid && databaseCheck.warnings.length > 0
              ? ` (${databaseCheck.warnings.length} warning${databaseCheck.warnings.length === 1 ? '' : 's'})`
              : ''}
          </AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              Checks the current draft{isDirty ? ', including unsaved changes' : ''} for valid JSON, bundle structure,
              supported patch types, and required patch data. A pass cannot guarantee every runtime gameplay issue.
            </p>
            {modLoadPlan.length > 0 ? (
              <details className="rounded border border-border/60 p-2">
                <summary className="cursor-pointer font-medium">
                  Mod load plan: {loadedModCount} of {modLoadPlan.length} loaded
                </summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5">
                  {modLoadPlan.map((diagnostic) => (
                    <li key={diagnostic.mod.id}>
                      <span className="font-medium">{diagnostic.mod.name}</span>
                      <span className="ml-2 font-mono text-xs">({diagnostic.mod.id})</span>
                      {diagnostic.loaded ? (
                        <span className="ml-2 text-xs text-muted-foreground">loaded</span>
                      ) : (
                        <span className="ml-2 text-xs text-destructive">{diagnostic.reason}</span>
                      )}
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
            {databaseCheck.errors.length > 0 || databaseCheck.warnings.length > 0 ? (
              <ul className="max-h-40 list-disc space-y-1 overflow-y-auto pl-5">
                {databaseCheck.errors.map((error, index) => (
                  <li key={`error-${index}`}>Error: {error}</li>
                ))}
                {databaseCheck.warnings.map((warning, index) => (
                  <li key={`warning-${index}`}>Warning: {warning}</li>
                ))}
              </ul>
            ) : (
              <p>No structural problems detected.</p>
            )}
          </AlertDescription>
        </Alert>
        {saveFailure ? (
          <Alert variant="destructive">
            <AlertTitle>Database save failed</AlertTitle>
            <AlertDescription>{saveFailure}</AlertDescription>
          </Alert>
        ) : null}

        <Tabs defaultValue="database" className="w-full">
          <TabsList>
            <TabsTrigger value="database">Database editor</TabsTrigger>
            <TabsTrigger value="json">Raw JSON</TabsTrigger>
          </TabsList>

          <TabsContent value="database" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Editing mod</Label>
                <Select value={editorModId} onValueChange={(v) => {
                  setEditorModId(v);
                  setQuickModId(v);
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select mod" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from(new Set([...(bundle.mods || []).map((m) => m.id), editorModId]))
                      .filter((id) => !!id)
                      .map((id) => (
                        <SelectItem key={id} value={id}>
                          {id}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1 lg:col-span-2">
                <Label className="text-xs text-muted-foreground">Create new mod</Label>
                <div className="flex gap-2">
                  <Input value={newModId} onChange={(e) => setNewModId(e.target.value)} placeholder="e.g. real-world" />
                  <Button size="sm" variant="secondary" onClick={handleCreateMod}>
                    Create
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Enabled</Label>
                <div className="h-10 flex items-center">
                  <Switch checked={selectedMod?.enabled ?? true} onCheckedChange={(checked) => handleUpdateMod({ enabled: checked })} />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Priority</Label>
                <Input
                  value={String(selectedMod?.priority ?? 0)}
                  onChange={(e) => handleUpdateMod({ priority: Number(e.target.value) || 0 })}
                  type="number"
                />
              </div>

              <div className="space-y-1 lg:col-span-2">
                <Label className="text-xs text-muted-foreground">Name</Label>
                <Input value={selectedMod?.name ?? editorModId} onChange={(e) => handleUpdateMod({ name: e.target.value })} />
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Version</Label>
                <Input
                  value={selectedMod?.version ?? DEFAULT_MOD_VERSION}
                  onChange={(e) => handleUpdateMod({ version: e.target.value })}
                  placeholder={DEFAULT_MOD_VERSION}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Mod API version</Label>
                <Input
                  value={String(selectedMod?.apiVersion ?? MOD_API_VERSION)}
                  onChange={(e) => handleUpdateMod({ apiVersion: Number(e.target.value) || MOD_API_VERSION })}
                  type="number"
                  min={1}
                  max={MOD_API_VERSION}
                  step={1}
                />
              </div>

              <div className="space-y-1 lg:col-span-2">
                <Label className="text-xs text-muted-foreground">Author</Label>
                <Input value={selectedMod?.author ?? ''} onChange={(e) => handleUpdateMod({ author: e.target.value || undefined })} />
              </div>

              <div className="space-y-1 lg:col-span-4">
                <Label className="text-xs text-muted-foreground">Description</Label>
                <Textarea
                  value={selectedMod?.description ?? ''}
                  onChange={(e) => handleUpdateMod({ description: e.target.value || undefined })}
                  rows={2}
                />
              </div>

              <div className="space-y-1 lg:col-span-2">
                <Label className="text-xs text-muted-foreground">Dependencies (mod IDs, comma-separated)</Label>
                <Input
                  value={(selectedMod?.dependencies ?? []).join(', ')}
                  onChange={(e) => {
                    const dependencies = Array.from(new Set(e.target.value.split(',').map((id) => id.trim()).filter(Boolean)));
                    handleUpdateMod({ dependencies: dependencies.length ? dependencies : undefined });
                  }}
                  placeholder="base-content, character-pack"
                />
              </div>

              <div className="space-y-1 lg:col-span-2">
                <Label className="text-xs text-muted-foreground">Conflicts (mod IDs, comma-separated)</Label>
                <Input
                  value={(selectedMod?.conflicts ?? []).join(', ')}
                  onChange={(e) => {
                    const conflicts = Array.from(new Set(e.target.value.split(',').map((id) => id.trim()).filter(Boolean)));
                    handleUpdateMod({ conflicts: conflicts.length ? conflicts : undefined });
                  }}
                  placeholder="alternate-overhaul"
                />
              </div>
            </div>

            {!isEditorDataReady ? <p className="text-sm text-muted-foreground">Loading mod data…</p> : null}

            <Separator />

            <Tabs defaultValue="providerDeals" className="w-full">
              <TabsList className="flex flex-wrap">
                <TabsTrigger value="providerDeals">Networks & Streaming</TabsTrigger>
                <TabsTrigger value="publicDomain">Public Domain IP</TabsTrigger>
                <TabsTrigger value="pdCharacters">PD Characters</TabsTrigger>
                <TabsTrigger value="franchiseRoles">Franchise Roles</TabsTrigger>
                <TabsTrigger value="franchiseCharacters">Franchise Characters</TabsTrigger>
                <TabsTrigger value="talent">Talent Profiles</TabsTrigger>
                <TabsTrigger value="franchises">Franchises</TabsTrigger>
                <TabsTrigger value="awardShows">Award Shows</TabsTrigger>
                <TabsTrigger value="studios">Studios</TabsTrigger>
                <TabsTrigger value="mediaSources">Media Sources</TabsTrigger>
                <TabsTrigger value="mediaTemplates">Media Templates</TabsTrigger>
                <TabsTrigger value="parodyNames">Parody Names</TabsTrigger>
                <TabsTrigger value="playerCircleDrama">Circle Drama</TabsTrigger>
              </TabsList>

              <TabsContent value="providerDeals" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Networks & streaming platforms: <span className="font-medium text-foreground">{changedProviderCount}</span> changed
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={handleImportProviderDealCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportProviderDealCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" onClick={applyProviderEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  CSV list fields use <code>|</code>. Imports merge by provider ID and must match the selected platform/network type.
                </p>

                <Tabs value={providerKind} onValueChange={(value) => handleProviderKindChange(value as DealKind)}>
                  <TabsList>
                    <TabsTrigger value="streaming">Streaming platforms</TabsTrigger>
                    <TabsTrigger value="cable">TV networks</TabsTrigger>
                  </TabsList>
                  <div className="mt-3 grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
                    <section className="space-y-2" aria-label={`${providerKind} providers`}>
                      <Input value={providerSearch} onChange={(event) => setProviderSearch(event.target.value)} placeholder="Search providers..." />
                      <div className="max-h-[28rem] space-y-1 overflow-y-auto rounded-md border p-1">
                        {filteredProviders.map((provider) => {
                          const edited = providerEdits[provider.id] ?? provider;
                          return (
                            <Button
                              key={provider.id}
                              type="button"
                              variant={selectedProviderId === provider.id ? 'secondary' : 'ghost'}
                              className="h-auto w-full justify-start py-2 text-left"
                              onClick={() => setSelectedProviderId(provider.id)}
                            >
                              <span className="min-w-0">
                                <span className="block truncate">{edited.name}</span>
                                <span className="block font-mono text-xs text-muted-foreground">{provider.id}</span>
                              </span>
                            </Button>
                          );
                        })}
                        {filteredProviders.length === 0 && <p className="p-3 text-sm text-muted-foreground">No providers match.</p>}
                      </div>
                    </section>

                    {selectedProvider && (
                      <section className="min-w-0 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="font-semibold">{selectedProvider.name}</h3>
                            <p className="font-mono text-xs text-muted-foreground">{selectedProvider.id}</p>
                          </div>
                          <Button size="sm" variant="ghost" onClick={() => handleResetProviderRow(selectedProvider.id)}>Reset profile</Button>
                        </div>

                        <Tabs defaultValue="profile">
                          <TabsList className="flex h-auto flex-wrap">
                            <TabsTrigger value="profile">Profile</TabsTrigger>
                            <TabsTrigger value="deal">Deal terms</TabsTrigger>
                            <TabsTrigger value="requirements">Requirements</TabsTrigger>
                            <TabsTrigger value="audience">Audience</TabsTrigger>
                          </TabsList>
                          <TabsContent value="profile" className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                              <Label htmlFor="provider-profile-name">Provider name</Label>
                              <Input id="provider-profile-name" value={selectedProvider.name} onChange={(event) => updateProvider(selectedProvider.id, { name: event.target.value })} />
                            </div>
                            <div className="space-y-1">
                              <Label>Provider type</Label>
                              <p className="rounded-md border px-3 py-2 text-sm">{selectedProvider.dealKind === 'streaming' ? 'Streaming platform' : 'TV network'}</p>
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor="provider-market-share">Market share (%)</Label>
                              <Input id="provider-market-share" type="number" min="0" max="100" value={String(selectedProvider.marketShare)} onChange={(event) => updateProvider(selectedProvider.id, { marketShare: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })} />
                            </div>
                          </TabsContent>
                          <TabsContent value="deal" className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                              <Label htmlFor="provider-average-rate">Average deal rate</Label>
                              <Input id="provider-average-rate" type="number" min="0" value={String(selectedProvider.averageRate)} onChange={(event) => updateProvider(selectedProvider.id, { averageRate: Math.max(0, Number(event.target.value) || 0) })} />
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor="provider-bonus-multiplier">Bonus multiplier</Label>
                              <Input id="provider-bonus-multiplier" type="number" min="0" step="0.01" value={String(selectedProvider.bonusMultiplier)} onChange={(event) => updateProvider(selectedProvider.id, { bonusMultiplier: Math.max(0, Number(event.target.value) || 0) })} />
                            </div>
                          </TabsContent>
                          <TabsContent value="requirements" className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                              <Label htmlFor="provider-min-quality">Minimum quality</Label>
                              <Input id="provider-min-quality" type="number" min="0" max="100" value={String(selectedProvider.requirements.minQuality)} onChange={(event) => updateProvider(selectedProvider.id, { requirements: { ...selectedProvider.requirements, minQuality: Math.max(0, Math.min(100, Number(event.target.value) || 0)) } })} />
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor="provider-min-budget">Minimum budget</Label>
                              <Input id="provider-min-budget" type="number" min="0" value={selectedProvider.requirements.minBudget ?? ''} onChange={(event) => updateProvider(selectedProvider.id, { requirements: { ...selectedProvider.requirements, minBudget: event.target.value ? Math.max(0, Number(event.target.value)) : undefined } })} placeholder="No minimum" />
                            </div>
                            <div className="space-y-1 sm:col-span-2">
                              <Label htmlFor="provider-preferred-genres">Preferred genres</Label>
                              <Input id="provider-preferred-genres" value={(selectedProvider.requirements.preferredGenres ?? []).join(', ')} onChange={(event) => updateProviderCsv(selectedProvider.id, 'requirements.preferredGenres', event.target.value)} placeholder="Optional, comma-separated" />
                            </div>
                          </TabsContent>
                          <TabsContent value="audience" className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                              <Label htmlFor="provider-viewers-share">Viewers per market-share point</Label>
                              <Input id="provider-viewers-share" type="number" min="0" value={String(selectedProvider.expectations.viewersPerShare)} onChange={(event) => updateProvider(selectedProvider.id, { expectations: { ...selectedProvider.expectations, viewersPerShare: Math.max(0, Number(event.target.value) || 0) } })} />
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor="provider-completion-rate">Completion rate (%)</Label>
                              <Input id="provider-completion-rate" type="number" min="0" max="100" value={String(selectedProvider.expectations.completionRate)} onChange={(event) => updateProvider(selectedProvider.id, { expectations: { ...selectedProvider.expectations, completionRate: Math.max(0, Math.min(100, Number(event.target.value) || 0)) } })} />
                            </div>
                            {selectedProvider.dealKind === 'streaming' && (
                              <div className="space-y-1">
                                <Label htmlFor="provider-subscriber-growth">Subscriber growth rate</Label>
                                <Input id="provider-subscriber-growth" type="number" min="0" step="0.001" value={String(selectedProvider.expectations.subscriberGrowthRate)} onChange={(event) => updateProvider(selectedProvider.id, { expectations: { ...selectedProvider.expectations, subscriberGrowthRate: Math.max(0, Number(event.target.value) || 0) } })} />
                              </div>
                            )}
                          </TabsContent>
                        </Tabs>
                      </section>
                    )}
                  </div>
                </Tabs>
              </TabsContent>

              <TabsContent value="publicDomain" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Public Domain IPs: <span className="font-medium text-foreground">{isEditorDataReady ? changedPublicDomainCount : 0}</span> changed
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isEditorDataReady && deletedBasePublicDomainIds.length ? (
                      <Select
                        value={restorePublicDomainId}
                        onValueChange={(v) => {
                          setRestorePublicDomainId('');
                          handleRestorePublicDomainIP(v);
                        }}
                      >
                        <SelectTrigger className="h-8 w-[220px]">
                          <SelectValue placeholder={`Restore deleted (${deletedBasePublicDomainIds.length})`} />
                        </SelectTrigger>
                        <SelectContent>
                          {deletedBasePublicDomainIds.map((id) => (
                            <SelectItem key={id} value={id}>
                              {id}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                    <Button size="sm" variant="secondary" onClick={handleResetPublicDomainView}>
                      Reset view
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleAddPublicDomainIP}>
                      Add IP
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleImportPublicDomainCsvClick}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportPublicDomainCsv}>
                      Export CSV
                    </Button>
                    <Button size="sm" onClick={applyPublicDomainEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Search</Label>
                    <Input value={publicDomainSearch} onChange={(e) => setPublicDomainSearch(e.target.value)} placeholder="Filter by id or name" />
                  </div>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-2">ID</TableHead>
                      <TableHead className="p-2">Name</TableHead>
                      <TableHead className="p-2">Type</TableHead>
                      <TableHead className="p-2">Reputation</TableHead>
                      <TableHead className="p-2">Fatigue</TableHead>
                      <TableHead className="p-2">Relevance</TableHead>
                      <TableHead className="p-2">Entered</TableHead>
                      <TableHead className="p-2">Last adapt</TableHead>
                      <TableHead className="p-2">Cost</TableHead>
                      <TableHead className="p-2">Genres</TableHead>
                      <TableHead className="p-2">Core</TableHead>
                      <TableHead className="p-2">Required</TableHead>
                      <TableHead className="p-2">Notable</TableHead>
                      <TableHead className="p-2">Description</TableHead>
                      <TableHead className="p-2"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPublicDomainIPs.map((row) => {
                      const edited = publicDomainEdits[row.id] ?? row;
                      const base = basePublicDomainById.get(row.id);
                      const isInserted = !base;
                      const isChanged = isInserted ? true : !deepEqual(stripUndefined(base), stripUndefined(edited));

                      return (
                        <TableRow key={row.id} className={isChanged ? 'bg-muted/30' : undefined}>
                          <TableCell className="p-2 font-mono text-xs">
                            <div className="flex items-center gap-2">
                              <span>{row.id}</span>
                              {isInserted ? <Badge variant="secondary">new</Badge> : null}
                            </div>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 min-w-[220px]" value={edited.name} onChange={(e) => updatePublicDomain(row.id, { name: e.target.value })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Select value={edited.domainType} onValueChange={(v) => updatePublicDomain(row.id, { domainType: v as any })}>
                              <SelectTrigger className="h-8 w-[160px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="literature">literature</SelectItem>
                                <SelectItem value="mythology">mythology</SelectItem>
                                <SelectItem value="folklore">folklore</SelectItem>
                                <SelectItem value="historical">historical</SelectItem>
                                <SelectItem value="religious">religious</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[110px]"
                              type="number"
                              value={String(edited.reputationScore)}
                              onChange={(e) => updatePublicDomain(row.id, { reputationScore: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[90px]"
                              type="number"
                              value={String(edited.adaptationFatigue ?? 0)}
                              onChange={(e) => updatePublicDomain(row.id, { adaptationFatigue: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[100px]"
                              type="number"
                              value={String(edited.culturalRelevance ?? 0)}
                              onChange={(e) => updatePublicDomain(row.id, { culturalRelevance: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[140px]" value={edited.dateEnteredDomain} onChange={(e) => updatePublicDomain(row.id, { dateEnteredDomain: e.target.value })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[140px]"
                              value={edited.lastAdaptationDate ?? ''}
                              onChange={(e) => updatePublicDomain(row.id, { lastAdaptationDate: e.target.value || undefined })}
                              placeholder="(optional)"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[100px]"
                              type="number"
                              value={String(edited.cost ?? 0)}
                              onChange={(e) => updatePublicDomain(row.id, { cost: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={(edited.genreFlexibility || []).join(', ')}
                              onChange={(e) => updatePublicDomainList(row.id, 'genreFlexibility', e.target.value)}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={(edited.coreElements || []).join(', ')}
                              onChange={(e) => updatePublicDomainList(row.id, 'coreElements', e.target.value)}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={(edited.requiredElements || []).join(', ')}
                              onChange={(e) => updatePublicDomainList(row.id, 'requiredElements', e.target.value)}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={(edited.notableAdaptations || []).join(', ')}
                              onChange={(e) => updatePublicDomainList(row.id, 'notableAdaptations', e.target.value)}
                              placeholder="(optional)"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[260px]"
                              value={edited.description ?? ''}
                              onChange={(e) => updatePublicDomain(row.id, { description: e.target.value || undefined })}
                              placeholder="(optional)"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="ghost" onClick={() => handleResetPublicDomainRow(row.id)}>
                                Reset
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  confirmDelete(`Delete public domain IP "${row.id}"?`, () => handleDeletePublicDomainIP(row.id))
                                }
                              >
                                Delete
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>

                <p className="text-xs text-muted-foreground">CSV import/export uses <code>|</code> inside a cell for list fields (e.g. <code>genreFlexibility</code>, <code>coreElements</code>).</p>
              </TabsContent>

              <TabsContent value="pdCharacters" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Suggested Characters for <span className="font-medium text-foreground">{publicDomainCharactersKey || '(none)'}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={handleResetPublicDomainCharactersView}>
                      Reset view
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleAddPublicDomainCharacterRow}>
                      Add character
                    </Button>
                    <Button size="sm" onClick={applyPublicDomainEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Public domain IP</Label>
                    <Select value={publicDomainCharactersKey} onValueChange={setPublicDomainCharactersKey}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select IP" />
                      </SelectTrigger>
                      <SelectContent>
                        {(isEditorDataReady ? publicDomainIPsForEditor : basePublicDomainIPs).map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.id}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-2">id</TableHead>
                      <TableHead className="p-2">Name</TableHead>
                      <TableHead className="p-2">Importance</TableHead>
                      <TableHead className="p-2">Type</TableHead>
                      <TableHead className="p-2">Min age</TableHead>
                      <TableHead className="p-2">Max age</TableHead>
                      <TableHead className="p-2">Traits</TableHead>
                      <TableHead className="p-2">Description</TableHead>
                      <TableHead className="p-2"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {getPublicDomainCharacters(publicDomainCharactersKey).map((c, idx) => {
                      const minAge = c.ageRange?.[0] ?? 0;
                      const maxAge = c.ageRange?.[1] ?? 0;
                      return (
                        <TableRow key={`${c.id}-${idx}`}>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[160px] font-mono text-xs" value={c.id} onChange={(e) => updatePublicDomainCharacterRow(idx, { id: e.target.value })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 min-w-[180px]" value={c.name} onChange={(e) => updatePublicDomainCharacterRow(idx, { name: e.target.value })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Select value={c.importance} onValueChange={(v) => updatePublicDomainCharacterRow(idx, { importance: v as any })}>
                              <SelectTrigger className="h-8 w-[140px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="lead">lead</SelectItem>
                                <SelectItem value="supporting">supporting</SelectItem>
                                <SelectItem value="minor">minor</SelectItem>
                                <SelectItem value="crew">crew</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="p-2">
                            <Select value={c.requiredType ?? 'actor'} onValueChange={(v) => updatePublicDomainCharacterRow(idx, { requiredType: v as any })}>
                              <SelectTrigger className="h-8 w-[120px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="actor">actor</SelectItem>
                                <SelectItem value="director">director</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[90px]"
                              type="number"
                              value={String(minAge)}
                              onChange={(e) => updatePublicDomainCharacterRow(idx, { ageRange: [Number(e.target.value) || 0, maxAge] })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[90px]"
                              type="number"
                              value={String(maxAge)}
                              onChange={(e) => updatePublicDomainCharacterRow(idx, { ageRange: [minAge, Number(e.target.value) || 0] })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[200px]"
                              value={(c.traits || []).join(', ')}
                              onChange={(e) => updatePublicDomainCharacterRow(idx, { traits: splitCsv(e.target.value) as any })}
                              placeholder="brave, stoic"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={c.description ?? ''}
                              onChange={(e) => updatePublicDomainCharacterRow(idx, { description: e.target.value || undefined })}
                              placeholder="(optional)"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => confirmDelete('Delete this character row?', () => handleDeletePublicDomainCharacterRow(idx))}
                            >
                              Delete
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TabsContent>

              <TabsContent value="franchiseRoles" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Franchise Role Set: <span className="font-medium text-foreground">{isEditorDataReady ? (roleSetIsChanged ? 'changed' : 'no changes') : 'loading'}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={handleImportFranchiseRoleCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportFranchiseRoleCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleAddRoleRow}>
                      Add role
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleResetRoleSet}>
                      Reset view
                    </Button>
                    <Button size="sm" onClick={applyRoleSetEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  CSV replaces the role rows for the selected parody source. Use <code>|</code> for traits; relationships use a JSON array.
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Parody source key</Label>
                    <Select value={roleSetKey} onValueChange={setRoleSetKey}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {roleSetKeys.map((k) => (
                          <SelectItem key={k} value={k}>
                            {k}
                          </SelectItem>
                        ))}
                        {roleSetKey && !roleSetKeys.includes(roleSetKey) ? (
                          <SelectItem value={roleSetKey}>{roleSetKey} (draft)</SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Add parody source key</Label>
                    <div className="flex gap-2">
                      <Input value={newRoleSetKey} onChange={(event) => setNewRoleSetKey(event.target.value)} placeholder="e.g. New Franchise" />
                      <Button size="sm" variant="secondary" onClick={handleAddRoleSetKey} disabled={!isEditorDataReady}>Add key</Button>
                    </div>
                  </div>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-2">id</TableHead>
                      <TableHead className="p-2">Name</TableHead>
                      <TableHead className="p-2">Importance</TableHead>
                      <TableHead className="p-2">Type</TableHead>
                      <TableHead className="p-2">Min age</TableHead>
                      <TableHead className="p-2">Max age</TableHead>
                      <TableHead className="p-2">Traits</TableHead>
                      <TableHead className="p-2">Description</TableHead>
                      <TableHead className="p-2"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {roleSetRows.map((r, idx) => {
                      const minAge = r.ageRange?.[0] ?? 0;
                      const maxAge = r.ageRange?.[1] ?? 0;
                      return (
                        <TableRow key={`${r.id}-${idx}`}>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[150px] font-mono text-xs" value={r.id} onChange={(e) => updateRoleRow(idx, { id: e.target.value })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 min-w-[180px]" value={r.name} onChange={(e) => updateRoleRow(idx, { name: e.target.value })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Select value={r.importance} onValueChange={(v) => updateRoleRow(idx, { importance: v as any })}>
                              <SelectTrigger className="h-8 w-[140px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="lead">lead</SelectItem>
                                <SelectItem value="supporting">supporting</SelectItem>
                                <SelectItem value="minor">minor</SelectItem>
                                <SelectItem value="crew">crew</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="p-2">
                            <Select value={r.requiredType ?? 'actor'} onValueChange={(v) => updateRoleRow(idx, { requiredType: v as any })}>
                              <SelectTrigger className="h-8 w-[120px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="actor">actor</SelectItem>
                                <SelectItem value="director">director</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[90px]" type="number" value={String(minAge)} onChange={(e) => updateRoleRow(idx, { ageRange: [Number(e.target.value) || 0, maxAge] })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[90px]" type="number" value={String(maxAge)} onChange={(e) => updateRoleRow(idx, { ageRange: [minAge, Number(e.target.value) || 0] })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[200px]"
                              value={(r.traits || []).join(', ')}
                              onChange={(e) => updateRoleRow(idx, { traits: splitCsv(e.target.value) as any })}
                              placeholder="brave, stoic"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={r.description ?? ''}
                              onChange={(e) => updateRoleRow(idx, { description: e.target.value || undefined })}
                              placeholder="(optional)"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => confirmDelete('Delete this role row?', () => handleDeleteRoleRow(idx))}
                            >
                              Delete
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TabsContent>

              <TabsContent value="franchiseCharacters" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Franchise Character DB: <span className="font-medium text-foreground">{isEditorDataReady ? (characterDbIsChanged ? 'changed' : 'no changes') : 'loading'}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={handleImportFranchiseCharacterCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportFranchiseCharacterCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleAddCharacterRow}>
                      Add character
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleResetCharacterDb}>
                      Reset view
                    </Button>
                    <Button size="sm" onClick={applyCharacterDbEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  CSV replaces the character rows for the selected franchise key. Use <code>|</code> for traits; both age bounds must be provided together.
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Franchise key</Label>
                    <Select value={characterDbKey} onValueChange={setCharacterDbKey}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {characterDbKeys.map((k) => (
                          <SelectItem key={k} value={k}>
                            {k}
                          </SelectItem>
                        ))}
                        {characterDbKey && !characterDbKeys.includes(characterDbKey) ? (
                          <SelectItem value={characterDbKey}>{characterDbKey} (draft)</SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Add franchise key</Label>
                    <div className="flex gap-2">
                      <Input value={newCharacterDbKey} onChange={(event) => setNewCharacterDbKey(event.target.value)} placeholder="e.g. New Franchise" />
                      <Button size="sm" variant="secondary" onClick={handleAddCharacterDbKey} disabled={!isEditorDataReady}>Add key</Button>
                    </div>
                  </div>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-2">character_id</TableHead>
                      <TableHead className="p-2">Name</TableHead>
                      <TableHead className="p-2">Template</TableHead>
                      <TableHead className="p-2">Importance</TableHead>
                      <TableHead className="p-2">Type</TableHead>
                      <TableHead className="p-2">Mandatory</TableHead>
                      <TableHead className="p-2"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {characterDbRows.map((c, idx) => (
                      <TableRow key={`${c.character_id}-${idx}`}>
                        <TableCell className="p-2">
                          <Input
                            className="h-8 w-[160px] font-mono text-xs"
                            value={c.character_id}
                            onChange={(e) => updateCharacterRow(idx, { character_id: e.target.value })}
                          />
                        </TableCell>
                        <TableCell className="p-2">
                          <Input className="h-8 min-w-[180px]" value={c.name} onChange={(e) => updateCharacterRow(idx, { name: e.target.value })} />
                        </TableCell>
                        <TableCell className="p-2">
                          <Input
                            className="h-8 w-[140px]"
                            value={c.role_template_id}
                            onChange={(e) => updateCharacterRow(idx, { role_template_id: e.target.value })}
                          />
                        </TableCell>
                        <TableCell className="p-2">
                          <Select value={c.importance} onValueChange={(v) => updateCharacterRow(idx, { importance: v as any })}>
                            <SelectTrigger className="h-8 w-[140px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="lead">lead</SelectItem>
                              <SelectItem value="supporting">supporting</SelectItem>
                              <SelectItem value="minor">minor</SelectItem>
                              <SelectItem value="crew">crew</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="p-2">
                          <Select value={c.requiredType ?? 'actor'} onValueChange={(v) => updateCharacterRow(idx, { requiredType: v as any })}>
                            <SelectTrigger className="h-8 w-[120px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="actor">actor</SelectItem>
                              <SelectItem value="director">director</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="p-2">
                          <div className="h-8 flex items-center">
                            <Switch checked={!!c.is_mandatory} onCheckedChange={(checked) => updateCharacterRow(idx, { is_mandatory: checked })} />
                          </div>
                        </TableCell>
                        <TableCell className="p-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => confirmDelete('Delete this character row?', () => handleDeleteCharacterRow(idx))}
                          >
                            Delete
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TabsContent>

              <TabsContent value="talent" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Talent: <span className="font-medium text-foreground">{changedTalentCount}</span> changed
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={handleImportTalentCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportTalentCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" variant="outline" onClick={addTalentProfile} disabled={!isEditorDataReady}>Add talent</Button>
                    <Button size="sm" onClick={applyTalentEdits} disabled={!isEditorDataReady}>Apply changes</Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  CSV list fields use <code>|</code> as a separator. Demographics and actor/director skill ratings are included; imports merge by talent ID and validate all rows before applying.
                </p>

                <div className="flex items-center gap-2">
                  <Input value={talentSearch} onChange={(e) => setTalentSearch(e.target.value)} placeholder="Search talent..." />
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-2">Profile</TableHead>
                      <TableHead className="p-2">Type</TableHead>
                      <TableHead className="p-2">Age</TableHead>
                      <TableHead className="p-2">Popularity</TableHead>
                      <TableHead className="p-2">Market value</TableHead>
                      <TableHead className="p-2"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTalent.map((edited) => {
                      const base = baseTalentById.get(edited.id);
                      const isChanged = !base || !deepEqual(stripUndefined(pickTalentEdit(base)), stripUndefined(edited));

                      return (
                        <TableRow key={edited.id} className={isChanged ? 'bg-muted/30' : undefined}>
                          <TableCell className="p-2">
                            <div className="font-medium">{edited.name}</div>
                            <div className="font-mono text-xs text-muted-foreground">{edited.id}</div>
                          </TableCell>
                          <TableCell className="p-2 capitalize">{edited.type}</TableCell>
                          <TableCell className="p-2">{edited.age}</TableCell>
                          <TableCell className="p-2">{Math.round(edited.fame ?? edited.reputation)}/100</TableCell>
                          <TableCell className="p-2">{edited.marketValue.toLocaleString()}</TableCell>
                          <TableCell className="p-2 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedTalentId(edited.id);
                                setTalentProfileSection('profile');
                              }}
                            >
                              Edit profile
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleResetTalentRow(edited.id)}>
                              {base ? 'Reset' : 'Remove'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>

                <p className="text-xs text-muted-foreground">
                  Edit stable core profiles or add mod profiles. Randomly generated filler talent is not part of this database.
                </p>
              </TabsContent>

              <TabsContent value="franchises" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Franchises: <span className="font-medium text-foreground">{changedFranchiseCount}</span> changed
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={handleImportFranchiseCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportFranchiseCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" variant="outline" onClick={addFranchiseProfile} disabled={!isEditorDataReady}>Add franchise</Button>
                    <Button size="sm" onClick={applyFranchiseEdits} disabled={!isEditorDataReady}>Apply changes</Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  List fields use <code>|</code> as a separator. Imports merge by franchise ID and validate all rows before applying.
                </p>

                <div className="flex items-center gap-2">
                  <Input value={franchiseSearch} onChange={(e) => setFranchiseSearch(e.target.value)} placeholder="Search franchises..." />
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-2">ID</TableHead>
                      <TableHead className="p-2">Title</TableHead>
                      <TableHead className="p-2">Status</TableHead>
                      <TableHead className="p-2">Tone</TableHead>
                      <TableHead className="p-2">Genres</TableHead>
                      <TableHead className="p-2">Cost</TableHead>
                      <TableHead className="p-2">Tags (optional)</TableHead>
                      <TableHead className="p-2"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredFranchises.map((edited) => {
                      const base = baseFranchiseById.get(edited.id);
                      const isChanged = !base || !deepEqual(stripUndefined(base), stripUndefined(edited));

                      return (
                        <TableRow key={edited.id} className={isChanged ? 'bg-muted/30' : undefined}>
                          <TableCell className="p-2 font-mono text-xs">{edited.id}</TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 min-w-[180px]" value={edited.title} onChange={(e) => updateFranchise(edited.id, { title: e.target.value })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[120px]" value={edited.status} onChange={(e) => updateFranchise(edited.id, { status: e.target.value as any })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[120px]" value={edited.tone} onChange={(e) => updateFranchise(edited.id, { tone: e.target.value as any })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={(edited.genre || []).join(', ')}
                              onChange={(e) => updateFranchiseGenres(edited.id, e.target.value)}
                              placeholder="Optional; comma-separated"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[120px]"
                              type="number"
                              value={String(edited.cost ?? 0)}
                              onChange={(e) => updateFranchise(edited.id, { cost: Number(e.target.value) || 0 } as any)}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={(edited.franchiseTags || []).join(', ')}
                              onChange={(e) => updateFranchise(edited.id, { franchiseTags: splitCsv(e.target.value) })}
                              placeholder="Optional; comma-separated"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Button size="sm" variant="outline" onClick={() => openFranchiseJsonEditor(edited)}>
                              Edit all fields
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleResetFranchiseRow(edited.id)}>
                              {base ? 'Reset' : 'Remove'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>

                <p className="text-xs text-muted-foreground">Tip: base franchises are deterministic (seeded) so patches are stable.</p>
              </TabsContent>

              <TabsContent value="awardShows" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Award shows & categories: <span className="font-medium text-foreground">{awardShowIsChanged ? 'selected show changed' : 'selected show unchanged'}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={handleImportAwardShowCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportAwardShowCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" onClick={applyAwardShowEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  CSV rows contain one category each. Import replaces matching show definitions by ID; list fields use <code>|</code>.
                </p>

                <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
                  <section className="space-y-2" aria-label="Award show database">
                    <Label htmlFor="award-show-search">Award shows</Label>
                    <Input id="award-show-search" value={awardShowSearch} onChange={(event) => setAwardShowSearch(event.target.value)} placeholder="Search shows..." />
                    <div className="max-h-[34rem] space-y-1 overflow-y-auto rounded-md border p-1">
                      {filteredAwardShows.map((show) => (
                        <Button
                          key={show.id}
                          type="button"
                          variant={awardShowKey === show.id ? 'secondary' : 'ghost'}
                          className="h-auto w-full justify-start py-2 text-left"
                          onClick={() => setAwardShowKey(show.id)}
                        >
                          <span className="min-w-0">
                            <span className="block truncate">{show.name}</span>
                            <span className="block text-xs text-muted-foreground">{show.medium === 'tv' ? 'Television' : 'Film'} · Week {show.ceremonyWeek}</span>
                          </span>
                        </Button>
                      ))}
                      {filteredAwardShows.length === 0 && <p className="p-3 text-sm text-muted-foreground">No shows match.</p>}
                    </div>
                  </section>

                  {awardShowKey && awardShowRow ? (
                    <section className="min-w-0 space-y-3">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isEditorDataReady && deletedBaseAwardShowIds.length > 0 && (
                          <Select
                            value={restoreAwardShowId}
                            onValueChange={(value) => {
                              setRestoreAwardShowId('');
                              handleRestoreAwardShow(value);
                            }}
                          >
                            <SelectTrigger className="h-8 w-[220px]">
                              <SelectValue placeholder={`Restore deleted (${deletedBaseAwardShowIds.length})`} />
                            </SelectTrigger>
                            <SelectContent>
                              {deletedBaseAwardShowIds.map((id) => <SelectItem key={id} value={id}>{id}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        )}
                        <Button size="sm" variant="secondary" onClick={handleResetAwardShowsView}>Reset schedule</Button>
                        <Button size="sm" variant="secondary" onClick={handleAddAwardShow}>Add show</Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => confirmDelete(`Delete award show "${awardShowKey}"?`, () => handleDeleteAwardShow(awardShowKey), 'Delete award show?', 'Delete show')}
                        >
                          Delete show
                        </Button>
                        <Button size="sm" variant="secondary" onClick={handleResetAwardShow}>Reset show</Button>
                      </div>

                      <Tabs defaultValue="schedule">
                        <TabsList>
                          <TabsTrigger value="schedule">Show profile</TabsTrigger>
                          <TabsTrigger value="categories">Award categories ({awardShowCategories.length})</TabsTrigger>
                        </TabsList>
                        <TabsContent value="schedule" className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label htmlFor="award-show-name">Show name</Label>
                            <Input id="award-show-name" value={awardShowRow.name} onChange={(event) => updateAwardShow(awardShowKey, { name: event.target.value })} />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="award-show-medium">Medium</Label>
                            <Select value={awardShowRow.medium} onValueChange={(value) => updateAwardShow(awardShowKey, { medium: value as AwardShowMedium })}>
                              <SelectTrigger id="award-show-medium"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="film">Film</SelectItem>
                                <SelectItem value="tv">Television</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="award-nomination-week">Nomination week</Label>
                            <Input id="award-nomination-week" type="number" min="1" max="52" value={String(awardShowRow.nominationWeek)} onChange={(event) => updateAwardShow(awardShowKey, { nominationWeek: Math.max(1, Math.min(52, Number(event.target.value) || 1)) })} />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="award-ceremony-week">Ceremony week</Label>
                            <Input id="award-ceremony-week" type="number" min="1" max="52" value={String(awardShowRow.ceremonyWeek)} onChange={(event) => updateAwardShow(awardShowKey, { ceremonyWeek: Math.max(1, Math.min(52, Number(event.target.value) || 1)) })} />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="award-cutoff-week">Eligibility cutoff week</Label>
                            <Input id="award-cutoff-week" type="number" min="1" max="52" value={String(awardShowRow.eligibilityCutoffWeek)} onChange={(event) => updateAwardShow(awardShowKey, { eligibilityCutoffWeek: Math.max(1, Math.min(52, Number(event.target.value) || 1)) })} />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="award-cooldown-weeks">Cooldown after ceremony (weeks)</Label>
                            <Input id="award-cooldown-weeks" type="number" min="0" value={String(awardShowRow.cooldownWeeks)} onChange={(event) => updateAwardShow(awardShowKey, { cooldownWeeks: Math.max(0, Number(event.target.value) || 0) })} />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="award-prestige">Prestige</Label>
                            <Input id="award-prestige" type="number" min="0" value={String(awardShowRow.prestige)} onChange={(event) => updateAwardShow(awardShowKey, { prestige: Math.max(0, Number(event.target.value) || 0) })} />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="award-momentum">Awards momentum bonus</Label>
                            <Input id="award-momentum" type="number" min="0" value={String(awardShowRow.momentumBonus)} onChange={(event) => updateAwardShow(awardShowKey, { momentumBonus: Math.max(0, Number(event.target.value) || 0) })} />
                          </div>
                        </TabsContent>

                        <TabsContent value="categories" className="mt-0 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm text-muted-foreground">Category rules determine which projects and talent can be nominated.</p>
                            <Button size="sm" variant="outline" onClick={() => handleAddAwardCategory(awardShowKey)}>Add category</Button>
                          </div>
                          {awardShowCategories.length === 0 ? (
                            <p className="rounded-md border p-4 text-sm text-muted-foreground">No award categories yet. Add one to make this show eligible for nominations.</p>
                          ) : (
                            <div className="grid gap-3 xl:grid-cols-2">
                              {awardShowCategories.map((category, idx) => {
                                const awardKind = category.awardKind ?? 'studio';
                                return (
                                <div key={`${category.id}-${idx}`} className="space-y-3 rounded-md border p-3">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                                      <div className="space-y-1">
                                        <Label htmlFor={`award-category-name-${idx}`}>Award name</Label>
                                        <Input id={`award-category-name-${idx}`} value={category.name} onChange={(event) => updateAwardCategory(awardShowKey, idx, { name: event.target.value })} />
                                      </div>
                                      <div className="space-y-1">
                                        <Label htmlFor={`award-category-id-${idx}`}>Category ID</Label>
                                        <Input id={`award-category-id-${idx}`} className="font-mono text-xs" value={category.id} onChange={(event) => updateAwardCategory(awardShowKey, idx, { id: event.target.value })} />
                                      </div>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => confirmDelete(`Delete award category "${category.id}"?`, () => handleDeleteAwardCategory(awardShowKey, idx))}
                                    >
                                      Delete
                                    </Button>
                                  </div>

                                  <div className="grid gap-2 sm:grid-cols-2">
                                    <div className="space-y-1">
                                      <Label htmlFor={`award-category-kind-${idx}`}>Award recipient</Label>
                                      <Select
                                        value={awardKind}
                                        onValueChange={(value) => updateAwardCategory(
                                          awardShowKey,
                                          idx,
                                          value === 'talent'
                                            ? { awardKind: 'talent', talent: category.talent ?? { type: 'actor' } }
                                            : { awardKind: 'studio', talent: undefined }
                                        )}
                                      >
                                        <SelectTrigger id={`award-category-kind-${idx}`}><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="studio">Project / studio</SelectItem>
                                          <SelectItem value="talent">Talent</SelectItem>
                                        </SelectContent>
                                      </Select>
                                    </div>
                                    <div className="space-y-1">
                                      <Label htmlFor={`award-category-bias-${idx}`}>Scoring bias</Label>
                                      <Input id={`award-category-bias-${idx}`} type="number" value={category.bias ?? 0} onChange={(event) => updateAwardCategory(awardShowKey, idx, { bias: Number(event.target.value) || 0 })} />
                                    </div>
                                  </div>

                                  {awardKind === 'talent' && (
                                    <div className="grid gap-2 sm:grid-cols-2">
                                      <div className="space-y-1">
                                        <Label htmlFor={`award-category-talent-type-${idx}`}>Talent role</Label>
                                        <Select
                                          value={category.talent?.type ?? 'actor'}
                                          onValueChange={(value) => updateAwardCategory(awardShowKey, idx, { talent: { ...(category.talent ?? {}), type: value as 'actor' | 'director' } })}
                                        >
                                          <SelectTrigger id={`award-category-talent-type-${idx}`}><SelectValue /></SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="actor">Actor</SelectItem>
                                            <SelectItem value="director">Director</SelectItem>
                                          </SelectContent>
                                        </Select>
                                      </div>
                                      <div className="space-y-1">
                                        <Label htmlFor={`award-category-gender-${idx}`}>Gender eligibility</Label>
                                        <Select
                                          value={category.talent?.gender ?? 'any'}
                                          onValueChange={(value) => updateAwardCategory(awardShowKey, idx, { talent: { ...(category.talent ?? { type: 'actor' }), gender: value === 'any' ? undefined : value as TalentPerson['gender'] } })}
                                        >
                                          <SelectTrigger id={`award-category-gender-${idx}`}><SelectValue /></SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="any">Any</SelectItem>
                                            <SelectItem value="Male">Male</SelectItem>
                                            <SelectItem value="Female">Female</SelectItem>
                                          </SelectContent>
                                        </Select>
                                      </div>
                                      {category.talent?.type === 'actor' && (
                                        <label className="flex items-center gap-2 text-sm sm:col-span-2">
                                          <Switch
                                            checked={!!category.talent.supporting}
                                            onCheckedChange={(checked) => updateAwardCategory(awardShowKey, idx, { talent: { ...(category.talent ?? { type: 'actor' }), supporting: checked } })}
                                          />
                                          Supporting performance only
                                        </label>
                                      )}
                                    </div>
                                  )}

                                  <div className="space-y-2 rounded-md bg-muted/40 p-3">
                                    <p className="text-sm font-medium">Eligibility</p>
                                    <div className="space-y-1">
                                      <Label htmlFor={`award-category-genres-${idx}`}>Eligible genres</Label>
                                      <Input
                                        id={`award-category-genres-${idx}`}
                                        value={(category.eligibility?.genres ?? []).join(', ')}
                                        onChange={(event) => {
                                          const genres = splitCsv(event.target.value) as Genre[];
                                          updateAwardCategoryEligibility(awardShowKey, idx, { genres: genres.length ? genres : undefined });
                                        }}
                                        placeholder="Any genre"
                                      />
                                    </div>
                                    <div className="grid gap-2 sm:grid-cols-2">
                                      {PROJECT_TYPES.map((projectType) => (
                                        <label key={projectType} className="flex items-center gap-2 text-sm">
                                          <Switch
                                            checked={(category.eligibility?.projectTypes ?? []).includes(projectType)}
                                            onCheckedChange={(checked) => {
                                              const current = category.eligibility?.projectTypes ?? [];
                                              const projectTypes = checked
                                                ? [...new Set([...current, projectType])]
                                                : current.filter((value) => value !== projectType);
                                              updateAwardCategoryEligibility(awardShowKey, idx, { projectTypes: projectTypes.length ? projectTypes : undefined });
                                            }}
                                          />
                                          {projectType}
                                        </label>
                                      ))}
                                    </div>
                                    <label className="flex items-center gap-2 text-sm">
                                      <Switch
                                        checked={!!category.eligibility?.requireAnimation}
                                        onCheckedChange={(checked) => updateAwardCategoryEligibility(awardShowKey, idx, { requireAnimation: checked || undefined })}
                                      />
                                      Animation projects only
                                    </label>
                                  </div>
                                </div>
                                );
                              })}
                            </div>
                          )}
                        </TabsContent>
                      </Tabs>
                    </section>
                  ) : (
                    <p className="rounded-md border p-4 text-sm text-muted-foreground">Select or add an award show to edit its schedule and categories.</p>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="studios" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Studio Profiles: <span className="font-medium text-foreground">{isEditorDataReady ? changedStudioCount : 0}</span> changed
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isEditorDataReady && deletedBaseStudioNames.length ? (
                      <Select
                        value={restoreStudioName}
                        onValueChange={(v) => {
                          setRestoreStudioName('');
                          handleRestoreStudioProfile(v);
                        }}
                      >
                        <SelectTrigger className="h-8 w-[220px]">
                          <SelectValue placeholder={`Restore deleted (${deletedBaseStudioNames.length})`} />
                        </SelectTrigger>
                        <SelectContent>
                          {deletedBaseStudioNames.map((name) => (
                            <SelectItem key={name} value={name}>
                              {name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                    <Button size="sm" variant="secondary" onClick={handleResetStudiosView}>
                      Reset view
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleAddStudioProfile}>
                      Add studio
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleImportStudioProfileCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportStudioProfileCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" onClick={applyStudioEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Search</Label>
                    <Input value={studioSearch} onChange={(e) => setStudioSearch(e.target.value)} placeholder="Filter by name" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">New studio name</Label>
                    <Input value={newStudioProfileName} onChange={(e) => setNewStudioProfileName(e.target.value)} placeholder="Optional" />
                  </div>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-2">Name</TableHead>
                      <TableHead className="p-2">Budget</TableHead>
                      <TableHead className="p-2">Reputation</TableHead>
                      <TableHead className="p-2">Specialties</TableHead>
                      <TableHead className="p-2">Founded</TableHead>
                      <TableHead className="p-2">Biography</TableHead>
                      <TableHead className="p-2"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStudios.map((row) => {
                      const base = baseStudioByName.get(row.name);
                      const edited = studioEdits[row.name] ?? row;
                      const isInserted = !base;
                      const isChanged = isInserted ? true : !deepEqual(stripUndefined(base), stripUndefined(edited));

                      return (
                        <TableRow key={row.name} className={isChanged ? 'bg-muted/30' : undefined}>
                          <TableCell className="p-2 min-w-[260px]">
                            <div className="flex items-center gap-2">
                              <Input className="h-8" value={row.name} disabled />
                              {isInserted ? <Badge variant="secondary">new</Badge> : null}
                            </div>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[140px]"
                              type="number"
                              value={String(edited.budget)}
                              onChange={(e) => updateStudio(row.name, { budget: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[120px]"
                              type="number"
                              value={String(edited.reputation)}
                              onChange={(e) => updateStudio(row.name, { reputation: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={(edited.specialties || []).join(', ')}
                              onChange={(e) => updateStudioSpecialties(row.name, e.target.value)}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[120px]"
                              type="number"
                              value={String(edited.foundedYear ?? 0)}
                              onChange={(e) => updateStudio(row.name, { foundedYear: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Textarea
                              className="h-20 min-w-[360px]"
                              value={edited.biography ?? ''}
                              onChange={(e) => updateStudio(row.name, { biography: e.target.value || undefined })}
                              placeholder="(optional)"
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="ghost" onClick={() => handleResetStudioRow(row.name)}>
                                Reset
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => confirmDelete(`Delete studio profile "${row.name}"?`, () => handleDeleteStudioProfile(row.name))}
                              >
                                Delete
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TabsContent>

              <TabsContent value="mediaSources" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Media Sources: <span className="font-medium text-foreground">{isEditorDataReady ? changedMediaSourceCount : 0}</span> changed
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isEditorDataReady && deletedBaseMediaSourceIds.length ? (
                      <Select
                        value={restoreMediaSourceId}
                        onValueChange={(v) => {
                          setRestoreMediaSourceId('');
                          handleRestoreMediaSource(v);
                        }}
                      >
                        <SelectTrigger className="h-8 w-[220px]">
                          <SelectValue placeholder={`Restore deleted (${deletedBaseMediaSourceIds.length})`} />
                        </SelectTrigger>
                        <SelectContent>
                          {deletedBaseMediaSourceIds.map((id) => (
                            <SelectItem key={id} value={id}>
                              {id}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                    <Button size="sm" variant="secondary" onClick={handleResetMediaSourcesView}>
                      Reset view
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleAddMediaSource}>
                      Add source
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleImportMediaSourcesCsvClick}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportMediaSourcesCsv}>
                      Export CSV
                    </Button>
                    <Button size="sm" onClick={applyMediaSourceEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>

                <Input value={mediaSourceSearch} onChange={(e) => setMediaSourceSearch(e.target.value)} placeholder="Search media sources..." />

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-2">ID</TableHead>
                      <TableHead className="p-2">Name</TableHead>
                      <TableHead className="p-2">Type</TableHead>
                      <TableHead className="p-2">Credibility</TableHead>
                      <TableHead className="p-2">Bias</TableHead>
                      <TableHead className="p-2">Reach</TableHead>
                      <TableHead className="p-2">Established</TableHead>
                      <TableHead className="p-2">Specialties</TableHead>
                      <TableHead className="p-2"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMediaSources.map((row) => {
                      const base = baseMediaById.get(row.id);
                      const edited = mediaSourceEdits[row.id] ?? row;
                      const isInserted = !base;
                      const isChanged = isInserted ? true : !deepEqual(stripUndefined(base), stripUndefined(edited));

                      return (
                        <TableRow key={row.id} className={isChanged ? 'bg-muted/30' : undefined}>
                          <TableCell className="p-2 font-mono text-xs">
                            <div className="flex items-center gap-2">
                              <span>{row.id}</span>
                              {isInserted ? <Badge variant="secondary">new</Badge> : null}
                            </div>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 min-w-[200px]" value={edited.name} onChange={(e) => updateMediaSource(row.id, { name: e.target.value })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Select value={edited.type} onValueChange={(v) => updateMediaSource(row.id, { type: v as any })}>
                              <SelectTrigger className="h-8 w-[180px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="newspaper">newspaper</SelectItem>
                                <SelectItem value="magazine">magazine</SelectItem>
                                <SelectItem value="blog">blog</SelectItem>
                                <SelectItem value="social_media">social_media</SelectItem>
                                <SelectItem value="trade_publication">trade_publication</SelectItem>
                                <SelectItem value="tv_network">tv_network</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[110px]"
                              type="number"
                              value={String(edited.credibility)}
                              onChange={(e) => updateMediaSource(row.id, { credibility: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[90px]" type="number" value={String(edited.bias)} onChange={(e) => updateMediaSource(row.id, { bias: Number(e.target.value) || 0 })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-8 w-[90px]" type="number" value={String(edited.reach)} onChange={(e) => updateMediaSource(row.id, { reach: Number(e.target.value) || 0 })} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 w-[110px]"
                              type="number"
                              value={String(edited.established)}
                              onChange={(e) => updateMediaSource(row.id, { established: Number(e.target.value) || 0 })}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input
                              className="h-8 min-w-[220px]"
                              value={(edited.specialties || []).join(', ')}
                              onChange={(e) => updateMediaSourceSpecialties(row.id, e.target.value)}
                            />
                          </TableCell>
                          <TableCell className="p-2">
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="ghost" onClick={() => handleResetMediaSourceRow(row.id)}>
                                Reset
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => confirmDelete(`Delete media source "${row.id}"?`, () => handleDeleteMediaSource(row.id))}
                              >
                                Delete
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>

                <p className="text-xs text-muted-foreground">CSV import/export uses <code>|</code> inside a cell for list fields (e.g. <code>specialties</code>).</p>
              </TabsContent>

              <TabsContent value="mediaTemplates" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Media Templates: <span className="font-medium text-foreground">{isEditorDataReady ? changedMediaTemplateCount : 0}</span> changed
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={handleImportMediaTemplateCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportMediaTemplateCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleResetMediaTemplatesView}>
                      Reset view
                    </Button>
                    <Button size="sm" onClick={applyMediaTemplateEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  CSV rows use <code>type,key,order,text</code>; ordering is numeric. A blank order and text clears a template list.
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Event type</Label>
                    <Select value={mediaTemplateKey} onValueChange={setMediaTemplateKey}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {mediaTemplateKeys.map((k) => (
                          <SelectItem key={k} value={k}>
                            {k}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1 lg:col-span-2">
                    <Label className="text-xs text-muted-foreground">Add new event type</Label>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        value={newMediaTemplateKey}
                        onChange={(e) => setNewMediaTemplateKey(e.target.value)}
                        placeholder="e.g. premiere"
                      />
                      <Button size="sm" variant="secondary" onClick={handleAddMediaTemplateType}>
                        Add type
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!mediaTemplateKey}
                        onClick={() => handleResetMediaTemplateType(mediaTemplateKey)}
                      >
                        Reset type
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={
                          !mediaTemplateKey ||
                          (baseMediaHeadlineTemplates as any)[mediaTemplateKey] !== undefined ||
                          (baseMediaContentTemplates as any)[mediaTemplateKey] !== undefined
                        }
                        onClick={() =>
                          confirmDelete(
                            `Delete media template event type "${mediaTemplateKey}"?`,
                            () => handleDeleteMediaTemplateType(mediaTemplateKey),
                            'Delete event type?',
                            'Delete type'
                          )
                        }
                      >
                        Delete type
                      </Button>
                    </div>
                  </div>
                </div>

                {mediaTemplateKey ? (
                  <Tabs defaultValue="headlines" className="w-full">
                    <TabsList>
                      <TabsTrigger value="headlines">Headlines</TabsTrigger>
                      <TabsTrigger value="content">Content</TabsTrigger>
                    </TabsList>

                    <TabsContent value="headlines" className="space-y-3">
                      <div className="flex items-center justify-end">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleAddMediaTemplateRow('headline', mediaTemplateKey)}
                        >
                          Add headline
                        </Button>
                      </div>

                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="p-2 w-[60px]">#</TableHead>
                            <TableHead className="p-2">Template</TableHead>
                            <TableHead className="p-2"></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(mediaHeadlineTemplateEdits[mediaTemplateKey] || []).map((t, idx) => (
                            <TableRow key={`h-${idx}`}>
                              <TableCell className="p-2 font-mono text-xs">{idx + 1}</TableCell>
                              <TableCell className="p-2">
                                <Textarea
                                  className="min-h-[64px] font-mono text-xs"
                                  value={t}
                                  onChange={(e) => updateMediaTemplateRow('headline', mediaTemplateKey, idx, e.target.value)}
                                />
                              </TableCell>
                              <TableCell className="p-2">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    confirmDelete(
                                      `Delete headline template row #${idx + 1}?`,
                                      () => handleDeleteMediaTemplateRow('headline', mediaTemplateKey, idx)
                                    )
                                  }
                                >
                                  Delete
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TabsContent>

                    <TabsContent value="content" className="space-y-3">
                      <div className="flex items-center justify-end">
                        <Button size="sm" variant="secondary" onClick={() => handleAddMediaTemplateRow('content', mediaTemplateKey)}>
                          Add content
                        </Button>
                      </div>

                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="p-2 w-[60px]">#</TableHead>
                            <TableHead className="p-2">Template</TableHead>
                            <TableHead className="p-2"></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(mediaContentTemplateEdits[mediaTemplateKey] || []).map((t, idx) => (
                            <TableRow key={`c-${idx}`}>
                              <TableCell className="p-2 font-mono text-xs">{idx + 1}</TableCell>
                              <TableCell className="p-2">
                                <Textarea
                                  className="min-h-[96px] font-mono text-xs"
                                  value={t}
                                  onChange={(e) => updateMediaTemplateRow('content', mediaTemplateKey, idx, e.target.value)}
                                />
                              </TableCell>
                              <TableCell className="p-2">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    confirmDelete(
                                      `Delete content template row #${idx + 1}?`,
                                      () => handleDeleteMediaTemplateRow('content', mediaTemplateKey, idx)
                                    )
                                  }
                                >
                                  Delete
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TabsContent>
                  </Tabs>
                ) : (
                  <p className="text-sm text-muted-foreground">Select an event type to edit templates.</p>
                )}

                <p className="text-xs text-muted-foreground">
                  Tip: templates can include placeholders like <code>{'{FilmTitle}'}</code>, <code>{'{StudioName}'}</code>, and <code>{'{ActorName}'}</code>.
                </p>
              </TabsContent>

              <TabsContent value="parodyNames" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Parody Names: <span className="font-medium text-foreground">{isEditorDataReady ? (parodyNamesIsChanged ? 'changed' : 'no changes') : 'loading'}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={handleImportParodyNameCsvClick} disabled={!isEditorDataReady}>
                      Import CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportParodyNameCsv} disabled={!isEditorDataReady}>
                      Export CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleResetParodyNames}>
                      Reset view
                    </Button>
                    <Button size="sm" onClick={applyParodyNamesEdits} disabled={!isEditorDataReady}>
                      Apply changes
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  CSV rows use <code>mapType,key,value</code>. Included mapping sets replace the selected source's mappings; blank key/value rows clear a set.
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Parody source key</Label>
                    <Select value={parodyNamesKey} onValueChange={setParodyNamesKey}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {parodyNameKeys.map((k) => (
                          <SelectItem key={k} value={k}>
                            {k}
                          </SelectItem>
                        ))}
                        {parodyNamesKey && !parodyNameKeys.includes(parodyNamesKey) ? (
                          <SelectItem value={parodyNamesKey}>{parodyNamesKey} (draft)</SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Add parody source key</Label>
                    <div className="flex gap-2">
                      <Input value={newParodyNamesKey} onChange={(event) => setNewParodyNamesKey(event.target.value)} placeholder="e.g. New Franchise" />
                      <Button size="sm" variant="secondary" onClick={handleAddParodyNamesKey} disabled={!isEditorDataReady}>Add key</Button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium">byCharacterId</div>
                      <Button size="sm" variant="secondary" onClick={handleAddParodyByCharacterIdRow}>
                        Add row
                      </Button>
                    </div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="p-2">key</TableHead>
                          <TableHead className="p-2">value</TableHead>
                          <TableHead className="p-2"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parodyByCharacterIdRows.map((r, idx) => (
                          <TableRow key={`c-${idx}`}>
                            <TableCell className="p-2">
                              <Input className="h-8" value={r.key} onChange={(e) => updateParodyByCharacterIdRow(idx, { key: e.target.value })} />
                            </TableCell>
                            <TableCell className="p-2">
                              <Input className="h-8" value={r.value} onChange={(e) => updateParodyByCharacterIdRow(idx, { value: e.target.value })} />
                            </TableCell>
                            <TableCell className="p-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => confirmDelete('Delete this mapping row?', () => handleDeleteParodyByCharacterIdRow(idx))}
                              >
                                Delete
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium">byTemplateId</div>
                      <Button size="sm" variant="secondary" onClick={handleAddParodyByTemplateIdRow}>
                        Add row
                      </Button>
                    </div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="p-2">key</TableHead>
                          <TableHead className="p-2">value</TableHead>
                          <TableHead className="p-2"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parodyByTemplateIdRows.map((r, idx) => (
                          <TableRow key={`t-${idx}`}>
                            <TableCell className="p-2">
                              <Input className="h-8" value={r.key} onChange={(e) => updateParodyByTemplateIdRow(idx, { key: e.target.value })} />
                            </TableCell>
                            <TableCell className="p-2">
                              <Input className="h-8" value={r.value} onChange={(e) => updateParodyByTemplateIdRow(idx, { value: e.target.value })} />
                            </TableCell>
                            <TableCell className="p-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => confirmDelete('Delete this mapping row?', () => handleDeleteParodyByTemplateIdRow(idx))}
                              >
                                Delete
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Tip: deleting a row generates a patch payload that sets the key to <code>null</code> so deep-merge patching can remove it.
                </p>
              </TabsContent>

              <TabsContent value="playerCircleDrama" className="space-y-5">
                <Alert>
                  <AlertTitle>Player-circle event tuning</AlertTitle>
                  <AlertDescription>
                    Numeric values are range-checked. Leave text overrides blank to keep the built-in event or media copy.
                  </AlertDescription>
                </Alert>

                <section className="space-y-3">
                  <h3 className="font-semibold">Drama tuning</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {PLAYER_CIRCLE_DRAMA_FIELDS.map((field) => (
                      <div className="space-y-1" key={field.key}>
                        <Label htmlFor={`drama-${field.key}`}>{field.label}</Label>
                        <Input
                          id={`drama-${field.key}`}
                          type="number"
                          min={field.min}
                          max={field.max}
                          step={field.step}
                          value={dramaNumericDrafts[field.key] ?? String(selectedDramaConfig[field.key])}
                          onChange={(event) => setDramaNumericDrafts((previous) => ({
                            ...previous,
                            [field.key]: event.target.value,
                          }))}
                          onBlur={(event) => {
                            const rawValue = event.currentTarget.value;
                            const value = Number(rawValue);
                            if (!rawValue.trim() || !Number.isFinite(value) || value < field.min || value > field.max) {
                              setDramaNumericDrafts((previous) => {
                                const next = { ...previous };
                                delete next[field.key];
                                return next;
                              });
                              toast({
                                title: 'Invalid drama tuning value',
                                description: `${field.label} must be between ${field.min} and ${field.max}.`,
                                variant: 'destructive',
                              });
                              return;
                            }
                            if (value === selectedDramaConfig[field.key]) {
                              setDramaNumericDrafts((previous) => {
                                const next = { ...previous };
                                delete next[field.key];
                                return next;
                              });
                              return;
                            }
                            updateDramaConfig(field.key, value);
                          }}
                        />
                        <p className="text-xs text-muted-foreground">
                          Range: {field.min} to {field.max}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="font-semibold">Event copy overrides</h3>
                  <div className="grid gap-4 lg:grid-cols-2">
                    {PLAYER_CIRCLE_DRAMA_EVENTS.map((event) => (
                      <div className="space-y-2 rounded-md border p-3" key={event.target}>
                        <h4 className="text-sm font-medium">{event.label}</h4>
                        <div className="space-y-1">
                          <Label htmlFor={`drama-event-title-${event.target}`}>Title override</Label>
                          <Input
                            id={`drama-event-title-${event.target}`}
                            value={getDramaTextOverride('playerCircleDramaEvent', event.target, 'title')}
                            onChange={(inputEvent) => updateDramaTextOverride(
                              'playerCircleDramaEvent',
                              event.target,
                              'title',
                              inputEvent.target.value
                            )}
                            placeholder="Use the built-in title"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`drama-event-description-${event.target}`}>Description override</Label>
                          <Textarea
                            id={`drama-event-description-${event.target}`}
                            rows={3}
                            value={getDramaTextOverride('playerCircleDramaEvent', event.target, 'description')}
                            onChange={(inputEvent) => updateDramaTextOverride(
                              'playerCircleDramaEvent',
                              event.target,
                              'description',
                              inputEvent.target.value
                            )}
                            placeholder="Use the built-in description"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="font-semibold">Media template overrides</h3>
                  <div className="grid gap-4 lg:grid-cols-2">
                    {PLAYER_CIRCLE_DRAMA_MEDIA.map((template) => (
                      <div className="space-y-2 rounded-md border p-3" key={template.target}>
                        <h4 className="text-sm font-medium">{template.label}</h4>
                        <div className="space-y-1">
                          <Label htmlFor={`drama-media-headline-${template.target}`}>Headline override</Label>
                          <Input
                            id={`drama-media-headline-${template.target}`}
                            value={getDramaTextOverride('playerCircleDramaMedia', template.target, 'headline')}
                            onChange={(inputEvent) => updateDramaTextOverride(
                              'playerCircleDramaMedia',
                              template.target,
                              'headline',
                              inputEvent.target.value
                            )}
                            placeholder="Use the built-in headline"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`drama-media-content-${template.target}`}>Content override</Label>
                          <Textarea
                            id={`drama-media-content-${template.target}`}
                            rows={3}
                            value={getDramaTextOverride('playerCircleDramaMedia', template.target, 'content')}
                            onChange={(inputEvent) => updateDramaTextOverride(
                              'playerCircleDramaMedia',
                              template.target,
                              'content',
                              inputEvent.target.value
                            )}
                            placeholder="Use the built-in content"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="json" className="space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Mod ID</Label>
                  <Input className="w-[180px]" value={quickModId} onChange={(e) => setQuickModId(e.target.value)} />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Entity</Label>
                  <Select value={quickEntityType} onValueChange={(v) => setQuickEntityType(v as EntityType)}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ENTITY_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Op</Label>
                  <Select value={quickOp} onValueChange={(v) => setQuickOp(v as ModOp)}>
                    <SelectTrigger className="w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="insert">insert</SelectItem>
                      <SelectItem value="update">update</SelectItem>
                      <SelectItem value="delete">delete</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Target</Label>
                  <Input className="w-[220px]" value={quickTarget} onChange={(e) => setQuickTarget(e.target.value)} placeholder="e.g. source_1" />
                </div>

                <div className="flex-1" />

                <Button size="sm" variant="secondary" onClick={handleImportClick}>
                  Import database
                </Button>
                <Button size="sm" variant="secondary" onClick={handleDownloadJson}>
                  Export database
                </Button>
                <Button size="sm" variant="secondary" onClick={handleInstallPackageClick}>
                  Install package
                </Button>
                <Button size="sm" variant="secondary" onClick={handleExportSelectedMod}>
                  Export selected mod
                </Button>
                <Button size="sm" variant="secondary" onClick={handleCopyJson}>
                  Copy JSON
                </Button>
                <Button size="sm" onClick={handleAddQuickPatch}>
                  Add patch
                </Button>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Payload JSON</Label>
                <Textarea
                  value={quickPayload}
                  onChange={(e) => setQuickPayload(e.target.value)}
                  placeholder={quickOp === 'delete' ? '(delete op ignores payload)' : '{\n  "name": "New name"\n}'}
                  disabled={quickOp === 'delete'}
                  className="min-h-[120px] font-mono text-xs"
                />
              </div>

              <p className="text-xs text-muted-foreground">
                Supported entity types: <code>{ENTITY_TYPES.join('</code>, <code>')}</code>
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Mod bundle JSON</Label>
              <Textarea
                value={raw}
                onChange={(e) => {
                  setRaw(e.target.value);
                  setSaveFailure(null);
                }}
                className="min-h-[420px] font-mono text-xs"
              />
            </div>
          </TabsContent>
        </Tabs>
        <Dialog
          open={!!selectedTalent}
          onOpenChange={(open) => {
            if (!open) setSelectedTalentId(null);
          }}
        >
          <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedTalent?.name ?? 'Talent profile'}</DialogTitle>
            </DialogHeader>
            {selectedTalent && (
              <Tabs
                value={talentProfileSection}
                onValueChange={setTalentProfileSection}
                orientation="vertical"
                className="grid gap-4 md:grid-cols-[170px_minmax(0,1fr)]"
              >
                <TabsList className="flex h-auto flex-col items-stretch justify-start gap-1">
                  <TabsTrigger className="justify-start" value="profile">Profile</TabsTrigger>
                  <TabsTrigger className="justify-start" value="skills">Skills</TabsTrigger>
                  <TabsTrigger className="justify-start" value="popularity">Popularity & market</TabsTrigger>
                  <TabsTrigger className="justify-start" value="career">Career & background</TabsTrigger>
                </TabsList>

                <div className="min-w-0">
                  <TabsContent value="profile" className="mt-0 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-name">Name</Label>
                        <Input id="talent-profile-name" value={selectedTalent.name} onChange={(event) => updateTalent(selectedTalent.id, { name: event.target.value })} />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-type">Profession</Label>
                        <Select value={selectedTalent.type} onValueChange={(value) => updateTalent(selectedTalent.id, { type: value as TalentPerson['type'] })}>
                          <SelectTrigger id="talent-profile-type"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="actor">Actor</SelectItem>
                            <SelectItem value="director">Director</SelectItem>
                            <SelectItem value="writer">Writer</SelectItem>
                            <SelectItem value="producer">Producer</SelectItem>
                            <SelectItem value="cinematographer">Cinematographer</SelectItem>
                            <SelectItem value="editor">Editor</SelectItem>
                            <SelectItem value="composer">Composer</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-age">Age</Label>
                        <Input id="talent-profile-age" type="number" min="0" value={String(selectedTalent.age)} onChange={(event) => updateTalent(selectedTalent.id, { age: Number(event.target.value) || 0 })} />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-nationality">Nationality</Label>
                        <Input id="talent-profile-nationality" value={selectedTalent.nationality ?? ''} onChange={(event) => updateTalent(selectedTalent.id, { nationality: event.target.value || undefined })} placeholder="Optional" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-gender">Gender</Label>
                        <Select
                          value={selectedTalent.gender ?? 'not-set'}
                          onValueChange={(value) => updateTalent(selectedTalent.id, { gender: value === 'not-set' ? undefined : value as TalentPerson['gender'] })}
                        >
                          <SelectTrigger id="talent-profile-gender"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="not-set">Not set</SelectItem>
                            <SelectItem value="Male">Male</SelectItem>
                            <SelectItem value="Female">Female</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-race">Race</Label>
                        <Select
                          value={selectedTalent.race ?? 'not-set'}
                          onValueChange={(value) => updateTalent(selectedTalent.id, { race: value === 'not-set' ? undefined : value as TalentPerson['race'] })}
                        >
                          <SelectTrigger id="talent-profile-race"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="not-set">Not set</SelectItem>
                            <SelectItem value="White">White</SelectItem>
                            <SelectItem value="Black">Black</SelectItem>
                            <SelectItem value="Asian">Asian</SelectItem>
                            <SelectItem value="Latino">Latino</SelectItem>
                            <SelectItem value="Middle Eastern">Middle Eastern</SelectItem>
                            <SelectItem value="Indigenous">Indigenous</SelectItem>
                            <SelectItem value="Mixed">Mixed</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">Profile edits are staged in this database until you apply and save the mod.</p>
                  </TabsContent>

                  <TabsContent value="skills" className="mt-0 space-y-4">
                    {selectedTalent.type === 'actor' && selectedActingSkills ? (
                      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                        {ACTING_SKILL_LABELS.map(({ key, label }) => {
                          const rating = selectedActingSkills[key];
                          return (
                            <div key={key} className="space-y-1">
                              <div className="flex items-center justify-between text-sm">
                                <Label htmlFor={`acting-skill-${key}`}>{label}</Label>
                                <span className="tabular-nums">{rating}/100</span>
                              </div>
                              <Progress value={rating} aria-label={`${label}: ${rating}`} />
                              <Input
                                id={`acting-skill-${key}`}
                                type="number"
                                min="0"
                                max="100"
                                value={String(rating)}
                                onChange={(event) => updateTalent(selectedTalent.id, {
                                  actingSkills: { ...selectedActingSkills, [key]: Math.max(0, Math.min(100, Number(event.target.value) || 0)) },
                                })}
                              />
                            </div>
                          );
                        })}
                      </div>
                    ) : selectedTalent.type === 'director' && selectedDirectingSkills ? (
                      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                        {DIRECTING_SKILL_LABELS.map(({ key, label }) => {
                          const rating = selectedDirectingSkills[key];
                          return (
                            <div key={key} className="space-y-1">
                              <div className="flex items-center justify-between text-sm">
                                <Label htmlFor={`directing-skill-${key}`}>{label}</Label>
                                <span className="tabular-nums">{rating}/100</span>
                              </div>
                              <Progress value={rating} aria-label={`${label}: ${rating}`} />
                              <Input
                                id={`directing-skill-${key}`}
                                type="number"
                                min="0"
                                max="100"
                                value={String(rating)}
                                onChange={(event) => updateTalent(selectedTalent.id, {
                                  directingSkills: { ...selectedDirectingSkills, [key]: Math.max(0, Math.min(100, Number(event.target.value) || 0)) },
                                })}
                              />
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">This profession does not have a dedicated skill-rating profile in the game.</p>
                    )}
                  </TabsContent>

                  <TabsContent value="popularity" className="mt-0 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-reputation">Industry reputation</Label>
                        <Input id="talent-profile-reputation" type="number" min="0" max="100" value={String(selectedTalent.reputation)} onChange={(event) => updateTalent(selectedTalent.id, { reputation: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })} />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-market">Market value</Label>
                        <Input id="talent-profile-market" type="number" min="0" value={String(selectedTalent.marketValue)} onChange={(event) => updateTalent(selectedTalent.id, { marketValue: Math.max(0, Number(event.target.value) || 0) })} />
                      </div>
                      {selectedTalent.type === 'actor' && (
                        <div className="space-y-1">
                          <Label htmlFor="talent-profile-fame">Star fame</Label>
                          <Input id="talent-profile-fame" type="number" min="0" max="100" value={String(selectedTalent.fame ?? selectedTalent.reputation)} onChange={(event) => updateTalent(selectedTalent.id, { fame: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })} />
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">These values affect talent pricing, interest, and audience draw.</p>
                  </TabsContent>

                  <TabsContent value="career" className="mt-0 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-experience">Years of experience</Label>
                        <Input id="talent-profile-experience" type="number" min="0" value={String(selectedTalent.experience)} onChange={(event) => updateTalent(selectedTalent.id, { experience: Math.max(0, Number(event.target.value) || 0) })} />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-start-year">Career start year</Label>
                        <Input id="talent-profile-start-year" type="number" value={selectedTalent.careerStartYear ?? ''} onChange={(event) => updateTalent(selectedTalent.id, { careerStartYear: event.target.value ? Number(event.target.value) : undefined })} placeholder="Optional" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-stage">Career stage</Label>
                        <Select value={selectedTalent.careerStage ?? 'unknown'} onValueChange={(value) => updateTalent(selectedTalent.id, { careerStage: value as TalentPerson['careerStage'] })}>
                          <SelectTrigger id="talent-profile-stage"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unknown">Unknown</SelectItem>
                            <SelectItem value="rising">Rising</SelectItem>
                            <SelectItem value="established">Established</SelectItem>
                            <SelectItem value="veteran">Veteran</SelectItem>
                            <SelectItem value="legend">Legend</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-contract">Contract status</Label>
                        <Select value={selectedTalent.contractStatus} onValueChange={(value) => updateTalent(selectedTalent.id, { contractStatus: value as TalentPerson['contractStatus'] })}>
                          <SelectTrigger id="talent-profile-contract"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="available">Available</SelectItem>
                            <SelectItem value="contracted">Contracted</SelectItem>
                            <SelectItem value="exclusive">Exclusive</SelectItem>
                            <SelectItem value="retired">Retired</SelectItem>
                            <SelectItem value="busy">Busy</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-genres">Genres</Label>
                        <Input id="talent-profile-genres" value={(selectedTalent.genres || []).join(', ')} onChange={(event) => updateTalentGenres(selectedTalent.id, event.target.value)} placeholder="Optional, comma-separated" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-specialties">Specialties</Label>
                        <Input id="talent-profile-specialties" value={(selectedTalent.specialties || []).join(', ')} onChange={(event) => updateTalentSpecialties(selectedTalent.id, event.target.value)} placeholder="Optional, comma-separated" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-traits">Traits</Label>
                        <Input id="talent-profile-traits" value={(selectedTalent.traits || []).join(', ')} onChange={(event) => updateTalentTraits(selectedTalent.id, event.target.value)} placeholder="Optional, comma-separated" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="talent-profile-archetype">Archetype</Label>
                        <Input id="talent-profile-archetype" value={selectedTalent.archetype ?? ''} onChange={(event) => updateTalent(selectedTalent.id, { archetype: event.target.value || undefined })} placeholder="Optional" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="talent-profile-biography">Biography</Label>
                      <Textarea id="talent-profile-biography" value={selectedTalent.biography ?? ''} onChange={(event) => updateTalent(selectedTalent.id, { biography: event.target.value || undefined })} placeholder="Optional background for this talent profile" />
                    </div>
                  </TabsContent>
                </div>
              </Tabs>
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
    </>
  );
};
