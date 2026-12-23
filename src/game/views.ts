// ---------------------------------------------------------------------------
// L'ATELIER DES LUTINS : Vues 3D des bâtiments (100 % procédural, géométries partagées)
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { AssetFactory, mk } from './assets';
import type { AudioEngine } from './audio';
import {
  BELT_Y,
  COLOR_HEX,
  TICK_DT,
  TUNE,
  clamp,
  lerp,
  smooth,
  type Kind,
  type Mat,
  type PaintColor,
} from './constants';
import type { Particles } from './fx';
import { armAngle, type Building } from './sim';

export interface ViewCtx {
  dt: number; // delta de jeu (0 en pause, ×vitesse)
  time: number; // temps de jeu cumulé
  alpha: number; // interpolation entre deux ticks
  chill: boolean;
  frenzy: boolean;
  fx: Particles;
  audio: AudioEngine;
}

const PIP_ON = new THREE.MeshBasicMaterial({ color: 0x4cff7a });
const PIP_OFF = new THREE.MeshBasicMaterial({ color: 0x7a1d1d });
const PIP_GEO = new THREE.SphereGeometry(0.05, 8, 6);
const _v = new THREE.Vector3();

export abstract class BuildingView {
  readonly group = new THREE.Group();
  protected body = new THREE.Group();
  protected own: THREE.Material[] = [];
  private shell: THREE.Mesh | null = null;
  private shellMat: THREE.MeshBasicMaterial | null = null;
  private sprite: THREE.Sprite | null = null;
  private spriteMat: THREE.SpriteMaterial | null = null;
  private pips: THREE.Mesh[] = [];
  private topY = 1;
  private smokeT = 0;
  private spriteKind = '';
  bornAt = 0;

  constructor(protected A: AssetFactory) {
    this.group.add(this.body);
  }

  /** Alerte visuelle (panne / bourrage) : coque rouge clignotante, icône, pastilles de réparation */
  protected initAlerts(topY: number) {
    this.topY = topY;
    this.shellMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0, depthWrite: false });
    this.shell = new THREE.Mesh(this.A.geo.box, this.shellMat);
    this.shell.scale.set(0.98, topY - 0.02, 0.98);
    this.shell.position.set(0, (topY - 0.02) / 2 + 0.01, 0);
    this.shell.visible = false;
    this.group.add(this.shell);
    this.spriteMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
    this.sprite = new THREE.Sprite(this.spriteMat);
    this.sprite.renderOrder = 20;
    this.sprite.visible = false;
    this.group.add(this.sprite);
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(PIP_GEO, PIP_OFF);
      p.position.set((i - 1) * 0.15, topY + 0.55, 0);
      p.visible = false;
      this.pips.push(p);
      this.group.add(p);
    }
    this.own.push(this.shellMat, this.spriteMat);
  }

  protected world(lx: number, ly: number, lz: number, out: THREE.Vector3) {
    const ry = this.group.rotation.y;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    return out.set(this.group.position.x + lx * c + lz * s, this.group.position.y + ly, this.group.position.z - lx * s + lz * c);
  }

  protected updateAlerts(ctx: ViewCtx, b: Building) {
    if (!this.shell || !this.shellMat || !this.sprite || !this.spriteMat) return;
    const broken = b.broken;
    const jam = b.phase === 'jammed';
    const alert = broken || jam;
    this.shell.visible = alert;
    this.sprite.visible = alert;
    for (let i = 0; i < 3; i++) {
      const p = this.pips[i];
      p.visible = broken;
      p.material = i < b.repairClicks ? PIP_ON : PIP_OFF;
    }
    if (alert) {
      const kind = broken ? 'broken' : 'jam';
      if (kind !== this.spriteKind) {
        this.spriteKind = kind;
        this.spriteMat.map = this.A.alertTexture(kind);
        this.spriteMat.needsUpdate = true;
      }
      this.shellMat.color.setHex(broken ? 0xff2020 : 0xffa020);
      this.shellMat.opacity = 0.12 + 0.24 * (0.5 + 0.5 * Math.sin(ctx.time * (broken ? 10 : 7)));
      const s = 0.6 + 0.07 * Math.sin(ctx.time * 8);
      this.sprite.scale.set(s, s, 1);
      this.sprite.position.set(0, this.topY + 0.2 + 0.06 * Math.sin(ctx.time * 5), 0);
      this.body.position.set((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.02);
      this.smokeT += ctx.dt;
      if (this.smokeT > 0.09) {
        this.smokeT = 0;
        this.world((Math.random() - 0.5) * 0.3, this.topY - 0.1, (Math.random() - 0.5) * 0.3, _v);
        if (broken) ctx.fx.smoke(_v.x, _v.y, _v.z);
        else ctx.fx.puff(_v.x, _v.y, _v.z, 0xd9d2c0);
      }
    } else {
      this.body.position.set(0, 0, 0);
    }
  }

  protected clearBody() {
    while (this.body.children.length) this.body.remove(this.body.children[0]);
  }

  /** Base de tapis droit partagée (conveyor, cabine, emballeuse) */
  protected straightBase(withBelt = true): THREE.Mesh | null {
    const { geo, m } = this.A;
    this.body.add(mk(geo.box, m.woodDark, [0.92, 0.12, 1.0], [0, 0.06, 0]));
    for (const sx of [-1, 1]) this.body.add(mk(geo.box, m.steel, [0.1, 0.2, 1.0], [sx * 0.38, 0.1, 0]));
    if (!withBelt) return null;
    const belt = mk(geo.beltPlane, this.A.beltA.mat, [1, 1, 1], [0, BELT_Y, 0], [0, 0, 0], false);
    this.body.add(belt);
    return belt;
  }

  abstract update(ctx: ViewCtx, b: Building): void;
  /** Facteur d'échelle de l'objet tenu (squash & stretch) */
  itemScale(_b: Building, out: THREE.Vector3): void {
    out.set(1, 1, 1);
  }
  dispose() {
    for (const m of this.own) m.dispose();
  }
}

