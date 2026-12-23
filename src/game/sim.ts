// ---------------------------------------------------------------------------
// L'ATELIER DES LUTINS : Simulation déterministe (pas fixe, aucune dépendance Three)
// ---------------------------------------------------------------------------
import {
  ARM_COCK,
  ARM_FIRE,
  ARM_LEN,
  ARM_PIVOT_Y,
  ARM_REST,
  BELT_Y,
  COSTS,
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  DX,
  DZ,
  GRID_H,
  GRID_W,
  HOTTE_TARGET,
  MAT_TOY,
  NIGHTS,
  REFUND_RATE,
  TICK_DT,
  TUNE,
  clamp,
  getNight,
  leftOf,
  lerp,
  makeRng,
  opp,
  rightOf,
  rotCW,
  smooth,
  type Col,
  type Difficulty,
  type Dir,
  type FinalToy,
  type ItemState,
  type Kind,
  type Mat,
  type PaintColor,
  type Rng,
  type ToyType,
} from './constants';

export type FilterKey = 'red' | 'blue' | 'green' | 'raw' | 'train' | 'bear' | 'console' | 'wrapped';
export type OutRel = 'left' | 'front' | 'right';
export interface SorterConfig {
  mode: 'alt2' | 'alt3' | 'filter';
  filter: FilterKey;
  match: OutRel;
  other: OutRel;
}
export type Phase = 'idle' | 'working' | 'jammed' | 'loading' | 'swing' | 'recover';

export interface Item extends ItemState {
  id: number;
  p: number;
  entry: 0 | 1 | 2; // 0 arrière · 1 gauche · 2 droite (relatif à la case porteuse)
  holder: number; // id du bâtiment, 0 = en l'air
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  fresh: boolean;
}

export interface Building {
  id: number;
  kind: Kind;
  variant: string;
  x: number;
  z: number;
  dir: Dir;
  // tapis
  items: Item[];
  curve: -1 | 0 | 1;
  sheltered: boolean;
  // machines
  item: Item | null;
  p: number;
  phase: Phase;
  timer: number;
  duration: number;
  transformed: boolean;
  bypass: boolean;
  ops: number;
  broken: boolean;
  repairClicks: number;
  // distributeur
  flash: number;
  // trieur
  sort: SorterConfig;
  rr: number;
  outRel: OutRel;
  blockedT: number;
}

export interface OrderSpec {
  type: FinalToy;
  color: Col;
  wrapped: boolean;
}
export interface Order {
  id: number;
  spec: OrderSpec;
  time: number;
  duration: number;
  reward: number;
}

interface Projectile {
  item: Item;
  t: number;
  dur: number;
  x0: number;
  y0: number;
  z0: number;
  cx: number;
  cy: number;
  cz: number;
  x1: number;
  y1: number;
  z1: number;
  sleigh: boolean;
}

export type SimEvent =
  | { t: 'built'; b: Building }
  | { t: 'removed'; b: Building }
  | { t: 'rotated'; b: Building }
  | { t: 'conveyor'; b: Building }
  | { t: 'itemNew'; item: Item }
  | { t: 'itemChanged'; item: Item }
  | { t: 'itemGone'; item: Item; why: 'fell' | 'scrap' | 'destroyed' | 'sleigh' | 'miss'; x: number; z: number; dir: number }
  | { t: 'spawn'; b: Building }
  | { t: 'op'; b: Building }
  | { t: 'broken'; b: Building }
  | { t: 'repairHit'; b: Building; n: number }
  | { t: 'repaired'; b: Building }
  | { t: 'jam'; b: Building }
  | { t: 'unjam'; b: Building }
  | { t: 'launch'; b: Building; item: Item; sleigh: boolean }
  | { t: 'delivered'; ok: boolean; label: string; reward: number; x: number; y: number; z: number }
  | { t: 'orderNew'; order: Order }
  | { t: 'orderFail'; order: Order }
  | { t: 'orderDone'; order: Order }
  | { t: 'frenzy'; on: boolean }
  | { t: 'chill'; on: boolean }
  | { t: 'takeoff' }
  | { t: 'lost' };

export type GameStatus = 'playing' | 'takeoff' | 'won' | 'lost';

// ---------------------------------------------------------------------------
// Instantané sérialisable d'une nuit en cours (sauvegarde et reprise)
// ---------------------------------------------------------------------------
export interface ItemSnapshot {
  id: number;
  type: ToyType;
  material: Mat;
  color: Col;
  wrapped: boolean;
  ribbon: boolean;
  p: number;
  entry: 0 | 1 | 2;
  holder: number;
  x: number;
  y: number;
  z: number;
}

export interface BuildingSnapshot {
  id: number;
  kind: Kind;
  variant: string;
  x: number;
  z: number;
  dir: Dir;
  item: ItemSnapshot | null;
  items: ItemSnapshot[];
  p: number;
  phase: Phase;
  timer: number;
  duration: number;
  transformed: boolean;
  bypass: boolean;
  ops: number;
  broken: boolean;
  repairClicks: number;
  flash: number;
  sort: SorterConfig;
  rr: number;
  outRel: OutRel;
  blockedT: number;
}

export interface OrderSnapshot extends Order {}

export interface ProjectileSnapshot {
  item: ItemSnapshot;
  t: number;
  dur: number;
  x0: number;
  y0: number;
  z0: number;
  cx: number;
  cy: number;
  cz: number;
  x1: number;
  y1: number;
  z1: number;
  sleigh: boolean;
}

export interface SimSnapshot {
  version: 1;
  night: number;
  difficulty: Difficulty;
  rng: number;
  tick: number;
  time: number;
  timeLeft: number;
  gold: number;
  gifts: number;
  delivered: number;
  failed: number;
  wrong: number;
  opsCount: number;
  combo: number;
  bestCombo: number;
  frenzyT: number;
  chillT: number;
  nextChillIn: number;
  nextOrderIn: number;
  nextId: number;
  nextItemId: number;
  nextOrderId: number;
  orders: OrderSnapshot[];
  buildings: BuildingSnapshot[];
  projectiles: ProjectileSnapshot[];
}

