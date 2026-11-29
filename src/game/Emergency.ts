import * as THREE from 'three';
import type { CollisionBox, MapData } from './MapBuilder';
import { MonsterAI, Listener } from './MonsterAI';
import { sound } from '../audio/SoundSystem';
import { GameItem } from '../types';
import type { SiteAction, SitePlayer } from './SiteB';

/**
 * 🚑 CHAPITRE 15 — LES URGENCES
 * The emergency ward: three long corridors crossed by three others, little
 * exam rooms on the sides. Find the 4 admission forms, then get out through
 * the ambulance bay.
 * « L'Ambulancier » pushes a gurney. He prowls slowly… but when he sees you
 * in the same corridor, the siren howls, the beacons turn red, and he CHARGES
 * in a straight line. Dive into a side room! If he hits a wall, he's dazed.
 */
const OX = -2200;
const OZ = 2200;
const CELL = 2;
const H = 3.2;
const GX = 27;
const GZ = 21;
/** corridors: rows and columns */
const ROWS = [4, 10, 16];
const COLS = [1, 13, 25];

const buildMap = (): string[] => {
  const g = Array.from({ length: GZ }, () => Array<string>(GX).fill('#'));
  const carve = (x0: number, z0: number, x1: number, z1: number, ch = '.') => {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) g[z][x] = ch;
  };
  for (const z of ROWS) carve(1, z, GX - 2, z);
  for (const x of COLS) carve(x, ROWS[0], x, ROWS[2]);
  // exam rooms: 3 bands of rooms (top, middle ×2, bottom), on each side of the central corridor
  const bands: [number, number, number][] = [
    [1, 2, 3],
    [6, 8, 5],
    [12, 14, 15],
    [18, 19, 17],
  ];
  const spans: [number, number][] = [
    [3, 5],
    [7, 9],
    [11, 12],
    [14, 16],
    [18, 20],
    [22, 24],
  ];
  bands.forEach(([z0, z1, door], bi) => {
    spans.forEach(([x0, x1], si) => {
      carve(x0, z0, x1, z1);
      // the door, toward the nearest corridor (middle bands alternate up / down)
      const dz = bi === 1 ? (si % 2 ? 9 : 5) : bi === 2 ? (si % 2 ? 11 : 15) : door;
      g[dz][x0 + 1] = '.';
      // a bed in the corner (not in front of the door)
      g[(dz < z0 ? z1 : z0)][x1] = 'b';
    });
  });
  // the ambulance bay (bottom right): its door is the exit
  carve(22, 18, 24, 19, 'E');
  g[17][23] = 'E';
  return g.map((r) => r.join(''));
};
const MAP = buildMap();
export const FORM_IDS = ['urg-form-1', 'urg-form-2', 'urg-form-3', 'urg-form-4'];

type Mode = 'prowl' | 'windup' | 'charge' | 'dazed';
export interface EmergencyNet {
  m: number;
  f: number;
}

export class Emergency {
  public readonly start = new THREE.Vector3(0, 1.72, 0);
  public readonly startYaw = Math.PI;
  public stalker: MonsterAI | null = null;
  public noteDrops: { item: GameItem; pos: THREE.Vector3 }[] = [];
  public flash = 0;
  public uv = false;
  public guest = false;
  public ending: 'URGENCES' | null = null;
  public found = 0;

  private root = new THREE.Group();
  private boxes: CollisionBox[] = [];
  private blocked = new Uint8Array(GX * GZ);
  private disposables: { dispose: () => void }[] = [];
  private exit = new THREE.Vector3();
  private exitMat!: THREE.MeshStandardMaterial;
  private beacons: { light: THREE.PointLight; mat: THREE.MeshStandardMaterial }[] = [];
  private tubes: { light: THREE.PointLight; t: number }[] = [];
  private mode: Mode = 'prowl';
  private modeT = 0;
  private dir = new THREE.Vector3();
  private path: THREE.Vector3[] = [];
  private pathT = 0;
  private sirenCd = 0;
  private lastFound = 0;
  private tipCharge = false;
  private tipDazed = false;
  private rage = false;

