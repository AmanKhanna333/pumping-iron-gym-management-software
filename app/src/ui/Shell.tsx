import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { db, me, signOut } from '../data/store';
import { can, index } from '../data/derive';
import { path, href } from '../router';
import { Icon } from './Icon';
import { Sheet, Toast } from './kit';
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
  return index(d).list.filter((v) => v.daysLeft !== undefined && v.daysLeft >= -3 && v.daysLeft <= 7).length;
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
  { to: '/attendance', label: 'Attendance', icon: 'clock' },
  { to: '/money', label: 'Money', icon: 'wallet', need: 'money' },
  { to: '/settings', label: 'Settings', icon: 'settings', need: 'owner' },
];

export const allowed = (role: Role | undefined, item: { need?: 'money' | 'owner' }) => !item.need || can(role, item.need);

const isCurrent = (to: string) => {
  const p = path.value.split('?')[0]!;
  if (to === '/') return p === '/';
  if (to === '/members') return p.startsWith('/members') || p.startsWith('/m/');
  if (to === '/enquiries') return p.startsWith('/enquiries') || p.startsWith('/e/');
  return p.startsWith(to);
};

const ROLE: Record<Role, string> = { owner: 'Owner', desk: 'Front desk', trainer: 'Trainer' };

export function Shell({ children }: { children: ComponentChildren }) {
  const role = me.value?.role;
  const items = NAV.filter((n) => allowed(role, n));
  const [more, setMore] = useState(false);
  const dockMain = ['/', '/members', '/checkin', '/enquiries'];
  const moreItems = items.filter((n) => !dockMain.includes(n.to));
  const dockItem = (to: string) => items.find((n) => n.to === to)!;

  return (
    <div class="shell">
      <a class="visually-hidden" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        Skip to content
      </a>
      <nav class="rail" aria-label="Main">
        <div class="rail__brand">
          PUMPING IRON
          <small>Desk</small>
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
          {db.value?.sample && <span class="demo-flag">Demo with sample data</span>}
          <div>
            <strong>{me.value?.name}</strong>
            <div class="small muted">{role && ROLE[role]}</div>
          </div>
          <button class="btn btn--sm" type="button" onClick={signOut}>
            <Icon name="logout" size={18} /> Switch user
          </button>
        </div>
      </nav>

      <div class="content">{children}</div>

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
        <a class="dock__checkin" href={href('/checkin')} aria-current={isCurrent('/checkin') ? 'page' : undefined}>
          <span class="dock__well">
            <Icon name="door" />
          </span>
          Check-in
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
        <div class="row">
          <div class="grow">
            <strong>{me.value?.name}</strong>
            <div class="small muted">{role && ROLE[role]}</div>
          </div>
          <button
            class="btn btn--sm"
            type="button"
            onClick={() => {
              setMore(false);
              signOut();
            }}
          >
            <Icon name="logout" size={18} /> Switch user
          </button>
        </div>
        {db.value?.sample && <span class="demo-flag">Demo with sample data</span>}
      </Sheet>
      <Toast />
    </div>
  );
}
