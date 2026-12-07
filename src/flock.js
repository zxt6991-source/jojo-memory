// 6,500-Egret Rolling-Hill Colony & Synchronized Rookery Mass-Eruption Engine
// ~99% start calmly perched like snow across all 5 rolling hills; as the boat glides past each
// hillside rookery (or blows the horn), 300-650 egrets DETONATE into the sky together in a
// cascading white shockwave, sweeping dramatically overhead & billowing above the green ridges!
import { clamp, lerp, smoothstep, mulberry32 } from './math.js';
import { evaluateIslandHeight } from './terrain.js';

const STATE_PERCHED    = 0;
const STATE_PRE_LAUNCH = 1;
const STATE_LAUNCHING  = 2;
const STATE_SOARING    = 3;

const STREAM_HERO_FLYBY  = 0; // Bursts off hillside & sweeps dramatically over/across the boat bow!
const STREAM_THERMAL     = 1; // Rises in massive sinuous white ribbons spiraling over the rolling hills
const STREAM_SEA_GLIDER  = 2; // Skims gracefully over the gleaming coastal waves

export class EgretColony {
  constructor(treePerches, meadowPerches, boulderPerches, count = 6500, seed = 9907) {
    this.count = count;
    this.seed = seed;
    this.treePerches = treePerches;
    this.meadowPerches = meadowPerches;
    this.boulderPerches = boulderPerches;

    this.px = new Float32Array(count);
    this.py = new Float32Array(count);
    this.pz = new Float32Array(count);

    this.vx = new Float32Array(count);
    this.vy = new Float32Array(count);
    this.vz = new Float32Array(count);

    this.homeX = new Float32Array(count);
    this.homeY = new Float32Array(count);
    this.homeZ = new Float32Array(count);
    this.homeYaw = new Float32Array(count);

    this.state = new Uint8Array(count);
    this.stream = new Uint8Array(count);
    this.scale = new Float32Array(count);
    this.wingPhase = new Float32Array(count);
    this.wingFreq = new Float32Array(count);
    this.flightBlend = new Float32Array(count);
    this.flapAmp = new Float32Array(count);
    this.bankAngle = new Float32Array(count);
    this.idleSeed = new Float32Array(count);

    this.stateTimer = new Float32Array(count);
    this.triggerDelay = new Float32Array(count);
    this.alarmArmed = new Uint8Array(count);
    this.orbitAngle = new Float32Array(count);
    this.orbitRadius = new Float32Array(count);
    this.orbitAlt = new Float32Array(count);
    this.orbitSpeed = new Float32Array(count);
    this.glideCycle = new Float32Array(count);
    this.launchOriginX = new Float32Array(count);

    // Separate flat GPU instanced buffers (cleanly bound as InstancedBufferAttributes in Three.js!)
    this.bufPosScale = new Float32Array(count * 4);
    this.bufVelPhase = new Float32Array(count * 4);
    this.bufState    = new Float32Array(count * 4);

    // Spatial Rookery Burst Anchors along the island perimeter -> hold tension, then erupt HUGE waves!
    this.rookeries = [];

    // Rapid radial grove contagion shockwaves for cascading hillside bursts
    this.maxPulses = 56;
    this.pulseX = new Float32Array(this.maxPulses);
    this.pulseZ = new Float32Array(this.maxPulses);
    this.pulseRad = new Float32Array(this.maxPulses);
    this.pulseLife = new Float32Array(this.maxPulses);
    this.pulseCursor = 0;

    this.perchedCount = 0;
    this.airborneCount = 0;
    this.launchingIntensity = 0;
    this.nearbyFlockIntensity = 0;

    this._buildInitialLayout();
    this._buildRookeryAnchors();
    this.reset();
  }

