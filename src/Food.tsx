import { useCallback, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { kcalFrom, lookup, macroLine, normBarcode, scale, sum, type Macros, type Product, type SavedMeal } from './food';
import { Card, Stepper } from './ui';
import Scanner from './Scanner';
import PhotoMeal from './PhotoMeal';
import MacroTargets from './MacroTargets';
import WeighFood from './WeighFood';

const P_MIN = 150, P_MAX = 180;
const fmtQ = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Create / edit a saved meal. */
function MealForm({ initial, onDone }: { initial: Partial<SavedMeal>; onDone: () => void }) {
  const [f, setF] = useState({
    name: initial.name ?? '', protein: initial.protein?.toString() ?? '', carbs: initial.carbs?.toString() ?? '',
    fat: initial.fat?.toString() ?? '', kcal: initial.kcal?.toString() ?? '',
  });
  const n = (s: string) => Math.max(0, parseFloat(s) || 0);
  const auto = kcalFrom(n(f.protein), n(f.carbs), n(f.fat));
  async function save() {
    if (!f.name.trim()) return;
    const m: SavedMeal = { name: f.name.trim(), protein: n(f.protein), carbs: n(f.carbs), fat: n(f.fat), kcal: f.kcal ? n(f.kcal) : auto, barcode: initial.barcode };
    if (initial.id) await db.meals.update(initial.id, m as Partial<SavedMeal>); else await db.meals.add(m);
    if (m.barcode) await db.products.put({ code: m.barcode, name: m.name, perServing: { protein: m.protein, carbs: m.carbs, fat: m.fat, kcal: m.kcal }, per100: null, manual: true });
    onDone();
  }
  const field = (k: keyof typeof f, label: string) => (
    <label className="field"><span>{label}</span>
      <input inputMode="decimal" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} aria-label={label} placeholder={k === 'kcal' ? `${auto} (auto)` : '0'} />
    </label>
  );
  return (
    <div className="mealform">
      <label className="field"><span>Meal name</span>
        <input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} aria-label="Meal name" placeholder="e.g. Chicken, rice & broccoli" maxLength={60} />
      </label>
      <div className="grid4">{field('protein', 'Protein g')}{field('carbs', 'Carbs g')}{field('fat', 'Fat g')}{field('kcal', 'Calories')}</div>
      <p className="muted small">Per serving, as you usually eat it. Weigh it once if you can; calories fill in from the macros if left blank.</p>
      <div className="quick two">
        <button className="btn primary" onClick={save}>{initial.id ? 'Save changes' : 'Save meal'}</button>
        <button className="btn" onClick={onDone}>Cancel</button>
      </div>
      {initial.id && <button className="btn danger" onClick={async () => { if (confirm(`Delete "${initial.name}"?`)) { await db.meals.delete(initial.id!); onDone(); } }}>Delete meal</button>}
    </div>
  );
}

