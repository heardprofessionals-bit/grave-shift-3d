import * as THREE from 'three';
import type { CustomerProfile } from '../game/types.js';

export class CustomerRig {
  readonly group = new THREE.Group();
  readonly shadowMesh: THREE.Mesh;
  readonly footprintsGroup = new THREE.Group();
  readonly breathGroup = new THREE.Group();

  private readonly breathParticles: THREE.Mesh[] = [];
  private readonly extraFingerMesh: THREE.Mesh;
  private readonly eyeLeft: THREE.Mesh;
  private readonly eyeRight: THREE.Mesh;
  private readonly hatGroup = new THREE.Group();
  private readonly hairMesh: THREE.Mesh;
  private readonly glassesGroup = new THREE.Group();

  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly trouserMat: THREE.MeshStandardMaterial;
  private readonly headMat: THREE.MeshStandardMaterial;
  private readonly cashMesh: THREE.Mesh;

  // Articulated rig pivots
  private readonly pelvisGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly hipL = new THREE.Group();
  private readonly hipR = new THREE.Group();
  private readonly kneeL = new THREE.Group();
  private readonly kneeR = new THREE.Group();
  private readonly ankleL = new THREE.Group();
  private readonly ankleR = new THREE.Group();
  private readonly shoulderL = new THREE.Group();
  private readonly shoulderR = new THREE.Group();
  private readonly elbowL = new THREE.Group();
  private readonly elbowR = new THREE.Group();
  private readonly lapelGroup = new THREE.Group();
  private readonly camShadowFigure: THREE.Group;

  private activeProfile: CustomerProfile | null = null;
  private approachT = 1;
  private reachT = 0;
  private blinkTimer = 0;
  private headYaw = 0;
  private headPitch = 0;

