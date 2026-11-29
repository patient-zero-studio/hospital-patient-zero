import * as THREE from 'three';
import type { Head } from './ShopHats';

/**
 * 🎭🎸🏖️ The new events (Carnaval, Fête de la musique, Vacances d'été): their hats.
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

export const EVENT_HATS = ['venetianmask', 'plumehat', 'djheadset', 'starshades', 'strawhat', 'snorkelmask', 'leprechaunhat', 'shamrockboppers', 'gradcap', 'nerdglasses'];

const band = (track: Track, g: THREE.Group, h: Head, y: number, mat: THREE.Material, grow = 1.02, tube = 0.011) => {
  const b = add(track, g, new THREE.TorusGeometry(h.rx * grow, tube * h.s, 8, 32), mat, 0, y, 0);
  b.rotation.x = Math.PI / 2;
  b.scale.y = h.rz / h.rx;
  return b;
};

export const buildEventHat = (id: string, h: Head, track: Track, g: THREE.Group): boolean => {
  const { s } = h;
  const eyeY = h.cy + 0.012 * s;
  switch (id) {
    case 'venetianmask': {
      // 🎭 a golden eye mask with diamond patterns and a feather on the side
      const gold = std(track, 0xe8c040, { metalness: 0.85, roughness: 0.25, emissive: 0x3a2800, emissiveIntensity: 0.4 });
      const red = std(track, 0xb01030, { metalness: 0.3, roughness: 0.4 });
      const mask = add(track, g, new THREE.SphereGeometry(h.rx * 1.06, 22, 10, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.34, Math.PI * 0.24), gold, 0, h.cy, 0);
      mask.scale.z = h.rz / h.rx;
      mask.rotation.y = 0;
      for (const side of [-1, 1]) {
        const d = add(track, g, new THREE.OctahedronGeometry(0.008 * s), red, side * h.rx * 0.62, eyeY + 0.028 * s, h.rz * 0.84);
        d.scale.set(1, 1.4, 0.4);
      }
      const plume = std(track, 0xe879f9, { roughness: 0.9 });
      for (let k = 0; k < 3; k++) {
        const f = add(track, g, new THREE.SphereGeometry(0.014 * s, 8, 6), plume, h.rx * 0.95, eyeY + (0.04 + k * 0.03) * s, h.rz * 0.5 - k * 0.01 * s);
        f.scale.set(0.5, 2.6, 0.4);
        f.rotation.z = -0.3 - k * 0.12;
      }
      return true;
    }
    case 'plumehat': {
      // 🪶 a carnival headdress: a jewelled band and a fan of tall coloured feathers
      const gold = std(track, 0xe8c040, { metalness: 0.85, roughness: 0.3 });
      band(track, g, h, h.top - 0.03 * s, gold, 1.0, 0.014);
      const jewel = std(track, 0x22d3ee, { metalness: 0.4, roughness: 0.1, emissive: 0x0a4a5a, emissiveIntensity: 0.6 });
      add(track, g, new THREE.OctahedronGeometry(0.016 * s), jewel, 0, h.top - 0.02 * s, h.rz * 1.0);
      const cols = [0xe879f9, 0xfacc15, 0x22d3ee, 0x4ade80, 0xf87171, 0xe879f9, 0xfacc15];
      cols.forEach((c, i) => {
        const a = -0.9 + (i / (cols.length - 1)) * 1.8;
        const f = new THREE.Group();
        f.position.set(0, h.top - 0.02 * s, h.rz * 0.5);
        f.rotation.z = a;
        g.add(f);
        const p = add(track, f, new THREE.SphereGeometry(0.02 * s, 8, 6), std(track, c, { roughness: 0.9 }), 0, 0.09 * s, 0);
        p.scale.set(0.8, 4.2, 0.25);
      });
      return true;
    }
    case 'djheadset': {
      // 🎧 big DJ headphones with glowing cups and a microphone
      const black = std(track, 0x16161a, { roughness: 0.4 });
      const glowC = std(track, 0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 1.4 });
      const arc = add(track, g, new THREE.TorusGeometry(h.rx * 1.12, 0.012 * s, 8, 24, Math.PI), black, 0, h.cy + 0.01 * s, 0);
      arc.scale.y = (h.top - h.cy + 0.03 * s) / (h.rx * 1.12);
      for (const side of [-1, 1]) {
        const cup = add(track, g, new THREE.CylinderGeometry(0.042 * s, 0.042 * s, 0.03 * s, 18), black, side * h.rx * 1.1, h.cy, 0);
        cup.rotation.z = Math.PI / 2;
        const ring = add(track, g, new THREE.TorusGeometry(0.034 * s, 0.006 * s, 6, 18), glowC, side * (h.rx * 1.1 + 0.016 * s), h.cy, 0);
        ring.rotation.y = Math.PI / 2;
        ring.castShadow = false;
      }
      const mic = add(track, g, new THREE.CylinderGeometry(0.003 * s, 0.003 * s, 0.09 * s, 5), black, h.rx * 0.85, h.cy - 0.04 * s, h.rz * 0.55);
      mic.rotation.set(0.9, 0, 0.6);
      add(track, g, new THREE.SphereGeometry(0.01 * s, 8, 6), black, h.rx * 0.55, h.cy - 0.065 * s, h.rz * 0.95);
      return true;
    }
    case 'starshades': {
      // 🤘 rock-star sunglasses: two shiny pink stars
      const frame = std(track, 0xff3ab8, { metalness: 0.6, roughness: 0.25, emissive: 0x5a0a3a, emissiveIntensity: 0.5 });
      const lens = std(track, 0x14141c, { metalness: 0.4, roughness: 0.05 });
      const star = (r: number, depth: number) => {
        const sh = new THREE.Shape();
        for (let i = 0; i < 10; i++) {
          const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
          const rr = i % 2 ? r * 0.5 : r;
          if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        sh.closePath();
        const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
        geo.center();
        return geo;
      };
      for (const side of [-1, 1]) {
        add(track, g, star(0.034 * s, 0.006 * s), frame, side * h.rx * 0.48, eyeY, h.rz * 0.98);
        add(track, g, star(0.025 * s, 0.004 * s), lens, side * h.rx * 0.48, eyeY, h.rz * 0.98 + 0.004 * s);
        const arm = add(track, g, new THREE.BoxGeometry(0.004 * s, 0.006 * s, h.rz * 1.0), frame, side * h.rx * 0.98, eyeY + 0.01 * s, h.rz * 0.45);
        arm.castShadow = false;
      }
      add(track, g, new THREE.BoxGeometry(0.02 * s, 0.005 * s, 0.005 * s), frame, 0, eyeY + 0.008 * s, h.rz * 1.0);
      return true;
    }
    case 'strawhat': {
      // 👒 a wide straw sun hat with a ribbon and a flower
      const straw = std(track, 0xe0c080, { roughness: 1 });
      const ribbon = std(track, 0xf43f5e, { roughness: 0.7 });
      const brim = add(track, g, new THREE.CylinderGeometry(h.rx * 2.3, h.rx * 2.4, 0.01 * s, 32), straw, 0, h.top - 0.035 * s, 0);
      brim.scale.z = h.rz / h.rx;
      const crown = add(track, g, new THREE.CylinderGeometry(h.rx * 0.95, h.rx * 1.02, 0.07 * s, 26), straw, 0, h.top + 0.0 * s, 0);
      crown.scale.z = h.rz / h.rx;
      const rib = add(track, g, new THREE.CylinderGeometry(h.rx * 1.03, h.rx * 1.04, 0.02 * s, 26), ribbon, 0, h.top - 0.02 * s, 0);
      rib.scale.z = h.rz / h.rx;
      const petal = std(track, 0xfde68a, { roughness: 0.8 });
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        add(track, g, new THREE.SphereGeometry(0.011 * s, 8, 6), petal, h.rx * 0.95 + Math.cos(a) * 0.012 * s, h.top - 0.01 * s + Math.sin(a) * 0.012 * s, h.rz * 0.45).scale.z = 0.4;
      }
      add(track, g, new THREE.SphereGeometry(0.008 * s, 8, 6), ribbon, h.rx * 0.95, h.top - 0.01 * s, h.rz * 0.46);
      return true;
    }
    case 'snorkelmask': {
      // 🤿 a diving mask over the eyes and a yellow snorkel
      const rubber = std(track, 0x1a8ad8, { roughness: 0.6 });
      const glassM = track(new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false }));
      const yellow = std(track, 0xfacc15, { roughness: 0.4 });
      band(track, g, h, eyeY + 0.01 * s, rubber, 1.05, 0.01);
      const frame = add(track, g, new THREE.BoxGeometry(h.rx * 1.5, 0.05 * s, 0.025 * s), rubber, 0, eyeY + 0.01 * s, h.rz * 1.0);
      frame.castShadow = false;
      add(track, g, new THREE.BoxGeometry(h.rx * 1.3, 0.038 * s, 0.006 * s), glassM, 0, eyeY + 0.01 * s, h.rz * 1.0 + 0.014 * s);
      const tube = add(track, g, new THREE.CylinderGeometry(0.008 * s, 0.008 * s, 0.17 * s, 8), yellow, h.rx * 1.08, h.top - 0.02 * s, 0.01 * s);
      tube.rotation.z = -0.12;
      const bend = add(track, g, new THREE.TorusGeometry(0.018 * s, 0.008 * s, 6, 10, Math.PI / 2), yellow, h.rx * 0.98, h.cy - 0.06 * s, h.rz * 0.6);
      bend.rotation.y = Math.PI / 2;
      return true;
    }
    case 'leprechaunhat': {
      // 🍀 a green leprechaun top hat with a black band, a gold buckle and a clover
      const green = std(track, 0x1f8a3a, { roughness: 0.7 });
      const black = std(track, 0x141414, { roughness: 0.6 });
      const gold = std(track, 0xffd23a, { metalness: 0.9, roughness: 0.25 });
      const brim = add(track, g, new THREE.CylinderGeometry(h.rx * 1.6, h.rx * 1.6, 0.01 * s, 28), green, 0, h.top - 0.03 * s, 0);
      brim.scale.z = h.rz / h.rx;
      const crown = add(track, g, new THREE.CylinderGeometry(h.rx * 0.82, h.rx * 0.95, 0.13 * s, 24), green, 0, h.top + 0.04 * s, 0);
      crown.scale.z = h.rz / h.rx;
      const rib = add(track, g, new THREE.CylinderGeometry(h.rx * 0.92, h.rx * 0.94, 0.03 * s, 24), black, 0, h.top - 0.005 * s, 0);
      rib.scale.z = h.rz / h.rx;
      const buckle = add(track, g, new THREE.TorusGeometry(0.018 * s, 0.005 * s, 4, 4), gold, 0, h.top - 0.005 * s, h.rz * 0.92);
      buckle.rotation.z = Math.PI / 4;
      const clover = std(track, 0x4ade80, { roughness: 0.6 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
        add(track, g, new THREE.SphereGeometry(0.011 * s, 8, 6), clover, h.rx * 0.55 + Math.cos(a) * 0.012 * s, h.top + 0.025 * s + Math.sin(a) * 0.012 * s, h.rz * 0.72).scale.z = 0.4;
      }
      return true;
    }
    case 'shamrockboppers': {
      // ☘️ a headband with two shamrocks bobbing on springs
      const green = std(track, 0x22c55e, { roughness: 0.5, emissive: 0x0a3a1a, emissiveIntensity: 0.4 });
      const band0 = std(track, 0x15803d, { roughness: 0.6 });
      const arc = add(track, g, new THREE.TorusGeometry(h.rx * 1.04, 0.007 * s, 6, 24, Math.PI), band0, 0, h.cy + 0.02 * s, 0);
      arc.scale.y = (h.top - h.cy) / (h.rx * 1.04);
      for (const side of [-1, 1]) {
        const x = side * h.rx * 0.5;
        add(track, g, new THREE.CylinderGeometry(0.003 * s, 0.003 * s, 0.07 * s, 4), band0, x, h.top + 0.03 * s, 0);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
          add(track, g, new THREE.SphereGeometry(0.017 * s, 10, 8), green, x + Math.cos(a) * 0.018 * s, h.top + 0.075 * s + Math.sin(a) * 0.018 * s, 0).scale.z = 0.35;
        }
      }
      return true;
    }
    case 'gradcap': {
      // 🎓 a graduation cap: a flat square board and a gold tassel
      const black = std(track, 0x141418, { roughness: 0.7 });
      const gold = std(track, 0xffd23a, { roughness: 0.5 });
      const cap = add(track, g, new THREE.CylinderGeometry(h.rx * 0.98, h.rx * 1.02, 0.05 * s, 22), black, 0, h.top - 0.01 * s, 0);
      cap.scale.z = h.rz / h.rx;
      const board = add(track, g, new THREE.BoxGeometry(h.rx * 2.6, 0.01 * s, h.rx * 2.6), black, 0, h.top + 0.02 * s, 0);
      board.rotation.y = Math.PI / 4;
      add(track, g, new THREE.SphereGeometry(0.008 * s, 6, 4), gold, 0, h.top + 0.027 * s, 0);
      const cord = add(track, g, new THREE.CylinderGeometry(0.003 * s, 0.003 * s, h.rx * 1.6, 4), gold, h.rx * 0.8, h.top + 0.026 * s, 0);
      cord.rotation.z = Math.PI / 2;
      const tassel = add(track, g, new THREE.CylinderGeometry(0.006 * s, 0.012 * s, 0.05 * s, 6), gold, h.rx * 1.6, h.top - 0.005 * s, 0);
      tassel.castShadow = false;
      return true;
    }
    case 'nerdglasses': {
      // 🤓 big round glasses with thick frames
      const frame = std(track, 0x2a1a10, { roughness: 0.4 });
      const lens = track(new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }));
      for (const side of [-1, 1]) {
        add(track, g, new THREE.TorusGeometry(0.032 * s, 0.006 * s, 8, 20), frame, side * h.rx * 0.45, eyeY, h.rz * 0.98);
        add(track, g, new THREE.CircleGeometry(0.03 * s, 20), lens, side * h.rx * 0.45, eyeY, h.rz * 0.98 + 0.002 * s);
        add(track, g, new THREE.BoxGeometry(0.004 * s, 0.005 * s, h.rz * 1.0), frame, side * h.rx * 0.95, eyeY + 0.008 * s, h.rz * 0.48).castShadow = false;
      }
      add(track, g, new THREE.TorusGeometry(0.012 * s, 0.004 * s, 6, 10, Math.PI), frame, 0, eyeY + 0.004 * s, h.rz * 1.0);
      return true;
    }
  }
  return false;
};
