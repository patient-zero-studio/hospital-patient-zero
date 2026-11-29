import * as THREE from 'three';
import type { CollisionBox, MapData } from './MapBuilder';
import { MonsterAI, Listener } from './MonsterAI';
import { sound } from '../audio/SoundSystem';
import { GameItem } from '../types';
import type { SiteAction, SitePlayer } from './SiteB';

/**
 * 🍼 CHAPITRE 13 — LA MATERNITÉ
 * The abandoned maternity ward, on the top floor. Faded wallpaper, rows of
 * empty cribs, mobiles that still turn on their own. Find the 4 birth
 * bracelets, then get out through the nursery's double doors.
 * « La Berceuse » walks the ward, humming. She hunts by ear and by sight.
 *  - 🎵 Music boxes: wind one up [E] and she goes to rock that crib while it plays.
 *  - 😢 Some cribs are not empty: walk past them standing up and the baby cries.
 *  - 🚨 With the 4th bracelet, the lights turn red and she runs.
 */
const OX = -1800;
const OZ = 1800;
const CELL = 2;
const H = 3.2;
const MAP = [
  '########################',
  '#c.c.c.#........#c.c.c.#',
  '#......#..M..P..#......#',
  '#c.c.M.#........#.M.c.c#',
  '#......####..####......#',
  '##..####..........####.#',
  '#......................#',
  '#..P.......cc.......P..#',
  '#..........M.c.........#',
  '#####.####......####.###',
  '#.......#........#.....#',
  '#.c.c.c.#..P..P..#.c.c.#',
  '#.......#........#.....#',
  '#.c.M.c.###....###.c.M.#',
  '#.......#........#.....#',
  '###..####........####..#',
  '#..........XX..........#',
  '########################',
];
const GX = MAP[0].length;
const GZ = MAP.length;
export const BRACELET_IDS = ['mat-br-1', 'mat-br-2', 'mat-br-3', 'mat-br-4'];

type Mode = 'roam' | 'listen' | 'chase' | 'search' | 'rock';

export interface MaternityNet {
  m: number;
  /** music boxes already used (bit mask) */
  u: number;
  /** music box playing (-1 none) */
  p: number;
  f: number;
  r: boolean;
}

interface MusicBox {
  pos: THREE.Vector3;
  mobile: THREE.Group;
  used: boolean;
}
interface Crib {
  pos: THREE.Vector3;
  baby: boolean;
  cd: number;
}

export class Maternity {
  public readonly start = new THREE.Vector3(0, 1.72, 0);
  /** facing north, toward the nursery */
  public readonly startYaw = 0;
  public stalker: MonsterAI | null = null;
  public noteDrops: { item: GameItem; pos: THREE.Vector3 }[] = [];
  public flash = 0;
  public uv = false;
  public guest = false;
  public ending: 'MATERNITE' | null = null;
  /** bracelets found (set by the engine from the documents picked up) */
  public found = 0;

  private root = new THREE.Group();
  private boxes: CollisionBox[] = [];
  private blocked = new Uint8Array(GX * GZ);
  private disposables: { dispose: () => void }[] = [];
  private exit = new THREE.Vector3();
  private exitMat!: THREE.MeshStandardMaterial;
  private lamps: { light: THREE.PointLight; base: number; t: number }[] = [];
  private music: MusicBox[] = [];
  private cribs: Crib[] = [];
  private playing = -1;
  private playT = 0;
  private tuneCd = 0;
  private mode: Mode = 'roam';
  private goal = new THREE.Vector3();
  private path: THREE.Vector3[] = [];
  private pathT = 0;
  private modeT = 0;
  private lostT = 0;
  private humCd = 4;
  private rage = false;
  private lastFound = 0;
  private tipCry = false;
  private tipBox = false;
  private nest = new THREE.Vector3();

  constructor(
    private map: MapData,
    private scene: THREE.Scene,
    private difficulty: number,
    private lowEnd: boolean,
    private toast: (msg: string) => void,
    seed: number
  ) {
    this.start.copy(this.w(11.5, 15, 1.72));
    this.build(seed);
    this.makeNotes();
    if (difficulty >= 2) this.spawnSinger();
  }

