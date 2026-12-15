import { useState } from 'preact/hooks';
import { db, resetSample, signOut, DEMO } from '../data/store';
import { saveStaffLogin, changeHistory, uploadPhoto, announceUpdate, type AuditEntry } from '../data/cloud';
import { PASSWORD_RULES, passwordProblem } from '../lib/auth';
import { fmtDate, fmtTime } from '../lib/dates';
import { saveSettings, savePlan, saveDiscount, saveStaff, importMembers, setMemberPhotos, updateImportedMembers, addRenewals, applyPaymentHistory, type HistoryRow, canUpdateImported, removeDeletedPaymentsByIds, linkOldKeys, setMemberPhone, type ImportRow } from '../data/actions';
import { Page, Section, Field, Choice, Check, Sheet, Empty, toast, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { DEFAULT_TEMPLATES, TEMPLATE_LABELS } from '../data/defaults';
import { cleanPhone, fmtPhone, rupees, uid, validPhone, plural } from '../lib/format';
import { parseCsv } from '../lib/csv';
import { index } from '../data/derive';
import { resizePhoto } from '../lib/photo';
import { parseLooseDate } from '../lib/dates';
import type { Batch, Plan, Discount, Staff, Role, Settings as S, TemplateKey } from '../data/types';

type Tab = 'gym' | 'plans' | 'staff' | 'messages' | 'data';

/** Puts back apostrophes that came through a spreadsheet as "â€™" (a file saved in the wrong text encoding). */
const unmangle = (t: string) => t.replace(/â€™|â€˜/g, '’').replace(/â€œ|â€\u009d|â€/g, '"').trim();

export function Settings() {
  const [tab, setTab] = useState<Tab>('gym');
  return (
    <Page title="Settings" sub="Only the owner sees this">
      <div class="tabs" role="tablist" aria-label="Settings">
        {(
          [
            ['gym', 'Gym'],
            ['plans', 'Plans and discounts'],
            ['staff', 'Staff'],
            ['messages', 'Messages'],
            ['data', 'Import and data'],
          ] as [Tab, string][]
        ).map(([t, label]) => (
          <button type="button" role="tab" class="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'gym' && <GymSettings />}
      {tab === 'plans' && <PlanSettings />}
      {tab === 'staff' && <StaffSettings />}
      {tab === 'messages' && <MessageSettings />}
      {tab === 'data' && (
        <>
          <DataSettings />
          <UpdateNotice />
          <DeletedPayments />
        </>
      )}
    </Page>
  );
}

function GymSettings() {
  const s = db.value!.settings;
  const [f, setF] = useState<Pick<S, 'gymName' | 'phone' | 'address' | 'upiId' | 'receiptPrefix' | 'trialFee' | 'inactiveDays'>>({
    gymName: s.gymName,
    phone: s.phone,
    address: s.address,
    upiId: s.upiId,
    receiptPrefix: s.receiptPrefix,
    trialFee: s.trialFee,
    inactiveDays: s.inactiveDays,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  return (
    <form
      class="form"
      onSubmit={(e) => {
        e.preventDefault();
        saveSettings({ ...f, phone: cleanPhone(f.phone), upiId: f.upiId.trim() });
        toast('Gym details saved');
      }}
    >
      <div class="grid-2">
        <Field label="Gym name">{(id) => <input id={id} class="input" value={f.gymName} onInput={(e) => set('gymName', inputValue(e))} />}</Field>
        <Field label="Gym phone">{(id) => <input id={id} class="input" type="tel" value={f.phone} onInput={(e) => set('phone', inputValue(e))} />}</Field>
      </div>
      <Field label="Address on receipts">{(id) => <input id={id} class="input" value={f.address} onInput={(e) => set('address', inputValue(e))} />}</Field>
      <div class="grid-2">
        <Field label="UPI ID" hint="Shown to staff when someone pays by UPI, e.g. gymname@okaxis.">
          {(id, desc) => <input id={id} aria-describedby={desc} class="input" value={f.upiId} onInput={(e) => set('upiId', inputValue(e))} />}
        </Field>
        <Field label="Receipt numbers start with" hint={`Next receipt: ${f.receiptPrefix}${String(s.nextReceipt).padStart(4, '0')}`}>
          {(id, desc) => <input id={id} aria-describedby={desc} class="input" value={f.receiptPrefix} onInput={(e) => set('receiptPrefix', inputValue(e))} />}
        </Field>
        <Field label="Trial day fee (₹)">
          {(id) => <input id={id} class="input" inputMode="numeric" value={f.trialFee} onInput={(e) => set('trialFee', Number(inputValue(e).replace(/\D/g, '')) || 0)} />}
        </Field>
        <Field label="Flag members who haven't come in for (days)">
          {(id) => (
            <input id={id} class="input" inputMode="numeric" value={f.inactiveDays} onInput={(e) => set('inactiveDays', Math.max(3, Number(inputValue(e).replace(/\D/g, '')) || 10))} />
          )}
        </Field>
      </div>
      <div class="form__actions">
        <button class="btn btn--primary" type="submit">
          Save gym details
        </button>
      </div>
    </form>
  );
}

function PlanSettings() {
  const d = db.value!;
  const [plan, setPlan] = useState<Plan | null>(null);
  const [disc, setDisc] = useState<Discount | null>(null);
  return (
    <div class="stack">
      <Section
        title="Plans"
        aside={
          <button class="btn btn--sm" type="button" onClick={() => setPlan({ id: uid(), name: '', months: 1, price: 0, active: true })}>
            <Icon name="plus" size={18} /> Add plan
          </button>
        }
      >
        <div class="list">
          {d.plans.map((p) => (
            <button type="button" class="item" style={{ background: 'none', border: 0, width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => setPlan(p)}>
              <span class="item__main">
                <span class="item__title" style={{ display: 'block' }}>
                  {p.name}
                </span>
                <span class="item__sub" style={{ display: 'block' }}>
                  {plural(p.months, 'month')}
                  {!p.active && ', hidden'}
                </span>
              </span>
              <span class="num">{rupees(p.price)}</span>
              <Icon name="edit" size={18} />
            </button>
          ))}
        </div>
        <p class="small muted">Price changes apply to new plans and renewals. Plans members already have keep their old price.</p>
      </Section>
      <Section
        title="Discounts"
        aside={
          <button class="btn btn--sm" type="button" onClick={() => setDisc({ id: uid(), name: '', percent: 10, active: true })}>
            <Icon name="plus" size={18} /> Add discount
          </button>
        }
      >
        <div class="list">
          {d.discounts.map((x) => (
            <button type="button" class="item" style={{ background: 'none', border: 0, width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => setDisc(x)}>
              <span class="item__main item__title">
                {x.name}
                {!x.active && <span class="muted">, hidden</span>}
              </span>
              <span class="num">{x.percent}%</span>
              <Icon name="edit" size={18} />
            </button>
          ))}
        </div>
        <p class="small muted">Staff can also give a special discount in rupees, with a reason you can see on the member's plan.</p>
      </Section>
      {plan && <PlanSheet plan={plan} onClose={() => setPlan(null)} />}
      {disc && <DiscountSheet disc={disc} onClose={() => setDisc(null)} />}
    </div>
  );
}

function PlanSheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const [p, setP] = useState(plan);
  const valid = p.name.trim() && p.months > 0 && p.price > 0;
  return (
    <Sheet open title={plan.name ? `Edit ${plan.name}` : 'New plan'} onClose={onClose}>
      <Field label="Name">{(id) => <input id={id} class="input" value={p.name} onInput={(e) => setP({ ...p, name: inputValue(e) })} />}</Field>
      <div class="grid-2">
        <Field label="Months">
          {(id) => <input id={id} class="input" inputMode="numeric" value={p.months || ''} onInput={(e) => setP({ ...p, months: Number(inputValue(e).replace(/\D/g, '')) })} />}
        </Field>
        <Field label="Price (₹)">
          {(id) => <input id={id} class="input" inputMode="numeric" value={p.price || ''} onInput={(e) => setP({ ...p, price: Number(inputValue(e).replace(/\D/g, '')) })} />}
        </Field>
      </div>
      <Check label="Offer this plan" checked={p.active} onChange={(v) => setP({ ...p, active: v })} hint="Untick to hide it from new sign-ups." />
      <button
        class="btn btn--primary btn--block"
        type="button"
        disabled={!valid}
        onClick={() => {
          savePlan({ ...p, name: p.name.trim() });
          toast(`${p.name.trim()} plan saved`);
          onClose();
        }}
      >
        Save plan
      </button>
    </Sheet>
  );
}

function DiscountSheet({ disc, onClose }: { disc: Discount; onClose: () => void }) {
  const [x, setX] = useState(disc);
  const valid = x.name.trim() && x.percent > 0 && x.percent < 100;
  return (
    <Sheet open title={disc.name ? `Edit ${disc.name} discount` : 'New discount'} onClose={onClose}>
      <div class="grid-2">
        <Field label="Name" hint="For example: Student, Couple, Diwali offer.">
          {(id, desc) => <input id={id} aria-describedby={desc} class="input" value={x.name} onInput={(e) => setX({ ...x, name: inputValue(e) })} />}
        </Field>
        <Field label="Percent off">
          {(id) => <input id={id} class="input" inputMode="numeric" value={x.percent || ''} onInput={(e) => setX({ ...x, percent: Number(inputValue(e).replace(/\D/g, '')) })} />}
        </Field>
      </div>
      <Check label="Staff can use this discount" checked={x.active} onChange={(v) => setX({ ...x, active: v })} />
      <button
        class="btn btn--primary btn--block"
        type="button"
        disabled={!valid}
        onClick={() => {
          saveDiscount({ ...x, name: x.name.trim() });
          toast('Discount saved');
          onClose();
        }}
      >
        Save discount
      </button>
    </Sheet>
  );
}

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', desk: 'Front desk', trainer: 'Trainer' };

function StaffSettings() {
  const d = db.value!;
  const [edit, setEdit] = useState<Staff | null>(null);
  return (
    <Section
      title="Staff logins"
      aside={
        <button class="btn btn--sm" type="button" onClick={() => setEdit({ id: uid(), name: '', phone: '', role: 'desk', active: true })}>
          <Icon name="plus" size={18} /> Add staff
        </button>
      }
    >
      <div class="list">
        {d.staff.map((s) => (
          <button type="button" class="item" style={{ background: 'none', border: 0, width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => setEdit(s)}>
            <span class="item__main">
              <span class="item__title" style={{ display: 'block' }}>
                {s.name}
              </span>
              <span class="item__sub" style={{ display: 'block' }}>
                {ROLE_LABEL[s.role]}, {fmtPhone(s.phone)}
                {!s.active && ', removed'}
              </span>
            </span>
            <Icon name="edit" size={18} />
          </button>
        ))}
      </div>
      <dl class="facts panel panel--pad small">
        <dt>Owner</dt>
        <dd>Everything: income, expenses, reports and these settings.</dd>
        <dt>Front desk</dt>
        <dd>Members, check-in, payments, renewals, dues and enquiries. No expenses or profit.</dd>
        <dt>Trainer</dt>
        <dd>Members, check-in, training sessions and enquiries. Never sees money.</dd>
      </dl>
      <p class="small muted">
        {DEMO
          ? 'In the real app, each person signs in with this phone number and their own password.'
          : 'Each person signs in with this phone number and their own password. You give them a temporary password; they choose their own the first time.'}
      </p>
      {edit && (DEMO ? <StaffSheet staff={edit} onClose={() => setEdit(null)} /> : <StaffLoginSheet staff={edit} isNew={!d.staff.some((x) => x.id === edit.id)} onClose={() => setEdit(null)} />)}
    </Section>
  );
}

function StaffSheet({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const d = db.value!;
  const [s, setS] = useState(staff);
  const owners = d.staff.filter((x) => x.role === 'owner' && x.active && x.id !== staff.id).length;
  const lastOwner = staff.role === 'owner' && owners === 0;
  const valid = s.name.trim().length > 1 && validPhone(s.phone) && !(lastOwner && (s.role !== 'owner' || !s.active));
  return (
    <Sheet open title={staff.name ? `Edit ${staff.name}` : 'Add staff'} onClose={onClose}>
      <div class="grid-2">
        <Field label="Name">{(id) => <input id={id} class="input" value={s.name} onInput={(e) => setS({ ...s, name: inputValue(e) })} />}</Field>
        <Field label="Mobile number">{(id) => <input id={id} class="input" type="tel" value={s.phone} onInput={(e) => setS({ ...s, phone: inputValue(e) })} />}</Field>
      </div>
      <Choice<Role>
        label="Job"
        value={s.role}
        options={[
          { value: 'desk', label: 'Front desk' },
          { value: 'trainer', label: 'Trainer' },
          { value: 'owner', label: 'Owner' },
        ]}
        onChange={(role) => setS({ ...s, role })}
      />
      <Check label="Can use the app" checked={s.active} onChange={(v) => setS({ ...s, active: v })} hint="Untick when someone leaves; their history stays." />
      {lastOwner && (s.role !== 'owner' || !s.active) && <p class="field__error">Keep at least one owner who can use the app.</p>}
      <button
        class="btn btn--primary btn--block"
        type="button"
        disabled={!valid}
        onClick={() => {
          saveStaff(s);
          toast(`${s.name.trim()} saved`);
          onClose();
        }}
      >
        Save
      </button>
    </Sheet>
  );
}

/** A temporary password that is easy to read out: Iron-4821-Kp */
function makePassword() {
  const n = crypto.getRandomValues(new Uint32Array(3));
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  return `Iron-${1000 + (n[0]! % 9000)}-${letters[n[1]! % letters.length]}${letters[n[2]! % letters.length]!.toLowerCase()}`;
}

function StaffLoginSheet({ staff, isNew, onClose }: { staff: Staff; isNew: boolean; onClose: () => void }) {
  const d = db.value!;
  const [s, setS] = useState(staff);
  const [password, setPassword] = useState(isNew ? makePassword() : '');
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const owners = d.staff.filter((x) => x.role === 'owner' && x.active && x.id !== staff.id).length;
  const lastOwner = staff.role === 'owner' && owners === 0 && !isNew;
  const needPassword = isNew || reset;
  const pwProblem = needPassword ? passwordProblem(password) : null;
  const valid = s.name.trim().length > 1 && validPhone(s.phone) && !(lastOwner && (s.role !== 'owner' || !s.active)) && !pwProblem;

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const saved = await saveStaffLogin(
        { ...s, id: isNew ? '' : s.id, name: s.name.trim(), phone: cleanPhone(s.phone) },
        needPassword ? password : undefined,
      );
      toast(isNew ? `Login made for ${saved.name}` : needPassword ? `New temporary password set for ${saved.name}` : `${saved.name} saved`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Sheet open title={isNew ? 'Add staff' : `Edit ${staff.name}`} onClose={onClose}>
      <div class="grid-2">
        <Field label="Name">{(id) => <input id={id} class="input" value={s.name} onInput={(e) => setS({ ...s, name: inputValue(e) })} />}</Field>
        <Field label="Mobile number" hint="They sign in with this number.">
          {(id, desc) => <input id={id} aria-describedby={desc} class="input" type="tel" value={s.phone} onInput={(e) => setS({ ...s, phone: inputValue(e) })} />}
        </Field>
      </div>
      <Choice<Role>
        label="Job"
        value={s.role}
        options={[
          { value: 'desk', label: 'Front desk' },
          { value: 'trainer', label: 'Trainer' },
          { value: 'owner', label: 'Owner' },
        ]}
        onChange={(role) => setS({ ...s, role })}
      />
      {!isNew && (
        <Check
          label="Can use the app"
          checked={s.active}
          onChange={(v) => setS({ ...s, active: v })}
          hint="Untick when someone leaves: their login stops working at once and their history stays."
        />
      )}
      {lastOwner && (s.role !== 'owner' || !s.active) && <p class="field__error">Keep at least one owner who can use the app.</p>}
      {!isNew && !reset && (
        <div>
          <button class="btn btn--sm btn--ghost" type="button" onClick={() => (setReset(true), setPassword(makePassword()))}>
            Forgot their password? Set a new temporary one
          </button>
        </div>
      )}
      {needPassword && (
        <div class="stack">
          <Field label="Temporary password" hint={`${PASSWORD_RULES} Tell it to them in person; they choose their own the first time they sign in.`}>
            {(id, desc) => (
              <input id={id} aria-describedby={desc} class="input num" autoComplete="off" spellcheck={false} value={password} onInput={(e) => setPassword(inputValue(e))} />
            )}
          </Field>
          <div>
            <button class="btn btn--sm btn--ghost" type="button" onClick={() => setPassword(makePassword())}>
              Make a different one
            </button>
          </div>
          {pwProblem && password && <p class="field__error">{pwProblem}</p>}
        </div>
      )}
      {error && (
        <p class="field__error" role="alert">
          {error}
        </p>
      )}
      <button class="btn btn--primary btn--block" type="button" disabled={!valid || busy} onClick={() => void save()}>
        {busy ? 'Saving…' : isNew ? 'Make the login' : 'Save'}
      </button>
    </Sheet>
  );
}

function MessageSettings() {
  const d = db.value!;
  const [key, setKey] = useState<TemplateKey | null>(null);
  return (
    <Section title="WhatsApp messages">
      <p class="muted">
        These fill in automatically when staff tap a WhatsApp button; staff still press Send. You can write them in Hindi too.
      </p>
      <div class="list">
        {(Object.keys(TEMPLATE_LABELS) as TemplateKey[]).map((k) => (
          <button type="button" class="item" style={{ background: 'none', border: 0, width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => setKey(k)}>
            <span class="item__main">
              <span class="item__title" style={{ display: 'block' }}>
                {TEMPLATE_LABELS[k]}
              </span>
              <span class="item__sub" style={{ display: 'block' }}>
                {d.settings.templates[k]}
              </span>
            </span>
            <Icon name="edit" size={18} />
          </button>
        ))}
      </div>
      {key && <TemplateSheet k={key} onClose={() => setKey(null)} />}
    </Section>
  );
}

function TemplateSheet({ k, onClose }: { k: TemplateKey; onClose: () => void }) {
  const d = db.value!;
  const [text, setText] = useState(d.settings.templates[k]);
  return (
    <Sheet open title={TEMPLATE_LABELS[k]} onClose={onClose}>
      <Field label="Message" hint="Words in {curly brackets} are filled in: {name} first name, {gym}, {plan}, {start}, {end}, {amount}, {days}, {date}, {fee}.">
        {(id, desc) => <textarea id={id} aria-describedby={desc} class="textarea" rows={6} value={text} onInput={(e) => setText(inputValue(e))} />}
      </Field>
      <div class="row">
        <button
          class="btn btn--primary"
          type="button"
          onClick={() => {
            saveSettings({ templates: { ...d.settings.templates, [k]: text } });
            toast('Message saved');
            onClose();
          }}
        >
          Save message
        </button>
        <button class="btn btn--ghost" type="button" onClick={() => setText(DEFAULT_TEMPLATES[k])}>
          Use the original wording
        </button>
      </div>
    </Sheet>
  );
}

/* ---------- Import and data ---------- */

const SAMPLE_CSV = 'Name,Phone,Plan,Start date,Paid,Batch\nRamesh Kumar,9812345678,Quarterly,01/10/2026,2800,Morning\nSunita Devi,9876501234,Monthly,15/10/2026,1200,Evening';

const csvCell = (v: unknown) => {
  const t = String(v ?? '');
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

function downloadCsv(name: string, header: string[], rows: unknown[][]) {
  const text = '\ufeff' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Owner only: after uploading a new version, tells every phone with alerts on that it is ready. */
function UpdateNotice() {
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  if (DEMO) return null;
  return (
    <Section title="Tell phones about an update">
      <p class="muted">After you upload a new version of GymDesk, press this. Every phone with alerts on gets "A new version is ready". Tapping it opens the app on the new version.</p>
      <button class="btn" type="button" disabled={busy} onClick={() => setAsk(true)}>
        Send update notice to all phones
      </button>
      <Sheet open={ask} title="Send the update notice?" onClose={() => setAsk(false)}>
        <p>Every phone that has switched on alerts will get a notification now. Only do this after the new version is uploaded and the CloudFront invalidation says Completed.</p>
        <div class="row">
          <button type="button" class="btn" onClick={() => setAsk(false)}>
            Not yet
          </button>
          <button
            type="button"
            class="btn btn--primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const n = await announceUpdate();
                toast(n ? `Sent to ${plural(n, 'phone')}` : 'No phone has alerts switched on yet');
                setAsk(false);
              } catch (e) {
                toast(e instanceof Error ? e.message : 'The notice could not be sent.');
              } finally {
                setBusy(false);
              }
            }}
          >
            Send now
          </button>
        </div>
      </Sheet>
    </Section>
  );
}

/** Downloads every member and every payment as spreadsheets: a backup, and a way to check PI Desk against another list. */
function ExportData() {
  const d = db.value!;
  const members = () => {
    const rows = index(d).list.map((v) => {
      const m = v.member;
      const old = m.notes.map((n) => /^Number in the old software: (.+)$/.exec(n.text)?.[1]).find(Boolean) ?? '';
      const c = v.current;
      return [m.name, m.phone, v.status, c?.planName ?? '', c?.start ?? '', c?.end ?? '', c?.price ?? '', v.balance, m.joinedOn ?? '', m.gender ?? '', old, m.id];
    });
    downloadCsv(`pi-desk-members-${new Date().toISOString().slice(0, 10)}.csv`, ['Name', 'Phone', 'Status', 'Plan', 'Start', 'End', 'Price', 'Owes', 'Joined', 'Gender', 'Old software number', 'PI Desk id'], rows);
  };
  const payments = () => {
    const name = new Map(d.members.map((m) => [m.id, m]));
    const rows = d.payments.map((p) => [p.date, p.payerName, name.get(p.memberId ?? '')?.phone ?? '', p.amount, p.mode, p.for.label, p.receiptNo, p.note ?? '', p.by]);
    downloadCsv(`pi-desk-payments-${new Date().toISOString().slice(0, 10)}.csv`, ['Date', 'Name', 'Phone', 'Amount', 'Paid by', 'For', 'Receipt', 'Note', 'Taken by'], rows);
  };
  return (
    <Section title="Download your data">
      <p class="muted">Two spreadsheets: every member, and every payment. Keep them as a backup, or to compare with another list.</p>
      <div class="row">
        <button class="btn" type="button" onClick={members}>
          Download members
        </button>
        <button class="btn" type="button" onClick={payments}>
          Download payments
        </button>
      </div>
    </Section>
  );
}

const lastEndOf = (d: { memberships: { memberId: string; end: string }[] }, id: string) => {
  let e = '';
  for (const ms of d.memberships) if (ms.memberId === id && ms.end > e) e = ms.end;
  return e;
};

/** Gives each member the key they have in Gym Book, so members who share a name (and have no phone) are never mixed up. */
function LinkKeys() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ linked: number; already: number; unmatched: string[] } | null>(null);
  const run = () => {
    const table = parseCsv(text);
    const header = (table[0] ?? []).map((h) => h.toLowerCase());
    const cN = header.findIndex((h) => h.includes('name'));
    const cE = header.findIndex((h) => h.includes('end'));
    const cK = header.findIndex((h) => h.includes('key'));
    const rows = table
      .slice(1)
      .map((r) => ({ name: unmangle(r[cN] ?? ''), end: parseLooseDate(r[cE] ?? '') ?? '', key: (r[cK] ?? '').trim().toLowerCase() }))
      .filter((r) => r.name && r.end && /^[0-9a-f]{12,}$/.test(r.key));
    setResult(linkOldKeys(rows));
    setText('');
  };
  return (
    <Section title="Match members with Gym Book">
      <p class="muted">For members who have no phone number or share a name. Paste the Name, End date and Gym Book key columns. Do this before adding their photos.</p>
      <textarea class="input" rows={4} value={text} onInput={(e) => setText(inputValue(e))} placeholder="Name, End date, Gym Book key" />
      <div>
        <button class="btn" type="button" disabled={!text.trim()} onClick={run}>
          Match members
        </button>
      </div>
      {result && (
        <p role="status">
          {result.linked} matched{result.already ? `, ${result.already} already matched` : ''}
          {result.unmatched.length ? `. Not matched: ${result.unmatched.join('; ')}` : '.'}
        </p>
      )}
    </Section>
  );
}

/** Members whose phone number is missing or wrong, with a box to type the right one beside each. */
function FixNumbers() {
  const d = db.value!;
  const bad = d.members.filter((m) => !/^[6-9]\d{9}$/.test(m.phone)).sort((a, b) => lastEndOf(d, b.id).localeCompare(lastEndOf(d, a.id)));
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [err, setErr] = useState<Record<string, string>>({});
  const save = (id: string) => {
    const r = setMemberPhone(id, typed[id] ?? '');
    if (r === 'ok') {
      setTyped((t) => ({ ...t, [id]: '' }));
      setErr((e) => ({ ...e, [id]: '' }));
      toast('Number saved');
    } else setErr((e) => ({ ...e, [id]: r === 'taken' ? 'Another member already has this number.' : 'Enter a 10-digit mobile number.' }));
  };
  return (
    <Section title={`Fix phone numbers (${bad.length})`}>
      <p class="muted">Members with no number or a wrong one, newest plan first. Type the number and tap Save.</p>
      {bad.length === 0 ? (
        <Empty>Every member has a valid number.</Empty>
      ) : (
        <div class="stack">
          {bad.slice(0, 60).map((m) => (
            <div class="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div class="grow">
                <strong>{m.name}</strong>
                <div class="small muted">
                  {m.phone ? `Now: ${m.phone}. ` : ''}Plan ended {lastEndOf(d, m.id) ? fmtDate(lastEndOf(d, m.id)) : 'never started'}
                </div>
                {err[m.id] && <div class="small" style={{ color: 'var(--bad, #ff6b5e)' }}>{err[m.id]}</div>}
              </div>
              <input
                class="input"
                style={{ maxWidth: '170px' }}
                inputMode="numeric"
                aria-label={`Phone number for ${m.name}`}
                value={typed[m.id] ?? ''}
                onInput={(e) => setTyped((t) => ({ ...t, [m.id]: inputValue(e).replace(/\D/g, '').slice(-10) }))}
              />
              <button class="btn btn--sm" type="button" disabled={(typed[m.id] ?? '').length !== 10} onClick={() => save(m.id)}>
                Save
              </button>
            </div>
          ))}
          {bad.length > 60 && <p class="small muted">Showing the first 60. Fix these and the rest appear.</p>}
        </div>
      )}
    </Section>
  );
}

/** Brings in the old software's payment history from a prepared file, so sales match month by month. */
function PaymentHistory() {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [bad, setBad] = useState(0);
  const [busy, setBusy] = useState(false);

  const read = async (file: File) => {
    const table = parseCsv((await file.text()).replace(/^\uFEFF/, ''));
    const head = (table[0] ?? []).map((h) => h.trim().toLowerCase());
    const c = (n: string) => head.indexOf(n);
    const out: HistoryRow[] = [];
    let skipped = 0;
    for (const r of table.slice(1)) {
      const action = (r[c('action')] ?? '').trim();
      const date = (r[c('date')] ?? '').trim();
      const amount = Number((r[c('amount')] ?? '').replace(/\D/g, ''));
      const method = (r[c('method')] ?? '').trim().toLowerCase();
      if (!['date', 'split', 'splitadd', 'add'].includes(action) || !/^\d{4}-\d\d-\d\d$/.test(date) || !(amount > 0)) {
        skipped++;
        continue;
      }
      out.push({
        action: action as HistoryRow['action'],
        receipt: (r[c('receipt')] ?? '').trim() || undefined,
        memberId: (r[c('member id')] ?? '').trim() || undefined,
        date,
        amount,
        method: method === 'upi' || method === 'card' ? method : 'cash',
        invoice: (r[c('invoice')] ?? '').trim(),
        label: (r[c('label')] ?? '').trim() || 'Old plan (old software)',
      });
    }
    setBad(skipped);
    setRows(out);
  };

  const n = (a: string) => rows?.filter((r) => r.action === a).length ?? 0;
  return (
    <Section title="Import old payment history">
      <p class="small">
        For the file made for you from the old software. It sets the real day of payments that were imported earlier, and adds the older payments that are missing, without plans, so dues and plan dates do not change. Importing the same file twice does nothing.
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        disabled={busy}
        onChange={(e) => {
          const el = e.currentTarget as HTMLInputElement;
          const f = el.files?.[0];
          if (f) void read(f);
          el.value = '';
        }}
        aria-label="Choose the payment history file"
      />
      {rows && (
        <div class="stack">
          <p>
            <strong>{n('date')}</strong> dates to set, <strong>{n('split') + n('splitadd')}</strong> payments to split, <strong>{n('add')}</strong> old payments to add
            {bad > 0 && <>, {bad} unreadable rows skipped</>}.
          </p>
          <div>
            <button
              class="btn btn--primary"
              type="button"
              disabled={busy || !rows.length}
              onClick={() => {
                setBusy(true);
                const r = applyPaymentHistory(rows);
                toast(`${r.dated} dates set, ${r.split} split, ${r.added} payments added${r.skipped ? `, ${r.skipped} already done or not found` : ''}. Keep the app open until the yellow bar clears.`);
                setRows(null);
                setBusy(false);
              }}
            >
              Import {rows.length} rows
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}

function DataSettings() {
  const d = db.value!;
  const [text, setText] = useState('');
  const [rows, setRows] = useState<(ImportRow & { problem?: string; update?: boolean; memberId?: string })[] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [update, setUpdate] = useState(false);
  const [noPhone, setNoPhone] = useState(false);
  const [renew, setRenew] = useState(false);

  const read = (csv: string) => {
    const table = parseCsv(csv);
    if (!table.length) return setRows([]);
    const header = table[0]!.map((h) => h.toLowerCase());
    const col = (...names: string[]) => header.findIndex((h) => names.some((n) => h.includes(n)));
    const cName = col('name');
    const cPhone = col('phone', 'mobile');
    const cPlan = col('plan');
    const cStart = col('start');
    const cEnd = col('end', 'expiry');
    const cPaidOn = header.findIndex((h) => h === 'paid on' || h.includes('payment date'));
    const cPaid = header.findIndex((h) => (h.includes('paid') && !h.includes('paid on')) || h.includes('amount'));
    const cBatch = col('batch', 'time');
    const cGender = col('gender');
    const cJoined = col('joined', 'member added');
    const cPrice = col('price');
    const cOld = col('gym book id', 'old id');
    // Family can share one number, so a member is told apart by number + name.
    const key = (ph: string, nm: string) => `${ph}|${normName(nm)}`;
    const existing = new Set(d.members.map((m) => key(m.phone, m.name)));
    const holders = (ph: string) => d.members.filter((m) => m.phone === ph);
    const seenHere = new Set<string>();
    setRows(
      table.slice(1).map((r) => {
        const planText = (r[cPlan] ?? '').toLowerCase();
        const plan = d.plans.find((p) => p.name.toLowerCase() === planText || String(p.months) === planText.replace(/\D/g, ''));
        const phone = cleanPhone(r[cPhone] ?? '');
        const start = parseLooseDate(r[cStart] ?? '') ?? undefined;
        const batchText = (r[cBatch] ?? '').toLowerCase();
        const batch: Batch = batchText.startsWith('e') ? 'evening' : batchText.startsWith('m') ? 'morning' : 'any';
        const row: ImportRow & { problem?: string; update?: boolean; memberId?: string } = {
          name: unmangle(r[cName] ?? ''),
          phone,
          planId: plan?.id,
          start,
          end: parseLooseDate(r[cEnd] ?? '') ?? undefined,
          paid: Number((r[cPaid] ?? '').replace(/\D/g, '')) || undefined,
          paidOn: cPaidOn >= 0 ? parseLooseDate(r[cPaidOn] ?? '') ?? undefined : undefined,
          price: Number((r[cPrice] ?? '').replace(/\D/g, '')) || undefined,
          gender: /^f/i.test(r[cGender] ?? '') ? 'female' : /^m/i.test(r[cGender] ?? '') ? 'male' : undefined,
          joined: parseLooseDate(r[cJoined] ?? '') ?? undefined,
          oldId: (r[cOld] ?? '').trim() || undefined,
          batch,
        };
        if (row.name.trim().length < 2) row.problem = 'No name';
        else if (phone && seenHere.has(key(phone, row.name))) row.problem = 'Same phone number twice in this list';
        else if (!phone && !noPhone) row.problem = 'No phone number (tick the box above to add these)';
        else if (phone && !validPhone(phone)) row.problem = 'Phone is not 10 digits';
        else if (renew && phone && holders(phone).length) {
          const em = holders(phone).find((x) => normName(x.name) === normName(row.name));
          if (!em) row.problem = `Same number, different name (${holders(phone)[0]!.name}): make the name match`;
          else if (!plan || !start) row.problem = 'Needs a plan and start date to renew';
          else if (d.memberships.some((x) => x.memberId === em.id && x.start === start)) row.problem = 'Already has a plan starting that day';
          else row.memberId = em.id;
        }
        else if (phone && (existing.has(key(phone, row.name)) || (update && holders(phone).length === 1))) {
          const em = holders(phone).find((x) => normName(x.name) === normName(row.name)) ?? holders(phone)[0];
          if (!update) row.problem = 'Already a member';
          else if (!em || !canUpdateImported(d, em.id)) row.problem = 'Already a member, has other activity (not changed)';
          else if (!plan || !start) row.problem = 'Needs a plan and start date to update';
          else row.update = true;
        }
        else if (!phone && row.end && d.members.some((m) => !m.phone && normName(m.name) === normName(row.name) && lastEndOf(d, m.id) === row.end)) row.problem = 'Already a member (same name and end date)';
        else if (r[cPlan] && !plan) row.problem = `Unknown plan "${r[cPlan]}"`;
        else if (r[cStart] && !start) row.problem = 'Start date not readable';
        if (!row.problem && phone && !row.memberId) seenHere.add(key(phone, row.name));
        return row;
      }),
    );
  };

  const good = rows?.filter((r) => !r.problem) ?? [];
  const toRenew = good.filter((r) => r.memberId);
  const toAdd = good.filter((r) => !r.update && !r.memberId);
  const toUpdate = good.filter((r) => r.update);
  return (
    <div class="stack">
      <Section title="Import members from Excel">
        <ol class="small" style={{ margin: 0, paddingLeft: '20px', display: 'grid', gap: '4px' }}>
          <li>Put the register in Excel or Google Sheets with these columns: Name, Phone, Plan, Start date, Paid, Batch. Optional extra columns: End date (extra months), Price (if not the usual price), Gender, Joined (first day at the gym) and Gym Book ID.</li>
          <li>Select the rows (with the heading row) and copy them.</li>
          <li>Paste below, then check the list before importing.</li>
        </ol>
        <Field label="Paste rows here" hint={`Example:\n${SAMPLE_CSV.split('\n')[1]}`}>
          {(id, desc) => (
            <textarea
              id={id}
              aria-describedby={desc}
              class="textarea"
              rows={6}
              value={text}
              onInput={(e) => {
                setText(inputValue(e));
                setRows(null);
              }}
            />
          )}
        </Field>
        <label class="row" style={{ gap: '8px', alignItems: 'flex-start' }}>
          <input
            type="checkbox"
            checked={update}
            onChange={(e) => {
              setUpdate((e.currentTarget as HTMLInputElement).checked);
              setRows(null);
            }}
          />
          <span class="small">
            Also correct members I imported earlier (matched by phone number): their plan, start and end dates and amount paid. Members whose plan or payments were changed in the app since are left alone.
          </span>
        </label>
        <label class="row" style={{ gap: '8px', alignItems: 'flex-start' }}>
          <input
            type="checkbox"
            checked={renew}
            onChange={(e) => {
              setRenew((e.currentTarget as HTMLInputElement).checked);
              setRows(null);
            }}
          />
          <span class="small">
            Renewals: add each row as a new plan to the member who already has this phone number and name (a renewal made in the old software). Use an extra column "Paid on" for the day the money was taken.
          </span>
        </label>
        <label class="row" style={{ gap: '8px', alignItems: 'flex-start' }}>
          <input
            type="checkbox"
            checked={noPhone}
            onChange={(e) => {
              setNoPhone((e.currentTarget as HTMLInputElement).checked);
              setRows(null);
            }}
          />
          <span class="small">
            Also add members who have no phone number yet. Add the number later by editing the member; until then WhatsApp and calling don't work for them, and the app can't warn about a duplicate.
          </span>
        </label>
        <div class="row">
          <button class="btn" type="button" disabled={!text.trim()} onClick={() => read(text)}>
            Check rows
          </button>
          <button class="btn btn--ghost" type="button" onClick={() => (setText(SAMPLE_CSV), setRows(null))}>
            Fill in an example
          </button>
        </div>
        {rows && (
          <div class="stack">
            <p>
              <strong>{plural(good.length, 'member')}</strong> ready ({toAdd.length} to add, {toRenew.length} to renew, {toUpdate.length} to correct)
              {rows.length - good.length > 0 && <>, {plural(rows.length - good.length, 'row')} skipped (see below)</>}.
            </p>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Rows to import">
              <table class="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Plan</th>
                    <th>Start</th>
                    <th class="r">Paid</th>
                    <th>Check</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr>
                      <td>{r.name}</td>
                      <td>{r.phone}</td>
                      <td>{d.plans.find((p) => p.id === r.planId)?.name ?? ''}</td>
                      <td>{r.start ?? ''}</td>
                      <td class="r">{r.paid ? rupees(r.paid) : ''}</td>
                      <td class={r.problem ? 'due' : ''}>{r.problem ?? (r.update ? 'Will correct' : r.memberId ? 'Will renew' : 'OK')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <button
                class="btn btn--primary"
                type="button"
                disabled={!good.length}
                onClick={() => {
                  const n = importMembers(toAdd);
                  const u = updateImportedMembers(toUpdate);
                  const rn = addRenewals(toRenew as (ImportRow & { memberId: string })[]);
                  toast(`${plural(n, 'member')} added${rn ? `, ${plural(rn, 'renewal')} added` : ''}${u ? `, ${plural(u, 'member')} corrected` : ''}`);
                  setText('');
                  setRows(null);
                }}
              >
                Import {plural(toAdd.length, 'member')}{toRenew.length ? `, renew ${toRenew.length}` : ''}{toUpdate.length ? ` and correct ${toUpdate.length}` : ''}
              </button>
            </div>
          </div>
        )}
      </Section>

      <LinkKeys />
      <PhotoImport />
      <FixNumbers />
      <PaymentHistory />
      <ExportData />

      {!DEMO && <History />}
      {d.sample && (
        <Section title="Demo data">
          <p class="muted">
            Everything here is sample data saved only in this browser. Reset it to start the demo again with fresh sample members.
          </p>
          <div>
            <button class="btn btn--danger" type="button" onClick={() => setConfirmReset(true)}>
              Reset sample data
            </button>
          </div>
        </Section>
      )}
      <Sheet open={confirmReset} title="Reset the demo?" onClose={() => setConfirmReset(false)}>
        <p>All changes made in this demo, on this device, are replaced with fresh sample data.</p>
        <div class="row">
          <button
            class="btn btn--danger"
            type="button"
            onClick={() => {
              void resetSample();
              setConfirmReset(false);
              signOut();
            }}
          >
            Reset sample data
          </button>
          <button class="btn btn--ghost" type="button" onClick={() => setConfirmReset(false)}>
            Keep my changes
          </button>
        </div>
      </Sheet>
      {!d.members.length && <Empty>No members yet.</Empty>}
    </div>
  );
}

const KIND_LABEL: Record<string, string> = {
  member: 'member',
  membership: 'plan',
  pt: 'training package',
  payment: 'payment',
  enquiry: 'enquiry',
  checkin: 'check-in',
  expense: 'expense',
  reminder: 'reminder',
  plan: 'plan price list',
  discount: 'discount',
  staff: 'staff login',
  settings: 'gym settings',
};

/** Who changed what, from the server's record (last two months). */
function History() {
  const d = db.value!;
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = async () => {
    setBusy(true);
    setError('');
    try {
      setRows(await changeHistory());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const nameOf = (e: AuditEntry) => {
    if (e.c === 'member') return d.members.find((m) => m.id === e.key)?.name;
    if (e.c === 'payment') return d.payments.find((p) => p.id === e.key)?.receiptNo;
    if (e.c === 'staff') return d.staff.find((s) => s.id === e.key)?.name;
    if (e.c === 'enquiry') return d.enquiries.find((x) => x.id === e.key)?.name;
    return undefined;
  };
  return (
    <Section title="Change history">
      <p class="muted">Every change saved by any staff login, newest first: who did it and when.</p>
      <div>
        <button class="btn" type="button" disabled={busy} onClick={() => void load()}>
          {busy ? 'Loading…' : rows ? 'Load again' : 'Show recent changes'}
        </button>
      </div>
      {error && <p class="field__error">{error}</p>}
      {rows && !rows.length && <Empty>No changes yet.</Empty>}
      {rows && rows.length > 0 && (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Recent changes">
          <table class="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 200).map((e) => (
                <tr>
                  <td>
                    {fmtDate(e.at.slice(0, 10))}, {fmtTime(e.at)}
                  </td>
                  <td>{e.by}</td>
                  <td>
                    {e.action === 'remove' ? 'Removed' : e.action === 'add' ? 'Added' : e.action === 'reset password' ? 'New password for' : 'Saved'}{' '}
                    {KIND_LABEL[e.c] ?? e.c}
                    {nameOf(e) ? `: ${nameOf(e)}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

/** Payments kept from members who were deleted: tick some (or all) and remove them. */
function DeletedPayments() {
  const d = db.value!;
  const kept = d.payments.filter((p) => p.deletedMember);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  if (!kept.length) return null;
  const sorted = [...kept].sort((x, y) => y.date.localeCompare(x.date));
  const total = kept.reduce((s, p) => s + p.amount, 0);
  const chosen = kept.filter((p) => picked.has(p.id));
  const chosenTotal = chosen.reduce((s, p) => s + p.amount, 0);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  };
  const remove = () => {
    const n = removeDeletedPaymentsByIds(chosen.map((p) => p.id));
    setConfirming(false);
    setPicked(new Set());
    toast(`${plural(n, 'payment', 'payments')} removed`);
  };
  return (
    <Section title="Payments from deleted members">
      <p class="small muted">
        Kept for the accounts as "Deleted member", without names or numbers: {plural(kept.length, 'payment', 'payments')}, {rupees(total)} in all. Removing them takes them out of your income reports too.
      </p>
      <div class="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <button class="btn btn--sm" type="button" onClick={() => setPicked(new Set(kept.map((p) => p.id)))}>
          Select all {kept.length}
        </button>
        <button class="btn btn--sm btn--ghost" type="button" disabled={!picked.size} onClick={() => setPicked(new Set())}>
          Clear
        </button>
        <span class="small muted num">{picked.size} selected</span>
        <button class="btn btn--sm btn--danger" type="button" disabled={!picked.size} onClick={() => setConfirming(true)}>
          <Icon name="trash" size={16} /> Remove {picked.size || ''}
        </button>
      </div>
      <div class="list">
        {sorted.map((p) => (
          <label class="item" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={picked.has(p.id)} onChange={(e) => toggle(p.id, (e.currentTarget as HTMLInputElement).checked)} aria-label={`Select receipt ${p.receiptNo}`} />
            <span class="item__main">
              <span class="item__title" style={{ display: 'block' }}>
                {rupees(p.amount)} · {p.receiptNo}
              </span>
              <span class="item__sub" style={{ display: 'block' }}>
                {fmtDate(p.date)} · {p.for.label}
              </span>
            </span>
          </label>
        ))}
      </div>
      <Sheet open={confirming} title={`Remove ${plural(chosen.length, 'payment', 'payments')}?`} onClose={() => setConfirming(false)}>
        <p>
          {rupees(chosenTotal)} will disappear from your accounts and income reports. This can't be undone.
        </p>
        <div class="row">
          <button class="btn btn--danger" type="button" onClick={remove}>
            <Icon name="trash" size={18} /> Yes, remove
          </button>
          <button class="btn btn--ghost" type="button" onClick={() => setConfirming(false)}>
            No
          </button>
        </div>
      </Sheet>
    </Section>
  );
}

/* ---------- Import member photos ---------- */

type PhotoMatch = { file: File; member?: { id: string; name: string; hasPhoto: boolean }; why?: string };

const normName = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’'`.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Pick a folder of photos named after the members (name, or name + mobile number when two members share a name). */
function PhotoImport() {
  const d = db.value!;
  const [matches, setMatches] = useState<PhotoMatch[] | null>(null);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);

  const check = (files: File[]) => {
    const byPhone = new Map(d.members.map((m) => [m.phone, m]));
    const byName = new Map<string, typeof d.members>();
    for (const m of d.members) {
      const k = normName(m.name);
      byName.set(k, [...(byName.get(k) ?? []), m]);
    }
    const out: PhotoMatch[] = files
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name))
      .map((file) => {
        const stem = file.name.replace(/\.[^.]+$/, '').trim();
        const ph = /(?:^|\s)([6-9]\d{9})$/.exec(stem)?.[1];
        const key = !ph ? /\s([0-9a-f]{6})$/i.exec(stem)?.[1]?.toLowerCase() : undefined;
        let m = ph ? byPhone.get(ph) : undefined;
        if (key) {
          let hits = d.members.filter((x) => x.oldKey?.startsWith(key));
          // Two members can share the first six characters of the code: the name in the file tells them apart.
          if (hits.length > 1) hits = hits.filter((x) => normName(x.name) === normName(stem.replace(/\s[0-9a-f]{6}$/i, '')));
          if (hits.length === 1) m = hits[0];
          else return { file, why: hits.length ? 'Two members share this code' : 'No member with this Gym Book code yet (run "Match members with Gym Book" first)' };
        }
        if (!m) {
          if (ph) return { file, why: 'No member with this number yet' };
          const list = byName.get(normName(stem)) ?? [];
          if (list.length === 1) m = list[0];
          else if (list.length > 1) return { file, why: 'Two members share this name' };
          else return { file, why: 'No member with this name yet' };
        }
        return { file, member: { id: m.id, name: m.name, hasPhoto: !!m.photo } };
      });
    setMatches(out);
  };

  const ready = (matches ?? []).filter((x) => x.member && (replace || !x.member.hasPhoto));
  const skippedHave = (matches ?? []).filter((x) => x.member && !replace && x.member.hasPhoto).length;
  const notMatched = (matches ?? []).filter((x) => !x.member);

  const [failed, setFailed] = useState<{ name: string; why: string }[]>([]);

  const run = async () => {
    setBusy(true);
    setDone(0);
    setFailed([]);
    let n = 0;
    let finished = 0;
    const bad: { name: string; why: string }[] = [];
    const seen = new Set<string>();
    const todo = ready.filter((x) => {
      if (seen.has(x.member!.id)) return false;
      seen.add(x.member!.id);
      return true;
    });
    // On AWS each photo is uploaded now, three at a time, so a failure is seen here and not lost later.
    const one = async (x: (typeof todo)[number]) => {
      try {
        const photo = await resizePhoto(x.file);
        const key = DEMO ? undefined : await uploadPhoto(x.member!.id, photo);
        n += setMemberPhotos([{ id: x.member!.id, photo, key }]);
      } catch (e) {
        bad.push({ name: x.file.name, why: (e as Error).message || 'The photo could not be read.' });
      }
      finished++;
      setDone(finished);
    };
    let next = 0;
    await Promise.all(
      [0, 1, 2].map(async () => {
        while (next < todo.length) await one(todo[next++]!);
      }),
    );
    setFailed(bad);
    toast(`${plural(n, 'photo')} added${bad.length ? `, ${bad.length} failed (see the list)` : ''}.${DEMO ? '' : ' Keep the app open until the yellow bar clears.'}`);
    setBusy(false);
    setMatches(null);
  };

  return (
    <Section title="Import member photos">
      <ol class="small" style={{ margin: 0, paddingLeft: '20px', display: 'grid', gap: '4px' }}>
        <li>Use a computer. Open the folder of photos, named after each member (Name.jpg, or Name 9876543210.jpg when two members share a name).</li>
        <li>Press Ctrl+A to pick them all, and add them here.</li>
        <li>Check the list, then add the photos.</li>
      </ol>
      <input
        type="file"
        accept="image/*"
        multiple
        disabled={busy}
        onChange={(e) => {
          const el = e.currentTarget as HTMLInputElement;
          check([...(el.files ?? [])]);
          el.value = '';
        }}
        aria-label="Choose member photos"
      />
      {failed.length > 0 && (
        <div class="stack">
          <p class="due">
            <strong>{plural(failed.length, 'photo')}</strong> could not be added. Add these again: {failed.slice(0, 20).map((f) => `${f.name} (${f.why})`).join('; ')}
            {failed.length > 20 && ` and ${failed.length - 20} more`}
          </p>
        </div>
      )}
      {matches && (
        <div class="stack">
          <Check label="Also replace photos members already have" checked={replace} onChange={setReplace} />
          <p>
            <strong>{plural(ready.length, 'photo')}</strong> ready
            {skippedHave > 0 && <>, {skippedHave} skipped (member already has a photo)</>}
            {notMatched.length > 0 && <>, {notMatched.length} not matched</>}.
          </p>
          {notMatched.length > 0 && (
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Photos not matched">
              <table class="table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Why</th>
                  </tr>
                </thead>
                <tbody>
                  {notMatched.slice(0, 60).map((x) => (
                    <tr>
                      <td>{x.file.name}</td>
                      <td class="due">{x.why}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {notMatched.length > 60 && <p class="small muted">…and {notMatched.length - 60} more.</p>}
            </div>
          )}
          {busy && <p class="small num">Adding {done} of {ready.length}… keep this open.</p>}
          <div>
            <button class="btn btn--primary" type="button" disabled={busy || !ready.length} onClick={() => void run()}>
              {busy ? 'Adding…' : `Add ${plural(ready.length, 'photo')}`}
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}
