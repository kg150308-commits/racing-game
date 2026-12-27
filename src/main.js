import * as THREE from 'three';
import { renderer, adapt, scene, camera, sun, curve, N, HALF, pts, tan, side, car, wheels, fronts, tail, disc, fx, collide } from './realism.js';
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

$('track-length').textContent = (curve.getLength() / 1000).toFixed(2) + ' KM';

/* ---------- race ---------- */
const keys = {};
let mode = 'menu', player = 'Guest', user = null, s;
function reset() {
  s = { speed: 0, heading: Math.atan2(tan[0].x, tan[0].z), idx: 0, progress: 0, lap: 1, time: 0, lapStart: 0, laps: [], clock: 0, lightsOut: 3.5 + .3 + Math.random() * 1.2,
    sector: 0, sectorStart: 0, sessionSectors: [], trace: [], bestTrace: null, bestLap: Infinity, off: false, flashUntil: 0 };
  car.position.copy(pts[0]);
  car.rotation.y = s.heading;
  camera.position.copy(pts[0]).addScaledVector(tan[0], -10).setY(4);
  $('lap-number').textContent = 1;
  $('lap-time').textContent = $('session-time').textContent = fmt(0);
  $('speed-value').textContent = '000';
  $('gear-value').textContent = 'N';
  showDelta(null);
  clearSectors();
  lightLeds(0);
  $('throttle-fill').style.height = $('brake-fill').style.height = 0;
  fx.clear();
  $('race-message').classList.add('hidden');
  moveDot();
  tower();
}

/* ---------- F1 style HUD ---------- */
const leds = Array.from({ length: 15 }, () => $('leds').appendChild(document.createElement('i')));
const lightLeds = n => leds.forEach((l, i) => l.classList.toggle('on', i < n));
const moveDot = () => $('map-dot').setAttribute('transform', `translate(${THREE.MathUtils.clamp(car.position.x, -210, 210)} ${THREE.MathUtils.clamp(car.position.z, -210, 210)})`);
let rivals = [];
const code = n => n.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3).toUpperCase() || '???';

// fastest lap per driver, with you slotted in
function tower() {
  const best = new Map();
  for (const r of rivals) {
    if (r.username !== player && r.best_lap_ms && !(best.get(r.username) <= r.best_lap_ms)) best.set(r.username, r.best_lap_ms);
  }
  const mine = Math.min(s?.bestLap ?? Infinity, ...rivals.filter(r => r.username === player).map(r => r.best_lap_ms || Infinity));
  const all = [...best].map(([name, ms]) => ({ name, ms })).concat({ name: player, ms: mine, you: true })
    .sort((a, b) => a.ms - b.ms);
  const you = all.findIndex(r => r.you);
  const shown = all.map((r, i) => ({ ...r, pos: i + 1 })).filter((r, i) => you < 6 ? i < 6 : i < 5 || r.you);
  $('tower-list').replaceChildren(...shown.map(r => {
    const li = document.createElement('li');
    if (r.you) li.className = 'you';
    for (const [tag, text] of [['i', r.pos], ['b', code(r.name)], ['span', Number.isFinite(r.ms) ? fmt(r.ms) : 'NO TIME']]) {
      li.append(Object.assign(document.createElement(tag), { textContent: text }));
    }
    return li;
  }));
}

