// All sound is synthesised in the browser with WebAudio — no audio files, nothing to
// download: an engine that rises with speed, a skid when the cart slides, a chime for a
// lantern, beeps for the countdown and a little fanfare at the finish. The context is
// created on the first gesture, so a quiet page stays quiet until the player starts.
export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(band);
      band.connect(skidGain);
      skidGain.connect(master);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  /** The engine and skid follow the cart: speed 0..400, sliding on or off. */
  function engine(speed, sliding, racing) {
    if (!ctx || muted) return;
    const f = 55 + (Math.max(0, speed) / 400) * 165;
    engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
    engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, ctx.currentTime, 0.05);
    engineGain.gain.setTargetAtTime(racing ? 0.05 + (Math.max(0, speed) / 400) * 0.05 : 0, ctx.currentTime, 0.08);
    skidGain.gain.setTargetAtTime(sliding && racing ? 0.09 : 0, ctx.currentTime, 0.05);
  }

  function blip(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    engine,
    beep(final) { blip(final ? 880 : 440, final ? 0.5 : 0.16, 'sine', 0.22); },
    chime() { blip(1046, 0.12, 'sine', 0.16); blip(1568, 0.2, 'sine', 0.12, 0.07); },
    lap() { blip(660, 0.12, 'triangle', 0.2); blip(880, 0.12, 'triangle', 0.2, 0.1); blip(1320, 0.22, 'triangle', 0.18, 0.2); },
    boost() { blip(220, 0.4, 'sawtooth', 0.08); },
    finish() {
      [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.3, 'triangle', 0.2, i * 0.13));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
  };
}
