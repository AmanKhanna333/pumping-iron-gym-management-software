/**
 * Every fact about the gym lives in this one file.
 * Change a price, timing, offer or link here, run `npm run build`, and upload `dist/` again.
 * Both the English and the Hindi page read from this file, so they never disagree.
 *
 * Lines marked TODO are still waiting for information from the owner.
 */

export const gym = {
  name: 'Pumping Iron Gym',
  owner: 'Anil Singh',
  foundedYear: 2025,
  site: 'https://pumpingirongym.com',
  /**
   * The address that opens the site today. WhatsApp fetches link pictures (greeting cards, the site preview) from here,
   * so it must work now. At the domain step, change it to the same as `site`.
   */
  liveSite: 'https://d1uijlrasy0kvf.cloudfront.net',

  /** Shown on the site. */
  phoneDisplay: '8003679008',
  /** Country code + number, used for WhatsApp and call links. Same number for both. */
  phoneIntl: '918003679008',
  email: '', // TODO: gym Gmail account, once created

  address: {
    street: 'Near Bhagat Singh Circle', // TODO: full street address from the owner
    town: 'Pilani', // TODO: confirm with the owner
    region: 'Rajasthan',
    postalCode: '', // TODO: PIN code
    country: 'IN',
    /** Map position for Google. TODO: copy from the Google Maps pin (right-click → the numbers). */
    lat: null as number | null,
    lng: null as number | null,
  },

  links: {
    /** Share link of the gym's Google Maps listing. TODO */
    googleMaps: '',
    /** Google Maps → Share → Embed a map → copy only the src="…" value. TODO */
    mapEmbed: '',
    /** Link that opens the gym's Google reviews. TODO */
    googleReviews: '',
    /** Google Business Profile → "Ask for reviews" link. TODO */
    leaveReview: '',
    instagram: '', // TODO
    youtube: '', // add when the channel is ready
  },

  /** Owner's UPI ID for fee payments. Leave empty to hide the "Pay with UPI" button. TODO */
  upi: {
    id: '',
    payeeName: 'Pumping Iron Gym',
  },

  /**
   * Opening hours, 24-hour clock, India time.
   * The site shows these in the timings table, the hero, the footer, Google's data and the live "Open now" label.
   */
  hours: {
    mondayToSaturday: [
      { open: '05:00', close: '11:00' },
      { open: '16:00', close: '21:30' },
    ],
    sunday: [{ open: '07:00', close: '11:00' }],
  },

  /** Membership plans. Per-month price and savings are worked out automatically. */
  plans: [
    { id: 'monthly', months: 1, price: 1200 },
    { id: 'quarterly', months: 3, price: 2800 },
    { id: 'halfYearly', months: 6, price: 5000 },
    { id: 'yearly', months: 12, price: 9000, bestValue: true },
  ],
  admissionFee: 0,
  trialDayFee: 75,
  discounts: {
    studentPercent: 10,
    couplePercent: 15,
  },

  /**
   * Offer banner at the top of the page. Set `enabled: true` and dates to show it.
   * It hides itself automatically after `end`, even if nobody rebuilds the site.
   */
  offer: {
    enabled: false,
    start: '2026-11-01',
    end: '2026-11-30',
    en: 'Pay for 6 months, get 3 months free',
    hi: '6 महीने का भुगतान करें, 3 महीने मुफ़्त पाएँ',
  },

  /** Free, privacy-friendly visit counter. Create a code at goatcounter.com and paste it here. Empty = off. */
  analytics: {
    goatcounterCode: '',
  },
} as const;

export type PlanId = (typeof gym.plans)[number]['id'];

/** Photos: drop files into src/assets/photos/ with these names (jpg, png or webp). Missing ones show a placeholder. */
export const photoNames = {
  hero: 'hero',
  strength: 'floor-strength',
  cardio: 'floor-cardio',
  terrace: 'floor-terrace',
  coach: 'coach',
  /** Home page "Meet your coach" (falls back to `coach`). */
  coachHome: 'coach-home',
  /** The Gym page shows its own floor photos where they exist (falls back to the home page ones). */
  strengthGym: 'floor-strength-gym',
  cardioGym: 'floor-cardio-gym',
  terraceGym: 'floor-terrace-gym',
  gallery: ['gallery-1', 'gallery-2', 'gallery-3', 'gallery-4', 'gallery-5', 'gallery-6'],
  /** On laptops the first gallery box is square instead of 16:9: a square crop of gallery-1 (uses gallery-1 if missing). */
  galleryWideLaptop: 'gallery-1-laptop',
} as const;

/**
 * Which part of a photo stays in view when its box crops it (CSS object-position).
 * The photos are already cropped to their box's shape (tools/crop-photos.mjs), so none is needed now.
 */
export const photoPositions: Record<string, string | undefined> = {};
