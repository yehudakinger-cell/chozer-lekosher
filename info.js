'use strict';
// Tiles that look like buttons (streak, phase, week days, habit squares, stats, milestones, badges, run tiles)
// open a short sheet that explains them. Nothing here changes how they look: the click is delegated,
// and the only visual is the same small press-in that real buttons have.
// v3.67: every sheet also ends with the next useful thing to do from there (start, log, see details, fix),
// not only "got it".

const INFO_SESSION = { rehab: 'שיקום', fifa: 'חימום לפני כדורגל', strength: 'אימון כוח', run: 'ריצה', mini: 'גרסת 5 דקות', test: 'מבדק', free: 'ריצה חופשית', other: 'ספורט אחר', anchor: 'עוגן' };
const dayLabel = d => `יום ${DAYNAMES[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`;
const infoList = items => `<ul class="notes">${items.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>`;

// acts: [label, fn] pairs; the first one is the main button. The sheet closes before the action runs.
function infoSheet(title, body, acts) {
  acts = (acts || []).filter(Boolean).slice(0, 3);
  modal(`<h2>${title}</h2>${body}<div class="iacts">${acts.map((a, i) => `<button class="btn ${i ? '' : 'primary'} mt" data-act="${i}">${a[0]}</button>`).join('')}<button class="btn ${acts.length ? 'sub' : ''} mt" id="infoOk">${acts.length ? 'סגור' : 'הבנתי'}</button></div>`, m => {
    $('#infoOk', m).onclick = () => closeModal();
    $$('[data-act]', m).forEach(b => b.onclick = () => { closeModal(true); acts[+b.dataset.act][1](); });
  });
}

// ---------- the actions the sheets offer ----------
const inOverlay = () => !!$('#ov');
// go to a tab and scroll to a card there (closing a details screen first)
function goTo(t, sel) {
  if (inOverlay()) closeOverlay();
  setTab(t);
  if (sel) setTimeout(() => { const e = $(sel); if (e) e.scrollIntoView({ block: 'start' }); }, 60);
}
// today's workout, exactly as the big button on the home screen starts it
function todayAct(noAnchor) {
  const k = dk(), t = S.profile.sched[new Date().getDay()];
  if (didOn(k) || restToday()) return null;
  if (t === '-') return noAnchor || (S.anchors || []).includes(k) ? null : ['⚓ עוגן של 2 דקות עכשיו', () => preStart('anchor')];
  return ['▶ להתחיל את האימון של היום', () => { if (inOverlay()) closeOverlay(); if (tab !== 'home') setTab('home'); const g = $('#go'); if (g) g.click(); else preStart(t === 'R' ? 'run' : 'strength'); }];
}
function miniAct() {
  const t = S.profile.sched[new Date().getDay()];
  return t !== '-' && !didOn(dk()) && !restToday() ? ['🛟 אין כוח? גרסת 5 דקות', () => preStart('mini')] : null;
}
// the test: start it when it is today, otherwise say when
function testActs() {
  if (effortHold('test')) return ['🩺 למה אין מבדק עכשיו', testInfoModal];
  const n = nextTestDay();
  return n.days <= 0 && S.profile.sched[new Date().getDay()] === 'S' && !didOn(dk())
    ? ['▶ להתחיל מבדק עכשיו', () => preStart('test')]
    : [`📊 המבדק הבא: ${testWhenTxt()}`, testInfoModal];
}
const statsAct = () => ['📈 שיאים, כושר וסטטיסטיקות', runStatsPage];
const freeRunAct = () => ['🛰️ לצאת לריצה חופשית', () => { if (inOverlay()) closeOverlay(); preStart('free'); }];
const paceAct = () => ['🎯 הקצבים שלי', paceSheet];
const levelAct = () => !S.flags.run20 && S.run.week <= RUN_PLAN.length ? ['🚀 הריצה קלה לי מדי: לקפוץ רמה', runLevelSheet] : null;
const sessionAct = (s, label) => { const i = S.sessions.indexOf(s); return i < 0 ? null : [label || `🔎 ${INFO_SESSION[s.type] || 'אימון'}: פרטים`, () => sessionDetail(i)]; };

// "why didn't you train that day": the same question the app asks the day after, for any missed day
function skipReasonFor(k) {
  const d = parseDk(k);
  modal(`<h2>מה קרה ב${dayLabel(d)}?</h2><p>היה יום ${TYPE_NAME[schedFor(d)[d.getDay()]]}. חולה או כאב: היום לא נחשב פספוס, והרצף מתעדכן. כל תשובה אחרת עוזרת להתאים את התוכנית.</p>
    <div class="cio wrapit">${SKIP_OPTS.map(([v, t]) => `<button class="chip" data-v="${v}">${t}</button>`).join('')}</div>
    <button class="btn ghost mt" id="sk">ביטול</button>`, m => {
    $('#sk', m).onclick = closeModal;
    $$('[data-v]', m).forEach(b => b.onclick = () => { closeModal(); onSkipReason(k, b.dataset.v); });
  });
}

