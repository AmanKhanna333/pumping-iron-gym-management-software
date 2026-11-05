/**
 * Festival greetings: the calendar, and ready messages for each kind of person.
 *
 * Dates come from four places, best first: the owner's own change, the online calendar (when it is set up on
 * the server), the built-in list below (to 2030), and festivals that fall on the same day every year.
 * A date can differ by a day by region: the owner can correct any date in the app.
 *
 * Messages carry no emoji: WhatsApp links turn some of them into "?" boxes on many phones.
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

export type FamilyId = keyof typeof F;

/**
 * Festivals on the same day every year. Lohri, Makar Sankranti and Baisakhi follow the sun and now and then
 * move by a day: the yearly lists below and the online calendar correct them.
 */
const EVERY_YEAR: Partial<Record<FamilyId, string>> = {
  newyear: '01-01',
  lohri: '01-13',
  sankranti: '01-14',
  republic: '01-26',
  womensday: '03-08',
  baisakhi: '04-14',
  yoga: '06-21',
  independence: '08-15',
  sportsday: '08-29',
  christmas: '12-25',
};

/**
 * Festivals that move with the moon, year by year: [family, date, slot].
 * Slot 2 is the second time a festival comes in a year (Sharad Navratri, Eid al-Adha).
 *
 * 2026 and 2027: Government of India holiday lists (DoPT 2026 and 2027, gazetted and restricted) and Diwali
 * calendars. 2028 to 2030: published Indian holiday and panchang calendars (Delhi); these can be a day off by
 * region. The online calendar and the owner's own changes come first.
 */
const KNOWN: [FamilyId, ISODate, number?][] = [
  // 2026 (from November)
  ['dhanteras', '2026-11-06'],
  ['diwali', '2026-11-08'],
  ['bhaidooj', '2026-11-10'],
  ['chhath', '2026-11-15'],
  ['gurpurab', '2026-11-24'],
  // 2027
  ['basant', '2027-02-11'],
  ['shivratri', '2027-03-06'],
  ['eid', '2027-03-10'],
  ['holi', '2027-03-23'],
  ['navratri', '2027-04-07'],
  ['gangaur', '2027-04-09'],
  ['ramnavami', '2027-04-15'],
  ['mahavir', '2027-04-19'],
  ['eid', '2027-05-17', 2],
  ['teej', '2027-08-04'],
  ['rakhi', '2027-08-17'],
  ['janmashtami', '2027-08-25'],
  ['ganesh', '2027-09-04'],
  ['navratri', '2027-09-30', 2],
  ['dussehra', '2027-10-09'],
  ['karvachauth', '2027-10-18'],
  ['dhanteras', '2027-10-27'],
  ['diwali', '2027-10-29'],
  ['bhaidooj', '2027-10-31'],
  ['chhath', '2027-11-04'],
  ['gurpurab', '2027-11-14'],
  // 2028
  ['basant', '2028-01-31'],
  ['shivratri', '2028-02-23'],
  ['eid', '2028-02-27'],
  ['holi', '2028-03-11'],
  ['navratri', '2028-03-26'],
  ['gangaur', '2028-03-28'],
  ['ramnavami', '2028-04-03'],
  ['mahavir', '2028-04-07'],
  ['baisakhi', '2028-04-13'],
  ['eid', '2028-05-06', 2],
  ['teej', '2028-07-24'],
  ['rakhi', '2028-08-04'],
  ['janmashtami', '2028-08-12'],
  ['ganesh', '2028-08-23'],
  ['navratri', '2028-09-19', 2],
  ['dussehra', '2028-09-27'],
  ['karvachauth', '2028-10-06'],
  ['dhanteras', '2028-10-15'],
  ['diwali', '2028-10-17'],
  ['bhaidooj', '2028-10-19'],
  ['chhath', '2028-10-23'],
  ['gurpurab', '2028-11-01'],
  // 2029 (an extra Chaitra month this year, so Chaitra Navratri comes in April)
  ['basant', '2029-01-19'],
  ['shivratri', '2029-02-11'],
  ['eid', '2029-02-15'],
  ['holi', '2029-03-01'],
  ['baisakhi', '2029-04-13'],
  ['navratri', '2029-04-14'],
  ['gangaur', '2029-04-17'],
  ['ramnavami', '2029-04-22'],
  ['eid', '2029-04-25', 2],
  ['mahavir', '2029-04-26'],
  ['teej', '2029-08-12'],
  ['rakhi', '2029-08-23'],
  ['janmashtami', '2029-08-31'],
  ['ganesh', '2029-09-11'],
  ['navratri', '2029-10-08', 2],
  ['dussehra', '2029-10-16'],
  ['karvachauth', '2029-10-25'],
  ['dhanteras', '2029-11-04'],
  ['diwali', '2029-11-05'],
  ['bhaidooj', '2029-11-07'],
  ['chhath', '2029-11-10'],
  ['gurpurab', '2029-11-21'],
  // 2030
  ['eid', '2030-02-05'],
  ['basant', '2030-02-06'],
  ['shivratri', '2030-03-01'],
  ['holi', '2030-03-20'],
  ['navratri', '2030-04-03'],
  ['gangaur', '2030-04-05'],
  ['ramnavami', '2030-04-12'],
  ['baisakhi', '2030-04-13'],
  ['eid', '2030-04-14', 2],
  ['mahavir', '2030-04-15'],
  ['teej', '2030-08-02'],
  ['rakhi', '2030-08-12'],
  ['janmashtami', '2030-08-21'],
  ['ganesh', '2030-08-31'],
  ['navratri', '2030-09-28', 2],
  ['dussehra', '2030-10-06'],
  ['karvachauth', '2030-10-14'],
  ['dhanteras', '2030-10-24'],
  ['diwali', '2030-10-26'],
  ['bhaidooj', '2030-10-27'],
  ['chhath', '2030-10-31'],
  ['gurpurab', '2030-11-10'],
];

