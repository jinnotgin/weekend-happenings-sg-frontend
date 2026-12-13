import { execFileSync } from 'node:child_process'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

function buildCommit() {
  const sha = process.env.CF_PAGES_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA || process.env.COMMIT_REF
  if (sha && /^[a-f0-9]{7,40}$/i.test(sha)) return sha
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  define: {
    'import.meta.env.BUILD_COMMIT': JSON.stringify(buildCommit()),
  },
  plugins: [
    vue(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    proxy: {
      '/__data': {
        target: 'https://data.nowinsg.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/__data/, ''),
      }
    }
  }
})
