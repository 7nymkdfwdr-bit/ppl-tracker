import { useRef, useState } from 'react';
import { GEAR, GEAR_KEYS, type Gear } from './alts';
import { analyzeGym, getGemini, photoToJpeg } from './gemini';
import { gymLifts, options, type Gym } from './gyms';
import { PROGRAM, WORKOUT_IDS, exById, type Settings, type WorkoutId } from './types';
import { Card } from './ui';

const MAX_PHOTOS = 6;

/** Photos → equipment checklist (always editable) → the program fitted to it → use it today or as the main gym. */
export default function GymEditor({ gym, today, focus, settings, update, close }: {
  gym?: Gym; today: string; focus?: WorkoutId; settings: Settings; update: (p: Partial<Settings>) => Promise<void>; close: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(gym?.name ?? '');
  const [gear, setGear] = useState<Gear[]>(gym?.gear ?? []);
  const [picks, setPicks] = useState(gym?.picks ?? {});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null);

  async function scan(files: File[]) {
    if (!files.length) return;
    const cfg = await getGemini();
    if (!cfg) { setMsg({ bad: true, text: 'Photos need your free Gemini key (More → Food APIs). You can still tick the equipment by hand below.' }); return; }
    setBusy(true); setMsg(null);
    try {
      const jpegs: string[] = [];
      for (const f of files.slice(0, MAX_PHOTOS)) jpegs.push(await photoToJpeg(f));
      const r = await analyzeGym(cfg, jpegs);
      setGear(g => GEAR_KEYS.filter(k => g.includes(k) || r.gear.includes(k)));
      setMsg({ bad: false, text: `Found: ${r.gear.map(k => GEAR[k]).join(', ')}. Check the list below.${r.notes ? ` Gemini: ${r.notes}` : ''}${files.length > MAX_PHOTOS ? ` Only the first ${MAX_PHOTOS} photos were used.` : ''}` });
    } catch (e) {
      setMsg({ bad: true, text: navigator.onLine === false ? 'Photos need internet. You can tick the equipment by hand.' : (e as Error).message || 'That didn\'t work. Try again.' });
    } finally { setBusy(false); }
  }

  async function save(use: 'today' | 'main' | 'only') {
    const g: Gym = { id: gym?.id ?? crypto.randomUUID(), name: name.trim() || 'New gym', gear, picks };
    const gyms = gym ? settings.gyms.map(x => x.id === g.id ? g : x) : [...settings.gyms, g];
    await update({ gyms, ...(use === 'today' ? { dayGym: { date: today, id: g.id } } : use === 'main' ? { mainGym: g.id, dayGym: undefined } : {}) });
    close();
  }

  const workout = (w: WorkoutId) => (
    <ol className="plan gym-plan">
      {gymLifts(w, { gear, picks }).map(({ slot, id }) => {
        const opts = options(slot, gear), home = exById(slot)!;
        return (
          <li key={slot}>
            {id ? (
              <select aria-label={`Exercise in place of ${home.name}`} value={id} onChange={e => setPicks({ ...picks, [slot]: e.target.value })}>
                {opts.map(o => <option key={o} value={o}>{exById(o)!.name}</option>)}
              </select>
            ) : <b>Left out</b>}
            <span>{id && exById(id)!.name === home.name ? 'Same as home' : id ? `Instead of ${home.name}` : `Nothing here replaces ${home.name}`}</span>
          </li>
        );
      })}
    </ol>
  );

  const first = focus ?? 'pushA';
  const isMain = !!gym && settings.mainGym === gym.id;
  return (
    <div className="page">
      <header className="hero"><small>{gym ? 'Edit gym' : 'New gym'}</small><h1>{name.trim() || 'New gym'}</h1></header>
      <Card>
        <label className="field"><span>Name</span><input value={name} maxLength={30} placeholder="e.g. Hotel, College rec" aria-label="Gym name" onChange={e => setName(e.target.value)} /></label>
        <input ref={file} type="file" accept="image/*" multiple hidden aria-label="Choose gym photos" onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void scan(f); }} />
        <button className="btn primary" disabled={busy} onClick={() => file.current?.click()}>{busy ? 'Looking…' : 'Add photos of the equipment'}</button>
        <p className="muted small">Up to {MAX_PHOTOS} at a time. Add more any time. Photos go to Google Gemini and aren't saved in this app; try to keep people out of them.</p>
        {msg && <p className={'status ' + (msg.bad ? 'hold' : 'add')} role="status">{msg.text}</p>}
      </Card>
      <Card>
        <h2>Equipment</h2>
        <p className="muted small">Tap to add or remove.</p>
        <div className="chips wrap">
          {GEAR_KEYS.map(k => <button key={k} className={'chip' + (gear.includes(k) ? ' on' : '')} aria-pressed={gear.includes(k)} onClick={() => setGear(gear.includes(k) ? gear.filter(x => x !== k) : [...gear, k])}>{GEAR[k]}</button>)}
        </div>
      </Card>
      <Card>
        <h2>{PROGRAM.workouts[first].name} here</h2>
        <p className="muted small">Same muscles, sets and effort as your plan. Tap a lift to choose a different one.</p>
        {workout(first)}
        {WORKOUT_IDS.filter(w => w !== first).map(w => <details key={w}><summary>{PROGRAM.workouts[w].name}</summary>{workout(w)}</details>)}
      </Card>
      {isMain
        ? <button className="btn primary big" onClick={() => save('only')}>Save changes</button>
        : <>
          <button className="btn primary big" onClick={() => save('today')}>Use today only</button>
          <p className="muted small center">Keeps your streak. Your usual weights don't change.</p>
          <button className="btn" onClick={() => save('main')}>Make this my main gym</button>
          <p className="muted small center">Changes all 6 workouts until you switch back. Your history is kept.</p>
          <button className="btn" onClick={() => save('only')}>{gym ? 'Save changes only' : 'Save for later'}</button>
          {!gym && <p className="muted small center">Nothing changes today. It'll be a button on Today, one tap when you're there.</p>}
        </>}
      <button className="btn ghost" onClick={close}>Cancel</button>
    </div>
  );
}
