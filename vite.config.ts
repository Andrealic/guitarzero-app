import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { dataMirror } from './tools/dataMirror.ts';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// GuitarZero is tested in Chrome, so open it there when it is installed.
if (process.platform === 'darwin' && !process.env.BROWSER && existsSync('/Applications/Google Chrome.app')) {
  process.env.BROWSER = 'google chrome';
}

export default defineConfig({
  plugins: [react(), dataMirror()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Relative paths: the build also works from a subfolder or inside another app.
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // The browser ties saved progress and permissions to the port, so it must not change.
  server: { host: 'localhost', port: 5273, strictPort: true },
  test: {
    include: ['tests/**/*.test.ts'],
    // Tests run without the accounts of .env.local, as in CI: no Supabase client starts in Node.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '', VITE_GOOGLE_CLIENT_ID: '' },
  },
});
