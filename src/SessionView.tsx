import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { useHistory, useSettings } from './hooks';
import { fmtDate, fmtRest, groups, hasWeight, plan, prefill, progression, stepWeight, weightLabel, type PlannedExercise, type SessionPerf } from './logic';
import { PROGRAM, type SetLog } from './types';
import { timer, unlockAudio, useWakeLock } from './timer';
import { Card, Stepper } from './ui';
import { describe, loadBar } from './plates';

type Draft = Record<string, { weight: number; reps: number }>;

export default function SessionView({ id, close }: { id: number; close: () => void }) {
  const session = useLiveQuery(() => db.sessions.get(id), [id]);
  const sets = useLiveQuery(() => db.sets.where('sessionId').equals(id).toArray(), [id]);
  const history = useHistory(id);
  const [settings] = useSettings();
  const [draft, setDraft] = useState<Draft>({});
  useWakeLock(settings.keepAwake);

  const list = useMemo(() => session ? plan(session.workoutId, { gameDay: session.gameDay, deload: session.deload, short: !!session.short }) : [], [session]);
  if (!session || !sets || !history) return <div className="page"><p className="muted">Loading…</p></div>;

  const logged = (exId: string, i: number) => sets.find(s => s.exerciseId === exId && s.setIndex === i);

  function valueFor(ex: PlannedExercise, i: number) {
    const key = `${ex.id}:${i}`;
    if (draft[key]) return draft[key];
    const h = history!.get(ex.id) ?? [];
    if (h.length) return prefill(ex, h, i);
    const prev = sets!.filter(s => s.exerciseId === ex.id && s.setIndex < i).sort((a, b) => b.setIndex - a.setIndex)[0];
    return prev ? { weight: prev.weight, reps: prev.reps } : prefill(ex, [], i);
  }
  const setVal = (ex: PlannedExercise, i: number, v: { weight: number; reps: number }) => setDraft(d => ({ ...d, [`${ex.id}:${i}`]: v }));

  async function log(ex: PlannedExercise, i: number) {
    unlockAudio();
    const v = valueFor(ex, i);
    const row: SetLog = { sessionId: id, exerciseId: ex.id, setIndex: i, weight: hasWeight(ex) ? v.weight : 0, reps: v.reps, timestamp: Date.now() };
    await db.sets.add(row);
    if (ex.rest !== 'superset') timer.start(ex.rest, ex.name);
  }
  async function unlog(s: SetLog) {
    setDraft(d => ({ ...d, [`${s.exerciseId}:${s.setIndex}`]: { weight: s.weight, reps: s.reps } }));
    await db.sets.delete(s.id!);
  }
  async function finish() {
    timer.stop();
    if (!sets!.length) await db.sessions.delete(id);
    else await db.sessions.update(id, { completedAt: Date.now() });
    close();
  }

  const done = sets.length, total = list.reduce((a, e) => a + e.sets, 0);

  return (
    <div className="page">
      <header className="hero row">
        <div>
          <small>{fmtDate(session.date)}</small>
          <h1>{PROGRAM.workouts[session.workoutId].name}</h1>
          <small className="muted">{[session.gameDay && 'Game day', session.deload && 'Deload', session.short && 'Short'].filter(Boolean).join(' · ')}</small>
        </div>
        <div className="count"><b>{done}</b>/{total}<small>sets</small></div>
      </header>

      {groups(list).map(g => (
        <div key={g[0].id} className={g.length > 1 ? 'superset' : ''}>
          {g.length > 1 && <div className="ss-label">Superset {g[0].group![0]} — do {g.map(e => e.group).join(', then ')}, then rest</div>}
          {g.map(ex => {
            const h: SessionPerf[] = history.get(ex.id) ?? [];
            const st = progression(ex, h);
            const last = h[h.length - 1];
            return (
              <Card key={ex.id} className="ex">
                <div className="ex-head">
                  {ex.group && <span className="tag">{ex.group}</span>}
                  <h2>{ex.name}</h2>
                </div>
                <p className="targets">{ex.sets} × {ex.min}–{ex.max}{ex.perSide ? ' per side' : ''} · {ex.rir} RIR · rest {fmtRest(ex.rest)}</p>
                <p className="note">{ex.note}</p>
                <p className={'status ' + st.kind}>{st.text}</p>
                {last && <p className="muted small">Last ({fmtDate(last.date)}): {last.sets.map(s => hasWeight(ex) ? `${s.weight}×${s.reps}` : s.reps).join(', ')}</p>}
                {[...Array(ex.sets)].map((_, i) => {
                  const s = logged(ex.id, i);
                  if (s) return (
                    <button key={i} className="set done" onClick={() => unlog(s)} aria-label={`Set ${i + 1} logged, tap to edit`}>
                      <span className="n">{i + 1}</span>
                      <span>{hasWeight(ex) ? <><b>{s.weight}</b> {weightLabel(ex)} × </> : null}<b>{s.reps}</b> reps</span>
                      <span className="check">✓</span>
                    </button>
                  );
                  const v = valueFor(ex, i);
                  return (
                    <div key={i} className="set">
                      <span className="n">{i + 1}</span>
                      {hasWeight(ex) && <Stepper label={weightLabel(ex)} decimal value={v.weight}
                        onChange={w => setVal(ex, i, { ...v, weight: w })}
                        onStep={d => setVal(ex, i, { ...v, weight: stepWeight(ex, v.weight, d) })} />}
                      <Stepper label={ex.perSide ? 'reps/side' : 'reps'} value={v.reps}
                        onChange={r => setVal(ex, i, { ...v, reps: Math.round(r) })}
                        onStep={d => setVal(ex, i, { ...v, reps: Math.max(0, v.reps + d) })} />
                      <button className="log" onClick={() => log(ex, i)} aria-label={`Log set ${i + 1}`}>Log</button>
                      {ex.equip === 'barbell' && <div className="plates-line">{describe(loadBar(v.weight, settings.barLb, settings.plates), v.weight, settings.barLb)}</div>}
                    </div>
                  );
                })}
              </Card>
            );
          })}
        </div>
      ))}

      <button className="btn primary big" onClick={finish}>{done ? 'Finish workout' : 'Close (nothing logged)'}</button>
      <button className="btn ghost" onClick={close}>Back (keep open)</button>
    </div>
  );
}
