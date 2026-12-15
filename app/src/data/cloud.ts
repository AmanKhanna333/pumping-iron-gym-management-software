/**
 * The app on AWS. Signs in with Cognito, loads the gym's data from the API, and sends every change back.
 *
 * Each change is saved on this device first, so the desk keeps working when the internet drops.
 * Waiting changes are kept (also across a reload) and sent when the connection is back.
 * The server gives out member and receipt numbers, so two phones never use the same one.
 */
import { signal } from '@preact/signals';
import { AWS_CONFIG } from '../config';
import * as auth from '../lib/auth';
import { idbDelete, idbGet, idbSet } from '../lib/idb';
import { booted, db, me, onCommit, replaceDb, setCacheKey } from './store';
import { COLLECTIONS, COLLECTION_NAMES, keyOf, type CollectionName } from './collections';
import type { DB, OnlineCalendar, Settings, Staff } from './types';
import { withoutMember } from './actions';
import { toast } from '../ui/kit';
import { go } from '../router';

/* ---------- Status the screens can show ---------- */

export type SyncState = 'saved' | 'saving' | 'waiting' | 'offline';
export const syncState = signal<SyncState>('saved');
/** How many changes have not reached the server yet. */
export const waiting = signal(0);
/** Shown on the sign-in screen (e.g. after a login is switched off). */
export const signInNotice = signal('');
/** Shown instead of the app when the very first load fails. */
export const loadProblem = signal('');

/* ---------- Talking to the API ---------- */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function api<T = any>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let token: string;
  try {
    token = await auth.idToken();
  } catch (e) {
    if (e instanceof auth.SignedOut) throw new ApiError(401, e.message);
    throw new ApiError(0, 'No internet connection.');
  }
  let r: Response;
  try {
    r = await fetch(AWS_CONFIG.apiUrl + path, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'No internet connection.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data.error || data.message || `The server answered ${r.status}.`);
  return data as T;
}

/* ---------- Waiting changes ---------- */

interface Change {
  c: CollectionName;
  key: string;
  rec: any;
  del?: boolean;
  v: number;
}
const pending = new Map<string, Change>();
let pendingSettings: { s: Settings; v: number } | null = null;
let version = 0;
let sub = '';

const SYNCED = COLLECTION_NAMES.filter((c) => c !== 'staff');
const id = (c: string, key: string) => `${c}|${key}`;
const counters = ({ nextReceipt: _r, nextMemberNo: _m, ...rest }: Settings) => rest;

// Comparing records as text is simple and safe; each record is turned into text once.
const textOf = new WeakMap<object, string>();
const text = (o: object) => {
  let s = textOf.get(o);
  if (s === undefined) textOf.set(o, (s = JSON.stringify(o)));
  return s;
};

function queue(ch: Omit<Change, 'v'>) {
  pending.set(id(ch.c, ch.key), { ...ch, v: ++version });
}

/** Every change made on this device lands here: work out which records changed and queue them. */
function onChange(prev: DB, next: DB) {
  if (!sub) return;
  for (const c of SYNCED) {
    const name = COLLECTIONS[c];
    const before = prev[name] as object[];
    const after = next[name] as object[];
    if (before === after) continue;
    const old = new Map(before.map((r) => [keyOf(c, r as any), r]));
    for (const r of after) {
      const key = keyOf(c, r as any);
      const was = old.get(key);
      old.delete(key);
      if (!was || text(was) !== text(r)) queue({ c, key, rec: r });
    }
    for (const [key, r] of old) queue({ c, key, rec: r, del: true });
  }
  if (JSON.stringify(counters(prev.settings)) !== JSON.stringify(counters(next.settings))) pendingSettings = { s: next.settings, v: ++version };
  changed();
}

function changed() {
  waiting.value = pending.size + (pendingSettings ? 1 : 0);
  void idbSet(`pending-${sub}`, { changes: [...pending.values()], settings: pendingSettings });
  schedule(300);
}

/** Has this record been saved to the server yet? */
export const isWaiting = (c: CollectionName, key: string) => waiting.value >= 0 && pending.has(id(c, key));

/* ---------- Sending changes ---------- */

let timer: ReturnType<typeof setTimeout> | undefined;
let inflight = false;
let retryIn = 0;
/** Goes up after every save, so a refresh that started before it can tell its copy is out of date. */
let saves = 0;

function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), ms);
}

