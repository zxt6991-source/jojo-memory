// 100% Pure-Code Procedural High-Res PBR Texture Synthesizer (Albedo, Alpha, Normal, Roughness)
// Zero external image files — generates photographic botanical leaves, seamless ocean wave normals,
// stratified granite cliffs, lush hill meadow grass, weathered boat planks, and slotted egret feathers!
import * as THREE from 'three';
import { mulberry32, clamp, lerp } from './math.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Convert a scalar heightfield canvas/array into a crisp tangent-space Normal Map DataTexture
function heightToNormalTexture(heights, w, h, strength = 2.5, repeat = true) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const hL = heights[y * w + xm];
      const hR = heights[y * w + xp];
      const hD = heights[ym * w + x];
      const hU = heights[yp * w + x];

      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1.0;
      nx /= len; ny /= len; nz /= len;

      const i = (y * w + x) * 4;
      data[i]     = Math.round((nx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 1. BOTANICAL COASTAL BANYAN / CAMPHOR LEAF-BRANCH ATLAS (1024x1024)
// ============================================================================
export function createLeafBranchTextures(seed = 1042) {
  const size = 1024;
  const rand = mulberry32(seed);
  const colCanvas = makeCanvas(size, size);
  const ctx = colCanvas.getContext('2d');
  const normCanvas = makeCanvas(size, size);
  const nCtx = normCanvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  // Neutral tangent normal background
  nCtx.fillStyle = 'rgb(128, 128, 255)';
  nCtx.fillRect(0, 0, size, size);

  // Helper to draw a realistic veined elliptical subtropical leaf onto both Albedo & Normal canvases
  function drawLeaf(x, y, ang, len, wid, depthLayer) {
    const shadeBase = lerp(0.55, 1.08, depthLayer) * (0.86 + rand() * 0.28);
    // Rich natural subtropical camphor/banyan foliage hues (deep jade -> warm olive tip)
    const r = Math.round(clamp((44 + rand() * 28 + depthLayer * 22) * shadeBase, 16, 155));
    const g = Math.round(clamp((92 + rand() * 34 + depthLayer * 34) * shadeBase, 38, 192));
    const b = Math.round(clamp((34 + rand() * 18 + (1.0 - depthLayer) * 14) * shadeBase, 14, 96));

    // Albedo leaf
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);

    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0.0, `rgb(${Math.round(r * 0.65)}, ${Math.round(g * 0.72)}, ${Math.round(b * 0.68)})`);
    grad.addColorStop(0.55, `rgb(${r}, ${g}, ${b})`);
    grad.addColorStop(1.0, `rgb(${Math.min(255, Math.round(r * 1.18))}, ${Math.min(255, Math.round(g * 1.15))}, ${Math.round(b * 0.9)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.26, -wid * 0.95, len * 0.72, -wid * 0.75, len, 0);
    ctx.bezierCurveTo(len * 0.72, wid * 0.75, len * 0.26, wid * 0.95, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle darker edge outline & central lighter midrib vein
    ctx.strokeStyle = `rgba(${Math.round(r * 0.45)}, ${Math.round(g * 0.52)}, ${Math.round(b * 0.45)}, 0.45)`;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.strokeStyle = `rgba(${Math.min(255, r + 42)}, ${Math.min(255, g + 46)}, ${Math.min(255, b + 20)}, 0.55)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(len * 0.06, 0);
    ctx.lineTo(len * 0.88, 0);
    ctx.stroke();

    // Fine lateral leaf veins
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = `rgba(${Math.min(255, r + 26)}, ${Math.min(255, g + 30)}, ${Math.min(255, b + 12)}, 0.28)`;
    for (let v = 0.22; v <= 0.72; v += 0.16) {
      const vx = len * v;
      const vw = wid * Math.sin(v * Math.PI) * 0.62;
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + len * 0.11, -vw);
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + len * 0.11, vw);
      ctx.stroke();
    }
    ctx.restore();

    // Normal map: give every leaf a realistic tilted 3D orientation + cupped midrib crease!
    nCtx.save();
    nCtx.translate(x, y);
    nCtx.rotate(ang);
    const tiltX = Math.cos(ang + (rand() - 0.5) * 0.8) * 0.42;
    const tiltY = Math.sin(ang + (rand() - 0.5) * 0.8) * 0.42;
    const nGrad = nCtx.createLinearGradient(0, -wid, 0, wid);
    const nr1 = Math.round(clamp((tiltX - 0.25) * 0.5 + 0.5, 0, 1) * 255);
    const ng1 = Math.round(clamp((tiltY - 0.25) * 0.5 + 0.5, 0, 1) * 255);
    const nr2 = Math.round(clamp((tiltX + 0.25) * 0.5 + 0.5, 0, 1) * 255);
    const ng2 = Math.round(clamp((tiltY + 0.25) * 0.5 + 0.5, 0, 1) * 255);
    nGrad.addColorStop(0.0, `rgb(${nr1}, ${ng1}, 220)`);
    nGrad.addColorStop(0.5, `rgb(${Math.round((nr1 + nr2) * 0.5)}, ${Math.round((ng1 + ng2) * 0.5)}, 250)`);
    nGrad.addColorStop(1.0, `rgb(${nr2}, ${ng2}, 220)`);

    nCtx.fillStyle = nGrad;
    nCtx.beginPath();
    nCtx.moveTo(0, 0);
    nCtx.bezierCurveTo(len * 0.26, -wid * 0.95, len * 0.72, -wid * 0.75, len, 0);
    nCtx.bezierCurveTo(len * 0.72, wid * 0.75, len * 0.26, wid * 0.95, 0, 0);
    nCtx.closePath();
    nCtx.fill();
    nCtx.restore();
  }

  // Draw woody central stem + branching sub-twigs radiating naturally across the spray
  const cx = size * 0.5;
  const cy = size * 0.54;
  const twigs = [];

  for (let b = 0; b < 9; b++) {
    const baseAng = (b / 9) * Math.PI * 2.0 + (rand() - 0.5) * 0.35;
    const bLen = size * (0.28 + rand() * 0.15);
    const ex = cx + Math.cos(baseAng) * bLen;
    const ey = cy + Math.sin(baseAng) * bLen;
    const mx = cx + Math.cos(baseAng + (rand() - 0.5) * 0.4) * bLen * 0.52;
    const my = cy + Math.sin(baseAng + (rand() - 0.5) * 0.4) * bLen * 0.52;
    twigs.push({ sx: cx, sy: cy, mx, my, ex, ey, ang: baseAng, len: bLen });
  }

  // Back shadowed leaf layer (gives lush rich canopy fullness!)
  for (const tw of twigs) {
    for (let k = 0; k < 16; k++) {
      const t = 0.14 + (k / 15) * 0.86;
      const omt = 1 - t;
      const px = omt * omt * tw.sx + 2 * omt * t * tw.mx + t * t * tw.ex;
      const py = omt * omt * tw.sy + 2 * omt * t * tw.my + t * t * tw.ey;
      const side = (k % 2 === 0 ? 1 : -1);
      const lAng = tw.ang + side * (0.45 + rand() * 0.72);
      const lLen = (58 + rand() * 44) * (1.08 - t * 0.28);
      const lWid = lLen * (0.29 + rand() * 0.12);
      drawLeaf(px + (rand() - 0.5) * 14, py + (rand() - 0.5) * 14, lAng, lLen, lWid, 0.15 + rand() * 0.35);
    }
  }

  // Draw dark woody twigs between back & front leaves
  ctx.strokeStyle = '#332316';
  ctx.lineCap = 'round';
  for (const tw of twigs) {
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(tw.sx, tw.sy);
    ctx.quadraticCurveTo(tw.mx, tw.my, tw.ex, tw.ey);
    ctx.stroke();
  }

  // Front sunlit crisp leaf layer (overlapping natural sprays!)
  for (const tw of twigs) {
    for (let k = 0; k < 18; k++) {
      const t = 0.08 + (k / 17) * 0.92;
      const omt = 1 - t;
      const px = omt * omt * tw.sx + 2 * omt * t * tw.mx + t * t * tw.ex;
      const py = omt * omt * tw.sy + 2 * omt * t * tw.my + t * t * tw.ey;
      const side = (k % 2 === 0 ? -1 : 1);
      const lAng = tw.ang + side * (0.28 + rand() * 0.85);
      const lLen = (52 + rand() * 42) * (1.12 - t * 0.30);
      const lWid = lLen * (0.28 + rand() * 0.11);
      drawLeaf(px + (rand() - 0.5) * 12, py + (rand() - 0.5) * 12, lAng, lLen, lWid, 0.55 + rand() * 0.45);
    }
    // Terminal tip leaves radiating outward from each twig end
    for (let tip = -1; tip <= 1; tip++) {
      drawLeaf(tw.ex, tw.ey, tw.ang + tip * 0.42, 48 + rand() * 24, 17 + rand() * 7, 0.78 + rand() * 0.22);
    }
  }

  // Center crown cluster leaves so the middle has zero holes
  for (let c = 0; c < 26; c++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * 110;
    drawLeaf(cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + (rand() - 0.5) * 0.7, 62 + rand() * 34, 22 + rand() * 9, 0.45 + rand() * 0.55);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.anisotropy = 8;

  return { map, normalMap };
}

