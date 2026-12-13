import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700, // Three.js is lazy-loaded
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        privacy: resolve(import.meta.dirname, 'privacy-policy/index.html'),
        terms: resolve(import.meta.dirname, 'terms-and-conditions/index.html'),
        notFound: resolve(import.meta.dirname, '404.html'),
      },
    },
  },
});
