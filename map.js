'use strict';
// ---------- street map, ready-made routes, and small animation helpers ----------
// The map is a small slippy map written for this app: OpenStreetMap raster tiles (darkened with a
// CSS filter to match the app) under an SVG layer with the planned route, the run so far and your position.
// Tiles the WebView already loaded stay in its HTTP cache, so a familiar area keeps working offline.
// Routes come from the public OSRM foot router (routing.openstreetmap.de): a loop through two
// waypoints, or out-and-back, resized until the length is within ~8% of today's run.

const TILE_URL = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const ROUTER = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/';
const TS = 256;
const lon2x = (lon, z) => (lon + 180) / 360 * TS * 2 ** z;
const lat2y = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TS * 2 ** z; };
const x2lon = (x, z) => x / (TS * 2 ** z) * 360 - 180;
const y2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / (TS * 2 ** z); return 180 / Math.PI * Math.atan(Math.sinh(n)); };

class RunMap {
  constructor(el, o = {}) {
    this.el = el; this.z = o.zoom || 16; this.center = o.center || [32.08, 34.78]; this.follow = o.follow !== false;
    this.route = null; this.track = []; this.me = null; this.colors = null; this.kms = [];
    el.classList.add('rmap');
    el.innerHTML = `<div class="rm-tiles"></div><svg class="rm-svg"></svg>
      <div class="rm-ctl">${o.controls === false ? '' : '<button data-z="1" aria-label="התקרבות">' + ic('plus') + '</button><button data-z="-1" aria-label="התרחקות">' + ic('minus') + '</button><button data-f aria-label="מרכז עליי">' + ic('gps') + '</button>'}</div>
      <div class="rm-attr">© OpenStreetMap</div>`;
    this.tl = el.querySelector('.rm-tiles'); this.svg = el.querySelector('.rm-svg'); this.imgs = new Map();
    el.querySelectorAll('[data-z]').forEach(b => b.onclick = e => { e.stopPropagation(); this.zoomBy(+b.dataset.z); });
    const f = el.querySelector('[data-f]'); if (f) f.onclick = e => { e.stopPropagation(); this.follow = true; if (this.me) this.center = this.me.slice(); this.draw(); };
    this.wire();
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(el);
    this.draw();
  }
  wire() {
    const pts = new Map(); let last = null, pinch = null, tap = 0;
    this.el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; this.el.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
      last = [e.clientX, e.clientY];
      if (Date.now() - tap < 300) this.zoomBy(1); tap = Date.now(); });
    this.el.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d / pinch > 1.6) { this.zoomBy(1); pinch = d; } else if (d / pinch < 0.62) { this.zoomBy(-1); pinch = d; } return; }
      const dx = e.clientX - last[0], dy = e.clientY - last[1]; last = [e.clientX, e.clientY];
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      this.follow = false;
      const cx = lon2x(this.center[1], this.z) - dx, cy = lat2y(this.center[0], this.z) - dy;
      this.center = [y2lat(cy, this.z), x2lon(cx, this.z)]; this.draw();
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    this.el.addEventListener('pointerup', up); this.el.addEventListener('pointercancel', up);
  }
  zoomBy(d) { this.z = Math.max(12, Math.min(18, this.z + d)); this.draw(); }
  // fit a list of [lat, lon] into view
  fit(list, pad = 30) {
    if (!list || list.length < 2) { if (list && list[0]) this.center = list[0].slice(); this.draw(); return; }
    const la = list.map(p => p[0]), lo = list.map(p => p[1]);
    const box = [Math.min(...la), Math.min(...lo), Math.max(...la), Math.max(...lo)];
    const w = this.el.clientWidth || 320, h = this.el.clientHeight || 260;
    let z = 18;
    while (z > 12 && (lon2x(box[3], z) - lon2x(box[1], z) > w - 2 * pad || lat2y(box[0], z) - lat2y(box[2], z) > h - 2 * pad)) z--;
    this.z = z; this.center = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]; this.follow = false; this.draw();
  }
  // segs: [{a, b, k}] metres along the route, coloured by what you do there (walk / warm-up / run / fast)
  setRoute(r, segs) {
    this.route = r && r.length ? r : null; this.kms = this.route ? kmMarks(this.route) : [];
    this.segs = this.route && segs ? segs.map(g => ({ k: g.k, pts: sliceLine(this.route, g.a, g.b) })).filter(g => g.pts.length > 1) : null;
    this.draw();
  }
  setTrack(t, colors) { this.track = t || []; this.colors = colors || null; this.draw(); }
  setMe(p, hdg) { this.me = p; this.hdg = hdg == null ? null : hdg; if (this.follow && p) this.center = p.slice(); this.draw(); }
  draw() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.paint(); });
  }
  paint() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    const z = this.z, cx = lon2x(this.center[1], z), cy = lat2y(this.center[0], z), ox = cx - w / 2, oy = cy - h / 2;
    const n = 2 ** z, need = new Set();
    for (let tx = Math.floor(ox / TS); tx <= Math.floor((ox + w) / TS); tx++) for (let ty = Math.floor(oy / TS); ty <= Math.floor((oy + h) / TS); ty++) {
      if (ty < 0 || ty >= n) continue;
      const key = `${z}/${tx}/${ty}`; need.add(key);
      let im = this.imgs.get(key);
      if (!im) { im = new Image(); im.className = 'rm-t'; im.draggable = false; im.onload = () => im.classList.add('in');
        // no network right now: ask for this tile again in 15 s, so the map fills in when the signal is back
        im.onerror = () => { setTimeout(() => { if (this.imgs.get(key) !== im) return; im.remove(); this.imgs.delete(key); if (this.el.isConnected) this.draw(); }, 15000); };
        im.src = TILE_URL(z, ((tx % n) + n) % n, ty); this.tl.appendChild(im); this.imgs.set(key, im); }
      im.style.transform = `translate(${Math.round(tx * TS - ox)}px,${Math.round(ty * TS - oy)}px)`;
    }
    this.imgs.forEach((im, k) => { if (!need.has(k)) { im.remove(); this.imgs.delete(k); } });
    const P = p => [(lon2x(p[1], z) - ox).toFixed(1), (lat2y(p[0], z) - oy).toFixed(1)];
    const line = (list, cls, extra = '') => list.length > 1 ? `<polyline class="${cls}" ${extra} points="${list.map(p => P(p).join(',')).join(' ')}"/>` : '';
    let s = '';
    if (this.route) {
      s += line(this.route, 'rm-route-bg');
      if (this.segs) s += this.segs.map(g => line(g.pts, 'rm-seg', `stroke="${SEG_COLOR[g.k] || '#fff'}"`)).join('');
      else s += line(this.route, 'rm-route');
      // direction chevrons every ~70 px along the route, so you know which way to go
      const sp = this.route.map(p => P(p).map(Number));
      let acc = 35;
      for (let i = 1; i < sp.length; i++) {
        const dx = sp[i][0] - sp[i - 1][0], dy = sp[i][1] - sp[i - 1][1], L = Math.hypot(dx, dy);
        while (acc <= L) {
          const f = acc / L, x = sp[i - 1][0] + dx * f, y = sp[i - 1][1] + dy * f;
          if (x > -10 && y > -10 && x < w + 10 && y < h + 10) s += `<path class="rm-arrow" d="M-4,-4.5 L3.5,0 L-4,4.5" transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(0)})"/>`;
          acc += 70;
        }
        acc -= L;
      }
      s += this.kms.map(([k, p]) => { const q = P(p); return `<g class="rm-km"><circle cx="${q[0]}" cy="${q[1]}" r="8"/><text x="${q[0]}" y="${+q[1] + 3}">${k}</text></g>`; }).join('');
      const a = P(this.route[0]); s += `<circle class="rm-start" cx="${a[0]}" cy="${a[1]}" r="9"/><text class="rm-st" x="${a[0]}" y="${+a[1] + 3.5}">S</text>`;
    }
    if (this.track.length > 1) {
      if (this.colors) { // segments coloured by pace
        let cur = null, seg = [];
        const out = [];
        this.track.forEach((p, i) => { const c = this.colors[i] || this.colors[i - 1]; if (c !== cur && seg.length) { out.push(`<polyline class="rm-track" stroke="${cur}" points="${seg.join(' ')}"/>`); seg = [seg[seg.length - 1]]; } cur = c; seg.push(P(p).join(',')); });
        if (seg.length > 1) out.push(`<polyline class="rm-track" stroke="${cur}" points="${seg.join(' ')}"/>`);
        s += `<g class="rm-trackg">${out.join('')}</g>`;
      } else s += line(this.track, 'rm-track', `stroke="${this.segs ? '#ffffff' : '#b6f23c'}"${this.segs ? ' opacity=".75"' : ''}`); // over a coloured route the run so far is white
      if (!this.me) { const e = P(this.track[this.track.length - 1]), b = P(this.track[0]); s += `<circle class="rm-start" cx="${b[0]}" cy="${b[1]}" r="6"/><circle class="rm-end" cx="${e[0]}" cy="${e[1]}" r="6"/>`; }
    }
    if (this.me) {
      const m = P(this.me); s += `<circle class="rm-me-halo" cx="${m[0]}" cy="${m[1]}" r="16"/>`;
      s += this.hdg == null ? `<circle class="rm-me" cx="${m[0]}" cy="${m[1]}" r="7"/>`
        : `<path class="rm-me" d="M0,-11 L7.5,8 L0,4 L-7.5,8 Z" transform="translate(${m[0]},${m[1]}) rotate(${Math.round(this.hdg)})"/>`;
    }
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.svg.innerHTML = s;
  }
  // Draws the track in over ~1.6 s, then a dot runs along it once.
  animateTrack(ms = 1600) {
    const g = this.svg.querySelector('.rm-trackg') || this.svg;
    const lines = [...g.querySelectorAll('.rm-track')]; if (!lines.length || !this.svg.isConnected || !this.svg.getClientRects().length) return; // the screen was left before the drawing started
    const lens = lines.map(l => l.getTotalLength()), total = lens.reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    lines.forEach((l, i) => {
      l.style.strokeDasharray = lens[i]; l.style.strokeDashoffset = lens[i];
      l.animate([{ strokeDashoffset: lens[i] }, { strokeDashoffset: 0 }], { duration: ms * lens[i] / total, delay: ms * acc / total, fill: 'forwards', easing: 'linear' });
      acc += lens[i];
    });
  }
  destroy() { if (this.ro) this.ro.disconnect(); }
}
// km markers along a [lat, lon] list
function kmMarks(list) {
  const out = []; let d = 0, k = 1;
  for (let i = 1; i < list.length; i++) {
    const s = hav(list[i - 1][0], list[i - 1][1], list[i][0], list[i][1]);
    while (d + s >= k * 1000) { const f = (k * 1000 - d) / s; out.push([k, [list[i - 1][0] + (list[i][0] - list[i - 1][0]) * f, list[i - 1][1] + (list[i][1] - list[i - 1][1]) * f]]); k++; }
    d += s;
  }
  return out;
}
// the part of a line between a and b metres from its start
function sliceLine(list, a, b) {
  const out = []; let d = 0;
  const at = (i, x) => { const s = hav(list[i - 1][0], list[i - 1][1], list[i][0], list[i][1]), f = s ? (x - d) / s : 0; return [list[i - 1][0] + (list[i][0] - list[i - 1][0]) * f, list[i - 1][1] + (list[i][1] - list[i - 1][1]) * f]; };
  for (let i = 1; i < list.length; i++) {
    const s = hav(list[i - 1][0], list[i - 1][1], list[i][0], list[i][1]);
    if (d + s >= a && d <= b) {
      if (!out.length) out.push(d >= a ? list[i - 1] : at(i, a));
      if (d + s <= b) out.push(list[i]); else { out.push(at(i, b)); break; }
    }
    d += s;
  }
  return out;
}
// Compass bearing (0 = north) from p to q, and its Hebrew name.
function bearing(p, q) { const r = Math.PI / 180, y = Math.sin((q[1] - p[1]) * r) * Math.cos(q[0] * r), x = Math.cos(p[0] * r) * Math.sin(q[0] * r) - Math.sin(p[0] * r) * Math.cos(q[0] * r) * Math.cos((q[1] - p[1]) * r); return (Math.atan2(y, x) / r + 360) % 360; }
const DIR_HE = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];
function dirName(b) { return DIR_HE[Math.round(b / 45) % 8]; }
function startDir(route) { const q = sliceLine(route, 0, 120); return q.length > 1 ? dirName(bearing(q[0], q[q.length - 1])) : ''; }
// Where each phase falls on the route, scaled so the phases fill the route's real length.
function routeSegs(route, phases) {
  const ds = phaseDists(phases), tot = ds.reduce((a, b) => a + b, 0), L = lineLen(route);
  if (!tot || !L) return null;
  let a = 0;
  return phases.map((p, i) => { const b = a + ds[i] * L / tot, g = { a, b, k: phaseCls(p) }; a = b; return g; });
}
function lineLen(list) { let d = 0; for (let i = 1; i < list.length; i++) d += hav(list[i - 1][0], list[i - 1][1], list[i][0], list[i][1]); return d; }
// distance from a point to the planned route (metres), for the "off route" warning
function distToRoute(p, route) {
  const c = Math.cos(p[0] * Math.PI / 180), X = q => (q[1] - p[1]) * c * 111320, Y = q => (q[0] - p[0]) * 110540;
  let best = Infinity;
  for (let i = 1; i < route.length; i++) {
    const ax = X(route[i - 1]), ay = Y(route[i - 1]), bx = X(route[i]), by = Y(route[i]);
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

// ---------- ready-made routes ----------
function destPt(p, brg, d) {
  const R = 6371000, r = Math.PI / 180, a = p[0] * r, o = p[1] * r, b = brg * r, k = d / R;
  const la = Math.asin(Math.sin(a) * Math.cos(k) + Math.cos(a) * Math.sin(k) * Math.cos(b));
  const lo = o + Math.atan2(Math.sin(b) * Math.sin(k) * Math.cos(a), Math.cos(k) - Math.sin(a) * Math.sin(la));
  return [la / r, lo / r];
}
async function osrm(points) {
  const url = ROUTER + points.map(p => p[1].toFixed(6) + ',' + p[0].toFixed(6)).join(';') + '?overview=full&geometries=geojson';
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal }); const j = await r.json();
    if (j.code !== 'Ok' || !j.routes || !j.routes[0]) throw new Error(j.code || 'no route');
    return { dist: j.routes[0].distance, coords: j.routes[0].geometry.coordinates.map(c => [c[1], c[0]]) };
  } finally { clearTimeout(to); }
}
// Shared streets in a loop (the same street out and back) as a share of the length: lower is a nicer loop.
function overlapShare(coords) {
  const seen = new Set(); let rep = 0, tot = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i], s = hav(a[0], a[1], b[0], b[1]); tot += s;
    const key = [a, b].map(q => q[0].toFixed(4) + ',' + q[1].toFixed(4)).sort().join('|');
    if (seen.has(key)) rep += s; else seen.add(key);
  }
  return tot ? rep / tot : 0;
}
// kind: 'loop' | 'out'. Tries a few sizes, keeps the closest to the target. seed turns the direction.
async function planRoute(start, D, kind, seed = 0) {
  const brg = (seed * 137.5 + (kind === 'loop' ? 20 : 0)) % 360;
  let best = null, s = kind === 'loop' ? D / 3 / 1.3 : D / 2 / 1.25;
  for (let k = 0; k < 4; k++) {
    let r;
    if (kind === 'loop') {
      r = await osrm([start, destPt(start, brg, s), destPt(start, brg + 60, s), start]);
    } else {
      const half = await osrm([start, destPt(start, brg, s)]);
      r = { dist: half.dist * 2, coords: half.coords.concat(half.coords.slice(0, -1).reverse()) };
    }
    const err = Math.abs(r.dist / D - 1);
    if (!best || err < best.err) best = Object.assign(r, { err, kind });
    if (err < 0.08) break;
    s = s / (r.dist / D);
  }
  best.overlap = kind === 'loop' ? overlapShare(best.coords) : 0.5;
  return best;
}
// Today's planned distance from the phases and your usual pace.
function phaseDists(phases) {
  const easy = 1000 / easyPace();
  return (phases || []).map(p => p.m || (p.s || 0) * (p.k === 'walk' ? 1.4 : p.k === 'fast' ? easy * 1.25 : easy));
}
function plannedDistance(opts) {
  if (opts.kind === 'free') return (S.flags.freeKm || 3) * 1000;
  return Math.round(phaseDists(opts.phases).reduce((a, b) => a + b, 0));
}
// Where you are, for planning: the warm-up GPS fix, the phone's last known position, or the browser.
async function hereNow() {
  if (window.Android && Android.gpsWarmState) {
    try { const w = JSON.parse(Android.gpsWarmState()); if (w.lat) return [w.lat, w.lon]; if (w.last) return w.last; } catch (e) { }
  }
  if (typeof Trk !== 'undefined' && Trk.simSpeed()) return [32.1001, 34.8102];
  if (!navigator.geolocation) return null;
  return new Promise(res => navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude]), () => res(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }));
}