function dataUrlToBlob(url: string): Blob {
  const [head, b64] = url.split(',');
  const bin = atob(b64 ?? '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: /data:([^;]+)/.exec(head ?? '')?.[1] ?? 'image/jpeg' });
}

/** Uploads one photo to the photo storage. Throws with the reason when it cannot. */
export async function uploadPhoto(memberId: string, photo: string): Promise<string> {
  const { url, key } = await api<{ url: string; key: string }>('POST', '/photo-url', { memberId });
  let r: Response;
  try {
    r = await fetch(url, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: dataUrlToBlob(photo) });
  } catch {
    throw new ApiError(0, 'No internet connection.');
  }
  if (!r.ok) throw new ApiError(r.status, `The photo storage refused the photo (code ${r.status}).`);
  return key;
}

/** Puts records the server sent back into the data on this phone (numbers it gave out, who saved it). */
function applyFromServer(saved: { c: CollectionName; rec: any }[], settings?: Settings) {
  const d = db.value;
  if (!d) return;
  const next = { ...d } as DB;
  const touched = new Set<CollectionName>();
  for (const { c } of saved) touched.add(c);
  for (const c of touched) {
    const name = COLLECTIONS[c];
    const list = [...(d[name] as any[])];
    const at = new Map(list.map((r, i) => [keyOf(c, r), i]));
    for (const s of saved.filter((x) => x.c === c)) {
      const key = keyOf(c, s.rec);
      const i = at.get(key);
      const local = i === undefined ? undefined : list[i];
      let rec = s.rec;
      if (c === 'member' && local?.photo) rec = { ...rec, photo: local.photo };
      const later = pending.get(id(c, key));
      if (later && !later.del && local) {
        // Changed again while this save was on its way: keep the newer edit, take the server's numbers.
        const fixed = { no: rec.no, receiptNo: rec.receiptNo, by: rec.by, photoKey: rec.photoKey };
        for (const [k, v] of Object.entries(fixed)) if (v !== undefined) (later.rec as any)[k] = v;
        rec = { ...local, ...Object.fromEntries(Object.entries(fixed).filter(([, v]) => v !== undefined)) };
      }
      if (i === undefined) list.push(rec);
      else list[i] = rec;
    }
    (next as any)[name] = list;
  }
  if (settings) next.settings = pendingSettings ? { ...pendingSettings.s, nextReceipt: settings.nextReceipt, nextMemberNo: settings.nextMemberNo } : settings;
  replaceDb(next);
}

async function flush(): Promise<void> {
  if (inflight || !sub) return;
  if (!pending.size && !pendingSettings) {
    syncState.value = 'saved';
    return;
  }
  if (!navigator.onLine) {
    syncState.value = 'offline';
    return;
  }
  inflight = true;
  syncState.value = 'saving';
  let again = 0;
  try {
    // A member whose new photo could not be uploaded is NOT saved without it: it stays waiting and is tried again.
    const stuck = new Set<Change>();
    let stuckWhy = '';
    const batch = [...pending.values()].slice(0, 150);
    for (const ch of batch) {
      const photo = ch.rec?.photo;
      if (ch.c === 'member' && !ch.del && typeof photo === 'string' && photo.startsWith('data:') && !ch.rec.photoKey) {
        try {
          const key = await uploadPhoto(ch.rec.id, photo);
          ch.rec = { ...ch.rec, photoKey: key };
        } catch (e) {
          const err = e as ApiError;
          if (err.status === 401 || err.status === 403 || err.status === 0) throw e;
          stuck.add(ch);
          stuckWhy = err.message;
        }
      }
    }
    if (stuck.size) toast(`${stuck.size} photo${stuck.size > 1 ? 's' : ''} could not be uploaded and will be tried again. ${stuckWhy}`);
    const toSend = batch.filter((ch) => !stuck.has(ch));
    const settings = pendingSettings;
    const res = await api<{ saved: { c: CollectionName; rec: any }[]; refused: { c: string; key: string; reason: string }[]; settings?: Settings }>(
      'POST',
      '/sync',
      {
        puts: toSend.filter((ch) => !ch.del).map(({ c, rec }) => ({ c, rec: c === 'member' ? { ...rec, photo: undefined } : rec })),
        deletes: toSend.filter((ch) => ch.del).map(({ c, rec }) => ({ c, rec })),
        settings: settings ? counters(settings.s) : undefined,
      },
    );
    saves++;
    for (const ch of toSend) if (pending.get(id(ch.c, ch.key))?.v === ch.v) pending.delete(id(ch.c, ch.key));
    if (settings && pendingSettings?.v === settings.v) pendingSettings = null;
    applyFromServer(res.saved, res.settings);
    if (res.refused.length) {
      toast(`Not saved: ${res.refused[0]!.reason}`);
      void refresh();
    }
    if (stuck.size) {
      retryIn = Math.min(60_000, retryIn ? retryIn * 2 : 5_000);
      again = retryIn;
      syncState.value = 'waiting';
    } else {
      retryIn = 0;
      again = pending.size || pendingSettings ? 50 : 0;
    }
  } catch (e) {
    const err = e as ApiError;
    if (err.status === 401) return void signedOutElsewhere('Your sign-in has run out. Please sign in again.');
    if (err.status === 403) return void signedOutElsewhere(err.message);
    retryIn = Math.min(60_000, retryIn ? retryIn * 2 : 5_000);
    again = retryIn;
    syncState.value = navigator.onLine ? 'waiting' : 'offline';
  } finally {
    inflight = false;
    waiting.value = pending.size + (pendingSettings ? 1 : 0);
    void idbSet(`pending-${sub}`, { changes: [...pending.values()], settings: pendingSettings });
  }
  if (again) schedule(again);
  else if (!pending.size && !pendingSettings) syncState.value = 'saved';
}