const KINDS: ReadonlySet<string> = new Set<Kind>([
  'conveyor',
  'spawner',
  'workbench',
  'painter',
  'wrapper',
  'sorter',
  'catapult',
]);
const PHASES: ReadonlySet<string> = new Set<Phase>(['idle', 'working', 'jammed', 'loading', 'swing', 'recover']);
const TOY_TYPES: ReadonlySet<string> = new Set(['raw', 'train', 'bear', 'console']);
const MATS: ReadonlySet<string> = new Set(['wood', 'fabric', 'tech']);
const COLOR_VALUES: ReadonlySet<string> = new Set(['none', 'red', 'blue', 'green']);
const OUT_RELS: ReadonlySet<string> = new Set<OutRel>(['left', 'front', 'right']);
const SORT_MODES: ReadonlySet<string> = new Set(['alt2', 'alt3', 'filter']);
const FILTER_KEYS: ReadonlySet<string> = new Set<FilterKey>([
  'red',
  'blue',
  'green',
  'raw',
  'train',
  'bear',
  'console',
  'wrapped',
]);

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isItemSnapshot(raw: unknown): raw is ItemSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const s = raw as Record<string, unknown>;
  return (
    isNum(s.id) &&
    TOY_TYPES.has(String(s.type)) &&
    MATS.has(String(s.material)) &&
    COLOR_VALUES.has(String(s.color)) &&
    typeof s.wrapped === 'boolean' &&
    typeof s.ribbon === 'boolean' &&
    isNum(s.p) &&
    (s.entry === 0 || s.entry === 1 || s.entry === 2) &&
    isNum(s.holder) &&
    isNum(s.x) &&
    isNum(s.y) &&
    isNum(s.z)
  );
}

function itemSnapshot(it: Item): ItemSnapshot {
  return {
    id: it.id,
    type: it.type,
    material: it.material,
    color: it.color,
    wrapped: it.wrapped,
    ribbon: it.ribbon,
    p: it.p,
    entry: it.entry,
    holder: it.holder,
    x: it.x,
    y: it.y,
    z: it.z,
  };
}

/** Validation structurelle d'un instantané lu depuis une sauvegarde */
export function isSimSnapshot(raw: unknown): raw is SimSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const s = raw as Record<string, unknown>;
  if (s.version !== 1) return false;
  if (!Number.isInteger(s.night) || (s.night as number) < 1 || (s.night as number) > NIGHTS.length) return false;
  if (typeof s.difficulty !== 'string' || !DIFFICULTY_ORDER.includes(s.difficulty as Difficulty)) return false;
  const numericKeys = [
    'rng',
    'tick',
    'time',
    'timeLeft',
    'gold',
    'gifts',
    'delivered',
    'failed',
    'wrong',
    'opsCount',
    'combo',
    'bestCombo',
    'frenzyT',
    'chillT',
    'nextChillIn',
    'nextOrderIn',
    'nextId',
    'nextItemId',
    'nextOrderId',
  ];
  for (const key of numericKeys) if (!isNum(s[key])) return false;
  if (!Array.isArray(s.buildings) || !Array.isArray(s.orders) || !Array.isArray(s.projectiles)) return false;
  if (s.buildings.length > GRID_W * GRID_H) return false;
  for (const rawB of s.buildings) {
    if (!rawB || typeof rawB !== 'object' || Array.isArray(rawB)) return false;
    const b = rawB as Record<string, unknown>;
    if (!isNum(b.id) || !KINDS.has(String(b.kind)) || typeof b.variant !== 'string') return false;
    if (!Number.isInteger(b.x) || !Number.isInteger(b.z)) return false;
    if ((b.x as number) < 0 || (b.z as number) < 0 || (b.x as number) >= GRID_W || (b.z as number) >= GRID_H) return false;
    if (!Number.isInteger(b.dir) || (b.dir as number) < 0 || (b.dir as number) > 3) return false;
    if (!PHASES.has(String(b.phase))) return false;
    if (b.item !== null && !isItemSnapshot(b.item)) return false;
    if (!Array.isArray(b.items) || !b.items.every(isItemSnapshot)) return false;
    if (!OUT_RELS.has(String(b.outRel))) return false;
    if (!isNum(b.p) || !isNum(b.timer) || !isNum(b.duration) || !isNum(b.ops) || !isNum(b.repairClicks)) return false;
    if (!isNum(b.flash) || !isNum(b.rr) || !isNum(b.blockedT)) return false;
    if (b.sort && typeof b.sort === 'object') {
      const sort = b.sort as Record<string, unknown>;
      if (!SORT_MODES.has(String(sort.mode)) || !FILTER_KEYS.has(String(sort.filter))) return false;
      if (!OUT_RELS.has(String(sort.match)) || !OUT_RELS.has(String(sort.other))) return false;
    } else return false;
  }
  for (const rawO of s.orders) {
    if (!rawO || typeof rawO !== 'object' || Array.isArray(rawO)) return false;
    const o = rawO as Record<string, unknown>;
    if (!isNum(o.id) || !isNum(o.time) || !isNum(o.duration) || !isNum(o.reward)) return false;
    if (!o.spec || typeof o.spec !== 'object' || Array.isArray(o.spec)) return false;
    const spec = o.spec as Record<string, unknown>;
    if (!TOY_TYPES.has(String(spec.type)) || String(spec.type) === 'raw') return false;
    if (!COLOR_VALUES.has(String(spec.color)) || typeof spec.wrapped !== 'boolean') return false;
  }
  for (const rawP of s.projectiles) {
    if (!rawP || typeof rawP !== 'object' || Array.isArray(rawP)) return false;
    const p = rawP as Record<string, unknown>;
    if (!isItemSnapshot(p.item)) return false;
    for (const key of ['t', 'dur', 'x0', 'y0', 'z0', 'cx', 'cy', 'cz', 'x1', 'y1', 'z1']) {
      if (!isNum(p[key])) return false;
    }
    if (typeof p.sleigh !== 'boolean') return false;
  }
  return true;
}

export interface SimOptions {
  night?: number;
  difficulty?: Difficulty;
  /** Construit une simulation vide (utilisé par la reprise depuis un instantané) */
  empty?: boolean;
}

function clampNight(id: number): number {
  if (!Number.isFinite(id)) return 1;
  return Math.min(NIGHTS.length, Math.max(1, Math.floor(id)));
}

// ---------------------------------------------------------------------------
// Utilitaires géométriques partagés (simulation + rendu)
// ---------------------------------------------------------------------------
/** Points d'entrée locaux (repère case : avant = -Z, droite = +X) */
export const ENTRY_LOCAL: [number, number][] = [
  [0, 0.5], // arrière
  [-0.5, 0], // gauche
  [0.5, 0], // droite
];

export function relDir(dir: number, rel: OutRel): Dir {
  return rel === 'front' ? (dir as Dir) : rel === 'left' ? leftOf(dir) : rightOf(dir);
}

/** Angle du bras de catapulte selon la phase (partagé avec le rendu) */
export function armAngle(phase: Phase, p: number, timer: number): number {
  switch (phase) {
    case 'loading':
      return ARM_REST + (ARM_COCK - ARM_REST) * smooth(p);
    case 'swing': {
      const t = clamp(timer / TUNE.catapultSwing, 0, 1);
      return ARM_COCK + (ARM_FIRE - ARM_COCK) * (t * t);
    }
    case 'recover': {
      const t = clamp(timer / TUNE.catapultRecover, 0, 1);
      return ARM_REST + (ARM_FIRE - ARM_REST) * Math.exp(-5 * t) * Math.cos(10 * t);
    }
    default:
      return ARM_REST;
  }
}

