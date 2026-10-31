import { useEffect, useState } from 'preact/hooks';
import { db, me } from '../data/store';
import { index, staffDays, busyHours, inactiveMembers, can, type MemberView } from '../data/derive';
import { checkIn, undoCheckIn } from '../data/actions';
import { Page, Section, Avatar, StatusPill, Empty, toast, WaButton } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { href, path, match, go } from '../router';
import { fmtDate, fmtTime, relDays, today, monthKey, monthLabel } from '../lib/dates';
import { plural, rupees } from '../lib/format';
import { firstName, memberVars, memberWa, message } from '../lib/messages';
import { telLink } from '../lib/whatsapp';

const statusLine = (v: MemberView) => {
  if (v.status === 'noplan') return 'No plan';
  if (v.status === 'expired') return `Plan ended ${fmtDate(v.lastEnd)}`;
  if (v.status === 'paused') return `Paused till ${fmtDate(v.pausedTill)}`;
  return v.daysLeft === 0 ? 'Last day of plan' : `${plural(v.daysLeft!, 'day')} left`;
};

export function CheckIn() {
  const d = db.value!;
  const money = can(me.value!.role, 'money');
  const [digits, setDigits] = useState('');
  const [who, setWho] = useState<'members' | 'staff'>(match('/checkin', path.value)?.who === 'staff' ? 'staff' : 'members');
  const { list } = index(d);
  const matches = digits.length >= 3 ? list.filter((v) => v.member.phone.endsWith(digits)) : [];

  const press = (k: string) => setDigits((x) => (k === 'del' ? x.slice(0, -1) : k === 'clear' ? '' : x.length < 4 ? x + k : x));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Escape') press('clear');
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const doCheckIn = (v: MemberView) => {
    const r = checkIn(v.member.id, 'member');
    setDigits('');
    if (r.already) toast(`${firstName(v.member.name)} already checked in at ${fmtTime(r.done.at)}`);
    else
      toast(`${firstName(v.member.name)} checked in${v.status === 'expired' ? ', but the plan has ended' : ''}`, {
        label: 'Undo',
        run: () => undoCheckIn(r.done.id),
      });
  };

  const todays = d.checkins
    .filter((c) => c.kind === 'member' && c.date === today())
    .sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Page title="Check-in" sub={`${plural(todays.length, 'check-in')} today`}>
      <div class="tabs" role="tablist" aria-label="Who is checking in">
        <button type="button" role="tab" class="tab" aria-selected={who === 'members'} onClick={() => setWho('members')}>
          Members
        </button>
        <button type="button" role="tab" class="tab" aria-selected={who === 'staff'} onClick={() => setWho('staff')}>
          Staff
        </button>
      </div>

      {who === 'members' ? (
        <div class="kiosk">
          <div class="stack">
            <p class="muted" id="digits-label">
              Type the last 4 digits of the member's mobile number.
            </p>
            <div class="digits" role="status" aria-labelledby="digits-label" aria-live="polite">
              {[0, 1, 2, 3].map((i) => (
                <span class={`digit${digits[i] ? ' digit--on' : ''}`}>{digits[i] ?? ''}</span>
              ))}
            </div>
            <div class="keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
                <button type="button" class="key" onClick={() => press(k)}>
                  {k}
                </button>
              ))}
              <button type="button" class="key key--muted" onClick={() => press('clear')}>
                Clear
              </button>
              <button type="button" class="key" onClick={() => press('0')}>
                0
              </button>
              <button type="button" class="key key--muted" onClick={() => press('del')} aria-label="Delete last digit">
                <Icon name="back" />
              </button>
            </div>
          </div>

          <div class="stack">
            {digits.length < 3 ? (
              <Empty>Matching members appear here after 3 digits. Tap their photo to check them in.</Empty>
            ) : matches.length ? (
              matches.map((v) => (
                <button type="button" class={`match${v.status === 'expired' || v.status === 'noplan' ? ' item--alert' : ''}`} style={{ position: 'relative' }} onClick={() => doCheckIn(v)}>
                  <Avatar member={v.member} size="xl" />
                  <span class="stack" style={{ gap: '6px' }}>
                    <strong style={{ fontSize: '1.375rem' }}>{v.member.name}</strong>
                    <span class="row">
                      <StatusPill status={v.status} />
                      <span class={v.status === 'expired' ? 'due' : 'muted'}>{statusLine(v)}</span>
                    </span>
                    {money && v.balance > 0 && <span class="due small">{rupees(v.balance)} due</span>}
                    <span class="btn btn--primary btn--sm" style={{ alignSelf: 'flex-start' }}>
                      <Icon name="check" size={18} /> Check in
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <Empty>
                <p>No member's number ends in {digits}.</p>
                <a class="btn btn--sm" href={href('/members/new')}>
                  <Icon name="plus" size={18} /> Add a new member
                </a>
              </Empty>
            )}

            <Section title="Latest check-ins">
              {todays.length ? (
                <div class="list">
                  {todays.slice(0, 6).map((c) => {
                    const v = index(d).views.get(c.personId);
                    if (!v) return null;
                    return (
                      <a class="item" href={href(`/m/${v.member.id}`)} style={{ minHeight: '52px' }}>
                        <Avatar member={v.member} />
                        <span class="item__main item__title">{v.member.name}</span>
                        <span class="num muted">{fmtTime(c.at)}</span>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <Empty>Nobody has checked in yet today.</Empty>
              )}
            </Section>
          </div>
        </div>
      ) : (
        <StaffCheckIn />
      )}
    </Page>
  );
}

function StaffCheckIn() {
  const d = db.value!;
  const rows = staffDays(d);
  return (
    <div class="list">
      {rows.map(({ staff, today: here }) => (
        <div class="item">
          <span class="avatar" aria-hidden="true">
            {staff.name
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(0, 2)}
          </span>
          <span class="item__main">
            <span class="item__title" style={{ display: 'block' }}>
              {staff.name}
            </span>
            <span class="item__sub" style={{ display: 'block' }}>
              {here ? `Here since ${fmtTime(here.at)}` : 'Not checked in today'}
            </span>
          </span>
          {here ? (
            <span class="pill pill--active">Present</span>
          ) : (
            <button
              class="btn btn--sm btn--primary"
              type="button"
              onClick={() => {
                const r = checkIn(staff.id, 'staff');
                toast(`${firstName(staff.name)} marked present`, { label: 'Undo', run: () => undoCheckIn(r.done.id) });
              }}
            >
              Mark present
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------- Attendance ---------- */

type Tab = 'today' | 'away' | 'busy' | 'staff';

export function Attendance() {
  const d = db.value!;
  const tab: Tab = (match('/attendance', path.value)?.tab as Tab) || 'today';
  const setTab = (t: Tab) => go(t === 'today' ? '/attendance' : `/attendance?tab=${t}`, true);
  const away = inactiveMembers(d, d.settings.inactiveDays);
  const todays = d.checkins.filter((c) => c.kind === 'member' && c.date === today()).sort((a, b) => b.at.localeCompare(a.at));
  const { views } = index(d);
  return (
    <Page title="Attendance">
      <div class="tabs" role="tablist" aria-label="Attendance">
        {(
          [
            ['today', `Today (${todays.length})`],
            ['away', `Not coming (${away.length})`],
            ['busy', 'Busy hours'],
            ['staff', 'Staff'],
          ] as [Tab, string][]
        ).map(([t, label]) => (
          <button type="button" role="tab" class="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'today' &&
        (todays.length ? (
          <div class="list" role="tabpanel">
            {todays.map((c) => {
              const v = views.get(c.personId);
              if (!v) return null;
              return (
                <a class="item" href={href(`/m/${v.member.id}`)}>
                  <Avatar member={v.member} />
                  <span class="item__main">
                    <span class="item__title" style={{ display: 'block' }}>
                      {v.member.name}
                    </span>
                    <span class="item__sub" style={{ display: 'block' }}>
                      {statusLine(v)}
                    </span>
                  </span>
                  <span class="num">{fmtTime(c.at)}</span>
                </a>
              );
            })}
          </div>
        ) : (
          <Empty>Nobody has checked in yet today.</Empty>
        ))}

      {tab === 'away' && (
        <div class="stack" role="tabpanel">
          <p class="muted">
            Members on a plan who haven't come in for {d.settings.inactiveDays} days or more. A quick call often brings them back before they quit.
          </p>
          {away.length ? (
            <div class="list">
              {away.map(({ v, away: days, never }) => (
                <div class="item item--stack">
                  <Avatar member={v.member} />
                  <a class="item__main" href={href(`/m/${v.member.id}`)} style={{ color: 'inherit', textDecoration: 'none' }}>
                    <span class="item__title" style={{ display: 'block' }}>
                      {v.member.name}
                    </span>
                    <span class="item__sub" style={{ display: 'block' }}>
                      {never ? `No visits since the plan started (${days} days)` : `Last came ${relDays(-days)}`}, plan ends {fmtDate(v.lastEnd)}
                    </span>
                  </a>
                  <span class="item__actions">
                    <a class="icon-btn" href={telLink(v.member.phone)} aria-label={`Call ${v.member.name}`}>
                      <Icon name="phone" size={20} />
                    </a>
                    <WaButton small href={memberWa(v.member, message(d, 'missYou', { ...memberVars(v), days }))} label="Check on them" />
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty>Everyone on a plan has come in recently.</Empty>
          )}
        </div>
      )}

      {tab === 'busy' && <BusyHours />}

      {tab === 'staff' && (
        <div class="stack" role="tabpanel">
          <p class="muted">Days present in {monthLabel(monthKey(today()), true)}.</p>
          <div class="list">
            {staffDays(d).map(({ staff, days, today: here }) => (
              <div class="item">
                <span class="item__main">
                  <span class="item__title" style={{ display: 'block' }}>
                    {staff.name}
                  </span>
                  <span class="item__sub" style={{ display: 'block' }}>
                    {here ? `Here today since ${fmtTime(here.at)}` : 'Not in today'}
                  </span>
                </span>
                <span class="num" style={{ fontSize: '1.5rem' }}>
                  {days}
                </span>
                <span class="muted small">days</span>
              </div>
            ))}
          </div>
          <div>
            <a class="btn" href={href('/checkin?who=staff')}>
              Mark staff present
            </a>
          </div>
        </div>
      )}
    </Page>
  );
}

function BusyHours() {
  const d = db.value!;
  const hours = busyHours(d);
  const max = Math.max(1, ...hours.map((h) => h.avg));
  const peak = hours.reduce((a, b) => (b.avg > a.avg ? b : a));
  const label = (h: number) => (h === 12 ? '12p' : h > 12 ? `${h - 12}p` : `${h}a`);
  const long = (h: number) => (h === 12 ? '12 noon' : h > 12 ? `${h - 12} PM` : `${h} AM`);
  return (
    <div class="stack" role="tabpanel">
      <p>
        Busiest hour: <strong>{long(peak.hour)}</strong>, with about <strong>{peak.avg.toFixed(1)}</strong> members arriving on an average day.
      </p>
      <div class="panel panel--pad">
        <div class="bars" role="img" aria-label={`Average members arriving each hour over the last 30 days. Busiest at ${long(peak.hour)}.`}>
          {hours.map((h) => (
            <div class="bar" title={`${long(h.hour)}: ${h.avg.toFixed(1)} a day`}>
              <div class={`bar__fill${h.hour === peak.hour ? '' : ' bar__fill--quiet'}`} style={{ height: `${(h.avg / max) * 100}%` }} />
              <span class="bar__label">{label(h.hour)}</span>
            </div>
          ))}
        </div>
      </div>
      <p class="small muted">Average check-ins per open day, by the hour they arrived, over the last 30 days.</p>
    </div>
  );
}