  constructor(scene: THREE.Scene) {
    this.group.userData.interactId = 'customer';

    this.bodyMat = new THREE.MeshStandardMaterial({ color: '#445566', roughness: 0.72 });
    this.trouserMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.85 });
    this.headMat = new THREE.MeshStandardMaterial({ color: '#d8b498', roughness: 0.6 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.5 });
    const beltMat = new THREE.MeshStandardMaterial({ color: '#221b15', roughness: 0.45 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: '#c49b45', metalness: 0.75, roughness: 0.3 });

    // Pelvis root (y = 0.86 m)
    this.pelvisGroup.position.set(0, 0.86, 0);
    this.group.add(this.pelvisGroup);

    // Sculpted LatheGeometry torso/coat (waist -> chest -> shoulders)
    const torsoPoints = [
      new THREE.Vector2(0.01, -0.14),
      new THREE.Vector2(0.21, -0.12), // coat hem / hips
      new THREE.Vector2(0.175, 0.04), // tapered waist
      new THREE.Vector2(0.22, 0.28),  // chest
      new THREE.Vector2(0.24, 0.42),  // upper chest / shoulders
      new THREE.Vector2(0.11, 0.50),  // collarbone
      new THREE.Vector2(0.01, 0.51),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPoints, 18);
    torsoGeo.scale(1.12, 1.0, 0.68);
    const torsoMesh = new THREE.Mesh(torsoGeo, this.bodyMat);
    torsoMesh.castShadow = true;
    this.torsoGroup.add(torsoMesh);

    // Belt + brass buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.055, 16), beltMat);
    belt.scale.set(1.12, 1, 0.7);
    belt.position.y = 0.03;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.025), buckleMat);
    buckle.position.set(0, 0.03, 0.135);
    this.torsoGroup.add(belt, buckle);

    // Collar & coat lapels
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.025, 8, 16),
      this.bodyMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.49, 0.01);
    this.torsoGroup.add(collar);

    const lapelGeo = new THREE.BoxGeometry(0.065, 0.22, 0.025);
    const lapelMat = new THREE.MeshStandardMaterial({ color: '#262b34', roughness: 0.65 });
    const lapelL = new THREE.Mesh(lapelGeo, lapelMat);
    lapelL.position.set(-0.07, 0.36, 0.145);
    lapelL.rotation.z = 0.22;
    const lapelR = new THREE.Mesh(lapelGeo, lapelMat);
    lapelR.position.set(0.07, 0.36, 0.145);
    lapelR.rotation.z = -0.22;
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.28, 0.02),
      new THREE.MeshStandardMaterial({ color: '#6e2525', roughness: 0.6 }),
    );
    tie.position.set(0, 0.31, 0.155);
    this.lapelGroup.add(lapelL, lapelR, tie);
    this.torsoGroup.add(this.lapelGroup);

    this.pelvisGroup.add(this.torsoGroup);

    // Sculpted Head + Neck
    this.headGroup.position.set(0, 0.52, 0);
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.12, 12), this.headMat);
    neck.position.y = 0.04;
    this.headGroup.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 14), this.headMat);
    cranium.scale.set(0.92, 1.08, 0.98);
    cranium.position.y = 0.19;
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.14), this.headMat);
    jaw.position.set(0, 0.115, 0.03);
    this.headGroup.add(jaw);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.065, 0.05), this.headMat);
    nose.position.set(0, 0.18, 0.135);
    nose.rotation.x = -0.18;
    this.headGroup.add(nose);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.025, 0.03), this.headMat);
    brow.position.set(0, 0.225, 0.12);
    this.headGroup.add(brow);

    const earGeo = new THREE.SphereGeometry(0.03, 8, 8);
    const earL = new THREE.Mesh(earGeo, this.headMat);
    earL.scale.set(0.5, 1, 0.7);
    earL.position.set(-0.125, 0.185, 0);
    const earR = earL.clone();
    earR.position.x = 0.125;
    this.headGroup.add(earL, earR);

    // Hair cap
    this.hairMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.139, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshStandardMaterial({ color: '#2b211a', roughness: 0.85 }),
    );
    this.hairMesh.scale.set(0.94, 1.05, 1.0);
    this.hairMesh.position.set(0, 0.2, -0.01);
    this.headGroup.add(this.hairMesh);

    // Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#141414' });
    const eyeGeo = new THREE.SphereGeometry(0.019, 8, 8);
    this.eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeLeft.position.set(-0.048, 0.205, 0.122);
    this.eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeRight.position.set(0.048, 0.205, 0.122);
    this.headGroup.add(this.eyeLeft, this.eyeRight);

    // Hat & Glasses
    this.hatGroup.position.set(0, 0.305, 0);
    this.headGroup.add(this.hatGroup);

    this.glassesGroup.position.set(0, 0.205, 0.138);
    const frameMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.3, metalness: 0.4 });
    const gL = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 6, 14), frameMat);
    gL.position.x = -0.048;
    const gR = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 6, 14), frameMat);
    gR.position.x = 0.048;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.008), frameMat);
    this.glassesGroup.add(gL, gR, bridge);
    this.headGroup.add(this.glassesGroup);

    // Articulated Legs
    const buildLeg = (
      hipPivot: THREE.Group,
      kneePivot: THREE.Group,
      anklePivot: THREE.Group,
      sideX: number,
    ): void => {
      hipPivot.position.set(sideX, -0.06, 0);
      const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), this.trouserMat);
      hipPivot.add(hipBall);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 6, 10), this.trouserMat);
      thigh.position.y = -0.19;
      thigh.castShadow = true;
      hipPivot.add(thigh);

      kneePivot.position.set(0, -0.38, 0);
      const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 8), this.trouserMat);
      kneePivot.add(kneeBall);

      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.28, 6, 10), this.trouserMat);
      shin.position.y = -0.19;
      shin.castShadow = true;
      kneePivot.add(shin);

      anklePivot.position.set(0, -0.35, 0);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.21), bootMat);
      boot.position.set(0, -0.02, 0.045);
      boot.castShadow = true;
      anklePivot.add(boot);
      kneePivot.add(anklePivot);

      hipPivot.add(kneePivot);
      this.pelvisGroup.add(hipPivot);
    };

    buildLeg(this.hipL, this.kneeL, this.ankleL, -0.12);
    buildLeg(this.hipR, this.kneeR, this.ankleR, 0.12);

    // Articulated Arms
    const buildArm = (
      shoulderPivot: THREE.Group,
      elbowPivot: THREE.Group,
      sideX: number,
      withHandDetails: boolean,
    ): void => {
      shoulderPivot.position.set(sideX, 0.42, 0);
      const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), this.bodyMat);
      shoulderPivot.add(shoulderBall);

      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 6, 10), this.bodyMat);
      upperArm.position.y = -0.15;
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      elbowPivot.position.set(0, -0.3, 0);
      const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), this.bodyMat);
      elbowPivot.add(elbowBall);

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.2, 6, 10), this.bodyMat);
      forearm.position.y = -0.14;
      forearm.castShadow = true;
      elbowPivot.add(forearm);

      // Palm + Thumb + 4 Fingers
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.28, 0.02);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.032, 0.085), this.headMat);
      handGroup.add(palm);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.036, 4, 6), this.headMat);
      thumb.rotation.x = Math.PI / 2;
      thumb.rotation.z = -0.45;
      thumb.position.set(-0.044, -0.004, 0.03);
      handGroup.add(thumb);

      for (let i = 0; i < 4; i++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.05, 4, 6), this.headMat);
        finger.rotation.x = Math.PI / 2;
        finger.position.set(-0.026 + i * 0.0175, -0.004, 0.068);
        handGroup.add(finger);
      }

      if (withHandDetails) {
        this.extraFingerMesh.position.set(0.042, -0.004, 0.066);
        handGroup.add(this.extraFingerMesh);
      }

      elbowPivot.add(handGroup);
      shoulderPivot.add(elbowPivot);
      this.torsoGroup.add(shoulderPivot);
    };

    this.extraFingerMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0075, 0.056, 4, 6),
      this.headMat,
    );
    this.extraFingerMesh.rotation.x = Math.PI / 2;

    buildArm(this.shoulderL, this.elbowL, -0.28, false);
    buildArm(this.shoulderR, this.elbowR, 0.28, true);

    // Cash bill resting on counter when customer reaches out
    this.cashMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.075),
      new THREE.MeshStandardMaterial({ color: '#708c69', side: THREE.DoubleSide }),
    );
    this.cashMesh.rotation.x = -Math.PI / 2;
    this.cashMesh.position.set(0.24, 1.015, 0.65);
    this.group.add(this.cashMesh);

    // Floor shadow disc
    this.shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, 18),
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
    const breathGeo = new THREE.SphereGeometry(0.042, 6, 6);
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(breathGeo, breathMat);
      p.position.set(0, 1.56, 0.16 + i * 0.04);
      this.breathParticles.push(p);
      this.breathGroup.add(p);
    }
    this.group.add(this.breathGroup);

    // Wet footprints trail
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

    // Camera-only second shadow figure (layer 1: invisible to player eye, visible on live CCTV!)
    this.camShadowFigure = new THREE.Group();
    const shadowMat = new THREE.MeshBasicMaterial({ color: '#050709' });
    const sTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.35, 6, 10), shadowMat);
    sTorso.position.set(0.35, 1.18, -0.55);
    sTorso.layers.set(1);
    const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), shadowMat);
    sHead.position.set(0.35, 2.08, -0.55);
    sHead.layers.set(1);
    this.camShadowFigure.add(sTorso, sHead);
    this.camShadowFigure.visible = false;
    this.group.add(this.camShadowFigure);

    this.group.position.set(0, 0, -0.35);
    scene.add(this.group);
    this.setCustomer(null);
  }

  setCustomer(profile: CustomerProfile | null): void {
    this.activeProfile = profile;
    this.footprintsGroup.visible = false;
    this.breathGroup.visible = false;
    this.extraFingerMesh.visible = false;

    if (!profile) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.approachT = 0;
    this.reachT = 0;
    this.cashMesh.visible = false;
    this.group.position.set(0, 0, -3.8);

    this.bodyMat.color.set(profile.coatColor);
    this.headMat.color.set(profile.skinColor);
    this.glassesGroup.visible = profile.hasGlasses;
    this.lapelGroup.visible = profile.coat === 'suit' || profile.coat === 'trench';

    // Rebuild hat with smooth curves
    while (this.hatGroup.children.length > 0) {
      this.hatGroup.remove(this.hatGroup.children[0]!);
    }
    this.hairMesh.visible = profile.hat === 'none' || profile.hat === 'fedora';

    if (profile.hat === 'trucker') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        new THREE.MeshStandardMaterial({ color: '#8f2d2d', roughness: 0.75 }),
      );
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.16, 0.016, 16, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
        new THREE.MeshStandardMaterial({ color: '#d9d3c5', roughness: 0.6 }),
      );
      brim.position.set(0, -0.01, 0.06);
      this.hatGroup.add(dome, brim);
    } else if (profile.hat === 'fedora') {
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.25, 0.02, 20),
        new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.65 }),
      );
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125, 0.155, 0.13, 18),
        new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.65 }),
      );
      crown.position.y = 0.07;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.148, 0.153, 0.025, 18),
        new THREE.MeshStandardMaterial({ color: '#7a2c2c', roughness: 0.5 }),
      );
      band.position.y = 0.025;
      this.hatGroup.add(brim, crown, band);
    } else if (profile.hat === 'beanie') {
      const beanie = new THREE.Mesh(
        new THREE.SphereGeometry(0.148, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        new THREE.MeshStandardMaterial({ color: '#3b4a3f', roughness: 0.9 }),
      );
      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(0.138, 0.024, 8, 18),
        new THREE.MeshStandardMaterial({ color: '#2b362e', roughness: 0.92 }),
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.01;
      this.hatGroup.add(beanie, cuff);
    } else if (profile.hat === 'mask') {
      const mask = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 16, 12, -Math.PI * 0.4, Math.PI * 0.8, 0.2, Math.PI * 0.7),
        new THREE.MeshStandardMaterial({ color: '#d96b27', roughness: 0.5 }),
      );
      mask.rotation.y = Math.PI / 2;
      mask.position.set(0, -0.11, 0.02);
      this.hatGroup.add(mask);
    }

    const hasTell = (id: string): boolean => profile.tells.some((t) => t.id === id);
    this.footprintsGroup.visible = hasTell('wet_footprints');
    this.breathGroup.visible = hasTell('cold_breath');
    this.extraFingerMesh.visible = hasTell('extra_fingers');
    this.shadowMesh.visible = !hasTell('wrong_shadow');
    this.camShadowFigure.visible = hasTell('cam_silhouette_shift');

    const eyeMat = this.eyeLeft.material as THREE.MeshBasicMaterial;
    if (hasTell('no_blink')) {
      eyeMat.color.set('#f5f7fa');
      this.eyeLeft.scale.setScalar(1.35);
      this.eyeRight.scale.setScalar(1.35);
    } else {
      eyeMat.color.set('#141414');
      this.eyeLeft.scale.setScalar(1);
      this.eyeRight.scale.setScalar(1);
    }

    const cashMat = this.cashMesh.material as THREE.MeshStandardMaterial;
    cashMat.color.set(hasTell('wrong_currency') ? '#9e4c4c' : '#708c69');
  }

  update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    if (!this.activeProfile || !this.group.visible) return;

    const damp = 1 - Math.exp(-9 * dt);

    if (this.approachT < 1) {
      this.approachT = Math.min(1, this.approachT + dt * 0.72);
      const ease = 1 - Math.pow(1 - this.approachT, 2);
      this.group.position.z = -3.8 + ease * 3.45;

      // Smooth damped walk cycle with knee & ankle articulation
      const walkPhase = elapsed * 7.2;
      const swing = Math.sin(walkPhase) * 0.45;
      this.hipL.rotation.x += (swing - this.hipL.rotation.x) * damp;
      this.hipR.rotation.x += (-swing - this.hipR.rotation.x) * damp;
      this.kneeL.rotation.x += (Math.max(0, -swing * 0.8) - this.kneeL.rotation.x) * damp;
      this.kneeR.rotation.x += (Math.max(0, swing * 0.8) - this.kneeR.rotation.x) * damp;
      this.ankleL.rotation.x += (-swing * 0.25 - this.ankleL.rotation.x) * damp;
      this.ankleR.rotation.x += (swing * 0.25 - this.ankleR.rotation.x) * damp;

      this.shoulderL.rotation.x += (-swing * 0.55 - this.shoulderL.rotation.x) * damp;
      this.shoulderR.rotation.x += (swing * 0.55 - this.shoulderR.rotation.x) * damp;
      this.elbowL.rotation.x += (-0.28 - this.elbowL.rotation.x) * damp;
      this.elbowR.rotation.x += (-0.28 - this.elbowR.rotation.x) * damp;
      this.pelvisGroup.position.y = 0.86 + Math.abs(Math.cos(walkPhase)) * 0.032;
      this.torsoGroup.rotation.y = Math.sin(walkPhase) * 0.045;
      this.torsoGroup.rotation.z = Math.cos(walkPhase) * 0.015;
    } else {
      // Idle breathing, weight shift & smooth counter reach
      this.reachT = Math.min(1, this.reachT + dt * 2.1);
      const rEase = 1 - Math.pow(1 - this.reachT, 2);
      this.cashMesh.visible = this.reachT > 0.65;

      const breath = Math.sin(elapsed * 2.0);
      const sway = Math.sin(elapsed * 0.85) * 0.018;
      this.pelvisGroup.position.y = 0.86 + breath * 0.006;
      this.torsoGroup.scale.set(1 + breath * 0.012, 1, 1 + breath * 0.014);
      this.torsoGroup.rotation.y += (sway - this.torsoGroup.rotation.y) * damp;
      this.torsoGroup.rotation.z += (sway * 0.5 - this.torsoGroup.rotation.z) * damp;

      // Damped settle to standing stance
      this.hipL.rotation.x += (0 - this.hipL.rotation.x) * damp;
      this.hipR.rotation.x += (0 - this.hipR.rotation.x) * damp;
      this.kneeL.rotation.x += (0 - this.kneeL.rotation.x) * damp;
      this.kneeR.rotation.x += (0 - this.kneeR.rotation.x) * damp;
      this.ankleL.rotation.x += (0 - this.ankleL.rotation.x) * damp;
      this.ankleR.rotation.x += (0 - this.ankleR.rotation.x) * damp;

      this.shoulderL.rotation.x += (-0.06 + breath * 0.02 - this.shoulderL.rotation.x) * damp;
      this.elbowL.rotation.x += (-0.18 - this.elbowL.rotation.x) * damp;
      this.shoulderR.rotation.x += (-1.08 * rEase - this.shoulderR.rotation.x) * damp;
      this.elbowR.rotation.x += (-0.35 * rEase - this.elbowR.rotation.x) * damp;
    }

    // Smooth head tracking toward the player
    let targetYaw = 0;
    let targetPitch = 0;
    if (playerPos) {
      const dx = playerPos.x - this.group.position.x;
      const dz = playerPos.z - this.group.position.z;
      const dy = playerPos.y - 1.65;
      targetYaw = Math.max(-0.55, Math.min(0.55, Math.atan2(dx, Math.max(0.5, dz))));
      targetPitch = Math.max(-0.25, Math.min(0.25, -dy * 0.2));
    }
    this.headYaw += (targetYaw - this.headYaw) * Math.min(1, dt * 6);
    this.headPitch += (targetPitch - this.headPitch) * Math.min(1, dt * 6);
    this.headGroup.rotation.y = this.headYaw;
    this.headGroup.rotation.x = this.headPitch;

    if (this.breathGroup.visible) {
      for (let i = 0; i < this.breathParticles.length; i++) {
        const p = this.breathParticles[i]!;
        const phase = (elapsed * 0.8 + i * 0.15) % 1;
        p.position.set(
          Math.sin(elapsed * 2 + i) * 0.04,
          1.56 + phase * 0.18,
          0.16 + phase * 0.36,
        );
        p.scale.setScalar(0.7 + phase * 1.4);
      }
    }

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
