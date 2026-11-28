import * as THREE from 'three';
import type { CollisionBox, MapData } from './MapBuilder';
import { segmentHitsBox } from './MonsterAI';
import { sound } from '../audio/SoundSystem';

/**
 * 🧠 Hallucinations: the more stressed you are, the more the game lies to you.
 * Footsteps behind you that aren't there, a shadow at the end of the corridor
 * that vanishes when you look at it, a door slamming, a growl, the lamp
 * flickering, a whisper… Never while a real creature is close.
 */
type Kind = 'steps' | 'shadow' | 'door' | 'growl' | 'flicker' | 'whisper';

export interface HalluInput {
  stress: number;
  /** distance to the nearest real creature (Infinity if none) */
  nearest: number;
  hidden: boolean;
  cam: THREE.Camera;
  /** the player's lamp (to make it flicker) */
  lamp: THREE.Light | null;
}

export class Hallucinations {
  private cd = 25;
  private shadow: THREE.Group | null = null;
  private shadowT = 0;
  private lookT = 0;
  private steps: { at: number; dist: number; pan: number }[] = [];
  private flicker = 0;
  private t = 0;
  private disposables: { dispose: () => void }[] = [];
  private eyes!: THREE.MeshBasicMaterial;
  private body!: THREE.MeshStandardMaterial;
  private face!: THREE.MeshStandardMaterial;
  /** said once, the first time a shadow vanishes */
  private told = false;

  constructor(
    private scene: THREE.Scene,
    private map: MapData,
    private toast: (msg: string) => void,
    private whisper: () => void
  ) {
    this.buildShadow();
  }

