import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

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

const configUrl = new URL('../assets/frames-config.js', import.meta.url);
const cssUrl = new URL('../assets/frames.css', import.meta.url);
const jsUrl = new URL('../assets/frames.js', import.meta.url);
const htmlUrl = new URL('../frames.html', import.meta.url);

writeFileSync(configUrl, `export const apiBase = ${JSON.stringify(apiBase)};\n`);

const shortHash = fileUrl => createHash('sha256').update(readFileSync(fileUrl)).digest('hex').slice(0, 10);

const configVer = shortHash(configUrl);
const jsSource = readFileSync(jsUrl, 'utf8').replace(
  /(\.\/frames-config\.js)(?:\?v=[^'"]+)?/g,
  `$1?v=${configVer}`
);
writeFileSync(jsUrl, jsSource);

const cssVer = shortHash(cssUrl);
const jsVer = shortHash(jsUrl);
const htmlSource = readFileSync(htmlUrl, 'utf8')
  .replace(/(\.\/assets\/frames\.css)(?:\?v=[^'"]+)?/g, `$1?v=${cssVer}`)
  .replace(/(\.\/assets\/frames\.js)(?:\?v=[^'"]+)?/g, `$1?v=${jsVer}`);
writeFileSync(htmlUrl, htmlSource);
