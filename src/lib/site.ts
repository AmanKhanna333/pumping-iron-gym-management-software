import { gym, type PlanId } from '../data/gym';
import en, { type Strings } from '../i18n/en';
import hi from '../i18n/hi';

export type Lang = 'en' | 'hi';
export const strings: Record<Lang, Strings> = { en, hi };

/** Fill {placeholders} in a template. */
export function fill(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

/** 1200 → "1,200" (Indian grouping). */
export const rupees = (n: number) => n.toLocaleString('en-IN');

export const homePath = (lang: Lang) => (lang === 'en' ? '/' : '/hi/');

/* ---------- Pages ---------- */

export const pageIds = ['home', 'plans', 'gym', 'training', 'coach', 'contact', 'faq'] as const;
export type PageId = (typeof pageIds)[number];

const slugs: Record<PageId, string> = {
  home: '',
  plans: 'plans/',
  gym: 'gym/',
  training: 'training/',
  coach: 'coach/',
  contact: 'contact/',
  faq: 'faq/',
};
export const pageIcons: Record<PageId, string> = {
  home: 'home',
  plans: 'tag',
  gym: 'dumbbell',
  training: 'flame',
  coach: 'user',
  contact: 'pin',
  faq: 'help',
};

/** "/plans/" or "/hi/plans/" */
export const pagePath = (id: PageId, lang: Lang) => `${homePath(lang)}${slugs[id]}`;
/** The same page in both languages, for the language switch and Google. */
export const alternatesFor = (id: PageId) => ({ en: pagePath(id, 'en'), hi: pagePath(id, 'hi') });

/* ---------- Time ---------- */

type Slot = { open: string; close: string };

const parts = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return { h, m, h12: ((h + 11) % 12) + 1, mm: m ? `:${String(m).padStart(2, '0')}` : '' };
};
const meridiem = (h: number) => (h < 12 ? 'AM' : 'PM');
const periodHi = (h: number) => (h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : h < 19 ? 'शाम' : 'रात');

/** "11 AM" / "सुबह 11 बजे" */
export function clock(t: string, lang: Lang): string {
  const p = parts(t);
  return lang === 'en' ? `${p.h12}${p.mm} ${meridiem(p.h)}` : `${periodHi(p.h)} ${p.h12}${p.mm} बजे`;
}

/** Short range for one-line summaries: "5–11 AM" / "सुबह 5–11" */
export function rangeShort(slot: Slot, lang: Lang): string {
  const o = parts(slot.open);
  const c = parts(slot.close);
  if (lang === 'en') {
    return meridiem(o.h) === meridiem(c.h)
      ? `${o.h12}${o.mm}–${c.h12}${c.mm} ${meridiem(c.h)}`
      : `${o.h12}${o.mm} ${meridiem(o.h)}–${c.h12}${c.mm} ${meridiem(c.h)}`;
  }
  return `${periodHi(o.h)} ${o.h12}${o.mm}–${c.h12}${c.mm}`;
}

/** Full range for the timings table: "5–11 AM" / "सुबह 5 से 11 बजे तक" */
export function rangeLong(slot: Slot, lang: Lang): string {
  if (lang === 'en') return rangeShort(slot, lang);
  const o = parts(slot.open);
  const c = parts(slot.close);
  const closePeriod = periodHi(c.h) !== periodHi(o.h) ? `${periodHi(c.h)} ` : '';
  return `${periodHi(o.h)} ${o.h12}${o.mm} से ${closePeriod}${c.h12}${c.mm} बजे तक`;
}

/** "Mon–Sat 5–11 AM, 4–9:30 PM · Sun 7–11 AM" */
export function hoursLine(lang: Lang): string {
  const t = strings[lang].time.days;
  const week = gym.hours.mondayToSaturday.map((s) => rangeShort(s, lang)).join(', ');
  const sun = gym.hours.sunday.map((s) => rangeShort(s, lang)).join(', ');
  return `${t.mondayToSaturday} ${week} · ${t.sunday} ${sun}`;
}

/** Rows for the timings table: morning and evening columns. */
export function hoursTable(lang: Lang) {
  const s = strings[lang];
  const row = (slots: readonly Slot[]) => ({
    morning: slots.filter((x) => parts(x.open).h < 12).map((x) => rangeLong(x, lang)).join(', ') || s.timings.closed,
    evening: slots.filter((x) => parts(x.open).h >= 12).map((x) => rangeLong(x, lang)).join(', ') || s.timings.closed,
  });
  return [
    { day: s.time.daysLong.mondayToSaturday, ...row(gym.hours.mondayToSaturday) },
    { day: s.time.daysLong.sunday, ...row(gym.hours.sunday) },
  ];
}

/* ---------- Plans ---------- */

export function planRows(lang: Lang) {
  const s = strings[lang].plans;
  const monthly = gym.plans.find((p) => p.months === 1)!;
  return gym.plans.map((p) => {
    const saving = monthly.price * p.months - p.price;
    return {
      id: p.id as PlanId,
      name: s.names[p.id as keyof typeof s.names],
      price: rupees(p.price),
      months: p.months,
      bestValue: 'bestValue' in p && p.bestValue === true,
      sub:
        p.months === 1
          ? s.monthlySub
          : `${fill(s.perMonth, { amount: rupees(Math.round(p.price / p.months)) })} · ${fill(s.save, { amount: rupees(saving) })}`,
    };
  });
}

/* ---------- Links ---------- */

export const waLink = (text: string) => `https://wa.me/${gym.phoneIntl}?text=${encodeURIComponent(text)}`;
export const telLink = `tel:+${gym.phoneIntl}`;

const placeQuery = `${gym.name}, ${gym.address.street}, ${gym.address.town}, ${gym.address.region}`;
export const directionsLink =
  gym.links.googleMaps || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(placeQuery)}`;
export const mapEmbedSrc = gym.links.mapEmbed || `https://www.google.com/maps?q=${encodeURIComponent(placeQuery)}&output=embed`;
export const reviewsLink =
  gym.links.googleReviews || `https://www.google.com/search?q=${encodeURIComponent(`${gym.name} ${gym.address.town} reviews`)}`;

export const upiLink = gym.upi.id
  ? `upi://pay?pa=${encodeURIComponent(gym.upi.id)}&pn=${encodeURIComponent(gym.upi.payeeName)}&cu=INR`
  : '';

/* ---------- Offer ---------- */

export function offerFor(lang: Lang) {
  const o = gym.offer;
  if (!o.enabled) return null;
  const today = new Date().toISOString().slice(0, 10);
  if (today > o.end) return null;
  const date = new Date(`${o.end}T00:00:00+05:30`).toLocaleDateString(lang === 'en' ? 'en-IN' : 'hi-IN', {
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Kolkata',
  });
  return { text: o[lang], until: fill(strings[lang].offer.until, { date }), start: o.start, end: o.end };
}

/** Values shared by many templates. */
export function vars(lang: Lang) {
  const price = (id: string) => rupees(gym.plans.find((p) => p.id === id)?.price ?? 0);
  const cheapest = Math.min(...gym.plans.map((p) => Math.round(p.price / p.months)));
  return {
    monthly: price('monthly'),
    quarterly: price('quarterly'),
    half: price('halfYearly'),
    yearly: price('yearly'),
    min: rupees(cheapest),
    n: strings[lang].faq.items.length,
    town: gym.address.town,
    trial: gym.trialDayFee,
    fee: gym.trialDayFee,
    phone: gym.phoneDisplay,
    student: gym.discounts.studentPercent,
    couple: gym.discounts.couplePercent,
    year: new Date().getFullYear(),
    lang,
  };
}
