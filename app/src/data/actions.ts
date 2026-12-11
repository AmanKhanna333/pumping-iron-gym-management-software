/** Everything staff can do. Each action changes the data in one step. */
import { commit, byName } from './store';
import type {
  Batch,
  CheckIn,
  DB,
  Discount,
  Enquiry,
  EnquirySource,
  EnquiryStatus,
  Expense,
  Health,
  Member,
  Membership,
  MembershipDiscount,
  Note,
  PayMode,
  Payment,
  PaymentFor,
  Plan,
  PtPackage,
  ReminderSent,
  Settings,
  Staff,
} from './types';
import { addDays, daysBetween, nowISO, planEnd, today, type ISODate } from '../lib/dates';
import { cleanPhone, uid } from '../lib/format';

export interface MemberInput {
  name: string;
  phone: string;
  gender?: Member['gender'];
  dob?: ISODate;
  address?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  idType?: string;
  idNumber?: string;
  goal?: string;
  batch: Batch;
  photo?: string;
  health: Health;
  consent: boolean;
}

const clean = (m: MemberInput) => ({
  ...m,
  name: m.name.trim().replace(/\s+/g, ' '),
  phone: cleanPhone(m.phone),
  emergencyPhone: m.emergencyPhone ? cleanPhone(m.emergencyPhone) : undefined,
});

export function addMember(input: MemberInput, joinedOn = today()): Member {
  return commit((d) => {
    const { consent, ...rest } = clean(input);
    const m: Member = {
      ...rest,
      id: uid(),
      no: d.settings.nextMemberNo++,
      consentAt: consent ? nowISO() : undefined,
      notes: [],
      joinedOn,
      createdBy: byName(),
    };
    d.members.push(m);
    return m;
  });
}

export function updateMember(id: string, input: MemberInput, joinedOn?: string) {
  commit((d) => {
    const m = d.members.find((x) => x.id === id);
    if (!m) return;
    const { consent, ...rest } = clean(input);
    // A new photo (taken on this phone) or a removed one replaces the one stored on AWS.
    // An unchanged photo is a link from the server; keep the newest link rather than the form's copy.
    const newPhoto = !rest.photo || rest.photo.startsWith('data:');
    if (newPhoto) delete m.photoKey;
    else rest.photo = m.photo;
    Object.assign(m, rest);
    if (joinedOn) m.joinedOn = joinedOn;
    if (!rest.photo) delete m.photo;
    if (consent && !m.consentAt) m.consentAt = nowISO();
    if (!consent) m.consentAt = undefined;
  });
}

export function addNote(memberId: string, text: string) {
  commit((d) => {
    d.members.find((x) => x.id === memberId)?.notes.unshift({ id: uid(), at: nowISO(), by: byName(), text: text.trim() });
  });
}

export function deleteNote(memberId: string, noteId: string) {
  commit((d) => {
    const m = d.members.find((x) => x.id === memberId);
    if (m) m.notes = m.notes.filter((n) => n.id !== noteId);
  });
}

/* ---------- Deleting a member ---------- */

/** What a deleted member's kept payments show instead of their name (the server uses the same words). */
export const DELETED_NAME = 'Deleted member';

/**
 * Takes a member and everything about them out of the data: details, plans, training packages, check-ins,
 * greeting ticks and enquiries linked to them. Payments stay as "Deleted member" (no name, number or note)
 * unless `removePayments`.
 */
export function withoutMember(d: DB, memberId: string, removePayments: boolean): DB {
  d.members = d.members.filter((m) => m.id !== memberId);
  d.memberships = d.memberships.filter((x) => x.memberId !== memberId);
  d.pt = d.pt.filter((x) => x.memberId !== memberId);
  d.checkins = d.checkins.filter((x) => !(x.personId === memberId && x.kind === 'member'));
  d.reminders = d.reminders.filter((x) => x.memberId !== memberId);
  d.enquiries = d.enquiries.filter((x) => x.memberId !== memberId);
  d.payments = removePayments
    ? d.payments.filter((p) => p.memberId !== memberId)
    : d.payments.map((p) => {
        if (p.memberId !== memberId) return p;
        const { payerPhone: _ph, note: _n, receiptUrl: _u, ...rest } = p;
        return { ...rest, payerName: DELETED_NAME, deletedMember: true };
      });
  return d;
}

