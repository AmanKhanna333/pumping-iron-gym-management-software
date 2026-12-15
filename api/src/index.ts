/**
 * GymDesk API: one Lambda behind API Gateway (HTTP API, Cognito JWT authorizer).
 *
 *   GET  /health          table reachable (used by the console test; no login needed)
 *   GET  /bootstrap       everything the signed-in person may see, plus who they are
 *   POST /sync            save changed records (checked against the person's role)
 *   POST /photo-url       a 5-minute link to upload a member photo to S3
 *   POST /staff           add or change a staff member and their login (owner only)
 *   POST /staff/password  set a temporary password for a staff member (owner only)
 *   GET  /audit           recent changes: who did what (owner only)
 *   POST /receipt-link    save a receipt PDF on the website under an unguessable link, for WhatsApp
 *   POST /member/delete   delete a member for good, with their photo and receipt PDFs (owner only)
 *   POST /festival-calendar  look up festival dates in the online calendar now (owner only)
 *
 * Data lives in one DynamoDB table (keys pk + sk). Each record is { pk: collection, sk: key, data }.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, DeleteCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { randomBytes, createHash } from 'node:crypto';
import * as webpush from 'web-push';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  CognitoIdentityProviderClient,
  AdminCreateUserCommand,
  AdminAddUserToGroupCommand,
  AdminRemoveUserFromGroupCommand,
  AdminSetUserPasswordCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminUpdateUserAttributesCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { COLLECTIONS, COLLECTION_NAMES, keyOf, checkinMonth, type CollectionName } from '../../app/src/data/collections';
import { defaultSettings, DEFAULT_PLANS, DEFAULT_DISCOUNTS } from '../../app/src/data/defaults';
import type { OnlineCalendar, Role, Settings, Staff } from '../../app/src/data/types';
import { onlineCalendar, type CalendarStore } from './festcal';

const TABLE = process.env.TABLE ?? 'pumping-iron-desk';
const BUCKET = process.env.PHOTOS_BUCKET ?? '';
const POOL = process.env.USER_POOL_ID ?? '';
const CHECKIN_MONTHS = Number(process.env.CHECKIN_MONTHS ?? 5);
/** Receipt PDFs go in the website's bucket under r/, so they open at SITE_URL/r/<random>.pdf. */
const RECEIPTS_BUCKET = process.env.RECEIPTS_BUCKET ?? '';
const SITE_URL = (process.env.SITE_URL ?? '').replace(/\/$/, '');
/** Key for the online festival calendar (Calendarific). Without it, phones use the built-in dates. */
const CALENDARIFIC_KEY = (process.env.CALENDARIFIC_KEY ?? '').trim();

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
// Without WHEN_REQUIRED, upload links carry the checksum of an empty file and S3 refuses the real photo;
// photo links also stay plain (no checksum-mode) so any browser can show them.
const s3 = new S3Client({ requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
const cognito = new CognitoIdentityProviderClient({});

type Rec = Record<string, any>;
interface StaffRecord extends Staff {
  cognitoUsername?: string;
}
interface Caller {
  sub: string;
  role: Role;
  phone: string;
  username: string;
  name?: string;
}
interface Event {
  rawPath?: string;
  body?: string | null;
  isBase64Encoded?: boolean;
  requestContext?: { http?: { method?: string }; authorizer?: { jwt?: { claims?: Record<string, unknown> } } };
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const reply = (statusCode: number, body: unknown) => ({
  statusCode,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});

export async function handler(event: Event) {
  // The evening timer: not a web request, so there is no login to check.
  const job = (event as { job?: string }).job;
  if (job === 'renewal-alert') return runRenewalAlert();
  // Run by hand from the AWS console (Lambda, Test): tells every phone that a new version is ready.
  if (job === 'announce-update') return announceUpdate();
  try {
    const method = event.requestContext?.http?.method ?? 'GET';
    const path = '/' + (event.rawPath ?? '/').split('/').filter(Boolean).filter((p) => p !== 'api').join('/');
    if (method === 'OPTIONS') return reply(204, {});
    if (path === '/health') return reply(200, await health());
    const who = caller(event);
    const body = parseBody(event);
    switch (`${method} ${path}`) {
      case 'GET /bootstrap':
        return reply(200, await bootstrap(who));
      case 'POST /sync':
        return reply(200, await sync(who, body));
      case 'POST /photo-url':
        return reply(200, await photoUrl(who, body));
      case 'POST /staff':
        return reply(200, await saveStaff(who, body));
      case 'POST /staff/password':
        return reply(200, await setPassword(who, body));
      case 'GET /audit':
        return reply(200, await audit(who));
      case 'POST /receipt-link':
        return reply(200, await receiptLink(who, body));
      case 'POST /member/delete':
        return reply(200, await deleteMember(who, body));
      case 'POST /festival-calendar':
        return reply(200, await checkCalendar(who));
      case 'GET /push/key':
        return reply(200, { key: (await vapid()).publicKey });
      case 'POST /push/subscribe':
        return reply(200, await pushSubscribe(who, body));
      case 'POST /push/unsubscribe':
        return reply(200, await pushUnsubscribe(who, body));
      case 'POST /push/test':
        return reply(200, await pushTest(who, body));
    }
    return reply(404, { error: `No such address: ${method} ${path}` });
  } catch (e) {
    if (e instanceof HttpError) return reply(e.status, { error: e.message });
    console.error(e);
    return reply(500, { error: 'Something went wrong on the server. Please try again.' });
  }
}

/* ---------- Who is calling ---------- */

function caller(event: Event): Caller {
  const claims = event.requestContext?.authorizer?.jwt?.claims ?? {};
  const sub = String(claims.sub ?? '');
  if (!sub) throw new HttpError(401, 'Please sign in again.');
  const raw = claims['cognito:groups'];
  // API Gateway passes the groups list as a string like "[owner desk]".
  const groups = Array.isArray(raw) ? raw.map(String) : String(raw ?? '').replace(/[[\]"]/g, '').split(/[\s,]+/).filter(Boolean);
  const role: Role | null = groups.includes('owner') ? 'owner' : groups.includes('desk') ? 'desk' : groups.includes('trainer') ? 'trainer' : null;
  if (!role) throw new HttpError(403, "Your login isn't set up yet. Ask the owner to add you as staff.");
  return {
    sub,
    role,
    phone: String(claims.phone_number ?? '').replace(/^\+91/, ''),
    username: String(claims['cognito:username'] ?? sub),
    name: claims.name ? String(claims.name) : undefined,
  };
}

function parseBody(event: Event): Rec {
  if (!event.body) return {};
  try {
    return JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body);
  } catch {
    throw new HttpError(400, 'The request was not valid JSON.');
  }
}

/* ---------- Table helpers ---------- */

async function getItem(pk: string, sk: string): Promise<Rec | undefined> {
  const r = await ddb.send(new GetCommand({ TableName: TABLE, Key: { pk, sk } }));
  return r.Item?.data as Rec | undefined;
}

async function putItem(pk: string, sk: string, data: Rec, by: string) {
  await ddb.send(new PutCommand({ TableName: TABLE, Item: { pk, sk, data, updatedAt: new Date().toISOString(), updatedBy: by } }));
}

async function queryAll(pk: string): Promise<Rec[]> {
  const out: Rec[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const r = await ddb.send(
      new QueryCommand({ TableName: TABLE, KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': pk }, ExclusiveStartKey: start }),
    );
    for (const it of r.Items ?? []) out.push(it.data as Rec);
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}

/** Next number in a running sequence (member numbers, receipt numbers). Safe when two phones save at once. */
async function nextNumber(name: 'member' | 'receipt'): Promise<number> {
  const r = await ddb.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: { pk: 'counter', sk: name },
      UpdateExpression: 'ADD n :one',
      ExpressionAttributeValues: { ':one': 1 },
      ReturnValues: 'UPDATED_NEW',
    }),
  );
  return Number(r.Attributes?.n ?? 1);
}

async function currentNumber(name: 'member' | 'receipt'): Promise<number> {
  const r = await ddb.send(new GetCommand({ TableName: TABLE, Key: { pk: 'counter', sk: name } }));
  return Number(r.Item?.n ?? 0);
}

const pkFor = (c: CollectionName, rec: Rec) => (c === 'checkin' ? checkinMonth(String(rec.date ?? '')) : c);

async function writeAudit(who: Caller, by: string, action: string, c: string, key: string) {
  const at = new Date().toISOString();
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: { pk: `audit#${at.slice(0, 7)}`, sk: `${at}#${Math.random().toString(36).slice(2, 8)}`, data: { at, by, role: who.role, action, c, key } },
    }),
  );
}

/* ---------- Health ---------- */

async function health() {
  const setup = { table: TABLE, photos: BUCKET || 'missing PHOTOS_BUCKET', logins: POOL || 'missing USER_POOL_ID' };
  try {
    await currentNumber('member');
  } catch (e) {
    const name = (e as { name?: string }).name ?? 'Error';
    const hint =
      name === 'AccessDeniedException'
        ? 'The function is not allowed to read the table yet: add the inline permission to its role.'
        : name === 'ResourceNotFoundException'
          ? `No table called ${TABLE} in this region: check the TABLE setting and the region.`
          : 'The function could not reach the table.';
    console.error('health check failed', name, hint);
    return { ok: false };
  }
  return { ok: !!BUCKET && !!POOL };
}

/* ---------- Bootstrap: who am I, and everything I may see ---------- */

async function loadMe(who: Caller): Promise<StaffRecord> {
  let me = (await getItem('staff', who.sub)) as StaffRecord | undefined;
  if (!me) {
    // First sign-in of someone added in the AWS console: make their staff record.
    me = {
      id: who.sub,
      name: who.name || (who.role === 'owner' ? 'Owner' : 'Staff member'),
      phone: who.phone,
      role: who.role,
      active: true,
      cognitoUsername: who.username,
    };
    await putItem('staff', who.sub, me, me.name);
  } else if (me.role !== who.role) {
    me = { ...me, role: who.role };
    await putItem('staff', who.sub, me, me.name);
  }
  if (!me.active) throw new HttpError(403, 'This login has been switched off. Ask the owner.');
  return me;
}

async function ensureSetup(by: string): Promise<Settings> {
  let settings = (await getItem('settings', 'gym')) as Settings | undefined;
  if (!settings) {
    const { nextReceipt: _r, nextMemberNo: _m, ...rest } = defaultSettings();
    settings = { ...rest, nextReceipt: 1, nextMemberNo: 1 };
    await putItem('settings', 'gym', rest, by);
    await Promise.all([...DEFAULT_PLANS.map((p) => putItem('plan', p.id, p, by)), ...DEFAULT_DISCOUNTS.map((x) => putItem('discount', x.id, x, by))]);
  }
  return settings;
}

const monthsBack = (n: number) => {
  const out: string[] = [];
  const d = new Date();
  for (let i = 0; i < n; i++) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    out.push(m.toISOString().slice(0, 7));
  }
  return out;
};

