import { describe, expect, it } from 'vitest';
import { dayKind, heavy, isChallenge, isLight, pushPlan } from './push';
import { exById } from './types';
import type { SessionPerf } from './logic';
const bench = exById('bench')!, lat = exById('latraise')!, squat = exById('squat')!, pull = exById('wpullup')!, hlr = exById('hlr')!;
const perf = (n: number, w: number, reps: number[], rir?: number | (number | undefined)[], light = false): SessionPerf => ({ sessionId: n, date: `2026-12-${10 + n}`, light,
  sets: reps.map((r, i) => ({ sessionId: n, exerciseId: 'x', setIndex: i, weight: w, reps: r, timestamp: i, rir: Array.isArray(rir) ? rir[i] : rir })) });
const targets = (p: ReturnType<typeof pushPlan>, n = 3) => [...Array(n)].map((_, i) => { const t = p.at(i); return `${t.weight}x${t.reps}`; });

describe('push mode', () => {
  it('asks for one more rep than last time', () => {
    const p = pushPlan(bench, [perf(1, 185, [7, 7, 6])], 'push');
    expect(targets(p)).toEqual(['185x8', '185x7', '185x6']);
    expect(p.status.text).toBe('Beat last time: 185 × 8, 7, 6.');
  });
  it('raises every set that had spare reps, matches sets that went too far', () => {
    expect(targets(pushPlan(bench, [perf(1, 185, [6, 6, 6], [3, 3, 0])], 'push'))).toEqual(['185x7', '185x7', '185x6']);
    expect(pushPlan(bench, [perf(1, 185, [6, 6, 5], 0)], 'push').status.text).toMatch(/^Match/);
  });
  it('too easy → heavier next time, only when the jump is manageable', () => {
    expect(pushPlan(bench, [perf(1, 185, [6, 6, 6], 3)], 'push').status).toMatchObject({ kind: 'add', next: 190 });
    expect(pushPlan(bench, [perf(1, 185, [6, 6, 6], [3, 3, undefined])], 'push').status.kind).toBe('hold');
    expect(pushPlan(lat, [perf(1, 20, [12, 12, 12, 12], 3)], 'push').status.kind).toBe('hold'); // 20 → 30 is too big
    expect(pushPlan(pull, [perf(1, 0, [6, 6, 6], 4)], 'push').status).toMatchObject({ kind: 'add', next: 5 });
  });
  it('top of the range still adds weight', () => { expect(targets(pushPlan(bench, [perf(1, 185, [8, 8, 8])], 'push'))).toEqual(['190x5', '190x5', '190x5']); });
  it('light days do not lower weights or cause a stall', () => {
    const h = [perf(1, 185, [7, 7, 6]), perf(2, 165, [8, 8, 8], 2, true), perf(3, 185, [5, 5], 3, true)];
    expect(targets(pushPlan(bench, h, 'push'))[0]).toBe('185x8');
    expect(heavy([perf(2, 165, [8], 2, true)])).toHaveLength(1);
    expect(isLight({ deload: false, gameDay: false, readiness: 'beat' })).toBe(true);
    expect(isLight({ deload: false, gameDay: false, readiness: 'beat', partnerId: 'p' })).toBe(false);
  });
  it('fresh pushes every set of the first lift only', () => {
    expect(targets(pushPlan(squat, [perf(1, 245, [6, 6, 6], 2)], 'fresh', true))).toEqual(['245x7', '245x7', '245x7']);
    expect(targets(pushPlan(squat, [perf(1, 245, [6, 6, 6], 2)], 'fresh', false))).toEqual(['245x7', '245x6', '245x6']);
  });
  it('school day matches last time', () => { expect(targets(pushPlan(bench, [perf(1, 185, [7, 7, 6])], 'school'))).toEqual(['185x7', '185x7', '185x6']); });
  it('light beats school beats fresh', () => {
    const s = { deload: false, gameDay: false };
    expect(dayKind({ ...s, readiness: 'beat', school: true })).toBe('light');
    expect(dayKind({ ...s, readiness: 'fresh', school: true })).toBe('school');
    expect(dayKind({ ...s, readiness: 'beat' }, true)).toBe('push');
  });
  it('challenge set: last set of small lifts only', () => {
    expect(isChallenge(lat, 3, 4, 'push')).toBe(true); expect(isChallenge(lat, 2, 4, 'push')).toBe(false);
    for (const id of ['bench', 'squat', 'ohp', 'rdl', 'skull', 'ohtri', 'nordic', 'dbpress']) expect(isChallenge(exById(id)!, 2, 3, 'fresh')).toBe(false);
    expect(isChallenge(lat, 3, 4, 'school')).toBe(false); expect(isChallenge(lat, 3, 4, 'light')).toBe(false);
  });
  it('bodyweight targets read as reps; first time still works', () => {
    expect(pushPlan(hlr, [perf(1, 0, [10, 9, 8])], 'push').status.text).toBe('Beat last time: 11, 9, 8 reps.');
    expect(pushPlan(bench, [], 'push').status.kind).toBe('new');
  });
  it('worked up in weight → starts at the weight reached, unless it was too heavy', () => {
    const up = (rir?: number, reps = 6): SessionPerf => { const p = perf(1, 135, [7, 7, reps]); [135, 140, 145].forEach((w, i) => { p.sets[i].weight = w; }); p.sets[2].rir = rir; return p; };
    expect(targets(pushPlan(bench, [up(2)], 'push'))).toEqual(['145x6', '145x6', '145x6']);
    expect(pushPlan(bench, [up(0)], 'push').at(0).weight).toBe(135);
    expect(pushPlan(bench, [up(1, 4)], 'push').at(0).weight).toBe(135);
    expect(pushPlan(bench, [up(2)], 'school').at(0).weight).toBe(135);
  });
});
