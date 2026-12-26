import { db, getSettings, saveSettings } from './db';
import type { Partner, Session, SetLog } from './types';

type SharedSession = Omit<Session, 'id' | 'partnerId' | 'linkedTo' | 'origin'> & { shareKey: string; sets: Omit<SetLog, 'id' | 'sessionId'>[] };

/**
 * Two-way partner sync file.
 * forYou: sets the sender logged for the receiver → receiver's own history.
 * mine:   the sender's own workouts → stored on the receiver's phone under the sender as a partner.
 * v1 files (kind 'partner-workouts', `sessions` only) are still accepted as forYou.
 */
export interface SyncFile {
  app: 'ppl-tracker'; kind: 'partner-sync'; version: 2; exportedAt: string;
  from: { id: string; name: string }; to: { name: string };
  forYou: SharedSession[]; mine: SharedSession[];
}
interface V1File { app: 'ppl-tracker'; kind: 'partner-workouts'; partnerName: string; sessions: SharedSession[] }

/** Legacy (v1) key for sessions that never got a sync id. */
const keyOf = (s: Session, sets: { timestamp: number }[]) => s.shareKey ?? `${s.date}|${s.workoutId}|${Math.min(...sets.map(x => x.timestamp))}`;

export async function myIdentity(): Promise<{ id: string; name: string }> {
  const s = await getSettings();
  if (s.myId) return { id: s.myId, name: s.myName ?? '' };
  const id = crypto.randomUUID();
  await saveSettings({ ...s, myId: id });
  return { id, name: s.myName ?? '' };
}

async function pack(filter: (s: Session) => boolean): Promise<SharedSession[]> {
  const out: SharedSession[] = [];
  for (const s of (await db.sessions.toArray()).filter(filter)) {
    const sets = await db.sets.where('sessionId').equals(s.id!).toArray();
    if (!sets.length) continue;
    // Permanent sync id, assigned the first time a session leaves this phone.
    if (!s.shareKey) { s.shareKey = crypto.randomUUID(); await db.sessions.update(s.id!, { shareKey: s.shareKey }); }
    const { id: _i, partnerId: _p, linkedTo: _l, origin: _o, ...rest } = s;
    out.push({ ...rest, completedAt: s.completedAt ?? Math.max(...sets.map(x => x.timestamp)), shareKey: s.shareKey, sets: sets.map(({ id: _a, sessionId: _b, ...x }) => x) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Preview only: workouts logged in the trial, in a form the real app adds to your own history (nothing is replaced). */
export async function exportTrial(): Promise<V1File> {
  const sessions = await pack(s => !s.partnerId && !!s.trial);
  return { app: 'ppl-tracker', kind: 'partner-workouts', partnerName: '', sessions: sessions.map(({ trial: _t, syncHash: _h, cloudSeen: _c, ...s }) => s) };
}

export async function exportSync(partner: Partner): Promise<SyncFile> {
  const me = await myIdentity();
  return {
    app: 'ppl-tracker', kind: 'partner-sync', version: 2, exportedAt: new Date().toISOString(),
    from: me, to: { name: partner.name },
    // Don't echo back workouts that came from this partner's own phone.
    forYou: await pack(s => s.partnerId === partner.id && s.origin !== 'imported'),
    mine: await pack(s => !s.partnerId),
  };
}

export const isSyncFile = (j: unknown): j is SyncFile | V1File => {
  const f = j as { app?: string; kind?: string };
  return f?.app === 'ppl-tracker' && (f.kind === 'partner-sync' || f.kind === 'partner-workouts');
};
export const syncCounts = (f: SyncFile | V1File) => f.kind === 'partner-sync' ? { forYou: f.forYou.length, mine: f.mine.length, from: f.from.name } : { forYou: f.sessions.length, mine: 0, from: '' };

async function existingKeys(owner: string): Promise<Set<string>> {
  const have = new Set<string>();
  for (const s of await db.sessions.toArray()) {
    if ((s.partnerId ?? '') !== owner) continue;
    const sets = s.shareKey ? [] : await db.sets.where('sessionId').equals(s.id!).toArray();
    if (s.shareKey || sets.length) have.add(keyOf(s, sets));
  }
  return have;
}

async function add(list: SharedSession[], owner: string, extra: Partial<Session>) {
  const have = await existingKeys(owner);
  let added = 0, sets = 0;
  await db.transaction('rw', db.sessions, db.sets, async () => {
    for (const { sets: ss, ...s } of list) {
      if (have.has(s.shareKey) || !ss?.length) continue;
      const id = await db.sessions.add({ ...s, ...extra });
      await db.sets.bulkAdd(ss.map(x => ({ ...x, sessionId: id })));
      have.add(s.shareKey); added++; sets += ss.length;
    }
  });
  return { added, sets };
}

/** Find the sender among partners (by sync id, then name) or add them. */
async function resolvePartner(from: { id: string; name: string }): Promise<Partner> {
  const s = await getSettings();
  const byId = s.partners.find(p => p.remoteId === from.id);
  if (byId) return byId;
  const byName = s.partners.find(p => !p.remoteId && p.name.trim().toLowerCase() === from.name.trim().toLowerCase());
  const p: Partner = byName ? { ...byName, remoteId: from.id } : { id: crypto.randomUUID(), name: from.name || 'Partner', remoteId: from.id };
  await saveSettings({ ...s, partners: byName ? s.partners.map(x => x.id === p.id ? p : x) : [...s.partners, p] });
  return p;
}

export async function importSync(f: SyncFile | V1File) {
  if (f.kind === 'partner-workouts') return { you: await add(f.sessions, '', {}), them: { added: 0, sets: 0 }, partner: '' };
  const me = await myIdentity();
  if (f.from.id === me.id) throw new Error('This is your own sync file. Send it to your partner instead.');
  const you = await add(f.forYou, '', {});
  const p = await resolvePartner(f.from);
  const them = await add(f.mine, p.id, { partnerId: p.id, origin: 'imported' });
  return { you, them, partner: p.name };
}
