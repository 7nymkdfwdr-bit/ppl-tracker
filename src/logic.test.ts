import { describe, it, expect } from 'vitest';
import { plan, progression, prefill, groups, weeklyTrend, scheduledWorkout, type SessionPerf } from './logic';
import { exById } from './types';

const perf = (id: number, sets: [number, number][], date = '2026-12-0' + id): SessionPerf => ({
  sessionId: id, date, sets: sets.map(([weight, reps], i) => ({ sessionId: id, exerciseId: 'x', setIndex: i, weight, reps, timestamp: 0 })),
});

describe('schedule', () => {
  it('Monday is Push A with 6 exercises', () => {
    expect(scheduledWorkout('2026-12-21')).toBe('pushA');
    expect(plan('pushA', { gameDay: false, deload: false, short: false })).toHaveLength(6);
    expect(scheduledWorkout('2026-12-27')).toBe('rest');
  });
});

describe('plan', () => {
  it('game day on Legs B drops Nordics, 2 sets @ 3 RIR', () => {
    const p = plan('legsB', { gameDay: true, deload: false, short: false });
    expect(p.map(e => e.id)).not.toContain('nordic');
    expect(p.every(e => e.sets === 2 && e.rir === '3')).toBe(true);
  });
  it('game day ignored on non-legs', () => {
    expect(plan('pushA', { gameDay: true, deload: false, short: false })[0].sets).toBe(3);
  });
  it('deload halves sets rounded up, 3 RIR', () => {
    const p = plan('pushB', { gameDay: false, deload: true, short: false });
    expect(p.find(e => e.id === 'latraiseB')!.sets).toBe(2);
    expect(p.find(e => e.id === 'cgbp')!.sets).toBe(2);
    expect(p.every(e => e.rir === '3')).toBe(true);
  });
  it('short on time drops last superset pair', () => {
    const ids = plan('pushA', { gameDay: false, deload: false, short: true }).map(e => e.id);
    expect(ids).toEqual(['bench', 'ohp', 'dip', 'latraise']);
    expect(plan('pullA', { gameDay: false, deload: false, short: true }).map(e => e.id)).not.toContain('hammer');
  });
  it('groups supersets', () => {
    expect(groups(plan('pushA', { gameDay: false, deload: false, short: false })).map(g => g.length)).toEqual([1, 1, 2, 2]);
  });
});

describe('progression', () => {
  const bench = exById('bench')!, lat = exById('latraise')!, ohtri = exById('ohtri')!;
  it('all sets at max → add 5 lb on barbell, prefilled', () => {
    const h = [perf(1, [[135, 8], [135, 8], [135, 8]])];
    expect(progression(bench, h)).toMatchObject({ kind: 'add', next: 140 });
    expect(prefill(bench, h, 0)).toEqual({ weight: 140, reps: 5 });
  });
  it('dumbbell → next owned pair', () => {
    expect(progression(lat, [perf(1, [[20, 20], [20, 20], [20, 20]])])).toMatchObject({ kind: 'add', next: 30 });
    expect(progression(lat, [perf(1, [[30, 20], [30, 20], [30, 20]])]).text).toMatch(/Max DB/);
    expect(progression(ohtri, [perf(1, [[30, 15], [30, 15], [30, 15]])])).toMatchObject({ next: 35 });
  });
  it('more reps at same weight → hold', () => {
    expect(progression(bench, [perf(1, [[135, 6], [135, 6], [135, 5]]), perf(2, [[135, 7], [135, 6], [135, 5]])]).kind).toBe('hold');
  });
  it('two straight sessions with no gain → stalled', () => {
    const s = [[135, 6], [135, 6], [135, 5]] as [number, number][];
    expect(progression(bench, [perf(1, s), perf(2, s)]).kind).toBe('hold');
    expect(progression(bench, [perf(1, s), perf(2, s), perf(3, s)]).kind).toBe('stalled');
  });
});

describe('bodyweight', () => {
  it('flags fast gain', () => {
    const e = [...Array(14)].map((_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, lb: 170 + i * 0.2 }));
    const t = weeklyTrend(e, '2026-12-14')!;
    expect(t.change).toBeCloseTo(1.4);
    expect(t.flag).toMatch(/less/);
  });
});

