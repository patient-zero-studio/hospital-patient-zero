import * as THREE from 'three';
import type { CollisionBox, MapData } from './MapBuilder';
import { MonsterAI, Listener } from './MonsterAI';
import { sound } from '../audio/SoundSystem';
import { GameItem } from '../types';
import type { SiteAction, SitePlayer } from './SiteB';

/**
 * 🔥 CHAPITRE 14 — LA CHAUFFERIE
 * The hospital's boiler room, deep in the basement. Moreau had the gas
 * opened before he fled: in a few minutes everything blows up, and the
 * proof with it. Close the 4 gas valves, then climb the service ladder.
 * « Le Ramoneur » lives in the ducts. You hear him knocking in the pipes,
 * going toward the noise… and he drops out of the nearest grate.
 *  - 🔧 Each valve squeals when you close it: he hears it.
 *  - 💨 The boilers vent steam now and then: inside the cloud, he can't see you.
 *  - 🚨 With the 4th valve, he stays out for good, and he's fast.
 */
const OX = -2000;
const OZ = 2000;
const CELL = 2;
const H = 3.4;
const MAP = [
  '########################',
  '#V.....#....BB....#...V#',
  '#..BB..#....BB....#.v..#',
  '#..BB..v..........#....#',
  '#......#....V.....###.##',
  '###.####..........#....#',
  '#.........p....p.......#',
  '#.V...................V#',
  '#.........p....p.......#',
  '####.######..######.####',
  '#......#........#......#',
  '#.BB...#...BB...#...BB.#',
  '#.BB..v#...BB...#v..BB.#',
  '#......#........#......#',
  '#..V...###....###...V..#',
  '#......................#',
  '#...........LL.........#',
  '########################',
];
const GX = MAP[0].length;
const GZ = MAP.length;
export const VALVE_COUNT = 4;

type Mode = 'vent' | 'out' | 'back';

export interface BoilerNet {
  o: boolean;
  x: number;
  z: number;
  v: number;
  r: boolean;
  s: number;
}

interface Valve {
  pos: THREE.Vector3;
  wheel: THREE.Mesh;
  closed: boolean;
}
interface Boiler {
  pos: THREE.Vector3;
  steam: THREE.Sprite[];
  mat: THREE.SpriteMaterial;
  t: number;
  on: number;
}

export class BoilerRoom {
  public readonly start = new THREE.Vector3(0, 1.72, 0);
  /** facing north, into the boiler room */
  public readonly startYaw = 0;
  public stalker: MonsterAI | null = null;
  public noteDrops: { item: GameItem; pos: THREE.Vector3 }[] = [];
  public flash = 0;
  public uv = false;
  public guest = false;
  public ending: 'CHAUFFERIE' | null = null;

  private root = new THREE.Group();
  private boxes: CollisionBox[] = [];
  private blocked = new Uint8Array(GX * GZ);
  private disposables: { dispose: () => void }[] = [];
  private exit = new THREE.Vector3();
  private exitMat!: THREE.MeshStandardMaterial;
  private lamps: { light: THREE.PointLight; mat: THREE.MeshStandardMaterial; t: number }[] = [];
  private vents: THREE.Vector3[] = [];
  private valves: Valve[] = [];
  private boilers: Boiler[] = [];
  private mode: Mode = 'vent';
  /** where he is in the ducts (from one grate to another) */
  private ductFrom = 0;
  private ductTo = 0;
  private ductT = 1;
  private ductLen = 1;
  private ductA = new THREE.Vector3();
  private knockCd = 0;
  private waitT = 6;
  private hunt: THREE.Vector3 | null = null;
  private outT = 0;
  private lostT = 0;
  private path: THREE.Vector3[] = [];
  private pathT = 0;
  private goal = new THREE.Vector3();
  private rage = false;
  private tipDuct = false;
  private tipSteam = false;
  private tipDrop = false;

