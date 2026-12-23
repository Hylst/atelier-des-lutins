// ---------------------------------------------------------------------------
// L'ATELIER DES LUTINS : AssetFactory : géométries & matériaux pré-alloués et partagés
// Toute la modélisation est procédurale (aucun .glb / .png / .mp3).
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { BELT_Y, COLOR_HEX, TUNE, type Col, type ItemState, type PaintColor } from './constants';

type V3 = [number, number, number];

/** Crée un maillage à partir d'une géométrie unitaire partagée + échelle/position/rotation */
export function mk(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], s: V3, p: V3, r: V3 = [0, 0, 0], shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(s[0], s[1], s[2]);
  m.position.set(p[0], p[1], p[2]);
  m.rotation.set(r[0], r[1], r[2]);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Prisme en arc de cercle (quart de tour) pour les tapis courbés */
function arcPrism(rIn: number, rOut: number, y0: number, y1: number, sgn: number, topOnly = false) {
  const N = 14;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const P = (t: number, r: number): [number, number] => [0.5 * sgn - sgn * r * Math.sin(t), -0.5 + r * Math.cos(t)];
  const strip = (rA: number, yA: number, rB: number, yB: number) => {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * (Math.PI / 2);
      const [ax, az] = P(t, rA);
      const [bx, bz] = P(t, rB);
      pos.push(ax, yA, az, bx, yB, bz);
      uv.push(0, t * 0.5, 1, t * 0.5);
    }
    for (let i = 0; i < N; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  strip(rIn, y1, rOut, y1);
  if (!topOnly) {
    strip(rIn, y0, rIn, y1);
    strip(rOut, y0, rOut, y1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class AssetFactory {
  // ------------------------------------------------------------ géométries
  readonly geo = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 20), // rayon 1, hauteur 1
    cylLow: new THREE.CylinderGeometry(1, 1, 1, 8),
    cone: new THREE.ConeGeometry(1, 1, 16),
    coneLow: new THREE.ConeGeometry(1, 1, 7),
    funnel: new THREE.CylinderGeometry(1, 0.5, 1, 20),
    bucket: new THREE.CylinderGeometry(1, 0.7, 1, 16, 1, true),
    sphere: new THREE.SphereGeometry(1, 18, 14),
    sphereLow: new THREE.SphereGeometry(1, 10, 8),
    torus: new THREE.TorusGeometry(1, 0.22, 10, 28),
    torusThin: new THREE.TorusGeometry(1, 0.08, 8, 28),
    beltPlane: new THREE.PlaneGeometry(0.62, 1).rotateX(-Math.PI / 2),
    plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    arcL: this.makeArc(-1),
    arcR: this.makeArc(1),
  };

  private makeArc(sgn: number) {
    return {
      chassis: arcPrism(0.04, 0.96, 0, 0.12, sgn),
      belt: arcPrism(0.19, 0.81, BELT_Y, BELT_Y, sgn, true),
      railIn: arcPrism(0.07, 0.17, 0, 0.2, sgn),
      railOut: arcPrism(0.83, 0.93, 0, 0.2, sgn),
    };
  }

  // ------------------------------------------------------------ matériaux
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  std(color: number, rough = 0.7, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    const key = `${color}|${rough}|${metal}|${JSON.stringify(extra)}`;
    let m = this.cache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
      this.cache.set(key, m);
    }
    return m;
  }
  glow(color: number, intensity = 1.2, rough = 0.5) {
    return this.std(color, rough, 0, { emissive: color, emissiveIntensity: intensity });
  }

  readonly m = {
    woodDark: this.std(0x5b3a22, 0.85),
    woodMid: this.std(0x8b5a33, 0.8),
    woodLight: this.std(0xc79a62, 0.8),
    bark: this.std(0x7a4a24, 0.95),
    wood: this.std(0xd8b27a, 0.8),
    metal: this.std(0xb4bec9, 0.4, 0.5),
    steel: this.std(0x8791a0, 0.45, 0.45),
    steelDark: this.std(0x57616e, 0.5, 0.4),
    gold: this.std(0xe9b824, 0.28, 0.85),
    goldGlow: this.std(0xf5c542, 0.35, 0.7, { emissive: 0x6a4a00, emissiveIntensity: 0.4 }),
    black: this.std(0x15171b, 0.6),
    white: this.std(0xf4f1ea, 0.6),
    cream: this.std(0xf3ead7, 0.7),
    red: this.std(0xd9302f, 0.5),
    redDark: this.std(0x9c1f24, 0.55),
    green: this.std(0x2e8b3d, 0.6),
    greenDark: this.std(0x1a5a2a, 0.7),
    skin: this.std(0xffd6b0, 0.7),
    slate: this.std(0x3c4753, 0.7),
    snow: this.std(0xf2f8ff, 0.9),
    stone: this.std(0x8a8f98, 0.95),
  };

  /** Matériau peint pour un jouet */
  paint(c: Col, natural: number) {
    return c === 'none' ? this.std(natural, 0.65) : this.std(COLOR_HEX[c], 0.42, 0.05);
  }

  // ---------------------------------------------------------- tapis roulant
  readonly beltA = this.makeBelt(false);
  readonly beltB = this.makeBelt(true);
  private makeBelt(frost: boolean) {
    const base = frost ? '#566a7c' : '#3c4753';
    const side = frost ? '#46586a' : '#323c46';
    const map = canvasTex(128, 256, (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 128, 256);
      g.fillStyle = side;
      g.fillRect(0, 0, 10, 256);
      g.fillRect(118, 0, 10, 256);
      g.lineWidth = 14;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = frost ? '#dff4ff' : '#f2c76a';
      for (let k = 0; k < 2; k++) {
        g.beginPath();
        g.moveTo(24, k * 128 + 84);
        g.lineTo(64, k * 128 + 44);
        g.lineTo(104, k * 128 + 84);
        g.stroke();
      }
    });
    const em = canvasTex(128, 256, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 128, 256);
      g.lineWidth = 14;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = frost ? '#9fdcff' : '#ffb347';
      for (let k = 0; k < 2; k++) {
        g.beginPath();
        g.moveTo(24, k * 128 + 84);
        g.lineTo(64, k * 128 + 44);
        g.lineTo(104, k * 128 + 84);
        g.stroke();
      }
    });
    for (const t of [map, em]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
    }
    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: em,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.55,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    return { mat, map, em };
  }
  /** Fait défiler les chevrons (offset UV partagé par tous les tapis) */
  scrollBelts(dt: number) {
    const a = this.beltA;
    const b = this.beltB;
    const da = TUNE.conveyorSpeed * dt;
    a.map.offset.y = a.em.offset.y = (a.map.offset.y - da) % 1;
    b.map.offset.y = b.em.offset.y = (b.map.offset.y - da * TUNE.chillSlow) % 1;
  }

  readonly arcMat = {
    wood: this.cloneDouble(this.m.woodDark),
    gold: this.cloneDouble(this.m.gold),
  };
  private cloneDouble(m: THREE.MeshStandardMaterial) {
    const c = m.clone();
    c.side = THREE.DoubleSide;
    return c;
  }

  // ------------------------------------------------------------ textures
  private giftTex = new Map<Col, THREE.CanvasTexture>();
  giftPaper(c: Col): THREE.MeshStandardMaterial {
    let t = this.giftTex.get(c);
    if (!t) {
      const base = c === 'none' ? '#f3ead7' : '#' + COLOR_HEX[c as PaintColor].toString(16).padStart(6, '0');
      t = canvasTex(64, 64, (g) => {
        g.fillStyle = base;
        g.fillRect(0, 0, 64, 64);
        g.fillStyle = 'rgba(255,255,255,0.38)';
        for (let i = -64; i < 128; i += 16) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i + 8, 0);
          g.lineTo(i + 8 + 64, 64);
          g.lineTo(i + 64, 64);
          g.fill();
        }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      this.giftTex.set(c, t);
    }
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
  }
  private giftMats = new Map<Col, THREE.MeshStandardMaterial>();
  giftMat(c: Col) {
    let m = this.giftMats.get(c);
    if (!m) {
      m = this.giftPaper(c);
      this.giftMats.set(c, m);
    }
    return m;
  }

  private alertTex = new Map<string, THREE.CanvasTexture>();
  alertTexture(kind: 'jam' | 'broken'): THREE.CanvasTexture {
    let t = this.alertTex.get(kind);
    if (!t) {
      t = canvasTex(128, 128, (g) => {
        g.lineJoin = 'round';
        if (kind === 'jam') {
          g.fillStyle = '#ffcf33';
          g.strokeStyle = '#3a2a00';
          g.lineWidth = 8;
          g.beginPath();
          g.moveTo(64, 10);
          g.lineTo(120, 112);
          g.lineTo(8, 112);
          g.closePath();
          g.fill();
          g.stroke();
          g.fillStyle = '#3a2a00';
          g.font = 'bold 76px system-ui, sans-serif';
          g.textAlign = 'center';
          g.fillText('!', 64, 100);
        } else {
          g.fillStyle = '#e23b3b';
          g.strokeStyle = '#fff';
          g.lineWidth = 8;
          g.beginPath();
          g.arc(64, 64, 52, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          // clé à molette
          g.save();
          g.translate(64, 64);
          g.rotate(-Math.PI / 4);
          g.fillStyle = '#fff';
          g.fillRect(-7, -6, 14, 44);
          g.beginPath();
          g.arc(0, -22, 18, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#e23b3b';
          g.fillRect(-7, -44, 14, 22);
          g.restore();
        }
      });
      this.alertTex.set(kind, t);
    }
    return t;
  }

  // ------------------------------------------------------------- jouets
  private protos = new Map<string, THREE.Group>();

  /** Maillage d'un objet (cache de prototypes + clone à géométrie/matériaux partagés) */
  createItem(s: ItemState): THREE.Group {
    const key = `${s.type}|${s.material}|${s.color}|${s.wrapped}`;
    let proto = this.protos.get(key);
    if (!proto) {
      proto = this.buildItem(s);
      this.protos.set(key, proto);
    }
    return proto.clone(true);
  }

  private buildItem(s: ItemState): THREE.Group {
    const g = new THREE.Group();
    const { geo, m } = this;
    const add = (o: THREE.Object3D) => g.add(o);

    if (s.wrapped) {
      const paper = this.giftMat(s.color);
      add(mk(geo.box, paper, [0.36, 0.3, 0.36], [0, 0.15, 0]));
      add(mk(geo.box, m.gold, [0.064, 0.314, 0.376], [0, 0.15, 0]));
      add(mk(geo.box, m.gold, [0.376, 0.314, 0.064], [0, 0.15, 0]));
      // nœud papillon doré (tores)
      const b1 = mk(geo.torus, m.goldGlow, [0.075, 0.075, 0.075], [-0.07, 0.35, 0], [Math.PI / 2, 0.5, 0.35]);
      const b2 = mk(geo.torus, m.goldGlow, [0.075, 0.075, 0.075], [0.07, 0.35, 0], [Math.PI / 2, -0.5, -0.35]);
      b1.scale.z = 0.5;
      b2.scale.z = 0.5;
      add(b1);
      add(b2);
      add(mk(geo.sphere, m.gold, [0.04, 0.04, 0.04], [0, 0.345, 0]));
      return g;
    }

    switch (s.type) {
      case 'raw': {
        if (s.material === 'wood') {
          const log = mk(geo.cyl, [m.bark, m.wood, m.wood], [0.12, 0.34, 0.12], [0, 0.12, 0], [Math.PI / 2, 0, 0.0]);
          add(log);
          add(mk(geo.cyl, m.bark, [0.035, 0.07, 0.035], [0.1, 0.17, 0.02], [0, 0, Math.PI / 2]));
          add(mk(geo.torusThin, m.woodDark, [0.1, 0.1, 0.1], [0, 0.12, -0.05], [0, 0, 0]));
        } else if (s.material === 'fabric') {
          const yarn = this.std(0xe9d8b4, 0.95);
          const band = this.std(0xc9aa72, 0.95);
          add(mk(geo.sphere, yarn, [0.16, 0.16, 0.16], [0, 0.16, 0]));
          add(mk(geo.torusThin, band, [0.162, 0.162, 0.162], [0, 0.16, 0], [Math.PI / 2, 0, 0]));
          add(mk(geo.torusThin, band, [0.162, 0.162, 0.162], [0, 0.16, 0], [0.5, 0, 0.9]));
          add(mk(geo.torusThin, band, [0.162, 0.162, 0.162], [0, 0.16, 0], [-0.6, 0, -0.7]));
          add(mk(geo.torusThin, yarn, [0.05, 0.05, 0.05], [0.14, 0.04, 0.1], [Math.PI / 2, 0, 0]));
        } else {
          const pcb = this.std(0x16a34a, 0.45, 0.1, { emissive: 0x0a6a2a, emissiveIntensity: 0.8 });
          add(mk(geo.box, pcb, [0.34, 0.035, 0.26], [0, 0.03, 0]));
          const chip = this.std(0x15171b, 0.4, 0.3);
          add(mk(geo.box, chip, [0.1, 0.035, 0.1], [-0.06, 0.07, -0.02]));
          add(mk(geo.box, chip, [0.07, 0.03, 0.05], [0.09, 0.065, 0.06]));
          const trace = this.glow(0xb6ffcf, 1.6, 0.4);
          add(mk(geo.box, trace, [0.2, 0.006, 0.012], [0.04, 0.05, -0.09], [0, 0, 0], false));
          add(mk(geo.box, trace, [0.012, 0.006, 0.12], [0.14, 0.05, -0.02], [0, 0, 0], false));
          add(mk(geo.sphereLow, this.glow(0x66e0ff, 2), [0.02, 0.02, 0.02], [0.13, 0.075, 0.09], [0, 0, 0], false));
          for (let i = 0; i < 4; i++) add(mk(geo.box, m.gold, [0.012, 0.03, 0.03], [-0.17, 0.03, -0.08 + i * 0.055]));
        }
        break;
      }
      case 'train': {
        const body = this.paint(s.color, 0xc8a06a);
        add(mk(geo.box, m.steelDark, [0.17, 0.03, 0.36], [0, 0.07, 0]));
        add(mk(geo.cyl, body, [0.075, 0.24, 0.075], [0, 0.17, -0.06], [Math.PI / 2, 0, 0]));
        add(mk(geo.box, body, [0.16, 0.17, 0.13], [0, 0.175, 0.11]));
        add(mk(geo.box, m.steelDark, [0.19, 0.025, 0.16], [0, 0.275, 0.11]));
        add(mk(geo.cyl, m.black, [0.032, 0.09, 0.032], [0, 0.285, -0.12]));
        add(mk(geo.cyl, m.black, [0.045, 0.02, 0.045], [0, 0.335, -0.12]));
        add(mk(geo.sphereLow, this.glow(0xffe08a, 1.5), [0.03, 0.03, 0.03], [0, 0.17, -0.185], [0, 0, 0], false));
        for (const sx of [-1, 1])
          for (const z of [-0.09, 0.1]) {
            add(mk(geo.cyl, m.black, [0.048, 0.03, 0.048], [sx * 0.098, 0.05, z], [0, 0, Math.PI / 2]));
            add(mk(geo.cyl, m.gold, [0.02, 0.034, 0.02], [sx * 0.1, 0.05, z], [0, 0, Math.PI / 2], false));
          }
        break;
      }
      case 'bear': {
        const fur = this.paint(s.color, 0xc08a52);
        const light = s.color === 'none' ? this.std(0xe8cfa8, 0.9) : this.paint(s.color, 0xe8cfa8);
        add(mk(geo.sphere, fur, [0.125, 0.135, 0.115], [0, 0.14, 0]));
        add(mk(geo.sphere, light, [0.075, 0.085, 0.05], [0, 0.13, -0.085]));
        add(mk(geo.sphere, fur, [0.1, 0.095, 0.095], [0, 0.31, -0.01]));
        add(mk(geo.sphere, fur, [0.038, 0.038, 0.03], [-0.075, 0.385, -0.01]));
        add(mk(geo.sphere, fur, [0.038, 0.038, 0.03], [0.075, 0.385, -0.01]));
        add(mk(geo.sphere, light, [0.045, 0.04, 0.035], [0, 0.29, -0.095]));
        add(mk(geo.sphereLow, m.black, [0.016, 0.014, 0.014], [0, 0.305, -0.127]));
        add(mk(geo.sphereLow, m.black, [0.014, 0.014, 0.014], [-0.04, 0.335, -0.095]));
        add(mk(geo.sphereLow, m.black, [0.014, 0.014, 0.014], [0.04, 0.335, -0.095]));
        add(mk(geo.sphere, fur, [0.04, 0.06, 0.04], [-0.14, 0.17, -0.02], [0, 0, 0.5]));
        add(mk(geo.sphere, fur, [0.04, 0.06, 0.04], [0.14, 0.17, -0.02], [0, 0, -0.5]));
        add(mk(geo.sphere, fur, [0.055, 0.05, 0.065], [-0.07, 0.04, -0.05]));
        add(mk(geo.sphere, fur, [0.055, 0.05, 0.065], [0.07, 0.04, -0.05]));
        add(mk(geo.torusThin, m.red, [0.06, 0.06, 0.06], [0, 0.235, -0.01], [Math.PI / 2, 0, 0]));
        break;
      }
      case 'console': {
        const shell = this.paint(s.color, 0xdcdfe4);
        add(mk(geo.box, shell, [0.31, 0.045, 0.19], [0, 0.04, 0]));
        add(mk(geo.box, m.black, [0.17, 0.006, 0.12], [0, 0.065, 0], [0, 0, 0], false));
        add(mk(geo.box, this.std(0x3aa0ff, 0.3, 0, { emissive: 0x3aa0ff, emissiveIntensity: 1.6 }), [0.145, 0.006, 0.095], [0, 0.0685, 0], [0, 0, 0], false));
        add(mk(geo.box, m.steelDark, [0.045, 0.01, 0.014], [-0.115, 0.066, 0.0]));
        add(mk(geo.box, m.steelDark, [0.014, 0.01, 0.045], [-0.115, 0.066, 0.0]));
        add(mk(geo.sphereLow, m.red, [0.016, 0.01, 0.016], [0.115, 0.066, 0.015]));
        add(mk(geo.sphereLow, this.std(0xffd23a), [0.016, 0.01, 0.016], [0.095, 0.066, -0.015]));
        add(mk(geo.sphereLow, this.std(0x38c76a), [0.016, 0.01, 0.016], [0.135, 0.066, -0.015]));
        add(mk(geo.box, m.steelDark, [0.06, 0.012, 0.016], [-0.1, 0.066, 0.07]));
        add(mk(geo.box, m.steelDark, [0.06, 0.012, 0.016], [0.1, 0.066, 0.07]));
        break;
      }
    }
    return g;
  }

  /** Remplace tous les matériaux par un matériau "fantôme" (aperçu de construction) */
  ghostify(root: THREE.Object3D, ok: boolean) {
    const mat = ok ? this.ghostOk : this.ghostBad;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.material = mat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
      } else if ((o as THREE.Sprite).isSprite) {
        o.visible = false;
      }
    });
  }
  readonly ghostOk = new THREE.MeshBasicMaterial({ color: 0x6dffa0, transparent: true, opacity: 0.5, depthWrite: false });
  readonly ghostBad = new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: 0.5, depthWrite: false });
}
