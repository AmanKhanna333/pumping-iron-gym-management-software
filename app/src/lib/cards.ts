/**
 * The gym's designed greeting cards, as the app uses them: which card goes with a festival, and the
 * card's addresses on the website. The app is served from the website's own address, so the links
 * follow it (CloudFront today, the gym's domain later); the one-file demo points at the live site.
 */
import { DEMO } from '../data/store';
import { cardsFor, cardImagePath, cardPagePath, cardSharePath, type GreetingCard } from '../data/cards';
import type { Festival, Lang } from '../data/festivals';
import type { DB } from '../data/types';

/** Where the website opens today (the same as gym.liveSite in the website's src/data/gym.ts). */
export const LIVE_SITE = 'https://d1uijlrasy0kvf.cloudfront.net';

const base = () => (DEMO || !/^https?:$/.test(location.protocol) ? LIVE_SITE : location.origin);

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
