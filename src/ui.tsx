import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Toggle({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className={'toggle' + (on ? ' on' : '')} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span><b>{label}</b>{sub && <small>{sub}</small>}</span>
      <i aria-hidden />
    </button>
  );
}

export function Stepper({ value, onChange, onStep, label, decimal, name }: {
  value: number; onChange: (v: number) => void; onStep: (dir: 1 | -1) => void; label: string; decimal?: boolean; name?: string;
}) {
  const a11y = name ?? label;
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  return (
    <div className="stepper">
      <button aria-label={`Less ${a11y}`} onClick={() => onStep(-1)}>−</button>
      <label>
        <input inputMode={decimal ? 'decimal' : 'numeric'} value={text} aria-label={a11y}
          onFocus={e => e.target.select()}
          onChange={e => { setText(e.target.value); const n = parseFloat(e.target.value); if (!isNaN(n) && n >= 0) onChange(n); }}
          onBlur={() => setText(String(value))} />
        <small>{label}</small>
      </label>
      <button aria-label={`More ${a11y}`} onClick={() => onStep(1)}>+</button>
    </div>
  );
}

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <section className={'card ' + className}>{children}</section>;

/** Simple multi-line chart drawn to the SVG's width. */
export function LineChart({ series, height = 180 }: {
  series: { name: string; color: string; points: { x: string; y: number }[] }[]; height?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 320)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const xs = [...new Set(series.flatMap(s => s.points.map(p => p.x)))].sort();
  const ys = series.flatMap(s => s.points.map(p => p.y));
  if (xs.length < 2) return <p className="muted">Log at least two sessions to see a chart.</p>;
  const lo = Math.floor(Math.min(...ys) * 0.95), hi = Math.ceil(Math.max(...ys) * 1.05) || 1;
  const pl = 40, pr = 10, pt = 10, pb = 22;
  const X = (x: string) => pl + (xs.indexOf(x) / (xs.length - 1)) * (w - pl - pr);
  const Y = (y: number) => pt + (1 - (y - lo) / (hi - lo || 1)) * (height - pt - pb);
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  return (
    <div>
      <svg ref={ref} width="100%" height={height} role="img" aria-label="Progress chart">
        {ticks.map(t => <g key={t}><line x1={pl} x2={w - pr} y1={Y(t)} y2={Y(t)} className="grid" /><text x={pl - 6} y={Y(t) + 4} textAnchor="end" className="axis">{t}</text></g>)}
        <text x={pl} y={height - 4} className="axis">{xs[0].split('#')[0].slice(5)}</text>
        <text x={w - pr} y={height - 4} textAnchor="end" className="axis">{xs[xs.length - 1].split('#')[0].slice(5)}</text>
        {series.map(s => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth={2.5} points={s.points.map(p => `${X(p.x)},${Y(p.y)}`).join(' ')} />
            {s.points.map(p => <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r={3} fill={s.color} />)}
          </g>
        ))}
      </svg>
      <div className="legend">{series.map(s => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
    </div>
  );
}
