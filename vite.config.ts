import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Relative asset paths work on GitHub Pages project sites and on Vercel alike.
  base: './',
  plugins: [react(), tailwindcss()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
