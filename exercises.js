// Exercise library: text, coaching cues and animation keyframes.
// Animation coordinates: viewBox 0 0 200 200, figure faces right.
// Most poses are written on a floor at y=150 and shifted down by `oy` (40) so the floor sits at y=190.
// Pose keys: h = hip [x,y], t = torso angle (0 down, 90 right, 180 up), hd = extra head tilt,
// hn/hf = near/far hand target, fn/ff = near/far ankle target, fa/ffa = near/far foot angle,
// kb = knee bend side, eb = elbow bend side. d = ms to reach the frame, w = ms to hold it.

const STAND = { h: [100, 81], t: 180, hn: [104, 84], hf: [96, 84], fn: [104, 148], ff: [96, 148], kb: -1, eb: 1 };
const P = (base, extra) => Object.assign({}, base, extra);
// standing seen from the front (flat 3D view): sw spreads the shoulders and hips across the picture
const STAND_F = { h: [100, 81], t: 180, sw: 15, hn: [70, 84], hf: [130, 84], fn: [91, 148], ff: [109, 148], kb: -1, eb: 1 };

const PULL_TOP = { h: [88, 73.5], t: 182, hd: 0, hn: [108, 20], hf: [107, 20], fn: [74, 121.5], ff: [72, 119.5], fa: 3, kb: -1, eb: 1 };
const PULL_BOT = P(PULL_TOP, { h: [100, 120], t: 180, fn: [86, 168], ff: [84, 166] });

const BRIDGE_DOWN = { h: [105, 140], t: 270, hd: 0, hn: [109, 147], hf: [109, 147], fn: [135, 147], ff: [133, 147], kb: -1, eb: 1 };
const BRIDGE_UP = P(BRIDGE_DOWN, { h: [103, 124.5], t: 288.5, hd: -18.5 });

const SPLIT_UP = { h: [100, 88], t: 180, hn: [102, 92], hf: [98, 92], fn: [130, 148], ff: [70, 138], fa: 90, ffa: -10, kb: -1, eb: 1 };
const SPLIT_DOWN = P(SPLIT_UP, { h: [97.5, 109.5], hn: [100, 114], hf: [97, 114], ff: [68, 142], ffa: -55 });

const CALF_DOWN = { h: [100, 81], t: 178, hn: [140, 40], hf: [140, 44], fn: [100, 148], ff: [98, 148], fa: 90, kb: -1, eb: 1 };
const CALF_UP = P(CALF_DOWN, { h: [100, 71], fn: [100, 138], ff: [98, 138], fa: 37 });

const PUSH_TOP = { h: [95.2, 113.8], t: 111.5, hn: [140, 148], hf: [140, 148], fn: [34, 138], ff: [34, 138], fa: 0, kb: -1, eb: 1 };
const PUSH_BOT = P(PUSH_TOP, { h: [99.9, 135.2], t: 92.5 });

// Pike push-up: hips high (inverted V), head goes down between the hands. Shoulder strength.
const PIKE_TOP = { h: [78.3, 86.4], t: 51, hd: -14, hn: [143, 148], hf: [143, 148], fn: [40, 142], ff: [40, 142], fa: 50, kb: -1, eb: 1 };
const PIKE_BOT = P(PIKE_TOP, { h: [92.4, 98.6], t: 64, hd: -30, fn: [42, 140], ff: [42, 140], fa: 58 });
// Side-lying hip abduction, seen from the front: lying on the side, top leg lifts. Glute medius.
const SIDE_DOWN = { h: [110, 134], t: 270, hd: 0, sw: 13, hn: [84, 146], hz: [16, 0], hf: [10, 147], fn: [176.5, 126.2], ff: [176, 146], fa: 180, kb: -1, eb: -1 };
// The straight top leg moves along an arc around the top hip (target just past leg length), so the knee never bends.
const sideAt = deg => { const r = deg * Math.PI / 180; return P(SIDE_DOWN, { fn: [110 + 66.5 * Math.cos(r), 126.2 - 66.5 * Math.sin(r)] }); };
const SIDE_UP = sideAt(30);

const Y_DOWN = { h: [88, 140], t: 90, hd: 0, hn: [182.6, 146], hf: [182.6, 146], hz: [22, -22], fn: [22, 145], ff: [22, 145], fa: -70, kb: 1, eb: -1 };
const Y_UP = P(Y_DOWN, { hn: [182.4, 132], hf: [182.4, 132] });

const DB_START = { h: [110, 140], t: 270, hn: [62, 88], hf: [62, 88], fn: [143, 107], ff: [143, 107], fa: 180, kb: -1, eb: 1 };

const HF_BASE = { h: [100, 112], t: 180, hn: [106, 110], hf: [104, 110], fn: [135, 148], ff: [60, 146], fa: 90, ffa: 280, kb: -1, eb: 1 };
const HF_STRETCH = P(HF_BASE, { h: [104, 114], t: 182, hn: [110, 16], hf: [112, 112] });

const SQ_DOWN = { h: [79, 113.6], t: 142.4, hd: 20, hn: [159.5, 75.6], hf: [157, 77], fn: [98.7, 148], ff: [100, 148], fa: 90, kb: -1, eb: 1 };
// the same pose moved dx along the floor (feet included, so nothing slides)
const SX = (p, dx) => { const o = Object.assign({}, p); ['h', 'hn', 'hf', 'fn', 'ff'].forEach(k => { if (o[k]) o[k] = [o[k][0] + dx, o[k][1]]; }); return o; };

// Arm circles seen from the front (flat 3D view): arms straight out to the sides at shoulder height, the hands
// drawing circles in depth (hz) around that line. Forward circles first, then backward.
function circlePoints() {
  const out = [], r = 20, Lx = Math.sqrt(51.5 * 51.5 - r * r), n = 16;
  for (const dir of [1, 1, -1, -1]) {
    for (let i = 0; i < n; i++) {
      const a = dir * i / n * 2 * Math.PI, y = 33 - r * Math.cos(a), z = Math.round(r * Math.sin(a) * 10) / 10;
      out.push(P(STAND_F, { hn: [85 - Lx, y], hf: [115 + Lx, y], hz: [z, z], d: 150, label: dir > 0 ? 'סיבובים גדולים קדימה' : 'ועכשיו אחורה' }));
    }
  }
  return out;
}

// Walking and running built from the joint angles of real gait, sampled over one stride (sagittal plane, after
// Winter 1991 for walking and Novacheck 1998 for running). Hip and shoulder angles are flexion from the body's
// down axis, knee and elbow flexion from straight, ankle dorsiflexion from neutral. The figure moves on the spot as
// on a treadmill: the hip stays over the same point and the foot on the ground goes back under it. Each arm
// swings opposite its own leg. The hip height keeps the lowest foot on the floor; running has two short flights.
function curve(pts) {  // periodic Catmull-Rom through [percent of stride, value]; the first and last values match
  return ph => {
    const x = (((ph % 1) + 1) % 1) * 100, n = pts.length - 1;
    let i = 0; while (i < n - 1 && pts[i + 1][0] <= x) i++;
    const p1 = pts[i], p2 = pts[i + 1], p0 = i > 0 ? pts[i - 1] : pts[n - 1], p3 = i + 2 <= n ? pts[i + 2] : pts[1];
    const k = (x - p1[0]) / (p2[0] - p1[0]), k2 = k * k, k3 = k2 * k;
    return .5 * (2 * p1[1] + (p2[1] - p0[1]) * k + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * k2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * k3);
  };
}
const COS = (a, ph0, ph) => a * Math.cos(2 * Math.PI * (ph - ph0));
const GAIT = {
  walk: { t: 178, hd: 2, ms: 1080,
    hip: curve([[0, 25], [10, 23], [20, 15], [30, 7], [40, 0], [50, -8], [56, -10], [62, -4], [68, 8], [75, 18], [82, 25], [88, 27], [94, 26], [100, 25]]),
    knee: curve([[0, 3], [6, 12], [14, 18], [24, 12], [34, 6], [42, 5], [50, 10], [56, 22], [62, 40], [70, 58], [76, 60], [83, 45], [90, 20], [96, 6], [100, 3]]),
    ank: curve([[0, 0], [6, -6], [12, -2], [22, 5], [34, 9], [44, 10], [52, 2], [58, -10], [63, -16], [68, -10], [76, -2], [86, 1], [100, 0]]),
    sh: ph => 3 - COS(16, 0, ph), el: ph => 20 + COS(8, .5, ph) },
  run: { t: 172, hd: 8, ms: 720, flight: [[.38, .5], [.88, 1]],
    hip: curve([[0, 32], [10, 22], [20, 12], [30, 1], [38, -8], [46, -6], [55, 7], [65, 24], [75, 38], [85, 44], [93, 40], [100, 32]]),
    knee: curve([[0, 22], [9, 36], [17, 40], [27, 30], [38, 16], [48, 42], [58, 78], [67, 98], [75, 98], [83, 74], [90, 45], [96, 28], [100, 22]]),
    ank: curve([[0, 2], [9, 14], [18, 17], [28, 6], [38, -18], [48, -12], [58, -4], [70, 4], [85, 3], [100, 2]]),
    sh: ph => 8 - COS(30, .88, ph), el: ph => 82 + COS(14, .38, ph) }
};
function gait(kind, o) {
  o = o || {};
  const G = GAIT[kind], n = o.n || 20, t = o.t || G.t, sh = o.sh || G.sh, el = o.el || G.el;
  const dv = a => { const r = a * Math.PI / 180; return [Math.sin(r), Math.cos(r)]; };
  const R = v => Math.round(v * 10) / 10;
  const leg = ph => {
    const a1 = t - 180 + G.hip(ph), a2 = a1 - Math.max(0, G.knee(ph)), v1 = dv(a1), v2 = dv(a2);
    const ank = [(v1[0] + v2[0]) * 33, (v1[1] + v2[1]) * 33], fa = a2 + 90 + G.ank(ph), tv = dv(fa);
    return { ank, fa, low: Math.max(ank[1], ank[1] + tv[1] * 11) };
  };
  const touch = ph => 148 - Math.max(leg(ph).low, leg(ph + .5).low);  // hip y with the lowest foot on the floor
  const out = [];
  for (let i = 0; i < n; i++) {
    const ph = i / n, N = leg(ph), F = leg(ph + .5);
    let y = touch(ph);
    for (const [a, b] of G.flight || []) if (ph > a && ph < b) {
      const k = (ph - a) / (b - a);
      y = Math.min(y, touch(a) + (touch(b) - touch(a)) * k - 12 * k * (1 - k));
    }
    const hip = [100, y], td = dv(t), S = [hip[0] + td[0] * 48, hip[1] + td[1] * 48];
    const hand = p => { const a1 = t - 180 + sh(p), a2 = a1 + el(p), v1 = dv(a1), v2 = dv(a2); return [R(S[0] + v1[0] * 27 + v2[0] * 25), R(S[1] + v1[1] * 27 + v2[1] * 25)]; };
    out.push({ h: [R(hip[0]), R(hip[1])], t, hd: G.hd, hn: hand(ph + .5), hf: hand(ph), fn: [R(hip[0] + N.ank[0]), R(hip[1] + N.ank[1])], ff: [R(hip[0] + F.ank[0]), R(hip[1] + F.ank[1])],
      fa: R(N.fa), ffa: R(F.fa), kb: -1, eb: 1, d: Math.round(G.ms * (o.slow || 1) / n), label: o.label });
  }
  return out;
}
// carrying a bag in each hand: arms hang straight, they barely swing
const CARRY_ARMS = { sh: ph => 2 - COS(4, 0, ph), el: () => 6 };

