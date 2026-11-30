import * as THREE from 'three';
import type { CollisionBox, MapData } from './MapBuilder';
import { MonsterAI, Listener } from './MonsterAI';
import { sound } from '../audio/SoundSystem';
import { GameItem } from '../types';
import type { SiteAction, SitePlayer } from './SiteB';

/**
 * 🩻 CHAPITRE 16 — LA RADIOLOGIE
 * Three corridors, X-ray rooms on each side, light boxes on the walls.
 * Find the 4 X-ray films, then get out through the lead door (top).
 * « Le Négatif » is INVISIBLE. You only see it:
 *  - when the big scanner fires (a blue flash every few seconds, announced by a whine),
 *  - when it walks in front of a light box on the walls,
 *  - or when you fire the scanner yourself from a control desk [E].
 * Between two flashes, listen: its bones click when it is close.
 */
const OX = 2400;
const OZ = 2400;
const CELL = 2;
const H = 3.2;
const GX = 25;
const GZ = 21;
const ROWS = [3, 10, 17];
const COLS = [1, 12, 23];

const buildMap = (): string[] => {
  const g = Array.from({ length: GZ }, () => Array<string>(GX).fill('#'));
  const carve = (x0: number, z0: number, x1: number, z1: number, ch = '.') => {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) g[z][x] = ch;
  };
  for (const z of ROWS) carve(1, z, GX - 2, z);
  for (const x of COLS) carve(x, ROWS[0], x, ROWS[2]);
  // X-ray rooms between the corridors
  const bands: [number, number][] = [
    [5, 8],
    [12, 15],
  ];
  const spans: [number, number][] = [
    [3, 6],
    [8, 10],
    [14, 16],
    [18, 21],
  ];
  bands.forEach(([z0, z1], bi) => {
    spans.forEach(([x0, x1], si) => {
      carve(x0, z0, x1, z1);
      const up = (bi + si) % 2 === 0;
      const dz = up ? z0 - 1 : z1 + 1;
      g[dz][x0 + 1] = '.';
      // the X-ray table, against the far side from the door
      g[up ? z1 - 1 : z0 + 1][x1] = 't';
    });
  });
  // the lead door room (top middle): the exit
  carve(11, 1, 13, 2, 'E');
  return g.map((r) => r.join(''));
};
const MAP = buildMap();
export const FILM_IDS = ['rad-film-1', 'rad-film-2', 'rad-film-3', 'rad-film-4'];

/** light boxes on the corridor walls: cell + which wall */
const BOXES: [number, number, 'n' | 's' | 'w' | 'e'][] = [
  [5, 3, 'n'],
  [19, 3, 'n'],
  [7, 17, 's'],
  [17, 17, 's'],
  [1, 7, 'w'],
  [23, 13, 'e'],
  [12, 7, 'w'],
];
/** the control desks: [E] fires the scanner */
const DESKS: [number, number][] = [
  [3, 8],
  [21, 12],
  [14, 15],
];

export interface RadiologyNet {
  p: number;
  f: number;
}

export class Radiology {
  public readonly start = new THREE.Vector3(0, 1.72, 0);
  public readonly startYaw = 0;
  public stalker: MonsterAI | null = null;
  public noteDrops: { item: GameItem; pos: THREE.Vector3 }[] = [];
  public flash = 0;
  public uv = false;
  public guest = false;
  public ending: 'RADIOLOGIE' | null = null;
  public found = 0;

