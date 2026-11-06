// Local test against moto (a stand-in for AWS): run `moto_server -p 5050`, then `npm run build && NO_PROXY=localhost node test.mjs`.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const API = new URL('.', import.meta.url).pathname.replace(/\/$/, '');
process.env.AWS_REGION = 'ap-south-1';
process.env.AWS_ACCESS_KEY_ID = 'test'; process.env.AWS_SECRET_ACCESS_KEY = 'test';
process.env.AWS_ENDPOINT_URL = 'http://localhost:5050';
const { DynamoDBClient, CreateTableCommand } = require(API + '/node_modules/@aws-sdk/client-dynamodb');
const { S3Client, CreateBucketCommand } = require(API + '/node_modules/@aws-sdk/client-s3');
const C = require(API + '/node_modules/@aws-sdk/client-cognito-identity-provider');
const cog = new C.CognitoIdentityProviderClient({});
await new DynamoDBClient({}).send(new CreateTableCommand({ TableName: 'pumping-iron-desk', BillingMode: 'PAY_PER_REQUEST', AttributeDefinitions: [{ AttributeName: 'pk', AttributeType: 'S' }, { AttributeName: 'sk', AttributeType: 'S' }], KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }, { AttributeName: 'sk', KeyType: 'RANGE' }] }));
await new S3Client({ forcePathStyle: true }).send(new CreateBucketCommand({ Bucket: 'photos-test', CreateBucketConfiguration: { LocationConstraint: 'ap-south-1' } }));
const pool = await cog.send(new C.CreateUserPoolCommand({ PoolName: 'p', UsernameAttributes: ['phone_number'] }));
const POOL = pool.UserPool.Id;
for (const g of ['owner', 'desk', 'trainer']) await cog.send(new C.CreateGroupCommand({ UserPoolId: POOL, GroupName: g }));
process.env.TABLE = 'pumping-iron-desk'; process.env.PHOTOS_BUCKET = 'photos-test'; process.env.USER_POOL_ID = POOL;
// A stand-in for the online festival calendar (Calendarific).
import http from 'node:http';
const calCalls = [];
let calMode = 'ok';
const cal = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const y = u.searchParams.get('year');
  calCalls.push(y);
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (calMode === 'badkey') return send(401, { meta: { code: 401, error_type: 'auth failed' }, response: [] });
  if (u.searchParams.get('api_key') !== 'test-key') return send(401, { meta: { code: 401 } });
  send(200, { meta: { code: 200 }, response: { holidays: [
    { name: 'Diwali/Deepavali', date: { iso: `${y}-10-20` } },
    { name: 'Naraka Chaturdasi', date: { iso: `${y}-10-19` } },
    { name: 'Holika Dahana', date: { iso: `${y}-03-10` } },
    { name: 'Holi', date: { iso: `${y}-03-11` } },
    { name: 'Ramzan Id/Eid-ul-Fitar', date: { iso: `${y}-02-27` } },
    { name: 'Bakrid/Eid ul-Adha', date: { iso: `${y}-05-06` } },
    { name: 'Chaitra Sukhladi', date: { iso: `${y}-03-26` } },
    { name: 'First Day of Sharad Navratri', date: { iso: `${y}-09-19` } },
    { name: 'Karaka Chaturthi (Karva Chauth)', date: { iso: `${y}-10-06` } },
    { name: 'Raksha Bandhan (Rakhi)', date: { iso: `${y}-08-04T00:00:00+05:30` } },
    { name: 'Christmas', date: { iso: `${y}-12-25` } },
  ] } });
});
await new Promise((ok) => cal.listen(0, ok));
process.env.CALENDARIFIC_URL = `http://localhost:${cal.address().port}/api/v2/holidays`;
process.env.CALENDARIFIC_KEY = 'test-key';
process.env.RECEIPTS_BUCKET = 'site-test'; process.env.SITE_URL = 'https://example.test';
await new S3Client({ forcePathStyle: true }).send(new CreateBucketCommand({ Bucket: 'site-test', CreateBucketConfiguration: { LocationConstraint: 'ap-south-1' } }));
const { handler } = require(API + '/dist/index.js');

