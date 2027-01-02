import Dexie, { type Table } from 'dexie';
import type { Session, SetLog, BodyweightEntry, ProteinEntry, Settings, CardioLog } from './types';
import { DEFAULT_PLATES, DEFAULT_BAR } from './plates';
import type { FoodEntry, SavedMeal, Product, WeighedFood } from './food';

class DB extends Dexie {
  sessions!: Table<Session, number>;
  sets!: Table<SetLog, number>;
  bodyweight!: Table<BodyweightEntry, string>;
  protein!: Table<ProteinEntry, number>;
  kv!: Table<{ key: string; value: unknown }, string>;
  cardio!: Table<CardioLog, number>;
  food!: Table<FoodEntry, number>;
  meals!: Table<SavedMeal, number>;
  products!: Table<Product, string>;
  foods!: Table<WeighedFood, number>;
  constructor() {
    super(import.meta.env.VITE_PREVIEW ? 'ppl-preview' : 'ppl-tracker'); // preview build keeps its own data
    this.version(1).stores({
      sessions: '++id, date, workoutId',
      sets: '++id, sessionId, exerciseId, [sessionId+exerciseId]',
      bodyweight: 'date',
      protein: '++id, date',
      kv: 'key',
    });
    this.version(2).stores({ cardio: '++id, date, sessionId' });
    this.version(3).stores({ food: '++id, date', meals: '++id, name', products: 'code' });
    this.version(4).stores({ foods: '++id, name, ref' });
  }
}
export const db = new DB();

export const DEFAULT_SETTINGS: Settings = { units: 'lb', restSound: true, gameDayDates: [], awayDates: [], schoolDates: [], gyms: [], deloadWeek: false, keepAwake: true, plates: DEFAULT_PLATES, barLb: DEFAULT_BAR, partners: [], macros: { mode: 'auto', adjust: 0, kcal: 3000, carbs: 400, fat: 75 }, pushMode: !!import.meta.env.VITE_PREVIEW };

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings');
  return { ...DEFAULT_SETTINGS, ...(row?.value as Partial<Settings> | undefined) };
}
export async function saveSettings(s: Settings) { await db.kv.put({ key: 'settings', value: s }); }

const TABLES = ['sessions', 'sets', 'bodyweight', 'protein', 'kv', 'cardio', 'food', 'meals', 'products', 'foods'] as const;

const PRIVATE_KV = ['gemini', 'usdaKey', 'cloudKnown'];

export async function exportAll() {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  data.kv = (data.kv as { key: string }[]).filter(r => !PRIVATE_KV.includes(r.key)); // API keys stay on this phone
  return { app: 'ppl-tracker', version: 1, exportedAt: new Date().toISOString(), data };
}

export async function importAll(json: unknown) {
  const j = json as { app?: string; data?: Record<string, unknown[]> };
  if (j?.app !== 'ppl-tracker' || !j.data) throw new Error('Not a PPL Tracker backup file.');
  const keep = (await db.kv.bulkGet(PRIVATE_KV)).filter(Boolean);
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      if (Array.isArray(j.data![t])) await db.table(t).bulkAdd(t === 'kv' ? (j.data![t] as { key: string }[]).filter(r => !PRIVATE_KV.includes(r.key)) : j.data![t]);
    }
    for (const k of keep) await db.kv.put(k!);
  });
}

export async function wipeAll() {
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) await db.table(t).clear();
  });
}