import { loadBar, warmups, DEFAULT_PLATES } from './plates';
describe('plates', () => {
  it('loads 135 as one 45 per side', () => {
    expect(loadBar(135, 45, DEFAULT_PLATES)).toMatchObject({ perSide: [45], exact: true });
  });
  it('loads 140 as 45 + 2.5 per side', () => {
    expect(loadBar(140, 45, DEFAULT_PLATES).perSide).toEqual([45, 2.5]);
  });
  it('reports closest when inventory runs out', () => {
    const r = loadBar(500, 45, DEFAULT_PLATES);
    expect(r.exact).toBe(false);
    expect(r.total).toBe(45 + 2 * (45 + 25 + 10 + 5 + 2.5));
  });
  it('uses multiple of one size when it has them', () => {
    expect(loadBar(225, 45, [{ lb: 45, count: 4 }]).perSide).toEqual([45, 45]);
  });
  it('below bar', () => { expect(loadBar(30, 45, DEFAULT_PLATES).belowBar).toBe(true); });
  it('warm-ups at 50% and 75%', () => { expect(warmups(185, 45)).toEqual([90, 135]); });
});

import { MUSCLE_MAP, plannedWeek, loggedSets, weekStart } from './muscles';
import { ALL_EXERCISES } from './types';
describe('muscles', () => {
  it('every exercise is mapped', () => { expect(ALL_EXERCISES.filter(e => !MUSCLE_MAP[e.id])).toEqual([]); });
  it('planned week: chest = bench 3 + dip 3 + cgbp 3 + wpushup 3', () => { expect(plannedWeek().Chest).toBe(12); });
  it('logged: 3 bench sets → chest 3, triceps 1.5', () => {
    const sets = [0, 1, 2].map(i => ({ sessionId: 1, exerciseId: 'bench', setIndex: i, weight: 135, reps: 8, timestamp: 0 }));
    const t = loggedSets(sets, () => '2026-12-21', '2026-12-21', '2026-12-27');
    expect(t.Chest).toBe(3); expect(t.Triceps).toBe(1.5);
    expect(loggedSets(sets, () => '2026-12-20', '2026-12-21', '2026-12-27').Chest).toBe(0);
  });
  it('week starts Monday', () => { expect(weekStart('2026-12-27')).toBe('2026-12-21'); expect(weekStart('2026-12-21')).toBe('2026-12-21'); });
});

import { workoutStreak, weekStreak, proteinStreak } from './streaks';
import { toCsv } from './csv';
describe('streaks', () => {
  // Mon 2026-12-14 .. Sat 12-19 all done, Sun rest, Mon 12-21 done
  const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
  it('rest days skip, today pending does not break', () => {
    expect(workoutStreak(new Set([...week, '2026-12-21']), '2026-12-21')).toEqual({ current: 7, longest: 7 });
    expect(workoutStreak(new Set(week), '2026-12-21')).toEqual({ current: 6, longest: 6 });
    expect(workoutStreak(new Set(week), '2026-12-22')).toEqual({ current: 0, longest: 6 });
  });
  it('missed training day breaks', () => {
    expect(workoutStreak(new Set(['2026-12-14', '2026-12-16']), '2026-12-16')).toEqual({ current: 1, longest: 1 });
  });
  it('perfect weeks', () => {
    expect(weekStreak(new Set(week), '2026-12-21')).toEqual({ current: 1, longest: 1 });
    expect(weekStreak(new Set(week), '2026-12-28')).toEqual({ current: 0, longest: 1 });
  });
  it('protein', () => {
    const t = new Map([['2026-12-19', 160], ['2026-12-20', 170], ['2026-12-21', 40]]);
    expect(proteinStreak(t, '2026-12-21')).toEqual({ current: 2, longest: 2 });
    expect(proteinStreak(t, '2026-12-22')).toEqual({ current: 0, longest: 2 });
  });
});
describe('csv', () => {
  it('escapes commas and quotes', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'say "hi"']])).toBe('a,b\r\n"x,y","say ""hi"""\r\n');
  });
});

