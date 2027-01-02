import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, getSettings, saveSettings } from './db';
import type { SessionPerf } from './logic';
import type { Settings } from './types';
import { isLight } from './push';

export function useSettings(): [Settings, (patch: Partial<Settings>) => Promise<void>] {
  const s = useLiveQuery(getSettings, [], DEFAULT_SETTINGS);
  return [s, async patch => saveSettings({ ...(await getSettings()), ...patch })];
}

export type History = Map<string, SessionPerf[]>;
/** person key: '' = you, otherwise the partner id. */
export const personOf = (s: { partnerId?: string }) => s.partnerId ?? '';

/** person → exerciseId → sessions oldest→newest with that exercise's sets. Excludes the given sessions (in progress). */
/** Today-only workouts at another gym never count, except inside another one, where its stand-in lifts are remembered. */
export function useHistories(exclude: number[] = [], oneDay = false) {
  const key = exclude.join(',') + oneDay;
  return useLiveQuery(async () => {
    const ex = new Set(exclude);
    const [sessions, sets] = await Promise.all([db.sessions.toArray(), db.sets.toArray()]);
    const byId = new Map(sessions.map(s => [s.id!, s]));
    const acc = new Map<string, Map<string, Map<number, SessionPerf>>>();
    for (const st of sets) {
      if (ex.has(st.sessionId)) continue;
      const sess = byId.get(st.sessionId);
      if (!sess || (sess.oneDay && !(oneDay && st.exerciseId.includes('@')))) continue;
      const who = personOf(sess);
      let pm = acc.get(who); if (!pm) acc.set(who, (pm = new Map()));
      let m = pm.get(st.exerciseId); if (!m) pm.set(st.exerciseId, (m = new Map()));
      let p = m.get(st.sessionId); if (!p) m.set(st.sessionId, (p = { sessionId: st.sessionId, date: sess.date, sets: [], light: isLight(sess) }));
      p.sets.push(st);
    }
    const out = new Map<string, History>();
    for (const [who, pm] of acc) {
      const h: History = new Map();
      for (const [exId, m] of pm) {
        const list = [...m.values()].sort((a, b) => a.date.localeCompare(b.date) || a.sessionId - b.sessionId);
        list.forEach(p => p.sets.sort((a, b) => a.setIndex - b.setIndex));
        h.set(exId, list);
      }
      out.set(who, h);
    }
    return out;
  }, [key]);
}

/** One person's history (default: you). undefined while loading. */
export function useHistory(excludeSessionId?: number, person = ''): History | undefined {
  const all = useHistories(excludeSessionId != null ? [excludeSessionId] : []);
  return all ? all.get(person) ?? new Map() : undefined;
}
