// Entry point: wires Three.js PBR EgretIslandEngine with cinema HUD, throttle control & shortcuts
import { EgretIslandEngine } from './engine.js';

const canvas = document.getElementById('gl-canvas');
const errorBanner = document.getElementById('error-banner');
const statPerched = document.getElementById('stat-perched');
const statAirborne = document.getElementById('stat-airborne');
const statFps = document.getElementById('stat-fps');
const hintToast = document.getElementById('hint-toast');

let engine = null;

async function boot() {
  try {
    engine = new EgretIslandEngine(canvas);
    await engine.init();
    window.__EGRET_APP__ = engine;
  } catch (err) {
    console.error(err);
    errorBanner.textContent = err.message || String(err);
    errorBanner.classList.remove('hidden');
    return;
  }

  window.addEventListener('resize', () => {
    engine.resize(window.innerWidth, window.innerHeight);
  });

  // Pointer drag look / orbit
  let dragging = false;
  let lastX = 0, lastY = 0;
  let hintDismissed = false;

  function dismissHint() {
    if (!hintDismissed) {
      hintDismissed = true;
      hintToast.classList.add('fade-out');
    }
  }
  setTimeout(dismissHint, 11000);

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    dismissHint();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    engine.onPointerDrag(dx, dy);
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    engine.onWheel(e.deltaY);
    dismissHint();
  }, { passive: false });

  canvas.addEventListener('dblclick', () => {
    engine.targetLookYaw = 0;
    engine.targetLookPitch = 0;
    engine.targetFovDeg = 40;
  });

  // Presets
  const presetBtns = Array.from(document.querySelectorAll('[data-preset]'));
  function activatePreset(key) {
    engine.setLightingPreset(key);
    presetBtns.forEach(b => b.classList.toggle('active', b.dataset.preset === key));
  }
  presetBtns.forEach(btn => btn.addEventListener('click', () => activatePreset(btn.dataset.preset)));

  // Cameras
  const camBtns = Array.from(document.querySelectorAll('[data-cam]'));
  function activateCam(mode) {
    engine.setCameraMode(mode);
    camBtns.forEach(b => b.classList.toggle('active', b.dataset.cam === mode));
  }
  camBtns.forEach(btn => btn.addEventListener('click', () => activateCam(btn.dataset.cam)));

  // Throttle control: 停船观鹭 (0) -> 巡航 1× (1.0) -> 加速 1.7× (1.7)
  const btnThrottle = document.getElementById('btn-throttle');
  const throttleSteps = [
    { val: 1.0, label: '巡航 1×' },
    { val: 1.7, label: '加速 1.7×' },
    { val: 0.0, label: '停船观鹭' }
  ];
  let throttleIdx = 0;
  function applyThrottleIdx(idx) {
    throttleIdx = (idx + throttleSteps.length) % throttleSteps.length;
    const st = throttleSteps[throttleIdx];
    engine.setThrottle(st.val);
    btnThrottle.textContent = st.label;
    btnThrottle.classList.toggle('active', st.val > 0);
  }
  btnThrottle.addEventListener('click', () => applyThrottleIdx(throttleIdx + 1));

  // Actions
  const btnWave = document.getElementById('btn-wave');
  const btnReplay = document.getElementById('btn-replay');
  const btnBars = document.getElementById('btn-cinema-bars');
  const btnAudio = document.getElementById('btn-audio');

  btnWave.addEventListener('click', () => engine.triggerEgretWave());
  btnReplay.addEventListener('click', () => {
    engine.replayVoyage();
    applyThrottleIdx(0);
  });
  btnBars.addEventListener('click', () => {
    const on = document.body.classList.toggle('cinemascope');
    btnBars.classList.toggle('active', on);
  });
  btnAudio.addEventListener('click', () => {
    const on = engine.toggleAudio();
    btnAudio.textContent = on ? '音效开' : '音效关';
    btnAudio.classList.toggle('active', on);
  });

  // Keyboard shortcuts
  const presetOrder = ['golden', 'azure', 'dawn', 'bluehour'];
  const camOrder = ['boat', 'cinema', 'orbit'];
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space') {
      e.preventDefault();
      engine.triggerEgretWave();
    } else if (e.key === 'w' || e.key === 'W') {
      engine.setThrottle(Math.min(1.8, engine.throttle + 0.5));
      btnThrottle.textContent = engine.throttle <= 0.05 ? '停船观鹭' : `航速 ${engine.throttle.toFixed(1)}×`;
      btnThrottle.classList.toggle('active', engine.throttle > 0.05);
    } else if (e.key === 's' || e.key === 'S') {
      engine.setThrottle(Math.max(0.0, engine.throttle - 0.5));
      btnThrottle.textContent = engine.throttle <= 0.05 ? '停船观鹭' : `航速 ${engine.throttle.toFixed(1)}×`;
      btnThrottle.classList.toggle('active', engine.throttle > 0.05);
    } else if (e.key === 'r' || e.key === 'R') {
      engine.replayVoyage();
      applyThrottleIdx(0);
    } else if (e.key === 'h' || e.key === 'H') {
      document.body.classList.toggle('hud-hidden');
    } else if (e.key === 'c' || e.key === 'C') {
      const on = document.body.classList.toggle('cinemascope');
      btnBars.classList.toggle('active', on);
    } else if (e.key === 'm' || e.key === 'M') {
      const on = engine.toggleAudio();
      btnAudio.textContent = on ? '音效开' : '音效关';
      btnAudio.classList.toggle('active', on);
    } else if (e.key === 'v' || e.key === 'V') {
      const next = camOrder[(camOrder.indexOf(engine.cameraMode) + 1) % camOrder.length];
      activateCam(next);
    } else if (e.key >= '1' && e.key <= '4') {
      activatePreset(presetOrder[Number(e.key) - 1]);
    }
  });

  // Main render loop
  let prevTs = performance.now();
  let hudTimer = 0;

  function animate(ts) {
    requestAnimationFrame(animate);
    const dt = (ts - prevTs) * 0.001;
    prevTs = ts;

    engine.step(dt);

    hudTimer += dt;
    if (hudTimer >= 0.15) {
      hudTimer = 0;
      statPerched.textContent = engine.colony.perchedCount.toLocaleString();
      statAirborne.textContent = engine.colony.airborneCount.toLocaleString();
      statFps.textContent = String(engine.fps);
    }
  }
  requestAnimationFrame(animate);
}

boot();
