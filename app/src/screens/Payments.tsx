import { useEffect, useMemo, useState } from 'preact/hooks';
import { db, me, DEMO } from '../data/store';
import { isWaiting, receiptLink } from '../data/cloud';
import { viewOf, openDues, index, balanceOf, byLength, DUE_SOON_DAYS } from '../data/derive';
import { startMembership, recordPayment, addPt, priceWithDiscount, editPayment, deletePayment, type DiscountChoice } from '../data/actions';
import { Page, Section, Field, Choice, Avatar, StatusPill, Empty, Sheet, toast, WaButton, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { NotFound } from './MemberProfile';
import { go, href } from '../router';
import { addDays, fmtDate, planEnd, today, fmtTime, daysBetween } from '../lib/dates';
import { cleanPhone, fmtPhone, rupees } from '../lib/format';
import { firstName, memberVars, memberWa, message } from '../lib/messages';
import { waLink } from '../lib/whatsapp';
import { receiptPdf, shareFile } from '../lib/pdf';
import type { PayMode } from '../data/types';
import { MODE_LABEL } from '../data/defaults';

const MODES = (Object.keys(MODE_LABEL) as PayMode[]).map((m) => ({ value: m, label: MODE_LABEL[m] }));

function UpiHint({ mode }: { mode: PayMode }) {
  const upi = db.value!.settings.upiId;
  if (mode !== 'upi') return null;
  return (
    <p class="small muted">
      {upi ? (
        <>
          Ask them to pay to <strong>{upi}</strong>, and check it arrived before saving.
        </>
      ) : (
        'Ask them to scan the gym’s UPI QR at the desk, and check it arrived before saving.'
      )}
    </p>
  );
}

/* ---------- Start or renew a plan ---------- */

type DiscView = { percent?: number; label: string } | undefined;

/** All the state of choosing a plan and taking the first payment. Used by Renew and by Add member (one page). */
export function usePlanForm(lastEnd?: string, currentPlanId?: string, currentDiscount?: DiscView) {
  const d = db.value!;
  const plans = byLength(d.plans.filter((p) => p.active));
  const discounts = d.discounts.filter((x) => x.active);
  const [planId, setPlanId] = useState(currentPlanId && plans.some((p) => p.id === currentPlanId) ? currentPlanId : plans[0]?.id ?? '');
  // Still running: the new plan follows it. Already ended: the staff choose, carry on from the day after it
  // ended (the member kept coming) or start today (they stayed away).
  const ended = !!lastEnd && lastEnd < today();
  const carryOn = ended ? addDays(lastEnd!, 1) : undefined;
  const defaultStart = lastEnd && lastEnd >= today() ? addDays(lastEnd, 1) : today();
  const [start, setStart] = useState(defaultStart);
  const [disc, setDisc] = useState<string>(currentDiscount?.percent ? discounts.find((x) => currentDiscount.label.startsWith(x.name))?.id ?? 'none' : 'none');
  const [special, setSpecial] = useState('');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<PayMode>('cash');
  const plan = plans.find((p) => p.id === planId);
  const choice: DiscountChoice =
    disc === 'none' ? { kind: 'none' } : disc === 'special' ? { kind: 'custom', amount: Number(special) || 0, reason } : { kind: 'preset', discountId: disc };
  const priced = plan ? priceWithDiscount(d, plan, choice) : { price: 0 };
  const [amount, setAmount] = useState<string | null>(null);
  const pay = amount === null ? priced.price : Math.max(0, Number(amount) || 0);
  const due = Math.max(0, priced.price - pay);
  const [dueBy, setDueBy] = useState('');
  const [tried, setTried] = useState(false);
  const [more, setMore] = useState(false);
  const [skip, setSkip] = useState(false);
  const errors = {
    special: disc === 'special' && !(Number(special) > 0) ? 'Enter the discount in rupees.' : '',
    amount: pay > priced.price ? `That's more than the plan price (${rupees(priced.price)}).` : '',
    dueBy: due > 0 && dueBy && dueBy < today() ? 'Choose today or a later date.' : '',
  };
  const valid = skip || (!!plan && !errors.special && !errors.amount && !errors.dueBy);
  /** Start the plan and take the payment. Returns the payment, if any money was taken. */
  const commit = (member: { id: string; name: string; phone: string }) => {
    if (skip) return { ms: undefined, payment: undefined };
    const ms = startMembership({ memberId: member.id, planId: plan!.id, start, discount: choice, dueBy: due > 0 && dueBy ? dueBy : undefined });
    const p =
      pay > 0
        ? recordPayment({
            memberId: member.id,
            payerName: member.name,
            payerPhone: member.phone,
            for: { kind: 'plan', refId: ms.id, label: `${ms.planName} plan` },
            amount: pay,
            mode,
          })
        : undefined;
    return { ms, payment: p };
  };
  return {
    plans, discounts, planId, setPlanId, plan, ended, carryOn, lastEnd, start, setStart, disc, setDisc, special, setSpecial, reason, setReason,
    mode, setMode, priced, amount, setAmount, pay, due, dueBy, setDueBy, tried, setTried, more, setMore, skip, setSkip, errors, valid, commit,
  };
}
export type PlanForm = ReturnType<typeof usePlanForm>;

/** The plan part of a form: plan, dates, discount and the first payment, all on the page. */
export function PlanFields({ P, allowSkip }: { P: PlanForm; allowSkip?: boolean }) {
  const { plan, priced, pay, due, errors, tried } = P;
  const quick = [
    { label: 'Full', value: priced.price },
    ...(priced.price >= 1000 ? [{ label: 'Half', value: Math.round(priced.price / 2 / 100) * 100 }] : []),
    { label: 'Pay later', value: 0 },
  ];
  return (
    <>
      <Section title="Plan">
        <div class="tiles" role="radiogroup" aria-label="Plan">
          {P.plans.map((p) => (
            <button
              type="button"
              role="radio"
              aria-checked={!P.skip && p.id === P.planId}
              class="tile"
              style={{
                cursor: 'pointer',
                textAlign: 'left',
                borderColor: !P.skip && p.id === P.planId ? 'var(--yellow)' : undefined,
                boxShadow: !P.skip && p.id === P.planId ? 'inset 0 0 0 1px var(--yellow)' : undefined,
              }}
              onClick={() => {
                P.setSkip(false);
                P.setPlanId(p.id);
              }}
            >
              <span class="tile__label">{p.name}</span>
              <span class="tile__value tile__value--money">{rupees(p.price)}</span>
              <span class="tile__foot">{p.months === 1 ? '1 month' : `${p.months} months`}</span>
            </button>
          ))}
          {allowSkip && (
            <button
              type="button"
              role="radio"
              aria-checked={P.skip}
              class="tile"
              style={{ cursor: 'pointer', textAlign: 'left', borderColor: P.skip ? 'var(--yellow)' : undefined, boxShadow: P.skip ? 'inset 0 0 0 1px var(--yellow)' : undefined }}
              onClick={() => P.setSkip(true)}
            >
              <span class="tile__label">No plan yet</span>
              <span class="tile__value tile__value--money">₹0</span>
              <span class="tile__foot">Add the member only</span>
            </button>
          )}
        </div>
      </Section>
      {P.skip && <p class="muted">Only the member is saved. Start a plan from their page when they join.</p>}
      {P.skip ? null : (
        <>

      <Section title="Dates">
        {P.ended && (
          <Choice
            label={`Their plan ended ${fmtDate(P.lastEnd!)}. Did they keep coming?`}
            value={P.start === P.carryOn ? 'carry' : P.start === today() ? 'today' : ''}
            options={[
              { value: 'carry', label: `Yes, carry on from ${fmtDate(P.carryOn!)}` },
              { value: 'today', label: `No, start today (${fmtDate(today())})` },
            ]}
            onChange={(c) => P.setStart(c === 'carry' ? P.carryOn! : today())}
          />
        )}
        <div class="grid-2">
          <Field label="Starts on" hint={P.lastEnd && P.lastEnd >= today() ? `Their current plan ends ${fmtDate(P.lastEnd)}, so this starts the day after.` : undefined}>
            {(fid, desc) => <input id={fid} aria-describedby={desc} class="input" type="date" value={P.start} onInput={(e) => P.setStart(inputValue(e))} />}
          </Field>
          <div class="field">
            <span class="field__label">Ends on</span>
            <p class="num" style={{ fontSize: '1.5rem', paddingTop: '6px' }}>
              {plan ? fmtDate(planEnd(P.start, plan.months)) : ''}
            </p>
          </div>
        </div>
      </Section>

      <Section title="Discount">
        <Choice
          label="Discount"
          hideLabel
          value={P.disc}
          options={[
            { value: 'none', label: 'No discount' },
            ...P.discounts.map((x) => ({ value: x.id, label: `${x.name} ${x.percent}%` })),
            { value: 'special', label: 'Special (₹ off)' },
          ]}
          onChange={(x) => P.setDisc(x)}
        />
        {P.disc === 'special' && (
          <div class="grid-2">
            <Field label="Discount (₹)" error={tried ? errors.special : ''}>
              {(fid) => <input id={fid} class="input" inputMode="numeric" value={P.special} onInput={(e) => P.setSpecial(inputValue(e).replace(/\D/g, ''))} />}
            </Field>
            <Field label="Reason (optional)" hint="For example: friend. If you add one, the owner sees who gave the discount and why.">
              {(fid, desc) => <input id={fid} aria-describedby={desc} class="input" value={P.reason} onInput={(e) => P.setReason(inputValue(e))} />}
            </Field>
          </div>
        )}
      </Section>

      <Section title="Payment now">
        <div class="grid-2">
          <Field label="Amount paid now (₹)" error={tried ? errors.amount : ''}>
            {(fid, desc) => (
              <input
                id={fid}
                aria-describedby={desc}
                class="input input--big"
                inputMode="numeric"
                value={P.amount ?? String(priced.price)}
                onInput={(e) => P.setAmount(inputValue(e).replace(/\D/g, ''))}
              />
            )}
          </Field>
          <Choice label="Paid by" value={P.mode} options={MODES} onChange={P.setMode} />
        </div>
        <div class="chips" role="group" aria-label="Quick amounts">
          {quick.map((q) => (
            <button type="button" class="chip" aria-pressed={pay === q.value} onClick={() => P.setAmount(String(q.value))}>
              {q.label} {q.value > 0 && <span class="num">{rupees(q.value)}</span>}
            </button>
          ))}
        </div>
        {pay > 0 && <UpiHint mode={P.mode} />}

        <div class="paysum" aria-live="polite">
          <div class="paysum__cell">
            <span class="paysum__label">Plan price</span>
            <span class="paysum__value num">{rupees(priced.price)}</span>
            {priced.discount && (
              <span class="paysum__note">
                {rupees(plan!.price)} − {priced.discount.label}
              </span>
            )}
          </div>
          <div class="paysum__cell">
            <span class="paysum__label">Paid now</span>
            <span class="paysum__value num">{rupees(pay)}</span>
          </div>
          <div class={`paysum__cell${due > 0 ? ' paysum__cell--due' : ' paysum__cell--clear'}`}>
            <span class="paysum__label">{due > 0 ? 'Still due' : 'Balance'}</span>
            <span class="paysum__value num">{due > 0 ? rupees(due) : 'Paid in full'}</span>
          </div>
        </div>

        {due > 0 && (
          <Field
            label="Pay the rest by (optional)"
            error={tried ? errors.dueBy : ''}
            hint={`The ${rupees(due)} shows in Dues, and in the bell from ${DUE_SOON_DAYS} days before this date.`}
          >
            {(fid, desc) => <input id={fid} aria-describedby={desc} class="input" type="date" min={today()} value={P.dueBy} onInput={(e) => P.setDueBy(inputValue(e))} />}
          </Field>
        )}
      </Section>
        </>
      )}
    </>
  );
}

export function planButtonLabel(P: PlanForm, renew: boolean) {
  if (P.skip) return 'Save member (no plan yet)';
  return P.pay > 0 ? `${renew ? 'Renew' : 'Add member'} and collect ${rupees(P.pay)}` : `${renew ? 'Renew' : 'Add member'}, pay later`;
}

export function PlanFlow({ id, isNew }: { id: string; isNew: boolean }) {
  const d = db.value!;
  const v = viewOf(d, id);
  const P = usePlanForm(v?.lastEnd, v?.current?.planId, v?.current?.discount);
  if (!v) return <NotFound />;

  const submit = (e: Event) => {
    e.preventDefault();
    P.setTried(true);
    if (!P.valid) return;
    const { payment } = P.commit({ id, name: v.member.name, phone: v.member.phone });
    if (payment) go(`/receipt/${payment.id}${isNew ? '?welcome=1' : ''}`, true);
    else {
      toast(`${P.plan!.name} plan started. ${rupees(P.priced.price)} is due${P.dueBy ? ` by ${fmtDate(P.dueBy)}` : ''}.`);
      go(`/m/${id}`, true);
    }
  };

  return (
    <Page title={v.memberships.length ? 'Renew plan' : 'Start a plan'} sub={v.member.name} backTo={`/m/${id}`}>
      <form class="form" onSubmit={submit} noValidate>
        <PlanFields P={P} />
        <div class="form__actions">
          <button class="btn btn--primary btn--lg" type="submit" disabled={!P.plan}>
            {planButtonLabel(P, v.memberships.length > 0)}
          </button>
        </div>
      </form>
    </Page>
  );
}

/* ---------- Take a payment ---------- */

export function PayFlow({ id }: { id: string }) {
  const d = db.value!;
  const v = viewOf(d, id);
  const dues = v ? openDues(d, id) : [];
  const [target, setTarget] = useState<string>(dues[0]?.id ?? 'other');
  const [label, setLabel] = useState('');
  const item = dues.find((x) => x.id === target);
  const [amount, setAmount] = useState<string | null>(null);
  const pay = amount === null ? item?.owed ?? 0 : Math.max(0, Number(amount) || 0);
  const [mode, setMode] = useState<PayMode>('cash');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  if (!v) return <NotFound />;

  const errors = {
    label: target === 'other' && !label.trim() ? 'Say what this payment is for.' : '',
    amount: !(pay > 0) ? 'Enter the amount received.' : item && pay > item.owed ? `Only ${rupees(item.owed)} is due on this.` : '',
  };

  const submit = (e: Event) => {
    e.preventDefault();
    setTried(true);
    if (errors.label || errors.amount) return;
    const p = recordPayment({
      memberId: id,
      payerName: v.member.name,
      payerPhone: v.member.phone,
      for: item ? { kind: item.kind, refId: item.id, label: item.label } : { kind: 'other', label: label.trim() },
      amount: pay,
      mode,
      note: note.trim() || undefined,
    });
    go(`/receipt/${p.id}`, true);
  };

  return (
    <Page title="Take payment" sub={v.member.name} backTo={`/m/${id}`}>
      <form class="form" onSubmit={submit} noValidate>
        <Section title="For">
          <div class="list" role="radiogroup" aria-label="Payment for">
            {dues.map((x) => (
              <label class="item" style={{ cursor: 'pointer' }}>
                <input type="radio" name="for" checked={target === x.id} onChange={() => (setTarget(x.id), setAmount(null))} style={{ width: '20px', height: '20px', accentColor: 'var(--yellow)' }} />
                <span class="item__main">
                  <span class="item__title" style={{ display: 'block' }}>
                    {x.label}
                  </span>
                  <span class="item__sub" style={{ display: 'block' }}>
                    {rupees(x.price)} in total
                  </span>
                </span>
                <span class="num due">{rupees(x.owed)} due</span>
              </label>
            ))}
            <label class="item" style={{ cursor: 'pointer' }}>
              <input type="radio" name="for" checked={target === 'other'} onChange={() => (setTarget('other'), setAmount(''))} style={{ width: '20px', height: '20px', accentColor: 'var(--yellow)' }} />
              <span class="item__main item__title">Something else</span>
            </label>
          </div>
          {target === 'other' && (
            <Field label="What it's for" hint="For example: locker, diet chart, shaker." error={tried ? errors.label : ''}>
              {(fid, desc) => <input id={fid} aria-describedby={desc} class="input" value={label} onInput={(e) => setLabel(inputValue(e))} />}
            </Field>
          )}
          {!dues.length && <p class="small muted">Nothing is due for {firstName(v.member.name)}. To renew, use Renew on their page.</p>}
        </Section>

        <div class="grid-2">
          <Field label="Amount received (₹)" error={tried ? errors.amount : ''}>
            {(fid, desc) => (
              <input id={fid} aria-describedby={desc} class="input" inputMode="numeric" value={amount ?? String(item?.owed ?? '')} onInput={(e) => setAmount(inputValue(e).replace(/\D/g, ''))} />
            )}
          </Field>
          <Choice label="Paid by" value={mode} options={MODES} onChange={setMode} />
        </div>
        <UpiHint mode={mode} />
        <Field label="Note (optional)">{(fid) => <input id={fid} class="input" value={note} onInput={(e) => setNote(inputValue(e))} />}</Field>
        <div class="form__actions">
          <button class="btn btn--primary btn--lg" type="submit">
            Save payment{pay > 0 ? ` of ${rupees(pay)}` : ''}
          </button>
        </div>
      </form>
    </Page>
  );
}

/** Pick who is paying, with people who owe money first. */
export function PayPicker() {
  const d = db.value!;
  const [q, setQ] = useState('');
  const { list } = index(d);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const digits = cleanPhone(q);
    const found = needle
      ? list.filter((v) => v.member.name.toLowerCase().includes(needle) || (digits.length >= 3 && v.member.phone.includes(digits)))
      : list.filter((v) => v.balance > 0 || (v.daysLeft !== undefined && v.daysLeft <= 7 && v.daysLeft >= -30));
    return [...found].sort((a, b) => b.balance - a.balance);
  }, [d, q]);
  return (
    <Page title="Take payment" sub="Who is paying?" backTo="/">
      <label class="visually-hidden" for="pay-search">
        Search members
      </label>
      <input id="pay-search" class="input input--search" type="search" placeholder="Name or phone" value={q} onInput={(e) => setQ(inputValue(e))} />
      {!q && <p class="small muted">Showing members who owe money or whose plan ends soon. Search for anyone else.</p>}
      {rows.length ? (
        <div class="list">
          {rows.map((v) => (
            <a class="item" href={href(v.balance > 0 ? `/m/${v.member.id}/pay` : `/m/${v.member.id}/plan`)}>
              <Avatar member={v.member} />
              <span class="item__main">
                <span class="item__title" style={{ display: 'block' }}>
                  {v.member.name}
                </span>
                <span class="item__sub" style={{ display: 'block' }}>
                  {v.balance > 0 ? 'Pay a balance' : 'Renew'}
                </span>
              </span>
              <span class="item__end">
                <StatusPill status={v.status} />
                {v.balance > 0 && <span class="due small num">{rupees(v.balance)} due</span>}
              </span>
            </a>
          ))}
        </div>
      ) : (
        <Empty>No member matches.</Empty>
      )}
    </Page>
  );
}

