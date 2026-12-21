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
  let breezeNode = null;
  let breezeFilter = null;
  let breezeSubGain = null;
  let ambientTimer = null;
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

  function startAmbientLoop(c) {
    if (breezeNode) return;
    try {
      noiseBuffer = noiseBuffer || createNoiseBuffer(c);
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

      // Schedule gentle procedural birdsong (Morning/Midday) or cricket chirps (Evening/Night)
      ambientTimer = setInterval(() => {
        if (!ctx || ctx.state !== 'running' || !enabled || !ambientEnabled || masterVolume <= 0.01) return;
        if (currentTimePreset === 'morning' || currentTimePreset === 'midday') {
          if (Math.random() < 0.62) playBirdChirp();
        } else if (currentTimePreset === 'golden') {
          if (Math.random() < 0.35) playBirdChirp(true);
          else if (Math.random() < 0.45) playCricketChirp();
        } else {
          if (Math.random() < 0.78) playCricketChirp();
        }
      }, 2400);
      applyAmbientMood();
    } catch {
      // Ignore autoplay / restricted audio graph errors
    }
  }

  function applyAmbientMood() {
    if (!ctx || !breezeFilter || !breezeSubGain) return;
    const now = ctx.currentTime;
    if (currentTimePreset === 'morning') {
      breezeFilter.frequency.setTargetAtTime(460, now, 0.4);
      breezeSubGain.gain.setTargetAtTime(0.14, now, 0.4);
    } else if (currentTimePreset === 'midday') {
      breezeFilter.frequency.setTargetAtTime(520, now, 0.4);
      breezeSubGain.gain.setTargetAtTime(0.1, now, 0.4);
    } else if (currentTimePreset === 'golden') {
      breezeFilter.frequency.setTargetAtTime(340, now, 0.4);
      breezeSubGain.gain.setTargetAtTime(0.18, now, 0.4);
    } else {
      breezeFilter.frequency.setTargetAtTime(240, now, 0.4);
      breezeSubGain.gain.setTargetAtTime(0.15, now, 0.4);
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
      else if (s.includes('even') || s.includes('night')) currentTimePreset = 'evening';
      else currentTimePreset = 'morning';
      applyAmbientMood();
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
      ambientTimer = null;
      try { breezeNode?.stop(); } catch {}
      try { ctx?.close(); } catch {}
      ctx = null;
    },
  };
}
