import * as THREE from 'three';
import type { CustomerProfile } from '../game/types.js';
import type { FpsController } from './fpsController.js';

export interface CctvCameraInfo {
  id: number;
  label: string;
  camera: THREE.PerspectiveCamera;
}

export interface GasStationScene {
  interactables: THREE.Object3D[];
  cctvCameras: CctvCameraInfo[];
  triggerDoorSwing: () => void;
  update: (
    dt: number,
    elapsed: number,
    weather: 'rain' | 'clear',
    powerOutage: boolean,
    customer: CustomerProfile | null,
  ) => void;
  renderPhysicalMonitors: (renderer: THREE.WebGLRenderer, elapsed: number, customer: CustomerProfile | null) => void;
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

function createCheckeredFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const size = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#7d7768' : '#2f333b';
      ctx.fillRect(x * size, y * size, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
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
  ctx.font = 'bold 64px Courier New, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildGasStationScene(
  scene: THREE.Scene,
  fps: FpsController,
): GasStationScene {
  const interactables: THREE.Object3D[] = [];

  // 1. Natural Layered Lighting
  const hemi = new THREE.HemisphereLight('#9fb6d8', '#2b241d', 0.52);
  scene.add(hemi);

  const moonLight = new THREE.DirectionalLight('#6b84b5', 0.45);
  moonLight.position.set(16, 22, -24);
  scene.add(moonLight);

  const fluorA = new THREE.PointLight('#eef5ff', 1.75, 13, 1.4);
  fluorA.position.set(-2.2, 3.1, -1.0);
  fluorA.castShadow = true;
  scene.add(fluorA);

  const fluorB = new THREE.PointLight('#eef5ff', 1.65, 13, 1.4);
  fluorB.position.set(2.2, 3.1, 1.4);
  scene.add(fluorB);

  const coolerLight = new THREE.PointLight('#9fe8ff', 1.15, 7, 1.6);
  coolerLight.position.set(4.5, 1.8, 3.1);
  scene.add(coolerLight);

  const counterLamp = new THREE.PointLight('#ffb86c', 2.35, 7.5, 1.4);
  counterLamp.position.set(-0.6, 1.75, 0.75);
  counterLamp.castShadow = true;
  scene.add(counterLamp);

  const canopyLight = new THREE.PointLight('#ff9d3b', 3.4, 28, 1.3);
  canopyLight.position.set(0, 4.3, -10.5);
  scene.add(canopyLight);

  // 2. Store Room Architecture
  const floorTex = createCheckeredFloorTexture();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 10),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.36, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 10),
    new THREE.MeshStandardMaterial({ color: '#45484f', roughness: 0.9 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 3.4;
  scene.add(ceiling);

  // Ceiling Fluorescent Fixtures (troffers + glowing tubes)
  const fixtureMat = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.5 });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#dbeeff',
    emissiveIntensity: 1.4,
  });
  for (const [fx, fz] of [[-2.2, -1.0], [2.2, 1.4]] as const) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.42), fixtureMat);
    housing.position.set(fx, 3.36, fz);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 0.28), tubeMat);
    tube.position.set(fx, 3.31, fz);
    scene.add(housing, tube);
  }

  const wallMat = new THREE.MeshStandardMaterial({ color: '#565b64', roughness: 0.85 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(12, 3.4, 0.2), wallMat);
  backWall.position.set(0, 1.7, 4.9);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 10), wallMat);
  leftWall.position.set(-5.9, 1.7, 0);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 10), wallMat);
  rightWall.position.set(5.9, 1.7, 0);
  scene.add(rightWall);

  // Storefront Glass with Window Rain-Streak Overlay
  const rainGlassCanvas = document.createElement('canvas');
  rainGlassCanvas.width = 256;
  rainGlassCanvas.height = 128;
  const rainGlassCtx = rainGlassCanvas.getContext('2d')!;
  const rainGlassTex = new THREE.CanvasTexture(rainGlassCanvas);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#9bb8d4',
    map: rainGlassTex,
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.05,
  });

  const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 3.1), glassMat);
  leftGlass.position.set(-3.25, 1.65, -4.6);
  const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 3.1), glassMat);
  rightGlass.position.set(3.25, 1.65, -4.6);
  scene.add(leftGlass, rightGlass);

  // Swinging Glass Door (center x in [-0.7, 0.7], z = -4.6)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.7, 0, -4.6);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.45), glassMat);
  doorGlass.position.set(0.68, 1.25, 0);
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 2.5, 0.08),
    new THREE.MeshStandardMaterial({ color: '#22262e', metalness: 0.6 }),
  );
  doorFrame.position.set(1.36, 1.25, 0);
  const pushBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.06, 0.08),
    new THREE.MeshStandardMaterial({ color: '#b4bcc8', metalness: 0.8, roughness: 0.25 }),
  );
  pushBar.position.set(0.68, 1.1, 0.04);
  doorPivot.add(doorGlass, doorFrame, pushBar);
  scene.add(doorPivot);

  const mullionMat = new THREE.MeshStandardMaterial({ color: '#22262e', metalness: 0.5, roughness: 0.4 });
  for (const mx of [-5.7, -3.2, -0.7, 0.7, 3.2, 5.7]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.4, 0.12), mullionMat);
    mullion.position.set(mx, 1.7, -4.6);
    scene.add(mullion);
  }

  // 3. Wood-Grain Counter + Clutter (mug, newspaper, cigarette rack)
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5e3e27', roughness: 0.62 });
  const counterTopMat = new THREE.MeshStandardMaterial({ color: '#8a6240', roughness: 0.44 });
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.96, 0.85), woodMat);
  counterBase.position.set(0, 0.48, 0.65);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  scene.add(counterBase);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.06, 0.95), counterTopMat);
  counterTop.position.set(0, 0.98, 0.65);
  counterTop.receiveShadow = true;
  scene.add(counterTop);
  fps.addObstacle(-1.95, 1.95, 0.15, 1.15);

  // Coffee Mug & Newspaper
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.042, 0.11, 12),
    new THREE.MeshStandardMaterial({ color: '#d8cfb8', roughness: 0.35 }),
  );
  mug.position.set(-0.2, 1.06, 0.88);
  const paper = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.015, 0.22),
    new THREE.MeshStandardMaterial({ color: '#cbc4b2', roughness: 0.9 }),
  );
  paper.position.set(-0.22, 1.015, 0.56);
  paper.rotation.y = 0.14;
  scene.add(mug, paper);

  // Cigarette Rack behind counter
  const cigRack = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.55, 0.18),
    new THREE.MeshStandardMaterial({ color: '#3b414d', metalness: 0.4, roughness: 0.5 }),
  );
  cigRack.position.set(0, 2.15, 4.76);
  scene.add(cigRack);

  // Detailed Cash Register (keys, display, drawer, receipt)
  const registerGroup = new THREE.Group();
  registerGroup.userData.interactId = 'register';
  const regMetal = new THREE.MeshStandardMaterial({ color: '#7a808a', metalness: 0.55, roughness: 0.4 });
  const regDrawer = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.4), regMetal);
  regDrawer.position.set(0.68, 1.06, 0.65);
  const regUpper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.28), regMetal);
  regUpper.position.set(0.68, 1.21, 0.61);
  const regKeys = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.04, 0.16),
    new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.5 }),
  );
  regKeys.position.set(0.68, 1.15, 0.74);
  regKeys.rotation.x = 0.35;
  const regDisplay = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.07, 0.04),
    new THREE.MeshBasicMaterial({ color: '#3aff7a' }),
  );
  regDisplay.position.set(0.68, 1.34, 0.58);
  const regReceipt = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.1, 0.01),
    new THREE.MeshStandardMaterial({ color: '#ece7da' }),
  );
  regReceipt.position.set(0.55, 1.32, 0.65);
  registerGroup.add(regDrawer, regUpper, regKeys, regDisplay, regReceipt);
  scene.add(registerGroup);
  interactables.push(registerGroup);

  // Detailed 1977 AM Radio (dial, grille, antenna)
  const radioGroup = new THREE.Group();
  radioGroup.userData.interactId = 'radio';
  const radioBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.2, 0.18),
    new THREE.MeshStandardMaterial({ color: '#453021', roughness: 0.55 }),
  );
  radioBox.position.set(-1.38, 1.11, 0.72);
  const radioDial = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.05),
    new THREE.MeshBasicMaterial({ color: '#ffcf7d' }),
  );
  radioDial.position.set(-1.38, 1.14, 0.812);
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.006, 0.42, 6),
    new THREE.MeshStandardMaterial({ color: '#cfd6e0', metalness: 0.85 }),
  );
  antenna.position.set(-1.24, 1.4, 0.68);
  antenna.rotation.z = -0.15;
  radioGroup.add(radioBox, radioDial, antenna);
  scene.add(radioGroup);
  interactables.push(radioGroup);

  // Detailed Rotary Wall Phone (cradle, handset, dial ring)
  const phoneGroup = new THREE.Group();
  phoneGroup.userData.interactId = 'phone';
  const phoneMat = new THREE.MeshStandardMaterial({ color: '#181b20', roughness: 0.35 });
  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.14), phoneMat);
  phoneBody.position.set(-2.2, 1.55, 4.74);
  const dialRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: '#d8d2c5', roughness: 0.4 }),
  );
  dialRing.rotation.x = Math.PI / 2;
  dialRing.position.set(-2.2, 1.53, 4.66);
  const handset = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.2, 4, 8), phoneMat);
  handset.rotation.z = Math.PI / 2;
  handset.position.set(-2.2, 1.72, 4.7);
  phoneGroup.add(phoneBody, dialRing, handset);
  scene.add(phoneGroup);
  interactables.push(phoneGroup);

  // Overhead Shoplift Dome Mirror
  const mirrorCanvas = document.createElement('canvas');
  mirrorCanvas.width = 256;
  mirrorCanvas.height = 256;
  const mirrorCtx = mirrorCanvas.getContext('2d')!;
  const mirrorTex = new THREE.CanvasTexture(mirrorCanvas);
  mirrorTex.colorSpace = THREE.SRGBColorSpace;

  const mirrorGroup = new THREE.Group();
  mirrorGroup.userData.interactId = 'mirror';
  const mirrorMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({
      map: mirrorTex,
      roughness: 0.12,
      metalness: 0.68,
      side: THREE.DoubleSide,
    }),
  );
  mirrorMesh.rotation.x = Math.PI * 0.78;
  mirrorMesh.position.set(0, 2.86, -1.55);
  mirrorGroup.add(mirrorMesh);
  scene.add(mirrorGroup);
  interactables.push(mirrorGroup);

  // Twin Beveled CRT Security Monitors (live WebGLRenderTarget feeds)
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
    const mx = -0.84 + i * 0.44;
    const casing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.32), crtCaseMat);
    casing.position.set(mx, 1.17, 0.56);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), screenMats[i]!);
    screen.position.set(mx, 1.17, 0.725);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.015, 0.01),
      new THREE.MeshBasicMaterial({ color: '#ff4242' }),
    );
    led.position.set(mx + 0.14, 1.04, 0.725);
    monitorsGroup.add(casing, screen, led);
  }
  scene.add(monitorsGroup);
  interactables.push(monitorsGroup);

  // Stocked Snack & Soda Shelves (InstancedMesh for low draw calls)
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#393e47', roughness: 0.7 });
  for (const side of [-1, 1]) {
    const sx = side * 4.55;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.1, 5.2), shelfMat);
    shelf.position.set(sx, 1.05, -0.5);
    scene.add(shelf);
    fps.addObstacle(sx - 0.45, sx + 0.45, -3.1, 2.1);
  }

  const canGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 8);
  const canMat = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.55 });
  const canCount = 72;
  const canInst = new THREE.InstancedMesh(canGeo, canMat, canCount);
  const dummy = new THREE.Object3D();
  const palette = [
    new THREE.Color('#c94a38'),
    new THREE.Color('#d8a648'),
    new THREE.Color('#3c78a8'),
    new THREE.Color('#5c9460'),
    new THREE.Color('#a65c8e'),
  ];
  let idx = 0;
  for (const side of [-1, 1]) {
    const sx = side * 4.25;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 12; col++) {
        dummy.position.set(sx, 0.55 + row * 0.55, -2.65 + col * 0.4);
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

  // Illuminated Glass-Door Beverage Cooler (back right)
  const coolerBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 2.3, 0.8),
    new THREE.MeshStandardMaterial({ color: '#242a34', roughness: 0.4 }),
  );
  coolerBody.position.set(4.1, 1.15, 4.4);
  const coolerInterior = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 1.95),
    new THREE.MeshBasicMaterial({ color: '#78cce6' }),
  );
  coolerInterior.position.set(4.1, 1.2, 3.99);
  coolerInterior.rotation.y = Math.PI;
  scene.add(coolerBody, coolerInterior);

  // 4. Exterior: Wet Asphalt, Gas Pumps, Lit Canopy, GAS-N-GO Sign, 1970s Cars
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(54, 24),
    new THREE.MeshStandardMaterial({ color: '#11141c', roughness: 0.18, metalness: 0.32 }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.02, -13);
  scene.add(road);

  // Pump Island + 2 Vintage Pumps + Canopy
  const island = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.16, 1.6),
    new THREE.MeshStandardMaterial({ color: '#585c63', roughness: 0.85 }),
  );
  island.position.set(0, 0.06, -9.8);
  scene.add(island);

  const pumpMat = new THREE.MeshStandardMaterial({ color: '#a8332c', roughness: 0.45 });
  for (const px of [-1.8, 1.8]) {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.45, 0.5), pumpMat);
    pump.position.set(px, 0.8, -9.8);
    const dial = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.32),
      new THREE.MeshBasicMaterial({ color: '#f2e8cf' }),
    );
    dial.position.set(px, 1.12, -9.54);
    scene.add(pump, dial);
  }

  const canopyRoof = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.45, 3.8),
    new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.5 }),
  );
  canopyRoof.position.set(0, 4.6, -9.8);
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.1),
    new THREE.MeshBasicMaterial({ map: createSignTexture('GAS-N-GO', '#1e2738', '#ffb85c') }),
  );
  signMesh.position.set(0, 4.6, -7.88);
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#c4cad4', metalness: 0.4 });
  for (const px of [-3.4, 3.4]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.5, 10), pillarMat);
    pillar.position.set(px, 2.35, -9.8);
    scene.add(pillar);
  }
  scene.add(canopyRoof, signMesh);

  // Contoured 1970s Passing Car
  const carGroup = new THREE.Group();
  const carLower = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 0.65, 1.85),
    new THREE.MeshStandardMaterial({ color: '#593b28', roughness: 0.35, metalness: 0.35 }),
  );
  carLower.position.y = 0.58;
  const carCabin = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.55, 1.65),
    new THREE.MeshStandardMaterial({ color: '#452c1e', roughness: 0.35 }),
  );
  carCabin.position.set(-0.2, 1.15, 0);
  carGroup.add(carLower, carCabin);

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.85 });
  for (const [wx, wz] of [[-1.4, -0.92], [1.4, -0.92], [-1.4, 0.92], [1.4, 0.92]] as const) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.x = Math.PI / 2;
    w.position.set(wx, 0.32, wz);
    carGroup.add(w);
  }

  const headlight = new THREE.SpotLight('#fff0c2', 4.0, 26, Math.PI / 6, 0.5);
  headlight.position.set(2.3, 0.65, 0);
  headlight.target.position.set(11, 0.35, 0);
  carGroup.add(headlight, headlight.target);
  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.16, 1.5),
    new THREE.MeshBasicMaterial({ color: '#ff2b2b' }),
  );
  tailLight.position.set(-2.32, 0.65, 0);
  carGroup.add(tailLight);
  carGroup.position.set(-24, 0, -13.5);
  scene.add(carGroup);

  // Velocity-stretched Angled Rain Streaks
  const rainCount = 320;
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * 30;
    const y = Math.random() * 9;
    const z = -5.2 - Math.random() * 16;
    rainPositions[i * 6] = x;
    rainPositions[i * 6 + 1] = y;
    rainPositions[i * 6 + 2] = z;
    rainPositions[i * 6 + 3] = x - 0.08;
    rainPositions[i * 6 + 4] = y - 0.42;
    rainPositions[i * 6 + 5] = z;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainLines = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: '#9bc4e8', transparent: true, opacity: 0.48 }),
  );
  scene.add(rainLines);

  // Camera-only lurking figure outside near pumps (layer 1: only visible on CCTV CAM 1!)
  const camLurker = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 1.4, 6, 10),
    new THREE.MeshBasicMaterial({ color: '#080a0e' }),
  );
  camLurker.position.set(-2.5, 1.0, -9.0);
  camLurker.layers.set(1);
  camLurker.visible = false;
  scene.add(camLurker);

  // 5. 4 Live CCTV PerspectiveCameras
  const makeCctvCam = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): THREE.PerspectiveCamera => {
    const c = new THREE.PerspectiveCamera(62, 4 / 3, 0.1, 60);
    c.position.set(px, py, pz);
    c.lookAt(lx, ly, lz);
    c.layers.enable(1);
    return c;
  };

  const cctvCameras: CctvCameraInfo[] = [
    { id: 0, label: 'CAM 1: PUMP ISLAND / LOT', camera: makeCctvCam(-4.6, 3.0, -4.8, 0, 1.0, -10.5) },
    { id: 1, label: 'CAM 2: FRONT DOOR', camera: makeCctvCam(-2.6, 2.9, -1.6, 0, 1.2, -4.6) },
    { id: 2, label: 'CAM 3: COUNTER / AISLE', camera: makeCctvCam(2.8, 2.95, 1.8, 0, 1.2, -0.5) },
    { id: 3, label: 'CAM 4: BACK ALLEY / SIDE', camera: makeCctvCam(5.4, 3.0, -4.8, 1.5, 1.1, -13.0) },
  ];

  let carTimer = 0;
  let doorSwingTimer = 0;
  let cctvThrottle = 0;

  const triggerDoorSwing = (): void => {
    doorSwingTimer = 2.4;
  };

  const updateMirror = (customer: CustomerProfile | null): void => {
    mirrorCtx.fillStyle = '#1b222e';
    mirrorCtx.fillRect(0, 0, 256, 256);
    mirrorCtx.strokeStyle = '#6b778a';
    mirrorCtx.lineWidth = 4;
    mirrorCtx.beginPath();
    mirrorCtx.arc(128, 128, 118, 0, Math.PI * 2);
    mirrorCtx.stroke();

    const hasMirrorAnomaly = customer?.tells.some((t) => t.id === 'mirror_anomaly') ?? false;
    if (customer && !hasMirrorAnomaly) {
      mirrorCtx.fillStyle = '#d4cbb8';
      mirrorCtx.fillRect(108, 108, 40, 80);
      mirrorCtx.beginPath();
      mirrorCtx.arc(128, 88, 18, 0, Math.PI * 2);
      mirrorCtx.fill();
    } else if (customer && hasMirrorAnomaly) {
      mirrorCtx.fillStyle = '#4a1414';
      mirrorCtx.fillRect(92, 118, 72, 14);
    }
    mirrorTex.needsUpdate = true;
  };

  const update = (
    dt: number,
    elapsed: number,
    weather: 'rain' | 'clear',
    powerOutage: boolean,
    customer: CustomerProfile | null,
  ): void => {
    // Fluorescents & power outage flicker
    if (powerOutage) {
      const flicker = Math.sin(elapsed * 37) > 0.88 ? 0.45 : 0.0;
      fluorA.intensity = flicker;
      fluorB.intensity = 0;
      tubeMat.emissiveIntensity = flicker > 0 ? 0.6 : 0.05;
    } else {
      fluorA.intensity = 1.75;
      fluorB.intensity = 1.65;
      tubeMat.emissiveIntensity = 1.4;
    }

    // Swinging door
    if (doorSwingTimer > 0) {
      doorSwingTimer = Math.max(0, doorSwingTimer - dt);
      const openFactor = Math.sin((doorSwingTimer / 2.4) * Math.PI);
      doorPivot.rotation.y = openFactor * 1.15;
    } else {
      doorPivot.rotation.y = 0;
    }

    // Rain streaks & window streaks
    rainLines.visible = weather === 'rain';
    if (weather === 'rain') {
      const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        let y = attr.getY(i * 2) - dt * 19;
        let x = attr.getX(i * 2) - dt * 3.5;
        if (y < 0) {
          y = 9;
          x = (Math.random() - 0.5) * 30;
        }
        const z = attr.getZ(i * 2);
        attr.setXYZ(i * 2, x, y, z);
        attr.setXYZ(i * 2 + 1, x - 0.09, y - 0.45, z);
      }
      attr.needsUpdate = true;

      // Subtle animated rain streaks on storefront glass
      rainGlassCtx.clearRect(0, 0, 256, 128);
      rainGlassCtx.strokeStyle = 'rgba(190, 220, 250, 0.45)';
      rainGlassCtx.lineWidth = 1.5;
      for (let i = 0; i < 24; i++) {
        const rx = (i * 37 + Math.floor(elapsed * 8)) % 256;
        const ry = (elapsed * 75 + i * 29) % 128;
        rainGlassCtx.beginPath();
        rainGlassCtx.moveTo(rx, ry);
        rainGlassCtx.lineTo(rx - 2, ry + 14);
        rainGlassCtx.stroke();
      }
      rainGlassTex.needsUpdate = true;
    }

    // Passing 1970s traffic
    carTimer += dt;
    const cycle = carTimer % 11;
    if (cycle < 4.5) {
      carGroup.visible = true;
      carGroup.position.x = -24 + (cycle / 4.5) * 48;
    } else {
      carGroup.visible = false;
    }

    camLurker.visible = customer?.tells.some((t) => t.id === 'cam_silhouette_shift') ?? false;
    updateMirror(customer);
    cctvThrottle += dt;
  };

  const renderPhysicalMonitors = (
    renderer: THREE.WebGLRenderer,
    _elapsed: number,
    _customer: CustomerProfile | null,
  ): void => {
    if (cctvThrottle < 0.08) return; // ~12.5 Hz physical CRT refresh
    cctvThrottle = 0;

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(rtA);
    renderer.render(scene, cctvCameras[2]!.camera); // Counter / Aisle
    renderer.setRenderTarget(rtB);
    renderer.render(scene, cctvCameras[0]!.camera); // Pump Island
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
    renderer.setRenderTarget(modalRT);
    renderer.render(scene, camInfo.camera);
    renderer.readRenderTargetPixels(modalRT, 0, 0, 320, 240, pixelBuf);
    renderer.setRenderTarget(prevTarget);

    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(320, 240);
    const dst = imgData.data;

    const hasStatic = customer?.tells.some((t) => t.id === 'cam_static_distortion') ?? false;

    // Flip Y from WebGL bottom-left origin + apply subtle monochrome/greenish CRT tint + static tear
    for (let y = 0; y < 240; y++) {
      const srcY = 239 - y;
      const tear =
        hasStatic && Math.sin(y * 0.25 + elapsed * 24) > 0.72
          ? Math.floor(Math.sin(elapsed * 55 + y) * 18)
          : 0;
      const scanDark = y % 3 === 0 ? 0.72 : 1.0;

      for (let x = 0; x < 320; x++) {
        const sx = Math.max(0, Math.min(319, x + tear));
        const sIdx = (srcY * 320 + sx) * 4;
        const dIdx = (y * 320 + x) * 4;

        const lum =
          (pixelBuf[sIdx]! * 0.299 + pixelBuf[sIdx + 1]! * 0.587 + pixelBuf[sIdx + 2]! * 0.114) *
          scanDark;
        const noise = hasStatic ? (Math.random() - 0.5) * 48 : (Math.random() - 0.5) * 12;
        const v = Math.max(0, Math.min(255, lum + noise));

        dst[dIdx] = v * 0.78;
        dst[dIdx + 1] = v * 1.05;
        dst[dIdx + 2] = v * 0.84;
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
    triggerDoorSwing,
    update,
    renderPhysicalMonitors,
    renderCctvModalFeed,
  };
}
