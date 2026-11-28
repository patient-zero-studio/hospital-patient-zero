import * as THREE from 'three';
import type { CollisionBox, MapData } from './MapBuilder';
import { MonsterAI, Listener } from './MonsterAI';
import { sound } from '../audio/SoundSystem';
import { GameItem } from '../types';
import type { SiteAction, SitePlayer } from './SiteB';

/**
 * ⛄ « BATAILLE DE BOULES DE NEIGE » (Christmas, 2 players online)
 * The snowy courtyard behind Saint-Aurore. Snow forts to hide behind, and
 * snowballs ([Clic] or [E]). The first one hit 5 times loses. After a while
 * the Patient Zéro wanders into the courtyard: a snowball stuns him, but if he
 * grabs you, your opponent scores. The host runs the fight; the guest mirrors it.
 */
const OX = 3000;
const OZ = 0;
const W = 30; // x
const D = 24; // z
export const SNOW_WIN = 5;
const FIGHT_TIME = 180;
const COUNTDOWN = 5;
const PZ_AT = 45;
const PZ_BACK = 22;
const COOLDOWN = 0.6;
const SPEED = 17;
const GRAVITY = 7;

type Phase = 'count' | 'fight' | 'over';
type Side = 'host' | 'guest';
/** who won: host / guest / draw */
export type SnowResult = 'host' | 'guest' | 'draw';

interface Ball {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  by: 0 | 1;
  life: number;
}

export interface SnowNet {
  ph: Phase;
  t: number;
  sc: [number, number];
  /** times each side got hit (the guest uses it to flash its screen) */
  ht: [number, number];
  b: number[];
  res: SnowResult | null;
  pz: number;
}

export class SnowFight {
  public readonly start = new THREE.Vector3(0, 1.72, 0);
  public readonly startYaw = Math.PI;
  /** where the guest starts (the other side of the courtyard) */
  public readonly guestStart = new THREE.Vector3();
  public stalker: MonsterAI | null = null;
  public noteDrops: { item: GameItem; pos: THREE.Vector3 }[] = [];
  public flash = 0;
  public uv = false;
  public guest = false;
  public ending: null = null;
  public phase: Phase = 'count';
  public timer = COUNTDOWN;
  public score: [number, number] = [0, 0];
  public hits: [number, number] = [0, 0];
  public result: SnowResult | null = null;
  /** which side this client plays (for the splat on screen) */
  public mySide: 0 | 1 = 0;

  private root = new THREE.Group();
  private boxes: CollisionBox[] = [];
  private disposables: { dispose: () => void }[] = [];
  private balls: Ball[] = [];
  private ballMeshes: THREE.Mesh[] = [];
  private ballGeo: THREE.SphereGeometry;
  private ballMat: THREE.MeshStandardMaterial;
  private cool: [number, number] = [0, 0];
  private fightT = 0;
  private pzT = 0;
  private pzOn = false;
  private pzStun = 0;
  private seenHits: [number, number] = [0, 0];
  private splat: THREE.Mesh | null = null;
  private splatT = 0;
  private puffs: { m: THREE.Points; t: number; v: THREE.Vector3[] }[] = [];
  private flakes: THREE.Points;
  private gates: THREE.Vector3[] = [];
  private r: () => number;
  private dotTex: THREE.Texture | null = null;

