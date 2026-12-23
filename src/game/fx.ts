// ---------------------------------------------------------------------------
// L'ATELIER DES LUTINS : Effets : particules instanciées (1 draw call / couche) + pop-ups 3D→2D
// ---------------------------------------------------------------------------
import * as THREE from 'three';

export interface EmitOpts {
  g?: number; // gravité
  drag?: number;
  grow?: number; // croissance relative / seconde
  soft?: boolean; // couche semi-transparente (fumée, poussière)
}

const MAX = 900;
const _c = new THREE.Color();
const _d = new THREE.Object3D();

class Layer {
  mesh: THREE.InstancedMesh;
  n = 0;
  px = new Float32Array(MAX);
  py = new Float32Array(MAX);
  pz = new Float32Array(MAX);
  vx = new Float32Array(MAX);
  vy = new Float32Array(MAX);
  vz = new Float32Array(MAX);
  age = new Float32Array(MAX);
  life = new Float32Array(MAX);
  size = new Float32Array(MAX);
  g = new Float32Array(MAX);
  drag = new Float32Array(MAX);
  grow = new Float32Array(MAX);
  cr = new Float32Array(MAX);
  cg = new Float32Array(MAX);
  cb = new Float32Array(MAX);

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: number, o: EmitOpts) {
    if (this.n >= MAX) return;
    const i = this.n++;
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.size[i] = size;
    this.g[i] = o.g ?? 0;
    this.drag[i] = o.drag ?? 0;
    this.grow[i] = o.grow ?? 0;
    _c.setHex(color);
    this.cr[i] = _c.r;
    this.cg[i] = _c.g;
    this.cb[i] = _c.b;
  }

  private move(dst: number, src: number) {
    for (const a of [this.px, this.py, this.pz, this.vx, this.vy, this.vz, this.age, this.life, this.size, this.g, this.drag, this.grow, this.cr, this.cg, this.cb])
      a[dst] = a[src];
  }

  update(dt: number) {
    let i = 0;
    while (i < this.n) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.n--;
        if (i !== this.n) this.move(i, this.n);
        continue;
      }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] *= d;
      this.vz[i] *= d;
      this.vy[i] = this.vy[i] * d - this.g[i] * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      i++;
    }
    const col = this.mesh.instanceColor!;
    for (let k = 0; k < this.n; k++) {
      const f = this.age[k] / this.life[k];
      const s = this.size[k] * (1 + this.grow[k] * this.age[k]) * Math.min(1, (1 - f) * 3);
      _d.position.set(this.px[k], this.py[k], this.pz[k]);
      _d.scale.setScalar(Math.max(0.0001, s));
      _d.updateMatrix();
      this.mesh.setMatrixAt(k, _d.matrix);
      col.setXYZ(k, this.cr[k], this.cg[k], this.cb[k]);
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    col.needsUpdate = true;
  }
}

export class Particles {
  private solid: Layer;
  private soft: Layer;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(0.5, 7, 5);
    this.solid = new Layer(scene, geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.soft = new Layer(scene, geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: number, o: EmitOpts = {}) {
    (o.soft ? this.soft : this.solid).add(x, y, z, vx, vy, vz, life, size, color, o);
  }

  burst(x: number, y: number, z: number, n: number, color: number, speed: number, life: number, size: number, o: EmitOpts & { up?: number } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.emit(x, y, z, Math.cos(a) * s, (o.up ?? 0.6) * (0.5 + Math.random()) * speed * 0.6, Math.sin(a) * s, life * (0.7 + Math.random() * 0.6), size * (0.7 + Math.random() * 0.6), color, o);
    }
  }

  smoke(x: number, y: number, z: number) {
    this.emit(x, y, z, (Math.random() - 0.5) * 0.3, 0.9 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3, 1.2, 0.2, 0x2a2a2f, { soft: true, grow: 1.4, drag: 0.4 });
  }

  puff(x: number, y: number, z: number, color = 0xffffff) {
    this.emit(x, y, z, (Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4, 0.7, 0.16, color, { soft: true, grow: 1.5, drag: 0.5 });
  }

  dust(x: number, y: number, z: number, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.7 + Math.random() * 1.1;
      this.emit(x, y, z, Math.cos(a) * s, 0.4 + Math.random() * 0.8, Math.sin(a) * s, 0.7, 0.17, 0xd9cdb6, { soft: true, grow: 1.6, drag: 2.2, g: -0.3 });
    }
  }

  sparks(x: number, y: number, z: number, n = 10) {
    this.burst(x, y, z, n, 0xffd45a, 2.6, 0.5, 0.05, { up: 1.2, g: 7 });
  }

  snowPoof(x: number, y: number, z: number, n = 6) {
    this.burst(x, y, z, n, 0xeaf6ff, 1, 0.8, 0.12, { soft: true, up: 0.8, g: -0.1, grow: 1 });
  }

  update(dt: number) {
    this.solid.update(dt);
    this.soft.update(dt);
  }
}

// ---------------------------------------------------------------------------
interface PopupItem {
  el: HTMLDivElement;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  ox: number;
  oy: number;
}

/** Pop-ups flottants : position monde projetée en coordonnées écran (DOM) */
export class Popups {
  private list: PopupItem[] = [];
  private v = new THREE.Vector3();
  constructor(private container: HTMLElement) {}

  add(x: number, y: number, z: number, text: string, kind: 'good' | 'bad' | 'info' | 'gold' = 'info') {
    const el = document.createElement('div');
    el.className = `st-popup st-popup-${kind}`;
    el.textContent = text;
    this.container.appendChild(el);
    this.list.push({ el, x, y, z, age: 0, life: kind === 'bad' ? 2.0 : 1.7, ox: (Math.random() - 0.5) * 70, oy: (Math.random() - 0.5) * 26 });
  }

  update(dt: number, camera: THREE.Camera, w: number, h: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.age += dt;
      if (p.age >= p.life) {
        p.el.remove();
        this.list.splice(i, 1);
        continue;
      }
      const f = p.age / p.life;
      this.v.set(p.x, p.y, p.z).project(camera);
      const sx = (this.v.x * 0.5 + 0.5) * w + p.ox;
      const sy = (-this.v.y * 0.5 + 0.5) * h - f * 64 + p.oy;
      const pop = f < 0.12 ? 0.6 + (f / 0.12) * 0.55 : f < 0.22 ? 1.15 - ((f - 0.12) / 0.1) * 0.15 : 1;
      p.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${pop.toFixed(3)})`;
      p.el.style.opacity = String(f > 0.7 ? 1 - (f - 0.7) / 0.3 : 1);
    }
  }

  clear() {
    for (const p of this.list) p.el.remove();
    this.list = [];
  }
}
