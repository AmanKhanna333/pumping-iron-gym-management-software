/**
 * The online festival calendar: India's holidays and festivals from Calendarific, looked up by the server
 * (with the key in the CALENDARIFIC_KEY setting) and kept in the table, so phones never call it themselves.
 *
 * It is asked about this year and next year, at most once every two weeks (once a day after a failure),
 * which is a handful of lookups a month: well inside the free plan's 500.
 */
import type { OnlineCalendar } from '../../app/src/data/types';

export type CalDate = OnlineCalendar['dates'][number];

/** Calendarific's names (from timeanddate-style lists) → the app's festival and which time in the year. */
const RULES: { family: string; slot?: number; test: RegExp; months: number[] }[] = [
  { family: 'lohri', test: /\blohri\b/i, months: [1] },
  { family: 'sankranti', test: /makar\s*sankranti/i, months: [1] },
  { family: 'basant', test: /(vasant|basant)\s*panchami/i, months: [1, 2] },
  { family: 'shivratri', test: /shiva?ratri/i, months: [2, 3] },
  { family: 'holi', test: /^holi\b(?!ka)/i, months: [2, 3] },
  { family: 'navratri', slot: 1, test: /chaitra\s*(navratri|navaratri|sukhladi)/i, months: [3, 4] },
  { family: 'gangaur', test: /gangaur/i, months: [3, 4] },
  { family: 'baisakhi', test: /^(vaisakhi|baisakhi)\b/i, months: [4] },
  { family: 'ramnavami', test: /rama?\s*navami/i, months: [3, 4] },
  { family: 'mahavir', test: /mahavir/i, months: [3, 4] },
  { family: 'teej', test: /hariyali\s*teej/i, months: [7, 8] },
  { family: 'rakhi', test: /raksha\s*bandhan|\brakhi\b/i, months: [7, 8] },
  { family: 'janmashtami', test: /janmashtami/i, months: [8, 9] },
  { family: 'ganesh', test: /ganesh\s*chaturthi|vinayaka\s*chaturthi/i, months: [8, 9] },
  { family: 'navratri', slot: 2, test: /sharad\s*(navratri|navaratri)|^first day of sharad/i, months: [9, 10] },
  { family: 'dussehra', test: /dussehra|dasara|vijaya\s*dashami/i, months: [9, 10] },
  { family: 'karvachauth', test: /karva\s*chauth|karwa\s*chauth|karaka\s*chaturthi/i, months: [10, 11] },
  { family: 'dhanteras', test: /dhanteras|dhantrayodashi/i, months: [10, 11] },
  { family: 'diwali', test: /^(diwali|deepavali)\b/i, months: [10, 11] },
  { family: 'bhaidooj', test: /bhai\s*(duj|dooj)|bhaiya\s*dooj|bhau\s*beej/i, months: [10, 11] },
  { family: 'chhath', test: /chhath?\s*puja/i, months: [10, 11] },
  { family: 'gurpurab', test: /guru\s*nanak/i, months: [10, 11, 12] },
  { family: 'eid', slot: 1, test: /ramzan\s*id|eid.?ul.?fit|id.?ul.?fit|eid al.?fitr/i, months: [] },
  { family: 'eid', slot: 2, test: /bakrid|bakri\s*id|eid.?ul.?ad|id.?ul.?(zuha|adha)|eid al.?adha/i, months: [] },
];

interface Holiday {
  name?: string;
  date?: { iso?: string };
}

/** Turn one year's holidays into the app's festival dates (the first match wins when a name comes twice). */
export function mapHolidays(holidays: Holiday[]): CalDate[] {
  const out: CalDate[] = [];
  const seen = new Set<string>();
  const sorted = [...holidays].filter((h) => h?.name && h.date?.iso).sort((a, b) => a.date!.iso!.localeCompare(b.date!.iso!));
  for (const h of sorted) {
    const name = h.name!.trim();
    const date = h.date!.iso!.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const month = Number(date.slice(5, 7));
    const rule = RULES.find((r) => r.test.test(name));
    if (!rule || (rule.months.length && !rule.months.includes(month))) continue;
    let slot = rule.slot ?? 1;
    // "Navratri" with no word for which one: spring is Chaitra, autumn is Sharad.
    if (rule.family === 'navratri' && !rule.slot) slot = month <= 6 ? 1 : 2;
    let key = `${rule.family}:${slot}:${date.slice(0, 4)}`;
    // Eid al-Fitr can come twice in one year (as in 2033): the second time is slot 3.
    if (seen.has(key) && rule.family === 'eid' && slot === 1) {
      const first = out.find((x) => x.family === 'eid' && x.slot === 1 && x.date.slice(0, 4) === date.slice(0, 4));
      if (first && Math.abs(Date.parse(date) - Date.parse(first.date)) > 200 * 864e5) {
        slot = 3;
        key = `eid:3:${date.slice(0, 4)}`;
      }
    }
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ family: rule.family, slot, date, name });
  }
  return out;
}

