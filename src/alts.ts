import type { Equip } from './types';
import type { Muscle } from './muscles';

/** Equipment a gym can have. The photo scan may only answer with these keys. */
export const GEAR = {
  barbell: 'Barbell + plates', rack: 'Squat rack', bench: 'Flat bench', incline: 'Adjustable bench', dumbbells: 'Dumbbells', kettlebells: 'Kettlebells',
  smith: 'Smith machine', cables: 'Cable machine', pulldown: 'Lat pulldown', rowm: 'Row machine', pullup: 'Pull-up bar', dipbars: 'Dip bars',
  chair: 'Leg raise chair', chestm: 'Chest press machine', pecdeck: 'Pec deck / rear delt', shoulderm: 'Shoulder press machine', latm: 'Lateral raise machine',
  curlm: 'Biceps curl machine', trim: 'Triceps machine', legpress: 'Leg press', hack: 'Hack squat', legext: 'Leg extension', legcurl: 'Leg curl',
  hipm: 'Hip thrust machine', calfm: 'Calf raise machine', backext: 'Back extension', abm: 'Ab crunch machine', bands: 'Resistance bands', box: 'Plyo box', medball: 'Medicine ball',
} as const;
export type Gear = keyof typeof GEAR;
export const GEAR_KEYS = Object.keys(GEAR) as Gear[];

export interface Alt {
  name: string; equip: Equip; /** Any one of these sets of gear is enough; 'a+b' needs both, '' needs nothing. */ needs: string[];
  /** Used instead of a heavier (lower-rep) range. */ reps?: [number, number];
  perSide?: boolean; note: string; p: Muscle[]; s?: Muscle[];
  /** Same movement and same kind of weight as the home lift, so it starts from your home numbers. */ same?: boolean;
}
const SUB: [number, number] = [8, 12], BW: [number, number] = [10, 25];
const DB = ['dumbbells'], DBKB = ['dumbbells', 'kettlebells'], DBB = ['dumbbells+bench', 'dumbbells+incline'], SMB = ['smith+bench', 'smith+incline'];

