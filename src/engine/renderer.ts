import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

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
  setBloomEnabled: (enabled: boolean) => void;
  renderMain: () => void;
  updatePerf: (frameDt: number, cpuMs: number) => void;
  dispose: () => void;
}

function createNightStationEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(40, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        skyTop: { value: new THREE.Color('#0c1528') },
        horizon: { value: new THREE.Color('#273248') },
        ground: { value: new THREE.Color('#13161d') },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 skyTop;
        uniform vec3 horizon;
        uniform vec3 ground;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y;
          vec3 col = h >= 0.0
            ? mix(horizon, skyTop, pow(h, 0.55))
            : mix(horizon, ground, pow(-h, 0.7));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  envScene.add(dome);

  // Emissive light cards for crisp specular highlights on car paint, glass & wet asphalt
  const canopyCard = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 6),
    new THREE.MeshBasicMaterial({ color: '#ffd394', side: THREE.DoubleSide }),
  );
  canopyCard.position.set(0, 8, -13.5);
  canopyCard.rotation.x = Math.PI / 2;

  const storeCard = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 12),
    new THREE.MeshBasicMaterial({ color: '#dcecff', side: THREE.DoubleSide }),
  );
  storeCard.position.set(0, 6, 2);
  storeCard.rotation.x = Math.PI / 2;

  const lotGlowCard = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 3),
    new THREE.MeshBasicMaterial({ color: '#425878', side: THREE.DoubleSide }),
  );
  lotGlowCard.position.set(0, 3.5, -24);
  envScene.add(canopyCard, storeCard, lotGlowCard);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export function createEngineRenderer(
  container: HTMLElement,
  camera: THREE.PerspectiveCamera,
): EngineRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const initW = container.clientWidth || window.innerWidth;
  const initH = container.clientHeight || window.innerHeight;
  renderer.setSize(initW, initH);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c121e');
  scene.fog = new THREE.FogExp2('#0c121e', 0.017);

  const envTex = createNightStationEnvironment(renderer);
  scene.environment = envTex;
  scene.environmentIntensity = 0.9;

  // Post-processing pipeline (RenderPass -> subtle UnrealBloomPass -> OutputPass)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.32, 0.42, 0.88);
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  let bloomEnabled = true;

  const handleResize = (): void => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  };
  window.addEventListener('resize', handleResize);
  handleResize();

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

  const renderMain = (): void => {
    if (bloomEnabled) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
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
    setBloomEnabled: (enabled: boolean) => {
      bloomEnabled = enabled;
      bloomPass.enabled = enabled;
    },
    renderMain,
    updatePerf,
    dispose: () => {
      window.removeEventListener('resize', handleResize);
      envTex.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
