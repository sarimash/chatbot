import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:1234',
        rewrite: (path) => path.replace(/^\/api/, '/v1'),
      },
      '/tools': 'http://127.0.0.1:3000',
    },
  },
  test: {
    // api/ has its own package and tests; run those from api/
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
  },
})
