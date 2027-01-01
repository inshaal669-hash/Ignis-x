/* Interface sounds, synthesised on the device with Web Audio. No audio files. */
'use strict';
(function (IX) {
  let ctx = null;
  function context() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(freq, start, length, peak) {
    const c = context();
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + start;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * IX.settings.volume), t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
  IX.sound = {
    tap() { if (IX.settings.sounds) tone(1180, 0, 0.05, 0.12); },
    confirm() { if (IX.settings.sounds) { tone(660, 0, 0.12, 0.2); tone(990, 0.08, 0.2, 0.16); } },
    startup() {
      if (!IX.settings.sounds) return;
      [220, 330, 440, 659].forEach((f, i) => tone(f, i * 0.13, 1.1 - i * 0.1, 0.16));
    },
    unlock() { if (IX.settings.sounds) context(); }
  };
  document.addEventListener('pointerdown', e => {
    if (e.target.closest && e.target.closest('button, .row, a')) { IX.sound.unlock(); IX.sound.tap(); }
  }, { passive: true });
})(window.IX);
