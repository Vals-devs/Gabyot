import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => ({
  // Root '/' on Vercel & local dev; '/Gabyot/' only when building inside GitHub Pages Actions
  base: process.env.GITHUB_ACTIONS === 'true' ? '/Gabyot/' : '/',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    target: 'es2020',
  },
}));