  constructor(
    private map: MapData,
    private scene: THREE.Scene,
    private difficulty: number,
    private lowEnd: boolean,
    private toast: (msg: string) => void,
    _seed: number
  ) {
    this.start.copy(this.w(13, 4, 1.72));
    this.build();
    this.makeNotes();
    if (difficulty >= 2) this.spawnMedic();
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
      if (!this.isFloor(gx, gz) && MAP[gz]?.[gx] !== 'b') return false;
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

  /** hospital wall: pale blue paint, a darker band, a handrail */
  private wallTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#b8c8cc';
    x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#5a7a84';
    x.fillRect(0, 88, 128, 40);
    x.fillStyle = '#d8dcd8';
    x.fillRect(0, 84, 128, 5);
    x.fillStyle = 'rgba(60,40,30,0.18)';
    for (let i = 0; i < 4; i++) x.fillRect(Math.random() * 128, 60 + Math.random() * 60, 2 + Math.random() * 4, 20 + Math.random() * 30);
    const tex = this.t(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private build() {
    const W = GX * CELL;
    const D = GZ * CELL;
    const floor = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x8a9090, { roughness: 0.5 }), OX, 0, OZ);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    const ceil = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x6a7070), OX, H, OZ);
    ceil.rotation.x = Math.PI / 2;
    ceil.castShadow = false;

    const walls: THREE.Vector3[] = [];
    const beds: THREE.Vector3[] = [];
    const exit: THREE.Vector3[] = [];
    for (let gz = 0; gz < GZ; gz++) {
      for (let gx = 0; gx < GX; gx++) {
        const ch = MAP[gz][gx];
        const p = this.w(gx, gz);
        if (ch === '#') {
          walls.push(p);
          this.blocked[gz * GX + gx] = 1;
          this.box(p.x - 1, p.z - 1, p.x + 1, p.z + 1);
        } else if (ch === 'b') {
          beds.push(p);
          this.blocked[gz * GX + gx] = 1;
        } else if (ch === 'E') exit.push(p);
      }
    }
    const tex = this.wallTex();
    const wi = new THREE.InstancedMesh(this.t(new THREE.BoxGeometry(CELL, H, CELL)), this.mat(0xffffff, { map: tex }), walls.length);
    walls.forEach((p, i) => wi.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, H / 2, p.z)));
    wi.castShadow = !this.lowEnd;
    wi.receiveShadow = true;
    this.root.add(wi);

    // exam beds with a paper sheet and a curtain rail
    const steel = this.mat(0x9aa2a8, { metalness: 0.7, roughness: 0.35 });
    const sheet = this.mat(0xe8eee8, { roughness: 0.95 });
    const curtain = this.mat(0x7ab0a8, { roughness: 0.9, side: THREE.DoubleSide });
    for (const p of beds) {
      this.mesh(new THREE.BoxGeometry(1.7, 0.1, 0.8), steel, p.x, 0.75, p.z);
      this.mesh(new THREE.BoxGeometry(1.6, 0.06, 0.75), sheet, p.x, 0.83, p.z);
      for (const sx of [-0.75, 0.75]) this.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), steel, p.x + sx, 0.37, p.z);
      const c = this.mesh(new THREE.PlaneGeometry(1.8, 2.0), curtain, p.x, 1.6, p.z - 0.6);
      c.castShadow = false;
      this.box(p.x - 0.9, p.z - 0.45, p.x + 0.9, p.z + 0.45, 0.9);
    }

    // the ambulance bay doors (a big roller door with yellow stripes) and an EXIT sign
    const ec = exit.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, exit.length));
    this.exit.copy(this.w(23, 19));
    const door = this.mesh(new THREE.BoxGeometry(5.6, 2.8, 0.1), this.mat(0x7a8088, { metalness: 0.5, roughness: 0.5 }), ec.x, 1.4, this.w(23, 20).z - CELL / 2 + 0.06);
    door.castShadow = false;
    const yellow = this.mat(0xf5c400);
    for (let i = 0; i < 5; i++) this.mesh(new THREE.BoxGeometry(0.4, 0.2, 0.02), yellow, ec.x - 2.2 + i * 1.1, 0.25, door.position.z - 0.06).rotation.z = 0.6;
    this.exitMat = this.mat(0x102010, { emissive: 0x30ff60, emissiveIntensity: 0 });
    this.mesh(new THREE.BoxGeometry(0.8, 0.25, 0.06), this.exitMat, ec.x, 2.95, door.position.z - 0.06);

    // ceiling tubes (white) + red beacons at the corridor crossings
    for (const z of ROWS)
      for (let x = 3; x < GX - 2; x += 5) {
        const p = this.w(x, z);
        this.mesh(new THREE.BoxGeometry(1.2, 0.05, 0.14), this.mat(0x202020, { emissive: 0xe8f4ff, emissiveIntensity: 1.6 }), p.x, H - 0.04, p.z).castShadow = false;
        const l = new THREE.PointLight(0xdfeeff, 2.6, 8, 1.8);
        l.position.set(p.x, H - 0.3, p.z);
        this.root.add(l);
        this.tubes.push({ light: l, t: Math.random() * 6 });
      }
    for (const z of ROWS)
      for (const x of COLS) {
        const p = this.w(x, z);
        const bm = this.mat(0x300000, { emissive: 0xff1a1a, emissiveIntensity: 0.1 });
        this.mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), bm, p.x, H - 0.02, p.z).rotation.x = Math.PI;
        const l = new THREE.PointLight(0xff2010, 0, 10, 1.6);
        l.position.set(p.x, H - 0.3, p.z);
        this.root.add(l);
        this.beacons.push({ light: l, mat: bm });
      }
    // a few things left in the corridors: wheelchairs pushed against the walls
    const chairMat = this.mat(0x3a4a6a, { roughness: 0.7 });
    for (const [gx, gz] of [
      [6, 4],
      [19, 10],
      [9, 16],
    ] as const) {
      const p = this.w(gx, gz).add(new THREE.Vector3(0, 0, 0.75));
      this.mesh(new THREE.BoxGeometry(0.5, 0.06, 0.45), chairMat, p.x, 0.5, p.z);
      this.mesh(new THREE.BoxGeometry(0.5, 0.5, 0.06), chairMat, p.x, 0.78, p.z + 0.22);
      for (const sx of [-0.28, 0.28]) this.mesh(new THREE.TorusGeometry(0.28, 0.025, 6, 16), steel, p.x + sx, 0.3, p.z).rotation.y = Math.PI / 2;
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
      note('urg-form-1', "Fiche d'admission — 22 h 14", 'Une fiche cartonnée, tamponnée « URGENT ».', "« Patient : garçon, 9 ans. Motif : fièvre, convulsions. Orienté vers : service du Dr Moreau (au lieu de la pédiatrie). » La case « parents prévenus » est cochée… puis rayée.", 3, 1),
      note('urg-form-2', "Fiche d'admission — 23 h 02", 'Une fiche froissée, glissée sous un brancard.', "« Patiente : fille, 7 ans. Motif : chute dans l'escalier. » En marge : « Pas de blessure. Pourquoi Moreau la veut-il ? »", 24, 7),
      note('urg-form-3', "Le carnet de l'ambulancier", 'Un petit carnet à spirale, taché de café.', "« J'ai fait 14 allers-retours cette nuit-là. Toujours le même trajet : les urgences, puis le sous-sol. On m'a dit de ne pas poser de questions. Alors j'ai roulé. Vite. Je roule encore. »", 8, 13),
      note('urg-form-4', "Fiche d'admission — sans heure", 'Une fiche vierge, signée à l’avance.', "Une pile de fiches déjà remplies, avec seulement le prénom à ajouter. Signées « Dr Moreau ». Datées du 3 novembre 1987. Il savait combien d'enfants arriveraient.", 4, 19),
    ];
  }

  public supplyDrops(): { item: GameItem; pos: THREE.Vector3 }[] {
    return [
      { item: { id: 'd15-battery-1', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(15, 7, 0.02) },
      { item: { id: 'd15-battery-2', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(19, 13, 0.02) },
      { item: { id: 'd15-medkit-1', name: 'Adrénaline', type: 'medkit', description: 'Auto-injecteur : endurance au maximum + 6 s de sprint illimité.', icon: 'HeartPulse' }, pos: this.w(11, 1, 0.02) },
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
  // L'Ambulancier
  // ---------------------------------------------------------------------
  private spawnMedic() {
    const m = new MonsterAI(this.w(1, 16), this.map.navNodes, [], this.map.doors, () => {}, 0);
    m.setFixedLook({ skin: '#cfc0b4', eyes: '#ff2010', gown: '#2a6ae8', outfit: '' }, 1.06);
    // the gurney he pushes in front of him
    const g = new THREE.Group();
    const steel = this.mat(0xa8b0b8, { metalness: 0.8, roughness: 0.3 });
    const sheet = this.mat(0xe8e8e0, { roughness: 0.95 });
    this.mesh(new THREE.BoxGeometry(0.7, 0.06, 1.6), steel, 0, 0.85, 1.1, g);
    this.mesh(new THREE.BoxGeometry(0.66, 0.08, 1.5), sheet, 0, 0.92, 1.1, g);
    // something lies under the sheet
    this.mesh(new THREE.CapsuleGeometry(0.17, 0.9, 4, 8), sheet, 0, 1.02, 1.1, g).rotation.x = Math.PI / 2;
    for (const sx of [-0.3, 0.3]) for (const sz of [0.4, 1.8]) {
      this.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 6), steel, sx, 0.42, sz, g);
      this.mesh(new THREE.SphereGeometry(0.05, 8, 6), this.mat(0x141414), sx, 0.05, sz, g);
    }
    m.mesh.add(g);
    if (this.lowEnd) m.mesh.traverse((o) => (o.castShadow = false));
    this.stalker = m;
    this.scene.add(m.mesh);
  }

  /** is the player in the same corridor line, in sight? Returns the charge direction. */
  private lineUp(pl: SitePlayer): THREE.Vector3 | null {
    const s = this.stalker!;
    const dx = pl.pos.x - s.position.x;
    const dz = pl.pos.z - s.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 28 || d < 1.5) return null;
    if (!this.los(s.position, pl.pos)) return null;
    if (Math.abs(dz) < 0.9) return new THREE.Vector3(Math.sign(dx), 0, 0);
    if (Math.abs(dx) < 0.9) return new THREE.Vector3(0, 0, Math.sign(dz));
    return null;
  }

  public toggleUV() {
    return false;
  }
  public hear(origin: THREE.Vector3, loudness: number) {
    if (!this.stalker || this.mode !== 'prowl') return;
    if (Math.hypot(origin.x - this.stalker.position.x, origin.z - this.stalker.position.z) < loudness * 1.2) {
      this.path = this.findPath(this.stalker.position, origin);
      this.pathT = 3;
    }
  }

  public hint(p: THREE.Vector3): string | null {
    if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 3)
      return this.found >= FORM_IDS.length ? "[E] Ouvrir le quai des ambulances et s'enfuir" : `Le quai est fermé… il manque des fiches d'admission (${this.found}/${FORM_IDS.length})`;
    return null;
  }

  public interact(p: THREE.Vector3, _who = 0): SiteAction | null {
    if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 3) {
      if (this.found < FORM_IDS.length) return { msg: `Le quai des ambulances ne s'ouvre qu'avec le code des fiches d'admission (${this.found}/${FORM_IDS.length}).` };
      this.ending = 'URGENCES';
      return { ending: 'URGENCES' } as SiteAction;
    }
    return null;
  }

  public objective(): string {
    if (this.found >= FORM_IDS.length) return '🚨 Les 4 fiches sont là. Fuyez par le quai des ambulances (en bas à droite) !';
    return `Retrouvez les fiches d'admission : ${this.found}/${FORM_IDS.length}${this.stalker ? ' · ne restez pas dans son couloir' : ''}`;
  }

  public update(delta: number, pls: SitePlayer[], listener: Listener, onCatch: (i: number) => void, onRelease: () => void) {
    if (this.found !== this.lastFound) {
      this.lastFound = this.found;
      if (this.found >= FORM_IDS.length && !this.rage) {
        this.rage = true;
        this.toast('🚨 Le code du quai est sur la dernière fiche ! Toutes les sirènes se mettent à hurler… Il charge plus vite. Le quai, en bas à droite !');
        onRelease();
      }
    }
    this.visuals(delta);
    const s = this.stalker;
    const alive = pls.filter((x) => !x.dead);
    if (!s || !alive.length) return;
    const dist = (x: SitePlayer) => Math.hypot(x.pos.x - s.position.x, x.pos.z - s.position.z);
    const pl = alive.slice().sort((a, b) => dist(a) - dist(b))[0];

    // knocked out by a weapon: lies there, harmless
    if (s.state === 'STUNNED') {
      s.driveToward(s.position, 0, delta, [], listener, false);
      this.mode = 'prowl';
      return;
    }

    this.modeT -= delta;
    switch (this.mode) {
      case 'prowl': {
        const line = alive.map((x) => this.lineUp(x)).find((d) => d);
        if (line) {
          this.mode = 'windup';
          this.modeT = ([1.4, 1.4, 1.2, 1.0, 0.85, 0.7][this.difficulty] ?? 1.1) * (this.rage ? 0.75 : 1);
          this.dir.copy(line);
          s.mesh.rotation.y = Math.atan2(line.x, line.z);
          sound.playSiren(dist(pl));
          if (!this.tipCharge) {
            this.tipCharge = true;
            this.toast("🚑 LA SIRÈNE ! Il t'a vu dans le couloir… il va charger tout droit. Plonge dans une pièce sur le côté !");
          }
          onRelease();
          break;
        }
        this.pathT -= delta;
        if (this.pathT <= 0 || !this.path.length) {
          this.pathT = 1.5;
          this.path = this.findPath(s.position, pl.pos);
        }
        while (this.path.length > 1 && Math.hypot(this.path[0].x - s.position.x, this.path[0].z - s.position.z) < 0.5) this.path.shift();
        const sp = ([1.6, 1.6, 1.9, 2.2, 2.6, 3][this.difficulty] ?? 2) * (this.rage ? 1.3 : 1);
        s.driveToward(this.path[0] ?? pl.pos, sp, delta, [], listener, false);
        // the gurney's wheels rattle
        this.sirenCd -= delta;
        if (this.sirenCd <= 0) {
          this.sirenCd = 2.5;
          if (dist(pl) < 16) sound.playMonsterFootstep(dist(pl), 0, false);
        }
        break;
      }
      case 'windup':
        // revving on the spot: the beacons spin, he stares down the corridor
        s.driveToward(s.position.clone().add(this.dir), 0.01, delta, [], listener, true);
        if (this.modeT <= 0) {
          this.mode = 'charge';
          this.modeT = 6;
          sound.playMonsterChaseRoar();
        }
        break;
      case 'charge': {
        const speed = ([9, 9, 10, 11, 12.5, 14][this.difficulty] ?? 10) * (this.rage ? 1.2 : 1);
        const ahead = s.position.clone().addScaledVector(this.dir, 0.9);
        const [ax, az] = this.cellOf(ahead);
        if (!this.isFloor(ax, az) || this.modeT <= 0) {
          // CRASH into the wall: dazed
          this.mode = 'dazed';
          this.modeT = this.rage ? 1.6 : 2.4;
          s.stun(this.modeT);
          sound.playDoorSlam();
          sound.playCanClank(1.5);
          const near = dist(pl);
          if (near < 10) this.flash = 0.3;
          if (!this.tipDazed && near < 20) {
            this.tipDazed = true;
            this.toast("💥 BAM ! Il s'est écrasé contre le mur… il est sonné quelques secondes. File !");
          }
          break;
        }
        s.position.addScaledVector(this.dir, speed * delta);
        s.driveToward(s.position.clone().addScaledVector(this.dir, 2), 0.01, delta, [], listener, true);
        s.mesh.position.copy(s.position);
        s.mesh.rotation.y = Math.atan2(this.dir.x, this.dir.z);
        pls.forEach((x, i) => {
          if (!x.dead && dist(x) < 1.3) onCatch(i);
        });
        return;
      }
      case 'dazed':
        if (this.modeT <= 0) {
          this.mode = 'prowl';
          this.path = [];
        }
        return;
    }
    if (this.mode === 'prowl')
      pls.forEach((x, i) => {
        if (!x.dead && dist(x) < 1.1) onCatch(i);
      });
  }

  public mirror(delta: number) {
    this.visuals(delta);
  }

  private visuals(delta: number) {
    const ready = this.found >= FORM_IDS.length;
    this.exitMat.emissiveIntensity = ready ? 1.6 + Math.sin(performance.now() * 0.006) * 0.6 : 0;
    this.flash = Math.max(0, this.flash - delta);
    const alarm = this.mode === 'windup' || this.mode === 'charge' || this.rage;
    const t = performance.now() * 0.012;
    this.beacons.forEach((b, i) => {
      const on = alarm ? Math.max(0, Math.sin(t + i * 1.3)) : 0;
      b.light.intensity = on * 5;
      b.mat.emissiveIntensity = alarm ? 0.6 + on * 3 : 0.1;
    });
    for (const tb of this.tubes) {
      tb.t -= delta;
      if (tb.t <= 0) tb.t = Math.random() < 0.1 ? 0.1 + Math.random() * 0.2 : 2 + Math.random() * 5;
      tb.light.intensity = tb.t < 0.25 && Math.random() < 0.6 ? 0.3 : alarm ? 1.4 : 2.6;
    }
  }

  public netState(): EmergencyNet {
    return { m: ['prowl', 'windup', 'charge', 'dazed'].indexOf(this.mode), f: this.found };
  }
  public netApply(n: EmergencyNet) {
    if (!n) return;
    this.mode = (['prowl', 'windup', 'charge', 'dazed'] as Mode[])[n.m] ?? 'prowl';
  }

  public dispose() {
    const mine = new Set(this.boxes);
    this.map.collisionBoxes = this.map.collisionBoxes.filter((b) => !mine.has(b));
    this.scene.remove(this.root);
    this.stalker = null;
    this.disposables.forEach((d) => d.dispose());
  }
}