/** Demo (and tests): delete on this device. On AWS, `deleteMemberCloud` asks the server, which also removes the files. */
export function deleteMemberHere(memberId: string, removePayments: boolean) {
  commit((d) => {
    withoutMember(d, memberId, removePayments);
  });
}

/** Remove the payments kept from deleted members: one member's, or all of them. */
export function removeDeletedPayments(memberId?: string): number {
  return commit((d) => {
    const before = d.payments.length;
    d.payments = d.payments.filter((p) => !(p.deletedMember && (!memberId || p.memberId === memberId)));
    return before - d.payments.length;
  });
}

export type DiscountChoice =
  | { kind: 'none' }
  | { kind: 'preset'; discountId: string }
  | { kind: 'custom'; amount: number; reason: string };

export function priceWithDiscount(d: DB, plan: Plan, choice: DiscountChoice): { price: number; discount?: MembershipDiscount } {
  if (choice.kind === 'preset') {
    const disc = d.discounts.find((x) => x.id === choice.discountId);
    if (!disc) return { price: plan.price };
    const amount = Math.round((plan.price * disc.percent) / 100);
    return {
      price: plan.price - amount,
      discount: { label: `${disc.name} ${disc.percent}%`, percent: disc.percent, amount, by: byName() },
    };
  }
  if (choice.kind === 'custom' && choice.amount > 0) {
    const amount = Math.min(plan.price, Math.round(choice.amount));
    return { price: plan.price - amount, discount: { label: 'Special discount', amount, reason: choice.reason.trim(), by: byName() } };
  }
  return { price: plan.price };
}

export function startMembership(args: { memberId: string; planId: string; start: ISODate; discount: DiscountChoice; dueBy?: ISODate }): Membership {
  return commit((d) => {
    const plan = d.plans.find((p) => p.id === args.planId)!;
    const { price, discount } = priceWithDiscount(d, plan, args.discount);
    const ms: Membership = {
      id: uid(),
      memberId: args.memberId,
      planId: plan.id,
      planName: plan.name,
      months: plan.months,
      listPrice: plan.price,
      discount,
      price,
      start: args.start,
      end: planEnd(args.start, plan.months),
      pauses: [],
      ...(args.dueBy ? { dueBy: args.dueBy } : {}),
      createdAt: nowISO(),
      createdBy: byName(),
    };
    d.memberships.push(ms);
    return ms;
  });
}

/** Pausing pushes the end date (and any later plan) back by the days paused. */
export function pauseMembership(membershipId: string, from: ISODate, to: ISODate, reason: string) {
  commit((d) => {
    const ms = d.memberships.find((x) => x.id === membershipId);
    if (!ms) return;
    const days = daysBetween(from, to) + 1;
    const oldEnd = ms.end;
    ms.pauses.push({ from, to, reason: reason.trim(), by: byName() });
    ms.end = addDays(ms.end, days);
    for (const later of d.memberships) {
      if (later.memberId === ms.memberId && later.id !== ms.id && later.start > oldEnd) {
        later.start = addDays(later.start, days);
        later.end = addDays(later.end, days);
      }
    }
  });
}

export function addPt(args: { memberId: string; sessions: number; price: number; start: ISODate }): PtPackage {
  return commit((d) => {
    const p: PtPackage = { id: uid(), ...args, used: [], createdAt: nowISO(), createdBy: byName() };
    d.pt.push(p);
    return p;
  });
}

export function usePtSession(ptId: string, undo = false) {
  commit((d) => {
    const p = d.pt.find((x) => x.id === ptId);
    if (!p) return;
    if (undo) p.used.pop();
    else if (p.used.length < p.sessions) p.used.push(today());
  });
}

