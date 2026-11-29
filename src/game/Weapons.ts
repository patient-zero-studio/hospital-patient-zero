import * as THREE from 'three';
import type { GameItem } from '../types';
import type { CollisionBox } from './MapBuilder';

/**
 * 🔧 « Mise à jour des Armes »: hospital things that STUN the creatures (they
 * never kill them: it's still a hide-and-run game). Each one has a few uses.
 */
export type WeaponKind = 'crowbar' | 'extinguisher' | 'slingshot' | 'defib' | 'camera';
export const WEAPON_KINDS: WeaponKind[] = ['crowbar', 'extinguisher', 'slingshot', 'defib', 'camera'];

export interface WeaponDef {
  name: string;
  icon: string;
  desc: string;
  /** how far it reaches (m) */
  range: number;
  /** how well you must aim: cos of the half-angle */
  cone: number;
  /** hits everyone in the cone, or only the closest one */
  area: boolean;
  /** seconds the creature stays stunned */
  stun: number;
  charges: number;
}

export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  crowbar: {
    name: 'Pied-de-biche',
    icon: 'Wrench',
    desc: 'Un grand coup sur la créature, de près (2 m) : elle est sonnée 4 s. Se tord après 3 coups.',
    range: 2.3,
    cone: 0.35,
    area: false,
    stun: 4,
    charges: 3,
  },
  extinguisher: {
    name: 'Extincteur',
    icon: 'FireExtinguisher',
    desc: 'Un jet de neige carbonique en éventail (5 m) : les créatures dedans sont aveuglées 3 s, et un nuage les cache de vous. 2 utilisations.',
    range: 5,
    cone: 0.55,
    area: true,
    stun: 3,
    charges: 2,
  },
  slingshot: {
    name: 'Lance-pierre',
    icon: 'Crosshair',
    desc: 'Visez bien : une bille sonne la créature 2,5 s, jusqu’à 15 m. Ratée, la bille fait du bruit plus loin (une diversion). 5 billes.',
    range: 15,
    cone: 0.97,
    area: false,
    stun: 2.5,
    charges: 5,
  },
  defib: {
    name: 'Défibrillateur',
    icon: 'Zap',
    desc: 'Une seule décharge, à bout portant (2 m)… mais la créature reste à terre 9 s.',
    range: 2.2,
    cone: 0.35,
    area: false,
    stun: 9,
    charges: 1,
  },
  camera: {
    name: 'Appareil photo à flash',
    icon: 'Camera',
    desc: 'Un flash aveuglant : toutes les créatures devant vous (8 m) sont éblouies 3 s. 3 flashs.',
    range: 8,
    cone: 0.6,
    area: true,
    stun: 3,
    charges: 3,
  },
};

/** the item, ready to lie in the world or in your hands */
export const makeWeapon = (kind: WeaponKind): Omit<GameItem, 'id'> => {
  const w = WEAPONS[kind];
  return { name: w.name, type: 'weapon', description: w.desc, icon: w.icon, weapon: kind, quantity: w.charges };
};
export const randomWeapon = () => WEAPON_KINDS[Math.floor(Math.random() * WEAPON_KINDS.length)];

/** is there a wall between the two points? (doors and furniture count) */
export const blockedBetween = (a: THREE.Vector3, b: THREE.Vector3, boxes: CollisionBox[]) => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  const n = Math.max(2, Math.ceil(len / 0.25));
  for (let i = 1; i < n; i++) {
    const x = a.x + (dx * i) / n;
    const z = a.z + (dz * i) / n;
    for (const bx of boxes) {
      if (bx.disabled || bx.max.y < 1.0) continue;
      if (x > bx.min.x && x < bx.max.x && z > bx.min.z && z < bx.max.z) return true;
    }
  }
  return false;
};

// ---------------------------------------------------------------------------
// The 3D models (lying on the floor)
// ---------------------------------------------------------------------------
type Track = <T extends { dispose: () => void }>(o: T) => T;
const add = (track: Track, parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(track(geo), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
};
const mat = (track: Track, color: number, p: THREE.MeshStandardMaterialParameters = {}) => track(new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...p }));

