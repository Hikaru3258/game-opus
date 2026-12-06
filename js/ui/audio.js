/* Synthesized sound effects (WebAudio only, no files). */
(function (U) {
  'use strict';
  let ctx = null, master = null, noiseBuf = null;
  const state = { volume: 0.6, muted: false };

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      applyVolume();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) { ctx = null; return false; }
  }
  function applyVolume() { if (master) master.gain.value = state.muted ? 0 : state.volume * 0.5; }
  function setVolume(v) { state.volume = Math.max(0, Math.min(1, v)); applyVolume(); }
  function setMuted(m) { state.muted = !!m; applyVolume(); }

  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(type, f0, f1, dur, vol, delay) {
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, 0.005, vol, dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, filt, freq, delay, q) {
    const t = ctx.currentTime + (delay || 0);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = filt || 'lowpass'; f.frequency.setValueAtTime(freq || 2000, t); f.Q.value = q || 1;
    const g = ctx.createGain();
    env(g, t, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
    return f;
  }

  const SFX = {
    click: () => tone('triangle', 880, 660, 0.05, 0.15),
    card: () => { noise(0.08, 0.2, 'highpass', 3000); tone('sine', 520, 780, 0.08, 0.08); },
    draw: () => noise(0.05, 0.08, 'bandpass', 4000, 0, 2),
    hit: () => { noise(0.12, 0.5, 'lowpass', 1800); tone('square', 160, 60, 0.12, 0.18); },
    bighit: () => { noise(0.25, 0.6, 'lowpass', 900); tone('sawtooth', 120, 40, 0.25, 0.25); },
    hurt: () => { tone('sawtooth', 220, 90, 0.2, 0.2); noise(0.15, 0.3, 'lowpass', 1200); },
    block: () => { tone('triangle', 300, 300, 0.12, 0.2); tone('sine', 900, 700, 0.15, 0.1, 0.01); noise(0.06, 0.15, 'highpass', 5000); },
    blocked: () => { tone('square', 700, 500, 0.06, 0.1); noise(0.05, 0.2, 'highpass', 4000); },
    burn: () => { const f = noise(0.35, 0.3, 'bandpass', 800, 0, 0.7); f.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + 0.3); },
    zap: () => { for (let i = 0; i < 3; i++) tone('square', 1200 + i * 300, 200, 0.05, 0.12, i * 0.04); noise(0.1, 0.2, 'highpass', 6000); },
    frost: () => { tone('sine', 1800, 2400, 0.25, 0.08); tone('sine', 2700, 2200, 0.3, 0.06, 0.05); noise(0.2, 0.08, 'highpass', 7000); },
    shadow: () => { tone('sine', 200, 90, 0.4, 0.2); tone('triangle', 300, 140, 0.35, 0.08, 0.05); },
    coin: () => { tone('square', 1320, 0, 0.06, 0.1); tone('square', 1760, 0, 0.12, 0.1, 0.06); },
    heal: () => { [523, 659, 784].forEach((f, i) => tone('sine', f, f * 1.01, 0.2, 0.12, i * 0.07)); },
    buff: () => { tone('triangle', 440, 880, 0.2, 0.15); },
    debuff: () => { tone('triangle', 600, 240, 0.25, 0.15); },
    die: () => { noise(0.5, 0.3, 'lowpass', 600); tone('sine', 300, 50, 0.6, 0.2); },
    turn: () => { tone('triangle', 392, 0, 0.1, 0.12); tone('triangle', 523, 0, 0.14, 0.12, 0.08); },
    enemyTurn: () => tone('sine', 140, 110, 0.25, 0.15),
    victory: () => { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0, 0.35, 0.16, i * 0.12)); },
    defeat: () => { [392, 330, 262, 196].forEach((f, i) => tone('sawtooth', f, f * 0.98, 0.45, 0.1, i * 0.18)); },
    open: () => { tone('sine', 660, 990, 0.3, 0.12); noise(0.2, 0.1, 'highpass', 5000, 0.05); },
    error: () => tone('square', 180, 150, 0.12, 0.12),
  };

  function play(name) {
    if (state.muted || !ensure()) return;
    try { if (SFX[name]) SFX[name](); } catch (e) { /* audio is non-critical */ }
  }
  function unlockOnGesture() {
    const go = () => { ensure(); window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); };
    window.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
  }

  U.audio = { play, setVolume, setMuted, unlockOnGesture, state };
})(globalThis.UI = globalThis.UI || {});
