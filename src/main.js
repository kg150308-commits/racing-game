import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createClient } from '@supabase/supabase-js';
import './style.css';

const $ = id => document.getElementById(id);
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env;
const db = url && key && !url.includes('YOUR_') ? createClient(url, key) : null;
const fmt = ms => `${String(ms / 60000 | 0).padStart(2, '0')}:${((ms % 60000) / 1000).toFixed(3).padStart(6, '0')}`;
const store = {
  get: () => { try { return JSON.parse(localStorage.apex || '[]'); } catch { return []; } },
  add: r => { try { localStorage.apex = JSON.stringify([...store.get(), r]); } catch {} }
};

/* ---------- renderer and world ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#4a2458');
scene.fog = new THREE.Fog('#4a2458', 150, 600);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
const sun = new THREE.DirectionalLight('#ffd2a1', 2.5);
sun.shadow.mapSize.set(2048, 2048);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 });
scene.add(sun, sun.target, new THREE.HemisphereLight('#bcd4ff', '#24402f', 0.8));

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
function mesh(geo, m, x = 0, y = 0, z = 0, parent = scene) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
const box = (w, h, d, m, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);

/* ---------- track: 12 corners ---------- */
const radii = [200,200,140,190,120,175,185,125,130,200,150,195,195,135,185,115,170,180];
const curve = new THREE.CatmullRomCurve3(radii.map((r, i) => {
  const a = i / radii.length * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
}), true, 'centripetal');
const N = 900, HALF = 8;
const pts = curve.getSpacedPoints(N).slice(0, N);
const tan = pts.map((_, i) => curve.getTangentAt(i / N));
const side = tan.map(t => new THREE.Vector3(-t.z, 0, t.x));
$('track-length').textContent = (curve.getLength() / 1000).toFixed(2) + ' KM';

