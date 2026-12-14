import { useMemo, useState } from 'preact/hooks';
import { db, me, DEMO } from '../data/store';
import { can, index, type MemberView } from '../data/derive';
import { Page, Avatar, StatusPill, Empty, Sheet, Field, toast, inputValue } from '../ui/kit';
import { deleteMemberHere } from '../data/actions';
import { DeleteSheet } from './MemberProfile';
import { deleteMemberCloud } from '../data/cloud';
import { Icon } from '../ui/Icon';
import { href, path, match, go, memberSearch } from '../router';
import { fmtDay } from '../lib/dates';
import { cleanPhone, fmtPhone, plural, rupees } from '../lib/format';

type Filter = 'all' | 'active' | 'expiring' | 'expired' | 'paused' | 'owing' | 'nophone' | 'morning' | 'evening';

const FILTERS: { id: Filter; label: string; money?: boolean; test: (v: MemberView) => boolean }[] = [
  { id: 'active', label: 'Active', test: (v) => v.status === 'active' || v.status === 'expiring' },
  { id: 'expiring', label: 'Ends soon', test: (v) => v.status === 'expiring' },
  { id: 'all', label: 'All', test: () => true },
  { id: 'expired', label: 'Ended', test: (v) => v.status === 'expired' || v.status === 'noplan' },
  { id: 'paused', label: 'Paused', test: (v) => v.status === 'paused' },
  { id: 'owing', label: 'Owes money', money: true, test: (v) => v.balance > 0 },
  { id: 'nophone', label: 'No phone number', test: (v) => !/^[6-9]\d{9}$/.test(v.member.phone) },
  { id: 'morning', label: 'Morning batch', test: (v) => v.member.batch === 'morning' },
  { id: 'evening', label: 'Evening batch', test: (v) => v.member.batch === 'evening' },
];

const MAIN: Filter[] = ['active', 'expiring', 'all'];