export function itemMatches(item: ItemState, key: FilterKey): boolean {
  switch (key) {
    case 'red':
    case 'blue':
    case 'green':
      return item.color === key;
    case 'raw':
      return item.type === 'raw';
    case 'wrapped':
      return item.wrapped;
    default:
      return item.type === key;
  }
}

const TMP: [number, number] = [0, 0];
/** Bézier quadratique entrée -> sortie avec point de contrôle au centre de la case */
function bez(entry: number, ex: number, ez: number, q: number) {
  const [ax, az] = ENTRY_LOCAL[entry];
  const u = 1 - q;
  TMP[0] = u * u * ax + q * q * ex;
  TMP[1] = u * u * az + q * q * ez;
}
/** Progression "traversée de machine" : entrée -> repos au centre -> sortie */
function remapQ(p: number) {
  if (p < 0.25) return (p / 0.25) * 0.5;
  if (p < 0.75) return 0.5;
  return 0.5 + ((p - 0.75) / 0.25) * 0.5;
}
const MACHINE_H: Record<Kind, number> = {
  conveyor: BELT_Y,
  spawner: BELT_Y,
  workbench: 0.36,
  painter: BELT_Y,
  wrapper: BELT_Y,
  sorter: BELT_Y + 0.02,
  catapult: BELT_Y,
};

export const DEFAULT_SORTER: SorterConfig = { mode: 'alt2', filter: 'red', match: 'left', other: 'front' };

// ---------------------------------------------------------------------------
export class Simulation {
  night: number;
  difficulty: Difficulty;
  giftTarget: number;
  nightLength: number;
  startGold: number;
  overheatEvery: number;
  orderTimeMul: number;
  expirePenalty: number;
  tick = 0;
  time = 0;
  timeLeft: number;
  gold: number;
  gifts = 0;
  status: GameStatus = 'playing';
  grid: (Building | null)[] = [];
  buildings = new Map<number, Building>();
  updateOrder: Building[] = [];
  items = new Map<number, Item>();
  projectiles: Projectile[] = [];
  orders: Order[] = [];
  combo = 0;
  bestCombo = 0;
  frenzyT = 0;
  chillT = 0;
  nextChillIn: number = TUNE.chillEvery;
  nextOrderIn = 8;
  delivered = 0;
  failed = 0;
  wrong = 0;
  opsCount = 0;
  events: SimEvent[] = [];

  private rng: Rng;
  private nextId = 1;
  private nextItemId = 1;
  private nextOrderId = 1;

  constructor(seed = 1225, options: SimOptions = {}) {
    const nightCfg = getNight(clampNight(options.night ?? 1));
    const difficulty = DIFFICULTIES[options.difficulty ?? DEFAULT_DIFFICULTY] ?? DIFFICULTIES[DEFAULT_DIFFICULTY];
    this.night = nightCfg.id;
    this.difficulty = difficulty.id;
    this.giftTarget = nightCfg.giftTarget;
    this.nightLength = nightCfg.nightLength;
    this.startGold = Math.max(0, nightCfg.startGold + difficulty.goldDelta);
    this.overheatEvery = Math.max(3, Math.round(TUNE.overheatEvery * difficulty.overheatMul));
    this.orderTimeMul = difficulty.orderTimeMul;
    this.expirePenalty = difficulty.expirePenalty;
    this.timeLeft = this.nightLength;
    this.gold = this.startGold;
    this.rng = makeRng(seed);
    this.grid = new Array(GRID_W * GRID_H).fill(null);
    if (!options.empty) {
      this.buildStarter();
      this.orders.push(this.makeOrder(true));
      this.events.push({ t: 'orderNew', order: this.orders[0] });
    }
  }

  // ----------------------------------------------------------------- grille
  inGrid(x: number, z: number) {
    return x >= 0 && z >= 0 && x < GRID_W && z < GRID_H;
  }
  cell(x: number, z: number): Building | null {
    return this.inGrid(x, z) ? this.grid[z * GRID_W + x] : null;
  }
  tier() {
    return Math.min(4, Math.floor(this.delivered / 3));
  }

  private buildStarter() {
    this.create('spawner', 'wood', 2, 5, 1);
    for (let x = 3; x <= 6; x++) this.create('conveyor', '', x, 5, 1);
    this.create('workbench', '', 7, 5, 1);
    this.create('conveyor', '', 8, 5, 1);
    this.create('conveyor', '', 9, 5, 1);
    this.create('catapult', '', 10, 5, 1);
    this.recompute();
    for (const b of this.buildings.values()) if (b.kind === 'spawner') b.timer = TUNE.spawnInterval.wood * 0.6;
  }

  private create(kind: Kind, variant: string, x: number, z: number, dir: Dir): Building {
    const b: Building = {
      id: this.nextId++,
      kind,
      variant,
      x,
      z,
      dir,
      items: [],
      curve: 0,
      sheltered: false,
      item: null,
      p: 0,
      phase: 'idle',
      timer: 0,
      duration: 1,
      transformed: false,
      bypass: false,
      ops: 0,
      broken: false,
      repairClicks: 0,
      flash: 0,
      sort: { ...DEFAULT_SORTER },
      rr: 0,
      outRel: 'front',
      blockedT: 0,
    };
    this.grid[z * GRID_W + x] = b;
    this.buildings.set(b.id, b);
    this.events.push({ t: 'built', b });
    return b;
  }

  // ------------------------------------------------------------ commandes
  canPlace(kind: Kind, x: number, z: number, dir: Dir): string | null {
    if (!this.inGrid(x, z)) return "Hors de l'atelier";
    const ex = this.cell(x, z);
    let refund = 0;
    if (ex) {
      if (kind === 'conveyor' && ex.kind === 'conveyor') return ex.dir === dir ? 'Déjà posé' : null;
      if (ex.kind !== 'conveyor') return 'Case occupée';
      refund = Math.floor(COSTS.conveyor * REFUND_RATE);
    }
    if (this.gold < COSTS[kind] - refund) return "Pas assez d'or";
    return null;
  }

  place(kind: Kind, variant: string, x: number, z: number, dir: Dir): { ok: boolean; reason?: string; rotated?: boolean } {
    const reason = this.canPlace(kind, x, z, dir);
    if (reason) return { ok: false, reason };
    const ex = this.cell(x, z);
    if (ex && kind === 'conveyor') {
      ex.dir = dir;
      this.recompute();
      this.events.push({ t: 'rotated', b: ex });
      return { ok: true, rotated: true };
    }
    if (ex) this.gold += this.removeBuilding(ex);
    this.gold -= COSTS[kind];
    const b = this.create(kind, variant, x, z, dir);
    if (kind === 'sorter') b.sort = { ...DEFAULT_SORTER };
    this.recompute();
    return { ok: true };
  }

