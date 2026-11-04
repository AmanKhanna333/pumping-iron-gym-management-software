/**
 * Festival greetings: the calendar, and ready messages for each kind of person.
 *
 * Dates for 2027 are from the Government of India's 2027 holiday lists (DoPT, gazetted and restricted),
 * and for the rest of 2026 from the 2026 list and Diwali calendars. Gangaur and Hariyali Teej follow
 * the panchang. A date can differ by a day by region: the owner can correct any date in the app.
 *
 * Nothing is sent by itself: staff open WhatsApp from the app and press Send.
 */
import type { DB } from './types';
import { addDays, daysBetween, today, type ISODate } from '../lib/dates';
import { fillTemplate } from '../lib/whatsapp';

export type Audience = 'members' | 'past' | 'leads' | 'everyone';
export type Lang = 'en' | 'hi';

interface Family {
  emoji: string;
  /** "Happy Diwali" */
  greeting: string;
  greetingHi: string;
  /** The festival's name inside a sentence ("this Diwali") */
  name: string;
  nameHi: string;
  wish: string;
  wishHi: string;
  /** Two colours for the greeting card: background glow, accent. */
  colors: [string, string];
}

const F: Record<string, Family> = {
  dhanteras: {
    emoji: '🪙',
    greeting: 'Happy Dhanteras',
    greetingHi: 'धनतेरस की शुभकामनाएँ',
    name: 'Dhanteras',
    nameHi: 'धनतेरस',
    wish: 'May good health be your greatest wealth this Dhanteras.',
    wishHi: 'इस धनतेरस अच्छी सेहत ही आपका सबसे बड़ा धन बने।',
    colors: ['#5a3a00', '#ffcf4d'],
  },
  diwali: {
    emoji: '🪔',
    greeting: 'Happy Diwali',
    greetingHi: 'दीपावली की हार्दिक शुभकामनाएँ',
    name: 'Diwali',
    nameHi: 'दीपावली',
    wish: 'May the lights of Diwali bring good health, happiness and new energy to you and your family.',
    wishHi: 'दीपावली के दीये आपके और आपके परिवार के जीवन में सेहत, ख़ुशियाँ और नई ऊर्जा लाएँ।',
    colors: ['#6b2a00', '#ffb84d'],
  },
  bhaidooj: {
    emoji: '🤝',
    greeting: 'Happy Bhai Dooj',
    greetingHi: 'भाई दूज की शुभकामनाएँ',
    name: 'Bhai Dooj',
    nameHi: 'भाई दूज',
    wish: 'Wishing you and your siblings a lifetime of love, laughter and good health.',
    wishHi: 'आपके और आपके भाई-बहन के रिश्ते में हमेशा प्यार, हँसी और अच्छी सेहत बनी रहे।',
    colors: ['#5c1830', '#ff8fb1'],
  },
  chhath: {
    emoji: '🌅',
    greeting: 'Happy Chhath Puja',
    greetingHi: 'छठ पूजा की हार्दिक शुभकामनाएँ',
    name: 'Chhath',
    nameHi: 'छठ',
    wish: 'May Chhathi Maiya bless you and your family with good health and happiness.',
    wishHi: 'छठी मैया आपको और आपके परिवार को सेहत और ख़ुशियों का आशीर्वाद दें।',
    colors: ['#6b2600', '#ff9a3d'],
  },
  gurpurab: {
    emoji: '🙏',
    greeting: 'Happy Gurpurab',
    greetingHi: 'गुरु नानक जयंती की शुभकामनाएँ',
    name: 'Gurpurab',
    nameHi: 'गुरुपर्व',
    wish: "May Guru Nanak Dev Ji's teachings bring peace and strength to your life.",
    wishHi: 'गुरु नानक देव जी की सीख आपके जीवन में शांति और शक्ति लाए।',
    colors: ['#4a3300', '#ffc14d'],
  },
  christmas: {
    emoji: '🎄',
    greeting: 'Merry Christmas',
    greetingHi: 'क्रिसमस की शुभकामनाएँ',
    name: 'Christmas',
    nameHi: 'क्रिसमस',
    wish: 'Wishing you a season full of joy, warmth and good health.',
    wishHi: 'आपको ख़ुशियों, अपनेपन और अच्छी सेहत से भरे त्योहार की शुभकामनाएँ।',
    colors: ['#0d3d24', '#ff6b6b'],
  },
  newyear: {
    emoji: '🎉',
    greeting: 'Happy New Year',
    greetingHi: 'नए साल की शुभकामनाएँ',
    name: 'New Year',
    nameHi: 'नए साल',
    wish: 'May {year} be your strongest, healthiest year yet.',
    wishHi: '{year} आपका अब तक का सबसे मज़बूत और सेहतमंद साल बने।',
    colors: ['#1f1f4d', '#f5b700'],
  },
  lohri: {
    emoji: '🔥',
    greeting: 'Happy Lohri',
    greetingHi: 'लोहड़ी की लख-लख बधाइयाँ',
    name: 'Lohri',
    nameHi: 'लोहड़ी',
    wish: 'May the Lohri fire bring warmth, joy and good health to your home.',
    wishHi: 'लोहड़ी की आग आपके घर में गर्माहट, ख़ुशियाँ और सेहत लाए।',
    colors: ['#5c1a00', '#ff7a2e'],
  },
  sankranti: {
    emoji: '🪁',
    greeting: 'Happy Makar Sankranti',
    greetingHi: 'मकर संक्रांति की शुभकामनाएँ',
    name: 'Makar Sankranti',
    nameHi: 'मकर संक्रांति',
    wish: 'May your life soar high like the kites, with health and happiness.',
    wishHi: 'आपकी ज़िंदगी पतंगों की तरह ऊँची उड़ान भरे, सेहत और ख़ुशियों के साथ।',
    colors: ['#0d3a5c', '#ffd23d'],
  },
  republic: {
    emoji: '🇮🇳',
    greeting: 'Happy Republic Day',
    greetingHi: 'गणतंत्र दिवस की शुभकामनाएँ',
    name: 'Republic Day',
    nameHi: 'गणतंत्र दिवस',
    wish: 'A fit citizen makes a strong nation. Jai Hind!',
    wishHi: 'फ़िट नागरिक, मज़बूत देश। जय हिंद!',
    colors: ['#3d2400', '#ff9933'],
  },
  basant: {
    emoji: '🌼',
    greeting: 'Happy Basant Panchami',
    greetingHi: 'बसंत पंचमी की शुभकामनाएँ',
    name: 'Basant Panchami',
    nameHi: 'बसंत पंचमी',
    wish: 'May this spring bring fresh energy and new beginnings.',
    wishHi: 'यह बसंत आपके जीवन में नई ऊर्जा और नई शुरुआत लाए।',
    colors: ['#4d4000', '#ffe14d'],
  },
  shivratri: {
    emoji: '🔱',
    greeting: 'Happy Maha Shivratri',
    greetingHi: 'महाशिवरात्रि की शुभकामनाएँ',
    name: 'Maha Shivratri',
    nameHi: 'महाशिवरात्रि',
    wish: 'May Lord Shiva bless you with strength, patience and peace. Har Har Mahadev!',
    wishHi: 'भोलेनाथ आपको शक्ति, धैर्य और शांति का आशीर्वाद दें। हर हर महादेव!',
    colors: ['#16264d', '#8db8ff'],
  },
  womensday: {
    emoji: '💪',
    greeting: "Happy Women's Day",
    greetingHi: 'महिला दिवस की शुभकामनाएँ',
    name: "Women's Day",
    nameHi: 'महिला दिवस',
    wish: 'To every strong woman: keep shining, keep lifting.',
    wishHi: 'हर मज़बूत महिला को सलाम। यूँ ही आगे बढ़ती रहिए।',
    colors: ['#4d1640', '#ff8fd0'],
  },
  eid: {
    emoji: '🌙',
    greeting: 'Eid Mubarak',
    greetingHi: 'ईद मुबारक',
    name: 'Eid',
    nameHi: 'ईद',
    wish: 'May this Eid bring peace, joy and good health to you and your loved ones.',
    wishHi: 'यह ईद आपके और आपके अपनों के लिए अमन, ख़ुशियाँ और सेहत लाए।',
    colors: ['#0d3d33', '#7fe0c0'],
  },
  holi: {
    emoji: '🎨',
    greeting: 'Happy Holi',
    greetingHi: 'होली की हार्दिक शुभकामनाएँ',
    name: 'Holi',
    nameHi: 'होली',
    wish: 'May your life be filled with the colours of joy, health and friendship.',
    wishHi: 'आपकी ज़िंदगी ख़ुशियों, सेहत और दोस्ती के रंगों से भरी रहे।',
    colors: ['#4d0d4d', '#ff6bd0'],
  },
  gangaur: {
    emoji: '🌸',
    greeting: 'Happy Gangaur',
    greetingHi: 'गणगौर की शुभकामनाएँ',
    name: 'Gangaur',
    nameHi: 'गणगौर',
    wish: 'May Gauri Maa bless your family with love, health and happiness.',
    wishHi: 'गौरी माँ आपके परिवार को प्यार, सेहत और ख़ुशियों का आशीर्वाद दें।',
    colors: ['#5c1030', '#ff9ec0'],
  },
  navratri: {
    emoji: '🌺',
    greeting: 'Happy Navratri',
    greetingHi: 'नवरात्रि की शुभकामनाएँ',
    name: 'Navratri',
    nameHi: 'नवरात्रि',
    wish: 'May Maa Durga bless you with strength and energy, for all nine days and beyond.',
    wishHi: 'माँ दुर्गा नौ दिनों और उसके बाद भी आपको शक्ति और ऊर्जा दें।',
    colors: ['#5c0d0d', '#ff6b4d'],
  },
  baisakhi: {
    emoji: '🌾',
    greeting: 'Happy Baisakhi',
    greetingHi: 'बैसाखी की लख-लख बधाइयाँ',
    name: 'Baisakhi',
    nameHi: 'बैसाखी',
    wish: 'May this harvest season bring prosperity and good health to your home.',
    wishHi: 'फ़सल का यह त्योहार आपके घर में ख़ुशहाली और सेहत लाए।',
    colors: ['#4d3800', '#ffc94d'],
  },
  ramnavami: {
    emoji: '🏹',
    greeting: 'Happy Ram Navami',
    greetingHi: 'राम नवमी की शुभकामनाएँ',
    name: 'Ram Navami',
    nameHi: 'राम नवमी',
    wish: 'May Lord Ram bless you with strength, courage and discipline. Jai Shri Ram!',
    wishHi: 'प्रभु श्रीराम आपको शक्ति, साहस और अनुशासन का आशीर्वाद दें। जय श्री राम!',
    colors: ['#5c2e00', '#ffa64d'],
  },
  mahavir: {
    emoji: '🙏',
    greeting: 'Happy Mahavir Jayanti',
    greetingHi: 'महावीर जयंती की शुभकामनाएँ',
    name: 'Mahavir Jayanti',
    nameHi: 'महावीर जयंती',
    wish: "May Bhagwan Mahavir's message of peace and self-discipline guide you always.",
    wishHi: 'भगवान महावीर का शांति और संयम का संदेश सदा आपका मार्गदर्शन करे।',
    colors: ['#4d3a00', '#ffd966'],
  },
  yoga: {
    emoji: '🧘',
    greeting: 'Happy International Yoga Day',
    greetingHi: 'अंतरराष्ट्रीय योग दिवस की शुभकामनाएँ',
    name: 'Yoga Day',
    nameHi: 'योग दिवस',
    wish: 'Strong body, calm mind. Take a few minutes today to stretch and breathe.',
    wishHi: 'मज़बूत शरीर, शांत मन। आज कुछ मिनट स्ट्रेच और गहरी साँस के लिए ज़रूर निकालें।',
    colors: ['#0d3d3d', '#6be0d0'],
  },
  teej: {
    emoji: '🌿',
    greeting: 'Happy Teej',
    greetingHi: 'हरियाली तीज की शुभकामनाएँ',
    name: 'Teej',
    nameHi: 'तीज',
    wish: 'May the monsoon bring greenery, joy and good health to your life.',
    wishHi: 'सावन की हरियाली आपके जीवन में ख़ुशियाँ और सेहत लाए।',
    colors: ['#0d3d1a', '#7fe07f'],
  },
  independence: {
    emoji: '🇮🇳',
    greeting: 'Happy Independence Day',
    greetingHi: 'स्वतंत्रता दिवस की शुभकामनाएँ',
    name: 'Independence Day',
    nameHi: 'स्वतंत्रता दिवस',
    wish: 'Celebrate freedom with a healthy, strong body. Jai Hind!',
    wishHi: 'आज़ादी का जश्न, सेहत के संग। जय हिंद!',
    colors: ['#3d2400', '#ff9933'],
  },
  rakhi: {
    emoji: '🎀',
    greeting: 'Happy Raksha Bandhan',
    greetingHi: 'रक्षाबंधन की शुभकामनाएँ',
    name: 'Raksha Bandhan',
    nameHi: 'रक्षाबंधन',
    wish: 'May the bond between you and your siblings grow stronger every year.',
    wishHi: 'आपके और आपके भाई-बहन का प्यार हर साल और मज़बूत हो।',
    colors: ['#5c1838', '#ff8fb8'],
  },
  janmashtami: {
    emoji: '🦚',
    greeting: 'Happy Janmashtami',
    greetingHi: 'जन्माष्टमी की हार्दिक शुभकामनाएँ',
    name: 'Janmashtami',
    nameHi: 'जन्माष्टमी',
    wish: 'May Lord Krishna fill your life with joy, love and energy. Jai Shri Krishna!',
    wishHi: 'श्रीकृष्ण आपके जीवन को ख़ुशियों, प्रेम और ऊर्जा से भर दें। जय श्री कृष्ण!',
    colors: ['#0d264d', '#4dc0ff'],
  },
  ganesh: {
    emoji: '🐘',
    greeting: 'Happy Ganesh Chaturthi',
    greetingHi: 'गणेश चतुर्थी की शुभकामनाएँ',
    name: 'Ganesh Chaturthi',
    nameHi: 'गणेश चतुर्थी',
    wish: 'May Ganpati Bappa remove every obstacle on your path to good health. Ganpati Bappa Morya!',
    wishHi: 'गणपति बप्पा आपकी सेहत की राह की हर रुकावट दूर करें। गणपति बप्पा मोरया!',
    colors: ['#5c2400', '#ff8c3d'],
  },
  sportsday: {
    emoji: '🏅',
    greeting: 'Happy National Sports Day',
    greetingHi: 'राष्ट्रीय खेल दिवस की शुभकामनाएँ',
    name: 'National Sports Day',
    nameHi: 'राष्ट्रीय खेल दिवस',
    wish: 'Every champion started with one workout. Keep moving!',
    wishHi: 'हर चैंपियन ने एक वर्कआउट से शुरुआत की थी। चलते रहिए!',
    colors: ['#2a2a2a', '#f5b700'],
  },
  dussehra: {
    emoji: '🏹',
    greeting: 'Happy Dussehra',
    greetingHi: 'विजयादशमी की हार्दिक शुभकामनाएँ',
    name: 'Dussehra',
    nameHi: 'दशहरे',
    wish: 'May good always win over evil, and your discipline over every excuse.',
    wishHi: 'बुराई पर अच्छाई की जीत हो, और हर बहाने पर आपके अनुशासन की।',
    colors: ['#5c1a00', '#ff7a3d'],
  },
  karvachauth: {
    emoji: '🌕',
    greeting: 'Happy Karva Chauth',
    greetingHi: 'करवा चौथ की शुभकामनाएँ',
    name: 'Karva Chauth',
    nameHi: 'करवा चौथ',
    wish: 'Wishing you and your partner a lifetime of love and good health.',
    wishHi: 'आपको और आपके जीवनसाथी को जीवनभर प्यार और अच्छी सेहत की शुभकामनाएँ।',
    colors: ['#4d1a26', '#ffcf8f'],
  },
};