const EX = {
  march: {
    name: 'הליכה במקום עם ברכיים גבוהות', type: 'time', tag: 'חימום',
    why: 'מחמם את הגוף, מעלה דופק ומכין את הירכיים והאגן.',
    cues: ['ברך עולה לגובה המותן', 'יד נגדית זזה קדימה', 'גב זקוף, נושמים רגיל'],
    mistakes: ['לרכון קדימה', 'לעצור נשימה'],
    easier: 'הליכה רגילה במקום.', harder: 'ריצה קלה במקום.',
    yt: 'high knees march warm up',
    anim: { oy: 40, props: ['floor'], frames: [P(STAND, { fn: [116, 112], fa: 60, hn: [80, 78], hf: [120, 72], d: 420, label: 'ברך ימין למעלה' }), P(STAND, { d: 300, label: 'ברך ימין למעלה' }),
      P(STAND, { ff: [116, 112], ffa: 60, hn: [120, 72], hf: [80, 78], d: 420, label: 'ברך שמאל למעלה' }), P(STAND, { d: 300, label: 'ברך שמאל למעלה' })] }
  },
  armcircle: {
    name: 'סיבובי ידיים', type: 'time', tag: 'חימום',
    why: 'מחמם את מפרק הכתף לפני מתח ושכיבות סמיכה.',
    cues: ['סיבובים גדולים ואיטיים', 'חצי זמן קדימה, חצי אחורה', 'בטן מעט מכווצת'],
    mistakes: ['סיבובים קטנים ומהירים', 'להרים כתפיים לאוזניים'],
    easier: 'סיבובים קטנים יותר.', harder: 'להחזיק בקבוק מים קטן בכל יד.',
    yt: 'arm circles shoulder warm up',
    anim: { oy: 40, props: ['floor'], frames: circlePoints() }
  },
  squat: {
    name: 'סקוואט (כפיפת ברכיים)', type: 'reps', tag: 'חימום',
    why: 'מחמם ירכיים וישבן, ומלמד תנועה נכונה של הברכיים.',
    cues: ['רגליים ברוחב כתפיים', 'ישבן אחורה כמו לשבת על כיסא', 'ברכיים לכיוון האצבעות, לא פנימה', 'עקבים על הרצפה'],
    mistakes: ['ברכיים קורסות פנימה (נפוץ עם פלטפוס)', 'עקבים מתרוממים', 'גב מתעגל'],
    easier: 'סקוואט עד כיסא: מתיישבים ונעמדים.', harder: 'להאט: 3 שניות למטה.',
    yt: 'bodyweight squat proper form beginners',
    anim: { oy: 40, props: ['floor'], frames: [P(STAND, { h: [99.4, 81], hn: [103.4, 84], hf: [95.4, 84], fn: [98.7, 148], ff: [100, 148], d: 900, w: 200, label: 'עמידה זקופה' }), P(SQ_DOWN, { d: 1200, w: 200, label: 'ישבן אחורה, ברכיים לכיוון האצבעות' })] }
  },
  hang: {
    name: 'תלייה על מוט', type: 'time', tag: 'חימום',
    why: 'מחזק אחיזה, מכין כתפיים ומשחרר את הגב.',
    cues: ['אחיזה ברוחב כתפיים', 'כתפיים מעט למטה (לא תלויות "באוזניים")', 'רגליים רפויות'],
    mistakes: ['להתנדנד', 'להמשיך לתלות כששורש כף היד כואב'],
    easier: 'רגליים נוגעות קלות בכיסא.', harder: 'תלייה ביד אחת, כשתלייה רגילה כבר קלה.',
    yt: 'dead hang how to',
    anim: { oy: 0, props: ['bar'], frames: [P(PULL_BOT, { d: 1500, label: 'תלייה רגועה' }), P(PULL_BOT, { h: [101, 120], d: 1500, label: 'נושמים' })] }
  },
  bridge: {
    name: 'גשר עכוז', type: 'reps', tag: 'ירכיים ואגן',
    why: 'מחזק את שרירי הישבן ומאזן את האגן (pelvic tilt). הבסיס לריצה ולרגליים חזקות.',
    cues: ['גב על הרצפה, ברכיים כפופות, כפות רגליים ברוחב אגן', 'דוחפים דרך העקבים', 'מכווצים ישבן חזק למעלה: מחזיקים 2 שניות', 'צלעות למטה, לא מקשתים את הגב'],
    mistakes: ['לקשת את הגב התחתון במקום להרים עם הישבן', 'ברכיים נפתחות לצדדים', 'לעלות מהר בלי עצירה'],
    easier: 'טווח קטן יותר, בלי עצירה.', harder: 'גשר על רגל אחת.',
    yt: 'glute bridge proper form',
    anim: { oy: 40, props: ['floor'], frames: [P(BRIDGE_DOWN, { d: 1200, w: 400, label: 'גב על הרצפה' }), P(BRIDGE_UP, { d: 1000, w: 2000, label: 'דחיפה בעקבים + כיווץ ישבן (2 שניות)' })] }
  },
  split: {
    name: 'לאנג׳ סטטי (Split squat)', type: 'reps', perSide: true, tag: 'רגליים',
    why: 'מחזק כל רגל בנפרד: ירך, ישבן ויציבות ברך. מעולה לפלטפוס וליציבות בריצה.',
    cues: ['צעד גדול, הרגליים לא על אותו קו (כמו על פסי רכבת)', 'יורדים ישר למטה', 'ברך קדמית מעל הקרסול ולא קורסת פנימה', 'גב זקוף'],
    mistakes: ['ברך קדמית נופלת פנימה', 'צעד קצר מדי', 'לרכון קדימה'],
    easier: 'להחזיק קיר או כיסא לשיווי משקל, טווח קטן.', harder: 'רגל אחורית על ספה (בולגרי).',
    yt: 'split squat proper form',
    anim: { oy: 40, props: ['floor'], frames: [P(SPLIT_UP, { d: 1000, w: 300, label: 'עמידת צעד' }), P(SPLIT_DOWN, { d: 1400, w: 300, label: 'יורדים ישר למטה, ברך אחורית כמעט נוגעת' })] }
  },
  shortfoot: {
    name: 'קיצור כף רגל (Short foot)', type: 'reps', perSide: true, tag: 'כפות רגליים',
    why: 'מחזק את השרירים הקטנים שמחזיקים את קשת כף הרגל. התרגיל עם הראיות הכי טובות לפלטפוס.',
    cues: ['בישיבה על כיסא, כף רגל יחפה שטוחה על הרצפה', 'מקרבים את כרית כף הרגל לעקב: הקשת עולה', 'האצבעות נשארות שטוחות ורפויות (לא מקפלים)', 'מחזיקים 5 שניות, משחררים'],
    mistakes: ['לקפל את האצבעות', 'לגלגל את כף הרגל החוצה', 'לעצור נשימה'],
    easier: 'לעזור עם היד בהתחלה.', harder: 'בעמידה, ואחר כך על רגל אחת.',
    yt: 'short foot exercise flat feet',
    anim: { custom: 'foot', frames: [{ arch: 6, toe: 166, d: 1000, w: 600, label: 'יושבים, כף הרגל רפויה' }, { arch: 24, toe: 154, d: 900, w: 4000, label: 'מקצרים: הקשת עולה, אצבעות שטוחות (5 שניות)' }] }
  },
  calf: {
    name: 'הרמות עקב', type: 'reps', tag: 'כפות רגליים',
    why: 'מחזק את השוקיים ואת קשת כף הרגל. חשוב לריצה בלי כאבים.',
    cues: ['יד על קיר לשיווי משקל', 'עולים גבוה על הבהונות: משקל על האצבע הגדולה', 'שנייה למעלה', 'יורדים לאט (3 שניות)'],
    mistakes: ['כף רגל מתגלגלת החוצה', 'קפיצות מהירות'],
    easier: 'טווח קטן יותר.', harder: 'על מדרגה, או על רגל אחת.',
    yt: 'calf raises proper form slow',
    anim: { oy: 40, props: ['floor', 'wall'], frames: [P(CALF_DOWN, { d: 2500, w: 300, label: 'יורדים לאט (3 שניות)' }), P(CALF_UP, { d: 900, w: 1000, label: 'עולים גבוה על הבהונות' })] }
  },
  balance: {
    name: 'עמידה על רגל אחת', type: 'time', tag: 'קרסול',
    why: 'אחרי נקע בקרסול, 6 שבועות של תרגילי שיווי משקל מורידים נקע חוזר בכמעט חצי (Hupperets 2009). מאמן את החיישנים בקרסול.',
    cues: ['עומדים על הרגל שנפגעה, ברך רכה', 'יד ליד קיר, לא נשענים', 'מחזיקים 30 שניות, ואז הרגל השנייה', 'קל? עיניים עצומות, או על כרית'],
    mistakes: ['לנעול את הברך', 'להישען על הקיר כל הזמן'],
    easier: 'אצבע אחת על הקיר.', harder: 'עיניים עצומות, ואחר כך על כרית או מגבת מגולגלת.',
    yt: 'single leg balance ankle sprain rehab',
    anim: { oy: 40, props: ['floor', 'wall'], frames: [P(CALF_DOWN, { d: 900, w: 2500, label: 'רגל אחת, 30 שניות' }), P(CALF_DOWN, { ff: [112, 120], ffa: 35, d: 900, w: 2500, label: 'ברך רכה, לא נשענים' })] }
  },
  negative: {
    name: 'מתח שלילי (ירידה איטית)', type: 'reps', tag: 'גב וידיים',
    why: 'הדרך הכי טובה לבנות כוח מתח. השרירים חזקים יותר בירידה, ולכן מתאמנים שם.',
    cues: ['קופצים (או עולים מכיסא) עד שהסנטר מעל המוט', 'יורדים לאט במשך 5 שניות: סופרים בקול', 'עד ידיים כמעט ישרות', 'יורדים לרצפה וחוזרים'],
    mistakes: ['ליפול מהר בסוף הירידה', 'להתנדנד', 'לקפוץ למעלה מהר מדי ולהיפצע'],
    easier: 'ירידה של 3 שניות.', harder: 'ירידה של 8 שניות.',
    yt: 'negative pull ups how to',
    anim: { oy: 0, props: ['bar'], frames: [P(PULL_TOP, { d: 700, w: 600, label: 'סנטר מעל המוט' }), P(PULL_BOT, { d: 5000, w: 500, label: 'ירידה איטית: 5 שניות' })] }
  },
  pullup: {
    name: 'מתח', type: 'reps', tag: 'גב וידיים',
    why: 'המטרה הגדולה. מחזק גב, כתפיים וידיים.',
    cues: ['מתחילים מתלייה מלאה, כתפיים למטה', 'מושכים את החזה למוט, מרפקים למטה', 'סנטר מעל המוט', 'יורדים בשליטה עד ידיים ישרות'],
    mistakes: ['חצי טווח', 'לבעוט ברגליים', 'לעשות עד כישלון מוחלט בכל סט'],
    easier: 'מתח שלילי במקום.', harder: 'הוסף חזרה אחת לסט הראשון.',
    yt: 'strict pull up proper form',
    anim: { oy: 0, props: ['bar'], frames: [P(PULL_BOT, { d: 1400, w: 400, label: 'יורדים בשליטה עד ידיים ישרות' }), P(PULL_TOP, { d: 1100, w: 300, label: 'מושכים: חזה למוט' })] }
  },
  pushup: {
    name: 'שכיבות סמיכה', type: 'reps', tag: 'חזה וכתפיים',
    why: 'מחזק חזה, כתפיים וידיים, וגם את הבטן (קרש בתנועה).',
    cues: ['ידיים קצת יותר רחב מהכתפיים', 'גוף ישר כמו קרש: מכווצים ישבן ובטן', 'מרפקים ב-45° מהגוף, לא לצדדים', 'יורדים עד שהחזה קרוב לרצפה'],
    mistakes: ['אגן צונח (גב מקושת)', 'ישבן באוויר', 'חצי טווח', 'מרפקים פתוחים ל-90°'],
    easier: 'ידיים על ספסל/מיטה. כואב בשורש כף היד? שכיבות על אגרופים.', harder: 'ירידה של 3 שניות.',
    yt: 'perfect push up form beginners',
    anim: { oy: 40, props: ['floor'], frames: [P(PUSH_TOP, { d: 900, w: 300, label: 'דוחפים את הרצפה: גוף ישר' }), P(PUSH_BOT, { d: 1500, w: 200, label: 'יורדים עד שהחזה קרוב לרצפה' })] }
  },
  yraise: {
    name: 'הרמת Y על הבטן', type: 'reps', tag: 'כתפיים ויציבה',
    why: 'מחזק את השרירים שמייצבים את הכתף ומיישרים את היציבה. מגן על הכתפיים במתח.',
    cues: ['שוכבים על הבטן, ידיים באלכסון קדימה (צורת Y)', 'אגודלים למעלה', 'מרימים ידיים מהרצפה ומחזיקים 2 שניות', 'מצח קרוב לרצפה, צוואר ארוך'],
    mistakes: ['להרים את הראש גבוה', 'להרים כתפיים לאוזניים', 'תנועה מהירה'],
    easier: 'ידיים בצורת T (לצדדים).', harder: 'להחזיק בקבוקי מים קטנים.',
    yt: 'prone Y raise shoulder exercise',
    anim: { oy: 40, props: ['floor'], frames: [P(Y_DOWN, { d: 1200, w: 300, label: 'ידיים על הרצפה בצורת Y' }), P(Y_UP, { d: 900, w: 2000, label: 'מרימים, אגודלים למעלה: 2 שניות' })] }
  },
  deadbug: {
    name: 'דד באג (Dead bug)', type: 'reps', perSide: true, tag: 'בטן ואגן',
    why: 'מלמד את הבטן להחזיק את האגן במקום. מעולה ל-pelvic tilt ולגב תחתון.',
    cues: ['שוכבים על הגב, ידיים לתקרה, ברכיים ב-90°', 'מצמידים את הגב התחתון לרצפה', 'מרחיקים יד ורגל נגדיות לאט', 'נושפים בזמן ההרחקה וחוזרים'],
    mistakes: ['הגב מתרומם מהרצפה', 'תנועה מהירה', 'עצירת נשימה'],
    easier: 'להזיז רק רגל, בלי יד.', harder: 'להחזיק 2 שניות בהרחקה.',
    yt: 'dead bug exercise proper form',
    anim: { oy: 40, props: ['floor'], frames: [
      P(DB_START, { d: 1300, w: 500, label: 'ידיים לתקרה, ברכיים ב-90°' }),
      P(DB_START, { hn: [12, 134], ff: [176, 134], d: 1700, w: 600, label: 'יד ורגל נגדיות מתרחקות: גב צמוד' }),
      P(DB_START, { d: 1300, w: 500, label: 'חוזרים' }),
      P(DB_START, { hf: [12, 134], fn: [176, 134], d: 1700, w: 600, label: 'עכשיו הצד השני' })] }
  },
  hipflex: {
    name: 'מתיחת כופף ירך', type: 'time', perSide: true, tag: 'שחרור',
    why: 'משחרר את שריר כופף הירך שמושך את האגן קדימה (pelvic tilt קדמי), במיוחד אחרי ישיבה ארוכה.',
    cues: ['ברך אחת על הרצפה (על כרית), רגל שנייה קדימה', 'מכווצים את הישבן של הרגל האחורית', 'דוחפים אגן מעט קדימה: לא מקשתים גב', 'אפשר להרים יד מעל הראש'],
    mistakes: ['לקשת את הגב במקום לדחוף אגן', 'ברך קדמית עוברת הרבה את האצבעות'],
    easier: 'טווח קטן יותר.', harder: 'יד מעל הראש ונטייה קלה הצידה.',
    yt: 'half kneeling hip flexor stretch',
    anim: { oy: 40, props: ['floor'], frames: [P(HF_BASE, { d: 1400, w: 600, label: 'ברך אחורית על הרצפה' }), P(HF_STRETCH, { d: 1600, w: 3000, label: 'ישבן מכווץ, אגן קדימה: מרגישים מתיחה בירך' })] }
  },
  pike: {
    name: 'שכיבות סמיכה בפייק (כתפיים)', type: 'reps', tag: 'כתפיים',
    why: 'מחזק את הכתפיים מלמעלה, כמו לחיצה מעל הראש. משלים את שכיבות הסמיכה ואת המתח, ובונה כתפיים חזקות ויציבות.',
    cues: ['מתחילים מעמידת V הפוכה: ישבן גבוה, ידיים ורגליים על הרצפה', 'מורידים את הראש לאט לרצפה, בין הידיים', 'מרפקים פונים אחורה, לא לצדדים', 'דוחפים חזרה למעלה עד ידיים ישרות'],
    mistakes: ['הישבן יורד והתרגיל הופך לשכיבת סמיכה רגילה', 'מרפקים פתוחים לצדדים', 'נחיתה על הראש'],
    easier: 'טווח קטן יותר, או רגליים קרובות יותר לידיים.', harder: 'רגליים על כיסא (ישבן גבוה יותר).',
    yt: 'pike push up beginner form',
    anim: { oy: 40, props: ['floor'], frames: [P(PIKE_TOP, { d: 900, w: 300, label: 'V הפוכה: ישבן גבוה, ידיים ישרות' }), P(PIKE_BOT, { d: 1500, w: 200, label: 'הראש יורד בין הידיים' })] }
  },
  sideleg: {
    name: 'הרמת רגל בשכיבה על הצד', type: 'reps', perSide: true, tag: 'ירכיים וברכיים',
    why: 'מחזק את שריר הישבן הצדדי (gluteus medius), שמונע מהברכיים לקרוס פנימה. חשוב במיוחד עם פלטפוס, ולריצה בלי כאבי ברכיים.',
    cues: ['שוכבים על הצד, גוף בקו ישר מהראש ועד הרגליים', 'מרימים את הרגל העליונה לאט, בערך 30 מעלות', 'העקב מוביל, והאצבעות פונות קדימה ולא למעלה', 'יורדים לאט, בלי להניח את הרגל לגמרי'],
    mistakes: ['לסובב את הרגל כך שהאצבעות פונות לתקרה', 'לגלגל את האגן אחורה', 'להניף מהר עם תנופה'],
    easier: 'טווח קטן יותר, או ברך תחתונה כפופה לייצוב.', harder: 'להחזיק 2 שניות למעלה, או גומייה סביב הברכיים.',
    yt: 'side lying hip abduction form',
    anim: { oy: 40, props: ['floor'], frames: [P(SIDE_DOWN, { d: 650, w: 300, label: 'שוכבים על הצד, גוף ישר' }), P(sideAt(15), { d: 500, label: 'רגל עליונה למעלה, עקב מוביל' }), P(SIDE_UP, { d: 500, w: 900, label: 'רגל עליונה למעלה, עקב מוביל' }), P(sideAt(15), { d: 650, label: 'יורדים לאט' })] }
  },
  run: {
    name: 'ריצה קלה', type: 'time', tag: 'ריצה',
    why: 'בונה סיבולת לב-ריאה בהדרגה.',
    cues: ['קצב שיחה: אפשר לדבר במשפטים', 'צעדים קצרים ומהירים', 'נוחתים מתחת לגוף, לא על העקב רחוק קדימה', 'ידיים רפויות'],
    mistakes: ['לרוץ מהר מדי בהתחלה', 'צעדים ארוכים'],
    easier: 'יותר הליכה, פחות ריצה.', harder: 'עוד מקטע ריצה.',
    yt: 'beginner running form tips',
    anim: { oy: 40, props: ['floor'], lin: true, frames: gait('run', { label: 'צעדים קצרים, נוחתים מתחת לגוף' }) }
  },
  walk: {
    name: 'הליכה מהירה', type: 'time', tag: 'ריצה',
    why: 'התאוששות פעילה בין מקטעי ריצה.',
    cues: ['הליכה מהירה, לא טיול', 'נושמים עמוק'],
    mistakes: ['לעצור לגמרי'],
    easier: 'הליכה רגילה.', harder: 'הליכה בעלייה.',
    yt: 'brisk walking form',
    anim: { oy: 40, props: ['floor'], lin: true, frames: gait('walk', { label: 'הליכה מהירה, ידיים מתנדנדות' }) }
  }
};

// ---- back, shoulder and wrist care (v2.0) ----
// Quadruped (on hands and knees): hands under shoulders, knees under hips.
const QUAD = { h: [76, 113], t: 109, hd: -15, hn: [121, 148], hf: [121, 148], fn: [43, 146], ff: [43, 146], fa: 280, kb: -1, eb: 1 };
// Side plank on the forearm, seen from the front (head on the left). The top hand rests on the top of the hip,
// elbow bent and pointing at the ceiling, a little in front of the body so it stays in sight.
const SP_UP = { h: [111.5, 120.1], t: 254.2, hd: 0, sw: 13, hn: [107, 105.6], hz: [5, 0], hf: [61.8, 147], rf: 0, fn: [177.1, 130.6], ff: [172.9, 145.6], fa: 180, kb: -1, eb: -1 };
const SP_DOWN = P(SP_UP, { h: [115, 135], t: 238, hn: [114.7, 119.9] });
// McGill curl-up: on the back, one knee bent, hands under the lower back.
const CU_DOWN = { h: [105, 140], t: 270, hd: 0, hn: [108.6, 146], hf: [108.6, 146], fn: [170, 146], ff: [135, 147], fa: 180, ffa: 90, kb: -1, eb: 1 };
const CU_UP = P(CU_DOWN, { t: 262, hd: -8 });
// Side-lying external rotation, seen from the front: elbow at the side, forearm turns up.
const ER_DOWN = P(SIDE_DOWN, { hn: [89, 116], rn: -70, hz: [0, 0], fn: [176.5, 126.2] });
const ER_UP = P(ER_DOWN, { rn: 80 });
const SEAT = { h: [96, 115], t: 130, hd: -20, hn: [142, 106], hf: [140, 107], fn: [131, 148], ff: [129, 148], fa: 90, kb: -1, eb: 1 };
// Inverted row under a sturdy table (no pull-up bar): heels on the floor, body straight, chest to the table edge.
const ROW_BOT = { h: [87.1, 129.6], t: 255.6, hd: 0, hn: [70.5, 76], hf: [70.5, 76], fn: [151.1, 146], ff: [151.1, 146], fa: 170.6, kb: -1, eb: 1 };
const ROW_TOP = P(ROW_BOT, { h: [95.8, 109.9], t: 236.9, fa: 152 });

