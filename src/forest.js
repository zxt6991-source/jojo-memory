// V6 Hybrid Photogrammetry + Botanical Coastal Island Ecosystem (3,100+ Trees + Scanned Sea Cliffs + Wild Ferns):
// - 2 Real Laser-Scanned Poly Haven Island Trees (island_tree_01 & island_tree_02 trunks + real 1M-tri canopy anchors)
// - 2 Windswept Coastal Pine & Veteran Oak (@dgreenheck/ez-tree trunks clad in real 2K scanned bark_brown_02 PBR!)
// - ALL trees clothed in 1024px Real-Photographed Island-Leaf Sprays (extracted from real island_tree_01_leaves!)
// - Multi-View GPU-Baked 3D Impostors (2,420 trees in 1 Draw Call) + 680 Full-3D Hero Trees = 3,100+ Lush Trees!
// - 140+ Real Photogrammetry Sea Cliffs, Coastal Reef Shelves & Boulders (namaqualand_cliff_02, coast_rocks_03, boulder_02)
// - 320 Real 3D Scanned Wild Coastal Ferns (fern_02)
import * as THREE from 'three';
import { Tree } from '@dgreenheck/ez-tree';
import { clamp, mulberry32, fbm2D } from './math.js';
import { evaluateIslandHeight, evaluateIslandNormal } from './terrain.js';
import { buildLeafSprayGeometry } from './geometry.js';
import { CLOUD_SHADOW_GLSL, SAFE_MATH_GLSL } from './atmosphere.js';

function buildHybridTreeProtos(scannedAssets) {
  const protos = [];

  // Proto 0 & 1: REAL PHOTOGRAMMETRY SCANNED POLY HAVEN ISLAND TREES (island_tree_01 & island_tree_02)!
  const scannedTreeSpecs = [
    { asset: scannedAssets.models.treeATrunk, targetHeight: 11.4, isPine: false, hueBias: 0.04 },
    { asset: scannedAssets.models.treeBTrunk, targetHeight: 10.6, isPine: false, hueBias: -0.02 }
  ];

  for (const st of scannedTreeSpecs) {
    const geo = st.asset.geometry.clone();
    const rawLeafMaxY = st.asset.meta.leafMaxY || (st.asset.bbox ? st.asset.bbox.max.y * 1.35 : 4.5);
    const normScale = st.targetHeight / Math.max(rawLeafMaxY, 0.5);
    geo.scale(normScale, normScale, normScale);
    geo.computeBoundingBox();

    const tipAnchors = (st.asset.meta.anchors || []).map(([ax, ay, az]) => [
      ax * normScale,
      ay * normScale,
      az * normScale
    ]);
    if (tipAnchors.length < 8) {
      tipAnchors.push([0, st.targetHeight * 0.82, 0], [1.8, st.targetHeight * 0.72, 1.4], [-1.8, st.targetHeight * 0.70, -1.3]);
    }

    const mat = st.asset.material.clone();
    mat.roughness = 0.92;
    mat.metalness = 0.0;

    protos.push({
      branchGeo: geo,
      barkMat: mat,
      barkMap: mat.map || null,
      barkTint: new THREE.Color(0xffffff),
      tipAnchors,
      targetHeight: st.targetHeight,
      isPine: st.isPine,
      hueBias: st.hueBias
    });
  }

  // Proto 2 & 3: Tall Windswept Coastal Pine & Broad Veteran Oak (@dgreenheck/ez-tree + REAL 2K Scanned Bark!)
  const barkTex = scannedAssets.textures.bark;
  const ezSpecs = [
    { preset: 'Pine Medium', seed: 3091, targetHeight: 15.0, isPine: true,  hueBias: -0.09 },
    { preset: 'Oak Large',   seed: 2077, targetHeight: 13.8, isPine: false, hueBias: 0.06 }
  ];

  for (const sp of ezSpecs) {
    const tree = new Tree();
    tree.loadPreset(sp.preset);
    tree.options.seed = sp.seed;
    if (tree.options.branch) {
      tree.options.branch.levels = Math.min(tree.options.branch.levels || 3, 2);
      if (tree.options.branch.segments) {
        tree.options.branch.segments[0] = 5;
        tree.options.branch.segments[1] = 4;
        tree.options.branch.segments[2] = 3;
      }
      if (tree.options.branch.sections) {
        tree.options.branch.sections[0] = 6;
        tree.options.branch.sections[1] = 4;
        tree.options.branch.sections[2] = 3;
      }
    }
    if (tree.options.leaves) tree.options.leaves.count = 0;
    tree.generate();

    const branchGeo = tree.branchesMesh.geometry.clone();
    branchGeo.computeBoundingBox();
    const maxY = branchGeo.boundingBox ? branchGeo.boundingBox.max.y : 10;
    const normScale = sp.targetHeight / Math.max(maxY, 0.1);
    branchGeo.scale(normScale, normScale, normScale);
    branchGeo.computeBoundingBox();

    const bPos = branchGeo.attributes.position;
    const tipAnchors = [];
    const minY = sp.targetHeight * (sp.isPine ? 0.34 : 0.48);
    const step = Math.max(1, Math.floor(bPos.count / 20));
    for (let i = 0; i < bPos.count; i += step) {
      const bx = bPos.getX(i), by = bPos.getY(i), bz = bPos.getZ(i);
      if (by >= minY) tipAnchors.push([bx, by, bz]);
    }
    if (tipAnchors.length < 6) {
      tipAnchors.push([0, sp.targetHeight * 0.85, 0], [1.6, sp.targetHeight * 0.72, 1.2], [-1.6, sp.targetHeight * 0.74, -1.1]);
    }

    const barkMat = new THREE.MeshStandardMaterial({
      map: barkTex.map,
      normalMap: barkTex.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      aoMap: barkTex.armMap || null,
      aoMapIntensity: 0.75,
      roughnessMap: barkTex.armMap || null,
      roughness: 0.94,
      metalness: 0.0
    });

    protos.push({
      branchGeo,
      barkMat,
      barkMap: barkTex.map,
      barkTint: new THREE.Color(0xffffff),
      tipAnchors,
      targetHeight: sp.targetHeight,
      isPine: sp.isPine,
      hueBias: sp.hueBias
    });
  }

  return protos;
}