/** Keys are saved in workout history: never rename or remove one. */
export const ALTS: Record<string, Alt> = {
  // chest
  dbbench: { name: 'DB bench press', equip: 'gymdb', needs: DBB, reps: SUB, note: 'Weight is per dumbbell. Deep stretch, press up and slightly in.', p: ['Chest'], s: ['Triceps', 'Front delts'] },
  smithbench: { name: 'Smith bench press', equip: 'machine', needs: SMB, reps: SUB, note: 'Bar to mid-chest. Set the safety stops.', p: ['Chest'], s: ['Triceps', 'Front delts'] },
  chestpress: { name: 'Machine chest press', equip: 'machine', needs: ['chestm'], reps: SUB, note: 'Handles level with mid-chest, shoulder blades back.', p: ['Chest'], s: ['Triceps', 'Front delts'] },
  dbfloor: { name: 'DB floor press', equip: 'gymdb', needs: DB, reps: SUB, note: 'Weight is per dumbbell. Pause with elbows on the floor.', p: ['Chest', 'Triceps'], s: ['Front delts'] },
  inclinedb: { name: 'Incline DB press', equip: 'gymdb', needs: ['dumbbells+incline'], reps: SUB, note: 'Weight is per dumbbell. Bench at about 30°.', p: ['Chest'], s: ['Front delts', 'Triceps'] },
  cablefly: { name: 'Cable fly', equip: 'cable', needs: ['cables'], reps: [10, 15], note: 'Weight is per side. Slight elbow bend, hug wide, big stretch.', p: ['Chest'] },
  pecdeck: { name: 'Pec deck fly', equip: 'machine', needs: ['pecdeck'], reps: [10, 15], note: 'Controlled stretch, squeeze for a second.', p: ['Chest'] },
  dbfly: { name: 'DB fly', equip: 'gymdb', needs: DBB, reps: [10, 15], note: 'Weight is per dumbbell. Go light, slight elbow bend.', p: ['Chest'] },
  pushup: { name: 'Push-up', equip: 'bodyweight', needs: [''], reps: BW, note: 'Hands just wider than shoulders. Feet up on a chair to make it harder.', p: ['Chest'], s: ['Triceps', 'Front delts'] },
  // shoulders
  dbohp: { name: 'DB shoulder press', equip: 'gymdb', needs: DB, reps: SUB, note: 'Weight is per dumbbell. Ribs down, don\'t lean back.', p: ['Front delts'], s: ['Triceps', 'Side delts'] },
  dbpress: { name: 'Standing DB shoulder press', equip: 'gymdb', needs: DB, note: 'Weight is per dumbbell. Take sets close to failure.', p: ['Front delts'], s: ['Triceps', 'Side delts'], same: true },
  smithohp: { name: 'Smith shoulder press', equip: 'machine', needs: ['smith'], reps: SUB, note: 'Bar just in front of your face.', p: ['Front delts'], s: ['Triceps', 'Side delts'] },
  shoulderpress: { name: 'Machine shoulder press', equip: 'machine', needs: ['shoulderm'], reps: SUB, note: 'Back flat on the pad, full range.', p: ['Front delts'], s: ['Triceps', 'Side delts'] },
  kbpress: { name: 'Kettlebell shoulder press', equip: 'gymdb', needs: ['kettlebells'], reps: SUB, perSide: true, note: 'One arm at a time, glutes squeezed.', p: ['Front delts'], s: ['Triceps', 'Side delts'] },
  pike: { name: 'Pike push-up', equip: 'bodyweight', needs: [''], reps: [6, 15], note: 'Hips high, lower the top of your head toward the floor.', p: ['Front delts'], s: ['Triceps'] },
  latraise: { name: 'DB lateral raise', equip: 'gymdb', needs: DB, note: 'Weight is per dumbbell. Lead with elbows, no swinging.', p: ['Side delts'], same: true },
  cablelat: { name: 'Cable lateral raise', equip: 'cable', needs: ['cables'], perSide: true, note: 'Cable low and behind you, lead with the elbow.', p: ['Side delts'] },
  mlat: { name: 'Machine lateral raise', equip: 'machine', needs: ['latm'], note: 'Push out with the elbows, no shrugging.', p: ['Side delts'] },
  bandlat: { name: 'Band lateral raise', equip: 'band', needs: ['bands'], note: 'Stand on the band, lead with the elbows.', p: ['Side delts'] },
  cablefp: { name: 'Cable face pull', equip: 'cable', needs: ['cables'], note: 'Rope at face height, pull to your ears, elbows high.', p: ['Rear delts'] },
  revpec: { name: 'Reverse pec deck', equip: 'machine', needs: ['pecdeck'], note: 'Chest on the pad, arms wide, no jerking.', p: ['Rear delts'] },
  reardelt: { name: 'DB rear delt fly', equip: 'gymdb', needs: DB, note: 'Weight is per dumbbell. Bent over, go light.', p: ['Rear delts'], same: true },
  cablerd: { name: 'Cable rear delt fly', equip: 'cable', needs: ['cables'], note: 'Cables crossed at shoulder height, arms nearly straight.', p: ['Rear delts'] },
  bandpa: { name: 'Band pull-apart', equip: 'band', needs: ['bands'], note: 'Arms straight, pull the band to your chest.', p: ['Rear delts'] },
  // triceps
  pushdown: { name: 'Cable triceps pushdown', equip: 'cable', needs: ['cables'], note: 'Elbows pinned to your sides, lock out hard.', p: ['Triceps'] },
  cableohtri: { name: 'Cable overhead triceps extension', equip: 'cable', needs: ['cables'], note: 'Face away from the cable, deep stretch behind your head.', p: ['Triceps'] },
  ohtri: { name: 'DB overhead triceps extension', equip: 'gymdb', needs: DB, note: 'One dumbbell, both hands. Lower deep behind head.', p: ['Triceps'], same: true },
  skull: { name: 'DB skull crusher', equip: 'gymdb', needs: DBB, note: 'Weight is per dumbbell. Lower behind head.', p: ['Triceps'], same: true },
  mtri: { name: 'Machine triceps extension', equip: 'machine', needs: ['trim'], note: 'Full stretch, full lockout.', p: ['Triceps'] },
  bandpd: { name: 'Band triceps pushdown', equip: 'band', needs: ['bands'], note: 'Band anchored high, elbows pinned.', p: ['Triceps'] },
  diamond: { name: 'Close-hands push-up', equip: 'bodyweight', needs: [''], reps: [8, 20], note: 'Hands under your chest, elbows close to your body.', p: ['Triceps', 'Chest'], s: ['Front delts'] },
  smithcg: { name: 'Smith close-grip press', equip: 'machine', needs: SMB, reps: SUB, note: 'Hands shoulder-width, elbows tucked.', p: ['Triceps', 'Chest'], s: ['Front delts'] },
  dbclose: { name: 'DB close-grip press', equip: 'gymdb', needs: DBB, reps: SUB, note: 'Weight is per dumbbell. Palms facing, dumbbells together.', p: ['Triceps', 'Chest'], s: ['Front delts'] },
  // back
  latpull: { name: 'Lat pulldown', equip: 'cable', needs: ['pulldown', 'cables'], reps: SUB, note: 'Overhand, just wider than shoulders. Pull to your upper chest.', p: ['Back'], s: ['Biceps'] },
  underpull: { name: 'Underhand lat pulldown', equip: 'cable', needs: ['pulldown', 'cables'], reps: SUB, note: 'Palms facing you, shoulder-width.', p: ['Back', 'Biceps'] },
  cablerow: { name: 'Seated cable row', equip: 'cable', needs: ['cables'], reps: SUB, note: 'Pull to your belly button, let the shoulders stretch forward.', p: ['Back'], s: ['Biceps', 'Rear delts'] },
  mrow: { name: 'Machine row', equip: 'machine', needs: ['rowm'], reps: SUB, note: 'Chest on the pad, drive the elbows back.', p: ['Back'], s: ['Biceps', 'Rear delts'] },
  dbrow2: { name: 'Two-arm DB row', equip: 'gymdb', needs: DBKB, reps: SUB, note: 'Weight is per dumbbell. Flat back, pull to lower ribs.', p: ['Back'], s: ['Biceps', 'Rear delts'] },
  smithrow: { name: 'Smith row', equip: 'machine', needs: ['smith'], reps: SUB, note: 'Torso about 45°, pull to lower ribs.', p: ['Back'], s: ['Biceps', 'Rear delts'] },
  dbrow: { name: 'One-arm DB row', equip: 'gymdb', needs: DB, perSide: true, note: 'Let the shoulder stretch forward.', p: ['Back'], s: ['Biceps', 'Rear delts'], same: true },
  kbrow: { name: 'One-arm kettlebell row', equip: 'gymdb', needs: ['kettlebells'], perSide: true, note: 'Let the shoulder stretch forward.', p: ['Back'], s: ['Biceps', 'Rear delts'] },
  bandrow: { name: 'Band row', equip: 'band', needs: ['bands'], reps: [12, 20], note: 'Band around a solid post, squeeze the shoulder blades.', p: ['Back'], s: ['Biceps', 'Rear delts'] },
  bandpull: { name: 'Band pulldown', equip: 'band', needs: ['bands'], reps: [12, 20], note: 'Band anchored high, pull to your upper chest.', p: ['Back'], s: ['Biceps'] },
  cablesa: { name: 'Cable straight-arm pulldown', equip: 'cable', needs: ['cables'], note: 'Arms straight, sweep hands to hips.', p: ['Back'] },
  pullover: { name: 'DB pullover', equip: 'gymdb', needs: DBB, reps: [10, 15], note: 'One dumbbell, both hands. Big stretch over your head.', p: ['Back'], s: ['Chest'] },
  floorpull: { name: 'Floor lat pull', equip: 'bodyweight', needs: [''], reps: [12, 25], note: 'Face down, arms overhead. Lift your chest and pull elbows hard to your ribs, squeeze 2 s.', p: ['Back'] },
  yraise: { name: 'Floor Y raise', equip: 'bodyweight', needs: [''], reps: [12, 25], note: 'Face down, arms in a Y, thumbs up. Lift and hold 2 s.', p: ['Rear delts'] },
  // biceps
  cablecurl: { name: 'Cable curl', equip: 'cable', needs: ['cables'], reps: [8, 12], note: 'Elbows at sides, no leaning back.', p: ['Biceps'] },
  dbcurl: { name: 'DB curl (supinating)', equip: 'gymdb', needs: DB, reps: [8, 12], note: 'Weight is per dumbbell. Turn palms up as you curl.', p: ['Biceps'], same: true },
  inccurl: { name: 'Incline DB curl', equip: 'gymdb', needs: ['dumbbells+incline'], reps: [8, 12], note: 'Weight is per dumbbell. Bench at 45–60°, arms hang straight down.', p: ['Biceps'] },
  mcurl: { name: 'Machine curl', equip: 'machine', needs: ['curlm'], reps: [8, 12], note: 'Armpits tight to the pad, full stretch.', p: ['Biceps'] },
  hammer: { name: 'DB hammer curl', equip: 'gymdb', needs: DB, note: 'Weight is per dumbbell. Palms facing in.', p: ['Biceps'], same: true },
  ropehammer: { name: 'Cable rope hammer curl', equip: 'cable', needs: ['cables'], note: 'Palms facing in, elbows still.', p: ['Biceps'] },
  bandcurl: { name: 'Band curl', equip: 'band', needs: ['bands'], reps: [12, 20], note: 'Stand on the band, elbows at sides.', p: ['Biceps'] },
  // legs
  hack: { name: 'Hack squat', equip: 'machine', needs: ['hack'], reps: SUB, note: 'Back flat on the pad, go as deep as you can control.', p: ['Quads'], s: ['Glutes'] },
  smithsquat: { name: 'Smith squat', equip: 'machine', needs: ['smith'], reps: SUB, note: 'Feet slightly forward. Set the safety stops.', p: ['Quads'], s: ['Glutes'] },
  legpress: { name: 'Leg press', equip: 'machine', needs: ['legpress'], reps: SUB, note: 'Lower back stays on the pad. Don\'t lock your knees hard.', p: ['Quads'], s: ['Glutes'] },
  legext: { name: 'Leg extension', equip: 'machine', needs: ['legext'], reps: [10, 15], note: 'Pause at the top, slow on the way down.', p: ['Quads'] },
  goblet: { name: 'Goblet squat', equip: 'gymdb', needs: DBKB, reps: [10, 15], note: 'Hold one weight at your chest, sit straight down.', p: ['Quads'], s: ['Glutes'] },
  bwsquat: { name: 'Slow bodyweight squat', equip: 'bodyweight', needs: [''], reps: [15, 30], note: '3 s down, 1 s pause at the bottom.', p: ['Quads'], s: ['Glutes'] },
  dbrdl: { name: 'DB Romanian deadlift', equip: 'gymdb', needs: DBKB, reps: SUB, note: 'Weight is per dumbbell. Hips back until your hamstrings are stretched.', p: ['Hamstrings'], s: ['Glutes'] },
  smithrdl: { name: 'Smith Romanian deadlift', equip: 'machine', needs: ['smith'], reps: SUB, note: 'Hips back, bar close to your legs.', p: ['Hamstrings'], s: ['Glutes'] },
  backext: { name: 'Back extension', equip: 'bodyweight', needs: ['backext'], reps: [10, 20], note: 'Bend at the hips, squeeze glutes and hamstrings.', p: ['Hamstrings', 'Glutes'] },
  slrdl: { name: 'Single-leg Romanian deadlift', equip: 'bodyweight', needs: [''], reps: [10, 20], perSide: true, note: 'Slow, hips square. Hold a backpack for weight.', p: ['Hamstrings'], s: ['Glutes'] },
  bss: { name: 'DB Bulgarian split squat', equip: 'gymdb', needs: DB, perSide: true, note: 'Weight is per dumbbell. Rear foot on a bench or chair.', p: ['Quads', 'Glutes'], same: true },
  kbbss: { name: 'Kettlebell Bulgarian split squat', equip: 'gymdb', needs: ['kettlebells'], perSide: true, note: 'Rear foot on a bench or chair.', p: ['Quads', 'Glutes'] },
  bwbss: { name: 'Bulgarian split squat (no weight)', equip: 'bodyweight', needs: [''], reps: [10, 20], perSide: true, note: 'Rear foot on a bench or chair, 3 s down.', p: ['Quads', 'Glutes'] },
  legcurl: { name: 'Leg curl', equip: 'machine', needs: ['legcurl'], reps: SUB, note: 'Slow on the way back, full stretch.', p: ['Hamstrings'] },
  towelcurl: { name: 'Towel leg curl', equip: 'bodyweight', needs: [''], reps: [6, 15], note: 'On your back, heels on a towel. Hips up, slide heels out and in.', p: ['Hamstrings'], s: ['Glutes'] },
  hipm: { name: 'Machine hip thrust', equip: 'machine', needs: ['hipm'], note: 'Pause at the top, chin tucked.', p: ['Glutes'], s: ['Hamstrings'] },
  smithhip: { name: 'Smith hip thrust', equip: 'machine', needs: SMB, note: 'Upper back on the bench, pause at top.', p: ['Glutes'], s: ['Hamstrings'] },
  dbhip: { name: 'DB hip thrust', equip: 'gymdb', needs: DBB, reps: [10, 20], note: 'One dumbbell across your hips, pause at top.', p: ['Glutes'], s: ['Hamstrings'] },
  slbridge: { name: 'Single-leg glute bridge', equip: 'bodyweight', needs: [''], reps: [10, 20], perSide: true, note: 'Pause at the top, hips level.', p: ['Glutes'], s: ['Hamstrings'] },
  calfm: { name: 'Machine calf raise', equip: 'machine', needs: ['calfm'], note: 'Pause 1 s at the bottom.', p: ['Calves'] },
  calfdb: { name: 'Single-leg calf raise', equip: 'gymdb', needs: DB, perSide: true, note: 'Hold one dumbbell. Pause 1 s at the bottom.', p: ['Calves'], same: true },
  calflp: { name: 'Leg press calf raise', equip: 'machine', needs: ['legpress'], note: 'Balls of your feet on the edge. Pause at the bottom.', p: ['Calves'] },
  calfbw: { name: 'Single-leg calf raise (no weight)', equip: 'bodyweight', needs: [''], reps: [12, 25], perSide: true, note: 'On a step, pause 1 s at the bottom.', p: ['Calves'] },
  // abs
  kneeraise: { name: 'Captain\'s chair leg raise', equip: 'bodyweight', needs: ['chair'], note: 'Curl the pelvis up, don\'t just lift the legs.', p: ['Abs'] },
  legraise: { name: 'Lying leg raise', equip: 'bodyweight', needs: [''], reps: [10, 20], note: 'Lower back pressed down, slow on the way down.', p: ['Abs'] },
  cablecrunch: { name: 'Cable crunch', equip: 'cable', needs: ['cables'], reps: [10, 15], note: 'Kneel, curl your ribs to your hips. Hips stay still.', p: ['Abs'] },
  abm: { name: 'Machine crunch', equip: 'machine', needs: ['abm'], reps: [10, 15], note: 'Curl your spine, don\'t pull with your arms.', p: ['Abs'] },
  dbcrunch: { name: 'DB weighted crunch', equip: 'gymdb', needs: DB, note: 'One dumbbell on your chest.', p: ['Abs'] },
  bwcrunch: { name: 'Slow crunch', equip: 'bodyweight', needs: [''], reps: [15, 30], note: '2 s up, 2 s down.', p: ['Abs'] },
  deadbug: { name: 'Dead bug', equip: 'bodyweight', needs: [''], reps: [8, 15], perSide: true, note: 'Lower back stays on the floor the whole time.', p: ['Abs'] },
};

