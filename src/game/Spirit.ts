import * as THREE from 'three';
import type { CollisionBox } from './MapBuilder';
import { sound } from '../audio/SoundSystem';

/**
 * 🎃💘🐟 Festive spirits: one floating creature per event, hidden in the level.
 * It drifts slowly (through walls, it's a spirit) and looks around.
 *  - if it SEES you (in front of it, nothing in between, you're not hidden), it
 *    "charges" for a second then plays its trick (the engine decides what: scream,
 *    arrow, paper fish in your back…). Then it flies off and rests a bit.
 *  - sneak up on it from BEHIND and touch it: caught! It pops and drops treats.
 * After 3 tricks it's had its fun and leaves the level.
 */
export type SpiritKind = 'pumpkin' | 'cupid' | 'fish' | 'bunny' | 'jester' | 'radio' | 'gull' | 'leprechaun' | 'satchel';

const SPIRIT_COLOR: Record<SpiritKind, number> = {
  pumpkin: 0xff7a1a,
  cupid: 0xff4a8a,
  fish: 0x3ac8ff,
  bunny: 0xc8ffb0,
  jester: 0xe879f9,
  radio: 0x22d3ee,
  gull: 0xfff2c0,
  leprechaun: 0x4ade80,
  satchel: 0xf59e0b,
};
type Track = <T extends { dispose: () => void }>(o: T) => T;
type Phase = 'drift' | 'warn' | 'rest' | 'gone';

export const SPIRIT_REWARD = 15;
const SIGHT = 9;
const CONE = Math.cos((55 * Math.PI) / 180);
const WARN_TIME = 0.9;
const REST_TIME = 18;
const MAX_TRICKS = 3;

export interface SpiritEvents {
  /** it saw you: play the trick */
  spotted(): void;
  /** you touched it from behind */
  caught(): void;
  /** it has had its fun and leaves */
  left(): void;
  /** a new place to float to */
  respot(): THREE.Vector3 | null;
}

/** does the segment a→b go through a wall / furniture? */
const blocked = (a: THREE.Vector3, b: THREE.Vector3, boxes: CollisionBox[]) => {
  const d = new THREE.Vector3().subVectors(b, a);
  for (const bx of boxes) {
    if (bx.disabled) continue;
    let t0 = 0;
    let t1 = 1;
    let hit = true;
    for (const ax of ['x', 'y', 'z'] as const) {
      const o = a[ax];
      const v = d[ax];
      const lo = bx.min[ax];
      const hi = bx.max[ax];
      if (Math.abs(v) < 1e-9) {
        if (o < lo || o > hi) {
          hit = false;
          break;
        }
        continue;
      }
      let ta = (lo - o) / v;
      let tb = (hi - o) / v;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t0 > t1) {
        hit = false;
        break;
      }
    }
    if (hit) return true;
  }
  return false;
};

export class FestiveSpirit {
  public group = new THREE.Group();
  public phase: Phase = 'drift';
  private body = new THREE.Group();
  private disposables: { dispose: () => void }[] = [];
  private flappers: THREE.Object3D[] = [];
  private glowMat: THREE.MeshBasicMaterial;
  private light: THREE.PointLight;
  private t = Math.random() * 10;
  private phaseT = 0;
  private tricks = 0;
  private target: THREE.Vector3;
  private floorY: number;
  private yaw = Math.random() * Math.PI * 2;
  private cryT = 4;
  private scan = 0;