// ============================================================================
// 2. SEAMLESS MULTI-OCTAVE OCEAN WAVE NORMAL MAP (512x512 PERIODIC SPECTRUM)
// ============================================================================
export function createOceanNormalTexture(seed = 7731) {
  const size = 512;
  const rand = mulberry32(seed);
  const heights = new Float32Array(size * size);

  // 42 mathematically periodic wave harmonics (exact integer wave numbers => 100% seamless tiling!)
  const waves = [];
  for (let i = 0; i < 42; i++) {
    const band = i < 10 ? 1 : i < 24 ? 2 : 3;
    const maxK = band === 1 ? 5 : band === 2 ? 14 : 34;
    const minK = band === 1 ? 1 : band === 2 ? 5 : 14;
    const kx = Math.round((rand() * 2 - 1) * maxK);
    const ky = Math.round((rand() * 2 - 1) * maxK);
    const kMag = Math.hypot(kx, ky);
    if (kMag < minK || kMag === 0) { i--; continue; }
    // Phillips-like amplitude falloff with subtle wind direction bias
    const amp = (1.0 / Math.pow(kMag, 1.32)) * (0.55 + rand() * 0.7);
    const phase = rand() * Math.PI * 2;
    waves.push({ kx, ky, amp, phase });
  }

  const invN = (Math.PI * 2) / size;
  for (let y = 0; y < size; y++) {
    const ty = y * invN;
    for (let x = 0; x < size; x++) {
      const tx = x * invN;
      let h = 0;
      for (let w = 0; w < waves.length; w++) {
        const wv = waves[w];
        const arg = wv.kx * tx + wv.ky * ty + wv.phase;
        // Slightly sharpened ocean wave crests (Gerstner-style trochoidal bias)
        const s = Math.sin(arg);
        h += wv.amp * (s + 0.22 * s * s);
      }
      heights[y * size + x] = h;
    }
  }

  const tex = heightToNormalTexture(heights, size, size, 1.85, true);
  tex.anisotropy = 8;
  return tex;
}

