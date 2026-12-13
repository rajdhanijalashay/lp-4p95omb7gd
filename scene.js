// "Marusthali" — a living desert painting.
// One deterministic renderer: render(0) IS the printed painting, so the AR overlay
// lines up with the print exactly, then the same scene comes alive.

export const W = 1536, H = 1024;
export const LOOP = 32;

// ---------------------------------------------------------------- utilities
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const TAU = Math.PI * 2;
function lerpAngle(a, b, t) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const dirv = (a) => ({ x: Math.sin(a), y: Math.cos(a) }); // a=0 down, +PI/2 right, PI up
const add = (p, v, s = 1) => ({ x: p.x + v.x * s, y: p.y + v.y * s });
const mix = (p, q, t) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) });

const C = {
  skin: '#a9623a', skinL: '#dc9a68', skinD: '#5f2f17',
  cloth: '#7b1a17', clothL: '#b8402a', clothD: '#420c0b',
  gold: '#e0ac45', goldL: '#ffe7a3', goldD: '#80520f',
  hair: '#22100a', line: '#331206', alta: '#b0121a', jasmine: '#fff3df',
};
const LIGHT = { x: -0.6, y: -0.8 }; // light comes from the upper-left (the sun)
const SUN = { x: 300, y: 188, r: 56 };
const PAD = 180; // horizontal padding: room for wind distortion and for 3D parallax
const SKY_TOP = 300; // extra sky painted above the frame, seen only in 3D

// ---------------------------------------------------------------- landscape
const RIDGES = [
  { y: 572, amp: 46, f0: 0.0047, f1: 0.0021, body: '#e99a5a', light: '#f8c48a', dark: '#c9733d', haze: 0.32 },
  { y: 648, amp: 88, f0: 0.0031, f1: 0.0017, body: '#e38a4a', light: '#f6b675', dark: '#ad5226', haze: 0.16 },
  { y: 742, amp: 92, f0: 0.0024, f1: 0.0013, body: '#de7f3f', light: '#f6b06a', dark: '#9c4420', haze: 0.05 },
  { y: 846, amp: 62, f0: 0.0019, f1: 0.0011, body: '#e3863f', light: '#f8b86f', dark: '#963f1b', haze: 0 },
];

function crestFn(r, seed) {
  const rnd = mulberry32(seed);
  const p0 = rnd() * TAU, p1 = rnd() * TAU, p2 = rnd() * TAU;
  return (x) => {
    const s = Math.abs(Math.sin(x * r.f0 + p0));
    const h = Math.pow(1 - s, 1.35) * (0.62 + 0.38 * Math.sin(x * r.f1 + p1)) + 0.08 * Math.sin(x * 0.019 + p2);
    return r.y - r.amp * h;
  };
}

