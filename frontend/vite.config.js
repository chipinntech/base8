import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    watch: {
      ignored: ['**/backend/**', '**/scratch*'],
    },
    proxy: {
      '/api': 'http://localhost:3001',
      '/go': 'http://localhost:3001',
    },
  },
});
