/**
 * Festival dates: every festival this year and the next two, where each date comes from, and (owner only)
 * changing a date or adding one the calendar doesn't have. The online calendar's status is shown on top.
 */
import { useState } from 'preact/hooks';
import { db, me, DEMO } from '../data/store';
import { can } from '../data/derive';
import { saveSettings } from '../data/actions';
import { checkFestivalCalendar } from '../data/cloud';
import { BUILT_IN_UNTIL, SOURCE_LABEL, festivalsOfYear, missingDates, type Festival } from '../data/festivals';
import { Page, Section, Empty, toast, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { go, match, path } from '../router';
import { fmtDate, fmtDay, fmtWeekday, isoDateOf, today } from '../lib/dates';
import { plural } from '../lib/format';

export function FestivalDates() {
  const d = db.value!;
  const owner = can(me.value!.role, 'owner');
  const params = match('/festivals/dates', path.value) ?? {};
  const thisYear = Number(today().slice(0, 4));
  const years = [thisYear, thisYear + 1, thisYear + 2];
  const year = years.includes(Number(params.year)) ? Number(params.year) : thisYear;
  const list = festivalsOfYear(d, year);
  const missing = missingDates(d, year);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <Page title="Festival dates" sub="Greetings and the bell use these dates by themselves." backTo="/festivals">
      <OnlineCalendarPanel owner={owner} />

      <div class="tabs" role="tablist" aria-label="Year">
        {years.map((y) => (
          <button type="button" role="tab" class="tab" aria-selected={y === year} onClick={() => go(`/festivals/dates${y === thisYear ? '' : `?year=${y}`}`, true)}>
            {y}
          </button>
        ))}
      </div>

      {missing.length > 0 && (
        <p class="panel panel--pad small" role="status">
          {plural(missing.length, 'festival has', 'festivals have')} no date for {year} yet.{' '}
          {owner ? 'Add them at the bottom of this page, or connect the online calendar.' : 'Ask the owner to add them.'}
        </p>
      )}

      {list.length === 0 ? (
        <Empty>No festival dates for {year} yet.</Empty>
      ) : (
        <div class="list">
          {list.map((f) => (
            <DateRow key={f.id} f={f} owner={owner} open={editing === f.id} onOpen={() => setEditing(editing === f.id ? null : f.id)} onDone={() => setEditing(null)} />
          ))}
        </div>
      )}

      {missing.length > 0 && (
        <Section title={`No date yet for ${year}`}>
          <div class="list">
            {missing.map((x) => (
              <MissingRow key={x.id} year={year} id={x.id} label={x.label} owner={owner} open={editing === x.id} onOpen={() => setEditing(editing === x.id ? null : x.id)} onDone={() => setEditing(null)} />
            ))}
          </div>
        </Section>
      )}

      <p class="small muted">
        The built-in list has dates up to {BUILT_IN_UNTIL}. Dates from the online calendar come first when it is connected, and a date you change comes before both. Some festivals move by a day from region to region.
      </p>
    </Page>
  );
}