// ---------------------------------------------------------------------------
export class ConveyorView extends BuildingView {
  private belt: THREE.Mesh | null = null;
  private exposed = false;
  curve = 0;

  constructor(A: AssetFactory, curve = 0) {
    super(A);
    this.build(curve);
  }

  build(curve: number) {
    this.clearBody();
    this.curve = curve;
    const { geo, m } = this.A;
    if (curve === 0) {
      this.belt = this.straightBase();
    } else {
      const g = curve === 1 ? geo.arcR : geo.arcL;
      const chassis = new THREE.Mesh(g.chassis, this.A.arcMat.wood);
      const belt = new THREE.Mesh(g.belt, this.A.beltA.mat);
      const rin = new THREE.Mesh(g.railIn, this.A.arcMat.gold);
      const rout = new THREE.Mesh(g.railOut, this.A.arcMat.gold);
      for (const o of [chassis, rin, rout]) {
        o.castShadow = true;
        o.receiveShadow = true;
        this.body.add(o);
      }
      belt.receiveShadow = true;
      this.body.add(belt);
      this.belt = belt;
      void m;
    }
    this.exposed = false;
  }

  update(ctx: ViewCtx, b: Building) {
    if (!this.belt) return;
    const want = ctx.chill && !b.sheltered;
    if (want !== this.exposed) {
      this.exposed = want;
      this.belt.material = want ? this.A.beltB.mat : this.A.beltA.mat;
    }
  }
}

// ---------------------------------------------------------------------------
export class SpawnerView extends BuildingView {
  private lamp: THREE.MeshStandardMaterial;
  private preview: THREE.Group;
  private funnel: THREE.Mesh;

