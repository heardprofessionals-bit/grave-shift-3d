import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/** Deterministic PRNG (Mulberry32) for consistent, reproducible procedural textures. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D context for procedural texture');
  }
  return [c, ctx];
}

function toTex(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  rx = 1,
  ry = 1,
  repeat = true,
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/**
 * Worn checkered linoleum floor with vinyl micro-speckle, hairline cracks,
 * scuffed traffic paths, and glossy wet entrance puddles.
 */
export function createFloorPbr(): PbrTextureSet {
  const rand = mulberry32(197701);
  const [alb, actx] = makeCanvas(512, 512);
  const [bmp, bctx] = makeCanvas(512, 512);
  const [rgh, rctx] = makeCanvas(512, 512);

  const tile = 64;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const light = (x + y) % 2 === 0;
      const jitter = Math.floor((rand() - 0.5) * 12);
      if (light) {
        actx.fillStyle = `rgb(${144 + jitter},${135 + jitter},${116 + jitter})`;
      } else {
        actx.fillStyle = `rgb(${46 + jitter},${52 + jitter},${60 + jitter})`;
      }
      actx.fillRect(x * tile, y * tile, tile, tile);

      // Subtle vinyl terrazzo flecks
      for (let f = 0; f < 18; f++) {
        const fx = x * tile + 4 + rand() * (tile - 8);
        const fy = y * tile + 4 + rand() * (tile - 8);
        actx.fillStyle = light ? 'rgba(95,86,70,0.22)' : 'rgba(130,138,148,0.16)';
        actx.fillRect(fx, fy, 2, 2);
      }

      // Recessed grout seams
      actx.strokeStyle = '#1b1e23';
      actx.lineWidth = 3;
      actx.strokeRect(x * tile, y * tile, tile, tile);

      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x * tile, y * tile, tile, tile);
      bctx.strokeStyle = '#323232';
      bctx.lineWidth = 3;
      bctx.strokeRect(x * tile, y * tile, tile, tile);

      rctx.fillStyle = light ? '#7e7e7e' : '#6c6c6c';
      rctx.fillRect(x * tile, y * tile, tile, tile);
      rctx.strokeStyle = '#d0d0d0';
      rctx.lineWidth = 3;
      rctx.strokeRect(x * tile, y * tile, tile, tile);
    }
  }

  // Hairline cracks & chipped tile corners
  for (let c = 0; c < 10; c++) {
    let cx = rand() * 512;
    let cy = rand() * 512;
    actx.strokeStyle = 'rgba(20,18,16,0.55)';
    actx.lineWidth = 1.2;
    bctx.strokeStyle = '#2a2a2a';
    bctx.lineWidth = 1.5;
    actx.beginPath();
    bctx.beginPath();
    actx.moveTo(cx, cy);
    bctx.moveTo(cx, cy);
    const segs = 3 + Math.floor(rand() * 4);
    for (let s = 0; s < segs; s++) {
      cx += (rand() - 0.5) * 26;
      cy += (rand() - 0.5) * 26;
      actx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
    }
    actx.stroke();
    bctx.stroke();
  }

  // Scuffed traffic path streaks (duller/rougher, muddy warm tint)
  for (let i = 0; i < 42; i++) {
    const sx = 60 + rand() * 380;
    const sy = rand() * 512;
    const len = 18 + rand() * 50;
    const ang = (rand() - 0.5) * 0.65;
    actx.save();
    actx.translate(sx, sy);
    actx.rotate(ang);
    actx.fillStyle = 'rgba(38,32,24,0.16)';
    actx.fillRect(-len * 0.5, -2, len, 4);
    actx.restore();

    rctx.save();
    rctx.translate(sx, sy);
    rctx.rotate(ang);
    rctx.fillStyle = 'rgba(195,195,195,0.28)';
    rctx.fillRect(-len * 0.5, -2, len, 4);
    rctx.restore();
  }

  // Fine grime speckles
  for (let i = 0; i < 700; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const sz = 1 + rand() * 3;
    actx.fillStyle = rand() > 0.5 ? 'rgba(22,19,15,0.15)' : 'rgba(215,208,192,0.07)';
    actx.fillRect(px, py, sz, sz);
  }

  // Wet entrance puddles: darkened wet albedo, smooth bump, mirror-low roughness
  for (let i = 0; i < 6; i++) {
    const gx = 96 + rand() * 320;
    const gy = 80 + rand() * 352;
    const rad = 30 + rand() * 46;

    const aGrad = actx.createRadialGradient(gx, gy, 4, gx, gy, rad);
    aGrad.addColorStop(0, 'rgba(14,18,22,0.34)');
    aGrad.addColorStop(0.75, 'rgba(14,18,22,0.14)');
    aGrad.addColorStop(1, 'rgba(14,18,22,0)');
    actx.fillStyle = aGrad;
    actx.beginPath();
    actx.arc(gx, gy, rad, 0, Math.PI * 2);
    actx.fill();

    const rGrad = rctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
    rGrad.addColorStop(0, '#0e0e0e');
    rGrad.addColorStop(0.72, '#1c1c1c');
    rGrad.addColorStop(1, 'rgba(110,110,110,0)');
    rctx.fillStyle = rGrad;
    rctx.beginPath();
    rctx.arc(gx, gy, rad, 0, Math.PI * 2);
    rctx.fill();

    const bGrad = bctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
    bGrad.addColorStop(0, '#d8d8d8');
    bGrad.addColorStop(1, 'rgba(200,200,200,0)');
    bctx.fillStyle = bGrad;
    bctx.beginPath();
    bctx.arc(gx, gy, rad, 0, Math.PI * 2);
    bctx.fill();
  }

  return {
    map: toTex(alb, true, 6, 5),
    bumpMap: toTex(bmp, false, 6, 5),
    roughnessMap: toTex(rgh, false, 6, 5),
  };
}