export function recordPayment(args: {
  memberId?: string;
  enquiryId?: string;
  payerName: string;
  payerPhone?: string;
  for: PaymentFor;
  amount: number;
  mode: PayMode;
  date?: ISODate;
  note?: string;
}): Payment {
  return commit((d) => {
    const s = d.settings;
    const p: Payment = {
      id: uid(),
      receiptNo: `${s.receiptPrefix}${String(s.nextReceipt++).padStart(4, '0')}`,
      ...args,
      amount: Math.round(args.amount),
      at: nowISO(),
      date: args.date ?? today(),
      by: byName(),
    };
    d.payments.push(p);
    if (args.enquiryId && args.for.kind === 'trial') {
      const e = d.enquiries.find((x) => x.id === args.enquiryId);
      if (e) e.trialPaid = true;
    }
    return p;
  });
}

/* ---------- Enquiries ---------- */

export function addEnquiry(args: {
  name: string;
  phone: string;
  goal?: string;
  preferredTime?: string;
  source: EnquirySource;
  nextCall?: ISODate;
  note?: string;
}): Enquiry {
  return commit((d) => {
    const e: Enquiry = {
      id: uid(),
      name: args.name.trim(),
      phone: cleanPhone(args.phone),
      goal: args.goal,
      preferredTime: args.preferredTime,
      source: args.source,
      status: 'new',
      nextCall: args.nextCall,
      log: args.note?.trim() ? [{ id: uid(), at: nowISO(), by: byName(), text: args.note.trim() }] : [],
      createdAt: nowISO(),
    };
    d.enquiries.push(e);
    return e;
  });
}

export function updateEnquiry(id: string, patch: Partial<Pick<Enquiry, 'status' | 'nextCall' | 'trialDate' | 'memberId' | 'trialPaid'>>, note?: string) {
  commit((d) => {
    const e = d.enquiries.find((x) => x.id === id);
    if (!e) return;
    Object.assign(e, patch);
    if (note?.trim()) e.log.unshift({ id: uid(), at: nowISO(), by: byName(), text: note.trim() });
  });
}

export const ENQUIRY_STATUS_LABEL: Record<EnquiryStatus, string> = {
  new: 'New',
  called: 'Called',
  trial: 'Trial booked',
  joined: 'Joined',
  lost: 'Not joining',
};

/* ---------- Check-in ---------- */

/** Returns the earlier check-in if this person already checked in within the last 3 hours. */
export function checkIn(personId: string, kind: CheckIn['kind']): { done: CheckIn; already: boolean } {
  return commit((d) => {
    const recent = d.checkins
      .filter((c) => c.personId === personId && c.kind === kind)
      .find((c) => Date.now() - new Date(c.at).getTime() < 3 * 3600_000);
    if (recent) return { done: recent, already: true };
    const c: CheckIn = { id: uid(), personId, kind, at: nowISO(), date: today() };
    d.checkins.push(c);
    return { done: c, already: false };
  });
}

export function undoCheckIn(id: string) {
  commit((d) => {
    d.checkins = d.checkins.filter((c) => c.id !== id);
  });
}

/* ---------- Money ---------- */

export function addExpense(args: Omit<Expense, 'id' | 'by'>) {
  commit((d) => {
    d.expenses.push({ ...args, id: uid(), by: byName(), amount: Math.round(args.amount) });
  });
}

export function deleteExpense(id: string) {
  commit((d) => {
    d.expenses = d.expenses.filter((e) => e.id !== id);
  });
}

/* ---------- Reminders ---------- */

export function markReminder(memberId: string, end: ISODate, stage: ReminderSent['stage']): ReminderSent {
  return commit((d) => {
    const r: ReminderSent = { memberId, end, stage, at: nowISO(), by: byName() };
    d.reminders.push(r);
    return r;
  });
}

/** Take back one "sent" tick (when WhatsApp was opened but the message wasn't sent). */
export function unmarkReminder(r: Pick<ReminderSent, 'memberId' | 'stage' | 'at'>) {
  commit((d) => {
    d.reminders = d.reminders.filter((x) => !(x.memberId === r.memberId && x.stage === r.stage && x.at === r.at));
  });
}

