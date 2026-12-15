import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { db, me, signOut, DEMO } from '../data/store';
import { leave, syncState, waiting } from '../data/cloud';
import { updateReady, reloadNow } from '../lib/updates';
import { can, index, DUE_SOON_DAYS } from '../data/derive';
import { path, href } from '../router';
import { Icon } from './Icon';
import { Sheet, Toast, topbarEnd } from './kit';
import { NoticeBell, NoticeSheet } from './Notices';
import { theme, toggleTheme } from '../lib/theme';
import { InstallItem } from './Install';
import { PasswordSheet } from './PasswordSheet';
import { AlertsSheet } from './AlertsSheet';
import { today } from '../lib/dates';
import type { Role } from '../data/types';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  need?: 'money' | 'owner';
  count?: () => number;
}

const renewalsDue = () => {
  const d = db.value!;
  return index(d).list.filter((v) => v.daysLeft !== undefined && v.daysLeft >= -3 && v.daysLeft <= DUE_SOON_DAYS).length;
};
const callsDue = () =>
  db.value!.enquiries.filter((e) => ['new', 'called', 'trial'].includes(e.status) && (!e.nextCall || e.nextCall <= today())).length;
const duesCount = () => index(db.value!).list.filter((v) => v.balance > 0).length;

export const NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/checkin', label: 'Check-in', icon: 'door' },
  { to: '/members', label: 'Members', icon: 'users' },
  { to: '/renewals', label: 'Renewals', icon: 'refresh', need: 'money', count: renewalsDue },
  { to: '/dues', label: 'Dues', icon: 'rupee', need: 'money', count: duesCount },
  { to: '/enquiries', label: 'Enquiries', icon: 'chat', count: callsDue },
  { to: '/festivals', label: 'Festival greetings', icon: 'gift', need: 'money' },
  { to: '/attendance', label: 'Attendance', icon: 'clock' },
  { to: '/money', label: 'Money', icon: 'wallet', need: 'money' },
  { to: '/settings', label: 'Settings', icon: 'settings', need: 'owner' },
];

export const allowed = (role: Role | undefined, item: { need?: 'money' | 'owner' }) => !item.need || can(role, item.need);

const isCurrent = (to: string) => {
  const p = path.value.split('?')[0]!;
  if (to === '/') return p === '/';
  if (to === '/members') return (p.startsWith('/members') && p !== '/members/new') || p.startsWith('/m/');
  if (to === '/enquiries') return p.startsWith('/enquiries') || p.startsWith('/e/');
  return p.startsWith(to);
};

const ROLE: Record<Role, string> = { owner: 'Owner', desk: 'Front desk', trainer: 'Trainer' };

topbarEnd.value = (
  <>
    <ThemeButton />
    <NoticeBell />
  </>
);

