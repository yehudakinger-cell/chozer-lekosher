'use strict';
// GPS run tracking with Strava-style metrics.
// On the phone a native foreground service records (works with the screen off).
// In a browser, a JS engine with the same logic runs on real GPS, or on a simulator (?sim=20).
// Point format everywhere: [t (active ms), lat, lon, alt|null, acc, cumDist m, cumMoving ms, steps].

const TRACK_KEY = 'chozer_tracks';
const BEST_DISTS = [[400, '400 מ׳'], [805, '½ מייל'], [1000, '1 ק״מ'], [1609, 'מייל'], [2000, '2 ק״מ'], [3000, '3 ק״מ'], [3219, '2 מייל'], [5000, '5 ק״מ'], [10000, '10 ק״מ'], [21097, 'חצי מרתון']];
const ZONES = [['Z1', 'התאוששות', '#5b6b7f'], ['Z2', 'סיבולת', '#49b6ff'], ['Z3', 'טמפו', '#b6f23c'], ['Z4', 'סף', '#ffd23c'], ['Z5', 'VO₂max', '#ff9a3c'], ['Z6', 'אנאירובי', '#ff5a5a']];
const ZONE_EDGES = [0.78, 0.88, 0.94, 1.01, 1.06]; // fraction of threshold speed

// ---------- formatting ----------
function fmtPace(secPerKm) { if (!isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '--:--'; const s = Math.round(secPerKm); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function fmtDur(sec) { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; }
function fmtKm(m) { return (m / 1000).toFixed(2); }
function hav(a, b, c, d) { const R = 6371000, r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 2 * R * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); }

// ---------- JS engine (browser / simulator); mirrors RunService.java ----------
class RunEngine {
  constructor(cfg, clock) {
    this.clock = clock || (() => Date.now());
    this.phases = cfg.phases || []; this.target = cfg.target || 0; this.voice = cfg.voice !== false; this.cues = cfg.cues !== false;
    this.pts = []; this.laps = []; this.marks = [[0, 0, 0]];
    this.dist = 0; this.mv = 0; this.gain = 0; this.loss = 0; this.steps = 0;
    this.paused = false; this.pausedTotal = 0; this.pauseStart = 0; this.t0 = this.clock(); this.start = Date.now();
    this.anchor = null; this.altS = NaN; this.altRef = NaN;
    this.phase = 0; this.phaseStartT = 0; this.phaseStartDist = 0; this.nextKm = 1; this.kmMov = 0;
    this.tDone = false; this.tTime = 0; this.cue = ''; this.acc = -1; this.lastFix = 0; this.cad = [];
    if (this.phases.length) setTimeout(() => this.announce(''), 800);
  }
  active() { const n = this.clock(); return n - this.t0 - this.pausedTotal - (this.paused ? n - this.pauseStart : 0); }
  // Same rules as the native recorder (RunService), which copies Strava's Android recorder.
  fix(lat, lon, alt, acc, spd) {
    this.acc = acc; this.lastFix = this.clock();
    if (spd != null && spd >= 0) { this.spd = spd; this.spdAt = this.clock(); }
    if (this.paused || this.tDone) { this.anchor = { lat, lon, t: this.active() }; this.segSpd = 0; return; }
    if (acc > 30) return;
    const t = this.active();
    if (alt != null) { this.elevGps(alt); this.altS = isNaN(this.altS) ? alt : this.altS * 0.8 + alt * 0.2; }
    const a = isNaN(this.altS) ? null : this.altS;
    if (!this.anchor) { this.anchor = { lat, lon, t }; this.pts.push([t, lat, lon, a, acc, this.dist, this.mv, this.steps]); return; }
    const d = hav(this.anchor.lat, this.anchor.lon, lat, lon), dt = t - this.anchor.t;
    if (d < 3) return; // closer than 3 m to the last accepted point
    if (dt > 0 && d / (dt / 1000) > 10) { if (dt > 30000) { this.anchor = { lat, lon, t }; this.segSpd = 0; } return; }
    const v = dt > 0 ? d / (dt / 1000) : 0;
    if (dt > 0 && (v - (this.segSpd || 0)) / (dt / 1000) >= 11) return; // acceleration spike
    this.segSpd = v;
    const pd = this.dist, pm = this.mv;
    this.dist += d; this.mv += dt <= 8000 ? dt : Math.min(dt, d * 1000);
    this.anchor = { lat, lon, t };
    this.pts.push([t, lat, lon, a, acc, this.dist, this.mv, this.steps]);
    if (this.target > 0 && !this.tDone && this.dist >= this.target) {
      const k = (this.target - pd) / (this.dist - pd); this.tTime = t - dt + k * dt; this.tDone = true;
      this.say(`סיימת ${this.target} מטר. זמן ${fmtDur(this.tTime / 1000)}`, [300, 120, 300]);
    }
    if (this.dist >= this.nextKm * 1000) {
      const k = (this.nextKm * 1000 - pd) / (this.dist - pd), at = pm + k * (this.mv - pm);
      this.say(`קילומטר ${this.nextKm}. קצב ${fmtPace((at - this.kmMov) / 1000)}`, [120, 100, 120]);
      this.kmMov = at; this.nextKm++;
    }
    const p = this.phases[this.phase];
    if (p && p.m && this.dist - this.phaseStartDist >= p.m) this.nextPhase();
  }
  // Strava's GPS climb counter: 8 m threshold, a jump over 10 m between fixes resets (see RunService.elevGps)
  elevGps(x) {
    const e = this.el || (this.el = {});
    if (e.last == null || Math.abs(x - e.last) > 10) { e.cl = e.ch = e.dh = e.dl = e.last = x; return; }
    if (x > e.ch) { if (x - e.cl >= 8) this.gain += e.ch - e.cl < 8 ? x - e.cl : x - e.ch; e.ch = x; }
    else if (e.ch - x >= 8 || x < e.cl) e.cl = e.ch = x;
    if (x < e.dl) { if (e.dh - x >= 8) this.loss += e.dh - e.dl < 8 ? e.dh - x : e.dl - x; e.dl = x; }
    else if (x - e.dl >= 8 || x > e.dh) e.dh = e.dl = x;
    e.last = x;
  }
  tick() {
    if (this.paused) return;
    const p = this.phases[this.phase];
    if (p && p.s) {
      const left = p.s - (this.active() - this.phaseStartT) / 1000, s = Math.ceil(left);
      if (s <= 3 && s >= 1 && s !== this.lastBeep) { this.lastBeep = s; if (typeof beep === 'function') beep(660, 90); }
      if (left <= 0) { const end = this.phaseStartT + p.s * 1000; this.nextPhase(); this.phaseStartT = end; }
    }
    this.cad.push([this.clock(), this.steps]); if (this.cad.length > 31) this.cad.shift();
  }
  nextPhase() {
    const prev = this.phases[this.phase];
    const pre = prev && prev.tt ? `זמן: ${fmtDur((this.active() - this.phaseStartT) / 1000)}. ` : '';
    this.phase++; this.phaseStartT = this.active(); this.phaseStartDist = this.dist; this.lastBeep = null;
    this.marks.push([this.phase, this.phaseStartT, this.dist]);
    if (this.phase >= this.phases.length) { this.say(pre + 'סיימת את האימון. כל הכבוד.', [600]); return; }
    this.announce(pre);
  }
  announce(pre) {
    const p = this.phases[this.phase]; if (!p) return;
    const run = p.k === 'run' || p.k === 'fast';
    this.say(pre + (p.say || (run ? 'רוץ' : 'הליכה')) + '. ' + (p.m ? p.m + ' מטר' : fmtDur(p.s)), run ? [500] : [200, 150, 200]);
  }
  say(text, pattern) {
    this.cue = text;
    if (!this.cues) return;
    if (typeof vib === 'function') vib(pattern[0]);
    if (typeof beep === 'function') beep(pattern.length > 1 ? 880 : 1100, 300);
    try { if (this.voice && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(text); u.lang = 'he-IL'; speechSynthesis.cancel(); speechSynthesis.speak(u); } } catch (e) { }
  }
  state() {
    const p = this.phases[this.phase], c = this.cad;
    let cad = 0;
    if (c.length >= 10) { const a = c[0], b = c[c.length - 1], min = (b[0] - a[0]) / 60000; cad = min > 0 ? Math.round((b[1] - a[1]) / min) : 0; }
    return {
      active: true, t: this.active(), dist: this.dist, mv: this.mv, gain: this.gain, acc: this.clock() - this.lastFix < 5000 ? this.acc : -1,
      n: this.pts.length, paused: this.paused, ap: false, apOn: false, apMs: 0, spd: this.clock() - (this.spdAt || 0) < 3000 ? this.spd : -1, cad, steps: this.steps, phase: this.phase,
      left: p && p.s ? p.s - (this.active() - this.phaseStartT) / 1000 : undefined,
      leftM: p && p.m ? p.m - (this.dist - this.phaseStartDist) : undefined,
      laps: this.laps.length, tDone: this.tDone, tTime: this.tTime, cue: this.cue, start: this.start, voice: false
    };
  }
  full() { return Object.assign(this.state(), { pts: this.pts.slice(), lapList: this.laps.slice(), marks: this.marks.slice(), loss: this.loss }); }
  pause() { if (!this.paused) { this.paused = true; this.pauseStart = this.clock(); } }
  resume() { if (this.paused) { this.pausedTotal += this.clock() - this.pauseStart; this.paused = false; this.anchor = null; } }
  lap() { this.laps.push([this.active(), this.dist]); this.say('הקפה ' + this.laps.length, [150]); }
}

// Simulated runner around a loop with two small hills; follows the program's run/walk phases.
class SimRunner {
  constructor(eng, speedup) {
    this.e = eng; this.k = speedup; this.th = 0; this.cx = 32.1001; this.cy = 34.8102;
    this.int = setInterval(() => this.step(), 1000 / speedup);
    this.tk = setInterval(() => eng.tick(), 1000 / speedup);
  }
  step() {
    const e = this.e; if (e.paused) return;
    const p = e.phases[e.phase];
    const v = p ? (p.k === 'fast' ? 3.9 : p.k === 'run' ? 2.75 : 1.45) : 2.8 + Math.sin(this.th * 3) * 0.35;
    this.th += v / 620; // loop radius about 620 m / 2π ... a 3.9 km loop
    let lat = this.cx + 0.0045 * Math.sin(this.th) + (Math.random() - 0.5) * 0.00002;
    let lon = this.cy + 0.0060 * Math.cos(this.th) + (Math.random() - 0.5) * 0.00002;
    const rt = window._simRoute;
    if (rt && rt.length > 1) { // walk the planned route instead of the test circle
      this.rd = (this.rd || 0) + v; let d = this.rd % lineLen(rt), i = 1;
      for (; i < rt.length; i++) { const s = hav(rt[i - 1][0], rt[i - 1][1], rt[i][0], rt[i][1]); if (d <= s) { const f = s ? d / s : 0; lat = rt[i - 1][0] + (rt[i][0] - rt[i - 1][0]) * f; lon = rt[i - 1][1] + (rt[i][1] - rt[i - 1][1]) * f; break; } d -= s; }
    }
    e.steps += (p && p.k === 'walk' ? 110 : 168) / 60;
    e.fix(lat, lon, 32 + 9 * Math.sin(this.th * 2) + Math.random(), 4 + Math.random() * 4);
  }
  stop() { clearInterval(this.int); clearInterval(this.tk); }
}

// ---------- tracker facade ----------
const Trk = {
  eng: null, sim: null, watch: null, tickI: null,
  native() { return !!(window.Android && Android.runStart); },
  simSpeed() { const m = /[?&]sim=(\d+)/.exec(location.search); return m ? +m[1] : 0; },
  available() { return this.native() || this.simSpeed() > 0 || !!navigator.geolocation; },
  start(cfg) {
    if (this.native()) { const r = Android.runStart(JSON.stringify(cfg)); return r == null || r === 'ok' ? 'ok' : String(r); }
    const sp = this.simSpeed();
    if (sp) { const t0 = Date.now(); const clock = () => t0 + (Date.now() - t0) * sp; this.eng = new RunEngine(cfg, clock); this.sim = new SimRunner(this.eng, sp); return 'ok'; }
    this.eng = new RunEngine(cfg);
    this.watch = navigator.geolocation.watchPosition(p => this.eng && this.eng.fix(p.coords.latitude, p.coords.longitude, p.coords.altitude, p.coords.accuracy, p.coords.speed), () => { }, { enableHighAccuracy: true, maximumAge: 0 });
    this.tickI = setInterval(() => this.eng && this.eng.tick(), 1000);
    return 'ok';
  },
  isActive() { return this.native() ? !!Android.runActive() : !!this.eng; },
  state() { if (this.native()) { try { return JSON.parse(Android.runState()); } catch (e) { return { active: false }; } } return this.eng ? this.eng.state() : { active: false }; },
  points(from) { if (this.native()) { try { return JSON.parse(Android.runPoints(from)); } catch (e) { return []; } } return this.eng ? this.eng.pts.slice(from) : []; },
  pause() { this.native() ? Android.runPause() : this.eng && this.eng.pause(); },
  resume() { this.native() ? Android.runResume() : this.eng && this.eng.resume(); },
  lap() { this.native() ? Android.runLap() : this.eng && this.eng.lap(); },
  skip() { if (this.native()) Android.runSkipPhase(); else if (this.eng && this.eng.phases[this.eng.phase]) this.eng.nextPhase(); },
  stop() {
    if (this.native()) { try { return JSON.parse(Android.runStop()); } catch (e) { return null; } }
    const f = this.eng ? this.eng.full() : null;
    if (this.sim) this.sim.stop(); if (this.watch != null) navigator.geolocation.clearWatch(this.watch); if (this.tickI) clearInterval(this.tickI);
    this.eng = this.sim = this.watch = this.tickI = null;
    return f;
  }
};

// ---------- metrics ----------
function minetti(g) { g = Math.max(-0.45, Math.min(0.45, g)); return (155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6) / 3.6; }
function interpAt(pts, col, dist) {
  if (!pts.length) return 0;
  let lo = 0, hi = pts.length - 1;
  if (dist <= pts[0][5]) return pts[0][col];
  if (dist >= pts[hi][5]) return pts[hi][col];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][5] < dist) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], k = (dist - a[5]) / ((b[5] - a[5]) || 1);
  if (a[col] == null || b[col] == null) return a[col] != null ? a[col] : b[col];
  return a[col] + k * (b[col] - a[col]);
}
// Grade-adjusted cumulative distance (Minetti energy cost), grade measured over >= 30 m.
function gadSeries(pts) {
  const out = [0]; let j = 0;
  for (let i = 1; i < pts.length; i++) {
    while (j < i - 1 && pts[i][5] - pts[j + 1][5] >= 30) j++;
    const span = pts[i][5] - pts[j][5];
    const g = span >= 30 && pts[i][3] != null && pts[j][3] != null ? (pts[i][3] - pts[j][3]) / span : 0;
    out.push(out[i - 1] + (pts[i][5] - pts[i - 1][5]) * minetti(g));
  }
  return out;
}
function bestEffort(pts, D) {
  const n = pts.length; if (!n || pts[n - 1][5] < D) return null;
  let i = 0, best = Infinity;
  for (let j = 1; j < n; j++) {
    while (i + 1 < j && pts[j][5] - pts[i + 1][5] >= D) i++;
    if (pts[j][5] - pts[i][5] >= D) {
      const a = pts[i], b = pts[i + 1], sd = pts[j][5] - D, k = Math.max(0, Math.min(1, (sd - a[5]) / ((b[5] - a[5]) || 1)));
      best = Math.min(best, pts[j][0] - (a[0] + k * (b[0] - a[0])));
    }
  }
  return isFinite(best) ? best / 1000 : null;
}
// Threshold speed estimated from recent best efforts (Riegel: distance you could hold for ~60 min).
function thresholdSpeed(excludeId) {
  let best = 0;
  const since = dk(addDays(new Date(), -120));
  S.sessions.forEach(s => {
    if (!s.gps || !s.gps.best || s.date < since || s.gps.id === excludeId) return;
    Object.entries(s.gps.best).forEach(([D, t]) => { D = +D; if (D < 1000 || !t) return; best = Math.max(best, D * Math.pow(3600 / t, 1 / 1.06) / 3600); });
  });
  return best || 2.6;
}
function zoneOf(speed, thr) { const r = speed / thr; let z = 0; while (z < ZONE_EDGES.length && r >= ZONE_EDGES[z]) z++; return z; }