/** Clear every "sent" tick of one festival greeting, to go through everyone again. */
export function clearReminders(stage: ReminderSent['stage']): number {
  return commit((d) => {
    const before = d.reminders.length;
    d.reminders = d.reminders.filter((x) => x.stage !== stage);
    return before - d.reminders.length;
  });
}

/* ---------- Settings ---------- */

export function saveSettings(patch: Partial<Settings>) {
  commit((d) => {
    Object.assign(d.settings, patch);
  });
}

export function savePlan(plan: Plan) {
  commit((d) => {
    const i = d.plans.findIndex((p) => p.id === plan.id);
    if (i >= 0) d.plans[i] = plan;
    else d.plans.push(plan);
  });
}

export function saveDiscount(disc: Discount) {
  commit((d) => {
    const i = d.discounts.findIndex((x) => x.id === disc.id);
    if (i >= 0) d.discounts[i] = disc;
    else d.discounts.push(disc);
  });
}

export function saveStaff(s: Staff) {
  commit((d) => {
    const i = d.staff.findIndex((x) => x.id === s.id);
    const clean = { ...s, phone: cleanPhone(s.phone), name: s.name.trim() };
    if (i >= 0) d.staff[i] = clean;
    else d.staff.push(clean);
  });
}

/* ---------- Import ---------- */

const oldIdNote = (id?: string): Note[] =>
  id && id !== '1' ? [{ id: uid(), at: nowISO(), by: byName(), text: `Number in the old software: ${id}` }] : [];

const priceFor = (r: ImportRow, listPrice: number) => (r.price && r.price > 0 ? r.price : listPrice);

const discountFor = (listPrice: number, price: number) =>
  price < listPrice ? { label: 'Old software price', amount: listPrice - price, by: byName() } : undefined;

export interface ImportRow {
  name: string;
  phone: string;
  planId?: string;
  start?: ISODate;
  /** The last day of the plan, when it differs from start + the plan's months (extra months given, a freeze). */
  end?: ISODate;
  paid?: number;
  /** The day the money was taken, when it differs from the plan's start day. */
  paidOn?: ISODate;
  /** What this member owes for the plan, when it is not the plan's usual price (an old or special price). */
  price?: number;
  gender?: 'male' | 'female' | 'other';
  /** The day they first joined, if earlier than the plan's start. */
  joined?: ISODate;
  /** The member's number in the old software, kept as a note. */
  oldId?: string;
  batch: Batch;
}

/** Adds members from a spreadsheet. Rows with a plan and start date also get that plan (and a payment, if paid). */
export function importMembers(rows: ImportRow[]): number {
  return commit((d) => {
    for (const r of rows) {
      const m: Member = {
        id: uid(),
        no: d.settings.nextMemberNo++,
        name: r.name.trim(),
        phone: cleanPhone(r.phone),
        gender: r.gender,
        batch: r.batch,
        health: {},
        notes: oldIdNote(r.oldId),
        joinedOn: r.joined ?? r.start ?? today(),
        createdBy: byName(),
      };
      d.members.push(m);
      const plan = r.planId ? d.plans.find((p) => p.id === r.planId) : undefined;
      if (plan && r.start) {
        const ms: Membership = {
          id: uid(),
          memberId: m.id,
          planId: plan.id,
          planName: plan.name,
          months: plan.months,
          listPrice: plan.price,
          price: priceFor(r, plan.price),
          discount: discountFor(plan.price, priceFor(r, plan.price)),
          start: r.start,
          end: r.end && r.end >= r.start ? r.end : planEnd(r.start, plan.months),
          pauses: [],
          createdAt: nowISO(),
          createdBy: byName(),
        };
        d.memberships.push(ms);
        if (r.paid && r.paid > 0) {
          d.payments.push({
            id: uid(),
            receiptNo: `${d.settings.receiptPrefix}${String(d.settings.nextReceipt++).padStart(4, '0')}`,
            memberId: m.id,
            payerName: m.name,
            for: { kind: 'plan', refId: ms.id, label: `${plan.name} plan` },
            amount: Math.min(r.paid, ms.price),
            mode: 'cash',
            at: nowISO(),
            date: r.paidOn ?? r.start,
            by: byName(),
            note: 'Imported from the register',
          });
        }
      }
    }
    return rows.length;
  });
}

