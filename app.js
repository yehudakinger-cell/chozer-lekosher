'use strict';
// ---------- state ----------
const KEY = 'chozer_v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const appEl = $('#app');
const tabsEl = $('#tabs');

function defaults() {
  return {
    v: 1, onboarded: false,
    profile: { name: '', whyChips: [], why: '', when: 'אחרי בית הספר', where: 'בבית', sched: ['S', 'R', 'S', '-', 'S', 'R', '-'], remind: { on: true, h: 16, m: 30 }, start: null },
    tests: [], sessions: [], prog: {}, run: { week: 1, done: 0 }, xp: 0,
    settings: { sound: true, vib: true, voice: true }, badges: {}, flags: {},
    schedHist: [], active: null, anchors: [],
    // v2: body limits that shape the program, elite combat-fitness path, run time trials
    health: { back: true, shoulder: true, wrist: true, feet: true },
    elite: { phase: 1, since: null }, runTests: []
  };
}
// v4.18: every known field keeps its type, so one broken value never takes the whole history with it.
function normalizeState(s) {
  const d = defaults(), kind = v => Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
  const merge = (def, val) => {
    const out = Object.assign({}, def, val);
    for (const k in def) if (def[k] !== null && kind(out[k]) !== kind(def[k])) out[k] = def[k];
    return out;
  };
  const out = merge(d, s);
  ['profile', 'settings', 'health', 'elite'].forEach(k => { out[k] = merge(d[k], out[k]); });
  if (out.profile.sched.length !== 7) out.profile.sched = d.profile.sched;
  const r = out.profile.remind; if (!(r.h >= 0 && r.h < 24 && r.m >= 0 && r.m < 60)) Object.assign(r, { h: 16, m: 30 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.profile.start || '')) out.profile.start = out.onboarded ? dk() : null;
  const dated = x => x && typeof x === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(x.date || '');
  ['sessions', 'tests', 'runTests'].forEach(k => { if (!out[k].every(dated)) out[k] = out[k].filter(dated); });
  // older data has no schedule history: assume the current schedule since the start
  if (!out.schedHist.length) out.schedHist = [{ from: out.profile.start || dk(), sched: out.profile.sched.slice() }];
  return out;
}
const GOOD_KEY = 'chozer_good', BAD_KEY = 'chozer_bad';
let loadNote = '';
// v4.18: saved data that cannot be read is kept aside, and the last good copy (one a day) takes its place.
// Before, the app started empty and the next save wrote over everything.
function load() {
  const read = raw => { try { const s = JSON.parse(raw); return s && typeof s === 'object' && s.v ? normalizeState(s) : null; } catch (e) { return null; } };
  const raw = localStorage.getItem(KEY);
  if (raw === null) return defaults();
  const s = read(raw);
  if (s) return s;
  try { localStorage.setItem(BAD_KEY, raw); } catch (e) { }
  let g = null; try { g = JSON.parse(localStorage.getItem(GOOD_KEY)); } catch (e) { }
  const back = g && read(g.s);
  loadNote = back ? `הנתונים השמורים נפגמו, אז הוחזר העותק מ-${g.d.split('-').reverse().slice(0, 2).join('/')}.` : 'הנתונים השמורים נפגמו ולא נמצא עותק. אם יש לך גיבוי: הגדרות, שחזור מגיבוי.';
  return back || defaults();
}
// one good copy a day, taken from what was saved when the app opened
function keepGoodCopy() {
  if (!S.onboarded || loadNote) return;
  try { const g = localStorage.getItem(GOOD_KEY); if (g && g.startsWith('{"d":"' + dk() + '"')) return; localStorage.setItem(GOOD_KEY, JSON.stringify({ d: dk(), s: localStorage.getItem(KEY) })); } catch (e) { }
}
let S = load();
let saveWarned = 0;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveWarned = 0; }
  catch (e) {
    try { localStorage.removeItem(GOOD_KEY); localStorage.setItem(KEY, JSON.stringify(S)); saveWarned = 0; return; } catch (e0) { } // the spare copy goes first
    // v3.60: run tracks share the same storage. Drop the oldest maps (the run summaries stay) before giving up.
    try {
      const all = loadTracks(), keys = Object.keys(all).sort();
      while (keys.length > 2) {
        for (let n = Math.max(1, keys.length >> 3); n > 0 && keys.length > 2; n--) delete all[keys.shift()];
        try { localStorage.setItem(TRACK_KEY, JSON.stringify(all)); localStorage.setItem(KEY, JSON.stringify(S)); saveWarned = 0; setTimeout(() => toast('המקום בטלפון התמלא: נמחקו מפות של ריצות ישנות. הסיכומים שלהן נשמרו.', 4000), 0); return; } catch (e2) { }
      }
    } catch (e3) { }
    if (Date.now() - saveWarned > 60000) { saveWarned = Date.now(); setTimeout(() => toast('השמירה נכשלה: אין מקום בטלפון. מחק מסלולי ריצה ישנים או עשה גיבוי.'), 0); }
  }
}

