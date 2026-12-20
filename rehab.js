// Staged rehab and return to play (v3.52).
// Every active injury moves through 5 stages. Each stage has exercises for the injured area and self-check
// criteria for moving on: criteria, not the calendar, decide (return-to-sport consensus, Ardern 2016;
// "control to chaos" continuum for football, Taberner 2019). Pain rule in every stage: up to 3 of 10 during
// the exercise, settled by the next morning, is fine; tendons may go up to 5 of 10 (pain-monitoring model,
// Silbernagel 2007). More than that means one stage back.
// After the last stage, the area's prevention exercises stay in every strength session for 6 weeks: a
// previous injury is the strongest risk factor for the next one (Hägglund 2006).

const REHAB_STAGES = [
  { n: 'הגנה', d: 'האזור מחלים. תנועה עדינה בלי כאב, ושאר הגוף ממשיך להתאמן.' },
  { n: 'טווח ושליטה', d: 'מחזירים תנועה מלאה ושליטה, בעומס קל.' },
  { n: 'חיזוק', d: 'מעמיסים על האזור בהדרגה, 3-4 פעמים בשבוע. כאן נבנה הכוח שמונע את הפציעה הבאה.' },
  { n: 'חזרה למגרש', up: 'חזרה לתרגילים המלאים', d: 'ריצה, האצות, קפיצות ושינויי כיוון: מתנועה מתוכננת לתנועה של משחק.', dUp: 'חוזרים בהדרגה לתרגילים המלאים של האימון.' },
  { n: 'חזרה מלאה', d: 'אימון מלא, ואחריו משחק. תרגילי המניעה של האזור ממשיכים.' }
];
const STAGE_MIN_DAYS = 2; // at least one "next morning" check per stage
const LAST_PASS = ['אימון מלא (או אימון קבוצה) בלי כאב', 'למחרת בבוקר לא מחמיר'];

// one rehab exercise: sets x reps, or sets x seconds for timed exercises
function rx(ex, sets, n, note) {
  const o = { ex, sets, rest: 20 };
  if (EX[ex] && EX[ex].type === 'time') { o.secs = n; if (EX[ex].perSide) o.sides = true; } else o.reps = n;
  if (note) o.note = note;
  return o;
}
const RUN_ON = [rx('fifarun', 1, 120), rx('fifacut', 2, 60)];

