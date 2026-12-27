import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const maxRatio = Math.min(devicePixelRatio, 2);
let ratio = maxRatio, acc = 0, frames = 0;
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.65;
// lowers resolution when frames get slow, raises it again when there is headroom
export function adapt(dt) {
  acc += dt; if (++frames < 90) return;
  const avg = acc / frames; acc = frames = 0;
  const next = THREE.MathUtils.clamp(ratio + (avg > .022 ? -.15 : avg < .0175 ? .1 : 0), .7, maxRatio);
  if (next !== ratio) renderer.setPixelRatio(ratio = next);
}

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#b9a4a0', 140, 700);
export const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 900);
function makeSky() {
  const sky = new Sky(); sky.scale.setScalar(5000);
  const u = sky.material.uniforms;
  u.turbidity.value = 6; u.rayleigh.value = 2; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .8;
  u.sunPosition.value.set(-30, 12, 20);
  return sky;
}
scene.add(makeSky());
const envScene = new THREE.Scene();
const floor = new THREE.Mesh(new THREE.CircleGeometry(900, 32), new THREE.MeshBasicMaterial({ color: '#2a2a26' }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -20;
envScene.add(makeSky(), floor);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0, 1, 20000).texture;
scene.environmentIntensity = .8;
export const sun = new THREE.DirectionalLight('#ffd6ae', 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 });
scene.add(sun, sun.target, new THREE.HemisphereLight('#c8d8ff', '#3b3a2c', .6));

/* ---------- procedural textures ---------- */
function tex(size, draw, color = true, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const speckle = (base, tones, n, r) => (g, s) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) { g.fillStyle = tones[i % tones.length]; g.fillRect(rnd(0, s), rnd(0, s), rnd(1, r), rnd(1, r)); }
};
const std = o => new THREE.MeshStandardMaterial(o), phys = o => new THREE.MeshPhysicalMaterial(o);
const grain = tex(512, speckle('#808080', ['#fff', '#222', '#aaa'], 14000, 3), false);
const asphalt = std({ map: tex(512, speckle('#46474b', ['#5d5e62', '#343539', '#74726e', '#3d3e42'], 16000, 3)), bumpMap: grain, bumpScale: 1.2, roughness: .82, vertexColors: true });
const grassMap = speckle('#4c6a2c', ['#5d7d34', '#3b5522', '#6f8a3c', '#48652a'], 18000, 4);
const grass = std({ map: tex(512, grassMap, true, 160, 160), roughness: 1 });
const gravel = std({ map: tex(256, speckle('#a8936d', ['#c4b08a', '#7d6b4c', '#96825f'], 5000, 4)), roughness: 1, vertexColors: true });
const kerb = std({ map: tex(128, (g, s) => { speckle('#c62320', ['#a81c1a'], 500, 3)(g, s); g.fillStyle = '#e8e6e0'; g.fillRect(0, s / 2, s, s / 2); }), bumpMap: grain, roughness: .6, vertexColors: true });
const white = std({ color: '#deddd6', roughness: .65, vertexColors: true });
const metal = std({ color: '#aeb4ba', metalness: .85, roughness: .4, side: THREE.DoubleSide });

/* ---------- circuit ---------- */
const radii = [185,185,152,179,141,171,176,143,146,185,157,182,182,149,176,138,168,174];
export const curve = new THREE.CatmullRomCurve3(radii.map((r, i) => {
  const a = i / radii.length * Math.PI * 2;
  return V(Math.cos(a) * r, 0, Math.sin(a) * r);
}), true, 'centripetal');
export const N = 900, HALF = 8;
export const pts = curve.getSpacedPoints(N).slice(0, N);
export const tan = pts.map((_, i) => curve.getTangentAt(i / N));
export const side = tan.map(t => V(-t.z, 0, t.x));
const length = curve.getLength();
const bend = tan.map((t, i) => { const u = tan[(i + 12) % N]; return t.z * u.x - t.x * u.z; });
const clear = (p, d) => pts.every((q, i) => i % 3 || p.distanceToSquared(q) > d * d);
const at = (i, o, y = 0) => pts[i % N].clone().addScaledVector(side[i % N], o).setY(y);

