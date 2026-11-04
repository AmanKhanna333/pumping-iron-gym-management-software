import { db, me } from '../data/store';
import { can, dayStats, index, inactiveMembers, monthStats, DUE_SOON_DAYS } from '../data/derive';
import { Page, Section, Tile, Avatar, Empty } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { href } from '../router';
import { fmtDay, monthKey, monthLabel, relDays, today, fmtWeekday } from '../lib/dates';
import { rupees, plural, num } from '../lib/format';
import { ENQUIRY_STATUS_LABEL } from '../data/actions';
import { upcomingFestivals } from '../data/festivals';
import { dueNow } from '../data/notices';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export function Home() {
  const d = db.value!;
  const role = me.value!.role;
  const money = can(role, 'money');
  const owner = can(role, 'owner');
  const t = today();
  const day = dayStats(d, t);
  const { list } = index(d);
  const renewals = list
    .filter((v) => v.daysLeft !== undefined && v.daysLeft >= -3 && v.daysLeft <= DUE_SOON_DAYS)
    .sort((a, b) => a.daysLeft! - b.daysLeft!);
  const calls = d.enquiries
    .filter((e) => ['new', 'called', 'trial'].includes(e.status) && (!e.nextCall || e.nextCall <= t))
    .sort((a, b) => (a.nextCall ?? a.createdAt).localeCompare(b.nextCall ?? b.createdAt));
  const owing = list.filter((v) => v.balance > 0);
  const owed = owing.reduce((s, v) => s + v.balance, 0);
  const dueSoon = list.filter((v) => dueNow(d, v, t));
  const fest = money ? upcomingFestivals(d, t, 7)[0] : undefined;
  const active = list.filter((v) => v.status === 'active' || v.status === 'expiring' || v.status === 'paused').length;
  const away = inactiveMembers(d, d.settings.inactiveDays).length;
  const month = owner ? monthStats(d) : null;

  return (
    <Page title={`${greeting()}, ${me.value!.name.split(' ')[0]}`} sub={fmtWeekday(t)}>
      <Section title="Today">
        <div class="tiles">
          <Tile label="Checked in" value={num(day.visitors)} foot="members so far" href={href('/attendance')} />
          {money ? (
            <Tile label="Collected" value={rupees(day.collected)} money foot={plural(day.payments.length, 'payment')} href={href('/money')} />
          ) : (
            <Tile label="Members on a plan" value={num(active)} foot="active or paused" href={href('/members')} />
          )}
          {money ? (
            <Tile
              label="Renewals due"
              value={num(renewals.length)}
              foot={`in ${DUE_SOON_DAYS} days, or just ended`}
              href={href('/renewals')}
              alert={renewals.length > 0}
            />
          ) : (
            <Tile label="Haven't come in" value={num(away)} foot={`for ${d.settings.inactiveDays}+ days`} href={href('/attendance?tab=away')} alert={away > 0} />
          )}
          <Tile label="Calls to make" value={num(calls.length)} foot="enquiries due today" href={href('/enquiries')} alert={calls.length > 0} />
        </div>
      </Section>

      {fest && (
        <a class="festbanner" href={href(`/festivals?id=${fest.id}`)}>
          <span class="festbanner__emoji" aria-hidden="true">
            {fest.emoji}
          </span>
          <span class="grow">
            <strong>
              {fest.name} {fest.inDays === 0 ? 'is today' : fest.inDays === 1 ? 'is tomorrow' : `in ${fest.inDays} days`}
            </strong>
            <span class="small" style={{ display: 'block' }}>
              Greetings for members, past members and enquiries are ready. Send them on WhatsApp.
            </span>
          </span>
          <Icon name="next" />
        </a>
      )}

      <div class="row">
        <a class="btn btn--primary btn--lg" href={href('/checkin')}>
          <Icon name="door" /> Check in
        </a>
        <a class="btn btn--lg" href={href('/members/new')}>
          <Icon name="plus" /> Add member
        </a>
        {money && (
          <a class="btn btn--lg" href={href('/pay')}>
            <Icon name="rupee" /> Take payment
          </a>
        )}
        <a class="btn btn--lg" href={href('/enquiries/new')}>
          <Icon name="chat" /> Add enquiry
        </a>
      </div>

      <div class="grid-2">
        {money && (
          <Section title="Renewals due" aside={<a href={href('/renewals')}>See all</a>}>
            {renewals.length ? (
              <div class="list">
                {renewals.slice(0, 5).map((v) => (
                  <a class={`item${v.daysLeft! < 0 ? ' item--alert' : ''}`} href={href(`/m/${v.member.id}`)}>
                    <Avatar member={v.member} />
                    <span class="item__main">
                      <span class="item__title" style={{ display: 'block' }}>
                        {v.member.name}
                      </span>
                      <span class="item__sub" style={{ display: 'block' }}>
                        {v.current?.planName} plan, {v.daysLeft! < 0 ? 'ended' : 'ends'} {fmtDay(v.lastEnd)}
                      </span>
                    </span>
                    <span class={`num ${v.daysLeft! < 0 ? 'due' : ''}`}>{relDays(v.daysLeft!)}</span>
                  </a>
                ))}
              </div>
            ) : (
              <Empty>No plans end in the next {DUE_SOON_DAYS} days.</Empty>
            )}
          </Section>
        )}

        <Section title="Call back today" aside={<a href={href('/enquiries')}>See all</a>}>
          {calls.length ? (
            <div class="list">
              {calls.slice(0, 5).map((e) => (
                <a class="item" href={href(`/e/${e.id}`)}>
                  <span class="avatar" aria-hidden="true">
                    <Icon name="phone" size={18} />
                  </span>
                  <span class="item__main">
                    <span class="item__title" style={{ display: 'block' }}>
                      {e.name}
                    </span>
                    <span class="item__sub" style={{ display: 'block' }}>
                      {[e.goal, ENQUIRY_STATUS_LABEL[e.status]].filter(Boolean).join(', ')}
                    </span>
                  </span>
                  {e.nextCall && e.nextCall < t && <span class="due small">overdue</span>}
                </a>
              ))}
            </div>
          ) : (
            <Empty>No calls due. New website enquiries show up here.</Empty>
          )}
        </Section>
      </div>

      {money && owed > 0 && (
        <a class="panel panel--pad row" href={href('/dues')} style={{ textDecoration: 'none', color: 'inherit' }}>
          <Icon name="rupee" />
          <span class="grow">
            <strong>{plural(owing.length, 'member')}</strong> still owe money
            {dueSoon.length > 0 && (
              <span class="small muted" style={{ display: 'block' }}>
                {plural(dueSoon.length, 'payment')} due now or in the next {DUE_SOON_DAYS} days
              </span>
            )}
          </span>
          <span class="num due" style={{ fontSize: '1.375rem' }}>
            {rupees(owed)}
          </span>
        </a>
      )}

      {month && (
        <Section title={`This month, ${monthLabel(monthKey(t), true)}`} aside={<a href={href('/money?tab=reports')}>Reports</a>}>
          <div class="tiles">
            <Tile label="Income" value={rupees(month.income)} money />
            <Tile label="Expenses" value={rupees(month.spent)} money />
            <Tile label="Profit so far" value={rupees(month.profit)} money />
            <Tile
              label="Members"
              value={`+${month.newJoins}`}
              foot={`${plural(month.renewals, 'renewal')}, ${month.notRenewed} not renewed`}
            />
          </div>
        </Section>
      )}
    </Page>
  );
}
