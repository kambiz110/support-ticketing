import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

<<<<<<< HEAD
// The API is proxied in development so the browser talks to one origin (no CORS,
// cookies stay simple). Override the backend with VITE_API_TARGET in .env.local
// (e.g. VITE_API_TARGET=https://localhost:44399) without editing this file; the
// default matches the backend's http profile (see launchSettings.json).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_TARGET || 'http://127.0.0.1:5080'
  const port = Number(env.VITE_PORT) || 5173

  return {
    plugins: [react()],
    server: {
      port,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: !apiTarget.startsWith('https'),
        },
      },
=======
// The API is proxied in development so the browser talks to one origin (no CORS, cookies stay simple).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'https://localhost:44399', changeOrigin: true, secure: false } }
>>>>>>> 06aa3ee (run chanded)
    },
  }
})