  demolish(x: number, z: number): boolean {
    const b = this.cell(x, z);
    if (!b) return false;
    this.gold += this.removeBuilding(b);
    this.recompute();
    return true;
  }

  rotateAt(x: number, z: number): Building | null {
    const b = this.cell(x, z);
    if (!b) return null;
    b.dir = rotCW(b.dir);
    this.recompute();
    this.events.push({ t: 'rotated', b });
    return b;
  }

  setSorter(id: number, patch: Partial<SorterConfig>) {
    const b = this.buildings.get(id);
    if (!b || b.kind !== 'sorter') return;
    b.sort = { ...b.sort, ...patch };
  }

  repairClick(id: number): boolean {
    const b = this.buildings.get(id);
    if (!b || !b.broken) return false;
    b.repairClicks++;
    this.events.push({ t: 'repairHit', b, n: b.repairClicks });
    if (b.repairClicks >= TUNE.repairClicks) {
      b.broken = false;
      b.repairClicks = 0;
      this.events.push({ t: 'repaired', b });
    }
    return true;
  }

  private removeBuilding(b: Building): number {
    const kill = (it: Item) => {
      this.items.delete(it.id);
      this.events.push({ t: 'itemGone', item: it, why: 'destroyed', x: it.x, z: it.z, dir: b.dir });
    };
    for (const it of b.items) kill(it);
    b.items = [];
    if (b.item) kill(b.item);
    b.item = null;
    this.grid[b.z * GRID_W + b.x] = null;
    this.buildings.delete(b.id);
    this.events.push({ t: 'removed', b });
    return Math.floor(COSTS[b.kind] * REFUND_RATE);
  }

  // ------------------------------------------------- topologie / connexions
  private outputsInto(nb: Building, md: number): boolean {
    switch (nb.kind) {
      case 'catapult':
        return false;
      case 'sorter':
        return md === nb.dir || md === leftOf(nb.dir) || md === rightOf(nb.dir);
      default:
        return nb.dir === md;
    }
  }

  private downstream(b: Building): Building[] {
    const out: Building[] = [];
    const push = (d: number) => {
      const t = this.cell(b.x + DX[d], b.z + DZ[d]);
      if (t) out.push(t);
    };
    if (b.kind === 'catapult') return out;
    if (b.kind === 'sorter') {
      push(b.dir);
      push(leftOf(b.dir));
      push(rightOf(b.dir));
    } else push(b.dir);
    return out;
  }

  /** Recalcule courbes de tapis, abris contre le vent et ordre de mise à jour */
  recompute() {
    const list = [...this.buildings.values()];
    for (const b of list) {
      if (b.kind !== 'conveyor') continue;
      const feeds = (md: number) => {
        const nb = this.cell(b.x - DX[md], b.z - DZ[md]);
        return !!nb && this.outputsInto(nb, md);
      };
      const back = feeds(b.dir);
      const fromLeft = feeds(rightOf(b.dir)); // objet se déplaçant vers la droite = vient de la gauche
      const fromRight = feeds(leftOf(b.dir));
      let curve: -1 | 0 | 1 = 0;
      if (!back && fromLeft !== fromRight) curve = fromLeft ? -1 : 1;
      if (curve !== b.curve) {
        b.curve = curve;
        this.events.push({ t: 'conveyor', b });
      }
      let shelter = false;
      for (let d = 0; d < 4; d++) {
        const nb = this.cell(b.x + DX[d], b.z + DZ[d]);
        if (nb && nb.kind !== 'conveyor') shelter = true;
      }
      b.sheltered = shelter;
    }
    // ordre : aval d'abord (post-ordre DFS) pour un flux sans latence
    const seen = new Set<number>();
    const order: Building[] = [];
    const visit = (b: Building) => {
      if (seen.has(b.id)) return;
      seen.add(b.id);
      for (const t of this.downstream(b)) visit(t);
      order.push(b);
    };
    for (const b of list) visit(b);
    this.updateOrder = order;
  }

  // ------------------------------------------------------------- transport
  private staticAccepts(t: Building, md: number): boolean {
    if (t.kind === 'spawner') return false;
    if (t.kind === 'sorter') return md === t.dir;
    return md !== opp(t.dir);
  }

  canAccept(t: Building, md: number): boolean {
    if (!this.staticAccepts(t, md)) return false;
    if (t.kind === 'conveyor') {
      if (t.items.length >= 2) return false;
      const last = t.items[t.items.length - 1];
      return !last || last.p >= TUNE.conveyorGap - 1e-6;
    }
    if (t.kind === 'sorter') return !t.item;
    if (t.kind === 'catapult') return !t.item && t.phase === 'idle';
    return !t.item && t.phase === 'idle';
  }

  private acceptAt(t: Building, item: Item, md: number) {
    item.holder = t.id;
    item.p = 0;
    item.entry = md === t.dir ? 0 : md === rightOf(t.dir) ? 1 : 2;
    switch (t.kind) {
      case 'conveyor':
        t.items.push(item);
        break;
      case 'sorter':
        t.item = item;
        t.p = 0;
        t.blockedT = 0;
        this.sorterRoute(t, item);
        break;
      case 'catapult':
        t.item = item;
        t.phase = 'loading';
        t.p = 0;
        t.timer = 0;
        break;
      default:
        this.startProcess(t, item);
    }
    this.locate(item);
  }

  private fall(item: Item, nx: number, nz: number, dir: number) {
    this.items.delete(item.id);
    this.events.push({ t: 'itemGone', item, why: 'fell', x: nx, z: nz, dir });
  }

  // ------------------------------------------------------------- machines
  private newItem(state: ItemState): Item {
    return {
      ...state,
      id: this.nextItemId++,
      p: 0,
      entry: 0,
      holder: 0,
      x: 0,
      y: 0,
      z: 0,
      px: 0,
      py: 0,
      pz: 0,
      fresh: true,
    };
  }