function ribbon(o0, o1, y, m, tile, cols = 1, shade = () => 1, keep = () => true) {
  const pos = [], uv = [], col = [], idx = [], reps = Math.round(length / tile), w = cols + 1;
  for (let i = 0; i <= N; i++) for (let k = 0; k <= cols; k++) {
    const o = o0 + (o1 - o0) * k / cols, p = at(i, o, y), c = shade(i % N, o);
    pos.push(p.x, p.y, p.z); uv.push(k / cols * Math.abs(o1 - o0) / tile, i / N * reps); col.push(c, c, c);
  }
  for (let i = 0; i < N; i++) if (keep(i)) for (let k = 0; k < cols; k++) {
    const a = i * w + k;
    idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; scene.add(mesh);
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), grass);
ground.rotation.x = -Math.PI / 2; ground.position.y = -.08; ground.receiveShadow = true; scene.add(ground);
// darker rubbered-in racing line that leans towards the inside of each corner
ribbon(-HALF, HALF, 0, asphalt, 6, 16, (i, o) => 1 - .45 * Math.exp(-(((o - THREE.MathUtils.clamp(bend[i] * 14, -5, 5)) / 2.2) ** 2)));
for (const s of [-1, 1]) {
  ribbon(s * HALF - .9 * (s > 0), s * HALF + .9 * (s < 0), .012, white, 4, 1, () => 1, i => Math.abs(bend[i]) < .1);
  ribbon(s > 0 ? HALF : -HALF - 1.5, s > 0 ? HALF + 1.5 : -HALF, .04, kerb, 3, 1, () => 1, i => Math.abs(bend[i]) >= .1);
  ribbon(s > 0 ? HALF + 1.5 : -HALF - 6, s > 0 ? HALF + 6 : -HALF - 1.5, -.03, gravel, 5, 1, () => 1, i => bend[i] * s < -.2);
}
for (let i = 0; i < 16; i++) for (let r = 0; r < 2; r++) if ((i + r) % 2 === 0) {
  const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), std({ color: '#eee' }));
  q.position.copy(at(0, i - 7.5, .02)).addScaledVector(tan[0], r); q.rotation.y = Math.atan2(tan[0].x, tan[0].z); scene.add(q);
}

