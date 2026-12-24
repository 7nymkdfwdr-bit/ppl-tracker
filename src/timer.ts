import { useEffect, useState, useSyncExternalStore } from 'react';

/** One rest timer per person ('me' or a partner id). */
interface TimerState { endAt: number; duration: number; label: string; who: string; fired: boolean }
type Timers = Record<string, TimerState>;
const KEY = import.meta.env.VITE_PREVIEW ? 'ppl-preview-timer' : 'ppl-rest-timer';
let state: Timers = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!v) return {};
    if ('endAt' in v) return { me: { ...v, who: 'me' } }; // v1 single-timer format
    return v;
  } catch { return {}; }
})();
const subs = new Set<() => void>();
const emit = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } subs.forEach(f => f()); };

let ctx: AudioContext | null = null;
/** Call from a tap so iOS lets us play the alert later. */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* no audio */ }
}
export function beep(sound = soundOn()) {
  try { navigator.vibrate?.([300, 120, 300, 120, 300]); } catch { /* ignore */ }
  if (!sound || !ctx) return;
  const t0 = ctx.currentTime;
  [0, 0.25, 0.5].forEach(dt => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(ctx!.destination);
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(0.6, t0 + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.18);
    o.start(t0 + dt); o.stop(t0 + dt + 0.2);
  });
}

export const timer = {
  start(seconds: number, label: string, who = 'me') {
    state = { ...state, [who]: { endAt: Date.now() + seconds * 1000, duration: seconds, label, who, fired: false } }; emit();
  },
  add(seconds: number, who = 'me') {
    const t = state[who]; if (!t) return;
    state = { ...state, [who]: { ...t, endAt: t.endAt + seconds * 1000, duration: Math.max(1, t.duration + seconds), fired: false } }; emit();
  },
  stop(who?: string) {
    if (who === undefined) state = {};
    else { const { [who]: _, ...rest } = state; void _; state = rest; }
    emit();
  },
};

let sound = true;
function soundOn() { return sound; }
export const setTimerSound = (on: boolean) => { sound = on; };

setInterval(() => {
  let changed = false;
  for (const [k, t] of Object.entries(state)) {
    if (!t.fired && Date.now() >= t.endAt) { state = { ...state, [k]: { ...t, fired: true } }; changed = true; }
  }
  if (changed) { beep(sound); emit(); }
}, 250);

export function useTimers() {
  const s = useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => state);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);
  const t = Math.max(now, Date.now());
  return Object.values(s)
    .map(x => ({ ...x, remaining: Math.max(0, Math.min(x.duration, Math.ceil((x.endAt - t) / 1000))) }))
    .sort((a, b) => (a.who === 'me' ? -1 : b.who === 'me' ? 1 : a.endAt - b.endAt));
}

/** Keep the screen on while a workout is open (where supported). */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null, dead = false;
    const req = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { /* denied */ } };
    const onVis = () => { if (!dead) void req(); };
    void req();
    document.addEventListener('visibilitychange', onVis);
    return () => { dead = true; document.removeEventListener('visibilitychange', onVis); void lock?.release().catch(() => {}); };
  }, [enabled]);
}
