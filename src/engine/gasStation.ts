import * as THREE from 'three';
import type { CustomerRig } from './customerRig.js';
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

export interface CarSlotState {
  spot: { x: number; z: number };
  car: {
    group: THREE.Group;
    headlight: THREE.SpotLight;
    doorPivot: THREE.Group;
    driverFig: THREE.Group;
    hasDriver: boolean;
    doorOpenAngle: number;
    targetDoorAngle: number;
  } | null;
  state: 'none' | 'driving_in' | 'at_pump' | 'parked' | 'driving_out';
  x: number;
  isPumping?: boolean;
  pumpTimer?: number;
  onParked?: () => void;
  onLeft?: () => void;
}

export interface GasStationScene {
  interactables: THREE.Object3D[];
  cctvCameras: CctvCameraInfo[];
  carSpots: { x: number; z: number }[];
  triggerDoorSwing: () => void;
  triggerBathroomDoorSwing: () => void;
  setCarDriverVisible: (slot: number, visible: boolean) => void;
  setCarDoorOpen: (slot: number, open: boolean) => void;
  startCarDriveIn: (
    slot: number,
    variant: CarVariant,
    color: string,
    takesGas: boolean,
    onParked: () => void,
  ) => void;
  startCarDriveOut: (slot: number, onLeft: () => void) => void;
  update: (
    dt: number,
    elapsed: number,
    weather: 'rain' | 'clear',
    powerOutage: boolean,
    monsterProximity: boolean,
    anyCamShiftMonster: boolean,
  ) => void;
  renderPhysicalMonitorsAndMirrors: (
    renderer: THREE.WebGLRenderer,
    rigs: readonly CustomerRig[],
  ) => void;
  renderCctvModalFeed: (
    renderer: THREE.WebGLRenderer,
    camIndex: number,
    outCanvas: HTMLCanvasElement,
    dateLabel: string,
    clockLabel: string,
    anyStaticMonster: boolean,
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
): {
  group: THREE.Group;
  headlight: THREE.SpotLight;
  doorPivot: THREE.Group;
  driverFig: THREE.Group;
  hasDriver: boolean;
  doorOpenAngle: number;
  targetDoorAngle: number;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.22,
    metalness: 0.6,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0e1622',
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.42, // Clear enough to clearly see the driver sitting inside!
    transmission: 0.5,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#171a20', roughness: 0.65 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: '#dce2ec', metalness: 0.88, roughness: 0.2 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#b52828', roughness: 0.35 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: '#22252a', roughness: 0.85 });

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

  // Interior: Dashboard, Steering wheel, and Dual Ergonomic Front Bucket Seats
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 1.48), interiorMat);
  dash.position.set(cabin.position.x + cabinLen * 0.28, 0.94, 0);
  const steeringCol = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8), trimMat);
  steeringCol.rotation.z = -0.58;
  steeringCol.position.set(cabin.position.x + cabinLen * 0.16, 0.96, 0.38);
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 8, 16), trimMat);
  steeringWheel.rotation.y = Math.PI / 2;
  steeringWheel.rotation.x = 0.58;
  steeringWheel.position.copy(steeringCol.position);
  group.add(dash, steeringCol, steeringWheel);

  for (const sz of [-0.4, 0.4]) {
    const seatBottom = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.48), interiorMat);
    seatBottom.position.set(cabin.position.x - cabinLen * 0.08, 0.62, sz);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.46), interiorMat);
    seatBack.position.set(cabin.position.x - cabinLen * 0.32, 0.96, sz);
    seatBack.rotation.z = -0.16;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.28), interiorMat);
    headrest.position.set(cabin.position.x - cabinLen * 0.38, 1.32, sz);
    group.add(seatBottom, seatBack, headrest);
  }

  // Seated Driver Figure (realistically proportioned inside the cabin: torso, arms gripping wheel, head)
  const driverFig = new THREE.Group();
  const driverMat = new THREE.MeshStandardMaterial({ color: '#384355', roughness: 0.8 });
  const driverHeadMat = new THREE.MeshStandardMaterial({ color: '#cf9e7e', roughness: 0.6 });
  const driverHairMat = new THREE.MeshStandardMaterial({ color: '#241b14', roughness: 0.9 });
  
  // Torso seated back against the cushion
  const dTorso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.38), driverMat);
  dTorso.position.set(0, 0.96, 0);
  dTorso.rotation.z = -0.16;
  
  // Neck and Head with hair
  const dNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), driverHeadMat);
  dNeck.position.set(-0.04, 1.25, 0);
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), driverHeadMat);
  dHead.scale.set(0.92, 1.05, 0.95);
  dHead.position.set(-0.04, 1.36, 0);
  const dHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    driverHairMat,
  );
  dHair.position.set(-0.04, 1.38, -0.01);

  // Both Arms gripping the steering wheel naturally
  const dArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 8), driverMat);
  dArmL.position.set(0.16, 1.04, 0.14);
  dArmL.rotation.set(-0.25, 0, -Math.PI / 4);
  const dArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 8), driverMat);
  dArmR.position.set(0.16, 1.04, -0.14);
  dArmR.rotation.set(0.25, 0, -Math.PI / 4);

  driverFig.add(dTorso, dNeck, dHead, dHair, dArmL, dArmR);
  driverFig.position.set(cabin.position.x - cabinLen * 0.08, 0, 0.4);
  group.add(driverFig);

  // Front Windshield & Rear Window
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, cabinH * 0.92, 1.54), glassMat);
  windshield.position.set(cabin.position.x + cabinLen * 0.48, cabin.position.y, 0);
  windshield.rotation.z = 0.38;
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, cabinH * 0.88, 1.54), glassMat);
  rearGlass.position.set(cabin.position.x - cabinLen * 0.48, cabin.position.y, 0);
  rearGlass.rotation.z = -0.32;
  group.add(windshield, rearGlass);

  // Both Side Windows (clearly transparent so you can see inside from either side)
  const sideGlassRight = new THREE.Mesh(new THREE.BoxGeometry(cabinLen * 0.76, cabinH * 0.72, 0.04), glassMat);
  sideGlassRight.position.set(cabin.position.x, cabin.position.y + 0.04, -0.83);
  group.add(sideGlassRight);

  // Realistic Opening Driver Door Pivot (hinged at front pillar)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(cabin.position.x + cabinLen * 0.24, 0.54, 0.83);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(cabinLen * 0.58, bodyH + cabinH * 0.75, 0.06), bodyMat);
  doorPanel.position.set(-cabinLen * 0.29, (bodyH + cabinH * 0.75) * 0.35, 0);
  const doorWindow = new THREE.Mesh(new THREE.BoxGeometry(cabinLen * 0.52, cabinH * 0.68, 0.04), glassMat);
  doorWindow.position.set(-cabinLen * 0.29, cabinH * 0.7, 0);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.05), trimMat);
  doorHandle.position.set(-cabinLen * 0.48, 0.36, 0.04);
  doorPivot.add(doorPanel, doorWindow, doorHandle);
  group.add(doorPivot);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 1.35), trimMat);
  grille.position.set(bodyLen * 0.5 + 0.01, 0.48, 0);
  group.add(grille);

  for (const mz of [-0.98, 0.98]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.16), bodyMat);
    mirror.position.set(cabin.position.x + cabinLen * 0.35, 0.92, mz);
    group.add(mirror);
  }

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

  return {
    group,
    headlight,
    doorPivot,
    driverFig,
    hasDriver: true,
    doorOpenAngle: 0,
    targetDoorAngle: 0,
  };
}

