/** Everything the screens show that is worked out from the stored records. */
import type { DB, Member, Membership, PtPackage, TemplateKey, Payment, Role } from './types';
import { today, daysBetween, addDays, monthKey, isoDateOf, hourOf, type ISODate } from '../lib/dates';

export type MemberStatus = 'active' | 'expiring' | 'expired' | 'paused' | 'noplan';

export interface MemberView {
  member: Member;
  memberships: Membership[]; // oldest first
  current?: Membership; // the plan covering today, else the latest one
  lastEnd?: ISODate;
  daysLeft?: number;
  status: MemberStatus;
  pausedTill?: ISODate;
  balance: number;
  lastVisit?: string;
  visits30: number;
  pt: PtPackage[];
}

interface Index {
  day: ISODate;
  views: Map<string, MemberView>;
  list: MemberView[];
  paid: Map<string, number>; // amount paid against a membership / PT package / enquiry trial
}

const cache = new WeakMap<DB, Index>();

export function index(db: DB): Index {
  const day = today();
  const hit = cache.get(db);
  if (hit && hit.day === day) return hit;

  const paid = new Map<string, number>();
  for (const p of db.payments) if (p.for.refId) paid.set(p.for.refId, (paid.get(p.for.refId) ?? 0) + p.amount);

  const byMember = new Map<string, Membership[]>();
  for (const ms of db.memberships) {
    const arr = byMember.get(ms.memberId) ?? [];
    arr.push(ms);
    byMember.set(ms.memberId, arr);
  }
  const ptBy = new Map<string, PtPackage[]>();
  for (const p of db.pt) ptBy.set(p.memberId, [...(ptBy.get(p.memberId) ?? []), p]);

  const since30 = addDays(day, -29);
  const lastVisit = new Map<string, string>();
  const visits30 = new Map<string, number>();
  for (const c of db.checkins) {
    if (c.kind !== 'member') continue;
    const prev = lastVisit.get(c.personId);
    if (!prev || c.at > prev) lastVisit.set(c.personId, c.at);
    if (c.date >= since30) visits30.set(c.personId, (visits30.get(c.personId) ?? 0) + 1);
  }

  const views = new Map<string, MemberView>();
  for (const member of db.members) {
    const memberships = (byMember.get(member.id) ?? []).slice().sort((a, b) => a.start.localeCompare(b.start));
    const pt = ptBy.get(member.id) ?? [];
    let balance = 0;
    for (const ms of memberships) balance += Math.max(0, ms.price - (paid.get(ms.id) ?? 0));
    for (const p of pt) balance += Math.max(0, p.price - (paid.get(p.id) ?? 0));

    let status: MemberStatus = 'noplan';
    let current: Membership | undefined;
    let lastEnd: ISODate | undefined;
    let daysLeft: number | undefined;
    let pausedTill: ISODate | undefined;
    if (memberships.length) {
      lastEnd = memberships.reduce((m, x) => (x.end > m ? x.end : m), memberships[0]!.end);
      current =
        memberships.find((x) => x.start <= day && x.end >= day) ?? memberships.reduce((a, b) => (b.end > a.end ? b : a));
      daysLeft = daysBetween(day, lastEnd);
      const pause = current.pauses.find((p) => p.from <= day && p.to >= day);
      if (pause) {
        status = 'paused';
        pausedTill = pause.to;
      } else if (daysLeft < 0) status = 'expired';
      else if (daysLeft <= DUE_SOON_DAYS) status = 'expiring';
      else status = 'active';
    }
    views.set(member.id, {
      member,
      memberships,
      current,
      lastEnd,
      daysLeft,
      status,
      pausedTill,
      balance,
      lastVisit: lastVisit.get(member.id),
      visits30: visits30.get(member.id) ?? 0,
      pt,
    });
  }
  const list = [...views.values()].sort((a, b) => a.member.name.localeCompare(b.member.name));
  const idx = { day, views, list, paid };
  cache.set(db, idx);
  return idx;
}

export const viewOf = (db: DB, memberId: string): MemberView | undefined => index(db).views.get(memberId);
export const paidFor = (db: DB, refId: string): number => index(db).paid.get(refId) ?? 0;
export const balanceOf = (db: DB, item: { id: string; price: number }): number =>
  Math.max(0, item.price - paidFor(db, item.id));

/** Plans in the order people think of them: shortest first. */
export const byLength = <T extends { months: number; price: number }>(plans: T[]): T[] => [...plans].sort((a, b) => a.months - b.months || a.price - b.price);

/** Renewals and dues start showing this many days before the date. */
export const DUE_SOON_DAYS = 5;