/** [family, date] pairs. Ids are family-year so each year's greetings are tracked on their own. */
const CALENDAR: [keyof typeof F, ISODate][] = [
  ['dhanteras', '2026-11-06'],
  ['diwali', '2026-11-08'],
  ['bhaidooj', '2026-11-10'],
  ['chhath', '2026-11-15'],
  ['gurpurab', '2026-11-24'],
  ['christmas', '2026-12-25'],
  ['newyear', '2027-01-01'],
  ['lohri', '2027-01-13'],
  ['sankranti', '2027-01-14'],
  ['republic', '2027-01-26'],
  ['basant', '2027-02-11'],
  ['shivratri', '2027-03-06'],
  ['womensday', '2027-03-08'],
  ['eid', '2027-03-10'],
  ['holi', '2027-03-23'],
  ['navratri', '2027-04-07'],
  ['gangaur', '2027-04-09'],
  ['baisakhi', '2027-04-14'],
  ['ramnavami', '2027-04-15'],
  ['mahavir', '2027-04-19'],
  ['eid', '2027-05-17'],
  ['yoga', '2027-06-21'],
  ['teej', '2027-08-04'],
  ['independence', '2027-08-15'],
  ['rakhi', '2027-08-17'],
  ['janmashtami', '2027-08-25'],
  ['sportsday', '2027-08-29'],
  ['ganesh', '2027-09-04'],
  ['navratri', '2027-09-30'],
  ['dussehra', '2027-10-09'],
  ['karvachauth', '2027-10-18'],
  ['dhanteras', '2027-10-27'],
  ['diwali', '2027-10-29'],
  ['bhaidooj', '2027-10-31'],
  ['chhath', '2027-11-04'],
  ['gurpurab', '2027-11-14'],
  ['christmas', '2027-12-25'],
  ['newyear', '2028-01-01'],
];