function runStats(full, opts) {
  const pts = full.pts || [], n = pts.length;
  const kg = S.profile.weight || 60;
  const dist = full.dist || (n ? pts[n - 1][5] : 0), mv = (full.mv || 0) / 1000, el = (full.t || 0) / 1000;
  const gad = gadSeries(pts), totalGad = gad[gad.length - 1] || dist;
  // splits per km on moving time
  const splits = [];
  for (let k = 1; k * 1000 <= dist + 1e-6 || (k - 1) * 1000 + 100 <= dist; k++) {
    const d0 = (k - 1) * 1000, d1 = Math.min(k * 1000, dist), len = d1 - d0;
    if (len < 100 && k > 1) break;
    const m0 = interpAt(pts, 6, d0), m1 = interpAt(pts, 6, d1);
    const a0 = interpAt(pts, 3, d0), a1 = interpAt(pts, 3, d1);
    const g0 = interpGad(pts, gad, d0), g1 = interpGad(pts, gad, d1);
    const sec = (m1 - m0) / 1000;
    splits.push({ k, len: Math.round(len), pace: sec / len * 1000, gap: sec / ((g1 - g0) || len) * 1000, dAlt: a0 != null && a1 != null ? Math.round(a1 - a0) : null });
    if (len < 1000) break;
  }
  const best = {};
  BEST_DISTS.forEach(([D]) => { const t = bestEffort(pts, D); if (t) best[D] = Math.round(t * 10) / 10; });
  // calories (ACSM running / walking equations), cadence, zones
  let kcal = 0, maxCad = 0;
  const thr = thresholdSpeed(opts && opts.id), zones = [0, 0, 0, 0, 0, 0];
  let wi = 0;
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1], b = pts[i], dd = b[5] - a[5], dm = (b[6] - a[6]) / 60000;
    if (dm > 0 && dd > 0) {
      const v = dd / dm, g = a[3] != null && b[3] != null ? Math.max(0, (b[3] - a[3]) / dd) : 0;
      const vo2 = v >= 134 ? 0.2 * v + 0.9 * v * g + 3.5 : 0.1 * v + 1.8 * v * g + 3.5;
      kcal += vo2 * kg * dm / 1000 * 5;
    }
    // 10-second windows for zones and cadence (single GPS steps are too noisy)
    if (b[6] - pts[wi][6] >= 10000 || i === n - 1) {
      const w = pts[wi], dms = (b[6] - w[6]) / 1000;
      if (dms > 0) { zones[zoneOf((b[5] - w[5]) / dms, thr)] += dms; const c = (b[7] - w[7]) / (dms / 60); if (b[0] - w[0] < 20000) maxCad = Math.max(maxCad, c); }
      wi = i;
    }
  }
  const stepsTot = n ? pts[n - 1][7] : 0;
  const alts = pts.map(p => p[3]).filter(a => a != null);
  return {
    dist: Math.round(dist), moving: Math.round(mv), elapsed: Math.round(el), pace: dist > 0 ? mv / dist * 1000 : 0,
    gap: totalGad > 0 ? mv / totalGad * 1000 : 0, gain: Math.round(full.gain || 0), loss: Math.round(full.loss || 0),
    hi: alts.length ? Math.round(Math.max(...alts)) : null, lo: alts.length ? Math.round(Math.min(...alts)) : null,
    cal: Math.round(kcal), cad: stepsTot > 0 && mv > 0 ? Math.round(stepsTot / (mv / 60)) : 0, maxCad: Math.round(Math.min(maxCad, 260)),
    splits, best, zones: zones.map(Math.round), thr: Math.round(thr * 100) / 100,
    laps: (full.lapList || []).map((l, i, a) => { const p0 = i ? a[i - 1] : [0, 0]; return { t: (l[0] - p0[0]) / 1000, d: l[1] - p0[1] }; })
  };
}
function interpGad(pts, gad, dist) {
  let lo = 0, hi = pts.length - 1; if (hi < 1) return dist;
  if (dist <= pts[0][5]) return gad[0]; if (dist >= pts[hi][5]) return gad[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][5] < dist) lo = m; else hi = m; }
  const k = (dist - pts[lo][5]) / ((pts[hi][5] - pts[lo][5]) || 1);
  return gad[lo] + k * (gad[hi] - gad[lo]);
}
// Time to cover `dist` metres starting at phase mark `m` (a time trial inside a guided run).
function ttTime(pts, mark, dist) {
  const d0 = mark[2], d1 = d0 + dist;
  if (!pts.length || pts[pts.length - 1][5] < d1 - 5) return null;
  return (interpAt(pts, 0, Math.min(d1, pts[pts.length - 1][5])) - mark[1]) / 1000;
}

// the last, shorter piece of a run: 990 m is "0.99", not "1.0"
// the line under the title of a piece; a piece called just "walk" under the title "walk" says nothing twice
const phaseSub = p => [/^(הליכה|ריצה)$/.test(p.n || '') ? '' : p.n, p.i ? `${p.i} מתוך ${p.of}` : ''].filter(Boolean).join(' · ');
const partKm = m => (m / 1000).toFixed(m >= 950 ? 2 : 1);

// ---------- track storage (separate key, compact ints, downsampled) ----------
function loadTracks() { try { return JSON.parse(localStorage.getItem(TRACK_KEY)) || {}; } catch (e) { return {}; } }
function saveTrack(id, pts) {
  const out = []; let last = null;
  pts.forEach((p, i) => {
    if (last && i < pts.length - 1 && p[5] - last[5] < 8 && p[0] - last[0] < 10000) return;
    last = p;
    out.push([Math.round(p[0] / 100), Math.round(p[1] * 1e5), Math.round(p[2] * 1e5), p[3] == null ? null : Math.round(p[3] * 10), Math.round(p[5] * 10), Math.round(p[6] / 100), Math.round(p[7] || 0)]);
  });
  const all = loadTracks(); all[id] = out;
  // v3.60: keep the newest 80 maps, so the tracks never squeeze out the app's own data
  const ks = Object.keys(all).sort(); while (ks.length > 80) { const k = ks.shift(); if (k !== id) delete all[k]; }
  try { localStorage.setItem(TRACK_KEY, JSON.stringify(all)); } catch (e) {
    // storage full: drop the oldest tracks (summaries stay in the history)
    const keys = Object.keys(all).sort(); while (keys.length > 1) { delete all[keys.shift()]; try { localStorage.setItem(TRACK_KEY, JSON.stringify(all)); return; } catch (e2) { } }
  }
}
function getTrack(id) {
  const t = loadTracks()[id]; if (!t) return null;
  return t.map(q => [q[0] * 100, q[1] / 1e5, q[2] / 1e5, q[3] == null ? null : q[3] / 10, 0, q[4] / 10, q[5] * 100, q[6]]);
}
function deleteTrack(id) { const all = loadTracks(); delete all[id]; try { localStorage.setItem(TRACK_KEY, JSON.stringify(all)); } catch (e) { } }

// ---------- SVG: route map, charts ----------
function routeSvg(pts, opts = {}) {
  if (pts.length < 2) return `<div class="map empty small muted">${opts.live ? 'מחכה לנקודות GPS…' : 'אין מסלול להצגה'}</div>`;
  const lat0 = pts[0][1], c = Math.cos(lat0 * Math.PI / 180);
  const xy = pts.map(p => [(p[2] - pts[0][2]) * c * 111320, -(p[1] - lat0) * 110540]);
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const W = 320, H = opts.h || 220, pad = 16, span = opts.minSpan || 0;
  const sc = Math.min((W - 2 * pad) / Math.max(maxX - minX, span, 1e-9), (H - 2 * pad) / Math.max(maxY - minY, span, 1e-9));
  const ox = (W - (maxX - minX) * sc) / 2, oy = (H - (maxY - minY) * sc) / 2;
  const P = p => [(p[0] - minX) * sc + ox, (p[1] - minY) * sc + oy];
  // colour by pace relative to the run's average (green fast, blue slow)
  const segs = []; const avg = pts[pts.length - 1][5] > 0 ? (pts[pts.length - 1][6] / pts[pts.length - 1][5]) : 0;
  const cols = ['#b6f23c', '#d8f57a', '#e8eef5', '#7cc8ff', '#49b6ff'];
  let path = [], col = null;
  for (let i = 1; i < pts.length; i++) {
    let j = i; while (j > 0 && pts[i][5] - pts[j][5] < 60) j--;
    const dd = pts[i][5] - pts[j][5], pace = dd > 0 ? (pts[i][6] - pts[j][6]) / dd : avg;
    const r = avg > 0 ? pace / avg : 1, ci = r < 0.92 ? 0 : r < 0.98 ? 1 : r < 1.04 ? 2 : r < 1.12 ? 3 : 4;
    const c2 = opts.live ? '#b6f23c' : cols[ci];
    if (c2 !== col && path.length) { segs.push(`<polyline points="${path.join(' ')}" stroke="${col}"/>`); path = [path[path.length - 1]]; }
    col = c2; if (!path.length) path.push(P(xy[i - 1]).map(v => v.toFixed(1)).join(','));
    path.push(P(xy[i]).map(v => v.toFixed(1)).join(','));
  }
  if (path.length) segs.push(`<polyline points="${path.join(' ')}" stroke="${col}"/>`);
  const s = P(xy[0]), e = P(xy[xy.length - 1]);
  let kms = '';
  if (!opts.live) for (let k = 1; k * 1000 < pts[pts.length - 1][5]; k++) {
    let i = pts.findIndex(p => p[5] >= k * 1000); if (i < 0) break; const q = P(xy[i]);
    kms += `<g><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="7" fill="#0e1116" stroke="#e8eef5" stroke-width="1"/><text x="${q[0].toFixed(1)}" y="${(q[1] + 3).toFixed(1)}" font-size="8" text-anchor="middle" fill="#e8eef5">${k}</text></g>`;
  }
  const m100 = 100 * sc;
  return `<div class="map" style="direction:ltr"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">
    <defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#1b222c" stroke-width="1"/></pattern></defs>
    <rect width="${W}" height="${H}" fill="url(#grid)"/>
    <g fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${segs.join('')}</g>${kms}
    <circle cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="6" fill="#b6f23c" stroke="#0e1116" stroke-width="2"/>
    ${opts.live ? `<circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="14" fill="#fff" opacity=".16"/>` : ''}
    <circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="6" fill="${opts.live ? '#fff' : '#ff5a5a'}" stroke="#0e1116" stroke-width="2"/>
    ${m100 > 8 && m100 < W - 40 ? `<g transform="translate(${W - pad - m100},${H - 10})"><line x1="0" x2="${m100.toFixed(1)}" y1="0" y2="0" stroke="#8b97a8" stroke-width="2"/><text x="${(m100 / 2).toFixed(1)}" y="-4" font-size="9" text-anchor="middle" fill="#8b97a8">100 מ׳</text></g>` : ''}
    <text x="${W - 10}" y="18" font-size="11" text-anchor="middle" fill="#8b97a8">N↑</text></svg></div>`;
}
// One colour per point, by pace against the run's average (green fast, blue slow), as on the old SVG map.
function paceColors(pts) {
  const n = pts.length, avg = n && pts[n - 1][5] > 0 ? pts[n - 1][6] / pts[n - 1][5] : 0;
  const cols = ['#b6f23c', '#d8f57a', '#e8eef5', '#7cc8ff', '#49b6ff'], out = [cols[2]];
  for (let i = 1; i < n; i++) {
    let j = i; while (j > 0 && pts[i][5] - pts[j][5] < 60) j--;
    const dd = pts[i][5] - pts[j][5], pace = dd > 0 ? (pts[i][6] - pts[j][6]) / dd : avg, q = avg > 0 ? pace / avg : 1;
    out.push(cols[q < 0.92 ? 0 : q < 0.98 ? 1 : q < 1.04 ? 2 : q < 1.12 ? 3 : 4]);
  }
  return out;
}
// Pace line over an elevation area, by distance.
function paceElevSvg(pts) {
  const n = pts.length; if (n < 5) return '';
  const D = pts[n - 1][5], step = Math.max(25, D / 120), rows = [];
  for (let d = step; d <= D; d += step) {
    const d0 = Math.max(0, d - 150), mvs = (interpAt(pts, 6, d) - interpAt(pts, 6, d0)) / 1000;
    rows.push({ d, pace: mvs / ((d - d0) || 1) * 1000, alt: interpAt(pts, 3, d) });
  }
  if (rows.length < 3) return '';
  const W = 320, H = 150, pl = 34, pr = 8, pt = 10, pb = 18;
  const paces = rows.map(r => r.pace).filter(p => isFinite(p) && p > 120 && p < 1200).sort((a, b) => a - b);
  if (!paces.length) return '';
  const pMin = paces[Math.floor(paces.length * 0.03)], pMax = paces[Math.floor(paces.length * 0.97)] || pMin + 60;
  const alts = rows.map(r => r.alt).filter(a => a != null), aMin = alts.length ? Math.min(...alts) : 0, aMax = alts.length ? Math.max(...alts) : 1;
  const x = d => pl + (d / D) * (W - pl - pr);
  const yP = p => pt + (Math.min(pMax, Math.max(pMin, p)) - pMin) / ((pMax - pMin) || 1) * (H - pt - pb); // faster = higher
  const yA = a => H - pb - (a - aMin) / ((aMax - aMin) || 1) * (H - pt - pb) * 0.6;
  const area = alts.length ? `<path d="M${x(rows[0].d)},${H - pb} ${rows.map(r => `L${x(r.d).toFixed(1)},${yA(r.alt == null ? aMin : r.alt).toFixed(1)}`).join(' ')} L${x(rows[rows.length - 1].d)},${H - pb} Z" fill="#2a3340"/>` : '';
  const line = `<polyline fill="none" stroke="#b6f23c" stroke-width="2" points="${rows.map(r => `${x(r.d).toFixed(1)},${yP(r.pace).toFixed(1)}`).join(' ')}"/>`;
  const km = []; for (let k = 1; k * 1000 < D; k++) km.push(`<text x="${x(k * 1000)}" y="${H - 4}" font-size="9" fill="#8b97a8" text-anchor="middle">${k}</text>`);
  return `<div style="direction:ltr"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${area}${line}
    <text x="2" y="${pt + 8}" font-size="9" fill="#b6f23c">${fmtPace(pMin)}</text><text x="2" y="${H - pb}" font-size="9" fill="#b6f23c">${fmtPace(pMax)}</text>${km.join('')}
    ${alts.length ? `<text x="${W - pr}" y="${H - pb - 4}" font-size="9" fill="#8b97a8" text-anchor="end">גובה ${Math.round(aMin)}–${Math.round(aMax)} מ׳</text>` : ''}</svg></div>`;
}

