import { useEffect, useState } from 'preact/hooks';
import { db, me, DEMO } from '../data/store';
import { can, viewOf, renewalStage, reminderSent, balanceOf, paidFor, type MemberView } from '../data/derive';
import { addNote, deleteNote, pauseMembership, usePtSession, checkIn, undoCheckIn, markReminder, deleteMemberHere, removePlan, editPlan } from '../data/actions';
import { deleteMemberCloud } from '../data/cloud';
import { Page, Section, Avatar, StatusPill, Empty, Sheet, Field, toast, WaButton, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import type { Membership } from '../data/types';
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
  const [more, setMore] = useState(false);
  const [zoom, setZoom] = useState(false);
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
        {m.photo ? (
          <button type="button" class="avatar-btn" aria-label={`Show ${m.name}'s photo bigger`} onClick={() => setZoom(true)}>
            <Avatar member={m} size="lg" />
          </button>
        ) : (
          <Avatar member={m} size="lg" />
        )}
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
          <a class="btn" href={href(`/m/${m.id}/pt`)}>
            <Icon name="dumbbell" size={18} /> Personal training
          </a>
          {v.current && v.status !== 'expired' && (
            <button class="btn btn--ghost btn--sm" type="button" onClick={() => setMore(true)}>
              More
            </button>
          )}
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
      <Sheet open={more} title="More" onClose={() => setMore(false)}>
        <div class="stack">
          <button
            class="btn"
            type="button"
            onClick={() => {
              setMore(false);
              setPausing(true);
            }}
          >
            <Icon name="pause" size={18} /> Pause membership
          </button>
          <p class="small muted" style={{ margin: 0 }}>
            For when the member is away (travel, illness). The end date moves later by the days paused.
          </p>
        </div>
      </Sheet>
      {zoom && m.photo && <PhotoViewer name={m.name} src={m.photo} onClose={() => setZoom(false)} />}
      {deleting && <DeleteSheet v={v} onClose={() => setDeleting(false)} />}
    </Page>
  );
}

/** Full-size photo. Tap anywhere, or press Escape, to close. Owner and staff both see it. */
function PhotoViewer({ name, src, onClose }: { name: string; src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div class="lightbox" role="dialog" aria-modal="true" aria-label={`${name}'s photo`} onClick={onClose}>
      <img src={src} alt={`${name}`} />
      <button type="button" class="icon-btn lightbox__close" aria-label="Close photo" onClick={onClose}>
        <Icon name="x" />
      </button>
    </div>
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
                      {ms.note && <span style={{ display: 'block' }}>{ms.note}</span>}
                    </span>
                  </span>
                  {money && <span class={`num ${owed > 0 ? 'due' : 'muted'}`}>{owed > 0 ? `${rupees(owed)} due` : 'Paid'}</span>}
                  {me.value?.role === 'owner' && <PlanMenu ms={ms} paid={paid} />}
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

/** Owner only: remove a plan that was started by mistake, with the payments taken on it. */
function PlanMenu({ ms, paid }: { ms: Membership; paid: number }) {
  const [which, setWhich] = useState<'' | 'menu' | 'edit' | 'freeze' | 'delete'>('');
  const label = `${ms.planName}: ${fmtDate(ms.start)} to ${fmtDate(ms.end)}`;
  const close = () => setWhich('');
  return (
    <>
      <button class="icon-btn" type="button" aria-label={`Options for ${label}`} aria-haspopup="menu" onClick={() => setWhich('menu')}>
        <Icon name="more" size={20} />
      </button>
      <Sheet open={which === 'menu'} title={ms.planName} onClose={close}>
        <div class="stack">
          <button class="btn btn--block" type="button" onClick={() => setWhich('edit')}>
            <Icon name="edit" size={18} /> Edit plan
          </button>
          <button class="btn btn--block" type="button" onClick={() => setWhich('freeze')}>
            <Icon name="snow" size={18} /> Freeze
          </button>
          <button class="btn btn--block" type="button" onClick={() => setWhich('delete')}>
            <Icon name="trash" size={18} /> Delete plan
          </button>
        </div>
      </Sheet>
      <EditPlan ms={ms} paid={paid} open={which === 'edit'} onClose={close} />
      <FreezePlan ms={ms} open={which === 'freeze'} onClose={close} />
      <RemovePlan id={ms.id} label={label} paid={paid} open={which === 'delete'} onClose={close} />
    </>
  );
}

/** Owner only: freeze one plan for a stretch of days; its end date moves later by the days frozen. */
function FreezePlan({ ms, open, onClose }: { ms: Membership; open: boolean; onClose: () => void }) {
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(addDays(today(), 13));
  const [reason, setReason] = useState('');
  const days = daysBetween(from, to) + 1;
  const valid = days >= 1 && days <= 90 && reason.trim().length > 1;
  return (
    <Sheet open={open} title="Freeze this plan" onClose={onClose}>
      <p class="small muted">The end date moves later by the days frozen, so the member doesn't lose any days.</p>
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
            Freezing <strong>{plural(days, 'day')}</strong>. New end date: <strong>{fmtDate(addDays(ms.end, days))}</strong>
          </>
        ) : (
          <span class="due">The end of the freeze must be after the start.</span>
        )}
      </p>
      <button
        class="btn btn--primary btn--block"
        type="button"
        disabled={!valid}
        onClick={() => {
          pauseMembership(ms.id, from, to, reason);
          toast(`Frozen for ${plural(days, 'day')}`);
          onClose();
        }}
      >
        Freeze plan
      </button>
    </Sheet>
  );
}

