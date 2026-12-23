// ---------------------------------------------------------------------------
// L'ATELIER DES LUTINS : constantes partagées (grille, directions, coûts, réglages)
// ---------------------------------------------------------------------------

export const GRID_W = 14; // X: 0..13
export const GRID_H = 12; // Z: 0..11
export const DOCK_X = 14; // Quai du Traîneau

export const TICK_RATE = 20; // ticks de simulation / seconde
export const TICK_DT = 1 / TICK_RATE;

/** 0: Nord (-Z) · 1: Est (+X) · 2: Sud (+Z) · 3: Ouest (-X) */
export type Dir = 0 | 1 | 2 | 3;
export const DX = [0, 1, 0, -1];
export const DZ = [-1, 0, 1, 0];
export const opp = (d: number): Dir => ((d + 2) & 3) as Dir;
export const leftOf = (d: number): Dir => ((d + 3) & 3) as Dir;
export const rightOf = (d: number): Dir => ((d + 1) & 3) as Dir;
export const rotCW = (d: number): Dir => ((d + 1) & 3) as Dir;
export const DIR_NAMES = ['Nord', 'Est', 'Sud', 'Ouest'];
export const DIR_ARROWS = ['↑', '→', '↓', '←'];

export type Kind =
  | 'conveyor'
  | 'spawner'
  | 'workbench'
  | 'painter'
  | 'wrapper'
  | 'sorter'
  | 'catapult';

export type Mat = 'wood' | 'fabric' | 'tech';
export type PaintColor = 'red' | 'blue' | 'green';
export type Col = 'none' | PaintColor;
export type ToyType = 'raw' | 'train' | 'bear' | 'console';
export type FinalToy = Exclude<ToyType, 'raw'>;

export interface ItemState {
  type: ToyType;
  material: Mat;
  color: Col;
  wrapped: boolean;
  ribbon: boolean;
}

export const COSTS: Record<Kind, number> = {
  conveyor: 10,
  spawner: 50,
  workbench: 100,
  painter: 120,
  wrapper: 150,
  sorter: 80,
  catapult: 200,
};
export const REFUND_RATE = 0.8;

export const KIND_LABEL: Record<Kind, string> = {
  conveyor: 'Tapis roulant',
  spawner: 'Distributeur',
  workbench: 'Établi de façonnage',
  painter: 'Cabine de peinture',
  wrapper: 'Emballeuse',
  sorter: 'Trieur intelligent',
  catapult: 'Catapulte à cadeaux',
};

export const MAT_LABEL: Record<Mat, string> = { wood: 'Bois', fabric: 'Tissu', tech: 'Électronique' };
export const MAT_TOY: Record<Mat, FinalToy> = { wood: 'train', fabric: 'bear', tech: 'console' };
export const TOY_LABEL: Record<ToyType, string> = {
  raw: 'Matière brute',
  train: 'Petit train',
  bear: 'Ours en peluche',
  console: 'Console portable',
};
export const COLOR_LABEL: Record<Col, string> = {
  none: 'Brut',
  red: 'Rouge Noël',
  blue: 'Bleu Polaire',
  green: 'Vert Sapin',
};
export const COLOR_HEX: Record<PaintColor, number> = {
  red: 0xd9302f,
  blue: 0x2f7fe0,
  green: 0x1f9a4d,
};
export const COLOR_CSS: Record<PaintColor, string> = { red: '#d9302f', blue: '#2f7fe0', green: '#1f9a4d' };
export const MAT_VARIANTS: Mat[] = ['wood', 'fabric', 'tech'];
export const PAINT_VARIANTS: PaintColor[] = ['red', 'blue', 'green'];

// ---------------------------------------------------------------------------
// Campagne de Noël : trois nuits, trois difficultés
// ---------------------------------------------------------------------------
export type Difficulty = 'apprenti' | 'lutin' | 'grand-faiseur';
export const DIFFICULTY_ORDER: Difficulty[] = ['apprenti', 'lutin', 'grand-faiseur'];
export const DEFAULT_DIFFICULTY: Difficulty = 'lutin';