export function Shell({ children }: { children: ComponentChildren }) {
  const role = me.value?.role;
  const items = NAV.filter((n) => allowed(role, n));
  const [more, setMore] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [password, setPassword] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const switchUser = () => {
    setMore(false);
    if (DEMO) return signOut();
    if (waiting.value > 0) return setConfirmLeave(true);
    void leave();
  };
  const dockMain = ['/', '/members', '/enquiries'];
  const moreItems = items.filter((n) => !dockMain.includes(n.to));
  const dockItem = (to: string) => items.find((n) => n.to === to)!;

  return (
    <div class="shell" data-sync={DEMO ? undefined : !waiting.value ? 'saved' : syncState.value === 'saved' ? 'pending' : syncState.value}>
      <a class="visually-hidden" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        Skip to content
      </a>
      <nav class="rail" aria-label="Main">
        <div class="rail__brand">
          GYMDESK
          <small>Pumping Iron Gym</small>
        </div>
        {items.map((n) => {
          const c = n.count?.() ?? 0;
          return (
            <a href={href(n.to)} aria-current={isCurrent(n.to) ? 'page' : undefined}>
              <Icon name={n.icon} />
              {n.label}
              {c > 0 && <span class="count num muted">{c}</span>}
            </a>
          );
        })}
        <div class="rail__foot">
          <InstallItem compact />
          {db.value?.sample && <span class="demo-flag">Demo with sample data</span>}
          <div>
            <strong>{me.value?.name}</strong>
            <div class="small muted">{role && ROLE[role]}</div>
          </div>
          {!DEMO && <SyncNote />}
          <button class="btn btn--sm" type="button" onClick={switchUser}>
            <Icon name="logout" size={18} /> {DEMO ? 'Switch user' : 'Sign out'}
          </button>
          {!DEMO && (
            <button class="linkbtn small" type="button" onClick={() => setPassword(true)}>
              Change my password
            </button>
          )}
          {!DEMO && (
            <button class="linkbtn small" type="button" onClick={() => setAlerts(true)}>
              Renewal alerts on this phone
            </button>
          )}
        </div>
      </nav>

      <div class="content">
        {!DEMO && <SyncBar />}
        {!DEMO && <UpdateBar />}
        {children}
      </div>

      <nav class="dock" aria-label="Main">
        {['/', '/members'].map((to) => {
          const n = dockItem(to);
          return (
            <a href={href(n.to)} aria-current={isCurrent(n.to) ? 'page' : undefined}>
              <Icon name={n.icon} />
              {n.label}
            </a>
          );
        })}
        <a class="dock__checkin" href={href('/members/new')} aria-current={isCurrent('/members/new') ? 'page' : undefined}>
          <span class="dock__well">
            <Icon name="plus" size={26} />
          </span>
          Add member
        </a>
        <a href={href('/enquiries')} aria-current={isCurrent('/enquiries') ? 'page' : undefined}>
          <Icon name="chat" />
          Enquiries
        </a>
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" aria-current={moreItems.some((n) => isCurrent(n.to)) ? 'page' : undefined}>
          <Icon name="grid" />
          More
        </button>
      </nav>

      <Sheet open={more} title="More" onClose={() => setMore(false)}>
        <div class="list">
          {moreItems.map((n) => {
            const c = n.count?.() ?? 0;
            return (
              <a class="item" href={href(n.to)} onClick={() => setMore(false)}>
                <Icon name={n.icon} />
                <span class="item__main item__title">{n.label}</span>
                {c > 0 && <span class="num">{c}</span>}
                <Icon name="next" size={18} />
              </a>
            );
          })}
        </div>
        <InstallItem onDone={() => setMore(false)} />
        <div class="row">
          <div class="grow">
            <strong>{me.value?.name}</strong>
            <div class="small muted">{role && ROLE[role]}</div>
          </div>
          <button class="btn btn--sm" type="button" onClick={switchUser}>
            <Icon name="logout" size={18} /> {DEMO ? 'Switch user' : 'Sign out'}
          </button>
        </div>
        {!DEMO && (
          <button
            class="linkbtn"
            type="button"
            onClick={() => {
              setMore(false);
              setPassword(true);
            }}
          >
            Change my password
          </button>
        )}
        {!DEMO && (
          <button
            class="linkbtn"
            type="button"
            onClick={() => {
              setMore(false);
              setAlerts(true);
            }}
          >
            Renewal alerts on this phone
          </button>
        )}
        {!DEMO && <SyncNote />}
        {db.value?.sample && <span class="demo-flag">Demo with sample data</span>}
      </Sheet>
      <Sheet open={confirmLeave} title="Some changes haven't been saved yet" onClose={() => setConfirmLeave(false)}>
        <p>
          {waiting.value === 1 ? '1 change is' : `${waiting.value} changes are`} still on this phone, waiting for the internet. If you sign out now, they are
          sent the next time you sign in on this phone.
        </p>
        <div class="row">
          <button class="btn btn--primary" type="button" onClick={() => setConfirmLeave(false)}>
            Stay signed in
          </button>
          <button
            class="btn btn--ghost"
            type="button"
            onClick={() => {
              setConfirmLeave(false);
              void leave();
            }}
          >
            Sign out anyway
          </button>
        </div>
      </Sheet>
      {!DEMO && <PasswordSheet open={password} onClose={() => setPassword(false)} />}
      {!DEMO && <AlertsSheet open={alerts} onClose={() => setAlerts(false)} />}
      <NoticeSheet />
      <Toast />
    </div>
  );
}

const changesText = (n: number) => (n === 1 ? '1 change' : `${n} changes`);

/** A strip above the page while changes are waiting for the internet. Quiet when everything is saved. */
function SyncBar() {
  const s = syncState.value;
  const n = waiting.value;
  if (s === 'saved' || s === 'saving' || n === 0) return null;
  return (
    <div class="syncbar" role="status">
      <Icon name="clock" size={18} />
      <span>
        {s === 'offline' ? 'No internet. ' : 'Not saved yet. '}
        {changesText(n)} on this phone will be sent automatically.
      </span>
    </div>
  );
}

/** Shown when a newer version of the app is ready. Updating waits until every change has been saved. */
function UpdateBar() {
  if (!updateReady.value) return null;
  const n = waiting.value;
  return (
    <div class="syncbar" role="status">
      <Icon name="refresh" size={18} />
      <span>{n ? 'A new version is ready. It can be installed once your changes are saved.' : 'A new version of GymDesk is ready.'}</span>
      <button class="btn btn--sm btn--primary" type="button" disabled={n > 0} onClick={reloadNow}>
        Update
      </button>
    </div>
  );
}

/** One line in the menu saying whether everything has reached the server. */
function SyncNote() {
  const s = syncState.value;
  const n = waiting.value;
  return (
    <span class="small muted" role="status">
      {s === 'saving' ? 'Saving…' : n ? `${changesText(n)} waiting to be saved` : 'All changes saved'}
    </span>
  );
}

/** Dark / light switch. Remembered on this phone. */
function ThemeButton() {
  const light = theme.value === 'light';
  return (
    <button class="icon-btn" type="button" onClick={toggleTheme} aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}>
      <Icon name={light ? 'moon' : 'sun'} />
    </button>
  );
}
