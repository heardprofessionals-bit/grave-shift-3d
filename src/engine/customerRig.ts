import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CustomerProfile } from '../game/types.js';
import type { FpsController } from './fpsController.js';
import { createFabricMicroBump } from './proceduralMaterials.js';

export type CustomerPhase =
  | 'idle_none'
  | 'driving_in'
  | 'wandering'
  | 'grabbing_item'
  | 'walking_to_counter'
  | 'at_counter'
  | 'leaving_to_car'
  | 'driving_out';

let sharedFabricBump: THREE.CanvasTexture | null = null;
function getSharedFabricBump(): THREE.CanvasTexture {
  if (!sharedFabricBump) {
    sharedFabricBump = createFabricMicroBump();
  }
  return sharedFabricBump;
}

interface QuaterniusAssets {
  maleScene: THREE.Group;
  femaleScene: THREE.Group;
  hairs: THREE.Group[];
  beard: THREE.Group;
  idleClip: THREE.AnimationClip | null;
  walkClip: THREE.AnimationClip | null;
  interactClip: THREE.AnimationClip | null;
}

let quaterniusAssets: QuaterniusAssets | null = null;
let quaterniusPromise: Promise<QuaterniusAssets | null> | null = null;

function pickClip(clips: THREE.AnimationClip[], pattern: RegExp, fallbackIdx: number): THREE.AnimationClip | null {
  if (clips.length === 0) return null;
  const match = clips.find((c) => pattern.test(c.name));
  return match ?? clips[Math.min(fallbackIdx, clips.length - 1)] ?? clips[0] ?? null;
}

function loadQuaterniusAssets(): Promise<QuaterniusAssets | null> {
  if (quaterniusAssets) return Promise.resolve(quaterniusAssets);
  if (quaterniusPromise) return quaterniusPromise;

  const loader = new GLTFLoader();
  const base = '/models/characters/';
  quaterniusPromise = Promise.all([
    loader.loadAsync(`${base}Superhero_Male_FullBody.gltf`),
    loader.loadAsync(`${base}Superhero_Female_FullBody.gltf`),
    loader.loadAsync(`${base}Hair_Buzzed.gltf`),
    loader.loadAsync(`${base}Hair_Long.gltf`),
    loader.loadAsync(`${base}Hair_SimpleParted.gltf`),
    loader.loadAsync(`${base}Hair_Beard.gltf`),
    loader.loadAsync(`${base}UAL1_Standard.glb`),
  ])
    .then(([maleGltf, femaleGltf, hBuzzed, hLong, hParted, hBeard, animGltf]) => {
      const clips = animGltf.animations ?? [];
      const idleClip = pickClip(clips, /^Idle_Loop$/i, 0) ?? pickClip(clips, /idle/i, 0);
      const walkClip = pickClip(clips, /^Walk_Loop$/i, 1) ?? pickClip(clips, /walk/i, 1);
      const interactClip =
        pickClip(clips, /PickUp_Table|Interact/i, 0) ??
        pickClip(clips, /pick|grab|reach/i, 0) ??
        idleClip;
      quaterniusAssets = {
        maleScene: maleGltf.scene,
        femaleScene: femaleGltf.scene,
        hairs: [hBuzzed.scene, hLong.scene, hParted.scene],
        beard: hBeard.scene,
        idleClip,
        walkClip,
        interactClip,
      };
      return quaterniusAssets;
    })
    .catch((err) => {
      console.warn('[CustomerRig] Quaternius GLTF load failed, keeping procedural fallback:', err);
      return null;
    });

  return quaterniusPromise;
}

interface WaypointGoal {
  x: number;
  z: number;
  pauseSec?: number;
  isGrab?: boolean;
  stareYaw?: number;
}

/**
 * Lightweight 2D occupancy grid + A* pathfinder for zero-stuck NPC routing
 * across the parking lot, front porch, store aisles, and customer bathroom.
 */
class NavGrid {
  private readonly minX = -15.5;
  private readonly minZ = -24.0;
  private readonly cellSize = 0.5;
  private readonly cols = 62;
  private readonly rows = 74;
  private readonly blocked: Uint8Array;

  constructor(fps: FpsController) {
    this.blocked = new Uint8Array(this.cols * this.rows);
    const obstacles = fps.getObstacles();
    const pad = 0.3;

    for (let r = 0; r < this.rows; r++) {
      const wz = this.minZ + (r + 0.5) * this.cellSize;
      for (let c = 0; c < this.cols; c++) {
        const wx = this.minX + (c + 0.5) * this.cellSize;

        // Carve front door and bathroom doorway openings so 0.5m cells stay passable
        const inFrontDoor = Math.abs(wx) <= 0.5 && wz >= -6.4 && wz <= -5.6;
        const inBathDoor = wx >= 3.05 && wx <= 3.95 && wz >= 6.05 && wz <= 6.95;
        if (inFrontDoor || inBathDoor) continue;

        // Strict employee-only behind-the-counter exclusion
        if (wx >= -2.95 - pad && wx <= 2.95 + pad && wz >= 1.8 - pad && wz <= 6.7 + pad) {
          this.blocked[r * this.cols + c] = 1;
          continue;
        }

        for (let i = 0; i < obstacles.length; i++) {
          const b = obstacles[i]!;
          if (wx >= b.minX - pad && wx <= b.maxX + pad && wz >= b.minZ - pad && wz <= b.maxZ + pad) {
            this.blocked[r * this.cols + c] = 1;
            break;
          }
        }
      }
    }
  }

  private toCol(x: number): number {
    return Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
  }

  private toRow(z: number): number {
    return Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
  }

  private isWalkable(c: number, r: number): boolean {
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return false;
    return this.blocked[r * this.cols + c] === 0;
  }

