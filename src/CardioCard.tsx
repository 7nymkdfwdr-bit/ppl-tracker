import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { ACTIVITIES, type Activity, type CardioPlan } from './types';
import { beep, unlockAudio } from './timer';
import { Card, Stepper } from './ui';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Beep when the interval phase changes (not on start). */
function usePhaseBeep(phase: string) {
  const [prev, setPrev] = useState('');
  useEffect(() => {
    if (phase !== prev) { if (prev && phase) beep(); setPrev(phase); }
  }, [phase, prev]);
}

/** Count-up stopwatch, or work/rest interval timer when the plan has intervals. */
function Clock({ plan, onMinutes }: { plan: CardioPlan; onMinutes: (m: number) => void }) {
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (start == null) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [start]);
  const el = start == null ? 0 : (now - start) / 1000;
  const iv = plan.intensity === 'intervals' ? plan.intervals : undefined;
  let label = '', big = mmss(el), done = false, phase = '';
  if (iv) {
    const cycle = iv.work + iv.rest, round = Math.floor(el / cycle) + 1, t = el % cycle;
    done = round > iv.rounds;
    const work = t < iv.work;
    label = done ? 'Done' : `Round ${round}/${iv.rounds} · ${work ? 'WORK' : 'rest'}`;
    big = done ? mmss(iv.rounds * cycle) : mmss(work ? iv.work - t : cycle - t);
    phase = start == null ? '' : done ? 'done' : `${round}${work}`;
  }
  usePhaseBeep(phase);
  return (
    <div className={'clock' + (iv && !done && start != null && el % (iv.work + iv.rest) < iv.work ? ' work' : '')}>
      <div><small>{iv ? (start == null ? `${iv.rounds} × ${iv.work}s on / ${iv.rest}s off` : label) : start == null ? 'Stopwatch' : 'Elapsed'}</small><b>{big}</b></div>
      {start == null
        ? <button className="btn" onClick={() => { unlockAudio(); setStart(Date.now()); setNow(Date.now()); }}>Start</button>
        : <button className="btn" onClick={() => { onMinutes(Math.max(1, Math.round(el / 60))); setStart(null); }}>Stop · use time</button>}
    </div>
  );
}

export default function CardioCard({ plan, date, sessionId, title = 'Cardio — after lifting' }: { plan: CardioPlan; date: string; sessionId?: number; title?: string }) {
  const logs = useLiveQuery(() => sessionId != null
    ? db.cardio.where('sessionId').equals(sessionId).toArray()
    : db.cardio.where('date').equals(date).filter(c => c.sessionId == null).toArray(), [date, sessionId]) ?? [];
  const [activity, setActivity] = useState<Activity>(plan.activity);
  const [minutes, setMinutes] = useState(plan.minutes);
  const [dist, setDist] = useState('');
  useEffect(() => { setActivity(plan.activity); setMinutes(plan.minutes); }, [plan.id, plan.activity, plan.minutes]);
  const unit = ACTIVITIES[activity].unit;

  async function log() {
    const d = parseFloat(dist);
    await db.cardio.add({ date, sessionId, activity, minutes, distance: unit && d > 0 ? d : undefined, planId: plan.id, timestamp: Date.now() });
    setDist('');
  }

  return (
    <Card className="ex cardio">
      <div className="ex-head"><span className="tag cardio-tag">{plan.optional ? 'Optional' : 'Cardio'}</span><h2>{title}</h2></div>
      <p className="targets">
        {ACTIVITIES[plan.activity].name} · {plan.intensity === 'intervals' && plan.intervals
          ? `${plan.intervals.rounds} × ${plan.intervals.work}s on / ${plan.intervals.rest}s off` : `${plan.minutes} min easy`}
      </p>
      <p className="note">{plan.note}</p>
      {logs.map(l => (
        <button key={l.id} className="set done" onClick={() => db.cardio.delete(l.id!)} aria-label="Logged cardio, tap to remove">
          <span className="check" />
          <span><b>{ACTIVITIES[l.activity].name}</b> · {l.minutes} min{l.distance ? ` · ${l.distance} ${ACTIVITIES[l.activity].unit}` : ''}</span>
          <span className="n" aria-hidden="true">✕</span>
        </button>
      ))}
      {!logs.length && (
        <>
          <div className="plist" role="radiogroup" aria-label="Activity">
            {(Object.keys(ACTIVITIES) as Activity[]).map(a => (
              <button key={a} role="radio" aria-checked={a === activity} className={'chip' + (a === activity ? ' on' : '')} onClick={() => setActivity(a)}>{ACTIVITIES[a].name}</button>
            ))}
          </div>
          <Clock plan={activity === plan.activity ? plan : { ...plan, intensity: 'easy' }} onMinutes={setMinutes} />
          <div className="set cardio-row">
            <Stepper label="min" value={minutes} onChange={m => setMinutes(Math.round(m))} onStep={d => setMinutes(m => Math.max(1, m + d * 5))} />
            {unit
              ? <label className="dist"><input inputMode="decimal" placeholder="optional" value={dist} onChange={e => setDist(e.target.value)} aria-label={`Distance in ${unit}`} /><small>{unit}</small></label>
              : <span />}
            <button className="log" onClick={log} aria-label="Log cardio">Log</button>
          </div>
        </>
      )}
    </Card>
  );
}
