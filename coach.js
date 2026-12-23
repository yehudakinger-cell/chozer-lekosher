'use strict';
// ---------- adaptive coaching engine (offline rules) ----------
// The app adapts to the user the way a coach would, but it stays an app: no character, no chat.
// It asks short questions (check-in, per-exercise feedback, why a day was skipped, what helped),
// spots patterns, changes today's workout / exercises / progression rate on its own, and explains
// each change in one line at the moment it happens. It never moves training days or times by itself.
//
// Evidence behind the rules (short names are quoted in the explanations):
// - Autoregulation: adjusting volume to daily readiness works as well or better than fixed plans
//   (Greig et al. 2020, Sports Med; Helms et al. 2016, RIR-based RPE).
// - Sleep loss mainly hurts repeated/submaximal efforts and high-intensity work
//   (Knowles et al. 2018; Fullagar et al. 2015).
// - Psychological stress slows recovery of strength (Stults-Kolehmainen et al. 2014).
// - Training with muscle soreness (DOMS) is fine at reduced load (Cheung et al. 2003).
// - Pain monitoring "traffic light": up to ~3/10 that settles by the next day is acceptable,
//   more means modify; sharp joint pain, numbness, swelling, chest pain or night pain = stop and get checked
//   (Thomeé 1997; Silbernagel et al. 2007).
// - Illness "neck check": symptoms only above the neck -> light training; fever or below the neck -> rest
//   (Eichner 1993; ACSM guidance).
// - Minimum dose: strength is maintained with very low volume for weeks (Spiering et al. 2021).
// - Exercise variation does not hurt gains and can help enjoyment (Baz-Valle et al. 2019; Kassiano 2022).
// - A planned lighter week (deload) restores performance after accumulated fatigue (Bell et al. 2023).
// - Missing a single day does not undo habit formation; what matters is not letting misses pile up (Lally et al. 2010).
// - Running load: sudden jumps in running raise injury risk; lower-leg pain -> reduce impact (Gabbett 2016).

function C() {
  if (!S.coach) S.coach = {};
  const c = S.coach;
  for (const k of ['checkins', 'skips', 'pains', 'helped', 'feel', 'excused', 'drops', 'log']) if (!Array.isArray(c[k])) c[k] = [];
  for (const k of ['fb', 'swaps', 'fast', 'hold']) if (!c[k] || typeof c[k] !== 'object') c[k] = {};
  return c;
}
const today = () => dk();
const daysAgo = k => daysBetween(parseDk(k), new Date());
const plusDays = n => dk(addDays(new Date(), n));
// Injuries and the streak: a streak is earned, never given. With a mild or moderate injury it is kept by doing
// something that fits the injury (the adapted workout, or the 2-minute anchor without the injured area).
// Only a serious injury (strong pain or a red flag) freezes it: then resting is the right thing to do.
function excused(k) { return C().excused.includes(k) || seriousInjuryOn(k); }
function injuriesOn(k) { return (C().injuries || []).filter(x => x.d <= k && (!x.healed || x.healed > k)); }
function injuredOn(k) { return injuriesOn(k).length > 0; }
// A strong injury freezes the streak until its rehab reaches strengthening (stage 3, date s3); from then it trains.
// Past days keep the status they had, so reaching stage 3 never turns earlier frozen days into misses.
function seriousInjury(x, k) { return (x.sev >= 3 || painRed(x)) && !(x.s3 && (typeof k !== 'string' || k >= x.s3)); }
function seriousInjuryOn(k) { return injuriesOn(k).some(x => seriousInjury(x, k)); }

// ---------- body map ----------
// Each area lists the exercises that load it, and whether it is a leg (running) area.
const PAIN_AREAS = [
  { k: 'neck', n: 'צוואר', ex: ['pullup', 'negative', 'carry', 'yraise', 'curlup', 'hang'] },
  { k: 'shoulder', n: 'כתף', ex: ['pullup', 'negative', 'hang', 'pushup', 'pike', 'pushplus', 'extrot', 'yraise', 'carry', 'armcircle', 'scappull', 'tablerow', 'sideplank'], health: 'shoulder' },
  { k: 'elbow', n: 'מרפק', ex: ['pullup', 'negative', 'hang', 'pushup', 'pike', 'tablerow', 'carry'] },
  { k: 'wrist', n: 'שורש כף יד', ex: ['pushup', 'pike', 'pushplus', 'wristext', 'wristprep', 'carry', 'sideplank', 'birddog'], health: 'wrist' },
  { k: 'upperback', n: 'גב עליון', ex: ['tablerow', 'pullup', 'negative', 'yraise', 'carry'] },
  { k: 'lowback', n: 'גב תחתון', ex: ['split', 'bridge', 'deadbug', 'birddog', 'curlup', 'catcamel', 'carry', 'squat', 'sideplank'], health: 'back', leg: true },
  { k: 'chest', n: 'חזה', ex: ['pushup', 'pike', 'pushplus'], red: true },
  { k: 'abs', n: 'בטן / מפשעה', ex: ['split', 'sideleg', 'deadbug', 'curlup', 'squat', 'sideplank'], leg: true },
  { k: 'hip', n: 'ירך / אגן', ex: ['split', 'squat', 'bridge', 'sideleg', 'hipflex'], leg: true },
  { k: 'hamstring', n: 'ירך אחורית', ex: ['split', 'bridge'], leg: true },
  { k: 'knee', n: 'ברך', ex: ['squat', 'split', 'calf', 'hipflex', 'birddog', 'catcamel'], leg: true } /* + kneeling exercises */,
  { k: 'shin', n: 'שוק (קדמי)', ex: ['calf', 'march'], leg: true },
  { k: 'calf', n: 'שוק אחורית / אכילס', ex: ['calf', 'march'], leg: true },
  { k: 'ankle', n: 'קרסול', ex: ['calf', 'split', 'squat', 'shortfoot', 'march'], leg: true },
  { k: 'foot', n: 'כף רגל', ex: ['calf', 'shortfoot', 'march'], health: 'feet', leg: true },
];
const PAIN_TYPES = [
  { k: 'sore', n: 'שרירים תפוסים (כמו אחרי אימון)' },
  { k: 'dull', n: 'עמום' },
  { k: 'sharp', n: 'חד / דוקר' },
  { k: 'burn', n: 'שורף' },
  { k: 'numb', n: 'נימול / עקצוץ', red: true },
  { k: 'swell', n: 'נפיחות', red: true },
  { k: 'click', n: 'נקישה עם כאב' },
];
const PAIN_SEV = [{ k: 1, n: 'קל (1-3)' }, { k: 2, n: 'בינוני (4-6)' }, { k: 3, n: 'חזק (7-10)' }];
const PAIN_WHEN = [{ k: 'move', n: 'רק בתנועה מסוימת' }, { k: 'always', n: 'כל הזמן' }, { k: 'night', n: 'גם במנוחה / בלילה', red: true }];
const area = k => PAIN_AREAS.find(a => a.k === k) || PAIN_AREAS[0];
const painName = p => p.label || `${area(p.area).n} · ${(PAIN_TYPES.find(t => t.k === p.type) || {}).n || ''}`;
// painRed() lives in injuries.js.

// Alternatives for swaps: same job, different load. The first one that does not load a painful area wins.
const ALT = {
  pullup: ['negative', 'tablerow', 'scappull'], negative: ['tablerow', 'scappull'], tablerow: ['scappull', 'yraise'], scappull: ['yraise'],
  pushup: ['pushplus', 'pike'], pike: ['pushup', 'pushplus'], pushplus: ['extrot', 'yraise'],
  split: ['bridge', 'sideleg', 'squat'], squat: ['bridge', 'sideleg'], bridge: ['sideleg', 'deadbug'], sideleg: ['bridge', 'deadbug'],
  deadbug: ['birddog', 'curlup', 'sideplank'], birddog: ['deadbug', 'curlup'], curlup: ['deadbug', 'birddog'], sideplank: ['deadbug', 'birddog'],
  calf: ['shortfoot', 'bridge'], shortfoot: ['calf'], yraise: ['extrot', 'pushplus'], extrot: ['yraise'], carry: ['sideplank', 'deadbug'], wristext: ['wristprep'],
};
const TIMED = { balance: 30, sideplank: 30, hang: 20, carry: 40, wristprep: 40, hipflex: 30, march: 60, armcircle: 30 };
const DEF_REPS = { negative: 3, tablerow: 8, scappull: 6, pushplus: 10, pike: 5, extrot: 10, yraise: 12, split: 8, squat: 12, bridge: 12, sideleg: 12, deadbug: 8, birddog: 6, curlup: 5, calf: 12, shortfoot: 8, wristext: 12 };
// Variations used instead of a swap when an exercise is boring but has no good alternative.
const VARIATION = {
  pushup: ['גרסה: 3 שניות ירידה בכל חזרה', 'גרסה: עצירה של שנייה למטה', 'גרסה: ידיים צרות (יהלום רחב)'],
  pullup: ['גרסה: עצירה של שנייה למעלה', 'גרסה: 3 שניות ירידה', 'גרסה: אחיזה הפוכה (chin-up)'],
  split: ['גרסה: 3 שניות ירידה', 'גרסה: עצירה למטה', 'גרסה: רגל אחורית על כיסא נמוך'],
  bridge: ['גרסה: על רגל אחת', 'גרסה: עצירה של 3 שניות למעלה'],
};
function altItem(it, to) {
  const o = { ex: to, sec: it.sec, sets: it.sets, rest: it.rest || 30, swapped: it.ex };
  if (TIMED[to]) { o.secs = TIMED[to]; if (to === 'sideplank' || EX[to].perSide) o.sides = true; }
  else o.reps = tgt(to, DEF_REPS[to] || it.reps || 8);
  return o;
}
const BAR_EX = ['pullup', 'negative', 'hang', 'scappull'];
function pickAlt(ex, blocked, inUse) {
  return (ALT[ex] || []).find(a => EX[a] && !blocked.has(a) && !inUse.has(a) && (hasBar() || !BAR_EX.includes(a)));
}