// ---------- utils ----------
const DAYS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
const DAYNAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const TYPE_NAME = { S: 'כוח', R: 'ריצה', '-': 'מנוחה' };
function pad(n) { return String(n).padStart(2, '0'); }
function dk(d = new Date()) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseDk(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function daysBetween(a, b) { return Math.round((parseDk(dk(b)) - parseDk(dk(a))) / 86400000); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmt(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + pad(sec % 60); }
function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
function startDate() { return S.profile.start ? parseDk(S.profile.start) : new Date(); }

let AC = null;
function beep(f = 880, ms = 160, vol = 0.3) {
  if (!S.settings.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'sine'; o.frequency.value = f;
    o.connect(g); g.connect(AC.destination);
    const t = AC.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    o.start(t); o.stop(t + ms / 1000 + 0.03);
  } catch (e) { }
}
function vib(ms) {
  if (!S.settings.vib) return;
  try { if (window.Android && Android.vibrate) Android.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { }
}
function native(fn, ...args) { try { if (window.Android && Android[fn]) return Android[fn](...args); } catch (e) { } return null; }

function toast(msg, ms = 2600) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

let modalEl = null, sheetFrom = null; // sheetFrom: what had the focus before the sheet
// v4.17: a question on the finish screen. Closing its sheet with a swipe, a tap outside or Back also continues;
// before, the finish screen stayed up with dead buttons.
let afterSheet = null;
function finishStep(fn) {
  let used = false;
  const run = arg => { if (afterSheet === run) afterSheet = null; if (used) return; used = true; fn(arg); };
  return afterSheet = run;
}
function modal(html, onMount) {
  if (!modalEl) sheetFrom = document.activeElement;
  closeModal(true);
  $$('.modal-bg.closing').forEach(x => x.remove());
  modalEl = document.createElement('div');
  document.documentElement.classList.add('sheet-open'); // the page behind a sheet stays put
  modalEl.className = 'modal-bg';
  modalEl.innerHTML = `<div class="modal" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
  const box = modalEl.firstChild, head = box.querySelector('h2, h3'); if (head) box.setAttribute('aria-label', head.textContent);
  modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
  document.body.appendChild(modalEl);
  sheetSwipe(modalEl);
  box.focus({ preventScroll: true }); // screen readers start inside the sheet
  if (onMount) onMount(modalEl);
  return modalEl;
}
// v4.00: every sheet closes with a swipe down. The pull starts only when the sheet is scrolled to the top,
// so a swipe inside a long sheet still scrolls it. Pulled past 110px, or flicked down fast, it closes;
// otherwise it springs back.
function sheetSwipe(bg) {
  const sh = bg.querySelector('.modal'); if (!sh) return;
  let y0 = 0, x0 = 0, t0 = 0, dy = 0, on = false, off = false;
  const reset = () => { sh.style.transition = ''; sh.style.transform = ''; bg.style.background = ''; };
  sh.addEventListener('touchstart', e => {
    const t = e.touches[0]; y0 = t.clientY; x0 = t.clientX; t0 = Date.now(); dy = 0; on = false;
    off = e.touches.length > 1 || !!e.target.closest('input[type=range], textarea, .hscroll, .map, .rm, canvas');
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (off) return;
    const t = e.touches[0], d = t.clientY - y0;
    if (!on) {
      if (Math.abs(t.clientX - x0) > Math.abs(d)) { off = true; return; } // sideways: not ours
      if (d > 6 && sh.scrollTop <= 0) { on = true; y0 = t.clientY; sh.style.transition = 'none'; } else return;
    }
    dy = Math.max(0, t.clientY - y0);
    e.preventDefault();
    sh.style.transform = `translateY(${dy}px)`;
    bg.style.background = `rgba(4, 6, 9, ${Math.max(0, .7 * (1 - dy / (sh.offsetHeight || 600)))})`;
  }, { passive: false });
  const end = () => {
    if (!on) return; on = false;
    const fast = dy / Math.max(1, Date.now() - t0) > .6 && dy > 30;
    if (dy > 110 || fast) {
      sh.style.transition = 'transform .2s ease-in'; sh.style.transform = 'translateY(100%)';
      bg.style.pointerEvents = 'none';
      setTimeout(() => { if (modalEl === bg) closeModal(true); else bg.remove(); }, 200);
    } else { sh.style.transition = 'transform .25s cubic-bezier(.2,.9,.25,1)'; sh.style.transform = 'translateY(0)'; bg.style.background = ''; setTimeout(reset, 260); }
  };
  sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
}
// Closing slides the sheet down before it leaves. A sheet replaced by another one goes at once,
// so two sheets never stack. modalEl is cleared right away: the app treats the sheet as gone.
function closeModal(instant) {
  instant = instant === true; // used directly as a click handler too
  if (!modalEl) return;
  const el = modalEl; modalEl = null;
  if (afterSheet) setTimeout(() => { if (afterSheet && !modalEl) afterSheet(); }, 350); // the next sheet, if any, opens before that
  document.documentElement.classList.remove('sheet-open');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.addEventListener('click', e => { e.stopImmediatePropagation(); e.preventDefault(); }, true); // a second tap on a leaving sheet does nothing
  if (!instant && sheetFrom && sheetFrom.isConnected && sheetFrom.matches('button, summary, [tabindex]')) sheetFrom.focus({ preventScroll: true }); // not a text field: that would open the keyboard
  if (instant || reduce) { el.remove(); return; }
  el.classList.add('closing');
  setTimeout(() => el.remove(), 240);
}

// Fold-out menus (<details>) open and close smoothly instead of jumping.
function slideDetails(d) {
  const from = d.offsetHeight, closing = d.open && !d.classList.contains('folding');
  if (d._anim) { const old = d._anim; d._anim = null; old.cancel(); d.classList.remove('folding'); d.style.overflow = ''; } // tapped again mid-way: reverse from where it is
  const sum = d.querySelector('summary');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!sum || reduce || !d.animate) { d.open = !closing; return; }
  let to;
  if (closing) { d.classList.add('folding'); to = sum.offsetHeight + parseFloat(getComputedStyle(d).paddingTop) + parseFloat(getComputedStyle(d).paddingBottom) + parseFloat(getComputedStyle(d).borderTopWidth) + parseFloat(getComputedStyle(d).borderBottomWidth); }
  else { d.open = true; to = d.offsetHeight; }
  d.style.overflow = 'hidden';
  const a = d._anim = d.animate({ height: [from + 'px', to + 'px'] }, { duration: Math.min(380, 180 + Math.abs(to - from) * .25), easing: 'cubic-bezier(.2,.8,.2,1)' });
  const done = () => { if (d._anim !== a) return; if (d.classList.contains('folding')) d.open = false; d.classList.remove('folding'); d.style.overflow = ''; d._anim = null; };
  a.onfinish = done;
  setTimeout(() => { if (d._anim === a) { a.cancel(); d._anim = a; done(); } }, 700); // never leave a menu half-open
}
document.addEventListener('click', e => {
  const sum = e.target.closest && e.target.closest('details > summary');
  if (!sum) return;
  e.preventDefault();
  slideDetails(sum.parentElement);
});

function confetti() {
  const c = document.createElement('canvas');
  c.className = 'confetti'; c.width = innerWidth; c.height = innerHeight;
  document.body.appendChild(c);
  const x = c.getContext('2d');
  const cols = ['#b6f23c', '#49b6ff', '#ffb547', '#ffffff', '#ff7ab6'];
  const ps = Array.from({ length: 120 }, () => ({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - 0.5) * 14, vy: Math.random() * -14 - 4, s: 4 + Math.random() * 6, c: rnd(cols), r: Math.random() * 6 }));
  const t0 = performance.now();
  (function f(now) {
    const k = now - t0;
    x.clearRect(0, 0, c.width, c.height);
    ps.forEach(p => { p.vy += 0.45; p.x += p.vx; p.y += p.vy; p.r += 0.1; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); x.restore(); });
    if (k < 2600) requestAnimationFrame(f); else c.remove();
  })(t0);
}

// ---------- derived data ----------
// The streak asks this for every day since the start, so the dates are kept in a set until the list changes.
let didSet = null, didSrc = null, didN = -1, didLast = null;
function didOn(k) {
  const a = S.sessions, l = a[a.length - 1];
  if (didSrc !== a || didN !== a.length || didLast !== l) { didSet = new Set(a.map(s => s.date)); didSrc = a; didN = a.length; didLast = l; }
  return didSet.has(k);
}
function trainDays() { return new Set(S.sessions.map(s => s.date)).size; }
// The schedule that was in effect on a given date, so editing days never rewrites the past.
function schedFor(d) {
  const k = dk(d), h = S.schedHist || [];
  let cur = h.length ? h[0].sched : S.profile.sched;
  h.forEach(e => { if (e.from <= k) cur = e.sched; });
  return cur;
}
function isSched(d) { return schedFor(d)[d.getDay()] !== '-'; }
function recordSchedChange() {
  const today = dk(), h = S.schedHist;
  if (h.length && h[h.length - 1].from === today) h[h.length - 1].sched = S.profile.sched.slice();
  else h.push({ from: today, sched: S.profile.sched.slice() });
}
// v3.69: streak tools, from what keeps people coming back to Duolingo (its web app code has streak goals,
// streak freezes and a streak "earnback"): a goal you choose and commit to, a freeze you earn by reaching it,
// and a way to win back a streak that just broke. A day saved by a freeze or won back counts like an excused day.
function ST() { const s = S.streak || (S.streak = {}); s.freezes = s.freezes || 0; s.cover = s.cover || []; s.hit = s.hit || []; return s; }
const covered = k => !!(S.streak && S.streak.cover && S.streak.cover.includes(k));
const STREAK_GOALS = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 300, 365];
// the next 3 streak goals; past 365 they go on in hundreds
function nextStreakGoals(chain) {
  const out = STREAK_GOALS.filter(g => g > chain).slice(0, 3);
  for (let g = Math.max(400, (Math.floor(chain / 100) + 1) * 100); out.length < 3; g += 100) out.push(g);
  return out;
}
// walks the days like the chain does; onBreak(k, chain) may save the day (returns true)
function chainWalk(onBreak) {
  let chain = 0, consec = 0, best = 0, lost = 0, lostK = null;
  const start = startDate(), today = new Date(), n = daysBetween(start, today);
  for (let i = 0; i <= n; i++) {
    const d = addDays(start, i), k = dk(d);
    if (didOn(k)) { chain++; consec = 0; }
    else if (isSched(d) && i < n && !excused(k) && !covered(k) && !(injuredOn(k) && (S.anchors || []).includes(k))) {
      if (consec + 1 >= 2 && chain > 0 && onBreak && onBreak(k, chain)) { best = Math.max(best, chain); continue; }
      consec++; if (consec >= 2) { if (chain > 0) { lost = chain; lostK = k; } chain = 0; }
    }
    best = Math.max(best, chain);
  }
  return { chain, consec, best, lost, lostK };
}
function chainInfo() {
  if (!S.profile.start) return { chain: 0, consec: 0, best: 0, lost: 0, lostK: null };
  return chainWalk(null);
}
// a freeze is used by itself on the day that would break the chain (a second missed training day in a row)
function applyFreezes() {
  const st = ST(); if (!st.freezes || !S.profile.start) return;
  // only days after the freeze was earned: an old break from before is history
  let used = false;
  chainWalk(k => { if (!st.freezes || k < (st.since || dk())) return false; st.cover.push(k); st.freezes--; st.saved = k; used = true; return true; });
  if (used) save();
}
// winning a broken streak back: 2 workouts within 5 days covers the missed days that broke it
function checkEarnback() {
  const st = ST(), e = st.earn; if (!e) return;
  const done = new Set(S.sessions.filter(s => s.date >= e.from && s.date <= e.until).map(s => s.date)).size;
  e.done = done;
  if (done >= 2) {
    const prev = S.sessions.filter(s => s.date < e.k).map(s => s.date).sort().pop() || S.profile.start;
    for (let d = addDays(parseDk(prev), 1); dk(d) < e.from; d = addDays(d, 1)) { const k = dk(d); if (isSched(d) && !didOn(k) && !excused(k) && !covered(k)) st.cover.push(k); }
    st.earn = null; st.won = e.lost; st.no = e.k; save();
  } else if (dk() > e.until) { st.earn = null; st.no = e.k; save(); }
}
function lastTest() { return S.tests[S.tests.length - 1] || { pull: 0, push: 0 }; }
function bestPull() { return S.tests.reduce((m, t) => Math.max(m, t.pull), 0); }
// Tests done without a bar carry the last pull-up number forward; only real pull-up tests count as tested.
function testedPull() { return S.tests.filter(t => !t.initial && !t.noBar && !t.noPull).reduce((m, t) => Math.max(m, t.pull), 0); }
// v3.71: the best set ever logged in a workout (goals show it next to the tested number)
function bestSetEver(ex) { return S.sessions.reduce((m, s) => s.log && s.log[ex] && s.log[ex].length ? Math.max(m, ...s.log[ex]) : m, 0); }
function hasBar() { return S.profile.bar !== false; }
function bestRow() { return S.tests.reduce((m, t) => Math.max(m, t.row || 0), 0); }
const NOBAR_NOTE = 'בלי מוט: שולחן אוכל כבד ויציב. לבדוק שהוא לא זז לפני שנתלים עליו.';
function bestPush() { return S.tests.reduce((m, t) => Math.max(m, t.push), 0); }
// v3.66: the actual day of the next strength test: 14 days after the last one, on the first strength day from then.
function nextTestDay() {
  const now = new Date(), from = addDays(now, Math.max(0, testDaysLeft())); // the same rule as the "test today" card
  for (let i = 0; i < 14; i++) {
    const x = addDays(from, i);
    if (S.profile.sched[x.getDay()] !== 'S') continue;
    if (dk(x) === dk() && didOn(dk())) continue; // already trained today: the test waits for the next strength day
    return { d: x, days: daysBetween(now, x) };
  }
  return { d: from, days: daysBetween(now, from) };
}
function testWhenTxt() { if (parqHold()) return 'אחרי אישור רופא'; const n = nextTestDay(); return n.days <= 0 ? 'היום' : n.days === 1 ? 'מחר' : `בעוד ${n.days} ימים`; }
// v4.20: a test and the football warm-up have no check-in, so the health rules are asked here.
// Before, a maximum test could start with a head injury, a fever or a "yes" in the health questionnaire.
function parqHold() { return !!(S.parq && S.parq.yes && !S.parq.ok); }
function effortHold(kind) {
  const ci = defaultCI(), bl = blockReason(ci);
  // rehab and the 2-minute anchor are gentle, and made for people in pain: only a fever, a head injury, sudden weakness or chest pain stop them
  if (bl && (kind === 'rehab' || kind === 'anchor') && ci.body !== 'sick' && !bl.hard && !ci.pains.some(p => painRed(p) && p.area === 'chest')) return null;
  if (bl) return { t: bl.t, why: bl.why };
  if (kind !== 'test') return null;
  if (parqHold()) return { t: 'מבדק רק אחרי אישור רופא', why: 'ענית "כן" בשאלון הבריאות, ומבדק הוא מאמץ מקסימלי. אימונים רגילים ממשיכים, בלי סטים מקסימליים. אחרי בדיקה לוחצים בהגדרות "רופא אישר".', parq: true };
  if (ci.body === 'sick' || afterIllness()) return { t: 'מבדק אחרי שמבריאים', why: 'אחרי מחלה התוצאה נמוכה מהאמיתית, והגוף עוד מתאושש. המבדק יחכה.' };
  if (testHurt(ci).length === 2) return { t: 'מבדק אחרי שהפציעה עוברת', why: 'הפציעה שלך נמצאת באזור שעובד גם במשיכה וגם בשכיבות סמיכה. מקסימום על אזור פצוע מחמיר אותו. התוצאה הקודמת נשארת.' };
  return null;
}
// the test exercises that load an area that hurts now
function testHurt(ci) { return [hasBar() ? 'pullup' : 'tablerow', 'pushup'].filter(ex => ci.pains.some(p => area(p.area).ex.includes(ex))); }
function holdSheet(h) {
  modal(`<h2>${esc(h.t)}</h2><p>${esc(h.why)}</p><button class="btn primary" id="ok">הבנתי</button>${h.parq ? '<button class="btn ghost" id="hpq">לשאלון הבריאות</button>' : ''}`, m => {
    $('#ok', m).onclick = closeModal;
    if ($('#hpq', m)) $('#hpq', m).onclick = () => { closeModal(); openParq(); };
  });
}
// the settings page is long: land on the questionnaire itself
function openParq() { if (inOverlay()) closeOverlay(); setTab('settings'); const c = $('#parqCard'); if (c) c.scrollIntoView({ block: 'start' }); }
// v4.20: today was already settled as a rest day (fever, a red flag, or "rest today" was chosen).
// Before, the home screen kept offering the hard run right after saying "no training today".
function restToday() {
  if (didOn(dk())) return null;
  const ci = defaultCI(), bl = blockReason(ci);
  if (bl) return { t: ci.body === 'sick' ? 'יום מחלה: מנוחה מלאה' : bl.t, why: bl.why, sick: ci.body === 'sick', health: true };
  return C().excused.includes(dk()) && S.profile.sched[new Date().getDay()] !== '-' ? { t: 'היום נחים', why: 'בחרת לנוח היום. זה לא נחשב פספוס, והרצף שלך בטוח.' } : null;
}
function testInfoModal() {
  const h = effortHold('test'); if (h) { holdSheet(h); return; }
  const n = nextTestDay(), first = !S.tests.some(t => !t.initial);
  modal(`<h2>📊 המבדק הבא: ${testWhenTxt()}</h2>
    <p>ביום ${DAYNAMES[n.d.getDay()]}, ${n.d.getDate()}/${n.d.getMonth() + 1}, במקום אימון הכוח. כ-10 דקות: חימום, מקסימום ${hasBar() ? 'מתח' : 'חתירה מתחת לשולחן'} נקי, 3 דקות מנוחה, ומקסימום שכיבות סמיכה.</p>
    <p class="small">${first ? 'עוד לא עשית מבדק אמיתי: המספרים מההתחלה היו הערכה שלך. אחרי שבועיים של למידת הטכניקה, המבדק הראשון קובע את היעדים האמיתיים.' : 'מבדק כל שבועיים: מספיק זמן כדי לראות התקדמות, והיעדים באימונים מתעדכנים לפיו.'}</p>
    <p class="small">מבדק כוח בא כל 14 יום. מבחן ריצה של 2000 מ׳ מתחיל רק משלב 2.</p>
    <button class="btn primary" id="ok">הבנתי</button>`, m => { $('#ok', m).onclick = closeModal; });
}
function testDaysLeft() {
  const t = S.tests[S.tests.length - 1]; if (!t) return 0;
  const age = daysBetween(parseDk(t.date), new Date());
  if (typeof afterIllness === 'function' && afterIllness()) return Math.max(1, 14 - age);
  { const lastS = S.sessions.filter(s => s.type === 'strength').map(s => s.date).sort().pop(); if (lastS && daysAgo(lastS) >= 28 && age >= 28) return 0; }
  // v3.78: a workout set well above the test (3+ pull-ups or 5+ push-ups) after a week = test now, targets are lagging
  if (age >= 7 && typeof bestSetEver === 'function' && (bestSetEver('pullup') >= (t.pull || 0) + 3 || bestSetEver('pushup') >= (t.push || 0) + 5)) return 0;
  return 14 - age;
}
// 3 sets only after 6 strength workouts AND at least 2 in the last 14 days (a long break drops back to 2).
function phaseSets() {
  const str = S.sessions.filter(s => s.type === 'strength' && !s.partial);
  const recent = str.filter(s => daysBetween(parseDk(s.date), new Date()) <= 14).length;
  if (recent < 2 && str.length > 0 && daysBetween(parseDk(str[str.length - 1].date), new Date()) > 14) return 2; // back from a break
  return (str.length >= 6 && recent >= 2) || strPhase() >= 2 ? 3 : 2;
}
function tgt(ex, def) { return (S.prog[ex] && S.prog[ex].t) || def; }
const CAPS = { copenhagen: 15, addsqueeze: 10, slrdl: 15, slbridge: 20, stepdown: 15, hopstick: 8, soleus: 25, heeldrop: 15, tibraise: 25, revnordic: 10, neckiso: 6, kneedrive: 10, tablerow: 20, pushplus: 15, extrot: 15, wristext: 15, sideleg: 20, pike: 12, bridge: 20, split: 12, shortfoot: 12, calf: 20, yraise: 15, deadbug: 12, negative: 6, squat: 15, nordic: 8, broadjump: 5, dips: 20 };
// Per-set targets stay below your max: pull-ups ~70%, push-ups ~80% of the last test.
function recentBestSet(ex) {
  const cur = W && W.log && W.log[ex] ? W.log[ex] : [];
  return S.sessions.filter(s => s.log && s.log[ex] && daysBetween(parseDk(s.date), new Date()) <= 21).reduce((m, s) => Math.max(m, ...s.log[ex]), Math.max(0, ...cur));
}
function capFor(ex) {
  const t = lastTest(), pt = pullTargets();
  if (ex === 'pullup') return Math.max(pt.pullReps, Math.round(Math.max(t.pull, recentBestSet('pullup') + 1) * 0.7), 1);
  if (ex === 'pushup') return Math.max(pt.pushReps, Math.round(Math.max(t.push, recentBestSet('pushup') + 1) * 0.8));
  if (ex === 'negative') return pt.negFixed ? 3 : 6;
  return CAPS[ex] || 99;
}
function pullTargets() {
  const P = lastTest().pull, Q = lastTest().push;
  return { neg: P < 8, negFixed: P >= 5, negReps: P < 3 ? 3 : P >= 5 ? 3 : 4, pull: P >= 1, pullReps: P <= 4 ? Math.max(1, P - 1) : Math.round(P * 0.6), pushReps: Q <= 4 ? Math.max(1, Q - 1) : Math.max(3, Math.round(Q * 0.6)) };
}
function fullWeek() {
  const need = S.profile.sched.filter(x => x !== '-').length;
  const wk = {};
  S.sessions.forEach(s => { const d = parseDk(s.date); const k = dk(addDays(d, -d.getDay())); (wk[k] = wk[k] || new Set()).add(s.date); });
  return need > 0 && Object.values(wk).some(set => set.size >= need);
}

// ---------- elite combat-fitness path ----------
// Phases unlock from tested results only (a guess at onboarding never unlocks anything).
// Targets are a mix of the Bar-Or test (max: 75 push-ups, 2000 m in 6:48) and common
// selection-prep guidance (2000 m ~7:30, 3000 m ~12:30-13:00, 10-15+ pull-ups, 55-65 push-ups).
const ELITE = [
  { n: 1, name: 'בסיס', goal: 'חוזרים לתנועה בלי פציעות: ריצה-הליכה, מתח שלילי, ליבה, כתף ושורש כף יד.' },
  { n: 2, name: 'בנייה', req: { run20: true, pull: 5, push: 20 }, goal: 'ריצה רצופה, 3 סטים, פארטלק, ומבחן 2000 מ׳ פעם בחודש.' },
  { n: 3, name: 'כושר קרבי', req: { pull: 10, push: 35, t2k: 570 }, goal: 'אינטרוולים של 400 מ׳, ריצת טמפו, ריצה ארוכה ונשיאת משקל.' },
  { n: 4, name: 'עילית', req: { pull: 15, push: 50, t2k: 510 }, goal: 'הכנה לגיבוש: 800 מ׳ מהירים, ספרינטים בעלייה, ריצות ארוכות, 4 סטים.' }
];
const ELITE_GOAL = { pull: 30, push: 65, t2k: 450, t3k: 750 };
function testedPush() { return S.tests.filter(t => !t.initial && !t.noPush).reduce((m, t) => Math.max(m, t.push), 0); }
function bestRun(D) {
  let b = Infinity;
  (S.runTests || []).forEach(t => { if (t.dist === D) b = Math.min(b, t.time); });
  S.sessions.forEach(s => { if (s.gps && s.gps.best && s.gps.best[D]) b = Math.min(b, s.gps.best[D]); });
  return isFinite(b) ? b : 0;
}
function eliteMet(req) {
  if (!req) return true;
  return (!req.run20 || !!S.flags.run20 || S.run.week > RUN_PLAN.length) && testedPull() >= (req.pull || 0) && testedPush() >= (req.push || 0)
    && (!req.t2k || (bestRun(2000) > 0 && bestRun(2000) <= req.t2k));
}
function elitePhase() { return S.elite.phase || 1; }
// Strength and running each move up on their own tested results, so a slow area never holds the other back.
// The rank (ELITE, badges, home chip) still needs both, because the selection standard needs both.
function strPhase() {
  const p = testedPull(), q = testedPush(), bar = hasBar();
  const ok = (pp, qq) => q >= qq && (!bar || p >= pp);
  return Math.max(elitePhase(), ok(15, 50) ? 4 : ok(10, 35) ? 3 : ok(5, 20) ? 2 : 1);
}
function runPhase() {
  const e = S.elite, b = bestRun(2000);
  let n = e.run || 1;
  if (elitePhase() > n) { n = elitePhase(); e.runSince = e.since; }
  const ok = [null, () => !!S.flags.run20 || S.run.week > RUN_PLAN.length, () => b > 0 && b <= 570, () => b > 0 && b <= 510];
  while (n < 4 && ok[n]()) { n++; e.runSince = dk(); }
  e.run = n;
  return n;
}
const RUN_PHASE_UP = {
  2: 'סיימת 20 דקות ריצה רצופה. מעכשיו: ריצות קלות, האצות, פארטלק ואינטרוולים קצרים של 400 מ׳.',
  3: '2000 מ׳ מתחת ל-9:30. מעכשיו: 400 מ׳ מהירים, טמפו וריצה ארוכה.',
  4: '2000 מ׳ מתחת ל-8:30. מעכשיו: 800 מ׳ מהירים, ספרינטים בעלייה וריצות ארוכות.'
};
// Moves up one phase at a time; returns the new phase or null.
function eliteCheck() {
  let up = null;
  while (S.elite.phase < ELITE.length && eliteMet(ELITE[S.elite.phase].req)) { S.elite.phase++; S.elite.since = dk(); up = S.elite.phase; }
  return up;
}
// Guided runs only: a free run does not move the weekly rotation.
function runsInPhase() { return S.sessions.filter(s => s.type === 'run' && !s.partial && !(s.gps && s.gps.kind === 'free') && (!(S.elite.runSince || S.elite.since) || s.date >= (S.elite.runSince || S.elite.since))).length; }
function strengthCount() { return S.sessions.filter(s => s.type === 'strength').length; }
function abDay() { return S.profile.sched.filter(x => x === 'S').length <= 1 ? 'A' : strengthCount() % 2 === 0 ? 'A' : 'B'; }
const AB_NAME = { A: 'רגליים, אגן וגב תחתון', B: 'כתפיים, ליבה ושורש כף יד' };

const BADGES = [
  { id: 'first', i: '🌱', t: 'אימון ראשון', test: () => S.sessions.length >= 1 },
  { id: 'mini', i: '🛟', t: 'יום קשה, ובכל זאת', test: () => S.sessions.some(s => s.type === 'mini') },
  { id: 'comeback', i: '🔁', t: 'חזרה אחרי פספוס', test: () => !!S.flags.comeback },
  { id: 'week', i: '📅', t: 'שבוע מלא', test: fullWeek },
  { id: 'ten', i: '🔟', t: '10 ימי אימון', test: () => trainDays() >= 10 },
  { id: 'quarter', i: '🏅', t: '25 ימי אימון', test: () => trainDays() >= 25 },
  { id: 'record', i: '📈', t: 'שיא חדש במבדק', test: () => !!S.flags.record },
  { id: 'pull8', i: '🤝', t: '8 מתח: יותר מחצי הדרך', test: () => testedPull() >= 8 },
  { id: 'pull15', i: '🎖️', t: '15 מתח: חזרת לשיא', test: () => testedPull() >= 15 },
  { id: 'run20', i: '🏃', t: '20 דקות ריצה רצופה', test: () => !!S.flags.run20 },
  { id: 'habit66', i: '🧠', t: '66 יום של הרגל', test: () => S.profile.start && daysBetween(startDate(), new Date()) >= 66 && new Set(S.sessions.map(x => x.date).concat(S.anchors || [])).size >= 40 },
  { id: 'fifty', i: '🔥', t: '50 ימי אימון', test: () => trainDays() >= 50 },
  { id: 'gps1', i: '🛰️', t: 'ריצה ראשונה עם GPS', test: () => S.sessions.some(s => s.gps) },
  { id: 'k5', i: '🏃', t: '5 ק״מ בריצה אחת', test: () => S.sessions.some(s => s.gps && s.gps.dist >= 5000) },
  { id: 'tt2k', i: '⏱️', t: 'מבחן 2000 מ׳ ראשון', test: () => (S.runTests || []).some(t => t.dist === 2000) },
  { id: 'el2', i: '🧱', t: 'שלב בנייה', test: () => elitePhase() >= 2 },
  { id: 'el3', i: '🪖', t: 'כושר קרבי', test: () => elitePhase() >= 3 },
  { id: 'el4', i: '🦅', t: 'שלב עילית', test: () => elitePhase() >= 4 },
  { id: 'pull20', i: '🏆', t: '20 מתח', test: () => testedPull() >= 20 },
  { id: 'pull30', i: '👑', t: '30 מתח', test: () => testedPull() >= 30 }
];
function checkBadges() {
  const fresh = [];
  BADGES.forEach(b => { if (!S.badges[b.id] && b.test()) { S.badges[b.id] = dk(); fresh.push(b); } });
  return fresh;
}

// ---------- reminders ----------
const NOTIF_MSGS = [
  'הגיע הזמן. תבטיח לעצמך רק 2 דקות, וזהו.',
  'גם אימון קצר היום הוא עוד צעד ל-15 מתח.',
  'יום קשה? גם 5 דקות נחשבות. העיקר לא לפספס פעמיים.',
  'כל אימון הוא הצבעה לאדם שאתה רוצה להיות.',
  'הגוף זוכר את הכוח שהיה לך. בוא נחזיר אותו.'
];
const ANCHOR_MSGS = [
  'יום מנוחה. 2 דקות של עוגן: קיצור כף רגל ומתיחה, ככה ההרגל נשמר.',
  'אין אימון היום, רק עוגן של 2 דקות. אותה שעה, אותו מקום.'
];
const COMEBACK_MSGS = [
  'אתמול פספסת, וזה בסדר. הכלל היחיד: לא מפספסים פעמיים. 5 דקות היום מספיקות.',
  'פספוס אחד זה כלום. היום גרסת 5 דקות שומרת על הרצף.'
];
// The native side fires daily: training day = workout reminder, rest day = anchor reminder,
// day after a missed training day = "don't miss twice". Silent once you trained or did the anchor.
function syncReminder() {
  const r = S.profile.remind;
  const days = S.profile.sched.map((x, i) => x !== '-' ? i : -1).filter(i => i >= 0);
  const name = S.profile.name ? S.profile.name + ', ' : '';
  let last = S.sessions.reduce((m, s) => s.date > m ? s.date : m, '');
  if (S.onboarded && restToday()) last = dk(); // no "time to train" on a sick day
  const lastAny = (S.anchors || []).reduce((m, a) => a > m ? a : m, last);
  // while injured: no "you missed yesterday", and the daily reminder asks how it feels instead of pushing
  const injs = activeInjuries().filter(x => !NOT_INJURY(x)), inj = injs[0];
  const injMsgs = inj && (injs.some(seriousInjury)
    ? [`איך ה${area(inj.area).n} היום? עם פציעה חזקה נחים. הרצף מוקפא ומחכה לך.`]
    : [`איך ה${area(inj.area).n} היום? האימון כבר מותאם. אין כוח? 2 דקות עוגן שומרות על הרצף.`, `עם פציעה מתאמנים רק מה שלא כואב. גם 2 דקות עוגן נחשבות היום.`]);
  native('setReminder', JSON.stringify({ on: !!r.on, h: r.h, m: r.m, days, last, lastAny, anchorMsgs: ANCHOR_MSGS.map(m => name + m), msgs: (injMsgs || NOTIF_MSGS.concat(S.profile.why ? ['זוכר למה? ' + S.profile.why.slice(0, 80)] : [])).map(m => name + m), comeback: (injMsgs || COMEBACK_MSGS).map(m => name + m) }));
  // The home-screen widget works out the hour and the day rollover itself; it needs today's facts.
  if (S.onboarded) {
    const ci = chainInfo(), tk = dk();
    native('setWidget', JSON.stringify({ date: tk, chain: ci.chain, consec: ci.consec, best: ci.best, done: didOn(tk), anchor: (S.anchors || []).includes(tk), sched: S.profile.sched.join(''), name: S.profile.name || '', when: S.profile.when || '',
      week: Array.from({ length: 7 }, (_, i) => didOn(dk(addDays(new Date(), i - new Date().getDay()))) ? '1' : '0').join('') }));
  }
}

// ---------- routing ----------
let tab = 'home';
let cleanupView = null;
let lastTab = null;
function setTab(t) { tab = t; render(); }
tabsEl.addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });

function render() {
  if (cleanupView) { cleanupView(); cleanupView = null; }
  closeModal();
  if (!S.onboarded) { tabsEl.hidden = true; renderOnboarding(); return; }
  tabsEl.hidden = false;
  $$('button', tabsEl).forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  // same tab re-render (a toggle, a save) keeps the scroll position; only a new tab starts at the top
  const keepY = tab === lastTab ? window.scrollY : 0;
  try {
    ({ home: renderHome, progress: renderProgress, library: renderLibrary, settings: renderSettings })[tab]();
    if (tab === 'progress') wireHabitCheck();
    if (tab === 'settings') wireParq();
  } catch (e) { renderFailed(e); return; }
  // v3.94: heading outline without a skipped level. On tabs with no h2, card titles are announced as level 2
  if (!$('#app h2')) $$('#app h3').forEach(h => h.setAttribute('aria-level', '2'));
  window.scrollTo(0, keepY);
  // a new tab slides in card by card and its numbers count up; re-renders of the same tab stay still
  if (tab !== lastTab) {
    lastTab = tab;
    const w = appEl.firstElementChild;
    if (w) { [...w.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 10))); w.classList.add('enter'); }
    $$('.stat b', appEl).forEach(b => { const t = b.textContent.trim(); if (/^\d[\d:.]*$/.test(t)) b.dataset.count = t; });
    countUp(appEl, 800);
  }
  rewardMoments();
}

// v4.18: a screen that fails to draw says so and leaves a way out, instead of staying empty.
let renderBroke = null;
function renderFailed(e) {
  renderBroke = e; console.error(e);
  appEl.innerHTML = `<div class="wrap"><div class="card mt" id="broke"><h2>המסך הזה לא נפתח</h2><p>הנתונים שלך שמורים. אפשר לעבור למסך אחר למטה, לנסות שוב, או לשלוח לעצמך גיבוי.</p>
    <button class="btn primary" id="bAgain">לנסות שוב</button><button class="btn" id="bSave">ייצוא גיבוי</button>
    <p class="small muted" dir="ltr">${esc(e && e.message)}</p></div></div>`;
  $('#bAgain').onclick = () => { renderBroke = null; render(); };
  $('#bSave').onclick = exportBackup;
}

// Reward motion, played once per real event: today's day gets its check, the streak number bumps when it grew.
function rewardMoments() {
  if (tab !== 'home') return;
  const seen = (() => { try { return JSON.parse(localStorage.getItem('chozer_seen')) || {}; } catch (e) { return {}; } })();
  const tk = dk(new Date()), ci = chainInfo();
  if (didOn(tk) && seen.done !== tk) {
    const d = $('.week .day.today.done', appEl); if (d) d.classList.add('justdone');
    seen.done = tk;
  }
  if (seen.chain != null && ci.chain > seen.chain) $$('.hchip b, .big.acc', appEl).forEach(b => { if (b.textContent.trim() === String(ci.chain)) b.classList.add('upbump'); });
  seen.chain = ci.chain;
  try { localStorage.setItem('chozer_seen', JSON.stringify(seen)); } catch (e) { }
}

// ---------- onboarding ----------
let ob = 0;
const OB_STEPS = 6;
const WHY_OPTIONS = ['להרגיש חזק', 'לחזור לכושר קרבי', 'להיות הכי חזק שאני יכול', 'יציבה ובריאות', 'להוכיח לעצמי שאני מתמיד', 'לרוץ בלי להתנשף'];
const WHEN_OPTIONS = ['אחרי בית הספר', 'אחרי ארוחת צהריים', 'לפני ארוחת ערב', 'בבוקר לפני בית הספר'];
const WHERE_OPTIONS = ['בבית', 'בפארק עם מתקן מתח', 'בחדר כושר'];

function obSteps() { return `<div class="steps">${Array.from({ length: OB_STEPS }, (_, i) => `<i class="${i <= ob ? 'f' : ''}"></i>`).join('')}</div>`; }
function renderOnboarding() {
  const p = S.profile;
  let h = '';
  if (ob === 0) {
    h = `<div class="center mt"><div class="demo" id="obDemo" style="max-width:260px;margin:0 auto 16px"></div></div>
    <h1>חוזר לכושר</h1>
    <p>היית ב-15 מתח. הגוף זוכר את זה, ואחרי הפסקה כוח חוזר מהר יותר מאשר בפעם הראשונה.</p>
    <div class="card">
      <h2 class="as-h3">האפליקציה בנויה על מה שהמחקר אומר על התמדה:</h2>
      <ul class="cues">
        <li><b>לא מפספסים פעמיים.</b> פספוס אחד זה כלום. הרצף נשבר רק אחרי שני פספוסים ברצף.</li>
        <li><b>יש גרסת 5 דקות</b> לימים קשים, והיא נחשבת אימון מלא.</li>
        <li><b>משווים רק לעצמך.</b> אין פה חברים, דירוגים או השוואות.</li>
        <li><b>תוכנית מותאמת</b> לפלטפוס, ל-pelvic tilt, לרגליים ולכתפיים.</li>
        <li><b>הדגמה מונפשת</b> לכל תרגיל, ודגשים ברורים.</li>
      </ul>
    </div>
    <div class="banner small">אם יש כאב ביד או בגב, כדאי לבדוק אצל רופא או פיזיותרפיסט. התוכנית מותאמת ל-pelvic tilt קדמי (הנפוץ). כדאי לוודא אצל פיזיותרפיסט שזה המצב שלך.</div>
    <button class="btn primary" id="next">בוא נתחיל</button><button class="btn ghost" id="obRes">כבר התאמנתי כאן: שחזור מגיבוי</button>`;
  } else if (ob === 1) {
    h = `${obSteps()}<h2>למה זה חשוב לך?</h2>
    <p>מוטיבציה פנימית מחזיקה הרבה יותר זמן ממוטיבציה של "צריך". נציג לך את זה בימים הקשים.</p>
    <label class="f">איך קוראים לך?</label><input id="name" value="${esc(p.name)}" placeholder="השם שלך">
    <label class="f">בחר כמה שמתאים לך:</label>
    <div id="whys">${WHY_OPTIONS.map(w => `<button class="chip ${p.whyChips.includes(w) ? 'on' : ''}" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>
    <label class="f">במילים שלך, מה ירגיש לך הכי טוב כשתגיע ל-15 מתח?</label>
    <textarea id="why" placeholder="למשל: לחזור ל-15 מתח ולהגיע ל-30">${esc(p.why)}</textarea>
    <button class="btn primary mt" id="next">המשך</button><button class="btn ghost" id="back">חזרה</button>`;
  } else if (ob === 2) {
    const t = lastTest();
    h = `${obSteps()}<h2>איפה אתה עכשיו?</h2>
    <p>זו נקודת ההתחלה, לא ציון. בעוד שבועיים נעשה מבדק אמיתי ונראה כמה התקדמת.</p>
    <div class="card"><h3>כמה מתח נקיים אתה מצליח?</h3><div class="counter"><button data-c="pull" data-d="1" aria-label="הוספה">+</button><div class="v" id="pullV" aria-live="polite">${S.tests.length ? t.pull : 3}</div><button data-c="pull" data-d="-1" aria-label="הורדה">−</button></div></div>
    <div class="card"><h3>כמה שכיבות סמיכה ברצף?</h3><div class="counter"><button data-c="push" data-d="1" aria-label="הוספה">+</button><div class="v" id="pushV" aria-live="polite">${S.tests.length ? t.push : 15}</div><button data-c="push" data-d="-1" aria-label="הורדה">−</button></div><p class="small">לא בטוח? תנחש. אפשר גם לבדוק עכשיו ולחזור.</p></div>
    <button class="btn primary" id="next">המשך</button><button class="btn ghost" id="back">חזרה</button>`;
  } else if (ob === 3) {
    h = `${obSteps()}<h2>מתי מתאמנים?</h2>
    <p>לחץ על יום כדי להחליף: כוח, ריצה או מנוחה. ההמלצה: 3 ימי כוח ו-2 ימי ריצה. <b>עדיף לבחור פחות ימים ולעמוד בהם.</b> בימי מנוחה יש עוגן של 2 דקות באותה שעה, כדי שההרגל ייבנה גם עם מעט ימי אימון.</p>
    <div id="sched">${schedEditor()}</div>
    <p class="small mt" id="schedSum"></p>
    <button class="btn primary mt" id="next">המשך</button><button class="btn ghost" id="back">חזרה</button>`;
  } else if (ob === 4) {
    h = `${obSteps()}<h2>מתי ואיפה, בדיוק</h2>
    <p>מחקרים מראים שתכנון מדויק בסגנון "כש-X קורה, אני עושה Y" מגדיל מאוד את הסיכוי שתעשה את זה בפועל.</p>
    <label class="f">מתי?</label><div>${WHEN_OPTIONS.map(w => `<button class="chip ${p.when === w ? 'on' : ''}" data-when="${esc(w)}">${esc(w)}</button>`).join('')}</div>
    <input id="whenC" placeholder="או כתוב בעצמך" value="${WHEN_OPTIONS.includes(p.when) ? '' : esc(p.when)}">
    <label class="f">איפה?</label><div>${WHERE_OPTIONS.map(w => `<button class="chip ${p.where === w ? 'on' : ''}" data-where="${esc(w)}">${esc(w)}</button>`).join('')}</div>
    <input id="whereC" placeholder="או כתוב בעצמך" value="${WHERE_OPTIONS.includes(p.where) ? '' : esc(p.where)}">
    <label class="f">שעת תזכורת (בימי אימון: לאימון. בימי מנוחה: לעוגן של 2 דקות)</label><input type="time" id="rtime" value="${pad(p.remind.h)}:${pad(p.remind.m)}">
    <p class="small">בלחיצה על "המשך" הטלפון ישאל אם לאשר התראות. כדאי לאשר, אחרת התזכורת לא תגיע.</p>
    <div class="card hero mt"><p class="small muted" style="margin:0">התוכנית שלך:</p><h3 id="intent" style="margin:6px 0 0"></h3></div>
    <button class="btn primary" id="next">המשך</button><button class="btn ghost" id="back">חזרה</button>`;
  } else if (ob === 5) {
    const days = S.profile.sched.map((x, i) => x !== '-' ? `${DAYNAMES[i]} (${TYPE_NAME[x]})` : null).filter(Boolean).join(', ');
    h = `${obSteps()}<h2>ההתחייבות שלך</h2>
    <div class="card hero">
      <p style="color:var(--text);font-size:18px;line-height:1.7">אני, <b>${esc(p.name || 'מתאמן')}</b>, מתאמן <b>${esc(p.when)}</b>, <b>${esc(p.where)}</b>.<br>
      ימים: ${esc(days)}.<br><br>
      ביום קשה אני עושה את גרסת 5 הדקות.<br>
      בימי מנוחה אני עושה עוגן של 2 דקות, באותה שעה.<br>
      אם פספסתי פעם אחת, זה בסדר. <b>אני לא מפספס פעמיים.</b><br>
      אני משווה את עצמי רק לעצמי.</p>
    </div>
    <button class="btn primary hold" id="hold"><span class="fill"></span><span style="position:relative">החזק לחוץ 2 שניות כדי להתחייב</span></button>
    <button class="btn ghost" id="back">חזרה</button>`;
  }
  appEl.innerHTML = `<div class="wrap">${h}</div>`;
  if (ob === 0) new DemoAnim($('#obDemo'), 'pullup', { noLabel: true });
  wireOnboarding();
}
function schedEditor() {
  return `<div class="week">${S.profile.sched.map((x, i) => `<button class="day ${x !== '-' ? 'done' : ''}" data-i="${i}"><b>${DAYS[i]}</b>${TYPE_NAME[x]}</button>`).join('')}</div>`;
}
function schedSummary() {
  const s = S.profile.sched.filter(x => x === 'S').length, r = S.profile.sched.filter(x => x === 'R').length;
  return `${s} ימי כוח, ${r} ימי ריצה, ${7 - s - r === 1 ? 'יום מנוחה אחד' : (7 - s - r) + ' ימי מנוחה'}.` + (s + r > 5 ? ' זה הרבה לחזרה אחרי הפסקה. שקול להוריד יום.' : '') + (s < 2 ? ' מומלץ לפחות 2 ימי כוח.' : '') + (s + r >= 7 ? ' אין אף יום מנוחה: מומלץ לפחות יום אחד בשבוע בלי אימון, הוא מוריד פציעות עומס (Brenner 2016).' : '') + (S.profile.sched.some((x, i) => x === 'S' && S.profile.sched[(i + 1) % 7] === 'S') ? ' יש ימי כוח רצופים: אותם שרירים צריכים 48 שעות. עדיף יום ריצה או מנוחה ביניהם.' : '');
}
function wireSched(root, onChange) {
  $$('.day[data-i]', root).forEach(b => b.onclick = () => {
    const i = +b.dataset.i, cyc = { S: 'R', R: '-', '-': 'S' };
    S.profile.sched[i] = cyc[S.profile.sched[i]];
    save(); onChange();
  });
}
function wireOnboarding() {
  const p = S.profile;
  const next = $('#next'), back = $('#back');
  if (back) back.onclick = () => { ob--; renderOnboarding(); };
  if (ob === 1) {
    $$('#whys .chip').forEach(c => c.onclick = () => { const w = c.dataset.w; p.whyChips = p.whyChips.includes(w) ? p.whyChips.filter(x => x !== w) : [...p.whyChips, w]; c.classList.toggle('on'); });
    next.onclick = () => { p.name = $('#name').value.trim(); p.why = $('#why').value.trim(); save(); ob++; renderOnboarding(); };
  }
  if (ob === 2) {
    const v = { pull: +$('#pullV').textContent, push: +$('#pushV').textContent };
    $$('[data-c]').forEach(b => b.onclick = () => { const c = b.dataset.c; v[c] = Math.max(0, v[c] + +b.dataset.d); $('#' + c + 'V').textContent = v[c]; });
    next.onclick = () => { S.tests = [{ date: dk(), pull: v.pull, push: v.push, initial: true }]; save(); ob++; renderOnboarding(); };
  }
  if (ob === 3) {
    const refresh = () => { $('#sched').innerHTML = schedEditor(); $('#schedSum').textContent = schedSummary(); wireSched($('#sched'), refresh); };
    refresh();
    next.onclick = () => { if (!S.profile.sched.some(x => x !== '-')) { toast('בחר לפחות יום אימון אחד'); return; } ob++; renderOnboarding(); };
  }
  if (ob === 4) {
    const intentText = () => `${p.when}, ${p.where}: אני מתאמן.`;
    const upd2 = () => { $('#intent').textContent = intentText(); };
    $$('[data-when]').forEach(c => c.onclick = () => { p.when = c.dataset.when; $('#whenC').value = ''; $$('[data-when]').forEach(x => x.classList.toggle('on', x === c)); upd2(); });
    $$('[data-where]').forEach(c => c.onclick = () => { p.where = c.dataset.where; $('#whereC').value = ''; $$('[data-where]').forEach(x => x.classList.toggle('on', x === c)); upd2(); });
    $('#whenC').oninput = e => { if (e.target.value.trim()) { p.when = e.target.value.trim(); $$('[data-when]').forEach(x => x.classList.remove('on')); } upd2(); };
    $('#whereC').oninput = e => { if (e.target.value.trim()) { p.where = e.target.value.trim(); $$('[data-where]').forEach(x => x.classList.remove('on')); } upd2(); };
    upd2();
    next.onclick = () => { const [h, m] = (/^\d{1,2}:\d{2}/.test($('#rtime').value) ? $('#rtime').value : '16:30').split(':').map(Number); p.remind.h = h; p.remind.m = m; save(); native('requestNotifications'); ob++; renderOnboarding(); };
  }
  if (ob === 5) {
    const b = $('#hold'), fill = $('.fill', b);
    let timer = null, t0 = 0;
    const start = e => { e.preventDefault(); t0 = performance.now(); vib(20); (function f(now) { const k = Math.min(1, (now - t0) / 2000); fill.style.transform = `scaleX(${k})`; if (k >= 1) { done(); return; } timer = requestAnimationFrame(f); })(t0); };
    const stop = () => { cancelAnimationFrame(timer); fill.style.transform = 'scaleX(0)'; };
    let ended = false;
    const done = () => {
      if (ended) return; ended = true;
      vib(200); beep(660, 120); setTimeout(() => beep(990, 200), 130);
      S.onboarded = true; S.profile.start = dk(); S.schedHist = [{ from: dk(), sched: S.profile.sched.slice() }]; save(); syncReminder(); confetti();
      tab = 'home'; render();
      setTimeout(() => toast(S.profile.sched[new Date().getDay()] === '-' ? 'מעולה. היום יום מנוחה: מתחילים בעוגן של 2 דקות.' : 'מעולה. האימון הראשון שלך מחכה בכרטיס "היום".', 3500), 400);
    };
    b.addEventListener('pointerdown', start);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, stop));
    b.addEventListener('click', e => { if (e.detail === 0 || performance.now() - t0 > 3000) done(); }); // keyboard and screen readers cannot hold
  }
  if (ob === 0) next.onclick = () => { ob++; renderOnboarding(); };
  if ($('#obRes')) $('#obRes').onclick = restoreSheet;
}

// ---------- home ----------
// v3.61: today's strength workout as a list (already adapted to injuries), to read in the morning
function strengthPreviewHtml(items) {
  const secs = [...new Set(items.map(x => x.sec))];
  const dose = it => { const side = it.sides || EX[it.ex].perSide; return `${it.sets > 1 ? it.sets + ' סטים · ' : ''}${it.reps ? it.reps + ' חזרות' : it.secs + ' שניות'}${side ? ' בכל צד' : ''}`; };
  return `<div class="spv">${secs.map(s => `<h3>${esc(s)}</h3><ul>${items.filter(x => x.sec === s).map(it => `<li><button class="spv-n" data-k="${it.ex}">${esc(EX[it.ex].name)}</button><b>${dose(it)}</b></li>`).join('')}</ul>`).join('')}</div>`;
}
function strengthPreviewModal() {
  const ad = adaptStrength(buildStrength(), defaultCI(), 'strength'), items = ad.items;
  const sets = items.filter(x => x.sec === 'עיקרי').reduce((a, x) => a + x.sets, 0);
  modal(`<div class="row sp"><h2 style="margin:0">💪 אימון כוח ${abDay()}: ${AB_NAME[abDay()]}</h2><button class="btn small" id="closeM" aria-label="סגירה">✕</button></div>
    <p class="small">כ-${estMinutes(items)} דקות · ${sets} סטים עיקריים · לחיצה על תרגיל מראה איך עושים אותו</p>
    ${ad.ch.length ? `<div class="rp-adapt small">🎯 מותאם להיום: ${ad.ch.map(c => esc(c.t)).join(' · ')}</div>` : ''}
    ${strengthPreviewHtml(items)}
    <p class="small muted">"בכל צד": קודם ימין, אחר כך שמאל, והשניים יחד הם סט אחד. היעדים יכולים להשתנות מעט לפי הצ'ק-אין לפני האימון.</p>`, m => {
    $('#closeM', m).onclick = closeModal;
    $$('.spv-n', m).forEach(b => b.onclick = () => exDetail(b.dataset.k));
  });
}
function estMinutes(items) {
  let s = 0;
  items.forEach(it => { const per = it.secs ? it.secs * (it.sides || EX[it.ex].perSide ? 2 : 1) : (it.reps || 8) * (it.ex === 'negative' ? 7 : 3) * (EX[it.ex].perSide ? 2 : 1) + 5; s += it.sets * (per + it.rest); });
  return Math.round(s / 60);
}
// Tip card: a random tip (see tipIdx). tipOrder is kept for older tests.
let tipOff = 0;
// the 60 tips added in 3.54 (from index 21) come first, one a day from 9/12/2026
// v3.64: tips come in a shuffled order (a new shuffle each round), not 1, 2, 3... Same tip all day; no repeats until all were shown.
function tipOrder(seed) {
  const a = TIPS.map((_, i) => i); let s = (seed * 7919 + 104729) % 233280;
  for (let i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor(s / 233280 * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// v3.88: a random tip each time the app opens, and "one more tip" picks another random one.
// The last 20 shown are skipped, so the same tip does not come back soon.
let tipCur = null, tipCurOff = -1;
function tipIdx() {
  if (tipCur != null && tipCurOff === tipOff) return tipCur;
  const seen = (S.tipSeen || []).slice(-Math.min(20, TIPS.length - 1));
  const pool = TIPS.map((_, i) => i).filter(i => !seen.includes(i) && i !== tipCur);
  tipCur = pool[Math.floor(Math.random() * pool.length)]; tipCurOff = tipOff;
  S.tipSeen = seen.concat(tipCur).slice(-20); save();
  return tipCur;
}
// v3.69: streak goal row on the week card
function streakGoalHtml(ci) {
  const st = ST();
  if (!st.goal) {
    const opts = nextStreakGoals(ci.chain);
    return `<div class="hr"></div><div class="sgoal"><div class="small"><b style="color:var(--text)">🎯 יעד רצף:</b> לכמה ימי אימון ברצף אתה מתחייב? מגיעים ליעד ומקבלים 🧊 הקפאה, ששומרת על הרצף ביום רע.</div>
      <div class="cio wrapit mt">${opts.map(g => `<button class="chip" data-sgoal="${g}">${g} ימים</button>`).join('')}</div></div>`;
  }
  const left = st.goal - ci.chain;
  return `<div class="hr"></div><div class="sgoal"><div class="row sp small"><span><b style="color:var(--text)">🎯 יעד: ${st.goal} ימי אימון ברצף</b></span><span class="muted">עוד ${left}</span></div>
    <div class="bar mt"><i style="width:${Math.min(100, ci.chain / st.goal * 100)}%"></i></div>
    <div class="small muted mt">בסוף: 🧊 הקפאה${st.freezes ? ` · יש לך עכשיו ${st.freezes} מתוך 2` : ''}</div></div>`;
}
// v3.69: freeze used, a broken streak that can be won back, or one that is being won back
function streakBanner(ci) {
  const st = ST(), dm = k => `${DAYNAMES[parseDk(k).getDay()]} ${parseDk(k).getDate()}/${parseDk(k).getMonth() + 1}`;
  if (st.won) return `<div class="banner good" id="stOnce"><b>🔁 החזרת את הרצף!</b> ${st.won} הימים חזרו, והרצף ממשיך מהם.</div>`;
  if (st.saved) return `<div class="banner good" id="stOnce"><b>🧊 הקפאה שמרה על הרצף</b> ביום ${dm(st.saved)}. ${st.freezes ? `נשארו ${st.freezes}.` : 'אין יותר הקפאות: את הבאה מרוויחים ביעד הרצף הבא.'}</div>`;
  if (st.earn) return `<div class="banner"><b>🔁 מחזירים את הרצף של ${st.earn.lost}:</b> ${st.earn.done || 0} מתוך 2 אימונים, עד יום ${dm(st.earn.until)}.</div>`;
  if (ci.lost >= 3 && ci.chain < ci.lost && ci.lostK && daysBetween(parseDk(ci.lostK), new Date()) <= 3 && st.no !== ci.lostK)
    return `<div class="banner"><b>💔 הרצף של ${ci.lost} נשבר.</b> אפשר להחזיר אותו: 2 אימונים ב-5 הימים הקרובים, והימים שפוספסו לא ייחשבו.
      <div class="row mt" style="gap:8px"><button class="btn small" id="earnYes">🔁 אני בפנים</button><button class="btn small ghost" id="earnNo">לא, רצף חדש</button></div></div>`;
  return '';
}
function wireStreak(ci) {
  const st = ST();
  // one-time messages are shown once, and only count as shown when they were on the screen
  if ($('#stOnce')) { if (st.won) st.won = null; else st.saved = null; save(); }
  $$('[data-sgoal]').forEach(b => b.onclick = () => { st.goal = +b.dataset.sgoal; save(); render(); toast(`🎯 התחייבת ל-${st.goal} ימי אימון ברצף.`, 2600); });
  if ($('#earnYes')) $('#earnYes').onclick = () => { st.earn = { k: ci.lostK, lost: ci.lost, from: dk(), until: dk(addDays(new Date(), 4)), done: 0 }; save(); render(); toast('2 אימונים ב-5 ימים, והרצף חוזר.', 2600); };
  if ($('#earnNo')) $('#earnNo').onclick = () => { st.no = ci.lostK; save(); render(); };
  // goal reached: a freeze, and the next goal to choose
  if (st.goal && ci.chain >= st.goal) {
    const g = st.goal; st.hit.push({ g, d: dk() }); if (!st.freezes) st.since = dk(); st.freezes = Math.min(2, st.freezes + 1); st.goal = 0; save();
    setTimeout(() => {
      const opts = nextStreakGoals(ci.chain);
      modal(`<div class="center"><div style="font-size:52px">🎯</div><h2>הגעת ליעד: ${g} ימי אימון ברצף!</h2><p>קיבלת <b>🧊 הקפאה</b>. אם יום אחד לא תצליח להתאמן, והרצף היה נשבר, היא תשמור עליו לבד. אפשר להחזיק עד 2.</p></div>
        <h3>היעד הבא?</h3><div class="cio wrapit">${opts.map(x => `<button class="chip" data-ng="${x}">${x} ימים</button>`).join('')}</div><button class="btn ghost mt" id="ngLater">אחר כך</button>`, m => {
        $$('[data-ng]', m).forEach(b => b.onclick = () => { st.goal = +b.dataset.ng; save(); render(); toast(`🎯 היעד הבא: ${st.goal} ימים.`, 2400); });
        $('#ngLater', m).onclick = () => { closeModal(); render(); };
      });
    }, 350);
  }
}
// v3.67: today's run as the home card shows it, so its tiles and the "today" tag can open the full sheet
let homeRun = null;
function renderHome() {
  const p = S.profile, today = new Date(), tk = dk(today);
  const type = p.sched[today.getDay()];
  const doneToday = didOn(tk);
  const anchorToday = (S.anchors || []).includes(tk);
  checkEarnback(); applyFreezes();
  const ci = chainInfo(), st = ST();
  const bp = Math.max(bestPull(), bestSetEver('pullup'));
  const ms = MILESTONES.find(m => m.n > bp) || MILESTONES[MILESTONES.length - 1];
  const tl = testDaysLeft();
  const dayIdx = daysBetween(startDate(), today) + 1;
  let banner = '', shownInj = null;
  if (!doneToday && ci.consec === 1 && !(anchorToday && type === '-')) banner = type === '-'
    ? `<div class="banner"><b>פספסת פעם אחת, וזה בסדר לגמרי.</b><br>היום יום מנוחה, אז הרצף בטוח. עוגן של 2 דקות היום, ובאימון הבא לא מפספסים.</div>`
    : `<div class="banner"><b>פספסת פעם אחת, וזה בסדר לגמרי.</b><br>הכלל היחיד: לא מפספסים פעמיים. היום אפילו 5 דקות שומרות על הרצף.</div>`;
  else if (!doneToday && ci.consec >= 2) banner = `<div class="banner"><b>היו כמה ימים בלי אימון. זה קורה לכולם.</b><br>לא צריך "להשלים". רק לחזור. ${type === '-' ? 'היום יום מנוחה, אז עוגן של 2 דקות, ובאימון הבא מתחיל רצף חדש.' : '5 דקות היום, וזה מתחיל מחדש.'}</div>`;

  const injNow = activeInjuries().filter(x => !NOT_INJURY(x));
  if (injNow.length && type !== '-' && !doneToday) {
    const names = [...new Set(injNow.map(x => area(x.area).n))].join(', ');
    banner = injNow.some(seriousInjury)
      ? `<div class="banner"><b>🩹 פציעה חזקה (${esc(names)}): הרצף מוקפא עד שלב החיזוק.</b><br>הוא לא עולה ולא נשבר. היום: מנוחה ותרגילי שיקום עדינים (שלב ${Math.min(...injNow.filter(seriousInjury).map(rehabStage))}, לא חובה). רוצה לזוז? אימון כוח בלי רגליים מותר. כשמגיעים לשלב 3 (חיזוק), חוזרים לאימונים הרגילים.${rehabInjuries().length ? '<div class="row mt" style="gap:8px"><button class="btn small" id="injRehab">🩹 תרגילי שיקום עדינים</button></div>' : ''}</div>`
      : anchorToday
        ? `<div class="banner"><b>🩹 עשית את העוגן: הרצף נשמר היום ✓</b><br>אם האזור (${esc(names)}) מרגיש טוב, האימון המותאם עדיין פתוח.</div>`
        : (() => { const x = injNow.find(rehabTrack) || injNow[0], t = rehabTrack(x), st = rehabStage(x); shownInj = t ? x.id : null; return `<div class="banner"><b>🩹 ${esc(painName(x))} · ${PAIN_SEV[x.sev - 1].n}${t ? ` · שיקום שלב ${st} מתוך 5` : ''}</b><br>האימון של היום כבר מותאם לפציעה.${t ? (type === 'S' ? ' עד 2 תרגילי שיקום נכנסים לאימון. כולם נמצאים ב"שיקום היום".' : ' תרגילי השיקום נפרדים: בכפתור "שיקום היום".') : ''} בלי כוח לאימון? שיקום קצר (כ-${rehabMinutes()} דקות) או עוגן של 2 דקות שומרים על הרצף.${injNow.length > 1 ? ` (ועוד ${injNow.length - 1} למטה)` : ''}${t ? stageNextHtml(x) : ''}<div class="row wrapit mt" style="gap:8px">${t ? '<button class="btn small" id="injRehab">🩹 שיקום היום</button>' : ''}<button class="btn small ghost" id="injAnchor">⚓ 2 דקות עוגן</button></div><details class="more"><summary>עוד</summary><div class="row wrapit mt" style="gap:8px"><button class="btn small" onclick="healInjury(${x.id})">✓ החלמתי</button><button class="btn small ghost" onclick="deleteInjury(${x.id})">🗑️ מחיקה</button></div></details></div>`; })();
  }

  let todayCard, todayRun = null;
  homeRun = null;
  const hurt = injNow.some(seriousInjury), injured = injNow.length > 0; // v4.08: any injury: one injury message, no setup asks // v4.03: strong injury: no test, no football, no 5-minute version on home
  // rest day, or already trained: the medium-injury banner is not up, so a waiting question gets its own card
  let askInj = null;
  if (hurt) { const h = injNow.filter(seriousInjury).sort((a, b) => rehabStage(a) - rehabStage(b))[0]; shownInj = h.id; }
  else if (shownInj == null) { askInj = injNow.find(x => rehabTrack(x) && stageAsks(x)) || null; if (askInj) shownInj = askInj.id; }
  const testToday = tl <= 0 && type === 'S' && !doneToday && !injured && !effortHold('test');
  const rt = restToday(), restNow = rt && (!injured || rt.sick) ? rt : null;
  if (restNow) {
    todayCard = `<span class="tag gray">היום · מנוחה</span><h2 class="mt">${esc(restNow.t)}</h2><p>${esc(restNow.why)}${restNow.sick ? ' מחר בודקים שוב איך מרגישים.' : ''}</p><button class="btn mt" id="restUndo">${restNow.health ? 'מרגיש אחרת? לעדכן' : 'בכל זאת להתאמן'}</button>`;
  } else if (doneToday && !testToday) {
    let nx = null;
    for (let i = 1; i <= 7 && !nx; i++) { const d = addDays(today, i), t = p.sched[d.getDay()]; if (t !== '-') nx = { d, t, i }; }
    const when = nx ? (nx.i === 1 ? 'מחר' : `ביום ${DAYNAMES[nx.d.getDay()]}`) : '';
    todayCard = `<span class="tag">היום · הושלם ✓</span><h2 class="mt">סיימת להיום</h2><p>${nx ? `האימון הבא: ${when} (${TYPE_NAME[nx.t]}). ` : ''}עד אז מנוחה. השרירים נבנים עכשיו.</p>`;
  } else if (testToday) {
    todayCard = `<span class="tag">היום · מבדק</span><h2 class="mt">מבדק במקום אימון כוח</h2><p>חימום קצר, ואז מקסימום מתח ומקסימום שכיבות. כ-10 דקות. התוכנית תתעדכן לפי התוצאות.</p>`;
  } else if (type === 'S') {
    const items = buildStrength();
    todayCard = `<span class="tag">היום · כוח ${abDay()}</span><h2 class="mt">אימון כוח: ${AB_NAME[abDay()]}</h2><p>${items.filter(i => i.sec === 'עיקרי').length} תרגילים · כ-${estMinutes(items)} דקות · ${phaseSets()} סטים</p>
      <button class="btn small mt" id="strInfo">📋 מה יש באימון היום</button>`;
  } else if (type === 'R') {
    // v3.57 "today's run": what you run today, adapted to injuries already, before pressing start
    const rb0 = buildRun(), ad = adaptRun(rb0, defaultCI()), rb = ad.block ? rb0 : ad.rb;
    todayRun = { rb, ch: ad.ch, block: !!ad.block };
    homeRun = todayRun;
    if (ad.block) todayCard = `<span class="tag blue">🏃 הריצה של היום</span><h2 class="mt">היום בלי ריצה</h2><p><b>${esc(ad.ch[0].t)}.</b> ${esc(ad.ch[0].why)}</p><p class="small">בלחיצה למטה: אימון כוח בלי רגליים במקום, או מנוחה.</p>`;
    else todayCard = `<span class="tag blue">${rb.walkOnly ? '🚶 היום: הליכה' : '🏃 הריצה של היום'}${rb.type === 'tt' ? ' · מבחן' : ''}</span><h2 class="mt">${rb.walkOnly ? 'הליכה מהירה במקום ריצה' : esc(rb.title) + (rb.kind === 'plan' ? ` מתוך ${RUN_PLAN.length}` : '')}</h2><p>${rb.walkOnly ? `${Math.round(rb.phases.reduce((a, p) => a + (p.s || 0), 0) / 60)} דקות הליכה מהירה. אותה שגרה, בלי הנחיתות של הריצה על הרגל.` : esc(rb.desc)}</p>${runPreviewHtml(rb, { compact: true })}
      ${(() => { const cs = ad.ch.filter(c => !(rb.walkOnly && c.t === 'הליכה מהירה במקום ריצה')).map(c => esc(c.t.replace(': ', ', '))); return cs.length ? `<div class="rp-adapt small">🎯 ${rb.walkOnly ? 'למה הליכה' : 'מותאם להיום'}: ${cs.join('. ')}.</div>` : ''; })()}
      <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="runInfo">🗺️ המסלול וכל האימון</button>${rb.kind === 'plan' && !rb.walkOnly ? '<button class="btn small ghost" id="runEasy">🚀 קל לי מדי</button>' : ''}</div>`;
  } else {
    todayCard = anchorToday
      ? `<span class="tag gray">היום · מנוחה</span><h2 class="mt">העוגן הושלם ✓</h2><p>זהו להיום. מנוחה אמיתית, והטריגר נשמר. הליכה קלה מותרת ואפילו טובה: היא לא פוגעת בהתאוששות (Saint-Maurice 2020).${(S.health || {}).back ? ' לגב: 30 דקות הליכה היום. תוכנית הליכה הורידה כמעט בחצי את חזרת כאבי הגב (Pocovi 2024).' : ''}</p>`
      : `<span class="tag gray">היום · מנוחה</span><h2 class="mt">יום מנוחה + עוגן של 2 דקות</h2><p>השרירים נבנים במנוחה. אבל ${esc(p.when)} עושים 2 דקות של עוגן: קיצור כף רגל ומתיחת כופף ירך. ככה הטריגר קורה כל יום וההרגל נבנה מהר יותר, גם עם 3 אימונים בשבוע.</p>`;
  }
  const restAnchor = type === '-' && !doneToday && !anchorToday;
  // One clear, specific action: naming the exact workout raises follow-through more than a generic "start".
  const primaryLabel = testToday ? '▶ התחל מבדק' : restAnchor ? '⚓ עוגן יומי: 2 דקות' : type === 'R' ? (todayRun && todayRun.block ? '💪 מה עושים במקום' : todayRun && todayRun.rb.phases.every(p => p.k === 'walk') ? '▶ התחל הליכה' : '▶ התחל ריצה') : type === 'S' ? '▶ התחל אימון כוח' : 'אימון כוח בכל זאת';
  const whyLine = p.why || (p.whyChips[0] || '');
  const showGo = !restNow && !((doneToday && !testToday) || (type === '-' && anchorToday));
  const testDue = tl <= 0 && !testToday && !injured && !restNow && !effortHold('test');

  appEl.innerHTML = `<div class="wrap">
    <div class="mb"><h1>היי${p.name ? ' ' + esc(p.name) : ''} 👋</h1>
      <div class="hchips"><span class="hchip${!doneToday && type !== '-' ? ' dim' : ''}" data-info="streak">🔥 רצף <b>${ci.chain}</b>${st.freezes ? ` · 🧊${st.freezes}` : ''}</span>${injured || newbie() ? '' : `<span class="hchip" data-info="phase">🎖️ שלב <b>${elitePhase()}</b>/4 · ${ELITE[elitePhase() - 1].name}</span>`}${injured || restNow ? '' : fbChip()}${injured || restNow || newbie() ? '' : `<button class="hchip" id="testChip">📊 מבדק ${testWhenTxt()}</button>`}<button class="hchip" onclick="reportInjury()">🩹 כואב לי</button></div></div>
    ${hurt && !restNow ? injHeroHtml(injNow) : `${injured && type !== '-' && !doneToday && !restNow ? banner : ''}<div class="card hero">${restNow ? '' : `<div class="small muted mb">${esc(p.when)}, ${esc(p.where)}: ${type === '-' ? 'עוגן של 2 דקות.' : 'אני מתאמן.'}</div>`}${todayCard}
      ${showGo ? `<button class="btn primary mt" id="go">${primaryLabel}</button>` : ''}
      ${!doneToday && type !== '-' && !testToday && !injured && !restNow ? '<button class="btn sub" id="mini">יום קשה? גרסת 5 דקות</button>' : ''}
      ${showGo && whyLine ? `<p class="whyline">זוכר למה? <b>"${esc(whyLine)}"</b></p>` : ''}
      ${testDue && !doneToday ? '<p class="small acc center" style="margin:10px 0 0">📊 הגיע זמן מבדק. הוא נמצא ב"עוד אפשרויות".</p>' : ''}
      <details class="more"><summary>עוד אפשרויות</summary>
        ${doneToday || restNow ? '' : `<div class="small muted">${type === '-' ? 'רוצה בכל זאת להתאמן?' : 'אימון אחר במקום:'}</div><div class="row wrapit mt" style="gap:8px"><button class="btn small" id="altS">💪 כוח</button><button class="btn small" id="altR">🏃 ריצה</button><button class="btn small" id="altF">🛰️ ריצה חופשית</button></div>`}
        ${testDue ? `<button class="btn mt" id="test">📊 מבדק: מתח + שכיבות</button>${hardYesterday() ? '<p class="small muted" style="margin:8px 0 0">אתמול היה אימון קשה. מבדק אחרי יום מנוחה נותן מספר מדויק יותר.</p>' : ''}` : ''}
        ${fbOn() && !injured && !restNow ? '<button class="btn mt" id="altFifa">⚽ חימום לפני כדורגל (5 דקות)</button>' : ''}
        <button class="btn ghost mt" id="logOther">✍️ התאמנתי במקום אחר: לרשום אימון</button>
      </details>
    </div>`}
    ${askInj ? `<div class="card"><h3>🩹 שיקום</h3>${stageNextHtml(askInj)}</div>` : ''}
    ${restNow ? '' : hintHtml({ type, injured, done: doneToday, test: testToday, freezes: st.freezes || 0 })}
    ${modeBanner() /* a mode that is on (light week, extra set) always keeps its off button here, outside the queue */}
    ${restNow ? topBanners([backupBanner()]) : topBanners([
      // order: things that ask you to act or have a way out first, general encouragement after
      loadBanner(), fatigueBanner(), injured ? '' : unlockBanner(),
      injured && type !== '-' && !doneToday ? '' : banner,
      restartBanner(), streak7Banner(), freshStartBanner(), suggestBanner(),
      remindMove() != null ? `<div class="banner small"><b>⏰ אתה מתאמן בדרך כלל בסביבות ${remindMove()}:00</b>, והתזכורת ב-${pad(S.profile.remind.h)}:${pad(S.profile.remind.m)}. תזכורת קצת לפני השעה האמיתית מחזקת את ההרגל (Wood 2016).<div class="row wrapit mt" style="gap:8px"><button class="btn small" id="rmY">להזיז ל-${pad(Math.max(0, remindMove() - 1))}:30</button><button class="btn small ghost" id="rmN">להשאיר</button></div></div>` : '',
      injured ? '' : fbBanner(), backupBanner()
    ], (injured ? [] : [parqBanner(), weekPlanBanner(), bodyBanner(), whyBanner()]), [banner && injNow.length && type !== '-' && !doneToday ? '' : staleBanner(), streakBanner(ci), copingBanner(), hardBanner()])}
    <div class="card"><h3>השבוע</h3>${weekStrip()}
      <div class="hr"></div>
      ${ci.chain === 0 && ci.best > 0
        ? `<div class="row sp"><div><div class="small muted">רצף חדש</div><div class="big acc">0</div></div><div class="grow small muted" style="padding-inline-start:14px">האימון הבא פותח רצף חדש, ו-5 דקות מספיקות. השיא שלך: <b>${ci.best}</b>. אתה יודע לעשות את זה.</div></div>`
        : `<div class="row sp"><div><div class="small muted">הרצף שלך</div><div class="big acc">${ci.chain}</div></div><div class="grow small muted" style="padding-inline-start:14px">${hurt ? 'ימי אימון ברצף. 🧊 מוקפא בזמן הפציעה: לא עולה ולא נשבר עד שלב 3 (חיזוק).' : 'ימי אימון ברצף. רק שני פספוסים צמודים שוברים אותו. מנוחה לא שוברת.'}${ci.best > ci.chain ? `<br>שיא: ${ci.best}` : ''}</div></div>`}
      ${injured || newbie() ? "" : streakGoalHtml(ci)}
    </div>
    ${gibCard()}
    <div class="card" id="goalsCard"><h3>🎯 המטרות שלך</h3>
      <div class="exg"><div class="row sp small"><span><b>${ms.n} מתח</b> · ${esc(ms.t)}</span><span><b>${bp}</b> / ${ms.n}</span></div><div class="bar"><i style="width:${Math.min(100, bp / ms.n * 100)}%"></i></div></div>
      ${newbie() ? '' : moreGoalsHtml()}
      ${tl > 0 ? `<p class="small mt">מבדק הבא ${testWhenTxt()}</p>` : ''}
      <details class="more habitfold"><summary>${dayIdx > 66 ? '🧠 עברת 66 יום: ההרגל בנוי' : `בניית הרגל: יום ${dayIdx} מתוך 66`}</summary>
      <p class="small">הרגל נהיה אוטומטי אחרי כ-66 יום בממוצע. מה שבונה אותו זה שהטריגר קורה כמעט כל יום: אימון או עוגן של 2 דקות.</p>${habitGrid()}
      <div class="legend small muted"><span><i class="f"></i>אימון</span><span><i class="a"></i>עוגן</span><span><i class="r"></i>מנוחה</span><span><i class="p"></i>פספוס</span><span><i class="x"></i>מוצדק / הקפאה</span></div></details></div>
    ${weightDrop() ? `<div class="banner small">המשקל ירד מ-${weightDrop().from} ל-${weightDrop().to} ק״ג בחודש האחרון. ירידה מהירה עם הרבה אימונים יכולה להיות סימן שאתה לא אוכל מספיק, וזה פוגע בגדילה, בעצמות ובהתקדמות (RED-S). כדאי לאכול יותר, ואם זה ממשיך, לדבר עם רופא.</div>` : ''}
    ${weekSummaryCard()}
    ${injured && type !== '-' && !doneToday && activeInjuries().length === 1 ? '' : injuryCard(shownInj)}
    <div class="card tipnote"><div class="row sp"><div class="small muted">טיפ להיום</div><button class="btn small ghost" id="tipNext" style="width:auto;margin:0">עוד טיפ ‹</button></div><p id="tipT" style="margin:6px 0 0;color:var(--text)">${esc(personalTip(TIPS[tipIdx()]))}</p></div>
  </div>`;
  wireHints(); wireSuggest(); wireStale(); wireModes(); wireStreak(ci); wireCoping(); wireHard();
  if ($('#unlockOk')) $('#unlockOk').onclick = () => { S.flags.unlockSeen = 1; save(); render(); };
  if ($('#parqGo')) $('#parqGo').onclick = openParq;
  if ($('#parqLater')) $('#parqLater').onclick = () => { S.flags.parqAsk = dk(); save(); render(); };
  if ($('#wkOk')) $('#wkOk').onclick = () => { S.flags.planWk = weekKey(new Date()); save(); render(); };
  if ($('#wkEdit')) $('#wkEdit').onclick = () => { S.flags.planWk = weekKey(new Date()); save(); setTab('settings'); };
  if ($('#bodyGo')) $('#bodyGo').onclick = () => { S.flags.bodyAsk = dk(); save(); setTab('settings'); };
  if ($('#bodyLater')) $('#bodyLater').onclick = () => { S.flags.bodyAsk = dk(); save(); render(); };
  if ($('#whyOk')) $('#whyOk').onclick = () => { S.flags.whyAt = dk(); save(); render(); };
  if ($('#whyEdit')) $('#whyEdit').onclick = () => { S.flags.whyAt = dk(); save(); setTab('settings'); };
  if ($('#rmY')) $('#rmY').onclick = () => { const h = remindMove(); S.profile.remind.h = Math.max(0, h - 1); S.profile.remind.m = 30; S.flags.remindMoved = h; save(); syncReminder(); render(); toast('התזכורת הוזזה.', 2200); };
  if ($('#rmN')) $('#rmN').onclick = () => { S.flags.remindMoved = remindMove(); save(); render(); };
  if ($('#shareWk')) $('#shareWk').onclick = () => { const t = $('#weekSum').innerText.split('\n').slice(0, 7).join(' ').replace(/\s+/g, ' '); navigator.share({ text: 'השבוע שלי באימונים: ' + t }).catch(() => {}); };
  setTimeout(askSkipReason, 500);
  if ($('#injAnchor')) $('#injAnchor').onclick = () => preStart('anchor');
  if ($('#injRehab')) $('#injRehab').onclick = () => preStart('rehab');
  if ($('#acuteOk')) $('#acuteOk').onclick = () => { injNow.filter(acutePhase).map(a => injuries().find(i => i.id === a.id) || a).forEach(y => { y.acuteOk = dk(); y.stageAt = dk(); }); save(); render(); toast('מעולה. מהיום: שלב 1, תנועה עדינה בלי כאב.', 3000); };
  if ($('#acuteNo')) $('#acuteNo').onclick = () => { injNow.filter(acutePhase).map(a => injuries().find(i => i.id === a.id) || a).forEach(y => { y.checked = dk(); }); save(); render(); toast(daysAgo(injNow.find(acutePhase).d) >= 5 ? 'כבר כמה ימים וזה לא יורד. כדאי להראות לרופא.' : 'ממשיכים במנוחה. נשאל שוב מחר.', 3500); };
  if ($('#injStr')) $('#injStr').onclick = () => preStart('strength');
  if ($('#bkNow')) $('#bkNow').onclick = exportBackup;
  if ($('#bkLater')) $('#bkLater').onclick = () => { S.flags.backupSnooze = dk(); save(); render(); };
  if ($('#fbPlayed')) $('#fbPlayed').onclick = togglePlayed;
  if ($('#testChip')) $('#testChip').onclick = testInfoModal;
  if ($('#runInfo') && todayRun) $('#runInfo').onclick = () => todayRunSheet(todayRun.rb, todayRun.ch);
  if ($('#strInfo')) $('#strInfo').onclick = () => strengthPreviewModal();
  if ($('#runEasy')) $('#runEasy').onclick = runLevelSheet;
  if ($('#tipNext')) $('#tipNext').onclick = () => { tipOff++; $('#tipT').textContent = personalTip(TIPS[tipIdx()]); };
  if ($('#restUndo')) $('#restUndo').onclick = () => preStart(type === 'R' ? 'run' : 'strength');
  if ($('#altFifa')) $('#altFifa').onclick = () => preStart('fifa');
  if ($('#fbSkip')) $('#fbSkip').onclick = () => { S.flags.fbIntro = true; save(); render(); };
  if ($('#go')) $('#go').onclick = () => { preStart(testToday ? 'test' : restAnchor ? 'anchor' : type === 'R' ? 'run' : 'strength'); };
  if ($('#mini')) $('#mini').onclick = () => preStart('mini');
  if ($('#altS')) $('#altS').onclick = () => preStart('strength');
  if ($('#altR')) $('#altR').onclick = () => preStart('run');
  if ($('#altF')) $('#altF').onclick = () => preStart('free');
  $('#logOther').onclick = logOtherWorkout;
  if ($('#test')) $('#test').onclick = () => preStart('test');
}
// Log a workout done elsewhere (gym, friends, PE class) so the chain reflects reality.
function logOtherWorkout(pre) {
  const types = [['strength', '💪 כוח'], ['run', '🏃 ריצה'], ['other', '⚽ ספורט אחר / שיעור ספורט']];
  const dayOpts = [0, 1, 2, 3, 4, 5, 6].map(n => { const d = addDays(new Date(), -n); return [dk(d), n === 0 ? 'היום' : n === 1 ? 'אתמול' : `יום ${DAYNAMES[d.getDay()]}`]; });
  let type = 'other', date = typeof pre === 'string' && dayOpts.some(o => o[0] === pre) ? pre : dk(), mins = 30;
  modal(`<h2>לרשום אימון</h2><p>התאמנת עם חברים, בחדר כושר או בשיעור ספורט? זה נחשב, והרצף צריך לדעת.</p>
    <label class="f">מה עשית?</label><div id="lt">${types.map(([k, t]) => `<button class="chip ${k === type ? 'on' : ''}" data-t="${k}">${t}</button>`).join('')}</div>
    <label class="f">מתי?</label><div id="ld">${dayOpts.map(([k, t]) => `<button class="chip ${k === date ? 'on' : ''}" data-d="${k}">${t}</button>`).join('')}</div>
    <label class="f">כמה דקות?</label><input type="number" id="lm" min="5" max="240" value="30" inputmode="numeric">
    <button class="btn primary mt" id="lsave">רשום</button><button class="btn ghost" id="lc">ביטול</button>`, m => {
    $$('#lt .chip', m).forEach(c => c.onclick = () => { type = c.dataset.t; $$('#lt .chip', m).forEach(x => x.classList.toggle('on', x === c)); });
    $$('#ld .chip', m).forEach(c => c.onclick = () => { date = c.dataset.d; $$('#ld .chip', m).forEach(x => x.classList.toggle('on', x === c)); });
    $('#lc', m).onclick = closeModal;
    $('#lsave', m).onclick = () => {
      mins = Math.min(240, Math.max(5, parseInt($('#lm', m).value, 10) || 30));
      const xp = didOn(date) ? 5 : 15;
      S.sessions.push({ date, type, mins, rating: 'ok', logged: true, xp });
      S.sessions.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
      S.xp += xp;
      const badges = checkBadges();
      save(); syncReminder(); closeModal(); render();
      toast(`נרשם ✓${badges.length ? ' · תג חדש: ' + badges[0].t : ''}`, 3200);
    };
  });
}
// ---------- backup ----------
// Data lives only on the phone. Export shares a text copy (WhatsApp to yourself, Drive, email).
// v4.18: the text is compressed. As plain JSON one 5 km map was ~28,000 characters: WhatsApp cuts a message at
// 65,536, and a very long text cannot be shared at all, so a runner's backup was broken without anyone knowing.
// Everything except old maps always goes in; the newest maps fill the space that is left.
const BK_TAG = 'CHOZER2:', BK_MAX = 60000;
async function gzText(str) {
  const b = new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let o = ''; for (let i = 0; i < b.length; i += 8192) o += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(o);
}
async function ungzText(b64) {
  const raw = atob(b64), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
// a map as columns of differences: neighbours are close, so this shrinks far better than rows
function packTrack(t) { return Array.from({ length: 7 }, (_, j) => { let last = 0; return t.map(q => { const v = q[j]; if (v == null) return null; const d = v - last; last = v; return d; }); }); }
function unpackTrack(c) { const last = c.map(() => 0); return c[0].map((_, i) => c.map((col, j) => col[i] == null ? null : (last[j] += col[i]))); }
async function buildBackup() {
  const st = Object.assign({}, S); delete st.active;
  const all = loadTracks(), ids = Object.keys(all).sort().reverse(), zip = typeof CompressionStream === 'function';
  const make = async n => {
    const some = ids.slice(0, n);
    if (!zip) return JSON.stringify(Object.assign({}, st, { _tracks: Object.fromEntries(some.map(k => [k, all[k]])) }));
    return BK_TAG + await gzText(JSON.stringify(Object.assign({}, st, { _packed: Object.fromEntries(some.map(k => [k, packTrack(all[k])])) })));
  };
  let txt = await make(ids.length), n = ids.length;
  if (txt.length > BK_MAX) { // the most maps that still fit
    let lo = 0, hi = ids.length; txt = await make(0); n = 0;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1, t = await make(mid); if (t.length <= BK_MAX) { lo = n = mid; txt = t; } else hi = mid; }
  }
  return { txt, maps: n, left: ids.length - n };
}
// Reads the new text, and the plain JSON of older versions. An old text that was cut in the middle of the maps
// still holds everything else, because the maps came last.
async function readBackup(input) {
  const s = String(input).trim(), m = /CHOZER2:([A-Za-z0-9+/=\s]+)/.exec(s);
  let d, cut = false;
  if (m) { d = JSON.parse(await ungzText(m[1].replace(/\s+/g, ''))); const p = d._packed || {}; delete d._packed; d._tracks = Object.fromEntries(Object.keys(p).map(k => [k, unpackTrack(p[k])])); }
  else { const j = s.slice(Math.max(0, s.indexOf('{'))); try { d = JSON.parse(j); } catch (e) { const at = j.lastIndexOf(',"_tracks":'); if (at < 0) throw e; d = JSON.parse(j.slice(0, at) + '}'); cut = true; } }
  if (!d || typeof d !== 'object' || !d.v) throw new Error('not a backup');
  // every field the app knows must keep its type (array stays array, object stays object)
  const def = JSON.parse(JSON.stringify(S));
  for (const k in d) if (k !== '_tracks' && k in def && def[k] !== null && d[k] !== null && (Array.isArray(def[k]) !== Array.isArray(d[k]) || typeof def[k] !== typeof d[k])) throw new Error('field ' + k);
  if (!Array.isArray(d.sessions)) throw new Error('no sessions');
  const tr = d._tracks; delete d._tracks; delete d.active;
  return { d, tr: tr && typeof tr === 'object' && !Array.isArray(tr) ? tr : null, cut };
}
async function exportBackup() {
  let b; try { b = await buildBackup(); } catch (e) { toast('הגיבוי לא נוצר. אפשר לנסות שוב.', 3500); return; }
  const shell = !!(window.Android && Android.share);
  if (shell) try { Android.share(b.txt); } catch (e) { toast('השיתוף לא נפתח. אפשר לנסות שוב.', 3500); return; }
  const left = b.left ? `<p class="small">בפנים: כל האימונים, המבדקים וההגדרות, ומפות של ${b.maps} הריצות האחרונות. ${b.left === 1 ? 'מפה ישנה אחת לא נכנסה' : `${b.left} מפות ישנות לא נכנסו`}, כדי שהטקסט לא ייחתך בוואטסאפ. הזמן והמרחק של הריצות האלה כן בפנים.</p>` : '';
  const done = () => { S.flags.lastBackup = dk(); S.flags.bk2 = true; save(); closeModal(); if (!renderBroke && !$('#ov')) render(); toast('הגיבוי נרשם'); };
  // the phone does not tell the app whether the message was really sent, so the app asks
  modal(shell ? `<h2>הגיבוי נשלח?</h2><p>זה טקסט אחד ארוך. כדי לשחזר, מעתיקים את כולו ומדביקים בהגדרות.</p>${left}
    <button class="btn primary" id="bkY">כן, הוא שמור אצלי</button><button class="btn ghost" id="bkN">עוד לא</button>`
    : `<h2>גיבוי</h2><p>מעתיקים את כל הטקסט ושומרים אותו במקום בטוח.</p>${left}<textarea id="bkT" readonly aria-label="טקסט הגיבוי" dir="ltr" style="min-height:160px">${esc(b.txt)}</textarea>
    <button class="btn primary mt" id="bkY">שמרתי</button><button class="btn ghost" id="bkN">עוד לא</button>`, m => {
    $('#bkY', m).onclick = done; $('#bkN', m).onclick = () => closeModal();
  });
}
// Paste, look at what is inside, and only then replace.
function restoreSheet() {
  modal(`<h2>שחזור מגיבוי</h2><p>מדביקים כאן את כל טקסט הגיבוי, מההתחלה עד הסוף.</p><textarea id="impT" aria-label="טקסט הגיבוי" style="min-height:140px"></textarea><p class="small" id="impE" role="alert" style="color:var(--bad)"></p><button class="btn primary" id="doImp">המשך</button><button class="btn ghost" id="c">ביטול</button>`, m => {
    $('#c', m).onclick = () => closeModal();
    $('#doImp', m).onclick = async () => {
      let r; const v = $('#impT', m).value;
      if (!v.trim()) { $('#impE', m).textContent = 'עוד אין כאן טקסט.'; return; }
      try { r = await readBackup(v); } catch (e) { $('#impE', m).textContent = 'הטקסט לא שלם או שהוא לא גיבוי של האפליקציה. צריך להעתיק את כולו, כולל הסוף. שום דבר לא השתנה.'; return; }
      const cnt = l => l.length === 1 ? 'אימון אחד' : `${l.length} אימונים`, last = r.d.sessions.length ? r.d.sessions[r.d.sessions.length - 1].date.split('-').reverse().slice(0, 2).join('/') : '';
      const maps = r.tr ? Object.keys(r.tr).length : 0;
      modal(`<h2>להחליף את הנתונים?</h2><p>בגיבוי: <b>${cnt(r.d.sessions)}</b>${last ? `, האחרון ב-${last}` : ''}${maps ? `, ו${maps === 1 ? 'מפת ריצה אחת' : `-${maps} מפות ריצה`}` : ''}.${S.sessions.length ? ` בטלפון עכשיו: <b>${cnt(S.sessions)}</b>. מה שבטלפון יוחלף.` : ''}</p>${r.cut ? '<p class="small">הטקסט נחתך באמצע המפות. כל השאר שלם, אבל המפות לא ישוחזרו.</p>' : ''}
        <button class="btn primary" id="impY">כן, להחליף</button><button class="btn ghost" id="impN">ביטול</button>`, m2 => {
        $('#impN', m2).onclick = () => closeModal();
        $('#impY', m2).onclick = () => {
          try { localStorage.setItem(KEY, JSON.stringify(r.d)); } catch (e) { toast('אין מקום בטלפון, אז שום דבר לא השתנה.', 4000); return; }
          let note = 'שוחזר בהצלחה';
          if (r.tr) try { localStorage.setItem(TRACK_KEY, JSON.stringify(Object.assign(loadTracks(), r.tr))); } catch (e2) { note = 'שוחזר, אבל לא היה מקום למפות'; }
          S = load(); C(); closeModal(true); renderBroke = null; tab = 'home'; syncReminder(); render(); toast(note, 3200);
        };
      });
    };
  });
}
function backupAge() {
  const n = daysBetween(parseDk(S.flags.lastBackup), new Date());
  return n === 0 ? 'היום' : n === 1 ? 'אתמול' : `לפני ${n} ימים`;
}
// Home nudge: after real progress exists (5 training days), once a month without a backup; "not now" waits 2 weeks.
function backupBanner() {
  const last = S.flags.lastBackup, snooze = S.flags.backupSnooze;
  if (trainDays() < 5) return '';
  // a backup from before 4.18 with a lot of maps in it was probably cut
  const cut = last && !S.flags.bk2 && (localStorage.getItem(TRACK_KEY) || '').length > 45000;
  if (last && !cut && daysBetween(parseDk(last), new Date()) < 30) return '';
  if (snooze && daysBetween(parseDk(snooze), new Date()) < 14) return '';
  return `<div class="banner"><b>💾 ${cut ? 'כדאי לגבות שוב.' : last ? `הגיבוי האחרון היה ${backupAge()}.` : 'עוד לא גיבית.'}</b><br>${cut ? 'הגיבוי הקודם כנראה נחתך, כי מפות הריצה היו ארוכות מדי להודעה. עכשיו הוא קצר ונשלח שלם.' : 'כל ההתקדמות שמורה רק בטלפון. גיבוי לוקח 10 שניות: שולחים לעצמך הודעה בוואטסאפ או שומרים בדרייב.'}<div class="row mt" style="gap:8px"><button class="btn small" id="bkNow">לגבות עכשיו</button><button class="btn small ghost" id="bkLater">לא עכשיו</button></div></div>`;
}
function weekStrip() {
  const today = new Date(), sun = addDays(today, -today.getDay());
  return `<div class="week">${Array.from({ length: 7 }, (_, i) => {
    const d = addDays(sun, i), k = dk(d), t = schedFor(d)[i];
    const did = didOn(k), past = d < parseDk(dk(today)), isToday = k === dk(today);
    const beforeStart = S.profile.start && d < startDate();
    const anc = (S.anchors || []).includes(k);
    const exc = !did && excused(k), cov = !did && covered(k);
    const cls = did ? 'done' : anc ? 'anchor' : (t !== '-' && past && !beforeStart && !exc && !cov ? 'miss' : '');
    return `<div class="day ${cls} ${isToday ? 'today' : ''}" data-k="${k}"><b>${DAYS[i]}</b>${did ? '✓' : anc ? '⚓' : exc ? '🛌' : cov ? '🧊' : TYPE_NAME[t]}</div>`;
  }).join('')}</div>`;
}
function habitGrid() {
  const start = startDate(), n = daysBetween(start, new Date());
  return `<div class="habit">${Array.from({ length: 66 }, (_, i) => {
    const k = dk(addDays(start, i));
    const d = addDays(start, i);
    const c = didOn(k) ? 'f' : (S.anchors || []).includes(k) ? 'a' : i < n ? (!isSched(d) ? 'r' : excused(k) || covered(k) ? 'x' : 'p') : '';
    return `<i class="${c} ${i === n ? 't' : ''}" data-k="${k}" data-i="${i}" aria-label="יום ${i + 1}: ${{ f: 'אימון', a: 'עוגן', p: 'פספוס', r: 'מנוחה', x: 'לא נחשב פספוס' }[c] || 'עוד לא הגיע'}${i === n ? ' (היום)' : ''}"></i>`;
  }).join('')}</div>`;
}

// ---------- workout builders ----------
// Notes shown on the exercise screen when a body limit applies.
const WRIST_NOTE = 'שורש כף יד: על אגרופים או על ידיות/משקולות, כך שהשורש נשאר ישר. כאב חד, עוצרים.';
const SHOULDER_NOTE = 'כתף: תנועה בשליטה, בלי לקפוץ ובלי להתנדנד. כאב חד בכתף, עוצרים את התרגיל.';
const BACK_NOTE = 'גב: אגן ובטן נעולים, הגב לא מתקשת. כאב בגב? טווח קטן יותר או מדלגים.';
// Strength days alternate A (legs, pelvis, lower back) and B (shoulders, core, wrist).
// Pull-ups and push-ups are in every session: they are the main goal and the selection standard.
// Weighted lifts: start light; +1 kg after a session where every set reached the target reps, otherwise
// the same weight (double progression). Cap: 30% of body weight.
// Age in whole years from the birth date in settings; null when not set.
function age() {
  const b = S.profile.birth; if (!b) return null;
  const d = parseDk(b), n = new Date();
  return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
}
// Load caps: more conservative until 18 (still growing; no research on heavy loading in teens), adult values after.
// ---------- personal numbers from age, weight and height ----------
// Sleep need by age (AASM 2016 consensus: 13-18 -> 8-10 h; adults -> 7+ h, 7-9 recommended).
function sleepNeed() { const a = age(); return a == null || a < 18 ? '8-10' : '7-9'; }
// Daily protein for muscle gain: ~1.6 g/kg/day, spread over meals (Morton et al. 2018 meta-analysis).
function proteinG() { return Math.round((S.profile.weight || 60) * 1.6); }
// Max heart rate estimate (Tanaka 2001: 208 - 0.7 x age); easy running stays under ~75% of it.
function easyHr() { const a = age(); return a == null ? null : Math.round((208 - 0.7 * a) * 0.75); }
function personalTip(t) {
  if (t === '{SLEEP}') return `שינה של ${sleepNeed()} שעות בלילה בגילך נותנת יותר כוח ופחות פציעות (AASM).`;
  if (t === '{PROTEIN}') return `חלבון: 1.6 גרם לק״ג גוף ביום${S.profile.weight ? `, אצלך בערך ${proteinG()} גרם` : `. במשקל 60 ק״ג זה בערך ${proteinG()} גרם`}. הכי טוב בחלוקה ל-4 ארוחות של כ-${Math.round((S.profile.weight || 60) * 0.4)} גרם (Schoenfeld & Aragon 2018). ביצים, עוף, קטניות, מוצרי חלב.`;
  return t;
}
// Body history: every change of weight or height in settings is kept with its date.
function bodyHist() { return S.profile.hist || []; }
function recordBody() {
  const h = S.profile.hist = S.profile.hist || [], d = dk(), e = { date: d, kg: S.profile.weight || null, cm: S.profile.height || null };
  if (h.length && h[h.length - 1].date === d) h[h.length - 1] = e; else h.push(e);
}
// Growth spurt: about 7+ cm a year is the fast-growth window when growing bones and tendon attachments
// are most injury-prone; jump and sprint volume goes down meanwhile (van der Sluis 2014; Johnson 2020).
function growthSpurt() {
  const h = bodyHist().filter(e => e.cm), last = h[h.length - 1];
  if (!last || daysAgo(last.date) > 200) return false;
  const old = h.filter(e => daysBetween(parseDk(e.date), parseDk(last.date)) >= 90 && daysBetween(parseDk(e.date), parseDk(last.date)) <= 400).pop();
  if (!old) return false;
  const yrs = daysBetween(parseDk(old.date), parseDk(last.date)) / 365;
  return (last.cm - old.cm) / yrs >= 7;
}
// Fast weight loss (5%+ in about a month) can mean too little food for the training: energy deficiency
// hurts growth, bones and hormones (RED-S, IOC consensus 2023).
function weightDrop() {
  const h = bodyHist().filter(e => e.kg), last = h[h.length - 1];
  if (!last || daysAgo(last.date) > 30) return null;
  const old = h.filter(e => daysBetween(parseDk(e.date), parseDk(last.date)) <= 40 && e !== last)[0];
  return old && (old.kg - last.kg) / old.kg >= 0.05 ? { from: old.kg, to: last.kg } : null;
}
function adult() { const a = age(); return a != null && a >= 18; }
function wKg(ex, reps) {
  const last = S.sessions.filter(s => s.wkg && s.wkg[ex]).slice(-1)[0];
  const cap = Math.round((S.profile.weight || 60) * (adult() ? 0.4 : 0.25));
  if (!last) return 2;
  const w = last.wkg[ex], log = (last.log && last.log[ex]) || [];
  const hit = log.length >= w.sets && log.every(v => v >= w.reps);
  // at most one kilo a week: tendons adapt slower than muscle
  const hist = S.sessions.filter(s => s.wkg && s.wkg[ex]);
  const raised = hist.filter((s, i) => i && s.wkg[ex].kg > hist[i - 1].wkg[ex].kg).slice(-1)[0];
  const recent = raised && daysAgo(raised.date) < 7;
  return Math.min(cap, w.kg + (hit && !recent ? 1 : 0));
}
function buildStrength() {
  const n = phaseSets(), pt = pullTargets(), H = S.health || {}, ph = strPhase(), day = abDay();
  const W = 'חימום', K = 'ליבה (McGill)', M = 'עיקרי', C = 'שחרור';
  const main = ph >= 4 ? n + 1 : n; // elite phase: 4 sets of pull-ups and push-ups
  const it = [{ ex: 'march', sec: W, secs: 60, sets: 1, rest: 0 }];
  if (H.back) it.push({ ex: 'catcamel', sec: W, reps: 6, sets: 1, rest: 0 });
  it.push({ ex: 'armcircle', sec: W, secs: 30, sets: 1, rest: 0 });
  if (H.wrist) it.push({ ex: 'wristprep', sec: W, secs: 40, sets: 1, rest: 0 });
  it.push({ ex: 'squat', sec: W, reps: 10, sets: 1, rest: 15 });
  if (hasBar()) it.push(H.shoulder ? { ex: 'scappull', sec: W, reps: 6, sets: 1, rest: 30, note: SHOULDER_NOTE } : { ex: 'hang', sec: W, secs: [0, 20, 30, 40, 45][ph] || 20, sets: 1, rest: 30 });
  // McGill "big 3" before the main work: short holds, fixed dose that grows with the phase.
  if (H.back) {
    const hold = [0, 20, 30, 40, 45][ph], reps = [0, 5, 6, 8, 8][ph];
    it.push(
      { ex: 'curlup', sec: K, reps, sets: 1, rest: 10, note: 'כל חזרה: החזקה של 8 שניות.' + (new Date().getHours() < 9 ? ' קמת לפני פחות משעה? מדלגים על התרגיל הזה: בבוקר הדיסקים מלאים נוזל ורגישים לכפיפה (Snook 1998).' : '') },
      { ex: 'sideplank', sec: K, secs: hold, sets: 1, sides: true, rest: 10 },
      { ex: 'birddog', sec: K, reps: Math.max(4, reps - 1), sets: 1, rest: 10, note: 'כל חזרה: החזקה של 8 שניות.' }
    );
  }
  // Explosive work comes first in the main block, while fresh (low volume, full quality).
  if (ph >= 2 && day === 'A') it.push({ ex: 'broadjump', sec: M, reps: tgt('broadjump', 3), sets: growthSpurt() ? 1 : 3, rest: 60, note: growthSpurt() ? 'אתה בתקופת גדילה מהירה: סט קפיצות אחד בלבד, כדי לשמור על הברכיים והעקבים.' : 'כל קפיצה במאמץ מלא, נחיתה רכה. עייפים? מסיימים.' });
  if (!hasBar()) it.push({ ex: 'tablerow', sec: M, reps: tgt('tablerow', 8), sets: main, rest: 75, note: NOBAR_NOTE, amrap: true });
  else if (pt.neg) it.push({ ex: 'negative', sec: M, reps: pt.negFixed ? 3 : tgt('negative', pt.negReps), sets: pt.negFixed ? 2 : n, rest: 75, note: H.shoulder ? SHOULDER_NOTE : '' });
  // After 15 tested pull-ups, day A turns heavy: weighted pull-ups for strength; day B stays high-rep toward 30.
  if (hasBar() && testedPull() >= 15 && day === 'A') { const kg = wKg('wpullup', 5); it.push({ ex: 'wpullup', sec: M, reps: 5, sets: 4, rest: 150, kg, note: `משקל: ${kg} ק״ג בתיק על הגב. השלמת 5 חזרות בכל הסטים? בפעם הבאה קילו אחד יותר.` }); }
  else if (pt.pull && hasBar()) it.push({ ex: 'pullup', sec: M, reps: tgt('pullup', pt.pullReps), sets: main, rest: 120, amrap: true, note: [H.shoulder ? 'בלי קיפינג ובלי נדנוד. כתפיים למטה לפני כל חזרה.' : '', lastTest().pull < 5 ? 'מותר באחיזה הפוכה (כפות ידיים אליך): קלה יותר ובונה את אותה משיכה (Youdas 2010).' : ''].filter(Boolean).join(' ') });
  { const pu = it.find(x => x.ex === 'pullup'); if (pu && pu.reps === 1 && !growthSpurt()) { pu.sets = pu.sets * 2; pu.reps = 1; pu.rest = 45; pu.amrap = false; pu.note = [pu.note, 'סטים של חזרה אחת עם מנוחה קצרה: יותר חזרות איכותיות בסך הכל מאשר כמה סטים עד כשל (Tufano 2017).'].filter(Boolean).join(' '); } }
  it.push({ ex: 'pushup', sec: M, reps: tgt('pushup', pt.pushReps), sets: main, rest: 90, amrap: true, note: [H.wrist ? WRIST_NOTE : '', lastTest().push < 5 ? 'עד שעושים 5 רגילות: ידיים על ספה או שולחן יציב (שיפוע). זה בונה את אותו כוח (Kotarsky 2018).' : '', '2 שניות בירידה, למטה עד שהחזה כמעט נוגע.', tgt('pushup', pt.pushReps) >= 30 ? 'יותר מ-30? שים רגליים על כיסא: סטים ארוכים מאוד בונים פחות כוח לכל דקה (Schoenfeld 2017).' : ''].filter(Boolean).join(' ') });
  // Dips once push-ups are solid (15+), and not while the shoulder is flagged in phase 1.
  if (recentBestSet('dips') >= 15 && day === 'A') { const kg = wKg('wdips', 6); it.push({ ex: 'wdips', sec: M, reps: 6, sets: 3, rest: 120, kg, note: `משקל: ${kg} ק״ג בתיק על הגב. השלמת 6 חזרות בכל הסטים? בפעם הבאה קילו אחד יותר.` }); }
  else if (day === 'A' && lastTest().push >= 15 && (!H.shoulder || ph >= 2)) it.push({ ex: 'dips', sec: M, reps: tgt('dips', 5), sets: n, rest: 75, note: 'בבית: פינת שיש של 90°, יציבה ויבשה. ירידה עד שהכתף מעט מתחת למרפק, לא עמוק יותר.' + (H.shoulder ? ' ' + SHOULDER_NOTE : '') });
  if (day === 'A') {
    it.push(
      { ex: 'split', sec: M, reps: tgt('split', 8), sets: n, rest: 45 },
      { ex: 'bridge', sec: M, reps: tgt('bridge', 12), sets: n, rest: 30, note: H.back ? BACK_NOTE : '' },
      { ex: 'sideleg', sec: M, reps: tgt('sideleg', 12), sets: n, rest: 20 },
      { ex: 'deadbug', sec: M, reps: tgt('deadbug', 8), sets: n, rest: 30 }
    );
    // Nordic hamstring: small eccentric dose, about half the hamstring injuries in a meta-analysis (van Dyk 2019).
    if (ph >= 2) { const nd = S.sessions.filter(s => s.log && s.log.nordic).length; it.push({ ex: 'nordic', sec: M, reps: Math.min(6, 3 + Math.floor(nd / 4)), sets: nd < 2 ? 1 : 2, rest: 90, note: nd < 2 ? 'סט אחד בפעמיים הראשונות: החשיפה הראשונה לירידה איטית גורמת לרוב הכאב למחרת, ואחריה הגוף מוגן (McHugh 2003).' : 'מוסיפים חזרה אחת רק כל 4 אימונים, כדי שהירך האחורית תספיק להסתגל.' }); }
    if (H.feet) it.push({ ex: 'calf', sec: M, reps: tgt('calf', 12), sets: n, rest: 30 }, { ex: 'shortfoot', sec: M, reps: tgt('shortfoot', 8), sets: 1, rest: 10 });
    else if (ph >= 2 && S.profile.sched.includes('R') && EX.soleus) it.push({ ex: 'soleus', sec: M, reps: tgt('soleus', 12), sets: 2, rest: 30, note: 'שריר הסוליוס סופג את רוב העומס בריצה (Bohm 2021). ברך כפופה, עולים על האצבעות.' });
  } else {
    // Overhead pressing waits for a solid push-up base and stable shoulders (phase 2+ when the shoulder is flagged).
    if (lastTest().push >= (H.shoulder ? 12 : 8) && (!H.shoulder || ph >= 2)) it.push({ ex: 'pike', sec: M, reps: tgt('pike', 5), sets: n, rest: 60, note: [H.wrist ? WRIST_NOTE : '', H.shoulder ? SHOULDER_NOTE : ''].filter(Boolean).join(' ') });
    // Shoulder care is high-rep, low-load: 2 sets are enough and keep day B short.
    const acc = Math.min(n, 2);
    if (H.shoulder) it.push({ ex: 'pushplus', sec: M, reps: tgt('pushplus', 10), sets: acc, rest: 30, note: H.wrist ? WRIST_NOTE : '' }, { ex: 'extrot', sec: M, reps: tgt('extrot', 10), sets: acc, rest: 30 });
    it.push({ ex: 'yraise', sec: M, reps: tgt('yraise', 12), sets: H.shoulder ? acc : n, rest: 30 });
    if (H.wrist) it.push({ ex: 'wristext', sec: M, reps: tgt('wristext', 12), sets: 2, rest: 20 });
    if (!fbOn()) it.push({ ex: 'slrdl', sec: M, reps: tgt('slrdl', 8), sets: n, rest: 30, note: 'שתי רגליים בשבוע: ביום A לאנג׳ וגשר, היום דדליפט על רגל אחת.' });
    if (ph >= 3 && S.profile.sched.includes('R') && !growthSpurt() && EX.pogo) it.push({ ex: 'pogo', sec: M, secs: 20, sets: 2, rest: 45, note: 'קפיצות קטנות ומהירות על כפות הרגליים. משפרות חיסכון בריצה (Lum 2019).' });
    if (ph >= 2) it.push({ ex: 'bearcrawl', sec: M, secs: [0, 0, 30, 40, 50][ph], sets: 2, rest: 45 });
    if (ph >= 2) it.push({ ex: 'carry', sec: M, secs: [0, 0, 40, 60, 75][ph], sets: n, rest: 60, note: 'משקל: שני תיקים / בקבוקים גדולים, או תיק כבד על הגב.' });
  }
  // v3.84: one strength day a week = day A plus the shoulder work of day B, so nothing waits two weeks
  if (S.profile.sched.filter(x => x === 'S').length <= 1 && !it.some(x => x.ex === 'yraise')) it.push({ ex: 'yraise', sec: M, reps: tgt('yraise', 12), sets: Math.min(n, 2), rest: 30, note: 'יום כוח אחד בשבוע: האימון כולל את כל הגוף (Schoenfeld 2016).' });
  prehabAdd(it, day, ph);
  if (S.settings && S.settings.pushFirst) { const pi = it.findIndex(x => x.ex === 'pushup'), fi = it.findIndex(x => ['pullup', 'negative', 'tablerow', 'wpullup'].includes(x.ex)); if (pi > fi && fi >= 0) it.splice(fi, 0, it.splice(pi, 1)[0]); }
  it.push({ ex: 'hipflex', sec: C, secs: 30, sets: 1, sides: true, rest: 5 });
  // The near-max last set only once a week; the other sessions stop 1-2 reps short, which builds the same
  // strength with less wear on elbows and shoulders (RIR research: Refalo et al. 2023).
  if (S.sessions.some(s => s.type === 'strength' && s.amrap && daysAgo(s.date) < 6)) it.forEach(x => { x.amrap = false; });
  return it;
}
function buildMini() {
  const pt = pullTargets(), T = '5 דקות';
  return [
    { ex: 'bridge', sec: T, reps: 10, sets: 1, rest: 15 },
    !hasBar() ? { ex: 'tablerow', sec: T, reps: 6, sets: 1, rest: 20, note: NOBAR_NOTE } : pt.neg ? { ex: 'negative', sec: T, reps: 2, sets: 1, rest: 20 } : { ex: 'pullup', sec: T, reps: Math.max(1, Math.round(pt.pullReps / 2)), sets: 1, rest: 20 },
    { ex: 'pushup', sec: T, reps: Math.max(3, Math.round(tgt('pushup', pt.pushReps) / 2)), sets: 1, rest: 15, note: (S.health || {}).wrist ? WRIST_NOTE : '' },
    { ex: 'deadbug', sec: T, reps: 6, sets: 1, rest: 10 },
    { ex: 'hipflex', sec: T, secs: 30, sets: 1, sides: true, rest: 5 }
  ];
}
function buildAnchor() {
  const T = 'עוגן';
  // football mode: two small prehab exercises that change every day (groin, shin, neck, ankle, foot, hip flexor)
  const base = fbOn() ? fbAnchorItems(T) : [{ ex: 'shortfoot', sec: T, reps: 5, sets: 1, rest: 0 }];
  if ((S.health || {}).feet && !base.some(x => x.ex === 'shortfoot')) base.push({ ex: 'shortfoot', sec: T, reps: 5, sets: 1, rest: 0 });
  const out = base.concat([{ ex: 'hipflex', sec: T, secs: 30, sets: 1, sides: true, rest: 0 }])
    .concat((S.health || {}).back ? [{ ex: 'catcamel', sec: T, reps: 6, sets: 1, rest: 0 }] : []);
  const blocked = new Set(activeInjuries().filter(x => !NOT_INJURY(x)).flatMap(x => area(x.area).ex));
  if (!blocked.size) return out;
  const ok = out.filter(x => !blocked.has(x.ex));
  for (const alt of ['catcamel', 'deadbug', 'birddog', 'hipflex', 'shortfoot']) {
    if (ok.length >= 2) break;
    if (EX[alt] && !blocked.has(alt) && !ok.some(x => x.ex === alt)) ok.push(alt === 'hipflex' ? { ex: alt, sec: T, secs: 30, sets: 1, sides: true, rest: 0 } : { ex: alt, sec: T, reps: 6, sets: 1, rest: 0 });
  }
  return ok;
}
function buildTest() {
  return [
    { ex: 'march', sec: 'חימום', secs: 60, sets: 1, rest: 0 },
    { ex: 'armcircle', sec: 'חימום', secs: 30, sets: 1, rest: 0 },
    { ex: 'squat', sec: 'חימום', reps: 10, sets: 1, rest: 20 },
    hasBar() ? { ex: 'hang', sec: 'חימום', secs: 15, sets: 1, rest: 60 } : null,
    hasBar() ? { ex: 'pullup', sec: 'מבדק', test: 'pull', sets: 1, rest: 180 } : { ex: 'tablerow', sec: 'מבדק', test: 'row', sets: 1, rest: 180, note: NOBAR_NOTE },
    { ex: 'pushup', sec: 'מבדק', test: 'push', sets: 1, rest: 0 }
  ].filter(Boolean);
}
// Phase 1: the 10-stage run/walk plan. Phase 2+: a weekly rotation of easy, quality and long runs
// (mostly easy, 1-2 quality runs), plus a 2000 m / 3000 m time trial every 4 weeks.
const RUN_ROTATION = { 2: ['easy', 'i400', 'strides', 'fartlek'], 3: ['easy', 'i400', 'ruck', 'tempo', 'long'], 4: ['i800', 'ruck', 'easy', 'hills', 'ruck', 'long'] };
// Loaded march: start near 10% of body weight for 30 min; each march adds either 1 kg or 5 min, never both
// (Orr 2010; Knapik 2012). Capped at 20% of body weight under 18, 30% from 18, and 75 minutes.
function ruckPlan() {
  const rk = S.sessions.filter(s => s.type === 'run' && s.runType === 'ruck' && !s.partial), lastR = rk.map(s => s.date).sort().pop();
  const n = Math.max(0, rk.length - (lastR && daysAgo(lastR) >= 28 ? 4 : 0));
  const bw = S.profile.weight || 60, kg0 = Math.max(4, Math.round(bw * 0.1)), kgMax = Math.round(bw * (adult() ? 0.3 : 0.2));
  const kg = Math.min(kgMax, kg0 + Math.ceil(n / 2)), min = Math.min(75, 30 + 5 * Math.floor(n / 2));
  return { kg, min, n };
}
const RUN_TYPE_NAME = { plan: 'ריצה-הליכה', easy: 'ריצה קלה', fartlek: 'פארטלק', strides: 'ריצה קלה + האצות', i400: 'אינטרוולים 400 מ׳', tempo: 'ריצת טמפו', ruck: 'מסע עם תיק', long: 'ריצה ארוכה', i800: 'אינטרוולים 800 מ׳', hills: 'ספרינטים בעלייה', tt: 'מבחן ריצה', sprint: 'ספרינטים מלאים', rsa: 'ספרינטים חוזרים (כמו במשחק)' };
// Minutes of running (not marches) between daysAgo a..b (exclusive b).
function runGapDays() { const l = S.sessions.filter(s => s.type === 'run').map(s => s.date).sort().pop(); return l ? daysAgo(l) : 0; }
function runMinutes(a, b) { return S.sessions.filter(s => s.type === 'run' && s.runType !== 'ruck' && !(s.gps && s.gps.walk) && daysAgo(s.date) >= a && daysAgo(s.date) < b).reduce((m, s) => m + (s.mins || 0), 0); }
function weeklyRunCapMin() { return Math.max(60, Math.round(Math.max(runMinutes(7, 14), runMinutes(14, 21), runMinutes(21, 28)) * 1.1)); }
function ttDue() {
  if (runPhase() < 2) return 0;
  const last = (S.runTests || []).slice(-1)[0];
  if (last && daysBetween(parseDk(last.date), new Date()) < 28) return 0;
  if (!last && runsInPhase() < 2) return 0; // a couple of runs in the phase before the first test
  return runPhase() >= 4 && last && last.dist === 2000 ? 3000 : 2000;
}
function buildRun() {
  const ph = runPhase();
  const WU = { k: 'walk', s: 300, n: 'חימום: הליכה מהירה' }, CD = { k: 'walk', s: 180, n: 'שחרור: הליכה' };
  // v3.59: a long break from running steps back (bones and tendons lose their load tolerance faster than fitness)
  const gap = runGapDays(), back = gap >= 42 ? 4 : gap >= 21 ? 2 : 0;
  if (ph === 1) {
    const w = Math.max(1, Math.min(S.run.week, RUN_PLAN.length) - back), p = RUN_PLAN[w - 1];
    const phs = [WU];
    for (let i = 0; i < p.reps; i++) {
      phs.push({ k: 'run', s: p.run, n: 'ריצה קלה', i: i + 1, of: p.reps });
      if (p.walk && i < p.reps - 1) phs.push({ k: 'walk', s: p.walk, n: 'הליכה' });
    }
    phs.push({ k: 'walk', s: 300, n: 'שחרור: הליכה' });
    return { kind: 'plan', type: 'plan', week: w, plan: p, phases: warmUpPhases(phs), title: `ריצה-הליכה · רמה ${w}`, desc: `${p.reps} × ${fmt(p.run)} ריצה${p.walk ? ' + ' + fmt(p.walk) + ' הליכה' : ''}, כולל חימום ושחרור. רמה ${w} מתוך ${RUN_PLAN.length} בתוכנית ריצה-הליכה.${back && w < S.run.week ? ` עברו ${gap} ימים מהריצה האחרונה, אז חוזרים ${S.run.week - w} רמות אחורה.` : ''}` };
  }
  if (back) {
    const m = back > 2 ? 15 : 20;
    return { kind: 'elite', type: 'easy', title: 'חזרה לריצה אחרי הפסקה', desc: `עברו ${gap} ימים מהריצה האחרונה. ${m} דקות ריצה קלה, בלי קטעים מהירים ובלי מבחן. אחרי הפסקה העצמות והגידים צריכים כמה ריצות כדי לחזור לעומס.`, phases: warmUpPhases([WU, { k: 'run', s: m * 60, n: 'ריצה קלה: קצב שיחה' }, CD]) };
  }
  const y1 = (S.sessions.filter(s => s.type === 'run' && daysAgo(s.date) === 1).slice(-1)[0] || {}).runType;
  const ttFresh = !['long', 'ruck', 'i400', 'i800', 'tempo', 'hills', 'fartlek'].includes(y1) && !S.sessions.some(s => daysAgo(s.date) === 1 && s.type === 'strength' && s.log && (s.log.split || s.log.nordic));
  const tt = ttFresh ? ttDue() : 0;
  if (tt) return {
    kind: 'elite', type: 'tt', tt, title: `מבחן ${tt} מ׳`,
    desc: `חימום של 10 דקות, ואז ${tt} מטר הכי מהר שאפשר. קצב שווה: מי שפותח מהר מדי מאט בסוף ומפסיד זמן (Abbiss 2008). את 200 המטרים האחרונים נותנים הכל. ה-GPS עוצר את השעון בדיוק ב-${tt} מ׳. עדיף מסלול שטוח.`,
    phases: [WU, { k: 'run', s: 300, n: 'ריצה קלה לחימום' }, { k: 'fast', s: 15, n: 'האצה קצרה', i: 1, of: 3 }, { k: 'walk', s: 45, n: 'הליכה' }, { k: 'fast', s: 15, n: 'האצה קצרה', i: 2, of: 3 }, { k: 'walk', s: 45, n: 'הליכה' }, { k: 'fast', s: 15, n: 'האצה קצרה', i: 3, of: 3 }, { k: 'walk', s: 60, n: 'מתכוננים' }, { k: 'fast', m: tt, s: Math.round(tt / 3.6), tt: true, n: `מבחן ${tt} מ׳: הכי מהר שאפשר`, say: `מבחן ${tt} מטר. צא!` }, { k: 'walk', s: 300, n: 'שחרור: הליכה' }]
  };
  const k = runsInPhase(), rot = (fbOn() ? FB_ROTATION : RUN_ROTATION)[ph], step = Math.floor(k / rot.length);
  let type = rot[k % rot.length], guard = '';
  // A loaded march and a long run never on back-to-back days: both load the leg bones (stress fractures).
  const yType = (S.sessions.filter(s => s.type === 'run' && daysAgo(s.date) === 1).slice(-1)[0] || {}).runType;
  const HARD_RUN = ['i400', 'i800', 'tempo', 'hills', 'fartlek', 'tt', 'sprint', 'rsa'];
  const legsY = S.sessions.some(s => daysAgo(s.date) === 1 && s.type === 'strength' && s.log && ['split', 'nordic', 'broadjump', 'slrdl'].some(e => (s.log[e] || []).length));
  if (HARD_RUN.includes(type) && legsY) { type = 'easy'; guard = ' (אתמול היה אימון רגליים, אז היום ריצה קלה: רגליים עייפות פוגעות באיכות הקטעים המהירים, Doma 2017.)'; }
  const tt2 = S.sessions.some(s => s.type === 'run' && s.runType === 'tt' && daysAgo(s.date) === 2);
  if (HARD_RUN.includes(type) && tt2) { type = 'easy'; guard = ' (מבחן לפני יומיים: עוד יום קל. אחרי מאמץ מקסימלי הרגליים צריכות יומיים קלים.)'; }
  if (HARD_RUN.includes(type) && HARD_RUN.includes(yType)) { type = 'easy'; guard = ' (אתמול הייתה ריצה מהירה, אז היום קל: אחרי יום קשה בא יום קל, כדי שהאיכות הבאה תהיה באמת איכותית.)'; }
  if ((type === 'ruck' && yType === 'long') || (type === 'long' && yType === 'ruck')) { type = 'easy'; guard = ' (אתמול היה ' + (yType === 'ruck' ? 'מסע' : 'ריצה ארוכה') + ', אז היום קל: עצמות הרגליים צריכות יום התאוששות.)'; }
  const easyMin = Math.min([0, 0, 35, 40, 45][ph], [0, 0, 20, 30, 35][ph] + step * 2);
  const reps = (n, fast, rest, label) => { const a = []; for (let i = 0; i < n; i++) { a.push(Object.assign({ k: 'fast', i: i + 1, of: n }, fast)); if (i < n - 1) a.push(rest); } return a; };
  let phs, desc, desc0 = '';
  if (type === 'easy') { phs = [WU, ...cadSplit(easyMin * 60, 'ריצה קלה: קצב שיחה'), CD]; desc = `${easyMin} דקות ריצה קלה. אם אי אפשר לדבר במשפטים, מאטים.${easyHr() ? ` עם שעון דופק: עד ${easyHr()} פעימות.` : ''}`; }
  else if (type === 'strides') { phs = [WU, { k: 'run', s: 900, n: 'ריצה קלה' }, ...reps(6, { s: 20, n: 'האצה: 90% מהירות, רגוע' }, { k: 'walk', s: 60, n: 'הליכה' }), CD]; desc = '15 דקות קלות, ואז 6 האצות של 20 שניות. משפרות טכניקה ומהירות בלי עייפות.'; }
  else if (type === 'fartlek') { phs = [WU, { k: 'run', s: 300, n: 'ריצה קלה' }, ...reps(6, { s: 60, n: 'מהיר: קשה אבל בשליטה' }, { k: 'run', s: 120, n: 'ריצה קלה' }), { k: 'run', s: 180, n: 'ריצה קלה' }, CD]; desc = '6 פעמים: דקה מהר, 2 דקות קל. לומדים לרוץ מהר ולהתאושש תוך כדי ריצה.'; }
  else if (type === 'i400') { const n = ph === 2 ? 4 : ph >= 4 ? 8 : 6; phs = [WU, { k: 'run', s: 480, n: 'ריצה קלה לחימום' }, { k: 'fast', s: 15, n: 'האצה קצרה לחימום' }, { k: 'walk', s: 45, n: 'הליכה' }, { k: 'fast', s: 15, n: 'האצה קצרה לחימום' }, { k: 'walk', s: 60, n: 'הליכה' }, ...reps(n, { m: 400, s: 110, n: '400 מ׳ בקצב היעד ל-2000' }, { k: 'walk', s: 90, n: 'הליכה' }), CD]; desc = `${n} × 400 מ׳ מהיר עם 90 שניות הליכה. ה-GPS מודד כל קטע.`; }
  else if (type === 'tempo') { phs = [WU, { k: 'run', s: 600, n: 'ריצה קלה' }, ...reps(2, { s: 480, n: 'טמפו: נוח-קשה, משפטים קצרים בלבד' }, { k: 'run', s: 120, n: 'ריצה קלה' }), { k: 'run', s: 300, n: 'ריצה קלה' }, CD]; desc = '2 × 8 דקות בקצב "נוח-קשה". מעלה את הקצב שאפשר להחזיק לאורך זמן.'; }
  else if (type === 'ruck') { const r = ruckPlan(); desc0 = 'גרביים סינטטיות או צמר ונעליים מוכרות: שלפוחיות הן הפציעה הנפוצה ביותר במסעות (Knapik 1995). '; phs = [{ k: 'walk', s: 300, n: 'חימום: הליכה רגילה' }, { k: 'walk', s: r.min * 60, n: `מסע: תיק של ${r.kg} ק״ג, הליכה מהירה`, say: 'מסע. הליכה מהירה, בלי לרוץ.' }, { k: 'walk', s: 180, n: 'שחרור: הליכה איטית' }]; desc = `${r.min} דקות הליכה מהירה עם תיק של ${r.kg} ק״ג (בקבוקי מים או ספרים, גבוה בתיק). כל מסע מוסיף קילו או 5 דקות, לא את שניהם.`; }
  else if (type === 'long') { const m = Math.min(ph >= 4 ? 75 : 50, (ph >= 4 ? 45 : 35) + step * 3); phs = [WU, { k: 'run', s: m * 60, n: 'ריצה ארוכה: לאט ורגוע' }, CD]; desc = `${m >= 60 ? 'ריצה של שעה ומעלה: ארוחה קלה עם פחמימות שעה-שעתיים לפני, ומים (Burke 2011). ' : ''}${ph <= 2 ? 'מותר הפסקת הליכה של דקה כל 10 דקות: אותו זמן סיום ופחות כאבי שרירים (Hottenrott 2016). ' : ''}${m} דקות לאט. בונה את הסיבולת שמחזיקה אותך בגיבוש.`; }
  else if (type === 'sprint' || type === 'rsa') ({ phs, desc } = fbRunPhases(type, WU, CD));
  else if (type === 'i800') { const n8 = Math.min(8, 5 + Math.floor(step / 3)); phs = [WU, { k: 'run', s: 600, n: 'ריצה קלה לחימום' }, ...reps(n8, { m: 800, s: 210, n: '800 מ׳ מהיר' }, { k: 'run', s: 120, n: 'ריצה קלה מאוד' }), CD]; desc = n8 + ' × 800 מ׳ מהיר עם 2 דקות ריצה קלה. האימון הכי ישיר לשיפור ה-2000.'; }
  else { phs = [WU, { k: 'run', s: 600, n: 'ריצה קלה לחימום' }, ...reps(growthSpurt() ? 5 : 8, { s: 20, n: 'ספרינט בעלייה', say: 'עלייה! ספרינט' }, { k: 'walk', s: 90, n: 'ירידה בהליכה' }), { k: 'run', s: 300, n: 'ריצה קלה' }, CD]; desc = (growthSpurt() ? '5 ספרינטים (פחות בזמן גדילה מהירה)' : '8 ספרינטים') + ' של 20 שניות בעלייה. כוח ברגליים, כמו בחולות בגיבוש.'; }
  // Weekly running cap: at most ~10% more running minutes than the biggest of the last 3 weeks (floor 60 min).
  // Sudden jumps in running load are the main cause of shin splints and stress fractures in recruits.
  const runSecs = p => p.k === 'run' || p.k === 'fast' ? (p.s || (p.m ? p.m / 3.3 : 0)) : 0;
  const left = weeklyRunCapMin() * 60 - runMinutes(0, 7) * 60, need = phs.reduce((s, p) => s + runSecs(p), 0);
  if (type !== 'ruck' && need > left && left > 0) {
    const f = Math.max(0.5, left / need);
    phs = phs.map(p => p.k === 'run' && p.s ? Object.assign({}, p, { s: Math.round(p.s * f / 30) * 30 }) : p);
    guard += ` קוצר ל-${Math.round(phs.reduce((s, p) => s + runSecs(p), 0) / 60)} דקות ריצה: השבוע כבר רצת ${runMinutes(0, 7)} דקות, והתקרה השבועית היא ${weeklyRunCapMin()}.`;
  }
  // v3.76: one run never more than ~10% longer than the longest of the last 30 days. A single run that jumps
  // past it raised the injury risk even when the weekly total was fine (Frandsen 2025, BJSM, 5,200 runners).
  const longest = longestRunMin(30), need2 = phs.reduce((s, p) => s + runSecs(p), 0) / 60;
  if (type !== 'ruck' && longest >= 10 && need2 > longest * 1.1 + 1) {
    const f = Math.max(0.5, longest * 1.1 / need2);
    phs = phs.map(p => p.k === 'run' && p.s ? Object.assign({}, p, { s: Math.round(p.s * f / 30) * 30 }) : p);
    guard += ` קוצר ל-${Math.round(phs.reduce((s, p) => s + runSecs(p), 0) / 60)} דקות: הריצה הכי ארוכה שלך בחודש האחרון היא ${longest} דקות. ריצה אחת ארוכה ביותר מ-10% ממנה מעלה סיכון לפציעה (Frandsen 2025).`;
  }
  if (desc0) desc = desc0 + desc;
  if (type === 'long' || type === 'easy') phs = drinkSplit(phs);
  const noFast = !S.sessions.some(s => s.type === 'run' && daysAgo(s.date) <= 10 && !['easy', 'plan', 'long', 'ruck'].includes(s.runType));
  if (type === 'easy' && ph === 2 && noFast) { const cd2 = phs.pop(); phs.push(...reps(4, { s: 20, n: 'האצה: מהיר ורגוע' }, { k: 'walk', s: 60, n: 'הליכה' }), cd2); desc += ' בסוף 4 האצות: 10 ימים בלי ריצה מהירה. חשיפה קבועה למהירות מגינה על הירך האחורית (Malone 2017).'; }
  if (type === 'easy' && ph >= 3) {
    const cd = phs.pop(); phs.push(...reps(4, { s: 20, n: 'האצה: מהיר ורגוע, לא ספרינט מלא' }, { k: 'walk', s: 60, n: 'הליכה' }), cd);
    desc += ' בסוף: 4 האצות של 20 שניות. הן משפרות את חיסכון הריצה בלי לעייף (Paavolainen 1999).';
  }
  { const cads = S.sessions.filter(s => s.gps && s.gps.cad > 100 && !s.gps.walk).slice(-3).map(s => s.gps.cad); if (cads.length >= 2 && cads.reduce((a, b) => a + b, 0) / cads.length < 160) guard += ` הקדנס שלך בריצות האחרונות: ${Math.round(cads.reduce((a, b) => a + b, 0) / cads.length)} צעדים לדקה. נסה 5-10% יותר: צעד קצר יותר מוריד עומס מהברך (Heiderscheit 2011).`; }
  if (heatNow()) guard += ' חם עכשיו: עדיף לרוץ בבוקר או בערב. אם רצים עכשיו: מים לפני, צל, ולהאט. סחרחורת או בחילה, עוצרים (Casa 2015).';
  return { kind: 'elite', type, title: RUN_TYPE_NAME[type], desc: desc + guard, phases: type === 'ruck' ? phs : warmUpPhases(phs) };
}
// v3.78: a long easy run is split after 5 minutes, so the voice can give one cadence cue (Heiderscheit 2011)
function drinkSplit(phs) {
  const out = [];
  phs.forEach(p => { if (p.k === 'run' && p.s >= 2400 && !p.say) { out.push(Object.assign({}, p, { s: 1800 }), Object.assign({}, p, { s: p.s - 1800, say: 'חצי שעה. כמה לגימות מים אם יש לך, וממשיכים באותו קצב רגוע.' })); } else out.push(p); });
  return out;
}
function cadSplit(s, n) { return s <= 600 ? [{ k: 'run', s, n }] : [{ k: 'run', s: 300, n }, { k: 'run', s: s - 300, n, say: 'טיפ: צעדים קצרים ומהירים יותר, כאילו הקרקע חמה. זה מוריד עומס מהברכיים.' }]; }
function heatNow() { const d = new Date(), m = d.getMonth(), h = d.getHours(); return m >= 5 && m <= 8 && h >= 11 && h < 16; }
function longestRunMin(days) { return S.sessions.filter(s => s.type === 'run' && s.runType !== 'ruck' && !(s.gps && s.gps.walk) && daysAgo(s.date) <= days).reduce((m, s) => Math.max(m, s.mins || 0), 0); }
// v3.57: the walk alone is not a warm-up. After it: 90 s of running drills, and for a leg injury
// (active, returning or in its 6 prevention weeks) 90 s of that area's prevention exercises.
const RUN_PREHAB = {
  ankle: 'שיווי משקל על רגל אחת, 30 שניות לכל רגל, ואז 10 עליות על אצבעות',
  foot: 'קיצור כף רגל 10 פעמים, ואז 15 עליות על אצבעות',
  calf: '15 עליות על אצבעות איטיות, לכל רגל בנפרד',
  shin: '30 שניות הליכה על העקבים, ואז 15 עליות על אצבעות',
  knee: '10 סקוואטים איטיים ו-5 לאנג׳ים אחורה לכל רגל',
  hamstring: '10 הנפות רגל קדימה-אחורה לכל רגל, ואז 10 גשרי ירכיים',
  hip: '10 הנפות רגל לצדדים לכל רגל, ואז 6 לאנג׳ים לצד',
  abs: '10 הנפות רגל לצדדים לכל רגל, ואז 6 לאנג׳ים לצד',
  lowback: '8 חתול-גמל על 4, ואז 10 גשרי ירכיים'
};
function runPrehabAreas() {
  const seen = new Set();
  return (typeof injuries === 'function' ? injuries() : [])
    .filter(x => area(x.area).leg && RUN_PREHAB[x.area] && (x.healed ? daysAgo(x.healed) < 42 : rehabStage(x) >= 3))
    .filter(x => !seen.has(x.area) && seen.add(x.area)).slice(0, 2);
}
function warmUpPhases(phs) {
  if (!phs.length || !/^חימום/.test(phs[0].n || '')) return phs;
  const add = [{ k: 'walk', s: 90, n: 'חימום דינמי: הנפות רגליים, ברכיים גבוהות, עקבים לישבן', say: 'חימום דינמי. הנפות רגליים, ברכיים גבוהות ועקבים לישבן' }];
  runPrehabAreas().forEach(x => add.push({ k: 'walk', s: 90, n: `מניעה (${area(x.area).n}): ${RUN_PREHAB[x.area]}`, say: `תרגילי מניעה ל${area(x.area).n}`, pre: true }));
  return [phs[0], ...add, ...phs.slice(1)];
}

// ---------- pre-start (2-minute rule + why) ----------
function preStart(kind, ci) {
  if (kind === 'rehab' && rehabInjuries().length && rehabInjuries().every(acutePhase)) { acuteSheet(); return; }
  if (['test', 'fifa', 'rehab', 'anchor'].includes(kind)) { const h = effortHold(kind); if (h) { holdSheet(h); return; } }
  const p = S.profile, useCI = ['strength', 'mini', 'run', 'free'].includes(kind); // v3.59: a free run asks too, so injuries count
  ci = ci || (useCI ? defaultCI() : null);
  const rb = kind === 'run' ? buildRun() : null;
  const title = { strength: 'אימון כוח ' + abDay(), run: rb && rb.title, free: '🛰️ ריצה חופשית', mini: 'גרסת 5 דקות', test: 'מבדק', anchor: '⚓ עוגן יומי', rehab: '🩹 שיקום', fifa: '⚽ חימום לפני כדורגל' }[kind];
  const sub = {
    strength: 'תתחיל רק את החימום. אחרי 2 דקות מותר להפסיק, ובדרך כלל ממשיכים.',
    run: rb ? rb.desc : '',
    free: '5 דקות הליכה מהירה וכמה האצות קלות לפני: חימום מוריד פציעות (Fradkin 2010). ריצה בלי תוכנית: GPS מודד מרחק, קצב, ספליטים, טיפוס ושיאים. רצים כמה שרוצים, ובסוף לוחצים השהה ואז סיום.',
    mini: '5 דקות שומרות על הרצף. זה נחשב אימון מלא, בלי אותיות קטנות.',
    anchor: '2 דקות, באותה שעה ובאותו מקום שבו אתה מתאמן. זה לא אימון, זה שמירה על הטריגר. כף הרגל והאגן מרוויחים בדרך.',
    rehab: kind === 'rehab' ? `כ-${rehabMinutes()} דקות. התרגילים של השלב שאתה נמצא בו: ${rehabInjuries().map(x => `${rehabTrack(x).n} שלב ${rehabStage(x)} (${stageName(x)})`).join(', ')}. נחשב יום אימון.` : '',
    fifa: 'כ-5 דקות לפני שמשחקים, גם בהפסקה: ריצות של ⁦FIFA 11+⁩, סקוואט, שיווי משקל, נחיתה ושינויי כיוון. חימום כזה מוריד פציעות בכדורגל בערך בשליש (Soligard 2008; Thorborg 2017). לא נחשב אימון: הוא הכנה למשחק.',
    test: 'עשה כמה שיותר חזרות נקיות. אף אחד לא רואה, וזה רק בשבילך.'
  }[kind];
  const why = p.why || p.whyChips.join(' · ');
  const hurtT = kind === 'test' ? testHurt(defaultCI()) : [], legHurt = kind === 'fifa' ? activeInjuries().find(x => area(x.area).leg && rehabStage(x) < 4 && !NOT_INJURY(x)) : null;
  const testWarn = legHurt ? `יש לך ${esc(painName(legHurt))}, בשלב ${rehabStage(legHurt)} בשיקום. כדורגל מתאים משלב 4. חימום לא מגן על רקמה שעוד לא החלימה.` : kind !== 'test' ? '' : hurtT.length ? `לפי הפציעה שלך, על ${EX[hurtT[0]].name} כדאי ללחוץ "דלג". התוצאה הקודמת תישאר.` : didOn(dk()) ? 'כבר התאמנת היום, אז התוצאה תהיה נמוכה מהאמיתית. עדיף מבדק ביום רענן.' : testDaysLeft() > 3 ? `המבדק הקודם היה לפני ${14 - testDaysLeft()} ימים. מבדק תכוף מדי לא מראה התקדמות, והתוכנית מתעדכנת לפיו.` : '';
  modal(`<h2>${title}</h2><p>${sub}</p>${rb ? runPreviewHtml(rb, { compact: true }) : ''}${testWarn ? `<div class="banner small">${testWarn}</div>` : ''}
    ${p.bundle && ['strength', 'run', 'free', 'mini'].includes(kind) ? `<p class="small acc">🎧 עכשיו מותר: ${esc(p.bundle)}</p>` : ''}
    ${why ? `<div class="card hero"><div class="small muted">זוכר למה?</div><p style="color:var(--text);margin:6px 0 0">${esc(why)}</p></div>` : ''}
    ${kind === 'strength' ? `<div class="small muted mt">במה להתחיל? בחירה שלך משפרת ביצועים (Lewthwaite 2015)</div><div class="cio mt mb"><button class="chip ${S.settings.pushFirst ? '' : 'on'}" data-first="pull">משיכה</button><button class="chip ${S.settings.pushFirst ? 'on' : ''}" data-first="push">דחיפה</button></div>` : ''}
    ${['strength', 'mini', 'test'].includes(kind) ? `<button class="chip ${hasBar() ? '' : 'on'}" id="nobar">${hasBar() ? '🚫 אין לי מוט מתח' : '✓ מצב בלי מוט (חתירה מתחת לשולחן)'}</button>` : ''}
    ${kind === 'fifa' ? '<p class="small">צריך: 20 מטר של שטח פתוח. בלי ציוד ובלי רצפה.</p>' : ''}
    ${kind === 'fifa' ? '' : kind === 'rehab' ? '<p class="small">צריך: מקום על הרצפה, קיר, מדרגה או ספסל נמוך, וכרית. כאב עולה במהלך התרגיל? עוצרים אותו בכפתור הכאב.</p>' : kind === 'anchor' ? '<p class="small">צריך: כיסא וכרית לברך.</p>' : kind !== 'run' && kind !== 'free' ? `<p class="small">צריך: ${hasBar() ? 'מוט מתח' : 'שולחן כבד ויציב'}, ${kind === 'test' ? '' : 'מקום על הרצפה, '}${kind === 'strength' ? 'קיר, ' : ''}${kind === 'test' ? 'וזהו.' : 'כרית לברך.'}</p>` : `<p class="small">נעלי ריצה טובות (חשוב עם פלטפוס). ה-GPS מקליט גם כשהמסך כבוי, וההנחיות מגיעות בקול, בצפצוף וברטט.</p>`}
    ${useCI ? `<h3 class="mt">איך אתה היום? <span class="small muted">(רגיל כבר מסומן)</span></h3><div id="ciw">${checkinHtml(ci)}</div>` : ''}
    <button class="btn primary" id="startNow">יאללה, מתחילים</button>`, m => {
    if (useCI) wireCheckin(m, kind, ci);
    $$('[data-first]', m).forEach(b => b.onclick = () => { S.settings.pushFirst = b.dataset.first === 'push'; save(); $$('[data-first]', m).forEach(x => x.classList.toggle('on', x === b)); });
    if ($('#nobar', m)) $('#nobar', m).onclick = () => { S.profile.bar = !hasBar(); save(); closeModal(); preStart(kind); toast(hasBar() ? 'חזרה למתח על מוט' : 'מצב בלי מוט: חתירה מתחת לשולחן', 3000); };
    $('#startNow', m).onclick = () => {
      closeModal(); beep(600, 60);
      if (useCI) { coachStart(kind, ci, rb); return; }
      if (kind === 'run') startGpsFlow(Object.assign({}, rb, { fallback: () => startRun(rb) }));
      else if (kind === 'free') startGpsFlow({ kind: 'free', type: 'free', title: 'ריצה חופשית', phases: [] });
      else startWorkout(kind);
    };
  });
}

// ---------- workout player ----------
let W = null;
function overlay() {
  let o = $('#ov');
  if (!o) { o = document.createElement('div'); o.id = 'ov'; o.className = 'overlay'; document.body.appendChild(o); }
  return o;
}
// v4.18: a finished workout that was not saved yet. Back asks instead of dropping it.
let finHold = null;
function askLeaveUnsaved() {
  const what = finHold;
  modal(`<h2>${what === 'run' ? 'הריצה עוד לא נשמרה' : 'האימון עוד לא נשמר'}</h2><p>${what === 'run' ? 'לחיצה על "שמור ריצה" שומרת אותה.' : 'בוחרים איך היה, והוא נשמר.'}</p>
    <button class="btn primary" id="stay">חזרה לשמירה</button><button class="btn ghost danger" id="drop">מחיקה בלי לשמור</button>`, m => {
    $('#stay', m).onclick = () => closeModal();
    $('#drop', m).onclick = () => { closeModal(); if (what === 'run') clearPendingRun(); closeOverlay(); };
  });
}
// Sessions stay in date order also when one is saved to an earlier day. Returns its place.
function addSession(x) {
  const a = S.sessions, late = a.length && a[a.length - 1].date > x.date;
  a.push(x); if (late) a.sort((p, q) => p.date < q.date ? -1 : p.date > q.date ? 1 : 0);
  return a.indexOf(x);
}
function stopTimer() { if (W && W.int) { clearInterval(W.int); W.int = null; } }
function closeOverlay() {
  if (typeof G !== 'undefined' && G) { clearInterval(G.int); G = null; }
  native('gpsWarm', false);
  const o = $('#ov'); if (o) o.remove();
  stopTimer();
  if (R && R.int) clearInterval(R.int);
  W = null; R = null; finHold = null;
  S.active = null; save();
  native('keepScreenOn', false);
  render();
}
// Save the in-progress workout/run so a phone call or Android killing the app loses nothing.
function persistActive(fin, partial) {
  if (W) S.active = { type: 'w', kind: W.kind, items: W.items, cut: W.cut || null, i: W.i, t0: W.t0, day: W.day, hour: W.hour, log: W.log, test: W.test, skipped: W.skipped, hist: W.hist, noProg: !!W.noProg, fin: !!fin, partial: !!partial, at: Date.now() };
  else if (R) S.active = { type: 'r', title: R.title, kind: R.kind, week: R.week, runType: R.type, plan: R.plan, phases: R.phases, i: R.i, left: R.paused ? R.left : R.end - Date.now(), t0: R.t0, day: R.day, skippedRun: R.skippedRun, skipAll: R.skipAll || 0, noProg: !!R.noProg, eliteType: R.eliteType, fin: !!fin, partial: !!partial, at: Date.now() };
  save();
}
function offerResume() {
  const a = S.active;
  if (!a) return;
  if (a.type === 'g') return; // GPS runs: handled by resumeGpsRun / recoverRunPrompt
  const hrs = (Date.now() - a.at) / 3600000, some = a.type === 'r' ? a.i > 0 : a.kind !== 'test' && Object.values(a.log || {}).some(x => x.length);
  if (hrs > 72 || (hrs > 12 && !some)) { S.active = null; save(); return; }
  const day = a.day || dk(new Date(a.t0)), old = day !== dk();
  const what = a.type === 'r' ? 'ריצה' : ({ strength: 'אימון כוח', mini: 'גרסת 5 דקות', test: 'מבדק', anchor: 'עוגן יומי', rehab: 'אימון שיקום', fifa: 'חימום לפני כדורגל' })[a.kind];
  const hasWork = a.type === 'r' ? a.i > 0 : Object.values(a.log || {}).some(x => x.length);
  modal(`<h2>יש ${what} ש${a.fin ? 'לא נשמר' : 'לא הסתיים'}</h2><p>${old ? `מיום ${DAYNAMES[parseDk(day).getDay()]}. הוא יישמר ליום הזה.` : a.fin ? 'נשאר רק לסמן איך היה.' : 'האפליקציה נסגרה באמצע. שום דבר לא אבד.'}</p>
    ${hrs > 12 && !a.fin ? '' : `<button class="btn primary" id="res">${a.fin ? 'לשמירת האימון' : 'להמשיך מאיפה שעצרתי'}</button>`}
    ${hasWork && !a.fin && a.kind !== 'test' ? '<button class="btn" id="sv">לשמור את מה שעשיתי</button>' : ''}
    <button class="btn ghost danger" id="dr">למחוק אותו</button>`, m => {
    if ($('#res', m)) $('#res', m).onclick = () => { closeModal(); restoreActive(a); if (a.fin) (a.type === 'r' ? finishRun(a.partial) : finishWorkout(a.partial)); else if (a.type === 'r') { renderRunPhase(); R.int = setInterval(runTick, 200); } else if (W.i >= W.steps.length) finishWorkout(false); else renderStep(); };
    if ($('#sv', m)) $('#sv', m).onclick = () => { closeModal(); restoreActive(a); a.type === 'r' ? finishRun(true) : finishWorkout(true); };
    $('#dr', m).onclick = () => { closeModal(); S.active = null; save(); };
  });
}
function restoreActive(a) {
  native('keepScreenOn', true);
  // the hours the app was closed are not workout time; the workout stays on the day it started
  const t0 = a.t0 + Math.max(0, Date.now() - a.at), day = a.day || dk(new Date(a.t0)), hour = a.hour != null ? a.hour : new Date(a.t0).getHours();
  if (a.type === 'r') R = { title: a.title, kind: a.kind, week: a.week, type: a.runType, plan: a.plan, phases: a.phases, i: a.i, end: Date.now() + a.left, paused: true, left: a.left, t0, day, int: null, lastBeep: null, skippedRun: a.skippedRun || 0, skipAll: a.skipAll || 0, noProg: !!a.noProg, eliteType: a.eliteType, lastSave: 0 };
  // v4.21: exercises taken out because of pain stay out after the app was closed
  else W = { kind: a.kind, items: a.items, cut: a.cut || null, steps: flatten(a.items).filter(st => !a.cut || a.cut.includes(stepKey(st))), i: a.i, t0, day, hour, log: a.log || {}, test: a.test || {}, skipped: a.skipped || {}, hist: a.hist || [], int: null, mode: 'work', noProg: !!a.noProg };
}
const stepKey = st => `${st.ii}|${st.set}|${st.side || ''}`;
function flatten(items) {
  const st = [];
  items.forEach((it, ii) => {
    // v3.61: one rule for every one-side exercise: right, then left, and the two together are one set
    const sides = it.sides || (EX[it.ex] && EX[it.ex].perSide) ? ['צד ימין', 'צד שמאל'] : [null];
    for (let s = 1; s <= it.sets; s++) sides.forEach(side => st.push({ it, ii, set: s, side }));
  });
  return st;
}
function startWorkout(kind, pre, noProg) {
  const items = pre || (kind === 'fifa' ? buildFifa() : kind === 'rehab' ? buildRehab() : kind === 'anchor' ? buildAnchor() : kind === 'mini' ? buildMini() : kind === 'test' ? buildTest() : buildStrength());
  W = { kind, items, steps: flatten(items), i: 0, t0: Date.now(), day: dk(), hour: new Date().getHours(), log: {}, test: {}, skipped: {}, hist: [], int: null, mode: 'work', noProg: !!noProg };
  native('keepScreenOn', true);
  renderStep();
}
function headHtml(label, pct) {
  return `<div class="ov-head"><button class="x" id="quit" aria-label="יציאה מהאימון">✕</button><div class="grow"><div class="small muted">${label}</div><div class="bar" style="margin-top:6px"><i style="width:${pct}%"></i></div></div></div>`;
}
function counterHtml(val, attrs = '') {
  return `<div class="counter"><button data-d="1" ${attrs} aria-label="הוספת חזרה">+</button><div class="v" id="cv" aria-live="polite">${val}</div><button data-d="-1" ${attrs} aria-label="הורדת חזרה">−</button></div>`;
}
function repsWord(n) { return n === 1 ? 'חזרה אחת' : n + ' חזרות'; }
function wireQuit() { $('#quit').onclick = askQuit; }
function setsDone() { return Object.values(W.log).reduce((s, a) => s + a.filter(v => v > 0).length, 0); }
function askQuit() {
  if (R) { askQuitRun(); return; }
  const done = setsDone();
  modal(`<h2>לעצור כאן?</h2><p>${done > 0 ? 'כל מה שעשית עד עכשיו נחשב. אפשר לשמור את זה כאימון, ועדיף חלקי מכלום.' : 'עוד לא סיימת אף סט. אולי רק עוד סט אחד?'}</p>
    <button class="btn primary" id="cont">ממשיך להתאמן</button>
    ${done > 0 && W.kind !== 'test' ? `<button class="btn" id="saveP">שמור מה שעשיתי וסיים</button>` : ''}
    <button class="btn ghost danger" id="drop">צא בלי לשמור</button>`, m => {
    $('#cont', m).onclick = closeModal;
    if ($('#saveP', m)) $('#saveP', m).onclick = () => { closeModal(); if (W && !W.done) finishWorkout(true); }; // the last timer may have ended behind the sheet
    $('#drop', m).onclick = () => { closeModal(); closeOverlay(); };
  });
}
// v3.79: one external-focus cue per main exercise (Wulf 2013)
const EXT_CUE = {
  pullup: 'משוך את המוט אל החזה', negative: 'תן למוט "לברוח" ממך הכי לאט שאפשר', tablerow: 'משוך את השולחן אל החזה',
  pushup: 'דחוף את הרצפה ממך', dips: 'דחוף את המשטח לכיוון הרצפה', pike: 'דחוף את הרצפה ממך, לכיוון התקרה',
  split: 'דחוף את הרצפה מתחת לרגל הקדמית', bridge: 'דחוף את הרצפה עם העקבים', slrdl: 'הגע עם היד לרצפה רחוק ממך',
  broadjump: 'קפוץ אל נקודה רחוקה על הרצפה', squat: 'דחוף את הרצפה מתחתיך', nordic: 'לך לאט לאט אל הרצפה'
};
function renderStep() {
  stopTimer();
  W.mode = 'work';
  persistActive();
  const st = W.steps[W.i], it = st.it, ex = EX[it.ex];
  const o = overlay();
  const pct = W.i / W.steps.length * 100;
  const isTest = !!it.test;
  let body;
  if (isTest) {
    const prev = it.test === 'pull' ? bestPull() : it.test === 'row' ? bestRow() : bestPush();
    const std = it.test === 'pull' ? 'נספר רק: מתלייה עם ידיים ישרות, עד סנטר מעל המוט, בלי נדנוד.' : it.test === 'push' ? 'נספר רק: גוף ישר, חזה עד גובה אגרוף מהרצפה, ויישור מלא של הידיים למעלה.' : '';
    body = `<div class="banner good center">מקסימום חזרות נקיות. ${prev ? `שיא קודם: <b>${prev}</b>` : 'זו הפעם הראשונה: המספר הזה הוא נקודת הפתיחה שלך.'}${std ? `<br><span class="small">${std} ככה המבדקים ניתנים להשוואה.</span>` : ''}</div>
      ${counterHtml(0)}
      <p class="center small">לחץ + אחרי כל חזרה, או כוון את המספר בסוף.</p>
      <button class="btn primary" id="doneSet">✓ סיימתי: <span id="cvb">0 חזרות</span></button>`;
  } else if (it.reps) {
    const weak = st.side && it.weak === st.side, R = weak ? it.weakReps : it.reps;
    const amrap = it.amrap && st.set === it.sets;
    body = `<div class="center">${amrap ? `<div class="banner good small">סט אחרון: כמה שיותר נקיות, חזרה אחת לפני כשל. מינימום ${R}.${bestSetEver(it.ex) > R ? ` השיא שלך בסט: <b>${bestSetEver(it.ex)}</b>.` : ''}</div>` : ''}${weak ? '<div class="banner small">🩹 הצד שנפצע: פחות חזרות, בלי כאב.</div>' : ''}<span class="small muted">${amrap ? '' : `יעד: ${R}${st.side ? ' בצד הזה' : ''}. כמה עשית בפועל?`}</span></div>
      ${counterHtml(R)}
      <button class="btn primary" id="doneSet">✓ עשיתי <span id="cvb">${repsWord(R)}</span></button>`;
  } else {
    // v3.61: the clock starts by itself after a short count-in (it was easy to forget the start button)
    body = `${ringWrap(`<div class="timer" id="tv">${fmt(it.secs)}</div>`)}${['plank', 'sideplank', 'wallsit', 'copenhagen', 'hang', 'carry'].includes(it.ex) ? '<p class="center small muted" style="margin:4px 0">נושמים רגיל לאורך כל ההחזקה, בלי לעצור נשימה.</p>' : ''}
      <div class="center small acc" id="prep" aria-live="polite"></div>
      <div class="row" style="gap:8px"><button class="btn primary grow" id="startT">▶ עכשיו</button><button class="btn grow" id="holdT">⏸ רגע</button><button class="btn ghost grow" id="doneSet">✓ סיימתי</button></div>`;
  }
  // Chunk the session into its parts (warm-up, core, main...): "1 of 3" feels doable, "1 of 17" does not.
  const secs = [...new Set(W.items.map(x => x.sec))], si = secs.indexOf(it.sec);
  const inSec = W.items.filter(x => x.sec === it.sec), posInSec = inSec.indexOf(it) + 1;
  if (W.lastSec != null && W.lastSec !== it.sec) {
    toast(si === secs.length - 1 && secs.length > 2 ? `החלק האחרון: ${it.sec}. כמעט שם 💪` : `סיימת: ${W.lastSec} ✓ עכשיו: ${it.sec}`, 2600);
  } else if (!W.halfSaid && W.i >= W.steps.length / 2 && W.steps.length > 6) {
    W.halfSaid = true; toast('חצי מהאימון מאחוריך 💪', 2400);
  }
  W.lastSec = it.sec;
  o.innerHTML = `${headHtml(`${secs.length > 1 ? `חלק ${si + 1}/${secs.length}: ` : ''}${it.sec} · ${posInSec} מתוך ${inSec.length}`, pct)}
    <div class="ov-body">
      <h2 class="center">${esc(ex.name)}</h2>
      ${EXT_CUE[it.ex] && !isTest ? `<p class="center small acc" style="margin:-4px 0 6px">🎯 ${EXT_CUE[it.ex]}</p>` : ''}
      <div class="demo" id="demo"></div>
      <div class="setdots">${Array.from({ length: it.sets }, (_, k) => `<i class="${k + 1 < st.set ? 'f' : k + 1 === st.set ? 'c' : ''}"></i>`).join('')}</div>
      <div class="center muted">${isTest ? 'מבדק' : `סט ${st.set} מתוך ${it.sets}`}${st.side ? ` · <b class="sidepill">${st.side === 'צד ימין' ? '① ימין' : '② שמאל'}</b> <span class="small">(ימין + שמאל = סט אחד)</span>` : ''}</div>
      ${body}
      ${it.note ? `<div class="banner small wnote">${esc(it.note)}</div>` : ''}
      <div class="wtools ${W.hist.length ? 'n6' : 'n5'}">
        <button id="easy"><i>🪶</i><span>קשה מדי?</span></button>
        <button id="more"><i>📖</i><span>הסבר</span></button>
        <button id="ytEx"><i>▶</i><span>סרטון</span></button>
        ${W.hist.length ? '<button id="undo"><i>↩</i><span>סט קודם</span></button>' : ''}
        <button id="skipEx"><i>⏭</i><span>דלג</span></button><button id="painEx"><i>🩹</i><span>כואב</span></button>
      </div>
    </div>`;
  o.querySelector('.ov-body').classList.add('wk');
  o.scrollTop = 0;
  new DemoAnim($('#demo'), it.ex);
  wireQuit();
  $('#easy').onclick = () => modal(`<h3>קשה מדי?</h3><p style="color:var(--text)"><b>גרסה קלה יותר:</b> ${esc(ex.easier)}</p><p class="small">עדיף גרסה קלה ונכונה מגרסה קשה ועקומה. זה עדיין נחשב.</p>
    ${it.reps && !isTest && it.reps > 1 ? `<button class="btn primary" id="lower">להוריד את היעד ל-${Math.max(1, it.reps - 2)} (גם בפעמים הבאות)</button>` : ''}<button class="btn" id="ok">הבנתי</button>`, m => {
    $('#ok', m).onclick = closeModal;
    if ($('#lower', m)) $('#lower', m).onclick = () => { it.reps = Math.max(1, it.reps - 2); if (it.sec === 'עיקרי') S.prog[it.ex] = { t: it.reps }; save(); closeModal(); toast(`היעד ירד ל-${it.reps}. זה חכם, לא חלש.`); renderStep(); };
  });
  $('#more').onclick = () => exDetail(it.ex);
  $('#ytEx').onclick = () => openYt(it.ex);
  if ($('#undo')) $('#undo').onclick = undoLast;
  if ($('#skipEx')) $('#skipEx').onclick = () => askSkipExercise(it, ex);
  if ($('#painEx')) $('#painEx').onclick = () => painNow(it);
  const cv = $('#cv'), cvb = $('#cvb');
  $$('.counter button', o).forEach(b => b.onclick = () => { const v = Math.max(0, +cv.textContent + +b.dataset.d); cv.textContent = v; if (cvb) cvb.textContent = repsWord(v); vib(10); cv.classList.remove('bump'); void cv.offsetWidth; cv.classList.add('bump'); });
  let timerStarted = false;
  const go = () => { timerStarted = true; const p = $('#prep'); if (p) p.textContent = ''; const h = $('#holdT'); if (h) h.hidden = true; startTimer(it.secs, $('#tv'), () => completeSet(it.secs)); };
  if ($('#startT')) {
    $('#startT').onclick = go;
    // count-in: 5 s (3 s when switching to the second side), with a beep on each of the last 3
    let n = st.side === 'צד שמאל' ? 3 : 5;
    const prep = $('#prep'), tick = () => { if (prep) prep.textContent = `השעון מתחיל לבד בעוד ${n}…`; };
    tick();
    const id = setInterval(() => {
      if (!W || W.int !== id) { clearInterval(id); return; }
      n--; if (n <= 0) { go(); return; }
      if (n <= 3) beep(560, 70);
      tick();
    }, 1000);
    W.int = id;
    $('#holdT').onclick = () => { stopTimer(); if (prep) prep.textContent = 'השעון מחכה. לוחצים "עכשיו" כשמוכנים.'; $('#holdT').hidden = true; };
  }
  // A timed set ended early: count it only if the timer ran.
  $('#doneSet').onclick = () => completeSet(cv ? +cv.textContent : (timerStarted ? it.secs : 0));
}
// A ring around a countdown that drains with the time, readable from the corner of the eye mid-set.
function ringWrap(inner) {
  return `<div class="tring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="tr-bg" cx="60" cy="60" r="54"/><circle class="tr-fg" cx="60" cy="60" r="54" pathLength="100"/></svg>${inner}</div>`;
}
function setRing(el, frac, left) {
  const r = el && el.closest('.tring'); if (!r) return;
  const f = Math.max(0, Math.min(1, frac));
  r.style.setProperty('--p', f);
  r.classList.toggle('low', left != null && left > 0 && left <= 3.5);
}
function startTimer(secs, el, onEnd) {
  stopTimer();
  const end = Date.now() + secs * 1000;
  let lastBeep = null;
  const btn = $('#startT'); if (btn) btn.hidden = true;
  beep(700, 90);
  const id = setInterval(() => {
    if (!W || W.int !== id) { clearInterval(id); return; } // orphaned timer: never fire
    const left = (end - Date.now()) / 1000;
    el.textContent = fmt(left);
    setRing(el, left / secs, left);
    const s = Math.ceil(left);
    if (s <= 3 && s > 0 && s !== lastBeep) { lastBeep = s; beep(660, 90); }
    if (left <= 0) { stopTimer(); beep(990, 350); vib(300); onEnd(); }
  }, 150);
  W.int = id;
}
function completeSet(value, confirmed) {
  if (!W || W.done || !W.steps[W.i]) return;
  const st0 = W.steps[W.i];
  if (st0.it.test && value === 0 && !confirmed) {
    modal(`<h3>0 חזרות?</h3><p>התוכנית תיבנה מחדש לפי המספר הזה. ${st0.it.test === 'pull' ? 'אם ניסית ויצא 0, זה בסדר גמור: מתחילים ממתח שלילי.' : 'אם ניסית ויצא 0, זה בסדר גמור.'} לא ניסית היום? לוחצים "דלג" במסך המבדק והתוצאה הקודמת נשארת.</p><button class="btn primary" id="y0">ניסיתי, 0</button><button class="btn ghost" id="n0">לא, אתקן</button>`, m => { $('#n0', m).onclick = closeModal; $('#y0', m).onclick = () => { closeModal(); completeSet(0, true); }; });
    return;
  }
  stopTimer();
  const st = W.steps[W.i], it = st.it;
  const h = { i: W.i, ex: it.ex, test: it.test || null };
  if (it.test) W.test[it.test] = value;
  else if (st.side === 'צד ימין') { W.sideV = value; h.noLog = true; } // logged once with the left side
  else {
    // v3.71: with one side lighter after an injury, the healthy side's number is the one that counts for progress
    const both = st.side && W.sideV != null;
    h.rv = W.sideV; (W.log[it.ex] = W.log[it.ex] || []).push(!both ? value : it.weak ? (it.weak === 'צד ימין' ? value : W.sideV) : Math.min(W.sideV, value)); W.sideV = null;
  }
  W.hist.push(h);
  vib(40);
  if (it.reps && !it.test && !h.noLog) { const prevBest = S.sessions.reduce((m, s) => s.log && s.log[it.ex] && s.log[it.ex].length ? Math.max(m, ...s.log[it.ex]) : m, 0), lg = W.log[it.ex] || [], v = lg[lg.length - 1];
    if (prevBest >= 3 && v > prevBest && !(W.pbSaid || {})[it.ex]) { (W.pbSaid = W.pbSaid || {})[it.ex] = 1; toast(`🏆 שיא אישי בסט: ${v} ${EX[it.ex].name}!`, 3000); } }
  // v3.76: a big gap between the sides (both logged, no injury): kept for the finish screen
  if (st.side === 'צד שמאל' && h.rv != null && !it.weak && Math.max(h.rv, value) >= 5 && Math.abs(h.rv - value) / Math.max(h.rv, value) > 0.15) (W.asym = W.asym || {})[it.ex] = { r: h.rv, l: value };
  if (W.i >= W.steps.length - 1) { finishWorkout(false); return; }
  let rest = st.side === 'צד ימין' ? 5 : it.rest, restNote = '';
  const nx = W.steps[W.i + 1], sameEx = nx && nx.it === it;
  if (sameEx && it.reps && !it.test && st.side !== 'צד ימין') {
    const tgtR = st.side && it.weak === st.side ? it.weakReps : it.reps, logd = W.log[it.ex] || [];
    // v3.76: rep loss: the set fell 30%+ below the first one = the fatigue now costs more than it builds
    if (logd.length >= 2 && logd[0] >= 4 && value <= logd[0] * 0.7) restNote = `ירידה של ${Math.round((1 - value / logd[0]) * 100)}% מהסט הראשון. אפשר לעצור את התרגיל כאן (כפתור "דלג" בסט הבא): עוד סטים בעייפות כזו מוסיפים עייפות יותר משריר (Pareja-Blanco 2017).`;
    // v3.76: a missed target = the muscle did not recover yet. 30 seconds more keeps the next set's reps up.
    if (value < tgtR) { rest += 30; restNote = restNote || `פספסת את היעד: 30 שניות מנוחה נוספות. מנוחה ארוכה יותר שומרת על מספר החזרות בסט הבא (Willardson 2006).`; }
  }
  W.i++;
  if (rest > 0) renderRest(rest, restNote); else renderStep();
}
function undoLast() {
  const h = W.hist.pop();
  if (!h) return;
  if (h.skipEx) delete W.skipped[h.skipEx];
  else if (h.test) delete W.test[h.test];
  else if (!h.noLog && W.log[h.ex]) { W.log[h.ex].pop(); if (h.rv != null) W.sideV = h.rv; }
  W.i = h.i;
  toast('חזרת לסט הקודם');
  renderStep();
}
function askSkipExercise(it, ex) {
  modal(`<h3>לדלג על ${esc(ex.name)}?</h3><p>${it.test ? 'זה בסדר. החלק הזה לא נבדק היום, והתוצאה הקודמת שלך נשארת.' : 'זה בסדר. אין מוט, כואב משהו, או פשוט לא היום. התרגיל הזה לא ייחשב להתקדמות היום.'}</p>
    <button class="btn primary" id="yes">כן, לדלג</button><button class="btn ghost" id="no">ביטול</button>`, m => {
    $('#no', m).onclick = closeModal;
    $('#yes', m).onclick = () => {
      closeModal(); if (!W || !W.steps[W.i]) return; stopTimer();
      const cur = W.steps[W.i].ii;
      W.hist.push({ i: W.i, skipEx: it.ex });
      W.skipped[it.ex] = true;
      let j = W.i; while (j < W.steps.length && W.steps[j].ii === cur) j++;
      if (j >= W.steps.length) { finishWorkout(false); return; }
      W.i = j; renderStep();
    };
  });
}
function renderRest(secs, note) {
  stopTimer();
  W.mode = 'rest';
  persistActive();
  const next = W.steps[W.i], ex = EX[next.it.ex], ni = next.it;
  const prev = W.steps[W.i - 1], swap = prev && prev.it === ni && next.side === 'צד שמאל';
  const amrapN = ni.amrap && next.set === ni.sets && !next.side;
  const what = ni.test ? 'מקסימום חזרות' : ni.reps ? (amrapN ? `כמה שיותר (מינימום ${ni.reps})` : `${repsWord(ni.reps)}${next.side ? ' בצד הזה' : ''}`) : `${ni.secs} שניות${next.side ? ' בצד הזה' : ''}`;
  const tips = TIPS.filter(t => W.kind === 'run' || !/ריצ/.test(t));
  const o = overlay();
  let end = Date.now() + secs * 1000, total = secs;
  o.innerHTML = `${headHtml('מנוחה', W.i / W.steps.length * 100)}
    <div class="ov-body center wk rest">
      <h2>${swap ? 'מחליפים צד' : 'מנוחה'}</h2>
      ${(() => { const pv = W.steps[W.i - 1], lg = pv && W.log[pv.it.ex]; return pv && pv.it.reps && lg && lg.length && !swap ? `<p class="small muted" style="margin:-6px 0 6px">בסט הקודם: <b>${lg[lg.length - 1]}</b> ${pv.it.reps ? 'מתוך ' + pv.it.reps : ''}</p>` : ''; })()}
      ${ringWrap(`<div class="timer" id="rv">${fmt(secs)}</div>`)}
      <div class="row" style="justify-content:center;gap:10px"><button class="btn small" id="plus"><bdi>+15</bdi> שניות</button><button class="btn small" id="skip">דלג ⟵</button></div>
      ${W.steps.length - W.i <= Math.max(3, W.steps.length / 3) ? `<p class="acc" style="margin:12px 0 0"><b>${W.steps.length - W.i === 1 ? 'עוד סט אחד וסיימת' : `עוד ${W.steps.length - W.i} סטים וסיימת`}</b></p>` : ''}
      ${note ? `<div class="banner small mt" style="text-align:start">${esc(note)}</div>` : ""}
      <div class="card mt nextc" style="text-align:start"><div class="demo" id="demo"></div><div><div class="small muted">הבא בתור · סט ${next.set} מתוך ${ni.sets}${next.side ? ' · ' + next.side : ''}</div><h3 style="margin:4px 0 4px">${esc(ex.name)}</h3><div class="nextq">🎯 <b>${what}</b></div></div></div>
      ${note ? "" : `<p class="small">${esc(personalTip(rnd(tips)))}</p>`}
      <button class="btn sub mt" id="undo">↩ ביטול הסט האחרון</button>
    </div>`;
  new DemoAnim($('#demo'), next.it.ex, { noLabel: true });
  wireQuit();
  let lastBeep = null;
  const id = setInterval(() => {
    if (!W || W.int !== id) { clearInterval(id); return; }
    const left = (end - Date.now()) / 1000;
    const el = $('#rv'); if (el) { el.textContent = fmt(left); setRing(el, left / total, left); }
    const s = Math.ceil(left);
    if (s <= 3 && s > 0 && s !== lastBeep) { lastBeep = s; beep(660, 90); }
    if (left <= 0) { stopTimer(); beep(990, 300); vib(250); renderStep(); }
  }, 150);
  W.int = id;
  $('#plus').onclick = () => { end += 15000; total = Math.max(total, (end - Date.now()) / 1000); };
  $('#skip').onclick = () => { stopTimer(); W.restSkips = (W.restSkips || 0) + 1; if (W.restSkips === 3) toast('מנוחה מלאה בין סטים נותנת יותר חזרות ויותר כוח (Schoenfeld 2016). שווה לחכות.', 3500); renderStep(); };
  $('#undo').onclick = () => { stopTimer(); undoLast(); };
}
// Shared "pain" safety message for strength and run.
function painModal(then) {
  modal(`<h2>חשוב: כאב</h2><p style="color:var(--text)">כאב חד, כאב במפרק (יד, כתף, ברך, גב) או כאב שנשאר למחרת זה סימן לעצור.</p><ul class="cues"><li>במפרק שכואב לא מתאמנים עד שהכאב עובר</li><li>אם זה חוזר, הולכים לרופא או לפיזיותרפיסט</li><li>בינתיים אפשר לעשות תרגילים שלא מכאיבים</li></ul><p class="small">התוכנית לא תעלה את הקושי אחרי אימון כזה.</p><button class="btn primary" id="ok">הבנתי</button>`, m => $('#ok', m).onclick = () => { closeModal(); then(); });
}
// One tap answers and saves: no extra "save" step between finishing and the reward.
function rateHtml(opts) {
  return `<h3 class="mt">איך היה?</h3><p class="small" style="margin:-4px 0 10px">לחיצה אחת שומרת. התשובה קובעת את היעדים של הפעם הבאה.</p><div id="rate">${opts.map(([k, t]) => `<button class="chip" data-r="${k}">${t}</button>`).join('')}</div>`;
}
// The chosen answer shows for a quarter second, then it is saved.
function saveAnswer(el, go) {
  setTimeout(() => {
    if (!el.isConnected) return; // left with "delete without saving" in that quarter second: nothing to save
    if ($('.modal #drop')) closeModal(true); // Back right after the answer: it is saved, so the question is moot
    go();
  }, 250);
}
function wireRate(onSave) {
  let done = false;
  $$('#rate .chip').forEach(c => c.onclick = () => {
    if (done) return; done = true;
    $$('#rate .chip').forEach(x => x.classList.toggle('on', x === c)); vib(30);
    saveAnswer(c, () => onSave(c.dataset.r));
  });
}
// The reward lands the moment the workout ends, not after a form.
function finishFx(big) {
  if (big) confetti();
  beep(660, 120); setTimeout(() => beep(880, 120), 130); setTimeout(() => beep(1180, 260), 260); vib(120);
}
// What went up since the last time each main exercise was done: specific, and only the positive.
function strengthGains() {
  const out = [];
  [...new Set(W.items.filter(it => it.sec === 'עיקרי' && it.reps && !W.skipped[it.ex]).map(it => it.ex))].forEach(ex => {
    const now = (W.log[ex] || []).reduce((a, b) => a + b, 0);
    const prev = S.sessions.slice().reverse().find(s => s.log && s.log[ex] && s.log[ex].length);
    if (!prev || !now) return;
    const was = prev.log[ex].reduce((a, b) => a + b, 0);
    if (now > was) out.push(`${esc(EX[ex].name)}: <b class="acc"><bdi>+${now - was}</bdi></b> חזרות`);
  });
  // Keep the rating question in view: three lines at most.
  return out.length > 3 ? out.slice(0, 3).concat(`ועוד ${out.length - 3} תרגילים`) : out;
}
// This week at a glance: trained days filled, planned days outlined (goal gradient toward the week).
function weekDots() {
  const today = new Date(), sun = addDays(today, -today.getDay()), from = dk(startDate());
  let done = 0, plan = 0;
  const cells = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(sun, i), k = dk(d), did = didOn(k), sch = k >= from && isSched(d);
    if (sch) plan++; if (did) done++;
    return `<div class="wd${did ? ' did' : sch ? ' plan' : ''}${i === today.getDay() ? ' now' : ''}"><i>${did ? '✓' : sch ? '' : '·'}</i><span>${'אבגדהוש'[i]}</span></div>`;
  }).join('');
  const txt = plan && done >= plan ? 'כל האימונים של השבוע בוצעו 🎯' : plan ? `השבוע: ${done} מתוך ${plan} אימונים` : '';
  return `<div class="card"><div class="wdays">${cells}</div>${txt ? `<p class="small" style="margin:8px 0 0">${txt}</p>` : ''}</div>`;
}
// The next session as a plan: when, the user's own cue, and what.
function nextWorkoutLine() {
  const p = S.profile, today = new Date();
  for (let i = 1; i <= 7; i++) {
    const d = addDays(today, i), t = p.sched[d.getDay()];
    if (t !== '-') return `${i === 1 ? 'מחר' : 'ביום ' + DAYNAMES[d.getDay()]}, ${esc(p.when)}: ${TYPE_NAME[t]}`;
  }
  return '';
}
// XP: full value once per day; extra sessions the same day give a small bonus (no farming).
function sessionXp(base, partial, kind, day) {
  const today = S.sessions.filter(s => s.date === (day || dk()));
  if (today.some(s => s.type === kind) || (kind === 'mini' && today.length)) return 5;
  return partial ? Math.max(8, Math.round(base / 2)) : base;
}
function finishWorkout(partial) {
  if (!W) return;
  stopTimer();
  // everything skipped: nothing to save, and it must not count as a training day
  if (W.kind !== 'test' && !setsDone()) { closeOverlay(); toast('לא נעשה אף סט, אז לא נרשם אימון.', 3500); return; }
  W.done = true;
  const mains = W.items.filter(i => i.sec === 'עיקרי').length;
  const skippedMain = W.items.filter(i => i.sec === 'עיקרי' && W.skipped[i.ex]).length;
  const forcedPartial = !partial && mains > 0 && skippedMain * 2 >= mains;
  partial = partial || forcedPartial;
  persistActive(true, partial);
  const mins = Math.min(180, Math.max(1, Math.round((Date.now() - W.t0) / 60000)));
  const sets = setsDone();
  const o = overlay();
  if (W.kind === 'test') { finishTest(mins); return; }
  if (W.kind === 'anchor') { finishAnchor(); return; }
  if (W.kind === 'fifa') { finishFifa(); return; }
  finHold = 'workout';
  const gains = partial ? [] : strengthGains(), fbList = W.kind === 'rehab' ? [] : fbExercises(fbDone(W.items));
  finishFx(!partial);
  o.innerHTML = `<div class="ov-body center" style="padding-top:40px">
    <div class="fin-ico">${partial ? '👍' : '💪'}</div>
    <h1>${partial ? 'אימון חלקי' : 'סיימת!'}</h1>
    <p>${forcedPartial ? 'דילגת על חצי מהתרגילים או יותר, אז זה נשמר כחלקי. עדיין הרבה יותר מאפס.' : partial ? 'חלקי זה הרבה יותר מאפס. ככה בונים הרגל. נשאר לסמן איך היה, והוא נשמר.' : W.kind === 'mini' ? 'גם מינון קטן, סט אחד לתרגיל, שומר על הכוח במשך שבועות (Spiering 2021).' : 'עוד הצבעה לאדם שאתה רוצה להיות.'}</p>
    <div class="stats mt"><div class="stat"><b>${mins}</b><span>דקות</span></div><div class="stat"><b>${sets}</b><span>סטים</span></div></div>
    ${W.asym && Object.keys(W.asym).length ? `<div class="card" style="text-align:start"><h3>⚖ פער בין הצדדים</h3><ul class="cues">${Object.entries(W.asym).map(([ex, a]) => `<li>${esc(EX[ex].name)}: ימין ${a.r}, שמאל ${a.l}. באימון הבא מתחילים בצד ה${a.r < a.l ? 'ימני' : 'שמאלי'} (החלש), והצד החזק עושה אותו מספר.</li>`).join('')}</ul><p class="small">פער של יותר מ-15% בין הצדדים קשור לביצועים נמוכים יותר ולסיכון פציעה (Bishop 2018). מתחילים בצד החלש כשהוא רענן.</p></div>` : ''}
    ${gains.length ? `<div class="card gain"><h3>📈 יותר מהפעם הקודמת</h3><ul class="cues">${gains.map(g => `<li>${g}</li>`).join('')}</ul></div>` : ''}
    ${fbList.length ? exFeedbackHtml(fbDone(W.items)) + '<button class="btn primary mt" id="fbSave">שמור ✓</button>' : W.kind === 'rehab' ? rehabPainHtml() : rateHtml([['easy', 'קל מדי'], ['ok', 'בדיוק'], ['hard', 'קשה מדי'], ['pain', 'כואב'], ['bored', 'משעמם']])}
  </div>`;
  const saveAll = rating => {
    let pv = null;
    if (W.kind === 'rehab') { pv = rating; rating = rehabTrained().some(x => pv[x.id] > painLimit(x)) ? 'pain' : 'ok'; }
    const pat = W.kind === 'strength' && !partial ? perfPattern(W.log) : null;
    const ch = processExFeedback(W.fb);
    const ci = chainInfo(), prevBest = ci.best;
    const day = W.day || dk(), comeback = ci.consec >= 1 && !didOn(day);
    const ups = (W.kind === 'strength' && !partial) ? applyProgress(rating) : [];
    const xp = sessionXp(W.kind === 'mini' ? 12 : W.kind === 'rehab' ? 20 : 30, partial, W.kind, day) + (comeback ? 10 : 0);
    if (comeback) S.flags.comeback = true;
    const wkg = {}; W.items.forEach(x => { if (x.kg) wkg[x.ex] = { kg: x.kg, reps: x.reps, sets: x.sets }; });
    if (W.items.some(x => x.amrap)) wkg.__amrap = 1;
    addSession(Object.assign({ date: day, type: W.kind, mins, sets, rating, partial: !!partial, log: W.log, xp, hour: W.hour != null ? W.hour : new Date(W.t0).getHours() }, wkg.__amrap ? { amrap: true } : {}, (delete wkg.__amrap, Object.keys(wkg).length ? { wkg } : {})));
    S.xp += xp;
    S.active = null; finHold = null;
    const badges = checkBadges();
    save(); syncReminder();
    const fin0 = more => { save(); celebrate(xp, badges, ups, comeback, prevBest, { pain: rating === 'pain', changes: ch.concat(more || []) }); };
    // v3.70: half or more of the exercises "too easy" (or the whole workout) = ask how to make it harder
    const easyN = fbList.filter(ex => W.fb && W.fb[ex] && W.fb[ex].v === 'easy').length;
    const tooEasy = W.kind === 'strength' && !partial && rating !== 'pain' && (fbList.length ? easyN * 2 >= fbList.length : rating === 'easy');
    const fin = more => tooEasy ? askHarder(finishStep(m2 => fin0((more || []).concat(m2 || [])))) : fin0(more);
    if (pv != null) rehabAfter(pv, finishStep(() => fin()));
    else if (!fbList.length && rating === 'pain') painModal(finishStep(() => fin()));
    else if (pat) coachAfterStrength(W.log, pat, finishStep(fin));
    else fin();
  };
  if (W.kind === 'rehab') { wireRehabPain(saveAll); return; }
  if (!fbList.length) { wireRate(saveAll); return; }
  wireExFeedback(o);
  $('#fbSave').onclick = () => {
    fbList.forEach(ex => { if (!W.fb[ex]) W.fb[ex] = { v: 'ok' }; });
    const vals = fbList.map(ex => W.fb[ex].v);
    saveAll(vals.includes('pain') ? 'pain' : vals.filter(v => v === 'hard').length * 2 > vals.length ? 'hard' : vals.every(v => v === 'easy') ? 'easy' : 'ok');
  };
}
// The anchor keeps the daily cue alive on rest days. It is a habit day, not a workout:
// it does not count toward the chain, workout count or progression.
function finishAnchor() {
  const k = W.day || dk(), first = !S.anchors.includes(k) && !didOn(k);
  if (!S.anchors.includes(k)) { S.anchors.push(k); S.anchors.sort(); }
  if (first) S.xp += 3;
  S.active = null;
  save(); syncReminder();
  vib(80); beep(880, 120);
  const o = overlay();
  o.innerHTML = `<div class="ov-body center" style="padding-top:60px">
    <div style="font-size:64px">⚓</div><h1>העוגן במקום</h1>
    <p>2 דקות, ויום נוסף בבניית ההרגל.</p>
    <div class="card hero" style="text-align:start"><p style="color:var(--text);margin:0">באימון הבא: אותה שעה, אותו מקום. המוח כבר מתחיל לחבר את השעה הזו לאימון.</p></div>
    <button class="btn primary mt" id="home">חזרה לבית</button></div>`;
  $('#home').onclick = closeOverlay;
}
// The warm-up before football is preparation, not a workout: it is not saved as a training day, so the day's
// real workout still waits. Starting it marks today as a football day.
function finishFifa() {
  const f = fb(); if (!f.played.includes(today())) f.played.push(today());
  S.active = null; save();
  vib(80); beep(880, 120);
  const o = overlay();
  o.innerHTML = `<div class="ov-body center" style="padding-top:60px">
    <div style="font-size:64px">⚽</div><h1>מוכן למשחק</h1>
    <p>הגוף חם, הברכיים והקרסוליים מוכנים לנחיתות ולשינויי כיוון.</p>
    <div class="card hero" style="text-align:start"><p style="color:var(--text);margin:0">נרשם שאתה משחק היום: הריצה של היום תהיה קלה, ובאימון הכוח לא יהיו קפיצות.</p></div>
    <button class="btn primary mt" id="home">חזרה לבית</button></div>`;
  $('#home').onclick = closeOverlay;
}
function applyProgress(rating) {
  const noIncrease = rating === 'hard' || rating === 'pain' || W.noProg;
  const ups = [];
  W.items.forEach(it => {
    if (!it.reps || it.sec !== 'עיקרי' || W.skipped[it.ex]) return;
    const done = W.log[it.ex] || [];
    if (done.length >= it.sets) {
      const avg = done.reduce((a, b) => a + b, 0) / done.length;
      if (avg < it.reps * 0.8 && !it.kg) { const nt = Math.max(1, Math.round(avg)); S.prog[it.ex] = { t: nt }; ups.push(`${EX[it.ex].name}: היעד הותאם ל-${nt}`); return; }
    }
    const fbv = W.fb && W.fb[it.ex] ? W.fb[it.ex].v : 'ok', step = progStep(it.ex);
    // v3.70: every set 3+ reps above the target = the target is far below you. Jump to your weakest set, not +1.
    if (!noIncrease && step && !it.kg && fbv !== 'hard' && fbv !== 'pain' && done.length >= it.sets && Math.min(...done) >= it.reps + 3) {
      const nt = Math.min(capFor(it.ex), Math.min(...done));
      if (nt > it.reps) { S.prog[it.ex] = { t: nt }; ups.push(`${EX[it.ex].name}: ${nt} (עשית הרבה מעל היעד, אז הוא קפץ)`); return; }
    }
    if (!noIncrease && step && fbv !== 'hard' && fbv !== 'pain' && done.length >= it.sets && done.every(r => r >= it.reps)) {
      // a last set far above the target means a lot in reserve: one extra rep of progress
      const bonus = it.amrap && done[done.length - 1] >= it.reps + 4 ? 1 : 0;
      const nt = Math.min(capFor(it.ex), it.reps + step + bonus);
      if (nt > it.reps) { S.prog[it.ex] = { t: nt }; ups.push(`${EX[it.ex].name}: ${nt}`); }
      else if (CAPS[it.ex] && !S.flags['cap_' + it.ex]) { S.flags['cap_' + it.ex] = true; ups.push(`${EX[it.ex].name}: הגעת ליעד המקסימלי! השלב הבא: ${EX[it.ex].harder}`); }
    }
  });
  return ups;
}
function moodLine() {
  const m = (S.moods || []).slice(-20); if (m.length < 3) return '';
  const p = Math.round(m.filter(x => x > 0).length / m.length * 100);
  return `אחרי ${p}% מהאימונים האחרונים הרגשת יותר טוב מלפני. את התחושה הזו כדאי לזכור ביום שאין חשק (Rhodes & Kates 2015).`;
}
function wireMood() { $$('[data-mood]').forEach(b => b.onclick = () => { (S.moods = S.moods || []).push(+b.dataset.mood); save(); const q = $('#moodQ'); if (q) q.innerHTML = `<p class="small" style="margin:0">${moodLine() || 'נשמר. אחרי כמה אימונים תראה כאן את התמונה.'}</p>`; }); }
function celebrate(xp, badges, ups, comeback, prevBest, extra) {
  const o = overlay(), ci = chainInfo();
  extra = extra || {};
  if (extra.elite) ups = [`🎖️ עלית לשלב ${extra.elite}: ${ELITE[extra.elite - 1].name}! ${ELITE[extra.elite - 1].goal}`].concat(ups);
  const chainRecord = prevBest != null && ci.chain > prevBest && ci.chain > 1;
  // The finish screen already celebrated; a second burst is kept for the big moments only.
  if (!extra.pain && (badges.length || extra.elite || chainRecord)) confetti();
  beep(880, 120); vib(60);
  const n = trainDays(), nx = nextWorkoutLine();
  const moodAsk = !extra.pain;
  o.innerHTML = `<div class="ov-body center" style="padding-top:32px">
    <div class="big acc">יום אימון ${n}</div>
    ${comeback ? '<p class="mt"><b style="color:var(--acc)">חזרת אחרי פספוס. זה הדבר הכי חשוב שאפשר לעשות.</b></p>' : ''}
    ${badges.length ? `<div class="card"><h3>תג חדש!</h3><div class="badges">${badges.map((b, i) => `<div class="badge got newbadge" style="--bi:${i}"><span class="i">${b.i}</span>${esc(b.t)}</div>`).join('')}</div></div>` : ''}
    <div class="hchips" style="justify-content:center;margin:10px 0 14px"><span class="hchip ${chainRecord ? 'prchip' : ''}" data-info="streak">🔥 רצף <b class="${chainRecord ? 'upbump' : ''}">${ci.chain}</b>${chainRecord ? ' · שיא חדש!' : ''}</span></div>
    ${weekDots()}
    ${nx ? `<div class="card hero" style="text-align:start"><div class="small muted">האימון הבא</div><h3 style="margin:4px 0 0">${nx}</h3><p class="small" style="margin:6px 0 0">${extra.pain ? 'אם עדיין כואב, עושים רק תרגילים שלא מכאיבים. אפשר גם להחליף בגרסת 5 דקות.' : 'אותה שעה, אותו מקום. ככה זה הופך לאוטומטי.'}</p></div>` : ''}
    ${changesHtml(extra.changes)}
    ${ups.length ? `<div class="card" style="text-align:start"><h3>📈 עדכוני יעד לפעם הבאה</h3><ul class="cues">${ups.map(u => `<li>${esc(u)}</li>`).join('')}</ul></div>` : ''}
    ${moodAsk ? `<div class="card" id="moodQ" style="text-align:start"><div class="small muted">איך אתה מרגיש עכשיו לעומת לפני האימון?</div><div class="cio mt"><button class="chip" data-mood="1">יותר טוב</button><button class="chip" data-mood="0">אותו דבר</button><button class="chip" data-mood="-1">פחות טוב</button></div></div>` : ''}
    <p style="color:var(--text)">${esc(extra.pain ? 'עצרת כשהגוף ביקש. זה חלק מלהתאמן חכם, לא חולשה.' : rnd(['אתה אדם שמתאמן. זה לא תלוי במוטיבציה, זה מי שאתה.', 'מה שעשית היום ירגיש קטן. אחרי חודשיים זה ירגיש ענק.', 'לא השווית את עצמך לאף אחד, ועדיין התקדמת.', 'הגוף שלך זוכר. כל אימון מחזיר עוד חתיכה.']))}</p>
    ${extra.runIdx != null ? '<button class="btn mt" id="act">📊 כל המדדים של הריצה</button>' : ''}
    <button class="btn primary mt" id="home">חזרה לבית</button>
  </div>`;
  $('#home').onclick = closeOverlay;
  wireMood();
  if ($('#act')) $('#act').onclick = () => runDetail(extra.runIdx);
}
function finishTest(mins) {
  const prev = S.tests.filter(t => !t.initial).slice(-1)[0] || S.tests.slice(-1)[0] || { pull: 0, push: 0 };
  const pb = bestPull(), qb = bestPush();
  // v4.20: a part that was skipped (or taken out because of pain) is not a zero: the last result carries on, marked as not tested
  const last = lastTest(), g = W.test, bar = !W.items.some(x => x.test === 'row'), didP = g.pull != null, didR = g.row != null, didQ = g.push != null;
  if (!didP && !didR && !didQ) { closeOverlay(); toast('שום חלק מהמבדק לא נעשה, אז לא נשמר מבדק. התוצאות הקודמות נשארו.', 4500); return; }
  const t = { date: W.day || dk(), pull: didP ? g.pull : last.pull, push: didQ ? g.push : last.push };
  if (!bar) { t.noBar = true; if (didR) t.row = g.row; } else if (!didP) t.noPull = true;
  if (!didQ) t.noPush = true;
  const record = (didP && t.pull > pb) || (didQ && t.push > qb) || (didR && t.row > bestRow());
  S.tests.push(t); S.tests.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); // a resumed test may belong to an earlier day
  if (t.noBar && t.row > 0) S.prog.tablerow = { t: Math.max(3, Math.round(t.row * 0.7)) };
  const eUp = eliteCheck();
  const fresh = pullTargets(), formula = { pullup: fresh.pullReps, pushup: fresh.pushReps, negative: fresh.negReps };
  ['pullup', 'pushup', 'negative'].forEach(ex => {
    const cur = S.prog[ex] && S.prog[ex].t;
    if (!cur) return;
    const f = formula[ex], cap = capFor(ex);
    S.prog[ex] = { t: Math.max(1, cur < f ? Math.min(f, cur + 2) : Math.min(cur, cap)) };
  });
  let xp = 30; if (record) { xp += 25; S.flags.record = true; }
  addSession({ date: t.date, type: 'test', mins, sets: [didP, didR, didQ].filter(Boolean).length, rating: 'ok', log: {}, xp, test: t });
  S.xp += xp;
  S.active = null;
  const badges = checkBadges();
  save(); syncReminder();
  const d = (a, b) => a - b > 0 ? `<span class="acc"><bdi>+${a - b}</bdi></span>` : a - b < 0 ? `<span style="color:var(--warn)"><bdi>${a - b}</bdi></span>` : '<span class="muted">=</span>';
  const o = overlay();
  if (record) confetti();
  o.innerHTML = `<div class="ov-body center" style="padding-top:40px">
    <h1 class="${record ? 'prpop' : ''}">${record ? '🎉 שיא חדש!' : 'מבדק נשמר'}</h1>
    <div class="stats mt">${[didR ? `<div class="stat"><b>${t.row}</b><span>חתירות${bestRow() > t.row ? '' : ' (שיא)'}</span></div>` : '', didP ? `<div class="stat"><b>${t.pull}</b><span>מתח ${d(t.pull, prev.pull)}</span></div>` : '', didQ ? `<div class="stat"><b>${t.push}</b><span>שכיבות ${d(t.push, prev.push)}</span></div>` : ''].join('')}</div>
    ${(didP || didR) && didQ ? '' : `<p class="small">${didQ ? (bar ? 'המתח לא נבדק' : 'החתירות לא נבדקו') : 'השכיבות לא נבדקו'} היום. התוצאה הקודמת נשארת.</p>`}
    <p class="mt">${record ? 'זו ההוכחה שזה עובד.' : 'לא כל מבדק הוא שיא. עייפות, שינה ויום בבית ספר משפיעים. המגמה לאורך זמן היא מה שחשוב.'}</p>
    ${eUp ? `<div class="banner good">🎖️ עלית לשלב ${eUp}: ${ELITE[eUp - 1].name}! <span class="goal">${ELITE[eUp - 1].goal}</span></div>` : ''}<p class="small">התוכנית עודכנה לפי התוצאות. מבדק הבא בעוד 14 יום.</p>
    ${badges.length ? `<div class="badges">${badges.map((b, i) => `<div class="badge got newbadge" style="--bi:${i}"><span class="i">${b.i}</span>${esc(b.t)}</div>`).join('')}</div>` : ''}
    <button class="btn primary mt" id="home">חזרה לבית</button></div>`;
  $('#home').onclick = closeOverlay;
}

// ---------- run player ----------
let R = null;
function startRun(prebuilt) {
  const b = prebuilt || buildRun();
  R = { ...b, i: 0, end: Date.now() + b.phases[0].s * 1000, paused: false, left: 0, t0: Date.now(), day: dk(), int: null, lastBeep: null, skippedRun: 0, skipAll: 0, lastSave: 0 };
  native('keepScreenOn', true);
  renderRunPhase();
  R.int = setInterval(runTick, 200);
}
// v3.60: seconds actually done: finished phases minus what was skipped, plus the current phase. Pauses and the app being closed do not count.
function runActiveSecs() {
  if (!R) return 0;
  const cur = R.phases[R.i], left = R.paused ? R.left / 1000 : (R.end - Date.now()) / 1000;
  return Math.max(0, R.phases.slice(0, R.i).reduce((s, p) => s + p.s, 0) - (R.skipAll || 0) + (cur ? Math.max(0, cur.s - Math.max(0, left)) : 0));
}
function runTick() {
  if (!R || R.paused || R.done) return;
  const left = (R.end - Date.now()) / 1000;
  const el = $('#rt'); if (el) el.textContent = fmt(left);
  const tot = R.phases.slice(R.i + 1).reduce((s, p) => s + p.s, 0) + Math.max(0, left);
  const te = $('#tot'); if (te) te.textContent = fmt(tot);
  const s = Math.ceil(left);
  if (s <= 3 && s > 0 && s !== R.lastBeep) { R.lastBeep = s; beep(660, 90); }
  if (Date.now() - R.lastSave > 5000) { R.lastSave = Date.now(); persistActive(); }
  // Timers can stall when the screen goes off. Advance from the scheduled end, not from "now",
  // so the plan stays on real time instead of stretching.
  if (left <= 0) nextRunPhase(true);
}
function nextRunPhase(onSchedule) {
  const prevEnd = R.end;
  R.i++; R.lastBeep = null;
  if (R.i >= R.phases.length) { clearInterval(R.int); R.int = null; beep(990, 500); vib(600); finishRun(false); return; }
  R.end = (onSchedule ? prevEnd : Date.now()) + R.phases[R.i].s * 1000;
  const k = R.phases[R.i].k;
  beep(k !== 'walk' ? 1100 : 520, 450); vib(k !== 'walk' ? 500 : 250);
  persistActive();
  renderRunPhase();
}
function renderRunPhase() {
  const ph = R.phases[R.i], o = overlay();
  const nx = R.phases[R.i + 1];
  const leftNow = R.paused ? R.left : R.end - Date.now();
  o.innerHTML = `${headHtml(R.title || `ריצה-הליכה · רמה ${R.week}`, R.i / R.phases.length * 100)}
    <div class="ov-body">
      <div class="phase ${ph.k === 'walk' ? 'walk' : 'run'}"><div class="pn">${ph.k === 'fast' ? '⚡ מהיר' : ph.k === 'run' ? '🏃 רוץ' : '🚶 הליכה'}</div><div class="small">${esc(phaseSub(ph))}</div>
      <div class="timer" id="rt">${fmt(leftNow / 1000)}</div></div>
      <div class="demo" id="demo"></div>
      <div class="row sp mt"><span class="muted">נשאר בסך הכל</span><b id="tot"></b></div>
      <div class="row sp"><span class="muted">הבא</span><b>${nx ? (nx.k === 'walk' ? 'הליכה ' : 'ריצה ') + fmt(nx.s) : 'סיום'}</b></div>
      <div class="row mt"><button class="btn grow" id="pause">${R.paused ? '▶ המשך' : '⏸ השהה'}</button><button class="btn grow" id="skipP">דלג ⟵</button></div>
      <p class="small mt">אל תכבה את המסך באמצע. הוא נשאר דלוק לבד, ככה הצפצופים והרטט מגיעים בזמן.</p>
      <ul class="cues">${(ph.k !== 'walk' ? EX.run.cues : ['הליכה מהירה, לא עוצרים', 'נושמים עמוק דרך האף', 'מנערים ידיים וכתפיים']).map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    </div>`;
  new DemoAnim($('#demo'), ph.k === 'walk' ? 'walk' : 'run', { noLabel: true });
  wireQuit();
  $('#pause').onclick = () => {
    if (R.paused) { R.end = Date.now() + R.left; R.paused = false; } else { R.left = R.end - Date.now(); R.paused = true; }
    $('#pause').textContent = R.paused ? '▶ המשך' : '⏸ השהה';
    persistActive();
  };
  $('#skipP').onclick = () => {
    const cur = R.phases[R.i];
    const rest = Math.max(0, (R.paused ? R.left : R.end - Date.now()) / 1000);
    if (cur.k !== 'walk') R.skippedRun += rest;
    R.skipAll = (R.skipAll || 0) + rest;
    R.paused = false; nextRunPhase(false);
  };
  if (!R.paused) runTick(); else { const te = $('#tot'); if (te) te.textContent = fmt(R.phases.slice(R.i + 1).reduce((s, p) => s + p.s, 0) + R.left / 1000); }
}
function askQuitRun() {
  const ranMin = Math.round(runActiveSecs() / 60);
  modal(`<h2>לעצור את הריצה?</h2><p>${ranMin >= 5 ? `עשית כבר ${ranMin} דקות. אפשר לשמור את זה, וזה נחשב.` : 'אולי רק עוד מקטע אחד? אפשר גם ללכת במקום לרוץ.'}</p>
    <button class="btn primary" id="cont">ממשיך</button>
    ${ranMin >= 3 ? `<button class="btn" id="saveP">שמור וסיים</button>` : ''}
    <button class="btn ghost danger" id="drop">צא בלי לשמור</button>`, m => {
    $('#cont', m).onclick = closeModal;
    if ($('#saveP', m)) $('#saveP', m).onclick = () => { closeModal(); if (R && !R.done) finishRun(true); };
    $('#drop', m).onclick = () => { closeModal(); closeOverlay(); };
  });
}
function finishRun(partial) {
  if (!R) return;
  if (R.int) { clearInterval(R.int); R.int = null; }
  if (runActiveSecs() < 60) { closeOverlay(); toast('כל הקטעים דולגו, אז לא נרשמה ריצה.', 3500); return; }
  R.done = true; finHold = 'workout';
  const runTotal = R.phases.filter(p => p.k !== 'walk').reduce((s, p) => s + p.s, 0);
  const forcedPartial = !partial && R.skippedRun > runTotal * 0.3;
  partial = partial || forcedPartial;
  persistActive(true, partial);
  const mins = Math.min(180, Math.max(1, Math.round(runActiveSecs() / 60)));
  const o = overlay();
  finishFx(!partial);
  o.innerHTML = `<div class="ov-body center" style="padding-top:40px">
    <div class="fin-ico">🏃</div><h1>${partial ? 'ריצה חלקית' : 'סיימת ריצה!'}</h1>
    ${forcedPartial ? '<p>דילגת על חלק גדול מזמן הריצה, אז זה נשמר כחלקי ולא מקדם שלב. בפעם הבאה אפשר ללכת במקום לדלג, וזה כבר נחשב.</p>' : ''}
    <div class="stats mt"><div class="stat"><b>${mins}</b><span>דקות</span></div>${R.kind === 'plan' || !R.kind ? `<div class="stat"><b>${R.week}</b><span>רמה בריצה</span></div>` : ''}</div>
    ${rateHtml([['easy', 'קל'], ['ok', 'בדיוק'], ['hard', 'קשה מאוד'], ['pain', 'כאב']])}</div>`;
  const allWalk = R.phases.every(p => p.k === 'walk');
  const ro = { kind: R.kind || 'plan', week: R.week, noProg: !!R.noProg || allWalk, eliteType: R.eliteType };
  wireRate(rating => finishRunSession({ partial, rating, mins, opts: ro }));
}
// Run/walk plan progression: up a stage after 2 runs that felt easy or right.
function runPlanProgress(partial, rating, week) {
  if (!partial && (rating === 'easy' || rating === 'ok')) {
    if (week >= RUN_PLAN.length) { S.flags.run20 = true; return 'סיימת את תוכנית הריצה: 20 דקות רצופות!'; }
    // v3.57: faster. "Easy" jumps two levels, "ok" one level, each after a single run.
    const up = rating === 'easy' ? 2 : 1;
    S.run.week = Math.min(RUN_PLAN.length, week + up); S.run.done = 0;
    return `עולים לרמה ${S.run.week} מתוך ${RUN_PLAN.length} בתוכנית הריצה${up > 1 ? ' (קפיצה של 2 רמות, כי היה קל)' : ''}.`;
  }
  if (rating === 'hard' || rating === 'pain') { if (!partial) S.run.week = Math.min(S.run.week, week); return 'נחזור על הרמה הזו. ככה בונים סיבולת בלי פציעות.'; }
  return '';
}
// Shared by the timer run and the GPS run.
function finishRunSession({ partial, rating, gps, opts, mins }) {
  const rp0 = runPhase();
  const ci = chainInfo(), prevBest = ci.best;
  const day = gps ? dk(new Date(gps.start)) : (R && R.day) || dk(), comeback = ci.consec >= 1 && !didOn(day);
  const msg = opts.kind === 'plan' && !opts.noProg ? runPlanProgress(partial, rating, opts.week) : '';
  if (gps && gps.tt) S.runTests.push({ date: day, dist: gps.tt.dist, time: gps.tt.time, id: gps.id });
  const xp = sessionXp(25, partial, 'run', day) + (comeback ? 10 : 0);
  if (comeback) S.flags.comeback = true;
  const sess = { date: day, type: 'run', mins: gps ? Math.max(1, Math.round(gps.elapsed / 60)) : mins, rating, partial: !!partial, week: opts.week, xp, runType: opts.eliteType || (gps ? opts.type : undefined) || (!gps && R ? R.type : undefined) };
  if (gps) sess.gps = gps;
  const at = addSession(sess);
  S.xp += xp;
  S.active = null; finHold = null;
  const up = eliteCheck();
  const badges = checkBadges();
  save(); if (gps) clearPendingRun(); syncReminder();
  if (msg) toast(msg, 4000);
  const rp1 = runPhase();
  const extra = { runIdx: gps ? at : null, elite: up, pain: rating === 'pain', changes: rp1 > rp0 ? [{ t: `🏃 ריצה: עלית לשלב ${rp1}`, why: RUN_PHASE_UP[rp1] }] : [] };
  save();
  if (rating === 'pain' && !opts.painDone) { const go = finishStep(() => celebrate(xp, badges, [], comeback, prevBest, extra)); painPicker({}, p => { extra.changes = extra.changes.concat(recordPain(p, null)); save(); go(); }, () => go()); }
  else celebrate(xp, badges, [], comeback, prevBest, extra);
}

// ---------- progress ----------
let histN = 25; // how many workouts the history shows
function renderProgress() {
  const n = trainDays(), mins = S.sessions.reduce((s, x) => s + (x.mins || 0), 0), anchorsN = (S.anchors || []).length;
  const bp = Math.max(bestPull(), bestSetEver('pullup'));
  const tests = S.tests;
  appEl.innerHTML = `<div class="wrap">
    <h1>ההתקדמות שלך</h1><p>רק אתה מול עצמך.</p>
    ${progressCoachCard()}
    <div class="stats mb"><div class="stat"><b>${n}</b><span>ימי אימון</span></div><div class="stat"><b>${anchorsN}</b><span>ימי עוגן</span></div>
      <div class="stat"><b>${bp}</b><span>שיא מתח</span></div><div class="stat"><b>${Math.max(bestPush(), bestSetEver('pushup'))}</b><span>שיא שכיבות</span></div></div>
    <p class="small center">${mins} דקות אימון בסך הכל</p>
    <div class="card"><h3>מתח ושכיבות לאורך זמן</h3>${chart(tests)}<div class="row small mt"><span class="acc">● מתח</span><span style="color:var(--blue)">● שכיבות</span></div>${tests.length && tests.length <= 12 && tests[0].initial ? '<p class="small mt">הנקודה הראשונה היא ההערכה שלך מההתחלה, לא מבדק.</p>' : ''}</div>
    <div class="card"><h3>הדרך ל-30 מתח</h3><ul class="ladder">${MILESTONES.map(m => {
      const tp = testedPull(), got = tp >= m.n, est = !got && bp >= m.n, next = !got && !est && (MILESTONES.find(x => x.n > bp) || {}).n === m.n;
      return `<li class="${got ? 'got' : ''} ${next ? 'next' : ''}" data-ms="${m.n}"><span class="n">${m.n}</span><span>${esc(m.t)}${est ? ' <span class="small muted">(לפי ההערכה, המבדק יאשר)</span>' : ''}</span></li>`;
    }).join('')}</ul></div>
    ${eliteCard()}
    ${exGoalsCard()}
    ${weekSetsCard()}
    ${habitCheckCard()}
    ${runCard()}
    ${runPhase() === 1 && (S.profile.sched.includes('R') || S.sessions.some(x => x.type === 'run')) ? `<div class="card"><h3>ריצה-הליכה</h3><p>רמה ${Math.min(S.run.week, RUN_PLAN.length)} מתוך ${RUN_PLAN.length}. ריצה שהרגישה בסדר מעלה רמה אחת, ריצה קלה מעלה שתיים. <span class="goal">המטרה: 20 דקות ריצה רצופה.</span></p><div class="bar"><i style="width:${(Math.min(S.run.week, RUN_PLAN.length) - 1) / (RUN_PLAN.length - 1) * 100}%"></i></div></div>` : ''}
    <div class="card"><h3>תגים</h3><div class="badges">${BADGES.map(b => `<div class="badge ${S.badges[b.id] ? 'got' : ''}"><span class="i">${b.i}</span>${esc(b.t)}</div>`).join('')}</div></div>
    <div class="card" id="histCard"><h3>היסטוריה</h3><p class="small">לחץ על אימון כדי לראות פרטים או למחוק אימון שנשמר בטעות.</p>${S.sessions.length ? S.sessions.map((s, idx) => [s, idx]).slice(-histN).reverse().map(([s, idx]) => `<button class="row sp hist" data-idx="${idx}" style="width:100%;padding:10px 0;border-bottom:1px solid var(--line);text-align:start"><span>${s.gps ? '🛰️ ' + esc(s.gps.title || 'ריצה') : SESSION_NAME[s.type] || s.type}${s.partial ? ' (חלקי)' : ''}${s.logged ? ' · נרשם ידנית' : ''}</span><span class="small muted">${s.date.split('-').reverse().join('/')} · ${s.gps ? fmtKm(s.gps.dist) + ' ק״מ · ' + fmtPace(s.gps.pace) : (s.mins || 0) + ' ד׳'} ‹</span></button>`).join('') : '<p>עוד אין אימונים. הראשון הוא הכי חשוב.</p>'}${S.sessions.length > histN ? `<button class="btn small ghost mt" id="histMore">עוד ${Math.min(50, S.sessions.length - histN)} אימונים</button>` : ''}</div>
    <button class="btn" id="testNow">📊 לעשות מבדק עכשיו</button>
  </div>`;
  wireProgressCoach();
  $('#testNow').onclick = () => preStart('test');
  if ($('#histMore')) $('#histMore').onclick = () => { const y = scrollY; histN += 50; renderProgress(); scrollTo(0, y); };
  if ($('#rstats')) $('#rstats').onclick = runStatsPage;
  $$('.rlast').forEach(b => b.onclick = () => runDetail(+b.dataset.idx));
  $$('.hist').forEach(b => b.onclick = () => sessionDetail(+b.dataset.idx));
}
// The road to elite combat fitness: what unlocks the next phase, measured only by real tests.
// v3.71: a goal for every exercise: your best set against the target where the harder version starts
// v3.73: goals beyond pull-ups on the home card: push-ups, 2000 m, and the exercises closest to their goal
function moreGoalsHtml() {
  const row = (name, pct, txt) => `<div class="exg"><div class="row sp small"><span><b>${name}</b></span><span>${txt}</span></div><div class="bar"><i style="width:${Math.max(0, Math.min(100, pct * 100))}%"></i></div></div>`;
  const out = [];
  const pq = Math.max(bestPush(), bestSetEver('pushup')), pn = Math.min(ELITE_GOAL.push, Math.floor(pq / 5) * 5 + 5);
  out.push(row(pn + ' שכיבות סמיכה', pq / pn, `<b>${pq}</b> / ${pn}`));
  if (S.profile.sched.includes('R') || S.sessions.some(x => x.gps)) {
    const b = bestRun(2000), steps = [600, 570, 540, 510, 480, ELITE_GOAL.t2k], g = b ? (steps.find(t => t < b) || ELITE_GOAL.t2k) : 600;
    out.push(row('2000 מ׳ ב-' + fmtDur(g), b ? Math.max(0.05, 1 - (b - g) / 120) : 0, b ? `<b>${fmtDur(b)}</b> / ${fmtDur(g)}` : 'עוד לא נמדד'));
  }
  const best = {};
  S.sessions.forEach(s => s.log && Object.entries(s.log).forEach(([ex, v]) => { if (CAPS[ex] && EX[ex] && v.length && EX[ex].type !== 'time') best[ex] = Math.max(best[ex] || 0, ...v); }));
  Object.entries(best).filter(([ex, b]) => b < CAPS[ex]).sort((a, b) => b[1] / CAPS[b[0]] - a[1] / CAPS[a[0]]).slice(0, 3)
    .forEach(([ex, b]) => out.push(row(CAPS[ex] + ' ' + esc(EX[ex].name), b / CAPS[ex], `<b>${b}</b> / ${CAPS[ex]}`)));
  return out.join('');
}
// v3.76: hard sets per muscle group in the last 7 days, against ~10 a week
const MUSCLE_SETS = { 'גב (משיכה)': ['pullup', 'negative', 'tablerow', 'wpullup'], 'חזה וכתפיים (דחיפה)': ['pushup', 'dips', 'pike', 'wdips', 'pushplus'], 'רגליים': ['split', 'bridge', 'slrdl', 'nordic', 'calf', 'broadjump', 'sideleg', 'slbridge', 'stepdown'] };
function weekSets() {
  const out = {};
  Object.entries(MUSCLE_SETS).forEach(([g, list]) => { out[g] = S.sessions.filter(s => s.log && daysAgo(s.date) < 7).reduce((n, s) => n + list.reduce((m, ex) => m + ((s.log[ex] || []).length), 0), 0); });
  return out;
}
function weekSetsCard() {
  const w = weekSets();
  if (!Object.values(w).some(Boolean)) return '';
  return `<div class="card" id="weekSets"><h3>📊 סטים השבוע לכל שריר</h3><p class="small">ב-7 הימים האחרונים. בערך 10 סטים קשים בשבוע לשריר בונים יותר מ-5 (Schoenfeld 2017). בהתחלה גם 6 מספיקים.</p>
    ${Object.entries(w).map(([g, n]) => `<div class="exg"><div class="row sp small"><span>${g}</span><span><b>${n}</b> / 10</span></div><div class="bar"><i style="width:${Math.min(100, n * 10)}%"></i></div></div>`).join('')}</div>`;
}
// v3.77: a load jump: the last 7 days > 1.5x the average week of the 3 before (Gabbett 2016)
function loadSpike() {
  const sum = (a, b) => S.sessions.filter(s => daysAgo(s.date) >= a && daysAgo(s.date) < b).reduce((m, s) => m + sessionLoad(s), 0);
  const acute = sum(0, 7), base = [sum(7, 14), sum(14, 21), sum(21, 28)];
  if (base.some(x => !x)) return null;
  const chronic = base.reduce((a, b) => a + b, 0) / 3;
  return acute > chronic * 1.5 ? { r: acute / chronic } : null;
}
function hoursOverAge() {
  const a = age(); if (a == null || a >= 19) return null;
  const h = S.sessions.filter(s => daysAgo(s.date) < 7).reduce((m, s) => m + (s.mins || 0), 0) / 60;
  return h > a ? { h, a } : null;
}
function remindMove() {
  const hc = typeof hourConsistency === 'function' && hourConsistency(), r = S.profile.remind;
  if (!hc || !r.on || hc.pct < 60 || Math.abs(hc.hour - r.h) < 2 || S.flags.remindMoved === hc.hour) return null;
  return hc.hour;
}
const PARQ = ['רופא אמר לך פעם שיש לך בעיה בלב או לחץ דם גבוה?', 'יש לך כאב בחזה במנוחה, ביום-יום או במאמץ?', 'איבדת שיווי משקל בגלל סחרחורת, או התעלפת, בשנה האחרונה?', 'אובחנת עם מחלה כרונית אחרת (חוץ מלב ולחץ דם)?', 'אתה לוקח תרופות קבועות למחלה כרונית?', 'יש לך בעיה בעצמות, במפרקים או ברקמות רכות שעלולה להחמיר עם פעילות?', 'רופא אמר לך שמותר לך להתאמן רק בהשגחה?'];
function parqHtml() {
  const q = S.parq;
  if (q && q.d) return q.yes ? `<div class="banner small">ענית "כן" על לפחות שאלה אחת (${q.d.split('-').reverse().join('/')}). ${q.ok ? 'רופא אישר. האימונים מלאים.' : 'עד בדיקה אצל רופא: בלי סטים מקסימליים ובלי ריצה מהירה. זה מה שממליץ השאלון הבינלאומי (Warburton 2011).'}</div>${q.ok ? '' : '<button class="btn small" id="parqOk">רופא אישר</button>'}<button class="btn small ghost" id="parqRe">למלא שוב</button>` : `<p class="small">מילאת ב-${q.d.split('-').reverse().join('/')}: הכל תקין. ✓</p><button class="btn small ghost" id="parqRe">למלא שוב</button>`;
  return `<p class="small">7 שאלות כן/לא לפני שמתחילים להתאמן, לפי השאלון הבינלאומי PAR-Q+ (Warburton 2011).</p>${PARQ.map((t, i) => `<div class="row sp mt" style="gap:8px"><span class="small">${t}</span><div class="cio"><button class="chip" data-pq="${i}" data-v="1">כן</button><button class="chip" data-pq="${i}" data-v="0">לא</button></div></div>`).join('')}<button class="btn small mt" id="parqSave">שמור</button>`;
}
function wireParq() {
  const a = {};
  $$('[data-pq]').forEach(b => b.onclick = () => { a[b.dataset.pq] = +b.dataset.v; $$(`[data-pq="${b.dataset.pq}"]`).forEach(x => x.classList.toggle('on', x === b)); });
  if ($('#parqSave')) $('#parqSave').onclick = () => { if (Object.keys(a).length < PARQ.length) { toast('ענה על כל השאלות', 2000); return; } S.parq = { d: dk(), yes: Object.values(a).some(Boolean) }; save(); render(); };
  if ($('#parqOk')) $('#parqOk').onclick = () => { S.parq.ok = dk(); save(); render(); };
  if ($('#parqRe')) $('#parqRe').onclick = () => { S.parq = null; save(); render(); };
}
function weekPlanBanner() {
  if (new Date().getDay() !== 0 || S.flags.planWk === weekKey(new Date())) return '';
  return `<div class="banner small" id="wkPlan"><b>📅 השבוע שלך:</b> ${schedSummary().split('.')[0]}. מתאים ללו״ז של השבוע? תכנון מראש מגדיל את הסיכוי להתאמן בפועל (Gollwitzer 2006).
    <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="wkOk">מתאים</button><button class="btn small ghost" id="wkEdit">לשנות ימים</button></div></div>`;
}
function bodyBanner() {
  const a = age();
  if (a == null) return S.flags.bodyAsk ? '' : `<div class="banner small"><b>📏 חסר תאריך לידה</b>: בלעדיו האפליקציה לא יודעת להתאים את האימון לגיל (גדילה, ברכיים, עקבים).
    <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="bodyGo">להוסיף בהגדרות</button><button class="btn small ghost" id="bodyLater">לא עכשיו</button></div></div>`;
  if (a >= 19) return '';
  const h = bodyHist(), last = h.length ? h[h.length - 1].date : null;
  if (last && daysAgo(last) < 90) return '';
  if (S.flags.bodyAsk && daysAgo(S.flags.bodyAsk) < 14) return '';
  return `<div class="banner small"><b>📏 גובה ומשקל</b>: עברו 3 חודשים. מדידה עוזרת לזהות תקופת גדילה מהירה, שבה הברכיים והעקבים רגישים יותר (van der Sluis 2014).
    <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="bodyGo">לעדכן בהגדרות</button><button class="btn small ghost" id="bodyLater">אחר כך</button></div></div>`;
}
function fatigueBanner() {
  const last = C().checkins.slice(-3);
  if (last.length < 3 || !last.every(x => x.energy === 'low') || daysAgo(last[0].d) > 6) return '';
  return `<div class="banner small"><b>🪫 אנרגיה נמוכה 3 פעמים ברצף</b><br>עייפות שנמשכת היא סימן לעומס מצטבר, לשינה קצרה או לאוכל חסר (Meeusen 2013). שבוע קל עוזר. אם זה נמשך שבועיים: רופא.</div>`;
}
function whyBanner() {
  const w = S.profile.why; if (!w || (S.flags.whyAt && daysAgo(S.flags.whyAt) < 30) || S.sessions.length < 6) return '';
  if (!S.flags.whyAt) { S.flags.whyAt = dk(); save(); return ''; }
  return `<div class="banner small" id="whyB"><b>ה"למה" שלך, לפני חודש:</b> ${esc(w)}<br><span class="small">זה עדיין נכון? מטרה שבאה ממך שומרת על אימונים לאורך זמן (Teixeira 2012).</span>
    <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="whyOk">עדיין נכון</button><button class="btn small ghost" id="whyEdit">לעדכן</button></div></div>`;
}
function streak7Banner() {
  const ds = new Set(S.sessions.filter(s => !['anchor', 'walk'].includes(s.type) && (s.mins || 0) >= 15).map(s => s.date));
  for (let i = 1; i <= 7; i++) if (!ds.has(dk(addDays(new Date(), -i)))) return '';
  return `<div class="banner small"><b>7 ימים ברצף עם אימון</b><br>יום מנוחה מלא בשבוע נותן לגוף להתאושש ולהתחזק. בלעדיו העייפות מצטברת (Meeusen 2013).</div>`;
}
function restartBanner() {
  const last = S.sessions.map(s => s.date).sort().pop();
  if (!last || daysAgo(last) < 4 || daysAgo(last) > 30 || S.sessions.some(s => s.date === dk())) return '';
  if (C().checkins.some(x => x.body === 'sick' && daysAgo(x.d) <= 7) || activeInjuries().length) return '';
  return `<div class="banner small"><b>${daysAgo(last)} ימים מהאימון האחרון</b><br>להתחיל קטן: גם 5 דקות נחשבות. צעד ראשון קטן מחזיר את ההרגל (Lally 2010).</div>`;
}
// v4.15: gradual reveal. The first 5 workouts show the basics (workout, run, streak); then the elite phase,
// tests, streak goals and extra goals open, with one message. "Show everything" in settings opens all now.
const REVEAL_AT = 5;
function workoutsDone() { return S.sessions.filter(s => s.type !== 'test').length; }
function newbie() { return !S.flags.showAll && workoutsDone() < REVEAL_AT; }
function unlockBanner() {
  if (S.flags.showAll || S.flags.unlockSeen || workoutsDone() < REVEAL_AT) return '';
  const fifth = S.sessions.filter(s => s.type !== 'test')[REVEAL_AT - 1]; if (!fifth || daysAgo(fifth.date) > 7) return ''; // long-time users: no news
  return `<div class="banner good"><b>🎉 ${REVEAL_AT} אימונים! נפתחו עוד דברים:</b> שלבי עילית (שלב ${elitePhase()}/4 למעלה), מבדק כוח כל 14 יום, יעד רצף ומטרות נוספות בכרטיס המטרות.
    <div class="row mt"><button class="btn small" id="unlockOk">הבנתי</button></div></div>`;
}
// v4.16: one-line explanations, once each. One per screen, the first that fits today; "הבנתי" hides it for good.
const HINTS = [
  ['streak', () => true, 'רצף = ימי אימון ברצף. מנוחה לא נחשבת פספוס, ורק שני פספוסים צמודים שוברים אותו.'],
  ['anchor', c => c.type === '-', 'עוגן = 2 דקות תנועה ביום מנוחה. הוא שומר על ההרגל, לא על הכוח.'],
  ['walkrun', c => c.type === 'R' && !c.injured && !c.done && runPhase() === 1, 'הליכה-ריצה: קטעי ריצה קצרים עם הליכה ביניהם. ככה הגוף מתרגל לאט, והסיכון לפציעה קטן. הריצה מתארכת כשעולים רמה.'],
  ['mini', c => c.type === 'S' && !c.injured && !c.done && !c.test, 'יום קשה? "גרסת 5 דקות" למעלה נחשבת אימון, והרצף נשמר.'],
  ['freeze', c => c.freezes > 0, 'הקפאה (🧊 ליד הרצף) = יום פספוס שלא שובר את הרצף. מרוויחים אותה כשמגיעים ליעד רצף.'],
  ['phase', c => !newbie() && !c.injured, 'שלב (🎖 למעלה) עולה רק אחרי מבדק אמיתי, לא לפי זמן. לחיצה על הצ׳יפ מראה מה צריך לשלב הבא.']
];
function hintHtml(c) {
  if (S.flags.noHints || S.flags.hintDay === dk()) return ''; // one a day: after 'got it', the next one waits for tomorrow
  const seen = S.flags.hints || {}, h = HINTS.find(([k, when]) => !seen[k] && when(c));
  return h ? `<div class="hint" data-hint="${h[0]}"><span>💡 ${esc(h[2])}</span><button class="btn small ghost" data-hint-ok="${h[0]}">הבנתי</button></div>` : '';
}
function wireHints() {
  $$('[data-hint-ok]').forEach(b => b.onclick = () => { S.flags.hints = Object.assign({}, S.flags.hints, { [b.dataset.hintOk]: 1 }); S.flags.hintDay = dk(); save(); render(); });
}
// v4.17: one message on home at a time. `pin` (needs an answer now, or has a deadline) always wins. The others are
// in priority order: the first shows every second day, and the rest take turns on the days between.
function topBanners(list, ask, pin, day = daysBetween(new Date(2024, 0, 1), new Date())) {
  const p = (pin || []).filter(Boolean), q = list.concat(ask || []).filter(Boolean);
  if (p.length) return p[0];
  if (q.length < 2 || day % 2 === 0) return q[0] || '';
  return q[1 + ((day - 1) / 2) % (q.length - 1)];
}
function parqBanner() {
  if (S.parq || (S.flags.parqAsk && daysAgo(S.flags.parqAsk) < 14)) return '';
  return `<div class="banner small"><b>🩺 שאלון בריאות קצר</b>: 7 שאלות כן/לא לפני אימונים קשים (PAR-Q+, Warburton 2011).
    <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="parqGo">למלא</button><button class="btn small ghost" id="parqLater">אחר כך</button></div></div>`;
}
function loadBanner() {
  const ho = hoursOverAge();
  if (ho) return `<div class="banner small"><b>⚠ ${ho.h.toFixed(1)} שעות אימון השבוע</b><br>בגיל ${ho.a}, יותר שעות אימון בשבוע מהגיל בשנים קשור ליותר פציעות עומס (Jayanthi 2015). כדאי יום מנוחה נוסף השבוע.</div>`;
  const s = loadSpike(); if (!s) return '';
  return `<div class="banner small"><b>⚠ עומס גבוה השבוע: פי ${s.r.toFixed(1)} מהרגיל שלך</b><br>קפיצה חדה בעומס ביחס ל-3 השבועות הקודמים קשורה ליותר פציעות (Gabbett 2016). עדיף לא להוסיף אימונים השבוע, והאימונים הבאים כדאי שיהיו קלים.</div>`;
}
function freshStartBanner() {
  const last = S.sessions.map(s => s.date).sort().pop(), d = new Date();
  if (!last || daysAgo(last) < 4 || didOn(dk())) return '';
  const when = d.getDate() === 1 ? 'חודש חדש' : d.getDay() === 0 ? 'שבוע חדש' : '';
  return when ? `<div class="banner good small"><b>${when}, התחלה חדשה</b><br>תחילת שבוע או חודש היא הזמן שבו הכי קל לחזור להרגל (Dai 2014). מה שהיה בשבוע שעבר נשאר שם. היום מתחילים מחדש, גם 5 דקות נחשבות.</div>` : '';
}
function weekSummaryCard() {
  const d = new Date().getDay(); if (d !== 5 && d !== 6) return '';
  const wk = s => daysAgo(s.date) < 7, pw = s => daysAgo(s.date) >= 7 && daysAgo(s.date) < 14;
  const st = f => { const ss = S.sessions.filter(f); return { n: new Set(ss.filter(s => s.type !== 'other' || s.mins).map(s => s.date)).size, min: ss.reduce((m, s) => m + (s.mins || 0), 0), km: ss.reduce((m, s) => m + (s.gps ? s.gps.dist : 0), 0) / 1000 }; };
  const a = st(wk), b = st(pw);
  if (!a.n && !b.n) return '';
  const cmp = (x, y) => x > y ? ' <span class="acc">▲</span>' : '';
  return `<div class="card" id="weekSum"><h3>📅 סיכום השבוע</h3><div class="stats"><div class="stat"><b>${a.n}</b><span>ימי אימון${cmp(a.n, b.n)}</span></div><div class="stat"><b>${a.min}</b><span>דקות${cmp(a.min, b.min)}</span></div>${a.km ? `<div class="stat"><b>${a.km.toFixed(1)}</b><span>ק״מ</span></div>` : ''}</div>
    <p class="small mt">שבוע שעבר: ${b.n} ימים, ${b.min} דקות. מעקב אחרי ההתקדמות בעצמך מגדיל את הסיכוי להגיע למטרה (Harkin 2016).</p>
    ${navigator.share ? `<button class="btn small" id="shareWk">↗ לשתף חבר</button><p class="small muted" style="margin:6px 0 0">מי שמשתף מישהו קרוב מתמיד יותר (Carron 1996).</p>` : ''}</div>`;
}
// v3.78: days to the gibush (null when none or past)
function hardYesterday() { const y = dk(addDays(new Date(), -1)); return S.sessions.some(s => s.date === y && (s.type === 'strength' || s.type === 'test' || (s.type === 'run' && !['easy', 'plan'].includes(s.runType)))); }
function gibDays() { const g = S.profile.gibush; if (!g) return null; const n = -daysAgo(g); return n >= 0 ? n : null; }
function taperOn() { const n = gibDays(); return n != null && n <= 10; }
// #23 the countdown on the home screen, with what the time is for (a near goal with a date drives effort; Locke & Latham 2002)
function gibCard() {
  const n = gibDays(); if (n == null) return '';
  const msg = n === 0 ? 'היום. נשימה, קצב שווה, ולא לוותר באמצע. עשית את העבודה.' : n <= 2 ? 'יומיים אחרונים: מנוחה, שינה ארוכה, ואוכל רגיל עם פחמימות. לא מנסים שום דבר חדש.' : n <= 10 ? 'טייפרינג: פחות סטים וריצות קצרות יותר, באותה עצימות. ככה מגיעים רעננים (Bosquet 2007).' : n <= 42 ? 'השבועות החשובים: עקביות. כל אימון עכשיו נספר.' : 'יש זמן לבנות בסיס. אימונים קבועים, בלי לקפוץ בעומס.';
  return `<div class="card" id="gibCard"><div class="row sp"><h3>🎖️ גיבוש</h3><span class="big acc">${n}</span></div><p class="small" style="margin:0">${n === 0 ? '' : 'ימים לגיבוש. '}${msg}</p></div>`;
}
const SRBAI = ['אני מתאמן בלי לחשוב על זה', 'אני מתאמן באופן אוטומטי', 'אני מתחיל להתאמן לפני שאני שם לב', 'האימון הוא משהו שאני פשוט עושה'];
function hourConsistency() {
  const h = S.sessions.filter(s => s.hour != null).slice(-12).map(s => s.hour);
  if (h.length < 4) return null;
  const mode = [...new Set(h)].map(x => [x, h.filter(y => Math.abs(y - x) <= 1).length]).sort((a, b) => b[1] - a[1])[0];
  return { hour: mode[0], pct: Math.round(mode[1] / h.length * 100) };
}
function habitCheckCard() {
  const hc = hourConsistency(), hl = hc ? `<div class="card"><h3>⏰ שעה קבועה</h3><p class="small">${hc.pct}% מהאימונים האחרונים היו בסביבות ${hc.hour}:00. אימון באותה שעה ובאותו מקום הופך להרגל מהר יותר (Kaushal & Rhodes 2015).</p></div>` : '';
  return hl + habitCheckInner();
}
function habitCheckInner() {
  const h = S.habitCheck = S.habitCheck || [], last = h[h.length - 1];
  if (S.sessions.length < 8 || (last && daysAgo(last.d) < 30)) return h.length ? `<div class="card"><h3>🧠 כמה ההרגל אוטומטי</h3><p class="small">${h.map(x => `${x.d.split('-').reverse().slice(0, 2).join('/')}: <b>${x.v.toFixed(1)}</b>/5`).join(' · ')}. נבדק פעם בחודש (Gardner 2012).</p></div>` : '';
  return `<div class="card" id="habitCheck"><h3>🧠 בדיקת הרגל חודשית</h3><p class="small">4 משפטים, 1 = לא נכון, 5 = נכון מאוד. ככה רואים אם האימון הופך להרגל (Gardner 2012).</p>
    ${SRBAI.map((q, i) => `<div class="small mt">${q}</div><div class="cio">${[1, 2, 3, 4, 5].map(v => `<button class="chip" data-hq="${i}" data-v="${v}">${v}</button>`).join('')}</div>`).join('')}
    <button class="btn small mt" id="hqSave">שמור</button></div>`;
}
function wireHabitCheck() {
  const ans = {};
  $$('[data-hq]').forEach(b => b.onclick = () => { ans[b.dataset.hq] = +b.dataset.v; $$(`[data-hq="${b.dataset.hq}"]`).forEach(x => x.classList.toggle('on', x === b)); });
  if ($('#hqSave')) $('#hqSave').onclick = () => { const v = Object.values(ans); if (v.length < 4) { toast('ענה על כל 4 המשפטים', 2000); return; } S.habitCheck.push({ d: dk(), v: v.reduce((a, b) => a + b, 0) / 4 }); save(); render(); toast('נשמר. נבדוק שוב בעוד חודש.', 2200); };
}
function exGoalsCard() {
  const best = {};
  S.sessions.forEach(s => s.log && Object.entries(s.log).forEach(([ex, v]) => { if (EX[ex] && v.length && EX[ex].type !== 'time') best[ex] = Math.max(best[ex] || 0, ...v); }));
  const goal = ex => ex === 'pullup' ? ELITE_GOAL.pull : ex === 'pushup' ? ELITE_GOAL.push : CAPS[ex] || null;
  const rows = Object.entries(best).map(([ex, b]) => [ex, b, goal(ex)]).filter(r => r[2] && r[1] > 0).sort((a, b) => b[1] / b[2] - a[1] / a[2]);
  if (!rows.length) return '';
  return `<div class="card" id="exGoals"><h3>🎯 יעד בכל תרגיל</h3><p class="small">הסט הכי טוב שלך בכל תרגיל מול היעד שלו. מתח ושכיבות: היעד לגיבוש. בשאר: כשמגיעים ליעד עוברים לגרסה קשה יותר.</p>
    ${rows.map(([ex, b, g]) => `<div class="exg"><div class="row sp small"><span>${esc(EX[ex].name)}</span><span>${b >= g ? '✓ ' : `עוד ${g - b} · `}<b>${b}</b> / ${g}</span></div><div class="bar"><i style="width:${Math.min(100, b / g * 100)}%"></i></div></div>`).join('')}</div>`;
}
function eliteCard() {
  const ph = elitePhase(), next = ELITE[ph];
  const cur = { pull: testedPull(), push: testedPush(), t2k: bestRun(2000), t3k: bestRun(3000) };
  const wb = { pull: bestSetEver('pullup'), push: bestSetEver('pushup') };
  const wbt = k => wb[k] > cur[k] ? ` <span class="small muted">(באימון: ${wb[k]}. נספר רשמית אחרי מבדק)</span>` : '';
  const row = (label, ok, txt, key) => `<li class="${ok ? 'got' : ''}"${key ? ` data-req="${key}"` : ''}><span class="n">${ok ? '✓' : '·'}</span><span>${label}: ${txt}</span></li>`;
  const reqRows = r => [
    r.run20 ? row('ריצה רצופה של 20 דקות', !!S.flags.run20 || S.run.week > RUN_PLAN.length, S.flags.run20 ? 'הושלם' : `רמה ${Math.min(S.run.week, RUN_PLAN.length)}/${RUN_PLAN.length}`, 'run20') : '',
    r.pull ? row('מתח (במבדק)', cur.pull >= r.pull, `<b>${cur.pull}</b> / ${r.pull}${wbt('pull')}`, 'pull') : '',
    r.push ? row('שכיבות סמיכה (במבדק)', cur.push >= r.push, `<b>${cur.push}</b> / ${r.push}${wbt('push')}`, 'push') : '',
    r.t2k ? row('2000 מ׳', cur.t2k > 0 && cur.t2k <= r.t2k, `<b>${cur.t2k ? fmtDur(cur.t2k) : '—'}</b> / ${fmtDur(r.t2k)}`, 't2k') : ''
  ].join('');
  const G_ = ELITE_GOAL;
  return `<div class="card" id="eliteCard"><h3>🎖️ הדרך לכושר קרבי עילית</h3>
    <div class="phases">${ELITE.map(e => `<div class="${e.n < ph ? 'done' : e.n === ph ? 'cur' : ''}"><b>${e.n}</b><span>${e.name}</span></div>`).join('')}</div>
    <p class="small mt"><b style="color:var(--text)">עכשיו: ${ELITE[ph - 1].name}.</b> <span class="goal">${ELITE[ph - 1].goal}</span></p>
    <p class="small">כל תחום מתקדם לבד: <b style="color:var(--text)">כוח בשלב ${strPhase()}, ריצה בשלב ${runPhase()}</b>. השלב הכללי עולה רק כששניהם עומדים בדרישות.</p>
    ${next ? `<h3 class="mt goal">כדי לעלות לשלב ${next.n} (${next.name})</h3><ul class="ladder">${reqRows(next.req)}</ul>` : '<div class="banner good mt">אתה בשלב העילית. מכאן: לשמור על הכושר, לא להיפצע, ולהתקרב ליעדי הגיבוש.</div>'}
    ${hasBar() ? '' : '<div class="banner small mt">בלי מוט אי אפשר לבדוק מתח, ולכן אי אפשר לעלות לשלב 3. חתירה מתחת לשולחן בונה בסיס, אבל למתח צריך מוט: מוט למשקוף (בערך 60-120 ₪), או מתקן כושר בפארק.</div>'}
    <h3 class="mt goal">יעד: מוכן לגיבוש</h3>
    <ul class="ladder">${row('מתח', cur.pull >= G_.pull, `<b>${cur.pull}</b> / ${G_.pull}${wbt('pull')}`, 'pull')}${row('שכיבות סמיכה', cur.push >= G_.push, `<b>${cur.push}</b> / ${G_.push}${wbt('push')}`, 'push')}${row('2000 מ׳', cur.t2k > 0 && cur.t2k <= G_.t2k, `<b>${cur.t2k ? fmtDur(cur.t2k) : '—'}</b> / ${fmtDur(G_.t2k)}`, 't2k')}${row('3000 מ׳', cur.t3k > 0 && cur.t3k <= G_.t3k, `<b>${cur.t3k ? fmtDur(cur.t3k) : '—'}</b> / ${fmtDur(G_.t3k)}`, 't3k')}</ul>
    <p class="small mt">בלי כפיפות בטן: הן לא ניבאו הצלחה בגיבוש, והצבא האמריקאי החליף אותן בפלאנק. את הבטן בונים כאן עם McGill ופלאנק צד. אין מספרים רשמיים לגיבוש; היעדים מבוססים על בוחן בר-אור והמלצות הכנה לגיבוש.</p></div>`;
}
function runCard() {
  const runs = S.sessions.map((s, i) => [s, i]).filter(([s]) => s.gps);
  if (!runs.length) return `<div class="card"><h3>🛰️ ריצות GPS</h3><p class="small">כל ריצה מוקלטת עם GPS: מרחק, קצב, ספליטים, טיפוס, קדנס, מפה ושיאים אישיים. אפשר גם "ריצה חופשית" ממסך הבית.</p></div>`;
  const wk = weekKey(new Date()), thisW = runs.filter(([s]) => weekKey(parseDk(s.date)) === wk).reduce((a, [s]) => a + s.gps.dist, 0);
  return `<div class="card"><div class="row sp"><h3>🛰️ ריצות GPS</h3><span class="small muted">השבוע: <b>${fmtKm(thisW)}</b> ק״מ</span></div>
    ${runs.slice(-3).reverse().map(([s, i]) => `<button class="rlast" data-idx="${i}"><b>${esc(s.gps.title || 'ריצה')}</b><span>${fmtKm(s.gps.dist)} ק״מ · ${fmtPace(s.gps.pace)} /ק״מ · ${fmtDur(s.gps.moving)}${Object.values(s.gps.medals || {}).includes(1) ? ' · 🏆' : ''}</span><span class="small muted">${s.date.split('-').reverse().join('/')}</span></button>`).join('')}
    <p class="small mt">רצים שמחליפים בין 2 זוגות נעליים נפצעו ב-39% פחות (Malisoux 2015). זוג ישן ללא שימוש? אפשר לשלב.</p>
    <button class="btn mt" id="rstats">📈 סטטיסטיקות, שיאים וכושר</button></div>`;
}
const SESSION_NAME = { strength: '💪 כוח', run: '🏃 ריצה', mini: '🛟 5 דקות', test: '📊 מבדק', other: '⚽ ספורט אחר', rehab: '🩹 שיקום', anchor: '⚓ עוגן', fifa: '⚽ חימום לכדורגל', walk: '🚶 הליכה' };
const RATE_NAME = { easy: 'קל', ok: 'בדיוק', hard: 'קשה', pain: 'כאב', bored: 'משעמם' };
function sessionDetail(idx) {
  const s = S.sessions[idx];
  if (!s) return;
  if (s.gps) { runDetail(idx); return; }
  const lines = s.log ? Object.entries(s.log).filter(([, v]) => v.length).map(([k, v]) => `<li>${esc(EX[k] ? EX[k].name : k)}: ${v.join(', ')}</li>`).join('') : '';
  modal(`<h2>${SESSION_NAME[s.type] || s.type}${s.partial ? ' (חלקי)' : ''}</h2>
    <p>${s.date.split('-').reverse().join('/')} · ${s.mins || 0} דקות${s.rating ? ' · הרגשה: ' + (RATE_NAME[s.rating] || s.rating) : ''}</p>
    ${s.test ? `<p style="color:var(--text)">${[s.test.noBar ? (s.test.row != null ? 'חתירות: ' + s.test.row : '') : s.test.noPull ? '' : 'מתח: ' + s.test.pull, s.test.noPush ? '' : 'שכיבות: ' + s.test.push].filter(Boolean).join(' · ')}</p>` : ''}
    ${lines ? `<ul class="cues">${lines}</ul>` : ''}
    <button class="btn sub danger mt" id="del">מחק את האימון הזה</button><button class="btn ghost" id="c">סגור</button>`, m => {
    $('#c', m).onclick = closeModal;
    $('#del', m).onclick = () => modal(`<h2>למחוק את האימון?</h2><p>הוא יימחק מההיסטוריה ומהרצף${s.type === 'test' ? ', וגם תוצאת המבדק תימחק' : ''}. אי אפשר לבטל את זה.</p>
      <button class="btn danger" id="yes">כן, למחוק</button><button class="btn ghost" id="no">ביטול</button>`, m2 => {
      $('#no', m2).onclick = closeModal;
      $('#yes', m2).onclick = () => {
        S.sessions.splice(idx, 1);
        S.xp = Math.max(0, S.xp - (s.xp || 0));
        if (s.type === 'test') { const ti = S.tests.map((t, i) => [t, i]).reverse().find(([t]) => t.date === s.date && !t.initial); if (ti) S.tests.splice(ti[1], 1); }
        save(); syncReminder(); closeModal(); render(); toast('האימון נמחק');
      };
    });
  });
}
function chart(all) {
  const tests = all.slice(-12); // more points than that run into each other
  if (tests.length < 2) return `<p class="small">הגרף יופיע אחרי המבדק הראשון${testDaysLeft() > 0 ? ` (בעוד ${testDaysLeft()} ימים)` : '. אפשר לעשות אותו כבר עכשיו.'}</p>`;
  const W_ = 300, H = 150, pd = 22;
  const maxV = Math.max(15, ...tests.map(t => Math.max(t.pull, t.push)));
  const x = i => pd + i * (W_ - 2 * pd) / (tests.length - 1);
  const y = v => H - pd - v / maxV * (H - 2 * pd);
  const line = (k, c) => `<polyline fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" points="${tests.map((t, i) => x(i) + ',' + y(t[k])).join(' ')}"/>` + tests.map((t, i) => `<circle cx="${x(i)}" cy="${y(t[k])}" r="4" fill="${c}"/><text x="${x(i)}" y="${y(t[k]) - 8}" fill="${c}" font-size="10" text-anchor="middle">${t[k]}</text>`).join('');
  return `<div style="direction:ltr"><svg viewBox="0 0 ${W_} ${H}" style="width:100%;height:auto"><line x1="${pd}" x2="${W_ - pd}" y1="${y(15)}" y2="${y(15)}" stroke="#3b4a1d" stroke-dasharray="4 4"/><text x="${W_ - pd}" y="${y(15) - 4}" fill="#6b8a2c" font-size="9" text-anchor="end">15</text>${line('push', '#49b6ff')}${line('pull', '#b6f23c')}</svg></div>`;
}

// ---------- library ----------
// The research behind the selection-prep path: [principle, how the app applies it, source].
const PRINCIPLES = [
  ['מה מנבא הצלחה בגיבוש', 'ריצה (סיבולת אירובית), מתח, שכיבות סמיכה ומסע עם משקל. כפיפות בטן ואחוז שומן לא ניבאו. לכן אלה ארבעת עמודי התוכנית.', 'סקירה שיטתית של 23 מחקרים מ-10 מדינות (2025); Farina ואחרים, 800 מועמדים ל-SFAS (2019)'],
  ['מסע עם תיק: פעם בשבוע לכל היותר', 'מתחילים בערך ב-10% ממשקל הגוף ל-30 דקות. כל מסע מוסיף קילו או 5 דקות, לא את שניהם. תקרה של 20% ממשקל הגוף עד גיל 18, ו-30% אחרי.', 'Orr ואחרים (2010); Knapik ואחרים, סקירה שיטתית (2012)'],
  ['כוח + ריצה + מסע ביחד', 'השילוב של אימון כוח, ריצה ומסע נתן את השיפור הגדול ביותר בביצועי נשיאת משקל.', 'Knapik ואחרים (2012)'],
  ['רוב הריצות קלות', 'בערך 80% בקצב שיחה ו-1-2 ריצות איכות בשבוע (אינטרוולים, טמפו, עליות).', 'Seiler; Stöggl ו-Sperlich (2014)'],
  ['התקדמות לפי מבחן, לא לפי ניחוש', 'שלב עולה רק אחרי מבדק אמיתי. בסטים עובדים בערך ב-60-80% מהמקסימום, והסט האחרון עד קרוב לכישלון.', 'עקרון עומס מתקדם; עמדת NSCA על אימון כוח לנוער (2009)'],
  ['אימון כוח לנוער בטוח ויעיל', 'כשהטכניקה נכונה וההתקדמות הדרגתית. משקל גוף ותיק לפני משקלים כבדים.', 'הצהרת קונצנזוס בינלאומית, Lloyd ואחרים (2014)'],
  ['נורדי לירך האחורית', 'סטים קטנים פעם בשבוע. תוכניות עם נורדי חתכו בערך בחצי את פציעות הירך האחורית.', 'van Dyk ואחרים, מטא-אנליזה של 8,459 ספורטאים (2019)'],
  ['פליומטריקה לכוח מתפרץ', 'קפיצות מעטות, במאמץ מלא, בתחילת האימון. משפרת ספרינט וקפיצה אצל נוער.', 'Ramírez-Campillo ואחרים, מטא-אנליזות על נוער'],
  ['אימון כוח מונע פציעות, מתיחות לא', 'אימון כוח הוריד פציעות ספורט לבערך שליש מהרמה הקודמת. מתיחות לבדן לא הורידו. חימום מובנה כמו ⁦FIFA 11+⁩ הוריד פציעות בכ-30-40% בכדורגל.', 'Lauersen ואחרים, מטא-אנליזה (2014); Thorborg ואחרים (2017)'],
  ['שינה וחלבון', '8-10 שעות שינה וחלבון בכל ארוחה. בלי התאוששות אין התקדמות, ויש יותר פציעות.', 'המלצות שינה לגיל ההתבגרות (AASM)']
];
// Every word typed has to start a word of the exercise (a leading ה, ב, ל and the like is ignored), so "יד" does not find "עמידה".
// Plural and construct endings are dropped (כתפיים finds כתף). Matches in the name come first, then the tag, then the search words.
// The end of a name that says where or without what ("על הבטן", "בלי מוט", "ליד קיר") counts last.
function exSearch(q) {
  const t = injNorm(q).split(' ').filter(Boolean);
  if (!t.length) return LIBRARY_ORDER.slice();
  const stem = w => { const s = w.replace(/(יימ|ימ|ות|ת|ה)$/, ''); return s.length >= 3 ? s : w; };
  const at = (s, w) => new RegExp('(^| )[הובלמש]?' + w + (w.length < 3 ? '(יימ|ימ|ות)?( |$)' : '')).test(s);
  const has = (s, w) => at(s, stem(w)) || (w.length > 3 && /^[הבלמ]/.test(w) && at(s, stem(w.slice(1))));
  return LIBRARY_ORDER.map((k, i) => {
    const f = [EX[k].name.replace(/בלי מוט|על הבטן|ליד קיר/, ''), EX[k].tag, EX_WORDS[k] + ' ' + EX[k].yt, EX[k].name].map(injNorm);
    let score = 0;
    for (const w of t) { const j = f.findIndex(s => has(s, w)); if (j < 0) return null; score += j + (at(f[j], w) ? 0 : .5); }
    return [score, i, k];
  }).filter(Boolean).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);
}
function renderLibrary() {
  appEl.innerHTML = `<div class="wrap"><h1>תרגילים</h1>
    <input id="libQ" class="inp" type="search" enterkeyhint="search" placeholder="חיפוש: שם, שריר או ציוד" aria-label="חיפוש תרגיל" autocomplete="off">
    <p class="small muted" id="libN" role="status" hidden></p>
    <details class="card principles"><summary><h3 style="display:inline">על מה התוכנית בנויה</h3></summary>
      <ul class="chg mt">${PRINCIPLES.map(([t, s, src]) => `<li><b>${esc(t)}</b><span>${esc(s)}</span><span class="small muted">${esc(src)}</span></li>`).join('')}</ul></details>
    <p id="libIntro">לחץ על תרגיל להדגמה מונפשת, דגשים, טעויות נפוצות ווידאו ביוטיוב.</p>
    <div id="lib">${LIBRARY_ORDER.map(k => `<button class="lib-item" data-k="${k}"><div class="lib-thumb demo" data-thumb="${k}"></div><div class="grow"><b>${esc(EX[k].name)}</b><div class="small muted" style="margin-top:4px">${esc(EX[k].tag)}</div></div><span class="muted">‹</span></button>`).join('')}</div></div>`;
  // v4.18: the small pictures are drawn when they come near the screen; all of them at once held the tab back
  const draw = el => new DemoAnim(el, el.dataset.thumb, { noLabel: true, still: true }), thumbs = $$('[data-thumb]');
  if (!window.IntersectionObserver) thumbs.forEach(draw);
  else {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); draw(e.target); } }), { rootMargin: '500px 0px' });
    thumbs.forEach(el => io.observe(el));
    cleanupView = () => io.disconnect();
  }
  const items = {}, box = $('#lib'), inp = $('#libQ');
  $$('.lib-item').forEach(b => { items[b.dataset.k] = b; b.onclick = () => exDetail(b.dataset.k); });
  inp.oninput = () => {
    const on = !!injNorm(inp.value), hit = exSearch(inp.value), n = $('#libN');
    for (const k in items) items[k].hidden = !hit.includes(k);
    hit.forEach(k => box.appendChild(items[k]));
    $('.principles').hidden = $('#libIntro').hidden = on; n.hidden = !on;
    n.textContent = !hit.length ? 'לא נמצא תרגיל כזה. אפשר לנסות שריר או ציוד: "גב", "ברך", "מוט".' : hit.length === 1 ? 'תרגיל אחד' : hit.length + ' תרגילים';
  };
  inp.onkeydown = ev => { if (ev.key === 'Enter') inp.blur(); };
}
function openYt(k) {
  const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(EX[k].yt || EX[k].name);
  if (window.Android && Android.openUrl) Android.openUrl(url); else window.open(url, '_blank');
}
function exDetail(k) {
  const ex = EX[k];
  modal(`<div class="row sp"><span class="tag">${esc(ex.tag)}</span><button class="btn small" id="closeM" aria-label="סגירה">✕</button></div>
    <h2 class="mt">${esc(ex.name)}</h2>
    <div class="demo" id="mdemo"></div>
    ${EX_MUS[k] && !EX[k].anim.custom && typeof Fig3D !== 'undefined' && Fig3D ? '<button class="btn mt" id="mus">💪 אילו שרירים עובדים</button>' : ''}
    <button class="btn mt" id="yt">▶ סרטון הדגמה ביוטיוב</button>
    <p class="mt" style="color:var(--text)">${esc(ex.why)}</p>
    <h3>איך עושים</h3><ul class="cues">${ex.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <h3>טעויות נפוצות</h3><ul class="cues bad">${ex.mistakes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <div class="stats"><div class="stat"><span>קל יותר</span><div style="margin-top:4px">${esc(ex.easier)}</div></div><div class="stat"><span>קשה יותר</span><div style="margin-top:4px">${esc(ex.harder)}</div></div></div>`, m => {
    new DemoAnim($('#mdemo', m), k);
    $('#closeM', m).onclick = closeModal;
    $('#yt', m).onclick = () => openYt(k);
    if ($('#mus', m)) $('#mus', m).onclick = () => open3d(k, true);
  });
}

