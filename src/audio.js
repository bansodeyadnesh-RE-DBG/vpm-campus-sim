const STORAGE_AUDIO_ENABLED_KEY = 'vpm_campus_audio_enabled_v1';
const STORAGE_AUDIO_VOL_KEY = 'vpm_campus_audio_vol_v1';
const STORAGE_MASTER_VOL_KEY = 'vpm_campus_master_vol_v1';
const STORAGE_AMBIENT_ENABLED_KEY = 'vpm_campus_ambient_enabled_v1';

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, val) {
  try {
    window.localStorage.setItem(key, val);
  } catch {
    // Ignore storage restriction errors
  }
}

function readNum(key, fallback) {
  const saved = safeGet(key);
  if (saved === null || saved === '') return fallback;
  const n = Number(saved);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

/**
 * Lightweight zero-asset procedural & spatial Web Audio engine.
 * Includes surface-aware footsteps, birds/breeze/crickets ambient loops,
 * cafe pour, sports whistle, UI clicks, reward chimes, and shutter click.
 */
export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let ambientGain = null;
  let noiseBuffer = null;
  let pinkNoiseBuffer = null;
  let breezeNode = null;
  let breezeFilter = null;
  let breezeSubGain = null;
  let creekMixGain = null;
  let droneMixGain = null;
  let rainMixGain = null;
  let rainFilter = null;
  let rainPatterGain = null;
  let rainPatterFilter = null;
  let rainIntensity = 0;
  let thunderBuffer = null;
  const ambientLoopNodes = [];
  let ambientTimer = null;
  let nightCreekTimer = null;
  let nightDroneTimer = null;
  let currentTimePreset = 'morning';

  let enabled = safeGet(STORAGE_AUDIO_ENABLED_KEY) !== '0';
  let ambientEnabled = safeGet(STORAGE_AMBIENT_ENABLED_KEY) !== '0';
  let masterVolume = readNum(STORAGE_MASTER_VOL_KEY, 0.85);
  let volume = readNum(STORAGE_AUDIO_VOL_KEY, 0.55);
  let lastStepAt = 0;

  function syncGains() {
    if (!ctx || !masterGain || !sfxGain || !ambientGain) return;
    const now = ctx.currentTime;
    masterGain.gain.setTargetAtTime(enabled ? masterVolume : 0, now, 0.04);
    sfxGain.gain.setTargetAtTime(enabled ? volume : 0, now, 0.03);
    ambientGain.gain.setTargetAtTime(enabled && ambientEnabled ? 0.36 : 0, now, 0.25);
  }

  function createNoiseBuffer(c) {
    const length = c.sampleRate * 2;
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.8;
    }
    return buffer;
  }

  function createPinkNoiseBuffer(c) {
    const length = c.sampleRate * 4;
    const buffer = c.createBuffer(2, length, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.065;
        b6 = w * 0.115926;
      }
    }
    return buffer;
  }

  function startAmbientLoop(c) {
    if (breezeNode) return;
    try {
      noiseBuffer = noiseBuffer || createNoiseBuffer(c);
      pinkNoiseBuffer = pinkNoiseBuffer || createPinkNoiseBuffer(c);

      const src = c.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      breezeFilter = c.createBiquadFilter();
      breezeFilter.type = 'bandpass';
      breezeFilter.frequency.value = 420;
      breezeFilter.Q.value = 0.7;

      breezeSubGain = c.createGain();
      breezeSubGain.gain.value = 0.14;

      src.connect(breezeFilter);
      breezeFilter.connect(breezeSubGain);
      breezeSubGain.connect(ambientGain);
      src.start();
      breezeNode = src;
      ambientLoopNodes.push(src);

      // --- #2 Thane Creek Night Waters (Voted Night Ambience) ---
      creekMixGain = c.createGain();
      creekMixGain.gain.value = 0.0001;
      creekMixGain.connect(ambientGain);

      // Filtered pink-noise Thane monsoon rain wash + crisp high-freq stone/leaf patter
      const rainSrc = c.createBufferSource();
      rainSrc.buffer = pinkNoiseBuffer;
      rainSrc.loop = true;
      rainFilter = c.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1050;
      rainFilter.Q.value = 0.45;
      rainMixGain = c.createGain();
      rainMixGain.gain.value = 0.0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainMixGain);
      rainMixGain.connect(ambientGain);
      rainSrc.start(0);
      ambientLoopNodes.push(rainSrc);

      const patterSrc = c.createBufferSource();
      patterSrc.buffer = pinkNoiseBuffer;
      patterSrc.loop = true;
      rainPatterFilter = c.createBiquadFilter();
      rainPatterFilter.type = 'highpass';
      rainPatterFilter.frequency.value = 2850;
      rainPatterGain = c.createGain();
      rainPatterGain.gain.value = 0.0;
      patterSrc.connect(rainPatterFilter);
      rainPatterFilter.connect(rainPatterGain);
      rainPatterGain.connect(ambientGain);
      patterSrc.start(0, 1.3);
      ambientLoopNodes.push(patterSrc);

      const cBed = c.createBufferSource();
      cBed.buffer = pinkNoiseBuffer;
      cBed.loop = true;
      const cLp = c.createBiquadFilter();
      cLp.type = 'lowpass';
      cLp.frequency.value = 460;
      const cBedG = c.createGain();
      cBedG.gain.value = 0.58;
      cBed.connect(cLp);
      cLp.connect(cBedG);
      cBedG.connect(creekMixGain);
      cBed.start();
      ambientLoopNodes.push(cBed);

      const cLap = c.createBufferSource();
      cLap.buffer = pinkNoiseBuffer;
      cLap.loop = true;
      const cBp = c.createBiquadFilter();
      cBp.type = 'bandpass';
      cBp.frequency.value = 880;
      cBp.Q.value = 0.7;
      const cLapG = c.createGain();
      cLapG.gain.value = 0.22;
      const cLfo = c.createOscillator();
      cLfo.frequency.value = 0.17;
      const cLfoG = c.createGain();
      cLfoG.gain.value = 0.16;
      cLfo.connect(cLfoG);
      cLfoG.connect(cLapG.gain);
      cLap.connect(cBp);
      cBp.connect(cLapG);
      cLapG.connect(creekMixGain);
      cLap.start();
      cLfo.start();
      ambientLoopNodes.push(cLap, cLfo);

      // --- #5 Abandoned Campus Sub-Drone (Voted Night Ambience) ---
      droneMixGain = c.createGain();
      droneMixGain.gain.value = 0.0001;
      droneMixGain.connect(ambientGain);

      const dLfo = c.createOscillator();
      dLfo.frequency.value = 0.09;
      dLfo.start();
      ambientLoopNodes.push(dLfo);

      const droneFreqs = [55.0, 58.27, 110.0, 164.8];
      droneFreqs.forEach((f, idx) => {
        const osc = c.createOscillator();
        osc.type = idx < 2 ? 'sawtooth' : 'sine';
        osc.frequency.value = f;
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = idx < 2 ? 155 : 420;
        const g = c.createGain();
        g.gain.value = idx < 2 ? 0.14 : 0.055;
        const lfoG = c.createGain();
        lfoG.gain.value = g.gain.value * 0.45;
        dLfo.connect(lfoG);
        lfoG.connect(g.gain);
        osc.connect(lp);
        lp.connect(g);
        g.connect(droneMixGain);
        osc.start();
        ambientLoopNodes.push(osc);
      });

      // Schedule gentle procedural birdsong (Morning/Midday/Golden)
      ambientTimer = setInterval(() => {
        if (!ctx || ctx.state !== 'running' || !enabled || !ambientEnabled || masterVolume <= 0.01) return;
        if (currentTimePreset === 'morning' || currentTimePreset === 'midday') {
          if (Math.random() < 0.62) playBirdChirp();
        } else if (currentTimePreset === 'golden') {
          if (Math.random() < 0.32) playBirdChirp(true);
        }
      }, 2400);

      // Night creek droplet plinks (subtle glassy shoreline shimmer)
      nightCreekTimer = setInterval(() => {
        if (!ctx || ctx.state !== 'running' || !enabled || !ambientEnabled || masterVolume <= 0.01) return;
        if (currentTimePreset !== 'evening' && currentTimePreset !== 'golden') return;
        if (currentTimePreset === 'golden' && Math.random() > 0.35) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        const f0 = 600 + Math.random() * 680;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.65, now + 0.08);
        og.gain.setValueAtTime(0.0001, now);
        og.gain.linearRampToValueAtTime(0.036, now + 0.01);
        og.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        if (typeof ctx.createStereoPanner === 'function') {
          const pan = ctx.createStereoPanner();
          pan.pan.value = Math.random() * 1.4 - 0.7;
          osc.connect(og);
          og.connect(pan);
          pan.connect(creekMixGain);
        } else {
          osc.connect(og);
          og.connect(creekMixGain);
        }
        osc.start(now);
        osc.stop(now + 0.16);
      }, 780);

      // Sparse cold metallic shimmer swell layered on Abandoned Campus Sub-Drone
      nightDroneTimer = setInterval(() => {
        if (!ctx || ctx.state !== 'running' || !enabled || !ambientEnabled || masterVolume <= 0.01) return;
        if (currentTimePreset !== 'evening') return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 520 + Math.random() * 240;
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.0001, now);
        og.gain.linearRampToValueAtTime(0.025, now + 1.2);
        og.gain.exponentialRampToValueAtTime(0.0001, now + 4.0);
        osc.connect(og);
        og.connect(droneMixGain);
        osc.start(now);
        osc.stop(now + 4.2);
      }, 5200);

      applyAmbientMood();
    } catch {
      // Ignore autoplay / restricted audio graph errors
    }
  }

  // Synthesized at 22050 Hz (half CPU/memory, zero audible loss on deep thunderclaps)
  function getSquallThunderBuffer(c) {
    if (thunderBuffer) return thunderBuffer;
    const sr = 22050;
    const dur = 6.9;
    const len = Math.floor(dur * sr);
    const buffer = c.createBuffer(2, len, sr);
    const outL = buffer.getChannelData(0);
    const outR = buffer.getChannelData(1);

    let s = 606 >>> 0;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const makePink = () => {
      const p = new Float32Array(len);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = rng() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.18;
        b6 = w * 0.115926;
      }
      return p;
    };
    const bp = (src, fcFn, q = 0.8) => {
      const out = new Float32Array(len);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b2 = 0, a1 = 0, a2 = 0;
      for (let i = 0; i < len; i++) {
        if ((i & 31) === 0) {
          const fc = Math.max(25, Math.min(12000, fcFn(i / sr)));
          const w0 = (2 * Math.PI * fc) / sr;
          const alpha = Math.sin(w0) / (2 * q);
          const a0 = 1 + alpha;
          b0 = alpha / a0;
          b2 = -alpha / a0;
          a1 = (-2 * Math.cos(w0)) / a0;
          a2 = (1 - alpha) / a0;
        }
        const x0 = src[i];
        const y0 = b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x0; y2 = y1; y1 = y0;
        out[i] = y0;
      }
      return out;
    };
    const lp = (src, fcFn) => {
      const out = new Float32Array(len);
      let y1 = 0, y2 = 0;
      for (let i = 0; i < len; i++) {
        const f = Math.min(0.45, Math.max(15, fcFn(i / sr)) / sr);
        const a = 1 - Math.exp(-2 * Math.PI * f);
        y1 += a * (src[i] - y1);
        y2 += a * (y1 - y2);
        out[i] = y2;
      }
      return out;
    };
    const pinkL = makePink();
    const pinkR = makePink();
    const crackL = bp(pinkL, (t) => 3400 * Math.exp(-t * 2.5) + 380, 0.8);
    const crackR = bp(pinkR, (t) => 3300 * Math.exp(-t * 2.5) + 360, 0.8);
    const roarL = lp(pinkL, (t) => 980 * Math.exp(-t * 0.35) + 85);
    const roarR = lp(pinkR, (t) => 940 * Math.exp(-t * 0.35) + 82);
    const ph1 = rng() * Math.PI * 2, ph2 = rng() * Math.PI * 2;
    const ph3 = rng() * Math.PI * 2, ph4 = rng() * Math.PI * 2;

    const addEnv = (dst, src, startSec, gain, atkSec, decSec, rateA, rateB, pA, pB) => {
      const st = Math.floor(startSec * sr);
      const atk = Math.max(1, Math.floor(atkSec * sr));
      const dec = Math.max(1, Math.floor(decSec * sr));
      const end = Math.min(len, st + atk + dec);
      for (let i = st; i < end; i++) {
        const k = i - st;
        const env = k < atk ? Math.pow(k / atk, 0.65) : Math.pow(1 - (k - atk) / dec, 1.9);
        let mod = 1;
        if (rateA) {
          const t = i / sr;
          const m = 0.5 + 0.28 * Math.sin(t * rateA * Math.PI * 2 + pA) + 0.16 * Math.sin(t * rateB * Math.PI * 2 + pB);
          mod = 0.45 + 0.55 * Math.max(0, Math.min(1, m));
        }
        dst[i] += src[i] * env * gain * mod;
      }
    };
    const addSub = (dst, startSec, f0, f1, subDur, gain) => {
      const st = Math.floor(startSec * sr);
      const n = Math.floor(subDur * sr);
      let phase = 0;
      for (let k = 0; k < n && st + k < len; k++) {
        const u = k / n;
        const f = f0 * Math.pow(f1 / f0, Math.pow(u, 0.55));
        phase += (2 * Math.PI * f) / sr;
        const env = Math.sin(Math.min(1, u * 18) * (Math.PI / 2)) * Math.pow(1 - u, 1.75);
        dst[st + k] += (Math.sin(phase) + 0.3 * Math.sin(phase * 2)) * env * gain;
      }
    };

    // Exact #6 punchy close crack + roaring body + dual sub-bass drop
    addEnv(outL, crackL, 0.0, 3.8, 0.004, 0.46, 0, 0, 0, 0);
    addEnv(outR, crackR, 0.01, 3.9, 0.004, 0.48, 0, 0, 0, 0);
    addEnv(outL, roarL, 0.02, 3.5, 0.04, 6.2, 1.8, 4.4, ph1, ph2);
    addEnv(outR, roarR, 0.03, 3.6, 0.05, 6.2, 2.1, 4.9, ph3, ph4);
    addSub(outL, 0.0, 80, 24, 2.9, 1.2);
    addSub(outR, 0.0, 78, 24, 2.9, 1.2);

    // Analog soft-clip mastering normalized loud to -0.4 dBFS peak
    let max = 1e-6;
    for (let i = 0; i < len; i++) {
      outL[i] = Math.tanh(outL[i] * 2.0);
      outR[i] = Math.tanh(outR[i] * 2.0);
      if (Math.abs(outL[i]) > max) max = Math.abs(outL[i]);
      if (Math.abs(outR[i]) > max) max = Math.abs(outR[i]);
    }
    const scale = 0.96 / max;
    const fade = Math.floor(0.25 * sr);
    for (let i = 0; i < len; i++) {
      const tail = i > len - fade ? (len - i) / fade : 1;
      outL[i] *= scale * tail;
      outR[i] *= scale * tail;
    }
    thunderBuffer = buffer;
    return buffer;
  }

  function applyAmbientMood() {
    if (!ctx || !breezeFilter || !breezeSubGain) return;
    const now = ctx.currentTime;
    if (currentTimePreset === 'morning') {
      breezeFilter.frequency.setTargetAtTime(460, now, 0.4);
      breezeSubGain.gain.setTargetAtTime(0.14, now, 0.4);
      creekMixGain?.gain.setTargetAtTime(0.0, now, 0.7);
      droneMixGain?.gain.setTargetAtTime(0.0, now, 0.7);
    } else if (currentTimePreset === 'midday') {
      breezeFilter.frequency.setTargetAtTime(520, now, 0.4);
      breezeSubGain.gain.setTargetAtTime(0.1, now, 0.4);
      creekMixGain?.gain.setTargetAtTime(0.0, now, 0.7);
      droneMixGain?.gain.setTargetAtTime(0.0, now, 0.7);
    } else if (currentTimePreset === 'golden') {
      breezeFilter.frequency.setTargetAtTime(340, now, 0.4);
      breezeSubGain.gain.setTargetAtTime(0.14, now, 0.4);
      creekMixGain?.gain.setTargetAtTime(0.24, now, 0.9);
      droneMixGain?.gain.setTargetAtTime(0.12, now, 0.9);
    } else {
      // Night: voted combo (#2 Thane Creek Night Waters + #5 Abandoned Campus Sub-Drone)
      breezeFilter.frequency.setTargetAtTime(240, now, 0.4);
      breezeSubGain.gain.setTargetAtTime(0.05, now, 0.6);
      creekMixGain?.gain.setTargetAtTime(0.62, now, 1.0);
      droneMixGain?.gain.setTargetAtTime(0.48, now, 1.0);
    }
  }

  function ensureContext() {
    if (!enabled && !ambientEnabled) return null;
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        sfxGain = ctx.createGain();
        ambientGain = ctx.createGain();
        sfxGain.connect(masterGain);
        ambientGain.connect(masterGain);
        masterGain.connect(ctx.destination);
        syncGains();
        startAmbientLoop(ctx);
        // Pre-bake #6 thunder buffer during idle time so first strike never freezes a frame!
        setTimeout(() => {
          try {
            if (ctx) getSquallThunderBuffer(ctx);
          } catch {}
        }, 1200);
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function tone({
    type = 'sine',
    freq = 440,
    endFreq = null,
    duration = 0.12,
    gain = 0.25,
    delay = 0,
    bus = 'sfx',
    pan = 0,
  }) {
    const c = ensureContext();
    if (!c) return;
    if (bus === 'sfx' && (!enabled || volume <= 0.001)) return;
    if (bus === 'ambient' && (!enabled || !ambientEnabled)) return;
    try {
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.001, gain), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      let out = g;
      if (typeof c.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
        const panner = c.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t0);
        g.connect(panner);
        out = panner;
      }
      osc.connect(g);
      out.connect(bus === 'ambient' ? ambientGain : sfxGain);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    } catch {
      // Ignore transient scheduling issues
    }
  }

  function noiseBurst({ freq = 900, q = 1.4, duration = 0.09, gain = 0.12, delay = 0, bus = 'sfx' }) {
    const c = ensureContext();
    if (!c || !noiseBuffer) return;
    if (bus === 'sfx' && (!enabled || volume <= 0.001)) return;
    try {
      const t0 = c.currentTime + delay;
      const src = c.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, t0);
      filter.Q.setValueAtTime(q, t0);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.001, gain), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(bus === 'ambient' ? ambientGain : sfxGain);
      src.start(t0, Math.random() * 1.1, duration + 0.04);
    } catch {
      // Ignore
    }
  }

  function playBirdChirp(soft = false) {
    const base = 1800 + Math.random() * 900;
    const pan = (Math.random() - 0.5) * 1.6;
    const amp = soft ? 0.035 : 0.055;
    tone({ type: 'sine', freq: base, endFreq: base * 1.38, duration: 0.09, gain: amp, bus: 'ambient', pan });
    tone({ type: 'sine', freq: base * 1.25, endFreq: base * 0.92, duration: 0.11, gain: amp * 0.85, delay: 0.11, bus: 'ambient', pan });
  }

  function playCricketChirp() {
    const pan = (Math.random() - 0.5) * 1.8;
    const freq = 3650 + Math.random() * 480;
    for (let i = 0; i < 3; i++) {
      tone({
        type: 'sine',
        freq,
        duration: 0.038,
        gain: 0.026,
        delay: i * 0.058,
        bus: 'ambient',
        pan,
      });
    }
  }

  return {
    unlock,
    isEnabled: () => enabled,
    isAmbientEnabled: () => ambientEnabled,
    getVolume: () => volume,
    getMasterVolume: () => masterVolume,
    setEnabled(val) {
      enabled = Boolean(val);
      safeSet(STORAGE_AUDIO_ENABLED_KEY, enabled ? '1' : '0');
      syncGains();
    },
    setAmbientEnabled(val) {
      ambientEnabled = Boolean(val);
      safeSet(STORAGE_AMBIENT_ENABLED_KEY, ambientEnabled ? '1' : '0');
      syncGains();
    },
    setVolume(val) {
      volume = Math.max(0, Math.min(1, Number(val) || 0));
      safeSet(STORAGE_AUDIO_VOL_KEY, String(volume));
      syncGains();
    },
    setMasterVolume(val) {
      masterVolume = Math.max(0, Math.min(1, Number(val) || 0));
      safeSet(STORAGE_MASTER_VOL_KEY, String(masterVolume));
      syncGains();
    },
    setTimeOfDay(labelOrId) {
      const s = String(labelOrId || '').toLowerCase();
      if (s.includes('mid')) currentTimePreset = 'midday';
      else if (s.includes('gold')) currentTimePreset = 'golden';
      else if (s.includes('dusk') || s.includes('even') || s.includes('night')) currentTimePreset = 'evening';
      else currentTimePreset = 'morning';
      applyAmbientMood();
    },
    setRainIntensity(val) {
      rainIntensity = Math.max(0, Math.min(1, Number(val) || 0));
      if (!ctx || !rainMixGain || !rainFilter) return;
      const now = ctx.currentTime;
      rainMixGain.gain.setTargetAtTime(rainIntensity * 0.92, now, 0.35);
      rainFilter.frequency.setTargetAtTime(780 + rainIntensity * 580, now, 0.35);
      rainPatterGain?.gain.setTargetAtTime(rainIntensity * 0.34, now, 0.35);
    },
    playThunder({ intensity = 0.95, distance = 0.3 } = {}) {
      const c = ensureContext();
      if (!c || !enabled || !masterGain) return;
      try {
        const now = c.currentTime;
        const buf = getSquallThunderBuffer(c);
        const src = c.createBufferSource();
        src.buffer = buf;
        const dist = Math.max(0.05, Math.min(1.0, distance));
        // Subtle pitch & lowpass shift so distant strikes rumble deeper while close strikes rip sharply!
        src.playbackRate.value = 0.92 + (1 - dist) * 0.14;

        const filt = c.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = Math.max(520, 6200 - dist * 4600);

        const g = c.createGain();
        // Punchy loudness floor so thunder cuts right over rain (still respects Master Volume & Mute)
        const level = Math.max(0.32, Math.min(1.35, intensity * (0.65 + 0.55 * volume) * (1.08 - dist * 0.35)));
        g.gain.setValueAtTime(level, now);

        src.connect(filt);
        filt.connect(g);
        g.connect(masterGain);
        src.start(now);

        // Iconic #6 wind/rain gust swell synced with the thunderclap
        if (rainMixGain && rainIntensity > 0.1) {
          const baseRain = rainIntensity * 0.92;
          rainMixGain.gain.cancelScheduledValues(now);
          rainMixGain.gain.setValueAtTime(rainMixGain.gain.value, now);
          rainMixGain.gain.linearRampToValueAtTime(Math.min(1.35, baseRain * 1.42), now + 0.18);
          rainMixGain.gain.setTargetAtTime(baseRain, now + 1.8, 0.95);
        }
      } catch {
        // Ignore audio scheduling errors in restricted contexts
      }
    },
    playStep(sprint = false, slow = false, surface = 'concrete') {
      const now = performance.now();
      const gap = slow ? 480 : sprint ? 245 : 355;
      if (now - lastStepAt < gap) return;
      lastStepAt = now;

      if (surface === 'grass') {
        noiseBurst({ freq: 1150, q: 0.9, duration: 0.065, gain: sprint ? 0.14 : 0.09 });
        tone({ type: 'triangle', freq: 88, endFreq: 48, duration: 0.045, gain: 0.05 });
      } else if (surface === 'turf') {
        noiseBurst({ freq: 760, q: 1.2, duration: 0.06, gain: sprint ? 0.13 : 0.09 });
        tone({ type: 'sine', freq: sprint ? 128 : 104, endFreq: 52, duration: 0.05, gain: 0.08 });
      } else if (surface === 'indoor') {
        tone({ type: 'triangle', freq: sprint ? 210 : 175, endFreq: 75, duration: 0.048, gain: sprint ? 0.11 : 0.08 });
        noiseBurst({ freq: 2400, q: 2.2, duration: 0.025, gain: 0.04 });
      } else {
        tone({ type: 'triangle', freq: slow ? 95 : sprint ? 150 : 122, endFreq: 55, duration: 0.055, gain: slow ? 0.07 : sprint ? 0.12 : 0.09 });
        noiseBurst({ freq: 1850, q: 1.6, duration: 0.032, gain: sprint ? 0.06 : 0.035 });
      }
    },
    playJump() {
      tone({ type: 'sine', freq: 185, endFreq: 410, duration: 0.14, gain: 0.18 });
    },
    playThrow() {
      noiseBurst({ freq: 1400, q: 1.0, duration: 0.11, gain: 0.14 });
      tone({ type: 'sawtooth', freq: 340, endFreq: 130, duration: 0.13, gain: 0.1 });
    },
    playKick() {
      tone({ type: 'triangle', freq: 175, endFreq: 46, duration: 0.16, gain: 0.36 });
      noiseBurst({ freq: 520, q: 1.0, duration: 0.07, gain: 0.18 });
    },
    playWhistle(double = false) {
      tone({ type: 'sine', freq: 2680, endFreq: 2790, duration: 0.18, gain: 0.16 });
      tone({ type: 'sine', freq: 2820, endFreq: 2640, duration: 0.16, gain: 0.12, delay: 0.03 });
      if (double) {
        tone({ type: 'sine', freq: 2720, endFreq: 2840, duration: 0.24, gain: 0.16, delay: 0.25 });
      }
    },
    playGoal() {
      tone({ type: 'triangle', freq: 523, duration: 0.16, gain: 0.24, delay: 0 });
      tone({ type: 'triangle', freq: 659, duration: 0.16, gain: 0.24, delay: 0.12 });
      tone({ type: 'triangle', freq: 784, duration: 0.36, gain: 0.28, delay: 0.24 });
      this.playWhistle(true);
    },
    playCoffee() {
      // Cafe pour hiss + gentle ceramic cup clink
      noiseBurst({ freq: 1650, q: 0.85, duration: 0.26, gain: 0.13, delay: 0 });
      tone({ type: 'sine', freq: 980, endFreq: 1120, duration: 0.06, gain: 0.08, delay: 0.22 });
      tone({ type: 'sine', freq: 520, endFreq: 690, duration: 0.14, gain: 0.14, delay: 0.26 });
    },
    playConsume() {
      noiseBurst({ freq: 2100, q: 1.4, duration: 0.07, gain: 0.14, delay: 0 });
      noiseBurst({ freq: 1800, q: 1.4, duration: 0.07, gain: 0.12, delay: 0.11 });
      tone({ type: 'sine', freq: 440, endFreq: 760, duration: 0.18, gain: 0.15, delay: 0.18 });
    },
    playPurchase() {
      tone({ type: 'sine', freq: 740, duration: 0.08, gain: 0.16, delay: 0 });
      tone({ type: 'sine', freq: 988, duration: 0.18, gain: 0.18, delay: 0.07 });
    },
    playReward() {
      tone({ type: 'triangle', freq: 523.25, duration: 0.12, gain: 0.2, delay: 0 });
      tone({ type: 'triangle', freq: 659.25, duration: 0.12, gain: 0.2, delay: 0.09 });
      tone({ type: 'triangle', freq: 783.99, duration: 0.14, gain: 0.22, delay: 0.18 });
      tone({ type: 'triangle', freq: 1046.5, duration: 0.34, gain: 0.24, delay: 0.27 });
    },
    playEmote() {
      tone({ type: 'sine', freq: 587, endFreq: 880, duration: 0.11, gain: 0.14 });
    },
    playClick() {
      tone({ type: 'sine', freq: 620, endFreq: 420, duration: 0.035, gain: 0.08 });
    },
    playCatch() {
      tone({ type: 'square', freq: 580, endFreq: 290, duration: 0.14, gain: 0.14, delay: 0 });
      tone({ type: 'square', freq: 420, endFreq: 210, duration: 0.18, gain: 0.14, delay: 0.1 });
    },
    playTick() {
      tone({ type: 'sine', freq: 680, duration: 0.05, gain: 0.1 });
    },
    playShutter() {
      noiseBurst({ freq: 3200, q: 1.5, duration: 0.045, gain: 0.2 });
      tone({ type: 'triangle', freq: 1400, endFreq: 380, duration: 0.04, gain: 0.12, delay: 0.03 });
    },
    dispose() {
      if (ambientTimer) clearInterval(ambientTimer);
      if (nightCreekTimer) clearInterval(nightCreekTimer);
      if (nightDroneTimer) clearInterval(nightDroneTimer);
      ambientTimer = null;
      nightCreekTimer = null;
      nightDroneTimer = null;
      for (const nd of ambientLoopNodes) {
        try { nd?.stop?.(); } catch {}
      }
      ambientLoopNodes.length = 0;
      breezeNode = null;
      try { ctx?.close(); } catch {}
      ctx = null;
    },
  };
}