/** Adds a new plan (and the payment taken on it) to members who already exist: renewals made in the old software. */
export function addRenewals(rows: (ImportRow & { memberId: string })[]): number {
  return commit((d) => {
    let n = 0;
    for (const r of rows) {
      const m = d.members.find((x) => x.id === r.memberId);
      const plan = r.planId ? d.plans.find((p) => p.id === r.planId) : undefined;
      if (!m || !plan || !r.start) continue;
      if (d.memberships.some((x) => x.memberId === m.id && x.start === r.start)) continue;
      const ms: Membership = {
        id: uid(),
        memberId: m.id,
        planId: plan.id,
        planName: plan.name,
        months: plan.months,
        listPrice: plan.price,
        price: priceFor(r, plan.price),
        discount: discountFor(plan.price, priceFor(r, plan.price)),
        start: r.start,
        end: r.end && r.end >= r.start ? r.end : planEnd(r.start, plan.months),
        pauses: [],
        createdAt: nowISO(),
        createdBy: byName(),
      };
      d.memberships.push(ms);
      if (r.paid && r.paid > 0) {
        d.payments.push({
          id: uid(),
          receiptNo: `${d.settings.receiptPrefix}${String(d.settings.nextReceipt++).padStart(4, '0')}`,
          memberId: m.id,
          payerName: m.name,
          for: { kind: 'plan', refId: ms.id, label: `${plan.name} plan` },
          amount: Math.min(r.paid, ms.price),
          mode: 'cash',
          at: nowISO(),
          date: r.paidOn ?? r.start,
          by: byName(),
          note: 'Added from the old software',
        });
      }
      n++;
    }
    return n;
  });
}

/**
 * True when a member came from the import and nobody has touched their plan or payments since,
 * so it is safe to correct them from a fresh import.
 */
export function canUpdateImported(d: { memberships: Membership[]; payments: { memberId?: string; note?: string }[] }, memberId: string): boolean {
  const ms = d.memberships.filter((x) => x.memberId === memberId);
  const ps = d.payments.filter((p) => p.memberId === memberId);
  if (ms.length > 1 || ps.length > 1) return false;
  if (ms.some((x) => x.pauses.length)) return false;
  return ps.every((p) => p.note === 'Imported from the register');
}

/** Corrects members who were imported earlier (matched by phone): their plan, start and end dates, and amount paid. */
export function updateImportedMembers(rows: ImportRow[]): number {
  return commit((d) => {
    let n = 0;
    for (const r of rows) {
      const ph = cleanPhone(r.phone);
      const held = d.members.filter((x) => x.phone === ph);
      const m = held.find((x) => x.name.trim().toLowerCase() === r.name.trim().toLowerCase()) ?? (held.length === 1 ? held[0] : undefined);
      if (!m || !canUpdateImported(d, m.id)) continue;
      const plan = r.planId ? d.plans.find((p) => p.id === r.planId) : undefined;
      if (!plan || !r.start) continue;
      m.joinedOn = r.joined ?? r.start;
      if (r.gender) m.gender = r.gender;
      if (r.oldId && r.oldId !== '1' && !m.notes.some((x) => x.text.startsWith('Number in the old software'))) m.notes.push(...oldIdNote(r.oldId));
      let ms = d.memberships.find((x) => x.memberId === m.id);
      if (!ms) {
        ms = {
          id: uid(),
          memberId: m.id,
          planId: plan.id,
          planName: plan.name,
          months: plan.months,
          listPrice: plan.price,
          price: priceFor(r, plan.price),
          discount: discountFor(plan.price, priceFor(r, plan.price)),
          start: r.start,
          end: r.end && r.end >= r.start ? r.end : planEnd(r.start, plan.months),
          pauses: [],
          createdAt: nowISO(),
          createdBy: byName(),
        };
        d.memberships.push(ms);
      } else {
        Object.assign(ms, {
          planId: plan.id,
          planName: plan.name,
          months: plan.months,
          listPrice: plan.price,
          price: priceFor(r, plan.price),
          discount: discountFor(plan.price, priceFor(r, plan.price)),
          start: r.start,
          end: r.end && r.end >= r.start ? r.end : planEnd(r.start, plan.months),
        });
      }
      const pay = d.payments.find((p) => p.memberId === m.id);
      const amount = Math.min(r.paid ?? 0, ms.price);
      if (pay) {
        pay.amount = amount;
        pay.date = r.start;
        pay.for = { kind: 'plan', refId: ms.id, label: `${plan.name} plan` };
      } else if (amount > 0) {
        d.payments.push({
          id: uid(),
          receiptNo: `${d.settings.receiptPrefix}${String(d.settings.nextReceipt++).padStart(4, '0')}`,
          memberId: m.id,
          payerName: m.name,
          for: { kind: 'plan', refId: ms.id, label: `${plan.name} plan` },
          amount,
          mode: 'cash',
          at: nowISO(),
          date: r.start,
          by: byName(),
          note: 'Imported from the register',
        });
      }
      n++;
    }
    return n;
  });
}