// your pace ranges, in one place
function paceSheet() {
  const E = easyPace(), b = bestRun(2000), fromRuns = S.sessions.some(s => s.gps && s.gps.ep > 200 && s.gps.ep < 900);
  const fmt = s => `<bdi dir="ltr">${fmtPace(s)}</bdi>`;
  infoSheet('🎯 הקצבים שלך', `<p class="small">בדקות לקילומטר. ${fromRuns ? 'מחושב מקטעי הריצה הקלה ב-5 הריצות האחרונות.' : b ? 'מחושב ממבחן ה-2000 שלך.' : 'בינתיים הערכה. אחרי כמה ריצות עם GPS זה יהיה לפי הקצב שלך.'}</p>${infoList([
    `<b>ריצה קלה:</b> ${paceRangeTxt(phasePace({ k: 'run' }, E))}. אפשר לדבר במשפטים מלאים.`,
    `<b>טמפו:</b> ${paceRangeTxt(phasePace({ k: 'run', n: 'טמפו' }, E))}. "קשה בנוח", רק כמה מילים.`,
    b ? `<b>השיא שלך ב-2000 מ׳:</b> ${fmtDur(b)}, כלומר ${fmt(b / 2)} לק״מ.` : '',
    b ? `<b>צפי ל-3000 מ׳:</b> בערך ${fmtDur(Math.round(b * Math.pow(1.5, 1.06)))} (נוסחת Riegel). היעד: ${fmtDur(ELITE_GOAL.t3k)}.` : '',
    `<b>היעד לגיבוש:</b> 2000 מ׳ ב-${fmtDur(ELITE_GOAL.t2k)}, כלומר ${fmt(ELITE_GOAL.t2k / 2)} לק״מ.`
  ])}`, [inOverlay() ? null : freeRunAct()]);
}

// ---------- streak ----------
function infoStreak() {
  const ci = chainInfo();
  const inj = activeInjuries().filter(x => !NOT_INJURY(x));
  const injLine = !inj.length ? '' : inj.some(seriousInjury)
    ? '<b>עכשיו:</b> פציעה חזקה, אז הרצף מוקפא. הוא לא עולה ולא נשבר עד שמסמנים "החלמתי".'
    : '<b>עכשיו:</b> יש פציעה, אז ביום אימון הרצף נשמר רק עם האימון המותאם או עם 2 דקות עוגן.';
  infoSheet(`🔥 רצף: ${ci.chain}`, `<p>כמה ימי אימון עשית בלי שני פספוסים צמודים.</p>${infoList([
    'כל יום אימון מוסיף 1.',
    'יום מנוחה לא שובר את הרצף.',
    'פספוס אחד לא שובר. שני ימי אימון צמודים שפוספסו מאפסים את הרצף.',
    ci.consec === 1 ? '<b>שים לב:</b> פספסת את יום האימון האחרון. האימון הבא שומר על הרצף.' : '',
    injLine,
    `השיא שלך: <b>${ci.best}</b>.`,
    ST().freezes ? `🧊 יש לך <b>${ST().freezes}</b> ${ST().freezes === 1 ? 'הקפאה' : 'הקפאות'}: אם פספוס שני ברצף היה שובר את הרצף, הקפאה שומרת עליו לבד.` : '🧊 הקפאה מקבלים כשמגיעים ליעד רצף. היא שומרת על הרצף לבד ביום שהיה שובר אותו.',
    ST().goal ? `🎯 היעד שלך: <b>${ST().goal}</b> ימים. עוד ${Math.max(0, ST().goal - ci.chain)}.` : '🎯 עוד לא בחרת יעד רצף. בוחרים בכרטיס "השבוע" בבית.',
    'רצף נשבר? אם היה לפחות 3, אפשר להחזיר אותו: 2 אימונים ב-5 הימים שאחרי.'
  ])}`, [todayAct(), ci.consec >= 1 ? miniAct() : null]);
}