// ---------- start flow ----------
// ---------- v3.57: today's run preview and target pace ----------
function phaseSecs(p) { return p.s || (p.m ? Math.round(p.m / 3.3) : 0); }
function median(a) { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; }
// Easy running pace (s/km): measured in the run pieces of recent runs, else from the 2 km best, else free runs, else 7:00.
function easyPace() {
  const ep = S.sessions.filter(s => s.gps && s.gps.ep > 200 && s.gps.ep < 900).slice(-5).map(s => s.gps.ep);
  if (ep.length) return median(ep);
  const b = bestRun(2000);
  if (b) return b / 2 * 1.3;
  const fr = S.sessions.filter(s => s.gps && s.gps.kind === 'free' && !s.gps.walk && s.gps.pace > 200 && s.gps.pace < 900).slice(-5).map(s => s.gps.pace);
  return fr.length ? median(fr) : 420;
}
const r5 = x => Math.round(x / 5) * 5;
// Target pace range [fast, slow] in s/km, or null when the piece goes by feel (walks, strides, sprints, time trials).
function phasePace(p, E) {
  if (!p || p.k === 'walk' || p.tt) return null;
  E = E || easyPace();
  if (p.k === 'run') {
    if (/טמפו/.test(p.n || '')) { const T = E * 0.87; return [r5(T * 0.97), r5(T * 1.03)]; }
    return [r5(E * 0.92), r5(E * 1.12)];
  }
  if (p.k === 'fast' && p.m) {
    const b = bestRun(2000), t = b ? b / 2 * (p.m <= 400 ? 0.97 : 1) : p.s / p.m * 1000;
    return [r5(t * 0.96), r5(t * 1.04)];
  }
  return null;
}
function paceRangeTxt(r) { return `<bdi dir="ltr">${fmtPace(r[0])}–${fmtPace(r[1])}</bdi>`; }
function phaseCls(p) { return p.k === 'fast' ? 'fast' : p.k === 'run' ? 'run' : p.pre || /^חימום/.test(p.n || '') ? 'pre' : 'walk'; }
const SEG_COLOR = { walk: '#49b6ff', pre: '#ffb547', run: '#b6f23c', fast: '#ff7a3c' };
// A, B, A, B, ... A becomes one "n times A, with B between" row.
function groupPhases(ph) {
  const same = (x, y) => x && y && x.k === y.k && x.n === y.n && x.s === y.s && x.m === y.m, out = [];
  for (let i = 0; i < ph.length;) {
    const A = ph[i], B = ph[i + 1]; let n = 1;
    if (B && !same(A, B)) while (same(ph[i + 2 * n], A) && same(ph[i + 2 * n - 1], B)) n++;
    if (n > 1) { out.push({ n, A, B }); i += 2 * n - 1; } else { out.push({ n: 1, A }); i++; }
  }
  return out;
}
function runPreviewHtml(rb, o = {}) {
  const ph = rb.phases || []; if (!ph.length) return '';
  const E = easyPace(), tot = ph.reduce((s, p) => s + phaseSecs(p), 0), runS = ph.filter(p => p.k !== 'walk').reduce((s, p) => s + phaseSecs(p), 0);
  const has = k => ph.some(p => phaseCls(p) === k);
  const t = s => s % 60 ? fmtDur(s) : (s / 60) + ' דק׳';
  const what = p => `${esc(p.n)} · <b>${p.m ? p.m + ' מ׳' : t(p.s)}</b>`;
  const pace = p => { const r = phasePace(p, E); return r ? `<small class="rp-pace">קצב יעד ${paceRangeTxt(r)} לק״מ</small>` : ''; };
  const rows = groupPhases(ph).map(g => `<li><i class="rp-d ${phaseCls(g.A)}"></i><div>${g.n > 1 ? `<b>${g.n} פעמים:</b> ${what(g.A)}${pace(g.A)}<div class="small">וביניהן: ${what(g.B)}</div>` : what(g.A) + pace(g.A)}</div></li>`).join('');
  return `<div class="rprev${o.compact ? ' compact' : ''}">
    <div class="rp-sum"><div><b>${(plannedDistance(rb) / 1000).toFixed(1)}</b><span>ק״מ בערך</span></div><div><b>${Math.round(tot / 60)}</b><span>דקות בסך הכל</span></div>${rb.walkOnly ? '<div><b>0</b><span>דקות ריצה</span></div>' : (Math.round(runS / 60) <= 1 ? '<div><b>1</b><span>דקת ריצה</span></div>' : `<div><b>${Math.round(runS / 60)}</b><span>דקות ריצה</span></div>`)}</div>
    <div class="rp-tl" aria-hidden="true">${ph.map(p => `<i class="${phaseCls(p)}" style="flex:${Math.max(phaseSecs(p), 25)}"></i>`).join('')}</div>
    <div class="rp-leg small">${[['pre', 'חימום ומניעה'], ['walk', 'הליכה'], ['run', 'ריצה'], ['fast', 'מהיר']].filter(([k]) => has(k)).map(([k, n]) => `<span><i class="${k}"></i>${n}</span>`).join('')}</div>
    ${o.compact ? '' : `<ol class="rp-list">${rows}</ol>`}
  </div>`;
}
function runPreviewModal(rb, ch) {
  modal(`<h2>🏃 הריצה של היום</h2><p class="small">${esc(rb.title)}</p>${runPreviewHtml(rb)}
    ${ch && ch.length ? `<div class="card mt"><h3>🎯 מותאם להיום</h3><ul class="cues">${ch.map(c => `<li><b>${esc(c.t)}</b><br><span class="small">${esc(c.why)}</span></li>`).join('')}</ul></div>` : ''}
    <p class="small">קצב היעד הוא טווח, בדקות לקילומטר. בזמן הריצה המסך וקול אומרים לך אם אתה מהר מדי או לאט מדי.</p>
    <button class="btn ghost mt" id="c">סגור</button>`, m => { $('#c', m).onclick = closeModal; });
}
// v3.65: the route planned for today is kept, so the route seen in the morning is the one you run.
async function todayRoute(here, D, kind, seed, fresh) {
  const t = S.flags.todayRoute;
  if (!fresh && t && t.date === dk() && t.kind === kind && Math.abs(t.D - D) < D * 0.05 && hav(t.start[0], t.start[1], here[0], here[1]) < 250) return Object.assign({ reused: true }, t);
  const rt = await planRoute(here, D, kind, seed);
  S.flags.todayRoute = { date: dk(), kind, seed, D, start: here, coords: rt.coords, dist: rt.dist, overlap: rt.overlap }; save();
  return S.flags.todayRoute;
}
// v3.65: today's run in full before it starts: the route on the map, the clock and distance of every piece,
// the target pace, what is expected in each piece, and when you finish if you leave now.
function todayRunSheet(rb, ch) {
  const ph = rb.phases || [], E = easyPace(), ds = phaseDists(ph);
  const tot = ph.reduce((s, p) => s + phaseSecs(p), 0), runS = ph.filter(p => p.k !== 'walk').reduce((s, p) => s + phaseSecs(p), 0);
  const Dp = plannedDistance(rb), km = m => (m / 1000).toFixed(1);
  const expect = p => p.tt ? 'מבחן: הכי מהר שאתה יכול לכל המרחק. מתחילים חזק אבל לא בספרינט.'
    : p.k === 'fast' ? 'מהיר ובשליטה: צעדים קצרים ומהירים, נשימה כבדה זה בסדר.'
    : p.k === 'run' ? (/טמפו/.test(p.n || '') ? 'טמפו: "קשה בנוח". אפשר להגיד כמה מילים, לא משפטים.' : 'קצב שיחה: אפשר לדבר במשפטים מלאים. לא מצליח? מאטים.')
    : p.pre || /דינמי|מניעה|תרגיל/.test(p.n || '') ? 'עוצרים במקום ועושים את התרגילים, רגוע ובשליטה.' : /^חימום/.test(p.n || '') ? 'הליכה מהירה לחימום: להגיע לריצה עם שרירים חמים.'
    : 'הליכה מהירה, לא עוצרים. נושמים עמוק ומתאוששים.';
  const pace = p => { const r = phasePace(p, E); return r ? `<small class="rp-pace">קצב יעד ${paceRangeTxt(r)} לק״מ</small>` : ''; };
  const len = p => p.m ? p.m + ' מ׳' : (p.s % 60 ? fmtDur(p.s) : p.s / 60 + ' דק׳');
  let t = 0, d = 0, i = 0;
  const rows = groupPhases(ph).map(g => {
    const cnt = g.n > 1 ? 2 * g.n - 1 : 1; let gs = 0, gd = 0;
    for (let j = 0; j < cnt; j++) { gs += phaseSecs(ph[i + j]); gd += ds[i + j]; }
    const r = `<li><i class="rp-d ${phaseCls(g.A)}"></i><div><div class="small muted"><bdi dir="ltr">${fmtDur(t)}–${fmtDur(t + gs)}</bdi> · ק״מ <bdi dir="ltr">${km(d)}–${km(d + gd)}</bdi></div>
      <b>${g.n > 1 ? g.n + ' פעמים: ' : ''}${esc(g.A.n)} · ${len(g.A)}</b>${pace(g.A)}<div class="small">${expect(g.A)}</div>${g.n > 1 ? `<div class="small">וביניהן: ${esc(g.B.n)} · ${len(g.B)}</div>` : ''}</div></li>`;
    t += gs; d += gd; i += cnt; return r;
  }).join('');
  const avg = Dp > 0 ? tot / Dp * 1000 : 0;
  const o = overlay();
  o.innerHTML = `${headHtml('הריצה של היום', 0)}<div class="ov-body tday">
    <h2 style="margin:4px 0 8px">${esc(rb.title)}</h2><p class="small" style="margin:0">${esc(rb.desc || '')}</p>
    <div class="rp-sum tsum mt"><div><b id="tdist">${km(Dp)}</b><span>ק״מ</span></div><div><b>${Math.round(tot / 60)}</b><span>דקות בסך הכל</span></div><div><b>${Math.max(1, Math.round(runS / 60))}</b><span>דקות ריצה</span></div></div>
    <p class="small center">🕐 יוצאים עכשיו? מסיימים בערך ב-<b id="tend">${hhmm(Date.now() + tot * 1000)}</b> · קצב ממוצע כולל הליכה <bdi dir="ltr">${fmtPace(avg)}</bdi> לק״מ</p>
    <div id="tmap" class="wmap"></div>
    <div class="cio" id="trk">${[['loop', '🔁 סיבוב'], ['out', '↔ הלוך-חזור']].map(([k, n]) => `<button class="chip" data-rk="${k}">${n}</button>`).join('')}</div>
    <div id="tinfo" class="small"></div>
    ${ch && ch.length ? `<div class="rp-adapt small">🎯 מותאם להיום: ${ch.map(c => esc(c.t)).join(' · ')}</div>` : ''}
    <h3 class="mt">שלב אחרי שלב</h3>
    <div class="rp-tl" aria-hidden="true">${ph.map(p => `<i class="${phaseCls(p)}" style="flex:${Math.max(phaseSecs(p), 25)}"></i>`).join('')}</div>
    <ol class="rp-list">${rows}</ol>
    <div class="card mt"><h3>מה מצופה ממך</h3><ul class="cues">
      <li>לעשות את כל הקטעים לפי הסדר. האפליקציה אומרת בקול מתי לרוץ ומתי ללכת, אפשר לשים את הטלפון בכיס.</li>
      ${runS ? '<li>בריצה: הקצב בטווח היעד, או לפי התחושה אם אין יעד. המסך והקול אומרים אם אתה מהר מדי או לאט מדי.</li>' : ''}
      <li>אם עשית לפחות 60% מזמן הריצה, האימון נחשב מלא. פחות מזה נשמר כחלקי, ועדיין נחשב לרצף.</li>
      ${rb.kind === 'plan' ? `<li>בסוף מדרגים כמה קשה היה: "קל" מקפיץ 2 רמות, "בדיוק" רמה אחת, "קשה" נשארים ברמה ${rb.week}.</li>` : ''}
      <li>כאב חד באמצע? כפתור "🩹 כואב לי" במסך הריצה, ועוברים להליכה או מסיימים.</li></ul></div>
    <button class="btn primary mt" id="tclose">הבנתי</button></div>`;
  const map = new RunMap($('#tmap', o), { zoom: 15 });
  let here = null, kind = S.flags.routeKind === 'out' ? 'out' : 'loop', seed = (S.flags.todayRoute && S.flags.todayRoute.date === dk() && S.flags.todayRoute.seed) || 0, ask = 0, tries = 0;
  const info = h => { const e = $('#tinfo', o); if (e) e.innerHTML = h; };
  const mark = () => $$('#trk .chip', o).forEach(b => b.classList.toggle('on', b.dataset.rk === kind));
  const plan = async fresh => {
    if (!here) return;
    const my = ++ask, late = () => my !== ask || !document.body.contains(o); // the last choice wins
    info('<span class="spin"></span> מחשב מסלול של ' + km(Dp) + ' ק״מ מהמקום שלך…');
    try {
      const rt = await todayRoute(here, Dp, kind, seed, fresh);
      if (late()) return;
      map.setRoute(rt.coords, ph.length ? routeSegs(rt.coords, ph) : null); map.fit(rt.coords.concat([here]));
      const sd = startDir(rt.coords);
      $('#tdist', o).textContent = km(rt.dist);
      info(`<div class="rline"><span>${rt.kind === 'loop' ? '🔁 סיבוב' : '↔ הלוך-חזור'} · <b>${km(rt.dist)} ק״מ</b>${rt.kind === 'loop' && rt.overlap > 0.3 ? ' · חלק מהדרך חוזר על עצמו' : ''}</span><button class="chip" id="again">🔀 מסלול אחר</button></div>${sd ? `<div class="rdir">🧭 יוצאים מ-<b>S</b> לכיוון <b>${sd}</b>. הצבעים על הקו: איפה הולכים ואיפה רצים. זה המסלול שיחכה לך כשתתחיל.</div>` : ''}`);
      $('#again', o).onclick = () => { seed++; plan(true); };
    } catch (e) { if (!late()) { map.setRoute(null); info('אין חיבור לשרת המסלולים כרגע. כשתתחיל את הריצה ננסה שוב, וה-GPS עובד גם בלי אינטרנט.'); } }
  };
  $$('#trk .chip', o).forEach(b => b.onclick = () => { kind = S.flags.routeKind = b.dataset.rk; save(); mark(); seed = 0; plan(false); });
  mark();
  const close = () => { clearInterval(iv); map.destroy(); closeOverlay(); };
  $('#quit', o).onclick = close; $('#tclose', o).onclick = close;
  if (window.Android && Android.locationAllowed && !Android.locationAllowed()) {
    info('<button class="btn small" id="perm">📍 לאשר מיקום כדי לראות את המסלול</button>');
    $('#perm', o).onclick = () => { window.onRunPerm = ok => { window.onRunPerm = null; if (ok) { native('gpsWarm', true); } }; Android.requestRunPermissions(); };
  } else { native('gpsWarm', true); info('⏳ מחפש את המיקום שלך…'); }
  // the position can take a few seconds; the map plans as soon as there is one
  const iv = setInterval(async () => {
    if (!document.body.contains(o)) { clearInterval(iv); return; }
    if (here || ++tries > 25) { if (!here && tries > 25) info('לא נמצא מיקום. המסלול יחושב כשתתחיל את הריצה.'); clearInterval(iv); return; }
    const p = await hereNow(); if (p && !here) { here = p; map.setMe(p); plan(false); }
  }, 1200);
}
// "Too easy": jump to the right walk-run level in one tap, or straight to continuous running.
function runLevelSheet() {
  const L = [[3, 'דקה או שתיים, ואז צריך ללכת'], [5, 'בערך 5 דקות'], [8, 'בערך 10 דקות'], [99, '20 דקות ומעלה']];
  modal(`<h2>🚀 קל לך מדי?</h2><p>כמה זמן אתה מסוגל לרוץ ברצף, בקצב שעוד אפשר לדבר בו?</p>${L.map(([w, n]) => `<button class="btn mt" data-w="${w}">${n}</button>`).join('')}<button class="btn ghost mt" id="c">ביטול</button>`, m => {
    $('#c', m).onclick = closeModal;
    $$('[data-w]', m).forEach(b => b.onclick = () => {
      const w = +b.dataset.w; closeModal();
      if (w === 99) { S.flags.run20 = true; toast('עוברים לריצות רצופות, בלי הליכה באמצע.', 3500); }
      else { S.run.week = Math.max(Math.min(S.run.week, RUN_PLAN.length), w); S.run.done = 0; toast(`עברת לרמה ${S.run.week} מתוך ${RUN_PLAN.length}.`, 3000); }
      save(); render();
    });
  });
}
const hhmm = ms => new Date(ms).toTimeString().slice(0, 5);