export interface Festival extends Family {
  id: string;
  family: string;
  date: ISODate;
  /** Days from today (0 = today). */
  inDays: number;
  /** The date in the calendar before the owner changed it, if they did. */
  originalDate?: ISODate;
}

function festivalList(d: DB, day: ISODate): Festival[] {
  const fixes = d.settings.festivalDates ?? {};
  const seen = new Map<string, number>();
  return CALENDAR.map(([family, date]) => {
    const year = date.slice(0, 4);
    const n = (seen.get(`${family}${year}`) ?? 0) + 1;
    seen.set(`${family}${year}`, n);
    const id = `${family}-${year}${n > 1 ? `-${n}` : ''}`;
    const fixed = fixes[id];
    const f = F[family]!;
    const when = fixed ?? date;
    const named = family === 'eid' && date.slice(5, 7) === '05' ? { greeting: 'Eid Mubarak', name: 'Eid al-Adha', nameHi: 'ईद-उल-अज़हा' } : {};
    return { ...f, ...named, id, family, date: when, inDays: daysBetween(day, when), originalDate: fixed ? date : undefined };
  }).sort((a, b) => a.date.localeCompare(b.date));
}

/** Festivals from `back` days ago to `ahead` days ahead (default: the next two months). */
export function upcomingFestivals(d: DB, day = today(), ahead = 60, back = 0): Festival[] {
  const from = addDays(day, -back);
  const to = addDays(day, ahead);
  return festivalList(d, day).filter((f) => f.date >= from && f.date <= to);
}

