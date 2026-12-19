import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon';
import { back } from '../router';
import { initials } from '../lib/format';
import { STATUS_LABEL, type MemberStatus } from '../data/derive';
import type { Member } from '../data/types';

/* ---------- Page frame: top bar + content ---------- */

/** Something the shell shows at the right end of every page's top bar (the notifications bell). */
export const topbarEnd = signal<ComponentChildren>(null);

export function Page(props: {
  title: string;
  sub?: string;
  backTo?: string;
  actions?: ComponentChildren;
  children: ComponentChildren;
}) {
  useEffect(() => {
    document.title = `${props.title} · GymDesk`;
  }, [props.title]);
  return (
    <>
      <header class="topbar">
        {props.backTo && (
          <button class="icon-btn" type="button" onClick={() => back(props.backTo!)} aria-label="Back">
            <Icon name="back" />
          </button>
        )}
        <h1 class="topbar__title">
          {props.title}
          {props.sub && <span class="topbar__sub">{props.sub}</span>}
        </h1>
        {(props.actions || topbarEnd.value) && (
          <div class="topbar__actions">
            {props.actions}
            {topbarEnd.value}
          </div>
        )}
      </header>
      <main class="main" id="main">
        {props.children}
      </main>
    </>
  );
}

/** "Step 1 of 2" strip for flows that span two screens. */
export function Steps({ current, labels }: { current: number; labels: string[] }) {
  return (
    <ol class="steps" aria-label={`Step ${current} of ${labels.length}`}>
      {labels.map((l, i) => (
        <li class={i + 1 === current ? 'steps__item steps__item--now' : i + 1 < current ? 'steps__item steps__item--done' : 'steps__item'} aria-current={i + 1 === current ? 'step' : undefined}>
          <span class="steps__num" aria-hidden="true">
            {i + 1 < current ? '✓' : i + 1}
          </span>
          {l}
        </li>
      ))}
    </ol>
  );
}

export function Section(props: { title?: string; aside?: ComponentChildren; children: ComponentChildren; id?: string }) {
  return (
    <section class="section" id={props.id} aria-label={props.title}>
      {(props.title || props.aside) && (
        <div class="section__head">
          {props.title && <h2 class="section__title">{props.title}</h2>}
          {props.aside}
        </div>
      )}
      {props.children}
    </section>
  );
}

/* ---------- Form fields ---------- */

let fieldSeq = 0;
export function Field(props: {
  label: string;
  hint?: string;
  error?: string;
  children: (id: string, describedBy?: string) => ComponentChildren;
}) {
  const id = useRef(`f${++fieldSeq}`).current;
  const hintId = props.hint ? `${id}-hint` : undefined;
  const errId = props.error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div class="field">
      <label class="field__label" for={id}>
        {props.label}
      </label>
      {props.children(id, describedBy)}
      {props.hint && (
        <p class="field__hint" id={hintId}>
          {props.hint}
        </p>
      )}
      {props.error && (
        <p class="field__error" id={errId}>
          {props.error}
        </p>
      )}
    </div>
  );
}