/**
 * Weathered painted cinderblock walls with porous aggregate, recessed mortar,
 * peeling paint patches, water streaks, and lower-wall road grime.
 */
export function createCinderblockPbr(): PbrTextureSet {
  const rand = mulberry32(197702);
  const [alb, actx] = makeCanvas(512, 512);
  const [bmp, bctx] = makeCanvas(512, 512);
  const [rgh, rctx] = makeCanvas(512, 512);

  // Mortar base
  actx.fillStyle = '#474c54';
  actx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#424242';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#e0e0e0';
  rctx.fillRect(0, 0, 512, 512);

  const bw = 128;
  const bh = 64;
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * (bw * 0.5);
    for (let col = -1; col < 5; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      const shade = 88 + Math.floor(rand() * 18);
      actx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
      actx.fillRect(x + 3, y + 3, bw - 6, bh - 6);

      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 5;
      bctx.strokeRect(x, y, bw, bh);

      rctx.fillStyle = '#bebebe';
      rctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }

  // Porous concrete pits & aggregate texture
  for (let i = 0; i < 2400; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const dark = rand() > 0.4;
    actx.fillStyle = dark ? 'rgba(28,30,34,0.2)' : 'rgba(180,184,190,0.12)';
    actx.fillRect(px, py, 2, 2);
    bctx.fillStyle = dark ? 'rgba(75,75,75,0.45)' : 'rgba(235,235,235,0.25)';
    bctx.fillRect(px, py, 2, 2);
  }

  // Peeling/chalked paint patches
  for (let i = 0; i < 14; i++) {
    const px = rand() * 480;
    const py = rand() * 480;
    const pw = 16 + rand() * 38;
    const ph = 10 + rand() * 24;
    actx.fillStyle = 'rgba(64,68,72,0.42)';
    actx.fillRect(px, py, pw, ph);
    bctx.fillStyle = 'rgba(130,130,130,0.5)';
    bctx.fillRect(px, py, pw, ph);
    rctx.fillStyle = 'rgba(230,230,230,0.5)';
    rctx.fillRect(px, py, pw, ph);
  }

  // Vertical moisture / rust drip stains
  for (let i = 0; i < 16; i++) {
    const sx = rand() * 512;
    const sy = rand() * 220;
    const sh = 60 + rand() * 180;
    const grad = actx.createLinearGradient(sx, sy, sx, sy + sh);
    grad.addColorStop(0, 'rgba(32,26,20,0.28)');
    grad.addColorStop(1, 'rgba(32,26,20,0)');
    actx.fillStyle = grad;
    actx.fillRect(sx, sy, 3 + rand() * 6, sh);
  }

  // Lower wall grime gradient
  const grime = actx.createLinearGradient(0, 310, 0, 512);
  grime.addColorStop(0, 'rgba(20,18,15,0)');
  grime.addColorStop(1, 'rgba(20,18,15,0.44)');
  actx.fillStyle = grime;
  actx.fillRect(0, 310, 512, 202);

  return {
    map: toTex(alb, true, 4, 2),
    bumpMap: toTex(bmp, false, 4, 2),
    roughnessMap: toTex(rgh, false, 4, 2),
  };
}

