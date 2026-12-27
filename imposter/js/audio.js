'use strict';
/* Original sounds synthesised with Web Audio: no music files, nothing copyrighted. */
const Sound = (() => {
  let ctx, master, music, muted = false, musicOff = false, volume = 0.7;
  const level = () => { if (master) master.gain.value = muted ? 0 : volume; };
  function unlock() { // browsers only allow audio after a tap
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!ctx) { ctx = new Ctx(); master = ctx.createGain(); master.connect(ctx.destination); level(); music = ctx.createGain(); music.gain.value = musicOff ? 0 : 1; music.connect(master); }
    ctx.resume();
  }
  function tone(freq, start, length, { type = 'sine', gain = 0.3, to = freq, bus = master } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + start, osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(amp).connect(bus);
    osc.start(t);
    osc.stop(t + length);
  }
  return {
    unlock,
    tick: () => tone(880, 0, 0.15),
    suspense(seconds) { // rising drone, minor-key pulse and a quickening heartbeat
      tone(55, 0, seconds, { type: 'sawtooth', gain: 0.12, to: 220, bus: music });
      [220, 262, 311, 330, 392, 440, 523, 622].forEach((f, i) => tone(f, i * seconds / 8, seconds / 8, { type: 'triangle', gain: 0.1, bus: music }));
      for (let t = 0, gap = 1; t < seconds; t += gap, gap = Math.max(0.4, gap * 0.85)) {
        tone(90, t, 0.18, { gain: 0.8, to: 40 });
        tone(80, t + 0.18, 0.15, { gain: 0.5, to: 40 });
      }
    },
    boom() {
      tone(160, 0, 1.6, { gain: 1, to: 30 });
      [262, 330, 392, 523].forEach((f) => tone(f, 0.1, 1.8, { type: 'sawtooth', gain: 0.08, bus: music }));
    },
    swoosh: () => tone(900, 0, 0.25, { type: 'triangle', to: 150 }),
    flip() { [523, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.4, { type: 'triangle', gain: 0.2 })); },
    toggleMusic() { musicOff = !musicOff; if (music) music.gain.value = musicOff ? 0 : 1; return musicOff; },
    toggle() { muted = !muted; level(); return muted; },
    setVolume(v) { volume = v; level(); }
  };
})();