async function bootstrap(who: Caller) {
  const me = await loadMe(who);
  const settings = await ensureSetup(me.name);
  const role = who.role;
  const want = (c: CollectionName) => (c === 'expense' ? role === 'owner' : c === 'payment' || c === 'reminder' ? role !== 'trainer' : true);
  const out: Rec = { version: 1, sample: false };
  await Promise.all(
    COLLECTION_NAMES.filter((c) => c !== 'checkin').map(async (c) => {
      out[COLLECTIONS[c]] = want(c) ? await queryAll(c) : [];
    }),
  );
  out.checkins = (await Promise.all(monthsBack(CHECKIN_MONTHS).map((m) => queryAll(`checkin#${m}`)))).flat();
  const [members, receipts] = await Promise.all([currentNumber('member'), currentNumber('receipt')]);
  out.settings = { ...settings, nextMemberNo: members + 1, nextReceipt: receipts + 1 };
  // The monthly income target is a money figure only the owner's reports use.
  if (role !== 'owner') delete out.settings.monthlyTarget;

  // Trainers never see money: prices are zeroed before they leave the server.
  if (role === 'trainer') {
    out.memberships = out.memberships.map((m: Rec) => ({ ...m, listPrice: 0, price: 0, discount: undefined }));
    out.pt = out.pt.map((p: Rec) => ({ ...p, price: 0 }));
    out.plans = out.plans.map((p: Rec) => ({ ...p, price: 0 }));
  }
  out.staff = out.staff.map(({ cognitoUsername: _c, ...s }: Rec) => s);

  // Photos stay private; the app gets links that work for 6 hours.
  if (BUCKET) {
    await Promise.all(
      out.members.map(async (m: Rec) => {
        delete m.photo;
        if (m.photoKey)
          m.photo = await getSignedUrl(
            s3,
            // The phone may keep the photo for the link's 6 hours instead of downloading it again.
            new GetObjectCommand({ Bucket: BUCKET, Key: m.photoKey, ResponseCacheControl: 'private, max-age=21600' }),
            { expiresIn: 6 * 3600 },
          );
      }),
    );
  }
  // Festival dates from the online calendar, for the people who send greetings.
  if (role !== 'trainer') out.festcal = await onlineCalendar(calendarStore, CALENDARIFIC_KEY);
  const { cognitoUsername: _c, ...meOut } = me;
  return { me: meOut, db: out, serverTime: new Date().toISOString() };
}

