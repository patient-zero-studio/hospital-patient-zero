import * as THREE from 'three';
import type { CollisionBox } from './MapBuilder';
import type { GameItem } from '../types';
import { sound } from '../audio/SoundSystem';

/**
 * 🧝 « Le lutin farceur » (Christmas event): a little elf hides in the level.
 * Get close and he steals something from your pockets, then runs away giggling.
 * Catch him (he's a bit slower than a sprint) to get it back, plus candy canes.
 * If he gets away, he hides somewhere else, still holding your thing.
 */
type Track = <T extends { dispose: () => void }>(o: T) => T;
type Phase = 'lurk' | 'flee' | 'gone';

const FLEE_TIME = 20;
const FLEE_SPEED = 4.1;
const MAX_ESCAPES = 3;
export const ELF_REWARD = 20;

export interface ElfEvents {
  /** returns the item taken, or null if your pockets are empty */
  steal(): GameItem | null;
  /** caught: give the item back (null = nothing to give back) */
  caught(item: GameItem | null): void;
  escaped(item: GameItem | null, last: boolean): void;
  /** a new hiding place */
  respot(): THREE.Vector3 | null;
}

export class XmasElf {
  public group = new THREE.Group();
  public phase: Phase = 'lurk';
  public item: GameItem | null = null;
  private disposables: { dispose: () => void }[] = [];
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private body = new THREE.Group();
  private sackMesh: THREE.Group;
  private t = Math.random() * 10;
  private fleeT = 0;
  private steerT = 0;
  private dir = new THREE.Vector3(1, 0, 0);
  private giggleT = 3;
  private escapes = 0;
  private floorY: number;
  private home: THREE.Vector3;
  private sparkle: THREE.Points | null = null;
  private sparkleT = 0;

  constructor(
    pos: THREE.Vector3,
    private boxes: () => CollisionBox[],
    private events: ElfEvents
  ) {
    this.floorY = pos.y;
    this.home = pos.clone();
    this.group.position.copy(pos);
    this.group.add(this.body);
    const track: Track = (o) => {
      this.disposables.push(o);
      return o;
    };
    this.sackMesh = this.build(track);
    this.sackMesh.visible = false;
  }