// ---------- elite phases ----------
function reqLines(req) {
  if (!req) return [];
  const cur = { pull: testedPull(), push: testedPush(), t2k: bestRun(2000) };
  const mark = ok => ok ? '✓ ' : '';
  return [
    req.run20 ? `${mark(!!S.flags.run20 || S.run.week > RUN_PLAN.length)}20 דקות ריצה רצופה (עכשיו: רמה ${Math.min(S.run.week, RUN_PLAN.length)} מתוך ${RUN_PLAN.length} בריצה-הליכה)` : '',
    req.pull ? `${mark(cur.pull >= req.pull)}${req.pull} מתח במבדק (עכשיו: ${cur.pull}${bestSetEver('pullup') > cur.pull ? ` · באימון: ${bestSetEver('pullup')}` : ''})` : '',
    req.push ? `${mark(cur.push >= req.push)}${req.push} שכיבות סמיכה במבדק (עכשיו: ${cur.push}${bestSetEver('pushup') > cur.push ? ` · באימון: ${bestSetEver('pushup')}` : ''})` : '',
    req.t2k ? `${mark(cur.t2k > 0 && cur.t2k <= req.t2k)}2000 מ׳ ב-${fmtDur(req.t2k)} או פחות (עכשיו: ${cur.t2k ? fmtDur(cur.t2k) : 'עוד לא נמדד'})` : ''
  ];
}
// what to do about the requirements that are still missing
function reqActs(req) {
  if (!req) return [];
  const t2 = bestRun(2000), out = [];
  if ((req.pull && testedPull() < req.pull) || (req.push && testedPush() < req.push)) out.push(testActs());
  if (req.run20 && !S.flags.run20 && S.run.week <= RUN_PLAN.length) out.push(levelAct());
  if (req.t2k && !(t2 > 0 && t2 <= req.t2k)) out.push(paceAct());
  return out;
}
function infoPhase(n) {
  const ph = elitePhase(), e = ELITE[n - 1];
  if (!e) return;
  const state = n < ph ? 'עברת את השלב הזה ✓' : n === ph ? 'זה השלב שלך עכשיו.' : 'השלב הזה עוד נעול.';
  const next = n === ph ? ELITE[ph] : null;
  const acts = reqActs(next ? next.req : n > ph ? e.req : null);
  if (tab !== 'progress') acts.push(['🎖️ כל הדרך לעילית', () => goTo('progress', '#eliteCard')]);
  infoSheet(`🎖️ שלב ${n}: ${e.name}`, `<p><b>${state}</b></p><p><span class="goal">${e.goal}</span></p>
    ${n > 1 && n > ph ? `<h3>כדי להגיע לכאן</h3>${infoList(reqLines(e.req))}` : ''}
    ${next ? `<h3>כדי לעלות לשלב ${next.n} (${next.name})</h3>${infoList(reqLines(next.req))}` : ''}
    <p class="small">עולים שלב רק לפי תוצאות של מבדקים, לא לפי הערכה. ${n === ph && !next ? 'זה השלב האחרון.' : ''}</p>`, acts);
}

// ---------- today ----------
function infoToday(tagText) {
  if (/הושלם/.test(tagText)) {
    const ses = S.sessions.filter(s => s.date === dk());
    return infoSheet('היום: הושלם ✓', '<p>עשית את האימון של היום. מה שנשאר זה מנוחה: השרירים מתחזקים בזמן ההתאוששות, לא בזמן האימון.</p>',
      [ses.length ? sessionAct(ses[ses.length - 1], '🔎 מה עשית היום') : null, ['📈 ההתקדמות שלך', () => goTo('progress')]]);
  }
  const rn = restToday();
  if (rn) return infoSheet(esc(rn.t), `<p>${esc(rn.why)}</p>${infoList(['היום לא נחשב פספוס, והרצף לא נשבר.', rn.sick ? 'אחרי חום או מחלה בגוף, האימונים הראשונים קלים יותר.' : ''])}`, []);
  if (/מבדק/.test(tagText)) return infoSheet('היום: מבדק', `<p>מקסימום מתח ומקסימום שכיבות סמיכה, אחרי חימום קצר. בערך 10 דקות.</p>${infoList(['מבדק בא כל 14 יום, במקום אימון כוח.', 'לפי התוצאה התוכנית קובעת כמה חזרות לעשות בכל סט.', 'רק תוצאות של מבדק מעלות שלב.'])}`,
    [['▶ להתחיל מבדק', () => preStart('test')], ['📊 איך המבדק עובד', testInfoModal]]);
  if (/ריצה/.test(tagText)) {
    const hr = homeRun, rb = hr ? hr.rb : buildRun();
    return infoSheet(`היום: ${esc(rb.title)}`, `<p>${esc(rb.desc || '')}</p>${infoList(['הריצות מתחלפות לאורך השבוע כדי לבנות גם סבולת וגם מהירות.', 'רוב הריצות צריכות להרגיש קלות: אפשר לדבר תוך כדי.'])}`,
      [hr && !hr.block ? ['🗺️ המסלול וכל האימון', () => todayRunSheet(hr.rb, hr.ch)] : null, todayAct(), paceAct()]);
  }
  if (/מנוחה/.test(tagText)) return infoSheet('היום: מנוחה', `<p>יום בלי אימון. כדי שההרגל יישאר, עושים 2 דקות של עוגן באותה שעה ובאותו מקום שבו מתאמנים.</p>${infoList(['העוגן לא מוסיף לרצף, אבל נספר בבניית ההרגל של 66 יום.', 'יום מנוחה לא שובר את הרצף, גם בלי עוגן.'])}`,
    [todayAct()]);
  const ab = abDay();
  infoSheet(`היום: אימון כוח ${ab}`, `<p><b>${AB_NAME[ab]}</b>, ובנוסף מתח ושכיבות סמיכה.</p>${infoList([
    'אימוני הכוח מתחלפים: A הוא רגליים, אגן וגב תחתון. B הוא כתפיים, ליבה ושורש כף יד.',
    'מתח ושכיבות סמיכה נמצאים בכל אימון, כי הם היעד העיקרי ודרישה בגיבוש.',
    'מספר החזרות נקבע לפי המבדק האחרון, קצת מתחת למקסימום.'
  ])}`, [['📋 מה יש באימון היום', () => strengthPreviewModal()], todayAct()]);
}

