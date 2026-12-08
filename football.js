// Football mode (v3.52): the plan around team practices and matches, FIFA 11+, and football prehab.
// Evidence: FIFA 11+ warm-up, 30-39% fewer injuries (Soligard 2008; Thorborg 2017 meta-analysis), best when done
// at least twice a week (Soligard 2010). Nordic hamstring (van Dyk 2019) and Copenhagen adduction (Harøy 2019)
// in small, slowly growing doses. Weekly full sprints protect the hamstrings (Malone 2017; Edouard 2019).
// Around matches: no heavy legs, jumps or Nordics the day before and the day after (match-day periodisation,
// Buchheit 2019 / common practice).

function fb() { const p = S.profile; if (!p.football) p.football = { on: true, prac: [], game: null }; return p.football; }
function fbOn() { return fb().on !== false; }
// Today's place in the football week: match day, the day before (md1), the day after (post1), team practice.
function fbDay(d = new Date()) {
  if (!fbOn()) return {};
  const f = fb(), w = d.getDay(), g = f.game;
  return { match: g === w, md1: g != null && (w + 1) % 7 === g, post1: g != null && (g + 1) % 7 === w, prac: (f.prac || []).includes(w) };
}
// Heavy leg work, jumps and sprints: out the day before and after a match.
const FB_HEAVY = ['nordic', 'broadjump', 'hopstick', 'pogo', 'copenhagen', 'revnordic', 'slrdl', 'split', 'stepdown', 'fifacut'];

// ---------- FIFA 11+ ----------
// Three parts: running drills, strength/balance/jumps, running with cutting. Levels grow with the sessions done.
function buildFifa() {
  const n = S.sessions.filter(s => s.type === 'fifa').length, lv = n < 6 ? 1 : n < 14 ? 2 : 3;
  const P1 = 'ריצות', P2 = 'כוח, שיווי משקל וקפיצות', P3 = 'ריצה ושינויי כיוון';
  const match = fbDay().match;
  let it = [
    { ex: 'fifarun', sec: P1, secs: 360, sets: 1, rest: 0 },
    { ex: 'plank', sec: P2, secs: [0, 20, 30, 40][lv], sets: 3, rest: 15, note: lv >= 2 ? 'רמה ' + lv + ': להרים רגל אחת לסירוגין, 2 שניות כל פעם.' : '' },
    { ex: 'sideplank', sec: P2, secs: [0, 20, 30, 30][lv], sets: 2, sides: true, rest: 15 },
    { ex: 'nordic', sec: P2, reps: match ? 3 : [0, 3, 5, 7][lv], sets: 1, rest: 30 },
    { ex: 'balance', sec: P2, secs: 30, sets: 2, sides: true, rest: 10, note: lv >= 2 ? 'רמה ' + lv + ': לזרוק ולתפוס כדור, או עיניים עצומות.' : '' },
    { ex: 'squat', sec: P2, reps: [0, 10, 12, 15][lv], sets: 2, rest: 15, note: lv >= 2 ? 'רמה ' + lv + ': לאנג׳ים בהליכה במקום סקוואט.' : '' },
    { ex: 'hopstick', sec: P2, reps: 5, sets: 2, rest: 20 },
    { ex: 'copenhagen', sec: P2, reps: match ? 3 : 5, sets: 1, rest: 20, note: 'תוספת ל-11+‎ (Harøy 2019).' + (match ? ' יום משחק: גרסה קצרה בלבד.' : '') },
    { ex: 'fifacut', sec: P3, secs: 120, sets: 1, rest: 0 }
  ];
  // injuries: what loads an area in rehab stage 1-2 leaves; jumps and cutting wait for stage 4; running for leg injuries waits for stage 3
  activeInjuries().filter(x => !NOT_INJURY(x)).forEach(x => {
    const s = rehabStage(x), a = area(x.area), set = new Set(a.ex);
    it = it.filter(i => !(s <= 2 && set.has(i.ex)) && !(s <= 3 && set.has(i.ex) && PLYO.includes(i.ex)) && !(a.leg && s <= 2 && ['fifarun', 'fifacut'].includes(i.ex)));
  });
  return it;
}

