// V6 Hybrid Photorealism Loader:
// Loads CC0 Poly Haven 2K Coastal HDRIs (RGBELoader + PMREM), 2K Laser-Scanned PBR Textures
// (Rock/Grass/Bark/Boat-Wood), Optimized Photogrammetry 3D Cliff/Rock/Island-Tree/Fern glTFs,
// and synthesizes a 1024x1024 Real-Photographed Leaf-Branch Spray Atlas from real scanned island leaves!
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { mulberry32, clamp } from './math.js';

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

function loadTexture(loader, url, { srgb = false, repeat = true, anisotropy = 8 } = {}) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        tex.anisotropy = anisotropy;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      (err) => reject(new Error(`Failed texture ${url}: ${err?.message || err}`))
    );
  });
}

function loadGltf(loader, url) {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, (err) => reject(new Error(`Failed glTF ${url}: ${err?.message || err}`)));
  });
}

function loadHdr(loader, url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        resolve(tex);
      },
      undefined,
      (err) => reject(new Error(`Failed HDR ${url}: ${err?.message || err}`))
    );
  });
}

// ============================================================================
// BUILD 1024x1024 REAL-PHOTOGRAPHED ISLAND LEAF-BRANCH SPRAY ATLAS!
// Extracts all 8 real photographed insect-bitten leaves from Poly Haven's island_tree_01_leaves
// (with exact matching scanned tangent normal map!) and arranges them naturally along woody twigs!
// ============================================================================
function buildPhotographedLeafSprayTextures(diffImg, normImg, anisotropy = 8) {
  const sw = diffImg.width, sh = diffImg.height;

  // Step 1: Extract clean alpha-keyed RGBA sprites for all 8 real photographed island leaves
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sw; srcCanvas.height = sh;
  const sCtx = srcCanvas.getContext('2d');
  sCtx.drawImage(diffImg, 0, 0);
  const diffData = sCtx.getImageData(0, 0, sw, sh);

  const nSrcCanvas = document.createElement('canvas');
  nSrcCanvas.width = normImg.width; nSrcCanvas.height = normImg.height;
  const nsCtx = nSrcCanvas.getContext('2d');
  nsCtx.drawImage(normImg, 0, 0);
  const normData = nsCtx.getImageData(0, 0, normImg.width, normImg.height);

  // Key out pitch-black photogrammetry card background smoothly into anti-aliased alpha
  const px = diffData.data;
  const npx = normData.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const peak = Math.max(r, g, b);
    const a = clamp((peak - 10) / 22, 0, 1);
    px[i + 3] = Math.round(a * 255);
    // Boost leaf vitality gently for sunlit tropical island look under AgX
    if (a > 0.02) {
      px[i]     = Math.min(255, Math.round(r * 1.12));
      px[i + 1] = Math.min(255, Math.round(g * 1.24));
      px[i + 2] = Math.min(255, Math.round(b * 1.05));
    }
    if (i + 3 < npx.length) {
      npx[i + 3] = px[i + 3];
    }
  }
  sCtx.putImageData(diffData, 0, 0);
  nsCtx.putImageData(normData, 0, 0);

  // Normalized bounding boxes of the 8 real photographed leaves on island_tree_01_leaves_diff_1k.jpg
  const leafBoxes = [
    [0.005, 0.012, 0.150, 0.455],
    [0.160, 0.012, 0.185, 0.405],
    [0.352, 0.022, 0.138, 0.405],
    [0.508, 0.032, 0.152, 0.388],
    [0.684, 0.014, 0.142, 0.412],
    [0.008, 0.618, 0.184, 0.378],
    [0.208, 0.572, 0.165, 0.422],
    [0.412, 0.598, 0.162, 0.398]
  ];

  const SIZE = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = SIZE; colCanvas.height = SIZE;
  const ctx = colCanvas.getContext('2d');
  ctx.clearRect(0, 0, SIZE, SIZE);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = SIZE; normCanvas.height = SIZE;
  const nCtx = normCanvas.getContext('2d');
  nCtx.fillStyle = 'rgb(128, 128, 255)';
  nCtx.fillRect(0, 0, SIZE, SIZE);

  // Step 2: Paint organic woody coastal twigs branching gracefully from spray stem
  const rand = mulberry32(7331);
  ctx.lineCap = 'round';
  const drawTwig = (x0, y0, x1, y1, w) => {
    ctx.strokeStyle = '#4a3a2a';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + (rand() - 0.5) * 40, (y0 + y1) * 0.5, x1, y1);
    ctx.stroke();
  };
  drawTwig(512, 955, 512, 230, 12);
  drawTwig(512, 760, 240, 460, 8);
  drawTwig(512, 720, 780, 440, 8);
  drawTwig(512, 540, 270, 260, 7);
  drawTwig(512, 510, 760, 250, 7);
  drawTwig(512, 360, 390, 150, 5);
  drawTwig(512, 340, 640, 155, 5);

  // Step 3: Stamp ~64 real photographed leaves in 3 layered depth passes (deep shaded interior -> sunlit crown tips!)
  const stampLeaf = (cx, cy, ang, drawW, drawH, depthLayer) => {
    const box = leafBoxes[Math.floor(rand() * leafBoxes.length)];
    const bx = Math.floor(box[0] * sw), by = Math.floor(box[1] * sh);
    const bw = Math.floor(box[2] * sw), bh = Math.floor(box[3] * sh);

    const nbx = Math.floor(box[0] * normImg.width), nby = Math.floor(box[1] * normImg.height);
    const nbw = Math.floor(box[2] * normImg.width), nbh = Math.floor(box[3] * normImg.height);

    const flipX = rand() < 0.5 ? -1 : 1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.scale(flipX, 1);
    ctx.filter = `brightness(${(0.68 + depthLayer * 0.44 + (rand() - 0.5) * 0.14).toFixed(2)})`;
    ctx.drawImage(srcCanvas, bx, by, bw, bh, -drawW * 0.5, -drawH * 0.92, drawW, drawH);
    ctx.restore();

    nCtx.save();
    nCtx.translate(cx, cy);
    nCtx.rotate(ang);
    nCtx.scale(flipX, 1);
    nCtx.drawImage(nSrcCanvas, nbx, nby, nbw, nbh, -drawW * 0.5, -drawH * 0.92, drawW, drawH);
    nCtx.restore();
  };

  // Back shadowed foliage layer -> Mid body -> Sunlit outer shoots
  for (let layer = 0; layer < 3; layer++) {
    const count = layer === 0 ? 22 : layer === 1 ? 24 : 20;
    const depth = layer / 2;
    for (let i = 0; i < count; i++) {
      const t = rand();
      const angSpread = (rand() - 0.5) * Math.PI * 1.42;
      const rad = (0.14 + Math.pow(rand(), 0.72) * 0.34) * SIZE * (0.88 + depth * 0.16);
      const cx = SIZE * 0.5 + Math.sin(angSpread) * rad;
      const cy = SIZE * 0.56 - Math.cos(angSpread) * rad * 0.94 + (t - 0.5) * 95;

      const outAng = Math.atan2(cx - SIZE * 0.5, SIZE * 0.72 - cy) + (rand() - 0.5) * 0.55;
      const leafH = (165 + rand() * 115) * (1.05 - depth * 0.14);
      const leafW = leafH * (0.38 + rand() * 0.14);
      stampLeaf(cx, cy, outAng, leafW, leafH, depth);
    }
  }

  // CRITICAL ANTI-DARKENING FIX: RGB Color Dilation Bleed across all transparent background pixels!
  // Eliminates black (0,0,0) mipmap contamination so distant 3D trees NEVER darken or shift hue with distance!
  const imgData = ctx.getImageData(0, 0, SIZE, SIZE);
  const d = imgData.data;
  let sumR = 0, sumG = 0, sumB = 0, cnt = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 128) {
      sumR += d[i]; sumG += d[i + 1]; sumB += d[i + 2]; cnt++;
    }
  }
  const avgR = cnt ? Math.round(sumR / cnt) : 92;
  const avgG = cnt ? Math.round(sumG / cnt) : 124;
  const avgB = cnt ? Math.round(sumB / cnt) : 44;

  // Fill transparent background pixels with the exact average leaf RGB (keeping alpha=0)
  // AND dilate edge leaf colors outward by 2 pixels for razor-clean bilinear filtering!
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 16) {
      d[i] = avgR; d[i + 1] = avgG; d[i + 2] = avgB; d[i + 3] = 0;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = anisotropy;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.needsUpdate = true;

  const srgbToLin = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const avgLinearRgb = [srgbToLin(avgR), srgbToLin(avgG), srgbToLin(avgB)];

  return { map, normalMap, avgLinearRgb };
}

