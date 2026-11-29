import * as THREE from 'three';
import { FxHandle, buildFx, buildPrestige } from './AnimatedFx';
import { outfitRank } from '../economy';
import { ProceduralTextures } from '../textures/ProceduralTextures';
import { monsterOutfit, buildMonsterAccessory, buildMonsterBodyExtra } from './Cosmetics';
import { MonsterState } from '../types';
import { sound } from '../audio/SoundSystem';
import { CollisionBox, DoorObject, NavNode } from './MapBuilder';

const RADIUS = 0.38;

/** Slab test: does the XZ segment a→b cross the (padded) box? */
export const segmentHitsBox = (ax: number, az: number, bx: number, bz: number, box: CollisionBox, pad = 0): boolean => {
  const minX = box.min.x - pad;
  const maxX = box.max.x + pad;
  const minZ = box.min.z - pad;
  const maxZ = box.max.z + pad;
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return clip(-dx, ax - minX) && clip(dx, maxX - ax) && clip(-dz, az - minZ) && clip(dz, maxZ - az) && t0 <= t1;
};

export interface MonsterSenses {
  playerPos: THREE.Vector3;
  playerHidden: boolean;
  /** 0..1 : how visible the player is (flashlight on, crouching, …). */
  playerVisibility: number;
  /** Camera yaw, used for stereo panning of monster sounds. */
  listenerRight: THREE.Vector3;
  /** Caught players are ignored (multiplayer). */
  dead?: boolean;
  /** 🧪 shadow potion: hidden, but it never saw you hide */
  cloaked?: boolean;
}

/** The local player's ears (sounds are positioned relative to them). */
export interface Listener {
  pos: THREE.Vector3;
  right: THREE.Vector3;
}

/** 💨 Smoke clouds in the level (set by the engine) */
export const SMOKES: { x: number; z: number; r: number }[] = [];
const segPointDist = (ax: number, az: number, bx: number, bz: number, px: number, pz: number) => {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-6;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
};

export class MonsterAI {
  public mesh: THREE.Group;
  public state: MonsterState = 'PATROL';
  public position: THREE.Vector3;
  public headWorld = new THREE.Vector3();