// ---------- check-in ----------
const CI_ROWS = [
  { k: 'sleep', n: 'שינה', o: [['bad', '☹️ גרועה'], ['ok', '😐 בסדר'], ['good', '😊 טובה']] },
  { k: 'energy', n: 'אנרגיה', o: [['low', '🪫 נמוכה'], ['ok', '🔋 רגילה'], ['high', '⚡ גבוהה']] },
  { k: 'mind', n: 'ראש', o: [['calm', '😌 רגוע'], ['stress', '😣 לחוץ / מבחנים']] },
  { k: 'body', n: 'גוף', o: [['ok', '💚 מרגיש טוב'], ['sore', '🦵 שרירים תפוסים'], ['pain', '🩹 כאב'], ['sick', '🤒 חולה']] },
];
// Defaults are the "normal day" answers, so a normal day costs zero taps. A pain logged in the last
// two days is carried in, because it usually still matters today.
function defaultCI() {
  const ci = { sleep: 'ok', energy: 'ok', mind: 'calm', body: 'ok', pains: [], sick: null };
  const healedAt = a => ((C().injuries || []).filter(x => x.healed && x.area === a).map(x => x.healed).sort().pop() || '');
  const recent = C().pains.filter(p => daysAgo(p.d) <= 2 && p.sev >= 2 && p.d > healedAt(p.area));
  const act = (C().injuries || []).filter(x => !x.healed && !(x.stage >= 5));
  const asPain = x => ({ area: x.area, type: x.type, sev: x.sev, when: x.when, d: x.d, site: x.site, mech: x.mech, label: x.label, side: x.side, stage: x.stage });
  if (act.length) { ci.body = 'pain'; ci.pains = act.map(asPain); ci.carried = true; }
  else if (recent.length) { ci.body = 'pain'; ci.pains = [recent[recent.length - 1]]; ci.carried = true; }
  const t = C().checkins.find(x => x.d === today());
  if (t) {
    Object.assign(ci, JSON.parse(JSON.stringify(t)), { carried: false });
    // v3.59: an injury reported, moved to another rehab stage or healed after today's check-in counts today too
    const healed = (C().injuries || []).filter(x => x.healed === today()).map(injKey);
    ci.pains = (ci.pains || []).filter(p => !healed.includes(injKey(p)) || act.some(x => injKey(x) === injKey(p)))
      .map(p => { const x = act.find(y => injKey(y) === injKey(p)); return x ? Object.assign({}, p, asPain(x)) : p; });
    act.forEach(x => { if (!ci.pains.some(p => injKey(p) === injKey(x))) ci.pains.push(asPain(x)); });
    if (ci.pains.length && ci.body !== 'sick') ci.body = 'pain';
    else if (!ci.pains.length && ci.body === 'pain') ci.body = 'ok';
  }
  return ci;
}
function checkinHtml(ci) {
  return `<div class="ci">${CI_ROWS.map(r => `<div class="cirow"><span class="cin">${r.n}</span><div class="cio">${r.o.map(([v, t]) =>
    `<button class="chip ${ci[r.k] === v ? 'on' : ''}" data-ci="${r.k}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('')}
    ${ci.body === 'pain' && ci.pains.length ? `<p class="small" style="margin:2px 0 0">🩹 ${esc(painName(ci.pains[0]))} · ${PAIN_SEV[ci.pains[0].sev - 1].n}${ci.pains.length > 1 ? ` ועוד ${ci.pains.length - 1}` : ''}${ci.carried ? ((C().injuries || []).some(x => !x.healed) ? ' (פציעה פעילה. החלמת? מסמנים במסך הבית)' : ' (מאתמול, לחץ על "כאב" לעדכון)') : ''}</p>` : ''}
    ${ci.body === 'sick' && ci.sick ? `<p class="small" style="margin:2px 0 0">🤒 ${ci.sick === 'above' ? 'רק מעל הצוואר (נזלת, גרון)' : 'חום / גוף כואב / שיעול / בטן'}</p>` : ''}</div>`;
}
// Readiness load: each point removes volume. Returns the reasons too, for the explanation.
function readiness(ci) {
  const why = [];
  if (ci.sleep === 'bad') why.push('שינה גרועה');
  if (ci.energy === 'low') why.push('אנרגיה נמוכה');
  if (ci.mind === 'stress') why.push('לחץ');
  if (ci.body === 'sore') why.push('שרירים תפוסים');
  let r = why.length;
  if (ci.body === 'sick' && ci.sick === 'above') { r += 2; why.push('צינון'); }
  return { r, why, great: ci.sleep === 'good' && ci.energy === 'high' && ci.body === 'ok' && ci.mind === 'calm' };
}
function blockReason(ci) {
  if (ci.pains.some(p => p.site === 'head')) return { t: 'מכה בראש: אין אימונים עד שאין תסמינים', why: 'חשד לזעזוע מוח: מנוחה מכל ספורט עד שאין כאב ראש, סחרחורת או רגישות לאור, וחזרה רק באישור רופא. כשעובר מסמנים "החלמתי" ומתחילים בהדרגה. היום לא נחשב פספוס.', excuse: true, hard: true };
  if (ci.pains.some(p => p.mech === 'weak')) return { t: 'חולשה פתאומית: היום לא מתאמנים, ונבדקים', why: 'חולשה היא לא כאב אימון רגיל. רופא בהקדם. היום לא נחשב פספוס.', excuse: true, hard: true };
  if (ci.body === 'sick' && ci.sick === 'below') return { t: 'היום לא מתאמנים. חום או תסמינים מתחת לצוואר: מנוחה מלאה', why: 'אימון עם חום מאריך את המחלה ומסוכן ללב ("בדיקת הצוואר", ACSM). היום לא נחשב פספוס.', excuse: true };
  const red = ci.pains.find(p => painRed(p) && !(p.stage >= 3));
  if (red) return {
    t: area(red.area).k === 'chest' ? 'כאב בחזה: לא מתאמנים, ופונים לרופא' : `${area(red.area).n}: ${red.when === 'night' ? 'כאב גם במנוחה ובלילה' : (PAIN_TYPES.find(x => x.k === red.type) || {}).n}`,
    why: area(red.area).k === 'chest' ? 'כאב בחזה צריך בדיקה לפני כל מאמץ. אם יש גם קוצר נשימה או סחרחורת: מיד לרופא.' : 'זה סימן אדום, לא כאב רגיל של אימון. היום מנוחה, ואם זה לא עובר תוך 2-3 ימים: רופא או פיזיותרפיסט. היום לא נחשב פספוס.', excuse: true
  };
  return null;
}

// ---------- adapting a strength session ----------
function adaptStrength(items, ci, kind) {
  const c = C(), ch = [];
  let out = items.map(x => Object.assign({}, x));
  const isMain = x => x.sec === 'עיקרי' || x.sec === '5 דקות';
  // persistent swaps from feedback (pain or boredom), until their end date
  Object.entries(c.swaps).forEach(([ex, s]) => { if (s.until && s.until < today()) delete c.swaps[ex]; });
  const inUse = new Set(out.map(x => x.ex));
  out = out.map(x => {
    const s = c.swaps[x.ex];
    if (!s) return x;
    if (s.to && EX[s.to] && !inUse.has(s.to)) { inUse.add(s.to); ch.push({ t: `${EX[x.ex].name} ← ${EX[s.to].name}`, why: s.why }); return altItem(x, s.to); }
    if (s.variation) return Object.assign(x, { note: [s.variation, x.note].filter(Boolean).join(' · ') });
    return x;
  });
  // today's pain: remove or swap what loads the area
  if (ci && ci.body === 'pain') ci.pains.forEach(p => {
    if (p.stage >= 3) {
      const a = area(p.area), set = new Set(a.ex), s = p.stage;
      // strengthening stage: no jumps, sprints or full Nordics for the area yet (they come back in stage 4)
      if (s === 3) out = out.filter(x => !(set.has(x.ex) && PLYO.includes(x.ex)));
      out.forEach(x => { if (set.has(x.ex)) { if (s === 3 && isMain(x)) x.sets = Math.max(1, x.sets - 1); x.amrap = false; x.note = [`${a.n} בשיקום (שלב ${s}): עד 3 מתוך 10 ולא מחמיר`, x.note].filter(Boolean).join(' · '); } });
      ch.push({ t: `${a.n}: שלב ${s} בשיקום, התרגילים של האזור חוזרים`, why: s === 3 ? 'בשלב החיזוק האזור כבר עובד: סט אחד פחות בתרגילים שלו, בלי סט אחרון עד הסוף, ובלי קפיצות וספרינטים עד שלב 4.' : 'בשלב החזרה למגרש כמעט הכול חוזר, כולל קפיצות. רק בלי סט אחרון עד הסוף.' });
      return;
    }
    const a = area(p.area), blocked = new Set(a.ex);
    // One side hurt: single-leg exercises stay for the healthy leg (cross-education keeps some strength in the injured one; Manca 2017).
    const oneSide = p.side === 'R' || p.side === 'L';
    if (oneSide) {
      const good = p.side === 'R' ? 'שמאל' : 'ימין', uni = a.leg ? UNI_LEG : UNI_ARM, limb = a.leg ? 'רגל' : 'יד';
      uni.forEach(e => blocked.delete(e));
      out.forEach(x => { if (uni.includes(x.ex) && a.ex.includes(x.ex)) { x.sides = false; x.note = [`רק ${limb} ${good} (הבריאה)`, x.note].filter(Boolean).join(' · '); } });
      if (out.some(x => uni.includes(x.ex) && a.ex.includes(x.ex))) ch.push({ t: `${a.n}: תרגילים של צד אחד רק עם ${limb} ${good}`, why: `אימון ה${limb} הבריאה שומר חלק מהכוח גם בצד הפצוע (cross-education, Manca 2017).` });
    }
    if (p.sev === 1 && (p.type === 'dull' || p.type === 'sore')) {
      out.forEach(x => { if (blocked.has(x.ex)) x.note = ['כאב קל באזור: עד 3 מתוך 10 ולא מחמיר? ממשיכים. מחמיר? עוצרים את התרגיל.', x.note].filter(Boolean).join(' · '); });
      ch.push({ t: `${a.n}: ממשיכים בזהירות`, why: 'כאב קל ועמום שלא מחמיר במהלך האימון ועובר עד מחר הוא בסדר (מודל הרמזור).' });
      return;
    }
    const used = new Set(out.map(x => x.ex)), removed = [], swapped = [];
    out = out.map(x => {
      if (!blocked.has(x.ex)) return x;
      const to = p.sev < 3 ? pickAlt(x.ex, blocked, used) : null;
      if (to) { used.add(to); swapped.push(`${EX[x.ex].name} ← ${EX[to].name}`); return altItem(x, to); }
      removed.push(EX[x.ex].name); return null;
    }).filter(Boolean);
    if (swapped.length || removed.length) ch.push({
      t: `${a.n}: ${[swapped.join(', '), removed.length ? 'בלי ' + removed.join(', ') : ''].filter(Boolean).join(' · ')}`,
      why: p.sev === 3 ? 'כאב חזק: האזור הזה נח היום לגמרי. מאמנים רק את מה שלא כואב.' : 'כאב בינוני או חד: לא מעמיסים על האזור הזה היום, ומחליפים בתרגיל שלא נוגע בו.'
    });
  });
  // balance work after an ankle or knee sprain: from day 3 to 6 weeks after, even after "healed" (Hupperets 2009)
  const sp = injuries().filter(x => x.mech === 'sprain' && (x.area === 'ankle' || x.area === 'knee' || x.area === 'foot') && daysAgo(x.d) >= 3 && daysAgo(x.d) < 42);
  if (sp.length && kind !== 'mini' && !out.some(x => x.ex === 'balance')) {
    const sd = sp[0].side === 'R' || sp[0].side === 'L';
    const bal = Object.assign({ ex: 'balance', sec: 'עיקרי', secs: 30, sets: 3, sides: !sd, rest: 15 }, sd ? { note: `על רגל ${sp[0].side === 'R' ? 'ימין' : 'שמאל'} (שנפגעה)` } : {});
    const cd = out.findIndex(x => x.sec === 'שחרור'); out.splice(cd < 0 ? out.length : cd, 0, bal);
    ch.push({ t: 'נוסף: עמידה על רגל אחת', why: `אחרי נקע, 6 שבועות של שיווי משקל מורידים נקע חוזר בכמעט חצי. עוד ${Math.ceil((42 - daysAgo(sp[0].d)) / 7)} שבועות.` });
  }
  if (!out.some(isMain)) out.push({ ex: 'deadbug', sec: 'עיקרי', reps: 6, sets: 2, rest: 30 }, { ex: 'hipflex', sec: 'שחרור', secs: 30, sets: 1, sides: true, rest: 5 });
  ch.push(...rehabAddOns(out, kind));
  { const r = fbAdaptStrength(out, kind); out = r.out; ch.push(...r.ch); }
  if (kind === 'mini') return { items: out, ch };
  // v3.70: you asked for harder: one more set on the main work (up to 5), until boostUntil
  if (kind === 'strength' && c.boostUntil && c.boostUntil >= today()) {
    out.forEach(x => { if (isMain(x) && x.sets && !x.kg && x.ex !== 'nordic' && x.ex !== 'broadjump') x.sets = Math.min(5, x.sets + 1); });
    ch.push({ t: 'סט נוסף בכל תרגיל עיקרי', why: `ביקשת אימון קשה יותר. עד ${c.boostUntil.split('-').reverse().slice(0, 2).join('/')}. אפשר לבטל מהבית.` });
  }
  // v3.74: strength yesterday too (an extra workout instead of the anchor). Pull-ups and push-ups are in both A and B,
  // so the same muscles would work two days in a row at full load. Keep the workout (the habit and the weekly volume
  // matter most: Schoenfeld 2016/2019), but one set less there and no near-max set: a muscle needs ~48 h to recover
  // from hard sets close to failure (Morán-Navarro 2017).
  const yk = dk(addDays(new Date(), -1));
  if (kind === 'strength' && S.sessions.some(s => s.date === yk && s.type === 'strength')) {
    let hit = false;
    out.forEach(x => { if (['pullup', 'pushup', 'negative', 'tablerow', 'dips', 'wpullup', 'wdips'].includes(x.ex) && x.sets) { x.sets = Math.max(1, x.sets - 1); x.amrap = false; hit = true; } });
    if (hit) ch.push({ t: 'כוח גם אתמול: מתח ושכיבות עם סט אחד פחות', why: 'אותם שרירים עבדו אתמול, וצריכים כ-48 שעות להתאושש מסטים קשים. שאר האימון כרגיל, כי היום הוא יום אחר (A/B).' });
  }
  // v3.85: a max test yesterday = one set less on the main lifts (max efforts need ~48 h; McLester 2003)
  if (kind === 'strength' && S.sessions.some(s => s.date === yk && s.type === 'test') && !S.sessions.some(s => s.date === yk && s.type === 'strength')) {
    let hit = false;
    out.forEach(x => { if (['pullup', 'pushup', 'negative'].includes(x.ex) && x.sets > 1) { x.sets--; x.amrap = false; hit = true; } });
    if (hit) ch.push({ t: 'מבדק אתמול: מתח ושכיבות עם סט אחד פחות', why: 'מבדק הוא מאמץ מקסימלי. השרירים צריכים כ-48 שעות להתאושש ממנו (McLester 2003).' });
  }
  // v3.86: PAR-Q "yes" without a doctor's OK = no max efforts (Warburton 2011)
  if (kind === 'strength' && S.parq && S.parq.yes && !S.parq.ok && out.some(x => x.amrap)) { out.forEach(x => { x.amrap = false; }); ch.push({ t: 'בלי סט מקסימלי עד אישור רופא', why: 'ענית "כן" בשאלון הבריאות. אחרי בדיקה אצל רופא מסמנים בהגדרות "רופא אישר".' }); }
  // v3.84: graded return after a head injury (concussion consensus, Patricios 2023: step by step, no max efforts)
  { const hd = injuries().find(x => x.healed && (x.site === 'head' || x.area === 'head') && daysAgo(x.healed) < 6);
    if (hd && kind === 'strength') { out.forEach(x => { if (isMain(x) && x.sets) { x.sets = Math.max(1, x.sets - 1); x.amrap = false; } }); out = out.filter(x => !['broadjump', 'nordic', 'bearcrawl'].includes(x.ex)); ch.push({ t: 'חזרה אחרי מכה בראש: בלי מאמץ מקסימלי', why: 'חוזרים בשלבים: כל שלב לפחות 24 שעות בלי תסמינים (Patricios 2023). כאב ראש או סחרחורת חוזרים? עוצרים וחוזרים שלב.' }); } }
  // v3.83: back after 3+ weeks without strength: targets ~15% lower for this workout (strength fades after weeks off)
  { const lastS = S.sessions.filter(s => s.type === 'strength').map(s => s.date).sort().pop();
    if (kind === 'strength' && lastS && daysAgo(lastS) >= 21) {
      out.forEach(x => { if (isMain(x) && x.reps && x.reps > 2 && !x.kg) x.reps = Math.max(1, Math.round(x.reps * 0.85)); });
      ch.push({ t: `${daysAgo(lastS)} ימים בלי כוח: יעדים נמוכים ב-15%`, why: 'אחרי כמה שבועות בלי אימון הכוח יורד קצת, וחוזר מהר. מתחילים מעט מתחת ובונים שוב (Mujika & Padilla 2000).' });
    } }
  // v3.81: pulling well behind pushing in the last 7 days = one more pulling set today (balanced shoulders; Cools 2007)
  if (kind === 'strength' && typeof weekSets === 'function') {
    const w = weekSets(), pl = w['גב (משיכה)'], ps = w['חזה וכתפיים (דחיפה)'];
    const px = out.find(x => ['pullup', 'negative', 'tablerow'].includes(x.ex) && x.sets);
    if (px && ps >= 6 && pl < ps * 0.7) { px.sets = Math.min(5, px.sets + 1); ch.push({ t: `${EX[px.ex].name}: סט נוסף`, why: `השבוע: ${pl} סטים של משיכה מול ${ps} של דחיפה. איזון בין משיכה לדחיפה שומר על הכתפיים (Cools 2007).` }); }
  }
  { const hr = new Date().getHours();
    if (kind === 'strength' && hr >= 21) ch.push({ t: 'אימון מאוחר', why: 'אימון קשה פחות משעה לפני השינה עלול לעכב הירדמות (Stutz 2019). בסוף: מקלחת ו-5 דקות רגועות לפני המיטה.' });
    if (kind === 'strength' && hr < 7) ch.push({ t: 'בוקר מוקדם: חימום ארוך יותר', why: 'בבוקר הגוף קר והכוח נמוך יותר (Chtourou 2012). עוד 2-3 דקות של חימום עוזרות לסטים הראשונים.' }); }
  // v3.80: low energy today: one line about eating (ACSM 2016 nutrition stand: carbs 1-4 h before training)
  if (ci && ci.energy === 'low' && kind === 'strength') ch.push({ t: 'אנרגיה נמוכה: משהו קטן לאכול', why: 'בננה, פרוסה עם משהו או תמר, שעה-שעתיים לפני האימון, נותנים דלק לשרירים (ACSM 2016). אכלת מעט היום? זה כנראה הסיבה.' });
  // v3.78: taper before the gibush: about half the sets, same reps; the last 2 days only a short session
  if (kind === 'strength' && typeof taperOn === 'function' && taperOn()) {
    const n = gibDays();
    out.forEach(x => { if (isMain(x) && x.sets) { x.sets = n <= 2 ? 1 : Math.max(1, Math.round(x.sets * 0.6)); x.amrap = false; } });
    ch.push({ t: `טייפרינג: ${n} ימים לגיבוש`, why: 'מורידים את כמות הסטים בכ-40%, ושומרים על אותן חזרות. ככה העייפות יורדת והכוח נשאר (Bosquet 2007).' });
  }
  // v3.77: sick below the neck in the last 10 days, and now not: one set less, no near-max set for the first week back
  if (kind === 'strength' && afterIllness()) {
    out.forEach(x => { if (isMain(x) && x.sets) { x.sets = Math.max(1, x.sets - 1); x.amrap = false; } });
    ch.push({ t: 'חזרה אחרי מחלה: סט אחד פחות', why: 'אחרי חום או מחלה מתחת לצוואר חוזרים בהדרגה, כי הלב והגוף עוד מתאוששים (Hull 2022, BJSM). מרגיש עייפות לא רגילה או דופק גבוה? עוצרים.' });
  }
  // v3.76: a long run, a march or a time trial yesterday: the leg exercises one set less today (Doma 2017:
  // strength after hard endurance work is lower for about a day, and the legs need it to recover)
  {
    const yr = S.sessions.filter(s => s.date === yk && s.type === 'run' && ['long', 'ruck', 'tt'].includes(s.runType));
    const legs = ['split', 'bridge', 'slrdl', 'nordic', 'calf', 'broadjump', 'sideleg', 'stepdown', 'slbridge'];
    if (kind === 'strength' && yr.length && out.some(x => legs.includes(x.ex))) {
      out.forEach(x => { if (legs.includes(x.ex) && x.sets) x.sets = Math.max(1, x.sets - 1); });
      ch.push({ t: 'רגליים: סט אחד פחות', why: `אתמול היה ${{ long: 'ריצה ארוכה', ruck: 'מסע', tt: 'מבחן ריצה' }[yr[0].runType]}. הכוח ברגליים נמוך יותר בערך יום אחרי מאמץ סיבולת קשה (Doma 2017).` });
    }
  }
  // v3.76: bad sleep again and again: one line about it (sleep extension improved athletes' speed and accuracy, Mah 2011)
  {
    const last3 = C().checkins.filter(x => daysAgo(x.d) <= 3);
    if (kind === 'strength' && last3.filter(x => x.sleep === 'bad').length >= 2) ch.push({ t: 'שינה גרועה כמה לילות', why: 'שינה קצרה פוגעת בכוח ובהתאוששות. ספורטאים שהאריכו את השינה רצו מהר יותר (Mah 2011). הלילה: מסך כבוי חצי שעה לפני, ושעה קבועה.' });
  }
  // short mode (no time / exams): keep the main work, trim the rest
  const shortOn = c.shortUntil && c.shortUntil >= today();
  if (shortOn) {
    let w = 0;
    let pv = 0;
    out = out.filter(x => x.sec === 'חימום' ? w++ < 2 : x.sec.startsWith('מניעת פציעות') ? pv++ < 2 : x.sec !== 'ליבה (McGill)' || x.ex === 'curlup');
    out.forEach(x => { if (isMain(x)) x.sets = Math.min(x.sets, 2); });
    ch.push({ t: 'גרסה קצרה: עיקר האימון בלבד, עד 2 סטים', why: `${c.shortWhy || 'תקופה עמוסה'}. אימון קצר שומר על הכוח לאורך שבועות (Spiering 2021). עד ${c.shortUntil.split('-').reverse().slice(0, 2).join('/')}.` });
  }
  // return after an injury: the area's exercises at half the sets in week 1, one set less in week 2, no all-out sets
  returning().forEach(x => {
    const wk1 = daysAgo(x.healed) < 7, a = area(x.area), set = new Set(a.ex);
    const sideK = x.side === 'R' ? 'צד ימין' : x.side === 'L' ? 'צד שמאל' : null;
    let hit = false;
    out.forEach(it => {
      if (!set.has(it.ex) || !it.sets) return;
      hit = true; it.amrap = false;
      // v3.71: a one-side exercise and a one-side injury: only the injured side is lighter
      if (sideK && it.reps && (it.sides || EX[it.ex].perSide)) {
        it.weak = sideK; it.weakReps = Math.max(1, Math.round(it.reps * (wk1 ? 0.5 : 0.75)));
        it.note = [`${sideK === 'צד ימין' ? 'ימין' : 'שמאל'} (הצד שנפצע): ${it.weakReps} חזרות. הצד השני: ${it.reps}.`, it.note].filter(Boolean).join(' · ');
      } else it.sets = wk1 ? Math.max(1, Math.ceil(it.sets / 2)) : Math.max(1, it.sets - 1);
    });
    if (hit) ch.push({ t: `${a.n}: חזרה הדרגתית (שבוע ${wk1 ? 1 : 2} מתוך 2)`, why: 'אחרי פציעה העומס חוזר בהדרגה: חצי מהסטים בשבוע הראשון, סט אחד פחות בשני. כאב חוזר? מדווחים שוב.' });
  });
  // deload: a lighter week after a slump or plateau
  if (c.deloadUntil && c.deloadUntil >= today()) {
    out.forEach(x => { if (isMain(x)) x.sets = Math.max(1, x.sets - 1); });
    ch.push({ t: 'שבוע קל: סט אחד פחות בכל תרגיל', why: c.deloadWhy || 'עייפות מצטברת. שבוע קל מחזיר את הביצועים ואז ממשיכים לעלות (Bell 2023).' });
  }
  // readiness
  const rd = readiness(ci || {});
  if (rd.r >= 3) {
    out = out.filter(x => x.sec !== 'ליבה (McGill)');
    out.forEach(x => { if (isMain(x)) x.sets = 1; });
    ch.push({ t: 'מינימום: סט אחד לכל תרגיל', why: `${rd.why.join(' + ')}. היום המטרה היא לשמור על ההרגל, לא לשבור שיא. גם מינון קטן שומר על הכוח.` });
  } else if (rd.r === 2) {
    out.forEach(x => { if (isMain(x)) x.sets = Math.max(1, x.sets - 1); });
    ch.push({ t: 'סט אחד פחות בכל תרגיל', why: `${rd.why.join(' + ')}. פחות סטים באותה איכות עדיף על הרבה סטים גרועים (Greig 2020).` });
  } else if (rd.r === 1) {
    out.forEach(x => { if (isMain(x) && !['pullup', 'pushup', 'negative', 'tablerow'].includes(x.ex)) x.sets = Math.max(1, x.sets - 1); });
    ch.push({ t: 'פחות סטים בתרגילי העזר. מתח ושכיבות כרגיל', why: `${rd.why[0]}. ${rd.why[0] === 'שינה גרועה' ? 'חוסר שינה פוגע בעיקר בכמה סטים טובים אפשר לעשות (Knowles 2018).' : rd.why[0] === 'לחץ' ? 'לחץ מאט את ההתאוששות של השרירים (Stults-Kolehmainen 2014).' : rd.why[0] === 'שרירים תפוסים' ? 'מותר להתאמן עם שרירים תפוסים, רק בעומס נמוך יותר. תנועה קלה אפילו מורידה את הכאב לזמן קצר (Zainuddin 2006).' : 'שומרים על העיקר ומורידים את השאר.'}` });
  }
  // the all-out last set only on a normal-or-better day
  if (rd.r >= 2 || (c.deloadUntil && c.deloadUntil >= today()) || (ci && (ci.body === 'pain' || ci.body === 'sick'))) out.forEach(x => { x.amrap = false; });
  if (rd.r < 3 && rd.great) {
    const helped = topHelped();
    ch.push({ t: 'יום טוב: אם הסט האחרון קל, הוסף חזרה', why: `שינה טובה ואנרגיה גבוהה: יום טוב לנסות יותר.${helped ? ` בעבר מה שעזר לך: ${helped}.` : ''}` });
  }
  return { items: out, ch, noProg: rd.r >= 2 };
}
function topHelped() {
  const cnt = {};
  C().helped.forEach(h => { cnt[h.v] = (cnt[h.v] || 0) + 1; });
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 1 ? HELP_OPTS.find(o => o[0] === top[0])[1] : '';
}

// v3.77: was sick below the neck (fever, chest) in the last 10 days, and today is not
function afterIllness() {
  const t = C().checkins.find(x => x.d === today());
  if (t && t.body === 'sick') return false;
  return C().checkins.some(x => x.body === 'sick' && x.sick === 'below' && daysAgo(x.d) >= 1 && daysAgo(x.d) <= 10);
}
// ---------- adapting a run ----------
function adaptRun(rb, ci) {
  const ch = [];
  if (!rb || !rb.phases) return { rb, ch };
  const o = Object.assign({}, rb, { phases: rb.phases.map(p => Object.assign({}, p)) });
  const legPain = (ci.pains || []).filter(p => area(p.area).leg && !(p.stage >= 3));
  const staged = (ci.pains || []).filter(p => area(p.area).leg && p.stage >= 3);
  if (rb.type === 'ruck' && (ci.pains || []).length) {
    o.phases.forEach(p => { if (p.n && p.n.startsWith('מסע')) p.n = 'הליכה מהירה בלי תיק'; });
    ch.push({ t: 'מסע בלי תיק היום', why: 'יש כאב: הליכה כן, משקל על הגוף לא, עד שזה עובר.' });
  }
  const back = returning().filter(x => area(x.area).leg);
  if (back.length) {
    const wk1 = back.some(x => daysAgo(x.healed) < 7), f = wk1 ? 0.6 : 0.8;
    o.phases.forEach(p => { if (p.k === 'run' && p.s) p.s = Math.round(p.s * f / 30) * 30; if (wk1 && p.k === 'fast') { Object.assign(p, { k: 'run', s: p.s || 90, n: 'ריצה קלה (במקום מהיר)' }); delete p.m; } });
    o.noTT = true; o.tt = undefined; o.phases = o.phases.map(p => p.tt ? { k: 'run', s: 600, n: 'ריצה קלה (המבחן נדחה)' } : p);
    ch.push({ t: `חזרה הדרגתית לריצה (שבוע ${wk1 ? 1 : 2} מתוך 2)`, why: `אחרי פציעה ברגל: ${Math.round(f * 100)}% מזמן הריצה${wk1 ? ', בלי קטעים מהירים' : ''}, ובלי מבחנים עד שהשבועיים נגמרים.${wk1 ? ' לפני הריצה הראשונה: 30 דקות הליכה מהירה בלי כאב, ו-10 קפיצות קטנות על הרגל שנפצעה בלי כאב (Warden 2014). כואב? עוד כמה ימים של הליכה.' : ''}` });
  }
  if (staged.length) {
    const s = Math.min(...staged.map(p => p.stage)), f = s === 3 ? 0.5 : 0.8;
    o.phases.forEach(p => { if (p.k === 'run' && p.s) p.s = Math.max(60, Math.round(p.s * f / 30) * 30); if (s === 3 && p.k === 'fast') { Object.assign(p, { k: 'run', s: p.s || 90, n: 'ריצה קלה (במקום מהיר)' }); delete p.m; } });
    o.noTT = true; o.tt = undefined; o.phases = o.phases.map(p => p.tt ? { k: 'run', s: 600, n: 'ריצה קלה (המבחן נדחה)' } : p);
    ch.push({ t: s === 3 ? 'שיקום שלב 3: חצי ריצה, רק קלה' : 'שיקום שלב 4: 80% מהריצה, קטעים מהירים מותרים', why: s === 3 ? 'בשלב החיזוק בודקים שריצה קלה לא מעוררת כאב. עד 3 מתוך 10 ולא מחמיר למחרת: ממשיכים. בלי מבחנים עד סוף השיקום.' : 'בשלב החזרה למגרש מוסיפים מהירות בהדרגה (Taberner 2019). בלי מבחנים עד סוף השיקום.' });
  }
  fbAdaptRun(o, ch);
  const worst = legPain.reduce((m, p) => Math.max(m, p.sev), 0);
  if (worst >= 3) return { rb: o, ch: [{ t: 'כאב חזק ברגל: לא רצים היום', why: 'ריצה היא אלפי נחיתות על הרגל. היום עדיף אימון כוח לפלג גוף עליון או מנוחה.' }], block: true };
  const rd = readiness(ci);
  const fresh = legPain.filter(p => freshInj(p));
  const bone = legPain.filter(p => boneRisk(p));
  // v3.59: rehab stages 1-2 come before running (each leg track's stage 3 test is "15 minutes of easy running"), whatever the severity
  const early = legPain.filter(p => p.stage && p.stage <= 2 && rehabTrack(p));
  const toWalk = worst === 2 || legPain.some(p => p.type === 'sharp') || fresh.length > 0 || bone.length > 0 || early.length > 0;
  if (early.length && !fresh.length && !bone.length) ch.push({ t: `שיקום שלב ${Math.min(...early.map(p => p.stage))}: עוד לא רצים`, why: 'ריצה חוזרת בשלב 3 (חיזוק), אחרי שהליכה מהירה לא כואבת. עד אז הליכה מהירה, ותרגילי השיקום בנפרד.' });
  if (bone.length) ch.push({ t: 'חשד לשבר מאמץ: בלי ריצה עד שנבדקים', why: 'כאב בנקודה על העצם מעומס ריצה יכול להיות שבר מאמץ, גם כשהוא חלש. ממשיכים לרוץ עליו והוא מחמיר. הליכה שלא כואבת כן, ורופא בהקדם.' });
  if (fresh.length) ch.push({ t: 'פציעה טרייה ברגל: שבוע בלי ריצה', why: 'בשבוע הראשון אחרי נקע, קרע, נפילה או נפיחות הרקמה עוד מחלימה. הליכה כן, ריצה לא. אחרי שבוע, אם הולכים בלי כאב, חוזרים לריצה קלה.' });
  if (toWalk) {
    // the drills and prevention exercises of the warm-up load the injured leg too: out
    o.phases = o.phases.filter(p => !p.pre && !/^חימום דינמי/.test(p.n || '')).map(p => p.k === 'walk' ? p : { k: 'walk', s: Math.round((p.s || (p.m ? p.m / 2.8 : 300)) * 0.8), n: 'הליכה מהירה במקום ריצה' });
    o.noTT = true; o.tt = undefined; o.walkOnly = true; // v4.08: home shows it as a walk, not as the run plan level
    ch.push({ t: 'הליכה מהירה במקום ריצה', why: `כאב ב${legPain.map(p => area(p.area).n).join(', ')}: פחות מכות על הרגל, אותה שגרה. כשהכאב יורד, חוזרים בהדרגה (Gabbett 2016).` });
  } else if (legPain.length) {
    ch.push({ t: 'ריצה קלה בלבד, עוצרים אם הכאב עולה', why: 'כאב קל ועמום עד 3 מתוך 10 שלא מחמיר במהלך הריצה זה בסדר (מודל הרמזור).' });
    o.phases.forEach(p => { if (p.k === 'fast') Object.assign(p, { k: 'run', n: 'ריצה קלה (במקום מהיר)' }); delete p.m; });
  }
  if (!toWalk && rb.type === 'tt' && rd.r >= 1) {
    o.phases = o.phases.map(p => p.tt ? { k: 'run', s: 600, n: 'ריצה קלה (המבחן נדחה)' } : p); o.noTT = true; o.tt = undefined;
    ch.push({ t: 'המבחן נדחה: ריצה קלה במקום', why: `${rd.why.join(' + ')}: מבחן היום לא ישקף את הכושר האמיתי שלך. נעשה אותו ביום רענן.` });
  } else if (!toWalk && rd.r >= 2) {
    const hadFast = o.phases.some(p => p.k === 'fast');
    o.phases.forEach(p => { if (p.k === 'fast') { Object.assign(p, { k: 'run', n: 'ריצה קלה (במקום מהיר)' }); delete p.m; } if (p.k === 'run' && p.s > 600) p.s = Math.round(p.s * 0.7); });
    // walk-run plans have only short pieces: drop about 30% of the repeats instead (warm-up and cool-down stay)
    if (o.phases.length > 4 && !o.phases.some(p => p.k === 'run' && p.s > 420)) {
      const mid = o.phases.slice(1, -1);
      let keep = mid.slice(0, Math.max(1, Math.round(mid.length * 0.7)));
      if (keep.length > 1 && keep[keep.length - 1].k === 'walk') keep = keep.slice(0, -1);
      const runs = keep.filter(p => p.k === 'run').length;
      keep.forEach(p => { if (p.of) p.of = runs; });
      o.phases = [o.phases[0], ...keep, o.phases[o.phases.length - 1]];
    }
    ch.push({ t: hadFast ? 'בלי קטעים מהירים, וקצר ב-30%' : 'ריצה קצרה ב-30%', why: `${rd.why.join(' + ')}: עייפות פוגעת בעיקר באימונים עצימים (Fullagar 2015). ריצה קלה שומרת על הבסיס.` });
  } else if (rd.r === 1) {
    ch.push({ t: 'אותה ריצה, אבל אם הקצב כבד, מאטים', why: `${rd.why[0]}. הקצב היום יכול להיות איטי מהרגיל, וזה בסדר.` });
  }
  if (S.parq && S.parq.yes && !S.parq.ok && !toWalk && o.phases.some(p => p.k === 'fast')) { o.phases.forEach(p => { if (p.k === 'fast') { Object.assign(p, { k: 'run', n: 'ריצה קלה' }); delete p.m; delete p.tt; } }); ch.push({ t: 'ריצה קלה בלבד עד אישור רופא', why: 'ענית "כן" בשאלון הבריאות. אחרי בדיקה מסמנים בהגדרות "רופא אישר".' }); }
  { const hd = injuries().find(x => x.healed && (x.site === 'head' || x.area === 'head') && daysAgo(x.healed) < 6);
    if (hd && !toWalk) { o.phases.forEach(p => { if (p.k === 'fast') { Object.assign(p, { k: 'run', n: 'ריצה קלה' }); delete p.m; } }); ch.push({ t: 'חזרה אחרי מכה בראש: ריצה קלה בלבד', why: 'שבוע ראשון בלי קטעים מהירים. תסמינים חוזרים? עוצרים (Patricios 2023).' }); } }
  if (typeof taperOn === 'function' && taperOn() && !toWalk) {
    const n = gibDays();
    o.phases.forEach(p => { if (p.k === 'run' && p.s > 300) p.s = Math.round(p.s * (n <= 2 ? 0.4 : 0.6) / 30) * 30; });
    if (n <= 2) o.phases = o.phases.filter((p, i, a) => p.k !== 'fast' || a.slice(0, i).filter(q => q.k === 'fast').length < 2);
    ch.push({ t: `טייפרינג: ריצה קצרה יותר (${n} ימים לגיבוש)`, why: 'פחות נפח, אותה מהירות בקטעים. רגליים רעננות ביום הגיבוש (Bosquet 2007).' });
  }
  if (afterIllness() && !toWalk) {
    o.phases.forEach(p => { if (p.k === 'fast') { Object.assign(p, { k: 'run', n: 'ריצה קלה' }); delete p.m; } if (p.k === 'run' && p.s > 600) p.s = Math.round(p.s * 0.7 / 30) * 30; });
    ch.push({ t: 'חזרה אחרי מחלה: ריצה קלה וקצרה יותר', why: 'אחרי מחלה עם חום, השבוע הראשון קל: בלי קטעים מהירים (Hull 2022).' });
  }
  if (ci.body === 'sick' && ci.sick === 'above' && !toWalk) {
    o.phases.forEach(p => { if (p.k === 'fast') { Object.assign(p, { k: 'run', n: 'ריצה קלה' }); delete p.m; } });
  }
  return { rb: o, ch, noProg: rd.r >= 2 || toWalk };
}

// ---------- pain picker ----------
// painPicker() lives in injuries.js.
function recordPain(p, ex, d) {
  const c = C(), rec = Object.assign({}, p, { d: d || today(), ex: ex || null });
  c.pains.push(rec);
  const a = area(p.area), ch = [];
  // v3.59: an acute pain, or a point pain on a bone from running, is an injury wherever it was reported
  // (after a run, in exercise feedback, mid-run). Before, only two of the five ways saved it, so the next run was not adapted.
  if (!NOT_INJURY(p) && (isAcute(p) || boneRisk(p))) {
    const again = addInjury(p, d || today());
    ch.push({ t: `${again ? 'עודכנה הפציעה' : 'נרשם כפציעה'}: ${a.n}`, why: 'האימונים והריצות מותאמים עד שתסמן "החלמתי" בבית.' });
  }
  const again = c.pains.filter(x => x.area === p.area && daysAgo(x.d) <= 21).length;
  if (ex) {
    const used = new Set(), to = pickAlt(ex, new Set(a.ex), used);
    const until = plusDays(again >= 2 ? 28 : 7);
    if (to) { c.swaps[ex] = { to, why: `כאב ב${a.n} ב${EX[ex].name}. מוחלף עד ${until.split('-').reverse().slice(0, 2).join('/')}.`, until }; ch.push({ t: `${EX[ex].name} ← ${EX[to].name} (${again >= 2 ? '4 שבועות' : 'שבוע'})`, why: `כאב ב${a.n} בתרגיל הזה. מחליפים בתרגיל שלא מעמיס על האזור, ונחזור בהדרגה.` }); }
  }
  if (again >= 2) {
    if (a.health && S.health && !S.health[a.health]) { S.health[a.health] = true; ch.push({ t: `הופעלה הגנה על ${a.n} בתוכנית`, why: 'כאב חוזר באותו מקום: התוכנית מוסיפה תרגילי חיזוק והערות בטיחות לאזור הזה.' }); }
    ch.push({ t: `${a.n}: כאב בפעם ה-${again} תוך 3 שבועות`, why: 'כאב שחוזר כדאי לבדוק אצל פיזיותרפיסט. בינתיים מתאמנים רק בלי כאב.' });
  }
  return ch;
}

// ---------- per-exercise feedback after a workout ----------
const FB_OPTS = [['easy', 'קל מדי'], ['ok', 'בדיוק'], ['hard', 'קשה מדי'], ['pain', 'כואב'], ['bored', 'משעמם']];
function fbExercises(items) { return [...new Set(items.filter(x => EX[x.ex] && !(W && W.skipped[x.ex])).map(x => x.ex))]; } // v3.71: every exercise, not only the main ones
// v4.18: only what was done: a workout stopped in the middle asked about exercises that never happened
function fbDone(items) { return items.filter(x => W && (W.log[x.ex] || []).some(v => v > 0)); }
function exFeedbackHtml(items) {
  const list = fbExercises(items);
  if (!list.length) return '';
  return `<div class="card fbcard" style="text-align:start"><h3>כל תרגיל: איך היה?</h3><p class="small" style="margin:-4px 0 8px">"בדיוק" כבר מסומן. משנים רק את מה שחריג.</p>
    ${(() => { const row = ex => `<div class="fbrow"><div class="fbn">${esc(EX[ex].name)}</div><div class="cio">${FB_OPTS.map(([v, t]) => `<button class="chip ${v === 'ok' ? 'on' : ''}" data-fb="${ex}" data-v="${v}">${t}</button>`).join('')}</div></div>`;
      // v4.20: warm-up and cool-down rows are folded, so the exercises that shape the plan come first
      const soft = new Set(items.filter(x => /^(חימום|שחרור|מניעה)/.test(x.sec)).map(x => x.ex)), main = list.filter(ex => !soft.has(ex)), rest = list.filter(ex => soft.has(ex));
      return !main.length || rest.length < 2 ? list.map(row).join('') : main.map(row).join('') + `<details class="more"><summary>חימום ושחרור (${rest.length})</summary>${rest.map(row).join('')}</details>`; })()}</div>`;
}
function wireExFeedback(root) {
  W.fb = W.fb || {};
  $$('[data-fb]', root).forEach(b => b.onclick = () => {
    const ex = b.dataset.fb, v = b.dataset.v;
    const set = () => { W.fb[ex] = Object.assign(W.fb[ex] || {}, { v }); $$(`[data-fb="${ex}"]`, root).forEach(x => x.classList.toggle('on', x === b)); };
    if (v === 'pain') {
      const guess = PAIN_AREAS.find(a => a.ex.includes(ex));
      painPicker({ area: guess ? guess.k : null }, p => { set(); W.fb[ex].pain = p; }, null);
    } else set();
  });
}
// Turns the feedback into plan changes. Returns the change lines.
function processExFeedback(fb) {
  const c = C(), ch = [];
  Object.entries(fb || {}).forEach(([ex, f]) => {
    const h = (c.fb[ex] = c.fb[ex] || []);
    h.push({ d: today(), v: f.v });
    if (h.length > 12) h.splice(0, h.length - 12);
    const last = n => h.slice(-n).map(x => x.v);
    const name = EX[ex].name;
    if (f.v === 'easy') {
      delete c.hold[ex];
      if (h.length >= 2 && last(2).every(v => v === 'easy') && !c.fast[ex]) { c.fast[ex] = true; ch.push({ t: `${name}: היעד יעלה ב-2 במקום 1`, why: 'קל מדי פעמיים ברצף: יש לך הרבה חזרות ברזרבה, אז עולים מהר יותר (Helms 2016).' }); }
    } else if (f.v === 'hard') {
      delete c.fast[ex];
      const hard = last(4).filter(v => v === 'hard').length;
      if (hard >= 3 && S.prog[ex] && S.prog[ex].t > 1) {
        const nt = Math.max(1, Math.round(S.prog[ex].t * 0.9)); S.prog[ex] = { t: nt }; c.hold[ex] = plusDays(10);
        ch.push({ t: `${name}: היעד ירד ל-${nt}`, why: 'קשה מדי 3 פעמים: מורידים 10% ובונים שוב בטכניקה נקייה. ככה עוקפים תקיעה.' });
      } else if (h.length >= 2 && last(2).every(v => v === 'hard')) {
        c.hold[ex] = plusDays(10);
        ch.push({ t: `${name}: היעד לא עולה עד שזה ירגיש "בדיוק"`, why: 'קשה מדי פעמיים ברצף: מחזיקים את אותו יעד עד שהגוף מסתגל.' });
      }
    } else if (f.v === 'pain' && f.pain) {
      ch.push(...recordPain(f.pain, ex));
    } else if (f.v === 'bored') {
      if (last(3).filter(v => v === 'bored').length >= 2) {
        const to = pickAlt(ex, new Set(), new Set(W ? W.items.map(x => x.ex) : []));
        if (VARIATION[ex]) {
          const v = VARIATION[ex][(h.length) % VARIATION[ex].length];
          c.swaps[ex] = { variation: v, until: plusDays(21) };
          ch.push({ t: `${name}: ${v}`, why: 'משעמם פעמיים: מגוונים. שינוי גרסה לא פוגע בהתקדמות ויכול להפוך את האימון למהנה יותר (Baz-Valle 2019).' });
        } else if (to) {
          c.swaps[ex] = { to, why: 'גיוון במקום תרגיל משעמם.', until: plusDays(21) };
          ch.push({ t: `${name} ← ${EX[to].name} ל-3 שבועות`, why: 'משעמם פעמיים: מחליפים בתרגיל שעושה עבודה דומה. גיוון לא פוגע בהתקדמות (Baz-Valle 2019).' });
        }
      }
    }
  });
  return ch;
}
// Progression step for an exercise: 2 when it was "too easy" twice, 0 while held.
function progStep(ex) {
  const c = C();
  if (c.hold[ex] && c.hold[ex] >= today()) return 0;
  if (c.deloadUntil && c.deloadUntil >= today()) return 0;
  return c.fast[ex] ? 2 : 1;
}

// ---------- performance patterns (asked right after a strength workout) ----------
function repsOf(s, ex) { return s.log && s.log[ex] ? s.log[ex].reduce((a, b) => a + b, 0) : 0; }
function perfPattern(log) {
  const prev = S.sessions.filter(s => s.type === 'strength' && s.log);
  const res = { drop: [], jump: [] };
  ['pullup', 'pushup', 'negative', 'tablerow', 'split'].forEach(ex => {
    const now = (log[ex] || []).reduce((a, b) => a + b, 0);
    const hist = prev.filter(s => repsOf(s, ex) > 0).slice(-3).map(s => repsOf(s, ex));
    if (!now || hist.length < 2) return;
    const avg = (hist[hist.length - 1] + hist[hist.length - 2]) / 2;
    const lastDropped = hist.length >= 3 && hist[2] < hist[1] * 0.9;
    if (now < avg * 0.85 && lastDropped) res.drop.push(ex);
    else if (now >= avg * 1.2 && now - avg >= 3) res.jump.push(ex);
  });
  return res;
}
const DROP_OPTS = [['sleep', 'ישנתי פחות'], ['stress', 'לחץ / מבחנים'], ['food', 'אכלתי פחות'], ['sick', 'הייתי חולה'], ['pain', 'כאב'], ['load', 'עוד ספורט / עומס'], ['none', 'לא יודע']];
const HELP_OPTS = [['sleep', 'שינה טובה'], ['food', 'אכלתי טוב'], ['rest', 'יותר מנוחה'], ['mood', 'מצב רוח טוב'], ['time', 'שעה אחרת ביום'], ['none', 'לא יודע']];
function askChips(title, sub, opts, onPick) {
  modal(`<h2>${title}</h2><p>${sub}</p><div class="cio wrapit">${opts.map(([v, t]) => `<button class="chip" data-v="${v}">${t}</button>`).join('')}</div>
    <button class="btn ghost mt" id="skipQ">דלג</button>`, m => {
    $$('[data-v]', m).forEach(b => b.onclick = () => { closeModal(); onPick(b.dataset.v); });
    $('#skipQ', m).onclick = () => { closeModal(); onPick(null); };
  });
}
// After a strength workout: maybe one pattern question, maybe the "does it feel easier" question.
// pat comes from perfPattern(log), computed before this session is saved.
function coachAfterStrength(log, pat, done) {
  const c = C(), ch = [];
  // one question per workout at most: a pattern question replaces the "feels easier?" one
  const next = () => done(ch);
  if (pat.drop.length) {
    const names = pat.drop.map(e => EX[e].name).join(', ');
    askChips('משהו השתנה?', `${names}: ירידה בשני אימונים ברצף. מה הכי מתאים?`, DROP_OPTS, v => {
      c.drops.push({ d: today(), ex: pat.drop, v });
      if (v === 'pain') { painPicker({}, p => { ch.push(...recordPain(p, pat.drop[0])); next(); }, next); return; }
      if (v === 'sleep' || v === 'stress' || v === 'sick' || v === 'food') {
        pat.drop.forEach(e => { c.hold[e] = plusDays(7); });
        ch.push({ t: `${names}: היעד קפוא לשבוע`, why: { sleep: 'שינה קצרה פוגעת בביצועים. היעד יחכה עד שהשינה תחזור, ואז ממשיכים.', stress: 'לחץ מאט התאוששות (Stults-Kolehmainen 2014). לא מעלים יעד בשבוע עמוס.', sick: 'אחרי מחלה הכוח חוזר תוך כשבוע. לא מעלים יעד עד אז.', food: 'בלי מספיק אוכל הגוף לא מתאושש. ארוחה עם חלבון אחרי אימון עוזרת.' }[v] });
      } else {
        const why = 'ירידה בשני אימונים ברצף בלי סיבה ברורה היא סימן לעייפות מצטברת. שבוע קל מחזיר את הביצועים (Bell 2023).';
        askChips('לעשות שבוע קל?', why + ' סט אחד פחות בכל תרגיל, ואפשר לבטל מהבית.', [['y', 'כן, שבוע קל'], ['n', 'לא, ממשיכים כרגיל']], a => {
          if (a === 'y') { c.deloadUntil = plusDays(7); c.deloadWhy = why; ch.push({ t: 'השבוע הבא: שבוע קל (סט אחד פחות)', why }); }
          next();
        });
        return;
      }
      next();
    });
  } else if (pat.jump.length) {
    const names = pat.jump.map(e => EX[e].name).join(', ');
    askChips('קפיצה! 🚀', `${names}: הרבה יותר מבפעמים הקודמות. מה עזר?`, HELP_OPTS, v => {
      if (v) c.helped.push({ d: today(), v, ex: pat.jump });
      if (v && v !== 'none') ch.push({ t: `נשמר: ${HELP_OPTS.find(o => o[0] === v)[1]} עוזר לך`, why: 'בימים שבהם זה קורה שוב, האפליקציה תזכיר לך לנסות יותר.' });
      next();
    });
  } else feelQuestion(log, ch, () => done(ch));
}
// Every ~2 weeks: does it feel easier? Numbers then vs now, so progress is felt, not only counted.
function feelQuestion(log, ch, done) {
  const c = C();
  if (c.lastFeel && daysAgo(c.lastFeel) < 14) { done(); return; }
  const prev = S.sessions.filter(s => s.type === 'strength' && s.log && daysAgo(s.date) >= 12 && daysAgo(s.date) <= 24);
  const ex = ['pushup', 'pullup', 'negative', 'tablerow', 'split'].find(e => (log[e] || []).length && prev.some(s => repsOf(s, e)));
  if (!ex) { done(); return; }
  const then = prev.filter(s => repsOf(s, ex)).slice(-1)[0], a = then.log[ex], b = log[ex];
  const fmtSets = arr => arr.join(' + ');
  c.lastFeel = today();
  askChips(`${EX[ex].name}: מרגיש יותר קל?`, `לפני ${daysAgo(then.date)} ימים: <b>${fmtSets(a)}</b> חזרות. היום: <b>${fmtSets(b)}</b>.`,
    [['much', 'הרבה יותר קל'], ['bit', 'קצת'], ['same', 'אותו דבר'], ['harder', 'יותר קשה']], v => {
      if (!v) { done(); return; }
      c.feel.push({ d: today(), ex, v, then: a.reduce((x, y) => x + y, 0), now: b.reduce((x, y) => x + y, 0) });
      const up = b.reduce((x, y) => x + y, 0) > a.reduce((x, y) => x + y, 0);
      if (v === 'harder' && up) ch.push({ t: 'מרגיש קשה, אבל עשית יותר', why: 'זה מרגיש קשה כי היעד עלה. ככה בדיוק נראית התקדמות: אותו מאמץ, יותר חזרות.' });
      else if ((v === 'much' || v === 'bit') && up) ch.push({ t: 'גם מרגיש וגם נמדד: התקדמת', why: `${EX[ex].name}: יותר חזרות והן מרגישות קלות יותר. הגוף הסתגל.` });
      else if (v === 'same' && !up) ch.push({ t: `${EX[ex].name}: אין שינוי בשבועיים`, why: 'אם זה ימשיך, האפליקציה תבדוק למה (שינה, דילוגים, עומס) ותשנה את התוכנית.' });
      done();
    });
}

// ---------- skipped days ----------
const SKIP_OPTS = [['tired', '😴 עייף'], ['time', '⏰ לא היה זמן'], ['motiv', '😑 לא היה חשק'], ['pain', '🩹 כאב'], ['sick', '🤒 חולה'], ['forgot', '🤷 שכחתי'], ['exams', '📚 מבחנים / לימודים'], ['social', '👥 אירוע / חברים / משפחה'], ['weather', '🌧️ מזג אוויר'], ['other', '💬 אחר']];
function missedDay() {
  if (!S.onboarded || !S.profile.start) return null;
  const c = C();
  const d = addDays(new Date(), -1), k = dk(d);
  if (k < S.profile.start || !isSched(d) || didOn(k) || (S.anchors || []).includes(k) || excused(k) || injuredOn(k) || c.skips.some(s => s.d === k)) return null;
  return { d, k };
}
function askSkipReason() {
  const m = missedDay(), c = C();
  if (!m || c.askedSkip === today() || $('#ov') || modalEl) return;
  c.askedSkip = today(); save();
  const when = daysAgo(m.k) === 1 ? 'אתמול' : `ביום ${DAYNAMES[m.d.getDay()]}`;
  modal(`<h2>מה קרה ${when}?</h2><p>היה יום ${TYPE_NAME[schedFor(m.d)[m.d.getDay()]]}. התשובה עוזרת להתאים את התוכנית אליך. פספוס קורה לכולם: מי שמתייחס לעצמו בסלחנות חוזר מהר יותר מאשר מי שמאשים את עצמו (Sirois 2015).</p>
    <div class="cio wrapit">${SKIP_OPTS.map(([v, t]) => `<button class="chip" data-v="${v}">${t}</button>`).join('')}</div>
    <button class="btn ghost mt" id="did">בעצם התאמנתי: לרשום</button><button class="btn ghost" id="sk">דלג</button>`, md => {
    $('#sk', md).onclick = closeModal;
    $('#did', md).onclick = () => { closeModal(); logOtherWorkout(m.k); };
    $$('[data-v]', md).forEach(b => b.onclick = () => { closeModal(); onSkipReason(m.k, b.dataset.v); });
  });
}
function onSkipReason(k, v) {
  const c = C();
  c.skips.push({ d: k, v });
  const n = c.skips.filter(s => s.v === v && daysAgo(s.d) <= 30).length;
  const out = [];
  let prop = null; // v3.68: a change to the plan is a question with yes / no, not a decision made for you
  const finish = () => { save(); syncReminder(); render(); if (prop) askChange(prop, out); else if (out.length) showChanges(out); };
  if (v === 'sick' || v === 'pain') {
    if (!c.excused.includes(k)) c.excused.push(k);
    out.push({ t: 'היום ההוא לא נחשב פספוס', why: v === 'sick' ? 'מנוחה כשחולים זו ההחלטה הנכונה. הרצף נשמר. כשחוזרים: יום-יומיים קלים.' : 'מנוחה עם כאב זו ההחלטה הנכונה. הרצף נשמר.' });
    if (v === 'pain') {
      const fromPicker = () => painPicker({}, p => {
        out.push(...recordPain(p, null, k));
        finish();
      }, finish);
      const last = c.pains.filter(p => daysAgo(p.d) <= 7).slice(-1)[0];
      if (!last) { fromPicker(); return; }
      modal(`<h2>אותו כאב?</h2><p>${['היום', 'אתמול', 'שלשום'][daysAgo(last.d)] || 'לפני ' + daysAgo(last.d) + ' ימים'} סימנת: <b>${esc(painName(last))}</b>.</p>
        <button class="btn primary" id="same">כן, אותו כאב</button><button class="btn" id="other">כאב אחר</button>`, m => {
        $('#same', m).onclick = () => { closeModal(); finish(); };
        $('#other', m).onclick = () => { closeModal(); fromPicker(); };
      });
      return;
    }
  } else if (v === 'time' && n >= 2) {
    prop = { q: 'לקצר את האימונים לשבועיים?', why: 'חוסר זמן חזר פעמיים החודש. אפשרות: גרסה קצרה של כל אימון (העיקר בלבד, עד 2 סטים). אימון קצר שקורה עדיף על ארוך שלא קורה, ומינון קטן שומר על הכוח (Spiering 2021). אם זה היה חד-פעמי, משאירים כרגיל.',
      yes: '✂️ כן, לקצר לשבועיים', apply: () => { c.shortUntil = plusDays(14); c.shortWhy = 'חוסר זמן חזר פעמיים החודש'; }, done: 'האימונים מקוצרים לשבועיים. אפשר לבטל בכל רגע מהבית.' };
  } else if (v === 'exams') {
    prop = { q: 'תקופת מבחנים: לקצר את האימונים?', why: 'אם יש עכשיו תקופה עמוסה, אפשר 10 ימים של אימונים קצרים: העיקר בלבד, עד 2 סטים. זה שומר על הכוח בלי לקחת זמן מהלימודים, ואימון קצר גם משפר ריכוז. אם זה היה יום אחד, משאירים כרגיל.',
      yes: '✂️ כן, אימונים קצרים ל-10 ימים', apply: () => { c.shortUntil = plusDays(10); c.shortWhy = 'תקופת מבחנים'; }, done: 'אימונים קצרים ל-10 ימים. אפשר לבטל בכל רגע מהבית.' };
    out.push({ t: 'הלימודים חשובים, וזה בסדר', why: 'פספוס אחד לא שובר את הרצף. העיקר לא לפספס פעמיים ברצף.' });
  } else if (v === 'motiv') {
    out.push(n >= 2
      ? { t: 'בפעם הבאה: רק 2 דקות', why: 'זו הפעם השנייה החודש. חשק לא מגיע לפני האימון, הוא מגיע באמצע. מתחילים 2 דקות ואז מחליטים. רוב הפעמים ממשיכים.' }
      : { t: 'קורה. העיקר: לא פעמיים ברצף', why: 'פספוס אחד לא פוגע בבניית ההרגל (Lally 2010). השני כבר כן.' });
  } else if (v === 'tired' && n >= 2) {
    prop = { q: 'לעשות שבוע קל?', why: 'עייפות חזרה פעמיים החודש. אפשרות: שבוע של סט אחד פחות בכל תרגיל, כדי שהגוף יתאושש. בינתיים כדאי לבדוק את שעת השינה.',
      yes: '🪶 כן, שבוע קל', apply: () => { c.deloadUntil = plusDays(7); c.deloadWhy = 'עייפות חזרה פעמיים החודש. שבוע קל, ובינתיים כדאי לבדוק את שעת השינה.'; }, done: 'שבוע קל: סט אחד פחות. אפשר לבטל בכל רגע מהבית.' };
  } else if (v === 'forgot' && n >= 2) {
    c.suggest = { k: 'reminder', d: today() };
    out.push({ t: 'שכחת פעמיים: כדאי להזיז את התזכורת', why: 'תזכורת עובדת כשהיא מגיעה בדיוק כשאפשר להתחיל. יש הצעה בבית.' });
  } else if (v === 'weather') {
    out.push({ t: 'בפעם הבאה שיורד גשם: אימון כוח בבית', why: 'זה נחשב בדיוק כמו ריצה לרצף. ההחלפה נמצאת ב"עוד אפשרויות".' });
  }
  // the same weekday keeps getting skipped -> suggest (never force) a schedule change
  const wd = parseDk(k).getDay(), sameDay = c.skips.filter(s => daysAgo(s.d) <= 28 && parseDk(s.d).getDay() === wd && s.v !== 'sick').length;
  if (sameDay >= 2) { c.suggest = { k: 'day', wd, d: today() }; out.push({ t: `יום ${DAYNAMES[wd]} חוזר על עצמו`, why: 'פספסת אותו יום פעמיים בחודש. יש הצעה בבית להחליף אותו.' }); }
  finish();
}
// v3.68: a proposed change to the plan, with what it does and why, and a clear way to say no
function askChange(p, out) {
  modal(`${changesHtml(out, '📋 רשמתי')}<h2>${esc(p.q)}</h2><p>${esc(p.why)}</p>
    <button class="btn primary mt" id="chY">${p.yes}</button><button class="btn ghost" id="chN">לא, להשאיר את האימונים כרגיל</button>`, m => {
    $('#chY', m).onclick = () => { p.apply(); save(); syncReminder(); render(); toast(p.done, 3500); };
    $('#chN', m).onclick = () => { closeModal(); toast('האימונים נשארים כרגיל.', 2500); };
  });
}
// v3.70: "too easy". Says what made today light (if anything), and asks before making the plan harder.
function askHarder(done) {
  const c = C(), t = today(), why = [];
  if (c.shortUntil && c.shortUntil >= t) why.push('אימונים קצרים פעילים (עד 2 סטים)');
  if (c.deloadUntil && c.deloadUntil >= t) why.push('שבוע קל פעיל (סט אחד פחות)');
  if (W && W.noProg) why.push('הצ׳ק-אין של היום (שינה / אנרגיה / לחץ) הוריד סטים');
  const boost = c.boostUntil && c.boostUntil >= t;
  const unLight = () => { const out = []; if (c.shortUntil && c.shortUntil >= t) { c.shortUntil = null; c.shortWhy = null; out.push({ t: 'האימונים הקצרים בוטלו', why: 'אמרת שהאימון קל מדי.' }); } if (c.deloadUntil && c.deloadUntil >= t) { c.deloadUntil = plusDays(-1); out.push({ t: 'השבוע הקל בוטל', why: 'אמרת שהאימון קל מדי.' }); } return out; };
  const raise = () => {
    const out = [];
    (W ? W.items : []).forEach(it => {
      if (!it.reps || it.sec !== 'עיקרי' || it.kg || it.ex === 'nordic' || (W.skipped && W.skipped[it.ex])) return;
      if (W.fb && Object.keys(W.fb).length && W.fb[it.ex] && W.fb[it.ex].v !== 'easy') return;
      const base = Math.max(it.reps, (S.prog[it.ex] && S.prog[it.ex].t) || 0), nt = Math.min(it.ex === 'pushup' || it.ex === 'pullup' ? 99 : capFor(it.ex), base + 2); // you said it was easy: past the 80%-of-best cap
      if (nt > base) { S.prog[it.ex] = { t: nt }; out.push(EX[it.ex].name + ' ' + nt); }
    });
    return out.length ? [{ t: 'יעדים חדשים: ' + out.join(', '), why: 'קל מדי אומר שנשארו הרבה חזרות ברזרבה. עולים 2 בבת אחת (Helms 2016).' }] : [];
  };
  modal(`<h2>האימון היה קל מדי</h2>
    ${why.length ? `<p><b>היום האימון הוקל:</b> ${why.join(' · ')}. מה שתבחר למטה גם מבטל את ההקלה.</p>` : ''}
    <p>מה עושים מהאימון הבא?</p>
    ${boost ? '' : '<button class="btn primary mt" id="hdSet">💪 סט נוסף בכל תרגיל עיקרי + יעדים גבוהים יותר</button>'}
    <button class="btn ${boost ? 'primary mt' : ''}" id="hdReps">📈 רק להעלות יעדים (+2 חזרות)</button>
    <button class="btn ghost" id="hdNo">לא, להשאיר כרגיל</button>
    <p class="small muted mt" style="text-align:start">שרירים שלא כואבים למחרת זה לא סימן שהאימון לא עבד: הכאב נחלש ככל שהגוף מתרגל לתרגילים. המדד הנכון: בסט האחרון נשארו רק 1-3 חזרות בכוח.</p>`, m => {
    const go = out => { closeModal(); save(); done(out); };
    if ($('#hdSet', m)) $('#hdSet', m).onclick = () => { c.boostUntil = plusDays(21); go(unLight().concat(raise(), [{ t: 'ל-3 שבועות: סט נוסף בכל תרגיל עיקרי', why: 'יותר סטים נותנים יותר גירוי לשריר (Schoenfeld 2017). אפשר לבטל בכל רגע מהבית.' }])); };
    $('#hdReps', m).onclick = () => go(unLight().concat(raise()));
    $('#hdNo', m).onclick = () => go([]);
  });
}
const COPING = {
  tired: ['גרסת 5 הדקות במקום כלום', 'רק החימום, ואז מחליטים', 'אימון מוקדם יותר ביום'],
  time: ['גרסת 5 הדקות', 'אימון מיד כשחוזרים הביתה', 'לקבוע שעה ביומן'],
  motiv: ['רק 2 דקות ואז מחליטים', 'מוזיקה שאני אוהב', 'להזכיר לעצמי למה'],
  forgot: ['תזכורת בשעה קבועה', 'בגדי אימון בולטים מהערב', 'לחבר לדבר קבוע (אחרי ארוחה)'],
  exams: ['5 דקות כהפסקה בין חומר לחומר', 'אימון קצר לפני למידה', 'אימון אחרי המבחן'],
  social: ['אימון בבוקר לפני האירוע', 'גרסת 5 הדקות', 'להזיז ליום למחרת מראש']
};
function copingBanner() {
  const c = C(), s = c.skips[c.skips.length - 1];
  if (!s || daysAgo(s.d) > 3 || !COPING[s.v]) return '';
  c.coping = c.coping || {};
  const name = (SKIP_OPTS.find(o => o[0] === s.v) || [, ''])[1].replace(/^\S+\s/, '');
  if (c.coping[s.v]) return c.skips.filter(x => x.v === s.v).length >= 2 ? `<div class="banner small">📌 התוכנית שלך כש"${esc(name)}": <b>${esc(c.coping[s.v])}</b></div>` : '';
  return `<div class="banner small" id="copB"><b>📌 בפעם הבאה ש"${esc(name)}", מה תעשה?</b><br><span class="small">תוכנית מראש למכשול מגדילה את הסיכוי להתאמן בכל זאת (Sniehotta 2005).</span>
    <div class="cio wrapit mt">${COPING[s.v].map(t => `<button class="chip" data-cop="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`;
}
function wireCoping() {
  const c = C(), s = c.skips[c.skips.length - 1];
  $$('[data-cop]').forEach(b => b.onclick = () => { c.coping[s.v] = b.dataset.cop; save(); render(); toast('נשמר. בפעם הבאה זה יופיע כאן.', 2400); });
}
// a short or light period that is on: always visible on the home screen, and one tap turns it off
function modeBanner() {
  const c = C(), t = today(), dm = k => k.split('-').reverse().slice(0, 2).join('/');
  const rows = [];
  if (c.shortUntil && c.shortUntil >= t) rows.push(`<div class="row sp" style="gap:8px"><span>✂️ <b>אימונים קצרים עד ${dm(c.shortUntil)}</b>${c.shortWhy ? ` (${esc(c.shortWhy)})` : ''}${/מבחנים/.test(c.shortWhy || '') ? '<br><span class="small">אימון קצר לפני למידה משפר ריכוז וזיכרון לשעה-שעתיים (Ludyga 2020).</span>' : ''}</span><button class="btn small ghost" id="modeShortOff" style="width:auto;margin:0">להחזיר לרגיל</button></div>`);
  if (c.deloadUntil && c.deloadUntil >= t) rows.push(`<div class="row sp" style="gap:8px"><span>🪶 <b>שבוע קל עד ${dm(c.deloadUntil)}</b>: סט אחד פחות</span><button class="btn small ghost" id="modeLightOff" style="width:auto;margin:0">להחזיר לרגיל</button></div>`);
  if (c.boostUntil && c.boostUntil >= t) rows.push(`<div class="row sp" style="gap:8px"><span>💪 <b>סט נוסף עד ${dm(c.boostUntil)}</b>: ביקשת אימון קשה יותר</span><button class="btn small ghost" id="modeBoostOff" style="width:auto;margin:0">להחזיר לרגיל</button></div>`);
  return rows.length ? `<div class="banner small">${rows.join('<div class="hr"></div>')}</div>` : '';
}
function wireModes() {
  const c = C();
  if ($('#modeShortOff')) $('#modeShortOff').onclick = () => { c.shortUntil = null; c.shortWhy = null; save(); render(); toast('האימונים חזרו לאורך הרגיל.', 2500); };
  // the light week ends yesterday, so the planned one does not come straight back
  if ($('#modeBoostOff')) $('#modeBoostOff').onclick = () => { c.boostUntil = null; save(); render(); toast('הסט הנוסף בוטל.', 2500); };
  if ($('#modeLightOff')) $('#modeLightOff').onclick = () => { c.deloadUntil = plusDays(-1); save(); render(); toast('השבוע הקל בוטל. הסטים חזרו לרגיל.', 2500); };
}
// v3.81: three hard ratings in a row = offer a light week (a question, like every plan change)
function hardStreak() { const s = S.sessions.filter(x => x.type === 'strength' && x.rating).slice(-3); return s.length === 3 && s.every(x => x.rating === 'hard'); }
// v4.18: planned deload: one lighter week after about 7 weeks of steady work, even without a slump, so years of
// training never pile up fatigue (Bell 2023). It is offered, never switched on by itself. "No" waits 2 weeks.
function plannedLight() {
  const c = C(), older = age() != null && age() >= 40, last = c.deloadUntil || (S.profile && S.profile.start);
  if (!last || (c.lightNo && daysAgo(c.lightNo) < 14) || daysAgo(last) < (older ? 35 : 49)) return null;
  if (S.sessions.filter(s => s.type === 'strength' && s.date > last).length < 12) return null;
  return `${older ? 5 : 7} שבועות של עבודה רצופה`;
}
function setLight(why) { const c = C(); c.deloadUntil = plusDays(7); c.deloadWhy = why; save(); render(); toast('שבוע קל: סט אחד פחות. אפשר לבטל מהבית.', 2800); }
function plannedLightBanner() {
  const why = plannedLight(); if (!why) return '';
  return `<div class="banner small" id="lightB"><b>${why}. לעשות שבוע קל?</b><br>סט אחד פחות בכל תרגיל לשבוע אחד. זה מנקה עייפות שהצטברה, ואחריו ממשיכים לעלות (Bell 2023).
    <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="lightY">כן, שבוע קל</button><button class="btn small ghost" id="lightN">לא עכשיו</button></div></div>`;
}
function hardBanner() {
  const c = C(); if (!hardStreak() || (c.deloadUntil && daysAgo(c.deloadUntil) < 14) || c.hardAsked === S.sessions.length) return plannedLightBanner();
  return `<div class="banner small" id="hardB"><b>3 אימונים "קשה מדי" ברצף</b><br>זה סימן לעייפות מצטברת. שבוע קל (סט אחד פחות) מחזיר את הביצועים (Helms 2016; Bell 2023). לעשות?
    <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="hardY">כן, שבוע קל</button><button class="btn small ghost" id="hardN">לא, ממשיכים</button></div></div>`;
}
function wireHard() {
  const c = C();
  if ($('#lightY')) $('#lightY').onclick = () => setLight(plannedLight() + '. שבוע קל מתוכנן, ואז ממשיכים לעלות (Bell 2023).');
  if ($('#lightN')) $('#lightN').onclick = () => { c.lightNo = today(); save(); render(); };
  if ($('#hardY')) $('#hardY').onclick = () => { c.deloadUntil = plusDays(7); c.deloadWhy = '3 אימונים קשים ברצף. שבוע קל, ואז ממשיכים לעלות.'; c.hardAsked = S.sessions.length; save(); render(); toast('שבוע קל. אפשר לבטל מהבית.', 2500); };
  if ($('#hardN')) $('#hardN').onclick = () => { c.hardAsked = S.sessions.length; save(); render(); };
}
function suggestBanner() {
  const s = C().suggest;
  if (!s || daysAgo(s.d) > 10) return '';
  const nR = S.profile.sched.filter(x => x === 'R').length;
  if (s.k === 'runs') return nR >= 3 ? '' : `<div class="banner"><b>הצעה לריצה מהירה יותר:</b> 3 ריצות בשבוע במקום ${nR}. תוכניות ריצה בנויות על 3, וככה עולים שלבים כמעט פי 1.5 מהר יותר. אפשר על יום מנוחה, ריצה קלה ליד יום כוח זה בסדר.<div class="row mt" style="gap:8px"><button class="btn small" data-sug="set">לשנות ימים</button><button class="btn small ghost" data-sug="no">לא עכשיו</button></div></div>`;
  return s.k === 'reminder'
    ? `<div class="banner"><b>הצעה:</b> שכחת כמה פעמים. להזיז את התזכורת לשעה שבה אתה באמת יכול להתחיל?<div class="row mt" style="gap:8px"><button class="btn small" data-sug="set">להגדרות</button><button class="btn small ghost" data-sug="no">לא עכשיו</button></div></div>`
    : `<div class="banner"><b>הצעה:</b> ביום ${DAYNAMES[s.wd]} אתה מדלג הרבה. אולי להחליף אותו ביום אחר?<div class="row mt" style="gap:8px"><button class="btn small" data-sug="set">לשנות ימים</button><button class="btn small ghost" data-sug="no">לא עכשיו</button></div></div>`;
}
function wireSuggest() {
  $$('[data-sug]').forEach(b => b.onclick = () => { delete C().suggest; save(); if (b.dataset.sug === 'set') setTab('settings'); else render(); });
}

// ---------- explaining changes ----------
function changesHtml(ch, title) {
  if (!ch || !ch.length) return '';
  return `<div class="card coachc" style="text-align:start"><h3>${title || '📋 התוכנית השתנתה'}</h3><ul class="chg">${ch.map(x => `<li><b>${esc(x.t)}</b><span>${esc(x.why)}</span></li>`).join('')}</ul></div>`;
}
function showChanges(ch) {
  modal(`${changesHtml(ch, '📋 עדכון לתוכנית')}<button class="btn primary mt" id="okc">הבנתי</button>`, m => $('#okc', m).onclick = closeModal);
}

// ---------- progress that means something to you ----------
const GOAL_OPTS = [['pull', '💪 יותר מתח'], ['push', '🙌 יותר שכיבות'], ['run', '🏃 לרוץ מהר / רחוק יותר'], ['look', '🪞 להיראות חזק יותר'], ['nopain', '🩹 פחות כאבים'], ['energy', '⚡ יותר אנרגיה']];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
function trend(points) { // least squares: value per day
  if (points.length < 2) return null;
  const n = points.length, mx = points.reduce((a, p) => a + p[0], 0) / n, my = points.reduce((a, p) => a + p[1], 0) / n;
  const sxx = points.reduce((a, p) => a + (p[0] - mx) ** 2, 0); if (!sxx) return null;
  const slope = points.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / sxx;
  return { slope, at: x => my + slope * (x - mx) };
}
function forecast(points, target) {
  const tr = trend(points);
  if (!tr || tr.slope <= 0.005) return null;
  const now = daysBetween(startDate(), new Date());
  const day = now + (target - tr.at(now)) / tr.slope;
  if (day - now > 365) return null;
  const d = addDays(startDate(), Math.max(now, Math.round(day)));
  return `${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
}
function goalLines() {
  const c = C(), out = [], t0 = startDate();
  const tests = S.tests.filter(t => !t.initial);
  const pts = key => tests.filter(t => !(key === 'pull' ? t.noBar || t.noPull : t.noPush)).map(t => [daysBetween(t0, parseDk(t.date)), t[key]]);
  (c.goals || []).forEach(g => {
    if (g === 'pull') {
      const best = testedPull(), next = (MILESTONES.find(m => m.n > best) || { n: best + 2 }).n, f = forecast(pts('pull'), next);
      out.push({ t: `מתח: ${best} עכשיו`, s: f ? `בקצב הזה: ${next} מתח בערך ב${f}` : tests.length < 2 ? 'התחזית תופיע אחרי 2 מבדקים' : `היעד הבא: ${next}` });
    } else if (g === 'push') {
      const best = bestPush(), next = Math.ceil((best + 1) / 5) * 5, f = forecast(pts('push'), next);
      out.push({ t: `שכיבות: ${best} עכשיו`, s: f ? `בקצב הזה: ${next} בערך ב${f}` : `היעד הבא: ${next}` });
    } else if (g === 'run') {
      const runs = S.sessions.filter(s => s.gps && s.gps.dist > 1000), a = runs.slice(-4), b = runs.slice(-8, -4);
      const avg = arr => arr.reduce((x, s) => x + s.gps.pace, 0) / arr.length;
      out.push(a.length && b.length ? { t: `קצב ממוצע: ${fmtPace(avg(a))} /ק״מ`, s: avg(a) < avg(b) ? `מהיר ב-${Math.round(avg(b) - avg(a))} שניות מ-4 הריצות שלפני` : 'עוד לא מהיר יותר. ריצות קלות בונות בסיס שמשתלם אחר כך.' } : { t: 'ריצה', s: 'אחרי 8 ריצות עם GPS תראה כאן השוואה של קצב' });
    } else if (g === 'look') {
      const n4 = S.sessions.filter(s => daysAgo(s.date) <= 28 && s.type !== 'run').length;
      out.push({ t: `${n4} אימוני כוח ב-4 שבועות`, s: 'שינוי שרואים במראה לוקח 8-12 שבועות של אימון עקבי. העקביות היא המדד.' });
    } else if (g === 'nopain') {
      const a = c.pains.filter(p => daysAgo(p.d) <= 30).length, b = c.pains.filter(p => daysAgo(p.d) > 30 && daysAgo(p.d) <= 60).length;
      out.push({ t: `${a} דיווחי כאב בחודש האחרון`, s: b ? (a < b ? `פחות מהחודש שלפני (${b})` : a > b ? `יותר מהחודש שלפני (${b}). התוכנית מגינה על האזורים האלה.` : 'כמו בחודש שלפני') : 'ההשוואה תופיע בחודש הבא' });
    } else if (g === 'energy') {
      const val = x => x.energy === 'high' ? 2 : x.energy === 'ok' ? 1 : 0;
      const a = c.checkins.filter(x => daysAgo(x.d) <= 14), b = c.checkins.filter(x => daysAgo(x.d) > 14 && daysAgo(x.d) <= 28);
      const av = arr => arr.reduce((s, x) => s + val(x), 0) / arr.length;
      out.push(a.length && b.length ? { t: 'אנרגיה (מהצ\'ק-אין)', s: av(a) > av(b) + .15 ? 'עולה לעומת השבועיים שלפני ⬆' : av(a) < av(b) - .15 ? 'יורדת לעומת השבועיים שלפני. שווה לבדוק שינה.' : 'יציבה' } : { t: 'אנרגיה', s: 'נמדדת מהצ\'ק-אין לפני אימון. ההשוואה תופיע אחרי שבועיים.' });
    }
  });
  const fl = c.feel.slice(-1)[0];
  if (fl) out.push({ t: `איך זה מרגיש: ${EX[fl.ex].name}`, s: `${fl.v === 'much' ? 'הרבה יותר קל' : fl.v === 'bit' ? 'קצת יותר קל' : fl.v === 'same' ? 'אותו דבר' : 'יותר קשה'} (${fl.then} ← ${fl.now} חזרות)` });
  return out;
}
// Stuck: no new pull-up or push-up best over the last 3 tests spanning 4+ weeks.
function stuckInfo() {
  const k = hasBar() ? 'pull' : 'push', tests = S.tests.filter(t => !t.initial && !(k === 'pull' ? t.noBar || t.noPull : t.noPush)).slice(-3); // carried-over numbers are not a plateau
  if (tests.length < 3 || daysBetween(parseDk(tests[0].date), parseDk(tests[2].date)) < 28) return null;
  const before = S.tests.filter(t => !t.initial && t.date < tests[0].date).reduce((m, t) => Math.max(m, t[k] || 0), 0);
  if (Math.max(...tests.map(t => t[k] || 0)) > Math.max(before, tests[0][k] || 0)) return null;
  const c = C(), causes = [];
  const ci = c.checkins.filter(x => daysAgo(x.d) <= 28);
  if (ci.length >= 3 && ci.filter(x => x.sleep === 'bad').length / ci.length >= .34) causes.push('שינה גרועה ביותר משליש מהאימונים');
  const sk = c.skips.filter(s => daysAgo(s.d) <= 28).length; if (sk >= 3) causes.push(`${sk} דילוגים בחודש`);
  const hard = Object.values(c.fb).flat().filter(f => daysAgo(f.d) <= 28 && f.v === 'hard').length; if (hard >= 4) causes.push('הרבה "קשה מדי": יעדים גבוהים מדי');
  const pn = c.pains.filter(p => daysAgo(p.d) <= 28 && ['shoulder', 'elbow', 'wrist'].includes(p.area)).length; if (pn) causes.push('כאבים בפלג גוף עליון');
  if (!causes.length) causes.push('עייפות מצטברת (אין סיבה בולטת אחרת)');
  return { k: k === 'pull' ? 'מתח' : 'שכיבות', causes };
}
function progressCoachCard() {
  const c = C();
  if (!c.goals) return `<div class="card coachc"><h3>מה ירגיש לך התקדמות?</h3><p class="small">בוחרים כמה שרוצים. מסך ההתקדמות יתחיל במה שחשוב לך.</p>
    <div class="cio wrapit">${GOAL_OPTS.map(([v, t]) => `<button class="chip" data-goal="${v}">${t}</button>`).join('')}</div><button class="btn primary mt" id="goalSave" disabled style="opacity:.5">שמור</button></div>`;
  const st = stuckInfo();
  const askSt = st && !(c.deloadUntil && daysAgo(c.deloadUntil) < 21) && !(c.stuckNo && daysAgo(c.stuckNo) < 28);
  return `<div class="card coachc"><div class="row sp"><h3>מה שחשוב לך</h3><button class="small muted" id="goalEdit">שינוי</button></div>
    <ul class="chg">${goalLines().map(x => `<li><b>${esc(x.t)}</b><span>${esc(x.s)}</span></li>`).join('')}</ul>
    ${st ? `<div class="hr"></div><h3>למה ${st.k} תקוע?</h3><ul class="chg">${st.causes.map(x => `<li><span>${esc(x)}</span></li>`).join('')}</ul><p class="small">מה עוזר: שבוע קל (סט אחד פחות), ואחריו היעדים ממשיכים לעלות. אחרי עומס מצטבר, ירידה זמנית בעומס מחזירה את הביצועים (Bell 2023).</p>${askSt ? '<div class="row wrapit" style="gap:8px"><button class="btn small" id="stuckY">כן, שבוע קל</button><button class="btn small ghost" id="stuckN">לא עכשיו</button></div>' : ''}` : ''}</div>`;
}
function wireProgressCoach() {
  const c = C(), sel = new Set(c.goals || []);
  $$('[data-goal]').forEach(b => b.onclick = () => { const v = b.dataset.goal; sel.has(v) ? sel.delete(v) : sel.add(v); b.classList.toggle('on', sel.has(v)); const s = $('#goalSave'); s.disabled = !sel.size; s.style.opacity = sel.size ? 1 : .5; });
  if ($('#goalSave')) $('#goalSave').onclick = () => {
    c.goals = [...sel];
    if (sel.has('run') && S.profile.sched.filter(x => x === 'R').length < 3) c.suggest = { k: 'runs', d: today() };
    save(); render();
  };
  if ($('#stuckY')) $('#stuckY').onclick = () => setLight(`${stuckInfo().k}: 3 מבדקים בלי שיא. שבוע קל ואז ממשיכים לעלות (Bell 2023).`);
  if ($('#stuckN')) $('#stuckN').onclick = () => { c.stuckNo = today(); save(); render(); };
  if ($('#goalEdit')) $('#goalEdit').onclick = () => { c.goals = null; save(); render(); };
}

// ---------- check-in wiring (inside the pre-start sheet) ----------
function wireCheckin(m, kind, ci) {
  $$('[data-ci]', m).forEach(b => b.onclick = () => {
    const k = b.dataset.ci, v = b.dataset.v;
    if (k === 'body' && v === 'pain') {
      closeModal();
      painPicker(ci.pains[0] || {}, p => {
        // the other active injuries stay: marking a sore wrist must not let the bad knee squat
        const rest = ci.pains.filter(x => injKey(x) !== injKey(p) && activeInjuries().some(a => injKey(a) === injKey(x)));
        Object.assign(ci, { body: 'pain', pains: [p].concat(rest), carried: false, sick: null }); preStart(kind, ci); }, () => preStart(kind, ci));
      return;
    }
    if (k === 'body' && v === 'sick') {
      closeModal();
      askChips('איפה התסמינים?', 'הכלל המקובל ("בדיקת הצוואר"): רק מעל הצוואר: אפשר להתאמן קל. מתחת לצוואר או חום: מנוחה.',
        [['above', '👃 רק מעל הצוואר (נזלת, גרון, עיטוש)'], ['below', '🤒 חום / גוף כואב / שיעול / בטן']],
        s => { if (s) Object.assign(ci, { body: 'sick', sick: s, pains: [], carried: false }); preStart(kind, ci); });
      return;
    }
    ci[k] = v;
    if (k === 'body') Object.assign(ci, { pains: [], sick: null, carried: false });
    $('#ciw', m).innerHTML = checkinHtml(ci);
    wireCheckin(m, kind, ci);
  });
}
// Saves the check-in, applies the rules and explains what changed before the first exercise.
function coachStart(kind, ci, rb) {
  const c = C(), k = today();
  const rec = JSON.parse(JSON.stringify(ci)); rec.d = k; rec.carried = undefined;
  c.checkins = c.checkins.filter(x => x.d !== k).concat([rec]).slice(-120);
  if (!ci.carried) ci.pains.forEach(p => { if (!c.pains.some(q => q.d === k && q.area === p.area)) c.pains.push(Object.assign({}, p, { d: k, ex: null })); });
  if (c.pains.length > 200) c.pains.splice(0, c.pains.length - 200);
  save();
  const bl = blockReason(ci);
  if (bl) {
    if (bl.excuse && !c.excused.includes(k)) c.excused.push(k);
    save(); syncReminder();
    const canPartial = ci.body !== 'sick' && !bl.hard && !ci.pains.some(p => area(p.area).red);
    modal(`<h2>🛑 ${esc(bl.t)}</h2><p>${esc(bl.why)}</p><button class="btn primary" id="okb">הבנתי, מנוחה היום</button>
      ${canPartial ? '<button class="btn ghost" id="anyway">רק תרגילים שלא נוגעים באזור</button>' : ''}`, m => {
      $('#okb', m).onclick = () => { closeModal(); render(); };
      if ($('#anyway', m)) $('#anyway', m).onclick = () => {
        closeModal();
        ci.pains = ci.pains.map(p => painRed(p) ? Object.assign({}, p, { sev: 3, type: 'dull', when: 'move' }) : p);
        c.excused = c.excused.filter(x => x !== k); save();
        proceed();
      };
    });
    return;
  }
  proceed();
  function proceed() {
    const isRun = kind === 'run' || kind === 'free';
    // v3.59: a free run goes through the same injury rules: one long run piece stands for it
    const base = kind === 'free' ? { kind: 'free', type: 'free', title: 'ריצה חופשית', phases: [{ k: 'run', s: 1800, n: 'ריצה חופשית' }] } : rb;
    const r = isRun ? adaptRun(base, ci) : adaptStrength(kind === 'mini' ? buildMini() : buildStrength(), ci, kind);
    if (kind === 'free' && !r.block) { const walk = r.rb.phases.length > 0 && r.rb.phases.every(p => p.k === 'walk'); r.rb = Object.assign({}, r.rb, { phases: [], title: walk ? 'הליכה חופשית' : 'ריצה חופשית', walkOnly: walk || undefined, noTT: undefined }); }
    if (isRun && r.block) {
      const rs = adaptStrength(buildStrength(), ci, 'strength');
      modal(`${changesHtml(r.ch, '🎯 התאמנו להיום')}<button class="btn primary mt" id="str">💪 אימון כוח במקום (בלי רגליים)</button><button class="btn ghost" id="rest">מנוחה היום</button>`, m => {
        $('#str', m).onclick = () => { closeModal(); startWorkout('strength', rs.items, true); };
        $('#rest', m).onclick = () => { closeModal(); if (!c.excused.includes(k)) c.excused.push(k); save(); syncReminder(); render(); };
      });
      return;
    }
    const go = () => kind === 'free' ? startGpsFlow(r.rb) : isRun ? startGpsFlow(Object.assign({}, r.rb, { noProg: !!r.noProg, fallback: () => startRun(Object.assign({}, r.rb, { noProg: !!r.noProg })) })) : startWorkout(kind, r.items, r.noProg);
    if (!r.ch.length) { go(); return; }
    modal(`${changesHtml(r.ch, '🎯 התאמנו להיום')}<button class="btn primary mt" id="go2">▶ מתחילים</button>`, m => {
      $('#go2', m).onclick = () => { closeModal(); go(); };
    });
  }
}

// ---------- injuries: map for newer exercises, injury log, mid-workout pain, return to training, first aid ----------
// Newer exercises join the body map, so a pain in an area also removes or swaps them.
[['shoulder', ['dips', 'wdips', 'wpullup', 'bearcrawl', 'ruck']], ['elbow', ['dips', 'wdips', 'wpullup']], ['wrist', ['dips', 'wdips', 'bearcrawl']],
 ['chest', ['dips', 'wdips']], ['upperback', ['wpullup', 'ruck']], ['neck', ['wpullup', 'ruck']], ['lowback', ['ruck', 'broadjump', 'nordic']],
 ['hip', ['broadjump', 'ruck']], ['hamstring', ['nordic', 'broadjump']], ['knee', ['broadjump', 'ruck', 'nordic', 'bearcrawl']],
 ['shin', ['broadjump', 'ruck']], ['calf', ['broadjump', 'ruck']], ['ankle', ['broadjump', 'ruck', 'bearcrawl']], ['foot', ['broadjump', 'ruck']]
].forEach(([k, ex]) => { const a = area(k); ex.forEach(e => { if (!a.ex.includes(e)) a.ex.push(e); }); });
Object.assign(ALT, { dips: ['pushup', 'pushplus'], wdips: ['dips', 'pushup', 'pushplus'], wpullup: ['pullup', 'negative', 'tablerow'], nordic: ['bridge', 'sideleg'], broadjump: ['squat', 'bridge'], bearcrawl: ['deadbug', 'birddog'] });
Object.assign(TIMED, { bearcrawl: 30 });
[['hamstring', ['slrdl', 'slbridge', 'extender', 'hopstick', 'fifacut', 'fifarun']], ['abs', ['copenhagen', 'addsqueeze', 'kneedrive', 'fifacut', 'plank']],
 ['hip', ['copenhagen', 'addsqueeze', 'slbridge', 'slrdl', 'stepdown', 'wallsit', 'kneedrive', 'hopstick', 'revnordic', 'fifacut']],
 ['knee', ['wallsit', 'stepdown', 'hopstick', 'pogo', 'revnordic', 'fifacut', 'nordic']], ['shin', ['pogo', 'hopstick', 'tibraise', 'fifarun', 'fifacut']],
 ['calf', ['soleus', 'heeldrop', 'pogo', 'hopstick', 'fifarun', 'fifacut']], ['ankle', ['soleus', 'heeldrop', 'pogo', 'hopstick', 'stepdown', 'tibraise', 'fifacut', 'fifarun']],
 ['foot', ['soleus', 'heeldrop', 'pogo', 'hopstick', 'tibraise', 'fifarun', 'fifacut']], ['lowback', ['slrdl', 'plank', 'revnordic']], ['neck', ['neckiso']],
 ['shoulder', ['plank', 'copenhagen']], ['elbow', ['plank']]
].forEach(([k, ex]) => { const a = area(k); ex.forEach(e => { if (!a.ex.includes(e)) a.ex.push(e); }); });
Object.assign(ALT, { copenhagen: ['addsqueeze', 'sideleg'], addsqueeze: ['sideleg'], slrdl: ['slbridge', 'bridge'], slbridge: ['bridge', 'sideleg'], hopstick: ['balance', 'calf'], pogo: ['calf', 'soleus'],
  stepdown: ['wallsit', 'bridge'], wallsit: ['bridge'], soleus: ['calf', 'shortfoot'], heeldrop: ['soleus', 'calf'], tibraise: ['shortfoot'], revnordic: ['wallsit', 'deadbug'], kneedrive: ['deadbug'], plank: ['deadbug', 'sideplank'], extender: ['bridge'] });
Object.assign(TIMED, { wallsit: 30, pogo: 20, plank: 30, anklealpha: 45, fifarun: 120, fifacut: 60 });
Object.assign(DEF_REPS, { copenhagen: 5, addsqueeze: 5, slrdl: 8, slbridge: 10, extender: 8, stepdown: 8, hopstick: 5, soleus: 12, heeldrop: 10, tibraise: 12, kneedrive: 5, revnordic: 4, neckiso: 3 });
// jumps, sprints and full Nordics: back for an injured area only from rehab stage 4
const PLYO = ['broadjump', 'hopstick', 'pogo', 'fifacut', 'nordic'];
Object.assign(DEF_REPS, { dips: 5, nordic: 3, broadjump: 3 });

// Injury log: an injury stays active (and comes into every check-in) until you mark it healed.
function injuries() { const c = C(); return c.injuries = c.injuries || []; }
function activeInjuries() { return injuries().filter(x => !x.healed); }
// Return to training: 14 days after "healed", the area's exercises come back gradually
// (graded return to load; Ardern et al. 2016 return-to-sport consensus).
function returning() { const m = {}; injuries().filter(x => x.healed && !x.rtp && daysAgo(x.healed) < 14).forEach(x => { const k = x.area + '|' + (x.side || ''); if (!m[k] || m[k].healed < x.healed) m[k] = x; }); return Object.values(m); } // v3.71: one per area and side
// Healed in the last 6 weeks, with a rehab track: the area's prevention exercises stay in strength sessions.
function preventing() { const seen = new Set(); return injuries().filter(x => x.healed && daysAgo(x.healed) < 42 && rehabTrack(x)).filter(x => { const k = rehabTrack(x).k; if (seen.has(k)) return false; seen.add(k); return true; }); }

function isAcute(p) { return p.sev >= 2 || p.type === 'sharp' || p.type === 'swell' || painRed(p); }
// v3.71: an injury reported by mistake (or twice) can be deleted, after a yes
function deleteInjury(id) {
  const x = injuries().find(i => i.id === id); if (!x) return;
  modal(`<h2>למחוק את "${esc(painName(x))}"?</h2><p>מתאים לפציעה שדווחה בטעות או פעמיים. המחיקה לא ניתנת לביטול, והתוכנית תחזור להיות כמו בלי הפציעה הזו.</p>
    <button class="btn danger mt" id="delY">🗑️ כן, למחוק</button><button class="btn ghost" id="delN">ביטול</button>`, m => {
    $('#delY', m).onclick = () => { const c = C(); c.injuries = injuries().filter(i => i.id !== id); closeModal(); save(); syncReminder(); render(); toast('הפציעה נמחקה.', 2200); };
    $('#delN', m).onclick = () => closeModal();
  });
}
function healInjury(id, sure) {
  if (!sure) {
    modal(`<h2>החלמת?</h2><p>לפני שחוזרים לאימון מלא, בודקים (Ardern 2016):</p><ul class="cues"><li>אין כאב בפעולות יום-יום</li><li>טווח תנועה מלא, כמו בצד השני</li><li>כוח דומה לצד השני (למשל 10 חזרות של התרגיל בלי כאב)</li></ul>
      <button class="btn primary mt" id="hlY">✓ כן, הכל מתקיים</button><button class="btn ghost" id="hlN">עוד לא</button>`, m => {
      $('#hlY', m).onclick = () => { closeModal(); healInjury(id, true); };
      $('#hlN', m).onclick = () => { closeModal(); toast('ממשיכים בשיקום. בודקים שוב בעוד כמה ימים.', 2500); };
    });
    return;
  }
  return healInjury0(id);
}
function healInjury0(id) { const x = injuries().find(i => i.id === id); if (x) { x.rtp = rehabStage(x) >= 5; x.healed = today(); save(); syncReminder(); toast(x.rtp ? 'סיימת שיקום מלא! 6 שבועות של תרגילי מניעה לאזור נכנסים לאימוני הכוח.' : rehabTrack(x) ? 'מעולה. בשבועיים הקרובים האזור חוזר לאימונים בהדרגה, ותרגילי מניעה נכנסים ל-6 שבועות.' : 'מעולה. בשבועיים הקרובים האזור חוזר לאימונים בהדרגה.', 3800); render(); } }
function injuryCard(shown) { // shown: the injury whose stage question is already higher on the page
  const act = activeInjuries(), ret = returning();
  return `<div class="card"><div class="row sp"><h3>פציעות</h3><button class="btn small ghost" onclick="reportInjury()">דיווח על פציעה / כאב</button></div>
    ${act.length ? `<ul class="chg">${act.map(x => { const t = rehabTrack(x), s = rehabStage(x); return t
      ? `<li><b>${esc(painName(x))} · ${PAIN_SEV[x.sev - 1].n}</b><span>מאז ${x.d.split('-').reverse().slice(0, 2).join('/')} · ${acutePhase(x) ? 'שלב 0: מנוחה' : `שיקום: שלב ${s} מתוך 5, ${esc(stageName(x))}`}.</span><div class="rbar"><i style="width:${acutePhase(x) ? 0 : s * 20}%"></i></div>${acutePhase(x) || x.id === shown ? '' : stageNextHtml(x)}<div class="row wrapit mt" style="gap:8px"><button class="btn small" onclick="preStart('rehab')">🩹 שיקום היום</button><button class="btn small ghost" onclick="rehabSheet(${x.id})">איך עוברים שלב</button><button class="btn small ghost" onclick="deleteInjury(${x.id})">🗑️ מחיקה</button></div></li>`
      : `<li><b>${esc(painName(x))} · ${PAIN_SEV[x.sev - 1].n}</b><span>מאז ${x.d.split('-').reverse().slice(0, 2).join('/')}. התרגילים של האזור מוחלפים או יוצאים.</span><div class="row wrapit mt" style="gap:8px"><button class="btn small" onclick="healInjury(${x.id})">החלמתי</button><button class="btn small ghost" onclick="deleteInjury(${x.id})">🗑️ מחיקה</button></div></li>`; }).join('')}</ul>` : ''}
    ${ret.length ? `<p class="small">חזרה הדרגתית: ${ret.map(x => `${esc(painName(x))} (עוד ${14 - daysAgo(x.healed)} ימים) <button class="btn small ghost" style="padding:4px 8px" onclick="deleteInjury(${x.id})" aria-label="מחיקה">🗑️</button>`).join(' · ')}.</p>` : ''}
    ${preventing().length ? `<p class="small">🛡️ מניעה אחרי פציעה: ${preventing().map(x => `${esc(rehabTrack(x).n)} (עוד ${Math.ceil((42 - daysAgo(x.healed)) / 7)} שבועות)`).join(', ')}. התרגילים נכנסים לאימוני הכוח.</p>` : ''}
    ${!act.length && !ret.length ? '<p class="small">נפצעת באימון, בכדורגל או סתם ביום-יום? מדווחים כאן, והתוכנית מתאימה את עצמה עד שתחלים.</p>' : ''}</div>`;
}
// reportInjury() and painNow() live in injuries.js.

// v3.59: an injury nobody updated for 10 days still changes every workout and run. Ask about it.
function staleInjury() {
  const last = x => [x.d, x.stageAt, x.checked, ((x.pains || []).slice(-1)[0] || {}).d].filter(Boolean).sort().pop();
  const x = activeInjuries().find(y => !NOT_INJURY(y) && last(y) && daysAgo(last(y)) >= 10);
  return x ? { x, days: daysAgo(last(x)), since: daysAgo(x.d) } : null;
}
function staleBanner() {
  const s = staleInjury(); if (!s) return '';
  const x = s.x;
  return `<div class="banner stale"><b>🩹 ${esc(painName(x))}: איך זה עכשיו?</b><br>${s.days} ימים בלי עדכון. פציעה פתוחה ממשיכה לשנות את האימונים והריצות, אז כדאי שהיא תהיה מעודכנת.
    <div class="row wrapit mt" style="gap:8px"><button class="btn small" id="stHeal">✓ החלמתי</button>${rehabTrack(x) ? '<button class="btn small" id="stStage">שלבי השיקום</button>' : ''}<button class="btn small ghost" id="stStill">עדיין כואב</button></div></div>`;
}
function wireStale() {
  const s = staleInjury(); if (!s || !$('#stStill')) return;
  const x = s.x;
  $('#stHeal').onclick = () => healInjury(x.id);
  if ($('#stStage')) $('#stStage').onclick = () => rehabSheet(x.id);
  $('#stStill').onclick = () => {
    x.checked = today(); save(); render();
    toast(s.since >= 21 ? `כבר ${s.since} ימים. כאב שלא משתפר 3 שבועות כדאי לבדוק אצל רופא או פיזיותרפיסט.` : 'עודכן. נשאל שוב בעוד 10 ימים.', 4200);
  };
}