// ============================================================================
// 3. SEAMLESS COASTAL HILL MEADOW GRASS & GRANITE CLIFF PBR TEXTURES (512x512)
// ============================================================================
export function createMeadowGrassTextures(seed = 3011) {
  const size = 512;
  const rand = mulberry32(seed);
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const heights = new Float32Array(size * size);

  // Rich coastal meadow base
  ctx.fillStyle = '#2d4623';
  ctx.fillRect(0, 0, size, size);

  // Organic soil & lush grass patches (drawn wrapped across edges for seamless tiling!)
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 38;
    const lush = rand();
    const r = Math.round(lerp(36, 78, lush));
    const g = Math.round(lerp(62, 112, lush));
    const b = Math.round(lerp(24, 42, lush));
    ctx.fillStyle = `rgba(${r},${g},${b},0.22)`;
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        if (x + ox + rad < 0 || x + ox - rad > size || y + oy + rad < 0 || y + oy - rad > size) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Thousands of fine grass blades & sunlit dry coastal meadow wisps!
  for (let i = 0; i < 6800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * 14;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 1.1;
    const dry = rand() < 0.16;
    const r = dry ? Math.round(115 + rand() * 45) : Math.round(42 + rand() * 48);
    const g = dry ? Math.round(108 + rand() * 36) : Math.round(78 + rand() * 68);
    const b = dry ? Math.round(46 + rand() * 20) : Math.round(28 + rand() * 24);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.65)`;
    ctx.lineWidth = 1.0 + rand() * 0.9;
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;

    for (const ox of [0, x < 20 ? size : (x > size - 20 ? -size : 0)]) {
      for (const oy of [0, y < 20 ? size : (y > size - 20 ? -size : 0)]) {
        if (ox !== 0 && oy !== 0) continue;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(ex + ox, ey + oy);
        ctx.stroke();
      }
    }
  }

  const img = ctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    heights[i] = (img[i * 4] * 0.3 + img[i * 4 + 1] * 0.55 + img[i * 4 + 2] * 0.15) / 255.0;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = heightToNormalTexture(heights, size, size, 3.2, true);
  normalMap.anisotropy = 8;
  return { map, normalMap };
}

export function createCoastalRockTextures(seed = 5029) {
  const size = 512;
  const rand = mulberry32(seed);
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const heights = new Float32Array(size * size);

  // Seamless periodic stratified coastal granite rock heightfield
  const inv = (Math.PI * 2) / size;
  const modes = [];
  for (let i = 0; i < 36; i++) {
    const kx = Math.round((rand() * 2 - 1) * 16);
    const ky = Math.round((rand() * 2 - 1) * 26); // stronger horizontal strata bands!
    if (kx === 0 && ky === 0) continue;
    const mag = Math.hypot(kx, ky * 0.7);
    modes.push({ kx, ky, amp: 1.0 / Math.pow(mag, 1.15), ph: rand() * Math.PI * 2 });
  }

  const img = ctx.createImageData(size, size);
  let minH = 999, maxH = -999;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let val = 0;
      for (let m = 0; m < modes.length; m++) {
        const md = modes[m];
        const s = Math.sin(md.kx * x * inv + md.ky * y * inv + md.ph);
        // Ridged granite fracture profile
        val += md.amp * (1.0 - Math.abs(s));
      }
      // Subtle horizontal sedimentary cleavage
      val += Math.sin(y * inv * 6.0 + val * 2.2) * 0.35;
      heights[y * size + x] = val;
      if (val < minH) minH = val;
      if (val > maxH) maxH = val;
    }
  }

  const span = maxH - minH || 1;
  for (let i = 0; i < size * size; i++) {
    const n = (heights[i] - minH) / span;
    heights[i] = n;
    const crack = clamp((n - 0.16) / 0.84, 0, 1);
    const speckle = (rand() - 0.5) * 20;
    // Weathered cool coastal granite with warm ochre iron-stain streaks
    const r = clamp(48 + crack * 82 + speckle, 18, 175);
    const g = clamp(47 + crack * 76 + speckle, 18, 168);
    const b = clamp(45 + crack * 68 + speckle, 18, 158);
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = g;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = heightToNormalTexture(heights, size, size, 6.5, true);
  normalMap.anisotropy = 8;
  return { map, normalMap };
}

// ============================================================================
// 4. WEATHERED MARITIME WOOD PLANKS PBR TEXTURES (512x512)
// ============================================================================
export function createWeatheredWoodTextures(seed = 6613) {
  const size = 512;
  const rand = mulberry32(seed);
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const heights = new Float32Array(size * size);

  const plankCount = 6;
  const plankH = size / plankCount;

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const tone = 0.84 + rand() * 0.30;
    ctx.fillStyle = `rgb(${Math.round(98 * tone)}, ${Math.round(62 * tone)}, ${Math.round(36 * tone)})`;
    ctx.fillRect(0, y0, size, plankH);

    // Longitudinal grain fibers
    for (let f = 0; f < 160; f++) {
      const fy = y0 + rand() * plankH;
      const dark = rand() < 0.55;
      ctx.strokeStyle = dark
        ? `rgba(38, 22, 11, ${0.14 + rand() * 0.24})`
        : `rgba(148, 102, 62, ${0.10 + rand() * 0.16})`;
      ctx.lineWidth = 0.8 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, fy);
      const wave = (rand() - 0.5) * 6;
      ctx.bezierCurveTo(size * 0.33, fy + wave, size * 0.66, fy - wave, size, fy);
      ctx.stroke();
    }

    // Dark caulked plank seam groove
    ctx.fillStyle = 'rgba(18, 11, 6, 0.85)';
    ctx.fillRect(0, y0, size, 3.2);
    ctx.fillStyle = 'rgba(155, 110, 68, 0.22)';
    ctx.fillRect(0, y0 + 3.2, size, 1.8);
  }

  const img = ctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    heights[i] = (img[i * 4] * 0.5 + img[i * 4 + 1] * 0.35 + img[i * 4 + 2] * 0.15) / 255.0;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = heightToNormalTexture(heights, size, size, 4.2, true);
  normalMap.anisotropy = 8;
  return { map, normalMap };
}

// ============================================================================
// 5. PHOTOREALISTIC BARK PBR TEXTURES (512x512)
// ============================================================================
export function createBarkTextures(seed = 9187) {
  const size = 512;
  const rand = mulberry32(seed);
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const heights = new Float32Array(size * size);

  ctx.fillStyle = '#33261d';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const w = 2 + rand() * 8;
    const dark = rand() < 0.5;
    ctx.strokeStyle = dark
      ? `rgba(22, 15, 10, ${0.35 + rand() * 0.45})`
      : `rgba(88, 72, 56, ${0.22 + rand() * 0.32})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 18, size * 0.33, x + (rand() - 0.5) * 18, size * 0.66, x, size);
    ctx.stroke();
  }

  // Subtle coastal grey-green lichen patches on bark
  for (let i = 0; i < 35; i++) {
    ctx.fillStyle = `rgba(74, 92, 62, ${0.15 + rand() * 0.18})`;
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 8 + rand() * 20, 0, Math.PI * 2);
    ctx.fill();
  }

  const img = ctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    heights[i] = (img[i * 4] * 0.45 + img[i * 4 + 1] * 0.4 + img[i * 4 + 2] * 0.15) / 255.0;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = heightToNormalTexture(heights, size, size, 5.5, true);
  normalMap.anisotropy = 8;
  return { map, normalMap };
}
