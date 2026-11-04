/**
 * Sample data for the demo: about 60 made-up members with plans, payments, visits and enquiries,
 * all dated around today so every screen has something to show. Every person here is invented.
 */
import type { Batch, CheckIn, DB, Enquiry, Expense, Member, Membership, Payment, PayMode, PtPackage, Staff } from './types';
import { defaultSettings } from './defaults';
import { addDays, addMonths, daysBetween, monthKey, parseISO, planEnd, today, type ISODate } from '../lib/dates';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MEN = ['Vivek', 'Rahul', 'Sandeep', 'Manish', 'Deepak', 'Ankit', 'Rakesh', 'Mahendra', 'Suresh', 'Vikram', 'Ajay', 'Lokesh', 'Hemant', 'Gaurav', 'Nikhil', 'Kunal', 'Mohit', 'Yash', 'Harsh', 'Tarun', 'Jitendra', 'Naveen', 'Pankaj', 'Rajendra', 'Vinod', 'Arjun', 'Kishan', 'Dinesh', 'Bharat', 'Prakash', 'Aman', 'Sumit', 'Abhishek', 'Ramesh', 'Devendra', 'Shubham'];
const WOMEN = ['Neha', 'Priya', 'Sunita', 'Kavita', 'Ritu', 'Anjali', 'Shweta', 'Komal', 'Pinky', 'Sapna', 'Monika', 'Divya', 'Nisha', 'Jyoti'];
const SURNAMES = ['Sharma', 'Jangid', 'Saini', 'Meena', 'Choudhary', 'Shekhawat', 'Rathore', 'Agarwal', 'Gupta', 'Kumawat', 'Swami', 'Jain', 'Yadav', 'Singh', 'Verma', 'Soni', 'Pareek', 'Joshi', 'Khandelwal', 'Bhati'];
const GOALS = ['Weight loss', 'Muscle gain', 'Strength', 'General fitness', 'Sports fitness', 'Wedding prep'];
const INJURIES = ['Lower back pain', 'Old knee injury', 'Shoulder stiffness', 'Slip disc, 2024'];

