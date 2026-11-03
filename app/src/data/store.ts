import { signal } from '@preact/signals';
import type { DB, Staff } from './types';
import { idbGet, idbSet } from '../lib/idb';

/** Try-it demo with sample data on this device, or the real app saving to AWS. */
export const DEMO = __DEMO__;

/** The whole gym's data, loaded once. Screens read it; actions change it through `commit`. */
export const db = signal<DB | null>(null);
/** The staff member using the app on this device. */
export const me = signal<Staff | null>(null);
/** False until we know whether someone is signed in (and their data is ready). */
export const booted = signal(false);

const ME_KEY = 'me';
let cacheKey = DEMO ? 'db-v1' : '';
let timer: ReturnType<typeof setTimeout> | undefined;

/** Where this device keeps its copy of the data (one copy per signed-in person on AWS). */
export function setCacheKey(key: string) {
  cacheKey = key;
}

export async function loadDb(): Promise<void> {
  // __DEMO__ (not DEMO) so the real build leaves the sample data out completely.
  if (!__DEMO__) return;
  const saved = await idbGet<DB>(cacheKey);
  db.value = saved && saved.version === 1 ? saved : (await import('./sample')).makeSampleDb();
  if (!saved) save();
  const meId = await idbGet<string>(ME_KEY);
  me.value = db.value.staff.find((s) => s.id === meId && s.active) ?? null;
  booted.value = true;
}

function save() {
  clearTimeout(timer);
  if (!cacheKey) return;
  const key = cacheKey;
  timer = setTimeout(() => void idbSet(key, db.value), 200);
}

type CommitHook = (prev: DB, next: DB) => void;
let hook: CommitHook | undefined;
/** Lets the AWS sync see every change (old and new data) right after it happens. */
export function onCommit(h: CommitHook) {
  hook = h;
}

/** Change the data. `fn` gets a copy to edit; the screens update when it returns. */
export function commit<T>(fn: (d: DB) => T): T {
  const prev = db.value!;
  const next = structuredClone(prev) as DB;
  const out = fn(next);
  db.value = next;
  hook?.(prev, next);
  save();
  return out;
}

/** Put in data that came from the server (not a change to send back). */
export function replaceDb(next: DB | null) {
  db.value = next;
  if (next) save();
  else clearTimeout(timer);
}

/** Demo only: pick who is at the desk. */
export function signIn(staff: Staff) {
  me.value = staff;
  void idbSet(ME_KEY, staff.id);
}
/** Demo only. On AWS use `leave` from cloud.ts. */
export function signOut() {
  me.value = null;
  void idbSet(ME_KEY, '');
}

export async function resetSample() {
  if (!__DEMO__) return;
  db.value = (await import('./sample')).makeSampleDb();
  save();
}

/** Whoever is signed in, for "by" fields. */
export const byName = () => me.value?.name ?? 'Staff';
