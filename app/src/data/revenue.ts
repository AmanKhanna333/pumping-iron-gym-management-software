/** Money in, by day, week, month and year, for the Reports charts. Weeks start on Monday. */
import type { DB } from './types';
import { addDays, addMonths, daysBetween, monthKey, parseISO, today, toISO, type ISODate } from '../lib/dates';

export type Period = 'day' | 'week' | 'month' | 'year' | 'all';

export interface Bucket {
  key: string;
  from: ISODate;
  to: ISODate;
  /** Short label under the bar. */
  label: string;
  /** Longer label for the tooltip and table. */
  long: string;
  collected: number;
  payments: number;
  /** The period that's still running (today, this week…). */
  current: boolean;
}

const mondayOf = (s: ISODate) => {
  const d = parseISO(s);
  return addDays(s, -((d.getDay() + 6) % 7));
};
const monthStart = (s: ISODate) => `${monthKey(s)}-01`;

/** The period containing `day`, moved `back` periods into the past. */
export function periodRange(p: Exclude<Period, 'all'>, back = 0, day = today()): { from: ISODate; to: ISODate } {
  if (p === 'day') {
    const d = addDays(day, -back);
    return { from: d, to: d };
  }
  if (p === 'week') {
    const from = addDays(mondayOf(day), -7 * back);
    return { from, to: addDays(from, 6) };
  }
  if (p === 'month') {
    const from = addMonths(monthStart(day), -back);
    return { from, to: addDays(addMonths(from, 1), -1) };
  }
  const y = Number(day.slice(0, 4)) - back;
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

export function sumBetween(d: DB, from: ISODate, to: ISODate) {
  let collected = 0;
  let payments = 0;
  for (const p of d.payments) {
    if (p.date >= from && p.date <= to) {
      collected += p.amount;
      payments++;
    }
  }
  return { collected, payments };
}

const fmt = (s: ISODate, o: Intl.DateTimeFormatOptions) => parseISO(s).toLocaleDateString('en-IN', o);

function bucket(d: DB, p: Exclude<Period, 'all'>, back: number, day: ISODate): Bucket {
  const { from, to } = periodRange(p, back, day);
  const label =
    p === 'day'
      ? fmt(from, { day: 'numeric' })
      : p === 'week'
        ? fmt(from, { day: 'numeric', month: 'short' })
        : p === 'month'
          ? fmt(from, { month: 'short' })
          : from.slice(0, 4);
  const long =
    p === 'day'
      ? fmt(from, { weekday: 'short', day: 'numeric', month: 'short' })
      : p === 'week'
        ? `Week of ${fmt(from, { day: 'numeric', month: 'short' })}`
        : p === 'month'
          ? fmt(from, { month: 'long', year: 'numeric' })
          : from.slice(0, 4);
  return { key: from, from, to, label, long, ...sumBetween(d, from, to), current: back === 0 };
}

/** The first day money came in (or today, for a new gym). */
export function firstPaymentDate(d: DB): ISODate {
  let first = today();
  for (const p of d.payments) if (p.date < first) first = p.date;
  return first;
}

/** Bars for the chart: last 14 days, 12 weeks, 12 months, or every year so far. */
export function series(d: DB, p: Period, day = today()): Bucket[] {
  if (p === 'all') p = 'year';
  const n = p === 'day' ? 14 : p === 'week' ? 12 : p === 'month' ? 12 : Math.max(3, Number(day.slice(0, 4)) - Number(firstPaymentDate(d).slice(0, 4)) + 1);
  const out: Bucket[] = [];
  for (let back = n - 1; back >= 0; back--) out.push(bucket(d, p as Exclude<Period, 'all'>, back, day));
  return out;
}

/** This period so far, and the same stretch of the one before (so a half-finished month compares fairly). */
export function compare(d: DB, p: Exclude<Period, 'all'>, day = today()) {
  const now = periodRange(p, 0, day);
  const prev = periodRange(p, 1, day);
  const soFar = daysBetween(now.from, day);
  const prevTo = p === 'day' ? prev.to : addDays(prev.from, Math.min(soFar, daysBetween(prev.from, prev.to)));
  const cur = sumBetween(d, now.from, day);
  const before = sumBetween(d, prev.from, prevTo);
  const whole = sumBetween(d, prev.from, prev.to);
  return { ...cur, from: now.from, prevCollected: before.collected, prevWhole: whole.collected, change: before.collected ? (cur.collected - before.collected) / before.collected : null };
}

/** Members on a plan on a given day (paused plans count: they're still members). */
export function onPlanAt(d: DB, day: ISODate): number {
  const ids = new Set<string>();
  for (const ms of d.memberships) if (ms.start <= day && ms.end >= day) ids.add(ms.memberId);
  return ids.size;
}

/** Members on a plan at the end of each of the last `n` months (today for this month), and new joins. */
export function memberTrend(d: DB, n = 12, day = today()) {
  const out: { key: string; label: string; long: string; members: number; joined: number }[] = [];
  for (let back = n - 1; back >= 0; back--) {
    const from = addMonths(monthStart(day), -back);
    const end = back === 0 ? day : addDays(addMonths(from, 1), -1);
    const key = monthKey(from);
    out.push({
      key,
      label: fmt(from, { month: 'short' }),
      long: fmt(from, { month: 'long', year: 'numeric' }),
      members: onPlanAt(d, end),
      joined: d.members.filter((m) => monthKey(m.joinedOn) === key).length,
    });
  }
  return out;
}

/** Everything since the gym started taking payments in the app. */
export function lifetime(d: DB) {
  const first = firstPaymentDate(d);
  const total = d.payments.reduce((s, p) => s + p.amount, 0);
  const byMonth = new Map<string, number>();
  for (const p of d.payments) byMonth.set(monthKey(p.date), (byMonth.get(monthKey(p.date)) ?? 0) + p.amount);
  let best: { key: string; amount: number } | undefined;
  for (const [key, amount] of byMonth) if (!best || amount > best.amount) best = { key, amount };
  const [y1, m1] = first.split('-').map(Number);
  const [y2, m2] = today().split('-').map(Number);
  const months = Math.max(1, (y2! - y1!) * 12 + (m2! - m1!) + 1);
  return { first, total, payments: d.payments.length, members: d.members.length, best, months, perMonth: total / months };
}

/** Month-to-date against the owner's target, and where the month is heading at this pace. */
export function targetPace(d: DB, target: number, day = today()) {
  const { from, to } = periodRange('month', 0, day);
  const got = sumBetween(d, from, day).collected;
  const daysIn = daysBetween(from, to) + 1;
  const gone = daysBetween(from, day) + 1;
  const pace = Math.round((got / gone) * daysIn);
  const left = Math.max(0, target - got);
  const daysLeft = daysIn - gone;
  return { got, target, share: target ? got / target : 0, pace, left, daysLeft, perDayNeeded: daysLeft > 0 ? Math.ceil(left / daysLeft) : left };
}

export { toISO };