function EditPlan({ ms, paid, open, onClose }: { ms: Membership; paid: number; open: boolean; onClose: () => void }) {
  const setOpen = (o: boolean) => {
    if (!o) onClose();
  };
  const [name, setName] = useState('');
  const [end, setEnd] = useState('');
  const [mode, setMode] = useState<'percent' | 'amount'>('amount');
  const [value, setValue] = useState('');
  const [comment, setComment] = useState('');
  // Fill the form with the plan's current details each time the pop-up opens.
  useEffect(() => {
    if (!open) return;
    setName(ms.planName);
    setEnd(ms.end);
    setMode(ms.discount?.percent ? 'percent' : 'amount');
    setValue(ms.discount ? String(ms.discount.percent ?? ms.discount.amount) : '');
    setComment(ms.note ?? '');
  }, [open]);
  const base = ms.listPrice > 0 ? ms.listPrice : ms.price + (ms.discount?.amount ?? 0);
  const n = Number(value) || 0;
  const off = Math.min(base, Math.round(mode === 'percent' ? (base * Math.min(100, n)) / 100 : n));
  const price = base - off;
  const balance = Math.max(0, price - paid);
  return (
    <>
      <Sheet open={open} title={`Edit ${ms.planName}`} onClose={() => setOpen(false)}>
        <div class="stack">
          <p class="small muted">Paid amount changes only through "Take payment" or deleting a payment.</p>
          <Field label="Name">{(id) => <input id={id} class="input" value={name} onInput={(e) => setName(inputValue(e))} />}</Field>
          <Field label="Expiry date" hint={`The plan starts on ${fmtDate(ms.start)}.`}>
            {(id) => <input id={id} class="input" type="date" value={end} min={ms.start} onInput={(e) => setEnd(inputValue(e))} />}
          </Field>
          <div class="chips" role="group" aria-label="Discount type">
            <button type="button" class="chip" aria-pressed={mode === 'percent'} onClick={() => setMode('percent')}>
              %
            </button>
            <button type="button" class="chip" aria-pressed={mode === 'amount'} onClick={() => setMode('amount')}>
              Amount
            </button>
          </div>
          <Field label={mode === 'percent' ? 'Discount (%)' : 'Discount (₹)'}>
            {(id) => <input id={id} class="input" inputMode="numeric" value={value} onInput={(e) => setValue(inputValue(e).replace(/[^\d]/g, ''))} />}
          </Field>
          <Field label="Comment">{(id) => <input id={id} class="input" value={comment} onInput={(e) => setComment(inputValue(e))} />}</Field>
          <dl class="small">
            <div class="row"><dt>Price</dt><dd class="num">{rupees(base)}</dd></div>
            <div class="row"><dt>Total after discount</dt><dd class="num">{rupees(price)}</dd></div>
            <div class="row"><dt>Paid</dt><dd class="num">{rupees(paid)}</dd></div>
            <div class="row"><dt><strong>Balance due</strong></dt><dd class={`num${balance > 0 ? ' due' : ''}`}><strong>{rupees(balance)}</strong></dd></div>
          </dl>
          <div class="row">
            <button
              class="btn btn--primary"
              type="button"
              disabled={!end}
              onClick={() => {
                editPlan(ms.id, { name, end, discount: n > 0 ? { mode, value: n } : null, comment });
                setOpen(false);
                toast('Plan updated');
              }}
            >
              Save
            </button>
            <button class="btn btn--ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

function RemovePlan({ id, label, paid, open, onClose }: { id: string; label: string; paid: number; open: boolean; onClose: () => void }) {
  const setOpen = (o: boolean) => {
    if (!o) onClose();
  };
  return (
    <>
      <Sheet open={open} title="Remove this plan?" onClose={() => setOpen(false)}>
        <div class="stack">
          <p>
            {label} will be removed{paid > 0 ? `, together with the ${rupees(paid)} paid on it` : ''}. A note on the member's page records it. This cannot be undone.
          </p>
          <div class="row">
            <button
              class="btn btn--primary"
              type="button"
              onClick={() => {
                removePlan(id);
                setOpen(false);
                toast('Plan removed');
              }}
            >
              Yes, remove it
            </button>
            <button class="btn btn--ghost" type="button" onClick={() => setOpen(false)}>
              Keep it
            </button>
          </div>
        </div>
      </Sheet>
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
  return (
    <>
      <Section title="Details">
        <dl class="facts panel panel--pad">
          <dt>Phone</dt>
          <dd>{fmtPhone(m.phone)}</dd>
          <dt>Gender</dt>
          <dd>{m.gender ? m.gender[0]!.toUpperCase() + m.gender.slice(1) : 'Not given'}</dd>
          <dt>Batch</dt>
          <dd>{m.batch === 'any' ? 'Any time' : m.batch === 'morning' ? 'Morning' : 'Evening'}</dd>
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

/** Owner only: delete a member, after a simple "Are you sure?". Payments stay as "Deleted member"; the message afterwards can remove them too. */
export function DeleteSheet({ v, onClose }: { v: MemberView; onClose: () => void }) {
  const d = db.value!;
  const m = v.member;
  const pays = d.payments.filter((p) => p.memberId === m.id);
  const paid = pays.reduce((s, p) => s + p.amount, 0);
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const offline = !DEMO && !navigator.onLine;

  const remove = async (removePay: boolean) => {
    setBusy(true);
    setProblem('');
    try {
      let warnings: string[] = [];
      if (DEMO) deleteMemberHere(m.id, removePay);
      else warnings = await deleteMemberCloud(m.id, removePay);
      go('/members', true);
      if (warnings.length) toast(`${m.name} deleted. ${warnings[0]}`);
      else if (pays.length) toast(`${m.name} deleted. ${removePay ? 'Their payments were removed too.' : 'Their payments stay in the accounts as "Deleted member".'}`);
      else toast(`${m.name} deleted`);
    } catch (e) {
      setProblem((e as Error).message || 'Could not delete. Try again.');
      setBusy(false);
    }
  };

  return (
    <Sheet open title={step === 1 ? `Delete ${m.name}?` : 'What about their payments?'} onClose={() => (busy ? undefined : onClose())}>
      <div class="stack">
        {step === 1 ? (
          <>
            <p>Are you sure? This can't be undone.</p>
            {offline && <p class="small due">Deleting needs the internet. Try again when this phone is online.</p>}
            <div class="row">
              <button
                class="btn btn--danger"
                type="button"
                disabled={offline}
                onClick={() => (pays.length ? setStep(2) : void remove(false))}
              >
                <Icon name="trash" size={18} /> {pays.length ? 'Yes, continue' : 'Yes, delete'}
              </button>
              <button class="btn btn--ghost" type="button" onClick={onClose}>
                No
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              {m.name} has <strong>{plural(pays.length, 'payment', 'payments')}</strong> worth <strong>{rupees(paid)}</strong>.
            </p>
            <div class="stack">
              <button class="btn" type="button" disabled={busy} onClick={() => void remove(false)}>
                Keep the payments
              </button>
              <p class="small muted" style={{ margin: 0 }}>
                They stay in the accounts and income reports as "Deleted member", without name or number.
              </p>
              <button class="btn btn--danger" type="button" disabled={busy} onClick={() => void remove(true)}>
                <Icon name="trash" size={18} /> Remove the payments too
              </button>
              <p class="small muted" style={{ margin: 0 }}>
                They disappear from the totals and income reports as well.
              </p>
            </div>
            {busy && <p class="small">Deleting…</p>}
            {problem && (
              <p class="small due" role="alert">
                {problem}
              </p>
            )}
            <button class="btn btn--ghost" type="button" onClick={onClose} disabled={busy}>
              Cancel, don't delete
            </button>
          </>
        )}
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