// st: exercises of stages 1-4 (stage 5 does the prevention exercises). pass: what must be true to leave stages 1-4.
const REHAB = {
  ankle: { n: 'קרסול', st: [
    [rx('anklealpha', 2, 45), rx('shortfoot', 1, 8)],
    [rx('anklealpha', 1, 45), rx('balance', 3, 30), rx('calf', 2, 12, 'על שתי הרגליים'), rx('shortfoot', 1, 10)],
    [rx('balance', 3, 30, 'קל? עיניים עצומות'), rx('calf', 3, 12, 'כשקל: על הרגל הפצועה בלבד'), rx('soleus', 2, 12), rx('stepdown', 2, 8)],
    [rx('hopstick', 3, 5), rx('pogo', 2, 20), rx('balance', 2, 30)].concat(RUN_ON)
  ], pass: [
    ['הולכים בלי לצלוע', 'הנפיחות יורדת מיום ליום', 'כתיבת אותיות בלי כאב חד'],
    ['עומדים על הרגל הפצועה 30 שניות', 'הרמות עקב על שתי הרגליים בלי כאב', 'טווח התנועה כמעט כמו בצד השני'],
    ['20 הרמות עקב על הרגל הפצועה לבד', '30 שניות על רגל אחת בעיניים עצומות', '10 דקות ריצה קלה בלי כאב'],
    ['ניתורים ונחיתות על הרגל הפצועה בלי כאב', 'ספרינט ושינויי כיוון בלי כאב ובלי פחד', 'למחרת אין נפיחות']
  ], prevent: ['balance', 'hopstick'], src: 'Vuurberg 2018; Hupperets 2009' },
  hamstring: { n: 'ירך אחורית', st: [
    [rx('bridge', 3, 8, 'טווח קטן, החזקה של 3 שניות למעלה, בלי כאב'), rx('deadbug', 2, 6)],
    [rx('extender', 2, 8), rx('bridge', 3, 10), rx('slbridge', 2, 6, 'רק אם הגשר הרגיל לא כואב')],
    [rx('extender', 2, 10), rx('slbridge', 3, 10), rx('slrdl', 3, 8), rx('nordic', 2, 3, 'ירידה של חצי דרך בלבד')],
    [rx('nordic', 2, 4), rx('slrdl', 3, 10)].concat(RUN_ON)
  ], pass: [
    ['הולכים רגיל בלי כאב', 'גשר על שתי רגליים בלי כאב'],
    ['יישור ברך בשכיבה כמעט עד הסוף, בלי כאב', 'המתיחה מרגישה כמעט כמו בצד השני'],
    ['גשר על רגל אחת: אותו מספר חזרות כמו בצד הבריא', '15 דקות ריצה קלה בלי כאב', 'האצות ב-70% מהמהירות בלי כאב'],
    ['ספרינט במאמץ מלא בלי כאב ובלי חשש', 'נורדי בלי כאב', 'בעיטה ארוכה בלי כאב']
  ], prevent: ['nordic', 'slrdl'], src: 'Askling 2013; van Dyk 2019' },
  groin: { n: 'מפשעה', st: [
    [rx('addsqueeze', 3, 5, 'לחיצה בחצי כוח, בלי כאב')],
    [rx('addsqueeze', 3, 8), rx('sideleg', 2, 12), rx('bridge', 2, 10)],
    [rx('copenhagen', 2, 5, 'גרסה קצרה: הברך על הספסל'), rx('addsqueeze', 2, 8), rx('sideleg', 3, 12), rx('split', 2, 8)],
    [rx('copenhagen', 3, 6), rx('kneedrive', 2, 5)].concat(RUN_ON)
  ], pass: [
    ['הולכים רגיל בלי כאב', 'לחיצה בין הברכיים כמעט בלי כאב'],
    ['לחיצה חזקה בין הברכיים בלי כאב', 'הרמת רגל בצד בלי כאב'],
    ['קופנהגן קצר בלי כאב', '15 דקות ריצה קלה בלי כאב'],
    ['בעיטה חזקה בלי כאב', 'שינויי כיוון בספרינט בלי כאב']
  ], prevent: ['copenhagen', 'addsqueeze'], src: 'Hölmich 1999; Harøy 2019' },
  quad: { n: 'ירך קדמית / כופף ירך', st: [
    [rx('wallsit', 3, 20, 'רק אם לא כואב'), rx('bridge', 2, 10)],
    [rx('wallsit', 3, 30), rx('squat', 2, 10), rx('kneedrive', 2, 5)],
    [rx('split', 3, 8), rx('stepdown', 2, 8), rx('kneedrive', 3, 5), rx('revnordic', 2, 3, 'טווח קטן')],
    [rx('revnordic', 2, 5), rx('split', 3, 10)].concat(RUN_ON)
  ], pass: [
    ['הולכים רגיל בלי כאב', 'מרימים ברך בלי כאב'],
    ['סקוואט עמוק בלי כאב', 'מתיחת ירך קדמית כמעט כמו בצד השני'],
    ['לאנג׳ ונורדי הפוך בלי כאב', '15 דקות ריצה קלה בלי כאב'],
    ['ספרינט מלא בלי כאב', 'בעיטה חזקה בלי כאב']
  ], prevent: ['revnordic', 'kneedrive'], src: 'Ekstrand 2011; Taberner 2019' },
  patella: { n: 'ברך קדמית / גיד הפיקה', tendon: true, st: [
    [rx('wallsit', 4, 30, 'מוריד כאב בגיד (Rio 2015). עד 5 מתוך 10.'), rx('bridge', 2, 12)],
    [rx('wallsit', 4, 45), rx('bridge', 3, 12), rx('sideleg', 2, 12)],
    [rx('split', 3, 8, 'ירידה של 3 שניות'), rx('stepdown', 3, 8), rx('wallsit', 2, 45), rx('sideleg', 2, 15)],
    [rx('hopstick', 3, 5), rx('pogo', 2, 20), rx('stepdown', 2, 10), rx('fifacut', 2, 60)]
  ], pass: [
    ['מדרגות עם כאב של עד 3 מתוך 10'],
    ['ישיבה על הקיר 45 שניות, כאב עד 3 מתוך 10'],
    ['ירידה ממדרגה 10 פעמים בשליטה', '15 דקות ריצה קלה בלי כאב', 'למחרת לא מחמיר'],
    ['קפיצות ונחיתות עם כאב של עד 3', 'למחרת לא מחמיר']
  ], prevent: ['stepdown', 'wallsit'], src: 'Rio 2015; Malliaras 2015' },
  knee: { n: 'ברך', st: [
    [rx('bridge', 2, 10), rx('sideleg', 2, 10)],
    [rx('wallsit', 3, 30), rx('balance', 3, 30), rx('bridge', 3, 12)],
    [rx('split', 3, 8), rx('stepdown', 3, 8), rx('balance', 3, 30), rx('sideleg', 2, 15)],
    [rx('hopstick', 3, 5), rx('pogo', 2, 20)].concat(RUN_ON)
  ], pass: [
    ['הולכים בלי לצלוע', 'הנפיחות יורדת'],
    ['הברך מתיישרת ומתכופפת כמעט כמו בצד השני', 'עמידה על הרגל הפצועה 30 שניות'],
    ['ירידה ממדרגה 10 פעמים בלי שהברך קורסת פנימה', '15 דקות ריצה קלה בלי כאב'],
    ['ניתורים ונחיתות על רגל אחת בלי כאב', 'שינויי כיוון בלי כאב ובלי תחושה שהברך "בורחת"']
  ], prevent: ['stepdown', 'hopstick'], src: 'Webster & Hewett 2018' },
  calf: { n: 'שוק אחורית / אכילס', tendon: true, st: [
    [rx('anklealpha', 1, 45), rx('calf', 2, 10, 'טווח קטן, שתי רגליים')],
    [rx('calf', 3, 12), rx('soleus', 2, 12)],
    [rx('calf', 3, 15, 'כשקל: על הרגל הפצועה בלבד'), rx('soleus', 3, 15), rx('heeldrop', 3, 10)],
    [rx('pogo', 3, 20), rx('hopstick', 2, 5), rx('heeldrop', 2, 12), rx('fifarun', 1, 120)]
  ], pass: [
    ['הולכים בלי לצלוע'],
    ['הרמות עקב על שתי הרגליים בלי כאב', 'הליכה מהירה בלי כאב'],
    ['20 הרמות עקב על הרגל הפצועה לבד', '15 דקות ריצה קלה בלי כאב'],
    ['קפיצות פוגו וספרינט בלי כאב', 'למחרת בבוקר הגיד לא נוקשה יותר מהרגיל']
  ], prevent: ['soleus', 'heeldrop'], src: 'Silbernagel 2007; Alfredson 1998; Dorn 2012' },
  shin: { n: 'שוק קדמית', st: [
    [rx('calf', 2, 12), rx('tibraise', 2, 12), rx('shortfoot', 1, 8)],
    [rx('calf', 3, 15), rx('tibraise', 2, 15), rx('soleus', 2, 12)],
    [rx('soleus', 3, 15), rx('calf', 3, 15, 'על רגל אחת'), rx('tibraise', 3, 15), rx('heeldrop', 2, 10)],
    [rx('pogo', 2, 20), rx('hopstick', 2, 5), rx('soleus', 2, 15)]
  ], pass: [
    ['הולכים בלי כאב', 'לחיצה על העצם לא כואבת בנקודה אחת (אם כן: רופא, חשד לשבר מאמץ)'],
    ['הליכה מהירה 30 דקות בלי כאב', 'קפיצה במקום 10 פעמים בלי כאב'],
    ['20 הרמות עקב על כל רגל', 'ריצה-הליכה של 20 דקות בלי כאב, ולמחרת בלי כאב'],
    ['30 דקות ריצה בלי כאב', 'קפיצות בלי כאב']
  ], prevent: ['tibraise', 'soleus'], src: 'Warden 2014; Gabbett 2016' },
  foot: { n: 'כף רגל', st: [
    [rx('shortfoot', 2, 8), rx('anklealpha', 1, 45)],
    [rx('shortfoot', 2, 10), rx('calf', 2, 12), rx('balance', 2, 30)],
    [rx('calf', 3, 12, 'מגבת מגולגלת מתחת לאצבעות, 3 שניות למעלה ו-3 למטה (Rathleff 2015)'), rx('shortfoot', 2, 12), rx('heeldrop', 2, 10), rx('balance', 2, 30)],
    [rx('pogo', 2, 20), rx('hopstick', 2, 5), rx('calf', 2, 15)]
  ], pass: [
    ['הולכים בלי לצלוע'],
    ['צעדים ראשונים בבוקר כמעט בלי כאב', 'הרמות עקב על שתי רגליים בלי כאב'],
    ['15 הרמות עקב על רגל אחת', '15 דקות ריצה קלה בלי כאב'],
    ['קפיצות וספרינט בלי כאב', 'למחרת לא מחמיר']
  ], prevent: ['shortfoot', 'calf'], src: 'Rathleff 2015' },
  hip: { n: 'ירך / אגן', st: [
    [rx('bridge', 2, 10), rx('sideleg', 2, 10)],
    [rx('bridge', 3, 12), rx('sideleg', 3, 12), rx('deadbug', 2, 8)],
    [rx('slbridge', 3, 10), rx('split', 3, 8), rx('stepdown', 2, 8), rx('sideleg', 2, 15)],
    [rx('hopstick', 2, 5)].concat(RUN_ON)
  ], pass: [
    ['הולכים בלי לצלוע'],
    ['גשר והרמת רגל בצד בלי כאב', 'שוכבים על הצד בלי כאב'],
    ['גשר על רגל אחת ולאנג׳ בלי כאב', '15 דקות ריצה קלה בלי כאב'],
    ['ספרינט ושינויי כיוון בלי כאב']
  ], prevent: ['sideleg', 'slbridge'], src: 'Mellor 2018' },
  back: { n: 'גב תחתון', st: [
    [rx('catcamel', 1, 6), rx('curlup', 1, 5, 'כל חזרה: החזקה של 8 שניות')],
    [rx('catcamel', 1, 6), rx('curlup', 1, 6, 'החזקה של 8 שניות'), rx('sideplank', 1, 20), rx('birddog', 1, 6, 'החזקה של 8 שניות')],
    [rx('curlup', 1, 6), rx('sideplank', 1, 30), rx('birddog', 1, 6), rx('bridge', 3, 12), rx('deadbug', 2, 8)],
    [rx('plank', 2, 30), rx('slrdl', 2, 8), rx('carry', 2, 40), rx('split', 2, 8)]
  ], pass: [
    ['קמים מהמיטה ומתלבשים בלי כאב חזק', 'הליכה של 10 דקות לא מחמירה'],
    ['שלושת תרגילי McGill בלי כאב', 'יושבים 30 דקות בלי שהכאב מחמיר'],
    ['גשר ודד באג בלי כאב', '15 דקות ריצה קלה בלי כאב'],
    ['כריעה, הרמה וסיבוב בלי כאב', 'בעיטה חזקה בלי כאב']
  ], prevent: ['birddog', 'sideplank'], src: 'McGill 2007' },
  core: { n: 'בטן', st: [
    [rx('deadbug', 2, 6, 'טווח קטן')],
    [rx('deadbug', 2, 8), rx('curlup', 1, 5), rx('sideplank', 1, 20)],
    [rx('plank', 2, 30), rx('sideplank', 2, 30), rx('deadbug', 2, 10)],
    [rx('plank', 2, 40), rx('carry', 2, 40), rx('fifarun', 1, 120)]
  ], pass: [
    ['צוחקים, משתעלים ונושמים עמוק בלי כאב חד'],
    ['דד באג בלי כאב'],
    ['פלאנק 30 שניות בלי כאב', 'ריצה קלה בלי כאב'],
    ['בעיטה וספרינט בלי כאב']
  ], prevent: ['plank', 'sideplank'], src: 'Taberner 2019' },
  shoulder: { n: 'כתף', up: true, st: [
    [rx('extrot', 2, 10, 'בלי משקל'), rx('yraise', 1, 10, 'טווח קטן')],
    [rx('extrot', 2, 12), rx('yraise', 2, 12), rx('pushplus', 2, 10, 'על הקיר בעמידה')],
    [rx('extrot', 3, 12, 'עם בקבוק'), rx('pushplus', 3, 10), rx('scappull', 2, 6), rx('tablerow', 2, 8)],
    [rx('pushup', 3, 8), rx('negative', 2, 3), rx('pike', 2, 5)]
  ], pass: [
    ['מרימים את היד עד גובה הכתף בלי כאב'],
    ['מרימים יד מעל הראש בלי כאב', 'סיבוב חיצוני בלי כאב'],
    ['שכיבות סמיכה על הברכיים בלי כאב', 'תלייה של 15 שניות בלי כאב'],
    ['מתח ושכיבות סמיכה מלאות בלי כאב', 'למחרת לא מחמיר']
  ], prevent: ['extrot', 'yraise'], src: 'Cools 2015' },
  upper: { n: 'צוואר / גב עליון', up: true, st: [
    [rx('yraise', 2, 8, 'טווח קטן'), rx('neckiso', 1, 3, 'לחץ קל מאוד')],
    [rx('yraise', 2, 12), rx('extrot', 2, 12), rx('neckiso', 2, 4)],
    [rx('yraise', 3, 12), rx('scappull', 2, 6), rx('tablerow', 2, 10), rx('neckiso', 2, 5)],
    [rx('negative', 2, 3), rx('pushup', 2, 10), rx('carry', 2, 40)]
  ], pass: [
    ['מסובבים את הראש כמעט עד הסוף בלי כאב'],
    ['Y על הבטן בלי כאב'],
    ['חתירה ותלייה בלי כאב'],
    ['מתח ושכיבות בלי כאב', 'נגיחה קלה בלי כאב']
  ], prevent: ['yraise', 'neckiso'], src: 'Collins 2014' },
  elbow: { n: 'מרפק', up: true, tendon: true, st: [
    [rx('wristext', 2, 10, 'בלי בקבוק')],
    [rx('wristext', 3, 12), rx('extrot', 2, 10)],
    [rx('wristext', 3, 15, 'עם בקבוק'), rx('tablerow', 2, 8), rx('pushplus', 2, 10)],
    [rx('negative', 2, 3), rx('pushup', 2, 10), rx('hang', 2, 15)]
  ], pass: [
    ['אחיזה רגילה כמעט בלי כאב'],
    ['יישור וכיפוף מלא של המרפק בלי כאב'],
    ['חתירה ושכיבות על הברכיים בלי כאב'],
    ['מתח ותלייה בלי כאב', 'למחרת לא מחמיר']
  ], prevent: ['wristext'], src: 'Coombes 2015' },
  wrist: { n: 'שורש כף יד', up: true, st: [
    [rx('wristprep', 1, 40, 'טווח קטן')],
    [rx('wristprep', 1, 40), rx('wristext', 2, 12)],
    [rx('wristext', 3, 15, 'עם בקבוק'), rx('pushplus', 2, 10, 'על אגרופים')],
    [rx('pushup', 3, 8, 'קודם על אגרופים'), rx('hang', 2, 15)]
  ], pass: [
    ['תנועת שורש כף היד כמעט מלאה'],
    ['נשענים על כף היד בלי כאב'],
    ['שכיבות סמיכה על אגרופים בלי כאב'],
    ['שכיבות סמיכה על כפות הידיים בלי כאב']
  ], prevent: ['wristprep', 'wristext'], src: 'Vuurberg 2018' }
};
const SITE_TRACK = {
  groin: 'groin', adductor: 'groin', hamstring: 'hamstring', hamtop: 'hamstring', quad: 'quad', hipfront: 'quad',
  kneecap: 'patella', belowkneecap: 'patella', calf: 'calf', achilles: 'calf', heelback: 'calf',
  abs: 'core', oblique: 'core', head: null, chestmid: null, pec: null, ribs: null, skin: null, palm: null, stitch: null
};
const AREA_TRACK = { neck: 'upper', upperback: 'upper', shoulder: 'shoulder', elbow: 'elbow', wrist: 'wrist', lowback: 'back', abs: 'core', hip: 'hip', hamstring: 'hamstring', knee: 'knee', shin: 'shin', calf: 'calf', ankle: 'ankle', foot: 'foot' };
function rehabTrack(x) {
  if (!x || NOT_INJURY(x)) return null;
  const k = x.site && x.site in SITE_TRACK ? SITE_TRACK[x.site] : AREA_TRACK[x.area];
  return k ? Object.assign({ k }, REHAB[k]) : null;
}
// Where an injury starts: strong, swollen, red-flag or fresh acute injuries start at protection;
// moderate or sharp ones at range and control; a mild dull pain goes straight to strengthening.
function initialStage(x) {
  if (x.sev >= 3 || x.type === 'swell' || painRed(x) || (FRESH_MECH.includes(x.mech) && x.d && daysAgo(x.d) < 3)) return 1;
  if (x.sev === 2 || x.type === 'sharp') return 2;
  return 3;
}
function rehabStage(x) { return x.stage || initialStage(x); }
// New injury: set its stage. Reported again: it can only move back (it got worse), never forward.
function rehabInit(x, prevStage) {
  const s = initialStage(x);
  if (!prevStage) { setStage(x, s); return; }
  if (s < prevStage) setStage(x, s); else x.stage = prevStage;
}
// s3: the day the injury first reached strengthening; cleared when it moves back below it.
function setStage(x, s) { x.stage = s; x.stageAt = today(); if (s >= 3) x.s3 = x.s3 || today(); else x.s3 = null; }
// Injuries saved before 3.52 have no stage yet.
function ensureStages() {
  let changed = false;
  activeInjuries().forEach(x => { if (!x.stage) { x.stage = initialStage(x); x.stageAt = x.d || today(); changed = true; } });
  return changed;
}
const stageName = (x, s) => { const t = rehabTrack(x), st = REHAB_STAGES[(s || rehabStage(x)) - 1]; return t && t.up && st.up ? st.up : st.n; };
function stageDays(x) { return x.stageAt ? daysAgo(x.stageAt) : 99; }
function painRule(t) { return t && t.tendon ? 'כאב עד 5 מתוך 10 בזמן התרגיל (גיד), שחוזר לרגיל עד הבוקר: בסדר. יותר מזה, או נשאר למחרת: שלב אחורה.' : 'כאב עד 3 מתוך 10 בזמן התרגיל, שחוזר לרגיל עד הבוקר: בסדר. יותר מזה, או נשאר למחרת: שלב אחורה.'; }
// The exercises of an injury's current stage (stage 5: the area's prevention exercises).
function stageItems(x) {
  const t = rehabTrack(x); if (!t) return [];
  const s = rehabStage(x);
  const list = s >= 5 ? t.prevent.map(e => rx(e, 2, DEF_REPS[e] || TIMED[e] || 8)) : t.st[s - 1];
  return list.filter(i => EX[i.ex]).map(i => Object.assign({}, i));
}
// Injuries in rehab: active, with a track. The rehab session and the strength sessions both read this.
// v4.05 stage 0: strong injury, first days: rest, ice, elevation, no exercises, until pain at rest goes down
function acutePhase(x) { return seriousInjury(x) && rehabStage(x) === 1 && !x.acuteOk; }
function rehabInjuries() { return activeInjuries().filter(x => rehabTrack(x)); }
function buildRehab() {
  const out = [], seen = new Set();
  const legs = rehabInjuries().some(x => area(x.area).leg && rehabStage(x) >= 3);
  if (rehabInjuries().some(x => rehabStage(x) >= 3)) out.push({ ex: 'march', sec: 'חימום', secs: 60, sets: 1, rest: 0 });
  rehabInjuries().filter(x => !acutePhase(x)).forEach(x => {
    const t = rehabTrack(x), sec = `שיקום: ${t.n}`;
    stageItems(x).forEach((it, i) => {
      if (seen.has(it.ex)) return; seen.add(it.ex);
      out.push(Object.assign(it, { sec, note: [i === 0 ? painRule(t) : '', it.note].filter(Boolean).join(' · ') }));
    });
  });
  if (!legs && out.length) out.push({ ex: 'hipflex', sec: 'שחרור', secs: 30, sets: 1, sides: true, rest: 5 });
  return out;
}
function rehabMinutes() { return estMinutes(buildRehab()); }

