/* Ripple 3D view: the real model, lit by the app's own LED simulation.
   The classic app script keeps running the dot physics; this module only renders.
   Drag (Ocean > Touch) turns the device and real gravity drives the light. In Session the lid slides open along its curved track and a stick goes in. */
import * as THREE from './lib/three.module.min.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
import { RoomEnvironment } from './lib/RoomEnvironment.js';

/* lid track, measured from the CAD: a 10.45 mm arc around the curved end (centre in device x/z, metres).
   The lid covers -158..-86 deg of it and slides 42 deg toward the long side to uncover the stick hole.
   Its edges lean 0.027 mm/deg against the track's 0.0064, so it is straightened to run parallel. */
const LID = { pivot: [-0.01386, 0, -0.02183], angle: 43.2135 * Math.PI / 180, shear: 0.0207e-3, thetaC: -122, trackRise: 0.0064e-3, push: 0.0003, lift: 0.00035 ,
  /* exact screw motion measured between the closed (ripple_2) and open (ripple_3) CAD lids */
  axis: [-0.19392, 0.97347, -0.12146], screwP: [-0.010559, -0.004614, -0.020125], slide: -0.000099 };   /* lift: centres the lid between the recess edges (it sat 0.3-0.4 mm low) */
const S = 24;                                                           /* texture pixels per LED cell */

const stageEl = document.getElementById('stage'), wrap = stageEl.parentElement, cv2d = document.getElementById('c');
const btn = document.getElementById('view3d');
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
catch (e) { btn.hidden = true; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const gl = renderer.domElement; gl.id = 'c3d'; gl.setAttribute('aria-hidden', 'true');
Object.assign(gl.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'none', touchAction: 'none' });
stageEl.appendChild(gl);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
const cam = new THREE.PerspectiveCamera(28, 1, 0.005, 5);
cam.position.set(0, 0.03, 0.30); cam.lookAt(0, 0, 0);
const key = new THREE.DirectionalLight(0xffffff, 0.75); key.position.set(-0.4, 0.8, 0.6); scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 0.5); rim.position.set(0.5, 0.3, -0.6); scene.add(rim);
const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(0.1, -0.1, 1); scene.add(fill);   /* soft front fill so faces turned to you never go black */

/* LED texture painted from the simulation */
const PAD = 6, GW = NC + 2 * PAD, GH = NR + 2 * PAD, GRID = { cells: [] };   /* the 3D LED grid: the app's grid plus a border */
const led = document.createElement('canvas'); led.width = GW * S; led.height = GH * S;
const lctx = led.getContext('2d');
const ledTex = new THREE.CanvasTexture(led); ledTex.flipY = false; ledTex.colorSpace = THREE.SRGBColorSpace;
ledTex.anisotropy = 4;

const mats = {
  body: new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0 }),
  /* fine matte translucent cover: alpha, not glass transmission, so the dots stay crisp like the real diffuser */
  shell: new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false }),
  inner: new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: 0xffffff, emissiveMap: ledTex, emissiveIntensity: 1.8 }),
  lid: new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0 }),
  /* inside faces render black, so seams and gaps read as shadow instead of white fragments */
  void: new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.BackSide }),
  /* satin brushed metal like the render: light and soft, so the track plate reads as a surface, not a hole */
  metal: new THREE.MeshStandardMaterial({ color: 0xd2cdc5, roughness: 0.32, metalness: 0.35 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x232120, roughness: 0.6 }),
};

const device = new THREE.Group(); scene.add(device);       /* orientation the user controls */
const lidPivot = new THREE.Group(); lidPivot.position.fromArray(LID.screwP);
const LID_AX = new THREE.Vector3().fromArray(LID.axis).normalize();
let ready = false, lidT = 0, stickT = 0, stickRod = null, stickAxis = null;
/* the 2D view stays for the two-device Encounter and for drawing a pattern on the device */
const flat = () => mode === 'tap' || (mode === 'custom' && custSub === 'pattern');
const turnable = () => mode === 'drag' || (mode === 'custom' && custSub === 'light');