  private root = new THREE.Group();
  private boxes: CollisionBox[] = [];
  private blocked = new Uint8Array(GX * GZ);
  private disposables: { dispose: () => void }[] = [];
  private exit = new THREE.Vector3();
  private exitMat!: THREE.MeshStandardMaterial;
  private lightBoxes: { pos: THREE.Vector3; light: THREE.PointLight; mat: THREE.MeshStandardMaterial; t: number }[] = [];
  private desks: { pos: THREE.Vector3; mat: THREE.MeshStandardMaterial }[] = [];
  private pulseLight!: THREE.HemisphereLight;
  private bones = new THREE.Group();
  private boneMat!: THREE.MeshBasicMaterial;
  /** time to the next scanner flash */
  private nextPulse = 12;
  /** flash in progress (seconds left) */
  private pulseT = 0;
  private warned = false;
  private deskCd = 0;
  /** the creature stays visible a moment (caught you, hit by a weapon) */
  private revealT = 0;
  private path: THREE.Vector3[] = [];
  private pathT = 0;
  private stepCd = 0;
  private lastFound = 0;
  private rage = false;
  private tipSeen = false;
  private tipBox = false;

  constructor(
    private map: MapData,
    private scene: THREE.Scene,
    private difficulty: number,
    private lowEnd: boolean,
    private toast: (msg: string) => void,
    _seed: number
  ) {
    this.start.copy(this.w(12, 17, 1.72));
    this.build();
    this.makeNotes();
    if (difficulty >= 2) this.spawnNegative();
    this.nextPulse = this.period() * 0.8;
  }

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
      if (!this.isFloor(gx, gz) && MAP[gz]?.[gx] !== 't') return false;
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
  /** seconds between two scanner flashes */
  private period() {
    return ([16, 16, 14, 12, 10, 8][this.difficulty] ?? 12) * (this.rage ? 0.7 : 1);
  }