// instances are grouped by area so off-screen ones are skipped
function scatter(geo, m, list, shadow = true) {
  const groups = new Map();
  for (const it of list) {
    const k = Math.floor((Math.atan2(it.p.z, it.p.x) + Math.PI) * 1.9);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  const o = new THREE.Object3D();
  for (const g of groups.values()) {
    const im = new THREE.InstancedMesh(geo, m, g.length);
    g.forEach((it, i) => {
      o.position.copy(it.p); o.rotation.set(0, it.r || 0, 0); o.scale.setScalar(it.s || 1); o.updateMatrix();
      im.setMatrixAt(i, o.matrix); if (it.c) im.setColorAt(i, it.c);
    });
    im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
  }
}
const rails = [], posts = [], tyres = [], trees = [], solids = [];
for (let i = 0; i < N; i += 3) for (const s of [-1, 1]) {
  const p = at(i, s * (HALF + 11));
  if (!clear(p, HALF + 9)) continue;
  const yaw = Math.atan2(tan[i].x, tan[i].z);
  for (const y of [.45, .85]) rails.push({ p: p.clone().setY(y), r: yaw });
  posts.push({ p: p.clone().setY(.55) });
  solids.push({ p, d: tan[i], half: length / N * 2, r: .1 });
  if (bend[i] * s < -.2) solids.push({ p: at(i, s * (HALF + 10)), d: tan[i], half: 0, r: .6 });
  if (bend[i] * s < -.2) for (const y of [.18, .52, .86]) tyres.push({ p: at(i, s * (HALF + 10), y) });
}
scatter(new THREE.BoxGeometry(.08, .28, length / N * 3.3), metal, rails, false);
scatter(new THREE.BoxGeometry(.12, 1.1, .12), metal, posts, false);
scatter(new THREE.TorusGeometry(.42, .17, 8, 14).rotateX(Math.PI / 2), std({ color: '#151517', roughness: .9 }), tyres);
for (let n = 0; n < 1400 && trees.length < 420; n++) {
  const i = n * 37 % N, p = at(i, (n % 2 ? 1 : -1) * rnd(HALF + 15, HALF + 60));
  if (clear(p, HALF + 14)) trees.push({ p, s: rnd(.7, 1.5), r: rnd(0, 6), c: new THREE.Color().setHSL(rnd(.22, .31), rnd(.3, .5), rnd(.35, .55)) });
}
const blobs = [[0, 5, 0, 2.3], [1.2, 4.2, .5, 1.5], [-1.1, 4.5, -.6, 1.6], [.2, 6.6, -.2, 1.5]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z));
scatter(mergeGeometries(blobs), std({ map: tex(256, speckle('#8fa870', ['#c2d69a', '#4d6338', '#6f8a50'], 4000, 7), true, 4, 3), roughness: 1, flatShading: true }), trees);
scatter(new THREE.CylinderGeometry(.22, .38, 4, 7).translate(0, 2, 0), std({ color: '#5a4332', roughness: 1 }), trees);
const gantry = new THREE.Group();
for (const x of [-10, 10]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.6, 8, .6), metal); m.position.set(x, 4, 0); m.castShadow = true; gantry.add(m); }
const banner = new THREE.Mesh(new THREE.BoxGeometry(21, 1.8, .6), std({ map: tex(512, (g, s) => { g.fillStyle = '#0c0d12'; g.fillRect(0, 0, s, s); g.fillStyle = '#fff'; g.font = 'italic 800 56px sans-serif'; g.textAlign = 'center'; g.save(); g.scale(1, 5); g.fillText('APEX RUSH', s / 2, 72); g.restore(); }) }));
banner.position.y = 8; gantry.add(banner);
gantry.position.copy(pts[0]); gantry.rotation.y = Math.atan2(tan[0].x, tan[0].z); scene.add(gantry);

// the car is three circles along its length, tested against each barrier and tyre stack
export function collide(pos, heading) {
  for (const z of [1.8, 0, -1.6]) {
    const x = pos.x + Math.sin(heading) * z, y = pos.z + Math.cos(heading) * z;
    for (const o of solids) {
      let dx = x - o.p.x, dz = y - o.p.z;
      const along = THREE.MathUtils.clamp(dx * o.d.x + dz * o.d.z, -o.half, o.half);
      dx -= o.d.x * along; dz -= o.d.z * along;
      const dist = Math.hypot(dx, dz), depth = 1.1 + o.r - dist;
      if (depth > 0 && dist > 0) return { x: dx / dist, z: dz / dist, depth };
    }
  }
  return null;
}

/* ---------- car (faces +z) ---------- */
export const car = new THREE.Group(), wheels = [], fronts = [];
const flakes = tex(256, speckle('#8080ff', ['#8a78ff', '#768aff', '#8088ff'], 6000, 2), false, 3, 3);
const paint = phys({ color: '#b3081c', metalness: .55, roughness: .32, clearcoat: 1, clearcoatRoughness: .04, normalMap: flakes, normalScale: new THREE.Vector2(.25, .25) });
const weave = tex(128, (g, s) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { g.fillStyle = (x + y) % 4 < 2 ? '#2b2d31' : '#0e0f11'; g.fillRect(x * 16, y * 16, 16, 16); } }, true, 5, 5);
const carbon = phys({ map: weave, bumpMap: weave, bumpScale: .4, metalness: .3, roughness: .42, clearcoat: .7, clearcoatRoughness: .15 });
const rubber = std({ color: '#141415', roughness: .93, bumpMap: grain, bumpScale: .6 });
const chrome = std({ color: '#c9ccd2', metalness: 1, roughness: .22 });
const visor = phys({ color: '#101a28', metalness: 1, roughness: .06 });
export const tail = std({ color: '#500', emissive: '#ff1630', emissiveIntensity: 1 });
export const disc = std({ color: '#2b2b2e', metalness: .8, roughness: .5, emissive: '#ff5a14', emissiveIntensity: 0 });

