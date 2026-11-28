import * as THREE from 'three';

/**
 * 🛍️ « Mise à jour de la Boutique »: new hats and masks, built for any head
 * (they fit both the human and the creature, like the event hats).
 */
type Track = <T extends { dispose: () => void }>(o: T) => T;
/** centre height, top of the skull, half width, half depth, overall scale */
export interface Head {
  cy: number;
  top: number;
  rx: number;
  rz: number;
  s: number;
}

const add = (track: Track, parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(track(geo), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
};
const std = (track: Track, color: number, opts: THREE.MeshStandardMaterialParameters = {}) => track(new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...opts }));

export const SHOP_HATS = ['tophat', 'catears', 'vikinghelm', 'chefhat', 'ninjamask', 'astrohelm', 'flowercrown', 'rosecrown', 'propeller', 'jesterhat', 'batwings', 'eggshell'];

/** an oval band hugging the head at height y */
const band = (track: Track, g: THREE.Group, h: Head, y: number, mat: THREE.Material, grow = 1.02, tube = 0.011) => {
  const b = add(track, g, new THREE.TorusGeometry(h.rx * grow, tube * h.s, 8, 32), mat, 0, y, 0);
  b.rotation.x = Math.PI / 2;
  b.scale.y = h.rz / h.rx;
  return b;
};

const flowers = (track: Track, g: THREE.Group, h: Head, colors: number[], n: number) => {
  const { s } = h;
  const y = h.top - 0.03 * s;
  band(track, g, h, y, std(track, 0x2f6b2a, { roughness: 0.9 }), 0.98, 0.009);
  const heart = std(track, 0xffd23a, { roughness: 0.7 });
  const petalG = new THREE.SphereGeometry(0.014 * s, 8, 6);
  track(petalG);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const f = new THREE.Group();
    f.position.set(Math.cos(a) * h.rx * 0.98, y + 0.006 * s, Math.sin(a) * h.rz * 0.98);
    f.lookAt(new THREE.Vector3(Math.cos(a) * 2, y + 0.6, Math.sin(a) * 2));
    g.add(f);
    const petal = std(track, colors[i % colors.length], { roughness: 0.8 });
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * Math.PI * 2;
      const p = new THREE.Mesh(petalG, petal);
      p.position.set(Math.cos(b) * 0.014 * s, Math.sin(b) * 0.014 * s, 0);
      p.scale.z = 0.4;
      f.add(p);
    }
    add(track, f, new THREE.SphereGeometry(0.009 * s, 8, 6), heart, 0, 0, 0.004 * s);
  }
};