/** The last year the built-in list covers. After it, the online calendar or the owner fills the dates. */
export const BUILT_IN_UNTIL = 2030;

/** Where a festival's date came from. */
export type DateSource = 'repeat' | 'builtin' | 'online' | 'owner';
export const SOURCE_LABEL: Record<DateSource, string> = {
  repeat: 'Same day every year',
  builtin: 'Built-in list',
  online: 'Online calendar',
  owner: 'Changed by you',
};

/** The festivals that come twice a year, and what each time is called. */
const SLOTS: Partial<Record<FamilyId, Record<number, Partial<Family> & { label: string }>>> = {
  navratri: { 1: { label: 'Navratri (Chaitra)' }, 2: { label: 'Navratri (Sharad)' } },
  eid: {
    1: { label: 'Eid al-Fitr' },
    2: { label: 'Eid al-Adha (Bakrid)', name: 'Eid al-Adha', nameHi: 'ईद-उल-अज़हा' },
    3: { label: 'Eid al-Fitr' },
  },
};

export interface Festival extends Family {
  id: string;
  family: FamilyId;
  /** 1, or 2 for the second time in a year (Sharad Navratri, Eid al-Adha). */
  slot: number;
  /** "Navratri (Sharad)": the name with which time of year it is, for the dates list. */
  label: string;
  date: ISODate;
  /** Days from today (0 = today). */
  inDays: number;
  source: DateSource;
  /** The date the app would use without the owner's change, when the owner changed it. */
  originalDate?: ISODate;
  /** The built-in list's date, when the online calendar or the owner gives a different one. */
  builtinDate?: ISODate;
}

export const festivalId = (family: string, year: number | string, slot = 1) => `${family}-${year}${slot > 1 ? `-${slot}` : ''}`;
const parseId = (id: string): { family: FamilyId; year: number; slot: number } | null => {
  const m = /^([a-z]+)-(\d{4})(?:-(\d))?$/.exec(id);
  if (!m || !(m[1]! in F)) return null;
  return { family: m[1] as FamilyId, year: Number(m[2]), slot: Number(m[3] ?? 1) };
};

