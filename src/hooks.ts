import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, getSettings, saveSettings } from './db';
import type { SessionPerf } from './logic';
import type { Settings } from './types';

export function useSettings(): [Settings, (patch: Partial<Settings>) => Promise<void>] {
  const s = useLiveQuery(getSettings, [], DEFAULT_SETTINGS);
  return [s, async patch => saveSettings({ ...(await getSettings()), ...patch })];
}

/** exerciseId → sessions oldest→newest with that exercise's sets. Excludes one session (the one in progress). */
export function useHistory(excludeSessionId?: number) {
  return useLiveQuery(async () => {
    const [sessions, sets] = await Promise.all([db.sessions.toArray(), db.sets.toArray()]);
    const byId = new Map(sessions.map(s => [s.id!, s]));
    const map = new Map<string, Map<number, SessionPerf>>();
    for (const st of sets) {
      if (st.sessionId === excludeSessionId) continue;
      const sess = byId.get(st.sessionId);
      if (!sess) continue;
      let m = map.get(st.exerciseId);
      if (!m) map.set(st.exerciseId, (m = new Map()));
      let p = m.get(st.sessionId);
      if (!p) m.set(st.sessionId, (p = { sessionId: st.sessionId, date: sess.date, sets: [] }));
      p.sets.push(st);
    }
    const out = new Map<string, SessionPerf[]>();
    for (const [ex, m] of map) {
      const list = [...m.values()].sort((a, b) => a.date.localeCompare(b.date) || a.sessionId - b.sessionId);
      list.forEach(p => p.sets.sort((a, b) => a.setIndex - b.setIndex));
      out.set(ex, list);
    }
    return out;
  }, [excludeSessionId]);
}
