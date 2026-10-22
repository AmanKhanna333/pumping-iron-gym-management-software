/**
 * Makes a preview folder you can open by double-clicking, no server needed:
 *   preview/index.html          English home page (start here)
 *   preview/plans.html, gym.html, training.html, coach.html, contact.html, faq.html
 *   preview/hi/index.html …     the same seven pages in Hindi
 *
 * Fonts, icons and photos are packed inside each file, and every link between pages points at
 * the matching file, so the menus, the quick menu and the language switch all work from disk.
 * Run `npm run preview:files` (it builds first).
 * These files are for looking at the design only — upload dist/ to the real host, not these.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
const out = join(root, 'preview');
const slugs = ['', 'plans', 'gym', 'training', 'coach', 'contact', 'faq'];

/* Every page: its address on the real site and its file in the preview folder. */
const pages = [];
for (const lang of ['en', 'hi']) {
  for (const slug of slugs) {
    const prefix = lang === 'en' ? '/' : '/hi/';
    pages.push({
      lang,
      path: prefix + (slug ? `${slug}/` : ''),
      src: join(dist, lang === 'en' ? '' : 'hi', slug, 'index.html'),
      file: (lang === 'en' ? '' : 'hi/') + (slug || 'index') + '.html',
    });
  }
}
const byPath = new Map(pages.map((p) => [p.path, p]));

const mime = {
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};
const cache = new Map();
const dataUri = (path) => {
  if (cache.has(path)) return cache.get(path);
  const full = join(dist, path);
  if (!existsSync(full)) return path;
  const uri = `data:${mime[extname(path).toLowerCase()] ?? 'application/octet-stream'};base64,${readFileSync(full).toString('base64')}`;
  cache.set(path, uri);
  return uri;
};

/** The file for a site address, written relative to the page that links to it. */
function localLink(from, target) {
  const [path, hash = ''] = target.split('#');
  const page = byPath.get(path);
  if (!page) return null;
  const up = from.lang === 'hi' ? '../' : '';
  const file = from.lang === 'hi' && page.lang === 'hi' ? page.file.slice(3) : up + page.file;
  return file + (hash ? `#${hash}` : '');
}

function standalone(html, page) {
  return (
    html
      // Fonts: keep the small woff2 file, drop the older woff copy.
      .replace(/,url\(\/_astro\/[^)]+\.woff\)format\("woff"\)/g, '')
      .replace(/url\((\/_astro\/[^)]+\.woff2)\)/g, (_, p) => `url(${dataUri(p)})`)
      // Photos (src and srcset) and icons.
      .replace(/\/_astro\/[^"\s,)]+\.(?:avif|webp|png|jpe?g|svg)/g, (p) => dataUri(p))
      .replace(/href="(\/[\w.-]+\.(?:svg|png))"/g, (_, p) => `href="${dataUri(p)}"`)
      // Links between pages, including the language switch and the remembered-language jump.
      .replace(/href="(\/[^"]*)"/g, (m, target) => {
        const local = localLink(page, target);
        return local ? `href="${local}"` : m;
      })
      .replace(/"altHi":"([^"]*)"/, (m, target) => {
        const local = target && localLink(page, target);
        return local ? `"altHi":"${local}"` : m;
      })
      .replace(/<link rel="sitemap"[^>]*>/, '')
      // Browsers won't load script files from disk, so put the site script inside the page.
      .replace(/<script type="module" src="(\/_astro\/[^"]+\.js)"><\/script>/g, (_, p) => {
        const code = readFileSync(join(dist, p), 'utf8').replace(/<\/script/gi, '<\\/script');
        return `<script type="module">${code}</script>`;
      })
  );
}

if (!existsSync(join(dist, 'index.html'))) throw new Error('Run `npm run build` first.');
rmSync(out, { recursive: true, force: true });
for (const page of pages) {
  const target = join(out, page.file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, standalone(readFileSync(page.src, 'utf8'), page));
}
console.log(`Wrote ${pages.length} pages to preview/ — open preview/index.html`);