Object.assign(EX, {
  catcamel: {
    name: 'חתול-גמל', type: 'reps', tag: 'גב תחתון',
    why: 'מניע את עמוד השדרה בעדינות ומשחרר נוקשות בגב התחתון לפני אימון. McGill ממליץ עליו לפני תרגילי הליבה.',
    cues: ['על ארבע: ידיים מתחת לכתפיים, ברכיים מתחת לאגן', 'מעגלים את הגב למעלה לאט, הראש יורד', 'אחר כך מורידים את הבטן: הגב שוקע מעט והראש עולה', 'תנועה רכה, בלי לדחוף לקצה'],
    mistakes: ['לדחוף לטווח שכואב', 'תנועה מהירה'],
    easier: 'טווח קטן יותר.', harder: 'אין צורך: זה חימום, לא תרגיל כוח.',
    yt: 'cat camel mcgill',
    anim: { oy: 40, props: ['floor'], frames: [P(QUAD, { h: [76, 112], sp: 7, hd: -45, d: 1600, w: 500, label: 'מעגלים גב למעלה, ראש למטה' }), P(QUAD, { h: [76, 114], sp: -5, hd: 25, d: 1600, w: 500, label: 'בטן למטה, ראש למעלה' })] }
  },
  birddog: {
    name: 'ציפור-כלב (Bird dog)', type: 'reps', perSide: true, tag: 'גב תחתון',
    why: 'חלק מ-"שלושת הגדולים" של McGill לגב. מחזק את הגב והישבן בלי עומס על עמוד השדרה, ומלמד לייצב את האגן.',
    cues: ['על ארבע, גב ישר וטבעי', 'מושיטים יד אחת קדימה ורגל נגדית אחורה', 'העקב נדחף אחורה, לא למעלה', 'מחזיקים 8-10 שניות, מחליפים צד'],
    mistakes: ['להרים את הרגל גבוה מדי ולקשת את הגב', 'האגן מסתובב לצד', 'לעצור נשימה'],
    easier: 'רק רגל, בלי יד.', harder: 'לצייר ריבוע קטן ביד וברגל בזמן ההחזקה.',
    yt: 'bird dog exercise mcgill',
    anim: { oy: 40, props: ['floor'], frames: [P(QUAD, { d: 1000, w: 500, label: 'על ארבע, גב ישר' }), P(QUAD, { hn: [170, 92], ff: [11, 108], ffa: 260, d: 1400, w: 2500, label: 'יד קדימה, רגל נגדית אחורה: מחזיקים' }), P(QUAD, { d: 1200, w: 400, label: 'חוזרים לאט' })] }
  },
  sideplank: {
    name: 'פלאנק צד על המרפק', type: 'time', perSide: true, tag: 'גב תחתון',
    why: 'מחזק את שרירי הצד של הבטן והגב, שמחזיקים את עמוד השדרה ואת האגן יציבים. על המרפק, כך ששורש כף היד לא עובד.',
    cues: ['שוכבים על הצד, מרפק מתחת לכתף', 'מרימים אגן עד קו ישר מהראש לרגליים', 'יד עליונה על המותן', 'נושמים רגיל'],
    mistakes: ['אגן נופל למטה', 'הכתף "שוקעת" לתוך האוזן', 'להחזיק עד שכואב בגב'],
    easier: 'ברכיים כפופות על הרצפה.', harder: 'רגליים ישרות, ואחר כך להרים רגל עליונה.',
    yt: 'side plank mcgill beginner',
    anim: { oy: 40, props: ['floor'], frames: [P(SP_DOWN, { d: 900, w: 400, label: 'מרפק מתחת לכתף' }), P(SP_UP, { d: 1100, w: 3000, label: 'אגן למעלה, גוף ישר: מחזיקים' })] }
  },
  curlup: {
    name: 'כפיפה של McGill (Curl-up)', type: 'reps', tag: 'גב תחתון',
    why: 'מחזק את שרירי הבטן הקדמיים בלי לכופף את הגב התחתון. חלופה לכפיפות בטן, שעדיפה כשהגב רגיש.',
    cues: ['על הגב, רגל אחת כפופה ואחת ישרה', 'ידיים מתחת לגב התחתון, שומרים על הקשת הטבעית', 'מרימים ראש וכתפיים כמה סנטימטרים בלבד, סנטר לא נצמד לחזה', 'מחזיקים 8 שניות, יורדים'],
    mistakes: ['להרים גבוה (זו כבר כפיפת בטן)', 'למשוך בצוואר', 'להצמיד את הגב לרצפה'],
    easier: 'החזקה של 5 שניות.', harder: 'להרים גם מרפקים מהרצפה.',
    yt: 'mcgill curl up',
    anim: { oy: 40, props: ['floor'], frames: [P(CU_DOWN, { d: 900, w: 500, label: 'ידיים מתחת לגב התחתון' }), P(CU_UP, { d: 900, w: 3000, label: 'ראש וכתפיים עולים מעט: 8 שניות' })] }
  },
  scappull: {
    name: 'מתח שכמות (Scap pull)', type: 'reps', tag: 'כתפיים ויציבה',
    why: 'מלמד את הכתף "להינעל" במקום לפני מתח. מחזק את השרירים שמייצבים את השכמה, ומחליף תלייה רפויה שמעמיסה על מפרק כתף לא יציב.',
    cues: ['תלויים עם ידיים ישרות', 'מורידים את הכתפיים מהאוזניים: הגוף עולה 2-3 ס"מ', 'הידיים נשארות ישרות', 'מחזיקים שנייה וחוזרים לאט'],
    mistakes: ['לכופף מרפקים', 'לצנוח לתלייה רפויה בין החזרות'],
    easier: 'רגליים נוגעות קלות בכיסא.', harder: 'להחזיק 3 שניות למעלה.',
    yt: 'scapular pull ups',
    anim: { oy: 0, props: ['bar'], frames: [P(PULL_BOT, { d: 1200, w: 300, label: 'תלייה, ידיים ישרות' }), P(PULL_BOT, { h: [100, 116], fn: [86, 164], ff: [84, 162], d: 800, w: 1000, label: 'כתפיים למטה: הגוף עולה מעט' })] }
  },
  pushplus: {
    name: 'שכיבת סמיכה פלוס (Push-up plus)', type: 'reps', tag: 'כתפיים ויציבה',
    why: 'מחזק את השריר שמצמיד את השכמה לגוף (serratus). שריר חלש כאן הוא סיבה נפוצה לכתף לא יציבה ולכאב בכתף.',
    cues: ['עמידת שכיבת סמיכה (או על הברכיים), ידיים ישרות', 'מורידים את החזה רק מעט בין הכתפיים', 'דוחפים את הרצפה רחוק: הגב העליון מתעגל מעט', 'הידיים לא מתכופפות'],
    mistakes: ['לכופף מרפקים', 'אגן צונח'],
    easier: 'על הקיר בעמידה, או על הברכיים.', harder: 'החזקה של 2 שניות בדחיפה.',
    yt: 'push up plus serratus',
    anim: { oy: 40, props: ['floor'], frames: [P(PUSH_TOP, { h: [96, 117], t: 109.5, hd: 8, d: 900, w: 300, label: 'החזה יורד מעט בין הכתפיים' }), P(PUSH_TOP, { d: 900, w: 700, label: 'דוחפים את הרצפה רחוק' })] }
  },
  extrot: {
    name: 'סיבוב חיצוני בשכיבה על הצד', type: 'reps', perSide: true, tag: 'כתפיים ויציבה',
    why: 'מחזק את השרוול המסובב (rotator cuff), השרירים הקטנים שמחזיקים את ראש הזרוע במקום. הבסיס לכתף יציבה.',
    cues: ['שוכבים על הצד, מגבת מגולגלת בין המרפק לגוף', 'מרפק צמוד לגוף ב-90°', 'מסובבים את האמה למעלה לאט, בלי להזיז את המרפק', 'יורדים ב-3 שניות'],
    mistakes: ['המרפק מתרחק מהגוף', 'לגלגל את הגוף אחורה', 'משקל כבד מדי'],
    easier: 'בלי משקל.', harder: 'בקבוק מים של חצי ליטר, ואחר כך ליטר.',
    yt: 'side lying external rotation',
    anim: { oy: 40, props: ['floor'], frames: [P(ER_DOWN, { d: 900, w: 300, label: 'מרפק צמוד, אמה למטה' }), P(ER_UP, { d: 1400, w: 600, label: 'מסובבים למעלה, המרפק לא זז' }), P(ER_DOWN, { d: 2200, w: 200, label: 'יורדים לאט' })] }
  },
  wristprep: {
    name: 'חימום שורש כף יד', type: 'time', tag: 'שורש כף יד',
    why: 'מכין את שורש כף היד לעומס של שכיבות סמיכה ופלאנק, ובונה טווח תנועה בהדרגה אחרי הנקע.',
    cues: ['על ארבע, אצבעות פרושות', 'מתנדנדים לאט קדימה ואחורה', 'מסובבים את הידיים בעדינות', 'עוצרים לפני כאב, רק מתיחה נעימה'],
    mistakes: ['לדחוף לכאב', 'תנועות מהירות'],
    easier: 'בעמידה, ידיים על שולחן.', harder: 'גם על גב כף היד (בעדינות).',
    yt: 'wrist warm up push ups',
    anim: { oy: 40, props: ['floor'], frames: [P(QUAD, { h: [84, 113], d: 1300, w: 300, label: 'מתנדנדים קדימה מעל הידיים' }), P(QUAD, { h: [68, 113], d: 1300, w: 300, label: 'ואחורה' })] }
  },
  wristext: {
    name: 'חיזוק שורש כף יד עם בקבוק', type: 'reps', perSide: true, tag: 'שורש כף יד',
    why: 'מחזק את השרירים סביב שורש כף היד, שנחלשים אחרי נקע. שורש חזק מאפשר שכיבות סמיכה ומתח בלי כאב.',
    cues: ['יושבים, אמה על הירך, כף היד בחוץ', 'בקבוק מים בכף היד, כף פונה למטה', 'מרימים את כף היד לאט ויורדים ב-3 שניות', 'רק כף היד זזה'],
    mistakes: ['להזיז את כל היד', 'בקבוק כבד מדי', 'להמשיך עם כאב חד'],
    easier: 'בלי בקבוק.', harder: 'בקבוק של ליטר, או גם כף פונה למעלה.',
    yt: 'wrist extension exercise water bottle',
    anim: { oy: 40, props: ['floor', 'bench'], gear: ['bottle'], frames: [P(SEAT, { hw: 55, d: 900, w: 300, label: 'מרימים את כף היד' }), P(SEAT, { hw: -40, d: 1600, w: 200, label: 'יורדים לאט (3 שניות)' })] }
  },
  tablerow: {
    name: 'חתירה מתחת לשולחן (בלי מוט)', type: 'reps', tag: 'גב וידיים',
    why: 'מחליף את המתח כשאין מוט. עובד על אותם שרירי גב וזרועות, ובונה בסיס למתח. צריך שולחן כבד ויציב (שולחן אוכל), לא שולחן קל או מתקפל.',
    cues: ['שוכבים מתחת לשולחן, אוחזים בקצה ברוחב כתפיים', 'עקבים על הרצפה, גוף ישר כמו קרש', 'מושכים את החזה לשולחן, מרפקים צמודים לגוף', 'יורדים לאט, 3 שניות, עד ידיים ישרות'],
    mistakes: ['שולחן שזז או מתהפך (בודקים לפני שמתחילים)', 'אגן צונח', 'משיכה בכתפיים לאוזניים'],
    easier: 'ברכיים כפופות, כפות רגליים קרובות.', harder: 'רגליים ישרות, ואחר כך רגליים על כיסא.',
    yt: 'inverted row under table at home',
    anim: { oy: 40, props: ['floor', 'tableL'], frames: [P(ROW_BOT, { d: 1600, w: 300, label: 'ידיים ישרות, גוף ישר' }), P(ROW_TOP, { d: 1000, w: 500, label: 'חזה לשולחן, מרפקים צמודים' })] }
  },
  carry: {
    name: 'הליכת חקלאי / נשיאת תיק', type: 'time', tag: 'כושר קרבי',
    why: 'נשיאת משקל היא חלק מכל גיבוש (אלונקות, שק חול, תיק). מחזקת אחיזה, כתפיים יציבות וליבה, בלי לקפוץ ובלי עומס על שורש כף היד.',
    cues: ['שני תיקים או בקבוקים גדולים, אחד בכל יד (או תיק כבד על הגב)', 'גב זקוף, כתפיים למטה ואחורה', 'צעדים קצרים ושקטים', 'נושמים רגיל'],
    mistakes: ['לרכון לצד', 'כתפיים לאוזניים', 'משקל שמשנה את ההליכה'],
    easier: 'משקל קל יותר, זמן קצר.', harder: 'יותר משקל, או תיק על הגב בעלייה.',
    yt: 'farmers carry how to',
    anim: { oy: 40, props: ['floor'], gear: ['bags'], lin: true, frames: gait('walk', Object.assign({ t: 180, slow: 1.12, label: 'גב זקוף, כתפיים למטה' }, CARRY_ARMS)) }
  }
});

// ---------- selection-prep additions (gibbush): dips, Nordic, jumps, crawling, loaded march ----------
const DIP_TOP = { h: [100, 112], t: 180, hn: [104, 116], hf: [104, 116], fn: [70, 150], ff: [68, 148], fa: -20, kb: -1, eb: 1 };
const DIP_BOT = P(DIP_TOP, { h: [108, 133.5], t: 150, fn: [78, 171.5], ff: [76, 169.5] });
const NORD_UP = { h: [100, 110], t: 180, hd: 0, hn: [125, 80], hf: [123, 81], fn: [67, 145.5], ff: [67, 145.5], fa: 280, kb: -1, eb: 1 };
const NORD_DOWN = P(NORD_UP, { h: [129.1, 128.5], t: 118, hn: [177, 146], hf: [175, 146] });
const BEAR = P(QUAD, { h: [80, 110], t: 105.7, hn: [127, 148], hf: [124, 148], fn: [47, 138], ff: [50, 138], fa: 10, kb: -1 });
// Broad jump: load (hips back, arms back), take off with the whole body extended on a forward diagonal and the
// arms swung up, knees come forward in the air, the feet touch down ahead of the hips and the legs absorb into a squat.
const JUMP_LOAD = SX(P(SQ_DOWN, { hn: [59, 89], hf: [61, 89] }), -45);
const JUMP_OFF = { fp: 1, h: [90.6, 82.5], t: 145, hd: 0, hn: [159.9, 13.9], hf: [157, 15.5], fn: [57.6, 139.6], ff: [58.9, 139.6], fa: 40, kb: -1, eb: 1 };
const JUMP_AIR = { h: [100, 70], t: 160, hd: 0, hn: [166.6, 16], hf: [163.6, 18], fn: [108.8, 119.8], ff: [106.8, 118.8], fa: 60, kb: -1, eb: 1 };
const JUMP_TOUCH = { h: [110, 88], t: 165, hd: 0, hn: [170.3, 59], hf: [167.3, 61], fn: [134.7, 148], ff: [136, 148], fa: 90, kb: -1, eb: 1 };
const JUMP_LAND = SX(P(SQ_DOWN, { hn: [156, 80], hf: [152, 82] }), 36);
// Walking back to the start in continuous steps: each step lifts one foot (hips over the other) and puts it down
// behind; the lifted foot hangs a little pointed. Six steps from the landing spot back to the take-off spot.
function walkBack() {
  const out = [], hand = (x, y) => ({ hn: [x + 4, y + 3], hf: [x - 4, y + 3] });
  let n = 134.7, f = 136;
  const fr = (h, fn, ff, x) => out.push(P(STAND, Object.assign({ h, fn, ff, d: 300, lin: true, label: 'חוזרים להתחלה' }, hand(h[0], h[1]), x)));
  fr([135.4, 81], [n, 148], [f, 148], { lin: false, d: 600, w: 200 });
  for (const [foot, to] of [['n', 118.5], ['f', 102.3], ['n', 86.1], ['f', 69.9], ['n', 53.7], ['f', 55]]) {
    const st = foot === 'n' ? f : n, from = foot === 'n' ? n : f, mid = (from + to) / 2;
    const lift = [mid, 136], ground = [st, 148];
    fr([st + (mid - st) * .25, 82], foot === 'n' ? lift : ground, foot === 'n' ? ground : lift, foot === 'n' ? { fa: 62, ffa: 90 } : { ffa: 62 });
    if (foot === 'n') n = to; else f = to;
    const gap = Math.abs(n - f) / 2;
    fr([(n + f) / 2, Math.round((148 - Math.sqrt(65.5 * 65.5 - gap * gap)) * 10) / 10], [n, 148], [f, 148]);
  }
  out[out.length - 1].lin = false; out[out.length - 1].w = 200;
  return out;
}
Object.assign(EX, {
  dips: {
    name: 'מקבילים (דיפס)', type: 'reps', tag: 'חזה וידיים',
    why: 'דוחף את כל משקל הגוף: חזה, כתפיים ויד אחורית. משלים את המתח, ונחשב אחד התרגילים הטובים לכוח דחיפה בלי ציוד. בבית: שתי פינות שיש בזווית 90°, יציבות ולא רטובות.',
    cues: ['ידיים ישרות, כתפיים למטה ורחוק מהאוזניים', 'יורדים לאט, 2-3 שניות, גוף מעט נוטה קדימה', 'עד שהכתף קצת מתחת למרפק, לא עמוק יותר', 'דוחפים חזרה עד ידיים ישרות'],
    mistakes: ['ירידה עמוקה מדי שמושכת את הכתף קדימה', 'כתפיים עולות לאוזניים', 'קפיצות ונדנודים', 'שיש לא יציב או רטוב'],
    easier: 'ירידה איטית בלבד (שלילי), או רגליים נוגעות ברצפה לעזרה.', harder: 'תיק עם משקל על הגב.',
    yt: 'parallel bar dips proper form beginner',
    anim: { oy: 0, props: ['dip'], frames: [P(DIP_TOP, { d: 900, w: 300, label: 'ידיים ישרות, כתפיים למטה' }), P(DIP_BOT, { d: 1600, w: 200, label: 'יורדים לאט עד כתף מעט מתחת למרפק' })] }
  },
  nordic: {
    name: 'נורדי (Nordic hamstring)', type: 'reps', tag: 'מניעת פציעות',
    why: 'מחזק את הירך האחורית בירידה. מטא-אנליזה של 8,459 ספורטאים (van Dyk, 2019): תוכניות עם נורדי חתכו בערך בחצי את קרעי הירך האחורית, הפציעה הנפוצה בספרינטים ובגיבוש.',
    cues: ['על הברכיים על משהו רך, עקבים נעולים מתחת לספה, או שחבר מחזיק אותם', 'גוף ישר מהברך לראש, ישבן מכווץ', 'נופלים קדימה הכי לאט שאפשר', 'תופסים את הרצפה בידיים ודוחפים חזרה למעלה'],
    mistakes: ['להתכופף באגן במקום להישאר ישר', 'ליפול מהר בלי לבלום', 'לעשות הרבה חזרות מההתחלה (כאבי שריר חזקים)'],
    easier: 'ירידה של חצי דרך בלבד.', harder: 'לרדת יותר לאט, או להחזיק באמצע הדרך.',
    yt: 'nordic hamstring curl beginner at home',
    anim: { oy: 40, props: ['floor'], frames: [P(NORD_UP, { d: 900, w: 500, label: 'גוף ישר מהברך לראש' }), P(NORD_DOWN, { d: 2800, w: 300, label: 'יורדים הכי לאט שאפשר' }), P(NORD_UP, { d: 1700, w: 300, label: 'דוחפים בידיים וחוזרים' })] }
  },
  broadjump: {
    name: 'קפיצה לרוחק', type: 'reps', tag: 'כוח מתפרץ',
    why: 'פליומטריקה: מלמדת את השרירים לייצר כוח מהר. מטא-אנליזות על נוער (Ramírez-Campillo ואחרים) מראות שיפור בספרינט ובקפיצה. מעט חזרות באיכות מלאה, בתחילת האימון כשרעננים.',
    cues: ['רגליים ברוחב אגן, ידיים לאחור', 'מניפים ידיים קדימה וקופצים רחוק', 'נוחתים רך על שתי הרגליים, ברכיים כפופות מעל האצבעות', 'עומדים, חוזרים בהליכה, ורק אז הקפיצה הבאה'],
    mistakes: ['נחיתה עם ברכיים קורסות פנימה', 'נחיתה על רגליים ישרות', 'קפיצות ברצף כשעייפים'],
    easier: 'קפיצה במקום (קפיצת סקוואט) עם נחיתה רכה.', harder: 'שלוש קפיצות ברצף.',
    yt: 'broad jump technique landing',
    anim: { oy: 40, props: ['floor'], frames: [P(JUMP_LOAD, { d: 800, w: 250, label: 'ידיים לאחור, כורעים' }), P(JUMP_OFF, { d: 260, label: 'מניפים ידיים וקופצים' }), P(JUMP_AIR, { d: 200, lin: true, label: 'מניפים ידיים וקופצים' }),
      P(JUMP_TOUCH, { d: 200, lin: true, label: 'נוחתים רך, ברכיים מעל האצבעות' }), P(JUMP_LAND, { d: 320, w: 900, label: 'נוחתים רך, ברכיים מעל האצבעות' })].concat(walkBack()) }
  },
  bearcrawl: {
    name: 'זחילת דוב', type: 'time', tag: 'כושר קרבי',
    why: 'זחילות הן חלק קבוע בגיבוש. זחילת דוב בונה כתפיים יציבות, ליבה וסיבולת בתנוחה שבה משקל הגוף על הידיים, כמו בזחילות בשטח.',
    cues: ['על ארבע, ברכיים 2-3 ס"מ מעל הרצפה', 'גב ישר, אגן נמוך', 'יד ורגל נגדיות זזות יחד, צעדים קטנים', 'קדימה, ואז אחורה'],
    mistakes: ['ישבן גבוה באוויר', 'ברכיים נוגעות ברצפה', 'צעדים גדולים מדי'],
    easier: 'במקום: מרימים ברכיים ומחזיקים.', harder: 'מהר יותר, או לגרור תיק.',
    yt: 'bear crawl proper form',
    anim: { oy: 40, props: ['floor'], frames: [P(BEAR, { d: 500, w: 100, label: 'ברכיים מעל הרצפה, גב ישר' }), P(BEAR, { h: [86, 110], hn: [139, 148], ff: [60, 138], d: 500, w: 100, label: 'יד ורגל נגדיות קדימה' }), P(BEAR, { h: [92, 110], hf: [136, 148], fn: [59, 138], d: 500, w: 100, label: 'צעדים קטנים' })] }
  },
  ruck: {
    name: 'מסע עם תיק', type: 'time', tag: 'כושר קרבי',
    why: 'הליכה מהירה עם תיק היא מהמנבאים החזקים להצלחה בגיבוש ובקורסי עילית (Farina, 2019; סקירה שיטתית, 2025). ההתקדמות זהירה: פעם בשבוע לכל היותר, ומעלים או משקל או זמן, לא את שניהם יחד (Orr, 2010; Knapik, 2012).',
    cues: ['תיק צמוד לגב וגבוה, רצועות מהודקות', 'הליכה מהירה, בלי לרוץ', 'צעדים קצרים, גב זקוף', 'נעליים נוחות וגרביים טובות, כדי למנוע שלפוחיות'],
    mistakes: ['תיק נמוך שמושך אחורה', 'להעלות משקל וזמן באותו שבוע', 'לרוץ עם משקל', 'משקל כבד מדי מההתחלה'],
    easier: 'פחות משקל או פחות זמן.', harder: 'עליות, חול, או קילו אחד נוסף.',
    yt: 'how to ruck march beginner',
    anim: { oy: 40, props: ['floor'], gear: ['pack'], lin: true, frames: gait('walk', { t: 174, slow: 1.05, label: 'תיק צמוד וגבוה, הליכה מהירה' }) }
  }
});

