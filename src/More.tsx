import { useRef, useState } from 'react';
import { exportAll, importAll, wipeAll } from './db';
import { exportPartner, importPartner, isShareFile } from './share';
import { useSettings } from './hooks';
import { fmtDate, ymd } from './logic';
import { Card, Toggle } from './ui';
import PlateCalc from './PlateCalc';
import GeminiSetup from './GeminiSetup';
import { bodyweightCsv, cardioCsv, foodCsv, proteinCsv, workoutsCsv } from './csv';

const RULES: [string, string][] = [
  ['Progression', 'Keep the same weight until every set hits the top of the rep range, then add the smallest jump.'],
  ['RIR', 'Reps you had left in the tank. 1–2 RIR on big barbell lifts, 0–1 on isolation work. No true failure on solo squat or bench.'],
  ['Set feedback', 'After each set, tap how many reps you had left. Easier than the target: the next set goes up. Harder (or short of the rep range): it goes down. On target: same weight.'],
  ['Readiness', 'Pick how you feel before starting. "Beat up" starts every lift about 10% lighter; rate your sets and the app brings you back up.'],
  ['Physique focus', 'Extra side-delt and lat volume (lateral raises 4×/week, straight-arm pulldowns) for a wider upper body; strength progression on the main lifts is unchanged.'],
  ['Supersets', 'Do A1, then A2, then rest 60–90 s.'],
  ['Warm-up', '2 min of jump rope, then sets at ~50% and ~75% of working weight on the first lift.'],
  ['Plyometrics', 'After the warm-up, before lifting, while fresh. Low volume in season. Every rep fast and full effort with full rest; stop a set when height or speed drops. Land soft; step down from the box.'],
  ['Cardio', 'After lifting. Mostly easy (you can talk in full sentences); one interval session a week (Thursday jump rope). Sunday: optional easy swim or walk.'],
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
      if (isShareFile(data)) {
        const n = data.sessions.length;
        if (!confirm(`Add ${n} workout${n === 1 ? '' : 's'} your partner logged for you? Your other data is not touched; workouts you already have are skipped.`)) return;
        const r = await importPartner(data);
        setMsg(`Added ${r.added} workout${r.added === 1 ? '' : 's'} (${r.sets} sets)${r.skipped ? `; ${r.skipped} already here` : ''}. Your progression now uses them.`);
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

  const upcoming = settings.gameDayDates.filter(d => d >= today).sort();

  return (
    <div className="page">
      <header className="hero"><h1>More</h1></header>

      <Card>
        <h2>Settings</h2>
        <Toggle label="Deload week" sub="Half the sets (rounded up), 3 RIR" on={settings.deloadWeek} onChange={v => update({ deloadWeek: v })} />
        <Toggle label="Rest timer sound" sub="Beep at zero (vibration on Android too)" on={settings.restSound} onChange={v => update({ restSound: v })} />
        <Toggle label="Keep screen on during workouts" sub="So the timer can alert you" on={settings.keepAwake} onChange={v => update({ keepAwake: v })} />
      </Card>

      <PlateCalc />
      <GeminiSetup />

      <Card>
        <h2>Training partners</h2>
        <p className="muted small">Pick a partner on the Today screen before starting. Each partner gets their own weights, history, progression and set feedback. Your calendar, streaks and stats count only your sets.</p>
        <p className="muted small"><b>Partner's own app:</b> they open this same link in Safari and Add to Home Screen; they get every feature with their own data and targets. Tap <b>Send</b> to share their logged workouts (AirDrop or Messages); they save the file, then <b>More → Import</b>. Sending again only adds new workouts.</p>
        {settings.partners.length ? (
          <ul className="hist">
            {settings.partners.map(p => (
              <li key={p.id}>
                <input className="pname" defaultValue={p.name} aria-label={`Rename ${p.name}`} maxLength={30}
                  onBlur={e => { const n = e.target.value.trim(); if (n && n !== p.name) update({ partners: settings.partners.map(x => x.id === p.id ? { ...x, name: n } : x) }); }} />
                <button className="btn send" onClick={async () => {
                  const f = await exportPartner(p.id, p.name);
                  if (!f.sessions.length) { setMsg(`No workouts logged for ${p.name} yet.`); return; }
                  await saveFile(`ppl-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-workouts-${today}.json`, JSON.stringify(f), 'application/json', `${p.name}'s ${f.sessions.length} workouts`);
                }}>Send</button>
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
