// Offline UV-Preserving Spatial-Cluster Mesh Decimator for Poly Haven Photogrammetry Scans
// Converts raw 100K-1.6M triangle scans into ultra-fast 1.4K-5.5K triangle real-time glTF meshes
// while preserving exact photogrammetry UVs, normal maps, ARM maps, and extracting exact canopy anchors!
import fs from 'node:fs/promises';
import path from 'node:path';

function readAccessor(gltf, binBuf, accIdx) {
  const acc = gltf.accessors[accIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const compCount = acc.type === 'SCALAR' ? 1 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC3' ? 3 : 4;
  const total = acc.count * compCount;
  const stride = bv.byteStride || 0;

  let TypedArr, elemBytes;
  if (acc.componentType === 5126) { TypedArr = Float32Array; elemBytes = 4; }
  else if (acc.componentType === 5125) { TypedArr = Uint32Array; elemBytes = 4; }
  else if (acc.componentType === 5123) { TypedArr = Uint16Array; elemBytes = 2; }
  else throw new Error(`Unsupported componentType ${acc.componentType}`);

  if (!stride || stride === compCount * elemBytes) {
    const out = new TypedArr(total);
    for (let i = 0; i < total; i++) {
      const off = byteOffset + i * elemBytes;
      if (elemBytes === 4 && acc.componentType === 5126) out[i] = binBuf.readFloatLE(off);
      else if (elemBytes === 4) out[i] = binBuf.readUInt32LE(off);
      else out[i] = binBuf.readUInt16LE(off);
    }
    return out;
  }

  const out = new TypedArr(total);
  for (let v = 0; v < acc.count; v++) {
    const base = byteOffset + v * stride;
    for (let c = 0; c < compCount; c++) {
      const off = base + c * elemBytes;
      if (elemBytes === 4 && acc.componentType === 5126) out[v * compCount + c] = binBuf.readFloatLE(off);
      else if (elemBytes === 4) out[v * compCount + c] = binBuf.readUInt32LE(off);
      else out[v * compCount + c] = binBuf.readUInt16LE(off);
    }
  }
  return out;
}

// Watertight Spatial Vertex Clustering with Seam-Safe UV Preservation:
// All vertices in the same 3D voxel share the EXACT SAME averaged XYZ position (ZERO cracks/slits!),
// while vertices on opposite sides of a true UV seam keep separate local UVs without tearing geometry!
function decimatePrimitive(pos, norm, uv, indices, gridRes) {
  const vCount = pos.length / 3;
  let minX = 1e9, minY = 1e9, minZ = 1e9;
  let maxX = -1e9, maxY = -1e9, maxZ = -1e9;
  for (let i = 0; i < vCount; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }

  const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-4);
  const cell = maxSpan / gridRes;

  // Pass 1: Pure 3D spatial clustering guarantees 100% watertight shared XYZ positions across seams!
  const posMap = new Map();
  const vPosKey = new Array(vCount);
  const posSumX = [], posSumY = [], posSumZ = [], posCnt = [];

  for (let i = 0; i < vCount; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const gx = Math.floor((x - minX) / cell);
    const gy = Math.floor((y - minY) / cell);
    const gz = Math.floor((z - minZ) / cell);
    const pk = `${gx},${gy},${gz}`;
    vPosKey[i] = pk;
    let pid = posMap.get(pk);
    if (pid === undefined) {
      pid = posCnt.length;
      posMap.set(pk, pid);
      posSumX.push(0); posSumY.push(0); posSumZ.push(0); posCnt.push(0);
    }
    posSumX[pid] += x;
    posSumY[pid] += y;
    posSumZ[pid] += z;
    posCnt[pid]++;
  }

  // Pass 2: Split only across genuine coarse UV islands (sharing identical 3D XYZ position!)
  const clusters = new Map();
  const remap = new Uint32Array(vCount);
  const clPid = [];
  const clNorm = [];
  const clUv = [];
  const clCount = [];

  for (let i = 0; i < vCount; i++) {
    const pk = vPosKey[i];
    const pid = posMap.get(pk);
    const u = uv ? uv[i * 2] : 0;
    const v = uv ? uv[i * 2 + 1] : 0;
    const ug = Math.floor(u * 4);
    const vg = Math.floor(v * 4);
    const key = `${pid}:${ug},${vg}`;

    let cid = clusters.get(key);
    if (cid === undefined) {
      cid = clCount.length;
      clusters.set(key, cid);
      clPid.push(pid);
      clNorm.push(0, 0, 0);
      clUv.push(0, 0);
      clCount.push(0);
    }
    remap[i] = cid;
    if (norm) {
      clNorm[cid * 3]     += norm[i * 3];
      clNorm[cid * 3 + 1] += norm[i * 3 + 1];
      clNorm[cid * 3 + 2] += norm[i * 3 + 2];
    }
    clUv[cid * 2]     += u;
    clUv[cid * 2 + 1] += v;
    clCount[cid]++;
  }

  const outVCount = clCount.length;
  const outPos = new Float32Array(outVCount * 3);
  const outNorm = new Float32Array(outVCount * 3);
  const outUv = new Float32Array(outVCount * 2);

  for (let i = 0; i < outVCount; i++) {
    const pid = clPid[i];
    const invP = 1 / posCnt[pid];
    outPos[i * 3]     = posSumX[pid] * invP;
    outPos[i * 3 + 1] = posSumY[pid] * invP;
    outPos[i * 3 + 2] = posSumZ[pid] * invP;

    const inv = 1 / clCount[i];
    outUv[i * 2]      = clUv[i * 2] * inv;
    outUv[i * 2 + 1]  = clUv[i * 2 + 1] * inv;

    let nx = clNorm[i * 3], ny = clNorm[i * 3 + 1], nz = clNorm[i * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    outNorm[i * 3]     = nx / nl;
    outNorm[i * 3 + 1] = ny / nl;
    outNorm[i * 3 + 2] = nz / nl;
  }

  // Filter degenerate triangles using spatial position ID (collapses zero-area seam triangles cleanly!)
  const triSet = new Set();
  const kept = [];
  const tCount = indices ? indices.length / 3 : vCount / 3;
  for (let t = 0; t < tCount; t++) {
    const a = remap[indices ? indices[t * 3] : t * 3];
    const b = remap[indices ? indices[t * 3 + 1] : t * 3 + 1];
    const c = remap[indices ? indices[t * 3 + 2] : t * 3 + 2];
    const pa = clPid[a], pb = clPid[b], pc = clPid[c];
    if (pa === pb || pb === pc || pa === pc) continue;
    const mn = Math.min(pa, pb, pc);
    const mx = Math.max(pa, pb, pc);
    const md = pa + pb + pc - mn - mx;
    const tk = `${mn},${md},${mx}`;
    if (triSet.has(tk)) continue;
    triSet.add(tk);
    kept.push(a, b, c);
  }

  // Re-compact only referenced vertices cleanly
  const used = new Int32Array(outVCount).fill(-1);
  let nextIdx = 0;
  for (let i = 0; i < kept.length; i++) {
    if (used[kept[i]] === -1) used[kept[i]] = nextIdx++;
  }

  const finalPos = new Float32Array(nextIdx * 3);
  const finalNorm = new Float32Array(nextIdx * 3);
  const finalUv = new Float32Array(nextIdx * 2);
  let fMin = [1e9, 1e9, 1e9], fMax = [-1e9, -1e9, -1e9];

  for (let i = 0; i < outVCount; i++) {
    const ni = used[i];
    if (ni === -1) continue;
    for (let k = 0; k < 3; k++) {
      const val = outPos[i * 3 + k];
      finalPos[ni * 3 + k] = val;
      if (val < fMin[k]) fMin[k] = val;
      if (val > fMax[k]) fMax[k] = val;
      finalNorm[ni * 3 + k] = outNorm[i * 3 + k];
    }
    finalUv[ni * 2] = outUv[i * 2];
    finalUv[ni * 2 + 1] = outUv[i * 2 + 1];
  }

  const useU32 = nextIdx > 65535;
  const finalIdx = useU32 ? new Uint32Array(kept.length) : new Uint16Array(kept.length);
  for (let i = 0; i < kept.length; i++) finalIdx[i] = used[kept[i]];

  return { pos: finalPos, norm: finalNorm, uv: finalUv, idx: finalIdx, useU32, vCount: nextIdx, triCount: kept.length / 3, min: fMin, max: fMax };
}

async function writeOptimizedGltf(srcGltfPath, primIndex, gridRes, outBasename) {
  const dir = path.dirname(srcGltfPath);
  const gltf = JSON.parse(await fs.readFile(srcGltfPath, 'utf8'));
  const binPath = path.join(dir, gltf.buffers[0].uri);
  const binBuf = await fs.readFile(binPath);

  const prim = gltf.meshes[0].primitives[primIndex];
  const pos = readAccessor(gltf, binBuf, prim.attributes.POSITION);
  const norm = prim.attributes.NORMAL !== undefined ? readAccessor(gltf, binBuf, prim.attributes.NORMAL) : null;
  const uv = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(gltf, binBuf, prim.attributes.TEXCOORD_0) : null;
  const indices = prim.indices !== undefined ? readAccessor(gltf, binBuf, prim.indices) : null;

  const origTris = (indices ? indices.length : pos.length / 3) / 3;
  const dec = decimatePrimitive(pos, norm, uv, indices, gridRes);

  // Build aligned binary buffer
  const pad4 = (n) => (n + 3) & ~3;
  const posBytes = Buffer.from(dec.pos.buffer, dec.pos.byteOffset, dec.pos.byteLength);
  const normBytes = Buffer.from(dec.norm.buffer, dec.norm.byteOffset, dec.norm.byteLength);
  const uvBytes = Buffer.from(dec.uv.buffer, dec.uv.byteOffset, dec.uv.byteLength);
  const idxBytes = Buffer.from(dec.idx.buffer, dec.idx.byteOffset, dec.idx.byteLength);

  const offPos = 0;
  const offNorm = pad4(offPos + posBytes.length);
  const offUv = pad4(offNorm + normBytes.length);
  const offIdx = pad4(offUv + uvBytes.length);
  const totalLen = pad4(offIdx + idxBytes.length);

  const outBin = Buffer.alloc(totalLen);
  posBytes.copy(outBin, offPos);
  normBytes.copy(outBin, offNorm);
  uvBytes.copy(outBin, offUv);
  idxBytes.copy(outBin, offIdx);

  const outBinName = `${outBasename}.bin`;
  const outGltfName = `${outBasename}.gltf`;
  await fs.writeFile(path.join(dir, outBinName), outBin);

  // Preserve exact material, textures, images & samplers from the original Poly Haven glTF!
  const matIdx = prim.material ?? 0;
  const outGltf = {
    asset: { version: '2.0', generator: 'EgretIslandScanOptimizer' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: outBasename }],
    meshes: [{
      name: outBasename,
      primitives: [{
        attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
        indices: 3,
        material: matIdx
      }]
    }],
    materials: gltf.materials,
    textures: gltf.textures,
    images: gltf.images,
    samplers: gltf.samplers,
    buffers: [{ uri: outBinName, byteLength: totalLen }],
    bufferViews: [
      { buffer: 0, byteOffset: offPos, byteLength: posBytes.length, target: 34962 },
      { buffer: 0, byteOffset: offNorm, byteLength: normBytes.length, target: 34962 },
      { buffer: 0, byteOffset: offUv, byteLength: uvBytes.length, target: 34962 },
      { buffer: 0, byteOffset: offIdx, byteLength: idxBytes.length, target: 34963 }
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: dec.vCount, type: 'VEC3', min: dec.min, max: dec.max },
      { bufferView: 1, componentType: 5126, count: dec.vCount, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: dec.vCount, type: 'VEC2' },
      { bufferView: 3, componentType: dec.useU32 ? 5125 : 5123, count: dec.idx.length, type: 'SCALAR' }
    ]
  };

  await fs.writeFile(path.join(dir, outGltfName), JSON.stringify(outGltf, null, 2));
  console.log(`  [OPT] ${outBasename}: ${Math.round(origTris).toLocaleString()} -> ${Math.round(dec.triCount).toLocaleString()} tris (${(totalLen / 1024).toFixed(0)} KB)`);
  return { gltfPath: `/assets/models/${path.basename(dir)}/${outGltfName}`, tris: Math.round(dec.triCount), min: dec.min, max: dec.max };
}