  private startProcess(b: Building, item: Item) {
    b.item = item;
    b.p = 0;
    b.transformed = false;
    b.bypass = false;
    b.timer = 0;
    let dur = 0;
    let jam = false;
    switch (b.kind) {
      case 'workbench':
        dur = item.type === 'raw' ? TUNE.workbenchTime : 0;
        break;
      case 'painter':
        dur = item.type !== 'raw' && !item.wrapped && item.color !== b.variant ? TUNE.painterTime : 0;
        break;
      case 'wrapper':
        if (item.wrapped) dur = 0;
        else if (item.type === 'raw' || item.color === 'none') jam = true;
        else dur = TUNE.wrapperTime;
        break;
      default:
        break;
    }
    if (jam) {
      b.phase = 'jammed';
      b.timer = TUNE.jamTime;
      b.duration = 1;
      this.events.push({ t: 'jam', b });
      return;
    }
    if (dur === 0) {
      b.bypass = true;
      dur = TUNE.bypassTime;
    }
    b.duration = dur;
    b.phase = 'working';
  }

  private transform(b: Building, item: Item) {
    switch (b.kind) {
      case 'workbench':
        item.type = MAT_TOY[item.material];
        break;
      case 'painter':
        item.color = b.variant as PaintColor;
        break;
      case 'wrapper':
        item.wrapped = true;
        item.ribbon = true;
        break;
      default:
        break;
    }
    this.events.push({ t: 'itemChanged', item });
  }

  private afterOp(b: Building) {
    b.ops++;
    this.opsCount++;
    this.events.push({ t: 'op', b });
    if (this.opsCount % this.overheatEvery === 0 && !b.broken) {
      b.broken = true;
      b.repairClicks = 0;
      this.events.push({ t: 'broken', b });
    }
  }

  private updateProcessor(b: Building) {
    const it = b.item;
    if (!it) return;
    if (b.phase === 'jammed') {
      b.p = Math.min(0.5, b.p + TICK_DT / 0.8);
      b.timer -= TICK_DT;
      if (b.timer <= 0) {
        this.items.delete(it.id);
        this.events.push({ t: 'itemGone', item: it, why: 'scrap', x: it.x, z: it.z, dir: b.dir });
        b.item = null;
        b.phase = 'idle';
        b.p = 0;
        this.events.push({ t: 'unjam', b });
      }
      return;
    }
    if (b.phase !== 'working') return;
    const mul = (b.broken ? TUNE.brokenSpeed : 1) * (this.frenzyT > 0 ? TUNE.frenzySpeed : 1);
    b.p = Math.min(1, b.p + (TICK_DT / b.duration) * mul);
    if (!b.transformed && b.p >= 0.5) {
      b.transformed = true;
      if (!b.bypass) {
        this.transform(b, it);
        this.afterOp(b);
      }
    }
    if (b.p >= 1) {
      const t = this.cell(b.x + DX[b.dir], b.z + DZ[b.dir]);
      if (t && this.canAccept(t, b.dir)) {
        b.item = null;
        b.phase = 'idle';
        b.p = 0;
        this.acceptAt(t, it, b.dir);
      }
    }
  }

  private updateSpawner(b: Building) {
    const interval = TUNE.spawnInterval[b.variant as Mat];
    b.timer = Math.min(interval, b.timer + TICK_DT);
    if (b.flash > 0) b.flash = Math.max(0, b.flash - TICK_DT);
    if (b.timer < interval) return;
    const t = this.cell(b.x + DX[b.dir], b.z + DZ[b.dir]);
    if (!t || !this.canAccept(t, b.dir)) return;
    const item = this.newItem({ type: 'raw', material: b.variant as Mat, color: 'none', wrapped: false, ribbon: false });
    this.items.set(item.id, item);
    this.events.push({ t: 'itemNew', item });
    this.acceptAt(t, item, b.dir);
    b.timer = 0;
    b.flash = 0.45;
    this.events.push({ t: 'spawn', b });
  }

  private sorterRoute(b: Building, item: Item) {
    const cfg = b.sort;
    if (cfg.mode === 'filter') {
      b.outRel = itemMatches(item, cfg.filter) ? cfg.match : cfg.other;
      return;
    }
    const outs: OutRel[] = cfg.mode === 'alt2' ? ['left', 'right'] : ['left', 'front', 'right'];
    const n = outs.length;
    let chosen = -1;
    let fallback = -1;
    for (let i = 0; i < n; i++) {
      const idx = (b.rr + i) % n;
      const od = relDir(b.dir, outs[idx]);
      const t = this.cell(b.x + DX[od], b.z + DZ[od]);
      if (!t || !this.staticAccepts(t, od)) continue;
      if (fallback < 0) fallback = idx;
      if (this.canAccept(t, od)) {
        chosen = idx;
        break;
      }
    }
    if (chosen < 0) chosen = fallback;
    if (chosen < 0) {
      b.outRel = 'front';
    } else {
      b.outRel = outs[chosen];
      b.rr = (chosen + 1) % n;
    }
  }

  private updateSorter(b: Building) {
    const it = b.item;
    if (!it) return;
    b.p = Math.min(1, b.p + TICK_DT / TUNE.sorterTime);
    if (b.p < 1) return;
    const od = relDir(b.dir, b.outRel);
    const t = this.cell(b.x + DX[od], b.z + DZ[od]);
    if (t && this.canAccept(t, od)) {
      b.item = null;
      b.p = 0;
      b.blockedT = 0;
      this.acceptAt(t, it, od);
    } else {
      b.blockedT += TICK_DT;
      if (b.sort.mode !== 'filter' && b.blockedT > 0.6) {
        const prev = b.outRel;
        this.sorterRoute(b, it);
        b.blockedT = 0;
        if (b.outRel !== prev) b.p = 0.5;
      }
    }
  }

  private updateCatapult(b: Building) {
    switch (b.phase) {
      case 'loading':
        b.p = Math.min(1, b.p + TICK_DT / TUNE.catapultLoad);
        if (b.p >= 1) {
          b.phase = 'swing';
          b.timer = 0;
        }
        break;
      case 'swing':
        b.timer += TICK_DT;
        if (b.timer >= TUNE.catapultSwing - 1e-9) {
          this.launch(b);
          b.phase = 'recover';
          b.timer = 0;
        }
        break;
      case 'recover':
        b.timer += TICK_DT;
        if (b.timer >= TUNE.catapultRecover) {
          b.phase = 'idle';
          b.timer = 0;
        }
        break;
      default:
        break;
    }
  }