  private nearestWalkable(sc: number, sr: number): { c: number; r: number } {
    if (this.isWalkable(sc, sr)) return { c: sc, r: sr };
    for (let rad = 1; rad <= 8; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.abs(dc) !== rad && Math.abs(dr) !== rad) continue;
          const nc = sc + dc;
          const nr = sr + dr;
          if (this.isWalkable(nc, nr)) return { c: nc, r: nr };
        }
      }
    }
    return { c: sc, r: sr };
  }

  private hasLineOfSight(c0: number, r0: number, c1: number, r1: number): boolean {
    const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0)) * 2;
    if (steps === 0) return true;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const cc = Math.round(c0 + (c1 - c0) * t);
      const rr = Math.round(r0 + (r1 - r0) * t);
      if (!this.isWalkable(cc, rr)) return false;
    }
    return true;
  }

  findPath(sx: number, sz: number, gx: number, gz: number): { x: number; z: number }[] {
    const start = this.nearestWalkable(this.toCol(sx), this.toRow(sz));
    const goal = this.nearestWalkable(this.toCol(gx), this.toRow(gz));
    const total = this.cols * this.rows;
    const startIdx = start.r * this.cols + start.c;
    const goalIdx = goal.r * this.cols + goal.c;

    if (startIdx === goalIdx) return [{ x: gx, z: gz }];

    const gScore = new Float32Array(total).fill(1e9);
    const parent = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const open: number[] = [startIdx];
    gScore[startIdx] = 0;

    const dirs = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, 1.414],
      [1, -1, 1.414],
      [-1, 1, 1.414],
      [-1, -1, 1.414],
    ];

    let found = false;
    while (open.length > 0) {
      let bestPos = 0;
      let bestF = 1e9;
      for (let i = 0; i < open.length; i++) {
        const idx = open[i]!;
        const c = idx % this.cols;
        const r = Math.floor(idx / this.cols);
        const f = gScore[idx]! + Math.hypot(goal.c - c, goal.r - r);
        if (f < bestF) {
          bestF = f;
          bestPos = i;
        }
      }

      const curr = open[bestPos]!;
      open[bestPos] = open[open.length - 1]!;
      open.pop();

      if (curr === goalIdx) {
        found = true;
        break;
      }
      if (closed[curr]) continue;
      closed[curr] = 1;

      const cc = curr % this.cols;
      const cr = Math.floor(curr / this.cols);

      for (let d = 0; d < dirs.length; d++) {
        const [dc, dr, cost] = dirs[d]!;
        const nc = cc + dc!;
        const nr = cr + dr!;
        if (!this.isWalkable(nc, nr)) continue;
        // Prevent diagonal corner clipping
        if (dc !== 0 && dr !== 0 && (!this.isWalkable(cc + dc!, cr) || !this.isWalkable(cc, cr + dr!))) {
          continue;
        }
        const nIdx = nr * this.cols + nc;
        if (closed[nIdx]) continue;
        const tentG = gScore[curr]! + cost!;
        if (tentG < gScore[nIdx]!) {
          gScore[nIdx] = tentG;
          parent[nIdx] = curr;
          open.push(nIdx);
        }
      }
    }

    if (!found) return [{ x: gx, z: gz }];

    const rawCells: { c: number; r: number }[] = [];
    let cur = goalIdx;
    while (cur !== -1) {
      rawCells.push({ c: cur % this.cols, r: Math.floor(cur / this.cols) });
      if (cur === startIdx) break;
      cur = parent[cur]!;
    }
    rawCells.reverse();

    // Smooth path with greedy line-of-sight pruning
    const smoothed: { x: number; z: number }[] = [];
    let anchor = 0;
    while (anchor < rawCells.length - 1) {
      let next = rawCells.length - 1;
      while (next > anchor + 1) {
        if (this.hasLineOfSight(rawCells[anchor]!.c, rawCells[anchor]!.r, rawCells[next]!.c, rawCells[next]!.r)) {
          break;
        }
        next--;
      }
      if (next < rawCells.length - 1) {
        smoothed.push({
          x: this.minX + (rawCells[next]!.c + 0.5) * this.cellSize,
          z: this.minZ + (rawCells[next]!.r + 0.5) * this.cellSize,
        });
      }
      anchor = next;
    }
    smoothed.push({ x: gx, z: gz });
    return smoothed;
  }
}

const navGridCache = new WeakMap<FpsController, NavGrid>();
function getNavGrid(fps: FpsController): NavGrid {
  let grid = navGridCache.get(fps);
  if (!grid) {
    grid = new NavGrid(fps);
    navGridCache.set(fps, grid);
  }
  return grid;
}

