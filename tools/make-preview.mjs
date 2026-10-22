/**
 * Makes two standalone files you can open by double-clicking, no server needed:
 *   preview/pumping-iron-gym-english.html
 *   preview/pumping-iron-gym-hindi.html
 *
 * Fonts, icons and photos are packed inside each file, and the language links point at each other.
 * Run `npm run preview:files` (it builds first).
 * These files are for looking at the design only — upload dist/ to the real host, not these.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
const out = join(root, 'preview');
const files = { en: 'pumping-iron-gym-english.html', hi: 'pumping-iron-gym-hindi.html' };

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

function standalone(html, lang) {
  const other = lang === 'en' ? 'hi' : 'en';
  const home = lang === 'en' ? '/' : '/hi/';
  return (
    html
      // Fonts: keep the small woff2 file, drop the older woff copy.
      .replace(/,url\(\/_astro\/[^)]+\.woff\)format\("woff"\)/g, '')
      .replace(/url\((\/_astro\/[^)]+\.woff2)\)/g, (_, p) => `url(${dataUri(p)})`)
      // Photos (src and srcset) and icons.
      .replace(/\/_astro\/[^"\s,)]+\.(?:avif|webp|png|jpe?g|svg)/g, (p) => dataUri(p))
      .replace(/href="(\/[\w.-]+\.(?:svg|png))"/g, (_, p) => `href="${dataUri(p)}"`)
      // Links between the two pages and within the page.
      .replace(new RegExp(`href="${home}#`, 'g'), 'href="#')
      .replace(new RegExp(`href="${home}"`, 'g'), 'href="#main"')
      .replace(new RegExp(`href="${other === 'en' ? '/' : '/hi/'}"`, 'g'), `href="${files[other]}"`)
      .replace(/<link rel="sitemap"[^>]*>/, '')
  );
}

mkdirSync(out, { recursive: true });
for (const [lang, name] of Object.entries(files)) {
  const src = join(dist, lang === 'en' ? 'index.html' : 'hi/index.html');
  if (!existsSync(src)) throw new Error('Run `npm run build` first.');
  writeFileSync(join(out, name), standalone(readFileSync(src, 'utf8'), lang));
  console.log('Wrote', join('preview', name));
}
