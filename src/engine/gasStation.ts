import * as THREE from 'three';
import type { CustomerProfile } from '../game/types.js';
import type { FpsController } from './fpsController.js';
import {
  createCeilingTilePbr,
  createCinderblockPbr,
  createFloorPbr,
  createWetAsphaltPbr,
  createWoodCounterPbr,
} from './proceduralMaterials.js';

export interface CctvCameraInfo {
  id: number;
  label: string;
  camera: THREE.PerspectiveCamera;
}

export type CarVariant = 'sedan' | 'suv' | 'pickup' | 'ev';

export interface GasStationScene {
  interactables: THREE.Object3D[];
  cctvCameras: CctvCameraInfo[];
  carParkingSpot: { x: number; z: number };
  triggerDoorSwing: () => void;
  startCarDriveIn: (variant: CarVariant, color: string) => void;
  startCarDriveOut: () => void;
  update: (
    dt: number,
    elapsed: number,
    weather: 'rain' | 'clear',
    powerOutage: boolean,
    customer: CustomerProfile | null,
    onCarParked: () => void,
    onCarLeft: () => void,
  ) => void;
  renderPhysicalMonitorsAndMirror: (
    renderer: THREE.WebGLRenderer,
    customerGroup: THREE.Group,
    customer: CustomerProfile | null,
  ) => void;
  renderCctvModalFeed: (
    renderer: THREE.WebGLRenderer,
    camIndex: number,
    outCanvas: HTMLCanvasElement,
    dateLabel: string,
    clockLabel: string,
    customer: CustomerProfile | null,
    elapsed: number,
  ) => void;
}

function createSignTexture(text: string, bg: string, fg: string, sub?: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fg;
  ctx.font = sub ? 'bold 42px Courier New, monospace' : 'bold 64px Courier New, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, sub ? 44 : 66);
  if (sub) {
    ctx.font = 'bold 28px Courier New, monospace';
    ctx.fillText(sub, 256, 92);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createModernCar(
  variant: CarVariant,
  paintColor: string,
): { group: THREE.Group; headlight: THREE.SpotLight } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.22,
    metalness: 0.6,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0e1622',
    roughness: 0.08,
    metalness: 0.4,
    transparent: true,
    opacity: 0.78,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#171a20', roughness: 0.65 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: '#dce2ec', metalness: 0.88, roughness: 0.2 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#b52828', roughness: 0.35 });

  const bodyLen = variant === 'pickup' ? 5.2 : variant === 'suv' ? 4.7 : 4.5;
  const bodyH = variant === 'suv' || variant === 'pickup' ? 0.72 : 0.56;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(bodyLen, bodyH, 1.9), bodyMat);
  lower.position.y = 0.54;
  lower.castShadow = true;
  group.add(lower);

  const cabinLen = variant === 'pickup' ? 1.85 : variant === 'suv' ? 2.85 : 2.35;
  const cabinH = variant === 'suv' ? 0.62 : 0.52;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinLen, cabinH, 1.66), bodyMat);
  cabin.position.set(variant === 'pickup' ? 0.35 : -0.15, 0.54 + bodyH * 0.5 + cabinH * 0.45, 0);
  cabin.castShadow = true;
  group.add(cabin);

  // Interior seat/dash silhouettes visible through tinted glass
  const seatMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.9 });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 1.35), seatMat);
  dash.position.set(cabin.position.x + cabinLen * 0.28, 0.96, 0);
  group.add(dash);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, cabinH * 0.9, 1.54), glassMat);
  windshield.position.set(cabin.position.x + cabinLen * 0.48, cabin.position.y, 0);
  windshield.rotation.z = 0.38;
  group.add(windshield);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 1.35), trimMat);
  grille.position.set(bodyLen * 0.5 + 0.01, 0.48, 0);
  group.add(grille);

  for (const mz of [-0.98, 0.98]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.16), bodyMat);
    mirror.position.set(cabin.position.x + cabinLen * 0.35, 0.92, mz);
    group.add(mirror);
  }

  // Spoked alloy wheels + brake calipers
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.25, 12);
  const spokeGeo = new THREE.BoxGeometry(0.36, 0.04, 0.26);
  const wxOff = bodyLen * 0.31;
  for (const [wx, wz] of [[-wxOff, -0.92], [wxOff, -0.92], [-wxOff, 0.92], [wxOff, 0.92]] as const) {
    const tire = new THREE.Mesh(tireGeo, trimMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, 0.34, wz);
    const rim = new THREE.Mesh(rimGeo, alloyMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.copy(tire.position);
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.22), caliperMat);
    caliper.position.set(wx + 0.08, 0.34, wz);
    group.add(tire, rim, caliper);
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.position.copy(tire.position);
      spoke.rotation.z = (s * Math.PI) / 3;
      group.add(spoke);
    }
  }

  // Recessed LED DRL Headlights & Taillights
  const ledHeadMat = new THREE.MeshBasicMaterial({ color: '#eef7ff' });
  for (const hz of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.38), ledHeadMat);
    hl.position.set(bodyLen * 0.5 + 0.01, 0.58, hz);
    group.add(hl);
  }

  const taillight = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.11, 1.68),
    new THREE.MeshBasicMaterial({ color: '#ff2b2b' }),
  );
  taillight.position.set(-bodyLen * 0.5 - 0.01, 0.62, 0);
  group.add(taillight);

  const headlight = new THREE.SpotLight('#eef7ff', 4.5, 28, Math.PI / 5, 0.5);
  headlight.position.set(bodyLen * 0.5 + 0.1, 0.6, 0);
  headlight.target.position.set(bodyLen * 0.5 + 10, 0.35, 0);
  group.add(headlight, headlight.target);

  return { group, headlight };
}

