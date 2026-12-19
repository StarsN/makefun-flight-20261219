// audio.js — all sound is synthesised with WebAudio: prop engine, wind,
// ring chimes, splashes and the stall buzzer. No audio files, no network.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return; }
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator(); sub.type = 'square'; sub.frequency.value = 28;
    const subGain = ctx.createGain(); subGain.gain.value = 0.5;
    engineOsc.connect(filter); sub.connect(subGain); subGain.connect(filter);
    filter.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start(); sub.start();
    // Wind: looping filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(band); band.connect(windGain); windGain.connect(ctx.destination);
    noise.start();
  }

  function blip(freq, dur, type = 'sine', vol = 0.16, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    start: ensureStarted,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    /** Per-frame engine/wind levels from the flight state. */
    update(p, running) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(48 + p.throttle * 95 + p.speed * 0.25, t, 0.08);
      engineGain.gain.setTargetAtTime(running ? 0.028 + p.throttle * 0.05 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(running ? Math.min(0.09, p.speed * 0.0011) : 0, t, 0.15);
    },
    chime(centred) { blip(880, 0.35); blip(1318, 0.45, 'sine', 0.14, 0.09); if (centred) blip(1760, 0.6, 'sine', 0.12, 0.18); },
    splash() { blip(220, 0.3, 'triangle', 0.1); blip(150, 0.45, 'triangle', 0.08, 0.08); },
    thud() { blip(70, 0.5, 'sine', 0.3); },
    stallBuzzer() { blip(1240, 0.12, 'square', 0.035); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.5, 'triangle', 0.16, i * 0.13)); },
  };
}