/* the viewer blocks data: URLs, so decode the embedded buffer here and hand it over as a blob: URL */
async function loadModel() {
  const j = await (await fetch('ripple.json')).json();
  for (const b of j.buffers) if (b.uri && b.uri.startsWith('data:')) {
    const bin = atob(b.uri.slice(b.uri.indexOf(',') + 1)), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    b.uri = URL.createObjectURL(new Blob([u]));
  }
  return new Promise((ok, no) => new GLTFLoader().parse(JSON.stringify(j), '', ok, no));
}
loadModel().then(g => {
  const parts = [];
  g.scene.traverse(o => { if (o.isMesh) parts.push(o); });
  for (const o of parts) {
    const n = o.name.toLowerCase();
    o.material = n.startsWith('shell') ? mats.shell : n.startsWith('inner') ? mats.inner
      : n.startsWith('lidtrack') || n.startsWith('chamberring') ? mats.metal
      : n.startsWith('chamber') ? mats.dark : mats.body;
    o.updateMatrixWorld();
    const m = o.matrixWorld.clone(); o.removeFromParent();
    o.matrix.copy(m); o.matrix.decompose(o.position, o.quaternion, o.scale);
    if (n.startsWith('lid') && !n.startsWith('lidtrack')) {
      const P = o.geometry.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrix);
        const th = Math.atan2(v.z - LID.pivot[2], v.x - LID.pivot[0]) * 180 / Math.PI;
        P.setY(i, P.getY(i) - LID.shear * (th - LID.thetaC) / o.scale.y);
        /* a hair outward from the arc so the straightened lid clears the parts behind it */
        const dx = v.x - LID.pivot[0], dz = v.z - LID.pivot[2], rr = Math.hypot(dx, dz), k = (rr + LID.push) / rr;
        P.setX(i, P.getX(i) + dx * (k - 1) / o.scale.x); P.setZ(i, P.getZ(i) + dz * (k - 1) / o.scale.z);
      }
      P.needsUpdate = true; o.geometry.computeBoundingSphere();
      o.material = mats.lid; o.position.sub(lidPivot.position); lidPivot.add(o); o.userData.lid = true;
    }
    else device.add(o);
  }
  for (const o of parts) if (o.material === mats.body || o.material === mats.lid) o.add(new THREE.Mesh(o.geometry, mats.void));
  device.add(lidPivot);
  const ch = parts.find(o => /^chamber$|^chamber\b/i.test(o.name) && !/ring/i.test(o.name));
  if (ch) makeStick(ch);
  const inner = parts.find(o => o.name.toLowerCase().startsWith('inner'));
  if (inner) mapGrid(inner, parts.filter(o => o.name.toLowerCase().startsWith('body')));
  ready = true; applyFinish(); setView(true);
}).catch(e => { console.error('Ripple 3D: model failed to load', e); btn.hidden = true; });

/* Lay the app's LED grid flat onto the inner surface: straight top-down projection, one uniform pitch,
   fitted inside the flat area with a margin. Stick/lid corner = top-left of the grid, as in the 2D app. */
