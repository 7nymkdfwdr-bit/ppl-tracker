import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { useHistories, useSettings } from './hooks';
import { conditioningFor, nextSetAdvice, readinessWeight, sameAs, topWeight, fmtDate, fmtRest, groups, hasWeight, plan, prefill, progression, stepWeight, weightLabel, type PlannedExercise, type SessionPerf } from './logic';
import { PROGRAM, type SetLog } from './types';
import { timer, unlockAudio, useWakeLock } from './timer';
import { Card, Stepper } from './ui';
import { describe, loadBar } from './plates';
import { GYM_PLATES } from './gyms';
import CardioCard from './CardioCard';
import { dayKind, heavy, isChallenge, pushPlan } from './push';

type Draft = Record<string, { weight: number; reps: number }>;
interface Person { key: string; who: string; name: string; sessionId: number; partner: boolean }

export default function SessionView({ id, close }: { id: number; close: () => void }) {
  const session = useLiveQuery(() => db.sessions.get(id), [id]);
  const linked = useLiveQuery(() => db.sessions.filter(s => s.linkedTo === id).toArray(), [id]);
  const ids = [id, ...(linked ?? []).map(s => s.id!)];
  const sets = useLiveQuery(() => db.sets.where('sessionId').anyOf(ids).toArray(), [ids.join(',')]);
  const histories = useHistories(ids, !!session?.oneDay);
  const cardioLogged = useLiveQuery(() => db.cardio.where('sessionId').equals(id).count(), [id]) ?? 0;
  const [settings] = useSettings();
  const [draft, setDraft] = useState<Draft>({});
  useWakeLock(settings.keepAwake);

  const list = useMemo(() => session ? plan(session.workoutId, { gameDay: session.gameDay, deload: session.deload, short: !!session.short, lifts: session.lifts }) : [], [session]);
  const cond = useMemo(() => session ? conditioningFor(session.workoutId, { gameWindow: session.gameWindow ?? session.gameDay, deload: session.deload, short: !!session.short, date: session.date, plyo: session.plyo }) : null, [session]);
  if (!session || !sets || !histories || !linked || !cond) return <div className="page"><p className="muted">Loading…</p></div>;

  const people: Person[] = [
    { key: '', who: 'me', name: 'You', sessionId: id, partner: false },
    ...linked.map(s => ({ key: s.partnerId!, who: s.partnerId!, name: settings.partners.find(p => p.id === s.partnerId)?.name ?? 'Partner', sessionId: s.id!, partner: true })),
  ];
  const multi = people.length > 1;
  const notJoined = settings.partners.filter(p => !linked.some(s => s.partnerId === p.id));
  const hist = (p: Person, exId: string): SessionPerf[] => histories.get(p.key)?.get(exId) ?? [];
  const logged = (p: Person, exId: string, i: number) => sets.find(s => s.sessionId === p.sessionId && s.exerciseId === exId && s.setIndex === i);

  const push = !!settings.pushMode;
  const day = (p: Person) => dayKind(session!, p.partner);
  const planFor = (p: Person, ex: PlannedExercise) => pushPlan(ex, hist(p, ex.id), day(p), ex.id === list[0]?.id);

  function valueFor(p: Person, ex: PlannedExercise, i: number) {
    const key = `${p.key}:${ex.id}:${i}`;
    if (draft[key]) return draft[key];
    const h = hist(p, ex.id);
    if (h.length) {
      const v = push ? planFor(p, ex).at(i) : prefill(ex, h, i);
      return session!.readiness === 'beat' && !p.partner ? { ...v, weight: readinessWeight(ex, v.weight) } : v;
    }
    // Same movement at another gym: start from the home numbers.
    const home = sameAs(ex.id), hh = home ? hist(p, home) : [];
    const prev = sets!.filter(s => s.sessionId === p.sessionId && s.exerciseId === ex.id && s.setIndex < i).sort((a, b) => b.setIndex - a.setIndex)[0];
    return prev ? { weight: prev.weight, reps: prev.reps } : hh.length ? { weight: topWeight(hh[hh.length - 1]), reps: ex.min } : prefill(ex, [], i);
  }
  const setVal = (p: Person, ex: PlannedExercise, i: number, v: { weight: number; reps: number }) => setDraft(d => ({ ...d, [`${p.key}:${ex.id}:${i}`]: v }));
  const weightAt = (p: Person, ex: PlannedExercise, i: number) => logged(p, ex.id, i)?.weight ?? valueFor(p, ex, i).weight;

  async function log(p: Person, ex: PlannedExercise, i: number) {
    unlockAudio();
    const v = valueFor(p, ex, i);
    const row: SetLog = { sessionId: p.sessionId, exerciseId: ex.id, setIndex: i, weight: hasWeight(ex) ? v.weight : 0, reps: v.reps, timestamp: Date.now() };
    await db.sets.add(row);
    if (ex.rest !== 'superset') timer.start(ex.rest, ex.name, p.who);
  }
  async function rate(p: Person, ex: PlannedExercise, s: SetLog, rir: number) {
    await db.sets.update(s.id!, { rir });
    const a = nextSetAdvice(ex, ex.rir, s.weight, s.reps, rir);
    const next = s.setIndex + 1;
    if (a && next < ex.sets && !logged(p, ex.id, next)) setVal(p, ex, next, { weight: a.weight, reps: a.reps });
  }
  async function unlog(p: Person, s: SetLog) {
    setDraft(d => ({ ...d, [`${p.key}:${s.exerciseId}:${s.setIndex}`]: { weight: s.weight, reps: s.reps } }));
    await db.sets.delete(s.id!);
  }
  async function addPartner(pid: string) {
    await db.sessions.add({ date: session!.date, workoutId: session!.workoutId, gameDay: session!.gameDay, gameWindow: session!.gameWindow, deload: session!.deload, short: session!.short, gym: session!.gym, lifts: session!.lifts, plyo: session!.plyo, oneDay: session!.oneDay, partnerId: pid, linkedTo: id });
  }
  async function finish() {
    timer.stop();
    const cardioCount = await db.cardio.where('sessionId').equals(id).count();
    for (const p of people) {
      const has = sets!.some(s => s.sessionId === p.sessionId) || (!p.partner && cardioCount > 0);
      if (!has) await db.sessions.delete(p.sessionId);
      else await db.sessions.update(p.sessionId, { completedAt: Date.now() });
    }
    close();
  }

  const renderEx = (ex: PlannedExercise) => (
            <Card key={ex.id} className="ex">
              <div className="ex-head">
                {ex.group && <span className="tag">{ex.group}</span>}
                <h2>{ex.name}</h2>
              </div>
              <p className="targets">{ex.sets} × {ex.min}–{ex.max}{ex.perSide ? ' per side' : ''} · {ex.rir} RIR · rest {fmtRest(ex.rest)}</p>
              <p className="note">{ex.note}</p>
              {people.map(p => {
                const h = push ? heavy(hist(p, ex.id)) : hist(p, ex.id), st = push ? planFor(p, ex).status : progression(ex, h), last = h[h.length - 1];
                return (
                  <div key={p.key}>
                    <p className={'status ' + st.kind}>{multi && <b>{p.name}: </b>}{st.text}</p>
                    {(() => {
                      const rated = sets!.filter(x => x.sessionId === p.sessionId && x.exerciseId === ex.id && x.rir != null).sort((a, b) => b.setIndex - a.setIndex)[0];
                      const a = rated && nextSetAdvice(ex, ex.rir, rated.weight, rated.reps, rated.rir!);
                      if (!a) return null;
                      const more = rated.setIndex + 1 < ex.sets;
                      return <p className={'advice ' + a.dir} role="status">{multi && <b>{p.name}: </b>}{more ? `Set ${rated.setIndex + 2}: ` : 'Last set: '}{a.text}{!more && a.dir === 'up' ? ' Counts toward adding weight next session.' : ''}</p>;
                    })()}
                    {last && <p className="muted small">{multi ? p.name + ' last' : 'Last'} ({fmtDate(last.date)}): {last.sets.map(s => hasWeight(ex) ? `${s.weight}×${s.reps}` : s.reps).join(', ')}</p>}
                  </div>
                );
              })}
              {[...Array(ex.sets)].map((_, i) => people.map((p, pi) => {
                const s = logged(p, ex.id, i);
                const cls = p.partner ? ' partner' : '';
                const tag = multi && <span className={'who' + (p.partner ? ' p' : '')}>{p.name}</span>;
                if (s) return (
                  <div key={i + p.key}>
                    {tag}
                    <button className={'set done' + cls} onClick={() => unlog(p, s)} aria-label={`${p.name} set ${i + 1} logged, tap to edit`}>
                      <span className="n">{i + 1}</span>
                      <span>{hasWeight(ex) ? <><b>{s.weight}</b> {weightLabel(ex)} × </> : null}<b>{s.reps}</b> reps{s.rir != null && <small className="muted"> · {s.rir >= 4 ? '4+' : s.rir} left</small>}</span>
                      <span className="check" aria-label="Logged" />
                    </button>
                    {s.rir == null && ex.kind !== 'plyo' && (
                      <div className="feel" role="group" aria-label={`How hard was ${p.name === 'You' ? 'your' : p.name + "'s"} set ${i + 1}? Reps left in the tank`}>
                        <span>Reps left?</span>
                        {[0, 1, 2, 3, 4].map(r => (
                          <button key={r} onClick={() => rate(p, ex, s, r)} aria-label={r === 0 ? '0, nothing left' : r === 4 ? '4 or more' : String(r)}>{r === 0 ? '0' : r === 4 ? '4+' : r}</button>
                        ))}
                      </div>
                    )}
                  </div>
                );
                const v = valueFor(p, ex, i);
                let plateText = '';
                if (ex.equip === 'barbell') {
                  plateText = describe(loadBar(v.weight, settings.barLb, session!.gym ? GYM_PLATES : settings.plates), v.weight, settings.barLb);
                  if (multi && pi > 0) {
                    const diff = (v.weight - weightAt(people[pi - 1], ex, i)) / 2;
                    if (diff) plateText += ` · ${diff > 0 ? 'add' : 'take off'} ${Math.abs(diff)} per side after ${people[pi - 1].name === 'You' ? 'you' : people[pi - 1].name}`;
                  }
                }
                return (
                  <div key={i + p.key} className={'set' + cls}>
                    {tag}
                    <span className="n">{i + 1}</span>
                    {hasWeight(ex) && <Stepper label={weightLabel(ex)} decimal value={v.weight}
                      onChange={w => setVal(p, ex, i, { ...v, weight: w })}
                      onStep={d => setVal(p, ex, i, { ...v, weight: stepWeight(ex, v.weight, d) })} />}
                    <Stepper label={ex.perSide ? 'reps/side' : 'reps'} value={v.reps}
                      onChange={r => setVal(p, ex, i, { ...v, reps: Math.round(r) })}
                      onStep={d => setVal(p, ex, i, { ...v, reps: Math.max(0, v.reps + d) })} />
                    <button className="log" onClick={() => log(p, ex, i)} aria-label={`Log set ${i + 1} for ${p.name}`}>Log</button>
                    {push && isChallenge(ex, i, ex.sets, day(p)) && <div className="plates-line challenge"><b>Challenge set:</b> go until you can't do another clean rep.</div>}
                    {plateText && <div className="plates-line">{plateText}</div>}
                  </div>
                );
              }))}
            </Card>
  );

  const mine = sets.filter(s => s.sessionId === id).length;
  const total = [...cond.plyo, ...list].reduce((a, e) => a + e.sets, 0);

  return (
    <div className="page">
      <header className="hero row">
        <div>
          <small>{fmtDate(session.date)}</small>
          <h1>{PROGRAM.workouts[session.workoutId].name}</h1>
          <small className="muted">{[multi && 'With ' + people.slice(1).map(p => p.name).join(', '), session.gym, session.gameDay && 'Game day', session.deload && 'Deload', session.short && 'Short', session.school && 'School day'].filter(Boolean).join(' · ')}</small>
        </div>
        <div className="count"><b>{mine}</b>/{total}<small>your sets</small></div>
      </header>

      {session.oneDay && <p className="advice same">Today only. This won't change your usual weights or suggestions.</p>}
      {session.readiness === 'beat' && <p className="advice down">Beat-up day: your starting weights are about 10% lighter. Rate each set and the app will move you back up if it feels good.</p>}
      {session.readiness === 'fresh' && <p className="advice up">Feeling fresh: {push && !session.school && !session.deload && !session.gameDay ? 'your first lift has a tougher target. ' : ''}Rate each set honestly. If it's easy, the app will push the weight up.</p>}
      {push && !session.deload && !session.gameDay && <p className="note small">Rate every set. On squats, bench and other big lifts, stop with 1–2 good reps left. Stop for sharp pain.</p>}
      {notJoined.length > 0 && (
        <div className="plist">
          {notJoined.map(p => <button key={p.id} className="chip" onClick={() => addPartner(p.id)}>+ {p.name} joins</button>)}
        </div>
      )}

      {cond.plyo.length > 0 && <p className="block-label">Power — before lifting (after the jump-rope warm-up)</p>}
      {cond.plyo.map(renderEx)}
      {cond.plyo.length > 0 && <p className="block-label">Lifting</p>}
      {groups(list).map(g => (
        <div key={g[0].id} className={g.length > 1 ? 'superset' : ''}>
          {g.length > 1 && <div className="ss-label">Superset {g[0].group![0]} — do {g.map(e => e.group).join(', then ')}, then rest</div>}
          {g.map(renderEx)}
        </div>
      ))}

      {cond.cardio && <CardioCard plan={cond.cardio} date={session.date} sessionId={id} />}

      <button className="btn primary big" onClick={finish}>{sets.length || cardioLogged ? 'Finish workout' : 'Close (nothing logged)'}</button>
      <button className="btn ghost" onClick={close}>Back (keep open)</button>
    </div>
  );
}