  constructor(A: AssetFactory, variant: Mat) {
    super(A);
    const { geo, m } = A;
    const b = this.body;
    b.add(mk(geo.box, m.woodDark, [0.96, 0.12, 0.96], [0, 0.06, 0]));
    b.add(mk(geo.box, m.steel, [0.66, 0.36, 0.62], [0, 0.3, 0.05]));
    this.funnel = mk(geo.funnel, m.metal, [0.36, 0.46, 0.36], [0, 0.71, 0.05]);
    b.add(this.funnel);
    b.add(mk(geo.torus, m.gold, [0.37, 0.37, 0.37], [0, 0.94, 0.05], [Math.PI / 2, 0, 0]));
    const stripeCol = variant === 'wood' ? 0x8b5a2b : variant === 'fabric' ? 0xe8d5b0 : 0x33cc66;
    const stripe = variant === 'tech' ? A.glow(stripeCol, 0.9) : A.std(stripeCol, 0.7);
    b.add(mk(geo.cyl, stripe, [0.255, 0.07, 0.255], [0, 0.63, 0.05]));
    b.add(mk(geo.box, m.steelDark, [0.22, 0.16, 0.28], [0, 0.26, -0.4]));
    b.add(mk(geo.cyl, m.steelDark, [0.015, 0.14, 0.015], [0.27, 0.55, -0.2]));
    this.lamp = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2222, emissiveIntensity: 1.6 });
    this.own.push(this.lamp);
    b.add(mk(geo.sphere, this.lamp, [0.06, 0.06, 0.06], [0.27, 0.65, -0.2], [0, 0, 0], false));
    this.preview = A.createItem({ type: 'raw', material: variant, color: 'none', wrapped: false, ribbon: false });
    this.preview.position.set(0, 0.96, 0.05);
    this.preview.scale.setScalar(0.9);
    b.add(this.preview);
    this.initAlerts(1.2);
  }

  update(ctx: ViewCtx, b: Building) {
    const f = b.flash > 0;
    this.lamp.emissive.setHex(f ? 0x22ff66 : 0xff2222);
    this.lamp.color.setHex(f ? 0x002a10 : 0x220000);
    this.preview.rotation.y += ctx.dt * 1.4;
    this.preview.position.y = 0.97 + 0.02 * Math.sin(ctx.time * 3);
    this.funnel.scale.y = 0.46 * (1 + (f ? 0.1 * Math.sin((b.flash / 0.45) * Math.PI) : 0));
  }
}

// ---------------------------------------------------------------------------
export class WorkbenchView extends BuildingView {
  private armR = new THREE.Group();
  private armL = new THREE.Group();
  private elf = new THREE.Group();
  private head = new THREE.Group();
  private phase = 0;
  private lastHit = 0;
  private raw = new THREE.Vector3();

  constructor(A: AssetFactory) {
    super(A);
    const { geo, m } = A;
    const b = this.body;
    b.add(mk(geo.box, m.woodDark, [0.96, 0.12, 0.96], [0, 0.06, 0]));
    b.add(mk(geo.box, m.woodLight, [0.66, 0.07, 0.66], [0, 0.325, 0]));
    b.add(mk(geo.box, m.woodMid, [0.7, 0.03, 0.7], [0, 0.285, 0]));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b.add(mk(geo.box, m.woodMid, [0.07, 0.2, 0.07], [sx * 0.27, 0.22, sz * 0.27]));
    // petits outils sur l'établi
    b.add(mk(geo.box, m.red, [0.07, 0.05, 0.07], [0.24, 0.395, -0.24]));
    b.add(mk(geo.cyl, m.gold, [0.03, 0.04, 0.03], [0.24, 0.44, -0.12]));
    b.add(mk(geo.box, m.steel, [0.1, 0.02, 0.05], [-0.22, 0.37, -0.25], [0, 0.5, 0]));

    // --- le lutin
    const elf = this.elf;
    elf.position.set(-0.33, 0.12, 0.33);
    elf.rotation.y = -Math.PI / 4;
    elf.scale.setScalar(1.3);
    elf.add(mk(geo.cone, m.green, [0.14, 0.34, 0.14], [0, 0.17, 0]));
    elf.add(mk(geo.cyl, m.black, [0.092, 0.03, 0.092], [0, 0.13, 0]));
    elf.add(mk(geo.box, m.gold, [0.04, 0.035, 0.03], [0, 0.13, -0.09]));
    this.head.position.set(0, 0.42, 0);
    this.head.add(mk(geo.sphere, m.skin, [0.095, 0.095, 0.095], [0, 0, 0]));
    this.head.add(mk(geo.sphereLow, m.black, [0.013, 0.013, 0.013], [-0.036, 0.015, -0.083], [0, 0, 0], false));
    this.head.add(mk(geo.sphereLow, m.black, [0.013, 0.013, 0.013], [0.036, 0.015, -0.083], [0, 0, 0], false));
    this.head.add(mk(geo.sphereLow, A.std(0xf08a7a), [0.02, 0.02, 0.02], [0, -0.01, -0.095], [0, 0, 0], false));
    this.head.add(mk(geo.sphereLow, m.skin, [0.03, 0.04, 0.02], [-0.095, 0, 0]));
    this.head.add(mk(geo.sphereLow, m.skin, [0.03, 0.04, 0.02], [0.095, 0, 0]));
    this.head.add(mk(geo.cyl, m.white, [0.1, 0.03, 0.1], [0, 0.065, 0]));
    this.head.add(mk(geo.cone, m.green, [0.1, 0.3, 0.1], [0, 0.2, 0]));
    this.head.add(mk(geo.sphere, m.white, [0.036, 0.036, 0.036], [0, 0.36, 0.0]));
    elf.add(this.head);
    // bras (pivot à l'épaule, pend vers -Y)
    const buildArm = (arm: THREE.Group, x: number, hammer: boolean) => {
      arm.position.set(x, 0.32, 0);
      arm.add(mk(geo.cyl, m.greenDark, [0.026, 0.2, 0.026], [0, -0.1, 0]));
      arm.add(mk(geo.sphereLow, m.skin, [0.034, 0.034, 0.034], [0, -0.21, 0]));
      if (hammer) {
        arm.add(mk(geo.cyl, m.woodMid, [0.013, 0.2, 0.013], [0, -0.3, 0]));
        arm.add(mk(geo.box, m.steel, [0.075, 0.045, 0.045], [0, -0.4, 0]));
      }
      elf.add(arm);
    };
    buildArm(this.armR, 0.11, true);
    buildArm(this.armL, -0.11, false);
    this.armR.rotation.x = 0.4;
    this.armL.rotation.x = 0.9;
    b.add(elf);
    this.initAlerts(0.95);
  }

