import { db } from './db';
import type { Session, SetLog } from './types';

/** Workouts logged for a partner on this phone, packaged for their own copy of the app. */
export interface ShareFile {
  app: 'ppl-tracker'; kind: 'partner-workouts'; version: 1; exportedAt: string; partnerName: string;
  sessions: (Omit<Session, 'id' | 'partnerId' | 'linkedTo'> & { shareKey: string; sets: Omit<SetLog, 'id' | 'sessionId'>[] })[];
}

const keyOf = (s: Session, sets: SetLog[]) => `${s.date}|${s.workoutId}|${Math.min(...sets.map(x => x.timestamp))}`;

export async function exportPartner(partnerId: string, partnerName: string): Promise<ShareFile> {
  const sessions = (await db.sessions.toArray()).filter(s => s.partnerId === partnerId);
  const out: ShareFile['sessions'] = [];
  for (const s of sessions) {
    const sets = await db.sets.where('sessionId').equals(s.id!).toArray();
    if (!sets.length) continue;
    const { id: _id, partnerId: _p, linkedTo: _l, ...rest } = s;
    out.push({ ...rest, shareKey: s.shareKey ?? keyOf(s, sets), sets: sets.map(({ id: _i, sessionId: _s, ...x }) => x) });
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  return { app: 'ppl-tracker', kind: 'partner-workouts', version: 1, exportedAt: new Date().toISOString(), partnerName, sessions: out };
}

export const isShareFile = (j: unknown): j is ShareFile => (j as ShareFile)?.app === 'ppl-tracker' && (j as ShareFile)?.kind === 'partner-workouts' && Array.isArray((j as ShareFile).sessions);

/** Merge into this phone as the owner's own workouts. Re-importing the same file adds nothing. */
export async function importPartner(f: ShareFile): Promise<{ added: number; skipped: number; sets: number }> {
  const have = new Set<string>();
  for (const s of await db.sessions.toArray()) {
    if (s.partnerId) continue;
    if (s.shareKey) have.add(s.shareKey);
    else { const sets = await db.sets.where('sessionId').equals(s.id!).toArray(); if (sets.length) have.add(keyOf(s, sets)); }
  }
  let added = 0, skipped = 0, nsets = 0;
  await db.transaction('rw', db.sessions, db.sets, async () => {
    for (const { sets, ...s } of f.sessions) {
      if (have.has(s.shareKey) || !sets?.length) { skipped++; continue; }
      const id = await db.sessions.add({ ...s });
      await db.sets.bulkAdd(sets.map(x => ({ ...x, sessionId: id })));
      have.add(s.shareKey); added++; nsets += sets.length;
    }
  });
  return { added, skipped, sets: nsets };
}
