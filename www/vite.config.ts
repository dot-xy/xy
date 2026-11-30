import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { xyPrerender } from './build/xyPrerender';

const projectRoot = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: 'src',
  plugins: [preact(), xyPrerender(projectRoot)],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