/* ---------- Personal training package ---------- */

export function PtForm({ id }: { id: string }) {
  const d = db.value!;
  const v = viewOf(d, id);
  const [sessions, setSessions] = useState('12');
  const [price, setPrice] = useState('');
  const [start, setStart] = useState(today());
  const [amount, setAmount] = useState<string | null>(null);
  const [mode, setMode] = useState<PayMode>('cash');
  const [tried, setTried] = useState(false);
  if (!v) return <NotFound />;
  const total = Number(price) || 0;
  const pay = amount === null ? total : Number(amount) || 0;
  const errors = {
    sessions: !(Number(sessions) > 0) ? 'Enter how many sessions.' : '',
    price: !(total > 0) ? 'Enter the package price.' : '',
    amount: pay > total ? 'More than the package price.' : '',
  };
  const submit = (e: Event) => {
    e.preventDefault();
    setTried(true);
    if (errors.sessions || errors.price || errors.amount) return;
    const p = addPt({ memberId: id, sessions: Number(sessions), price: total, start });
    if (pay > 0) {
      const pm = recordPayment({
        memberId: id,
        payerName: v.member.name,
        payerPhone: v.member.phone,
        for: { kind: 'pt', refId: p.id, label: `Personal training, ${p.sessions} sessions` },
        amount: pay,
        mode,
      });
      go(`/receipt/${pm.id}`, true);
    } else {
      toast('Personal training added');
      go(`/m/${id}`, true);
    }
  };
  return (
    <Page title="Personal training" sub={v.member.name} backTo={`/m/${id}`}>
      <form class="form" onSubmit={submit} noValidate>
        <p class="muted">One-to-one coaching with a diet plan. The trainer marks each session used on the member's page.</p>
        <div class="grid-2">
          <Field label="Number of sessions" error={tried ? errors.sessions : ''}>
            {(fid) => <input id={fid} class="input" inputMode="numeric" value={sessions} onInput={(e) => setSessions(inputValue(e).replace(/\D/g, ''))} />}
          </Field>
          <Field label="Package price (₹)" error={tried ? errors.price : ''}>
            {(fid) => <input id={fid} class="input" inputMode="numeric" value={price} onInput={(e) => setPrice(inputValue(e).replace(/\D/g, ''))} />}
          </Field>
          <Field label="Starts on">{(fid) => <input id={fid} class="input" type="date" value={start} onInput={(e) => setStart(inputValue(e))} />}</Field>
          <Field label="Paid now (₹)" error={tried ? errors.amount : ''} hint={total && pay < total ? `${rupees(total - pay)} will show as due.` : undefined}>
            {(fid, desc) => (
              <input id={fid} aria-describedby={desc} class="input" inputMode="numeric" value={amount ?? price} onInput={(e) => setAmount(inputValue(e).replace(/\D/g, ''))} />
            )}
          </Field>
        </div>
        <Choice label="Paid by" value={mode} options={MODES} onChange={setMode} />
        <UpiHint mode={mode} />
        <div class="form__actions">
          <button class="btn btn--primary btn--lg" type="submit">
            Add personal training
          </button>
        </div>
      </form>
    </Page>
  );
}

