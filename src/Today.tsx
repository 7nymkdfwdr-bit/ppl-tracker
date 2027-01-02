import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { useHistory, useSettings } from './hooks';
import { addDays, conditioningFor, fmtDate, fmtRest, gameDayActive, groups, isLegs, plan, progression, scheduledWorkout, ymd } from './logic';
import { PROGRAM, WORKOUT_IDS, type WorkoutId } from './types';
import { Card, Toggle } from './ui';
import { workoutStreak } from './streaks';
import CardioCard from './CardioCard';
import GymEditor from './GymEditor';
import { gymIdFor, gymSession, mainProgram } from './gyms';
import DayMarks, { markedDates } from './DayMarks';
import { ACTIVITIES, type Readiness } from './types';
import { heavy } from './push';

export default function Today({ openSession }: { openSession: (id: number) => void }) {
  const today = ymd();
  const [settings, update] = useSettings();
  const scheduled = scheduledWorkout(today);
  const [choice, setChoice] = useState<WorkoutId | 'rest'>(scheduled);
  const [short, setShort] = useState(false);
  const [withP, setWithP] = useState<string[]>([]);
  const [readiness, setReadiness] = useState<Readiness>('normal');
  const [school, setSchool] = useState(false);
  const [editGym, setEditGym] = useState<string | null>(null); // gym id, or 'new'
  const [newName, setNewName] = useState('');
  const history = useHistory();
  const open = useLiveQuery(() => db.sessions.filter(s => !s.completedAt && !s.partnerId).toArray(), []);
  const doneToday = useLiveQuery(() => db.sessions.where('date').equals(today).filter(s => !!s.completedAt && !s.partnerId).toArray(), [today]);

  const gameDay = gameDayActive(today, settings.gameDayDates);
  const toggleDate = (d: string, on: boolean) =>
    update({ gameDayDates: on ? [...new Set([...settings.gameDayDates, d])] : settings.gameDayDates.filter(x => x !== d) });

  const stalled = history ? Object.values(mainProgram(settings)).flat().filter(e => progression(e, settings.pushMode ? heavy(history.get(e.id) ?? []) : history.get(e.id) ?? []).kind === 'stalled') : [];
  const resumable = open?.find(s => s.date === today);
  const doneDates = useLiveQuery(async () => {
    const ids = new Set((await db.sets.toArray()).map(x => x.sessionId));
    return new Set((await db.sessions.toArray()).filter(s => ids.has(s.id!) && !s.partnerId).map(s => s.date));
  }, []);
  const streak = doneDates ? workoutStreak(new Set([...doneDates, ...markedDates(settings)]), today).current : 0;

  async function start(w: WorkoutId) {
    // fresh object per add: Dexie writes the new id back into the object it is given
    const base = () => ({ date: today, workoutId: w, gameDay: isLegs(w) && gameDay, gameWindow: gameDay, deload: settings.deloadWeek, short, readiness, ...gymSession(settings, today, w), ...(settings.pushMode && school ? { school } : {}), ...(import.meta.env.VITE_PREVIEW ? { trial: true } : {}) });
    const id = await db.sessions.add(base());
    for (const pid of withP) if (settings.partners.some(p => p.id === pid)) await db.sessions.add({ ...base(), partnerId: pid, linkedTo: id });
    openSession(id);
  }

  const gymId = gymIdFor(settings, today), mainId = settings.gyms.some(g => g.id === settings.mainGym) ? settings.mainGym! : '';
  const at = choice === 'rest' ? {} : gymSession(settings, today, choice);
  const list = choice === 'rest' ? [] : plan(choice, { gameDay, deload: settings.deloadWeek, short, lifts: at.lifts });
  const cond = conditioningFor(choice, { gameWindow: gameDay, deload: settings.deloadWeek, short, date: today, plyo: at.plyo });
  if (editGym) return <GymEditor gym={settings.gyms.find(g => g.id === editGym)} today={today} focus={choice === 'rest' ? undefined : choice} settings={settings} update={update} close={() => setEditGym(null)} />;

  return (
    <div className="page">
      <header className="hero">
        <small>{fmtDate(today)}{streak > 0 && <> · <b className="streak-badge">{streak}-day streak</b></>}</small>
        <h1>{choice === 'rest' ? 'Rest day' : PROGRAM.workouts[choice].name}</h1>
        {choice !== scheduled && <small className="muted">Scheduled: {scheduled === 'rest' ? 'Rest' : PROGRAM.workouts[scheduled].name}</small>}
      </header>

      <div className="chips scroll" role="tablist" aria-label="Choose workout">
        {[...WORKOUT_IDS, 'rest' as const].map(w => (
          <button key={w} className={'chip' + (choice === w ? ' on' : '')} onClick={() => setChoice(w)}>
            {w === 'rest' ? 'Rest' : PROGRAM.workouts[w].name}
          </button>
        ))}
      </div>

      {stalled.length >= 3 && !settings.deloadWeek && (
        <Card className="warn">
          <b>{stalled.length} lifts stalled</b> ({stalled.map(e => e.name).join(', ')}). Consider a deload week.
          <button className="btn small" onClick={() => update({ deloadWeek: true })}>Start deload week</button>
        </Card>
      )}

      {!resumable && choice !== 'rest' && (
        <div className="readiness" role="radiogroup" aria-label="How do you feel today?">
          <b>How do you feel today?</b>
          <div className="seg">
            {([['fresh', 'Fresh'], ['normal', 'Normal'], ['beat', 'Beat up']] as const).map(([k, l]) => (
              <button key={k} role="radio" aria-checked={readiness === k} className={readiness === k ? 'on' : ''} onClick={() => setReadiness(k)}>{l}</button>
            ))}
          </div>
          {settings.pushMode && readiness === 'fresh' && <small className="muted">You'll get a tougher target on your first lift.</small>}
          {readiness === 'beat' && <small className="muted">Starting weights will be about 10% lighter today.</small>}
        </div>
      )}
      {resumable ? (
        <button className="btn primary big" onClick={() => openSession(resumable.id!)}>
          Resume {PROGRAM.workouts[resumable.workoutId].name}
        </button>
      ) : choice !== 'rest' && (
        <button className="btn primary big" onClick={() => start(choice)}>
          {doneToday?.length ? 'Start another session' : 'Start workout'}
        </button>
      )}
      {doneToday?.map(s => <p key={s.id} className="muted center">✓ {PROGRAM.workouts[s.workoutId].name} done today</p>)}
      <DayMarks date={today} settings={settings} update={update} offer={!resumable && !doneToday?.length} />

      {!resumable && (
        <Card>
          <b>Where are you training?</b>
          <div className="chips wrap gym-pick">
            {[{ id: '', name: 'Home' }, ...settings.gyms].map(g => (
              <button key={g.id} className={'chip' + (gymId === g.id ? ' on' : '')} aria-pressed={gymId === g.id} onClick={() => update({ dayGym: g.id === mainId ? undefined : { date: today, id: g.id } })}>{g.name}</button>
            ))}
            <button className="chip" onClick={() => setEditGym('new')}>+ New gym</button>
          </div>
          {gymId ? <div className="away-note"><span><b>{settings.gyms.find(g => g.id === gymId)!.name}</b><small>{gymId === mainId ? 'Your main gym.' : 'Today only. Usual weights don\'t change.'}</small></span><button className="btn" onClick={() => setEditGym(gymId)}>Edit</button></div>
            : <small className="muted">{settings.gyms.length > 0 && 'Tap a saved gym to switch today\'s workout to it. '}New place? Take photos of the equipment and get a workout that fits it.</small>}
        </Card>
      )}

      <Card>
        <Toggle label="Game / meet today" on={settings.gameDayDates.includes(today)} onChange={v => toggleDate(today, v)} />
        <Toggle label="Game / meet tomorrow" on={settings.gameDayDates.includes(addDays(today, 1))} onChange={v => toggleDate(addDays(today, 1), v)} />
        {settings.pushMode && !resumable && choice !== 'rest' && <Toggle label="Ease off after school" sub="Match last time, no all-out sets" on={school} onChange={setSchool} />}
        <Toggle label="Deload week" sub="Half the sets, 3 RIR on everything" on={settings.deloadWeek} onChange={v => update({ deloadWeek: v })} />
        <Toggle label="Short on time" sub="Drops the last exercise or pair" on={short} onChange={setShort} />
        <div className="partner-pick">
          <b>Training partner</b>
          <div className="plist">
            {settings.partners.map(p => (
              <button key={p.id} className={'chip blue' + (withP.includes(p.id) ? ' on' : '')} aria-pressed={withP.includes(p.id)}
                onClick={() => setWithP(w => w.includes(p.id) ? w.filter(x => x !== p.id) : [...w, p.id])}>{p.name}</button>
            ))}
          </div>
          <div className="inline">
            <input placeholder={settings.partners.length ? 'Add another partner' : 'Partner name (optional)'} value={newName}
              onChange={e => setNewName(e.target.value)} aria-label="New partner name" maxLength={30} />
            <button className="btn" onClick={async () => {
              const name = newName.trim(); if (!name) return;
              const id = Date.now().toString(36);
              await update({ partners: [...settings.partners, { id, name }] });
              setWithP(w => [...w, id]); setNewName('');
            }}>Add</button>
          </div>
        </div>
        {gameDay && choice !== 'rest' && isLegs(choice) && <p className="note">Game-day legs: 2 sets per exercise at 3 RIR{choice === 'legsB' ? ', Nordics removed' : ''}.</p>}
      </Card>

      {choice === 'rest' ? (
        <>
          <Card><p>Recover. Log bodyweight and food on the Body tab.</p></Card>
          {cond.cardio && <CardioCard plan={cond.cardio} date={today} title="Recovery cardio" />}
        </>
      ) : (
        <Card>
          <h2>Plan</h2>
          <ol className="plan">
            {cond.plyo.map(e => (
              <li key={e.id} className="pre">
                <span className="tag cardio-tag">Power</span>
                <b>{e.name}</b>
                <span>{e.sets} × {e.min}{e.perSide ? '/side' : ''} · before lifting · rest {fmtRest(e.rest)}</span>
              </li>
            ))}
            {groups(list).map(g => g.map((e, i) => (
              <li key={e.id} className={g.length > 1 ? 'ss' + (i ? ' ss2' : '') : ''}>
                {e.group && <span className="tag">{e.group}</span>}
                <b>{e.name}</b>
                <span>{e.sets} × {e.min}–{e.max}{e.perSide ? '/side' : ''} · {e.rir} RIR · {fmtRest(e.rest)}</span>
              </li>
            )))}
            {cond.cardio && (
              <li className="pre">
                <span className="tag cardio-tag">{cond.cardio.optional ? 'Optional' : 'Cardio'}</span>
                <b>{ACTIVITIES[cond.cardio.activity].name}</b>
                <span>{cond.cardio.intensity === 'intervals' && cond.cardio.intervals ? `${cond.cardio.intervals.rounds} × ${cond.cardio.intervals.work}s on / ${cond.cardio.intervals.rest}s off` : `${cond.cardio.minutes} min easy`} · after lifting</span>
              </li>
            )}
          </ol>
        </Card>
      )}
    </div>
  );
}