// Weighted versions for after the elite standard: a separate key keeps their logs apart from the bodyweight sets.
EX.wpullup = Object.assign({}, EX.pullup, { name: 'מתח עם משקל', tag: 'כוח מקסימלי',
  why: 'אחרי 15 מתח, עוד חזרות בונות בעיקר סיבולת. כדי להמשיך להתחזק מוסיפים משקל (תיק על הגב או חגורה) ועובדים ב-5 חזרות כבדות.',
  easier: 'פחות משקל.', harder: 'קילו אחד נוסף.', yt: 'weighted pull ups backpack' });
EX.wpullup.anim = Object.assign({}, EX.pullup.anim, { gear: ['pack'] });
EX.wdips = Object.assign({}, EX.dips, { name: 'מקבילים עם משקל', tag: 'כוח מקסימלי',
  why: 'אחרי 15 מקבילים מוסיפים משקל (תיק על הגב) ועובדים ב-6 חזרות כבדות, כדי להמשיך להתחזק.',
  easier: 'פחות משקל.', harder: 'קילו אחד נוסף.', yt: 'weighted dips backpack' });
EX.wdips.anim = Object.assign({}, EX.dips.anim, { gear: ['pack'] });
// ---------- football and injury care (v3.52): prehab, rehab and FIFA 11+ ----------
// Copenhagen plank, seen from the front like the side plank: forearm down, top leg on a low bench at the right,
// the bottom leg comes up under the bench to meet it.
const COP_UP = P(SP_UP, { h: [114.5, 111], t: 265, hn: [110, 96.5], fn: [180, 116], ff: [175, 131] });
const COP_DOWN = P(SP_DOWN, { h: [116, 134], t: 240, hn: [114.7, 119.9], fn: [180, 116], ff: [178, 147] });
// Single-leg Romanian deadlift: hinge on the near leg, the far leg goes back in line with the torso.
const SLRDL_TOP = P(STAND, { ff: [94, 140], ffa: 60 });
const SLRDL_BOT = { h: [94, 84], t: 95, hd: 0, hn: [142, 128], hf: [140, 128], fn: [100, 148], ff: [30, 90], ffa: 0, kb: -1, eb: 1 };
// Single-leg bridge: like the bridge, the far leg straight in line with the near thigh.
const SLB_DOWN = P(BRIDGE_DOWN, { ff: [166, 120], ffa: 160 });
const SLB_UP = P(BRIDGE_UP, { ff: [163.4, 103.3], ffa: 160 });
// Askling extender: on the back, hands hold the thigh up at 90 degrees, the knee straightens.
const EXT_BENT = { h: [105, 140], t: 270, hd: 0, hn: [100, 115], hf: [102, 117], fn: [138, 107], fa: 180, ff: [171, 146], ffa: 180, kb: -1, eb: 1 };
const EXT_STRAIGHT = P(EXT_BENT, { fn: [112, 75], fa: 200 });
// Forward step-down from a low step: the near leg stands on the step, the far heel lowers to the floor in front.
const STEP_TOP = { h: [95, 67], t: 178, hd: 0, hn: [100, 72], hf: [92, 72], fn: [95, 133], ff: [108, 130], ffa: 90, kb: -1, eb: 1 };
const STEP_BOT = { h: [100, 84], t: 170, hd: 0, hn: [120, 84], hf: [116, 86], fn: [95, 133], ff: [122, 146], ffa: 110, kb: -1, eb: 1 };
// Wall sit: back on a wall behind the body (wallB at the left), thighs level, shins upright.
const WS_TOP = { h: [67, 92], t: 180, hd: 0, hn: [80, 100], hf: [78, 100], fn: [100, 148], ff: [98, 148], kb: -1, eb: 1 };
const WS_DOWN = P(WS_TOP, { h: [67, 113], hn: [92, 110], hf: [90, 110] });
// Single-leg hop and stick, straight up: the far foot stays up behind.
const HOP_STAND = P(STAND, { ff: [88, 128], ffa: 20 });
const HOP_LOAD = { h: [96, 92], t: 160, hd: 0, hn: [80, 100], hf: [82, 100], fn: [100, 148], ff: [86, 132], ffa: 20, kb: -1, eb: 1 };
const HOP_AIR = { h: [100, 66], t: 175, hd: 0, hn: [125, 40], hf: [122, 42], fn: [101, 132], fa: 50, ff: [88, 114], ffa: 20, kb: -1, eb: 1 };
const HOP_LAND = P(HOP_LOAD, { hn: [128, 80], hf: [126, 82] });
// Pogo hops: small, stiff bounces off the balls of the feet; the heels never touch down.
const POGO_TOE = P(STAND, { fp: 1, h: [100, 77], hn: [106, 82], hf: [94, 82], fn: [100, 142], ff: [98, 142], fa: 30, ffa: 30 });
const POGO_AIR = P(POGO_TOE, { fp: 0, h: [100, 70], hn: [106, 75], hf: [94, 75], fn: [100, 136], ff: [98, 136], fa: 35, ffa: 35 });
// Bent-knee (soleus) calf raise at the wall.
const SOL_DOWN = P(CALF_DOWN, { h: [96, 87], hn: [140, 48], hf: [140, 52] });
const SOL_UP = P(SOL_DOWN, { h: [96, 77], hn: [140, 40], hf: [140, 44], fn: [100, 138], ff: [98, 138], fa: 37 });
// Eccentric heel drop off the edge of a step: up on both feet, the near heel lowers slowly below the step.
const HD_UP = { h: [67, 61.5], t: 178, hd: 0, hn: [76, 66], hf: [70, 66], fn: [66.2, 127.2], fa: 45, ff: [64.2, 127.2], ffa: 45, kb: -1, eb: 1 };
const HD_DOWN = P(HD_UP, { h: [65, 74], hn: [74, 78], hf: [68, 78], fn: [64, 139.7], fa: 115, ff: [60, 122], ffa: 20 });
// Tibialis raise: back on the wall behind, heels a step out, the front of the feet lift.
const TIB_DOWN = { h: [76, 85], t: 188, hd: 0, hn: [72, 90], hf: [68, 90], fn: [100, 148], ff: [98, 148], fa: 90, kb: -1, eb: 1 };
const TIB_UP = P(TIB_DOWN, { fa: 135, ffa: 135 });
// Ankle alphabet: sitting on the bench, the near leg held out straight, only the ankle moves.
const ALPHA = { h: [91, 117], t: 180, hd: 0, hn: [84, 120], hf: [82, 120], fn: [155, 112], fa: 90, ff: [125, 148], ffa: 90, kb: -1, eb: 1 };
// Reverse Nordic: kneeling, the body leans back in one straight line from the knees.
const RN_UP = P(NORD_UP, { hn: [148, 66], hf: [146, 68] });
const RN_DOWN = P(NORD_UP, { h: [81.1, 116], t: 215, hn: [103, 72], hf: [101, 74] });
// Forearm plank: elbows under the shoulders, one straight line from heels to head.
const PLANK = { h: [98.8, 126.6], t: 100.8, hd: 0, hn: [170, 146], hf: [167, 146], fn: [34, 139], ff: [34, 139], fa: 0, kb: -1, eb: 1 };