/**
 * Weathered Appalachian cedar / stained wood counter & trim with organic grain,
 * knots, plank joints, and satin-vs-worn roughness.
 */
export function createWoodCounterPbr(): PbrTextureSet {
  const rand = mulberry32(197703);
  const [alb, actx] = makeCanvas(512, 256);
  const [bmp, bctx] = makeCanvas(512, 256);
  const [rgh, rctx] = makeCanvas(512, 256);

  // Warm weathered cedar base
  actx.fillStyle = '#744b2d';
  actx.fillRect(0, 0, 512, 256);
  bctx.fillStyle = '#929292';
  bctx.fillRect(0, 0, 512, 256);
  rctx.fillStyle = '#848484';
  rctx.fillRect(0, 0, 512, 256);

  // Plank horizontal seams
  for (const py of [64, 128, 192]) {
    actx.fillStyle = 'rgba(24,14,7,0.55)';
    actx.fillRect(0, py - 1, 512, 3);
    bctx.fillStyle = '#383838';
    bctx.fillRect(0, py - 1, 512, 3);
    rctx.fillStyle = '#d4d4d4';
    rctx.fillRect(0, py - 1, 512, 3);
  }

  // Organic cedar grain bands
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.16) * 10 + Math.sin(y * 0.43) * 5 + (rand() - 0.5) * 10;
    actx.fillStyle = wave > 0 ? 'rgba(38,20,9,0.22)' : 'rgba(190,132,82,0.14)';
    actx.fillRect(0, y, 512, 2);
    bctx.fillStyle = wave > 0 ? '#747474' : '#aeaeae';
    bctx.fillRect(0, y, 512, 2);
    rctx.fillStyle = wave > 0 ? '#989898' : '#707070';
    rctx.fillRect(0, y, 512, 2);
  }

  // Cedar knots
  for (let k = 0; k < 5; k++) {
    const kx = 48 + rand() * 416;
    const ky = 20 + rand() * 216;
    const krx = 10 + rand() * 12;
    const kry = 5 + rand() * 5;
    actx.fillStyle = 'rgba(34,18,8,0.55)';
    actx.beginPath();
    actx.ellipse(kx, ky, krx, kry, 0, 0, Math.PI * 2);
    actx.fill();
    bctx.fillStyle = '#525252';
    bctx.beginPath();
    bctx.ellipse(kx, ky, krx, kry, 0, 0, Math.PI * 2);
    bctx.fill();
  }

  // Countertop edge wear & worn varnish patches
  for (let i = 0; i < 18; i++) {
    const wx = rand() * 480;
    const wy = rand() * 240;
    const wr = 18 + rand() * 34;
    const grad = rctx.createRadialGradient(wx, wy, 2, wx, wy, wr);
    grad.addColorStop(0, 'rgba(65,65,65,0.45)');
    grad.addColorStop(1, 'rgba(132,132,132,0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.arc(wx, wy, wr, 0, Math.PI * 2);
    rctx.fill();
  }

  return {
    map: toTex(alb, true, 2, 1),
    bumpMap: toTex(bmp, false, 2, 1),
    roughnessMap: toTex(rgh, false, 2, 1),
  };
}

/**
 * Wet Appalachian asphalt with multi-scale aggregate grain, tar-sealed cracks,
 * crisp weathered yellow parking stall lines, and specular rain puddles.
 */
