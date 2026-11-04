import { db } from '../data/store';
import { index, renewalStage, reminderSent, DUE_SOON_DAYS, type MemberView } from '../data/derive';
import { dueByOf } from '../data/notices';
import { markReminder } from '../data/actions';
import { Page, Avatar, Empty, WaButton } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { href, path, match, go } from '../router';
import { daysBetween, fmtDay, isoDateOf, relDays, today } from '../lib/dates';
import { rupees, plural } from '../lib/format';
import { memberVars, memberWa, message } from '../lib/messages';
import { telLink } from '../lib/whatsapp';
import { TEMPLATE_LABELS } from '../data/defaults';

type Tab = 'soon' | 'ended';

export function Renewals() {
  const d = db.value!;
  const tab: Tab = (match('/renewals', path.value)?.tab as Tab) || 'soon';
  const { list } = index(d);
  const soon = list.filter((v) => v.daysLeft !== undefined && v.daysLeft >= 0 && v.daysLeft <= DUE_SOON_DAYS).sort((a, b) => a.daysLeft! - b.daysLeft!);
  const ended = list.filter((v) => v.daysLeft !== undefined && v.daysLeft < 0 && v.daysLeft >= -30).sort((a, b) => b.daysLeft! - a.daysLeft!);
  const rows = tab === 'soon' ? soon : ended;
  return (
    <Page title="Renewals" sub="Remind on WhatsApp, then renew at the desk">
      <div class="tabs" role="tablist" aria-label="Renewals">
        <button type="button" role="tab" class="tab" aria-selected={tab === 'soon'} onClick={() => go('/renewals', true)}>
          Ending in {DUE_SOON_DAYS} days ({soon.length})
        </button>
        <button type="button" role="tab" class="tab" aria-selected={tab === 'ended'} onClick={() => go('/renewals?tab=ended', true)}>
          Ended in the last 30 days ({ended.length})
        </button>
      </div>
      {rows.length ? (
        <div class="list" role="tabpanel">
          {rows.map((v) => (
            <RenewalRow v={v} />
          ))}
        </div>
      ) : (
        <Empty>{tab === 'soon' ? `No plans end in the next ${DUE_SOON_DAYS} days.` : 'Nobody lapsed in the last 30 days.'}</Empty>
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

export function Dues() {
  const d = db.value!;
  const day = today();
  // Late first, then by the promised date, then the rest by amount.
  const rows = index(d)
    .list.filter((v) => v.balance > 0)
    .map((v) => ({ v, by: dueByOf(d, v) }))
    .sort((a, b) => (a.by ?? '9999').localeCompare(b.by ?? '9999') || b.v.balance - a.v.balance)
    .map((x) => x.v);
  const total = rows.reduce((s, v) => s + v.balance, 0);
  return (
    <Page title="Dues" sub={rows.length ? `${plural(rows.length, 'member')} owe ${rupees(total)}` : 'Nothing pending'}>
      {rows.length ? (
        <div class="list">
          {rows.map((v) => (
            <div class="item item--stack item--alert">
              <Avatar member={v.member} />
              <a class="item__main" href={href(`/m/${v.member.id}`)} style={{ color: 'inherit', textDecoration: 'none' }}>
                <span class="item__title" style={{ display: 'block' }}>
                  {v.member.name}
                </span>
                <span class="item__sub" style={{ display: 'block' }}>
                  <span class="due num">{rupees(v.balance)}</span> due on {v.current?.planName ?? 'their plan'}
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
        <Empty>Everyone has paid in full.</Empty>
      )}
    </Page>
  );
}
