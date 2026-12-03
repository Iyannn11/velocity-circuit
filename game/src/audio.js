// All sound is synthesised with WebAudio — no files, no network. The engine is a
// sawtooth whose pitch follows the player's speed, skids are filtered noise, and the
// countdown, bumps and finish each get a short tone. Nothing is created until the
// player first interacts, so a silent page load stays silent.
export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let skidGain = null;
  let master = null;
  let enabled = true;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 55;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engine.start();
      // A looped noise buffer for tyre skids.
      const length = context.sampleRate;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 800;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(master);
      noise.start();
    } catch {
      context = null;
      return false;
    }
    return true;
  }

  /** A short tone: `freq` Hz, `seconds` long, `type` waveform, `gain` loudness. */
  function tone(freq, seconds, type, gain, when = 0) {
    if (!ensure() || !enabled) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    const g = context.createGain();
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(g);
    g.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** Call from a user gesture (start, key press) so the browser allows sound. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Continuous engine + skid levels, called every frame while racing. */
    update(speed, topSpeed, drifting, racing) {
      if (!ensure() || !enabled) return;
      const ratio = Math.min(1, Math.abs(speed) / topSpeed);
      engine.frequency.setTargetAtTime(58 + ratio * 165, context.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.045 + ratio * 0.05 : 0, context.currentTime, 0.08);
      skidGain.gain.setTargetAtTime(drifting ? 0.09 : 0, context.currentTime, 0.05);
    },
    beep(final) {
      tone(final ? 880 : 440, final ? 0.5 : 0.16, 'square', 0.12);
    },
    thud() {
      tone(90, 0.18, 'sine', 0.25);
      tone(55, 0.22, 'triangle', 0.2);
    },
    lap() {
      tone(660, 0.12, 'square', 0.1);
      tone(880, 0.18, 'square', 0.1, 0.12);
    },
    fanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone(freq, 0.28, 'triangle', 0.16, i * 0.14));
    },
    toggle() {
      enabled = !enabled;
      if (!enabled && context) {
        engineGain.gain.value = 0;
        skidGain.gain.value = 0;
      }
      return enabled;
    },
  };
}