// ---------- a day (week strip, habit grid) ----------
function infoDay(k, habitIdx) {
  const d = parseDk(k), today = dk(), sched = schedFor(d)[d.getDay()];
  const ses = S.sessions.filter(s => s.date === k);
  const anc = (S.anchors || []).includes(k);
  const beforeStart = S.profile.start && k < S.profile.start;
  const missed = !beforeStart && k < today && !ses.length && !anc && sched !== '-' && !excused(k) && !covered(k);
  let lines = [], acts = [];
  if (beforeStart) lines.push('לפני שהתחלת את התוכנית.');
  else if (ses.length) ses.forEach(s => lines.push(`✓ ${INFO_SESSION[s.type] || 'אימון'}${s.gps && s.gps.dist ? ` · ${(s.gps.dist / 1000).toFixed(1)} ק״מ` : ''}${s.mins ? ` · ${s.mins} דקות` : ''}${s.partial ? ' · חלקי' : ''}${s.logged ? ' · נרשם ידנית' : ''}`));
  else if (anc) lines.push('⚓ עשית עוגן של 2 דקות.');
  else if (k > today) lines.push(`מתוכנן: ${TYPE_NAME[sched]}.`);
  else if (k === today) lines.push(sched === '-' ? 'היום מנוחה.' : `היום: ${TYPE_NAME[sched]}. עוד לא עשית.`);
  else if (sched === '-') lines.push('יום מנוחה.');
  else if (excused(k)) lines.push('🛌 יום שסומן כמוצדק, או פציעה חזקה. לא נחשב פספוס.');
  else if (covered(k)) lines.push('🧊 פספוס שנשמר: הקפאה או החזרת רצף. לא נחשב פספוס.');
  else if (injuredOn(k)) lines.push('🩹 יום אימון עם פציעה, בלי פעולה. נחשב פספוס.');
  else lines.push(`פספוס. בתוכנית: ${TYPE_NAME[sched]}.`);
  if (missed) lines.push('<span class="small">פספוס אחד לא שובר את הרצף. רק שני פספוסים צמודים.</span>');
  // what can be done about this day
  if (ses.length) ses.slice(-2).forEach(s => acts.push(sessionAct(s)));
  else if (k === today) acts.push(todayAct(), miniAct());
  else if (k > today) acts.push(['📅 לשנות את ימי האימון', () => goTo('settings', '#sSched')]);
  else if (missed) {
    if (daysAgo(k) <= 6) acts.push(['✍️ בעצם התאמנתי: לרשום', () => logOtherWorkout(k)]);
    const why = C().skips.find(s => s.d === k);
    if (why) lines.push(`<span class="small">סיבה שרשמת: ${(SKIP_OPTS.find(o => o[0] === why.v) || ['', why.v])[1]}</span>`);
    else acts.push(['🤒 הייתי חולה, כאב לי או משהו אחר', () => skipReasonFor(k)]);
  }
  const title = habitIdx != null ? `יום ${habitIdx + 1} מתוך 66` : dayLabel(d);
  infoSheet(title, `${habitIdx != null ? `<p class="small muted">${dayLabel(d)}</p>` : ''}${infoList(lines)}`, acts);
}

