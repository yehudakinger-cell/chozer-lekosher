// ---------- injury catalog: ~1300 searchable options (body site x what happened), each with its own answer ----------
// Answers are composed from the site's notes (what it often is there) and the situation's notes (first aid, red flags, recovery).
// Common combinations get their own hand-written note (SPECIAL). Not a diagnosis.
// Sources: PEACE & LOVE (Dubois & Esculier 2020); Ottawa ankle/knee rules (Stiell 1992/1995); return to sport (Ardern 2016);
// teen apophysitis: Osgood-Schlatter, Sever (Frush & Lindenfeld 2009); bone stress injury (Warden 2014).

// k, name, area (PAIN_AREAS key), synonyms for search, what it often is, extra red flag (optional)
const SITES = [
  ['head', 'ראש', 'neck', 'ראש מכה בראש', 'מכה בראש יכולה להיות זעזוע מוח גם בלי איבוד הכרה.', 'כאב ראש שמחמיר, הקאות, בלבול, ישנוניות או טשטוש ראייה: מיון עכשיו.'],
  ['neckback', 'צוואר מאחור', 'neck', 'עורף צוואר תפוס', 'לרוב שריר תפוס (טרפז עליון) מתנוחה, שינה או עומס במתח.', 'כאב שיורד לזרוע עם נימול או חולשה: להיבדק.'],
  ['neckside', 'צד הצוואר', 'neck', 'צוואר צד סיבוב ראש', 'לרוב שריר תפוס. מגביל סיבוב ראש, עובר תוך ימים.', 'נימול או חולשה בזרוע: להיבדק.'],
  ['trap', 'טרפז (בין צוואר לכתף)', 'neck', 'טרפז כתף עליונה', 'שריר הטרפז העליון: עומס מתח, תיק כבד או ישיבה.', ''],
  ['lowtrap', 'בין השכמות / טרפז תחתון', 'upperback', 'שכמה שכמות טרפז תחתון גב עליון', 'שרירי השכמה (טרפז תחתון, מעוינים). אצלך היה כאב בעבר בטרפז התחתון: חיזוק Y-raise עוזר.', 'כאב בין השכמות עם קוצר נשימה או כאב בחזה: מיון.'],
  ['scapula', 'שכמה', 'upperback', 'שכמה כתף אחורית', 'שרירים סביב השכמה, לרוב מעומס משיכה.', ''],
  ['frontshoulder', 'כתף קדמית', 'shoulder', 'כתף קדמית שקע דיפים', 'לרוב גיד הדו-ראשי או קדמת הכתף: נפוץ בדיפים עמוקים ושכיבות סמיכה.', ''],
  ['topshoulder', 'כתף למעלה / AC', 'shoulder', 'עצם בריח מפרק AC כתף עליונה', 'מפרק AC (בין עצם הבריח לכתף). נפגע בנפילה על הכתף.', 'בליטה או מדרגה בראש הכתף אחרי נפילה: צילום.'],
  ['sideshoulder', 'כתף בצד', 'shoulder', 'כתף צד הרמת יד', 'לרוב גידי השרוול המסובב: כואב בהרמת היד לצד מעל הכתף.', ''],
  ['backshoulder', 'כתף אחורית', 'shoulder', 'כתף אחורית', 'שרירי השרוול המסובב האחוריים, מעומס משיכה.', ''],
  ['shoulderdeep', 'כתף בפנים / לא יציבה', 'shoulder', 'כתף יוצאת לא יציבה תזוזה פריקה', 'תחושה שהכתף "זזה" יכולה להיות חוסר יציבות.', 'הכתף יצאה ממקומה או נתקעה: מיון, לא מחזירים לבד.'],
  ['collarbone', 'עצם הבריח', 'shoulder', 'עצם הבריח בריח', 'עצם הבריח נשברת לרוב בנפילה על יד או כתף.', 'כאב נקודתי חזק על העצם אחרי נפילה: צילום.'],
  ['biceps', 'זרוע קדמית (דו-ראשי)', 'elbow', 'יד זרוע דו ראשי ביספס', 'שריר הדו-ראשי: עומס ממתח ומשיכות.', 'פופ ושריר שהתכווץ לכדור: להיבדק.'],
  ['triceps', 'זרוע אחורית (תלת-ראשי)', 'elbow', 'זרוע אחורית טריספס', 'התלת-ראשי: עומס מדיפים ושכיבות סמיכה.', ''],
  ['innerelbow', 'מרפק פנימי', 'elbow', 'מרפק פנימי גולפר', 'גידי כופפי שורש כף היד (מרפק גולף): נפוץ מתלייה ומתח.', 'נימול באצבע הקטנה: עצב האולנה, להיבדק.'],
  ['outerelbow', 'מרפק חיצוני', 'elbow', 'מרפק חיצוני טניס', 'גידי פושטי שורש כף היד (מרפק טניס): מאחיזה ממושכת.', ''],
  ['backelbow', 'מרפק מאחור', 'elbow', 'מרפק אחורי חוד', 'קצה המרפק: מכה או לחץ (בורסה), או גיד התלת-ראשי.', 'נפיחות חמה ואדומה בקצה המרפק: להיבדק.'],
  ['forearm', 'אמה', 'elbow', 'אמה יד תחתונה אחיזה', 'שרירי האחיזה: עומס מתלייה, מתח וחבל.', ''],
  ['wristthumb', 'שורש כף יד, צד האגודל', 'wrist', 'שורש כף יד אגודל רדיאלי', 'גידי האגודל. אחרי נפילה על יד פתוחה: עצם הסקפואיד.', 'כאב בגומה שבבסיס האגודל אחרי נפילה: צילום (סקפואיד נראה תקין בהתחלה).'],
  ['wristpinky', 'שורש כף יד, צד הזרת', 'wrist', 'שורש כף יד זרת אולנרי', 'רצועות וסחוס בצד הזרת (TFCC): נפוץ בעומס סיבובי.', ''],
  ['wristback', 'גב שורש כף היד', 'wrist', 'שורש כף יד מלמעלה גב', 'עומס כיפוף לאחור: שכיבות סמיכה, דיפים, הליכת דוב.', ''],
  ['palm', 'כף היד', 'wrist', 'כף יד יבלות', 'כף היד: יבלות או לחץ מהמוט.', ''],
  ['finger', 'אצבע', 'wrist', 'אצבע אצבעות', 'אצבעות: נקע מכדור, מכה או מעיכה.', 'אצבע עקומה או שלא מתיישרת: להיבדק.'],
  ['thumb', 'אגודל', 'wrist', 'אגודל', 'רצועת האגודל נפגעת בנפילה עם יד פתוחה.', 'אגודל רופף או חלש בצביטה: להיבדק.'],
  ['chestmid', 'מרכז החזה', 'chest', 'חזה מרכז עצם החזה', 'לפעמים סחוס הצלעות, אבל כאב חזה תמיד בודקים קודם.', 'כאב בחזה עם קוצר נשימה, סחרחורת, דפיקות לב או בזמן מאמץ: מיון עכשיו.'],
  ['pec', 'שריר החזה', 'chest', 'חזה שריר חזה פקס', 'שריר החזה הגדול: עומס דיפים ושכיבות סמיכה.', 'כאב בחזה עם קוצר נשימה או בזמן מאמץ: מיון.'],
  ['ribs', 'צלעות', 'chest', 'צלעות צלע צד', 'צלעות: מכה או נפילה. כאב בנשימה עמוקה ובשיעול.', 'קוצר נשימה אחרי מכה בצלעות: מיון.'],
  ['stitch', 'דקירה בצד בריצה', 'abs', 'דקירה צד בטן ריצה', 'דקירה בצד בריצה (ETAP) לא מסוכנת. האטה ונשיפות ארוכות עוזרות.', 'כאב בטן חזק שלא עובר במנוחה: להיבדק.'],
  ['abs', 'שרירי הבטן', 'abs', 'בטן שרירי בטן קוביות', 'שרירי הבטן: עומס או מתיחה.', 'כאב בטן עם חום או הקאות: רופא.'],
  ['oblique', 'צד הבטן', 'abs', 'אלכסוניים צד בטן מותן', 'שרירי הבטן האלכסוניים: סיבוב חזק או בעיטה.', ''],
  ['groin', 'מפשעה', 'abs', 'מפשעה מקרבים בסיס', 'מפשעה: לרוב מקרבי הירך מבעיטה, שינוי כיוון או ספרינט.', 'בליטה במפשעה או כאב באשך: רופא.'],
  ['lowbackmid', 'גב תחתון באמצע', 'lowback', 'גב תחתון מותן אמצע עמוד שדרה', 'רוב כאבי הגב התחתון הם שרירים ורצועות ועוברים תוך שבועות.', 'נימול באזור המפשעה, בעיה בשתן או בצואה, או חולשה ברגל: מיון.'],
  ['lowbackside', 'גב תחתון בצד', 'lowback', 'גב תחתון צד מותן', 'שרירי הגב בצד: עומס מהרמה או סיבוב.', 'כאב בצד הגב עם חום או שתן כואב: רופא (כליות).'],
  ['sciatic', 'מהגב לישבן / לרגל', 'lowback', 'סיאטיקה עצב ישבן רגל קורן', 'כאב שקורן מהגב לרגל: עצב מגורה, לרוב מדיסק. רוב המקרים משתפרים בשבועות.', 'חולשה ברגל, כף רגל "נופלת", או נימול באזור המפשעה: מיון.'],
  ['tailbone', 'עצם הזנב', 'lowback', 'עצם זנב עוקץ', 'עצם הזנב: לרוב נפילה על הישבן. כואב בישיבה, עובר לאט.', ''],
  ['spineteen', 'גב תחתון בהקשתה', 'lowback', 'גב הקשתה ספונדילוליזיס', 'כאב בגב התחתון בהקשתה לאחור אצל מתבגרים ספורטאים יכול להיות שבר מאמץ בחוליה (ספונדילוליזיס).', 'כאב שנמשך יותר מ-2-3 שבועות בהקשתה: להיבדק (נפוץ בגילך).'],
  ['glute', 'ישבן', 'hip', 'ישבן עכוז', 'שרירי הישבן: עומס ריצה, קפיצות או מכה.', ''],
  ['hipfront', 'קדמת הירך / כופף ירך', 'hip', 'כופף ירך מפשעה קדמית הרמת ברך', 'כופף הירך: ספרינט, בעיטה, ריצה בעלייה.', 'אצל מתבגרים: כאב חד אחרי ספרינט או בעיטה יכול להיות תלישת עצם קטנה. צולע? להיבדק.'],
  ['hipside', 'צד הירך (עצם בולטת)', 'hip', 'ירך צד טרוכנטר', 'הצד החיצוני של עצם הירך: גידי הישבן או בורסה.', ''],
  ['hipjoint', 'מפרק הירך', 'hip', 'מפרק ירך עמוק אגן', 'כאב עמוק במפרק הירך.', 'בגיל 10-16: כאב במפשעה או בברך עם צליעה יכול להיות SCFE (תזוזה בגדילה). להיבדק עוד השבוע.'],
  ['quad', 'ירך קדמית', 'hip', 'ירך קדמית ארבע ראשי קוואד', 'ארבע-ראשי: בעיטה, ספרינט או מכה ("ברך" בירך).', 'מכה חזקה עם נפיחות גדולה בירך: להיבדק.'],
  ['hamstring', 'ירך אחורית', 'hamstring', 'ירך אחורית המסטרינג', 'המסטרינג: נקרע לרוב בספרינט. Nordic מונע את זה.', 'פופ ושטף דם גדול מאחורי הירך: להיבדק.'],
  ['hamtop', 'ירך אחורית למעלה (ליד הישבן)', 'hamstring', 'ירך אחורית עליונה ישיבה', 'חיבור ההמסטרינג לאגן: כואב בישיבה ממושכת.', 'פופ עם שטף דם בישבן: להיבדק.'],
  ['adductor', 'ירך פנימית', 'hip', 'ירך פנימית מקרבים', 'מקרבי הירך: שינוי כיוון ובעיטות.', ''],
  ['itb', 'צד הירך החיצוני', 'hip', 'ITB צד ירך חיצוני רצועה', 'רצועת ה-ITB: כואב בצד הברך או הירך בריצות ארוכות.', ''],
  ['kneecap', 'פיקת הברך', 'knee', 'פיקה ברך קדמית', 'כאב סביב הפיקה (ברך רצים): כואב במדרגות, כריעה וישיבה ממושכת.', ''],
  ['belowkneecap', 'מתחת לפיקה', 'knee', 'מתחת פיקה גיד פיקה אוסגוד', 'גיד הפיקה. בגיל 10-15: אוסגוד-שלאטר (בליטה כואבת מתחת לברך) או סינדינג-לרסן. עובר עם סיום הגדילה.', ''],
  ['innerknee', 'ברך פנימית', 'knee', 'ברך פנימית צד פנימי', 'רצועה צולבת פנימית (MCL) או מניסקוס פנימי.', 'ברך שנתקעת או נותנת אחורה: להיבדק.'],
  ['outerknee', 'ברך חיצונית', 'knee', 'ברך חיצונית צד', 'ITB בריצה, או רצועה חיצונית במכה.', 'ברך שנתקעת או נותנת אחורה: להיבדק.'],
  ['backknee', 'מאחורי הברך', 'knee', 'מאחורי ברך שקע ברך', 'גידי ההמסטרינג או התאומים. לפעמים ציסטה.', 'שוק נפוחה, חמה ואדומה: מיון (קריש דם).'],
  ['kneedeep', 'בתוך הברך', 'knee', 'ברך פנים מניסקוס צולבת', 'בתוך הברך: מניסקוס או רצועה צולבת, בעיקר אחרי סיבוב.', 'פופ, נפיחות מהירה, או ברך שנותנת אחורה: להיבדק (צולבת).'],
  ['shininner', 'שוק פנימית', 'shin', 'שוק פנימית שין ספלינטס', 'שין ספלינטס (MTSS): כאב לאורך העצם בפנים מעומס ריצה.', 'כאב בנקודה אחת קטנה על העצם, שכואב גם בהליכה או בלילה: שבר מאמץ, להיבדק.'],
  ['shinfront', 'שוק קדמית', 'shin', 'שוק קדמית', 'שרירי קדמת השוק: ריצה בירידות ועלייה מהירה בנפח.', 'כאב בנקודה אחת על העצם הקדמית: שבר מאמץ בסיכון גבוה, להיבדק.'],
  ['shinouter', 'שוק חיצונית', 'shin', 'שוק חיצונית פיבולה', 'שרירי הפרונאוס או עצם הפיבולה.', 'שוק קשה ונפוחה שמחמירה במאמץ ומלווה בנימול: להיבדק.'],
  ['calf', 'שריר התאומים', 'calf', 'תאומים שוק אחורית שריר', 'שריר התאומים: נקרע לרוב בהאצה או בעלייה.', 'שוק נפוחה, חמה ואדומה בלי מכה: מיון (קריש דם).'],
  ['achilles', 'גיד אכילס', 'calf', 'אכילס גיד עקב', 'גיד אכילס: עומס ריצה וקפיצות. בוקר נוקשה טיפוסי.', 'פופ, תחושת "בעיטה" בעקב, ואי אפשר לעמוד על קצות האצבעות: מיון (קרע).'],
  ['heelback', 'עקב מאחור', 'calf', 'עקב אחורי סבר', 'מאחורי העקב. בגיל 8-15: סבר (גדילה בעקב) מריצה וקפיצות.', ''],
  ['heelbottom', 'עקב מלמטה', 'foot', 'עקב מלמטה פלנטר פשיאה דורבן', 'פלנטר פשיאה: כאב בצעדים הראשונים בבוקר. נפוץ עם פלטפוס.', ''],
  ['arch', 'קשת כף הרגל', 'foot', 'קשת כף רגל פלטפוס', 'קשת כף הרגל: עם פלטפוס יש יותר עומס. short foot מחזק.', ''],
  ['forefoot', 'כרית כף הרגל', 'foot', 'כרית מטטרסל כף רגל קדמית', 'עצמות המטטרסל: עומס ריצה.', 'כאב בנקודה על עצם בגב כף הרגל, שמחמיר בכל ריצה: שבר מאמץ, להיבדק.'],
  ['foottop', 'גב כף הרגל', 'foot', 'גב כף רגל', 'גידים בגב כף הרגל: לפעמים שרוכים הדוקים.', 'כאב נקודתי על עצם בגב כף הרגל: שבר מאמץ, להיבדק.'],
  ['footouter', 'צד חיצוני של כף הרגל', 'foot', 'כף רגל חיצונית מטטרסל חמישי', 'העצם החיצונית (מטטרסל 5): נפגעת בנקע.', 'כאב על בסיס העצם החיצונית אחרי נקע: צילום (כלל אוטווה).'],
  ['bigtoe', 'בוהן גדולה', 'foot', 'בוהן גדולה אצבע רגל', 'מפרק הבוהן הגדולה: כיפוף חזק בדחיפה ("בוהן דשא").', ''],
  ['toes', 'אצבעות הרגל', 'foot', 'אצבעות רגל ציפורן', 'אצבעות הרגל: מכה, נעל צרה, ציפורן.', 'אצבע עקומה אחרי מכה: להיבדק.'],
  ['ankleouter', 'קרסול חיצוני', 'ankle', 'קרסול חיצוני נקע', 'הרצועות החיצוניות: הנקע הנפוץ ביותר.', 'צילום אם אחד מאלה: אי אפשר לעשות 4 צעדים, או כאב בלחיצה על הקצה האחורי של העצם הבולטת בקרסול (בחוץ או בפנים), על בסיס העצם החיצונית של כף הרגל (מטטרסל 5), או על העצם הפנימית באמצע כף הרגל (נביקולר) (כלל אוטווה).'],
  ['ankleinner', 'קרסול פנימי', 'ankle', 'קרסול פנימי', 'הרצועה הפנימית או גיד הטיביאליס (עובד קשה עם פלטפוס).', 'צילום אם אחד מאלה: אי אפשר לעשות 4 צעדים, או כאב בלחיצה על הקצה האחורי של העצם הבולטת בקרסול (בחוץ או בפנים), על בסיס העצם החיצונית של כף הרגל (מטטרסל 5), או על העצם הפנימית באמצע כף הרגל (נביקולר) (כלל אוטווה).'],
  ['anklefront', 'קדמת הקרסול', 'ankle', 'קרסול קדמי', 'קדמת הקרסול: צביטה בכריעה עמוקה, או נקע גבוה.', 'כאב בין שתי עצמות השוק מעל הקרסול אחרי סיבוב: נקע גבוה, להיבדק.'],
  ['skin', 'עור (שלפוחית / שפשוף / חתך)', 'foot', 'עור שלפוחית שפשוף חתך יבלת', 'שכבת העור: שלפוחית, שפשוף, חתך או יבלת.', 'אדמומיות שמתפשטת, חום, מוגלה או פס אדום: רופא (זיהום).'],
];

