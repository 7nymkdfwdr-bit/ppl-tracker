import { ALTS } from './alts';
import { ALL_EXERCISES, exById, type Exercise, type SetLog } from './types';
import { addDays, parseYmd } from './logic';

export const MUSCLES = ['Chest', 'Back', 'Front delts', 'Side delts', 'Rear delts', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs'] as const;
export type Muscle = typeof MUSCLES[number];

/** primary muscles count 1 per set, secondary ½. */
export const MUSCLE_MAP: Record<string, { p: Muscle[]; s?: Muscle[] }> = {
  bench: { p: ['Chest'], s: ['Triceps', 'Front delts'] },
  ohp: { p: ['Front delts'], s: ['Triceps', 'Side delts'] },
  dip: { p: ['Chest', 'Triceps'], s: ['Front delts'] },
  latraise: { p: ['Side delts'] },
  ohtri: { p: ['Triceps'] },
  hlr: { p: ['Abs'] },
  wpullup: { p: ['Back'], s: ['Biceps'] },
  bbrow: { p: ['Back'], s: ['Biceps', 'Rear delts'] },
  bbcurl: { p: ['Biceps'] },
  facepull: { p: ['Rear delts'] },
  hammer: { p: ['Biceps'] },
  squat: { p: ['Quads'], s: ['Glutes'] },
  rdl: { p: ['Hamstrings'], s: ['Glutes'] },
  bss: { p: ['Quads', 'Glutes'] },
  calfA: { p: ['Calves'] },
  crunch: { p: ['Abs'] },
  cgbp: { p: ['Triceps', 'Chest'], s: ['Front delts'] },
  dbpress: { p: ['Front delts'], s: ['Triceps', 'Side delts'] },
  latraiseB: { p: ['Side delts'] },
  wpushup: { p: ['Chest'], s: ['Triceps', 'Front delts'] },
  skull: { p: ['Triceps'] },
  chinup: { p: ['Back', 'Biceps'] },
  dbrow: { p: ['Back'], s: ['Biceps', 'Rear delts'] },
  dbcurl: { p: ['Biceps'] },
  reardelt: { p: ['Rear delts'] },
  bandcurl: { p: ['Biceps'] },
  rollout: { p: ['Abs'] },
  fsquat: { p: ['Quads'], s: ['Glutes'] },
  nordic: { p: ['Hamstrings'] },
  hipthrust: { p: ['Glutes'], s: ['Hamstrings'] },
  calfB: { p: ['Calves'] },
  sapull: { p: ['Back'] },
  latraiseC: { p: ['Side delts'] },
  latraiseL: { p: ['Side delts'] },
};

export type Tally = Record<Muscle, number>;
const empty = (): Tally => Object.fromEntries(MUSCLES.map(m => [m, 0])) as Tally;

function add(t: Tally, exerciseId: string, sets: number) {
  const m = exerciseId.includes('@') ? ALTS[exerciseId.split('@')[0]] : MUSCLE_MAP[exerciseId];
  if (!m) return;
  m.p.forEach(x => (t[x] += sets));
  m.s?.forEach(x => (t[x] += sets / 2));
}

/** Sets the full program plans per week. */
export function plannedWeek(list: Exercise[] = ALL_EXERCISES): Tally {
  const t = empty();
  list.forEach(e => add(t, e.id, e.sets));
  return t;
}

/** Logged sets in the given dates. */
export function loggedSets(sets: SetLog[], dateOf: (sessionId: number) => string | undefined, from: string, to: string): Tally {
  const t = empty();
  for (const s of sets) {
    const d = dateOf(s.sessionId);
    if (d && d >= from && d <= to && exById(s.exerciseId)) add(t, s.exerciseId, 1);
  }
  return t;
}

/** Monday of the week containing date. */
export const weekStart = (date: string) => addDays(date, -((parseYmd(date).getDay() + 6) % 7));
