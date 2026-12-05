import { signal } from '@preact/signals';

export type Theme = 'dark' | 'light';
const KEY = 'pi-theme';

function read(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export const theme = signal<Theme>(read());

function apply(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f6f2ea' : '#0b0b0b');
}

export function initTheme() {
  apply(theme.value);
}

export function toggleTheme() {
  const t: Theme = theme.value === 'dark' ? 'light' : 'dark';
  theme.value = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
  apply(t);
}
