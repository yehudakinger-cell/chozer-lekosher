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
    [rx('anklealpha', 2, 45, 'רק בזוויות שלא כואבות. זווית כואבת: אותיות קטנות יותר'), rx('shortfoot', 1, 8, 'בישיבה')],
    [rx('anklealpha', 1, 45), rx('balance', 3, 30), rx('calf', 2, 12, 'על שתי הרגליים'), rx('shortfoot', 1, 10, 'בישיבה')],
    [rx('balance', 3, 30, 'קל? עיניים עצומות'), rx('calf', 3, 12, 'כשקל: על הרגל הפצועה בלבד'), rx('soleus', 2, 12), rx('stepdown', 2, 8)],
    [rx('hopstick', 3, 5), rx('pogo', 2, 20), rx('balance', 2, 30)].concat(RUN_ON)
  ], pass: [
    ['הולכים בלי לצלוע', 'הנפיחות יורדת מיום ליום', 'כתיבת אותיות בקרסול עם כאב של עד 3 מתוך 10'],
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
    [rx('calf', 2, 12), rx('tibraise', 2, 12), rx('shortfoot', 1, 8, 'בישיבה')],
    [rx('calf', 3, 15), rx('tibraise', 2, 15), rx('soleus', 2, 12)],
    [rx('soleus', 3, 15), rx('calf', 3, 15, 'על רגל אחת'), rx('tibraise', 3, 15), rx('heeldrop', 2, 10)],
    [rx('pogo', 2, 20), rx('hopstick', 2, 5), rx('soleus', 2, 15)]
  ], pass: [
    ['הולכים בלי כאב', 'לוחצים לאורך עצם השוק, ואין נקודה אחת שכואבת'],
    ['הליכה מהירה 30 דקות בלי כאב', 'קפיצה במקום 10 פעמים בלי כאב'],
    ['20 הרמות עקב על כל רגל', 'ריצה-הליכה של 20 דקות בלי כאב, ולמחרת בלי כאב'],
    ['30 דקות ריצה בלי כאב', 'קפיצות בלי כאב']
  ], prevent: ['tibraise', 'soleus'], src: 'Warden 2014; Gabbett 2016' },
  foot: { n: 'כף רגל', st: [
    [rx('shortfoot', 2, 8, 'בישיבה'), rx('anklealpha', 1, 45)],
    [rx('shortfoot', 2, 10, 'בישיבה'), rx('calf', 2, 12), rx('balance', 2, 30)],
    [rx('calf', 3, 12, 'מגבת מגולגלת מתחת לאצבעות, 3 שניות למעלה ו-3 למטה (Rathleff 2015)'), rx('shortfoot', 2, 12, 'בישיבה'), rx('heeldrop', 2, 10), rx('balance', 2, 30)],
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
// What counts as a "yes", shown under the question. Keyed by track and by the question's own text in REHAB[..].pass
// or LAST_PASS; "all" holds questions that mean the same for every injury.
const PASS_HINT = {
  all: {
    'הולכים בלי לצלוע': 'כן: הולכים בבית בקצב רגיל, ושני הצעדים נראים אותו דבר, גם אם מרגישים קצת. עדיין לא: מקצרים צעד או נמנעים מלדרוך.',
    'הולכים רגיל בלי כאב': 'בודקים בהליכה של כמה דקות בקצב רגיל. כן: לא כואב, והצעדים שווים. עדיין לא: כואב, או שמקצרים צעד.',
    '10 דקות ריצה קלה בלי כאב': 'רק אם כבר ניסית. כן: האזור לא כאב בזמן הריצה, ולא צלעת אחריה. לא ניסית? עדיין לא.',
    '15 דקות ריצה קלה בלי כאב': 'רק אם כבר ניסית. כן: האזור לא כאב בזמן הריצה, ולא צלעת אחריה. לא ניסית? עדיין לא.',
    'למחרת לא מחמיר': 'משווים לבוקר רגיל. כן: בבוקר שאחרי המאמץ הכאב אותו דבר או פחות. עדיין לא: כואב או נוקשה יותר.',
    'אימון מלא (או אימון קבוצה) בלי כאב': 'רק אם כבר עשית אימון שלם. כן: עשית הכל, בלי לוותר על תרגילים ובלי כאב באזור. לא ניסית? עדיין לא.',
    'למחרת בבוקר לא מחמיר': 'הכוונה לבוקר שאחרי האימון המלא. כן: האזור מרגיש כמו בבוקר רגיל. עדיין לא: כואב, נפוח או נוקשה יותר.'
  },
  ankle: {
    'הנפיחות יורדת מיום ליום': 'כן: קטנה יותר מאתמול, או שכבר אין נפיחות. עדיין לא: אותו דבר או יותר.',
    'כתיבת אותיות בקרסול עם כאב של עד 3 מתוך 10': 'כואב רק בחלק מהזוויות? עונים לפי הזווית הכי כואבת. כן: כאב קל, עד 3, שעובר כשחוזרים לאמצע. עדיין לא: יש זווית עם כאב חד או יותר מ-3.',
    'עומדים על הרגל הפצועה 30 שניות': 'מנסים עכשיו, ליד קיר. כן: 30 שניות בלי להישען ובלי להוריד את הרגל השנייה. התנדנדות קטנה זה בסדר.',
    'הרמות עקב על שתי הרגליים בלי כאב': 'מנסים 10 חזרות, עם משקל שווה על שתי הרגליים. כן: לא כואב בקרסול. שריפה בשוק זה בסדר.',
    'טווח התנועה כמעט כמו בצד השני': 'בודקים מול קיר: כף הרגל שטוחה, והברך נוגעת בקיר בלי שהעקב עולה. כן: המרחק מהקיר כמעט שווה בשתי הרגליים, הבדל של עד 2 ס"מ.',
    '20 הרמות עקב על הרגל הפצועה לבד': 'יד על הקיר רק לשיווי משקל. כן: 20 ברצף, עד למעלה, בלי כאב בקרסול.',
    '30 שניות על רגל אחת בעיניים עצומות': 'על הרגל הפצועה, ליד קיר. כן: 30 שניות בלי לפתוח עיניים ובלי להישען. גם ברגל הבריאה לא מצליחים? כן, אם שתי הרגליים דומות.',
    'ניתורים ונחיתות על הרגל הפצועה בלי כאב': 'כן: 5 ניתורים ברצף, בנחיתה יציבה ובלי כאב בקרסול.',
    'ספרינט ושינויי כיוון בלי כאב ובלי פחד': 'רק אם כבר ניסית במהירות מלאה. כן: לא כאב, והרגל לא הרגישה שהיא "בורחת". לא ניסית? עדיין לא.',
    'למחרת אין נפיחות': 'הכוונה לבוקר שאחרי הריצה או הניתורים. כן: שני הקרסוליים נראים אותו דבר.'
  },
  hamstring: {
    'גשר על שתי רגליים בלי כאב': 'מנסים 8 חזרות. כן: לא כואב מאחורי הירך. מאמץ בישבן זה בסדר.',
    'יישור ברך בשכיבה כמעט עד הסוף, בלי כאב': 'על הגב, הירך מאונכת לרצפה, ומיישרים את הברך לאט. כן: כמעט ישר, ומרגישים מתיחה ולא כאב. עדיין לא: כאב חד, או עצירה הרבה לפני הרגל הבריאה.',
    'המתיחה מרגישה כמעט כמו בצד השני': 'עושים את אותה מתיחה בשתי הרגליים. כן: כמעט אותו טווח ואותה תחושה. עדיין לא: בצד הפצוע זה כואב, או נעצר הרבה קודם.',
    'גשר על רגל אחת: אותו מספר חזרות כמו בצד הבריא': 'סופרים כמה מצליחים בכל רגל, בלי כאב. כן: אותו מספר, או הבדל של חזרה אחת.',
    'האצות ב-70% מהמהירות בלי כאב': 'רק אם כבר ניסית. 70% זה מהיר, אבל רחוק מהמקסימום. כן: כמה האצות בלי כאב ובלי משיכה מאחורי הירך. לא ניסית? עדיין לא.',
    'ספרינט במאמץ מלא בלי כאב ובלי חשש': 'רק אם כבר ניסית, אחרי חימום. כן: רצת הכי מהר שאפשר בלי כאב, ובלי להתאפק מפחד. לא ניסית? עדיין לא.',
    'נורדי בלי כאב': 'מנסים 3 ירידות איטיות. כן: השריר עובד קשה, אבל לא כואב. עדיין לא: כאב בנקודה של הפציעה.',
    'בעיטה ארוכה בלי כאב': 'רק אם כבר ניסית. כן: כמה בעיטות ארוכות בלי כאב מאחורי הירך. לא ניסית? עדיין לא.'
  },
  groin: {
    'לחיצה בין הברכיים כמעט בלי כאב': 'על הגב, כדור או כרית בין הברכיים, לחיצה בחצי כוח ל-5 שניות. כן: כאב של עד 3 מתוך 10. עדיין לא: יותר מזה, או כאב חד.',
    'לחיצה חזקה בין הברכיים בלי כאב': 'אותה לחיצה, הפעם בכל הכוח ל-5 שניות. כן: השריר מתאמץ, אבל לא כואב במפשעה.',
    'הרמת רגל בצד בלי כאב': 'שוכבים על הצד, 10 הרמות בכל רגל. כן: לא כואב במפשעה.',
    'קופנהגן קצר בלי כאב': 'הברך על הספסל, 5 חזרות בכל צד. כן: מאמץ בצד הפנימי של הירך, בלי כאב במפשעה.',
    'בעיטה חזקה בלי כאב': 'רק אם כבר ניסית. כן: כמה בעיטות חזקות בלי כאב במפשעה, גם לא אחריהן. לא ניסית? עדיין לא.',
    'שינויי כיוון בספרינט בלי כאב': 'רק אם כבר ניסית במהירות מלאה, לשני הצדדים. כן: לא כאב במפשעה. לא ניסית? עדיין לא.'
  },
  quad: {
    'מרימים ברך בלי כאב': 'בעמידה, מרימים את הברך לגובה המותן 5 פעמים. כן: לא כואב בקדמת הירך או במפשעה.',
    'סקוואט עמוק בלי כאב': 'מנסים 5 חזרות לאט, כמה שיורדים בדרך כלל. כן: לא כואב בקדמת הירך. עייפות בשריר זה בסדר.',
    'מתיחת ירך קדמית כמעט כמו בצד השני': 'בעמידה, מקרבים עקב לישבן בכל רגל. כן: העקב מגיע כמעט לאותו מקום, ומרגישים מתיחה ולא כאב.',
    'לאנג׳ ונורדי הפוך בלי כאב': 'מנסים 5 לאנג׳ים בכל רגל ו-3 נורדי הפוך. כן: השריר עובד, אבל לא כואב בנקודה של הפציעה.',
    'ספרינט מלא בלי כאב': 'רק אם כבר ניסית, אחרי חימום. כן: רצת הכי מהר שאפשר, בלי כאב ובלי משיכה בקדמת הירך. לא ניסית? עדיין לא.',
    'בעיטה חזקה בלי כאב': 'רק אם כבר ניסית. כן: כמה בעיטות חזקות בלי כאב בקדמת הירך. לא ניסית? עדיין לא.'
  },
  patella: {
    'מדרגות עם כאב של עד 3 מתוך 10': 'עולים ויורדים קומה אחת, ועונים לפי הרגע הכי כואב. כן: עד 3. עדיין לא: יותר מ-3, או שנשענים על המעקה בגלל הכאב.',
    'ישיבה על הקיר 45 שניות, כאב עד 3 מתוך 10': 'כן: 45 שניות ברצף, והכאב בברך לא עבר 3. שריפה בירך זה בסדר.',
    'ירידה ממדרגה 10 פעמים בשליטה': 'על הרגל הכואבת, יורדים לאט. כן: 10 חזרות בלי ליפול למטה, והברך לא קורסת פנימה.',
    'קפיצות ונחיתות עם כאב של עד 3': 'מנסים 5 קפיצות, ועונים לפי הנחיתה הכי כואבת. כן: עד 3 מתוך 10. עדיין לא: יותר מ-3.'
  },
  knee: {
    'הנפיחות יורדת': 'משווים לברך השנייה. כן: קטנה יותר מלפני יום-יומיים, או שכבר אין נפיחות. עדיין לא: אותו דבר או יותר.',
    'הברך מתיישרת ומתכופפת כמעט כמו בצד השני': 'יושבים על הרצפה, מיישרים כל ברך ואז מקרבים עקב לישבן. כן: כמעט אותו טווח בשתי הברכיים. עדיין לא: הברך ננעלת, או נעצרת הרבה קודם.',
    'עמידה על הרגל הפצועה 30 שניות': 'מנסים עכשיו, ליד קיר. כן: 30 שניות בלי להישען ובלי להוריד את הרגל השנייה. התנדנדות קטנה זה בסדר.',
    'ירידה ממדרגה 10 פעמים בלי שהברך קורסת פנימה': 'מול מראה או בצילום. כן: בכל 10 החזרות הברך נשארת מעל כף הרגל. עדיין לא: היא זזה לכיוון הרגל השנייה.',
    'ניתורים ונחיתות על רגל אחת בלי כאב': 'על הרגל הפצועה. כן: 5 ניתורים ברצף, בנחיתה יציבה ובלי כאב בברך.',
    'שינויי כיוון בלי כאב ובלי תחושה שהברך "בורחת"': 'רק אם כבר ניסית במהירות, לשני הצדדים. כן: לא כאב, והברך הרגישה יציבה. לא ניסית? עדיין לא. הברך בורחת? להיבדק אצל רופא.'
  },
  calf: {
    'הרמות עקב על שתי הרגליים בלי כאב': 'מנסים 10 חזרות, עם משקל שווה על שתי הרגליים. כן: לא כואב בשוק או בגיד. עייפות בשריר זה בסדר.',
    'הליכה מהירה בלי כאב': 'הולכים 10 דקות בקצב מהיר. כן: לא כואב בשוק או בגיד, ולא צולעים.',
    '20 הרמות עקב על הרגל הפצועה לבד': 'יד על הקיר רק לשיווי משקל. כן: 20 ברצף, עד למעלה, בלי כאב בשוק או בגיד.',
    'קפיצות פוגו וספרינט בלי כאב': 'רק אם כבר ניסית את שניהם. כן: 20 קפיצות פוגו וספרינט, בלי כאב בשוק או בגיד. לא ניסית? עדיין לא.',
    'למחרת בבוקר הגיד לא נוקשה יותר מהרגיל': 'בודקים בצעדים הראשונים מהמיטה, בבוקר שאחרי הקפיצות. כן: כמו בבוקר רגיל. עדיין לא: נוקשה או כואב יותר.'
  },
  shin: {
    'הולכים בלי כאב': 'בודקים בהליכה של כמה דקות בקצב רגיל. כן: לא כואב בשוק. עדיין לא: כואב, או שמקצרים צעד.',
    'לוחצים לאורך עצם השוק, ואין נקודה אחת שכואבת': 'לוחצים עם אצבע אחת, כל פעם קצת יותר למטה. כן: לא כואב, או רגישות קלה לאורך אזור רחב. עדיין לא: יש נקודה אחת קטנה שכואבת ממש. לא רצים והולכים לרופא, כי זה יכול להיות שבר מאמץ.',
    'הליכה מהירה 30 דקות בלי כאב': 'רק אם כבר ניסית. כן: 30 דקות ברצף, בלי כאב בשוק בזמן ההליכה או אחריה. לא ניסית? עדיין לא.',
    'קפיצה במקום 10 פעמים בלי כאב': 'קופצים נמוך, על שתי הרגליים. כן: 10 קפיצות בלי כאב בעצם. עדיין לא: כל נחיתה מכאיבה באותו מקום.',
    '20 הרמות עקב על כל רגל': 'יד על הקיר רק לשיווי משקל. כן: 20 ברצף בכל רגל, עד למעלה, בלי כאב בשוק הקדמית.',
    'ריצה-הליכה של 20 דקות בלי כאב, ולמחרת בלי כאב': 'מחליפים בין ריצה קלה להליכה. כן: לא כאב בזמן, וגם לא בבוקר שאחרי. לא ניסית? עדיין לא.',
    '30 דקות ריצה בלי כאב': 'רק אם כבר ניסית. כן: 30 דקות ברצף בקצב קל, בלי כאב בשוק. לא ניסית? עדיין לא.',
    'קפיצות בלי כאב': 'מנסים 20 קפיצות פוגו. כן: לא כואב בעצם השוק, גם לא אחרי.'
  },
  foot: {
    'צעדים ראשונים בבוקר כמעט בלי כאב': 'בודקים כשקמים מהמיטה. כן: כאב של עד 3 מתוך 10, שעובר תוך כמה צעדים. עדיין לא: יותר מ-3, או שצולעים.',
    'הרמות עקב על שתי רגליים בלי כאב': 'מנסים 10 חזרות, עם משקל שווה על שתי הרגליים. כן: לא כואב בכף הרגל.',
    '15 הרמות עקב על רגל אחת': 'על הרגל הכואבת, יד על הקיר רק לשיווי משקל. כן: 15 ברצף, עד למעלה, בלי כאב בכף הרגל.',
    'קפיצות וספרינט בלי כאב': 'רק אם כבר ניסית את שניהם. כן: לא כאב בכף הרגל בזמן המאמץ. לא ניסית? עדיין לא.'
  },
  hip: {
    'גשר והרמת רגל בצד בלי כאב': 'מנסים 10 חזרות מכל תרגיל. כן: השריר עובד, אבל לא כואב בירך או באגן.',
    'שוכבים על הצד בלי כאב': 'שוכבים כמה דקות על הצד הכואב. כן: לא כואב בצד הירך. עדיין לא: הכאב מעיר בלילה, או מכריח להתהפך.',
    'גשר על רגל אחת ולאנג׳ בלי כאב': 'מנסים 8 חזרות בכל רגל. כן: האגן נשאר ישר, ולא כואב בירך.',
    'ספרינט ושינויי כיוון בלי כאב': 'רק אם כבר ניסית במהירות מלאה, לשני הצדדים. כן: לא כאב בירך או באגן. לא ניסית? עדיין לא.'
  },
  back: {
    'קמים מהמיטה ומתלבשים בלי כאב חזק': 'חושבים על הבוקר האחרון. כן: כאב של עד 3 מתוך 10, גם בגרביים ובנעליים. עדיין לא: כאב חזק, או שצריך עזרה.',
    'הליכה של 10 דקות לא מחמירה': 'משווים לפני ואחרי. כן: אחרי ההליכה הכאב אותו דבר או פחות. עדיין לא: כואב יותר, או שהכאב יורד לרגל.',
    'שלושת תרגילי McGill בלי כאב': 'הכוונה לכפיפת בטן קטנה, פלאנק צד וציפור-כלב. כן: מאמץ בשרירים בלי כאב בגב. כואב רק באחד מהם? עדיין לא.',
    'יושבים 30 דקות בלי שהכאב מחמיר': 'ישיבה רגילה על כיסא. כן: אחרי 30 דקות הכאב אותו דבר או פחות. עדיין לא: חייבים לקום בגלל הכאב.',
    'גשר ודד באג בלי כאב': 'מנסים 8 חזרות מכל תרגיל. כן: לא כואב בגב התחתון, והגב לא מתקשת בדד באג.',
    'כריעה, הרמה וסיבוב בלי כאב': 'כורעים, מרימים תיק קל ומסתובבים איתו לשני הצדדים. כן: לא כואב באף אחת מהתנועות. כואב רק באחת? עדיין לא.',
    'בעיטה חזקה בלי כאב': 'רק אם כבר ניסית. כן: כמה בעיטות חזקות בלי כאב בגב, גם לא למחרת. לא ניסית? עדיין לא.'
  },
  core: {
    'צוחקים, משתעלים ונושמים עמוק בלי כאב חד': 'מנסים עכשיו: נשימה עמוקה ושיעול אחד. כן: אולי רגישות קלה, אבל שום דבר לא דוקר. עדיין לא: כאב חד באחד מהם.',
    'דד באג בלי כאב': 'מנסים 6 חזרות בכל צד. כן: הבטן מתאמצת, אבל לא כואב בנקודה של הפציעה.',
    'פלאנק 30 שניות בלי כאב': 'כן: 30 שניות ברצף, והגב ישר. רעד ומאמץ בבטן זה בסדר, כאב בנקודה של הפציעה לא.',
    'ריצה קלה בלי כאב': 'רק אם כבר ניסית 10 דקות. כן: לא כאב בבטן, גם לא בנשימה עמוקה. לא ניסית? עדיין לא.',
    'בעיטה וספרינט בלי כאב': 'רק אם כבר ניסית את שניהם במאמץ מלא. כן: לא כאב בבטן. לא ניסית? עדיין לא.'
  },
  shoulder: {
    'מרימים את היד עד גובה הכתף בלי כאב': 'מנסים קדימה וגם הצידה. כואב רק בכיוון אחד? עדיין לא. כן: שני הכיוונים עד גובה הכתף בלי כאב.',
    'מרימים יד מעל הראש בלי כאב': 'מרימים לאט, קדימה וגם הצידה, עד למעלה. כן: לא כואב לאורך כל הדרך. עדיין לא: יש קטע באמצע שכואב.',
    'סיבוב חיצוני בלי כאב': 'המרפק צמוד לגוף ומכופף, ומסובבים את כף היד החוצה 10 פעמים. כן: לא כואב בכתף.',
    'שכיבות סמיכה על הברכיים בלי כאב': 'מנסים 8 חזרות. כן: לא כואב בכתף, גם לא למטה. מאמץ בחזה וביד זה בסדר.',
    'תלייה של 15 שניות בלי כאב': 'על מתח, כשהכתפיים פעילות ולא רפויות. כן: 15 שניות בלי כאב בכתף. עייפות באחיזה זה בסדר.',
    'מתח ושכיבות סמיכה מלאות בלי כאב': 'מנסים כמה חזרות מכל תרגיל, בטווח מלא. כן: לא כואב בכתף באף אחד מהם. עוד לא מצליחים מתח? בודקים בירידה איטית ממתח.'
  },
  upper: {
    'מסובבים את הראש כמעט עד הסוף בלי כאב': 'מסובבים לאט ימינה ושמאלה. כן: כמעט אותו טווח בשני הצדדים, בלי כאב. כואב רק בצד אחד? עדיין לא.',
    'Y על הבטן בלי כאב': 'מנסים 10 חזרות. כן: השרירים בין השכמות עובדים, ולא כואב בצוואר או בגב.',
    'חתירה ותלייה בלי כאב': 'מנסים 8 חתירות ו-15 שניות תלייה. כן: לא כואב בצוואר או בגב העליון באף אחד מהם.',
    'מתח ושכיבות בלי כאב': 'מנסים כמה חזרות מכל תרגיל. כן: לא כואב בצוואר או בגב העליון. עוד לא מצליחים מתח? בודקים בירידה איטית ממתח.',
    'נגיחה קלה בלי כאב': 'רק אם כבר ניסית, עם כדור שנזרק ברכות מקרוב. כן: לא כאב בצוואר, ולא היה כאב ראש או סחרחורת. לא ניסית? עדיין לא.'
  },
  elbow: {
    'אחיזה רגילה כמעט בלי כאב': 'מרימים בקבוק מלא או פותחים דלת. כן: כאב של עד 3 מתוך 10 במרפק. עדיין לא: יותר מזה, או שהאחיזה נחלשת מהכאב.',
    'יישור וכיפוף מלא של המרפק בלי כאב': 'מיישרים ומכופפים עד הסוף, ומשווים ליד השנייה. כן: אותו טווח, בלי כאב. כואב רק בקצה? עדיין לא.',
    'חתירה ושכיבות על הברכיים בלי כאב': 'מנסים 8 חזרות מכל תרגיל. כן: לא כואב במרפק. עייפות באמה זה בסדר.',
    'מתח ותלייה בלי כאב': 'מנסים 15 שניות תלייה וכמה חזרות מתח. כן: לא כואב במרפק. עוד לא מצליחים מתח? בודקים בירידה איטית ממתח.'
  },
  wrist: {
    'תנועת שורש כף היד כמעט מלאה': 'מכופפים למעלה, למטה ולצדדים, ומשווים ליד השנייה. כן: כמעט אותו טווח, עם כאב של עד 3 מתוך 10. עדיין לא: יש כיוון עם כאב חד, או שנעצר הרבה קודם.',
    'נשענים על כף היד בלי כאב': 'נשענים על שולחן כשהמרפק ישר, ומעבירים משקל בהדרגה. כן: 10 שניות בלי כאב בשורש כף היד.',
    'שכיבות סמיכה על אגרופים בלי כאב': 'מנסים 5 חזרות, כשהשורש ישר. כן: לא כואב בשורש כף היד. לחץ על פרקי האצבעות זה בסדר.',
    'שכיבות סמיכה על כפות הידיים בלי כאב': 'מנסים 5 חזרות. כן: לא כואב בשורש כף היד, גם לא למטה. עדיין לא: כואב, גם אם רק בזווית אחת.'
  }
};
const passHint = (t, q) => { const h = (t && PASS_HINT[t.k] || {})[q] || PASS_HINT.all[q]; return h ? esc(h).replace(/(^| )(כן|עדיין לא): /g, (m, sp, w) => `${sp ? '<br>' : ''}<b>${w}:</b> `) : ''; };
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
function setStage(x, s) { x.stage = s; x.stageAt = today(); x.chk = null; x.notYet = null; if (s >= 3) x.s3 = x.s3 || today(); else x.s3 = null; }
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

// v4.12: the app asks. From day 2 in a stage, the home card asks the stage's conditions one by one (yes / not yet).
// All yes: the next stage starts by itself. One "not yet": asked again tomorrow.
function stageNext(x) {
  const s = rehabStage(x), last = s >= 5;
  let wait = Math.max(0, STAGE_MIN_DAYS - stageDays(x));
  if (!wait && x.notYet === today()) wait = 1;
  const at = new Date(); at.setDate(at.getDate() + wait);
  const when = wait === 1 ? 'מחר' : `ביום ${DAYNAMES[at.getDay()]} (${at.getDate()}/${at.getMonth() + 1})`;
  const goal = last ? 'סיום השיקום' : `שלב ${s + 1}`;
  return { s, wait, ready: !wait, txt: wait ? `${x.notYet === today() ? 'עוד לא. ' : ''}${when} אשאל אותך כמה שאלות, ואם הכל כן: עוברים ל${goal}.` : '' };
}
// v4.13: pain after every rehab session (0-10), checked again the next morning (pain-monitoring model, Silbernagel 2007)
const painLimit = x => { const t = rehabTrack(x); return t && t.tendon ? 5 : 3; };
const rehabTrained = () => rehabInjuries().filter(x => !acutePhase(x));
// One scale per injury: a sore knee must not send a good ankle back a stage.
function rehabPainHtml() {
  const list = rehabTrained(), many = list.length > 1;
  return `<h3 class="mt">כמה כאב היה בזמן התרגילים?</h3><p class="small" style="margin:-4px 0 10px">0 = בכלל לא, 10 = הכי חזק שיש. ${many ? 'עונים על כל אזור, וזה נשמר.' : 'לחיצה אחת שומרת.'}</p><div id="rate">${list.map(x => `${many ? `<p class="mt"><b>${esc(painName(x))}</b></p>` : ''}<div class="painscale" data-inj="${x.id}">${Array.from({ length: 11 }, (_, i) => `<button class="chip" data-r="${i}">${i}</button>`).join('')}</div>`).join('')}</div>`;
}
function wireRehabPain(onSave) {
  const rows = $$('#rate .painscale'), got = {}; let done = false;
  rows.forEach(row => $$('.chip', row).forEach(c => c.onclick = () => {
    if (done) return;
    got[row.dataset.inj] = +c.dataset.r; vib(30);
    $$('.chip', row).forEach(x => x.classList.toggle('on', x === c));
    if (Object.keys(got).length === rows.length) { done = true; saveAnswer(c, () => onSave(got)); }
  }));
}
// Too much pain: one stage back is the advice, the choice stays yours.
function painBackModal(x, why, done) {
  const s = rehabStage(x);
  modal(`<h2>${esc(why)}</h2>
    ${s > 1 ? `<p>ההמלצה: לחזור לשלב ${s - 1} (${esc(stageName(x, s - 1))}) לכמה ימים, כדי לתת לאזור להירגע. זה חלק רגיל מהשיקום.</p>
    <button class="btn primary" id="pbBack">חוזרים לשלב ${s - 1}</button><button class="btn ghost" id="pbStay">נשאר בשלב, ומקל בפעם הבאה</button>`
    : `<p>אתה כבר בשלב הראשון. יומיים בלי תרגילי השיקום, רק תנועה עדינה בלי כאב. לא משתפר? רופא או פיזיותרפיסט.</p><button class="btn primary" id="pbStay">הבנתי</button>`}`, m => {
    if ($('#pbBack', m)) $('#pbBack', m).onclick = () => { closeModal(); setStage(x, s - 1); x.chk = null; save(); syncReminder(); toast(`חזרה לשלב ${s - 1}. התרגילים התעדכנו.`, 3200); render(); done && done(); };
    $('#pbStay', m).onclick = () => { closeModal(); render(); done && done(); };
  });
}
// pv: { injury id: pain 0-10 }. The highest of the day counts; the morning check comes only when there was pain.
function rehabAfter(pv, done) {
  const list = rehabTrained(), over = [];
  list.forEach(x => {
    const p = pv[x.id]; if (p == null) return;
    const old = (x.pains || []).find(e => e.d === today()), top = Math.max(p, old ? old.p : 0);
    x.pains = (x.pains || []).filter(e => e.d !== today()).concat({ d: today(), p: top }).slice(-60);
    x.morn = top ? today() : null;
    if (p > painLimit(x)) { over.push(x); x.notYet = today(); x.chk = null; } // no "ready for the next stage?" on a day like this
  });
  save();
  if (!over.length) { toast(list.some(x => pv[x.id]) ? 'הכאב בגבול הסביר לשלב הזה. מחר אשאל אם הוא עבר.' : 'בלי כאב. מעולה.', 3200); done(); return; }
  const ask = i => i >= over.length ? done() : painBackModal(over[i], `${painName(over[i])}: כאב ${pv[over[i].id]} מתוך 10, יותר מדי לשלב הזה`, () => ask(i + 1));
  ask(0);
}
function rehabMorn(id, yes) {
  const x = injuries().find(i => i.id === id); if (!x) return;
  x.morn = null; x.checked = today();
  if (yes) { save(); toast('מצוין. ממשיכים.', 2000); render(); return; }
  x.notYet = today(); x.chk = null; save(); render();
  painBackModal(x, 'הכאב מאתמול לא עבר עד הבוקר');
}
const mornAsk = x => !!(x.morn && x.morn < today() && daysAgo(x.morn) <= 2);
const stageAsks = x => mornAsk(x) || stageNext(x).ready;
function stageNextHtml(x) {
  const n = stageNext(x), t = rehabTrack(x), s = n.s;
  // morning after a rehab session: did yesterday's pain settle? (asked for 2 days, then dropped)
  if (mornAsk(x))
    return `<div class="rnext ready rq"><span class="small muted">בדיקת בוקר · ${esc(painName(x))}</span><b>הכאב מהשיקום של ${daysAgo(x.morn) === 1 ? 'אתמול' : 'שלשום'} עבר?</b>
      <div class="row" style="gap:8px"><button class="btn small primary" onclick="rehabMorn(${x.id},1)">כן, עבר</button><button class="btn small ghost" onclick="rehabMorn(${x.id},0)">לא, עדיין כואב</button></div></div>`;
  const stuck = s < 5 && stageDays(x) >= 14 ? '<p class="small warn mt">כבר שבועיים בשלב הזה. זה קורה, אבל כדאי להראות את האזור לפיזיותרפיסט או לרופא.</p>' : '';
  if (!n.ready) return `<div class="rnext"><span>⏳ ${esc(n.txt)}</span></div>${stuck}`;
  const pass = s >= 5 ? LAST_PASS : t.pass[s - 1], i = x.chk && x.chk.d === today() ? x.chk.i : 0;
  return `<div class="rnext ready rq"><span class="small muted">${esc(painName(x))} · בדיקת מעבר ל${s >= 5 ? 'סיום השיקום' : `שלב ${s + 1}`} · שאלה ${i + 1} מתוך ${pass.length}</span>
    <b>${esc(pass[i])}?</b>
    ${passHint(t, pass[i]) ? `<p class="small muted rhint">${passHint(t, pass[i])}</p>` : ''}
    <div class="row" style="gap:8px"><button class="btn small primary" onclick="rehabAns(${x.id},1)">כן</button><button class="btn small ghost" onclick="rehabAns(${x.id},0)">עדיין לא</button></div></div>${stuck}`;
}
function rehabAns(id, yes) {
  const x = injuries().find(i => i.id === id); if (!x) return;
  const t = rehabTrack(x), s = rehabStage(x), pass = s >= 5 ? LAST_PASS : t.pass[s - 1];
  const i = x.chk && x.chk.d === today() ? x.chk.i : 0;
  x.checked = today();
  if (!yes) { x.notYet = today(); x.chk = null; save(); toast('בסדר, זה רגיל. ממשיכים בתרגילים של השלב הזה, ואשאל שוב מחר.', 3500); render(); return; }
  if (i + 1 < pass.length) { x.chk = { d: today(), i: i + 1 }; save(); render(); return; }
  x.chk = null; x.notYet = null;
  if (s >= 5) { healInjury(x.id, true); return; } // these answers are the check
  setStage(x, s + 1); save(); syncReminder();
  toast(`עברת לשלב ${s + 1}: ${stageName(x)}. התרגילים התעדכנו.`, 3500); render();
}

// ---------- the rehab sheet: 1 what to do every day, 2 how to move on, 3 if it got worse ----------
function rehabSheet(id) {
  const x = injuries().find(i => i.id === id); if (!x) return;
  if (acutePhase(x)) { acuteSheet(); return; } // stage 0: rest, no exercises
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
    <p>לא צריך ללחוץ כלום. האפליקציה תשאל אותך בכרטיס בבית, כן או לא:</p>
    <ul class="notes">${pass.map(c => `<li>${esc(c)}?${passHint(t, c) ? `<br><span class="small muted">${passHint(t, c)}</span>` : ''}</li>`).join('')}</ul>
    <p class="rrule">${wait ? `⏳ ${esc(stageNext(x).txt)}` : '🎯 השאלות מחכות לך עכשיו בכרטיס בבית.'} כן על הכל: עוברים לבד. "עדיין לא": ממשיכים בשלב הזה ונשאל שוב מחר.</p>
    ${(x.pains || []).length >= 2 ? `<h3 class="mt">הכאב באימוני השיקום</h3><div class="pgraph">${x.pains.slice(-14).map(e => `<i class="${e.p > painLimit(x) ? 'hi' : ''}" style="height:${8 + e.p * 9}%" title="${e.d}"><b>${e.p}</b></i>`).join('')}</div><p class="small muted">14 האימונים האחרונים. קו שיורד = מחלים.</p>` : ''}
    <h3 class="mt">3. אם החמיר</h3>
    <p class="small">${esc(painRule(t))}</p>
    ${s > 1 ? `<button class="btn ghost" id="rhBack">החמיר: חוזרים לשלב ${s - 1}</button>` : ''}
    ${!last ? '<button class="btn ghost small" id="rhHeal">כבר לא כואב בכלל: החלמתי</button>' : ''}
    <button class="btn ghost small" id="rhClose">סגירה</button>
    <p class="small muted">מבוסס על: ${esc(t.src)}; Ardern 2016 (חזרה לספורט לפי קריטריונים).${x.sev >= 3 ? ' כאב חזק או שלא משתפר תוך שבועיים: רופא או פיזיותרפיסט.' : ''}</p>`, m => {
    const go = $('#rhGo', m); go.classList.add('primary');
    go.onclick = () => { closeModal(); preStart('rehab'); };
    if ($('#rhBack', m)) $('#rhBack', m).onclick = () => { closeModal(); setStage(x, s - 1); save(); syncReminder(); toast(`חזרה לשלב ${s - 1}. זה חלק רגיל מהשיקום, לא כישלון.`, 3200); render(); };
    if ($('#rhHeal', m)) $('#rhHeal', m).onclick = () => { closeModal(); healInjury(x.id); };
    $('#rhClose', m).onclick = closeModal;
  });
}

