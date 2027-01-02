// Push Mode: asks for a little more than last time, and keeps light days from lowering your weights.
import { hasWeight, nextWeight, parseRir, prefill, progression, topWeight, type SessionPerf, type Status } from './logic';
import type { Exercise, Session } from './types';

/** Days that say nothing about your real strength: deload, "beat up" (yours only), game-day legs. */
export const isLight = (s: Pick<Session, 'deload' | 'gameDay' | 'readiness' | 'partnerId'>) =>
  !!s.deload || !!s.gameDay || (s.readiness === 'beat' && !s.partnerId);

/** Small lifts that are safe to take all the way on the last set. No squats, presses, nordics or anything over the face. */
const CHALLENGE = new Set(['latraise', 'latraiseB', 'latraiseC', 'latraiseL', 'hammer', 'dbcurl', 'reardelt', 'facepull', 'sapull', 'hlr', 'crunch', 'calfA', 'calfB']);
export const isChallenge = (ex: Exercise, setIndex: number, sets: number, day: Day) =>
  day !== 'light' && day !== 'school' && CHALLENGE.has(ex.id.split('@')[1] ?? ex.id) && !ex.id.startsWith('pullover@') && setIndex === sets - 1;

/** push: beat last time. fresh: a tougher target on the first lift. school: match last time. light: deload, beat up or game day. */
export type Day = 'push' | 'fresh' | 'school' | 'light';
export function dayKind(s: Pick<Session, 'deload' | 'gameDay' | 'readiness' | 'school'>, partner = false): Day {
  if (s.deload || s.gameDay || (!partner && s.readiness === 'beat')) return 'light';
  if (s.school) return 'school';
  return !partner && s.readiness === 'fresh' ? 'fresh' : 'push';
}

/** Sessions to judge progress from: skip light ones unless that's all there is. */
export function heavy(history: SessionPerf[]): SessionPerf[] {
  const h = history.filter(p => p.sets.length), hv = h.filter(p => !p.light);
  return hv.length ? hv : h;
}

/** Every set rated 3+ reps left, at one weight, inside the rep range, and the next weight should still allow the minimum reps. */
function tooEasy(ex: Exercise, last: SessionPerf): number | null {
  const w = topWeight(last), t = parseRir(ex.rir), nw = nextWeight(ex, w);
  if (!t || nw === null || last.sets.length < Math.min(2, ex.sets)) return null;
  if (!last.sets.every(s => s.weight === w && s.reps >= ex.min && s.rir != null && s.rir >= 3)) return null;
  if (ex.equip.startsWith('bodyweight')) return nw; // logged weight leaves out the body, so a small jump is a small jump
  const canDo = Math.min(...last.sets.map(s => 30 * ((w * (1 + (s.reps + s.rir!) / 30)) / nw - 1)));
  return canDo - t[0] >= ex.min ? nw : null;
}

export interface Target { weight: number; reps: number }
export interface PushPlan { status: Status; at: (setIndex: number) => Target }

export function pushPlan(ex: Exercise, history: SessionPerf[], day: Day, firstLift = false): PushPlan {
  const h = heavy(history), st = progression(ex, h), last = h[h.length - 1];
  const plain = (i: number) => prefill(ex, h, i);
  if (!last || ex.kind === 'plyo') return { status: st, at: plain };
  if (day === 'light') return { status: { kind: 'info', text: 'Light day: stay easy. It won\'t lower your next weights.' }, at: plain };
  if (st.kind === 'add') return { status: st, at: plain };
  const easy = tooEasy(ex, last);
  if (easy !== null) return { status: { kind: 'add', text: `Last time was too easy → ${easy} lb.`, next: easy }, at: () => ({ weight: easy, reps: ex.min }) };

  const sets = [...last.sets].sort((a, b) => a.setIndex - b.setIndex);
  const [lo, hi] = parseRir(ex.rir) ?? [0, 0];
  // Worked up in weight last time and handled it: start there instead of at the bottom again.
  const end = sets[sets.length - 1];
  if (day !== 'school' && end.weight > sets[0].weight && end.weight === topWeight(last) && end.reps >= ex.min && (end.rir == null || end.rir >= lo))
    return { status: { kind: 'add', text: `You worked up to ${end.weight} lb last time. Start there.`, next: end.weight }, at: () => ({ weight: end.weight, reps: end.reps }) };
  let raised = false;
  const reps = sets.map(s => {
    if (day === 'school' || s.reps >= ex.max || (s.rir != null && s.rir < lo)) return s.reps;
    const spare = s.rir != null && s.rir > hi;
    if (raised && !spare && !(day === 'fresh' && firstLift)) return s.reps;
    raised = true;
    return s.reps + 1;
  });
  const at = (i: number): Target => {
    const k = sets.findIndex(s => s.setIndex === i), j = k < 0 ? sets.length - 1 : k;
    return { weight: sets[j].weight, reps: reps[j] };
  };
  const one = new Set(sets.map(s => s.weight)).size === 1;
  const goal = !hasWeight(ex) || sets.every(s => !s.weight) ? reps.join(', ') + ' reps' : one ? `${sets[0].weight} × ${reps.join(', ')}` : sets.map((s, i) => `${s.weight}×${reps[i]}`).join(', ');
  if (day === 'school') return { status: { kind: 'hold', text: `School day: match ${goal}.` }, at };
  if (!raised) return { status: { kind: 'hold', text: `Match ${goal}. Last time was all you had.` }, at };
  return { status: st.kind === 'stalled' ? { kind: 'stalled', text: `Stalled. Go for ${goal}, or take a deload.` } : { kind: 'hold', text: `Beat last time: ${goal}.` }, at };
}
