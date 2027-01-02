import CloudCard from './CloudCard';
import { loadSample } from './preview';
import { useRef, useState } from 'react';
import { exportAll, importAll, wipeAll } from './db';
import { exportSync, exportTrial, importSync, isSyncFile, syncCounts } from './share';
import { useSettings } from './hooks';
import { fmtDate, ymd } from './logic';
import { Card, Toggle } from './ui';
import GymEditor from './GymEditor';
import PlateCalc from './PlateCalc';
import GeminiSetup from './GeminiSetup';
import { bodyweightCsv, cardioCsv, foodCsv, proteinCsv, workoutsCsv } from './csv';

const RULES: [string, string][] = [
  ['Progression', 'Keep the same weight until every set hits the top of the rep range, then add the smallest jump.'],
  ['RIR', 'Reps you had left in the tank. 1–2 RIR on big barbell lifts, 0–1 on isolation work. No true failure on solo squat or bench.'],
  ['Set feedback', 'After each set, tap how many reps you had left. Easier than the target: the next set goes up. Harder (or short of the rep range): it goes down. On target: same weight.'],
  ['Readiness', 'Pick how you feel before starting. "Beat up" starts every lift about 10% lighter; rate your sets and the app brings you back up.'],
  ['Physique focus', 'Extra side-delt and lat volume (lateral raises 4×/week, straight-arm pulldowns) for a wider upper body; strength progression on the main lifts is unchanged.'],
  ['Out of town / school', 'Trained somewhere else? Tap "Out of town workout" or "School workout" on Today, or on any past day in the Calendar. It keeps your streaks and never touches your weights or suggestions.'],
  ['Other gyms', 'On Today, tap "+ New gym" and add photos of the equipment. "Save for later" keeps it as a button on Today, so next time it\'s one tap. Gemini lists what it sees, you check the list, and the app swaps each lift for one that trains the same muscles. "Today only" never changes your usual weights. "Main gym" changes all 6 workouts until you switch back. Machine weights differ between gyms, so use your first set to find the right one.'],
  ['Supersets', 'Do A1, then A2, then rest 60–90 s.'],
  ['Warm-up', '2 min of jump rope, then sets at ~50% and ~75% of working weight on the first lift.'],
  ['Plyometrics', 'After the warm-up, before lifting, while fresh. Low volume in season. Every rep fast and full effort with full rest; stop a set when height or speed drops. Land soft; step down from the box.'],
  ['Cardio', 'After lifting. Mostly easy (you can talk in full sentences); one interval session a week (Thursday jump rope). Sunday: optional easy walk. Until March 1, Tuesday\'s swim is an easy bike ride and Sunday\'s swim is a walk; swims come back automatically after that.'],
  ['Game/meet days', 'On a game or meet day and the day before: no plyos or intervals; cardio easy and optional.'],
  ['Short on time', 'Drop the last exercise, never the first.'],
  ['Basketball/track', 'On game or meet days and the day before, reduce or skip Legs.'],
  ['Deload', 'If lifts stall 2 weeks in a row, do one week at half the sets and 3 RIR.'],
  ['Safety', 'Set safety arms for bench and squat when training alone.'],
  ['Protein', '150–180 g per day.'],
  ['Weigh & log', 'Most accurate way to log. Weigh the food (raw or cooked, matching the food name), pick it, enter grams. Foods come from your labels, scanned products, or a USDA database search; each one is saved after first use and works offline. Your foods remember the last weight you used.'],
  ['Meal photos', 'Gemini estimates each food and its grams; always check the grams before logging. Add oil or butter if it was cooked in fat. Studies find photo estimates are often off by a third or more, and usually too low on big portions. Use saved meals and scanning for foods you eat often.'],
  ['Carbs & fat', 'Auto targets: about 17 kcal per lb of 7-day bodyweight, protein 165 g, fat 25% of calories, carbs fill the rest. Within ±10% counts as on target. When the weekly weight trend leaves +0.25–0.5 lb/week, the app suggests a calorie change (at most once a week).'],
  ['Food logging', 'Save meals you eat often once, then log with one tap. Scan packaged foods for exact label numbers (Open Food Facts, free). Protein from logged food and quick-adds counts toward 150–180 g and the protein streak.'],
  ['Calories', 'Maintenance to a slight surplus, aiming for +0.25–0.5 lb per week.'],
];