/** Every festival and slot the app knows, in calendar order, for the dates list. */
export const ALL_FESTIVALS: { family: FamilyId; slot: number; label: string }[] = (() => {
  const order: FamilyId[] = ['newyear', 'lohri', 'sankranti', 'republic', 'basant', 'shivratri', 'womensday', 'eid', 'holi', 'navratri', 'gangaur', 'baisakhi', 'ramnavami', 'mahavir', 'yoga', 'teej', 'independence', 'rakhi', 'janmashtami', 'sportsday', 'ganesh', 'dussehra', 'karvachauth', 'dhanteras', 'diwali', 'bhaidooj', 'chhath', 'gurpurab', 'christmas'];
  const out: { family: FamilyId; slot: number; label: string }[] = [];
  for (const family of order) {
    const slots = SLOTS[family];
    if (!slots) out.push({ family, slot: 1, label: F[family]!.name });
    else for (const n of [1, 2]) out.push({ family, slot: n, label: slots[n]!.label });
  }
  return out;
})();

function make(family: FamilyId, slot: number, date: ISODate, source: DateSource, day: ISODate): Festival {
  const f = F[family]!;
  const extra = SLOTS[family]?.[slot];
  const { label, ...named } = extra ?? { label: f.name };
  return { ...f, ...named, id: festivalId(family, date.slice(0, 4), slot), family, slot, label, date, source, inDays: daysBetween(day, date) };
}

/** All festivals of one year, with each date taken from the best place: the owner, the online calendar, the built-in list, or the fixed day. */
export function festivalsOfYear(d: DB, year: number, day = today()): Festival[] {
  const out = new Map<string, Festival>();
  const put = (family: FamilyId, slot: number, date: ISODate, source: DateSource) => {
    const id = festivalId(family, year, slot);
    const was = out.get(id);
    const next = make(family, slot, date, source, day);
    if (was?.source === 'builtin' && was.date !== date) next.builtinDate = was.date;
    else if (was?.builtinDate) next.builtinDate = was.builtinDate;
    if (source === 'owner' && was) next.originalDate = was.date;
    if (next.builtinDate === date) delete next.builtinDate;
    out.set(id, next);
  };
  for (const [family, mmdd] of Object.entries(EVERY_YEAR)) put(family as FamilyId, 1, `${year}-${mmdd}`, 'repeat');
  for (const [family, date, slot] of KNOWN) if (date.startsWith(`${year}-`)) put(family, slot ?? 1, date, 'builtin');
  for (const o of d.festcal?.dates ?? []) if (o.date.startsWith(`${year}-`) && o.family in F) put(o.family as FamilyId, o.slot || 1, o.date, 'online');
  for (const [id, date] of Object.entries(d.settings.festivalDates ?? {})) {
    const p = parseId(id);
    if (p && p.year === year && /^\d{4}-\d{2}-\d{2}$/.test(date) && date.startsWith(`${year}-`)) put(p.family, p.slot, date, 'owner');
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
}

/** The first full year in the built-in list (2026 only has its last festivals). */
const FIRST_FULL_YEAR = 2027;

/** Festivals and slots with no date in a year (only possible after the built-in list ends, without the online calendar). */
export function missingDates(d: DB, year: number): { family: FamilyId; slot: number; label: string; id: string }[] {
  if (year < FIRST_FULL_YEAR) return [];
  const have = new Set(festivalsOfYear(d, year).map((f) => f.id));
  return ALL_FESTIVALS.map((x) => ({ ...x, id: festivalId(x.family, year, x.slot) })).filter((x) => !have.has(x.id));
}

function festivalList(d: DB, day: ISODate): Festival[] {
  const y = Number(day.slice(0, 4));
  return [y - 1, y, y + 1].flatMap((year) => festivalsOfYear(d, year, day));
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
    en: '{greeting}, {name}!\n\n{wish}\n\nThank you for being part of the {gym} family. Your hard work inspires us every day. Wishing you and your family a wonderful {festival}.{offer}\n\nWith warm wishes,\nTeam {gym}',
    hi: '{greeting}, {name} जी!\n\n{wish}\n\n{gym} परिवार का हिस्सा बनने के लिए दिल से धन्यवाद। आपकी मेहनत हमें हर दिन प्रेरित करती है। आपको और आपके परिवार को {festival} की ढेरों शुभकामनाएँ।{offer}\n\nसादर,\nटीम {gym}',
  },
  past: {
    en: "{greeting}, {name}!\n\n{wish}\n\nWe miss seeing you at {gym}. Whenever you're ready to start again, we'd love to welcome you back. Your spot is always here.{offer}\n\nWith warm wishes,\nTeam {gym}",
    hi: '{greeting}, {name} जी!\n\n{wish}\n\n{gym} में हमें आपकी कमी महसूस होती है। जब भी आप दोबारा शुरुआत करना चाहें, हम आपका स्वागत करने के लिए तैयार हैं। आपकी जगह हमेशा यहाँ है।{offer}\n\nशुभकामनाओं सहित,\nटीम {gym}',
  },
  leads: {
    en: '{greeting}, {name}!\n\n{wish}\n\nThis {festival}, start a new habit for a healthier you. Come and try {gym} with a ₹{fee} trial day. Just reply with a day that suits you.{offer}\n\nWith warm wishes,\nTeam {gym}\nCall or WhatsApp: {phone}',
    hi: '{greeting}, {name} जी!\n\n{wish}\n\nइस {festival} पर सेहत की एक नई आदत शुरू कीजिए। सिर्फ़ ₹{fee} में {gym} में एक दिन का ट्रायल लीजिए। बस कोई भी दिन बताकर जवाब दीजिए।{offer}\n\nशुभकामनाओं सहित,\nटीम {gym}\nकॉल या WhatsApp: {phone}',
  },
  everyone: {
    en: '{greeting}!\n\n{wish}\n\nFrom all of us at {gym}, near Bhagat Singh Circle, Pilani.{offer}\n\nTry a day with us for ₹{fee}. Call or WhatsApp: {phone}',
    hi: '{greeting}!\n\n{wish}\n\nभगत सिंह सर्किल, पिलानी के पास {gym} की पूरी टीम की ओर से।{offer}\n\n₹{fee} में एक दिन का ट्रायल। कॉल या WhatsApp: {phone}',
  },
};

