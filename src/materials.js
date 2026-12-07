// V5 Pure-Code Cinema Frontier Shaders & Materials:
// 1. Hydraulically Eroded Rolling Island Terrain PBR (ravine striations, alluvial meadows, synced 3D cloud shadows)
// 2. Dual-Scale GPU Stockham FFT JONSWAP Physical Ocean (3D choppy displacement, spectral normals,
//    temporally-persistent Jacobian whitecaps, refracted caustics, Hillaire sky reflection + planar reflection, V-wake)
// 3. Hillaire Physical Sky-View LUT + Temporal Reprojected 3D Volumetric Cumulus Cloud Dome
// 4. 2,600 GPU-Instanced Sculpted 3D Egrets with AgX-calibrated plumage & translucent backlit wings
import * as THREE from 'three';
import { ISLAND_DEPTH_GLSL } from './terrain.js';
import { HILLAIRE_LUT_UV_GLSL, CLOUD_SHADOW_GLSL, SAFE_MATH_GLSL } from './atmosphere.js';

// ============================================================================
// 1. HYDRAULICALLY ERODED ROLLING TERRAIN PBR MATERIAL (2K PHOTOGRAMMETRY ROCK & GRASS + ARM!)
// ============================================================================
export function createTerrainMaterial(meadowTex, rockTex, sharedUniforms) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    vertexColors: true
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMeadowMap = { value: meadowTex.map };
    shader.uniforms.uMeadowNorm = { value: meadowTex.normalMap };
    shader.uniforms.uMeadowArm = { value: meadowTex.armMap || meadowTex.map };
    shader.uniforms.uRockMap = { value: rockTex.map };
    shader.uniforms.uRockNorm = { value: rockTex.normalMap };
    shader.uniforms.uRockArm = { value: rockTex.armMap || rockTex.map };
    shader.uniforms.uHasArm = { value: (rockTex.armMap && meadowTex.armMap) ? 1.0 : 0.0 };
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uSunColor = sharedUniforms.uSunColor;
    shader.uniforms.uFogColor = sharedUniforms.uFogColor;
    shader.uniforms.uFogDensity = sharedUniforms.uFogDensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPosT;
        varying vec3 vWorldNormT;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWorldPosT = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldNormT = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${SAFE_MATH_GLSL}
        ${CLOUD_SHADOW_GLSL}
        uniform sampler2D uMeadowMap;
        uniform sampler2D uMeadowNorm;
        uniform sampler2D uMeadowArm;
        uniform sampler2D uRockMap;
        uniform sampler2D uRockNorm;
        uniform sampler2D uRockArm;
        uniform float uHasArm;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec3 vWorldPosT;
        varying vec3 vWorldNormT;

        float hashT(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noiseT(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hashT(i), hashT(i + vec2(1.0, 0.0)), u.x),
                     mix(hashT(i + vec2(0.0, 1.0)), hashT(i + vec2(1.0, 1.0)), u.x), u.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `
        // From hydraulic erosion simulator: R=eroded cliff/ravine rock, G=meadow/sediment, B=geological AO!
        float cliffW = vColor.r;
        float grassW = vColor.g;
        float terrAo = vColor.b;
        float h = vWorldPosT.y;

        // Triplanar weights for zero-stretch photogrammetry rock projection on steep coastal cliffs!
        vec3 anT = abs(safeNormalize(vWorldNormT, vec3(0.0, 1.0, 0.0)));
        vec3 triW = anT * anT;
        triW = triW * triW;
        triW /= max(triW.x + triW.y + triW.z, 0.001);

        // Multi-scale real drone-scanned coastal grass & mossy hillside soil (aerial_grass_rock 2K)
        vec2 uvGrassA = vWorldPosT.xz * 0.072;
        vec2 uvGrassB = vWorldPosT.xz * 0.019 + vec2(3.1, -1.7);
        vec3 gNear = texture2D(uMeadowMap, uvGrassA).rgb;
        vec3 gFar  = texture2D(uMeadowMap, uvGrassB).rgb;
        vec3 grassCol = mix(gNear, gFar, 0.36);

        // Ecological color grading: shaded emerald hollows -> sunlit lush coastal meadow -> warm golden highland pasture!
        float patchN = noiseT(vWorldPosT.xz * 0.014 + vec2(1.7, 4.2)) * 0.65
                     + noiseT(vWorldPosT.xz * 0.044 - vec2(2.3, 1.1)) * 0.35;
        float altWarm = smoothstep(22.0, 80.0, h);
        vec3 deepHollow  = grassCol * vec3(0.48, 0.88, 0.54);
        vec3 midMeadow   = grassCol * vec3(0.84, 1.16, 0.65);
        vec3 warmRidge   = grassCol * vec3(1.18, 1.22, 0.64);
        grassCol = mix(deepHollow, midMeadow, smoothstep(0.22, 0.68, patchN));
        grassCol = mix(grassCol, warmRidge, clamp(altWarm * 0.55 + smoothstep(0.62, 0.92, patchN) * 0.38, 0.0, 0.85));

        // True Triplanar Laser-Scanned Granite Cliff Rock (rock_face_03 2K!) -> zero stretching & authentic mineral cracks!
        vec3 rX = texture2D(uRockMap, vWorldPosT.zy * 0.078).rgb;
        vec3 rY = texture2D(uRockMap, vWorldPosT.xz * 0.068).rgb;
        vec3 rZ = texture2D(uRockMap, vWorldPosT.xy * 0.078).rgb;
        vec3 rockNear = rX * triW.x + rY * triW.y + rZ * triW.z;
        vec3 rockFar  = texture2D(uRockMap, vec2(vWorldPosT.x * 0.024 + vWorldPosT.z * 0.024, h * 0.032)).rgb;
        vec3 rockCol = mix(rockNear, rockFar, 0.28) * vec3(1.04, 0.99, 0.93);

        // Subtle mossy coastal lichen clinging to upper rock shelves
        float lichenPatch = smoothstep(0.45, 0.78, patchN) * smoothstep(5.0, 28.0, h) * smoothstep(0.35, 0.82, vWorldNormT.y);
        rockCol = mix(rockCol, grassCol * 0.88, lichenPatch * 0.48);

        // Scanned micro-AO from Poly Haven ARM texture (R channel = real photogrammetry crevice AO!)
        float scanAo = 1.0;
        if (uHasArm > 0.5) {
          float gAo = texture2D(uMeadowArm, uvGrassA).r;
          float rAo = texture2D(uRockArm, vWorldPosT.xy * 0.078).r * triW.z
                    + texture2D(uRockArm, vWorldPosT.zy * 0.078).r * triW.x
                    + texture2D(uRockArm, vWorldPosT.xz * 0.068).r * triW.y;
          scanAo = mix(mix(gAo, rAo, cliffW), 1.0, 0.22);
        }

        float sandNoise = noiseT(vWorldPosT.xz * 0.42);
        vec3 sandCol = mix(vec3(0.46, 0.39, 0.29), vec3(0.33, 0.27, 0.20), sandNoise);

        float sandW = clamp(1.0 - cliffW - grassW, 0.0, 1.0);
        float wSum = max(cliffW + grassW + sandW, 0.001);
        vec3 baseAlb = (rockCol * cliffW + grassCol * grassW + sandCol * sandW) / wSum;

        // Wet darkened basalt & sea-algae tide band near waterline
        float wetness = smoothstep(2.4, 0.15, h);
        baseAlb *= mix(1.0, 0.34, wetness);
        baseAlb = mix(baseAlb, vec3(0.024, 0.054, 0.038), smoothstep(1.15, 0.08, h) * 0.48);

        // Deepen geological gully crevices & apply sweeping volumetric cloud shadows!
        float sculptedAo = mix(terrAo * terrAo, terrAo, 0.52) * scanAo;
        float cloudMult = sampleCloudShadow(vWorldPosT, uSunDir, uTime);
        diffuseColor.rgb = baseAlb * sculptedAo * mix(0.84, 1.06, (cloudMult - 0.62) / 0.46);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetShore = smoothstep(2.4, 0.15, vWorldPosT.y);
        float scanRough = 0.86;
        if (uHasArm > 0.5) {
          float gR = texture2D(uMeadowArm, vWorldPosT.xz * 0.072).g;
          float rR = texture2D(uRockArm, vec2(vWorldPosT.x * 0.078 + vWorldPosT.z * 0.078, vWorldPosT.y * 0.078)).g;
          scanRough = mix(gR, rR, clamp(vColor.r, 0.0, 1.0));
        }
        roughnessFactor = mix(clamp(scanRough, 0.58, 0.96), 0.12, wetShore);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 anTN = abs(safeNormalize(vWorldNormT, vec3(0.0, 1.0, 0.0)));
        vec3 triWN = anTN * anTN;
        triWN = triWN * triWN;
        triWN /= max(triWN.x + triWN.y + triWN.z, 0.001);
        vec3 gN = texture2D(uMeadowNorm, vWorldPosT.xz * 0.072).xyz * 2.0 - 1.0;
        vec3 rNX = texture2D(uRockNorm, vWorldPosT.zy * 0.078).xyz * 2.0 - 1.0;
        vec3 rNY = texture2D(uRockNorm, vWorldPosT.xz * 0.068).xyz * 2.0 - 1.0;
        vec3 rNZ = texture2D(uRockNorm, vWorldPosT.xy * 0.078).xyz * 2.0 - 1.0;
        vec3 rN = rNX * triWN.x + rNY * triWN.y + rNZ * triWN.z;
        vec3 mixN = mix(gN * 0.78, rN * 1.55, clamp(vColor.r, 0.0, 1.0));
        normal = safeNormalize(normal + vec3(mixN.x, mixN.y * 0.54, mixN.x * 0.56), normal);`
      )
      .replace(
        '#include <fog_fragment>',
        `gl_FragColor.rgb = applyCoastalAerial(gl_FragColor.rgb, vWorldPosT, cameraPosition, uSunDir, uSunColor, uFogColor, uFogDensity, 0.94);
        gl_FragColor.rgb = sanitizeHDR(gl_FragColor.rgb, 10.0);`
      );
  };

  return mat;
}