  _buildInitialLayout() {
    const rand = mulberry32(this.seed);
    const n = this.count;

    // Strongly favor boat-facing southern & coastal-facing tree crowns so every passing hill looks snow-blanketed!
    const weightedTrees = [];
    for (const p of this.treePerches) {
      const southBias = smoothstep(-65, 40, p.z) * 2.1 + 0.35;
      const copies = Math.max(1, Math.round(southBias * 2.2));
      for (let c = 0; c < copies; c++) weightedTrees.push(p);
    }

    const scoutCount = 60; // ~0.9% serene high scouts; ~99.1% (~6,440!) rest calmly across the hills!
    const boulderCount = Math.min(480, this.boulderPerches.length * 6);
    const meadowCount = Math.min(920, this.meadowPerches.length * 3);

    for (let i = 0; i < n; i++) {
      this.scale[i] = 1.02 + rand() * 0.44;
      this.idleSeed[i] = rand();
      this.wingPhase[i] = rand() * Math.PI * 2;
      this.wingFreq[i] = 2.35 + rand() * 0.65;
      this.glideCycle[i] = rand() * 14.0;

      const rs = rand();
      if (rs < 0.32) this.stream[i] = STREAM_HERO_FLYBY;
      else if (rs < 0.84) this.stream[i] = STREAM_THERMAL;
      else this.stream[i] = STREAM_SEA_GLIDER;

      this.orbitAngle[i] = rand() * Math.PI * 2;
      this.orbitRadius[i] = this.stream[i] === STREAM_SEA_GLIDER ? (90 + rand() * 135) : (64 + rand() * 155);
      // Multi-layered soaring thermals sweeping majestically above the 96m rolling hills!
      this.orbitAlt[i] = this.stream[i] === STREAM_SEA_GLIDER ? (6.5 + rand() * 20.0) : (44.0 + rand() * 88.0);
      this.orbitSpeed[i] = (0.11 + rand() * 0.11) * (rand() < 0.82 ? 1.0 : -1.0);

      if (i < scoutCount) {
        this.homeX[i] = 99999; // Sentinel: starts airborne
        this.homeY[i] = 36 + rand() * 38;
        this.homeZ[i] = 0;
        this.homeYaw[i] = rand() * Math.PI * 2;
      } else if (i < scoutCount + boulderCount && this.boulderPerches.length > 0) {
        const bp = this.boulderPerches[Math.floor(rand() * this.boulderPerches.length)];
        const ang = rand() * Math.PI * 2;
        const rad = rand() * (bp.radius || 0.85);
        this.homeX[i] = bp.x + Math.cos(ang) * rad;
        this.homeY[i] = bp.y;
        this.homeZ[i] = bp.z + Math.sin(ang) * rad;
        this.homeYaw[i] = (rand() - 0.5) * 1.4; // facing generally seaward (+Z)
      } else if (i < scoutCount + boulderCount + meadowCount && this.meadowPerches.length > 0) {
        // Dense resting colonies on open sunlit rolling grassy hill ridges!
        const mp = this.meadowPerches[Math.floor(rand() * this.meadowPerches.length)];
        const ang = rand() * Math.PI * 2;
        const rad = Math.pow(rand(), 0.7) * 4.4;
        const hx = mp.x + Math.cos(ang) * rad;
        const hz = mp.z + Math.sin(ang) * rad;
        this.homeX[i] = hx;
        this.homeY[i] = evaluateIslandHeight(hx, hz) + 0.03;
        this.homeZ[i] = hz;
        this.homeYaw[i] = rand() * Math.PI * 2;
      } else if (weightedTrees.length > 0) {
        // Clustered densely in snowy white rookeries atop all wooded rolling-hill groves!
        const tp = weightedTrees[Math.floor(rand() * weightedTrees.length)];
        const ang = rand() * Math.PI * 2;
        const rad = Math.pow(rand(), 0.62) * 2.3;
        this.homeX[i] = tp.x + Math.cos(ang) * rad;
        this.homeY[i] = tp.y + (rand() - 0.32) * 0.48;
        this.homeZ[i] = tp.z + Math.sin(ang) * rad;
        this.homeYaw[i] = rand() * Math.PI * 2;
      } else {
        this.homeX[i] = (rand() - 0.5) * 180;
        this.homeZ[i] = (rand() - 0.5) * 80;
        this.homeY[i] = Math.max(4.0, evaluateIslandHeight(this.homeX[i], this.homeZ[i]) + 1.0);
        this.homeYaw[i] = rand() * Math.PI * 2;
      }
    }
  }

