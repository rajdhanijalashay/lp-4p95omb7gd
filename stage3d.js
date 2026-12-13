import * as THREE from 'three';
import { buildDancer3D } from './model3d.js';

// The painting as a 3D diorama seen through a window in the wall.
// Anchor space (MindAR): painting is 1 unit wide, centred on the origin, +z points out of the wall.
export function buildStage(scene2d, anchorGroup) {
  const W = scene2d.W, H = scene2d.H, U = 1 / W;
  // layers are rescaled every frame from the live camera distance, so a head-on view always matches the print
  const layers = [];
  const group = new THREE.Group();
  anchorGroup.add(group);
  const fading = [];
  const tex = (cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
  };

  // portal: an invisible wall with a painting-shaped hole; anything behind it only shows through the hole
  const hw = 0.5, hh = H / W / 2;
  const wall = new THREE.Shape();
  wall.moveTo(-20, -20); wall.lineTo(20, -20); wall.lineTo(20, 20); wall.lineTo(-20, 20); wall.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-hw, -hh); hole.lineTo(-hw, hh); hole.lineTo(hw, hh); hole.lineTo(hw, -hh); hole.closePath();
  wall.holes.push(hole);
  const occluder = new THREE.Mesh(new THREE.ShapeGeometry(wall), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occluder.renderOrder = -10;
  group.add(occluder);

  function layer(cv, depth, pxTop, pxH, pad, over = 0) {
    const t = tex(cv);
    // overscan: extend the plane past the painting edges with a mirrored copy, so steep angles never see a gap
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const pw = 1, ph = pxH * U;
    const geo = new THREE.PlaneGeometry(pw + 2 * over, ph + 2 * over);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    const fw = W / (W + 2 * pad), f0 = pad / (W + 2 * pad);
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) + pw / 2) / pw, v = (pos.getY(i) + ph / 2) / ph;
      uv.setXY(i, f0 + u * fw, v);
    }
    uv.needsUpdate = true;
    const k = 1;
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geo, m);
    const yc = (H / 2 - (pxTop + pxH / 2)) * U;
    mesh.position.set(0, yc * k, -depth); mesh.scale.setScalar(k);
    group.add(mesh); fading.push([m, 1]);
    const L = { mesh, t, k, depth, yc, xc: 0 };
    layers.push(L);
    return L;
  }
  layer(scene2d.sky, 0.45, -scene2d.SKY_TOP, scene2d.SKY_H + scene2d.SKY_TOP, scene2d.PAD, 0.5);
  const ridgeDepths = [0.33, 0.23, 0.14, 0.05];
  scene2d.ridges.forEach((cv, i) => layer(cv, ridgeDepths[i], 0, H, scene2d.PAD, 0.5));
  const fx = layer(scene2d.fx, 0.02, 0, H, 0);

  // sun glow (additive), lives at the sky's depth
  const gcv = document.createElement('canvas'); gcv.width = gcv.height = 256;
  { const c = gcv.getContext('2d'); const g = c.createRadialGradient(128, 128, 10, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,236,190,1)'); g.addColorStop(0.3, 'rgba(255,200,130,0.45)'); g.addColorStop(1, 'rgba(255,200,130,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256); }
  const glowMat = new THREE.MeshBasicMaterial({ map: tex(gcv), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), glowMat);
  group.add(glow);
  layers.push({ mesh: glow, depth: 0.44, yc: (H / 2 - 188) * U, xc: (300 - W / 2) * U, glow: true });

  // the dancer: a cut-out card on a pivot at her pelvis; it can cartwheel, turn to face you and step out of the wall
  const B = scene2d.BOX;
  const cardTex = tex(scene2d.card);
  const cardMat = new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, opacity: 0, depthWrite: false, alphaTest: 0.02, side: THREE.DoubleSide, toneMapped: false });
  const cardMats = [cardMat];
  const cardGeo = new THREE.PlaneGeometry(B.w * U, B.h * U);
  cardGeo.translate(0, ((B.h / 2) - 560) * U, 0); // pivot sits 560px below the card top (her pelvis)
  const card = new THREE.Mesh(cardGeo, cardMat);
  card.renderOrder = 6;
  const pivot = new THREE.Group();
  const flipper = new THREE.Group();   // somersault axis (horizontal)
  const spinner = new THREE.Group();   // cartwheel axis (towards the viewer)
  pivot.add(flipper); flipper.add(spinner); spinner.add(card); group.add(pivot);
  // the real 3D dancer (same skeleton); the flat painted card cross-fades into her and back
  const model = buildDancer3D();
  spinner.add(model.root);
  const hemi = new THREE.HemisphereLight(0xffe2c0, 0x3a1408, 2.2); group.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.2); sun.position.set(-0.6, 0.9, 1.2); group.add(sun); group.add(sun.target);
  // body thickness: a stack of darker copies behind the card so she reads as a solid figure from an angle
  const THICK = 10, STEP = 0.0016;
  for (let i = 1; i <= THICK; i++) {
    const m = new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, opacity: 0, depthWrite: false, alphaTest: 0.3, side: THREE.DoubleSide, toneMapped: false });
    const shade = 0.55 - 0.25 * (i / THICK);
    m.color.setRGB(shade, shade * 0.8, shade * 0.7);
    const slab = new THREE.Mesh(cardGeo, m);
    slab.position.z = -i * STEP; slab.renderOrder = 5;
    spinner.add(slab); cardMats.push(m);
  }
  const PIV_Y = (H / 2 - 542) * U;

  // soft shadow on the "floor" in front of the wall while she is outside
  const scv = document.createElement('canvas'); scv.width = scv.height = 128;
  { const c = scv.getContext('2d'); const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(30,8,2,0.55)'); g.addColorStop(1, 'rgba(30,8,2,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
  const outShadowMat = new THREE.MeshBasicMaterial({ map: tex(scv), transparent: true, opacity: 0, depthWrite: false });
  const outShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.1), outShadowMat);
  outShadow.renderOrder = 4;
  group.add(outShadow);

  let opacity = 0;
  const tmp = new THREE.Vector3();
  const ray = new THREE.Raycaster();

  return {
    setOpacity(o) {
      opacity = o;
      for (const [m, s] of fading) m.opacity = o * s;
    },
    applyMorph(mo) {
      for (const m of cardMats) m.opacity = opacity * (1 - mo);
      model.setOpacity(opacity * mo);
      model.root.visible = mo > 0.01; card.visible = mo < 0.99;
      for (const sl of spinner.children) if (sl !== model.root && sl !== card) sl.visible = mo < 0.99;
    },
    update(t, dt, camera) {
      // where is the viewer, in painting space?
      group.updateMatrixWorld();
      const cam = group.worldToLocal(tmp.copy(camera.position));
      const Dc = THREE.MathUtils.clamp(cam.z, 0.25, 6);
      if (window.__dbg3d) window.__dbg3d = { cam: cam.toArray().map((v) => +v.toFixed(3)), Dc };
      for (const L of layers) {
        const k = (Dc + L.depth) / Dc;
        L.mesh.position.set(L.xc * k, L.yc * k, -L.depth);
        if (!L.glow) L.mesh.scale.setScalar(k); else L.k = k;
      }
      const r = scene2d.render3d(t, dt, { look: (cam.x - pivot.position.x) / Math.max(0.3, cam.z) * 2.2, staticBg: true });
      // painted girl -> 3D girl at the start, and back into the painting at the end
      const LP = scene2d.LOOP, sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
      const morph = sm(0.7, 1.7, t) * (1 - sm(LP - 1.1, LP - 0.2, t));
      model.pose(r.J, r.p);
      this.applyMorph(morph);
      const st = r.stage;
      fx.t.needsUpdate = true; cardTex.needsUpdate = true;
      pivot.position.set(st.dx * U, PIV_Y + st.lift * U * (1 - 0.45 * st.out) - 0.06 * st.out, -0.004 + st.z);
      spinner.rotation.z = st.rot;
      flipper.rotation.x = -st.flip;
      // once she is out of the wall she turns to face you
      const yaw = Math.atan2(cam.x - pivot.position.x, Math.max(0.05, cam.z - pivot.position.z));
      pivot.rotation.y = THREE.MathUtils.clamp(yaw, -0.8, 0.8) * st.out;
      glowMat.opacity = opacity * r.env * 0.6 * r.flare; // painting stays still; only a glow at her climax
      glow.scale.setScalar((1 + 0.6 * r.flare) * (layers.find((l) => l.glow).k || 1));
      // floor shadow under her feet when outside (the floor is the plane through the painting's bottom edge)
      outShadow.position.set(pivot.position.x, PIV_Y - 0.06 - 0.235, pivot.position.z);
      outShadow.rotation.x = -Math.PI / 2;
      outShadowMat.opacity = opacity * st.out * (1 - Math.min(1, st.lift / 260)) * 0.9;
    },
    hit(ndc, camera) {
      ray.setFromCamera(ndc, camera);
      if (model.root.visible && ray.intersectObject(model.root, true).length) return true;
      const h = ray.intersectObject(card, false)[0];
      if (!h || !h.uv) return false;
      // ignore taps on the transparent parts of the card
      const cv = scene2d.card, c = cv.getContext('2d');
      const a = c.getImageData(Math.floor(h.uv.x * cv.width), Math.floor((1 - h.uv.y) * cv.height), 1, 1).data[3];
      return a > 10;
    },
  };
}
