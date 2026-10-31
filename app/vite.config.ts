import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build`             → ../dist/app, served by CloudFront at /app/ next to the website.
// `vite build --mode demo` → demo/index.html, one self-contained file with sample data, for trying it out.
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    base: demo ? './' : '/app/',
    plugins: [preact(), ...(demo ? [viteSingleFile()] : [])],
    define: { __DEMO__: JSON.stringify(true) },
    build: {
      outDir: demo ? 'demo' : '../dist/app',
      emptyOutDir: true,
      target: 'es2020',
      assetsInlineLimit: demo ? 100_000_000 : 4096,
    },
  };
});
