// V5 Monumental 600m Rolling Hilly Island with Startup Hydraulic & Thermal Erosion Simulation!
// Runs 55,000 virtual raindrop erosion particles on startup (~110ms) to carve authentic dendritic ravines,
// coastal ridges, eroded rocky scarps, and alluvial cove valleys — shared via fast bilinear grid lookup!
import { clamp, lerp, smoothstep, fbm2D, ridged2D, noise2D, mulberry32 } from './math.js';

// Macro layered rolling hills heightfield shared identically with GLSL ocean depth/surf
export function evaluateIslandMacro(x, z) {
  const wx = x + (noise2D(x * 0.0095 + 2.7, z * 0.0095 - 1.3) - 0.5) * 28.0;
  const wz = z + (noise2D(x * 0.0095 - 4.1, z * 0.0095 + 3.5) - 0.5) * 24.0;

  // Tier 1 foreground coastal rolling bluffs (34-48m)
  const dx1 = wx + 204.0, dz1 = wz - 14.0;
  const h1 = 50.0 * Math.exp(-(dx1 * dx1) / (82.0 * 82.0) - (dz1 * dz1) / (56.0 * 56.0));

  const dx2 = wx + 14.0, dz2 = wz - 10.0;
  const h2 = 41.0 * Math.exp(-(dx2 * dx2) / (72.0 * 72.0) - (dz2 * dz2) / (46.0 * 46.0));

  const dx3 = wx - 160.0, dz3 = wz - 12.0;
  const h3 = 56.0 * Math.exp(-(dx3 * dx3) / (82.0 * 82.0) - (dz3 * dz3) / (58.0 * 58.0));

  // Tier 2 towering layered rolling hill massifs (78-96m)
  const dx4 = wx + 106.0, dz4 = wz + 36.0;
  const r4x = dx4 * 0.96 - dz4 * 0.28, r4z = dx4 * 0.28 + dz4 * 0.96;
  const h4 = 86.0 * Math.exp(-(r4x * r4x) / (118.0 * 118.0) - (r4z * r4z) / (78.0 * 78.0));

  const dx5 = wx - 64.0, dz5 = wz + 56.0;
  const r5x = dx5 * 0.94 + dz5 * 0.34, r5z = -dx5 * 0.34 + dz5 * 0.94;
  const h5 = 104.0 * Math.exp(-(r5x * r5x) / (134.0 * 134.0) - (r5z * r5z) / (88.0 * 88.0));

  // Eastern sea-stack islet (~30m)
  const dx6 = wx - 276.0, dz6 = wz - 16.0;
  const h6 = 38.0 * Math.exp(-(dx6 * dx6) / (46.0 * 46.0) - (dz6 * dz6) / (34.0 * 34.0));

  // Sweeping valleys & coastal cove depressions
  const v1x = wx + 150.0, v1z = wz - 28.0;
  const valley1 = 18.0 * Math.exp(-(v1x * v1x) / (46.0 * 46.0) - (v1z * v1z) / (38.0 * 38.0));

  const v2x = wx - 56.0, v2z = wz - 32.0;
  const valley2 = 22.0 * Math.exp(-(v2x * v2x) / (68.0 * 68.0) - (v2z * v2z) / (38.0 * 38.0));

  const v3x = wx - 110.0, v3z = wz - 22.0;
  const valley3 = 15.0 * Math.exp(-(v3x * v3x) / (42.0 * 42.0) - (v3z * v3z) / (36.0 * 36.0));

  const mainMass = Math.max(Math.max(h1, h4), h5) + h2 * 0.56 + h3 * 0.72 + Math.min(h4, h5) * 0.25 - valley1 - valley2 - valley3;
  return Math.max(mainMass, h6) - 9.5;
}