Object.assign(EX, {
  copenhagen: {
    name: 'קופנהגן (מפשעה)', type: 'reps', perSide: true, tag: 'מניעת פציעות',
    why: 'מחזק את המקרבים, שרירי המפשעה, שנפגעים הרבה בכדורגל בבעיטות ובשינויי כיוון. בניסוי על 652 שחקנים (Harøy 2019), 3 סטים קצרים בשבוע הורידו בעיות מפשעה ב-41%. מתחילים בגרסה הקצרה: הברך על הספסל.',
    cues: ['שוכבים על הצד, מרפק מתחת לכתף', 'הרגל העליונה על ספסל או ספה: בהתחלה הברך, אחר כך כף הרגל', 'מרימים את האגן עד קו ישר, והרגל התחתונה עולה לגעת בספסל מלמטה', 'יורדים לאט, 3 שניות'],
    mistakes: ['האגן נופל אחורה', 'לעלות בקפיצה', 'להתחיל ישר בגרסה הארוכה, שמעמיסה מאוד על המפשעה'],
    easier: 'גרסה קצרה: הברך על הספסל ולא כף הרגל. או רק להחזיק למעלה 10 שניות.', harder: 'כף הרגל על הספסל (גרסה ארוכה), ואחר כך עצירה של 2 שניות למעלה.',
    yt: 'copenhagen adductor exercise beginner',
    anim: { oy: 40, props: ['floor', 'lowbench'], frames: [P(COP_DOWN, { d: 900, w: 400, label: 'רגל עליונה על הספסל, מרפק מתחת לכתף' }), P(COP_UP, { d: 1100, w: 1200, label: 'אגן למעלה, הרגל התחתונה עולה לספסל' }), P(COP_DOWN, { d: 2400, w: 200, label: 'יורדים לאט' })] }
  },
  addsqueeze: {
    name: 'לחיצת מקרבים (כרית בין הברכיים)', type: 'reps', tag: 'מניעת פציעות',
    why: 'מחזק את המקרבים בלחיצה סטטית, בלי תנועה. זה השלב הראשון בשיקום מפשעה (Hölmich 1999), ולחיצה כזו גם מורידה כאב מפשעה מיד אחריה. מתאים גם לימים שבהם אסור לזוז הרבה.',
    cues: ['שוכבים על הגב, ברכיים כפופות', 'כדור, כרית מקופלת או אגרוף בין הברכיים', 'לוחצים חזק פנימה 5 שניות ונושמים', 'משחררים לאט'],
    mistakes: ['לעצור נשימה', 'להרים את הגב מהרצפה', 'ללחוץ עד כאב חד'],
    easier: 'לחיצה חלשה יותר, בערך חצי כוח.', harder: 'לחיצה של 10 שניות, או בתנוחת גשר.',
    yt: 'adductor squeeze ball between knees',
    anim: { oy: 40, props: ['floor'], frames: [P(BRIDGE_DOWN, { d: 900, w: 600, label: 'ברכיים כפופות, כרית בין הברכיים' }), P(BRIDGE_DOWN, { hd: -6, d: 600, w: 4500, label: 'לוחצים חזק פנימה: 5 שניות' })] }
  },
  slrdl: {
    name: 'דדליפט על רגל אחת', type: 'reps', perSide: true, tag: 'רגליים',
    why: 'מחזק את הירך האחורית כשהיא מתוחה, כמו ברגע של ספרינט ובעיטה, ומאמן שיווי משקל על רגל אחת. ירך אחורית היא 37% מפציעות השריר בכדורגל (Ekstrand 2011), והתרגיל הזה משלים את הנורדי.',
    cues: ['עומדים על רגל אחת, ברך רכה', 'מקפלים מהאגן: החזה יורד והרגל השנייה נמתחת אחורה', 'גב ישר, קו אחד מהראש ועד העקב האחורי', 'עוצרים כשמרגישים מתיחה בירך האחורית, וחוזרים בכוח הישבן'],
    mistakes: ['לעגל את הגב', 'האגן נפתח לצד', 'לנעול את הברך'],
    easier: 'אצבע על הקיר, או שהרגל האחורית נוגעת קלות ברצפה.', harder: 'בקבוק או תיק ביד הנגדית, ירידה של 3 שניות.',
    yt: 'single leg romanian deadlift bodyweight',
    anim: { oy: 40, props: ['floor'], frames: [P(SLRDL_TOP, { d: 1000, w: 300, label: 'עומדים על רגל אחת, ברך רכה' }), P(SLRDL_BOT, { d: 1800, w: 500, label: 'מקפלים מהאגן, גב ישר, רגל אחורה' })] }
  },
  slbridge: {
    name: 'גשר על רגל אחת', type: 'reps', perSide: true, tag: 'ירכיים ואגן',
    why: 'כמו גשר רגיל, אבל כל צד עובד לבד: הישבן והירך האחורית של רגל אחת נושאים את כל העומס. מבחן נפוץ לפני חזרה מפציעת ירך אחורית (Freckleton 2014), ועוזר לאגן מאוזן (pelvic tilt).',
    cues: ['על הגב, רגל אחת כפופה, השנייה ישרה באוויר', 'דוחפים דרך העקב של הרגל שעל הרצפה', 'האגן עולה ישר, לא נוטה לצד', 'שנייה למעלה, יורדים לאט'],
    mistakes: ['אגן נוטה לצד הרגל באוויר', 'לקשת את הגב', 'לדחוף מהכתפיים'],
    easier: 'גשר רגיל על שתי רגליים.', harder: 'כף הרגל על ספה (גשר מוגבה), או עצירה של 3 שניות למעלה.',
    yt: 'single leg glute bridge',
    anim: { oy: 40, props: ['floor'], frames: [P(SLB_DOWN, { d: 1100, w: 300, label: 'רגל אחת באוויר, ישרה' }), P(SLB_UP, { d: 1000, w: 1000, label: 'דוחפים בעקב, אגן ישר' })] }
  },
  extender: {
    name: 'יישור ברך בשכיבה (Askling extender)', type: 'reps', perSide: true, tag: 'שיקום',
    why: 'אחד משלושת התרגילים של פרוטוקול L של Askling, שמחזק את הירך האחורית כשהיא ארוכה. אצל שחקני כדורגל עם קרע בירך האחורית, הפרוטוקול קיצר את החזרה למשחק ל-28 יום, לעומת 51 בתוכנית רגילה (Askling 2013).',
    cues: ['על הגב, מחזיקים את הירך בשתי הידיים, בזווית ישרה', 'מיישרים את הברך לאט עד שמרגישים מתיחה', 'עוצרים לפני כאב', 'מורידים ומחזירים בשליטה'],
    mistakes: ['לבעוט מהר', 'להמשיך עם כאב', 'לתת לירך לזוז'],
    easier: 'טווח קטן יותר.', harder: 'קצב מהיר יותר, רק כשאין כאב בכלל.',
    yt: 'askling extender hamstring',
    anim: { oy: 40, props: ['floor'], frames: [P(EXT_BENT, { d: 900, w: 400, label: 'ידיים מחזיקות את הירך למעלה' }), P(EXT_STRAIGHT, { d: 1400, w: 500, label: 'מיישרים את הברך עד מתיחה' }), P(EXT_BENT, { d: 1400, w: 200, label: 'חוזרים לאט' })] }
  },
  stepdown: {
    name: 'ירידה ממדרגה (Step-down)', type: 'reps', perSide: true, tag: 'ירכיים וברכיים',
    why: 'מלמד את הברך להישאר מעל האצבעות בזמן שהרגל בולמת. ברך שקורסת פנימה בנחיתה ובשינוי כיוון היא המנגנון העיקרי לקרע ACL. אימון עצבי-שרירי כזה מוריד קרעי ACL בכ-50% (Webster & Hewett 2018).',
    cues: ['עומדים ברגל אחת על מדרגה', 'הרגל השנייה יורדת לאט קדימה, עד שהעקב נוגע ברצפה', 'הברך העומדת מעל האצבעות, לא נכנסת פנימה', 'אגן ישר, עולים לאט'],
    mistakes: ['הברך קורסת פנימה', 'האגן צונח לצד', 'לקפוץ למטה'],
    easier: 'מדרגה נמוכה, יד על הקיר.', harder: 'מדרגה גבוהה יותר, 3 שניות למטה.',
    yt: 'forward step down knee control',
    anim: { oy: 40, props: ['floor', 'step'], frames: [P(STEP_TOP, { d: 1000, w: 300, label: 'עומדים על המדרגה ברגל אחת' }), P(STEP_BOT, { d: 1800, w: 300, label: 'עקב יורד לרצפה, ברך מעל האצבעות' })] }
  },
  wallsit: {
    name: 'ישיבה על הקיר', type: 'time', tag: 'ירכיים וברכיים',
    why: 'החזקה סטטית מחזקת את הירך הקדמית, ומורידה כאב בגיד הפיקה (מתחת לברך) כבר באותו יום (Rio 2015). טובה גם בימים שבהם קפיצות כואבות.',
    cues: ['גב צמוד לקיר, רגליים צעד קדימה', 'גולשים למטה עד שהירכיים כמעט מקבילות לרצפה', 'ברכיים מעל הקרסוליים, לא פנימה', 'מחזיקים ונושמים'],
    mistakes: ['ברכיים עוברות את האצבעות', 'ידיים דוחפות את הירכיים', 'עצירת נשימה'],
    easier: 'פחות עמוק.', harder: 'עמוק יותר, או משקל עובר לרגל אחת לסירוגין.',
    yt: 'wall sit proper form',
    anim: { oy: 40, props: ['floor', 'wallB'], frames: [P(WS_TOP, { d: 900, w: 300, label: 'גב צמוד לקיר' }), P(WS_DOWN, { d: 1500, w: 4000, label: 'ירכיים מקבילות לרצפה: מחזיקים' })] }
  },
  hopstick: {
    name: 'ניתור ונחיתה על רגל אחת', type: 'reps', perSide: true, tag: 'מניעת פציעות',
    why: 'מאמן נחיתה בטוחה: ברך מעל האצבעות, והירך והקרסול בולמים יחד. נחיתה רעה היא המנגנון של רוב קרעי ה-ACL ונקעי הקרסול. זה חלק הקפיצות ב-⁦FIFA 11+⁩, שהוריד פציעות ב-30%-39% (Soligard 2008; Thorborg 2017).',
    cues: ['עומדים על רגל אחת', 'ניתור קטן למעלה', 'נוחתים רך על אותה רגל: ברך כפופה מעל האצבעות', 'מחזיקים 2 שניות בלי לזוז, ורק אז הניתור הבא'],
    mistakes: ['נחיתה על רגל ישרה', 'ברך קורסת פנימה', 'ניתורים ברצף בלי עצירה'],
    easier: 'על שתי רגליים, או ניתור נמוך מאוד.', harder: 'ניתור קדימה או לצד, ואז עצירה.',
    yt: 'single leg hop and stick landing',
    anim: { oy: 40, props: ['floor'], frames: [P(HOP_STAND, { d: 700, w: 200, label: 'עומדים על רגל אחת' }), P(HOP_LOAD, { d: 600, w: 100, label: 'כורעים קצת' }), P(HOP_AIR, { d: 260, label: 'ניתור קטן' }),
      P(HOP_LAND, { d: 320, w: 1600, label: 'נוחתים רך ומחזיקים 2 שניות' }), P(HOP_STAND, { d: 800, w: 200, label: 'עומדים' })] }
  },
  pogo: {
    name: 'קפיצות פוגו', type: 'time', tag: 'מניעת פציעות',
    why: 'קפיצות קטנות ומהירות מהקרסול מלמדות את השוק ואת גיד האכילס לאגור ולשחרר אנרגיה, כמו בריצה. זה שלב חשוב בחזרה מפציעת קרסול או שוק, לפני ריצות מהירות.',
    cues: ['שתי רגליים, ברכיים כמעט ישרות', 'קפיצות קטנות ומהירות מקדמת כף הרגל', 'העקבים לא נוגעים ברצפה', 'שקט ורך, כמו קפיצה בחבל'],
    mistakes: ['לכופף את הברכיים הרבה', 'נחיתות רועשות', 'להמשיך כשהשוק כואבת'],
    easier: 'קפיצה בחבל, או 10 קפיצות ומנוחה.', harder: 'על רגל אחת.',
    yt: 'pogo jumps ankle stiffness',
    anim: { oy: 40, props: ['floor'], lin: true, frames: [P(POGO_TOE, { d: 170, label: 'קפיצות קטנות, עקבים באוויר' }), P(POGO_AIR, { d: 170, label: 'קפיצות קטנות, עקבים באוויר' })] }
  },
  soleus: {
    name: 'הרמות עקב עם ברך כפופה (סולאוס)', type: 'reps', tag: 'כפות רגליים',
    why: 'כשהברך כפופה עובד בעיקר הסולאוס, השריר העמוק של השוק. בריצה הוא נושא עומס של יותר מפי 6 ממשקל הגוף בכל צעד (Dorn 2012), וסולאוס חלש קשור לפציעות שוק ואכילס.',
    cues: ['ידיים על הקיר, ברכיים כפופות מעט', 'עולים על הבהונות בלי ליישר את הברכיים', 'שנייה למעלה', 'יורדים לאט, 3 שניות'],
    mistakes: ['ליישר את הברכיים בעלייה', 'כף רגל מתגלגלת החוצה', 'מהר מדי'],
    easier: 'טווח קטן יותר.', harder: 'על רגל אחת, או עם תיק על הגב.',
    yt: 'bent knee calf raise soleus',
    anim: { oy: 40, props: ['floor', 'wall'], frames: [P(SOL_DOWN, { d: 2500, w: 300, label: 'ברכיים כפופות, יורדים לאט' }), P(SOL_UP, { d: 900, w: 1000, label: 'עולים, הברכיים נשארות כפופות' })] }
  },
  heeldrop: {
    name: 'ירידה איטית מהעקב (אכילס)', type: 'reps', perSide: true, tag: 'כפות רגליים',
    why: 'החלק המאריך של הרמת העקב, על קצה מדרגה. זה הבסיס של פרוטוקול Alfredson לגיד אכילס כואב (Alfredson 1998), והוא מחזק את הגיד גם לפני שהוא נפגע.',
    cues: ['קדמת כף הרגל על קצה מדרגה, עקבים באוויר', 'עולים על שתי הרגליים', 'מורידים את העקב לאט על רגל אחת, 3-4 שניות, אל מתחת לגובה המדרגה', 'עולים שוב עם שתי הרגליים'],
    mistakes: ['ליפול למטה מהר', 'להחליק מהמדרגה', 'כאב שעולה מעל 5 מתוך 10'],
    easier: 'על הרצפה, בלי לרדת מתחת לגובה.', harder: 'עם תיק על הגב, או עם ברך כפופה.',
    yt: 'eccentric heel drop achilles',
    anim: { oy: 40, props: ['floor', 'step'], frames: [P(HD_UP, { d: 800, w: 300, label: 'עולים על שתי הרגליים' }), P(HD_DOWN, { d: 3200, w: 300, label: 'רגל אחת: העקב יורד לאט מתחת למדרגה' })] }
  },
  tibraise: {
    name: 'הרמת קדמת כף הרגל ליד קיר', type: 'reps', tag: 'כפות רגליים',
    why: 'מחזק את השריר שבקדמת השוק (טיביאליס), שבולם את כף הרגל בכל צעד. כשהוא חלש מדי, השוק הקדמית "שורפת" בריצה. המחקר עליו מועט, אבל הוא קצר ובטוח, ומאזן את הרמות העקב.',
    cues: ['גב על הקיר, עקבים צעד קדימה', 'מרימים את קדמת כף הרגל הכי גבוה שאפשר', 'העקבים נשארים על הרצפה', 'יורדים לאט'],
    mistakes: ['הגב מתרחק מהקיר', 'קפיצות מהירות'],
    easier: 'עקבים קרוב יותר לקיר.', harder: 'עקבים רחוק יותר, או על רגל אחת.',
    yt: 'tibialis raise wall',
    anim: { oy: 40, props: ['floor', 'wallB'], frames: [P(TIB_DOWN, { d: 1200, w: 200, label: 'גב על הקיר, עקבים קדימה' }), P(TIB_UP, { d: 800, w: 800, label: 'קדמת כף הרגל למעלה, עקבים על הרצפה' })] }
  },
  anklealpha: {
    name: 'כתיבת אותיות בקרסול', type: 'time', perSide: true, tag: 'שיקום',
    why: 'אחרי נקע, הקרסול צריך לזוז מוקדם כדי לא להתקשות. תנועה עדינה לכל הכיוונים מחזירה טווח תנועה ועוזרת לנפיחות לרדת (הנחיית הקרסול הבינלאומית, Vuurberg 2018).',
    cues: ['יושבים, הרגל מורמת ומושטת', 'כותבים את האותיות א-ב באוויר עם הבוהן הגדולה', 'רק הקרסול זז, לא הברך', 'זווית שכואבת: מקטינים את האות ועוצרים לפני הכאב'],
    mistakes: ['תנועה מהירה', 'לדחוף לכאב'],
    easier: 'רק למעלה ולמטה.', harder: 'אותיות גדולות יותר, ואחר כך בעמידה.',
    yt: 'ankle alphabet exercise',
    anim: { oy: 40, props: ['floor', 'bench'], frames: [P(ALPHA, { fa: 50, d: 800, label: 'כותבים אותיות עם הבוהן' }), P(ALPHA, { fa: 140, d: 800, label: 'כותבים אותיות עם הבוהן' }), P(ALPHA, { fa: 95, d: 700, label: 'רק הקרסול זז' }), P(ALPHA, { fa: 125, d: 600, label: 'רק הקרסול זז' })] }
  },
  kneedrive: {
    name: 'הרמת ברך והחזקה', type: 'reps', perSide: true, tag: 'ירכיים ואגן',
    why: 'מחזק את כופף הירך כשהוא מקוצר. הכופף עובד בכל בעיטה ובכל ספרינט, ומתיחות בלבד משאירות אותו חלש. זה גם חלק משיקום כאבי מפשעה וכופף ירך.',
    cues: ['עומדים זקוף, יד על קיר', 'מרימים את הברך מעל גובה המותן', 'מחזיקים 5 שניות בלי להישען אחורה', 'מורידים לאט'],
    mistakes: ['לרכון אחורה', 'הברך יורדת מתחת למותן'],
    easier: 'ברך בגובה המותן בלבד.', harder: 'גומייה סביב כף הרגל, או בלי יד על הקיר.',
    yt: 'standing hip flexor isometric hold',
    anim: { oy: 40, props: ['floor'], frames: [P(STAND, { d: 800, w: 300, label: 'עומדים זקוף' }), P(STAND, { fn: [112, 104], fa: 45, d: 900, w: 4000, label: 'ברך מעל המותן: 5 שניות' })] }
  },
  revnordic: {
    name: 'נורדי הפוך (ירך קדמית)', type: 'reps', tag: 'מניעת פציעות',
    why: 'מחזק את הירך הקדמית כשהיא ארוכה, כמו ברגע הבעיטה. הגיוני מבחינה ביומכנית ונפוץ בקבוצות מקצועניות, אבל יש עליו מעט מחקר מבוקר, ולכן המינון קטן.',
    cues: ['על הברכיים, גוף ישר מהברך לראש', 'נשענים לאחור לאט, הגוף נשאר קו ישר', 'יורדים רק כמה שאפשר לחזור בשליטה', 'חוזרים בכוח הירך, לא בכוח הגב'],
    mistakes: ['להתכופף באגן', 'לקשת את הגב', 'לרדת יותר מדי בהתחלה'],
    easier: 'טווח קטן מאוד.', harder: 'ירידה איטית ועמוקה יותר.',
    yt: 'reverse nordic curl beginner',
    anim: { oy: 40, props: ['floor'], frames: [P(RN_UP, { d: 900, w: 400, label: 'גוף ישר מהברך לראש' }), P(RN_DOWN, { d: 2400, w: 300, label: 'נשענים אחורה לאט, קו ישר' }), P(RN_UP, { d: 1300, w: 300, label: 'חוזרים בכוח הירך' })] }
  },
  neckiso: {
    name: 'איזומטריות צוואר', type: 'reps', tag: 'מניעת פציעות',
    why: 'צוואר חזק בולם טוב יותר מכה בראש ונגיחה. אצל ספורטאי תיכון, כל חצי קילו של כוח צוואר נוסף היה קשור לכ-5% פחות סיכון לזעזוע מוח (Collins 2014). דקה ביום, בלי ציוד.',
    cues: ['יושבים או עומדים זקוף', 'כף יד על המצח: דוחפים את הראש לתוך היד, והראש לא זז', '5 שניות, ואז יד מאחורי הראש, ואז כל צד', 'לחץ בינוני, נושמים'],
    mistakes: ['לדחוף חזק מדי', 'להזיז את הראש', 'לעצור נשימה'],
    easier: 'לחץ קל יותר, 3 שניות.', harder: 'לחץ חזק יותר, 10 שניות.',
    yt: 'neck isometric exercises',
    anim: { oy: 40, props: ['floor'], frames: [P(STAND, { d: 1100, w: 200, label: 'עומדים זקוף' }), P(STAND, { hn: [112, 18], d: 1100, w: 3500, label: 'יד על המצח: דוחפים קדימה, הראש לא זז' }), P(STAND, { hf: [88, 14], d: 1200, w: 3500, label: 'יד מאחורי הראש: דוחפים אחורה' })] }
  },
  plank: {
    name: 'פלאנק על המרפקים', type: 'time', tag: 'בטן ואגן',
    why: 'פותח את חלק החיזוק של ⁦FIFA 11+⁩. מלמד את הבטן להחזיק את הגוף ישר תחת עומס, הבסיס לכל בעיטה, ריצה ומאבק על הכדור.',
    cues: ['מרפקים מתחת לכתפיים', 'גוף ישר מהעקבים לראש: ישבן ובטן מכווצים', 'מבט לרצפה, צוואר ארוך', 'נושמים רגיל'],
    mistakes: ['אגן צונח', 'ישבן באוויר', 'לעצור נשימה'],
    easier: 'על הברכיים.', harder: 'להרים רגל אחת לסירוגין, 2 שניות כל פעם.',
    yt: 'forearm plank proper form',
    anim: { oy: 40, props: ['floor'], frames: [P(PLANK, { d: 900, w: 3000, label: 'גוף ישר: מחזיקים' }), P(PLANK, { h: [98.8, 125.4], d: 900, w: 3000, label: 'נושמים, הבטן נעולה' })] }
  },
  fifarun: {
    name: 'חימום ריצה של ⁦FIFA 11+⁩', type: 'time', tag: 'כדורגל',
    why: 'החלק הראשון של ⁦FIFA 11+⁩: ריצה קלה עם פתיחת ירך, סגירת ירך, צעדי צד וריצה אחורה. בניסויים על אלפי שחקנים, החימום המלא הוריד פציעות ב-30%-39% (Soligard 2008; Thorborg 2017).',
    cues: ['ריצה קלה הלוך-חזור, כ-20 מטר', 'בכל הלוך תרגיל אחר: ברך החוצה, ברך פנימה, צעדי צד, ריצה אחורה', 'ברכיים מעל האצבעות בכל עצירה', 'קצב קל: זה חימום'],
    mistakes: ['לרוץ מהר מדי', 'לדלג על החימום לפני אימון קבוצה'],
    easier: 'רק ריצה קלה.', harder: 'האצה קצרה בסוף כל הלוך.',
    yt: 'fifa 11+ part 1 running exercises',
    anim: { oy: 40, props: ['floor'], lin: true, frames: gait('run', { label: 'ריצה קלה, ברכיים מעל האצבעות' }) }
  },
  fifacut: {
    name: 'ריצה עם שינויי כיוון (⁦FIFA 11+⁩)', type: 'time', tag: 'כדורגל',
    why: 'החלק השלישי של ⁦FIFA 11+⁩: ריצה מהירה עם נעילה ושינוי כיוון. מלמד את הברך והקרסול לבלום נכון במהירות, בדיוק במצבים שבהם נקרע ACL ונוקע קרסול.',
    cues: ['4-5 צעדי ריצה', 'נועלים על הרגל החיצונית, ברך כפופה מעל האצבעות', 'משנים כיוון ב-45° ומאיצים', 'גוף נמוך בעצירה'],
    mistakes: ['לעצור על רגל ישרה', 'ברך נכנסת פנימה בעצירה'],
    easier: 'שינויי כיוון בקצב איטי.', harder: 'מהר יותר, או שינוי של 90°.',
    yt: 'fifa 11+ part 3 cutting plant',
    anim: { oy: 40, props: ['floor'], lin: true, frames: gait('run', { label: 'נועלים, ברך מעל האצבעות, ומשנים כיוון' }) }
  }
});
const LIBRARY_ORDER = ['fifarun', 'fifacut', 'copenhagen', 'addsqueeze', 'nordic', 'revnordic', 'slrdl', 'slbridge', 'hopstick', 'stepdown', 'wallsit', 'pogo', 'soleus', 'heeldrop', 'tibraise', 'kneedrive', 'neckiso', 'plank', 'extender', 'anklealpha', 'balance', 'wpullup', 'wdips', 'dips', 'broadjump', 'bearcrawl', 'ruck', 'bridge', 'split', 'sideleg', 'shortfoot', 'calf', 'negative', 'pullup', 'tablerow', 'scappull', 'pushup', 'pushplus', 'pike', 'yraise', 'extrot', 'birddog', 'sideplank', 'curlup', 'catcamel', 'deadbug', 'wristprep', 'wristext', 'carry', 'hipflex', 'squat', 'march', 'armcircle', 'hang', 'run', 'walk'];

const RUN_PLAN = [
  { run: 60, walk: 90, reps: 8 },
  { run: 90, walk: 90, reps: 7 },
  { run: 120, walk: 90, reps: 6 },
  { run: 180, walk: 90, reps: 5 },
  { run: 240, walk: 90, reps: 4 },
  { run: 300, walk: 90, reps: 4 },
  { run: 480, walk: 120, reps: 3 },
  { run: 600, walk: 120, reps: 2 },
  { run: 720, walk: 120, reps: 2 },
  { run: 1200, walk: 0, reps: 1 }
];

