/**
 * The only JavaScript on the site. Everything still works without it, except the
 * live "Open now" label and the enquiry form, which fall back to plain links.
 */

type Slot = { open: string; close: string; openLabel: string; closeLabel: string };
type SiteData = {
  lang: 'en' | 'hi';
  /** Address of this page in Hindi; empty where there is none (e.g. the 404 page). */
  altHi: string;
  phoneIntl: string;
  hours: { mondayToSaturday: Slot[]; sunday: Slot[] };
  t: Record<string, string>;
};

const LANG_KEY = 'pig-lang';

const fill = (template: string, vars: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));

function readData(): SiteData | null {
  const el = document.getElementById('site-data');
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as SiteData;
  } catch {
    return null;
  }
}

/* ---------- Remember the chosen language ---------- */

function rememberLanguage(data: SiteData) {
  document.querySelectorAll<HTMLAnchorElement>('[data-lang-switch]').forEach((a) => {
    a.addEventListener('click', () => {
      try {
        localStorage.setItem(LANG_KEY, a.dataset.langSwitch ?? '');
      } catch {
        /* storage blocked: fine */
      }
    });
  });

  // A visitor who chose Hindi before lands on the Hindi version of the page next time.
  if (data.lang === 'en' && data.altHi) {
    try {
      if (localStorage.getItem(LANG_KEY) === 'hi') location.replace(`${data.altHi}${location.hash}`);
    } catch {
      /* storage blocked: stay on English */
    }
  }
}

/* ---------- Quick menu (command bar) ---------- */

