// ---------------------------------------------------------------------------
// L'ATELIER DES LUTINS : Décor : atelier en rondins, quai, traîneau, rennes, neige, guirlandes
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AssetFactory, mk } from './assets';
import { DOCK_X, GRID_H, GRID_W, SLEIGH_X, SLEIGH_Z, clamp, lerp, smooth } from './constants';
import type { Particles } from './fx';

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------------------
class Reindeer {
  readonly group = new THREE.Group();
  private legs: THREE.Group[] = [];
  private head = new THREE.Group();
  private body: THREE.Mesh;
  private phase = Math.random() * 10;
  private stompT = rand(1, 4);
  private stompLeg = 0;
  private stompAge = 99;
  private shakeT = rand(2, 6);
  private shakeAge = 99;

  constructor(A: AssetFactory, capsule: THREE.BufferGeometry, redNose: boolean) {
    const { geo, m } = A;
    const fur = A.std(0x8a5a33, 0.9);
    const light = A.std(0xc9a07a, 0.9);
    const antler = A.std(0xdccaa0, 0.8);
    const g = this.group;
    this.body = mk(capsule, fur, [1, 1, 1], [0, 0.8, 0], [Math.PI / 2, 0, 0]);
    g.add(this.body);
    g.add(mk(geo.sphere, light, [0.2, 0.15, 0.3], [0, 0.66, 0.02]));
    g.add(mk(geo.sphere, m.white, [0.07, 0.07, 0.07], [0, 0.92, 0.5]));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(sx * 0.13, 0.7, sz * 0.3);
        leg.add(mk(geo.cyl, fur, [0.055, 0.5, 0.055], [0, -0.25, 0]));
        leg.add(mk(geo.cyl, m.black, [0.065, 0.07, 0.065], [0, -0.52, 0]));
        g.add(leg);
        this.legs.push(leg);
      }
    // cou + collier
    g.add(mk(geo.cyl, fur, [0.11, 0.42, 0.11], [0, 1.08, -0.5], [-0.55, 0, 0]));
    g.add(mk(geo.torus, m.red, [0.15, 0.15, 0.15], [0, 0.98, -0.45], [Math.PI / 2 - 0.55, 0, 0]));
    g.add(mk(geo.sphere, m.gold, [0.04, 0.04, 0.04], [0, 0.86, -0.56]));
    // tête
    this.head.position.set(0, 1.28, -0.66);
    this.head.add(mk(geo.sphere, fur, [0.15, 0.14, 0.2], [0, 0, 0]));
    this.head.add(mk(geo.sphere, light, [0.1, 0.09, 0.12], [0, -0.04, -0.17]));
    this.head.add(mk(geo.sphere, redNose ? A.glow(0xff2a2a, 2.2) : m.black, [0.05, 0.05, 0.05], [0, -0.02, -0.28], [0, 0, 0], false));
    for (const sx of [-1, 1]) {
      this.head.add(mk(geo.sphereLow, m.black, [0.02, 0.02, 0.02], [sx * 0.08, 0.04, -0.14], [0, 0, 0], false));
      this.head.add(mk(geo.cone, fur, [0.045, 0.14, 0.03], [sx * 0.14, 0.12, 0.02], [0, 0, -sx * 1.0]));
      // bois
      this.head.add(mk(geo.cylLow, antler, [0.018, 0.34, 0.018], [sx * 0.09, 0.3, 0.0], [0, 0, -sx * 0.25]));
      this.head.add(mk(geo.cylLow, antler, [0.014, 0.2, 0.014], [sx * 0.15, 0.36, -0.04], [-0.5, 0, -sx * 0.9]));
      this.head.add(mk(geo.cylLow, antler, [0.014, 0.18, 0.014], [sx * 0.15, 0.26, 0.06], [0.5, 0, -sx * 0.9]));
    }
    g.add(this.head);
  }

  update(dt: number, time: number, gallop: boolean, reducedMotion = false) {
    this.phase += dt;
    if (reducedMotion && !gallop) {
      this.body.scale.y = 1;
      this.legs.forEach((l) => {
        l.rotation.x = lerp(l.rotation.x, 0, Math.min(1, dt * 10));
      });
      this.head.rotation.set(0, 0, 0);
      return;
    }
    this.body.scale.y = 1 + 0.015 * Math.sin(time * 2 + this.phase);
    if (gallop) {
      this.legs.forEach((l, i) => (l.rotation.x = Math.sin(time * 16 + (i % 2) * Math.PI + (i > 1 ? 1 : 0)) * 0.9));
      this.head.rotation.x = 0.2 * Math.sin(time * 16);
      return;
    }
    this.stompT -= dt;
    if (this.stompT <= 0) {
      this.stompT = rand(2.5, 6);
      this.stompAge = 0;
      this.stompLeg = Math.floor(Math.random() * 2); // jambe avant
    }
    this.stompAge += dt;
    this.legs.forEach((l, i) => {
      if (i === this.stompLeg * 2 && this.stompAge < 0.8) l.rotation.x = -Math.abs(Math.sin(this.stompAge * 10)) * 0.75;
      else l.rotation.x = lerp(l.rotation.x, 0, Math.min(1, dt * 10));
    });
    this.shakeT -= dt;
    if (this.shakeT <= 0) {
      this.shakeT = rand(4, 9);
      this.shakeAge = 0;
    }
    this.shakeAge += dt;
    if (this.shakeAge < 1.1) {
      const d = Math.exp(-this.shakeAge * 2.5);
      this.head.rotation.y = Math.sin(this.shakeAge * 22) * 0.5 * d;
      this.head.rotation.z = Math.sin(this.shakeAge * 17) * 0.2 * d;
    } else {
      this.head.rotation.y = lerp(this.head.rotation.y, 0, Math.min(1, dt * 6));
      this.head.rotation.z = lerp(this.head.rotation.z, 0, Math.min(1, dt * 6));
      this.head.rotation.x = 0.08 * Math.sin(time * 1.3 + this.phase);
    }
  }
}