/* ---------- Online festival calendar ---------- */

const calendarStore: CalendarStore = {
  get: async () => (await getItem('festcal', 'india')) as OnlineCalendar | undefined,
  put: (c) => putItem('festcal', 'india', c, 'online calendar'),
};

async function checkCalendar(who: Caller) {
  const me = await loadMe(who);
  if (who.role !== 'owner') throw new HttpError(403, 'Only the owner can check the online calendar.');
  if (!CALENDARIFIC_KEY) return { festcal: { status: 'off', dates: [] } satisfies OnlineCalendar };
  // At most one real check every 10 minutes, however often "Check now" is pressed: the free plan has 500 lookups a month.
  const saved = await calendarStore.get().catch(() => undefined);
  const recent = saved?.checkedAt && !saved.error && Date.now() - Date.parse(saved.checkedAt) < 10 * 60_000;
  const festcal = recent ? { ...saved!, status: 'on' as const } : await onlineCalendar(calendarStore, CALENDARIFIC_KEY, new Date(), true);
  await writeAudit(who, me.name, 'check', 'festcal', 'india');
  return { festcal };
}

/* ---------- Sync: save changes ---------- */

const WRITE: Record<Role, CollectionName[]> = {
  owner: ['member', 'membership', 'pt', 'payment', 'enquiry', 'checkin', 'expense', 'reminder', 'plan', 'discount'],
  desk: ['member', 'membership', 'pt', 'payment', 'enquiry', 'checkin', 'reminder'],
  trainer: ['member', 'pt', 'enquiry', 'checkin'],
};
const DELETE: Record<Role, CollectionName[]> = {
  owner: ['member', 'membership', 'pt', 'payment', 'enquiry', 'checkin', 'expense', 'reminder', 'plan', 'discount'],
  desk: ['checkin', 'reminder'],
  trainer: ['checkin'],
};