// v4.29: the 3D demo on the whole screen, from any side and any distance
function open3d(k) {
  close3d();
  const ex = EX[k], from = document.activeElement, v = document.createElement('div');
  v.id = 'v3'; v.className = 'v3'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', ex.name + ' בתלת ממד');
  v.innerHTML = `<div class="row sp v3-head"><h3>${esc(ex.name)}</h3><button class="btn small" id="v3x" aria-label="סגירה">✕</button></div>
    <div class="seg v3-seg" role="tablist" aria-label="תצוגה"><button role="tab" data-m="1">שרירים</button><button role="tab" data-m="0">לבוש רגיל</button></div>
    <div class="demo v3-stage" id="v3s"></div>
    <p class="small center v3-hint" id="v3h" aria-live="polite"></p>
    <div class="v3-row" id="v3a"><button class="btn small" data-a="side">מהצד</button><button class="btn small" data-a="front">מלפנים</button><button class="btn small" data-a="back">מאחור</button><button class="btn small" data-a="top">מלמעלה</button></div>
    <div class="v3-row"><button class="btn small" id="v3out" aria-label="להרחיק">${ic('minus')}</button><button class="btn small" id="v3in" aria-label="לקרב">${ic('plus')}</button><button class="btn small" id="v3p" aria-label="עצירת ההדגמה">${ic('pause')}</button><button class="btn small" id="v3r">איפוס</button></div>`;
  document.body.appendChild(v);
  const d = new DemoAnim($('#v3s', v), k), g = d.g3; if (!g) { v.remove(); return; }
  Fig3D.solo = g; v.from = from;
  const set = n => Fig3D.setView(g.view, n), face = g.flat ? 0 : 90; // where the body looks: at the camera, or to the right
  const A = { side: { yaw: face - 90, pitch: 0 }, front: { yaw: face, pitch: 0 }, back: { yaw: face + 180, pitch: 0 }, top: g.long ? { yaw: 90 * g.long, pitch: 77, zoom: Math.max(1, Math.min(1.6, g.tall * .85)) } : { yaw: g.flat ? 0 : 90, pitch: 77 } }; // a lying body runs along the screen
  $$('[data-a]', v).forEach(b => b.onclick = () => { const a = A[b.dataset.a]; g.aim = false; set({ yaw: a.yaw - g.base, pitch: a.pitch, zoom: a.zoom || 1, x: 0, y: 0 }); });
  $('#v3in', v).onclick = () => set({ zoom: g.view.zoom * 1.4 }); $('#v3out', v).onclick = () => set({ zoom: g.view.zoom / 1.4 });
  $('#v3p', v).onclick = e => { const p = d.togglePause(), b = e.currentTarget; b.innerHTML = ic(p ? 'play' : 'pause'); b.setAttribute('aria-label', p ? 'המשך ההדגמה' : 'עצירת ההדגמה'); };
  $('#v3r', v).onclick = () => { set({ yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 }); g.aim = !!g.muscles; };
  const mu = EX_MUS[k], names = a => a.map(m => MUS_NAME[m]).join(', '), hint = $('#v3h', v);
  const mode = on => {
    $$('.v3-seg button', v).forEach(b => { const s = (b.dataset.m === '1') === on; b.classList.toggle('on', s); b.setAttribute('aria-selected', s); });
    if (!on) { g.show(null); hint.textContent = 'אצבע אחת מסובבת, שתי אצבעות מקרבות ומזיזות'; return; }
    hint.textContent = 'טוען את השרירים…';
    g.show(mu, ok => {
      if (!v.isConnected || !$('.v3-seg [data-m="1"]', v).classList.contains('on')) { g.show(null); return; }
      if (!ok) { mode(false); toast('השרירים לא נטענו. אפשר לנסות שוב.'); return; }
      hint.innerHTML = `<b class="mus1">${MUS_STRETCH[k] ? 'משתחררים' : 'עובדים'}:</b> ${names(mu[0])}${mu[1].length ? ` · <b class="mus2">עוזרים:</b> ${names(mu[1])}` : ''}`;
    });
  };
  if (mu) { $$('.v3-seg button', v).forEach(b => b.onclick = () => mode(b.dataset.m === '1')); mode(true); } else { $('.v3-seg', v).remove(); mode(false); }
  $('#v3x', v).onclick = close3d; $('#v3x', v).focus({ preventScroll: true });
}
function close3d() {
  const v = $('#v3'); if (!v) return false;
  v.remove(); Fig3D.solo = null; if (v.from && v.from.isConnected && v.from.focus) v.from.focus({ preventScroll: true });
  return true;
}

