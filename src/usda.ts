import { kcalFrom, type Macros } from './food';

/** USDA FoodData Central search (Foundation + SR Legacy: generic foods, values per 100 g). */
export interface UsdaHit { fdcId: number; name: string; per100: Macros; dataType: string }
interface Nut { nutrientNumber?: string; nutrientName?: string; unitName?: string; value?: number }

const byNum = (ns: Nut[], ...nums: string[]) => {
  for (const n of nums) { const x = ns.find(v => v.nutrientNumber === n && typeof v.value === 'number'); if (x) return x; }
  return undefined;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Pull protein (203), fat (204), carbs (205), kcal (208, else Atwater 958/957, else computed). */
export function parseUsdaFood(f: { fdcId: number; description: string; dataType?: string; foodNutrients?: Nut[] }): UsdaHit | null {
  const ns = f.foodNutrients ?? [];
  const p = byNum(ns, '203')?.value, fat = byNum(ns, '204')?.value, c = byNum(ns, '205')?.value;
  if (p == null && fat == null && c == null) return null;
  const protein = r1(p ?? 0), fatG = r1(fat ?? 0), carbs = r1(c ?? 0);
  const e = ns.find(v => v.nutrientNumber === '208' && v.unitName?.toUpperCase() === 'KCAL') ?? byNum(ns, '958', '957');
  const kcal = Math.round(e?.value ?? kcalFrom(protein, carbs, fatG));
  const name = f.description.charAt(0) + f.description.slice(1).toLowerCase();
  return { fdcId: f.fdcId, name, per100: { protein, carbs, fat: fatG, kcal }, dataType: f.dataType ?? '' };
}

export async function searchUsda(query: string, apiKey = 'DEMO_KEY'): Promise<UsdaHit[]> {
  const u = new URL('https://api.nal.usda.gov/fdc/v1/foods/search');
  u.searchParams.set('query', query);
  u.searchParams.set('dataType', 'Foundation,SR Legacy');
  u.searchParams.set('pageSize', '25');
  u.searchParams.set('api_key', apiKey || 'DEMO_KEY');
  const res = await fetch(u);
  if (res.status === 429) throw new Error('USDA search limit reached for this hour. Try again later, or add a free USDA key in More → Meal photos.');
  if (res.status === 403) throw new Error('USDA rejected the search key. Check it in More.');
  if (!res.ok) throw new Error(`USDA search failed (${res.status}).`);
  const j = await res.json() as { foods?: Parameters<typeof parseUsdaFood>[0][] };
  return (j.foods ?? []).map(parseUsdaFood).filter((x): x is UsdaHit => !!x);
}
