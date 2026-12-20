import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // In development the API runs on port 4000 (npm run start:dev in /server).
    proxy: { '/api': 'http://localhost:4000' },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
})
