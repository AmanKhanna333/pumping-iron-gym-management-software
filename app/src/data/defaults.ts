import type { Settings, TemplateKey } from './types';

export const EXPENSE_CATEGORIES = [
  'Rent',
  'Electricity',
  'Salaries',
  'Repairs',
  'Equipment',
  'Cleaning',
  'Supplements stock',
  'Marketing',
  'Other',
];

export const DEFAULT_TEMPLATES: Record<TemplateKey, string> = {
  remind7:
    'Hi {name}, your {plan} membership at {gym} ends on {end}. Renew before then to keep training without a break. Reply here or visit the desk.',
  remind3: 'Hi {name}, only 3 days left on your membership at {gym} (ends {end}). You can renew at the desk by cash or UPI.',
  remindToday: 'Hi {name}, your membership at {gym} ends today. Renew today to keep training without a break.',
  remindAfter: 'Hi {name}, we miss you at {gym}! Your membership ended on {end}. Come back this week and renew at the desk.',
  dues: 'Hi {name}, a balance of ₹{amount} is pending for your {plan} at {gym}. You can pay at the desk by cash or UPI. Thank you!',
  receipt:
    '{gym}\nReceipt {receipt} · {date}\n{name}\n{item}\nPaid: ₹{amount} by {mode}\nBalance: ₹{balance}\nThank you!',
  welcome:
    'Welcome to {gym}, {name}! Your {plan} plan runs from {start} to {end}. Timings: Mon–Sat 5–11 AM and 4–9:30 PM, Sun 7–11 AM.',
  missYou: "Hi {name}, we haven't seen you at {gym} for {days} days. All well? Your plan runs till {end}. See you soon!",
  enquiry: 'Hi {name}, thanks for asking about {gym}. Would you like to try a full day for ₹{fee}? Reply with a day that suits you.',
  trial: 'Hi {name}, your trial day at {gym} is booked for {date}. Bring sports shoes and a towel. See you!',
};

export const TEMPLATE_LABELS: Record<TemplateKey, string> = {
  remind7: 'Renewal: 5 days before',
  remind3: 'Renewal: 3 days before',
  remindToday: 'Renewal: on the last day',
  remindAfter: 'Renewal: after it ends',
  dues: 'Balance due',
  receipt: 'Receipt',
  welcome: 'Welcome a new member',
  missYou: "Haven't come in a while",
  enquiry: 'Reply to an enquiry',
  trial: 'Trial day booked',
};

export const defaultSettings = (): Settings => ({
  gymName: 'Pumping Iron Gym',
  phone: '8003679008',
  address: 'Near Bhagat Singh Circle, Pilani',
  upiId: '',
  receiptPrefix: 'PIG-',
  nextReceipt: 1,
  nextMemberNo: 1,
  trialFee: 75,
  inactiveDays: 10,
  templates: { ...DEFAULT_TEMPLATES },
});

export const MODE_LABEL: Record<'cash' | 'upi' | 'card', string> = { cash: 'Cash', upi: 'UPI', card: 'Card' };

/** Starting plans and discounts for a new gym (the website's prices). The owner edits them in Settings. */
export const DEFAULT_PLANS = [
  { id: 'pl-1', name: 'Monthly', months: 1, price: 1200, active: true },
  { id: 'pl-3', name: 'Quarterly', months: 3, price: 2800, active: true },
  { id: 'pl-6', name: 'Half-yearly', months: 6, price: 5000, active: true },
  { id: 'pl-12', name: 'Yearly', months: 12, price: 9000, active: true },
];
export const DEFAULT_DISCOUNTS = [
  { id: 'ds-student', name: 'Student', percent: 10, active: true },
  { id: 'ds-couple', name: 'Couple', percent: 15, active: true },
];
