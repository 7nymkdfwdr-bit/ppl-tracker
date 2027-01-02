import { ALTS } from './alts';
import { CONDITIONING, PROGRAM, exById, type CardioPlan, type Day, type Exercise, type SetLog, type WorkoutId, type BodyweightEntry, type MacroSettings } from './types';

// ---------- dates (local time, never UTC) ----------
export const ymd = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const DAYS: Day[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dayOf = (s: string): Day => DAYS[parseYmd(s).getDay()];
export const scheduledWorkout = (date: string) => PROGRAM.schedule[dayOf(date)];
export const fmtDate = (s: string) =>
  parseYmd(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
export const fmtRest = (r: Exercise['rest']) =>
  r === 'superset' ? 'no rest → partner' : `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;

export const isLegs = (w: WorkoutId) => w === 'legsA' || w === 'legsB';
export const gameDayActive = (date: string, gameDayDates: string[]) =>
  gameDayDates.includes(date) || gameDayDates.includes(addDays(date, 1));

// ---------- equipment ----------
export const DB_PAIRS = [10, 15, 20, 30];
export const DB_SINGLES = [10, 15, 20, 30, 35];
/** Exercises done holding one dumbbell (can use the single 35). */
const SINGLE_DB = new Set(['ohtri', 'dbrow', 'calfA', 'calfB']);
export const dbOptions = (ex: Exercise) => (SINGLE_DB.has(ex.id) ? DB_SINGLES : DB_PAIRS);

const DEFAULT_WEIGHT: Record<string, number> = {
  ohtri: 35, dbrow: 35, calfA: 35, calfB: 20, latraise: 15, latraiseB: 15, latraiseC: 15, latraiseL: 15, reardelt: 10,
  dbpress: 30, hammer: 30, bss: 30, dbcurl: 30, skull: 20, crunch: 10,
};
export function defaultWeight(ex: Exercise) {
  if (ex.id in DEFAULT_WEIGHT) return DEFAULT_WEIGHT[ex.id];
  const [alt, slot] = ex.id.split('@');
  if (slot && ALTS[alt]?.same && slot in DEFAULT_WEIGHT) return DEFAULT_WEIGHT[slot];
  if (ex.equip === 'gymdb') return 20;
  if (ex.equip === 'machine') return 50;
  if (ex.equip === 'cable') return 30;
  if (ex.equip === 'barbell') return 45;
  if (ex.equip === 'medball') return 10;
  if (ex.equip === 'box') return 20;
  return 0;
}
/** The home lift whose numbers a stand-in should start from, if it's the same movement. */
export const sameAs = (id: string) => { const [alt, slot] = id.split('@'); return slot && ALTS[alt]?.same && (exById(slot)?.name === ALTS[alt].name || alt === 'calfdb') ? slot : null; };
export const hasWeight = (ex: Exercise) => ex.equip !== 'band' && ex.equip !== 'jump';
export const weightLabel = (ex: Exercise) =>
  ex.equip.startsWith('bodyweight') ? '+lb' : ex.equip === 'box' ? 'in box' : ex.equip === 'medball' ? 'lb ball' : 'lb';

export function stepWeight(ex: Exercise, w: number, dir: 1 | -1) {
  if (ex.equip === 'box') return Math.max(0, w + dir * 2);
  if (ex.equip === 'medball') return Math.max(0, w + dir * 2);
  if (ex.equip === 'dumbbell') {
    const opts = dbOptions(ex);
    if (dir > 0) return opts.find(o => o > w) ?? opts[opts.length - 1];
    return [...opts].reverse().find(o => o < w) ?? opts[0];
  }
  return Math.max(0, w + dir * 5);
}

/** Weight for next session after hitting the top of the range. null = can't add (max DB / band / bodyweight). */
export function nextWeight(ex: Exercise, w: number): number | null {
  switch (ex.equip) {
    case 'barbell': case 'plate': case 'bodyweight+belt': case 'bodyweight+plate': case 'gymdb': case 'machine': case 'cable': return w + 5;
    case 'dumbbell': return dbOptions(ex).find(o => o > w) ?? null;
    default: return null;
  }
}

// ---------- adjusted plan ----------
export interface PlanOpts { gameDay: boolean; deload: boolean; short: boolean; /** another gym's exercises, in order */ lifts?: string[] }
export type PlannedExercise = Exercise & { baseSets: number };

export function plan(workoutId: WorkoutId, o: PlanOpts): PlannedExercise[] {
  const legs = isLegs(workoutId);
  let list: PlannedExercise[] = (o.lifts ? o.lifts.flatMap(id => exById(id) ?? []) : PROGRAM.workouts[workoutId].exercises)
    .filter(e => !(legs && o.gameDay && e.droppedOnGameDay))
    .map(e => {
      let sets = e.sets, rir = e.rir;
      if (legs && o.gameDay) { sets = 2; rir = '3'; }
      if (o.deload) { sets = Math.min(sets, Math.ceil(e.sets / 2)); rir = '3'; }
      return { ...e, sets, rir, baseSets: e.sets };
    });
  if (o.short && list.length > 1) {
    const last = list[list.length - 1];
    const letter = last.group?.[0];
    const cut = letter ? list.filter(e => e.group?.[0] === letter) : [last];
    if (!cut.includes(list[0])) list = list.filter(e => !cut.includes(e));
  }
  // Another gym may have nothing for half of a superset: the one left is a normal lift with its own rest.
  if (o.lifts) list = groups(list).flatMap(g => g.length === 1 && g[0].group ? [{ ...g[0], group: undefined, rest: g[0].rest === 'superset' ? 60 : g[0].rest }] : g);
  return list;
}

/** Group consecutive exercises sharing a superset letter (A1/A2). */
export function groups<T extends Exercise>(list: T[]): T[][] {
  const out: T[][] = [];
  for (const e of list) {
    const prev = out[out.length - 1];
    if (e.group && prev && prev[0].group?.[0] === e.group[0]) prev.push(e);
    else out.push([e]);
  }
  return out;
}

// ---------- progression ----------
export interface SessionPerf { sessionId: number; date: string; sets: SetLog[]; light?: boolean }
export const topWeight = (p: SessionPerf) => Math.max(...p.sets.map(s => s.weight));
export const totalReps = (p: SessionPerf) => p.sets.reduce((a, s) => a + s.reps, 0);
export const e1rm = (w: number, reps: number) => w * (1 + reps / 30);
export const bestE1rm = (p: SessionPerf) => Math.max(...p.sets.map(s => e1rm(s.weight, s.reps)));
const gained = (a: SessionPerf, b: SessionPerf) =>
  topWeight(b) > topWeight(a) || (topWeight(b) === topWeight(a) && totalReps(b) > totalReps(a));

export type Status =
  | { kind: 'new'; text: string }
  | { kind: 'add'; text: string; next: number | null }
  | { kind: 'hold'; text: string }
  | { kind: 'stalled'; text: string }
  | { kind: 'info'; text: string };

/** history: oldest → newest, only sessions where this exercise has logged sets. */
export function progression(ex: Exercise, history: SessionPerf[]): Status {
  if (ex.kind === 'plyo') return { kind: 'info', text: 'Power work: every rep fast and full effort, full rest. Stop the set if height or speed drops. Never to fatigue.' };
  const h = history.filter(p => p.sets.length);
  if (!h.length) return { kind: 'new', text: `First time — pick a weight you can do for ${ex.min}–${ex.max} reps.` };
  const last = h[h.length - 1];
  if (last.sets.every(s => s.reps >= ex.max)) {
    const w = topWeight(last);
    const next = nextWeight(ex, w);
    let text: string;
    if (ex.equip === 'band') text = 'Add weight — use a heavier band or step further from the anchor.';
    else if (ex.equip === 'bodyweight') text = 'Add weight — hold a dumbbell or slow the lowering to 3 s.';
    else if (next === null) text = 'Max DB reached — add reps, use a 3 s lowering, or pause at the stretch.';
    else text = `Add weight → ${next} lb${ex.equip === 'bodyweight+belt' ? ' on the belt' : ''}.`;
    return { kind: 'add', text, next };
  }
  const prev = h[h.length - 2];
  if (prev && !gained(prev, last)) {
    const prev2 = h[h.length - 3];
    if (prev2 && !gained(prev2, prev)) return { kind: 'stalled', text: 'Stalled — consider deload.' };
  }
  return { kind: 'hold', text: 'Hold — aim for more reps.' };
}

/** Pre-fill values for a set, from last session (+ the progression suggestion). */
export function prefill(ex: Exercise, history: SessionPerf[], setIndex: number): { weight: number; reps: number } {
  const h = history.filter(p => p.sets.length);
  const last = h[h.length - 1];
  if (!last) return { weight: defaultWeight(ex), reps: ex.min };
  const st = progression(ex, h);
  const sorted = [...last.sets].sort((a, b) => a.setIndex - b.setIndex);
  const base = sorted.find(s => s.setIndex === setIndex) ?? sorted[sorted.length - 1];
  if (st.kind === 'add' && st.next !== null) return { weight: st.next, reps: ex.min };
  return { weight: base.weight, reps: base.reps };
}

// ---------- bodyweight ----------
export function rollingAvg(entries: BodyweightEntry[], date: string, days = 7): number | null {
  const from = addDays(date, -(days - 1));
  const xs = entries.filter(e => e.date >= from && e.date <= date).map(e => e.lb);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function weeklyTrend(entries: BodyweightEntry[], today = ymd()) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  if (!latest) return null;
  const end = latest.date > today ? today : latest.date;
  const avg = rollingAvg(sorted, end);
  const prevAvg = rollingAvg(sorted, addDays(end, -7));
  const change = avg !== null && prevAvg !== null ? avg - prevAvg : null;
  let flag: string | null = null;
  if (change !== null) {
    if (change > 0.5) flag = 'Gaining faster than +0.5 lb/wk — eat slightly less.';
    else if (change < 0) flag = 'Losing weight — eat slightly more.';
    else if (change < 0.25) flag = 'Below +0.25 lb/wk — eat slightly more.';
  }
  return { avg, change, flag };
}

// ---------- conditioning (plyos before lifting, cardio after) ----------
export interface CondOpts { gameWindow: boolean; deload: boolean; short: boolean; date?: string; /** another gym's power moves */ plyo?: string[] }
/** No pool access until March: swims become a bike ride / walk; swims return on this date. */
export const SWIM_BACK = '2027-03-01';
function noSwimSwap(c: CardioPlan, date?: string): CardioPlan {
  if (c.activity !== 'swim' || (date && date >= SWIM_BACK)) return c;
  return c.optional
    ? { ...c, activity: 'walk', note: 'Optional recovery: easy walk, 20–30 min. Skip it if you\'re beat. (Swims return in March.)' }
    : { ...c, activity: 'bike', note: 'Easy spin, conversational effort. Low-impact, so your legs stay fresh. (Swims return in March.)' };
}
export function conditioningFor(day: WorkoutId | 'rest', o: CondOpts): { plyo: PlannedExercise[]; cardio: CardioPlan | null } {
  const c = CONDITIONING[day];
  let plyo: PlannedExercise[] = (o.plyo ? o.plyo.flatMap(id => exById(id) ?? []) : c.plyo).map(e => ({ ...e, baseSets: e.sets }));
  let cardio: CardioPlan | null = noSwimSwap({ ...c.cardio }, o.date);
  if (o.gameWindow) {
    plyo = [];
    cardio = { ...cardio, intensity: 'easy', intervals: undefined, activity: cardio.activity === 'rope' ? 'bike' : cardio.activity,
      minutes: Math.min(cardio.minutes, 10), optional: true, note: 'Game/meet window: no jumping or intervals. Easy and optional.' };
  }
  if (o.deload) {
    plyo = plyo.map(e => ({ ...e, sets: Math.ceil(e.sets / 2) }));
    if (cardio) cardio = { ...cardio, minutes: Math.ceil(cardio.minutes / 2),
      intervals: cardio.intervals && { ...cardio.intervals, rounds: Math.ceil(cardio.intervals.rounds / 2) } };
  }
  if (o.short && day !== 'rest') cardio = null;
  return { plyo, cardio };
}

// ---------- in-workout coaching (autoregulation) ----------
/** "1-2" → [1, 2]; "2" → [2, 2]; non-numeric (plyo "fast") → null. */
export function parseRir(r: string): [number, number] | null {
  const m = r.match(/^(\d)(?:-(\d))?$/);
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null;
}

export interface Advice { dir: 'up' | 'down' | 'same'; weight: number; reps: number; text: string }

/**
 * Next-set suggestion from the set just done and how hard it felt (reps in reserve, 4 = "4+").
 * Up: hit the top of the range with reps to spare, or 2+ reps easier than the target.
 * Down: fell short of the range, or went closer to failure than the target.
 */
export function nextSetAdvice(ex: Exercise, rirTarget: string, weight: number, reps: number, rir: number): Advice | null {
  const t = parseRir(rirTarget);
  if (!t || ex.kind === 'plyo') return null;
  const [lo, hi] = t;
  const felt = rir >= 4 ? '4+ reps left' : rir === 0 ? 'nothing left' : `${rir} left`;
  const target = lo === hi ? `${lo}` : `${lo}–${hi}`;
  const up = (reps >= ex.max && rir >= lo) || rir >= hi + 2;
  const down = reps < ex.min || rir < lo;
  const w = hasWeight(ex) && ex.equip !== 'bodyweight'; // pure bodyweight: adjust reps/tempo, not load
  if (up) {
    const nw = w ? stepWeight(ex, weight, 1) : weight;
    if (!w || nw === weight) {
      const how = ex.equip === 'band' ? 'use a heavier band or step further from the anchor'
        : ex.equip === 'dumbbell' ? 'heaviest dumbbell already: add reps or slow the lowering to 3 s'
        : 'add reps or slow the lowering to 3 s';
      return { dir: 'up', weight, reps: Math.min(ex.max, reps + 1), text: `Too easy (${felt}, target ${target}): ${how}.` };
    }
    return { dir: 'up', weight: nw, reps: Math.max(ex.min, Math.min(reps, ex.max) - 2), text: `Too easy (${felt}, target ${target}). Go up to ${nw} lb.` };
  }
  if (down) {
    const nw = w ? stepWeight(ex, weight, -1) : weight;
    const why = reps < ex.min ? `below ${ex.min} reps` : `${felt}, target ${target}`;
    if (!w || nw === weight) return { dir: 'down', weight, reps: ex.min, text: `Too hard (${why}). Same weight, stop 1–2 reps earlier.` };
    return { dir: 'down', weight: nw, reps: ex.min, text: `Too hard (${why}). Drop to ${nw} lb.` };
  }
  return { dir: 'same', weight, reps, text: `On target (${felt}). Same weight, aim for ${reps} again.` };
}

/** Starting weight on a "beat up" day: about 10% lighter, on owned equipment. */
export function readinessWeight(ex: Exercise, w: number): number {
  if (!hasWeight(ex) || ex.kind === 'plyo') return w;
  if (ex.equip === 'dumbbell') return stepWeight(ex, w, -1);
  const floor = ex.equip === 'barbell' ? 45 : 0;
  return Math.max(floor, Math.floor((w * 0.9) / 5) * 5);
}

// ---------- daily macro targets (lean gain) ----------
export const PROTEIN_TARGET = 165; // midpoint of the program's 150–180 g
const r5 = (n: number) => Math.round(n / 5) * 5;
export interface Targets { kcal: number; protein: number; carbs: number; fat: number; auto: boolean }
/**
 * Auto: ~17 kcal/lb (maintenance for 6 lifting days + in-season practice plus a small surplus,
 * cf. Iraki 2019: +10–20%) + weekly trend adjustments (MacroFactor-style). Protein 165 g
 * (≈2 g/kg; Morton 2018 plateau ≈1.6), fat 25% of kcal (AND/ACSM 20–35%; Iraki 0.5–1.5 g/kg),
 * carbs fill the rest (≈5 g/kg; AND/ACSM 5–7 g/kg for ~1 h/day). Null in auto mode without bodyweight.
 */
export function macroTargets(m: MacroSettings, bwAvg: number | null): Targets | null {
  if (m.mode === 'manual') return { kcal: m.kcal, protein: PROTEIN_TARGET, carbs: m.carbs, fat: m.fat, auto: false };
  if (!bwAvg) return null;
  const kcal = Math.round((bwAvg * 17) / 50) * 50 + m.adjust;
  const fat = r5((kcal * 0.25) / 9);
  const carbs = Math.max(r5(bwAvg * 1.5), r5((kcal - PROTEIN_TARGET * 4 - fat * 9) / 4));
  return { kcal: PROTEIN_TARGET * 4 + carbs * 4 + fat * 9, protein: PROTEIN_TARGET, carbs, fat, auto: true };
}

/** Calorie change suggested by the bodyweight trend; at most once a week. */
export function macroAdjustment(change: number | null, lastAdjust: string | undefined, today: string): { kcal: number; why: string } | null {
  if (change === null) return null;
  if (lastAdjust && lastAdjust > addDays(today, -7)) return null;
  if (change > 0.5) return { kcal: -150, why: `Gaining ${change.toFixed(2)} lb/wk (target +0.25 to +0.5)` };
  if (change < 0) return { kcal: 250, why: `Losing ${Math.abs(change).toFixed(2)} lb/wk (target +0.25 to +0.5)` };
  if (change < 0.25) return { kcal: 150, why: `Gaining ${change.toFixed(2)} lb/wk (target +0.25 to +0.5)` };
  return null;
}
