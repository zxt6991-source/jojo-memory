// Fetches 100% CC0 photogrammetry-scanned assets from Poly Haven's public API into public/assets/
// (Real 2K Coastal HDRIs, Scanned 2K Rock/Grass/Bark/Boat-Wood PBR textures, and Scanned 3D Cliff/Rock/Tree/Shrub glTF models!)
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT_ROOT = path.resolve('public/assets');
const HEADERS = { 'User-Agent': 'EgretIslandCinema/2.0 (https://github.com/zxt6991-source/jojo-memory)' };

async function fetchJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function downloadFile(url, destPath) {
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  try {
    const st = await fs.stat(destPath);
    if (st.size > 128) return { skipped: true, size: st.size };
  } catch { /* download fresh */ }

  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`Download HTTP ${res.status}: ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(destPath, buf);
  return { skipped: false, size: buf.length };
}

function pickBestId(catalog, preferredIds, scoreFn) {
  for (const id of preferredIds) {
    if (catalog[id]) return id;
  }
  let bestId = null;
  let bestScore = -1e9;
  for (const [id, info] of Object.entries(catalog)) {
    const sc = scoreFn(id, info);
    if (sc > bestScore) {
      bestScore = sc;
      bestId = id;
    }
  }
  return bestScore > 0 ? bestId : null;
}

function hasAny(arr, words) {
  if (!Array.isArray(arr)) return false;
  const low = arr.map((s) => String(s).toLowerCase());
  return words.some((w) => low.some((s) => s.includes(w)));
}

async function downloadHdri(slot, id) {
  const files = await fetchJson(`https://api.polyhaven.com/files/${id}`);
  const hdriNode = files.hdri?.['2k']?.hdr || files.hdri?.['1k']?.hdr || files.hdri?.['2k']?.exr;
  if (!hdriNode?.url) throw new Error(`No 2k/1k hdr found for ${id}`);
  const ext = hdriNode.url.endsWith('.exr') ? 'exr' : 'hdr';
  const rel = `hdri/${slot}.${ext}`;
  const res = await downloadFile(hdriNode.url, path.join(OUT_ROOT, rel));
  console.log(`  [HDRI] ${slot} <- ${id} (${(res.size / 1e6).toFixed(2)} MB${res.skipped ? ', cached' : ''})`);
  return { id, path: `/assets/${rel}` };
}

async function downloadTextureSet(slot, id) {
  const files = await fetchJson(`https://api.polyhaven.com/files/${id}`);
  const resKey = '2k';
  const pickMap = (keys) => {
    for (const k of keys) {
      const node = files[k]?.[resKey]?.jpg || files[k]?.[resKey]?.png || files[k]?.['1k']?.jpg || files[k]?.['1k']?.png;
      if (node?.url) return { key: k, url: node.url, ext: node.url.endsWith('.png') ? 'png' : 'jpg' };
    }
    return null;
  };

  const diff = pickMap(['Diffuse', 'col', 'albedo', 'BaseColor']);
  const nor  = pickMap(['nor_gl', 'Normal']);
  const arm  = pickMap(['arm', 'Rough', 'roughness']);
  if (!diff || !nor) throw new Error(`Missing diff/nor_gl for texture ${id}`);

  const out = { id };
  const dl = async (mapName, item) => {
    if (!item) return;
    const rel = `textures/${slot}/${mapName}.${item.ext}`;
    const r = await downloadFile(item.url, path.join(OUT_ROOT, rel));
    out[mapName] = `/assets/${rel}`;
    return r.size;
  };

  const s1 = await dl('diff', diff);
  const s2 = await dl('nor', nor);
  const s3 = arm ? await dl(arm.key === 'arm' ? 'arm' : 'rough', arm) : 0;
  console.log(`  [TEX ] ${slot} <- ${id} (${((s1 + s2 + (s3 || 0)) / 1e6).toFixed(2)} MB)`);
  return out;
}

