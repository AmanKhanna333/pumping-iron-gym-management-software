/**
 * Keeps the app up to date. Each build writes version.json; the app compares it with its own build number.
 * - On opening: if a newer version exists, the app reloads itself straight away (nothing has been typed yet).
 * - On coming back to the screen: a small "Update" banner appears (so a half-filled form is never wiped).
 * - Either way, nothing is reloaded while changes are still waiting to be saved: the data stays safe in the phone,
 *   but the app waits until it has been sent.
 */
import { signal } from '@preact/signals';
import { waiting } from '../data/cloud';

export const updateReady = signal(false);
const KEY = 'gymdesk-reloaded-for';

async function latest(): Promise<string | undefined> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return undefined;
    return ((await r.json()) as { build?: string }).build;
  } catch {
    return undefined; // offline: try again next time
  }
}

export function reloadNow() {
  try {
    sessionStorage.setItem(KEY, latestSeen);
  } catch {
    /* private mode: fine */
  }
  location.reload();
}

let latestSeen = __BUILD__;

async function check(auto: boolean) {
  const b = await latest();
  if (!b || b === __BUILD__) return;
  latestSeen = b;
  let already = '';
  try {
    already = sessionStorage.getItem(KEY) ?? '';
  } catch {
    /* ignore */
  }
  // We already reloaded for this build and still run the old one (a stale copy): show the banner, don't loop.
  if (already === b) return void (updateReady.value = true);
  if (auto && waiting.value === 0) return reloadNow();
  updateReady.value = true;
}

export function startUpdates() {
  if (__DEMO__) return;
  void check(true);
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    // Back after a long time away: update itself. After a short time: just the banner.
    else void check(Date.now() - hiddenAt > 30 * 60_000);
  });
}