function initCommandMenu() {
  const root = document.querySelector<HTMLElement>('[data-cmd]');
  if (!root) return;
  const input = root.querySelector<HTMLInputElement>('[data-cmd-input]')!;
  const items = [...root.querySelectorAll<HTMLAnchorElement>('[data-cmd-item]')];
  const groups = [...root.querySelectorAll<HTMLElement>('[data-cmd-group]')];
  const empty = root.querySelector<HTMLElement>('[data-cmd-empty]')!;
  const status = root.querySelector<HTMLElement>('[data-cmd-status]')!;
  const text = JSON.parse(root.dataset.text ?? '{}') as { results: string; result: string; status: string };
  let visible: HTMLAnchorElement[] = [];
  let sel = 0;
  let lastFocus: HTMLElement | null = null;
  const panel = root.querySelector<HTMLElement>('.cmd__panel')!;
  // On touch screens, opening the menu shouldn't throw up the keyboard over the list: people mostly tap a page.
  const touch = () => window.matchMedia('(pointer: coarse)').matches;

  // Show the right shortcut on Macs.
  if (/Mac|iPhone|iPad/.test(navigator.userAgent)) {
    document.querySelectorAll('[data-shortcut]').forEach((k) => (k.textContent = '⌘ K'));
  }

  const setActive = (i: number) => {
    sel = Math.max(0, Math.min(i, visible.length - 1));
    items.forEach((it) => it.setAttribute('aria-selected', 'false'));
    const current = visible[sel];
    if (current) {
      current.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  const filter = () => {
    const q = input.value.trim().toLowerCase();
    // Every word typed must appear somewhere in the item's keywords ("fees kitni", "sunday time").
    const words = q.split(/\s+/).filter(Boolean);
    items.forEach((it) => {
      const kw = it.dataset.kw ?? '';
      const match = words.every((w) => kw.includes(w));
      it.hidden = 'answer' in it.dataset ? !(q && match) : !match;
    });
    groups.forEach((g) => (g.hidden = !g.querySelector('[data-cmd-item]:not([hidden])')));
    // Answers come first in the page order, so the list reads answers → pages → actions.
    visible = items.filter((it) => !it.hidden);
    empty.hidden = visible.length > 0;
    status.textContent = q
      ? visible.length === 1
        ? text.result
        : text.results.replace('{n}', String(visible.length))
      : text.status;
    if (!q && touch()) {
      // Nothing typed on a phone: no pre-selected row, since there's no Enter key to act on it.
      items.forEach((it) => it.setAttribute('aria-selected', 'false'));
      input.removeAttribute('aria-activedescendant');
      sel = 0;
    } else {
      setActive(0);
    }
  };

  const open = () => {
    if (!root.hidden) return;
    lastFocus = document.activeElement as HTMLElement | null;
    root.hidden = false;
    document.documentElement.classList.add('is-cmd-open');
    input.value = '';
    filter();
    requestAnimationFrame(() => (touch() ? panel : input).focus({ preventScroll: true }));
  };
  const close = () => {
    if (root.hidden) return;
    root.hidden = true;
    document.documentElement.classList.remove('is-cmd-open');
    lastFocus?.focus?.({ preventScroll: true });
  };

  document.querySelectorAll<HTMLElement>('[data-cmd-open]').forEach((el) =>
    el.addEventListener('click', (e) => {
      e.preventDefault();
      open();
    }),
  );
  root.querySelectorAll('[data-cmd-close]').forEach((el) => el.addEventListener('click', close));
  input.addEventListener('input', filter);
  items.forEach((it) => {
    it.addEventListener('mousemove', () => {
      const i = visible.indexOf(it);
      if (i !== sel) setActive(i);
    });
    // Close as the link is followed (matters for links within the same page and new tabs).
    it.addEventListener('click', () => window.setTimeout(close, 0));
  });

  document.addEventListener('keydown', (e) => {
    const key = e.key;
    if ((e.ctrlKey || e.metaKey) && key.toLowerCase() === 'k') {
      e.preventDefault();
      if (root.hidden) open();
      else close();
      return;
    }
    if (root.hidden) {
      const typing = /input|textarea|select/i.test((document.activeElement as HTMLElement)?.tagName ?? '');
      if (key === '/' && !typing) {
        e.preventDefault();
        open();
      }
      return;
    }
    if (key === 'Escape') {
      e.preventDefault();
      close();
    } else if (key === 'ArrowDown') {
      e.preventDefault();
      setActive(sel + 1 >= visible.length ? 0 : sel + 1);
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      setActive(sel - 1 < 0 ? visible.length - 1 : sel - 1);
    } else if (key === 'Enter' && document.activeElement === input) {
      e.preventDefault();
      visible[sel]?.click();
    } else if (key === 'Tab') {
      // Keep keyboard focus inside the menu while it's open.
      const focusables = [...root.querySelectorAll<HTMLElement>('button, input, a[href]:not([hidden])')].filter(
        (el) => el.offsetParent !== null,
      );
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  });

  // Back/forward cache: make sure a restored page never shows the menu still open.
  window.addEventListener('pageshow', () => close());
}

/* ---------- Open now / closed now (India time) ---------- */

const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

function nowInIndia() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { isSunday: get('weekday') === 'Sun', isSaturday: get('weekday') === 'Sat', minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

function initOpenStatus(data: SiteData) {
  const targets = document.querySelectorAll<HTMLElement>('[data-open-status]');
  if (!targets.length) return;

  const update = () => {
    const now = nowInIndia();
    const today = now.isSunday ? data.hours.sunday : data.hours.mondayToSaturday;
    const tomorrow = now.isSaturday ? data.hours.sunday : data.hours.mondayToSaturday;

    let state: 'open' | 'closed' = 'closed';
    let text = '';
    const current = today.find((s) => now.minutes >= toMinutes(s.open) && now.minutes < toMinutes(s.close));
    if (current) {
      state = 'open';
      text = fill(data.t.openNow, { time: current.closeLabel });
    } else {
      const later = today.find((s) => toMinutes(s.open) > now.minutes);
      text = later
        ? fill(data.t.closedOpensToday, { time: later.openLabel })
        : fill(data.t.closedOpensTomorrow, { time: tomorrow[0]?.openLabel ?? '' });
    }

    targets.forEach((el) => {
      el.dataset.state = state;
      el.hidden = false;
      const label = el.querySelector('[data-open-status-text]');
      if (label) label.textContent = text;
    });
  };

  update();
  window.setInterval(update, 60_000);
}

/* ---------- Offer banner: hide after its end date ---------- */

function initOffer() {
  const banner = document.querySelector<HTMLElement>('[data-offer-end]');
  if (!banner) return;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()); // YYYY-MM-DD
  const { offerStart, offerEnd } = banner.dataset;
  if ((offerEnd && today > offerEnd) || (offerStart && today < offerStart)) banner.remove();
}

/* ---------- Enquiry form → WhatsApp ---------- */

function initEnquiryForm(data: SiteData) {
  const form = document.querySelector<HTMLFormElement>('[data-enquiry-form]');
  if (!form) return;
  const errorBox = form.querySelector<HTMLElement>('[data-form-error]');

  const showError = (message: string, field: HTMLInputElement) => {
    if (errorBox) {
      errorBox.textContent = message;
      errorBox.hidden = false;
    }
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = form.elements.namedItem('name') as HTMLInputElement;
    const phone = form.elements.namedItem('phone') as HTMLInputElement;
    const goal = form.elements.namedItem('goal') as HTMLSelectElement;
    const time = form.elements.namedItem('time') as HTMLSelectElement;

    [name, phone].forEach((f) => f.removeAttribute('aria-invalid'));
    if (errorBox) errorBox.hidden = true;

    const cleanName = name.value.trim();
    // Accept "98xxxxxxxx", "+91 98xxx xxxxx", "098xxxxxxxx" and keep the last 10 digits.
    const digits = phone.value.replace(/\D/g, '');
    const mobile = digits.length >= 10 ? digits.slice(-10) : '';

    if (!cleanName) return showError(data.t.errName, name);
    if (!/^[6-9]\d{9}$/.test(mobile)) return showError(data.t.errPhone, phone);

    const text = fill(data.t.form, {
      name: cleanName,
      goal: goal.value,
      time: time.value,
      phone: mobile,
    });
    window.open(`https://wa.me/${data.phoneIntl}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  });
}

/* ---------- Floating WhatsApp button ---------- */

function initFloatingButton() {
  const button = document.querySelector<HTMLElement>('[data-float-wa]');
  const blockers = document.querySelectorAll<HTMLElement>('[data-hides-float]');
  if (!button || !blockers.length || !('IntersectionObserver' in window)) return;
  // Set the starting state straight away, without the fade, so it doesn't flash on load.
  const onScreen = [...blockers].some((b) => {
    const r = b.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  });
  if (onScreen) {
    button.style.transition = 'none';
    button.classList.add('is-hidden');
    button.setAttribute('tabindex', '-1');
    requestAnimationFrame(() => requestAnimationFrame(() => button.style.removeProperty('transition')));
  }

  const visible = new Set<Element>();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
    const hide = visible.size > 0;
    button.classList.toggle('is-hidden', hide);
    if (hide) button.setAttribute('tabindex', '-1');
    else button.removeAttribute('tabindex');
  });
  blockers.forEach((b) => observer.observe(b));
}

/* ---------- Magnetic buttons ---------- */

function initMagnetic() {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fine || calm) return;
  const max = 10;
  const clamp = (n: number) => Math.max(-max, Math.min(max, n));
  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${clamp((e.clientX - (r.left + r.width / 2)) * 0.3)}px`);
      el.style.setProperty('--my', `${clamp((e.clientY - (r.top + r.height / 2)) * 0.45)}px`);
    });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--mx', '0px');
      el.style.setProperty('--my', '0px');
    });
  });
}

