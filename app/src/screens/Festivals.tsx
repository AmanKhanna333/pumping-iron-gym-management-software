/**
 * Festival greetings. Pick a festival, pick who to greet, then send one by one on WhatsApp
 * (the app ticks off who has been sent). A greeting card image goes to the WhatsApp status,
 * a group or a broadcast list in one go.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { db, me } from '../data/store';
import { index, can } from '../data/derive';
import { markReminder, saveSettings } from '../data/actions';
import {
  AUDIENCE_HINT,
  AUDIENCE_LABEL,
  defaultTemplate,
  festivalById,
  festivalMessage,
  messageKey,
  offerKey,
  templateFor,
  upcomingFestivals,
  type Audience,
  type Festival,
  type Lang,
} from '../data/festivals';
import { Page, Section, Field, Empty, Avatar, WaButton, toast, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { go, href, match, path } from '../router';
import { fmtDay, fmtWeekday, relDays, today } from '../lib/dates';
import { firstName, memberWa } from '../lib/messages';
import { waLink } from '../lib/whatsapp';
import { plural } from '../lib/format';
import { greetingCard } from '../lib/card';
import { shareFile } from '../lib/pdf';
import type { DB } from '../data/types';

interface Person {
  id: string;
  name: string;
  phone: string;
  sample?: boolean;
  photo?: string;
  sub: string;
}

const LANG_KEY = 'fest-lang';
const readLang = (): Lang => {
  try {
    return localStorage.getItem(LANG_KEY) === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
};

function people(d: DB, audience: Audience): Person[] {
  if (audience === 'everyone') return [];
  const { list } = index(d);
  if (audience === 'members') {
    return list
      .filter((v) => v.status === 'active' || v.status === 'expiring' || v.status === 'paused')
      .map((v) => ({ id: v.member.id, name: v.member.name, phone: v.member.phone, sample: v.member.sample, photo: v.member.photo, sub: `${v.current?.planName ?? 'On a plan'}` }));
  }
  if (audience === 'past') {
    const cutoff = `${Number(today().slice(0, 4)) - 2}${today().slice(4)}`;
    return list
      .filter((v) => (v.status === 'expired' && (v.lastEnd ?? '') >= cutoff) || v.status === 'noplan')
      .map((v) => ({
        id: v.member.id,
        name: v.member.name,
        phone: v.member.phone,
        sample: v.member.sample,
        photo: v.member.photo,
        sub: v.status === 'noplan' ? 'Joined, no plan yet' : `Plan ended ${fmtDay(v.lastEnd)}`,
      }));
  }
  const memberPhones = new Set(d.members.map((m) => m.phone));
  return d.enquiries
    .filter((e) => e.status !== 'joined' && !e.memberId && !memberPhones.has(e.phone))
    .map((e) => ({ id: e.id, name: e.name, phone: e.phone, sample: e.sample, sub: [e.goal, e.status === 'lost' ? 'Did not join' : 'Asked'].filter(Boolean).join(', ') }));
}

const stageOf = (f: Festival, a: Audience) => `fest:${f.id}:${a}` as const;

export function Festivals() {
  const d = db.value!;
  const owner = can(me.value!.role, 'owner');
  const params = match('/festivals', path.value) ?? {};
  const list = upcomingFestivals(d, today(), 75, 3);
  const chosen = (params.id && festivalById(d, params.id)) || list.find((f) => f.inDays >= 0) || list[0];
  const audience = (['members', 'past', 'leads', 'everyone'] as Audience[]).includes(params.to as Audience) ? (params.to as Audience) : 'members';
  const [lang, setLangState] = useState<Lang>(readLang);
  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* fine: the choice just isn't remembered */
    }
  };

  if (!chosen) {
    return (
      <Page title="Festival greetings">
        <Empty>No festivals in the calendar for the next two months.</Empty>
      </Page>
    );
  }
  const goTo = (id: string, to: Audience = audience) => go(`/festivals?id=${id}${to !== 'members' ? `&to=${to}` : ''}`, true);

  return (
    <Page title="Festival greetings" sub="Warm wishes on WhatsApp. You press Send.">
      <div class="festrow" role="group" aria-label="Festivals coming up">
        {list.map((f) => (
          <button
            type="button"
            class={`festchip${f.id === chosen.id ? ' festchip--on' : ''}`}
            aria-current={f.id === chosen.id ? 'true' : undefined}
            onClick={() => goTo(f.id)}
          >
            <span class="festchip__emoji" aria-hidden="true">
              {f.emoji}
            </span>
            <span class="festchip__name">{f.name}</span>
            <span class="festchip__date">{f.inDays < 0 ? `${fmtDay(f.date)}, gone` : f.inDays === 0 ? 'Today' : fmtDay(f.date)}</span>
          </button>
        ))}
      </div>

      <FestivalHero f={chosen} lang={lang} setLang={setLang} owner={owner} />

      <div class="tabs tabs--grid" role="tablist" aria-label="Who to greet">
        {(['members', 'past', 'leads', 'everyone'] as Audience[]).map((a) => {
          const n = a === 'everyone' ? 0 : people(d, a).length;
          return (
            <button type="button" role="tab" class="tab" aria-selected={audience === a} onClick={() => goTo(chosen.id, a)}>
              {AUDIENCE_LABEL[a]}
              {a !== 'everyone' && <span class="count num"> {n}</span>}
            </button>
          );
        })}
      </div>
      <p class="small muted">{AUDIENCE_HINT[audience]}</p>

      <Sender key={`${chosen.id}-${audience}-${lang}`} f={chosen} audience={audience} lang={lang} owner={owner} />
    </Page>
  );
}