  constructor(
    public kind: SpiritKind,
    pos: THREE.Vector3,
    private boxes: () => CollisionBox[],
    private events: SpiritEvents
  ) {
    this.floorY = pos.y;
    this.group.position.copy(pos).setY(pos.y + 1.6);
    this.target = pos.clone();
    this.group.add(this.body);
    const track: Track = (o) => {
      this.disposables.push(o);
      return o;
    };
    const color = SPIRIT_COLOR[kind];
    this.glowMat = track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false }));
    const halo = new THREE.Mesh(track(new THREE.SphereGeometry(0.5, 16, 12)), this.glowMat);
    this.body.add(halo);
    this.light = new THREE.PointLight(color, 0.9, 5, 2);
    this.body.add(this.light);
    if (kind === 'pumpkin') this.buildPumpkin(track);
    else if (kind === 'cupid') this.buildCupid(track);
    else if (kind === 'bunny') this.buildBunny(track);
    else if (kind === 'jester') this.buildJester(track);
    else if (kind === 'radio') this.buildRadio(track);
    else if (kind === 'gull') this.buildGull(track);
    else if (kind === 'leprechaun') this.buildLeprechaun(track);
    else if (kind === 'satchel') this.buildSatchel(track);
    else this.buildFish(track);
  }

  // ---------------------------------------------------------------------
  // The models (≈ 0.8 m)
  // ---------------------------------------------------------------------
  private mesh(p: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    p.add(m);
    return m;
  }

  /** 🎃 a carved pumpkin with a ghostly sheet under it */
  private buildPumpkin(track: Track) {
    const orange = track(new THREE.MeshStandardMaterial({ color: 0xe8650e, roughness: 0.6, emissive: 0x3a1200, emissiveIntensity: 0.5 }));
    const fire = track(new THREE.MeshBasicMaterial({ color: 0xffd23a }));
    const stem = track(new THREE.MeshStandardMaterial({ color: 0x3f6b1e, roughness: 0.9 }));
    const sheet = track(new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    const ribG = track(new THREE.SphereGeometry(0.2, 14, 12));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rib = this.mesh(this.body, ribG, orange, Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
      rib.scale.set(1, 0.85, 1);
    }
    this.mesh(this.body, track(new THREE.SphereGeometry(0.24, 16, 12)), orange).scale.set(1, 0.85, 1);
    this.mesh(this.body, track(new THREE.CylinderGeometry(0.025, 0.04, 0.12, 6)), stem, 0, 0.23, 0).rotation.z = 0.3;
    // carved eyes (triangles) and a zigzag grin, glowing from the inside
    const tri = track(new THREE.CircleGeometry(0.06, 3));
    for (const s of [-1, 1]) {
      const eye = this.mesh(this.body, tri, fire, s * 0.1, 0.06, 0.315);
      eye.rotation.z = Math.PI / 2;
    }
    const tooth = track(new THREE.CircleGeometry(0.035, 3));
    for (let i = -3; i <= 3; i++) {
      const t = this.mesh(this.body, tooth, fire, i * 0.045, -0.07 + (i % 2 ? 0.012 : 0), 0.31);
      t.rotation.z = i % 2 ? -Math.PI / 2 : Math.PI / 2;
    }
    // the ghost sheet: narrow under the pumpkin, wide and frayed at the bottom
    const clothG = track(new THREE.CylinderGeometry(0.16, 0.4, 0.8, 18, 4, true));
    const pos = clothG.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < -0.39) pos.setY(i, y + (i % 2 ? 0.09 : 0));
    }
    clothG.computeVertexNormals();
    const cloth = this.mesh(this.body, clothG, sheet, 0, -0.52, 0);
    this.flappers.push(cloth);
  }

  /** 💘 a chubby cupid with glowing red eyes, little wings and a bow */
  private buildCupid(track: Track) {
    const skin = track(new THREE.MeshStandardMaterial({ color: 0xc98a78, roughness: 0.7 }));
    const curls = track(new THREE.MeshStandardMaterial({ color: 0xd9a632, roughness: 0.6 }));
    const wing = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    const gold = track(new THREE.MeshStandardMaterial({ color: 0xd4a840, metalness: 0.7, roughness: 0.35 }));
    const red = track(new THREE.MeshBasicMaterial({ color: 0xff1a3a }));
    const cloth = track(new THREE.MeshStandardMaterial({ color: 0xd6336c, roughness: 0.9 }));
    this.mesh(this.body, track(new THREE.SphereGeometry(0.17, 14, 12)), skin, 0, -0.08, 0).scale.set(1, 1.1, 0.95);
    this.mesh(this.body, track(new THREE.SphereGeometry(0.13, 14, 12)), skin, 0, 0.17, 0);
    // golden curls
    const curlG = track(new THREE.SphereGeometry(0.045, 8, 6));
    for (let i = 0; i < 9; i++) {
      const an = (i / 9) * Math.PI * 2;
      this.mesh(this.body, curlG, curls, Math.cos(an) * 0.1, 0.25 + Math.sin(i * 1.7) * 0.02, Math.sin(an) * 0.1 - 0.02);
    }
    this.mesh(this.body, track(new THREE.TorusGeometry(0.15, 0.04, 6, 14)), cloth, 0, -0.17, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      this.mesh(this.body, track(new THREE.SphereGeometry(0.022, 8, 6)), red, s * 0.045, 0.19, 0.115);
      const w = new THREE.Group();
      w.position.set(s * 0.1, 0.02, -0.1);
      const blade = this.mesh(w, track(new THREE.CircleGeometry(0.17, 12)), wing, s * 0.15, 0.05, 0);
      blade.scale.set(1, 0.55, 1);
      blade.rotation.y = Math.PI / 2;
      w.userData.side = s;
      this.body.add(w);
      this.flappers.push(w);
      // chubby arms and legs
      this.mesh(this.body, track(new THREE.SphereGeometry(0.055, 8, 6)), skin, s * 0.17, -0.02, 0.05);
      this.mesh(this.body, track(new THREE.SphereGeometry(0.06, 8, 6)), skin, s * 0.08, -0.27, 0.02);
    }
    const bow = this.mesh(this.body, track(new THREE.TorusGeometry(0.16, 0.012, 6, 16, Math.PI)), gold, 0.22, 0, 0.12);
    bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
    const arrow = this.mesh(this.body, track(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 5)), gold, 0.14, 0, 0.14);
    arrow.rotation.x = Math.PI / 2;
    const tip = this.mesh(this.body, track(new THREE.ConeGeometry(0.035, 0.07, 4)), red, 0.14, 0, 0.34);
    tip.rotation.x = Math.PI / 2;
  }

  /** 🐰 a pale ghost bunny with long ears and glowing red eyes, holding a cracked egg */
  private buildBunny(track: Track) {
    const fur = track(new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: 0.95, transparent: true, opacity: 0.8 }));
    const pink = track(new THREE.MeshStandardMaterial({ color: 0xf0a0b8, roughness: 0.9 }));
    const red = track(new THREE.MeshBasicMaterial({ color: 0xff1a2a }));
    const egg = track(new THREE.MeshStandardMaterial({ color: 0x9ad8ff, roughness: 0.5 }));
    this.mesh(this.body, track(new THREE.SphereGeometry(0.17, 14, 12)), fur, 0, -0.12, 0).scale.set(1, 1.15, 0.95);
    this.mesh(this.body, track(new THREE.SphereGeometry(0.12, 14, 12)), fur, 0, 0.12, 0.02);
    this.mesh(this.body, track(new THREE.SphereGeometry(0.02, 8, 6)), pink, 0, 0.1, 0.135);
    for (const s of [-1, 1]) {
      this.mesh(this.body, track(new THREE.SphereGeometry(0.02, 8, 6)), red, s * 0.045, 0.15, 0.11);
      const ear = new THREE.Group();
      ear.position.set(s * 0.05, 0.2, 0);
      ear.rotation.z = -s * 0.15;
      ear.userData.side = s;
      this.body.add(ear);
      this.mesh(ear, track(new THREE.SphereGeometry(0.035, 10, 8)), fur, 0, 0.12, 0).scale.set(1, 3.4, 0.6);
      this.mesh(ear, track(new THREE.SphereGeometry(0.02, 8, 6)), pink, 0, 0.12, 0.016).scale.set(1, 4.2, 0.4);
      this.flappers.push(ear);
      this.mesh(this.body, track(new THREE.SphereGeometry(0.045, 8, 6)), fur, s * 0.08, -0.3, 0.06);
    }
    // a cracked blue egg in its paws
    this.mesh(this.body, track(new THREE.SphereGeometry(0.06, 12, 10)), egg, 0, -0.08, 0.17).scale.set(1, 1.3, 1);
  }

  /** 🃏 a floating harlequin head: white mask, three-pointed hat with bells */
  private buildJester(track: Track) {
    const white = track(new THREE.MeshStandardMaterial({ color: 0xf4f0ea, roughness: 0.4, transparent: true, opacity: 0.9 }));
    const cols = [0x7a1a8a, 0xe8c040, 0xc8102e].map((c) => track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })));
    const black = track(new THREE.MeshBasicMaterial({ color: 0x050505 }));
    const gold = track(new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.8, roughness: 0.3 }));
    this.mesh(this.body, track(new THREE.SphereGeometry(0.16, 16, 12)), white, 0, 0, 0).scale.set(1, 1.1, 0.9);
    for (const s of [-1, 1]) {
      // a black diamond over each eye and a sly smile
      this.mesh(this.body, track(new THREE.OctahedronGeometry(0.035)), black, s * 0.06, 0.03, 0.14).scale.set(0.8, 1.3, 0.3);
    }
    const smile = this.mesh(this.body, track(new THREE.TorusGeometry(0.05, 0.008, 6, 14, Math.PI)), black, 0, -0.06, 0.14);
    smile.rotation.z = Math.PI;
    for (const [i, s] of [-1, 0, 1].entries()) {
      const p = new THREE.Group();
      p.position.set(s * 0.08, 0.13, 0);
      p.userData.side = s || 1;
      this.body.add(p);
      const horn = this.mesh(p, track(new THREE.ConeGeometry(0.06, 0.22, 8)), cols[i], 0, 0.1, 0);
      horn.rotation.z = -s * 0.7;
      this.mesh(p, track(new THREE.SphereGeometry(0.022, 8, 6)), gold, -s * 0.12, 0.17 + (s ? 0 : 0.05), 0);
      if (s) this.flappers.push(p);
    }
    // a ruff collar
    this.mesh(this.body, track(new THREE.TorusGeometry(0.15, 0.04, 6, 16)), cols[1], 0, -0.17, 0).rotation.x = Math.PI / 2;
  }

  /** 📻 a haunted boombox: two speakers that thump to the beat */
  private buildRadio(track: Track) {
    const case_ = track(new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.4, metalness: 0.3 }));
    const silver = track(new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.8, roughness: 0.3 }));
    const cone = track(new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.9 }));
    const glow = track(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    this.mesh(this.body, track(new THREE.BoxGeometry(0.5, 0.26, 0.14)), case_, 0, 0, 0);
    const handle = this.mesh(this.body, track(new THREE.TorusGeometry(0.16, 0.015, 6, 16, Math.PI)), silver, 0, 0.13, 0);
    handle.castShadow = false;
    for (const s of [-1, 1]) {
      const sp = new THREE.Group();
      sp.position.set(s * 0.16, -0.01, 0.075);
      this.body.add(sp);
      const ring = this.mesh(sp, track(new THREE.TorusGeometry(0.075, 0.012, 6, 18)), silver, 0, 0, 0);
      ring.castShadow = false;
      this.mesh(sp, track(new THREE.CircleGeometry(0.07, 18)), cone, 0, 0, -0.003);
      this.mesh(sp, track(new THREE.CircleGeometry(0.025, 12)), silver, 0, 0, 0.002);
      this.flappers.push(sp);
    }
    // the cassette window, glowing, and two angry eyes in it
    this.mesh(this.body, track(new THREE.PlaneGeometry(0.12, 0.07)), glow, 0, 0.03, 0.072);
    for (const s of [-1, 1]) this.mesh(this.body, track(new THREE.SphereGeometry(0.012, 6, 4)), cone, s * 0.025, 0.035, 0.078);
  }

  /** 🐦 a ghost seagull with flapping wings and an ice cream in its beak */
  private buildGull(track: Track) {
    const white = track(new THREE.MeshStandardMaterial({ color: 0xf8f8f4, roughness: 0.8, transparent: true, opacity: 0.88 }));
    const grey = track(new THREE.MeshStandardMaterial({ color: 0x9aa4ac, roughness: 0.8 }));
    const yellow = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));
    const black = track(new THREE.MeshBasicMaterial({ color: 0x050505 }));
    this.mesh(this.body, track(new THREE.SphereGeometry(0.13, 14, 10)), white, 0, 0, 0).scale.set(0.9, 0.8, 1.6);
    this.mesh(this.body, track(new THREE.SphereGeometry(0.09, 14, 10)), white, 0, 0.08, 0.2);
    const beak = this.mesh(this.body, track(new THREE.ConeGeometry(0.025, 0.1, 6)), yellow, 0, 0.06, 0.32);
    beak.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) this.mesh(this.body, track(new THREE.SphereGeometry(0.014, 6, 4)), black, s * 0.05, 0.11, 0.27);
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(s * 0.1, 0.04, 0);
      w.userData.side = s;
      this.body.add(w);
      this.mesh(w, track(new THREE.BoxGeometry(0.34, 0.015, 0.16)), grey, s * 0.17, 0, 0);
      this.mesh(w, track(new THREE.BoxGeometry(0.08, 0.016, 0.12)), black, s * 0.32, 0, -0.01);
      this.flappers.push(w);
    }
    // the stolen ice cream
    this.mesh(this.body, track(new THREE.ConeGeometry(0.025, 0.07, 8)), track(new THREE.MeshStandardMaterial({ color: 0xd8a060 })), 0, 0.01, 0.38).rotation.x = Math.PI;
    this.mesh(this.body, track(new THREE.SphereGeometry(0.03, 8, 6)), track(new THREE.MeshStandardMaterial({ color: 0xfbcfe8 })), 0, 0.05, 0.38);
  }

  /** 🍀 a little ghostly leprechaun: green hat, orange beard, a spinning gold coin */
  private buildLeprechaun(track: Track) {
    const skin = track(new THREE.MeshStandardMaterial({ color: 0xe8c0a0, roughness: 0.6, transparent: true, opacity: 0.9 }));
    const green = track(new THREE.MeshStandardMaterial({ color: 0x1f8a3a, roughness: 0.7 }));
    const beard = track(new THREE.MeshStandardMaterial({ color: 0xe0601a, roughness: 0.95 }));
    const gold = track(new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.9, roughness: 0.2, emissive: 0x5a4000, emissiveIntensity: 0.6 }));
    const black = track(new THREE.MeshBasicMaterial({ color: 0x050505 }));
    this.mesh(this.body, track(new THREE.SphereGeometry(0.15, 14, 12)), green, 0, -0.18, 0).scale.set(1, 1.1, 0.9);
    this.mesh(this.body, track(new THREE.SphereGeometry(0.12, 14, 12)), skin, 0, 0.06, 0);
    this.mesh(this.body, track(new THREE.SphereGeometry(0.1, 12, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), beard, 0, 0.03, 0.03).scale.set(1, 1.2, 1);
    for (const s of [-1, 1]) this.mesh(this.body, track(new THREE.SphereGeometry(0.016, 6, 4)), black, s * 0.04, 0.09, 0.105);
    this.mesh(this.body, track(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 20)), green, 0, 0.15, 0);
    this.mesh(this.body, track(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 18)), green, 0, 0.24, 0);
    this.mesh(this.body, track(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18)), black, 0, 0.18, 0);
    const coin = new THREE.Group();
    coin.position.set(0.2, -0.1, 0.05);
    this.body.add(coin);
    this.mesh(coin, track(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 16)), gold, 0, 0, 0).rotation.x = Math.PI / 2;
    this.flappers.push(coin);
  }

  /** 🎒 a haunted school bag: its flap opens and shuts like a mouth */
  private buildSatchel(track: Track) {
    const leather = track(new THREE.MeshStandardMaterial({ color: 0xb8561a, roughness: 0.7 }));
    const dark = track(new THREE.MeshStandardMaterial({ color: 0x5a2a0a, roughness: 0.8 }));
    const metal = track(new THREE.MeshStandardMaterial({ color: 0xd4a840, metalness: 0.8, roughness: 0.3 }));
    const red = track(new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
    this.mesh(this.body, track(new THREE.BoxGeometry(0.42, 0.32, 0.16)), leather, 0, 0, 0);
    const flap = new THREE.Group();
    flap.position.set(0, 0.16, 0.08);
    this.body.add(flap);
    this.mesh(flap, track(new THREE.BoxGeometry(0.42, 0.02, 0.22)), dark, 0, 0, -0.03).rotation.x = 0.3;
    this.mesh(flap, track(new THREE.BoxGeometry(0.06, 0.04, 0.02)), metal, 0, -0.02, 0.07);
    this.flappers.push(flap);
    // glowing red eyes inside the bag, and pencils sticking out
    for (const s of [-1, 1]) this.mesh(this.body, track(new THREE.SphereGeometry(0.02, 6, 4)), red, s * 0.07, 0.1, 0.085);
    const pencil = track(new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    for (const x of [-0.12, 0.1]) this.mesh(this.body, track(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6)), pencil, x, 0.2, -0.03).rotation.z = x * 2;
    const strap = this.mesh(this.body, track(new THREE.TorusGeometry(0.16, 0.015, 6, 16, Math.PI)), dark, 0, 0.16, -0.06);
    strap.castShadow = false;
  }

  /** 🐟 a big blue paper fish, swimming in the air */
  private buildFish(track: Track) {
    const blue = track(new THREE.MeshStandardMaterial({ color: 0x2a9ee8, roughness: 0.55, emissive: 0x062038, emissiveIntensity: 0.6 }));
    const orange = track(new THREE.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.7, side: THREE.DoubleSide }));
    const white = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const black = track(new THREE.MeshBasicMaterial({ color: 0x050505 }));
    this.mesh(this.body, track(new THREE.SphereGeometry(0.2, 16, 12)), blue).scale.set(0.75, 0.9, 1.7);
    const tail = new THREE.Group();
    tail.position.set(0, 0, -0.32);
    const fin = this.mesh(tail, track(new THREE.ConeGeometry(0.16, 0.24, 4)), orange, 0, 0, -0.1);
    fin.rotation.x = -Math.PI / 2;
    fin.scale.set(0.25, 1, 1);
    this.body.add(tail);
    this.flappers.push(tail);
    const top = this.mesh(this.body, track(new THREE.ConeGeometry(0.08, 0.16, 4)), orange, 0, 0.2, -0.02);
    top.scale.set(0.2, 1, 1.4);
    for (const s of [-1, 1]) {
      this.mesh(this.body, track(new THREE.SphereGeometry(0.05, 10, 8)), white, s * 0.12, 0.06, 0.2);
      this.mesh(this.body, track(new THREE.SphereGeometry(0.025, 8, 6)), black, s * 0.15, 0.06, 0.225);
    }
    this.mesh(this.body, track(new THREE.TorusGeometry(0.04, 0.012, 6, 12)), orange, 0, -0.05, 0.33);
  }

  // ---------------------------------------------------------------------
  public update(delta: number, player: THREE.Vector3, hidden: boolean, ear: { pos: THREE.Vector3; right: THREE.Vector3 }) {
    if (this.phase === 'gone') return;
    this.t += delta;
    this.phaseT += delta;
    const g = this.group.position;
    const dx = player.x - g.x;
    const dz = player.z - g.z;
    const dist = Math.hypot(dx, dz);

    // --- Animation: bob, flap, glow ---
    this.body.position.y = Math.sin(this.t * 1.8) * 0.08;
    for (const f of this.flappers) {
      if (this.kind === 'cupid') f.rotation.y = (f.userData.side as number) * (0.3 + Math.sin(this.t * 18) * 0.5);
      else if (this.kind === 'fish') f.rotation.y = Math.sin(this.t * 7) * 0.5;
      else if (this.kind === 'bunny') f.rotation.x = -0.15 + Math.sin(this.t * 5 + (f.userData.side as number)) * 0.18;
      else if (this.kind === 'gull') f.rotation.z = (f.userData.side as number) * Math.sin(this.t * 9) * 0.6;
      else if (this.kind === 'jester') f.rotation.z = (f.userData.side as number) * (0.5 + Math.sin(this.t * 6) * 0.15);
      else if (this.kind === 'radio') f.scale.setScalar(1 + Math.max(0, Math.sin(this.t * 12)) * 0.25);
      else if (this.kind === 'satchel') f.rotation.x = Math.sin(this.t * 4) * 0.4;
      else if (this.kind === 'leprechaun') f.rotation.y = this.t * 3;
      else f.rotation.y = this.t * 0.8;
    }
    if (this.kind === 'fish') this.body.rotation.z = Math.sin(this.t * 2.3) * 0.2;
    const warn = this.phase === 'warn';
    this.glowMat.opacity = warn ? 0.28 + Math.sin(this.t * 30) * 0.12 : 0.07 + Math.sin(this.t * 2) * 0.03;
    this.light.intensity = warn ? 2.2 : 0.9;

    // --- Moving: float to its target (through walls) ---
    const tx = this.target.x - g.x;
    const tz = this.target.z - g.z;
    const td = Math.hypot(tx, tz);
    const speed = this.phase === 'rest' ? 2.6 : this.phase === 'warn' ? 0 : 1.1;
    if (td < 0.6 && this.phase !== 'warn') {
      const next = this.events.respot();
      if (next) this.target.copy(next);
    } else if (speed > 0) {
      g.x += (tx / td) * speed * delta;
      g.z += (tz / td) * speed * delta;
      this.yaw = THREE.MathUtils.lerp(this.yaw, Math.atan2(tx, tz), 1 - Math.exp(-3 * delta));
    }
    g.y = this.floorY + 1.6;
    // It looks around while it drifts (and stares at you while charging)
    this.scan += delta;
    const look = warn ? Math.atan2(dx, dz) : this.yaw + Math.sin(this.scan * 0.9) * 0.9;
    this.group.rotation.y = look;

    // --- Its little cry, so you can hear it coming ---
    this.cryT -= delta;
    if (this.cryT <= 0 && dist < 20) {
      this.cryT = 5 + Math.random() * 4;
      sound.playSpiritCry(this.kind, dist, this.pan(ear));
    }

    // --- Caught from behind? ---
    if (dist < 1.4 && !hidden && this.phase !== 'warn') {
      this.vanish();
      this.events.caught();
      return;
    }

    if (this.phase === 'rest') {
      if (this.phaseT > REST_TIME) this.setPhase('drift');
      return;
    }
    const sees = !hidden && dist < SIGHT && this.facing(dx, dz, dist, look) && !blocked(g, ear.pos, this.boxes());
    if (this.phase === 'drift' && sees) {
      this.setPhase('warn');
      sound.playSpiritCry(this.kind, Math.max(1, dist * 0.5), this.pan(ear));
      return;
    }
    if (this.phase === 'warn' && this.phaseT > WARN_TIME) {
      if (sees || dist < SIGHT * 0.6) {
        this.tricks++;
        this.events.spotted();
        if (this.tricks >= MAX_TRICKS) {
          this.vanish();
          this.events.left();
          return;
        }
        // fly away from you before resting
        const away = this.events.respot();
        if (away) this.target.copy(away);
        this.setPhase('rest');
      } else this.setPhase('drift');
    }
  }

  private facing(dx: number, dz: number, dist: number, look: number) {
    if (dist < 0.01) return true;
    return (Math.sin(look) * dx + Math.cos(look) * dz) / dist > CONE;
  }

  private pan(ear: { pos: THREE.Vector3; right: THREE.Vector3 }) {
    const to = new THREE.Vector3().subVectors(this.group.position, ear.pos).setY(0).normalize();
    return THREE.MathUtils.clamp(to.dot(ear.right), -1, 1);
  }

  private setPhase(p: Phase) {
    this.phase = p;
    this.phaseT = 0;
  }

  private vanish() {
    this.phase = 'gone';
    this.group.visible = false;
  }

  public dispose() {
    this.group.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.light.dispose();
  }
}
