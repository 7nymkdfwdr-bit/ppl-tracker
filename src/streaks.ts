import { addDays, scheduledWorkout } from './logic';
import { weekStart } from './muscles';

export interface Streak { current: number; longest: number }

/**
 * Workout days: consecutive scheduled training days with a workout logged.
 * Scheduled rest days are skipped (they neither count nor break), but a workout on one counts.
 * An unfinished today doesn't break the streak.
 */
export function workoutStreak(doneDates: Set<string>, today: string): Streak {
  if (!doneDates.size) return { current: 0, longest: 0 };
  const first = [...doneDates].sort()[0];
  let run = 0, longest = 0, current = 0;
  for (let d = first; d <= today; d = addDays(d, 1)) {
    const rest = scheduledWorkout(d) === 'rest';
    if (doneDates.has(d)) run++;
    else if (!rest && d !== today) run = 0;
    longest = Math.max(longest, run);
  }
  current = run;
  return { current, longest };
}

/** Consecutive Mon–Sun weeks with at least `target` workout days. The week in progress doesn't break it. */
export function weekStreak(doneDates: Set<string>, today: string, target = 6): Streak {
  if (!doneDates.size) return { current: 0, longest: 0 };
  const counts = new Map<string, number>();
  for (const d of doneDates) counts.set(weekStart(d), (counts.get(weekStart(d)) ?? 0) + 1);
  const thisWeek = weekStart(today);
  let run = 0, longest = 0;
  for (let w = weekStart([...doneDates].sort()[0]); w <= thisWeek; w = addDays(w, 7)) {
    const hit = (counts.get(w) ?? 0) >= target;
    if (hit) run++;
    else if (w !== thisWeek) run = 0;
    longest = Math.max(longest, run);
  }
  return { current: run, longest };
}

/** Consecutive days with protein ≥ min. Today below target doesn't break it yet. */
export function proteinStreak(totals: Map<string, number>, today: string, min = 150): Streak {
  const hitDates = [...totals].filter(([, g]) => g >= min).map(([d]) => d).sort();
  if (!hitDates.length) return { current: 0, longest: 0 };
  let run = 0, longest = 0;
  for (let d = hitDates[0]; d <= today; d = addDays(d, 1)) {
    if ((totals.get(d) ?? 0) >= min) run++;
    else if (d !== today) run = 0;
    longest = Math.max(longest, run);
  }
  return { current: run, longest };
}
