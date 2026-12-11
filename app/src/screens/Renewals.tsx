import { useState } from 'preact/hooks';
import { db, me } from '../data/store';
import { index, balanceOf, renewalStage, reminderSent, DUE_SOON_DAYS, type MemberView } from '../data/derive';
import { dueByOf } from '../data/notices';
import { markReminder, clearDues } from '../data/actions';
import { Page, Avatar, Empty, WaButton, Sheet, toast } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { href, path, match, go } from '../router';
import { daysBetween, fmtDay, isoDateOf, relDays, today } from '../lib/dates';
import { rupees, plural } from '../lib/format';
import { memberVars, memberWa, message } from '../lib/messages';
import { telLink } from '../lib/whatsapp';
import { TEMPLATE_LABELS } from '../data/defaults';

type Tab = 'today' | 'soon' | 'ended';

export function Renewals() {
  const d = db.value!;
  const tab: Tab = (match('/renewals', path.value)?.tab as Tab) || 'today';
  const { list } = index(d);
  const today0 = list.filter((v) => v.daysLeft === 0);
  const soon = list.filter((v) => v.daysLeft !== undefined && v.daysLeft >= 1 && v.daysLeft <= DUE_SOON_DAYS).sort((a, b) => a.daysLeft! - b.daysLeft!);
  const ended = list.filter((v) => v.daysLeft !== undefined && v.daysLeft < 0 && v.daysLeft >= -30).sort((a, b) => b.daysLeft! - a.daysLeft!);
  const rows = tab === 'today' ? today0 : tab === 'soon' ? soon : ended;
  return (
    <Page title="Renewals" sub="Remind on WhatsApp, then renew at the desk">
      <div class="tabs" role="tablist" aria-label="Renewals">
        <button type="button" role="tab" class="tab" aria-selected={tab === 'today'} onClick={() => go('/renewals', true)}>
          Ends today ({today0.length})
        </button>
        <button type="button" role="tab" class="tab" aria-selected={tab === 'soon'} onClick={() => go('/renewals?tab=soon', true)}>
          Next {DUE_SOON_DAYS} days ({soon.length})
        </button>
        <button type="button" role="tab" class="tab" aria-selected={tab === 'ended'} onClick={() => go('/renewals?tab=ended', true)}>
          Ended in last 30 days ({ended.length})
        </button>
      </div>
      {rows.length ? (
        <div class="list" role="tabpanel">
          {rows.map((v) => (
            <RenewalRow v={v} />
          ))}
        </div>
      ) : (
        <Empty>{tab === 'today' ? 'No plans end today.' : tab === 'soon' ? `No plans end in the next ${DUE_SOON_DAYS} days.` : 'No plan ended in the last 30 days.'}</Empty>
      )}
      <p class="small muted">
        The message changes with the timing: 5 days before, 3 days before, on the last day, and after it ends. Edit the wording in Settings.
      </p>
    </Page>
  );
}

function RenewalRow({ v }: { v: MemberView }) {
  const d = db.value!;
  const stage = renewalStage(v.daysLeft!)!;
  const sent = reminderSent(d, v, stage);
  return (
    <div class={`item item--stack${v.daysLeft! < 0 ? ' item--alert' : ''}`}>
      <Avatar member={v.member} />
      <a class="item__main" href={href(`/m/${v.member.id}`)} style={{ color: 'inherit', textDecoration: 'none' }}>
        <span class="item__title" style={{ display: 'block' }}>
          {v.member.name}
        </span>
        <span class="item__sub" style={{ display: 'block' }}>
          {v.current?.planName}, {v.daysLeft! < 0 ? 'ended' : 'ends'} {fmtDay(v.lastEnd)} ({relDays(v.daysLeft!)})
          {v.balance > 0 && <span class="due">, {rupees(v.balance)} due</span>}
        </span>
        <span class="item__sub" style={{ display: 'block' }}>
          {sent ? (
            <span style={{ color: 'var(--good)' }}>
              <Icon name="check" size={14} /> {TEMPLATE_LABELS[stage]} sent {fmtDay(isoDateOf(sent.at))}
            </span>
          ) : (
            `Next: ${TEMPLATE_LABELS[stage].toLowerCase()}`
          )}
        </span>
      </a>
      <span class="item__actions">
        <a class="icon-btn" href={telLink(v.member.phone)} aria-label={`Call ${v.member.name}`}>
          <Icon name="phone" size={20} />
        </a>
        <WaButton
          small
          href={memberWa(v.member, message(d, stage, memberVars(v)))}
          label={sent ? 'Again' : 'Remind'}
          onSent={() => markReminder(v.member.id, v.lastEnd!, stage)}
        />
        <a class="btn btn--sm btn--primary" href={href(`/m/${v.member.id}/plan`)}>
          Renew
        </a>
      </span>
    </div>
  );
}

