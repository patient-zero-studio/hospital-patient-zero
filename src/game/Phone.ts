import * as THREE from 'three';

/**
 * 📞 An old phone left on a desk of the hospital. Now and then it rings.
 * Pick it up: a voice gives you a tip… or lies to lure you into a trap.
 */
export class OldPhone {
  public readonly group = new THREE.Group();
  public ringing = 0;
  private handset: THREE.Mesh;
  private lamp: THREE.MeshStandardMaterial;
  private disposables: { dispose: () => void }[] = [];

  constructor(pos: THREE.Vector3, yaw: number, idx: number) {
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1716, roughness: 0.55, metalness: 0.1 });
    const dial = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.6 });
    this.lamp = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2010, emissiveIntensity: 0 });
    const body = new THREE.BoxGeometry(0.26, 0.11, 0.22);
    const top = new THREE.CylinderGeometry(0.075, 0.075, 0.012, 20);
    const hs = new THREE.CapsuleGeometry(0.035, 0.2, 4, 8);
    const led = new THREE.SphereGeometry(0.012, 8, 6);
    this.disposables.push(dark, dial, this.lamp, body, top, hs, led);
    const b = new THREE.Mesh(body, dark);
    b.position.y = 0.055;
    const d = new THREE.Mesh(top, dial);
    d.position.set(0, 0.112, 0.03);
    this.handset = new THREE.Mesh(hs, dark);
    this.handset.rotation.z = Math.PI / 2;
    this.handset.position.set(0, 0.15, -0.05);
    const l = new THREE.Mesh(led, this.lamp);
    l.position.set(0.1, 0.112, 0.08);
    this.group.add(b, d, this.handset, l);
    // a bigger invisible box: easier to aim at such a small thing
    const hitGeo = new THREE.BoxGeometry(0.55, 0.45, 0.55);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.disposables.push(hitGeo, hitMat);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.position.y = 0.2;
    this.group.add(hit);
    this.group.position.copy(pos);
    this.group.rotation.y = yaw;
    this.group.traverse((o) => {
      o.userData.isPhone = true;
      o.userData.phoneIdx = idx;
    });
  }

  /** the handset jumps a little while it rings */
  public tick(t: number) {
    const on = this.ringing > 0 && Math.sin(t * 9) > 0 && t % 3.3 < 2;
    this.handset.position.y = 0.15 + (on ? Math.abs(Math.sin(t * 60)) * 0.012 : 0);
    this.lamp.emissiveIntensity = this.ringing > 0 ? (Math.sin(t * 8) > 0 ? 2.5 : 0.2) : 0;
  }

  public dispose() {
    this.group.removeFromParent();
    this.disposables.forEach((x) => x.dispose());
  }
}