  // Pre-build 18 coastal hillside rookery trigger centers around the island!
  // Each rookery stays calm until the boat glides right into its flank, then ERUPTS 350-650 birds together!
  _buildRookeryAnchors() {
    const coords = [
      // South-facing main voyage theater (west -> east across all 5 rolling hills!)
      [-235,  32, 74],
      [-180,  42, 76],
      [-128,  26, 78],
      [ -76,  38, 76],
      [ -22,  32, 78],
      [  34,  24, 78],
      [  92,  36, 78],
      [ 152,  34, 78],
      [ 212,  26, 76],
      [ 268,  10, 72],
      // Upper hillside crests & valleys (triggered slightly after lower flank for rolling 2nd wave!)
      [-165, -24, 82],
      [ -84, -36, 84],
      [  -8, -30, 84],
      [  86, -34, 84],
      [ 172, -26, 82],
      // Northern flanks for full 360-degree voyage loop!
      [ 140, -92, 86],
      [   0,-105, 88],
      [-135, -92, 86]
    ];
    this.rookeries = coords.map(([x, z, burstRad]) => ({
      x, z, burstRad, triggered: false
    }));
  }

  reset() {
    const rand = mulberry32(this.seed + 53);
    this.pulseLife.fill(0);
    this.launchingIntensity = 0;
    this.nearbyFlockIntensity = 0;
    for (const rk of this.rookeries) rk.triggered = false;

    for (let i = 0; i < this.count; i++) {
      this.alarmArmed[i] = 0;
      this.triggerDelay[i] = 0;
      this.stateTimer[i] = 0;
      this.bankAngle[i] = 0;

      if (this.homeX[i] > 50000) {
        const ang = this.orbitAngle[i];
        const rad = 55 + rand() * 125;
        this.px[i] = Math.cos(ang) * rad + 20;
        this.pz[i] = Math.sin(ang) * rad * 0.55 - 12;
        this.py[i] = 36 + rand() * 34;
        const spd = 11.5 + rand() * 3.0;
        this.vx[i] = -Math.sin(ang) * spd;
        this.vy[i] = (rand() - 0.5) * 0.6;
        this.vz[i] = Math.cos(ang) * spd;
        this.state[i] = STATE_SOARING;
        this.flightBlend[i] = 1.0;
        this.flapAmp[i] = 0.72;
        this.launchOriginX[i] = 0;
      } else {
        this.px[i] = this.homeX[i];
        this.py[i] = this.homeY[i];
        this.pz[i] = this.homeZ[i];
        const yaw = this.homeYaw[i];
        this.vx[i] = Math.sin(yaw);
        this.vy[i] = 0.0;
        this.vz[i] = Math.cos(yaw);
        this.state[i] = STATE_PERCHED;
        this.flightBlend[i] = 0.0;
        this.flapAmp[i] = 0.0;
        this.launchOriginX[i] = this.homeX[i];
      }
    }
    this._packBuffers();
  }

  _emitLocalPulse(x, z, radius = 26.0) {
    const idx = this.pulseCursor;
    this.pulseCursor = (this.pulseCursor + 1) % this.maxPulses;
    this.pulseX[idx] = x;
    this.pulseZ[idx] = z;
    this.pulseRad[idx] = radius;
    this.pulseLife[idx] = 1.0;
  }

