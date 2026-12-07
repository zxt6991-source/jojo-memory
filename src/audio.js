// Pure Web Audio API Procedural Cinema Soundscape (zero external assets!)
// Synthesizes ocean swells, wooden bow lapping water, island breeze,
// dynamic chorus of hundreds of beating egret wings, subtle egret calls, and warm harmonic pad.

export class CoastalAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;
    this.wingGain = null;
    this.wingFilter = null;
    this.breezeGain = null;
    this.padGain = null;
    this.callCooldown = 0;
  }

  toggle() {
    if (!this.ctx) {
      this._init();
    }
    this.enabled = !this.enabled;
    if (this.ctx.state === 'suspended' && this.enabled) {
      this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.enabled ? 0.72 : 0.0, now, 0.35);
    return this.enabled;
  }

  _createNoiseBuffer(seconds = 4.0, pink = true) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buffer = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        if (pink) {
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
        } else {
          data[i] = white * 0.25;
        }
      }
    }
    return buffer;
  }

  _init() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0;
    this.masterGain.connect(this.ctx.destination);

    const pinkBuf = this._createNoiseBuffer(5.0, true);
    const whiteBuf = this._createNoiseBuffer(3.0, false);

    // 1. Deep coastal ocean swell & lapping bow water
    const oceanSrc = this.ctx.createBufferSource();
    oceanSrc.buffer = pinkBuf;
    oceanSrc.loop = true;

    const oceanFilter = this.ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 340;
    oceanFilter.Q.value = 0.7;

    const oceanGain = this.ctx.createGain();
    oceanGain.gain.value = 0.42;

    // Gentle wave modulation LFO
    const swellLfo = this.ctx.createOscillator();
    swellLfo.frequency.value = 0.14;
    const swellDepth = this.ctx.createGain();
    swellDepth.gain.value = 155;
    swellLfo.connect(swellDepth);
    swellDepth.connect(oceanFilter.frequency);
    swellLfo.start();

    oceanSrc.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(this.masterGain);
    oceanSrc.start();

    // 2. Soft island breeze rustling canopy leaves
    const breezeSrc = this.ctx.createBufferSource();
    breezeSrc.buffer = pinkBuf;
    breezeSrc.loop = true;

    const breezeFilter = this.ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 780;
    breezeFilter.Q.value = 1.4;

    this.breezeGain = this.ctx.createGain();
    this.breezeGain.gain.value = 0.12;

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(this.breezeGain);
    this.breezeGain.connect(this.masterGain);
    breezeSrc.start();

    // 3. Dynamic Chorus of Hundreds of Beating Egret Wings ("whuff-whuff" surge!)
    const wingSrc = this.ctx.createBufferSource();
    wingSrc.buffer = whiteBuf;
    wingSrc.loop = true;

    this.wingFilter = this.ctx.createBiquadFilter();
    this.wingFilter.type = 'bandpass';
    this.wingFilter.frequency.value = 420;
    this.wingFilter.Q.value = 0.9;

    // Dual flutter LFOs simulating layered out-of-phase rhythmic wingbeats!
    const flutterLfo1 = this.ctx.createOscillator();
    flutterLfo1.frequency.value = 5.4;
    const flutterDepth1 = this.ctx.createGain();
    flutterDepth1.gain.value = 180;
    flutterLfo1.connect(flutterDepth1);
    flutterDepth1.connect(this.wingFilter.frequency);
    flutterLfo1.start();

    const flutterGainMod = this.ctx.createGain();
    flutterGainMod.gain.value = 0.72;
    const flutterAmpLfo = this.ctx.createOscillator();
    flutterAmpLfo.frequency.value = 3.2;
    const flutterAmpDepth = this.ctx.createGain();
    flutterAmpDepth.gain.value = 0.28;
    flutterAmpLfo.connect(flutterAmpDepth);
    flutterAmpDepth.connect(flutterGainMod.gain);
    flutterAmpLfo.start();

    this.wingGain = this.ctx.createGain();
    this.wingGain.gain.value = 0.0;

    wingSrc.connect(this.wingFilter);
    this.wingFilter.connect(flutterGainMod);
    flutterGainMod.connect(this.wingGain);
    this.wingGain.connect(this.masterGain);
    wingSrc.start();

    // 4. Ethereal Poetic Cinema Harmonic Pad (D major 9th — whisper quiet, swells during takeoff!)
    this.padGain = this.ctx.createGain();
    this.padGain.gain.value = 0.035;
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 620;
    this.padGain.connect(padFilter);
    padFilter.connect(this.masterGain);

    const freqs = [146.83, 220.0, 293.66, 369.99, 440.0, 659.25];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = idx < 2 ? 0.14 : 0.06;
      osc.connect(g);
      g.connect(this.padGain);
      osc.start();
    });
  }

  // Synthesize a single airy distant coastal egret/heron call
  _playEgretCall(pan = 0, distanceFade = 1.0) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const dur = 0.24 + Math.random() * 0.14;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const baseFreq = 720 + Math.random() * 260;
    osc.frequency.setValueAtTime(baseFreq * 1.12, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.78, now + dur);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1450 + Math.random() * 450, now);
    formant.Q.value = 3.2;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.042 * distanceFade, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));

    osc.connect(formant);
    formant.connect(env);
    env.connect(panner);
    panner.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // Gentle wooden hull splash / horn impulse when player triggers a wave
  playWaveTrigger() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.55);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  update(dt, launchingIntensity, nearbyFlockIntensity, airborneFraction) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;

    // Wingbeat chorus swells dramatically when hundreds of birds erupt & sweep past the boat!
    const wingLevel = Math.min(0.62, launchingIntensity * 0.42 + nearbyFlockIntensity * 0.34);
    this.wingGain.gain.setTargetAtTime(wingLevel, now, 0.16);
    this.wingFilter.frequency.setTargetAtTime(340 + launchingIntensity * 320 + nearbyFlockIntensity * 180, now, 0.2);

    // Cinema harmonic pad gently blooms as the sky fills with white egrets!
    const padLevel = 0.028 + airborneFraction * 0.068 + launchingIntensity * 0.04;
    this.padGain.gain.setTargetAtTime(padLevel, now, 0.6);

    // Occasional distant coastal egret calls during active takeoffs
    this.callCooldown -= dt;
    if (this.callCooldown <= 0 && (launchingIntensity > 0.12 || nearbyFlockIntensity > 0.25)) {
      this._playEgretCall((Math.random() - 0.5) * 1.4, 0.5 + 0.5 * Math.max(launchingIntensity, nearbyFlockIntensity));
      this.callCooldown = 0.55 + Math.random() * 1.65;
    }
  }
}
