import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build`             → ../dist/app, the real app on AWS, served by CloudFront at /app/ next to the website.
// `vite build --mode demo` → demo/index.html, one self-contained file with sample data, for trying it out.
// `vite` (dev server)      → the demo, so local work never touches the gym's real data.
export default defineConfig(({ mode, command }) => {
  const demo = mode === 'demo' || (command === 'serve' && !process.env.VITE_API_URL);
  return {
    base: mode === 'demo' ? './' : '/app/',
    plugins: [preact(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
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