/* ---------- Loading ---------- */

let lastRefresh = 0;

/**
 * Member photo links, kept between refreshes. The server signs a new link on every load; using the same
 * link again for the same photo (while it is well inside its 6 hours) lets the phone show the photo from
 * its own cache instead of downloading every photo again every few minutes.
 */
const photoLinks = new Map<string, { url: string; at: number }>();
const PHOTO_LINK_REUSE = 4 * 3600e3;
function keepPhotoLinks(d: DB) {
  const now = Date.now();
  for (const m of d.members) {
    const key = (m as { photoKey?: string }).photoKey;
    if (!key || !m.photo) continue;
    const old = photoLinks.get(key);
    if (old && now - old.at < PHOTO_LINK_REUSE) m.photo = old.url;
    else photoLinks.set(key, { url: m.photo, at: now });
  }
}

/** Fetch everything fresh from the server, then lay this phone's waiting changes on top. */
export async function refresh(tries = 3): Promise<void> {
  const before = saves;
  const r = await api<{ me: Staff; db: DB }>('GET', '/bootstrap');
  if (!sub) return;
  // A save finished while this was loading: this copy may miss it, so load again.
  if (saves !== before) return tries > 1 ? refresh(tries - 1) : undefined;
  lastRefresh = Date.now();
  const next = r.db;
  keepPhotoLinks(next);
  for (const ch of pending.values()) {
    const name = COLLECTIONS[ch.c];
    const list = next[name] as any[];
    const i = list.findIndex((x) => keyOf(ch.c, x) === ch.key);
    if (ch.del) {
      if (i >= 0) list.splice(i, 1);
    } else if (i >= 0) list[i] = ch.rec;
    else list.push(ch.rec);
  }
  if (pendingSettings) next.settings = { ...pendingSettings.s, nextReceipt: next.settings.nextReceipt, nextMemberNo: next.settings.nextMemberNo };
  me.value = r.me;
  replaceDb(next);
  void idbSet(`me-${sub}`, r.me);
  loadProblem.value = '';
}

let started = false;
let lastUse = Date.now();
const IDLE_AFTER = 15 * 60_000;
function startTimers() {
  if (started) return;
  started = true;
  onCommit(onChange);
  window.addEventListener('online', () => {
    retryIn = 0;
    schedule(100);
  });
  window.addEventListener('offline', () => (syncState.value = waiting.value ? 'offline' : syncState.value));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !sub) return;
    lastUse = Date.now();
    schedule(100);
    if (Date.now() - lastRefresh > 60_000) void refresh().catch(() => undefined);
  });
  // Pick up what other phones saved, every 3 minutes while the app is open and in use. A phone left
  // open at the desk with nobody touching it stops after 15 minutes, and catches up at the next tap.
  const idle = () => Date.now() - lastUse > IDLE_AFTER;
  const used = () => {
    const wasIdle = idle();
    lastUse = Date.now();
    if (wasIdle && sub && !inflight && Date.now() - lastRefresh > 60_000) void refresh().catch(() => undefined);
  };
  for (const type of ['pointerdown', 'keydown', 'wheel'] as const) window.addEventListener(type, used, { passive: true, capture: true });
  setInterval(() => {
    if (sub && document.visibilityState === 'visible' && !inflight && !idle()) void refresh().catch(() => undefined);
  }, 180_000);
}