  private buildShadow() {
    const g = new THREE.Group();
    // lit by your lamp: a dark figure, not a black hole
    this.body = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 1, transparent: true, opacity: 0, depthWrite: false });
    this.eyes = new THREE.MeshBasicMaterial({ color: 0xff2a10, transparent: true, opacity: 0 });
    const parts: [THREE.BufferGeometry, number, number, number][] = [
      [new THREE.CapsuleGeometry(0.22, 1.0, 4, 10), 0, 1.0, 0],
      [new THREE.SphereGeometry(0.17, 12, 10), 0, 1.82, 0],
      [new THREE.CapsuleGeometry(0.06, 0.75, 3, 6), -0.3, 1.15, 0],
      [new THREE.CapsuleGeometry(0.06, 0.75, 3, 6), 0.3, 1.15, 0],
    ];
    for (const [geo, x, y, z] of parts) {
      this.disposables.push(geo);
      const m = new THREE.Mesh(geo, this.body);
      m.position.set(x, y, z);
      g.add(m);
    }
    // a pale face, just enough to catch the light of your lamp
    this.face = new THREE.MeshStandardMaterial({ color: 0xb8b0a8, roughness: 0.8, emissive: 0x2a2622, emissiveIntensity: 0.6, transparent: true, opacity: 0, depthWrite: false });
    const faceGeo = new THREE.SphereGeometry(0.15, 12, 10, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.2, Math.PI * 0.55);
    this.disposables.push(faceGeo, this.face);
    const face = new THREE.Mesh(faceGeo, this.face);
    face.position.set(0, 1.82, 0.03);
    g.add(face);
    // the arms hang too long, slightly out
    g.children[2].rotation.z = -0.12;
    g.children[3].rotation.z = 0.12;
    for (const s of [-1, 1]) {
      const geo = new THREE.SphereGeometry(0.032, 8, 6);
      this.disposables.push(geo);
      const e = new THREE.Mesh(geo, this.eyes);
      e.position.set(s * 0.055, 1.85, 0.18);
      g.add(e);
    }
    this.disposables.push(this.body, this.eyes);
    g.visible = false;
    this.scene.add(g);
    this.shadow = g;
  }

  /** a free line of sight between two points (walls only, no doors) */
  private clear(ax: number, az: number, bx: number, bz: number, y: number) {
    return !this.map.collisionBoxes.some((b: CollisionBox) => !b.disabled && b.max.y > y + 0.4 && b.min.y < y + 1.8 && segmentHitsBox(ax, az, bx, bz, b, 0.15));
  }

  private start(kind: Kind, input: HalluInput) {
    const cam = input.cam;
    const pos = cam.getWorldPosition(new THREE.Vector3());
    const fwd = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const feet = pos.y - 1.7;
    if (kind === 'shadow') {
      // at the end of the corridor, in front of you, where you could see it
      // a little to the side, as if it was about to step out of a doorway
      const side = Math.random() < 0.5 ? -1 : 1;
      for (const d of [12, 10, 8.5]) {
        const x = pos.x + fwd.x * d - fwd.z * side * 1.3;
        const z = pos.z + fwd.z * d + fwd.x * side * 1.3;
        if (!this.clear(pos.x, pos.z, x, z, feet)) continue;
        const sh = this.shadow!;
        sh.position.set(x, feet, z);
        sh.rotation.y = Math.atan2(pos.x - x, pos.z - z);
        sh.visible = true;
        this.shadowT = 3.6;
        this.lookT = 0;
        sound.playBreath(0.2);
        return true;
      }
      return false;
    }
    if (kind === 'steps') {
      const pan = Math.random() < 0.5 ? -0.7 : 0.7;
      const n = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.steps.push({ at: this.t + i * 0.55, dist: 7 - i * 0.9, pan });
      return true;
    }
    if (kind === 'door') {
      sound.playDoorSlam();
      return true;
    }
    if (kind === 'growl') {
      sound.playMonsterGrowl(6 + Math.random() * 4, Math.random() * 2 - 1);
      return true;
    }
    if (kind === 'flicker') {
      if (!input.lamp) return false;
      this.flicker = 0.9;
      return true;
    }
    if (kind === 'whisper') {
      this.whisper();
      return true;
    }
    return false;
  }

  public update(delta: number, input: HalluInput) {
    this.t += delta;
    // queued fake footsteps
    while (this.steps.length && this.steps[0].at <= this.t) {
      const s = this.steps.shift()!;
      sound.playMonsterFootstep(Math.max(1.5, s.dist), s.pan, true);
    }
    // lamp flicker
    if (this.flicker > 0 && input.lamp) {
      this.flicker -= delta;
      input.lamp.visible = this.flicker <= 0 || Math.sin(this.flicker * 40) > -0.2;
    }
    this.updateShadow(delta, input);
    // a real creature is near, or you're hidden: no tricks right now
    if (input.nearest < 10 || input.hidden) {
      this.cd = Math.max(this.cd, 8);
      return;
    }
    if (input.stress < 0.3) return;
    this.cd -= delta;
    if (this.cd > 0) return;
    const pool: Kind[] = ['steps', 'steps', 'shadow', 'shadow', 'door', 'growl', 'flicker', 'whisper'];
    if (input.stress > 0.6) pool.push('shadow', 'steps');
    for (let tries = 0; tries < 4; tries++) {
      if (this.start(pool[Math.floor(Math.random() * pool.length)], input)) break;
    }
    // the more stressed, the more often: ~45 s when calm-ish, ~12 s in a panic
    this.cd = THREE.MathUtils.lerp(45, 12, Math.min(1, (input.stress - 0.3) / 0.6)) * (0.7 + Math.random() * 0.6);
  }

  private updateShadow(delta: number, input: HalluInput) {
    const sh = this.shadow;
    if (!sh || !sh.visible) return;
    this.shadowT -= delta;
    const cam = input.cam;
    const pos = cam.getWorldPosition(new THREE.Vector3());
    const to = sh.position.clone().setY(pos.y).sub(pos);
    const dist = to.length();
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    const look = to.normalize().dot(fwd);
    // looking right at it: it holds still a heartbeat… then it's gone
    if (look > 0.997) this.lookT += delta;
    const fade = Math.min(1, (3.6 - this.shadowT) * 2);
    this.body.opacity = 0.92 * fade;
    this.face.opacity = 0.85 * fade;
    this.eyes.opacity = fade * (0.6 + Math.sin(this.t * 13) * 0.4);
    if (this.lookT > 0.6 || this.shadowT <= 0 || dist < 7) {
      sh.visible = false;
      if (this.lookT > 0.6 || dist < 7) {
        sound.playStatic(0.25, 0.08);
        if (!this.told) {
          this.told = true;
          this.toast('…Il n\'y avait personne. Ton esprit te joue des tours.');
        }
      }
    }
  }

  public dispose() {
    this.shadow?.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}