function mapGrid(o, body) {
  const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, M = o.matrix;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M), n = new THREE.Vector3();
  const X = [], Z = [], UP = [];
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(M); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
    X.push(v.x); Z.push(v.z); UP.push(n.y);
  }
  /* rasterise the flat top (triangles whose corners all face up) into a mask, 0.2 mm per pixel */
  const FLAT = 0.95, RES = 0.0002, idx = g.index ? g.index.array : [...Array(P.count).keys()];
  let x0 = 1, x1 = -1, z0 = 1, z1 = -1;
  for (let i = 0; i < P.count; i++) if (UP[i] > FLAT) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const MW = Math.ceil((x1 - x0) / RES) + 1, MH = Math.ceil((z1 - z0) / RES) + 1, mk = new Uint8Array(MW * MH);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    if (UP[a] < FLAT || UP[b] < FLAT || UP[c] < FLAT) continue;
    const ax = (X[a] - x0) / RES, az = (Z[a] - z0) / RES, bx = (X[b] - x0) / RES, bz = (Z[b] - z0) / RES, cx = (X[c] - x0) / RES, cz = (Z[c] - z0) / RES;
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
    for (let zz = Math.max(0, Math.floor(Math.min(az, bz, cz))); zz <= Math.min(MH - 1, Math.ceil(Math.max(az, bz, cz))); zz++)
      for (let xx = Math.max(0, Math.floor(Math.min(ax, bx, cx))); xx <= Math.min(MW - 1, Math.ceil(Math.max(ax, bx, cx))); xx++) {
        const l1 = ((bz - cz) * (xx - cx) + (cx - bx) * (zz - cz)) / d, l2 = ((cz - az) * (xx - cx) + (ax - cx) * (zz - cz)) / d;
        if (l1 >= -0.02 && l2 >= -0.02 && l1 + l2 <= 1.02) mk[zz * MW + xx] = 1;
      }
  }
  const on = (x, z) => { const i = Math.round((x - x0) / RES), j = Math.round((z - z0) / RES); return i >= 0 && j >= 0 && i < MW && j < MH && mk[j * MW + i] === 1; };
  /* the app's grid, unchanged in pitch and alignment, sized so its outline spans the flat top.
     LEDs then cover the whole flat top minus about one dot: cells the app has show the app's own value,
     the few extra edge cells copy their nearest app cell. */
  const sx = LID.pivot[0] < 0 ? 1 : -1, sz = LID.pivot[2] < 0 ? 1 : -1;
  const gx0 = Math.min(...OUT.map(q => q[0])), gx1 = Math.max(...OUT.map(q => q[0]));
  const gy0 = Math.min(...OUT.map(q => q[1])), gy1 = Math.max(...OUT.map(q => q[1]));
  /* same scale as the 2D app: its OUT outline is the CAD silhouette in LED pitches, so fit it to the real body outline */
  const bb = new THREE.Box3(); for (const m of body) { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix)); }
  const pitch = ((bb.max.x - bb.min.x) / (gx1 - gx0) + (bb.max.z - bb.min.z) / (gy1 - gy0)) / 2;
  const gcx = (gx0 + gx1) / 2, gcy = (gy0 + gy1) / 2, ox = (bb.min.x + bb.max.x) / 2, oz = (bb.min.z + bb.max.z) / 2;
  const toX = c => ox + sx * (c - gcx) * pitch, toZ = r => oz + sz * (r - gcy) * pitch;
  const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
  const pts = cellList.map(k => [k % NC, k / NC | 0, k]);
  GRID.cells = [];
  for (let r = -PAD; r < NR + PAD; r++) for (let c = -PAD; c < NC + PAD; c++) {
    const x = toX(c), z = toZ(r);
    if (!on(x, z) || RING.some(([dx, dz]) => !on(x + dx * pitch, z + dz * pitch))) continue;
    let best = -1, bd = 1e9;
    for (const [pc, pr, k] of pts) { const d = (pc - c) ** 2 + (pr - r) ** 2; if (d < bd) { bd = d; best = k; } }
    GRID.cells.push([c + PAD, r + PAD, best]);
  }
  window.__ripplePitchMM = +(pitch * 1000).toFixed(2);
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const gx = (X[i] - ox) / (sx * pitch) + gcx + PAD, gy = (Z[i] - oz) / (sz * pitch) + gcy + PAD, off = UP[i] < 0.9;
    uv[2 * i] = off ? -1 : (gx + 0.5) / GW; uv[2 * i + 1] = off ? -1 : (gy + 0.5) / GH;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/* heated-tobacco stick, slid along the chamber's own axis */
