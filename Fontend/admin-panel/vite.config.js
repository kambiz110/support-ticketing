/* global process */
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// The API is proxied in development so the browser talks to one origin (no CORS,
// cookies stay simple). The backend runs on http://localhost:5173, so that is the
// default target here. When it listens somewhere else, set VITE_API_TARGET in
// .env.local instead of editing this file:
//   launchSettings https profile -> https://localhost:7142
//   IIS Express                  -> https://localhost:44399
// The dev server itself uses 3000 (see README) so it never collides with the API.
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_TARGET || 'http://127.0.0.1:5173'
  const port = Number(env.VITE_PORT) || 3000

  if (command === 'serve') {
    console.log(`[vite] /api is proxied to ${apiTarget} (override with VITE_API_TARGET)`)
  }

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
    },
  }
})