/** Which renewal message fits, based on days left. */
export function renewalStage(daysLeft: number): TemplateKey | null {
  if (daysLeft > DUE_SOON_DAYS) return null;
  if (daysLeft >= 4) return 'remind7';
  if (daysLeft >= 1) return 'remind3';
  if (daysLeft === 0) return 'remindToday';
  if (daysLeft >= -30) return 'remindAfter';
  return null;
}

export function reminderSent(db: DB, v: MemberView, stage: TemplateKey) {
  return db.reminders.find((r) => r.memberId === v.member.id && r.end === v.lastEnd && r.stage === stage);
}

export const STATUS_LABEL: Record<MemberStatus, string> = {
  active: 'Active',
  expiring: 'Ends soon',
  expired: 'Expired',
  paused: 'Paused',
  noplan: 'No plan',
};

/** Items a member still owes on, newest first. */
export function openDues(db: DB, memberId: string) {
  const v = viewOf(db, memberId);
  if (!v) return [];
  const out: { kind: 'plan' | 'pt'; id: string; label: string; price: number; owed: number }[] = [];
  for (const ms of v.memberships) {
    const owed = balanceOf(db, ms);
    if (owed > 0) out.push({ kind: 'plan', id: ms.id, label: `${ms.planName} plan`, price: ms.price, owed });
  }
  for (const p of v.pt) {
    const owed = balanceOf(db, p);
    if (owed > 0) out.push({ kind: 'pt', id: p.id, label: `Personal training, ${p.sessions} sessions`, price: p.price, owed });
  }
  return out.reverse();
}

export const sumPayments = (ps: Payment[]) => ps.reduce((s, p) => s + p.amount, 0);

export function dayStats(db: DB, day = today()) {
  const payments = db.payments.filter((p) => p.date === day);
  const byMode = { cash: 0, upi: 0, card: 0 };
  for (const p of payments) byMode[p.mode] += p.amount;
  const checkins = db.checkins.filter((c) => c.date === day && c.kind === 'member');
  const expenses = db.expenses.filter((e) => e.date === day);
  return {
    payments,
    byMode,
    collected: sumPayments(payments),
    checkins,
    visitors: new Set(checkins.map((c) => c.personId)).size,
    expenses,
    spentCash: expenses.filter((e) => e.mode === 'cash').reduce((s, e) => s + e.amount, 0),
  };
}

export function monthStats(db: DB, key = monthKey(today())) {
  const { list } = index(db);
  const income = sumPayments(db.payments.filter((p) => monthKey(p.date) === key));
  const spent = db.expenses.filter((e) => monthKey(e.date) === key).reduce((s, e) => s + e.amount, 0);
  const newJoins = db.members.filter((m) => monthKey(m.joinedOn) === key).length;
  let renewals = 0;
  for (const v of list) {
    v.memberships.forEach((ms, i) => {
      if (i > 0 && monthKey(ms.start) === key) renewals++;
    });
  }
  const day = today();
  const notRenewed = list.filter((v) => v.lastEnd && monthKey(v.lastEnd) === key && v.lastEnd < day).length;
  return { income, spent, profit: income - spent, newJoins, renewals, notRenewed };
}

/** Members on a plan who haven't come in for `days` days. */
export function inactiveMembers(db: DB, days: number) {
  const day = today();
  return index(db)
    .list.filter((v) => v.status === 'active' || v.status === 'expiring')
    .map((v) => {
      const since = v.lastVisit ? isoDateOf(v.lastVisit) : v.current?.start ?? v.member.joinedOn;
      return { v, away: daysBetween(since, day), never: !v.lastVisit };
    })
    .filter((x) => x.away >= days)
    .sort((a, b) => b.away - a.away);
}

/** Average member check-ins per open day, by hour, over the last 30 days. */
export function busyHours(db: DB) {
  const day = today();
  const since = addDays(day, -29);
  const counts = new Map<number, number>();
  const days = new Set<string>();
  for (const c of db.checkins) {
    if (c.kind !== 'member' || c.date < since || c.date > day) continue;
    days.add(c.date);
    const h = hourOf(c.at);
    counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  const open = Math.max(1, days.size);
  const hours: { hour: number; avg: number }[] = [];
  for (let h = 5; h <= 21; h++) hours.push({ hour: h, avg: (counts.get(h) ?? 0) / open });
  return hours;
}

/** Days each staff member checked in this month. */
export function staffDays(db: DB, key = monthKey(today())) {
  return db.staff
    .filter((s) => s.active)
    .map((s) => ({
      staff: s,
      days: new Set(db.checkins.filter((c) => c.kind === 'staff' && c.personId === s.id && monthKey(c.date) === key).map((c) => c.date))
        .size,
      today: db.checkins.find((c) => c.kind === 'staff' && c.personId === s.id && c.date === today()),
    }));
}

export const can = (role: Role | undefined, what: 'money' | 'owner'): boolean =>
  what === 'money' ? role === 'owner' || role === 'desk' : role === 'owner';