  // Trigger a dramatic synchronized hillside rookery eruption (cascading white wave from epicenter!)
  _triggerRookeryBurst(cx, cz, burstRad, waveSpeed = 0.0082) {
    const r2 = burstRad * burstRad;
    this._emitLocalPulse(cx, cz, burstRad * 0.72);
    for (let i = 0; i < this.count; i++) {
      if (this.state[i] !== STATE_PERCHED || this.alarmArmed[i]) continue;
      const dx = this.px[i] - cx;
      const dz = this.pz[i] - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r2) {
        const d = Math.sqrt(d2);
        // Tight outward-rippling shockwave: hundreds snap open & lift off in a 0.02s–0.65s white wall!
        this.alarmArmed[i] = 1;
        this.triggerDelay[i] = clamp(d * waveSpeed, 0.02, 0.62) + this.idleSeed[i] * 0.16;
      }
    }
  }

  // Boat horn / acoustic splash: MASSIVE sweeping eruption across the nearest hillsides + overhead swoop!
  triggerHornWave(boatX, boatZ, boatFwdX, boatFwdZ) {
    const centerX = boatX + boatFwdX * 36.0;
    const centerZ = boatZ + boatFwdZ * 24.0 - 42.0;
    this._emitLocalPulse(centerX, centerZ, 88.0);
    this._emitLocalPulse(centerX + boatFwdX * 55.0, centerZ - 25.0, 74.0);

    for (let i = 0; i < this.count; i++) {
      if (this.state[i] === STATE_PERCHED && !this.alarmArmed[i]) {
        const dist = Math.hypot(this.px[i] - centerX, this.pz[i] - centerZ);
        if (dist < 225.0) {
          this.alarmArmed[i] = 1;
          // Fast rolling acoustic shockwave: 800-1400 birds explode upward in under 1 second!
          this.triggerDelay[i] = clamp(dist * 0.0042, 0.015, 0.85) + this.idleSeed[i] * 0.18;
        }
      } else if (this.state[i] === STATE_SOARING && this.idleSeed[i] < 0.34) {
        this.stream[i] = STREAM_HERO_FLYBY;
        this.stateTimer[i] = 0.0;
      }
    }
  }

  update(dt, time, voyageTime, boatPos, boatFwd, boatSpeed, camPos, onFeatherSpawn) {
    const clampedDt = Math.min(dt, 0.05);
    const bx = boatPos.x, bz = boatPos.z;
    const bfx = boatFwd.x, bfz = boatFwd.z;
    const cxCam = camPos ? camPos.x : bx;
    const cyCam = camPos ? camPos.y : boatPos.y + 1.8;
    const czCam = camPos ? camPos.z : bz;

    // Acoustic bow pressure zone: brief calm approach -> sudden cascading rookery detonations!
    const approachCalm = smoothstep(1.8, 3.2, voyageTime);
    const movingFactor = smoothstep(0.30, 3.2, boatSpeed) * approachCalm;

    const bowWaveX = bx + bfx * 38.0;
    const bowWaveZ = bz + bfz * 38.0 - 52.0;

    // 1) Check Hillside Rookery Triggers -> SUDDEN MASS ERUPTIONS ("突然起飞一大片")!
    if (movingFactor > 0.25) {
      for (let r = 0; r < this.rookeries.length; r++) {
        const rk = this.rookeries[r];
        if (rk.triggered) continue;
        const dR = Math.hypot(rk.x - bowWaveX, rk.z - bowWaveZ);
        if (dR < 118.0) {
          rk.triggered = true;
          this._triggerRookeryBurst(rk.x, rk.z, rk.burstRad, 0.0076);
        }
      }
    }

    // Secondary tight direct bow flush for any remaining stragglers right alongside the boat
    const localStartleRadius = 98.0;
    const localStartleR2 = localStartleRadius * localStartleRadius;
    const maxContagionDistFromBoat = 215.0;
    const maxContagionDist2 = maxContagionDistFromBoat * maxContagionDistFromBoat;

    for (let p = 0; p < this.maxPulses; p++) {
      if (this.pulseLife[p] > 0) {
        this.pulseLife[p] = Math.max(0, this.pulseLife[p] - clampedDt * 1.45);
      }
    }

    let perched = 0;
    let launchingNow = 0;
    let nearBoatCount = 0;
    let takeoffsThisFrame = 0;

    for (let i = 0; i < this.count; i++) {
      const st = this.state[i];
      const seed = this.idleSeed[i];

      if (st === STATE_PERCHED) {
        perched++;

        if (this.alarmArmed[i]) {
          this.triggerDelay[i] -= clampedDt;
          if (this.triggerDelay[i] <= 0) {
            this.state[i] = STATE_PRE_LAUNCH;
            this.stateTimer[i] = 0.08 + seed * 0.14;
          }
          continue;
        }

        if (movingFactor <= 0.01) continue;

        // Fast reject: birds on distant hills stay 100% peaceful & snow-still until the boat arrives!
        const dxBoat = this.px[i] - bx;
        const dzBoat = this.pz[i] - bz;
        const distBoat2 = dxBoat * dxBoat + dzBoat * dzBoat;
        if (distBoat2 > maxContagionDist2) continue;

        // Direct close-range startle (holds off far away so rookery bursts feel sudden & explosive!)
        const dxW = this.px[i] - bowWaveX;
        const dzW = this.pz[i] - bowWaveZ;
        const d2W = dxW * dxW + dzW * dzW;
        if (d2W < localStartleR2) {
          const dW = Math.sqrt(d2W);
          const prob = smoothstep(localStartleRadius, 36.0, dW) * movingFactor;
          if (Math.sin(time * 11.3 + i * 1.618) * 0.5 + 0.5 < prob * clampedDt * 8.5) {
            this.alarmArmed[i] = 1;
            this.triggerDelay[i] = 0.02 + seed * 0.22;
            continue;
          }
        }

        // Energetic local grove contagion shockwave -> ripples rapidly through neighboring treetops!
        for (let p = 0; p < this.maxPulses; p++) {
          if (this.pulseLife[p] <= 0.12) continue;
          const dxP = this.px[i] - this.pulseX[p];
          const dzP = this.pz[i] - this.pulseZ[p];
          const rP = this.pulseRad[p];
          if (dxP * dxP + dzP * dzP < rP * rP) {
            if (Math.sin(i * 12.9898 + time * 7.3) * 0.5 + 0.5 < 0.92 * clampedDt * 7.2) {
              this.alarmArmed[i] = 1;
              this.triggerDelay[i] = 0.04 + seed * 0.30;
              break;
            }
          }
        }
        continue;
      }

      if (st === STATE_PRE_LAUNCH) {
        launchingNow++;
        this.stateTimer[i] -= clampedDt;
        this.flightBlend[i] = clamp(this.flightBlend[i] + clampedDt * 2.4, 0.0, 0.36);
        this.flapAmp[i] = 0.85;
        this.wingPhase[i] += clampedDt * this.wingFreq[i] * 10.5;

        if (this.stateTimer[i] <= 0) {
          this.state[i] = STATE_LAUNCHING;
          this.stateTimer[i] = 1.45 + seed * 1.05;
          this.launchOriginX[i] = this.px[i];
          takeoffsThisFrame++;

          if (takeoffsThisFrame <= 14 && (i % 5 === 0)) {
            this._emitLocalPulse(this.px[i], this.pz[i], 32.0);
          }

          // Explosive hillside lift-off! Huge billowing white wall erupting upward & fanning out!
          const role = this.stream[i];
          let dirX, dirZ;
          if (role === STREAM_HERO_FLYBY) {
            // Burst out of the grove & sweep dramatically across & over the boat bow!
            dirX = (bx + bfx * 32.0 - this.px[i]) + (seed - 0.5) * 38.0;
            dirZ = (bz + bfz * 32.0 - this.pz[i]) + ((i % 11) - 5) * 4.2;
          } else if (role === STREAM_SEA_GLIDER) {
            // Peel seaward in gleaming white ribbons over the turquoise bay
            dirX = bfx * 26.0 + (seed - 0.5) * 44.0;
            dirZ = 42.0 + seed * 26.0;
          } else {
            // Surge powerfully upward & fan majestically across the sunlit hill ridge!
            const ang = -0.35 + (seed - 0.5) * 1.85;
            dirX = Math.cos(ang);
            dirZ = Math.sin(ang);
          }
          const dLen = Math.hypot(dirX, dirZ) || 1.0;
          const spd = 7.8 + seed * 4.4;
          this.vx[i] = (dirX / dLen) * spd;
          this.vy[i] = 7.4 + seed * 4.8; // Explosive upward surge off the treetops!
          this.vz[i] = (dirZ / dLen) * spd;

          if (onFeatherSpawn && (i % 9 === 0) && takeoffsThisFrame <= 18) {
            onFeatherSpawn(
              this.px[i], this.py[i] + 1.0, this.pz[i],
              this.vx[i] * 0.16, 1.0 + seed * 0.7, this.vz[i] * 0.16
            );
          }
        }
        continue;
      }

      // --- FULL 3D FLIGHT KINEMATICS (LAUNCHING & SOARING) ---
      let px = this.px[i], py = this.py[i], pz = this.pz[i];
      let vx = this.vx[i], vy = this.vy[i], vz = this.vz[i];
      const role = this.stream[i];
      this.stateTimer[i] += clampedDt;

      if (st === STATE_LAUNCHING) {
        launchingNow++;
        this.flightBlend[i] = clamp(this.flightBlend[i] + clampedDt * 2.8, 0.0, 1.0);
        this.flapAmp[i] = lerp(this.flapAmp[i], 1.50, clampedDt * 5.2);
        this.wingPhase[i] += clampedDt * this.wingFreq[i] * 9.6;

        const climb = role === STREAM_HERO_FLYBY ? 2.2 : 4.2;
        vy += (climb - vy * 0.32) * clampedDt;
        const hSpd = Math.hypot(vx, vz) || 1.0;
        const desiredH = 14.0 + seed * 4.0;
        vx += (vx / hSpd) * (desiredH - hSpd) * clampedDt * 1.65;
        vz += (vz / hSpd) * (desiredH - hSpd) * clampedDt * 1.65;

        if (this.stateTimer[i] > 2.0 + seed * 0.85) {
          this.state[i] = STATE_SOARING;
          this.stateTimer[i] = 0.0;
        }
      } else {
        this.flightBlend[i] = clamp(this.flightBlend[i] + clampedDt * 2.5, 0.0, 1.0);

        let tx, ty, tz;
        if (role === STREAM_HERO_FLYBY && this.stateTimer[i] < 13.0) {
          const pFrac = this.stateTimer[i] / 13.0;
          if (pFrac < 0.50) {
            // Sweeping low-altitude cinema ribbons right over the wooden boat prow & sea!
            const lat = (seed - 0.5) * 52.0;
            const fwd = 18.0 + ((i % 13) - 6) * 4.2;
            tx = bx + bfx * fwd - bfz * lat;
            tz = bz + bfz * fwd + bfx * lat;
            ty = 9.0 + seed * 16.0 + Math.sin(time * 0.8 + i) * 2.2;
          } else {
            // Climb grandly into the sweeping golden sky above the rolling hills!
            const ang = this.orbitAngle[i] + time * 0.18;
            tx = lerp(this.launchOriginX[i], bx, 0.55) + Math.cos(ang) * 100.0;
            tz = Math.sin(ang) * 65.0 + 4.0;
            ty = 36.0 + seed * 44.0;
          }
        } else {
          // Cohesive swirling white rivers gently following the hills & boat theater!
          const band = (i % 7) * 0.897;
          const a = this.orbitAngle[i] + time * this.orbitSpeed[i] + Math.sin(time * 0.22 + band) * 0.44;
          const rWave = this.orbitRadius[i] + Math.sin(a * 2.0 + time * 0.4 + band) * 24.0;

          const centerX = lerp(this.launchOriginX[i], bx + 20.0, 0.44);
          const centerZ = role === STREAM_SEA_GLIDER ? 44.0 : 2.0;

          tx = centerX + Math.cos(a) * rWave;
          tz = centerZ + Math.sin(a) * rWave * 0.62;
          ty = this.orbitAlt[i] + Math.sin(a * 1.5 + time * 0.5 + seed * 6.28) * 11.5;
        }

        const curlX = Math.sin(pz * 0.028 + time * 0.5 + (i % 7) * 0.35) * 4.4;
        const curlY = Math.cos(px * 0.022 - pz * 0.022 + time * 0.45) * 1.9;
        const curlZ = Math.cos(px * 0.026 - time * 0.48 + (i % 5) * 0.4) * 4.4;

        const toX = tx - px + curlX;
        const toY = ty - py + curlY;
        const toZ = tz - pz + curlZ;
        const toLen = Math.hypot(toX, toY, toZ) || 1.0;

        const cruise = (role === STREAM_HERO_FLYBY ? 15.2 : 12.8) + seed * 3.6;
        const desVx = (toX / toLen) * cruise;
        const desVy = clamp(toY * 0.38, -4.5, 5.5);
        const desVz = (toZ / toLen) * cruise;

        const steer = (role === STREAM_HERO_FLYBY ? 1.55 : 1.0) * clampedDt;
        const oldVx = vx, oldVz = vz;
        vx = lerp(vx, desVx, steer);
        vy = lerp(vy, desVy, steer * 1.25);
        vz = lerp(vz, desVz, steer);

        const curS = Math.hypot(vx, vy, vz) || 1.0;
        const fix = clamp(curS, 9.8, 19.2) / curS;
        vx *= fix; vy *= fix; vz *= fix;

        const crossTurn = (oldVx * vz - oldVz * vx) / (curS * curS + 0.01);
        this.bankAngle[i] = lerp(this.bankAngle[i], clamp(crossTurn * 16.0, -0.78, 0.78), clampedDt * 3.8);

        this.glideCycle[i] += clampedDt;
        const gWave = Math.sin(this.glideCycle[i] * 0.62 + seed * 12.0);
        const gliding = (vy < 0.15 && gWave > 0.38 && py > 10.0);
        const desFlap = vy > 1.2 ? 1.25 : (gliding ? 0.09 : 0.90);
        this.flapAmp[i] = lerp(this.flapAmp[i], desFlap, clampedDt * 2.8);
        this.wingPhase[i] += clampedDt * this.wingFreq[i] * 6.283185 * (gliding ? 0.24 : (vy > 1.2 ? 1.18 : 1.0));
      }

      px += vx * clampedDt;
      py += vy * clampedDt;
      pz += vz * clampedDt;

      // Smooth Camera Lens Avoidance Bubble (radius 7.5m): dramatic overhead close-ups, ZERO white-out lens hits!
      const dcX = px - cxCam;
      const dcY = py - cyCam;
      const dcZ = pz - czCam;
      const dc2 = dcX * dcX + dcY * dcY + dcZ * dcZ;
      if (dc2 < 56.25) { // 7.5m^2
        const dc = Math.sqrt(dc2) || 0.01;
        const push = (7.5 - dc) * 0.45;
        const inv = 1.0 / dc;
        px += dcX * inv * push;
        py += Math.max(0.35, dcY * inv) * push + 0.18;
        pz += dcZ * inv * push;
        vy = Math.max(vy, 2.2);
      }

      // Ground & ocean surface clearance across the entire 600m towering rolling island
      let floorY = 2.4 + seed * 1.4;
      if (px > -330 && px < 340 && pz > -200 && pz < 130) {
        const th = evaluateIslandHeight(px, pz);
        if (th > -1.0) floorY = Math.max(floorY, th + 7.5);
      }
      if (py < floorY) {
        py = lerp(py, floorY, clampedDt * 5.0);
        if (vy < 1.2) vy += 6.5 * clampedDt;
      }

      this.px[i] = px; this.py[i] = py; this.pz[i] = pz;
      this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;

      const dBX = px - bx, dBZ = pz - bz;
      const dB2 = dBX * dBX + dBZ * dBZ;
      if (dB2 < 2800.0 && py < 45.0) {
        nearBoatCount++;
        if (onFeatherSpawn && dB2 < 950.0 && (i % 17 === 0) && Math.sin(time * 3.1 + i) > 0.996) {
          onFeatherSpawn(px, py - 0.2, pz, vx * 0.12, -0.35, vz * 0.12);
        }
      }
    }

    this.perchedCount = perched;
    this.airborneCount = this.count - perched;

    const targetLaunch = clamp(launchingNow / 340.0 + takeoffsThisFrame * 0.06, 0.0, 1.0);
    const targetNearby = clamp(nearBoatCount / 220.0, 0.0, 1.0);
    this.launchingIntensity = lerp(this.launchingIntensity, targetLaunch, clampedDt * 3.6);
    this.nearbyFlockIntensity = lerp(this.nearbyFlockIntensity, targetNearby, clampedDt * 2.5);

    this._packBuffers();
  }

  _packBuffers() {
    const n = this.count;
    const pBuf = this.bufPosScale;
    const vBuf = this.bufVelPhase;
    const sBuf = this.bufState;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      pBuf[o] = this.px[i]; pBuf[o + 1] = this.py[i]; pBuf[o + 2] = this.pz[i]; pBuf[o + 3] = this.scale[i];
      vBuf[o] = this.vx[i]; vBuf[o + 1] = this.vy[i]; vBuf[o + 2] = this.vz[i]; vBuf[o + 3] = this.wingPhase[i];
      sBuf[o] = this.flightBlend[i]; sBuf[o + 1] = this.flapAmp[i]; sBuf[o + 2] = this.bankAngle[i]; sBuf[o + 3] = this.idleSeed[i];
    }
  }
}