export function makeSampleDb(): DB {
  const r = mulberry32(20261031);
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
  const between = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const t = today();
  let idn = 0;
  const id = (p: string) => `${p}${(++idn).toString(36)}`;
  const at = (date: ISODate, hour: number, minute: number) => {
    const d = parseISO(date);
    d.setHours(hour, minute, between(0, 59), 0);
    return d.toISOString();
  };
  const now = new Date();
  const notFuture = (iso: string) => new Date(iso) <= now;

  const settings = defaultSettings();
  const staff: Staff[] = [
    { id: 'st-owner', name: 'Anil Singh', phone: '8003679008', role: 'owner', active: true },
    { id: 'st-desk', name: 'Pooja Saini', phone: '9000000101', role: 'desk', active: true },
    { id: 'st-trainer', name: 'Ravi Kumawat', phone: '9000000102', role: 'trainer', active: true },
  ];
  const plans = [
    { id: 'pl-1', name: 'Monthly', months: 1, price: 1200, active: true },
    { id: 'pl-3', name: 'Quarterly', months: 3, price: 2800, active: true },
    { id: 'pl-6', name: 'Half-yearly', months: 6, price: 5000, active: true },
    { id: 'pl-12', name: 'Yearly', months: 12, price: 9000, active: true },
  ];
  const discounts = [
    { id: 'ds-student', name: 'Student', percent: 10, active: true },
    { id: 'ds-couple', name: 'Couple', percent: 15, active: true },
  ];

  const members: Member[] = [];
  const memberships: Membership[] = [];
  const payments: Omit<Payment, 'receiptNo'>[] = [];
  const checkins: CheckIn[] = [];
  const pt: PtPackage[] = [];
  const used = new Set<string>();
  const mode = (): PayMode => (r() < 0.55 ? 'upi' : r() < 0.92 ? 'cash' : 'card');
  const by = () => (r() < 0.7 ? 'Pooja Saini' : 'Anil Singh');
  const batchHour = (b: Batch) => (b === 'evening' || (b === 'any' && r() < 0.5) ? between(16, 20) : between(5, 9));

  const N = 90;
  for (let i = 0; i < N; i++) {
    const female = r() < 0.24;
    let name = '';
    do name = `${pick(female ? WOMEN : MEN)} ${pick(SURNAMES)}`;
    while (used.has(name));
    used.add(name);
    const batch: Batch = r() < 0.55 ? 'morning' : r() < 0.9 ? 'evening' : 'any';
    const plan = (() => {
      const x = r();
      return x < 0.45 ? plans[0]! : x < 0.75 ? plans[1]! : x < 0.88 ? plans[2]! : plans[3]!;
    })();

    // Where the current plan ends: most are mid-plan, some end this week, some have lapsed.
    const x = r();
    const endOffset = x < 0.1 ? between(0, 7) : x < 0.24 ? -between(1, 45) : between(8, Math.max(9, plan.months * 30 - 2));
    const end = addDays(t, endOffset);
    const start = addMonths(addDays(end, 1), -plan.months);
    // Long-standing members have a run of earlier plans, so past months have income too.
    const newcomer = r() < 0.16;
    const priorCount = newcomer ? 0 : plan.months === 1 ? between(2, 9) : plan.months === 3 ? between(1, 3) : plan.months === 6 ? between(0, 2) : between(0, 1);
    const starts: ISODate[] = [];
    for (let k = priorCount; k >= 1; k--) starts.push(addMonths(start, -plan.months * k));
    starts.push(start);
    const joinedOn = starts[0]! < addDays(t, -420) ? addDays(t, -between(300, 420)) : starts[0]!;

    const discRoll = r();
    const disc = discRoll < 0.12 ? discounts[0]! : discRoll < 0.18 ? discounts[1]! : undefined;
    const m: Member = {
      id: id('m'),
      no: 0,
      name,
      phone: `9${between(100000000, 999999999)}`,
      gender: female ? 'female' : 'male',
      dob: `${between(1976, 2007)}-${String(between(1, 12)).padStart(2, '0')}-${String(between(1, 28)).padStart(2, '0')}`,
      address: `Ward ${between(1, 25)}, Pilani`,
      emergencyName: r() < 0.7 ? `${pick(MEN)} ${name.split(' ')[1]}` : undefined,
      emergencyPhone: r() < 0.7 ? `9${between(100000000, 999999999)}` : undefined,
      idType: r() < 0.8 ? 'Aadhaar' : undefined,
      idNumber: undefined,
      goal: pick(GOALS),
      batch,
      health: r() < 0.12 ? { injuries: pick(INJURIES) } : r() < 0.06 ? { bp: true } : r() < 0.04 ? { diabetes: true } : {},
      consentAt: at(joinedOn, 7, 0),
      notes: [],
      joinedOn,
      createdBy: 'Pooja Saini',
      sample: true,
    };
    members.push(m);

    starts.forEach((s, k) => {
      if (s > t) return;
      const last = k === starts.length - 1;
      const amount = disc ? Math.round((plan.price * disc.percent) / 100) : 0;
      const ms: Membership = {
        id: id('ms'),
        memberId: m.id,
        planId: plan.id,
        planName: plan.name,
        months: plan.months,
        listPrice: plan.price,
        discount: disc ? { label: `${disc.name} ${disc.percent}%`, percent: disc.percent, amount, by: 'Anil Singh' } : undefined,
        price: plan.price - amount,
        start: s,
        end: planEnd(s, plan.months),
        pauses: [],
        createdAt: at(s, batchHour(batch), between(0, 59)),
        createdBy: by(),
      };
      memberships.push(ms);
      const partial = last && r() < 0.045;
      const paid = partial ? Math.round((ms.price * (0.4 + r() * 0.3)) / 100) * 100 : ms.price;
      // Part payments come with a promise to pay the rest within two weeks (no extra random draws: same data as before).
      if (partial) ms.dueBy = addDays(s, 14);
      const payAt = at(s, batchHour(batch), between(0, 59));
      payments.push({
        id: id('p'),
        memberId: m.id,
        payerName: m.name,
        payerPhone: m.phone,
        for: { kind: 'plan', refId: ms.id, label: `${plan.name} plan` },
        amount: paid,
        mode: mode(),
        // A plan starting today was paid earlier today.
        at: notFuture(payAt) ? payAt : new Date(Date.now() - between(5, 90) * 60_000).toISOString(),
        date: s,
        by: by(),
      });
    });

    // Visits over the last 5 weeks while the plan was running. A few regulars have stopped coming.
    const keen = r();
    const freq = keen < 0.1 ? 0.15 : 0.35 + r() * 0.5;
    const stoppedAgo = keen > 0.9 ? between(11, 24) : 0;
    const msNow = memberships.filter((x) => x.memberId === m.id);
    for (let dd = 34; dd >= 0; dd--) {
      const day = addDays(t, -dd);
      if (stoppedAgo && dd < stoppedAgo) continue;
      if (!msNow.some((x) => x.start <= day && x.end >= day)) continue;
      const sunday = parseISO(day).getDay() === 0;
      if (r() > freq * (sunday ? 0.35 : 1)) continue;
      const h = sunday ? between(7, 10) : batchHour(batch);
      const visit = at(day, h, between(0, 59));
      if (!notFuture(visit)) continue;
      checkins.push({ id: id('c'), personId: m.id, kind: 'member', at: visit, date: day });
    }
  }

  // A member renewing at the desk today, and one paused for travel.
  const renewing = members.find((m) => {
    const ms = memberships.filter((x) => x.memberId === m.id);
    const end = ms.length ? ms[ms.length - 1]!.end : '';
    return end >= addDays(t, -10) && end < t;
  });
  if (renewing) {
    const prev = memberships.filter((x) => x.memberId === renewing.id).pop()!;
    const ms: Membership = { ...prev, id: id('ms'), start: t, end: planEnd(t, prev.months), pauses: [], createdAt: new Date().toISOString(), createdBy: 'Pooja Saini' };
    memberships.push(ms);
    payments.push({ id: id('p'), memberId: renewing.id, payerName: renewing.name, payerPhone: renewing.phone, for: { kind: 'plan', refId: ms.id, label: `${ms.planName} plan` }, amount: ms.price, mode: 'upi', at: new Date(Date.now() - 40 * 60_000).toISOString(), date: t, by: 'Pooja Saini' });
  }
  const pausedMs = memberships.find((ms) => ms.months >= 3 && ms.start < addDays(t, -20) && daysBetween(t, ms.end) > 30);
  if (pausedMs) {
    pausedMs.pauses.push({ from: addDays(t, -6), to: addDays(t, 8), reason: 'Travelling for a family wedding', by: 'Anil Singh' });
    pausedMs.end = addDays(pausedMs.end, 15);
  }

  // Personal training packages for a few members (sample price).
  members.slice(3, 8).forEach((m, k) => {
    const start = addDays(t, -between(5, 25));
    const p: PtPackage = {
      id: id('pt'),
      memberId: m.id,
      sessions: 12,
      used: Array.from({ length: between(2, 9) }, (_, j) => addDays(start, j * 2)).filter((d) => d <= t),
      price: 4000,
      start,
      createdAt: at(start, 7, 30),
      createdBy: 'Anil Singh',
    };
    pt.push(p);
    payments.push({ id: id('p'), memberId: m.id, payerName: m.name, payerPhone: m.phone, for: { kind: 'pt', refId: p.id, label: 'Personal training, 12 sessions' }, amount: k === 0 ? 2000 : 4000, mode: mode(), at: at(start, 7, 40), date: start, by: 'Anil Singh' });
  });

  // A few notes.
  members[2]!.notes.push({ id: id('n'), at: at(addDays(t, -9), 7, 10), by: 'Ravi Kumawat', text: 'Knee pain after squats. Switched to leg press for 2 weeks.' });
  members[10]!.notes.push({ id: id('n'), at: at(addDays(t, -3), 18, 5), by: 'Pooja Saini', text: 'Asked about the couple discount for his wife.' });

  // Staff attendance.
  for (let dd = 34; dd >= 0; dd--) {
    const day = addDays(t, -dd);
    const weekday = parseISO(day).getDay();
    for (const s of staff) {
      if ((s.role === 'desk' && weekday === 2) || (s.role === 'trainer' && weekday === 4)) continue;
      const visit = at(day, s.role === 'trainer' ? 5 : 6, between(0, 25));
      if (notFuture(visit)) checkins.push({ id: id('c'), personId: s.id, kind: 'staff', at: visit, date: day });
    }
  }

  // Enquiries.
  const eq = (name: string, source: Enquiry['source'], status: Enquiry['status'], daysAgo: number, extra: Partial<Enquiry> = {}): Enquiry => ({
    id: id('e'),
    name,
    phone: `9${between(100000000, 999999999)}`,
    source,
    status,
    createdAt: at(addDays(t, -daysAgo), between(8, 19), between(0, 59)),
    log: [],
    sample: true,
    ...extra,
  });
  const enquiries: Enquiry[] = [
    eq('Rohit Meena', 'website', 'new', 0, { goal: 'Weight loss', preferredTime: 'Morning', nextCall: t }),
    eq('Simran Kaur', 'website', 'new', 1, { goal: 'General fitness', preferredTime: 'Evening', nextCall: t }),
    eq('Manoj Saini', 'walk-in', 'called', 3, { goal: 'Muscle gain', nextCall: addDays(t, -1), log: [{ id: id('n'), at: at(addDays(t, -2), 11, 0), by: 'Pooja Saini', text: 'Will come after Diwali. Call again.' }] }),
    eq('Karan Jangid', 'phone', 'called', 5, { goal: 'Strength', nextCall: t, log: [{ id: id('n'), at: at(addDays(t, -4), 17, 30), by: 'Pooja Saini', text: 'Asked about the yearly price. Thinking.' }] }),
    eq('Aarti Sharma', 'website', 'trial', 2, { goal: 'Weight loss', preferredTime: 'Morning', trialDate: addDays(t, 1), trialPaid: false, nextCall: addDays(t, 1) }),
    eq('Lalit Choudhary', 'walk-in', 'trial', 1, { goal: 'Sports fitness', trialDate: t, trialPaid: true }),
    eq('Sonu Yadav', 'website', 'new', 4, { goal: 'Muscle gain', nextCall: addDays(t, -2) }),
    eq('Payal Verma', 'phone', 'called', 7, { goal: 'Wedding prep', nextCall: addDays(t, 3) }),
    eq('Rajat Soni', 'walk-in', 'lost', 12, { goal: 'General fitness', log: [{ id: id('n'), at: at(addDays(t, -10), 10, 0), by: 'Anil Singh', text: 'Joined a gym nearer his college.' }] }),
    eq('Hitesh Bhati', 'website', 'new', 0, { goal: 'Strength', preferredTime: 'Evening' }),
  ];
  // The trial paid today shows in today's money.
  const lalit = enquiries[5]!;
  payments.push({ id: id('p'), enquiryId: lalit.id, payerName: lalit.name, payerPhone: lalit.phone, for: { kind: 'trial', refId: lalit.id, label: 'Trial day' }, amount: 75, mode: 'cash', at: new Date(Date.now() - 95 * 60_000).toISOString(), date: t, by: 'Pooja Saini' });

  // Expenses for the last 6 months (sample figures).
  const expenses: Expense[] = [];
  for (let k = 5; k >= 0; k--) {
    const first = addMonths(`${t.slice(0, 7)}-01`, -k);
    const on = (day: number) => addDays(first, day - 1);
    const add = (date: ISODate, category: string, amount: number, note?: string, m: PayMode = 'upi') => {
      if (date <= t) expenses.push({ id: id('x'), date, category, amount, mode: m, note, by: 'Anil Singh' });
    };
    add(on(1), 'Rent', 15000, 'Building rent');
    add(on(1), 'Salaries', 9000, 'Pooja Saini');
    add(on(1), 'Salaries', 12000, 'Ravi Kumawat');
    add(on(9), 'Electricity', between(4800, 7200), 'Electricity bill');
    add(on(15), 'Cleaning', 1500, 'Cleaning supplies', 'cash');
    if (r() < 0.8) add(on(between(5, 25)), 'Repairs', between(5, 30) * 100, pick(['Treadmill belt', 'Cable replaced', 'Bench padding', 'AC service']), 'cash');
    if (r() < 0.4) add(on(between(5, 25)), 'Equipment', between(20, 60) * 100, pick(['New dumbbells', 'Resistance bands', 'Gym mats']));
  }

  // Number members by joining date and receipts by payment time, as the real app would have.
  members.sort((a, b) => a.joinedOn.localeCompare(b.joinedOn)).forEach((m, k) => (m.no = k + 1));
  const sortedPayments = payments.sort((a, b) => a.at.localeCompare(b.at)).map((p, k) => ({ ...p, receiptNo: `PIG-${String(k + 1).padStart(4, '0')}` }));
  settings.nextMemberNo = members.length + 1;
  settings.nextReceipt = sortedPayments.length + 1;
  // A monthly target a little above the last three full months' average.
  const last3 = [1, 2, 3].map((k) => monthKey(addMonths(`${monthKey(today())}-01`, -k)));
  const avg = sortedPayments.filter((p) => last3.includes(monthKey(p.date))).reduce((t, p) => t + p.amount, 0) / 3;
  settings.monthlyTarget = Math.max(50_000, Math.round((avg * 1.15) / 5000) * 5000);

  return {
    version: 1,
    sample: true,
    settings,
    staff,
    plans,
    discounts,
    members,
    memberships,
    pt,
    payments: sortedPayments,
    enquiries,
    checkins,
    expenses,
    reminders: [],
  };
}