// ---------- strength sessions: football prehab ----------
// Called by buildStrength before the cool-down. Small, quick exercises in their own section, so they never
// eat into the main work or its progression.
// Micro-prehab in the warm-up and the health-flag extras run for everyone; the football block only in football mode.
function prehabAdd(it, day, ph) {
  const fbm = fbOn(), X = fbm ? 'מניעת פציעות (כדורגל)' : 'מניעת פציעות', H = S.health || {};
  const has = e => it.some(x => x.ex === e);
  const done = e => S.sessions.filter(s => s.log && s.log[e]).length;
  const add = o => { if (!has(o.ex)) it.push(Object.assign({ sec: X, rest: 20 }, o)); };
  // micro-prehab in the warm-up: one quick exercise each day
  const wEnd = it.findIndex(x => x.sec !== 'חימום');
  const warm = day === 'A' ? { ex: 'addsqueeze', reps: 5, sets: 1, rest: 0, sec: 'חימום', note: 'מחמם את המפשעה לפני רגליים.' } : { ex: 'tibraise', reps: fbm ? tgt('tibraise', 15) : 12, sets: fbm ? 2 : 1, rest: fbm ? 15 : 0, sec: 'חימום', note: 'מגן על השוק הקדמית בריצה ובספרינטים.' };
  if (!has(warm.ex)) it.splice(wEnd < 0 ? it.length : wEnd, 0, warm);
  if (fbm && day === 'A') {
    // Nordic from phase 1 in football mode, starting tiny and adding a rep every 4 sessions (Petersen 2011)
    if (!has('nordic')) add({ ex: 'nordic', reps: Math.min(6, 2 + Math.floor(done('nordic') / 4)), sets: 2, rest: 60, note: 'מתחילים קטן: חזרה אחת נוספת רק כל 4 אימונים.' });
    const cop = done('copenhagen');
    add({ ex: 'copenhagen', reps: Math.min(12, 3 + Math.floor(cop / 2)), sets: 2, rest: 30, note: cop < 6 ? 'גרסה קצרה: הברך על הספסל. אחרי 6 אימונים עוברים לכף הרגל.' : 'גרסה ארוכה: כף הרגל על הספסל.' });
    add({ ex: 'slrdl', reps: tgt('slrdl', 8), sets: 2 });
    add({ ex: 'hopstick', reps: 5, sets: growthSpurt() ? 1 : 2, note: 'כל נחיתה: 2 שניות בלי לזוז, ברך מעל האצבעות.' });
    add({ ex: 'soleus', reps: tgt('soleus', 12), sets: 2 });
  } else if (fbm) {
    add({ ex: 'tibraise', reps: tgt('tibraise', 15), sets: 2 });
    add({ ex: 'addsqueeze', reps: 5, sets: 2, note: 'כל לחיצה 5 שניות.' });
    add({ ex: 'kneedrive', reps: 5, sets: 2, note: 'כל חזרה 5 שניות.' });
    add({ ex: 'plank', secs: [0, 30, 40, 45, 60][ph], sets: 2 });
    add({ ex: 'neckiso', reps: 3, sets: 1, note: 'סבב = מצח, עורף, ימין, שמאל. 5 שניות כל כיוון.' });
    if (ph >= 2) add({ ex: 'revnordic', reps: Math.min(6, 3 + Math.floor(done('revnordic') / 4)), sets: 2 });
  }
  // the protections set in "my body": flat feet get the shin and Achilles, the back gets the one-leg bridge
  if (H.feet) { if (day === 'B') add({ ex: 'tibraise', reps: tgt('tibraise', 12), sets: 1 }); if (day === 'A') add({ ex: 'heeldrop', reps: 10, sets: 2, note: 'פלטפוס: ירידה איטית על העקב, 3 שניות.' }); }
  if (H.back && day === 'A') add({ ex: 'slbridge', reps: tgt('slbridge', 8), sets: 2, note: BACK_NOTE });
  // keep the session under about 50 minutes: past that people skip it, and doing it is what protects (Soligard 2010).
  // Nordic and Copenhagen keep 2 sets (the strongest evidence); the rest drop to 1.
  if (estMinutes(it) > 50) it.forEach(x => { if (x.sec === X && x.sets > 1 && !['nordic', 'copenhagen'].includes(x.ex)) x.sets = 1; });
}

