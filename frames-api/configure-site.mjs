import { writeFileSync } from 'node:fs';

const value = process.env.FRAMES_API_URL?.trim();
let apiBase = '';
if (value) {
  const url = new URL(value);
  const isLocal = url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
  if ((!isLocal && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) {
    throw new Error('FRAMES_API_URL must be an HTTPS API address.');
  }
  apiBase = url.href.replace(/\/$/, '');
}
writeFileSync(new URL('../assets/frames-config.js', import.meta.url), `export const apiBase = ${JSON.stringify(apiBase)};\n`);
