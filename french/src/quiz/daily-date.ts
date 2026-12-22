const dayLength = 86_400_000;
const auckland = new Intl.DateTimeFormat('en-NZ', {
  timeZone: 'Pacific/Auckland', calendar: 'gregory', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit',
});
const label = new Intl.DateTimeFormat('en-NZ', { timeZone: 'UTC', day: 'numeric', month: 'short' });

export function dailyDate(now = new Date()): string {
  const parts = auckland.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)!.value;
  return [get('year').padStart(4, '0'), get('month'), get('day')].join('-');
}

export function isDateKey(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === day;
}

export function previousDate(day: string) {
  return new Date(Date.parse(day + 'T00:00:00Z') - dayLength).toISOString().slice(0, 10);
}

export function dailyDateLabel(day: string) {
  return label.format(new Date(day + 'T00:00:00Z'));
}

export function nextDailyMidnight(now: Date) {
  const today = dailyDate(now);
  let before = +now;
  let after = before + 30 * 3_600_000;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (dailyDate(new Date(middle)) === today) before = middle;
    else after = middle;
  }
  return after;
}
