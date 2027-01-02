import { db } from './db';
import { GEAR, GEAR_KEYS, type Gear } from './alts';
import { kcalFrom, type Macros } from './food';

/** Stored on this phone only (kv 'gemini'); never exported in backups. */
export interface GeminiCfg { key: string; model?: string; models?: string[] }
export interface PhotoItem extends Macros { name: string; grams: number }
export interface PhotoResult { items: PhotoItem[]; notes: string }

const API = 'https://generativelanguage.googleapis.com/v1beta';
export const getGemini = async () => ((await db.kv.get('gemini'))?.value as GeminiCfg | undefined) ?? null;
export const setGemini = (c: GeminiCfg | null) => (c ? db.kv.put({ key: 'gemini', value: c }) : db.kv.delete('gemini'));

interface ApiModel { name: string; supportedGenerationMethods?: string[] }
/** Pick multimodal Flash models (stable before preview, newest first), then Flash-Lite as fallback for quota. */
export function rankModels(list: ApiModel[]): string[] {
  const ok = list.filter(m => m.supportedGenerationMethods?.includes('generateContent'))
    .map(m => m.name.replace(/^models\//, ''))
    .filter(n => /^gemini-/.test(n) && /flash/.test(n) && !/image|tts|live|audio|embed|thinking|exp|8b|computer|native|robotics/.test(n));
  const ver = (n: string) => parseFloat(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? '0');
  const score = (n: string) => (/lite/.test(n) ? 0 : 1000) + (n.endsWith('-latest') ? 500 : 0) + (/preview/.test(n) ? 0 : 100) + ver(n);
  return [...new Set(ok)].sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}

async function call(key: string, path: string, body?: unknown) {
  const res = await fetch(`${API}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

export class GeminiError extends Error { constructor(msg: string, public kind: 'key' | 'quota' | 'model' | 'other') { super(msg); } }
function fail(status: number, json: { error?: { message?: string } }): never {
  const m = json?.error?.message ?? `HTTP ${status}`;
  if (status === 400 && /api key/i.test(m) || status === 401 || status === 403) throw new GeminiError('Google rejected the API key. Check it in More → Food APIs.', 'key');
  if (status === 429) throw new GeminiError("Free daily photo limit reached for today. Enter it by hand, or try again tomorrow.", 'quota');
  if (status === 404) throw new GeminiError(m, 'model');
  throw new GeminiError(`Gemini error: ${m}`, 'other');
}

/** Validate a key and store it with the ranked model list. */
export async function connect(key: string): Promise<GeminiCfg> {
  const { status, json } = await call(key.trim(), 'models?pageSize=200');
  if (status !== 200) fail(status, json);
  const models = rankModels((json as { models?: ApiModel[] }).models ?? []);
  if (!models.length) throw new GeminiError('No Gemini Flash model is available to this key.', 'model');
  const cfg = { key: key.trim(), model: models[0], models };
  await setGemini(cfg);
  return cfg;
}

const n0 = (v: unknown) => { const x = typeof v === 'number' ? v : parseFloat(String(v)); return isFinite(x) && x > 0 ? Math.round(x * 10) / 10 : 0; };
function replyJson(json: unknown): unknown {
  const parts = (json as { candidates?: { content?: { parts?: { text?: string }[] } }[] })?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map(p => p.text ?? '').join('').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try { return JSON.parse(text); } catch { throw new GeminiError("Couldn't read the photo analysis. Try again.", 'other'); }
}
/** Parse the model's JSON reply into clean items. Throws if nothing usable. */
export function parsePhotoReply(json: unknown): PhotoResult {
  const o = replyJson(json) as { items?: unknown[]; notes?: unknown };
  const items = (Array.isArray(o.items) ? o.items : []).map(raw => {
    const r = raw as Record<string, unknown>;
    const protein = n0(r.protein), carbs = n0(r.carbs), fat = n0(r.fat);
    return { name: String(r.name ?? '').trim().slice(0, 60), grams: Math.round(n0(r.grams)), protein, carbs, fat, kcal: Math.round(n0(r.kcal) || kcalFrom(protein, carbs, fat)) };
  }).filter(i => i.name && i.grams > 0);
  if (!items.length) throw new GeminiError("No food found in that photo. Try a clearer shot from above.", 'other');
  return { items, notes: typeof o.notes === 'string' ? o.notes.slice(0, 300) : '' };
}

const PROMPT = `You are a nutrition estimator. Identify each distinct food in this photo of a meal.
For each item estimate the edible portion in grams AS SERVED (cooked weight for cooked foods), then its protein, carbohydrate and fat in grams and kcal for that portion, using USDA FoodData Central values for the closest matching food.
Use visual cues for scale (plate ~27 cm, fork, hand, packaging). Include visible sauces, dressings, cheese and drinks as separate items. If a food looks pan-fried, roasted or sautéed, include the likely cooking oil or butter as its own item.
Don't merge different foods. Don't invent foods you can't see. If the user gave notes, trust them over the photo.
In "notes", briefly state anything uncertain (e.g. "rice portion hard to judge; sauce assumed").`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      name: { type: 'STRING' }, grams: { type: 'NUMBER' }, protein: { type: 'NUMBER' }, carbs: { type: 'NUMBER' }, fat: { type: 'NUMBER' }, kcal: { type: 'NUMBER' },
    }, required: ['name', 'grams', 'protein', 'carbs', 'fat', 'kcal'] } },
    notes: { type: 'STRING' },
  },
  required: ['items', 'notes'],
};

/** Ask for JSON about some photos (base64 JPEG). Falls through to the next model on a missing model or quota. */
async function ask<T>(cfg: GeminiCfg, jpegs: string[], text: string, responseSchema: unknown, parse: (json: unknown) => T): Promise<T> {
  const body = {
    contents: [{ role: 'user', parts: [...jpegs.map(data => ({ inline_data: { mime_type: 'image/jpeg', data } })), { text }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0.2 },
  };
  const order = [...new Set([cfg.model, ...(cfg.models ?? [])].filter(Boolean) as string[])].slice(0, 4);
  let last: GeminiError | null = null;
  for (const m of order) {
    const { status, json } = await call(cfg.key, `models/${m}:generateContent`, body);
    if (status === 200) {
      if (m !== cfg.model) await setGemini({ ...cfg, model: m });
      return parse(json);
    }
    try { fail(status, json); } catch (e) {
      last = e as GeminiError;
      if (last.kind !== 'quota' && last.kind !== 'model') throw last;
    }
  }
  throw last ?? new GeminiError('No model available.', 'model');
}

export const analyzePhoto = (cfg: GeminiCfg, jpegB64: string, hint: string): Promise<PhotoResult> =>
  ask(cfg, [jpegB64], PROMPT + (hint.trim() ? `\n\nUser notes: ${hint.trim().slice(0, 300)}` : ''), SCHEMA, parsePhotoReply);

// ---------- gym equipment ----------
export interface GearResult { gear: Gear[]; notes: string }
/** Only known equipment gets through, whatever the model says. */
export function parseGearReply(json: unknown): GearResult {
  const o = replyJson(json) as { equipment?: unknown[]; notes?: unknown };
  const seen = new Set(Array.isArray(o?.equipment) ? o.equipment : []);
  const gear = GEAR_KEYS.filter(k => seen.has(k));
  if (!gear.length) throw new GeminiError("Couldn't spot any equipment. Try a wider, brighter photo, or tick it by hand.", 'other');
  return { gear, notes: typeof o.notes === 'string' ? o.notes.slice(0, 300) : '' };
}
export const analyzeGym = (cfg: GeminiCfg, jpegs: string[]): Promise<GearResult> => ask(cfg, jpegs,
  `These photos show workout equipment in one gym. List which of these are clearly visible in any photo, using only the keys:
${GEAR_KEYS.map(k => `${k}: ${GEAR[k]}`).join('\n')}
Don't guess at equipment you can't see. "barbell" means a free bar with plates, not a Smith machine bar. "rack" means a squat or power rack. A cable station with a high pulley counts as "cables". In "notes", briefly name anything you were unsure about.`,
  { type: 'OBJECT', properties: { equipment: { type: 'ARRAY', items: { type: 'STRING', enum: GEAR_KEYS } }, notes: { type: 'STRING' } }, required: ['equipment', 'notes'] }, parseGearReply);

/** Downscale to ≤1024 px JPEG and return base64 (no data: prefix). */
export async function photoToJpeg(file: Blob, max = 1024): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL('image/jpeg', 0.82).split(',')[1];
}