interface SyncBody {
  puts?: { c: CollectionName; rec: Rec }[];
  deletes?: { c: CollectionName; rec: Rec }[];
  settings?: Settings;
}

async function sync(who: Caller, body: SyncBody) {
  const me = await loadMe(who);
  const puts = Array.isArray(body.puts) ? body.puts : [];
  const deletes = Array.isArray(body.deletes) ? body.deletes : [];
  if (puts.length + deletes.length > 200) throw new HttpError(400, 'Too many changes at once.');
  const saved: { c: CollectionName; rec: Rec }[] = [];
  const removed: { c: CollectionName; key: string }[] = [];
  const refused: { c: string; key: string; reason: string }[] = [];
  let settingsOut: Settings | undefined;

  for (const { c, rec } of puts) {
    const key = rec && COLLECTION_NAMES.includes(c) ? keyOf(c, rec) : '';
    if (!key) {
      refused.push({ c, key, reason: 'Not a known kind of record.' });
      continue;
    }
    if (c === 'staff' || !WRITE[who.role].includes(c)) {
      refused.push({ c, key, reason: 'Your login cannot change this.' });
      continue;
    }
    if (JSON.stringify(rec).length > 300_000) {
      refused.push({ c, key, reason: 'Too large to save.' });
      continue;
    }
    const pk = pkFor(c, rec);
    let data: Rec = { ...rec };
    if (c === 'member') {
      const old = await getItem(pk, key);
      delete data.photo; // links are made fresh on each load; only photoKey is stored
      delete data.sample;
      data.no = old ? old.no : await nextNumber('member');
    } else if (c === 'payment') {
      const old = await getItem(pk, key);
      if (old && who.role !== 'owner') {
        refused.push({ c, key, reason: 'Only the owner can change a saved payment.' });
        continue;
      }
      // The receipt's PDF link and the "Deleted member" mark are set by the server only, never by a phone,
      // so a changed record can't point a member's WhatsApp receipt somewhere else.
      delete data.receiptUrl;
      delete data.deletedMember;
      if (old) {
        data.receiptNo = old.receiptNo;
        if (old.receiptUrl) data.receiptUrl = old.receiptUrl;
        if (old.deletedMember) Object.assign(data, { deletedMember: true, payerName: DELETED_NAME, payerPhone: undefined });
      } else {
        const s = (await getItem('settings', 'gym')) as Settings | undefined;
        data.receiptNo = `${s?.receiptPrefix ?? 'PIG-'}${String(await nextNumber('receipt')).padStart(4, '0')}`;
        data.by = me.name;
      }
    } else if (c === 'pt' && who.role === 'trainer') {
      const old = await getItem(pk, key);
      if (!old) {
        refused.push({ c, key, reason: 'Only the owner or front desk can add a training package.' });
        continue;
      }
      data = { ...old, used: Array.isArray(rec.used) ? rec.used.slice(0, Number(old.sessions) || 0) : old.used };
    } else if (c === 'expense') {
      data.by = me.name;
    }
    await putItem(pk, key, data, me.name);
    await writeAudit(who, me.name, 'save', c, key);
    saved.push({ c, rec: data });
  }

  for (const { c, rec } of deletes) {
    const key = rec && COLLECTION_NAMES.includes(c) ? keyOf(c, rec) : '';
    if (!key || !DELETE[who.role].includes(c)) {
      refused.push({ c, key, reason: 'Your login cannot remove this.' });
      continue;
    }
    await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { pk: pkFor(c, rec), sk: key } }));
    await writeAudit(who, me.name, 'remove', c, key);
    removed.push({ c, key });
  }

  if (body.settings) {
    if (who.role !== 'owner') refused.push({ c: 'settings', key: 'gym', reason: 'Only the owner can change settings.' });
    else {
      const { nextReceipt: _r, nextMemberNo: _m, ...rest } = body.settings;
      await putItem('settings', 'gym', rest, me.name);
      await writeAudit(who, me.name, 'save', 'settings', 'gym');
      const [members, receipts] = await Promise.all([currentNumber('member'), currentNumber('receipt')]);
      settingsOut = { ...(rest as Settings), nextMemberNo: members + 1, nextReceipt: receipts + 1 };
    }
  }
  return { saved, removed, refused, settings: settingsOut };
}