  update(ctx: ViewCtx, b: Building) {
    const working = b.phase === 'working' && !!b.item && !b.bypass;
    const mul = (b.broken ? TUNE.brokenSpeed : 1) * (ctx.frenzy ? TUNE.frenzySpeed : 1);
    if (working) {
      this.phase += ctx.dt * 11 * mul;
      this.armR.rotation.x = 2.0 + 0.55 * Math.cos(this.phase);
      this.armL.rotation.x = 1.0 + 0.08 * Math.sin(this.phase * 0.5);
      this.elf.position.y = 0.12 + 0.012 * Math.abs(Math.sin(this.phase));
      this.head.rotation.x = 0.12 * Math.cos(this.phase);
      const hits = Math.floor((this.phase + Math.PI) / (Math.PI * 2));
      if (hits !== this.lastHit) {
        this.lastHit = hits;
        ctx.audio.hammer();
        this.world(0, 0.4, 0, this.raw);
        ctx.fx.burst(this.raw.x, this.raw.y, this.raw.z, 4, 0xffd45a, 1.6, 0.3, 0.035, { up: 1.2, g: 6 });
      }
    } else {
      const k = Math.min(1, ctx.dt * 6);
      this.armR.rotation.x = lerp(this.armR.rotation.x, 0.4 + 0.05 * Math.sin(ctx.time * 2), k);
      this.armL.rotation.x = lerp(this.armL.rotation.x, 0.5, k);
      this.elf.position.y = 0.12 + 0.006 * Math.sin(ctx.time * 2.2);
      this.head.rotation.x = lerp(this.head.rotation.x, 0, k);
      this.head.rotation.y = 0.25 * Math.sin(ctx.time * 0.8);
    }
    this.updateAlerts(ctx, b);
  }
}

// ---------------------------------------------------------------------------
export class PainterView extends BuildingView {
  private sprayed = false;
  private acc = 0;
  private nozzleMat: THREE.MeshStandardMaterial;
  private color: PaintColor;
  private tmp = new THREE.Vector3();

  constructor(A: AssetFactory, color: PaintColor) {
    super(A);
    this.color = color;
    const { geo, m } = A;
    const b = this.body;
    this.straightBase();
    const hex = COLOR_HEX[color];
    const paint = A.std(hex, 0.4, 0.1, { emissive: hex, emissiveIntensity: 0.35 });
    for (const sx of [-1, 1]) b.add(mk(geo.box, m.steel, [0.1, 0.62, 0.5], [sx * 0.39, 0.43, 0]));
    b.add(mk(geo.box, m.steelDark, [0.9, 0.16, 0.56], [0, 0.78, 0]));
    b.add(mk(geo.box, paint, [0.92, 0.05, 0.58], [0, 0.69, 0]));
    this.nozzleMat = new THREE.MeshStandardMaterial({ color: 0x555b63, metalness: 0.6, roughness: 0.4, emissive: hex, emissiveIntensity: 0 });
    this.own.push(this.nozzleMat);
    for (const x of [-0.2, 0, 0.2]) b.add(mk(geo.coneLow, this.nozzleMat, [0.05, 0.1, 0.05], [x, 0.61, 0], [Math.PI, 0, 0]));
    b.add(mk(geo.cyl, paint, [0.13, 0.22, 0.13], [0, 0.97, 0]));
    b.add(mk(geo.cyl, m.metal, [0.14, 0.025, 0.14], [0, 1.09, 0]));
    b.add(mk(geo.cyl, m.steelDark, [0.03, 0.12, 0.03], [0, 0.88, 0]));
    this.initAlerts(1.15);
  }