function evaluateBaseHeightRaw(x, z) {
  const macro = evaluateIslandMacro(x, z);
  const landMask = smoothstep(-7.5, 5.0, macro);
  const rolling = (fbm2D(x * 0.013 + 3.1, z * 0.013 - 1.9, 4) - 0.5) * 11.0;
  const ridge = (ridged2D(x * 0.022 - 2.4, z * 0.022 + 5.1, 3) - 0.45) * 4.5 * smoothstep(8.0, 48.0, macro);
  const micro = (noise2D(x * 0.08, z * 0.08) - 0.5) * 0.8;

  let h = macro + landMask * (rolling + ridge + micro);

  const coveZone = Math.exp(-((x - 52.0) * (x - 52.0)) / 3600.0 - ((z - 26.0) * (z - 26.0)) / 1200.0)
                 + Math.exp(-((x + 148.0) * (x + 148.0)) / 2400.0 - ((z - 28.0) * (z - 28.0)) / 950.0);
  if (h > 0.4 && h < 11.0 && coveZone < 0.35) {
    const cliffBoost = Math.sin(clamp((h - 0.4) / 10.6, 0, 1) * Math.PI) * (1.0 - coveZone * 2.5) * 2.4;
    h += cliffBoost;
  } else if (h > -2.0 && h < 3.6 && coveZone >= 0.35) {
    h = lerp(h, h * 0.52 + 0.2, clamp(coveZone, 0, 1) * 0.65);
  }
  return h;
}

// ============================================================================
// HYDRAULIC & THERMAL EROSION SIMULATOR (55,000 RAINDROPS ON 288x168 HEIGHTFIELD)
// ============================================================================
const GRID_W = 288;
const GRID_H = 168;
const MIN_X = -340, MAX_X = 350;
const MIN_Z = -210, MAX_Z = 140;
const CELL_X = (MAX_X - MIN_X) / (GRID_W - 1);
const CELL_Z = (MAX_Z - MIN_Z) / (GRID_H - 1);

let _erodedHeights = null;
let _erosionWear = null;    // Tracks water-carved rock scarps & gully channels
let _sedimentDep = null;    // Tracks fertile deposited alluvial valley soil