  // Rig
  private hips = new THREE.Group();
  private spine = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; ankle?: THREE.Group }[] = [];
  /** 🦴 finger joints (claws open / close), drool strands, head twitch target */
  private fingers: { base: THREE.Group; mid: THREE.Group; i: number }[] = [];
  private drool: THREE.Object3D[] = [];
  /** wounds, veins, scar, drool: hidden on the stylised skins (gold, shadow, frost…) */
  private gore: THREE.Object3D[] = [];
  private headAim = new THREE.Vector2();
  private breathT = Math.random() * 10;
  private arms: { shoulder: THREE.Group; elbow: THREE.Group }[] = [];
  private eyeMat: THREE.MeshStandardMaterial;

  // AI
  private nav: Map<string, NavNode>;
  private route: string[];
  private routeIdx = 0;
  private path: THREE.Vector3[] = [];
  private goal = new THREE.Vector3();
  private repathTimer = 0;
  private stateTimer = 0;
  private lostSightTimer = 0;
  private growlTimer = 6;
  private footstepTimer = 0;
  private animTime = 0;
  private stepPhase = 0;
  private speedNow = 0;
  private lastKnown = new THREE.Vector3();
  private stuckTimer = 0;
  private lastPos = new THREE.Vector3();
  private disposables: { dispose: () => void }[] = [];

  /** Daily mutator: faster monsters */
  public speedMul = 1;
  /** 🔔 the Père Fouettard: bells ring with each step */
  public bells = false;
  /** 👂👁 how far it sees and hears (chapter 1 is gentler) */
  public senseMul = 1;
  /** seconds without seeing you before it gives up the chase */
  public chaseGiveUp = 5;
  private patrolSpeed = 1.5;
  private investigateSpeed = 2.4;
  private chaseSpeed = 4.5;

  constructor(
    startPos: THREE.Vector3,
    nav: Map<string, NavNode>,
    route: string[],
    private doors: Map<string, DoorObject>,
    private onOpenDoor: (door: DoorObject) => void,
    startRouteIdx = 0
  ) {
    this.routeIdx = startRouteIdx;
    this.position = startPos.clone();
    this.lastPos.copy(startPos);
    this.nav = nav;
    this.route = route;
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a10, emissiveIntensity: 5 });
    this.buildModel();
  }

  // ---------------------------------------------------------------------
  // MODEL — tall, emaciated, hunched creature in a torn hospital gown
  // ---------------------------------------------------------------------
  private buildModel() {
    const t = <T extends { dispose: () => void }>(o: T) => {
      this.disposables.push(o);
      return o;
    };
    // Wet, sickly skin: a little sheen (thin skin over flesh) and a clear coat (sweat / mucus)
    const skin = t(
      new THREE.MeshPhysicalMaterial({
        map: ProceduralTextures.getMonsterSkinTexture(),
        bumpMap: ProceduralTextures.getMonsterSkinTexture(),
        bumpScale: 2.2,
        roughness: 0.5,
        metalness: 0,
        color: 0x8f968d,
        sheen: 0.5,
        sheenColor: new THREE.Color(0x6a2a2a),
        sheenRoughness: 0.6,
        clearcoat: 0.35,
        clearcoatRoughness: 0.45,
      })
    );
    const gown = t(
      new THREE.MeshStandardMaterial({ map: ProceduralTextures.getGownTexture(), color: 0x6a6a60, roughness: 0.95, side: THREE.DoubleSide })
    );
    const dark = t(new THREE.MeshStandardMaterial({ color: 0x0c0303, roughness: 0.7 }));
    const gum = t(new THREE.MeshPhysicalMaterial({ color: 0x4a0d10, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 }));
    this.skinMat = skin;
    this.gownMat = gown;
    const teeth = t(new THREE.MeshStandardMaterial({ color: 0xbfb38a, roughness: 0.35 }));
    const claw = t(new THREE.MeshStandardMaterial({ color: 0x1d1a16, roughness: 0.25, metalness: 0.2 }));

    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(t(geo), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const gauss = (d2: number, w: number) => Math.exp(-d2 / (w * w));

    /**
     * Organic limb: a lathe profile from the joint (y = 0) down to `len`,
     * thick near the top (muscle), bony and thin lower down, knobbly joint at the end.
     */
    const limb = (len: number, rTop: number, rMuscle: number, rBottom: number, flat = 0.85) => {
      const pts: THREE.Vector2[] = [];
      const N = 18;
      for (let i = 0; i <= N; i++) {
        const k = i / N;
        let r = THREE.MathUtils.lerp(rTop, rBottom, k);
        r += (rMuscle - rTop) * Math.sin(Math.min(1, k / 0.55) * Math.PI) * (k < 0.55 ? 1 : 0.3);
        r += rBottom * 0.35 * gauss((k - 0.95) ** 2, 0.06); // joint knob
        if (i === 0 || i === N) r *= 0.55;
        pts.push(new THREE.Vector2(Math.max(0.004, r), -k * len));
      }
      // Bottom → top so the faces point outwards
      const geo = new THREE.LatheGeometry(pts.reverse(), 16);
      geo.scale(1, 1, flat);
      geo.computeVertexNormals();
      return geo;
    };

    /** Sphere sculpted by a radius function of the unit direction. */
    const sculpted = (wSeg: number, hSeg: number, dims: [number, number, number], f: (n: THREE.Vector3) => number) => {
      const geo = new THREE.SphereGeometry(1, wSeg, hSeg);
      const p = geo.attributes.position;
      const n = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        n.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
        const r = f(n);
        p.setXYZ(i, n.x * r * dims[0], n.y * r * dims[1], n.z * r * dims[2]);
      }
      geo.computeVertexNormals();
      return geo;
    };

    // ---- Hips: bony pelvis ----
    this.hips.position.y = 1.08;
    this.mesh.add(this.hips);
    mesh(
      sculpted(24, 16, [0.2, 0.12, 0.13], (n) => 1 + 0.18 * gauss((Math.abs(n.x) - 0.75) ** 2 + (n.y - 0.3) ** 2, 0.3) - 0.15 * gauss(n.x * n.x + (n.z - 0.9) ** 2, 0.35)),
      skin,
      this.hips,
      0,
      0.02,
      0
    );

    // ---- Legs: wasted thighs, bony shins, long splayed feet ----
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.14, 0, 0);
      this.hips.add(hip);
      mesh(limb(0.54, 0.085, 0.092, 0.05), skin, hip, 0, 0.02, 0);
      const knee = new THREE.Group();
      knee.position.set(0, -0.52, 0);
      hip.add(knee);
      mesh(new THREE.SphereGeometry(0.058, 12, 10), skin, knee, 0, 0, 0.012).scale.set(1, 1.1, 1.05);
      mesh(limb(0.5, 0.055, 0.06, 0.032), skin, knee, 0, 0, 0);
      // Ankle: the long foot rolls (digitigrade-ish, walks on the balls of the feet)
      const ankle = new THREE.Group();
      ankle.position.y = -0.5;
      knee.add(ankle);
      mesh(new THREE.SphereGeometry(0.034, 10, 8), skin, ankle, 0, 0, 0).scale.set(1.15, 1, 1);
      // Foot: a long tapered shape + toe bones
      const foot = mesh(
        sculpted(18, 10, [0.055, 0.035, 0.15], (n) => 1 - 0.25 * Math.max(0, -n.y) - 0.2 * Math.max(0, -n.z)),
        skin,
        ankle,
        0,
        -0.03,
        0.08
      );
      foot.rotation.x = 0.05;
      for (let toe = 0; toe < 4; toe++) {
        const tb = mesh(new THREE.CapsuleGeometry(0.011, 0.05, 3, 6), skin, ankle, -0.03 + toe * 0.02, -0.05, 0.22);
        tb.rotation.x = Math.PI / 2 - 0.2;
        mesh(new THREE.ConeGeometry(0.007, 0.03, 5), claw, ankle, -0.03 + toe * 0.02, -0.055, 0.265).rotation.x = Math.PI / 2;
      }
      this.legs.push({ hip, knee, ankle });
    }

    // ---- Torso: sunken belly, ribs and spine under the skin, shoulder blades ----
    this.spine.rotation.x = 0.38;
    this.hips.add(this.spine);
    const torso = sculpted(48, 40, [0.205, 0.37, 0.15], (n) => {
      const front = Math.max(0, n.z);
      const back = Math.max(0, -n.z);
      let r = 1;
      // Ribcage: ridges on the chest and the flanks
      const ribZone = THREE.MathUtils.smoothstep(n.y, -0.25, 0.05) * (1 - THREE.MathUtils.smoothstep(n.y, 0.55, 0.75));
      r += 0.045 * Math.max(0, Math.sin(n.y * 24 + 1.2)) * ribZone * (0.4 + 0.6 * Math.abs(n.x) + front * 0.4);
      // Sternum dip, starved belly
      r -= 0.05 * gauss(n.x * n.x, 0.15) * front * ribZone;
      r -= 0.2 * front * (1 - THREE.MathUtils.smoothstep(n.y, -0.75, -0.2));
      // Spine: a row of knobs down the back
      r += 0.09 * gauss(n.x * n.x, 0.12) * back * (0.6 + 0.4 * Math.max(0, Math.sin(n.y * 30)));
      // Shoulder blades sticking out
      r += 0.12 * back * gauss((Math.abs(n.x) - 0.45) ** 2 + (n.y - 0.42) ** 2, 0.22);
      // Collarbones
      r += 0.06 * front * gauss((n.y - 0.8) ** 2, 0.08) * (1 - gauss(n.x * n.x, 0.1));
      return r;
    });
    mesh(torso, skin, this.spine, 0, 0.33, 0);
    // 🩸 Open wounds: wet, dark red flesh (glossy), a few on the chest and flank
    const flesh = t(new THREE.MeshPhysicalMaterial({ color: 0x4a0608, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0x120000 }));
    for (const [x, y, z, sx, sy, rz] of [
      [0.09, 0.42, 0.125, 1.6, 0.6, 0.5],
      [-0.12, 0.25, 0.1, 1.1, 0.5, -0.3],
      [0.16, 0.15, 0.03, 0.6, 1.4, 0.2],
    ] as const) {
      const w = mesh(new THREE.SphereGeometry(0.03, 14, 10), flesh, this.spine, x, y, z);
      w.castShadow = false;
      this.gore.push(w);
      w.scale.set(sx, sy, 0.35);
      w.lookAt(new THREE.Vector3(x * 4, y, z * 4 + 0.2));
      w.rotation.z += rz;
    }

    // ---- Torn gown scraps: only around the hips, open on the chest and back ----
    const gownMesh = mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.5, 18, 4, true, 0.9, Math.PI * 1.2), gown, this.spine, 0, 0.0, -0.01);
    gownMesh.rotation.y = Math.PI;
    const pos = gownMesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < -0.2) pos.setY(i, y - Math.random() * 0.22);
      pos.setX(i, pos.getX(i) * (0.92 + Math.random() * 0.16));
      pos.setZ(i, pos.getZ(i) * (0.92 + Math.random() * 0.16));
    }
    pos.needsUpdate = true;
    gownMesh.geometry.computeVertexNormals();

    // ---- Shoulders + abnormally long arms, jointed fingers with claws ----
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.27, 0.6, 0);
      this.spine.add(shoulder);
      mesh(new THREE.SphereGeometry(0.075, 14, 10), skin, shoulder).scale.set(1.1, 0.95, 1);
      mesh(limb(0.58, 0.062, 0.07, 0.04), skin, shoulder, 0, 0, 0);
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.56, 0);
      shoulder.add(elbow);
      mesh(new THREE.SphereGeometry(0.045, 10, 8), skin, elbow, 0, 0, -0.01).scale.set(1, 1, 1.2);
      mesh(limb(0.6, 0.045, 0.05, 0.03), skin, elbow, 0, 0, 0);
      // Swollen dark veins crawling down the forearm
      for (let v = 0; v < 2; v++) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 8; k++) {
          const y = -0.05 - k * 0.055;
          const r = THREE.MathUtils.lerp(0.05, 0.032, k / 8) + 0.003;
          const a = v * 2.4 + 0.6 + Math.sin(k * 1.3 + v) * 0.35;
          pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r * 0.85));
        }
        const vein = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0032, 5), this.veinMat(t), elbow);
        vein.castShadow = false;
        this.gore.push(vein);
      }
      const hand = new THREE.Group();
      hand.position.set(0, -0.6, 0);
      elbow.add(hand);
      // Bony palm
      mesh(sculpted(16, 10, [0.05, 0.065, 0.022], (n) => 1 + 0.12 * Math.max(0, n.z) * Math.abs(Math.sin(n.x * 9))), skin, hand, 0, -0.01, 0);
      // 4 long fingers (2 phalanges + claw) and a thumb
      for (let f = 0; f < 5; f++) {
        const thumb = f === 4;
        const finger = new THREE.Group();
        finger.position.set(thumb ? side * -0.045 : -0.036 + f * 0.024, thumb ? -0.02 : -0.07, 0.006);
        finger.rotation.set(-0.15, 0, thumb ? side * 0.7 : (f - 1.5) * 0.09);
        hand.add(finger);
        const l1 = thumb ? 0.05 : 0.075 - Math.abs(f - 1.5) * 0.008;
        mesh(limb(l1, 0.009, 0.01, 0.007, 1), skin, finger);
        const mid = new THREE.Group();
        mid.position.y = -l1;
        mid.rotation.x = 0.35;
        finger.add(mid);
        if (!thumb) this.fingers.push({ base: finger, mid, i: f + (side + 1) * 3 });
        mesh(limb(l1 * 0.85, 0.008, 0.0085, 0.006, 1), skin, mid);
        const tip = mesh(new THREE.ConeGeometry(0.0075, 0.075, 6), claw, mid, 0, -l1 * 0.85 - 0.035, 0.004);
        tip.rotation.x = Math.PI + 0.25;
      }
      shoulder.rotation.z = side * 0.12;
      this.arms.push({ shoulder, elbow });
    }

    // ---- Neck: thin, with the tendons showing ----
    this.neck.position.set(0, 0.7, 0.04);
    this.spine.add(this.neck);
    mesh(limb(0.2, 0.06, 0.05, 0.058, 0.9), skin, this.neck, 0, 0.18, 0);
    for (const side of [-1, 1]) {
      const tendon = mesh(new THREE.CapsuleGeometry(0.009, 0.16, 3, 6), skin, this.neck, side * 0.028, 0.08, 0.035);
      tendon.rotation.z = side * -0.25;
    }
    {
      const pts = [0, 1, 2, 3, 4, 5].map((k) => new THREE.Vector3(0.045 + Math.sin(k) * 0.006, 0.02 + k * 0.03, -0.01 + Math.cos(k * 1.7) * 0.01));
      const vein = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.004, 5), this.veinMat(t), this.neck);
      vein.castShadow = false;
      this.gore.push(vein);
    }

    // ---- Head: elongated skull, deep eye sockets, cheekbones, no nose, no lips ----
    this.head.position.set(0, 0.2, 0.02);
    this.head.rotation.x = -0.45; // looks forward despite the hunch
    this.neck.add(this.head);
    const skull = sculpted(64, 52, [0.133, 0.196, 0.161], (n) => {
      let r = 1;
      // Bulging, elongated cranium at the back
      r += 0.3 * gauss((n.y - 0.55) ** 2 + (n.z + 0.55) ** 2 + n.x * n.x * 0.5, 0.5);
      // Deep eye sockets
      for (const s of [-1, 1]) r -= 0.2 * gauss((n.x - s * 0.36) ** 2 + (n.y - 0.2) ** 2 + (n.z - 0.86) ** 2, 0.2);
      // Brow ridge above them
      r += 0.06 * gauss((n.y - 0.38) ** 2 + (n.z - 0.86) ** 2, 0.13) * (1 - gauss(n.x * n.x, 0.08) * 0.5);
      // High cheekbones, hollow cheeks under them
      for (const s of [-1, 1]) {
        r += 0.1 * gauss((n.x - s * 0.62) ** 2 + (n.y + 0.02) ** 2 + (n.z - 0.68) ** 2, 0.18);
        r -= 0.1 * gauss((n.x - s * 0.55) ** 2 + (n.y + 0.38) ** 2 + (n.z - 0.6) ** 2, 0.2);
      }
      // Nasal cavity instead of a nose
      r -= 0.14 * gauss(n.x * n.x * 3 + (n.y + 0.02) ** 2 + (n.z - 0.98) ** 2, 0.13);
      // Sunken temples
      for (const s of [-1, 1]) r -= 0.08 * gauss((n.x - s * 0.92) ** 2 + (n.y - 0.25) ** 2 + n.z * n.z, 0.3);
      // The lower face is cut off: the jaw is a separate piece
      if (n.y < -0.45) r *= 0.82 + 0.18 * THREE.MathUtils.smoothstep(n.y, -0.9, -0.45);
      return r;
    });
    mesh(skull, skin, this.head, 0, 0.1, 0);
    // 🧵 Surgery scar across the skull: a seam with crude stitches
    const thread = t(new THREE.MeshStandardMaterial({ color: 0x1a0c08, roughness: 0.8 }));
    const scar = t(new THREE.MeshPhysicalMaterial({ color: 0x5a1a18, roughness: 0.4, clearcoat: 0.6 }));
    const scarPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const a = 0.15 + k * 0.1;
      const n = new THREE.Vector3(0.22 - k * 0.012, Math.cos(a), Math.sin(a)).normalize();
      scarPts.push(new THREE.Vector3(n.x * 0.133, n.y * 0.196, n.z * 0.161).multiplyScalar(1.035).add(new THREE.Vector3(0, 0.1, 0)));
    }
    const seam = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(scarPts), 30, 0.0035, 5), scar, this.head);
    seam.castShadow = false;
    this.gore.push(seam);
    for (let k = 1; k < 10; k += 1) {
      const p = scarPts[k];
      const st = mesh(new THREE.BoxGeometry(0.022, 0.0025, 0.0025), thread, this.head, p.x, p.y, p.z);
      st.lookAt(p.clone().multiplyScalar(2).sub(new THREE.Vector3(0, 0.1, 0)));
      st.rotateZ(0.3);
      st.castShadow = false;
      this.gore.push(st);
    }
    // Dark inside of the sockets and the nose hole
    for (const side of [-1, 1]) mesh(new THREE.SphereGeometry(0.026, 12, 10), dark, this.head, side * 0.047, 0.135, 0.112);
    mesh(new THREE.SphereGeometry(0.016, 10, 8), dark, this.head, 0, 0.098, 0.142).scale.set(0.8, 1.3, 0.6);
    // Glowing pupils, deep in the sockets
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(t(new THREE.SphereGeometry(0.0125, 10, 8)), this.eyeMat);
      eye.position.set(side * 0.047, 0.137, 0.128);
      this.head.add(eye);
    }
    // Upper gum + crooked teeth
    mesh(new THREE.TorusGeometry(0.058, 0.014, 6, 16, Math.PI), gum, this.head, 0, 0.045, 0.072).rotation.set(Math.PI / 2, 0, Math.PI);
    for (let i = 0; i < 9; i++) {
      const a = -0.95 + (i / 8) * 1.9;
      const len = 0.022 + (i % 3 === 1 ? 0.016 : 0) + Math.abs(Math.sin(i * 7.3)) * 0.008;
      const tooth = mesh(new THREE.ConeGeometry(0.0065, len, 5), teeth, this.head, Math.sin(a) * 0.056, 0.04 - len / 2, 0.072 + Math.cos(a) * 0.056);
      tooth.rotation.set(Math.PI + (Math.sin(i * 3.1) * 0.15), 0, Math.sin(i * 5.7) * 0.18);
    }
    // ---- Lower jaw (hinged): U-shaped bone, gum, teeth ----
    this.jaw.position.set(0, 0.03, 0.02);
    this.head.add(this.jaw);
    mesh(
      sculpted(28, 14, [0.075, 0.032, 0.085], (n) => 1 - 0.35 * Math.max(0, n.y) - 0.25 * gauss(n.x * n.x + (n.z + 0.9) ** 2, 0.4)),
      skin,
      this.jaw,
      0,
      -0.03,
      0.045
    );
    mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 16, Math.PI), gum, this.jaw, 0, -0.006, 0.05).rotation.set(Math.PI / 2, 0, Math.PI);
    for (let i = 0; i < 8; i++) {
      const a = -0.9 + (i / 7) * 1.8;
      const len = 0.02 + Math.abs(Math.cos(i * 4.1)) * 0.012;
      const tooth = mesh(new THREE.ConeGeometry(0.006, len, 5), teeth, this.jaw, Math.sin(a) * 0.05, -0.004 + len / 2, 0.05 + Math.cos(a) * 0.05);
      tooth.rotation.z = Math.sin(i * 2.3) * 0.2;
    }
    // 💧 Drool strands hanging from the jaw (they sway as it moves)
    const slime = t(new THREE.MeshPhysicalMaterial({ color: 0xcfd8c0, transparent: true, opacity: 0.55, roughness: 0.05, clearcoat: 1 }));
    for (const [x, len] of [[-0.028, 0.11], [0.012, 0.16], [0.034, 0.08]] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(x, -0.02, 0.09);
      this.jaw.add(pivot);
      const strand = mesh(new THREE.CylinderGeometry(0.0022, 0.0012, len, 5), slime, pivot, 0, -len / 2, 0);
      strand.castShadow = false;
      mesh(new THREE.SphereGeometry(0.004, 6, 5), slime, pivot, 0, -len, 0).castShadow = false;
      this.drool.push(pivot);
      this.gore.push(pivot);
    }
  }

  private veinM: THREE.MeshStandardMaterial | null = null;
  private veinMat(t: <T extends { dispose: () => void }>(o: T) => T) {
    if (!this.veinM) this.veinM = t(new THREE.MeshStandardMaterial({ color: 0x2a1830, roughness: 0.45 }));
    return this.veinM;
  }

  // ---------------------------------------------------------------------
  // PATHFINDING
  // ---------------------------------------------------------------------
  private isDoorPassable(doorId?: string) {
    if (!doorId) return true;
    const d = this.doors.get(doorId);
    return !!d && !d.isLocked;
  }

  /** Clear walkable straight line? (unlocked doors count as passable) */
  private walkable(a: THREE.Vector3, b: THREE.Vector3, boxes: CollisionBox[], pad = RADIUS * 0.8) {
    for (const box of boxes) {
      if (box.disabled) continue;
      if (box.doorId && this.isDoorPassable(box.doorId)) continue;
      if (segmentHitsBox(a.x, a.z, b.x, b.z, box, pad)) return false;
    }
    return true;
  }

  private nearestNode(p: THREE.Vector3, boxes: CollisionBox[]): NavNode | null {
    let best: NavNode | null = null;
    let bestD = Infinity;
    let fallback: NavNode | null = null;
    let fallbackD = Infinity;
    for (const n of this.nav.values()) {
      const d = n.pos.distanceToSquared(p);
      if (d < fallbackD) {
        fallbackD = d;
        fallback = n;
      }
      if (d < bestD && this.walkable(p, n.pos, boxes, 0.1)) {
        bestD = d;
        best = n;
      }
    }
    return best ?? fallback;
  }

  /** Dijkstra over the nav graph. Returns world positions (excluding start). */
  private findPath(from: THREE.Vector3, to: THREE.Vector3, boxes: CollisionBox[]): THREE.Vector3[] | null {
    if (this.walkable(from, to, boxes)) return [to.clone()];
    const start = this.nearestNode(from, boxes);
    const end = this.nearestNode(to, boxes);
    if (!start || !end) return null;
    const dist = new Map<string, number>([[start.id, 0]]);
    const prev = new Map<string, string>();
    const open = new Set<string>([start.id]);
    while (open.size) {
      let cur = '';
      let curD = Infinity;
      for (const id of open) {
        const d = dist.get(id)!;
        if (d < curD) {
          curD = d;
          cur = id;
        }
      }
      open.delete(cur);
      if (cur === end.id) break;
      const n = this.nav.get(cur)!;
      for (const l of n.links) {
        if (!this.isDoorPassable(l.doorId)) continue;
        const nd = curD + n.pos.distanceTo(this.nav.get(l.to)!.pos);
        if (nd < (dist.get(l.to) ?? Infinity)) {
          dist.set(l.to, nd);
          prev.set(l.to, cur);
          open.add(l.to);
        }
      }
    }
    if (!dist.has(end.id)) return null;
    const ids: string[] = [];
    for (let c: string | undefined = end.id; c; c = prev.get(c)) ids.unshift(c);
    const pts = ids.map((id) => this.nav.get(id)!.pos.clone());
    pts.push(to.clone());
    // Skip the first node if we can already head to the second one
    while (pts.length > 1 && this.walkable(from, pts[1], boxes)) pts.shift();
    return pts;
  }

  private skinMat!: THREE.MeshStandardMaterial;
  private gownMat!: THREE.MeshStandardMaterial;

  private cosmetic = new THREE.Group();
  /** 👑 cape, sceptre, armour… from the outfit */
  private bodyExtras: THREE.Group[] = [];
  private cosmeticDisposables: { dispose: () => void }[] = [];

  /** Player customisation: skin tint, glowing eyes, gown scraps, accessory, outfit. */
  /** ✨ Animated skin worn by the creature */
  private fx: FxHandle | null = null;
  /** 🏅 rarity glow (exclusive / legendary outfits) */
  private prestige: FxHandle | null = null;
  public tickFx(delta: number) {
    this.prestige?.tick(delta);
    if (!this.fx) return;
    this.fx.tick(delta);
    if (this.fx.eyes && !this.blind) this.eyeMat.emissive.copy(this.fx.eyes());
  }
  // ---------------------------------------------------------------------
  // 👩‍⚕️ L'Infirmière: only moves when nobody is looking at her
  // ---------------------------------------------------------------------
  public nurse = false;
  /** Set by the engine every frame: a player has her in view */
  public observed = false;
  private lookLocked = false;
  public makeNurse() {
    this.lookLocked = false;
    this.applyLook({ skin: '#ece6dc', eyes: '#1a0000', gown: '#f6f6f2', acc: 'bandages' });
    this.lookLocked = true;
    this.nurse = true;
    this.speedMul = 1.35;
    this.eyeMat.emissiveIntensity = 0.4;
    // Tall and thin
    this.mesh.scale.set(0.92, 1.12, 0.9);
  }
  /** A creature that keeps its own look (bosses), bigger or smaller */
  public setFixedLook(look: { skin: string; eyes: string; gown: string; acc?: string; outfit?: string }, scale = 1) {
    this.lookLocked = false;
    this.applyLook(look);
    this.lookLocked = true;
    this.mesh.scale.setScalar(scale);
    // A boss in a level: no showcase glow under its feet (it would give it away in the dark)
    if (this.prestige) {
      this.mesh.remove(this.prestige.group);
      this.prestige = null;
    }
  }
  /** Can someone at `eye` see her head (walls in between)? */
  public visibleFrom(eye: THREE.Vector3, boxes: CollisionBox[]) {
    return this.lineOfSight(eye, this.eye(), boxes);
  }

  public applyLook(look: { skin: string; eyes: string; gown: string; acc?: string; outfit?: string; fx?: string }) {
    if (this.lookLocked) return;
    const o = look.outfit ? monsterOutfit(look.outfit) : undefined;
    const skin = this.skinMat;
    skin.color.set(o?.skin ?? look.skin);
    this.gownMat.color.set(o?.gown ?? look.gown);
    this.eyeMat.emissive.set(o?.eyes ?? look.eyes);
    const fx = o?.skinFx;
    skin.metalness = fx === 'gold' ? 0.85 : 0;
    skin.roughness = fx === 'gold' ? 0.28 : fx === 'bone' ? 0.6 : fx === 'frost' ? 0.85 : fx === 'toxic' ? 0.3 : 0.42;
    skin.emissive.set(
      fx === 'inferno' ? 0xff3a00 : fx === 'shadow' ? 0x14002a : fx === 'frost' ? 0x5ab0ff : fx === 'toxic' ? 0x3aff1a : fx === 'abyss' ? 0x0a3a8a : 0x000000
    );
    skin.emissiveMap = fx === 'inferno' ? skin.map : null;
    skin.emissiveIntensity = fx === 'inferno' ? 1.4 : fx === 'shadow' ? 0.6 : fx === 'frost' ? 0.18 : fx === 'toxic' ? 0.45 : fx === 'abyss' ? 0.5 : 0;
    skin.transparent = fx === 'shadow';
    skin.opacity = fx === 'shadow' ? 0.82 : 1;
    skin.needsUpdate = true;
    // Gore only on the "flesh" looks (not on gold, shadow, frost, abyss or bone)
    const goreOn = !fx || fx === 'toxic' || fx === 'inferno';
    for (const g of this.gore) g.visible = goreOn;

    this.cosmeticDisposables.forEach((d) => d.dispose());
    this.cosmeticDisposables = [];
    this.cosmetic.clear();
    const track = <T extends { dispose: () => void }>(x: T) => {
      this.cosmeticDisposables.push(x);
      return x;
    };
    for (const id of new Set([...(o?.accs ?? []), ...(look.acc ? [look.acc] : [])])) this.cosmetic.add(buildMonsterAccessory(id, track));
    if (!this.cosmetic.parent) this.head.add(this.cosmetic);
    this.bodyExtras.forEach((b) => b.removeFromParent());
    this.bodyExtras = [];
    for (const id of o?.body ?? []) {
      const ex = buildMonsterBodyExtra(id, track);
      if (!ex) continue;
      const parent = ex.at === 'hand' ? this.arms[1]?.elbow : this.spine;
      if (!parent) continue;
      parent.add(ex.group);
      this.bodyExtras.push(ex.group);
    }
    if (this.fx) this.mesh.remove(this.fx.group);
    // Your own effect, otherwise the one that comes with the outfit
    const fxId = look.fx || o?.fx;
    this.fx = fxId ? buildFx(fxId, track, 2.3, true) : null;
    if (this.fx) this.mesh.add(this.fx.group);
    if (this.prestige) this.mesh.remove(this.prestige.group);
    this.prestige = buildPrestige(outfitRank('monster', look.outfit), new THREE.Color(o?.eyes ?? look.eyes).getHex(), track, 2.3);
    if (this.prestige) this.mesh.add(this.prestige.group);
  }

  /** Chapter 2 — "the Blind One": no eyes, bandaged head, terrifying hearing. */
  public blind = false;
  public makeBlind() {
    this.blind = true;
    this.patrolSpeed = 1.25;
    this.investigateSpeed = 3.0;
    this.chaseSpeed = 5.0;
    this.applyLook({ skin: '#cdc6b4', eyes: '#000000', gown: '#2c3329', acc: 'bandages' });
    this.eyeMat.emissiveIntensity = 0;
    this.eyeMat.color.set(0x050505);
  }

  /** Path through the hospital (used to steer the creature player in anti-camping). */
  public planPath(from: THREE.Vector3, to: THREE.Vector3, boxes: CollisionBox[]) {
    return this.findPath(from, to, boxes);
  }

  /** All navigation nodes (to pick a far-away destination). */
  public get navPoints() {
    return [...this.nav.values()].map((n) => n.pos);
  }

  private setGoal(target: THREE.Vector3, boxes: CollisionBox[]) {
    this.goal.copy(target);
    this.path = this.findPath(this.position, target, boxes) ?? [];
    this.repathTimer = 0.5;
  }

  private nextPatrolGoal(boxes: CollisionBox[]) {
    for (let tries = 0; tries < this.route.length; tries++) {
      this.routeIdx = (this.routeIdx + 1) % this.route.length;
      const node = this.nav.get(this.route[this.routeIdx]);
      if (!node) continue;
      const p = this.findPath(this.position, node.pos, boxes);
      if (p) {
        this.goal.copy(node.pos);
        this.path = p;
        return;
      }
    }
    this.path = [];
  }

  // ---------------------------------------------------------------------
  // SENSES
  // ---------------------------------------------------------------------
  /** Set when the last heard noise came from a hidden player (talking in a locker…). */
  private noiseFromHiding = false;

  /** Sedative syringe: knocked out for `seconds`. */
  /** a level keeps it down itself (SiteB, the Dungeon) */
  public holdStun = false;
  public stun(seconds: number) {
    this.state = 'STUNNED';
    this.stateTimer = seconds;
    this.path = [];
    this.speedNow = 0;
  }

  public alertNoise(origin: THREE.Vector3, loudness: number, boxes: CollisionBox[], fromHiding = false) {
    // Daily mutator "Géants": they hear from further away
    loudness *= this.mesh.scale.x > 1.1 ? 1.3 : 1;
    if (this.state === 'STUNNED') return;
    if (this.state === 'CHASE' && !this.blind) return;
    const dist = this.position.distanceTo(origin);
    // Walls muffle sound
    const occluded = !this.lineOfSight(this.eye(), new THREE.Vector3(origin.x, 1.2, origin.z), boxes);
    const range = loudness * (occluded ? 0.55 : 1) * (this.blind ? 1.5 : this.senseMul);
    if (this.blind && dist < range) {
      // The Blind One hunts by ear: every sound steers it, a loud one close by makes it lunge
      this.noiseFromHiding = fromHiding;
      this.lastKnown.copy(origin);
      if (this.state === 'CHASE') {
        this.lostSightTimer = 0;
        return;
      }
      if (dist < 7 && loudness >= 8 && !fromHiding) {
        this.startChase(origin);
        return;
      }
      if (this.state === 'INVESTIGATE' || this.state === 'SEARCH') {
        this.state = 'INVESTIGATE';
        this.setGoal(origin, boxes);
        return;
      }
      this.state = 'LISTEN';
      this.stateTimer = 0.5 + Math.random() * 0.4;
      this.path = [];
      sound.playMonsterGrowl(dist, 0);
      return;
    }
    if (dist < range) {
      this.noiseFromHiding = fromHiding;
      this.state = 'LISTEN';
      this.stateTimer = 1.2 + Math.random() * 0.6;
      this.lastKnown.copy(origin);
      this.path = [];
      sound.playMonsterGrowl(dist, 0);
    }
  }

  private eye() {
    return new THREE.Vector3(this.position.x, 2.0, this.position.z);
  }

  private lineOfSight(a: THREE.Vector3, b: THREE.Vector3, boxes: CollisionBox[]) {
    for (const box of boxes) {
      if (box.disabled) continue;
      if (box.max.y < 1.3) continue; // low furniture does not block sight
      if (segmentHitsBox(a.x, a.z, b.x, b.z, box, -0.02)) return false;
    }
    return true;
  }

  private canSee(s: MonsterSenses, boxes: CollisionBox[]) {
    if (s.playerHidden) return false;
    const dist = this.position.distanceTo(s.playerPos);
    // 💨 Smoke grenade: no sight through the cloud (unless right next to you)
    if (dist > 1.5 && SMOKES.some((c) => segPointDist(this.position.x, this.position.z, s.playerPos.x, s.playerPos.z, c.x, c.z) < c.r)) return false;
    // Blind: it only "sees" what it brushes against
    if (this.blind) return dist < 1.6;
    // Mostly blind: it sees light and close movement
    const range = (3.5 + 13 * s.playerVisibility) * this.senseMul;
    if (dist > range) return false;
    if (dist > 2.5) {
      const fwd = new THREE.Vector3(Math.sin(this.mesh.rotation.y), 0, Math.cos(this.mesh.rotation.y));
      const to = s.playerPos.clone().sub(this.position).setY(0).normalize();
      if (fwd.dot(to) < 0.15) return false;
    }
    return this.lineOfSight(this.eye(), s.playerPos, boxes);
  }

  // ---------------------------------------------------------------------
  // UPDATE
  // ---------------------------------------------------------------------
  /** Index of the player currently hunted (multiplayer). */
  private targetIdx = 0;

  /**
   * Several players: hunt the one it can see (keeping its current prey if
   * still in sight), otherwise keep track of the closest one.
   */
  public updateMulti(
    delta: number,
    players: MonsterSenses[],
    listener: Listener,
    boxes: CollisionBox[],
    onCatch: (playerIdx: number) => void
  ) {
    const alive = players.map((p, i) => (p.dead ? -1 : i)).filter((i) => i >= 0);
    if (alive.length === 0) {
      // Nobody left: wander
      const nobody: MonsterSenses = {
        playerPos: new THREE.Vector3(1e4, 0, 1e4),
        playerHidden: true,
        playerVisibility: 0,
        listenerRight: listener.right,
      };
      this.update(delta, nobody, boxes, () => {}, listener);
      return;
    }
    const seen = alive.filter((i) => this.canSee(players[i], boxes));
    const d = (i: number) => this.position.distanceTo(players[i].playerPos);
    let t: number;
    if (this.state === 'CHASE' && alive.includes(this.targetIdx) && (seen.includes(this.targetIdx) || seen.length === 0)) {
      t = this.targetIdx;
    } else if (seen.length) {
      t = seen.reduce((a, b) => (d(a) <= d(b) ? a : b));
    } else {
      t = alive.reduce((a, b) => (d(a) <= d(b) ? a : b));
    }
    this.targetIdx = t;
    this.update(delta, players[t], boxes, () => onCatch(t), listener);
  }

  public update(delta: number, s: MonsterSenses, boxes: CollisionBox[], onCatch: () => void, listener?: Listener) {
    this.animTime += delta;
    this.stateTimer -= delta;
    this.growlTimer -= delta;
    this.footstepTimer -= delta;
    this.repathTimer -= delta;

    const toPlayer = s.playerPos.clone().sub(this.position).setY(0);
    const dist = toPlayer.length();
    // Sounds are heard from the local player's position
    const toEar = (listener?.pos ?? s.playerPos).clone().sub(this.position).setY(0);
    const earDist = toEar.length();
    const pan = earDist > 0.01 ? THREE.MathUtils.clamp(toEar.normalize().dot(listener?.right ?? s.listenerRight) * -1, -1, 1) : 0;

    if (this.growlTimer <= 0 && !this.nurse) {
      sound.playMonsterGrowl(earDist, pan);
      this.growlTimer = 5 + Math.random() * 7;
    }

    // Sedated: slumped on the floor, harmless until it wakes up
    if (this.state === 'STUNNED') {
      this.speedNow = 0;
      if (this.stateTimer <= 0) {
        this.state = 'SEARCH';
        this.stateTimer = 4;
        this.path = [];
        sound.playMonsterGrowl(earDist, pan);
      }
      this.animate(delta);
      this.head.getWorldPosition(this.headWorld);
      return;
    }

    // 👩‍⚕️ The nurse: frozen while watched, otherwise she comes straight at you
    if (this.nurse) {
      if (this.observed) {
        this.speedNow = 0;
        this.head.getWorldPosition(this.headWorld);
        return;
      }
      if (!s.playerHidden && !s.dead && dist < 30) {
        this.state = 'CHASE';
        this.lastKnown.copy(s.playerPos);
        this.lostSightTimer = 0;
      }
    }
    const sees = this.canSee(s, boxes);
    let speed = 0;

    // It followed your voice to the locker: it rips the door open
    if (
      s.playerHidden &&
      !s.cloaked &&
      this.noiseFromHiding &&
      (this.state === 'INVESTIGATE' || this.state === 'SEARCH') &&
      dist < 1.8 &&
      this.lastKnown.distanceTo(s.playerPos) < 1.6
    ) {
      onCatch();
      return;
    }
    if (!s.playerHidden) this.noiseFromHiding = false;

    switch (this.state) {
      case 'PATROL':
        if (sees) {
          this.startChase(s.playerPos);
          break;
        }
        if (this.path.length === 0) this.nextPatrolGoal(boxes);
        speed = this.patrolSpeed;
        break;

      case 'LISTEN':
        this.faceToward(this.lastKnown, 3 * delta);
        if (sees) {
          this.startChase(s.playerPos);
          break;
        }
        if (this.stateTimer <= 0) {
          this.state = 'INVESTIGATE';
          this.setGoal(this.lastKnown, boxes);
        }
        break;

      case 'INVESTIGATE':
        if (sees) {
          this.startChase(s.playerPos);
          break;
        }
        speed = this.investigateSpeed;
        if (this.path.length === 0 || this.position.distanceTo(this.lastKnown) < 1.0) {
          this.state = 'SEARCH';
          this.stateTimer = 5;
        }
        break;

      case 'SEARCH':
        if (sees) {
          this.startChase(s.playerPos);
          break;
        }
        this.mesh.rotation.y += Math.sin(this.animTime * 1.7) * 1.6 * delta;
        if (this.stateTimer <= 0) {
          this.state = 'RETURN';
          this.path = [];
        }
        break;

      case 'CHASE': {
        if (s.playerHidden) {
          // It saw you climb into that locker...
          if (dist < 2.6 && !s.cloaked) {
            onCatch();
            return;
          }
          this.state = 'TARGET_LOST';
          this.stateTimer = 4;
          this.path = [];
          break;
        }
        if (sees) {
          this.lostSightTimer = 0;
          this.lastKnown.copy(s.playerPos);
        } else {
          this.lostSightTimer += delta;
          if (this.lostSightTimer > this.chaseGiveUp) {
            this.state = 'SEARCH';
            this.stateTimer = 5;
            this.setGoal(this.lastKnown, boxes);
            break;
          }
        }
        // Keeps tracking the player for a moment after losing sight (it "smells" you)
        const target = this.lostSightTimer < 1.5 ? s.playerPos : this.lastKnown;
        if (this.repathTimer <= 0 || this.path.length === 0) this.setGoal(target, boxes);
        else if (this.path.length === 1) this.path[0].copy(target);
        speed = this.chaseSpeed;
        if (this.footstepTimer <= 0) {
          sound.playMonsterFootstep(earDist, pan, true);
          if (this.bells) sound.playBells(earDist, pan);
          this.footstepTimer = 0.27;
        }
        break;
      }

      case 'TARGET_LOST':
        this.mesh.rotation.y += 1.6 * delta;
        if (this.stateTimer <= 0) {
          this.state = 'RETURN';
          this.path = [];
        }
        break;

      case 'RETURN':
        if (sees) {
          this.startChase(s.playerPos);
          break;
        }
        this.state = 'PATROL';
        this.path = [];
        break;
    }

    // Catch
    if (!s.playerHidden && dist < 1.15 && (this.state === 'CHASE' || dist < 0.9)) {
      onCatch();
      return;
    }

    // Slow footsteps while patrolling (audible through walls)
    if (speed > 0 && this.state !== 'CHASE' && this.footstepTimer <= 0) {
      sound.playMonsterFootstep(earDist, pan, false);
      if (this.bells) sound.playBells(earDist, pan);
      this.footstepTimer = 0.62;
    }

    this.followPath(delta, speed * this.speedMul, boxes);
    this.animate(delta);
    this.head.getWorldPosition(this.headWorld);
  }

  // ---------------------------------------------------------------------
  // MULTIPLAYER REPLICA (guest side): the host runs the AI, we only follow
  // ---------------------------------------------------------------------
  private net = { x: 0, z: 0, ry: 0, speed: 0, state: 'PATROL' as MonsterState, has: false };

  public get currentSpeed() {
    return this.speedNow;
  }

  public netApply(x: number, z: number, ry: number, state: MonsterState, speed: number) {
    this.net = { x, z, ry, speed, state, has: true };
  }

  public netUpdate(delta: number, listener: Listener) {
    if (!this.net.has) return;
    this.animTime += delta;
    this.growlTimer -= delta;
    this.footstepTimer -= delta;

    const prev = this.state;
    this.state = this.net.state;
    if (this.state === 'CHASE' && prev !== 'CHASE') sound.playMonsterChaseRoar();

    // Smoothly follow the host's position (teleport if far off)
    const dx = this.net.x - this.position.x;
    const dz = this.net.z - this.position.z;
    if (Math.hypot(dx, dz) > 4) {
      this.position.set(this.net.x, 0, this.net.z);
    } else {
      const k = 1 - Math.exp(-12 * delta);
      this.position.x += dx * k;
      this.position.z += dz * k;
    }
    let dr = this.net.ry - this.mesh.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    this.mesh.rotation.y += dr * (1 - Math.exp(-12 * delta));
    this.mesh.position.copy(this.position);
    this.speedNow = this.net.speed;

    // Local sounds
    const toEar = listener.pos.clone().sub(this.position).setY(0);
    const earDist = toEar.length();
    const pan = earDist > 0.01 ? THREE.MathUtils.clamp(toEar.normalize().dot(listener.right) * -1, -1, 1) : 0;
    if (this.growlTimer <= 0) {
      sound.playMonsterGrowl(earDist, pan);
      this.growlTimer = 5 + Math.random() * 7;
    }
    if (this.speedNow > 0.3 && this.footstepTimer <= 0) {
      const chasing = this.state === 'CHASE';
      sound.playMonsterFootstep(earDist, pan, chasing);
      if (this.bells) sound.playBells(earDist, pan);
      this.footstepTimer = chasing ? 0.27 : 0.62;
    }

    this.animate(delta);
    this.head.getWorldPosition(this.headWorld);
  }

  private startChase(playerPos: THREE.Vector3) {
    if (this.state !== 'CHASE') {
      sound.playMonsterChaseRoar();
      this.path = [];
    }
    this.state = 'CHASE';
    this.lostSightTimer = 0;
    this.lastKnown.copy(playerPos);
  }

  private followPath(delta: number, speed: number, boxes: CollisionBox[]) {
    this.speedNow = THREE.MathUtils.damp(this.speedNow, speed, 6, delta);
    if (this.path.length === 0 || this.speedNow < 0.05) return;

    const target = this.path[0];
    const dir = target.clone().sub(this.position).setY(0);
    const len = dir.length();
    if (len < 0.45) {
      this.path.shift();
      return;
    }
    dir.divideScalar(len);
    this.faceToward(target, 6 * delta);

    // Open doors that are in the way
    for (const door of this.doors.values()) {
      if (!door.isOpen && !door.isLocked && door.center.distanceTo(this.position) < 1.6) {
        this.onOpenDoor(door);
      }
    }

    const step = dir.multiplyScalar(Math.min(this.speedNow * delta, len));
    this.slide(step, boxes);

    // Unstick: if barely moving, re-plan
    this.stuckTimer += delta;
    if (this.stuckTimer > 1) {
      if (this.position.distanceTo(this.lastPos) < 0.2) {
        this.path = this.findPath(this.position, this.goal, boxes) ?? [];
        if (this.state === 'PATROL') this.nextPatrolGoal(boxes);
      }
      this.lastPos.copy(this.position);
      this.stuckTimer = 0;
    }
  }

  private blocked(x: number, z: number, boxes: CollisionBox[]) {
    for (const b of boxes) {
      if (b.disabled) continue;
      if (b.doorId && this.isDoorPassable(b.doorId)) continue;
      if (x + RADIUS > b.min.x && x - RADIUS < b.max.x && z + RADIUS > b.min.z && z - RADIUS < b.max.z) return true;
    }
    return false;
  }

  private slide(step: THREE.Vector3, boxes: CollisionBox[]) {
    const nx = this.position.x + step.x;
    if (!this.blocked(nx, this.position.z, boxes)) this.position.x = nx;
    const nz = this.position.z + step.z;
    if (!this.blocked(this.position.x, nz, boxes)) this.position.z = nz;
    this.mesh.position.copy(this.position);
  }

  private faceToward(target: THREE.Vector3, maxStep: number) {
    const angle = Math.atan2(target.x - this.position.x, target.z - this.position.z);
    let diff = angle - this.mesh.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.mesh.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), maxStep);
  }

  // ---------------------------------------------------------------------
  // ANIMATION
  // ---------------------------------------------------------------------
  private animate(delta: number) {
    this.tickFx(delta);
    if (this.state === 'STUNNED') {
      // Slumped on its knees, twitching
      const k = 1 - Math.exp(-6 * delta);
      this.hips.position.y += (0.55 - this.hips.position.y) * k;
      this.spine.rotation.x += (1.15 - this.spine.rotation.x) * k;
      this.legs.forEach((l) => {
        l.hip.rotation.x += (-1.3 - l.hip.rotation.x) * k;
        l.knee.rotation.x += (2.2 - l.knee.rotation.x) * k;
      });
      this.arms.forEach((a) => {
        a.shoulder.rotation.x += (0.3 - a.shoulder.rotation.x) * k;
        a.elbow.rotation.x += (-0.1 - a.elbow.rotation.x) * k;
      });
      this.head.rotation.set(0.6 + Math.sin(this.animTime * 9) * 0.05, 0, 0.4);
      this.jaw.rotation.x = 0.7;
      this.eyeMat.emissiveIntensity = 0.6 + Math.random() * 0.4;
      return;
    }
    const chasing = this.state === 'CHASE';
    const moving = this.speedNow > 0.1;
    this.stepPhase += delta * (moving ? this.speedNow * 2.6 : 0);
    const p = this.stepPhase;
    const amp = moving ? Math.min(1, this.speedNow / 2) : 0;

    // Legs: asymmetric limp; the long feet roll and the bad leg drags its toes
    this.legs.forEach((leg, i) => {
      const ph = p + i * Math.PI;
      const swing = Math.sin(ph) * 0.55 * amp * (i === 0 ? 1 : 0.75);
      leg.hip.rotation.x = THREE.MathUtils.damp(leg.hip.rotation.x, swing, 12, delta);
      const kneeTarget = Math.max(0, -Math.cos(ph)) * 0.9 * amp + 0.08 + (moving ? 0 : 0.06);
      leg.knee.rotation.x = THREE.MathUtils.damp(leg.knee.rotation.x, kneeTarget, 12, delta);
      if (leg.ankle) {
        const flat = -(leg.hip.rotation.x + leg.knee.rotation.x) * 0.85;
        const roll = Math.max(0, Math.sin(ph - 0.4)) * (i === 0 ? 0.45 : 0.7) * amp;
        leg.ankle.rotation.x = THREE.MathUtils.damp(leg.ankle.rotation.x, flat + roll, 12, delta);
      }
    });
    // Heavy, wet breathing: the ribcage heaves, faster and deeper during the chase
    this.breathT += delta * (chasing ? 5.5 : 1.7);
    const br = Math.sin(this.breathT);
    this.spine.scale.set(1 + br * (chasing ? 0.035 : 0.02), 1 + br * 0.008, 1 + br * (chasing ? 0.05 : 0.03));

    // Arms: dangle when walking, reach forward when chasing
    this.arms.forEach((arm, i) => {
      const ph = p + i * Math.PI;
      // Arms hang forward from the hunched shoulders, claws dragging near the knees
      const target = chasing ? -1.3 + Math.sin(ph * 2) * 0.25 : -0.35 + Math.sin(ph + Math.PI) * 0.3 * amp;
      arm.shoulder.rotation.x = THREE.MathUtils.damp(arm.shoulder.rotation.x, target, 8, delta);
      arm.elbow.rotation.x = THREE.MathUtils.damp(arm.elbow.rotation.x, chasing ? -0.5 : -0.45, 8, delta);
      arm.shoulder.rotation.z = (i === 0 ? -1 : 1) * (0.18 + Math.sin(this.animTime * 1.3 + i) * 0.05 + Math.max(0, br) * 0.03);
    });
    // Claws: twitching at rest, opening and snapping shut during the chase
    for (const f of this.fingers) {
      const twitch = Math.random() < 0.01 ? 0.5 : 0;
      const curl = chasing ? 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(this.animTime * 9 + f.i * 0.7)) : 0.25 + Math.sin(this.animTime * 1.4 + f.i) * 0.12 + twitch;
      f.base.rotation.x = THREE.MathUtils.damp(f.base.rotation.x, -0.15 + curl * 0.6, 14, delta);
      f.mid.rotation.x = THREE.MathUtils.damp(f.mid.rotation.x, 0.35 + curl, 14, delta);
    }
    // Drool sways with the head
    this.drool.forEach((d, i) => {
      d.rotation.x = Math.sin(this.animTime * 2.2 + i) * 0.25 - this.jaw.rotation.x * 0.8;
      d.rotation.z = Math.sin(this.animTime * 1.7 + i * 2) * 0.2 - this.head.rotation.z * 0.6;
    });

    // Body: lurching bob, the hips roll with the limp, the shoulders counter-swing
    this.hips.position.y = THREE.MathUtils.damp(this.hips.position.y, 1.08 - Math.abs(Math.sin(p)) * 0.06 * amp - (moving ? 0 : 0.03), 10, delta);
    this.hips.rotation.z = Math.sin(p) * 0.07 * amp;
    this.hips.rotation.y = Math.sin(p) * 0.1 * amp;
    this.spine.rotation.x = THREE.MathUtils.damp(this.spine.rotation.x, (chasing ? 0.6 : 0.38) + br * 0.025, 4, delta);
    this.spine.rotation.z = Math.sin(p) * 0.06 * amp - this.hips.rotation.z * 0.5;
    this.spine.rotation.y = -Math.sin(p) * 0.14 * amp;

    // Head: jerky twitches toward random angles (sometimes an instant snap), jaw
    if (Math.random() < (chasing ? 0.1 : 0.03)) this.headAim.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.6);
    const snap = Math.random() < 0.02 ? 60 : chasing ? 22 : 9;
    this.head.rotation.z = THREE.MathUtils.damp(this.head.rotation.z, this.headAim.x, snap, delta);
    this.head.rotation.y = THREE.MathUtils.damp(this.head.rotation.y, this.headAim.y - this.spine.rotation.y * 0.7, snap, delta);
    this.head.rotation.x = THREE.MathUtils.damp(this.head.rotation.x, -0.45 + br * 0.03, 6, delta);
    const jawTarget = chasing
      ? 0.55 + Math.sin(this.animTime * 30) * 0.1 - (Math.sin(this.animTime * 3.1) > 0.92 ? 0.5 : 0) // snapping bites
      : 0.15 + Math.sin(this.animTime * 2) * 0.1 + Math.max(0, br) * 0.08;
    this.jaw.rotation.x = THREE.MathUtils.damp(this.jaw.rotation.x, jawTarget, 10, delta);
    this.eyeMat.emissiveIntensity = chasing ? 9 : 4 + Math.sin(this.animTime * 3) * 1;
  }

  /**
   * Scripted movement (chapter 3, the Stalker): walk straight toward `target`
   * at `speed`, sliding along walls, with its footsteps and growls.
   */
  public driveToward(target: THREE.Vector3, speed: number, delta: number, boxes: CollisionBox[], listener: Listener, chasing: boolean) {
    this.animTime += delta;
    this.growlTimer -= delta;
    this.footstepTimer -= delta;
    // Sedated: slumped on its knees. It wakes up on its own when the time is up
    // (the levels that drive it themselves can also wake it earlier or later)
    if (this.state === 'STUNNED') {
      this.stateTimer -= delta;
      if (this.stateTimer <= -0.05 && !this.holdStun) {
        this.state = 'SEARCH';
        this.stateTimer = 4;
        return;
      }
      this.speedNow = 0;
      this.animate(delta);
      this.head.getWorldPosition(this.headWorld);
      return;
    }
    const prev = this.state;
    this.state = chasing ? 'CHASE' : 'INVESTIGATE';
    if (chasing && prev !== 'CHASE') sound.playMonsterChaseRoar();
    this.speedNow = THREE.MathUtils.damp(this.speedNow, speed, 6, delta);
    const dir = target.clone().sub(this.position).setY(0);
    const len = dir.length();
    if (len > 0.05 && this.speedNow > 0.05) {
      this.faceToward(target, 8 * delta);
      dir.divideScalar(len).multiplyScalar(Math.min(this.speedNow * delta, len));
      this.slide(dir, boxes);
    }
    this.mesh.position.copy(this.position);
    const toEar = listener.pos.clone().sub(this.position).setY(0);
    const earDist = toEar.length();
    const pan = earDist > 0.01 ? THREE.MathUtils.clamp(toEar.normalize().dot(listener.right) * -1, -1, 1) : 0;
    if (this.growlTimer <= 0) {
      sound.playMonsterGrowl(earDist, pan);
      this.growlTimer = 4 + Math.random() * 5;
    }
    if (this.speedNow > 0.3 && this.footstepTimer <= 0) {
      sound.playMonsterFootstep(earDist, pan, chasing);
      if (this.bells) sound.playBells(earDist, pan);
      this.footstepTimer = chasing ? 0.27 : 0.55;
    }
    this.animate(delta);
    this.head.getWorldPosition(this.headWorld);
  }

  /** Teleport (chapter 3: the Stalker catches up along your trail). */
  public placeAt(x: number, z: number) {
    this.position.set(x, 0, z);
    this.mesh.position.copy(this.position);
  }

  /** Cassette film: breathing / hunting idle animation outside of the game. */
  public animateFilm(delta: number, agitated = false) {
    this.animTime += delta;
    this.state = agitated ? 'CHASE' : 'PATROL';
    this.speedNow = 0;
    this.animate(delta);
  }

  /** Death sequence pose: lunges at the camera. */
  public poseLunge(camPos: THREE.Vector3, t: number) {
    const dir = camPos.clone().sub(this.position).setY(0).normalize();
    const angle = Math.atan2(dir.x, dir.z);
    this.mesh.rotation.y = angle;
    const dist = 1.35 - Math.min(t, 0.35) * 1.2;
    this.position.set(camPos.x - dir.x * dist, 0, camPos.z - dir.z * dist);
    this.mesh.position.copy(this.position);
    this.spine.rotation.x = 0.75;
    this.jaw.rotation.x = 0.9;
    this.arms.forEach((a) => {
      a.shoulder.rotation.x = -1.6;
      a.elbow.rotation.x = -0.3;
    });
    this.head.rotation.set(-0.7, 0, Math.sin(t * 40) * 0.15);
    this.eyeMat.emissiveIntensity = 12;
    this.head.getWorldPosition(this.headWorld);
  }

  public dispose() {
    this.disposables.forEach((d) => d.dispose());
    this.eyeMat.dispose();
  }
}