/** Scanned product: choose servings or grams, then log or save as a meal. */
function ProductSheet({ p, today, onDone, onRescan, onManual }: { p: Product; today: string; onDone: (msg: string) => void; onRescan: () => void; onManual: () => void }) {
  const [byServing, setByServing] = useState(!!p.perServing);
  const [q, setQ] = useState(p.perServing ? 1 : p.servingG ?? 100);
  const canToggle = !!p.perServing && !!p.per100;
  const switchMode = (s: boolean) => { setByServing(s); setQ(s ? 1 : p.servingG ?? 100); };
  const m: Macros = byServing ? scale(p.perServing!, q) : scale(p.per100!, q / 100);
  const qty = byServing ? `${fmtQ(q)} serving${q === 1 ? '' : 's'}${p.servingLabel ? ` (${p.servingLabel})` : ''}` : `${q} g`;
  const title = [p.brand, p.name].filter(Boolean).join(' ');
  return (
    <div className="sheet">
      <h2>{title}</h2>
      <p className="muted small">{byServing ? `Per serving${p.servingLabel ? ` (${p.servingLabel})` : ''}: ${macroLine(p.perServing!)}` : `Per 100 g: ${macroLine(p.per100!)}`}{p.manual ? ' · your entry' : ' · Open Food Facts'}</p>
      {canToggle && (
        <div className="seg two" role="radiogroup" aria-label="Log by">
          <button role="radio" aria-checked={byServing} className={byServing ? 'on' : ''} onClick={() => switchMode(true)}>Servings</button>
          <button role="radio" aria-checked={!byServing} className={!byServing ? 'on' : ''} onClick={() => switchMode(false)}>Grams (weighed)</button>
        </div>
      )}
      <Stepper label={byServing ? 'servings' : 'grams'} decimal value={q}
        onChange={v => setQ(v)} onStep={d => setQ(x => Math.max(byServing ? 0.5 : 5, x + d * (byServing ? 0.5 : 5)))} />
      <p className="big-macros"><b>{m.protein} g</b> protein · {m.carbs} g carbs · {m.fat} g fat · {m.kcal} kcal</p>
      <div className="quick two">
        <button className="btn primary" onClick={async () => { await db.food.add({ date: today, name: title, qty, source: 'barcode', ...m, timestamp: Date.now() }); onDone(`Logged ${title}.`); }}>Log it</button>
        {byServing || !p.per100
          ? <button className="btn" onClick={async () => { await db.meals.add({ name: title, barcode: p.code, ...(byServing ? p.perServing! : m) }); onDone(`Saved "${title}" to your meals.`); }}>Save as meal</button>
          : <button className="btn" onClick={async () => { const ex = await db.foods.where('ref').equals('bc:' + p.code).first(); if (!ex) await db.foods.add({ name: title, per100: p.per100!, source: 'barcode', ref: 'bc:' + p.code, lastGrams: q, usedAt: Date.now() }); onDone(`Saved "${title}" to Weigh & log.`); }}>Save for weighing</button>}
      </div>
      <div className="quick two">
        <button className="btn ghost" onClick={onRescan}>Scan another</button>
        <button className="btn ghost" onClick={onManual}>Numbers wrong? Enter them</button>
      </div>
    </div>
  );
}