function paintSky(ctx) {
  const rnd = mulberry32(11);
  const w = W + PAD * 2;
  ctx.save();
  ctx.translate(PAD, SKY_TOP);
  const g = ctx.createLinearGradient(0, 0, 0, 660);
  g.addColorStop(0, '#962914'); g.addColorStop(0.38, '#c2421d'); g.addColorStop(0.72, '#e0712e'); g.addColorStop(1, '#f3a85b');
  ctx.fillStyle = g; ctx.fillRect(-PAD, -SKY_TOP, w, 660 + SKY_TOP);

  let rg = ctx.createRadialGradient(SUN.x, SUN.y, 20, SUN.x, SUN.y, 360);
  rg.addColorStop(0, 'rgba(255,214,150,0.55)'); rg.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = rg; ctx.fillRect(-PAD, -SKY_TOP, w, 660 + SKY_TOP);

  // broad diagonal wind bands
  const th = -0.56, ux = Math.cos(th), uy = Math.sin(th), vx = -uy, vy = ux;
  for (let s = -520, i = 0; s < 1700; i++) {
    const dw = 30 + rnd() * 34, lw = 14 + rnd() * 18, gap = 14 + rnd() * 28;
    const bands = [[s, dw, 'rgba(132,32,15,0.52)'], [s + dw + 6, lw, 'rgba(250,165,95,0.32)']];
    for (const [s0, bw, col] of bands) {
      const ph1 = rnd() * 9, ph2 = rnd() * 9;
      ctx.beginPath();
      for (let t = -1900; t <= 1900; t += 30) {
        const n = 7 * Math.sin(t * 0.009 + ph1) + 3 * Math.sin(t * 0.031 + ph2);
        const x = ux * t + vx * (s0 + n), y = uy * t + vy * (s0 + n);
        t === -1900 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      for (let t = 1900; t >= -1900; t -= 30) {
        const n = 6 * Math.sin(t * 0.011 + ph2) + 3 * Math.sin(t * 0.027 + ph1);
        const x = ux * t + vx * (s0 + bw + n), y = uy * t + vy * (s0 + bw + n);
        ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    }
    s += dw + lw + gap;
  }

  // woven brush hatching (rich texture = strong tracking features)
  const cols = ['#76200f', '#a3321a', '#cf5528', '#ee8846', '#ffc17c'];
  const buckets = cols.map(() => [[], [], []]);
  for (let k = 0; k < 21000; k++) {
    const x = -PAD + rnd() * w, y = -SKY_TOP + rnd() * (650 + SKY_TOP);
    const ci = Math.min(4, Math.max(0, Math.floor(rnd() * rnd() * 5 + (y / 650) * 2.2)));
    buckets[ci][Math.floor(rnd() * 3)].push([x, y, 8 + rnd() * 26, th + (rnd() - 0.5) * 0.12, 0.8 + rnd() * 2]);
  }
  ctx.lineCap = 'round';
  buckets.forEach((bs, ci) => bs.forEach((arr, ai) => {
    ctx.strokeStyle = cols[ci]; ctx.globalAlpha = 0.12 + ai * 0.09;
    for (const [x, y, l, a, lw] of arr) {
      ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
  }));
  ctx.globalAlpha = 1;

  // sun
  rg = ctx.createRadialGradient(SUN.x, SUN.y, SUN.r * 0.6, SUN.x, SUN.y, SUN.r * 2.4);
  rg.addColorStop(0, 'rgba(255,236,190,0.6)'); rg.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(SUN.x, SUN.y, SUN.r * 2.4, 0, TAU); ctx.fill();
  const sg = ctx.createRadialGradient(SUN.x - 14, SUN.y - 16, 4, SUN.x, SUN.y, SUN.r);
  sg.addColorStop(0, '#fff8e2'); sg.addColorStop(0.65, '#ffdc9c'); sg.addColorStop(1, '#f5b064');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(SUN.x, SUN.y, SUN.r, 0, TAU); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(224,112,44,0.22)'; ctx.lineWidth = 4;
  for (let i = -7; i <= 7; i++) {
    ctx.beginPath(); ctx.moveTo(SUN.x - 70, SUN.y + i * 9 + 30); ctx.lineTo(SUN.x + 70, SUN.y + i * 9 - 14); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,232,185,0.35)'; ctx.lineWidth = 2;
  for (const rr of [66, 78, 93]) { ctx.beginPath(); ctx.arc(SUN.x, SUN.y, rr, 0, TAU); ctx.stroke(); }

  // fine grain speckle
  for (let k = 0; k < 40000; k++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(90,20,6,0.16)' : 'rgba(255,214,160,0.16)';
    ctx.fillRect(-PAD + rnd() * w, -SKY_TOP + rnd() * (650 + SKY_TOP), 1.3, 1.3);
  }
  ctx.restore();
}

function paintLand(ctxFor, crests) {
  if (typeof ctxFor !== 'function') { const c0 = ctxFor; ctxFor = () => c0; }
  const rnd = mulberry32(23);
  const w = W + PAD * 2;
  RIDGES.forEach((r, ri) => {
    const ctx = ctxFor(ri);
    ctx.save(); ctx.translate(PAD, 0);
    const cf = crests[ri].fn;
    const pts = [];
    for (let x = -PAD - 8; x <= W + PAD + 8; x += 4) pts.push([x, cf(x)]);
    const body = new Path2D();
    body.moveTo(pts[0][0], H + 2);
    for (const [x, y] of pts) body.lineTo(x, y);
    body.lineTo(pts[pts.length - 1][0], H + 2); body.closePath();
    const g = ctx.createLinearGradient(0, r.y - r.amp, 0, r.y + 160);
    g.addColorStop(0, r.light); g.addColorStop(0.45, r.body); g.addColorStop(1, r.dark);
    ctx.fillStyle = g; ctx.fill(body);

    ctx.save(); ctx.clip(body);
    // lee-side shadows (slopes facing away from the sun)
    ctx.beginPath();
    const sh = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const slope = (pts[i + 1][1] - pts[i][1]) / 4;
      sh.push(clamp(slope * 120, 0, 60 + r.amp * 1.2));
    }
    for (let i = 1; i < sh.length - 1; i++) sh[i] = (sh[i - 1] + sh[i] * 2 + sh[i + 1]) / 4;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < sh.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    for (let i = sh.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + sh[i]);
    ctx.closePath();
    ctx.fillStyle = r.dark; ctx.globalAlpha = 0.38; ctx.fill();
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < sh.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    for (let i = sh.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + sh[i] * 0.55);
    ctx.closePath(); ctx.globalAlpha = 0.32; ctx.fill(); ctx.globalAlpha = 1;

    // wind ripples following the crest
    const n = ri === 3 ? 34 : 16;
    for (let k = 1; k < n; k++) {
      const off = ri === 3 ? 7 + k * k * 0.34 + k * 5 : k * (7 + ri * 2.5);
      const amp = 1.6 + k * 0.12, ph = rnd() * 9, fr = 0.035 + rnd() * 0.03;
      for (const [col, dy, a] of [[r.dark, 0, 0.3], [r.light, 1.8, 0.32]]) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 2) {
          const [x, y] = pts[i];
          const yy = y + off + dy + amp * Math.sin(x * fr + ph) + 2.5 * Math.sin(x * 0.011 + ph * 0.7);
          i === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
        }
        ctx.strokeStyle = col; ctx.globalAlpha = a * (1 - k / n * 0.5); ctx.lineWidth = ri === 3 ? 1.1 + k * 0.05 : 1; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // sand speckle
    for (let k = 0; k < 9000; k++) {
      const x = -PAD + rnd() * w, y = r.y - r.amp + rnd() * (H - r.y + r.amp);
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(110,40,12,0.2)' : 'rgba(255,225,180,0.22)';
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    ctx.restore();

    // crest highlight
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = r.light; ctx.globalAlpha = 0.85; ctx.lineWidth = 1.6; ctx.stroke(); ctx.globalAlpha = 1;
    if (r.haze) { ctx.save(); ctx.clip(body); ctx.fillStyle = `rgba(244,172,100,${r.haze})`; ctx.fillRect(-PAD, 0, w, H); ctx.restore(); }

    if (ri === 1) { let bx = 1180, by = cf(1180); for (let x = 1120; x < 1330; x += 4) if (cf(x) < by) { by = cf(x); bx = x; } paintKhejri(ctx, bx + 40, cf(bx + 40) + 4, rnd); }
    if (ri === 3) paintForeground(ctx, rnd);
    ctx.restore();
  });
}

function paintKhejri(ctx, x, y, rnd) {
  ctx.save();
  ctx.strokeStyle = '#6b2a12'; ctx.fillStyle = '#6b2a12'; ctx.lineCap = 'round';
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 3, y - 26, x + 2, y - 46); ctx.stroke();
  const arms = [[-40, -62], [-18, -72], [10, -74], [36, -64], [52, -56]];
  ctx.lineWidth = 2.4;
  for (const [dx, dy] of arms) { ctx.beginPath(); ctx.moveTo(x + 2, y - 44); ctx.quadraticCurveTo(x + dx * 0.4, y + dy * 0.8, x + dx, y + dy); ctx.stroke(); }
  for (let k = 0; k < 420; k++) {
    const a = rnd() * Math.PI, rr = Math.sqrt(rnd());
    const px = x + 6 + Math.cos(a) * 62 * rr * (rnd() < 0.5 ? -1 : 1), py = y - 66 - Math.sin(a) * 20 * rr;
    ctx.globalAlpha = 0.35 + rnd() * 0.4; ctx.beginPath(); ctx.arc(px, py, 1.5 + rnd() * 2.2, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function paintForeground(ctx, rnd) {
  // pebbles
  for (let k = 0; k < 46; k++) {
    const x = rnd() * W, y = 830 + rnd() * 185;
    if (Math.abs(x - 768) < 170 && y < 960) continue;
    const r = 2 + rnd() * 5 * (y - 780) / 240;
    ctx.fillStyle = 'rgba(90,32,10,0.35)'; ctx.beginPath(); ctx.ellipse(x + r * 0.5, y + r * 0.35, r * 1.2, r * 0.55, 0, 0, TAU); ctx.fill();
    const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    g.addColorStop(0, '#f2c08a'); g.addColorStop(1, '#8e4520');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.68, 0, 0, TAU); ctx.fill();
  }
  // soft trough under the dancer
  const g = ctx.createRadialGradient(768, 912, 10, 768, 912, 230);
  g.addColorStop(0, 'rgba(255,214,160,0.28)'); g.addColorStop(1, 'rgba(255,214,160,0)');
  ctx.fillStyle = g; ctx.fillRect(500, 760, 540, 264);
}

function paintGrain(ctx) {
  const rnd = mulberry32(77);
  for (let k = 0; k < 52000; k++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(40,8,0,0.07)' : 'rgba(255,240,215,0.07)';
    ctx.fillRect(rnd() * W, rnd() * H, 1.2, 1.2);
  }
  ctx.strokeStyle = 'rgba(60,15,0,0.035)'; ctx.lineWidth = 1;
  for (let x = -H; x < W; x += 5) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke(); }
  const v = ctx.createRadialGradient(W / 2, H * 0.52, H * 0.42, W / 2, H * 0.52, W * 0.72);
  v.addColorStop(0, 'rgba(40,6,0,0)'); v.addColorStop(1, 'rgba(40,6,0,0.42)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- vegetation (animated sway)
function makeShrub(seed, x, y, sc) {
  const rnd = mulberry32(seed);
  const segs = [];
  function grow(depth, a, len, parent) {
    const s = { a, len, depth, kids: [], leaves: [] };
    if (parent) parent.kids.push(s); else segs.push(s);
    if (depth < 3) {
      const n = depth === 0 ? 4 : 2 + Math.floor(rnd() * 2);
      for (let i = 0; i < n; i++) grow(depth + 1, (rnd() - 0.5) * (depth === 0 ? 2.2 : 1.3), len * (0.55 + rnd() * 0.25), s);
    } else for (let i = 0; i < 5; i++) s.leaves.push([rnd(), (rnd() - 0.5) * 6, 1.3 + rnd() * 1.6]);
    return s;
  }
  grow(0, 0, 34, null);
  return { x, y, sc, segs, ph: rnd() * 9 };
}
function drawShrub(c, s, sway, t) {
  c.save(); c.translate(s.x, s.y); c.scale(s.sc, s.sc);
  c.strokeStyle = '#4a1d0c'; c.fillStyle = '#5c3a14'; c.lineCap = 'round';
  const draw = (seg, x, y, base) => {
    const a = base + seg.a + sway * (seg.depth + 1) * 0.06 * (1 + 0.4 * Math.sin(t * 3.1 + s.ph + seg.depth));
    const ex = x + Math.sin(a) * seg.len, ey = y - Math.cos(a) * seg.len;
    c.lineWidth = 3.2 - seg.depth * 0.8; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
    for (const [u, o, r] of seg.leaves) { c.beginPath(); c.arc(lerp(x, ex, 0.4 + u * 0.6) + o, lerp(y, ey, 0.4 + u * 0.6), r, 0, TAU); c.fill(); }
    for (const k of seg.kids) draw(k, ex, ey, a * 0.6);
  };
  for (const sg of s.segs) draw(sg, 0, 0, 0);
  c.restore();
}
function makeTuft(seed, x, y, sc) {
  const rnd = mulberry32(seed); const blades = [];
  for (let i = 0; i < 9; i++) blades.push([(rnd() - 0.5) * 14, 18 + rnd() * 22, (rnd() - 0.5) * 0.9]);
  return { x, y, sc, blades };
}
function drawTuft(c, tf, sway) {
  c.save(); c.translate(tf.x, tf.y); c.scale(tf.sc, tf.sc);
  c.strokeStyle = '#6a3a12'; c.lineWidth = 1.6; c.lineCap = 'round';
  for (const [ox, h, lean] of tf.blades) {
    const tx = ox + Math.sin(lean) * h + sway * h * 0.35, ty = -Math.cos(lean) * h;
    c.beginPath(); c.moveTo(ox * 0.3, 0); c.quadraticCurveTo(ox * 0.6, ty * 0.6, tx, ty); c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------- the dancer rig
const BASE = { x: 768, y: 622 };
export const DS = 1.28, GND = { x: 768, y: 908 }; // dancer scale about her ground point
export const toW = (q) => ({ x: GND.x + (q.x - GND.x) * DS, y: GND.y + (q.y - GND.y) * DS });
const UA = 98, FA = 90, TH = 130, SH = 128;
const PI = Math.PI;

// arms are FK: [upperArmAngle, elbowBend, handAngle(absolute), mudra 0..1]
// legs are IK: foot target [x, y] relative to BASE, foot angle
function pose(o) {
  return Object.assign({
    rx: 0, ry: 0, hip: 0, spine: 0, head: 0, slide: 0, eye: 0, brow: 0,
    aL: [-0.35, 2.367, PI, 0, 0.8], aR: [0.35, -2.367, PI, 0, 0.8],
    fL: [-14, 262], fR: [14, 262], faL: -0.55, faR: 0.55,
  }, o);
}
const mirrorArm = (a) => [-a[0], -a[1], -a[2], a[3], a[4] || 0];
function mirror(p) {
  return pose({
    rx: -p.rx, ry: p.ry, hip: -p.hip, spine: -p.spine, head: -p.head, slide: -p.slide, eye: -p.eye, brow: p.brow,
    aL: mirrorArm(p.aR), aR: mirrorArm(p.aL), fL: [-p.fR[0], p.fR[1]], fR: [-p.fL[0], p.fL[1]], faL: -p.faR, faR: -p.faL,
  });
}
const REST = pose({});
const ARA = pose({ ry: 52, aL: [-1.62, -0.05, PI + 0.42, 0, 0], aR: [1.62, 0.05, PI - 0.42, 0, 0], fL: [-42, 264], fR: [42, 264], faL: -1.05, faR: 1.05 });
const SWEEP_L = pose({
  ry: 52, spine: 0.08, head: -0.14, eye: -1, brow: 0.6,
  aL: [-2.5, 0.16, -2.62, 1, 0], aR: [0.3, -2.36, -PI / 2, 0, 0.5],
  fL: [-42, 264], fR: [42, 264], faL: -1.05, faR: 1.05,
});
const SWEEP_R = mirror(SWEEP_L);
const NATA = pose({
  rx: -18, ry: 34, hip: -0.1, spine: -0.13, head: 0.2, eye: 1, brow: 0.4,
  aL: [1.3, 0.15, 1.62, 0, 0.3], aR: [1.75, 1.34, PI - 0.1, 0, 0],
  fL: [-28, 262], faL: -0.8, fR: [214, 122], faR: 1.36,
});
const CLIMAX = pose({
  ry: -8, brow: 1, aL: [-2.95, -1.03, PI, 0, 0.8], aR: [2.95, 1.03, PI, 0, 0.8],
  fL: [-12, 268], fR: [12, 268], faL: -0.22, faR: 0.22,
});
const STAR = pose({ ry: 8, brow: 0.8, aL: [-2.45, -0.05, -2.6, 0.6, 0], aR: [2.45, 0.05, 2.6, 0.6, 0], fL: [-122, 262], fR: [122, 262], faL: -1.3, faR: 1.3 });
const PREP = pose({ ry: 74, brow: 0.5, aL: [-0.55, 0.25, 0.2, 0, 0], aR: [0.55, -0.25, -0.2, 0, 0], fL: [-44, 264], fR: [44, 264], faL: -1.05, faR: 1.05 });
const LEAP = pose({ ry: -34, brow: 1, aL: [-2.35, -0.1, -2.55, 1, 0], aR: [2.35, 0.1, 2.55, 1, 0], fL: [-205, 175], fR: [205, 175], faL: -1.75, faR: 1.75 });
const BOW = pose({ ry: 14, brow: 0.6 });
const WAVE = pose({ brow: 0.8, head: 0.08, aR: [2.35, 0.55, PI - 0.15, 0.7, 0] });
const KEYS = [
  [0, REST], [1.3, REST], [2.5, ARA], [6.5, ARA], [7.4, SWEEP_L], [8.2, SWEEP_L], [9.0, SWEEP_R], [9.8, SWEEP_R],
  [10.5, ARA], [12.1, ARA], [12.8, STAR], [16.3, STAR], [17.0, PREP], [17.5, PREP], [18.1, LEAP], [18.8, BOW], [20.0, BOW],
  [20.8, WAVE], [22.8, WAVE], [23.4, PREP], [23.8, PREP], [24.4, LEAP], [25.0, ARA], [26.6, ARA], [27.4, CLIMAX], [29.6, CLIMAX],
  [30.8, REST], [LOOP, REST],
];
void NATA;
const ANG = new Set(['hip', 'spine', 'head']);
function lerpPose(a, b, t) {
  const o = {};
  for (const k in a) {
    const va = a[k], vb = b[k];
    if (Array.isArray(va)) {
      o[k] = va.map((x, i) => (k[0] === 'a' && i === 2 ? lerpAngle(x, vb[i], t) : lerp(x || 0, vb[i] || 0, t)));
    } else o[k] = ANG.has(k) ? lerp(va, vb, t) : lerp(va, vb, t);
  }
  return o;
}
const STAMPS = [];
for (let i = 0; i < 8; i++) STAMPS.push([2.95 + i * 0.45, i % 2 ? 'R' : 'L', 1]);
for (let i = 0; i < 5; i++) STAMPS.push([25.2 + i * 0.28, i % 2 ? 'L' : 'R', 0.8]);
const BLINKS = [0.95, 5.3, 10.1, 17.2, 22.4, 26.8, 31.0];
const TURN = [10.55, 12.05];
export const OUT_Z = 0.2; // how far she comes out of the painting (painting widths)

// where the whole figure is on the stage: cartwheels, leaps out of the painting and back
export function stage(t) {
  t = ((t % LOOP) + LOOP) % LOOP;
  const c1 = ease(smooth(13.0, 14.4, t)), c2 = ease(smooth(14.8, 16.2, t));
  const rot = -TAU * c1 + TAU * c2;
  let lift = 62 * Math.abs(Math.sin(rot));
  const uo = clamp((t - 17.55) / 1.25, 0, 1), ub = clamp((t - 23.75) / 1.25, 0, 1);
  lift += Math.sin(PI * uo) * 200 + Math.sin(PI * ub) * 200;
  const z = OUT_Z * (ease(uo) - ease(ub));
  // forward somersault toward the viewer on the way out, back-flip on the way in
  const flip = TAU * ease(clamp((uo - 0.1) / 0.8, 0, 1)) - TAU * ease(clamp((ub - 0.1) / 0.8, 0, 1));
  return { dx: 330 * (c1 - c2), lift, rot, z, flip, out: z / OUT_Z };
}

function liftAt(t, foot) {
  let h = 0;
  for (const [ts, f, s] of STAMPS) {
    if (f !== foot) continue;
    const d = s < 1 ? 0.2 : 0.26;
    if (t > ts - d && t < ts) { const u = (t - (ts - d)) / d; h = Math.max(h, Math.sin(PI * Math.pow(u, 0.75)) * 40 * s); }
  }
  return h;
}

export function choreo(t) {
  t = ((t % LOOP) + LOOP) % LOOP;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= t) i++;
  const [t0, p0] = KEYS[i], [t1, p1] = KEYS[i + 1];
  const p = lerpPose(p0, p1, ease(clamp((t - t0) / (t1 - t0), 0, 1)));
  // stamps (tatta adavu): foot lifts and strikes, body bounces
  const lL = liftAt(t, 'L'), lR = liftAt(t, 'R');
  p.fL = [p.fL[0], p.fL[1] - lL]; p.fR = [p.fR[0], p.fR[1] - lR];
  p.ry += (lL + lR) * 0.06;
  // attami: sideways head slide on the beat, eyes following
  const tat = smooth(2.6, 3.0, t) * (1 - smooth(6.3, 6.6, t)) + smooth(25.0, 25.2, t) * (1 - smooth(26.4, 26.6, t)) * 0.8;
  p.slide += 7 * Math.sin(TAU * (t - 2.95) / 0.9) * tat;
  p.eye += 0.9 * Math.sin(TAU * (t - 2.95) / 0.9) * tat;
  p.head += 0.05 * Math.sin(TAU * (t - 2.95) / 0.9) * tat;
  // breathing and living sway
  const life = smooth(0, 1.2, t) * (1 - smooth(LOOP - 1, LOOP, t));
  p.spine += 0.012 * Math.sin(t * 1.7) * life;
  p.ry += 1.6 * Math.sin(t * 2.3) * life;
  // eyes come alive at the start
  p.eye += life * (t < 2.5 ? 0.8 * Math.sin(t * 2.4) : 0) * (1 - smooth(1.8, 2.5, t));
  // blink
  let open = 1;
  for (const b of BLINKS) { const d = Math.abs(t - b); if (d < 0.09) open = Math.min(open, d / 0.09); }
  p.open = open;
  // turn
  const tu = smooth(TURN[0], TURN[1], t);
  p.turn = ease(tu) * TAU;
  p.spin = Math.sin(PI * tu); // 0..1..0 speed envelope
  // bow (nod) out in front of the viewer, then a wave
  const bw = smooth(18.8, 19.0, t) * (1 - smooth(19.8, 20.0, t));
  p.ry += 12 * Math.sin(PI * clamp((t - 18.8) / 1.2, 0, 1)) * bw;
  const wv = smooth(20.6, 21.0, t) * (1 - smooth(22.6, 22.9, t));
  p.aR[1] += 0.45 * Math.sin(t * 9) * wv; p.aR[2] += 0.3 * Math.sin(t * 9) * wv;
  p.lookW = smooth(18.2, 18.9, t) * (1 - smooth(23.3, 23.8, t)) + 0.6 * smooth(30.6, 31.2, t);
  p.lifts = [lL, lR];
  return p;
}

function solve(p) {
  const pel = { x: BASE.x + p.rx, y: BASE.y + p.ry };
  const rot = (a, x, y) => ({ x: pel.x + x * Math.cos(a) - y * Math.sin(a), y: pel.y + x * Math.sin(a) + y * Math.cos(a) });
  const T = (x, y) => rot(p.spine, x, y);
  const Hp = (x, y) => rot(p.hip, x, y);
  const J = { p, pel, T };
  J.shL = T(-56, -166); J.shR = T(56, -166);
  J.neck = T(0, -172);
  const ha = p.spine + p.head * 0.35;
  J.hc = { x: J.neck.x + Math.sin(ha) * 42 + p.slide, y: J.neck.y - Math.cos(ha) * 42 };
  J.headAng = p.spine + p.head;
  J.hipL = Hp(-30, 8); J.hipR = Hp(30, 8);
  const arm = (sh, a) => {
    const e = add(sh, dirv(a[0] + p.spine), UA);
    const w = add(e, dirv(a[0] + a[1] + p.spine), FA);
    return { s: sh, e, w, ha: a[2] + p.spine, m: a[3], edge: a[4] || 0 };
  };
  J.armL = arm(J.shL, p.aL); J.armR = arm(J.shR, p.aR);
  const leg = (hip, f, bend) => {
    let tx = BASE.x + f[0], ty = BASE.y + f[1];
    let dx = tx - hip.x, dy = ty - hip.y, d = Math.hypot(dx, dy);
    const mx = TH + SH - 0.6;
    if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
    const base = Math.atan2(dy, dx);
    const A = Math.acos(clamp((TH * TH + d * d - SH * SH) / (2 * TH * d), -1, 1));
    const k = { x: hip.x + Math.cos(base + bend * A) * TH, y: hip.y + Math.sin(base + bend * A) * TH };
    return { h: hip, k, a: { x: hip.x + dx, y: hip.y + dy } };
  };
  J.legL = leg(J.hipL, p.fL, 1); J.legR = leg(J.hipR, p.fR, -1);
  J.legL.fa = p.faL; J.legR.fa = p.faR;
  return J;
}

// ---- drawing primitives
function capsule(c, a, b, wa, wb) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, ang = Math.atan2(dy, dx);
  c.beginPath();
  c.moveTo(a.x + nx * wa, a.y + ny * wa);
  c.lineTo(b.x + nx * wb, b.y + ny * wb);
  c.arc(b.x, b.y, wb, ang + PI / 2, ang - PI / 2, true);
  c.lineTo(a.x - nx * wa, a.y - ny * wa);
  c.arc(a.x, a.y, wa, ang - PI / 2, ang + PI / 2, true);
  c.closePath();
}
function shadeSeg(c, a, b, w, base, light, dark) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
  let nx = -dy / L, ny = dx / L;
  if (nx * LIGHT.x + ny * LIGHT.y < 0) { nx = -nx; ny = -ny; }
  const m = mix(a, b, 0.5);
  const g = c.createLinearGradient(m.x + nx * w, m.y + ny * w, m.x - nx * w, m.y - ny * w);
  g.addColorStop(0, light); g.addColorStop(0.42, base); g.addColorStop(1, dark);
  return g;
}
function limb(c, a, b, wa, wb, base, light, dark) {
  capsule(c, a, b, wa, wb);
  c.fillStyle = shadeSeg(c, a, b, Math.max(wa, wb), base, light, dark); c.fill();
  c.strokeStyle = C.line; c.lineWidth = 1.3; c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1;
}
function band(c, a, b, u, w, col, lw) {
  const p = mix(a, b, u), dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath(); c.moveTo(p.x + nx * w, p.y + ny * w); c.lineTo(p.x - nx * w, p.y - ny * w); c.stroke();
}
function gem(c, x, y, r, sparks) {
  c.fillStyle = C.goldD; c.beginPath(); c.arc(x, y, r + 0.9, 0, TAU); c.fill();
  c.fillStyle = C.gold; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.fillStyle = C.goldL; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.4, 0, TAU); c.fill();
  if (sparks) sparks.push([x, y]);
}

function drawHand(c, w, a, mudra, side, edge = 0) {
  c.save(); c.translate(w.x, w.y); c.rotate(Math.atan2(Math.cos(a), Math.sin(a)));
  // +x along the fingers, +y across the palm
  const g = c.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, C.skinL); g.addColorStop(1, C.skin);
  c.fillStyle = g; c.strokeStyle = C.line; c.lineWidth = 1;
  const lens = [14, 17, 16, 12.5];
  const ew = 1 - edge * 0.62;
  for (let i = 0; i < 4; i++) {
    const off = (-4.6 + i * 3.05) * (1 + mudra * 0.35) * ew;
    const fa = (i - 1.5) * (0.04 + mudra * 0.36);
    const b = { x: 17, y: off }, e = { x: 17 + Math.cos(fa) * lens[i], y: off + Math.sin(fa) * lens[i] };
    capsule(c, b, e, 2.1, 1.65); c.fill(); c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
    c.fillStyle = C.alta; c.beginPath(); c.arc(e.x, e.y, 1.6, 0, TAU); c.fill(); c.fillStyle = g;
  }
  const ta = side * (0.75 + mudra * 0.4) * (1 - edge * 0.7);
  capsule(c, { x: 7, y: 5.5 * side * ew }, { x: 7 + Math.cos(ta) * 11, y: 5.5 * side * ew + Math.sin(ta) * 11 }, 2.6, 2); c.fill(); c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
  c.beginPath(); c.ellipse(10, 0, 10.5, 7.2 * ew, 0, 0, TAU); c.fill(); c.globalAlpha = 0.6; c.stroke(); c.globalAlpha = 1;
  if (edge < 0.6) { c.fillStyle = `rgba(176,18,26,${0.75 * (1 - edge / 0.6)})`; c.beginPath(); c.arc(10.5, 0, 3.3 * ew, 0, TAU); c.fill(); }
  c.restore();
}

function drawArm(c, A, side, sparks) {
  const { s, e, w } = A;
  limb(c, s, e, 12.5, 10.5, C.skin, C.skinL, C.skinD);
  const sl = mix(s, e, 0.42);
  limb(c, s, sl, 15.5, 13.5, C.cloth, C.clothL, C.clothD);
  band(c, s, e, 0.42, 13.5, C.gold, 3.6);
  band(c, s, e, 0.64, 11.5, C.gold, 3.2); band(c, s, e, 0.64, 11.5, C.goldL, 1);
  limb(c, e, w, 10.5, 7.6, C.skin, C.skinL, C.skinD);
  for (const u of [0.78, 0.85, 0.92]) band(c, e, w, u, 9, C.gold, 2.4);
  sparks.push([lerp(e.x, w.x, 0.85), lerp(e.y, w.y, 0.85)]);
  drawHand(c, w, A.ha, A.m, side, A.edge);
}

function drawFoot(c, ank, fa, jingle, sparks) {
  const d = dirv(fa), ang = Math.atan2(d.y, d.x);
  const ctr = add(ank, d, 14);
  const g = c.createLinearGradient(ctr.x - 10, ctr.y - 10, ctr.x + 10, ctr.y + 10);
  g.addColorStop(0, C.skinL); g.addColorStop(1, C.skinD);
  c.fillStyle = g; c.beginPath(); c.ellipse(ctr.x, ctr.y, 18, 8.5, ang, 0, TAU); c.fill();
  c.strokeStyle = C.alta; c.lineWidth = 2.2; c.beginPath(); c.ellipse(ctr.x, ctr.y, 18, 8.5, ang, -1.1, 1.1); c.stroke();
  c.strokeStyle = C.line; c.lineWidth = 1; c.globalAlpha = 0.5; c.beginPath(); c.ellipse(ctr.x, ctr.y, 18, 8.5, ang, 0, TAU); c.stroke(); c.globalAlpha = 1;
  // ghungroo (ankle bells)
  const px = -d.y, py = d.x;
  for (let i = 0; i < 7; i++) {
    const o = (i - 3) * 3.3, j = jingle * Math.sin(i * 7.1 + jingle * 40) * 1.4;
    gem(c, ank.x + px * o + d.x * (2 + Math.abs(o) * 0.25) + j, ank.y + py * o + d.y * (2 + Math.abs(o) * 0.25) - Math.abs(j), 2.2, i === 3 ? sparks : null);
  }
}

function drawLeg(c, L) {
  limb(c, L.h, L.k, 20, 15, C.cloth, C.clothL, C.clothD);
  limb(c, L.k, L.a, 15, 9.5, C.cloth, C.clothL, C.clothD);
  band(c, L.k, L.a, 0.86, 11, C.gold, 4);
  band(c, L.k, L.a, 0.86, 11, C.goldL, 1);
}

export function skirtPath(J, flare) {
  const { legL, legR, T } = J;
  const wL = T(-27, -50), wR = T(27, -50), hL = T(-47, 6), hR = T(47, 6);
  const u = 0.62;
  const out = 22 + flare * 46;
  const hemL = mix(legL.k, legL.a, u), hemR = mix(legR.k, legR.a, u);
  hemL.x -= out; hemR.x += out; hemL.y -= flare * 30; hemR.y -= flare * 30;
  const hemC = { x: (hemL.x + hemR.x) / 2, y: Math.max(hemL.y, hemR.y) + 24 - flare * 10 };
  return { wL, wR, hL, hR, hemL, hemR, hemC, kL: legL.k, kR: legR.k };
}
function drawSkirt(c, J, flare, back) {
  const s = skirtPath(J, flare);
  const q = (u) => ({ // point on the hem bezier
    x: (1 - u) * (1 - u) * s.hemL.x + 2 * u * (1 - u) * s.hemC.x + u * u * s.hemR.x,
    y: (1 - u) * (1 - u) * s.hemL.y + 2 * u * (1 - u) * s.hemC.y + u * u * s.hemR.y,
  });
  const top = (u) => mix(s.wL, s.wR, u);
  const N = 18;
  const side = (p0, p1, k) => mix(mix(p0, p1, 0.5), k, 0.35);
  c.beginPath();
  c.moveTo(s.wL.x, s.wL.y);
  c.quadraticCurveTo(s.hL.x, s.hL.y, s.hL.x, s.hL.y + 6);
  const sL = side(s.hL, s.hemL, s.kL), sR = side(s.hR, s.hemR, s.kR);
  c.quadraticCurveTo(sL.x, sL.y, s.hemL.x, s.hemL.y);
  c.quadraticCurveTo(s.hemC.x, s.hemC.y, s.hemR.x, s.hemR.y);
  c.quadraticCurveTo(sR.x, sR.y, s.hR.x, s.hR.y + 6);
  c.quadraticCurveTo(s.hR.x, s.hR.y, s.wR.x, s.wR.y);
  c.closePath();
  c.save();
  c.fillStyle = C.cloth; c.fill();
  c.clip();
  // pleats fanning from the waist
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N;
    const a0 = top(0.15 + u0 * 0.7), a1 = top(0.15 + u1 * 0.7);
    const b0 = q(u0 - 0.06 + u0 * 0.12), b1 = q(u1 - 0.06 + u1 * 0.12);
    c.beginPath(); c.moveTo(a0.x, a0.y); c.lineTo(a1.x, a1.y); c.lineTo(b1.x + (b1.x - a1.x) * 0.2, b1.y + 12); c.lineTo(b0.x + (b0.x - a0.x) * 0.2, b0.y + 12); c.closePath();
    const lit = 0.5 + 0.5 * Math.cos(i * PI) ;
    const g = c.createLinearGradient(b0.x, b0.y, b1.x, b1.y);
    g.addColorStop(0, lit ? C.clothL : C.cloth); g.addColorStop(1, lit ? C.cloth : C.clothD);
    c.fillStyle = g; c.fill();
    if (!back) {
      c.strokeStyle = C.gold; c.globalAlpha = 0.75; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(a0.x, a0.y); c.lineTo(b0.x + (b0.x - a0.x) * 0.2, b0.y + 12); c.stroke(); c.globalAlpha = 1;
    }
  }
  // side shading (light from the left)
  const lg = c.createLinearGradient(s.hemL.x, 0, s.hemR.x, 0);
  lg.addColorStop(0, 'rgba(255,190,120,0.18)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(30,0,0,0.32)');
  c.fillStyle = lg; c.fillRect(s.hemL.x - 60, s.wL.y - 40, s.hemR.x - s.hemL.x + 120, 400);
  c.restore();
  // gold hem border
  c.beginPath(); c.moveTo(s.hemL.x, s.hemL.y); c.quadraticCurveTo(s.hemC.x, s.hemC.y, s.hemR.x, s.hemR.y);
  c.strokeStyle = C.goldD; c.lineWidth = 7; c.stroke();
  c.strokeStyle = C.gold; c.lineWidth = 5; c.stroke();
  c.strokeStyle = C.goldL; c.lineWidth = 1.2; c.stroke();
  c.strokeStyle = C.line; c.lineWidth = 1.2; c.globalAlpha = 0.5;
  c.beginPath(); c.moveTo(s.wL.x, s.wL.y); c.quadraticCurveTo(s.hL.x, s.hL.y, s.hL.x, s.hL.y + 6); c.quadraticCurveTo(sL.x, sL.y, s.hemL.x, s.hemL.y); c.stroke();
  c.beginPath(); c.moveTo(s.wR.x, s.wR.y); c.quadraticCurveTo(s.hR.x, s.hR.y, s.hR.x, s.hR.y + 6); c.quadraticCurveTo(sR.x, sR.y, s.hemR.x, s.hemR.y); c.stroke();
  c.globalAlpha = 1;
}

function torsoPath(c) {
  c.beginPath();
  c.moveTo(-38, 6);
  c.bezierCurveTo(-36, -20, -24, -38, -25, -55);
  c.bezierCurveTo(-26, -80, -42, -100, -42, -122);
  c.bezierCurveTo(-44, -145, -52, -150, -57, -160);
  c.quadraticCurveTo(-58, -173, -44, -175);
  c.lineTo(44, -175);
  c.quadraticCurveTo(58, -173, 57, -160);
  c.bezierCurveTo(52, -150, 44, -145, 42, -122);
  c.bezierCurveTo(42, -100, 26, -80, 25, -55);
  c.bezierCurveTo(24, -38, 36, -20, 38, 6);
  c.closePath();
}
function drawTorso(c, J, back, breath, sparks) {
  const { pel, p } = J;
  c.save(); c.translate(pel.x, pel.y); c.rotate(p.spine);
  torsoPath(c);
  let g = c.createLinearGradient(-50, 0, 50, 0);
  g.addColorStop(0, C.skinL); g.addColorStop(0.45, C.skin); g.addColorStop(1, C.skinD);
  c.fillStyle = g; c.fill();
  c.strokeStyle = C.line; c.lineWidth = 1.3; c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1;
  c.save(); torsoPath(c); c.clip();
  // blouse
  g = c.createLinearGradient(-50, 0, 50, 0);
  g.addColorStop(0, C.clothL); g.addColorStop(0.45, C.cloth); g.addColorStop(1, C.clothD);
  c.fillStyle = g;
  c.beginPath(); c.moveTo(-70, -182); c.lineTo(70, -182); c.lineTo(70, -98); c.quadraticCurveTo(0, -88 + breath, -70, -98); c.closePath(); c.fill();
  c.strokeStyle = C.gold; c.lineWidth = 3.4;
  c.beginPath(); c.moveTo(-70, -98); c.quadraticCurveTo(0, -88 + breath, 70, -98); c.stroke();
  if (!back) {
    // neckline
    g = c.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, C.skinL); g.addColorStop(1, C.skin);
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-30, -176); c.quadraticCurveTo(-24, -142, 0, -140 + breath * 0.3); c.quadraticCurveTo(24, -142, 30, -176); c.closePath(); c.fill();
    c.strokeStyle = C.gold; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-30, -176); c.quadraticCurveTo(-24, -142, 0, -140 + breath * 0.3); c.quadraticCurveTo(24, -142, 30, -176); c.stroke();
    // bust shading
    c.strokeStyle = 'rgba(40,4,4,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.arc(-17, -118, 17, 0.2, PI - 0.4); c.stroke();
    c.beginPath(); c.arc(17, -118, 17, 0.4, PI - 0.2); c.stroke();
    // pleated dhavani across the chest
    c.save();
    c.beginPath(); c.moveTo(-50, -178); c.lineTo(-24, -178); c.lineTo(36, -66); c.lineTo(14, -58); c.closePath();
    g = c.createLinearGradient(-40, -170, 30, -60); g.addColorStop(0, C.clothL); g.addColorStop(1, C.clothD);
    c.fillStyle = g; c.fill();
    c.clip();
    c.strokeStyle = 'rgba(255,200,120,0.35)'; c.lineWidth = 1;
    for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(-48 + k * 4.5, -178); c.lineTo(15 + k * 4, -60); c.stroke(); }
    c.restore();
    c.strokeStyle = C.gold; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-50, -178); c.lineTo(14, -58); c.moveTo(-24, -178); c.lineTo(36, -66); c.stroke();
  } else {
    c.strokeStyle = 'rgba(30,0,0,0.35)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -176); c.lineTo(0, -98); c.stroke();
  }
  // navel / midriff shading
  if (!back) { c.fillStyle = 'rgba(60,20,8,0.45)'; c.beginPath(); c.ellipse(0, -66, 1.6, 2.6, 0, 0, TAU); c.fill(); }
  c.restore();
  c.restore();
}
function drawBelt(c, J, sparks, back) {
  const { pel, p } = J;
  c.save(); c.translate(pel.x, pel.y); c.rotate(p.spine);
  c.beginPath(); c.moveTo(-28, -58); c.quadraticCurveTo(0, -46, 28, -58); c.lineTo(29, -46); c.quadraticCurveTo(0, -34, -29, -46); c.closePath();
  const g = c.createLinearGradient(0, -58, 0, -40); g.addColorStop(0, C.goldL); g.addColorStop(0.5, C.gold); g.addColorStop(1, C.goldD);
  c.fillStyle = g; c.fill(); c.strokeStyle = C.goldD; c.lineWidth = 1; c.stroke();
  for (let i = -3; i <= 3; i++) { c.fillStyle = C.goldD; c.beginPath(); c.arc(i * 7.5, -46 + Math.abs(i) * -0.9 + 2, 1.3, 0, TAU); c.fill(); }
  if (!back) {
    c.fillStyle = C.gold; c.beginPath(); c.ellipse(0, -47, 9, 7.5, 0, 0, TAU); c.fill();
    c.fillStyle = '#a3111c'; c.beginPath(); c.ellipse(0, -47, 5, 4, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,220,220,0.6)'; c.beginPath(); c.arc(-1.6, -48.5, 1.3, 0, TAU); c.fill();
    const w = { x: pel.x + Math.sin(p.spine) * 47, y: pel.y - Math.cos(p.spine) * 47 };
    sparks.push([w.x, w.y]);
  }
  c.restore();
}
function drawNecklace(c, J, sparks) {
  const { pel, p } = J;
  c.save(); c.translate(pel.x, pel.y); c.rotate(p.spine);
  c.strokeStyle = C.gold; c.lineWidth = 3.4;
  c.beginPath(); c.moveTo(-15, -176); c.quadraticCurveTo(0, -158, 15, -176); c.stroke();
  for (let i = -4; i <= 4; i++) { const x = i * 3.2, y = -167 + Math.abs(i) * -1.1 + 2.6; c.fillStyle = C.goldL; c.beginPath(); c.arc(x, y, 1.2, 0, TAU); c.fill(); }
  c.lineWidth = 2.4; c.strokeStyle = C.gold;
  c.beginPath(); c.moveTo(-26, -176); c.quadraticCurveTo(-18, -136, 0, -132); c.quadraticCurveTo(18, -136, 26, -176); c.stroke();
  c.fillStyle = C.gold; c.beginPath(); c.ellipse(0, -126, 6.5, 8, 0, 0, TAU); c.fill();
  c.fillStyle = '#a3111c'; c.beginPath(); c.ellipse(0, -126, 3.6, 4.8, 0, 0, TAU); c.fill();
  c.fillStyle = C.jasmine; c.beginPath(); c.arc(0, -116, 1.8, 0, TAU); c.fill();
  c.restore();
  sparks.push([pel.x + Math.sin(p.spine) * 126, pel.y - Math.cos(p.spine) * 126]);
}