export function buildGasStationScene(
  scene: THREE.Scene,
  fps: FpsController,
): GasStationScene {
  const interactables: THREE.Object3D[] = [];
  const renderTargetDisplayMeshes: THREE.Object3D[] = [];

  // 1. Bright Natural Layered Lighting
  const hemi = new THREE.HemisphereLight('#c4d8f5', '#3d352b', 0.95);
  scene.add(hemi);

  const moonLight = new THREE.DirectionalLight('#7a97c9', 0.65);
  moonLight.position.set(16, 26, -24);
  scene.add(moonLight);

  const fluorLights: THREE.PointLight[] = [];
  const fluorCoords: [number, number][] = [
    [-4.0, -2.5],
    [4.0, -2.5],
    [-4.0, 2.5],
    [4.0, 2.5],
  ];
  for (const [fx, fz] of fluorCoords) {
    const pl = new THREE.PointLight('#f2f7ff', 2.5, 18, 1.3);
    pl.position.set(fx, 3.35, fz);
    scene.add(pl);
    fluorLights.push(pl);
  }
  fluorLights[0]!.castShadow = true;

  const coolerLight = new THREE.PointLight('#9fe8ff', 1.8, 10, 1.4);
  coolerLight.position.set(6.5, 1.9, -1.0);
  scene.add(coolerLight);

  const counterLamp = new THREE.PointLight('#ffd29c', 2.6, 10, 1.3);
  counterLamp.position.set(-0.5, 2.1, 2.7);
  counterLamp.castShadow = true;
  scene.add(counterLamp);

  const canopyLight = new THREE.PointLight('#ffbe78', 5.5, 36, 1.2);
  canopyLight.position.set(0, 4.6, -13.5);
  scene.add(canopyLight);

  const lotLight = new THREE.PointLight('#9fb8e0', 2.6, 28, 1.3);
  lotLight.position.set(-8, 5.2, -9.5);
  scene.add(lotLight);

  // 2. Procedural PBR Room Surfaces
  const floorPbr = createFloorPbr();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 12.5),
    new THREE.MeshStandardMaterial({
      map: floorPbr.map,
      bumpMap: floorPbr.bumpMap,
      bumpScale: 0.015,
      roughnessMap: floorPbr.roughnessMap,
      roughness: 0.9,
      metalness: 0.08,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0.25);
  floor.receiveShadow = true;
  scene.add(floor);

  const ceilPbr = createCeilingTilePbr();
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 12.5),
    new THREE.MeshStandardMaterial({
      map: ceilPbr.map,
      bumpMap: ceilPbr.bumpMap,
      bumpScale: 0.012,
      roughnessMap: ceilPbr.roughnessMap,
      roughness: 0.9,
    }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 3.6, 0.25);
  scene.add(ceiling);

  const fixtureMat = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.5 });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e6f2ff',
    emissiveIntensity: 1.6,
  });
  for (const [fx, fz] of fluorCoords) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.45), fixtureMat);
    housing.position.set(fx, 3.55, fz);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.04, 0.3), tubeMat);
    tube.position.set(fx, 3.5, fz);
    scene.add(housing, tube);
  }

  const wallPbr = createCinderblockPbr();
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    bumpMap: wallPbr.bumpMap,
    bumpScale: 0.025,
    roughnessMap: wallPbr.roughnessMap,
    roughness: 0.9,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 3.6, 0.2), wallMat);
  backWall.position.set(0, 1.8, 6.5);
  scene.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 12.5), wallMat);
  leftWall.position.set(-8.0, 1.8, 0.25);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 12.5), wallMat);
  rightWall.position.set(8.0, 1.8, 0.25);
  scene.add(rightWall);

  // Baseboard trim & wall conduit pipes
  const trimMat = new THREE.MeshStandardMaterial({ color: '#20242c', roughness: 0.6 });
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.14, 0.05), trimMat);
  backTrim.position.set(0, 0.07, 6.38);
  const conduit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 15.6, 8),
    new THREE.MeshStandardMaterial({ color: '#78808c', metalness: 0.7, roughness: 0.35 }),
  );
  conduit.rotation.z = Math.PI / 2;
  conduit.position.set(0, 3.15, 6.36);
  scene.add(backTrim, conduit);

  // Ceiling CCTV Camera Housings with Blinking Red LEDs
  const camLedMats: THREE.MeshBasicMaterial[] = [];
  for (const [cx, cz, rotY] of [[-6.2, -5.6, -0.45], [4.2, 3.6, 2.5]] as const) {
    const camHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.14, 0.32),
      new THREE.MeshStandardMaterial({ color: '#d0d5dd', roughness: 0.4 }),
    );
    camHousing.position.set(cx, 3.3, cz);
    camHousing.rotation.y = rotY;
    const ledMat = new THREE.MeshBasicMaterial({ color: '#ff2b2b' });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), ledMat);
    led.position.set(cx, 3.28, cz + 0.15);
    camLedMats.push(ledMat);
    scene.add(camHousing, led);
  }

  // Hanging Aisle Signs
  const signA = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.36, 0.06),
    new THREE.MeshStandardMaterial({ map: createSignTexture('SNACKS & CHIPS', '#1b2638', '#f4efe6') }),
  );
  signA.position.set(-4.2, 2.85, -1.2);
  const signB = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.36, 0.06),
    new THREE.MeshStandardMaterial({ map: createSignTexture('COLD DRINKS', '#1b2638', '#78d8ff') }),
  );
  signB.position.set(4.6, 2.85, -1.2);
  scene.add(signA, signB);

  // Yellow "WET FLOOR" A-Frame Sign near Door
  const wetSignMat = new THREE.MeshStandardMaterial({ color: '#e6b822', roughness: 0.45 });
  const wetSign = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 4), wetSignMat);
  wetSign.position.set(-1.6, 0.34, -4.7);
  wetSign.rotation.y = Math.PI / 4;
  scene.add(wetSign);

  // Storefront Glass & Swinging Door
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#a8c6e0',
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    metalness: 0.05,
  });
  const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.3), glassMat);
  leftGlass.position.set(-4.35, 1.75, -6.0);
  const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.3), glassMat);
  rightGlass.position.set(4.35, 1.75, -6.0);
  scene.add(leftGlass, rightGlass);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.75, 0, -6.0);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 2.55), glassMat);
  doorGlass.position.set(0.73, 1.3, 0);
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 2.6, 0.08),
    new THREE.MeshStandardMaterial({ color: '#c4cad4', metalness: 0.65 }),
  );
  doorFrame.position.set(1.46, 1.3, 0);
  const pushBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.06, 0.08),
    new THREE.MeshStandardMaterial({ color: '#d0d6e0', metalness: 0.85, roughness: 0.2 }),
  );
  pushBar.position.set(0.73, 1.12, 0.04);
  const doorCloser = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.08, 0.08),
    new THREE.MeshStandardMaterial({ color: '#333840', metalness: 0.6 }),
  );
  doorCloser.position.set(0.24, 2.52, 0.04);
  doorPivot.add(doorGlass, doorFrame, pushBar, doorCloser);
  scene.add(doorPivot);

  const mullionMat = new THREE.MeshStandardMaterial({ color: '#b4bcc8', metalness: 0.65, roughness: 0.3 });
  for (const mx of [-7.9, -4.3, -0.75, 0.75, 4.3, 7.9]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.6, 0.12), mullionMat);
    mullion.position.set(mx, 1.8, -6.0);
    scene.add(mullion);
  }

  // 3. Wood Counter + Clutter + Coffee/Fountain Station + Lottery Display
  const woodPbr = createWoodCounterPbr();
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    bumpMap: woodPbr.bumpMap,
    bumpScale: 0.015,
    roughnessMap: woodPbr.roughnessMap,
    roughness: 0.75,
  });
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.96, 0.95), woodMat);
  counterBase.position.set(0, 0.48, 2.65);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  scene.add(counterBase);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(5.32, 0.06, 1.05), woodMat);
  counterTop.position.set(0, 0.98, 2.65);
  counterTop.receiveShadow = true;
  scene.add(counterTop);
  fps.addObstacle(-2.66, 2.66, 2.12, 3.18);

  // Lottery display + Coffee station + Trash bin
  const lotteryBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.48, 0.22),
    new THREE.MeshStandardMaterial({ color: '#2b6b45', roughness: 0.4 }),
  );
  lotteryBox.position.set(1.8, 1.25, 2.65);
  const coffeeStation = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.85, 0.65),
    new THREE.MeshStandardMaterial({ color: '#2b2e35', metalness: 0.45, roughness: 0.4 }),
  );
  coffeeStation.position.set(4.5, 1.4, 5.95);
  const coffeeCounter = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.96, 0.85), woodMat);
  coffeeCounter.position.set(4.5, 0.48, 5.95);
  const trashBin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.2, 0.62, 12),
    new THREE.MeshStandardMaterial({ color: '#2a2e35', roughness: 0.7 }),
  );
  trashBin.position.set(3.2, 0.31, 5.95);
  scene.add(lotteryBox, coffeeStation, coffeeCounter, trashBin);
  fps.addObstacle(3.75, 5.25, 5.45, 6.45);

  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.042, 0.11, 12),
    new THREE.MeshStandardMaterial({ color: '#d8cfb8', roughness: 0.35 }),
  );
  mug.position.set(-0.2, 1.06, 2.88);
  const paper = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.015, 0.22),
    new THREE.MeshStandardMaterial({ color: '#cbc4b2', roughness: 0.9 }),
  );
  paper.position.set(-0.25, 1.015, 2.52);
  paper.rotation.y = 0.14;
  scene.add(mug, paper);

  const cigRack = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.65, 0.2),
    new THREE.MeshStandardMaterial({ color: '#3b414d', metalness: 0.4, roughness: 0.5 }),
  );
  cigRack.position.set(0, 2.2, 6.32);
  scene.add(cigRack);

  // Cash Register
  const registerGroup = new THREE.Group();
  registerGroup.userData.interactId = 'register';
  const regMetal = new THREE.MeshStandardMaterial({ color: '#7a808a', metalness: 0.55, roughness: 0.4 });
  const regDrawer = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.4), regMetal);
  regDrawer.position.set(0.75, 1.06, 2.65);
  const regUpper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.28), regMetal);
  regUpper.position.set(0.75, 1.21, 2.61);
  const regKeys = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.04, 0.16),
    new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.5 }),
  );
  regKeys.position.set(0.75, 1.15, 2.74);
  regKeys.rotation.x = 0.35;
  const regDisplay = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.07, 0.04),
    new THREE.MeshBasicMaterial({ color: '#3aff7a' }),
  );
  regDisplay.position.set(0.75, 1.34, 2.58);
  registerGroup.add(regDrawer, regUpper, regKeys, regDisplay);
  scene.add(registerGroup);
  interactables.push(registerGroup);

  // Radio
  const radioGroup = new THREE.Group();
  radioGroup.userData.interactId = 'radio';
  const radioBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.2, 0.18),
    new THREE.MeshStandardMaterial({ color: '#453021', roughness: 0.55 }),
  );
  radioBox.position.set(-1.65, 1.11, 2.72);
  const radioDial = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.05),
    new THREE.MeshBasicMaterial({ color: '#ffcf7d' }),
  );
  radioDial.position.set(-1.65, 1.14, 2.812);
  radioGroup.add(radioBox, radioDial);
  scene.add(radioGroup);
  interactables.push(radioGroup);

  // Wall Phone
  const phoneGroup = new THREE.Group();
  phoneGroup.userData.interactId = 'phone';
  const phoneMat = new THREE.MeshStandardMaterial({ color: '#181b20', roughness: 0.35 });
  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.14), phoneMat);
  phoneBody.position.set(-2.8, 1.55, 6.32);
  const handset = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.2, 4, 8), phoneMat);
  handset.rotation.z = Math.PI / 2;
  handset.position.set(-2.8, 1.72, 6.28);
  phoneGroup.add(phoneBody, handset);
  scene.add(phoneGroup);
  interactables.push(phoneGroup);

  // Live Overhead Shoplift Dome Mirror
  const mirrorRT = new THREE.WebGLRenderTarget(256, 256);
  const mirrorCam = new THREE.PerspectiveCamera(78, 1, 0.2, 30);
  mirrorCam.position.set(0, 3.08, -2.35);
  mirrorCam.lookAt(0, 1.1, 1.5);

  const mirrorGroup = new THREE.Group();
  mirrorGroup.userData.interactId = 'mirror';
  const mirrorMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({
      map: mirrorRT.texture,
      roughness: 0.08,
      metalness: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  mirrorMesh.rotation.x = Math.PI * 0.82;
  mirrorMesh.position.set(0, 3.12, -2.35);
  mirrorGroup.add(mirrorMesh);
  scene.add(mirrorGroup);
  interactables.push(mirrorGroup);
  renderTargetDisplayMeshes.push(mirrorMesh);

  // Twin Beveled CRT Security Monitors
  const rtA = new THREE.WebGLRenderTarget(256, 192);
  const rtB = new THREE.WebGLRenderTarget(256, 192);
  const modalRT = new THREE.WebGLRenderTarget(320, 240);
  const pixelBuf = new Uint8Array(320 * 240 * 4);

  const monitorsGroup = new THREE.Group();
  monitorsGroup.userData.interactId = 'monitors';
  const crtCaseMat = new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.55 });
  const screenMats = [
    new THREE.MeshBasicMaterial({ map: rtA.texture }),
    new THREE.MeshBasicMaterial({ map: rtB.texture }),
  ];

  for (let i = 0; i < 2; i++) {
    const mx = -1.02 + i * 0.46;
    const casing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.32), crtCaseMat);
    casing.position.set(mx, 1.17, 2.56);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), screenMats[i]!);
    screen.position.set(mx, 1.17, 2.725);
    monitorsGroup.add(casing, screen);
    renderTargetDisplayMeshes.push(screen);
  }
  scene.add(monitorsGroup);
  interactables.push(monitorsGroup);

  // 4. Shopping Aisles + Beverage Coolers + Solid Obstacles
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#3b414b', roughness: 0.68 });
  const addShelf = (cx: number, cz: number, w: number, h: number, d: number): void => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), shelfMat);
    m.position.set(cx, h * 0.5, cz);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    fps.addObstacle(cx - w * 0.5, cx + w * 0.5, cz - d * 0.5, cz + d * 0.5);
  };

  addShelf(-7.35, -1.2, 0.9, 2.1, 6.2);
  addShelf(-4.2, -1.2, 1.1, 1.65, 3.6);
  addShelf(3.8, -1.2, 1.1, 1.65, 3.6);
  addShelf(7.35, -1.0, 0.9, 2.4, 6.4);

  const coolerGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 1.9),
    new THREE.MeshBasicMaterial({ color: '#8adcf5' }),
  );
  coolerGlow.position.set(6.88, 1.3, -1.0);
  coolerGlow.rotation.y = -Math.PI / 2;
  scene.add(coolerGlow);

  const canGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 8);
  const canMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.55 });
  const canInst = new THREE.InstancedMesh(canGeo, canMat, 96);
  const dummy = new THREE.Object3D();
  const palette = [
    new THREE.Color('#c94a38'),
    new THREE.Color('#d8a648'),
    new THREE.Color('#3c78a8'),
    new THREE.Color('#5c9460'),
    new THREE.Color('#a65c8e'),
  ];
  let idx = 0;
  for (const sx of [-6.85, -3.6, 3.2, 4.4]) {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 8; col++) {
        dummy.position.set(sx, 0.45 + row * 0.48, -2.7 + col * 0.42);
        dummy.updateMatrix();
        canInst.setMatrixAt(idx, dummy.matrix);
        canInst.setColorAt(idx, palette[(row + col) % palette.length]!);
        idx++;
      }
    }
  }
  canInst.instanceMatrix.needsUpdate = true;
  if (canInst.instanceColor) canInst.instanceColor.needsUpdate = true;
  scene.add(canInst);

  // 5. Exterior: Wet Asphalt PBR, Detailed Fuel Pumps, Bollards, Price Sign, Utility Poles, Trees
  const asphaltPbr = createWetAsphaltPbr();
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 34),
    new THREE.MeshStandardMaterial({
      map: asphaltPbr.map,
      bumpMap: asphaltPbr.bumpMap,
      bumpScale: 0.02,
      roughnessMap: asphaltPbr.roughnessMap,
      roughness: 0.85,
      metalness: 0.25,
    }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.02, -16);
  scene.add(road);

  const island = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 0.18, 1.8),
    new THREE.MeshStandardMaterial({ color: '#585c63', roughness: 0.85 }),
  );
  island.position.set(0, 0.07, -13.5);
  scene.add(island);
  fps.addObstacle(-4.2, 4.2, -14.4, -12.6);

  // Yellow safety bollards + detailed pumps with hoses & digital displays
  const bollardMat = new THREE.MeshStandardMaterial({ color: '#e6b822', roughness: 0.4 });
  for (const [bx, bz] of [[-4.0, -12.5], [4.0, -12.5], [-4.0, -14.5], [4.0, -14.5]] as const) {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 10), bollardMat);
    bol.position.set(bx, 0.45, bz);
    scene.add(bol);
  }

  const pumpMat = new THREE.MeshStandardMaterial({ color: '#a8332c', roughness: 0.42 });
  const hoseMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.8 });
  for (const px of [-2.2, 2.2]) {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.55), pumpMat);
    pump.position.set(px, 0.88, -13.5);
    const dial = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.34),
      new THREE.MeshBasicMaterial({ color: '#b8ffcf' }),
    );
    dial.position.set(px, 1.25, -13.21);
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 6, 12, Math.PI), hoseMat);
    hose.position.set(px + 0.36, 0.95, -13.5);
    hose.rotation.z = -Math.PI / 2;
    scene.add(pump, dial, hose);
  }

  const canopyRoof = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 0.48, 4.6),
    new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.5 }),
  );
  canopyRoof.position.set(0, 4.9, -13.5);
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 1.15),
    new THREE.MeshBasicMaterial({ map: createSignTexture('GAS-N-GO', '#1e2738', '#ffb85c') }),
  );
  signMesh.position.set(0, 4.9, -11.18);
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#c4cad4', metalness: 0.4 });
  for (const px of [-4.2, 4.2]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.8, 10), pillarMat);
    pillar.position.set(px, 2.45, -13.5);
    scene.add(pillar);
  }
  scene.add(canopyRoof, signMesh);

  // Roadside Price Sign + Utility Poles + Distant Tree Silhouettes
  const pricePost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 8), pillarMat);
  pricePost.position.set(-11.5, 2.2, -16.5);
  const priceBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 1.5, 0.2),
    new THREE.MeshBasicMaterial({
      map: createSignTexture('GAS-N-GO', '#17202e', '#ffb85c', 'REG $3.19  PREM $3.69'),
    }),
  );
  priceBoard.position.set(-11.5, 3.8, -16.5);
  scene.add(pricePost, priceBoard);

  const poleMat = new THREE.MeshStandardMaterial({ color: '#3b2e24', roughness: 0.9 });
  for (const ux of [-18, 18]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 8.5, 8), poleMat);
    pole.position.set(ux, 4.25, -21);
    scene.add(pole);
  }

  const treeMat = new THREE.MeshStandardMaterial({ color: '#0d1412', roughness: 0.95 });
  for (const [tx, tz] of [[-16, -25], [-10, -27], [12, -26], [19, -24]] as const) {
    const tree = new THREE.Mesh(new THREE.ConeGeometry(2.2, 7.5, 7), treeMat);
    tree.position.set(tx, 3.7, tz);
    scene.add(tree);
  }

  // Ambient parked SUV at far right lot
  const parkedCar = createModernCar('suv', '#2e3c4f');
  parkedCar.headlight.intensity = 0;
  parkedCar.group.position.set(7.2, 0, -9.8);
  parkedCar.group.rotation.y = Math.PI * 0.5;
  scene.add(parkedCar.group);
  fps.addObstacle(6.1, 8.3, -12.3, -7.3);

  // Active Customer Car
  const carParkingSpot = { x: -2.6, z: -9.6 };
  let activeCar: { group: THREE.Group; headlight: THREE.SpotLight } | null = null;
  let carState: 'none' | 'driving_in' | 'parked' | 'driving_out' = 'none';
  let carX = -30;

  const startCarDriveIn = (variant: CarVariant, color: string): void => {
    if (activeCar) scene.remove(activeCar.group);
    activeCar = createModernCar(variant, color);
    carX = -28;
    activeCar.group.position.set(carX, 0, carParkingSpot.z);
    scene.add(activeCar.group);
    carState = 'driving_in';
  };

  const startCarDriveOut = (): void => {
    if (!activeCar) return;
    activeCar.headlight.intensity = 4.5;
    carState = 'driving_out';
  };

  // 6. True 3D World-Space Falling Rain + Ground Splash Rings
  const rainCount = 380;
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * 38;
    const y = Math.random() * 10;
    const z = -6.4 - Math.random() * 20;
    rainPositions[i * 6] = x;
    rainPositions[i * 6 + 1] = y;
    rainPositions[i * 6 + 2] = z;
    rainPositions[i * 6 + 3] = x - 0.1;
    rainPositions[i * 6 + 4] = y - 0.48;
    rainPositions[i * 6 + 5] = z;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainLines = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: '#9bc4e8', transparent: true, opacity: 0.5 }),
  );
  scene.add(rainLines);

  const splashCount = 48;
  const splashGeo = new THREE.RingGeometry(0.06, 0.11, 12);
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({
    color: '#8ab4d8',
    transparent: true,
    opacity: 0.35,
  });
  const splashInst = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
  const splashSeeds: { x: number; z: number; phase: number }[] = [];
  for (let i = 0; i < splashCount; i++) {
    splashSeeds.push({
      x: (Math.random() - 0.5) * 26,
      z: -6.8 - Math.random() * 14,
      phase: Math.random(),
    });
  }
  scene.add(splashInst);

  const camLurker = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 1.4, 6, 10),
    new THREE.MeshBasicMaterial({ color: '#080a0e' }),
  );
  camLurker.position.set(-3.2, 1.0, -12.5);
  camLurker.layers.set(1);
  camLurker.visible = false;
  scene.add(camLurker);

  const makeCctvCam = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): THREE.PerspectiveCamera => {
    const c = new THREE.PerspectiveCamera(64, 4 / 3, 0.1, 70);
    c.position.set(px, py, pz);
    c.lookAt(lx, ly, lz);
    c.layers.enable(1);
    return c;
  };

  const cctvCameras: CctvCameraInfo[] = [
    { id: 0, label: 'CAM 1: PUMP ISLAND / LOT', camera: makeCctvCam(-6.2, 3.2, -6.2, 0, 1.0, -12.5) },
    { id: 1, label: 'CAM 2: FRONT DOOR', camera: makeCctvCam(-3.2, 3.1, -2.5, 0, 1.2, -6.0) },
    { id: 2, label: 'CAM 3: COUNTER / AISLE', camera: makeCctvCam(4.2, 3.2, 3.6, 0, 1.2, 0.5) },
    { id: 3, label: 'CAM 4: BACK ALLEY / SIDE', camera: makeCctvCam(7.2, 3.2, -6.2, 2.0, 1.1, -15.0) },
  ];

  let doorSwingTimer = 0;
  let cctvThrottle = 0;

  const triggerDoorSwing = (): void => {
    doorSwingTimer = 2.4;
  };

  const setRenderTargetDisplaysVisible = (visible: boolean): void => {
    for (let i = 0; i < renderTargetDisplayMeshes.length; i++) {
      renderTargetDisplayMeshes[i]!.visible = visible;
    }
  };

  const update = (
    dt: number,
    elapsed: number,
    weather: 'rain' | 'clear',
    powerOutage: boolean,
    customer: CustomerProfile | null,
    onCarParked: () => void,
    onCarLeft: () => void,
  ): void => {
    // Blinking CCTV LEDs
    const ledOn = Math.sin(elapsed * 4.5) > 0;
    for (const m of camLedMats) m.color.set(ledOn ? '#ff2b2b' : '#3a0808');

    if (powerOutage) {
      const flicker = Math.sin(elapsed * 37) > 0.88 ? 0.65 : 0.0;
      for (const fl of fluorLights) fl.intensity = flicker;
      tubeMat.emissiveIntensity = flicker > 0 ? 0.6 : 0.05;
    } else {
      for (const fl of fluorLights) fl.intensity = 2.5;
      tubeMat.emissiveIntensity = 1.6;
    }

    if (doorSwingTimer > 0) {
      doorSwingTimer = Math.max(0, doorSwingTimer - dt);
      const openFactor = Math.sin((doorSwingTimer / 2.4) * Math.PI);
      doorPivot.rotation.y = openFactor * 1.15;
    } else {
      doorPivot.rotation.y = 0;
    }

    if (activeCar && carState === 'driving_in') {
      const dist = carParkingSpot.x - carX;
      const speed = Math.max(2.5, Math.min(11.0, dist * 0.9));
      carX += speed * dt;
      activeCar.group.position.x = carX;
      if (carX >= carParkingSpot.x - 0.05) {
        carX = carParkingSpot.x;
        activeCar.group.position.x = carX;
        activeCar.headlight.intensity = 0.4;
        carState = 'parked';
        onCarParked();
      }
    } else if (activeCar && carState === 'driving_out') {
      carX += 11.5 * dt;
      activeCar.group.position.x = carX;
      if (carX >= 32) {
        carState = 'none';
        scene.remove(activeCar.group);
        activeCar = null;
        onCarLeft();
      }
    }

    rainLines.visible = weather === 'rain';
    splashInst.visible = weather === 'rain';
    if (weather === 'rain') {
      const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        let y = attr.getY(i * 2) - dt * 21;
        let x = attr.getX(i * 2) - dt * 3.8;
        if (y < 0) {
          y = 10;
          x = (Math.random() - 0.5) * 38;
        }
        const z = attr.getZ(i * 2);
        attr.setXYZ(i * 2, x, y, z);
        attr.setXYZ(i * 2 + 1, x - 0.1, y - 0.48, z);
      }
      attr.needsUpdate = true;

      for (let i = 0; i < splashCount; i++) {
        const s = splashSeeds[i]!;
        const p = (elapsed * 2.4 + s.phase) % 1;
        dummy.position.set(s.x, 0.015, s.z);
        dummy.scale.setScalar(0.5 + p * 1.8);
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;
    }

    camLurker.visible = customer?.tells.some((t) => t.id === 'cam_silhouette_shift') ?? false;
    cctvThrottle += dt;
  };

  const renderPhysicalMonitorsAndMirror = (
    renderer: THREE.WebGLRenderer,
    customerGroup: THREE.Group,
    customer: CustomerProfile | null,
  ): void => {
    if (cctvThrottle < 0.08) return;
    cctvThrottle = 0;

    const prevTarget = renderer.getRenderTarget();

    // Hide ALL render-target display meshes to prevent WebGL feedback-loop warnings!
    setRenderTargetDisplaysVisible(false);

    renderer.setRenderTarget(rtA);
    renderer.render(scene, cctvCameras[2]!.camera);
    renderer.setRenderTarget(rtB);
    renderer.render(scene, cctvCameras[0]!.camera);

    const prevCustVis = customerGroup.visible;
    const mirrorMissing = customer?.tells.some((t) => t.id === 'mirror_anomaly') ?? false;
    if (mirrorMissing) customerGroup.visible = false;
    renderer.setRenderTarget(mirrorRT);
    renderer.render(scene, mirrorCam);
    customerGroup.visible = prevCustVis;

    setRenderTargetDisplaysVisible(true);
    renderer.setRenderTarget(prevTarget);
  };

  const renderCctvModalFeed = (
    renderer: THREE.WebGLRenderer,
    camIndex: number,
    outCanvas: HTMLCanvasElement,
    dateLabel: string,
    clockLabel: string,
    customer: CustomerProfile | null,
    elapsed: number,
  ): void => {
    const camInfo = cctvCameras[camIndex] ?? cctvCameras[0]!;
    const prevTarget = renderer.getRenderTarget();

    setRenderTargetDisplaysVisible(false);
    renderer.setRenderTarget(modalRT);
    renderer.render(scene, camInfo.camera);
    renderer.readRenderTargetPixels(modalRT, 0, 0, 320, 240, pixelBuf);
    setRenderTargetDisplaysVisible(true);
    renderer.setRenderTarget(prevTarget);

    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(320, 240);
    const dst = imgData.data;

    const hasStatic = customer?.tells.some((t) => t.id === 'cam_static_distortion') ?? false;

    for (let y = 0; y < 240; y++) {
      const srcY = 239 - y;
      const tear =
        hasStatic && Math.sin(y * 0.25 + elapsed * 24) > 0.72
          ? Math.floor(Math.sin(elapsed * 55 + y) * 18)
          : 0;
      const scanDark = y % 3 === 0 ? 0.74 : 1.0;

      for (let x = 0; x < 320; x++) {
        const sx = Math.max(0, Math.min(319, x + tear));
        const sIdx = (srcY * 320 + sx) * 4;
        const dIdx = (y * 320 + x) * 4;

        const lum =
          (pixelBuf[sIdx]! * 0.299 + pixelBuf[sIdx + 1]! * 0.587 + pixelBuf[sIdx + 2]! * 0.114) *
          scanDark;
        const noise = hasStatic ? (Math.random() - 0.5) * 48 : (Math.random() - 0.5) * 10;
        const v = Math.max(0, Math.min(255, lum + noise));

        dst[dIdx] = v * 0.8;
        dst[dIdx + 1] = v * 1.04;
        dst[dIdx + 2] = v * 0.85;
        dst[dIdx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    ctx.fillStyle = '#c8f7d4';
    ctx.font = 'bold 12px Courier New, monospace';
    ctx.fillText(camInfo.label, 10, 20);
    ctx.fillText(`${dateLabel} · ${clockLabel}`, 10, 228);
    ctx.fillStyle = '#ff5959';
    ctx.fillText('● LIVE', 260, 20);
  };

  return {
    interactables,
    cctvCameras,
    carParkingSpot,
    triggerDoorSwing,
    startCarDriveIn,
    startCarDriveOut,
    update,
    renderPhysicalMonitorsAndMirror,
    renderCctvModalFeed,
  };
}