function OnlineCalendarPanel({ owner }: { owner: boolean }) {
  const d = db.value!;
  const c = d.festcal;
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    try {
      const r = await checkFestivalCalendar();
      if (r.status === 'off') toast('The online calendar is not set up on the server yet.');
      else if (r.error) toast(`Could not check: ${r.error}`);
      else toast(`Checked. ${plural(r.dates.length, 'festival date', 'festival dates')} from the online calendar.`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (DEMO) {
    return <p class="panel panel--pad small">In the demo, dates come from the built-in list. On the real app the online calendar can fill them in too.</p>;
  }
  if (!c || c.status === 'off') {
    return (
      <div class="panel panel--pad stack" style={{ gap: '4px' }}>
        <strong>Online calendar: not connected</strong>
        <span class="small muted">The built-in list covers festivals up to {BUILT_IN_UNTIL}, and you can change any date below. Connecting it is a one-time step on the server (a Calendarific key).</span>
      </div>
    );
  }
  return (
    <div class="panel panel--pad stack" style={{ gap: '6px' }}>
      <div class="row">
        <strong class="grow">
          <Icon name="check" size={18} /> Online calendar: connected
        </strong>
        {owner && (
          <button class="btn btn--sm" type="button" onClick={() => void check()} disabled={busy}>
            <Icon name="refresh" size={16} /> {busy ? 'Checking…' : 'Check now'}
          </button>
        )}
      </div>
      <span class="small muted">
        {c.checkedAt ? `Last checked ${fmtDate(isoDateOf(c.checkedAt))}. It checks again by itself every two weeks.` : 'It checks by itself every two weeks.'}
        {c.years?.length ? ` Dates for ${c.years.join(' and ')}.` : ''}
      </span>
      {c.error && (
        <span class="small due" role="status">
          The last check didn't work ({c.error}). The dates from before are still used.
        </span>
      )}
      <span class="small muted">
        Festival dates by{' '}
        <a href="https://calendarific.com" target="_blank" rel="noopener">
          Calendarific
        </a>
        .
      </span>
    </div>
  );
}

function saveFix(id: string, date: string | null, label: string) {
  const d = db.value!;
  const fixes = { ...(d.settings.festivalDates ?? {}) };
  if (date) fixes[id] = date;
  else delete fixes[id];
  saveSettings({ festivalDates: fixes });
  toast(date ? `${label}: ${fmtDay(date)} saved for everyone` : `${label}: back to the calendar's date`);
}

function DateRow({ f, owner, open, onOpen, onDone }: { f: Festival; owner: boolean; open: boolean; onOpen: () => void; onDone: () => void }) {
  const [date, setDate] = useState(f.date);
  const year = f.date.slice(0, 4);
  const notes = [SOURCE_LABEL[f.source]];
  if (f.source === 'owner' && f.originalDate && f.originalDate !== f.date) notes.push(`calendar said ${fmtDay(f.originalDate)}`);
  else if (f.builtinDate) notes.push(`built-in list says ${fmtDay(f.builtinDate)}`);
  if (f.inDays < 0) notes.push('gone');
  else if (f.inDays === 0) notes.push('today');
  return (
    <div class={`item festdate${f.inDays < 0 ? ' festdate--gone' : ''}`}>
      <div class="row grow" style={{ flexWrap: 'nowrap' }}>
        <span class="festdate__when num">{fmtWeekday(f.date)}</span>
        <span class="item__main">
          <span class="item__title" style={{ display: 'block' }}>
            {f.label}
          </span>
          <span class={`item__sub${f.source === 'owner' ? ' festdate__mine' : ''}`} style={{ display: 'block' }}>
            {notes.join(' · ')}
          </span>
        </span>
        {owner && (
          <button class="btn btn--sm btn--ghost" type="button" aria-expanded={open} onClick={onOpen}>
            {open ? 'Close' : 'Change'}
          </button>
        )}
      </div>
      {open && (
        <div class="row festdate__edit">
          <input
            class="input"
            type="date"
            aria-label={`${f.label} ${year} date`}
            min={`${year}-01-01`}
            max={`${year}-12-31`}
            value={date}
            onInput={(e) => setDate(inputValue(e))}
            style={{ maxWidth: '200px' }}
          />
          <button
            class="btn btn--sm btn--primary"
            type="button"
            disabled={!date.startsWith(`${year}-`)}
            onClick={() => {
              saveFix(f.id, f.originalDate && date === f.originalDate ? null : date, f.label);
              onDone();
            }}
          >
            Save date
          </button>
          {f.source === 'owner' && (
            <button
              class="btn btn--sm btn--ghost"
              type="button"
              onClick={() => {
                saveFix(f.id, null, f.label);
                onDone();
              }}
            >
              Undo my change
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function MissingRow({ year, id, label, owner, open, onOpen, onDone }: { year: number; id: string; label: string; owner: boolean; open: boolean; onOpen: () => void; onDone: () => void }) {
  const [date, setDate] = useState('');
  return (
    <div class="item festdate">
      <div class="row grow" style={{ flexWrap: 'nowrap' }}>
        <span class="festdate__when num muted">No date</span>
        <span class="item__main item__title">{label}</span>
        {owner && (
          <button class="btn btn--sm" type="button" aria-expanded={open} onClick={onOpen}>
            <Icon name="plus" size={16} /> Add date
          </button>
        )}
      </div>
      {open && (
        <div class="row festdate__edit">
          <input class="input" type="date" aria-label={`${label} ${year} date`} min={`${year}-01-01`} max={`${year}-12-31`} value={date} onInput={(e) => setDate(inputValue(e))} style={{ maxWidth: '200px' }} />
          <button
            class="btn btn--sm btn--primary"
            type="button"
            disabled={!date.startsWith(`${year}-`)}
            onClick={() => {
              saveFix(id, date, label);
              onDone();
            }}
          >
            Save date
          </button>
        </div>
      )}
    </div>
  );
}
