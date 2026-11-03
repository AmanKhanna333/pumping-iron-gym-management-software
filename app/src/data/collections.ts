/** How each kind of record is stored and matched, shared by the app and the server. */
import type { DB } from './types';

export type CollectionName =
  | 'member'
  | 'membership'
  | 'pt'
  | 'payment'
  | 'enquiry'
  | 'checkin'
  | 'expense'
  | 'reminder'
  | 'staff'
  | 'plan'
  | 'discount';

export const COLLECTIONS: Record<CollectionName, Exclude<keyof DB, 'version' | 'sample' | 'settings'>> = {
  member: 'members',
  membership: 'memberships',
  pt: 'pt',
  payment: 'payments',
  enquiry: 'enquiries',
  checkin: 'checkins',
  expense: 'expenses',
  reminder: 'reminders',
  staff: 'staff',
  plan: 'plans',
  discount: 'discounts',
};

export const COLLECTION_NAMES = Object.keys(COLLECTIONS) as CollectionName[];

/** The unique key of a record. Reminders have no id of their own. */
export function keyOf(c: CollectionName, r: Record<string, unknown>): string {
  if (c === 'reminder') return `${r.memberId}#${r.end}#${r.stage}#${r.at}`;
  return String(r.id ?? '');
}

/** Check-ins are stored by month so the app can load just the recent ones. */
export const checkinMonth = (date: string) => `checkin#${date.slice(0, 7)}`;
