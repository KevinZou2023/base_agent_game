import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

declare const process: { env: Record<string, string | undefined> }

const backendTarget = process.env.VITE_BACKEND_TARGET ?? 'http://localhost:8000'

// Frontend dev server proxies API + static image calls to the FastAPI backend
// (uvicorn app.main:app --port 8000), so the browser can use same-origin paths.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': backendTarget,
      '/static': backendTarget,
      '/health': backendTarget,
    },
  },
})