import { conditioningFor, SWIM_BACK } from './logic';
describe('conditioning', () => {
  const o = { gameWindow: false, deload: false, short: false };
  it('Thursday has rotational throws and rope intervals', () => {
    const c = conditioningFor('pushB', o);
    expect(c.plyo[0].id).toBe('mbrot');
    expect(c.cardio).toMatchObject({ activity: 'rope', intensity: 'intervals', intervals: { rounds: 8 } });
  });
  it('game window: no plyos, easy optional cardio, no rope intervals', () => {
    const c = conditioningFor('pushB', { ...o, gameWindow: true });
    expect(c.plyo).toEqual([]);
    expect(c.cardio).toMatchObject({ activity: 'bike', intensity: 'easy', optional: true, minutes: 8 });
    expect(c.cardio!.intervals).toBeUndefined();
  });
  it('deload halves plyo sets and cardio', () => {
    const c = conditioningFor('pullB', { ...o, deload: true });
    expect(c.plyo[0].sets).toBe(1); expect(c.cardio!.minutes).toBe(10);
  });
  it('short on time drops cardio, keeps plyos', () => {
    const c = conditioningFor('legsA', { ...o, short: true });
    expect(c.cardio).toBeNull(); expect(c.plyo).toHaveLength(1);
  });
  it('rest day: optional easy cardio only', () => {
    expect(conditioningFor('rest', o)).toMatchObject({ plyo: [], cardio: { optional: true } });
  });
});

import { nextSetAdvice, parseRir, readinessWeight } from './logic';
describe('in-workout coaching', () => {
  const bench = exById('bench')!, lat = exById('latraise')!, hlr = exById('hlr')!;
  it('parses RIR targets', () => { expect(parseRir('1-2')).toEqual([1, 2]); expect(parseRir('2')).toEqual([2, 2]); expect(parseRir('fast')).toBeNull(); });
  it('easy set → go up 5 lb', () => {
    expect(nextSetAdvice(bench, '1-2', 135, 6, 4)).toMatchObject({ dir: 'up', weight: 140 });
    expect(nextSetAdvice(bench, '1-2', 135, 8, 2)).toMatchObject({ dir: 'up', weight: 140, reps: 6 });
  });
  it('on target → same', () => { expect(nextSetAdvice(bench, '1-2', 135, 6, 2)).toMatchObject({ dir: 'same', weight: 135, reps: 6 }); });
  it('to failure or short of range → go down', () => {
    expect(nextSetAdvice(bench, '1-2', 135, 6, 0)).toMatchObject({ dir: 'down', weight: 130, reps: 5 });
    expect(nextSetAdvice(bench, '1-2', 135, 4, 1)).toMatchObject({ dir: 'down', weight: 130 });
  });
  it('dumbbells move between owned pairs; max DB → add reps', () => {
    expect(nextSetAdvice(lat, '0-1', 15, 20, 3)).toMatchObject({ dir: 'up', weight: 20 });
    expect(nextSetAdvice(lat, '0-1', 30, 20, 3)!.text).toMatch(/heaviest dumbbell/);
    expect(nextSetAdvice(lat, '0-1', 20, 10, 0)).toMatchObject({ dir: 'down', weight: 15 });
  });
  it('bodyweight-only: advice by reps, weight unchanged', () => {
    expect(nextSetAdvice(hlr, '0-1', 0, 15, 4)).toMatchObject({ dir: 'up', weight: 0 });
  });
  it('plyo gets no advice', () => { expect(nextSetAdvice(exById('boxjump')!, 'fast', 20, 3, 2)).toBeNull(); });
  it('beat-up day starts ~10% lighter', () => {
    expect(readinessWeight(bench, 185)).toBe(165);
    expect(readinessWeight(bench, 50)).toBe(45);
    expect(readinessWeight(lat, 20)).toBe(15);
  });
  it('V-taper changes', () => {
    expect(plan('pullA', { gameDay: false, deload: false, short: false }).map(e => e.id)).toContain('sapull');
    expect(plan('pullB', { gameDay: false, deload: false, short: false }).map(e => e.id)).not.toContain('bandcurl');
    expect(plannedWeek()['Side delts']).toBe(17);
    expect(plannedWeek().Back).toBe(15);
  });
});