/** Single choice shown as chips (radio group). */
export function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
}) {
  return (
    <div class="field" role="radiogroup" aria-label={props.label}>
      {!props.hideLabel && <span class="field__label">{props.label}</span>}
      <div class="chips chips--wrap">
        {props.options.map((o) => (
          <button
            type="button"
            class="chip"
            role="radio"
            aria-checked={props.value === o.value}
            onClick={() => props.onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Check(props: { label: ComponentChildren; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label class="check">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange((e.target as HTMLInputElement).checked)} />
      <span>
        {props.label}
        {props.hint && <span class="field__hint" style={{ display: 'block' }}>{props.hint}</span>}
      </span>
    </label>
  );
}

export const inputValue = (e: Event) => (e.currentTarget as HTMLInputElement).value;

/* ---------- Status and people ---------- */

export function StatusPill({ status }: { status: MemberStatus }) {
  return <span class={`pill pill--${status}`}>{STATUS_LABEL[status]}</span>;
}

export function Avatar({ member, size }: { member: Pick<Member, 'name' | 'photo'>; size?: 'lg' | 'xl' }) {
  return (
    <span class={`avatar${size ? ` avatar--${size}` : ''}`} aria-hidden="true">
      {member.photo ? <img src={member.photo} alt="" loading="lazy" decoding="async" /> : initials(member.name)}
    </span>
  );
}

/** The member's photo with their member number in small digits above it. */
export function AvatarNo({ member, no }: { member: Pick<Member, 'name' | 'photo'>; no: number | string }) {
  return (
    <span class="avatar-no">
      <span class="avatar-no__n num" aria-hidden="true">
        {no}
      </span>
      <Avatar member={member} />
    </span>
  );
}

export function Empty(props: { children: ComponentChildren }) {
  return <div class="empty">{props.children}</div>;
}

export function Tile(props: { label: string; value: ComponentChildren; foot?: ComponentChildren; href?: string; alert?: boolean; money?: boolean }) {
  const body = (
    <>
      <span class="tile__label">{props.label}</span>
      <span class={`tile__value${props.money ? ' tile__value--money' : ''}`}>{props.value}</span>
      {props.foot && <span class="tile__foot">{props.foot}</span>}
    </>
  );
  const cls = `tile${props.alert ? ' tile--alert' : ''}`;
  return props.href ? (
    <a class={cls} href={props.href}>
      {body}
    </a>
  ) : (
    <div class={cls}>{body}</div>
  );
}

/* ---------- Sheet: bottom sheet on phones, dialog on bigger screens ---------- */

export function Sheet(props: { open: boolean; title: string; onClose: () => void; children: ComponentChildren }) {
  const panel = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!props.open) return;
    lastFocus.current = document.activeElement as HTMLElement;
    const first = panel.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.sheet__close)');
    (first ?? panel.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onClose();
      if (e.key === 'Tab' && panel.current) {
        const f = [...panel.current.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea')].filter((x) => !x.hasAttribute('disabled'));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1]!.focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0]!.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
      lastFocus.current?.focus?.();
    };
  }, [props.open]);
  if (!props.open) return null;
  return (
    <div class="sheet">
      <div class="sheet__backdrop" onClick={props.onClose} />
      <div class="sheet__panel" role="dialog" aria-modal="true" aria-label={props.title} ref={panel} tabIndex={-1}>
        <div class="row">
          <h2 class="sheet__title grow">{props.title}</h2>
          <button class="icon-btn sheet__close" type="button" onClick={props.onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        {props.children}
      </div>
    </div>
  );
}

/* ---------- Toast ---------- */

type ToastMsg = { text: string; action?: { label: string; run: () => void } };
export const toastMsg = signal<ToastMsg | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string, action?: ToastMsg['action']) {
  toastMsg.value = { text, action };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastMsg.value = null), action ? 6000 : 3500);
}
export function Toast() {
  const t = toastMsg.value;
  if (!t) return null;
  return (
    <div class="toast" role="status" aria-live="polite">
      <span>{t.text}</span>
      {t.action && (
        <button
          type="button"
          onClick={() => {
            t.action!.run();
            toastMsg.value = null;
          }}
        >
          {t.action.label}
        </button>
      )}
    </div>
  );
}

/** A link that opens WhatsApp in a new tab with the message ready. */
export function WaButton(props: { href: string; label?: string; small?: boolean; onSent?: () => void; block?: boolean; ghost?: boolean; big?: boolean; busy?: boolean }) {
  return (
    <a
      class={`btn ${props.ghost ? 'btn--ghost' : 'btn--wa'}${props.small ? ' btn--sm' : ''}${props.big ? ' btn--lg' : ''}${props.block ? ' btn--block' : ''}${props.busy ? ' is-busy' : ''}`}
      aria-disabled={props.busy ? 'true' : undefined}
      href={props.href}
      target="_blank"
      rel="noopener"
      onClick={(e) => {
        // A second tap while WhatsApp is opening would send to the next person by mistake.
        if (props.busy) return e.preventDefault();
        props.onSent?.();
      }}
    >
      <Icon name="chat" size={18} />
      <span>{props.label ?? 'WhatsApp'}</span>
    </a>
  );
}