// ---------- strength sessions: rehab and prevention ride along ----------
// Each injury in rehab adds up to 2 exercises of its stage; an area that finished rehab or healed in the
// last 6 weeks gets its prevention exercises. Called by adaptStrength.
function rehabAddOns(out, kind) {
  const ch = [], have = new Set(out.map(x => x.ex));
  const at = out.findIndex(x => x.sec === 'שחרור');
  const add = [];
  if (kind === 'mini') return ch;
  rehabInjuries().forEach(x => {
    const t = rehabTrack(x), s = rehabStage(x);
    const pick = stageItems(x).filter(i => !have.has(i.ex) && !['fifarun', 'fifacut', 'march'].includes(i.ex)).slice(0, 2);
    pick.forEach(i => { have.add(i.ex); add.push(Object.assign(i, { sec: 'שיקום', note: [painRule(t), i.note].filter(Boolean).join(' · ') })); });
    if (pick.length) ch.push({ t: `שיקום ${t.n}: שלב ${s} מתוך 5 (${stageName(x)})`, why: `נוספו ${pick.map(i => EX[i.ex].name).join(', ')}. ${REHAB_STAGES[s - 1].d}` });
  });
  const healed = injuries().filter(x => x.healed && daysAgo(x.healed) < 42 && rehabTrack(x));
  const done = new Set();
  healed.forEach(x => {
    const t = rehabTrack(x);
    if (done.has(t.k)) return; done.add(t.k);
    const pick = t.prevent.filter(e => EX[e] && !have.has(e));
    pick.forEach(e => { have.add(e); add.push(Object.assign(rx(e, 2, DEF_REPS[e] || TIMED[e] || 8), { sec: 'מניעה' })); });
    if (pick.length) ch.push({ t: `מניעה ל${t.n}: עוד ${Math.ceil((42 - daysAgo(x.healed)) / 7)} שבועות`, why: `פציעה קודמת היא גורם הסיכון החזק ביותר לפציעה הבאה באותו מקום (Hägglund 2006). ${pick.map(e => EX[e].name).join(' ו')} נשארים באימון 6 שבועות אחרי ההחלמה.` });
  });
  if (add.length) out.splice(at < 0 ? out.length : at, 0, ...add);
  return ch;
}

