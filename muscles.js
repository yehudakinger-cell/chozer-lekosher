// Which muscles each exercise works: [the main ones, the ones that help]. The keys are the painted areas of fig-muscle.js.
const MUS_NAME = {
  neck: 'שרירי הצוואר', serratus: 'המסור הקדמי', obliques: 'אלכסוני הבטן', abs: 'הבטן הישרה', chest: 'החזה', lowback: 'זוקפי הגב', lats: 'הרחב הגבי',
  rotator: 'השרוול המסובב', traps_low: 'הטרפז התחתון', traps_up: 'הטרפז העליון', triceps: 'היד האחורית', brachialis: 'הזרועי', biceps: 'היד הקדמית',
  delts_back: 'הכתף האחורית', delts_side: 'הכתף האמצעית', delts_front: 'הכתף הקדמית', forearm_in: 'כופפי האמה', forearm_out: 'פושטי האמה',
  hamstrings: 'הירך האחורית', glute_med: 'העכוז האמצעי', glutes: 'העכוז הגדול', adductors: 'מקרבי הירך', quads: 'הירך הקדמית', sartorius: 'כופפי הירך',
  calves: 'השוק האחורית', shin_out: 'צד השוק', shin: 'השוק הקדמית'
};
const EX_MUS = (t => Object.fromEntries(t.trim().split('\n').map(l => { const [k, a, b] = l.split('|').map(x => x.trim()); return [k, [a.split(' '), b ? b.split(' ') : []]]; })))(`
march | sartorius quads | abs calves
armcircle | delts_side delts_front | delts_back rotator
squat | quads glutes | hamstrings adductors lowback
hang | forearm_in lats | traps_low biceps
bridge | glutes hamstrings | lowback
split | quads glutes | hamstrings glute_med adductors
shortfoot | calves | shin
calf | calves | shin_out
balance | glute_med shin_out calves | shin
negative | lats biceps | brachialis forearm_in traps_low delts_back
pullup | lats biceps | brachialis forearm_in traps_low delts_back
pushup | chest triceps delts_front | serratus abs
yraise | traps_low delts_back | rotator lowback
deadbug | abs obliques | sartorius
hipflex | sartorius quads | glutes
pike | delts_front triceps | delts_side traps_up serratus
sideleg | glute_med | glutes obliques
run | calves quads hamstrings | glutes shin sartorius
walk | calves glutes | shin quads hamstrings
catcamel | lowback abs | traps_low
birddog | lowback glutes | abs delts_front hamstrings
sideplank | obliques glute_med | abs delts_side
curlup | abs | obliques
scappull | traps_low lats | forearm_in serratus
pushplus | serratus | chest triceps abs
extrot | rotator delts_back | traps_low
wristprep | forearm_in forearm_out |
wristext | forearm_out | forearm_in
tablerow | lats traps_low delts_back | biceps forearm_in
carry | forearm_in traps_up | obliques glute_med lowback
dips | triceps chest | delts_front
nordic | hamstrings | glutes calves lowback
broadjump | glutes quads | calves hamstrings
bearcrawl | delts_front abs quads | triceps serratus obliques
ruck | quads glutes traps_up | calves lowback
wpullup | lats biceps | brachialis forearm_in traps_low delts_back
wdips | triceps chest | delts_front
copenhagen | adductors | obliques abs
addsqueeze | adductors | abs
slrdl | hamstrings glutes | glute_med lowback
slbridge | glutes hamstrings | glute_med lowback
extender | hamstrings | quads
stepdown | quads glute_med | glutes calves
wallsit | quads | glutes adductors
hopstick | calves quads glute_med | glutes hamstrings
pogo | calves | shin_out quads
soleus | calves | shin_out
heeldrop | calves | shin_out
tibraise | shin | quads
anklealpha | shin shin_out calves |
kneedrive | sartorius glute_med | abs quads
revnordic | quads | abs sartorius
neckiso | neck traps_up |
plank | abs | obliques delts_front quads
fifarun | hamstrings quads calves | glutes sartorius
fifacut | glute_med quads adductors | calves hamstrings
`);
const MUS_STRETCH = { hipflex: 1, catcamel: 1 }; // here the muscle is stretched or loosened, not trained