  constructor(
    private map: MapData,
    private scene: THREE.Scene,
    private difficulty: number,
    private lowEnd: boolean,
    private toast: (msg: string) => void,
    _seed: number
  ) {
    this.start.copy(this.w(11.5, 15, 1.72));
    this.build();
    this.makeNotes();
    if (difficulty >= 2) this.spawnSweep();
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
      if (ch === '#' || ch === 'B' || ch === undefined) return false;
    }
    return true;
  }
  private findPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    const [sx, sz] = this.cellOf(from);
    const [tx, tz] = this.cellOf(to);
    if (!this.isFloor(tx, tz) || !this.isFloor(sx, sz)) return [to.clone().setY(0)];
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
    if (out.length) out[out.length - 1] = to.clone().setY(0);
    return out;
  }

  // ---------------------------------------------------------------------
  // Building the boiler room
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

  /** soot-stained concrete blocks */
  private blockTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#6a625a';
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#3a342e';
    x.lineWidth = 3;
    for (let r = 0; r < 4; r++) {
      const y = r * 32;
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(128, y);
      x.stroke();
      for (let i = 0; i < 3; i++) {
        const bx = (i * 64 + (r % 2) * 32) % 128;
        x.beginPath();
        x.moveTo(bx, y);
        x.lineTo(bx, y + 32);
        x.stroke();
      }
    }
    // soot running down from the top
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(10,8,6,0.75)');
    g.addColorStop(0.5, 'rgba(10,8,6,0.15)');
    g.addColorStop(1, 'rgba(10,8,6,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    const tex = this.t(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private build() {
    const W = GX * CELL;
    const D = GZ * CELL;
    const floor = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x3a3632, { roughness: 0.9 }), OX, 0, OZ);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    const ceil = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x24201c), OX, H, OZ);
    ceil.rotation.x = Math.PI / 2;
    ceil.castShadow = false;

    const walls: THREE.Vector3[] = [];
    const boilerCells: [number, number][] = [];
    const pipes: THREE.Vector3[] = [];
    const exit: THREE.Vector3[] = [];
    for (let gz = 0; gz < GZ; gz++) {
      for (let gx = 0; gx < GX; gx++) {
        const ch = MAP[gz][gx];
        const p = this.w(gx, gz);
        if (ch === '#') {
          walls.push(p);
          this.blocked[gz * GX + gx] = 1;
          this.box(p.x - 1, p.z - 1, p.x + 1, p.z + 1);
        } else if (ch === 'B') {
          boilerCells.push([gx, gz]);
          this.blocked[gz * GX + gx] = 1;
        } else if (ch === 'p') {
          pipes.push(p);
          this.blocked[gz * GX + gx] = 1;
          this.box(p.x - 0.3, p.z - 0.3, p.x + 0.3, p.z + 0.3);
        } else if (ch === 'V') this.vents.push(p);
        else if (ch === 'v') this.valves.push({ pos: p, wheel: null as unknown as THREE.Mesh, closed: false });
        else if (ch === 'L') exit.push(p);
      }
    }
    const tex = this.blockTex();
    tex.repeat.set(1, 1.7);
    const wi = new THREE.InstancedMesh(this.t(new THREE.BoxGeometry(CELL, H, CELL)), this.mat(0xffffff, { map: tex }), walls.length);
    walls.forEach((p, i) => wi.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, H / 2, p.z)));
    wi.castShadow = !this.lowEnd;
    wi.receiveShadow = true;
    this.root.add(wi);

    // Boilers: big riveted cylinders with a glowing fire door
    const iron = this.mat(0x4a3a30, { metalness: 0.7, roughness: 0.5 });
    const copper = this.mat(0x8a5a3a, { metalness: 0.8, roughness: 0.35 });
    const fire = this.mat(0x200800, { emissive: 0xff5a10, emissiveIntensity: 2.4 });
    // a soft round puff, drawn once
    const pc = document.createElement('canvas');
    pc.width = pc.height = 64;
    const px = pc.getContext('2d')!;
    const pg = px.createRadialGradient(32, 32, 0, 32, 32, 32);
    pg.addColorStop(0, 'rgba(235,232,225,0.7)');
    pg.addColorStop(0.5, 'rgba(225,222,215,0.18)');
    pg.addColorStop(1, 'rgba(220,220,215,0)');
    px.fillStyle = pg;
    px.fillRect(0, 0, 64, 64);
    const puff = this.t(new THREE.CanvasTexture(pc));
    for (const [gx, gz] of boilerCells) {
      if (MAP[gz][gx - 1] === 'B' || MAP[gz - 1]?.[gx] === 'B') continue;
      const c = this.w(gx + 0.5, gz + 0.5);
      this.mesh(new THREE.CylinderGeometry(1.5, 1.6, 2.2, 20), iron, c.x, 1.1, c.z);
      this.mesh(new THREE.SphereGeometry(1.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), iron, c.x, 2.2, c.z).scale.y = 0.45;
      for (const y of [0.4, 1.1, 1.9]) this.mesh(new THREE.TorusGeometry(1.56, 0.04, 6, 28), copper, c.x, y, c.z).rotation.x = Math.PI / 2;
      // the fire door (facing south)
      this.mesh(new THREE.BoxGeometry(0.7, 0.5, 0.1), fire, c.x, 0.7, c.z + 1.58);
      const glow = new THREE.PointLight(0xff6a20, 2.2, 6, 2);
      glow.position.set(c.x, 0.8, c.z + 2.1);
      this.root.add(glow);
      // a chimney pipe to the ceiling
      this.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 10), copper, c.x, H - 0.3, c.z);
      this.box(c.x - 1.6, c.z - 1.6, c.x + 1.6, c.z + 1.6);
      const steamMat = this.t(new THREE.SpriteMaterial({ map: puff, transparent: true, opacity: 0, depthWrite: false }));
      const steam: THREE.Sprite[] = [];
      for (let i = 0; i < 14; i++) {
        const s = new THREE.Sprite(steamMat);
        s.position.set(c.x + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 2.2, c.z + 1.8 + Math.random() * 1.8);
        s.userData.base = 2 + Math.random() * 1.5;
        s.scale.setScalar(s.userData.base);
        s.renderOrder = 5;
        this.root.add(s);
        steam.push(s);
      }
      this.boilers.push({ pos: new THREE.Vector3(c.x, 0, c.z + 2.4), steam, mat: steamMat, t: 4 + Math.random() * 10, on: 0 });
    }

    // Pipe columns
    for (const p of pipes) {
      this.mesh(new THREE.CylinderGeometry(0.25, 0.25, H, 12), copper, p.x, H / 2, p.z);
      for (const y of [0.6, 2.4]) this.mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12), iron, p.x, y, p.z);
    }
    // Pipes along the ceiling (where he crawls)
    for (const z of [1, 7, 11, 15]) {
      const a = this.w(1, z);
      const b = this.w(GX - 2, z);
      const pipe = this.mesh(new THREE.CylinderGeometry(0.28, 0.28, b.x - a.x, 10), iron, (a.x + b.x) / 2, H - 0.35, a.z);
      pipe.rotation.z = Math.PI / 2;
      pipe.castShadow = false;
    }

    // Floor grates: the duct openings
    const grate = this.mat(0x1a1816, { metalness: 0.8, roughness: 0.5 });
    const dark = this.mat(0x050404);
    for (const v of this.vents) {
      this.mesh(new THREE.BoxGeometry(1.2, 0.02, 1.2), dark, v.x, 0.005, v.z).castShadow = false;
      for (let i = 0; i < 6; i++) this.mesh(new THREE.BoxGeometry(1.2, 0.04, 0.05), grate, v.x, 0.03, v.z - 0.5 + i * 0.2).castShadow = false;
    }

    // Gas valves: a yellow pipe out of the floor with a big red wheel
    const yellow = this.mat(0xc8a020, { metalness: 0.4, roughness: 0.5 });
    const red = this.mat(0xb01810, { metalness: 0.5, roughness: 0.4 });
    for (const v of this.valves) {
      this.mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 10), yellow, v.pos.x, 0.55, v.pos.z);
      v.wheel = this.mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 20), red, v.pos.x, 1.15, v.pos.z);
      v.wheel.rotation.x = Math.PI / 2;
      for (let i = 0; i < 3; i++) this.mesh(new THREE.BoxGeometry(0.56, 0.03, 0.03), red, 0, 0, 0, v.wheel).rotation.z = (i * Math.PI) / 3;
      this.box(v.pos.x - 0.15, v.pos.z - 0.15, v.pos.x + 0.15, v.pos.z + 0.15, 1.2);
    }

    // The service ladder (south wall), with a hatch light that turns green
    const ec = exit.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, exit.length));
    this.exit.copy(ec);
    const wallZ = ec.z + CELL / 2 - 0.1;
    for (const sx of [-0.3, 0.3]) this.mesh(new THREE.BoxGeometry(0.05, H, 0.05), iron, ec.x + sx, H / 2, wallZ);
    for (let i = 0; i < 9; i++) this.mesh(new THREE.BoxGeometry(0.6, 0.04, 0.04), iron, ec.x, 0.3 + i * 0.35, wallZ);
    this.exitMat = this.mat(0x101010, { emissive: 0x30ff60, emissiveIntensity: 0 });
    this.mesh(new THREE.BoxGeometry(0.3, 0.18, 0.06), this.exitMat, ec.x + 0.9, 2.2, wallZ - 0.02);

    // Cage lamps
    const spots: [number, number][] = [
      [3, 1],
      [15, 3],
      [21, 2],
      [5, 7],
      [12, 7],
      [19, 7],
      [4, 13],
      [12, 13],
      [19, 13],
      [6, 15],
      [17, 15],
    ];
    for (const [gx, gz] of spots) {
      const p = this.w(gx, gz);
      const lm = this.mat(0x302010, { emissive: 0xffb060, emissiveIntensity: 2 });
      const bulb = this.mesh(new THREE.SphereGeometry(0.09, 8, 6), lm, p.x, H - 0.3, p.z);
      bulb.castShadow = false;
      const l = new THREE.PointLight(0xffa860, 4, 9, 1.8);
      l.position.set(p.x, H - 0.5, p.z);
      this.root.add(l);
      this.lamps.push({ light: l, mat: lm, t: Math.random() * 5 });
    }

    this.scene.add(this.root);
    this.map.collisionBoxes.push(...this.boxes);
  }

  private makeNotes() {
    const note = (id: string, name: string, description: string, lore: string, gx: number, gz: number) => ({
      item: { id, name, type: 'note' as const, description, lore, icon: 'FileText' },
      pos: this.w(gx, gz, 0.02),
    });
    this.noteDrops = [
      note('chf-note-1', 'Carnet du chauffagiste', 'Un carnet noir de suie, aux pages gondolées.', '« Marcel, chauffagiste. Nuit du 3 novembre 1987 : ils m\'ont fait brûler des dossiers jusqu\'à l\'aube. Des petits dossiers, avec des photos d\'enfants. J\'ai gardé une page. Ils l\'ont su. »', 1, 3),
      note('chf-note-2', 'Ordre du Dr Moreau', 'Une feuille tapée à la machine, signée.', '« En cas d\'inspection : ouvrir les quatre vannes de gaz de la chaufferie et quitter le bâtiment. Il ne doit rien rester du service. — Dr Moreau. » Quelqu\'un a entouré « rien » en rouge.', 22, 10),
      note('chf-note-3', 'Griffonné sur une grille', 'Des mots gravés dans le métal, à l\'intérieur d\'un conduit.', '« Ils ont soudé la porte. Je vis dans les tuyaux maintenant. J\'entends tout. Les pas. Les portes. Les vannes. Si vous fermez les vannes… je saurai que vous êtes là. Mais vous aurez sauvé les preuves. Merci. »', 12, 5),
    ];
  }

  public supplyDrops(): { item: GameItem; pos: THREE.Vector3 }[] {
    return [
      { item: { id: 'd14-battery-1', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(9, 6, 0.02) },
      { item: { id: 'd14-battery-2', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(14, 12, 0.02) },
      { item: { id: 'd14-food-1', name: 'Barre de céréales', type: 'food', description: 'Redonne 40 points d\'endurance.', icon: 'Cookie' }, pos: this.w(4, 10, 0.02) },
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
  // Le Ramoneur
  // ---------------------------------------------------------------------
  private spawnSweep() {
    const m = new MonsterAI(this.vents[0].clone(), this.map.navNodes, [], this.map.doors, () => {}, 0);
    m.setFixedLook({ skin: '#2e2622', eyes: '#ff7a1a', gown: '#1e1a18', outfit: '' }, 0.98);
    if (this.lowEnd) m.mesh.traverse((o) => (o.castShadow = false));
    m.mesh.visible = false;
    this.stalker = m;
    this.scene.add(m.mesh);
    this.ductFrom = this.ductTo = 0;
    this.ductA.copy(this.vents[0]);
  }

  private nearestVent(p: THREE.Vector3) {
    let best = 0;
    let bd = Infinity;
    this.vents.forEach((v, i) => {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }
  /** his position in the ducts */
  private ductPos() {
    return this.ductA.clone().lerp(this.vents[this.ductTo], Math.min(1, this.ductT));
  }
  private crawlTo(i: number) {
    const here = this.ductPos();
    this.ductA.copy(here);
    this.ductFrom = this.ductTo;
    this.ductTo = i;
    this.ductLen = Math.max(1, here.distanceTo(this.vents[i]));
    this.ductT = 0;
  }

  /** inside a steam cloud: he can't see you */
  private inSteam(p: THREE.Vector3) {
    return this.boilers.some((b) => b.on > 0 && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 2.8);
  }

  private sees(pl: SitePlayer) {
    const s = this.stalker!;
    if (pl.dead || this.inSteam(pl.pos)) return false;
    const d = Math.hypot(pl.pos.x - s.position.x, pl.pos.z - s.position.z);
    if (d > (pl.crouch && !pl.flashlight ? 6 : 15)) return false;
    return this.los(s.position, pl.pos);
  }

  public toggleUV() {
    return false;
  }

  public hear(origin: THREE.Vector3, loudness: number) {
    if (!this.stalker || this.mode !== 'vent') return;
    const p = this.ductPos();
    if (Math.hypot(origin.x - p.x, origin.z - p.z) > loudness * 1.6) return;
    this.hunt = origin.clone();
    const i = this.nearestVent(origin);
    if (i !== this.ductTo) this.crawlTo(i);
  }

  private nearValve(p: THREE.Vector3) {
    return this.valves.findIndex((v) => Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 1.7);
  }
  private closedCount() {
    return this.valves.filter((v) => v.closed).length;
  }

  public hint(p: THREE.Vector3): string | null {
    if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 2.4)
      return this.closedCount() >= VALVE_COUNT ? "[E] Grimper à l'échelle de service" : `L'échelle mène à une trappe… fermez d'abord les vannes de gaz (${this.closedCount()}/${VALVE_COUNT})`;
    const v = this.nearValve(p);
    if (v >= 0) return this.valves[v].closed ? 'Cette vanne est fermée.' : '[E] Fermer la vanne de gaz (elle va grincer…)';
    return null;
  }

  public interact(p: THREE.Vector3, _who = 0): SiteAction | null {
    if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 2.4) {
      if (this.closedCount() < VALVE_COUNT) return { msg: `Si vous partez maintenant, tout explose. Fermez les 4 vannes de gaz (${this.closedCount()}/${VALVE_COUNT}).` };
      this.ending = 'CHAUFFERIE';
      return { ending: 'CHAUFFERIE' } as SiteAction;
    }
    const i = this.nearValve(p);
    if (i < 0 || this.valves[i].closed) return null;
    this.valves[i].closed = true;
    sound.playPipeKnock(0, 1);
    sound.playHiss(1.2);
    this.hear(this.valves[i].pos, 30);
    const n = this.closedCount();
    if (n >= VALVE_COUNT) {
      this.rage = true;
      sound.playMonsterChaseRoar();
      if (this.stalker && this.mode === 'vent') {
        // he drops out of the grate nearest to you
        this.ductFrom = this.ductTo = this.nearestVent(p);
        this.ductA.copy(this.vents[this.ductTo]);
        this.ductT = 1;
        this.drop();
      }
      return { msg: '🚨 Dernière vanne fermée ! Le gaz est coupé… mais un hurlement remonte des conduits. Il sort. FONCEZ à l\'échelle (au sud) !', shake: 0.4 };
    }
    return { msg: `🔧 Vanne fermée (${n}/${VALVE_COUNT}). Le grincement résonne dans tous les tuyaux… il a entendu.`, shake: 0.15 };
  }

  public objective(): string {
    const n = this.closedCount();
    if (n >= VALVE_COUNT) return "🚨 Le gaz est coupé. Grimpez à l'échelle de service (au sud) !";
    return `Fermez les vannes de gaz : ${n}/${VALVE_COUNT}${this.stalker ? ' · écoutez les tuyaux' : ''}`;
  }

  private drop() {
    const s = this.stalker!;
    const v = this.vents[this.ductTo];
    s.position.set(v.x, 0, v.z);
    s.mesh.position.copy(s.position);
    s.mesh.visible = true;
    this.mode = 'out';
    this.outT = 0;
    this.lostT = 0;
    this.path = [];
    sound.playCanClank(1.2);
    sound.playMonsterGrowl(3, 0);
    if (!this.tipDrop) {
      this.tipDrop = true;
      this.toast('🔥 La grille saute ! Le Ramoneur sort du conduit. Cassez la ligne de vue… ou cachez-vous dans la vapeur des chaudières.');
    }
  }

  public update(delta: number, pls: SitePlayer[], listener: Listener, onCatch: (i: number) => void, onRelease: () => void) {
    const alive = pls.filter((x) => !x.dead);
    this.visuals(delta, alive);
    const s = this.stalker;
    if (!s || !alive.length) return;
    const near = (p: THREE.Vector3) => alive.slice().sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0];

    if (this.mode === 'vent') {
      const speed = ([3, 3, 3.5, 4.2, 5, 5.6][this.difficulty] ?? 4) * (this.rage ? 1.6 : 1);
      if (this.ductT < 1) {
        this.ductT += (delta * speed) / this.ductLen;
        // knocking in the pipes: the closer he is, the louder
        this.knockCd -= delta;
        const at = this.ductPos();
        const pl = near(at);
        const d = Math.hypot(pl.pos.x - at.x, pl.pos.z - at.z);
        if (this.knockCd <= 0) {
          this.knockCd = 0.55 + Math.random() * 0.4;
          const vol = 1.2 / (1 + d * 0.18);
          if (vol > 0.08) sound.playPipeKnock(0, vol);
          if (!this.tipDuct && d < 14) {
            this.tipDuct = true;
            this.toast('🔥 Toc… toc… toc… Quelque chose rampe dans les tuyaux, au-dessus de vous. Il suit le bruit.');
          }
        }
        s.position.copy(at).setY(0);
        return;
      }
      // at a grate: someone close, and not hidden in the steam? He drops.
      const v = this.vents[this.ductTo];
      const pl = near(v);
      if (Math.hypot(pl.pos.x - v.x, pl.pos.z - v.z) < 9 && !this.inSteam(pl.pos)) {
        this.drop();
        onRelease();
        return;
      }
      // otherwise he waits a little, then crawls toward the nearest player
      this.waitT -= delta;
      if (this.waitT <= 0) {
        this.waitT = (this.rage ? 2 : 7) + Math.random() * 6;
        const target = this.hunt ?? near(this.ductPos()).pos;
        this.hunt = null;
        const i = this.nearestVent(target);
        this.crawlTo(i === this.ductTo ? Math.floor(Math.random() * this.vents.length) : i);
      }
      return;
    }

    const dist = (x: SitePlayer) => Math.hypot(x.pos.x - s.position.x, x.pos.z - s.position.z);
    const seen = alive.filter((x) => this.sees(x)).sort((a, b) => dist(a) - dist(b))[0];
    this.outT += delta;
    if (this.mode === 'out') {
      if (seen) {
        this.lostT = 0;
        this.goal.copy(seen.pos).setY(0);
      } else this.lostT += delta;
      // he goes back into the ducts when he loses you (never after the last valve)
      if (!this.rage && (this.lostT > 3.5 || this.outT > 16)) {
        this.mode = 'back';
        const i = this.nearestVent(s.position);
        this.ductTo = this.ductFrom = i;
        this.ductA.copy(this.vents[i]);
        this.goal.copy(this.vents[i]).setY(0);
        this.path = [];
      }
      if (this.rage && !seen) this.goal.copy(near(s.position).pos).setY(0);
    } else if (this.mode === 'back') {
      if (seen) {
        this.mode = 'out';
        this.lostT = 0;
        this.outT = 0;
      } else if (Math.hypot(this.goal.x - s.position.x, this.goal.z - s.position.z) < 0.7) {
        // back into the grate
        this.mode = 'vent';
        s.mesh.visible = false;
        this.ductT = 1;
        this.waitT = 4;
        sound.playCanClank(0.7);
        return;
      }
    }
    const base = [2.6, 2.6, 3.1, 3.6, 4.1, 4.6][this.difficulty] ?? 3.2;
    const sp = this.mode === 'out' ? base * (this.rage ? 1.45 : 1.25) : base;
    this.pathT -= delta;
    if (this.pathT <= 0 || !this.path.length) {
      this.pathT = 0.35;
      this.path = this.findPath(s.position, this.goal);
    }
    while (this.path.length > 1 && Math.hypot(this.path[0].x - s.position.x, this.path[0].z - s.position.z) < 0.5) this.path.shift();
    s.driveToward(this.path[0] ?? this.goal, sp, delta, [], listener, this.mode === 'out');
    pls.forEach((x, i) => {
      if (!x.dead && s.state !== 'STUNNED' && dist(x) < 1.15) onCatch(i);
    });
  }

  public mirror(delta: number) {
    this.visuals(delta, []);
    if (this.stalker) this.stalker.mesh.visible = this.mode !== 'vent';
  }

  private visuals(delta: number, alive: SitePlayer[]) {
    const ready = this.closedCount() >= VALVE_COUNT;
    this.exitMat.emissiveIntensity = ready ? 1.6 + Math.sin(performance.now() * 0.006) * 0.6 : 0;
    for (const v of this.valves) if (v.closed && v.wheel.rotation.z < Math.PI * 2) v.wheel.rotation.z = Math.min(Math.PI * 2, v.wheel.rotation.z + delta * 6);
    // boilers vent steam now and then
    this.boilers.forEach((b, bi) => {
      if (!this.guest) {
        b.t -= delta;
        if (b.t <= 0 && b.on <= 0) {
          b.on = 6;
          b.t = 10 + Math.random() * 8;
          const pl = alive.find((x) => Math.hypot(x.pos.x - b.pos.x, x.pos.z - b.pos.z) < 8);
          if (pl) {
            sound.playHiss(2.5);
            if (!this.tipSteam && this.stalker) {
              this.tipSteam = true;
              this.toast('💨 La chaudière crache de la vapeur. Dans le nuage, le Ramoneur ne peut pas vous voir.');
            }
          }
        }
      }
      if (b.on > 0) b.on -= delta;
      const target = b.on > 0 ? Math.min(0.4, b.on * 0.3) : 0;
      b.mat.opacity += (target - b.mat.opacity) * Math.min(1, delta * 3);
      b.steam.forEach((m, i) => {
        m.position.y += Math.sin(performance.now() * 0.001 + i + bi) * delta * 0.1;
        m.scale.setScalar((m.userData.base as number) * (1 + (b.on > 0 ? (6 - b.on) * 0.08 : 0)));
      });
    });
    // cage lamps: flicker, and red once the alarm is on
    for (const l of this.lamps) {
      l.t -= delta;
      if (l.t <= 0) l.t = Math.random() < (this.rage ? 0.3 : 0.1) ? 0.08 + Math.random() * 0.2 : 1.5 + Math.random() * 4;
      const off = l.t < 0.25 && Math.random() < 0.6;
      l.light.color.setHex(this.rage ? 0xff2010 : 0xffa860);
      l.light.intensity = off ? 0.3 : 4;
      l.mat.emissiveIntensity = off ? 0.2 : 2;
    }
  }

  public netState(): BoilerNet {
    const s = this.stalker;
    return {
      o: this.mode !== 'vent',
      x: s ? Math.round(s.position.x * 10) / 10 : 0,
      z: s ? Math.round(s.position.z * 10) / 10 : 0,
      v: this.valves.reduce((a, v, i) => a | (v.closed ? 1 << i : 0), 0),
      r: this.rage,
      s: this.boilers.reduce((a, b, i) => a | (b.on > 0 ? 1 << i : 0), 0),
    };
  }
  public netApply(n: BoilerNet) {
    if (!n) return;
    this.mode = n.o ? 'out' : 'vent';
    this.valves.forEach((v, i) => (v.closed = !!(n.v & (1 << i))));
    this.rage = n.r;
    this.boilers.forEach((b, i) => {
      const on = !!(n.s & (1 << i));
      if (on && b.on <= 0) b.on = 6;
      if (!on) b.on = 0;
    });
  }

  public dispose() {
    const mine = new Set(this.boxes);
    this.map.collisionBoxes = this.map.collisionBoxes.filter((b) => !mine.has(b));
    this.scene.remove(this.root);
    this.stalker = null;
    this.disposables.forEach((d) => d.dispose());
  }
}
