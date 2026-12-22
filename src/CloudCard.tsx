import { useEffect, useState } from 'react';
import { useLiveQuery, useObservable } from 'dexie-react-hooks';
import { Card } from './ui';
import { cloud } from './cloud';
import { invitePartner, runSync, signOut, syncStatus, teammates } from './cloudSync';
import { useSettings } from './hooks';

/** Renders Dexie Cloud's sign-in steps (email → code) in the app's own style. */
function LoginPrompt() {
  const ui = useObservable(cloud.cloud.userInteraction);
  const [vals, setVals] = useState<Record<string, string>>({});
  useEffect(() => setVals({}), [ui]);
  if (!ui) return null;
  const fields = Object.entries(ui.fields ?? {}) as [string, { type: string; placeholder?: string; label?: string }][];
  return (
    <form className="sheet" onSubmit={e => { e.preventDefault(); ui.onSubmit(vals as never); }}>
      <h2>{ui.type === 'otp' ? 'Enter the code we emailed you' : ui.title}</h2>
      {ui.alerts?.map((a, i) => <p key={i} className={a.type === 'error' ? 'err small' : 'muted small'}>{a.message.replace(/\{(\w+)\}/g, (_, k) => String(a.messageParams?.[k] ?? ''))}</p>)}
      {fields.map(([name, f]) => (
        <input key={name} aria-label={name === 'otp' ? 'Code' : f.label || name} placeholder={f.placeholder} autoFocus
          type={f.type === 'email' ? 'email' : 'text'} autoComplete={name === 'otp' ? 'one-time-code' : name === 'email' ? 'email' : 'off'}
          autoCapitalize="none" value={vals[name] ?? ''} onChange={e => setVals({ ...vals, [name]: e.target.value })} />
      ))}
      <div className="inline">
        <button className="btn primary" type="submit">{ui.submitLabel || 'OK'}</button>
        {ui.cancelLabel && <button type="button" className="btn" onClick={() => ui.onCancel()}>{ui.cancelLabel}</button>}
      </div>
    </form>
  );
}

function useSyncStatus() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick(x => x + 1); syncStatus.listeners.add(f); return () => { syncStatus.listeners.delete(f); }; }, []);
  return syncStatus;
}

export default function CloudCard() {
  const user = useObservable(cloud.cloud.currentUser);
  const state = useObservable(cloud.cloud.syncState);
  const invites = useObservable(cloud.cloud.invites) ?? [];
  const status = useSyncStatus();
  const [settings, update] = useSettings();
  const team = useLiveQuery(() => teammates(), [user?.userId, settings.partners.length]) ?? [];
  const realms = useLiveQuery(() => cloud.realms.toArray()); void realms; // re-render on team changes
  const members = useLiveQuery(() => cloud.members.toArray()); void members;
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState<string | null>(null);
  const [invEmail, setInvEmail] = useState('');
  const [err, setErr] = useState('');
  const loggedIn = !!user?.isLoggedIn;

  async function signIn() {
    setErr('');
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) { setErr('Enter a valid email.'); return; }
    try { await cloud.cloud.login({ email: e, grant_type: 'otp' }); }
    catch (x) { setErr((x as Error).message || 'Sign-in failed.'); }
  }

  const pendingInvites = invites.filter(i => !i.accepted && !i.rejected);
  const syncing = state?.phase === 'pushing' || state?.phase === 'pulling';
  const line = !loggedIn ? '' :
    state?.license && state.license !== 'ok' ? 'Sync account ' + state.license + '. Your data is safe on this phone.' :
    state?.phase === 'offline' || state?.status === 'offline' ? 'Offline — will sync when you\'re back online.' :
    state?.phase === 'error' ? 'Sync problem: ' + (state.error?.message ?? 'retrying') :
    syncing ? 'Syncing…' :
    status.error ? 'Sync problem: ' + status.error :
    status.last ? 'Synced ' + new Date(status.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Connecting…';

  return (
    <Card className="cloud">
      <h2>Auto sync</h2>
      {!loggedIn ? (
        <>
          <p className="muted small">Sign in on each phone and you and your partner stay in sync automatically: sets you log for each other land in the right history within seconds, and suggestions use both phones' workouts. Works offline and catches up later. Only workouts sync; food and bodyweight stay on your phone.</p>
          <div className="inline">
            <input type="email" aria-label="Email" placeholder="you@example.com" autoCapitalize="none" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
            <button className="btn primary" onClick={signIn}>Sign in</button>
          </div>
          <p className="muted small">We'll email you a code. No password.</p>
        </>
      ) : (
        <>
          <p className="small"><b>{user!.email || user!.userId}</b><br /><span className="muted" role="status">{line}</span></p>
          {!settings.myName && (
            <label className="field"><span>Your first name (shown to partners)</span>
              <input aria-label="First name for sync" maxLength={30} onBlur={e => { const n = e.target.value.trim(); if (n) update({ myName: n }); }} />
            </label>
          )}
          {pendingInvites.map(i => (
            <div key={i.id} className="sheet">
              <p><b>{(i.realm as { ownerName?: string } | undefined)?.ownerName || i.invitedBy?.name || 'Your partner'}</b> invited you to sync workouts.</p>
              <div className="inline">
                <button className="btn primary" onClick={async () => { await i.accept(); setTimeout(() => runSync(), 500); }}>Accept</button>
                <button className="btn" onClick={() => i.reject()}>Decline</button>
              </div>
            </div>
          ))}
          <h3 className="small">Partners</h3>
          {settings.partners.length ? (
            <ul className="hist sync-partners">
              {settings.partners.map(p => {
                const t = team.find(x => x.id === (p.cloudId ?? '').toLowerCase());
                return (
                  <li key={p.id}>
                    <span><b>{p.name}</b><br /><small className="muted">{p.cloudId ? (t?.pending ? 'Invite sent — waiting for them to sign in and accept' : t ? 'Syncing ✓' : 'Invited') : 'Not syncing'}</small></span>
                    {!p.cloudId && inviting !== p.id && <button className="btn send" onClick={() => { setInviting(p.id); setInvEmail(''); }}>Invite</button>}
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted small">Add your partner on the Today screen, then invite them here.</p>}
          {inviting && (
            <div className="sheet">
              <p>{settings.partners.find(p => p.id === inviting)?.name}'s email (the one they'll sign in with):</p>
              <input type="email" aria-label="Partner email" autoCapitalize="none" value={invEmail} onChange={e => setInvEmail(e.target.value)} />
              <div className="inline">
                <button className="btn primary" onClick={async () => {
                  if (!/^\S+@\S+\.\S+$/.test(invEmail.trim())) { setErr('Enter a valid email.'); return; }
                  setErr('');
                  await invitePartner(settings.partners.find(p => p.id === inviting)!, invEmail);
                  setInviting(null);
                }}>Send invite</button>
                <button className="btn" onClick={() => setInviting(null)}>Cancel</button>
              </div>
            </div>
          )}
          <button className="btn" onClick={async () => { if (confirm('Sign out of sync on this phone? Your workouts stay on this phone.')) await signOut(); }}>Sign out</button>
        </>
      )}
      {err && <p className="err small" role="alert">{err}</p>}
      <LoginPrompt />
    </Card>
  );
}
