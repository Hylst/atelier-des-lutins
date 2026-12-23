// ============================================================================
//  Sauvegarde locale versionnée de L'Atelier des Lutins : campagne de Noël,
//  difficulté, sourdine, records par nuit et nuit en cours pour la reprise.
//  Un stockage abîmé ou d'une autre forme retombe sur les valeurs par défaut.
// ============================================================================
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  NIGHTS,
  type Difficulty,
} from './constants';
import { isSimSnapshot, type SimSnapshot } from './sim';
import { QUALITY_ORDER } from './quality';
import type { Quality } from './quality';

export const STORAGE_KEY = 'atelier-des-lutins-v1';
export const SAVE_VERSION = 1;

export interface NightBest {
  night: number;
  difficulty: Difficulty;
  stars: number;
  gifts: number;
  delivered: number;
  wrong: number;
  bestCombo: number;
  timeLeft: number;
  gold: number;
}

export interface SaveData {
  version: 1;
  difficulty: Difficulty;
  muted: boolean;
  music: number;
  sfx: number;
  quality: Quality;
  /** Plus haute nuit débloquée (1 à NIGHTS.length). */
  unlocked: number;
  completed: number[];
  /** Records indexés par `${difficulty}:${night}`. */
  best: Record<string, NightBest>;
  /** Instantané de la nuit en cours, null si aucune. */
  inProgress: SimSnapshot | null;
}

export interface NightResultInput {
  night: number;
  difficulty: Difficulty;
  won: boolean;
  gifts: number;
  delivered: number;
  wrong: number;
  bestCombo: number;
  timeLeft: number;
  gold: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const MAX_NIGHT = NIGHTS.length;

export function bestKey(difficulty: Difficulty, night: number): string {
  return `${difficulty}:${night}`;
}

const intIn = (value: unknown, min: number, max: number, fallback = min): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : fallback;

const numAtLeast = (value: unknown, min = 0, fallback = min): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, value) : fallback;

export function starsFor(gifts: number, target: number, timeLeft: number, wrong: number): number {
  if (gifts < target) return 0;
  if (wrong <= 1 && timeLeft >= 60) return 3;
  if (wrong <= 3 || timeLeft >= 30) return 2;
  return 1;
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    difficulty: DEFAULT_DIFFICULTY,
    muted: false,
    music: 0.7,
    sfx: 0.85,
    quality: 'auto',
    unlocked: 1,
    completed: [],
    best: {},
    inProgress: null,
  };
}

function normalizeBest(raw: unknown): NightBest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  if (typeof src.difficulty !== 'string' || !DIFFICULTY_ORDER.includes(src.difficulty as Difficulty)) return null;
  if (typeof src.night !== 'number' || !Number.isInteger(src.night) || src.night < 1 || src.night > MAX_NIGHT) return null;
  return {
    night: src.night,
    difficulty: src.difficulty as Difficulty,
    stars: intIn(src.stars, 1, 3, 1),
    gifts: intIn(src.gifts, 0, 9999, 0),
    delivered: intIn(src.delivered, 0, 9999, 0),
    wrong: intIn(src.wrong, 0, 9999, 0),
    bestCombo: intIn(src.bestCombo, 0, 9999, 0),
    timeLeft: numAtLeast(src.timeLeft, 0, 0),
    gold: intIn(src.gold, 0, 999999, 0),
  };
}

export function normalizeSave(raw: unknown): SaveData {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const difficulty =
    typeof src.difficulty === 'string' && DIFFICULTY_ORDER.includes(src.difficulty as Difficulty)
      ? (src.difficulty as Difficulty)
      : DEFAULT_DIFFICULTY;
  const muted = src.muted === true;
  const unit = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
  const music = unit(src.music, 0.7);
  const sfx = unit(src.sfx, 0.85);
  const quality: Quality = QUALITY_ORDER.includes(src.quality as Quality) ? (src.quality as Quality) : 'auto';
  const completedSet = new Set<number>();
  if (Array.isArray(src.completed)) {
    for (const value of src.completed) {
      if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_NIGHT) completedSet.add(value);
    }
  }
  const completed = [...completedSet].sort((a, b) => a - b);
  const rawUnlocked = src.unlocked;
  let unlocked =
    typeof rawUnlocked === 'number' && Number.isInteger(rawUnlocked) && rawUnlocked >= 1 && rawUnlocked <= MAX_NIGHT ? rawUnlocked : 1;
  for (const night of completed) unlocked = Math.max(unlocked, Math.min(MAX_NIGHT, night + 1));
  const best: Record<string, NightBest> = {};
  if (src.best && typeof src.best === 'object' && !Array.isArray(src.best)) {
    for (const [key, value] of Object.entries(src.best as Record<string, unknown>)) {
      const record = normalizeBest(value);
      if (record && key === bestKey(record.difficulty, record.night)) best[key] = record;
    }
  }
  let inProgress: SimSnapshot | null = null;
  if (isSimSnapshot(src.inProgress) && src.inProgress.night <= unlocked) inProgress = src.inProgress;
  return { version: SAVE_VERSION, difficulty, muted, music, sfx, quality, unlocked, completed, best, inProgress };
}

