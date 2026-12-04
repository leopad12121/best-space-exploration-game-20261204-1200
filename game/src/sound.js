// Synthesised sound for VEYRA REACH: every blip is a WebAudio oscillator,
// no audio files. The context is created on the first user gesture (the
// browser demands that) and everything after that is a short envelope.
export function createSound() {
  const sound = {
    ctx: null,
    muted: false,
    // Called from a key or click handler: safe to create the context here.
    unlock() {
      if (!sound.ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          sound.ctx = new AC();
        } catch {
          sound.ctx = null;
        }
      }
      if (sound.ctx && sound.ctx.state === 'suspended') {
        sound.ctx.resume().catch(() => {});
      }
    },
    toggleMute() {
      sound.muted = !sound.muted;
      return sound.muted;
    },
    // One short tone: frequency slides from `from` to `to` over `seconds`.
    tone(from, to, seconds, kind, gain) {
      if (sound.muted || !sound.ctx) return;
      try {
        const t0 = sound.ctx.currentTime;
        const osc = sound.ctx.createOscillator();
        const amp = sound.ctx.createGain();
        osc.type = kind || 'sine';
        osc.frequency.setValueAtTime(from, t0);
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
        amp.gain.setValueAtTime(gain || 0.08, t0);
        amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
        osc.connect(amp);
        amp.connect(sound.ctx.destination);
        osc.start(t0);
        osc.stop(t0 + seconds + 0.02);
      } catch {
        // Sound is garnish; a failure here must never stop the game.
      }
    },
    click() { sound.tone(660, 660, 0.05, 'square', 0.04); },
    thrust() { sound.tone(90, 70, 0.12, 'sawtooth', 0.02); },
    harvestTick() { sound.tone(520, 780, 0.07, 'triangle', 0.05); },
    scanTick() { sound.tone(440, 440, 0.05, 'sine', 0.04); },
    discovery() {
      sound.tone(523, 523, 0.12, 'sine', 0.08);
      setTimeout(() => sound.tone(784, 784, 0.18, 'sine', 0.08), 110);
      setTimeout(() => sound.tone(1046, 1046, 0.25, 'sine', 0.07), 230);
    },
    docked() { sound.tone(330, 495, 0.2, 'triangle', 0.07); },
    alarm() { sound.tone(220, 180, 0.3, 'square', 0.06); },
    thud() { sound.tone(140, 60, 0.18, 'sine', 0.12); },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => sound.tone(f, f, 0.3, 'triangle', 0.08), i * 140);
      });
    },
  };
  return sound;
}