// v4.11: where the injury stands and what the next step is, in one line (home card, banner, sheet)
function stageNext(x) {
  const s = rehabStage(x), wait = Math.max(0, STAGE_MIN_DAYS - stageDays(x)), when = wait === 1 ? 'מחר' : `בעוד ${wait} ימים`;
  const goal = s >= 5 ? 'סיום השיקום' : `מעבר לשלב ${s + 1}`;
  return { s, wait, ready: !wait, txt: wait ? `${goal}: בודקים ${when}` : `אפשר לבדוק ${s >= 5 ? 'אם סיימת את השיקום' : `אם עוברים לשלב ${s + 1}`}` };
}
function stageNextHtml(x) {
  const n = stageNext(x);
  return `<div class="rnext${n.ready ? ' ready' : ''}"><span>${n.ready ? '🎯' : '⏳'} ${esc(n.txt)}</span>${n.ready ? `<button class="btn small primary" onclick="rehabSheet(${x.id})">לבדיקה</button>` : `<button class="btn small ghost" onclick="rehabSheet(${x.id})">איך זה עובד</button>`}</div>`;
}

// ---------- the rehab sheet: 1 what to do every day, 2 how to move on, 3 if it got worse ----------
function rehabSheet(id) {
  const x = injuries().find(i => i.id === id); if (!x) return;
  const t = rehabTrack(x), s = rehabStage(x), wait = stageNext(x).wait, last = s >= 5;
  const pass = last ? LAST_PASS : t.pass[s - 1];
  const dose = i => i.reps ? `${i.sets} × ${i.reps}${EX[i.ex].perSide ? ' לכל צד' : ''}` : `${i.sets} × ${i.secs} שניות${i.sides ? ' לכל צד' : ''}`;
  const goal = last ? 'מסיימים את השיקום' : `עוברים לשלב ${s + 1} (${stageName(x, s + 1)})`;
  modal(`<h2>שיקום: ${esc(painName(x))}</h2>
    <div class="rsteps">${REHAB_STAGES.map((st, i) => `<div class="${i + 1 < s ? 'done' : i + 1 === s ? 'on' : ''}"><b>${i + 1}</b><span>${esc(stageName(x, i + 1))}</span></div>`).join('')}</div>
    <p>אתה בשלב <b>${s} מתוך 5</b>. ${esc(t.up && REHAB_STAGES[s - 1].dUp ? REHAB_STAGES[s - 1].dUp : REHAB_STAGES[s - 1].d)}</p>
    <h3 class="mt">1. מה עושים כל יום</h3>
    <ul class="notes">${stageItems(x).map(i => `<li><b>${esc(EX[i.ex].name)}</b> · ${dose(i)}${i.note ? ` · ${esc(i.note)}` : ''}</li>`).join('')}</ul>
    <button class="btn" id="rhGo">🩹 להתחיל את התרגילים</button>
    <h3 class="mt">2. איך ${goal}</h3>
    <p class="small">שני דברים צריכים להתקיים:</p>
    <p class="rrule${wait ? '' : ' ok'}"><b>${wait ? '⏳' : '✓'}</b> לפחות ${STAGE_MIN_DAYS} ימים בשלב, כדי לראות איך האזור מגיב למחרת. ${wait ? `<b>אפשר לבדוק ${wait === 1 ? 'מחר' : `בעוד ${wait} ימים`}.</b>` : 'עבר.'}</p>
    <p class="rrule">כל התנאים האלה נכונים. מסמנים רק מה שנכון היום:</p>
    <div class="rchecks">${pass.map((c, i) => `<label class="rcheck"><input type="checkbox" data-c="${i}"${wait ? ' disabled' : ''}> <span>${esc(c)}</span></label>`).join('')}</div>
    <p class="small mt" id="rhStat"></p>
    <button class="btn" id="rhNext" disabled>${last ? '✓ החלמתי: חוזר לגמרי' : `✓ עוברים לשלב ${s + 1}`}</button>
    <h3 class="mt">3. אם החמיר</h3>
    <p class="small">${esc(painRule(t))}</p>
    ${s > 1 ? `<button class="btn ghost" id="rhBack">החמיר: חוזרים לשלב ${s - 1}</button>` : ''}
    ${!last ? '<button class="btn ghost small" id="rhHeal">כבר לא כואב בכלל: החלמתי</button>' : ''}
    <button class="btn ghost small" id="rhClose">סגירה</button>
    <p class="small muted">מבוסס על: ${esc(t.src)}; Ardern 2016 (חזרה לספורט לפי קריטריונים).${x.sev >= 3 ? ' כאב חזק או שלא משתפר תוך שבועיים: רופא או פיזיותרפיסט.' : ''}</p>`, m => {
    const boxes = $$('input[type=checkbox]', m), btn = $('#rhNext', m), stat = $('#rhStat', m), go = $('#rhGo', m);
    const upd = () => {
      const left = boxes.filter(b => !b.checked).length;
      btn.disabled = !!wait || left > 0;
      btn.classList.toggle('primary', !btn.disabled); go.classList.toggle('primary', btn.disabled);
      stat.textContent = wait ? 'בינתיים ממשיכים בתרגילים של השלב הזה. כשיגיע הזמן, יופיע בבית "אפשר לבדוק".'
        : left ? `חסר עוד ${left === 1 ? 'תנאי אחד' : `${left} תנאים`}. לא נכון עדיין? זה רגיל: ממשיכים בשלב הזה ובודקים שוב בעוד יום-יומיים.`
        : `הכל נכון. לוחצים על הכפתור ו${last ? 'השיקום מסתיים' : 'התרגילים מתעדכנים לשלב הבא'}.`;
    };
    boxes.forEach(b => b.onchange = upd); upd();
    btn.onclick = () => {
      closeModal();
      if (last) { healInjury(x.id); return; }
      setStage(x, s + 1); save(); syncReminder();
      toast(`שלב ${s + 1}: ${stageName(x)}. התרגילים התעדכנו.`, 3200); render();
    };
    go.onclick = () => { closeModal(); preStart('rehab'); };
    if ($('#rhBack', m)) $('#rhBack', m).onclick = () => { closeModal(); setStage(x, s - 1); save(); syncReminder(); toast(`חזרה לשלב ${s - 1}. זה חלק רגיל מהשיקום, לא כישלון.`, 3200); render(); };
    if ($('#rhHeal', m)) $('#rhHeal', m).onclick = () => { closeModal(); healInjury(x.id); };
    $('#rhClose', m).onclick = closeModal;
  });
}