  private launch(b: Building) {
    const item = b.item;
    if (!item) return;
    b.item = null;
    item.holder = 0;
    const lz = -ARM_LEN * Math.cos(ARM_FIRE);
    const ly = ARM_PIVOT_Y + ARM_LEN * Math.sin(ARM_FIRE) - 0.03;
    const fx = DX[b.dir];
    const fz = DZ[b.dir];
    const x0 = b.x + 0.5 + -lz * fx;
    const z0 = b.z + 0.5 + -lz * fz;
    const y0 = ly;
    const sleigh = b.dir === 1;
    let x1: number, y1: number, z1: number;
    if (sleigh) {
      x1 = HOTTE_TARGET.x;
      y1 = HOTTE_TARGET.y;
      z1 = HOTTE_TARGET.z;
    } else {
      x1 = x0 + fx * 3.5;
      z1 = z0 + fz * 3.5;
      y1 = 0.05;
    }
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const apex = Math.max(y0, y1) + 2.2 + dist * 0.12;
    const cy = (4 * apex - y0 - y1) / 2;
    this.projectiles.push({
      item,
      t: 0,
      dur: TUNE.flightTime,
      x0,
      y0,
      z0,
      cx: (x0 + x1) / 2,
      cy,
      cz: (z0 + z1) / 2,
      x1,
      y1,
      z1,
      sleigh,
    });
    item.x = x0;
    item.y = y0;
    item.z = z0;
    this.events.push({ t: 'launch', b, item, sleigh });
  }