export function buildGasStationScene(
  scene: THREE.Scene,
  fps: FpsController,
): GasStationScene {
  const interactables: THREE.Object3D[] = [];
  const renderTargetDisplayMeshes: THREE.Object3D[] = [];

  // 1. Bright Natural Layered Lighting + CCTV IR Fill
  const hemi = new THREE.HemisphereLight('#c4d8f5', '#3d352b', 0.95);
  scene.add(hemi);

  const cctvIrLight = new THREE.AmbientLight('#d4ffe6', 0);
  scene.add(cctvIrLight);

  const moonLight = new THREE.DirectionalLight('#7a97c9', 0.68);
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

  const bathLight = new THREE.PointLight('#e8f2ff', 1.6, 8, 1.5);
  bathLight.position.set(2.3, 3.2, 9.2);
  scene.add(bathLight);

  const storageLight = new THREE.PointLight('#ffe0b2', 1.4, 8, 1.5);
  storageLight.position.set(6.3, 3.2, 9.2);
  scene.add(storageLight);

  const coolerLight = new THREE.PointLight('#9fe8ff', 1.8, 10, 1.4);
  coolerLight.position.set(6.5, 1.9, -1.0);
  scene.add(coolerLight);

  const counterLamp = new THREE.PointLight('#ffd29c', 2.6, 10, 1.3);
  counterLamp.position.set(-0.5, 2.1, 2.7);
  counterLamp.castShadow = true;
  scene.add(counterLamp);

  const canopyLight = new THREE.PointLight('#ffbe78', 5.8, 38, 1.2);
  canopyLight.position.set(0, 4.6, -13.5);
  scene.add(canopyLight);

  const lotLight = new THREE.PointLight('#9fb8e0', 2.8, 30, 1.3);
  lotLight.position.set(-8, 5.2, -9.5);
  scene.add(lotLight);

  // 2. Main Store + Back Rooms (Bathroom + Storage)
  const floorPbr = createFloorPbr();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorPbr.map,
    bumpMap: floorPbr.bumpMap,
    bumpScale: 0.015,
    roughnessMap: floorPbr.roughnessMap,
    roughness: 0.9,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 18.2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 3.1);
  floor.receiveShadow = true;
  scene.add(floor);

  const ceilPbr = createCeilingTilePbr();
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 18.2),
    new THREE.MeshStandardMaterial({
      map: ceilPbr.map,
      bumpMap: ceilPbr.bumpMap,
      bumpScale: 0.012,
      roughnessMap: ceilPbr.roughnessMap,
      roughness: 0.9,
    }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 3.6, 3.1);
  scene.add(ceiling);

  const fixtureMat = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.5 });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e6f2ff',
    emissiveIntensity: 1.6,
  });
  for (const [fx, fz] of [...fluorCoords, [2.3, 9.2], [6.3, 9.2]] as [number, number][]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.42), fixtureMat);
    housing.position.set(fx, 3.55, fz);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.04, 0.28), tubeMat);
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

  const addWall = (cx: number, cz: number, w: number, d: number, h = 3.6): void => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    m.position.set(cx, h * 0.5, cz);
    m.receiveShadow = true;
    scene.add(m);
    fps.addObstacle(cx - w * 0.5, cx + w * 0.5, cz - d * 0.5, cz + d * 0.5);
  };

  // Outer store walls
  addWall(-8.0, 3.0, 0.24, 18.2); // Left wall
  addWall(8.0, 3.0, 0.24, 18.2);  // Right wall
  addWall(0, 12.1, 16.2, 0.24);   // Far back wall

  // Partition wall at z = 6.5 with doorways to Bathroom (x: 2.8..4.2) & Storage (x: 5.4..6.8)
  addWall(-2.6, 6.5, 10.8, 0.22); // x: [-8.0, 2.8]
  addWall(4.8, 6.5, 1.2, 0.22);   // x: [4.2, 5.4]
  addWall(7.4, 6.5, 1.2, 0.22);   // x: [6.8, 8.0]
  // Divider between Bathroom & Storage (x = 4.6, z: [6.5, 12.1])
  addWall(4.6, 9.3, 0.2, 5.6);
  // Left wall of Bathroom (x = 0.0, z: [6.5, 12.1])
  addWall(0.0, 9.3, 0.2, 5.6);

  // Storefront Glass & Colliders (doorway open at x: [-0.85, 0.85])
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#a8c6e0',
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    metalness: 0.05,
  });
  const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(7.15, 3.3), glassMat);
  leftGlass.position.set(-4.42, 1.75, -6.0);
  const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(7.15, 3.3), glassMat);
  rightGlass.position.set(4.42, 1.75, -6.0);
  scene.add(leftGlass, rightGlass);
  fps.addObstacle(-8.0, -0.85, -6.12, -5.88);
  fps.addObstacle(0.85, 8.0, -6.12, -5.88);

  // Neon OPEN & BEER Window Signs + Promo Posters + Missing-Person Bulletin Board
  const openSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.45),
    new THREE.MeshBasicMaterial({ map: createSignTexture('OPEN 24H', '#120810', '#ff4d6d') }),
  );
  openSign.position.set(-2.2, 2.15, -5.88);
  const beerSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.45),
    new THREE.MeshBasicMaterial({ map: createSignTexture('ICE COLD', '#0a1424', '#5ce1e6') }),
  );
  beerSign.position.set(2.2, 2.15, -5.88);
  const bulletin = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.9, 0.06),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('MISSING', '#6e5233', '#f4efe6', 'HARLAN COUNTY'),
    }),
  );
  bulletin.position.set(-5.2, 1.75, 6.35);
  scene.add(openSign, beerSign, bulletin);

  // Swinging Front Glass Door
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.85, 0, -6.0);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 2.55), glassMat);
  doorGlass.position.set(0.83, 1.3, 0);
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 2.6, 0.08),
    new THREE.MeshStandardMaterial({ color: '#c4cad4', metalness: 0.65 }),
  );
  doorFrame.position.set(1.66, 1.3, 0);
  const pushBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.06, 0.08),
    new THREE.MeshStandardMaterial({ color: '#d0d6e0', metalness: 0.85, roughness: 0.2 }),
  );
  pushBar.position.set(0.83, 1.12, 0.04);
  doorPivot.add(doorGlass, doorFrame, pushBar);
  scene.add(doorPivot);

  // Swinging Bathroom Door
  const bathDoorPivot = new THREE.Group();
  bathDoorPivot.position.set(2.8, 0, 6.5);
  const bathDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 2.4, 0.06),
    new THREE.MeshStandardMaterial({ color: '#6b533b', roughness: 0.65 }),
  );
  bathDoor.position.set(0.66, 1.2, 0);
  bathDoorPivot.add(bathDoor);
  scene.add(bathDoorPivot);

  const mullionMat = new THREE.MeshStandardMaterial({ color: '#b4bcc8', metalness: 0.65, roughness: 0.3 });
  for (const mx of [-7.9, -4.3, -0.85, 0.85, 4.3, 7.9]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.6, 0.12), mullionMat);
    mullion.position.set(mx, 1.8, -6.0);
    scene.add(mullion);
  }

  // 3. Customer Bathroom Props (x: 0.2..4.4, z: 6.7..11.9)
  const porcelainMat = new THREE.MeshStandardMaterial({ color: '#eef2f5', roughness: 0.2 });
  const toiletBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.42, 12), porcelainMat);
  toiletBase.position.set(0.85, 0.21, 11.1);
  const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.45, 0.22), porcelainMat);
  toiletTank.position.set(0.85, 0.62, 11.45);
  const sinkPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.78, 10), porcelainMat);
  sinkPedestal.position.set(0.55, 0.39, 8.6);
  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.56), porcelainMat);
  sinkBasin.position.set(0.55, 0.84, 8.6);
  scene.add(toiletBase, toiletTank, sinkPedestal, sinkBasin);
  fps.addObstacle(0.2, 1.2, 10.7, 11.7);
  fps.addObstacle(0.2, 0.9, 8.2, 9.0);

  // Live Bathroom Wall Mirror (uses mirrorRT texture, no feedback loop!)
  const mirrorRT = new THREE.WebGLRenderTarget(256, 256);
  const mirrorCam = new THREE.PerspectiveCamera(78, 1, 0.2, 30);
  mirrorCam.position.set(0, 3.08, -2.35);
  mirrorCam.lookAt(0, 1.1, 1.5);

  const bathMirrorRT = new THREE.WebGLRenderTarget(192, 192);
  const bathMirrorCam = new THREE.PerspectiveCamera(72, 1, 0.2, 12);
  bathMirrorCam.position.set(0.22, 1.5, 8.6);
  bathMirrorCam.lookAt(2.5, 1.35, 8.6);

  const bathMirrorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.9),
    new THREE.MeshStandardMaterial({ map: bathMirrorRT.texture, roughness: 0.1, metalness: 0.35 }),
  );
  bathMirrorMesh.position.set(0.14, 1.55, 8.6);
  bathMirrorMesh.rotation.y = Math.PI / 2;
  scene.add(bathMirrorMesh);
  renderTargetDisplayMeshes.push(bathMirrorMesh);

  // 4. Back Storage Room Props (x: 4.8..7.8, z: 6.7..11.9) + Interactive Breaker Panel
  const rackMat = new THREE.MeshStandardMaterial({ color: '#4c525e', metalness: 0.6, roughness: 0.45 });
  const boxMat = new THREE.MeshStandardMaterial({ color: '#9c7850', roughness: 0.85 });
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 3.4), rackMat);
  rack.position.set(7.45, 1.1, 9.6);
  const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.65), boxMat);
  crateA.position.set(7.4, 2.4, 9.0);
  const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.65), boxMat);
  crateB.position.set(7.4, 2.4, 10.2);
  const mopBucket = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.34, 0.42),
    new THREE.MeshStandardMaterial({ color: '#e6b822', roughness: 0.4 }),
  );
  mopBucket.position.set(5.2, 0.17, 11.2);
  scene.add(rack, crateA, crateB, mopBucket);
  fps.addObstacle(7.0, 7.9, 7.8, 11.4);

  const breakerGroup = new THREE.Group();
  breakerGroup.userData.interactId = 'breaker';
  const breakerBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.65, 0.14),
    new THREE.MeshStandardMaterial({ color: '#3b4048', metalness: 0.6, roughness: 0.4 }),
  );
  breakerBox.position.set(5.4, 1.55, 11.9);
  const breakerLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#3aff7a' }),
  );
  breakerLed.position.set(5.52, 1.75, 11.82);
  breakerGroup.add(breakerBox, breakerLed);
  scene.add(breakerGroup);
  interactables.push(breakerGroup);

  // 5. Counter, Roller Grill, Props, CRTs, Mirror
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

  // Glowing Roller Grill / Hot-Dog Warmer
  const grillBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.14, 0.42),
    new THREE.MeshStandardMaterial({ color: '#b4bcc8', metalness: 0.75, roughness: 0.25 }),
  );
  grillBase.position.set(1.9, 1.08, 2.65);
  const grillGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.06, 0.34),
    new THREE.MeshBasicMaterial({ color: '#ff944d' }),
  );
  grillGlow.position.set(1.9, 1.18, 2.65);
  scene.add(grillBase, grillGlow);

  // Coffee station & trash bin
  const coffeeStation = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.85, 0.65),
    new THREE.MeshStandardMaterial({ color: '#2b2e35', metalness: 0.45, roughness: 0.4 }),
  );
  coffeeStation.position.set(-6.5, 1.4, 5.85);
  const coffeeCounter = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.96, 0.85), woodMat);
  coffeeCounter.position.set(-6.5, 0.48, 5.85);
  scene.add(coffeeStation, coffeeCounter);
  fps.addObstacle(-7.25, -5.75, 5.35, 6.35);

  const registerGroup = new THREE.Group();
  registerGroup.userData.interactId = 'register';
  const regMetal = new THREE.MeshStandardMaterial({ color: '#7a808a', metalness: 0.55, roughness: 0.4 });
  const regDrawer = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.4), regMetal);
  regDrawer.position.set(0.75, 1.06, 2.65);
  const regUpper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.28), regMetal);
  regUpper.position.set(0.75, 1.21, 2.61);
  const regDisplay = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.07, 0.04),
    new THREE.MeshBasicMaterial({ color: '#3aff7a' }),
  );
  regDisplay.position.set(0.75, 1.34, 2.58);
  registerGroup.add(regDrawer, regUpper, regDisplay);
  scene.add(registerGroup);
  interactables.push(registerGroup);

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

  // 6. Shopping Aisles & Coolers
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

  // 7. Outdoor Props: Ice Chest, Soda Vending Machine, Trash Bin, Attendant Car, Lot
  const iceChest = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.0, 0.85),
    new THREE.MeshStandardMaterial({ color: '#dbe8f5', roughness: 0.4 }),
  );
  iceChest.position.set(-3.2, 0.5, -6.55);
  const vending = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.0, 0.85),
    new THREE.MeshStandardMaterial({ color: '#a82c2c', emissive: '#ff6644', emissiveIntensity: 0.25 }),
  );
  vending.position.set(3.4, 1.0, -6.55);
  const outdoorTrash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.24, 0.85, 10),
    new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.7 }),
  );
  outdoorTrash.position.set(-1.6, 0.42, -6.55);

  // Large Dumpster in back-left lot
  const dumpsterMat = new THREE.MeshStandardMaterial({ color: '#274338', roughness: 0.7 });
  const dumpster = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 1.5), dumpsterMat);
  dumpster.position.set(-12.8, 0.7, -5.5);
  dumpster.castShadow = true;
  scene.add(iceChest, vending, outdoorTrash, dumpster);
  fps.addObstacle(-4.0, -2.4, -7.0, -6.1);
  fps.addObstacle(2.8, 4.0, -7.0, -6.1);
  fps.addObstacle(-1.9, -1.3, -6.9, -6.2);
  fps.addObstacle(-14.2, -11.4, -6.4, -4.6);

  const asphaltPbr = createWetAsphaltPbr();
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 48),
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
  road.position.set(0, -0.02, -18);
  scene.add(road);

  // Painted Parking Stall Lines
  const lineMat = new THREE.MeshBasicMaterial({ color: '#d9c879', opacity: 0.75, transparent: true });
  for (const lx of [-9.2, -6.2, -3.2, 0.2, 3.2]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 4.2), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(lx, 0.01, -9.6);
    scene.add(line);
  }

  // Exterior Lot Light Poles
  const poleMat = new THREE.MeshStandardMaterial({ color: '#3a414e', metalness: 0.7, roughness: 0.3 });
  const lotLightFixtureMat = new THREE.MeshBasicMaterial({ color: '#fff3d1' });
  for (const lpx of [-14.5, 14.5]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6.2, 10), poleMat);
    pole.position.set(lpx, 3.1, -15.5);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.12), poleMat);
    arm.position.set(lpx > 0 ? lpx - 0.6 : lpx + 0.6, 6.15, -15.5);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.3), lotLightFixtureMat);
    lamp.position.set(lpx > 0 ? lpx - 1.2 : lpx + 1.2, 6.1, -15.5);
    scene.add(pole, arm, lamp);
    fps.addObstacle(lpx - 0.3, lpx + 0.3, -15.8, -15.2);
  }

  const island = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 0.18, 1.8),
    new THREE.MeshStandardMaterial({ color: '#585c63', roughness: 0.85 }),
  );
  island.position.set(0, 0.07, -13.5);
  scene.add(island);
  fps.addObstacle(-4.2, 4.2, -14.4, -12.6);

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

  // Attendant's Parked Car
  const attendantCar = createModernCar('sedan', '#2b3648');
  attendantCar.headlight.intensity = 0;
  attendantCar.group.position.set(10.8, 0, -4.0);
  attendantCar.group.rotation.y = Math.PI * 0.5;
  scene.add(attendantCar.group);
  fps.addObstacle(9.7, 11.9, -6.5, -1.5);

  // 8. 3 Concurrent Customer Car Slots + Gas Pump Queuing Simulation
  const carSpots = [
    { x: -4.4, z: -9.6 },
    { x: 1.8, z: -9.6 },
    { x: -10.2, z: -9.2 },
  ];
  const carSlots: CarSlotState[] = carSpots.map((spot) => ({
    spot,
    car: null,
    state: 'none',
    x: -36,
  }));

  const setCarDriverVisible = (slot: number, visible: boolean): void => {
    const cs = carSlots[slot];
    if (cs && cs.car) {
      cs.car.driverFig.visible = visible;
      cs.car.hasDriver = visible;
    }
  };

  const setCarDoorOpen = (slot: number, open: boolean): void => {
    const cs = carSlots[slot];
    if (cs && cs.car) {
      cs.car.targetDoorAngle = open ? 0.95 : 0;
    }
  };

  const startCarDriveIn = (
    slot: number,
    variant: CarVariant,
    color: string,
    takesGas: boolean,
    onParked: () => void,
  ): void => {
    const cs = carSlots[slot];
    if (!cs) return;
    if (cs.car) scene.remove(cs.car.group);
    cs.car = createModernCar(variant, color);
    cs.x = -38 - slot * 9;
    cs.car.group.position.set(cs.x, 0, takesGas ? -13.5 : cs.spot.z);
    scene.add(cs.car.group);
    cs.isPumping = takesGas;
    cs.pumpTimer = takesGas ? 3.5 : 0;
    cs.state = takesGas ? 'at_pump' : 'driving_in';
    cs.onParked = onParked;
  };

  const startCarDriveOut = (slot: number, onLeft: () => void): void => {
    const cs = carSlots[slot];
    if (!cs || !cs.car) {
      onLeft();
      return;
    }
    cs.car.headlight.intensity = 4.5;
    cs.car.targetDoorAngle = 0;
    cs.state = 'driving_out';
    cs.onLeft = onLeft;
  };

  // 9. True 3D World-Space Rain + Splashes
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
  const splashInst = new THREE.InstancedMesh(
    splashGeo,
    new THREE.MeshBasicMaterial({ color: '#8ab4d8', transparent: true, opacity: 0.35 }),
    splashCount,
  );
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

  // 10. 5 Well-Lit CCTV Cameras
  const makeCctvCam = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): THREE.PerspectiveCamera => {
    const c = new THREE.PerspectiveCamera(64, 4 / 3, 0.1, 70);
    c.position.set(px, py, pz);
    c.lookAt(lx, ly, lz);
    c.layers.enable(1);
    return c;
  };

  const cctvCameras: CctvCameraInfo[] = [
    { id: 0, label: 'CAM 1: PUMP ISLAND / LOT', camera: makeCctvCam(-6.2, 3.2, -6.2, 0, 1.0, -12.5) },
    { id: 1, label: 'CAM 2: DOOR / AISLES', camera: makeCctvCam(-3.5, 3.2, 1.5, -1.0, 1.1, -5.5) },
    { id: 2, label: 'CAM 3: COUNTER', camera: makeCctvCam(4.2, 3.2, 3.8, 0, 1.2, 1.2) },
    { id: 3, label: 'CAM 4: BATHROOM', camera: makeCctvCam(4.2, 3.2, 6.9, 1.0, 1.0, 10.5) },
    { id: 4, label: 'CAM 5: STORAGE / LOT', camera: makeCctvCam(7.6, 3.2, 6.9, 5.6, 1.1, 10.8) },
  ];

  let doorSwingTimer = 0;
  let bathDoorTimer = 0;
  let cctvThrottle = 0;

  const triggerDoorSwing = (): void => {
    doorSwingTimer = 2.4;
  };
  const triggerBathroomDoorSwing = (): void => {
    bathDoorTimer = 2.4;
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
    monsterProximity: boolean,
    anyCamShiftMonster: boolean,
  ): void => {
    if (powerOutage) {
      const flicker = Math.sin(elapsed * 37) > 0.88 ? 0.65 : 0.0;
      for (const fl of fluorLights) fl.intensity = flicker;
      tubeMat.emissiveIntensity = flicker > 0 ? 0.6 : 0.05;
      (breakerLed.material as THREE.MeshBasicMaterial).color.set('#ff3a3a');
    } else if (monsterProximity && Math.sin(elapsed * 43) > 0.78) {
      // Spooky light flicker when player is near a monster
      for (const fl of fluorLights) fl.intensity = 1.1;
      tubeMat.emissiveIntensity = 0.75;
    } else {
      for (const fl of fluorLights) fl.intensity = 2.5;
      tubeMat.emissiveIntensity = 1.6;
      (breakerLed.material as THREE.MeshBasicMaterial).color.set('#3aff7a');
    }

    // Subtle bathroom light flicker
    bathLight.intensity = Math.sin(elapsed * 29) > 0.94 ? 0.55 : 1.6;

    if (doorSwingTimer > 0) {
      doorSwingTimer = Math.max(0, doorSwingTimer - dt);
      doorPivot.rotation.y = Math.sin((doorSwingTimer / 2.4) * Math.PI) * 1.15;
    } else {
      doorPivot.rotation.y = 0;
    }

    if (bathDoorTimer > 0) {
      bathDoorTimer = Math.max(0, bathDoorTimer - dt);
      bathDoorPivot.rotation.y = Math.sin((bathDoorTimer / 2.4) * Math.PI) * 1.1;
    } else {
      bathDoorPivot.rotation.y = 0;
    }

    // Animate Cars with Collision Avoidance & Pump Fueling
    for (let i = 0; i < carSlots.length; i++) {
      const cs = carSlots[i]!;
      if (!cs.car) continue;

      // Smooth Car Door Rotation
      cs.car.doorOpenAngle += (cs.car.targetDoorAngle - cs.car.doorOpenAngle) * Math.min(1, dt * 6.0);
      cs.car.doorPivot.rotation.y = cs.car.doorOpenAngle;

      if (cs.state === 'at_pump') {
        // Vehicle driving up to the pump island to get gas
        const pumpTargetX = -2.2;
        let carAheadX = 999;
        for (let j = 0; j < carSlots.length; j++) {
          if (i !== j && carSlots[j]!.car && Math.abs(carSlots[j]!.car!.group.position.z - (-13.5)) < 1.5) {
            const ox = carSlots[j]!.x;
            if (ox > cs.x && ox < carAheadX) carAheadX = ox;
          }
        }

        const safeDist = carAheadX - cs.x;
        if (safeDist > 6.2 && cs.x < pumpTargetX) {
          const speed = Math.max(2.0, Math.min(8.0, (pumpTargetX - cs.x) * 0.8));
          cs.x += speed * dt;
          cs.car.group.position.x = cs.x;
        } else if (cs.x >= pumpTargetX - 0.1) {
          cs.x = pumpTargetX;
          cs.car.group.position.x = cs.x;
          // Fueling timer
          if (cs.pumpTimer && cs.pumpTimer > 0) {
            cs.pumpTimer -= dt;
          } else {
            // Done fueling! Transition to driving to parking spot
            cs.state = 'driving_in';
          }
        }
      } else if (cs.state === 'driving_in') {
        // Car moving toward parking stall with anti-collision spacing
        const targetX = cs.spot.x;
        const targetZ = cs.spot.z;

        // Smoothly steer from pump (z = -13.5) to parking stall (z = -9.6)
        const curZ = cs.car.group.position.z;
        const nextZ = curZ + (targetZ - curZ) * Math.min(1, dt * 3.0);
        cs.car.group.position.z = nextZ;

        // Look for any car ahead on the same trajectory
        let carAheadX = 999;
        for (let j = 0; j < carSlots.length; j++) {
          if (i !== j && carSlots[j]!.car) {
            const ox = carSlots[j]!.x;
            if (ox > cs.x && ox < carAheadX) {
              carAheadX = ox;
            }
          }
        }

        const safeDist = carAheadX - cs.x;
        const canMove = safeDist > 5.8; // Maintain safe following distance!

        if (canMove && cs.x < targetX) {
          const dist = targetX - cs.x;
          const speed = Math.max(2.2, Math.min(9.5, dist * 0.85));
          cs.x += speed * dt;
          cs.car.group.position.x = cs.x;
        }

        if (cs.x >= targetX - 0.08) {
          cs.x = targetX;
          cs.car.group.position.set(cs.x, 0, targetZ);
          cs.car.headlight.intensity = 0.4;
          cs.state = 'parked';
          // Open door so customer can exit naturally
          cs.car.targetDoorAngle = 0.95;
          const cb = cs.onParked;
          cs.onParked = undefined;
          cb?.();
        }
      } else if (cs.state === 'driving_out') {
        // Look for any car ahead exiting
        let carAheadX = 999;
        for (let j = 0; j < carSlots.length; j++) {
          if (i !== j && carSlots[j]!.car && carSlots[j]!.state === 'driving_out') {
            const ox = carSlots[j]!.x;
            if (ox > cs.x && ox < carAheadX) carAheadX = ox;
          }
        }
        const safeDist = carAheadX - cs.x;
        const speed = safeDist < 5.8 ? 3.0 : 11.5;
        cs.x += speed * dt;
        cs.car.group.position.x = cs.x;
        if (cs.x >= 34) {
          cs.state = 'none';
          scene.remove(cs.car.group);
          cs.car = null;
          const cb = cs.onLeft;
          cs.onLeft = undefined;
          cb?.();
        }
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

    camLurker.visible = anyCamShiftMonster;
    cctvThrottle += dt;
  };

  const renderPhysicalMonitorsAndMirrors = (
    renderer: THREE.WebGLRenderer,
    rigs: readonly CustomerRig[],
  ): void => {
    if (cctvThrottle < 0.08) return;
    cctvThrottle = 0;

    const prevTarget = renderer.getRenderTarget();
    setRenderTargetDisplaysVisible(false);

    // Boost IR lighting during offscreen CCTV passes so feeds are crisp & bright
    cctvIrLight.intensity = 1.55;
    renderer.setRenderTarget(rtA);
    renderer.render(scene, cctvCameras[2]!.camera);
    renderer.setRenderTarget(rtB);
    renderer.render(scene, cctvCameras[0]!.camera);
    cctvIrLight.intensity = 0;

    // Hide any rig with mirror_anomaly during BOTH dome & bathroom mirror passes
    const savedVis = rigs.map((r) => {
      const vis = r.group.visible;
      if (r.hasMirrorAnomaly()) r.group.visible = false;
      return vis;
    });

    renderer.setRenderTarget(mirrorRT);
    renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(bathMirrorRT);
    renderer.render(scene, bathMirrorCam);

    rigs.forEach((r, i) => {
      r.group.visible = savedVis[i] ?? false;
    });

    setRenderTargetDisplaysVisible(true);
    renderer.setRenderTarget(prevTarget);
  };

  const renderCctvModalFeed = (
    renderer: THREE.WebGLRenderer,
    camIndex: number,
    outCanvas: HTMLCanvasElement,
    dateLabel: string,
    clockLabel: string,
    anyStaticMonster: boolean,
    elapsed: number,
  ): void => {
    const camInfo = cctvCameras[camIndex] ?? cctvCameras[0]!;
    const prevTarget = renderer.getRenderTarget();

    setRenderTargetDisplaysVisible(false);
    cctvIrLight.intensity = 1.75;
    renderer.setRenderTarget(modalRT);
    renderer.render(scene, camInfo.camera);
    renderer.readRenderTargetPixels(modalRT, 0, 0, 320, 240, pixelBuf);
    cctvIrLight.intensity = 0;
    setRenderTargetDisplaysVisible(true);
    renderer.setRenderTarget(prevTarget);

    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(320, 240);
    const dst = imgData.data;

    for (let y = 0; y < 240; y++) {
      const srcY = 239 - y;
      const tear =
        anyStaticMonster && Math.sin(y * 0.25 + elapsed * 24) > 0.72
          ? Math.floor(Math.sin(elapsed * 55 + y) * 18)
          : 0;
      const scanDark = y % 3 === 0 ? 0.78 : 1.0;

      for (let x = 0; x < 320; x++) {
        const sx = Math.max(0, Math.min(319, x + tear));
        const sIdx = (srcY * 320 + sx) * 4;
        const dIdx = (y * 320 + x) * 4;

        const lum =
          (pixelBuf[sIdx]! * 0.299 + pixelBuf[sIdx + 1]! * 0.587 + pixelBuf[sIdx + 2]! * 0.114) *
          scanDark;
        const noise = anyStaticMonster ? (Math.random() - 0.5) * 42 : (Math.random() - 0.5) * 8;
        const v = Math.max(0, Math.min(255, lum + noise));

        dst[dIdx] = v * 0.84;
        dst[dIdx + 1] = v * 1.06;
        dst[dIdx + 2] = v * 0.88;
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
    carSpots,
    triggerDoorSwing,
    triggerBathroomDoorSwing,
    setCarDriverVisible,
    setCarDoorOpen,
    startCarDriveIn,
    startCarDriveOut,
    update,
    renderPhysicalMonitorsAndMirrors,
    renderCctvModalFeed,
  };
}
