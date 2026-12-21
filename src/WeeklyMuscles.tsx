import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { addDays, fmtDate, ymd } from './logic';
import { MUSCLES, loggedSets, plannedWeek, weekStart } from './muscles';
import { Card } from './ui';

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default function WeeklyMuscles({ person = '' }: { person?: string }) {
  const thisWeek = weekStart(ymd());
  const [from, setFrom] = useState(thisWeek);
  const to = addDays(from, 6);
  const data = useLiveQuery(async () => {
    const [sessions, sets] = await Promise.all([db.sessions.where('date').between(from, to, true, true).toArray(), db.sets.toArray()]);
    const dates = new Map(sessions.filter(s => (s.partnerId ?? '') === person).map(s => [s.id!, s.date]));
    return loggedSets(sets, id => dates.get(id), from, to);
  }, [from, to, person]);
  const plan = plannedWeek();
  const scale = Math.max(...MUSCLES.map(m => Math.max(plan[m], data?.[m] ?? 0)));
  const total = data ? MUSCLES.reduce((a, m) => a + data[m], 0) : 0;

  return (
    <Card>
      <div className="cal-head">
        <button className="x" aria-label="Previous week" onClick={() => setFrom(addDays(from, -7))}>‹</button>
        <h2>Weekly sets per muscle</h2>
        <button className="x" aria-label="Next week" disabled={from >= thisWeek} onClick={() => setFrom(addDays(from, 7))}>›</button>
      </div>
      <p className="muted small">{from === thisWeek ? 'This week' : 'Week'} · {fmtDate(from)} – {fmtDate(to)}</p>
      <ul className="msets">
        {MUSCLES.map(m => {
          const v = data?.[m] ?? 0, p = plan[m];
          return (
            <li key={m}>
              <span className="mn">{m}</span>
              <span className="mbar" aria-hidden>
                <i className="plan" style={{ width: (p / scale) * 100 + '%' }} />
                <i className={'done' + (v >= p ? ' full' : '')} style={{ width: (v / scale) * 100 + '%' }} />
              </span>
              <span className="mv"><b>{fmt(v)}</b>/{fmt(p)}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted small">Logged / planned for a full program week. Main muscle = 1 per set, helper muscle = ½ (e.g. bench: chest 1, triceps ½). {fmt(total)} muscle-sets logged.</p>
    </Card>
  );
}