// Match week rules for a strength session (adaptStrength calls this).
function fbAdaptStrength(out, kind) {
  const d = fbDay(), ch = [];
  if (!fbOn() || kind === 'mini') return { out, ch };
  const legs = new Set(PAIN_AREAS.filter(a => a.leg).flatMap(a => a.ex));
  if (d.match) {
    const keep = x => ['חימום', 'שיקום', 'שחרור'].includes(x.sec);
    out = out.filter(x => !legs.has(x.ex) || keep(x));
    out.forEach(x => { if (x.sets > 1 && !keep(x)) x.sets -= 1; x.amrap = false; });
    ch.push({ t: 'יום משחק: רק פלג גוף עליון, סט אחד פחות', why: 'הרגליים שמורות למשחק. העדיפות היום: חימום 11+‎ לפני המשחק.' });
  } else if (d.md1 || d.post1) {
    const heavy = x => FB_HEAVY.includes(x.ex) && x.sec !== 'שיקום';
    const gone = [...new Set(out.filter(heavy).map(x => EX[x.ex].name))];
    out = out.filter(x => !heavy(x));
    out.forEach(x => { if (legs.has(x.ex)) x.amrap = false; });
    if (gone.length) ch.push({ t: d.md1 ? `מחר משחק: בלי ${gone.join(', ')}` : `אתמול היה משחק: בלי ${gone.join(', ')}`, why: d.md1 ? 'יום לפני משחק לא מעייפים את הרגליים: נורדי, קפיצות ורגליים כבדות משאירים שרירים עייפים ל-48 שעות.' : 'יום אחרי משחק הרגליים עוד מתאוששות. פלג גוף עליון וליבה כרגיל, הרגליים קל.' });
  } else if (d.prac) {
    ch.push({ t: 'יש היום אימון קבוצה', why: 'את אימון הכוח עושים אחרי הכדורגל או בשעה אחרת, לא לפני: שרירים עייפים באימון = יותר פציעות.' });
  }
  return { out, ch };
}
// Match week rules for a run (adaptRun calls this).
function fbAdaptRun(o, ch) {
  const d = fbDay();
  if (!fbOn() || !(d.match || d.md1 || d.post1 || d.prac)) return;
  const cap = 1200;
  if (!d.match && !d.md1 && !d.post1) {
    o.phases.forEach(p => { if (p.k === 'run' && p.s) p.s = Math.max(300, Math.round(p.s * 0.5 / 30) * 30); });
    ch.push({ t: 'יש היום אימון קבוצה: חצי ריצה', why: 'אימון הקבוצה כבר כולל הרבה ריצה. כפל ריצה באותו יום מעמיס על השוקיים (Gabbett 2016). עדיף חימום 11+‎ במקום.' });
    return;
  }
  o.noTT = true; o.tt = undefined;
  o.phases = o.phases.map(p => p.tt ? { k: 'run', s: 600, n: 'ריצה קלה (המבחן נדחה)' } : p.k === 'fast' ? { k: 'run', s: p.s || 60, n: 'ריצה קלה (במקום מהיר)' } : p);
  { let left = cap; o.phases.forEach(p => { if (p.k === 'run' && p.s) { p.s = Math.min(p.s, Math.max(0, left)); left -= p.s; } }); o.phases = o.phases.filter(p => p.k !== 'run' || p.s > 0); }
  ch.push(d.match
    ? { t: 'יום משחק: המשחק הוא הריצה של היום', why: 'אם בכל זאת רצים: רק קל וקצר. עדיף חימום 11+‎ לפני המשחק.' }
    : { t: d.md1 ? 'מחר משחק: עד 20 דקות קלות, בלי מהיר' : 'אתמול משחק: ריצת התאוששות קלה', why: d.md1 ? 'רגליים רעננות למחר. בלי קטעים מהירים ובלי מבחנים.' : 'ריצה קלה מזרימה דם לשרירים ומקצרת את ההתאוששות. בלי מהיר.' });
}

