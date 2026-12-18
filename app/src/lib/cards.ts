/**
 * The gym's designed greeting cards, as the app uses them: which card goes with a festival, and the
 * card's addresses on the website. Links always use the gym's own web address.
 */
import { DEMO } from '../data/store';
import { cardsFor, cardImagePath, cardPagePath, cardSharePath, type GreetingCard } from '../data/cards';
import type { Festival, Lang } from '../data/festivals';
import type { DB } from '../data/types';

/** Where the website opens (the same as gym.liveSite in the website's src/data/gym.ts). */
export const LIVE_SITE = 'https://pumpingirongym.com';

// Always the gym's own address, even if the app was opened from the old CloudFront address:
// members see this link. Only a test copy on this computer links to itself.
const base = () => (!DEMO && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : LIVE_SITE);

/** Every card made for this festival this year (most have one or none). */
export const cardsOf = (f: Festival): GreetingCard[] => cardsFor(f.family, Number(f.date.slice(0, 4)));

/** The card that goes with a festival: the owner's choice, else the first one. */
export function cardOf(d: DB, f: Festival): GreetingCard | undefined {
  const list = cardsOf(f);
  const chosen = d.settings.festivalCards?.[f.id];
  return list.find((c) => c.slug === chosen) ?? list[0];
}

/** The card's page: the link in each greeting (WhatsApp shows its picture above the message). */
export const cardLink = (c: GreetingCard, lang: Lang) => base() + cardPagePath(c.slug, lang);
/** The card itself, for showing in the app and sharing as a photo. */
export const cardPicture = (c: GreetingCard) => base() + cardImagePath(c.slug);
/** The square copy WhatsApp shows. */
export const cardSquare = (c: GreetingCard) => base() + cardSharePath(c.slug);