export const buildShopHat = (id: string, h: Head, track: Track, g: THREE.Group): boolean => {
  const { s } = h;
  switch (id) {
    case 'tophat': {
      // 🎩 a tall black top hat with a red band
      const felt = std(track, 0x111114, { roughness: 0.5 });
      const brim = add(track, g, new THREE.CylinderGeometry(h.rx * 1.75, h.rx * 1.75, 0.008 * s, 32), felt, 0, h.top - 0.03 * s, 0);
      brim.scale.z = h.rz / h.rx;
      const crown = add(track, g, new THREE.CylinderGeometry(h.rx * 0.98, h.rx * 0.92, 0.15 * s, 28), felt, 0, h.top + 0.045 * s, 0);
      crown.scale.z = h.rz / h.rx;
      const rib = add(track, g, new THREE.CylinderGeometry(h.rx * 0.94, h.rx * 0.93, 0.026 * s, 28), std(track, 0x9a0c18, { roughness: 0.5 }), 0, h.top - 0.01 * s, 0);
      rib.scale.z = h.rz / h.rx;
      return true;
    }
    case 'catears': {
      // 🐱 a headband with two pointy cat ears
      const fur = std(track, 0x1a1a1e, { roughness: 0.95 });
      const pink = std(track, 0xf08aa8, { roughness: 0.9 });
      for (const side of [-1, 1]) {
        const e = new THREE.Group();
        e.position.set(side * h.rx * 0.6, h.top - 0.02 * s, 0);
        e.rotation.z = -side * 0.35;
        g.add(e);
        const outer = add(track, e, new THREE.ConeGeometry(0.035 * s, 0.075 * s, 4), fur, 0, 0.035 * s, 0);
        outer.rotation.y = Math.PI / 4;
        outer.scale.z = 0.45;
        const inner = add(track, e, new THREE.ConeGeometry(0.021 * s, 0.05 * s, 4), pink, 0, 0.03 * s, 0.009 * s);
        inner.rotation.y = Math.PI / 4;
        inner.scale.z = 0.25;
      }
      return true;
    }
    case 'vikinghelm': {
      // ⚔️ an iron dome with two big horns
      const iron = std(track, 0x7a7f88, { metalness: 0.85, roughness: 0.35 });
      const gold = std(track, 0xc8962a, { metalness: 0.9, roughness: 0.3 });
      const ivory = std(track, 0xece2c8, { roughness: 0.5 });
      const r = h.rx * 1.12;
      const dome = add(track, g, new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), iron, 0, h.top - 0.075 * s, 0);
      dome.scale.set(1, 0.95, h.rz / h.rx);
      band(track, g, h, h.top - 0.072 * s, gold, 1.12, 0.012);
      const crest = add(track, g, new THREE.BoxGeometry(0.012 * s, 0.03 * s, h.rz * 2.1), gold, 0, h.top + 0.02 * s, 0);
      crest.scale.y = 0.6;
      add(track, g, new THREE.BoxGeometry(0.016 * s, 0.07 * s, 0.01 * s), iron, 0, h.cy + 0.0 * s, h.rz * 1.05);
      for (const side of [-1, 1]) {
        const horn = add(track, g, new THREE.TorusGeometry(0.06 * s, 0.014 * s, 8, 14, Math.PI * 0.6), ivory, side * (h.rx * 1.05 + 0.045 * s), h.top - 0.03 * s, 0);
        horn.rotation.z = side > 0 ? -0.1 : Math.PI + 0.1;
        horn.scale.set(1, 1.2, 1);
        add(track, g, new THREE.ConeGeometry(0.014 * s, 0.03 * s, 8), ivory, side * (h.rx * 1.05 + 0.075 * s), h.top + 0.055 * s, 0).rotation.z = -side * 0.4;
      }
      return true;
    }
    case 'chefhat': {
      // 👨‍🍳 a puffy white chef's toque
      const cloth = std(track, 0xf8f8f4, { roughness: 0.95 });
      const base = add(track, g, new THREE.CylinderGeometry(h.rx * 1.0, h.rx * 1.02, 0.06 * s, 26), cloth, 0, h.top - 0.015 * s, 0);
      base.scale.z = h.rz / h.rx;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const puff = add(track, g, new THREE.SphereGeometry(h.rx * 0.55, 14, 10), cloth, Math.cos(a) * h.rx * 0.5, h.top + 0.07 * s, Math.sin(a) * h.rz * 0.5);
        puff.scale.y = 0.85;
      }
      add(track, g, new THREE.SphereGeometry(h.rx * 0.6, 14, 10), cloth, 0, h.top + 0.1 * s, 0);
      return true;
    }
    case 'ninjamask': {
      // 🥷 a dark hood mask over the mouth and a red headband with two tails
      const black = std(track, 0x141418, { roughness: 0.9 });
      const red = std(track, 0xb8121e, { roughness: 0.8 });
      band(track, g, h, h.cy + 0.04 * s, red, 1.04, 0.012);
      for (const side of [-1, 1]) {
        const tail = add(track, g, new THREE.BoxGeometry(0.018 * s, 0.07 * s, 0.004 * s), red, side * 0.018 * s, h.cy + 0.0 * s, -h.rz * 1.08);
        tail.rotation.z = side * 0.35;
        tail.rotation.x = 0.4;
      }
      const cloth = add(track, g, new THREE.CylinderGeometry(h.rx * 1.06, h.rx * 1.04, 0.07 * s, 26, 1, true, -Math.PI * 0.62, Math.PI * 1.24), black, 0, h.cy - 0.045 * s, 0);
      cloth.scale.z = h.rz / h.rx;
      (cloth.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      return true;
    }
    case 'astrohelm': {
      // 🚀 a glass bubble helmet with a white collar and an antenna
      const R = Math.max(h.rx, h.rz) * 1.5;
      const glass = track(new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, depthWrite: false }));
      add(track, g, new THREE.SphereGeometry(R, 28, 18), glass, 0, h.cy + 0.01 * s, 0).castShadow = false;
      const white = std(track, 0xeeeef2, { roughness: 0.5 });
      const collar = add(track, g, new THREE.TorusGeometry(R * 0.72, 0.02 * s, 10, 28), white, 0, h.cy - R * 0.75, 0);
      collar.rotation.x = Math.PI / 2;
      add(track, g, new THREE.CylinderGeometry(0.004 * s, 0.004 * s, 0.07 * s, 6), white, R * 0.45, h.cy + R * 0.95, 0);
      add(track, g, new THREE.SphereGeometry(0.012 * s, 8, 6), track(new THREE.MeshBasicMaterial({ color: 0xff3a3a })), R * 0.45, h.cy + R * 0.95 + 0.04 * s, 0);
      return true;
    }
    case 'flowercrown':
      flowers(track, g, h, [0xffb6d5, 0xffffff, 0xc8a8ff, 0xfff08a], 9);
      return true;
    case 'rosecrown':
      flowers(track, g, h, [0xb0102a, 0xe0204a], 9);
      return true;
    case 'propeller': {
      // 🌀 a striped beanie with a propeller on top
      const cols = [0xe8342a, 0xf5c400, 0x2a7ae8, 0x2aa84a];
      for (let i = 0; i < 4; i++) {
        const q = add(track, g, new THREE.SphereGeometry(h.rx * 1.04, 10, 10, (i / 4) * Math.PI * 2, Math.PI / 2, 0, Math.PI / 2), std(track, cols[i], { roughness: 0.8 }), 0, h.top - 0.07 * s, 0);
        q.scale.set(1, 0.85, h.rz / h.rx);
      }
      const visor = add(track, g, new THREE.CylinderGeometry(h.rx * 0.8, h.rx * 0.8, 0.006 * s, 20, 1, false, -Math.PI / 2, Math.PI), std(track, 0x2a7ae8), 0, h.top - 0.07 * s, h.rz * 0.55);
      visor.scale.z = 0.9;
      const metal = std(track, 0xc0c0c8, { metalness: 0.8, roughness: 0.3 });
      add(track, g, new THREE.CylinderGeometry(0.005 * s, 0.005 * s, 0.03 * s, 6), metal, 0, h.top + 0.025 * s, 0);
      for (const side of [-1, 1]) {
        const blade = add(track, g, new THREE.BoxGeometry(0.07 * s, 0.004 * s, 0.018 * s), std(track, side > 0 ? 0xe8342a : 0xf5c400), side * 0.035 * s, h.top + 0.04 * s, 0);
        blade.rotation.x = side * 0.25;
      }
      return true;
    }
    case 'jesterhat': {
      // 🃏 a jester's cap: three floppy points with golden bells
      const cols = [0x7a1a8a, 0xf5c400, 0x7a1a8a];
      const gold = std(track, 0xf0c030, { metalness: 0.95, roughness: 0.2, emissive: 0x4a3000, emissiveIntensity: 0.4 });
      const base = add(track, g, new THREE.SphereGeometry(h.rx * 1.05, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(track, 0x7a1a8a, { roughness: 0.9 }), 0, h.top - 0.07 * s, 0);
      base.scale.set(1, 0.8, h.rz / h.rx);
      [-1, 0, 1].forEach((k, i) => {
        const p = new THREE.Group();
        p.position.set(k * h.rx * 0.6, h.top - 0.01 * s, k === 0 ? -0.01 * s : 0);
        p.rotation.z = -k * 1.0;
        p.rotation.x = k === 0 ? -0.6 : 0;
        g.add(p);
        const cloth = std(track, cols[i], { roughness: 0.9 });
        add(track, p, new THREE.ConeGeometry(h.rx * 0.38, 0.1 * s, 12), cloth, 0, 0.05 * s, 0);
        const tip = new THREE.Group();
        tip.position.y = 0.1 * s;
        tip.rotation.z = -k * 0.9 || 0.0;
        tip.rotation.x = k === 0 ? -0.9 : 0;
        p.add(tip);
        add(track, tip, new THREE.ConeGeometry(h.rx * 0.2, 0.06 * s, 10), cloth, 0, 0.03 * s, 0);
        add(track, tip, new THREE.SphereGeometry(0.014 * s, 10, 8), gold, 0, 0.065 * s, 0);
      });
      return true;
    }
    case 'batwings': {
      // 🦇 a headband with two leathery bat wings
      const leather = std(track, 0x1a1016, { roughness: 0.7, side: THREE.DoubleSide });
      band(track, g, h, h.top - 0.035 * s, leather, 1.0, 0.009);
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.lineTo(0.09, 0.05);
      sh.lineTo(0.08, 0.01);
      sh.lineTo(0.06, 0.02);
      sh.lineTo(0.05, -0.01);
      sh.lineTo(0.03, 0.005);
      sh.lineTo(0.02, -0.02);
      sh.lineTo(0, 0);
      const geo = new THREE.ShapeGeometry(sh);
      for (const side of [-1, 1]) {
        const w = add(track, g, geo.clone(), leather, side * h.rx * 0.8, h.top - 0.02 * s, 0);
        w.scale.set(side * s, s, s);
        w.rotation.y = side * 0.4;
      }
      geo.dispose();
      add(track, g, new THREE.SphereGeometry(0.012 * s, 8, 6), track(new THREE.MeshBasicMaterial({ color: 0xff2a3a })), 0, h.top - 0.02 * s, h.rz * 0.9);
      return true;
    }
    case 'eggshell': {
      // 🐣 the top half of a cracked egg, worn as a hat
      const shell = std(track, 0xf6efe0, { roughness: 0.55, side: THREE.DoubleSide });
      const geo = new THREE.SphereGeometry(h.rx * 1.15, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.42);
      // zigzag broken edge
      const p = geo.attributes.position;
      const yMin = Math.cos(Math.PI * 0.42) * h.rx * 1.15;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) <= yMin + 1e-4) {
          const a = Math.atan2(p.getZ(i), p.getX(i));
          p.setY(i, p.getY(i) - (Math.round(a * 4) % 2 ? 0.018 : 0) * s);
        }
      }
      geo.computeVertexNormals();
      const m = add(track, g, geo, shell, 0, h.top - 0.06 * s, 0);
      m.scale.set(1, 1.25, h.rz / h.rx);
      // little speckles
      const dot = std(track, 0xd8c8a8);
      for (let i = 0; i < 6; i++) {
        const a = i * 2.1;
        add(track, g, new THREE.SphereGeometry(0.006 * s, 6, 4), dot, Math.cos(a) * h.rx * 0.8, h.top + 0.03 * s + (i % 3) * 0.012 * s, Math.sin(a) * h.rz * 0.8);
      }
      return true;
    }
  }
  return false;
};