// Situations. ap: which sites it applies to ('*' all, or a list of areas). type/when: mapped to the existing pain model.
// now: what to do now. tr: training. t: typical recovery [mild, moderate, severe]. red: extra red flags.
const MECH = [
  { k: 'sprain', n: 'נקע / סיבוב', s: 'נקע סובב התעקם', ap: ['ankle', 'knee', 'wrist', 'foot'], type: 'swell', acute: 1,
    now: 'קירור 10-15 דקות כמה פעמים ביום (מוריד כאב), תחבושת אלסטית, הרמה. לזוז בטווח שלא כואב כבר מהיום-יומיים.', tr: 'אחרי 2-3 ימים: תרגילי שיווי משקל על רגל אחת (מוריד נקע חוזר בכחצי). חזרה לריצה כשהולכים וקופצים על הרגל בלי כאב.', t: ['1-2 שבועות', '3-6 שבועות', '6-12 שבועות'] },
  { k: 'hit', n: 'מכה', s: 'מכה חבטה בעיטה קיבלתי', ap: '*', type: 'dull', acute: 1,
    now: 'קירור 10-15 דקות, לחץ קל, הרמה. שטף דם (כחול) רגיל.', tr: 'מתאמנים סביב האזור. בירך: מתיחה עדינה ללא כאב כבר מהיום הראשון מונעת התקשות.', t: ['כמה ימים', '1-3 שבועות', '3-6 שבועות'] },
  { k: 'fall', n: 'נפילה', s: 'נפלתי נפילה החלקה', ap: '*', type: 'dull', acute: 1,
    now: 'בודקים: אפשר להזיז ולהעמיס? אם כן, קירור ולחץ. אם יש כאב נקודתי חזק על עצם: צילום.', tr: 'האזור בחוץ עד שאפשר להעמיס בלי כאב.', t: ['כמה ימים', '2-4 שבועות', '6+ שבועות'], red: 'כאב נקודתי חזק על עצם, עיוות, או אי אפשר להעמיס: צילום היום.' },
  { k: 'pop', n: 'פופ / קרע פתאומי בשריר', s: 'פופ קרע נקרע משיכה פתאומית שריר תפס פתאום', ap: '*', type: 'sharp', acute: 1,
    now: 'עוצרים מיד. לא מותחים ולא מעסים חזק ב-2-3 ימים הראשונים. קירור, לחץ.', tr: 'אחרי כמה ימים: הפעלה עדינה בלי כאב, ומשם עומס עולה. מתיחה חזקה רק כשהכאב עבר.', t: ['1-2 שבועות', '3-6 שבועות', '6-12 שבועות'], red: 'פופ עם חולשה גדולה, שקע בשריר או שטף דם גדול: להיבדק.' },
  { k: 'overuse', n: 'כאב שהצטבר לאט', s: 'עומס יתר הצטבר לאט שבועות חוזר כרוני', ap: '*', type: 'dull',
    now: 'לא עוצרים הכל: מורידים את העומס שמעורר את הכאב בכ-30-50%. כאב עד 3 מתוך 10 בזמן אימון שעובר עד מחר זה בסדר.', tr: 'חיזוק הדרגתי של האזור. בגידים: תרגילים איטיים וכבדים עובדים יותר ממנוחה מוחלטת.', t: ['2-4 שבועות', '4-8 שבועות', '2-3 חודשים'] },
  { k: 'run', n: 'כואב בזמן ריצה', s: 'בריצה רץ ריצה', ap: ['hip', 'hamstring', 'knee', 'shin', 'calf', 'ankle', 'foot', 'lowback', 'abs'], type: 'dull',
    now: 'מורידים נפח ריצה בכ-30-50% ומאטים. אם הכאב מתחיל באמצע ריצה ומחמיר: עוצרים והולכים.', tr: 'אופניים או שחייה לשמור כושר. חזרה לריצה בהדרגה: ריצה-הליכה.', t: ['1-2 שבועות', '3-6 שבועות', '6-12 שבועות'] },
  { k: 'afterrun', n: 'כואב אחרי ריצה', s: 'אחרי ריצה למחרת', ap: ['hip', 'hamstring', 'knee', 'shin', 'calf', 'ankle', 'foot', 'lowback'], type: 'dull',
    now: 'מודדים: כאב שעובר תוך 24 שעות: העומס סביר. כאב שנשאר למחרת או מחמיר: מורידים נפח.', tr: 'לא שתי ריצות קשות ברצף. משטח רך יותר.', t: ['כמה ימים', '2-4 שבועות', '4-8 שבועות'] },
  { k: 'jump', n: 'כואב בקפיצה / נחיתה', s: 'קפיצה נחיתה ניתור', ap: ['hip', 'knee', 'shin', 'calf', 'ankle', 'foot', 'lowback'], type: 'sharp',
    now: 'עוצרים קפיצות. הליכה רגילה בסדר אם לא כואב.', tr: 'קפיצות חוזרות אחרונות: קודם כוח איטי, אחר כך קפיצות קטנות, ורק אז קפיצות מלאות.', t: ['1-2 שבועות', '3-6 שבועות', '6-12 שבועות'] },
  { k: 'stairs', n: 'כואב במדרגות / ירידות', s: 'מדרגות ירידה עלייה', ap: ['knee', 'hip', 'shin', 'calf', 'ankle'], type: 'dull',
    now: 'מורידים כריעות עמוקות וירידות. ישיבה ארוכה: מיישרים את הרגל מדי פעם.', tr: 'חיזוק ירך קדמית וישבן בטווח שלא כואב (גשר, סקוואט חלקי).', t: ['2-3 שבועות', '4-8 שבועות', '2-3 חודשים'] },
  { k: 'squat', n: 'כואב בכריעה / סקוואט', s: 'כריעה סקוואט כפיפה', ap: ['knee', 'hip', 'ankle', 'lowback'], type: 'dull',
    now: 'כורעים רק עד העומק שלא כואב.', tr: 'סקוואט חלקי, גשר, ובהדרגה מעמיקים.', t: ['1-2 שבועות', '3-6 שבועות', '6-10 שבועות'] },
  { k: 'pull', n: 'כואב במתח / משיכה', s: 'מתח משיכה תלייה', ap: ['shoulder', 'elbow', 'wrist', 'upperback', 'neck'], type: 'dull',
    now: 'עוצרים מתח ותלייה לכמה ימים. משיכות קלות (חתירה בשולחן) רק אם לא כואב.', tr: 'חוזרים דרך שליליות איטיות, אחיזה ניטרלית (כפות פנים מול פנים) כואבת פחות למרפק ולכתף.', t: ['1-2 שבועות', '3-6 שבועות', '6-12 שבועות'] },
  { k: 'push', n: 'כואב בשכיבות סמיכה / דיפים', s: 'שכיבות סמיכה דיפים דחיפה', ap: ['shoulder', 'elbow', 'wrist', 'chest'], type: 'dull',
    now: 'עוצרים דיפים קודם (הכי מעמיס). שכיבות סמיכה רק בטווח שלא כואב.', tr: 'דיפים חוזרים אחרונים ולא עמוקים: כתף לא יורדת מתחת למרפק.', t: ['1-2 שבועות', '3-6 שבועות', '6-12 שבועות'] },
  { k: 'overhead', n: 'כואב בהרמת יד מעל הראש', s: 'הרמת יד למעלה מעל הראש', ap: ['shoulder', 'neck', 'upperback'], type: 'dull',
    now: 'מורידים תנועות מעל הראש לכמה ימים. תנועה מתחת לגובה הכתף בסדר.', tr: 'חיזוק שרוול מסובב ושכמה (סיבוב חיצוני, Y-raise).', t: ['1-3 שבועות', '4-8 שבועות', '2-3 חודשים'] },
  { k: 'grip', n: 'כואב באחיזה', s: 'אחיזה תפיסה לחיצה', ap: ['elbow', 'wrist'], type: 'dull',
    now: 'מורידים תלייה ומשיכה לכמה ימים.', tr: 'חיזוק איטי של פושטי/כופפי שורש כף היד עם משקל קל.', t: ['2-4 שבועות', '6-12 שבועות', '3-6 חודשים'] },
  { k: 'lift', n: 'כואב אחרי הרמה / סחיבה', s: 'הרמה סחיבה תיק משקל הרמתי', ap: ['lowback', 'upperback', 'neck', 'shoulder', 'hip', 'abs'], type: 'dull',
    now: 'ממשיכים לזוז ולהלך: מנוחה במיטה מאריכה כאבי גב. בלי הרמות כבדות לכמה ימים.', tr: 'בלי מסע עם תיק עד שהכאב עבר. חזרה עם משקל נמוך.', t: ['כמה ימים', '1-3 שבועות', '4-6 שבועות'] },
  { k: 'morning', n: 'כואב בבוקר / צעדים ראשונים', s: 'בוקר קימה צעדים ראשונים נוקשות', ap: ['foot', 'calf', 'ankle', 'lowback', 'knee'], type: 'dull',
    now: 'לפני שקמים: מותחים את כף הרגל והשוק. אם הנוקשות עוברת תוך דקות, זה טיפוסי לגיד.', tr: 'חיזוק שוק איטי (עליות על קצות אצבעות), short foot.', t: ['2-4 שבועות', '6-12 שבועות', '3-6 חודשים'] },
  { k: 'night', n: 'כואב בלילה / במנוחה', s: 'לילה מנוחה מעיר שינה', ap: '*', type: 'dull', when: 'night',
    now: 'כאב שמעיר משינה או שלא נרגע במנוחה הוא לא כאב אימון רגיל.', tr: 'לא מתאמנים על האזור עד שמישהו בדק.', t: ['', '', ''], red: 'כאב לילי שמעיר, עם חום, ירידה במשקל או נפיחות: רופא השבוע.' },
  { k: 'swelling', n: 'נפיחות', s: 'נפיחות נפוח', ap: '*', type: 'swell', acute: 1,
    now: 'הרמה מעל הלב, לחץ קל (תחבושת אלסטית), קירור קצר.', tr: 'האזור בחוץ עד שהנפיחות יורדת.', t: ['כמה ימים', '1-3 שבועות', '4-8 שבועות'], red: 'נפיחות גדולה שהופיעה תוך שעתיים, או מפרק חם ואדום בלי מכה: להיבדק.' },
  { k: 'numb', n: 'נימול / עקצוץ', s: 'נימול עקצוץ הירדמות חשמל', ap: '*', type: 'numb', when: 'always',
    now: 'מחפשים תנוחה שמקלה. משחררים שרוכים או תיק הדוק.', tr: 'בלי עומס על האזור עד שנבדק.', t: ['', '', ''], red: 'נימול עם חולשה, או נימול שלא עובר: להיבדק.' },
  { k: 'click', n: 'נקישה / תפיסה / נתקע', s: 'נקישה קליק תפיסה נתקע ננעל', ap: ['knee', 'shoulder', 'ankle', 'hip', 'wrist', 'elbow', 'neck', 'lowback'], type: 'click',
    now: 'נקישה בלי כאב רגילה ולא מסוכנת. נקישה עם כאב או מפרק שננעל: להיבדק.', tr: 'מתאמנים בטווח שאין בו תפיסה.', t: ['2-4 שבועות', '4-8 שבועות', '2-3 חודשים'], red: 'מפרק שננעל ולא מתיישר, או נותן אחורה: להיבדק.' },
  { k: 'weak', n: 'חולשה / הגפה לא מחזיקה', s: 'חולשה לא מחזיק נותן אחורה', ap: '*', type: 'dull',
    now: 'חולשה פתאומית היא סימן שצריך בדיקה.', tr: 'לא מעמיסים עד שנבדק.', t: ['', '', ''], red: 'חולשה פתאומית או שהולכת וגדלה: להיבדק בהקדם.' },
  { k: 'stiff', n: 'תפוס / שרירים כואבים (DOMS)', s: 'תפוס שרירים כואבים אחרי אימון דומס', ap: '*', type: 'sore',
    now: 'כאב שרירים 24-72 שעות אחרי אימון חדש זה נורמלי. תנועה קלה עוזרת.', tr: 'אפשר להתאמן, בעומס קל יותר על האזור. אין צורך לעצור.', t: ['1-3 ימים', '3-5 ימים', 'שבוע'] },
  { k: 'cramp', n: 'התכווצות שריר', s: 'התכווצות קרמפ עווית', ap: ['calf', 'hamstring', 'hip', 'foot', 'abs'], type: 'sharp',
    now: 'מותחים בעדינות ומחזיקים. שתייה. עובר תוך דקות.', tr: 'ממשיכים כרגיל. חוזר הרבה? עייפות השריר היא הסיבה העיקרית: חיזוק.', t: ['דקות', 'יום', '2-3 ימים'] },
  { k: 'burn', n: 'שורף', s: 'שורף צריבה בוער', ap: '*', type: 'burn',
    now: 'שריפה יכולה להיות עצב מגורה או עור. בודקים שאין שפשוף.', tr: 'מורידים עומס עד שזה נרגע.', t: ['כמה ימים', '1-3 שבועות', '3-6 שבועות'] },
  { k: 'blister', n: 'שלפוחית / שפשוף', s: 'שלפוחית שפשוף יבלת בועה', ap: ['foot', 'wrist', 'ankle', 'calf', 'hip', 'lowback', 'shoulder'], type: 'burn', skinOnly: 1,
    now: 'לא מפוצצים שלפוחית שלמה. מכסים בפלסטר. שלפוחית גדולה שכואבת: מנקזים בצד עם מחט מעוקרת ומשאירים את העור.', tr: 'גרביים יבשות, נעל במידה, מגנזיה/כפפות למוט.', t: ['3-5 ימים', 'שבוע', '2 שבועות'] },
  { k: 'other', n: 'משהו אחר', s: 'אחר לא יודע כללי כאב', ap: '*', type: 'dull',
    now: 'מורידים את מה שמעורר את הכאב. כאב עד 3 מתוך 10 שעובר עד מחר זה בסדר.', tr: 'מתאמנים סביב האזור.', t: ['כמה ימים', '2-4 שבועות', '4-8 שבועות'] },
];