import { parseOff, scale, sum, kcalFrom, validBarcode } from './food';
describe('food', () => {
  const off = (n: object, extra: object = {}) => ({ status: 1, product: { product_name: 'Greek Yogurt', brands: 'Fage, Other', nutriments: n, ...extra } });
  it('parses per-serving and per-100g', () => {
    const p = parseOff(off({ proteins_100g: 10, carbohydrates_100g: 4, fat_100g: 0, 'energy-kcal_100g': 59, proteins_serving: 17, carbohydrates_serving: 6.8, fat_serving: 0, 'energy-kcal_serving': 100 }, { serving_size: '170 g', serving_quantity: 170 }), '0689544001737')!;
    expect(p).toMatchObject({ name: 'Greek Yogurt', brand: 'Fage', servingG: 170, perServing: { protein: 17, kcal: 100 }, per100: { protein: 10 } });
  });
  it('derives serving from per-100g + serving quantity; kJ → kcal', () => {
    const p = parseOff(off({ proteins_100g: 20, carbohydrates_100g: 50, fat_100g: 10, 'energy-kj_100g': 1674 }, { serving_quantity: '50' }), '1')!;
    expect(p.per100!.kcal).toBe(400);
    expect(p.perServing).toEqual({ protein: 10, carbs: 25, fat: 5, kcal: 200 });
  });
  it('not found / no nutrition → null', () => {
    expect(parseOff({ status: 0 }, '1')).toBeNull();
    expect(parseOff(off({}), '1')).toBeNull();
  });
  it('math helpers', () => {
    expect(scale({ protein: 17, carbs: 6.8, fat: 0, kcal: 100 }, 1.5)).toEqual({ protein: 25.5, carbs: 10.2, fat: 0, kcal: 150 });
    expect(sum([{ protein: 1.25, carbs: 0, fat: 0, kcal: 5 }, { protein: 2, carbs: 1, fat: 1, kcal: 10 }])).toMatchObject({ protein: 3.3, kcal: 15 });
    expect(kcalFrom(40, 50, 10)).toBe(450);
    expect(validBarcode('0689544001737')).toBe(true); expect(validBarcode('12ab')).toBe(false);
  });
});
import { normBarcode } from './food';
it('UPC-A normalizes to EAN-13', () => { expect(normBarcode('689544001737')).toBe('0689544001737'); expect(normBarcode('0689544001737')).toBe('0689544001737'); expect(normBarcode('12345670')).toBe('12345670'); });
import { rankModels, parsePhotoReply } from './gemini';
describe('gemini', () => {
  it('ranks Flash models: stable newest first, lite last, skips image/tts', () => {
    const g = (n: string) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] });
    expect(rankModels([g('gemini-3.6-flash'), g('gemini-3.8-flash-lite'), g('gemini-3.8-flash'), g('gemini-3.9-flash-preview'), g('gemini-3.8-flash-image'), g('gemini-3.8-pro'), g('gemini-3.8-flash-tts'),
      { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] }]))
      .toEqual(['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.9-flash-preview', 'gemini-3.8-flash-lite']);
    expect(rankModels([g('gemini-3.8-flash'), g('gemini-flash-latest')])[0]).toBe('gemini-flash-latest');
  });
  it('parses reply, fills kcal, drops junk', () => {
    const r = parsePhotoReply({ candidates: [{ content: { parts: [{ text: '```json\n{"items":[{"name":"Grilled chicken breast","grams":170,"protein":53,"carbs":0,"fat":6,"kcal":0},{"name":"","grams":10},{"name":"Rice","grams":"200","protein":5.4,"carbs":56,"fat":0.6,"kcal":260}],"notes":"rice hard to judge"}\n```' }] } }] });
    expect(r.items).toHaveLength(2);
    expect(r.items[0]).toMatchObject({ grams: 170, kcal: 266 });
    expect(r.items[1]).toMatchObject({ name: 'Rice', grams: 200, kcal: 260 });
    expect(r.notes).toBe('rice hard to judge');
  });
  it('throws on empty / bad JSON', () => {
    expect(() => parsePhotoReply({ candidates: [{ content: { parts: [{ text: '{"items":[]}' }] } }] })).toThrow(/No food/);
    expect(() => parsePhotoReply({ candidates: [{ content: { parts: [{ text: 'nope' }] } }] })).toThrow(/Couldn't read/);
  });
});
import { macroTargets, macroAdjustment } from './logic';
describe('macro targets', () => {
  const auto = { mode: 'auto' as const, adjust: 0, kcal: 0, carbs: 0, fat: 0 };
  it('auto from bodyweight: 180 lb', () => {
    const t = macroTargets(auto, 180)!;
    expect(t).toMatchObject({ protein: 165, fat: 85, carbs: 405, auto: true });
    expect(t.kcal).toBe(165 * 4 + 405 * 4 + 85 * 9); // 3045
    expect(t.fat * 9 / t.kcal).toBeGreaterThan(0.2); expect(t.carbs / (180 / 2.2046)).toBeGreaterThan(4.9);
  });
  it('adjust splits ~75/25 carbs/fat, fat stays 25%', () => {
    const t = macroTargets({ ...auto, adjust: 150 }, 180)!;
    expect(t).toMatchObject({ fat: 90, carbs: 435 });
    expect(t.fat * 9 / t.kcal).toBeGreaterThan(0.24);
  });
  it('no bodyweight → null; manual → user numbers', () => {
    expect(macroTargets(auto, null)).toBeNull();
    expect(macroTargets({ mode: 'manual', adjust: 0, kcal: 2800, carbs: 350, fat: 80 }, null)).toMatchObject({ kcal: 2800, carbs: 350, fat: 80, protein: 165, auto: false });
  });
  it('weekly adjustment from trend, max once a week', () => {
    expect(macroAdjustment(0.1, undefined, '2026-12-21')!.kcal).toBe(150);
    expect(macroAdjustment(-0.3, undefined, '2026-12-21')!.kcal).toBe(250);
    expect(macroAdjustment(0.8, undefined, '2026-12-21')!.kcal).toBe(-150);
    expect(macroAdjustment(0.35, undefined, '2026-12-21')).toBeNull();
    expect(macroAdjustment(0.1, '2026-12-18', '2026-12-21')).toBeNull();
    expect(macroAdjustment(0.1, '2026-12-14', '2026-12-21')!.kcal).toBe(150);
    expect(macroAdjustment(null, undefined, '2026-12-21')).toBeNull();
  });
});
import { parseUsdaFood } from './usda';
import { per100FromServing, forGrams } from './food';
describe('weighed foods', () => {
  it('label per serving → per 100 g → any weight', () => {
    const per = per100FromServing({ protein: 26, carbs: 0, fat: 3, kcal: 130 }, 112);
    expect(per).toEqual({ protein: 23.2, carbs: 0, fat: 2.7, kcal: 116 });
    expect(forGrams(per, 200)).toEqual({ protein: 46.4, carbs: 0, fat: 5.4, kcal: 232 });
  });
  it('parses USDA search food: SR Legacy kcal 208', () => {
    const h = parseUsdaFood({ fdcId: 171477, description: 'CHICKEN, BROILERS OR FRYERS, BREAST, MEAT ONLY, COOKED, ROASTED', dataType: 'SR Legacy', foodNutrients: [
      { nutrientNumber: '203', unitName: 'G', value: 31 }, { nutrientNumber: '204', unitName: 'G', value: 3.57 }, { nutrientNumber: '205', unitName: 'G', value: 0 }, { nutrientNumber: '208', unitName: 'KCAL', value: 165 }, { nutrientNumber: '268', unitName: 'kJ', value: 690 }] })!;
    expect(h).toMatchObject({ fdcId: 171477, name: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted', per100: { protein: 31, fat: 3.6, carbs: 0, kcal: 165 } });
  });
  it('Foundation food without 208 uses Atwater energy; no macros → null', () => {
    const h = parseUsdaFood({ fdcId: 1, description: 'Rice, white, cooked', foodNutrients: [{ nutrientNumber: '203', value: 2.7 }, { nutrientNumber: '204', value: 0.3 }, { nutrientNumber: '205', value: 28 }, { nutrientNumber: '958', unitName: 'KCAL', value: 130 }] })!;
    expect(h.per100.kcal).toBe(130);
    expect(parseUsdaFood({ fdcId: 2, description: 'Water', foodNutrients: [] })).toBeNull();
  });
});

describe('swim pause until March', () => {
  const o = { gameWindow: false, deload: false, short: false };
  it('swaps swims before March 1, restores after', () => {
    expect(conditioningFor('pullA', { ...o, date: '2026-12-22' }).cardio).toMatchObject({ activity: 'bike', minutes: 15, intensity: 'easy' });
    expect(conditioningFor('rest', { ...o, date: '2027-02-28' }).cardio).toMatchObject({ activity: 'walk', optional: true });
    expect(conditioningFor('pullA', { ...o, date: SWIM_BACK }).cardio).toMatchObject({ activity: 'swim' });
    expect(conditioningFor('pushA', { ...o, date: '2026-12-22' }).cardio).toMatchObject({ activity: 'run' });
  });
});