// ---------- settings ----------
function renderSettings() {
  const p = S.profile, r = p.remind;
  appEl.innerHTML = `<div class="wrap"><h1>הגדרות</h1>
    <div class="card"><h3>פרופיל</h3>
      <label class="f">שם</label><input id="sName" value="${esc(p.name)}">
      <label class="f">למה אני מתאמן</label><textarea id="sWhy">${esc(p.why)}</textarea>
      <label class="f">מתי</label><input id="sWhen" value="${esc(p.when)}">
      <label class="f">איפה</label><input id="sWhere" value="${esc(p.where)}">
    </div>
    <div class="card"><h3>ימי אימון</h3><p class="small">לחץ על יום כדי להחליף: כוח, ריצה או מנוחה.</p><div id="sSched">${schedEditor()}</div><p class="small mt" id="schedSum">${schedSummary()}</p></div>
    <div class="card"><h3>תזכורת</h3>
      <div class="row sp"><span>תזכורת יומית (אימון או עוגן)</span><button class="toggle ${r.on ? 'on' : ''}" id="tRem" role="switch" aria-checked="${!!r.on}" aria-label="תזכורת יומית"></button></div>
      <label class="f">שעה</label><input type="time" id="sTime" value="${pad(r.h)}:${pad(r.m)}">
      <button class="btn mt" id="soundN">🔔 בחירת צליל לתזכורת</button>
      <p class="small mt">נפתח מסך ההגדרות של הטלפון. לוחצים שם על "צליל" ובוחרים. אחר כך אפשר לבדוק:</p>
      <button class="btn small" id="testN">שלח התראת ניסיון</button>
    </div>
    ${window.Android && Android.pinWidget ? `<div class="card"><h3>ווידג'ט למסך הבית</h3><p class="small">להבת הרצף על המסך: ספירה לאחור עד סוף היום, ומצב רוח שמחמיר ככל שהיום עובר בלי אימון.</p><button class="btn" id="pinW">📌 הוסף ווידג'ט למסך הבית</button></div>` : ''}
    <div class="card"><h3>הגוף שלי</h3><p class="small">התוכנית מותאמת לפי מה שמסומן כאן: תרגילים נוספים, גרסאות בטוחות והערות במסך התרגיל.</p>
      ${[['back', 'גב תחתון כואב / pelvic tilt', 'חתול-גמל, McGill (curl-up, פלאנק צד, ציפור-כלב), בלי כפיפות בטן'], ['shoulder', 'כתפיים לא יציבות', 'מתח שכמות במקום תלייה, push-up plus, סיבוב חיצוני, לחיצה מעל הראש רק משלב 2'], ['wrist', 'שורש כף יד רגיש', 'חימום שורש, חיזוק עם בקבוק, שכיבות על אגרופים / ידיות'], ['feet', 'פלטפוס', 'קיצור כף רגל והרמות עקב']].map(([k, t, d]) => `<div class="row sp mt"><div class="grow"><div>${t}</div><div class="small muted">${d}</div></div><button class="toggle ${S.health[k] ? 'on' : ''}" data-h="${k}" role="switch" aria-checked="${!!S.health[k]}" aria-label="${t}"></button></div>`).join('')}
      <div class="row sp mt"><div class="grow"><div>יש לי מוט מתח</div><div class="small muted">בלי מוט: חתירה מתחת לשולחן במקום מתח, ובמבדק סופרים חתירות</div></div><button class="toggle ${hasBar() ? 'on' : ''}" id="tBar" role="switch" aria-checked="${hasBar()}" aria-label="יש לי מוט מתח"></button></div>
      <label class="f">משקל בק״ג (לחישוב קלוריות, משקל התיק במסע ומתח עם משקל)</label><input type="number" id="sKg" min="30" max="150" inputmode="numeric" value="${p.weight || 60}">
      <label class="f">גובה בס״מ (לזיהוי תקופת גדילה מהירה)</label><input type="number" id="sCm" min="120" max="220" inputmode="numeric" value="${p.height || ''}">
      <label class="f">תאריך לידה (להתאמת שינה, דופק, תקרות משקל ושבוע קל לגיל)</label><input type="date" id="sBirth" value="${p.birth || ''}">
    </div>
    <div class="card" id="parqCard"><h3>🩺 שאלון בריאות (PAR-Q+)</h3>${parqHtml()}</div>
    <div class="card"><h3>🎧 רק באימון</h3><p class="small">פודקאסט, פלייליסט או סדרה שמותר לשמוע רק בזמן אימון. זה הכפיל את ההגעה לחדר כושר במחקר (Milkman 2014).</p>
      <input id="sBundle" placeholder="למשל: הפודקאסט שאני אוהב" value="${esc(p.bundle || '')}"></div>
    <div class="card"><h3>🎖️ גיבוש</h3><p class="small">יש תאריך? 10 ימים לפני, האימונים מתקצרים כדי להגיע רענן (טייפרינג).</p>
      <label class="f">תאריך הגיבוש</label><input type="date" id="sGib" value="${p.gibush || ''}"></div>
    <div class="card"><h3>⚽ כדורגל</h3>
      <div class="row sp"><div class="grow"><div>אני משחק כדורגל בהפסקות ובזמן הפנוי</div><div class="small muted">חיזוקים למפשעה, לירך האחורית, לקרסול ולשוק באימוני הכוח, ספרינטים בריצות, חימום של 5 דקות לפני משחק, וכפתור "שיחקתי כדורגל" בבית</div></div><button class="toggle ${fbOn() ? 'on' : ''}" id="tFb" role="switch" aria-checked="${fbOn()}" aria-label="אני משחק כדורגל"></button></div>
      ${fbOn() ? '<button class="btn small mt" id="fifaNow">⚽ חימום לפני כדורגל</button>' : ''}
    </div>
    <div class="card"><h3>ריצה עם GPS</h3>
      <div class="row sp mb"><span>הנחיות קוליות (קילומטר, קצב, ריצה / הליכה)</span><button class="toggle ${S.settings.voice !== false ? 'on' : ''}" id="tVoice" role="switch" aria-checked="${S.settings.voice !== false}" aria-label="הנחיות קוליות"></button></div>
      <div class="row sp mb"><div class="grow"><div>עצירה אוטומטית בריצה</div><div class="small muted">כשאתה עומד (רמזור, מנוחה) זמן התנועה והמרחק עוצרים, וממשיכים כשאתה זז</div></div><button class="toggle ${S.settings.autoPause !== false ? 'on' : ''}" id="tAuto" role="switch" aria-checked="${S.settings.autoPause !== false}" aria-label="עצירה אוטומטית בריצה"></button></div>
      <p class="small">הקול משתמש במנוע הדיבור של הטלפון. אם אין בו עברית, יהיו צפצופים ורטט במקום. הגדרות הסוללה דואגות שההקלטה לא תיעצר כשהמסך כבוי.</p>
      <button class="btn small" id="batt">🔋 הגדרות סוללה</button>
    </div>
    <div class="card"><h3>תצוגה, צלילים ורטט</h3>
      <div class="row sp mb"><span>להציג הכל מההתחלה<br><small class="muted">בלי לחכות ל-${REVEAL_AT} אימונים: שלבי עילית, מבדקים, יעד רצף</small></span><button class="toggle ${S.flags.showAll ? 'on' : ''}" id="tAll" role="switch" aria-checked="${!!S.flags.showAll}" aria-label="להציג הכל"></button></div>
      <div class="row sp mb"><span>צפצופים בטיימר</span><button class="toggle ${S.settings.sound ? 'on' : ''}" id="tSnd" role="switch" aria-checked="${S.settings.sound}" aria-label="צפצופים"></button></div>
      <div class="row sp"><span>רטט</span><button class="toggle ${S.settings.vib ? 'on' : ''}" id="tVib" role="switch" aria-checked="${S.settings.vib}" aria-label="רטט"></button></div>
    </div>
    <div class="card"><h3>למה האפליקציה בנויה ככה</h3><ul class="cues">
      <li><b>לא מפספסים פעמיים:</b> פספוס בודד לא פוגע בבניית הרגל (Lally, 2010). חשיבה של "הכל או כלום" היא מה שגורם לנטישה.</li>
      <li><b>גרסת 5 דקות:</b> מורידה את המחסום ביום קשה ושומרת על הרצף.</li>
      <li><b>עוגן יומי:</b> מחקר על מתאמנים חדשים מצא שהרגל אימון נבנה בערך מ-4 פעמים בשבוע. עוגן של 2 דקות בימי מנוחה שומר על הטריגר היומי (Kaushal & Rhodes, 2015).</li>
      <li><b>מתי ואיפה:</b> תכנון מדויק (implementation intentions) מגדיל את הסיכוי לבצע.</li>
      <li><b>השוואה רק לעצמך:</b> חרדה מהשיפוט של אחרים פוגעת במוטיבציה של בני נוער להתאמן.</li>
      <li><b>זיכרון שריר:</b> כוח שהיה חוזר מהר יותר מכוח חדש.</li>
      <li><b>גב תחתון:</b> שלושת התרגילים של McGill (curl-up, פלאנק צד, ציפור-כלב) מחזקים את הליבה בלי לכופף את הגב. במחקרים הם עובדים בערך כמו סוגי אימון אחרים, וגם הליכה מהירה עוזרת.</li>
      <li><b>pelvic tilt קדמי:</b> מחזקים ישבן ובטן (גשר, דד באג) ומותחים את כופף הירך.</li>
      <li><b>כתף לא יציבה:</b> קודם שכמות ושרוול מסובב (מתח שכמות, push-up plus, סיבוב חיצוני, Y), ורק אחר כך לחיצה מעל הראש.</li>
      <li><b>כושר קרבי עילית:</b> 4 שלבים. עולים רק לפי מבדקים אמיתיים. רוב הריצות קלות, 1-2 ריצות איכות בשבוע, ומבחן 2000 מ׳ פעם בחודש.</li>
      <li><b>ריצה-הליכה הדרגתית:</b> קצב עלייה מהיר מדי ופציעות הם הסיבות העיקריות לנשירה מתוכניות ריצה למתחילים.</li>
    </ul></div>
    <div class="banner small">האפליקציה לא מחליפה רופא או פיזיותרפיסט. כאב חד או כאב במפרק, עוצרים. כדאי לבדוק אצל פיזיותרפיסט את סוג ה-pelvic tilt, את הכתפיים ואת שורש כף היד. כאב גב שמקרין לרגל, נימול או חולשה? לרופא לפני שממשיכים.</div>
    <div class="card"><h3>גיבוי</h3><p class="small">הנתונים נשמרים רק בטלפון. כדאי לשמור גיבוי מדי פעם. <b style="color:var(--text)">${S.flags.lastBackup ? `גיבוי אחרון: ${backupAge()}.` : 'עוד לא גיבית.'}</b></p>
      <button class="btn" id="exp">ייצוא גיבוי (שיתוף)</button><button class="btn" id="imp">שחזור מגיבוי</button></div>
    <div class="card"><h3>אזור מסוכן</h3><button class="btn danger" id="reset">איפוס כל הנתונים</button></div>
    <p class="center small">חוזר לכושר · גרסה ${(window.APP_VER || {}).v || ''}</p>
    <details class="more center small"><summary>קרדיט לדמות השרירים</summary><p dir="ltr">Muscles: Z-Anatomy, the libre 3D atlas of anatomy (CC BY-SA 4.0), based on BodyParts3D, © The Database Center for Life Science (CC BY-SA 2.1 Japan). Adapted by Arjun Technology for Anatomy Digital (CC BY-SA 4.0). Changed by us: fitted to the MakeHuman body (CC0), recoloured. The adapted model file fig-muscle.js is licensed CC BY-SA 4.0: creativecommons.org/licenses/by-sa/4.0</p></details><div id="upd" class="center small muted"></div></div>`;
  updStatus();
  const bind = (id, fn) => { const el = $(id); el.onchange = () => { fn(el.value.trim()); save(); }; };
  bind('#sName', v => { p.name = v; syncReminder(); });
  bind('#sWhy', v => p.why = v);
  bind('#sWhen', v => p.when = v || p.when);
  bind('#sWhere', v => p.where = v || p.where);
  bind('#sBundle', v => { p.bundle = v.trim().slice(0, 60); });
  bind('#sGib', v => { p.gibush = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; });
  // a value out of range is said out loud and goes back to the last good one
  const badVal = (id, val, msg) => { $(id).value = val; toast(msg, 3500); };
  bind('#sBirth', v => { if (!v) { p.birth = null; return; } const y = /^\d{4}-\d{2}-\d{2}$/.test(v) ? daysBetween(parseDk(v), new Date()) / 365.25 : 0; if (y >= 8 && y <= 100) p.birth = v; else badVal('#sBirth', p.birth || '', 'תאריך הלידה לא נשמר: הגיל צריך להיות בין 8 ל-100.'); });
  bind('#sKg', v => { const n = parseInt(v, 10); if (n >= 30 && n <= 150) { p.weight = n; recordBody(); } else badVal('#sKg', p.weight || 60, 'המשקל לא נשמר: צריך מספר בין 30 ל-150.'); });
  bind('#sCm', v => { const n = parseInt(v, 10); if (n >= 120 && n <= 220) { p.height = n; recordBody(); } else if (v) badVal('#sCm', p.height || '', 'הגובה לא נשמר: צריך מספר בין 120 ל-220.'); });
  $$('[data-h]').forEach(b => b.onclick = () => { const k = b.dataset.h; S.health[k] = !S.health[k]; b.classList.toggle('on', S.health[k]); b.setAttribute('aria-checked', S.health[k]); save(); toast('התוכנית עודכנה'); });
  $('#tFb').onclick = () => { fb().on = !fbOn(); S.flags.fbIntro = true; save(); render(); toast(fbOn() ? 'התוכנית מותאמת לכדורגל' : 'מצב כדורגל כבוי'); };
  if ($('#fifaNow')) $('#fifaNow').onclick = () => preStart('fifa');
  $('#tBar').onclick = e => { S.profile.bar = !hasBar(); e.target.classList.toggle('on', hasBar()); e.target.setAttribute('aria-checked', hasBar()); save(); toast(hasBar() ? 'חזרה למתח על מוט' : 'מצב בלי מוט: חתירה מתחת לשולחן'); };
  $('#tAuto').onclick = e => { S.settings.autoPause = S.settings.autoPause === false; e.target.classList.toggle('on', S.settings.autoPause); e.target.setAttribute('aria-checked', S.settings.autoPause); save(); };
  $('#tVoice').onclick = e => { S.settings.voice = S.settings.voice === false; e.target.classList.toggle('on', S.settings.voice); e.target.setAttribute('aria-checked', S.settings.voice); save(); };
  $('#batt').onclick = () => { if (!window.Android || !Android.openBatterySettings) { toast('עובד רק באפליקציה המותקנת'); return; } native('openBatterySettings'); };
  const refresh = () => { $('#sSched').innerHTML = schedEditor(); $('#schedSum').textContent = schedSummary(); wireSched($('#sSched'), () => { recordSchedChange(); save(); refresh(); syncReminder(); }); };
  refresh();
  $('#tRem').onclick = e => { r.on = !r.on; e.target.classList.toggle('on', r.on); e.target.setAttribute('aria-checked', r.on); save(); if (r.on) native('requestNotifications'); syncReminder(); toast(r.on ? 'תזכורות פעילות' : 'תזכורות כבויות'); };
  $('#sTime').onchange = e => { if (!/^\d{1,2}:\d{2}/.test(e.target.value)) { e.target.value = `${pad(r.h)}:${pad(r.m)}`; return; } const [h, m] = e.target.value.split(':').map(Number); r.h = h; r.m = m; save(); syncReminder(); toast(`תזכורת כל יום ב-${pad(h)}:${pad(m)} (אימון או עוגן)`); };
  $('#soundN').onclick = () => {
    if (!window.Android || !Android.openSoundSettings) { toast('בחירת צליל עובדת רק באפליקציה המותקנת'); return; }
    native('openSoundSettings');
  };
  if ($('#pinW')) $('#pinW').onclick = () => { if (!native('pinWidget')) toast('לחיצה ארוכה על מסך הבית ← ווידג׳טים ← חוזר לכושר', 5000); };
  $('#testN').onclick = () => {
    if (!window.Android) { toast('התראות עובדות רק באפליקציה המותקנת'); return; }
    if (native('notificationsAllowed') === false) { native('requestNotifications'); toast('צריך לאשר התראות. אם לא מופיעה בקשה: הגדרות הטלפון ← אפליקציות ← חוזר לכושר ← התראות', 5000); return; }
    native('testNotification');
  };
  $('#tAll').onclick = e => { S.flags.showAll = !S.flags.showAll; e.target.classList.toggle('on', S.flags.showAll); e.target.setAttribute('aria-checked', S.flags.showAll); save(); };
  $('#tSnd').onclick = e => { S.settings.sound = !S.settings.sound; e.target.classList.toggle('on', S.settings.sound); e.target.setAttribute('aria-checked', S.settings.sound); save(); beep(); };
  $('#tVib').onclick = e => { S.settings.vib = !S.settings.vib; e.target.classList.toggle('on', S.settings.vib); e.target.setAttribute('aria-checked', S.settings.vib); save(); vib(80); };
  $('#exp').onclick = exportBackup;
  $('#imp').onclick = restoreSheet;
  $('#reset').onclick = () => modal(`<h2>למחוק הכל?</h2><p>כל האימונים, המבדקים, מפות הריצה וההתקדמות יימחקו לצמיתות. אי אפשר לבטל.</p><button class="btn danger" id="yes">כן, למחוק הכל</button><button class="btn ghost" id="no">ביטול</button>`, m => {
    $('#no', m).onclick = closeModal;
    $('#yes', m).onclick = () => { [KEY, TRACK_KEY, PENDING_KEY, GOOD_KEY, BAD_KEY, 'chozer_seen'].forEach(k => localStorage.removeItem(k)); closeModal(); S = load(); ob = 0; tab = 'home'; native('setReminder', JSON.stringify({ on: false, h: 0, m: 0, days: [], msgs: [] })); render(); };
  });
}

