// Puts the landing page (site/) at the root of dist/, next to the app built in dist/app/.
// https://guitarzero.app/ is the landing page, https://guitarzero.app/app/ the app.
import { copyFileSync, cpSync } from 'node:fs';

cpSync('site', 'dist', { recursive: true });
copyFileSync('node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2', 'dist/nunito.woff2');
copyFileSync('public/og.png', 'dist/og.png');
console.log('Landing page copied to dist/');