export function drawHeadFront(c, J, sparks, earSwing) {
  const { hc, headAng, p } = J;
  c.save(); c.translate(hc.x, hc.y); c.rotate(headAng);
  // hair mass and jasmine garland around the bun
  c.fillStyle = C.hair; c.beginPath(); c.ellipse(0, -5, 30.5, 35, 0, 0, TAU); c.fill();
  for (let k = 0; k <= 22; k++) {
    const a = -PI + 0.42 + k * ((PI - 0.84) / 22);
    const x = Math.cos(a) * 33, y = -8 + Math.sin(a) * 36;
    c.fillStyle = 'rgba(80,30,10,0.4)'; c.beginPath(); c.arc(x + 0.8, y + 0.8, 3.3, 0, TAU); c.fill();
    c.fillStyle = C.jasmine; c.beginPath(); c.arc(x, y, 3.2, 0, TAU); c.fill();
  }
  c.fillStyle = '#c8202a'; c.beginPath(); c.arc(-27, -18, 4.2, 0, TAU); c.fill();
  c.fillStyle = '#e7a12c'; c.beginPath(); c.arc(27, -18, 4.2, 0, TAU); c.fill();
  // ears
  c.fillStyle = C.skin; c.beginPath(); c.ellipse(-23.5, 5, 3.6, 7, 0, 0, TAU); c.ellipse(23.5, 5, 3.6, 7, 0, 0, TAU); c.fill();
  // face
  let g = c.createLinearGradient(-26, -20, 22, 26);
  g.addColorStop(0, C.skinL); g.addColorStop(0.55, C.skin); g.addColorStop(1, C.skinD);
  c.fillStyle = g;
  c.beginPath(); c.moveTo(-23, -4); c.bezierCurveTo(-24, 18, -12, 34, 0, 35); c.bezierCurveTo(12, 34, 24, 18, 23, -4); c.bezierCurveTo(22, -26, -22, -26, -23, -4); c.fill();
  c.strokeStyle = C.line; c.lineWidth = 1.1; c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
  // front hair with centre parting
  c.fillStyle = C.hair;
  c.beginPath(); c.moveTo(-25, 8); c.bezierCurveTo(-28, -20, -14, -33, 0, -31); c.bezierCurveTo(14, -33, 28, -20, 25, 8);
  c.bezierCurveTo(22, -6, 12, -17, 1.2, -18.5); c.lineTo(-1.2, -18.5); c.bezierCurveTo(-12, -17, -22, -6, -25, 8); c.fill();
  c.strokeStyle = 'rgba(120,60,30,0.45)'; c.lineWidth = 0.8;
  for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(-2 - k * 4, -27 + k); c.quadraticCurveTo(-14 - k * 2, -18, -22 - k * 0.6, 2); c.stroke(); c.beginPath(); c.moveTo(2 + k * 4, -27 + k); c.quadraticCurveTo(14 + k * 2, -18, 22 + k * 0.6, 2); c.stroke(); }
  // maang tikka
  c.strokeStyle = C.gold; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -31); c.lineTo(0, -19); c.stroke();
  gem(c, 0, -15.5, 3.4, sparks);
  c.fillStyle = '#a3111c'; c.beginPath(); c.arc(0, -15.5, 1.6, 0, TAU); c.fill();
  // brows
  const by = -p.brow * 1.6;
  c.strokeStyle = C.hair; c.lineWidth = 1.9; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-15.5, -3.5 + by); c.quadraticCurveTo(-9.5, -8.5 + by, -3.2, -5.2 + by); c.stroke();
  c.beginPath(); c.moveTo(15.5, -3.5 + by); c.quadraticCurveTo(9.5, -8.5 + by, 3.2, -5.2 + by); c.stroke();
  // eyes
  const op = p.open;
  for (const sx of [-1, 1]) {
    const ex = sx * 9.5, ey = 2;
    c.save();
    c.beginPath(); c.moveTo(ex - 6.6, ey); c.quadraticCurveTo(ex, ey - 4.8 * op, ex + 6.6, ey); c.quadraticCurveTo(ex, ey + 3.4 * op, ex - 6.6, ey); c.closePath();
    c.fillStyle = '#f2e0c4'; c.fill(); c.clip();
    c.fillStyle = '#2a1208'; c.beginPath(); c.arc(ex + clamp(p.eye, -1.2, 1.2) * 3, ey + 0.2, 3.1, 0, TAU); c.fill();
    c.fillStyle = '#000'; c.beginPath(); c.arc(ex + clamp(p.eye, -1.2, 1.2) * 3, ey + 0.2, 1.4, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(ex + clamp(p.eye, -1.2, 1.2) * 3 - 1, ey - 1, 0.8, 0, TAU); c.fill();
    c.restore();
    c.strokeStyle = '#140804'; c.lineWidth = 1.7;
    c.beginPath(); c.moveTo(ex - 6.6, ey); c.quadraticCurveTo(ex, ey - 4.8 * op, ex + 6.6, ey); c.stroke();
    c.lineWidth = 1.2; c.beginPath(); c.moveTo(ex + sx * 6.4, ey); c.lineTo(ex + sx * 10, ey - 2.4); c.stroke();
    c.lineWidth = 0.8; c.globalAlpha = 0.7; c.beginPath(); c.moveTo(ex - 6.2, ey + 0.4); c.quadraticCurveTo(ex, ey + 3.6 * op, ex + 6.2, ey + 0.4); c.stroke(); c.globalAlpha = 1;
  }
  // nose, nose ring
  c.strokeStyle = 'rgba(60,20,8,0.55)'; c.lineWidth = 1.1;
  c.beginPath(); c.moveTo(-1.5, 5); c.quadraticCurveTo(-3.4, 12, -2.2, 13.6); c.quadraticCurveTo(0, 15, 2.6, 13.6); c.stroke();
  c.strokeStyle = C.gold; c.lineWidth = 1.1; c.beginPath(); c.arc(4.6, 14.2, 3.1, -0.6, PI * 1.3); c.stroke();
  sparks.push([hc.x + 4.6, hc.y + 16]);
  // lips
  c.fillStyle = '#93211c';
  c.beginPath(); c.moveTo(-6.6, 21); c.quadraticCurveTo(-3, 18.2, 0, 19.6); c.quadraticCurveTo(3, 18.2, 6.6, 21); c.quadraticCurveTo(0, 25.6, -6.6, 21); c.fill();
  c.strokeStyle = 'rgba(40,0,0,0.6)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-6.4, 21); c.quadraticCurveTo(0, 21.8, 6.4, 21); c.stroke();
  // bindi + cheeks
  c.fillStyle = '#b0121a'; c.beginPath(); c.arc(0, -8.5, 1.8, 0, TAU); c.fill();
  c.fillStyle = 'rgba(200,70,50,0.12)'; c.beginPath(); c.arc(-13, 12, 6, 0, TAU); c.arc(13, 12, 6, 0, TAU); c.fill();
  // jhumka earrings swinging
  for (const sx of [-1, 1]) {
    c.save(); c.translate(sx * 24.5, 11); c.rotate(earSwing);
    gem(c, 0, 0, 2.2, null);
    c.fillStyle = C.gold; c.beginPath(); c.moveTo(-5, 11); c.quadraticCurveTo(0, -1, 5, 11); c.closePath(); c.fill();
    c.strokeStyle = C.goldD; c.lineWidth = 0.8; c.stroke();
    for (let i = -2; i <= 2; i++) { c.fillStyle = C.jasmine; c.beginPath(); c.arc(i * 2.3, 12.4, 1.1, 0, TAU); c.fill(); }
    c.restore();
    sparks.push([hc.x + sx * 24.5, hc.y + 18]);
  }
  c.restore();
}