const R = {}; const fail = [];
const check = (n, ok, d) => { R[n] = ok ? true : d ?? false; if (!ok) fail.push(n); };
const ev = (method, path, claims, body) => ({ rawPath: path, body: body ? JSON.stringify(body) : undefined, requestContext: { http: { method }, authorizer: claims ? { jwt: { claims } } : undefined } });
const call = async (method, path, claims, body) => { const r = await handler(ev(method, path, claims, body)); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
const owner = { sub: 'sub-owner', 'cognito:groups': '[owner]', phone_number: '+918003679008', 'cognito:username': 'sub-owner' };
const desk = { sub: 'sub-desk', 'cognito:groups': '[desk]', phone_number: '+919000000101', name: 'Pooja' };
const trainer = { sub: 'sub-trainer', 'cognito:groups': '[trainer]', phone_number: '+919000000102' };

let r = await call('GET', '/health');
check('health works without login', r.status === 200 && r.body.ok, r.body);
r = await call('GET', '/bootstrap', { sub: 'x' });
check('no group -> 403', r.status === 403, r);
r = await call('GET', '/bootstrap');
check('no login -> 401', r.status === 401, r);
r = await call('GET', '/bootstrap', owner);
check('owner bootstrap seeds plans and discounts', r.status === 200 && r.body.db.plans.length === 4 && r.body.db.discounts.length === 2, r.body);
check('owner staff record made on first sign-in', r.body.me?.role === 'owner' && r.body.me?.name === 'Owner' && r.body.me?.phone === '8003679008', r.body.me);
check('settings have templates and counters', !!r.body.db?.settings?.templates?.receipt && r.body.db.settings.nextReceipt === 1, r.body.db?.settings);

const today = new Date().toISOString().slice(0, 10);
const m1 = { id: 'm1', no: 0, name: 'Ramesh Kumar', phone: '9812345678', batch: 'morning', health: {}, notes: [], joinedOn: today, createdBy: 'x', photo: 'data:image/jpeg;base64,AAAA', sample: true };
const ms1 = { id: 'ms1', memberId: 'm1', planId: 'pl-3', planName: 'Quarterly', months: 3, listPrice: 2800, price: 2800, start: today, end: today, pauses: [], createdAt: 'x', createdBy: 'x' };
const p1 = { id: 'p1', receiptNo: 'LOCAL', memberId: 'm1', payerName: 'Ramesh Kumar', for: { kind: 'plan', refId: 'ms1', label: 'Quarterly plan' }, amount: 2000, mode: 'cash', at: new Date().toISOString(), date: today, by: 'someone' };
r = await call('POST', '/sync', owner, { puts: [{ c: 'member', rec: m1 }, { c: 'membership', rec: ms1 }, { c: 'payment', rec: p1 }, { c: 'checkin', rec: { id: 'c1', personId: 'm1', kind: 'member', at: new Date().toISOString(), date: today } }, { c: 'expense', rec: { id: 'x1', date: today, category: 'Rent', amount: 15000, mode: 'upi', by: 'x' } }] });
const saved = Object.fromEntries((r.body.saved || []).map(s => [s.c, s.rec]));
check('owner sync saves 5 records', r.status === 200 && r.body.saved.length === 5 && !r.body.refused.length, r.body);
check('server numbers the member', saved.member?.no === 1, saved.member);
check('server numbers the receipt', saved.payment?.receiptNo === 'PIG-0001', saved.payment);
check('server strips photo data and sample flag', saved.member && saved.member.photo === undefined && saved.member.sample === undefined, saved.member);
r = await call('POST', '/sync', owner, { puts: [{ c: 'member', rec: { ...m1, id: 'm2', name: 'Sunita' } }, { c: 'member', rec: { ...m1, name: 'Ramesh K.' } }, { c: 'payment', rec: { ...p1, id: 'p2', amount: 800 } }] });
const s2 = r.body.saved || [];
check('numbers keep counting and edits keep their number', s2[0]?.rec.no === 2 && s2[1]?.rec.no === 1 && s2[2]?.rec.receiptNo === 'PIG-0002', s2.map(x => x.rec.no ?? x.rec.receiptNo));

// Desk
r = await call('GET', '/bootstrap', desk);
check('desk sees payments but no expenses', r.body.db?.payments.length === 2 && r.body.db.expenses.length === 0, r.body.db ? [r.body.db.payments.length, r.body.db.expenses.length] : r.body);
check('desk staff record uses their name', r.body.me?.name === 'Pooja', r.body.me);
r = await call('POST', '/sync', desk, { puts: [{ c: 'expense', rec: { id: 'x2', date: today, category: 'Repairs', amount: 500, mode: 'cash' } }, { c: 'payment', rec: { ...p1, amount: 1 } }, { c: 'payment', rec: { ...p1, id: 'p3', amount: 800 } }], deletes: [{ c: 'checkin', rec: { id: 'c1', date: today } }], settings: { gymName: 'Hacked' } });
check('desk: expense, payment edit and settings refused; new payment saved', r.body.refused?.length === 3 && r.body.saved.length === 1 && r.body.saved[0].rec.receiptNo === 'PIG-0003' && r.body.saved[0].rec.by === 'Pooja' && r.body.removed?.length === 1, r.body);
r = await call('GET', '/bootstrap', owner);
check('desk check-in delete worked', r.body.db.checkins.length === 0, r.body.db.checkins);
check('settings unchanged by desk', r.body.db.settings.gymName !== 'Hacked', r.body.db.settings.gymName);

// Trainer
await call('POST', '/sync', owner, { puts: [{ c: 'pt', rec: { id: 'pt1', memberId: 'm1', sessions: 12, used: [], price: 4000, start: today, createdAt: 'x', createdBy: 'x' } }] });
r = await call('GET', '/bootstrap', trainer);
check('trainer sees no payments and no prices', r.body.db.payments.length === 0 && r.body.db.memberships.every(m => m.price === 0) && r.body.db.plans.every(p => p.price === 0) && r.body.db.pt.every(p => p.price === 0), r.body.db);
check('trainer gets no monthly target', !('monthlyTarget' in r.body.db.settings), r.body.db.settings);
r = await call('POST', '/sync', trainer, { puts: [{ c: 'pt', rec: { id: 'pt1', memberId: 'm1', sessions: 99, used: [today], price: 1 } }, { c: 'payment', rec: { ...p1, id: 'p9' } }, { c: 'membership', rec: ms1 }] });
check('trainer: only the PT session count changes', r.body.saved?.length === 1 && r.body.saved[0].rec.price === 4000 && r.body.saved[0].rec.sessions === 12 && r.body.saved[0].rec.used.length === 1 && r.body.refused.length === 2, r.body);

// Photos
r = await call('POST', '/photo-url', desk, { memberId: 'm1' });
check('photo upload link', r.status === 200 && r.body.url.includes('X-Amz-Signature') && r.body.key.startsWith('members/m1/'), r.body);
const key = r.body.key;
await call('POST', '/sync', desk, { puts: [{ c: 'member', rec: { ...m1, photoKey: key } }] });
r = await call('GET', '/bootstrap', desk);
const ram = r.body.db.members.find(m => m.id === 'm1');
check('members come back with a private photo link', ram?.photo?.includes('X-Amz-Signature') && ram.photoKey === key, ram);
check('photo links let the phone keep the photo for 6 hours', ram?.photo?.includes('response-cache-control=private%2C%20max-age%3D21600'), ram?.photo);

// Staff
r = await call('POST', '/staff', desk, { staff: { name: 'X', phone: '9000000200', role: 'desk' }, password: 'Test@1234' });
check('desk cannot add staff', r.status === 403, r);
r = await call('POST', '/staff', owner, { staff: { name: 'Ravi', phone: '9000000103', role: 'trainer' }, password: 'weak' });
check('weak password refused', r.status === 400, r);
r = await call('POST', '/staff', owner, { staff: { name: 'Ravi', phone: '9000000103', role: 'trainer' }, password: 'Gym@2026x' });
check('owner adds a trainer login', r.status === 200 && r.body.staff?.role === 'trainer', r);
const ravi = r.body.staff || {};
const groups = async (u) => (await cog.send(new C.AdminListGroupsForUserCommand({ UserPoolId: POOL, Username: u }))).Groups.map(g => g.GroupName);
const users = (await cog.send(new C.ListUsersCommand({ UserPoolId: POOL }))).Users;
const ru = users.find(u => u.Attributes.some(a => a.Name === 'phone_number' && a.Value === '+919000000103'));
check('login exists in Cognito with the phone', !!ru, users.map(u => u.Attributes));
if (ru) {
  r = await call('POST', '/staff', owner, { staff: { ...ravi, role: 'desk' } });
  check('role change moves the group', r.status === 200 && JSON.stringify(await groups(ru.Username)) === '["desk"]', [r, await groups(ru.Username)]);
  r = await call('POST', '/staff', owner, { staff: { ...ravi, role: 'desk', active: false } });
  const u2 = await cog.send(new C.AdminGetUserCommand({ UserPoolId: POOL, Username: ru.Username }));
  check('switching off a staff member disables the login', r.status === 200 && u2.Enabled === false, [r, u2.Enabled]);
}
r = await call('POST', '/staff', owner, { staff: { name: 'Owner', phone: '8003679008', role: 'desk', id: 'sub-owner', active: true } });
check('cannot remove the last owner', r.status === 400, r);
r = await call('POST', '/staff', owner, { staff: { name: 'Dup', phone: '9000000103', role: 'desk' }, password: 'Gym@2026x' });
check('duplicate phone refused', r.status === 400, r);
r = await call('POST', '/staff/password', owner, { id: ravi.id, password: 'New@2026x' });
check('owner resets a password', r.status === 200, r);
r = await call('GET', '/audit', owner);
check('audit lists changes', r.status === 200 && r.body.entries.length >= 10 && r.body.entries[0].by, r.body?.entries?.length ?? r);
r = await call('GET', '/audit', desk);
check('audit is owner only', r.status === 403, r);
r = await call('GET', '/nope', owner);
check('unknown address -> 404', r.status === 404, r);
r = await call('POST', '/sync', owner, { puts: Array.from({ length: 201 }, (_, i) => ({ c: 'checkin', rec: { id: 'z' + i, date: today } })) });
check('too many changes at once refused', r.status === 400, r);

// Online festival calendar
r = await call('GET', '/bootstrap', owner);
const fc = r.body.db.festcal;
const y0 = Number(new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 4));
const has = (fam, slot, date) => fc?.dates?.some((x) => x.family === fam && x.slot === slot && x.date === date);
check('online calendar: on, asked about this year and next', fc?.status === 'on' && calCalls.includes(String(y0)) && calCalls.includes(String(y0 + 1)) && fc.years.join() === `${y0},${y0 + 1}`, { fc, calCalls });
check('online calendar: names become the right festivals', has('diwali', 1, `${y0}-10-20`) && has('holi', 1, `${y0}-03-11`) && !has('holi', 1, `${y0}-03-10`) && has('eid', 1, `${y0}-02-27`) && has('eid', 2, `${y0}-05-06`) && has('navratri', 1, `${y0}-03-26`) && has('navratri', 2, `${y0}-09-19`) && has('karvachauth', 1, `${y0}-10-06`) && has('rakhi', 1, `${y0}-08-04`), fc?.dates);
check('online calendar: fixed-date ones and look-alikes are left out', !fc?.dates?.some((x) => x.family === 'christmas' || x.name === 'Naraka Chaturdasi'), fc?.dates);
const before = calCalls.length;
r = await call('GET', '/bootstrap', desk);
check('online calendar: kept, not asked again on the next load; desk gets it', calCalls.length === before && r.body.db.festcal?.dates?.length === fc.dates.length, { before, now: calCalls.length });
r = await call('GET', '/bootstrap', trainer);
check('online calendar: trainers do not get it', r.body.db.festcal === undefined, r.body.db.festcal);
r = await call('POST', '/festival-calendar', desk);
check('online calendar: only the owner can check now', r.status === 403, r);
// The last check is now old enough for "Check now" to look again (the server allows one every 10 minutes).
const { DynamoDBClient: DC, UpdateItemCommand } = require(API + '/node_modules/@aws-sdk/client-dynamodb');
await new DC({}).send(new UpdateItemCommand({ TableName: 'pumping-iron-desk', Key: { pk: { S: 'festcal' }, sk: { S: 'india' } }, UpdateExpression: 'SET #d.#c = :t', ExpressionAttributeNames: { '#d': 'data', '#c': 'checkedAt' }, ExpressionAttributeValues: { ':t': { S: new Date(Date.now() - 20 * 60_000).toISOString() } } }));
calMode = 'badkey';
r = await call('POST', '/festival-calendar', owner);
check('online calendar: a wrong key is reported, the old dates kept', r.status === 200 && /key is not right/.test(r.body.festcal.error) && r.body.festcal.dates.length === fc.dates.length, r.body);
calMode = 'ok';
r = await call('POST', '/festival-calendar', owner);
check('online calendar: check now works again', r.status === 200 && !r.body.festcal.error && calCalls.length === before + 4, { r: r.body, calls: calCalls.length });
for (let i = 0; i < 5; i++) r = await call('POST', '/festival-calendar', owner);
check('online calendar: pressing Check now again and again uses no more lookups (10-minute guard)', r.status === 200 && r.body.festcal.status === 'on' && calCalls.length === before + 4, { calls: calCalls.length });

