import { signal } from '@preact/signals';

/** Pages live after the # (e.g. #/members), so the app works from one file and behind CloudFront. */
const read = () => location.hash.replace(/^#/, '') || '/';
export const path = signal(read());
let depth = 0;

/** The Members search box, kept so Back from a member card returns to the same search. */
export const memberSearch = signal('');
const scrolls = new Map<string, number>();
let popped = false;
let last = path.value;
addEventListener('popstate', () => {
  popped = true;
});
addEventListener('hashchange', () => {
  const was = last;
  scrolls.set(was.split('?')[0]!, window.scrollY);
  path.value = read();
  last = path.value;
  const base = last.split('?')[0]!;
  const back = popped;
  popped = false;
  if (!back && base === '/members') memberSearch.value = '';
  const y = back ? scrolls.get(base) : undefined;
  if (y) {
    // Wait for the page to draw, then put it back where it was.
    for (const ms of [0, 60, 200]) setTimeout(() => window.scrollTo(0, y), ms);
  } else window.scrollTo(0, 0);
});

export const href = (p: string) => `#${p}`;
export function go(p: string, replace = false) {
  if (replace) {
    history.replaceState(null, '', `#${p}`);
    path.value = p;
    window.scrollTo(0, 0);
  } else {
    depth++;
    location.hash = p;
  }
}
/** Back to the previous page in the app, or to `fallback` if the app was opened on this page. */
export function back(fallback: string) {
  if (depth > 0) {
    depth--;
    history.back();
  } else go(fallback, true);
}

/** match('/m/:id', '/m/42') → { id: '42' } */
export function match(pattern: string, p: string): Record<string, string> | null {
  const [pathOnly, query = ''] = p.split('?');
  const a = pattern.split('/');
  const b = pathOnly!.split('/');
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.startsWith(':')) params[a[i]!.slice(1)] = decodeURIComponent(b[i]!);
    else if (a[i] !== b[i]) return null;
  }
  for (const [k, v] of new URLSearchParams(query)) params[k] = v;
  return params;
}
