export interface Plate { lb: number; count: number }
/** Placeholder inventory: counts are total plates (both sides). Edited in More → Plates. */
export const DEFAULT_PLATES: Plate[] = [
  { lb: 45, count: 2 }, { lb: 25, count: 2 }, { lb: 10, count: 2 }, { lb: 5, count: 2 }, { lb: 2.5, count: 2 },
];
export const DEFAULT_BAR = 45;

export interface PlateResult { perSide: number[]; total: number; exact: boolean; belowBar: boolean }

/** Closest load ≤ target using pairs from the inventory (fewest plates on ties). */
export function loadBar(target: number, bar: number, inventory: Plate[]): PlateResult {
  if (target < bar) return { perSide: [], total: bar, exact: false, belowBar: true };
  const sizes = inventory.filter(p => p.lb > 0 && p.count >= 2).sort((a, b) => b.lb - a.lb);
  const goal = (target - bar) / 2;
  let best: number[] = [], bestSum = 0;
  const pick: number[] = [];
  const dfs = (i: number, sum: number) => {
    if (sum > bestSum + 1e-9 || (Math.abs(sum - bestSum) < 1e-9 && pick.length < best.length)) { best = [...pick]; bestSum = sum; }
    if (i === sizes.length || Math.abs(sum - goal) < 1e-9) return;
    const { lb, count } = sizes[i];
    const max = Math.min(Math.floor(count / 2), Math.floor((goal - sum + 1e-9) / lb));
    for (let k = max; k >= 0; k--) {
      for (let j = 0; j < k; j++) pick.push(lb);
      dfs(i + 1, sum + k * lb);
      pick.length -= k;
    }
  };
  dfs(0, 0);
  const total = bar + bestSum * 2;
  return { perSide: best, total, exact: Math.abs(total - target) < 1e-9, belowBar: false };
}

export function describe(r: PlateResult, target: number, bar: number) {
  if (r.belowBar) return `Below the ${bar} lb bar`;
  const side = r.perSide.length ? r.perSide.join(' + ') + ' per side' : 'Empty bar';
  return r.exact ? side : `${side} = ${r.total} lb (can't make ${target})`;
}

/** Warm-up loads from the rules: ~50% and ~75% of working weight, rounded down to 5 lb, not below the bar. */
export const warmups = (work: number, bar: number) =>
  [0.5, 0.75].map(f => Math.max(bar, Math.floor((work * f) / 5) * 5));
