import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://pumpingirongym.com',
  build: {
    // Put the CSS inside each page so the first screen paints without waiting for a stylesheet.
    inlineStylesheets: 'always',
  },
  integrations: [
    sitemap({
      // Leave out the 404 page and the greeting card pages (they are for WhatsApp links, not for Google).
      filter: (page) => !page.includes('/404') && !page.includes('/g/'),
      i18n: {
        defaultLocale: 'en',
        locales: { en: 'en-IN', hi: 'hi-IN' },
      },
    }),
  ],
});