function ribbon(from, to, y, colorAt) {
  const pos = [], col = [];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, c = new THREE.Color(colorAt(i));
    const p = (k, o) => pts[k].clone().addScaledVector(side[k], o);
    for (const v of [p(i, from), p(i, to), p(j, from), p(i, to), p(j, to), p(j, from)]) {
      pos.push(v.x, y, v.z); col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const o = mesh(g, mat('#fff', { vertexColors: true, side: THREE.DoubleSide }));
  o.castShadow = false;
}
mesh(new THREE.PlaneGeometry(1200, 1200), mat('#2f5d45'), 0, -0.05, 0).rotation.x = -Math.PI / 2;
ribbon(-HALF, HALF, 0, i => i < 4 ? '#eeeeee' : '#34363f');
for (const s of [-1, 1]) ribbon(s * HALF, s * (HALF + 1.4), 0.02, i => (i / 3 | 0) % 2 ? '#d8343a' : '#f2f2f2');

const trunk = new THREE.CylinderGeometry(0.3, 0.5, 6), crown = new THREE.ConeGeometry(2.6, 4, 7);
for (let i = 0; i < N; i += 12) for (const s of [-1, 1]) {
  const p = pts[i].clone().addScaledVector(side[i], s * (HALF + 9 + (i % 5)));
  mesh(trunk, mat('#6b4a32'), p.x, 3, p.z);
  mesh(crown, mat('#1f6b52'), p.x, 7, p.z);
}
const gantry = new THREE.Group();
for (const x of [-10, 10]) box(0.7, 8, 0.7, mat('#222'), x, 4, 0, gantry);
box(21, 1.6, 0.8, mat('#111', { emissive: '#28d7ff', emissiveIntensity: 0.6 }), 0, 8, 0, gantry);
gantry.position.copy(pts[0]);
gantry.rotation.y = Math.atan2(tan[0].x, tan[0].z);
scene.add(gantry);

/* ---------- night scenery ---------- */
const glow = c => new THREE.MeshBasicMaterial({ color: c });
const lamp = glow('#fff1c9'), neon = glow('#ff3d6e'), arrow = glow('#ffb020');
for (let i = 20; i < N; i += 45) {
  const p = pts[i].clone().addScaledVector(side[i], HALF + 4);
  box(.25, 11, .25, carbon_(), p.x, 5.5, p.z);
  box(1.6, .5, .5, lamp, p.x, 11, p.z);
  const q = pts[i].clone().addScaledVector(side[i], -(HALF + 3));
  box(1.6, .9, .2, arrow, q.x, 1, q.z).rotation.y = Math.atan2(side[i].x, side[i].z);
}
function carbon_() { return mat('#22232b'); }
const ferris = new THREE.Group();
ferris.add(new THREE.Mesh(new THREE.TorusGeometry(32, .7, 8, 64), neon));
for (let k = 0; k < 8; k++) box(64, .35, .35, neon, 0, 0, 0, ferris).rotation.z = k * Math.PI / 8;
ferris.position.set(70, 36, 80);
ferris.rotation.y = .7;
scene.add(ferris);

/* ---------- car (faces +z) ---------- */
const car = new THREE.Group(), wheels = [], fronts = [];
const paint = new THREE.MeshPhysicalMaterial({ color: '#c70f24', metalness: 0.6, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05 });
const carbon = mat('#111216', { metalness: 0.4, roughness: 0.45 });
const glass = mat('#0b1622', { metalness: 1, roughness: 0.05 });
const chrome = mat('#c8ccd4', { metalness: 1, roughness: 0.2 });
function profile(points, width, m, bevel) {
  const s = new THREE.Shape(points.map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4 });
  g.translate(0, 0, -width / 2).rotateY(-Math.PI / 2);
  return mesh(g, m, 0, 0, 0, car);
}
// side profiles as [length, height]
profile([[-1.9,.35],[1,.35],[2.7,.38],[2.7,.48],[1.1,.78],[.5,.85],[-1.9,.7]], .55, paint, .1); // nose and tub
profile([[-1.5,.3],[.45,.3],[.55,.7],[-.4,.75],[-1.5,.55]], 1.5, carbon, .12);                   // sidepods
profile([[-1.9,.7],[-.45,.8],[-.55,1.3],[-.85,1.3],[-1.9,.85]], .3, paint, .08);                 // engine cover
mesh(new THREE.SphereGeometry(.2, 24, 16), paint, 0, 1.02, -.05, car);                          // helmet
mesh(new THREE.TorusGeometry(.38, .045, 10, 32, Math.PI), carbon, 0, 1.12, .05, car).rotation.x = Math.PI / 2; // halo
box(.07, .4, .07, carbon, 0, .95, .43, car);
for (const [y, z] of [[.25, 2.65], [.36, 2.45]]) box(2.3, .05, .3, carbon, 0, y, z, car);       // front wing
for (const [y, z] of [[1.15, -2.1], [1.35, -2.25]]) box(1.6, .07, .35, carbon, 0, y, z, car);   // rear wing
for (const x of [-1, 1]) {
  box(.05, .3, .65, paint, x * 1.17, .38, 2.55, car);
  box(.06, .8, .65, paint, x * .83, 1.05, -2.18, car);
  box(.2, .1, .12, paint, x * .5, .95, .55, car);   // mirrors
  box(.04, .04, 2, paint, x * .78, .72, -.5, car);  // side stripes
}
box(.12, .7, .2, carbon, 0, .8, -2.1, car);
const tail = mat('#500', { emissive: '#ff1630', emissiveIntensity: 1 });
box(.3, .15, .08, tail, 0, .5, -2.25, car);
for (const z of [1.65, -1.45]) for (const x of [-1.05, 1.05]) {
  const hub = new THREE.Group(), spin = new THREE.Group(), wide = z > 0 ? 1 : 1.35;
  hub.position.set(x, .46, z); hub.add(spin); car.add(hub);
  const tyre = mesh(new THREE.CylinderGeometry(.46, .46, .38 * wide, 32), mat('#0c0c0e'), 0, 0, 0, spin);
  tyre.rotation.z = Math.PI / 2;
  const face = Math.sign(x) * (.2 * wide);
  mesh(new THREE.TorusGeometry(.33, .025, 8, 32), paint, face, 0, 0, spin).rotation.y = Math.PI / 2;
  for (let k = 0; k < 5; k++) box(.03, .5, .05, chrome, face, 0, 0, spin).rotation.x = k * Math.PI / 5;
  box(Math.abs(x) - .2, .05, .1, carbon, x / 2, .5, z, car); // suspension arm
  wheels.push(spin); if (z > 0) fronts.push(hub);
}
scene.add(car);