// Hand-written notes for common combinations (site|mech).
const SPECIAL = {
  'ankleouter|sprain': 'נקע קרסול חיצוני: הפציעה הכי נפוצה בספורט. רוב הנקעים מחלימים בלי ניתוח. תרגילי שיווי משקל ב-6 השבועות שאחרי מורידים נקע חוזר.',
  'kneedeep|sprain': 'סיבוב של הברך עם פופ ונפיחות תוך שעות: חשד לקרע ברצועה הצולבת. להיבדק אצל רופא אורתופד.',
  'innerknee|sprain': 'סיבוב עם מכה מבחוץ פוגע ברצועה הפנימית (MCL). רוב קרעי ה-MCL מחלימים בלי ניתוח תוך 2-8 שבועות.',
  'hamstring|pop': 'קרע המסטרינג בספרינט: נפוץ מאוד. חוזרים לספרינט רק כשאין כאב במתיחה ובכוח מלא. אחרי החזרה: Nordic מוריד קרע חוזר בכחצי.',
  'calf|pop': 'קרע בשריר התאומים ("טניס לג"): הרגשה של מכה מאחור. הליכה עם עקב מוגבה בהתחלה עוזרת.',
  'achilles|pop': 'פופ בגיד אכילס עם קושי לעמוד על קצות האצבעות: חשד לקרע גיד. מיון היום.',
  'shininner|run': 'שין ספלינטס: כאב מפוזר לאורך 5 ס"מ ויותר בצד הפנימי. מורידים נפח, עולים בהדרגה, וחיזוק שוק. כאב נקודתי במקום מפוזר: חשד לשבר מאמץ.',
  'shininner|overuse': 'שין ספלינטס מעומס: נפוץ אחרי עלייה מהירה בנפח ריצה. הכלל: לא להעלות נפח שבועי יותר מכ-10%.',
  'belowkneecap|jump': 'בגילך: אוסגוד-שלאטר. הבליטה מתחת לברך כואבת בקפיצות וכריעות. לא מזיק לטווח ארוך, עובר בסוף הגדילה. מורידים קפיצות, שומרים על כוח.',
  'belowkneecap|run': 'בגילך: אוסגוד-שלאטר או סינדינג-לרסן. מורידים ספרינטים וקפיצות כשכואב, לא חייבים לעצור הכל.',
  'heelback|run': 'בגילך: סבר (גדילה בעקב). כואב בריצה ובקפיצות, עובר עם סיום הגדילה. מורידים נפח, מדרס/רפידת עקב עוזרת.',
  'heelbottom|morning': 'פלנטר פשיאה טיפוסית: כאב בצעדים הראשונים בבוקר. מתיחת שוק וכף רגל לפני קימה, חיזוק כף רגל. עובר לאט (חודשים).',
  'achilles|morning': 'גיד אכילס עם נוקשות בוקר: טנדינופתיה. עליות איטיות על קצות האצבעות (3x15, יום-יום) הן הטיפול המחקרי הכי מבוסס.',
  'kneecap|stairs': 'כאב סביב הפיקה במדרגות: תסמונת פטלופמורלית. חיזוק ירך קדמית וישבן הוא הטיפול הכי מבוסס. לרוב משתפר תוך 6-12 שבועות.',
  'itb|run': 'ITB: כאב בצד הברך אחרי כמה ק"מ. מורידים נפח, ריצה בירידות אחרונה. חיזוק ישבן צידי.',
  'innerelbow|pull': 'מרפק פנימי במתח: גידי הכופפים. אחיזה ניטרלית או אחיזת פנים כואבת פחות. חוזרים לאט, גידים מחלימים בשבועות-חודשים.',
  'outerelbow|grip': 'מרפק טניס: גידי הפושטים. חיזוק איטי של שורש כף היד עם משקל קל הוא הטיפול. מנוחה מוחלטת לבד לא מספיקה.',
  'frontshoulder|push': 'קדמת הכתף בדיפים: בדיפים עמוקים הכתף נמתחת קדימה. מקצרים טווח: הכתף לא יורדת מתחת למרפק.',
  'sideshoulder|overhead': 'כאב בצד הכתף בהרמה: גידי השרוול המסובב. חיזוק סיבוב חיצוני ושכמה, ובינתיים פחות עבודה מעל הראש.',
  'lowbackmid|lift': 'גב תחתון אחרי הרמה: לרוב שרירי ועובר תוך ימים-שבועות. להמשיך ללכת ולזוז זה הטיפול הכי טוב. מנוחה במיטה מאריכה.',
  'spineteen|overuse': 'כאב גב בהקשתה אצל מתבגר שמתאמן: לבדוק ספונדילוליזיס (שבר מאמץ בחוליה) אם זה נמשך יותר מ-2-3 שבועות.',
  'lowtrap|pull': 'בין השכמות אחרי מתח: היה לך כאב בטרפז התחתון בעבר. Y-raise ומשיכות שכמה מחזקים, ופחות חזרות עד כשל.',
  'footouter|sprain': 'נקע עם כאב בבסיס העצם החיצונית של כף הרגל: כלל אוטווה אומר צילום. שבר שם נפוץ.',
  'wristthumb|fall': 'נפילה על יד פתוחה עם כאב בצד האגודל: חשד לשבר סקפואיד, שלא תמיד רואים בצילום הראשון. לא מתעלמים.',
  'collarbone|fall': 'נפילה על הכתף עם כאב על עצם הבריח: חשד לשבר. צילום.',
  'ribs|hit': 'מכה בצלעות: כאב בנשימה עמוקה עד 3-6 שבועות. חשוב לנשום עמוק כמה פעמים בשעה למרות הכאב.',
  'head|hit': 'מכה בראש: כל חשד לזעזוע מוח: אין ספורט היום. חזרה הדרגתית רק אחרי שאין תסמינים, ובאישור רופא בגילך.',
  'head|fall': 'נפילה עם מכה בראש: כל חשד לזעזוע מוח: אין ספורט היום. חזרה הדרגתית רק אחרי שאין תסמינים, ובאישור רופא בגילך.',
  'quad|hit': 'מכה בירך הקדמית ("ברך"): במשך 24 השעות הראשונות מחזיקים את הברך כפופה (מוריד דימום). לא מעסים חזק.',
  'groin|overuse': 'כאב מפשעה מצטבר: נפוץ בכדורגל. חיזוק מקרבים (קופנהגן) מוריד פציעות מפשעה.',
  'arch|overuse': 'קשת כף רגל עם פלטפוס: חיזוק short foot ושוק. נעל תומכת. פלטפוס לבד לא אוסר ריצה.',
  'stitch|run': 'דקירה בצד: לא מסוכן. מאטים, נושפים ארוך ולוחצים על המקום. לא אוכלים הרבה שעה-שעתיים לפני ריצה.',
  'sciatic|lift': 'כאב קורן לרגל אחרי הרמה: לרוב דיסק מגרה עצב. רוב המקרים משתפרים תוך 6 שבועות עם תנועה. חולשה או נימול במפשעה: מיון.',
  'hipjoint|run': 'כאב במפרק הירך בריצה אצל מתבגר: אם יש צליעה או כאב גם בברך, לבדוק SCFE. לא לחכות.',
  'forefoot|run': 'כאב בכרית כף הרגל בריצה: אם הכאב בנקודה על עצם ומחמיר בכל ריצה, זה שבר מאמץ עד שהוכח אחרת.',
};