export function createWetAsphaltPbr(): PbrTextureSet {
  const rand = mulberry32(197704);
  const [alb, actx] = makeCanvas(512, 512);
  const [bmp, bctx] = makeCanvas(512, 512);
  const [rgh, rctx] = makeCanvas(512, 512);

  actx.fillStyle = '#171b22';
  actx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#6c6c6c';
  rctx.fillRect(0, 0, 512, 512);

  // Aggregate stone grain
  for (let i = 0; i < 4800; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const g = 18 + Math.floor(rand() * 34);
    actx.fillStyle = `rgb(${g},${g + 3},${g + 8})`;
    actx.fillRect(x, y, 2, 2);
    const bv = 86 + Math.floor(rand() * 96);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Tar-sealed asphalt cracks
  for (let c = 0; c < 6; c++) {
    let cx = rand() * 512;
    let cy = rand() * 512;
    actx.strokeStyle = '#0c0e12';
    actx.lineWidth = 2.2;
    bctx.strokeStyle = '#484848';
    bctx.lineWidth = 2.2;
    rctx.strokeStyle = '#363636';
    rctx.lineWidth = 2.5;
    actx.beginPath();
    bctx.beginPath();
    rctx.beginPath();
    actx.moveTo(cx, cy);
    bctx.moveTo(cx, cy);
    rctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rand() - 0.5) * 60;
      cy += (rand() - 0.5) * 60;
      actx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
      rctx.lineTo(cx, cy);
    }
    actx.stroke();
    bctx.stroke();
    rctx.stroke();
  }

  // Crisp painted yellow parking stall lines with subtle tire-scuff wear
  for (const lx of [42, 456]) {
    actx.fillStyle = '#d4a62a';
    actx.fillRect(lx, 0, 14, 512);
    bctx.fillStyle = '#a4a4a4';
    bctx.fillRect(lx, 0, 14, 512);
    rctx.fillStyle = '#525252';
    rctx.fillRect(lx, 0, 14, 512);

    // Subtle paint wear breaks
    for (let w = 0; w < 22; w++) {
      const wy = rand() * 512;
      actx.fillStyle = 'rgba(23,27,34,0.45)';
      actx.fillRect(lx + rand() * 10, wy, 4, 2 + rand() * 5);
    }
  }

  // Specular rain puddles
  for (let i = 0; i < 11; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const rad = 36 + rand() * 68;
    const grad = rctx.createRadialGradient(px, py, 6, px, py, rad);
    grad.addColorStop(0, '#0a0a0a');
    grad.addColorStop(0.7, '#161616');
    grad.addColorStop(1, 'rgba(108,108,108,0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.fill();

    // Faint oil sheen tint in puddle center
    if (i % 3 === 0) {
      const oGrad = actx.createRadialGradient(px, py, 2, px, py, rad * 0.55);
      oGrad.addColorStop(0, 'rgba(38,48,66,0.22)');
      oGrad.addColorStop(1, 'rgba(23,27,34,0)');
      actx.fillStyle = oGrad;
      actx.beginPath();
      actx.arc(px, py, rad * 0.55, 0, Math.PI * 2);
      actx.fill();
    }
  }

  return {
    map: toTex(alb, true, 8, 4),
    bumpMap: toTex(bmp, false, 8, 4),
    roughnessMap: toTex(rgh, false, 8, 4),
  };
}

/**
 * Acoustic drop-ceiling tiles with recessed T-bar grid, pinholes, and water stains.
 */
export function createCeilingTilePbr(): PbrTextureSet {
  const rand = mulberry32(197705);
  const [alb, actx] = makeCanvas(256, 256);
  const [bmp, bctx] = makeCanvas(256, 256);
  const [rgh, rctx] = makeCanvas(256, 256);

  actx.fillStyle = '#626770';
  actx.fillRect(0, 0, 256, 256);
  actx.strokeStyle = '#363a42';
  actx.lineWidth = 4;
  actx.strokeRect(0, 0, 256, 256);

  bctx.fillStyle = '#c0c0c0';
  bctx.fillRect(0, 0, 256, 256);
  bctx.strokeStyle = '#3c3c3c';
  bctx.lineWidth = 4;
  bctx.strokeRect(0, 0, 256, 256);

  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 360; i++) {
    const x = 8 + rand() * 240;
    const y = 8 + rand() * 240;
    actx.fillStyle = 'rgba(20,20,24,0.24)';
    actx.fillRect(x, y, 2, 2);
    bctx.fillStyle = '#5c5c5c';
    bctx.fillRect(x, y, 2, 2);
  }

  // Subtle roof-leak stain ring
  const sx = 64 + rand() * 128;
  const sy = 64 + rand() * 128;
  const sr = 34 + rand() * 28;
  const sGrad = actx.createRadialGradient(sx, sy, sr * 0.35, sx, sy, sr);
  sGrad.addColorStop(0, 'rgba(62,50,34,0.12)');
  sGrad.addColorStop(0.85, 'rgba(54,42,26,0.28)');
  sGrad.addColorStop(1, 'rgba(54,42,26,0)');
  actx.fillStyle = sGrad;
  actx.beginPath();
  actx.arc(sx, sy, sr, 0, Math.PI * 2);
  actx.fill();

  return {
    map: toTex(alb, true, 12, 10),
    bumpMap: toTex(bmp, false, 12, 10),
    roughnessMap: toTex(rgh, false, 12, 10),
  };
}

