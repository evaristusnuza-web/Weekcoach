/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// WeekCoach is a Vite + React + TypeScript + Tailwind app.
// `npm run dev`    -> start the app on your computer
// `npm run build` -> check the types and create the files for the internet
// `npm test`      -> run the automatic tests for the planner
export default defineConfig({
  // Relative paths, so the built site works at the root of a domain and inside a folder
  // (for example GitHub Pages at https://you.github.io/weekcoach/).
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    host: true, // listen on all interfaces so a phone on the same wifi can open it
    port: 5173,
    allowedHosts: true, // allow the preview address used by the coding environment
  },
  preview: {
    host: true,
    allowedHosts: true,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
  },
});
