import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { fmtDate, rollingAvg, weeklyTrend, ymd } from './logic';
import { Card, LineChart } from './ui';

const P_MIN = 150, P_MAX = 180;

export default function Body() {
  const today = ymd();
  const bw = useLiveQuery(() => db.bodyweight.orderBy('date').toArray(), []) ?? [];
  const protein = useLiveQuery(() => db.protein.where('date').equals(today).toArray(), [today]) ?? [];
  const [lb, setLb] = useState('');
  const [grams, setGrams] = useState('');

  const todays = bw.find(e => e.date === today);
  const trend = weeklyTrend(bw, today);
  const total = protein.reduce((a, p) => a + p.grams, 0);
  const recent = bw.slice(-28);

  async function saveBw() {
    const n = parseFloat(lb);
    if (!(n > 50 && n < 600)) return;
    await db.bodyweight.put({ date: today, lb: n });
    setLb('');
  }
  const addP = (g: number) => g > 0 && db.protein.add({ date: today, grams: g });

  return (
    <div className="page">
      <header className="hero"><h1>Body</h1><small>{fmtDate(today)}</small></header>

      <Card>
        <h2>Bodyweight</h2>
        <div className="inline">
          <input inputMode="decimal" placeholder={todays ? `${todays.lb} logged — update` : 'Morning weight (lb)'} value={lb}
            onChange={e => setLb(e.target.value)} onKeyDown={e => e.key === 'Enter' && saveBw()} aria-label="Bodyweight in lb" />
          <button className="btn primary" onClick={saveBw}>Save</button>
        </div>
        <div className="stats">
          <div><small>Today</small><b>{todays ? todays.lb : '—'}</b></div>
          <div><small>7-day avg</small><b>{trend?.avg != null ? trend.avg.toFixed(1) : '—'}</b></div>
          <div><small>Weekly change</small><b>{trend?.change != null ? (trend.change >= 0 ? '+' : '') + trend.change.toFixed(2) : '—'}</b></div>
        </div>
        <p className={'status ' + (trend?.flag ? 'stalled' : trend?.change != null ? 'add' : 'new')}>
          {trend?.flag ?? (trend?.change != null ? 'On target: +0.25 to +0.5 lb per week.' : 'Target: +0.25 to +0.5 lb per week. Needs 8+ days of entries.')}
        </p>
        <LineChart series={[
          { name: 'Daily', color: 'var(--muted)', points: recent.map(e => ({ x: e.date, y: e.lb })) },
          { name: '7-day avg', color: 'var(--accent)', points: recent.map(e => ({ x: e.date, y: +rollingAvg(bw, e.date)!.toFixed(1) })) },
        ]} />
        {bw.length > 0 && (
          <details>
            <summary>All entries ({bw.length})</summary>
            <ul className="hist">
              {[...bw].reverse().map(e => (
                <li key={e.date}><span>{fmtDate(e.date)}</span><span>{e.lb} lb</span>
                  <button className="x" aria-label={`Delete ${e.date}`} onClick={() => db.bodyweight.delete(e.date)}>✕</button></li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      <Card>
        <h2>Protein</h2>
        <div className="big-num"><b>{total}</b> g <small>/ {P_MIN}–{P_MAX} g</small></div>
        <div className="bar" aria-hidden>
          <i style={{ width: Math.min(100, (total / 200) * 100) + '%' }} className={total >= P_MIN ? 'ok' : ''} />
          <span style={{ left: (P_MIN / 200) * 100 + '%', width: ((P_MAX - P_MIN) / 200) * 100 + '%' }} />
        </div>
        <p className="muted small">{total < P_MIN ? `${P_MIN - total} g to go` : total <= P_MAX ? 'Target hit.' : 'Above target — fine.'}</p>
        <div className="quick">
          {[20, 30, 40].map(g => <button key={g} className="btn" onClick={() => addP(g)}>+{g} g</button>)}
        </div>
        <div className="inline">
          <input inputMode="numeric" placeholder="Custom grams" value={grams} onChange={e => setGrams(e.target.value)} aria-label="Custom protein grams" />
          <button className="btn" onClick={() => { addP(parseInt(grams) || 0); setGrams(''); }}>Add</button>
        </div>
        {protein.length > 0 && (
          <ul className="hist">
            {protein.map(p => <li key={p.id}><span>+{p.grams} g</span><button className="x" aria-label="Remove" onClick={() => db.protein.delete(p.id!)}>✕</button></li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}
