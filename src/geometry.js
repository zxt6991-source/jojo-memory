// Pure procedural Three.js 3D geometry builders for Egret Island V2 (Photorealistic Rolling Hills):
// 1. Proportional Woodland Groves across 460m Rolling Hills (bark branches + 3D crossed botanical leaf sprays)
// 2. Anatomically Sculpted 3D Egret with serrated primary wingtips & articulated body parts
// 3. Detailed PBR Wooden Boat Bow with UV-mapped planks, coiled hemp rope & warm lantern
import * as THREE from 'three';
import { clamp, lerp, mulberry32, noise2D, fbm2D } from './math.js';
import { evaluateIslandHeight, evaluateIslandNormal } from './terrain.js';

// ============================================================================
// 1. PROPORTIONAL ROLLING-HILL WOODLAND GROVES (TRUNKS + LEAF SPRAYS + PERCHES)
// ============================================================================

function appendTaperedBranch(pos, norm, uvs, idx, points, radii, radialSegs) {
  const ringCount = points.length;
  const baseVert = pos.length / 3;
  let distAcc = 0;

  for (let i = 0; i < ringCount; i++) {
    const p = points[i];
    if (i > 0) {
      distAcc += Math.hypot(
        p[0] - points[i - 1][0],
        p[1] - points[i - 1][1],
        p[2] - points[i - 1][2]
      );
    }
    const pPrev = points[Math.max(0, i - 1)];
    const pNext = points[Math.min(ringCount - 1, i + 1)];
    let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
    const tLen = Math.hypot(tx, ty, tz) || 1.0;
    tx /= tLen; ty /= tLen; tz /= tLen;

    let upX = 0, upY = 1, upZ = 0;
    if (Math.abs(ty) > 0.92) { upX = 1; upY = 0; upZ = 0; }
    let bx = upY * tz - upZ * ty;
    let by = upZ * tx - upX * tz;
    let bz = upX * ty - upY * tx;
    const bLen = Math.hypot(bx, by, bz) || 1.0;
    bx /= bLen; by /= bLen; bz /= bLen;

    const nx0 = ty * bz - tz * by;
    const ny0 = tz * bx - tx * bz;
    const nz0 = tx * by - ty * bx;
    const r = radii[i];

    for (let s = 0; s <= radialSegs; s++) {
      const frac = s / radialSegs;
      const ang = frac * Math.PI * 2.0;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const vx = bx * ca + nx0 * sa;
      const vy = by * ca + ny0 * sa;
      const vz = bz * ca + nz0 * sa;

      pos.push(p[0] + vx * r, p[1] + vy * r, p[2] + vz * r);
      norm.push(vx, vy, vz);
      uvs.push(frac * 2.0, distAcc * 0.45);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < ringCount - 1; i++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = baseVert + i * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
}

// 3D crossed cupped botanical branchlet spray mesh (4 crossed curved planes = volumetric from every angle!)
export function buildLeafSprayGeometry() {
  const pos = [];
  const norm = [];
  const uvs = [];
  const idx = [];

  const planes = [
    { yaw: 0.0,  pitch: 0.28, roll: 0.06,  ox: 0.0,   oy: 0.14,  oz: 0.0,   sx: 1.05, sy: 0.98 },
    { yaw: 0.35, pitch: 1.06, roll: 0.14,  ox: 0.16,  oy: -0.02, oz: 0.08,  sx: 0.96, sy: 0.92 },
    { yaw: 2.38, pitch: 1.08, roll: -0.12, ox: -0.14, oy: 0.0,   oz: 0.14,  sx: 0.96, sy: 0.92 },
    { yaw: 4.45, pitch: 1.04, roll: 0.12,  ox: 0.02,  oy: -0.03, oz: -0.16, sx: 0.95, sy: 0.90 }
  ];

  for (const pl of planes) {
    const baseV = pos.length / 3;
    const cy = Math.cos(pl.yaw), sy = Math.sin(pl.yaw);
    const cp = Math.cos(pl.pitch), sp = Math.sin(pl.pitch);
    const cr = Math.cos(pl.roll), sr = Math.sin(pl.roll);

    for (let iv = 0; iv <= 2; iv++) {
      const v = iv / 2;
      const ly = (v * 2 - 1) * pl.sy;
      for (let iu = 0; iu <= 2; iu++) {
        const u = iu / 2;
        const lx = (u * 2 - 1) * pl.sx;
        const r2 = (u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5);
        const lz = (0.26 - r2 * 0.9) * 0.45;

        const x1 = lx * cr - ly * sr;
        const y1 = lx * sr + ly * cr;
        const z1 = lz;

        const x2 = x1;
        const y2 = y1 * cp - z1 * sp;
        const z2 = y1 * sp + z1 * cp;

        const fx = x2 * cy - z2 * sy + pl.ox;
        const fy = y2 + pl.oy;
        const fz = x2 * sy + z2 * cy + pl.oz;

        pos.push(fx, fy, fz);
        uvs.push(u, v);
        const nl = Math.hypot(fx, fy + 0.45, fz) || 1.0;
        norm.push(fx / nl, (fy + 0.45) / nl, fz / nl);
      }
    }

    for (let iv = 0; iv < 2; iv++) {
      for (let iu = 0; iu < 2; iu++) {
        const a = baseV + iv * 3 + iu;
        idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  return geo;
}

// Builds ~740 naturally scaled coastal trees in organic woodland groves across the 460m rolling hills!
// Intentionally preserves open sunlit rolling grassy hill crests & dipping saddles between groves
// so the undulating coastal hill topography reads unmistakably!
export function buildRollingHillForest(seed = 5109) {
  const rand = mulberry32(seed);
  const barkPos = [];
  const barkNorm = [];
  const barkUvs = [];
  const barkIdx = [];

  const leafInstances = []; // { x, y, z, scale, yaw, tiltX, tiltZ, nx, ny, nz, ao, hue, phase }
  const treePerches = [];
  const hillMeadowPerches = [];

  const occupied = [];
  const maxTrees = 960;
  let attempts = 0;

  while (occupied.length < maxTrees && attempts < 28000) {
    attempts++;
    const x = (rand() - 0.5) * 490;
    const z = (rand() - 0.5) * 195;
    const h = evaluateIslandHeight(x, z);
    if (h < 1.8) continue;

    const [, ny] = evaluateIslandNormal(x, z, 1.0);
    if (ny < 0.62) continue;

    // Strong grove clustering noise: builds DENSE contiguous lush interlocking forest groves
    // while leaving open sunlit rolling grassy hill saddles & breezy crests unmistakably visible!
    const groveNoise = fbm2D(x * 0.015 + 4.2, z * 0.015 - 2.7, 3);
    const crestOpen = h > 25.0 ? 0.08 : 0.0;
    if (groveNoise < 0.43 + crestOpen) {
      if (z > -28 && rand() < 0.07 && hillMeadowPerches.length < 240) {
        hillMeadowPerches.push({ x, y: h + 0.04, z, exposure: 0.9 });
      }
      continue;
    }

    // Keep sandy bay cove clear right near waterline
    const bay = Math.exp(-((x - 24.0) * (x - 24.0)) / 1400.0 - ((z - 26.0) * (z - 26.0)) / 650.0);
    if (bay > 0.4 && h < 4.0) continue;

    // Tight interlocking spacing INSIDE groves so trees form a dense continuous coastal woodland canopy!
    const minDist = groveNoise > 0.56 ? 2.85 : 3.45;
    let tooClose = false;
    for (let i = 0; i < occupied.length; i++) {
      const o = occupied[i];
      const dx = x - o.x, dz = z - o.z;
      if (dx * dx + dz * dz < minDist * minDist) { tooClose = true; break; }
    }
    if (tooClose) continue;
    occupied.push({ x, z });

    // Natural tree height proportional to a 460m-long, 50m-high rolling island!
    const isTall = rand() < 0.34;
    const isShrub = !isTall && h < 6.5 && rand() < 0.38;
    const scale = isShrub ? (0.58 + rand() * 0.35) : (isTall ? (0.85 + rand() * 0.45) : (0.72 + rand() * 0.42));
    const trunkH = (isShrub ? 1.6 : (isTall ? 5.6 : 3.9)) * scale;
    const baseR = (isShrub ? 0.16 : 0.31) * scale;

    // Gentle windswept coastal lean
    const leanX = (-0.08 + (rand() - 0.5) * 0.22) * trunkH;
    const leanZ = (-0.12 + (rand() - 0.5) * 0.22) * trunkH;

    const tPts = [
      [x, h - 0.5, z],
      [x + leanX * 0.3, h + trunkH * 0.35, z + leanZ * 0.3],
      [x + leanX * 0.7, h + trunkH * 0.70, z + leanZ * 0.7],
      [x + leanX, h + trunkH, z + leanZ]
    ];
    appendTaperedBranch(
      barkPos, barkNorm, barkUvs, barkIdx,
      tPts,
      [baseR * 1.45, baseR * 0.85, baseR * 0.55, baseR * 0.32],
      isShrub ? 4 : 5
    );

    const topX = x + leanX, topY = h + trunkH, topZ = z + leanZ;
    const crownRX = (isShrub ? 2.1 : (isTall ? 3.5 : 3.8)) * scale;
    const crownRY = (isShrub ? 1.4 : (isTall ? 2.9 : 2.3)) * scale;
    const crownCY = topY + crownRY * 0.36;

    const bCount = isShrub ? 2 : (3 + Math.floor(rand() * 2));
    const tips = [];
    for (let b = 0; b < bCount; b++) {
      const yaw = (b / bCount) * Math.PI * 2 + (rand() - 0.5) * 0.65;
      const sf = 0.58 + rand() * 0.34;
      const sx = lerp(x, topX, sf), sy = lerp(h, topY, sf), sz = lerp(z, topZ, sf);
      const reach = crownRX * (0.55 + rand() * 0.34);
      const rise = crownRY * (0.35 + rand() * 0.45);
      const ex = sx + Math.cos(yaw) * reach, ey = sy + rise, ez = sz + Math.sin(yaw) * reach;
      const mx = lerp(sx, ex, 0.5), my = lerp(sy, ey, 0.58) + 0.25 * scale, mz = lerp(sz, ez, 0.5);

      appendTaperedBranch(
        barkPos, barkNorm, barkUvs, barkIdx,
        [[sx, sy, sz], [mx, my, mz], [ex, ey, ez]],
        [baseR * 0.40, baseR * 0.22, baseR * 0.08],
        4
      );
      tips.push([ex, ey, ez]);
    }

    const clusters = isShrub ? 7 : (isTall ? 13 : 14);
    const treeHue = (rand() - 0.5) * 0.16 + (isTall ? -0.05 : 0.04);
    const windPhase = rand() * Math.PI * 2;

    for (let c = 0; c < clusters; c++) {
      let cx, cy, cz, cs;
      if (c < tips.length) {
        cx = tips[c][0] + (rand() - 0.5) * 0.5;
        cy = tips[c][1] + 0.4 * scale;
        cz = tips[c][2] + (rand() - 0.5) * 0.5;
        cs = (1.85 + rand() * 0.60) * scale;
      } else {
        const theta = rand() * Math.PI * 2;
        const rf = Math.pow(rand(), 0.58);
        const hp = Math.sqrt(Math.max(0.05, 1 - rf * rf * 0.72)) * 1.1 - 0.2;
        cx = topX + Math.cos(theta) * crownRX * rf * 0.92;
        cy = crownCY + crownRY * hp + (rand() - 0.5) * 0.45;
        cz = topZ + Math.sin(theta) * crownRX * rf * 0.92;
        cs = (1.72 + (1 - rf * 0.35) * 0.85 + rand() * 0.42) * scale;
      }

      let cnx = (cx - topX) / (crownRX + 0.01);
      let cny = (cy - (crownCY - crownRY * 0.35)) / (crownRY + 0.01);
      let cnz = (cz - topZ) / (crownRX + 0.01);
      const cl = Math.hypot(cnx, cny, cnz) || 1;
      cnx /= cl; cny /= cl; cnz /= cl;

      const hRatio = clamp((cy - (crownCY - crownRY)) / (crownRY * 2.0 + 0.1), 0, 1);
      const ao = clamp(0.45 + hRatio * 0.55, 0.4, 1.0);

      leafInstances.push({
        x: cx, y: cy, z: cz, scale: cs,
        yaw: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.35,
        tiltZ: (rand() - 0.5) * 0.35,
        nx: cnx, ny: cny, nz: cnz,
        ao, hue: treeHue + (rand() - 0.5) * 0.08,
        phase: windPhase + rand() * 0.8
      });

      // Prime perched egret spots sitting visibly proud on top & south-facing upper crowns!
      if (hRatio > 0.42 && !isShrub) {
        treePerches.push({
          x: cx + cnx * cs * 0.30 + (rand() - 0.5) * cs * 0.28,
          y: cy + cs * 0.88,
          z: cz + cnz * cs * 0.30 + (cnz > -0.15 ? cs * 0.25 : 0),
          exposure: hRatio
        });
      }
    }
  }

  const barkGeo = new THREE.BufferGeometry();
  barkGeo.setAttribute('position', new THREE.Float32BufferAttribute(barkPos, 3));
  barkGeo.setAttribute('normal', new THREE.Float32BufferAttribute(barkNorm, 3));
  barkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(barkUvs, 2));
  barkGeo.setIndex(barkIdx);

  return {
    barkGeo,
    leafInstances,
    treePerches,
    hillMeadowPerches,
    treeCount: occupied.length
  };
}

// ============================================================================
// 2. ANATOMICALLY SCULPTED 3D EGRET BUFFERGEOMETRY (WITH SLOTTED WINGTIPS!)
// ============================================================================
export function buildEgretGeometry() {
  const pos = [];
  const norm = [];
  const part = []; // vec4(partId, spanOrFrac, sideSign, translucency)
  const idx = [];

  function addLathe(profile, segs, partId, sideSign, trans) {
    const base = pos.length / 3;
    const rings = profile.length;
    for (let r = 0; r < rings; r++) {
      const [z, yOff, rx, ry, frac] = profile[r];
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        let nx = ca * (ry + 0.001), ny = sa * (rx + 0.001), nz = r === 0 ? -0.7 : (r === rings - 1 ? 0.7 : 0);
        const nl = Math.hypot(nx, ny, nz) || 1;
        pos.push(ca * rx, yOff + sa * ry, z);
        norm.push(nx / nl, ny / nl, nz / nl);
        part.push(partId, frac, sideSign, trans);
      }
    }
    const st = segs + 1;
    for (let r = 0; r < rings - 1; r++) {
      for (let s = 0; s < segs; s++) {
        const a = base + r * st + s;
        idx.push(a, a + 1, a + st, a + 1, a + st + 1, a + st);
      }
    }
  }

  // Body & tapered tail
  addLathe([
    [-0.43,  0.01, 0.020, 0.008, 0.0],
    [-0.31,  0.01, 0.056, 0.024, 0.16],
    [-0.17,  0.00, 0.090, 0.075, 0.36],
    [-0.03, -0.01, 0.118, 0.108, 0.56],
    [ 0.10,  0.00, 0.102, 0.095, 0.76],
    [ 0.22,  0.02, 0.068, 0.064, 0.92],
    [ 0.25,  0.03, 0.042, 0.042, 1.0]
  ], 8, 0.0, 0.0, 0.12);

  // Delicate tail fan
  const tb = pos.length / 3;
  const tv = [
    [ 0.00, 0.015, -0.26, 0, 1, 0, 0, 0, 0, 0.45],
    [-0.09, 0.012, -0.46, 0, 1, 0, 0, 0, -1, 0.85],
    [ 0.00, 0.018, -0.49, 0, 1, 0, 0, 0, 0, 0.90],
    [ 0.09, 0.012, -0.46, 0, 1, 0, 0, 0, 1, 0.85]
  ];
  for (const v of tv) { pos.push(v[0], v[1], v[2]); norm.push(v[3], v[4], v[5]); part.push(v[6], v[7], v[8], v[9]); }
  idx.push(tb, tb + 1, tb + 2, tb, tb + 2, tb + 3, tb, tb + 2, tb + 1, tb, tb + 3, tb + 2);

  // Graceful S-neck & head
  addLathe([
    [0.21, 0.025, 0.042, 0.042, 0.00],
    [0.29, 0.005, 0.031, 0.033, 0.22],
    [0.37, 0.045, 0.027, 0.029, 0.48],
    [0.44, 0.105, 0.026, 0.028, 0.72],
    [0.50, 0.132, 0.038, 0.037, 0.90],
    [0.56, 0.125, 0.024, 0.024, 1.00]
  ], 6, 1.0, 0.0, 0.15);

  // Golden dagger beak
  addLathe([
    [0.545, 0.124, 0.020, 0.022, 0.0],
    [0.645, 0.118, 0.011, 0.012, 0.55],
    [0.745, 0.112, 0.002, 0.002, 1.0]
  ], 5, 2.0, 0.0, 0.0);

  // Dual slender dark trailing stilt legs
  for (const side of [-1, 1]) {
    const lb = pos.length / 3;
    const xOff = side * 0.042;
    const lPts = [
      [xOff, -0.06, -0.10, 0.014, 0.0],
      [xOff * 0.9, -0.05, -0.35, 0.009, 0.48],
      [xOff * 0.8, -0.04, -0.62, 0.007, 0.92],
      [xOff * 0.8, -0.04, -0.68, 0.012, 1.0]
    ];
    for (let r = 0; r < lPts.length; r++) {
      const [lx, ly, lz, rad, fr] = lPts[r];
      for (let s = 0; s <= 4; s++) {
        const a = (s / 4) * Math.PI * 2;
        pos.push(lx + Math.cos(a) * rad, ly + Math.sin(a) * rad, lz);
        norm.push(Math.cos(a), Math.sin(a), 0);
        part.push(3.0, fr, side, 0.0);
      }
    }
    for (let r = 0; r < lPts.length - 1; r++) {
      for (let s = 0; s < 4; s++) {
        const a = lb + r * 5 + s;
        idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5);
      }
    }
  }

  // Cambered broad feathered wings with subtle primary tip scalloping
  const stations = [
    [0.07,  0.14, -0.22, 0.030, 0.028],
    [0.25,  0.17, -0.25, 0.056, 0.022],
    [0.45,  0.18, -0.27, 0.070, 0.017],
    [0.65,  0.13, -0.26, 0.052, 0.012],
    [0.82,  0.04, -0.25, 0.024, 0.008],
    [0.94, -0.06, -0.22, 0.004, 0.005],
    [1.02, -0.14, -0.20, -0.008, 0.003]
  ];
  const chordU = [0.0, 0.30, 0.68, 1.0];

  for (const side of [-1, 1]) {
    for (const faceSign of [1, -1]) {
      const wb = pos.length / 3;
      const nS = stations.length, nC = chordU.length;
      for (let i = 0; i < nS; i++) {
        const [sx, lZ, tZ, cY, th] = stations[i];
        const sf = i / (nS - 1);
        for (let j = 0; j < nC; j++) {
          const cu = chordU[j];
          const px = side * sx;
          const pz = lerp(lZ, tZ, cu);
          const arch = Math.sin(cu * Math.PI) * (0.046 * (1 - sf * 0.55));
          const halfT = th * Math.sin(Math.pow(cu, 0.65) * Math.PI) * 0.5;
          const py = 0.04 + cY + arch + faceSign * halfT;

          let nx = side * -0.08 * faceSign;
          let ny = faceSign * 0.97;
          let nz = (cu < 0.25 ? 0.25 : -0.15) * faceSign;
          const nl = Math.hypot(nx, ny, nz) || 1;
          pos.push(px, py, pz);
          norm.push(nx / nl, ny / nl, nz / nl);
          part.push(4.0, sf, side, clamp(cu * 0.70 + sf * 0.42, 0.08, 1.0));
        }
      }
      for (let i = 0; i < nS - 1; i++) {
        for (let j = 0; j < nC - 1; j++) {
          const a = wb + i * nC + j;
          const b = a + 1, c = a + nC, d = c + 1;
          if ((side * faceSign) >= 0) idx.push(a, c, b, b, c, d);
          else idx.push(a, b, c, b, d, c);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('aPartData', new THREE.Float32BufferAttribute(part, 4));
  geo.setIndex(idx);
  return geo;
}

// ============================================================================
// 3. PBR WOODEN BOAT BOW GROUP (SEPARATED MATERIALS FOR REAL PBR SPECULAR & SHADOWS!)
// ============================================================================
export function buildWoodenBoatGroup(woodTex) {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    normalMap: woodTex.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    aoMap: woodTex.armMap || null,
    aoMapIntensity: 0.72,
    roughnessMap: woodTex.armMap || null,
    roughness: woodTex.armMap ? 0.92 : 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide
  });

  const trimMat = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    normalMap: woodTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    aoMap: woodTex.armMap || null,
    aoMapIntensity: 0.68,
    roughnessMap: woodTex.armMap || null,
    color: new THREE.Color(0x7c5a3e),
    roughness: woodTex.armMap ? 0.74 : 0.46,
    metalness: 0.06,
    side: THREE.DoubleSide
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xb89b6a),
    roughness: 0.92,
    metalness: 0.0
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x1f2226),
    roughness: 0.38,
    metalness: 0.78
  });

  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffdfa8),
    emissive: new THREE.Color(0xff9b38),
    emissiveIntensity: 3.4,
    roughness: 0.15
  });

  function hullSection(z) {
    const t = clamp((z + 2.6) / 5.35, 0.0, 1.0);
    const halfBeam = 1.18 * Math.pow(1.0 - Math.pow(t, 1.85), 0.72);
    const sheerY = 0.66 + Math.pow(t, 2.35) * 0.44 - Math.sin(t * Math.PI) * 0.06;
    const keelY = -0.22 + Math.pow(t, 3.2) * 0.55;
    return { halfBeam: Math.max(0.025, halfBeam), sheerY, keelY };
  }

  function makeQuadGeo() {
    return { pos: [], norm: [], uvs: [], idx: [] };
  }
  function pushQuad(g, p0, p1, p2, p3, u0, v0, u1, v1) {
    const base = g.pos.length / 3;
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const pts = [p0, p1, p2, p3], us = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (let i = 0; i < 4; i++) {
      g.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      g.norm.push(nx, ny, nz);
      g.uvs.push(us[i][0], us[i][1]);
    }
    g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function toMesh(g, mat) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uvs, 2));
    geo.setIndex(g.idx);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  const hullG = makeQuadGeo();
  const trimG = makeQuadGeo();
  const zSteps = 22, plankRows = 5, wallT = 0.055;

  for (const side of [-1, 1]) {
    for (let iz = 0; iz < zSteps; iz++) {
      const z0 = lerp(-2.6, 2.72, iz / zSteps);
      const z1 = lerp(-2.6, 2.72, (iz + 1) / zSteps);
      const s0 = hullSection(z0), s1 = hullSection(z1);

      for (let ir = 0; ir < plankRows; ir++) {
        const f0 = ir / plankRows, f1 = (ir + 1) / plankRows;
        const fl0 = 0.62 + 0.38 * Math.pow(f0, 0.68), fl1 = 0.62 + 0.38 * Math.pow(f1, 0.68);
        const x00 = side * s0.halfBeam * fl0, y00 = lerp(s0.keelY, s0.sheerY, f0);
        const x01 = side * s0.halfBeam * fl1, y01 = lerp(s0.keelY, s0.sheerY, f1);
        const x10 = side * s1.halfBeam * fl0, y10 = lerp(s1.keelY, s1.sheerY, f0);
        const x11 = side * s1.halfBeam * fl1, y11 = lerp(s1.keelY, s1.sheerY, f1);

        const u0 = z0 * 0.45, u1 = z1 * 0.45, v0 = ir / 3.0, v1 = (ir + 1) / 3.0;
        if (side > 0) pushQuad(hullG, [x00, y00, z0], [x10, y10, z1], [x11, y11, z1], [x01, y01, z0], u0, v0, u1, v1);
        else pushQuad(hullG, [x01, y01, z0], [x11, y11, z1], [x10, y10, z1], [x00, y00, z0], u0, v0, u1, v1);

        const ix00 = side * Math.max(0, Math.abs(x00) - wallT);
        const ix01 = side * Math.max(0, Math.abs(x01) - wallT);
        const ix10 = side * Math.max(0, Math.abs(x10) - wallT);
        const ix11 = side * Math.max(0, Math.abs(x11) - wallT);
        if (side > 0) pushQuad(hullG, [ix01, y01, z0], [ix11, y11, z1], [ix10, y10, z1], [ix00, y00, z0], u0, v0, u1, v1);
        else pushQuad(hullG, [ix00, y00, z0], [ix10, y10, z1], [ix11, y11, z1], [ix01, y01, z0], u0, v0, u1, v1);
      }

      // Dark teak gunwale rail
      const gx0 = side * s0.halfBeam, gx1 = side * s1.halfBeam;
      const igx0 = side * Math.max(0, s0.halfBeam - wallT * 1.5);
      const igx1 = side * Math.max(0, s1.halfBeam - wallT * 1.5);
      const gy0 = s0.sheerY + 0.025, gy1 = s1.sheerY + 0.025;
      if (side > 0) {
        pushQuad(trimG, [igx0, gy0, z0], [gx0, gy0, z0], [gx1, gy1, z1], [igx1, gy1, z1], z0 * 0.4, 0, z1 * 0.4, 0.35);
      } else {
        pushQuad(trimG, [gx0, gy0, z0], [igx0, gy0, z0], [igx1, gy1, z1], [gx1, gy1, z1], z0 * 0.4, 0, z1 * 0.4, 0.35);
      }
    }
  }

  // Floorboards & triangular foredeck
  for (let iz = 0; iz < 14; iz++) {
    const z0 = lerp(-2.4, 2.05, iz / 14), z1 = lerp(-2.4, 2.05, (iz + 1) / 14);
    const w0 = hullSection(z0).halfBeam * 0.68, w1 = hullSection(z1).halfBeam * 0.68;
    pushQuad(hullG, [-w0, 0.06, z0], [w0, 0.06, z0], [w1, 0.06, z1], [-w1, 0.06, z1], 0, z0 * 0.5, 1.5, z1 * 0.5);
  }
  for (let iz = 0; iz < 6; iz++) {
    const z0 = lerp(1.45, 2.66, iz / 6), z1 = lerp(1.45, 2.66, (iz + 1) / 6);
    const s0 = hullSection(z0), s1 = hullSection(z1);
    const w0 = Math.max(0.01, s0.halfBeam - 0.05), w1 = Math.max(0.01, s1.halfBeam - 0.05);
    pushQuad(hullG, [-w0, s0.sheerY - 0.14, z0], [w0, s0.sheerY - 0.14, z0], [w1, s1.sheerY - 0.14, z1], [-w1, s1.sheerY - 0.14, z1], 0, z0 * 0.5, 1.2, z1 * 0.5);
  }

  group.add(toMesh(hullG, hullMat));
  group.add(toMesh(trimG, trimMat));

  // Cross bench, inner ribs, prow stempost & mooring bitt
  function addBox(w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  }

  addBox(hullSection(0.42).halfBeam * 1.84, 0.055, 0.34, 0, 0.43, 0.42, hullMat);
  for (const rz of [-1.1, -0.35, 0.42, 1.15]) {
    const s = hullSection(rz);
    const rx = s.halfBeam * 0.80;
    addBox(0.055, s.sheerY - 0.12, 0.065, -rx, (s.keelY + s.sheerY) * 0.52, rz, trimMat);
    addBox(0.055, s.sheerY - 0.12, 0.065,  rx, (s.keelY + s.sheerY) * 0.52, rz, trimMat);
  }
  addBox(0.09, 0.42, 0.12, 0, 0.96, 2.72, trimMat);
  addBox(0.095, 0.32, 0.095, 0, 0.92, 2.26, trimMat);

  // Coiled golden hemp rope on foredeck
  for (let coil = 0; coil < 3; coil++) {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.165 - coil * 0.036, 0.021, 10, 28), ropeMat);
    torus.rotation.x = Math.PI * 0.5;
    torus.position.set(-0.22, 0.77 + coil * 0.015, 1.84);
    torus.castShadow = true;
    torus.receiveShadow = true;
    group.add(torus);
  }

  // Classic warm fisherman's bow lantern with real localized warm PointLight!
  const lx = 0.25, ly = 1.16, lz = 2.08;
  addBox(0.042, 0.38, 0.042, lx, ly - 0.17, lz, trimMat);
  addBox(0.028, 0.028, 0.15, lx, ly + 0.02, lz + 0.06, ironMat);
  addBox(0.115, 0.03, 0.115, lx, ly - 0.035, lz + 0.11, ironMat);
  addBox(0.105, 0.025, 0.105, lx, ly - 0.195, lz + 0.11, ironMat);
  const glass = addBox(0.088, 0.135, 0.088, lx, ly - 0.115, lz + 0.11, lanternGlassMat);
  glass.castShadow = false;

  const lanternLight = new THREE.PointLight(0xffa448, 2.8, 7.5, 1.6);
  lanternLight.position.set(lx, ly - 0.12, lz + 0.11);
  group.add(lanternLight);

  return { group, lanternLight, lanternGlassMat };
}
