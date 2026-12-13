// Small synthesized soundtrack: tanpura-like drone, ghungroo bells + floor thump on stamps,
// a whoosh for the turn and a shimmer at the climax. No audio files needed.
export function createAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return { unlock() {}, setActive() {}, event() {}, toggle() { return false; } };
  const ac = new AC();
  const master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
  let muted = false, active = false;

  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  // drone (Sa, Pa, Sa')
  const droneGain = ac.createGain(); droneGain.gain.value = 0.05;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.7;
  droneGain.connect(lp); lp.connect(master);
  for (const [f, g] of [[130.81, 0.5], [196.0, 0.32], [261.63, 0.26], [130.81 * 1.003, 0.4]]) {
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const og = ac.createGain(); og.gain.value = g;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.13 + Math.random() * 0.2;
    const lg = ac.createGain(); lg.gain.value = g * 0.4; lfo.connect(lg); lg.connect(og.gain);
    o.connect(og); og.connect(droneGain); o.start(); lfo.start();
  }

  function bells(t0, amt = 1) {
    for (let i = 0; i < 7; i++) {
      const o = ac.createOscillator(); o.type = 'sine';
      o.frequency.value = 2600 + Math.random() * 4200;
      const g = ac.createGain(); const st = t0 + Math.random() * 0.04;
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.05 * amt, st + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, st + 0.35);
      o.connect(g); g.connect(master); o.start(st); o.stop(st + 0.4);
    }
    const n = ac.createBufferSource(); n.buffer = noise;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
    const g = ac.createGain(); g.gain.setValueAtTime(0.12 * amt, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
    n.connect(hp); hp.connect(g); g.connect(master); n.start(t0); n.stop(t0 + 0.2);
  }
  function thump(t0, amt = 1) {
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(48, t0 + 0.16);
    const g = ac.createGain(); g.gain.setValueAtTime(0.55 * amt, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.3);
  }
  function whoosh(t0, dur = 1.4, amt = 1) {
    const n = ac.createBufferSource(); n.buffer = noise; n.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(300, t0); bp.frequency.exponentialRampToValueAtTime(2200, t0 + dur * 0.5); bp.frequency.exponentialRampToValueAtTime(400, t0 + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.16 * amt, t0 + dur * 0.5); g.gain.linearRampToValueAtTime(0, t0 + dur);
    n.connect(bp); bp.connect(g); g.connect(master); n.start(t0); n.stop(t0 + dur + 0.05);
  }
  function shimmer(t0) {
    for (let i = 0; i < 18; i++) bells(t0 + i * 0.09, 0.5);
    whoosh(t0, 3, 0.7);
  }

  return {
    unlock() { if (ac.state !== 'running') ac.resume(); },
    setActive(on) {
      active = on;
      const now = ac.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(on && !muted ? 0.9 : 0, now, 0.25);
    },
    toggle() { muted = !muted; this.setActive(active); return !muted; },
    event(name, d = {}) {
      if (!active || muted) return;
      const t0 = ac.currentTime + 0.01;
      if (name === 'stamp') { thump(t0, d.power || 1); bells(t0, d.power || 1); }
      else if (name === 'turn') whoosh(t0, 1.5);
      else if (name === 'kick') { whoosh(t0, 0.8, 0.8); bells(t0 + 0.05, 0.7); }
      else if (name === 'climax') shimmer(t0);
      else if (name === 'awake') bells(t0, 0.4);
    },
  };
}
