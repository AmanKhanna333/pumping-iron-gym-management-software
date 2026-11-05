import type { JSX } from 'preact';
import { booted, db, me, DEMO } from './data/store';
import { leave, loadProblem, retryLoad } from './data/cloud';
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
import { Festivals } from './screens/Festivals';
import { FestivalDates } from './screens/FestivalDates';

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
  ['/festivals', () => <Festivals />, 'money'],
  ['/festivals/dates', () => <FestivalDates />, 'money'],
  ['/settings', () => <Settings />, 'owner'],
];

function NoAccess() {
  return (
    <Page title="Not for your login" backTo="/">
      <Empty>This page is for the owner or front desk. Ask the owner if you need it.</Empty>
    </Page>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <p class="muted" style={{ padding: '24px' }} role="status">
      {text}
    </p>
  );
}

function CannotLoad() {
  return (
    <main class="main" id="main" style={{ maxWidth: '460px', paddingTop: '48px' }}>
      <h1 class="section__title">Could not load the gym's data</h1>
      <p>{loadProblem.value}</p>
      <div class="row">
        <button class="btn btn--primary" type="button" onClick={() => void retryLoad()}>
          Try again
        </button>
        <button class="btn btn--ghost" type="button" onClick={() => void leave()}>
          Sign out
        </button>
      </div>
    </main>
  );
}

export function App() {
  if (!booted.value) return <Loading text="Opening…" />;
  if (!me.value) return loadProblem.value ? <CannotLoad /> : DEMO && !db.value ? <Loading text="Opening…" /> : <Login />;
  if (!db.value) return loadProblem.value ? <CannotLoad /> : <Loading text="Loading the gym's data…" />;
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
