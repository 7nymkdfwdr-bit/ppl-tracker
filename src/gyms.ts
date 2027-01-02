// Fits the program to another gym: keeps each lift's job (muscle, sets, effort) and swaps in what the gym has.
import { ALTS, SLOTS, type Gear } from './alts';
import { CONDITIONING, PROGRAM, WORKOUT_IDS, exById, type Exercise, type Session, type Settings, type WorkoutId } from './types';

export interface Gym { id: string; name: string; gear: Gear[]; /** Lifts he chose by hand: program lift → exercise id. */ picks: Record<string, string> }

const has = (gear: Gear[], need: string) => need === '' || need.split('+').every(n => gear.includes(n as Gear) || (n === 'bench' && gear.includes('incline')));
const idFor = (slot: string, alt: string) => (alt === 'home' ? slot : `${alt}@${slot}`);

/** Everything this gym allows for one program lift, best first. */
export function options(slot: string, gear: Gear[]): string[] {
  const s = SLOTS[slot];
  return s.order.filter(a => a === 'home' ? has(gear, s.home!) : ALTS[a].needs.some(n => has(gear, n))).map(a => idFor(slot, a));
}
const base = (id: string) => id.split('@')[0];

/** The gym's version of a workout, in program order, without repeating an exercise. Lifts with no match are left out. */
export function gymLifts(w: WorkoutId, gym: Pick<Gym, 'gear' | 'picks'>): { slot: string; id: string | null }[] {
  const slots = PROGRAM.workouts[w].exercises.map(e => e.id);
  const opts = new Map(slots.map(s => [s, options(s, gym.gear)]));
  const out = new Map<string, string | null>(), used = new Set<string>();
  const take = (s: string, id: string) => { out.set(s, id); used.add(base(id)); };
  for (const s of slots) if (gym.picks[s] && opts.get(s)!.includes(gym.picks[s])) take(s, gym.picks[s]);
  for (const s of slots) if (!out.has(s)) { const id = opts.get(s)!.find(o => !used.has(base(o))); if (id) take(s, id); else out.set(s, null); }
  return slots.map(slot => ({ slot, id: out.get(slot)! }));
}

/** Power moves the gym allows. No box: broad jumps instead. No ball: skipped. */
const gymPlyo = (w: WorkoutId, gear: Gear[]) => CONDITIONING[w].plyo.flatMap(e =>
  e.equip === 'box' && !gear.includes('box') ? ['broad'] : e.equip === 'medball' && !gear.includes('medball') ? [] : [e.id]);

/** '' = home. Today's choice wins over the main gym. */
export const gymIdFor = (s: Settings, date: string) => {
  const id = s.dayGym?.date === date ? s.dayGym.id : s.mainGym ?? '';
  return s.gyms.some(g => g.id === id) ? id : '';
};

/** What a new session needs to remember. Empty at home, so home sessions are exactly as before. */
export function gymSession(s: Settings, date: string, w: WorkoutId): Pick<Session, 'gym' | 'lifts' | 'plyo' | 'oneDay'> {
  const gym = s.gyms.find(g => g.id === gymIdFor(s, date));
  if (!gym) return {};
  return { gym: gym.name, lifts: gymLifts(w, gym).flatMap(x => x.id ?? []), plyo: gymPlyo(w, gym.gear), ...(gym.id !== (s.mainGym ?? '') ? { oneDay: true } : {}) };
}

/** The lifts of each workout at the main gym (home unless he changed it). */
export function mainProgram(s: Settings): Record<WorkoutId, Exercise[]> {
  const gym = s.gyms.find(g => g.id === s.mainGym);
  return Object.fromEntries(WORKOUT_IDS.map(w => [w, gym ? gymLifts(w, gym).flatMap(x => (x.id && exById(x.id)) || []) : PROGRAM.workouts[w].exercises])) as Record<WorkoutId, Exercise[]>;
}

/** Commercial-gym plates, so the plate line isn't limited to the ones at home. */
export const GYM_PLATES = [45, 25, 10, 5, 2.5].map(lb => ({ lb, count: lb === 45 ? 16 : 4 }));
