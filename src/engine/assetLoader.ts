import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();

const modelCache = new Map<string, Promise<THREE.Object3D>>();

function setShadows(root: THREE.Object3D, castShadow: boolean, receiveShadow: boolean): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;
    }
  });
}

export function loadGltf(url: string): Promise<THREE.Object3D> {
  let cached = modelCache.get(url);
  if (!cached) {
    cached = gltfLoader.loadAsync(url).then((gltf) => gltf.scene);
    modelCache.set(url, cached);
  }
  return cached.then((tpl) => skeletonClone(tpl));
}

export function loadFbx(url: string): Promise<THREE.Object3D> {
  let cached = modelCache.get(url);
  if (!cached) {
    cached = fbxLoader.loadAsync(url).then((fbx) => fbx);
    modelCache.set(url, cached);
  }
  return cached.then((tpl) => skeletonClone(tpl));
}

/**
 * Normalizes a loaded model so its bottom rests at y = 0, centered in X/Z,
 * optionally rotated so its longest horizontal axis aligns with +X.
 */
export function fitModelToBox(
  obj: THREE.Object3D,
  opts: {
    targetLength?: number;
    targetHeight?: number;
    alignLongAxisToX?: boolean;
  },
): THREE.Object3D {
  const wrapper = new THREE.Group();
  wrapper.add(obj);

  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);

  if (opts.alignLongAxisToX && size.z > size.x * 1.15) {
    obj.rotation.y = Math.PI / 2;
    obj.updateMatrixWorld(true);
    box.setFromObject(obj);
    box.getSize(size);
  }

  let scale = 1;
  if (opts.targetLength) {
    const horiz = Math.max(size.x, size.z);
    if (horiz > 1e-4) scale = opts.targetLength / horiz;
  } else if (opts.targetHeight && size.y > 1e-4) {
    scale = opts.targetHeight / size.y;
  }
  obj.scale.multiplyScalar(scale);
  obj.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(obj);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);
  obj.position.set(-center.x, -scaledBox.min.y, -center.z);

  return wrapper;
}

export function placeGltfProp(
  url: string,
  parent: THREE.Object3D,
  opts: {
    position?: [number, number, number];
    rotationY?: number;
    targetHeight?: number;
    targetLength?: number;
    scale?: number;
    castShadow?: boolean;
    receiveShadow?: boolean;
    onLoaded?: (wrapped: THREE.Object3D) => void;
  } = {},
): void {
  loadGltf(url)
    .then((obj) => {
      if (opts.scale) obj.scale.multiplyScalar(opts.scale);
      const wrapped = fitModelToBox(obj, {
        targetHeight: opts.targetHeight,
        targetLength: opts.targetLength,
      });
      if (opts.position) {
        wrapped.position.set(opts.position[0], opts.position[1], opts.position[2]);
      }
      if (opts.rotationY !== undefined) {
        wrapped.rotation.y = opts.rotationY;
      }
      setShadows(wrapped, opts.castShadow ?? false, opts.receiveShadow ?? true);
      parent.add(wrapped);
      opts.onLoaded?.(wrapped);
    })
    .catch(() => {
      // Keep fallback or omit silently if asset fails to fetch
    });
}