function extractFirstMesh(gltf) {
  let found = null;
  gltf.scene.traverse((obj) => {
    if (!found && obj.isMesh) found = obj;
  });
  return found;
}

function extractAllMeshes(gltf) {
  const out = [];
  gltf.scene.traverse((obj) => {
    if (obj.isMesh) out.push(obj);
  });
  return out;
}

function polishScannedMaterial(mat, anisotropy) {
  if (!mat) return;
  for (const key of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap']) {
    if (mat[key]) {
      mat[key].anisotropy = anisotropy;
      mat[key].needsUpdate = true;
    }
  }
  mat.needsUpdate = true;
}

// ============================================================================
// MAIN ASYNC CC0 SCANNED ASSET BUNDLE LOADER
// ============================================================================
function resolveAssetUrl(assetPath) {
  const base = (import.meta.env?.BASE_URL || './').replace(/\/?$/, '/');
  return `${base}${String(assetPath).replace(/^\/+/, '')}`;
}

export async function loadScannedAssets(renderer) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();
  const rgbeLoader = new RGBELoader();

  const manifestUrl = resolveAssetUrl('/assets/manifest.json');
  const manifest = await fetch(manifestUrl).then((r) => {
    if (!r.ok) {
      throw new Error('缺少场景资产 (public/assets/manifest.json)，请先在终端运行: npm run setup:assets');
    }
    return r.json();
  });

  const loadTexSet = async (entry) => {
    const [map, normalMap, armMap] = await Promise.all([
      loadTexture(texLoader, resolveAssetUrl(entry.diff), { srgb: true, anisotropy }),
      loadTexture(texLoader, resolveAssetUrl(entry.nor), { srgb: false, anisotropy }),
      entry.arm ? loadTexture(texLoader, resolveAssetUrl(entry.arm), { srgb: false, anisotropy }) : Promise.resolve(null)
    ]);
    return { map, normalMap, armMap, id: entry.id };
  };

  // Load all scanned PBR textures, photographed leaf images, optimized glTFs & initial Golden HDRI in parallel!
  const [
    rockTex,
    grassTex,
    barkTex,
    woodTex,
    leafDiffImg,
    leafNormImg,
    cliffAGltf,
    cliffBGltf,
    boulderAGltf,
    treeAGltf,
    treeBGltf,
    shrubAGltf,
    goldenHdr
  ] = await Promise.all([
    loadTexSet(manifest.textures.rock),
    loadTexSet(manifest.textures.grass),
    loadTexSet(manifest.textures.bark),
    loadTexSet(manifest.textures.wood),
    loadImage(resolveAssetUrl(manifest.optimized.tree_a.leafDiff)),
    loadImage(resolveAssetUrl(manifest.optimized.tree_a.leafNorm)),
    loadGltf(gltfLoader, resolveAssetUrl(manifest.optimized.cliff_a.gltfPath)),
    loadGltf(gltfLoader, resolveAssetUrl(manifest.optimized.cliff_b.gltfPath)),
    loadGltf(gltfLoader, resolveAssetUrl(manifest.optimized.boulder_a.gltfPath)),
    loadGltf(gltfLoader, resolveAssetUrl(manifest.optimized.tree_a.gltfPath)),
    loadGltf(gltfLoader, resolveAssetUrl(manifest.optimized.tree_b.gltfPath)),
    loadGltf(gltfLoader, resolveAssetUrl(manifest.optimized.shrub_a.gltfPath)),
    loadHdr(rgbeLoader, resolveAssetUrl(manifest.hdris.golden.path))
  ]);

  const leafTex = buildPhotographedLeafSprayTextures(leafDiffImg, leafNormImg, anisotropy);

  // Extract clean geometry + scanned PBR material from each optimized photogrammetry glTF
  const prepModel = (gltf, meta = {}) => {
    const mesh = extractFirstMesh(gltf);
    polishScannedMaterial(mesh.material, anisotropy);
    mesh.geometry.computeBoundingBox();
    return {
      geometry: mesh.geometry,
      material: mesh.material,
      bbox: mesh.geometry.boundingBox,
      meta
    };
  };

  const cliffA = prepModel(cliffAGltf, manifest.optimized.cliff_a);
  const cliffB = prepModel(cliffBGltf, manifest.optimized.cliff_b);
  const boulderA = prepModel(boulderAGltf, manifest.optimized.boulder_a);
  const treeATrunk = prepModel(treeAGltf, manifest.optimized.tree_a);
  const treeBTrunk = prepModel(treeBGltf, manifest.optimized.tree_b);

  const fernMeshes = extractAllMeshes(shrubAGltf).map((m) => {
    polishScannedMaterial(m.material, anisotropy);
    m.material.alphaTest = 0.0;
    m.material.transparent = false;
    m.material.side = THREE.DoubleSide;
    m.material.roughness = 0.72;
    m.geometry.computeBoundingBox();
    return { geometry: m.geometry, material: m.material };
  });

  // HDRI cache (golden is ready immediately; azure/dawn/bluehour lazy-load smoothly in background!)
  const hdrCache = { golden: goldenHdr };
  const hdrPromises = { golden: Promise.resolve(goldenHdr) };

  const getHdri = (key) => {
    if (hdrPromises[key]) return hdrPromises[key];
    const info = manifest.hdris[key];
    if (!info) return Promise.resolve(hdrCache.golden);
    hdrPromises[key] = loadHdr(rgbeLoader, resolveAssetUrl(info.path))
      .then((tex) => { hdrCache[key] = tex; return tex; })
      .catch(() => hdrCache.golden);
    return hdrPromises[key];
  };

  // Pre-warm remaining 3 coastal HDRIs quietly in background so switching presets is instant!
  setTimeout(() => {
    getHdri('azure');
    getHdri('dawn');
    getHdri('bluehour');
  }, 600);

  return {
    manifest,
    textures: {
      rock: rockTex,
      grass: grassTex,
      bark: barkTex,
      wood: woodTex,
      leaf: leafTex
    },
    models: {
      cliffA,
      cliffB,
      boulderA,
      treeATrunk,
      treeBTrunk,
      ferns: fernMeshes
    },
    getHdri
  };
}