export function festivalById(d: DB, id: string, day = today()): Festival | undefined {
  return festivalList(d, day).find((f) => f.id === id);
}

/* ---------- Messages ---------- */

export const AUDIENCE_LABEL: Record<Audience, string> = {
  members: 'Members',
  past: 'Past members',
  leads: 'Enquiries',
  everyone: 'Status and groups',
};

export const AUDIENCE_HINT: Record<Audience, string> = {
  members: 'Everyone on a plan now. A warm thank-you, nothing to sell.',
  past: 'Plans that ended, and people who joined but never started. A gentle invite back.',
  leads: "People who asked but haven't joined. A festive invite to try a day.",
  everyone: 'One message for your WhatsApp status, a group or a broadcast list. Share it with the greeting card.',
};

const T: Record<Audience, Record<Lang, string>> = {
  members: {
    en: '{emoji} {greeting}, {name}!\n\n{wish}\n\nThank you for being part of the {gym} family. Your hard work inspires us every day. Wishing you and your family a wonderful {festival}.{offer}\n\nWith warm wishes,\nTeam {gym}',
    hi: '{emoji} {greeting}, {name} जी!\n\n{wish}\n\n{gym} परिवार का हिस्सा बनने के लिए दिल से धन्यवाद। आपकी मेहनत हमें हर दिन प्रेरित करती है। आपको और आपके परिवार को {festival} की ढेरों शुभकामनाएँ।{offer}\n\nसादर,\nटीम {gym}',
  },
  past: {
    en: "{emoji} {greeting}, {name}!\n\n{wish}\n\nWe miss seeing you at {gym}. Whenever you're ready to start again, we'd love to welcome you back. Your spot is always here.{offer}\n\nWith warm wishes,\nTeam {gym}",
    hi: '{emoji} {greeting}, {name} जी!\n\n{wish}\n\n{gym} में हमें आपकी कमी महसूस होती है। जब भी आप दोबारा शुरुआत करना चाहें, हम आपका स्वागत करने के लिए तैयार हैं। आपकी जगह हमेशा यहाँ है।{offer}\n\nशुभकामनाओं सहित,\nटीम {gym}',
  },
  leads: {
    en: '{emoji} {greeting}, {name}!\n\n{wish}\n\nThis {festival}, start a new habit for a healthier you. Come and try {gym} with a ₹{fee} trial day. Just reply with a day that suits you.{offer}\n\nWith warm wishes,\nTeam {gym}\n📞 {phone}',
    hi: '{emoji} {greeting}, {name} जी!\n\n{wish}\n\nइस {festival} पर सेहत की एक नई आदत शुरू कीजिए। सिर्फ़ ₹{fee} में {gym} में एक दिन का ट्रायल लीजिए। बस कोई भी दिन बताकर जवाब दीजिए।{offer}\n\nशुभकामनाओं सहित,\nटीम {gym}\n📞 {phone}',
  },
  everyone: {
    en: '{emoji} {greeting}!\n\n{wish}\n\nFrom all of us at {gym}, near Bhagat Singh Circle, Pilani.{offer}\n\nTry a day with us for ₹{fee}: wa.me/91{phone}',
    hi: '{emoji} {greeting}!\n\n{wish}\n\nभगत सिंह सर्किल, पिलानी के पास {gym} की पूरी टीम की ओर से।{offer}\n\n₹{fee} में एक दिन का ट्रायल: wa.me/91{phone}',
  },
};

