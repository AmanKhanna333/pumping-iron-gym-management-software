import { useMemo, useState } from 'preact/hooks';
import { db, me, DEMO } from '../data/store';
import { can, index, type MemberView } from '../data/derive';
import { Page, Avatar, StatusPill, Empty, Sheet, Check, Field, toast, inputValue } from '../ui/kit';
import { deleteMemberHere } from '../data/actions';
import { deleteMemberCloud } from '../data/cloud';
import { Icon } from '../ui/Icon';
import { href, path, match, go } from '../router';
import { fmtDay } from '../lib/dates';
import { cleanPhone, plural, rupees } from '../lib/format';

type Filter = 'all' | 'active' | 'expiring' | 'expired' | 'paused' | 'owing' | 'morning' | 'evening';

const FILTERS: { id: Filter; label: string; money?: boolean; test: (v: MemberView) => boolean }[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'active', label: 'Active', test: (v) => v.status === 'active' },
  { id: 'expiring', label: 'Ends soon', test: (v) => v.status === 'expiring' },
  { id: 'expired', label: 'Expired', test: (v) => v.status === 'expired' || v.status === 'noplan' },
  { id: 'paused', label: 'Paused', test: (v) => v.status === 'paused' },
  { id: 'owing', label: 'Owes money', money: true, test: (v) => v.balance > 0 },
  { id: 'morning', label: 'Morning batch', test: (v) => v.member.batch === 'morning' },
  { id: 'evening', label: 'Evening batch', test: (v) => v.member.batch === 'evening' },
];

export function Members() {
  const d = db.value!;
  const money = can(me.value!.role, 'money');
  const params = match('/members', path.value) ?? {};
  const [q, setQ] = useState('');
  const filter = (params.filter as Filter) || 'all';
  const setFilter = (f: Filter) => go(f === 'all' ? '/members' : `/members?filter=${f}`, true);
  const { list } = index(d);
  const filters = FILTERS.filter((f) => !f.money || money);
  const owner = me.value!.role === 'owner';
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);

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
          {filters.map((f) => (
            <button type="button" class="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
              <span class="count">{list.filter(f.test).length}</span>
            </button>
          ))}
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
              <MemberRow v={v} money={money} />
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

/** Owner only: delete the ticked members, one after another, after a clear warning. */
function BulkDelete({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const d = db.value!;
  const names = ids.map((id) => d.members.find((m) => m.id === id)?.name ?? '').filter(Boolean);
  const [removePay, setRemovePay] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [problem, setProblem] = useState('');
  const offline = !DEMO && !navigator.onLine;
  const needWord = ids.length > 3;
  const ready = !needWord || word.trim().toUpperCase() === 'DELETE';

  const run = async () => {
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
      toast(`${plural(n, 'member')} deleted`);
      onDone();
    } catch (e) {
      setProblem(`${n} deleted, then it stopped: ${(e as Error).message || 'could not delete'}. Tap Delete again to carry on with the rest.`);
      setBusy(false);
    }
  };

  return (
    <Sheet open title={`Delete ${plural(ids.length, 'member')}?`} onClose={() => (busy ? undefined : onClose())}>
      <div class="stack">
        <p>
          This can't be undone. {names.slice(0, 5).join(', ')}
          {names.length > 5 ? ` and ${names.length - 5} more` : ''} will be removed with their plans, check-ins and photos.
        </p>
        <Check
          label="Also remove their payments from the accounts"
          hint="Off: payments stay in the accounts as “Deleted member”. On: the money disappears from the totals too."
          checked={removePay}
          onChange={setRemovePay}
        />
        {needWord && (
          <Field label="Type DELETE to confirm">
            {(id, desc) => <input id={id} aria-describedby={desc} class="input" value={word} onInput={(e) => setWord(inputValue(e))} autocomplete="off" />}
          </Field>
        )}
        {offline && <p class="small due">Deleting needs the internet. Try again when this phone is online.</p>}
        {busy && <p class="small num">Deleting {done} of {ids.length}… keep this open.</p>}
        {problem && (
          <p class="small due" role="alert">
            {problem}
          </p>
        )}
        <div class="row">
          <button class="btn btn--danger" type="button" disabled={busy || offline || !ready} onClick={() => void run()}>
            <Icon name="trash" size={18} /> {busy ? 'Deleting…' : `Yes, delete ${ids.length}`}
          </button>
          <button class="btn btn--ghost" type="button" onClick={onClose} disabled={busy}>
            No
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function MemberRow({ v, money }: { v: MemberView; money: boolean }) {
  const alert = v.status === 'expired' || (money && v.balance > 0);
  const plan = v.current
    ? `${v.current.planName}, ${v.status === 'expired' ? 'ended' : 'ends'} ${fmtDay(v.lastEnd)}`
    : 'No plan yet';
  return (
    <a class={`item${alert ? ' item--alert' : ''}`} href={href(`/m/${v.member.id}`)}>
      <Avatar member={v.member} />
      <span class="item__main">
        <span class="item__title" style={{ display: 'block' }}>
          {v.member.name}
        </span>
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
}
