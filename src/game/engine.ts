// ---------------------------------------------------------------------------
// L'ATELIER DES LUTINS : Moteur : rendu Three.js, caméra iso, entrées, boucle à pas fixe
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AssetFactory } from './assets';
import { AudioEngine } from './audio';
import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  DOCK_X,
  DX,
  DZ,
  GRID_H,
  GRID_W,
  KIND_LABEL,
  MAT_VARIANTS,
  NIGHTS,
  PAINT_VARIANTS,
  TICK_DT,
  TUNE,
  clamp,
  fmtClock,
  getNight,
  lerp,
  rotCW,
  type Difficulty,
  type Dir,
  type Kind,
  type Mat,
  type PaintColor,
} from './constants';
import { createEnvironment, type Environment } from './environment';
import { Particles, Popups } from './fx';
import { QUALITY_ORDER, resolveQuality } from './quality';
import type { Quality, QualityPreset } from './quality';
import { Simulation, type Building, type GameStatus, type Item, type OrderSpec, type SimEvent, type SorterConfig } from './sim';
import {
  bestKey,
  readSave,
  recordNightResult,
  setDifficulty,
  setMuted,
  starsFor,
  withInProgress,
  writeSave,
  type SaveData,
} from './storage';
import { BuildingView, ConveyorView, createView, type ViewCtx } from './views';

export type ToolId = 'none' | Kind | 'demolish';
export const TOOL_ORDER: ToolId[] = ['conveyor', 'spawner', 'workbench', 'painter', 'wrapper', 'sorter', 'catapult', 'demolish'];

export interface UIOrder {
  id: number;
  spec: OrderSpec;
  time: number;
  duration: number;
  reward: number;
}
export interface UISelected {
  id: number;
  kind: Kind;
  broken: boolean;
  repairClicks: number;
  sort: SorterConfig;
  jammed: boolean;
}
export interface UIState {
  phase: 'intro' | 'playing' | 'won' | 'lost';
  status: GameStatus;
  gold: number;
  gifts: number;
  target: number;
  timeLeft: number;
  speed: number;
  paused: boolean;
  muted: boolean;
  music: number;
  sfx: number;
  quality: Quality;
  orders: UIOrder[];
  tool: ToolId;
  spawnerVariant: Mat;
  painterVariant: PaintColor;
  rotation: Dir;
  combo: number;
  frenzy: number;
  chill: number;
  selected: UISelected | null;
  banner: { id: number; text: string; kind: 'info' | 'good' | 'bad' | 'warn' } | null;
  hint: string | null;
  stats: { delivered: number; failed: number; wrong: number; bestCombo: number; ops: number; buildings: number };
  // Campagne, difficulté et sauvegarde
  night: number;
  nightName: string;
  nightSubtitle: string;
  nightTarget: number;
  nightLength: number;
  difficulty: Difficulty;
  difficultyName: string;
  difficultyDesc: string;
  unlocked: number;
  completed: number[];
  menuNight: number;
  resumeNight: number | null;
  bestStars: number[];
  hasNextNight: boolean;
  campaignComplete: boolean;
  nightResult: { won: boolean; stars: number } | null;
}

interface ItemView {
  root: THREE.Group;
  model: THREE.Group;
  item: Item;
  popAge: number;
  ry: number;
  spin: number;
}
interface Faller {
  root: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
  bounces: number;
  spinX: number;
  spinZ: number;
}

