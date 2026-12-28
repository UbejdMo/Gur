/**
 * The last step of the web build, after Expo has written dist/ (package.json's "build"):
 *
 * - The game's page says what it may load, and from where (a Content-Security-Policy). Should a
 *   script ever get into the page, through a name, a message or anything else somebody can type, the
 *   browser does not run it, and there is nowhere it could send what it took.
 * - The page's own files (its icon, its manifest) are found from the address of every screen.
 *
 * It is not in public/index.html because the development server, which uses that page too, reloads
 * the code in ways the policy forbids.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const client = join(import.meta.dirname, '..');
const page = join(client, 'dist', 'index.html');

/** Where the app talks to: what this build was told, or else the address written in its code. */
async function origin(variable, file, name) {
  const told = process.env[variable];
  const written = new RegExp(`${name} = '([^']+)'`).exec(await readFile(join(client, file), 'utf8'))?.[1];
  if (!told && !written) throw new Error(`${name} is no longer in ${file}: the page's policy needs it`);
  return new URL(told || written).origin;
}

const accounts = await origin('EXPO_PUBLIC_SUPABASE_URL', 'src/account/config.ts', 'DEFAULT_SUPABASE_URL');
const server = await origin('EXPO_PUBLIC_SERVER_URL', 'src/online/config.ts', 'DEFAULT_SERVER');

let html = await readFile(page, 'utf8');

// The one script written in the page itself (what it says while the game is on its way), by what is in it.
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
  ([, script]) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`,
);

const policy = [
  `default-src 'none'`,
  `script-src 'self' ${inline.join(' ')}`,
  // react-native-web writes the styles into the page
  `style-src 'self' 'unsafe-inline'`,
  // players' pictures come from Google
  `img-src 'self' data: blob: https://*.googleusercontent.com`,
  `media-src 'self' data: blob:`,
  `font-src 'self' data:`,
  `connect-src 'self' ${accounts} ${server} ${server.replace(/^http/, 'ws')}`,
  `manifest-src 'self'`,
  `worker-src 'self'`,
  `base-uri 'none'`,
  `form-action 'none'`,
].join('; ');

const put = (from, to) => {
  if (!html.includes(from)) throw new Error(`dist/index.html has no ${from}`);
  html = html.replace(from, () => to);
};
put(
  '<meta charset="utf-8" />',
  `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
);
// Under /Gur on GitHub Pages; at the root in the tests and on a computer.
const base = `${(process.env.EXPO_BASE_URL ?? '').replace(/\/+$/, '')}/`;
for (const file of ['manifest.json', 'apple-touch-icon.png']) put(`href="${file}"`, `href="${base}${file}"`);

await writeFile(page, html);