/* ---------- race ---------- */
const keys = {};
let mode = 'menu', player = 'Guest', user = null, s;
function reset() {
  s = { speed: 0, heading: Math.atan2(tan[0].x, tan[0].z), idx: 0, progress: 0, lap: 1, time: 0, lapStart: 0, laps: [], count: 3 };
  car.position.copy(pts[0]);
  car.rotation.y = s.heading;
  camera.position.copy(pts[0]).addScaledVector(tan[0], -10).setY(4);
  $('lap-number').textContent = 1;
}
function show(name) {
  for (const n of ['auth', 'home', 'race']) $(n + '-screen').classList.toggle('hidden', n !== name);
  $('pause-overlay').classList.add('hidden');
  $('result-overlay').classList.add('hidden');
  const host = $(name === 'race' ? 'game-canvas' : 'showroom');
  host.prepend(renderer.domElement);
  if (name !== 'race') { mode = 'menu'; car.position.copy(pts[0]); car.rotation.y = 0; }
  if (name === 'home') board();
}
let audio, osc, vol, muted = false;
function engine() {
  if (audio) return audio.resume();
  audio = new AudioContext();
  osc = audio.createOscillator(); vol = audio.createGain();
  const filter = audio.createBiquadFilter();
  osc.type = 'sawtooth'; filter.frequency.value = 700; vol.gain.value = 0;
  osc.connect(filter).connect(vol).connect(audio.destination);
  osc.start();
}
function start() { engine(); show('race'); reset(); mode = 'race'; }
function pause(on) {
  if (mode !== (on ? 'race' : 'paused')) return;
  mode = on ? 'paused' : 'race';
  $('pause-overlay').classList.toggle('hidden', !on);
}
function drive(dt) {
  const msg = $('race-message');
  msg.classList.toggle('hidden', s.count <= -0.8);
  msg.textContent = s.count > 0 ? Math.ceil(s.count) : 'GO';
  s.count -= dt;
  if (s.count > 0) return;
  s.time += dt * 1000;
  const gas = keys.KeyW || keys.ArrowUp, brake = keys.KeyS || keys.ArrowDown;
  const steer = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  const boost = gas && (keys.ShiftLeft || keys.ShiftRight);
  const off = car.position.distanceTo(pts[s.idx]) > HALF + 1.5;
  const max = off ? 25 : boost ? 92 : 76;
  s.speed += ((gas ? (boost ? 34 : 24) : 0) - (brake ? 45 : 0) - 3 - s.speed * s.speed * 0.0018) * dt;
  if (s.speed > max) s.speed = Math.max(max, s.speed - 40 * dt);
  s.speed = Math.max(0, s.speed);
  s.heading += steer * 2.3 * Math.min(1, s.speed / 14) / (1 + s.speed / 90) * dt;
  car.position.x += Math.sin(s.heading) * s.speed * dt;
  car.position.z += Math.cos(s.heading) * s.speed * dt;
  car.rotation.y = s.heading;
  wheels.forEach(w => w.rotation.x += s.speed * dt / .46);
  fronts.forEach(w => w.rotation.y = steer * .35);
  tail.emissiveIntensity = brake ? 4 : 1;

  // nearest point, searched only near the last one so shortcuts don't count
  let best = s.idx, dist = Infinity;
  for (let k = -30; k <= 30; k++) {
    const i = (s.idx + k + N) % N, d = car.position.distanceToSquared(pts[i]);
    if (d < dist) { dist = d; best = i; }
  }
  s.progress += ((best - s.idx + N * 1.5) % N) - N / 2;
  s.idx = best;
  if (s.progress >= s.lap * N) {
    s.laps.push(s.time - s.lapStart); s.lapStart = s.time;
    if (s.laps.length === 3) return finish();
    $('lap-number').textContent = ++s.lap;
  }
  const gear = Math.min(6, 1 + s.speed / 15 | 0);
  $('speed-value').textContent = String(Math.round(s.speed * 3.6)).padStart(3, '0');
  $('gear-value').textContent = gear;
  $('rpm-fill').style.width = Math.min(100, 20 + (s.speed % 15) / 15 * 80) + '%';
  $('session-time').textContent = fmt(s.time);
  $('lap-time').textContent = 'LAP ' + fmt(s.time - s.lapStart);
}
async function finish() {
  mode = 'done';
  const row = { username: player, total_ms: Math.round(s.time), best_lap_ms: Math.round(Math.min(...s.laps)) };
  $('result-total').textContent = fmt(row.total_ms);
  $('result-best').textContent = fmt(row.best_lap_ms);
  $('result-overlay').classList.remove('hidden');
  $('result-status').textContent = 'Saving…';
  if (db && user) {
    const { error } = await db.from('lap_times').insert({ ...row, user_id: user.id });
    $('result-status').textContent = error ? 'Could not save: ' + error.message : 'Time saved to the leaderboard.';
  } else { store.add({ ...row, user_id: user?.id }); $('result-status').textContent = 'Saved on this device.'; }
}
async function board() {
  let rows = store.get().sort((a, b) => a.total_ms - b.total_ms);
  if (db && user) {
    const { data, error } = await db.from('lap_times').select('username,total_ms,user_id').order('total_ms').limit(100);
    if (error) { $('leaderboard-list').textContent = 'Could not load times: ' + error.message; return; }
    rows = data;
  }
  const mine = rows.find(r => r.user_id === user?.id);
  $('home-best').textContent = mine ? fmt(mine.total_ms) : '--:--.---';
  if (!rows.length) return;
  $('leaderboard-list').replaceChildren(...rows.slice(0, 8).map((r, i) => {
    const p = document.createElement('p');
    p.textContent = `${i + 1}. ${r.username}`;
    p.append(Object.assign(document.createElement('b'), { textContent: fmt(r.total_ms) }));
    return p;
  }));
}