export default function More() {
  const [settings, update] = useSettings();
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const today = ymd();

  async function saveFile(name: string, text: string, type: string, label: string) {
    const f = new File([text], name, { type });
    try {
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: name }); setMsg(`${label} shared.`); return; }
    } catch (e) { if ((e as Error).name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg(`${label} downloaded.`);
  }
  const doExport = async () => saveFile(`ppl-backup-${today}.json`, JSON.stringify(await exportAll(), null, 1), 'application/json', 'Backup');
  const csv = async (kind: string, make: () => Promise<string>) => saveFile(`ppl-${kind}-${today}.csv`, await make(), 'text/csv', `${kind[0].toUpperCase() + kind.slice(1)} CSV`);
  async function doImport(f: File) {
    try {
      const data = JSON.parse(await f.text());
      if (isSyncFile(data)) {
        const c = syncCounts(data);
        const parts = [c.forYou && `${c.forYou} workout${c.forYou === 1 ? '' : 's'} logged for you`, c.mine && `${c.from || 'your partner'}'s own ${c.mine} workout${c.mine === 1 ? '' : 's'}`].filter(Boolean);
        if (!confirm(`Sync from ${c.from || 'partner'}: ${parts.join(' and ') || 'nothing new'}? Your other data is not touched; workouts already here are skipped.`)) return;
        const r = await importSync(data);
        const msg = [`Your history: +${r.you.added} workout${r.you.added === 1 ? '' : 's'}`];
        if (r.partner) msg.push(`${r.partner}'s history: +${r.them.added}`);
        setMsg(msg.join(' · ') + '. Suggestions now use them.');
        return;
      }
      if (!confirm('Replace ALL current data with this backup?')) return;
      await importAll(data);
      setMsg('Backup restored.');
    } catch (e) { setMsg('Import failed: ' + (e as Error).message); }
  }
  async function doWipe() {
    if (!confirm('Delete ALL workouts, bodyweight, food and protein data? Export a backup first.')) return;
    await wipeAll(); setMsg('All data wiped.');
  }

  const [editGym, setEditGym] = useState<string | null>(null);
  if (editGym) return <GymEditor gym={settings.gyms.find(g => g.id === editGym)} today={today} settings={settings} update={update} close={() => setEditGym(null)} />;

  const upcoming = settings.gameDayDates.filter(d => d >= today).sort();

  return (
    <div className="page">
      <header className="hero"><h1>More</h1></header>

      {import.meta.env.VITE_PREVIEW && (
        <Card className="preview-card">
          <h2>Push Mode trial</h2>
          <p className="note">This is a separate test copy. It has its own data and never touches or syncs with your real app.</p>
          <ol className="steps">
            <li>In your real app: <b>More → Backup → Export</b>.</li>
            <li>Here: import that file at the bottom of this page.</li>
            <li>Log next week's workouts here. Keep food, bodyweight and cardio in your real app.</li>
            <li>When you're done, tap <b>Send trial workouts</b>, then import that file in your real app. It only adds; nothing is replaced.</li>
          </ol>
          <button className="btn primary" onClick={async () => { const t = await exportTrial(); if (!t.sessions.length) { setMsg('No trial workouts logged yet.'); return; } await saveFile(`ppl-trial-${today}.json`, JSON.stringify(t), 'application/json', `${t.sessions.length} trial workout${t.sessions.length === 1 ? '' : 's'}`); }}>Send trial workouts</button>
          <p className="note small"><b>Don't</b> import a full backup from this page into your real app. Your partner's own workouts should be logged on their phone. This page needs internet to open.</p>
          <button className="btn" onClick={async () => { if (confirm('Replace preview data with 3 weeks of sample workouts?')) { await loadSample(); setMsg('Sample data loaded.'); } }}>Load sample data</button>
        </Card>
      )}

      <Card>
        <h2>Settings</h2>
        <Toggle label="Push Mode" sub="Beat last time, all-out last sets on small lifts" on={!!settings.pushMode} onChange={v => update({ pushMode: v })} />
        <Toggle label="Deload week" sub="Half the sets (rounded up), 3 RIR" on={settings.deloadWeek} onChange={v => update({ deloadWeek: v })} />
        <Toggle label="Rest timer sound" sub="Beep at zero (vibration on Android too)" on={settings.restSound} onChange={v => update({ restSound: v })} />
        <Toggle label="Keep screen on during workouts" sub="So the timer can alert you" on={settings.keepAwake} onChange={v => update({ keepAwake: v })} />
      </Card>

      <Card>
        <h2>My gyms</h2>
        <p className="muted small">Your main gym sets all 6 workouts. Switch any time; each lift keeps its history. For one day somewhere else, pick the gym on Today instead.</p>
        <ul className="hist gyms">
          {[{ id: '', name: 'Home' }, ...settings.gyms].map(g => {
            const main = (settings.gyms.some(x => x.id === settings.mainGym) ? settings.mainGym : '') === g.id;
            return (
              <li key={g.id}><span><b>{g.name}</b></span>
                {main ? <span className="status add">Main gym</span> : <button className="btn send" aria-label={`Make ${g.name} my main gym`} onClick={() => update({ mainGym: g.id || undefined, dayGym: undefined })}>Make main</button>}
                {g.id && <button className="btn send" aria-label={`Edit ${g.name}`} onClick={() => setEditGym(g.id)}>Edit</button>}
                {g.id && !main && <button className="x" aria-label={`Delete ${g.name}`} onClick={() => { if (confirm(`Delete ${g.name}? Workouts you logged there are kept.`)) void update({ gyms: settings.gyms.filter(x => x.id !== g.id) }); }}>✕</button>}
              </li>
            );
          })}
        </ul>
        <button className="btn" onClick={() => setEditGym('new')}>Add a gym</button>
      </Card>

      <PlateCalc />
      <GeminiSetup />

      {!import.meta.env.VITE_PREVIEW && <CloudCard />}

      <Card>
        <h2>Training partners</h2>
        <p className="muted small">Pick a partner on the Today screen before starting. Each partner gets their own weights, history, progression and set feedback. Your calendar, streaks and stats count only your sets.</p>
        <p className="muted small"><b>Partner's own app:</b> they open this same link in Safari and Add to Home Screen; they get every feature with their own data and targets.</p>
        <p className="muted small"><b>Sync by file</b> (if you're not using Auto sync): tap <b>Sync</b> and AirDrop or text the file; they save it, then <b>More → Import</b>. It carries the sets you logged for them plus your own workouts, so each phone knows both of your histories and suggests the right weights. They do the same back from their phone. Syncing again only adds what's new.</p>
        <label className="field"><span>Your name (shown on partners' phones)</span>
          <input defaultValue={settings.myName ?? ''} maxLength={30} aria-label="Your name" placeholder="First name" onBlur={e => { const n = e.target.value.trim(); if (n !== (settings.myName ?? '')) update({ myName: n || undefined }); }} />
        </label>
        {settings.partners.length ? (
          <ul className="hist">
            {settings.partners.map(p => (
              <li key={p.id}>
                <input className="pname" defaultValue={p.name} aria-label={`Rename ${p.name}`} maxLength={30}
                  onBlur={e => { const n = e.target.value.trim(); if (n && n !== p.name) update({ partners: settings.partners.map(x => x.id === p.id ? { ...x, name: n } : x) }); }} />
                <button className="btn send" onClick={async () => {
                  let name = settings.myName;
                  if (!name) {
                    name = prompt('Your first name (shown on your partner\'s phone):')?.trim() || '';
                    if (!name) return;
                    await update({ myName: name });
                  }
                  const f = await exportSync(p);
                  if (!f.forYou.length && !f.mine.length) { setMsg('No workouts to sync yet.'); return; }
                  await saveFile(`ppl-sync-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-to-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${today}.json`, JSON.stringify(f), 'application/json', `Sync file for ${p.name}`);
                }}>Sync</button>
                <button className="x" aria-label={`Remove ${p.name}`} onClick={() => {
                  if (confirm(`Remove ${p.name}? Their logged sets stay in your backup but won't show in the app.`)) update({ partners: settings.partners.filter(x => x.id !== p.id) });
                }}>✕</button>
              </li>
            ))}
          </ul>
        ) : <p className="muted small">No partners yet. Add one on the Today screen.</p>}
      </Card>

      <Card>
        <h2>Game / meet days</h2>
        <div className="inline">
          <input type="date" aria-label="Add game or meet date" min={today}
            onChange={e => { if (e.target.value) { update({ gameDayDates: [...new Set([...settings.gameDayDates, e.target.value])] }); e.target.value = ''; } }} />
        </div>
        {upcoming.length ? (
          <ul className="hist">{upcoming.map(d => <li key={d}><span>{fmtDate(d)}</span>
            <button className="x" aria-label={`Remove ${d}`} onClick={() => update({ gameDayDates: settings.gameDayDates.filter(x => x !== d) })}>✕</button></li>)}</ul>
        ) : <p className="muted small">None scheduled. Legs days on a game day or the day before get the reduced version.</p>}
      </Card>

      <Card>
        <h2>Backup</h2>
        <p className="muted small">All data lives only on this phone. Export a backup now and then (save it to Files or iCloud Drive).</p>
        <div className="quick">
          <button className="btn primary" onClick={doExport}>Export</button>
          <button className="btn" onClick={() => file.current?.click()}>Import</button>
          <button className="btn danger" onClick={doWipe}>Wipe</button>
        </div>
        <p className="muted small">CSV for spreadsheets (Excel, Numbers, Google Sheets). CSV can't be imported back; use Export for backups.</p>
        <div className="quick">
          <button className="btn" onClick={() => csv('workouts', workoutsCsv)}>Workouts CSV</button>
          <button className="btn" onClick={() => csv('bodyweight', bodyweightCsv)}>Bodyweight CSV</button>
          <button className="btn" onClick={() => csv('nutrition-daily', proteinCsv)}>Daily macros CSV</button>
          <button className="btn" onClick={() => csv('food-log', foodCsv)}>Food log CSV</button>
          <button className="btn" onClick={() => csv('cardio', cardioCsv)}>Cardio CSV</button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void doImport(f); e.target.value = ''; }} />
        {msg && <p className="status hold" role="status">{msg}</p>}
      </Card>

      <Card>
        <h2>Rules</h2>
        <dl className="rules">{RULES.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </Card>
    </div>
  );
}
