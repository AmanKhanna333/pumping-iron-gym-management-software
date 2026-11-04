import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build`             → ../dist/app, the real app on AWS, served by CloudFront at /app/ next to the website.
// `vite build --mode demo` → demo/index.html, one self-contained file with sample data, for trying it out.
// `vite` (dev server)      → the demo, so local work never touches the gym's real data.
/** Tags that let phones install the app (Android: manifest; iPhone: the apple-* tags and icon). */
const installable: Plugin = {
  name: 'installable',
  transformIndexHtml: () => [
    { tag: 'link', attrs: { rel: 'manifest', href: '/app/manifest.json' }, injectTo: 'head' },
    { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/app/apple-touch-icon.png' }, injectTo: 'head' },
    { tag: 'link', attrs: { rel: 'icon', href: '/app/icon-192.png', type: 'image/png' }, injectTo: 'head' },
    { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: 'PI Desk' }, injectTo: 'head' },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' }, injectTo: 'head' },
  ],
};

export default defineConfig(({ mode, command }) => {
  const demo = mode === 'demo' || (command === 'serve' && !process.env.VITE_API_URL);
  return {
    base: mode === 'demo' ? './' : '/app/',
    // The real app ships its manifest, icons and offline helper (public/); the one-file demo doesn't.
    publicDir: mode === 'demo' ? false : 'public',
    plugins: [preact(), ...(mode === 'demo' ? [viteSingleFile()] : [installable])],
    // `global` is for the Cognito sign-in library, which was written for Node first.
    define: { __DEMO__: JSON.stringify(demo), global: 'globalThis' },
    build: {
      outDir: mode === 'demo' ? 'demo' : process.env.APP_OUT_DIR || '../dist/app',
      emptyOutDir: true,
      target: 'es2020',
      assetsInlineLimit: mode === 'demo' ? 100_000_000 : 4096,
    },
  };
});
