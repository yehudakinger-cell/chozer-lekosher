'use strict';
// Tiles that look like buttons (streak, phase, week days, habit squares, stats, milestones, badges)
// open a short sheet that explains them. Nothing here changes how they look: the click is delegated,
// and the only visual is the same small press-in that real buttons have.

const INFO_SESSION = { rehab: 'שיקום', fifa: 'חימום לפני כדורגל', strength: 'אימון כוח', run: 'ריצה', mini: 'גרסת 5 דקות', test: 'מבדק', free: 'ריצה חופשית', other: 'ספורט אחר' };
const dayLabel = d => `יום ${DAYNAMES[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`;
const infoList = items => `<ul class="notes">${items.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>`;

function infoSheet(title, body) {
  modal(`<h2>${title}</h2>${body}<button class="btn mt" id="infoOk">הבנתי</button>`, m => { $('#infoOk', m).onclick = () => closeModal(); });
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
    `השיא שלך: <b>${ci.best}</b>.`
  ])}`);
}

// ---------- elite phases ----------
function reqLines(req) {
  if (!req) return [];
  const cur = { pull: testedPull(), push: testedPush(), t2k: bestRun(2000) };
  const mark = ok => ok ? '✓ ' : '';
  return [
    req.run20 ? `${mark(!!S.flags.run20 || S.run.week > RUN_PLAN.length)}20 דקות ריצה רצופה (עכשיו: שלב ${Math.min(S.run.week, RUN_PLAN.length)} מתוך ${RUN_PLAN.length} בריצה-הליכה)` : '',
    req.pull ? `${mark(cur.pull >= req.pull)}${req.pull} מתח במבדק (עכשיו: ${cur.pull})` : '',
    req.push ? `${mark(cur.push >= req.push)}${req.push} שכיבות סמיכה במבדק (עכשיו: ${cur.push})` : '',
    req.t2k ? `${mark(cur.t2k > 0 && cur.t2k <= req.t2k)}2000 מ׳ ב-${fmtDur(req.t2k)} או פחות (עכשיו: ${cur.t2k ? fmtDur(cur.t2k) : 'עוד לא נמדד'})` : ''
  ];
}
function infoPhase(n) {
  const ph = elitePhase(), e = ELITE[n - 1];
  if (!e) return;
  const state = n < ph ? 'עברת את השלב הזה ✓' : n === ph ? 'זה השלב שלך עכשיו.' : 'השלב הזה עוד נעול.';
  const next = n === ph ? ELITE[ph] : null;
  infoSheet(`🎖️ שלב ${n}: ${e.name}`, `<p><b>${state}</b></p><p><span class="goal">${e.goal}</span></p>
    ${n > 1 && n > ph ? `<h3>כדי להגיע לכאן</h3>${infoList(reqLines(e.req))}` : ''}
    ${next ? `<h3>כדי לעלות לשלב ${next.n} (${next.name})</h3>${infoList(reqLines(next.req))}` : ''}
    <p class="small">עולים שלב רק לפי תוצאות של מבדקים, לא לפי הערכה. ${n === ph && !next ? 'זה השלב האחרון.' : ''}</p>`);
}

// ---------- today ----------
function infoToday(tagText) {
  if (/הושלם/.test(tagText)) return infoSheet('היום: הושלם ✓', '<p>עשית את האימון של היום. מה שנשאר זה מנוחה: השרירים מתחזקים בזמן ההתאוששות, לא בזמן האימון.</p>');
  if (/מבדק/.test(tagText)) return infoSheet('היום: מבדק', `<p>מקסימום מתח ומקסימום שכיבות סמיכה, אחרי חימום קצר. בערך 10 דקות.</p>${infoList(['מבדק בא כל 14 יום, במקום אימון כוח.', 'לפי התוצאה התוכנית קובעת כמה חזרות לעשות בכל סט.', 'רק תוצאות של מבדק מעלות שלב.'])}`);
  if (/ריצה/.test(tagText)) {
    const rb = buildRun();
    return infoSheet(`היום: ${esc(rb.title)}`, `<p>${esc(rb.desc || '')}</p>${infoList(['הריצות מתחלפות לאורך השבוע כדי לבנות גם סבולת וגם מהירות.', 'רוב הריצות צריכות להרגיש קלות: אפשר לדבר תוך כדי.'])}`);
  }
  if (/מנוחה/.test(tagText)) return infoSheet('היום: מנוחה', `<p>יום בלי אימון. כדי שההרגל יישאר, עושים 2 דקות של עוגן באותה שעה ובאותו מקום שבו מתאמנים.</p>${infoList(['העוגן לא מוסיף לרצף, אבל נספר בבניית ההרגל של 66 יום.', 'יום מנוחה לא שובר את הרצף, גם בלי עוגן.'])}`);
  const ab = abDay();
  infoSheet(`היום: אימון כוח ${ab}`, `<p><b>${AB_NAME[ab]}</b>, ובנוסף מתח ושכיבות סמיכה.</p>${infoList([
    'אימוני הכוח מתחלפים: A הוא רגליים, אגן וגב תחתון. B הוא כתפיים, ליבה ושורש כף יד.',
    'מתח ושכיבות סמיכה נמצאים בכל אימון, כי הם היעד העיקרי ודרישה בגיבוש.',
    'מספר החזרות נקבע לפי המבדק האחרון, קצת מתחת למקסימום.'
  ])}`);
}

// ---------- a day (week strip, habit grid) ----------
function infoDay(k, habitIdx) {
  const d = parseDk(k), today = dk(), sched = schedFor(d)[d.getDay()];
  const ses = S.sessions.filter(s => s.date === k);
  const anc = (S.anchors || []).includes(k);
  const beforeStart = S.profile.start && k < S.profile.start;
  let lines = [];
  if (beforeStart) lines.push('לפני שהתחלת את התוכנית.');
  else if (ses.length) ses.forEach(s => lines.push(`✓ ${INFO_SESSION[s.type] || 'אימון'}${s.gps && s.gps.dist ? ` · ${(s.gps.dist / 1000).toFixed(1)} ק״מ` : ''}${s.mins ? ` · ${s.mins} דקות` : ''}${s.partial ? ' · חלקי' : ''}${s.logged ? ' · נרשם ידנית' : ''}`));
  else if (anc) lines.push('⚓ עשית עוגן של 2 דקות.');
  else if (k > today) lines.push(`מתוכנן: ${TYPE_NAME[sched]}.`);
  else if (k === today) lines.push(sched === '-' ? 'היום מנוחה.' : `היום: ${TYPE_NAME[sched]}. עוד לא עשית.`);
  else if (sched === '-') lines.push('יום מנוחה.');
  else if (excused(k)) lines.push('🛌 יום שסומן כמוצדק, או פציעה חזקה. לא נחשב פספוס.');
  else if (injuredOn(k)) lines.push('🩹 יום אימון עם פציעה, בלי פעולה. נחשב פספוס.');
  else lines.push(`פספוס: היה מתוכנן ${TYPE_NAME[sched]}.`);
  if (!beforeStart && k < today && !ses.length && sched !== '-' && !excused(k)) lines.push('<span class="small">פספוס אחד לא שובר את הרצף. רק שני פספוסים צמודים.</span>');
  const title = habitIdx != null ? `יום ${habitIdx + 1} מתוך 66` : dayLabel(d);
  infoSheet(title, `${habitIdx != null ? `<p class="small muted">${dayLabel(d)}</p>` : ''}${infoList(lines)}`);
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
  'מרחק': () => ['המרחק שרצת השבוע, לפי ה-GPS.'],
  'זמן תנועה': () => ['הזמן שבו זזת בפועל. עצירות לא נספרות.'],
  'זמן': () => ['זמן הריצה השבוע, בלי עצירות.'],
  'קצב /ק״מ': () => ['כמה זמן לוקח לך קילומטר, בממוצע.', 'מספר קטן יותר = מהר יותר.'],
  'קצב ממוצע': () => ['כמה זמן לוקח לך קילומטר, בממוצע על כל הריצה עד עכשיו.', 'מספר קטן יותר = מהר יותר.'],
  'טיפוס מ׳': () => ['כמה מטרים עלית בסך הכל בעליות.'],
  'טיפוס': () => ['כמה מטרים עלית בסך הכל בעליות.'],
  'קדנס': () => ['כמה צעדים אתה עושה בדקה.', 'צעדים קצרים ומהירים יותר מורידים בדרך כלל עומס מהברכיים.'],
  'שעות': () => ['שעות ריצה מתחילת השנה.'],
  'ריצות': () => ['מספר הריצות מתחילת השנה.']
};
function statKey(tile) {
  const lab = tile.querySelector('span');
  if (!lab) return null;
  const t = lab.textContent.trim();
  if (STAT_INFO[t]) return t;
  return Object.keys(STAT_INFO).find(k => t.startsWith(k + ' ') || t.startsWith(k + '(')) || null; // "מתח +2", "חתירות (שיא)"
}
function infoStat(tile) {
  const key = statKey(tile), val = (tile.querySelector('b') || {}).textContent || '';
  infoSheet(`${esc(key)}${val ? `: ${esc(val.trim())}` : ''}`, infoList(STAT_INFO[key]()));
}

// ---------- pull-up milestones and requirement rows ----------
function infoMilestone(n) {
  const m = MILESTONES.find(x => x.n === n); if (!m) return;
  const tp = testedPull(), bp = bestPull();
  const state = tp >= n ? `הגעת לזה במבדק ✓` : bp >= n ? 'לפי ההערכה מההתחלה כבר שם. המבדק הבא יאשר.' : `חסרים לך <b>${n - tp}</b> מתח.`;
  const tl = testDaysLeft();
  infoSheet(`${n} מתח: ${esc(m.t)}`, infoList([state, `עכשיו במבדק: <b>${tp}</b>.`, tp < n ? (tl > 0 ? `המבדק הבא בעוד ${tl} ימים.` : 'הגיע זמן מבדק. הוא נמצא בבית, ב"עוד אפשרויות".') : '']));
}
const REQ_INFO = {
  run20: () => ['ריצה של 20 דקות בלי הליכה.', `מגיעים לזה בסוף תוכנית ריצה-הליכה. אתה בשלב ${Math.min(S.run.week, RUN_PLAN.length)} מתוך ${RUN_PLAN.length}.`],
  pull: () => ['נספר רק מבדק עם מוט, לא אימון רגיל.', testDaysLeft() > 0 ? `המבדק הבא בעוד ${testDaysLeft()} ימים.` : 'הגיע זמן מבדק. הוא נמצא בבית, ב"עוד אפשרויות".'],
  push: () => ['נספר רק מבדק, לא אימון רגיל.', testDaysLeft() > 0 ? `המבדק הבא בעוד ${testDaysLeft()} ימים.` : 'הגיע זמן מבדק. הוא נמצא בבית, ב"עוד אפשרויות".'],
  t2k: () => ['הזמן הכי טוב שלך ל-2000 מ׳.', 'נמדד במבחן ריצה של 2000 מ׳, או בקטע הכי מהיר של 2000 מ׳ מתוך ריצה עם GPS.'],
  t3k: () => ['הזמן הכי טוב שלך ל-3000 מ׳.', 'נמדד בקטע הכי מהיר של 3000 מ׳ מתוך ריצה עם GPS.']
};
function infoReq(li) {
  const key = li.dataset.req, f = REQ_INFO[key]; if (!f) return;
  const text = li.querySelector('span:last-child').innerHTML;
  infoSheet(text.split(':')[0], `<p>${text.includes(':') ? 'עכשיו / יעד:' + text.slice(text.indexOf(':') + 1) : ''}</p>${infoList(f())}`);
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
  pull8: () => `8 מתח במבדק עם מוט. עכשיו: ${testedPull()}.`,
  pull15: () => `15 מתח במבדק עם מוט. עכשיו: ${testedPull()}.`,
  pull20: () => `20 מתח במבדק עם מוט. עכשיו: ${testedPull()}.`,
  pull30: () => `30 מתח במבדק עם מוט. עכשיו: ${testedPull()}.`,
  run20: () => '20 דקות ריצה רצופה, בסוף תוכנית ריצה-הליכה.',
  habit66: () => { const days = new Set(S.sessions.map(x => x.date).concat(S.anchors || [])).size; return `66 יום מההתחלה, עם לפחות 40 ימים של אימון או עוגן. עכשיו: יום ${Math.min(66, daysBetween(startDate(), new Date()) + 1)}, ${days} ימים עם אימון או עוגן.`; },
  gps1: () => 'רצים ריצה אחת עם GPS.',
  k5: () => 'רצים 5 ק״מ בריצת GPS אחת.',
  tt2k: () => 'עושים מבחן 2000 מ׳ ראשון.',
  el2: () => 'מגיעים לשלב 2, בנייה.',
  el3: () => 'מגיעים לשלב 3, כושר קרבי.',
  el4: () => 'מגיעים לשלב 4, עילית.'
};
function infoBadge(tile) {
  const text = tile.textContent.trim();
  const b = BADGES.slice().sort((x, y) => y.t.length - x.t.length).find(x => text.endsWith(x.t));
  if (!b) return;
  const got = S.badges[b.id];
  infoSheet(`${b.i} ${esc(b.t)}`, `<p>${got ? `<b>קיבלת את התג הזה ✓</b> (${parseDk(got).getDate()}/${parseDk(got).getMonth() + 1})` : '<b>עוד לא קיבלת את התג הזה.</b>'}</p><p>איך מקבלים: ${(BADGE_HOW[b.id] || (() => ''))()}</p>`);
}

// ---------- wiring ----------
const INFO_SEL = '[data-info], .card.hero > .tag, .week > div.day[data-k], .habit > i[data-k], .stat, .lgrid > div, .asum > div, .phases > div, .ladder li[data-ms], .ladder li[data-req], .badge';
function infoTarget(el) {
  if (!el || !el.closest) return null;
  const t = el.closest(INFO_SEL);
  if (!t || t.closest('button, a, input, select, textarea, label, summary')) return null;
  if ((t.matches('.stat, .lgrid > div, .asum > div')) && !statKey(t)) return null;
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
  $$(INFO_SEL).forEach(t => { if (!t.hasAttribute('role') && infoTarget(t) === t) { t.setAttribute('role', 'button'); t.tabIndex = 0; } });
}
let markQueued = false;
new MutationObserver(() => { if (markQueued) return; markQueued = true; requestAnimationFrame(() => { markQueued = false; markInfoTiles(); }); })
  .observe(document.body, { childList: true, subtree: true });
markInfoTiles();
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target && e.target.getAttribute && e.target.getAttribute('role') === 'button' && infoTarget(e.target) === e.target ? e.target : null;
  if (!t) return;
  e.preventDefault();
  try { openInfo(t); } catch (err) { console.error(err); }
});