// ---------------------------------------------------------------------------
export class SleighRig {
  readonly root = new THREE.Group();
  private sack = new THREE.Group();
  private gifts: THREE.Mesh[] = [];
  private deer: Reindeer[] = [];
  private bumpAge = 9;
  private fill = 0;
  private fillShown = 0;
  takeoffT = -1;

  constructor(A: AssetFactory) {
    const { geo, m } = A;
    const r = this.root;
    r.position.set(SLEIGH_X, 0, SLEIGH_Z);
    const curl = new THREE.TorusGeometry(0.5, 0.05, 8, 14, Math.PI / 2);
    // patins dorés + volutes avant/arrière
    for (const sx of [-1, 1]) {
      r.add(mk(geo.box, m.gold, [0.09, 0.09, 3.3], [sx * 0.72, 0.1, 0]));
      const c = new THREE.Mesh(curl, m.gold);
      c.position.set(sx * 0.72, 0.6, -1.65);
      c.rotation.set(0, -Math.PI / 2, Math.PI);
      c.castShadow = true;
      r.add(c);
      r.add(mk(geo.box, m.gold, [0.07, 0.4, 0.07], [sx * 0.72, 0.3, -0.9]));
      r.add(mk(geo.box, m.gold, [0.07, 0.4, 0.07], [sx * 0.72, 0.3, 0.9]));
    }
    // caisse rouge
    r.add(mk(geo.box, m.red, [1.3, 0.5, 3.0], [0, 0.62, 0.05]));
    r.add(mk(geo.box, m.redDark, [1.1, 0.05, 2.8], [0, 0.9, 0.05]));
    for (const sx of [-1, 1]) {
      r.add(mk(geo.box, m.red, [0.1, 0.55, 3.0], [sx * 0.68, 0.88, 0.05], [0, 0, sx * 0.16]));
      r.add(mk(geo.box, m.gold, [0.08, 0.07, 3.1], [sx * 0.72, 1.17, 0.05]));
    }
    r.add(mk(geo.box, m.gold, [1.3, 0.08, 0.09], [0, 0.4, -1.45]));
    r.add(mk(geo.box, m.gold, [1.3, 0.08, 0.09], [0, 0.4, 1.55]));
    // tableau de bord
    r.add(mk(geo.box, m.red, [1.34, 0.8, 0.1], [0, 1.0, -1.5], [-0.45, 0, 0]));
    r.add(mk(geo.box, m.gold, [1.4, 0.07, 0.1], [0, 1.38, -1.68], [-0.45, 0, 0]));
    r.add(mk(geo.sphere, m.gold, [0.09, 0.09, 0.09], [0, 1.4, -1.7]));
    // banc
    r.add(mk(geo.box, m.woodDark, [1.1, 0.22, 0.55], [0, 0.98, -0.85]));
    r.add(mk(geo.box, m.redDark, [1.1, 0.5, 0.12], [0, 1.2, -0.58], [0.15, 0, 0]));
    // hotte (sac déformé)
    const sg = new THREE.SphereGeometry(0.8, 28, 20);
    const pos = sg.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const fy = y / 0.8;
      const neck = 1 - 0.4 * smooth((fy - 0.2) / 0.8);
      const lump = 1 + 0.06 * Math.sin(x * 6 + z * 4) + 0.04 * Math.sin(y * 7 + x * 3);
      x *= neck * lump;
      z *= neck * lump;
      if (y < 0) y *= 0.78;
      pos.setXYZ(i, x, y, z);
    }
    sg.computeVertexNormals();
    const sackMat = A.std(0xa8682a, 0.95);
    const sackMesh = new THREE.Mesh(sg, sackMat);
    sackMesh.castShadow = true;
    sackMesh.receiveShadow = true;
    this.sack.add(sackMesh);
    this.sack.add(mk(geo.torus, m.gold, [0.34, 0.34, 0.34], [0, 0.66, 0], [Math.PI / 2, 0, 0]));
    const ruffle = A.std(0xa8682a, 0.95, 0, { side: THREE.DoubleSide });
    this.sack.add(mk(geo.bucket, ruffle, [0.46, 0.3, 0.46], [0, 0.84, 0]));
    this.sack.add(mk(geo.cyl, m.black, [0.34, 0.02, 0.34], [0, 0.82, 0], [0, 0, 0], false));
    const giftCols = [0xd9302f, 0x2f7fe0, 0x1f9a4d, 0xe9b824, 0xd9302f, 0x2f7fe0];
    giftCols.forEach((c, i) => {
      const a = (i / giftCols.length) * Math.PI * 2;
      const gm = mk(geo.box, A.std(c, 0.5), [0.2, 0.2, 0.2], [Math.cos(a) * 0.13, 0.9 + (i % 2) * 0.05, Math.sin(a) * 0.13], [rand(0, 1), rand(0, 3), rand(0, 1)]);
      gm.visible = false;
      this.gifts.push(gm);
      this.sack.add(gm);
    });
    this.sack.position.set(0, 0.8, 0.5);
    r.add(this.sack);
    // rennes (2 paires) + harnais
    const capsule = new THREE.CapsuleGeometry(0.22, 0.6, 4, 10);
    const pairs = [-3.9, -5.7];
    pairs.forEach((z, pi) => {
      for (const sx of [-1, 1]) {
        const d = new Reindeer(A, capsule, pi === 1 && sx === 1);
        d.group.position.set(sx * 0.66, 0, z);
        r.add(d.group);
        this.deer.push(d);
      }
    });
    for (const sx of [-1, 1]) {
      r.add(mk(geo.box, m.redDark, [0.035, 0.035, 2.2], [sx * 0.4, 0.95, -2.95]));
      r.add(mk(geo.box, m.redDark, [0.035, 0.035, 1.9], [sx * 0.62, 0.95, -4.9]));
    }
    r.add(mk(geo.box, m.goldGlow, [1.3, 0.04, 0.04], [0, 0.95, -3.9]));
    r.add(mk(geo.box, m.goldGlow, [1.3, 0.04, 0.04], [0, 0.95, -5.7]));
  }

  /** Cadeau reçu : rebond de la hotte */
  onGift() {
    this.bumpAge = 0;
  }
  setFill(f: number) {
    this.fill = clamp(f, 0, 1);
  }
  startTakeoff() {
    if (this.takeoffT < 0) this.takeoffT = 0;
  }
  reset() {
    this.takeoffT = -1;
    this.fill = 0;
    this.fillShown = 0;
    this.root.position.set(SLEIGH_X, 0, SLEIGH_Z);
    this.root.rotation.set(0, 0, 0);
  }

  /** Position monde du traîneau (pour la caméra de décollage) */
  get position() {
    return this.root.position;
  }

  update(dt: number, time: number, fx: Particles, reducedMotion = false) {
    this.fillShown = lerp(this.fillShown, this.fill, Math.min(1, dt * 3));
    this.bumpAge += dt;
    const bump = this.bumpAge < 1 ? Math.exp(-this.bumpAge * 5) * Math.sin(this.bumpAge * 22) : 0;
    const s = 0.88 + 0.82 * this.fillShown;
    this.sack.scale.set(s * (1 + 0.12 * bump), s * (1 - 0.14 * bump), s * (1 + 0.12 * bump));
    this.sack.position.y = 0.8 + 0.02 * s;
    const n = Math.floor(this.fillShown * 7.5);
    this.gifts.forEach((g, i) => (g.visible = i < n));
    if (this.takeoffT >= 0) {
      this.takeoffT += dt;
      const u = clamp(this.takeoffT / 6.5, 0, 1.4);
      const e = Math.pow(u, 2.1);
      this.root.position.set(SLEIGH_X + 10 * u * u, 18 * e + 0.0, SLEIGH_Z - 26 * u * u);
      this.root.rotation.x = 0.45 * smooth(u * 2.2);
      this.root.rotation.z = reducedMotion ? 0 : 0.08 * Math.sin(time * 3);
      if (u < 1.2 && Math.random() < 0.9) {
        fx.emit(this.root.position.x + rand(-0.6, 0.6), this.root.position.y + 0.1, this.root.position.z + rand(0, 3), rand(-0.3, 0.3), -0.2, rand(0, 1), 1.0, 0.09, Math.random() < 0.5 ? 0xffd45a : 0xffffff, { g: 0.5 });
      }
    }
    for (const d of this.deer) d.update(dt, time, this.takeoffT > 0.2, reducedMotion);
  }
}