const easeOutBack = (t: number) => {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const groundAt = (x: number, z: number) => {
  if (x >= 0 && x < GRID_W && z >= 0 && z < GRID_H) return 0;
  if (x >= DOCK_X && x < DOCK_X + 1.7 && z > -0.2 && z < GRID_H + 0.2) return 0.05;
  return -0.02;
};
const angleLerp = (a: number, b: number, t: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

const HALF_H = 9.5;
const MIN_HALF_W = 17;
const CAM_DIST = 80;
const ISO_X = Math.atan(1 / Math.SQRT2); // 35.264°

export class Game {
  // --- Three
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private A: AssetFactory;
  private env: Environment;
  private fx: Particles;
  private popups: Popups;
  readonly audio = new AudioEngine();

  // --- Simulation / vues
  private sim!: Simulation;
  private bviews = new Map<number, BuildingView>();
  private iviews = new Map<number, ItemView>();
  private fallers: Faller[] = [];
  private itemsRoot = new THREE.Group();

  // --- Boucle
  private raf = 0;
  private last = 0;
  private acc = 0;
  private realTime = 0;
  private gameTime = 0;
  private emitClock = 0;
  private started = false;
  private paused = false;
  private speedMul = 1;
  private disposed = false;
  private reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // --- Caméra
  private camTarget = new THREE.Vector3(9.8, 0, 6.4);
  private zoomTarget = 1;
  private keys = new Set<string>();
  private panning = false;
  private panLast = { x: 0, y: 0 };

  // --- Interaction
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private hit = new THREE.Vector3();
  private hover: { x: number; z: number } | null = null;
  private leftDown = false;
  private lastDrag: { x: number; z: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private touchStart: { id: number; x: number; y: number; cell: { x: number; z: number } | null } | null = null;
  private touchMoved = false;
  private pinchActive = false;
  private pinch: { dist: number; cx: number; cy: number; zoom: number; targetX: number; targetZ: number } | null = null;
  private tool: ToolId = 'none';
  private spawnerVariant: Mat = 'wood';
  private painterVariant: PaintColor = 'red';
  private rotation: Dir = 1;
  private selectedId = 0;
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private ghostValid = true;
  private ghostRoot = new THREE.Group();
  private arrow: THREE.Mesh;
  private hoverQuad: THREE.Mesh;
  private hoverMat: THREE.MeshBasicMaterial;

  // --- UI
  private listeners = new Set<(s: UIState) => void>();
  private banner: { id: number; text: string; kind: 'info' | 'good' | 'bad' | 'warn'; until: number } | null = null;
  private bannerId = 0;
  private ctx: ViewCtx;
  private w = 1;
  private h = 1;
  private ro: ResizeObserver;

  // --- Campagne et sauvegarde
  private save: SaveData;
  private menuNight = 1;
  private resultState: { won: boolean; stars: number } | null = null;
  private resultRecorded = true;
  private saveClock = 0;
  quality: QualityPreset = resolveQuality('auto');
  private uiModalOpen = false;

  constructor(private container: HTMLElement, popupLayer: HTMLElement) {
    container.dataset.reducedMotion = this.reducedMotion ? 'true' : 'false';
    this.save = readSave();
    this.menuNight = Math.min(NIGHTS.length, Math.max(1, this.save.inProgress?.night ?? this.save.unlocked));
    this.audio.setVolumes(this.save.music, this.save.sfx, this.save.muted);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = true;
    // PCFSoftShadowMap a été fusionné dans PCFShadowMap (filtrage doux) depuis Three r18x
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // environnement procédural (reflets métalliques) : aucun fichier externe
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    pmrem.dispose();

    this.A = new AssetFactory();
    this.fx = new Particles(this.scene);
    this.popups = new Popups(popupLayer);
    this.env = createEnvironment(this.scene, this.A, dpr);
    this.scene.add(this.itemsRoot);

    // caméra isométrique vraie : rotation Y = 45°, rotation X = -35.264°
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = Math.PI / 4;
    this.camera.rotation.x = -ISO_X;

    // aperçu de construction + surbrillance de case
    this.scene.add(this.ghostRoot);
    this.arrow = new THREE.Mesh(this.A.geo.coneLow, this.A.m.goldGlow);
    this.arrow.scale.set(0.16, 0.34, 0.16);
    this.arrow.rotation.x = -Math.PI / 2;
    this.arrow.position.set(0, 0.06, -0.58);
    this.ghostRoot.add(this.arrow);
    this.hoverMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false });
    this.hoverQuad = new THREE.Mesh(this.A.geo.plane, this.hoverMat);
    this.hoverQuad.position.y = 0.025;
    this.hoverQuad.scale.set(0.98, 1, 0.98);
    this.hoverQuad.visible = false;
    this.hoverQuad.renderOrder = 2;
    this.scene.add(this.hoverQuad);
    this.ghostRoot.visible = false;

    this.ctx = { dt: 0, time: 0, alpha: 0, chill: false, frenzy: false, fx: this.fx, audio: this.audio };

    this.loadSim(this.createSim(this.menuNight), false);

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('contextmenu', this.onContext);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('pagehide', this.onPageHide);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.ro = new ResizeObserver(() => this.onResize());
    this.ro.observe(container);
    this.onResize();
    this.applyQuality(this.save.quality);

    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ======================================================== cycle de vie
  private createSim(night: number): Simulation {
    return new Simulation((Math.random() * 1e9) | 0, {
      night: Math.min(NIGHTS.length, Math.max(1, Math.floor(night))),
      difficulty: this.save.difficulty,
    });
  }

  private clearViews() {
    for (const v of this.bviews.values()) {
      this.scene.remove(v.group);
      v.dispose();
    }
    this.bviews.clear();
    for (const iv of this.iviews.values()) this.itemsRoot.remove(iv.root);
    this.iviews.clear();
    for (const f of this.fallers) this.itemsRoot.remove(f.root);
    this.fallers = [];
    this.popups.clear();
    this.env.sleigh.reset();
    this.camTarget.set(9.8, 0, 6.4);
  }

  private loadSim(sim: Simulation, started: boolean) {
    this.clearViews();
    this.sim = sim;
    this.acc = 0;
    this.selectedId = 0;
    this.tool = 'none';
    this.rotation = 1;
    this.hover = null;
    this.leftDown = false;
    this.lastDrag = null;
    this.pointers.clear();
    this.touchStart = null;
    this.touchMoved = false;
    this.pinchActive = false;
    this.pinch = null;
    this.renderer.domElement.style.cursor = 'default';
    this.banner = null;
    this.resultState = null;
    this.resultRecorded = true;
    this.saveClock = 0;
    this.started = started;
    this.paused = false;
    this.processEvents();
    this.emit();
  }

  /** Démarre une nouvelle nuit de la campagne, en effaçant la nuit en cours. */
  startNight(night: number) {
    const id = Math.min(NIGHTS.length, Math.max(1, Math.floor(night)));
    if (id > this.save.unlocked) return;
    this.audio.unlock();
    this.save = writeSave(withInProgress(this.save, null));
    this.menuNight = id;
    this.loadSim(this.createSim(id), true);
    this.speedMul = 1;
    this.last = performance.now();
    this.resultRecorded = false;
    const cfg = getNight(id);
    this.pushBanner(`Nuit ${id} · ${cfg.name} : ${cfg.giftTarget} cadeaux avant l’aube !`, 'info', 4500);
    this.persistProgress();
    this.emit();
  }

  start() {
    this.startNight(this.menuNight);
  }

  /** Reprend la nuit sauvegardée (état exact : or, temps, constructions, commandes). */
  resumeNight() {
    const snapshot = this.save.inProgress;
    if (!snapshot) return;
    this.audio.unlock();
    const sim = Simulation.restore(snapshot);
    if (!sim) {
      this.save = writeSave(withInProgress(this.save, null));
      this.startNight(Math.min(snapshot.night, this.save.unlocked));
      return;
    }
    this.save = writeSave({ ...this.save, difficulty: sim.difficulty, inProgress: null });
    this.menuNight = sim.night;
    this.loadSim(sim, true);
    this.speedMul = 1;
    this.last = performance.now();
    this.resultRecorded = false;
    this.pushBanner(`Nuit ${sim.night} reprise : ${fmtClock(sim.timeLeft)} avant l’aube`, 'info', 3800);
    this.persistProgress();
    this.emit();
  }

  restart() {
    this.startNight(this.sim?.night ?? this.menuNight);
    this.pushBanner('Nouvelle nuit : bonne chance, chef !', 'info', 3500);
    this.emit();
  }

  nextNight() {
    const target = this.sim.night + 1;
    if (target <= NIGHTS.length && target <= this.save.unlocked) this.startNight(target);
  }

  returnToMenu() {
    if (this.started && this.sim.status === 'playing') this.persistProgress();
    this.menuNight = Math.min(NIGHTS.length, Math.max(1, this.save.inProgress?.night ?? this.save.unlocked));
    this.speedMul = 1;
    this.loadSim(this.createSim(this.menuNight), false);
  }

  selectNight(night: number) {
    const id = Math.min(NIGHTS.length, Math.max(1, Math.floor(night)));
    if (id > this.save.unlocked || this.started) return;
    this.menuNight = id;
    this.audio.click();
    this.emit();
  }

  selectDifficulty(difficulty: Difficulty) {
    if (!DIFFICULTY_ORDER.includes(difficulty)) return;
    this.audio.unlock();
    this.audio.click();
    this.save = writeSave(setDifficulty(this.save, difficulty));
    this.emit();
  }

  persistProgress() {
    if (!this.started || this.sim.status !== 'playing') return;
    this.save = writeSave(withInProgress(this.save, this.sim.serialize()));
  }

  private onPageHide = () => {
    this.persistProgress();
  };

  private onVisibility = () => {
    if (document.visibilityState === 'hidden') this.persistProgress();
  };

  private finishNight(won: boolean) {
    if (this.resultRecorded) return;
    this.resultRecorded = true;
    const sim = this.sim;
    const cfg = getNight(sim.night);
    const stars = won ? starsFor(sim.gifts, cfg.giftTarget, sim.timeLeft, sim.wrong) : 0;
    this.save = writeSave(
      recordNightResult(this.save, {
        night: sim.night,
        difficulty: sim.difficulty,
        won,
        gifts: sim.gifts,
        delivered: sim.delivered,
        wrong: sim.wrong,
        bestCombo: sim.bestCombo,
        timeLeft: sim.timeLeft,
        gold: Math.floor(sim.gold),
      }),
    );
    this.resultState = { won, stars };
    this.emit();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerUp);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    el.removeEventListener('wheel', this.onWheel);
    el.removeEventListener('contextmenu', this.onContext);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pagehide', this.onPageHide);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.ro.disconnect();
    this.audio.dispose();
    this.popups.clear();
    this.renderer.dispose();
    el.remove();
    this.listeners.clear();
  }

  // ============================================================== boucle
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const frameDt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.update(frameDt);
    this.renderer.render(this.scene, this.camera);
  };

  private update(frameDt: number) {
    this.realTime += frameDt;
    const sim = this.sim;
    const active = this.started && !this.paused && (sim.status === 'playing' || sim.status === 'takeoff');
    const gameDt = active ? frameDt * this.speedMul : 0;

    // pas fixe : la logique est indépendante du framerate et de la vitesse
    if (active) {
      this.acc += gameDt;
      let steps = 0;
      while (this.acc >= TICK_DT && steps < 12) {
        sim.step();
        this.acc -= TICK_DT;
        steps++;
      }
      if (steps >= 12) this.acc = 0;
    }
    const alpha = clamp(this.acc / TICK_DT, 0, 1);
    this.processEvents();

    const animDt = this.started ? gameDt : frameDt;
    this.gameTime += animDt;

    this.updateCamera(frameDt);

    // bâtiments
    const c = this.ctx;
    c.dt = animDt;
    c.time = this.gameTime;
    c.alpha = alpha;
    c.chill = sim.chillT > 0;
    c.frenzy = sim.frenzyT > 0;
    for (const [id, v] of this.bviews) {
      const b = sim.buildings.get(id);
      if (!b) continue;
      v.group.position.set(b.x + 0.5, 0, b.z + 0.5);
      v.group.rotation.y = -b.dir * (Math.PI / 2);
      const age = (this.realTime - v.bornAt) / 0.3;
      if (age < 1) {
        const s = Math.max(0.01, easeOutBack(Math.max(0, age)));
        v.group.scale.set(s, s, s);
      } else if (v.group.scale.x !== 1) v.group.scale.set(1, 1, 1);
      v.update(c, b);
    }
    this.A.scrollBelts(animDt);

    this.updateItems(animDt, alpha);
    this.updateFallers(animDt);
    this.fx.update(animDt);

    // décor
    this.env.sleigh.setFill(sim.gifts / sim.giftTarget);
    this.env.update(animDt, this.gameTime, this.fx, sim.chillT > 0 ? 1 : 0, this.reducedMotion);
    this.audio.update(animDt);

    // fin de décollage
    if (sim.status === 'takeoff' && this.env.sleigh.takeoffT > 7.2) {
      sim.status = 'won';
      this.finishNight(true);
      this.emit();
    }

    // sauvegarde automatique de la nuit en cours (toutes les 2 secondes réelles)
    if (this.started && sim.status === 'playing') {
      this.saveClock += frameDt;
      if (this.saveClock >= 2) {
        this.saveClock = 0;
        this.persistProgress();
      }
    }

    this.updateGhost();
    this.popups.update(frameDt, this.camera, this.w, this.h);

    this.emitClock += frameDt;
    if (this.emitClock > 0.1) {
      this.emitClock = 0;
      this.emit();
    }
  }

  // ============================================================== caméra
  private updateProjection() {
    const aspect = this.w / this.h;
    let hh = HALF_H;
    if (hh * aspect < MIN_HALF_W) hh = MIN_HALF_W / aspect;
    const hw = hh * aspect;
    this.camera.left = -hw;
    this.camera.right = hw;
    this.camera.top = hh;
    this.camera.bottom = -hh;
    this.camera.updateProjectionMatrix();
  }

  private halfH() {
    const aspect = this.w / this.h;
    return Math.max(HALF_H, MIN_HALF_W / aspect);
  }

  private updateCamera(dt: number) {
    // zoom fluide
    const k = 1 - Math.exp(-dt * 10);
    const z = lerp(this.camera.zoom, this.zoomTarget, k);
    if (Math.abs(z - this.camera.zoom) > 1e-4) {
      this.camera.zoom = z;
      this.camera.updateProjectionMatrix();
    }
    // panning clavier
    const sp = (15 / this.camera.zoom) * dt;
    let px = 0;
    let py = 0;
    if (this.keys.has('ArrowRight')) px += 1;
    if (this.keys.has('ArrowLeft')) px -= 1;
    if (this.keys.has('ArrowUp')) py += 1;
    if (this.keys.has('ArrowDown')) py -= 1;
    if (px || py) this.panBy(px * sp, py * sp);

    // suivi du traîneau pendant le décollage
    const sl = this.env.sleigh;
    if (sl.takeoffT > 0.5) {
      const kk = 1 - Math.exp(-dt * 1.6);
      this.camTarget.x = lerp(this.camTarget.x, sl.position.x - 3, kk);
      this.camTarget.z = lerp(this.camTarget.z, sl.position.z + 3, kk);
      this.camTarget.y = lerp(this.camTarget.y, sl.position.y * 0.7, kk);
    } else this.camTarget.y = lerp(this.camTarget.y, 0, 1 - Math.exp(-dt * 4));
    this.zoomTarget = sl.takeoffT > 0.5 ? Math.min(this.zoomTarget, 1) : this.zoomTarget;

    const d = CAM_DIST / Math.sqrt(3);
    this.camera.position.set(this.camTarget.x + d, this.camTarget.y + d, this.camTarget.z + d);
    this.camera.updateMatrixWorld();
  }

  /** Déplace la cible dans le plan sol selon les axes écran (droite / haut) */
  private panBy(right: number, up: number) {
    const s = Math.SQRT1_2;
    this.camTarget.x += s * right - s * up;
    this.camTarget.z += -s * right - s * up;
    this.camTarget.x = clamp(this.camTarget.x, -3, 26);
    this.camTarget.z = clamp(this.camTarget.z, -5, 17);
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.renderer.setSize(this.w, this.h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.updateProjection();
  };

  /** Coordonnées écran (px) du centre d'une case : utile aux tutoriels et aux tests */
  projectCell(x: number, z: number, y = 0): { x: number; y: number } {
    const v = new THREE.Vector3(x + 0.5, y, z + 0.5).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
  }

  /** Accès de debug (uniquement avec ?debug dans l'URL) */
  get debug() {
    return { sim: this.sim, camera: this.camera, game: this, renderer: this.renderer };
  }

  // ============================================================ raycast
  /** Projette la souris sur le plan mathématique y=0 → coordonnées entières de grille */
  private pickCell(clientX: number, clientY: number): { x: number; z: number } | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(this.ndc, this.camera);
    if (!this.ray.ray.intersectPlane(this.plane, this.hit)) return null;
    return { x: Math.floor(this.hit.x), z: Math.floor(this.hit.z) };
  }

  // =========================================================== entrées
  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (e.pointerType === 'touch') {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
      if (this.pointers.size === 2) {
        this.touchStart = null;
        this.leftDown = false;
        this.lastDrag = null;
        this.pinchActive = true;
        const pts = [...this.pointers.values()];
        this.pinch = {
          dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
          cx: (pts[0].x + pts[1].x) / 2,
          cy: (pts[0].y + pts[1].y) / 2,
          zoom: this.zoomTarget,
          targetX: this.camTarget.x,
          targetZ: this.camTarget.z,
        };
        return;
      }
      if (e.button !== 0 || !this.started || this.sim.status === 'won' || this.sim.status === 'lost') return;
      const c = this.pickCell(e.clientX, e.clientY);
      this.touchStart = { id: e.pointerId, x: e.clientX, y: e.clientY, cell: c };
      this.touchMoved = false;
      this.hover = c;
      this.emit();
      return;
    }
    if (e.button === 1) {
      e.preventDefault();
      this.panning = true;
      this.panLast = { x: e.clientX, y: e.clientY };
      this.renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0 || !this.started || this.sim.status === 'won' || this.sim.status === 'lost') return;
    const c = this.pickCell(e.clientX, e.clientY);
    this.hover = c;
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.leftDown = true;
    if (!c) return;
    this.clickCell(c.x, c.z);
    this.persistProgress();
    this.lastDrag = this.sim.inGrid(c.x, c.z) ? c : null;
    this.emit();
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      const prev = this.pointers.get(e.pointerId);
      if (prev) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinchActive && this.pinch && this.pointers.size >= 2) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        const cx = (pts[0].x + pts[1].x) / 2;
        const cy = (pts[0].y + pts[1].y) / 2;
        this.zoomTarget = clamp(this.pinch.zoom * (dist / this.pinch.dist), 0.6, 3);
        const hh = this.halfH();
        const upp = (2 * hh) / this.zoomTarget / this.h;
        this.camTarget.x = this.pinch.targetX;
        this.camTarget.z = this.pinch.targetZ;
        this.panBy(-(cx - this.pinch.cx) * upp, ((cy - this.pinch.cy) * upp) / Math.sin(ISO_X));
        return;
      }
      if (this.touchStart && this.touchStart.id === e.pointerId) {
        const dx = e.clientX - this.touchStart.x;
        const dy = e.clientY - this.touchStart.y;
        if (!this.touchMoved && Math.hypot(dx, dy) > 8) {
          this.touchMoved = true;
          if (this.tool === 'conveyor' || this.tool === 'demolish') {
            this.leftDown = true;
            const cell = this.touchStart.cell;
            this.lastDrag = cell && this.sim.inGrid(cell.x, cell.z) ? cell : null;
            if (cell && this.tool === 'demolish' && this.sim.inGrid(cell.x, cell.z)) this.demolishAt(cell.x, cell.z);
          }
        }
        if (this.touchMoved) {
          if (this.leftDown && (this.tool === 'conveyor' || this.tool === 'demolish')) {
            const c = this.pickCell(e.clientX, e.clientY);
            this.hover = c;
            if (c) {
              if (this.tool === 'conveyor') this.dragConveyor(c);
              else if (!this.lastDrag || this.lastDrag.x !== c.x || this.lastDrag.z !== c.z) {
                if (this.sim.inGrid(c.x, c.z)) this.demolishAt(c.x, c.z);
                this.lastDrag = c;
              }
            }
          } else if (prev) {
            const hh = this.halfH();
            const upp = (2 * hh) / this.camera.zoom / this.h;
            this.panBy(-(e.clientX - prev.x) * upp, ((e.clientY - prev.y) * upp) / Math.sin(ISO_X));
          }
          this.emit();
        }
        return;
      }
      return;
    }
    if (this.panning) {
      const dx = e.clientX - this.panLast.x;
      const dy = e.clientY - this.panLast.y;
      this.panLast = { x: e.clientX, y: e.clientY };
      const hh = this.halfH();
      const upp = (2 * hh) / this.camera.zoom / this.h; // unités monde / pixel (écran)
      this.panBy(-dx * upp, (dy * upp) / Math.sin(ISO_X));
      return;
    }
    const c = this.pickCell(e.clientX, e.clientY);
    this.hover = c;
    if (!this.leftDown || !c || !this.started) return;
    if (this.tool === 'conveyor') this.dragConveyor(c);
    else if (this.tool === 'demolish') {
      if (!this.lastDrag || this.lastDrag.x !== c.x || this.lastDrag.z !== c.z) {
        if (this.sim.inGrid(c.x, c.z)) this.demolishAt(c.x, c.z);
        this.lastDrag = c;
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      this.pointers.delete(e.pointerId);
      if (this.pinchActive) {
        if (this.pointers.size < 2) {
          this.pinchActive = false;
          this.pinch = null;
        }
        try {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        } catch {
          /* noop */
        }
        return;
      }
      if (this.touchStart && this.touchStart.id === e.pointerId) {
        const start = this.touchStart;
        this.touchStart = null;
        if (
          e.type !== 'pointercancel' &&
          !this.touchMoved &&
          start.cell &&
          this.started &&
          this.sim.status !== 'won' &&
          this.sim.status !== 'lost'
        ) {
          this.clickCell(start.cell.x, start.cell.z);
          this.persistProgress();
          this.emit();
        }
        this.leftDown = false;
        this.lastDrag = null;
      }
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
      return;
    }
    if (e.button === 1) this.panning = false;
    if (e.button === 0) {
      this.leftDown = false;
      this.lastDrag = null;
    }
    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  };

  private onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' && !this.leftDown) this.hover = null;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomTarget = clamp(this.zoomTarget * Math.exp(-e.deltaY * 0.0015), 0.6, 3);
  };

  private onContext = (e: Event) => {
    e.preventDefault();
    if (this.started) this.rotate();
  };

  private onBlur = () => {
    this.keys.clear();
    this.leftDown = false;
    this.panning = false;
    this.pointers.clear();
    this.touchStart = null;
    this.pinchActive = false;
    this.pinch = null;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.uiModalOpen) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    this.audio.unlock();
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      this.keys.add(e.key);
      return;
    }
    if (!this.started) return;
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '8') this.selectTool(TOOL_ORDER[Number(k) - 1], true);
    else if (k === 'r') this.rotate();
    else if (k === 'x' || e.key === 'Delete' || e.key === 'Backspace') this.selectTool('demolish');
    else if (k === ' ') {
      e.preventDefault();
      this.togglePause();
    } else if (k === 'escape') {
      this.tool = 'none';
      this.selectedId = 0;
      this.emit();
    } else if (k === 'm') this.toggleMute();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key);
  };

  // ======================================================= actions jeu
  selectTool(t: ToolId, cycle = false) {
    this.audio.click();
    if (this.tool === t && t !== 'none') {
      if (cycle && t === 'spawner') this.spawnerVariant = MAT_VARIANTS[(MAT_VARIANTS.indexOf(this.spawnerVariant) + 1) % 3];
      else if (cycle && t === 'painter') this.painterVariant = PAINT_VARIANTS[(PAINT_VARIANTS.indexOf(this.painterVariant) + 1) % 3];
      else this.tool = 'none';
    } else {
      this.tool = t;
      if (t === 'catapult') this.rotation = 1;
    }
    this.selectedId = 0;
    this.renderer.domElement.style.cursor = this.tool === 'none' ? 'default' : 'crosshair';
    this.emit();
  }

  setVariant(kind: 'spawner' | 'painter', v: string) {
    if (kind === 'spawner') this.spawnerVariant = v as Mat;
    else this.painterVariant = v as PaintColor;
    this.audio.click();
    this.emit();
  }

  rotate() {
    if (this.tool !== 'none' && this.tool !== 'demolish') {
      this.rotation = rotCW(this.rotation);
      this.audio.rotate();
    } else if (this.hover && this.sim.inGrid(this.hover.x, this.hover.z)) {
      if (this.sim.rotateAt(this.hover.x, this.hover.z)) this.audio.rotate();
    }
    this.persistProgress();
    this.emit();
  }

  togglePause() {
    if (!this.started) return;
    this.paused = !this.paused;
    this.audio.click();
    this.emit();
  }

  setSpeed(n: number) {
    this.audio.click();
    if (n === 0) {
      this.paused = true;
    } else {
      this.paused = false;
      this.speedMul = n;
    }
    this.emit();
  }

  toggleMute() {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.save = writeSave(setMuted(this.save, muted));
    this.emit();
  }

  setUiModal(open: boolean) {
    this.uiModalOpen = open;
    if (open) this.keys.clear();
  }

  setMusicVolume(value: number) {
    const music = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : this.save.music;
    this.save = writeSave({ ...this.save, music });
    this.audio.setVolumes(this.save.music, this.save.sfx, this.save.muted);
    this.emit();
  }

  setSfxVolume(value: number) {
    const sfx = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : this.save.sfx;
    this.save = writeSave({ ...this.save, sfx });
    this.audio.setVolumes(this.save.music, this.save.sfx, this.save.muted);
    this.emit();
  }

  setQuality(quality: Quality) {
    if (!QUALITY_ORDER.includes(quality)) return;
    this.save = writeSave({ ...this.save, quality });
    this.applyQuality(quality);
    this.audio.click();
    this.emit();
  }

  private applyQuality(choice: Quality) {
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const preset = resolveQuality(choice, {
      hardwareConcurrency: nav.hardwareConcurrency,
      deviceMemory: nav.deviceMemory,
      saveData: nav.connection?.saveData,
    });
    this.quality = preset;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.needsUpdate = true;
    if (this.w) this.onResize();
  }

  closePanel() {
    this.selectedId = 0;
    this.emit();
  }

  setSorter(patch: Partial<SorterConfig>) {
    if (!this.selectedId) return;
    this.sim.setSorter(this.selectedId, patch);
    this.audio.click();
    this.persistProgress();
    this.emit();
  }

  repairSelected() {
    const b = this.sim.buildings.get(this.selectedId);
    if (b) this.repairHit(b);
  }

  private repairHit(b: Building) {
    if (this.sim.repairClick(b.id)) this.selectedId = b.id;
    this.processEvents();
    this.persistProgress();
    this.emit();
  }

  private popupAt(x: number, z: number, text: string, kind: 'good' | 'bad' | 'info' | 'gold', y = 1.0) {
    this.popups.add(x + 0.5, y, z + 0.5, text, kind);
  }

  private clickCell(x: number, z: number) {
    const sim = this.sim;
    const b = sim.cell(x, z);
    const tool = this.tool;
    if (!sim.inGrid(x, z)) return;
    if (tool === 'demolish') {
      this.demolishAt(x, z);
      return;
    }
    if (b && b.broken) {
      this.repairHit(b);
      return;
    }
    if (tool === 'none') {
      this.selectedId = b && b.kind === 'sorter' ? b.id : 0;
      if (b) this.audio.click();
      return;
    }
    if (b && b.kind !== 'conveyor') {
      if (b.kind === 'sorter') {
        this.selectedId = b.id;
        this.audio.click();
      } else {
        this.audio.error();
        this.popupAt(x, z, 'Case occupée', 'bad');
      }
      return;
    }
    if (tool === 'conveyor') {
      this.placeConveyor(x, z, this.rotation, true);
      return;
    }
    const variant = tool === 'spawner' ? this.spawnerVariant : tool === 'painter' ? this.painterVariant : '';
    const dir = tool === 'catapult' ? this.rotation : this.rotation;
    const res = sim.place(tool, variant, x, z, dir);
    if (!res.ok) {
      this.audio.error();
      this.popupAt(x, z, res.reason ?? 'Impossible', 'bad');
    } else {
      this.audio.placeMachine();
      this.fx.dust(x + 0.5, 0.1, z + 0.5, 8);
      if (tool === 'sorter') this.selectedId = sim.cell(x, z)?.id ?? 0;
    }
  }

  private placeConveyor(x: number, z: number, d: Dir, announce: boolean): boolean {
    const sim = this.sim;
    if (!sim.inGrid(x, z)) return false;
    const b = sim.cell(x, z);
    if (b && b.kind !== 'conveyor') return false;
    const res = sim.place('conveyor', '', x, z, d);
    if (res.ok) {
      if (!res.rotated) {
        this.audio.place();
        this.fx.puff(x + 0.5, 0.12, z + 0.5, 0xd9c7a0);
      }
      return true;
    }
    if (res.reason === "Pas assez d'or") {
      this.audio.error();
      if (announce || Math.random() < 0.2) this.popupAt(x, z, res.reason, 'bad');
    }
    return false;
  }

  /** Clic-glisser : trace une ligne de tapis qui suit la souris et s'oriente selon le geste */
  private dragConveyor(c: { x: number; z: number }) {
    if (!this.sim.inGrid(c.x, c.z)) return;
    if (!this.lastDrag) {
      this.lastDrag = c;
      return;
    }
    let cur: { x: number; z: number } = this.lastDrag;
    let guard = 0;
    while ((cur.x !== c.x || cur.z !== c.z) && guard++ < 40) {
      const dx = c.x - cur.x;
      const dz = c.z - cur.z;
      const d: Dir = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0;
      const nx: number = cur.x + DX[d];
      const nz: number = cur.z + DZ[d];
      if (!this.sim.inGrid(nx, nz)) break;
      this.placeConveyor(cur.x, cur.z, d, false);
      this.placeConveyor(nx, nz, d, false);
      this.rotation = d;
      cur = { x: nx, z: nz };
    }
    this.lastDrag = cur;
  }

  private demolishAt(x: number, z: number) {
    if (this.sim.demolish(x, z)) {
      this.audio.demolish();
      this.fx.dust(x + 0.5, 0.2, z + 0.5, 10);
    }
  }

  // ======================================================= aperçu
  private updateGhost() {
    const hv = this.hover;
    const sim = this.sim;
    const tool = this.tool;
    const show = !!hv && this.started && sim.inGrid(hv.x, hv.z);
    this.hoverQuad.visible = show;
    this.ghostRoot.visible = false;
    if (!show || !hv) return;
    this.hoverQuad.position.x = hv.x + 0.5;
    this.hoverQuad.position.z = hv.z + 0.5;
    const b = sim.cell(hv.x, hv.z);
    if (tool === 'none') {
      this.hoverMat.color.setHex(b ? (b.broken ? 0xff6a4a : 0xffffff) : 0xffffff);
      this.hoverMat.opacity = b ? 0.28 : 0.1;
      return;
    }
    if (tool === 'demolish') {
      this.hoverMat.color.setHex(0xff3b3b);
      this.hoverMat.opacity = b ? 0.55 : 0.15;
      return;
    }
    const variant = tool === 'spawner' ? this.spawnerVariant : tool === 'painter' ? this.painterVariant : '';
    const key = `${tool}|${variant}`;
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      if (this.ghost) {
        this.ghostRoot.remove(this.ghost);
        this.ghost = null;
      }
      const v = createView(this.A, tool, variant);
      this.ghost = v.group;
      this.A.ghostify(this.ghost, true);
      this.ghostValid = true;
      this.ghostRoot.add(this.ghost);
    }
    const reason = sim.canPlace(tool, hv.x, hv.z, this.rotation);
    const ok = reason === null || reason === 'Déjà posé';
    if (ok !== this.ghostValid && this.ghost) {
      this.ghostValid = ok;
      this.A.ghostify(this.ghost, ok);
    }
    this.hoverMat.color.setHex(ok ? 0x6dffa0 : 0xff5a5a);
    this.hoverMat.opacity = 0.35;
    this.ghostRoot.visible = true;
    this.ghostRoot.position.set(hv.x + 0.5, 0.03 + 0.03 * Math.sin(this.realTime * 5), hv.z + 0.5);
    this.ghostRoot.rotation.y = -this.rotation * (Math.PI / 2);
  }

  // ====================================================== objets / chute
  private makeItemView(item: Item): ItemView {
    const root = new THREE.Group();
    const model = this.A.createItem(item);
    root.add(model);
    root.position.set(item.x, item.y, item.z);
    root.scale.setScalar(0.01);
    this.itemsRoot.add(root);
    return { root, model, item, popAge: 0, ry: 0, spin: 0 };
  }

  private _sc = new THREE.Vector3();
  private updateItems(dt: number, alpha: number) {
    const sim = this.sim;
    for (const iv of this.iviews.values()) {
      const it = iv.item;
      iv.root.position.set(lerp(it.px, it.x, alpha), lerp(it.py, it.y, alpha), lerp(it.pz, it.z, alpha));
      iv.popAge += dt;
      const pop = easeOutBack(clamp(iv.popAge / 0.22, 0, 1));
      this._sc.set(1, 1, 1);
      if (it.holder > 0) {
        const b = sim.buildings.get(it.holder);
        if (b) {
          iv.ry = angleLerp(iv.ry, -b.dir * (Math.PI / 2), Math.min(1, dt * 12 + (iv.popAge < 0.05 ? 1 : 0)));
          const v = this.bviews.get(b.id);
          if (v) v.itemScale(b, this._sc);
        }
        iv.model.rotation.set(0, 0, 0);
        iv.spin = 0;
      } else {
        // en vol : le cadeau tournoie
        iv.spin += dt;
        iv.model.rotation.set(iv.spin * 9, 0, iv.spin * 5);
        iv.model.position.y = 0.12;
      }
      iv.root.rotation.y = iv.ry;
      iv.root.scale.set(this._sc.x * pop, this._sc.y * pop, this._sc.z * pop);
      if (it.holder > 0) iv.model.position.y = 0;
    }
  }

  private startFall(iv: ItemView, vx: number, vz: number) {
    const f: Faller = { root: iv.root, vx, vy: 0.9, vz, bounces: 0, spinX: (Math.random() - 0.5) * 6, spinZ: (Math.random() - 0.5) * 6 };
    iv.root.scale.setScalar(1);
    this.fallers.push(f);
  }

  private updateFallers(dt: number) {
    for (let i = this.fallers.length - 1; i >= 0; i--) {
      const f = this.fallers[i];
      const r = f.root;
      f.vy -= 17 * dt;
      r.position.x += f.vx * dt;
      r.position.y += f.vy * dt;
      r.position.z += f.vz * dt;
      r.rotation.x += f.spinX * dt;
      r.rotation.z += f.spinZ * dt;
      const g = groundAt(r.position.x, r.position.z);
      if (r.position.y <= g) {
        r.position.y = g;
        f.bounces++;
        if (f.bounces === 1) {
          f.vy = Math.abs(f.vy) * 0.38;
          f.vx *= 0.5;
          f.vz *= 0.5;
          this.audio.thud();
          this.fx.dust(r.position.x, g + 0.05, r.position.z, 7);
        } else {
          this.fx.dust(r.position.x, g + 0.1, r.position.z, 14);
          this.fx.snowPoof(r.position.x, g + 0.1, r.position.z, 4);
          this.itemsRoot.remove(r);
          this.fallers.splice(i, 1);
        }
      }
    }
  }

  // ===================================================== événements sim
  private pushBanner(text: string, kind: 'info' | 'good' | 'bad' | 'warn', ms = 3200) {
    // Sous ?debug, les bandeaux restent plus longtemps : la CI WebGL logicielle
    // peut rendre moins d'une image par seconde et rater un bandeau de 4 s.
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug')) {
      ms = Math.max(ms, 60000);
    }
    this.banner = { id: ++this.bannerId, text, kind, until: performance.now() + ms };
  }

  private processEvents() {
    const evs = this.sim.drainEvents();
    for (const e of evs) this.handle(e);
  }

  private cellPos(b: Building, y = 0.8): [number, number, number] {
    return [b.x + 0.5, y, b.z + 0.5];
  }

  private handle(e: SimEvent) {
    const sim = this.sim;
    switch (e.t) {
      case 'built': {
        const b = e.b;
        const v = createView(this.A, b.kind, b.variant, b.curve);
        v.bornAt = this.realTime;
        v.group.position.set(b.x + 0.5, 0, b.z + 0.5);
        v.group.rotation.y = -b.dir * (Math.PI / 2);
        v.group.scale.setScalar(0.01);
        this.scene.add(v.group);
        this.bviews.set(b.id, v);
        break;
      }
      case 'removed': {
        const v = this.bviews.get(e.b.id);
        if (v) {
          this.scene.remove(v.group);
          v.dispose();
          this.bviews.delete(e.b.id);
        }
        if (this.selectedId === e.b.id) this.selectedId = 0;
        break;
      }
      case 'conveyor': {
        const v = this.bviews.get(e.b.id);
        if (v instanceof ConveyorView) v.build(e.b.curve);
        break;
      }
      case 'itemNew': {
        this.iviews.set(e.item.id, this.makeItemView(e.item));
        break;
      }
      case 'itemChanged': {
        const iv = this.iviews.get(e.item.id);
        if (iv) {
          iv.root.remove(iv.model);
          iv.model = this.A.createItem(e.item);
          iv.root.add(iv.model);
          iv.popAge = 0.1;
          this.fx.puff(e.item.x, e.item.y + 0.15, e.item.z, 0xffffff);
          this.fx.sparks(e.item.x, e.item.y + 0.15, e.item.z, 5);
        }
        break;
      }
      case 'itemGone': {
        const iv = this.iviews.get(e.item.id);
        this.iviews.delete(e.item.id);
        if (!iv) break;
        const it = e.item;
        if (e.why === 'fell') {
          iv.root.position.set(it.x, it.y, it.z);
          this.startFall(iv, DX[e.dir] * 1.5, DZ[e.dir] * 1.5);
        } else if (e.why === 'miss') {
          iv.root.position.set(it.x, it.y, it.z);
          this.startFall(iv, 0.3, 0.3);
        } else {
          this.itemsRoot.remove(iv.root);
          if (e.why === 'scrap') {
            for (let i = 0; i < 3; i++) this.fx.smoke(it.x, it.y + 0.2, it.z);
          } else if (e.why === 'destroyed') this.fx.puff(it.x, it.y + 0.15, it.z, 0xdddddd);
        }
        break;
      }
      case 'spawn': {
        const [x, , z] = this.cellPos(e.b);
        this.audio.pop();
        this.fx.puff(x + DX[e.b.dir] * 0.4, 0.3, z + DZ[e.b.dir] * 0.4, 0xffffff);
        break;
      }
      case 'op':
        break;
      case 'broken': {
        const [x, , z] = this.cellPos(e.b);
        this.audio.alarm();
        this.popups.add(x, 1.4, z, 'Surchauffe !', 'bad');
        this.pushBanner(`${KIND_LABEL[e.b.kind]} en panne ! Cliquez 3 fois pour réparer`, 'warn', 4500);
        for (let i = 0; i < 4; i++) this.fx.smoke(x, 0.8, z);
        break;
      }
      case 'repairHit': {
        const [x, , z] = this.cellPos(e.b);
        this.audio.wrench();
        this.fx.sparks(x, 0.8, z, 8);
        this.popups.add(x, 1.3, z, `${e.n} / ${TUNE.repairClicks}`, 'info');
        break;
      }
      case 'repaired': {
        const [x, , z] = this.cellPos(e.b);
        this.audio.repaired();
        this.fx.sparks(x, 0.9, z, 22);
        this.popups.add(x, 1.5, z, 'Réparé !', 'good');
        if (this.selectedId === e.b.id && e.b.kind !== 'sorter') this.selectedId = 0;
        break;
      }
      case 'jam': {
        const [x, , z] = this.cellPos(e.b);
        this.audio.jam();
        this.popups.add(x, 1.5, z, 'Bourrage papier !', 'bad');
        this.pushBanner('Bourrage ! Envoyez des jouets PEINTS à l’emballeuse', 'warn', 4000);
        break;
      }
      case 'unjam': {
        const [x, , z] = this.cellPos(e.b);
        this.popups.add(x, 1.4, z, 'Débloquée', 'info');
        break;
      }
      case 'launch': {
        const [x, , z] = this.cellPos(e.b);
        this.audio.catapult();
        this.fx.dust(x + DX[e.b.dir] * 0.3, 0.2, z + DZ[e.b.dir] * 0.3, 6);
        break;
      }
      case 'delivered': {
        const ok = e.ok;
        this.popups.add(e.x, e.y, e.z, e.label, ok ? 'gold' : 'bad');
        this.env.sleigh.onGift();
        if (e.y > 1) {
          this.fx.burst(e.x, e.y, e.z, ok ? 22 : 10, ok ? 0xffd45a : 0xff5a5a, 2.8, 0.7, 0.07, { up: 1.3, g: 6 });
        }
        if (ok) this.audio.coin();
        else this.audio.wrong();
        break;
      }
      case 'orderNew':
        if (sim.tick > 0) this.audio.newOrder();
        break;
      case 'orderFail':
        this.audio.orderFail();
        this.pushBanner(`Commande expirée ! −${sim.expirePenalty} Or`, 'bad', 3500);
        break;
      case 'orderDone':
        break;
      case 'frenzy':
        if (e.on) {
          this.audio.frenzy();
          this.pushBanner('FRÉNÉSIE DE NOËL ! Lutins +25 % · Or +20 %', 'good', 5000);
        } else this.pushBanner('La frénésie retombe…', 'info', 2500);
        break;
      case 'chill':
        if (e.on) {
          this.audio.gust();
          this.pushBanner('Courant d’air glacial ! Les tapis exposés ralentissent', 'warn', 5000);
        }
        break;
      case 'takeoff':
        this.audio.takeoff();
        this.env.sleigh.startTakeoff();
        this.pushBanner('La hotte est pleine : le traîneau décolle !', 'good', 6000);
        break;
      case 'lost':
        this.audio.lose();
        this.finishNight(false);
        break;
      default:
        break;
    }
  }

  // ============================================================== UI
  subscribe(cb: (s: UIState) => void): () => void {
    this.listeners.add(cb);
    cb(this.snapshot());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit() {
    if (!this.listeners.size) return;
    const s = this.snapshot();
    for (const l of this.listeners) l(s);
  }

  private snapshot(): UIState {
    const sim = this.sim;
    let selected: UISelected | null = null;
    const sb = this.selectedId ? sim.buildings.get(this.selectedId) : undefined;
    if (sb && (sb.kind === 'sorter' || sb.broken)) {
      selected = { id: sb.id, kind: sb.kind, broken: sb.broken, repairClicks: sb.repairClicks, sort: { ...sb.sort }, jammed: sb.phase === 'jammed' };
    }
    let hasRed = false;
    let hasWrapper = false;
    for (const b of sim.buildings.values()) {
      if (b.kind === 'painter' && b.variant === 'red') hasRed = true;
      if (b.kind === 'wrapper') hasWrapper = true;
    }
    let hint: string | null = null;
    if (this.started && sim.status === 'playing' && sim.delivered === 0) {
      if (!hasRed) hint = 'Posez une Cabine de Peinture ROUGE (touche 4) sur un tapis après l’établi : la 1ʳᵉ commande veut un train rouge !';
      else if (!hasWrapper) hint = 'Parfait ! Ajoutez maintenant l’Emballeuse (touche 5) juste après la cabine.';
      else hint = 'La chaîne est prête : le premier cadeau va partir vers le traîneau…';
    }
    const now = performance.now();
    const phase: UIState['phase'] = !this.started ? 'intro' : sim.status === 'won' ? 'won' : sim.status === 'lost' ? 'lost' : 'playing';
    const activeNight = getNight(this.started ? sim.night : this.menuNight);
    const difficulty = this.started ? sim.difficulty : this.save.difficulty;
    const diffCfg = DIFFICULTIES[difficulty] ?? DIFFICULTIES.lutin;
    const bestStars = NIGHTS.map((n) => this.save.best[bestKey(difficulty, n.id)]?.stars ?? 0);
    return {
      phase,
      status: sim.status,
      gold: sim.gold,
      gifts: sim.gifts,
      target: this.started ? sim.giftTarget : activeNight.giftTarget,
      timeLeft: sim.timeLeft,
      speed: this.speedMul,
      paused: this.paused,
      muted: this.audio.muted,
      music: this.save.music,
      sfx: this.save.sfx,
      quality: this.save.quality,
      orders: sim.orders.map((o) => ({ id: o.id, spec: o.spec, time: o.time, duration: o.duration, reward: o.reward })),
      tool: this.tool,
      spawnerVariant: this.spawnerVariant,
      painterVariant: this.painterVariant,
      rotation: this.rotation,
      combo: sim.combo,
      frenzy: sim.frenzyT,
      chill: sim.chillT,
      selected,
      banner: this.banner && now < this.banner.until ? { id: this.banner.id, text: this.banner.text, kind: this.banner.kind } : null,
      hint,
      stats: { delivered: sim.delivered, failed: sim.failed, wrong: sim.wrong, bestCombo: sim.bestCombo, ops: sim.opsCount, buildings: sim.buildings.size },
      night: activeNight.id,
      nightName: activeNight.name,
      nightSubtitle: activeNight.subtitle,
      nightTarget: activeNight.giftTarget,
      nightLength: activeNight.nightLength,
      difficulty,
      difficultyName: diffCfg.name,
      difficultyDesc: diffCfg.desc,
      unlocked: this.save.unlocked,
      completed: [...this.save.completed],
      menuNight: this.menuNight,
      resumeNight: this.save.inProgress?.night ?? null,
      bestStars,
      hasNextNight: sim.night < NIGHTS.length && this.save.unlocked >= sim.night + 1,
      campaignComplete: NIGHTS.every((n) => this.save.completed.includes(n.id)),
      nightResult: this.resultState,
    };
  }
}