type DueSort = 'oldest' | 'newest' | 'biggest';
const OLD_DAYS = 90;

export function Dues() {
  const d = db.value!;
  const day = today();
  const owner = me.value?.role === 'owner';
  const [sort, setSort] = useState<DueSort>('oldest');
  const [onlyOld, setOnlyOld] = useState(false);
  const [clearing, setClearing] = useState(false);
  // Each member's oldest unpaid plan decides how old the due is.
  const all = index(d)
    .list.filter((v) => v.balance > 0)
    .map((v) => {
      const owing = v.memberships.filter((ms) => balanceOf(d, ms) > 0).sort((a, b) => a.start.localeCompare(b.start));
      const since = owing[0]?.start ?? v.current?.start ?? day;
      return { v, since, age: daysBetween(since, day), ids: owing.filter((ms) => daysBetween(ms.start, day) > OLD_DAYS).map((ms) => ms.id) };
    });
  const old = all.filter((x) => x.age > OLD_DAYS);
  const oldAmount = all.reduce((s, x) => s + x.v.memberships.filter((ms) => x.ids.includes(ms.id)).reduce((a, ms) => a + balanceOf(d, ms), 0), 0);
  const rows = (onlyOld ? old : all).sort((a, b) =>
    sort === 'biggest' ? b.v.balance - a.v.balance : sort === 'newest' ? a.since.localeCompare(b.since) * -1 : a.since.localeCompare(b.since),
  );
  const total = rows.reduce((s, x) => s + x.v.balance, 0);
  return (
    <Page title="Dues" sub={all.length ? `${plural(rows.length, 'member')} owe ${rupees(total)}` : 'Nothing pending'}>
      {all.length > 0 && (
        <div class="stack">
          <div class="chips" role="group" aria-label="Order">
            {([['oldest', 'Oldest first'], ['newest', 'Newest first'], ['biggest', 'Biggest amount']] as [DueSort, string][]).map(([id, label]) => (
              <button type="button" class="chip" aria-pressed={sort === id} onClick={() => setSort(id)}>
                {label}
              </button>
            ))}
            <button type="button" class="chip" aria-pressed={onlyOld} onClick={() => setOnlyOld(!onlyOld)}>
              3 months or older<span class="count">{old.length}</span>
            </button>
          </div>
          {owner && old.length > 0 && (
            <button type="button" class="btn btn--sm" onClick={() => setClearing(true)}>
              Clear dues older than 3 months ({old.length}, {rupees(oldAmount)})
            </button>
          )}
        </div>
      )}
      {rows.length ? (
        <div class="list">
          {rows.map(({ v, since }) => (
            <div class="item item--stack item--alert">
              <Avatar member={v.member} />
              <a class="item__main" href={href(`/m/${v.member.id}`)} style={{ color: 'inherit', textDecoration: 'none' }}>
                <span class="item__title" style={{ display: 'block' }}>
                  {v.member.name}
                </span>
                <span class="item__sub" style={{ display: 'block' }}>
                  <span class="due num">{rupees(v.balance)}</span> due on {v.current?.planName ?? 'their plan'}, plan from {fmtDay(since)}
                  {(() => {
                    const by = dueByOf(d, v);
                    if (!by) return null;
                    const n = daysBetween(day, by);
                    return <span class={n < 0 ? 'due' : n <= DUE_SOON_DAYS ? 'soon' : ''}> · {n < 0 ? `was due ${fmtDay(by)}` : `by ${fmtDay(by)}`}</span>;
                  })()}
                </span>
              </a>
              <span class="item__actions">
                <WaButton
                  small
                  href={memberWa(v.member, message(d, 'dues', { ...memberVars(v), amount: v.balance.toLocaleString('en-IN') }))}
                  label="Remind"
                />
                <a class="btn btn--sm btn--primary" href={href(`/m/${v.member.id}/pay`)}>
                  Take payment
                </a>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <Empty>{all.length ? 'No dues older than 3 months.' : 'Everyone has paid in full.'}</Empty>
      )}
      <Sheet open={clearing} title="Clear old dues?" onClose={() => setClearing(false)}>
        <p>
          This clears {rupees(oldAmount)} still owed on plans that started more than 3 months ago ({plural(old.length, 'member')}). Each plan's price comes down to what was paid, and a note is left on the member. Money already received stays in the sales.
        </p>
        <div class="row">
          <button type="button" class="btn" onClick={() => setClearing(false)}>
            Keep them
          </button>
          <button
            type="button"
            class="btn btn--danger"
            onClick={() => {
              const r = clearDues(old.flatMap((x) => x.ids));
              setClearing(false);
              toast(`Cleared ${rupees(r.amount)} on ${plural(r.cleared, 'plan')}`);
            }}
          >
            Clear {rupees(oldAmount)}
          </button>
        </div>
      </Sheet>
    </Page>
  );
}