function drawHeadBack(c, J, swing) {
  const { hc, headAng } = J;
  // long braid with jadai ornaments and kunjalam tassel
  const segs = 12;
  let x = hc.x, y = hc.y + 14;
  for (let i = 0; i < segs; i++) {
    const nx = hc.x + Math.sin(i * 0.4) * 2 + swing * i * i * 0.35, ny = hc.y + 18 + i * 15;
    c.fillStyle = C.hair; c.beginPath(); c.ellipse((x + nx) / 2, (y + ny) / 2, 8.5 - i * 0.35, 9, Math.atan2(ny - y, nx - x) - PI / 2, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(120,60,30,0.5)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(nx - 6, ny - 4); c.lineTo(nx + 6, ny - 9); c.stroke();
    if (i % 3 === 1) gem(c, nx, ny - 6, 4.2, null);
    x = nx; y = ny;
  }
  for (const [dx, col] of [[-5, '#b0121a'], [0, C.gold], [5, '#b0121a']]) { c.fillStyle = col; c.beginPath(); c.arc(x + dx, y + 10, 3.6, 0, TAU); c.fill(); }
  c.save(); c.translate(hc.x, hc.y); c.rotate(headAng);
  c.fillStyle = C.hair; c.beginPath(); c.ellipse(0, -3, 29.5, 34.5, 0, 0, TAU); c.fill();
  for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; c.fillStyle = C.jasmine; c.beginPath(); c.arc(Math.cos(a) * 19, 6 + Math.sin(a) * 17, 3.2, 0, TAU); c.fill(); }
  c.fillStyle = '#2e160c'; c.beginPath(); c.arc(0, 6, 14, 0, TAU); c.fill();
  gem(c, 0, 6, 5, null);
  c.restore();
}

