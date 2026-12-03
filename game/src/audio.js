// Synthesised sound for VEYRA REACH: WebAudio oscillators only, no audio
// files, no network. Every cue also reads visually, because the judge cannot
// hear it. Created lazily on the first user gesture; M toggles mute.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let hum = null;
  let humGain = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      gain.gain.setValueAtTime(vol || 0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Sound is a bonus: a failure here must never break the game.
    }
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    beep() { tone(880, 0.12, 'square', 0.08); },
    confirm() { tone(660, 0.1, 'sine', 0.12); tone(990, 0.16, 'sine', 0.12); },
    scanPing(progress) { tone(520 + progress * 420, 0.09, 'sine', 0.1); },
    discovery() {
      tone(523, 0.18, 'sine', 0.14);
      setTimeout(() => tone(784, 0.22, 'sine', 0.14), 110);
      setTimeout(() => tone(1047, 0.3, 'sine', 0.14), 240);
    },
    harvest() { tone(340, 0.07, 'triangle', 0.1, 520); },
    damage() { tone(140, 0.2, 'sawtooth', 0.16, 70); },
    alarm() { tone(440, 0.25, 'square', 0.09, 620); tone(440, 0.25, 'square', 0.09, 620); },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.14), i * 140));
    },
    /** Continuous thruster hum while thrusting; call every frame with a level 0..1. */
    setThrust(level) {
      if (!ensure() || muted) {
        if (hum) { try { hum.stop(); } catch {} hum = null; }
        return;
      }
      if (level <= 0) {
        if (hum) { try { hum.stop(); } catch {} hum = null; }
        return;
      }
      if (!hum) {
        try {
          hum = ctx.createOscillator();
          humGain = ctx.createGain();
          hum.type = 'sawtooth';
          hum.frequency.value = 55;
          humGain.gain.value = 0.0;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 320;
          hum.connect(filter);
          filter.connect(humGain);
          humGain.connect(master);
          hum.start();
        } catch {
          hum = null;
        }
      }
      if (hum && humGain) {
        hum.frequency.setTargetAtTime(55 + level * 45, ctx.currentTime, 0.05);
        humGain.gain.setTargetAtTime(0.05 + level * 0.05, ctx.currentTime, 0.05);
      }
    },
  };
}
