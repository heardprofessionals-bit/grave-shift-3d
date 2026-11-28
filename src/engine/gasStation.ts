import * as THREE from 'three';
import type { CustomerProfile } from '../game/types.js';
import type { FpsController } from './fpsController.js';

export interface GasStationScene {
  interactables: THREE.Object3D[];
  update: (
    dt: number,
    elapsed: number,
    weather: 'rain' | 'clear',
    powerOutage: boolean,
    customer: CustomerProfile | null,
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
      ctx.fillStyle = (x + y) % 2 === 0 ? '#787264' : '#32363d';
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

export function buildGasStationScene(
  scene: THREE.Scene,
  fps: FpsController,
): GasStationScene {
  const interactables: THREE.Object3D[] = [];

  // Lighting: store fluorescents + warm tungsten counter lamp + outside sodium streetlamp
  const ambient = new THREE.AmbientLight('#273248', 0.45);
  scene.add(ambient);

  const fluorA = new THREE.PointLight('#d8ebff', 1.6, 14, 1.5);
  fluorA.position.set(-2.2, 3.1, -1.2);
  fluorA.castShadow = true;
  scene.add(fluorA);

  const fluorB = new THREE.PointLight('#d8ebff', 1.5, 14, 1.5);
  fluorB.position.set(2.2, 3.1, 1.2);
  scene.add(fluorB);

  const counterLamp = new THREE.PointLight('#ffb86c', 2.2, 7.5, 1.4);
  counterLamp.position.set(-0.6, 1.75, 0.75);
  counterLamp.castShadow = true;
  scene.add(counterLamp);

  const streetLamp = new THREE.PointLight('#ff9d3b', 2.4, 24, 1.4);
  streetLamp.position.set(3.5, 4.8, -9.5);
  scene.add(streetLamp);

  // Room structure
  const floorTex = createCheckeredFloorTexture();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 10),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42 }),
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

  const wallMat = new THREE.MeshStandardMaterial({ color: '#535861', roughness: 0.85 });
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

  // Glass storefront (z = -4.6)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#9bb8d4',
    transparent: true,
    opacity: 0.22,
    roughness: 0.1,
    metalness: 0.05,
  });
  const storefrontGlass = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 3.1), glassMat);
  storefrontGlass.position.set(0, 1.65, -4.6);
  scene.add(storefrontGlass);

  const mullionMat = new THREE.MeshStandardMaterial({ color: '#22262e', metalness: 0.5, roughness: 0.4 });
  for (const mx of [-4.2, -1.4, 1.4, 4.2]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.4, 0.12), mullionMat);
    mullion.position.set(mx, 1.7, -4.6);
    scene.add(mullion);
  }

  // Wood-grain counter (blocks player from walking through it)
  const woodMat = new THREE.MeshStandardMaterial({ color: '#61412a', roughness: 0.6 });
  const counterTopMat = new THREE.MeshStandardMaterial({ color: '#8a6240', roughness: 0.45 });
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

  // Cash Register
  const registerGroup = new THREE.Group();
  registerGroup.userData.interactId = 'register';
  const regBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.28, 0.36),
    new THREE.MeshStandardMaterial({ color: '#7d838c', metalness: 0.55, roughness: 0.4 }),
  );
  regBody.position.set(0.65, 1.14, 0.65);
  registerGroup.add(regBody);
  scene.add(registerGroup);
  interactables.push(registerGroup);

  // 1977 AM Radio
  const radioGroup = new THREE.Group();
  radioGroup.userData.interactId = 'radio';
  const radioBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.2, 0.18),
    new THREE.MeshStandardMaterial({ color: '#3b2c20', roughness: 0.55 }),
  );
  radioBox.position.set(-1.35, 1.11, 0.72);
  radioGroup.add(radioBox);
  scene.add(radioGroup);
  interactables.push(radioGroup);

  // Rotary Wall Phone (on back wall behind counter)
  const phoneGroup = new THREE.Group();
  phoneGroup.userData.interactId = 'phone';
  const phoneBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.3, 0.16),
    new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.4 }),
  );
  phoneBox.position.set(-2.2, 1.55, 4.74);
  phoneGroup.add(phoneBox);
  scene.add(phoneGroup);
  interactables.push(phoneGroup);

  // Overhead Shoplift Dome Mirror (with live reflection canvas)
  const mirrorCanvas = document.createElement('canvas');
  mirrorCanvas.width = 256;
  mirrorCanvas.height = 256;
  const mirrorCtx = mirrorCanvas.getContext('2d')!;
  const mirrorTex = new THREE.CanvasTexture(mirrorCanvas);
  mirrorTex.colorSpace = THREE.SRGBColorSpace;

  const mirrorGroup = new THREE.Group();
  mirrorGroup.userData.interactId = 'mirror';
  const mirrorMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({
      map: mirrorTex,
      roughness: 0.12,
      metalness: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  mirrorMesh.rotation.x = Math.PI * 0.78;
  mirrorMesh.position.set(0, 2.85, -1.6);
  mirrorGroup.add(mirrorMesh);
  scene.add(mirrorGroup);
  interactables.push(mirrorGroup);

  // Twin CRT Security Monitors (live canvas texture)
  const cctvCanvas = document.createElement('canvas');
  cctvCanvas.width = 256;
  cctvCanvas.height = 192;
  const cctvCtx = cctvCanvas.getContext('2d')!;
  const cctvTex = new THREE.CanvasTexture(cctvCanvas);
  cctvTex.colorSpace = THREE.SRGBColorSpace;

  const monitorsGroup = new THREE.Group();
  monitorsGroup.userData.interactId = 'monitors';
  const crtCaseMat = new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.6 });
  const crtScreenMat = new THREE.MeshBasicMaterial({ map: cctvTex });

  for (let i = 0; i < 2; i++) {
    const mx = -0.85 + i * 0.42;
    const casing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.32), crtCaseMat);
    casing.position.set(mx, 1.16, 0.56);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), crtScreenMat);
    screen.position.set(mx, 1.16, 0.725);
    monitorsGroup.add(casing, screen);
  }
  scene.add(monitorsGroup);
  interactables.push(monitorsGroup);

  // Stocked snack & soda shelves along left and right walls
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#393e47', roughness: 0.7 });
  const itemColors = ['#c94a38', '#d8a648', '#3c78a8', '#5c9460', '#a65c8e'];
  for (const side of [-1, 1]) {
    const sx = side * 4.55;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.1, 5.2), shelfMat);
    shelf.position.set(sx, 1.05, -0.5);
    scene.add(shelf);
    fps.addObstacle(sx - 0.45, sx + 0.45, -3.1, 2.1);

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.24, 0.34),
          new THREE.MeshStandardMaterial({
            color: itemColors[(row + col) % itemColors.length]!,
            roughness: 0.5,
          }),
        );
        box.position.set(sx - side * 0.28, 0.55 + row * 0.55, -2.5 + col * 0.8);
        scene.add(box);
      }
    }
  }

  // Outside Route 9 asphalt + road lines
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 18),
    new THREE.MeshStandardMaterial({ color: '#14171f', roughness: 0.35 }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.02, -13);
  scene.add(road);

  // Passing 1970s Car
  const carGroup = new THREE.Group();
  const carBody = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.1, 1.8),
    new THREE.MeshStandardMaterial({ color: '#4f3829', roughness: 0.4, metalness: 0.3 }),
  );
  carBody.position.y = 0.75;
  carGroup.add(carBody);

  const headlightL = new THREE.SpotLight('#fff0c2', 3.5, 22, Math.PI / 6, 0.5);
  headlightL.position.set(2.2, 0.7, -0.5);
  headlightL.target.position.set(10, 0.4, -0.5);
  carGroup.add(headlightL, headlightL.target);
  carGroup.position.set(-22, 0, -11);
  scene.add(carGroup);

  // Rain particle system
  const rainCount = 360;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 26;
    rainPositions[i * 3 + 1] = Math.random() * 8;
    rainPositions[i * 3 + 2] = -5.2 - Math.random() * 14;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({ color: '#8ab4d8', size: 0.08, transparent: true, opacity: 0.55 }),
  );
  scene.add(rainPoints);

  let carTimer = 0;

  const updateCctvAndMirror = (elapsed: number, customer: CustomerProfile | null): void => {
    // 1. Update CCTV canvas
    cctvCtx.fillStyle = '#09110d';
    cctvCtx.fillRect(0, 0, 256, 192);

    const hasStatic = customer?.tells.some((t) => t.id === 'cam_static_distortion') ?? false;
    const hasSecond = customer?.tells.some((t) => t.id === 'cam_silhouette_shift') ?? false;

    if (customer) {
      // Primary customer silhouette
      cctvCtx.fillStyle = '#9fd8b4';
      cctvCtx.fillRect(108, 62, 40, 95);
      cctvCtx.beginPath();
      cctvCtx.arc(128, 46, 16, 0, Math.PI * 2);
      cctvCtx.fill();

      if (hasSecond) {
        // Tall second shadow behind customer only visible on CCTV
        cctvCtx.fillStyle = 'rgba(20, 35, 25, 0.92)';
        cctvCtx.fillRect(142, 22, 34, 138);
        cctvCtx.beginPath();
        cctvCtx.arc(159, 16, 14, 0, Math.PI * 2);
        cctvCtx.fill();
      }
    }

    // Static scanlines
    cctvCtx.fillStyle = hasStatic ? 'rgba(220, 255, 230, 0.38)' : 'rgba(120, 200, 150, 0.12)';
    const bandCount = hasStatic ? 24 : 8;
    for (let i = 0; i < bandCount; i++) {
      const y = ((elapsed * (hasStatic ? 180 : 40) + i * 27) % 192);
      cctvCtx.fillRect(0, y, 256, hasStatic ? 4 : 2);
    }

    cctvCtx.fillStyle = '#b4f0c8';
    cctvCtx.font = '12px monospace';
    cctvCtx.fillText('CAM 01 · COUNTER', 10, 18);
    cctvTex.needsUpdate = true;

    // 2. Update Overhead Shoplift Dome Mirror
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
      // Warped/missing reflection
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
    } else {
      fluorA.intensity = 1.6;
      fluorB.intensity = 1.5;
    }

    // Rain update
    rainPoints.visible = weather === 'rain';
    if (weather === 'rain') {
      const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        let y = posAttr.getY(i) - dt * 14;
        if (y < 0) y = 8;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // Passing 1970s traffic
    carTimer += dt;
    const cycle = carTimer % 11;
    if (cycle < 4.5) {
      carGroup.visible = true;
      carGroup.position.x = -22 + (cycle / 4.5) * 44;
    } else {
      carGroup.visible = false;
    }

    updateCctvAndMirror(elapsed, customer);
  };

  return { interactables, update };
}