const URL_BASE = process.env.CALENDARIFIC_URL ?? 'https://calendarific.com/api/v2/holidays';
const FRESH_DAYS = 14;
const RETRY_HOURS = 24;

/** Ask Calendarific about one year. Throws with a short reason the owner can read. */
export async function fetchYear(key: string, year: number): Promise<CalDate[]> {
  let r: Response;
  try {
    r = await fetch(`${URL_BASE}?api_key=${encodeURIComponent(key)}&country=IN&year=${year}`, { signal: AbortSignal.timeout(5000) });
  } catch {
    throw new Error('the online calendar did not answer');
  }
  const body = (await r.json().catch(() => ({}))) as { meta?: { code?: number; error_detail?: string; error_type?: string }; response?: { holidays?: Holiday[] } };
  if (r.status === 401) throw new Error('the Calendarific key is not right');
  if (r.status === 403) throw new Error('the Calendarific plan has ended');
  if (r.status === 429) throw new Error('the monthly lookups ran out');
  if (!r.ok) throw new Error(`the online calendar answered ${r.status}`);
  const list = body.response?.holidays;
  if (!Array.isArray(list)) throw new Error('the online calendar sent something unexpected');
  return mapHolidays(list);
}

export interface CalendarStore {
  get(): Promise<OnlineCalendar | undefined>;
  put(c: OnlineCalendar): Promise<void>;
}

/** Saved dates, refreshed when they are old (or when `force`). Never throws: the app keeps working without it. */
export async function onlineCalendar(store: CalendarStore, key: string, now = new Date(), force = false): Promise<OnlineCalendar> {
  if (!key) return { status: 'off', dates: [] };
  let saved: OnlineCalendar | undefined;
  try {
    saved = await store.get();
  } catch {
    saved = undefined;
  }
  // The gym's year, in India time.
  const year = new Date(now.getTime() + 5.5 * 3600e3).getUTCFullYear();
  const want = [year, year + 1];
  const age = saved?.checkedAt ? now.getTime() - Date.parse(saved.checkedAt) : Infinity;
  // Every two weeks normally; once a day after a failure, or when this year is still missing (a new year began).
  const limit = saved?.error || !saved?.years?.includes(year) ? RETRY_HOURS * 3600e3 : FRESH_DAYS * 864e5;
  if (saved && age < limit && !force) return { ...saved, status: 'on' };

  const keep = (saved?.dates ?? []).filter((x) => Number(x.date.slice(0, 4)) >= year - 1);
  const results = await Promise.allSettled(want.map((y) => fetchYear(key, y)));
  const years = new Set<number>((saved?.years ?? []).filter((y) => y >= year - 1));
  let dates = keep;
  const problems: string[] = [];
  results.forEach((res, i) => {
    const y = want[i]!;
    if (res.status === 'fulfilled') {
      dates = [...dates.filter((x) => !x.date.startsWith(`${y}-`)), ...res.value];
      years.add(y);
    } else problems.push(`${y}: ${(res.reason as Error).message}`);
  });
  const next: OnlineCalendar = {
    status: 'on',
    checkedAt: now.toISOString(),
    years: [...years].sort(),
    dates: dates.sort((a, b) => a.date.localeCompare(b.date)),
    // The free plan may not answer for next year yet; that is fine and not worth showing as a problem.
    error: problems.length === want.length ? problems.join('; ') : undefined,
  };
  try {
    await store.put(next);
  } catch {
    /* the dates still go to the phone this time */
  }
  return next;
}
