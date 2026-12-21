import program from './program.json';
import type { Plate } from './plates';

export type Equip = 'barbell' | 'dumbbell' | 'bodyweight' | 'bodyweight+belt' | 'bodyweight+plate' | 'band' | 'plate';
export interface Exercise {
  id: string; name: string; group?: string; sets: number; min: number; max: number;
  perSide?: boolean; rir: string; rest: number | 'superset'; equip: Equip; note: string;
  droppedOnGameDay?: boolean;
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
export const exById = (id: string) => ALL_EXERCISES.find(e => e.id === id);

export interface Session { id?: number; date: string; workoutId: WorkoutId; gameDay: boolean; deload: boolean; short?: boolean; completedAt?: number; partnerId?: string; linkedTo?: number }
export interface SetLog { id?: number; sessionId: number; exerciseId: string; setIndex: number; weight: number; reps: number; timestamp: number }
export interface BodyweightEntry { date: string; lb: number }
export interface ProteinEntry { id?: number; date: string; grams: number }
export interface Settings { units: 'lb'; restSound: boolean; gameDayDates: string[]; deloadWeek: boolean; keepAwake: boolean; plates: Plate[]; barLb: number; partners: Partner[] }
export interface Partner { id: string; name: string }
