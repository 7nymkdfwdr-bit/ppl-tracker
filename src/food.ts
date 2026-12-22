import { db } from './db';

export interface Macros { protein: number; carbs: number; fat: number; kcal: number }
export interface SavedMeal extends Macros { id?: number; name: string; barcode?: string }
export interface FoodEntry extends Macros { id?: number; date: string; name: string; qty: string; source: 'meal' | 'barcode' | 'photo' | 'weighed'; timestamp: number }
/** A food logged by weight: nutrition per 100 g (as weighed: raw or cooked is part of the name). */
export interface WeighedFood { id?: number; name: string; per100: Macros; source: 'custom' | 'usda' | 'barcode'; ref?: string; lastGrams?: number; usedAt?: number }
export interface Product { code: string; name: string; brand?: string; servingLabel?: string; servingG?: number; perServing: Macros | null; per100: Macros | null; manual?: boolean }

export const ZERO: Macros = { protein: 0, carbs: 0, fat: 0, kcal: 0 };
const r1 = (n: number) => Math.round(n * 10) / 10;
export const scale = (m: Macros, f: number): Macros => ({ protein: r1(m.protein * f), carbs: r1(m.carbs * f), fat: r1(m.fat * f), kcal: Math.round(m.kcal * f) });
export const sum = (xs: Macros[]): Macros => xs.reduce((a, m) => ({ protein: r1(a.protein + m.protein), carbs: r1(a.carbs + m.carbs), fat: r1(a.fat + m.fat), kcal: a.kcal + Math.round(m.kcal) }), ZERO);
/** Calories from macros when a label gives none: 4 / 4 / 9 kcal per gram. */
export const kcalFrom = (p: number, c: number, f: number) => Math.round(p * 4 + c * 4 + f * 9);
export const macroLine = (m: Macros) => `P ${r1(m.protein)} · C ${r1(m.carbs)} · F ${r1(m.fat)} · ${Math.round(m.kcal)} kcal`;

// ---------- Open Food Facts ----------
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
function pick(n: Record<string, unknown>, suffix: '100g' | 'serving'): Macros | null {
  const protein = num(n[`proteins_${suffix}`]), carbs = num(n[`carbohydrates_${suffix}`]), fat = num(n[`fat_${suffix}`]);
  let kcal = num(n[`energy-kcal_${suffix}`]);
  if (isNaN(kcal)) { const kj = num(n[`energy-kj_${suffix}`] ?? n[`energy_${suffix}`]); if (!isNaN(kj)) kcal = kj / 4.184; }
  if ([protein, carbs, fat].every(isNaN)) return null;
  const p = isNaN(protein) ? 0 : protein, c = isNaN(carbs) ? 0 : carbs, f = isNaN(fat) ? 0 : fat;
  return { protein: r1(p), carbs: r1(c), fat: r1(f), kcal: Math.round(isNaN(kcal) ? kcalFrom(p, c, f) : kcal) };
}

/** Parse an Open Food Facts v2 product response. null = not found / no nutrition. */
export function parseOff(json: unknown, code: string): Product | null {
  const j = json as { status?: number; product?: Record<string, unknown> };
  if (!j || j.status !== 1 || !j.product) return null;
  const p = j.product, n = (p.nutriments ?? {}) as Record<string, unknown>;
  const per100 = pick(n, '100g'), perServing = pick(n, 'serving');
  if (!per100 && !perServing) return null;
  const sq = num(p.serving_quantity);
  return {
    code,
    name: String(p.product_name || p.generic_name || 'Unnamed product').trim(),
    brand: p.brands ? String(p.brands).split(',')[0].trim() : undefined,
    servingLabel: p.serving_size ? String(p.serving_size) : undefined,
    servingG: !isNaN(sq) && sq > 0 ? sq : undefined,
    perServing: perServing ?? (per100 && !isNaN(sq) && sq > 0 ? scale(per100, sq / 100) : null),
    per100,
  };
}

export const validBarcode = (c: string) => /^\d{8,14}$/.test(c);

/** US UPC-A (12 digits) and EAN-13 with a leading 0 are the same product: store everything as 13 digits. */
export const normBarcode = (c: string) => (c.length === 12 ? '0' + c : c);
const altBarcode = (c: string) => (c.length === 13 && c.startsWith('0') ? c.slice(1) : null);

/** Cached product, else Open Food Facts (13-digit form, then 12-digit). Throws on network failure. */
export async function lookup(raw: string): Promise<Product | null> {
  const code = normBarcode(raw);
  const cached = await db.products.get(code);
  if (cached) return cached;
  const fields = 'product_name,generic_name,brands,serving_size,serving_quantity,nutriments';
  for (const c of [code, altBarcode(code)]) {
    if (!c) continue;
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=${fields}`);
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`Lookup failed (${res.status})`);
    const p = parseOff(await res.json(), code);
    if (p) { await db.products.put(p); return p; }
  }
  return null;
}

/** Protein per day from quick-adds plus logged foods. */
export async function proteinByDate(): Promise<Map<string, number>> {
  const t = new Map<string, number>();
  for (const p of await db.protein.toArray()) t.set(p.date, (t.get(p.date) ?? 0) + p.grams);
  for (const f of await db.food.toArray()) t.set(f.date, r1((t.get(f.date) ?? 0) + f.protein));
  return t;
}

/** Label gives nutrition per serving of N grams → per 100 g. */
export const per100FromServing = (m: Macros, servingG: number): Macros => scale(m, 100 / servingG);
export const forGrams = (per100: Macros, g: number): Macros => scale(per100, g / 100);
