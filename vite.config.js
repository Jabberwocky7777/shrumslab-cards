import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// One ES module file with everything bundled in (Lit and the styles): the cards never load
// anything from the network. ES2019 syntax, for the old WebView on Fire tablets.
export default defineConfig({
  define: { __CARD_VERSION__: JSON.stringify(version) },
  build: {
    target: 'es2019',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    minify: true,
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'shrumslab-cards.js',
    },
    rolldownOptions: {
      output: { codeSplitting: false, minify: true },
    },
  },
});
