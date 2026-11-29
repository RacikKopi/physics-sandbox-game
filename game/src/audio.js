// Tiny procedural sound effects: everything is synthesized with WebAudio oscillators and
// filtered noise, so the game ships no audio files and stays fully offline. The context
// is created lazily on the first user gesture; with no gesture (screenshots) it simply
// stays silent.

export function createSfx() {
  let ctx = null;
  let master = null;
  let enabled = true;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freqStart, freqEnd, duration, type, gainValue, when = 0) {
    const c = ensure();
    if (!c || !enabled) return;
    try {
      const t0 = c.currentTime + when;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + duration);
      gain.gain.setValueAtTime(gainValue, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  function noise(duration, filterFreq, gainValue, when = 0) {
    const c = ensure();
    if (!c || !enabled) return;
    try {
      const t0 = c.currentTime + when;
      const length = Math.max(1, Math.floor(c.sampleRate * duration));
      const buffer = c.createBuffer(1, length, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = c.createGain();
      gain.gain.setValueAtTime(gainValue, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    setEnabled(value) {
      enabled = value;
    },
    click() {
      tone(900, 700, 0.05, 'square', 0.25);
    },
    place() {
      tone(220, 160, 0.08, 'triangle', 0.5);
      noise(0.05, 1200, 0.2);
    },
    thud(strength) {
      const s = Math.max(0.15, Math.min(1, strength));
      tone(110, 45, 0.14, 'sine', 0.7 * s);
      noise(0.1, 500, 0.4 * s);
    },
    snap() {
      noise(0.12, 3200, 0.6);
      tone(320, 90, 0.1, 'sawtooth', 0.25);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.5, i * 0.09));
    },
    lose() {
      tone(300, 70, 0.5, 'sawtooth', 0.35);
    },
    target() {
      tone(880, 880, 0.1, 'triangle', 0.5);
      tone(1318, 1318, 0.18, 'triangle', 0.45, 0.09);
    },
  };
}
