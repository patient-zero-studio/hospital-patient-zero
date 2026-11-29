import * as THREE from 'three';
import type { Head } from './ShopHats';

/**
 * 🎉 « Fêtes 2028 »: new hats for the 2028 editions of the events.
 * Built for any head (they fit both the human and the creature).
 */
type Track = <T extends { dispose: () => void }>(o: T) => T;

const add = (track: Track, parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(track(geo), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
};
const std = (track: Track, color: number, opts: THREE.MeshStandardMaterialParameters = {}) => track(new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...opts }));
const glass = (track: Track, color = 0xdff4ff) => track(new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false }));

export const FEST_HATS_28 = ['candlecrown', 'spiderhat', 'starhat', 'snowglobe', 'angelhalo', 'arrowhead', 'nesthat', 'bunnybeanie', 'fishbowl'];

const band = (track: Track, g: THREE.Group, h: Head, y: number, mat: THREE.Material, grow = 1.02, tube = 0.011) => {
  const b = add(track, g, new THREE.TorusGeometry(h.rx * grow, tube * h.s, 8, 32), mat, 0, y, 0);
  b.rotation.x = Math.PI / 2;
  b.scale.y = h.rz / h.rx;
  return b;
};

/** a five-pointed star in the XY plane */
const starGeo = (track: Track, r: number, depth: number) => {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const rr = i % 2 ? r * 0.45 : r;
    if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: r * 0.06, bevelSegments: 2 });
  geo.center();
  return track(geo);
};