const parts = new Map();
function add(m, g) {
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const up = Math.abs(n.getY(i)) > .6, sideways = Math.abs(n.getX(i)) > .6;
    uv.setXY(i, up || !sideways ? p.getX(i) : p.getZ(i), up ? p.getZ(i) : p.getY(i));
  }
  if (!parts.has(m)) parts.set(m, []);
  parts.get(m).push(g);
}
const box = (m, w, h, d, x, y, z, rx = 0) => add(m, new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z));
const rod = (m, a, b, r = .025) => add(m, new THREE.TubeGeometry(new THREE.LineCurve3(V(...a), V(...b)), 1, r, 6));
// smooth body shell through cross-sections [z, halfWidth, bottom, top]
function loft(m, sec, cx = 0) {
  const R = 24, pos = [], idx = [];
  for (const [z, w, b, t] of sec) for (let k = 0; k <= R; k++) {
    const a = k / R * Math.PI * 2, f = v => Math.sign(v) * Math.abs(v) ** .65;
    pos.push(cx + f(Math.cos(a)) * w, (b + t) / 2 + f(Math.sin(a)) * (t - b) / 2, z);
  }
  for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < R; k++) {
    const a = i * (R + 1) + k, c = a + R + 1;
    idx.push(a, a + 1, c, a + 1, c + 1, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx); g.computeVertexNormals(); add(m, g);
}
loft(paint, [[-1.9, .22, .3, .7], [-.9, .34, .28, .82], [0, .38, .28, .8], [.6, .34, .3, .82], [1.5, .23, .34, .68], [2.3, .14, .32, .52], [2.75, .04, .34, .44]]);
for (const x of [-.55, .55]) loft(paint, [[-1.5, .14, .26, .5], [-.8, .27, .24, .66], [.1, .3, .26, .74], [.55, .24, .34, .7], [.58, .02, .5, .54]], x);
loft(paint, [[-2.05, .04, .7, .82], [-1.4, .13, .66, 1], [-.75, .2, .7, 1.3], [-.45, .15, .75, 1.3], [-.42, .02, 1, 1.1]]);
box(carbon, 1.75, .05, 3, 0, .22, -.5); box(carbon, 1.3, .05, .5, 0, .3, -2.1, .35);
for (const [y, z, a] of [[.2, 2.68, .05], [.29, 2.47, .28], [.39, 2.31, .5]]) box(carbon, 2.3, .03, .24, 0, y, z, -a);
for (const [y, z, a] of [[1.12, -2.1, .12], [1.31, -2.28, .5]]) box(carbon, 1.6, .045, .32, 0, y, z, -a);
for (const x of [-1, 1]) {
  box(paint, .04, .3, .72, x * 1.16, .33, 2.5); box(paint, .05, .75, .7, x * .83, 1.05, -2.18);
  box(paint, .22, .11, .12, x * .58, .9, .55); rod(carbon, [x * .34, .76, .55], [x * .52, .88, .55], .018);
  for (const z of [1.65, -1.45]) { rod(carbon, [x * .25, .62, z + .35], [x * .9, .52, z]); rod(carbon, [x * .25, .62, z - .35], [x * .9, .52, z]); rod(carbon, [x * .3, .34, z], [x * .9, .36, z]); }
  rod(carbon, [x * .14, .45, 2.45], [x * .14, .24, 2.62]);
}
add(carbon, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.33, .82, -.45), V(-.34, 1.14, .05), V(0, 1.18, .45), V(.34, 1.14, .05), V(.33, .82, -.45)]), 40, .045, 10));
rod(carbon, [0, .72, .55], [0, 1.18, .45], .04);
add(paint, new THREE.SphereGeometry(.2, 32, 20).translate(0, .98, -.12));
add(visor, new THREE.SphereGeometry(.204, 32, 8, .3, 2.5, 1.25, .45).translate(0, .98, -.12));
add(chrome, new THREE.CylinderGeometry(.09, .09, .35, 20, 1, true).rotateX(Math.PI / 2).translate(0, .62, -2.05));
box(tail, .22, .12, .06, 0, .42, -2.36);
for (const [m, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = mesh.receiveShadow = true; car.add(mesh); }

const wall = tex(512, (g, s) => {
  g.translate(s / 2, s / 2);
  g.strokeStyle = '#e8b21c'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, s * .43, 0, 7); g.stroke();
  g.fillStyle = '#eee'; g.font = '800 40px sans-serif'; g.textAlign = 'center';
  for (let n = 0; n < 2; n++) { [...'APEX RUSH'].forEach((ch, i) => { g.save(); g.rotate((i - 4) * .14); g.fillText(ch, 0, -s * .36); g.restore(); }); g.rotate(Math.PI); }
});
const lettering = std({ map: wall, transparent: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -1 });
for (const z of [1.65, -1.45]) for (const x of [-1.05, 1.05]) {
  const hub = new THREE.Group(), spin = new THREE.Group(), w = z > 0 ? .4 : .52, h = w / 2, out = Math.sign(x);
  hub.position.set(x, .46, z); hub.add(spin); car.add(hub);
  const put = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; spin.add(o); return o; };
  put(new THREE.LatheGeometry([[.29, -h], [.4, -h], [.45, -h + .04], [.46, -h + .1], [.46, h - .1], [.45, h - .04], [.4, h], [.29, h]].map(p => new THREE.Vector2(...p)), 48).rotateZ(Math.PI / 2), rubber);
  put(new THREE.RingGeometry(.29, .44, 48), lettering).position.x = out * (h + .004);
  spin.children[1].rotation.y = out * Math.PI / 2;
  put(new THREE.CylinderGeometry(.29, .29, w * .9, 32, 1, true).rotateZ(Math.PI / 2), carbon);
  put(new THREE.TorusGeometry(.285, .02, 8, 40).rotateY(Math.PI / 2), chrome).position.x = out * h;
  put(new THREE.CylinderGeometry(.24, .24, .04, 32).rotateZ(Math.PI / 2), disc);
  const spokes = [...Array(5)].map((_, k) => new THREE.BoxGeometry(.04, .56, .045).rotateX(k * Math.PI / 5).translate(out * h * .85, 0, 0));
  put(mergeGeometries(spokes), chrome);
  put(new THREE.CylinderGeometry(.07, .07, .08, 12).rotateZ(Math.PI / 2), paint).position.x = out * h * .9;
  wheels.push(spin); if (z > 0) fronts.push(hub);
}
scene.add(car);