const TIPS = [
  'בגיל ההתבגרות צריך 8 עד 10 שעות שינה בלילה (Paruthi 2016). השרירים נבנים בזמן השינה, לא באימון.',
  'מסך בשעה שלפני השינה מאחר את ההירדמות ומקצר את השינה (Hale 2015). טלפון מחוץ למיטה, שינה טובה יותר.',
  'משקאות אנרגיה לא מומלצים לבני נוער (American Academy of Pediatrics 2011). מים לפני ואחרי אימון עושים את העבודה.',
  'קפיצות וריצה בונות עצם, בעיקר בגיל ההתבגרות. עם מוצרי חלב או סידן בתפריט, העצם מתחזקת יותר (Weaver 2016).',
  'מתיחות ארוכות לפני אימון כוח לא עוזרות. חימום דינמי (תנועה) עדיף (Behm 2016).',
  'שחרור בסוף אימון לא מונע כאבי שרירים, אבל הוא נעים ומרגיע. מי שאוהב, שימשיך (Van Hooren 2018).',
  'מתאמנים עם חבר? הסיכוי להתמיד עולה (Carron 1996). אפשר לשתף אימון מכפתור "שתף שבוע".',

  'פספוס אחד לא משנה כלום. במחקר על בניית הרגלים (Lally, 2010) פספוס בודד לא פגע בהרגל. מה שהורס זו המחשבה "כבר הרסתי, אז מה זה משנה".',
  'כוח שהיה לך חוזר מהר יותר מכוח חדש. הגוף זוכר: היית ב-15 מתח, ותחזור.',
  'תשווה את עצמך רק לעצמך של לפני שבועיים. לא לחברים.',
  'תכנון מדויק של "מתי ואיפה" מגדיל משמעותית את הסיכוי שתתאמן בפועל.',
  'תבטיח לעצמך רק 2 דקות. כמעט תמיד ממשיכים אחרי שמתחילים.',
  '{SLEEP}',
  '{PROTEIN}',
  'כאב חד או כאב במפרק? עוצרים. שריפה ועייפות בשריר? תקין.',
  'כל אימון הוא הצבעה לאדם שאתה רוצה להיות. אתה לא צריך את כל הקולות, רק את הרוב.',
  'הרגל נבנה בממוצע ב-66 יום. החודשיים הראשונים הם הקשים: אחר כך זה אוטומטי.',
  'בריצה: קצב שיחה. אם אי אפשר לדבר במשפטים: האט. זה לא חולשה, זה שיטה.',
  'פלטפוס: נעלי ריצה עם תמיכה טובה + קיצור כף רגל קבוע.',
  'גשר עכוז ודד באג עוזרים לאגן לשבת במקום הנכון.',
  'יום קשה? גרסת 5 הדקות שומרת על הרצף. 5 דקות עדיפות על 0 דקות.',
  'מוטיבציה מגיעה אחרי הפעולה, לא לפניה. מתחילים: והחשק בא.',
  'גב תחתון: הליכה מהירה עם ידיים מתנדנדות היא אחד הדברים הכי טובים לגב. לא רק תרגילים.',
  'כפיפות בטן לא הוכחו כמזיקות לגב בריא (Childs, 2009), אבל גם לא ניבאו הצלחה בגיבוש. כאן עושים McGill curl-up ופלאנק צד.',
  'כתף לא יציבה מתחזקת מבפנים החוצה: קודם שכמות ושרוול מסובב, אחר כך עומס כבד מעל הראש.',
  'שורש כף היד כואב בשכיבות? על אגרופים או על ידיות, שורש כף היד נשאר ישר.',
  'לגיבוש לא מספיק לרוץ מהר. צריך לרוץ מהר אחרי שכבר עייפים. לכן יש אינטרוולים וריצות ארוכות.',
  'רוב הריצות צריכות להיות קלות (קצב שיחה). המהירות נבנית ב-1-2 ריצות איכות בשבוע, לא בכל ריצה.',
  // v3.54: tips most people never heard, each backed by a study where one exists
  'קרע בירך האחורית קורה בעיקר בסוף הספרינט, כשהרגל נמתחת קדימה לפני הנחיתה. נורדי מחזק את השריר בדיוק במצב הזה, ולכן הוא מוריד קרעים בערך בחצי (van Dyk 2019).',
  'רוב קרעי ה-ACL בכדורגל קורים בלי מגע: נחיתה או עצירה עם ברך שנופלת פנימה. ברך מעל האצבעות בכל נחיתה היא ההגנה הכי טובה שיש.',
  'מי שלא רץ אף פעם במהירות מלאה ואז פתאום רץ מהר, הוא זה שנקרע. ספרינט מלא פעם בשבוע מרגיל את הירך האחורית למהירות (Malone 2017).',
  'כאב במפשעה בכדורגל מגיע בדרך כלל מהמקרבים, השרירים בצד הפנימי של הירך. קופנהגן הוריד בעיות מפשעה ב-41% (Harøy 2019).',
  'פציעה קודמת היא גורם הסיכון החזק ביותר לפציעה הבאה באותו מקום (Hägglund 2006). לכן אחרי ההחלמה ממשיכים 6 שבועות עם תרגילי מניעה.',
  'אחרי נקע בקרסול, 6 שבועות של עמידה על רגל אחת מורידים נקע חוזר בכמעט חצי (Hupperets 2009). רוב האנשים מפסיקים כשהכאב עובר, ובדיוק אז נוקעים שוב.',
  'נעלי פקקים שנתפסות חזק בקרקע מקשות על הרגל להסתובב, והברך סופגת את הסיבוב. על דשא סינתטי עדיפות נעליים עם פקקים קצרים ורבים.',
  'שריר קר נקרע בקלות רבה יותר משריר חם. גם 5 דקות חימום לפני כדורגל בהפסקה עדיפות על כלום.',
  'מכה בראש ואחריה סחרחורת, כאב ראש או בלבול? יוצאים מהמשחק ולא חוזרים באותו יום, גם אם מרגישים טוב. מכה שנייה על מוח שלא החלים היא המסוכנת.',
  'צוואר חזק יותר מקטין את הטלטול של הראש במכה. אצל ספורטאים בתיכון, צוואר חזק יותר היה קשור לפחות זעזועי מוח (Collins 2014).',
  'קרח לא מאיץ החלמה, הוא רק מוריד כאב. ההמלצה החדשה בימים הראשונים: להגן, להרים את האזור ולזוז בעדינות בלי כאב (PEACE & LOVE, Dubois 2020).',
  'נוגדי דלקת כמו איבופרופן בימים הראשונים אחרי פציעה עלולים להאט את ריפוי הרקמה (Dubois 2020). כאב חזק? מתייעצים עם רופא לפני.',
  'מנוחה מלאה אחרי פציעה מחלישה את האזור. תנועה בלי כאב, כבר מהימים הראשונים, מחזירה מהר יותר.',
  'גיד מתחזק לאט יותר משריר. אחרי כמה חודשים של אימונים השריר כבר חזק, אבל הגיד עוד לא מוכן לקפיצה גדולה בעומס. לכן מעלים בהדרגה.',
  'בכאב של גיד, עד 5 מתוך 10 בזמן התרגיל זה מותר ואפילו עוזר, כל עוד למחרת זה לא החמיר (Silbernagel 2007).',
  'עמידת קיר של 45 שניות, 5 פעמים, מורידה כאב בגיד הפיקה מיד, לבערך 45 דקות (Rio 2015).',
  'פציעות קופצות כשהעומס קופץ. שבוע עם הרבה יותר ריצה מהרגיל הוא מהגורמים המובילים לשין ספלינטס (Gabbett 2016).',
  'כאב בשוק שמתכנס לנקודה אחת שכואב ללחוץ עליה, וכואב גם במנוחה או בלילה: לבדוק אצל רופא שזה לא שבר מאמץ.',
  'נערים שישנו פחות מ-8 שעות נפצעו פי 1.7 יותר מאלה שישנו 8 ומעלה (Milewski 2014). שינה היא ציוד מגן.',
  'שחקני כדורסל בסטנפורד שהאריכו את השינה ל-10 שעות במשך כמה שבועות רצו מהר יותר וקלעו מדויק יותר (Mah 2011).',
  'שנ״צ של 20 דקות משפר ריכוז וביצועים. לפני 15:00 הוא לא פוגע בשינה בלילה.',
  'הטלפון לפני השינה מאחר את ההירדמות בעיקר כי הוא מעורר את המוח, לא רק בגלל האור הכחול. לסגור אותו חצי שעה לפני.',
  'כאב שרירים יומיים אחרי אימון לא מראה שהאימון היה טוב. הוא מראה שהוא היה חדש. אחרי כמה פעמים הוא כמעט נעלם, והשריר ממשיך לגדול.',
  'סט שנגמר 1-2 חזרות לפני שאין יותר כוח בונה כמעט אותו שריר כמו סט עד הסוף, עם הרבה פחות עייפות (Refalo 2023).',
  'בשבועות הראשונים הכוח עולה בעיקר כי המוח לומד להפעיל את השריר, עוד לפני שהשריר גדל. לכן מרגישים חזקים יותר כבר אחרי שבועיים.',
  'אימון של צד אחד מחזק קצת גם את הצד השני: המוח מעביר את הלמידה. פצוע ביד או ברגל? מאמנים את הצד הבריא (Manca 2017).',
  'לדמיין בפירוט שאתה עושה תרגיל, בלי לזוז, העלה קצת את הכוח בניסויים (Yue & Cole 1992). זה לא מחליף אימון, אבל עוזר כשפצועים.',
  'הירידה האיטית בתנועה בונה כוח מהר. מתח שלילי של 5 שניות למטה הוא אחת הדרכים הכי בדוקות להגיע למתח הראשון.',
  'אחיזה חזקה נותנת יותר מתחים. הרבה פעמים הידיים נגמרות לפני הגב. תלייה על המוט מאמנת אחיזה ומורידה לחץ מהכתפיים.',
  'אימון כוח מפוקח לא עוצר את הגדילה ולא פוגע בגובה. זה מיתוס ישן (Faigenbaum 2009; Lloyd 2014).',
  'מתיחה סטטית ארוכה, יותר מדקה, ממש לפני ספרינט יכולה להחליש אותו קצת (Behm 2016). לפני משחק: חימום עם תנועה. מתיחות: בסוף.',
  'בשכיבות, מרפקים בזווית של כ-45° מהגוף מעמיסים פחות על הכתף ממרפקים שיוצאים ישר לצדדים.',
  'צעדים קצרים ומהירים יותר בכ-5-10% מורידים את העומס על הברך בריצה, בלי לרוץ לאט יותר (Heiderscheit 2011).',
  'רצים מובילים עושים בערך 80% מהאימונים בקצב קל (Seiler). רצים לאט כדי לרוץ מהר.',
  'בעלייה מקצרים צעד ושומרים על אותו מאמץ, לא על אותו קצב.',
  'במסע, משקל גבוה וצמוד לגב מעמיס פחות על הגב והכתפיים ממשקל נמוך שמתנדנד.',
  'גרביים מכותנה שומרות זיעה ועושות שלפוחיות. במסעות וריצות ארוכות: גרביים סינטטיות או מצמר.',
  'נעליים חדשות לא נועלים לראשונה במסע ארוך. מרגילים אותן קודם בהליכות קצרות.',
  'הדופק בבוקר, לפני שקמים, גבוה ב-5 פעימות או יותר מהרגיל שלך? אולי עייפות מצטברת או מחלה שמתקרבת. היום כדאי יום קל.',
  'חלון ״30 הדקות אחרי האימון״ לחלבון הוא מיתוס. מה שחשוב זה כמה חלבון אוכלים בכל היום (Schoenfeld 2013).',
  'חלבון לפני השינה, כמו גבינה או יוגורט, ממשיך לבנות שריר בזמן הלילה (Snijders 2015).',
  'שוקו אחרי אימון הוא משקה התאוששות מצוין: חלבון, פחמימות ונוזלים ביחד, ובזול.',
  'פחמימות הן הדלק של ספרינטים. לחם, פסטה או בננה כמה שעות לפני משחק או אימון קשה.',
  'גם ירידה של 2% במשקל מהזעה פוגעת בביצועים. משחקים בחום? שותים לפני, לא רק כשכבר צמאים.',
  'צבע השתן אומר כמה שתית: צהוב בהיר זה טוב. כהה: לשתות עכשיו.',
  'משקאות אנרגיה לא מומלצים לבני נוער (AAP). לפני כדורגל בחום הם מעלים דופק ומייבשים. מים עדיפים.',
  'רוב מסת העצם נבנית עד סוף גיל ההתבגרות. קפיצות, ריצה ואימון כוח עכשיו בונים עצם לכל החיים.',
  'ירידה במשקל בזמן שמתאמנים הרבה מעלה סיכון לשברי מאמץ ופוגעת בגדילה (RED-S). מתאמנים יותר? אוכלים יותר.',
  'פלטפוס גמיש בלי כאב הוא לא בעיה, ולא צריך ״לתקן״ אותו. מחזקים כף רגל ושוק, ומקשיבים לכאב אם הוא מופיע.',
  'הליכה יחפה על דשא או חול מאמנת את השרירים הקטנים של כף הרגל, אלה שמחזיקים את הקשת.',
  'אין יציבה ״נכונה״ אחת. היציבה הכי טובה היא הבאה: מחליפים תנוחה וקמים לדקה כל 30-45 דקות.',
  'תיק כבד על כתף אחת מושך את הגב לצד. על שתי הכתפיים, עם רצועות קצרות, כך שהתיק צמוד וגבוה.',
  'מוזיקה מהירה שאתה אוהב מורידה את תחושת המאמץ ומשפרת סיבולת (Terry 2020, מטא-אנליזה).',
  'לחייך בזמן ריצה קשה הוריד את תחושת המאמץ ושיפר את חיסכון האנרגיה בריצה (Brick 2018). נשמע מטופש, עובד.',
  'דיבור עצמי מעודד, כמו ״אתה מסוגל, עוד קצת״, האריך זמן ריצה עד תשישות (Blanchfield 2014).',
  'לשים את בגדי האימון במקום בולט לפני השינה מוריד את המאמץ להתחיל. ההרגל מנצח את כוח הרצון.',
  'במקום ״אני צריך להתאמן״, לחשוב ״אני מישהו שמתאמן״. כל אימון מחזק את הזהות הזו.',
  'כשנדמה שנגמר הכוח, בדרך כלל נשאר עוד. המוח מרגיש עייפות לפני שהשרירים באמת נגמרים. זה בדיוק מה שהגיבוש בודק.',
  'בגיבוש יש הרבה זחילות, נשיאות והרמות. bear crawl ונשיאת משקל באימון מכינים בדיוק לזה.',
  'שיווי משקל משתפר מהר: 10 דקות כמה פעמים בשבוע מספיקות כדי לראות שינוי תוך שבועות ספורים.',
  // v4.07: 300 more tips
  "במתח, מתחילים כל חזרה מתלייה מלאה עם ידיים ישרות. חצי חזרות בונות חצי כוח.",
  "במתח, חושבים \"מרפקים לכיס האחורי\" ולא \"סנטר למוט\". הגב עובד יותר והכתפיים פחות.",
  "מתח עם אחיזה הפוכה (כפות אליך) קל יותר לרוב האנשים, כי הזרועות הקדמיות עוזרות יותר. טוב לחזרה הראשונה.",
  "להחזיק 10-20 שניות למעלה, סנטר מעל המוט, בונה כוח בנקודה הכי קשה של המתח.",
  "יותר טוב 5 סטים של 2 מתחים נקיים מסט אחד של 6 מתחים עקומים.",
  "תלייה פעילה: תלויים על המוט ומושכים את הכתפיים למטה בלי לכופף ידיים. זה הצעד הראשון של כל מתח.",
  "רגליים צמודות ובטן מכווצת במתח מונעות נדנוד. נדנוד מבזבז כוח.",
  "מתח פעמיים-שלוש בשבוע עדיף על פעם בשבוע עד שהידיים נופלות.",
  "חתירה הפוכה מתחת לשולחן חזק מאמנת את אותם שרירים של המתח, עם פחות משקל.",
  "ידיים רועדות במתח שלילי? זה סימן שהשריר עובד קשה, לא שמשהו לא בסדר.",
  "כל שבוע שבו הוספת חזרה אחת למתח הוא שבוע מוצלח. 12 שבועות כאלה זה 12 מתחים יותר.",
  "ירידה של כמה קילו מקלה על המתח כמו תוספת כוח, אבל בגיל הזה עדיף לבנות כוח ולא להרעיב את עצמך.",
  "מגנזיום (אבקת טלק) או ידיים יבשות מחזיקים יותר זמן על המוט. ידיים מזיעות נגמרות מהר.",
  "יבלות בכפות הידיים ממוט זה נורמלי. לא קורעים אותן, ומשייפים אותן כשהן עבות מדי.",
  "כאב בפנים המרפק אחרי מתחים? מקטינים את מספר הסטים לשבוע ומחליפים לאחיזה ניטרלית אם אפשר.",
  "בשכיבות סמיכה, הגוף זז כמו קרש אחד: בלי אגן שנופל ובלי ישבן באוויר.",
  "החזה יורד עד אגרוף מהרצפה. שכיבה חצי הדרך בונה בעיקר את חצי הדרך.",
  "שכיבות על ספסל או שולחן הן לא רמאות. ככה בונים לשכיבה מלאה טובה.",
  "לדחוף את הרצפה \"רחוק ממך\" בסוף כל שכיבה מפעיל את השרירים סביב השכמות.",
  "שכיבות יהלום (ידיים קרובות) מעבידות יותר את התלת-ראשי. שכיבות רחבות יותר את החזה.",
  "שכיבה עם 3 שניות ירידה קשה הרבה יותר משכיבה רגילה, ובונה כוח בלי ציוד.",
  "במבחן שכיבות, קצב קבוע מנצח התחלה מהירה. מי שפותח מהר נגמר באמצע.",
  "לנשום החוצה בדחיפה למעלה ופנימה בירידה. לא עוצרים נשימה בסט ארוך.",
  "שכיבות עם רגליים מוגבהות מעבירות עומס לחלק העליון של החזה ולכתפיים.",
  "פלאנק של 30 שניות כשהגוף ממש מכווץ שווה יותר מפלאנק של 3 דקות כשהגב שוקע.",
  "בפלאנק, לחשוב שמושכים את המרפקים לכיוון הרגליים. הבטן נדלקת מיד.",
  "ליבה חזקה זה לא קוביות. זו היכולת לא לזוז כשמשהו מנסה להזיז אותך.",
  "נשיאת משקל ביד אחת (כמו תיק כבד) מאמנת את השרירים בצד הגוף טוב מהרבה תרגילי בטן.",
  "דד באג נראה קל עד שעושים אותו לאט עם גב תחתון צמוד לרצפה.",
  "בתרגילי בטן, צוואר רפוי. הסנטר כמו מחזיק תפוז קטן מתחת.",
  "רגליים ישרות בהרמות רגליים בשכיבה מושכות את הגב התחתון. מתחילים עם ברכיים כפופות.",
  "סקוואט עמוק עם עקבים על הרצפה הוא סימן לקרסוליים וירכיים גמישים. אם העקבים עולים, עובדים על הקרסול.",
  "בסקוואט, ברכיים הולכות לכיוון האצבעות. ברך שנופלת פנימה היא אותה ברך שנפצעת בנחיתה.",
  "סקוואט בולגרי (רגל אחורית על כיסא) הוא אחד מתרגילי הרגליים הכי טובים בלי משקולות.",
  "עליות על מדרגה או כיסא, לאט ובשליטה, מחזקות את הירך ואת הברך יחד.",
  "גשר על רגל אחת קשה פי שניים מגשר רגיל ומראה מיד אם צד אחד חלש יותר.",
  "הרמות עקב על מדרגה, עם ירידה עד הסוף, מחזקות את השוק ואת גיד אכילס ביחד.",
  "אימון רגליים לא פוגע בריצה. רצים עם רגליים חזקות נפצעים פחות ורצים יעיל יותר.",
  "קפיצות קטנות במקום (פוגו) מלמדות את הרגל לקפוץ כמו קפיץ. זה בדיוק מה שקורה בכל צעד של ריצה.",
  "ריצת 2000 מטר היא בעיקר אירובית. ריצות קלות ארוכות בונות את רוב הזמן שלך.",
  "במבחן 2000, הסיבוב הראשון לא אמור להרגיש קשה. אם הוא קשה, התחלת מהר מדי.",
  "מתכננים קצב לכל 400 מטר במבחן. ככה יודעים בזמן אמת אם צריך להאיץ או להאט.",
  "את 200 המטר האחרונים במבחן אפשר לרוץ כמעט בכל הכוח. לפני זה, קצב קבוע.",
  "אינטרוולים של 400 מטר בקצב המטרה מלמדים את הגוף איך המבחן מרגיש.",
  "בין אינטרוולים, ההפסקה היא חלק מהאימון. הפסקה קצרה מדי הופכת אימון איכות לאימון סבל.",
  "טמפו: 15-20 דקות בקצב \"קשה אבל נשלט\", שאפשר להגיד בו רק כמה מילים. זה מעלה את הקצב שאפשר להחזיק.",
  "עליות קצרות ומהירות (8-10 שניות) בונות כוח ריצה בלי הרבה עומס על הרגליים.",
  "ריצה ארוכה פעם בשבוע, אפילו 30-40 דקות קלות, בונה את הבסיס שעליו יושבת המהירות.",
  "מגדילים את סך הריצה בשבוע בהדרגה. קפיצה גדולה בבת אחת היא הדרך המהירה לפציעה.",
  "שבוע קל כל 3-4 שבועות נותן לגוף זמן לבנות. אחריו בדרך כלל רצים טוב יותר.",
  "ידיים ברפיון בריצה, מתנדנדות קדימה-אחורה ולא לרוחב הגוף. ידיים מכווצות מעייפות את הכתפיים.",
  "מבט קדימה כ-20 מטר ולא לרגליים. הראש כבד, והוא מושך את כל הגוף אחריו.",
  "נחיתה מתחת לגוף ולא הרבה לפניו. צעד שנוחת רחוק לפנים עובד כמו בלם.",
  "אין צורך לרוץ על קצות האצבעות. רוב הרצים נוחתים על העקב או על אמצע הכף, וזה בסדר.",
  "כאב בצד הבטן בריצה (צד תפוס) עובר לרוב אם מאטים, נושמים עמוק ולוחצים קלות על המקום.",
  "לא אוכלים ארוחה גדולה פחות משעתיים לפני ריצה קשה. בננה או פרוסה עם דבש זה מספיק.",
  "ריצה בבוקר על בטן ריקה מתאימה לריצות קלות. לאינטרוולים, עדיף לאכול משהו קטן קודם.",
  "נעלי ריצה מחזיקות בערך 500-800 ק״מ. כשהסוליה שחוקה או שהרגליים מתחילות לכאוב, זמן להחליף.",
  "נעל ריצה בוחרים לפי נוחות. הנעל שהכי נוחה לך היא בדרך כלל הנכונה.",
  "לרוץ על מסלול, דשא ואספלט לסירוגין משנה את העומס על הרגל ומקטין שחיקה מאותה תנועה.",
  "ריצה עם חבר מהיר קצת ממך מושכת אותך לקצב שלא היית מגיע אליו לבד.",
  "מי שרץ רק מהר, רץ לאט. רוב הריצות קלות כדי שהמהירות תרגיש מהירה באמת.",
  "אם הדופק נשאר גבוה גם בריצה קלה כמה ימים ברצף, הגוף עייף. יום מנוחה עכשיו חוסך שבוע אחר כך.",
  "ריצה בחום מרגישה קשה יותר באותו קצב. בקיץ, רצים לפי תחושה ולא לפי השעון.",
  "בריצה במזג אוויר קר, לובשים שכבה שמרגישה קרה קצת בהתחלה. אחרי 10 דקות יהיה חם.",
  "אחרי ריצה קשה, 5 דקות הליכה או ריצה איטית מאוד עדיפות על עצירה פתאומית.",
  "שעון ריצה עוזר, אבל גם בלי שעון אפשר: קצב קל זה קצב שאפשר לדבר בו במשפטים מלאים.",
  "בכדורגל, ספרינטים קצרים עם עצירות והחלפות כיוון שוחקים את הרגליים יותר מריצה רצופה. אימון כדורגל הוא אימון רגליים.",
  "יום אחרי משחק, עדיף אימון קל או מנוחה. הרגליים צריכות 48-72 שעות להתאושש ממשחק מלא.",
  "בעצירה חדה בכדורגל, ירך נמוכה וברך כפופה. עצירה עם רגל ישרה מעמיסה על הברך.",
  "בהחלפת כיוון, הרגל החיצונית דוחפת, והגוף נוטה לכיוון החדש לפני הרגל.",
  "קפיצה לנגיחה: נוחתים על שתי הרגליים עם ברכיים רכות, לא על רגל אחת ישרה.",
  "5 דקות חימום עם כדור, בעיטות קלות ומסירות, לפני שבועטים חזק. בעיטה חזקה ראשונה בשריר קר מסכנת את הירך.",
  "מגני שוק מורידים חתכים ושברים בשוק מבעיטות. חובה ולא קישוט.",
  "שתייה בהפסקה של המשחק חשובה גם כשלא מרגישים צמא. במחצית השנייה הצמא מגיע מאוחר מדי.",
  "שחקן כדורגל רץ בממוצע כמה קילומטרים במשחק, רובם בהליכה וריצה קלה. הספרינטים הם שמכריעים.",
  "הכנה של 10 דקות לפני משחק מורידה פציעות יותר מהרבה תרגילים אחרי.",
  "במשחק שכונה על אספלט, נעלי ספורט עם סוליה טובה ולא פקקים. פקקים על אספלט מחליקים.",
  "אחרי מכה ברגל בכדורגל: אם אפשר לדרוך ולרוץ בלי צליעה, בדרך כלל זה חבלה. נפיחות גדולה או צליעה: יוצאים.",
  "כאב בברך מתחת לפיקה אצל בני נוער שקופצים ובועטים הרבה הוא נפוץ (אוסגוד). מורידים עומס, לא מתעלמים.",
  "כאב בעקב אצל בני נוער שמשחקים הרבה הוא לעיתים קרובות עומס על לוח הגדילה (סבר). מקטינים ריצה וקפיצות לכמה שבועות.",
  "בגיל ההתבגרות העצמות גדלות לפני שהשרירים משיגים אותן. בתקופת קפיצת גובה, הגוף רגיש יותר לפציעות. מורידים קצת עומס.",
  "אחרי קפיצת גדילה, התיאום יכול להרגיש מוזר לכמה חודשים. זה זמני.",
  "כאב שמחמיר מאימון לאימון הוא לא כאב \"להתגבר עליו\". זה סימן להוריד עומס.",
  "כאב שמופיע רק בתחילת האימון ונעלם אחרי החימום הוא לרוב פחות מדאיג מכאב שמתגבר תוך כדי.",
  "נפיחות במפרק אחרי אימון היא סימן לעצור ולבדוק, גם אם לא כואב הרבה.",
  "נימול או עקצוץ שיורד ליד או לרגל צריך בדיקה. זה לא כאב שריר.",
  "כאב לילי שמעיר משינה, בלי קשר לתנועה, צריך רופא.",
  "שינוי אחד בכל פעם: נעליים חדשות, משטח חדש או יותר קילומטרים. לא את כולם באותו שבוע.",
  "פציעות עומס כמעט אף פעם לא קורות \"פתאום\". בדרך כלל היה כאב קטן שבועיים לפני. מקשיבים לו.",
  "חימום טוב מתחיל לאט ונגמר בתנועות שדומות לאימון עצמו.",
  "חימום מעלה את טמפרטורת השריר. שריר חם מתכווץ מהר וחזק יותר.",
  "קפיצות בחבל 3 דקות הן חימום מצוין: מעלות דופק ומעירות את הקרסוליים.",
  "אחרי פציעה, הצד הפצוע חלש יותר גם אם כבר לא כואב. בודקים כוח מול הצד השני לפני שחוזרים למשחק.",
  "פחד מתנועה אחרי פציעה הוא נורמלי. חוזרים לתנועה בהדרגה עד שהביטחון חוזר.",
  "שבר מאמץ מתחיל בכאב קל שמחמיר. אם יש נקודה אחת בעצם שכואבת ללחיצה, לא ממשיכים לרוץ עליה.",
  "מחלה עם חום? לא מתאמנים. חום ואימון יחד מסוכנים ללב.",
  "הצטננות קלה בלי חום? הליכה או אימון קל מותרים. אם זה בחזה (שיעול, קוצר נשימה), מנוחה.",
  "אחרי מחלה עם חום, חוזרים בהדרגה: כמה ימים קלים לפני אימון מלא.",
  "סחרחורת, כאב בחזה או דופק לא סדיר באימון: עוצרים מיד ומספרים למבוגר.",
  "התאוששות זה לא רק מנוחה. שינה, אוכל ומים הם שלושת הדברים שבאמת עושים את ההבדל.",
  "ימים קלים הם חלק מהתוכנית. מי שמתאמן קשה כל יום, בסוף מתאמן חצי.",
  "עייפות שלא עוברת אחרי כמה ימי מנוחה, יחד עם מצב רוח ירוד, יכולה להיות אימון יתר. מורידים עומס ומדברים עם מבוגר.",
  "הליכה קלה ביום מנוחה מזרימה דם לשרירים ועוזרת לפעמים להרגיש פחות תפוס.",
  "מקלחת חמה אחרי אימון מרגיעה את השרירים ועוזרת להירדם.",
  "רולר קצף מרגיש טוב ויכול לשפר קצת טווח תנועה לזמן קצר. הוא לא \"מפרק קשרים\".",
  "לישון ולקום באותה שעה גם בסוף שבוע שומר על השעון הביולוגי. שינה עד הצהריים בשבת מקשה על ראשון.",
  "חדר חשוך, שקט וקריר עוזר להירדם מהר יותר. החדר לשינה, לא לשעות של מסך.",
  "קפה, קולה ומשקאות עם קפאין אחרי הצהריים יכולים לפגוע בשינה גם אם נרדמים.",
  "אור שמש בבוקר עוזר לגוף להבין שזה יום, ומקל להירדם בערב.",
  "שינה לפני מבחן או משחק חשובה, אבל השבוע שלפני חשוב יותר. לילה אחד רע לא הורס ביצוע.",
  "לילה רע לפני אימון? עושים את האימון קל יותר. אחרי כמה לילות רעים, בודקים מה קורה.",
  "לא מצליחים להירדם אחרי 20 דקות? קמים, עושים משהו רגוע באור חלש, וחוזרים כשעייפים.",
  "ארוחה כבדה ממש לפני השינה מקשה על הגוף לנוח. ארוחת ערב 2-3 שעות לפני.",
  "כל ארוחה טובה כוללת שלושה דברים: חלבון, פחמימה וירק או פרי.",
  "ביצים, טונה, עוף, קטניות, גבינה ויוגורט הם מקורות חלבון זולים ופשוטים.",
  "קטניות כמו עדשים, חומוס ושעועית הן חלבון וגם פחמימה וגם סיבים. אוכל של ספורטאים.",
  "אבקת חלבון היא אוכל, לא קסם. אם אוכלים מספיק חלבון מהאוכל, אין צורך בה.",
  "פחמימות לא משמינות יותר מכל אוכל אחר. הן הדלק העיקרי של אימון קשה.",
  "ארוחת בוקר לפני בית ספר נותנת אנרגיה לכל היום. גם משהו קטן עדיף על כלום.",
  "פירות וירקות בכל ארוחה נותנים ויטמינים שעוזרים להתאושש ולא לחלות.",
  "בננה היא חטיף אימון מושלם: מהירה, זולה, ומלאה פחמימות ואשלגן.",
  "אגוזים וטחינה הם שומן בריא ואנרגיה מרוכזת. חופן ביום מספיק.",
  "מוצרי חלב או משקה סויה מועשר נותנים סידן, שחשוב לעצמות שעוד גדלות.",
  "ברזל נמוך גורם לעייפות וקוצר נשימה באימון. בשר אדום, קטניות ועלים ירוקים יחד עם ויטמין C עוזרים לספוג אותו.",
  "ויטמין D מגיע בעיקר מהשמש. מי שכמעט לא יוצא החוצה יכול לבדוק רמה אצל רופא.",
  "דיאטה חריפה בזמן אימונים מעלה סיכון לפציעה ומאטה את ההתקדמות. בגיל הזה אוכלים כדי לגדול.",
  "מתאמנים יותר ואוכלים אותו דבר? אחרי כמה שבועות זה מרגיש בעייפות ובביצועים.",
  "אוכל מעובד מאוד, כמו חטיפים ושתייה מתוקה, זה בסדר לפעמים. רק לא במקום ארוחה.",
  "ארוחה 2-3 שעות לפני אימון, וחטיף קטן שעה לפני אם רעבים.",
  "אחרי אימון ערב, ארוחת ערב רגילה עם חלבון ופחמימה מספיקה. לא צריך שייק מיוחד.",
  "תוספי תזונה לבני נוער לרוב לא נחוצים. אוכל אמיתי עדיף, ותוסף רק בהמלצת רופא.",
  "קריאטין נחקר הרבה אצל מבוגרים. לבני נוער ההמלצה המקובלת היא לא להשתמש בלי רופא.",
  "מים הם המשקה הכי טוב לרוב האימונים. משקה ספורט מתאים רק לאימון ארוך מאוד או חום כבד.",
  "לשתות בקבוק מים במהלך היום, לא רק באימון. מי שמגיע צמא לאימון כבר מתחיל בחיסרון.",
  "אחרי אימון מזיע, שותים יותר מהרגיל. מים עם קצת מלח או אוכל מלוח מחזירים את מה שיצא בזיעה.",
  "כאב ראש אחרי אימון בחום הוא לרוב סימן להתייבשות. מים, צל ומנוחה.",
  "חום, בחילה, סחרחורת ועור חם ויבש באימון בחום: עוצרים, נכנסים לצל, מצננים ומזעיקים עזרה. מכת חום מסוכנת.",
  "בקיץ, מתאמנים בבוקר מוקדם או אחרי השקיעה. 12:00-16:00 הן השעות הכי מסוכנות לחום.",
  "כובע וחולצה בהירה בשמש מורידים את החום שהגוף סופג.",
  "הגוף מתרגל לחום תוך 10-14 ימים של אימונים בחום. בהתחלה מקצרים ומקלים.",
  "יותר מדי מים בבת אחת זה גם לא טוב. שותים לאורך היום ולפי הצמא והשתן.",
  "קרם הגנה באימון בחוץ. כוויית שמש פוגעת גם בהתאוששות.",
  "אימון קצר שקרה עדיף על אימון מושלם שלא קרה.",
  "להתאמן באותה שעה כל יום הופך את זה לאוטומטי. השעה עצמה הופכת לתזכורת.",
  "להצמיד את האימון למשהו שכבר קורה כל יום: \"אחרי שאני חוזר מבית ספר ומוריד תיק, אני מחליף בגדים\".",
  "לכתוב את האימון ביומן כמו פגישה. מה שכתוב, קורה יותר.",
  "לסמן כל אימון שעשית. לראות רצף של סימונים נותן כוח להמשיך.",
  "מטרה גדולה מחלקים לצעדים קטנים. \"מתח אחד יותר החודש\" עדיף על \"15 מתחים מתישהו\".",
  "לספר למישהו על המטרה שלך מוסיף מחויבות, אבל רק אם הוא ישאל אותך עליה.",
  "יום שבו אין כוח? מתחילים רק את החימום. בדרך כלל ממשיכים.",
  "ההתקדמות לא בקו ישר. יש שבועות שנראה שאין שיפור, ואז קפיצה.",
  "ההרגשה ש\"אני לא מתקדם\" מגיעה בדרך כלל לפני השיפור. רושמים מספרים ובודקים כל חודש.",
  "לא צריך להרגיש מוכן כדי להתחיל. מתחילים, והמוכנות מגיעה.",
  "משמעת היא לא כוח רצון. היא סביבה שעושה את הדבר הנכון לקל.",
  "להוריד מכשולים: נעליים ליד הדלת, מוט מותקן, בקבוק מים מלא. כל מכשול קטן הוא תירוץ.",
  "אם האימון לא כיף, משנים משהו: מוזיקה, מקום, שותף. כיף זה חלק מההתמדה.",
  "פרס קטן אחרי שבוע מלא עובד. פרס בצורת \"לדלג על אימון\" לא.",
  "להשוות את עצמך לסרטונים ברשתות זה להשוות את היום הראשון שלך לשנה העשירית של מישהו אחר.",
  "שינוי גוף לוקח חודשים, לא שבועות. כוח וכושר משתפרים מהר יותר, ושם רואים את ההתקדמות קודם.",
  "יש ימים שבהם האימון ירגיש נורא. גם ימים כאלה נספרים.",
  "לחשוב על הסיבה האמיתית שלך להתאמן ברגעים הקשים. \"למה\" חזק עוזר לעבור \"איך\" קשה.",
  "בלחץ של מבחנים, אימון קצר מוריד מתח ומשפר ריכוז. זה לא בזבוז זמן.",
  "פעילות גופנית משפרת מצב רוח. גם 10 דקות הליכה מהירה עוזרות.",
  "החלקה אחורה של כמה ימים לא מוחקת חודשים. חוזרים מהנקודה שבה עצרת, לא מאפס.",
  "להגיד \"עוד לא\" במקום \"אני לא יכול\". \"אני עוד לא עושה 10 מתחים\".",
  "אחרי אימון טוב, לשים לב איך אתה מרגיש. הזיכרון הזה יעזור לך לצאת לאימון הבא.",
  "אם פספסת אימון, לא מכפילים את הבא. פשוט ממשיכים בתוכנית.",
  "מי שמתאמן למען המטרה הארוכה מתמיד יותר ממי שמתאמן רק למען התוצאה הקרובה.",
  "בגיבוש בודקים בעיקר מי לא מוותר. הכושר פותח דלת, הראש מחזיק אותך שם.",
  "בגיבוש לא יודעים מתי זה נגמר. מתאמנים גם להמשיך כשאין קו סיום ברור.",
  "ריצה עם שק חול או אלונקה דורשת גב, רגליים וכתפיים חזקים. נשיאות משקל באימון מכינות לזה.",
  "ספרינטים קצרים חוזרים עם מנוחה קצרה הם החלק הכי קשה בהרבה גיבושים. מתאמנים עליהם במיוחד.",
  "זחילות על הבטן ועל המרפקים מעייפות את הכתפיים והליבה. bear crawl ופלאנק מכינים לזה.",
  "בגיבוש, עבודה בצוות נמדדת. לעזור לאחרים גם כשאתה עייף נראה יותר מלהיות ראשון.",
  "לפני גיבוש, שבוע אחרון קל יותר. לא בונים כושר בשבוע האחרון, רק מגיעים רעננים.",
  "להתאמן גם בשעות לא נוחות: מוקדם בבוקר או אחרי יום ארוך. בגיבוש לא בוחרים מתי.",
  "להתרגל לרוץ בנעליים שתרוץ בהן בגיבוש, לא רק בנעליים הכי נוחות.",
  "חול רך דורש יותר כוח מאספלט. ריצה קצרה בחול מכינה לשטח.",
  "איך קמים אחרי כישלון זה מה שבוחנים. מי שנופל וקם מיד בולט.",
  "להתאמן כשקצת לא נוח (קור, רעב קל, עייפות) מלמד את הראש שזה אפשרי. בבטחה ובמידה.",
  "להכיר את המבחנים מראש ולהתאמן עליהם ספציפית. הגוף נהיה טוב במה שהוא עושה.",
  "ריצה ארוכה בקצב קל עם משקל קל על הגב בונה סיבולת למסעות. מעלים משקל בהדרגה.",
  "יציבה טובה מתחילה מכוח, לא מ\"לשבת ישר\". שרירי גב וליבה חזקים מחזיקים אותך בלי מחשבה.",
  "אגן שנוטה קדימה (pelvic tilt קדמי) מושפע מכופפי ירך תפוסים וישבן חלש. מתחים את הראשונים ומחזקים את השני.",
  "ישיבה ארוכה מקצרת את כופפי הירך. מתיחה של 30 שניות בכל צד אחרי בית הספר עוזרת.",
  "גב עליון עגול מהטלפון? חתירות, הרמות Y ומתיחת חזה בפתח דלת.",
  "ראש שנדחף קדימה מול מסך מעמיס על הצוואר. להרים את המסך לגובה העיניים.",
  "טלפון בגובה העיניים ולא בגובה הבטן מוריד הרבה עומס מהצוואר.",
  "כתפיים מורמות וכתפיים תפוסות הולכות יחד עם לחץ. לשחרר את הכתפיים למטה כמה פעמים ביום.",
  "שולחן ומסך בגובה נכון: מרפקים בזווית ישרה, מסך בגובה העיניים, כפות רגליים על הרצפה.",
  "כאב גב אחרי ישיבה ארוכה עובר לרוב עם הליכה. התנועה היא התרופה.",
  "כאב גב שמקרין לרגל מתחת לברך, או חולשה ברגל, צריך בדיקה.",
  "הרמה מהרצפה: כופפים ברכיים ומחזיקים את החפץ קרוב לגוף. לא בגלל שגב כפוף \"אסור\", אלא כי ככה קל יותר.",
  "גב בריא אוהב תנועה בכל הכיוונים. אין צורך לפחד מלהתכופף.",
  "מתיחת חתול-גמל בבוקר מעירה את הגב אחרי לילה.",
  "כף רגל חזקה תומכת בקשת. קיצור כף רגל ותרגילי אצבעות עושים את זה בלי ציוד.",
  "לאסוף מגבת עם אצבעות הרגליים מהרצפה מחזק את השרירים הקטנים של כף הרגל.",
  "פלטפוס עם כאב בקשת או בברך אחרי ריצה? נעל עם תמיכה ופיזיותרפיסט שיראה את הדריכה.",
  "מדרסים יכולים לעזור לחלק מהאנשים עם כאב. בלי כאב, לרוב אין בהם צורך.",
  "קרסול נוקשה מגביל סקוואט ונחיתות. מתיחת שוק על קיר עם ברך קדימה משפרת אותו.",
  "גמישות משתפרת עם עקביות, לא עם מתיחה כואבת. מתיחה נעימה כל יום עדיפה על מתיחה קשה פעם בשבוע.",
  "מתיחה מחזיקים 20-30 שניות ונושמים. לא קופצים בתוך המתיחה.",
  "מתיחה שכואבת חד היא מתיחה חזקה מדי. מרגישים מתיחה, לא כאב.",
  "גמישות בלי כוח היא לא יציבות. מחזקים גם בטווח שפתחת.",
  "ירך תפוסה בצד (ITB) לא באמת נמתחת. מחזקים את הישבן הצדדי, וזה עוזר יותר.",
  "תרגילי ניידות לכתף לפני מתחים ושכיבות מכינים את המפרק לעומס.",
  "מתח, שכיבות וסקוואט הם בסיס שמספיק כמעט לכל אחד. לא צריך עשרות תרגילים.",
  "אימון מלא בבית: מתח, שכיבות, סקוואט על רגל אחת, גשר, פלאנק. 30 דקות וזהו.",
  "מעגל של 5 תרגילים בלי הפסקה ביניהם בונה כוח וסיבולת יחד.",
  "להוסיף קושי בלי ציוד: לאט יותר, יותר חזרות, טווח גדול יותר או רגל אחת.",
  "תיק גב עם ספרים הוא משקולת זולה לשכיבות, סקוואט וחתירות.",
  "רשימת האימון כתובה מראש חוסכת חשיבה ומבטלת תירוצים.",
  "הפסקה של 1-2 דקות בין סטים של כוח מספיקה. הפסקה קצרה מדי מורידה את מספר החזרות בסט הבא.",
  "להתחיל את האימון בתרגיל הכי חשוב לך, כשאתה הכי רענן.",
  "סט אחרון בכל תרגיל, אפשר לעשות עד שנשארת חזרה אחת בטנק. לא עד קריסה.",
  "טכניקה קודם, משקל או מהירות אחר כך. חזרה גרועה מלמדת את הגוף תנועה גרועה.",
  "לצלם את עצמך עושה תרגיל ולראות. העין רואה דברים שהגוף לא מרגיש.",
  "לרשום משקל וחזרות כל אימון. מה שנמדד, משתפר.",
  "אימון כוח 2-3 פעמים בשבוע מספיק כדי להתקדם יפה, כל עוד מתמידים.",
  "שריר גדל בזמן המנוחה בין אימונים. אותה קבוצת שרירים, עדיף יום הפסקה לפני אימון קשה נוסף.",
  "כאב שרירים לא אומר שאסור להתאמן. אימון קל באותם שרירים אפילו מקל עליו.",
  "שעה ביום של משחק פעיל בחוץ (כדורגל, אופניים, הליכה) נחשבת גם היא לכושר.",
  "אופניים הם אימון אירובי עם הרבה פחות עומס על הברכיים מריצה. טוב לימי התאוששות.",
  "שחייה היא אימון לכל הגוף בלי מכות לעצמות. אופציה מצוינת כשרגל פצועה.",
  "טיפוס מדרגות במקום מעלית הוא אימון קטן שאף אחד לא שם לב אליו.",
  "הליכה של 20 דקות אחרי ארוחה עוזרת לעיכול ומורידה עייפות.",
  "אפשר לחלק אימון לשניים: 15 דקות בבוקר ו-15 בערב עובד כמעט כמו 30 ברצף.",
  "נשימה מהבטן ולא מהחזה מרגיעה את הגוף ועוזרת לרוץ רגוע.",
  "לפני מבחן או משחק, 4 שניות שאיפה ו-6 שניות נשיפה, כמה פעמים. זה מוריד דופק ולחץ.",
  "בריצה, לנשום בקצב של הצעדים (למשל 3 צעדים שאיפה, 2 נשיפה) עוזר לשמור על קצב.",
  "לשאוף מהאף בריצה קלה, ולפה כשהקצב עולה. אין חוק אחד.",
  "עייפות בסוף אימון היא טובה. עייפות שלא עוברת למחרת היא סימן להוריד עומס.",
  "לב שפועם לאט במנוחה הוא סימן לכושר אירובי טוב. אצל מתאמנים הוא יורד עם הזמן.",
  "מבחן פשוט לכושר: כמה זמן לוקח לדופק לרדת אחרי מאמץ. ככל שמתקדמים, הוא יורד מהר יותר.",
  "דופק מקסימלי לא משתפר באימון. מה שמשתפר זה כמה זמן אפשר להחזיק קרוב אליו.",
  "בגיל ההתבגרות הגוף מגיב לאימונים מהר מאוד. זה הזמן הכי טוב לבנות בסיס.",
  "אצל כל אחד הגוף מגיב בקצב אחר. מי שמתקדם לאט עכשיו יכול לקפוץ אחר כך.",
  "גנטיקה קובעת את התקרה, אבל כמעט אף אחד לא מגיע לתקרה שלו. ההתמדה קובעת כמה קרוב תגיע.",
  "סיבולת וכוח באותו אימון זה בסדר. רק לא ספרינטים מיד אחרי אימון רגליים קשה.",
  "אם יש ריצה ואימון כוח באותו יום, הדבר החשוב יותר לך מגיע ראשון.",
  "לבש בגדים שנוח לזוז בהם. בגדי אימון זה לא אופנה, זה כלי.",
  "חולצה סינטטית מנדפת זיעה ונשארת קלה. כותנה ספוגה נהיית כבדה ומשפשפת.",
  "שפשופים בריצה ארוכה? וזלין או קרם על המקומות שמשתפשפים לפני שיוצאים.",
  "שלפוחית קטנה עדיף לא לפוצץ. מכסים בפלסטר ומחכים.",
  "ציפורני רגליים קצרות מונעות כאב וציפורן שחורה בריצות ובירידות.",
  "כדי לא לחלות, לשטוף ידיים אחרי חדר כושר או מגרש. ציוד משותף מעביר חיידקים.",
  "בקבוק מים אישי ולא משותף. במיוחד בעונת מחלות.",
  "חימום לפני מבחן כושר: 10 דקות ריצה קלה, כמה תרגילי תנועה ו-2-3 האצות קצרות.",
  "ביום של מבחן, אוכלים משהו מוכר. לא מנסים אוכל חדש ביום החשוב.",
  "את הלילה שלפני מבחן מתחילים להכין כבר כמה ימים קודם, עם שעות שינה קבועות.",
  "התרגשות לפני מבחן היא אנרגיה. היא מראה שאכפת לך, לא שאתה לא מוכן.",
  "להתמקד במה שבשליטתך: קצב, נשימה, טכניקה. לא באחרים שרצים לידך.",
  "במבחן ארוך, מחלקים אותו בראש לחלקים קטנים. \"רק עד הפינה הבאה\".",
  "אחרי מבחן לא טוב, רושמים מה למדת וממשיכים. מבחן אחד לא קובע מי אתה.",
  "אם מחשבה שלילית עולה באימון, לא חייבים להאמין לה. אפשר להמשיך גם כשהיא שם.",
  "להתאמן עם מטרה ליום הזה: \"היום אני עובד על ירידה איטית במתח\". אימון עם מטרה מתקדם יותר.",
  "כל 4-6 שבועות כדאי לשנות משהו קטן בתוכנית, כדי שהגוף ימשיך להתאים את עצמו.",
  "שינוי גדול מדי מהר מדי מוביל לפציעה. שינוי קטן ועקבי מוביל להתקדמות.",
  "אימון כושר לפני שינה זה בסדר לרוב האנשים. אם קשה להירדם אחריו, מקדימים אותו.",
  "אחרי אימון ערב קשה, קצת זמן רגוע בלי מסך עוזר לגוף להירגע לפני השינה.",
  "מנוחה של יום-יומיים בשבוע היא חלק מהאימון. שם השריר נבנה.",
  "חופשה של שבוע מאימונים לא מוחקת כושר. רוב הכושר נשאר גם אחרי שבועיים.",
  "אחרי הפסקה ארוכה, מתחילים ב-50-70% ממה שעשית קודם. הגוף זוכר, אבל הגידים צריכים זמן.",
  "מי שחוזר אחרי הפסקה ומנסה לעשות בדיוק כמו קודם נפצע הרבה פעמים בשבוע הראשון.",
  "כושר אירובי יורד מהר יותר מכוח בהפסקה. גם חוזר מהר.",
  "פעילות של 60 דקות ביום, ברובה מתונה, היא ההמלצה לבני נוער. כדורגל, הליכה ואימונים נספרים יחד.",
  "לפחות 3 פעמים בשבוע פעילות שמחזקת שרירים ועצמות היא חלק מההמלצה לגיל הזה.",
  "הגוף לא יודע אם זה אימון או משחק. כל תנועה נספרת.",
  "חבר שמתאמן איתך גם יגיד לך כשאתה מוותר על עצמך. בחר חברים שדוחפים קדימה.",
  "לעזור לחבר להתחיל להתאמן מחזק גם את ההרגל שלך.",
  "בסוף כל שבוע, לשאול: מה עבד? מה לא? מה אני משנה בשבוע הבא?",
  "לחגוג הישגים קטנים: מתח ראשון, 2 ק״מ בלי עצירה, שבוע מלא. כל אחד מהם הוא צעד.",
  "גוף חזק עוזר גם בדברים רגילים: לסחוב, לעלות מדרגות, לשחק עם חברים בלי להתעייף.",
  "כושר טוב משפר שינה, ושינה טובה משפרת כושר. מעגל שמחזק את עצמו.",
  "אחרי כמה חודשים של אימונים, הימים בלי אימון מתחילים להרגיש חסרים. ככה יודעים שההרגל נבנה.",
  "סדר יום עמוס? 3 אימונים קצרים בשבוע עדיפים על תוכנית מושלמת שלא קורית.",
  "תירוץ \"אין לי זמן\" שווה בדיקה: כמה זמן מסך היה היום?",
  "לפני שמוותרים על אימון, שואלים: \"האם אני עייף באמת, או רק לא בא לי?\" אם רק לא בא לך, מתחילים בקטן.",
  "עייפות אמיתית, מחלה או כאב הם סיבה לוותר על אימון. \"לא בא לי\" הוא סיבה להתחיל בגרסה קצרה.",
  "התוכנית הכי טובה היא זו שתעשה בפועל במשך חודשים.",
  "סקוואט קפיצה עם נחיתה שקטה מלמד את הרגליים לספוג. נחיתה רועשת היא נחיתה קשה לברך.",
  "לקפוץ קדימה ולהחזיק את הנחיתה 2 שניות בלי לזוז בונה שליטה שמגינה על הברך והקרסול.",
  "עמידה על רגל אחת בזמן צחצוח שיניים: דקתיים ביום של שיווי משקל בלי להקדיש לזה זמן.",
  "מתיחת חזה בפתח דלת, 30 שניות, פותחת כתפיים שנסגרו מישיבה.",
  "מכרסם ציפורניים מהלחץ לפני משחק? נשימות איטיות עובדות טוב יותר.",
  "גשר עכוז לפני ריצה \"מעיר\" את הישבן, כדי שהוא יעבוד בריצה ולא רק הגב.",
  "בוהן כואבת בכדורגל אחרי בעיטה בקרקע? קרח קצר ומנוחה, ואם האצבע עקומה, בדיקה.",
  "אחרי נפילה על יד מושטת, כאב בשקע בבסיס האגודל צריך צילום גם אם זה נראה כמו נקע.",
  "שורש כף יד חלש מגביל שכיבות ומתחים. סיבובים עם בקבוק מים מחזקים אותו.",
  "טווח תנועה מלא בכתף לפני עבודה מעל הראש: אם אי אפשר להרים יד ישר למעלה בלי לקמר גב, עובדים על זה קודם.",
  "ריצה בירידה מעמיסה על הברכיים ועל הירך הקדמית. צעדים קצרים ורכים בירידות.",
  "ריצה במדרגות היא אימון כוח וסיבולת יחד. עולים מהר, יורדים לאט.",
  "אחרי ריצה, להרים רגליים על הקיר 5 דקות מרגיש טוב. זה לא קסם, אבל זה נעים ומרגיע.",
  "המפתח בפלאנק צד: קו ישר מהראש לרגליים. אגן שנופל לרצפה מוריד את כל התועלת.",
  "בתלייה על המוט, להחזיק כמה שיותר זמן: 30 שניות זה טוב, 60 שניות זו אחיזה חזקה.",
  "שעון מעורר רחוק מהמיטה מכריח לקום. קשה יותר לדחות את הבוקר ואת אימון הבוקר.",
  "להכין תיק אימון בערב לפני. בבוקר אין זמן להתלבט.",
  "אם יש לך 10 דקות: 3 סבבים של 10 שכיבות, 10 סקוואטים ו-30 שניות פלאנק. אימון שלם.",
  "השוואה לעצמך של לפני חודש היא המדד הכי הוגן. רושמים, ומסתכלים אחורה כשקשה."
];

