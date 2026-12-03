import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Ground rule: localhost only. Never use `--host` / 0.0.0.0 for this project.
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // The browser talks to one origin; Vite forwards /api to the Express server.
    // That keeps the session cookie same-site, so SameSite=Strict works.
    proxy: {
      '/api': { target: 'http://127.0.0.1:4000', changeOrigin: false },
    },
  },
  preview: { host: '127.0.0.1', port: 5173 },
});
