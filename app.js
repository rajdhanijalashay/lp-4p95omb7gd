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
  const { createScene, W, H, LOOP } = await import('./scene.js');
  const { createAudio } = await import('./audio.js');
  const audio = createAudio();
  const scale = q.get('q') === 'hi' ? 1 : q.get('q') === 'lo' ? 0.6 : mobile ? 0.8 : 1;
  const paint = document.createElement('canvas');
  const scene2d = createScene(paint, { scale });
  scene2d.render(0, 0, { still: true });
  scene2d.on((e, d) => audio.event(e, d));
  let t = 0, tex, active = false;
  return {
    aspect: W / H,
    makeTexture() { tex = new THREE.CanvasTexture(paint); return tex; },
    enableSound() { audio.unlock(); audio.setActive(active); },
    restart() { t = 0; scene2d.reset(); scene2d.render(0, 0, { still: true }); if (tex) tex.needsUpdate = true; },
    found() { active = true; audio.setActive(true); },
    lost() { active = false; audio.setActive(false); },
    tick(dt) { t += dt; if (t >= LOOP) t -= LOOP; scene2d.render(t, dt); tex.needsUpdate = true; },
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
    aspect: v.videoWidth / v.videoHeight,
    makeTexture() { return new THREE.VideoTexture(v); },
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

  const tex = src.makeTexture();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, toneMapped: false });
  // MindAR anchor space: the target is 1 unit wide, centred on the origin -> exact fit, nothing outside
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1 / src.aspect), mat);
  const anchor = mindar.addAnchor(0);
  anchor.group.add(plane);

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

  const ghost = q.has('ghost') ? parseFloat(q.get('ghost')) : 1; // ?ghost=0.5: dev alignment check
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (tracking) {
      fade = Math.min(1, fade + dt / 0.45);
      mat.opacity = fade * fade * (3 - 2 * fade) * ghost;
      // hold the still painting while the overlay fades in, then it comes alive
      if (fade >= 1) src.tick(dt);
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