// "Pop / sudden muscle tear" and muscle soreness only where there is a muscle (not on an ankle bone or a finger).
const MUSCLE_SITES = ['neckback', 'neckside', 'trap', 'lowtrap', 'scapula', 'backshoulder', 'frontshoulder', 'biceps', 'triceps', 'forearm', 'pec', 'abs', 'oblique', 'groin', 'lowbackmid', 'lowbackside', 'glute', 'hipfront', 'quad', 'hamstring', 'hamtop', 'adductor', 'itb', 'shinfront', 'shinouter', 'calf', 'achilles', 'arch'];
// Build every option once.
const INJ = [];
SITES.forEach(([k, n, ar, syn, c, red]) => MECH.forEach(m => {
  if (m.skinOnly ? k !== 'skin' && !['palm', 'heelbottom', 'forefoot', 'bigtoe', 'toes', 'heelback'].includes(k) : k === 'skin' && m.k !== 'hit' && m.k !== 'other') return;
  if (m.ap !== '*' && !m.ap.includes(ar)) return;
  if (k === 'head' && !['hit', 'fall', 'other'].includes(m.k)) return;
  if (['pop', 'stiff', 'cramp'].includes(m.k) && !MUSCLE_SITES.includes(k)) return;
  if (k === 'stitch' && !['run', 'other'].includes(m.k)) return;
  INJ.push({ id: k + '|' + m.k, site: k, mech: m.k, n: `${n}: ${m.n}`, area: ar, q: injNorm(`${n} ${syn} ${m.n} ${m.s} ${area(ar).n}`) });
}));
function injNorm(s) { return (s || '').toLowerCase().replace(/[ךםןףץ]/g, c => ({ 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' })[c]).replace(/[^א-תa-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function injSearch(q) {
  const t = injNorm(q).split(' ').filter(Boolean);
  if (!t.length) return [];
  const sc = o => t.reduce((s, w) => s + (injNorm(o.n).includes(w) ? 2 : 0) + (injNorm(siteOf(o.site)[1]).includes(w) ? 3 : 0), 0);
  return INJ.filter(o => t.every(w => o.q.includes(w))).map(o => [sc(o), o]).sort((a, b) => b[0] - a[0]).slice(0, 40).map(x => x[1]);
}
const INJ_COMMON = ['ankleouter|sprain', 'kneecap|stairs', 'shininner|run', 'lowbackmid|lift', 'frontshoulder|push', 'innerelbow|pull', 'hamstring|pop', 'calf|stiff', 'heelbottom|morning', 'lowtrap|pull', 'belowkneecap|jump', 'achilles|overuse'];
const injById = id => INJ.find(o => o.id === id);
const siteOf = k => SITES.find(s => s[0] === k);
const mechOf = k => MECH.find(m => m.k === k);

// The answer for one option at one severity.
function injAnswerHtml(o, sev) {
  const s = siteOf(o.site), m = mechOf(o.mech), a = area(o.area);
  const sp = SPECIAL[o.id];
  const reds = [m.red, s[5]].filter(Boolean);
  const teen = typeof age === 'function' && age() != null && age() < 18;
  const t = m.t[sev - 1];
  const exN = a.ex.filter(e => EX[e]).map(e => EX[e].name);
  return `<h2>${esc(o.n)}</h2>
    ${reds.length ? `<div class="banner">${reds.map(esc).join('<br>')}</div>` : ''}
    <h3 class="mt">מה זה יכול להיות</h3><p>${esc(sp || s[4])}</p>
    <h3 class="mt">מה עושים עכשיו</h3><p>${esc(m.now)}${m.acute && sev >= 2 ? ' ב-2-3 הימים הראשונים: מגינים, מרימים ולוחצים, ובלי משככי דלקת אם אפשר (על תרופות מחליטים עם רופא או הורה).' : ''}</p>
    <h3 class="mt">באימונים</h3><p>${esc(m.tr)}</p>
    ${m.k !== 'stiff' && m.k !== 'cramp' && m.k !== 'blister' && exN.length ? `<p class="small">יוצאים או מוחלפים עד שתסמן "החלמתי": ${esc(exN.slice(0, 8).join(', '))}${exN.length > 8 ? ' ועוד' : ''}.</p>` : ''}
    ${t ? `<h3 class="mt">כמה זמן בערך</h3><p>${esc(t)} (בחומרה ${PAIN_SEV[sev - 1].n}). לכל אחד זה שונה.</p>` : ''}
    <h3 class="mt">מתי לרופא או לפיזיותרפיסט</h3><p>${sev === 3 ? 'כאב חזק: כדאי להיבדק בימים הקרובים. ' : ''}אם אין שיפור תוך שבועיים, אם זה מחמיר, או אם זה חוזר שוב ושוב.${teen ? ' בגילך העצמות עוד גדלות: כאב על עצם או ליד מפרק אחרי מכה בודקים מהר יותר.' : ''}</p>
    <p class="small muted">זו לא אבחנה. התשובה מורכבת ממה שנפוץ באזור הזה ובמצב הזה.</p>`;
}

// Picker: search -> pick -> severity -> tailored answer -> save. Replaces the chip grid from coach.js.
function painPicker(pre, onDone, onCancel) {
  let q = pre && pre.area ? area(pre.area).n.split(' ')[0] : '', pick = null, sev = (pre && pre.sev) || 1, side = null;
  const cancel = () => { closeModal(); if (onCancel) onCancel(); };
  // v3.90: the place reads first (bold), what happened second (muted)
  const item = o => { const k = o.n.indexOf(": "); return `<button class="injopt" data-id="${o.id}">${k > 0 ? `<b>${esc(o.n.slice(0, k))}</b><span>${esc(o.n.slice(k + 2))}</span>` : esc(o.n)}</button>`; };
  // v4.03: a search that hits several places shows the places first; tapping one shows only what can happen there
  let place = null;
  const ORDER = ['sprain', 'hit', 'fall', 'pop', 'swelling', 'overuse', 'run', 'afterrun', 'jump', 'stairs', 'squat'];
  const rank = o => { const i = ORDER.indexOf(o.mech); return i < 0 ? 99 : i; };
  const list = () => {
    if (place) return `<button class="btn small ghost" id="pPlace">‹ כל המקומות</button><div class="small muted mt">מה קרה ב${esc(siteOf(place)[1])}?</div>` + INJ.filter(o => o.site === place).sort((a, b) => rank(a) - rank(b)).map(o => `<button class="injopt" data-id="${o.id}">${esc(mechOf(o.mech).n)}</button>`).join('');
    const r = q ? injSearch(q) : INJ_COMMON.map(injById).filter(Boolean);
    if (!r.length) return '<p class="small">לא נמצא. נסה מילה אחרת, למשל "ברך", "קרסול", "מתח", "ריצה", או "אחר".</p>';
    const sites = [...new Set(r.map(o => o.site))];
    if (q && sites.length > 1 && r.length > 6) return '<div class="small muted">איפה בדיוק?</div>' + sites.map(k => `<button class="injopt" data-site="${k}"><b>${esc(siteOf(k)[1])}</b></button>`).join('');
    return (q ? '' : '<div class="small muted">נפוצים:</div>') + r.sort((a, b) => rank(a) - rank(b)).map(item).join('');
  };
  // Update the open sheet in place (no new sheet, no slide-in replay): on phones a rebuilt sheet mid-keyboard-close could swallow taps.
  const sheet = (html, mount) => {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const wrap = m => { try { mount(m); } catch (e) { toast("שגיאה: " + e.message, 6000); } };
    if (modalEl && modalEl.firstChild) { modalEl.firstChild.innerHTML = html; modalEl.firstChild.scrollTop = 0; wrap(modalEl); } else modal(html, wrap);
  };
  const search = () => sheet(`<h2>מה קרה?</h2>
    <input id="injQ" class="inp" type="search" placeholder="חיפוש: ברך, נקע, מתח, עקב..." value="${esc(q)}" autocomplete="off">
    <div class="small muted mt">${INJ.length} אפשרויות. כתוב איפה כואב, מה קרה, או את שניהם.</div>
    <div id="injList" class="injlist">${list()}</div>
    <button class="btn ghost mt" id="pNo">ביטול</button>`, m => {
    const inp = $('#injQ', m), box = $('#injList', m);
    const redraw = () => { box.innerHTML = list(); box.scrollTop = 0; bind(); };
    const bind = () => {
      $$('.injopt', box).forEach(b => b.onclick = () => { if (b.dataset.site) { place = b.dataset.site; redraw(); return; } pick = injById(b.dataset.id); detail(); });
      const back = $('#pPlace', box); if (back) back.onclick = () => { place = null; redraw(); };
    };
    inp.oninput = () => { q = inp.value; place = null; redraw(); };
    bind(); $('#pNo', m).onclick = cancel;
  });
  const detail = () => sheet(`<button class="btn small ghost" id="pBack">חזרה לחיפוש</button>
    <h2 class="mt">${esc(pick.n)}</h2>
    <h3 class="mt">כמה חזק?</h3><div class="cio wrapit">${PAIN_SEV.map(o => `<button class="chip ${sev === o.k ? 'on' : ''}" data-sev="${o.k}">${o.n}</button>`).join('')}</div>
    ${PAIRED.includes(pick.area) ? `<h3 class="mt">איזה צד?</h3><div class="cio wrapit">${[['R', 'ימין'], ['L', 'שמאל'], ['B', 'שניהם']].map(([k, n]) => `<button class="chip ${side === k ? 'on' : ''}" data-side="${k}">${n}</button>`).join('')}</div>` : ''}
    <div class="mt notitle">${injAnswerHtml(pick, sev)}</div>
    <button class="btn primary mt" id="pOk">שמור והתאם את האימונים</button><button class="btn ghost" id="pNo">ביטול</button>`, m => {
    $$('[data-sev]', m).forEach(b => b.onclick = () => { sev = +b.dataset.sev; detail(); });
    $$('[data-side]', m).forEach(b => b.onclick = () => { side = b.dataset.side; detail(); });
    $('#pBack', m).onclick = search; $('#pNo', m).onclick = cancel;
    $('#pOk', m).onclick = () => {
      const mm = mechOf(pick.mech);
      const p = { area: pick.area, type: mm.type, sev, when: mm.when || (sev === 3 ? 'always' : 'move'), site: pick.site, mech: pick.mech, label: pick.n + (side === 'R' ? ' (ימין)' : side === 'L' ? ' (שמאל)' : ''), side, d: today() };
      closeModal(); onDone(p);
    };
  });
  search();
}



// Acute leg injury in its first week: walking yes, running no.
const FRESH_MECH = ['sprain', 'pop', 'fall', 'swelling'];
const UNI_LEG = ['calf', 'sideleg', 'slrdl', 'slbridge', 'stepdown', 'hopstick', 'heeldrop', 'kneedrive', 'extender']; // not split squat: the back foot still loads the injured side
const PAIRED = ['shoulder', 'elbow', 'wrist', 'hip', 'hamstring', 'knee', 'shin', 'calf', 'ankle', 'foot'];
// Point pain on a bone from running load: possible bone stress injury (Warden 2014). No running until checked, whatever the severity.
const BONE_SITES = ['shininner', 'shinfront', 'forefoot', 'foottop'];
const BONE_MECH = ['overuse', 'run', 'afterrun', 'jump'];
function boneRisk(p) { return BONE_SITES.includes(p.site) && (!p.mech || BONE_MECH.includes(p.mech)); }
// One-arm versions exist for these, so a one-sided arm injury keeps them for the healthy arm.
const UNI_ARM = ['carry', 'extrot', 'wristext', 'yraise', 'armcircle', 'sideplank'];
function freshInj(p) { return FRESH_MECH.includes(p.mech) && p.d && daysAgo(p.d) < 7; }
// Red flags. Swelling from a known sprain or knock is expected for weeks: after day 3 it no longer stops the whole day.
function painRed(p) {
  if (p.site === 'head' || p.mech === 'weak') return true;
  const known = ['sprain', 'hit', 'fall', 'swelling', 'pop'].includes(p.mech) && p.d && daysAgo(p.d) > 3;
  return area(p.area).red || p.when === 'night' || (!(known && p.type === 'swell') && !!(PAIN_TYPES.find(t => t.k === p.type) || {}).red);
}
const NOT_INJURY = p => ['stiff', 'cramp', 'blister'].includes(p.mech) || p.site === 'stitch';

// One active injury per injury: reporting the same one again (same name and side, or same area and kind
// for old entries without a name) updates it instead of adding a second copy. The newest report says
// how it feels now, so its severity wins; the start date stays the earliest one.
const injKey = x => x.label || x.area + '|' + x.type;
function addInjury(p, d) {
  const same = activeInjuries().find(x => injKey(x) === injKey(p));
  if (!same) { const x = Object.assign({ id: Date.now(), healed: null }, p, { d }); delete x.stage; rehabInit(x); injuries().push(x); return false; }
  const prev = rehabStage(same), was = seriousInjury(same);
  Object.assign(same, p, { id: same.id, healed: null, d: same.d < d ? same.d : d, stage: prev, stageAt: same.stageAt, checked: d });
  rehabInit(same, prev);
  if (!was && seriousInjury(same)) { same.acuteOk = null; same.morn = null; } // a new strong injury in the same place: stage 0 again
  return true;
}
// Copies saved before this fix are merged into one, on launch. Returns true when something changed.
function mergeSameInjuries() {
  const list = injuries(), seen = {};
  let changed = false;
  for (let i = 0; i < list.length; i++) {
    const x = list[i];
    if (x.healed) continue;
    const f = seen[injKey(x)];
    if (!f) { seen[injKey(x)] = x; continue; }
    Object.assign(f, x, { id: f.id, d: f.d < x.d ? f.d : x.d });
    list.splice(i--, 1); changed = true;
  }
  return changed;
}

// The answer was already shown in the picker, so these no longer repeat the first-aid screen.
function reportInjury() {
  painPicker({}, p => {
    const again = !NOT_INJURY(p) && addInjury(p, today());
    C().pains.push(Object.assign({}, p, { d: today(), ex: null }));
    // v3.59: today's check-in may already be saved; the new injury joins it so today's run and workout see it
    const t = C().checkins.find(x => x.d === today());
    if (t && !NOT_INJURY(p)) { t.pains = (t.pains || []).filter(x => injKey(x) !== injKey(p)).concat([Object.assign({}, p)]); if (t.body !== 'sick') t.body = 'pain'; }
    save();
    toast(NOT_INJURY(p) ? 'נשמר. זה לא נרשם כפציעה.' : again ? 'הפציעה הזו כבר רשומה. עדכנתי אותה לפי מה שסימנת עכשיו.' : 'נשמר. האימונים מותאמים עד שתסמן "החלמתי".', 3200); syncReminder(); render();
  });
}
function painNow(it) {
  painPicker({}, p => {
    if (!W || !W.steps[W.i]) return;
    recordPain(p, it.ex);
    save();
    const blocked = new Set(area(p.area).ex.concat([it.ex]));
    const cur = W.steps[W.i].ii;
    W.skipped[it.ex] = true;
    W.steps = W.steps.filter((s, idx) => idx < W.i || !(blocked.has(s.it.ex) || s.ii === cur));
    W.cut = W.steps.map(stepKey); // survives the app being closed
    W.hist = [];
    stopTimer(); persistActive();
    const next = finishStep(() => { if (!W) return; if (W.i >= W.steps.length) finishWorkout(false); else renderStep(); }); // also when the sheet is closed with a swipe or Back
    modal(`<h2>עוצרים את התרגיל</h2><p>יצאו מהאימון של היום התרגילים שמעמיסים על ${esc(area(p.area).n)}.</p><button class="btn primary mt" id="pnOk">ממשיכים</button>`, m => { $('#pnOk', m).onclick = () => { closeModal(); next(); }; });
  });
}
