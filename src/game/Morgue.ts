import * as THREE from 'three';
import type { CollisionBox, MapData } from './MapBuilder';
import { MonsterAI, Listener } from './MonsterAI';
import { sound } from '../audio/SoundSystem';
import { GameItem } from '../types';
import type { SiteAction, SitePlayer } from './SiteB';

/**
 * 🧊 CHAPITRE 12 — LA MORGUE
 * Under the hospital, the cold rooms nobody visits anymore. White tiles, steel
 * drawers, bodies under sheets. Find the 4 toe tags of the missing patients,
 * then take the freight elevator up.
 * « La Dormeuse » lies among the bodies. Make noise near her and she wakes up.
 * Then she PLAYS DEAD: as long as someone looks at her, she drops to the floor
 * like a corpse. Look away… and she gets up and comes for you.
 */
const OX = -1600;
const OZ = 1600;
const CELL = 2;
const H = 3;
const MAP = [
  '######################',
  '#DDDDDD#......#DDDDDD#',
  '#......#..AA..#......#',
  '#.g....#......#....g.#',
  '#......#..AA..#......#',
  '###.####......####.###',
  '#....................#',
  '#..g.............g...#',
  '#....................#',
  '####.#####..#####.####',
  '#....#..........#....#',
  '#.g..#..AA..AA..#..g.#',
  '#....#..........#....#',
  '#....####....####....#',
  '#.......#....#.......#',
  '#DDDD...#.EE.#...DDDD#',
  '######################',
];
const GX = MAP[0].length;
const GZ = MAP.length;
export const TAG_IDS = ['mor-tag-1', 'mor-tag-2', 'mor-tag-3', 'mor-tag-4'];

export interface MorgueNet {
  w: boolean;
  d: boolean;
  f: number;
}

export class Morgue {
  public readonly start = new THREE.Vector3(0, 1.72, 0);
  /** facing north, toward the cold rooms */
  public readonly startYaw = 0;
  public stalker: MonsterAI | null = null;
  public noteDrops: { item: GameItem; pos: THREE.Vector3 }[] = [];
  public flash = 0;
  public uv = false;
  public guest = false;
  public ending: 'MORGUE' | null = null;
  /** toe tags found (set by the engine from the documents picked up) */
  public found = 0;

  private root = new THREE.Group();
  private boxes: CollisionBox[] = [];
  private blocked = new Uint8Array(GX * GZ);
  private disposables: { dispose: () => void }[] = [];
  private lift = new THREE.Vector3();
  private liftMat!: THREE.MeshStandardMaterial;
  private tubes: { light: THREE.PointLight; mat: THREE.MeshStandardMaterial; t: number }[] = [];
  /** the sheets over the bodies (they twitch now and then) */
  private sheets: THREE.Mesh[] = [];
  private twitch: { m: THREE.Mesh; t: number } | null = null;
  private twitchT = 12;
  private bed = new THREE.Vector3();
  private woke = false;
  /** lying on the floor, playing dead (someone is looking) */
  private dead = false;
  /** 0 = standing, 1 = lying on the floor */
  private lie = 1;
  private wakeT = 0;
  private path: THREE.Vector3[] = [];
  private pathT = 0;
  private tipped = false;
  private lastFound = 0;
  private breathCd = 0;

