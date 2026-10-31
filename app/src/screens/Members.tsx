import { useMemo, useState } from 'preact/hooks';
import { db, me } from '../data/store';
import { can, index, type MemberView } from '../data/derive';
import { Page, Avatar, StatusPill, Empty, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { href, path, match, go } from '../router';
import { fmtDay } from '../lib/dates';
import { cleanPhone, rupees } from '../lib/format';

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
        <a class="btn btn--primary btn--sm" href={href('/members/new')}>
          <Icon name="plus" size={18} /> Add
        </a>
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

      {shown.length ? (
        <div class="list" aria-label={`${shown.length} members`}>
          {shown.map((v) => (
            <MemberRow v={v} money={money} />
          ))}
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
    </Page>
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