// ---------- runs: sprints for footballers ----------
// Phase 2+: one full-sprint session and one repeated-sprint (match-like) session in each rotation;
// 400/800 intervals, marches and long runs stay for the selection goal.
const FB_ROTATION = { 2: ['easy', 'sprint', 'i400', 'rsa'], 3: ['easy', 'i400', 'sprint', 'ruck', 'rsa', 'long'], 4: ['i800', 'sprint', 'ruck', 'easy', 'rsa', 'long'] };
function fbRunPhases(type, WU, CD) {
  const reps = (n, fast, rest) => { const a = []; for (let i = 0; i < n; i++) { a.push(Object.assign({ k: 'fast', i: i + 1, of: n }, fast)); if (i < n - 1) a.push(rest); } return a; };
  if (type === 'sprint') {
    const n = growthSpurt() ? 4 : 6;
    return { phs: [WU, { k: 'run', s: 480, n: 'ריצה קלה לחימום' }, ...reps(3, { s: 15, n: 'האצה הדרגתית: 70%, 80%, 90%' }, { k: 'walk', s: 45, n: 'הליכה' }), { k: 'walk', s: 90, n: 'מתכוננים לספרינטים' },
      ...reps(n, { s: 6, n: 'ספרינט מלא: 30 מטר, הכי מהר שאפשר', say: 'ספרינט!' }, { k: 'walk', s: 90, n: 'הליכה חזרה, מנוחה מלאה' }), CD],
      desc: `${n} ספרינטים מלאים של 30 מטר עם מנוחה מלאה. חשיפה שבועית למהירות מקסימלית מגינה על הירך האחורית (Malone 2017; Edouard 2019), ומשפרת את המהירות במגרש.` };
  }
  const sets = growthSpurt() ? 1 : 2;
  const block = reps(6, { s: 15, n: 'ספרינט: 15 שניות חזק', say: 'קדימה!' }, { k: 'run', s: 25, n: 'ריצה קלה מאוד' });
  const phs = [WU, { k: 'run', s: 480, n: 'ריצה קלה לחימום' }];
  for (let i = 0; i < sets; i++) { phs.push(...block.map(p => Object.assign({}, p))); if (i < sets - 1) phs.push({ k: 'walk', s: 180, n: 'הליכה: 3 דקות בין הסטים' }); }
  phs.push({ k: 'run', s: 300, n: 'ריצה קלה' }, CD);
  return { phs, desc: `${sets} × 6 ספרינטים של 15 שניות עם 25 שניות ריצה קלה ביניהם. כמו במשחק: מאמץ קצר, התאוששות קצרה, שוב ושוב.` };
}

// ---------- the daily anchor: two small prehab exercises that rotate every day ----------
const FB_ANCHOR = [['addsqueeze', 'tibraise'], ['neckiso', 'shortfoot'], ['balance', 'kneedrive'], ['soleus', 'addsqueeze'], ['tibraise', 'neckiso'], ['shortfoot', 'balance'], ['kneedrive', 'soleus']];
function fbAnchorItems(T) {
  const pair = FB_ANCHOR[((daysBetween(new Date(2026, 0, 1), new Date()) % 7) + 7) % 7];
  return pair.map(e => e === 'balance' ? { ex: e, sec: T, secs: 30, sets: 1, sides: true, rest: 0 } : { ex: e, sec: T, reps: { addsqueeze: 5, tibraise: 12, neckiso: 2, shortfoot: 5, kneedrive: 3, soleus: 12 }[e], sets: 1, rest: 0 });
}

