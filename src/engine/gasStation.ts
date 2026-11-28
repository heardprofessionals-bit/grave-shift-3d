import * as THREE from 'three';
import type { CustomerRig } from './customerRig.js';
import type { FpsController, ObstacleBox } from './fpsController.js';
import {
  createCarGlassMaterial,
  createCarInteriorDashMaterial,
  createCarSeatFabricMaterial,
  createCeilingTilePbr,
  createCinderblockPbr,
  createFloorPbr,
  createFuelPriceSignPbr,
  createOilStainedConcretePbr,
  createWeatheredBrickPbr,
  createWetAsphaltPbr,
  createWoodCounterPbr,
} from './proceduralMaterials.js';

export interface CctvCameraInfo {
  id: number;
  label: string;
  camera: THREE.PerspectiveCamera;
}

export type CarVariant = 'sedan' | 'suv' | 'pickup' | 'ev';

export interface CarWaypoint {
  x: number;
  z: number;
}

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
  z: number;
  yaw: number;
  speed: number;
  waypoints: CarWaypoint[];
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

interface CarSharedMats {
  glassMat: THREE.MeshPhysicalMaterial;
  trimMat: THREE.MeshStandardMaterial;
  alloyMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  interiorMat: THREE.MeshStandardMaterial;
  consoleMat: THREE.MeshStandardMaterial;
  ledHeadMat: THREE.MeshBasicMaterial;
  taillightMat: THREE.MeshBasicMaterial;
  clusterMat: THREE.MeshBasicMaterial;
  driverMat: THREE.MeshStandardMaterial;
  driverPantsMat: THREE.MeshStandardMaterial;
  driverHeadMat: THREE.MeshStandardMaterial;
  driverHairMat: THREE.MeshStandardMaterial;
}

function disposeCarGroup(group: THREE.Group, sharedMats: Set<THREE.Material>): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !sharedMats.has(m)) m.dispose();
      }
    }
  });
}