  // ---------------------------------------------------------------------
  // Grid helpers
  // ---------------------------------------------------------------------
  private w(gx: number, gz: number, y = 0) {
    return new THREE.Vector3(OX + (gx - GX / 2 + 0.5) * CELL, y, OZ + (gz - GZ / 2 + 0.5) * CELL);
  }
  private cellOf(p: THREE.Vector3): [number, number] {
    return [Math.floor((p.x - OX) / CELL + GX / 2), Math.floor((p.z - OZ) / CELL + GZ / 2)];
  }
  private isFloor(gx: number, gz: number) {
    return gx >= 0 && gz >= 0 && gx < GX && gz < GZ && !this.blocked[gz * GX + gx];
  }
  private los(a: THREE.Vector3, b: THREE.Vector3) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.ceil(d / 0.5);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const [gx, gz] = this.cellOf(new THREE.Vector3(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t));
      const ch = MAP[gz]?.[gx];
      if (ch === '#' || ch === undefined) return false;
    }
    return true;
  }
  private findPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    const [sx, sz] = this.cellOf(from);
    let [tx, tz] = this.cellOf(to);
    // a crib is not walkable: aim for a free cell next to it
    if (!this.isFloor(tx, tz)) {
      const near = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]) => [tx + dx, tz + dz]).find(([x, z]) => this.isFloor(x, z));
      if (!near) return [to.clone().setY(0)];
      [tx, tz] = near;
    }
    if (!this.isFloor(sx, sz)) return [to.clone().setY(0)];
    const start = sz * GX + sx;
    const goal = tz * GX + tx;
    const prev = new Int32Array(GX * GZ).fill(-1);
    prev[start] = start;
    const q = [start];
    while (q.length) {
      const c = q.shift()!;
      if (c === goal) break;
      const x = c % GX;
      const z = Math.floor(c / GX);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const nz = z + dz;
        if (!this.isFloor(nx, nz)) continue;
        const n = nz * GX + nx;
        if (prev[n] !== -1) continue;
        prev[n] = c;
        q.push(n);
      }
    }
    if (prev[goal] === -1) return [];
    const out: THREE.Vector3[] = [];
    for (let c = goal; c !== start; c = prev[c]) out.push(this.w(c % GX, Math.floor(c / GX)));
    out.reverse();
    return out;
  }

  // ---------------------------------------------------------------------
  // Building the ward
  // ---------------------------------------------------------------------
  private t<T extends { dispose: () => void }>(o: T) {
    this.disposables.push(o);
    return o;
  }
  private mat(color: number, opts: THREE.MeshStandardMaterialParameters = {}) {
    return this.t(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }));
  }
  private mesh(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.root) {
    const o = new THREE.Mesh(this.t(geo), m);
    o.position.set(x, y, z);
    o.castShadow = !this.lowEnd;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  private box(x0: number, z0: number, x1: number, z1: number, h = H) {
    this.boxes.push({ min: new THREE.Vector3(x0, 0, z0), max: new THREE.Vector3(x1, h, z1) });
  }

  /** faded nursery wallpaper: pastel stripes, little ducks, damp stains */
  private paperTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#c9b7a6';
    x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? '#b8c4c9' : '#d6b8b8';
      x.fillRect(i * 16, 0, 8, 128);
    }
    x.fillStyle = 'rgba(230,200,90,0.55)';
    for (let i = 0; i < 4; i++) {
      const dx = 16 + (i % 2) * 64;
      const dy = 24 + Math.floor(i / 2) * 64;
      x.beginPath();
      x.ellipse(dx, dy, 7, 5, 0, 0, Math.PI * 2);
      x.arc(dx + 6, dy - 6, 4, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = 'rgba(70,50,30,0.22)';
    for (let i = 0; i < 5; i++) {
      x.beginPath();
      x.ellipse(Math.random() * 128, 100 + Math.random() * 28, 8 + Math.random() * 14, 18 + Math.random() * 20, 0, 0, Math.PI * 2);
      x.fill();
    }
    const tex = this.t(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private build(seed: number) {
    const W = GX * CELL;
    const D = GZ * CELL;
    const floor = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x5a4a40, { roughness: 0.7 }), OX, 0, OZ);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    const ceil = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x8a807a), OX, H, OZ);
    ceil.rotation.x = Math.PI / 2;
    ceil.castShadow = false;

    const walls: THREE.Vector3[] = [];
    const cribs: THREE.Vector3[] = [];
    const prams: THREE.Vector3[] = [];
    const exit: THREE.Vector3[] = [];
    for (let gz = 0; gz < GZ; gz++) {
      for (let gx = 0; gx < GX; gx++) {
        const ch = MAP[gz][gx];
        const p = this.w(gx, gz);
        if (ch === '#') {
          walls.push(p);
          this.blocked[gz * GX + gx] = 1;
          this.box(p.x - 1, p.z - 1, p.x + 1, p.z + 1);
        } else if (ch === 'c' || ch === 'M') {
          cribs.push(p);
          this.blocked[gz * GX + gx] = 1;
          if (ch === 'M') this.music.push({ pos: p, mobile: new THREE.Group(), used: false });
        } else if (ch === 'P') {
          prams.push(p);
          this.blocked[gz * GX + gx] = 1;
        }
        else if (ch === 'X') exit.push(p);
      }
    }
    const paper = this.paperTex();
    paper.repeat.set(1, 1.5);
    const wi = new THREE.InstancedMesh(this.t(new THREE.BoxGeometry(CELL, H, CELL)), this.mat(0xffffff, { map: paper }), walls.length);
    walls.forEach((p, i) => wi.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, H / 2, p.z)));
    wi.castShadow = !this.lowEnd;
    wi.receiveShadow = true;
    this.root.add(wi);

    // Cribs: white painted wood, bars all around, a little mattress
    const wood = this.mat(0xe8e0d4, { roughness: 0.7 });
    const mattress = this.mat(0xa8c0d0, { roughness: 0.95 });
    const barG = this.t(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 5));
    const bars: THREE.Matrix4[] = [];
    let rnd = Math.floor(seed * 1e6) || 7;
    const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    for (const p of cribs) {
      this.mesh(new THREE.BoxGeometry(1.3, 0.06, 0.8), wood, p.x, 0.5, p.z);
      this.mesh(new THREE.BoxGeometry(1.2, 0.08, 0.7), mattress, p.x, 0.56, p.z);
      for (const sx of [-0.64, 0.64]) for (const sz of [-0.38, 0.38]) this.mesh(new THREE.BoxGeometry(0.05, 1.05, 0.05), wood, p.x + sx, 0.52, p.z + sz);
      for (const sz of [-0.38, 0.38]) this.mesh(new THREE.BoxGeometry(1.3, 0.04, 0.04), wood, p.x, 1.0, p.z + sz);
      for (let i = 0; i < 9; i++) for (const sz of [-0.38, 0.38]) bars.push(new THREE.Matrix4().makeTranslation(p.x - 0.56 + i * 0.14, 0.75, p.z + sz));
      this.box(p.x - 0.68, p.z - 0.42, p.x + 0.68, p.z + 0.42, 1.05);
      const isBox = this.music.some((m) => m.pos === p);
      // some cribs aren't empty… (never the music-box ones)
      this.cribs.push({ pos: p, baby: !isBox && rand() < 0.28, cd: 0 });
    }
    const bi = new THREE.InstancedMesh(barG, wood, bars.length);
    bars.forEach((m, i) => bi.setMatrixAt(i, m));
    this.root.add(bi);
    // a little blanket bump in the "full" cribs
    const blanket = this.mat(0xd8a8b8, { roughness: 0.95 });
    for (const c of this.cribs) if (c.baby) this.mesh(new THREE.SphereGeometry(0.2, 10, 8), blanket, c.pos.x + 0.2, 0.64, c.pos.z).scale.set(1.4, 0.5, 1);

    // Mobiles over the music-box cribs: a ring of little hanging stars and moons
    const gold = this.mat(0xd8b860, { metalness: 0.6, roughness: 0.4, emissive: 0x3a2a08 });
    const toy = [this.mat(0xf0d070), this.mat(0x9ac8f0), this.mat(0xf0a0c0)];
    for (const m of this.music) {
      m.mobile.position.set(m.pos.x, 2.1, m.pos.z);
      this.root.add(m.mobile);
      this.mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.1, 4), gold, 0, 0.55, 0, m.mobile);
      this.mesh(new THREE.TorusGeometry(0.32, 0.012, 6, 24), gold, 0, 0, 0, m.mobile).rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        this.mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 3), gold, Math.cos(a) * 0.32, -0.15, Math.sin(a) * 0.32, m.mobile);
        const shape = i % 2 ? new THREE.SphereGeometry(0.06, 8, 6) : new THREE.OctahedronGeometry(0.07);
        this.mesh(shape, toy[i % 3], Math.cos(a) * 0.32, -0.33, Math.sin(a) * 0.32, m.mobile);
      }
      // the music box itself, on the mattress
      this.mesh(new THREE.BoxGeometry(0.18, 0.12, 0.14), this.mat(0x7a3a4a, { roughness: 0.5 }), m.pos.x - 0.35, 0.66, m.pos.z);
      this.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5), gold, m.pos.x - 0.25, 0.68, m.pos.z).rotation.z = Math.PI / 2;
    }

    // Old prams, rusty, hood up
    const rust = this.mat(0x4a3a34, { metalness: 0.5, roughness: 0.6 });
    const hood = this.mat(0x2a2a3a, { roughness: 0.9, side: THREE.DoubleSide });
    for (const p of prams) {
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = rand() * Math.PI * 2;
      this.root.add(g);
      this.mesh(new THREE.BoxGeometry(0.5, 0.35, 0.85), hood, 0, 0.62, 0, g);
      const hd = this.mesh(new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hood, 0, 0.78, -0.28, g);
      hd.rotation.x = -0.6;
      for (const sx of [-0.26, 0.26]) for (const sz of [-0.32, 0.32]) {
        const wh = this.mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 16), rust, sx, 0.15, sz, g);
        wh.rotation.y = Math.PI / 2;
      }
      this.mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 5), rust, 0, 0.95, 0.5, g).rotation.x = 0.8;
      this.box(p.x - 0.45, p.z - 0.45, p.x + 0.45, p.z + 0.45, 1.0);
    }

    // The nursery's double doors (south): a red EXIT sign that lights up when you can leave
    const ec = exit.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, exit.length));
    this.exit.copy(ec);
    const doorZ = ec.z + CELL / 2 - 0.05;
    const doorMat = this.mat(0xb0a898, { roughness: 0.6 });
    for (const sx of [-0.55, 0.55]) {
      this.mesh(new THREE.BoxGeometry(1.05, 2.4, 0.08), doorMat, ec.x + sx, 1.2, doorZ);
      this.mesh(new THREE.BoxGeometry(0.4, 0.5, 0.02), this.mat(0x203040, { roughness: 0.2, metalness: 0.3 }), ec.x + sx, 1.7, doorZ - 0.05);
    }
    this.exitMat = this.mat(0x200808, { emissive: 0x30ff60, emissiveIntensity: 0 });
    this.mesh(new THREE.BoxGeometry(0.6, 0.22, 0.06), this.exitMat, ec.x, 2.65, doorZ - 0.03);

    // Night-lights: weak, warm, some of them dying
    const spots: [number, number][] = [
      [3, 2],
      [12, 2],
      [20, 2],
      [6, 7],
      [17, 7],
      [4, 11],
      [12, 12],
      [20, 11],
      [5, 16],
      [18, 16],
    ];
    for (const [gx, gz] of spots) {
      const p = this.w(gx, gz);
      const bulb = this.mesh(new THREE.SphereGeometry(0.08, 8, 6), this.mat(0x302010, { emissive: 0xffc890, emissiveIntensity: 2 }), p.x, H - 0.25, p.z);
      bulb.castShadow = false;
      const base = 2.6;
      const l = new THREE.PointLight(0xffc0a0, base, 8, 1.8);
      l.position.set(p.x, H - 0.4, p.z);
      this.root.add(l);
      this.lamps.push({ light: l, base, t: Math.random() * 5 });
    }

    this.scene.add(this.root);
    this.map.collisionBoxes.push(...this.boxes);
    this.nest.copy(this.w(10, 6));
  }

  private makeNotes() {
    const note = (id: string, name: string, description: string, lore: string, gx: number, gz: number) => ({
      item: { id, name, type: 'note' as const, description, lore, icon: 'FileText' },
      pos: this.w(gx, gz, 0.02),
    });
    this.noteDrops = [
      note('mat-br-1', 'Bracelet de naissance — Léo', 'Un petit bracelet en plastique, avec un nom écrit au feutre.', '« LÉO — né le 2 novembre 1987, 3,2 kg. Mère : C. Valentin. » Au dos, quelqu\'un a ajouté : « transféré au service du Dr Moreau ».', 2, 2),
      note('mat-br-2', 'Bracelet de naissance — Inès', 'Un bracelet rose, coupé net.', '« INÈS — née le 2 novembre 1987. » Le bracelet a été coupé aux ciseaux. On ne coupe pas un bracelet de naissance : on le garde.', 22, 1),
      note('mat-br-3', 'Bracelet de naissance — Sans nom', 'Un bracelet sans prénom, juste un numéro.', '« ENFANT N° 0 — né le 3 novembre 1987, 0 h 01. Ne pas remettre à la mère. » Le Patient Zéro avait donc un berceau, ici.', 1, 12),
      note('mat-br-4', 'Bracelet de la mère', 'Un bracelet d\'adulte, usé, encore fermé.', '« C. VALENTIN — chambre 4. » Elle n\'est jamais sortie de la maternité. Elle cherche encore son enfant, berceau après berceau, en chantant la même berceuse. Si elle vous trouve… elle ne verra pas la différence.', 22, 13),
    ];
  }

  public supplyDrops(): { item: GameItem; pos: THREE.Vector3 }[] {
    return [
      { item: { id: 'd13-battery-1', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(9, 6, 0.02) },
      { item: { id: 'd13-battery-2', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(12, 11, 0.02) },
      { item: { id: 'd13-food-1', name: 'Barre de céréales', type: 'food', description: 'Redonne 40 points d\'endurance.', icon: 'Cookie' }, pos: this.w(19, 14, 0.02) },
    ];
  }

  public freeSpots(n: number): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (let tries = 0; tries < n * 30 && out.length < n; tries++) {
      const gx = Math.floor(Math.random() * GX);
      const gz = Math.floor(Math.random() * GZ);
      if (!this.isFloor(gx, gz) || MAP[gz][gx] !== '.') continue;
      const p = this.w(gx, gz);
      if (out.every((o) => o.distanceToSquared(p) > 6)) out.push(p);
    }
    return out;
  }

  // ---------------------------------------------------------------------
  // La Berceuse
  // ---------------------------------------------------------------------
  private spawnSinger() {
    const m = new MonsterAI(this.nest.clone(), this.map.navNodes, [], this.map.doors, () => {}, 0);
    m.setFixedLook({ skin: '#cdb8b0', eyes: '#1a0808', gown: '#d8c8c0', outfit: '' }, 1.14);
    if (this.lowEnd) m.mesh.traverse((o) => (o.castShadow = false));
    this.stalker = m;
    this.scene.add(m.mesh);
    this.pickRoam();
  }

  private pickRoam() {
    // she walks from crib to crib, checking them
    const c = this.cribs[Math.floor(Math.random() * this.cribs.length)];
    this.goTo(c ? c.pos : this.nest, 'roam');
  }
  private goTo(p: THREE.Vector3, mode: Mode) {
    this.mode = mode;
    this.goal.copy(p).setY(0);
    this.path = this.stalker ? this.findPath(this.stalker.position, this.goal) : [];
    this.pathT = 0.6;
  }

  private sees(pl: SitePlayer) {
    const s = this.stalker!;
    if (pl.dead) return false;
    const dx = pl.pos.x - s.position.x;
    const dz = pl.pos.z - s.position.z;
    const d = Math.hypot(dx, dz);
    // a lit lamp is seen from far; crouched in the dark, only up close
    const range = (pl.flashlight ? 15 : pl.crouch ? 4 : 8) * (this.rage ? 1.4 : 1);
    if (d > range) return false;
    if (d > 2.2) {
      const f = new THREE.Vector3(Math.sin(s.mesh.rotation.y), 0, Math.cos(s.mesh.rotation.y));
      if ((dx * f.x + dz * f.z) / d < 0.35) return false;
    }
    return this.los(s.position, pl.pos);
  }

  public toggleUV() {
    return false;
  }

  public hear(origin: THREE.Vector3, loudness: number) {
    const s = this.stalker;
    if (!s || this.mode === 'chase' || this.mode === 'rock') return;
    const d = Math.hypot(origin.x - s.position.x, origin.z - s.position.z);
    if (d < loudness * 1.1) {
      this.goTo(origin, 'listen');
      this.modeT = 10;
    }
  }

  private nearBox(p: THREE.Vector3) {
    let best = -1;
    let bd = 2.2;
    this.music.forEach((m, i) => {
      const d = Math.hypot(m.pos.x - p.x, m.pos.z - p.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  public hint(p: THREE.Vector3): string | null {
    if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 2.6)
      return this.found >= BRACELET_IDS.length ? '[E] Pousser les portes et sortir de la maternité' : `Les portes sont verrouillées… il manque des bracelets (${this.found}/${BRACELET_IDS.length})`;
    const b = this.nearBox(p);
    if (b >= 0) {
      if (this.music[b].used) return 'La boîte à musique est cassée : le ressort a lâché.';
      if (this.playing >= 0) return 'Une autre boîte à musique joue déjà…';
      return '[E] Remonter la boîte à musique (elle viendra bercer ce berceau)';
    }
    return null;
  }

  public interact(p: THREE.Vector3, _who = 0): SiteAction | null {
    if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 2.6) {
      if (this.found < BRACELET_IDS.length) return { msg: `Les portes de la nurserie sont verrouillées. Il faut les 4 bracelets de naissance (${this.found}/${BRACELET_IDS.length}).` };
      this.ending = 'MATERNITE';
      return { ending: 'MATERNITE' } as SiteAction;
    }
    const b = this.nearBox(p);
    if (b >= 0) {
      const m = this.music[b];
      if (m.used || this.playing >= 0) return null;
      m.used = true;
      this.playing = b;
      this.playT = this.rage ? 12 : 20;
      this.tuneCd = 0;
      if (this.stalker) {
        this.goTo(m.pos, 'rock');
        this.modeT = 60;
      }
      const left = this.music.filter((x) => !x.used).length;
      return { msg: `🎵 La boîte à musique joue une berceuse… Elle va venir la bercer. Profitez-en ! (${left} boîte${left > 1 ? 's' : ''} encore intacte${left > 1 ? 's' : ''})` };
    }
    return null;
  }

  public objective(): string {
    if (this.found >= BRACELET_IDS.length) return '🚨 Les 4 bracelets sont là. Fuyez par les portes de la nurserie (au sud) !';
    return `Retrouvez les bracelets de naissance : ${this.found}/${BRACELET_IDS.length}${this.stalker ? ' · les boîtes à musique [E] l\'attirent' : ''}`;
  }

  public update(delta: number, pls: SitePlayer[], listener: Listener, onCatch: (i: number) => void, onRelease: () => void) {
    if (this.found !== this.lastFound) {
      this.lastFound = this.found;
      if (this.found >= BRACELET_IDS.length && !this.rage) {
        this.rage = true;
        this.toast('🚨 La berceuse s\'arrête net. Les veilleuses deviennent rouges… Elle sait que vous avez le bracelet de sa mère. COUREZ vers les portes du sud !');
        sound.playMonsterChaseRoar();
        if (this.stalker) {
          this.goTo(pls.find((x) => !x.dead)?.pos ?? this.nest, 'chase');
          this.lostT = 0;
          onRelease();
        }
      }
    }
    const alive = pls.filter((x) => !x.dead);
    this.visuals(delta, alive);
    this.cryingCribs(alive);
    const s = this.stalker;
    if (!s || !alive.length) return;
    const dist = (x: SitePlayer) => Math.hypot(x.pos.x - s.position.x, x.pos.z - s.position.z);
    const pl = alive.slice().sort((a, b) => dist(a) - dist(b))[0];

    // she hums her lullaby, so you know where she is
    this.humCd -= delta;
    if (this.humCd <= 0 && this.mode !== 'chase') {
      this.humCd = 7 + Math.random() * 5;
      sound.playMusicBox(dist(pl) + 3, 0, true);
    }

    // sight
    const seen = alive.find((x) => this.sees(x));
    if (seen && (this.mode !== 'rock' || dist(seen) < 3)) {
      if (this.mode !== 'chase') {
        sound.playMonsterChaseRoar();
        this.toast(this.rage ? '🍼 Elle vous a vu !' : '🍼 « Mon bébé… ? » Elle vous a vu ! Cassez la ligne de vue, cachez-vous.');
        onRelease();
      }
      this.mode = 'chase';
      this.lostT = 0;
      this.goal.copy(seen.pos).setY(0);
    }

    this.modeT -= delta;
    switch (this.mode) {
      case 'chase':
        if (!seen) {
          this.lostT += delta;
          if (this.lostT > (this.rage ? 9 : 4)) {
            this.goTo(this.goal, 'search');
            this.modeT = 8;
          }
        }
        break;
      case 'rock':
        if (this.playing < 0) this.pickRoam();
        break;
      case 'listen':
      case 'search':
        if (this.modeT <= 0 || (!this.path.length && Math.hypot(this.goal.x - s.position.x, this.goal.z - s.position.z) < 1.2)) this.pickRoam();
        break;
      case 'roam':
        if (this.rage) this.goTo(pl.pos, 'search');
        else if (!this.path.length) this.pickRoam();
        break;
    }

    // walk
    const rockHere = this.mode === 'rock' && this.playing >= 0 && Math.hypot(this.music[this.playing].pos.x - s.position.x, this.music[this.playing].pos.z - s.position.z) < 2.5;
    if (rockHere) {
      // rocking the crib: she sways on the spot, back turned
      s.mesh.rotation.z = Math.sin(performance.now() * 0.003) * 0.08;
      return;
    }
    s.mesh.rotation.z = 0;
    const base = [2.4, 2.4, 2.8, 3.3, 3.8, 4.2][this.difficulty] ?? 3;
    const sp = this.mode === 'chase' ? base * (this.rage ? 1.55 : 1.35) : this.mode === 'rock' ? base * 1.3 : this.mode === 'listen' ? base * 1.1 : base * 0.6;
    this.pathT -= delta;
    if (this.pathT <= 0) {
      this.pathT = this.mode === 'chase' ? 0.35 : 1.2;
      const to = this.mode === 'chase' ? this.goal : this.mode === 'rock' && this.playing >= 0 ? this.music[this.playing].pos : this.goal;
      this.path = this.findPath(s.position, to);
    }
    while (this.path.length && Math.hypot(this.path[0].x - s.position.x, this.path[0].z - s.position.z) < 0.5) this.path.shift();
    const target = this.path[0] ?? (this.mode === 'chase' ? this.goal : null);
    if (target) s.driveToward(target, sp, delta, [], listener, this.mode === 'chase');
    pls.forEach((x, i) => {
      if (!x.dead && s.state !== 'STUNNED' && dist(x) < 1.15) onCatch(i);
    });
  }

  /** a baby wakes up and cries when you walk past standing (crouching is fine) */
  private cryingCribs(alive: SitePlayer[]) {
    const now = performance.now() / 1000;
    for (const c of this.cribs) {
      if (!c.baby || now < c.cd) continue;
      const who = alive.find((x) => !x.crouch && Math.hypot(x.pos.x - c.pos.x, x.pos.z - c.pos.z) < 1.9);
      if (!who) continue;
      c.cd = now + 14;
      sound.playBabyCry(Math.hypot(who.pos.x - c.pos.x, who.pos.z - c.pos.z));
      this.hear(c.pos, 22);
      if (!this.tipCry) {
        this.tipCry = true;
        this.toast('😢 Un bébé se met à pleurer dans son berceau… Elle arrive ! Passez accroupi [C] près des berceaux avec une couverture.');
      }
    }
    // the first time you come near a music box
    if (!this.tipBox && this.stalker) {
      const b = alive.find((x) => this.nearBox(x.pos) >= 0);
      if (b) {
        this.tipBox = true;
        this.toast('🎵 Une boîte à musique. Remontée [E], elle jouera une berceuse… et la Berceuse viendra la bercer. Une seule fois par boîte.');
      }
    }
  }

  public mirror(delta: number) {
    this.visuals(delta, []);
  }

  private visuals(delta: number, alive: SitePlayer[]) {
    const ready = this.found >= BRACELET_IDS.length;
    this.exitMat.emissiveIntensity = ready ? 1.6 + Math.sin(performance.now() * 0.006) * 0.6 : 0;
    // the music box plays its tune, the mobile turns
    if (this.playing >= 0) {
      const m = this.music[this.playing];
      m.mobile.rotation.y += delta * 0.9;
      this.tuneCd -= delta;
      if (this.tuneCd <= 0) {
        this.tuneCd = 2.6;
        const d = alive.length ? Math.min(...alive.map((x) => Math.hypot(x.pos.x - m.pos.x, x.pos.z - m.pos.z))) : 6;
        sound.playMusicBox(d, 0, false);
      }
      if (!this.guest) {
        this.playT -= delta;
        if (this.playT <= 0) {
          this.playing = -1;
          this.toast('🎵 La boîte à musique ralentit… et s\'arrête. Elle relève la tête.');
        }
      }
    }
    // night-lights: they die and come back; red once she's furious
    for (const l of this.lamps) {
      l.t -= delta;
      if (l.t <= 0) l.t = Math.random() < 0.12 ? 0.1 + Math.random() * 0.2 : 2 + Math.random() * 5;
      const off = l.t < 0.25 && Math.random() < 0.6;
      l.light.color.setHex(this.rage ? 0xff2a1a : 0xffc0a0);
      l.light.intensity = off ? 0.2 : this.rage ? l.base * (0.9 + Math.sin(performance.now() * 0.004) * 0.3) : l.base;
    }
  }

  public netState(): MaternityNet {
    const modes: Mode[] = ['roam', 'listen', 'chase', 'search', 'rock'];
    return { m: modes.indexOf(this.mode), u: this.music.reduce((a, m, i) => a | (m.used ? 1 << i : 0), 0), p: this.playing, f: this.found, r: this.rage };
  }
  public netApply(n: MaternityNet) {
    if (!n) return;
    this.music.forEach((m, i) => (m.used = !!(n.u & (1 << i))));
    this.playing = n.p;
    this.rage = n.r;
  }

  public dispose() {
    const mine = new Set(this.boxes);
    this.map.collisionBoxes = this.map.collisionBoxes.filter((b) => !mine.has(b));
    this.scene.remove(this.root);
    this.stalker = null;
    this.disposables.forEach((d) => d.dispose());
  }
}