/* ---------- login ---------- */
let signup = true;
const note = t => $('auth-message').textContent = t;
function tab(v) {
  signup = v;
  $('signup-tab').classList.toggle('active', v);
  $('login-tab').classList.toggle('active', !v);
  $('username-wrap').classList.toggle('hidden', !v);
  $('username').required = v;
  $('password').autocomplete = v ? 'new-password' : 'current-password';
  $('auth-submit').textContent = v ? 'Create account' : 'Log in';
  note('');
}
function enter(u, name) {
  user = u; player = name;
  $('player-name').textContent = $('race-player').textContent = name;
  $('leaderboard-list').textContent = 'No times yet. Set the first one.';
  show('home');
}
const nameOf = u => u.user_metadata?.username || u.email.split('@')[0];
const hash = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
  .map(b => b.toString(16).padStart(2, '0')).join('');
// accounts saved on this device, used when Supabase is not connected
async function localAuth(email, password, name) {
  const users = JSON.parse(localStorage.apexUsers || '{}');
  const code = await hash(email + password);
  if (signup) {
    if (users[email]) return note('That email already has an account. Log in instead.');
    users[email] = { name, code };
    localStorage.apexUsers = JSON.stringify(users);
  } else if (users[email]?.code !== code) return note('Wrong email or password.');
  enter({ id: email }, users[email].name);
}
$('login-tab').onclick = () => tab(false);
$('signup-tab').onclick = () => tab(true);
$('show-pass').onclick = e => {
  const hide = $('password').type === 'text';
  $('password').type = hide ? 'password' : 'text';
  e.target.textContent = hide ? 'Show password' : 'Hide password';
};
$('auth-form').onsubmit = async e => {
  e.preventDefault();
  const email = $('email').value.trim().toLowerCase();
  const password = $('password').value, name = $('username').value.trim();
  if (signup && !name) return note('Enter a display name.');
  $('auth-submit').disabled = true; note('Connecting…');
  try {
    if (!db) await localAuth(email, password, name);
    else {
      const { data, error } = signup
        ? await db.auth.signUp({ email, password, options: { data: { username: name } } })
        : await db.auth.signInWithPassword({ email, password });
      if (error) note(error.message);
      else if (!data.session) note('Turn off "Confirm email" in Supabase, or confirm from your inbox.');
      else enter(data.user, nameOf(data.user));
    }
  } catch (err) { note('Could not sign in: ' + err.message); }
  finally { $('auth-submit').disabled = false; }
};
$('guest-button').onclick = () => enter(null, 'Guest');
$('logout-button').onclick = async () => { if (db) await db.auth.signOut(); user = null; show('auth'); };
$('map')?.setAttribute('points', pts.filter((_, i) => i % 10 === 0).map(p => `${p.x},${p.z}`).join(' '));
$('start-button').onclick = start;
$('pause-button').onclick = () => pause(true);
$('resume-button').onclick = () => pause(false);
$('quit-button').onclick = $('result-home').onclick = () => show('home');
addEventListener('keydown', e => {
  if (mode !== 'race' && mode !== 'paused') return;
  keys[e.code] = true;
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'Escape') pause(mode === 'race');
  if (e.code === 'KeyR' && mode === 'race') {
    car.position.copy(pts[s.idx]); s.speed = 0;
    s.heading = Math.atan2(tan[s.idx].x, tan[s.idx].z); car.rotation.y = s.heading;
  }
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; pause(true); });

const clock = new THREE.Clock(), look = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), el = renderer.domElement.parentElement;
  if (!el || !el.clientWidth) return;
  const w = el.clientWidth, h = el.clientHeight;
  if (renderer.domElement.clientWidth !== w || renderer.domElement.clientHeight !== h) renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (mode === 'menu') {
    camera.position.set(4.8, 1.8, 6.5).add(car.position);
    const shift = w > 800 ? 1 : 0;
    camera.lookAt(car.position.x - 1.6 * shift, .8, car.position.z + 1.2 * shift);
  } else {
    if (mode === 'race') drive(dt);
    const f = new THREE.Vector3(Math.sin(s.heading), 0, Math.cos(s.heading));
    camera.position.lerp(car.position.clone().addScaledVector(f, -9).setY(3.8), 1 - Math.exp(-8 * dt));
    camera.lookAt(look.copy(car.position).addScaledVector(f, 6).setY(1));
  }
  sun.position.copy(car.position).add({ x: -30, y: 40, z: 20 });
  sun.target.position.copy(car.position);
  if (audio) {
    const v = s?.speed || 0;
    osc.frequency.value = 55 + (v % 15) * 9 + v;
    vol.gain.value = mode === 'race' && !muted ? .05 : 0;
  }
  renderer.render(scene, camera);
});

tab(true); show('auth');
db?.auth.getSession().then(({ data }) => data.session && enter(data.session.user, nameOf(data.session.user)));