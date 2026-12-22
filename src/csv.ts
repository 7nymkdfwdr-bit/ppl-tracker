import { proteinByDate, sum, type Macros } from './food';
import { db, getSettings } from './db';
import { e1rm, hasWeight } from './logic';
import { ACTIVITIES, PROGRAM, exById } from './types';

const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (header: string[], rows: unknown[][]) =>
  [header, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';

export async function workoutsCsv() {
  const [sessions, sets, settings] = await Promise.all([db.sessions.toArray(), db.sets.toArray(), getSettings()]);
  const who = (pid?: string) => (pid ? settings.partners.find(p => p.id === pid)?.name ?? 'Partner' : 'You');
  const byId = new Map(sessions.map(s => [s.id!, s]));
  const rows = sets
    .filter(s => byId.has(s.sessionId))
    .sort((a, b) => byId.get(a.sessionId)!.date.localeCompare(byId.get(b.sessionId)!.date) || a.timestamp - b.timestamp)
    .map(s => {
      const sess = byId.get(s.sessionId)!, ex = exById(s.exerciseId);
      return [sess.date, who(sess.partnerId), PROGRAM.workouts[sess.workoutId]?.name ?? sess.workoutId, ex?.name ?? s.exerciseId, s.setIndex + 1,
        ex && !hasWeight(ex) ? '' : s.weight, s.reps, s.rir == null ? '' : s.rir >= 4 ? '4+' : s.rir, ex?.perSide ? 'yes' : '', ex?.equip ?? '',
        !ex || !hasWeight(ex) || ex.kind === 'plyo' ? '' : Math.round(e1rm(s.weight, s.reps) * 10) / 10,
        sess.gameDay ? 'yes' : '', sess.deload ? 'yes' : '', new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })];
    });
  return toCsv(['date', 'person', 'workout', 'exercise', 'set', 'weight_lb', 'reps', 'reps_left', 'per_side', 'equipment', 'est_1rm_lb', 'game_day', 'deload', 'time'], rows);
}

export async function cardioCsv() {
  const rows = (await db.cardio.orderBy('date').toArray()).map(c => [c.date, ACTIVITIES[c.activity].name, c.minutes, c.distance ?? '', c.distance ? ACTIVITIES[c.activity].unit : '', c.sessionId != null ? 'after lifting' : 'standalone']);
  return toCsv(['date', 'activity', 'minutes', 'distance', 'unit', 'when'], rows);
}

export async function bodyweightCsv() {
  const rows = (await db.bodyweight.orderBy('date').toArray()).map(e => [e.date, e.lb]);
  return toCsv(['date', 'bodyweight_lb'], rows);
}

export async function proteinCsv() {
  const totals = await proteinByDate();
  const rest = new Map<string, Macros[]>();
  for (const f of await db.food.toArray()) rest.set(f.date, [...(rest.get(f.date) ?? []), f]);
  return toCsv(['date', 'protein_g', 'carbs_g', 'fat_g', 'kcal_logged'], [...totals].sort((a, b) => a[0].localeCompare(b[0])).map(([d, p]) => {
    const m = sum(rest.get(d) ?? []);
    return [d, p, m.carbs || '', m.fat || '', m.kcal || ''];
  }));
}

export async function foodCsv() {
  const rows = (await db.food.toArray()).sort((a, b) => a.timestamp - b.timestamp);
  return toCsv(['date', 'food', 'amount', 'protein_g', 'carbs_g', 'fat_g', 'kcal', 'source'],
    rows.map(f => [f.date, f.name, f.qty, f.protein, f.carbs, f.fat, f.kcal, f.source]));
}
