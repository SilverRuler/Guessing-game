import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 4500,
    host: true,
    proxy: {
      '/api': 'http://127.0.0.1:4501',
      '/ws': {
        target: 'ws://127.0.0.1:4501',
        ws: true,
      },
    },
  },
});
