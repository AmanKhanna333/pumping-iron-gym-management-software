import { render } from 'preact';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/mukta/latin-400.css';
import '@fontsource/mukta/latin-500.css';
import '@fontsource/mukta/latin-600.css';
import '@fontsource/mukta/devanagari-400.css';
import '@fontsource/mukta/devanagari-600.css';
import './styles.css';
import { App } from './app';
import { DEMO, loadDb } from './data/store';

if (DEMO) void loadDb();
else void import('./data/cloud').then((c) => c.startCloud());
render(<App />, document.getElementById('app')!);
