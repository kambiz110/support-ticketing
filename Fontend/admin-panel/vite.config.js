/* global process */
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// The API is proxied in development so the browser talks to one origin (no CORS,
// cookies stay simple). The backend is served by IIS Express over TLS on
// https://localhost:44399, so that is the default target. Its certificate is
// self-signed, which is why `secure` below is false for https targets. When the
// backend listens somewhere else, set VITE_API_TARGET in .env.local instead of
// editing this file:
//   dotnet run (launchSettings https) -> https://localhost:7142
//   dotnet run (launchSettings http)  -> http://localhost:5173
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_TARGET || 'https://localhost:44399'
  const port = Number(env.VITE_PORT) || 5173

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
