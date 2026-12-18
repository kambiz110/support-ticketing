/* global process */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// ============================================================
// تنظیمات دستی — یکی از هر بخش را فعال (comment-free) نگه دارید
// ============================================================

// --- هدف API ---
// گزینه ۱: توسعه لوکال (پروکسی Vite به IIS Express)
// const apiTarget = 'https://localhost:44399'

// گزینه ۲: سرور اینترانت تولید (آدرس مستقیم بک‌اند)
//const apiTarget = 'http://10.52.85.230:8080'
const apiTarget = 'https://localhost:44399'
// --- پورت سرور توسعه (فقط در حالت dev اثر دارد) ---
// گزینه ۱: پورت پیش‌فرض Vite
// const devPort = 5173

// گزینه ۲: پورت دلخواه توسعه
const devPort = 5173

export default defineConfig(({ command, mode }) => {
  const isDev = command === 'serve'

  return {
    plugins: [react()],
    server: {
      port: devPort,
      // فقط در حالت dev پروکسی فعال می‌شود؛ در build پراکسی وجود ندارد
      // و فرانت‌اند مستقیماً به apiTarget درخواست می‌فرستد
      proxy: isDev
        ? {
            '/api': {
              target: apiTarget,
              changeOrigin: true,
              secure: !apiTarget.startsWith('http'),
            },
          }
        : undefined,
    },
  }
})
