import { useState } from 'preact/hooks';
import { db, me, DEMO } from '../data/store';
import { can, viewOf, renewalStage, reminderSent, balanceOf, paidFor, type MemberView } from '../data/derive';
import { addNote, deleteNote, pauseMembership, usePtSession, checkIn, undoCheckIn, markReminder, deleteMemberHere, removeDeletedPayments } from '../data/actions';
import { deleteMemberCloud } from '../data/cloud';
import { Page, Section, Avatar, StatusPill, Empty, Sheet, Field, toast, WaButton, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { go, href } from '../router';
import { addDays, daysBetween, fmtDate, fmtDay, fmtTime, isoDateOf, relDays, today, fmtWeekday } from '../lib/dates';
import { fmtPhone, plural, rupees } from '../lib/format';
import { telLink } from '../lib/whatsapp';
import { firstName, memberVars, memberWa, message } from '../lib/messages';
import { TEMPLATE_LABELS, MODE_LABEL } from '../data/defaults';

type Tab = 'plan' | 'visits' | 'details' | 'notes';

export function MemberProfile({ id }: { id: string }) {
  const d = db.value!;
  const role = me.value!.role;
  const money = can(role, 'money');
  const v = viewOf(d, id);
  const [tab, setTab] = useState<Tab>('plan');
  const [pausing, setPausing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  if (!v) return <NotFound />;
  const m = v.member;

  const stage = v.daysLeft !== undefined ? renewalStage(v.daysLeft) : null;
  const sent = stage ? reminderSent(d, v, stage) : undefined;

  const doCheckIn = () => {
    const r = checkIn(m.id, 'member');
    if (r.already) toast(`${firstName(m.name)} already checked in at ${fmtTime(r.done.at)}`);
    else toast(`Checked in ${firstName(m.name)} at ${fmtTime(r.done.at)}`, { label: 'Undo', run: () => undoCheckIn(r.done.id) });
  };

  return (
    <Page
      title={m.name}
      sub={`Member no. ${m.no}`}
      backTo="/members"
      actions={
        <>
          <a class="btn btn--sm topbar__edit" href={href(`/m/${m.id}/edit`)} aria-label="Edit details">
            <Icon name="edit" size={18} /> <span class="topbar__edit-label">Edit</span>
          </a>
          {role === 'owner' && (
            <button class="icon-btn" type="button" aria-label={`Delete ${m.name}`} onClick={() => setDeleting(true)}>
              <Icon name="trash" />
            </button>
          )}
        </>
      }
    >
      <div class="row" style={{ gap: '16px', alignItems: 'center' }}>
        <Avatar member={m} size="lg" />
        <div class="grow stack" style={{ gap: '6px' }}>
          <div class="row">
            <StatusPill status={v.status} />
            {m.health.injuries || m.health.bp || m.health.diabetes || m.health.heart ? (
              <span class="pill pill--expiring">Health note</span>
            ) : null}
          </div>
          <a href={telLink(m.phone)} class="num" style={{ fontSize: '1.25rem', color: 'inherit', textDecoration: 'none' }}>
            {fmtPhone(m.phone)}
          </a>
          <span class="small muted">
            Joined {fmtDate(m.joinedOn)}, {m.batch === 'any' ? 'any time' : `${m.batch} batch`}
          </span>
        </div>
      </div>

      <div class="row">
        <button class="btn btn--primary" type="button" onClick={doCheckIn}>
          <Icon name="door" size={18} /> Check in
        </button>
        <a class="btn" href={telLink(m.phone)}>
          <Icon name="phone" size={18} /> Call
        </a>
        <WaButton href={memberWa(m, `Hi ${firstName(m.name)}, `)} />
      </div>

      <Plate v={v} />

      {money && (
        <div class="row">
          <a class="btn btn--primary" href={href(`/m/${m.id}/plan`)}>
            <Icon name="refresh" size={18} /> {v.memberships.length ? 'Renew' : 'Start a plan'}
          </a>
          {v.current && v.status !== 'expired' && (
            <button class="btn" type="button" onClick={() => setPausing(true)}>
              <Icon name="pause" size={18} /> Pause
            </button>
          )}
          <a class="btn" href={href(`/m/${m.id}/pt`)}>
            <Icon name="dumbbell" size={18} /> Personal training
          </a>
        </div>
      )}

      {money && stage && v.lastEnd && (
        <div class={`panel panel--pad stack${v.daysLeft! < 0 ? ' tile--alert' : ''}`} style={{ position: 'relative' }}>
          <div>
            <strong>{TEMPLATE_LABELS[stage]}</strong>
            <p class="small muted">
              {sent ? `Reminder sent ${fmtDay(isoDateOf(sent.at))} by ${sent.by}.` : 'Send the renewal reminder on WhatsApp.'}
            </p>
          </div>
          <div class="row">
            <WaButton
              href={memberWa(m, message(d, stage, memberVars(v)))}
              label={sent ? 'Send again' : 'Send reminder'}
              onSent={() => markReminder(m.id, v.lastEnd!, stage)}
            />
          </div>
        </div>
      )}

      {money && v.balance > 0 && (
        <div class="panel panel--pad stack tile--alert" style={{ position: 'relative' }}>
          <div class="row">
            <span class="grow">Still to pay</span>
            <span class="num due" style={{ fontSize: '1.75rem' }}>
              {rupees(v.balance)}
            </span>
          </div>
          <div class="row">
            <a class="btn btn--primary" href={href(`/m/${m.id}/pay`)}>
              <Icon name="rupee" size={18} /> Take payment
            </a>
            <WaButton
              href={memberWa(m, message(d, 'dues', { ...memberVars(v), amount: v.balance.toLocaleString('en-IN') }))}
              label="Remind on WhatsApp"
            />
          </div>
        </div>
      )}

      <div class="tabs" role="tablist" aria-label="Member">
        {(
          [
            ['plan', money ? 'Plans and payments' : 'Plans'],
            ['visits', 'Visits'],
            ['details', 'Details and health'],
            ['notes', `Notes${m.notes.length ? ` (${m.notes.length})` : ''}`],
          ] as [Tab, string][]
        ).map(([t, label]) => (
          <button type="button" role="tab" class="tab" aria-selected={tab === t} id={`tab-${t}`} aria-controls={`panel-${t}`} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} class="stack">
        {tab === 'plan' && <PlansTab v={v} money={money} />}
        {tab === 'visits' && <VisitsTab v={v} />}
        {tab === 'details' && <DetailsTab v={v} />}
        {tab === 'notes' && <NotesTab v={v} />}
      </div>

      {v.current && <PauseSheet open={pausing} onClose={() => setPausing(false)} v={v} />}
      {deleting && <DeleteSheet v={v} onClose={() => setDeleting(false)} />}
    </Page>
  );
}

function Plate({ v }: { v: MemberView }) {
  if (!v.current || v.daysLeft === undefined) {
    return (
      <div class="plate">
        <div class="plate__days">0</div>
        <div>
          <strong>No plan yet</strong>
          <p class="small muted">Start a plan to give them a membership.</p>
        </div>
      </div>
    );
  }
  const big = v.status === 'paused' ? daysBetween(today(), v.pausedTill!) + 1 : Math.abs(v.daysLeft);
  const unit = v.status === 'paused' ? 'days paused' : v.daysLeft < 0 ? 'days ago' : v.daysLeft === 1 ? 'day left' : 'days left';
  return (
    <div class={`plate plate--${v.status}`}>
      <div class="plate__days">
        {big}
        <small>{unit}</small>
      </div>
      <div class="stack" style={{ gap: '2px' }}>
        <strong>
          {v.current.planName} plan{v.memberships.length > 1 ? `, renewal ${v.memberships.length - 1}` : ''}
        </strong>
        <span class="small">
          {fmtDate(v.current.start)} to {fmtDate(v.lastEnd)}
        </span>
        {v.status === 'paused' && <span class="small muted">Paused till {fmtDate(v.pausedTill)}; the end date has moved later to match.</span>}
        {v.status === 'expired' && <span class="small due">Ended {relDays(v.daysLeft)}</span>}
      </div>
    </div>
  );
}

function PlansTab({ v, money }: { v: MemberView; money: boolean }) {
  const d = db.value!;
  const payments = d.payments.filter((p) => p.memberId === v.member.id).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      {v.pt.length > 0 && (
        <Section title="Personal training">
          <div class="list">
            {v.pt.map((p) => {
              const left = p.sessions - p.used.length;
              const usedToday = p.used.includes(today());
              return (
                <div class="item item--stack">
                  <Icon name="dumbbell" />
                  <span class="item__main">
                    <span class="item__title" style={{ display: 'block' }}>
                      {p.used.length} of {p.sessions} sessions used
                    </span>
                    <span class="item__sub" style={{ display: 'block' }}>
                      Started {fmtDate(p.start)}
                      {money && `, ${rupees(p.price)}${balanceOf(d, p) > 0 ? `, ${rupees(balanceOf(d, p))} due` : ', paid'}`}
                    </span>
                  </span>
                  <span class="item__actions">
                    {usedToday ? (
                      <button class="btn btn--sm" type="button" onClick={() => usePtSession(p.id, true)}>
                        Undo today
                      </button>
                    ) : (
                      <button
                        class="btn btn--sm btn--primary"
                        type="button"
                        disabled={left <= 0}
                        onClick={() => {
                          usePtSession(p.id);
                          toast(`Session marked. ${plural(left - 1, 'session')} left.`);
                        }}
                      >
                        Mark today's session
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      <Section title="Plans">
        {v.memberships.length ? (
          <div class="list">
            {[...v.memberships].reverse().map((ms) => {
              const paid = paidFor(d, ms.id);
              const owed = Math.max(0, ms.price - paid);
              return (
                <div class={`item${money && owed > 0 ? ' item--alert' : ''}`}>
                  <span class="item__main">
                    <span class="item__title" style={{ display: 'block' }}>
                      {ms.planName}: {fmtDate(ms.start)} to {fmtDate(ms.end)}
                    </span>
                    <span class="item__sub" style={{ display: 'block', whiteSpace: 'normal' }}>
                      {money && (ms.discount ? `${rupees(ms.price)} after ${ms.discount.label}${ms.discount.reason ? ` (${ms.discount.reason})` : ''}` : rupees(ms.price))}
                      {ms.pauses.map((p) => ` Paused ${fmtDay(p.from)} to ${fmtDay(p.to)}: ${p.reason}.`)}
                    </span>
                  </span>
                  {money && <span class={`num ${owed > 0 ? 'due' : 'muted'}`}>{owed > 0 ? `${rupees(owed)} due` : 'Paid'}</span>}
                </div>
              );
            })}
          </div>
        ) : (
          <Empty>No plans yet.</Empty>
        )}
      </Section>

      {money && (
        <Section title="Payments">
          {payments.length ? (
            <div class="list">
              {payments.map((p) => (
                <a class="item" href={href(`/receipt/${p.id}`)}>
                  <Icon name="receipt" />
                  <span class="item__main">
                    <span class="item__title" style={{ display: 'block' }}>
                      {p.for.label}
                    </span>
                    <span class="item__sub" style={{ display: 'block' }}>
                      {fmtDate(p.date)}, {MODE_LABEL[p.mode]}, {p.receiptNo}
                    </span>
                  </span>
                  <span class="num">{rupees(p.amount)}</span>
                </a>
              ))}
            </div>
          ) : (
            <Empty>No payments yet.</Empty>
          )}
        </Section>
      )}
    </>
  );
}

function VisitsTab({ v }: { v: MemberView }) {
  const visits = db.value!.checkins.filter((c) => c.kind === 'member' && c.personId === v.member.id).sort((a, b) => b.at.localeCompare(a.at));
  const last = visits[0];
  return (
    <>
      <div class="tiles">
        <div class="tile">
          <span class="tile__label">Last 30 days</span>
          <span class="tile__value">{v.visits30}</span>
          <span class="tile__foot">visits</span>
        </div>
        <div class={`tile${last && daysBetween(isoDateOf(last.at), today()) >= db.value!.settings.inactiveDays ? ' tile--alert' : ''}`}>
          <span class="tile__label">Last visit</span>
          <span class="tile__value" style={{ fontSize: '1.5rem' }}>
            {last ? relDays(-daysBetween(isoDateOf(last.at), today())) : 'Never'}
          </span>
          {last && <span class="tile__foot">{fmtTime(last.at)}</span>}
        </div>
      </div>
      {visits.length ? (
        <div class="list">
          {visits.slice(0, 20).map((c) => (
            <div class="item" style={{ minHeight: '48px' }}>
              <span class="grow">{fmtWeekday(c.date)}</span>
              <span class="num muted">{fmtTime(c.at)}</span>
            </div>
          ))}
        </div>
      ) : (
        <Empty>No visits yet.</Empty>
      )}
    </>
  );
}

function DetailsTab({ v }: { v: MemberView }) {
  const m = v.member;
  const h = m.health;
  const conditions = [h.bp && 'Blood pressure', h.diabetes && 'Diabetes', h.heart && 'Heart condition'].filter(Boolean).join(', ');
  return (
    <>
      <Section title="Details">
        <dl class="facts panel panel--pad">
          <dt>Phone</dt>
          <dd>{fmtPhone(m.phone)}</dd>
          <dt>Gender</dt>
          <dd>{m.gender ? m.gender[0]!.toUpperCase() + m.gender.slice(1) : 'Not given'}</dd>
          <dt>Birthday</dt>
          <dd>{m.dob ? fmtDate(m.dob) : 'Not given'}</dd>
          <dt>Address</dt>
          <dd>{m.address || 'Not given'}</dd>
          <dt>Emergency contact</dt>
          <dd>{m.emergencyName ? `${m.emergencyName}${m.emergencyPhone ? `, ${fmtPhone(m.emergencyPhone)}` : ''}` : 'Not given'}</dd>
          <dt>ID proof</dt>
          <dd>{m.idType ? `${m.idType}${m.idNumber ? `, ending ${m.idNumber.slice(-4)}` : ''}` : 'Not given'}</dd>
          <dt>Goal</dt>
          <dd>{m.goal || 'Not given'}</dd>
          <dt>Batch</dt>
          <dd>{m.batch === 'any' ? 'Any time' : m.batch === 'morning' ? 'Morning' : 'Evening'}</dd>
        </dl>
      </Section>
      <Section title="Health">
        <dl class="facts panel panel--pad">
          <dt>Injuries</dt>
          <dd>{h.injuries || 'None given'}</dd>
          <dt>Conditions</dt>
          <dd>{conditions || 'None given'}</dd>
          {h.other && (
            <>
              <dt>Other</dt>
              <dd>{h.other}</dd>
            </>
          )}
          <dt>Doctor's note</dt>
          <dd>{h.doctorNote ? 'Given' : 'Not given'}</dd>
          <dt>Consent</dt>
          <dd>{m.consentAt ? `Agreed on ${fmtDate(isoDateOf(m.consentAt))}` : <span class="due">Not recorded yet</span>}</dd>
        </dl>
      </Section>
    </>
  );
}

function NotesTab({ v }: { v: MemberView }) {
  const [text, setText] = useState('');
  const mine = me.value!;
  return (
    <>
      <form
        class="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          addNote(v.member.id, text);
          setText('');
          toast('Note added');
        }}
      >
        <Field label="Add a note" hint="For staff only, for example an injury or a training change.">
          {(id, desc) => <textarea id={id} aria-describedby={desc} class="textarea" value={text} onInput={(e) => setText(inputValue(e))} />}
        </Field>
        <div class="form__actions">
          <button class="btn btn--primary" type="submit" disabled={!text.trim()}>
            Add note
          </button>
        </div>
      </form>
      {v.member.notes.length ? (
        <div class="list">
          {v.member.notes.map((n) => (
            <div class="item">
              <span class="item__main">
                <span style={{ display: 'block', whiteSpace: 'pre-wrap' }}>{n.text}</span>
                <span class="item__sub" style={{ display: 'block' }}>
                  {n.by}, {fmtDate(isoDateOf(n.at))}
                </span>
              </span>
              {(mine.role === 'owner' || n.by === mine.name) && (
                <button class="icon-btn" type="button" aria-label="Delete note" onClick={() => deleteNote(v.member.id, n.id)}>
                  <Icon name="trash" size={18} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty>No notes yet.</Empty>
      )}
    </>
  );
}

function PauseSheet({ open, onClose, v }: { open: boolean; onClose: () => void; v: MemberView }) {
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(addDays(today(), 13));
  const [reason, setReason] = useState('');
  const days = daysBetween(from, to) + 1;
  const valid = days >= 1 && days <= 90 && reason.trim().length > 1;
  return (
    <Sheet open={open} title="Pause membership" onClose={onClose}>
      <p class="small muted">The end date moves later by the days paused, so the member doesn't lose any days.</p>
      <div class="grid-2">
        <Field label="From">{(id) => <input id={id} class="input" type="date" value={from} onInput={(e) => setFrom(inputValue(e))} />}</Field>
        <Field label="To">{(id) => <input id={id} class="input" type="date" value={to} min={from} onInput={(e) => setTo(inputValue(e))} />}</Field>
      </div>
      <Field label="Reason" hint="For example: illness, travel, exams.">
        {(id, desc) => <input id={id} aria-describedby={desc} class="input" value={reason} onInput={(e) => setReason(inputValue(e))} />}
      </Field>
      <p>
        {days >= 1 ? (
          <>
            Pausing <strong>{plural(days, 'day')}</strong>. New end date: <strong>{fmtDate(addDays(v.lastEnd!, days))}</strong>
          </>
        ) : (
          <span class="due">The end of the pause must be after the start.</span>
        )}
      </p>
      <button
        class="btn btn--primary btn--block"
        type="button"
        disabled={!valid}
        onClick={() => {
          pauseMembership(v.current!.id, from, to, reason);
          toast(`Paused for ${plural(days, 'day')}`);
          onClose();
        }}
      >
        Pause membership
      </button>
    </Sheet>
  );
}

/** Owner only: delete a member for good. Payments stay as "Deleted member" unless the owner removes them too. */
function DeleteSheet({ v, onClose }: { v: MemberView; onClose: () => void }) {
  const d = db.value!;
  const m = v.member;
  const payments = d.payments.filter((p) => p.memberId === m.id);
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const [removePayments, setRemovePayments] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const ready = typed.trim().toUpperCase() === 'DELETE';
  const name = firstName(m.name);

  const remove = async () => {
    setBusy(true);
    setProblem('');
    try {
      let warnings: string[] = [];
      if (DEMO) deleteMemberHere(m.id, removePayments);
      else warnings = await deleteMemberCloud(m.id, removePayments);
      go('/members', true);
      if (warnings.length) toast(`${m.name} deleted. ${warnings[0]}`);
      else if (payments.length && !removePayments)
        toast(`${m.name} deleted. Their payments stay as "Deleted member".`, {
          label: 'Remove payments too',
          run: () => {
            const n = removeDeletedPayments(m.id);
            toast(`${plural(n, 'payment', 'payments')} removed`);
          },
        });
      else toast(`${m.name} deleted`);
    } catch (e) {
      setProblem((e as Error).message || 'Could not delete. Try again.');
      setBusy(false);
    }
  };

  return (
    <Sheet open title={`Delete ${m.name}?`} onClose={onClose}>
      <div class="stack">
        <p>
          This removes {name}'s details, photo, health answers, notes, plans, visits and greeting ticks, from every phone. It can't be undone in the app.
        </p>
        <p class="panel panel--pad small">
          <strong>Has {name} just left the gym?</strong> You don't need to delete them. When a plan ends they stay as a past member, for festival greetings and offers to come back.
        </p>
        {payments.length > 0 && (
          <div class="stack" role="radiogroup" aria-label="Their payments">
            <label class="choice">
              <input type="radio" name="del-pay" checked={!removePayments} onChange={() => setRemovePayments(false)} />
              <span>
                <strong>
                  Keep their {plural(payments.length, 'payment', 'payments')} ({rupees(total)}) as "Deleted member"
                </strong>
                <span class="small muted" style={{ display: 'block' }}>
                  Recommended. Income reports and receipt numbers stay right. Their name and number are removed.
                </span>
              </span>
            </label>
            <label class="choice">
              <input type="radio" name="del-pay" checked={removePayments} onChange={() => setRemovePayments(true)} />
              <span>
                <strong>Remove their payments too</strong>
                <span class="small muted" style={{ display: 'block' }}>
                  Income reports go down by {rupees(total)}.
                </span>
              </span>
            </label>
          </div>
        )}
        <Field label="Type DELETE to confirm">
          {(fid) => <input id={fid} class="input" autocomplete="off" autocapitalize="characters" value={typed} onInput={(e) => setTyped(inputValue(e))} />}
        </Field>
        {!DEMO && !navigator.onLine && <p class="small due">Deleting needs the internet. Try again when this phone is online.</p>}
        {problem && (
          <p class="small due" role="alert">
            {problem}
          </p>
        )}
        <div class="row">
          <button class="btn btn--danger" type="button" disabled={!ready || busy || (!DEMO && !navigator.onLine)} onClick={() => void remove()}>
            <Icon name="trash" size={18} /> {busy ? 'Deleting…' : 'Delete for good'}
          </button>
          <button class="btn btn--ghost" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function NotFound() {
  return (
    <Page title="Not found" backTo="/">
      <Empty>
        <p>This page doesn't exist, or the record was removed.</p>
        <a class="btn" href={href('/')}>
          Go home
        </a>
      </Empty>
    </Page>
  );
}
