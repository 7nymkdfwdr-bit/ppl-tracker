import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { forGrams, kcalFrom, macroLine, per100FromServing, type WeighedFood } from './food';
import { searchUsda, type UsdaHit } from './usda';
import { Stepper } from './ui';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
const matches = (name: string, q: string) => norm(q).split(/\s+/).filter(Boolean).every(w => norm(name).includes(w));

/** Label entry → per-100 g food. */
function FoodForm({ initial, onDone }: { initial?: WeighedFood; onDone: (f?: WeighedFood) => void }) {
  const p = initial?.per100;
  const [f, setF] = useState({ name: initial?.name ?? '', serving: '100', protein: p ? String(p.protein) : '', carbs: p ? String(p.carbs) : '', fat: p ? String(p.fat) : '', kcal: p ? String(p.kcal) : '' });
  const n = (s: string) => Math.max(0, parseFloat(s) || 0);
  async function save() {
    const sg = n(f.serving);
    if (!f.name.trim() || !sg) return;
    const per = per100FromServing({ protein: n(f.protein), carbs: n(f.carbs), fat: n(f.fat), kcal: f.kcal ? n(f.kcal) : kcalFrom(n(f.protein), n(f.carbs), n(f.fat)) }, sg);
    const food: WeighedFood = { ...(initial ?? {}), name: f.name.trim(), per100: per, source: initial?.source ?? 'custom' };
    if (initial?.id) await db.foods.put(food); else food.id = await db.foods.add({ ...food });
    onDone(food);
  }
  const field = (k: keyof typeof f, label: string, ph = '0') => (
    <label className="field"><span>{label}</span><input inputMode="decimal" aria-label={label} value={f[k]} placeholder={ph} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <div className="mealform">
      <label className="field"><span>Food name</span><input aria-label="Food name" value={f.name} maxLength={60} placeholder="e.g. Chicken breast, cooked" onChange={e => setF({ ...f, name: e.target.value })} /></label>
      {field('serving', 'Label serving size (g)', '100')}
      <div className="grid4">{field('protein', 'Protein g')}{field('carbs', 'Carbs g')}{field('fat', 'Fat g')}{field('kcal', 'Calories', 'auto')}</div>
      <p className="muted small">Copy the label's numbers for that serving size. The app converts them to per gram, so you can log any weight.</p>
      <div className="quick two">
        <button className="btn primary" onClick={save}>Save food</button>
        <button className="btn" onClick={() => onDone()}>Cancel</button>
      </div>
      {initial?.id && <button className="btn danger" onClick={async () => { if (confirm(`Delete "${initial.name}"?`)) { await db.foods.delete(initial.id!); onDone(); } }}>Delete food</button>}
    </div>
  );
}

export default function WeighFood({ today, onDone }: { today: string; onDone: (msg: string) => void }) {
  const mine = useLiveQuery(() => db.foods.toArray(), []) ?? [];
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<WeighedFood | null>(null);
  const [grams, setGrams] = useState(100);
  const [form, setForm] = useState<WeighedFood | null | 'new'>(null);
  const [usda, setUsda] = useState<UsdaHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const recent = useMemo(() => [...mine].sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0)), [mine]);
  const mineHits = q ? recent.filter(f => matches(f.name, q)) : recent.slice(0, 8);

  const pick = (f: WeighedFood) => { setSel(f); setGrams(f.lastGrams ?? 100); setErr(''); };
  async function search() {
    setBusy(true); setErr(''); setUsda(null);
    try {
      const key = ((await db.kv.get('usdaKey'))?.value as string | undefined) ?? '';
      setUsda(await searchUsda(q.trim(), key));
    } catch (e) { setErr(navigator.onLine === false ? 'USDA search needs internet.' : (e as Error).message); }
    finally { setBusy(false); }
  }

  async function log() {
    if (!sel || grams <= 0) return;
    const m = forGrams(sel.per100, grams);
    await db.food.add({ date: today, name: sel.name, qty: `${grams} g`, source: 'weighed', ...m, timestamp: Date.now() });
    const keep = { ...sel, lastGrams: grams, usedAt: Date.now() };
    if (sel.id) await db.foods.put(keep);
    else { const existing = sel.ref ? await db.foods.where('ref').equals(sel.ref).first() : undefined; if (existing) await db.foods.put({ ...existing, lastGrams: grams, usedAt: Date.now() }); else await db.foods.add(keep); }
    onDone(`Logged ${grams} g ${sel.name}.`);
  }

  if (form) return <FoodForm initial={form === 'new' ? undefined : form} onDone={f => { setForm(null); if (f) pick(f); else setSel(null); }} />;

  if (sel) {
    const m = forGrams(sel.per100, grams);
    return (
      <div className="sheet">
        <h2>{sel.name}</h2>
        <p className="muted small">Per 100 g: {macroLine(sel.per100)} · {sel.source === 'usda' ? 'USDA' : sel.source === 'barcode' ? 'label (scanned)' : 'your label'}</p>
        <Stepper label="grams" name="grams weighed" value={grams} onChange={g => setGrams(Math.round(g))} onStep={d => setGrams(g => Math.max(5, g + d * 5))} />
        <p className="big-macros"><b>{m.protein} g</b> protein · {m.carbs} g carbs · {m.fat} g fat · {m.kcal} kcal</p>
        <div className="quick two">
          <button className="btn primary" disabled={grams <= 0} onClick={log}>Log {grams} g</button>
          <button className="btn" onClick={() => setSel(null)}>Back</button>
        </div>
        {sel.id && sel.source === 'custom' && <button className="btn ghost" onClick={() => setForm(sel)}>Edit food</button>}
      </div>
    );
  }

  const row = (f: WeighedFood, key: string) => (
    <li key={key}><button className="meal-name food-pick" onClick={() => pick(f)}><b>{f.name}</b><small>per 100 g: {macroLine(f.per100)}{f.lastGrams ? ` · last ${f.lastGrams} g` : ''}</small></button></li>
  );
  return (
    <div className="sheet">
      <h2>Weigh & log</h2>
      <p className="muted small">Put the plate on the scale, zero it, add the food, then enter the grams. Weigh it the way the food is named: <b>raw</b> or <b>cooked</b> changes the numbers a lot.</p>
      <input className="search" type="search" value={q} placeholder="Search foods (e.g. chicken breast cooked)" aria-label="Search foods"
        onChange={e => { setQ(e.target.value); setUsda(null); }} onKeyDown={e => e.key === 'Enter' && q.trim().length > 1 && search()} />
      {mineHits.length > 0 && <><h3>{q ? 'Your foods' : 'Recent'}</h3><ul className="meals">{mineHits.map(f => row(f, 'm' + f.id))}</ul></>}
      {q.trim().length > 1 && !usda && <button className="btn" disabled={busy} onClick={search}>{busy ? 'Searching USDA…' : `Search USDA for "${q.trim()}"`}</button>}
      {usda && (usda.length
        ? <><h3>USDA results</h3><ul className="meals">{usda.map(h => row({ name: h.name, per100: h.per100, source: 'usda', ref: 'fdc:' + h.fdcId }, 'u' + h.fdcId))}</ul></>
        : <p className="muted small">No USDA match. Try fewer words, or add it from the label.</p>)}
      {err && <p className="status hold" role="alert">{err}</p>}
      <div className="quick two">
        <button className="btn" onClick={() => setForm('new')}>Add from label</button>
        <button className="btn" onClick={() => onDone('')}>Close</button>
      </div>
    </div>
  );
}
