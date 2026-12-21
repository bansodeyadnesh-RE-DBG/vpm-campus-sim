const STORAGE_AUDIO_ENABLED_KEY = 'vpm_campus_audio_enabled_v1';
const STORAGE_AUDIO_VOL_KEY = 'vpm_campus_audio_vol_v1';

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

/**
 * Lightweight zero-asset procedural Web Audio SFX engine.
 * Unlocks cleanly on the first user gesture and costs 0 KB download bandwidth.
 */
export function createAudioEngine() {
  let ctx = null;
  let enabled = safeGet(STORAGE_AUDIO_ENABLED_KEY) !== '0';
  const savedVol = safeGet(STORAGE_AUDIO_VOL_KEY);
  const rawVol = savedVol === null || savedVol === '' ? NaN : Number(savedVol);
  let volume = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 0.45;
  let lastStepAt = 0;

  function ensureContext() {
    if (!enabled || volume <= 0.001) return null;
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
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

  function tone({ type = 'sine', freq = 440, endFreq = null, duration = 0.12, gain = 0.25, delay = 0 }) {
    const c = ensureContext();
    if (!c) return;
    try {
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
      }
      const peak = Math.max(0.001, gain * volume);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {
      // Ignore transient audio scheduling issues
    }
  }

  return {
    unlock,
    isEnabled: () => enabled,
    getVolume: () => volume,
    setEnabled(val) {
      enabled = Boolean(val);
      safeSet(STORAGE_AUDIO_ENABLED_KEY, enabled ? '1' : '0');
    },
    setVolume(val) {
      volume = Math.max(0, Math.min(1, Number(val) || 0));
      safeSet(STORAGE_AUDIO_VOL_KEY, String(volume));
    },
    playStep(sprint = false, slow = false) {
      const now = performance.now();
      const gap = slow ? 480 : sprint ? 250 : 360;
      if (now - lastStepAt < gap) return;
      lastStepAt = now;
      tone({
        type: 'triangle',
        freq: slow ? 95 : sprint ? 145 : 118,
        endFreq: 55,
        duration: 0.055,
        gain: slow ? 0.07 : sprint ? 0.12 : 0.09,
      });
    },
    playJump() {
      tone({ type: 'sine', freq: 180, endFreq: 380, duration: 0.14, gain: 0.18 });
    },
    playThrow() {
      tone({ type: 'sawtooth', freq: 340, endFreq: 130, duration: 0.14, gain: 0.12 });
    },
    playKick() {
      tone({ type: 'triangle', freq: 165, endFreq: 48, duration: 0.16, gain: 0.34 });
    },
    playGoal() {
      tone({ type: 'triangle', freq: 523, duration: 0.16, gain: 0.24, delay: 0 });
      tone({ type: 'triangle', freq: 659, duration: 0.16, gain: 0.24, delay: 0.12 });
      tone({ type: 'triangle', freq: 784, duration: 0.34, gain: 0.28, delay: 0.24 });
    },
    playCoffee() {
      tone({ type: 'sine', freq: 440, endFreq: 660, duration: 0.16, gain: 0.16 });
    },
    playPurchase() {
      tone({ type: 'sine', freq: 740, duration: 0.08, gain: 0.16, delay: 0 });
      tone({ type: 'sine', freq: 988, duration: 0.18, gain: 0.18, delay: 0.07 });
    },
    playCatch() {
      tone({ type: 'square', freq: 580, endFreq: 290, duration: 0.14, gain: 0.16, delay: 0 });
      tone({ type: 'square', freq: 420, endFreq: 210, duration: 0.18, gain: 0.16, delay: 0.1 });
    },
    playTick() {
      tone({ type: 'sine', freq: 680, duration: 0.05, gain: 0.1 });
    },
  };
}
