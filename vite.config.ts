import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'web',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../dist/web', emptyOutDir: true },
  // in dev the API runs on :3000 (npm run dev starts both)
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
