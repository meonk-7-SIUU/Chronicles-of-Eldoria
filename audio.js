(function () {
  "use strict";

  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = "sine", vol = 0.1, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  window.DiceAudio = {
    isMuted: () => muted,
    setMuted: (v) => { muted = !!v; },
    click: () => tone(520, 0.05, "triangle", 0.08),
    blip: () => tone(660, 0.03, "square", 0.04),
    step: () => tone(240, 0.05, "triangle", 0.05),
    portal: () => {
      tone(440, 0.1, "sine", 0.08, 0);
      tone(660, 0.14, "sine", 0.09, 0.08);
    },
    slash: () => {
      tone(220, 0.1, "sawtooth", 0.1, 0);
      tone(150, 0.12, "sawtooth", 0.08, 0.04);
    },
    crit: () => {
      tone(523, 0.08, "triangle", 0.11, 0);
      tone(880, 0.16, "triangle", 0.13, 0.06);
    },
    magic: () => {
      tone(600, 0.12, "sine", 0.09, 0);
      tone(900, 0.18, "triangle", 0.09, 0.08);
    },
    shield: () => tone(380, 0.14, "sine", 0.09),
    heal: () => {
      tone(523, 0.09, "sine", 0.09, 0);
      tone(784, 0.14, "sine", 0.09, 0.07);
    },
    coin: () => {
      tone(880, 0.07, "sine", 0.09, 0);
      tone(1174, 0.12, "sine", 0.09, 0.06);
    },
    hit: () => tone(120, 0.14, "sawtooth", 0.11),
    quest: () => {
      tone(523, 0.1, "triangle", 0.1, 0);
      tone(659, 0.1, "triangle", 0.1, 0.09);
      tone(1046, 0.22, "triangle", 0.12, 0.18);
    },
    victory: () => {
      tone(523, 0.1, "triangle", 0.11, 0);
      tone(659, 0.1, "triangle", 0.11, 0.1);
      tone(784, 0.12, "triangle", 0.11, 0.2);
      tone(1046, 0.28, "triangle", 0.13, 0.31);
    },
    defeat: () => {
      tone(280, 0.18, "sawtooth", 0.1, 0);
      tone(190, 0.3, "sawtooth", 0.1, 0.18);
    }
  };
})();
