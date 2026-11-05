/**
 * Festival greetings. Pick a festival, pick who to greet, then send one by one on WhatsApp
 * (the app ticks off who has been sent). When the gym has a designed card for the festival, each
 * message ends with the card's link and WhatsApp shows the card as a picture above the words.
 * The card also goes to the WhatsApp status, a group or a broadcast list as a photo.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { db, me } from '../data/store';
import { index, can } from '../data/derive';
import { clearReminders, markReminder, saveSettings, unmarkReminder } from '../data/actions';
import {
  AUDIENCE_HINT,
  AUDIENCE_LABEL,
  defaultTemplate,
  festivalById,
  festivalMessage,
  messageKey,
  offerKey,
  SOURCE_LABEL,
  templateFor,
  upcomingFestivals,
  type Audience,
  type Festival,
  type Lang,
} from '../data/festivals';
import { Page, Section, Field, Empty, Avatar, WaButton, Sheet, toast, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { go, href, match, path } from '../router';
import { fmtDay, fmtTime, fmtWeekday, isoDateOf, relDays, today } from '../lib/dates';
import { firstName, memberWa } from '../lib/messages';
import { waLink } from '../lib/whatsapp';
import { plural } from '../lib/format';
import { greetingCard } from '../lib/card';
import { shareFile } from '../lib/pdf';
import { cardLink, cardOf, cardPicture, cardSquare, cardsOf } from '../lib/cards';
import type { GreetingCard } from '../data/cards';
import type { DB, ReminderSent } from '../data/types';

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
/** "today 10:30 am", or "5 Nov" for another day. */
const fmtWhen = (iso: string) => (isoDateOf(iso) === today() ? `today ${fmtTime(iso)}` : fmtDay(isoDateOf(iso)));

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
        <p>
          <a class="linkbtn" href={href('/festivals/dates')}>
            See all festival dates
          </a>
        </p>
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
  const card = cardOf(d, f);
  const choices = cardsOf(f);
  const [url, setUrl] = useState('');
  const [broken, setBroken] = useState(false);
  const [busy, setBusy] = useState(false);
  // The picture to share, ready before the tap (phones only open the share menu straight after a tap).
  const ready = useRef<{ key: string; blob: Blob } | null>(null);
  const savedOffer = d.settings.festivalMessages?.[offerKey(f)] ?? '';
  const [offer, setOffer] = useState(savedOffer);
  const [editDate, setEditDate] = useState(false);
  const [date, setDate] = useState(f.date);
  useEffect(() => setOffer(savedOffer), [f.id]);
  useEffect(() => setBroken(false), [card?.slug]);
  const designed = card && !broken ? card : undefined;
  const drawInfo = { gymName: d.settings.gymName, phone: d.settings.phone, address: d.settings.address, trialFee: d.settings.trialFee };

  // The gym's designed card comes from the website; without one, the app draws a card on this phone.
  useEffect(() => {
    let live = true;
    let made = '';
    ready.current = null;
    const key = designed ? designed.slug : `${f.id}-${lang}`;
    if (designed) {
      fetch(cardPicture(designed))
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('no card'))))
        .then((b) => {
          if (live) ready.current = { key, blob: b };
        })
        .catch(() => undefined);
    } else {
      greetingCard(f, lang, drawInfo)
        .then((b) => {
          made = URL.createObjectURL(b);
          if (!live) return;
          ready.current = { key, blob: b };
          setUrl(made);
        })
        .catch(() => undefined);
    }
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [f.id, f.date, lang, designed?.slug]);

  const shareCard = async () => {
    const text = festivalMessage(d, f, 'everyone', lang);
    const name = designed ? `${d.settings.gymName} ${designed.title}.jpg` : `${f.family}-${f.date.slice(0, 4)}.jpg`;
    const key = designed ? designed.slug : `${f.id}-${lang}`;
    let blob = ready.current?.key === key ? ready.current.blob : null;
    if (!blob) {
      setBusy(true);
      try {
        blob = await greetingCard(f, lang, drawInfo);
      } finally {
        setBusy(false);
      }
    }
    const r = await shareFile(blob, name, text);
    if (r === 'downloaded') toast('Card saved to this phone. Post it on your WhatsApp status or a group.');
    else if (r === 'copied') toast('The message is copied: paste it under the photo in WhatsApp.');
  };
  const pickCard = (c: GreetingCard) => {
    saveSettings({ festivalCards: { ...(d.settings.festivalCards ?? {}), [f.id]: c.slug } });
    toast('Card changed for everyone at the desk');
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
      <div class="festhero__card">
        {designed ? (
          <img class="festhero__designed" src={cardPicture(designed)} alt={designed.alt} onError={() => setBroken(true)} />
        ) : url ? (
          <img src={url} alt={`Greeting card: ${f.greeting}, from ${d.settings.gymName}`} />
        ) : (
          <div class="festhero__placeholder" aria-hidden="true" />
        )}
        {owner && designed && choices.length > 1 && (
          <div class="festhero__pick" role="group" aria-label="Which card">
            {choices.map((c, i) => (
              <button type="button" class="festhero__pickbtn" aria-pressed={c.slug === designed.slug} onClick={() => c.slug !== designed.slug && pickCard(c)}>
                <img src={cardSquare(c)} alt="" />
                <span>Card {i + 1}</span>
              </button>
            ))}
          </div>
        )}
      </div>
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
          <p class="small muted">
            Date from: {SOURCE_LABEL[f.source].toLowerCase()}.{' '}
            <a class="linkbtn" href={href('/festivals/dates')}>
              All festival dates
            </a>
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

        {designed ? (
          <p class="small">
            <strong>The gym's card goes with every message.</strong> WhatsApp shows it as a picture above the words.
          </p>
        ) : card ? (
          <p class="small muted">The gym's card for {f.name} couldn't be loaded (no internet?). Messages still carry its link.</p>
        ) : (
          <p class="small muted">No designed card for {f.name} yet, so messages go as words only. The app draws the card shown here for sharing.</p>
        )}
        <div class="row">
          <button class="btn btn--primary" type="button" onClick={() => void shareCard()} disabled={busy}>
            <Icon name="share" size={18} /> {busy ? 'Making the card…' : 'Share card as a photo'}
          </button>
        </div>
        <p class="small muted">For your WhatsApp status, a group or a broadcast list.</p>
      </div>
    </div>
  );
}