function makeStick(o) {
  const P = o.geometry.attributes.position, v = new THREE.Vector3(), pts = [];
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrix); pts.push(v.clone()); }
  const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
  let sxx = 0, sxz = 0, szz = 0; for (const p of pts) { const dx = p.x - c.x, dz = p.z - c.z; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
  const a = 0.5 * Math.atan2(2 * sxz, sxx - szz), d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  if (d.z > 0) d.negate();                                     /* point out through the lid end */
  let lo = Infinity, hi = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (const p of pts) { const t = p.clone().sub(c).dot(d); lo = Math.min(lo, t); hi = Math.max(hi, t); ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y); }
  const mouth = c.clone().addScaledVector(d, hi); mouth.y = (ymin + ymax) / 2;
  const R = 0.0027, IN = Math.min(0.026, hi - lo - 0.002), OUTL = 0.019, L = IN + OUTL;
  const g = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.85 });
  const filt = new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L - 0.009, 32), paper); body.position.y = -(0.009) / 2;
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.009, 32), filt); tip.position.y = (L - 0.009) / 2;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.004, R * 1.004, 0.0012, 32), new THREE.MeshStandardMaterial({ color: 0xb9a27a, roughness: 0.6 }));
  band.position.y = (L - 0.009) / 2 - 0.0008;
  g.add(body, tip, band);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  stickAxis = { mouth, d, center: mouth.clone().addScaledVector(d, OUTL - L / 2) };
  g.visible = false; device.add(g); stickRod = g;
}

let lastFinish = '';
function applyFinish() {
  const f = FINISH[finish]; lastFinish = finish;
  mats.body.color.set(f.shell); mats.lid.color.set(f.shell); mats.shell.color.set(f.shell);
  mats.inner.color.set(f.shell);
}

/* orientation: rest pose stands the device up toward you, lid end on top, like the 2D view */
const REST = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.36, 0, 0));
const q = REST.clone(), qTarget = REST.clone();
/* Session: tip the lid end toward you so the slide and the stick read */
const SESSION = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.95, 0.42, 0, 'YXZ'));
let lift = 0, tPrev = performance.now();
let drag = null, view = false, lastMode = '', lastShow = null;

function setView(on) {
  view = on && ready; view3d = view;
  lastShow = null;
  btn.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.view === '3d') === view ? 'true' : 'false'));
  lastMode = '';
}
btn.querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view === '3d'));

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
/* capture on the parent so the 2D handlers never see 3D gestures */
wrap.addEventListener('pointerdown', e => {
  if (!view || flat() || e.target.closest('button')) return;
  if (!turnable()) return;
  e.stopPropagation(); e.preventDefault(); stageEl.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, t: performance.now(), tap: true };
}, true);
wrap.addEventListener('pointermove', e => {
  if (!drag) return; e.stopPropagation();
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  if (Math.abs(dx) + Math.abs(dy) > 2) drag.tap = false;
  const k = 0.009;
  /* sideways = tilt it like a tray (roll in the screen plane, a touch of turn for depth), so gravity moves across the dots
     and the light pours; up and down = tip it toward or away from you */
  const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -dx * k);
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx * k * 0.3);
  const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * k);
  qTarget.premultiply(qz).premultiply(qy).premultiply(qx).normalize();
}, true);
['pointerup', 'pointercancel'].forEach(ev => wrap.addEventListener(ev, e => {
  if (!drag) return; e.stopPropagation();
  const now = performance.now();
  if (drag.tap && now - (wrap._lastTap || 0) < 320) qTarget.copy(REST);   /* double tap: back to rest */
  if (drag.tap) wrap._lastTap = now;
  drag = null;
}, true));

function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); cam.aspect = w / h;
  /* fit the device: wider stages zoom in a little */
  cam.position.set(0, 0.03, 0.30 * Math.max(1, 0.62 / cam.aspect) * 0.76); cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stageEl); resize();

