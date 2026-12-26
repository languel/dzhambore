import { defineConfig } from 'vite';

// the notice that must travel with every build (LICENSE)
const banner = '/*! dzhambore (c) 2026 languel · built on "instruments" (c) 2026 Stephen Wu, https://github.com/wustep/instruments · includes abcjs (c) Paul Rosen and Gregory Dyke · MIT, see engine/LICENSE and engine/licenses */';

export default defineConfig({
  base: process.env.PAGES_BASE || '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rolldownOptions: { output: { postBanner: banner } } },
});
