// Football mode (v3.53): for someone who plays football for fun, at breaks and in free time, with no team,
// no team practices and no fixed matches. What it does:
// - prehab for the injuries football causes (groin, hamstring, ankle, knee, shin) inside the strength sessions:
//   Nordic hamstring (van Dyk 2019) and Copenhagen adduction (Harøy 2019) in small, slowly growing doses;
// - a 5-minute warm-up before playing, built from the FIFA 11+ running and landing parts (Soligard 2008;
//   Thorborg 2017), short enough for a school break, with no floor exercises;
// - full sprints in the run plan: weekly exposure to top speed protects the hamstrings (Malone 2017; Edouard 2019);
// - a "played football today" button: the game already had the sprints, jumps and cuts, so today's run turns
//   easy and today's strength session drops the jumps.

function fb() { const p = S.profile; if (!p.football) p.football = { on: true, played: [] }; const f = p.football; delete f.prac; delete f.game; f.played = f.played || []; return f; }
function fbOn() { return fb().on !== false; }
function playedOn(k) { return fbOn() && fb().played.includes(k); }
function playedToday() { return playedOn(today()); }
function togglePlayed() {
  const f = fb(), k = today();
  f.played = f.played.includes(k) ? f.played.filter(x => x !== k) : f.played.concat(k).filter(x => daysAgo(x) < 60);
  save(); render();
  // v3.59: playing with a leg injury that is not yet back on the field (rehab stage 4) is worth a word, and a question
  const early = playedToday() && activeInjuries().filter(x => area(x.area).leg && rehabStage(x) < 4 && !NOT_INJURY(x));
  if (early && early.length) {
    const x = early[0];
    modal(`<h2>⚽ שיחקת עם ${esc(painName(x))}</h2><p>האזור בשלב ${rehabStage(x)} בשיקום (${esc(stageName(x))}). כדורגל מלא, עם ספרינטים ושינויי כיוון, מתאים משלב 4. עד אז הוא העומס שהכי מחזיר פציעות.</p><p>איך הרגיש?</p>
      <button class="btn" id="fbOk">בסדר, לא כאב</button><button class="btn" id="fbHurt">כאב או החמיר</button>`, m => {
      $('#fbOk', m).onclick = () => { closeModal(); toast('טוב לשמוע. מחר בבוקר כדאי לבדוק שלא החמיר.', 3500); };
      $('#fbHurt', m).onclick = () => { closeModal(); setStage(x, Math.max(1, rehabStage(x) - 1)); save(); syncReminder(); render(); toast(`חזרה לשלב ${rehabStage(x)} בשיקום. זה חלק רגיל מהשיקום, לא כישלון.`, 3800); };
    });
    return;
  }
  toast(playedToday() ? 'נרשם: שיחקת כדורגל היום. הריצה של היום קלה, ובאימון הכוח בלי קפיצות.' : 'בוטל', 3800);
}
// jumps, landings and cutting: the game already had plenty of them
const FB_JUMPS = ['broadjump', 'hopstick', 'pogo', 'fifacut'];

// ---------- the warm-up before playing (about 5 minutes) ----------
// From the FIFA 11+ running and landing parts. No floor work, so it fits a school yard.
function buildFifa() {
  const T = 'חימום לפני כדורגל';
  let it = [
    { ex: 'fifarun', sec: T, secs: 120, sets: 1, rest: 0 },
    { ex: 'squat', sec: T, reps: 10, sets: 1, rest: 10 },
    { ex: 'balance', sec: T, secs: 20, sets: 1, sides: true, rest: 0 },
    { ex: 'hopstick', sec: T, reps: 4, sets: 1, rest: 10, note: 'כל נחיתה: 2 שניות בלי לזוז, ברך מעל האצבעות.' },
    { ex: 'fifacut', sec: T, secs: 60, sets: 1, rest: 0 }
  ];
  // injuries: what loads an area in rehab stage 1-2 leaves; jumps and cutting wait for stage 4
  activeInjuries().filter(x => !NOT_INJURY(x)).forEach(x => {
    const s = rehabStage(x), a = area(x.area), set = new Set(a.ex);
    it = it.filter(i => !(s <= 2 && set.has(i.ex)) && !(s <= 3 && a.leg && FB_JUMPS.includes(i.ex)) && !(a.leg && s <= 2 && i.ex === 'fifarun'));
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

// Played football today: no jumps in the strength session (adaptStrength calls this).
function fbAdaptStrength(out, kind) {
  const ch = [];
  if (!playedToday() || kind === 'mini') return { out, ch };
  const jump = x => FB_JUMPS.includes(x.ex) && x.sec !== 'שיקום';
  const gone = [...new Set(out.filter(jump).map(x => EX[x.ex].name))];
  out = out.filter(x => !jump(x));
  if (gone.length) ch.push({ t: `שיחקת היום כדורגל: בלי ${gone.join(', ')}`, why: 'במשחק כבר היו הרבה קפיצות, נחיתות ושינויי כיוון. עוד קפיצות על רגליים עייפות מעמיסות על הברכיים והעקבים בלי להוסיף הרבה.' });
  return { out, ch };
}
// Played football today: the run turns easy and shorter (adaptRun calls this).
function fbAdaptRun(o, ch) {
  if (!playedToday()) return;
  o.noTT = true; o.tt = undefined;
  o.phases = o.phases.map(p => p.tt ? { k: 'run', s: 600, n: 'ריצה קלה (המבחן נדחה)' } : p.k === 'fast' ? { k: 'run', s: p.s || 60, n: 'ריצה קלה (במקום מהיר)' } : p);
  o.phases.forEach(p => { if (p.k === 'run' && p.s) p.s = Math.max(60, Math.round(p.s * 0.5 / 30) * 30); });
  ch.push({ t: 'שיחקת היום כדורגל: חצי ריצה, רק קלה', why: 'במשחק כבר היו ספרינטים. כפל ריצה מהירה באותו יום מעמיס על השוקיים ועל הירך האחורית (Gabbett 2016). בלי מבחנים היום.' });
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

// ---------- home ----------
function fbChip() { return fbOn() ? `<button class="hchip${playedToday() ? ' on' : ''}" id="fbPlayed">${playedToday() ? '⚽ שיחקתי היום ✓' : '⚽ שיחקתי כדורגל'}</button>` : ''; }
function fbBanner() {
  if (!fbOn() || S.flags.fbIntro) return '';
  return `<div class="banner"><b>⚽ התוכנית מותאמת למי שמשחק כדורגל בהפסקות ובזמן הפנוי.</b><br>באימוני הכוח יש חיזוקים קטנים למפשעה, לירך האחורית, לקרסול ולשוק. יש גם חימום של 5 דקות לפני משחק (ב"עוד אפשרויות"). שיחקת היום? לוחצים למעלה על "⚽ שיחקתי כדורגל", והריצה של היום תהיה קלה.<div class="row mt" style="gap:8px"><button class="btn small" id="fbSkip">הבנתי</button></div></div>`;
}