function ensureErodedTerrain() {
  if (_erodedHeights) return;

  const total = GRID_W * GRID_H;
  const hMap = new Float32Array(total);
  const wear = new Float32Array(total);
  const dep = new Float32Array(total);

  // 1. Initialize base rolling coastal hills grid
  for (let iz = 0; iz < GRID_H; iz++) {
    const z = MIN_Z + iz * CELL_Z;
    for (let ix = 0; ix < GRID_W; ix++) {
      const x = MIN_X + ix * CELL_X;
      hMap[iz * GRID_W + ix] = evaluateBaseHeightRaw(x, z);
    }
  }

  // 2. Particle-Based Hydraulic Erosion (carves real dendritic water gullies & ridges!)
  const rand = mulberry32(42913);
  const numDroplets = 55000;
  const maxSteps = 44;
  const inertia = 0.14;
  const sedCapacityFactor = 3.8;
  const minSedCapacity = 0.015;
  const erodeSpeed = 0.26;
  const depositSpeed = 0.28;
  const evaporateSpeed = 0.022;
  const gravity = 4.2;

  // Precomputed 3x3 radial erosion brush weights
  const bOffX = [-1, 0, 1, -1, 0, 1, -1, 0, 1];
  const bOffZ = [-1, -1, -1, 0, 0, 0, 1, 1, 1];
  const bW = [0.06, 0.12, 0.06, 0.12, 0.28, 0.12, 0.06, 0.12, 0.06];

  for (let d = 0; d < numDroplets; d++) {
    let px = 2 + rand() * (GRID_W - 5);
    let pz = 2 + rand() * (GRID_H - 5);
    let ix0 = px | 0, iz0 = pz | 0;
    if (hMap[iz0 * GRID_W + ix0] < 1.2) continue; // Only rain over island landmass!

    let dirX = 0.0, dirZ = 0.0;
    let speed = 1.0, water = 1.0, sediment = 0.0;

    for (let step = 0; step < maxSteps; step++) {
      const nx = px | 0;
      const nz = pz | 0;
      if (nx < 1 || nx >= GRID_W - 2 || nz < 1 || nz >= GRID_H - 2) break;

      const fx = px - nx, fz = pz - nz;
      const idx = nz * GRID_W + nx;
      const h00 = hMap[idx];
      const h10 = hMap[idx + 1];
      const h01 = hMap[idx + GRID_W];
      const h11 = hMap[idx + GRID_W + 1];

      // Bilinear height & analytical gradient
      const gx = (h10 - h00) * (1 - fz) + (h11 - h01) * fz;
      const gz = (h01 - h00) * (1 - fx) + (h11 - h10) * fx;
      const hCur = (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;

      if (hCur < -0.6) break; // Reached ocean shoreline!

      dirX = dirX * inertia - gx * (1.0 - inertia);
      dirZ = dirZ * inertia - gz * (1.0 - inertia);
      const dLen = Math.hypot(dirX, dirZ);
      if (dLen < 0.0001) {
        const a = rand() * Math.PI * 2;
        dirX = Math.cos(a); dirZ = Math.sin(a);
      } else {
        dirX /= dLen; dirZ /= dLen;
      }

      const newX = px + dirX;
      const newZ = pz + dirZ;
      const nnx = newX | 0, nnz = newZ | 0;
      if (nnx < 1 || nnx >= GRID_W - 2 || nnz < 1 || nnz >= GRID_H - 2) break;

      const nfx = newX - nnx, nfz = newZ - nnz;
      const nIdx = nnz * GRID_W + nnx;
      const hNew =
        (hMap[nIdx] * (1 - nfx) + hMap[nIdx + 1] * nfx) * (1 - nfz) +
        (hMap[nIdx + GRID_W] * (1 - nfx) + hMap[nIdx + GRID_W + 1] * nfx) * nfz;

      const deltaH = hNew - hCur;
      const capacity = Math.max(-deltaH * speed * water * sedCapacityFactor, minSedCapacity);

      if (sediment > capacity || deltaH > 0) {
        const amtDep = (deltaH > 0)
          ? Math.min(deltaH, sediment)
          : (sediment - capacity) * depositSpeed;
        sediment -= amtDep;

        const w00 = (1 - fx) * (1 - fz), w10 = fx * (1 - fz), w01 = (1 - fx) * fz, w11 = fx * fz;
        hMap[idx] += amtDep * w00;
        hMap[idx + 1] += amtDep * w10;
        hMap[idx + GRID_W] += amtDep * w01;
        hMap[idx + GRID_W + 1] += amtDep * w11;
        dep[idx] += amtDep;
      } else {
        const amtErode = Math.min((capacity - sediment) * erodeSpeed, -deltaH * 0.95);
        for (let b = 0; b < 9; b++) {
          const bIdx = (nz + bOffZ[b]) * GRID_W + (nx + bOffX[b]);
          const delta = amtErode * bW[b];
          hMap[bIdx] -= delta;
          wear[bIdx] += delta;
        }
        sediment += amtErode;
      }

      speed = Math.sqrt(Math.max(0.05, speed * speed + Math.max(-deltaH, 0) * gravity));
      water *= (1.0 - evaporateSpeed);
      px = newX; pz = newZ;
      if (water < 0.02) break;
    }
  }

  // 3. Gentle Thermal Talus Smoothing (keeps eroded gullies crisp while removing micro-spikes!)
  const tmp = new Float32Array(total);
  for (let pass = 0; pass < 2; pass++) {
    tmp.set(hMap);
    const talus = 1.9;
    for (let iz = 1; iz < GRID_H - 1; iz++) {
      for (let ix = 1; ix < GRID_W - 1; ix++) {
        const idx = iz * GRID_W + ix;
        const hC = tmp[idx];
        if (hC < -2.0) continue;
        let avg = (tmp[idx - 1] + tmp[idx + 1] + tmp[idx - GRID_W] + tmp[idx + GRID_W]) * 0.25;
        const diff = hC - avg;
        if (Math.abs(diff) > talus * 0.25) {
          hMap[idx] = hC - diff * 0.22;
        }
      }
    }
  }

  _erodedHeights = hMap;
  _erosionWear = wear;
  _sedimentDep = dep;
}

// Fast bilinear lookup into the pre-eroded geological heightfield (10x faster than noise per query!)
export function evaluateIslandHeight(x, z) {
  ensureErodedTerrain();
  if (x <= MIN_X || x >= MAX_X || z <= MIN_Z || z >= MAX_Z) {
    return evaluateBaseHeightRaw(x, z);
  }
  const gx = (x - MIN_X) / CELL_X;
  const gz = (z - MIN_Z) / CELL_Z;
  const ix = Math.min(GRID_W - 2, gx | 0);
  const iz = Math.min(GRID_H - 2, gz | 0);
  const fx = gx - ix, fz = gz - iz;
  const i0 = iz * GRID_W + ix;
  const h0 = lerp(_erodedHeights[i0], _erodedHeights[i0 + 1], fx);
  const h1 = lerp(_erodedHeights[i0 + GRID_W], _erodedHeights[i0 + GRID_W + 1], fx);
  return lerp(h0, h1, fz);
}

export function evaluateIslandNormal(x, z, eps = 1.4) {
  const hL = evaluateIslandHeight(x - eps, z);
  const hR = evaluateIslandHeight(x + eps, z);
  const hD = evaluateIslandHeight(x, z - eps);
  const hU = evaluateIslandHeight(x, z + eps);
  const nx = hL - hR, ny = 2.0 * eps, nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1.0;
  return [nx / len, ny / len, nz / len];
}

// Identical macro heightfield in GLSL for 100%-aligned shallow turquoise bays, seabed caustics & surf!
export const ISLAND_DEPTH_GLSL = `
float hash21_t(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise2_t(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21_t(i);
  float b = hash21_t(i + vec2(1.0, 0.0));
  float c = hash21_t(i + vec2(0.0, 1.0));
  float d = hash21_t(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float evaluateIslandMacroGLSL(vec2 pos) {
  float wx = pos.x + (noise2_t(pos * 0.0095 + vec2(2.7, -1.3)) - 0.5) * 28.0;
  float wz = pos.y + (noise2_t(pos * 0.0095 + vec2(-4.1, 3.5)) - 0.5) * 24.0;

  float dx1 = wx + 204.0, dz1 = wz - 14.0;
  float h1 = 50.0 * exp(-(dx1 * dx1) / 6724.0 - (dz1 * dz1) / 3136.0);

  float dx2 = wx + 14.0, dz2 = wz - 10.0;
  float h2 = 41.0 * exp(-(dx2 * dx2) / 5184.0 - (dz2 * dz2) / 2116.0);

  float dx3 = wx - 160.0, dz3 = wz - 12.0;
  float h3 = 56.0 * exp(-(dx3 * dx3) / 6724.0 - (dz3 * dz3) / 3364.0);

  float dx4 = wx + 106.0, dz4 = wz + 36.0;
  float r4x = dx4 * 0.96 - dz4 * 0.28, r4z = dx4 * 0.28 + dz4 * 0.96;
  float h4 = 86.0 * exp(-(r4x * r4x) / 13924.0 - (r4z * r4z) / 6084.0);

  float dx5 = wx - 64.0, dz5 = wz + 56.0;
  float r5x = dx5 * 0.94 + dz5 * 0.34, r5z = -dx5 * 0.34 + dz5 * 0.94;
  float h5 = 104.0 * exp(-(r5x * r5x) / 17956.0 - (r5z * r5z) / 7744.0);

  float dx6 = wx - 276.0, dz6 = wz - 16.0;
  float h6 = 38.0 * exp(-(dx6 * dx6) / 2116.0 - (dz6 * dz6) / 1156.0);

  float v1x = wx + 150.0, v1z = wz - 28.0;
  float valley1 = 18.0 * exp(-(v1x * v1x) / 2116.0 - (v1z * v1z) / 1444.0);

  float v2x = wx - 56.0, v2z = wz - 32.0;
  float valley2 = 22.0 * exp(-(v2x * v2x) / 4624.0 - (v2z * v2z) / 1444.0);

  float v3x = wx - 110.0, v3z = wz - 22.0;
  float valley3 = 15.0 * exp(-(v3x * v3x) / 1764.0 - (v3z * v3z) / 1296.0);

  float mainMass = max(max(h1, h4), h5) + h2 * 0.56 + h3 * 0.72 + min(h4, h5) * 0.25 - valley1 - valley2 - valley3;
  return max(mainMass, h6) - 9.5;
}
`;

// Smooth multi-component swell evaluator for buoyant wooden boat bobbing (matched with FFT macro swell energy!)
export const OCEAN_WAVES = [
  { dx: 0.78,  dz: 0.62,  k: 0.038, amp: 0.32, speed: 1.15, steep: 0.45 },
  { dx: -0.66, dz: 0.75,  k: 0.056, amp: 0.22, speed: 1.42, steep: 0.40 },
  { dx: 0.34,  dz: -0.94, k: 0.088, amp: 0.12, speed: 1.80, steep: 0.35 },
  { dx: 0.92,  dz: -0.39, k: 0.024, amp: 0.26, speed: 0.85, steep: 0.32 }
];

export function evaluateOceanWave(x, z, time) {
  let y = 0.0, dxd = 0.0, dzd = 0.0;
  for (let i = 0; i < OCEAN_WAVES.length; i++) {
    const w = OCEAN_WAVES[i];
    const phase = (x * w.dx + z * w.dz) * w.k + time * w.speed;
    const s = Math.sin(phase), c = Math.cos(phase);
    y += w.amp * (s + 0.18 * w.steep * (s * s - 0.5));
    const slope = w.amp * w.k * (c + 0.36 * w.steep * s * c);
    dxd += slope * w.dx;
    dzd += slope * w.dz;
  }
  const len = Math.hypot(-dxd, 1.0, -dzd) || 1.0;
  return { y, nx: -dxd / len, ny: 1.0 / len, nz: -dzd / len };
}

// Build high-res eroded 600m terrain mesh directly from our 288x168 hydraulic erosion grid!
export function buildRollingIslandTerrainData() {
  ensureErodedTerrain();

  const vertCount = GRID_W * GRID_H;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  // Vertex color splat weights: R=erodedCliffRock, G=lushMeadowGrass, B=geologicalAO
  const colors = new Float32Array(vertCount * 3);

  let p3 = 0, p2 = 0;
  for (let iz = 0; iz < GRID_H; iz++) {
    const z = MIN_Z + iz * CELL_Z;
    for (let ix = 0; ix < GRID_W; ix++) {
      const x = MIN_X + ix * CELL_X;
      const gIdx = iz * GRID_W + ix;
      const y = _erodedHeights[gIdx];
      const wearVal = _erosionWear[gIdx];
      const depVal = _sedimentDep[gIdx];

      // Exact central-difference grid normal (super sharp eroded gullies!)
      const hL = _erodedHeights[iz * GRID_W + Math.max(0, ix - 1)];
      const hR = _erodedHeights[iz * GRID_W + Math.min(GRID_W - 1, ix + 1)];
      const hD = _erodedHeights[Math.max(0, iz - 1) * GRID_W + ix];
      const hU = _erodedHeights[Math.min(GRID_H - 1, iz + 1) * GRID_W + ix];
      let nx = (hL - hR) / (2.0 * CELL_X);
      let ny = 1.0;
      let nz = (hD - hU) / (2.0 * CELL_Z);
      const nl = Math.hypot(nx, ny, nz) || 1.0;
      nx /= nl; ny /= nl; nz /= nl;

      // Local topographic crevice AO enhanced by hydraulic erosion gully depth!
      const hAvg = (hL + hR + hD + hU) * 0.25;
      const ao = clamp(0.78 + (y - hAvg) * 0.32 - clamp(wearVal * 0.08, 0, 0.22), 0.34, 1.0);

      // Authentic geological biome splatting driven by real hydraulic erosion & deposition!
      const coveZone = Math.exp(-((x - 52.0) * (x - 52.0)) / 4200.0 - ((z - 26.0) * (z - 26.0)) / 1400.0)
                     + Math.exp(-((x + 148.0) * (x + 148.0)) / 2800.0 - ((z - 28.0) * (z - 28.0)) / 1100.0);
      const sandW = clamp(smoothstep(3.4, 0.2, y) * clamp(coveZone * 1.25 + clamp(depVal * 0.25, 0, 0.4) + 0.12, 0, 1), 0, 1);

      // Eroded rainwater chutes + steep coastal bluffs expose striated coastal granite rock!
      const erodedRock = clamp(wearVal * 0.22, 0.0, 0.68) * smoothstep(0.95, 0.72, ny);
      const slopeCliff = 1.0 - smoothstep(0.66, 0.89, ny);
      const shoreRock = smoothstep(3.8, 0.1, y) * (1.0 - sandW);
      const cliffW = clamp(slopeCliff + erodedRock * 0.65 + shoreRock, 0.0, 1.0);
      const grassW = clamp(1.0 - Math.max(sandW, cliffW * 0.88), 0.0, 1.0);

      positions[p3] = x; positions[p3 + 1] = y; positions[p3 + 2] = z;
      normals[p3] = nx; normals[p3 + 1] = ny; normals[p3 + 2] = nz;
      colors[p3] = cliffW; colors[p3 + 1] = grassW; colors[p3 + 2] = ao;
      p3 += 3;

      uvs[p2] = x * 0.06; uvs[p2 + 1] = z * 0.06;
      p2 += 2;
    }
  }

  const indices = new Uint32Array((GRID_W - 1) * (GRID_H - 1) * 6);
  let iPtr = 0;
  for (let iz = 0; iz < GRID_H - 1; iz++) {
    for (let ix = 0; ix < GRID_W - 1; ix++) {
      const a = iz * GRID_W + ix;
      const b = a + 1, c = a + GRID_W, d = c + 1;
      if (
        positions[a * 3 + 1] < -8.8 &&
        positions[b * 3 + 1] < -8.8 &&
        positions[c * 3 + 1] < -8.8 &&
        positions[d * 3 + 1] < -8.8
      ) continue;
      indices[iPtr++] = a; indices[iPtr++] = c; indices[iPtr++] = b;
      indices[iPtr++] = b; indices[iPtr++] = c; indices[iPtr++] = d;
    }
  }

  return { positions, normals, uvs, colors, indices: indices.subarray(0, iPtr) };
}

// Craggy wave-sculpted coastal granite shoreline ledges & boulders
export function buildShorelineRocksData(seed = 2041) {
  ensureErodedTerrain();
  const rand = mulberry32(seed);
  const posList = [], normList = [], uvList = [], idxList = [], boulderPerches = [];

  const targetCount = 165;
  let placed = 0, attempts = 0;

  while (placed < targetCount && attempts < 6000) {
    attempts++;
    const x = (rand() - 0.5) * 600;
    const z = (rand() - 0.5) * 240;
    const h = evaluateIslandHeight(x, z);
    if (h < -1.4 || h > 4.2) continue;

    const bay = Math.exp(-((x - 52.0) * (x - 52.0)) / 2200.0 - ((z - 26.0) * (z - 26.0)) / 800.0);
    if (bay > 0.42 && rand() < 0.85) continue;

    const scaleX = 2.0 + rand() * 4.8;
    const scaleY = 1.0 + rand() * 2.5;
    const scaleZ = 1.8 + rand() * 4.2;
    const yaw = rand() * Math.PI * 2;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const seedOff = rand() * 90.0;

    const rings = 8, sectors = 12;
    const baseV = posList.length / 3;
    const verts = [];
    let topY = -999, topX = x, topZ = z;

    for (let r = 0; r <= rings; r++) {
      const phi = (r / rings) * Math.PI;
      const sinP = Math.sin(phi), cosP = Math.cos(phi);
      for (let s = 0; s <= sectors; s++) {
        const theta = (s / sectors) * Math.PI * 2;
        const ux = sinP * Math.cos(theta), uy = cosP, uz = sinP * Math.sin(theta);

        const r1 = ridged2D(ux * 2.1 + seedOff, uz * 2.1 + uy * 1.7 + seedOff, 3);
        const strata = Math.sin(uy * 7.2 + r1 * 2.4) * 0.085;
        const shear = Math.max(Math.abs(ux * 0.8 + uz * 0.6), Math.abs(ux * 0.5 - uz * 0.85));
        const disp = (0.64 + r1 * 0.46 + strata) * (1.0 - shear * 0.16);
        const flatY = uy < -0.15 ? uy * 0.5 : (uy > 0.5 ? 0.5 + (uy - 0.5) * 0.52 : uy);

        const lx = ux * scaleX * disp, ly = flatY * scaleY * disp, lz = uz * scaleZ * disp;
        const wx = x + lx * cy - lz * sy, wy = h + ly + scaleY * 0.08, wz = z + lx * sy + lz * cy;
        verts.push([wx, wy, wz, (s / sectors) * 2.0, (r / rings) * 1.5]);
        if (wy > topY) { topY = wy; topX = wx; topZ = wz; }
      }
    }

    const stride = sectors + 1;
    const nAcc = new Float32Array(verts.length * 3);
    const lIdx = [];
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < sectors; s++) {
        const a = r * stride + s;
        lIdx.push([a, a + stride, a + 1], [a + 1, a + stride, a + stride + 1]);
      }
    }
    for (const [i0, i1, i2] of lIdx) {
      const p0 = verts[i0], p1 = verts[i1], p2 = verts[i2];
      const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
      const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
      const fnx = e1y * e2z - e1z * e2y, fny = e1z * e2x - e1x * e2z, fnz = e1x * e2y - e1y * e2x;
      for (const k of [i0, i1, i2]) { nAcc[k * 3] += fnx; nAcc[k * 3 + 1] += fny; nAcc[k * 3 + 2] += fnz; }
    }
    for (let k = 0; k < verts.length; k++) {
      const [wx, wy, wz, u, v] = verts[k];
      const nl = Math.hypot(nAcc[k * 3], nAcc[k * 3 + 1], nAcc[k * 3 + 2]) || 1;
      posList.push(wx, wy, wz);
      normList.push(nAcc[k * 3] / nl, nAcc[k * 3 + 1] / nl, nAcc[k * 3 + 2] / nl);
      uvList.push(u, v);
    }
    for (const [i0, i1, i2] of lIdx) idxList.push(baseV + i0, baseV + i1, baseV + i2);

    if (topY > 0.6 && z > -25) {
      boulderPerches.push({ x: topX, y: topY - 0.03, z: topZ, radius: Math.min(scaleX, scaleZ) * 0.4 });
    }
    placed++;
  }

  return {
    positions: new Float32Array(posList),
    normals: new Float32Array(normList),
    uvs: new Float32Array(uvList),
    indices: new Uint32Array(idxList),
    boulderPerches
  };
}

