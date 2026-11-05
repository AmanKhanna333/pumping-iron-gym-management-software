# Pumping Iron Gym website

The website for Pumping Iron Gym, near Bhagat Singh Circle, in the "Iron Black" design. Seven pages in English and the same seven in Hindi:

| Page | English | Hindi | What's on it |
| --- | --- | --- | --- |
| Home | `/` | `/hi/` | Hero, why us, the three floors, prices at a glance, the coach, reviews, timings and address |
| Plans | `/plans/` | `/hi/plans/` | All four plans, personal training, how to pay (UPI QR) |
| The Gym | `/gym/` | `/hi/gym/` | The three floors, facilities, gallery |
| Training | `/training/` | `/hi/training/` | Programmes by goal, personal training with diet plan |
| Coach | `/coach/` | `/hi/coach/` | Anil Singh: story, background, medals |
| Contact | `/contact/` | `/hi/contact/` | Call/WhatsApp, enquiry form, timings, first visit, map |
| FAQ | `/faq/` | `/hi/faq/` | 14 questions and answers |

Every page except Contact ends with a "Train a full day for ₹75" band, so no page is a dead end.

Built with [Astro](https://astro.build) as a static site: plain HTML, CSS and a few lines of JavaScript. No server or database is needed, so it can be hosted for free.

## Run it

You need **Node.js 22.12 or newer** (`node --version` to check).

```bash
npm install       # once
npm run dev       # live preview at http://localhost:4321 while you edit
npm run build     # makes the finished site in dist/
npm run preview   # preview the finished site from dist/
npm run preview:files   # makes preview/: open preview/index.html by double-clicking, no server needed
npm run preview:viewer  # makes preview/pumping-iron-gym-viewer.html: the whole site in ONE file, with Phone/Laptop and EN/हिंदी switches
```

The `preview/` folder (14 pages, English and Hindi in `preview/hi/`) is only for looking at the design, for example zipped and sent to the owner. All links, the quick menu and the language switch work from disk. The single viewer file is easiest to send by WhatsApp or open inside apps that can't open a zip. Upload `dist/` to the real host, not these.

## Desk app for the owner and staff

The `app/` folder holds the gym management web app (members, payments, renewals, check-in, enquiries, money). It is a working demo with sample data for now, and goes live at `/app/` once it's connected to AWS. See [`app/README.md`](app/README.md).

## Where to change things

| To change… | Edit this file |
| --- | --- |
| Prices, discounts, trial fee | `src/data/gym.ts` → `plans`, `discounts`, `trialDayFee` |
| Opening hours | `src/data/gym.ts` → `hours` (updates the table, hero, footer, Google data and the live "Open now" label) |
| Phone, address, map, Instagram, UPI | `src/data/gym.ts` |
| Offer banner | `src/data/gym.ts` → `offer` (set `enabled: true` and dates; it hides itself after the end date) |
| Any English wording | `src/i18n/en.ts` |
| Page titles, Google descriptions, page headings | `src/i18n/en.ts` / `hi.ts` → `pages` |
| Quick-menu words people can search for | `src/components/CommandMenu.astro` → `KW` |
| Which sections a page shows | `src/components/pages/*Page.astro` (and `Home.astro` for the home page) |
| Any Hindi wording | `src/i18n/hi.ts` (same keys as English) |
| Member testimonials | `src/data/testimonials.ts` |
| Photos | drop files into `src/assets/photos/` (names below) |
| Festival greeting cards | drop the picture into `src/assets/greetings/<card>.jpg` and add a line to `app/src/data/cards.ts` |
| Logo, UPI QR code | drop files into `src/assets/brand/` |
| Colours, fonts, type sizes | `src/styles/global.css` (the `:root` block at the top) |
| Textures, glass, gold, motion | `src/styles/effects.css` |

Words in `{curly braces}` inside the text files are filled in from `gym.ts`. Keep them as they are.

After any change: `npm run build` and upload `dist/` again (or push, if the host builds from Git).

## Getting around: the quick menu

The header and the phone dock open one **quick menu**, styled in soft neumorphic steel.

- **Phones (under 760px wide):** a dock sits at the bottom of the screen with **Menu**, **Call**, **WhatsApp** and **Directions**, always within thumb reach. Menu (or the grid button in the header) slides up a sheet listing all seven pages with a one-line hint each, plus quick actions. The keyboard stays down until the visitor taps the search box.
- **Tablets and small laptops (760–1279px):** a search bar in the header ("Search or jump to…") and the **Book trial** button.
- **Laptops (1280px and up):** the six page links show in the header, and the search bar shrinks to its icon and the `Ctrl K` shortcut (`⌘ K` on Mac).
- **Keyboard:** `Ctrl K`, `⌘ K` or `/` opens it; arrow keys move; Enter opens; Esc closes.
- **Search:** typing shows instant answers (fees, timings, women's safety, trial) above the matching pages and actions. It understands English, Hindi and Hinglish (`fees kitni`, `samay`, `फीस`, `दाम`, `ट्रेनर`). Add more words in `KW` in `CommandMenu.astro`.
- **Without JavaScript**, the Menu buttons jump to the page list in the footer.

## Photos

Put photos in `src/assets/photos/` with exactly these names. Use `.jpg`, `.png` or `.webp`. Any size is fine; the build resizes them and converts them to AVIF and WebP. Until a photo is added, a "Photo coming soon" placeholder shows in its place.

| File name | Where it shows | Best shape |
| --- | --- | --- |
| `hero` | Home page, top | Wide (4:3), strength floor |
| `floor-strength` | Home and The Gym → Lower ground | 4:3 |
| `floor-cardio` | Home and The Gym → First floor | 4:3 |
| `floor-terrace` | Home and The Gym → Terrace | 4:3 |
| `coach` | Home (coach teaser) and Coach page | Tall (4:5) |
| `gallery-1` … `gallery-6` | The Gym → Gallery (`gallery-1` is the large one) | 16:9 for the first, square for the rest |

Only use photos of members who gave written permission.

**Logo:** `src/assets/brand/logo.svg` (or `logo.png`). It replaces the text wordmark in the header.
**UPI QR:** `src/assets/brand/upi-qr.png`. It appears under "Pay your fees" on the Plans page with the owner's UPI ID, and the quick menu's "Pay fees" action jumps there.

## Before launch

Everything marked `TODO` in `src/data/gym.ts`:

- [ ] Full street address and PIN code
- [ ] Confirm the town is **Pilani** (it appears in the Google title and description)
- [ ] Google Maps listing link (`links.googleMaps`) and the embed link (`links.mapEmbed`: Google Maps → Share → Embed a map → copy only the `src="…"` value)
- [ ] Map position (`address.lat`, `address.lng`)
- [ ] Google reviews link and "Ask for reviews" link
- [ ] Instagram link
- [ ] Owner's UPI ID, plus `upi-qr.png`
- [ ] Photos and logo
- [ ] 3–5 testimonials with permission
- [ ] Gym Gmail address (needed for Google Search Console)

And confirm two wordings with the owner:

- [ ] "Free for people with disabilities" (`src/i18n/en.ts` and `hi.ts`, programmes): is all training free, or only the membership?
- [ ] Do the student and couple discounts apply to every plan, including yearly?

## Put it online

The site is hosted on **AWS** (S3 + CloudFront, Mumbai region), and goes live automatically from GitHub. The step-by-step guide, the templates and the upload script are in [`infra/`](infra/README.md):

1. **Hosting.** One CloudFormation command in AWS CloudShell, then `bash infra/deploy-site.sh dist`.
2. **GitHub.** Push this project to a private repository.
3. **Auto-deploy.** Connect GitHub to AWS with a short-lived login, so no stored keys. Every push to `main` then goes live.
4. **Domain.** Route 53 and a free HTTPS certificate.

With the AWS CLI on your own computer, `npm run deploy` builds and uploads in one go.

Keep the domain in the **owner's name**, and write the logins on a handover sheet for him.

## After launch

1. **Google Search Console:** add `pumpingirongym.com`, then submit `https://pumpingirongym.com/sitemap-index.xml` (it lists all 14 pages).
2. **Google Business Profile:** set the website to `https://pumpingirongym.com`.
3. **Check the WhatsApp preview:** send the link to yourself on WhatsApp. It should show the black-and-yellow card.
4. **Visit counts (optional):** create a free code at [goatcounter.com](https://www.goatcounter.com) and put it in `analytics.goatcounterCode`. Clicks on WhatsApp, call and directions buttons are counted separately.
5. **QR poster:** make a QR code for `https://pumpingirongym.com` for the reception desk, receipts and pamphlets.

## What's inside

```
src/
  data/gym.ts            every fact: prices, hours, contact, links, offer
  data/testimonials.ts   member quotes
  i18n/en.ts, hi.ts      all the words, English and Hindi
  components/pages/      one file per inner page: which sections it shows
  components/Home.astro  the home page
  components/sections/   one file per section (used by the pages)
  components/            header, footer, quick menu, phone dock, page header,
                         "try it first" band, offer banner, icons, photo, SEO tags
  layouts/Layout.astro   page shell
  scripts/site.ts        quick menu, "Open now", offer expiry, enquiry form, language memory
  styles/global.css      colours, fonts, buttons
  assets/photos/         gym photos (you add these)
  assets/greetings/      the gym's festival greeting cards (pages at /g/<card>/)
  assets/brand/          logo and UPI QR (you add these)
  pages/                 the 7 English pages, pages/hi/ the 7 Hindi pages, and the 404 page
public/                  favicon, link-preview images, robots.txt, hosting headers
tools/make-images.py     regenerates the link-preview images (only if their text changes)
tools/make-preview.mjs   makes the double-click preview folder
tools/make-viewer.mjs    makes the one-file viewer
infra/                   AWS hosting templates, upload script and step-by-step guide
.github/workflows/       builds and deploys on every push to main
```

## Built in

- Seven pages in English and Hindi from the same content, each linked to its twin for Google (`hreflang`); the language switch keeps you on the same page, and a visitor who chose Hindi lands on Hindi pages next time
- Quick menu with search in English, Hindi and Hinglish; phone dock with Menu, Call, WhatsApp, Directions
- Smooth fade between pages in browsers that support it
- Every button opens WhatsApp with a ready-made message (trial, each plan, personal training, general)
- Enquiry form that writes a WhatsApp message; nothing is stored on the site
- Live "Open now / Closed now" label in India time
- Offer banner that switches itself off after its end date
- Google data for a gym (`ExerciseGym`: hours, address, phone) and for the FAQ
- WhatsApp/Facebook link-preview images in both languages
- Self-hosted fonts (Oswald, Mukta with Devanagari), automatic photo optimisation, lazy-loaded map
- Phone-first layout, keyboard and screen-reader friendly; all 14 pages checked with axe at phone and laptop widths, with no sideways scrolling from 320px to 1440px

## The industrial look

All of it is CSS, with no image downloads, so it stays fast on low-cost phones.

- **Materials:** fine grain over the page, a blueprint grid behind dark sections, riveted steel cards (`.steel`), painted plates on light sections (`.plate`), hazard tape (`.hazard`, the eyebrow labels, the footer edge, the caution-tape band under the hero).
- **Glass:** the header and the labels sitting on photos (`.glass`).
- **Neumorphism:** the quick menu, the header search bar and the phone dock are soft extruded steel (`--raised`, `--pressed` in `global.css`).
- **Gold:** gradient filled buttons with a sliding sheen, gold-outlined buttons with gradient text, gold gradient headings and prices (`.gold-text`).
- **Motion:** cards lift on hover (`.lift`), sections and card grids rise in as you scroll (`.reveal`, `.stagger`), photos drift slower than the page (parallax), a gold scroll-progress bar under the header, the big "IRON" word drifts, the caution tape slides, and the main buttons are magnetic (`data-magnetic`).
- **Type:** one fluid scale (`--step--1` to `--step-5`) that grows smoothly from phone to desktop, with balanced headings.

Scroll effects use the browser's built-in scroll timelines (Chrome, Edge, Samsung Internet, recent Safari). Other browsers simply show everything without the motion. Anyone who has turned on "reduce motion" on their phone or computer gets no motion at all.

To tone it down, delete classes from the markup, or lower `opacity` on `body::after` in `effects.css` for less grain.