  update(ctx: ViewCtx, b: Building) {
    const spraying = b.phase === 'working' && !b.bypass && b.p >= 0.3 && b.p <= 0.72;
    if (spraying && !this.sprayed) ctx.audio.spray();
    this.sprayed = spraying;
    this.nozzleMat.emissiveIntensity = spraying ? 1.4 : 0;
    if (spraying) {
      this.acc += ctx.dt * 130;
      while (this.acc >= 1) {
        this.acc -= 1;
        const x = [-0.2, 0, 0.2][Math.floor(Math.random() * 3)];
        this.world(x, 0.55, 0, this.tmp);
        ctx.fx.emit(
          this.tmp.x,
          this.tmp.y,
          this.tmp.z,
          (Math.random() - 0.5) * 0.7,
          -2.2 - Math.random() * 0.8,
          (Math.random() - 0.5) * 0.7,
          0.3,
          0.055,
          COLOR_HEX[this.color],
          { g: 0 },
        );
      }
    }
    this.updateAlerts(ctx, b);
  }
}

// ---------------------------------------------------------------------------
export class WrapperView extends BuildingView {
  private plate: THREE.Mesh;
  private rod: THREE.Mesh;
  private lastP = 0;
  private tmp = new THREE.Vector3();

  constructor(A: AssetFactory) {
    super(A);
    const { geo, m } = A;
    const b = this.body;
    this.straightBase();
    for (const sx of [-1, 1]) b.add(mk(geo.box, m.steel, [0.09, 0.7, 0.62], [sx * 0.41, 0.47, 0]));
    b.add(mk(geo.box, m.steelDark, [0.92, 0.16, 0.62], [0, 0.9, 0]));
    this.rod = mk(geo.cyl, m.metal, [0.05, 1, 0.05], [0, 0.7, 0]);
    b.add(this.rod);
    this.plate = mk(geo.box, m.red, [0.46, 0.07, 0.46], [0, 0.62, 0]);
    b.add(this.plate);
    // rouleau de papier cadeau rayé + bobine de ruban doré
    b.add(mk(geo.cyl, m.cream, [0.13, 0.64, 0.13], [0, 1.12, 0], [0, 0, Math.PI / 2]));
    for (const x of [-0.2, -0.07, 0.07, 0.2]) b.add(mk(geo.torusThin, m.red, [0.135, 0.135, 0.135], [x, 1.12, 0], [0, Math.PI / 2, 0]));
    b.add(mk(geo.torus, m.gold, [0.09, 0.09, 0.09], [0.28, 1.0, 0.26], [Math.PI / 2, 0, 0]));
    b.add(mk(geo.cyl, m.gold, [0.04, 0.05, 0.04], [0.28, 1.0, 0.26]));
    this.setPlate(0.62);
    this.initAlerts(1.3);
  }

  private setPlate(y: number) {
    this.plate.position.y = y;
    const top = 0.82;
    const len = Math.max(0.02, top - (y + 0.035));
    this.rod.scale.y = len;
    this.rod.position.y = (top + y + 0.035) / 2;
  }

  itemScale(b: Building, out: THREE.Vector3) {
    out.set(1, 1, 1);
    if (b.phase !== 'working' || b.bypass) return;
    const p = b.p;
    let y = 1;
    if (p >= 0.44 && p < 0.52) y = 1 - 0.4 * smooth((p - 0.44) / 0.08);
    else if (p >= 0.52 && p < 0.7) {
      const t = (p - 0.52) / 0.18;
      const c1 = 3.6;
      const c3 = c1 + 1;
      const e = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      y = 0.6 + 0.4 * e;
    }
    const xz = 1 / Math.sqrt(y);
    out.set(xz, y, xz);
  }