// ---------- back button (Android) ----------
window.onAndroidBack = function () {
  if (close3d()) return true;
  if (modalEl) { closeModal(); return true; }
  if ($('#ov')) { if (G) askQuitGps(); else if ((W && !W.done) || (R && !R.done)) askQuit(); else if (finHold) askLeaveUnsaved(); else closeOverlay(); return true; }
  if (!S.onboarded && ob > 0) { ob--; renderOnboarding(); return true; }
  if (S.onboarded && tab !== 'home') { setTab('home'); return true; }
  return false;
};
window.onAppResume = function () { if (S.onboarded) syncReminder(); if (!$('#ov') && !modalEl && S.onboarded && tab === 'home') render(); };

// ---------- content updates ----------
// The shell downloads new content in the background; it asks first whether reloading now would interrupt anything.
window.canReloadForUpdate = () => !$('#v3') && !S.active && !modalEl && !$('#ov');
// Settings: where the automatic updates stand, with a manual check.
function updStatus() {
  const el = $('#upd'); if (!el) return;
  const raw = native('updateInfo'); if (!raw) return; // older shell, or the browser
  let i = {}; try { i = JSON.parse(raw); } catch (e) { }
  const mine = (window.APP_VER || {}).code || 0, ago = i.checked ? Math.round((Date.now() - i.checked) / 60000) : -1;
  const when = ago < 0 ? 'עוד לא נבדק' : ago < 1 ? 'נבדק עכשיו' : ago < 60 ? `נבדק לפני ${ago} דק׳` : `נבדק לפני ${Math.round(ago / 60)} שע׳`;
  if (i.pending > mine) {
    el.innerHTML = '<p>גרסה חדשה ירדה ומוכנה</p><button class="btn primary" id="updGo">לעדכן עכשיו</button>';
    $('#updGo').onclick = () => native('applyUpdate');
  } else {
    el.innerHTML = `<p>${i.error ? 'בדיקת העדכון נכשלה: ' + esc(i.error) : 'מעודכן · ' + when}</p><button class="btn ghost" id="updChk">לבדוק עדכונים</button>`;
    $('#updChk').onclick = () => { $('#updChk').textContent = 'בודק…'; native('checkUpdates'); };
  }
}
window.onUpdateChecked = () => { updStatus(); const i = JSON.parse(native('updateInfo') || '{}'); if (!(i.pending > ((window.APP_VER || {}).code || 0)) && !i.error) toast('יש לך כבר את הגרסה האחרונה'); };