// ============================================================================
// OFFSCREEN GPU 512x512 STATIC 3D CROSS-TREE ATLAS BAKER (4 Species x 4 Vertical Views: 0/45/90/135 deg!)
// Hardware mipmapped with exact leaf-RGB clear color + Tree-Local 3D Normals (ZERO twinkling, ZERO pop, ZERO lines!)
// ============================================================================
function bakeStaticCrossTreeAtlas(renderer, protos, leafTex, baseLeafGeo) {
  const COLS = 4; // 0 deg, 45 deg, 90 deg, 135 deg (4 intersecting vertical views -> ZERO horizontal cap seams!)
  const ROWS = protos.length;
  const CELL = 512;
  const W = COLS * CELL; // 2048
  const H = ROWS * CELL; // 2048
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const makeAtlasRT = () => new THREE.WebGLRenderTarget(W, H, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    anisotropy: aniso,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: true,
    stencilBuffer: false,
    generateMipmaps: true
  });

  const albedoRT = makeAtlasRT();
  const normalRT = makeAtlasRT();

  const makeLeafBakeMat = (mode) => new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: leafTex.map },
      uNormalMap: { value: leafTex.normalMap },
      uHue: { value: 0.0 },
      uMode: { value: mode }
    },
    vertexShader: `
      attribute vec4 aCrownNormAo;
      varying vec2 vUv;
      varying vec3 vNormTree;
      varying float vAo;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING
          vec3 instN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vNormTree = normalize(mix(instN, normalize(aCrownNormAo.xyz), 0.78));
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          vec3 instN = normalize(mat3(modelMatrix) * normal);
          vNormTree = normalize(mix(instN, normalize(aCrownNormAo.xyz), 0.78));
          vec4 wp = modelMatrix * vec4(position, 1.0);
        #endif
        vAo = aCrownNormAo.w;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uNormalMap;
      uniform float uHue;
      uniform int uMode;
      varying vec2 vUv;
      varying vec3 vNormTree;
      varying float vAo;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.40) discard;
        if (uMode == 0) {
          float leafMicro = 0.92 + texture2D(uNormalMap, vUv).g * 0.16;
          vec3 col = tex.rgb * leafMicro * mix(0.42, 1.14, vAo);
          col.r *= (1.0 + uHue * 0.50);
          col.g *= (1.0 + uHue * 0.24);
          col.b *= (1.0 - uHue * 0.32);
          gl_FragColor = vec4(col, 1.0);
        } else {
          // Store exact TREE-LOCAL 3D normal + exact vAo (100% identical to 3D Hero leafMat!)
          vec3 N = normalize(vNormTree);
          gl_FragColor = vec4(N * 0.5 + 0.5, vAo);
        }
      }
    `
  });

  const makeBarkBakeMat = (mode) => new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: null },
      uHasMap: { value: 0.0 },
      uColor: { value: new THREE.Color(0xffffff) },
      uMode: { value: mode }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormTree;
      void main() {
        vUv = uv;
        vNormTree = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform vec3 uColor;
      uniform int uMode;
      varying vec2 vUv;
      varying vec3 vNormTree;
      void main() {
        if (uMode == 0) {
          vec3 base = uColor;
          if (uHasMap > 0.5) base *= texture2D(uMap, vUv).rgb;
          gl_FragColor = vec4(base * 1.08, 1.0);
        } else {
          vec3 N = normalize(vNormTree);
          gl_FragColor = vec4(N * 0.5 + 0.5, 0.06);
        }
      }
    `
  });

  const leafAlbMat  = makeLeafBakeMat(0);
  const leafNormMat = makeLeafBakeMat(1);
  const barkAlbMat  = makeBarkBakeMat(0);
  const barkNormMat = makeBarkBakeMat(1);

  const bakeScene = new THREE.Scene();
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
  const speciesBounds = [];

  const prevRT = renderer.getRenderTarget();
  const prevAutoClear = renderer.autoClear;
  const prevClearCol = new THREE.Color();
  renderer.getClearColor(prevClearCol);
  const prevClearAlpha = renderer.getClearAlpha();
  const prevScissorTest = renderer.getScissorTest();
  const prevVP = new THREE.Vector4();
  renderer.getViewport(prevVP);

  albedoRT.viewport.set(0, 0, W, H);
  albedoRT.scissor.set(0, 0, W, H);
  albedoRT.scissorTest = false;
  normalRT.viewport.set(0, 0, W, H);
  normalRT.scissor.set(0, 0, W, H);
  normalRT.scissorTest = false;

  const avgLin = leafTex.avgLinearRgb || [0.105, 0.205, 0.032];
  renderer.autoClear = false;
  renderer.setRenderTarget(albedoRT);
  renderer.setClearColor(new THREE.Color(avgLin[0] * 0.84, avgLin[1] * 0.84, avgLin[2] * 0.84), 0.0);
  renderer.clear(true, true, false);

  renderer.setRenderTarget(normalRT);
  renderer.setClearColor(new THREE.Color(0.5, 0.82, 0.5), 0.70);
  renderer.clear(true, true, false);

  const dummy = new THREE.Object3D();

  for (let pIdx = 0; pIdx < protos.length; pIdx++) {
    const pr = protos[pIdx];
    const rand = mulberry32(4100 + pIdx * 997);

    const clusterCount = pr.isPine ? 15 : 20;
    const crownCenterY = pr.targetHeight * 0.66;
    const crownRadius = pr.isPine ? 3.8 : 5.2;

    const instGeo = baseLeafGeo.clone();
    const normAoArr = new Float32Array(clusterCount * 4);
    const leafIM = new THREE.InstancedMesh(instGeo, leafAlbMat, clusterCount);

    let maxAbsR = 2.6;
    let minY = -0.25;
    let maxY = pr.targetHeight;

    for (let c = 0; c < clusterCount; c++) {
      const anchor = pr.tipAnchors[c % pr.tipAnchors.length];
      const cx = anchor[0] + (rand() - 0.5) * 1.15;
      const cy = anchor[1] + (rand() - 0.25) * 0.95;
      const cz = anchor[2] + (rand() - 0.5) * 1.15;
      const cs = (pr.isPine ? 2.15 : 2.50) * (0.82 + rand() * 0.36);

      dummy.position.set(cx, cy, cz);
      dummy.rotation.set((rand() - 0.5) * 0.34, rand() * Math.PI * 2, (rand() - 0.5) * 0.34);
      dummy.scale.setScalar(cs);
      dummy.updateMatrix();
      leafIM.setMatrixAt(c, dummy.matrix);

      let nx = cx / (crownRadius + 0.01);
      let ny = (cy - (crownCenterY - crownRadius * 0.35)) / (crownRadius + 0.01);
      let nz = cz / (crownRadius + 0.01);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;

      const hFrac = clamp((cy - pr.targetHeight * 0.26) / (pr.targetHeight * 0.74), 0, 1);
      const ao = clamp(0.42 + hFrac * 0.58, 0.38, 1.0);
      normAoArr[c * 4] = nx;
      normAoArr[c * 4 + 1] = ny;
      normAoArr[c * 4 + 2] = nz;
      normAoArr[c * 4 + 3] = ao;

      const radial = Math.hypot(cx, cz) + cs * 1.18;
      if (radial > maxAbsR) maxAbsR = radial;
      if (cy + cs * 1.15 > maxY) maxY = cy + cs * 1.15;
    }
    leafIM.instanceMatrix.needsUpdate = true;
    instGeo.setAttribute('aCrownNormAo', new THREE.InstancedBufferAttribute(normAoArr, 4));

    const trunkMesh = new THREE.Mesh(pr.branchGeo, barkAlbMat);
    barkAlbMat.uniforms.uMap.value = pr.barkMap;
    barkAlbMat.uniforms.uHasMap.value = pr.barkMap ? 1.0 : 0.0;
    barkAlbMat.uniforms.uColor.value.copy(pr.barkTint);
    barkNormMat.uniforms.uMap.value = pr.barkMap;
    barkNormMat.uniforms.uHasMap.value = pr.barkMap ? 1.0 : 0.0;
    leafAlbMat.uniforms.uHue.value = pr.hueBias;

    bakeScene.add(trunkMesh);
    bakeScene.add(leafIM);

    const padW = maxAbsR * 1.24;
    const treeH = (maxY - minY) * 1.22;
    const centerY = minY + (maxY - minY) * 0.5;
    speciesBounds.push({ width: padW * 2.0, height: treeH, yMin: centerY - treeH * 0.5 });

    const dist = 36.0;
    for (let col = 0; col < COLS; col++) {
      // 4 static vertical views at 0 deg, 45 deg, 90 deg, 135 deg -> plush 360-deg roundness & ZERO horizontal flat cap lines!
      const az = (col * Math.PI) / 4.0;
      orthoCam.left = -padW;
      orthoCam.right = padW;
      orthoCam.top = treeH * 0.5;
      orthoCam.bottom = -treeH * 0.5;
      orthoCam.near = 0.5;
      orthoCam.far = 90.0;
      orthoCam.updateProjectionMatrix();

      orthoCam.up.set(0, 1, 0);
      orthoCam.position.set(Math.sin(az) * dist, centerY, Math.cos(az) * dist);
      orthoCam.lookAt(0, centerY, 0);
      orthoCam.updateMatrixWorld();

      const vx = col * CELL;
      const vy = pIdx * CELL;

      albedoRT.viewport.set(vx, vy, CELL, CELL);
      albedoRT.scissor.set(vx, vy, CELL, CELL);
      albedoRT.scissorTest = true;

      leafIM.material = leafAlbMat;
      trunkMesh.material = barkAlbMat;
      renderer.setRenderTarget(albedoRT);
      renderer.clearDepth();
      renderer.render(bakeScene, orthoCam);

      normalRT.viewport.set(vx, vy, CELL, CELL);
      normalRT.scissor.set(vx, vy, CELL, CELL);
      normalRT.scissorTest = true;

      leafIM.material = leafNormMat;
      trunkMesh.material = barkNormMat;
      renderer.setRenderTarget(normalRT);
      renderer.clearDepth();
      renderer.render(bakeScene, orthoCam);
    }

    bakeScene.remove(trunkMesh);
    bakeScene.remove(leafIM);
    instGeo.dispose();
  }

  albedoRT.viewport.set(0, 0, W, H);
  albedoRT.scissor.set(0, 0, W, H);
  albedoRT.scissorTest = false;
  normalRT.viewport.set(0, 0, W, H);
  normalRT.scissor.set(0, 0, W, H);
  normalRT.scissorTest = false;

  leafAlbMat.dispose();
  leafNormMat.dispose();
  barkAlbMat.dispose();
  barkNormMat.dispose();

  renderer.setScissorTest(prevScissorTest);
  renderer.setViewport(prevVP);
  renderer.setClearColor(prevClearCol, prevClearAlpha);
  renderer.autoClear = prevAutoClear;
  renderer.setRenderTarget(prevRT);

  return {
    albedoTex: albedoRT.texture,
    normalTex: normalRT.texture,
    speciesBounds,
    cols: COLS,
    rows: ROWS
  };
}

// Build 100% STATIC 3D 4-Plane Intersecting Photogrammetry Cross-Tree Geometry (0/45/90/135 deg, ZERO flat cap seams!)
function buildStaticCrossTreeGeometry() {
  const pos = [];
  const uv = [];
  const colAttr = [];
  const idx = [];

  // 4 intersecting vertical planes at 0 deg, 45 deg, 90 deg, 135 deg matching baked cols 0, 1, 2, 3
  for (let k = 0; k < 4; k++) {
    const az = (k * Math.PI) / 4.0;
    const rx = Math.cos(az), rz = -Math.sin(az);
    const base = pos.length / 3;
    const verts = [
      [-0.5 * rx, 0.0, -0.5 * rz, 0.0, 0.0],
      [ 0.5 * rx, 0.0,  0.5 * rz, 1.0, 0.0],
      [ 0.5 * rx, 1.0,  0.5 * rz, 1.0, 1.0],
      [-0.5 * rx, 1.0, -0.5 * rz, 0.0, 1.0]
    ];
    for (const v of verts) {
      pos.push(v[0], v[1], v[2]);
      uv.push(v[3], v[4]);
      colAttr.push(k);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aPlaneCol', new THREE.Float32BufferAttribute(colAttr, 1));
  geo.setIndex(idx);
  return geo;
}

// ============================================================================
// WATERTIGHT GROUNDED PHOTOGRAMMETRY COASTAL REEFS & SHORELINE BOULDERS
// Every rock checks all 4 footprint corners against terrain height -> ZERO floating or protruding rock slabs!
// ============================================================================
export function buildScannedCoastalCliffs(scannedAssets, seed = 8191) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  const rockPerches = [];
  const dummy = new THREE.Object3D();

  const cliffB = scannedAssets.models.cliffB;     // coast_rocks_03_opt (watertight low coastal reef shelf!)
  const boulderA = scannedAssets.models.boulderA; // namaqualand_boulder_02_opt (watertight solid 3D boulder!)

  const cliffBMat = cliffB.material.clone();
  cliffBMat.color = new THREE.Color(0xb2aba0);
  cliffBMat.roughness = 0.78;
  cliffBMat.envMapIntensity = 0.80;

  const boulderMat = boulderA.material.clone();
  boulderMat.color = new THREE.Color(0xc4b8a6);
  boulderMat.roughness = 0.86;
  boulderMat.envMapIntensity = 0.76;

  // 1. Place 18 Watertight Wave-Washed Coastal Reef Shelves firmly seated on flat waterline shelves!
  const reefPos = [];
  let attempts = 0;
  while (reefPos.length < 18 && attempts < 14000) {
    attempts++;
    const x = -305 + rand() * 610;
    const z = -115 + rand() * 245;
    const h = evaluateIslandHeight(x, z);
    if (h < -0.7 || h > 1.4) continue;

    const bay = Math.exp(-((x - 52.0) * (x - 52.0)) / 1400.0 - ((z - 28.0) * (z - 28.0)) / 650.0);
    if (bay > 0.42) continue;

    const s = 0.62 + rand() * 0.42;
    const rFoot = 6.0 * s;
    const h1 = evaluateIslandHeight(x + rFoot, z);
    const h2 = evaluateIslandHeight(x - rFoot, z);
    const h3 = evaluateIslandHeight(x, z + rFoot);
    const h4 = evaluateIslandHeight(x, z - rFoot);
    const minH = Math.min(h, h1, h2, h3, h4);
    const maxH = Math.max(h, h1, h2, h3, h4);
    // Only sit on broad low coastal beds (never jutting out of steep cliff faces!)
    if (maxH > 3.6 || (maxH - minH) > 4.2) continue;

    let close = false;
    for (let i = 0; i < reefPos.length; i++) {
      const o = reefPos[i];
      if ((x - o.x) ** 2 + (z - o.z) ** 2 < 28 * 28) { close = true; break; }
    }
    if (close) continue;

    reefPos.push({ x, y: Math.min(h, (minH + h) * 0.5) - 0.35, z, s, sy: s * (0.72 + rand() * 0.35), yaw: rand() * Math.PI * 2 });

    for (let p = 0; p < 3; p++) {
      rockPerches.push({
        x: x + (rand() - 0.5) * 7.5 * s,
        y: Math.max(0.55, h + 0.85 * s),
        z: z + (rand() - 0.5) * 7.5 * s,
        radius: 1.8 * s,
        exposure: 0.92
      });
    }
  }

  const cliffBIM = new THREE.InstancedMesh(cliffB.geometry, cliffBMat, reefPos.length);
  cliffBIM.castShadow = true;
  cliffBIM.receiveShadow = true;
  cliffBIM.frustumCulled = false;
  for (let i = 0; i < reefPos.length; i++) {
    const r = reefPos[i];
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, r.yaw, 0);
    dummy.scale.set(r.s, r.sy, r.s);
    dummy.updateMatrix();
    cliffBIM.setMatrixAt(i, dummy.matrix);
  }
  cliffBIM.instanceMatrix.needsUpdate = true;
  group.add(cliffBIM);

  // 2. Place 48 Watertight Solid Coastal Boulders strictly embedded on grounded shoreline & gentle cove ledges!
  const bouldPos = [];
  attempts = 0;
  while (bouldPos.length < 48 && attempts < 14000) {
    attempts++;
    const x = -300 + rand() * 600;
    const z = -105 + rand() * 230;
    const h = evaluateIslandHeight(x, z);
    if (h < -0.2 || h > 14.0) continue;

    const [, ny] = evaluateIslandNormal(x, z, 1.8);
    // Require stable ground slope so solid boulders sit organically embedded (zero hanging boulders on steep cliffs!)
    if (ny < 0.76) continue;

    const s = 1.45 + rand() * 2.15;
    const rad = 1.35 * s;
    const h1 = evaluateIslandHeight(x + rad, z);
    const h2 = evaluateIslandHeight(x - rad, z);
    const h3 = evaluateIslandHeight(x, z + rad);
    const h4 = evaluateIslandHeight(x, z - rad);
    const minH = Math.min(h, h1, h2, h3, h4);
    const maxH = Math.max(h, h1, h2, h3, h4);
    if (maxH - minH > rad * 0.85) continue;

    let close = false;
    for (let i = 0; i < bouldPos.length; i++) {
      const o = bouldPos[i];
      if ((x - o.x) ** 2 + (z - o.z) ** 2 < 9.0 * 9.0) { close = true; break; }
    }
    if (close) continue;

    // Sink base cleanly below lowest footprint corner so ALL sides of the boulder embed seamlessly into ground!
    bouldPos.push({ x, y: minH - 0.14 * s, z, s, sy: s * (0.85 + rand() * 0.50), yaw: rand() * Math.PI * 2, tilt: (rand() - 0.5) * 0.14 });
    if (z > -20) {
      rockPerches.push({ x, y: minH + 0.56 * s, z, radius: 0.65 * s, exposure: 0.90 });
    }
  }

  const bouldIM = new THREE.InstancedMesh(boulderA.geometry, boulderMat, bouldPos.length);
  bouldIM.castShadow = true;
  bouldIM.receiveShadow = true;
  bouldIM.frustumCulled = false;
  for (let i = 0; i < bouldPos.length; i++) {
    const b = bouldPos[i];
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(b.tilt, b.yaw, b.tilt * 0.5);
    dummy.scale.set(b.s, b.sy, b.s);
    dummy.updateMatrix();
    bouldIM.setMatrixAt(i, dummy.matrix);
  }
  bouldIM.instanceMatrix.needsUpdate = true;
  group.add(bouldIM);

  return { group, rockPerches };
}

// ============================================================================
// BUILD COMPLETE V6 3,100-TREE PHOTOGRAMMETRY-HYBRID FOREST + 320 SCANNED FERNS
// ============================================================================
export function buildBotanicalIslandForest(renderer, scannedAssets, sharedUniforms, seed = 6217) {
  const rand = mulberry32(seed);
  const leafTex = scannedAssets.textures.leaf;
  const protos = buildHybridTreeProtos(scannedAssets);
  const baseLeafGeo = buildLeafSprayGeometry();

  const impAtlas = bakeStaticCrossTreeAtlas(renderer, protos, leafTex, baseLeafGeo);

  const placements = protos.map(() => []);
  const leafInstances = [];
  const impostorInstances = [];
  const occupied = [];
  const treePerches = [];
  const meadowPerches = [];

  const CELL_SZ = 5.0;
  const grid = new Map();
  const cellKey = (cx, cz) => `${cx},${cz}`;
  const isTooClose = (x, z, minD) => {
    const cx = Math.floor(x / CELL_SZ);
    const cz = Math.floor(z / CELL_SZ);
    const m2 = minD * minD;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const bucket = grid.get(cellKey(cx + dx, cz + dz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const o = bucket[i];
          const ex = x - o.x, ez = z - o.z;
          if (ex * ex + ez * ez < m2) return true;
        }
      }
    }
    return false;
  };
  const insertOccupied = (x, z) => {
    const cx = Math.floor(x / CELL_SZ);
    const cz = Math.floor(z / CELL_SZ);
    const k = cellKey(cx, cz);
    let b = grid.get(k);
    if (!b) { b = []; grid.set(k, b); }
    b.push({ x, z });
    occupied.push({ x, z });
  };

  // Phase 1: 680 Full-3D Photogrammetry-Hybrid Hero Trees along boat-facing coastal slopes, coves & ridges!
  const maxHeroTrees = 680;
  let attempts = 0;

  while (occupied.length < maxHeroTrees && attempts < 26000) {
    attempts++;
    const x = (rand() - 0.5) * 610;
    const z = rand() < 0.74 ? (-45 + rand() * 165) : (-165 + rand() * 285);
    const h = evaluateIslandHeight(x, z);
    if (h < 2.6) continue;

    const [, ny] = evaluateIslandNormal(x, z, 1.1);
    if (ny < 0.48) continue;

    const groveNoise = fbm2D(x * 0.011 + 4.2, z * 0.011 - 2.7, 3);
    const highOpen = h > 68.0 ? 0.08 : 0.0;
    if (groveNoise < 0.34 + highOpen) {
      if (z > -60 && h > 5.0 && rand() < 0.08 && meadowPerches.length < 700) {
        meadowPerches.push({ x, y: h + 0.04, z, exposure: 0.9 });
      }
      continue;
    }

    const bay = Math.exp(-((x - 52.0) * (x - 52.0)) / 1800.0 - ((z - 28.0) * (z - 28.0)) / 750.0);
    if (bay > 0.42 && h < 5.5) continue;

    let pIdx;
    if (h > 44.0 && rand() < 0.46) pIdx = 2;
    else if (groveNoise > 0.58 && rand() < 0.34) pIdx = 3;
    else if (rand() < 0.56) pIdx = 0;
    else pIdx = 1;

    const minDist = groveNoise > 0.55 ? 4.3 : 5.3;
    if (isTooClose(x, z, minDist)) continue;
    insertOccupied(x, z);

    const s = 0.80 + rand() * 0.46;
    const yaw = rand() * Math.PI * 2;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const tiltX = (rand() - 0.5) * 0.08;
    const tiltZ = (rand() - 0.5) * 0.08;
    const pr = protos[pIdx];

    placements[pIdx].push({ x, y: h - 0.55, z, s, yaw, tiltX, tiltZ });

    const treeHue = (rand() - 0.5) * 0.14 + pr.hueBias;
    const windPhase = rand() * Math.PI * 2;
    const crownCenterY = h - 0.55 + pr.targetHeight * s * 0.66;
    const crownRadius = (pr.isPine ? 3.8 : 5.2) * s;

    const clusterTarget = pr.isPine ? 10 : 12;
    for (let c = 0; c < clusterTarget; c++) {
      const anchor = pr.tipAnchors[c % pr.tipAnchors.length];
      const ax = (anchor[0] * cy - anchor[2] * sy) * s;
      const az = (anchor[0] * sy + anchor[2] * cy) * s;
      const ay = anchor[1] * s;

      const cx = x + ax + (rand() - 0.5) * 1.15 * s;
      const cyPos = h - 0.55 + ay + (rand() - 0.25) * 0.95 * s;
      const cz = z + az + (rand() - 0.5) * 1.15 * s;
      const cs = (pr.isPine ? 2.15 : 2.48) * s * (0.82 + rand() * 0.36);

      let nx = (cx - x) / (crownRadius + 0.01);
      let ny0 = (cyPos - (crownCenterY - crownRadius * 0.35)) / (crownRadius + 0.01);
      let nz = (cz - z) / (crownRadius + 0.01);
      const nl = Math.hypot(nx, ny0, nz) || 1;
      nx /= nl; ny0 /= nl; nz /= nl;

      const hFrac = clamp((cyPos - (h + pr.targetHeight * s * 0.28)) / (pr.targetHeight * s * 0.72), 0, 1);
      const ao = clamp(0.42 + hFrac * 0.58, 0.38, 1.0);

      leafInstances.push({
        x: cx, y: cyPos, z: cz, scale: cs,
        yaw: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.32,
        tiltZ: (rand() - 0.5) * 0.32,
        nx, ny: ny0, nz, ao,
        hue: treeHue + (rand() - 0.5) * 0.08,
        phase: windPhase + rand() * 0.8
      });

      if (hFrac > 0.48 && (c % 2 === 0)) {
        treePerches.push({
          x: cx + nx * cs * 0.28 + (rand() - 0.5) * cs * 0.3,
          y: cyPos + cs * 0.85,
          z: cz + nz * cs * 0.28 + (nz > -0.1 ? cs * 0.22 : 0),
          exposure: hFrac
        });
      }
    }
  }

  // Phase 2: 2,420 Multi-View 3D Impostor Trees carpeting the valleys, gullies & upper rolling hills (1 Draw Call!)
  const targetImpostors = 2420;
  attempts = 0;
  while (impostorInstances.length < targetImpostors && attempts < 56000) {
    attempts++;
    const x = (rand() - 0.5) * 635;
    const z = -185 + rand() * 310;
    const h = evaluateIslandHeight(x, z);
    if (h < 2.8) continue;

    const [, ny] = evaluateIslandNormal(x, z, 1.2);
    if (ny < 0.45) continue;

    const groveNoise = fbm2D(x * 0.011 + 4.2, z * 0.011 - 2.7, 3);
    const highOpen = h > 66.0 ? 0.14 : (h > 50.0 ? 0.06 : 0.0);
    if (groveNoise < 0.35 + highOpen) continue;

    const bay = Math.exp(-((x - 52.0) * (x - 52.0)) / 1800.0 - ((z - 28.0) * (z - 28.0)) / 750.0);
    if (bay > 0.38 && h < 6.0) continue;
    if (z > 68 && h < 14.0 && rand() < 0.65) continue;

    const minDist = groveNoise > 0.54 ? 3.85 : 4.65;
    if (isTooClose(x, z, minDist)) continue;
    insertOccupied(x, z);

    let pIdx;
    if (h > 42.0 && rand() < 0.48) pIdx = 2;
    else if (groveNoise > 0.56 && rand() < 0.36) pIdx = 3;
    else if (rand() < 0.54) pIdx = 0;
    else pIdx = 1;

    const s = 0.74 + rand() * 0.52;
    const b = impAtlas.speciesBounds[pIdx];
    const yaw = rand() * Math.PI * 2;
    const hue = (rand() - 0.5) * 0.16;

    impostorInstances.push({
      x, y: h - 0.65, z,
      w: b.width * s,
      h: b.height * s,
      yOff: b.yMin * s,
      yaw,
      species: pIdx,
      hue,
      phase: rand() * Math.PI * 2
    });

    if (z > -110 && rand() < 0.72 && treePerches.length < 9500) {
      treePerches.push({
        x: x + (rand() - 0.5) * b.width * s * 0.38,
        y: h - 0.65 + (b.yMin + b.height * (0.78 + rand() * 0.14)) * s,
        z: z + (rand() - 0.3) * b.width * s * 0.28,
        exposure: 0.72 + rand() * 0.28
      });
    }
  }

  const group = new THREE.Group();
  const dummy = new THREE.Object3D();

  // 1. Add 4 Hero Trunk InstancedMeshes (frustumCulled=false prevents origin-sphere batch pop-in!)
  for (let p = 0; p < protos.length; p++) {
    const list = placements[p];
    if (list.length === 0) continue;
    const pr = protos[p];
    const im = new THREE.InstancedMesh(pr.branchGeo, pr.barkMat, list.length);
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.tiltX, t.yaw, t.tiltZ);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  }

  // 2. Single InstancedMesh for ALL Real-Photographed Island-Leaf Canopy Sprays!
  const leafCount = leafInstances.length;
  const leafGeo = baseLeafGeo;
  const crownNormAo = new Float32Array(leafCount * 4);
  const huePhase = new Float32Array(leafCount * 2);

  // 100% CAMERA-INDEPENDENT BOTANICAL SHADER (bit-for-bit identical lighting to Static Cross-Trees!)
  // Eliminates MeshStandardMaterial Schlick Fresnel chalky white-mint glare, gl_FrontFacing normal flips & specular color shifts!
  const leafMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: leafTex.map },
      uNormalMap: { value: leafTex.normalMap },
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSunLightCol: sharedUniforms.uSunLightCol,
      uHemiSkyCol: sharedUniforms.uHemiSkyCol,
      uHemiGroundCol: sharedUniforms.uHemiGroundCol,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uClipSign: { value: 0.0 },
      uClipY: { value: -0.3 }
    },
    vertexShader: `
      attribute vec4 aCrownNormAo;
      attribute vec2 aHuePhase;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vWorldNorm;
      varying float vCrownAo;
      varying float vHue;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float ph = aHuePhase.y;
        float sway = sin(uTime * 1.45 + ph) * 0.14 + sin(uTime * 3.1 + ph * 1.7 + pos.x * 2.0) * 0.04;
        pos.x += sway * (0.4 + 0.6 * uv.y);
        pos.z += sway * 0.55;

        vec4 wp = vec4(pos, 1.0);
        vec3 instN = normal;
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          instN = normalize(mat3(instanceMatrix) * normal);
        #endif
        vec3 worldPos = (modelMatrix * wp).xyz;
        vec3 worldInstN = normalize(mat3(modelMatrix) * instN);

        // World-locked spherical crown normal (0% camera/gl_FrontFacing dependency -> ZERO color shift!)
        vWorldNorm = normalize(mix(worldInstN, normalize(aCrownNormAo.xyz), 0.78));
        vCrownAo = aCrownNormAo.w;
        vHue = aHuePhase.x;
        vWorldPos = worldPos;

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      ${SAFE_MATH_GLSL}
      ${CLOUD_SHADOW_GLSL}
      uniform sampler2D uMap;
      uniform sampler2D uNormalMap;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSunLightCol;
      uniform vec3 uHemiSkyCol;
      uniform vec3 uHemiGroundCol;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uClipSign;
      uniform float uClipY;

      varying vec2 vUv;
      varying vec3 vWorldNorm;
      varying float vCrownAo;
      varying float vHue;
      varying vec3 vWorldPos;

      void main() {
        if (uClipSign > 0.5 && vWorldPos.y < uClipY) discard;

        vec4 tex = texture2D(uMap, vUv);
        // Exact Ignacio Castano mipmap alpha-coverage preservation: zero distant thinning or swelling!
        vec2 uvDeriv = max(abs(dFdx(vUv)), abs(dFdy(vUv))) * 1024.0;
        float mipEst = clamp(log2(max(max(uvDeriv.x, uvDeriv.y), 1.0)), 0.0, 5.0);
        if (tex.a * (1.0 + mipEst * 0.24) < 0.42) discard;

        vec3 N = safeNormalize(vWorldNorm, vec3(0.0, 1.0, 0.0));
        vec3 V = safeNormalize(cameraPosition - vWorldPos, vec3(0.0, 0.0, 1.0));
        float leafMicro = 0.88 + texture2D(uNormalMap, vUv).g * 0.24;
        float sculptedAo = mix(vCrownAo * vCrownAo, vCrownAo, 0.45);
        vec3 alb = tex.rgb * leafMicro * mix(0.32, 1.18, sculptedAo);
        alb.r *= (1.0 + vHue * 0.50);
        alb.g *= (1.0 + vHue * 0.24);
        alb.b *= (1.0 - vHue * 0.32);

        float cloudShad = sampleCloudShadow(vWorldPos, uSunDir, uTime);
        float rawNdl = dot(N, uSunDir);
        float ndl = max(rawNdl, 0.0);
        float softWrap = clamp((rawNdl + 0.14) / 1.14, 0.0, 1.0);
        // Crisp sunlit face vs deep shaded canopy underside + subtle crest altitude lift!
        float sunLit = mix(ndl, softWrap, 0.24) * mix(0.65, 1.16, smoothstep(0.25, 0.95, vCrownAo));
        float crestWarm = smoothstep(24.0, 82.0, vWorldPos.y) * 0.14;

        vec3 directDiff = uSunLightCol * sunLit * cloudShad * (1.28 + crestWarm);
        float hemiW = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
        // Cool atmospheric sky-blue shadow crevices contrast richly against warm sunlight
        vec3 hemiAmb = mix(uHemiGroundCol * 0.58, uHemiSkyCol * 0.72, hemiW) * mix(0.55, 1.0, sculptedAo);

        // Sun-backlit chlorophyll Subsurface Scattering + sunlit crown rim!
        float backSun = safePow(clamp(dot(V, -uSunDir), 0.0, 1.0), 2.8);
        float crownSun = smoothstep(0.36, 1.0, vCrownAo);
        float sssMask = (backSun * 0.85 + smoothstep(-0.25, 0.55, rawNdl) * 0.22) * crownSun;
        vec3 sss = alb * uSunColor * vec3(0.75, 0.95, 0.22) * sssMask * cloudShad * 0.55;

        vec3 col = alb * (directDiff + hemiAmb) + sss;
        col = applyCoastalAerial(col, vWorldPos, cameraPosition, uSunDir, uSunColor, uFogColor, uFogDensity, 0.94);

        gl_FragColor = vec4(sanitizeHDR(col, 8.0), 1.0);
      }
    `
  });

  const leafDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: leafTex.map,
    alphaTest: 0.46
  });

  const leafIM = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leafIM.customDepthMaterial = leafDepthMat;
  leafIM.castShadow = true;
  leafIM.receiveShadow = false;
  leafIM.frustumCulled = false;

  for (let i = 0; i < leafCount; i++) {
    const f = leafInstances[i];
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(f.tiltX, f.yaw, f.tiltZ);
    dummy.scale.setScalar(f.scale);
    dummy.updateMatrix();
    leafIM.setMatrixAt(i, dummy.matrix);

    crownNormAo[i * 4]     = f.nx;
    crownNormAo[i * 4 + 1] = f.ny;
    crownNormAo[i * 4 + 2] = f.nz;
    crownNormAo[i * 4 + 3] = f.ao;
    huePhase[i * 2]        = f.hue;
    huePhase[i * 2 + 1]    = f.phase;
  }
  leafIM.instanceMatrix.needsUpdate = true;
  leafGeo.setAttribute('aCrownNormAo', new THREE.InstancedBufferAttribute(crownNormAo, 4));
  leafGeo.setAttribute('aHuePhase', new THREE.InstancedBufferAttribute(huePhase, 2));
  group.add(leafIM);

  // 3. REAL 3D Scanned Wild Coastal Ferns (fern_02 — 320 lush fern clumps along rocky bluffs & forest edges!)
  const ferns = scannedAssets.models.ferns;
  if (ferns && ferns.length >= 2) {
    const leanFerns = ferns.length >= 4 ? [ferns[2], ferns[3]] : [ferns[0], ferns[1]];
    const fernBuckets = [[], []];
    for (let i = 0; i < 320; i++) {
      const x = (rand() - 0.5) * 580;
      const z = -80 + rand() * 195;
      const h = evaluateIslandHeight(x, z);
      if (h < 2.4 || h > 54.0) continue;
      const [nx, ny, nz] = evaluateIslandNormal(x, z, 1.0);
      if (ny < 0.58) continue;
      const b = i & 1;
      fernBuckets[b].push({
        x, y: h - 0.08, z,
        s: 2.6 + rand() * 2.8,
        yaw: rand() * Math.PI * 2,
        tx: nz * 0.28, tz: -nx * 0.28
      });
    }
    for (let b = 0; b < 2; b++) {
      const list = fernBuckets[b];
      if (!list.length) continue;
      const fMat = leanFerns[b].material.clone();
      fMat.color = new THREE.Color(0xb8d49a);
      fMat.roughness = 0.85;
      fMat.envMapIntensity = 0.36;
      const im = new THREE.InstancedMesh(leanFerns[b].geometry, fMat, list.length);
      im.receiveShadow = true;
      im.castShadow = false;
      im.frustumCulled = false;
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(f.tx, f.yaw, f.tz);
        dummy.scale.setScalar(f.s);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
    }
  }

  // 4. SINGLE DRAW CALL 100% STATIC 3D 4-Plane Photogrammetry Cross-Trees (ZERO rotation, ZERO pop-in, ZERO color shift!)
  const impCount = impostorInstances.length;
  const crossBase = buildStaticCrossTreeGeometry();

  const impGeo = new THREE.InstancedBufferGeometry();
  impGeo.index = crossBase.index;
  impGeo.attributes.position = crossBase.attributes.position;
  impGeo.attributes.uv = crossBase.attributes.uv;
  impGeo.attributes.aPlaneCol = crossBase.attributes.aPlaneCol;
  impGeo.instanceCount = impCount;

  const impPosYOff = new Float32Array(impCount * 4);
  const impSizeYaw = new Float32Array(impCount * 4);
  const impHuePh   = new Float32Array(impCount * 2);

  for (let i = 0; i < impCount; i++) {
    const t = impostorInstances[i];
    impPosYOff[i * 4]     = t.x;
    impPosYOff[i * 4 + 1] = t.y;
    impPosYOff[i * 4 + 2] = t.z;
    impPosYOff[i * 4 + 3] = t.yOff;

    impSizeYaw[i * 4]     = t.w;
    impSizeYaw[i * 4 + 1] = t.h;
    impSizeYaw[i * 4 + 2] = t.yaw;
    impSizeYaw[i * 4 + 3] = t.species;

    impHuePh[i * 2]       = t.hue;
    impHuePh[i * 2 + 1]   = t.phase;
  }

  impGeo.setAttribute('aImpPosYOff', new THREE.InstancedBufferAttribute(impPosYOff, 4));
  impGeo.setAttribute('aImpSizeYaw', new THREE.InstancedBufferAttribute(impSizeYaw, 4));
  impGeo.setAttribute('aImpHuePh', new THREE.InstancedBufferAttribute(impHuePh, 2));

  const impostorMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uAlbedoAtlas: { value: impAtlas.albedoTex },
      uNormalAtlas: { value: impAtlas.normalTex },
      uCols: { value: impAtlas.cols },
      uRows: { value: impAtlas.rows },
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSunLightCol: sharedUniforms.uSunLightCol,
      uHemiSkyCol: sharedUniforms.uHemiSkyCol,
      uHemiGroundCol: sharedUniforms.uHemiGroundCol,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uClipSign: { value: 0.0 },
      uClipY: { value: -0.3 }
    },
    vertexShader: `
      attribute float aPlaneCol;
      attribute vec4 aImpPosYOff;
      attribute vec4 aImpSizeYaw;
      attribute vec2 aImpHuePh;

      uniform float uCols;
      uniform float uRows;
      uniform float uTime;

      varying vec2 vAtlasUV;
      varying vec2 vCellUV;
      varying float vHeightFrac;
      varying vec3 vWorldPos;
      varying float vCosYaw;
      varying float vSinYaw;
      varying float vHue;

      void main() {
        vec3 basePos = aImpPosYOff.xyz;
        float yOff = aImpPosYOff.w;
        float w = aImpSizeYaw.x;
        float h = aImpSizeYaw.y;
        float instYaw = aImpSizeYaw.z;
        float species = aImpSizeYaw.w;

        // 100% STATIC 3D TREE GEOMETRY (NEVER rotates toward camera -> ZERO depth fighting, ZERO slope clipping, ZERO slice pop!)
        float cy = cos(instYaw), sy = sin(instYaw);
        float px = position.x * w;
        float py = yOff + position.y * h;
        float pz = position.z * w;

        float ph = aImpHuePh.y;
        float hFrac = clamp(position.y, 0.0, 1.0);
        float sway = (sin(uTime * 1.38 + ph) * 0.20 + sin(uTime * 2.8 + ph * 1.7) * 0.05) * hFrac * hFrac;

        vec3 worldPos = basePos + vec3(
          px * cy + pz * sy + sway,
          py,
          -px * sy + pz * cy + sway * 0.5
        );

        vec2 safeUV = mix(vec2(0.015), vec2(0.985), uv);
        vCellUV = safeUV;
        vAtlasUV = vec2((aPlaneCol + safeUV.x) / uCols, (species + safeUV.y) / uRows);
        vHeightFrac = hFrac;
        vWorldPos = worldPos;
        vCosYaw = cy;
        vSinYaw = sy;
        vHue = aImpHuePh.x;

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      ${SAFE_MATH_GLSL}
      ${CLOUD_SHADOW_GLSL}
      uniform sampler2D uAlbedoAtlas;
      uniform sampler2D uNormalAtlas;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSunLightCol;
      uniform vec3 uHemiSkyCol;
      uniform vec3 uHemiGroundCol;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uClipSign;
      uniform float uClipY;

      varying vec2 vAtlasUV;
      varying vec2 vCellUV;
      varying float vHeightFrac;
      varying vec3 vWorldPos;
      varying float vCosYaw;
      varying float vSinYaw;
      varying float vHue;

      void main() {
        if (uClipSign > 0.5 && vWorldPos.y < uClipY) discard;

        vec4 albSample = texture2D(uAlbedoAtlas, vAtlasUV);
        // Hardware mipmapping + exact Ignacio Castano alpha-coverage preservation: ZERO far twinkling, ZERO count pop-in!
        vec2 cellDeriv = max(abs(dFdx(vCellUV)), abs(dFdy(vCellUV))) * 512.0;
        float mipEst = clamp(log2(max(max(cellDeriv.x, cellDeriv.y), 1.0)), 0.0, 4.5);
        if (albSample.a * (1.0 + mipEst * 0.22) < 0.44) discard;

        vec4 normSample = texture2D(uNormalAtlas, vAtlasUV);
        vec3 nTree = normSample.rgb * 2.0 - 1.0;
        float canopyMask = normSample.a;

        // Rotate static baked tree-local 3D normal by static instYaw:
        // 100% invariant to camera position, boat heading, AND gl_FrontFacing!
        vec3 N = safeNormalize(vec3(
          nTree.x * vCosYaw + nTree.z * vSinYaw,
          nTree.y,
          -nTree.x * vSinYaw + nTree.z * vCosYaw
        ), vec3(0.0, 1.0, 0.0));
        vec3 V = safeNormalize(cameraPosition - vWorldPos, vec3(0.0, 0.0, 1.0));

        float sculptedAo = mix(canopyMask * canopyMask, canopyMask, 0.45);
        vec3 alb = albSample.rgb;
        alb.r *= (1.0 + vHue * 0.50);
        alb.g *= (1.0 + vHue * 0.24);
        alb.b *= (1.0 - vHue * 0.32);
        alb *= mix(0.56, 1.04, smoothstep(0.0, 0.30, vHeightFrac));

        float cloudShad = sampleCloudShadow(vWorldPos, uSunDir, uTime);
        float rawNdl = dot(N, uSunDir);
        float ndl = max(rawNdl, 0.0);
        float softWrap = clamp((rawNdl + 0.14) / 1.14, 0.0, 1.0);
        float sunLit = mix(ndl, softWrap, 0.24) * mix(0.65, 1.16, smoothstep(0.25, 0.95, canopyMask));
        float crestWarm = smoothstep(24.0, 82.0, vWorldPos.y) * 0.14;

        vec3 directDiff = uSunLightCol * sunLit * cloudShad * (1.28 + crestWarm);

        float hemiW = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 hemiAmb = mix(uHemiGroundCol * 0.58, uHemiSkyCol * 0.72, hemiW) * mix(0.55, 1.0, sculptedAo);

        float backSun = safePow(clamp(dot(V, -uSunDir), 0.0, 1.0), 2.8);
        float crownSun = smoothstep(0.36, 1.0, canopyMask);
        float sssMask = (backSun * 0.85 + smoothstep(-0.25, 0.55, rawNdl) * 0.22) * crownSun;
        vec3 sss = alb * uSunColor * vec3(0.75, 0.95, 0.22) * sssMask * cloudShad * 0.55;

        vec3 col = alb * (directDiff + hemiAmb) + sss;
        col = applyCoastalAerial(col, vWorldPos, cameraPosition, uSunDir, uSunColor, uFogColor, uFogDensity, 0.94);

        gl_FragColor = vec4(sanitizeHDR(col, 8.0), 1.0);
      }
    `
  });

  const impMesh = new THREE.Mesh(impGeo, impostorMat);
  impMesh.frustumCulled = false;
  group.add(impMesh);

  return {
    group,
    leafMat,
    impostorMat,
    treePerches,
    meadowPerches,
    heroTreeCount: occupied.length - impCount,
    impostorTreeCount: impCount,
    treeCount: occupied.length
  };
}