function defaultStorage(): StorageLike | undefined {
  if (typeof localStorage === 'undefined') return undefined;
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

export function readSave(storage: StorageLike | undefined = defaultStorage()): SaveData {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (raw) return normalizeSave(JSON.parse(raw));
  } catch {
    /* sauvegarde illisible : valeurs par défaut */
  }
  return defaultSave();
}

export function writeSave(save: SaveData, storage: StorageLike | undefined = defaultStorage()): SaveData {
  const clean = normalizeSave(save);
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    /* stockage indisponible : la partie continue sans persistance */
  }
  return clean;
}

export function setDifficulty(save: SaveData, difficulty: Difficulty): SaveData {
  const clean = normalizeSave(save);
  return normalizeSave({
    ...clean,
    difficulty: DIFFICULTY_ORDER.includes(difficulty) ? difficulty : clean.difficulty,
  });
}

export function setMuted(save: SaveData, muted: boolean): SaveData {
  const clean = normalizeSave(save);
  return normalizeSave({ ...clean, muted: muted === true });
}

export function withInProgress(save: SaveData, snapshot: SimSnapshot | null): SaveData {
  const clean = normalizeSave(save);
  return normalizeSave({ ...clean, inProgress: snapshot });
}

function betterRecord(candidate: NightBest, existing: NightBest): boolean {
  if (candidate.stars !== existing.stars) return candidate.stars > existing.stars;
  if (candidate.delivered !== existing.delivered) return candidate.delivered > existing.delivered;
  if (candidate.timeLeft !== existing.timeLeft) return candidate.timeLeft > existing.timeLeft;
  if (candidate.wrong !== existing.wrong) return candidate.wrong < existing.wrong;
  return candidate.bestCombo > existing.bestCombo;
}

/** Enregistre le bilan d'une nuit : déblocage, records et effacement de la reprise. */
export function recordNightResult(save: SaveData, input: NightResultInput): SaveData {
  const clean = normalizeSave(save);
  const night = intIn(input.night, 1, MAX_NIGHT, 1);
  const difficulty = DIFFICULTY_ORDER.includes(input.difficulty) ? input.difficulty : clean.difficulty;
  const next: SaveData = { ...clean, inProgress: null };
  if (!input.won) return normalizeSave(next);
  const config = NIGHTS.find((item) => item.id === night) ?? NIGHTS[0];
  const gifts = intIn(input.gifts, 0, 9999, 0);
  const candidate: NightBest = {
    night,
    difficulty,
    stars: starsFor(gifts, config.giftTarget, input.timeLeft, input.wrong),
    gifts,
    delivered: intIn(input.delivered, 0, 9999, 0),
    wrong: intIn(input.wrong, 0, 9999, 0),
    bestCombo: intIn(input.bestCombo, 0, 9999, 0),
    timeLeft: numAtLeast(input.timeLeft, 0, 0),
    gold: intIn(input.gold, 0, 999999, 0),
  };
  const key = bestKey(difficulty, night);
  const existing = next.best[key];
  const best = { ...next.best };
  if (!existing || betterRecord(candidate, existing)) best[key] = candidate;
  const completedSet = new Set(next.completed);
  completedSet.add(night);
  return normalizeSave({
    ...next,
    completed: [...completedSet].sort((a, b) => a - b),
    unlocked: Math.max(next.unlocked, Math.min(MAX_NIGHT, night + 1)),
    best,
  });
}
