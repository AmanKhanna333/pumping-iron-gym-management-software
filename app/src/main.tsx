import { render } from 'preact';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/mukta/latin-400.css';
import '@fontsource/mukta/latin-500.css';
import '@fontsource/mukta/latin-600.css';
import '@fontsource/mukta/devanagari-400.css';
import '@fontsource/mukta/devanagari-600.css';
import './styles.css';
import './lib/install';
import { App } from './app';
import { DEMO, loadDb } from './data/store';
import { initTheme } from './lib/theme';

initTheme();

if (DEMO) void loadDb();
else void import('./data/cloud').then((c) => c.startCloud());

// Lets the app open without internet and be installed on the home screen. Not in the one-file demo.
if (!DEMO && 'serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:') {
  addEventListener('load', () => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => undefined));
}
render(<App />, document.getElementById('app')!);
if (!DEMO) void import('./lib/updates').then((u) => u.startUpdates());