  // ---------------------------------------------------------------------
  // The model (≈ 0.9 m tall)
  // ---------------------------------------------------------------------
  private build(track: Track) {
    const m = (c: number, o: THREE.MeshStandardMaterialParameters = {}) => track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o }));
    const add = (p: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(track(g), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      p.add(mesh);
      return mesh;
    };
    const green = m(0x15803d, { roughness: 0.9 });
    const red = m(0xc8102e, { roughness: 0.9 });
    const white = m(0xf6f6f0, { roughness: 1 });
    const skin = m(0xf0c4a0, { roughness: 0.6 });
    const gold = m(0xf0c030, { metalness: 0.9, roughness: 0.25, emissive: 0x4a3000, emissiveIntensity: 0.4 });
    const b = this.body;
    // tunic, belt, collar points
    add(b, new THREE.CylinderGeometry(0.11, 0.17, 0.3, 14), green, 0, 0.42, 0);
    add(b, new THREE.CylinderGeometry(0.15, 0.15, 0.04, 14), m(0x111111, { roughness: 0.4 }), 0, 0.36, 0);
    add(b, new THREE.BoxGeometry(0.05, 0.04, 0.02), gold, 0, 0.36, 0.15);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pt = add(b, new THREE.ConeGeometry(0.035, 0.07, 4), i % 2 ? red : white, Math.cos(a) * 0.1, 0.55, Math.sin(a) * 0.1);
      pt.rotation.set(Math.PI - Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9);
      pt.scale.z = 0.4;
    }
    // candy-stripe hem
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      add(b, new THREE.CylinderGeometry(0.17, 0.175, 0.04, 3, 1, true, a0, Math.PI / 6 + 0.01), i % 2 ? red : white, 0, 0.29, 0).material = i % 2 ? red : white;
    }
    // head, big ears, rosy nose, eyes, grin
    const head = new THREE.Group();
    head.position.y = 0.67;
    b.add(head);
    add(head, new THREE.SphereGeometry(0.1, 16, 12), skin);
    for (const s of [-1, 1]) {
      const ear = add(head, new THREE.ConeGeometry(0.03, 0.12, 8), skin, s * 0.1, 0.01, -0.01);
      ear.rotation.z = -s * 1.2;
      ear.scale.z = 0.45;
      add(head, new THREE.SphereGeometry(0.016, 8, 6), m(0x111111, { roughness: 0.2 }), s * 0.035, 0.02, 0.088);
      add(head, new THREE.SphereGeometry(0.02, 8, 6), m(0xff8a9a), s * 0.055, -0.025, 0.075).scale.z = 0.4;
    }
    add(head, new THREE.SphereGeometry(0.022, 10, 8), m(0xff5a5a, { roughness: 0.4 }), 0, -0.005, 0.1);
    const grin = add(head, new THREE.TorusGeometry(0.035, 0.007, 4, 12, Math.PI), m(0x4a0a0a), 0, -0.04, 0.085);
    grin.rotation.z = Math.PI;
    // floppy hat with a bell
    const hat = new THREE.Group();
    hat.position.set(0, 0.07, -0.01);
    hat.rotation.x = -0.3;
    head.add(hat);
    add(hat, new THREE.CylinderGeometry(0.06, 0.105, 0.1, 14), green, 0, 0.04, 0);
    const tip = new THREE.Group();
    tip.position.y = 0.09;
    tip.rotation.set(-0.7, 0, 0.3);
    hat.add(tip);
    add(tip, new THREE.ConeGeometry(0.06, 0.18, 12), green, 0, 0.08, 0);
    add(tip, new THREE.SphereGeometry(0.022, 10, 8), gold, 0, 0.18, 0);
    const rim = add(hat, new THREE.TorusGeometry(0.103, 0.018, 8, 20), red, 0, -0.005, 0);
    rim.rotation.x = Math.PI / 2;
    // arms
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.13, 0.53, 0);
      b.add(arm);
      add(arm, new THREE.CylinderGeometry(0.025, 0.03, 0.2, 8), green, 0, -0.1, 0);
      add(arm, new THREE.SphereGeometry(0.03, 8, 6), skin, 0, -0.21, 0);
      this.arms.push(arm);
    }
    // legs with curly shoes
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.06, 0.28, 0);
      b.add(leg);
      for (let k = 0; k < 4; k++) add(leg, new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), k % 2 ? red : white, 0, -0.04 - k * 0.055, 0);
      const shoe = add(leg, new THREE.CapsuleGeometry(0.035, 0.07, 4, 8), green, 0, -0.26, 0.03);
      shoe.rotation.x = Math.PI / 2;
      add(leg, new THREE.SphereGeometry(0.015, 8, 6), gold, 0, -0.24, 0.11);
      this.legs.push(leg);
    }
    // the stolen loot, in a little sack on the back
    const sack = new THREE.Group();
    sack.position.set(0, 0.48, -0.16);
    b.add(sack);
    const sk = add(sack, new THREE.SphereGeometry(0.1, 12, 10), m(0x8a5a2a, { roughness: 1 }));
    sk.scale.set(1, 1.15, 0.85);
    add(sack, new THREE.TorusGeometry(0.035, 0.01, 6, 10), gold, 0, 0.11, 0).rotation.x = Math.PI / 2;
    return sack;
  }

  // ---------------------------------------------------------------------
  // Movement: steer away from the player, around walls
  // ---------------------------------------------------------------------
  private blocked(x: number, z: number) {
    const y0 = this.floorY + 0.1;
    const y1 = this.floorY + 0.9;
    for (const b of this.boxes()) {
      if (b.disabled || b.max.y < y0 || b.min.y > y1) continue;
      if (x > b.min.x - 0.22 && x < b.max.x + 0.22 && z > b.min.z - 0.22 && z < b.max.z + 0.22) return true;
    }
    return false;
  }
  private clear(from: THREE.Vector3, dx: number, dz: number, dist: number) {
    for (let k = 1; k <= 3; k++) if (this.blocked(from.x + dx * (dist * k) / 3, from.z + dz * (dist * k) / 3)) return false;
    return true;
  }
  private steer(player: THREE.Vector3) {
    const p = this.group.position;
    let best = -Infinity;
    let bx = this.dir.x;
    let bz = this.dir.z;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      if (!this.clear(p, dx, dz, 1.4)) continue;
      const nx = p.x + dx * 1.4;
      const nz = p.z + dz * 1.4;
      const away = Math.hypot(nx - player.x, nz - player.z);
      const keep = dx * this.dir.x + dz * this.dir.z;
      const score = away + keep * 0.9 + Math.random() * 0.4;
      if (score > best) {
        best = score;
        bx = dx;
        bz = dz;
      }
    }
    this.dir.set(bx, 0, bz);
  }

  // ---------------------------------------------------------------------
  public update(delta: number, player: THREE.Vector3, hidden: boolean, listener: { pos: THREE.Vector3; right: THREE.Vector3 }) {
    this.t += delta;
    this.updateSparkle(delta);
    if (this.phase === 'gone') return;
    const p = this.group.position;
    const dist = Math.hypot(player.x - p.x, player.z - p.z);
    const near = Math.abs(player.y - 1.7 - this.floorY) < 2.2;
    const toEar = p.clone().sub(listener.pos).setY(0);
    const pan = toEar.lengthSq() > 0.01 ? THREE.MathUtils.clamp(toEar.normalize().dot(listener.right), -1, 1) : 0;
    let moving = false;
    if (this.phase === 'lurk') {
      // peeks around, giggles now and then (that's how you find him)
      this.group.rotation.y += Math.sin(this.t * 0.7) * delta * 0.6;
      this.giggleT -= delta;
      if (this.giggleT <= 0 && dist < 16) {
        sound.playElfGiggle(dist, pan);
        this.giggleT = 5 + Math.random() * 6;
      }
      if (dist < 2.0 && near && !hidden) {
        // got you!
        if (!this.item) this.item = this.events.steal();
        this.sackMesh.visible = !!this.item;
        this.phase = 'flee';
        this.fleeT = FLEE_TIME;
        this.steerT = 0;
        sound.playElfGiggle(0, pan);
        sound.playBells(1, pan);
      }
    } else if (this.phase === 'flee') {
      if (dist < 1.1 && near) {
        this.events.caught(this.item);
        this.item = null;
        this.vanish();
        return;
      }
      this.fleeT -= delta;
      if (this.fleeT <= 0) {
        this.escapes++;
        const last = this.escapes >= MAX_ESCAPES;
        this.events.escaped(this.item, last);
        const next = last ? null : this.events.respot();
        this.vanish();
        if (next) {
          // hides somewhere else, still with the loot
          this.phase = 'lurk';
          this.floorY = next.y;
          this.group.position.copy(next);
          this.group.visible = true;
          this.giggleT = 4;
        } else if (last && this.item) this.item = null;
        return;
      }
      this.steerT -= delta;
      if (this.steerT <= 0) {
        this.steer(player);
        this.steerT = 0.25;
      }
      const step = FLEE_SPEED * delta;
      if (!this.blocked(p.x + this.dir.x * step, p.z + this.dir.z * step)) {
        p.x += this.dir.x * step;
        p.z += this.dir.z * step;
        moving = true;
      } else this.steerT = 0;
      this.group.rotation.y = Math.atan2(this.dir.x, this.dir.z);
      this.giggleT -= delta;
      if (this.giggleT <= 0) {
        sound.playElfGiggle(dist, pan);
        sound.playBells(dist, pan);
        this.giggleT = 1.2 + Math.random();
      }
    }
    // animation: running legs, waving arms, bouncing
    const run = moving ? 1 : 0;
    const k = this.t * (moving ? 16 : 3);
    this.legs.forEach((l, i) => (l.rotation.x = Math.sin(k + i * Math.PI) * 0.8 * run));
    this.arms.forEach((a, i) => (a.rotation.x = Math.sin(k + i * Math.PI + Math.PI) * (moving ? 0.9 : 0.15)));
    this.body.position.y = moving ? Math.abs(Math.sin(k)) * 0.05 : Math.sin(this.t * 2) * 0.01;
  }

  /** poof: a burst of sparkles and he's gone */
  private vanish() {
    this.phase = 'gone';
    this.group.visible = false;
    const n = 40;
    const pos = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xfff2a8, size: 0.07, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.disposables.push(geo, mat);
    if (this.sparkle) this.sparkle.removeFromParent();
    this.sparkle = new THREE.Points(geo, mat);
    this.sparkle.position.copy(this.group.position).setY(this.floorY + 0.5);
    this.sparkle.userData.v = Array.from({ length: n }, () => new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(2.2));
    this.group.parent?.add(this.sparkle);
    this.sparkleT = 1;
  }
  private updateSparkle(delta: number) {
    if (!this.sparkle) return;
    this.sparkleT -= delta;
    const a = this.sparkle.geometry.attributes.position as THREE.BufferAttribute;
    const v = this.sparkle.userData.v as THREE.Vector3[];
    const age = 1 - this.sparkleT;
    for (let i = 0; i < v.length; i++) a.setXYZ(i, v[i].x * age, v[i].y * age - age * age * 0.6, v[i].z * age);
    a.needsUpdate = true;
    (this.sparkle.material as THREE.PointsMaterial).opacity = Math.max(0, this.sparkleT);
    if (this.sparkleT <= 0) {
      this.sparkle.removeFromParent();
      this.sparkle = null;
    }
  }

  public get homeSpot() {
    return this.home;
  }

  public dispose() {
    this.group.removeFromParent();
    this.sparkle?.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}