  update(ctx: ViewCtx, b: Building) {
    let y = 0.62;
    if (b.phase === 'jammed') {
      y = 0.5 + 0.02 * Math.sin(ctx.time * 40);
    } else if (b.phase === 'working' && !b.bypass) {
      const p = b.p;
      if (p < 0.3) y = 0.62;
      else if (p < 0.5) {
        const t = (p - 0.3) / 0.2;
        y = lerp(0.62, 0.34, t * t);
      } else if (p < 0.58) y = 0.34;
      else y = lerp(0.34, 0.62, smooth((p - 0.58) / 0.17));
      if (p >= 0.5 && this.lastP < 0.5) {
        ctx.audio.press();
        this.world(0, 0.2, 0, this.tmp);
        ctx.fx.burst(this.tmp.x, this.tmp.y, this.tmp.z, 8, 0xf5e6b0, 1.3, 0.35, 0.05, { up: 0.5, g: 2, soft: true });
        ctx.fx.sparks(this.tmp.x, this.tmp.y + 0.2, this.tmp.z, 6);
      }
      this.lastP = p;
    } else {
      this.lastP = 0;
    }
    this.setPlate(y);
    this.updateAlerts(ctx, b);
  }
}

// ---------------------------------------------------------------------------
export class SorterView extends BuildingView {
  private arm = new THREE.Group();
  private core: THREE.MeshStandardMaterial;
  private lamps: Record<'front' | 'left' | 'right', THREE.MeshStandardMaterial>;

  constructor(A: AssetFactory) {
    super(A);
    const { geo, m } = A;
    const b = this.body;
    b.add(mk(geo.box, m.woodDark, [0.96, 0.12, 0.96], [0, 0.06, 0]));
    b.add(mk(geo.cyl, m.steelDark, [0.42, 0.04, 0.42], [0, 0.14, 0]));
    b.add(mk(geo.cyl, m.slate, [0.36, 0.02, 0.36], [0, 0.16, 0]));
    const lampPos: Record<string, [number, number]> = { front: [0, -0.43], left: [-0.43, 0], right: [0.43, 0] };
    this.lamps = {} as Record<'front' | 'left' | 'right', THREE.MeshStandardMaterial>;
    (['front', 'left', 'right'] as const).forEach((k) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x000000, emissiveIntensity: 1.4 });
      this.own.push(mat);
      this.lamps[k] = mat;
      b.add(mk(geo.cyl, mat, [0.05, 0.05, 0.05], [lampPos[k][0], 0.15, lampPos[k][1]], [0, 0, 0], false));
    });
    // flèche d'entrée (arrière)
    b.add(mk(geo.coneLow, m.white, [0.07, 0.1, 0.07], [0, 0.18, 0.4], [-Math.PI / 2, 0, 0], false));
    this.arm.position.set(0, 0.2, 0);
    this.arm.add(mk(geo.box, m.gold, [0.1, 0.05, 0.4], [0, 0, -0.18]));
    this.arm.add(mk(geo.coneLow, m.gold, [0.08, 0.14, 0.08], [0, 0, -0.43], [-Math.PI / 2, 0, 0]));
    b.add(this.arm);
    this.core = new THREE.MeshStandardMaterial({ color: 0x6aa8ff, emissive: 0x3a78ff, emissiveIntensity: 1.2 });
    this.own.push(this.core);
    b.add(mk(geo.sphere, this.core, [0.075, 0.075, 0.075], [0, 0.25, 0], [0, 0, 0], false));
    this.initAlerts(0.5);
  }

  update(ctx: ViewCtx, b: Building) {
    const cfg = b.sort;
    let rel = b.outRel;
    if (!b.item) {
      if (cfg.mode === 'alt2') rel = (['left', 'right'] as const)[b.rr % 2];
      else if (cfg.mode === 'alt3') rel = (['left', 'front', 'right'] as const)[b.rr % 3];
      else rel = 'front';
    }
    const target = rel === 'front' ? 0 : rel === 'left' ? Math.PI / 2 : -Math.PI / 2;
    this.arm.rotation.y = lerp(this.arm.rotation.y, target, Math.min(1, ctx.dt * 14));
    const used: Record<string, boolean> = {
      front: cfg.mode === 'alt3' || (cfg.mode === 'filter' && (cfg.match === 'front' || cfg.other === 'front')),
      left: cfg.mode !== 'filter' || cfg.match === 'left' || cfg.other === 'left',
      right: cfg.mode !== 'filter' || cfg.match === 'right' || cfg.other === 'right',
    };
    (['front', 'left', 'right'] as const).forEach((k) => {
      const mat = this.lamps[k];
      const active = !!b.item && b.outRel === k;
      const c = active ? 0x38ff7a : used[k] ? 0xffb347 : 0x000000;
      mat.emissive.setHex(c);
      mat.color.setHex(used[k] ? 0x553311 : 0x222222);
    });
    let col = 0x6aa8ff;
    if (cfg.mode === 'filter') {
      const f = cfg.filter;
      col = f === 'red' ? 0xff3b3b : f === 'blue' ? 0x3b8bff : f === 'green' ? 0x2bd16b : f === 'wrapped' ? 0xffd23a : f === 'raw' ? 0xb98a55 : 0xffffff;
    } else if (cfg.mode === 'alt3') col = 0xc78bff;
    this.core.emissive.setHex(col);
    this.core.color.setHex(col);
    this.updateAlerts(ctx, b);
  }
}

