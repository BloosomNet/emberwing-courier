// audio.js — every sound is synthesised: engine hum that follows the
// throttle, ring chime, parcel thump, stall buzzer, landing thud.
// Nothing loads, nothing samples a real aeroplane.
"use strict";

const AUDIO = (() => {
  let ctx = null, engine = null, engineGain = null, muted = false;

  function ensureAudio() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
  }

  function engineHum(throttle, speedKt, flying) {
    if (!ctx || !engine) return;
    const t = ctx.currentTime;
    engine.frequency.setTargetAtTime(52 + throttle * 88 + speedKt * 0.12, t, 0.08);
    engineGain.gain.setTargetAtTime(muted || !flying ? 0 : 0.016 + throttle * 0.05, t, 0.1);
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || "sine"; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function ringChime(centreBonus) {
    tone(880, 0.34, "sine", 0.09);
    tone(centreBonus > 34 ? 1568 : 1318, 0.42, "sine", 0.07);
  }
  function parcelThump() { tone(120, 0.22, "triangle", 0.12, 54); }
  function stallBuzzer() { tone(196, 0.16, "square", 0.028); }
  function landingThud(greased) {
    tone(88, 0.4, "triangle", 0.16, 42);
    if (greased) { tone(659, 0.3, "sine", 0.06); tone(988, 0.45, "sine", 0.05); }
  }
  function crashClatter() { tone(64, 0.7, "sawtooth", 0.14, 30); tone(1400, 0.2, "square", 0.03, 300); }
  function toggleMute() { muted = !muted; return muted; }

  return { ensureAudio, engineHum, ringChime, parcelThump, stallBuzzer,
    landingThud, crashClatter, toggleMute };
})();