// Once per version: what changed. A fresh install learns the version silently. Compared by code, so going back
// to an older version (after a failed update) never announces it as new.
function whatsNew() {
  const V = window.APP_VER; if (!V || !V.code) return;
  const KEYV = 'chozer_vcode', seen = parseInt(localStorage.getItem(KEYV), 10) || 0;
  if (V.code <= seen) return;
  if (!S.onboarded) { try { localStorage.setItem(KEYV, V.code); } catch (e) { } return; }
  if (modalEl || $('#ov')) return; // something else is on screen; try again next launch
  try { localStorage.setItem(KEYV, V.code); } catch (e) { }
  const notes = (V.notes || []).map(n => '<li>' + n + '</li>').join('');
  modal(`<h2>עודכן לגרסה ${V.v}</h2>${notes ? '<ul class="notes">' + notes + '</ul>' : ''}
    <button class="btn primary" id="okv">מעולה</button>`, m => { $('#okv', m).onclick = closeModal; });
}

// ---------- boot ----------
keepGoodCopy();
if (loadNote) setTimeout(() => toast(loadNote, 7000), 600);
if (S.onboarded && (mergeSameInjuries() | ensureStages())) save();
render();
if (!renderBroke) native('bootOk'); // the shell keeps a freshly downloaded version only once it has started
if (S.onboarded) {
  // results reached before this version (or by logging) still unlock the next phase
  if (eliteCheck()) { save(); setTimeout(() => toast('🎖️ עלית לשלב ' + elitePhase() + ': ' + ELITE[elitePhase() - 1].name, 4000), 800); }
  syncReminder();
  if (S.active && S.active.type === 'g' && Trk.isActive()) resumeGpsRun();
  else { if (!pendingRunPrompt() && !recoverRunPrompt() && S.active && S.active.type === 'g') { S.active = null; save(); } if (!modalEl) offerResume(); }
}
setTimeout(whatsNew, 1200);

