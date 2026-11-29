import * as THREE from 'three';
import { PAINT_BY_ID, type PaintId } from '../robotPaints';

/**
 * 🤖 R0-B1, the little helper robot (Robots update).
 * It floats behind the player's shoulder. Its light goes green → orange → red
 * and it beeps faster and faster as the nearest creature comes closer.
 */
export class RobotBuddy {
  public group = new THREE.Group();
  private led: THREE.Mesh;
  private ledMat: THREE.MeshBasicMaterial;
  private eyeMat: THREE.MeshBasicMaterial;
  private light: THREE.PointLight;
  private t = 0;
  private beepIn = 0;
  private lastLevel = 0;
  private disposables: { dispose: () => void }[] = [];

  private eyeCol: THREE.Color;
  constructor(private scene: THREE.Scene, public paint: PaintId = 'classique') {
    // 🎨 Robots 2: its paint
    const pd = PAINT_BY_ID[paint] ?? PAINT_BY_ID.classique;
    this.eyeCol = new THREE.Color(pd.eye);
    const body = new THREE.MeshStandardMaterial({ color: pd.body, metalness: pd.metal, roughness: 0.35, transparent: !!pd.opacity, opacity: pd.opacity ?? 1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x23272e, metalness: 0.4, roughness: 0.6 });
    this.ledMat = new THREE.MeshBasicMaterial({ color: 0x33ff77 });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: this.eyeCol });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.22), body);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.02), dark);
    visor.position.set(0, 0.01, 0.115);
    const eyeG = new THREE.SphereGeometry(0.022, 8, 6);
    const eyeL = new THREE.Mesh(eyeG, this.eyeMat);
    eyeL.position.set(-0.05, 0.01, 0.126);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.05;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), dark);
    stem.position.y = 0.16;
    this.led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), this.ledMat);
    this.led.position.y = 0.23;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 6, 20), dark);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.13;
    const earG = new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10);
    const earL = new THREE.Mesh(earG, dark);
    earL.rotation.z = Math.PI / 2;
    earL.position.x = -0.145;
    const earR = earL.clone();
    earR.position.x = 0.145;
    this.light = new THREE.PointLight(0x33ff77, 0.6, 3.5, 2);
    this.light.position.y = 0.23;
    this.group.add(head, visor, eyeL, eyeR, stem, this.led, ring, earL, earR, this.light);
    this.group.scale.setScalar(0.9);
    this.disposables.push(body, dark, this.ledMat, this.eyeMat, head.geometry, visor.geometry, eyeG, stem.geometry, this.led.geometry, ring.geometry, earG);
    scene.add(this.group);
  }

  /** Puts it at once next to the player (start of a run). */
  public snap(pos: THREE.Vector3, yaw: number) {
    this.group.position.copy(this.target(pos, yaw));
  }

  private target(pos: THREE.Vector3, yaw: number) {
    // behind the right shoulder
    const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    return pos.clone().addScaledVector(side, 0.55).addScaledVector(back, 0.7).setY(pos.y + 0.15);
  }

  /**
   * @param nearest distance to the closest creature (Infinity if none)
   * @param beep called when it beeps (level 1 = far, 2 = close)
   * @returns the danger level (0 calm, 1 near, 2 very close)
   */
  public update(delta: number, pos: THREE.Vector3, yaw: number, nearest: number, beep: (level: number) => void): number {
    this.t += delta;
    const goal = this.target(pos, yaw);
    goal.y += Math.sin(this.t * 2.2) * 0.05;
    this.group.position.lerp(goal, 1 - Math.exp(-delta * 5));
    this.group.rotation.y = THREE.MathUtils.damp(this.group.rotation.y, yaw, 6, delta);
    const level = nearest < 10 ? 2 : nearest < 22 ? 1 : 0;
    const col = level === 2 ? 0xff2a1a : level === 1 ? 0xffa020 : 0x33ff77;
    this.ledMat.color.setHex(col);
    this.light.color.setHex(col);
    if (level === 2) this.eyeMat.color.setHex(0xff6a5a);
    else this.eyeMat.color.copy(this.eyeCol);
    const blink = level ? 0.5 + 0.5 * Math.sin(this.t * (level === 2 ? 18 : 8)) : 1;
    this.light.intensity = 0.25 + 0.5 * blink;
    // shakes a little when scared
    this.group.rotation.z = level === 2 ? Math.sin(this.t * 40) * 0.06 : 0;
    if (level) {
      if (level > this.lastLevel) this.beepIn = 0;
      this.beepIn -= delta;
      if (this.beepIn <= 0) {
        beep(level);
        // closer = faster beeps
        this.beepIn = level === 2 ? Math.max(0.18, nearest / 25) : Math.max(0.6, nearest / 18);
      }
    }
    this.lastLevel = level;
    return level;
  }

  public dispose() {
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose();
    this.light.dispose();
  }
}
