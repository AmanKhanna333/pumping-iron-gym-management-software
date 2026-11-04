import { useState } from 'preact/hooks';
import { db, me } from '../data/store';
import { can, dayStats, index, monthStats } from '../data/derive';
import { addExpense, deleteExpense, saveSettings } from '../data/actions';
import { compare, lifetime, memberTrend, series, targetPace, type Period } from '../data/revenue';
import { ColumnChart, LineChart, Meter, useFontsReady } from '../ui/charts';
import { Page, Section, Field, Choice, Empty, Sheet, Tile, toast, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { href, path, match, go } from '../router';
import { addDays, fmtDate, fmtTime, fmtWeekday, lastMonths, monthKey, monthLabel, today } from '../lib/dates';
import { rupees, plural } from '../lib/format';
import { EXPENSE_CATEGORIES, MODE_LABEL } from '../data/defaults';
import type { PayMode } from '../data/types';

type Tab = 'day' | 'expenses' | 'reports';

export function Money() {
  const owner = can(me.value!.role, 'owner');
  const params = match('/money', path.value) ?? {};
  const tab: Tab = owner ? ((params.tab as Tab) || 'day') : 'day';
  const setTab = (t: Tab) => go(t === 'day' ? '/money' : `/money?tab=${t}`, true);
  return (
    <Page title="Money">
      {owner && (
        <div class="tabs" role="tablist" aria-label="Money">
          {(
            [
              ['day', 'Day book'],
              ['expenses', 'Expenses'],
              ['reports', 'Reports'],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button type="button" role="tab" class="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {tab === 'day' && <DayBook />}
      {tab === 'expenses' && <Expenses />}
      {tab === 'reports' && <Reports />}
    </Page>
  );
}

function DayBook() {
  const d = db.value!;
  const owner = can(me.value!.role, 'owner');
  const [day, setDay] = useState(today());
  const s = dayStats(d, day);
  const payments = [...s.payments].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div class="stack">
      <div class="row">
        <button class="icon-btn" type="button" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>
          <Icon name="back" />
        </button>
        <label class="visually-hidden" for="daybook-date">
          Date
        </label>
        <input id="daybook-date" class="input" type="date" value={day} max={today()} onInput={(e) => setDay(inputValue(e) || today())} style={{ maxWidth: '200px' }} />
        <button class="icon-btn" type="button" aria-label="Next day" disabled={day >= today()} onClick={() => setDay(addDays(day, 1))}>
          <Icon name="next" />
        </button>
        <span class="muted">{day === today() ? 'Today' : fmtWeekday(day)}</span>
      </div>
      <div class="tiles">
        <Tile label="Collected" value={rupees(s.collected)} money foot={plural(payments.length, 'payment')} />
        <Tile label="Cash" value={rupees(s.byMode.cash)} money foot={owner && s.spentCash ? `${rupees(s.spentCash)} paid out in cash` : 'in the drawer'} />
        <Tile label="UPI" value={rupees(s.byMode.upi)} money foot="check the bank app" />
        <Tile label="Card" value={rupees(s.byMode.card)} money />
      </div>
      {owner && s.spentCash > 0 && (
        <p class="panel panel--pad">
          Cash in the drawer should be <strong class="num">{rupees(s.byMode.cash - s.spentCash)}</strong> ({rupees(s.byMode.cash)} taken, minus{' '}
          {rupees(s.spentCash)} paid out).
        </p>
      )}
      <Section title="Payments">
        {payments.length ? (
          <div class="list">
            {payments.map((p) => (
              <a class="item" href={href(`/receipt/${p.id}`)}>
                <span class="item__main">
                  <span class="item__title" style={{ display: 'block' }}>
                    {p.payerName}
                  </span>
                  <span class="item__sub" style={{ display: 'block' }}>
                    {p.for.label}, {MODE_LABEL[p.mode]}, {fmtTime(p.at)}, by {p.by}
                  </span>
                </span>
                <span class="num">{rupees(p.amount)}</span>
              </a>
            ))}
          </div>
        ) : (
          <Empty>No payments on this day.</Empty>
        )}
      </Section>
      {owner && s.expenses.length > 0 && (
        <Section title="Paid out">
          <div class="list">
            {s.expenses.map((e) => (
              <div class="item">
                <span class="item__main">
                  <span class="item__title" style={{ display: 'block' }}>
                    {e.category}
                  </span>
                  <span class="item__sub" style={{ display: 'block' }}>
                    {[e.note, MODE_LABEL[e.mode]].filter(Boolean).join(', ')}
                  </span>
                </span>
                <span class="num">{rupees(e.amount)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

function Expenses() {
  const d = db.value!;
  const [key, setKey] = useState(monthKey(today()));
  const [adding, setAdding] = useState(false);
  const months = lastMonths(12);
  const rows = d.expenses.filter((e) => monthKey(e.date) === key).sort((a, b) => b.date.localeCompare(a.date));
  const total = rows.reduce((s, e) => s + e.amount, 0);
  const byCat = new Map<string, number>();
  for (const e of rows) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
  return (
    <div class="stack">
      <div class="row">
        <label class="visually-hidden" for="exp-month">
          Month
        </label>
        <select id="exp-month" class="select" value={key} onChange={(e) => setKey(inputValue(e))} style={{ maxWidth: '220px' }}>
          {[...months].reverse().map((m) => (
            <option value={m}>{monthLabel(m, true)}</option>
          ))}
        </select>
        <span class="grow" />
        <button class="btn btn--primary" type="button" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} /> Add expense
        </button>
      </div>
      <div class="panel panel--pad row">
        <span class="grow">Spent in {monthLabel(key, true)}</span>
        <span class="num" style={{ fontSize: '1.75rem' }}>
          {rupees(total)}
        </span>
      </div>
      {byCat.size > 0 && (
        <div class="chips chips--wrap" aria-label="By category">
          {[...byCat.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([c, v]) => (
              <span class="chip" style={{ cursor: 'default' }}>
                {c} <span class="count num">{rupees(v)}</span>
              </span>
            ))}
        </div>
      )}
      {rows.length ? (
        <div class="list">
          {rows.map((e) => (
            <div class="item">
              <span class="item__main">
                <span class="item__title" style={{ display: 'block' }}>
                  {e.category}
                  {e.note ? `: ${e.note}` : ''}
                </span>
                <span class="item__sub" style={{ display: 'block' }}>
                  {fmtDate(e.date)}, {MODE_LABEL[e.mode]}, by {e.by}
                </span>
              </span>
              <span class="num">{rupees(e.amount)}</span>
              <button
                class="icon-btn"
                type="button"
                aria-label={`Delete ${e.category} expense`}
                onClick={() => {
                  const copy = { ...e };
                  deleteExpense(e.id);
                  toast('Expense deleted', { label: 'Undo', run: () => addExpense({ date: copy.date, category: copy.category, amount: copy.amount, mode: copy.mode, note: copy.note }) });
                }}
              >
                <Icon name="trash" size={18} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <Empty>No expenses in {monthLabel(key, true)}.</Empty>
      )}
      <ExpenseSheet open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function ExpenseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]!);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [mode, setMode] = useState<PayMode>('cash');
  const [note, setNote] = useState('');
  const valid = Number(amount) > 0;
  return (
    <Sheet open={open} title="Add expense" onClose={onClose}>
      <div class="grid-2">
        <Field label="What for">
          {(id) => (
            <select id={id} class="select" value={category} onChange={(e) => setCategory(inputValue(e))}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option value={c}>{c}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Amount (₹)">
          {(id) => <input id={id} class="input" inputMode="numeric" value={amount} onInput={(e) => setAmount(inputValue(e).replace(/\D/g, ''))} />}
        </Field>
        <Field label="Date">{(id) => <input id={id} class="input" type="date" value={date} max={today()} onInput={(e) => setDate(inputValue(e))} />}</Field>
        <Choice label="Paid by" value={mode} options={(['cash', 'upi', 'card'] as PayMode[]).map((m) => ({ value: m, label: MODE_LABEL[m] }))} onChange={setMode} />
      </div>
      <Field label="Note (optional)" hint="For example: treadmill belt, October bill.">
        {(id, desc) => <input id={id} aria-describedby={desc} class="input" value={note} onInput={(e) => setNote(inputValue(e))} />}
      </Field>
      <button
        class="btn btn--primary btn--block"
        type="button"
        disabled={!valid}
        onClick={() => {
          addExpense({ category, amount: Number(amount), date, mode, note: note.trim() || undefined });
          toast(`${category} expense of ${rupees(Number(amount))} added`);
          setAmount('');
          setNote('');
          onClose();
        }}
      >
        Add expense
      </button>
    </Sheet>
  );
}

const PERIODS: [Period, string, string][] = [
  ['day', 'Day', 'Today'],
  ['week', 'Week', 'This week'],
  ['month', 'Month', 'This month'],
  ['year', 'Year', 'This year'],
  ['all', 'All time', 'Since the start'],
];
const PREV: Record<Exclude<Period, 'all'>, string> = { day: 'yesterday', week: 'last week', month: 'last month', year: 'last year' };
const CHART_TITLE: Record<Period, string> = {
  day: 'Collected each day, last 14 days',
  week: 'Collected each week, last 12 weeks',
  month: 'Collected each month, last 12 months',
  year: 'Collected each year',
  all: 'Collected each year',
};

function Change({ change, prev, period }: { change: number | null; prev: number; period: Exclude<Period, 'all'> }) {
  if (change === null) return <span class="delta">Nothing to compare with {PREV[period]} yet</span>;
  const up = change >= 0;
  const pct = Math.round(Math.abs(change) * 100);
  return (
    <span class={`delta ${up ? 'delta--up' : 'delta--down'}`}>
      <span aria-hidden="true">{up ? '▲' : '▼'}</span> {pct}% {up ? 'more' : 'less'} than {PREV[period]} by now ({rupees(prev)})
    </span>
  );
}

function Target() {
  const d = db.value!;
  const target = d.settings.monthlyTarget ?? 0;
  const [edit, setEdit] = useState(!target);
  const [value, setValue] = useState(target ? String(target) : '');
  const t = targetPace(d, target);
  const save = (e: Event) => {
    e.preventDefault();
    const n = Math.round(Number(value) || 0);
    saveSettings({ monthlyTarget: n > 0 ? n : undefined });
    setEdit(false);
    toast(n > 0 ? `Monthly target set to ${rupees(n)}` : 'Target removed');
  };
  return (
    <Section
      title={`Target for ${monthLabel(monthKey(today()), true)}`}
      aside={
        !edit && (
          <button type="button" class="linkbtn" onClick={() => setEdit(true)}>
            <Icon name="edit" size={16} /> Change
          </button>
        )
      }
    >
      {edit ? (
        <form class="panel panel--pad stack" onSubmit={save}>
          <Field label="How much do you want to collect each month? (₹)" hint="It shows as a progress bar here, with the pace you need.">
            {(fid, desc) => <input id={fid} aria-describedby={desc} class="input input--big" inputMode="numeric" value={value} onInput={(e) => setValue(inputValue(e).replace(/\D/g, ''))} />}
          </Field>
          <div class="row">
            <button class="btn btn--primary" type="submit">
              Save target
            </button>
            {target > 0 && (
              <button class="btn btn--ghost" type="button" onClick={() => setEdit(false)}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <div class="panel panel--pad stack">
          <div class="row" style={{ alignItems: 'baseline' }}>
            <span class="num" style={{ fontSize: '2rem' }}>
              {rupees(t.got)}
            </span>
            <span class="muted grow">of {rupees(target)}</span>
            <span class="num" style={{ fontSize: '1.375rem' }}>
              {Math.round(t.share * 100)}%
            </span>
          </div>
          <Meter value={t.got} max={target} label={`${rupees(t.got)} of the ${rupees(target)} target`} marker={t.pace} />
          <p class="small muted">
            {t.got >= target
              ? 'Target reached. Well done!'
              : t.daysLeft > 0
                ? `${rupees(t.left)} to go in ${plural(t.daysLeft, 'day')}: about ${rupees(t.perDayNeeded)} a day. At this pace the month ends near ${rupees(t.pace)} (the mark on the bar).`
                : `${rupees(t.left)} short on the last day of the month.`}
          </p>
        </div>
      )}
    </Section>
  );
}

function Reports() {
  const d = db.value!;
  useFontsReady();
  const params = match('/money', path.value) ?? {};
  const period: Period = (PERIODS.find(([p]) => p === params.period)?.[0] ?? 'month') as Period;
  const setPeriod = (p: Period) => go(`/money?tab=reports${p === 'month' ? '' : `&period=${p}`}`, true);
  const bars = series(d, period);
  const life = lifetime(d);
  const cmp = period === 'all' ? null : compare(d, period);
  const trend = memberTrend(d, 12);
  const months = lastMonths(12);
  const rows = months.map((k) => ({ key: k, ...monthStats(d, k) }));
  const { list } = index(d);
  const onPlan = list.filter((v) => v.status !== 'expired' && v.status !== 'noplan');
  const byPlan = new Map<string, number>();
  for (const v of onPlan) byPlan.set(v.current!.planName, (byPlan.get(v.current!.planName) ?? 0) + 1);
  const range = period === 'all' ? { from: life.first, to: today() } : { from: cmp!.from, to: today() };
  const inRange = d.payments.filter((p) => p.date >= range.from && p.date <= range.to);
  const modeTotals = { cash: 0, upi: 0, card: 0 };
  for (const p of inRange) modeTotals[p.mode] += p.amount;
  const joined = d.members.filter((m) => m.joinedOn >= range.from && m.joinedOn <= range.to).length;
  const label = PERIODS.find(([p]) => p === period)![2];

  return (
    <div class="stack">
      <div class="seg seg--wide" role="radiogroup" aria-label="Period">
        {PERIODS.map(([p, name]) => (
          <button type="button" role="radio" aria-checked={period === p} class="seg__btn" onClick={() => setPeriod(p)}>
            {name}
          </button>
        ))}
      </div>

      <div class="hero-figure panel panel--pad">
        <span class="hero-figure__label">
          {label} {period !== 'all' && period !== 'day' && <span class="muted">(from {fmtDate(cmp!.from)})</span>}
          {period === 'all' && <span class="muted">({fmtDate(life.first)} to today)</span>}
        </span>
        <span class="hero-figure__value">{rupees(period === 'all' ? life.total : cmp!.collected)}</span>
        {cmp && <Change change={cmp.change} prev={cmp.prevCollected} period={period as Exclude<Period, 'all'>} />}
        <span class="small muted">
          {period === 'all'
            ? `${plural(life.payments, 'payment')} · about ${rupees(life.perMonth)} a month${life.best ? ` · best month ${monthLabel(life.best.key, true)} (${rupees(life.best.amount)})` : ''}`
            : `${plural(cmp!.payments, 'payment')} · ${plural(joined, 'new member')}${period !== 'day' && cmp!.prevWhole ? ` · ${PREV[period as Exclude<Period, 'all'>]} in full: ${rupees(cmp!.prevWhole)}` : ''}`}
        </span>
      </div>

      <Section title={CHART_TITLE[period]}>
        <div class="panel panel--pad">
          <ColumnChart
            label={CHART_TITLE[period]}
            data={bars.map((b) => ({ label: b.label, long: b.long, value: b.collected, current: b.current, note: plural(b.payments, 'payment') }))}
            format={rupees}
            average={period !== 'year' && period !== 'all'}
          />
          <p class="small muted">The lighter bar is still running. Tap or hover over a bar to see its total.</p>
        </div>
        <details class="numbers">
          <summary>See the numbers</summary>
          <div class="table-wrap" tabIndex={0} role="region" aria-label={CHART_TITLE[period]}>
            <table class="table">
              <thead>
                <tr>
                  <th>{period === 'day' ? 'Day' : period === 'week' ? 'Week' : period === 'month' ? 'Month' : 'Year'}</th>
                  <th class="r">Collected</th>
                  <th class="r">Payments</th>
                </tr>
              </thead>
              <tbody>
                {[...bars].reverse().map((b) => (
                  <tr>
                    <td>
                      {b.long}
                      {b.current ? ' (so far)' : ''}
                    </td>
                    <td class="r">{rupees(b.collected)}</td>
                    <td class="r">{b.payments}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Section>

      {(period === 'month' || period === 'day' || period === 'week') && <Target />}

      <Section title="Members on a plan, last 12 months">
        <div class="panel panel--pad">
          <LineChart
            label="Members on a plan at the end of each month"
            data={trend.map((m) => ({ label: m.label, long: m.long, value: m.members, note: `${plural(m.joined, 'new member')} joined` }))}
            format={(v) => plural(v, 'member')}
            unit={(v) => String(Math.round(v))}
          />
          <p class="small muted">
            {trend.length > 1 && trend[trend.length - 1]!.members >= trend[0]!.members
              ? `Up from ${trend[0]!.members} a year ago. `
              : trend.length > 1
                ? `Down from ${trend[0]!.members} a year ago: time to bring people back. `
                : ''}
            New members this month: {trend[trend.length - 1]?.joined ?? 0}.
          </p>
        </div>
      </Section>

      <Section title="Income and expenses by month">
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Monthly income and expenses">
          <table class="table">
            <thead>
              <tr>
                <th>Month</th>
                <th class="r">Income</th>
                <th class="r">Expenses</th>
                <th class="r">Profit</th>
                <th class="r">New</th>
                <th class="r">Renewed</th>
                <th class="r">Not renewed</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr>
                  <td>{monthLabel(r.key, true)}</td>
                  <td class="r">{rupees(r.income)}</td>
                  <td class="r">{rupees(r.spent)}</td>
                  <td class={`r${r.profit < 0 ? ' due' : ''}`}>{rupees(r.profit)}</td>
                  <td class="r">{r.newJoins}</td>
                  <td class="r">{r.renewals}</td>
                  <td class="r">{r.notRenewed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="small muted">The current month is still running. "Not renewed" counts plans that ended that month and haven't been renewed since.</p>
      </Section>

      <div class="grid-2">
        <Section title={`Members on a plan (${onPlan.length})`}>
          <div class="list">
            {[...byPlan.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([name, n]) => (
                <div class="item" style={{ minHeight: '48px' }}>
                  <span class="grow">{name}</span>
                  <span class="num">{n}</span>
                </div>
              ))}
          </div>
        </Section>
        <Section title={`How people paid: ${label.toLowerCase()}`}>
          <div class="list">
            {(['upi', 'cash', 'card'] as PayMode[]).map((m) => (
              <div class="item" style={{ minHeight: '48px' }}>
                <span class="grow">{MODE_LABEL[m]}</span>
                <span class="num">{rupees(modeTotals[m])}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