// ---------- stats (by their label) ----------
const STAT_INFO = {
  'ימי אימון': () => ['ימים שבהם עשית אימון: כוח, ריצה, גרסת 5 דקות, מבדק או אימון שרשמת ידנית.', 'שני אימונים באותו יום נספרים כיום אחד.'],
  'ימי עוגן': () => ['ימים שבהם עשית את 2 דקות העוגן.', 'העוגן לא מוסיף לרצף, אבל שומר על ההרגל ונספר ב-66 הימים.'],
  'שיא מתח': () => ['המספר הכי גבוה מכל המבדקים, כולל ההערכה מההתחלה.', `לעליית שלב נספר רק מבדק אמיתי עם מוט. השיא שלך במבדק: <b>${testedPull()}</b>.`],
  'שיא שכיבות': () => ['המספר הכי גבוה מכל המבדקים, כולל ההערכה מההתחלה.', `לעליית שלב נספר רק מבדק אמיתי. השיא שלך במבדק: <b>${testedPush()}</b>.`],
  'דקות': () => ['כמה דקות נמשך האימון.'],
  'סטים': () => ['כמה סטים סיימת באימון הזה.'],
  'שלב בריצה': () => [`השלב שלך בתוכנית ריצה-הליכה, מתוך ${RUN_PLAN.length}.`, 'עולים שלב אחרי 2 ריצות שהרגישו טוב.'],
  'מתח': () => ['כמה מתח נקיים עשית במבדק הזה.', 'החץ מראה את השינוי מהמבדק הקודם.'],
  'שכיבות': () => ['כמה שכיבות סמיכה נקיות עשית במבדק הזה.', 'החץ מראה את השינוי מהמבדק הקודם.'],
  'חתירות': () => ['כמה חתירות מתחת לשולחן עשית במבדק הזה.', 'זה במקום מתח, כשאין מוט.'],
  'ק״מ': () => ['המרחק שנמדד ב-GPS.'],
  'מרחק': () => ['המרחק שנמדד ב-GPS.'],
  'זמן תנועה': () => ['הזמן שבו זזת בפועל. עצירות לא נספרות.'],
  'זמן': () => ['הזמן שבו זזת בפועל. עצירות לא נספרות.'],
  'קצב': () => ['כמה זמן לוקח לך קילומטר, בממוצע על כל הריצה.', 'מספר קטן יותר = מהר יותר.'],
  'קצב /ק״מ': () => ['כמה זמן לוקח לך קילומטר, בממוצע.', 'מספר קטן יותר = מהר יותר.'],
  'קצב ממוצע': () => ['כמה זמן לוקח לך קילומטר, בממוצע על כל הריצה עד עכשיו.', 'מספר קטן יותר = מהר יותר.'],
  'קצב מתוקן שיפוע (GAP)': () => ['הקצב שהיה לך אילו כל הדרך הייתה במישור.', 'בעלייה הוא מהיר מהקצב האמיתי, ובירידה איטי ממנו. ככה משווים ריצות במסלולים שונים.'],
  'קצב בקטעי הריצה הקלה': () => ['הקצב הממוצע רק בקטעי הריצה הקלה, בלי הליכה ובלי קטעים מהירים.', 'ממנו האפליקציה מחשבת את קצב היעד שלך בריצות הבאות.'],
  'טיפוס מ׳': () => ['כמה מטרים עלית בסך הכל בעליות.'],
  'טיפוס': () => ['כמה מטרים עלית בסך הכל בעליות.'],
  'קדנס': () => ['כמה צעדים אתה עושה בדקה.', 'צעדים קצרים ומהירים יותר מורידים בדרך כלל עומס מהברכיים.'],
  'קדנס ממוצע': () => ['כמה צעדים אתה עושה בדקה.', 'צעדים קצרים ומהירים יותר מורידים בדרך כלל עומס מהברכיים. סביב 165-180 זה טווח טוב לרוב הרצים.'],
  'קדנס מקסימלי': () => ['הקדנס הכי גבוה ברגע אחד בריצה. בדרך כלל בקטע המהיר.'],
  'שעת התחלה': () => ['מתי התחלת את הריצה.'],
  'שעת סיום': () => ['מתי הריצה הסתיימה.'],
  'זמן כולל': () => ['כל הזמן מההתחלה ועד הסוף, כולל עצירות.'],
  'קלוריות (הערכה)': () => ['הערכה לפי המשקל, המרחק והשיפוע (משוואות ACSM).', 'המשקל מתעדכן בהגדרות.'],
  'מאמץ נתפס': () => ['כמה קשה זה הרגיש, מ-1 עד 10, לפי הדירוג שנתת בסוף הריצה.'],
  'עומס אימון': () => ['דקות האימון כפול כמה קשה היה.', 'מהעומס בונים את גרף הכושר והעייפות.'],
  'גובה מקס׳ / מינ׳': () => ['הנקודה הכי גבוהה והכי נמוכה במסלול, במטרים מעל פני הים.', 'גובה מ-GPS לא מדויק: בערך 10 מ׳ לכל כיוון.'],
  'שעות': () => ['שעות ריצה מתחילת השנה.'],
  'ריצות': () => ['מספר הריצות מתחילת השנה.']
};
// what each stat leads to (inStats: the tile is already on the run stats screen)
function statActs(key, inStats) {
  const run = ['ק״מ', 'מרחק', 'זמן', 'זמן תנועה', 'טיפוס', 'טיפוס מ׳', 'שעות', 'ריצות', 'עומס אימון', 'קדנס', 'קדנס ממוצע', 'קדנס מקסימלי'];
  if (key === 'ימי אימון') return [['📜 כל האימונים שלך', () => goTo('progress', '#histCard')], todayAct(true)];
  if (key === 'ימי עוגן') return [todayAct()];
  if (['שיא מתח', 'שיא שכיבות', 'מתח', 'שכיבות', 'חתירות'].includes(key)) return [testActs(), tab === 'progress' && !inOverlay() ? null : ['📈 ההתקדמות שלך', () => goTo('progress')]];
  if (key === 'שלב בריצה') return [levelAct()];
  if (/^קצב/.test(key)) return [paceAct()];
  if (run.includes(key)) return inStats ? [freeRunAct()] : $('#ov .ov-head') && !$('#ov .act') ? [] : [statsAct()];
  return [];
}
function statKey(tile) {
  const lab = tile.querySelector('span');
  if (!lab) return null;
  const t = lab.textContent.trim();
  if (STAT_INFO[t]) return t;
  return Object.keys(STAT_INFO).find(k => t.startsWith(k + ' ') || t.startsWith(k + '(')) || null; // "מתח +2", "חתירות (שיא)"
}
function infoStat(tile) {
  const b = tile.querySelector('b'), key = statKey(tile), val = b ? b.dataset.count || b.textContent : ''; // mid count-up the text is not the real number yet
  const inStats = !!tile.closest('#ov') && !!$('#ov .ov-head b') && $('#ov .ov-head b').textContent === 'התקדמות בריצה';
  infoSheet(`${esc(key)}${val ? `: ${esc(val.trim())}` : ''}`, infoList(STAT_INFO[key]()), statActs(key, inStats));
}