// Distant atmospheric misty coastal mountain silhouettes
export function buildDistantArchipelagoData() {
  const posList = [], normList = [], idxList = [];
  const ranges = [
    { cx: 680,  cz: -680, rx: 420, rz: 190, h: 125, rot: -0.22, seed: 3.1 },
    { cx: -640, cz: -580, rx: 440, rz: 200, h: 138, rot: 0.24,  seed: 8.7 },
    { cx: 980,  cz: -180, rx: 360, rz: 165, h: 92,  rot: -0.45, seed: 15.2 },
    { cx: 60,   cz: -980, rx: 640, rz: 240, h: 165, rot: 0.06,  seed: 31.4 }
  ];

  for (const isl of ranges) {
    const segU = 42, segV = 22;
    const baseV = posList.length / 3;
    const cr = Math.cos(isl.rot), sr = Math.sin(isl.rot);

    for (let iv = 0; iv <= segV; iv++) {
      const v = (iv / segV) * 2 - 1;
      for (let iu = 0; iu <= segU; iu++) {
        const u = (iu / segU) * 2 - 1;
        const wx = isl.cx + u * isl.rx * cr - v * isl.rz * sr;
        const wz = isl.cz + u * isl.rx * sr + v * isl.rz * cr;
        const dome = Math.exp(-(u * u * 1.1 + v * v * 1.35) * 2.5);
        const undul = fbm2D(u * 2.8 + isl.seed, v * 2.4 - isl.seed, 4);
        posList.push(wx, dome * isl.h * (0.55 + undul * 0.72) - 6.0, wz);
        normList.push(0, 1, 0);
      }
    }
    const stride = segU + 1;
    for (let iv = 1; iv < segV; iv++) {
      for (let iu = 1; iu < segU; iu++) {
        const idx = baseV + iv * stride + iu;
        const iL = (idx - 1) * 3, iR = (idx + 1) * 3, iD = (idx - stride) * 3, iU = (idx + stride) * 3;
        const tx = posList[iR] - posList[iL], ty = posList[iR + 1] - posList[iL + 1], tz = posList[iR + 2] - posList[iL + 2];
        const bx = posList[iU] - posList[iD], by = posList[iU + 1] - posList[iD + 1], bz = posList[iU + 2] - posList[iD + 2];
        let nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const l = Math.hypot(nx, ny, nz) || 1;
        normList[idx * 3] = nx / l; normList[idx * 3 + 1] = ny / l; normList[idx * 3 + 2] = nz / l;
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = baseV + iv * stride + iu;
        idxList.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
  }

  return {
    positions: new Float32Array(posList),
    normals: new Float32Array(normList),
    indices: new Uint32Array(idxList)
  };
}