/**
 * Woven cloth/upholstery micro-bump for NPC jackets, trousers, and car seats.
 */
export function createFabricMicroBump(): THREE.CanvasTexture {
  const [bmp, bctx] = makeCanvas(128, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const twill = ((x + y * 2) % 8 === 0) ? 166 : ((x + y) % 4 === 0 ? 142 : 102);
      bctx.fillStyle = `rgb(${twill},${twill},${twill})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }
  return toTex(bmp, false, 6, 6);
}

/**
 * Oil-stained concrete apron for fuel pump islands and exterior pads.
 */
export function createOilStainedConcretePbr(): PbrTextureSet {
  const rand = mulberry32(197706);
  const [alb, actx] = makeCanvas(512, 512);
  const [bmp, bctx] = makeCanvas(512, 512);
  const [rgh, rctx] = makeCanvas(512, 512);

  actx.fillStyle = '#5c6066';
  actx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#a4a4a4';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, 512, 512);

  // Expansion joint seams
  actx.strokeStyle = '#32353a';
  actx.lineWidth = 4;
  actx.strokeRect(0, 0, 256, 256);
  actx.strokeRect(256, 0, 256, 256);
  actx.strokeRect(0, 256, 256, 256);
  actx.strokeRect(256, 256, 256, 256);

  bctx.strokeStyle = '#3c3c3c';
  bctx.lineWidth = 4;
  bctx.strokeRect(0, 0, 256, 256);
  bctx.strokeRect(256, 0, 256, 256);
  bctx.strokeRect(0, 256, 256, 256);
  bctx.strokeRect(256, 256, 256, 256);

  // Broom-finished concrete grain
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 74 + Math.floor(rand() * 38);
    actx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    actx.fillRect(x, y, 2, 1);
    const bv = 110 + Math.floor(rand() * 70);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 1);
  }

  // Dark motor-oil & diesel spills (dark albedo + slick low roughness)
  for (let i = 0; i < 8; i++) {
    const ox = 48 + rand() * 416;
    const oy = 48 + rand() * 416;
    const orad = 24 + rand() * 48;

    const oGrad = actx.createRadialGradient(ox, oy, 3, ox, oy, orad);
    oGrad.addColorStop(0, 'rgba(14,13,11,0.78)');
    oGrad.addColorStop(0.6, 'rgba(28,24,18,0.42)');
    oGrad.addColorStop(1, 'rgba(28,24,18,0)');
    actx.fillStyle = oGrad;
    actx.beginPath();
    actx.arc(ox, oy, orad, 0, Math.PI * 2);
    actx.fill();

    const rGrad = rctx.createRadialGradient(ox, oy, 3, ox, oy, orad);
    rGrad.addColorStop(0, '#222222');
    rGrad.addColorStop(0.65, '#464646');
    rGrad.addColorStop(1, 'rgba(200,200,200,0)');
    rctx.fillStyle = rGrad;
    rctx.beginPath();
    rctx.arc(ox, oy, orad, 0, Math.PI * 2);
    rctx.fill();
  }

  return {
    map: toTex(alb, true, 3, 1),
    bumpMap: toTex(bmp, false, 3, 1),
    roughnessMap: toTex(rgh, false, 3, 1),
  };
}

/**
 * Weathered Appalachian red/clay brick masonry for exterior accent walls.
 */
export function createWeatheredBrickPbr(): PbrTextureSet {
  const rand = mulberry32(197707);
  const [alb, actx] = makeCanvas(512, 512);
  const [bmp, bctx] = makeCanvas(512, 512);
  const [rgh, rctx] = makeCanvas(512, 512);

  actx.fillStyle = '#6f6b64';
  actx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#dedede';
  rctx.fillRect(0, 0, 512, 512);

  const bw = 64;
  const bh = 32;
  for (let row = 0; row < 16; row++) {
    const offset = (row % 2) * (bw * 0.5);
    for (let col = -1; col < 9; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      const r = 104 + Math.floor(rand() * 34);
      const g = 46 + Math.floor(rand() * 18);
      const b = 36 + Math.floor(rand() * 14);
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x + 2, y + 2, bw - 4, bh - 4);

      bctx.fillStyle = '#c4c4c4';
      bctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      rctx.fillStyle = '#b8b8b8';
      rctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
  }

  // Soot & efflorescence speckles
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    actx.fillStyle = rand() > 0.7 ? 'rgba(215,210,200,0.14)' : 'rgba(20,16,14,0.18)';
    actx.fillRect(x, y, 2, 2);
  }

  return {
    map: toTex(alb, true, 4, 2),
    bumpMap: toTex(bmp, false, 4, 2),
    roughnessMap: toTex(rgh, false, 4, 2),
  };
}

/**
 * High-contrast Route 9 Gas-N-Go fuel price & vintage promo signage PBR set.
 */
export function createFuelPriceSignPbr(): PbrTextureSet {
  const rand = mulberry32(197708);
  const [alb, actx] = makeCanvas(512, 256);
  const [bmp, bctx] = makeCanvas(512, 256);
  const [rgh, rctx] = makeCanvas(512, 256);

  // Dark weathered metal sign backing
  actx.fillStyle = '#141920';
  actx.fillRect(0, 0, 512, 256);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 512, 256);
  rctx.fillStyle = '#5c5c5c';
  rctx.fillRect(0, 0, 512, 256);

  // Vintage red/cream header bar
  actx.fillStyle = '#9e2822';
  actx.fillRect(10, 10, 492, 50);
  actx.strokeStyle = '#e8d7b4';
  actx.lineWidth = 3;
  actx.strokeRect(8, 8, 496, 240);

  bctx.strokeStyle = '#d4d4d4';
  bctx.lineWidth = 4;
  bctx.strokeRect(8, 8, 496, 240);

  actx.fillStyle = '#f5ecd8';
  actx.font = 'bold 28px monospace';
  actx.textAlign = 'center';
  actx.fillText('ROUTE 9 GAS-N-GO', 256, 44);

  // High-contrast fuel price rows
  const rows: readonly [string, string, string][] = [
    ['UNLEADED', '2.89', '#f7d24b'],
    ['PLUS 89', '3.19', '#f7d24b'],
    ['DIESEL', '3.49', '#67d979'],
  ];
  rows.forEach(([label, price, color], idx) => {
    const ry = 88 + idx * 46;
    actx.fillStyle = '#0a0d11';
    actx.fillRect(24, ry - 26, 464, 38);
    actx.textAlign = 'left';
    actx.fillStyle = '#e8edf2';
    actx.font = 'bold 22px monospace';
    actx.fillText(label, 38, ry);
    actx.textAlign = 'right';
    actx.fillStyle = color;
    actx.font = 'bold 26px monospace';
    actx.fillText(`$${price} 9/10`, 472, ry);
  });

  // Promo footer
  actx.textAlign = 'center';
  actx.fillStyle = '#d6c6a5';
  actx.font = 'bold 16px monospace';
  actx.fillText('ICE • BAIT • COFFEE • PAY INSIDE', 256, 234);

  // Weathered edge rust & grime
  for (let i = 0; i < 120; i++) {
    const rx = rand() * 512;
    const ry = rand() * 256;
    if (rx < 28 || rx > 484 || ry < 24 || ry > 232) {
      actx.fillStyle = 'rgba(110,52,22,0.48)';
      actx.fillRect(rx, ry, 4 + rand() * 8, 3 + rand() * 6);
      rctx.fillStyle = '#d2d2d2';
      rctx.fillRect(rx, ry, 6, 6);
    }
  }

  return {
    map: toTex(alb, true, 1, 1, false),
    bumpMap: toTex(bmp, false, 1, 1, false),
    roughnessMap: toTex(rgh, false, 1, 1, false),
  };
}

/**
 * Clear, realistic automotive glass material so seated drivers and cabin interiors
 * remain clearly visible from outside.
 */
export function createCarGlassMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#cfe2ec',
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.05,
    reflectivity: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Matte-grain automotive dashboard vinyl/plastic material for vehicle interiors.
 */
export function createCarInteriorDashMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#22252b',
    roughness: 0.72,
    metalness: 0.08,
    bumpMap: createFabricMicroBump(),
    bumpScale: 0.005,
  });
}

/**
 * Woven automotive seat fabric material for vehicle interiors.
 */
export function createCarSeatFabricMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#343942',
    roughness: 0.88,
    metalness: 0.02,
    bumpMap: createFabricMicroBump(),
    bumpScale: 0.012,
  });
}