function Sender({ f, audience, lang, owner }: { f: Festival; audience: Audience; lang: Lang; owner: boolean }) {
  const d = db.value!;
  const saved = templateFor(d, f, audience, lang);
  const [template, setTemplate] = useState(saved);
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);
  const [restart, setRestart] = useState(false);
  const rows = useMemo(() => people(d, audience).sort((a, b) => a.name.localeCompare(b.name)), [d, audience]);
  const stage = stageOf(f, audience);
  // The latest tick for each person (sending again adds a new one).
  const sentAt = new Map<string, ReminderSent>();
  for (const r of d.reminders) if (r.stage === stage && (sentAt.get(r.memberId)?.at ?? '') < r.at) sentAt.set(r.memberId, r);
  const unsent = rows.filter((p) => !sentAt.has(p.id));
  const card = cardOf(d, f);
  const cardUrl = card ? cardLink(card, lang) : undefined;
  const textFor = (name?: string) => festivalMessage(d, f, audience, lang, { name: name ? firstName(name) : undefined, template, cardUrl });
  const linkFor = (p: Person) => (audience === 'leads' ? waLink(p.sample ? undefined : p.phone, textFor(p.name)) : memberWa(p, textFor(p.name)));

  const preview = textFor(audience === 'everyone' ? undefined : rows[0]?.name ?? 'Ramesh');
  const copy = async () => {
    try {
      // Copied words are for pasting under the card photo, so they leave out the card's link.
      await navigator.clipboard.writeText(festivalMessage(d, f, audience, lang, { template }));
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
  const startAgain = () => {
    const n = clearReminders(stage);
    setRestart(false);
    toast(`Ticks cleared for ${plural(n, 'person', 'people')}. Everyone shows as not sent.`);
  };
  const minutes = Math.max(1, Math.round((unsent.length * 6) / 60));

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
              {card ? ` The card's link goes at the end, or where you put ${'{card}'}.` : ''}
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
          <MessagePreview text={preview} lang={lang} card={card} />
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
        <Section
          title={unsent.length ? `${plural(rows.length - unsent.length, 'person', 'people')} sent, ${unsent.length} to go` : `All ${rows.length} sent`}
          aside={
            sentAt.size > 0 && (
              <button type="button" class="linkbtn" onClick={() => setRestart(true)}>
                <Icon name="refresh" size={16} /> Start again
              </button>
            )
          }
        >
          <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={rows.length - unsent.length} aria-label="Greetings sent">
            <span style={{ width: `${((rows.length - unsent.length) / rows.length) * 100}%` }} />
          </div>
          {unsent.length > 0 && (
            <div class="panel panel--pad sendall-start">
              <div class="grow stack" style={{ gap: '2px' }}>
                <strong>
                  {unsent.length === rows.length ? `Send to all ${rows.length}` : `Carry on: ${unsent.length} left`}
                </strong>
                <span class="small muted">One at a time, each with their own name. About {plural(minutes, 'minute', 'minutes')}.</span>
              </div>
              <button class="btn btn--wa btn--lg" type="button" onClick={() => setSending(true)}>
                <Icon name="chat" size={18} /> {unsent.length === rows.length ? 'Start sending' : 'Carry on'}
              </button>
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
                      {s ? `Sent by ${s.by}, ${fmtWhen(s.at)}` : p.sub}
                    </span>
                  </a>
                  {s ? (
                    <span class="row" style={{ gap: '4px', flexWrap: 'nowrap' }}>
                      <span class="sent">
                        <Icon name="check" size={18} /> Sent
                      </span>
                      <WaButton small ghost href={linkFor(p)} label="Again" onSent={() => markReminder(p.id, f.date, stage)} />
                    </span>
                  ) : (
                    <WaButton small href={linkFor(p)} label="Send" onSent={() => markReminder(p.id, f.date, stage)} />
                  )}
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {sending && (
        <SendAll f={f} audience={audience} rows={rows} stage={stage} textFor={textFor} linkFor={linkFor} lang={lang} card={card} onClose={() => setSending(false)} />
      )}
      <Sheet open={restart} title="Start again?" onClose={() => setRestart(false)}>
        <div class="stack">
          <p>
            This clears the {plural(sentAt.size, 'tick', 'ticks')} for {f.name}, {AUDIENCE_LABEL[audience].toLowerCase()}, so everyone shows as not sent and you can go through the list once more. Nothing is sent by itself.
          </p>
          <div class="row">
            <button class="btn btn--primary" type="button" onClick={startAgain}>
              Clear the ticks
            </button>
            <button class="btn btn--ghost" type="button" onClick={() => setRestart(false)}>
              Cancel
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

/** The message as it will look in WhatsApp: the card's picture on top when there is one. */
function MessagePreview({ text, lang, card }: { text: string; lang: Lang; card?: GreetingCard }) {
  const [broken, setBroken] = useState(false);
  if (!card || broken) {
    return (
      <p class="bubble" lang={lang}>
        {text}
      </p>
    );
  }
  return (
    <div class="bubble bubble--card">
      <img class="bubble__card" src={cardSquare(card)} alt="" onError={() => setBroken(true)} />
      <p lang={lang}>{text}</p>
    </div>
  );
}

/** How many to send before suggesting a short break: WhatsApp can limit numbers that send very fast. */
const BREAK_EVERY = 50;

/** "Send to all": one person at a time, with a big Send button that opens WhatsApp with their name filled in. */
function SendAll(props: {
  f: Festival;
  audience: Audience;
  rows: Person[];
  stage: `fest:${string}`;
  lang: Lang;
  textFor: (name?: string) => string;
  linkFor: (p: Person) => string;
  card?: GreetingCard;
  onClose: () => void;
}) {
  const { f, audience, rows, stage } = props;
  const d = db.value!;
  const [skipped, setSkipped] = useState<string[]>([]);
  const [last, setLast] = useState<{ r: ReminderSent; name: string } | null>(null);
  const [opening, setOpening] = useState(false);
  const [count, setCount] = useState(0);
  const [pause, setPause] = useState(false);
  const sent = new Set(d.reminders.filter((r) => r.stage === stage).map((r) => r.memberId));
  const left = rows.filter((p) => !sent.has(p.id));
  const queue = left.filter((p) => !skipped.includes(p.id));
  const p = queue[0];
  const done = rows.length - left.length;

  const onSend = () => {
    if (!p) return;
    setOpening(true);
    // WhatsApp opens straight away; the tick and the next person follow a moment later,
    // so a quick second tap can't go to the next person by mistake.
    setTimeout(() => {
      const r = markReminder(p.id, f.date, stage);
      setLast({ r, name: p.name });
      setOpening(false);
      const n = count + 1;
      setCount(n);
      if (n % BREAK_EVERY === 0 && queue.length > 1) setPause(true);
    }, 900);
  };
  const undo = () => {
    if (!last) return;
    unmarkReminder(last.r);
    toast(`${firstName(last.name)} shows as not sent again`);
    setLast(null);
  };

  return (
    <Sheet open title={`Send to all: ${AUDIENCE_LABEL[audience]}`} onClose={props.onClose}>
      <div class="stack sendall">
        <div>
          <p class="small muted" aria-live="polite">
            {done} of {rows.length} sent{skipped.length ? `, ${skipped.length} skipped` : ''}
          </p>
          <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={done} aria-label="Greetings sent">
            <span style={{ width: `${(done / rows.length) * 100}%` }} />
          </div>
        </div>

        {pause ? (
          <div class="panel panel--pad stack">
            <strong>{count} sent. Take a short break.</strong>
            <p class="small">WhatsApp can limit a number that sends a lot of messages very fast. A few minutes' pause keeps the gym's number safe.</p>
            <button class="btn btn--primary" type="button" onClick={() => setPause(false)}>
              Carry on
            </button>
          </div>
        ) : p ? (
          <div class="stack">
            <div class="row" style={{ flexWrap: 'nowrap' }}>
              {audience === 'leads' ? (
                <span class="avatar" aria-hidden="true">
                  <Icon name="chat" size={18} />
                </span>
              ) : (
                <Avatar member={p} />
              )}
              <div class="grow">
                <p class="sendall__name">{p.name}</p>
                <p class="small muted">{p.sub}</p>
              </div>
            </div>
            <details class="sendall__msg">
              <summary>See the message</summary>
              <MessagePreview text={props.textFor(p.name)} lang={props.lang} card={props.card} />
            </details>
            <WaButton big block busy={opening} href={props.linkFor(p)} label={opening ? 'Opening WhatsApp…' : `Send to ${firstName(p.name)}`} onSent={onSend} />
            <div class="row">
              <button
                class="btn btn--sm btn--ghost"
                type="button"
                disabled={opening}
                onClick={() => setSkipped([...skipped, p.id])}
              >
                Skip {firstName(p.name)}
              </button>
              {last && (
                <button class="btn btn--sm btn--ghost" type="button" disabled={opening} onClick={undo}>
                  Not sent to {firstName(last.name)}? Undo
                </button>
              )}
            </div>
            <p class="small muted">
              {props.card ? 'In WhatsApp, wait a moment for the card picture to show above the message, then press Send. ' : 'After you press Send in WhatsApp, '}
              Come back here: {queue[1] ? `${firstName(queue[1].name)} is next.` : 'that was the last one.'}
            </p>
          </div>
        ) : (
          <div class="panel panel--pad stack">
            <strong>{skipped.length ? `Everyone done except ${plural(skipped.length, 'skipped person', 'skipped people')}.` : `All ${rows.length} sent.`}</strong>
            {skipped.length > 0 ? (
              <button class="btn btn--primary" type="button" onClick={() => setSkipped([])}>
                Go through the skipped
              </button>
            ) : (
              <p class="small">The greetings for {f.name} are done. Thank you!</p>
            )}
            {last && (
              <button class="btn btn--sm btn--ghost" type="button" onClick={undo}>
                Not sent to {firstName(last.name)}? Undo
              </button>
            )}
          </div>
        )}

        <button class="btn btn--ghost" type="button" onClick={props.onClose}>
          {p ? 'Stop for now' : 'Close'}
        </button>
      </div>
    </Sheet>
  );
}
