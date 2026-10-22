/**
 * The only JavaScript on the site. Everything still works without it, except the
 * live "Open now" label and the enquiry form, which fall back to plain links.
 */

type Slot = { open: string; close: string; openLabel: string; closeLabel: string };
type SiteData = {
  lang: 'en' | 'hi';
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

  // A visitor who chose Hindi before lands on the Hindi page next time.
  if (data.lang === 'en' && location.pathname === '/') {
    try {
      if (localStorage.getItem(LANG_KEY) === 'hi') location.replace(`/hi/${location.hash}`);
    } catch {
      /* storage blocked: stay on English */
    }
  }
}

/* ---------- Mobile menu ---------- */

function initMenu(data: SiteData) {
  const button = document.querySelector<HTMLButtonElement>('[data-menu-button]');
  const menu = document.querySelector<HTMLElement>('[data-menu]');
  if (!button || !menu) return;

  const setOpen = (open: boolean) => {
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? data.t.menuClose : data.t.menuOpen);
    menu.hidden = !open;
  };

  button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
  menu.querySelectorAll('[data-menu-link]').forEach((link) => link.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      button.focus();
    }
  });
  window.matchMedia('(min-width: 1080px)').addEventListener('change', (e) => e.matches && setOpen(false));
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

export function initSite() {
  const data = readData();
  if (!data) return;
  rememberLanguage(data);
  initMenu(data);
  initOpenStatus(data);
  initOffer();
  initEnquiryForm(data);
  initFloatingButton();
  initMagnetic();
}