function createTaperedLimbGeo(rTop: number, rMid: number, rBot: number, len: number): THREE.LatheGeometry {
  const half = len * 0.5;
  const pts = [
    new THREE.Vector2(0.002, -half - rBot * 0.45),
    new THREE.Vector2(rBot * 0.85, -half - rBot * 0.15),
    new THREE.Vector2(rBot, -half + len * 0.08),
    new THREE.Vector2(rMid, 0),
    new THREE.Vector2(rTop, half - len * 0.08),
    new THREE.Vector2(rTop * 0.85, half + rTop * 0.15),
    new THREE.Vector2(0.002, half + rTop * 0.45),
  ];
  return new THREE.LatheGeometry(pts, 12);
}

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
  private readonly vestMat: THREE.MeshStandardMaterial;
  private readonly vestMesh: THREE.Mesh;
  private readonly collarGroup = new THREE.Group();
  private readonly sleeveCuffL: THREE.Mesh;
  private readonly sleeveCuffR: THREE.Mesh;
  private readonly cashMesh: THREE.Mesh;
  private readonly carriedItemMesh: THREE.Mesh;
  private readonly counterItemMesh: THREE.Mesh;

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

  private gltfRoot: THREE.Group | null = null;
  private gltfMixer: THREE.AnimationMixer | null = null;
  private gltfHeadBone: THREE.Object3D | null = null;
  private gltfActions: {
    idle: THREE.AnimationAction | null;
    walk: THREE.AnimationAction | null;
    interact: THREE.AnimationAction | null;
  } = { idle: null, walk: null, interact: null };
  private activeGltfAction: THREE.AnimationAction | null = null;

  activeProfile: CustomerProfile | null = null;
  phase: CustomerPhase = 'idle_none';
  carSpot = { x: -4.2, z: -9.6 };

  private goals: WaypointGoal[] = [];
  private goalIndex = 0;
  private pathNeedsRebuild = false;
  private waypoints: WaypointGoal[] = [];
  private wpIndex = 0;
  private pauseTimer = 0;
  private grabTimer = 0;
  private reachT = 0;
  private walkDist = 0;
  private blinkTimer = 0;
  private headYaw = 0;
  private headPitch = 0;
  private bodyYaw = 0;
  private headSnapTimer = 0;
  private counterX = 0;
  private readonly scratchCol = { x: 0, z: 0 };
  private stuckTimer = 0;
  private slideSign = 1;

  // Adaptive AI state machine variables
  private walkSpeed = 2.25;
  private nervousTimer = 0;
  private fidgetTimer = 0;
  private watchCheckTimer = 0;
  private glanceAtRadioTimer = 0;
  private camLookTimer = 0;
  private patienceTimer = 18.0; // Adapts if player delays behind counter
  private isImpatient = false;
  private displayCheckDone = false;

  private queueIndex = 0;
  private queueOffsetZ = 0;
  private queueTargetX = 0;

  onDoorCross?: () => void;
  onBathroomDoorCross?: () => void;
  onArrivedAtCounter?: (rig: CustomerRig) => void;
  onEnteredCarToLeave?: () => void;
  private doorTriggeredIn = false;
  private doorTriggeredOut = false;
  private bathDoorTriggeredIn = false;
  private bathDoorTriggeredOut = false;

  constructor(scene: THREE.Scene) {
    this.group.userData.interactId = 'customer';

    const fabricBump = getSharedFabricBump();
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: '#445566',
      roughness: 0.78,
      bumpMap: fabricBump,
      bumpScale: 0.012,
    });
    this.trouserMat = new THREE.MeshStandardMaterial({
      color: '#1b2028',
      roughness: 0.86,
      bumpMap: fabricBump,
      bumpScale: 0.015,
    });
    this.headMat = new THREE.MeshStandardMaterial({ color: '#d8b498', roughness: 0.6 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.5 });
    const beltMat = new THREE.MeshStandardMaterial({ color: '#221b15', roughness: 0.45 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: '#c49b45', metalness: 0.75, roughness: 0.3 });

    this.pelvisGroup.position.set(0, 0.86, 0);
    this.group.add(this.pelvisGroup);

    const torsoPoints = [
      new THREE.Vector2(0.01, -0.14),
      new THREE.Vector2(0.21, -0.12),
      new THREE.Vector2(0.175, 0.04),
      new THREE.Vector2(0.22, 0.28),
      new THREE.Vector2(0.24, 0.42),
      new THREE.Vector2(0.11, 0.5),
      new THREE.Vector2(0.01, 0.51),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPoints, 18);
    torsoGeo.scale(1.12, 1.0, 0.68);
    const torsoMesh = new THREE.Mesh(torsoGeo, this.bodyMat);
    torsoMesh.castShadow = true;
    this.torsoGroup.add(torsoMesh);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.055, 16), beltMat);
    belt.scale.set(1.12, 1, 0.7);
    belt.position.y = 0.03;
    const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.018, 10), buckleMat);
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, 0.03, 0.138);
    this.torsoGroup.add(belt, buckle);

    this.vestMat = new THREE.MeshStandardMaterial({
      color: '#2c3540',
      roughness: 0.82,
      bumpMap: fabricBump,
      bumpScale: 0.015,
    });
    const vestGeo = new THREE.LatheGeometry(torsoPoints.slice(1, 6), 18, Math.PI * 0.14, Math.PI * 1.72);
    vestGeo.scale(1.17, 1.0, 0.72);
    this.vestMesh = new THREE.Mesh(vestGeo, this.vestMat);
    this.vestMesh.castShadow = true;
    this.torsoGroup.add(this.vestMesh);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.024, 8, 16), this.bodyMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.49, 0.01);
    this.torsoGroup.add(collar);

    const flapGeo = new THREE.ConeGeometry(0.055, 0.11, 6);
    const flapL = new THREE.Mesh(flapGeo, this.bodyMat);
    flapL.scale.set(1, 1, 0.32);
    flapL.position.set(-0.075, 0.45, 0.085);
    flapL.rotation.set(0.55, 0, -0.55);
    const flapR = flapL.clone();
    flapR.position.x = 0.075;
    flapR.rotation.z = 0.55;
    this.collarGroup.add(flapL, flapR);
    this.torsoGroup.add(this.collarGroup);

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

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), this.headMat);
    jaw.scale.set(0.9, 0.85, 0.94);
    jaw.position.set(0, 0.115, 0.025);
    this.headGroup.add(jaw);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.062, 10), this.headMat);
    nose.position.set(0, 0.182, 0.132);
    nose.rotation.x = 0.38;
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), this.headMat);
    noseTip.position.set(0, 0.158, 0.146);
    this.headGroup.add(nose, noseTip);

    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.013, 6, 12, Math.PI * 0.62), this.headMat);
    brow.rotation.x = Math.PI / 2;
    brow.rotation.z = -Math.PI * 0.31;
    brow.position.set(0, 0.228, 0.065);
    this.headGroup.add(brow);

    const earGeo = new THREE.SphereGeometry(0.03, 8, 8);
    const earL = new THREE.Mesh(earGeo, this.headMat);
    earL.scale.set(0.5, 1, 0.7);
    earL.position.set(-0.125, 0.185, 0);
    const earR = earL.clone();
    earR.position.x = 0.125;
    this.headGroup.add(earL, earR);

    this.hairMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.139, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshStandardMaterial({ color: '#2b211a', roughness: 0.85 }),
    );
    this.hairMesh.scale.set(0.94, 1.05, 1.0);
    this.hairMesh.position.set(0, 0.2, -0.01);
    this.headGroup.add(this.hairMesh);

    const eyeMat = new THREE.MeshBasicMaterial({ color: '#141414' });
    const eyeGeo = new THREE.SphereGeometry(0.019, 8, 8);
    this.eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeLeft.position.set(-0.048, 0.205, 0.122);
    this.eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeRight.position.set(0.048, 0.205, 0.122);
    this.headGroup.add(this.eyeLeft, this.eyeRight);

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

    const thighGeo = createTaperedLimbGeo(0.088, 0.076, 0.064, 0.32);
    const shinGeo = createTaperedLimbGeo(0.065, 0.058, 0.044, 0.32);
    const bootShaftGeo = new THREE.CylinderGeometry(0.052, 0.056, 0.08, 12);
    const bootToeGeo = new THREE.SphereGeometry(0.058, 12, 10);

    const buildLeg = (
      hipPivot: THREE.Group,
      kneePivot: THREE.Group,
      anklePivot: THREE.Group,
      sideX: number,
    ): void => {
      hipPivot.position.set(sideX, -0.06, 0);
      hipPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), this.trouserMat));
      const thigh = new THREE.Mesh(thighGeo, this.trouserMat);
      thigh.position.y = -0.19;
      thigh.castShadow = true;
      hipPivot.add(thigh);

      kneePivot.position.set(0, -0.38, 0);
      kneePivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 8), this.trouserMat));
      const shin = new THREE.Mesh(shinGeo, this.trouserMat);
      shin.position.y = -0.19;
      shin.castShadow = true;
      kneePivot.add(shin);

      anklePivot.position.set(0, -0.35, 0);
      const bootShaft = new THREE.Mesh(bootShaftGeo, bootMat);
      bootShaft.position.set(0, -0.005, 0);
      const bootToe = new THREE.Mesh(bootToeGeo, bootMat);
      bootToe.scale.set(0.95, 0.72, 1.85);
      bootToe.position.set(0, -0.032, 0.052);
      bootShaft.castShadow = true;
      bootToe.castShadow = true;
      anklePivot.add(bootShaft, bootToe);
      kneePivot.add(anklePivot);
      hipPivot.add(kneePivot);
      this.pelvisGroup.add(hipPivot);
    };
    buildLeg(this.hipL, this.kneeL, this.ankleL, -0.12);
    buildLeg(this.hipR, this.kneeR, this.ankleR, 0.12);

    this.extraFingerMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0075, 0.056, 4, 6),
      this.headMat,
    );
    this.extraFingerMesh.rotation.x = Math.PI / 2;

    this.carriedItemMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.18, 0.1),
      new THREE.MeshStandardMaterial({ color: '#d87a38', roughness: 0.45 }),
    );
    this.carriedItemMesh.visible = false;

    const upperArmGeo = createTaperedLimbGeo(0.062, 0.054, 0.048, 0.25);
    const forearmGeo = createTaperedLimbGeo(0.049, 0.043, 0.034, 0.23);
    const cuffGeo = new THREE.TorusGeometry(0.048, 0.012, 6, 12);
    this.sleeveCuffL = new THREE.Mesh(cuffGeo, this.bodyMat);
    this.sleeveCuffR = new THREE.Mesh(cuffGeo, this.bodyMat);

    const buildArm = (
      shoulderPivot: THREE.Group,
      elbowPivot: THREE.Group,
      sideX: number,
      withHandDetails: boolean,
      cuffMesh: THREE.Mesh,
    ): void => {
      shoulderPivot.position.set(sideX, 0.42, 0);
      shoulderPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), this.bodyMat));
      const upperArm = new THREE.Mesh(upperArmGeo, this.bodyMat);
      upperArm.position.y = -0.15;
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      elbowPivot.position.set(0, -0.3, 0);
      elbowPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), this.bodyMat));
      const forearm = new THREE.Mesh(forearmGeo, this.headMat);
      forearm.position.y = -0.14;
      forearm.castShadow = true;
      elbowPivot.add(forearm);

      cuffMesh.rotation.x = Math.PI / 2;
      cuffMesh.position.y = -0.09;
      elbowPivot.add(cuffMesh);

      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.28, 0.02);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), this.headMat);
      palm.scale.set(0.95, 0.48, 1.05);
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
        this.carriedItemMesh.position.set(0, -0.06, 0.07);
        handGroup.add(this.extraFingerMesh, this.carriedItemMesh);
      }

      elbowPivot.add(handGroup);
      shoulderPivot.add(elbowPivot);
      this.torsoGroup.add(shoulderPivot);
    };
    buildArm(this.shoulderL, this.elbowL, -0.28, false, this.sleeveCuffL);
    buildArm(this.shoulderR, this.elbowR, 0.28, true, this.sleeveCuffR);

    this.cashMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.075),
      new THREE.MeshStandardMaterial({ color: '#708c69', side: THREE.DoubleSide }),
    );
    this.cashMesh.rotation.x = -Math.PI / 2;
    this.cashMesh.position.set(0.24, 1.035, 0.72);
    this.group.add(this.cashMesh);

    this.counterItemMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.19, 0.11),
      new THREE.MeshStandardMaterial({ color: '#d87a38', roughness: 0.45 }),
    );
    this.counterItemMesh.position.set(-0.18, 1.12, 0.72);
    this.group.add(this.counterItemMesh);

    this.shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, 18),
      new THREE.MeshBasicMaterial({ color: '#030406', transparent: true, opacity: 0.52 }),
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.014;
    this.group.add(this.shadowMesh);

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

    const fpGeo = new THREE.PlaneGeometry(0.14, 0.26);
    const fpMat = new THREE.MeshBasicMaterial({
      color: '#111824',
      transparent: true,
      opacity: 0.72,
    });
    for (let i = 0; i < 10; i++) {
      const fp = new THREE.Mesh(fpGeo, fpMat);
      fp.rotation.x = -Math.PI / 2;
      fp.position.set(i % 2 === 0 ? -0.14 : 0.14, 0.012, -5.2 + i * 0.65);
      this.footprintsGroup.add(fp);
    }
    scene.add(this.footprintsGroup);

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

    scene.add(this.group);
    this.setCustomer(null);

    void loadQuaterniusAssets().then((assets) => {
      if (assets && this.activeProfile && !this.gltfRoot) {
        this.applyQuaterniusMesh(assets, this.activeProfile);
      }
    });
  }

  private clearQuaterniusMesh(): void {
    if (this.gltfMixer) {
      this.gltfMixer.stopAllAction();
      this.gltfMixer = null;
    }
    if (this.gltfRoot) {
      this.group.remove(this.gltfRoot);
      this.gltfRoot = null;
    }
    this.gltfHeadBone = null;
    this.gltfActions = { idle: null, walk: null, interact: null };
    this.activeGltfAction = null;
    this.pelvisGroup.visible = true;
  }

  private applyQuaterniusMesh(assets: QuaterniusAssets, profile: CustomerProfile): void {
    this.clearQuaterniusMesh();

    let hash = 0;
    const key = `${profile.id}:${profile.name}`;
    for (let i = 0; i < key.length; i++) {
      hash = (hash * 31 + key.charCodeAt(i)) | 0;
    }
    hash = Math.abs(hash);

    const isFemale = hash % 2 === 1;
    const baseScene = isFemale ? assets.femaleScene : assets.maleScene;
    const cloned = SkeletonUtils.clone(baseScene) as THREE.Group;

    // Normalize height to ~1.76m and ground at y = 0
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    box.getSize(size);
    const normScale = size.y > 0.2 ? 1.76 / size.y : 1;
    cloned.scale.setScalar(normScale);
    cloned.position.y = -box.min.y * normScale;

    const ruralOutfitPalette = ['#3a4a5e', '#4d5744', '#5c4938', '#3c4048', '#6b5b4b', '#523838', '#465458'];
    const mutedCoat = new THREE.Color(ruralOutfitPalette[hash % ruralOutfitPalette.length]!);
    const coatColor = new THREE.Color(profile.coatColor).lerp(mutedCoat, 0.72);
    const skinColor = new THREE.Color(profile.skinColor);
    const hasNoBlink = profile.tells.some((t) => t.id === 'no_blink');

    let headBone: THREE.Object3D | null = null;
    cloned.traverse((obj) => {
      if ((obj as THREE.Bone).isBone && /head/i.test(obj.name) && !headBone) {
        headBone = obj;
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const cloneMat = (m: THREE.Material): THREE.Material => {
        const cm = m.clone();
        const std = cm as THREE.MeshStandardMaterial;
        if (std.color) {
          const matName = `${mesh.name} ${std.name}`.toLowerCase();
          if (/eye/.test(matName)) {
            if (hasNoBlink || profile.isMonster) {
              std.color.set(hasNoBlink ? '#f5f7fa' : '#ffcf9c');
            }
          } else if (/skin|head|face|hand|neck/.test(matName)) {
            std.color.lerp(skinColor, 0.72);
          } else {
            std.color.lerp(coatColor, 0.72);
          }
        }
        return cm;
      };

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(cloneMat);
      } else if (mesh.material) {
        mesh.material = cloneMat(mesh.material);
      }
    });

    // Attach hair variant (+ optional beard for male characters)
    const hairIdx = profile.hat !== 'none' ? 0 : hash % assets.hairs.length;
    const hairTemplate = assets.hairs[hairIdx];
    if (hairTemplate) {
      const hairClone = hairTemplate.clone(true);
      const hairColors = ['#231a14', '#3b2b20', '#5a4230', '#18181b', '#6d6965'];
      const hairTint = new THREE.Color(hairColors[hash % hairColors.length]!);
      hairClone.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          if (m.material && !Array.isArray(m.material)) {
            const hm = m.material.clone() as THREE.MeshStandardMaterial;
            if (hm.color) hm.color.lerp(hairTint, 0.75);
            m.material = hm;
          }
        }
      });
      if (headBone) {
        (headBone as THREE.Object3D).add(hairClone);
      } else {
        hairClone.position.set(0, 1.54 / normScale, 0);
        cloned.add(hairClone);
      }
    }

    if (!isFemale && hash % 3 === 0) {
      const beardClone = assets.beard.clone(true);
      if (headBone) {
        (headBone as THREE.Object3D).add(beardClone);
      } else {
        beardClone.position.set(0, 1.48 / normScale, 0);
        cloned.add(beardClone);
      }
    }

    this.gltfHeadBone = headBone;
    this.gltfRoot = cloned;
    this.group.add(cloned);
    this.pelvisGroup.visible = false;

    const mixer = new THREE.AnimationMixer(cloned);
    this.gltfMixer = mixer;
    this.gltfActions = {
      idle: assets.idleClip ? mixer.clipAction(assets.idleClip) : null,
      walk: assets.walkClip ? mixer.clipAction(assets.walkClip) : null,
      interact: assets.interactClip ? mixer.clipAction(assets.interactClip) : null,
    };

    if (this.gltfActions.idle) {
      this.gltfActions.idle.play();
      this.activeGltfAction = this.gltfActions.idle;
    }
  }

  hasMirrorAnomaly(): boolean {
    return this.activeProfile?.tells.some((t) => t.id === 'mirror_anomaly') ?? false;
  }

  setCustomer(profile: CustomerProfile | null, carSpot?: { x: number; z: number }): void {
    this.activeProfile = profile;
    if (carSpot) this.carSpot = { ...carSpot };
    this.footprintsGroup.visible = false;
    this.breathGroup.visible = false;
    this.extraFingerMesh.visible = false;
    this.carriedItemMesh.visible = false;
    this.counterItemMesh.visible = false;
    this.cashMesh.visible = false;
    this.headSnapTimer = 0;
    this.pauseTimer = 0;
    this.stuckTimer = 0;
    this.slideSign = 1;
    this.queueIndex = 0;
    this.queueOffsetZ = 0;
    this.queueTargetX = 0;
    this.patienceTimer = profile?.isRedHerring ? 12.0 : 18.0;
    this.isImpatient = false;
    this.nervousTimer = profile?.isRedHerring ? 3.5 : 0;
    this.fidgetTimer = 0;
    this.watchCheckTimer = 0;
    this.glanceAtRadioTimer = 0;
    this.camLookTimer = 0;
    this.displayCheckDone = false;
    this.walkSpeed = 1.05 + Math.random() * 0.25;

    if (!profile) {
      this.clearQuaterniusMesh();
      this.phase = 'idle_none';
      this.group.visible = false;
      return;
    }

    if (quaterniusAssets) {
      this.applyQuaterniusMesh(quaterniusAssets, profile);
    } else {
      this.clearQuaterniusMesh();
    }

    this.phase = 'driving_in';
    this.group.visible = false;
    this.reachT = 0;
    this.walkDist = 0;
    this.doorTriggeredIn = false;
    this.doorTriggeredOut = false;
    this.bathDoorTriggeredIn = false;
    this.bathDoorTriggeredOut = false;

    this.bodyMat.color.set(profile.coatColor);
    this.headMat.color.set(profile.skinColor);
    this.glassesGroup.visible = profile.hasGlasses;
    this.lapelGroup.visible = profile.coat === 'suit' || profile.coat === 'trench';
    const hasVest = profile.coat === 'flannel' || profile.coat === 'jacket';
    this.vestMesh.visible = hasVest;
    this.collarGroup.visible = profile.coat === 'flannel' || profile.coat === 'jacket';
    this.sleeveCuffL.visible = hasVest;
    this.sleeveCuffR.visible = hasVest;
    this.vestMat.color.set(profile.coat === 'flannel' ? '#2c3540' : '#4a3a2c');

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
    // Keep footprints hidden until the customer actually steps inside the store
    this.footprintsGroup.visible = false;
    this.breathGroup.visible = hasTell('cold_breath');
    this.extraFingerMesh.visible = hasTell('extra_fingers');
    this.shadowMesh.visible = !hasTell('wrong_shadow');
    this.camShadowFigure.visible = hasTell('cam_silhouette_shift');

    const eyeMat = this.eyeLeft.material as THREE.MeshBasicMaterial;
    if (hasTell('no_blink') || profile.isMonster) {
      eyeMat.color.set(hasTell('no_blink') ? '#f5f7fa' : '#ffcf9c');
      this.eyeLeft.scale.setScalar(hasTell('no_blink') ? 1.35 : 1.1);
      this.eyeRight.scale.setScalar(hasTell('no_blink') ? 1.35 : 1.1);
    } else {
      eyeMat.color.set('#141414');
      this.eyeLeft.scale.setScalar(1);
      this.eyeRight.scale.setScalar(1);
    }

    const cashMat = this.cashMesh.material as THREE.MeshStandardMaterial;
    cashMat.color.set(hasTell('wrong_currency') ? '#9e4c4c' : '#708c69');
  }

  beginStoreEntry(slotIndex: number, queueIndex = 0): void {
    this.queueIndex = queueIndex;
    this.queueOffsetZ = queueIndex * 1.45; // Staggered standing in line behind each other
    this.queueTargetX = queueIndex === 0 ? 0 : (queueIndex % 2 === 1 ? -0.24 : 0.24);
    this.counterX = this.queueTargetX;
    this.phase = 'wandering';
    this.group.visible = true;
    this.group.position.set(this.carSpot.x, 0, this.carSpot.z + 1.3);
    this.bodyYaw = 0;
    this.group.rotation.y = 0;

    const goals: WaypointGoal[] = [];
    const isMonster = this.activeProfile?.isMonster ?? false;

    // Monsters sometimes linger outside by the pumps staring through the glass
    if (isMonster && Math.random() < 0.55) {
      goals.push({ x: -1.8, z: -7.5, pauseSec: 2.2, stareYaw: 0 });
    }

    // Enter front door
    goals.push({ x: 0, z: -4.0 });

    // Optional bathroom visit (routed by 2D NavGrid through doorway)
    if (slotIndex % 2 === 1 || Math.random() < 0.45) {
      goals.push({ x: 2.2, z: 9.2, pauseSec: 2.6 });
    }

    // Spooky storage-door stare for monsters
    if (isMonster && Math.random() < 0.65) {
      goals.push({ x: 5.9, z: 5.4, pauseSec: 2.2, stareYaw: 0 });
    }

    // Browse multiple rural station stations (cooler, shelves, coffee, roller grill)
    const chillPause = (): number => 2.5 + Math.random() * 2.0;
    if (slotIndex % 3 === 0) {
      goals.push({ x: -5.5, z: 4.3, pauseSec: chillPause() }); // Coffee station
      goals.push({ x: -3.2, z: -1.2, pauseSec: chillPause(), isGrab: true }); // Center-left shelf
    } else if (slotIndex % 3 === 1) {
      goals.push({ x: 1.55, z: 1.35, pauseSec: chillPause() }); // Roller grill
      goals.push({ x: 6.2, z: -0.8, pauseSec: chillPause(), isGrab: true }); // Drink cooler
    } else {
      goals.push({ x: 6.2, z: -2.4, pauseSec: chillPause() }); // Cooler
      goals.push({ x: -3.2, z: -1.2, pauseSec: chillPause(), isGrab: true }); // Shelf grab
    }

    this.goals = goals;
    this.goalIndex = 0;
    this.waypoints = [];
    this.wpIndex = 0;
    this.pathNeedsRebuild = true;
    this.stuckTimer = 0;
  }

  // Adaptive reaction when radio is playing or static sounds trigger
  triggerRadioReaction(): void {
    if (!this.activeProfile) return;
    if (this.activeProfile.isMonster) {
      this.glanceAtRadioTimer = 2.4; // Glances towards the counter radio suspiciously
      this.headSnapTimer = 0.35;
    } else {
      this.fidgetTimer = 1.6; // Human shoppers hum or look around
      this.nervousTimer = Math.max(this.nervousTimer, 1.8);
    }
  }

  // Adaptive reaction when player inspects CCTV, mirror, register, or stares
  triggerObservationReaction(source: 'cctv' | 'mirror' | 'register' | 'dialogue' | 'stare'): void {
    if (!this.activeProfile) return;
    if (this.activeProfile.isMonster) {
      if (source === 'cctv') {
        this.camLookTimer = 2.0;
      } else if (source === 'mirror' || source === 'stare') {
        this.headSnapTimer = 0.55;
      } else {
        this.glanceAtRadioTimer = 1.4;
      }
    } else {
      this.nervousTimer = Math.max(this.nervousTimer, 2.8);
      this.fidgetTimer = Math.max(this.fidgetTimer, 1.5);
      if (source === 'stare' || source === 'register') {
        this.watchCheckTimer = 1.6;
      }
    }
  }

  // Dynamically manifest an escalated mimic tell
  escalateTell(tellId: string): void {
    if (tellId === 'cold_breath') {
      this.breathGroup.visible = true;
    } else if (tellId === 'cam_silhouette_shift') {
      this.camShadowFigure.visible = true;
    } else if (tellId === 'no_blink') {
      const eyeMat = this.eyeLeft.material as THREE.MeshBasicMaterial;
      eyeMat.color.set('#f5f7fa');
      this.eyeLeft.scale.setScalar(1.35);
      this.eyeRight.scale.setScalar(1.35);
    }
  }

  promoteToCounterCenter(queuePos = 0): void {
    this.queueIndex = queuePos;
    this.queueOffsetZ = queuePos * 1.45;
    this.queueTargetX = queuePos === 0 ? 0 : (queuePos % 2 === 1 ? -0.24 : 0.24);
    this.counterX = this.queueTargetX;
    const targetZ = Math.min(1.65, 1.55 - this.queueOffsetZ);

    if (this.phase === 'at_counter' || this.phase === 'walking_to_counter') {
      this.phase = 'walking_to_counter';
      this.goals = [{ x: this.counterX, z: targetZ }];
      this.goalIndex = 0;
      this.waypoints = [];
      this.wpIndex = 0;
      this.pathNeedsRebuild = true;
    }
  }

  startLeaving(): void {
    if (!this.activeProfile) return;
    this.phase = 'leaving_to_car';
    this.footprintsGroup.visible = false;
    this.counterItemMesh.visible = false;
    this.cashMesh.visible = false;
    this.carriedItemMesh.visible = true;
    this.goals = [{ x: this.carSpot.x, z: this.carSpot.z + 1.3 }];
    this.goalIndex = 0;
    this.waypoints = [];
    this.wpIndex = 0;
    this.pathNeedsRebuild = true;
    this.stuckTimer = 0;
  }

  private advanceWaypoint(): void {
    this.wpIndex++;
    if (this.wpIndex >= this.waypoints.length) {
      this.goalIndex++;
      if (this.goalIndex < this.goals.length) {
        this.waypoints = [];
        this.wpIndex = 0;
        this.pathNeedsRebuild = true;
        return;
      }
      if (this.phase === 'wandering') {
        this.phase = 'grabbing_item';
        this.grabTimer = 0;
      } else if (this.phase === 'walking_to_counter') {
        const lineZ = Math.min(1.65, 1.55 - this.queueOffsetZ);
        const distToRegister = Math.hypot(
          this.group.position.x - this.counterX,
          this.group.position.z - lineZ,
        );
        if (distToRegister <= 0.85) {
          this.phase = 'at_counter';
          this.reachT = 0;
          this.onArrivedAtCounter?.(this);
        } else {
          this.goals = [{ x: this.counterX, z: lineZ }];
          this.goalIndex = 0;
          this.waypoints = [];
          this.wpIndex = 0;
          this.pathNeedsRebuild = true;
        }
      } else if (this.phase === 'leaving_to_car') {
        this.phase = 'driving_out';
        this.group.visible = false;
        this.onEnteredCarToLeave?.();
      }
    }
  }

  private enforceCounterBoundary(x: number, z: number): { x: number; z: number } {
    // Employee-only area behind the counter: 1.80 < z < 6.70, -2.95 < x < 2.95
    if (z > 1.8 && z < 6.7 && x > -2.95 && x < 2.95) {
      const penFront = z - 1.78;
      const penBack = 6.72 - z;
      const penLeft = x - -2.97;
      const penRight = 2.97 - x;
      const minPen = Math.min(penFront, penBack, penLeft, penRight);
      if (minPen === penFront) return { x, z: 1.78 };
      if (minPen === penBack) return { x, z: 6.72 };
      if (minPen === penLeft) return { x: -2.97, z };
      return { x: 2.97, z };
    }
    return { x, z };
  }

  update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    fps: FpsController,
    siblingPositions?: readonly THREE.Vector3[],
  ): void {
    if (!this.activeProfile) return;
    const damp = 1 - Math.exp(-9 * dt);
    let moving = false;

    if (this.nervousTimer > 0) this.nervousTimer = Math.max(0, this.nervousTimer - dt);
    if (this.watchCheckTimer > 0) this.watchCheckTimer = Math.max(0, this.watchCheckTimer - dt);
    if (this.camLookTimer > 0) this.camLookTimer = Math.max(0, this.camLookTimer - dt);

    // Periodic 180-deg head snap for monsters while wandering
    if (this.activeProfile.isMonster && this.phase === 'wandering') {
      if (this.headSnapTimer > 0) {
        this.headSnapTimer -= dt;
      } else if (Math.random() < dt * 0.22) {
        this.headSnapTimer = 0.85;
      }
    } else if (this.headSnapTimer > 0) {
      this.headSnapTimer = Math.max(0, this.headSnapTimer - dt);
    }

    if (
      this.phase === 'wandering' ||
      this.phase === 'walking_to_counter' ||
      this.phase === 'leaving_to_car'
    ) {
      if (this.pathNeedsRebuild && this.goalIndex < this.goals.length) {
        this.pathNeedsRebuild = false;
        const g = this.goals[this.goalIndex]!;
        const path = getNavGrid(fps).findPath(this.group.position.x, this.group.position.z, g.x, g.z);
        this.waypoints = path.map((pt, idx) =>
          idx === path.length - 1
            ? { x: pt.x, z: pt.z, pauseSec: g.pauseSec, isGrab: g.isGrab, stareYaw: g.stareYaw }
            : { x: pt.x, z: pt.z },
        );
        this.wpIndex = 0;
      }

      if (this.pauseTimer > 0) {
        this.pauseTimer -= dt;
      } else {
        const target = this.waypoints[this.wpIndex];
        if (target) {
          const dx = target.x - this.group.position.x;
          const dz = target.z - this.group.position.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 0.24) {
            this.stuckTimer = 0;
            if (target.pauseSec && target.pauseSec > 0) {
              this.pauseTimer = target.pauseSec;
              if (target.stareYaw !== undefined) {
                this.bodyYaw = target.stareYaw;
                this.group.rotation.y = this.bodyYaw;
              }
              target.pauseSec = 0;
            } else if (target.isGrab) {
              this.phase = 'grabbing_item';
              this.grabTimer = 0;
            } else {
              this.advanceWaypoint();
            }
          } else {
            moving = true;
            const prevX = this.group.position.x;
            const prevZ = this.group.position.z;
            const step = Math.min(dist, this.walkSpeed * dt);
            let dirX = dx / dist;
            let dirZ = dz / dist;

            // Stuck-recovery steering: slide tangentially around obstacles/siblings
            if (this.stuckTimer > 0.15) {
              const perpX = -dirZ * this.slideSign;
              const perpZ = dirX * this.slideSign;
              dirX = dirX * 0.45 + perpX * 0.89;
              dirZ = dirZ * 0.45 + perpZ * 0.89;
            }

            let nx = prevX + dirX * step;
            let nz = prevZ + dirZ * step;

            // Soft NPC-to-NPC separation so concurrent shoppers never clip
            if (siblingPositions) {
              for (let s = 0; s < siblingPositions.length; s++) {
                const other = siblingPositions[s]!;
                if (other === this.group.position) continue;
                const ox = nx - other.x;
                const oz = nz - other.z;
                const od = Math.hypot(ox, oz);
                if (od > 0.001 && od < 0.85) {
                  const push = (0.85 - od) * 0.45;
                  nx += (ox / od) * push;
                  nz += (oz / od) * push;
                }
              }
            }

            if (nz > -5.5 && nz < 11.4) {
              fps.resolveCircleCollision(nx, nz, 0.32, this.scratchCol, false, true);
              const clamped = this.enforceCounterBoundary(this.scratchCol.x, this.scratchCol.z);
              this.group.position.x = clamped.x;
              this.group.position.z = clamped.z;
            } else {
              this.group.position.x = nx;
              this.group.position.z = nz;
            }

            const moved = Math.hypot(this.group.position.x - prevX, this.group.position.z - prevZ);
            if (moved < step * 0.25) {
              this.stuckTimer += dt;
              if (this.stuckTimer > 1.0) {
                this.stuckTimer = 0;
                this.slideSign *= -1;
                this.pathNeedsRebuild = true;
              }
            } else {
              this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);
            }

            const targetBodyYaw = Math.atan2(dx, dz);
            let diff = targetBodyYaw - this.bodyYaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.bodyYaw += diff * Math.min(1, dt * 8);
            this.group.rotation.y = this.bodyYaw;

            if (!this.doorTriggeredIn && this.phase === 'wandering' && this.group.position.z > -6.8) {
              this.doorTriggeredIn = true;
              if (this.activeProfile.tells.some((t) => t.id === 'wet_footprints')) {
                this.footprintsGroup.visible = true;
              }
              this.onDoorCross?.();
            }
            if (!this.bathDoorTriggeredIn && this.group.position.z > 5.8 && this.group.position.x < 4.7) {
              this.bathDoorTriggeredIn = true;
              this.onBathroomDoorCross?.();
            }
            if (
              this.bathDoorTriggeredIn &&
              !this.bathDoorTriggeredOut &&
              this.group.position.z < 6.8 &&
              this.group.position.x < 4.7 &&
              this.wpIndex > 4
            ) {
              this.bathDoorTriggeredOut = true;
              this.onBathroomDoorCross?.();
            }
            if (!this.doorTriggeredOut && this.phase === 'leaving_to_car' && this.group.position.z < -5.3) {
              this.doorTriggeredOut = true;
              this.onDoorCross?.();
            }

            this.walkDist += step;
          }
        }
      }
    } else if (this.phase === 'grabbing_item') {
      this.grabTimer += dt;
      const reachCurve = Math.sin(Math.min(1, this.grabTimer / 1.1) * Math.PI);
      this.shoulderR.rotation.x += (-1.25 * reachCurve - this.shoulderR.rotation.x) * damp;
      this.elbowR.rotation.x += (-0.3 * reachCurve - this.elbowR.rotation.x) * damp;
      if (this.grabTimer > 0.55) this.carriedItemMesh.visible = true;
      if (this.grabTimer >= 1.15) {
        this.phase = 'walking_to_counter';
        const lineZ = Math.min(1.65, 1.55 - this.queueOffsetZ);
        this.goals = [{ x: this.counterX, z: lineZ }];
        this.goalIndex = 0;
        this.waypoints = [];
        this.wpIndex = 0;
        this.pathNeedsRebuild = true;
        this.stuckTimer = 0;
      }
    } else if (this.phase === 'at_counter') {
      let diff = 0 - this.bodyYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.bodyYaw += diff * Math.min(1, dt * 8);
      this.group.rotation.y = this.bodyYaw;

      // Adaptive patience / nervousness timer at counter
      this.patienceTimer -= dt;
      if (this.patienceTimer <= 0) {
        this.isImpatient = true;
      }

      // If delayed very long while waiting at front, step aside briefly to check the roller grill
      if (this.queueIndex === 0 && this.patienceTimer < -9 && !this.displayCheckDone) {
        this.displayCheckDone = true;
        this.phase = 'walking_to_counter';
        this.goals = [
          { x: 1.55, z: 1.35, pauseSec: 2.0, stareYaw: 0 },
          { x: this.counterX, z: 1.55 },
        ];
        this.goalIndex = 0;
        this.waypoints = [];
        this.wpIndex = 0;
        this.pathNeedsRebuild = true;
        return;
      }

      const isFront = this.queueIndex === 0;
      this.reachT = Math.min(1, this.reachT + dt * 2.0);
      const rEase = 1 - Math.pow(1 - this.reachT, 2);
      if (isFront && this.reachT > 0.65) {
        this.carriedItemMesh.visible = false;
        this.counterItemMesh.visible = true;
        this.cashMesh.visible = true;
      } else {
        this.carriedItemMesh.visible = true;
        this.counterItemMesh.visible = false;
        this.cashMesh.visible = false;
      }

      const isNervous = this.isImpatient || this.nervousTimer > 0;
      const breathSpeed = isNervous ? 3.4 : 2.0;
      const breath = Math.sin(elapsed * breathSpeed);
      const sway = Math.sin(elapsed * (isNervous ? 1.45 : 0.85)) * (isNervous ? 0.038 : 0.018);
      this.pelvisGroup.position.y = 0.86 + breath * 0.006;
      this.pelvisGroup.position.x = Math.sin(elapsed * 0.7 + this.queueIndex) * 0.018;
      this.torsoGroup.scale.set(1 + breath * 0.012, 1, 1 + breath * 0.014);
      this.torsoGroup.rotation.y += (sway - this.torsoGroup.rotation.y) * damp;
      this.torsoGroup.rotation.z += (sway * 0.5 - this.torsoGroup.rotation.z) * damp;

      // Impatient / nervous fidgeting: taps foot, checks wristwatch
      if (isNervous) {
        this.fidgetTimer += dt;
        const footTap = Math.sin(this.fidgetTimer * 12) * 0.12;
        this.ankleR.rotation.x += (footTap - this.ankleR.rotation.x) * damp;
        if (this.watchCheckTimer <= 0 && Math.sin(this.fidgetTimer * 0.9) > 0.95) {
          this.watchCheckTimer = 1.5;
        }
      }

      if (this.watchCheckTimer > 0) {
        // Raise left forearm to check wristwatch
        this.shoulderL.rotation.x += (-0.75 - this.shoulderL.rotation.x) * damp;
        this.elbowL.rotation.x += (-1.15 - this.elbowL.rotation.x) * damp;
      } else {
        this.shoulderL.rotation.x += (-0.06 + breath * 0.02 - this.shoulderL.rotation.x) * damp;
        this.elbowL.rotation.x += (-0.18 - this.elbowL.rotation.x) * damp;
      }

      if (isFront) {
        this.shoulderR.rotation.x += (-1.08 * rEase - this.shoulderR.rotation.x) * damp;
        this.elbowR.rotation.x += (-0.35 * rEase - this.elbowR.rotation.x) * damp;
      } else {
        this.shoulderR.rotation.x += (-0.55 - this.shoulderR.rotation.x) * damp;
        this.elbowR.rotation.x += (-0.72 - this.elbowR.rotation.x) * damp;
      }
    }

    if (moving) {
      const walkPhase = this.walkDist * 4.2;
      const swing = Math.sin(walkPhase) * 0.48;
      this.hipL.rotation.x += (swing - this.hipL.rotation.x) * damp;
      this.hipR.rotation.x += (-swing - this.hipR.rotation.x) * damp;
      this.kneeL.rotation.x += (Math.max(0, -swing * 0.8) - this.kneeL.rotation.x) * damp;
      this.kneeR.rotation.x += (Math.max(0, swing * 0.8) - this.kneeR.rotation.x) * damp;
      this.ankleL.rotation.x += (-swing * 0.25 - this.ankleL.rotation.x) * damp;
      this.ankleR.rotation.x += (swing * 0.25 - this.ankleR.rotation.x) * damp;

      this.shoulderL.rotation.x += (-swing * 0.55 - this.shoulderL.rotation.x) * damp;
      this.shoulderR.rotation.x +=
        ((this.carriedItemMesh.visible ? -0.65 : swing * 0.55) - this.shoulderR.rotation.x) * damp;
      this.elbowL.rotation.x += (-0.28 - this.elbowL.rotation.x) * damp;
      this.elbowR.rotation.x +=
        ((this.carriedItemMesh.visible ? -0.75 : -0.28) - this.elbowR.rotation.x) * damp;
      this.pelvisGroup.position.x = 0;
      this.pelvisGroup.position.y = 0.86 + Math.abs(Math.cos(walkPhase)) * 0.032;
      this.torsoGroup.rotation.y = Math.sin(walkPhase) * 0.045;
    } else if (this.phase !== 'grabbing_item') {
      this.hipL.rotation.x += (0 - this.hipL.rotation.x) * damp;
      this.hipR.rotation.x += (0 - this.hipR.rotation.x) * damp;
      this.kneeL.rotation.x += (0 - this.kneeL.rotation.x) * damp;
      this.kneeR.rotation.x += (0 - this.kneeR.rotation.x) * damp;
      this.ankleL.rotation.x += (0 - this.ankleL.rotation.x) * damp;
      this.ankleR.rotation.x += (0 - this.ankleR.rotation.x) * damp;
    }

    // Head tracking / adaptive radio glance / CCTV camera look / 180-deg monster snap
    let targetYaw = 0;
    let targetPitch = 0;
    if (this.headSnapTimer > 0) {
      targetYaw = Math.PI;
    } else if (this.camLookTimer > 0) {
      targetYaw = 0.65;
      targetPitch = -0.38; // Glances up toward the ceiling CCTV camera
    } else if (this.glanceAtRadioTimer > 0) {
      this.glanceAtRadioTimer -= dt;
      targetYaw = -0.72; // Suspiciously glaring at the radio on the counter
      targetPitch = -0.15;
    } else if (this.watchCheckTimer > 0 && this.phase === 'at_counter') {
      targetYaw = -0.35;
      targetPitch = 0.35;
    } else if (this.phase === 'at_counter') {
      const dx = playerPos.x - this.group.position.x;
      const dz = playerPos.z - this.group.position.z;
      const dy = playerPos.y - 1.65;
      if (this.queueIndex > 0 && Math.hypot(dx, dz) > 2.8) {
        // Queued shoppers glance around naturally while waiting
        targetYaw = Math.sin(elapsed * 0.65 + this.queueIndex * 1.7) * 0.42;
        targetPitch = Math.sin(elapsed * 0.4) * 0.08;
      } else {
        targetYaw = Math.max(-0.55, Math.min(0.55, Math.atan2(dx, Math.max(0.5, dz))));
        targetPitch = Math.max(-0.25, Math.min(0.25, -dy * 0.2));
      }
    } else if (this.phase === 'wandering') {
      const pDist = Math.hypot(playerPos.x - this.group.position.x, playerPos.z - this.group.position.z);
      if (pDist < 2.6) {
        const dx = playerPos.x - this.group.position.x;
        const dz = playerPos.z - this.group.position.z;
        const relYaw = Math.atan2(dx, dz) - this.bodyYaw;
        targetYaw = Math.max(-0.6, Math.min(0.6, Math.atan2(Math.sin(relYaw), Math.cos(relYaw))));
      }
    }
    const headRate = this.headSnapTimer > 0 ? 28 : 6;
    this.headYaw += (targetYaw - this.headYaw) * Math.min(1, dt * headRate);
    this.headPitch += (targetPitch - this.headPitch) * Math.min(1, dt * 6);
    this.headGroup.rotation.y = this.headYaw;
    this.headGroup.rotation.x = this.headPitch;

    if (this.gltfMixer) {
      const desiredAction = moving
        ? this.gltfActions.walk ?? this.gltfActions.idle
        : this.phase === 'grabbing_item'
          ? this.gltfActions.interact ?? this.gltfActions.idle
          : this.gltfActions.idle;

      if (desiredAction && desiredAction !== this.activeGltfAction) {
        desiredAction.reset().play();
        if (this.activeGltfAction) {
          this.activeGltfAction.crossFadeTo(desiredAction, 0.2, true);
        }
        this.activeGltfAction = desiredAction;
      }
      if (this.gltfActions.walk && desiredAction === this.gltfActions.walk) {
        this.gltfActions.walk.timeScale = this.walkSpeed / 1.15;
      }
      this.gltfMixer.update(dt);
      if (this.gltfHeadBone) {
        this.gltfHeadBone.rotation.y = this.headYaw * 0.65;
        this.gltfHeadBone.rotation.x = this.headPitch * 0.65;
      }
    }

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
