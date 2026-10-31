# Pumping Iron Desk

The web app for the owner and staff of Pumping Iron Gym. It works on a phone, a desk tablet and a laptop. It will live at `/app/` on the gym website, on the same CloudFront.

**Status: Phase 1 demo.** Every screen works with made-up sample data, saved only in the browser that opens it. Real logins and shared data come when we connect it to AWS (see "Next: AWS" below). Until then, don't put `/app/` on the live site, so nobody types real member data into one browser.

## Who sees what

| Login | Sees |
| --- | --- |
| Owner | Everything: income, expenses, profit, reports, settings |
| Front desk | Members, check-in, payments and receipts, renewals, dues, enquiries, the day book |
| Trainer | Members (no money), check-in, personal-training sessions, enquiries, attendance |

## Screens (Phase 1)

- **Home:** today's check-ins, money collected, renewals due, calls to make, and this month's income, expenses and profit (owner only).
- **Members:** search by name, phone or member number. Filters: active, ends soon, expired, paused, owes money, and morning or evening batch.
- **Member page:**
  - photo, days left and status, plus Check in, Call and WhatsApp;
  - Renew, Pause (moves the end date later) and personal training (mark each session);
  - plans and payments, visits, details and health, notes.
- **Add member:** photo, contact details, emergency contact, last 4 digits of the ID proof, health questions, and a consent tick box. Then choose the plan and discount, and take the payment.
- **Receipts:** numbered receipts, sent on WhatsApp as text or shared as a PDF.
- **Renewals:** plans ending within 7 days, and plans that ended in the last 30 days. The WhatsApp reminder changes with the timing: 7 days before, 3 days before, the last day, or after it ends. It records who sent it.
- **Dues:** everyone who owes money, with a reminder and a Take payment button.
- **Enquiries:** website, walk-in and phone enquiries; call-back dates; the trial day with its ₹75 fee; and turning an enquiry into a member.
- **Check-in:** a keypad for the last 4 digits of the member's phone, showing their photo and plan status. Staff mark themselves present here too.
- **Attendance:** today's visitors, members who haven't come in for 10+ days, busy hours, and staff days present.
- **Money:**
  - the day book: cash, UPI and card collected, and the cash that should be in the drawer;
  - expenses (owner only);
  - reports for the last 6 months (owner only).
- **Settings (owner):** gym details, UPI ID, plans and prices, discounts, staff logins, the wording of every WhatsApp message, importing members from Excel, and resetting the demo.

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

## Next: AWS

These are set up by hand in the AWS console, one at a time, in the Mumbai region:

1. **Cognito:** logins by phone number and password, with an owner, desk or trainer group.
2. **DynamoDB:** the gym's data.
3. **S3:** member photos.
4. **Lambda and API Gateway:** the app's actions behind a login check.
5. **EventBridge Scheduler:** updates the renewal and dues lists each morning.

Then `src/data/store.ts` switches from the browser to the API, and `/app/` goes live on the website behind a **Staff login** link.
