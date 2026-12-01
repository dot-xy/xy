import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

const xyRoot = resolve(import.meta.dirname, '..');

export default defineConfig({
  root: 'src',
  plugins: [preact()],
  resolve: {
    alias: {
      '@dotxy/xy': resolve(xyRoot, 'xy'),
    },
  },
  server: {
    fs: {
      allow: [xyRoot],
    },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
