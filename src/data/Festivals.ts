import type { ModBundle } from '@/types/modding';
import { hasRealWorldFilmMod } from '@/utils/modding';
import { getModBundle } from '@/utils/moddingStore';

export interface FestivalDef {
  id: string;
  name: string;
  prestige: number; // 0-100, higher -> stronger acclaim impact
  awards: string[]; // notable distinctions
  biddingAvailable?: boolean; // whether marketplace bidding is available
  schedule: string; // festival calendar schedule or date window
  scheduleWeek: number; // week-of-year when the festival occurs
}

export const FESTIVALS: FestivalDef[] = [
  {
    id: 'cannes-like',
    name: "Palais d'Or Film Fest",
    prestige: 92,
    awards: ['Golden Palmette', 'Best Director', 'Best Actor'],
    biddingAvailable: true,
    schedule: 'Annual event in late May (Week 21)',
    scheduleWeek: 21,
  },
  {
    id: 'sundance-like',
    name: 'Snowhaven Independent Film Fest',
    prestige: 74,
    awards: ['Audience Gem', 'Best Indie Feature'],
    biddingAvailable: true,
    schedule: 'Annual event in late January (Week 4)',
    scheduleWeek: 4,
  },
  {
    id: 'venice-like',
    name: 'Laguna International Festival',
    prestige: 86,
    awards: ['Laurel Prize', 'Best Cinematography'],
    biddingAvailable: false,
    schedule: 'Annual event in early September (Week 36)',
    scheduleWeek: 36,
  },
  {
    id: 'tiff-like',
    name: 'Maple City Film Showcase',
    prestige: 78,
    awards: ['Audience Choice', 'Critics Pick'],
    biddingAvailable: true,
    schedule: 'Annual event in mid-September (Week 38)',
    scheduleWeek: 38,
  },
];

const REAL_WORLD_FESTIVALS: FestivalDef[] = [
  {
    id: 'cannes-like',
    name: 'Cannes Film Festival',
    prestige: 92,
    awards: ["Palme d'Or", 'Grand Prix', 'Best Director'],
    biddingAvailable: true,
    schedule: 'Annual event in May (Week 21)',
    scheduleWeek: 21,
  },
  {
    id: 'sundance-like',
    name: 'Sundance Film Festival',
    prestige: 74,
    awards: ['U.S. Grand Jury Prize', 'Audience Award'],
    biddingAvailable: true,
    schedule: 'Annual event in January (Week 4)',
    scheduleWeek: 4,
  },
  {
    id: 'venice-like',
    name: 'Venice International Film Festival',
    prestige: 86,
    awards: ['Golden Lion', 'Silver Lion'],
    biddingAvailable: false,
    schedule: 'Annual event in August or September (Week 36)',
    scheduleWeek: 36,
  },
  {
    id: 'tiff-like',
    name: 'Toronto International Film Festival',
    prestige: 78,
    awards: ["People's Choice Award", 'Platform Prize'],
    biddingAvailable: true,
    schedule: 'Annual event in September (Week 38)',
    scheduleWeek: 38,
  },
];

export function getFestivals(mods?: ModBundle): FestivalDef[] {
  const bundle = mods ?? getModBundle();
  return hasRealWorldFilmMod(bundle) ? REAL_WORLD_FESTIVALS : FESTIVALS;
}

export function getFestivalById(id?: string, mods?: ModBundle) {
  if (!id) return undefined;
  return getFestivals(mods).find((f) => f.id === id);
}

export function getFestivalByWeek(week?: number, mods?: ModBundle) {
  if (typeof week !== 'number') return undefined;
  return getFestivals(mods).find((f) => f.scheduleWeek === week);
}

export function getFestivalOptions(mods?: ModBundle) {
  return getFestivals(mods).map((f) => ({ id: f.id, label: f.name, prestige: f.prestige }));
}
