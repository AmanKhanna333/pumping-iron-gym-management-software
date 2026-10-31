import { signal } from '@preact/signals';
import type { DB, Staff } from './types';
import { idbGet, idbSet } from '../lib/idb';
import { makeSampleDb } from './sample';

/** The whole gym's data, loaded once. Screens read it; actions change it through `commit`. */
export const db = signal<DB | null>(null);
/** The staff member using the app on this device. */
export const me = signal<Staff | null>(null);

const KEY = 'db-v1';
const ME_KEY = 'me';
let timer: ReturnType<typeof setTimeout> | undefined;

export async function loadDb(): Promise<void> {
  const saved = await idbGet<DB>(KEY);
  db.value = saved && saved.version === 1 ? saved : makeSampleDb();
  if (!saved) save();
  const meId = await idbGet<string>(ME_KEY);
  me.value = db.value.staff.find((s) => s.id === meId && s.active) ?? null;
}

function save() {
  clearTimeout(timer);
  timer = setTimeout(() => void idbSet(KEY, db.value), 200);
}

/** Change the data. `fn` gets a copy to edit; the screens update when it returns. */
export function commit<T>(fn: (d: DB) => T): T {
  const next = structuredClone(db.value!) as DB;
  const out = fn(next);
  db.value = next;
  save();
  return out;
}

export function signIn(staff: Staff) {
  me.value = staff;
  void idbSet(ME_KEY, staff.id);
}
export function signOut() {
  me.value = null;
  void idbSet(ME_KEY, '');
}

export function resetSample() {
  db.value = makeSampleDb();
  save();
}

/** Whoever is signed in, for "by" fields. */
export const byName = () => me.value?.name ?? 'Staff';