/* ---------- Receipt ---------- */

export function Receipt({ id, welcome }: { id: string; welcome: boolean }) {
  const d = db.value!;
  const p = d.payments.find((x) => x.id === id);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [eDate, setEDate] = useState('');
  const [eAmount, setEAmount] = useState('');
  const waitingToSave = !DEMO && !!p && isWaiting('payment', p.id);
  // On AWS the PDF goes to the website under a private link, so WhatsApp can open the member's chat with it.
  const [link, setLink] = useState<'' | 'making' | 'failed'>('');
  const member = p?.memberId ? d.members.find((m) => m.id === p.memberId) : undefined;
  const ref = p?.for.refId ? [...d.memberships, ...d.pt].find((x) => x.id === p.for.refId) : undefined;
  const balance = ref ? balanceOf(d, ref) : 0;
  useEffect(() => {
    if (DEMO || !p || p.receiptUrl || p.deletedMember || waitingToSave || link === 'making' || !navigator.onLine) return;
    let live = true;
    setLink('making');
    receiptPdf(d, p, balance)
      .then((blob) => receiptLink(p.id, blob))
      .then(() => live && setLink(''))
      .catch(() => live && setLink('failed'));
    return () => {
      live = false;
    };
  }, [p?.id, p?.receiptNo, waitingToSave]);
  if (!p) return <NotFound />;
  const v = member ? viewOf(d, member.id) : undefined;
  const text =
    message(d, 'receipt', {
      name: p.payerName,
      receipt: p.receiptNo,
      date: fmtDate(p.date),
      item: p.for.label,
      amount: p.amount.toLocaleString('en-IN'),
      mode: MODE_LABEL[p.mode],
      balance: balance.toLocaleString('en-IN'),
    }) + (p.receiptUrl ? `\n\nReceipt PDF: ${p.receiptUrl}` : '');
  const sample = member?.sample ?? (p.enquiryId ? d.enquiries.find((e) => e.id === p.enquiryId)?.sample : false);
  const wa = waLink(sample ? undefined : p.payerPhone, text);
  const backTo = member ? `/m/${member.id}` : p.enquiryId ? `/e/${p.enquiryId}` : '/money';

  const sharePdf = async () => {
    setBusy(true);
    try {
      const blob = await receiptPdf(d, p, balance);
      const r = await shareFile(blob, `${p.receiptNo}.pdf`, `Receipt ${p.receiptNo} from ${d.settings.gymName}`);
      if (r === 'downloaded') toast('Receipt PDF saved. Attach it in WhatsApp.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={`Receipt ${p.receiptNo}`} sub={`${rupees(p.amount)} received`} backTo={backTo}>
      <div class="receipt">
        <p class="num" style={{ fontSize: '1.25rem', fontWeight: 700, letterSpacing: '0.03em' }}>
          {d.settings.gymName.toUpperCase()}
        </p>
        <p class="small" style={{ color: '#5d574f' }}>
          {d.settings.address}, {fmtPhone(d.settings.phone)}
        </p>
        <hr />
        <dl class="facts">
          <dt>Receipt</dt>
          <dd>{p.receiptNo}</dd>
          <dt>Date</dt>
          <dd>
            {fmtDate(p.date)}, {fmtTime(p.at)}
          </dd>
          <dt>From</dt>
          <dd>{p.payerName}</dd>
          <dt>For</dt>
          <dd>{p.for.label}</dd>
          <dt>Paid by</dt>
          <dd>{MODE_LABEL[p.mode]}</dd>
          {p.note && (
            <>
              <dt>Note</dt>
              <dd>{p.note}</dd>
            </>
          )}
        </dl>
        <hr />
        <div class="row">
          <span class="grow" style={{ fontWeight: 700 }}>
            Amount paid
          </span>
          <span class="num" style={{ fontSize: '1.75rem', fontWeight: 700 }}>
            {rupees(p.amount)}
          </span>
        </div>
        <div class="row small">
          <span class="grow">Balance left</span>
          <span class="num">{rupees(balance)}</span>
        </div>
        <p class="small" style={{ color: '#5d574f', marginTop: '12px' }}>
          Received by {p.by}
        </p>
      </div>

      {p.deletedMember && <p class="panel panel--pad small">This member was deleted. The payment is kept for the accounts, without their name or number.</p>}
      <div class="row">
        {p.deletedMember ? null : link === 'making' ? (
          <button class="btn btn--wa" type="button" disabled>
            <Icon name="chat" size={18} /> Getting the PDF ready…
          </button>
        ) : (
          <WaButton href={wa} label={p.receiptUrl ? `Send receipt PDF to ${p.payerPhone ? fmtPhone(p.payerPhone) : 'WhatsApp'}` : 'Send receipt on WhatsApp'} />
        )}
        <button class="btn" type="button" onClick={sharePdf} disabled={busy}>
          <Icon name="share" size={18} /> {busy ? 'Making PDF…' : 'Share as PDF'}
        </button>
      </div>
      {p.receiptUrl && <p class="small muted">The message opens their WhatsApp chat with a link to this receipt as a PDF. You press Send.</p>}
      {link === 'failed' && <p class="small muted">Couldn't make the PDF link just now, so the receipt goes as text. Share as PDF still works.</p>}
      {welcome && v && v.current && (
        <div class="panel panel--pad stack">
          <strong>Welcome {firstName(v.member.name)} to the gym</strong>
          <p class="small muted">Sends their plan dates and the gym timings.</p>
          <div>
            <WaButton href={memberWa(v.member, message(d, 'welcome', memberVars(v)))} label="Send welcome message" />
          </div>
        </div>
      )}
      {waitingToSave && (
        <p class="panel panel--pad small" role="status">
          Not saved to the server yet (no internet). The receipt number is confirmed when it saves, so send the receipt after that if you can.
        </p>
      )}
      <div class="row">
        {member && (
          <a class="btn" href={href(`/m/${member.id}`)}>
            Go to {firstName(member.name)}'s page
          </a>
        )}
        <a class="btn btn--ghost" href={href('/')}>
          Done
        </a>
      </div>
      {me.value && daysBetween(p.date, today()) > 0 && <p class="small muted">This payment was taken on {fmtDate(p.date)}.</p>}
      {me.value?.role === 'owner' && !p.deletedMember && (
        <div>
          <button
            class="btn btn--ghost btn--sm"
            type="button"
            onClick={() => {
              setEDate(p.date);
              setEAmount(String(p.amount));
              setEditing(true);
            }}
          >
            Correct date or amount
          </button>{' '}
          <button class="btn btn--ghost btn--sm" type="button" onClick={() => setDeleting(true)}>
            Delete this payment
          </button>
        </div>
      )}
      <Sheet open={deleting} title="Delete this payment?" onClose={() => setDeleting(false)}>
        <div class="stack">
          <p>
            {rupees(p.amount)} dated {fmtDate(p.date)} ({p.receiptNo}) will be removed from the accounts. A note on the member's page records it. This cannot be undone.
          </p>
          <div class="row">
            <button
              class="btn btn--primary"
              type="button"
              onClick={() => {
                const to = p.memberId ? `/m/${p.memberId}` : '/';
                deletePayment(p.id);
                setDeleting(false);
                toast('Payment deleted');
                go(to, true);
              }}
            >
              Yes, delete it
            </button>
            <button class="btn btn--ghost" type="button" onClick={() => setDeleting(false)}>
              Keep it
            </button>
          </div>
        </div>
      </Sheet>
      <Sheet open={editing} title="Correct this payment" onClose={() => setEditing(false)}>
        <div class="stack">
          <p class="small muted">Use this when a payment was entered with the wrong date or amount. The receipt keeps a note of what it was before.</p>
          <Field label="Date paid">{(fid) => <input id={fid} class="input" type="date" value={eDate} onInput={(e) => setEDate(inputValue(e))} />}</Field>
          <Field label="Amount (₹)">
            {(fid) => <input id={fid} class="input input--big" inputMode="numeric" value={eAmount} onInput={(e) => setEAmount(inputValue(e).replace(/\D/g, ''))} />}
          </Field>
          <div class="row">
            <button
              class="btn btn--primary"
              type="button"
              disabled={!eDate || !(Number(eAmount) > 0)}
              onClick={() => {
                editPayment(p.id, { date: eDate, amount: Number(eAmount) });
                setEditing(false);
                toast('Payment corrected');
              }}
            >
              Save
            </button>
            <button class="btn btn--ghost" type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      </Sheet>
    </Page>
  );
}
