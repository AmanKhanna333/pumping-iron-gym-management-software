import type { ISODate } from '../lib/dates';

export type Role = 'owner' | 'desk' | 'trainer';
export type PayMode = 'cash' | 'upi' | 'card';
export type Batch = 'morning' | 'evening' | 'any';

export interface Staff {
  id: string;
  name: string;
  phone: string;
  role: Role;
  active: boolean;
}

export interface Plan {
  id: string;
  name: string;
  months: number;
  price: number;
  active: boolean;
}

export interface Discount {
  id: string;
  name: string;
  percent: number;
  active: boolean;
}

export type TemplateKey =
  | 'remind7'
  | 'remind3'
  | 'remindToday'
  | 'remindAfter'
  | 'dues'
  | 'receipt'
  | 'welcome'
  | 'missYou'
  | 'enquiry'
  | 'trial';

export interface Settings {
  gymName: string;
  phone: string;
  address: string;
  upiId: string;
  receiptPrefix: string;
  nextReceipt: number;
  nextMemberNo: number;
  trialFee: number;
  inactiveDays: number;
  templates: Record<TemplateKey, string>;
  /** Collection goal for each month (owner's choice); shows as a progress bar in Reports. */
  monthlyTarget?: number;
  /** Owner's corrections to festival dates (festival id → date), when a date in the app's calendar is off. */
  festivalDates?: Record<string, ISODate>;
  /** Owner's own festival messages (festival id + audience → text), replacing the ready-made ones. */
  festivalMessages?: Record<string, string>;
  /** Owner's choice of greeting card when a festival has more than one (festival id → card slug, see data/cards.ts). */
  festivalCards?: Record<string, string>;
}

export interface Note {
  id: string;
  at: string; // ISO date-time
  by: string; // staff name
  text: string;
}

export interface Health {
  injuries?: string;
  bp?: boolean;
  diabetes?: boolean;
  heart?: boolean;
  other?: string;
  doctorNote?: boolean;
}

export interface Member {
  id: string;
  no: number;
  name: string;
  phone: string;
  gender?: 'male' | 'female' | 'other';
  dob?: ISODate;
  address?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  idType?: string;
  idNumber?: string;
  goal?: string;
  batch: Batch;
  photo?: string; // what the screen shows: a small JPEG data URL in the demo, a short-lived S3 link on AWS
  photoKey?: string; // the photo's file in the S3 bucket (AWS only)
  health: Health;
  consentAt?: string;
  notes: Note[];
  joinedOn: ISODate;
  createdBy: string;
  /** The member's own key in the old software (Gym Book), to tell members with the same name apart. */
  oldKey?: string;
  sample?: boolean;
}

export interface Pause {
  from: ISODate;
  to: ISODate;
  reason: string;
  by: string;
}

export interface MembershipDiscount {
  label: string;
  percent?: number;
  amount: number;
  reason?: string;
  by: string;
}

export interface Membership {
  id: string;
  memberId: string;
  planId: string;
  planName: string;
  months: number;
  listPrice: number;
  discount?: MembershipDiscount;
  price: number; // what the member owes for this plan
  start: ISODate;
  end: ISODate; // moves later when the membership is paused
  pauses: Pause[];
  /** When the member promised to pay what's left, if they paid part of the price. */
  dueBy?: ISODate;
  /** A comment on the plan, shown in the plan list. */
  note?: string;
  createdAt: string;
  createdBy: string;
}

export interface PtPackage {
  id: string;
  memberId: string;
  sessions: number;
  used: ISODate[];
  price: number;
  start: ISODate;
  createdAt: string;
  createdBy: string;
}

export interface PaymentFor {
  kind: 'plan' | 'pt' | 'trial' | 'other';
  refId?: string;
  label: string;
}

export interface Payment {
  id: string;
  receiptNo: string;
  memberId?: string;
  enquiryId?: string;
  payerName: string;
  payerPhone?: string;
  for: PaymentFor;
  amount: number;
  mode: PayMode;
  at: string;
  date: ISODate;
  by: string;
  note?: string;
  /** Link to this receipt's PDF on the website, made the first time it is sent on WhatsApp (AWS only). */
  receiptUrl?: string;
  /** The member was deleted: the payment is kept for the accounts, without their name or number. */
  deletedMember?: boolean;
}

export type EnquiryStatus = 'new' | 'called' | 'trial' | 'joined' | 'lost';
export type EnquirySource = 'website' | 'walk-in' | 'phone';

export interface Enquiry {
  id: string;
  name: string;
  phone: string;
  goal?: string;
  preferredTime?: string;
  source: EnquirySource;
  status: EnquiryStatus;
  nextCall?: ISODate;
  trialDate?: ISODate;
  trialPaid?: boolean;
  log: Note[];
  createdAt: string;
  memberId?: string;
  sample?: boolean;
}

export interface CheckIn {
  id: string;
  personId: string;
  kind: 'member' | 'staff';
  at: string;
  date: ISODate;
}

export interface Expense {
  id: string;
  date: ISODate;
  category: string;
  amount: number;
  mode: PayMode;
  note?: string;
  by: string;
}

export interface ReminderSent {
  memberId: string; // a member, or an enquiry for festival greetings
  end: ISODate; // which membership end the reminder was about (for festival greetings: the festival's date)
  stage: TemplateKey | `fest:${string}`; // `fest:<festival id>:<audience>` for festival greetings
  at: string;
  by: string;
}

export interface DB {
  version: 1;
  sample: boolean;
  settings: Settings;
  staff: Staff[];
  plans: Plan[];
  discounts: Discount[];
  members: Member[];
  memberships: Membership[];
  pt: PtPackage[];
  payments: Payment[];
  enquiries: Enquiry[];
  checkins: CheckIn[];
  expenses: Expense[];
  reminders: ReminderSent[];
  /** Festival dates from the online calendar, looked up by the server (AWS only; read-only on phones). */
  festcal?: OnlineCalendar;
}

export interface OnlineCalendar {
  /** 'off': no key set up on the server yet. */
  status: 'on' | 'off';
  /** When the server last asked the calendar (ISO date-time). */
  checkedAt?: string;
  /** Years the calendar answered for. */
  years?: number[];
  dates: { family: string; slot: number; date: ISODate; name: string }[];
  /** Why the last check failed, if it did (the dates from before are kept). */
  error?: string;
}
