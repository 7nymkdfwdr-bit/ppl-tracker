import { useState } from 'react';
import { useHistory } from './hooks';
import { bestE1rm, fmtDate, hasWeight, progression, topWeight, totalReps } from './logic';
import { PROGRAM, WORKOUT_IDS, exById } from './types';
import { Card, LineChart } from './ui';

export default function History() {
  const [exId, setExId] = useState('bench');
  const history = useHistory();
  const ex = exById(exId)!;
  const h = history?.get(exId) ?? [];
  const st = progression(ex, h);
  return (
    <div className="page">
      <header className="hero"><h1>History</h1></header>
      <label className="field">
        <span>Exercise</span>
        <select value={exId} onChange={e => setExId(e.target.value)}>
          {WORKOUT_IDS.map(w => (
            <optgroup key={w} label={PROGRAM.workouts[w].name}>
              {PROGRAM.workouts[w].exercises.map(e => <option key={e.id} value={e.id}>{e.name}{history?.get(e.id)?.length ? ` (${history.get(e.id)!.length})` : ''}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <Card>
        <p className={'status ' + st.kind}>{st.text}</p>
        {hasWeight(ex) ? (
          <LineChart series={[
            { name: 'Top-set weight', color: 'var(--accent)', points: h.map(p => ({ x: p.date + '#' + p.sessionId, y: topWeight(p) })) },
            { name: 'Est. 1RM (Epley)', color: 'var(--blue)', points: h.map(p => ({ x: p.date + '#' + p.sessionId, y: Math.round(bestE1rm(p)) })) },
          ]} />
        ) : (
          <LineChart series={[{ name: 'Total reps', color: 'var(--accent)', points: h.map(p => ({ x: p.date + '#' + p.sessionId, y: totalReps(p) })) }]} />
        )}
      </Card>
      <Card>
        <h2>Sessions</h2>
        {!h.length && <p className="muted">No sets logged yet.</p>}
        <ul className="hist">
          {[...h].reverse().map(p => (
            <li key={p.sessionId}>
              <span>{fmtDate(p.date)}</span>
              <span>{p.sets.map(s => hasWeight(ex) ? `${s.weight}×${s.reps}` : `${s.reps}`).join(', ')}</span>
              {hasWeight(ex) && <small className="muted">e1RM {Math.round(bestE1rm(p))}</small>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
