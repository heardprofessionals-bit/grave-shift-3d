import * as THREE from 'three';

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class FpsController {
  readonly camera: THREE.PerspectiveCamera;
  readonly position = new THREE.Vector3(0, 1.65, 2.2);
  yaw = 0; // 0 faces -Z (toward customer & storefront)
  pitch = 0;
  sensitivity = 1.0;
  isMoving = false;

  private readonly baseEyeHeight = 1.65;
  private walkBobPhase = 0;
  private walkBobOffset = 0;

  private readonly walkSpeed = 3.4;
  private readonly playerRadius = 0.35;
  private readonly roomBounds = { minX: -5.4, maxX: 5.4, minZ: -4.4, maxZ: 4.4 };
  private readonly obstacles: ObstacleBox[] = [];

  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly centerNDC = new THREE.Vector2(0, 0);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.08, 130);
    this.camera.rotation.order = 'YXZ';
    this.syncCamera();
  }

  addObstacle(minX: number, maxX: number, minZ: number, maxZ: number): void {
    this.obstacles.push({ minX, maxX, minZ, maxZ });
  }

  resetPosition(): void {
    this.position.set(0, this.baseEyeHeight, 2.1);
    this.yaw = 0;
    this.pitch = -0.05;
    this.walkBobPhase = 0;
    this.walkBobOffset = 0;
    this.isMoving = false;
    this.syncCamera();
  }

  addLookDelta(dx: number, dy: number, baseSens = 0.0022): void {
    const sens = baseSens * this.sensitivity;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - dy * sens));
    this.syncCamera();
  }

  update(dt: number, keys: Set<string>, joyX = 0, joyY = 0): void {
    const keyFwd =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const keyStrafe =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);

    const fwd = Math.max(-1, Math.min(1, keyFwd + joyY));
    const strafe = Math.max(-1, Math.min(1, keyStrafe + joyX));

    this.isMoving = Math.abs(fwd) > 0.05 || Math.abs(strafe) > 0.05;

    if (this.isMoving) {
      this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

      let mx = this.forward.x * fwd + this.right.x * strafe;
      let mz = this.forward.z * fwd + this.right.z * strafe;
      const len = Math.hypot(mx, mz);
      const mag = Math.min(1, len);
      if (len > 1e-4) {
        mx = (mx / len) * mag * this.walkSpeed * dt;
        mz = (mz / len) * mag * this.walkSpeed * dt;
      }

      let nx = Math.max(
        this.roomBounds.minX + this.playerRadius,
        Math.min(this.roomBounds.maxX - this.playerRadius, this.position.x + mx),
      );
      let nz = Math.max(
        this.roomBounds.minZ + this.playerRadius,
        Math.min(this.roomBounds.maxZ - this.playerRadius, this.position.z + mz),
      );

      for (let i = 0; i < this.obstacles.length; i++) {
        const b = this.obstacles[i]!;
        const cx = Math.max(b.minX, Math.min(b.maxX, nx));
        const cz = Math.max(b.minZ, Math.min(b.maxZ, nz));
        const dx = nx - cx;
        const dz = nz - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < this.playerRadius * this.playerRadius) {
          if (dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            const push = this.playerRadius - d;
            nx += (dx / d) * push;
            nz += (dz / d) * push;
          } else {
            nz = b.maxZ + this.playerRadius;
          }
        }
      }

      this.position.x = nx;
      this.position.z = nz;

      // Subtle first-person walk head-bob
      this.walkBobPhase += dt * 9.5;
      const targetBob = Math.sin(this.walkBobPhase) * 0.028;
      this.walkBobOffset += (targetBob - this.walkBobOffset) * Math.min(1, dt * 14);
    } else {
      this.walkBobOffset += (0 - this.walkBobOffset) * Math.min(1, dt * 10);
    }

    this.position.y = this.baseEyeHeight + this.walkBobOffset;
    this.syncCamera();
  }

  raycastTarget(targets: readonly THREE.Object3D[]): string | null {
    this.raycaster.setFromCamera(this.centerNDC, this.camera);
    this.raycaster.far = 4.6;
    const hits = this.raycaster.intersectObjects(targets as THREE.Object3D[], true);
    for (let i = 0; i < hits.length; i++) {
      let obj: THREE.Object3D | null = hits[i]!.object;
      while (obj) {
        if (typeof obj.userData.interactId === 'string') {
          return obj.userData.interactId;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  private syncCamera(): void {
    this.camera.position.copy(this.position);
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }
}