// ---------- run tiles: today's run on the home card, and the full sheet ----------
function infoRunSum(t) {
  if (t.closest('.rprev.compact')) { const hr = homeRun; if (hr && !hr.block) todayRunSheet(hr.rb, hr.ch); return; }
  // inside the full sheet or the preview: jump to the part the tile is about
  const box = t.closest('.ov-body, .modal') || document;
  const lab = (t.querySelector('span') || {}).textContent || '';
  const to = /ק״מ/.test(lab) && $('#tmap', box) ? $('#tmap', box) : $('.rp-list', box);
  if (to) to.scrollIntoView({ block: 'start' });
}
// best efforts inside one run, and distances with no record yet
function infoEffort(li) {
  // icons.js turns the medal emoji into <b class="medal mN">N</b>, so the rank comes from there
  const sp = li.querySelector('span'), md = sp && sp.querySelector('.medal'), rank = md ? +md.textContent : 0;
  const name = sp ? [...sp.childNodes].filter(n => n !== md).map(n => n.textContent).join('').replace(/[🥇🥈🥉]/gu, '').trim() : '';
  if (li.classList.contains('none')) return infoSheet(`${esc(name)}: עוד אין שיא`, '<p>השיאים נמדדים לבד: כל ריצה עם GPS נבדקת על כל המרחקים, והקטע הכי מהיר נשמר. לא צריך לרוץ בדיוק את המרחק הזה.</p>', [freeRunAct()]);
  const time = (li.querySelector(':scope > b') || {}).textContent || '';
  infoSheet(`${esc(name)}: ${esc(time)}`, infoList([
    `הקטע הכי מהיר של ${esc(name)} בתוך הריצה הזאת, גם אם הריצה הייתה ארוכה יותר.`,
    rank === 1 ? 'מדליית זהב: השיא האישי שלך במרחק הזה.' : rank === 2 ? 'מדליית כסף: הזמן השני הכי טוב שלך במרחק הזה.' : rank === 3 ? 'מדליית ארד: הזמן השלישי הכי טוב שלך.' : 'בלי מדליה: כבר היו לך 3 זמנים טובים יותר במרחק הזה.'
  ]), [statsAct()]);
}