/* ---------- Photos ---------- */

async function photoUrl(who: Caller, body: Rec) {
  await loadMe(who);
  if (!BUCKET) throw new HttpError(500, 'The photo bucket is not set up yet.');
  const memberId = String(body.memberId ?? '').replace(/[^\w-]/g, '');
  if (!memberId) throw new HttpError(400, 'Which member is this photo for?');
  const key = `members/${memberId}/${Date.now()}.jpg`;
  const url = await getSignedUrl(s3, new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: 'image/jpeg' }), { expiresIn: 300 });
  return { url, key };
}

/* ---------- Staff and their logins ---------- */

const e164 = (phone: string) => `+91${String(phone).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').slice(-10)}`;
const GROUPS: Role[] = ['owner', 'desk', 'trainer'];

function passwordProblem(p: unknown): string | null {
  const s = String(p ?? '');
  if (s.length < 8) return 'The password needs at least 8 characters.';
  if (!/[a-z]/.test(s) || !/[A-Z]/.test(s) || !/\d/.test(s) || !/[^A-Za-z0-9]/.test(s))
    return 'The password needs a capital letter, a small letter, a number and a symbol.';
  return null;
}

async function saveStaff(who: Caller, body: Rec) {
  const me = await loadMe(who);
  if (who.role !== 'owner') throw new HttpError(403, 'Only the owner can add or change staff.');
  const input = (body.staff ?? {}) as Partial<Staff>;
  const name = String(input.name ?? '').trim();
  const phone = String(input.phone ?? '').replace(/\D/g, '').slice(-10);
  const role = input.role as Role;
  if (name.length < 2) throw new HttpError(400, 'Enter the staff member’s name.');
  if (!/^[6-9]\d{9}$/.test(phone)) throw new HttpError(400, 'Enter a 10-digit mobile number.');
  if (!GROUPS.includes(role)) throw new HttpError(400, 'Choose owner, front desk or trainer.');
  const active = input.active !== false;
  const all = (await queryAll('staff')) as StaffRecord[];
  const old = input.id ? all.find((s) => s.id === input.id) : undefined;

  const ownersLeft = all.filter((s) => s.role === 'owner' && s.active && s.id !== old?.id).length + (role === 'owner' && active ? 1 : 0);
  if (ownersLeft < 1) throw new HttpError(400, 'Keep at least one owner who can use the app.');

  let rec: StaffRecord;
  if (!old) {
    const problem = passwordProblem(body.password);
    if (problem) throw new HttpError(400, problem);
    if (all.some((s) => s.phone === phone)) throw new HttpError(400, 'Someone on the staff list already uses this number.');
    try {
      const r = await cognito.send(
        new AdminCreateUserCommand({
          UserPoolId: POOL,
          Username: e164(phone),
          TemporaryPassword: String(body.password),
          MessageAction: 'SUPPRESS',
          UserAttributes: [
            { Name: 'phone_number', Value: e164(phone) },
            { Name: 'phone_number_verified', Value: 'true' },
            { Name: 'name', Value: name },
          ],
        }),
      );
      const username = r.User?.Username ?? e164(phone);
      const sub = r.User?.Attributes?.find((a) => a.Name === 'sub')?.Value ?? username;
      await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: POOL, Username: username, GroupName: role }));
      rec = { id: sub, name, phone, role, active: true, cognitoUsername: username };
    } catch (e) {
      if ((e as { name?: string }).name === 'UsernameExistsException') throw new HttpError(400, 'This phone number already has a login.');
      throw e;
    }
  } else {
    const username = old.cognitoUsername ?? old.id;
    if (phone !== old.phone || name !== old.name)
      await cognito.send(
        new AdminUpdateUserAttributesCommand({
          UserPoolId: POOL,
          Username: username,
          UserAttributes: [
            { Name: 'phone_number', Value: e164(phone) },
            { Name: 'phone_number_verified', Value: 'true' },
            { Name: 'name', Value: name },
          ],
        }),
      );
    if (role !== old.role) {
      await cognito.send(new AdminRemoveUserFromGroupCommand({ UserPoolId: POOL, Username: username, GroupName: old.role }));
      await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: POOL, Username: username, GroupName: role }));
    }
    if (active !== old.active)
      await cognito.send(
        active ? new AdminEnableUserCommand({ UserPoolId: POOL, Username: username }) : new AdminDisableUserCommand({ UserPoolId: POOL, Username: username }),
      );
    if (body.password) {
      const problem = passwordProblem(body.password);
      if (problem) throw new HttpError(400, problem);
      await cognito.send(new AdminSetUserPasswordCommand({ UserPoolId: POOL, Username: username, Password: String(body.password), Permanent: false }));
    }
    rec = { ...old, name, phone, role, active };
  }
  await putItem('staff', rec.id, rec, me.name);
  await writeAudit(who, me.name, old ? 'save' : 'add', 'staff', rec.id);
  const { cognitoUsername: _c, ...out } = rec;
  return { staff: out };
}