// ---------------------------------------------------------------------------
export class CatapultView extends BuildingView {
  private arm = new THREE.Group();

  constructor(A: AssetFactory) {
    super(A);
    const { geo, m } = A;
    const b = this.body;
    const bucketMat = m.woodMid.clone();
    bucketMat.side = THREE.DoubleSide;
    this.own.push(bucketMat);
    b.add(mk(geo.box, m.woodDark, [0.96, 0.12, 0.96], [0, 0.06, 0]));
    b.add(mk(geo.box, m.woodMid, [0.72, 0.08, 0.82], [0, 0.16, 0.02]));
    for (const sx of [-1, 1]) {
      b.add(mk(geo.box, m.woodLight, [0.09, 0.5, 0.11], [sx * 0.24, 0.45, 0]));
      b.add(mk(geo.box, m.woodMid, [0.07, 0.4, 0.07], [sx * 0.24, 0.38, 0.2], [0.55, 0, 0]));
      b.add(mk(geo.box, m.woodMid, [0.07, 0.4, 0.07], [sx * 0.24, 0.38, -0.2], [-0.55, 0, 0]));
    }
    b.add(mk(geo.cyl, m.steel, [0.04, 0.58, 0.04], [0, 0.62, 0], [0, 0, Math.PI / 2]));
    this.arm.position.set(0, 0.62, 0);
    this.arm.add(mk(geo.box, m.woodLight, [0.07, 0.07, 0.78], [0, 0, -0.05]));
    this.arm.add(mk(geo.bucket, bucketMat, [0.16, 0.1, 0.16], [0, 0, -0.42]));
    this.arm.add(mk(geo.cyl, m.woodDark, [0.115, 0.02, 0.115], [0, -0.045, -0.42]));
    this.arm.add(mk(geo.torusThin, m.gold, [0.16, 0.16, 0.16], [0, 0.05, -0.42], [Math.PI / 2, 0, 0]));
    this.arm.add(mk(geo.box, m.stone, [0.2, 0.2, 0.2], [0, -0.07, 0.33]));
    this.arm.add(mk(geo.box, m.gold, [0.215, 0.04, 0.215], [0, -0.07, 0.33]));
    b.add(this.arm);
    // ruban de visée doré sur la plaque avant
    b.add(mk(geo.coneLow, m.goldGlow, [0.08, 0.14, 0.08], [0, 0.22, -0.44], [-Math.PI / 2, 0, 0], false));
    this.initAlerts(1.0);
  }

  update(ctx: ViewCtx, b: Building) {
    const off = (ctx.alpha - 1) * TICK_DT;
    const p = clamp(b.p + (b.phase === 'loading' ? off / TUNE.catapultLoad : 0), 0, 1);
    const t = Math.max(0, b.timer + (b.phase === 'swing' || b.phase === 'recover' ? off : 0));
    this.arm.rotation.x = armAngle(b.phase, p, t);
    this.updateAlerts(ctx, b);
  }
}

// ---------------------------------------------------------------------------
export function createView(A: AssetFactory, kind: Kind, variant: string, curve = 0): BuildingView {
  switch (kind) {
    case 'conveyor':
      return new ConveyorView(A, curve);
    case 'spawner':
      return new SpawnerView(A, variant as Mat);
    case 'workbench':
      return new WorkbenchView(A);
    case 'painter':
      return new PainterView(A, variant as PaintColor);
    case 'wrapper':
      return new WrapperView(A);
    case 'sorter':
      return new SorterView(A);
    case 'catapult':
      return new CatapultView(A);
  }
}