let G = null; // live GPS run UI state
function startGpsFlow(opts) {
  if (!Trk.available()) { toast('אין GPS במכשיר הזה. עוברים לריצה לפי זמן.'); if (opts.fallback) opts.fallback(); return; }
  if (Trk.native() && !Android.locationAllowed()) {
    modal(`<h2>📍 צריך הרשאת מיקום</h2><p>כדי למדוד מרחק, קצב ומסלול, האפליקציה צריכה גישה ל-GPS בזמן הריצה בלבד. אם תאשר גם "פעילות גופנית", נמדוד גם קדנס (צעדים לדקה).</p>
      <button class="btn primary" id="ok">אישור הרשאות</button>${opts.fallback ? '<button class="btn" id="nogps">ריצה בלי GPS (רק טיימר)</button>' : ''}<button class="btn ghost" id="c">ביטול</button>`, m => {
      $('#c', m).onclick = closeModal;
      if ($('#nogps', m)) $('#nogps', m).onclick = () => { closeModal(); opts.fallback(); };
      $('#ok', m).onclick = () => {
        closeModal();
        window.onRunPerm = ok => { window.onRunPerm = null; if (ok) startGpsFlow(opts); else { toast('בלי הרשאת מיקום אין GPS. אפשר לרוץ לפי טיימר.', 4000); if (opts.fallback) opts.fallback(); } };
        Android.requestRunPermissions();
      };
    });
    return;
  }
  if (Trk.native() && !Android.gpsEnabled()) {
    modal(`<h2>ה-GPS כבוי</h2><p>צריך להדליק "מיקום" בטלפון. אחרי שמדליקים, חוזרים לכאן ולוחצים שוב.</p><button class="btn primary" id="set">פתח הגדרות מיקום</button><button class="btn ghost" id="c">ביטול</button>`, m => {
      $('#set', m).onclick = () => { closeModal(); Android.openLocationSettings(); };
      $('#c', m).onclick = closeModal;
    });
    return;
  }
  if (Trk.native() && Android.batteryUnrestricted && !Android.batteryUnrestricted() && !S.flags.battAsked) {
    S.flags.battAsked = true; save();
    modal(`<h2>🔋 שווה לסדר פעם אחת</h2><p>בחלק מהטלפונים (Xiaomi, Samsung ועוד) חיסכון בסוללה עוצר הקלטה כשהמסך כבוי. כדאי לבחור "ללא הגבלה" לאפליקציה הזו.</p>
      <button class="btn primary" id="set">פתח הגדרות סוללה</button><button class="btn" id="go">המשך בלי</button>`, m => {
      $('#set', m).onclick = () => { closeModal(); Android.openBatterySettings(); };
      $('#go', m).onclick = () => { closeModal(); startGpsFlow(opts); };
    });
    return;
  }
  gpsWarmScreen(opts);
}
function gpsWarmScreen(opts) {
  native('gpsWarm', true);
  native('keepScreenOn', true);
  const o = overlay();
  opts.route = null;
  // the last choice is remembered; the first time it is a loop, so a route is ready without asking
  let here = null, seed = 0, kind = ['none', 'loop', 'out'].includes(S.flags.routeKind) ? S.flags.routeKind : 'loop', map = null, ask = 0;
  const km = () => (Math.round(plannedDistance(opts) / 100) / 10).toString(); // v4.10: "בערך 3 ק״מ", not "בערך 2.99"
  o.innerHTML = `${headHtml(opts.title, 0)}<div class="ov-body warm">
    <div id="wmap" class="wmap"></div>
    <div class="gline"><span class="gpsdot sm" id="gdot"></span><div><b id="gt">מחפש GPS…</b><div class="small" id="gs">עדיף לעמוד בשטח פתוח, רחוק מבניינים גבוהים.</div></div></div>
    ${opts.desc || (opts.phases || []).length ? `<div class="card rcard" style="text-align:start">${opts.desc ? `<p style="color:var(--text);margin:0">${opts.desc}</p>` : ''}${runPreviewHtml(opts, { compact: true })}${(opts.phases || []).length ? '<button class="chip mt" id="rall">📋 כל הקטעים וקצב היעד</button>' : ''}</div>` : ''}
    <h3 class="mt">🗺️ מסלול מוכן <span class="small muted" id="rkm">${opts.kind === 'free' ? '' : '· היום בערך ' + km() + ' ק״מ'}</span></h3>
    ${opts.kind === 'free' ? `<div class="cio" id="fkm">${[2, 3, 5, 8, 10].map(k => `<button class="chip ${(S.flags.freeKm || 3) === k ? 'on' : ''}" data-km="${k}">${k} ק״מ</button>`).join('')}</div>` : ''}
    <div class="cio" id="rk">${[['loop', '🔁 סיבוב'], ['out', '↔ הלוך-חזור'], ['none', '🚫 בלי מסלול']].map(([k, n]) => `<button class="chip ${kind === k ? 'on' : ''}" data-rk="${k}">${n}</button>`).join('')}</div>
    <div id="rinfo" class="small"></div>
    <button class="btn primary mt" id="go">▶ התחל ריצה</button>
    <p class="small mt">אפשר לכבות את המסך ולשים את הטלפון בכיס. ההקלטה ממשיכה, וההנחיות מגיעות בקול, ברטט ובצפצוף.</p></div>`;
  map = new RunMap($('#wmap', o), { zoom: 15 });
  const setHere = p => { if (!p) return; const first = !here; here = p; map.setMe(p); if (first && kind !== 'none') plan(); };
  hereNow().then(setHere);
  const info = html => { const e = $('#rinfo', o); if (e) e.innerHTML = html; };
  // v4.19: the last choice wins. A tap on another distance while a route was still being worked out used to be
  // ignored, so the chip said 5 km and the map showed 3.
  const plan = async again => {
    const my = ++ask, late = () => my !== ask || !o.isConnected;
    if (kind === 'none') { opts.route = null; map.setRoute(null); if (here) { map.follow = true; map.setMe(here); } info(''); return; }
    if (!here) { info('⏳ מחכה למיקום…'); return; }
    if (again) seed++;
    const D = plannedDistance(opts);
    info('<span class="spin"></span> מחשב מסלול של ' + fmtKm(D) + ' ק״מ…');
    try {
      const rt = await todayRoute(here, D, kind, seed, !!again);
      if (late()) return;
      if (rt.reused) seed = rt.seed || 0;
      opts.route = rt.coords; map.setRoute(rt.coords, (opts.phases || []).length ? routeSegs(rt.coords, opts.phases) : null); map.fit(rt.coords.concat([here]));
      const loopy = rt.kind === 'loop' && rt.overlap > 0.3 ? ' · חלק מהדרך חוזר על עצמו' : '';
      const sd = startDir(rt.coords);
      info(`<div class="rline"><span>${rt.kind === 'loop' ? '🔁 סיבוב' : '↔ הלוך-חזור'} · <b>${fmtKm(rt.dist)} ק״מ</b>${loopy}</span><button class="chip" id="again">🔀 מסלול אחר</button></div>${sd ? `<div class="rdir">🧭 יוצאים מ-<b>S</b> לכיוון <b>${sd}</b>, ועוקבים אחרי החצים על הקו.${(opts.phases || []).length ? ' הצבעים על הקו: איפה הולכים ואיפה רצים.' : ''}</div>` : ''}`);
      $('#again', o).onclick = () => plan(true);
    } catch (e) {
      if (late()) return;
      opts.route = null; map.setRoute(null);
      info('אין חיבור לשרת המסלולים כרגע. אפשר לרוץ בלי מסלול, ה-GPS עובד גם בלי אינטרנט. <div class="mt"><button class="chip" id="retry">🔁 לנסות שוב</button></div>');
      $('#retry', o).onclick = () => plan();
    }
  };
  $$('#rk .chip', o).forEach(b => b.onclick = () => { kind = S.flags.routeKind = b.dataset.rk; save(); $$('#rk .chip', o).forEach(x => x.classList.toggle('on', x === b)); seed = 0; plan(); });
  $$('#fkm .chip', o).forEach(b => b.onclick = () => { S.flags.freeKm = +b.dataset.km; save(); $$('#fkm .chip', o).forEach(x => x.classList.toggle('on', x === b)); if (kind !== 'none') plan(); });
  $('#quit', o).onclick = () => { clearInterval(iv); map.destroy(); native('gpsWarm', false); closeOverlay(); };
  if ($('#rall', o)) $('#rall', o).onclick = () => runPreviewModal(opts);
  const upd = () => {
    let acc = -1, w = null;
    if (Trk.native()) { try { w = JSON.parse(Android.gpsWarmState()); acc = w.acc; } catch (e) { } }
    else acc = Trk.simSpeed() ? 6 : 12;
    if (w && w.lat) setHere([w.lat, w.lon]);
    const good = acc > 0 && acc <= 15, ok = acc > 0 && acc <= 30;
    if (!document.body.contains(o) || !$('#gdot', o)) { clearInterval(iv); return; }
    $('#gdot', o).className = 'gpsdot sm ' + (good ? 'good' : ok ? 'ok' : '');
    $('#gt', o).textContent = good ? 'GPS מוכן ✓' : ok ? 'GPS חלש, עוד רגע…' : 'מחפש GPS…';
    $('#gs', o).textContent = acc > 0 ? `דיוק: ${Math.round(acc)} מטר` : 'עדיף לעמוד בשטח פתוח, רחוק מבניינים גבוהים.';
  };
  const iv = setInterval(upd, 1000); upd();
  // scoped to the overlay: the home screen underneath also has a button with id=go
  $('#go', o).onclick = () => { ask++; clearInterval(iv); map.destroy(); window._simRoute = opts.route; beginGpsRun(opts); };
}
function beginGpsRun(opts) {
  const E = easyPace();
  const cfg = { // distance phases carry a time estimate only for the no-GPS fallback; with GPS they end by distance
    phases: (opts.phases || []).map(p => { const r = phasePace(p, E); return { k: p.k, s: p.m ? 0 : p.s || 0, m: p.m || 0, n: p.n, say: p.say, tt: !!p.tt, lo: r ? r[0] : 0, hi: r ? r[1] : 0 }; }), voice: S.settings.voice !== false, cues: true, target: opts.target || 0,
    // v3.57: auto-pause only in free runs. In programmed runs it read the walk breaks as stopping and kept saying "auto-pause".
    autoPause: S.settings.autoPause !== false && !(opts.phases || []).length, paceCues: S.settings.paceCues !== false };
  let r;
  try { r = Trk.start(cfg); } catch (e) { r = String(e && e.message || e); }
  if (r !== 'ok') { gpsFailed(opts, r); return; }
  G = { opts, pts: [], int: null, lastRender: 0, finishing: false, t0: Date.now(), seen: false };
  S.active = { type: 'g', opts: { kind: opts.kind, title: opts.title, phases: opts.phases, week: opts.week, target: opts.target, tt: opts.tt, eliteType: opts.eliteType, type: opts.type, noProg: opts.noProg, walkOnly: opts.walkOnly, route: opts.route || null }, at: Date.now() };
  save();
  renderGpsLive();
  G.int = setInterval(gpsTick, 1000);
}
// Re-attach to a run that is still recording (the app was closed or reopened mid-run).
function resumeGpsRun() {
  const a = S.active; if (!a || a.type !== 'g') return false;
  G = { opts: a.opts, pts: [], int: null, lastRender: 0, finishing: false, t0: Date.now(), seen: true, walkRest: !!a.opts.walkRest };
  native('keepScreenOn', true);
  renderGpsLive();
  G.int = setInterval(gpsTick, 1000);
  return true;
}
function gpsTick() {
  if (!G) return;
  const st = Trk.state();
  if (!st.active) {
    if (!G.seen && Date.now() - G.t0 < 15000 && !st.err) { const c = $('#lcue'); if (c) c.textContent = 'מפעיל את ה-GPS…'; return; }
    clearInterval(G.int);
    const opts = G.opts, had = G.seen, G0 = G; G = null;
    if (had) {
      const pts = G0.pts || [], ls = G0.lastSt || {};
      if (G0.map) G0.map.destroy();
      native('keepScreenOn', false);
      if (recoverRunPrompt()) { const o = $('#ov'); if (o) o.remove(); }
      else if (pts.length >= 5) {
        const o = $('#ov'); if (o) o.remove();
        toast('ההקלטה נעצרה באמצע. שומרים את מה שנמדד עד עכשיו.', 4000);
        saveRunFlow({ pts, dist: ls.dist || pts[pts.length - 1][5], mv: ls.mv || pts[pts.length - 1][6], t: ls.t || pts[pts.length - 1][0], gain: ls.gain || 0, start: ls.start, end: Date.now(), marks: [] }, opts, true);
      } else { closeOverlay(); toast('ההקלטה נעצרה ולא נמדד מספיק כדי לשמור.', 4000); }
    }
    else gpsFailed(opts, st.err || 'ההקלטה לא התחילה תוך 15 שניות');
    return;
  }
  G.seen = true; G.lastSt = st;
  const fresh = Trk.points(G.pts.length); if (fresh.length) G.pts.push(...fresh);
  if (Date.now() - (G.at || 0) > 60000) { G.at = Date.now(); if (S.active) { S.active.at = Date.now(); save(); } }
  updateGpsLive(st);
  const ph = G.opts.phases || [];
  if (ph.length && st.phase >= ph.length && !G.finishing) { G.finishing = true; setTimeout(() => finishGpsRun(false), 1500); }
  if (G.opts.target && st.tDone && !G.finishing) { G.finishing = true; setTimeout(() => finishGpsRun(false), 1500); }
}
function gpsFailed(opts, why) {
  if (G) { clearInterval(G.int); G = null; }
  S.active = null; save();
  modal(`<h2>ההקלטה לא התחילה</h2><p>הטלפון לא הפעיל את ה-GPS. בדרך כלל זה בגלל הרשאת מיקום (צריך "בזמן השימוש באפליקציה" + "מדויק") או חיסכון בסוללה.</p>
    <p class="small" style="direction:ltr;text-align:left">${esc(why || '')}</p>
    <button class="btn primary" id="again">נסה שוב</button>${opts.fallback ? '<button class="btn" id="timer">ריצה לפי טיימר (בלי GPS)</button>' : ''}<button class="btn ghost" id="set">הגדרות האפליקציה בטלפון</button><button class="btn ghost" id="c">סגור</button>`, m => {
    $('#again', m).onclick = () => { closeModal(); startGpsFlow(opts); };
    if ($('#timer', m)) $('#timer', m).onclick = () => { closeModal(); closeOverlay(); opts.fallback(); };
    $('#set', m).onclick = () => { closeModal(); if (native('openAppSettings') === null && !window.Android) toast('עובד רק באפליקציה המותקנת'); };
    $('#c', m).onclick = () => { closeModal(); closeOverlay(); };
  });
}
function curPaceFrom(pts, st) {
  if (st.paused || st.ap) return 0;
  // like Strava: current pace from the GPS Doppler speed, lightly smoothed between polls
  if (st.spd != null && st.spd >= 0) {
    G.spdS = G.spdS == null ? st.spd : G.spdS * 0.6 + st.spd * 0.4;
    return G.spdS >= 0.5 ? 1000 / G.spdS : 0;
  }
  G.spdS = null;
  const n = pts.length; if (n < 2) return 0;
  const last = pts[n - 1]; if (st.t - last[0] > 12000) return 0;
  let i = n - 1; while (i > 0 && last[0] - pts[i - 1][0] <= 30000) i--;
  const dd = last[5] - pts[i][5], dt = (last[0] - pts[i][0]) / 1000;
  return dd > 10 && dt > 0 ? dt / dd * 1000 : 0;
}
// Live run screen, laid out like a running app's record screen: a map view (big map with
// time / distance / pace under it) and a data view (three big numbers stacked), one tap apart.
function renderGpsLive() {
  const o = overlay(), ph = G.opts.phases || [];
  G.view = G.view || (S.flags.liveView === 'data' ? 'data' : 'map');
  o.innerHTML = `${headHtml(G.opts.title, 0)}<div class="ov-body live">
    ${ph.length ? `<div class="phase slim" id="lph"><div class="row sp"><div><div class="pn" id="lpn"></div><div class="small" id="lpd"></div></div><div class="timer" id="lpt"></div></div><div class="small muted" id="lpx"></div></div>
    <div class="lpace" id="lpace" hidden><div class="row sp"><b id="lpz"></b><span class="small">יעד <b id="lpr" dir="ltr"></b> לק״מ</span></div><div class="lpg" aria-hidden="true"><span>🐢</span><div class="lpg-b"><i class="lpg-z"></i><i class="lpg-m" id="lpm"></i></div><span>🐇</span></div></div>` : ''}
    <div class="lpip" id="lpip"><div class="pp-ph" data-k="pph"></div><div class="pp-t" data-k="ppt"></div><div class="pp-row"><span><b data-k="d">0.00</b> ק״מ</span><span><b data-k="p">--:--</b> /ק״מ</span></div><div class="pp-z" data-k="ppz"></div></div>
    <div class="seg" role="tablist" aria-label="תצוגה"><button role="tab" data-v="map">מפה</button><button role="tab" data-v="data">נתונים</button></div>
    <div id="vmap">
      <div id="lmap"></div>
      <div class="lstrip"><div><b data-k="t">0:00</b><span>זמן</span></div><div><b data-k="d">0.00</b><span>ק״מ</span></div><div><b data-k="p">--:--</b><span>קצב /ק״מ</span></div></div>
    </div>
    <div id="vdata">
      <div class="lstack">
        <div><span>זמן</span><b data-k="t">0:00</b></div>
        <div><span>קצב עכשיו /ק״מ</span><b data-k="p">--:--</b></div>
        <div><span>מרחק ק״מ</span><b data-k="d">0.00</b></div>
      </div>
      <div class="lgrid"><div><b data-k="a">--:--</b><span>קצב ממוצע</span></div><div><b data-k="g">0</b><span>טיפוס מ׳</span></div><div><b data-k="c">–</b><span>קדנס</span></div></div>
    </div>
    <div class="lmeta small muted"><span>GPS <b data-k="gps">–</b></span><span id="lcue"></span><button class="lpain" id="lpain">🩹 כואב לי</button></div>
    <div class="lctl" id="lctl">
      <button class="rbtn" id="llap"><i aria-hidden="true">🏁</i><span>הקפה</span></button>
      <button class="rbig" id="lpause" aria-label="השהה">❚❚</button>
      ${ph.length ? '<button class="rbtn" id="lskip"><i aria-hidden="true">⏭</i><span>דלג שלב</span></button>' : '<span class="rbtn" aria-hidden="true"></span>'}
    </div>
    <div class="lctl paused" id="lpaused" hidden><button class="btn" id="lres">▶ המשך</button><button class="btn primary" id="lfin">⏹ סיום</button></div>
  </div>`;
  const setView = v => {
    G.view = v; S.flags.liveView = v; save();
    $('#vmap', o).hidden = v !== 'map'; $('#vdata', o).hidden = v !== 'data';
    $$('.seg button', o).forEach(b => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-selected', b.dataset.v === v); });
    G.lastRender = 0; updateGpsLive(Trk.state());
  };
  G.map = new RunMap($('#lmap', o), { zoom: 16 });
  if (G.opts.route) G.map.setRoute(G.opts.route, ph.length ? routeSegs(G.opts.route, ph) : null);
  $$('.seg button', o).forEach(b => b.onclick = () => setView(b.dataset.v));
  $('#quit', o).onclick = askQuitGps;
  const refresh = () => setTimeout(() => G && updateGpsLive(Trk.state()), 100);
  $('#lpause', o).onclick = () => { Trk.pause(); refresh(); };
  $('#lres', o).onclick = () => { Trk.resume(); refresh(); };
  $('#llap', o).onclick = () => { Trk.lap(); toast('הקפה נרשמה'); };
  if ($('#lskip', o)) $('#lskip', o).onclick = () => Trk.skip();
  $('#lfin', o).onclick = () => finishGpsRun(true);
  // v3.59: pain mid-run. Pauses, saves it (as an injury when it is one), then: stop, or walk the rest.
  $('#lpain', o).onclick = () => {
    const was = Trk.state().paused; Trk.pause(); refresh();
    painPicker({}, p => {
      recordPain(p, null); G.opts.painDone = true; if (S.active && S.active.opts) S.active.opts.painDone = true; save();
      const leg = area(p.area).leg, stop = isAcute(p) || boneRisk(p), ph = G.opts.phases || [];
      modal(`<h2>🩹 ${esc(area(p.area).n)}</h2><p>${stop ? 'כאב כזה הוא סימן לעצור. מסיימים עכשיו, וחוזרים בהליכה רגועה. נרשם כפציעה, והאימונים הבאים יותאמו.' : leg ? 'כאב קל: אפשר להמשיך בהליכה עד הסוף, או לסיים. אם הכאב עולה, עוצרים.' : 'כאב קל שלא ברגליים: אפשר להמשיך בזהירות. אם הוא עולה, עוצרים.'}</p>
        <button class="btn primary" id="pf">⏹ לסיים ולשמור</button>${stop ? '' : `<button class="btn" id="pw">${leg ? '🚶 להמשיך בהליכה' : '▶ להמשיך'}</button>`}`, m => {
        $('#pf', m).onclick = () => { closeModal(); finishGpsRun(true); };
        if ($('#pw', m)) $('#pw', m).onclick = () => {
          closeModal();
          if (leg) { G.walkRest = true; if (S.active && S.active.opts) { S.active.opts.walkRest = true; save(); } let n = ph.length - 1 - Trk.state().phase; while (n-- > 0) Trk.skip(); }
          if (!was) Trk.resume(); refresh();
        };
      });
    }, () => { if (!was) Trk.resume(); refresh(); });
  };
  setView(G.view);
}
function updateGpsLive(st) {
  const o = $('#ov'); if (!o || !G || !$('#lctl', o)) return;
  const set = (k, v) => $$(`[data-k="${k}"]`, o).forEach(e => { e.textContent = v; });
  set('d', fmtKm(st.dist || 0));
  set('t', fmtDur(((st.t || 0) - (st.apMs || 0)) / 1000)); // like Strava: the clock stops during auto-pause
  const cp = curPaceFrom(G.pts, st);
  set('p', fmtPace(cp));
  set('a', st.dist > 50 ? fmtPace(st.mv / st.dist) : '--:--');
  set('g', Math.round(st.gain || 0));
  set('c', st.cad > 0 ? st.cad : '–');
  set('gps', st.acc > 0 ? (st.acc <= 15 ? '●●●' : st.acc <= 30 ? '●●○' : '●○○') : '○○○');
  $('#lcue', o).textContent = G.walkRest && !st.paused ? '🚶 ממשיכים בהליכה בגלל הכאב' : st.paused ? 'מושהה' : st.ap ? '⏸ עצירה אוטומטית: הזמן והמרחק עוצרים עד שתמשיך לרוץ' : st.cue ? '🔊 ' + st.cue : '';
  $('#lctl', o).hidden = !!st.paused; $('#lpaused', o).hidden = !st.paused;
  const ph = G.opts.phases || [], p = ph[st.phase];
  // real progress through today's run in the header bar (it used to stay at 0)
  const bar = $('.ov-head .bar i', o);
  if (bar) {
    let pct = 0;
    if (ph.length) {
      const tot = G.tot || (G.tot = ph.reduce((a, x) => a + phaseSecs(x), 0)) || 1;
      let done = ph.slice(0, st.phase).reduce((a, x) => a + phaseSecs(x), 0);
      if (p) done += p.m ? phaseSecs(p) * Math.max(0, 1 - (st.leftM || 0) / p.m) : Math.max(0, (p.s || 0) - (st.left || 0));
      pct = done / tot * 100;
    } else if (G.opts.route) pct = (st.dist || 0) / (G.rlen || (G.rlen = lineLen(G.opts.route))) * 100;
    bar.style.width = Math.min(100, pct).toFixed(1) + '%';
  }
  set('pph', p ? (p.k === 'fast' ? '⚡ ' : p.k === 'run' ? '🏃 ' : '🚶 ') + p.n : ph.length ? '✓ סיימת' : '🛰️ ריצה חופשית');
  set('ppt', p ? (st.leftM != null ? Math.max(0, Math.round(st.leftM)) + ' מ׳' : fmtDur(Math.max(0, st.left || 0))) : fmtDur(((st.t || 0) - (st.apMs || 0)) / 1000));
  paceBand(o, st, ph, cp, set);
  if ($('#lph', o)) {
    if (p) {
      const fast = p.k === 'fast', run = p.k === 'run' || fast;
      $('#lph', o).className = 'phase slim ' + (fast ? 'run fast' : run ? 'run' : phaseCls(p) === 'pre' ? 'walk pre' : 'walk');
      $('#lpn', o).textContent = fast ? '⚡ מהיר' : run ? '🏃 ריצה' : '🚶 הליכה';
      $('#lpd', o).textContent = phaseSub(p);
      $('#lpt', o).textContent = st.leftM != null ? Math.max(0, Math.round(st.leftM)) + ' מ׳' : fmtDur(Math.max(0, st.left || 0));
      const nx = ph[st.phase + 1];
      $('#lpx', o).textContent = `קטע ${st.phase + 1} מתוך ${ph.length} · ` + (nx ? 'הבא: ' + nx.n : 'אחרון');
    } else { $('#lpn', o).textContent = '✓ סיימת'; $('#lpd', o).textContent = ''; $('#lpt', o).textContent = ''; $('#lpx', o).textContent = ''; }
  }
  if (!st.paused && !(st.acc > 0)) { G.noFix = G.noFix || Date.now(); if (Date.now() - G.noFix > 20000) $('#lcue', o).textContent = p && p.m ? '📡 אין GPS: המרחק לא נמדד. אפשר ⏭ לדלג לקטע הבא' : '📡 אין GPS כרגע: הזמן נמדד, המרחק יחזור כשיהיה אות'; } else G.noFix = 0;
  if (Trk.native() && st.voice === false && S.settings.voice !== false && (st.t || 0) > 8000 && !G.voiceWarned && !S.flags.voiceWarned) {
    G.voiceWarned = S.flags.voiceWarned = true; save();
    toast('אין בטלפון קול בעברית, אז ההנחיות יגיעו בצפצוף וברטט. להתקנה: הגדרות ← המרת טקסט לדיבור ← Google ← להוריד עברית.', 7000);
  }
  const last = G.pts[G.pts.length - 1];
  if (last && G.opts.route && !st.paused) { // off the planned route for ~8 s: say so once, then show the distance
    const d = distToRoute([last[1], last[2]], G.opts.route);
    G.offN = d > 40 ? (G.offN || 0) + 1 : d < 25 ? 0 : G.offN || 0;
    if (G.offN === 8) { vib(300); beep(440, 200); }
    if (G.offN >= 8) $('#lcue', o).textContent = '↩ ירדת מהמסלול · ' + Math.round(d) + ' מ׳ ממנו';
  }
  if (G.map && G.view === 'map' && last && (Date.now() - G.lastRender > (G.pts.length > 400 ? 3000 : 1000))) {
    G.lastRender = Date.now();
    const tr = G.pts.map(p => [p[1], p[2]]);
    let j = tr.length - 2; while (j > 0 && hav(tr[j][0], tr[j][1], tr[tr.length - 1][0], tr[tr.length - 1][1]) < 8) j--;
    G.map.setTrack(tr); G.map.setMe(tr[tr.length - 1], j >= 0 && tr.length > 2 ? bearing(tr[j], tr[tr.length - 1]) : null);
  }
}
// v3.57: target pace range for the current piece, on screen and by voice when you drift out of it for ~10 s.
function paceBand(o, st, ph, cp, set) {
  const lp = $('#lpace', o); if (!lp) { set('ppz', ''); return; }
  const pr = (G.pr = G.pr || ph.map(x => phasePace(x)))[st.phase];
  if (G.phI !== st.phase) { G.phI = st.phase; G.phAt = st.t || 0; G.pzN = 0; G.pzZ = 0; G.pS = 0; }
  if (!pr || st.paused) { lp.hidden = true; set('ppz', ''); return; }
  lp.hidden = false;
  if (cp > 0) G.pS = G.pS ? G.pS * 0.75 + cp * 0.25 : cp; else G.pS = 0;
  const settle = ((st.t || 0) - G.phAt) / 1000 < 15, z = !G.pS || settle ? 0 : G.pS < pr[0] ? 1 : G.pS > pr[1] ? -1 : 0;
  const txt = !G.pS || settle ? '⏳ מתייצב…' : z > 0 ? '🐇 מהר מדי · תאט' : z < 0 ? '🐢 לאט מדי · תגביר' : '✓ בקצב';
  $('#lpz', lp).textContent = txt; $('#lpr', lp).textContent = fmtPace(pr[0]) + '–' + fmtPace(pr[1]);
  lp.className = 'lpace ' + (z > 0 ? 'fast' : z < 0 ? 'slow' : G.pS && !settle ? 'ok' : '');
  const lo = pr[0] - 60, hi = pr[1] + 60, X = v => Math.max(0, Math.min(100, (hi - v) / (hi - lo) * 100));
  $('.lpg-z', lp).style.cssText = `left:${X(pr[1])}%;right:${100 - X(pr[0])}%`;
  const m = $('#lpm', lp); m.hidden = !G.pS; if (G.pS) m.style.left = X(G.pS) + '%';
  set('ppz', G.pS && !settle ? txt : '');
  G.pzN = z && z === G.pzZ ? G.pzN + 1 : z ? 1 : 0; G.pzZ = z;
  if (G.pzN === 8 && Date.now() - (G.pzAt || 0) > 40000 && S.settings.paceCues !== false) {
    G.pzAt = Date.now();
    const say = z > 0 ? 'מהר מדי. תאט קצת.' : 'לאט מדי. תגביר קצת.';
    if (Trk.native()) { if (!Android.runPaceNative) { vib(z > 0 ? 500 : 250); beep(z > 0 ? 880 : 440, 250); } } // the new app speaks it itself, even with the screen off
    else if (Trk.eng) Trk.eng.say(say, z > 0 ? [500] : [250, 120, 250]);
  }
}
function askQuitGps() {
  const st = Trk.state();
  modal(`<h2>לעצור את הריצה?</h2><p>${st.dist >= 200 ? `רצת כבר ${fmtKm(st.dist)} ק״מ. אפשר לשמור, וזה נחשב.` : 'עוד כמעט לא נרשם מרחק.'}</p>
    <button class="btn primary" id="cont">ממשיך</button>
    ${st.t > 60000 ? '<button class="btn" id="saveP">סיים ושמור</button>' : ''}
    <button class="btn ghost danger" id="drop">צא בלי לשמור</button>`, m => {
    $('#cont', m).onclick = closeModal;
    if ($('#saveP', m)) $('#saveP', m).onclick = () => { closeModal(); finishGpsRun(true); };
    $('#drop', m).onclick = () => modal(`<h2>למחוק את הריצה?</h2><p>המסלול והמדדים לא יישמרו. אי אפשר לבטל.</p><button class="btn danger" id="y">כן, למחוק</button><button class="btn ghost" id="n">חזרה</button>`, m2 => {
      $('#n', m2).onclick = closeModal;
      $('#y', m2).onclick = () => { closeModal(); Trk.stop(); if (G) clearInterval(G.int); G = null; closeOverlay(); };
    });
  });
}

// ---------- finish ----------
function finishGpsRun(partialAsked) {
  if (!G) return;
  clearInterval(G.int);
  const full = Trk.stop() || { pts: G.pts, dist: 0, mv: 0, t: 0 };
  if (!full.pts || !full.pts.length) full.pts = G.pts;
  full.end = Date.now();
  const opts = G.opts; if (G.map) G.map.destroy(); G = null; window._simRoute = null;
  native('keepScreenOn', false);
  saveRunFlow(full, opts, partialAsked);
}
// v4.18: a run that was recorded but not saved yet is kept until it is saved or deleted, so Back, a call or
// Android closing the app on the finish screen never loses it.
const PENDING_KEY = 'chozer_pending_run';
function clearPendingRun() { localStorage.removeItem(PENDING_KEY); }
function pendingRunPrompt() {
  let p = null; try { p = JSON.parse(localStorage.getItem(PENDING_KEY)); } catch (e) { }
  if (!p || !p.full || !p.full.pts || S.sessions.some(s => s.gps && s.gps.id === p.id)) { clearPendingRun(); return false; }
  modal(`<h2>ריצה שלא נשמרה</h2><p>${fmtKm(p.full.dist || 0)} ק״מ, מיום ${DAYNAMES[new Date(p.full.start || p.at).getDay()]}. נשאר רק לסמן כמה קשה היה.</p>
    <button class="btn primary" id="y">לשמירת הריצה</button><button class="btn ghost danger" id="n">מחק</button>`, m => {
    $('#y', m).onclick = () => { closeModal(); native('runClearRecovered'); saveRunFlow(p.full, p.opts, p.asked, p.id); };
    $('#n', m).onclick = () => { closeModal(); native('runClearRecovered'); clearPendingRun(); S.active = null; save(); };
  });
  return true;
}
// Did most of the planned running happen? Counted from the running parts themselves: the warm-up walk is not running.
function ranEnoughOf(full, opts, moving) {
  const ph = opts.phases || []; if (!ph.length) return true;
  const len = p => p.s || (p.m ? p.m / 2.8 : 0), sum = l => l.reduce((s, p) => s + len(p), 0);
  const run = ph.filter(p => p.k !== 'walk'), marks = full.marks || [];
  if (!run.length || !marks.length) return moving >= sum(ph) * 0.6; // a walk, or a recording that broke off
  let secs = 0;
  marks.forEach((mk, i) => { const p = ph[mk[0]], nx = marks[i + 1]; if (p && p.k !== 'walk') secs += ((nx ? nx[1] : full.t || 0) - mk[1]) / 1000; });
  return secs >= sum(run) * 0.6;
}
function saveRunFlow(full, opts, partialAsked, keepId) {
  const id = keepId || 'r' + Date.now();
  if (!keepId) try { localStorage.setItem(PENDING_KEY, JSON.stringify({ id, at: Date.now(), full, opts: Object.assign({}, opts, { fallback: undefined }), asked: !!partialAsked })); } catch (e) { }
  finHold = 'run';
  const st = runStats(full, { id });
  // time trial result from the phase marks
  let tt = null;
  if (opts.tt) {
    const ph = opts.phases || [], idx = ph.findIndex(p => p.tt), mark = (full.marks || []).find(m => m[0] === idx);
    if (mark) { const t = ttTime(full.pts, mark, opts.tt); if (t) tt = { dist: opts.tt, time: Math.round(t * 10) / 10 }; }
    if (!tt && st.best[opts.tt]) tt = { dist: opts.tt, time: st.best[opts.tt] };
  }
  // v3.57: start and end clock time, and the easy pace measured in the easy run pieces (sets the next target pace)
  const t0 = full.start || Date.now(), t1 = full.end || (st.elapsed ? t0 + st.elapsed * 1000 : Date.now());
  let epT = 0, epD = 0;
  (full.marks || []).forEach((mk, i, all) => {
    const p = (opts.phases || [])[mk[0]], nx = all[i + 1] || [0, full.t || 0, full.dist || 0];
    if (p && p.k === 'run' && !/טמפו/.test(p.n || '') && nx[2] > mk[2]) { epT += (nx[1] - mk[1]) / 1000; epD += nx[2] - mk[2]; }
  });
  const ep = epD >= 300 ? Math.round(epT / epD * 1000) : 0;
  const ranEnough = ranEnoughOf(full, opts, st.moving) || (opts.tt && tt);
  // A guided run counts in full when most of the planned running happened (stopping early or skipping makes it partial).
  const partial = !ranEnough;
  let rpe = 5, pain = !!opts.painDone, title = opts.title;
  // Achievements first (what the run proved), then the one question, then the optional extras.
  const medals = medalsFor(st.best), prevRuns = S.sessions.filter(s => s.gps), notes = [];
  if (prevRuns.length) {
    const prs = BEST_DISTS.filter(([D]) => medals[D] === 1).map(([, n]) => n);
    if (prs.length) notes.push(`🏆 שיא אישי: ${prs.length > 2 ? `${prs[prs.length - 1]} ועוד ${prs.length - 1} מרחקים` : prs.join(', ')}`);
    if (st.dist > 500 && st.dist > Math.max(...prevRuns.map(s => s.gps.dist))) notes.push('📏 הריצה הארוכה ביותר שלך');
    const last = prevRuns[prevRuns.length - 1].gps;
    if (st.dist > 800 && st.pace > 0 && last.pace > 0 && last.pace - st.pace >= 5) notes.push(`⚡ מהר ב-${Math.round(last.pace - st.pace)} שניות לק״מ מהריצה הקודמת`);
  }
  finishFx(!partial || !!tt || notes.length > 0);
  const o = overlay();
  const spl = (st.splits || []).filter(x => isFinite(x.pace) && x.len >= 300), spMax = Math.max(...spl.map(x => x.pace), 1), spMin = Math.min(...spl.map(x => x.pace), spMax);
  o.innerHTML = `<div class="ov-body finrun" style="padding-top:12px">
    ${full.pts && full.pts.length > 1 ? '<div class="fin-map" id="fmap"></div>' : ''}
    <div class="center"><div class="fin-ico">${tt || notes.length ? '🏆' : '🏃'}</div><h1>${tt ? `${tt.dist} מ׳ ב-${fmtDur(tt.time)}` : partial ? 'ריצה חלקית' : 'סיימת ריצה!'}</h1>
      <p class="small muted">🕐 התחלת ב-<b>${hhmm(t0)}</b> · סיימת ב-<b>${hhmm(t1)}</b></p>
      ${partial ? '<p>פחות מהמתוכנן, אז זה נשמר כחלקי. עדיין נחשב לרצף.</p>' : ''}</div>
    <div class="stats s3 mt"><div class="stat"><b data-count="${fmtKm(st.dist)}">0</b><span>ק״מ</span></div><div class="stat"><b data-count="${fmtDur(st.moving)}">0:00</b><span>זמן תנועה</span></div><div class="stat"><b data-count="${fmtPace(st.pace)}">0:00</b><span>קצב /ק״מ</span></div></div>
    ${notes.length ? `<div class="card gain mt"><ul class="cues">${notes.map(n => `<li>${n}</li>`).join('')}</ul></div>` : ''}
    ${spl.length > 1 ? `<div class="card mt"><h2 class="as-h3">ק״מ אחר ק״מ</h2><div class="kmbars">${spl.map((x, i) => `<div class="kb${x.pace === spMin ? ' best' : ''}" style="--w:${(30 + 70 * (spMax - x.pace) / ((spMax - spMin) || 1)).toFixed(0)}%;--d:${400 + i * 90}ms"><span>${x.len < 1000 ? partKm(x.len) : x.k}</span><i></i><b>${fmtPace(x.pace)}${x.pace === spMin ? ' ⚡' : ''}</b></div>`).join('')}</div></div>` : ''}
    <label class="f">כמה קשה היה? (קובע את הריצה הבאה)</label>
    <div class="rpe"><input type="range" min="1" max="10" value="5" id="rpe"><div class="row sp small muted"><span>קל</span><span id="rpev">5 · בינוני</span><span>מקסימלי</span></div></div>
    <button class="chip${pain ? ' on' : ''}" id="pain">🩹 היה כאב (גב / ברך / כתף / כף רגל)</button>
    <button class="btn primary mt" id="sv">שמור ריצה ✓</button>
    <details class="more"><summary>שם לריצה / מחיקה</summary>
      <input id="rt" value="${esc(title)}" aria-label="שם לריצה">
      <button class="btn ghost danger mt" id="dr">מחק בלי לשמור</button></details></div>`;
  if ($('#fmap', o)) {
    const tr = full.pts.map(p => [p[1], p[2]]), m = new RunMap($('#fmap', o), { controls: false });
    m.setTrack(tr, paceColors(full.pts)); m.fit(tr);
    setTimeout(() => m.animateTrack(1800), 150);
  }
  countUp(o, 1100);
  const RPE_W = ['', 'קל מאוד', 'קל', 'קל', 'בינוני', 'בינוני', 'קצת קשה', 'קשה', 'קשה מאוד', 'קשה מאוד', 'מקסימלי'];
  $('#rpe').oninput = e => { rpe = +e.target.value; $('#rpev').textContent = rpe + ' · ' + RPE_W[rpe]; };
  $('#pain').onclick = e => { pain = !pain; e.target.classList.toggle('on', pain); };
  $('#dr').onclick = () => modal(`<h2>למחוק את הריצה?</h2><p>אי אפשר לבטל.</p><button class="btn danger" id="y">כן, למחוק</button><button class="btn ghost" id="n">חזרה</button>`, m => {
    $('#n', m).onclick = closeModal; $('#y', m).onclick = () => { closeModal(); clearPendingRun(); closeOverlay(); };
  });
  let saved = false;
  $('#sv').onclick = () => {
    if (saved) return; saved = true;
    title = $('#rt').value.trim() || opts.title;
    const rating = pain ? 'pain' : rpe <= 3 ? 'easy' : rpe <= 6 ? 'ok' : 'hard';
    saveTrack(id, full.pts);
    const gps = Object.assign({ id, title, kind: opts.kind, walk: opts.walkOnly || ((opts.phases || []).length > 0 && opts.phases.every(p => p.k === 'walk')) || undefined, rpe, load: Math.round(rpe * st.moving / 60), medals, tt, start: t0, end: t1, ep: ep || undefined }, st);
    finishRunSession({ partial, rating, gps, opts });
  };
}
// Strava-style medals: 1st/2nd/3rd best ever at each distance.
function medalsFor(best) {
  const out = {};
  Object.entries(best).forEach(([D, t]) => {
    const prev = S.sessions.map(s => s.gps && s.gps.best && s.gps.best[D]).filter(Boolean).sort((a, b) => a - b);
    const rank = prev.filter(x => x < t).length + 1;
    if (rank <= 3) out[D] = rank;
  });
  return out;
}
function recoverRunPrompt() {
  if (!Trk.native() || !Android.runRecovered) return false;
  let full = null; try { full = JSON.parse(Android.runRecovered()); } catch (e) { }
  if (!full || !full.pts || full.pts.length < 5) { if (full) native('runClearRecovered'); return false; }
  const a = S.active && S.active.type === 'g' ? S.active.opts : { kind: 'free', title: 'ריצה', phases: [] };
  modal(`<h2>ריצה שנקטעה</h2><p>הטלפון סגר את האפליקציה באמצע ריצה. נשמרו ${fmtKm(full.dist || 0)} ק״מ. לשמור אותם?</p>
    <button class="btn primary" id="y">שמור את הריצה</button><button class="btn ghost danger" id="n">מחק</button>`, m => {
    $('#y', m).onclick = () => { closeModal(); native('runClearRecovered'); saveRunFlow(full, a, true); };
    $('#n', m).onclick = () => { closeModal(); native('runClearRecovered'); S.active = null; save(); };
  });
  return true;
}

// ---------- activity page ----------
function runDetail(idx) {
  const s = S.sessions[idx]; if (!s || !s.gps) return;
  const g = s.gps, pts = getTrack(g.id) || [];
  const o = overlay();
  const medal = r => r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : '';
  const zt = g.zones ? g.zones.reduce((a, b) => a + b, 0) : 0;
  const prs = Object.values(g.medals || {}).filter(r => r === 1).length;
  const sp = (g.splits || []).map(x => x.pace).filter(isFinite), maxSplit = Math.max(...sp, 1), minSplit = Math.min(...sp, maxSplit);
  const sw = p => 35 + 65 * (maxSplit - p) / ((maxSplit - minSplit) || 1);
  const fastest = sp.length ? Math.min(...sp) : null;
  o.innerHTML = `<div class="ov-head"><button class="x" id="back" aria-label="חזרה">✕</button><div class="grow"><b>${esc(g.title || 'ריצה')}</b><div class="small muted">${s.date.split('-').reverse().join('/')} · ${g.start ? `<bdi dir="ltr">${hhmm(g.start)}–${hhmm(g.end || g.start + (g.elapsed || g.moving || 0) * 1000)}</bdi>` : ''}</div></div></div>
  <div class="ov-body act">
    ${pts.length > 1 ? '<div class="dmap" id="dmap"></div>' : routeSvg(pts, { h: 240 })}
    <div class="asum">
      <div><span>מרחק</span><b>${fmtKm(g.dist)}</b><small>ק״מ</small></div>
      <div><span>קצב</span><b>${fmtPace(g.pace)}</b><small>/ק״מ</small></div>
      <div><span>זמן</span><b>${fmtDur(g.moving)}</b><small>בתנועה</small></div>
    </div>
    ${g.tt ? `<div class="banner good center">מבחן ${g.tt.dist} מ׳: <b>${fmtDur(g.tt.time)}</b></div>` : ''}
    ${prs ? `<div class="banner good center">🏆 ${prs === 1 ? 'שיא אישי חדש' : prs + ' שיאים אישיים חדשים'}!</div>` : ''}
    <div class="card"><h3>פרטים</h3><div class="agrid">
      <div><span>טיפוס</span><b>${g.gain} <small>מ׳</small></b></div>
      <div><span>קצב מתוקן שיפוע (GAP)</span><b>${fmtPace(g.gap)}</b></div>
      ${g.start ? `<div><span>שעת התחלה</span><b>${hhmm(g.start)}</b></div><div><span>שעת סיום</span><b>${hhmm(g.end || g.start + (g.elapsed || g.moving || 0) * 1000)}</b></div>` : ''}
      <div><span>זמן כולל</span><b>${fmtDur(g.elapsed)}</b></div>
      ${g.ep ? `<div><span>קצב בקטעי הריצה הקלה</span><b>${fmtPace(g.ep)}</b></div>` : ''}
      <div><span>קלוריות (הערכה)</span><b>${g.cal}</b></div>
      <div><span>קדנס ממוצע</span><b>${g.cad ? g.cad + ' <small>צעדים/דק׳</small>' : '–'}</b></div>
      ${g.maxCad ? `<div><span>קדנס מקסימלי</span><b>${g.maxCad}</b></div>` : ''}
      <div><span>מאמץ נתפס</span><b>${g.rpe}/10</b></div>
      <div><span>עומס אימון</span><b>${g.load}</b></div>
      ${g.hi != null ? `<div><span>גובה מקס׳ / מינ׳</span><b>${g.hi} / ${g.lo} <small>מ׳</small></b></div>` : ''}
    </div>
    <div class="small muted">צבע המסלול במפה: <span style="color:#b6f23c">ירוק: מהיר מהממוצע</span> · <span style="color:#49b6ff">כחול: איטי</span></div></div>
    ${g.splits && g.splits.length ? `<div class="card"><h3>ספליטים</h3><table class="splits"><tr><th>ק״מ</th><th>קצב</th><th></th><th>GAP</th><th>גובה</th></tr>${g.splits.map(x => `<tr${x.pace === fastest && g.splits.length > 1 ? ' class="best"' : ''}><td>${x.len < 1000 ? (x.len / 1000).toFixed(2) : x.k}</td><td><b>${fmtPace(x.pace)}</b></td><td class="sbar"><i style="width:${sw(x.pace).toFixed(0)}%"></i></td><td>${fmtPace(x.gap)}</td><td><bdi dir="ltr">${x.dAlt == null ? '' : (x.dAlt > 0 ? '+' : '') + x.dAlt}</bdi></td></tr>`).join('')}</table></div>` : ''}
    ${pts.length > 5 ? `<div class="card"><h3>קצב וגובה</h3>${paceElevSvg(pts)}</div>` : ''}
    ${Object.keys(g.best || {}).length ? `<div class="card"><h3>מאמצים מיטביים</h3><ul class="effort">${BEST_DISTS.filter(([D]) => g.best[D]).map(([D, n]) => `<li><span>${medal((g.medals || {})[D])} ${n}</span><b>${fmtDur(g.best[D])}</b></li>`).join('')}</ul></div>` : ''}
    ${g.laps && g.laps.length ? `<div class="card"><h3>הקפות</h3><table class="splits"><tr><th>#</th><th>מרחק</th><th>זמן</th><th>קצב</th></tr>${g.laps.map((l, i) => `<tr><td>${i + 1}</td><td>${fmtKm(l.d)}</td><td>${fmtDur(l.t)}</td><td>${fmtPace(l.d > 0 ? l.t / l.d * 1000 : 0)}</td></tr>`).join('')}</table></div>` : ''}
    ${zt > 60 ? `<div class="card"><h3>אזורי קצב</h3><p class="small">לפי קצב הסף המשוער שלך (${fmtPace(1000 / g.thr)} /ק״מ), שמחושב מהריצות האחרונות.</p>${g.zones.map((z, i) => `<div class="zone"><span>${ZONES[i][0]} ${ZONES[i][1]}</span><div class="zbar"><i style="width:${z / zt * 100}%;background:${ZONES[i][2]}"></i></div><span class="small">${Math.round(z / zt * 100)}%</span></div>`).join('')}</div>` : ''}
    <p class="small">קלוריות לפי משוואות ACSM לפי משקל ${S.profile.weight || 60} ק״ג (אפשר לשנות בהגדרות). GAP לפי מודל העלות האנרגטית של Minetti.</p>
    <button class="btn sub danger mt" id="del">מחק ריצה</button>
  </div>`;
  if ($('#dmap', o)) { const tr = pts.map(p => [p[1], p[2]]), dm = new RunMap($('#dmap', o)); dm.setTrack(tr, paceColors(pts)); dm.fit(tr); setTimeout(() => dm.animateTrack(1200), 150); }
  $('#back', o).onclick = closeOverlay;
  $('#del', o).onclick = () => modal(`<h2>למחוק את הריצה?</h2><p>היא תימחק מההיסטוריה, מהשיאים ומהרצף. אי אפשר לבטל.</p><button class="btn danger" id="y">כן, למחוק</button><button class="btn ghost" id="n">ביטול</button>`, m => {
    $('#n', m).onclick = closeModal;
    $('#y', m).onclick = () => {
      S.sessions.splice(idx, 1); deleteTrack(g.id);
      if (g.tt) S.runTests = (S.runTests || []).filter(t => t.id !== g.id);
      save(); syncReminder(); closeModal(); $('#ov').remove(); render(); toast('הריצה נמחקה');
    };
  });
}

// ---------- stats page (Strava "You" tab) ----------
const RPE_OF = { easy: 3, ok: 5, hard: 7, pain: 5 };
function sessionLoad(s) { if (s.gps) return s.gps.load || 0; if (s.type === 'test') return Math.round((s.mins || 10) * 7); return Math.round((s.mins || 0) * (RPE_OF[s.rating] || 5)); }
function fitnessSeries(days) {
  const load = {}; S.sessions.forEach(s => { load[s.date] = (load[s.date] || 0) + sessionLoad(s); });
  if (!S.sessions.length) return [];
  const first = parseDk(S.sessions[0].date), n = daysBetween(first, new Date());
  let ctl = 0, atl = 0; const out = [];
  for (let i = 0; i <= n; i++) {
    const k = dk(addDays(first, i)), L = load[k] || 0;
    ctl += (L - ctl) / 42; atl += (L - atl) / 7;
    out.push({ k, ctl, atl, tsb: ctl - atl });
  }
  return out.slice(-days);
}
// Fitness chart: date labels, a labelled zero line and today's values at the right end, so it reads
// without knowing the model (fitness = 42-day load, fatigue = 7-day load, form = fitness - fatigue).
function fitnessSvg(ser) {
  if (ser.length < 7) return '<p class="small">הגרף יופיע אחרי שבוע של אימונים.</p>';
  const W = 320, H = 160, pl = 8, pr = 44, pt = 10, pb = 22, max = Math.max(10, ...ser.map(x => Math.max(x.ctl, x.atl))), min = Math.min(0, ...ser.map(x => x.tsb));
  const x = i => pl + i * (W - pl - pr) / (ser.length - 1), y = v => H - pb - (v - min) / ((max - min) || 1) * (H - pt - pb);
  const line = (k, c, w) => `<polyline fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" points="${ser.map((s, i) => x(i).toFixed(1) + ',' + y(s[k]).toFixed(1)).join(' ')}"/>`;
  const last = ser[ser.length - 1], n = ser.length - 1;
  // today's labels on the right, pushed apart so they never overlap
  const tags = [['ctl', '#49b6ff'], ['atl', '#ff9a3c'], ['tsb', '#ffd23c']].map(([k, c]) => ({ k, c, v: last[k], yy: y(last[k]) })).sort((p, q) => p.yy - q.yy);
  for (let i = 1; i < tags.length; i++) if (tags[i].yy - tags[i - 1].yy < 11) tags[i].yy = tags[i - 1].yy + 11;
  const dl = k => k.slice(8, 10) + '/' + k.slice(5, 7);
  const dates = [0, Math.round(n / 2)].map(i => `<text x="${x(i).toFixed(1)}" y="${H - 6}" font-size="9" fill="#9aa4b2" text-anchor="${i ? 'middle' : 'start'}">${dl(ser[i].k)}</text>`).join('') + `<text x="${x(n).toFixed(1)}" y="${H - 6}" font-size="9" fill="#9aa4b2" text-anchor="middle">היום</text>`;
  return `<div style="direction:ltr"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="כושר, עייפות ורעננות ב-${ser.length} הימים האחרונים">
    <line x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" stroke="#3a4453" stroke-dasharray="3 3"/><text x="${pl + 2}" y="${y(0) - 3}" font-size="8" fill="#6f7a89">0</text>
    ${line('tsb', '#ffd23c', 1.5)}${line('atl', '#ff9a3c', 1.5)}${line('ctl', '#49b6ff', 3)}
    ${tags.map(t => `<circle cx="${x(n).toFixed(1)}" cy="${y(t.v).toFixed(1)}" r="3" fill="${t.c}"/><text x="${W - pr + 6}" y="${(t.yy + 3).toFixed(1)}" font-size="10" font-weight="700" fill="${t.c}">${Math.round(t.v)}</text>`).join('')}
    ${dates}</svg></div>`;
}
// What the chart says today, in words. Form as % of fitness (the usual reading of this model:
// above +5% fresh, 0 to -10% balanced, -10 to -30% building, below -30% too much).
function fitnessVerdict(ser) {
  const last = ser[ser.length - 1]; if (!last || ser.length < 7) return '';
  const f = last.ctl > 1 ? Math.round(last.tsb / last.ctl * 100) : 0;
  const ago = ser.length >= 70 ? ser[ser.length - 29] : null, trend = ago && ago.ctl > 1 ? Math.round((last.ctl - ago.ctl) / ago.ctl * 100) : null;
  // the first 6 weeks fitness is still climbing from zero, so fatigue is always above it: no verdict yet
  const st = ser.length < 42 ? ['🌱 בונה בסיס', 'בשבועות הראשונים הכושר עוד מתחיל מאפס, ולכן העייפות תמיד גבוהה ממנו והרעננות מתחת ל-0. זה לא אומר שאתה עייף מדי. אחרי 6 שבועות של אימונים הקריאה תהיה מדויקת.']
    : f > 5 ? ['😌 רענן', 'התאמנת פחות לאחרונה, והגוף נח. יום טוב למבחן או לאימון קשה. אם זה נמשך שבועות, הכושר יתחיל לרדת.']
    : f >= -10 ? ['⚖️ מאוזן', 'העומס של השבוע דומה לרגיל שלך. ממשיכים ככה.']
    : f >= -30 ? ['💪 בונה כושר', 'השבוע עבדת יותר מהרגיל, אז אתה קצת עייף. זה המצב שבו הכושר עולה. תקין לגמרי.']
    : ['⚠️ עומס גבוה', 'השבוע היה הרבה יותר קשה מהרגיל שלך. כדאי יום או יומיים קלים, ושינה טובה.'];
  return `<div class="card hero mt" style="margin-bottom:0"><div class="small muted">מה זה אומר עליך היום</div><h3 style="margin:4px 0">${st[0]}</h3><p class="small" style="margin:0">${st[1]}${trend != null ? ` הכושר ${trend > 0 ? 'עלה' : trend < 0 ? 'ירד' : 'לא השתנה'}${trend ? ' ב-' + Math.abs(trend) + '%' : ''} בחודש האחרון.` : ''}</p></div>`;
}
function weekKey(d) { return dk(addDays(d, -d.getDay())); }
// 12-week distance chart: a line with a dot per week, this week highlighted, km scale on the side.
function weeksSvg(weeks) {
  const W = 320, H = 150, pl = 30, pr = 10, pt = 14, pb = 22;
  const max = Math.max(1, ...weeks.map(w => w.d / 1000)), top = Math.max(2, Math.ceil(max / 2) * 2);
  const x = i => pl + i * (W - pl - pr) / (weeks.length - 1), y = km => H - pb - km / top * (H - pt - pb);
  const pts = weeks.map((w, i) => [x(i), y(w.d / 1000)]);
  const line = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const area = `M${pts[0][0].toFixed(1)},${H - pb} L${line.replace(/ /g, ' L')} L${pts[pts.length - 1][0].toFixed(1)},${H - pb} Z`;
  const grid = [0, top / 2, top].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#2a313d"/><text x="${pl - 5}" y="${(y(v) + 3).toFixed(1)}" font-size="9" fill="#9aa4b2" text-anchor="end">${v}</text>`).join('');
  const lbl = weeks.map((w, i) => i % 4 === 3 || i === 0 ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" font-size="9" fill="#9aa4b2" text-anchor="${i === weeks.length - 1 ? 'end' : 'middle'}">${w.k.slice(8, 10)}/${w.k.slice(5, 7)}</text>` : '').join('');
  const last = pts[pts.length - 1];
  return `<div style="direction:ltr"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="מרחק שבועי ב-12 השבועות האחרונים">${grid}
    <path d="${area}" fill="#b6f23c" opacity=".12"/><polyline points="${line}" fill="none" stroke="#b6f23c" stroke-width="2.5" stroke-linejoin="round"/>
    ${pts.slice(0, -1).map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="#0e1116" stroke="#b6f23c" stroke-width="2"/>`).join('')}
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="5.5" fill="#b6f23c" stroke="#0e1116" stroke-width="2"/>${lbl}
    <text x="${W - pr}" y="9" font-size="9" fill="#9aa4b2" text-anchor="end">ק״מ לשבוע</text></svg></div>`;
}
// Progress page, laid out like a running app's "You" tab: this week and the 12-week chart first,
// then personal bests at every distance, fitness, and the year.
function runStatsPage() {
  const runs = S.sessions.filter(s => s.gps);
  const now = new Date(), wk = weekKey(now), yr = String(now.getFullYear());
  const sum = arr => ({ n: arr.length, d: arr.reduce((a, s) => a + s.gps.dist, 0), t: arr.reduce((a, s) => a + s.gps.moving, 0), g: arr.reduce((a, s) => a + s.gps.gain, 0) });
  const thisW = sum(runs.filter(s => weekKey(parseDk(s.date)) === wk)), year = sum(runs.filter(s => s.date.startsWith(yr))), all = sum(runs);
  const weeks = Array.from({ length: 12 }, (_, i) => { const k = dk(addDays(parseDk(wk), -7 * (11 - i))); return { k, d: runs.filter(s => weekKey(parseDk(s.date)) === k).reduce((a, s) => a + s.gps.dist, 0) }; });
  const avgW = weeks.slice(0, 11).reduce((a, w) => a + w.d, 0) / 11;
  const recs = BEST_DISTS.map(([D, n]) => { const list = runs.filter(s => s.gps.best && s.gps.best[D]).map(s => ({ t: s.gps.best[D], date: s.date, idx: S.sessions.indexOf(s) })).sort((a, b) => a.t - b.t); return { D, n, best: list[0] }; });
  const longest = runs.reduce((m, s) => !m || s.gps.dist > m.gps.dist ? s : m, null);
  const ser = fitnessSeries(90), last = ser[ser.length - 1];
  const o = overlay();
  o.innerHTML = `<div class="ov-head"><button class="x" id="back" aria-label="חזרה">✕</button><div class="grow"><b>התקדמות בריצה</b></div></div>
  <div class="ov-body">
    <div class="card"><div class="row sp"><h3>השבוע</h3><span class="small muted">ממוצע 11 שבועות: ${fmtKm(avgW)} ק״מ</span></div>
      <div class="asum"><div><span>מרחק</span><b>${fmtKm(thisW.d)}</b><small>ק״מ</small></div><div><span>זמן</span><b>${fmtDur(thisW.t)}</b><small>בתנועה</small></div><div><span>טיפוס</span><b>${thisW.g}</b><small>מ׳</small></div></div>
      ${weeksSvg(weeks)}<p class="small center">${thisW.n === 1 ? 'ריצה אחת השבוע' : thisW.n + ' ריצות השבוע'} · 12 השבועות האחרונים</p></div>
    <div class="card"><h3>שיאים אישיים</h3><ul class="effort prs">${recs.map(r => r.best
      ? `<li data-idx="${r.best.idx}"><span>${r.n}</span><span class="small muted">${r.best.date.split('-').reverse().join('/')}</span><b>${fmtDur(r.best.t)}</b></li>`
      : `<li class="none"><span>${r.n}</span><span></span><b>—</b></li>`).join('')}</ul>
      ${longest ? `<p class="small mt">הריצה הארוכה ביותר: <b>${fmtKm(longest.gps.dist)} ק״מ</b> (${longest.date.split('-').reverse().join('/')})</p>` : '<p class="small mt">השיאים יתמלאו מהריצות עם GPS. כל ריצה נבדקת על כל המרחקים.</p>'}</div>
    <div class="card"><h3>כושר, עייפות ורעננות</h3>${fitnessSvg(ser)}
      <div class="row small mt wrapit" style="gap:12px"><span style="color:#49b6ff">● כושר</span><span style="color:#ff9a3c">● עייפות</span><span style="color:#ffd23c">● רעננות</span></div>
      ${fitnessVerdict(ser)}
      <details class="more mt"><summary>איך קוראים את הגרף</summary>
        <ul class="notes small">
          <li><b style="color:#49b6ff">כושר (הקו העבה):</b> כמה התאמנת ב-6 השבועות האחרונים. עולה לאט ויורד לאט. הוא הקו שרוצים לראות עולה לאורך חודשים.</li>
          <li><b style="color:#ff9a3c">עייפות:</b> כמה התאמנת בשבוע האחרון. קופצת מהר אחרי שבוע קשה, ויורדת מהר אחרי כמה ימי מנוחה.</li>
          <li><b style="color:#ffd23c">רעננות:</b> כושר פחות עייפות. מתחת לקו ה-0 = אתה עייף מהרגיל (ככה בונים כושר). מעל ה-0 = אתה נח ורענן (טוב לפני מבחן).</li>
          <li><b>איך נראה טוב:</b> הקו הכחול עולה בהדרגה, והצהוב מתחת ל-0 רוב הזמן, אבל לא עמוק מדי. לפני מבחן 2000: כמה ימים קלים, והצהוב עולה.</li>
          <li>המספרים הם נקודות עומס: דקות אימון × כמה קשה היה (לפי הדירוג בסוף כל אימון). הם להשוואה לעצמך, לא יחידה אמיתית.</li>
        </ul></details></div>
    <div class="card"><h3>השנה</h3><div class="stats"><div class="stat"><b>${(year.d / 1000).toFixed(1)}</b><span>ק״מ</span></div><div class="stat"><b>${Math.round(year.t / 3600)}</b><span>שעות</span></div><div class="stat"><b>${year.g}</b><span>טיפוס</span></div><div class="stat"><b>${year.n}</b><span>ריצות</span></div></div>
      <p class="small mt">מאז ההתחלה: ${(all.d / 1000).toFixed(1)} ק״מ ב-${all.n} ריצות.</p></div>
  </div>`;
  $('#back', o).onclick = closeOverlay;
  $$('.effort li[data-idx]', o).forEach(li => li.onclick = () => runDetail(+li.dataset.idx));
}


// v3.57: the app calls this when Android shrinks it to a floating window (picture-in-picture) during a run.
window.onPip = on => document.body.classList.toggle('pip', !!on);
