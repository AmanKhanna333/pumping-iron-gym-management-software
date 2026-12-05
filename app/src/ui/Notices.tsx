import { useEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import { db, me } from '../data/store';
import { notices, NOTICE_LABEL, type Notice, type NoticeKind } from '../data/notices';
import { href, path } from '../router';
import { Icon } from './Icon';
import { Sheet, Empty } from './kit';
import { DUE_SOON_DAYS } from '../data/derive';

const ICON: Record<NoticeKind, string> = { renewal: 'refresh', ended: 'alert', due: 'rupee', call: 'phone', festival: 'gift' };

/** How many things need doing (the festival reminder doesn't count; it's a nudge, not a job). */
export const noticeCount = (list: Notice[]) => list.filter((n) => n.kind !== 'festival').length;

/** Open or closed. The list is drawn by the shell, outside the top bar (whose blur would trap it). */
const open = signal(false);

/**
 * Notifications the person has crossed off, kept on this device. Crossing one off only hides it from
 * the bell: the member, the plan and the money owed are not touched. It comes back by itself if the same thing
 * happens again later (it is forgotten once the situation is gone, for example after the member renews or pays).
 */
const storeKey = () => 'pi-dismissed-notices';
const readDismissed = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(storeKey()) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
};
const dismissed = signal<Set<string>>(readDismissed());
const dismissedSet = () => dismissed.value;
const saveDismissed = (s: Set<string>) => {
  dismissed.value = s;
  try {
    localStorage.setItem(storeKey(), JSON.stringify([...s]));
  } catch {
    /* storage full or blocked: it just comes back next time */
  }
};
const dismiss = (ids: string[]) => saveDismissed(new Set([...dismissedSet(), ...ids]));
const visible = (list: Notice[]) => {
  const gone = dismissedSet();
  return list.filter((n) => !gone.has(n.id));
};
/** Forget crossed-off notices whose situation has ended, so they can appear again if it recurs. */
const forgetEnded = (all: Notice[]) => {
  const gone = dismissedSet();
  if (!gone.size) return;
  const live = new Set(all.map((n) => n.id));
  const keep = [...gone].filter((id) => live.has(id));
  if (keep.length !== gone.size) saveDismissed(new Set(keep));
};
const setOpen = (v: boolean) => (open.value = v);

/** The bell in the top bar: a count; tapping it opens the list. */
export function NoticeBell() {
  const d = db.value;
  const role = me.value?.role;
  const all = d && role ? notices(d, role) : [];
  const list = visible(all);
  const count = noticeCount(list);
  const urgent = list.some((n) => n.urgent);

  // The number on the app's icon on the home screen, where the phone supports it.
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    try {
      if (count > 0) void nav.setAppBadge?.(count).catch(() => undefined);
      else void nav.clearAppBadge?.().catch(() => undefined);
    } catch {
      /* not supported here */
    }
  }, [count]);

  useEffect(() => {
    if (d && role) forgetEnded(all);
  });

  // No bell when there is nothing to look at.
  if (!d || !role || count === 0) return null;
  return (
    <>
      <button
        type="button"
        class={`icon-btn bell${urgent ? ' bell--urgent' : ''}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={count ? `Notifications: ${count} need attention` : 'Notifications: nothing new'}
      >
        <Icon name="bell" />
        {count > 0 && (
          <span class="bell__count num" aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
    </>
  );
}

/** The list of what needs attention today. */
export function NoticeSheet() {
  const d = db.value;
  const role = me.value?.role;
  const where = path.value;
  // Moving to another page closes the list.
  useEffect(() => {
    setOpen(false);
  }, [where]);
  if (!d || !role) return null;
  const list = visible(notices(d, role));
  return (
    <>
      <Sheet open={open.value} title="Needs attention" onClose={() => setOpen(false)}>
        {list.length ? (
          <div class="stack">
            <div>
              <button class="btn btn--sm btn--ghost" type="button" onClick={() => dismiss(list.map((n) => n.id))}>
                Clear all {list.length}
              </button>
            </div>
            <div class="list">
              {list.map((n) => (
                <div class={`item notice${n.urgent ? ' item--alert' : ''}`} style={{ paddingRight: '4px' }}>
                  <a
                    href={href(n.to)}
                    onClick={() => setOpen(false)}
                    style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0, color: 'inherit', textDecoration: 'none' }}
                  >
                    <span class={`avatar notice__icon notice__icon--${n.kind}`} aria-hidden="true">
                      <Icon name={ICON[n.kind]} size={18} />
                    </span>
                    <span class="item__main">
                      <span class="item__title" style={{ display: 'block' }}>
                        {n.title}
                      </span>
                      <span class="item__sub" style={{ display: 'block' }}>
                        <span class="notice__kind">{NOTICE_LABEL[n.kind]}</span> · {n.text}
                      </span>
                    </span>
                  </a>
                  <button class="icon-btn" type="button" aria-label={`Remove the notification for ${n.title}`} onClick={() => dismiss([n.id])}>
                    <Icon name="x" size={18} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <Empty>Nothing needs you right now.</Empty>
        )}
        <p class="small muted">
          Plans ending in the next {DUE_SOON_DAYS} days, money due (from {DUE_SOON_DAYS} days before the date it was promised), call-backs and the next festival. Nothing is sent
          by itself. The cross only hides a notification here; the member and the money are not changed.
        </p>
      </Sheet>
    </>
  );
}