// ---------- pull-up milestones and requirement rows ----------
function infoMilestone(n) {
  const m = MILESTONES.find(x => x.n === n); if (!m) return;
  const tp = testedPull(), bp = bestPull();
  const state = tp >= n ? `הגעת לזה במבדק ✓` : bp >= n ? 'לפי ההערכה מההתחלה כבר שם. המבדק הבא יאשר.' : `חסרים לך <b>${n - tp}</b> מתח.`;
  const hit = tp >= n ? S.sessions.find(s => s.test && !s.test.noBar && !s.test.noPull && s.test.pull >= n) : null;
  infoSheet(`${n} מתח: ${esc(m.t)}`, infoList([state, `עכשיו במבדק: <b>${tp}</b>.${bestSetEver('pullup') > tp ? ` באימון: <b>${bestSetEver('pullup')}</b>.` : ''}`, tp < n ? `המבדק הבא: ${testWhenTxt()}.` : '']),
    hit ? [sessionAct(hit, '🔎 המבדק שבו הגעת לזה')] : [testActs()]);
}
const REQ_INFO = {
  run20: () => ['ריצה של 20 דקות בלי הליכה.', `מגיעים לזה בסוף תוכנית ריצה-הליכה. אתה ברמה ${Math.min(S.run.week, RUN_PLAN.length)} מתוך ${RUN_PLAN.length}.`],
  pull: () => ['נספר רק מבדק עם מוט, לא אימון רגיל.', `המבדק הבא: ${testWhenTxt()}.`],
  push: () => ['נספר רק מבדק, לא אימון רגיל.', `המבדק הבא: ${testWhenTxt()}.`],
  t2k: () => ['הזמן הכי טוב שלך ל-2000 מ׳.', 'נמדד במבחן ריצה של 2000 מ׳, או בקטע הכי מהיר של 2000 מ׳ מתוך ריצה עם GPS.'],
  t3k: () => ['הזמן הכי טוב שלך ל-3000 מ׳.', 'נמדד בקטע הכי מהיר של 3000 מ׳ מתוך ריצה עם GPS.']
};
const REQ_ACT = { run20: () => levelAct(), pull: testActs, push: testActs, t2k: () => paceAct(), t3k: () => paceAct() };
function infoReq(li) {
  const key = li.dataset.req, f = REQ_INFO[key]; if (!f) return;
  const text = li.querySelector('span:last-child').innerHTML;
  infoSheet(text.split(':')[0], `<p>${text.includes(':') ? 'עכשיו / יעד:' + text.slice(text.indexOf(':') + 1) : ''}</p>${infoList(f())}`, li.classList.contains('got') ? [] : [REQ_ACT[key]()]);
}

// ---------- badges ----------
const BADGE_HOW = {
  first: () => 'מסיימים אימון אחד.',
  mini: () => 'עושים את גרסת 5 הדקות ביום קשה.',
  comeback: () => 'חוזרים להתאמן אחרי פספוס.',
  week: () => 'מתאמנים בכל ימי האימון של שבוע אחד, מראשון עד שבת.',
  ten: () => `10 ימי אימון. עכשיו: ${trainDays()}.`,
  quarter: () => `25 ימי אימון. עכשיו: ${trainDays()}.`,
  fifty: () => `50 ימי אימון. עכשיו: ${trainDays()}.`,
  record: () => 'שוברים שיא במבדק.',
  pull8: () => `8 מתח במבדק עם מוט. עכשיו: ${testedPull()}${bestSetEver('pullup') > testedPull() ? ` (באימון: ${bestSetEver('pullup')})` : ''}.`,
  pull15: () => `15 מתח במבדק עם מוט. עכשיו: ${testedPull()}${bestSetEver('pullup') > testedPull() ? ` (באימון: ${bestSetEver('pullup')})` : ''}.`,
  pull20: () => `20 מתח במבדק עם מוט. עכשיו: ${testedPull()}${bestSetEver('pullup') > testedPull() ? ` (באימון: ${bestSetEver('pullup')})` : ''}.`,
  pull30: () => `30 מתח במבדק עם מוט. עכשיו: ${testedPull()}${bestSetEver('pullup') > testedPull() ? ` (באימון: ${bestSetEver('pullup')})` : ''}.`,
  run20: () => '20 דקות ריצה רצופה, בסוף תוכנית ריצה-הליכה.',
  habit66: () => { const days = new Set(S.sessions.map(x => x.date).concat(S.anchors || [])).size; return `66 יום מההתחלה, עם לפחות 40 ימים של אימון או עוגן. עכשיו: יום ${Math.min(66, daysBetween(startDate(), new Date()) + 1)}, ${days} ימים עם אימון או עוגן.`; },
  gps1: () => 'רצים ריצה אחת עם GPS.',
  k5: () => 'רצים 5 ק״מ בריצת GPS אחת.',
  tt2k: () => 'עושים מבחן 2000 מ׳ ראשון.',
  el2: () => 'מגיעים לשלב 2, בנייה.',
  el3: () => 'מגיעים לשלב 3, כושר קרבי.',
  el4: () => 'מגיעים לשלב 4, עילית.'
};
// the shortest way to the badge from here
function badgeAct(id) {
  if (id === 'mini') return miniAct();
  if (id === 'record' || /^pull/.test(id)) return testActs();
  if (id === 'run20') return levelAct();
  if (id === 'gps1' || id === 'k5') return freeRunAct();
  if (id === 'tt2k') return paceAct();
  if (/^el/.test(id)) return ['🎖️ מה חסר לשלב הבא', () => goTo('progress', '#eliteCard')];
  return todayAct(true); // an anchor does not count toward training badges
}
function infoBadge(tile) {
  const text = tile.textContent.trim();
  const b = BADGES.slice().sort((x, y) => y.t.length - x.t.length).find(x => text.endsWith(x.t));
  if (!b) return;
  const got = S.badges[b.id];
  const that = got ? S.sessions.filter(s => s.date === got).pop() : null;
  infoSheet(`${b.i} ${esc(b.t)}`, `<p>${got ? `<b>קיבלת את התג הזה ✓</b> (${parseDk(got).getDate()}/${parseDk(got).getMonth() + 1})` : '<b>עוד לא קיבלת את התג הזה.</b>'}</p><p>איך מקבלים: ${(BADGE_HOW[b.id] || (() => ''))()}</p>`,
    [got ? (that ? sessionAct(that, '🔎 האימון של אותו יום') : null) : badgeAct(b.id)]);
}