async function enter(who: string) {
  sub = who;
  setCacheKey(`cache-${who}`);
  startTimers();
  const saved = await idbGet<{ changes: Change[]; settings: typeof pendingSettings }>(`pending-${who}`);
  pending.clear();
  for (const ch of saved?.changes ?? []) pending.set(id(ch.c, ch.key), ch);
  pendingSettings = saved?.settings ?? null;
  version = Math.max(0, ...[...pending.values()].map((c) => c.v), pendingSettings?.v ?? 0);
  waiting.value = pending.size + (pendingSettings ? 1 : 0);

  const [cached, cachedMe] = await Promise.all([idbGet<DB>(`cache-${who}`), idbGet<Staff>(`me-${who}`)]);
  if (cached && cachedMe) {
    replaceDb(cached);
    me.value = cachedMe;
    booted.value = true;
  }
  try {
    await refresh();
  } catch (e) {
    const err = e as ApiError;
    if (err.status === 401 || err.status === 403) return signedOutElsewhere(err.message);
    if (!cached) loadProblem.value = err.status === 0 ? 'No internet connection. The app needs it the first time it opens on this phone.' : err.message;
  }
  booted.value = true;
  schedule(100);
}

/** Called once when the app opens: carry on if someone is still signed in on this browser. */
export async function startCloud() {
  const who = auth.currentSub();
  if (!who) {
    booted.value = true;
    return;
  }
  await enter(who);
}

export async function retryLoad() {
  loadProblem.value = '';
  try {
    await refresh();
  } catch (e) {
    loadProblem.value = (e as Error).message;
  }
}

/* ---------- Signing in and out ---------- */

export type SignInStep = { kind: 'done' } | { kind: 'newPassword'; finish: (password: string) => Promise<void> };

export async function signInCloud(phone: string, password: string): Promise<SignInStep> {
  signInNotice.value = '';
  const r = await auth.signIn(phone, password);
  if (r.kind === 'ok') {
    await enter(r.sub);
    return { kind: 'done' };
  }
  return { kind: 'newPassword', finish: async (pw) => enter(await r.finish(pw)) };
}

async function forget() {
  const who = sub;
  sub = '';
  clearTimeout(timer);
  auth.signOut();
  me.value = null;
  replaceDb(null);
  syncState.value = 'saved';
  // The next person starts on the home page, not wherever the last one was.
  go('/', true);
  if (who) await Promise.all([idbDelete(`cache-${who}`), idbDelete(`me-${who}`)]);
}

/** Sign out on this phone. Waiting changes stay on the phone for that person's next sign-in. */
export async function leave() {
  const who = sub;
  const keepWaiting = pending.size > 0 || !!pendingSettings;
  pending.clear();
  pendingSettings = null;
  waiting.value = 0;
  await forget();
  if (!keepWaiting && who) await idbDelete(`pending-${who}`);
}

/**
 * Change my own password. `everywhere` also signs this login out on every other phone and browser.
 * If this phone can't sign back in afterwards, it goes to the sign-in screen (waiting changes are kept).
 */
export async function changeMyPassword(oldPassword: string, newPassword: string, everywhere: boolean): Promise<void> {
  const r = await auth.changePassword(oldPassword, newPassword, everywhere);
  if (r === 'signInAgain') {
    await leave();
    signInNotice.value = 'Your password was changed. Sign in with the new one.';
  }
}

async function signedOutElsewhere(message: string) {
  signInNotice.value = message;
  pending.clear();
  pendingSettings = null;
  waiting.value = 0;
  await forget();
  booted.value = true;
}

/* ---------- Owner tools ---------- */

/** Add or change a staff member and their login. A new login needs a temporary password. */
export async function saveStaffLogin(staff: Staff, password?: string): Promise<Staff> {
  const r = await api<{ staff: Staff }>('POST', '/staff', { staff, password: password || undefined });
  const d = db.value!;
  const list = d.staff.filter((s) => s.id !== r.staff.id);
  replaceDb({ ...d, staff: [...list, r.staff].sort((a, b) => a.name.localeCompare(b.name)) });
  if (me.value?.id === r.staff.id) me.value = r.staff;
  return r.staff;
}

