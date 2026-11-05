/**
 * What needs attention today, for the bell in the top bar: plans ending in the next few days,
 * money due (from 5 days before the promised date), call-backs and an upcoming festival.
 * Nothing is sent automatically; each notice opens the page where staff act on it.
 */
import type { DB, Membership, Role } from './types';
import { index, balanceOf, can, DUE_SOON_DAYS, type MemberView } from './derive';
import { missingDates, upcomingFestivals } from './festivals';
import { daysBetween, fmtDay, relDays, today } from '../lib/dates';
import { rupees } from '../lib/format';

export type NoticeKind = 'renewal' | 'ended' | 'due' | 'call' | 'festival';

export interface Notice {
  id: string;
  kind: NoticeKind;
  title: string;
  text: string;
  to: string;
  /** Lower comes first: overdue money and plans ending today lead. */
  rank: number;
  urgent?: boolean;
}

/** The earliest promised date among a member's plans that still have money owing. */
export function dueByOf(d: DB, v: MemberView): string | undefined {
  const dates = v.memberships.filter((ms: Membership) => ms.dueBy && balanceOf(d, ms) > 0).map((ms) => ms.dueBy!);
  return dates.sort()[0];
}

/** Is this member's balance due now (or within the next few days)? Balances with no promised date always count. */
export function dueNow(d: DB, v: MemberView, day = today()): { by?: string; inDays?: number } | null {
  if (v.balance <= 0) return null;
  const by = dueByOf(d, v);
  if (!by) return {};
  const inDays = daysBetween(day, by);
  return inDays <= DUE_SOON_DAYS ? { by, inDays } : null;
}

export function notices(d: DB, role: Role): Notice[] {
  const out: Notice[] = [];
  const day = today();
  const money = can(role, 'money');
  if (money) {
    for (const v of index(d).list) {
      const left = v.daysLeft;
      if (left !== undefined && left >= 0 && left <= DUE_SOON_DAYS && v.status !== 'paused') {
        out.push({
          id: `r-${v.member.id}`,
          kind: 'renewal',
          title: v.member.name,
          text: left === 0 ? `${v.current?.planName ?? 'Plan'} ends today` : `${v.current?.planName ?? 'Plan'} ends ${relDays(left)}, ${fmtDay(v.lastEnd)}`,
          to: `/m/${v.member.id}`,
          rank: left === 0 ? 1 : 10 + left,
          urgent: left <= 1,
        });
      } else if (left !== undefined && left < 0 && left >= -3) {
        out.push({ id: `x-${v.member.id}`, kind: 'ended', title: v.member.name, text: `Plan ended ${relDays(left)}. Not renewed yet.`, to: `/m/${v.member.id}`, rank: 20 - left });
      }
      const due = dueNow(d, v, day);
      if (due) {
        const late = due.inDays !== undefined && due.inDays < 0;
        out.push({
          id: `d-${v.member.id}`,
          kind: 'due',
          title: v.member.name,
          text: !due.by
            ? `${rupees(v.balance)} still due`
            : late
              ? `${rupees(v.balance)} overdue since ${fmtDay(due.by)}`
              : due.inDays === 0
                ? `${rupees(v.balance)} due today`
                : `${rupees(v.balance)} due ${relDays(due.inDays!)}, ${fmtDay(due.by)}`,
          to: `/m/${v.member.id}/pay`,
          rank: late ? 0 : due.inDays === 0 ? 2 : due.by ? 12 + due.inDays! : 30,
          urgent: late || due.inDays === 0,
        });
      }
    }
  }
  for (const e of d.enquiries) {
    if (['new', 'called', 'trial'].includes(e.status) && e.nextCall && e.nextCall <= day) {
      out.push({ id: `c-${e.id}`, kind: 'call', title: e.name, text: e.nextCall < day ? `Call back was due ${fmtDay(e.nextCall)}` : 'Call back today', to: `/e/${e.id}`, rank: 25 });
    }
  }
  if (money) {
    const fest = upcomingFestivals(d, day, 7)[0];
    if (fest) {
      out.push({
        id: `f-${fest.id}`,
        kind: 'festival',
        title: fest.name,
        text: fest.inDays === 0 ? 'Today. Send your greetings.' : `In ${fest.inDays === 1 ? '1 day' : `${fest.inDays} days`}, ${fmtDay(fest.date)}. Greetings are ready to send.`,
        to: `/festivals?id=${fest.id}`,
        rank: 40,
      });
    }
  }
  // After the built-in list ends (and without the online calendar), the owner is asked in the autumn for next year's dates.
  if (can(role, 'owner') && Number(day.slice(5, 7)) >= 10) {
    const next = Number(day.slice(0, 4)) + 1;
    const n = missingDates(d, next).length;
    if (n >= 5) {
      out.push({
        id: `fd-${next}`,
        kind: 'festival',
        title: 'Festival dates',
        text: `${n} festivals have no date for ${next} yet. Add them, or connect the online calendar.`,
        to: `/festivals/dates?year=${next}`,
        rank: 45,
      });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
}

export const NOTICE_LABEL: Record<NoticeKind, string> = {
  renewal: 'Renewal',
  ended: 'Ended',
  due: 'Money due',
  call: 'Call back',
  festival: 'Festival',
};