function drawNeck(c, J) {
  limb(c, J.neck, J.hc, 9.5, 9, C.skin, C.skinL, C.skinD);
}

// full dancer; returns jewelry points for sparkles
function drawDancer(c, J, opts, sparks) {
  const { p } = J;
  const cx = J.pel.x;
  const cosT = Math.cos(p.turn || 0);
  const back = cosT < 0;
  const sx = (back ? -1 : 1) * (0.42 + 0.58 * Math.abs(cosT));
  const flare = (p.spin || 0) * 0.9 + (p.lifts[0] + p.lifts[1]) * 0.004;
  c.save();
  c.translate(GND.x, GND.y); c.scale(DS, DS); c.translate(-GND.x, -GND.y);
  c.translate(cx, 0); c.scale(sx, 1); c.translate(-cx, 0);
  if (!back) {
    drawLeg(c, J.legL); drawLeg(c, J.legR);
    drawFoot(c, J.legL.a, J.legL.fa, p.lifts[0] * 0.02, sparks); drawFoot(c, J.legR.a, J.legR.fa, p.lifts[1] * 0.02, sparks);
    drawNeck(c, J);
    drawTorso(c, J, false, opts.breath, sparks);
    drawSkirt(c, J, flare, false);
    drawBelt(c, J, sparks, false);
    drawNecklace(c, J, sparks);
    drawHeadFront(c, J, sparks, opts.earSwing);
    drawArm(c, J.armL, 1, sparks); drawArm(c, J.armR, -1, sparks);
  } else {
    drawLeg(c, J.legL); drawLeg(c, J.legR);
    drawFoot(c, J.legL.a, J.legL.fa, 0.5, sparks); drawFoot(c, J.legR.a, J.legR.fa, 0.5, sparks);
    drawTorso(c, J, true, opts.breath, sparks);
    drawSkirt(c, J, flare, true);
    drawBelt(c, J, sparks, true);
    drawNeck(c, J);
    drawHeadBack(c, J, (p.spin || 0) * 1.4);
    drawArm(c, J.armL, -1, sparks); drawArm(c, J.armR, 1, sparks);
  }
  c.restore();
  for (const s of sparks) { const w = toW({ x: cx + (s[0] - cx) * sx, y: s[1] }); s[0] = w.x; s[1] = w.y; }
}

