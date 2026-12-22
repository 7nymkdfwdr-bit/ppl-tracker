import { liveQuery } from 'dexie';
import { db, getSettings, saveSettings } from './db';
import { cloud, meId, TEAM, type CloudWorkout, type TeamRealm } from './cloud';
import type { Partner, Session, SetLog } from './types';

/**
 * Mirrors workouts between this phone's database and the shared cloud team.
 * - Your sessions go up as `person = you`.
 * - Sessions you logged for a partner who is on the team go up as `person = them`.
 * - Coming down: `person = you` becomes your own session; anyone else's becomes
 *   a partner session (so suggestions use their real numbers).
 * Sessions are matched across phones by `shareKey` (= cloud row id).
 */

const norm = (e?: string | null) => (e ?? '').trim().toLowerCase();
type Row = Omit<SetLog, 'id' | 'sessionId'>;

function strip(s: Session): CloudWorkout['session'] {
  const { id: _i, partnerId: _p, linkedTo: _l, origin: _o, shareKey: _k, syncHash: _h, cloudSeen: _c, ...rest } = s;
  return rest;
}
const rowsOf = (sets: SetLog[]): Row[] =>
  sets.map(({ id: _a, sessionId: _b, ...x }) => x).sort((a, b) => a.timestamp - b.timestamp || a.exerciseId.localeCompare(b.exerciseId) || a.setIndex - b.setIndex);

