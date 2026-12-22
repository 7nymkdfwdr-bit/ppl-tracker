import { useRef, useState } from 'react';
import { db } from './db';
import { macroLine, scale, sum } from './food';
import { analyzePhoto, getGemini, photoToJpeg, type PhotoItem } from './gemini';
import { Stepper } from './ui';

interface Row extends PhotoItem { base: PhotoItem; key: number }
const EXTRAS: PhotoItem[] = [
  { name: 'Olive oil, 1 tbsp', grams: 14, protein: 0, carbs: 0, fat: 14, kcal: 124 },
  { name: 'Butter, 1 tbsp', grams: 14, protein: 0.1, carbs: 0, fat: 11.5, kcal: 102 },
  { name: 'Cheese, shredded ¼ cup', grams: 28, protein: 6.5, carbs: 0.4, fat: 9, kcal: 110 },
];
let seq = 0;
const row = (i: PhotoItem): Row => ({ ...i, base: i, key: ++seq });
const resize = (r: Row, g: number): Row => ({ ...r, ...scale(r.base, r.base.grams ? g / r.base.grams : 0), grams: g });

/** Photo → Gemini estimate → user review → log. Nothing is logged without review. */
export default function PhotoMeal({ today, onDone, onNeedKey }: { today: string; onDone: (msg: string) => void; onNeedKey: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notes, setNotes] = useState('');
  const [name, setName] = useState('');

  async function analyze() {
    if (!img) return;
    const cfg = await getGemini();
    if (!cfg) { onNeedKey(); return; }
    setBusy(true); setErr('');
    try {
      const r = await analyzePhoto(cfg, await photoToJpeg(img.blob), hint);
      setRows(r.items.map(row)); setNotes(r.notes);
      setName(r.items.slice(0, 3).map(i => i.name.split(',')[0]).join(', '));
    } catch (e) {
      setErr(navigator.onLine === false ? 'Photo analysis needs internet.' : (e as Error).message || 'Analysis failed. Try again.');
    } finally { setBusy(false); }
  }

  const tot = rows ? sum(rows) : null;
  async function log(save: boolean) {
    if (!rows?.length || !tot) return;
    const label = name.trim() || 'Photo meal';
    await db.food.add({ date: today, name: label, qty: rows.map(r => `${r.name} ${r.grams} g`).join('; ').slice(0, 200), source: 'photo', ...tot, timestamp: Date.now() });
    if (save) await db.meals.add({ name: label, ...tot });
    onDone(`Logged ${label}${save ? ' and saved it to your meals' : ''}.`);
  }

  if (!rows) return (
    <div className="sheet">
      <h2>Meal photo</h2>
      <input ref={file} type="file" accept="image/*" hidden aria-label="Choose meal photo" onChange={e => {
        const f = e.target.files?.[0]; if (!f) return;
        if (img) URL.revokeObjectURL(img.url);
        setImg({ blob: f, url: URL.createObjectURL(f) }); setErr('');
      }} />
      {img ? <img className="meal-photo" src={img.url} alt="Selected meal" /> : <p className="muted small">Take a photo from above with the whole plate in view, or pick one from your library.</p>}
      <button className="btn" onClick={() => file.current?.click()}>{img ? 'Choose a different photo' : 'Take or choose photo'}</button>
      <label className="field"><span>Notes (optional, improves accuracy)</span>
        <input value={hint} onChange={e => setHint(e.target.value)} maxLength={300} placeholder="e.g. 8 oz chicken, cooked in olive oil" aria-label="Notes about the meal" />
      </label>
      {err && <p className="status hold" role="alert">{err}</p>}
      <div className="quick two">
        <button className="btn primary" disabled={!img || busy} onClick={analyze}>{busy ? 'Analyzing…' : 'Analyze'}</button>
        <button className="btn" onClick={() => onDone('')}>Cancel</button>
      </div>
      <p className="muted small">The photo is sent to Google Gemini for analysis. You review every number before anything is logged.</p>
    </div>
  );

  return (
    <div className="sheet">
      <h2>Check the estimate</h2>
      <p className="muted small">Photo estimates are often off by a third or more, and usually too low on big portions. Fix the grams if you know them; macros update to match.</p>
      {notes && <p className="small">Gemini: {notes}</p>}
      <ul className="photo-items">
        {rows.map(r => (
          <li key={r.key}>
            <div className="pi-head">
              <input className="pi-name" value={r.name} aria-label="Food name" onChange={e => setRows(rows.map(x => x.key === r.key ? { ...x, name: e.target.value } : x))} />
              <button className="x" aria-label={`Remove ${r.name}`} onClick={() => setRows(rows.filter(x => x.key !== r.key))}>✕</button>
            </div>
            <div className="pi-body">
              <Stepper label="grams" name={`grams of ${r.name}`} value={r.grams}
                onChange={g => setRows(rows.map(x => x.key === r.key ? resize(x, Math.round(g)) : x))}
                onStep={d => setRows(rows.map(x => x.key === r.key ? resize(x, Math.max(5, x.grams + d * 10)) : x))} />
              <small className="muted">{macroLine(r)}</small>
            </div>
          </li>
        ))}
      </ul>
      <div className="quick">
        {EXTRAS.map(x => <button key={x.name} className="btn" onClick={() => setRows([...rows, row(x)])}>+ {x.name.split(',')[0]}</button>)}
      </div>
      {tot && <p className="big-macros"><b>{tot.protein} g</b> protein · {tot.carbs} g carbs · {tot.fat} g fat · {tot.kcal} kcal</p>}
      <label className="field"><span>Meal name</span><input value={name} onChange={e => setName(e.target.value)} maxLength={60} aria-label="Meal name" /></label>
      <div className="quick two">
        <button className="btn primary" disabled={!rows.length} onClick={() => log(false)}>Log meal</button>
        <button className="btn" disabled={!rows.length} onClick={() => log(true)}>Log + save meal</button>
      </div>
      <button className="btn ghost" onClick={() => { setRows(null); }}>Back to photo</button>
    </div>
  );
}
