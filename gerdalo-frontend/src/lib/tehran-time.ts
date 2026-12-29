// The team works on Tehran time, whatever the clock of the computer in use. Iran has had no summer time since 2022.
const OFFSET_MINUTES = 3 * 60 + 30;

/** A stored moment as the "YYYY-MM-DDTHH:mm" wall clock of Tehran. */
export function tehranClock(value?: string | null): string {
  if (!value) return '';
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? '' : new Date(time + OFFSET_MINUTES * 60000).toISOString().slice(0, 16);
}

/** The moment meant by a Tehran wall clock, in ISO form; null for an empty field. */
export function tehranMoment(clock: string): string | null {
  return clock ? new Date(clock + ':00+03:30').toISOString() : null;
}