// ---------- animation helpers ----------
const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Counts a number up from 0. el.dataset.to holds the final text; digits in it are animated.
function countUp(root = document, ms = 900) {
  root.querySelectorAll('[data-count]').forEach(el => {
    const fin = el.dataset.count, m = /(\d+)([:.](\d+))?([:.](\d+))?/.exec(fin);
    if (REDUCED || !m) { el.textContent = fin; return; }
    const t0 = performance.now();
    const step = now => {
      const k = Math.max(0, Math.min(1, (now - t0) / ms)), e = 1 - Math.pow(1 - k, 3);
      // animate the leading number, keep the format (works for 4.21, 25:13, 5:42)
      if (k >= 1) { el.textContent = fin; return; }
      const parts = fin.split(/([:.])/), nums = parts.filter((_, i) => i % 2 === 0).map(Number);
      const total = nums.reduce((a, v, i) => a * (i ? (parts[2 * i - 1] === ':' ? 60 : 10 ** parts[2 * i].length) : 1) + v, 0);
      let v = Math.round(total * e); const out = [];
      for (let i = nums.length - 1; i >= 0; i--) {
        if (i === 0) { out.unshift(String(v)); break; }
        const base = parts[2 * i - 1] === ':' ? 60 : 10 ** parts[2 * i].length;
        out.unshift(parts[2 * i - 1] + String(v % base).padStart(parts[2 * i].length, '0')); v = Math.floor(v / base);
      }
      el.textContent = out.join('');
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