// ============================================================================
// 2. DUAL-SCALE GPU STOCKHAM FFT JONSWAP PHYSICAL OCEAN SHADER
//    3D Choppy Wave Displacement + Multi-Scale Spectral Normals + Temporally-Persistent
//    Jacobian Whitecap Foam + Refracted Caustics + Hillaire Sky LUT & Planar Reflections!
// ============================================================================
export function createOceanMaterial(fftOcean, oceanNormalTex, reflectionTex, skyLutTex, sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSkyZenith: sharedUniforms.uSkyZenith,
      uSkyHorizon: sharedUniforms.uSkyHorizon,
      uWaterDeep: sharedUniforms.uWaterDeep,
      uWaterShallow: sharedUniforms.uWaterShallow,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uFftDispTex: { value: fftOcean.displacementTexture },
      uFftNormFoamTex: { value: fftOcean.normalFoamTexture },
      uDomainL: { value: fftOcean.domainL },
      uNormalMap: { value: oceanNormalTex },
      uReflectionTex: { value: reflectionTex },
      uSkyLut: { value: skyLutTex },
      uBoatPos: sharedUniforms.uBoatPos,
      uBoatForward: sharedUniforms.uBoatForward,
      uBoatRight: sharedUniforms.uBoatRight,
      uBoatSpeed: sharedUniforms.uBoatSpeed
    },
    vertexShader: `
      uniform sampler2D uFftDispTex;
      uniform float uDomainL;
      uniform vec3 uBoatPos;
      varying vec3 vWorldPos;
      varying vec3 vBaseXZ;
      varying vec4 vClipPos;
      varying float vWaveHeight;
      varying float vCrestFactor;

      // Non-rational 37-deg rotation eliminates any visible FFT tiling across 2,400m of open ocean!
      const mat2 ROT_B     = mat2(0.7986, -0.6018,  0.6018, 0.7986);
      const mat2 ROT_B_INV = mat2(0.7986,  0.6018, -0.6018, 0.7986);

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 baseXZ = wp.xz;
        float rDist = length(baseXZ);
        float distFade = 1.0 - smoothstep(460.0, 1700.0, rDist);

        // Keep immediate boat hull clearance calm so big swells never swamp the wooden bow & lens!
        float boatDist = length(baseXZ - uBoatPos.xz);
        float boatCalm = mix(0.22, 1.0, smoothstep(3.0, 16.0, boatDist));

        // Cascade A: Primary coastal JONSWAP ocean swells (L = 132m)
        vec2 uvA = baseXZ / uDomainL;
        vec4 dA = texture2D(uFftDispTex, uvA);

        // Cascade B: Rotated secondary cross-swell & choppy wind waves (L = 43.7m)
        vec2 uvB = (ROT_B * baseXZ) / (uDomainL * 0.331);
        vec4 dB = texture2D(uFftDispTex, uvB);
        vec2 chopB = ROT_B_INV * vec2(dB.x, dB.z);

        // Calibrated coastal swell amplitude (~0.75m dynamic crests on open sea, boat rides high & clear!)
        vec3 disp = vec3(
          (dA.x + chopB.x * 0.28) * 0.42,
          clamp((dA.y + dB.y * 0.34) * 0.48, -0.78, 0.78),
          (dA.z + chopB.y * 0.28) * 0.42
        ) * distFade * boatCalm;

        wp.xyz += disp;

        vBaseXZ = vec3(baseXZ.x, 0.0, baseXZ.y);
        vWorldPos = wp.xyz;
        vWaveHeight = disp.y;
        vCrestFactor = clamp(disp.y * 1.45 + 0.34 + (dA.w + dB.w * 0.5) * 0.42, 0.0, 1.0);
        vClipPos = projectionMatrix * viewMatrix * wp;
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: `
      ${ISLAND_DEPTH_GLSL}
      ${HILLAIRE_LUT_UV_GLSL}
      ${SAFE_MATH_GLSL}
      ${CLOUD_SHADOW_GLSL}
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform sampler2D uFftNormFoamTex;
      uniform float uDomainL;
      uniform sampler2D uNormalMap;
      uniform sampler2D uReflectionTex;
      uniform sampler2D uSkyLut;
      uniform vec3 uBoatPos;
      uniform vec3 uBoatForward;
      uniform vec3 uBoatRight;
      uniform float uBoatSpeed;

      varying vec3 vWorldPos;
      varying vec3 vBaseXZ;
      varying vec4 vClipPos;
      varying float vWaveHeight;
      varying float vCrestFactor;

      const mat2 ROT_B     = mat2(0.7986, -0.6018,  0.6018, 0.7986);   // +37 deg
      const mat2 ROT_B_INV = mat2(0.7986,  0.6018, -0.6018, 0.7986);
      const mat2 ROT_C     = mat2(0.9135,  0.4067, -0.4067, 0.9135);  // -24 deg
      const mat2 ROT_C_INV = mat2(0.9135, -0.4067,  0.4067, 0.9135);

      void main() {
        vec3 toCam = cameraPosition - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.0001);

        // 3-Cascade Non-Rational Rotated GPU FFT Spectral Normals + Persistent Jacobian Whitecaps!
        vec2 sampleXZ = vBaseXZ.xz;
        vec2 uvA = sampleXZ / uDomainL;
        vec2 uvB = (ROT_B * sampleXZ) / (uDomainL * 0.331);
        vec2 uvC = (ROT_C * sampleXZ) / (uDomainL * 0.119);

        vec4 sA = texture2D(uFftNormFoamTex, uvA);
        vec4 sB = texture2D(uFftNormFoamTex, uvB);
        vec4 sC = texture2D(uFftNormFoamTex, uvC);

        // Un-rotate tangential slopes back into world XZ frame
        vec2 slopeA = sA.xz / max(sA.y, 0.25);
        vec2 slopeB = ROT_B_INV * (sB.xz / max(sB.y, 0.25));
        vec2 slopeC = ROT_C_INV * (sC.xz / max(sC.y, 0.25));

        float farFade  = 1.0 - smoothstep(260.0, 1450.0, dist);
        float midFade  = 1.0 - smoothstep(130.0, 720.0, dist);
        float nearFade = 1.0 - smoothstep(35.0, 290.0, dist);

        // Micro-capillary wind ripples add sparkling surface realism up close!
        vec2 capUV1 = vWorldPos.xz * 0.14 + vec2(uTime * 0.038, -uTime * 0.028);
        vec2 capUV2 = vWorldPos.xz * 0.42 + vec2(-uTime * 0.058, -uTime * 0.044);
        vec2 cap1 = (texture2D(uNormalMap, capUV1).xy * 2.0 - 1.0);
        vec2 cap2 = (texture2D(uNormalMap, capUV2).xy * 2.0 - 1.0);

        vec2 totalSlope = slopeA * (1.42 * farFade)
                        + slopeB * (0.96 * midFade)
                        + slopeC * (0.58 * nearFade)
                        + (cap1 * 0.26 * midFade + cap2 * 0.20 * nearFade);

        vec3 N = safeNormalize(vec3(totalSlope.x, 1.0, totalSlope.y), vec3(0.0, 1.0, 0.0));

        // Dynamic Boat Kelvin V-Wake, Turbulent Stern Wash & Foamy Bow Collar!
        vec2 relBoat = vWorldPos.xz - uBoatPos.xz;
        vec2 bFwdXZ = uBoatForward.xz;
        float bFwdL = length(bFwdXZ);
        bFwdXZ = (bFwdL > 1e-4) ? (bFwdXZ / bFwdL) : vec2(1.0, 0.0);
        vec2 bRightXZ = uBoatRight.xz;
        float bRightL = length(bRightXZ);
        bRightXZ = (bRightL > 1e-4) ? (bRightXZ / bRightL) : vec2(0.0, 1.0);

        float fwdProj = dot(relBoat, bFwdXZ);
        float latProj = abs(dot(relBoat, bRightXZ));
        float behind = max(0.0, 2.35 - fwdProj);

        float wakeFoam = 0.0;
        float spdFac = clamp(uBoatSpeed / 5.2, 0.0, 1.4);
        if (behind > 0.0 && behind < 115.0 && latProj < 44.0 && spdFac > 0.02) {
          float armLat = 1.05 + behind * 0.33;
          float armDist = abs(latProj - armLat);
          float armW = 0.72 + behind * 0.072;
          float armMask = exp(-(armDist * armDist) / (armW * armW));
          float wNoise = noise2_t(vWorldPos.xz * 0.58 - bFwdXZ * uTime * 1.45) * 0.58
                       + noise2_t(vWorldPos.xz * 1.95 - bFwdXZ * uTime * 2.2) * 0.42;
          float tailFade = smoothstep(0.0, 1.8, behind) * exp(-behind * 0.032);

          float sternWash = exp(-(latProj * latProj) / (1.6 + behind * 0.15)) * smoothstep(2.6, 5.2, behind) * exp(-behind * 0.05);
          float bowCollar = exp(-((fwdProj - 2.35) * (fwdProj - 2.35)) / 1.45 - (latProj * latProj) / 0.9);

          wakeFoam = (armMask * 0.86 + sternWash * 0.64) * smoothstep(0.28, 0.74, wNoise) * tailFade
                   + bowCollar * (0.74 + 0.26 * wNoise);
          wakeFoam = clamp(wakeFoam * spdFac, 0.0, 1.0);

          float wakeRipple = sin(armDist * 3.8 - uTime * 5.2) * armMask * tailFade * spdFac * 0.24;
          N = safeNormalize(N + vec3(uBoatRight.x * wakeRipple, 0.0, uBoatRight.z * wakeRipple), N);
        }

        // Exact analytical 600m rolling-island depth + refracted sunlit seabed & animated caustics!
        float terrH = evaluateIslandMacroGLSL(vWorldPos.xz);
        float waterDepth = max(0.0, -terrH);
        float shallowFac = exp(-waterDepth * 0.28);

        vec2 refrUV = vWorldPos.xz + totalSlope * 1.65;
        float caust1 = noise2_t(refrUV * 0.85 + vec2(uTime * 0.55, uTime * 0.32));
        float caust2 = noise2_t(refrUV * 1.45 - vec2(uTime * 0.42, -uTime * 0.48));
        float caustics = safePow(clamp(1.0 - abs(caust1 - caust2), 0.0, 1.0), 4.0) * 1.05;
        vec3 seabedCol = mix(vec3(0.42, 0.36, 0.25), vec3(0.18, 0.30, 0.22), noise2_t(refrUV * 0.14))
                       * (0.75 + caustics * uSunColor * 1.05);

        // Sweeping volumetric cloud shadows darken troughs & brighten sunlit emerald-sapphire patches!
        float cloudShad = sampleCloudShadow(vWorldPos, uSunDir, uTime);
        float cloudNorm = clamp((cloudShad - 0.62) / 0.46, 0.0, 1.0);

        // Beer-Lambert optical depth absorption: crystal sand -> luminous coastal jade -> deep marine sapphire!
        float troughDark = mix(0.64, 1.22, vCrestFactor);
        vec3 deepToJade = mix(uWaterDeep * troughDark, uWaterShallow, shallowFac) * mix(0.68, 1.12, cloudNorm);
        float seabedVis = exp(-waterDepth * 0.85);
        vec3 waterBody = mix(deepToJade, seabedCol, seabedVis * 0.62);

        // Translucent sunlit turquoise-emerald subsurface scattering through lifted choppy FFT wave crests!
        float backSun = safePow(clamp(dot(V, -uSunDir), 0.0, 1.0), 2.3);
        float crestLift = smoothstep(0.16, 0.85, vCrestFactor) * (0.45 + 0.68 * backSun);
        vec3 sssTint = mix(vec3(0.02, 0.44, 0.40), uWaterShallow * 1.62, 0.58);
        waterBody += sssTint * uSunColor * crestLift * 0.68 * cloudShad;

        // Real-time planar reflection distorted organically by 3-scale GPU FFT wave normals!
        vec2 screenUV = (vClipPos.xy / max(vClipPos.w, 1e-4)) * 0.5 + 0.5;
        float distAmp = mix(0.092, 0.026, smoothstep(35.0, 420.0, dist));
        vec2 refUV = vec2(
          clamp(screenUV.x + N.x * distAmp, 0.002, 0.998),
          clamp(1.0 - screenUV.y + N.z * distAmp * 1.72, 0.002, 0.998)
        );
        vec3 planarRef = sanitizeHDR(texture2D(uReflectionTex, refUV).rgb, 8.0);

        // Physical Hillaire Sky-View LUT reflection fallback for rays off-screen!
        vec3 R = reflect(-V, N);
        vec3 rDir = safeNormalize(vec3(R.x, max(R.y, 0.005), R.z), vec3(0.0, 1.0, 0.0));
        vec3 fallbackSky = sanitizeHDR(texture2D(uSkyLut, dirToSkyLutUV(rDir)).rgb, 8.0);

        float edgeMask = smoothstep(0.0, 0.05, refUV.x) * smoothstep(1.0, 0.95, refUV.x)
                       * smoothstep(0.0, 0.05, refUV.y) * smoothstep(1.0, 0.95, refUV.y);
        vec3 envRef = mix(fallbackSky, planarRef, edgeMask * 0.95);

        // Physical Schlick Fresnel
        float cosTheta = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.02 + 0.98 * safePow(clamp(1.0 - cosTheta, 0.0, 1.0), 4.8);
        fresnel = clamp(fresnel * 0.90, 0.03, 0.90);

        vec3 col = mix(waterBody, envRef, fresnel);

        // Multi-lobe GGX sun glitter sparkling across thousands of dynamic FFT wave facets!
        vec3 H = safeNormalize(uSunDir + V, vec3(0.0, 1.0, 0.0));
        float ndh = clamp(dot(N, H), 0.0, 1.0);
        float sparklePin   = safePow(ndh, 640.0) * 11.5;
        float sparkleMid   = safePow(ndh, 140.0) * 1.35;
        float sparkleBroad = safePow(ndh, 48.0) * 0.42;
        col += uSunColor * (sparklePin + sparkleMid + sparkleBroad) * cloudShad * (1.0 - wakeFoam * 0.72);

        // True Temporally-Persistent Jacobian Crest-Folding Whitecap Foam broken into frothy sea lace!
        float fNoise1 = noise2_t(vWorldPos.xz * 0.38 + vec2(uTime * 0.14, -uTime * 0.11));
        float fNoise2 = noise2_t(vWorldPos.xz * 1.35 - vec2(uTime * 0.24, uTime * 0.18));
        float fNoise3 = noise2_t(vWorldPos.xz * 3.6 + vec2(uTime * 0.35, -uTime * 0.25));
        float fCell = fNoise1 * 0.45 + fNoise2 * 0.35 + fNoise3 * 0.20;

        float rawFftFoam = clamp(sA.a * 0.88 + sB.a * 0.42, 0.0, 1.0);
        float whitecap = smoothstep(0.18, 0.72, rawFftFoam) * smoothstep(0.28, 0.76, fCell) * 0.74 * farFade;

        // Delicate wispy coastal surf & receding lacy sea-foam along the rocky cliffs and coves!
        float surfZone = smoothstep(3.4, 0.0, waterDepth);
        float surfWave = sin(waterDepth * 4.2 - uTime * 2.2 + fNoise1 * 5.2) * 0.5 + 0.5;
        float lacyFoam = surfZone * smoothstep(0.46, 0.80, surfWave * 0.56 + fCell * 0.60);
        float edgeLace = smoothstep(0.55, 0.0, waterDepth) * smoothstep(0.28, 0.72, fCell);
        float shoreFoam = clamp(lacyFoam * 0.88 + edgeLace * 0.78, 0.0, 1.0);

        float totalFoam = clamp(max(max(shoreFoam, wakeFoam), whitecap), 0.0, 1.0);
        vec3 foamCol = mix(uSkyHorizon * 0.48 + vec3(0.36), vec3(1.0, 0.99, 0.96) * (uSunColor * 0.38 + 0.62), 0.76) * mix(0.76, 1.08, cloudNorm);
        col = mix(col, foamCol, totalFoam * 0.88);

        // Unified warm Mie-scattered coastal aerial haze
        col = applyCoastalAerial(col, vWorldPos, cameraPosition, uSunDir, uSunColor, uFogColor, uFogDensity, 0.96);

        gl_FragColor = vec4(sanitizeHDR(col, 8.5), 1.0);
      }
    `
  });
}

// ============================================================================
// 3. HILLAIRE PHYSICAL SKY-VIEW LUT + TEMPORAL 3D VOLUMETRIC CUMULUS CLOUD DOME
// ============================================================================
export function createVolumetricSkyMaterial(atmosphere, sharedUniforms) {
  return new THREE.ShaderMaterial({
    depthWrite: false,
    fog: false,
    side: THREE.BackSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSkyZenith: sharedUniforms.uSkyZenith,
      uSkyMid: sharedUniforms.uSkyMid,
      uSkyHorizon: sharedUniforms.uSkyHorizon,
      uCloudOpacity: sharedUniforms.uCloudOpacity,
      uSkyLut: { value: atmosphere.skyLutTexture },
      uCloudTex: { value: atmosphere.cloudTexture },
      uFastMode: { value: 0.0 }
    },
    vertexShader: `
      varying vec3 vDir;
      varying vec4 vClipPos;
      void main() {
        vDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vClipPos = projectionMatrix * viewMatrix * wp;
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: `
      ${HILLAIRE_LUT_UV_GLSL}
      ${SAFE_MATH_GLSL}
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform float uCloudOpacity;
      uniform sampler2D uSkyLut;
      uniform sampler2D uCloudTex;
      uniform float uFastMode;
      varying vec3 vDir;
      varying vec4 vClipPos;

      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 d = safeNormalize(vDir, vec3(0.0, 1.0, 0.0));

        // Full-resolution Hillaire Physical Atmosphere Sky-View LUT (Rayleigh + Mie + Chappuis Ozone!)
        vec3 sky = sanitizeHDR(texture2D(uSkyLut, dirToSkyLutUV(d)).rgb, 10.0);

        // Radiant solar disc + silky atmospheric corona (drawn before volumetric clouds so clouds naturally occlude it!)
        float sunDot = clamp(dot(d, uSunDir), 0.0, 1.0);
        float disc = smoothstep(0.99925, 0.99976, sunDot);
        float corona = safePow(sunDot, 160.0) * 0.92 + safePow(sunDot, 26.0) * 0.24;
        sky += uSunColor * (disc * 3.8 + corona);

        if (uFastMode < 0.5) {
          // Main Cinema Pass: composite real-time Temporal Reprojected 3D Volumetric Cumulus Clouds!
          vec2 screenUV = clamp((vClipPos.xy / max(vClipPos.w, 1e-4)) * 0.5 + 0.5, 0.001, 0.999);
          vec4 cloud = texture2D(uCloudTex, screenUV);
          vec3 cRgb = sanitizeHDR(cloud.rgb, 10.0);
          float cTrans = (cloud.a >= 0.0 && cloud.a <= 1.001) ? clamp(cloud.a, 0.0, 1.0) : 1.0;
          sky = sky * cTrans + cRgb;
        } else if (d.y > 0.015 && uCloudOpacity > 0.01) {
          // Ultra-fast analytical cumulus match for planar ocean reflections & PMREM IBL bake (<0.1ms!)
          vec2 cuv = d.xz / (d.y + 0.15) * 0.45 + vec2(uTime * 0.007, uTime * 0.003);
          float c = noise2(cuv) * 0.62 + noise2(cuv * 2.2 + vec2(4.1, -2.8)) * 0.38;
          float alpha = smoothstep(0.50, 0.78, c) * smoothstep(0.015, 0.16, d.y) * uCloudOpacity * 0.82;
          vec3 cCol = mix(uSkyMid * 0.75 + vec3(0.10), vec3(0.96, 0.96, 0.95) * (uSunColor * 0.45 + 0.55), 0.65);
          sky = mix(sky, cCol, alpha);
        }

        gl_FragColor = vec4(sanitizeHDR(sky, 10.0), 1.0);
      }
    `
  });
}

