/**
 * Makes ONE file that shows the whole site, for previewing inside apps that can't open a zip:
 *   preview/pumping-iron-gym-viewer.html
 *
 * All 14 pages are packed inside. A bar on top switches page, language (EN / हिंदी) and
 * device (Phone / Laptop). Links, the quick menu and the language switch inside the site work.
 * Fonts and images are stored once and shared by every page, so the file stays small.
 * Run `npm run preview:viewer` (it builds first).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
const out = join(root, 'preview');
const slugs = ['', 'plans', 'gym', 'training', 'coach', 'contact', 'faq'];
if (!existsSync(join(dist, 'index.html'))) throw new Error('Run `npm run build` first.');

const mime = {
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

/* Shared assets: each file is stored once and referred to by a token like __A3__. */
const assets = [];
const assetIndex = new Map();
const token = (path) => {
  const full = join(dist, path);
  if (!existsSync(full)) return path;
  if (!assetIndex.has(path)) {
    assetIndex.set(path, assets.length);
    assets.push(`data:${mime[extname(path).toLowerCase()] ?? 'application/octet-stream'};base64,${readFileSync(full).toString('base64')}`);
  }
  return `__A${assetIndex.get(path)}__`;
};

let js = '';

/* Runs inside each page: sends page links to the viewer instead of navigating. */
const bridge = `<script>(() => {
  const go = (path, hash) => parent.postMessage({ pig: 'go', path, hash }, '*');
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href.startsWith('/') && !href.startsWith('//')) {
      e.preventDefault();
      const [path, hash = ''] = href.split('#');
      go(path, hash);
    } else if (href.startsWith('#')) {
      if (e.defaultPrevented) return;
      e.preventDefault();
      const el = href.length > 1 && document.getElementById(href.slice(1));
      if (el) el.scrollIntoView();
    } else if (/^https?:/.test(href)) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
  });
  const hash = document.documentElement.dataset.pigHash;
  if (hash) addEventListener('load', () => setTimeout(() => document.getElementById(hash)?.scrollIntoView(), 60));
})();</script>`;

const pages = {};
for (const lang of ['en', 'hi']) {
  for (const slug of slugs) {
    const path = (lang === 'en' ? '/' : '/hi/') + (slug ? `${slug}/` : '');
    let html = readFileSync(join(dist, lang === 'en' ? '' : 'hi', slug, 'index.html'), 'utf8');
    html = html
      .replace(/,url\(\/_astro\/[^)]+\.woff\)format\("woff"\)/g, '')
      .replace(/url\((\/_astro\/[^)]+\.woff2)\)/g, (_, p) => `url(${token(p)})`)
      .replace(/\/_astro\/[^"\s,)]+\.(?:avif|webp|png|jpe?g|svg)/g, (p) => token(p))
      .replace(/href="(\/[\w.-]+\.(?:svg|png))"/g, (_, p) => `href="${token(p)}"`)
      .replace(/<link rel="sitemap"[^>]*>/, '')
      // The viewer has its own language switch, so don't jump languages on load.
      .replace(/"altHi":"[^"]*"/, '"altHi":""')
      .replace(/<script type="module" src="(\/_astro\/[^"]+\.js)"><\/script>/g, (_, p) => {
        js = readFileSync(join(dist, p), 'utf8');
        return '<script type="module">__JS__</script>';
      })
      .replace('</body>', `${bridge}</body>`);
    pages[path] = html;
  }
}

// Escape every "<" so page HTML can't end the <script> block early.
const safe = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

