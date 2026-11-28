import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTex(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  rx = 1,
  ry = 1,
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

export function createFloorPbr(): PbrTextureSet {
  const [alb, actx] = makeCanvas(512, 512);
  const [bmp, bctx] = makeCanvas(512, 512);
  const [rgh, rctx] = makeCanvas(512, 512);

  const tile = 64;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const light = (x + y) % 2 === 0;
      actx.fillStyle = light ? '#888172' : '#323741';
      actx.fillRect(x * tile, y * tile, tile, tile);

      // Grout lines
      actx.strokeStyle = '#1f2228';
      actx.lineWidth = 3;
      actx.strokeRect(x * tile, y * tile, tile, tile);

      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x * tile, y * tile, tile, tile);
      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 3;
      bctx.strokeRect(x * tile, y * tile, tile, tile);

      rctx.fillStyle = light ? '#787878' : '#646464';
      rctx.fillRect(x * tile, y * tile, tile, tile);
    }
  }

  // Scuffs & grime speckles
  for (let i = 0; i < 650; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const sz = 1 + Math.random() * 4;
    actx.fillStyle = Math.random() > 0.5 ? 'rgba(20,18,15,0.14)' : 'rgba(220,215,200,0.08)';
    actx.fillRect(px, py, sz, sz);
  }

  // Glossy wet entrance puddle patches in roughnessMap
  for (let i = 0; i < 6; i++) {
    const gx = 120 + Math.random() * 280;
    const gy = 80 + Math.random() * 350;
    const rad = 28 + Math.random() * 45;
    const grad = rctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
    grad.addColorStop(0, '#141414');
    grad.addColorStop(1, 'rgba(100,100,100,0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.arc(gx, gy, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  return {
    map: toTex(alb, true, 6, 5),
    bumpMap: toTex(bmp, false, 6, 5),
    roughnessMap: toTex(rgh, false, 6, 5),
  };
}

export function createCinderblockPbr(): PbrTextureSet {
  const [alb, actx] = makeCanvas(512, 512);
  const [bmp, bctx] = makeCanvas(512, 512);
  const [rgh, rctx] = makeCanvas(512, 512);

  actx.fillStyle = '#5c626c';
  actx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#b4b4b4';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, 512, 512);

  const bw = 128;
  const bh = 64;
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * (bw * 0.5);
    for (let col = -1; col < 5; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      const shade = 86 + Math.floor(Math.random() * 16);
      actx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
      actx.fillRect(x + 3, y + 3, bw - 6, bh - 6);

      bctx.fillStyle = '#dadada';
      bctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      bctx.strokeStyle = '#404040';
      bctx.lineWidth = 5;
      bctx.strokeRect(x, y, bw, bh);
    }
  }

  // Lower wall grime gradient
  const grime = actx.createLinearGradient(0, 320, 0, 512);
  grime.addColorStop(0, 'rgba(20,18,16,0)');
  grime.addColorStop(1, 'rgba(20,18,16,0.38)');
  actx.fillStyle = grime;
  actx.fillRect(0, 320, 512, 192);

  return {
    map: toTex(alb, true, 4, 2),
    bumpMap: toTex(bmp, false, 4, 2),
    roughnessMap: toTex(rgh, false, 4, 2),
  };
}

export function createWoodCounterPbr(): PbrTextureSet {
  const [alb, actx] = makeCanvas(512, 256);
  const [bmp, bctx] = makeCanvas(512, 256);
  const [rgh, rctx] = makeCanvas(512, 256);

  actx.fillStyle = '#755033';
  actx.fillRect(0, 0, 512, 256);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 512, 256);
  rctx.fillStyle = '#888888';
  rctx.fillRect(0, 0, 512, 256);

  for (let y = 0; y < 256; y += 2) {
    const v = Math.sin(y * 0.14) * 12 + (Math.random() - 0.5) * 14;
    actx.fillStyle = v > 0 ? 'rgba(42,24,12,0.2)' : 'rgba(180,130,85,0.12)';
    actx.fillRect(0, y, 512, 2);
    bctx.fillStyle = v > 0 ? '#707070' : '#b2b2b2';
    bctx.fillRect(0, y, 512, 2);
  }

  return {
    map: toTex(alb, true, 2, 1),
    bumpMap: toTex(bmp, false, 2, 1),
    roughnessMap: toTex(rgh, false, 2, 1),
  };
}

export function createWetAsphaltPbr(): PbrTextureSet {
  const [alb, actx] = makeCanvas(512, 512);
  const [bmp, bctx] = makeCanvas(512, 512);
  const [rgh, rctx] = makeCanvas(512, 512);

  actx.fillStyle = '#181c24';
  actx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#707070';
  rctx.fillRect(0, 0, 512, 512);

  // Aggregate grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const g = 18 + Math.floor(Math.random() * 34);
    actx.fillStyle = `rgb(${g},${g + 3},${g + 8})`;
    actx.fillRect(x, y, 2, 2);
    const bv = 90 + Math.floor(Math.random() * 90);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Painted yellow parking lines
  actx.fillStyle = '#c89b2b';
  actx.fillRect(42, 0, 14, 512);
  actx.fillRect(456, 0, 14, 512);

  // Specular rain puddles
  for (let i = 0; i < 10; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rad = 36 + Math.random() * 64;
    const grad = rctx.createRadialGradient(px, py, 6, px, py, rad);
    grad.addColorStop(0, '#0c0c0c');
    grad.addColorStop(1, 'rgba(112,112,112,0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  return {
    map: toTex(alb, true, 8, 4),
    bumpMap: toTex(bmp, false, 8, 4),
    roughnessMap: toTex(rgh, false, 8, 4),
  };
}

export function createCeilingTilePbr(): PbrTextureSet {
  const [alb, actx] = makeCanvas(256, 256);
  const [bmp, bctx] = makeCanvas(256, 256);
  const [rgh, rctx] = makeCanvas(256, 256);

  actx.fillStyle = '#60656f';
  actx.fillRect(0, 0, 256, 256);
  actx.strokeStyle = '#363a42';
  actx.lineWidth = 4;
  actx.strokeRect(0, 0, 256, 256);

  bctx.fillStyle = '#c0c0c0';
  bctx.fillRect(0, 0, 256, 256);
  bctx.strokeStyle = '#404040';
  bctx.lineWidth = 4;
  bctx.strokeRect(0, 0, 256, 256);

  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 320; i++) {
    const x = 8 + Math.random() * 240;
    const y = 8 + Math.random() * 240;
    actx.fillStyle = 'rgba(20,20,24,0.22)';
    actx.fillRect(x, y, 2, 2);
    bctx.fillStyle = '#606060';
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: toTex(alb, true, 12, 10),
    bumpMap: toTex(bmp, false, 12, 10),
    roughnessMap: toTex(rgh, false, 12, 10),
  };
}

export function createFabricMicroBump(): THREE.CanvasTexture {
  const [bmp, bctx] = makeCanvas(128, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const v = (x + y) % 4 === 0 ? 155 : 105;
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }
  return toTex(bmp, false, 6, 6);
}
