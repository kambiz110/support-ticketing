/* global process */
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// The API is proxied in development so the browser talks to one origin (no CORS,
// cookies stay simple). The default follows the backend command in README.md
// (`dotnet run --urls http://127.0.0.1:5080`). When the backend listens on another
// port, set VITE_API_TARGET in .env.local instead of editing this file:
//   launchSettings https profile -> https://localhost:7142
//   IIS Express                  -> https://localhost:44399
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_TARGET || 'http://127.0.0.1:5080'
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
