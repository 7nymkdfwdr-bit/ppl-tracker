import { useRef, useState } from 'react';
import { useHistory, useSettings } from './hooks';
import { bestE1rm, fmtDate, hasWeight, progression, topWeight, totalReps, type SessionPerf } from './logic';
import { PROGRAM, WORKOUT_IDS, exById, type Exercise } from './types';
import { mainProgram } from './gyms';
import { Card, LineChart } from './ui';
import WeeklyMuscles from './WeeklyMuscles';
import { pushPlan } from './push';

function current(ex: Exercise, p: SessionPerf) {
  if (!hasWeight(ex)) return `${totalReps(p)} reps`;
  const w = topWeight(p);
  const reps = Math.max(...p.sets.filter(s => s.weight === w).map(s => s.reps));
  return `${w} × ${reps}`;
}

export default function History() {
  const [picked, setExId] = useState('');
  const [person, setPerson] = useState('');
  const [settings] = useSettings();
  const history = useHistory(undefined, person);
  const top = useRef<HTMLDivElement>(null);
  const prog = mainProgram(settings);
  const inProg = new Set(WORKOUT_IDS.flatMap(w => prog[w].map(e => e.id)));
  const others = [...(history?.keys() ?? [])].filter(id => !inProg.has(id)).map(exById).filter((e): e is Exercise => !!e && e.kind !== 'plyo');
  const exId = picked || prog.pushA[0]?.id || 'bench';
  const ex = exById(exId)!;
  const h = history?.get(exId) ?? [];
  const judge = (x: Exercise, hh: SessionPerf[]) => settings.pushMode ? pushPlan(x, hh, 'push').status : progression(x, hh);
  const st = judge(ex, h);
  const pick = (id: string) => { setExId(id); top.current?.scrollIntoView({ behavior: 'smooth' }); };

  return (
    <div className="page">
      <header className="hero"><h1>Progress</h1></header>
      {settings.partners.length > 0 && (
        <div className="plist" role="tablist" aria-label="Whose progress">
          {[{ id: '', name: 'You' }, ...settings.partners].map(p => (
            <button key={p.id} className={'chip' + (person === p.id ? ' on' : '')} aria-pressed={person === p.id} onClick={() => setPerson(p.id)}>{p.name}</button>
          ))}
        </div>
      )}
      <WeeklyMuscles person={person} />
      <div ref={top} />
      <label className="field">
        <span>Exercise</span>
        <select value={exId} onChange={e => setExId(e.target.value)}>
          {WORKOUT_IDS.map(w => (
            <optgroup key={w} label={PROGRAM.workouts[w].name}>
              {prog[w].map(e => <option key={e.id} value={e.id}>{e.name}{history?.get(e.id)?.length ? ` (${history.get(e.id)!.length})` : ''}</option>)}
            </optgroup>
          ))}
          {others.length > 0 && <optgroup label="Other lifts you've logged">{others.map(e => <option key={e.id} value={e.id}>{e.name} ({history!.get(e.id)!.length})</option>)}</optgroup>}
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
        <details>
          <summary>Every session ({h.length})</summary>
          <ul className="hist">
            {[...h].reverse().map(p => (
              <li key={p.sessionId}>
                <span>{fmtDate(p.date)}</span>
                <span>{p.sets.map(s => (hasWeight(ex) ? `${s.weight}×${s.reps}` : `${s.reps}`) + (s.rir != null ? ` @${s.rir >= 4 ? '4+' : s.rir}` : '')).join(', ')}</span>
                {hasWeight(ex) && <small className="muted">e1RM {Math.round(bestE1rm(p))}</small>}
              </li>
            ))}
          </ul>
        </details>
      </Card>

      <h2>All exercises — current weight</h2>
      {WORKOUT_IDS.map(w => (
        <Card key={w}>
          <h2>{PROGRAM.workouts[w].name}</h2>
          <ul className="exlist">
            {prog[w].map(e => {
              const hh = history?.get(e.id) ?? [];
              const last = hh[hh.length - 1], firstP = hh[0];
              const s = judge(e, hh);
              const gain = last && hasWeight(e) ? topWeight(last) - topWeight(firstP) : 0;
              return (
                <li key={e.id}>
                  <button onClick={() => pick(e.id)} className={e.id === exId ? 'on' : ''}>
                    <span className="nm">{e.name}<small className={'dot ' + s.kind} /></span>
                    <span className="cur">{last ? current(e, last) : '—'}</span>
                    <small className="muted">
                      {last ? `${fmtDate(last.date)}${hasWeight(e) ? ` · best e1RM ${Math.round(Math.max(...hh.map(bestE1rm)))}` : ''}${gain ? ` · ${gain > 0 ? '+' : ''}${gain} lb since start` : ''}` : 'Not logged yet'}
                    </small>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </div>
  );
}
