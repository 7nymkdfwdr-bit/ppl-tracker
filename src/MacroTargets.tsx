import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { useSettings } from './hooks';
import { macroAdjustment, macroTargets, weeklyTrend, type Targets } from './logic';
import type { Macros } from './food';

/** Within ±10% counts as on target. */
function Stat({ label, val, target, unit }: { label: string; val: number; target?: number; unit: string }) {
  const v = Math.round(val);
  const pct = target ? val / target : 0;
  const cls = !target ? '' : pct > 1.1 ? 'over' : pct >= 0.9 ? 'ok' : '';
  return (
    <div className={'tstat ' + cls}>
      <small>{label}</small>
      <b>{v}{unit}</b>{target ? <span className="of">of {target}{unit}</span> : null}
      {target ? <i className="mini" aria-hidden><em style={{ width: Math.min(100, pct * 100) + '%' }} /></i> : null}
    </div>
  );
}

export default function MacroTargets({ tot, today }: { tot: Macros; today: string }) {
  const [settings, update] = useSettings();
  const bw = useLiveQuery(() => db.bodyweight.toArray(), []) ?? [];
  const trend = weeklyTrend(bw, today);
  const m = settings.macros;
  const t: Targets | null = macroTargets(m, trend?.avg ?? null);
  const adj = m.mode === 'auto' ? macroAdjustment(trend?.change ?? null, m.lastAdjust, today) : null;
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ kcal: '', carbs: '', fat: '' });

  const remaining = t ? [
    t.carbs - tot.carbs > 5 ? `${Math.round(t.carbs - tot.carbs)} g carbs` : null,
    t.fat - tot.fat > 3 ? `${Math.round(t.fat - tot.fat)} g fat` : null,
  ].filter(Boolean) : [];

  function openEdit() {
    const base = t ?? { kcal: m.kcal, carbs: m.carbs, fat: m.fat };
    setF({ kcal: String(base.kcal), carbs: String(base.carbs), fat: String(base.fat) });
    setEdit(true);
  }
  const n = (s: string) => Math.max(0, Math.round(parseFloat(s) || 0));
  const manualKcal = 165 * 4 + n(f.carbs) * 4 + n(f.fat) * 9;

  return (
    <>
      <div className="stats">
        <Stat label="Carbs" val={tot.carbs} target={t?.carbs} unit=" g" />
        <Stat label="Fat" val={tot.fat} target={t?.fat} unit=" g" />
        <Stat label="Calories" val={tot.kcal} target={t?.kcal} unit="" />
      </div>
      {t && remaining.length > 0 && <p className="muted small">Left today: {remaining.join(' · ')}</p>}
      {!t && <p className="muted small">Log your bodyweight on this tab to get carb and fat targets.</p>}
      {adj && t && (
        <div className="adjust">
          <p className="small"><b>{adj.why}.</b> Suggest {adj.kcal > 0 ? '+' : ''}{adj.kcal} kcal/day ({adj.kcal > 0 ? '+' : ''}{Math.round(adj.kcal / 4)} g carbs).</p>
          <div className="quick two">
            <button className="btn primary" onClick={() => update({ macros: { ...m, adjust: m.adjust + adj.kcal, lastAdjust: today } })}>Apply</button>
            <button className="btn" onClick={() => update({ macros: { ...m, lastAdjust: today } })}>Not this week</button>
          </div>
        </div>
      )}
      <details className="targets" open={edit} onToggle={e => { if ((e.target as HTMLDetailsElement).open && !edit) openEdit(); if (!(e.target as HTMLDetailsElement).open) setEdit(false); }}>
        <summary>Targets{t ? `: ${t.protein} P · ${t.carbs} C · ${t.fat} F · ${t.kcal} kcal` : ''}{t && !t.auto ? ' (custom)' : ''}</summary>
        {edit && (
          <div className="mealform">
            {m.mode === 'auto' ? (
              <p className="muted small">
                Auto from your 7-day bodyweight{trend?.avg ? ` (${trend.avg.toFixed(1)} lb)` : ''}: about 17 kcal per lb for 6 lifting days plus practice, aiming for +0.25–0.5 lb/week.
                Protein 165 g, fat 0.4 g per lb, carbs fill the rest. {m.adjust ? `Weekly adjustments so far: ${m.adjust > 0 ? '+' : ''}${m.adjust} kcal.` : ''} Targets follow your weight as it changes.
              </p>
            ) : <p className="muted small">Custom targets. Protein stays at the program's 150–180 g.</p>}
            <div className="grid4">
              <label className="field"><span>Carbs g</span><input inputMode="numeric" aria-label="Carbs target" value={f.carbs} onChange={e => setF({ ...f, carbs: e.target.value })} /></label>
              <label className="field"><span>Fat g</span><input inputMode="numeric" aria-label="Fat target" value={f.fat} onChange={e => setF({ ...f, fat: e.target.value })} /></label>
            </div>
            <p className="muted small">= {manualKcal} kcal with 165 g protein</p>
            <div className="quick two">
              <button className="btn primary" onClick={async () => { await update({ macros: { ...m, mode: 'manual', kcal: manualKcal, carbs: n(f.carbs), fat: n(f.fat) } }); setEdit(false); }}>Save custom</button>
              {m.mode === 'manual'
                ? <button className="btn" onClick={async () => { await update({ macros: { ...m, mode: 'auto' } }); setEdit(false); }}>Back to auto</button>
                : <button className="btn" onClick={() => setEdit(false)}>Close</button>}
            </div>
            {m.mode === 'auto' && m.adjust !== 0 && <button className="btn ghost" onClick={() => update({ macros: { ...m, adjust: 0 } })}>Reset weekly adjustments</button>}
          </div>
        )}
      </details>
    </>
  );
}