async function downloadModel(slot, id) {
  const files = await fetchJson(`https://api.polyhaven.com/files/${id}`);
  const gltfEntry = files.gltf?.['1k']?.gltf || files.gltf?.['2k']?.gltf;
  if (!gltfEntry?.url) throw new Error(`No gltf found for model ${id}`);

  const baseDir = path.join(OUT_ROOT, 'models', slot);
  const gltfFileName = path.basename(new URL(gltfEntry.url).pathname);
  let totalBytes = 0;

  const mainRes = await downloadFile(gltfEntry.url, path.join(baseDir, gltfFileName));
  totalBytes += mainRes.size;

  const inc = gltfEntry.include || {};
  for (const [relPath, meta] of Object.entries(inc)) {
    if (!meta?.url) continue;
    const r = await downloadFile(meta.url, path.join(baseDir, relPath));
    totalBytes += r.size;
  }

  console.log(`  [MODL] ${slot} <- ${id} (${(totalBytes / 1e6).toFixed(2)} MB, ${Object.keys(inc).length + 1} files)`);
  return { id, path: `/assets/models/${slot}/${gltfFileName}` };
}

async function main() {
  console.log('Querying Poly Haven CC0 catalogs...');
  const [hdris, textures, models] = await Promise.all([
    fetchJson('https://api.polyhaven.com/assets?t=hdris'),
    fetchJson('https://api.polyhaven.com/assets?t=textures'),
    fetchJson('https://api.polyhaven.com/assets?t=models')
  ]);

  console.log(`Catalog sizes: ${Object.keys(hdris).length} HDRIs, ${Object.keys(textures).length} Textures, ${Object.keys(models).length} Models`);

  // Inspect available outdoor wild trees & shrubs & coastal cliffs in Poly Haven's catalog!
  const outdoorNature = Object.entries(models)
    .filter(([id, m]) => {
      const cats = (m.categories || []).join(' ').toLowerCase();
      const tags = (m.tags || []).join(' ').toLowerCase();
      const txt = `${id} ${m.name || ''} ${cats} ${tags}`.toLowerCase();
      const isPlantOrRock = /tree|shrub|bush|fern|pine|oak|palm|rock|cliff|boulder|foliage|grass/.test(txt);
      const isIndoor = /pot|vase|planter|indoor|houseplant|desk|office|stump|log|dead|dry|driftwood/.test(txt);
      return isPlantOrRock && !isIndoor;
    })
    .map(([id, m]) => ({ id, name: m.name, categories: m.categories, tags: m.tags, downloads: m.download_count || 0 }))
    .sort((a, b) => b.downloads - a.downloads);

  console.log('\nTop wild outdoor nature 3D models on Poly Haven:');
  for (const m of outdoorNature.slice(0, 28)) {
    console.log(`  - ${m.id} (${m.name}) [${(m.categories || []).join(', ')}]`);
  }

  // 1. Select 4 Real Coastal / PureSky HDRIs
  const hdriSelections = {
    golden: pickBestId(hdris, [
      'kloofendal_48d_partly_cloudy_puresky',
      'qwantani_sunset_puresky',
      'citrus_orchard_road_puresky',
      'witsand_beach',
      'golden_bay',
      'venice_sunset'
    ], (id, info) => (hasAny(info.categories, ['sunrise-sunset', 'skies']) && id.includes('puresky') ? 10 : 0)),
    azure: pickBestId(hdris, [
      'kloofendal_43d_clear_puresky',
      'qwantani_afternoon_puresky',
      'syferfontein_18d_clear_puresky',
      'wilderness_beach',
      'kloppenheim_06_puresky'
    ], (id, info) => (hasAny(info.categories, ['clear', 'skies']) && id.includes('puresky') ? 10 : 0)),
    dawn: pickBestId(hdris, [
      'kiara_1_dawn',
      'qwantani_sunrise_puresky',
      'witsand_beach',
      'belfast_sunset_puresky'
    ], (id, info) => (hasAny(info.categories, ['sunrise-sunset']) ? 8 : 0)),
    bluehour: pickBestId(hdris, [
      'qwantani_dusk_2_puresky',
      'kloppenheim_02_puresky',
      'kloofendal_28d_misty_puresky',
      'dikhololo_night'
    ], (id, info) => (hasAny(info.categories, ['night', 'twilight', 'sunrise-sunset']) ? 6 : 0))
  };

  // 2. Select 4 Photogrammetry Scanned 2K PBR Texture Sets
  const texSelections = {
    rock: pickBestId(textures, [
      'rock_face_03',
      'coastal_rock_03',
      'cliff_side',
      'rock_06',
      'rock_08',
      'grey_rock_02',
      'aerial_rocks_04'
    ], (id, info) => (hasAny(info.categories, ['rock']) ? 10 : 0)),
    grass: pickBestId(textures, [
      'aerial_grass_rock',
      'coast_land_rocks_01',
      'sparse_grass',
      'forrest_ground_01',
      'grass_path_2',
      'moss_ground'
    ], (id, info) => (id.includes('grass') && hasAny(info.categories, ['ground', 'nature']) ? 10 : 0)),
    bark: pickBestId(textures, [
      'bark_brown_02',
      'bark_brown_01',
      'pine_bark',
      'bark_willow',
      'tree_bark_02'
    ], (id, info) => (id.includes('bark') ? 10 : 0)),
    wood: pickBestId(textures, [
      'weathered_brown_planks',
      'weathered_planks',
      'old_planks_02',
      'wood_planks_grey',
      'dark_wooden_planks'
    ], (id, info) => (id.includes('plank') && hasAny(info.categories, ['wood']) ? 10 : 0))
  };

  // 3. Select Scanned Photogrammetry 3D Cliff, Coastal Rock, Boulder, Tree & Shrub Models!
  const treeCandidates = outdoorNature.filter((m) =>
    /tree|pine|oak|jacaranda|island|acacia|birch|maple|cedar|cypress/.test(`${m.id} ${m.name} ${(m.categories || []).join(' ')}`.toLowerCase())
  );
  const shrubCandidates = outdoorNature.filter((m) =>
    /shrub|bush|fern|hedge|grass|plant|agave|palm/.test(`${m.id} ${m.name} ${(m.categories || []).join(' ')}`.toLowerCase()) &&
    !treeCandidates.some((t) => t.id === m.id)
  );
  const cliffCandidates = outdoorNature.filter((m) =>
    /cliff|rock|boulder/.test(`${m.id} ${m.name} ${(m.categories || []).join(' ')}`.toLowerCase())
  );

  const modelSelections = {};
  const cliffA = pickBestId(models, ['namaqualand_cliff_02', 'coast_rocks_03', 'rock_07', ...(cliffCandidates.map(c => c.id))], () => 0);
  if (cliffA) modelSelections.cliff_a = cliffA;

  const cliffB = pickBestId(models, ['coast_rocks_03', 'namaqualand_boulder_02', 'rock_07', ...(cliffCandidates.map(c => c.id).filter(x => x !== cliffA))], () => 0);
  if (cliffB && cliffB !== cliffA) modelSelections.cliff_b = cliffB;

  const boulderA = pickBestId(models, ['namaqualand_boulder_02', 'boulder_01', 'rock_07', ...(cliffCandidates.map(c => c.id).filter(x => x !== cliffA && x !== cliffB))], () => 0);
  if (boulderA && boulderA !== cliffA && boulderA !== cliffB) modelSelections.boulder_a = boulderA;

  // Prefer lush green leafy trees (e.g. island_tree, jacaranda_tree, pine, oak, etc.)
  const preferredTrees = ['island_tree_01', 'island_tree_02', 'jacaranda_tree', 'pine_tree_01', 'oak_tree_01', ...treeCandidates.map(t => t.id)];
  const treeA = pickBestId(models, preferredTrees, () => 0);
  if (treeA) modelSelections.tree_a = treeA;

  const treeB = pickBestId(models, preferredTrees.filter(x => x !== treeA), () => 0);
  if (treeB && treeB !== treeA) modelSelections.tree_b = treeB;

  const preferredShrubs = ['fern_02', 'shrub_01', 'shrub_02', 'bush_01', 'wild_grass_01', ...shrubCandidates.map(s => s.id)];
  const shrubA = pickBestId(models, preferredShrubs, () => 0);
  if (shrubA) modelSelections.shrub_a = shrubA;

  console.log('\nSelected CC0 Assets:', { hdriSelections, texSelections, modelSelections });
  console.log('\nDownloading assets into public/assets/ ...');

  const manifest = {
    license: 'CC0 1.0 Universal (Poly Haven)',
    generatedAt: new Date().toISOString(),
    hdris: {},
    textures: {},
    models: {}
  };

  for (const [slot, id] of Object.entries(hdriSelections)) {
    if (id) manifest.hdris[slot] = await downloadHdri(slot, id);
  }
  for (const [slot, id] of Object.entries(texSelections)) {
    if (id) manifest.textures[slot] = await downloadTextureSet(slot, id);
  }
  for (const [slot, id] of Object.entries(modelSelections)) {
    if (id) manifest.models[slot] = await downloadModel(slot, id);
  }

  await fs.writeFile(path.join(OUT_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log('\nDone! Wrote public/assets/manifest.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