// v4.04: strong injury = one card on top: what hurts, which rehab stage, what to do today. Nothing else repeats it.
function injHeroHtml(injNow) {
  const x = injNow.filter(seriousInjury).sort((a, b) => rehabStage(a) - rehabStage(b))[0];
  const t = rehabTrack(x), s = rehabStage(x), more = injNow.length - 1;
  if (acutePhase(x)) return acuteHeroHtml(x, more);
  return `<div class="card hero inj-hero"><span class="tag">🩹 פציעה${t ? ` · שיקום שלב ${s} מתוך 5` : ''}</span>
    <h2 class="mt">${esc(painName(x))}</h2>
    <p class="small muted">${PAIN_SEV[x.sev - 1].n} · מאז ${x.d.split('-').reverse().slice(0, 2).join('/')}${t ? ` · ${esc(stageName(x))}` : ''}${more > 0 ? ` · ועוד ${more} למטה` : ''}</p>
    ${t ? `<div class="rbar"><i style="width:${s * 20}%"></i></div>${stageNextHtml(x)}` : ''}
    <p class="mt">היום: מנוחה${t ? ' ותרגילי שיקום עדינים' : ''}. הרצף מוקפא עד שלב 3 (חיזוק): לא עולה ולא נשבר.</p>
    ${t ? '<button class="btn primary mt" id="injRehab">🩹 תרגילי שיקום היום</button>' : ''}
    <button class="btn ${t ? 'sub' : 'primary mt'}" id="injStr">💪 רוצה לזוז? אימון כוח ${area(x.area).leg ? 'בלי רגליים' : 'בלי האזור הפצוע'}</button>
    <details class="more"><summary>עוד אפשרויות</summary><div class="row wrapit mt" style="gap:8px">
      <button class="btn small" onclick="healInjury(${x.id})">✓ החלמתי</button><button class="btn small ghost" onclick="deleteInjury(${x.id})">🗑️ מחיקה</button></div>
      <button class="btn ghost mt" id="logOther">✍️ התאמנתי במקום אחר: לרשום אימון</button></details></div>`;
}

