// All sound is synthesised with WebAudio — no audio files, no network. A low engine hum
// whose pitch follows the player's speed, a beep for each countdown light, and a short
// fanfare at the finish. It starts only after the player presses a key or clicks, so
// browsers never block it, and it stays silent until then.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let enabled = true;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, when = 0) {
    if (!ctx || !enabled) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + seconds + 0.05);
  }

  return {
    /** Call from any key or click handler: unlocks audio on first interaction. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Engine hum follows speed 0..1; 0 silences it (title screen, pause, finish). */
    setEngine(speedRatio, drifting) {
      if (!ctx || !enabled) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(55 + speedRatio * 165 + (drifting ? 18 : 0), t, 0.08);
      engineGain.gain.setTargetAtTime(speedRatio > 0.02 ? 0.045 : 0, t, 0.1);
    },
    countBeep(final) {
      if (ensure()) beep(final ? 880 : 440, final ? 0.5 : 0.22);
    },
    finishJingle() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((freq, i) => beep(freq, 0.35, i * 0.14));
    },
    lapBeep() {
      if (ensure()) beep(660, 0.18);
    },
  };
}
