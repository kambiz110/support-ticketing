import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API is proxied in development so the browser talks to one origin (no CORS, cookies stay simple).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5080',
        changeOrigin: true,
      },
    },
  },
})
