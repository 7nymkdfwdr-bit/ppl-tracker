import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { connect, setGemini, type GeminiCfg } from './gemini';
import { Card } from './ui';

/** Connect a free Google Gemini API key for meal photos. Key stays on this phone. */
function UsdaKey() {
  const saved = useLiveQuery(async () => ((await db.kv.get('usdaKey'))?.value as string | undefined) ?? '', []);
  const [k, setK] = useState('');
  return (
    <details className="targets">
      <summary>USDA food search key (optional){saved ? ' · saved' : ''}</summary>
      <div className="mealform">
        <p className="muted small">Weigh & log searches USDA with a shared demo key (about 30 searches an hour). For more, get a free key at <b>fdc.nal.usda.gov/api-key-signup</b> (just an email) and paste it here.</p>
        <label className="field"><span>USDA API key</span><input type="password" autoComplete="off" aria-label="USDA API key" value={k} onChange={e => setK(e.target.value)} placeholder={saved ? 'Saved — paste to replace' : 'Paste key'} /></label>
        <div className="quick two">
          <button className="btn primary" disabled={!k.trim()} onClick={async () => { await db.kv.put({ key: 'usdaKey', value: k.trim() }); setK(''); }}>Save</button>
          <button className="btn" disabled={!saved} onClick={() => db.kv.delete('usdaKey')}>Use demo key</button>
        </div>
      </div>
    </details>
  );
}

export default function GeminiSetup() {
  const cfg = useLiveQuery(async () => ((await db.kv.get('gemini'))?.value as GeminiCfg | undefined) ?? null, []);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function save() {
    if (!key.trim()) return;
    setBusy(true); setMsg('');
    try { const c = await connect(key); setKey(''); setMsg(`Connected. Using ${c.model}.`); }
    catch (e) { setMsg(navigator.onLine === false ? 'Needs internet to check the key.' : (e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <Card>
      <h2>Food APIs</h2>
      <h3>Meal photos (Gemini)</h3>
      {cfg ? (
        <>
          <p className="status add" role="status">Connected · {cfg.model}</p>
          {msg && <p className="muted small">{msg}</p>}
          <p className="muted small">Your key is stored only on this phone and is left out of backups. After restoring a backup on a new phone, enter it again.</p>
          <button className="btn danger" onClick={async () => { if (confirm('Remove your Gemini key from this phone?')) { await setGemini(null); setMsg(''); } }}>Remove key</button>
        </>
      ) : (
        <>
          <p className="muted small">Estimate a plate's macros from a photo using Google Gemini's free tier. One-time setup:</p>
          <ol className="steps">
            <li>Open <b>aistudio.google.com</b> in Safari and sign in with a Google account.</li>
            <li>Tap <b>Get API key</b> → <b>Create API key</b>. Don't add billing; the free tier is enough for a few photos a day.</li>
            <li>Copy the key and paste it below.</li>
          </ol>
          <label className="field"><span>Gemini API key</span>
            <input type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder="Paste key" aria-label="Gemini API key" />
          </label>
          {msg && <p className="status hold" role="alert">{msg}</p>}
          <button className="btn primary" disabled={busy || !key.trim()} onClick={save}>{busy ? 'Checking…' : 'Connect'}</button>
          <p className="muted small">Photos are sent to Google, which may use free-tier data to improve its products. Only the photo and your notes are sent.</p>
        </>
      )}
      <UsdaKey />
    </Card>
  );
}