/** Where the owner's own wording or offer for a festival is kept in settings. */
export const messageKey = (f: Festival, audience: Audience, lang: Lang) => `${f.family}:${audience}:${lang}`;
export const offerKey = (f: Festival) => `${f.id}:offer`;

export function templateFor(d: DB, f: Festival, audience: Audience, lang: Lang): string {
  return d.settings.festivalMessages?.[messageKey(f, audience, lang)] ?? T[audience][lang];
}

export const defaultTemplate = (audience: Audience, lang: Lang) => T[audience][lang];

/** The message with everything filled in except, when `name` is left out, the person's name. */
export function festivalMessage(d: DB, f: Festival, audience: Audience, lang: Lang, opts: { name?: string; template?: string; offer?: string } = {}): string {
  const year = f.family === 'newyear' ? f.date.slice(0, 4) : '';
  const fillYear = (s: string) => s.replace('{year}', year);
  const offer = (opts.offer ?? d.settings.festivalMessages?.[offerKey(f)] ?? '').trim();
  return fillTemplate(opts.template ?? templateFor(d, f, audience, lang), {
    emoji: f.emoji,
    greeting: lang === 'hi' ? f.greetingHi : f.greeting,
    festival: lang === 'hi' ? f.nameHi : f.name,
    wish: fillYear(lang === 'hi' ? f.wishHi : f.wish),
    gym: d.settings.gymName,
    fee: d.settings.trialFee,
    phone: d.settings.phone,
    offer: offer ? `\n\n🎁 ${offer}` : '\u0000',
    name: opts.name,
  }).replace('\u0000', '');
}
