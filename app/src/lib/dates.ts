/** Dates are stored as 'YYYY-MM-DD' strings in the gym's local time (India). */
export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s: ISODate): Date => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const today = (): ISODate => toISO(new Date());
export const nowISO = (): string => new Date().toISOString();

export const addDays = (s: ISODate, n: number): ISODate => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

export const addMonths = (s: ISODate, n: number): ISODate => {
  const d = parseISO(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
};

/** A plan starting on `start` for `months` months ends the day before the same date N months later. */
export const planEnd = (start: ISODate, months: number): ISODate => addDays(addMonths(start, months), -1);

/** Whole days from a to b (positive when b is later). */
export const daysBetween = (a: ISODate, b: ISODate): number =>
  Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 864e5);

export const fmtDate = (s?: ISODate): string =>
  s ? parseISO(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const fmtDay = (s?: ISODate): string =>
  s ? parseISO(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
export const fmtWeekday = (s: ISODate): string =>
  parseISO(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).replace(' ', ' ');
export const isoDateOf = (iso: string): ISODate => toISO(new Date(iso));
export const hourOf = (iso: string): number => new Date(iso).getHours();

export const monthKey = (s: ISODate): string => s.slice(0, 7);
export const monthLabel = (key: string, long = false): string => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
};
export const lastMonths = (n: number, from = today()): string[] => {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(monthKey(addMonths(`${monthKey(from)}-01`, -i)));
  return out;
};

/** Plan end for a member row: "ends today", "ends tomorrow", "ended yesterday", else "ends 29 Dec" (with the year if it is not this year). */
export const endWords = (end: ISODate | undefined): string => {
  if (!end) return '';
  const n = daysBetween(today(), end);
  if (n === 0) return 'ends today';
  if (n === 1) return 'ends tomorrow';
  if (n === -1) return 'ended yesterday';
  const sameYear = end.slice(0, 4) === today().slice(0, 4);
  return `${n < 0 ? 'ended' : 'ends'} ${sameYear ? fmtDay(end) : fmtDate(end)}`;
};

/** "in 3 days", "today", "2 days ago". */
export const relDays = (n: number): string => {
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
};

/** Accepts 2026-10-31, 31/10/2026, 31-10-2026 or 31.10.2026. */
export const parseLooseDate = (s: string): ISODate | null => {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return null;
};