function acuteSteps(x) { const leg = !x || area(x.area).leg; return '<ul class="cues"><li>' + (leg ? 'מנוחה. דורכים על הרגל רק כשחייבים' : 'מנוחה. לא מעמיסים על האזור') + '</li><li>' + (leg ? 'הרגל מורמת מעל גובה הלב' : 'האזור מורם, אם אפשר מעל גובה הלב') + '</li><li>קרח 15-20 דקות כל כמה שעות, עם בד בין הקרח לעור</li><li>תחבושת לחץ, לא חזקה מדי</li></ul>'; }
function acuteHeroHtml(x, more) {
  const d = daysAgo(x.d), ask = d >= 2 && x.checked !== today();
  return `<div class="card hero inj-hero"><span class="tag">🩹 פציעה · שלב 0: מנוחה</span>
    <h2 class="mt">${esc(painName(x))}</h2>
    <p class="small muted">${PAIN_SEV[x.sev - 1].n} · מאז ${x.d.split('-').reverse().slice(0, 2).join('/')} · יום ${d + 1}${more > 0 ? ` · ועוד ${more} למטה` : ''}</p>
    <p class="mt">בימים הראשונים לא עושים תרגילים לאזור. רק לתת לו להירגע:</p>${acuteSteps(x)}
    <p class="small">כואב מאוד ללחוץ על העצם${area(x.area).leg ? ', או שאי אפשר לדרוך' : ''}? צריך צילום.</p>
    ${ask ? '<p class="mt"><b>הכאב במנוחה ירד?</b></p><button class="btn primary" id="acuteOk">✓ כן, ירד</button><button class="btn sub" id="acuteNo">עדיין כואב</button>' : `<p class="small muted mt">${d >= 2 ? 'מחר' : d === 1 ? 'מחר' : 'בעוד יומיים'} נשאל אם הכאב במנוחה ירד, ואז מתחילים תנועה עדינה.</p>`}
    <details class="more"><summary>עוד אפשרויות</summary><div class="row wrapit mt" style="gap:8px">
      <button class="btn small" id="injStr">💪 אימון כוח ${area(x.area).leg ? 'בלי רגליים' : 'בלי האזור הפצוע'}</button><button class="btn small" onclick="healInjury(${x.id})">✓ החלמתי</button><button class="btn small ghost" onclick="deleteInjury(${x.id})">🗑️ מחיקה</button></div>
      <button class="btn ghost mt" id="logOther">✍️ התאמנתי במקום אחר: לרשום אימון</button></details></div>`;
}
function acuteSheet() {
  modal(`<h2>שלב 0: מנוחה</h2><p>בפציעה חזקה, בימים הראשונים לא עושים תרגילי שיקום:</p>${acuteSteps(rehabInjuries().find(acutePhase))}<p class="small">כשהכאב במנוחה יורד (בדרך כלל אחרי 2-3 ימים), דף הבית ישאל, ואז מתחילים בתנועה עדינה.</p><button class="btn primary mt" id="acX">הבנתי</button>`, m => { $('#acX', m).onclick = () => closeModal(); });
}
