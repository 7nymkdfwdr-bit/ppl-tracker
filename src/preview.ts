// Preview build only: fills the separate preview database with realistic sample training.
import { db, getSettings, saveSettings, wipeAll } from './db';
import { PROGRAM, type WorkoutId, type SetLog } from './types';
import { ymd } from './logic';

const START: Record<string, number> = {
  bench: 185, ohp: 115, dip: 25, latraise: 20, ohtri: 45, hlr: 0,
  wpullup: 25, bbrow: 155, bbcurl: 75, facepull: 0, hammer: 35, sapull: 0,
  squat: 245, rdl: 205, bss: 40, calfA: 50, crunch: 25,
  cgbp: 165, dbpress: 60, latraiseB: 20, wpushup: 25, skull: 30,
  chinup: 20, dbrow: 70, dbcurl: 30, reardelt: 20, latraiseC: 20, rollout: 0,
  fsquat: 185, nordic: 0, hipthrust: 225, latraiseL: 20, calfB: 50,
};
const ORDER: WorkoutId[] = ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'];

export async function loadSample() {
  await wipeAll();
  const s = await getSettings();
  const parker = { id: 'sample-partner', name: 'Partner' };
  await saveSettings({ ...s, partners: [parker] });
  const today = new Date(); today.setHours(12, 0, 0, 0);
  // Three weeks back to yesterday, Mon–Sat.
  let n = 0;
  for (let back = 21; back >= 1; back--) {
    const d = new Date(today); d.setDate(d.getDate() - back);
    if (d.getDay() === 0) continue;
    const date = ymd(d);
    const w = ORDER[(d.getDay() + 5) % 6];
    const week = Math.floor(n / 6); n++;
    const t0 = d.getTime() - 3 * 3600e3;
    const me = await db.sessions.add({ date, workoutId: w, gameDay: false, deload: false, completedAt: t0 + 3600e3, readiness: 'normal' });
    const pa = await db.sessions.add({ date, workoutId: w, gameDay: false, deload: false, completedAt: t0 + 3600e3, partnerId: parker.id, linkedTo: me });
    const sets: SetLog[] = [];
    PROGRAM.workouts[w].exercises.forEach((ex, ei) => {
      const base = START[ex.id] ?? 0;
      const step = ex.equip === 'barbell' ? 5 : ex.equip === 'dumbbell' ? 5 : 0;
      for (let i = 0; i < ex.sets; i++) {
        const ts = t0 + (ei * 6 + i) * 150e3;
        const reps = Math.min(ex.max, ex.min + week + (i === 0 ? 1 : 0));
        sets.push({ sessionId: me, exerciseId: ex.id, setIndex: i, weight: base + week * step, reps, timestamp: ts, rir: 2 });
        sets.push({ sessionId: pa, exerciseId: ex.id, setIndex: i, weight: Math.max(0, Math.round((base * 0.85 + week * step) / 5) * 5), reps: Math.max(ex.min, reps - 1), timestamp: ts + 60e3, rir: 2 });
      }
    });
    await db.sets.bulkAdd(sets);
    await db.bodyweight.put({ date, lb: Math.round((182 + (21 - back) * 0.05 + Math.sin(back) * 0.6) * 10) / 10 });
    await db.protein.add({ date, grams: 150 + ((back * 7) % 30) });
  }
  const t = ymd(today);
  await db.bodyweight.put({ date: t, lb: 183.2 });
  const now = Date.now();
  await db.food.bulkAdd([
    { date: t, name: 'Eggs + toast', qty: '1 serving', source: 'meal', protein: 32, carbs: 45, fat: 22, kcal: 506, timestamp: now - 5 * 3600e3 },
    { date: t, name: 'Chicken rice bowl', qty: '1 serving', source: 'meal', protein: 52, carbs: 95, fat: 14, kcal: 714, timestamp: now - 2 * 3600e3 },
  ]);
  await db.meals.bulkAdd([
    { name: 'Eggs + toast', protein: 32, carbs: 45, fat: 22, kcal: 506 },
    { name: 'Chicken rice bowl', protein: 52, carbs: 95, fat: 14, kcal: 714 },
  ]);
}