async function setPassword(who: Caller, body: Rec) {
  const me = await loadMe(who);
  if (who.role !== 'owner') throw new HttpError(403, 'Only the owner can reset passwords.');
  const problem = passwordProblem(body.password);
  if (problem) throw new HttpError(400, problem);
  const id = String(body.id ?? '').trim();
  const s = id ? ((await getItem('staff', id)) as StaffRecord | undefined) : undefined;
  if (!s) throw new HttpError(404, 'No such staff member.');
  await cognito.send(
    new AdminSetUserPasswordCommand({ UserPoolId: POOL, Username: s.cognitoUsername ?? s.id, Password: String(body.password), Permanent: false }),
  );
  await writeAudit(who, me.name, 'reset password', 'staff', s.id);
  return { ok: true };
}

/* ---------- Receipt links ---------- */

/**
 * The phone makes the receipt PDF; this saves it on the website under a random name nobody can guess,
 * so the receipt can go to the member's WhatsApp as a link. The same payment always keeps the same link.
 */
async function receiptLink(who: Caller, body: Rec) {
  const me = await loadMe(who);
  if (who.role === 'trainer') throw new HttpError(403, 'Only the owner or front desk can send receipts.');
  if (!RECEIPTS_BUCKET || !SITE_URL) throw new HttpError(501, "Receipt links aren't set up on the server yet. Use Share as PDF for now.");
  const id = String(body.paymentId ?? '').trim();
  const payment = id ? await getItem('payment', id) : undefined;
  if (!payment) throw new HttpError(404, 'This payment is not saved on the server yet. Try again in a moment.');
  if (payment.receiptUrl && !body.replace) return { url: payment.receiptUrl, payment };
  const pdf = Buffer.from(String(body.pdf ?? ''), 'base64');
  if (pdf.length < 200 || pdf.length > 1_500_000 || pdf.subarray(0, 5).toString() !== '%PDF-') throw new HttpError(400, 'That is not a receipt PDF.');
  const token = randomBytes(18).toString('base64url');
  const safeName = String(payment.receiptNo ?? 'receipt').replace(/[^\w-]/g, '');
  await s3.send(
    new PutObjectCommand({
      Bucket: RECEIPTS_BUCKET,
      Key: `r/${token}.pdf`,
      Body: pdf,
      ContentType: 'application/pdf',
      ContentDisposition: `inline; filename="${safeName}.pdf"`,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );
  const url = `${SITE_URL}/r/${token}.pdf`;
  const saved = { ...payment, receiptUrl: url };
  await putItem('payment', id, saved, me.name);
  await writeAudit(who, me.name, 'receipt link', 'payment', id);
  // A receipt made again replaces the old PDF: the old one is taken off the website.
  const oldKey = receiptKey(payment.receiptUrl);
  if (oldKey && oldKey !== `r/${token}.pdf`) await s3.send(new DeleteObjectCommand({ Bucket: RECEIPTS_BUCKET, Key: oldKey })).catch(() => undefined);
  return { url, payment: saved };
}

/* ---------- Deleting a member ---------- */

/** What a deleted member's kept payments show instead of their name. */
export const DELETED_NAME = 'Deleted member';

/** Months from a date (YYYY-MM-DD) to this month, as YYYY-MM, at most ten years back. */
function monthsSince(from: string): string[] {
  const out: string[] = [];
  const now = new Date();
  const start = /^\d{4}-\d{2}/.test(from) ? new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, 1)) : new Date(Date.UTC(now.getUTCFullYear() - 2, 0, 1));
  for (let m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)); m >= start && out.length < 120; m.setUTCMonth(m.getUTCMonth() - 1)) out.push(m.toISOString().slice(0, 7));
  return out;
}