/* ---------- particles ---------- */
const dot = tex(64, (g, s) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
const scale = { value: 500 };
function pool(max, blending, gravity, grow) {
  const g = new THREE.BufferGeometry(), items = Array.from({ length: max }, () => ({ life: 0, v: V(0, 0, 0) }));
  const attr = (name, n) => { const a = new THREE.BufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const pos = attr('position', 3), col = attr('tint', 3), size = attr('size', 1), alpha = attr('alpha', 1);
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { map: { value: dot }, scale }, transparent: true, depthWrite: false, blending,
    vertexShader: 'attribute vec3 tint;attribute float size;attribute float alpha;uniform float scale;varying vec3 c;varying float a;void main(){c=tint;a=alpha;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(size*scale/-m.z,220.);gl_Position=projectionMatrix*m;}',
    fragmentShader: 'uniform sampler2D map;varying vec3 c;varying float a;void main(){gl_FragColor=vec4(c,a*texture2D(map,gl_PointCoord).a);}'
  }));
  points.frustumCulled = false; scene.add(points);
  let next = 0; const c = new THREE.Color();
  return {
    spawn(p, v, color, s, life, a = 1) {
      const i = next++ % max, it = items[i];
      it.life = it.max = life; it.s = s; it.a = a; it.v.copy(v);
      pos.setXYZ(i, p.x, p.y, p.z); c.set(color); col.setXYZ(i, c.r, c.g, c.b); col.needsUpdate = true;
    },
    clear() { items.forEach(it => it.life = 0); alpha.array.fill(0); alpha.needsUpdate = true; },
    update(dt) {
      items.forEach((it, i) => {
        if (it.life <= 0) return alpha.setX(i, 0);
        it.life -= dt; it.v.y -= gravity * dt;
        const y = pos.getY(i) + it.v.y * dt;
        if (y < .03) it.v.y *= -.4;
        pos.setXYZ(i, pos.getX(i) + it.v.x * dt, Math.max(.03, y), pos.getZ(i) + it.v.z * dt);
        const t = Math.max(0, it.life / it.max);
        size.setX(i, it.s * (1 + grow * (1 - t))); alpha.setX(i, it.a * t);
      });
      pos.needsUpdate = size.needsUpdate = alpha.needsUpdate = true;
    }
  };
}
const smoke = pool(220, THREE.NormalBlending, -.8, 3), debris = pool(250, THREE.NormalBlending, 12, 0), sparks = pool(200, THREE.AdditiveBlending, 14, 0);
export const fx = {
  clear() { [smoke, debris, sparks].forEach(p => p.clear()); disc.emissiveIntensity = 0; },
  update(dt) {
    scale.value = renderer.domElement.height * camera.projectionMatrix.elements[5] / 2;
    [smoke, debris, sparks].forEach(p => p.update(dt));
  },
  impact(n, hard) {
    const p = car.position.clone().add(V(-n.x * 1.1, .5, -n.z * 1.1));
    for (let i = 0; i < 4 + hard * 30; i++) sparks.spawn(p, V(n.x * 4 + rnd(-5, 5), rnd(1, 6), n.z * 4 + rnd(-5, 5)), '#ffb347', .1, rnd(.2, .6));
  },
  emit(speed, { brake, steer, boost, off, launch }) {
    const f = V(Math.sin(car.rotation.y), 0, Math.cos(car.rotation.y)), r = V(f.z, 0, -f.x);
    const where = (x, y, z) => car.position.clone().addScaledVector(r, x).addScaledVector(f, z).setY(y);
    const vel = (back, up, spread) => f.clone().multiplyScalar(-back).add(V(rnd(-spread, spread), up, rnd(-spread, spread)));
    disc.emissiveIntensity = brake && speed > 20 ? 2.5 : 0;
    for (const x of [-1.05, 1.05]) {
      const p = where(x, .15, -1.6);
      if (off && speed > 4) for (let n = 0; n < 2; n++) debris.spawn(p, vel(rnd(1, speed * .2), rnd(1, 5), 3), n ? '#8a7450' : '#557032', rnd(.08, .2), rnd(.4, 1));
      if (off && speed > 4 && Math.random() < .4) smoke.spawn(p, vel(3, 1, 1), '#a8946c', .9, 1.2, .5);
      if (launch || (brake && speed > 30) || (steer && speed > 45)) smoke.spawn(p, vel(3, .4, 1), '#d5d5d8', .6, rnd(.5, 1), launch || brake ? .4 : .15);
      if (!off && speed > 25 && Math.random() < .25) debris.spawn(p, vel(speed * .15, rnd(.5, 2), 2), '#2a2a2c', .06, .5);
    }
    if (speed > 58 && Math.random() < (boost ? .6 : .12)) for (let n = 0; n < 6; n++) sparks.spawn(where(rnd(-.5, .5), .12, -2), vel(rnd(6, 16), rnd(.5, 3), 2), '#ffb347', .09, rnd(.2, .6));
    if (boost) sparks.spawn(where(0, .62, -2.3), vel(8, 0, .5), '#5aa8ff', .3, .09, .9);
  }
};
