import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves the site from https://<user>.github.io/<repo>/,
// so assets must be resolved relative to the repo name.
// https://vite.dev/config/
export default defineConfig({
  base: '/wanikani-dashboard/',
  plugins: [react()],
})