export interface DifficultyConfig {
  id: Difficulty;
  name: string;
  desc: string;
  goldDelta: number;
  orderTimeMul: number;
  overheatMul: number;
  expirePenalty: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  apprenti: {
    id: 'apprenti',
    name: 'Apprenti',
    desc: 'Caisse renforcée, commandes plus longues et surchauffes plus rares.',
    goldDelta: 80,
    orderTimeMul: 1.15,
    overheatMul: 1.3,
    expirePenalty: 10,
  },
  lutin: {
    id: 'lutin',
    name: 'Lutin',
    desc: 'L’équilibre de référence de l’atelier.',
    goldDelta: 0,
    orderTimeMul: 1,
    overheatMul: 1,
    expirePenalty: 15,
  },
  'grand-faiseur': {
    id: 'grand-faiseur',
    name: 'Grand Faiseur',
    desc: 'Caisse serrée, commandes plus courtes et surchauffes plus fréquentes.',
    goldDelta: -70,
    orderTimeMul: 0.86,
    overheatMul: 0.78,
    expirePenalty: 20,
  },
};

export interface NightConfig {
  id: number;
  name: string;
  subtitle: string;
  giftTarget: number;
  nightLength: number;
  startGold: number;
}

export const NIGHTS: NightConfig[] = [
  { id: 1, name: 'La Veille', subtitle: 'Le premier courrier de Noël', giftTarget: 30, nightLength: 720, startGold: 450 },
  { id: 2, name: 'Le Réveillon', subtitle: 'Les lettres s’accumulent sous la porte', giftTarget: 36, nightLength: 720, startGold: 450 },
  { id: 3, name: 'Le Grand Départ', subtitle: 'Tout le Pôle Nord compte sur vous', giftTarget: 42, nightLength: 660, startGold: 420 },
];

export const MAX_NIGHT = NIGHTS.length;

export function getNight(id: number): NightConfig {
  return NIGHTS.find((night) => night.id === id) ?? NIGHTS[0];
}

// ---------------------------------------------------------------------------
// Réglages de simulation (en secondes de jeu)
// ---------------------------------------------------------------------------
export const TUNE = {
  startGold: 450,
  nightLength: 720, // 12:00 avant l'aube
  giftTarget: 30,
  conveyorSpeed: 1.5, // cases / s
  conveyorGap: 0.5, // distance mini entre deux objets
  spawnInterval: { wood: 3.0, fabric: 3.0, tech: 3.5 } as Record<Mat, number>,
  workbenchTime: 2.0,
  painterTime: 1.5,
  wrapperTime: 1.5,
  bypassTime: 0.6,
  sorterTime: 0.5,
  catapultLoad: 0.4,
  catapultSwing: 0.15,
  catapultRecover: 0.7,
  flightTime: 0.8,
  overheatEvery: 18,
  brokenSpeed: 0.25,
  repairClicks: 3,
  jamTime: 4.0,
  chillEvery: 90,
  chillDuration: 12,
  chillSlow: 0.55,
  frenzyDuration: 30,
  frenzySpeed: 1.25,
  frenzyGold: 1.2,
  frenzyCombo: 3,
  maxOrders: 5,
  expirePenalty: 15,
};

// Hauteurs de référence (unités monde)
export const BELT_Y = 0.14;
export const ARM_PIVOT_Y = 0.62;
export const ARM_LEN = 0.42;
export const ARM_REST = -0.45;
export const ARM_COCK = -0.85;
export const ARM_FIRE = 1.15;

// Traîneau (Quai Est)
export const SLEIGH_X = 17.6;
export const SLEIGH_Z = 7.4;
/** Point d'impact dans la hotte */
export const HOTTE_TARGET = { x: SLEIGH_X, y: 1.75, z: SLEIGH_Z + 0.5 };

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export interface Rng {
  (): number;
  getState(): number;
  setState(state: number): void;
}

/** PRNG déterministe (mulberry32), état sérialisable pour la reprise de nuit */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  const rng = (() => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Rng;
  rng.getState = () => a;
  rng.setState = (state: number) => {
    a = state >>> 0;
  };
  return rng;
}
