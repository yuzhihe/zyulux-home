import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createHandler } from '../frames-api/handler.mjs';

const password = 'a-long-test-password';
const salt = randomBytes(16);
const secret = { salt, passwordHash: scryptSync(password, salt, 64), sessionKey: randomBytes(32) };
const photo = await readFile(new URL('../assets/frames/skye-960.webp', import.meta.url));

function fixture() {
  const frames = [];
  const images = new Map();
  let timestamp = 1_700_000_000_000;
  let attempts = 0;
  const store = {
    countAttempt: async () => ++attempts <= 8,
    getSecret: async () => secret,
    listFrames: async () => ({ frames, next: null }),
    putFrame: async frame => { frames.push(frame); },
    putImage: async (id, size, bytes) => images.set(`${id}/${size}`, bytes),
    readImage: async (id, size) => images.get(`${id}/${size}`),
    deleteImage: async (id, size) => images.delete(`${id}/${size}`)
  };
  const handler = createHandler(store, { now: () => timestamp, onError: () => {} });
  const send = async (method, path, { body, headers = {}, queryStringParameters } = {}) => {
    const request = new Request(`https://frames.example${path}`, { method, body, headers });
    return handler({
      rawPath: path,
      requestContext: { http: { method, sourceIp: '127.0.0.1' } },
      body: body ? Buffer.from(await request.arrayBuffer()).toString('base64') : undefined,
      isBase64Encoded: Boolean(body),
      headers: Object.fromEntries(request.headers),
      queryStringParameters
    });
  };
  const signIn = value => send('POST', '/session', { body: JSON.stringify({ password: value }) });
  const publish = (token, bytes = photo) => {
    const body = new FormData();
    body.set('title', 'A photograph');
    body.set('location', 'Scotland');
    body.set('alt', 'Cloud above a green ridge');
    body.set('image', new Blob([bytes], { type: 'image/webp' }), 'photo.webp');
    return send('POST', '/frames', { body, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  };
  return { frames, images, store, send, signIn, publish, tick: ms => { timestamp += ms; } };
}

test('Studio rejects anonymous, incorrect, modified and expired credentials', async () => {
  const f = fixture();
  assert.equal((await f.publish()).statusCode, 401);
  assert.equal((await f.signIn('wrong')).statusCode, 401);
  const session = JSON.parse((await f.signIn(password)).body);
  assert.equal(session.expiresIn, 1800);
  const altered = session.token.slice(0, -1) + (session.token.endsWith('A') ? 'B' : 'A');
  assert.equal((await f.publish(altered)).statusCode, 401);
  f.tick(session.expiresIn * 1000);
  assert.equal((await f.publish(session.token)).statusCode, 401);
  assert.equal(f.images.size, 0);
  assert.equal(f.frames.length, 0);
});

test('Studio limits incorrect password attempts', async () => {
  const f = fixture();
  for (let n = 0; n < 8; n++) assert.equal((await f.signIn('wrong')).statusCode, 401);
  assert.equal((await f.signIn(password)).statusCode, 429);
});

test('a valid upload publishes both normalized images and an archive entry', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  assert.equal((await f.publish(token, Buffer.from('<svg />'))).statusCode, 422);
  assert.equal((await f.publish(token, Buffer.alloc(4 * 1024 * 1024 + 1))).statusCode, 422);
  const response = await f.publish(token);
  assert.equal(response.statusCode, 201);
  const { frame } = JSON.parse(response.body);
  assert.equal(frame.width, 960);
  assert.equal(frame.alt, 'Cloud above a green ridge');
  assert.deepEqual(JSON.parse((await f.send('GET', '/frames')).body).frames, [frame]);
  for (const size of ['thumb', 'full']) {
    const image = await f.send('GET', `/images/${frame.id}/${size}`);
    assert.equal(image.statusCode, 200);
    assert.equal(image.headers['content-type'], 'image/webp');
    assert.equal(image.isBase64Encoded, true);
    assert.equal(Buffer.from(image.body, 'base64').toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal((await f.send('GET', '/frames', { queryStringParameters: { before: 'invalid' } })).statusCode, 400);
});

test('a failed image write does not publish an incomplete work', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  const original = f.store.putImage;
  f.store.putImage = (id, size, bytes) => {
    if (size === 'full') return Promise.reject(new Error('Storage unavailable'));
    return original(id, size, bytes);
  };
  assert.equal((await f.publish(token)).statusCode, 503);
  assert.equal(f.frames.length, 0);
  assert.equal(f.images.size, 0);
});