  constructor(
    private map: MapData,
    private scene: THREE.Scene,
    private difficulty: number,
    private lowEnd: boolean,
    private toast: (msg: string) => void,
    seed: number
  ) {
    let s = Math.max(1, Math.floor(seed * 2147483646));
    this.r = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    this.start.set(OX, 1.72, OZ + D / 2 - 2.5);
    this.guestStart.set(OX, 1.72, OZ - D / 2 + 2.5);
    this.ballGeo = this.track(new THREE.SphereGeometry(0.11, 10, 8));
    this.ballMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, emissive: 0x8ab0d0, emissiveIntensity: 0.25 }));
    this.flakes = this.build();
    this.scene.add(this.root);
    this.spawnPZ();
  }

  private track<T extends { dispose: () => void }>(o: T): T {
    this.disposables.push(o);
    return o;
  }
  private mat(color: number, opts: THREE.MeshStandardMaterialParameters = {}) {
    return this.track(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }));
  }
  private mesh(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.root) {
    const me = new THREE.Mesh(this.track(geo), m);
    me.position.set(x, y, z);
    me.castShadow = !this.lowEnd;
    me.receiveShadow = true;
    parent.add(me);
    return me;
  }
  /** a solid box: mesh + collision */
  private wall(x0: number, z0: number, x1: number, z1: number, h: number, m: THREE.Material) {
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    this.mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), m, OX + cx, h / 2, OZ + cz);
    const b: CollisionBox = { min: new THREE.Vector3(OX + x0, 0, OZ + z0), max: new THREE.Vector3(OX + x1, h, OZ + z1) };
    this.boxes.push(b);
    this.map.collisionBoxes.push(b);
  }

  // ---------------------------------------------------------------------
  // The courtyard
  // ---------------------------------------------------------------------
  private build() {
    const snow = this.mat(0xeef3fa, { roughness: 0.95 });
    const brick = this.mat(0x5a3a30, { roughness: 0.95 });
    const fortM = this.mat(0xdfe8f2, { roughness: 0.9 });
    // snowy ground with gentle bumps
    const groundGeo = new THREE.PlaneGeometry(W + 8, D + 8, 40, 32);
    const gp = groundGeo.attributes.position;
    for (let i = 0; i < gp.count; i++) gp.setZ(i, Math.sin(gp.getX(i) * 0.9) * Math.cos(gp.getY(i) * 0.7) * 0.05 + this.r() * 0.02);
    groundGeo.computeVertexNormals();
    const ground = this.mesh(groundGeo, snow, OX, 0, OZ);
    ground.rotation.x = -Math.PI / 2;
    ground.castShadow = false;
    // hospital walls all around (with lit windows)
    const H = 6;
    this.wall(-W / 2 - 1, -D / 2 - 1, W / 2 + 1, -D / 2, H, brick);
    this.wall(-W / 2 - 1, D / 2, W / 2 + 1, D / 2 + 1, H, brick);
    this.wall(-W / 2 - 1, -D / 2, -W / 2, D / 2, H, brick);
    this.wall(W / 2, -D / 2, W / 2 + 1, D / 2, H, brick);
    const winOn = this.mat(0xffd890, { emissive: 0xffb84a, emissiveIntensity: 1.1 });
    const winOff = this.mat(0x141820, { roughness: 0.3, metalness: 0.3 });
    for (let i = 0; i < 10; i++) {
      const x = -W / 2 + 2 + i * ((W - 4) / 9);
      for (const [z, ry] of [[-D / 2 + 0.01, 0], [D / 2 - 0.01, Math.PI]] as const) {
        const w = this.mesh(new THREE.PlaneGeometry(1.1, 1.4), this.r() < 0.45 ? winOn : winOff, OX + x, 3.6, OZ + z);
        w.rotation.y = ry;
        w.castShadow = false;
      }
    }
    // snow on top of the walls
    for (const [x, z, w, d] of [[0, -D / 2 - 0.5, W + 2, 1.2], [0, D / 2 + 0.5, W + 2, 1.2], [-W / 2 - 0.5, 0, 1.2, D], [W / 2 + 0.5, 0, 1.2, D]] as const)
      this.mesh(new THREE.BoxGeometry(w, 0.25, d), snow, OX + x, H + 0.1, OZ + z);
    // gates where the Patient Zéro comes in (east and west)
    const dark = this.mat(0x050505, { roughness: 1 });
    for (const sx of [-1, 1]) {
      const g = this.mesh(new THREE.PlaneGeometry(2.2, 3), dark, OX + sx * (W / 2 - 0.02), 1.5, OZ);
      g.rotation.y = -sx * Math.PI / 2;
      this.gates.push(new THREE.Vector3(OX + sx * (W / 2 - 1.2), 0, OZ));
    }
    // snow forts: low walls to crouch behind (both camps get the same)
    const forts: [number, number, number, number][] = [
      [-6, 6.5, -2.5, 7.3], [2.5, 6.5, 6, 7.3], [-1.2, 3.2, 1.2, 4], [-11, 2, -10.2, 6], [10.2, 2, 11, 6],
      [-6, -7.3, -2.5, -6.5], [2.5, -7.3, 6, -6.5], [-1.2, -4, 1.2, -3.2], [-11, -6, -10.2, -2], [10.2, -6, 11, -2],
      [-7, -0.5, -4.5, 0.5], [4.5, -0.5, 7, 0.5],
    ];
    for (const [x0, z0, x1, z1] of forts) {
      this.wall(x0, z0, x1, z1, 1.05, fortM);
      // rounded top made of packed snowballs
      const n = Math.max(2, Math.round(Math.max(x1 - x0, z1 - z0) / 0.45));
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const x = x0 + (x1 - x0) * (x1 - x0 > z1 - z0 ? u : 0.5);
        const z = z0 + (z1 - z0) * (x1 - x0 > z1 - z0 ? 0.5 : u);
        this.mesh(new THREE.SphereGeometry(0.28, 8, 6), fortM, OX + x, 1.05, OZ + z).scale.set(1, 0.55, 1);
      }
    }
    // snowmen, pines with lights, lampposts
    const coal = this.mat(0x111111);
    const carrot = this.mat(0xff7a1a);
    for (const [x, z, ry] of [[-12.5, 9.5, 2.4], [12.5, -9.5, -0.7], [12.5, 9.5, -2.4], [-12.5, -9.5, 0.7]] as const) {
      const sm = new THREE.Group();
      sm.position.set(OX + x, 0, OZ + z);
      sm.rotation.y = ry;
      this.root.add(sm);
      this.mesh(new THREE.SphereGeometry(0.5, 14, 12), snow, 0, 0.45, 0, sm);
      this.mesh(new THREE.SphereGeometry(0.36, 14, 12), snow, 0, 1.12, 0, sm);
      this.mesh(new THREE.SphereGeometry(0.25, 14, 12), snow, 0, 1.6, 0, sm);
      this.mesh(new THREE.ConeGeometry(0.05, 0.26, 8), carrot, 0, 1.6, 0.32, sm).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) this.mesh(new THREE.SphereGeometry(0.035, 8, 6), coal, s * 0.09, 1.68, 0.22, sm);
      // creepy: the eyes glow a little
      for (const s of [-1, 1]) this.mesh(new THREE.SphereGeometry(0.012, 6, 4), this.mat(0xff2a1a, { emissive: 0xff1a00, emissiveIntensity: 2 }), s * 0.09, 1.68, 0.255, sm);
      const hat = this.mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.25, 14), coal, 0, 1.9, 0, sm);
      hat.rotation.z = 0.15;
      this.boxes.push({ min: new THREE.Vector3(OX + x - 0.5, 0, OZ + z - 0.5), max: new THREE.Vector3(OX + x + 0.5, 2, OZ + z + 0.5) });
      this.map.collisionBoxes.push(this.boxes[this.boxes.length - 1]);
    }
    const pine = this.mat(0x1d4a2a, { roughness: 0.9 });
    const bulbCols = [0xff2a2a, 0x2aff5a, 0xffd21a, 0x3a8aff];
    for (const [x, z] of [[-13.5, -4.5], [13.5, 4.5]] as const) {
      this.mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.8, 8), this.mat(0x4a2a1a), OX + x, 0.4, OZ + z);
      for (let k = 0; k < 4; k++) this.mesh(new THREE.ConeGeometry(1.4 - k * 0.3, 1.3, 12), pine, OX + x, 1.2 + k * 0.75, OZ + z);
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4;
        const y = 0.9 + (i / 16) * 2.8;
        const r = 1.25 - (y - 0.9) * 0.36;
        const c = bulbCols[i % 4];
        this.mesh(new THREE.SphereGeometry(0.06, 8, 6), this.mat(c, { emissive: c, emissiveIntensity: 1.6 }), OX + x + Math.cos(a) * r, y, OZ + z + Math.sin(a) * r).castShadow = false;
      }
      this.mesh(new THREE.OctahedronGeometry(0.22), this.mat(0xffd21a, { emissive: 0xffb000, emissiveIntensity: 1.5 }), OX + x, 4.25, OZ + z);
      this.boxes.push({ min: new THREE.Vector3(OX + x - 1, 0, OZ + z - 1), max: new THREE.Vector3(OX + x + 1, 4, OZ + z + 1) });
      this.map.collisionBoxes.push(this.boxes[this.boxes.length - 1]);
    }
    const lampM = this.mat(0x1a1a1a, { metalness: 0.6, roughness: 0.4 });
    const bulb = this.mat(0xfff0c0, { emissive: 0xffd890, emissiveIntensity: 2 });
    for (const [x, z] of [[-8, -10], [8, 10], [-8, 10], [8, -10], [0, 0.0]] as const) {
      if (x === 0) continue;
      this.mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8), lampM, OX + x, 1.8, OZ + z);
      this.mesh(new THREE.SphereGeometry(0.2, 10, 8), bulb, OX + x, 3.7, OZ + z).castShadow = false;
      const l = new THREE.PointLight(0xffd8a0, this.lowEnd ? 10 : 16, 16, 1.6);
      l.position.set(OX + x, 3.6, OZ + z);
      this.root.add(l);
    }
    const moon = new THREE.DirectionalLight(0x9ab0e0, 1.2);
    moon.position.set(OX - 10, 20, OZ + 6);
    moon.target.position.set(OX, 0, OZ);
    this.root.add(moon, moon.target);
    // falling snow
    const n = this.lowEnd ? 500 : 1200;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = OX + (this.r() - 0.5) * (W + 4);
      pos[i * 3 + 1] = this.r() * 9;
      pos[i * 3 + 2] = OZ + (this.r() - 0.5) * (D + 4);
    }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // round, soft flakes (not squares)
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const dg = dot.getContext('2d')!;
    const grad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = grad;
    dg.fillRect(0, 0, 32, 32);
    this.dotTex = this.track(new THREE.CanvasTexture(dot));
    const flakes = new THREE.Points(geo, this.track(new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, map: this.dotTex, transparent: true, opacity: 0.9, depthWrite: false })));
    this.root.add(flakes);
    return flakes;
  }

  private spawnPZ() {
    const m = new MonsterAI(this.gates[0].clone(), this.map.navNodes, [], this.map.doors, () => {}, 0);
    if (this.lowEnd) m.mesh.traverse((o) => (o.castShadow = false));
    this.scene.add(m.mesh);
    this.stalker = m;
    this.park();
  }
  private park() {
    if (!this.stalker) return;
    this.stalker.placeAt(OX, OZ + 300);
    this.stalker.mesh.visible = false;
    this.pzOn = false;
  }
  private arrive() {
    if (!this.stalker) return;
    const g = this.gates[Math.floor(this.r() * this.gates.length)];
    this.stalker.placeAt(g.x, g.z);
    this.stalker.mesh.visible = true;
    this.stalker.state = 'CHASE';
    this.pzOn = true;
    sound.playMonsterChaseRoar();
    this.toast('😱 Le Patient Zéro entre dans la cour ! Une boule de neige l\'assomme… mais s\'il t\'attrape, ton adversaire marque !');
  }
  public owns(m: MonsterAI) {
    return m === this.stalker;
  }

  // ---------------------------------------------------------------------
  // Engine hooks
  // ---------------------------------------------------------------------
  public toggleUV() {
    return false;
  }
  public hear(_origin: THREE.Vector3, _loudness: number) {}
  public hint(_p: THREE.Vector3): string | null {
    return this.phase === 'fight' ? '[Clic] ou [E] Lancer une boule de neige' : null;
  }
  public interact(_p: THREE.Vector3, _who = 0): SiteAction | null {
    return null;
  }
  public supplyDrops(): { item: GameItem; pos: THREE.Vector3 }[] {
    return [];
  }
  public freeSpots(n: number): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < n * 20 && out.length < n; i++) {
      const p = new THREE.Vector3(OX + (this.r() - 0.5) * (W - 3), 0, OZ + (this.r() - 0.5) * (D - 3));
      if (this.boxes.some((b) => p.x > b.min.x - 0.6 && p.x < b.max.x + 0.6 && p.z > b.min.z - 0.6 && p.z < b.max.z + 0.6)) continue;
      out.push(p);
    }
    return out;
  }
  public objective(): string {
    const [a, b] = this.mySide === 0 ? this.score : [this.score[1], this.score[0]];
    if (this.phase === 'count') return `⛄ BATAILLE DE BOULES DE NEIGE — ça commence dans ${Math.max(1, Math.ceil(this.timer))}…`;
    if (this.phase === 'over') return `⛄ Fin de la bataille : ${a} — ${b}`;
    return `⛄ Toi ${a} — ${b} Adversaire · premier à ${SNOW_WIN} · ${Math.max(0, Math.ceil(this.timer))} s · [Clic] lancer`;
  }

  /** a throw (host side; the guest's throws arrive by the network) */
  public throwBall(side: Side, origin: THREE.Vector3, dir: THREE.Vector3) {
    if (this.phase !== 'fight') return false;
    const i = side === 'host' ? 0 : 1;
    if (this.cool[i] > 0) return false;
    this.cool[i] = COOLDOWN;
    const d = dir.clone().normalize();
    this.balls.push({ pos: origin.clone().addScaledVector(d, 0.45), vel: d.multiplyScalar(SPEED).add(new THREE.Vector3(0, 2.2, 0)), by: i as 0 | 1, life: 2.5 });
    sound.playSnowball(false, 0);
    return true;
  }

  private hitBox(p: THREE.Vector3) {
    if (p.y <= 0.05) return true;
    for (const b of this.boxes) if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && p.y < b.max.y) return true;
    return false;
  }
  private puff(at: THREE.Vector3) {
    const n = 18;
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const m = new THREE.Points(geo, this.track(new THREE.PointsMaterial({ color: 0xffffff, size: 0.08, map: this.dotTex, transparent: true, depthWrite: false })));
    m.position.copy(at);
    this.root.add(m);
    this.puffs.push({ m, t: 0.6, v: Array.from({ length: n }, () => new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(2.4)) });
  }

  public update(delta: number, pls: SitePlayer[], listener: Listener, _onCatch: (i: number, m?: MonsterAI) => void, _onRelease: () => void) {
    this.cool[0] = Math.max(0, this.cool[0] - delta);
    this.cool[1] = Math.max(0, this.cool[1] - delta);
    this.timer -= delta;
    if (this.phase === 'count') {
      if (this.timer <= 0) {
        this.phase = 'fight';
        this.timer = FIGHT_TIME;
        this.toast('⛄ C\'EST PARTI ! [Clic] ou [E] pour lancer. Accroupis-toi derrière les forts. Premier touché 5 fois = perdu !');
      }
    } else if (this.phase === 'fight') {
      this.fightT += delta;
      if (this.timer <= 0) this.finish(this.score[0] === this.score[1] ? 'draw' : this.score[0] > this.score[1] ? 'host' : 'guest');
    }
    // snowballs
    // small steps, so a fast ball can't jump over someone on a slow frame
    const steps = Math.max(1, Math.ceil((SPEED * delta) / 0.18));
    for (let k = 0; k < steps; k++) this.stepBalls(delta / steps, pls, listener);
    this.balls = this.balls.filter((b) => b.life > 0);
    this.updatePZ(delta, pls, listener);
    this.visuals(delta);
  }

  private stepBalls(delta: number, pls: SitePlayer[], listener: Listener) {
    for (const b of this.balls) {
      if (b.life <= 0) continue;
      b.life -= delta;
      b.vel.y -= GRAVITY * delta;
      b.pos.addScaledVector(b.vel, delta);
      if (this.phase !== 'fight') continue;
      // the opponent: a capsule from the feet to the head (lower when crouching)
      const ti = b.by === 0 ? 1 : 0;
      const t = pls[ti];
      if (t && !t.dead) {
        const top = t.crouch ? 1.05 : 1.65;
        const y = THREE.MathUtils.clamp(b.pos.y, 0.15, top);
        if (Math.hypot(b.pos.x - t.pos.x, b.pos.z - t.pos.z) < 0.42 && Math.abs(b.pos.y - y) < 0.3) {
          b.life = 0;
          this.score[b.by]++;
          this.hits[ti]++;
          this.puff(b.pos);
          sound.playSnowball(true, 1);
          this.toast(`❄️ ${b.by === 0 ? 'L\'hôte' : 'L\'invité'} touche ! ${this.score[0]} — ${this.score[1]}`);
          if (this.score[b.by] >= SNOW_WIN) this.finish(b.by === 0 ? 'host' : 'guest');
          continue;
        }
      }
      // the Patient Zéro gets knocked out
      const m = this.stalker;
      if (m && this.pzOn && this.pzStun <= 0 && Math.hypot(b.pos.x - m.position.x, b.pos.z - m.position.z) < 0.55 && b.pos.y < 2.3) {
        b.life = 0;
        this.pzStun = 4;
        m.stun(4);
        this.puff(b.pos);
        sound.playSnowball(true, 1);
        this.toast(`🥶 ${b.by === 0 ? 'L\'hôte' : 'L\'invité'} assomme le Patient Zéro avec une boule de neige !`);
        continue;
      }
      if (this.hitBox(b.pos)) {
        b.life = 0;
        this.puff(b.pos);
        const d = Math.hypot(b.pos.x - listener.pos.x, b.pos.z - listener.pos.z);
        sound.playSnowball(true, d);
      }
    }
  }

  private updatePZ(delta: number, pls: SitePlayer[], listener: Listener) {
    const m = this.stalker;
    if (!m) return;
    if (this.phase !== 'fight') {
      if (this.pzOn) m.driveToward(m.position, 0, delta, this.boxes, listener, false);
      return;
    }
    if (!this.pzOn) {
      this.pzT -= delta;
      if (this.difficulty >= 2 && this.fightT >= PZ_AT && this.pzT <= 0) this.arrive();
      return;
    }
    if (this.pzStun > 0) {
      this.pzStun -= delta;
      m.driveToward(m.position, 0, delta, this.boxes, listener, false);
      if (this.pzStun <= 0) m.state = 'CHASE';
      return;
    }
    const alive = pls.map((p, i) => ({ p, i })).filter((x) => !x.p.dead);
    const prey = alive.sort((a, b) => a.p.pos.distanceTo(m.position) - b.p.pos.distanceTo(m.position))[0];
    if (!prey) return;
    const speed = [3.2, 3.2, 3.4, 3.7, 4.0, 4.3][this.difficulty] ?? 3.4;
    m.driveToward(prey.p.pos.clone().setY(0), speed, delta, this.boxes, listener, true);
    if (Math.hypot(prey.p.pos.x - m.position.x, prey.p.pos.z - m.position.z) < 1.1) {
      // got one! the other player scores
      const other = prey.i === 0 ? 1 : 0;
      this.score[other]++;
      this.hits[prey.i]++;
      sound.playJumpscareStinger();
      this.toast(`😱 Le Patient Zéro attrape ${prey.i === 0 ? 'l\'hôte' : 'l\'invité'} ! Point pour ${other === 0 ? 'l\'hôte' : 'l\'invité'} : ${this.score[0]} — ${this.score[1]}`);
      this.park();
      this.pzT = PZ_BACK;
      if (this.score[other] >= SNOW_WIN) this.finish(other === 0 ? 'host' : 'guest');
    }
  }

  private finish(res: SnowResult) {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.result = res;
    this.balls = [];
    this.park();
  }

  /** the guest: the state comes from the host */
  public mirror(delta: number) {
    this.visuals(delta);
  }

  /** shared visuals: falling snow, balls, puffs, my splat */
  private visuals(delta: number) {
    const a = this.flakes.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) - delta * (0.6 + (i % 5) * 0.12);
      if (y < 0) y += 9;
      a.setY(i, y);
    }
    a.needsUpdate = true;
    while (this.ballMeshes.length < this.balls.length) {
      const m = new THREE.Mesh(this.ballGeo, this.ballMat);
      m.castShadow = false;
      this.root.add(m);
      this.ballMeshes.push(m);
    }
    this.ballMeshes.forEach((m, i) => {
      m.visible = i < this.balls.length;
      if (m.visible) m.position.copy(this.balls[i].pos);
    });
    for (const p of this.puffs) {
      p.t -= delta;
      const age = 0.6 - p.t;
      const pa = p.m.geometry.attributes.position as THREE.BufferAttribute;
      p.v.forEach((v, i) => pa.setXYZ(i, v.x * age, v.y * age - age * age * 2, v.z * age));
      pa.needsUpdate = true;
      (p.m.material as THREE.PointsMaterial).opacity = Math.max(0, p.t / 0.6);
      if (p.t <= 0) p.m.removeFromParent();
    }
    this.puffs = this.puffs.filter((p) => p.t > 0);
    // got hit: snow on my screen
    if (this.hits[this.mySide] > this.seenHits[this.mySide]) {
      this.seenHits = [...this.hits];
      this.splatT = 1.2;
      sound.playSnowball(true, 0);
    }
    if (this.splat) {
      this.splatT = Math.max(0, this.splatT - delta);
      (this.splat.material as THREE.MeshBasicMaterial).opacity = Math.min(0.85, this.splatT);
      this.splat.visible = this.splatT > 0;
    }
  }

  /** the white splat glued in front of the camera when you get hit */
  public attachCamera(cam: THREE.Camera) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(240,248,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.arc(128 + Math.cos(i * 0.7) * 60 * Math.random(), 128 + Math.sin(i * 1.3) * 60 * Math.random(), 50 + Math.random() * 40, 0, Math.PI * 2);
      g.fill();
    }
    const tex = this.track(new THREE.CanvasTexture(c));
    const m = new THREE.Mesh(this.track(new THREE.PlaneGeometry(0.36, 0.36)), this.track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false })));
    m.position.set(0.05, -0.02, -0.3);
    m.renderOrder = 999;
    m.visible = false;
    cam.add(m);
    // things glued to the camera only render if the camera is in the scene
    if (!cam.parent) this.scene.add(cam);
    this.splat = m;
  }

  public netState(): SnowNet {
    const b: number[] = [];
    for (const x of this.balls) b.push(Math.round(x.pos.x * 100) / 100, Math.round(x.pos.y * 100) / 100, Math.round(x.pos.z * 100) / 100);
    return { ph: this.phase, t: Math.round(this.timer * 10) / 10, sc: [...this.score], ht: [...this.hits], b, res: this.result, pz: this.pzOn ? 1 : 0 };
  }
  public netApply(n: SnowNet) {
    this.phase = n.ph;
    this.timer = n.t;
    this.score = [n.sc[0], n.sc[1]];
    this.hits = [n.ht[0], n.ht[1]];
    this.result = n.res;
    const nb = n.b.length / 3;
    // impacts the guest didn't see: a puff where a ball vanished
    if (nb < this.balls.length) for (let i = nb; i < this.balls.length; i++) this.puff(this.balls[i].pos);
    this.balls = Array.from({ length: nb }, (_, i) => ({ pos: new THREE.Vector3(n.b[i * 3], n.b[i * 3 + 1], n.b[i * 3 + 2]), vel: new THREE.Vector3(), by: 0, life: 1 }));
    if (this.stalker) this.stalker.mesh.visible = !!n.pz;
  }

  public dispose() {
    this.splat?.removeFromParent();
    this.root.removeFromParent();
    if (this.stalker) this.stalker.mesh.removeFromParent();
    const mine = new Set(this.boxes);
    this.map.collisionBoxes = this.map.collisionBoxes.filter((b) => !mine.has(b));
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}