// ---------- home: practice and match days ----------
// Returns what the home card shows instead of the usual plan, or null.
function fbToday(type) {
  const d = fbDay();
  if (d.match) return { card: '<span class="tag">היום · משחק ⚽</span><h2 class="mt">יום משחק</h2><p>אין היום אימון של האפליקציה: המשחק הוא האימון. לפני המשחק: חימום FIFA 11+‎ (כ-15 דקות), שמוריד פציעות בכשליש. נחשב יום אימון.</p>', label: '⚽ חימום 11+‎ לפני המשחק', kind: 'fifa' };
  if (d.prac && type === 'R') return { card: '<span class="tag">היום · אימון קבוצה ⚽</span><h2 class="mt">אימון קבוצה במקום ריצה</h2><p>הכדורגל הוא הריצה של היום. לפני האימון: חימום FIFA 11+‎ (כ-15 דקות). נחשב יום אימון.</p>', label: '⚽ חימום 11+‎ לפני האימון', kind: 'fifa' };
  if (d.prac && type === '-') return { card: '<span class="tag">היום · אימון קבוצה ⚽</span><h2 class="mt">אימון קבוצה</h2><p>מנוחה מהאפליקציה, אבל יש כדורגל. לפני האימון: חימום FIFA 11+‎. נחשב יום אימון.</p>', label: '⚽ חימום 11+‎ לפני האימון', kind: 'fifa' };
  return null;
}
function fbDaysHtml() {
  const f = fb();
  return `<div class="small muted mt">ימי אימון קבוצה</div><div class="row wrapit mt" style="gap:0">${DAYS.map((n, i) => `<button class="chip ${(f.prac || []).includes(i) ? 'on' : ''}" data-fbp="${i}">${n}</button>`).join('')}</div>
    <div class="small muted mt">יום משחק קבוע</div><div class="row wrapit mt" style="gap:0">${DAYS.map((n, i) => `<button class="chip ${f.game === i ? 'on' : ''}" data-fbg="${i}">${n}</button>`).join('')}<button class="chip ${f.game == null ? 'on' : ''}" data-fbg="-">אין קבוע</button></div>`;
}
function wireFbDays(root, after) {
  $$('[data-fbp]', root).forEach(b => b.onclick = () => { const f = fb(), i = +b.dataset.fbp; f.prac = (f.prac || []).includes(i) ? f.prac.filter(x => x !== i) : (f.prac || []).concat(i).sort(); if (f.game === i) f.game = null; save(); after(); });
  $$('[data-fbg]', root).forEach(b => b.onclick = () => { const f = fb(), v = b.dataset.fbg; f.game = v === '-' ? null : +v; if (f.game != null) f.prac = (f.prac || []).filter(x => x !== f.game); save(); after(); });
}
function fbSetupSheet() {
  const draw = () => modal(`<h2>⚽ התוכנית לכדורגל</h2><p>כדי לתאם את האימונים עם הכדורגל: באילו ימים יש אימון קבוצה, ובאיזה יום משחק?</p>${fbDaysHtml()}
    <ul class="notes mt"><li>ביום אימון קבוצה שבו מתוכננת ריצה: חימום 11+‎ במקום הריצה.</li><li>יום לפני משחק ויום אחרי: בלי נורדי, קפיצות ורגליים כבדות.</li><li>ביום משחק: חימום 11+‎ לפני המשחק.</li></ul>
    <button class="btn primary mt" id="fbOk">שמור</button>`, m => {
    wireFbDays(m, () => { draw(); });
    $('#fbOk', m).onclick = () => { S.flags.fbSetup = true; save(); closeModal(); toast('התוכנית מתואמת עם הכדורגל ✓'); render(); };
  });
  draw();
}
function fbBanner() {
  if (!fbOn() || S.flags.fbSetup) return '';
  return `<div class="banner"><b>⚽ התוכנית מותאמת עכשיו לכדורגל.</b><br>נוספו חיזוקים למפשעה, לירך האחורית, לקרסול ולשוק, חימום FIFA 11+‎ וספרינטים. כדי לתאם עם הקבוצה: באילו ימים אימון ומשחק?<div class="row mt" style="gap:8px"><button class="btn small" id="fbSet">לבחור ימים</button><button class="btn small ghost" id="fbSkip">אחר כך</button></div></div>`;
}
