import { useState } from 'preact/hooks';
import { db } from '../data/store';
import { addEnquiry, updateEnquiry, recordPayment, ENQUIRY_STATUS_LABEL } from '../data/actions';
import { Page, Section, Field, Choice, Empty, toast, WaButton, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { NotFound } from './MemberProfile';
import { go, href, path, match } from '../router';
import { addDays, fmtDate, fmtDay, isoDateOf, today, daysBetween } from '../lib/dates';
import { fmtPhone, validPhone, rupees, plural } from '../lib/format';
import { telLink, waLink } from '../lib/whatsapp';
import { firstName, message } from '../lib/messages';
import type { Enquiry, EnquirySource, EnquiryStatus, PayMode } from '../data/types';

type Filter = 'call' | EnquiryStatus | 'all';
const OPEN: EnquiryStatus[] = ['new', 'called', 'trial'];
const toCall = (e: Enquiry) => OPEN.includes(e.status) && (!e.nextCall || e.nextCall <= today());
const SOURCE_LABEL: Record<EnquirySource, string> = { website: 'Website', 'walk-in': 'Walk-in', phone: 'Phone call' };
const GOALS = ['Weight loss', 'Muscle gain', 'Strength', 'General fitness', 'Sports fitness', 'Wedding prep'];

const enquiryWa = (e: Enquiry, text: string) => waLink(e.sample ? undefined : e.phone, text);

export function Enquiries() {
  const d = db.value!;
  const filter: Filter = (match('/enquiries', path.value)?.show as Filter) || 'call';
  const filters: { id: Filter; label: string; test: (e: Enquiry) => boolean }[] = [
    { id: 'call', label: 'To call', test: toCall },
    { id: 'new', label: 'New', test: (e) => e.status === 'new' },
    { id: 'called', label: 'Called', test: (e) => e.status === 'called' },
    { id: 'trial', label: 'Trial booked', test: (e) => e.status === 'trial' },
    { id: 'joined', label: 'Joined', test: (e) => e.status === 'joined' },
    { id: 'lost', label: 'Not joining', test: (e) => e.status === 'lost' },
    { id: 'all', label: 'All', test: () => true },
  ];
  const f = filters.find((x) => x.id === filter) ?? filters[0]!;
  const rows = d.enquiries.filter(f.test).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  const t = today();
  return (
    <Page
      title="Enquiries"
      sub="People who asked about joining"
      actions={
        <a class="btn btn--primary btn--sm" href={href('/enquiries/new')}>
          <Icon name="plus" size={18} /> Add
        </a>
      }
    >
      <div class="chips" role="group" aria-label="Show">
        {filters.map((x) => (
          <button type="button" class="chip" aria-pressed={filter === x.id} onClick={() => go(x.id === 'call' ? '/enquiries' : `/enquiries?show=${x.id}`, true)}>
            {x.label}
            <span class="count">{d.enquiries.filter(x.test).length}</span>
          </button>
        ))}
      </div>
      {rows.length ? (
        <div class="list">
          {rows.map((e) => {
            const overdue = e.nextCall && e.nextCall < t && OPEN.includes(e.status);
            return (
              <div class={`item item--stack${overdue ? ' item--alert' : ''}`}>
                <a class="item__main" href={href(`/e/${e.id}`)} style={{ color: 'inherit', textDecoration: 'none' }}>
                  <span class="item__title" style={{ display: 'block' }}>
                    {e.name}
                  </span>
                  <span class="item__sub" style={{ display: 'block' }}>
                    {[e.goal, e.preferredTime && `${e.preferredTime.toLowerCase()}s`, SOURCE_LABEL[e.source]].filter(Boolean).join(', ')}
                  </span>
                  <span class="item__sub" style={{ display: 'block' }}>
                    {ENQUIRY_STATUS_LABEL[e.status]}
                    {e.status === 'trial' && e.trialDate && `, trial ${fmtDay(e.trialDate)}`}
                    {e.nextCall && OPEN.includes(e.status) && (
                      <span class={overdue ? 'due' : ''}>
                        , call {e.nextCall === t ? 'today' : overdue ? `${plural(daysBetween(e.nextCall, t), 'day')} overdue` : fmtDay(e.nextCall)}
                      </span>
                    )}
                  </span>
                </a>
                <span class="item__actions">
                  <a class="icon-btn" href={telLink(e.phone)} aria-label={`Call ${e.name}`}>
                    <Icon name="phone" size={20} />
                  </a>
                  <WaButton small href={enquiryWa(e, message(d, 'enquiry', { name: firstName(e.name) }))} />
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty>{filter === 'call' ? 'No calls due. Nice work.' : 'Nobody in this list.'}</Empty>
      )}
    </Page>
  );
}

export function EnquiryForm() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [goal, setGoal] = useState('');
  const [time, setTime] = useState('Morning');
  const [source, setSource] = useState<EnquirySource>('walk-in');
  const [nextCall, setNextCall] = useState(addDays(today(), 1));
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const errors = {
    name: name.trim().length < 2 ? 'Enter their name.' : '',
    phone: !validPhone(phone) ? 'Enter a 10-digit mobile number.' : '',
  };
  const submit = (e: Event) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.phone) return;
    const en = addEnquiry({ name, phone, goal: goal || undefined, preferredTime: time, source, nextCall, note });
    toast(`${en.name} added`);
    go(`/e/${en.id}`, true);
  };
  return (
    <Page title="Add enquiry" backTo="/enquiries">
      <form class="form" onSubmit={submit} noValidate>
        <div class="grid-2">
          <Field label="Name" error={tried ? errors.name : ''}>
            {(id) => <input id={id} class="input" value={name} aria-invalid={tried && !!errors.name} onInput={(e) => setName(inputValue(e))} />}
          </Field>
          <Field label="Mobile number" error={tried ? errors.phone : ''}>
            {(id) => (
              <input id={id} class="input" type="tel" inputMode="numeric" value={phone} aria-invalid={tried && !!errors.phone} onInput={(e) => setPhone(inputValue(e))} />
            )}
          </Field>
        </div>
        <Choice<EnquirySource>
          label="How they asked"
          value={source}
          options={[
            { value: 'walk-in', label: 'Walked in' },
            { value: 'phone', label: 'Phone call' },
            { value: 'website', label: 'Website' },
          ]}
          onChange={setSource}
        />
        <div class="grid-2">
          <Field label="Goal">
            {(id) => (
              <select id={id} class="select" value={goal} onChange={(e) => setGoal(inputValue(e))}>
                <option value="">Not asked</option>
                {GOALS.map((g) => (
                  <option value={g}>{g}</option>
                ))}
              </select>
            )}
          </Field>
          <Choice
            label="Prefers"
            value={time}
            options={[
              { value: 'Morning', label: 'Morning' },
              { value: 'Evening', label: 'Evening' },
            ]}
            onChange={setTime}
          />
        </div>
        <Field label="Call back on">{(id) => <input id={id} class="input" type="date" value={nextCall} onInput={(e) => setNextCall(inputValue(e))} />}</Field>
        <Field label="Note (optional)" hint="For example: asked about the yearly price.">
          {(id, desc) => <textarea id={id} aria-describedby={desc} class="textarea" value={note} onInput={(e) => setNote(inputValue(e))} />}
        </Field>
        <div class="form__actions">
          <button class="btn btn--primary btn--lg" type="submit">
            Save enquiry
          </button>
        </div>
      </form>
    </Page>
  );
}

export function EnquiryDetail({ id }: { id: string }) {
  const d = db.value!;
  const e = d.enquiries.find((x) => x.id === id);
  const [note, setNote] = useState('');
  const [nextCall, setNextCall] = useState(addDays(today(), 2));
  const [trialDate, setTrialDate] = useState(e?.trialDate ?? addDays(today(), 1));
  const [mode, setMode] = useState<PayMode>('cash');
  if (!e) return <NotFound />;
  const open = OPEN.includes(e.status);
  const fee = d.settings.trialFee;

  const logCall = (status: EnquiryStatus) => {
    updateEnquiry(e.id, { status, nextCall: status === 'lost' ? undefined : nextCall }, note || (status === 'lost' ? 'Not joining' : 'Called'));
    setNote('');
    toast(status === 'lost' ? 'Marked as not joining' : `Saved. Next call ${fmtDay(nextCall)}.`);
  };

  return (
    <Page title={e.name} sub={`${SOURCE_LABEL[e.source]} enquiry, ${fmtDate(isoDateOf(e.createdAt))}`} backTo="/enquiries">
      <div class="row">
        <span class={`pill pill--${e.status === 'joined' ? 'active' : e.status === 'lost' ? 'noplan' : e.status === 'trial' ? 'paused' : 'expiring'}`}>
          {ENQUIRY_STATUS_LABEL[e.status]}
        </span>
        <a href={telLink(e.phone)} class="num" style={{ fontSize: '1.25rem', color: 'inherit', textDecoration: 'none' }}>
          {fmtPhone(e.phone)}
        </a>
      </div>
      <dl class="facts panel panel--pad">
        <dt>Goal</dt>
        <dd>{e.goal || 'Not asked'}</dd>
        <dt>Prefers</dt>
        <dd>{e.preferredTime || 'Not asked'}</dd>
        {e.nextCall && open && (
          <>
            <dt>Call back</dt>
            <dd class={e.nextCall < today() ? 'due' : ''}>{fmtDate(e.nextCall)}</dd>
          </>
        )}
        {e.trialDate && (
          <>
            <dt>Trial day</dt>
            <dd>
              {fmtDate(e.trialDate)}, {e.trialPaid ? `${rupees(fee)} paid` : 'not paid yet'}
            </dd>
          </>
        )}
      </dl>

      <div class="row">
        <a class="btn" href={telLink(e.phone)}>
          <Icon name="phone" size={18} /> Call
        </a>
        <WaButton href={enquiryWa(e, message(d, 'enquiry', { name: firstName(e.name) }))} label="Offer a trial day" />
        {e.status !== 'joined' ? (
          <a class="btn btn--primary" href={href(`/members/new?from=${e.id}`)}>
            <Icon name="plus" size={18} /> Make member
          </a>
        ) : (
          e.memberId && (
            <a class="btn btn--primary" href={href(`/m/${e.memberId}`)}>
              Open member page
            </a>
          )
        )}
      </div>

      {open && (
        <Section title="After the call">
          <div class="panel panel--pad form">
            <Field label="What did they say?">{(fid) => <input id={fid} class="input" value={note} onInput={(ev) => setNote(inputValue(ev))} />}</Field>
            <Field label="Call again on">
              {(fid) => <input id={fid} class="input" type="date" value={nextCall} onInput={(ev) => setNextCall(inputValue(ev))} />}
            </Field>
            <div class="form__actions">
              <button class="btn btn--primary" type="button" onClick={() => logCall(e.status === 'trial' ? 'trial' : 'called')}>
                Save call
              </button>
              <button class="btn btn--danger" type="button" onClick={() => logCall('lost')}>
                Not joining
              </button>
            </div>
          </div>
        </Section>
      )}

      {e.status !== 'joined' && e.status !== 'lost' && (
        <Section title="Trial day">
          <div class="panel panel--pad form">
            <Field label="Trial date">
              {(fid) => <input id={fid} class="input" type="date" value={trialDate} onInput={(ev) => setTrialDate(inputValue(ev))} />}
            </Field>
            <div class="form__actions">
              <button
                class="btn"
                type="button"
                onClick={() => {
                  updateEnquiry(e.id, { status: 'trial', trialDate, nextCall: trialDate }, `Trial booked for ${fmtDay(trialDate)}`);
                  toast(`Trial booked for ${fmtDay(trialDate)}`);
                }}
              >
                <Icon name="calendar" size={18} /> {e.trialDate ? 'Change trial date' : 'Book trial'}
              </button>
              {e.trialDate && (
                <WaButton href={enquiryWa(e, message(d, 'trial', { name: firstName(e.name), date: fmtDate(e.trialDate) }))} label="Send trial details" />
              )}
            </div>
            {e.trialDate && !e.trialPaid && (
              <div class="stack">
                <Choice label="Trial fee paid by" value={mode} options={[{ value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI' }]} onChange={(m) => setMode(m as PayMode)} />
                <div>
                  <button
                    class="btn btn--primary"
                    type="button"
                    onClick={() => {
                      const p = recordPayment({
                        enquiryId: e.id,
                        payerName: e.name,
                        payerPhone: e.phone,
                        for: { kind: 'trial', refId: e.id, label: 'Trial day' },
                        amount: fee,
                        mode,
                      });
                      go(`/receipt/${p.id}`);
                    }}
                  >
                    Take {rupees(fee)} trial fee
                  </button>
                </div>
              </div>
            )}
          </div>
        </Section>
      )}

      <Section title="History">
        {e.log.length ? (
          <div class="list">
            {e.log.map((n) => (
              <div class="item">
                <span class="item__main">
                  <span style={{ display: 'block' }}>{n.text}</span>
                  <span class="item__sub" style={{ display: 'block' }}>
                    {n.by}, {fmtDate(isoDateOf(n.at))}
                  </span>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Empty>No calls logged yet.</Empty>
        )}
      </Section>
    </Page>
  );
}