function paintLED(V) {
  const f = FINISH[finish], on = ledColor()[0], off = f.off || [0, 0, 0], D = V.view && V.view.length ? V.view : V.disp;
  lctx.fillStyle = '#000'; lctx.fillRect(0, 0, led.width, led.height);
  const sess = mode === 'smoke' && typeof window.sessionFactor === 'function', r = S * 0.3, offA = (off[0] + off[1] + off[2]) > 0 ? 0.03 : 0;
  for (const [c, rr, k] of GRID.cells) {
    const sf = sess ? window.sessionFactor(k) : null, x = (c + 0.5) * S, y = (rr + 0.5) * S,
      v = Math.min(1, (D[k] || 0) * (sf ? sf[0] : 1) + (sf && sf[2] || 0)) ** 1.6;
    lctx.fillStyle = `rgba(${on[0]},${on[1]},${on[2]},${Math.max(offA, v)})`;
    lctx.beginPath(); lctx.arc(x, y, r, 0, 6.2832); lctx.fill();
  }
  ledTex.needsUpdate = true;
}

const inv = new THREE.Quaternion(), down = new THREE.Vector3();
function tick() {
  requestAnimationFrame(tick);
  if (!ready) return;
  const show = view && !flat();
  if (show !== lastShow) { lastShow = show; gl.style.display = show ? 'block' : 'none'; cv2d.style.visibility = show ? 'hidden' : 'visible'; }
  if (mode !== lastMode) {
    lastMode = mode;
    if (view && mode === 'drag') hint.textContent = 'Drag to tilt it, the light pours with gravity.';
    if (view && !turnable()) qTarget.copy(mode === 'smoke' ? SESSION : REST);
  }
  if (!show) { view3d = view; return; }
  if (finish !== lastFinish) applyFinish();

  /* where the device points: Tilt = user drag; Spin and Motion = the 2D app's own gravity, shown as a roll */
  if (mode === 'spin') qTarget.copy(REST).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -angle));
  if (mode === 'phone' && phoneG) {
    const a = Math.atan2(phoneG[0], phoneG[1]);
    qTarget.copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a)).multiply(REST);
  }
  const tNow = performance.now(), dt = Math.min(0.1, (tNow - tPrev) / 1000); tPrev = tNow;
  q.slerp(qTarget, 1 - Math.pow(0.0005, dt)); device.quaternion.copy(q);
  lift += ((mode === 'smoke' ? -0.016 : 0) - lift) * (1 - Math.pow(0.002, dt)); device.position.y = lift;

  /* real gravity in the device's own frame -> the 2D simulation's (x = local X, y = local Z) */
  inv.copy(q).invert(); down.set(0, -1, 0).applyQuaternion(inv);
  const m = Math.hypot(down.x, down.z);
  g3d = m > 0.04 ? [down.x / m * Math.min(1.4, m * 1.5), down.z / m * Math.min(1.4, m * 1.5)] : [0, 0.05];

  /* lid: manual toggle, and it opens by itself while a stick is in */
  /* Session only: lid slides open, then the stick goes in; on removal the stick comes out, then the lid closes */
  const stickIn = mode === 'smoke' && stick !== 'out';
  const lidWant = stickIn || stickT > 0.03 ? 1 : 0, stickWant = stickIn && lidT > 0.85 ? 1 : 0;
  /* time based: the lid takes ~0.6 s, the stick ~0.8 s */
  lidT = lidWant ? Math.min(1, lidT + dt / 0.6) : Math.max(0, lidT - dt / 0.6);
  stickT = stickWant ? Math.min(1, stickT + dt / 0.8) : Math.max(0, stickT - dt / 0.8);
  const se = stickT * stickT * (3 - 2 * stickT);
  const e = lidT * lidT * (3 - 2 * lidT);
  lidPivot.quaternion.setFromAxisAngle(LID_AX, LID.angle * e);
  lidPivot.position.fromArray(LID.screwP).addScaledVector(LID_AX, LID.slide * e); lidPivot.position.y += LID.lift;
  if (stickRod) {
    stickRod.visible = stickT > 0.01;
    stickRod.position.copy(stickAxis.center).addScaledVector(stickAxis.d, (1 - se) * 0.045);
  }

  paintLED(V);
  renderer.render(scene, cam);
}
if (window.__dbg3d) window.__r3d = { THREE, cam, device, lidPivot, qTarget, q };
tick();