export default function Food({ today }: { today: string }) {
  const quick = useLiveQuery(() => db.protein.where('date').equals(today).toArray(), [today]) ?? [];
  const foods = useLiveQuery(() => db.food.where('date').equals(today).toArray(), [today]) ?? [];
  const meals = useLiveQuery(() => db.meals.orderBy('name').toArray(), []) ?? [];
  const [grams, setGrams] = useState('');
  const [mode, setMode] = useState<null | 'scan' | 'form' | 'photo' | 'weigh'>(null);
  const [formInit, setFormInit] = useState<Partial<SavedMeal>>({});
  const [product, setProduct] = useState<Product | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [servings, setServings] = useState(1);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const tot = sum([...foods, ...quick.map(p => ({ protein: p.grams, carbs: 0, fat: 0, kcal: p.grams * 4 }))]);
  const addP = (g: number) => g > 0 && db.protein.add({ date: today, grams: g });

  const onCode = useCallback(async (raw: string) => {
    const code = normBarcode(raw);
    setMode(null); setBusy(true); setMsg(''); setProduct(null);
    try {
      const p = await lookup(code);
      if (p) setProduct(p);
      else { setFormInit({ barcode: code }); setMode('form'); setMsg(`Barcode ${code} isn't in Open Food Facts. Enter the label numbers once and it'll be remembered.`); }
    } catch {
      setFormInit({ barcode: code }); setMode('form'); setMsg('Lookup needs internet. Enter the label numbers instead, or try again when online.');
    } finally { setBusy(false); }
  }, []);

  async function logMeal(m: SavedMeal, s: number) {
    await db.food.add({ date: today, name: m.name, qty: `${fmtQ(s)} serving${s === 1 ? '' : 's'}`, source: 'meal', ...scale(m, s), timestamp: Date.now() });
    setOpen(null); setServings(1); setMsg(`Logged ${m.name}.`);
  }

  return (
    <Card>
      <h2>Food</h2>
      <div className="big-num"><b>{fmtQ(tot.protein)}</b> g protein <small>/ {P_MIN}–{P_MAX} g</small></div>
      <div className="bar" aria-hidden>
        <i style={{ width: Math.min(100, (tot.protein / 200) * 100) + '%' }} className={tot.protein >= P_MIN ? 'ok' : ''} />
        <span style={{ left: (P_MIN / 200) * 100 + '%', width: ((P_MAX - P_MIN) / 200) * 100 + '%' }} />
      </div>
      <p className="muted small">{tot.protein < P_MIN ? `${fmtQ(P_MIN - tot.protein)} g protein to go` : tot.protein <= P_MAX ? 'Protein target hit.' : 'Above target — fine.'}</p>
      <MacroTargets tot={tot} today={today} />

      <div className="quick quad">
        <button className="btn primary" onClick={() => { setMsg(''); setProduct(null); setMode('weigh'); }}>Weigh & log</button>
        <button className="btn" onClick={() => { setMsg(''); setProduct(null); setMode('scan'); }}>Scan</button>
        <button className="btn" onClick={() => { setMsg(''); setProduct(null); setMode('photo'); }}>Meal photo</button>
        <button className="btn" onClick={() => { setMsg(''); setProduct(null); setFormInit({}); setMode('form'); }}>New meal</button>
      </div>
      {busy && <p className="muted small" role="status">Looking up…</p>}
      {msg && <p className="status hold" role="status">{msg}</p>}
      {mode === 'weigh' && <WeighFood today={today} onDone={m => { setMode(null); setMsg(m); }} />}
      {mode === 'photo' && <PhotoMeal today={today} onDone={m => { setMode(null); setMsg(m); }}
        onNeedKey={() => { setMode(null); setMsg('Meal photos need a free Google Gemini key. Set it up in More → Meal photos (takes 2 minutes).'); }} />}
      {mode === 'scan' && <Scanner onCode={onCode} onClose={() => setMode(null)} />}
      {mode === 'form' && <MealForm key={JSON.stringify(formInit)} initial={formInit} onDone={() => { setMode(null); setFormInit({}); }} />}
      {product && <ProductSheet p={product} today={today} onDone={m => { setProduct(null); setMsg(m); }} onRescan={() => { setProduct(null); setMode('scan'); }}
        onManual={() => { setFormInit({ barcode: product.code, name: [product.brand, product.name].filter(Boolean).join(' '), ...(product.perServing ?? {}) }); setProduct(null); setMode('form'); }} />}

      <h3>Saved meals</h3>
      {!meals.length && <p className="muted small">None yet. Add your regular foods (shake, usual breakfast, go-to dinner) once, then log them with one tap.</p>}
      <ul className="meals">
        {meals.map(m => (
          <li key={m.id}>
            <div className="meal-row">
              <button className="meal-name" onClick={() => { setOpen(open === m.id ? null : m.id!); setServings(1); }} aria-expanded={open === m.id}>
                <b>{m.name}</b><small>{macroLine(m)}</small>
              </button>
              <button className="btn small-log" onClick={() => logMeal(m, 1)} aria-label={`Log 1 serving of ${m.name}`}>+ Log</button>
            </div>
            {open === m.id && (
              <div className="meal-more">
                <Stepper label="servings" decimal value={servings} onChange={setServings} onStep={d => setServings(s => Math.max(0.5, s + d * 0.5))} />
                <button className="btn primary" onClick={() => logMeal(m, servings)}>Log {fmtQ(servings)}</button>
                <button className="btn" onClick={() => { setFormInit(m); setMode('form'); setOpen(null); }}>Edit</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <h3>Quick protein</h3>
      <div className="quick">
        {[20, 30, 40].map(g => <button key={g} className="btn" onClick={() => addP(g)}>+{g} g</button>)}
      </div>
      <div className="inline">
        <input inputMode="numeric" placeholder="Custom grams" value={grams} onChange={e => setGrams(e.target.value)} aria-label="Custom protein grams" />
        <button className="btn" onClick={() => { addP(parseInt(grams) || 0); setGrams(''); }}>Add</button>
      </div>

      {(foods.length > 0 || quick.length > 0) && (
        <>
          <h3>Today</h3>
          <ul className="hist food">
            {foods.map(f => <li key={'f' + f.id}><span><b>{f.name}</b><br /><small className="muted">{f.qty} · {macroLine(f)}</small></span><button className="x" aria-label={`Remove ${f.name}`} onClick={() => db.food.delete(f.id!)}>✕</button></li>)}
            {quick.map(p => <li key={'q' + p.id}><span>Quick protein +{p.grams} g</span><button className="x" aria-label="Remove" onClick={() => db.protein.delete(p.id!)}>✕</button></li>)}
          </ul>
        </>
      )}
    </Card>
  );
}