/** "https://…/r/abc.pdf" → "r/abc.pdf" (only links this server made). */
const receiptKey = (url: unknown) => /\/(r\/[\w-]+\.pdf)$/.exec(String(url ?? ''))?.[1];

/**
 * Deletes a member for good: details, photo, health answers, notes, plans, training packages, check-ins,
 * greeting ticks and enquiries linked to them, and their receipt PDFs on the website.
 * Their payments stay for the accounts as "Deleted member" (no name, number or note), unless the owner
 * chose to remove them too.
 */
async function deleteMember(who: Caller, body: Rec) {
  const me = await loadMe(who);
  if (who.role !== 'owner') throw new HttpError(403, 'Only the owner can delete a member.');
  const id = String(body.id ?? '').trim();
  const member = id ? await getItem('member', id) : undefined;
  if (!member) throw new HttpError(404, "This member isn't saved on the server yet. Try again in a minute.");
  const removePayments = body.payments === 'remove';
  const removed: { c: CollectionName; key: string }[] = [];
  const saved: { c: CollectionName; rec: Rec }[] = [];
  const warnings: string[] = [];

  const del = async (c: CollectionName, rec: Rec) => {
    const key = keyOf(c, rec as never);
    await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { pk: pkFor(c, rec), sk: key } }));
    removed.push({ c, key });
  };

  const [memberships, pt, payments, reminders, enquiries] = await Promise.all((['membership', 'pt', 'payment', 'reminder', 'enquiry'] as const).map((c) => queryAll(c)));
  for (const r of memberships.filter((x) => x.memberId === id)) await del('membership', r);
  for (const r of pt.filter((x) => x.memberId === id)) await del('pt', r);
  for (const r of reminders.filter((x) => x.memberId === id)) await del('reminder', r);
  for (const r of enquiries.filter((x) => x.memberId === id)) await del('enquiry', r);
  for (const month of monthsSince(String(member.joinedOn ?? ''))) {
    for (const r of (await queryAll(`checkin#${month}`)).filter((x) => x.personId === id && x.kind !== 'staff')) await del('checkin', r);
  }

  const theirs = payments.filter((p) => p.memberId === id);
  const pdfs = theirs.map((p) => receiptKey(p.receiptUrl)).filter((k): k is string => !!k);
  for (const p of theirs) {
    if (removePayments) await del('payment', p);
    else {
      const { payerPhone: _ph, note: _n, receiptUrl: _u, ...rest } = p;
      const kept = { ...rest, payerName: DELETED_NAME, deletedMember: true };
      await putItem('payment', String(p.id), kept, me.name);
      saved.push({ c: 'payment', rec: kept });
    }
  }

  // Files: receipt PDFs on the website, and every photo ever uploaded for them.
  const denied = (e: unknown) => ['AccessDenied', 'AccessDeniedException', 'Forbidden'].includes((e as { name?: string }).name ?? '');
  if (RECEIPTS_BUCKET) {
    for (const Key of pdfs) {
      try {
        await s3.send(new DeleteObjectCommand({ Bucket: RECEIPTS_BUCKET, Key }));
      } catch (e) {
        warnings.push(denied(e) ? "Their receipt PDFs are still on the website: the server isn't allowed to delete them yet (see the setup notes)." : 'One of their receipt PDFs could not be deleted.');
        break;
      }
    }
  }
  if (BUCKET) {
    // Only this member's own photos: a photoKey pointing anywhere else is ignored.
    const mine = `members/${String(id).replace(/[^\w-]/g, '')}/`;
    let keys: string[] = member.photoKey && String(member.photoKey).startsWith(mine) ? [String(member.photoKey)] : [];
    try {
      const list = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: mine }));
      keys = [...new Set([...keys, ...(list.Contents ?? []).map((o) => o.Key!).filter(Boolean)])];
    } catch {
      /* without the list permission, the current photo is still deleted */
    }
    for (const Key of keys) {
      try {
        await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key }));
      } catch (e) {
        warnings.push(denied(e) ? "Their photo is still in storage: the server isn't allowed to delete photos yet (see the setup notes)." : 'Their photo could not be deleted.');
        break;
      }
    }
  }

  await del('member', member);
  await writeAudit(who, me.name, removePayments ? 'delete member and payments' : 'delete member', 'member', id);
  return { removed, saved, warnings };
}

/* ---------- Audit ---------- */