/** Puts ready-made photos (small JPEG data links) on members; they upload with the next save. */
export function setMemberPhotos(items: { id: string; photo: string; key?: string }[]): number {
  return commit((d) => {
    let n = 0;
    for (const it of items) {
      const m = d.members.find((x) => x.id === it.id);
      if (!m) continue;
      m.photo = it.photo;
      if (it.key) m.photoKey = it.key;
      else delete m.photoKey;
      n++;
    }
    return n;
  });
}

/** Remove chosen payments of deleted members (by payment id). */
export function removeDeletedPaymentsByIds(ids: string[]): number {
  const set = new Set(ids);
  return commit((d) => {
    const before = d.payments.length;
    d.payments = d.payments.filter((p) => !(p.deletedMember && set.has(p.id)));
    return before - d.payments.length;
  });
}


/* ---------- Corrections ---------- */

const norm = (s: string) => s.toLowerCase().replace(/â€™|â€˜/g, '').replace(/[’'`.]/g, '').replace(/\s+/g, ' ').trim();

/** Stores each member's key from the old software, matching by name and the last day of their latest plan. */
export function linkOldKeys(rows: { name: string; end: ISODate; key: string }[]): { linked: number; already: number; unmatched: string[] } {
  return commit((d) => {
    const lastEnd = new Map<string, ISODate>();
    for (const ms of d.memberships) if (!lastEnd.has(ms.memberId) || ms.end > lastEnd.get(ms.memberId)!) lastEnd.set(ms.memberId, ms.end);
    let linked = 0;
    let already = 0;
    const unmatched: string[] = [];
    for (const r of rows) {
      const noNumber = (m: { phone: string }) => !/^[6-9]\d{9}$/.test(m.phone);
      let hits = d.members.filter((m) => norm(m.name) === norm(r.name) && lastEnd.get(m.id) === r.end);
      // Two with the same name and end date: these keys are for members without a number, so pick that one.
      if (hits.length > 1) hits = hits.filter(noNumber);
      // Their plan end was kept different from the old software's: use the name if only one member without a number has it.
      if (!hits.length) hits = d.members.filter((m) => norm(m.name) === norm(r.name) && noNumber(m) && !m.oldKey);
      if (hits.length !== 1) {
        unmatched.push(`${r.name} (${hits.length ? 'more than one match' : 'not found'})`);
        continue;
      }
      if (hits[0]!.oldKey === r.key) already++;
      else {
        hits[0]!.oldKey = r.key;
        linked++;
      }
    }
    return { linked, already, unmatched };
  });
}

/** Owner only: corrects the date or amount of a payment, and leaves a note saying what it was before. */
export function editPayment(id: string, patch: { date?: ISODate; amount?: number }) {
  commit((d) => {
    const p = d.payments.find((x) => x.id === id);
    if (!p) return;
    const was = `Changed by ${byName()} from ₹${p.amount} on ${p.date}`;
    if (patch.date) p.date = patch.date;
    if (patch.amount && patch.amount > 0) p.amount = Math.round(patch.amount);
    p.note = [p.note, was].filter(Boolean).join('. ');
    delete p.receiptUrl;
  });
}

export interface HistoryRow {
  action: 'date' | 'split' | 'splitadd' | 'add';
  receipt?: string;
  memberId?: string;
  date: ISODate;
  amount: number;
  method: PayMode;
  invoice: string;
  label: string;
}

/**
 * Brings the old software's payment history in. `date` and `split` correct payments that came from the first import
 * (the real day, or the real parts); `add` brings in old payments that are not in PI Desk at all, with no plan, so dues
 * and plan dates stay as they are. The old software's invoice number is kept in each payment's note, and a
 * second import of the same file does nothing.
 */
export function applyPaymentHistory(rows: HistoryRow[]): { dated: number; split: number; added: number; skipped: number } {
  return commit((d) => {
    const out = { dated: 0, split: 0, added: 0, skipped: 0 };
    const byReceipt = new Map(d.payments.map((p) => [p.receiptNo, p]));
    // The old software's invoice number is kept in the note, so the same file can be imported twice safely.
    const done = new Set(d.payments.map((p) => /old software invoice (\S+)/i.exec(p.note ?? '')?.[1]).filter(Boolean) as string[]);
    const nextNo = () => `${d.settings.receiptPrefix}${String(d.settings.nextReceipt++).padStart(4, '0')}`;
    const origin = new Map<string, Payment>();
    for (const r of rows) {
      if (r.action === 'date' || r.action === 'split') {
        const p = r.receipt ? byReceipt.get(r.receipt) : undefined;
        if (!p) { out.skipped++; continue; }
        if (r.action === 'split') origin.set(r.receipt!, { ...p });
        const was = `${p.date}, ₹${p.amount}`;
        if (p.date === r.date && p.amount === r.amount) { out.skipped++; continue; }
        p.date = r.date;
        p.amount = r.amount;
        p.note = [p.note, `Set from the old software (was ${was})`].filter(Boolean).join('. ');
        delete p.receiptUrl;
        if (r.action === 'date') out.dated++; else out.split++;
      } else if (r.action === 'splitadd') {
        const o = r.receipt ? origin.get(r.receipt) ?? byReceipt.get(r.receipt) : undefined;
        if (!o || done.has(r.invoice)) { out.skipped++; continue; }
        const q: Payment = { ...o, id: uid(), receiptNo: nextNo(), amount: r.amount, date: r.date, mode: r.method, at: nowISO(), by: byName(), note: `Part of a payment, from the old software. Old software invoice ${r.invoice}`, receiptUrl: undefined };
        delete q.receiptUrl;
        d.payments.push(q);
        done.add(r.invoice);
        out.added++;
      } else {
        const m = d.members.find((x) => x.id === r.memberId);
        if (!m || done.has(r.invoice)) { out.skipped++; continue; }
        const q: Payment = {
          id: uid(),
          receiptNo: nextNo(),
          memberId: m.id,
          payerName: m.name,
          for: { kind: 'other', label: r.label },
          amount: r.amount,
          mode: r.method,
          at: nowISO(),
          date: r.date,
          by: byName(),
          note: `Old payment, from the old software. Old software invoice ${r.invoice}`,
        };
        d.payments.push(q);
        done.add(r.invoice);
        out.added++;
      }
    }
    return out;
  });
}

/** Owner only: deletes one payment, and leaves a note on the member saying what it was. */
export function deletePayment(id: string) {
  commit((d) => {
    const p = d.payments.find((x) => x.id === id);
    if (!p) return;
    d.payments = d.payments.filter((x) => x.id !== id);
    d.members.find((m) => m.id === p.memberId)?.notes.unshift({ id: uid(), at: nowISO(), by: byName(), text: `Payment of ₹${p.amount} dated ${p.date} (${p.receiptNo}) was deleted by ${byName()}.` });
  });
}

/** Owner only: deletes a plan that was started by mistake, together with the payments taken on it. Returns how many payments went. */
export function removePlan(membershipId: string): number {
  return commit((d) => {
    const ms = d.memberships.find((x) => x.id === membershipId);
    if (!ms) return 0;
    const gone = d.payments.filter((p) => p.for.kind === 'plan' && p.for.refId === membershipId);
    d.memberships = d.memberships.filter((x) => x.id !== membershipId);
    d.payments = d.payments.filter((p) => !gone.includes(p));
    const paid = gone.reduce((a, p) => a + p.amount, 0);
    d.members.find((m) => m.id === ms.memberId)?.notes.unshift({
      id: uid(), at: nowISO(), by: byName(),
      text: `${ms.planName} plan ${ms.start} to ${ms.end} was removed by ${byName()}${gone.length ? `, with ${gone.length} payment${gone.length > 1 ? 's' : ''} (₹${paid})` : ''}.`,
    });
    return gone.length;
  });
}

/** Owner only: changes a plan's name, expiry date, discount and comment. The note on the member says what it was before. */
export function editPlan(id: string, patch: { name: string; end: ISODate; discount: { mode: 'percent' | 'amount'; value: number } | null; comment: string }) {
  commit((d) => {
    const ms = d.memberships.find((x) => x.id === id);
    if (!ms) return;
    const base = ms.listPrice > 0 ? ms.listPrice : ms.price + (ms.discount?.amount ?? 0);
    const was = `${ms.planName}, ends ${ms.end}, price ₹${ms.price}${ms.discount ? ` after ${ms.discount.label}` : ''}`;
    const v = patch.discount && patch.discount.value > 0 ? patch.discount : null;
    const amount = v ? Math.min(base, Math.round(v.mode === 'percent' ? (base * Math.min(100, v.value)) / 100 : v.value)) : 0;
    ms.planName = patch.name.trim() || ms.planName;
    if (patch.end) ms.end = patch.end;
    ms.listPrice = base;
    ms.price = base - amount;
    if (v && amount > 0) ms.discount = { label: v.mode === 'percent' ? `${v.value}% discount` : 'Special discount', percent: v.mode === 'percent' ? v.value : undefined, amount, by: byName() };
    else delete ms.discount;
    const c = patch.comment.trim();
    if (c) ms.note = c;
    else delete ms.note;
    d.members.find((m) => m.id === ms.memberId)?.notes.unshift({ id: uid(), at: nowISO(), by: byName(), text: `Plan edited by ${byName()}. It was: ${was}.` });
  });
}

/** Owner only: clears the unpaid balance on the given plans (the price comes down to what was paid) and notes it on each member. */
export function clearDues(membershipIds: string[]): { cleared: number; amount: number } {
  return commit((d) => {
    let cleared = 0;
    let amount = 0;
    for (const id of membershipIds) {
      const ms = d.memberships.find((x) => x.id === id);
      if (!ms) continue;
      const paid = d.payments.filter((p) => p.for.kind === 'plan' && p.for.refId === id).reduce((a, p) => a + p.amount, 0);
      const owed = ms.price - paid;
      if (owed <= 0) continue;
      ms.price = paid;
      delete ms.dueBy;
      cleared++;
      amount += owed;
      d.members.find((m) => m.id === ms.memberId)?.notes.unshift({
        id: uid(), at: nowISO(), by: byName(),
        text: `₹${owed} still owed on ${ms.planName} (${ms.start}) was cleared by ${byName()}.`,
      });
    }
    return { cleared, amount };
  });
}

/** Sets a member's phone number. Says why if it cannot. */
export function setMemberPhone(id: string, phone: string): 'ok' | 'invalid' | 'taken' {
  const p = cleanPhone(phone);
  if (!/^[6-9]\d{9}$/.test(p)) return 'invalid';
  return commit((d) => {
    // Family can share one number, so a number already used is fine.
    const m = d.members.find((x) => x.id === id);
    if (!m) return 'invalid' as const;
    m.phone = p;
    for (const pay of d.payments) if (pay.memberId === id) pay.payerPhone = p;
    return 'ok' as const;
  });
}
