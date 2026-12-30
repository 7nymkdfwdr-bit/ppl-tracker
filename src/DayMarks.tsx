import type { Settings } from './types';

/** Trained outside this program. A marked day counts for streaks only; it holds no lifts or weights. */
const KINDS = [['awayDates', 'Out of town workout'], ['schoolDates', 'School workout']] as const;
export const markedDates = (s: Settings) => [...new Set(KINDS.flatMap(([k]) => s[k]))];

/** Buttons to mark a day, or the mark with Undo once it's set. */
export default function DayMarks({ date, settings, update, offer }: { date: string; settings: Settings; update: (p: Partial<Settings>) => Promise<void>; offer: boolean }) {
  const set = KINDS.filter(([k]) => settings[k].includes(date));
  if (set.length) return <>{set.map(([k, label]) => (
    <div key={k} className="away-note"><span><b>{label}</b><small>Streak kept. Weights unchanged.</small></span><button className="btn" onClick={() => update({ [k]: settings[k].filter(d => d !== date) })}>Undo</button></div>
  ))}</>;
  if (!offer) return null;
  return <div className="quick two">{KINDS.map(([k, label]) => <button key={k} className="btn" onClick={() => update({ [k]: [...settings[k], date] })}>{label}</button>)}</div>;
}
