import { useEffect, useState, useSyncExternalStore } from 'react';

interface TimerState { endAt: number; duration: number; label: string; fired: boolean }
const KEY = 'ppl-rest-timer';
let state: TimerState | null = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } })();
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
function beep(sound: boolean) {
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
  start(seconds: number, label: string) { state = { endAt: Date.now() + seconds * 1000, duration: seconds, label, fired: false }; emit(); },
  add(seconds: number) { if (state) { state = { ...state, endAt: state.endAt + seconds * 1000, duration: state.duration + seconds, fired: false }; emit(); } },
  stop() { state = null; emit(); },
};

let sound = true;
export const setTimerSound = (on: boolean) => { sound = on; };

setInterval(() => {
  if (state && !state.fired && Date.now() >= state.endAt) { state = { ...state, fired: true }; beep(sound); emit(); }
}, 250);

export function useTimer() {
  const s = useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => state);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);
  if (!s) return null;
  return { ...s, remaining: Math.max(0, Math.min(s.duration, Math.ceil((s.endAt - Math.max(now, Date.now())) / 1000))) };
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
