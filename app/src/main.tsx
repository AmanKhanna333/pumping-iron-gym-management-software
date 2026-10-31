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
import { loadDb } from './data/store';

void loadDb();
render(<App />, document.getElementById('app')!);
