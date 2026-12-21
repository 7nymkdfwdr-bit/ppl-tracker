import { useState } from 'react';
import { useSettings } from './hooks';
import { describe, loadBar, warmups } from './plates';
import { Card, Stepper } from './ui';

const COLORS: Record<string, string> = { '45': '#3d7bff', '25': '#2fbf71', '10': '#f2f2f2', '5': '#ff5a5a', '2.5': '#ffcc4d' };

function BarPic({ perSide }: { perSide: number[] }) {
  return (
    <div className="barpic" aria-hidden>
      <span className="sleeve" />
      {perSide.map((lb, i) => (
        <i key={i} style={{ height: 30 + Math.sqrt(lb / 45) * 70 + '%', width: lb >= 25 ? 16 : 11, background: COLORS[String(lb)] ?? '#bbb' }} />
      ))}
      <span className="shaft" />
    </div>
  );
}

export default function PlateCalc() {
  const [settings, update] = useSettings();
  const [target, setTarget] = useState(135);
  const [newSize, setNewSize] = useState('');
  const { plates, barLb } = settings;
  const r = loadBar(target, barLb, plates);
  const setCount = (lb: number, count: number) =>
    update({ plates: plates.map(p => (p.lb === lb ? { ...p, count: Math.max(0, count) } : p)) });
  const addSize = () => {
    const lb = parseFloat(newSize);
    if (lb > 0 && !plates.some(p => p.lb === lb)) update({ plates: [...plates, { lb, count: 2 }].sort((a, b) => b.lb - a.lb) });
    setNewSize('');
  };

  return (
    <Card>
      <h2>Plate calculator</h2>
      <Stepper label="lb total" decimal value={target} onChange={setTarget} onStep={d => setTarget(t => Math.max(0, t + d * 5))} />
      <BarPic perSide={r.perSide} />
      <p className={'status ' + (r.exact ? 'add' : 'stalled')} role="status">{describe(r, target, barLb)}</p>
      {!r.belowBar && (
        <p className="muted small">Warm-up: {warmups(target, barLb).map(w => `${w} lb (${describe(loadBar(w, barLb, plates), w, barLb)})`).join(' · ')}</p>
      )}
      <details>
        <summary>Your plates (total count, both sides)</summary>
        <p className="muted small">Starting counts are placeholders. Set them to what you actually own.</p>
        <ul className="hist">
          {plates.map(p => (
            <li key={p.lb}>
              <span>{p.lb} lb</span>
              <span className="mini">
                <button className="x" aria-label={`Fewer ${p.lb} lb plates`} onClick={() => setCount(p.lb, p.count - 1)}>−</button>
                <b>{p.count}</b>
                <button className="x" aria-label={`More ${p.lb} lb plates`} onClick={() => setCount(p.lb, p.count + 1)}>+</button>
                <button className="x" aria-label={`Remove ${p.lb} lb`} onClick={() => update({ plates: plates.filter(x => x.lb !== p.lb) })}>✕</button>
              </span>
            </li>
          ))}
        </ul>
        <div className="inline">
          <input inputMode="decimal" placeholder="Add plate size (lb), e.g. 1.25" value={newSize} onChange={e => setNewSize(e.target.value)} aria-label="New plate size" />
          <button className="btn" onClick={addSize}>Add</button>
        </div>
        <div className="inline">
          <label className="field" style={{ flex: 1 }}>
            <span>Bar weight (lb)</span>
            <input inputMode="decimal" defaultValue={barLb} key={barLb} aria-label="Bar weight"
              onBlur={e => { const n = parseFloat(e.target.value); if (n >= 0) update({ barLb: n }); }} />
          </label>
        </div>
      </details>
    </Card>
  );
}