function FestivalHero({ f, lang, setLang, owner }: { f: Festival; lang: Lang; setLang: (l: Lang) => void; owner: boolean }) {
  const d = db.value!;
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const savedOffer = d.settings.festivalMessages?.[offerKey(f)] ?? '';
  const [offer, setOffer] = useState(savedOffer);
  const [editDate, setEditDate] = useState(false);
  const [date, setDate] = useState(f.date);
  useEffect(() => setOffer(savedOffer), [f.id]);

  // The card preview, drawn on this phone.
  useEffect(() => {
    let live = true;
    let made = '';
    greetingCard(f, lang, { gymName: d.settings.gymName, phone: d.settings.phone, address: d.settings.address, trialFee: d.settings.trialFee })
      .then((b) => {
        made = URL.createObjectURL(b);
        if (live) setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [f.id, f.date, lang]);

  const shareCard = async () => {
    setBusy(true);
    try {
      const blob = await greetingCard(f, lang, { gymName: d.settings.gymName, phone: d.settings.phone, address: d.settings.address, trialFee: d.settings.trialFee });
      const text = festivalMessage(d, f, 'everyone', lang);
      const r = await shareFile(blob, `${f.family}-${f.date.slice(0, 4)}.jpg`, text);
      if (r === 'downloaded') toast('Card saved to this phone. Post it on your WhatsApp status or a group.');
    } finally {
      setBusy(false);
    }
  };
  const saveOffer = () => {
    saveSettings({ festivalMessages: { ...(d.settings.festivalMessages ?? {}), [offerKey(f)]: offer.trim() } });
    toast(offer.trim() ? 'Offer saved for everyone at the desk' : 'Offer removed');
  };
  const saveDate = () => {
    const fixes = { ...(d.settings.festivalDates ?? {}) };
    if (f.originalDate && date === f.originalDate) delete fixes[f.id];
    else fixes[f.id] = date;
    saveSettings({ festivalDates: fixes });
    setEditDate(false);
    toast(`${f.name} date saved`);
  };

  return (
    <div class="festhero panel">
      <div class="festhero__card">{url ? <img src={url} alt={`Greeting card: ${f.greeting}, from ${d.settings.gymName}`} /> : <div class="festhero__placeholder" aria-hidden="true" />}</div>
      <div class="festhero__body stack">
        <div>
          <p class="festhero__name">
            <span aria-hidden="true">{f.emoji}</span> {f.name}
          </p>
          <p class="muted">
            {fmtWeekday(f.date)} · {f.inDays === 0 ? 'today' : relDays(f.inDays)}
            {owner && !editDate && (
              <>
                {' '}
                <button type="button" class="linkbtn" onClick={() => setEditDate(true)}>
                  Date wrong?
                </button>
              </>
            )}
          </p>
          {editDate && (
            <div class="row" style={{ marginTop: '8px' }}>
              <input class="input" type="date" aria-label={`${f.name} date`} value={date} onInput={(e) => setDate(inputValue(e))} style={{ maxWidth: '200px' }} />
              <button class="btn btn--sm btn--primary" type="button" onClick={saveDate}>
                Save date
              </button>
              <button class="btn btn--sm btn--ghost" type="button" onClick={() => setEditDate(false)}>
                Cancel
              </button>
            </div>
          )}
        </div>

        <div class="seg" role="radiogroup" aria-label="Language of the message">
          <button type="button" role="radio" aria-checked={lang === 'en'} class="seg__btn" onClick={() => setLang('en')}>
            English
          </button>
          <button type="button" role="radio" aria-checked={lang === 'hi'} class="seg__btn" lang="hi" onClick={() => setLang('hi')}>
            हिंदी
          </button>
        </div>

        <Field
          label="Festive offer (optional)"
          hint={owner ? 'Added at the end of every message, for example: 10% off yearly plans till 15 Nov.' : savedOffer ? 'Set by the owner.' : 'Only the owner can add an offer.'}
        >
          {(fid, desc) => (
            <div class="row" style={{ flexWrap: 'nowrap' }}>
              <input id={fid} aria-describedby={desc} class="input" value={offer} readOnly={!owner} onInput={(e) => setOffer(inputValue(e))} placeholder="No offer" />
              {owner && offer.trim() !== savedOffer && (
                <button class="btn btn--sm" type="button" onClick={saveOffer}>
                  Save
                </button>
              )}
            </div>
          )}
        </Field>

        <div class="row">
          <button class="btn btn--primary" type="button" onClick={shareCard} disabled={busy}>
            <Icon name="share" size={18} /> {busy ? 'Making the card…' : 'Share greeting card'}
          </button>
        </div>
        <p class="small muted">For your WhatsApp status, a group or a broadcast list: the card and a short message go together.</p>
      </div>
    </div>
  );
}

function Sender({ f, audience, lang, owner }: { f: Festival; audience: Audience; lang: Lang; owner: boolean }) {
  const d = db.value!;
  const saved = templateFor(d, f, audience, lang);
  const [template, setTemplate] = useState(saved);
  const [editing, setEditing] = useState(false);
  const rows = useMemo(() => people(d, audience).sort((a, b) => a.name.localeCompare(b.name)), [d, audience]);
  const stage = stageOf(f, audience);
  const sentAt = new Map(d.reminders.filter((r) => r.stage === stage).map((r) => [r.memberId, r]));
  const unsent = rows.filter((p) => !sentAt.has(p.id));
  const textFor = (name?: string) => festivalMessage(d, f, audience, lang, { name: name ? firstName(name) : undefined, template });
  const linkFor = (p: Person) => (audience === 'leads' ? waLink(p.sample ? undefined : p.phone, textFor(p.name)) : memberWa(p, textFor(p.name)));
  const mark = (p: Person) => {
    if (!sentAt.has(p.id)) markReminder(p.id, f.date, stage);
  };

  const preview = textFor(audience === 'everyone' ? undefined : rows[0]?.name ?? 'Ramesh');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(textFor());
      toast('Message copied');
    } catch {
      toast("Couldn't copy here. Press and hold the message to copy it.");
    }
  };
  const saveWording = () => {
    const key = messageKey(f, audience, lang);
    const all = { ...(d.settings.festivalMessages ?? {}) };
    if (template.trim() === defaultTemplate(audience, lang).trim()) delete all[key];
    else all[key] = template;
    saveSettings({ festivalMessages: all });
    setEditing(false);
    toast(`Wording saved for ${AUDIENCE_LABEL[audience].toLowerCase()}, every ${f.name}`);
  };

  return (
    <div class="stack">
      <Section
        title="The message"
        aside={
          <button type="button" class="linkbtn" onClick={() => setEditing(!editing)} aria-expanded={editing}>
            <Icon name="edit" size={16} /> {editing ? 'Done' : 'Change the wording'}
          </button>
        }
      >
        {editing ? (
          <div class="stack">
            <textarea
              class="textarea"
              rows={9}
              lang={lang}
              aria-label="Message wording"
              value={template}
              onInput={(e) => setTemplate((e.currentTarget as HTMLTextAreaElement).value)}
            />
            <p class="small muted">
              {'{name}'} becomes each person's first name. {'{wish}'}, {'{greeting}'} and {'{offer}'} fill in by themselves.
            </p>
            <div class="row">
              {owner && template !== saved && (
                <button class="btn btn--sm btn--primary" type="button" onClick={saveWording}>
                  Save for next time
                </button>
              )}
              {template.trim() !== defaultTemplate(audience, lang).trim() && (
                <button class="btn btn--sm btn--ghost" type="button" onClick={() => setTemplate(defaultTemplate(audience, lang))}>
                  Use the ready-made wording
                </button>
              )}
            </div>
          </div>
        ) : (
          <p class="bubble" lang={lang}>
            {preview}
          </p>
        )}
      </Section>

      {audience === 'everyone' ? (
        <div class="row">
          <WaButton href={waLink(undefined, textFor())} label="Send to a chat or group" />
          <button class="btn" type="button" onClick={copy}>
            <Icon name="copy" size={18} /> Copy message
          </button>
        </div>
      ) : rows.length === 0 ? (
        <Empty>
          {audience === 'members'
            ? 'Nobody is on a plan yet.'
            : audience === 'past'
              ? 'No past members yet. People whose plan ended show up here.'
              : 'No open enquiries. People who ask on the website or at the desk show up here.'}
        </Empty>
      ) : (
        <Section title={unsent.length ? `${plural(rows.length - unsent.length, 'person', 'people')} sent, ${unsent.length} to go` : `All ${rows.length} sent`}>
          <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={rows.length - unsent.length} aria-label="Greetings sent">
            <span style={{ width: `${((rows.length - unsent.length) / rows.length) * 100}%` }} />
          </div>
          {unsent[0] && (
            <div class="panel panel--pad row">
              <span class="grow">
                Next: <strong>{unsent[0].name}</strong>
              </span>
              <WaButton href={linkFor(unsent[0])} label={`Send to ${firstName(unsent[0].name)}`} onSent={() => mark(unsent[0]!)} />
            </div>
          )}
          <div class="list">
            {rows.map((p) => {
              const s = sentAt.get(p.id);
              return (
                <div class="item">
                  {audience === 'leads' ? (
                    <span class="avatar" aria-hidden="true">
                      <Icon name="chat" size={18} />
                    </span>
                  ) : (
                    <Avatar member={p} />
                  )}
                  <a class="item__main" href={href(audience === 'leads' ? `/e/${p.id}` : `/m/${p.id}`)} style={{ color: 'inherit', textDecoration: 'none' }}>
                    <span class="item__title" style={{ display: 'block' }}>
                      {p.name}
                    </span>
                    <span class="item__sub" style={{ display: 'block' }}>
                      {s ? `Sent by ${s.by}` : p.sub}
                    </span>
                  </a>
                  {s ? (
                    <span class="sent" aria-label="Sent">
                      <Icon name="check" size={18} /> Sent
                    </span>
                  ) : (
                    <WaButton small href={linkFor(p)} label="Send" onSent={() => mark(p)} />
                  )}
                </div>
              );
            })}
          </div>
        </Section>
      )}
    </div>
  );
}