// Deleting a member
const S3 = require(API + '/node_modules/@aws-sdk/client-s3');
const s3 = new S3.S3Client({ forcePathStyle: true });
await s3.send(new S3.PutObjectCommand({ Bucket: 'photos-test', Key: 'members/m5/1.jpg', Body: 'old' }));
await s3.send(new S3.PutObjectCommand({ Bucket: 'photos-test', Key: 'members/m5/2.jpg', Body: 'new' }));
const m5 = { ...m1, id: 'm5', name: 'Delete Me', phone: '9876500005', photoKey: 'members/m5/2.jpg', sample: undefined };
const p5 = { ...p1, id: 'p5', memberId: 'm5', payerName: 'Delete Me', payerPhone: '9876500005', note: 'paid by his brother', for: { kind: 'plan', refId: 'ms5', label: 'Quarterly plan' } };
await call('POST', '/sync', owner, { puts: [
  { c: 'member', rec: m5 }, { c: 'membership', rec: { ...ms1, id: 'ms5', memberId: 'm5' } }, { c: 'payment', rec: p5 },
  { c: 'pt', rec: { id: 'pt5', memberId: 'm5', sessions: 4, used: [], price: 1000, start: today, createdAt: 'x', createdBy: 'x' } },
  { c: 'checkin', rec: { id: 'c5', personId: 'm5', kind: 'member', at: new Date().toISOString(), date: today } },
  { c: 'reminder', rec: { memberId: 'm5', end: today, stage: 'fest:diwali-2026:members', at: new Date().toISOString(), by: 'x' } },
  { c: 'enquiry', rec: { id: 'e5', name: 'Delete Me', phone: '9876500005', source: 'walk-in', status: 'joined', memberId: 'm5', createdAt: 'x', notes: [] } },
  { c: 'member', rec: { ...m1, id: 'm6', name: 'Remove Pay', phone: '9876500006', sample: undefined } },
  { c: 'payment', rec: { ...p1, id: 'p6', memberId: 'm6', payerName: 'Remove Pay' } },
] });
const pdf = Buffer.from('%PDF-1.4\n' + 'x'.repeat(400)).toString('base64');
r = await call('POST', '/receipt-link', owner, { paymentId: 'p5', pdf });
const firstPdf = r.body.url?.split('example.test/')[1];
r = await call('POST', '/receipt-link', owner, { paymentId: 'p5', pdf, replace: true });
const pdfKey = r.body.url?.split('example.test/')[1];
check('delete setup: receipt PDF saved', r.status === 200 && !!pdfKey, r);
const firstLeft = (await s3.send(new S3.ListObjectsV2Command({ Bucket: 'site-test', Prefix: firstPdf }))).Contents ?? [];
check('a receipt made again takes the old PDF off the website', firstPdf && firstPdf !== pdfKey && firstLeft.length === 0, { firstPdf, pdfKey, firstLeft });

