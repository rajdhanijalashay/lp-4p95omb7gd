import * as THREE from 'three';
import { MindARThree } from './vendor/mindar-image-three.prod.js';

// Two content sources, chosen by content.json:
//   { "mode": "video", "video": "animation.mp4" }  -> photoreal AI clip whose first frame IS the print
//   missing / { "mode": "procedural" }             -> the built-in rigged canvas painting (scene.js)
const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

async function loadContent() {
  let cfg = { mode: 'procedural' };
  try { const r = await fetch('content.json', { cache: 'no-store' }); if (r.ok) cfg = await r.json(); } catch {}
  if (q.get('mode')) cfg.mode = q.get('mode');
  return cfg.mode === 'video' ? videoSource(cfg) : proceduralSource();
}

async function proceduralSource() {
  const { createScene } = await import('./scene.js');
  const { buildStage } = await import('./stage3d.js');
  const { createAudio } = await import('./audio.js');
  const audio = createAudio();
  const scale = q.get('q') === 'hi' ? 1 : q.get('q') === 'lo' ? 0.6 : mobile ? 0.8 : 1;
  const scene2d = createScene(document.createElement('canvas'), { scale, layered: true });
  scene2d.on((e, d) => audio.event(e, d));
  let t = q.has('t0') ? parseFloat(q.get('t0')) : 0, stage, active = false;
  return {
    build(anchorGroup) { stage = buildStage(scene2d, anchorGroup); stage.update(0, 0, { position: { x: 0, y: 0, z: 1.5 } }); },
    setOpacity(o) { stage.setOpacity(o); },
    enableSound() { audio.unlock(); audio.setActive(active); },
    restart() { t = q.has('t0') ? parseFloat(q.get('t0')) : 0; scene2d.reset(); }, // ?t0= dev jump
    found() { active = true; audio.setActive(true); },
    lost() { active = false; audio.setActive(false); },
    tick(dt, camera) { t += dt; if (t >= scene2d.LOOP) t -= scene2d.LOOP; stage.update(t, dt, camera); },
    idle(camera) { stage.update(t, 0, camera); },
    tap(ndc, camera) { if (stage.hit(ndc, camera)) scene2d.poke(t); },
    toggleSound() { audio.unlock(); return audio.toggle(); },
  };
}

async function videoSource(cfg) {
  const v = document.createElement('video');
  v.src = cfg.video; v.loop = cfg.loop !== false; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
  v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.muted = true; v.setAttribute('muted', '');
  await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('video failed to load')); });
  // muted autoplay needs no tap; sound is enabled by the first tap anywhere
  let soundOn = false, playing = false;
  return {
    build(anchorGroup) {
      const tex = new THREE.VideoTexture(v);
      tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      this.mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, toneMapped: false });
      // exact fit over the print, nothing outside
      anchorGroup.add(new THREE.Mesh(new THREE.PlaneGeometry(1, v.videoHeight / v.videoWidth), this.mat));
    },
    setOpacity(o) { this.mat.opacity = o; },
    idle() {}, tap() {},
    enableSound() {
      soundOn = true; v.muted = false;
      if (!playing) { const p = v.play(); if (p) p.then(() => { if (!playing) { v.pause(); v.currentTime = 0; } }, () => {}); }
    },
    restart() { v.pause(); playing = false; v.currentTime = 0; },
    found() {},
    lost() { v.pause(); playing = false; },
    tick() { if (!playing) { playing = true; v.muted = !soundOn; v.play().catch(() => { v.muted = true; soundOn = false; v.play().catch(() => {}); }); } },
    toggleSound() { soundOn = !soundOn; v.muted = !soundOn; return soundOn; },
  };
}

async function start() {
  $('err').style.display = 'none'; $('retry').style.display = 'none';
  $('status').textContent = 'Starting camera…';
  let src;
  try { src = await loadContent(); } catch (e) { return fail('Could not load the animation: ' + e.message); }
  if (q.has('fakecam')) await (await import('./dev-fakecam.js')).installFakeCam();
  const mindar = new MindARThree({
    container: $('ar'),
    imageTargetSrc: './targets.mind',
    uiLoading: 'yes', uiScanning: 'no', uiError: 'yes',
    // One-Euro smoothing: low cutoff when still (no jitter), high beta so it keeps up when the phone moves
    filterMinCF: q.has('cf') ? parseFloat(q.get('cf')) : 0.001,
    filterBeta: q.has('beta') ? parseFloat(q.get('beta')) : 1000,
    warmupTolerance: 2, missTolerance: 6,
  });
  const { renderer, scene, camera } = mindar;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const anchor = mindar.addAnchor(0);
  src.build(anchor.group);

  let tracking = false, lostAt = -1e9, fade = 0;
  const clock = new THREE.Clock();
  anchor.onTargetFound = () => {
    tracking = true;
    if (performance.now() - lostAt > 2500) { fade = 0; src.restart(); }
    src.found();
    $('hint').style.display = 'none';
  };
  anchor.onTargetLost = () => {
    tracking = false; lostAt = performance.now();
    src.lost();
    $('hint').style.display = 'block';
  };

  try {
    await mindar.start();
  } catch (e) {
    try { mindar.stop(); } catch {}
    $('ar').innerHTML = '';
    const why = e && (e.message || e.name);
    return fail('Camera could not start. Allow camera access for this page, then tap Try again.' + (why ? ' (' + why + ')' : ''));
  }
  $('intro').style.display = 'none';
  $('hint').style.display = 'block';
  $('hud').style.display = 'flex';
  $('sound').style.display = 'block';
  // first tap anywhere turns the sound on (browsers block autoplay with sound)
  const firstTap = () => { src.enableSound(); $('sound').style.display = 'none'; $('mute').textContent = '🔊'; };
  window.addEventListener('pointerdown', firstTap, { once: true, capture: true });
  // tap the dancer and she twirls for you
  renderer.domElement.style.pointerEvents = 'auto';
  window.addEventListener('pointerdown', (ev) => {
    if (!tracking || ev.target.closest('#hud')) return;
    const r = renderer.domElement.getBoundingClientRect();
    src.tap(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera);
  });

  const ghost = q.has('ghost') ? parseFloat(q.get('ghost')) : 1; // ?ghost=0.5: dev alignment check
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (tracking) {
      fade = Math.min(1, fade + dt / 0.45);
      src.setOpacity(fade * fade * (3 - 2 * fade) * ghost);
      // hold the still painting while the overlay fades in, then it comes alive
      if (fade >= 1) src.tick(dt, camera); else src.idle(camera);
    }
    renderer.render(scene, camera);
  });

  $('mute').onclick = (e) => { e.stopPropagation(); $('mute').textContent = src.toggleSound() ? '🔊' : '🔇'; };
  $('replay').onclick = () => { src.restart(); };
}

function fail(msg) {
  $('intro').style.display = 'flex';
  $('status').textContent = '';
  $('err').style.display = 'block'; $('err').textContent = msg;
  $('retry').style.display = 'inline-block';
}

$('retry').addEventListener('click', start);
// start immediately: scanning the QR opens this page and the camera comes up on its own
start();