// ---------------------------------------------------------------- the scene
export function createScene(canvas, { scale = 1, layered = false } = {}) {
  const S = scale;
  canvas.width = Math.round(W * S); canvas.height = Math.round(H * S);
  const ctx = canvas.getContext('2d');

  const crests = RIDGES.map((r, i) => ({ r, fn: crestFn(r, 101 + i * 17) }));
  const SKY_H = 660;
  const sky = mk((W + PAD * 2) * S, (SKY_H + SKY_TOP) * S);
  { const c = sky.getContext('2d'); c.scale(S, S); paintSky(c); }
  const land = mk((W + PAD * 2) * S, H * S);
  { const c = land.getContext('2d'); c.scale(S, S); paintLand(c, crests); }
  const grain = mk(W * S, H * S);
  { const c = grain.getContext('2d'); c.scale(S, S); paintGrain(c); }
  const silS = 0.25;
  const sil = mk(W * silS, H * silS);
  const silC = sil.getContext('2d');

  // ---- 3D mode: separate depth layers + an fx layer + a cut-out dancer card
  const BOX = { w: 800, h: 1040, ox: 768 - 400, oy: 542 - 560 }; // dancer card, pivot at her pelvis (768,542)
  let ridgeLayers = null, fx = null, fxC = null, card = null, cardC = null;
  if (layered) {
    ridgeLayers = RIDGES.map(() => mk((W + PAD * 2) * S, H * S));
    const cs = ridgeLayers.map((cv) => { const c = cv.getContext('2d'); c.scale(S, S); return c; });
    paintLand((ri) => cs[ri], crests);
    fx = mk(W * S, H * S); fxC = fx.getContext('2d');
    card = mk(BOX.w * S, BOX.h * S); cardC = card.getContext('2d');
  }
  let pokeT = -99;

  const shrubs = [makeShrub(5, 150, 948, 1.25), makeShrub(9, 1390, 930, 1.05), makeShrub(13, 1046, 792, 0.55), makeShrub(17, 470, 812, 0.6)];
  const tufts = [makeTuft(3, 300, 990, 1.2), makeTuft(4, 1240, 1000, 1.3), makeTuft(6, 560, 960, 0.9), makeTuft(8, 1010, 975, 1)];
  const birds = [[0, 1, 0.9, 1], [2.1, 1, 1.15, 0.8], [4.0, 2, 0.7, 1.25]]; // phase, orbits per loop, size, flap speed

  let parts = [];   // generic particles
  let prints = [];  // footprints
  let lastT = 0;
  const listeners = [];
  const emit = (e, d) => listeners.forEach((f) => f(e, d));

  function reset() { parts = []; prints = []; lastT = 0; }

  function env(t) { return smooth(0.2, 1.6, t) * (1 - smooth(LOOP - 1.4, LOOP, t)); }
  function windAt(t) {
    return env(t) * (0.45 + 0.25 * Math.sin(t * 0.7) + 0.6 * (smooth(26.8, 28.0, t) - smooth(29.6, 31.0, t)));
  }

  function spawnDust(x, y, n, power) {
    for (let i = 0; i < n; i++) {
      const a = -Math.random() * PI;
      const sp = (40 + Math.random() * 90) * power;
      parts.push({ k: 'dust', x: x + (Math.random() - 0.5) * 20, y, vx: Math.cos(a) * sp * 1.5, vy: Math.sin(a) * sp * 0.6, life: 0, max: 0.8 + Math.random() * 0.8, r: 3 + Math.random() * 5 });
    }
  }

  function step(t, dt, J) {
    const wind = windAt(t);
    // stamp / event detection
    if (t > lastT && t - lastT < 0.5) {
      for (const [ts, f, s] of STAMPS) if (lastT < ts && t >= ts) {
        const L = f === 'L' ? J.legL : J.legR, A = toW(L.a);
        spawnDust(A.x + (f === 'L' ? -10 : 10), A.y + 26, 26, s);
        prints.push({ x: A.x + (f === 'L' ? -13 : 13), y: A.y + 28, a: L.fa, born: t });
        emit('stamp', { foot: f, power: s });
      }
      if (lastT < TURN[0] && t >= TURN[0]) emit('turn');
      for (const [tt, ev] of [[13.0, 'turn'], [14.8, 'turn'], [17.6, 'kick'], [23.8, 'kick']]) if (lastT < tt && t >= tt) emit(ev);
      for (const tt of [16.25, 18.8, 25.0]) if (lastT < tt && t >= tt) { const st = stage(t); if (st.z < 0.05) spawnDust(768 + st.dx, GND.y, 40, 1); emit('stamp', { power: 1.2 }); }
      if (lastT < 27.3 && t >= 27.3) emit('climax');
      if (lastT < 0.15 && t >= 0.15) emit('awake');
    }
    lastT = t;
    // spindrift from the dune crests
    const n = wind * 70 * dt;
    for (let i = 0; i < n + (Math.random() < n % 1 ? 1 : 0); i++) {
      const ri = 1 + Math.floor(Math.random() * 3);
      const x = Math.random() * W, y = crests[ri].fn(x);
      parts.push({ k: 'drift', x, y, vx: 50 + Math.random() * 110 * (0.5 + wind), vy: -6 - Math.random() * 14, life: 0, max: 1 + Math.random() * 1.4, r: 0.8 + Math.random() * 1.2 + ri * 0.3 });
    }
    // low sand ribbons in the foreground
    const m = wind * 9 * dt;
    if (Math.random() < m) parts.push({ k: 'ribbon', x: -120, y: 860 + Math.random() * 150, vx: 260 + Math.random() * 200, vy: 0, life: 0, max: 4.5, r: 80 + Math.random() * 120, ph: Math.random() * 9 });
    // vortex at the climax
    const vort = smooth(27.4, 28.2, t) * (1 - smooth(29.4, 30.4, t));
    if (vort > 0.01) for (let i = 0; i < vort * 220 * dt; i++)
      parts.push({ k: 'vort', a: Math.random() * TAU, rad: 30 + Math.random() * 40, h: 0, life: 0, max: 2.2 + Math.random() * 1.4, r: 1 + Math.random() * 2, sp: 2.5 + Math.random() * 2.5 });
    // spin ring of sand while turning
    if (p_spin(J) > 0.3) for (let i = 0; i < 90 * dt; i++)
      parts.push({ k: 'vort', a: Math.random() * TAU, rad: 60 + Math.random() * 30, h: 0, life: 0, max: 0.9, r: 1 + Math.random() * 1.5, sp: 6, low: true });

    for (const q of parts) {
      q.life += dt;
      if (q.k === 'dust') { q.x += q.vx * dt + wind * 30 * dt; q.y += q.vy * dt; q.vx *= 1 - 2.2 * dt; q.vy = q.vy * (1 - 2 * dt) + 14 * dt; q.r += 9 * dt; }
      else if (q.k === 'drift') { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 16 * dt; }
      else if (q.k === 'ribbon') { q.x += q.vx * dt; }
      else if (q.k === 'vort') { q.a += q.sp * dt; q.rad += (q.low ? 20 : 34) * dt; q.h += (q.low ? 6 : 95) * dt; }
    }
    parts = parts.filter((q) => q.life < q.max && q.x < W + 300);
    prints = prints.filter((f) => t - f.born < 7);
  }
  const p_spin = (J) => J.p.spin || 0;

  function drawLayerRows(src, y0, y1, rows, dxFn) {
    for (let y = y0; y < y1; y += rows) {
      const h = Math.min(rows, y1 - y);
      const dx = dxFn(y);
      ctx.drawImage(src, (PAD - dx) * S, (y + (src === sky ? SKY_TOP : 0)) * S, W * S, h * S, 0, y, W, h);
    }
  }

  function render(t, dt = 1 / 60, { still = false } = {}) {
    const p = choreo(t);
    const J = solve(p);
    if (!still) step(t, Math.min(dt, 0.1), J);
    const e = still ? 0 : env(t);
    const wind = still ? 0 : windAt(t);
    const c = ctx;
    c.setTransform(S, 0, 0, S, 0, 0);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;

    // sky with heat / wind ripple
    const amp = 4.5 * e * (0.6 + wind * 0.6);
    if (amp < 0.02) c.drawImage(sky, PAD * S, SKY_TOP * S, W * S, SKY_H * S, 0, 0, W, SKY_H);
    else drawLayerRows(sky, 0, SKY_H, 4, (y) => amp * Math.sin(y * 0.034 + t * 1.6) + amp * 0.45 * Math.sin(y * 0.11 - t * 2.7));

    // sun breathing and rays
    const flare = smooth(27.6, 28.6, t) * (1 - smooth(29.4, 30.8, t));
    const rays = still ? 0 : e * (0.25 + 0.75 * flare);
    if (rays > 0.01) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.translate(SUN.x, SUN.y); c.rotate(t * 0.05);
      for (let i = 0; i < 14; i++) {
        c.rotate(TAU / 14);
        const g = c.createLinearGradient(0, 0, 900, 0);
        g.addColorStop(0, `rgba(255,200,130,${0.11 * rays})`); g.addColorStop(1, 'rgba(255,200,130,0)');
        c.fillStyle = g; c.beginPath(); c.moveTo(60, 0); c.lineTo(900, -55 - 20 * Math.sin(i * 2.3)); c.lineTo(900, 55); c.closePath(); c.fill();
      }
      c.restore();
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(SUN.x, SUN.y, SUN.r * 0.5, SUN.x, SUN.y, SUN.r * 3.2);
      const pulse = 0.08 * (0.5 - 0.5 * Math.cos(t * 1.4)) + 0.35 * flare;
      g.addColorStop(0, `rgba(255,230,170,${pulse * e})`); g.addColorStop(1, 'rgba(255,230,170,0)');
      c.fillStyle = g; c.fillRect(SUN.x - 200, SUN.y - 200, 400, 400);
      c.restore();
    }

    // birds circling far away
    c.strokeStyle = '#4a170a'; c.lineCap = 'round';
    for (const [ph, orb, sz, sp] of birds) {
      const a = ph + (t / LOOP) * TAU * orb;
      const bx = 1120 + Math.cos(a) * 120 * sz, by = 230 + Math.sin(a) * 34 * sz;
      const flap = Math.sin(t * 7 * sp + ph * 3) * (still ? 0 : 1);
      const w = 11 * sz, f0 = Math.sin(ph * 3);
      const fl = still ? f0 : flap;
      c.lineWidth = 1.8 * sz;
      c.beginPath(); c.moveTo(bx - w, by - 4 * fl * sz); c.quadraticCurveTo(bx - w * 0.4, by - 5 * sz, bx, by); c.quadraticCurveTo(bx + w * 0.4, by - 5 * sz, bx + w, by - 4 * fl * sz); c.stroke();
    }

    // landscape (with horizon shimmer)
    const sh = still ? 0 : e * 1.1;
    if (sh < 0.02) c.drawImage(land, PAD * S, 0, W * S, H * S, 0, 0, W, H);
    else {
      c.drawImage(land, PAD * S, 0, W * S, 520 * S, 0, 0, W, 520);
      drawLayerRows(land, 520, 660, 3, (y) => sh * Math.sin(y * 0.45 + t * 8) * (1 - (y - 520) / 160));
      c.drawImage(land, PAD * S, 660 * S, W * S, (H - 660) * S, 0, 660, W, H - 660);
    }

    // footprints
    for (const f of prints) {
      const a = (1 - smooth(4, 7, t - f.born)) * 0.32;
      c.fillStyle = `rgba(110,40,12,${a})`; c.beginPath(); c.ellipse(f.x, f.y, 13, 5, f.a * 0.25, 0, TAU); c.fill();
      c.fillStyle = `rgba(255,220,170,${a * 0.8})`; c.beginPath(); c.ellipse(f.x - 2, f.y - 3, 12, 2.5, f.a * 0.25, 0, TAU); c.fill();
    }

    // dancer shadow (silhouette, projected away from the sun, soft through downsampling)
    {
      silC.setTransform(silS, 0, 0, silS, 0, 0);
      silC.globalCompositeOperation = 'source-over';
      silC.clearRect(0, 0, W, H);
      drawDancer(silC, J, { breath: 0, earSwing: 0 }, []);
      silC.globalCompositeOperation = 'source-in';
      silC.fillStyle = '#3a1004'; silC.fillRect(0, 0, W, H);
      const Gy = GND.y, px = toW(J.pel).x;
      c.save();
      c.globalAlpha = 0.34; c.globalCompositeOperation = 'multiply';
      c.translate(px, Gy); c.transform(1, 0, -0.95, -0.24, 0, 0); c.translate(-px, -Gy);
      c.drawImage(sil, 0, 0, W, H);
      c.restore();
      // contact shadows
      for (const L of [J.legL, J.legR]) {
        const A = toW(L.a);
        const lift = clamp((Gy - 6 - (A.y + 28)) / 50, 0, 1);
        c.fillStyle = `rgba(70,20,4,${0.32 * (1 - lift)})`;
        c.beginPath(); c.ellipse(A.x + 8, Gy - 4, 30 * (1 - lift * 0.5), 7, 0, 0, TAU); c.fill();
      }
    }

    // far sand drift
    c.lineCap = 'round';
    for (const q of parts) if (q.k === 'drift') {
      const a = Math.sin(PI * q.life / q.max) * 0.55;
      c.strokeStyle = `rgba(255,222,170,${a})`; c.lineWidth = q.r;
      c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x - q.vx * 0.07, q.y - q.vy * 0.07); c.stroke();
    }
    const sway = still ? 0 : wind * (Math.sin(t * 2.4) * 0.7 + Math.sin(t * 5.3) * 0.3);
    drawShrub(c, shrubs[2], sway, t); drawShrub(c, shrubs[3], sway, t);

    // vortex — back half
    const vortex = (front) => {
      for (const q of parts) if (q.k === 'vort') {
        const s = Math.sin(q.a);
        if ((s > 0) !== front) continue;
        const x = toW(J.pel).x + Math.cos(q.a) * q.rad * DS, y = GND.y - q.h * DS + s * q.rad * 0.22;
        const a = Math.sin(PI * q.life / q.max) * (front ? 0.75 : 0.45);
        c.fillStyle = `rgba(255,214,160,${a})`; c.fillRect(x, y, q.r * 2.2, q.r);
      }
    };
    vortex(false);

    // the dancer
    const sparks = [];
    drawDancer(c, J, { breath: still ? 0 : Math.sin(t * 2.3) * 1.2, earSwing: still ? 0 : (-p.head * 0.9 + 0.25 * Math.sin(t * 6) * (p.lifts[0] + p.lifts[1] + p.spin * 40) / 40) }, sparks);

    vortex(true);
    // dust puffs
    for (const q of parts) if (q.k === 'dust') {
      const a = (1 - q.life / q.max) * 0.42;
      c.fillStyle = `rgba(246,196,138,${a})`; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill();
    }
    // jewellery glints
    if (!still) {
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < sparks.length; i++) {
        const g = Math.pow(Math.max(0, Math.sin(t * 2.1 + i * 2.39)), 24) * e;
        if (g < 0.05) continue;
        const [x, y] = sparks[i], r = 9 * g;
        c.strokeStyle = `rgba(255,240,200,${g})`; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke();
        c.fillStyle = `rgba(255,245,215,${g * 0.8})`; c.beginPath(); c.arc(x, y, 1.6, 0, TAU); c.fill();
      }
      c.restore();
    }
    // foreground vegetation
    drawShrub(c, shrubs[0], sway, t); drawShrub(c, shrubs[1], sway, t);
    for (const tf of tufts) drawTuft(c, tf, sway);
    // sand ribbons sweeping across the foreground
    for (const q of parts) if (q.k === 'ribbon') {
      const a = Math.sin(PI * q.life / q.max) * 0.16;
      c.strokeStyle = `rgba(255,226,180,${a})`; c.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        for (let s = 0; s <= 10; s++) {
          const x = q.x - s * q.r / 10, y = q.y + k * 5 + 4 * Math.sin(s * 0.8 + q.ph + t * 4);
          s ? c.lineTo(x, y) : c.moveTo(x, y);
        }
        c.stroke();
      }
    }
    // warm grade at the climax
    if (flare > 0.01 && !still) {
      c.save(); c.globalCompositeOperation = 'soft-light';
      c.fillStyle = `rgba(255,190,110,${0.5 * flare})`; c.fillRect(0, 0, W, H);
      c.restore();
    }
    c.drawImage(grain, 0, 0, W, H);
  }


  function drawShadow(c, J, alpha, dx) {
    if (alpha < 0.01) return;
    silC.setTransform(silS, 0, 0, silS, 0, 0);
    silC.globalCompositeOperation = 'source-over';
    silC.clearRect(0, 0, W, H);
    drawDancer(silC, J, { breath: 0, earSwing: 0 }, []);
    silC.globalCompositeOperation = 'source-in';
    silC.fillStyle = '#3a1004'; silC.fillRect(0, 0, W, H);
    const Gy = GND.y, px = toW(J.pel).x + dx;
    c.save();
    c.globalAlpha = 0.34 * alpha; c.globalCompositeOperation = 'multiply';
    c.translate(px, Gy); c.transform(1, 0, -0.95, -0.24, 0, 0); c.translate(-px, -Gy);
    c.drawImage(sil, dx, 0, W, H);
    c.restore();
    for (const L of [J.legL, J.legR]) {
      const A = toW(L.a);
      const lift = clamp((Gy - 6 - (A.y + 28)) / 50, 0, 1);
      c.fillStyle = `rgba(70,20,4,${0.32 * (1 - lift) * alpha})`;
      c.beginPath(); c.ellipse(A.x + 8 + dx, Gy - 4, 30 * (1 - lift * 0.5), 7, 0, 0, TAU); c.fill();
    }
  }

  // 3D render: fills the fx layer and the dancer card; the app places them in depth.
  function render3d(t, dt = 1 / 60, { look = 0, staticBg = false } = {}) {
    const p = choreo(t);
    const st = stage(t);
    p.eye = lerp(p.eye, clamp(look, -1.2, 1.2), p.lookW);
    p.head += clamp(look, -1, 1) * 0.1 * p.lookW;
    const pu = (t - pokeT) / 1.2;
    if (pu >= 0 && pu < 1) { p.turn += ease(pu) * TAU; p.spin = Math.max(p.spin, Math.sin(PI * pu)); p.lookW = 1; }
    const J = solve(p);
    step(t, Math.min(dt, 0.1), J);
    const e = env(t), wind = staticBg ? 0 : windAt(t);
    if (staticBg) parts = parts.filter((q) => q.k !== 'drift' && q.k !== 'ribbon');
    const c = fxC;
    c.setTransform(S, 0, 0, S, 0, 0); c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    // birds
    c.strokeStyle = '#4a170a'; c.lineCap = 'round';
    for (const [ph, orb, sz, sp] of birds) {
      const tb = staticBg ? 0 : t;
      const a = ph + (tb / LOOP) * TAU * orb;
      const bx = 1120 + Math.cos(a) * 120 * sz, by = 230 + Math.sin(a) * 34 * sz;
      const fl = Math.sin(tb * 7 * sp + ph * 3), w = 11 * sz;
      c.lineWidth = 1.8 * sz;
      c.beginPath(); c.moveTo(bx - w, by - 4 * fl * sz); c.quadraticCurveTo(bx - w * 0.4, by - 5 * sz, bx, by); c.quadraticCurveTo(bx + w * 0.4, by - 5 * sz, bx + w, by - 4 * fl * sz); c.stroke();
    }
    for (const f of prints) {
      const a = (1 - smooth(4, 7, t - f.born)) * 0.32;
      c.fillStyle = `rgba(110,40,12,${a})`; c.beginPath(); c.ellipse(f.x, f.y, 13, 5, f.a * 0.25, 0, TAU); c.fill();
    }
    drawShadow(c, J, (1 - clamp(st.z / 0.06, 0, 1)) * (1 - clamp(Math.abs(Math.sin(st.rot / 2)) * 2.5, 0, 1)) * (1 - clamp(st.lift / 120, 0, 1)), st.dx);
    c.lineCap = 'round';
    for (const q of parts) if (q.k === 'drift') {
      const a = Math.sin(PI * q.life / q.max) * 0.55;
      c.strokeStyle = `rgba(255,222,170,${a})`; c.lineWidth = q.r;
      c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x - q.vx * 0.07, q.y - q.vy * 0.07); c.stroke();
    }
    const sway = wind * (Math.sin(t * 2.4) * 0.7 + Math.sin(t * 5.3) * 0.3);
    for (const sh of shrubs) drawShrub(c, sh, sway, t);
    for (const tf of tufts) drawTuft(c, tf, sway);
    const vortex = (cc, front) => {
      for (const q of parts) if (q.k === 'vort') {
        const sn = Math.sin(q.a);
        if ((sn > 0) !== front) continue;
        const x = toW(J.pel).x + Math.cos(q.a) * q.rad * DS, y = GND.y - q.h * DS + sn * q.rad * 0.22;
        cc.fillStyle = `rgba(255,214,160,${Math.sin(PI * q.life / q.max) * (front ? 0.75 : 0.45)})`; cc.fillRect(x, y, q.r * 2.2, q.r);
      }
    };
    vortex(c, false);
    for (const q of parts) if (q.k === 'dust') {
      c.fillStyle = `rgba(246,196,138,${(1 - q.life / q.max) * 0.42})`; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill();
    }
    for (const q of parts) if (q.k === 'ribbon') {
      c.strokeStyle = `rgba(255,226,180,${Math.sin(PI * q.life / q.max) * 0.16})`; c.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        for (let s2 = 0; s2 <= 10; s2++) { const x = q.x - s2 * q.r / 10, y = q.y + k * 5 + 4 * Math.sin(s2 * 0.8 + q.ph + t * 4); s2 ? c.lineTo(x, y) : c.moveTo(x, y); }
        c.stroke();
      }
    }
    // the dancer card
    const d = cardC;
    d.setTransform(S, 0, 0, S, 0, 0); d.clearRect(0, 0, BOX.w, BOX.h);
    d.translate(-BOX.ox, -BOX.oy);
    const sparks = [];
    drawDancer(d, J, { breath: Math.sin(t * 2.3) * 1.2, earSwing: -p.head * 0.9 + 0.25 * Math.sin(t * 6) * (p.lifts[0] + p.lifts[1] + p.spin * 40) / 40 }, sparks);
    vortex(d, true);
    d.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sparks.length; i++) {
      const g = Math.pow(Math.max(0, Math.sin(t * 2.1 + i * 2.39)), 24) * e;
      if (g < 0.05) continue;
      const [x, y] = sparks[i], r = 9 * g;
      d.strokeStyle = `rgba(255,240,200,${g})`; d.lineWidth = 1.2;
      d.beginPath(); d.moveTo(x - r, y); d.lineTo(x + r, y); d.moveTo(x, y - r); d.lineTo(x, y + r); d.stroke();
    }
    d.globalCompositeOperation = 'source-over';
    const flare = smooth(27.6, 28.6, t) * (1 - smooth(29.4, 30.8, t));
    return { stage: st, flare, env: e, J, p };
  }

  return {
    canvas, render, reset, W, H, LOOP, render3d, BOX, PAD, SKY_H, SKY_TOP,
    get sky() { return sky; }, get ridges() { return ridgeLayers; }, get fx() { return fx; }, get card() { return card; },
    poke(t) { pokeT = t; emit('turn'); emit('stamp', { power: 0.6 }); },
    on: (f) => listeners.push(f),
  };
}