/** Stable fingerprint of a session's content. */
export function hashOf(session: CloudWorkout['session'], rows: Row[]): string {
  const s = JSON.stringify([session.date, session.workoutId, !!session.gameDay, !!session.deload, !!session.short, session.completedAt ?? 0, session.readiness ?? '',
    rows.map(r => [r.exerciseId, r.setIndex, r.weight, r.reps, r.rir ?? null, r.timestamp])]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + s.length;
}

/** The team space everyone shares (lowest id wins if two were made). */
export async function teamRealm(): Promise<TeamRealm | undefined> {
  const rs = (await cloud.realms.toArray()).filter(r => r.name === TEAM);
  return rs.sort((a, b) => a.realmId.localeCompare(b.realmId))[0];
}

export async function ensureTeam(): Promise<string> {
  const t = await teamRealm();
  if (t) return t.realmId;
  const s = await getSettings();
  return await cloud.realms.add({ name: TEAM, ownerName: s.myName || '' } as TeamRealm);
}

/** Invite a partner by email into the team and remember who they are. */
export async function invitePartner(p: Partner, email: string) {
  const e = norm(email);
  const realmId = await ensureTeam();
  const already = (await cloud.members.where('realmId').equals(realmId).toArray()).some(m => norm(m.email) === e);
  if (!already) await cloud.members.add({ realmId, email: e, name: p.name, invite: true, permissions: { manage: '*' } });
  const s = await getSettings();
  await saveSettings({ ...s, partners: s.partners.map(x => x.id === p.id ? { ...x, cloudId: e } : x) });
  schedule();
}

/** Teammates other than me: id (email) + best-known name. */
export async function teammates(): Promise<{ id: string; name: string; pending: boolean }[]> {
  const me = norm(meId());
  const t = await teamRealm();
  if (!t) return [];
  const out = new Map<string, { id: string; name: string; pending: boolean }>();
  if (t.owner && norm(t.owner) !== me) out.set(norm(t.owner), { id: norm(t.owner), name: t.ownerName || '', pending: false });
  for (const m of await cloud.members.where('realmId').equals(t.realmId).toArray()) {
    const id = norm(m.userId || m.email);
    if (!id || id === me) continue;
    out.set(id, { id, name: m.name || '', pending: !m.accepted && !m.userId });
  }
  for (const w of await cloud.workouts.toArray()) {
    const id = norm(w.person);
    if (id !== me && out.has(id) && !out.get(id)!.name) out.get(id)!.name = w.personName;
  }
  return [...out.values()];
}

async function partnerFor(id: string, name: string, s: Awaited<ReturnType<typeof getSettings>>): Promise<Partner> {
  const byId = s.partners.find(p => norm(p.cloudId) === id);
  if (byId) {
    // Replace the email-based placeholder once their real name arrives.
    if (name && byId.name === id.split('@')[0] && name !== byId.name) {
      const p = { ...byId, name };
      s.partners = s.partners.map(x => x.id === p.id ? p : x);
      await saveSettings(s);
      return p;
    }
    return byId;
  }
  const byName = name ? s.partners.find(p => !p.cloudId && p.name.trim().toLowerCase() === name.trim().toLowerCase()) : undefined;
  const p: Partner = byName ? { ...byName, cloudId: id } : { id: crypto.randomUUID(), name: name || id.split('@')[0], cloudId: id };
  s.partners = byName ? s.partners.map(x => x.id === p.id ? p : x) : [...s.partners, p];
  await saveSettings(s);
  return p;
}

let running = false, again = false, timerId: ReturnType<typeof setTimeout> | undefined;
export const syncStatus = { last: 0, error: '' as string, listeners: new Set<() => void>() };
const notify = () => syncStatus.listeners.forEach(f => f());

export function schedule(ms = 800) {
  clearTimeout(timerId);
  timerId = setTimeout(() => { void runSync(); }, ms);
}

export async function runSync(): Promise<void> {
  const me = norm(meId());
  if (!me) return;
  // Wait for the first download after sign-in, so nothing is judged against a half-loaded cloud.
  if (!cloud.cloud.persistedSyncState.value?.initiallySynced) { schedule(1500); return; }
  if (running) { again = true; return; }
  running = true;
  try {
    await syncOnce(me);
    syncStatus.last = Date.now(); syncStatus.error = '';
  } catch (e) {
    syncStatus.error = (e as Error).message || String(e);
    console.warn('sync', e);
  } finally {
    running = false; notify();
    if (again) { again = false; schedule(300); }
  }
}

async function syncOnce(me: string) {
  const s = await getSettings();
  // Everyone on the team gets a partner entry, so their workouts have a home.
  for (const t of await teammates()) await partnerFor(t.id, t.name, s);
  const settings = await getSettings();
  const myName = settings.myName || me.split('@')[0];
  const team = await teamRealm();
  const realmId = team?.realmId;
  // Keep the team's owner name current (partners see it).
  if (team && norm(team.owner) === me && settings.myName && team.ownerName !== settings.myName) await cloud.realms.update(team.realmId, { ownerName: settings.myName });
  const personOf = (sess: Session): { id: string; name: string } | null => {
    if (!sess.partnerId) return { id: me, name: myName };
    if (sess.origin === 'imported') return null; // came from them; never echo
    const p = settings.partners.find(x => x.id === sess.partnerId);
    return p?.cloudId ? { id: norm(p.cloudId), name: p.name } : null;
  };

  const [locals, cloudRows] = await Promise.all([db.sessions.toArray(), cloud.workouts.toArray()]);
  const cloudById = new Map(cloudRows.map(w => [w.id, w]));
  const localByKey = new Map(locals.filter(l => l.shareKey).map(l => [l.shareKey!, l]));
  const known = new Set<string>(((await db.kv.get('cloudKnown'))?.value as string[] | undefined) ?? []);
  const setsBySession = new Map<number, SetLog[]>();
  for (const x of await db.sets.toArray()) { const a = setsBySession.get(x.sessionId); if (a) a.push(x); else setsBySession.set(x.sessionId, [x]); }

  // ---- Deletions made elsewhere: known here, gone from the cloud.
  const goneInCloud = locals.filter(l => l.shareKey && l.cloudSeen && known.has(l.shareKey) && !cloudById.has(l.shareKey));
  // Safety: never wipe history in bulk (e.g. after an account reset).
  const deleteLocal = goneInCloud.length <= Math.max(3, known.size / 4) ? goneInCloud : [];

  // ---- Deletions made here: known, synced before, now missing locally.
  const deleteCloud = cloudRows.filter(w => known.has(w.id) && !localByKey.has(w.id) && w.person && cloudById.has(w.id));

  const ups: CloudWorkout[] = [];
  const now = Date.now();
  for (const l of locals) {
    const person = personOf(l);
    if (!person) continue;
    const sets = setsBySession.get(l.id!) ?? [];
    if (!sets.length) continue;
    const session = strip(l), rows = rowsOf(sets), hash = hashOf(session, rows);
    const key = l.shareKey ?? crypto.randomUUID();
    const remote = cloudById.get(key);
    if (remote && remote.hash === hash && remote.personName === person.name) { if (l.syncHash !== hash || !l.cloudSeen || !l.shareKey) await db.sessions.update(l.id!, { shareKey: key, syncHash: hash, cloudSeen: true }); continue; }
    // The cloud copy changed and ours didn't: take theirs (handled below).
    if (remote && l.syncHash && l.syncHash === hash && remote.hash !== l.syncHash) continue;
    if (deleteLocal.some(d => d.id === l.id)) continue;
    if (!l.shareKey) await db.sessions.update(l.id!, { shareKey: key });
    ups.push({ id: key, realmId: remote?.realmId ?? realmId ?? me, person: person.id, personName: person.name, session, sets: rows, hash, updatedAt: now } as CloudWorkout);
    await db.sessions.update(l.id!, { syncHash: hash, cloudSeen: true });
  }
  // Move my private-only rows into the team once one exists.
  if (realmId) for (const w of cloudRows) if (w.realmId === me && !ups.some(u => u.id === w.id) && !deleteCloud.includes(w)) ups.push({ ...w, realmId });

  if (ups.length) await cloud.workouts.bulkPut(ups);
  if (deleteCloud.length) await cloud.workouts.bulkDelete(deleteCloud.map(w => w.id));

  // ---- Pull new / changed rows.
  let pulled = 0;
  for (const w of cloudRows) {
    if (deleteCloud.includes(w)) continue;
    const l = localByKey.get(w.id);
    if (l) {
      const sets = setsBySession.get(l.id!) ?? [];
      const localHash = hashOf(strip(l), rowsOf(sets));
      if (w.hash === localHash || w.hash === l.syncHash) { known.add(w.id); continue; }
      if (l.syncHash && localHash !== l.syncHash) { known.add(w.id); continue; } // both changed: ours was pushed above
      await replaceSession(l.id!, w);
      pulled++; known.add(w.id); continue;
    }
    if (known.has(w.id)) continue; // deleted here; removed above
    const person = norm(w.person);
    let extra: Partial<Session> = {};
    if (person !== me) {
      const p = await partnerFor(person, w.personName, await getSettings());
      extra = { partnerId: p.id, origin: 'imported' };
    }
    await db.transaction('rw', db.sessions, db.sets, async () => {
      const id = await db.sessions.add({ ...w.session, ...extra, shareKey: w.id, syncHash: w.hash, cloudSeen: true } as Session);
      await db.sets.bulkAdd(w.sets.map(x => ({ ...x, sessionId: id })));
    });
    pulled++; known.add(w.id);
  }

  for (const d of deleteLocal) {
    await db.transaction('rw', db.sessions, db.sets, db.cardio, async () => {
      await db.sets.where('sessionId').equals(d.id!).delete();
      await db.cardio.where('sessionId').equals(d.id!).delete();
      await db.sessions.delete(d.id!);
    });
    known.delete(d.shareKey!);
  }
  for (const u of ups) known.add(u.id);
  for (const w of deleteCloud) known.delete(w.id);
  await db.kv.put({ key: 'cloudKnown', value: [...known] });
  return pulled;
}

async function replaceSession(localId: number, w: CloudWorkout) {
  await db.transaction('rw', db.sessions, db.sets, async () => {
    const cur = await db.sessions.get(localId);
    if (!cur) return;
    await db.sets.where('sessionId').equals(localId).delete();
    await db.sets.bulkAdd(w.sets.map(x => ({ ...x, sessionId: localId })));
    await db.sessions.put({ ...cur, ...w.session, id: localId, syncHash: w.hash, cloudSeen: true });
  });
}

let started = false;
/** Call once at app start: re-syncs whenever either database changes. */
export function startCloudSync() {
  if (started) return;
  started = true;
  cloud.cloud.currentUser.subscribe(u => { if (u?.isLoggedIn) schedule(200); });
  cloud.cloud.events.syncComplete.subscribe(() => schedule(300));
  liveQuery(() => Promise.all([db.sessions.toArray(), db.sets.toArray()]).then(([a, b]) =>
    a.map(x => `${x.id}${x.completedAt ?? ''}${x.readiness ?? ''}`).join() + '|' + b.map(x => `${x.id}.${x.weight}.${x.reps}.${x.rir ?? ''}`).join()))
    .subscribe(() => schedule(1500));
  liveQuery(() => cloud.workouts.toArray().then(ws => ws.map(w => w.id + w.hash).join()))
    .subscribe(() => schedule(400));
  liveQuery(() => Promise.all([cloud.realms.toArray(), cloud.members.toArray()]).then(x => JSON.stringify(x)))
    .subscribe(() => schedule(400));
}

/** Sign out: forget sync bookkeeping (local workouts stay). */
export async function signOut() {
  await cloud.cloud.logout({ force: true });
  await db.kv.delete('cloudKnown');
  await db.sessions.toCollection().modify(s => { delete s.cloudSeen; delete s.syncHash; });
  const s = await getSettings();
  await saveSettings({ ...s, partners: s.partners.map(({ cloudId: _c, ...p }) => p) });
}