function flash(text, tone = '', seconds = 1.6) {
  const el = $('race-message');
  el.textContent = text;
  el.className = 'race-message ' + tone;
  s.flashUntil = s.clock + seconds;
}
function showDelta(ms) {
  const el = $('delta');
  el.textContent = ms === null ? 'NO REF' : (ms < 0 ? '-' : '+') + Math.abs(ms / 1000).toFixed(3);
  el.className = 'delta' + (ms === null ? '' : ms < 0 ? ' faster' : ' slower');
}
function clearSectors() {
  for (let i = 0; i < 3; i++) {
    $('s' + i).className = '';
    $('s' + i).querySelector('b').textContent = '--.---';
  }
}
// purple = best ever on this device, green = best this session, yellow = slower
function closeSector(i) {
  const ms = s.time - s.sectorStart;
  let record = [];
  try { record = JSON.parse(localStorage.apexSectors2 || '[]'); } catch {}
  let tone = 'yellow';
  if (!(record[i] <= ms)) {
    tone = 'purple';
    record[i] = ms;
    try { localStorage.apexSectors2 = JSON.stringify(record); } catch {}
  } else if (!(s.sessionSectors[i] <= ms)) tone = 'green';
  s.sessionSectors[i] = Math.min(ms, s.sessionSectors[i] ?? Infinity);
  $('s' + i).className = tone;
  $('s' + i).querySelector('b').textContent = (ms / 1000).toFixed(3);
  s.sectorStart = s.time;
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
  s.clock += dt;
  const waiting = s.clock < s.lightsOut;
  $('lights').classList.toggle('hidden', s.clock > s.lightsOut + .6);
  [...$('lights').children].forEach((l, i) => l.classList.toggle('on', waiting && s.clock > i * .7));
  if (waiting) return;
  if (s.time === 0) flash('LIGHTS OUT!', '', 1.2);
  if (s.clock > s.flashUntil) $('race-message').classList.add('hidden');
  s.time += dt * 1000;
  const gas = keys.KeyW || keys.ArrowUp, brake = keys.KeyS || keys.ArrowDown;
  const steer = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  const boost = gas && (keys.ShiftLeft || keys.ShiftRight);
  const off = Math.abs(car.position.clone().sub(pts[s.idx]).dot(side[s.idx])) > HALF + 1.25;
  const max = off ? 18 : boost ? 92 : 76;
  s.speed += ((gas ? (boost ? 34 : 24) : 0) - (brake ? 45 : 0) - 3 - s.speed * s.speed * 0.0018) * dt;
  if (s.speed > max) s.speed = Math.max(max, s.speed - (off ? 110 : 40) * dt);
  s.speed = Math.max(0, s.speed);
  s.heading += steer * 2.3 * Math.min(1, s.speed / 14) / (1 + s.speed / 90) * dt;
  // move in short steps so a fast car can't pass through a barrier
  const steps = Math.max(1, Math.ceil(s.speed * dt / .6));
  for (let k = 0; k < steps; k++) {
    car.position.x += Math.sin(s.heading) * s.speed * dt / steps;
    car.position.z += Math.cos(s.heading) * s.speed * dt / steps;
    const n = collide(car.position, s.heading);
    if (!n) continue;
    car.position.x += n.x * n.depth;
    car.position.z += n.z * n.depth;
    const fx0 = Math.sin(s.heading), fz0 = Math.cos(s.heading);
    const hard = -(fx0 * n.x + fz0 * n.z);
    if (hard <= 0) continue;
    // turn to run along the barrier, and lose more speed the squarer the hit
    let way = -fx0 * n.z + fz0 * n.x;
    if (Math.abs(way) < .1) way = -tan[s.idx].x * n.z + tan[s.idx].z * n.x;
    const sign = way < 0 ? -1 : 1;
    s.heading = Math.atan2(-n.z * sign + n.x * .08, n.x * sign + n.z * .08);
    if (s.speed > 8) fx.impact(n, hard);
    s.speed *= Math.max(.25, 1 - hard * .75);
    break;
  }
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
  const inLap = s.progress - (s.lap - 1) * N;
  const bucket = Math.max(0, inLap / 10 | 0);
  while (s.trace.length <= bucket) s.trace.push(s.time - s.lapStart);
  if (s.bestTrace?.[bucket] !== undefined) showDelta(s.time - s.lapStart - s.bestTrace[bucket]);

  if (s.sector < 2 && inLap >= (s.sector + 1) * N / 3) closeSector(s.sector++);
  if (s.progress >= s.lap * N) {
    closeSector(2);
    const lapMs = s.time - s.lapStart;
    s.laps.push(lapMs); s.lapStart = s.time;
    const fastest = lapMs < s.bestLap;
    if (fastest) { s.bestLap = lapMs; s.bestTrace = s.trace; }
    s.trace = []; s.sector = 0;
    tower();
    if (s.laps.length === 3) return finish();
    $('lap-number').textContent = ++s.lap;
    flash(s.lap === 3 ? 'FINAL LAP' : (fastest ? 'BEST LAP ' : 'LAP ') + fmt(lapMs), fastest ? 'purple' : '', 2);
  }
  // keep the last lap's sector colours on screen for a moment
  if (s.lap > 1 && s.sector === 0 && s.time - s.lapStart > 3000 && $('s2').className) clearSectors();
  if (off && !s.off) flash('TRACK LIMITS', 'yellow');
  s.off = off;

  fx.emit(s.speed, { brake: !!brake && s.speed > 0, steer: !!steer, boost: !!boost, off, launch: !!gas && s.speed < 16 && s.time < 2500 });
  const kmh = s.speed * 3.6;
  const gear = kmh < 1 ? 'N' : Math.min(8, 1 + s.speed / 11.5 | 0);
  $('speed-value').textContent = String(Math.round(kmh)).padStart(3, '0');
  $('gear-value').textContent = gear;
  lightLeds(gear === 'N' ? 0 : Math.round(gear === 8 ? Math.min(15, 6 + (s.speed - 80.5)) : 4 + (s.speed % 11.5) / 11.5 * 11));
  $('throttle-fill').style.height = gas ? '100%' : '0';
  $('brake-fill').style.height = brake ? '100%' : '0';
  $('ers').classList.toggle('on', !!boost);
  $('session-time').textContent = fmt(s.time);
  $('lap-time').textContent = fmt(s.time - s.lapStart);
  moveDot();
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
    const { data, error } = await db.from('lap_times').select('username,total_ms,best_lap_ms,user_id').order('total_ms').limit(100);
    if (error) { $('leaderboard-list').textContent = 'Could not load times: ' + error.message; return; }
    rows = data;
  }
  rivals = rows;
  if (mode !== 'menu') tower();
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
  user = u; player = name; rivals = [];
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
  if (mode !== 'menu' && camera.view?.enabled) camera.clearViewOffset();
  if (mode === 'menu') {
    // slow cinematic sweep, with the car framed clear of the text
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const angle = .75 + (still ? 0 : Math.sin(performance.now() / 7000) * .45);
    camera.position.set(Math.sin(angle) * 9, 1.7, Math.cos(angle) * 9).add(car.position);
    camera.lookAt(car.position.x, .65, car.position.z);
    camera.setViewOffset(w, h, w > 800 ? -w * .2 : 0, w > 800 ? 0 : h * .16, w, h);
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
  adapt(dt);
  if (mode !== 'paused') fx.update(dt);
  const fov = mode === 'menu' ? (w > 800 ? 36 : 58) : 62 + (s?.speed || 0) * .12;
  if (Math.abs(camera.fov - fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  renderer.render(scene, camera);
});

tab(true); show('auth');
db?.auth.getSession().then(({ data }) => data.session && enter(data.session.user, nameOf(data.session.user)));