async function audit(who: Caller) {
  await loadMe(who);
  if (who.role !== 'owner') throw new HttpError(403, 'Only the owner can see the change history.');
  const [now, prev] = monthsBack(2);
  const items = [...(await queryAll(`audit#${now}`)), ...(await queryAll(`audit#${prev}`))];
  return { entries: items.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 300) };
}


/* ---------- Phone alerts: "N plans end tomorrow", sent every evening ---------- */

interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** The server's own push key pair, made the first time it is needed and kept in the table (never in the app or in chat). */
async function vapid(): Promise<{ publicKey: string; privateKey: string }> {
  const saved = (await getItem('push', 'vapid')) as { publicKey: string; privateKey: string } | undefined;
  if (saved) return saved;
  const keys = webpush.generateVAPIDKeys();
  await putItem('push', 'vapid', keys, 'system');
  return keys;
}

const subKey = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex').slice(0, 40);

function checkSub(body: Rec): PushSub {
  const sub = body.subscription as PushSub | undefined;
  if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) throw new HttpError(400, 'This phone sent an incomplete alert address.');
  return { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
}

async function pushSubscribe(who: Caller, body: Rec) {
  await loadMe(who);
  const sub = checkSub(body);
  await putItem('pushsub', subKey(sub.endpoint), { ...sub, staffId: who.sub, at: new Date().toISOString() }, who.username);
  return { ok: true };
}

async function pushUnsubscribe(who: Caller, body: Rec) {
  const sub = checkSub(body);
  const mine = (await getItem('pushsub', subKey(sub.endpoint))) as { staffId?: string } | undefined;
  if (mine?.staffId && mine.staffId !== who.sub && who.role !== 'owner') throw new HttpError(403, 'This phone belongs to someone else.');
  await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { pk: 'pushsub', sk: subKey(sub.endpoint) } }));
  return { ok: true };
}

async function configurePush() {
  const k = await vapid();
  webpush.setVapidDetails(process.env.PUSH_SUBJECT || 'mailto:alerts@pumpingirongym.com', k.publicKey, k.privateKey);
}

/** Sends one notification to every saved phone (or just one). Dead addresses are removed. Returns how many were delivered. */
async function sendPush(payload: Rec, only?: string): Promise<number> {
  await configurePush();
  const subs = (await queryAll('pushsub')) as (PushSub & { staffId: string })[];
  let sent = 0;
  await Promise.all(
    subs
      .filter((s) => !only || s.endpoint === only)
      .map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: 'high' });
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { pk: 'pushsub', sk: subKey(s.endpoint) } }));
          else console.error('push failed', code);
        }
      }),
  );
  return sent;
}

/** "A new version is ready" to every phone with alerts on. Tapping it opens the app on a fresh page. */
async function announceUpdate() {
  const sent = await sendPush({ title: 'GymDesk update ready', body: 'A new version is ready. Tap to open it and update.', kind: 'update', url: '' });
  console.log(`update notice sent to ${sent} phones`);
  return { sent };
}

async function pushTest(who: Caller, body: Rec) {
  await loadMe(who);
  const sub = checkSub(body);
  const sent = await sendPush({ title: 'GymDesk', body: 'Alerts are on for this phone.', url: '#/renewals' }, sub.endpoint);
  if (!sent) throw new HttpError(404, 'This phone is not switched on for alerts yet. Turn it off and on again.');
  return { ok: true };
}

/** Today's date in India (the gym's day), as YYYY-MM-DD. */
const istDay = (plusDays = 0) => new Date(Date.now() + 5.5 * 3600_000 + plusDays * 86_400_000).toISOString().slice(0, 10);

/** Members whose last plan ends on the given day and who have not renewed (no later plan). */
async function endingOn(day: string): Promise<number> {
  const [members, memberships] = await Promise.all([queryAll('member'), queryAll('membership')]);
  const alive = new Set(members.map((m) => m.id));
  const last = new Map<string, string>();
  for (const ms of memberships) {
    if (!alive.has(ms.memberId)) continue;
    const e = String(ms.end ?? '');
    if (e > (last.get(ms.memberId) ?? '')) last.set(ms.memberId, e);
  }
  let n = 0;
  for (const e of last.values()) if (e === day) n++;
  return n;
}

async function runRenewalAlert() {
  const n = await endingOn(istDay(1));
  if (!n) return { sent: 0, ending: 0 };
  const sent = await sendPush({
    title: 'Renewals due tomorrow',
    body: n === 1 ? '1 plan ends tomorrow. Renew or remind them.' : `${n} plans end tomorrow. Renew or remind them.`,
    url: '#/renewals?tab=soon',
  });
  console.log(`renewal alert: ${n} ending tomorrow, sent to ${sent} phones`);
  return { sent, ending: n };
}
