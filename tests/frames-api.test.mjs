import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createHandler } from '../frames-api/handler.mjs';

const password = 'a-long-test-password';
const salt = randomBytes(16);
const secret = { salt, passwordHash: scryptSync(password, salt, 64), sessionKey: randomBytes(32) };
const photo = await readFile(new URL('../assets/frames/skye-960.webp', import.meta.url));
const photographMetadata = { title: 'A photograph', location: 'Scotland', alt: 'Cloud above a green ridge' };
const emptyMetadata = { title: '', location: '', alt: '' };

function fixture() {
  const frames = [];
  const images = new Map();
  let storedCopy = null;
  let timestamp = 1_700_000_000_000;
  let attempts = 0;
  const store = {
    countAttempt: async () => ++attempts <= 8,
    getSecret: async () => secret,
    listFrames: async () => ({ frames: [...frames], next: null }),
    putFrame: async frame => { frames.push(frame); },
    hasFrame: async id => frames.some(frame => frame.id === id),
    updateFrame: async (id, patch) => {
      const target = frames.find(frame => frame.id === id);
      if (!target) return null;
      Object.assign(target, patch);
      return { ...target };
    },
    deleteFrame: async id => {
      const idx = frames.findIndex(frame => frame.id === id);
      if (idx < 0) return false;
      frames.splice(idx, 1);
      return true;
    },
    getCopy: async () => storedCopy,
    putCopy: async copy => { storedCopy = { ...copy }; },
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
  const publish = (token, bytes = photo, type = 'image/webp', metadata = photographMetadata) => {
    const body = new FormData();
    for (const [field, value] of Object.entries(metadata)) body.set(field, value);
    body.set('image', new Blob([bytes], { type }), 'photograph');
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

test('a photograph can be published with blank or omitted metadata', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  for (const metadata of [{}, { title: '', location: '  ', alt: '\t' }]) {
    const response = await f.publish(token, photo, 'image/webp', metadata);
    assert.equal(response.statusCode, 201);
    const { title, location, alt } = JSON.parse(response.body).frame;
    assert.deepEqual({ title, location, alt }, emptyMetadata);
  }
  assert.equal(f.frames.length, 2);
});

test('publish and edit reject oversized or malformed photograph metadata', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  const { frame } = JSON.parse((await f.publish(token)).body);
  const patch = metadata => f.send('PATCH', `/frames/${frame.id}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(metadata)
  });
  for (const [field, limit] of Object.entries({ title: 100, location: 100, alt: 240 })) {
    const oversized = { [field]: 'x'.repeat(limit + 1) };
    assert.equal((await f.publish(token, photo, 'image/webp', oversized)).statusCode, 400, field);
    assert.equal((await patch(oversized)).statusCode, 400, field);
    assert.equal((await f.publish(token, photo, 'image/webp', { [field]: new Blob(['text']) })).statusCode, 400, field);
    assert.equal((await patch({ [field]: null })).statusCode, 400, field);
  }
  assert.equal((await patch([])).statusCode, 400);
  assert.equal(f.frames.length, 1);
  assert.deepEqual(f.frames[0], frame);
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

test('a readable JPEG with a decoder warning uploads, while a truncated JPEG is rejected', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  const jpeg = await readFile(new URL('../assets/skye-alt.jpg', import.meta.url));
  // Extra bytes before the first JPEG segment trigger a libjpeg warning.
  const withWarning = Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xa0, 0xb1, 0xc2]), jpeg.subarray(2)]);
  assert.equal((await f.publish(token, withWarning, 'image/jpeg')).statusCode, 201);
  assert.equal((await f.publish(token, jpeg.subarray(0, -3000), 'image/jpeg')).statusCode, 422);
  assert.equal(f.frames.length, 1);
});

test('a confirmed archive write failure removes both image variants', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  f.store.putFrame = async () => { throw new Error('Write rejected'); };
  assert.equal((await f.publish(token)).statusCode, 503);
  assert.equal(f.frames.length, 0);
  assert.equal(f.images.size, 0);
});

test('an archive write that committed despite an error is returned as published', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  const putFrame = f.store.putFrame;
  f.store.putFrame = async frame => {
    await putFrame(frame);
    throw new Error('Response lost');
  };
  assert.equal((await f.publish(token)).statusCode, 201);
  assert.equal(f.frames.length, 1);
  assert.equal(f.images.size, 2);
});

test('image variants are retained if archive write status cannot be verified', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  f.store.putFrame = f.store.hasFrame = async () => { throw new Error('Archive unreachable'); };
  assert.equal((await f.publish(token)).statusCode, 503);
  assert.equal(f.images.size, 2);
});

test('Studio can update and delete published frames and save copy', async () => {
  const f = fixture();
  const { token } = JSON.parse((await f.signIn(password)).body);
  const { frame } = JSON.parse((await f.publish(token)).body);

  // Copy endpoint
  assert.equal((await f.send('POST', '/copy', { body: JSON.stringify({ text: 'Hello world.', trigger: 'Hello' }) })).statusCode, 401);
  const copyRes = await f.send('POST', '/copy', {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Hello world.', trigger: 'Hello' })
  });
  assert.equal(copyRes.statusCode, 200);
  assert.deepEqual(JSON.parse((await f.send('GET', '/frames')).body).copy, { text: 'Hello world.', trigger: 'Hello' });

  // PATCH frame
  assert.equal((await f.send('PATCH', `/frames/${frame.id}`, { body: JSON.stringify({ title: 'X', location: '', alt: 'Y' }) })).statusCode, 401);
  const clearedRes = await f.send('PATCH', `/frames/${frame.id}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '', location: '  ', alt: '' })
  });
  assert.equal(clearedRes.statusCode, 200);
  assert.deepEqual(JSON.parse(clearedRes.body).frame, { ...frame, ...emptyMetadata });
  const partialRes = await f.send('PATCH', `/frames/${frame.id}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ location: ' Highlands ' })
  });
  assert.equal(partialRes.statusCode, 200);
  assert.deepEqual(JSON.parse(partialRes.body).frame, { ...frame, ...emptyMetadata, location: 'Highlands' });
  const patchRes = await f.send('PATCH', `/frames/${frame.id}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Updated Title', location: 'Highlands', alt: 'Updated description' })
  });
  assert.equal(patchRes.statusCode, 200);
  const patched = JSON.parse(patchRes.body).frame;
  assert.equal(patched.title, 'Updated Title');
  assert.equal(patched.location, 'Highlands');
  assert.equal(patched.alt, 'Updated description');

  // DELETE frame
  assert.equal((await f.send('DELETE', `/frames/${frame.id}`)).statusCode, 401);
  const deleteRes = await f.send('DELETE', `/frames/${frame.id}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(deleteRes.statusCode, 200);
  assert.equal(f.frames.length, 0);
  assert.equal(f.images.size, 0);
  assert.equal((await f.send('DELETE', `/frames/${frame.id}`, {
    headers: { Authorization: `Bearer ${token}` }
  })).statusCode, 404);
  assert.equal((await f.send('PATCH', `/frames/${frame.id}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Ghost', location: '', alt: 'Gone' })
  })).statusCode, 404);
});
