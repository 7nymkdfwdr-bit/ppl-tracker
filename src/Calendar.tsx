import { proteinByDate } from './food';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { useSettings } from './hooks';
import { addDays, dayOf, fmtDate, hasWeight, isLegs, parseYmd, scheduledWorkout, ymd } from './logic';
import { ACTIVITIES, PROGRAM, WORKOUT_IDS, exById, type WorkoutId } from './types';
import { Card } from './ui';
import { proteinStreak, weekStreak, workoutStreak } from './streaks';

export const KIND_COLOR = { push: 'var(--accent)', pull: 'var(--blue)', legs: 'var(--green)' } as const;
export const kindOf = (w: WorkoutId) => (w.startsWith('push') ? 'push' : w.startsWith('pull') ? 'pull' : 'legs');
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Calendar({ openSession }: { openSession: (id: number) => void }) {
  const today = ymd();
  const [month, setMonth] = useState(today.slice(0, 7)); // YYYY-MM
  const [sel, setSel] = useState(today);
  const [settings, update] = useSettings();
  const sessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];
  const sets = useLiveQuery(() => db.sets.toArray(), []) ?? [];
  const bw = useLiveQuery(() => db.bodyweight.get(sel), [sel]);
  const protein = useLiveQuery(() => db.protein.where('date').equals(sel).toArray(), [sel]) ?? [];
  const food = useLiveQuery(() => db.food.where('date').equals(sel).toArray(), [sel]) ?? [];
  const cardio = useLiveQuery(() => db.cardio.toArray(), []) ?? [];
  const cardioDates = new Set(cardio.map(c => c.date));
  const dayCardio = cardio.filter(c => c.date === sel);

  const withSets = new Set(sets.map(s => s.sessionId));
  const done = sessions.filter(s => withSets.has(s.id!) && !s.partnerId);
  const partnerOf = (id: number) => sessions.filter(s => s.linkedTo === id && withSets.has(s.id!));
  const pname = (pid?: string) => settings.partners.find(p => p.id === pid)?.name ?? 'Partner';
  const byDate = new Map<string, typeof done>();
  for (const s of done) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);

  // month grid
  const first = parseYmd(month + '-01');
  const start = addDays(ymd(first), -first.getDay());
  const cells = [...Array(42)].map((_, i) => addDays(start, i));
  const weeks = cells.slice(35).every(d => d.slice(0, 7) !== month) ? cells.slice(0, 35) : cells;
  const shift = (n: number) => { const d = new Date(first); d.setMonth(d.getMonth() + n); setMonth(ymd(d).slice(0, 7)); };

  // stats
  const awayOnly = settings.awayDates.filter(d => !byDate.has(d)); // counted once if a workout was logged too
  const inMonth = done.filter(s => s.date.startsWith(month)).length + awayOnly.filter(d => d.startsWith(month)).length;
  const weekStart = addDays(today, -parseYmd(today).getDay());
  const thisWeek = new Set([...done.map(s => s.date), ...awayOnly].filter(d => d >= weekStart && d <= today)).size;
  const doneDates = new Set([...byDate.keys(), ...settings.awayDates]);
  const wk = workoutStreak(doneDates, today);
  const pw = weekStreak(doneDates, today);
  const pTotals = useLiveQuery(() => proteinByDate(), []) ?? new Map<string, number>();
  const pr = proteinStreak(pTotals, today);
  const streak = wk.current;

  const isAway = settings.awayDates.includes(sel);
  const daySessions = byDate.get(sel) ?? [];
  const planned = scheduledWorkout(sel);
  const isGame = settings.gameDayDates.includes(sel);
  const pTotal = Math.round(protein.reduce((a, p) => a + p.grams, 0) + food.reduce((a, f) => a + f.protein, 0));

  async function logPast(w: WorkoutId) {
    const id = await db.sessions.add({ ...(import.meta.env.VITE_PREVIEW ? { trial: true } : {}), date: sel, workoutId: w, gameDay: false, deload: settings.deloadWeek, short: false });
    openSession(id);
  }
  async function del(id: number) {
    if (!confirm('Delete this workout and all its sets?')) return;
    await db.transaction('rw', db.sessions, db.sets, db.cardio, async () => {
      await db.cardio.where('sessionId').equals(id).delete();
      const all = [id, ...(await db.sessions.filter(s => s.linkedTo === id).toArray()).map(s => s.id!)];
      await db.sets.where('sessionId').anyOf(all).delete();
      await db.sessions.bulkDelete(all);
    });
  }

  return (
    <div className="page">
      <header className="hero"><h1>Calendar</h1></header>

      <div className="stats">
        <div><small>This week</small><b>{thisWeek}/6</b></div>
        <div><small>This month</small><b>{inMonth}</b></div>
        <div><small>Streak</small><b>{streak}</b></div>
      </div>

      <Card>
        <h2>Streaks</h2>
        <ul className="streaks">
          {([['Workout days', wk, 'Scheduled training days in a row. Rest days don\'t break it.'],
            ['Perfect weeks', pw, 'Mon–Sun weeks with all 6 workouts.'],
            ['Protein days', pr, 'Days in a row at 150 g or more.']] as const).map(([name, st, sub]) => (
            <li key={name}>
              <span><b>{name}</b><small>{sub}</small></span>
              <span className="sv"><b>{st.current}</b><small>best {st.longest}</small></span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <div className="cal-head">
          <button className="x" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
          <h2>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
          <button className="x" aria-label="Next month" onClick={() => shift(1)}>›</button>
        </div>
        <div className="cal" role="grid">
          {WEEK.map(w => <span key={w} className="dow">{w[0]}</span>)}
          {weeks.map(d => {
            const ss = byDate.get(d) ?? [];
            const k = ss[0] && kindOf(ss[0].workoutId);
            return (
              <button key={d} role="gridcell" aria-label={`${fmtDate(d)}${ss.length ? ', ' + ss.map(s => PROGRAM.workouts[s.workoutId].name).join(', ') : ''}${settings.awayDates.includes(d) ? ', out of town workout' : ''}`}
                className={['day', d.slice(0, 7) !== month && 'out', d === today && 'today', d === sel && 'sel', settings.gameDayDates.includes(d) && 'game', cardioDates.has(d) && 'cardio', settings.awayDates.includes(d) && !ss.length && 'away'].filter(Boolean).join(' ')}
                style={k ? { background: KIND_COLOR[k], color: '#111' } : undefined}
                onClick={() => setSel(d)}>
                {Number(d.slice(8))}
                {ss.length > 1 && <sup>{ss.length}</sup>}
              </button>
            );
          })}
        </div>
        <div className="legend">
          {(['push', 'pull', 'legs'] as const).map(k => <span key={k}><i style={{ background: KIND_COLOR[k] }} />{k[0].toUpperCase() + k.slice(1)}</span>)}
          <span><i className="away-key" />Out of town</span>
          <span><i className="ring" />Game/meet</span>
          <span><i style={{ background: 'var(--blue)', width: 6, height: 6 }} />Cardio</span>
        </div>
      </Card>

      <Card>
        <h2>{fmtDate(sel)}</h2>
        <p className="muted small">
          Scheduled: {planned === 'rest' ? 'Rest' : PROGRAM.workouts[planned].name}
          {isGame && ' · Game/meet day'}
          {bw && ` · ${bw.lb} lb`}
          {pTotal > 0 && ` · ${pTotal} g protein`}
        </p>
        {dayCardio.length > 0 && (
          <ul className="hist">
            {dayCardio.map(c => <li key={c.id}><span>Cardio</span><span>{ACTIVITIES[c.activity].name} · {c.minutes} min{c.distance ? ` · ${c.distance} ${ACTIVITIES[c.activity].unit}` : ''}</span></li>)}
          </ul>
        )}
        {daySessions.map(s => {
          const ss = sets.filter(x => x.sessionId === s.id).sort((a, b) => a.timestamp - b.timestamp);
          const exIds = [...new Set(ss.map(x => x.exerciseId))];
          return (
            <div key={s.id} className="day-session" style={{ borderColor: KIND_COLOR[kindOf(s.workoutId)] }}>
              <b>{PROGRAM.workouts[s.workoutId].name}</b>
              <small className="muted"> {[s.gameDay && 'game day', s.deload && 'deload', s.short && 'short', !s.completedAt && 'not finished'].filter(Boolean).join(' · ')}</small>
              <ul className="hist">
                {exIds.map(id => {
                  const ex = exById(id)!;
                  const xs = ss.filter(x => x.exerciseId === id).sort((a, b) => a.setIndex - b.setIndex);
                  return <li key={id}><span>{ex?.name ?? id}</span><span>{xs.map(x => ex && hasWeight(ex) ? `${x.weight}×${x.reps}` : x.reps).join(', ')}</span></li>;
                })}
              </ul>
              {partnerOf(s.id!).map(ps => {
                const pss = sets.filter(x => x.sessionId === ps.id);
                const pex = [...new Set(pss.map(x => x.exerciseId))];
                return (
                  <details key={ps.id}>
                    <summary>With {pname(ps.partnerId)} ({pss.length} sets)</summary>
                    <ul className="hist">
                      {pex.map(eid => { const ex = exById(eid); const xs = pss.filter(x => x.exerciseId === eid).sort((a, b) => a.setIndex - b.setIndex);
                        return <li key={eid}><span>{ex?.name ?? eid}</span><span>{xs.map(x => ex && hasWeight(ex) ? `${x.weight}×${x.reps}` : x.reps).join(', ')}</span></li>; })}
                    </ul>
                  </details>
                );
              })}
              <div className="quick two">
                <button className="btn" onClick={() => openSession(s.id!)}>Edit</button>
                <button className="btn danger" onClick={() => del(s.id!)}>Delete</button>
              </div>
            </div>
          );
        })}
        {isAway ? (
          <div className="away-note"><span><b>Out of town workout</b><small>Streak kept. Weights unchanged.</small></span><button className="btn" onClick={() => update({ awayDates: settings.awayDates.filter(d => d !== sel) })}>Undo</button></div>
        ) : !daySessions.length && sel <= today && (
          <button className="btn" onClick={() => update({ awayDates: [...settings.awayDates, sel] })}>Out of town workout</button>
        )}
        {!daySessions.length && !isAway && sel <= today && (
          <>
            <p className="muted small">No workout logged. Log one for this day:</p>
            <div className="chips wrap">
              {WORKOUT_IDS.map(w => <button key={w} className={'chip' + (w === planned ? ' on' : '')} onClick={() => logPast(w)}>{PROGRAM.workouts[w].name}</button>)}
            </div>
          </>
        )}
        {sel > today && planned !== 'rest' && isLegs(planned) && (isGame || settings.gameDayDates.includes(addDays(sel, 1))) && (
          <p className="note">Reduced legs day (game/meet {isGame ? 'today' : 'tomorrow'}).</p>
        )}
        {sel >= today && (
          <button className="btn small" onClick={() => update({ gameDayDates: isGame ? settings.gameDayDates.filter(d => d !== sel) : [...settings.gameDayDates, sel] })}>
            {isGame ? 'Remove game/meet day' : `Mark ${dayOf(sel)} as game/meet day`}
          </button>
        )}
      </Card>
    </div>
  );
}