export function Members() {
  const d = db.value!;
  const money = can(me.value!.role, 'money');
  const params = match('/members', path.value) ?? {};
  const q = memberSearch.value;
  const setQ = (v: string) => (memberSearch.value = v);
  // Opens on current members. Typing a search looks through everyone, so a lapsed member is still found.
  const chosen = (params.filter as Filter) || 'active';
  const filter: Filter = !params.filter && q.trim() ? 'all' : chosen;
  const setFilter = (f: Filter) => go(f === 'active' ? '/members' : `/members?filter=${f}`, true);
  const { list } = index(d);
  const filters = FILTERS.filter((f) => !f.money || money);
  const owner = me.value!.role === 'owner';
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [deleteFor, setDeleteFor] = useState<MemberView | null>(null);

  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter) ?? FILTERS[0]!;
    const needle = q.trim().toLowerCase();
    const digits = cleanPhone(q);
    let rows = list.filter(f.test);
    if (needle) {
      rows = rows.filter(
        (v) =>
          v.member.name.toLowerCase().includes(needle) ||
          (digits.length >= 3 && v.member.phone.includes(digits)) ||
          String(v.member.no) === needle.replace(/^#/, ''),
      );
    }
    if (filter === 'expiring') rows = [...rows].sort((a, b) => a.daysLeft! - b.daysLeft!);
    if (filter === 'expired') rows = [...rows].sort((a, b) => (b.lastEnd ?? '').localeCompare(a.lastEnd ?? ''));
    if (filter === 'owing') rows = [...rows].sort((a, b) => b.balance - a.balance);
    return rows;
  }, [d, filter, q]);

  return (
    <Page
      title="Members"
      sub={`${list.length} in total`}
      actions={
        <>
          {owner && (
            <button
              class="btn btn--sm"
              type="button"
              aria-pressed={selecting}
              onClick={() => {
                setSelecting(!selecting);
                setPicked(new Set());
              }}
            >
              {selecting ? 'Done' : 'Select'}
            </button>
          )}
          <a class="btn btn--primary btn--sm" href={href('/members/new')}>
            <Icon name="plus" size={18} /> Add
          </a>
        </>
      }
    >
      <div class="stack">
        <label class="visually-hidden" for="member-search">
          Search members
        </label>
        <input
          id="member-search"
          class="input input--search"
          type="search"
          placeholder="Name, phone or member no."
          value={q}
          onInput={(e) => setQ(inputValue(e))}
          autocomplete="off"
        />
        <div class="chips" role="group" aria-label="Show">
          {filters
            .filter((f) => MAIN.includes(f.id))
            .map((f) => (
              <button type="button" class="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
                <span class="count">{list.filter(f.test).length}</span>
              </button>
            ))}
          <label class="visually-hidden" for="more-filter">
            More filters
          </label>
          <select
            id="more-filter"
            class="select chip-select"
            aria-pressed={!MAIN.includes(filter)}
            value={MAIN.includes(filter) ? '' : filter}
            onChange={(e) => setFilter((inputValue(e) || 'all') as Filter)}
          >
            <option value="">More filters</option>
            {filters
              .filter((f) => !MAIN.includes(f.id))
              .map((f) => (
                <option value={f.id}>
                  {f.label} ({list.filter(f.test).length})
                </option>
              ))}
          </select>
        </div>
      </div>

      {selecting && (
        <div class="row" style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--panel)', padding: '8px 0', alignItems: 'center', flexWrap: 'wrap' }}>
          <button class="btn btn--sm" type="button" onClick={() => setPicked(new Set(shown.map((v) => v.member.id)))} disabled={!shown.length}>
            Select all {shown.length}
          </button>
          <button class="btn btn--sm btn--ghost" type="button" onClick={() => setPicked(new Set())} disabled={!picked.size}>
            Clear
          </button>
          <span class="small muted num">{picked.size} selected</span>
          <button class="btn btn--sm btn--danger" type="button" disabled={!picked.size} onClick={() => setConfirming(true)}>
            <Icon name="trash" size={18} /> Delete {picked.size || ''}
          </button>
        </div>
      )}
      {shown.length ? (
        <div class="list" aria-label={`${shown.length} members`}>
          {shown.map((v) =>
            selecting ? (
              <label class="item" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={picked.has(v.member.id)}
                  onChange={(e) => {
                    const next = new Set(picked);
                    if ((e.currentTarget as HTMLInputElement).checked) next.add(v.member.id);
                    else next.delete(v.member.id);
                    setPicked(next);
                  }}
                  aria-label={`Select ${v.member.name}`}
                />
                <Avatar member={v.member} />
                <span class="item__main">
                  <span class="item__title" style={{ display: 'block' }}>
                    {v.member.name}
                  </span>
                  <span class="item__sub" style={{ display: 'block' }}>
                    No. {v.member.no}, {v.member.phone}
                  </span>
                </span>
                <span class="item__end">
                  <StatusPill status={v.status} />
                </span>
              </label>
            ) : (
              <MemberRow v={v} money={money} actions={{ renew: money, edit: true, del: owner }} onDelete={() => setDeleteFor(v)} />
            ),
          )}
        </div>
      ) : (
        <Empty>
          {q ? (
            <>
              <p>No member matches "{q}".</p>
              <a class="btn btn--sm" href={href(`/members/new?name=${encodeURIComponent(q)}`)}>
                <Icon name="plus" size={18} /> Add "{q}" as a new member
              </a>
            </>
          ) : (
            <p>No members in this list.</p>
          )}
        </Empty>
      )}
      {deleteFor && <DeleteSheet v={deleteFor} onClose={() => setDeleteFor(null)} />}
      {confirming && (
        <BulkDelete
          ids={[...picked]}
          onClose={() => setConfirming(false)}
          onDone={() => {
            setConfirming(false);
            setPicked(new Set());
            setSelecting(false);
          }}
        />
      )}
    </Page>
  );
}