// ---------- wiring ----------
const INFO_SEL = '[data-info], .card.hero > .tag, .week > div.day[data-k], .habit > i[data-k], .stat, .lgrid > div, .asum > div, .agrid > div, .phases > div, .ladder li[data-ms], .ladder li[data-req], .badge, .rp-sum > div, .effort li:not([data-idx])';
function infoTarget(el) {
  if (!el || !el.closest) return null;
  const t = el.closest(INFO_SEL);
  if (!t || t.closest('button, a, input, select, textarea, label, summary')) return null;
  if ((t.matches('.stat, .lgrid > div, .asum > div, .agrid > div')) && !statKey(t)) return null;
  if (t.matches('.rp-tl') && !homeRun) return null;
  return t;
}
function openInfo(t) {
  if (t.dataset.info === 'streak') return infoStreak();
  if (t.dataset.info === 'phase') return infoPhase(elitePhase());
  if (t.matches('.tag')) return infoToday(t.textContent);
  if (t.matches('.day')) return infoDay(t.dataset.k);
  if (t.matches('.habit > i')) return infoDay(t.dataset.k, +t.dataset.i);
  if (t.matches('.phases > div')) return infoPhase(parseInt(t.querySelector('b').textContent, 10));
  if (t.dataset.ms) return infoMilestone(+t.dataset.ms);
  if (t.dataset.req) return infoReq(t);
  if (t.matches('.badge')) return infoBadge(t);
  if (t.matches('.rp-sum > div, .rp-tl')) return infoRunSum(t);
  if (t.matches('.effort li')) return infoEffort(t);
  return infoStat(t);
}
document.addEventListener('click', e => {
  const t = infoTarget(e.target);
  if (!t) return;
  try { openInfo(t); } catch (err) { console.error(err); }
});
// the same press-in feedback that buttons have
document.addEventListener('pointerdown', e => { const t = infoTarget(e.target); if (t) t.classList.add('pressing'); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => document.addEventListener(ev, () => $$('.pressing').forEach(x => x.classList.remove('pressing')), true));

// Screen readers and keyboards: the tiles say they are buttons and open with Enter or Space.
// tabindex adds no look: a tap never shows the focus ring (it is :focus-visible only).
function markInfoTiles() {
  // v3.96: every input says what it is: the label in front of it, or its placeholder
  $$('input:not([type=hidden]), textarea, select').forEach(f => {
    if ((f.labels && f.labels.length) || f.hasAttribute('aria-label')) return;
    const l = f.previousElementSibling;
    if (l && l.tagName === 'LABEL') { if (f.id) l.htmlFor = f.id; else f.setAttribute('aria-label', l.textContent.trim()); }
    else { const p = f.getAttribute('placeholder') || (f.closest('.modal') && (f.closest('.modal').querySelector('h2, h3') || {}).textContent); if (p) f.setAttribute('aria-label', p.trim()); }
  });
  $$(INFO_SEL).forEach(t => { if (!t.hasAttribute('role') && infoTarget(t) === t) { t.setAttribute('role', 'button'); t.tabIndex = 0; } });
}
let markQueued = false;
new MutationObserver(() => { if (markQueued) return; markQueued = true; setTimeout(() => { markQueued = false; markInfoTiles(); }, 0); })
  .observe(document.body, { childList: true, subtree: true });
markInfoTiles();
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target && e.target.getAttribute && e.target.getAttribute('role') === 'button' && infoTarget(e.target) === e.target ? e.target : null;
  if (!t) return;
  e.preventDefault();
  try { openInfo(t); } catch (err) { console.error(err); }
});