const MILESTONES = [
  { n: 1, t: 'מתח ראשון אחרי ההפסקה' },
  { n: 3, t: 'חזרת לנקודת ההתחלה' },
  { n: 5, t: 'שליש מהדרך ל-15' },
  { n: 8, t: 'יותר מחצי הדרך ל-15' },
  { n: 10, t: 'דו-ספרתי' },
  { n: 12, t: 'כמעט שם' },
  { n: 15, t: 'חזרת לשיא שלך' },
  { n: 20, t: 'שיא חדש לגמרי' },
  { n: 25, t: 'רמה של מעטים' },
  { n: 30, t: 'היעד הגדול: 30' }
];

// Words people search an exercise by, beyond its name and tag: muscles, body parts, gear, everyday names.
const EX_WORDS = {
  fifarun: 'רגליים חימום כדורגל קבוצה פיפא',
  fifacut: 'רגליים חימום כדורגל ברך קרסול זריזות פיפא',
  copenhagen: 'רגליים מפשעה מקרבים ירך פנימית ספסל כדורגל אדוקטור',
  addsqueeze: 'רגליים מפשעה ירך פנימית כרית כדורגל אדוקטור',
  nordic: 'רגליים ירך אחורית המסטרינג כדורגל ספרינט',
  revnordic: 'רגליים ירך קדמית ארבע ראשי ברך',
  slrdl: 'ירך אחורית המסטרינג ישבן שיווי משקל דדליפט',
  slbridge: 'רגליים ישבן עכוז ירך אחורית אגן',
  hopstick: 'רגליים קפיצה ברך קרסול שיווי משקל כדורגל',
  stepdown: 'רגליים ברך מדרגה ארבע ראשי',
  wallsit: 'רגליים ברך ירך קדמית ארבע ראשי קיר',
  pogo: 'רגליים שוק קרסול אכילס קפיצה',
  soleus: 'רגליים שוק תאומים אכילס קרסול',
  heeldrop: 'רגליים שוק תאומים גיד אכילס מדרגה קרסול',
  tibraise: 'רגליים שוק קדמית שין ספלינט קרסול קיר',
  kneedrive: 'רגליים כופף ירך אגן שיווי משקל',
  neckiso: 'צוואר ראש נגיחה כדורגל',
  plank: 'בטן ליבה גב כתף סטטי',
  extender: 'רגליים ירך אחורית המסטרינג מתיחה',
  anklealpha: 'רגליים נקע קרסול תנועתיות',
  balance: 'רגליים שיווי משקל נקע קרסול יציבות',
  wpullup: 'גב ידיים יד קדמית ביספס מוט תיק משקל עליות',
  wdips: 'חזה ידיים יד אחורית טריצפס כתף תיק משקל',
  dips: 'חזה ידיים יד אחורית טריצפס כתף',
  broadjump: 'רגליים קפיצה כוח מתפרץ',
  bearcrawl: 'בטן ליבה כתף ידיים גיבוש צבא',
  ruck: 'רגליים גב תיק משקל הליכה גיבוש צבא',
  bridge: 'רגליים ישבן עכוז ירך אחורית גב תחתון',
  split: 'רגליים ירך קדמית ישבן לאנג מכרע',
  sideleg: 'רגליים ישבן ירך צדדית אגן',
  shortfoot: 'קשת פלטפוס רגל שטוחה',
  calf: 'רגליים שוק תאומים קרסול',
  negative: 'גב ידיים יד קדמית ביספס מוט עליות',
  pullup: 'גב ידיים יד קדמית ביספס מוט עליות',
  tablerow: 'גב ידיים יד קדמית ביספס שולחן מתח',
  scappull: 'גב שכמות כתף מוט יציבה',
  pushup: 'חזה ידיים יד אחורית טריצפס כתף שמיכה פושאפ',
  pushplus: 'חזה כתף שכמות יציבה פושאפ',
  pike: 'כתף ידיים יד אחורית טריצפס פושאפ',
  yraise: 'כתף שכמות גב עליון יציבה',
  extrot: 'כתף שרוול מסובב יציבה',
  birddog: 'גב ליבה ישבן יציבות',
  sideplank: 'בטן אלכסונים ליבה צד גב',
  curlup: 'בטן ליבה כפיפות בטן',
  catcamel: 'גב עמוד שדרה תנועתיות חימום',
  deadbug: 'בטן ליבה גב תחתון',
  wristprep: 'אמה פרק יד חימום',
  wristext: 'אמה מרפק טניס פרק יד בקבוק',
  carry: 'אחיזה אמה ליבה תיק משקל גיבוש',
  hipflex: 'רגליים ירך מתיחות אגן גמישות',
  squat: 'רגליים ירך קדמית ארבע ראשי ישבן ברך סקווט',
  march: 'רגליים ירך אגן',
  armcircle: 'כתף ידיים',
  hang: 'אחיזה גב כתף אמה מתח מוט',
  run: 'רגליים סיבולת לב ריאה קרדיו',
  walk: 'רגליים סיבולת לב ריאה קרדיו'
};
