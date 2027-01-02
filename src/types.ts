import program from './program.json';
import conditioning from './conditioning.json';
import type { Plate } from './plates';
import { ALTS } from './alts';
import type { Gym } from './gyms';

export type Equip = 'barbell' | 'dumbbell' | 'bodyweight' | 'bodyweight+belt' | 'bodyweight+plate' | 'band' | 'plate' | 'medball' | 'box' | 'jump' | /** full rack of dumbbells or kettlebells */ 'gymdb' | 'machine' | 'cable';
export interface Exercise {
  id: string; name: string; group?: string; sets: number; min: number; max: number;
  perSide?: boolean; rir: string; rest: number | 'superset'; equip: Equip; note: string;
  droppedOnGameDay?: boolean; kind?: 'plyo';
}
export interface Workout { name: string; exercises: Exercise[] }
export type WorkoutId = 'pushA' | 'pullA' | 'legsA' | 'pushB' | 'pullB' | 'legsB';
export type Day = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export const PROGRAM = program as unknown as {
  schedule: Record<Day, WorkoutId | 'rest'>;
  workouts: Record<WorkoutId, Workout>;
};
export const WORKOUT_IDS = Object.keys(PROGRAM.workouts) as WorkoutId[];
export const ALL_EXERCISES: Exercise[] = WORKOUT_IDS.flatMap(w => PROGRAM.workouts[w].exercises);
export type Activity = 'run' | 'bike' | 'swim' | 'rope' | 'walk';
export interface CardioPlan {
  id: string; activity: Activity; minutes: number; intensity: 'easy' | 'intervals'; note: string;
  intervals?: { work: number; rest: number; rounds: number }; optional?: boolean;
}
export const CONDITIONING = conditioning as unknown as Record<WorkoutId | 'rest', { plyo: Exercise[]; cardio: CardioPlan }>;
export const ALL_PLYOS: Exercise[] = Object.values(CONDITIONING).flatMap(c => c.plyo);
/** Exercises removed from the program; kept so old logs still show names. */
export const RETIRED: Exercise[] = [
  { id: 'bandcurl', name: 'Band behind-body curl', sets: 2, min: 12, max: 20, rir: '0-1', rest: 60, equip: 'band', note: '' },
];
/** 'alt@slot': another gym's stand-in for a program lift. Keeps the slot's sets, effort and rest; each slot has its own history. */
function altEx(id: string): Exercise | undefined {
  const [a, slot] = id.split('@'), alt = ALTS[a], home = ALL_EXERCISES.find(e => e.id === slot);
  if (!alt || !home) return undefined;
  const [min, max] = alt.reps && home.min < alt.reps[0] ? alt.reps : [home.min, home.max];
  return { ...home, id, name: alt.name, equip: alt.equip, perSide: alt.perSide, min, max, note: alt.note };
}
export const exById = (id: string): Exercise | undefined => id.includes('@') ? altEx(id) : ALL_EXERCISES.find(e => e.id === id) ?? ALL_PLYOS.find(e => e.id === id) ?? RETIRED.find(e => e.id === id);
export interface CardioLog { id?: number; date: string; sessionId?: number; activity: Activity; minutes: number; distance?: number; planId?: string; timestamp: number }
export const ACTIVITIES: Record<Activity, { name: string; unit?: 'mi' | 'yd' }> = {
  run: { name: 'Run', unit: 'mi' }, bike: { name: 'Bike', unit: 'mi' }, swim: { name: 'Swim', unit: 'yd' }, rope: { name: 'Jump rope' }, walk: { name: 'Walk', unit: 'mi' },
};

export interface Session { id?: number; date: string; workoutId: WorkoutId; gameDay: boolean; deload: boolean; short?: boolean; completedAt?: number; partnerId?: string; linkedTo?: number; gameWindow?: boolean; readiness?: Readiness; shareKey?: string; origin?: 'imported'; syncHash?: string; cloudSeen?: boolean; /** Another gym: its name and the exact exercises used. oneDay: never feeds suggestions. */ gym?: string; lifts?: string[]; plyo?: string[]; oneDay?: boolean; school?: boolean; trial?: boolean }
export type Readiness = 'fresh' | 'normal' | 'beat';
export interface SetLog { id?: number; sessionId: number; exerciseId: string; setIndex: number; weight: number; reps: number; timestamp: number; rir?: number }
export interface BodyweightEntry { date: string; lb: number }
export interface ProteinEntry { id?: number; date: string; grams: number }
export interface Settings { units: 'lb'; restSound: boolean; gameDayDates: string[]; /** Trained out of town: counts for streaks only, holds no lifts or weights. */ awayDates: string[]; /** Same, for school workouts. */ schoolDates: string[]; deloadWeek: boolean; keepAwake: boolean; plates: Plate[]; barLb: number; partners: Partner[]; macros: MacroSettings; myId?: string; myName?: string; pushMode?: boolean; gyms: Gym[]; /** Gym the whole program is fitted to; none = home. */ mainGym?: string; /** Gym for one date only ('' = home). */ dayGym?: { date: string; id: string } }
/** auto: from 7-day bodyweight avg (+ adjust kcal). manual: user's own numbers. */
export interface MacroSettings { mode: 'auto' | 'manual'; adjust: number; lastAdjust?: string; kcal: number; carbs: number; fat: number }
export interface Partner { id: string; name: string; remoteId?: string; cloudId?: string }
