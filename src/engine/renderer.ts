import * as THREE from 'three';

export interface GraveShiftPerf {
  drawCalls: number;
  triangles: number;
  fps: number;
  cpuMs: number;
  gpuMs: number | null;
  frameTimeP95Ms: number;
}

export interface EngineRenderer {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  updatePerf: (frameDt: number, cpuMs: number) => void;
  dispose: () => void;
}

export function createEngineRenderer(
  container: HTMLElement,
  camera: THREE.PerspectiveCamera,
): EngineRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(
    container.clientWidth || window.innerWidth,
    container.clientHeight || window.innerHeight,
  );
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.34;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b14');
  scene.fog = new THREE.FogExp2('#070b14', 0.028);

  const handleResize = (): void => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', handleResize);
  handleResize();

  // Pre-allocated QA perf metrics (zero per-frame allocations)
  const perf: GraveShiftPerf = {
    drawCalls: 0,
    triangles: 0,
    fps: 60,
    cpuMs: 0,
    gpuMs: null,
    frameTimeP95Ms: 16.6,
  };
  const ring = new Float64Array(60);
  const sorted = new Float64Array(60);
  let ringIdx = 0;
  let ringCount = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;

  (window as Window & { __GRAVE_SHIFT_PERF__?: () => GraveShiftPerf }).__GRAVE_SHIFT_PERF__ =
    () => {
      if (ringCount > 0) {
        for (let i = 0; i < ringCount; i++) sorted[i] = ring[i]!;
        sorted.subarray(0, ringCount).sort();
        perf.frameTimeP95Ms =
          Math.round(sorted[Math.min(ringCount - 1, Math.floor(ringCount * 0.95))]! * 100) / 100;
      }
      return perf;
    };

  const updatePerf = (frameDt: number, cpuMs: number): void => {
    fpsAccum += frameDt;
    fpsFrames++;
    if (fpsAccum >= 0.25) {
      perf.fps = Math.round(fpsFrames / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
    }
    perf.drawCalls = renderer.info.render.calls;
    perf.triangles = renderer.info.render.triangles;
    perf.cpuMs = Math.round(cpuMs * 100) / 100;

    ring[ringIdx] = frameDt * 1000;
    ringIdx = (ringIdx + 1) % 60;
    if (ringCount < 60) ringCount++;
  };

  return {
    renderer,
    scene,
    updatePerf,
    dispose: () => {
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