// Hardening: the receipt link and the Deleted-member mark can only come from the server.
r = await call('POST', '/sync', desk, { puts: [{ c: 'payment', rec: { ...p1, id: 'p9', memberId: 'm5', receiptUrl: 'https://evil.test/r/fake.pdf', deletedMember: true } }] });
const p9 = r.body.saved?.[0]?.rec;
check('a phone cannot set a payment\'s receipt link or Deleted-member mark', p9 && !('receiptUrl' in p9) && !('deletedMember' in p9), p9);
r = await call('POST', '/sync', owner, { puts: [{ c: 'payment', rec: { ...p9, receiptUrl: 'https://evil.test/r/x.pdf' } }] });
check('an edit keeps the server\'s own receipt link (none here)', r.body.saved?.[0] && !('receiptUrl' in r.body.saved[0].rec), r.body.saved?.[0]?.rec);
await call('POST', '/sync', owner, { deletes: [{ c: 'payment', rec: { id: 'p9' } }] });
r = await call('POST', '/member/delete', desk, { id: 'm5' });
check('delete: only the owner', r.status === 403, r);
r = await call('POST', '/member/delete', owner, { id: 'm5', payments: 'keep' });
const rm = new Set((r.body.removed ?? []).map((x) => x.c));
const kept5 = r.body.saved?.[0]?.rec;
check('delete: member and everything linked removed', r.status === 200 && ['member', 'membership', 'pt', 'checkin', 'reminder', 'enquiry'].every((c) => rm.has(c)) && !rm.has('payment') && !r.body.warnings.length, r.body);
check('delete: payment kept as Deleted member, no name, number, note or link', kept5?.payerName === 'Deleted member' && kept5.deletedMember === true && !('payerPhone' in kept5) && !('note' in kept5) && !('receiptUrl' in kept5) && kept5.amount === p5.amount && kept5.receiptNo, kept5);
const photosLeft = (await s3.send(new S3.ListObjectsV2Command({ Bucket: 'photos-test', Prefix: 'members/m5/' }))).Contents ?? [];
const pdfLeft = (await s3.send(new S3.ListObjectsV2Command({ Bucket: 'site-test', Prefix: 'r/' }))).Contents ?? [];
check('delete: every photo and the receipt PDF gone', photosLeft.length === 0 && pdfLeft.length === 0, { photosLeft, pdfLeft });
r = await call('GET', '/bootstrap', owner);
const db5 = r.body.db;
check('delete: gone after a fresh load, payment still counted', !db5.members.some((m) => m.id === 'm5') && !db5.memberships.some((m) => m.memberId === 'm5') && !db5.checkins.some((c) => c.personId === 'm5') && !db5.enquiries.some((e) => e.memberId === 'm5') && db5.payments.some((p) => p.id === 'p5' && p.payerName === 'Deleted member'), db5.payments.find((p) => p.id === 'p5'));
r = await call('POST', '/member/delete', owner, { id: 'm5' });
check('delete: twice -> 404', r.status === 404, r);
r = await call('POST', '/member/delete', owner, { id: 'm6', payments: 'remove' });
check('delete: payments removed too when asked', r.status === 200 && r.body.removed.some((x) => x.c === 'payment' && x.key === 'p6') && !r.body.saved.length, r.body);
r = await call('POST', '/sync', owner, { puts: [{ c: 'payment', rec: { ...kept5, payerName: 'Back Again', payerPhone: '9876500005', deletedMember: false, receiptUrl: 'https://evil.test/r/y.pdf' } }] });
const k5 = r.body.saved?.[0]?.rec;
check('an edit to a deleted member\'s payment stays "Deleted member"', k5?.payerName === 'Deleted member' && k5.deletedMember === true && !k5.payerPhone && !('receiptUrl' in k5), k5);
r = await call('POST', '/sync', owner, { deletes: [{ c: 'payment', rec: { id: 'p5' } }] });
check('later: owner removes the kept payment', r.body.removed?.length === 1, r.body);
cal.close();

console.log(JSON.stringify(R, null, 1));
console.log('\nFAILED:', fail.length ? fail : 'none');
r = await call('POST', '/staff/password', owner, { password: 'New@2026x' });
console.log('reset with no id ->', r.status, r.body.error);
r = await call('POST', '/staff', owner, { staff: { name: 'Trainer', phone: '9000000102', role: 'trainer' }, password: 'Gym@2026x' });
console.log('number already used by a signed-in staff record ->', r.status, r.body.error);