/* ---------- Install the site as an app ---------- */

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
let installOffer: InstallPrompt | null = null;

function initInstall() {
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const links = () => document.querySelectorAll<HTMLElement>('[data-install]');
  // Already opened from the home screen: nothing to install.
  if (standalone) links().forEach((el) => (el.hidden = true));
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installOffer = e as InstallPrompt;
  });
  window.addEventListener('appinstalled', () => links().forEach((el) => (el.hidden = true)));

  const dialog = document.getElementById('install-dialog') as HTMLDialogElement | null;
  const ua = navigator.userAgent;
  const platform = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'other';
  dialog?.querySelectorAll<HTMLElement>('[data-platform]').forEach((el) => (el.hidden = el.dataset.platform !== platform));

  const open = async () => {
    if (installOffer) {
      const offer = installOffer;
      installOffer = null;
      await offer.prompt();
      return;
    }
    dialog?.showModal();
  };
  document.addEventListener('click', (e) => {
    const link = (e.target as Element | null)?.closest?.('[data-install]');
    if (!link) return;
    e.preventDefault();
    void open();
  });
  if (location.hash === '#install') {
    history.replaceState(null, '', location.pathname + location.search);
    void open();
  }
}

/* Lets the site open without internet and makes it installable. */
function initOffline() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined));
}

export function initSite() {
  initInstall();
  initOffline();
  const data = readData();
  if (!data) return;
  rememberLanguage(data);
  initCommandMenu();
  initOpenStatus(data);
  initOffer();
  initEnquiryForm(data);
  initFloatingButton();
  initMagnetic();
}