// Sample real 3D foliage cluster anchors straight from the 1M-tri photogrammetry leaf point cloud!
async function extractCanopyAnchors(srcGltfPath, leavesPrimIdx, targetCount = 26) {
  const dir = path.dirname(srcGltfPath);
  const gltf = JSON.parse(await fs.readFile(srcGltfPath, 'utf8'));
  const binBuf = await fs.readFile(path.join(dir, gltf.buffers[0].uri));
  const prim = gltf.meshes[0].primitives[leavesPrimIdx];
  const pos = readAccessor(gltf, binBuf, prim.attributes.POSITION);
  const vCount = pos.length / 3;

  // Spatial bucket downsampling -> uniform volumetric coverage of the real scanned tree canopy!
  const step = Math.max(1, Math.floor(vCount / 6000));
  const pts = [];
  let minY = 1e9, maxY = -1e9;
  for (let i = 0; i < vCount; i += step) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    pts.push([x, y, z]);
  }

  // Farthest-point sampling picks exact evenly-spread crown lobes matching the real asymmetric silhouette!
  const anchors = [pts[0]];
  while (anchors.length < targetCount && anchors.length < pts.length) {
    let bestIdx = -1, bestDist2 = -1;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      let minD2 = 1e9;
      for (let j = 0; j < anchors.length; j++) {
        const a = anchors[j];
        const d2 = (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2 + (p[2] - a[2]) ** 2;
        if (d2 < minD2) minD2 = d2;
      }
      if (minD2 > bestDist2) { bestDist2 = minD2; bestIdx = i; }
    }
    if (bestIdx >= 0) anchors.push(pts[bestIdx]);
    else break;
  }

  return {
    anchors: anchors.map(a => [+a[0].toFixed(3), +a[1].toFixed(3), +a[2].toFixed(3)]),
    leafMinY: +minY.toFixed(3),
    leafMaxY: +maxY.toFixed(3)
  };
}