/** For each lift in the program: what can fill its place, best first. 'home' is the program's own lift, with the gear it needs. */
const side = ['latraise', 'cablelat', 'mlat', 'bandlat'];
export const SLOTS: Record<string, { home?: string; order: string[] }> = {
  bench: { home: 'barbell+rack+bench', order: ['home', 'dbbench', 'smithbench', 'chestpress', 'dbfloor', 'pushup'] },
  ohp: { home: 'barbell+rack', order: ['home', 'dbohp', 'smithohp', 'shoulderpress', 'kbpress', 'pike'] },
  dip: { home: 'dipbars', order: ['home', 'inclinedb', 'chestpress', 'cablefly', 'pecdeck', 'dbfloor', 'diamond'] },
  latraise: { order: side },
  ohtri: { order: ['cableohtri', 'ohtri', 'pushdown', 'mtri', 'bandpd', 'diamond'] },
  hlr: { home: 'pullup', order: ['home', 'kneeraise', 'cablecrunch', 'legraise'] },
  wpullup: { home: 'pullup', order: ['home', 'latpull', 'pullover', 'bandpull', 'floorpull'] },
  bbrow: { home: 'barbell', order: ['home', 'cablerow', 'mrow', 'dbrow2', 'smithrow', 'bandrow', 'floorpull'] },
  bbcurl: { home: 'barbell', order: ['home', 'cablecurl', 'dbcurl', 'mcurl', 'bandcurl'] },
  facepull: { home: 'bands', order: ['cablefp', 'revpec', 'home', 'reardelt', 'yraise'] },
  hammer: { order: ['hammer', 'ropehammer', 'mcurl', 'bandcurl'] },
  sapull: { home: 'bands', order: ['cablesa', 'home', 'pullover', 'floorpull'] },
  squat: { home: 'barbell+rack', order: ['home', 'hack', 'smithsquat', 'legpress', 'goblet', 'bwsquat'] },
  rdl: { home: 'barbell', order: ['home', 'dbrdl', 'smithrdl', 'backext', 'slrdl'] },
  bss: { order: ['bss', 'kbbss', 'legpress', 'legext', 'bwbss'] },
  calfA: { order: ['calfm', 'calfdb', 'calflp', 'calfbw'] },
  crunch: { home: 'barbell', order: ['cablecrunch', 'abm', 'home', 'dbcrunch', 'bwcrunch'] },
  cgbp: { home: 'barbell+rack+bench', order: ['home', 'dbclose', 'smithcg', 'chestpress', 'dbfloor', 'diamond'] },
  dbpress: { order: ['dbpress', 'shoulderpress', 'smithohp', 'kbpress', 'pike'] },
  latraiseB: { order: ['cablelat', 'latraise', 'mlat', 'bandlat'] },
  wpushup: { home: 'barbell', order: ['pecdeck', 'cablefly', 'dbfly', 'home', 'pushup'] },
  skull: { order: ['pushdown', 'skull', 'mtri', 'ohtri', 'bandpd', 'diamond'] },
  chinup: { home: 'pullup', order: ['home', 'underpull', 'pullover', 'bandpull', 'floorpull'] },
  dbrow: { order: ['dbrow', 'mrow', 'cablerow', 'kbrow', 'bandrow', 'floorpull'] },
  dbcurl: { order: ['inccurl', 'dbcurl', 'cablecurl', 'mcurl', 'bandcurl'] },
  reardelt: { order: ['revpec', 'cablerd', 'reardelt', 'bandpa', 'yraise'] },
  latraiseC: { order: side },
  rollout: { home: 'barbell', order: ['home', 'cablecrunch', 'abm', 'deadbug'] },
  fsquat: { home: 'barbell+rack', order: ['home', 'legpress', 'hack', 'legext', 'smithsquat', 'goblet', 'bwsquat'] },
  nordic: { home: 'barbell', order: ['legcurl', 'home', 'backext', 'towelcurl'] },
  hipthrust: { home: 'barbell+bench', order: ['home', 'hipm', 'smithhip', 'dbhip', 'slbridge'] },
  latraiseL: { order: side },
  calfB: { order: ['calfm', 'calfdb', 'calflp', 'calfbw'] },
};