  // ---------------------------------------------------------------------
  private t<T extends { dispose: () => void }>(o: T) {
    this.disposables.push(o);
    return o;
  }
  private mat(color: number, opts: THREE.MeshStandardMaterialParameters = {}) {
    return this.t(new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts }));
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

  /** radiology wall: grey-green tiles, a yellow radiation stripe */
  private wallTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#9aa69e';
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(40,50,45,0.35)';
    for (let i = 0; i <= 128; i += 16) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i, 128);
      x.moveTo(0, i);
      x.lineTo(128, i);
      x.stroke();
    }
    x.fillStyle = '#c9a400';
    x.fillRect(0, 70, 128, 8);
    x.fillStyle = '#1a1a1a';
    for (let i = 0; i < 128; i += 16) x.fillRect(i, 70, 8, 8);
    x.fillStyle = 'rgba(30,20,10,0.2)';
    for (let i = 0; i < 4; i++) x.fillRect(Math.random() * 128, 80 + Math.random() * 40, 2 + Math.random() * 3, 15 + Math.random() * 25);
    const tex = this.t(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** an X-ray film: a dark sheet with a pale ribcage */
  private filmTex() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 80;
    const x = c.getContext('2d')!;
    x.fillStyle = '#cfe8ff';
    x.fillRect(0, 0, 64, 80);
    x.fillStyle = '#0a1420';
    x.fillRect(4, 4, 56, 72);
    x.strokeStyle = 'rgba(220,240,255,0.85)';
    x.lineWidth = 2.5;
    x.beginPath();
    x.moveTo(32, 10);
    x.lineTo(32, 70);
    x.stroke();
    for (let i = 0; i < 6; i++) {
      const y = 18 + i * 8;
      x.beginPath();
      x.ellipse(32, y, 18 - i, 5, 0, Math.PI * 0.05, Math.PI * 0.95);
      x.stroke();
    }
    x.beginPath();
    x.arc(32, 12, 6, 0, Math.PI * 2);
    x.stroke();
    const tex = this.t(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private build() {
    const W = GX * CELL;
    const D = GZ * CELL;
    const floor = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x5a625e, { roughness: 0.55 }), OX, 0, OZ);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    const ceil = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x4a504c), OX, H, OZ);
    ceil.rotation.x = Math.PI / 2;
    ceil.castShadow = false;

    const walls: THREE.Vector3[] = [];
    const tables: THREE.Vector3[] = [];
    const exit: THREE.Vector3[] = [];
    for (let gz = 0; gz < GZ; gz++) {
      for (let gx = 0; gx < GX; gx++) {
        const ch = MAP[gz][gx];
        const p = this.w(gx, gz);
        if (ch === '#') {
          walls.push(p);
          this.blocked[gz * GX + gx] = 1;
          this.box(p.x - 1, p.z - 1, p.x + 1, p.z + 1);
        } else if (ch === 't') {
          tables.push(p);
          this.blocked[gz * GX + gx] = 1;
        } else if (ch === 'E') exit.push(p);
      }
    }
    const wi = new THREE.InstancedMesh(this.t(new THREE.BoxGeometry(CELL, H, CELL)), this.mat(0xffffff, { map: this.wallTex() }), walls.length);
    walls.forEach((p, i) => wi.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, H / 2, p.z)));
    wi.castShadow = !this.lowEnd;
    wi.receiveShadow = true;
    this.root.add(wi);

    // X-ray tables with the big C-arm above them
    const steel = this.mat(0xb0b8bc, { metalness: 0.7, roughness: 0.35 });
    const cream = this.mat(0xd8d4c4, { roughness: 0.6 });
    const pad = this.mat(0x2a3a4a, { roughness: 0.9 });
    for (const p of tables) {
      this.mesh(new THREE.BoxGeometry(1.9, 0.12, 0.8), cream, p.x, 0.8, p.z);
      this.mesh(new THREE.BoxGeometry(1.8, 0.06, 0.7), pad, p.x, 0.89, p.z);
      this.mesh(new THREE.BoxGeometry(0.4, 0.8, 0.4), cream, p.x, 0.4, p.z);
      // the arm: a column, a bar over the table, the X-ray head
      this.mesh(new THREE.CylinderGeometry(0.08, 0.08, H, 8), steel, p.x + 0.85, H / 2, p.z - 0.55);
      this.mesh(new THREE.BoxGeometry(0.12, 0.12, 0.7), steel, p.x + 0.85, 2.3, p.z - 0.2);
      this.mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.35, 12), cream, p.x + 0.85, 2.05, p.z + 0.1);
      this.box(p.x - 1, p.z - 0.45, p.x + 1, p.z + 0.45, 1);
    }

    // the lead door (exit) with the radiation sign
    const ec = exit.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, exit.length));
    this.exit.copy(this.w(12, 1));
    const doorZ = this.w(12, 0).z + CELL / 2 + 0.06;
    const door = this.mesh(new THREE.BoxGeometry(2.6, 2.6, 0.14), this.mat(0x4a4e52, { metalness: 0.6, roughness: 0.45 }), ec.x, 1.3, doorZ);
    door.castShadow = false;
    const sign = this.mesh(new THREE.CircleGeometry(0.32, 24), this.mat(0xf5c400), ec.x, 1.9, doorZ + 0.08);
    sign.castShadow = false;
    for (let i = 0; i < 3; i++) {
      const blade = this.mesh(new THREE.CircleGeometry(0.28, 12, (i * Math.PI * 2) / 3 + Math.PI / 6, Math.PI / 3), this.mat(0x111111), ec.x, 1.9, doorZ + 0.09);
      blade.castShadow = false;
    }
    this.exitMat = this.mat(0x102010, { emissive: 0x30ff60, emissiveIntensity: 0 });
    this.mesh(new THREE.BoxGeometry(0.8, 0.25, 0.06), this.exitMat, ec.x, 2.85, doorZ + 0.08);

    // light boxes (négatoscopes) on the corridor walls
    const film = this.filmTex();
    for (const [gx, gz, side] of BOXES) {
      const c = this.w(gx, gz);
      const off = CELL / 2 - 0.04;
      const pos = c.clone().add(new THREE.Vector3(side === 'w' ? -off : side === 'e' ? off : 0, 1.6, side === 'n' ? -off : side === 's' ? off : 0));
      const m = this.mat(0x202020, { emissive: 0xcfe8ff, emissiveIntensity: 1.4, emissiveMap: film, map: film });
      const panel = this.mesh(new THREE.PlaneGeometry(1.1, 0.8), m, pos.x, pos.y, pos.z);
      panel.castShadow = false;
      panel.rotation.y = side === 'n' ? 0 : side === 's' ? Math.PI : side === 'w' ? Math.PI / 2 : -Math.PI / 2;
      const l = new THREE.PointLight(0xcfe4ff, 2.2, 7, 1.6);
      l.position.copy(pos).add(new THREE.Vector3(side === 'w' ? 0.6 : side === 'e' ? -0.6 : 0, 0, side === 'n' ? 0.6 : side === 's' ? -0.6 : 0));
      this.root.add(l);
      this.lightBoxes.push({ pos: new THREE.Vector3(pos.x, 0, pos.z), light: l, mat: m, t: Math.random() * 5 });
    }

    // control desks: a console with a big red button
    for (const [gx, gz] of DESKS) {
      const p = this.w(gx, gz);
      this.mesh(new THREE.BoxGeometry(0.9, 0.9, 0.5), cream, p.x, 0.45, p.z);
      this.mesh(new THREE.BoxGeometry(0.7, 0.4, 0.05), this.mat(0x081018, { emissive: 0x2a6a9a, emissiveIntensity: 0.8 }), p.x, 1.15, p.z - 0.2);
      const bm = this.mat(0x400000, { emissive: 0xff2020, emissiveIntensity: 1 });
      this.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12), bm, p.x + 0.2, 0.93, p.z + 0.05);
      this.box(p.x - 0.45, p.z - 0.25, p.x + 0.45, p.z + 0.25, 0.95);
      this.desks.push({ pos: p, mat: bm });
    }

    // dim ceiling lights
    for (const z of ROWS)
      for (let x = 4; x < GX - 2; x += 7) {
        const p = this.w(x, z);
        this.mesh(new THREE.BoxGeometry(1, 0.05, 0.14), this.mat(0x202020, { emissive: 0xc8e0d8, emissiveIntensity: 0.9 }), p.x, H - 0.04, p.z).castShadow = false;
        const l = new THREE.PointLight(0xc8ddd4, 1.2, 7, 1.8);
        l.position.set(p.x, H - 0.3, p.z);
        this.root.add(l);
      }

    // the scanner flash: a blue light over the whole floor
    this.pulseLight = new THREE.HemisphereLight(0x7ab8ff, 0x0a1a3a, 0);
    this.pulseLight.position.set(OX, 10, OZ);
    this.root.add(this.pulseLight);

    this.scene.add(this.root);
    this.map.collisionBoxes.push(...this.boxes);
  }

  private makeNotes() {
    const note = (id: string, name: string, description: string, lore: string, gx: number, gz: number) => ({
      item: { id, name, type: 'note' as const, description, lore, icon: 'FileText' },
      pos: this.w(gx, gz, 0.02),
    });
    this.noteDrops = [
      note('rad-film-1', 'Cliché n° 1 — thorax', 'Un grand film noir. On y voit une cage thoracique.', "Une radio de thorax d'enfant. Normale… sauf une ombre derrière le cœur, en forme de main. Au feutre blanc : « L. — 3 nov. — exposition 40 s. » Quarante secondes. Une radio normale dure moins d'une seconde.", 4, 6),
      note('rad-film-2', 'Cliché n° 2 — crâne', 'Un film rayé, glissé derrière un négatoscope.', "Un crâne vu de profil. Mais il y a DEUX silhouettes superposées, comme si quelqu'un se tenait juste derrière le patient pendant la radio. Personne n'était dans la salle. Le manipulateur a démissionné le lendemain.", 9, 14),
      note('rad-film-3', 'Le cahier du manipulateur', 'Un cahier de garde, couverture gondolée.', "« Moreau veut des expositions de plus en plus longues. Il dit que l'ombre « se fixe » sur le film. Ce soir, l'ombre est restée sur le mur après l'extinction de la machine. Elle bouge quand on ne la regarde pas. »", 15, 6),
      note('rad-film-4', 'Cliché n° 4 — sans nom', 'Un film encore chaud, comme sorti de la machine.', "Un squelette entier, debout. Pas d'étiquette, pas de date. Juste, gravé dans l'émulsion : « Il ne reste que ce qu'on voit au travers. » La radio a été prise ce soir. Dans cette salle. Il y a dix minutes.", 20, 13),
    ];
  }

  public supplyDrops(): { item: GameItem; pos: THREE.Vector3 }[] {
    return [
      { item: { id: 'd16-battery-1', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(9, 7, 0.02) },
      { item: { id: 'd16-battery-2', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(18, 14, 0.02) },
      { item: { id: 'd16-medkit-1', name: 'Adrénaline', type: 'medkit', description: 'Auto-injecteur : endurance au maximum + 6 s de sprint illimité.', icon: 'HeartPulse' }, pos: this.w(21, 7, 0.02) },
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
  // Le Négatif
  // ---------------------------------------------------------------------
  private spawnNegative() {
    const m = new MonsterAI(this.w(12, 3), this.map.navNodes, [], this.map.doors, () => {}, 0);
    m.setFixedLook({ skin: '#e8f4ff', eyes: '#9fe0ff', gown: '#0a1420', outfit: '' }, 1.12);
    // its X-ray body: glowing bones, only seen in a flash
    this.boneMat = this.t(new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const b = this.bones;
    const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const o = new THREE.Mesh(this.t(geo), this.boneMat);
      o.position.set(x, y, z);
      o.rotation.set(rx, 0, rz);
      b.add(o);
      return o;
    };
    add(new THREE.SphereGeometry(0.17, 12, 10), 0, 1.92, 0);
    // eye sockets
    const sock = this.t(new THREE.MeshBasicMaterial({ color: 0x000000 }));
    for (const sx of [-0.06, 0.06]) {
      const e = new THREE.Mesh(this.t(new THREE.SphereGeometry(0.04, 8, 6)), sock);
      e.position.set(sx, 1.94, 0.14);
      b.add(e);
    }
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6), 0, 1.3, 0);
    for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.17 - i * 0.012, 0.014, 6, 16, Math.PI * 1.6), 0, 1.6 - i * 0.08, 0, Math.PI / 2, Math.PI * 0.7);
    add(new THREE.TorusGeometry(0.15, 0.02, 6, 14, Math.PI), 0, 0.92, 0, Math.PI / 2);
    for (const sx of [-1, 1]) {
      // long thin arms that hang too low
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.6, 6), sx * 0.24, 1.42, 0, 0, sx * 0.15);
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 6), sx * 0.3, 0.85, 0.05, -0.2, sx * 0.05);
      for (let f = 0; f < 3; f++) add(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4), sx * (0.29 + f * 0.02), 0.45, 0.07, -0.2, 0);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.5, 6), sx * 0.1, 0.62, 0);
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 6), sx * 0.1, 0.24, 0);
    }
    m.mesh.add(b);
    m.mesh.traverse((o) => (o.castShadow = false));
    this.stalker = m;
    this.scene.add(m.mesh);
    this.hideBody();
  }
  /** its flesh is never shown: only the bones, in a flash */
  private hideBody() {
    const s = this.stalker;
    if (!s) return;
    for (const c of s.mesh.children) if (c !== this.bones) c.visible = false;
  }

  /** fire the scanner: the whole floor flashes blue */
  private pulse() {
    this.pulseT = 1.3;
    this.warned = false;
    this.nextPulse = this.period();
    this.flash = Math.max(this.flash, 0.15);
    sound.playXrayPulse();
  }

  public toggleUV() {
    return false;
  }
  public hear(origin: THREE.Vector3, loudness: number) {
    if (!this.stalker) return;
    if (Math.hypot(origin.x - this.stalker.position.x, origin.z - this.stalker.position.z) < loudness * 1.3) {
      this.path = this.findPath(this.stalker.position, origin);
      this.pathT = 3;
    }
  }

  private nearDesk(p: THREE.Vector3) {
    return this.desks.find((d) => Math.hypot(d.pos.x - p.x, d.pos.z - p.z) < 1.8);
  }

  public hint(p: THREE.Vector3): string | null {
    if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 3)
      return this.found >= FILM_IDS.length ? '[E] Ouvrir la porte plombée et sortir' : `La porte plombée est verrouillée… il manque des clichés (${this.found}/${FILM_IDS.length})`;
    if (this.nearDesk(p)) return this.deskCd > 0 ? `Le scanner recharge… (${Math.ceil(this.deskCd)} s)` : '[E] Déclencher le scanner (tout l’étage flashe)';
    return null;
  }

  public interact(p: THREE.Vector3, _who = 0): SiteAction | null {
    if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 3) {
      if (this.found < FILM_IDS.length) return { msg: `La porte plombée ne s'ouvre qu'avec les 4 clichés (${this.found}/${FILM_IDS.length}).` };
      this.ending = 'RADIOLOGIE';
      return { ending: 'RADIOLOGIE' } as SiteAction;
    }
    if (this.nearDesk(p)) {
      if (this.deskCd > 0) return { msg: `Le scanner recharge encore ${Math.ceil(this.deskCd)} s.` };
      this.deskCd = 12;
      this.pulse();
      return { msg: '🩻 FLASH ! Regarde vite autour de toi…' };
    }
    return null;
  }

  public objective(): string {
    if (this.found >= FILM_IDS.length) return '🩻 Les 4 clichés sont là. Sortez par la porte plombée (en haut, au milieu) !';
    return `Retrouvez les clichés : ${this.found}/${FILM_IDS.length}${this.stalker ? ' · regardez au moment du flash' : ''}`;
  }

  public update(delta: number, pls: SitePlayer[], listener: Listener, onCatch: (i: number) => void, onRelease: () => void) {
    if (this.found !== this.lastFound) {
      this.lastFound = this.found;
      if (this.found >= FILM_IDS.length && !this.rage) {
        this.rage = true;
        this.nextPulse = Math.min(this.nextPulse, 2);
        this.toast('🩻 Le dernier cliché… le scanner s\'emballe et flashe plus souvent. Le Négatif accélère. La porte plombée, en haut !');
        onRelease();
      }
    }
    // the scanner's clock (host only: guests get the flashes through the network)
    this.deskCd = Math.max(0, this.deskCd - delta);
    this.nextPulse -= delta;
    if (!this.warned && this.nextPulse < 1.4 && this.nextPulse > 0) {
      this.warned = true;
      sound.playXrayCharge();
    }
    if (this.nextPulse <= 0) this.pulse();
    this.visuals(delta);

    const s = this.stalker;
    const alive = pls.filter((x) => !x.dead);
    if (!s || !alive.length) return;
    const dist = (x: SitePlayer) => Math.hypot(x.pos.x - s.position.x, x.pos.z - s.position.z);
    const pl = alive.slice().sort((a, b) => dist(a) - dist(b))[0];
    const d = dist(pl);

    if (s.state === 'STUNNED') {
      this.revealT = Math.max(this.revealT, 0.3);
      s.driveToward(s.position, 0, delta, [], listener, false);
      return;
    }

    // first time it shows: a tip
    if (!this.tipSeen && this.visible() && d < 14) {
      this.tipSeen = true;
      this.toast("🩻 Là ! Tu l'as vu ? Le Négatif est invisible… sauf dans le flash du scanner et devant les négatoscopes. Écoute ses os claquer.");
    }

    const chasing = d < 7 && this.los(s.position, pl.pos);
    this.pathT -= delta;
    if (this.pathT <= 0 || !this.path.length) {
      this.pathT = chasing ? 0.5 : 1.6;
      this.path = this.findPath(s.position, pl.pos);
    }
    while (this.path.length > 1 && Math.hypot(this.path[0].x - s.position.x, this.path[0].z - s.position.z) < 0.5) this.path.shift();
    const base = [1.5, 1.5, 1.8, 2.1, 2.5, 2.9][this.difficulty] ?? 2;
    const sp = base * (chasing ? 1.55 : 1) * (this.rage ? 1.25 : 1) * (pl.crouch && !chasing ? 0.85 : 1);
    s.driveToward(this.path[0] ?? pl.pos, sp, delta, [], listener, chasing);

    // bones clicking: closer = faster
    this.stepCd -= delta;
    if (this.stepCd <= 0 && d < 12) {
      this.stepCd = 0.35 + d * 0.06;
      sound.playBoneClick(d);
    }
    pls.forEach((x, i) => {
      if (!x.dead && dist(x) < 1.1) {
        this.revealT = 3;
        onCatch(i);
      }
    });
  }

  public mirror(delta: number) {
    this.deskCd = Math.max(0, this.deskCd - delta);
    this.visuals(delta);
  }

  private visible() {
    return this.pulseT > 0 || this.revealT > 0 || this.nearBox();
  }
  private nearBox() {
    const s = this.stalker;
    if (!s) return false;
    return this.lightBoxes.some((b) => Math.hypot(b.pos.x - s.position.x, b.pos.z - s.position.z) < 3.4);
  }

  private visuals(delta: number) {
    const ready = this.found >= FILM_IDS.length;
    const now = performance.now();
    this.exitMat.emissiveIntensity = ready ? 1.6 + Math.sin(now * 0.006) * 0.6 : 0;
    this.flash = Math.max(0, this.flash - delta);
    this.pulseT = Math.max(0, this.pulseT - delta);
    this.revealT = Math.max(0, this.revealT - delta);
    // the flash: strong at once, then fades
    const k = this.pulseT > 0 ? Math.min(1, this.pulseT / 1.3) : 0;
    this.pulseLight.intensity = k * k * 6;
    // the light boxes flicker; they die for a second after a flash
    for (const b of this.lightBoxes) {
      b.t -= delta;
      if (b.t <= 0) b.t = Math.random() < 0.15 ? 0.1 + Math.random() * 0.25 : 2 + Math.random() * 5;
      const flick = b.t < 0.3 && Math.random() < 0.5;
      b.light.intensity = flick ? 0.4 : 2.2;
      b.mat.emissiveIntensity = flick ? 0.3 : 1.4;
    }
    for (const d of this.desks) d.mat.emissiveIntensity = this.deskCd > 0 ? 0.15 : 0.8 + Math.sin(now * 0.008) * 0.6;
    const s = this.stalker;
    if (!s) return;
    this.hideBody();
    // the bones: bright in the flash, softer in front of a light box
    const target = this.pulseT > 0 ? 0.95 : this.revealT > 0 ? 0.85 : this.nearBox() ? 0.55 : 0;
    this.boneMat.opacity += (target - this.boneMat.opacity) * Math.min(1, delta * (target > this.boneMat.opacity ? 30 : 6));
    this.bones.visible = this.boneMat.opacity > 0.02;
    // a light sway while it walks
    this.bones.position.y = Math.sin(now * 0.009) * 0.03;
    this.bones.rotation.z = Math.sin(now * 0.0045) * 0.05;
    if (!this.tipBox && this.nearBox() && this.pulseT <= 0 && this.tipSeen) this.tipBox = true;
  }

  public netState(): RadiologyNet {
    return { p: Math.round(this.pulseT * 10) / 10, f: this.found };
  }
  public netApply(n: RadiologyNet) {
    if (!n) return;
    if (n.p > 0 && this.pulseT <= 0) {
      this.pulseT = n.p;
      sound.playXrayPulse();
    }
  }

  public dispose() {
    const mine = new Set(this.boxes);
    this.map.collisionBoxes = this.map.collisionBoxes.filter((b) => !mine.has(b));
    this.scene.remove(this.root);
    if (this.stalker) this.scene.remove(this.stalker.mesh);
    this.stalker = null;
    this.disposables.forEach((d) => d.dispose());
  }
}