/** Owner only: delete the ticked members. Step 1 asks to confirm; step 2 asks what to do with their payments. */
function BulkDelete({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const d = db.value!;
  const names = ids.map((id) => d.members.find((m) => m.id === id)?.name ?? '').filter(Boolean);
  const idSet = new Set(ids);
  const pays = d.payments.filter((p) => p.memberId && idSet.has(p.memberId));
  const paid = pays.reduce((s, p) => s + p.amount, 0);
  const [step, setStep] = useState<1 | 2>(1);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [problem, setProblem] = useState('');
  const offline = !DEMO && !navigator.onLine;
  const needWord = ids.length > 3;
  const ready = !needWord || word.trim().toUpperCase() === 'DELETE';

  const run = async (removePay: boolean) => {
    setBusy(true);
    setProblem('');
    let n = 0;
    try {
      for (const id of ids) {
        if (!db.value!.members.some((m) => m.id === id)) {
          n++;
          setDone(n);
          continue;
        }
        if (DEMO) deleteMemberHere(id, removePay);
        else await deleteMemberCloud(id, removePay);
        n++;
        setDone(n);
      }
      toast(`${plural(n, 'member')} deleted${pays.length ? (removePay ? ', payments removed' : ', payments kept in the accounts') : ''}`);
      onDone();
    } catch (e) {
      setProblem(`${n} deleted, then it stopped: ${(e as Error).message || 'could not delete'}. Choose again to carry on with the rest.`);
      setBusy(false);
    }
  };

  const next = () => (pays.length ? setStep(2) : void run(false));

  return (
    <Sheet open title={step === 1 ? `Delete ${plural(ids.length, 'member')}?` : 'What about their payments?'} onClose={() => (busy ? undefined : onClose())}>
      <div class="stack">
        {step === 1 ? (
          <>
            <p>
              This can't be undone. {names.slice(0, 5).join(', ')}
              {names.length > 5 ? ` and ${names.length - 5} more` : ''} will be removed with their plans, check-ins and photos.
            </p>
            {needWord && (
              <Field label="Type DELETE to confirm">
                {(id, desc) => <input id={id} aria-describedby={desc} class="input" value={word} onInput={(e) => setWord(inputValue(e))} autocomplete="off" />}
              </Field>
            )}
            {offline && <p class="small due">Deleting needs the internet. Try again when this phone is online.</p>}
            <div class="row">
              <button class="btn btn--danger" type="button" disabled={offline || !ready} onClick={next}>
                <Icon name="trash" size={18} /> {pays.length ? 'Continue' : `Yes, delete ${ids.length}`}
              </button>
              <button class="btn btn--ghost" type="button" onClick={onClose}>
                No
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              They have <strong>{plural(pays.length, 'payment', 'payments')}</strong> worth <strong>{rupees(paid)}</strong>.
            </p>
            <div class="stack">
              <button class="btn" type="button" disabled={busy} onClick={() => void run(false)}>
                Keep the payments
              </button>
              <p class="small muted" style={{ margin: 0 }}>
                They stay in the accounts and income reports as "Deleted member", without names or numbers.
              </p>
              <button class="btn btn--danger" type="button" disabled={busy} onClick={() => void run(true)}>
                <Icon name="trash" size={18} /> Remove the payments too
              </button>
              <p class="small muted" style={{ margin: 0 }}>
                They disappear from the totals and income reports as well.
              </p>
            </div>
            {busy && <p class="small num">Deleting {done} of {ids.length}… keep this open.</p>}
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
export function MemberRow({
  v,
  money,
  actions,
  onDelete,
}: {
  v: MemberView;
  money: boolean;
  actions?: { renew: boolean; edit: boolean; del: boolean };
  onDelete?: () => void;
}) {
  const alert = v.status === 'expired' || (money && v.balance > 0);
  const plan = v.current
    ? `${v.current.planName}, ${v.status === 'expired' ? 'ended' : 'ends'} ${fmtDay(v.lastEnd)}`
    : 'No plan yet';
  const link = (
    <a class={`item${alert ? ' item--alert' : ''}`} href={href(`/m/${v.member.id}`)} style={actions ? { borderBottom: 0 } : undefined}>
      <Avatar member={v.member} />
      <span class="item__main">
        <span class="item__title" style={{ display: 'block' }}>
          {v.member.name}
        </span>
        {v.member.phone && (
          <span class="item__sub" style={{ display: 'block' }}>
            {fmtPhone(v.member.phone)}
          </span>
        )}
        <span class="item__sub" style={{ display: 'block' }}>
          No. {v.member.no}, {plan}
        </span>
      </span>
      <span class="item__end">
        <StatusPill status={v.status} />
        {money && v.balance > 0 && <span class="due small num">{rupees(v.balance)} due</span>}
      </span>
    </a>
  );
  if (!actions) return link;
  return (
    <div style={{ borderBottom: '1px solid var(--line, rgba(255,255,255,.08))' }}>
      {link}
      <div class="row" style={{ gap: '8px', padding: '0 12px 12px', flexWrap: 'wrap', alignItems: 'center' }}>
        {actions.renew && (
          <a class="btn btn--primary btn--sm" href={href(`/m/${v.member.id}/plan`)} aria-label={`${v.memberships.length ? 'Renew' : 'Start a plan for'} ${v.member.name}`}>
            <Icon name="refresh" size={18} /> {v.memberships.length ? 'Renew' : 'Start plan'}
          </a>
        )}
        {actions.edit && (
          <a class="btn btn--sm" href={href(`/m/${v.member.id}/edit`)} aria-label={`Edit ${v.member.name}`}>
            <Icon name="edit" size={18} /> Edit
          </a>
        )}
        {actions.del && (
          <button class="btn btn--sm btn--ghost" type="button" aria-label={`Delete ${v.member.name}`} onClick={onDelete}>
            <Icon name="trash" size={18} /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

