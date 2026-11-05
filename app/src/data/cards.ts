/**
 * Greeting cards designed for the gym (the files are in src/assets/greetings/ of the website).
 * The website builds, for each card:
 *   /g/<slug>/          a page that shows the card (the link in each WhatsApp greeting),
 *   /g/<slug>.jpg       the card itself (for "Share card as a photo"),
 *   /g/<slug>-share.jpg a square copy that WhatsApp shows as the picture above the message.
 * A card with a `year` is only used that year (the New Year cards say 2027 on them).
 * This file has no imports, so the website and the app can both read it.
 */
export interface GreetingCard {
  slug: string;
  /** Festival family in app/src/data/festivals.ts. */
  family: string;
  year?: number;
  title: string;
  titleHi: string;
  /** What the picture shows, for screen readers. */
  alt: string;
}

export const CARDS: GreetingCard[] = [
  {
    slug: 'dhanteras',
    family: 'dhanteras',
    title: 'Happy Dhanteras',
    titleHi: 'धनतेरस की शुभकामनाएँ',
    alt: 'Happy Dhanteras card from Pumping Iron Pilani: a golden pot of coins and a diya beside a dumbbell, with the words Stay Fit, Stay Healthy, Stay Happy.',
  },
  {
    slug: 'diwali',
    family: 'diwali',
    title: 'Happy Diwali',
    titleHi: 'दीपावली की शुभकामनाएँ',
    alt: 'Happy Diwali card from Pumping Iron Gym: diyas and rangoli on the gym floor, with the words a Healthier, Fitter and Stronger You.',
  },
  {
    slug: 'bhai-dooj',
    family: 'bhaidooj',
    title: 'Happy Bhai Dooj',
    titleHi: 'भाई दूज की शुभकामनाएँ',
    alt: 'Happy Bhai Dooj card from Pumping Iron Gym: a sister putting tilak on her brother, a puja thali, the gym phone number 8003679008 and Near Bhagat Singh Circle, Pilani.',
  },
  {
    slug: 'christmas',
    family: 'christmas',
    title: 'Merry Christmas',
    titleHi: 'क्रिसमस की शुभकामनाएँ',
    alt: 'Merry Christmas card from Pumping Iron: a Christmas tree, lights and gifts beside dumbbells, with the words Stay Strong, Stay Fit.',
  },
  {
    slug: 'new-year-2027',
    family: 'newyear',
    year: 2027,
    title: 'Happy New Year 2027',
    titleHi: 'नव वर्ष 2027 की शुभकामनाएँ',
    alt: 'Happy New Year 2027 card from Pumping Iron: balloons and confetti in the gym, with the words Stay Strong, Stay Fit.',
  },
  {
    slug: 'new-year-2027-strong',
    family: 'newyear',
    year: 2027,
    title: 'Happy New Year 2027',
    titleHi: 'नव वर्ष 2027 की शुभकामनाएँ',
    alt: 'Happy New Year 2027 poster from Pumping Iron: an athlete resting by a barbell, with the words Train Harder, Dream Bigger, Achieve More.',
  },
  {
    slug: 'holi',
    family: 'holi',
    title: 'Happy Holi',
    titleHi: 'होली की शुभकामनाएँ',
    alt: 'Happy Holi card from Pumping Iron: a kettlebell covered in coloured powder, with the words Stay Fit, Stay Happy.',
  },
  {
    slug: 'dussehra',
    family: 'dussehra',
    title: 'Happy Dussehra',
    titleHi: 'दशहरा की शुभकामनाएँ',
    alt: 'Happy Dussehra card from Pumping Iron Gym: Ram drawing his bow at Ravan against an orange sky, the gym phone number 8003679008 and Near Bhagat Singh Circle, Pilani.',
  },
];

/** Cards that go with a festival in a year (most festivals have one or none). */
export const cardsFor = (family: string, year: number): GreetingCard[] => CARDS.filter((c) => c.family === family && (!c.year || c.year === year));

export const cardBySlug = (slug: string): GreetingCard | undefined => CARDS.find((c) => c.slug === slug);

/** Paths on the website (add the site address in front). */
export const cardPagePath = (slug: string, lang: 'en' | 'hi') => `${lang === 'hi' ? '/hi' : ''}/g/${slug}/`;
export const cardImagePath = (slug: string) => `/g/${slug}.jpg`;
export const cardSharePath = (slug: string) => `/g/${slug}-share.jpg`;