/** Where the owner's own wording or offer for a festival is kept in settings. */
export const messageKey = (f: Festival, audience: Audience, lang: Lang) => `${f.family}:${audience}:${lang}`;
export const offerKey = (f: Festival) => `${f.id}:offer`;

export function templateFor(d: DB, f: Festival, audience: Audience, lang: Lang): string {
  return d.settings.festivalMessages?.[messageKey(f, audience, lang)] ?? T[audience][lang];
}

export const defaultTemplate = (audience: Audience, lang: Lang) => T[audience][lang];

/**
 * The message with everything filled in except, when `name` is left out, the person's name.
 * With `cardUrl`, a line with the greeting card's link goes at the end (or where the wording has {card}):
 * WhatsApp then shows the card as a picture above the message.
 */
export function festivalMessage(
  d: DB,
  f: Festival,
  audience: Audience,
  lang: Lang,
  opts: { name?: string; template?: string; offer?: string; cardUrl?: string } = {},
): string {
  const year = f.family === 'newyear' ? f.date.slice(0, 4) : '';
  const fillYear = (s: string) => s.replace('{year}', year);
  const offer = (opts.offer ?? d.settings.festivalMessages?.[offerKey(f)] ?? '').trim();
  const festival = lang === 'hi' ? f.nameHi : f.name;
  const cardLine = opts.cardUrl ? (lang === 'hi' ? `आपका ${festival} कार्ड: ${opts.cardUrl}` : `Your ${festival} card: ${opts.cardUrl}`) : '';
  let template = opts.template ?? templateFor(d, f, audience, lang);
  if (cardLine && !template.includes('{card}')) template = `${template.trimEnd()}\n\n{card}`;
  return fillTemplate(template, {
    // Older saved wordings may still have {emoji}: it now fills with nothing.
    emoji: '\u0000',
    greeting: lang === 'hi' ? f.greetingHi : f.greeting,
    festival,
    wish: fillYear(lang === 'hi' ? f.wishHi : f.wish),
    gym: d.settings.gymName,
    fee: d.settings.trialFee,
    phone: d.settings.phone,
    offer: offer ? `\n\n${lang === 'hi' ? 'त्योहार का ऑफ़र' : 'Festive offer'}: ${offer}` : '\u0000',
    name: opts.name,
    card: cardLine || '\u0000',
  })
    .replace(/\u0000/g, '')
    .replace(/^[ \t]+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}