  constructor(
    private map: MapData,
    private scene: THREE.Scene,
    private difficulty: number,
    private lowEnd: boolean,
    private toast: (msg: string) => void,
    _seed: number
  ) {
    this.start.copy(this.w(11, 7, 1.72));
    this.build();
    this.makeNotes();
    if (difficulty >= 2) this.spawnSleeper();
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
      // tables and gurneys are low: you see over them
      if (ch === '#' || ch === 'D' || ch === undefined) return false;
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
  // Building the morgue
  // ---------------------------------------------------------------------
  private t<T extends { dispose: () => void }>(o: T) {
    this.disposables.push(o);
    return o;
  }
  private mat(color: number, opts: THREE.MeshStandardMaterialParameters = {}) {
    return this.t(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }));
  }
  private mesh(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
    const o = new THREE.Mesh(this.t(geo), m);
    o.position.set(x, y, z);
    o.castShadow = !this.lowEnd;
    o.receiveShadow = true;
    this.root.add(o);
    return o;
  }
  private box(x0: number, z0: number, x1: number, z1: number, h = H) {
    this.boxes.push({ min: new THREE.Vector3(x0, 0, z0), max: new THREE.Vector3(x1, h, z1) });
  }

  /** white tiles with dark grout, drawn once on a canvas */
  private tileTex(base: string, grout: string, n: number) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = base;
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = grout;
    x.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      const p = (i * 128) / n;
      x.beginPath();
      x.moveTo(p, 0);
      x.lineTo(p, 128);
      x.moveTo(0, p);
      x.lineTo(128, p);
      x.stroke();
    }
    // a few stains
    x.fillStyle = 'rgba(80,60,40,0.12)';
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      x.arc(Math.random() * 128, Math.random() * 128, 4 + Math.random() * 10, 0, Math.PI * 2);
      x.fill();
    }
    const tex = this.t(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private build() {
    const W = GX * CELL;
    const D = GZ * CELL;
    const floorTex = this.tileTex('#c9d0ce', '#7a8482', 4);
    floorTex.repeat.set(GX / 2, GZ / 2);
    const floor = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0xffffff, { map: floorTex, roughness: 0.4 }), OX, 0, OZ);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    const ceil = this.mesh(new THREE.PlaneGeometry(W, D), this.mat(0x8a9290), OX, H, OZ);
    ceil.rotation.x = Math.PI / 2;
    ceil.castShadow = false;

    const walls: THREE.Vector3[] = [];
    const drawers: THREE.Vector3[] = [];
    const furn: { p: THREE.Vector3; ch: string; gx: number; gz: number }[] = [];
    const lift: THREE.Vector3[] = [];
    for (let gz = 0; gz < GZ; gz++) {
      for (let gx = 0; gx < GX; gx++) {
        const ch = MAP[gz][gx];
        const p = this.w(gx, gz);
        if (ch === '#' || ch === 'D') {
          (ch === '#' ? walls : drawers).push(p);
          this.blocked[gz * GX + gx] = 1;
          this.box(p.x - 1, p.z - 1, p.x + 1, p.z + 1);
        } else if (ch === 'A' || ch === 'g') {
          furn.push({ p, ch, gx, gz });
          this.blocked[gz * GX + gx] = 1;
        } else if (ch === 'E') lift.push(p);
      }
    }
    // Walls: pale green tiles
    const wallTex = this.tileTex('#9fb2aa', '#5e6e68', 6);
    const wallMat = this.mat(0xffffff, { map: wallTex, roughness: 0.5 });
    const wi = new THREE.InstancedMesh(this.t(new THREE.BoxGeometry(CELL, H, CELL)), wallMat, walls.length);
    walls.forEach((p, i) => wi.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, H / 2, p.z)));
    wi.castShadow = !this.lowEnd;
    wi.receiveShadow = true;
    this.root.add(wi);

    // Body drawers: a steel wall of little square doors with handles
    const steel = this.mat(0x9aa2a8, { metalness: 0.75, roughness: 0.35 });
    const dark = this.mat(0x2a2e32, { metalness: 0.6, roughness: 0.5 });
    const di = new THREE.InstancedMesh(this.t(new THREE.BoxGeometry(CELL, H, CELL)), steel, drawers.length);
    drawers.forEach((p, i) => di.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, H / 2, p.z)));
    di.receiveShadow = true;
    this.root.add(di);
    const handleG = new THREE.BoxGeometry(0.3, 0.05, 0.05);
    const seamG = new THREE.BoxGeometry(CELL * 0.96, 0.02, 0.02);
    const handles: THREE.Matrix4[] = [];
    const seams: THREE.Matrix4[] = [];
    for (const p of drawers) {
      // the drawers face the room: find the open side
      const [gx, gz] = this.cellOf(p);
      const sides: [number, number][] = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ];
      for (const [dx, dz] of sides) {
        if (!this.isFloor(gx + dx, gz + dz) && MAP[gz + dz]?.[gx + dx] !== 'g') continue;
        const face = new THREE.Vector3(p.x + dx * (CELL / 2 + 0.01), 0, p.z + dz * (CELL / 2 + 0.01));
        const rot = new THREE.Matrix4().makeRotationY(dx ? Math.PI / 2 : 0);
        for (let row = 0; row < 3; row++) {
          const y = 0.55 + row * 0.85;
          handles.push(new THREE.Matrix4().makeTranslation(face.x + dx * 0.03, y, face.z + dz * 0.03).multiply(rot));
          seams.push(new THREE.Matrix4().makeTranslation(face.x, y + 0.42, face.z).multiply(rot));
        }
        break;
      }
    }
    const hi = new THREE.InstancedMesh(this.t(handleG), dark, handles.length);
    handles.forEach((m, i) => hi.setMatrixAt(i, m));
    this.root.add(hi);
    const si = new THREE.InstancedMesh(this.t(seamG), dark, seams.length);
    seams.forEach((m, i) => si.setMatrixAt(i, m));
    this.root.add(si);

    // Autopsy tables (steel, with a drain) and gurneys with bodies under sheets
    const sheetMat = this.mat(0xe8e8e2, { roughness: 0.95 });
    const legMat = this.mat(0x6a7076, { metalness: 0.7, roughness: 0.4 });
    const gurneys: THREE.Vector3[] = [];
    for (const { p, ch } of furn) {
      if (ch === 'A') {
        this.mesh(new THREE.BoxGeometry(1.9, 0.08, 1.0), steel, p.x, 0.88, p.z);
        this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), dark, p.x, 0.93, p.z);
        this.mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.86, 10), legMat, p.x, 0.43, p.z);
        this.box(p.x - 0.95, p.z - 0.5, p.x + 0.95, p.z + 0.5, 0.95);
      } else {
        gurneys.push(p);
        this.mesh(new THREE.BoxGeometry(1.0, 0.06, 1.9), steel, p.x, 0.78, p.z);
        for (const sx of [-0.42, 0.42]) for (const sz of [-0.85, 0.85]) this.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6), legMat, p.x + sx, 0.38, p.z + sz);
        this.box(p.x - 0.5, p.z - 0.95, p.x + 0.5, p.z + 0.95, 0.85);
      }
    }
    // the bodies: a sheet draped over a shape (head, chest, feet sticking up)
    const bodyG = this.t(new THREE.CapsuleGeometry(0.24, 1.2, 4, 10));
    gurneys.forEach((p, i) => {
      const b = new THREE.Mesh(bodyG, sheetMat);
      b.rotation.x = Math.PI / 2;
      b.position.set(p.x, 1.0, p.z);
      b.scale.set(1.15, 1, 0.65);
      b.castShadow = !this.lowEnd;
      this.root.add(b);
      this.sheets.push(b);
      // a toe tag hanging from one foot
      const tag = this.mesh(new THREE.BoxGeometry(0.06, 0.09, 0.005), this.mat(0xf0e6c8), p.x + 0.1, 0.92, p.z + 0.98);
      tag.rotation.x = 0.3;
      if (i === 1) this.bed.copy(p);
    });
    if (!gurneys.length) this.bed.copy(this.w(11, 11));

    // The freight elevator: two steel doors with a hazard frame; lights up green when you can leave
    const lc = lift.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, lift.length));
    this.lift.copy(lc);
    const doorZ = lc.z + CELL / 2 - 0.05;
    for (const sx of [-0.5, 0.5]) this.mesh(new THREE.BoxGeometry(0.98, 2.4, 0.08), steel, lc.x + sx, 1.2, doorZ);
    const stripe = this.mat(0xf5c400, { roughness: 0.6 });
    this.mesh(new THREE.BoxGeometry(2.4, 0.15, 0.12), stripe, lc.x, 2.5, doorZ);
    this.liftMat = this.mat(0x101410, { emissive: 0x30ff60, emissiveIntensity: 0 });
    this.mesh(new THREE.BoxGeometry(0.35, 0.2, 0.06), this.liftMat, lc.x + 1.4, 1.4, doorZ);

    // Fluorescent tubes: cold, and some of them flicker
    const spots: [number, number][] = [
      [3, 3],
      [11, 3],
      [18, 3],
      [5, 7],
      [16, 7],
      [11, 11],
      [2, 11],
      [19, 11],
      [11, 14],
    ];
    for (const [gx, gz] of spots) {
      const p = this.w(gx, gz);
      const tm = this.mat(0x202428, { emissive: 0xdff4ff, emissiveIntensity: 2.2 });
      const tube = this.mesh(new THREE.BoxGeometry(1.4, 0.06, 0.14), tm, p.x, H - 0.05, p.z);
      tube.castShadow = false;
      const l = new THREE.PointLight(0xcfe6ff, 4.5, 9, 1.8);
      l.position.set(p.x, H - 0.3, p.z);
      this.root.add(l);
      this.tubes.push({ light: l, mat: tm, t: Math.random() * 5 });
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
      note('mor-tag-1', 'Étiquette — Tiroir 7', 'Une étiquette en carton attachée par un fil de fer.', '« PATIENT N° 0-07. Nom : effacé. Âge : 9 ans. Cause du décès : « réaction au traitement ». Signé : Dr Moreau. » Quelqu\'un a écrit au crayon, en tout petit : « elle n\'était pas morte quand ils l\'ont amenée ».', 3, 2),
      note('mor-tag-2', 'Étiquette — Tiroir 12', 'Une étiquette tachée, à moitié déchirée.', '« PATIENT N° 0-12. Transféré à la morgue le 3 novembre 1987, 23 h 40. Température corporelle : normale. » La case « constat de décès » est vide.', 18, 2),
      note('mor-tag-3', 'Étiquette — Chambre froide', 'Une étiquette glissée sous un drap.', '« Ne pas ouvrir les tiroirs du fond. Ne pas éteindre les néons. Si vous entendez respirer : sortez. » — Note du gardien de nuit, punaisée à l\'envers.', 2, 12),
      note('mor-tag-4', 'Étiquette — La Dormeuse', 'Une étiquette neuve, écrite d\'une main tremblante.', '« Elle s\'appelait Élise. Infirmière de nuit. Elle a voulu sortir les enfants des tiroirs, une nuit de 1987. Moreau l\'a endormie avec le même traitement. Depuis, elle fait semblant d\'être morte… comme on le lui a appris. »', 19, 14),
    ];
  }

  public supplyDrops(): { item: GameItem; pos: THREE.Vector3 }[] {
    return [
      { item: { id: 'd12-battery-1', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(9, 7, 0.02) },
      { item: { id: 'd12-battery-2', name: 'Pile', type: 'battery', description: 'Recharge 55 % de la batterie de la lampe torche.', icon: 'BatteryCharging' }, pos: this.w(14, 12, 0.02) },
      { item: { id: 'd12-food-1', name: 'Barre de céréales', type: 'food', description: 'Redonne 40 points d\'endurance.', icon: 'Cookie' }, pos: this.w(4, 14, 0.02) },
    ];
  }

  public freeSpots(n: number): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (let tries = 0; tries < n * 30 && out.length < n; tries++) {
      const gx = Math.floor(Math.random() * GX);
      const gz = Math.floor(Math.random() * GZ);
      if (!this.isFloor(gx, gz)) continue;
      const p = this.w(gx, gz);
      if (out.every((o) => o.distanceToSquared(p) > 6)) out.push(p);
    }
    return out;
  }

  // ---------------------------------------------------------------------
  // La Dormeuse
  // ---------------------------------------------------------------------
  private spawnSleeper() {
    // She lies next to the second gurney, on the floor, like one more body
    const at = this.bed.clone().add(new THREE.Vector3(1.3, 0, 0));
    const m = new MonsterAI(at, this.map.navNodes, [], this.map.doors, () => {}, 0);
    m.setFixedLook({ skin: '#b9c2be', eyes: '#d8f0ff', gown: '#e6e6de', outfit: '' }, 1.02);
    if (this.lowEnd) m.mesh.traverse((o) => (o.castShadow = false));
    this.stalker = m;
    this.scene.add(m.mesh);
    this.pose();
  }

  /** lying (1) or standing (0): she tips over sideways, from the feet */
  private pose() {
    const s = this.stalker;
    if (!s) return;
    s.mesh.rotation.z = (-Math.PI / 2) * this.lie;
    s.mesh.position.y = 0.18 * this.lie;
  }

  private watched(pl: SitePlayer) {
    const s = this.stalker!;
    if (pl.dead) return false;
    const head = s.position.clone().setY(this.lie > 0.5 ? 0.4 : 1.5);
    const eye = pl.pos.clone().setY(1.6);
    const to = head.sub(eye);
    const d = to.length();
    if (d > 22) return false;
    const cp = Math.cos(pl.pitch);
    const dir = new THREE.Vector3(-Math.sin(pl.yaw) * cp, Math.sin(pl.pitch), -Math.cos(pl.yaw) * cp);
    if (to.normalize().dot(dir) < 0.72) return false;
    return this.los(pl.pos, s.position);
  }

  private wake(onRelease: () => void, why: string) {
    if (this.woke || !this.stalker) return;
    this.woke = true;
    this.wakeT = 1.4;
    sound.playMonsterGrowl(6, 0);
    this.toast(why);
    onRelease();
  }

  public toggleUV() {
    return false;
  }

  /** noise: footsteps, doors, dropped things… a loud one near her wakes her up */
  private heard: { p: THREE.Vector3; loud: number } | null = null;
  public hear(origin: THREE.Vector3, loudness: number) {
    if (!this.stalker || this.woke) return;
    const d = Math.hypot(origin.x - this.stalker.position.x, origin.z - this.stalker.position.z);
    if (d < loudness * 0.7) this.heard = { p: origin.clone(), loud: loudness };
  }

  public hint(p: THREE.Vector3): string | null {
    if (Math.hypot(this.lift.x - p.x, this.lift.z - p.z) < 2.6)
      return this.found >= TAG_IDS.length ? "[E] Appeler le monte-charge et remonter" : `Le monte-charge ne répond pas… il manque des étiquettes (${this.found}/${TAG_IDS.length})`;
    return null;
  }

  public interact(p: THREE.Vector3, _who = 0): SiteAction | null {
    if (Math.hypot(this.lift.x - p.x, this.lift.z - p.z) < 2.6) {
      if (this.found < TAG_IDS.length) return { msg: `Le monte-charge est bloqué. Il faut les 4 étiquettes des patients disparus (${this.found}/${TAG_IDS.length}).` };
      this.ending = 'MORGUE';
      return { ending: 'MORGUE' } as SiteAction;
    }
    return null;
  }

  public objective(): string {
    if (this.found >= TAG_IDS.length) return 'Les 4 étiquettes sont là. Prenez le monte-charge (au sud).';
    return `Retrouvez les étiquettes des patients disparus : ${this.found}/${TAG_IDS.length}${this.woke ? ' · ne quittez pas la Dormeuse des yeux' : ' · ne faites pas de bruit'}`;
  }

  public update(delta: number, pls: SitePlayer[], listener: Listener, onCatch: (i: number) => void, onRelease: () => void) {
    if (this.found !== this.lastFound) {
      this.lastFound = this.found;
      if (this.found >= TAG_IDS.length) this.toast('🛗 Quelque part au sud, le monte-charge se remet en marche avec un grondement.');
      // picking up the 3rd tag is too much noise: she wakes up anyway
      if (this.found >= 3) this.wake(onRelease, '🧊 Un drap glisse sur le sol, derrière vous. Quelque chose s\'est levé.');
    }
    this.visuals(delta);
    const s = this.stalker;
    if (!s) return;
    const alive = pls.filter((x) => !x.dead);
    if (!alive.length) return;
    const dist = (x: SitePlayer) => Math.hypot(x.pos.x - s.position.x, x.pos.z - s.position.z);
    const pl = alive.sort((a, b) => dist(a) - dist(b))[0];

    if (!this.woke) {
      // asleep: breathing you can hear up close, and noise wakes her
      this.breathCd -= delta;
      if (dist(pl) < 4 && this.breathCd <= 0) {
        this.breathCd = 5;
        sound.playBreath(0.6);
        if (!this.tipped) {
          this.tipped = true;
          this.toast('🧊 Ce corps-là… respire. Ne faites pas de bruit. Accroupi [C], marchez doucement.');
        }
      }
      if (this.heard) {
        const h = this.heard;
        this.heard = null;
        this.wake(onRelease, h.loud >= 12 ? '🧊 Le bruit résonne sur le carrelage… Un des corps vient de bouger.' : '🧊 Un drap remue. Elle vous a entendu.');
      }
      return;
    }

    // waking up: she sits up slowly (you have a moment)
    if (this.wakeT > 0) {
      this.wakeT -= delta;
      this.lie = Math.max(0, this.lie - delta * 0.7);
      this.pose();
      return;
    }

    // Watched: she drops to the floor and plays dead
    const seen = alive.some((x) => this.watched(x));
    if (seen) {
      if (!this.dead) {
        this.dead = true;
        sound.playDistantSlam(0);
      }
      this.lie = Math.min(1, this.lie + delta * 5);
      this.pose();
      return;
    }
    // Not watched: she gets up (fast), then comes
    if (this.dead) {
      this.dead = false;
      sound.playMonsterFootstep(Math.max(1, dist(pl)), 0, true);
    }
    if (this.lie > 0) {
      this.lie = Math.max(0, this.lie - delta * 2.2);
      this.pose();
      if (this.lie > 0.15) return;
    }
    const sp = [3.0, 3.0, 3.5, 4.0, 4.5, 5.0][this.difficulty] ?? 3.6;
    this.pathT -= delta;
    if (this.pathT <= 0 || !this.path.length) {
      this.pathT = 0.4;
      this.path = this.findPath(s.position, pl.pos);
    }
    while (this.path.length > 1 && Math.hypot(this.path[0].x - s.position.x, this.path[0].z - s.position.z) < 0.5) this.path.shift();
    s.driveToward(this.path[0] ?? pl.pos, sp, delta, [], listener, false);
    pls.forEach((x, i) => {
      if (!x.dead && s.state !== 'STUNNED' && dist(x) < 1.1) onCatch(i);
    });
  }

  public mirror(delta: number) {
    this.visuals(delta);
    this.pose();
  }

  private visuals(delta: number) {
    const ready = this.found >= TAG_IDS.length;
    this.liftMat.emissiveIntensity = ready ? 1.6 + Math.sin(performance.now() * 0.005) * 0.6 : 0;
    // flickering neons (more of them once she's awake)
    for (const tb of this.tubes) {
      tb.t -= delta;
      if (tb.t <= 0) tb.t = Math.random() < (this.woke ? 0.25 : 0.08) ? 0.08 + Math.random() * 0.15 : 1 + Math.random() * 4;
      const off = tb.t < 0.2 && Math.random() < 0.7;
      tb.light.intensity = off ? 0.3 : 4.5;
      tb.mat.emissiveIntensity = off ? 0.2 : 2.2;
    }
    // now and then, a body twitches under its sheet
    this.twitchT -= delta;
    if (this.twitchT <= 0 && this.sheets.length) {
      this.twitchT = 9 + Math.random() * 10;
      this.twitch = { m: this.sheets[Math.floor(Math.random() * this.sheets.length)], t: 0.5 };
    }
    if (this.twitch) {
      this.twitch.t -= delta;
      this.twitch.m.rotation.z = this.twitch.t > 0 ? Math.sin(this.twitch.t * 60) * 0.04 : 0;
      if (this.twitch.t <= 0) this.twitch = null;
    }
  }

  public netState(): MorgueNet {
    return { w: this.woke, d: this.lie > 0.5, f: this.found };
  }
  public netApply(n: MorgueNet) {
    if (!n) return;
    this.woke = n.w;
    this.lie = n.d ? 1 : 0;
  }

  public dispose() {
    const mine = new Set(this.boxes);
    this.map.collisionBoxes = this.map.collisionBoxes.filter((b) => !mine.has(b));
    this.scene.remove(this.root);
    this.stalker = null;
    this.disposables.forEach((d) => d.dispose());
  }
}