export async function setStaffPassword(staffId: string, password: string): Promise<void> {
  await api('POST', '/staff/password', { id: staffId, password });
}

/** Saves the receipt PDF on the website and returns its link (the same link every time for a payment). */
export async function receiptLink(paymentId: string, pdf: Blob): Promise<string> {
  const bytes = new Uint8Array(await pdf.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const r = await api<{ url: string; payment: { id: string; receiptUrl: string } }>('POST', '/receipt-link', { paymentId, pdf: btoa(bin) });
  const d = db.value;
  if (d) replaceDb({ ...d, payments: d.payments.map((p) => (p.id === paymentId ? { ...p, receiptUrl: r.url } : p)) });
  return r.url;
}

/**
 * Delete a member for good (owner). The server removes their records, photo and receipt PDFs; this phone then
 * drops them too, along with any of their changes still waiting to be sent.
 */
export async function deleteMemberCloud(memberId: string, removePayments: boolean): Promise<string[]> {
  const r = await api<{ removed: { c: CollectionName; key: string }[]; saved: { c: CollectionName; rec: any }[]; warnings: string[] }>('POST', '/member/delete', {
    id: memberId,
    payments: removePayments ? 'remove' : 'keep',
  });
  // A refresh that started before this would bring the member back: make it load again.
  saves++;
  for (const [k, ch] of pending) {
    const rec = ch.rec ?? {};
    if ((ch.c === 'member' && ch.key === memberId) || rec.memberId === memberId || (ch.c === 'checkin' && rec.personId === memberId)) pending.delete(k);
  }
  for (const x of r.removed) pending.delete(id(x.c, x.key));
  const d = db.value;
  if (d) {
    const next = withoutMember(structuredClone(d), memberId, removePayments);
    const kept = new Map(r.saved.filter((x) => x.c === 'payment').map((x) => [x.rec.id, x.rec]));
    next.payments = next.payments.map((p) => kept.get(p.id) ?? p);
    replaceDb(next);
  }
  changed();
  return r.warnings ?? [];
}

/** Ask the online festival calendar now (owner), instead of waiting for the next check. */
export async function checkFestivalCalendar(): Promise<OnlineCalendar> {
  const r = await api<{ festcal: OnlineCalendar }>('POST', '/festival-calendar');
  const d = db.value;
  if (d) replaceDb({ ...d, festcal: r.festcal });
  return r.festcal;
}

export interface AuditEntry {
  at: string;
  by: string;
  role: string;
  action: string;
  c: string;
  key: string;
}
export async function changeHistory(): Promise<AuditEntry[]> {
  return (await api<{ entries: AuditEntry[] }>('GET', '/audit')).entries;
}


/* ---------- Phone alerts ---------- */

const b64ToBytes = (b64: string) => {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export const alertsSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** This phone's current alert address, if it has one. */
async function currentSub(): Promise<PushSubscription | null> {
  if (!alertsSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export const alertsOn = async () => Notification.permission === 'granted' && !!(await currentSub());

/** Asks this phone for permission and registers it for the evening renewal alert. */
export async function turnAlertsOn(): Promise<void> {
  if (!alertsSupported()) throw new ApiError(0, 'This phone or browser cannot show alerts.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new ApiError(0, 'Alerts are blocked for this app. Allow notifications in the phone settings, then try again.');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api<{ key: string }>('GET', '/push/key');
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
  await api('POST', '/push/subscribe', { subscription: sub.toJSON() });
}

export async function turnAlertsOff(): Promise<void> {
  const sub = await currentSub();
  if (!sub) return;
  await api('POST', '/push/unsubscribe', { subscription: sub.toJSON() }).catch(() => undefined);
  await sub.unsubscribe();
}

/** Owner only: tells every phone with alerts on that a new version is ready. Returns how many phones were reached. */
export async function announceUpdate(): Promise<number> {
  const r = await api<{ sent: number }>('POST', '/push/announce', {});
  return r.sent;
}

export async function sendTestAlert(): Promise<void> {
  const sub = await currentSub();
  if (!sub) throw new ApiError(0, 'Alerts are not on for this phone.');
  await api('POST', '/push/test', { subscription: sub.toJSON() });
}