export const buildFestHat28 = (id: string, h: Head, track: Track, g: THREE.Group): boolean => {
  const { s } = h;
  switch (id) {
    case 'candlecrown': {
      // 🕯️ a black iron crown of melting candles, little flames on top
      const iron = std(track, 0x1a1a1e, { metalness: 0.8, roughness: 0.4 });
      const wax = std(track, 0xf0e8d0, { roughness: 0.7 });
      const flame = track(new THREE.MeshBasicMaterial({ color: 0xffb030 }));
      band(track, g, h, h.top - 0.035 * s, iron, 1.0, 0.012);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const x = Math.cos(a) * h.rx * 0.95;
        const z = Math.sin(a) * h.rz * 0.95;
        const tall = (0.04 + (i % 3) * 0.015) * s;
        add(track, g, new THREE.CylinderGeometry(0.009 * s, 0.01 * s, tall, 8), wax, x, h.top - 0.03 * s + tall / 2, z);
        // a drip of wax
        add(track, g, new THREE.SphereGeometry(0.006 * s, 6, 4), wax, x + 0.006 * s, h.top - 0.03 * s + tall * 0.3, z).scale.y = 2;
        const f = add(track, g, new THREE.ConeGeometry(0.006 * s, 0.018 * s, 6), flame, x, h.top - 0.03 * s + tall + 0.01 * s, z);
        f.castShadow = false;
      }
      return true;
    }
    case 'spiderhat': {
      // 🕷️ a big hairy spider sitting on the head, legs hanging down
      const black = std(track, 0x141016, { roughness: 0.95 });
      const red = track(new THREE.MeshBasicMaterial({ color: 0xff2020 }));
      const body = add(track, g, new THREE.SphereGeometry(0.05 * s, 14, 10), black, 0, h.top + 0.01 * s, -0.01 * s);
      body.scale.set(1, 0.7, 1.25);
      add(track, g, new THREE.SphereGeometry(0.03 * s, 12, 8), black, 0, h.top + 0.0 * s, 0.05 * s);
      for (const x of [-0.011, 0.011, -0.02, 0.02]) add(track, g, new THREE.SphereGeometry(0.005 * s, 6, 4), red, x * s, h.top + 0.012 * s, 0.077 * s);
      // a red hourglass on its back
      add(track, g, new THREE.OctahedronGeometry(0.012 * s), red, 0, h.top + 0.045 * s, -0.015 * s).scale.set(0.6, 0.4, 1.4);
      // 8 legs spreading out all around the body, knees up, feet down on the head
      for (const side of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const leg = new THREE.Group();
          leg.position.set(0, h.top + 0.012 * s, 0.01 * s);
          const a = -0.85 + k * 0.57;
          leg.rotation.y = side > 0 ? -a : Math.PI + a;
          g.add(leg);
          const up = add(track, leg, new THREE.CylinderGeometry(0.005 * s, 0.006 * s, 0.07 * s, 5), black, 0.055 * s, 0.022 * s, 0);
          up.rotation.z = -1.0;
          const down = add(track, leg, new THREE.CylinderGeometry(0.004 * s, 0.005 * s, 0.08 * s, 5), black, 0.1 * s, -0.005 * s, 0);
          down.rotation.z = 0.45;
        }
      }
      return true;
    }
    case 'starhat': {
      // ⭐ the golden star from the top of the Christmas tree, on a little green cone
      const green = std(track, 0x1f6b2a, { roughness: 0.85 });
      const gold = std(track, 0xffd23a, { metalness: 0.9, roughness: 0.25, emissive: 0x6a4a00, emissiveIntensity: 0.6 });
      const cone = add(track, g, new THREE.ConeGeometry(h.rx * 0.95, 0.12 * s, 18), green, 0, h.top + 0.035 * s, 0);
      cone.scale.z = h.rz / h.rx;
      const ball = [std(track, 0xd01020, { metalness: 0.5, roughness: 0.3 }), std(track, 0x2a6ae8, { metalness: 0.5, roughness: 0.3 })];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const y = h.top + (i % 2 ? 0.02 : 0.045) * s;
        const r = h.rx * (i % 2 ? 0.75 : 0.52);
        add(track, g, new THREE.SphereGeometry(0.009 * s, 8, 6), ball[i % 2], Math.cos(a) * r, y, Math.sin(a) * r * (h.rz / h.rx));
      }
      add(track, g, starGeo(track, 0.04 * s, 0.012 * s), gold, 0, h.top + 0.13 * s, 0);
      return true;
    }
    case 'snowglobe': {
      // 🔮 a glass snow globe over the head, a tiny snowy fir inside… and snowflakes
      const wood = std(track, 0x5a3420, { roughness: 0.6 });
      const r = Math.max(h.rx, h.rz) * 1.45;
      add(track, g, new THREE.SphereGeometry(r, 24, 16), glass(track), 0, h.cy + 0.01 * s, 0);
      const base = add(track, g, new THREE.CylinderGeometry(r * 0.85, r * 0.95, 0.03 * s, 24), wood, 0, h.cy - r * 0.75, 0);
      base.castShadow = false;
      const flake = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        const rr = r * (0.75 + Math.random() * 0.2);
        const y = (Math.random() - 0.3) * r;
        add(track, g, new THREE.SphereGeometry(0.004 * s, 4, 3), flake, Math.cos(a) * rr, h.cy + y, Math.sin(a) * rr).castShadow = false;
      }
      add(track, g, new THREE.ConeGeometry(0.02 * s, 0.05 * s, 8), std(track, 0x1f6b2a), r * 0.55, h.top + 0.0 * s, 0);
      return true;
    }
    case 'angelhalo': {
      // 😇 a glowing golden halo floating above the head, and two little feathered wings at the temples
      const halo = std(track, 0xffe27a, { emissive: 0xffc830, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.3 });
      const ring = add(track, g, new THREE.TorusGeometry(h.rx * 0.8, 0.008 * s, 10, 36), halo, 0, h.top + 0.06 * s, 0);
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = false;
      const feather = std(track, 0xfbf6ee, { roughness: 0.9 });
      for (const side of [-1, 1]) {
        const w = new THREE.Group();
        w.position.set(side * h.rx * 1.02, h.cy + 0.03 * s, -0.01 * s);
        w.rotation.y = side * 0.3;
        g.add(w);
        for (let k = 0; k < 3; k++) {
          const f = add(track, w, new THREE.SphereGeometry(0.02 * s, 8, 6), feather, side * (0.012 + k * 0.012) * s, k * 0.012 * s, -k * 0.006 * s);
          f.scale.set(1.6, 0.6, 0.3);
          f.rotation.z = side * (0.3 + k * 0.25);
        }
      }
      return true;
    }
    case 'arrowhead': {
      // 🏹 the classic gag: an arrow "through" the head (fletching on one side, tip on the other)
      const wood = std(track, 0x8a5a2a, { roughness: 0.7 });
      const steel = std(track, 0xb8c0c8, { metalness: 0.9, roughness: 0.3 });
      const red = std(track, 0xd01830, { roughness: 0.8 });
      band(track, g, h, h.cy + 0.035 * s, std(track, 0x2a2a2e, { roughness: 0.6 }), 1.03, 0.008);
      for (const side of [-1, 1]) {
        const shaft = add(track, g, new THREE.CylinderGeometry(0.005 * s, 0.005 * s, 0.07 * s, 6), wood, side * (h.rx + 0.03 * s), h.cy + 0.04 * s, 0);
        shaft.rotation.z = Math.PI / 2;
        if (side > 0) {
          const tip = add(track, g, new THREE.ConeGeometry(0.012 * s, 0.03 * s, 4), steel, h.rx + 0.075 * s, h.cy + 0.04 * s, 0);
          tip.rotation.z = -Math.PI / 2;
        } else {
          for (const k of [-1, 1]) {
            const fl = add(track, g, new THREE.BoxGeometry(0.03 * s, 0.002 * s, 0.014 * s), red, -h.rx - 0.055 * s, h.cy + 0.04 * s + k * 0.006 * s, 0);
            fl.rotation.x = k * 0.5;
          }
        }
      }
      return true;
    }
    case 'nesthat': {
      // 🪺 a straw nest on the head with three painted eggs
      const straw = std(track, 0xb08a4a, { roughness: 1 });
      const nest = add(track, g, new THREE.TorusGeometry(h.rx * 0.7, 0.022 * s, 8, 24), straw, 0, h.top - 0.005 * s, 0);
      nest.rotation.x = Math.PI / 2;
      nest.scale.y = h.rz / h.rx;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const twig = add(track, g, new THREE.CylinderGeometry(0.002 * s, 0.002 * s, 0.05 * s, 3), straw, Math.cos(a) * h.rx * 0.72, h.top + 0.004 * s, Math.sin(a) * h.rz * 0.72);
        twig.rotation.set(Math.random() - 0.5, 0, Math.PI / 2 + (Math.random() - 0.5));
      }
      const eggs = [0x9ad8ff, 0xf8a8c8, 0xfde68a];
      eggs.forEach((col, i) => {
        const a = (i / 3) * Math.PI * 2;
        const e = add(track, g, new THREE.SphereGeometry(0.018 * s, 12, 10), std(track, col, { roughness: 0.4 }), Math.cos(a) * 0.022 * s, h.top + 0.012 * s, Math.sin(a) * 0.022 * s);
        e.scale.y = 1.3;
        e.rotation.z = (i - 1) * 0.3;
      });
      return true;
    }
    case 'bunnybeanie': {
      // 🐰 a knitted beanie with two long floppy bunny ears and a pompom
      const knit = std(track, 0xf4e6f0, { roughness: 1 });
      const pink = std(track, 0xf0a0c0, { roughness: 1 });
      const cap = add(track, g, new THREE.SphereGeometry(h.rx * 1.08, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), knit, 0, h.top - 0.06 * s, 0);
      cap.scale.set(1, 0.95, h.rz / h.rx);
      band(track, g, h, h.top - 0.058 * s, pink, 1.08, 0.014);
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * h.rx * 0.5, h.top + 0.0 * s, 0);
        ear.rotation.z = -side * 0.5;
        ear.rotation.x = -0.4;
        g.add(ear);
        add(track, ear, new THREE.SphereGeometry(0.022 * s, 10, 8), knit, 0, 0.06 * s, 0).scale.set(1, 3.2, 0.5);
        add(track, ear, new THREE.SphereGeometry(0.013 * s, 8, 6), pink, 0, 0.06 * s, 0.008 * s).scale.set(1, 4, 0.3);
      }
      add(track, g, new THREE.SphereGeometry(0.02 * s, 10, 8), pink, 0, h.top + 0.025 * s, -h.rz * 0.4);
      return true;
    }
    case 'fishbowl': {
      // 🐟 a round fishbowl over the head, with water and a little orange fish
      const r = Math.max(h.rx, h.rz) * 1.45;
      add(track, g, new THREE.SphereGeometry(r, 24, 16), glass(track, 0xbfe8ff), 0, h.cy + 0.01 * s, 0);
      const water = track(new THREE.MeshPhysicalMaterial({ color: 0x3aa8e8, transparent: true, opacity: 0.18, roughness: 0.1, depthWrite: false }));
      add(track, g, new THREE.SphereGeometry(r * 0.97, 20, 12, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), water, 0, h.cy + 0.01 * s, 0);
      const orange = std(track, 0xff7a1a, { roughness: 0.4 });
      const fish = new THREE.Group();
      fish.position.set(r * 0.62, h.cy - 0.02 * s, r * 0.3);
      g.add(fish);
      add(track, fish, new THREE.SphereGeometry(0.016 * s, 10, 8), orange).scale.set(1.5, 1, 0.7);
      const tail = add(track, fish, new THREE.ConeGeometry(0.012 * s, 0.02 * s, 4), orange, -0.03 * s, 0, 0);
      tail.rotation.z = Math.PI / 2;
      const rim = add(track, g, new THREE.TorusGeometry(r * 0.55, 0.006 * s, 6, 28), glass(track, 0xffffff), 0, h.cy + r * 0.84, 0);
      rim.rotation.x = Math.PI / 2;
      return true;
    }
  }
  return false;
};