export const buildWeaponModel = (kind: WeaponKind, track: Track, g: THREE.Group) => {
  switch (kind) {
    case 'crowbar': {
      // a red crowbar with a hooked end
      const red = mat(track, 0xb81818, { metalness: 0.6, roughness: 0.35 });
      const steel = mat(track, 0x8a9096, { metalness: 0.9, roughness: 0.3 });
      const bar = add(track, g, new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8), red, 0, 0.013, 0);
      bar.rotation.z = Math.PI / 2;
      const hook = add(track, g, new THREE.TorusGeometry(0.04, 0.012, 6, 12, Math.PI), steel, 0.3, 0.013, 0.04);
      hook.rotation.x = Math.PI / 2;
      const claw = add(track, g, new THREE.BoxGeometry(0.06, 0.012, 0.03), steel, -0.32, 0.013, 0.015);
      claw.rotation.y = 0.4;
      break;
    }
    case 'extinguisher': {
      // a red extinguisher standing up, black hose, silver handle
      const red = mat(track, 0xd01818, { metalness: 0.3, roughness: 0.35 });
      const black = mat(track, 0x141414, { roughness: 0.7 });
      const steel = mat(track, 0xc8ccd0, { metalness: 0.9, roughness: 0.25 });
      add(track, g, new THREE.CylinderGeometry(0.075, 0.075, 0.42, 18), red, 0, 0.21, 0);
      add(track, g, new THREE.SphereGeometry(0.075, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 0.42, 0);
      add(track, g, new THREE.CylinderGeometry(0.02, 0.025, 0.06, 10), black, 0, 0.5, 0);
      add(track, g, new THREE.BoxGeometry(0.12, 0.015, 0.03), steel, 0.03, 0.54, 0);
      const hose = add(track, g, new THREE.TorusGeometry(0.09, 0.012, 6, 14, Math.PI), black, 0.09, 0.42, 0);
      hose.rotation.z = -Math.PI / 2;
      add(track, g, new THREE.BoxGeometry(0.11, 0.06, 0.005), mat(track, 0xf4f4f0), 0, 0.22, 0.076);
      break;
    }
    case 'slingshot': {
      // a wooden Y with a rubber band and a little bag of marbles
      const wood = mat(track, 0x8a5a2a, { roughness: 0.8 });
      const rubber = mat(track, 0xc81830, { roughness: 0.6 });
      const s = new THREE.Group();
      s.rotation.x = -Math.PI / 2;
      s.position.y = 0.015;
      g.add(s);
      add(track, s, new THREE.CylinderGeometry(0.012, 0.014, 0.12, 8), wood, 0, -0.06, 0);
      for (const side of [-1, 1]) {
        const arm = add(track, s, new THREE.CylinderGeometry(0.01, 0.012, 0.1, 8), wood, side * 0.03, 0.04, 0);
        arm.rotation.z = -side * 0.5;
        add(track, s, new THREE.BoxGeometry(0.004, 0.08, 0.008), rubber, side * 0.035, 0.07, 0.01).rotation.z = side * 0.6;
      }
      add(track, s, new THREE.BoxGeometry(0.03, 0.02, 0.01), rubber, 0, 0.11, 0.01);
      for (let i = 0; i < 3; i++) add(track, g, new THREE.SphereGeometry(0.01, 8, 6), mat(track, [0x3a8ae8, 0xe8c040, 0x40c060][i], { roughness: 0.1 }), 0.1 + i * 0.022, 0.01, 0.05);
      break;
    }
    case 'defib': {
      // a yellow defibrillator case, two paddles with coiled wires
      const yellow = mat(track, 0xf5c400, { roughness: 0.45 });
      const dark = mat(track, 0x1a1a1e, { roughness: 0.6 });
      const green = track(new THREE.MeshBasicMaterial({ color: 0x30ff60 }));
      add(track, g, new THREE.BoxGeometry(0.26, 0.11, 0.2), yellow, 0, 0.055, 0);
      add(track, g, new THREE.BoxGeometry(0.1, 0.002, 0.06), dark, -0.05, 0.111, -0.03);
      add(track, g, new THREE.BoxGeometry(0.05, 0.002, 0.03), green, -0.05, 0.112, -0.03);
      add(track, g, new THREE.BoxGeometry(0.03, 0.002, 0.03), mat(track, 0xe01818), 0.07, 0.112, 0.05);
      for (const side of [-1, 1]) {
        add(track, g, new THREE.BoxGeometry(0.08, 0.03, 0.05), dark, side * 0.1, 0.015, 0.17);
        add(track, g, new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), dark, side * 0.1, 0.04, 0.17);
        const wire = add(track, g, new THREE.TorusGeometry(0.04, 0.004, 4, 12), dark, side * 0.07, 0.01, 0.12);
        wire.rotation.x = Math.PI / 2;
      }
      add(track, g, new THREE.BoxGeometry(0.05, 0.05, 0.002), mat(track, 0xffffff), 0.06, 0.06, 0.101);
      break;
    }
    case 'camera': {
      // an old instant camera with a big flash on top
      const body = mat(track, 0x2a2a2e, { roughness: 0.5 });
      const silver = mat(track, 0xd0d4d8, { metalness: 0.8, roughness: 0.25 });
      const glass = mat(track, 0x0a1420, { metalness: 0.3, roughness: 0.05 });
      add(track, g, new THREE.BoxGeometry(0.16, 0.1, 0.08), body, 0, 0.05, 0);
      const lens = add(track, g, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 18), silver, 0, 0.05, 0.05);
      lens.rotation.x = Math.PI / 2;
      const glassM = add(track, g, new THREE.CylinderGeometry(0.026, 0.026, 0.005, 18), glass, 0, 0.05, 0.066);
      glassM.rotation.x = Math.PI / 2;
      add(track, g, new THREE.BoxGeometry(0.06, 0.035, 0.04), silver, 0.04, 0.12, 0);
      add(track, g, new THREE.BoxGeometry(0.05, 0.025, 0.002), track(new THREE.MeshBasicMaterial({ color: 0xfffbe8 })), 0.04, 0.12, 0.021);
      add(track, g, new THREE.CylinderGeometry(0.01, 0.01, 0.01, 10), mat(track, 0xd01818), -0.05, 0.105, 0.02);
      break;
    }
  }
};
