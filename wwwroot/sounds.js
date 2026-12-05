const preferenceKey = 'ritmo.sounds.v1'; // gitleaks:allow -- localStorage preference name, not a credential.
const validKinds = new Set(['food', 'water', 'rest']);

export function createSoundFeedback({
  storage = () => globalThis.localStorage,
  makeContext = () => {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    return Audio ? new Audio() : null;
  },
  now = () => Date.now(),
  visible = () => !globalThis.document?.hidden,
} = {}) {
  let enabled = true, volume = .6, context, output, epoch = 0;
  const voices = new Set();
  try {
    const saved = JSON.parse(storage()?.getItem(preferenceKey) ?? 'null');
    if (typeof saved?.enabled === 'boolean') enabled = saved.enabled;
    if (Number.isFinite(saved?.volume)) volume = Math.max(0, Math.min(1, saved.volume));
  } catch { /* Sound preferences are optional when storage is unavailable. */ }

  const persist = () => {
    try { storage()?.setItem(preferenceKey, JSON.stringify({enabled, volume})); } catch { /* Keep the session preference. */ }
  };
  const cancel = () => {
    epoch++;
    for (const voice of voices) {
      try { voice.stop(); } catch { /* The short effect may already have ended. */ }
    }
    voices.clear();
  };
  const level = () => {
    try {
      if (context && output) output.gain.setTargetAtTime(enabled ? volume * .18 : 0, context.currentTime, .012);
    } catch { /* An interrupted audio device must not block the interface. */ }
  };
  const unlock = async () => {
    if (!enabled || volume === 0) return false;
    try {
      if (!context || context.state === 'closed') {
        context = makeContext();
        if (!context) return false;
        output = context.createGain();
        output.gain.setValueAtTime(volume * .18, context.currentTime);
        output.connect(context.destination);
      }
      // Run synchronously from the tap/submit, before waiting for the save request.
      if (context.state !== 'running') await context.resume();
      return context.state === 'running';
    } catch { return false; }
  };
  const note = (start, frequency, endFrequency, duration, type, strength) => {
    const oscillator = context.createOscillator(), envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(strength, start + .012);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope); envelope.connect(output);
    voices.add(oscillator);
    oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); envelope.disconnect(); };
    oscillator.start(start); oscillator.stop(start + duration + .015);
  };
  const play = kind => {
    level();
    const start = context.currentTime + .008;
    if (kind === 'rest') {
      note(start, 660, 660, .18, 'sine', .22);
      note(start + .2, 880, 880, .18, 'sine', .2);
      note(start + .4, 1100, 1100, .28, 'sine', .16);
    } else if (kind === 'water') {
      note(start, 640, 200, .14, 'sine', .26);
      note(start + .085, 900, 300, .14, 'sine', .2);
      note(start + .17, 1160, 440, .12, 'sine', .14);
    } else {
      note(start, 660, 660, .16, 'sine', .21);
      note(start + .08, 990, 990, .21, 'sine', .16);
    }
  };
  return {
    get settings() { return {enabled, volume}; },
    setEnabled(value) { enabled = Boolean(value); if (!enabled) cancel(); level(); persist(); },
    setVolume(value) {
      if (!Number.isFinite(value)) return;
      volume = Math.max(0, Math.min(1, value)); if (!volume) cancel(); level(); persist();
    },
    cancel,
    cue(kind, {maxAgeMs = 15000} = {}) {
      if (!validKinds.has(kind) || !enabled || volume === 0) return async () => false;
      const revision = epoch, created = now(), ready = unlock();
      let used = false;
      return async () => {
        if (used) return false;
        used = true;
        try {
          if (!await ready || revision !== epoch || !enabled || !volume || !visible() || now() - created > Math.min(3600000, maxAgeMs) || context.state !== 'running') return false;
          play(kind); return true;
        } catch { return false; }
      };
    },
  };
}

export const soundFeedback = createSoundFeedback();