  private updateProjectiles() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += TICK_DT;
      const u = Math.min(1, pr.t / pr.dur);
      const v = 1 - u;
      const it = pr.item;
      it.x = v * v * pr.x0 + 2 * v * u * pr.cx + u * u * pr.x1;
      it.y = v * v * pr.y0 + 2 * v * u * pr.cy + u * u * pr.y1;
      it.z = v * v * pr.z0 + 2 * v * u * pr.cz + u * u * pr.z1;
      if (u >= 1) {
        this.projectiles.splice(i, 1);
        if (pr.sleigh) this.deliver(it);
        else {
          this.items.delete(it.id);
          this.events.push({ t: 'itemGone', item: it, why: 'miss', x: Math.floor(pr.x1), z: Math.floor(pr.z1), dir: 0 });
          this.events.push({
            t: 'delivered',
            ok: false,
            label: 'Mauvaise direction !',
            reward: 0,
            x: pr.x1,
            y: 0.6,
            z: pr.z1,
          });
          this.combo = 0;
          this.wrong++;
        }
      }
    }
  }

  // ------------------------------------------------------------ livraison
  private findMatch(item: Item): Order | null {
    let best: Order | null = null;
    for (const o of this.orders) {
      const s = o.spec;
      if (item.type !== s.type) continue;
      if (s.color !== 'none' && s.color !== item.color) continue;
      if (s.wrapped !== item.wrapped) continue;
      if (!best || o.time < best.time) best = o;
    }
    return best;
  }

  private deliver(item: Item) {
    this.items.delete(item.id);
    this.events.push({ t: 'itemGone', item, why: 'sleigh', x: 0, z: 0, dir: 0 });
    const { x, y, z } = HOTTE_TARGET;
    const o = this.findMatch(item);
    if (o) {
      this.orders = this.orders.filter((q) => q !== o);
      const reward = Math.round(o.reward * (this.frenzyT > 0 ? TUNE.frenzyGold : 1));
      this.gold += reward;
      this.gifts++;
      this.delivered++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.events.push({ t: 'orderDone', order: o });
      this.events.push({ t: 'delivered', ok: true, label: `+${reward} Or !`, reward, x, y: y + 0.5, z });
      if (this.combo >= TUNE.frenzyCombo) {
        const was = this.frenzyT > 0;
        this.frenzyT = was ? Math.min(60, this.frenzyT + 20) : TUNE.frenzyDuration;
        this.combo = 0;
        if (!was) this.events.push({ t: 'frenzy', on: true });
      }
      if (this.gifts >= this.giftTarget && this.status === 'playing') {
        this.status = 'takeoff';
        this.orders = [];
        this.events.push({ t: 'takeoff' });
      }
    } else {
      this.combo = 0;
      this.wrong++;
      const same = this.orders.filter((q) => q.spec.type === item.type);
      let label = 'Cadeau non commandé !';
      if (item.type === 'raw') label = 'Matière brute !';
      else if (same.length) {
        const q = same[0].spec;
        if (q.color !== 'none' && q.color !== item.color) label = 'Mauvaise couleur !';
        else if (q.wrapped !== item.wrapped) label = item.wrapped ? 'Emballage non demandé !' : 'Pas emballé !';
      }
      this.events.push({ t: 'delivered', ok: false, label, reward: 0, x, y: y + 0.5, z });
    }
  }

  // --------------------------------------------------------------- commandes
  private pick<T>(arr: T[]): T {
    return arr[Math.floor(this.rng() * arr.length) % arr.length];
  }

  private makeOrder(tutorial = false): Order {
    let spec: OrderSpec;
    const tier = this.tier();
    if (tutorial) {
      spec = { type: 'train', color: 'red', wrapped: true };
    } else {
      const mats = new Set<Mat>();
      const cols = new Set<PaintColor>();
      let wrap = false;
      for (const b of this.buildings.values()) {
        if (b.kind === 'spawner') mats.add(b.variant as Mat);
        else if (b.kind === 'painter') cols.add(b.variant as PaintColor);
        else if (b.kind === 'wrapper') wrap = true;
      }
      const toys: FinalToy[] = mats.size ? [...mats].map((m) => MAT_TOY[m]) : ['train'];
      const pColor = [0.3, 0.55, 0.75, 0.85, 0.9][tier];
      const pWrap = [0.15, 0.4, 0.6, 0.7, 0.8][tier];
      const type = this.pick(toys);
      const color: Col = cols.size && this.rng() < pColor ? this.pick([...cols]) : 'none';
      const wrapped = wrap && color !== 'none' && this.rng() < pWrap;
      spec = { type, color, wrapped };
    }
    const reward =
      40 + (spec.type === 'bear' ? 10 : spec.type === 'console' ? 20 : 0) + (spec.color !== 'none' ? 30 : 0) + (spec.wrapped ? 40 : 0);
    const baseDuration = tutorial
      ? 100
      : Math.round((50 + (spec.color !== 'none' ? 10 : 0) + (spec.wrapped ? 15 : 0)) * (1 - 0.03 * tier));
    const duration = Math.max(8, Math.round(baseDuration * this.orderTimeMul));
    return { id: this.nextOrderId++, spec, time: duration, duration, reward };
  }

  private updateMeta() {
    const dt = TICK_DT;
    if (this.status === 'playing') {
      this.time += dt;
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.status = 'lost';
        this.events.push({ t: 'lost' });
        return;
      }
      // tickets
      for (const o of [...this.orders]) {
        o.time -= dt;
        if (o.time <= 0) {
          this.orders = this.orders.filter((q) => q !== o);
          this.failed++;
          this.combo = 0;
          this.gold = Math.max(0, this.gold - this.expirePenalty);
          this.events.push({ t: 'orderFail', order: o });
        }
      }
      this.nextOrderIn -= dt;
      if (this.orders.length <= 1) this.nextOrderIn = Math.min(this.nextOrderIn, 6);
      if (this.nextOrderIn <= 0 && this.orders.length < TUNE.maxOrders) {
        const o = this.makeOrder();
        this.orders.push(o);
        this.events.push({ t: 'orderNew', order: o });
        this.nextOrderIn = Math.max(11, 18 - this.tier() * 1.5);
      } else if (this.nextOrderIn < 0) this.nextOrderIn = 0;
      // courant d'air glacial
      this.nextChillIn -= dt;
      if (this.nextChillIn <= 0) {
        this.chillT = TUNE.chillDuration;
        this.nextChillIn = TUNE.chillEvery;
        this.events.push({ t: 'chill', on: true });
      }
    }
    if (this.chillT > 0) {
      this.chillT -= dt;
      if (this.chillT <= 0) {
        this.chillT = 0;
        this.events.push({ t: 'chill', on: false });
      }
    }
    if (this.frenzyT > 0) {
      this.frenzyT -= dt;
      if (this.frenzyT <= 0) {
        this.frenzyT = 0;
        this.events.push({ t: 'frenzy', on: false });
      }
    }
  }

  // ------------------------------------------------------------ positions
  /** Calcule la position monde d'un objet tenu par un bâtiment */
  private locate(item: Item) {
    const b = this.buildings.get(item.holder);
    if (!b) return;
    let lx = 0;
    let lz = 0;
    let y = BELT_Y;
    if (b.kind === 'conveyor') {
      bez(item.entry, 0, -0.5, item.p);
      lx = TMP[0];
      lz = TMP[1];
    } else if (b.kind === 'catapult') {
      const th = armAngle(b.phase, b.p, b.timer);
      const bz = -ARM_LEN * Math.cos(th);
      const by = ARM_PIVOT_Y + ARM_LEN * Math.sin(th) - 0.03;
      if (b.phase === 'loading') {
        const e = ENTRY_LOCAL[item.entry];
        const k = smooth(b.p);
        lx = lerp(e[0], 0, k);
        lz = lerp(e[1], bz, k);
        y = lerp(BELT_Y, by, k);
      } else {
        lx = 0;
        lz = bz;
        y = by;
      }
    } else {
      const q = remapQ(b.p);
      let ex = 0;
      let ez = -0.5;
      if (b.kind === 'sorter') {
        if (b.outRel === 'left') {
          ex = -0.5;
          ez = 0;
        } else if (b.outRel === 'right') {
          ex = 0.5;
          ez = 0;
        }
      }
      bez(item.entry, ex, ez, q);
      lx = TMP[0];
      lz = TMP[1];
      y = BELT_Y + (MACHINE_H[b.kind] - BELT_Y) * Math.sin(Math.PI * q);
    }
    const fx = DX[b.dir];
    const fz = DZ[b.dir];
    const rx = DX[rightOf(b.dir)];
    const rz = DZ[rightOf(b.dir)];
    item.x = b.x + 0.5 + lx * rx + -lz * fx;
    item.z = b.z + 0.5 + lx * rz + -lz * fz;
    item.y = y;
  }

  private syncPositions() {
    for (const it of this.items.values()) {
      if (it.holder > 0) this.locate(it);
      if (it.fresh) {
        it.px = it.x;
        it.py = it.y;
        it.pz = it.z;
        it.fresh = false;
      }
    }
  }

  // ------------------------------------------------------------------ tick
  step() {
    if (this.status === 'won' || this.status === 'lost') return;
    this.tick++;
    for (const it of this.items.values()) {
      it.px = it.x;
      it.py = it.y;
      it.pz = it.z;
    }
    this.updateMeta();
    for (const b of this.updateOrder) {
      switch (b.kind) {
        case 'conveyor':
          this.updateConveyor(b);
          break;
        case 'spawner':
          this.updateSpawner(b);
          break;
        case 'sorter':
          this.updateSorter(b);
          break;
        case 'catapult':
          this.updateCatapult(b);
          break;
        default:
          this.updateProcessor(b);
      }
    }
    this.updateProjectiles();
    this.syncPositions();
  }

  private updateConveyor(b: Building) {
    const its = b.items;
    if (!its.length) return;
    const slow = this.chillT > 0 && !b.sheltered ? TUNE.chillSlow : 1;
    const sp = TUNE.conveyorSpeed * TICK_DT * slow;
    for (let i = 0; i < its.length; i++) {
      const it = its[i];
      const limit = i === 0 ? 1 : its[i - 1].p - TUNE.conveyorGap;
      const np = it.p + sp;
      it.p = np > limit ? Math.max(it.p, limit) : np;
    }
    const f = its[0];
    if (f.p < 1) return;
    const nx = b.x + DX[b.dir];
    const nz = b.z + DZ[b.dir];
    if (!this.inGrid(nx, nz) || !this.cell(nx, nz)) {
      its.shift();
      this.fall(f, nx, nz, b.dir);
      return;
    }
    const t = this.cell(nx, nz)!;
    if (this.canAccept(t, b.dir)) {
      its.shift();
      this.acceptAt(t, f, b.dir);
    }
  }

  // ------------------------------------------------------------- instantané
  /** Instantané complet et sérialisable d'une nuit en cours. */
  serialize(): SimSnapshot {
    return {
      version: 1,
      night: this.night,
      difficulty: this.difficulty,
      rng: this.rng.getState(),
      tick: this.tick,
      time: this.time,
      timeLeft: this.timeLeft,
      gold: this.gold,
      gifts: this.gifts,
      delivered: this.delivered,
      failed: this.failed,
      wrong: this.wrong,
      opsCount: this.opsCount,
      combo: this.combo,
      bestCombo: this.bestCombo,
      frenzyT: this.frenzyT,
      chillT: this.chillT,
      nextChillIn: this.nextChillIn,
      nextOrderIn: this.nextOrderIn,
      nextId: this.nextId,
      nextItemId: this.nextItemId,
      nextOrderId: this.nextOrderId,
      orders: this.orders.map((o) => ({ id: o.id, spec: { ...o.spec }, time: o.time, duration: o.duration, reward: o.reward })),
      buildings: [...this.buildings.values()].map((b) => ({
        id: b.id,
        kind: b.kind,
        variant: b.variant,
        x: b.x,
        z: b.z,
        dir: b.dir,
        item: b.item ? itemSnapshot(b.item) : null,
        items: b.items.map(itemSnapshot),
        p: b.p,
        phase: b.phase,
        timer: b.timer,
        duration: b.duration,
        transformed: b.transformed,
        bypass: b.bypass,
        ops: b.ops,
        broken: b.broken,
        repairClicks: b.repairClicks,
        flash: b.flash,
        sort: { ...b.sort },
        rr: b.rr,
        outRel: b.outRel,
        blockedT: b.blockedT,
      })),
      projectiles: this.projectiles.map((pr) => ({
        item: itemSnapshot(pr.item),
        t: pr.t,
        dur: pr.dur,
        x0: pr.x0,
        y0: pr.y0,
        z0: pr.z0,
        cx: pr.cx,
        cy: pr.cy,
        cz: pr.cz,
        x1: pr.x1,
        y1: pr.y1,
        z1: pr.z1,
        sleigh: pr.sleigh,
      })),
    };
  }

  /** Reconstruit une simulation depuis un instantané validé, ou null si illisible. */
  static restore(raw: unknown): Simulation | null {
    if (!isSimSnapshot(raw)) return null;
    try {
      const snap = raw;
      const sim = new Simulation(1, { night: snap.night, difficulty: snap.difficulty, empty: true });
      sim.rng.setState(Math.floor(snap.rng) >>> 0);
      sim.tick = Math.max(0, Math.floor(snap.tick));
      sim.time = Math.max(0, snap.time);
      sim.timeLeft = clamp(snap.timeLeft, 0, sim.nightLength);
      sim.gold = Math.max(0, snap.gold);
      sim.gifts = Math.max(0, Math.floor(snap.gifts));
      sim.delivered = Math.max(0, Math.floor(snap.delivered));
      sim.failed = Math.max(0, Math.floor(snap.failed));
      sim.wrong = Math.max(0, Math.floor(snap.wrong));
      sim.opsCount = Math.max(0, Math.floor(snap.opsCount));
      sim.combo = Math.max(0, Math.floor(snap.combo));
      sim.bestCombo = Math.max(0, Math.floor(snap.bestCombo));
      sim.frenzyT = Math.max(0, snap.frenzyT);
      sim.chillT = Math.max(0, snap.chillT);
      sim.nextChillIn = Math.max(0, snap.nextChillIn);
      sim.nextOrderIn = Math.max(0, snap.nextOrderIn);
      sim.status = snap.timeLeft <= 0 && sim.gifts < sim.giftTarget ? 'lost' : sim.gifts >= sim.giftTarget ? 'takeoff' : 'playing';
      sim.grid = new Array(GRID_W * GRID_H).fill(null);
      sim.buildings.clear();
      sim.items.clear();
      sim.orders = [];
      sim.projectiles = [];
      sim.events = [];

      const makeItem = (si: ItemSnapshot): Item => ({
        id: Math.floor(si.id),
        type: si.type,
        material: si.material,
        color: si.color,
        wrapped: si.wrapped,
        ribbon: si.ribbon,
        p: clamp(si.p, 0, 1),
        entry: si.entry,
        holder: Math.floor(si.holder),
        x: si.x,
        y: si.y,
        z: si.z,
        px: si.x,
        py: si.y,
        pz: si.z,
        fresh: false,
      });

      let maxBuildingId = 0;
      let maxItemId = 0;
      for (const sb of snap.buildings) {
        const sortSrc = sb.sort;
        const sort: SorterConfig = {
          mode: SORT_MODES.has(sortSrc.mode) ? sortSrc.mode : 'alt2',
          filter: FILTER_KEYS.has(sortSrc.filter) ? sortSrc.filter : 'red',
          match: OUT_RELS.has(sortSrc.match) ? sortSrc.match : 'left',
          other: OUT_RELS.has(sortSrc.other) ? sortSrc.other : 'front',
        };
        const b: Building = {
          id: Math.floor(sb.id),
          kind: sb.kind,
          variant: sb.variant,
          x: sb.x,
          z: sb.z,
          dir: sb.dir,
          items: [],
          curve: 0,
          sheltered: false,
          item: null,
          p: clamp(sb.p, 0, 1),
          phase: sb.phase,
          timer: Math.max(0, sb.timer),
          duration: Math.max(0.001, sb.duration),
          transformed: !!sb.transformed,
          bypass: !!sb.bypass,
          ops: Math.max(0, Math.floor(sb.ops)),
          broken: !!sb.broken,
          repairClicks: Math.max(0, Math.floor(sb.repairClicks)),
          flash: Math.max(0, sb.flash),
          sort,
          rr: Math.max(0, Math.floor(sb.rr)),
          outRel: sb.outRel,
          blockedT: Math.max(0, sb.blockedT),
        };
        maxBuildingId = Math.max(maxBuildingId, b.id);
        for (const si of sb.items) {
          const it = makeItem(si);
          it.holder = b.id;
          b.items.push(it);
          sim.items.set(it.id, it);
          maxItemId = Math.max(maxItemId, it.id);
        }
        if (sb.item) {
          const it = makeItem(sb.item);
          it.holder = b.id;
          b.item = it;
          sim.items.set(it.id, it);
          maxItemId = Math.max(maxItemId, it.id);
        }
        if (sim.grid[b.z * GRID_W + b.x]) return null;
        sim.grid[b.z * GRID_W + b.x] = b;
        sim.buildings.set(b.id, b);
      }

      for (const sp of snap.projectiles) {
        const it = makeItem(sp.item);
        it.holder = 0;
        sim.items.set(it.id, it);
        maxItemId = Math.max(maxItemId, it.id);
        sim.projectiles.push({
          item: it,
          t: Math.max(0, sp.t),
          dur: Math.max(0.05, sp.dur),
          x0: sp.x0,
          y0: sp.y0,
          z0: sp.z0,
          cx: sp.cx,
          cy: sp.cy,
          cz: sp.cz,
          x1: sp.x1,
          y1: sp.y1,
          z1: sp.z1,
          sleigh: sp.sleigh,
        });
      }

      let maxOrderId = 0;
      for (const so of snap.orders) {
        const order: Order = {
          id: Math.floor(so.id),
          spec: { type: so.spec.type as FinalToy, color: so.spec.color as Col, wrapped: !!so.spec.wrapped },
          time: Math.max(0, so.time),
          duration: Math.max(0.001, so.duration),
          reward: Math.max(0, Math.floor(so.reward)),
        };
        maxOrderId = Math.max(maxOrderId, order.id);
        sim.orders.push(order);
      }

      sim.nextId = Math.max(Math.floor(snap.nextId), maxBuildingId + 1);
      sim.nextItemId = Math.max(Math.floor(snap.nextItemId), maxItemId + 1);
      sim.nextOrderId = Math.max(Math.floor(snap.nextOrderId), maxOrderId + 1);
      sim.recompute();
      for (const it of sim.items.values()) {
        if (it.holder > 0) {
          sim.locate(it);
          it.px = it.x;
          it.py = it.y;
          it.pz = it.z;
        }
      }
      for (const b of sim.buildings.values()) sim.events.push({ t: 'built', b });
      for (const it of sim.items.values()) sim.events.push({ t: 'itemNew', item: it });
      return sim;
    } catch {
      return null;
    }
  }

  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
