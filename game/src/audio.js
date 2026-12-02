// Synthesised sound effects: every sound is an oscillator or a noise buffer
// built at run time, so the game ships no audio files. The AudioContext is
// created lazily on the first user gesture; when it is unavailable every
// method is a silent no-op.
export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context !== null) return context !== false;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        context = false;
        return false;
      }
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.18;
      master.connect(context.destination);
    } catch {
      context = false;
      return false;
    }
    return true;
  }

  /** Call from a user gesture so the context is allowed to start. */
  function resume() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(startFreq, endFreq, duration, type, gainValue, delay = 0) {
    if (!ensure() || context.state !== 'running') return;
    try {
      const t0 = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(startFreq, t0);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + duration);
      gain.gain.setValueAtTime(gainValue, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(t0);
      oscillator.stop(t0 + duration + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  function noise(duration, filterFrom, filterTo, gainValue) {
    if (!ensure() || context.state !== 'running') return;
    try {
      const t0 = context.currentTime;
      const length = Math.max(1, Math.floor(context.sampleRate * duration));
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFrom, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, filterTo), t0 + duration);
      const gain = context.createGain();
      gain.gain.setValueAtTime(gainValue, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(t0);
      source.stop(t0 + duration);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    resume,
    shoot() {
      tone(760, 380, 0.07, 'square', 0.05);
    },
    pickup(chain) {
      const base = 523 * Math.pow(2, (Math.min(chain, 8) - 1) * 2 / 12);
      tone(base, base, 0.09, 'sine', 0.12);
      tone(base * 1.5, base * 1.5, 0.12, 'sine', 0.1, 0.05);
    },
    nearMiss() {
      tone(1200, 1500, 0.06, 'sine', 0.08);
    },
    explosion(big) {
      noise(big ? 0.4 : 0.25, 900, 90, big ? 0.5 : 0.3);
      tone(170, 42, big ? 0.35 : 0.2, 'sine', 0.3);
    },
    dash() {
      noise(0.18, 500, 2600, 0.2);
    },
    hit() {
      tone(140, 55, 0.28, 'sawtooth', 0.25);
      noise(0.25, 700, 120, 0.3);
    },
    waveStart() {
      tone(660, 660, 0.12, 'sine', 0.12);
      tone(990, 990, 0.16, 'sine', 0.12, 0.11);
    },
    gameOver() {
      tone(392, 392, 0.22, 'sine', 0.16);
      tone(311, 311, 0.22, 'sine', 0.16, 0.2);
      tone(233, 220, 0.4, 'sine', 0.16, 0.4);
    },
  };
}
