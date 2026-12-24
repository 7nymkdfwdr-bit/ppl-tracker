import type { ReactNode } from 'react';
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
const ICON: Record<string, ReactNode> = {
  today: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  history: <path d="M4 19h16M6 15l4-4 3 3 5-6" />,
  body: <><circle cx="12" cy="5" r="2" /><path d="M5 9.5l7 1.5 7-1.5M12 11v4.5M9 21l3-5.5 3 5.5" /></>,
  more: <><circle cx="5.5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18.5" cy="12" r="1.3" /></>,
};
const Icon = ({ k }: { k: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[k]}</svg>;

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
            <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k} onClick={() => setTab(k)}><Icon k={k} />{label}</button>
          ))}
        </nav>
      </footer>
    </>
  );
}
