/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  // Large data files (CEFR table) ship as one JSON.parse string: smaller and faster than a JS object literal.
  json: { stringify: true },
  test: { environment: 'jsdom', setupFiles: ['./tests/setup.ts'] },
});