const viewer = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pumping Iron Gym preview</title>
<style>
  :root { color-scheme: dark; --bg: #0b0b0b; --bar: #151515; --line: #2a2a2a; --ink: #f4efe6; --muted: #a39d93; --gold: #f5b700; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: var(--bg); color: var(--ink); font: 14px/1.3 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; padding: 10px 12px; background: var(--bar); border-bottom: 1px solid var(--line); }
  .title { font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; font-size: 12px; color: var(--gold); margin-right: auto; white-space: nowrap; }
  .group { display: inline-flex; padding: 3px; border-radius: 10px; background: #0d0d0d; border: 1px solid var(--line); }
  .group button { appearance: none; border: 0; background: none; color: var(--muted); font: inherit; font-weight: 600; padding: 7px 12px; border-radius: 7px; cursor: pointer; min-height: 34px; }
  .group button[aria-pressed="true"] { background: var(--gold); color: #111; }
  .group button:focus-visible, select:focus-visible, .back:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
  select { appearance: none; font: inherit; font-weight: 600; color: var(--ink); background: #0d0d0d url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23a39d93'/%3E%3C/svg%3E") no-repeat right 10px center; border: 1px solid var(--line); border-radius: 10px; padding: 8px 30px 8px 12px; min-height: 40px; }
  .back { appearance: none; border: 1px solid var(--line); background: #0d0d0d; color: var(--ink); border-radius: 10px; min-width: 40px; min-height: 40px; font-size: 18px; cursor: pointer; }
  .back:disabled { opacity: 0.35; cursor: default; }
  .stage { position: relative; flex: 1; min-height: 0; overflow: hidden; display: flex; justify-content: center; align-items: flex-start; padding: 12px; }
  .frame { position: relative; flex: none; border: 1px solid var(--line); border-radius: 18px; overflow: hidden; background: #000; box-shadow: 0 20px 60px rgba(0,0,0,.6); }
  .frame iframe { display: block; border: 0; background: #0b0b0b; transform-origin: 0 0; }
  .note { padding: 6px 12px 8px; color: var(--muted); font-size: 12px; text-align: center; border-top: 1px solid var(--line); background: var(--bar); }
  @media (max-width: 520px) {
    .stage { padding: 0; }
    .frame { border-radius: 0; border: 0; box-shadow: none; }
    .title, .note { display: none; }
    .bar { gap: 6px; padding: 8px; justify-content: space-between; }
    .group button { padding: 6px 8px; }
    .back { min-width: 36px; }
    select { padding-right: 24px; background-position: right 8px center; }
  }
</style>
</head>
<body>
  <div class="bar">
    <span class="title">Pumping Iron Gym · preview</span>
    <button class="back" type="button" data-back aria-label="Back" disabled>←</button>
    <label><span hidden>Page</span><select data-page aria-label="Page"></select></label>
    <span class="group" role="group" aria-label="Language">
      <button type="button" data-lang="en">EN</button><button type="button" data-lang="hi" lang="hi">हिंदी</button>
    </span>
    <span class="group" role="group" aria-label="Device">
      <button type="button" data-device="phone">Phone</button><button type="button" data-device="laptop">Laptop</button>
    </span>
  </div>
  <div class="stage" data-stage><div class="frame" data-frame><iframe title="Pumping Iron Gym website" data-site></iframe></div></div>
  <p class="note">Preview of all 14 pages. Tap links and the menu inside the site to move around. WhatsApp, call and map buttons open outside.</p>
<script type="application/json" id="pig-assets">${safe(assets)}</script>
<script type="application/json" id="pig-js">${safe(js)}</script>
<script type="application/json" id="pig-pages">${safe(pages)}</script>
<script>
(() => {
  const read = (id) => JSON.parse(document.getElementById(id).textContent);
  const A = read('pig-assets');
  const JS = read('pig-js');
  const PAGES = read('pig-pages');
  const NAMES = { '': 'Home', plans: 'Plans', gym: 'The Gym', training: 'Training', coach: 'Coach', contact: 'Contact', faq: 'FAQ' };
  const NAMES_HI = { '': 'होम', plans: 'प्लान', gym: 'जिम', training: 'ट्रेनिंग', coach: 'कोच', contact: 'संपर्क', faq: 'सवाल-जवाब' };
  const iframe = document.querySelector('[data-site]');
  const frame = document.querySelector('[data-frame]');
  const stage = document.querySelector('[data-stage]');
  const select = document.querySelector('[data-page]');
  const back = document.querySelector('[data-back]');
  const state = { lang: 'en', slug: '', device: stage.clientWidth < 700 ? 'phone' : 'laptop' };
  const history = [];

  const pathOf = (lang, slug) => (lang === 'en' ? '/' : '/hi/') + (slug ? slug + '/' : '');
  const parse = (path) => {
    const m = path.match(/^\\/(hi\\/)?([a-z]*)\\/?$/);
    return m && PAGES[path] ? { lang: m[1] ? 'hi' : 'en', slug: m[2] } : null;
  };

  function fillSelect() {
    const names = state.lang === 'hi' ? NAMES_HI : NAMES;
    select.innerHTML = Object.keys(NAMES).map((s) => '<option value="' + s + '">' + names[s] + '</option>').join('');
    select.value = state.slug;
    select.lang = state.lang;
  }
  function syncControls() {
    document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
    document.querySelectorAll('[data-device]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.device === state.device)));
    fillSelect();
    back.disabled = history.length === 0;
  }
  function render(hash) {
    let html = PAGES[pathOf(state.lang, state.slug)];
    html = html.replace(/__A(\\d+)__/g, (_, i) => A[+i]).replace('__JS__', () => JS);
    if (hash) html = html.replace('<html ', '<html data-pig-hash="' + hash.replace(/[^\\w-]/g, '') + '" ');
    iframe.srcdoc = html;
    syncControls();
  }
  function layout() {
    const w = stage.clientWidth - (getComputedStyle(stage).paddingLeft === '0px' ? 0 : 24);
    const h = stage.clientHeight - (getComputedStyle(stage).paddingTop === '0px' ? 0 : 24);
    if (state.device === 'phone') {
      const pw = Math.min(390, w);
      frame.style.width = pw + 'px';
      frame.style.height = h + 'px';
      iframe.style.width = pw + 'px';
      iframe.style.height = h + 'px';
      iframe.style.transform = 'none';
    } else {
      const lw = Math.max(1280, w);
      const s = Math.min(1, w / lw);
      frame.style.width = Math.round(lw * s) + 'px';
      frame.style.height = h + 'px';
      iframe.style.width = lw + 'px';
      iframe.style.height = Math.round(h / s) + 'px';
      iframe.style.transform = s < 1 ? 'scale(' + s + ')' : 'none';
    }
  }
  function go(lang, slug, hash, push = true) {
    if (push) history.push({ lang: state.lang, slug: state.slug });
    state.lang = lang;
    state.slug = slug;
    render(hash);
  }

  select.addEventListener('change', () => go(state.lang, select.value));
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => b.dataset.lang !== state.lang && go(b.dataset.lang, state.slug)));
  document.querySelectorAll('[data-device]').forEach((b) => b.addEventListener('click', () => {
    state.device = b.dataset.device;
    syncControls();
    layout();
  }));
  back.addEventListener('click', () => {
    const prev = history.pop();
    if (prev) go(prev.lang, prev.slug, '', false);
  });
  addEventListener('message', (e) => {
    if (e.source !== iframe.contentWindow || !e.data || e.data.pig !== 'go') return;
    const target = parse(e.data.path);
    if (target) go(target.lang, target.slug, e.data.hash);
  });
  addEventListener('resize', layout);
  layout();
  render('');
})();
</script>
</body>
</html>
`;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'pumping-iron-gym-viewer.html'), viewer);
console.log(`Wrote preview/pumping-iron-gym-viewer.html (${(viewer.length / 1024 / 1024).toFixed(1)} MB, ${Object.keys(pages).length} pages)`);
