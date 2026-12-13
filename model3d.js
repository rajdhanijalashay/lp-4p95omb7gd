import * as THREE from 'three';
import { toW, drawHeadFront, skirtPath, DS } from './scene.js';

// A real 3D dancer built from geometry and driven by the same skeleton as the painted one.
// Units: painting widths (1536 px = 1). Local origin = her pelvis rest point (768, 542) in painting pixels.
const PX = 1 / 1536;
const ORIGIN = { x: 768, y: 542 };
const DEPTH = 0.62; // body depth relative to width (bodies are flatter front-to-back)

function mat(hex, opts = {}) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.62, metalness: 0, transparent: true, ...opts });
}

export function buildDancer3D() {
  const root = new THREE.Group();
  const body = new THREE.Group(); // turns (y), lives under root
  root.add(body);
  const M = {
    skin: mat('#b06a40', { roughness: 0.55 }),
    cloth: mat('#82201b', { roughness: 0.75 }),
    gold: mat('#e3ad48', { roughness: 0.28, metalness: 0.85 }),
    hair: mat('#1f0e08', { roughness: 0.5 }),
    jasmine: mat('#fff4e2', { roughness: 0.8 }),
    alta: mat('#a8141b', { roughness: 0.6 }),
  };
  const all = Object.values(M);

  // pleated skirt texture
  const pc = document.createElement('canvas'); pc.width = 512; pc.height = 64;
  { const c = pc.getContext('2d');
    for (let i = 0; i < 32; i++) {
      const g = c.createLinearGradient(i * 16, 0, i * 16 + 16, 0);
      g.addColorStop(0, '#c0452c'); g.addColorStop(0.5, '#82201b'); g.addColorStop(1, '#4c0e0c');
      c.fillStyle = g; c.fillRect(i * 16, 0, 16, 64);
      c.fillStyle = '#e3ad48'; c.fillRect(i * 16, 0, 1.5, 64);
    }
    c.fillStyle = '#e3ad48'; c.fillRect(0, 56, 512, 8);
  }
  const pleatTex = new THREE.CanvasTexture(pc); pleatTex.colorSpace = THREE.SRGBColorSpace; pleatTex.wrapS = THREE.RepeatWrapping;
  const skirtMat = new THREE.MeshStandardMaterial({ map: pleatTex, roughness: 0.75, side: THREE.DoubleSide, transparent: true });
  all.push(skirtMat);

  // face decal (her painted face, animated: eyes, blinks, brows)
  const fc = document.createElement('canvas'); fc.width = 160; fc.height = 200;
  const fctx = fc.getContext('2d');
  const faceTex = new THREE.CanvasTexture(fc); faceTex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, alphaTest: 0.05, toneMapped: false });
  all.push(faceMat);

  const Y = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  const s = DS * PX; // rig px -> units (rig drawing is scaled by DS)

  // a tapered segment between two points
  function segment(m, ra, rb) {
    const g = new THREE.CylinderGeometry(rb * s, ra * s, 1, 18, 1);
    const mesh = new THREE.Mesh(g, m); body.add(mesh);
    const ja = new THREE.Mesh(new THREE.SphereGeometry(ra * s, 16, 12), m); body.add(ja);
    const jb = new THREE.Mesh(new THREE.SphereGeometry(rb * s, 16, 12), m); body.add(jb);
    return {
      set(a, b) {
        tmpV.subVectors(b, a); const L = Math.max(1e-5, tmpV.length());
        mesh.position.addVectors(a, b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(Y, tmpV.normalize());
        mesh.scale.set(1, L, DEPTH * 1.3 > 1 ? 1 : 1);
        ja.position.copy(a); jb.position.copy(b);
      },
    };
  }
  function ring(m, r, tube) { const t = new THREE.Mesh(new THREE.TorusGeometry(r * s, tube * s, 8, 28), m); body.add(t); return t; }
  function placeRing(t, a, b, u) { // ring around segment a->b at fraction u
    t.position.lerpVectors(a, b, u);
    tmpV.subVectors(b, a).normalize();
    t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tmpV);
  }

  // torso: lathe profiles (x = radius, y = height up from pelvis, rig px)
  const lathe = (pts, m) => {
    const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r * s, h * s)), 28);
    const mesh = new THREE.Mesh(g, m); mesh.scale.z = DEPTH; return mesh;
  };
  const torso = new THREE.Group(); body.add(torso);
  torso.add(lathe([[0, 40], [30, 42], [26, 55], [30, 75], [38, 96]], M.skin));      // midriff
  torso.add(lathe([[37, 94], [42, 112], [44, 128], [50, 150], [56, 162], [46, 173], [14, 176], [0, 177]], M.cloth)); // blouse
  const belt = new THREE.Mesh(new THREE.TorusGeometry(27 * s, 4.5 * s, 8, 30), M.gold); belt.rotation.x = Math.PI / 2; belt.scale.y = DEPTH; belt.position.y = 50 * s; torso.add(belt);
  const neck1 = new THREE.Mesh(new THREE.TorusGeometry(15 * s, 2 * s, 6, 24, Math.PI), M.gold); neck1.position.set(0, 168 * s, 12 * s); neck1.rotation.z = Math.PI; torso.add(neck1);
  const neck2 = new THREE.Mesh(new THREE.TorusGeometry(25 * s, 1.6 * s, 6, 24, Math.PI), M.gold); neck2.position.set(0, 154 * s, 20 * s); neck2.rotation.z = Math.PI; neck2.rotation.x = -0.35; torso.add(neck2);
  const pend = new THREE.Mesh(new THREE.SphereGeometry(5 * s, 12, 10), M.alta); pend.position.set(0, 128 * s, 30 * s); torso.add(pend);
  // pleated dhavani over the chest (a slanted band)
  const dh = new THREE.Mesh(new THREE.BoxGeometry(18 * s, 125 * s, 3 * s), M.cloth); dh.position.set(-6 * s, 118 * s, 33 * s); dh.rotation.z = 0.5; torso.add(dh);
  const dhG = new THREE.Mesh(new THREE.BoxGeometry(21 * s, 125 * s, 1.5 * s), M.gold); dhG.position.set(-6 * s, 118 * s, 32 * s); dhG.rotation.z = 0.5; torso.add(dhG);

  // skirt: an open cone from the waist to the hem, pleated
  const skirtGeo = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true);
  const skirt = new THREE.Mesh(skirtGeo, skirtMat); body.add(skirt);

  // limbs
  const thighL = segment(M.cloth, 20, 15), thighR = segment(M.cloth, 20, 15);
  const shinL = segment(M.cloth, 15, 9.5), shinR = segment(M.cloth, 15, 9.5);
  const footL = segment(M.skin, 8, 6.5), footR = segment(M.skin, 8, 6.5);
  const cuffL = ring(M.gold, 11, 3), cuffR = ring(M.gold, 11, 3);
  const bellsL = ring(M.gold, 10, 2.6), bellsR = ring(M.gold, 10, 2.6);
  const uaL = segment(M.skin, 12.5, 10.5), uaR = segment(M.skin, 12.5, 10.5);
  const slL = segment(M.cloth, 15.5, 14), slR = segment(M.cloth, 15.5, 14);
  const faL = segment(M.skin, 10.5, 7.6), faR = segment(M.skin, 10.5, 7.6);
  const armL = ring(M.gold, 11.5, 2.4), armR = ring(M.gold, 11.5, 2.4);
  const bangL = [ring(M.gold, 9.5, 1.8), ring(M.gold, 9.5, 1.8)], bangR = [ring(M.gold, 9.5, 1.8), ring(M.gold, 9.5, 1.8)];
  const handL = segment(M.skin, 7.5, 5.5), handR = segment(M.skin, 7.5, 5.5);
  const fingL = segment(M.skin, 5.5, 3.2), fingR = segment(M.skin, 5.5, 3.2);
  const neck = segment(M.skin, 9.5, 9);

  // head
  const head = new THREE.Group(); body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), M.skin); skull.scale.set(23 * s, 30 * s, 24 * s); head.add(skull);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), M.hair); hairBack.scale.set(26 * s, 33 * s, 25 * s); hairBack.position.set(0, 4 * s, -6 * s); head.add(hairBack);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(15 * s, 20, 16), M.hair); bun.position.set(0, 10 * s, -30 * s); head.add(bun);
  const garland = new THREE.Mesh(new THREE.TorusGeometry(17 * s, 3.6 * s, 8, 30), M.jasmine); garland.position.set(0, 10 * s, -31 * s); head.add(garland);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(100 * s, 125 * s), faceMat); face.position.set(0, 3.5 * s, 23.5 * s); head.add(face);
  // braid down the back
  const braid = [];
  for (let i = 0; i < 11; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry((8.5 - i * 0.35) * s, 12, 10), i % 3 === 1 ? M.gold : M.hair); body.add(b); braid.push(b); }
  const tassel = new THREE.Mesh(new THREE.SphereGeometry(4 * s, 10, 8), M.alta); body.add(tassel);

  const v = (q, z = 0) => { const w = toW(q); return new THREE.Vector3((w.x - ORIGIN.x) * PX, (ORIGIN.y - w.y) * PX, z); };
  const along = (a, ang, len, z = 0) => ({ x: a.x + Math.sin(ang) * len, y: a.y + Math.cos(ang) * len, z });

  return {
    root,
    setOpacity(o) { for (const m of all) { m.opacity = o; m.depthWrite = o > 0.98; } },
    pose(J, p) {
      const P = J.pel;
      // torso frame
      torso.position.copy(v(P));
      torso.rotation.set(0, 0, -p.spine);
      // legs
      for (const [L, th, sh, ft, cu, be, side] of [[J.legL, thighL, shinL, footL, cuffL, bellsL, -1], [J.legR, thighR, shinR, footR, cuffR, bellsR, 1]]) {
        const h = v(L.h), k = v(L.k, 0.012), a = v(L.a, 0.006);
        th.set(h, k); sh.set(k, a);
        // foot: forward and turned out; pointed along the leg when lifted
        const d = new THREE.Vector3(Math.sin(L.fa) * 0.75, -Math.max(0, Math.cos(L.fa)) * 0.15 - (Math.cos(L.fa) < 0 ? Math.cos(L.fa) * 0.5 : 0), 0.65).normalize();
        ft.set(a, a.clone().addScaledVector(d, 30 * s));
        placeRing(cu, k, a, 0.86); placeRing(be, k, a, 0.97);
        void side;
      }
      // skirt cone: waist -> hem
      const sp = skirtPath(J, (p.spin || 0) * 0.9);
      const top = v({ x: (sp.wL.x + sp.wR.x) / 2, y: (sp.wL.y + sp.wR.y) / 2 });
      const hemMid = { x: (sp.hemL.x + sp.hemR.x) / 2, y: (sp.hemL.y + sp.hemR.y) / 2 + 10 };
      const bot = v(hemMid);
      const rTop = 30 * s, rBot = Math.max(34 * s, (Math.hypot(sp.hemR.x - sp.hemL.x, sp.hemR.y - sp.hemL.y) / 2) * s);
      skirt.geometry.dispose();
      skirt.geometry = new THREE.CylinderGeometry(rTop, rBot, 1, 48, 1, true);
      tmpV.subVectors(top, bot); const L = tmpV.length();
      skirt.position.addVectors(top, bot).multiplyScalar(0.5);
      skirt.quaternion.setFromUnitVectors(Y, tmpV.normalize());
      skirt.scale.set(1, L, DEPTH + 0.15 + (p.spin || 0) * 0.3);
      pleatTex.repeat.x = 1;
      // arms
      for (const [A, ua, sl, fa, ar, bg, hd, fg, side] of [[J.armL, uaL, slL, faL, armL, bangL, handL, fingL, -1], [J.armR, uaR, slR, faR, armR, bangR, handR, fingR, 1]]) {
        const sh = v(A.s), e = v(A.e, 0.012), w = v(A.w, 0.03);
        ua.set(sh, e); sl.set(sh, sh.clone().lerp(e, 0.42)); fa.set(e, w);
        placeRing(ar, sh, e, 0.64); placeRing(bg[0], e, w, 0.82); placeRing(bg[1], e, w, 0.9);
        const hEnd = along(A.w, A.ha, 22), fEnd = along(A.w, A.ha, 40);
        const hv = v(hEnd, 0.032), fv = v(fEnd, 0.033);
        hd.set(w, hv); fg.set(hv, fv);
        void side;
      }
      // neck + head
      const nb = v(J.neck), hc = v(J.hc);
      neck.set(nb, hc);
      head.position.copy(hc); head.rotation.set(0, 0, -J.headAng);
      // painted face, live
      fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.clearRect(0, 0, 160, 200);
      fctx.setTransform(1.6, 0, 0, 1.6, 0, 0);
      drawHeadFront(fctx, { hc: { x: 50, y: 66 }, headAng: 0, p }, [], -p.head * 0.9);
      faceTex.needsUpdate = true;
      // braid hangs behind, swinging when she turns
      const swing = (p.spin || 0) * 0.04;
      for (let i = 0; i < braid.length; i++) {
        braid[i].position.set(hc.x + Math.sin(i * 0.5) * 0.002 + swing * i * 0.15, hc.y - (18 + i * 15) * s, -24 * s - i * 0.4 * s);
      }
      tassel.position.copy(braid[braid.length - 1].position).add(new THREE.Vector3(0, -12 * s, 0));
      // real turn about her vertical axis through the pelvis: T = c - R c
      const th = p.turn || 0, cx = v(P).x;
      body.rotation.y = th;
      body.position.set(cx - Math.cos(th) * cx, 0, Math.sin(th) * cx);
    },
  };
}
