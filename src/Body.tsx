import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { fmtDate, rollingAvg, weeklyTrend, ymd } from './logic';
import { Card, LineChart } from './ui';
import Food from './Food';

export default function Body() {
  const today = ymd();
  const bw = useLiveQuery(() => db.bodyweight.orderBy('date').toArray(), []) ?? [];
  const [lb, setLb] = useState('');

  const todays = bw.find(e => e.date === today);
  const trend = weeklyTrend(bw, today);
  const recent = bw.slice(-28);

  async function saveBw() {
    const n = parseFloat(lb);
    if (!(n > 50 && n < 600)) return;
    await db.bodyweight.put({ date: today, lb: n });
    setLb('');
  }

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

      <Food today={today} />
    </div>
  );
}
