# Pumping Iron Desk

The web app for the owner and staff of Pumping Iron Gym. It works on a phone, a desk tablet and a laptop. It will live at `/app/` on the gym website, on the same CloudFront.

**Status: live on AWS** at `/app/` (phone number + password sign-in, data in DynamoDB, photos in S3). The demo build (`npm run build:demo`) still runs on made-up sample data in one browser, for trying things out. The app can be installed on Android, iPhone and laptops (manifest + offline helper in `public/`).

## Who sees what

| Login | Sees |
| --- | --- |
| Owner | Everything: income, expenses, profit, reports, settings |
| Front desk | Members, check-in, payments and receipts, renewals, dues, enquiries, the day book |
| Trainer | Members (no money), check-in, personal-training sessions, enquiries, attendance |

## Screens (Phase 1)

- **Home:** today's check-ins, money collected, renewals due, calls to make, a banner when a festival is near, and this month's income, expenses and profit (owner only).
- **Bell (every page):** what needs attention today: plans ending in the next 5 days, money due from 5 days before the date it was promised (or any time, if no date), call-backs, and the next festival. The number also shows on the app icon where the phone supports it.
- **Members:** search by name, phone or member number. Filters: active, ends soon, expired, paused, owes money, and morning or evening batch.
- **Member page:**
  - photo, days left and status, plus Check in, Call and WhatsApp;
  - **Edit** (top right) to change their details; the owner also gets a bin to **delete** the member for good (see below);
  - Renew, Pause (moves the end date later) and personal training (mark each session);
  - plans and payments, visits, details and health, notes.
- **Add member:** two steps. 1, details: photo, contact details, emergency contact, last 4 digits of the ID proof, health questions, and a consent tick box. 2, plan and payment: plans from monthly to yearly, discount, the amount paid now (Full, Half or Pay later), with Plan price, Paid now and Still due side by side, and an optional date to pay the rest by.
- **Receipts:** numbered receipts. On AWS the WhatsApp button opens the member's chat with a link to the receipt PDF (saved on the website under a random name); Share as PDF sends the file itself.
- **Renewals:** plans ending within 5 days, and plans that ended in the last 30 days. The WhatsApp reminder changes with the timing: 5 days before, 3 days before, the last day, or after it ends. It records who sent it.
- **Dues:** everyone who owes money, late ones first with the promised date, with a reminder and a Take payment button.
- **Festival greetings:** ready messages in English or Hindi for members (a thank-you), past members (a gentle invite back) and enquiries (a festive trial-day invite), an optional festive offer, and a greeting card image for the WhatsApp status or groups.
  - **Send to all:** one person at a time, each with their own name; tap Send, press Send in WhatsApp, come back for the next. Skip, undo, carry on later, and a suggested break every 50 (WhatsApp can limit numbers that send very fast). **Again** sends to one person once more; **Start again** clears the ticks.
  - Messages carry no emoji, and WhatsApp opens through its own send address (api.whatsapp.com/send): wa.me links turn emoji into "?" boxes on many phones.
  - **The gym's greeting cards:** festivals with a designed card (list in `src/data/cards.ts`, pictures in the website's `src/assets/greetings/`) end each message with the card's link, `/g/<card>/` on the website. WhatsApp shows the card's square picture above the words (wait a moment for it before pressing Send). WhatsApp can't attach a photo to a chat opened from a link, so this is how the card goes with each personal message. **Share card as a photo** sends the card itself to the status, a group or a broadcast list (on iPhone the words are copied to paste under it). When a festival has two cards (New Year 2027) the owner picks one. Festivals with no card get the card the app draws itself.
- **Festival dates:** fixed-date festivals repeat every year by themselves; moving ones are built in to 2030 (2026–27 from the Government of India lists, 2028–30 from published Indian calendars); the **online calendar** (Calendarific, looked up by the server) fills and corrects them every two weeks when its key is set; the owner can change any date or add a missing one. Best first: the owner's change, the online calendar, the built-in list, the fixed day. The bell asks the owner in October for next year's dates if many are missing.
- **Enquiries:** website, walk-in and phone enquiries; call-back dates; the trial day with its ₹75 fee; and turning an enquiry into a member.
- **Check-in:** a keypad for the last 4 digits of the member's phone, showing their photo and plan status. Staff mark themselves present here too.
- **Attendance:** today's visitors, members who haven't come in for 10+ days, busy hours, and staff days present.
- **Money:**
  - the day book: cash, UPI and card collected, and the cash that should be in the drawer;
  - expenses (owner only);
  - reports (owner only): Day, Week, Month, Year and All time, each with the total, the change against the same stretch of the period before, a chart, a monthly target with the pace needed, members on a plan over 12 months, and the month-by-month table.
- **Settings (owner):** gym details, UPI ID, plans and prices, discounts, staff logins, the wording of every WhatsApp message, importing members from Excel, payments kept from deleted members (remove them if wanted), and resetting the demo.
- **Deleting a member (owner):** the bin, then "Are you sure?" Yes or No. It removes their details, photo, health answers, notes, plans, training, visits, greeting ticks, linked enquiries and receipt PDFs, from every phone. Their payments stay for the accounts as "Deleted member" (no name, number or note); the message after deleting offers **Remove payments too**, and Settings → Import and data can remove them later. People who just left don't need deleting: they stay as past members.
- **Change my password (everyone):** in the menu under the person's name. Current password, new one twice, and (on by default) sign this login out on every other phone and computer: they stop within the hour, and this phone stays signed in. The passwords go only to Cognito.

WhatsApp buttons open WhatsApp with the message typed in; staff press Send. Nothing is sent automatically. Sample members have no real number attached, so WhatsApp asks which chat to use.

## Run it

```bash
cd app
npm install
npm run dev          # http://localhost:5173 while you edit
npm run build:demo   # demo/index.html: one file with everything inside, opens by double-clicking
npm run build        # ../dist/app for the website (run after the site build); only once AWS is connected
```

## Inside

```
src/
  data/types.ts      members, plans, payments, enquiries, check-ins, expenses
  data/actions.ts    everything staff can do (add member, start plan, take payment, check in, ...)
  data/derive.ts     status, days left, balances, renewals, dashboards, reports
  data/store.ts      loads and saves the data (IndexedDB in the demo)
  data/sample.ts     the made-up gym used by the demo
  screens/           one file per area
  ui/                menu, bottom bar, form fields, sheets, toasts, icons
  lib/               dates, rupees, WhatsApp links, receipt PDF, photo resizing, CSV import
```

## On AWS

Set up by hand in the AWS console (Mumbai region); every name and setting is in `infra/console-resources.md`.

1. **Cognito:** logins by phone number and password, in an owner, desk or trainer group.
2. **DynamoDB:** the gym's data, one table.
3. **S3:** member photos (private), and receipt PDFs under `r/` in the website bucket. The server can delete both when a member is deleted.
4. **Online festival calendar (optional):** a free Calendarific key in the Lambda setting `CALENDARIFIC_KEY`. The server asks about this year and next at most once every two weeks.
5. **Lambda** (`api/`) behind **API Gateway** with a login check.
6. **CloudFront:** serves the website and `/app/`; the security headers allow the API, Cognito and the photos bucket.

Build with `npm run build` at the project root (website and app together into `dist/`).