// ============================================================================
// 4. GPU-INSTANCED SCULPTED 3D EGRETS MATERIAL (AGX SNOW-WHITE + TRANSLUCENT FEATHERS)
// ============================================================================
export function createEgretMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSkyZenith: sharedUniforms.uSkyZenith,
      uSkyHorizon: sharedUniforms.uSkyHorizon,
      uWaterShallow: sharedUniforms.uWaterShallow,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uClipSign: { value: 0.0 },
      uClipY: { value: -0.3 }
    },
    vertexShader: `
      attribute vec4 aPartData;
      attribute vec4 aInstPosScale;
      attribute vec4 aInstVelPhase;
      attribute vec4 aInstState;

      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vPartId;
      varying float vTranslucency;
      varying float vFlightBlend;
      varying float vSpan;
      varying float vSeed;

      void main() {
        vec3 p = position;
        vec3 n = normal;

        float partId = aPartData.x;
        float frac   = aPartData.y;
        float side   = aPartData.z;

        float flight  = clamp(aInstState.x, 0.0, 1.0);
        float perch   = 1.0 - flight;
        float flapAmp = aInstState.y;
        float bank    = aInstState.z;
        float seed    = aInstState.w;
        float phase   = aInstVelPhase.w;

        if (partId > 3.5) {
          float beatInner = sin(phase) - 0.16 * sin(2.0 * phase);
          float beatOuter = sin(phase - 0.68) - 0.18 * sin(2.0 * (phase - 0.68));
          float glideArch = -0.14 * frac * frac + 0.08 * sin(frac * 3.14159);

          float innerAngle = (beatInner * 0.66) * flapAmp + glideArch * (1.0 - min(flapAmp, 1.0) * 0.6);
          float outerBend  = (beatOuter * 0.56) * flapAmp;

          float innerSpan = min(frac, 0.46);
          float outerSpan = max(frac - 0.46, 0.0);

          float spanX = abs(p.x);
          float dyInner = sin(innerAngle) * innerSpan * 0.96;
          float dxShrinkIn = (1.0 - cos(innerAngle)) * innerSpan * 0.48;
          float dyOuter = sin(innerAngle + outerBend) * outerSpan * 1.05;
          float dxShrinkOut = (1.0 - cos(innerAngle + outerBend)) * outerSpan * 0.58;

          float sweepZ = cos(phase - 0.35) * 0.13 * frac * flapAmp;
          float twistY = cos(phase) * 0.055 * frac * (aPartData.w - 0.5) * flapAmp;

          vec3 flyP = vec3(
            side * max(0.055, spanX - dxShrinkIn - dxShrinkOut),
            p.y + dyInner + dyOuter + twistY,
            p.z + sweepZ
          );
          float slopeAng = (innerAngle + outerBend * smoothstep(0.32, 0.72, frac)) * side;
          float cs = cos(slopeAng), sn = sin(slopeAng);
          vec3 flyN = normalize(vec3(n.x * cs - n.y * sn, n.x * sn + n.y * cs, n.z));

          vec3 perchP = vec3(
            side * (0.095 + 0.032 * sin(frac * 3.14159)),
            0.025 - frac * 0.055 + (p.y - 0.06) * 0.35,
            0.10 - frac * 0.46 + (p.z + 0.05) * 0.32
          );
          vec3 perchN = normalize(vec3(side * 0.88, 0.35, -0.15));

          float unfurl = smoothstep(0.0, 0.65, flight);
          p = mix(perchP, flyP, unfurl);
          n = normalize(mix(perchN, flyN, unfurl));
        }

        if (partId > 0.5 && partId < 2.5) {
          float nFrac = (partId > 1.5) ? 1.0 : frac;
          float cruiseTuck = smoothstep(0.45, 1.0, flight);
          vec3 flyOff = vec3(
            0.0,
            -0.065 * sin(nFrac * 3.14159) * cruiseTuck - 0.02 * nFrac * cruiseTuck,
            -0.165 * nFrac * cruiseTuck
          );
          float idleLook = sin(uTime * (0.85 + fract(seed * 7.3) * 0.65) + seed * 41.0);
          float idleBob  = sin(uTime * 1.7 + seed * 19.0) * 0.012;
          vec3 perchOff = vec3(idleLook * 0.05 * nFrac * nFrac, 0.24 * nFrac + idleBob * nFrac, -0.18 * nFrac * nFrac);
          p += mix(perchOff, flyOff, smoothstep(0.0, 0.75, flight));
        }

        if (partId > 2.5 && partId < 3.5) {
          vec3 perchLeg = vec3(side * 0.045, -0.08 - frac * 0.44, -0.02 + frac * 0.04);
          p = mix(perchLeg, p, smoothstep(0.18, 0.85, flight));
        }

        if (perch > 0.001) {
          float tilt = perch * 0.68;
          if (partId > 2.5 && partId < 3.5) tilt *= 0.15;
          float ct = cos(tilt), st = sin(tilt);
          p = vec3(p.x, p.y * ct + p.z * st, -p.y * st + p.z * ct);
          n = vec3(n.x, n.y * ct + n.z * st, -n.y * st + n.z * ct);
          p.y += perch * 0.44;
        }

        vec3 fwd = aInstVelPhase.xyz;
        float fl = length(fwd);
        fwd = (fl > 0.0001) ? (fwd / fl) : vec3(0.0, 0.0, 1.0);
        vec3 right = cross(vec3(0.0, 1.0, 0.0), fwd);
        float rl = length(right);
        right = (rl > 0.0001) ? (right / rl) : vec3(1.0, 0.0, 0.0);
        vec3 up = cross(fwd, right);

        float cb = cos(bank), sb = sin(bank);
        vec3 bRight = right * cb + up * sb;
        vec3 bUp    = -right * sb + up * cb;

        float scale = aInstPosScale.w * (1.0 + perch * 0.18);
        float heave = -sin(phase) * 0.055 * flapAmp * flight;

        vec3 worldPos = aInstPosScale.xyz + (bRight * p.x + bUp * (p.y + heave) + fwd * p.z) * scale;
        vec3 worldNorm = normalize(bRight * n.x + bUp * n.y + fwd * n.z);

        vWorldPos = worldPos;
        vNormalW = worldNorm;
        vPartId = partId;
        vTranslucency = aPartData.w;
        vFlightBlend = flight;
        vSpan = frac;
        vSeed = fract(seed * 13.7);

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      ${SAFE_MATH_GLSL}
      ${CLOUD_SHADOW_GLSL}
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uWaterShallow;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uClipSign;
      uniform float uClipY;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vPartId;
      varying float vTranslucency;
      varying float vFlightBlend;
      varying float vSpan;
      varying float vSeed;

      void main() {
        if (uClipSign > 0.5 && vWorldPos.y < uClipY) discard;

        vec3 N = safeNormalize(vNormalW, vec3(0.0, 1.0, 0.0));
        if (!gl_FrontFacing) N = -N;
        vec3 V = safeNormalize(cameraPosition - vWorldPos, vec3(0.0, 0.0, 1.0));
        vec3 H = safeNormalize(uSunDir + V, vec3(0.0, 1.0, 0.0));

        vec3 plumage = mix(vec3(0.96, 0.972, 0.995), vec3(0.995, 0.984, 0.95), vSeed);
        float featherRibs = sin(vSpan * 48.0) * 0.028 * step(3.5, vPartId);
        plumage -= vec3(featherRibs);

        vec3 beakCol = vec3(0.96, 0.64, 0.09);
        vec3 legCol  = vec3(0.05, 0.06, 0.08);

        float isBeak = smoothstep(1.6, 1.9, vPartId) * (1.0 - smoothstep(2.1, 2.4, vPartId));
        float isLeg  = smoothstep(2.6, 2.9, vPartId) * (1.0 - smoothstep(3.1, 3.4, vPartId));
        vec3 albedo = mix(plumage, beakCol, isBeak);
        albedo = mix(albedo, legCol, isLeg);

        float cloudShad = mix(0.76, 1.08, clamp((sampleCloudShadow(vWorldPos, uSunDir, uTime) - 0.62) / 0.46, 0.0, 1.0));

        float ndl = dot(N, uSunDir);
        float wrapSun = clamp((ndl + 0.14) / 1.14, 0.0, 1.0);
        float spec = safePow(clamp(dot(N, H), 0.0, 1.0), 26.0) * 0.42 * (1.0 - isLeg);

        // Sculpted sky ambient + subtle emerald-jade coastal sea bounce on underwings!
        float upW = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
        float seaProximity = exp(-max(vWorldPos.y, 0.0) * 0.032) * (1.0 - upW);
        vec3 skyAmb = mix(
          uSkyZenith * 0.62 + vec3(0.14, 0.18, 0.28),
          uSkyHorizon * 0.54 + vec3(0.26, 0.28, 0.34),
          upW
        ) + uWaterShallow * seaProximity * 0.42;

        // Luminous warm backlit translucent wing feathers + golden Fresnel silhouette rim!
        float backScatter = safePow(clamp(dot(V, -uSunDir), 0.0, 1.0), 2.5);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float rimGlow = safePow(clamp(1.0 - ndv, 0.0, 1.0), 2.2);
        float trans = vTranslucency * (1.0 - isLeg) * (1.0 - isBeak);
        vec3 sss = uSunColor * (backScatter * 1.38 + rimGlow * 0.55) * (0.26 + 0.74 * trans) * cloudShad;

        // Perched birds stand out crisply like snowy blossoms across dark emerald groves
        float perchedPop = (1.0 - vFlightBlend) * 0.72 * (1.0 - isLeg) * cloudShad;
        vec3 col = albedo * (uSunColor * (wrapSun * 2.15 + spec) * cloudShad + skyAmb * 0.84 + perchedPop) + sss;

        col = applyCoastalAerial(col, vWorldPos, cameraPosition, uSunDir, uSunColor, uFogColor, uFogDensity * 0.62, 0.78);

        gl_FragColor = vec4(sanitizeHDR(col, 5.8), 1.0);
      }
    `
  });
}