function createModernCar(
  variant: CarVariant,
  paintColor: string,
  mats: CarSharedMats,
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
    metalness: 0.62,
  });
  const {
    glassMat,
    trimMat,
    alloyMat,
    caliperMat,
    interiorMat,
    consoleMat,
    ledHeadMat,
    taillightMat,
    clusterMat,
    driverMat,
    driverPantsMat,
    driverHeadMat,
    driverHairMat,
  } = mats;

  const bodyLen = variant === 'pickup' ? 5.2 : variant === 'suv' ? 4.75 : 4.55;
  const halfW = 0.94;
  const floorY = variant === 'suv' || variant === 'pickup' ? 0.44 : 0.34;
  const beltH = variant === 'suv' || variant === 'pickup' ? 0.50 : 0.46;
  const beltY = floorY + beltH;
  const cabinLen = variant === 'pickup' ? 1.95 : variant === 'suv' ? 2.85 : 2.38;
  const cabinCx = variant === 'pickup' ? 0.35 : -0.12;
  const cabinFrontX = cabinCx + cabinLen * 0.5;
  const cabinBackX = cabinCx - cabinLen * 0.5;
  const cabinGlassH = variant === 'suv' ? 0.62 : variant === 'pickup' ? 0.60 : 0.54;
  const roofY = beltY + cabinGlassH;

  // Hollow lower body: floorpan, front hood/engine bay, rear trunk/bed, and side sills
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(bodyLen - 0.1, 0.08, halfW * 2 - 0.04), trimMat);
  floorPan.position.set(0, floorY - 0.04, 0);
  floorPan.castShadow = true;
  group.add(floorPan);

  const frontLen = Math.max(0.8, bodyLen * 0.5 - cabinFrontX);
  const frontBay = new THREE.Mesh(new THREE.BoxGeometry(frontLen, beltH, halfW * 2), bodyMat);
  frontBay.position.set(cabinFrontX + frontLen * 0.5, floorY + beltH * 0.5, 0);
  frontBay.castShadow = true;
  group.add(frontBay);

  const rearLen = Math.max(0.6, cabinBackX - -bodyLen * 0.5);
  if (variant === 'pickup') {
    // Open pickup bed walls + floor
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(rearLen, 0.12, halfW * 2), trimMat);
    bedFloor.position.set(-bodyLen * 0.5 + rearLen * 0.5, floorY + 0.08, 0);
    const bedLeft = new THREE.Mesh(new THREE.BoxGeometry(rearLen, beltH, 0.1), bodyMat);
    bedLeft.position.set(bedFloor.position.x, floorY + beltH * 0.5, halfW - 0.05);
    const bedRight = new THREE.Mesh(new THREE.BoxGeometry(rearLen, beltH, 0.1), bodyMat);
    bedRight.position.set(bedFloor.position.x, floorY + beltH * 0.5, -(halfW - 0.05));
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(0.1, beltH, halfW * 2), bodyMat);
    tailgate.position.set(-bodyLen * 0.5 + 0.05, floorY + beltH * 0.5, 0);
    group.add(bedFloor, bedLeft, bedRight, tailgate);
  } else {
    const rearBay = new THREE.Mesh(new THREE.BoxGeometry(rearLen, beltH, halfW * 2), bodyMat);
    rearBay.position.set(-bodyLen * 0.5 + rearLen * 0.5, floorY + beltH * 0.5, 0);
    rearBay.castShadow = true;
    group.add(rearBay);
  }

  // Right (passenger) side lower door skin + rocker sills on both sides
  const rightSideLower = new THREE.Mesh(new THREE.BoxGeometry(cabinLen, beltH, 0.08), bodyMat);
  rightSideLower.position.set(cabinCx, floorY + beltH * 0.5, -(halfW - 0.04));
  const leftSill = new THREE.Mesh(new THREE.BoxGeometry(cabinLen, 0.12, 0.1), trimMat);
  leftSill.position.set(cabinCx, floorY + 0.04, halfW - 0.05);
  group.add(rightSideLower, leftSill);

  // Rear left quarter panel behind driver door (for sedan/suv/ev)
  const doorLen = Math.min(1.22, cabinLen * 0.56);
  const rearQuarterLen = cabinLen - doorLen;
  if (rearQuarterLen > 0.15) {
    const rearQuarter = new THREE.Mesh(new THREE.BoxGeometry(rearQuarterLen, beltH, 0.08), bodyMat);
    rearQuarter.position.set(cabinBackX + rearQuarterLen * 0.5, floorY + beltH * 0.5, halfW - 0.04);
    group.add(rearQuarter);
  }

  // Hollow Greenhouse: Roof + A/B/C Pillars (no solid box blocking the interior!)
  const roofTopLen = cabinLen * 0.72;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(roofTopLen, 0.06, 1.56), bodyMat);
  roof.position.set(cabinCx - cabinLen * 0.04, roofY, 0);
  roof.castShadow = true;
  group.add(roof);

  const aTopX = cabinCx - cabinLen * 0.04 + roofTopLen * 0.5;
  const aBotX = cabinFrontX;
  const aDx = aBotX - aTopX;
  const aLen = Math.hypot(aDx, cabinGlassH);
  const aTilt = Math.atan2(aDx, cabinGlassH);

  const cTopX = cabinCx - cabinLen * 0.04 - roofTopLen * 0.5;
  const cBotX = cabinBackX;
  const cDx = cTopX - cBotX;
  const cLen = Math.hypot(cDx, cabinGlassH);
  const cTilt = -Math.atan2(cDx, cabinGlassH);

  for (const pz of [-0.74, 0.74]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, aLen, 0.065), trimMat);
    aPillar.position.set((aTopX + aBotX) * 0.5, (beltY + roofY) * 0.5, pz);
    aPillar.rotation.z = -aTilt;

    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, cLen, 0.07), bodyMat);
    cPillar.position.set((cTopX + cBotX) * 0.5, (beltY + roofY) * 0.5, pz);
    cPillar.rotation.z = -cTilt;

    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, cabinGlassH, 0.05), trimMat);
    bPillar.position.set(cabinFrontX - doorLen, beltY + cabinGlassH * 0.5, pz > 0 ? 0.78 : -0.78);
    group.add(aPillar, cPillar, bPillar);
  }

  // Interior: Dashboard, Center Console, Steering Wheel, and Dual Ergonomic Bucket Seats
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 1.52), consoleMat);
  dash.position.set(cabinFrontX - 0.24, beltY - 0.14, 0);
  const clusterGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.24), clusterMat);
  clusterGlow.rotation.y = -Math.PI / 2;
  clusterGlow.position.set(cabinFrontX - 0.455, beltY - 0.08, 0.38);

  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(cabinLen * 0.65, 0.24, 0.24), consoleMat);
  centerConsole.position.set(cabinCx + 0.05, floorY + 0.12, 0);

  const wheelPos = new THREE.Vector3(cabinFrontX - 0.48, beltY - 0.02, 0.38);
  const steeringCol = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.28, 8), trimMat);
  steeringCol.rotation.z = -0.62;
  steeringCol.position.set(wheelPos.x + 0.08, wheelPos.y - 0.04, wheelPos.z);
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.022, 8, 16), trimMat);
  steeringWheel.rotation.y = Math.PI / 2;
  steeringWheel.rotation.x = 0.52;
  steeringWheel.position.copy(wheelPos);
  group.add(dash, clusterGlow, centerConsole, steeringCol, steeringWheel);

  const seatTopY = floorY + 0.22;
  const seatBaseX = cabinFrontX - 0.92;
  for (const sz of [-0.38, 0.38]) {
    const seatBottom = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.12, 0.46), interiorMat);
    seatBottom.position.set(seatBaseX + 0.14, seatTopY - 0.06, sz);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.44), interiorMat);
    seatBack.position.set(seatBaseX - 0.12, seatTopY + 0.24, sz);
    seatBack.rotation.z = 0.22; // Reclined backward naturally
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.24), interiorMat);
    headrest.position.set(seatBaseX - 0.20, seatTopY + 0.58, sz);
    group.add(seatBottom, seatBack, headrest);
  }

  // Seated Driver Figure (ergonomically fitted to seat, footwell, steering wheel, and roof clearance)
  const driverFig = new THREE.Group();

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.32), driverPantsMat);
  pelvis.position.set(0, seatTopY + 0.05, 0);

  // Thighs on seat cushion + calves angling down into footwell under dashboard
  for (const lz of [-0.09, 0.09]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.30, 4, 8), driverPantsMat);
    thigh.rotation.z = Math.PI / 2 - 0.08;
    thigh.position.set(0.18, seatTopY + 0.07, lz);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.30, 4, 8), driverPantsMat);
    calf.rotation.z = -0.32;
    calf.position.set(0.40, floorY + 0.15, lz);
    driverFig.add(thigh, calf);
  }

  // Reclined torso + shoulders
  const dTorso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.36), driverMat);
  dTorso.position.set(-0.04, seatTopY + 0.29, 0);
  dTorso.rotation.z = 0.20;
  const dShoulders = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.42), driverMat);
  dShoulders.position.set(-0.08, seatTopY + 0.48, 0);

  // Neck, head & hair with realistic roof clearance
  const dNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.09, 8), driverHeadMat);
  dNeck.position.set(-0.08, seatTopY + 0.56, 0);
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), driverHeadMat);
  dHead.scale.set(0.95, 1.05, 0.92);
  dHead.position.set(-0.07, seatTopY + 0.67, 0);
  const dHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.116, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    driverHairMat,
  );
  dHair.position.set(-0.07, seatTopY + 0.685, 0);

  // Arms reaching from shoulders directly to 9 & 3 o'clock on the steering wheel
  const targetWheelRelX = wheelPos.x - seatBaseX;
  const targetWheelRelY = wheelPos.y;
  for (const side of [-1, 1] as const) {
    const shPos = new THREE.Vector3(-0.06, seatTopY + 0.47, side * 0.18);
    const handPos = new THREE.Vector3(targetWheelRelX, targetWheelRelY + 0.02, side * 0.125);
    const armVec = handPos.clone().sub(shPos);
    const armLen = armVec.length();
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, Math.max(0.1, armLen - 0.08), 4, 8), driverMat);
    arm.position.copy(shPos).addScaledVector(armVec, 0.5);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), armVec.normalize());
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), driverHeadMat);
    hand.position.copy(handPos);
    driverFig.add(arm, hand);
  }

  driverFig.add(pelvis, dTorso, dShoulders, dNeck, dHead, dHair);
  driverFig.position.set(seatBaseX, 0, 0.38);
  group.add(driverFig);

  // Clear Front Windshield, Rear Glass & Right-Side Windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.04, aLen * 0.96, 1.48), glassMat);
  windshield.position.set((aTopX + aBotX) * 0.5, (beltY + roofY) * 0.5, 0);
  windshield.rotation.z = -aTilt;

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, cLen * 0.94, 1.48), glassMat);
  rearGlass.position.set((cTopX + cBotX) * 0.5, (beltY + roofY) * 0.5, 0);
  rearGlass.rotation.z = -cTilt;

  const sideGlassRight = new THREE.Mesh(
    new THREE.BoxGeometry(cabinLen * 0.78, cabinGlassH * 0.88, 0.03),
    glassMat,
  );
  sideGlassRight.position.set(cabinCx - 0.04, beltY + cabinGlassH * 0.48, -0.80);

  if (rearQuarterLen > 0.25) {
    const leftRearGlass = new THREE.Mesh(
      new THREE.BoxGeometry(rearQuarterLen * 0.75, cabinGlassH * 0.84, 0.03),
      glassMat,
    );
    leftRearGlass.position.set(cabinBackX + rearQuarterLen * 0.5, beltY + cabinGlassH * 0.48, 0.80);
    group.add(leftRearGlass);
  }
  group.add(windshield, rearGlass, sideGlassRight);

  // Realistic Opening Driver Door Pivot (hinged cleanly at A-pillar, no fender clipping)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(cabinFrontX - 0.02, floorY, halfW + 0.01);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(doorLen - 0.04, beltH, 0.07), bodyMat);
  doorPanel.position.set(-doorLen * 0.5, beltH * 0.5, -0.035);
  const doorInnerCard = new THREE.Mesh(new THREE.BoxGeometry(doorLen - 0.1, beltH - 0.06, 0.03), interiorMat);
  doorInnerCard.position.set(-doorLen * 0.5, beltH * 0.5, -0.075);
  const doorWindow = new THREE.Mesh(
    new THREE.BoxGeometry(doorLen - 0.16, cabinGlassH * 0.86, 0.03),
    glassMat,
  );
  doorWindow.position.set(-doorLen * 0.5, beltH + cabinGlassH * 0.44, -0.05);
  const doorTopFrame = new THREE.Mesh(new THREE.BoxGeometry(doorLen - 0.08, 0.04, 0.05), trimMat);
  doorTopFrame.position.set(-doorLen * 0.5, beltH + cabinGlassH * 0.88, -0.05);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.04), trimMat);
  doorHandle.position.set(-doorLen * 0.82, beltH * 0.76, 0.01);
  doorPivot.add(doorPanel, doorInnerCard, doorWindow, doorTopFrame, doorHandle);
  group.add(doorPivot);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 1.35), trimMat);
  grille.position.set(bodyLen * 0.5 + 0.01, floorY + 0.22, 0);
  group.add(grille);

  for (const mz of [-1.0, 1.0]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.16), bodyMat);
    mirror.position.set(cabinFrontX - 0.06, beltY + 0.06, mz);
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

  for (const hz of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.38), ledHeadMat);
    hl.position.set(bodyLen * 0.5 + 0.01, floorY + 0.30, hz);
    group.add(hl);
  }

  const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 1.68), taillightMat);
  taillight.position.set(-bodyLen * 0.5 - 0.01, floorY + 0.34, 0);
  group.add(taillight);

  const headlight = new THREE.SpotLight('#eef7ff', 4.5, 28, Math.PI / 5, 0.5);
  headlight.position.set(bodyLen * 0.5 + 0.1, floorY + 0.32, 0);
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
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 65;
  moonLight.shadow.camera.left = -22;
  moonLight.shadow.camera.right = 22;
  moonLight.shadow.camera.top = 22;
  moonLight.shadow.camera.bottom = -22;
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

  // Swinging Double Front Glass Doors (no mullion clipping)
  const doorFrameMat = new THREE.MeshStandardMaterial({ color: '#c4cad4', metalness: 0.65, roughness: 0.3 });
  const pushBarMat = new THREE.MeshStandardMaterial({ color: '#d0d6e0', metalness: 0.85, roughness: 0.2 });

  const makeStoreDoorLeaf = (side: 1 | -1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * -0.85, 0, -6.0);
    const leafW = 0.82;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.1, 2.3), glassMat);
    g.position.set(side * leafW * 0.5, 1.3, 0);
    const outerStile = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.55, 0.06), doorFrameMat);
    outerStile.position.set(side * (leafW - 0.03), 1.275, 0);
    const hingeStile = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.55, 0.06), doorFrameMat);
    hingeStile.position.set(side * 0.03, 1.275, 0);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.12, 0.06), doorFrameMat);
    topRail.position.set(side * leafW * 0.5, 2.49, 0);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.18, 0.06), doorFrameMat);
    botRail.position.set(side * leafW * 0.5, 0.09, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.16, 0.05, 0.07), pushBarMat);
    bar.position.set(side * leafW * 0.5, 1.08, 0.045);
    pivot.add(g, outerStile, hingeStile, topRail, botRail, bar);
    scene.add(pivot);
    return pivot;
  };
  const doorPivot = makeStoreDoorLeaf(1);
  const doorPivotRight = makeStoreDoorLeaf(-1);

  // Door Frames + Swinging Bathroom Door + Ajar Storage Utility Door
  const jambMat = new THREE.MeshStandardMaterial({ color: '#383d46', roughness: 0.6 });
  for (const [dx1, dx2] of [[2.8, 4.2], [5.4, 6.8]] as const) {
    const jL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.48, 0.26), jambMat);
    jL.position.set(dx1, 1.24, 6.5);
    const jR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.48, 0.26), jambMat);
    jR.position.set(dx2, 1.24, 6.5);
    const jTop = new THREE.Mesh(new THREE.BoxGeometry(dx2 - dx1 + 0.08, 0.08, 0.26), jambMat);
    jTop.position.set((dx1 + dx2) * 0.5, 2.48, 6.5);
    scene.add(jL, jR, jTop);
  }

  const bathDoorPivot = new THREE.Group();
  bathDoorPivot.position.set(2.83, 0, 6.52);
  const bathDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 2.4, 0.055),
    new THREE.MeshStandardMaterial({ color: '#6b533b', roughness: 0.65 }),
  );
  bathDoor.position.set(0.66, 1.2, 0);
  const bathKick = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.22, 0.065), doorFrameMat);
  bathKick.position.set(0.66, 0.12, 0);
  const bathHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.12), pushBarMat);
  bathHandle.position.set(1.18, 1.02, 0);
  const bathSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.16),
    new THREE.MeshBasicMaterial({ map: createSignTexture('RESTROOM', '#1e2738', '#f2f5f8') }),
  );
  bathSign.position.set(0.66, 1.68, -0.032);
  bathSign.rotation.y = Math.PI;
  bathDoorPivot.add(bathDoor, bathKick, bathHandle, bathSign);
  scene.add(bathDoorPivot);

  const storageDoorPivot = new THREE.Group();
  storageDoorPivot.position.set(5.43, 0, 6.52);
  storageDoorPivot.rotation.y = 0; // Closed by default; swings open when pushed
  const storageDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 2.4, 0.055),
    new THREE.MeshStandardMaterial({ color: '#4c525e', metalness: 0.45, roughness: 0.5 }),
  );
  storageDoor.position.set(0.66, 1.2, 0);
  const storageSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.18),
    new THREE.MeshBasicMaterial({ map: createSignTexture('EMPLOYEES ONLY', '#5a1616', '#ffd9d9') }),
  );
  storageSign.position.set(0.66, 1.65, -0.032);
  storageSign.rotation.y = Math.PI;
  storageDoorPivot.add(storageDoor, storageSign);
  scene.add(storageDoorPivot);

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

  // 7. Outdoor Props: Sidewalk Apron, Ice Chest, Vending, Brick Dumpster Enclosure, Lot, Fuel Island
  const oilConcretePbr = createOilStainedConcretePbr();
  const oilConcreteMat = new THREE.MeshStandardMaterial({
    map: oilConcretePbr.map,
    bumpMap: oilConcretePbr.bumpMap,
    bumpScale: 0.02,
    roughnessMap: oilConcretePbr.roughnessMap,
    roughness: 0.88,
  });
  const brickPbr = createWeatheredBrickPbr();
  const brickMat = new THREE.MeshStandardMaterial({
    map: brickPbr.map,
    bumpMap: brickPbr.bumpMap,
    bumpScale: 0.025,
    roughnessMap: brickPbr.roughnessMap,
    roughness: 0.9,
  });
  const yellowCurbMat = new THREE.MeshStandardMaterial({ color: '#e6b822', roughness: 0.45 });

  // Raised Sidewalk Apron along storefront (z = -7.25 to -6.0)
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.08, 1.3), oilConcreteMat);
  sidewalk.position.set(0, 0.04, -6.65);
  sidewalk.receiveShadow = true;
  const sidewalkCurbLeft = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.09, 0.1), yellowCurbMat);
  sidewalkCurbLeft.position.set(-4.6, 0.045, -7.28);
  const sidewalkCurbRight = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.09, 0.1), yellowCurbMat);
  sidewalkCurbRight.position.set(4.6, 0.045, -7.28);
  scene.add(sidewalk, sidewalkCurbLeft, sidewalkCurbRight);

  const iceChest = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.0, 0.85),
    new THREE.MeshStandardMaterial({ color: '#dbe8f5', roughness: 0.4 }),
  );
  iceChest.position.set(-3.2, 0.54, -6.55);
  const vending = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.0, 0.85),
    new THREE.MeshStandardMaterial({ color: '#a82c2c', emissive: '#ff6644', emissiveIntensity: 0.25 }),
  );
  vending.position.set(3.4, 1.04, -6.55);
  const outdoorTrash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.24, 0.85, 10),
    new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.7 }),
  );
  outdoorTrash.position.set(-1.6, 0.46, -6.55);

  // Dumpster with angled lid + 3-sided weathered brick enclosure in back-left lot
  const dumpsterMat = new THREE.MeshStandardMaterial({ color: '#274338', roughness: 0.7 });
  const dumpster = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 1.5), dumpsterMat);
  dumpster.position.set(-12.8, 0.68, -5.5);
  dumpster.castShadow = true;
  const dumpsterLid = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.08, 1.56), new THREE.MeshStandardMaterial({ color: '#1b2026', roughness: 0.8 }));
  dumpsterLid.position.set(-12.8, 1.38, -5.5);
  dumpsterLid.rotation.x = 0.06;
  const encBack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.9, 0.2), brickMat);
  encBack.position.set(-12.8, 0.95, -4.45);
  const encLeft = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.9, 2.2), brickMat);
  encLeft.position.set(-14.3, 0.95, -5.5);
  const encRight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.9, 2.2), brickMat);
  encRight.position.set(-11.3, 0.95, -5.5);
  scene.add(iceChest, vending, outdoorTrash, dumpster, dumpsterLid, encBack, encLeft, encRight);
  fps.addObstacle(-4.0, -2.4, -7.0, -6.1);
  fps.addObstacle(2.8, 4.0, -7.0, -6.1);
  fps.addObstacle(-1.9, -1.3, -6.9, -6.2);
  fps.addObstacle(-14.45, -11.15, -6.65, -4.35);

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
  road.receiveShadow = true;
  scene.add(road);

  // Parallel Parking Stalls + Concrete Wheel Stops aligned with carSpots
  const lineMat = new THREE.MeshBasicMaterial({ color: '#d9c879', opacity: 0.78, transparent: true });
  const wheelStopMat = new THREE.MeshStandardMaterial({ color: '#787e87', roughness: 0.85 });
  for (const sx of [-10.6, -4.4, 1.8]) {
    for (const dz of [-1.25, 1.25]) {
      const hLine = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.1), lineMat);
      hLine.rotation.x = -Math.PI / 2;
      hLine.position.set(sx, 0.01, -9.6 + dz);
      scene.add(hLine);
    }
    for (const dx of [-2.8, 2.8]) {
      const vLine = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 2.5), lineMat);
      vLine.rotation.x = -Math.PI / 2;
      vLine.position.set(sx + dx, 0.01, -9.6);
      scene.add(vLine);
    }
    const stop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 1.7), wheelStopMat);
    stop.position.set(sx + 2.35, 0.07, -9.6);
    scene.add(stop);
  }

  // Rural Route 9 Highway Markings (dashed yellow center + white fog lines)
  const fogLineMat = new THREE.MeshBasicMaterial({ color: '#d8dee6', opacity: 0.55, transparent: true });
  const fogNear = new THREE.Mesh(new THREE.PlaneGeometry(80, 0.14), fogLineMat);
  fogNear.rotation.x = -Math.PI / 2;
  fogNear.position.set(0, 0.01, -18.5);
  scene.add(fogNear);
  for (let hx = -36; hx <= 36; hx += 6) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.14), lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(hx, 0.01, -22.5);
    scene.add(dash);
  }

  // Wooden Perimeter Guardrails + Distant Appalachian Tree Line Silhouettes
  const guardrailMat = new THREE.MeshStandardMaterial({ color: '#4d3e30', roughness: 0.9 });
  for (const gx of [-15.5, 15.5]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 8.5), guardrailMat);
    rail.position.set(gx, 0.65, -9.5);
    scene.add(rail);
    for (const gz of [-13.2, -9.5, -5.8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.22), guardrailMat);
      post.position.set(gx, 0.425, gz);
      scene.add(post);
    }
  }
  const treeMat = new THREE.MeshStandardMaterial({ color: '#0c1412', roughness: 0.95 });
  for (let tx = -34; tx <= 34; tx += 4.5) {
    const h = 4.5 + ((Math.abs(tx * 17) % 7) * 0.6);
    const tree = new THREE.Mesh(new THREE.ConeGeometry(1.8, h, 7), treeMat);
    tree.position.set(tx, h * 0.5, -31 - (Math.abs(tx) % 3));
    scene.add(tree);
  }

  // Exterior Lot Light Poles with Concrete Plinths
  const poleMat = new THREE.MeshStandardMaterial({ color: '#3a414e', metalness: 0.7, roughness: 0.3 });
  const lotLightFixtureMat = new THREE.MeshBasicMaterial({ color: '#fff3d1' });
  for (const lpx of [-14.5, 14.5]) {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.6, 10), wheelStopMat);
    plinth.position.set(lpx, 0.3, -15.5);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 6.2, 10), poleMat);
    pole.position.set(lpx, 3.2, -15.5);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.12), poleMat);
    arm.position.set(lpx > 0 ? lpx - 0.6 : lpx + 0.6, 6.25, -15.5);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.32), lotLightFixtureMat);
    lamp.position.set(lpx > 0 ? lpx - 1.2 : lpx + 1.2, 6.2, -15.5);
    scene.add(plinth, pole, arm, lamp);
    fps.addObstacle(lpx - 0.35, lpx + 0.35, -15.85, -15.15);
  }

  // Pump Island with Oil-Stained Concrete, Safety Curb, Bollards & Detailed 2026 Dispensers
  const island = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.18, 1.9), oilConcreteMat);
  island.position.set(0, 0.08, -13.5);
  island.receiveShadow = true;
  const islandTrim = new THREE.Mesh(new THREE.BoxGeometry(8.66, 0.06, 1.96), yellowCurbMat);
  islandTrim.position.set(0, 0.15, -13.5);
  scene.add(island, islandTrim);
  fps.addObstacle(-4.35, 4.35, -14.5, -12.5);

  for (const [bx, bz] of [[-4.05, -12.55], [4.05, -12.55], [-4.05, -14.45], [4.05, -14.45], [0, -12.55], [0, -14.45]] as const) {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.92, 10), yellowCurbMat);
    bol.position.set(bx, 0.46, bz);
    scene.add(bol);
  }

  const pumpMat = new THREE.MeshStandardMaterial({ color: '#a8332c', roughness: 0.4 });
  const pumpHeaderMat = new THREE.MeshStandardMaterial({ color: '#1c2432', roughness: 0.45 });
  const hoseMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.8 });
  const lcdMat = new THREE.MeshBasicMaterial({ color: '#b8ffcf' });
  const pumpValanceMat = new THREE.MeshBasicMaterial({ color: '#ffb85c' });
  for (const px of [-2.2, 2.2]) {
    const pumpBase = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.62), poleMat);
    pumpBase.position.set(px, 0.28, -13.5);
    const pumpBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.25, 0.54), pumpMat);
    pumpBody.position.set(px, 1.02, -13.5);
    const pumpTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.32, 0.62), pumpHeaderMat);
    pumpTop.position.set(px, 1.8, -13.5);
    const valance = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.16), pumpValanceMat);
    valance.position.set(px, 1.8, -13.18);
    const dialFront = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.34), lcdMat);
    dialFront.position.set(px, 1.28, -13.22);
    const dialBack = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.34), lcdMat);
    dialBack.position.set(px, 1.28, -13.78);
    dialBack.rotation.y = Math.PI;
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 12, Math.PI), hoseMat);
    hose.position.set(px + 0.38, 1.05, -13.5);
    hose.rotation.z = -Math.PI / 2;
    scene.add(pumpBase, pumpBody, pumpTop, valance, dialFront, dialBack, hose);
  }

  const canopyRoof = new THREE.Mesh(
    new THREE.BoxGeometry(11.8, 0.52, 4.8),
    new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.5 }),
  );
  canopyRoof.position.set(0, 4.9, -13.5);
  const canopyFascia = new THREE.Mesh(
    new THREE.BoxGeometry(11.86, 0.14, 4.86),
    new THREE.MeshStandardMaterial({ color: '#a8332c', roughness: 0.45 }),
  );
  canopyFascia.position.set(0, 4.72, -13.5);
  const ledDownMat = new THREE.MeshBasicMaterial({ color: '#ffebd0' });
  for (const lx of [-3.2, 0, 3.2]) {
    const ledPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), ledDownMat);
    ledPanel.rotation.x = Math.PI / 2;
    ledPanel.position.set(lx, 4.63, -13.5);
    scene.add(ledPanel);
  }
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 1.15),
    new THREE.MeshBasicMaterial({ map: createSignTexture('GAS-N-GO', '#1e2738', '#ffb85c') }),
  );
  signMesh.position.set(0, 4.92, -11.08);
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#c4cad4', metalness: 0.4 });
  for (const px of [-4.2, 4.2]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.8, 10), pillarMat);
    pillar.position.set(px, 2.45, -13.5);
    scene.add(pillar);
  }
  scene.add(canopyRoof, canopyFascia, signMesh);

  const fuelPricePbr = createFuelPriceSignPbr();
  const pricePost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 8), pillarMat);
  pricePost.position.set(-11.5, 2.2, -16.5);
  const priceBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 1.6, 0.22),
    new THREE.MeshStandardMaterial({
      map: fuelPricePbr.map,
      bumpMap: fuelPricePbr.bumpMap,
      bumpScale: 0.015,
      roughnessMap: fuelPricePbr.roughnessMap,
      roughness: 0.55,
    }),
  );
  priceBoard.position.set(-11.5, 3.8, -16.5);
  scene.add(pricePost, priceBoard);

  const carSharedMats: CarSharedMats = {
    glassMat: createCarGlassMaterial(),
    trimMat: new THREE.MeshStandardMaterial({ color: '#171a20', roughness: 0.65 }),
    alloyMat: new THREE.MeshStandardMaterial({ color: '#dce2ec', metalness: 0.88, roughness: 0.2 }),
    caliperMat: new THREE.MeshStandardMaterial({ color: '#b52828', roughness: 0.35 }),
    interiorMat: createCarSeatFabricMaterial(),
    consoleMat: createCarInteriorDashMaterial(),
    ledHeadMat: new THREE.MeshBasicMaterial({ color: '#eef7ff' }),
    taillightMat: new THREE.MeshBasicMaterial({ color: '#ff2b2b' }),
    clusterMat: new THREE.MeshBasicMaterial({ color: '#7ad7ff' }),
    driverMat: new THREE.MeshStandardMaterial({ color: '#394659', roughness: 0.78 }),
    driverPantsMat: new THREE.MeshStandardMaterial({ color: '#242b38', roughness: 0.85 }),
    driverHeadMat: new THREE.MeshStandardMaterial({ color: '#cf9e7e', roughness: 0.58 }),
    driverHairMat: new THREE.MeshStandardMaterial({ color: '#241b14', roughness: 0.9 }),
  };
  const sharedCarMatSet = new Set<THREE.Material>(Object.values(carSharedMats));

  // Attendant's Parked Car
  const attendantCar = createModernCar('sedan', '#2b3648', carSharedMats);
  attendantCar.headlight.intensity = 0;
  attendantCar.group.position.set(10.8, 0, -4.0);
  attendantCar.group.rotation.y = Math.PI * 0.5;
  scene.add(attendantCar.group);
  fps.addObstacle(9.7, 11.9, -6.5, -1.5);

  // 8. 3 Concurrent Customer Car Slots + 2D Steering, Free Parking & Gas Pump AI
  const parkingCandidates = [
    { x: -4.4, z: -9.6 },
    { x: 1.8, z: -9.6 },
    { x: -10.6, z: -9.6 },
  ];
  const carSpots = parkingCandidates.map((p) => ({ x: p.x, z: p.z }));
  const carSlots: CarSlotState[] = carSpots.map((spot) => ({
    spot,
    car: null,
    state: 'none',
    x: -36,
    z: -16.8,
    yaw: 0,
    speed: 0,
    waypoints: [],
  }));

  const findFreeParkingSpot = (slot: number): { x: number; z: number } => {
    const preferred = parkingCandidates[slot] ?? parkingCandidates[0]!;
    const isSpotTaken = (cand: { x: number; z: number }): boolean =>
      carSlots.some(
        (other, idx) =>
          idx !== slot &&
          other.car !== null &&
          other.state !== 'driving_out' &&
          Math.hypot(other.spot.x - cand.x, other.spot.z - cand.z) < 1.5,
      );
    if (!isSpotTaken(preferred)) return preferred;
    return parkingCandidates.find((c) => !isSpotTaken(c)) ?? preferred;
  };

  const findOpenPumpX = (slot: number): number => {
    const pumpXs = [-2.2, 2.2];
    const taken = new Set<number>();
    for (let j = 0; j < carSlots.length; j++) {
      if (j === slot) continue;
      const other = carSlots[j]!;
      if (other.car && other.state === 'at_pump') {
        const lastWp = other.waypoints[other.waypoints.length - 1];
        if (lastWp) taken.add(lastWp.x);
      }
    }
    return pumpXs.find((px) => !taken.has(px)) ?? -2.2;
  };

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
    if (cs.car) {
      scene.remove(cs.car.group);
      disposeCarGroup(cs.car.group, sharedCarMatSet);
    }
    const chosenSpot = findFreeParkingSpot(slot);
    cs.spot.x = chosenSpot.x;
    cs.spot.z = chosenSpot.z;

    cs.car = createModernCar(variant, color, carSharedMats);
    cs.car.targetDoorAngle = 0;
    cs.car.doorOpenAngle = 0;
    cs.car.doorPivot.rotation.y = 0;

    cs.x = -34 - slot * 8;
    cs.z = -16.8;
    cs.yaw = 0;
    cs.speed = 8.0;
    cs.car.group.position.set(cs.x, 0, cs.z);
    cs.car.group.rotation.y = cs.yaw;
    scene.add(cs.car.group);

    cs.isPumping = takesGas;
    cs.pumpTimer = takesGas ? 3.5 : 0;
    if (takesGas) {
      const pumpX = findOpenPumpX(slot);
      cs.waypoints = [
        { x: -9.5, z: -16.8 },
        { x: -6.5, z: -11.4 },
        { x: pumpX, z: -11.4 },
      ];
      cs.state = 'at_pump';
    } else {
      cs.waypoints = [
        { x: -13.5, z: -16.8 },
        { x: -12.5, z: -11.0 },
        { x: cs.spot.x - 1.8, z: -9.6 },
        { x: cs.spot.x, z: -9.6 },
      ];
      cs.state = 'driving_in';
    }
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
    cs.speed = 3.5;
    cs.waypoints = [
      { x: Math.max(cs.x + 2.8, 6.4), z: -11.4 },
      { x: 12.2, z: -16.8 },
      { x: 36.0, z: -16.8 },
    ];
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
  let storeDoorAngle = 0;
  let bathDoorAngle = 0;
  let storageDoorAngle = 0;
  let cctvThrottle = 0;

  const triggerDoorSwing = (): void => {
    doorSwingTimer = 2.0;
  };
  const triggerBathroomDoorSwing = (): void => {
    bathDoorTimer = 2.0;
  };

  const setRenderTargetDisplaysVisible = (visible: boolean): void => {
    for (let i = 0; i < renderTargetDisplayMeshes.length; i++) {
      renderTargetDisplayMeshes[i]!.visible = visible;
    }
  };

  const wrapAngle = (a: number): number => {
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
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

    // Push-through Door Mechanics (Storefront Double Doors, Bathroom Door, Storage Door)
    const px = fps.position.x;
    const pz = fps.position.z;

    let storeDoorTarget = 0;
    if (Math.abs(px) < 1.15 && Math.abs(pz - (-6.0)) < 1.05) {
      storeDoorTarget = pz < -6.0 ? 1.35 : -1.35;
    } else if (doorSwingTimer > 0) {
      doorSwingTimer = Math.max(0, doorSwingTimer - dt);
      storeDoorTarget = 1.15;
    }
    storeDoorAngle += (storeDoorTarget - storeDoorAngle) * Math.min(1, dt * 8.5);
    doorPivot.rotation.y = -storeDoorAngle;
    doorPivotRight.rotation.y = storeDoorAngle;

    let bathDoorTarget = 0;
    if (px >= 2.6 && px <= 4.4 && Math.abs(pz - 6.52) < 1.05) {
      bathDoorTarget = pz < 6.52 ? -1.35 : 1.35;
    } else if (bathDoorTimer > 0) {
      bathDoorTimer = Math.max(0, bathDoorTimer - dt);
      bathDoorTarget = -1.15;
    }
    bathDoorAngle += (bathDoorTarget - bathDoorAngle) * Math.min(1, dt * 8.5);
    bathDoorPivot.rotation.y = bathDoorAngle;

    let storageDoorTarget = 0;
    if (px >= 5.2 && px <= 7.0 && Math.abs(pz - 6.52) < 1.05) {
      storageDoorTarget = pz < 6.52 ? -1.35 : 1.35;
    }
    storageDoorAngle += (storageDoorTarget - storageDoorAngle) * Math.min(1, dt * 8.5);
    storageDoorPivot.rotation.y = storageDoorAngle;

    // Animate Cars with 2D (x, z, yaw) Steering, Spatial Yield Checks & Closed-Door Enforcement
    for (let i = 0; i < carSlots.length; i++) {
      const cs = carSlots[i]!;
      if (!cs.car) continue;

      // Keep car doors closed whenever driving or spawning
      if (cs.state !== 'parked') {
        cs.car.targetDoorAngle = 0;
      }
      cs.car.doorOpenAngle += (cs.car.targetDoorAngle - cs.car.doorOpenAngle) * Math.min(1, dt * 6.0);
      cs.car.doorPivot.rotation.y = cs.car.doorOpenAngle;

      if (cs.state === 'parked') {
        continue;
      }

      const wp = cs.waypoints[0];
      if (!wp) {
        if (cs.state === 'at_pump') {
          if (cs.pumpTimer && cs.pumpTimer > 0) {
            cs.pumpTimer -= dt;
          } else {
            // Route from pump bay to chosen free parking spot
            if (cs.spot.x < cs.x - 0.5) {
              cs.waypoints = [
                { x: 6.2, z: -9.6 },
                { x: 6.2, z: -7.6 },
                { x: cs.spot.x - 2.2, z: -7.6 },
                { x: cs.spot.x, z: -9.6 },
              ];
            } else {
              cs.waypoints = [
                { x: cs.spot.x - 2.0, z: -9.6 },
                { x: cs.spot.x, z: -9.6 },
              ];
            }
            cs.state = 'driving_in';
          }
        }
        continue;
      }

      const dx = wp.x - cs.x;
      const dz = wp.z - cs.z;
      const distToWp = Math.hypot(dx, dz);

      const isFinalWp = cs.waypoints.length === 1;
      if (distToWp < (isFinalWp ? 0.25 : 0.65)) {
        cs.waypoints.shift();
        if (cs.waypoints.length === 0) {
          if (cs.state === 'at_pump') {
            cs.x = wp.x;
            cs.z = wp.z;
            cs.yaw = 0;
            cs.speed = 0;
            cs.car.group.position.set(cs.x, 0, cs.z);
            cs.car.group.rotation.y = cs.yaw;
          } else if (cs.state === 'driving_in') {
            cs.x = cs.spot.x;
            cs.z = cs.spot.z;
            cs.yaw = 0;
            cs.speed = 0;
            cs.car.group.position.set(cs.x, 0, cs.z);
            cs.car.group.rotation.y = cs.yaw;
            cs.car.headlight.intensity = 0.4;
            cs.car.targetDoorAngle = 0;
            cs.state = 'parked';
            const cb = cs.onParked;
            cs.onParked = undefined;
            cb?.();
          } else if (cs.state === 'driving_out') {
            cs.state = 'none';
            scene.remove(cs.car.group);
            disposeCarGroup(cs.car.group, sharedCarMatSet);
            cs.car = null;
            const cb = cs.onLeft;
            cs.onLeft = undefined;
            cb?.();
          }
          continue;
        }
      }

      const activeWp = cs.waypoints[0]!;
      const wdx = activeWp.x - cs.x;
      const wdz = activeWp.z - cs.z;
      const desiredYaw = Math.atan2(-wdz, wdx);
      const yawDiff = wrapAngle(desiredYaw - cs.yaw);
      const maxTurn = 3.2 * dt;
      cs.yaw = wrapAngle(cs.yaw + Math.max(-maxTurn, Math.min(maxTurn, yawDiff)));

      // 2D spatial spacing/yield check against all other active cars & attendantCar
      const fx = Math.cos(cs.yaw);
      const fz = -Math.sin(cs.yaw);
      let maxSafeSpeed = cs.state === 'driving_out' ? 11.0 : 8.2;
      if (cs.waypoints.length === 1 && Math.hypot(wdx, wdz) < 3.5) {
        maxSafeSpeed = Math.min(maxSafeSpeed, Math.max(1.8, Math.hypot(wdx, wdz) * 1.4));
      }

      const checkObstacleCar = (ox: number, oz: number): void => {
        const odx = ox - cs.x;
        const odz = oz - cs.z;
        const d = Math.hypot(odx, odz);
        const proj = odx * fx + odz * fz;
        const lat = Math.abs(-odx * fz + odz * fx);
        if ((proj > 0 && proj < 7.2 && lat < 2.6) || (d < 4.4 && proj > -0.4)) {
          if (proj < 4.8 || d < 3.9) {
            maxSafeSpeed = 0;
          } else {
            maxSafeSpeed = Math.min(maxSafeSpeed, 2.2);
          }
        }
      };

      for (let j = 0; j < carSlots.length; j++) {
        if (i !== j && carSlots[j]!.car) {
          checkObstacleCar(carSlots[j]!.x, carSlots[j]!.z);
        }
      }
      checkObstacleCar(attendantCar.group.position.x, attendantCar.group.position.z);

      const accel = maxSafeSpeed < cs.speed ? 12.0 : 6.0;
      cs.speed += (maxSafeSpeed - cs.speed) * Math.min(1, dt * accel);

      cs.x += fx * cs.speed * dt;
      cs.z += fz * cs.speed * dt;
      cs.car.group.position.set(cs.x, 0, cs.z);
      cs.car.group.rotation.y = cs.yaw;

      if (cs.state === 'driving_out' && cs.x >= 34) {
        cs.state = 'none';
        scene.remove(cs.car.group);
        disposeCarGroup(cs.car.group, sharedCarMatSet);
        cs.car = null;
        const cb = cs.onLeft;
        cs.onLeft = undefined;
        cb?.();
      }
    }

    // Sync dynamic AABB obstacles for closed doors & all active customer cars
    const dynamicObstacles: ObstacleBox[] = [];
    if (Math.abs(storeDoorAngle) < 0.45) {
      dynamicObstacles.push({ minX: -0.85, maxX: 0.85, minZ: -6.12, maxZ: -5.88 });
    }
    if (Math.abs(bathDoorAngle) < 0.45) {
      dynamicObstacles.push({ minX: 2.8, maxX: 4.2, minZ: 6.4, maxZ: 6.64 });
    }
    if (Math.abs(storageDoorAngle) < 0.45) {
      dynamicObstacles.push({ minX: 5.4, maxX: 6.8, minZ: 6.4, maxZ: 6.64 });
    }
    for (let i = 0; i < carSlots.length; i++) {
      const cs = carSlots[i]!;
      if (!cs.car) continue;
      const c = Math.abs(Math.cos(cs.yaw));
      const s = Math.abs(Math.sin(cs.yaw));
      const hx = 2.25 * c + 1.02 * s;
      const hz = 2.25 * s + 1.02 * c;
      dynamicObstacles.push({
        minX: cs.x - hx,
        maxX: cs.x + hx,
        minZ: cs.z - hz,
        maxZ: cs.z + hz,
      });
    }
    (
      fps as FpsController & { setDynamicObstacles?: (boxes: ObstacleBox[]) => void }
    ).setDynamicObstacles?.(dynamicObstacles);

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

  let rtPhase = 0;

  const renderPhysicalMonitorsAndMirrors = (
    renderer: THREE.WebGLRenderer,
    rigs: readonly CustomerRig[],
  ): void => {
    if (cctvThrottle < 0.04) return;
    cctvThrottle = 0;

    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    setRenderTargetDisplaysVisible(false);

    // Stagger offscreen RT updates (1 per cycle) to keep frame times smooth
    const phase = rtPhase % 4;
    rtPhase++;

    if (phase === 0) {
      cctvIrLight.intensity = 1.55;
      renderer.setRenderTarget(rtA);
      renderer.render(scene, cctvCameras[2]!.camera);
      cctvIrLight.intensity = 0;
    } else if (phase === 1) {
      cctvIrLight.intensity = 1.55;
      renderer.setRenderTarget(rtB);
      renderer.render(scene, cctvCameras[0]!.camera);
      cctvIrLight.intensity = 0;
    } else if (phase === 2 || (phase === 3 && fps.position.z > 5.5)) {
      // Hide any rig with mirror_anomaly during BOTH dome & bathroom mirror passes
      const savedVis = rigs.map((r) => {
        const vis = r.group.visible;
        if (r.hasMirrorAnomaly()) r.group.visible = false;
        return vis;
      });
      if (phase === 2) {
        renderer.setRenderTarget(mirrorRT);
        renderer.render(scene, mirrorCam);
      } else {
        renderer.setRenderTarget(bathMirrorRT);
        renderer.render(scene, bathMirrorCam);
      }
      rigs.forEach((r, i) => {
        r.group.visible = savedVis[i] ?? false;
      });
    }

    setRenderTargetDisplaysVisible(true);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadowAuto;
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
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;

    setRenderTargetDisplaysVisible(false);
    cctvIrLight.intensity = 1.75;
    renderer.setRenderTarget(modalRT);
    renderer.render(scene, camInfo.camera);
    renderer.readRenderTargetPixels(modalRT, 0, 0, 320, 240, pixelBuf);
    cctvIrLight.intensity = 0;
    setRenderTargetDisplaysVisible(true);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadowAuto;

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
