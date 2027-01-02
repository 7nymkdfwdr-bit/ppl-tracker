import { describe, expect, it } from 'vitest';
import { ALTS, GEAR_KEYS, SLOTS, type Gear } from './alts';
import { gymIdFor, gymLifts, gymSession, mainProgram, options } from './gyms';
import { DEFAULT_SETTINGS } from './db';
import { groups, hasWeight, nextWeight, plan, prefill } from './logic';
import { MUSCLE_MAP } from './muscles';
import { parseGearReply } from './gemini';
import { ALL_EXERCISES, PROGRAM, WORKOUT_IDS, exById, type Settings } from './types';

// repeatable pseudo-random gyms
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gyms: Gear[][] = [[], GEAR_KEYS, ['dumbbells'], ['dumbbells', 'bench', 'cables'], ['bands'], ...Array.from({ length: 400 }, () => { const p = rnd(); return GEAR_KEYS.filter(() => rnd() < p); })];

describe('other gyms', () => {
  it('covers every program lift and only points at known exercises', () => {
    expect(Object.keys(SLOTS).sort()).toEqual(ALL_EXERCISES.map(e => e.id).sort());
    for (const s of Object.values(SLOTS)) for (const a of s.order) expect(a === 'home' ? !!s.home : !!ALTS[a], a).toBe(true);
    for (const a of Object.values(ALTS)) for (const n of a.needs) for (const k of n ? n.split('+') : []) expect(GEAR_KEYS).toContain(k);
  });
  it('every stand-in trains a main muscle of the lift it replaces', () => {
    for (const [slot, s] of Object.entries(SLOTS)) for (const a of s.order) if (a !== 'home') expect(ALTS[a].p.some(m => MUSCLE_MAP[slot].p.includes(m)), `${a} for ${slot}`).toBe(true);
  });
  it('any gym: valid lifts, no repeats in a workout, same sets and effort', () => {
    for (const gear of gyms) for (const w of WORKOUT_IDS) {
      const ids = gymLifts(w, { gear, picks: {} }).flatMap(x => x.id ?? []);
      expect(new Set(ids.map(i => i.split('@')[0])).size).toBe(ids.length);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        const ex = exById(id)!, home = exById(id.split('@')[1] ?? id)!;
        expect(ex.sets).toBe(home.sets); expect(ex.rir).toBe(home.rir); expect(ex.min).toBeLessThan(ex.max);
      }
      for (const g of groups(plan(w, { gameDay: false, deload: false, short: false, lifts: ids }))) expect(g[g.length - 1].rest).not.toBe('superset');
    }
  });
  it('only offers what the gym has', () => {
    expect(options('bench', ['barbell', 'bench'])).not.toContain('bench'); // no rack
    expect(options('bench', ['dumbbells', 'bench'])[0]).toBe('dbbench@bench');
    expect(options('wpullup', [])).toEqual(['floorpull@wpullup']);
    expect(options('bbcurl', [])).toEqual([]); // no honest way to train it: left out
    expect(options('dbcurl', ['dumbbells', 'bench'])).not.toContain('inccurl@dbcurl');
  });
  it('hand picks win, and are ignored once the gear is gone', () => {
    const picks = { bench: 'chestpress@bench' };
    const at = (gear: Gear[]) => gymLifts('pushA', { gear, picks }).find(x => x.slot === 'bench')!.id;
    expect(at(['chestm', 'dumbbells', 'bench'])).toBe('chestpress@bench');
    expect(at(['dumbbells', 'bench'])).toBe('dbbench@bench');
  });
  it('stand-ins get sensible ranges and weight steps', () => {
    const ex = exById('dbbench@bench')!;
    expect([ex.min, ex.max]).toEqual([8, 12]);
    expect(nextWeight(ex, 50)).toBe(55);
    expect(nextWeight(exById('latraise@latraise')!, 20)).toBe(25);
    expect(prefill(exById('ohtri@ohtri')!, [], 0).weight).toBe(35);
    expect(hasWeight(exById('bandcurl@bbcurl')!)).toBe(false);
    expect(exById('nope@bench')).toBeUndefined();
  });
  it('home is untouched; today-only and main gym resolve correctly', () => {
    const g = { id: 'h', name: 'Hotel', gear: ['dumbbells'] as Gear[], picks: {} };
    const s: Settings = { ...DEFAULT_SETTINGS, gyms: [g] };
    expect(gymSession(s, '2027-01-04', 'pushA')).toEqual({});
    expect(mainProgram(s).pushA).toBe(PROGRAM.workouts.pushA.exercises);
    const day = { ...s, dayGym: { date: '2027-01-04', id: 'h' } };
    expect(gymSession(day, '2027-01-04', 'pushA').oneDay).toBe(true);
    expect(gymIdFor(day, '2027-01-05')).toBe('');
    const main = { ...s, mainGym: 'h' };
    expect(gymSession(main, '2027-01-04', 'pushA')).toMatchObject({ gym: 'Hotel' });
    expect(gymSession(main, '2027-01-04', 'pushA').oneDay).toBeUndefined();
    expect(gymSession({ ...main, dayGym: { date: '2027-01-04', id: '' } }, '2027-01-04', 'pushA')).toEqual({});
    expect(gymIdFor({ ...main, gyms: [] }, '2027-01-04')).toBe('');
  });
  it('photo reply: unknown equipment is dropped', () => {
    const reply = (o: unknown) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] });
    expect(parseGearReply(reply({ equipment: ['dumbbells', 'rocket', 'dumbbells', 5], notes: 'x' }))).toEqual({ gear: ['dumbbells'], notes: 'x' });
    expect(() => parseGearReply(reply({ equipment: [], notes: '' }))).toThrow(/Couldn't spot/);
  });
});
