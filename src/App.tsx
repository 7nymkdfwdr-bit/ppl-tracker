import { useEffect, useState } from 'react';
import Today from './Today';
import SessionView from './SessionView';
import History from './History';
import Body from './Body';
import More from './More';
import Calendar from './Calendar';
import { useSettings } from './hooks';
import { setTimerSound, timer, useTimers } from './timer';

const TABS = [['today', 'Today'], ['calendar', 'Calendar'], ['history', 'Progress'], ['body', 'Body'], ['more', 'More']] as const;
type Tab = typeof TABS[number][0];

function TimerBar() {
  const ts = useTimers();
  const [settings] = useSettings();
  if (!ts.length) return null;
  const many = ts.length > 1;
  const nameOf = (who: string) => who === 'me' ? 'You' : settings.partners.find(p => p.id === who)?.name ?? 'Partner';
  return (
    <>
      {ts.map(t => {
        const pct = t.duration ? (t.remaining / t.duration) * 100 : 0;
        const done = t.remaining === 0;
        const who = nameOf(t.who);
        return (
          <div key={t.who} className={'timer' + (done ? ' done' : '') + (many ? ' compact' : '')} role="timer" aria-live="polite">
            <i style={{ width: pct + '%' }} />
            <div>
              <small>{many ? who + ' · ' : ''}{done ? 'Rest over — go' : `Rest · ${t.label}`}</small>
              <b>{Math.floor(t.remaining / 60)}:{String(t.remaining % 60).padStart(2, '0')}</b>
            </div>
            <button onClick={() => timer.add(-15, t.who)} aria-label={`Minus 15 seconds for ${who}`}>−15</button>
            <button onClick={() => timer.add(15, t.who)} aria-label={`Plus 15 seconds for ${who}`}>+15</button>
            <button onClick={() => timer.stop(t.who)} aria-label={`Dismiss timer for ${who}`}>{done ? 'OK' : 'Skip'}</button>
          </div>
        );
      })}
    </>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [settings] = useSettings();
  useEffect(() => { setTimerSound(settings.restSound); }, [settings.restSound]);
  useEffect(() => { document.querySelector('main')?.scrollTo(0, 0); }, [tab, sessionId]);

  return (
    <>
      <main>
        {tab === 'today' && (sessionId != null
          ? <SessionView id={sessionId} close={() => setSessionId(null)} />
          : <Today openSession={setSessionId} />)}
        {tab === 'calendar' && <Calendar openSession={id => { setSessionId(id); setTab('today'); }} />}
        {tab === 'history' && <History />}
        {tab === 'body' && <Body />}
        {tab === 'more' && <More />}
      </main>
      <footer className="dock">
        <TimerBar />
        <nav className="tabs">
          {TABS.map(([k, label]) => (
            <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k} onClick={() => setTab(k)}>{label}</button>
          ))}
        </nav>
      </footer>
    </>
  );
}
