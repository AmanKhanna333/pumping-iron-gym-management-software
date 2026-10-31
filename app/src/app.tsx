import type { JSX } from 'preact';
import { db, me } from './data/store';
import { can } from './data/derive';
import { path, match } from './router';
import { Shell } from './ui/Shell';
import { Page, Empty } from './ui/kit';
import { Login } from './screens/Login';
import { Home } from './screens/Home';
import { Members } from './screens/Members';
import { MemberProfile, NotFound } from './screens/MemberProfile';
import { MemberForm } from './screens/MemberForm';
import { PlanFlow, PayFlow, PayPicker, PtForm, Receipt } from './screens/Payments';
import { Renewals, Dues } from './screens/Renewals';
import { Enquiries, EnquiryForm, EnquiryDetail } from './screens/Enquiries';
import { CheckIn, Attendance } from './screens/CheckIn';
import { Money } from './screens/Money';
import { Settings } from './screens/Settings';

type Need = 'money' | 'owner' | undefined;
const routes: [string, (p: Record<string, string>) => JSX.Element, Need?][] = [
  ['/', () => <Home />],
  ['/members', () => <Members />],
  ['/members/new', (p) => <MemberForm name={p.name} from={p.from} />],
  ['/m/:id', (p) => <MemberProfile id={p.id!} />],
  ['/m/:id/edit', (p) => <MemberForm id={p.id} />],
  ['/m/:id/plan', (p) => <PlanFlow id={p.id!} isNew={p.new === '1'} />, 'money'],
  ['/m/:id/pay', (p) => <PayFlow id={p.id!} />, 'money'],
  ['/m/:id/pt', (p) => <PtForm id={p.id!} />, 'money'],
  ['/pay', () => <PayPicker />, 'money'],
  ['/receipt/:id', (p) => <Receipt id={p.id!} welcome={p.welcome === '1'} />, 'money'],
  ['/renewals', () => <Renewals />, 'money'],
  ['/dues', () => <Dues />, 'money'],
  ['/enquiries', () => <Enquiries />],
  ['/enquiries/new', () => <EnquiryForm />],
  ['/e/:id', (p) => <EnquiryDetail id={p.id!} />],
  ['/checkin', () => <CheckIn />],
  ['/attendance', () => <Attendance />],
  ['/money', () => <Money />, 'money'],
  ['/settings', () => <Settings />, 'owner'],
];

function NoAccess() {
  return (
    <Page title="Not for your login" backTo="/">
      <Empty>This page is for the owner or front desk. Ask the owner if you need it.</Empty>
    </Page>
  );
}

export function App() {
  if (!db.value) return <p style={{ padding: '24px' }}>Loading…</p>;
  if (!me.value) return <Login />;
  const p = path.value;
  let screen: JSX.Element = <NotFound />;
  for (const [pattern, render, need] of routes) {
    const params = match(pattern, p);
    if (params) {
      screen = need && !can(me.value.role, need) ? <NoAccess /> : render(params);
      break;
    }
  }
  return <Shell>{screen}</Shell>;
}