// ---------------------------------------------------------------------------
export class Snow {
  private amb: THREE.Points;
  private gust: THREE.Points;
  private ambP: Float32Array;
  private gustP: Float32Array;
  private gustV: Float32Array;
  private gustMat: THREE.PointsMaterial;
  amount = 0; // intensité de la rafale 0..1

  constructor(scene: THREE.Scene, dpr: number) {
    const sprite = canvasTex(32, 32, (g) => {
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.7)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 32, 32);
    });
    const NA = 450;
    this.ambP = new Float32Array(NA * 3);
    for (let i = 0; i < NA; i++) {
      this.ambP[i * 3] = rand(13.5, 34);
      this.ambP[i * 3 + 1] = rand(0, 11);
      this.ambP[i * 3 + 2] = rand(-8, 20);
    }
    const ag = new THREE.BufferGeometry();
    ag.setAttribute('position', new THREE.BufferAttribute(this.ambP, 3));
    this.amb = new THREE.Points(ag, new THREE.PointsMaterial({ size: 4 * dpr, map: sprite, transparent: true, depthWrite: false, sizeAttenuation: false, opacity: 0.9 }));
    this.amb.frustumCulled = false;
    scene.add(this.amb);

    const NG = 650;
    this.gustP = new Float32Array(NG * 3);
    this.gustV = new Float32Array(NG * 3);
    for (let i = 0; i < NG; i++) {
      this.gustP[i * 3] = rand(-4, 34);
      this.gustP[i * 3 + 1] = rand(0.2, 5.5);
      this.gustP[i * 3 + 2] = rand(-6, 18);
      this.gustV[i * 3] = -rand(10, 16);
      this.gustV[i * 3 + 1] = -rand(0.2, 1.0);
      this.gustV[i * 3 + 2] = rand(2, 5);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(this.gustP, 3));
    this.gustMat = new THREE.PointsMaterial({ size: 6 * dpr, map: sprite, transparent: true, depthWrite: false, sizeAttenuation: false, opacity: 0, color: 0xdff4ff });
    this.gust = new THREE.Points(gg, this.gustMat);
    this.gust.frustumCulled = false;
    this.gust.visible = false;
    scene.add(this.gust);
  }

  update(dt: number, time: number) {
    const a = this.ambP;
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= dt * (0.7 + (i % 7) * 0.08);
      a[i] += Math.sin(time * 0.8 + i) * dt * 0.25 - dt * (0.3 + this.amount * 4);
      if (a[i + 1] < 0) {
        a[i + 1] = 11;
        a[i] = rand(13.5, 34);
        a[i + 2] = rand(-8, 20);
      }
      if (a[i] < 12) a[i] = 34;
    }
    (this.amb.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.gust.visible = this.amount > 0.01;
    this.gustMat.opacity = this.amount * 0.9;
    if (this.gust.visible) {
      const p = this.gustP;
      const v = this.gustV;
      for (let i = 0; i < p.length; i += 3) {
        p[i] += v[i] * dt;
        p[i + 1] += v[i + 1] * dt;
        p[i + 2] += v[i + 2] * dt;
        if (p[i] < -5 || p[i + 1] < 0.1) {
          p[i] = rand(30, 36);
          p[i + 1] = rand(0.4, 5.5);
          p[i + 2] = rand(-8, 18);
        }
      }
      (this.gust.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}

/** Fusionne les maillages statiques partageant matériau + réglages d'ombre en un seul draw call */
function batchStatic(root: THREE.Group, parent: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; geos: THREE.BufferGeometry[]; src: THREE.Mesh[] }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const key = `${m.material.uuid}|${m.castShadow}|${m.receiveShadow}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat: m.material, cast: m.castShadow, recv: m.receiveShadow, geos: [], src: [] };
      buckets.set(key, b);
    }
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    b.geos.push(g);
    b.src.push(m);
  });
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!merged) continue; // attributs incompatibles : on conserve les maillages d'origine
    for (const s of b.src) s.removeFromParent();
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.matrixAutoUpdate = false;
    parent.add(mesh);
  }
  parent.add(root); // éventuels restes non fusionnables
}

// ---------------------------------------------------------------------------
export interface Environment {
  sleigh: SleighRig;
  snow: Snow;
  sun: THREE.DirectionalLight;
  update(dt: number, time: number, fx: Particles, chill: number, reducedMotion?: boolean): void;
}

export function createEnvironment(scene: THREE.Scene, A: AssetFactory, dpr: number): Environment {
  const { geo, m } = A;
  const W = GRID_W;
  const H = GRID_H;
  // décor statique : fusionné par matériau en fin de construction (peu de draw calls)
  const decor = new THREE.Group();

  scene.background = new THREE.Color(0x070e24);

  // ----------------------------------------------------------- éclairage
  const hemi = new THREE.HemisphereLight(0x8fb0ff, 0x6b4a32, 0.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffdfb0, 2.3);
  sun.position.set(-3, 21, 19);
  sun.target.position.set(8, 0, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -22;
  sc.right = 22;
  sc.top = 20;
  sc.bottom = -20;
  sc.near = 1;
  sc.far = 70;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const cyan = (x: number, y: number, z: number, i = 22, d = 13) => {
    const l = new THREE.PointLight(0x88ccff, i, d, 2);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  };
  cyan(2.2, 1.7, 1.2);
  cyan(9.0, 1.7, 1.2);
  cyan(1.2, 1.7, 6.5);
  cyan(16, 3.8, 7, 34, 18);
  const fireLight = new THREE.PointLight(0xff8a3a, 16, 9, 2);
  fireLight.position.set(12.6, 0.9, 1.0);
  scene.add(fireLight);

  // ---------------------------------------------------- étoiles (vide polaire)
  {
    const N = 900;
    const p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      p[i * 3] = rand(-160, 180);
      p[i * 3 + 1] = rand(-45, -35);
      p[i * 3 + 2] = rand(-160, 180);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 2.2 * dpr, sizeAttenuation: false, fog: false })));
  }

  // ---------------------------------------------------------- îlot de neige
  const snowTop = A.std(0xe9f2fc, 1);
  const iceSide = A.std(0x8fb0d6, 0.8);
  const rock = A.std(0x2c3a52, 1);
  scene.add(mk(geo.box, [iceSide, iceSide, snowTop, rock, iceSide, iceSide], [46, 4, 30], [14, -2.02, 5.5]));
  // monticules
  const mounds: [number, number, number, number][] = [
    [-3.6, -2.8, 2.2, 0.8],
    [6, -4.2, 3, 0.9],
    [20, -3.4, 2.6, 0.7],
    [29, 2, 2.4, 0.8],
    [28, 14, 3.2, 0.9],
    [10, 16.2, 2.8, 0.7],
    [-4, 13, 2.4, 0.8],
    [22, 17, 2.2, 0.6],
  ];
  for (const [x, z, r, h] of mounds) decor.add(mk(geo.sphereLow, snowTop, [r, h, r], [x, -0.1, z]));

  // sapins
  const trees: [number, number, number][] = [
    [-4.5, -4.5, 1.1],
    [0.5, -5.5, 1.4],
    [5, -5, 1.0],
    [9.5, -6, 1.3],
    [14, -4.8, 1.1],
    [19, -4.2, 1.5],
    [24, -3, 1.2],
    [-5, 2, 1.2],
    [-5.5, 7.5, 1.4],
    [-4.5, 12, 1.0],
    [27, 6, 1.3],
    [26.5, 12, 1.1],
    [22, 15, 1.4],
    [3, 15.5, 1.2],
    [-1, 14.5, 0.9],
    [12, 15, 1.1],
  ];
  const leaf = A.std(0x1f6b3c, 0.85);
  const leaf2 = A.std(0x17533a, 0.85);
  for (const [x, z, s] of trees) {
    const t = new THREE.Group();
    t.add(mk(geo.cylLow, m.woodDark, [0.2, 0.7, 0.2], [0, 0.35, 0]));
    const tiers: [number, number, number][] = [
      [1.25, 1.5, 0.95],
      [0.98, 1.3, 1.85],
      [0.7, 1.1, 2.65],
    ];
    tiers.forEach(([r, h, y], i) => {
      t.add(mk(geo.coneLow, i % 2 ? leaf2 : leaf, [r, h, r], [0, y, 0]));
      t.add(mk(geo.coneLow, m.snow, [r * 0.78, h * 0.5, r * 0.78], [0, y + h * 0.2, 0]));
    });
    t.add(mk(geo.sphereLow, m.gold, [0.1, 0.1, 0.1], [0, 3.35, 0], [0, 0, 0], false));
    t.position.set(x, 0, z);
    t.scale.setScalar(s);
    t.rotation.y = rand(0, 6);
    decor.add(t);
  }

  // ------------------------------------------------------ sol de l'atelier
  const floorTex = canvasTex(W * 64, H * 64, (g) => {
    for (let z = 0; z < H; z++)
      for (let x = 0; x < W; x++) {
        const alt = (x + z) % 2 === 0;
        g.fillStyle = alt ? '#c99a62' : '#bd8c55';
        g.fillRect(x * 64, z * 64, 64, 64);
        g.strokeStyle = 'rgba(70,40,15,0.22)';
        g.lineWidth = 1.5;
        for (let k = 1; k < 4; k++) {
          g.beginPath();
          g.moveTo(x * 64, z * 64 + k * 16);
          g.lineTo(x * 64 + 64, z * 64 + k * 16);
          g.stroke();
        }
        g.fillStyle = 'rgba(80,45,15,0.12)';
        for (let k = 0; k < 3; k++) g.fillRect(x * 64 + Math.random() * 56, z * 64 + Math.random() * 60, 6 + Math.random() * 10, 2);
        g.strokeStyle = 'rgba(40,20,5,0.35)';
        g.lineWidth = 2;
        g.strokeRect(x * 64 + 1, z * 64 + 1, 62, 62);
      }
  });
  const floor = new THREE.Mesh(geo.plane, new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 }));
  floor.scale.set(W, 1, H);
  floor.position.set(W / 2, 0.002, H / 2);
  floor.receiveShadow = true;
  decor.add(floor);
  decor.add(mk(geo.box, m.woodDark, [W + 0.2, 0.3, H + 0.2], [W / 2, -0.15, H / 2]));

  // quai du traîneau (X = 14)
  const dockTex = canvasTex(128, 1024, (g) => {
    g.fillStyle = '#9a6c3e';
    g.fillRect(0, 0, 128, 1024);
    for (let i = 0; i < 24; i++) {
      g.fillStyle = i % 2 ? '#a67845' : '#8e6238';
      g.fillRect(0, i * 42.6, 128, 40);
      g.fillStyle = 'rgba(40,20,5,0.4)';
      g.fillRect(0, i * 42.6 + 40, 128, 2.6);
    }
  });
  decor.add(mk(geo.box, m.woodDark, [1.7, 0.4, H + 0.4], [DOCK_X + 0.85, -0.17, H / 2]));
  const dock = new THREE.Mesh(geo.plane, new THREE.MeshStandardMaterial({ map: dockTex, roughness: 0.9 }));
  dock.scale.set(1.7, 1, H + 0.4);
  dock.position.set(DOCK_X + 0.85, 0.052, H / 2);
  dock.receiveShadow = true;
  decor.add(dock);
  // plaque du quai
  const signTex = canvasTex(512, 128, (g) => {
    g.fillStyle = '#5b3a22';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#e9b824';
    g.lineWidth = 8;
    g.strokeRect(8, 8, 496, 112);
    g.fillStyle = '#ffe9a8';
    g.font = 'bold 54px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('QUAI DU TRAÎNEAU', 256, 82);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }));
  sign.position.set(DOCK_X + 1.5, 1.7, 1.2);
  sign.rotation.y = Math.PI / 2;
  sign.castShadow = true;
  decor.add(sign);
  for (const z of [-0.3, 2.7]) decor.add(mk(geo.box, m.woodDark, [0.14, 1.7, 0.14], [DOCK_X + 1.45, 0.85, z]));

  // ---------------------------------------------------------- murs en rondins
  const logSide = [m.woodMid, m.wood, m.wood];
  const logSide2 = [A.std(0x94623a, 0.85), m.wood, m.wood];
  for (let i = 0; i < 6; i++) {
    const y = 0.2 + i * 0.4;
    const ext = i % 2 ? 0.25 : 0;
    const mat = i % 2 ? logSide2 : logSide;
    // mur Nord (z ≈ 0)
    decor.add(mk(geo.cyl, mat, [0.2, W + 0.5 + ext, 0.2], [W / 2 - 0.05, y, -0.2], [0, 0, Math.PI / 2]));
    // mur Ouest (x ≈ 0)
    decor.add(mk(geo.cyl, mat, [0.2, H + 0.5 + ext, 0.2], [-0.2, y, H / 2 - 0.05], [Math.PI / 2, 0, 0]));
  }
  for (const [x, z] of [
    [-0.2, -0.2],
    [W + 0.05, -0.2],
    [-0.2, H + 0.05],
  ])
    decor.add(mk(geo.box, m.woodDark, [0.5, 2.6, 0.5], [x, 1.3, z]));
  // chapeau de toit (rebord enneigé)
  decor.add(mk(geo.box, m.snow, [W + 0.9, 0.2, 0.75], [W / 2 - 0.05, 2.5, -0.2]));
  decor.add(mk(geo.box, m.snow, [0.75, 0.2, H + 0.9], [-0.2, 2.5, H / 2 - 0.05]));
  // clôture basse sud (poteaux + lisse)
  decor.add(mk(geo.cyl, m.woodMid, [0.1, W + 0.4, 0.1], [W / 2, 0.28, H + 0.15], [0, 0, Math.PI / 2]));
  for (let x = 0; x <= W; x += 2.8) decor.add(mk(geo.box, m.woodDark, [0.16, 0.6, 0.16], [x, 0.3, H + 0.15]));
  // poteaux de lanterne du quai
  for (const z of [-0.2, 3, 6, 9, H + 0.15]) {
    decor.add(mk(geo.box, m.woodDark, [0.18, 1.0, 0.18], [DOCK_X + 0.05, 0.5, z]));
    decor.add(mk(geo.sphereLow, A.glow(0xffd88a, 1.8), [0.12, 0.12, 0.12], [DOCK_X + 0.05, 1.1, z], [0, 0, 0], false));
  }

  // ------------------------------------------------------- fenêtres enneigées
  const nightTex = canvasTex(256, 192, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 192);
    gr.addColorStop(0, '#0a1a44');
    gr.addColorStop(1, '#2a5aa0');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 192);
    g.fillStyle = '#fff';
    for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 256, Math.random() * 120, 2, 2);
    g.fillStyle = '#fff6c8';
    g.beginPath();
    g.arc(196, 52, 17, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1b3b78';
    g.beginPath();
    g.arc(204, 48, 15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e8f2ff';
    g.beginPath();
    g.moveTo(0, 192);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, 150 + Math.sin(x * 0.07) * 12);
    g.lineTo(256, 192);
    g.fill();
  });
  const paneMat = new THREE.MeshBasicMaterial({ map: nightTex });
  const frameMat = m.woodLight;
  const windowAt = (cx: number, cz: number, axis: 'x' | 'z') => {
    const g = new THREE.Group();
    const w = 1.5;
    const h = 1.05;
    const pane = new THREE.Mesh(geo.plane.clone().rotateX(Math.PI / 2), paneMat);
    pane.scale.set(w, h, 1);
    g.add(pane);
    g.add(mk(geo.box, frameMat, [w + 0.2, 0.1, 0.08], [0, h / 2 + 0.05, 0.03]));
    g.add(mk(geo.box, frameMat, [w + 0.2, 0.1, 0.08], [0, -h / 2 - 0.05, 0.03]));
    g.add(mk(geo.box, frameMat, [0.1, h + 0.2, 0.08], [-w / 2 - 0.05, 0, 0.03]));
    g.add(mk(geo.box, frameMat, [0.1, h + 0.2, 0.08], [w / 2 + 0.05, 0, 0.03]));
    g.add(mk(geo.box, frameMat, [0.05, h, 0.06], [0, 0, 0.03]));
    g.add(mk(geo.box, frameMat, [w, 0.05, 0.06], [0, 0, 0.03]));
    g.add(mk(geo.box, m.snow, [w + 0.3, 0.1, 0.22], [0, -h / 2 - 0.14, 0.12]));
    g.add(mk(geo.sphereLow, m.snow, [0.18, 0.09, 0.12], [-0.4, -h / 2 - 0.05, 0.18]));
    g.position.set(cx, 1.45, cz);
    if (axis === 'z') g.rotation.y = Math.PI / 2;
    decor.add(g);
  };
  for (const x of [2.2, 5.6, 9.0]) windowAt(x, 0.03, 'x');
  for (const z of [2.5, 6.0, 9.5]) windowAt(0.03, z, 'z');

  // ---------------------------------------------------------- cheminée
  const fx0 = 12.6;
  const fire = new THREE.Group();
  {
    const stone = m.stone;
    decor.add(mk(geo.box, stone, [0.4, 1.7, 0.16], [fx0 - 0.85, 0.85, 0.08]));
    decor.add(mk(geo.box, stone, [0.4, 1.7, 0.16], [fx0 + 0.85, 0.85, 0.08]));
    decor.add(mk(geo.box, stone, [2.1, 0.35, 0.16], [fx0, 1.55, 0.08]));
    decor.add(mk(geo.box, m.woodDark, [2.4, 0.1, 0.34], [fx0, 1.78, 0.17]));
    decor.add(mk(geo.box, A.std(0x120a08, 1), [1.3, 1.4, 0.06], [fx0, 0.7, 0.02], [0, 0, 0], false));
    decor.add(mk(geo.box, stone, [1.2, 1.1, 0.5], [fx0, 2.9, -0.2]));
    for (const dx of [-0.7, 0, 0.7]) {
      decor.add(mk(geo.coneLow, m.red, [0.1, 0.4, 0.1], [fx0 + dx, 1.52, 0.32], [Math.PI, 0, 0]));
      decor.add(mk(geo.box, m.white, [0.14, 0.07, 0.14], [fx0 + dx, 1.74, 0.32]));
    }
    fire.add(mk(geo.cyl, m.woodDark, [0.07, 0.8, 0.07], [0, 0.1, 0], [0, 0, Math.PI / 2], false));
    const f1 = mk(geo.coneLow, A.glow(0xff7a1a, 2.4), [0.3, 0.65, 0.2], [0, 0.45, 0], [0, 0, 0], false);
    const f2 = mk(geo.coneLow, A.glow(0xffc43a, 2.6), [0.2, 0.45, 0.15], [0.12, 0.38, 0.02], [0, 0, 0], false);
    const f3 = mk(geo.coneLow, A.glow(0xffe28a, 3), [0.12, 0.3, 0.1], [-0.1, 0.3, 0.03], [0, 0, 0], false);
    fire.add(f1, f2, f3);
    fire.position.set(fx0, 0.12, 0.1);
    scene.add(fire);
  }

  // ----------------------------------------------------------- guirlandes
  const bulbCols = [0xff3b3b, 0xffd23a, 0x3bd16b, 0x3b8bff];
  const bulbPts: THREE.Vector3[][] = [[], [], [], []];
  const wireMat = A.std(0x14301c, 0.8);
  const strand = (a: THREE.Vector3, b: THREE.Vector3, sag: number, idx: number) => {
    const pts: THREE.Vector3[] = [];
    const N = 10;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pts.push(new THREE.Vector3(lerp(a.x, b.x, t), lerp(a.y, b.y, t) - sag * Math.sin(Math.PI * t), lerp(a.z, b.z, t)));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.014, 4, false), wireMat);
    decor.add(tube);
    const bulbs = Math.max(4, Math.round(a.distanceTo(b) / 0.32));
    for (let i = 1; i < bulbs; i++) {
      const t = i / bulbs;
      bulbPts[(i + idx) % 4].push(new THREE.Vector3(lerp(a.x, b.x, t), lerp(a.y, b.y, t) - sag * Math.sin(Math.PI * t) - 0.05, lerp(a.z, b.z, t)));
    }
  };
  let sidx = 0;
  for (let x = 0; x < W; x += 2) strand(new THREE.Vector3(x, 2.15, 0.12), new THREE.Vector3(Math.min(W, x + 2), 2.15, 0.12), 0.3, sidx++);
  for (let z = 0; z < H; z += 2) strand(new THREE.Vector3(0.12, 2.15, z), new THREE.Vector3(0.12, 2.15, Math.min(H, z + 2)), 0.3, sidx++);
  for (let z = -0.2; z < H; z += 3) strand(new THREE.Vector3(DOCK_X + 0.05, 1.1, z), new THREE.Vector3(DOCK_X + 0.05, 1.1, Math.min(H + 0.15, z + 3.0)), 0.25, sidx++);
  const bulbMeshes: { mesh: THREE.InstancedMesh; mat: THREE.MeshStandardMaterial; ph: number }[] = [];
  bulbCols.forEach((c, k) => {
    const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.5, roughness: 0.4 });
    const mesh = new THREE.InstancedMesh(geo.sphereLow, mat, Math.max(1, bulbPts[k].length));
    const d = new THREE.Object3D();
    bulbPts[k].forEach((p, i) => {
      d.position.copy(p);
      d.scale.setScalar(0.065);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.count = bulbPts[k].length;
    scene.add(mesh);
    bulbMeshes.push({ mesh, mat, ph: k * 1.6 });
  });

  batchStatic(decor, scene);

  // ------------------------------------------------- traîneau & neige
  const sleigh = new SleighRig(A);
  scene.add(sleigh.root);
  const snow = new Snow(scene, dpr);

  return {
    sleigh,
    snow,
    sun,
    update(dt, time, fx, chill, reducedMotion = false) {
      snow.amount = lerp(snow.amount, chill, Math.min(1, dt * 2.5));
      snow.update(dt, time);
      sleigh.update(dt, time, fx, reducedMotion);
      if (reducedMotion) {
        fireLight.intensity = 14;
        for (const b of bulbMeshes) b.mat.emissiveIntensity = 1.5;
      } else {
        fireLight.intensity = 14 + 5 * Math.sin(time * 11) * Math.sin(time * 7.3) + Math.random() * 2;
        fire.children.forEach((c, i) => {
          if (i === 0) return;
          c.scale.y = (i === 1 ? 0.65 : i === 2 ? 0.45 : 0.3) * (1 + 0.25 * Math.sin(time * (9 + i * 3) + i));
          c.scale.x = (i === 1 ? 0.3 : i === 2 ? 0.2 : 0.12) * (1 + 0.12 * Math.sin(time * (13 + i) + i));
        });
        for (const b of bulbMeshes) b.mat.emissiveIntensity = 1.5 + 1.1 * Math.sin(time * 3.2 + b.ph);
      }
      // la lumière hivernale devient plus froide pendant la rafale
      sun.intensity = lerp(2.3, 1.7, snow.amount);
    },
  };
}