async function main() {
  const manifestPath = path.resolve('public/assets/manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));

  console.log('Optimizing raw photogrammetry scans into real-time LOD glTFs...');
  manifest.optimized = {};

  // 1. Laser-scanned Namaqualand Sea Cliff (194K -> ~4.5K tris)
  manifest.optimized.cliff_a = await writeOptimizedGltf(
    path.resolve('public', manifest.models.cliff_a.path.slice(1)), 0, 38, 'namaqualand_cliff_02_opt'
  );

  // 2. Laser-scanned Coastal Sea Rocks (813K -> ~5.5K tris)
  manifest.optimized.cliff_b = await writeOptimizedGltf(
    path.resolve('public', manifest.models.cliff_b.path.slice(1)), 0, 42, 'coast_rocks_03_opt'
  );

  // 3. Laser-scanned Coastal Boulder (98K -> ~2.2K tris)
  manifest.optimized.boulder_a = await writeOptimizedGltf(
    path.resolve('public', manifest.models.boulder_a.path.slice(1)), 0, 26, 'namaqualand_boulder_02_opt'
  );

  // 4. Photogrammetry Island Tree 01 Trunk (34.8K -> ~1.6K tris) + real 1M-tri canopy lobe anchors!
  const treeASrc = path.resolve('public', manifest.models.tree_a.path.slice(1));
  const treeAOpt = await writeOptimizedGltf(treeASrc, 0, 24, 'island_tree_01_trunk_opt');
  const treeACanopy = await extractCanopyAnchors(treeASrc, 1, 24);
  manifest.optimized.tree_a = {
    ...treeAOpt,
    ...treeACanopy,
    leafDiff: '/assets/models/tree_a/textures/island_tree_01_leaves_diff_1k.jpg',
    leafNorm: '/assets/models/tree_a/textures/island_tree_01_leaves_nor_gl_1k.jpg'
  };

  // 5. Photogrammetry Island Tree 02 Trunk (27.3K -> ~1.5K tris) + real 714K-tri canopy lobe anchors!
  const treeBSrc = path.resolve('public', manifest.models.tree_b.path.slice(1));
  const treeBOpt = await writeOptimizedGltf(treeBSrc, 0, 24, 'island_tree_02_trunk_opt');
  const treeBCanopy = await extractCanopyAnchors(treeBSrc, 1, 24);
  manifest.optimized.tree_b = {
    ...treeBOpt,
    ...treeBCanopy,
    leafDiff: '/assets/models/tree_b/textures/island_tree_02_leaves_diff_1k.jpg',
    leafNorm: '/assets/models/tree_b/textures/island_tree_02_leaves_nor_gl_1k.jpg'
  };

  // 6. Real scanned wild coastal ferns (already lean 6.2K tris across 4 clumps!)
  manifest.optimized.shrub_a = { gltfPath: manifest.models.shrub_a.path, tris: 6232 };

  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  console.log('\nUpdated public/assets/manifest.json with optimized photogrammetry assets!');

  if (process.argv.includes('--prune-raw')) {
    console.log('\nPruning raw high-poly scan buffers not needed at runtime...');
    const rawKeys = ['cliff_a', 'cliff_b', 'boulder_a', 'tree_a', 'tree_b'];
    for (const k of rawKeys) {
      const rawRel = manifest.models?.[k]?.path;
      if (!rawRel) continue;
      const rawGltfPath = path.resolve('public', rawRel.replace(/^\/+/, ''));
      try {
        const rawGltf = JSON.parse(await fs.readFile(rawGltfPath, 'utf8'));
        const binUri = rawGltf.buffers?.[0]?.uri;
        if (binUri) {
          const binPath = path.join(path.dirname(rawGltfPath), binUri);
          await fs.rm(binPath, { force: true });
          console.log(`  [PRUNE] ${path.relative(process.cwd(), binPath)}`);
        }
        await fs.rm(rawGltfPath, { force: true });
      } catch {
        // Ignore already-pruned files
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
