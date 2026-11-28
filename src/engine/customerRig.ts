import * as THREE from 'three';
import type { CustomerProfile } from '../game/types.js';

export class CustomerRig {
  readonly group = new THREE.Group();
  readonly shadowMesh: THREE.Mesh;
  readonly footprintsGroup = new THREE.Group();
  readonly breathGroup = new THREE.Group();

  private readonly breathParticles: THREE.Mesh[] = [];
  private readonly extraFingersGroup = new THREE.Group();
  private readonly eyeLeft: THREE.Mesh;
  private readonly eyeRight: THREE.Mesh;
  private readonly hatGroup = new THREE.Group();
  private readonly glassesGroup = new THREE.Group();
  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly headMat: THREE.MeshStandardMaterial;
  private readonly cashMesh: THREE.Mesh;

  private activeProfile: CustomerProfile | null = null;
  private approachT = 1;
  private blinkTimer = 0;

  constructor(scene: THREE.Scene) {
    this.group.userData.interactId = 'customer';

    this.bodyMat = new THREE.MeshStandardMaterial({ color: '#445566', roughness: 0.78 });
    this.headMat = new THREE.MeshStandardMaterial({ color: '#d8b498', roughness: 0.65 });

    // Torso & legs
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.74, 0.28), this.bodyMat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    this.group.add(torso);

    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.78, 0.24),
      new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.85 }),
    );
    legs.position.y = 0.39;
    legs.castShadow = true;
    this.group.add(legs);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.28), this.headMat);
    head.position.y = 1.69;
    head.castShadow = true;
    this.group.add(head);

    // Eyes (for unblinking stare tell)
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#121212' });
    const eyeGeo = new THREE.BoxGeometry(0.045, 0.032, 0.02);
    this.eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeLeft.position.set(-0.06, 1.71, 0.145);
    this.eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeRight.position.set(0.06, 1.71, 0.145);
    this.group.add(this.eyeLeft, this.eyeRight);

    // Hat & glasses containers
    this.hatGroup.position.set(0, 1.85, 0);
    this.group.add(this.hatGroup);

    this.glassesGroup.position.set(0, 1.71, 0.155);
    const frameMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.3 });
    const gL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.02), frameMat);
    gL.position.x = -0.06;
    const gR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.02), frameMat);
    gR.position.x = 0.06;
    this.glassesGroup.add(gL, gR);
    this.group.add(this.glassesGroup);

    // Arm reaching onto counter with cash
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.45), this.bodyMat);
    arm.position.set(0.24, 1.08, 0.34);
    this.group.add(arm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.14), this.headMat);
    hand.position.set(0.24, 1.03, 0.56);
    this.group.add(hand);

    // Extra fingers (6-finger tell)
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.02, 0.09), this.headMat);
      f.position.set(0.19 + i * 0.02, 1.02, 0.63);
      this.extraFingersGroup.add(f);
    }
    this.group.add(this.extraFingersGroup);

    // Cash bill on counter
    this.cashMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.07),
      new THREE.MeshStandardMaterial({ color: '#708c69', side: THREE.DoubleSide }),
    );
    this.cashMesh.rotation.x = -Math.PI / 2;
    this.cashMesh.position.set(0.24, 1.005, 0.65);
    this.group.add(this.cashMesh);

    // Floor shadow disc (can be hidden/offset for wrong_shadow tell)
    this.shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 16),
      new THREE.MeshBasicMaterial({ color: '#030406', transparent: true, opacity: 0.58 }),
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.012;
    this.group.add(this.shadowMesh);

    // Cold breath particles
    const breathMat = new THREE.MeshBasicMaterial({
      color: '#cfe7ff',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const breathGeo = new THREE.SphereGeometry(0.045, 6, 6);
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(breathGeo, breathMat);
      p.position.set(0, 1.62, 0.18 + i * 0.04);
      this.breathParticles.push(p);
      this.breathGroup.add(p);
    }
    this.group.add(this.breathGroup);

    // Wet footprints trail from glass door (z=-4.0) to counter (z=-0.2)
    const fpGeo = new THREE.PlaneGeometry(0.14, 0.26);
    const fpMat = new THREE.MeshBasicMaterial({
      color: '#111824',
      transparent: true,
      opacity: 0.72,
    });
    for (let i = 0; i < 10; i++) {
      const fp = new THREE.Mesh(fpGeo, fpMat);
      fp.rotation.x = -Math.PI / 2;
      fp.position.set(i % 2 === 0 ? -0.14 : 0.14, 0.01, -3.7 + i * 0.36);
      this.footprintsGroup.add(fp);
    }
    scene.add(this.footprintsGroup);

    this.group.position.set(0, 0, -0.35);
    scene.add(this.group);
    this.setCustomer(null);
  }

  setCustomer(profile: CustomerProfile | null): void {
    this.activeProfile = profile;
    this.footprintsGroup.visible = false;
    this.breathGroup.visible = false;
    this.extraFingersGroup.visible = false;

    if (!profile) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.approachT = 0;
    this.group.position.set(0, 0, -3.8);

    this.bodyMat.color.set(profile.coatColor);
    this.headMat.color.set(profile.skinColor);
    this.glassesGroup.visible = profile.hasGlasses;

    // Rebuild hat
    while (this.hatGroup.children.length > 0) {
      this.hatGroup.remove(this.hatGroup.children[0]!);
    }
    if (profile.hat === 'trucker') {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.12, 0.3),
        new THREE.MeshStandardMaterial({ color: '#8f2d2d' }),
      );
      const brim = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.03, 0.16),
        new THREE.MeshStandardMaterial({ color: '#d9d3c5' }),
      );
      brim.position.set(0, -0.04, 0.18);
      this.hatGroup.add(cap, brim);
    } else if (profile.hat === 'fedora') {
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.025, 14),
        new THREE.MeshStandardMaterial({ color: '#1b1d24' }),
      );
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.13, 14),
        new THREE.MeshStandardMaterial({ color: '#1b1d24' }),
      );
      crown.position.y = 0.07;
      this.hatGroup.add(brim, crown);
    } else if (profile.hat === 'beanie') {
      const beanie = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#3b4a3f' }),
      );
      this.hatGroup.add(beanie);
    } else if (profile.hat === 'mask') {
      const mask = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, 0.33, 0.06),
        new THREE.MeshStandardMaterial({ color: '#d96b27' }),
      );
      mask.position.set(0, -0.16, 0.14);
      this.hatGroup.add(mask);
    }

    // Apply tells
    const hasTell = (id: string): boolean => profile.tells.some((t) => t.id === id);
    this.footprintsGroup.visible = hasTell('wet_footprints');
    this.breathGroup.visible = hasTell('cold_breath');
    this.extraFingersGroup.visible = hasTell('extra_fingers');

    if (hasTell('wrong_shadow')) {
      this.shadowMesh.visible = false;
    } else {
      this.shadowMesh.visible = true;
      this.shadowMesh.position.set(0, 0.012, 0);
    }

    const eyeMat = this.eyeLeft.material as THREE.MeshBasicMaterial;
    if (hasTell('no_blink')) {
      eyeMat.color.set('#f5f7fa');
      this.eyeLeft.scale.set(1.25, 1.45, 1);
      this.eyeRight.scale.set(1.25, 1.45, 1);
    } else {
      eyeMat.color.set('#141414');
      this.eyeLeft.scale.set(1, 1, 1);
      this.eyeRight.scale.set(1, 1, 1);
    }

    const cashMat = this.cashMesh.material as THREE.MeshStandardMaterial;
    cashMat.color.set(hasTell('wrong_currency') ? '#9e4c4c' : '#708c69');
  }

  update(dt: number, elapsed: number): void {
    if (!this.activeProfile || !this.group.visible) return;

    if (this.approachT < 1) {
      this.approachT = Math.min(1, this.approachT + dt * 0.75);
      const ease = 1 - Math.pow(1 - this.approachT, 2);
      this.group.position.z = -3.8 + ease * 3.45;
    }

    if (this.breathGroup.visible) {
      for (let i = 0; i < this.breathParticles.length; i++) {
        const p = this.breathParticles[i]!;
        const phase = (elapsed * 0.8 + i * 0.15) % 1;
        p.position.set(
          Math.sin(elapsed * 2 + i) * 0.04,
          1.62 + phase * 0.18,
          0.16 + phase * 0.36,
        );
        p.scale.setScalar(0.7 + phase * 1.4);
      }
    }

    // Normal blinking vs unblinking stare
    const noBlink = this.activeProfile.tells.some((t) => t.id === 'no_blink');
    if (!noBlink) {
      this.blinkTimer += dt;
      const blink = this.blinkTimer % 3.4 > 3.28;
      this.eyeLeft.visible = !blink;
      this.eyeRight.visible = !blink;
    } else {
      this.eyeLeft.visible = true;
      this.eyeRight.visible = true;
    }
  }
}
