import { createHmac, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import sharp from 'sharp';

const derive = promisify(scrypt);
const maxBytes = 4 * 1024 * 1024;
const sessionSeconds = 30 * 60;
const idPattern = /^\d{13}-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const framePath = /^\/frames\/([^/]+)$/;
const imagePath = /^\/images\/([^/]+)\/(thumb|full)$/;
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const imageFormats = new Set(['jpeg', 'png', 'webp', 'heif']);
const metadataError = 'Use text up to 100 characters for the title and location, and up to 240 for the description.';

function json(statusCode, body) {
  return { statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) };
}

function signature(sessionKey, payload) {
  return createHmac('sha256', sessionKey).update(payload).digest('base64url');
}

function validSession(header, sessionKey, now) {
  const token = /^Bearer (\d{13}\.[a-f0-9-]{36})\.([A-Za-z0-9_-]{43})$/.exec(header ?? '');
  if (!token || Number(token[1].split('.')[0]) <= now) return false;
  return timingSafeEqual(Buffer.from(token[2]), Buffer.from(signature(sessionKey, token[1])));
}

function requestBody(event, limit) {
  // Reject oversized bodies before allocating a decoded copy.
  const body = event.body ?? '';
  if (body.length > (event.isBase64Encoded ? Math.ceil(limit / 3) * 4 : limit)) return null;
  const buffer = Buffer.from(body, event.isBase64Encoded ? 'base64' : 'utf8');
  return buffer.length <= limit ? buffer : null;
}

function parseMetadata({ title = '', location = '', alt = '' }) {
  if ([title, location, alt].some(value => typeof value !== 'string')) return null;
  const metadata = { title: title.trim(), location: location.trim(), alt: alt.trim() };
  if (metadata.title.length > 100 || metadata.location.length > 100 || metadata.alt.length > 240) return null;
  return metadata;
}

async function prepareImages(file) {
  if (!file || typeof file === 'string' || !imageTypes.has(file.type) || !file.size || file.size > maxBytes) return null;
  const input = Buffer.from(await file.arrayBuffer());
  const image = sharp(input, { limitInputPixels: 60_000_000, failOn: 'error' });
  const metadata = await image.metadata();
  if (!imageFormats.has(metadata.format) || (metadata.pages ?? 1) !== 1) return null;
  const normalized = image.autoOrient().flatten({ background: '#111210' }).toColourspace('srgb');
  const { data: full, info } = await normalized.clone().resize({
    width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true
  }).webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
  if (full.length > maxBytes) return null;
  const thumb = info.width <= 720 ? full : await normalized.resize({
    width: 720, height: 2400, fit: 'inside', withoutEnlargement: true
  }).webp({ quality: 80 }).toBuffer();
  return { full, thumb, width: info.width, height: info.height };
}

export function createHandler(store, { now = Date.now, onError = console.error } = {}) {
  async function signIn(event) {
    const body = requestBody(event, 4096);
    let password;
    try {
      password = body && JSON.parse(body).password;
    } catch {
      return json(400, { error: 'Password required.' });
    }
    if (typeof password !== 'string' || !password.length || password.length > 256) {
      return json(400, { error: 'Password required.' });
    }

    const timestamp = now();
    const allowed = await store.countAttempt(event.requestContext.http.sourceIp, timestamp);
    if (!allowed) return json(429, { error: 'Too many attempts. Try again in 15 minutes.' });

    const { salt, passwordHash, sessionKey } = await store.getSecret();
    const supplied = await derive(password, salt, passwordHash.length);
    if (!timingSafeEqual(supplied, passwordHash)) return json(401, { error: 'Incorrect password.' });

    const payload = `${timestamp + sessionSeconds * 1000}.${randomUUID()}`;
    return json(200, { token: `${payload}.${signature(sessionKey, payload)}`, expiresIn: sessionSeconds });
  }

  async function publish(event) {
    const authorization = event.headers?.authorization;
    if (!authorization || !validSession(authorization, (await store.getSecret()).sessionKey, now())) {
      return json(401, { error: 'Unlock Studio to publish.' });
    }
    const body = requestBody(event, maxBytes + 16 * 1024);
    if (!body) return json(413, { error: 'The upload exceeds 4 MB.' });

    const type = event.headers?.['content-type'] ?? '';
    if (!type.startsWith('multipart/form-data;')) return json(400, { error: 'A photograph is required.' });
    let form;
    try {
      form = await new Response(body, { headers: { 'content-type': type } }).formData();
    } catch {
      return json(400, { error: 'The upload could not be read.' });
    }
    const metadata = parseMetadata({
      title: form.get('title') ?? '',
      location: form.get('location') ?? '',
      alt: form.get('alt') ?? ''
    });
    if (!metadata) return json(400, { error: metadataError });

    let images;
    try {
      images = await prepareImages(form.get('image'));
    } catch {
      // Malformed or unsupported image.
    }
    if (!images) return json(422, { error: 'Use a valid JPEG, PNG, WebP or AVIF photograph under 4 MB.' });

    const id = `${now()}-${randomUUID()}`;
    const frame = { id, ...metadata, width: images.width, height: images.height };
    const variants = ['thumb', 'full'];
    const deleteVariants = async () => {
      const deletes = await Promise.allSettled(variants.map(size => store.deleteImage(id, size)));
      for (const result of deletes) {
        if (result.status === 'rejected') onError(result.reason);
      }
    };
    const writes = await Promise.allSettled(variants.map(size => store.putImage(id, size, images[size])));
    const failed = writes.find(write => write.status === 'rejected');
    if (failed) {
      await deleteVariants();
      throw failed.reason;
    }
    // Only add the public archive entry once both immutable images are readable.
    try {
      await store.putFrame(frame);
    } catch (error) {
      // DynamoDB can commit a write even if the caller receives an error.
      const published = await store.hasFrame(id).catch(readError => {
        onError(readError);
        throw error;
      });
      if (!published) {
        await deleteVariants();
        throw error;
      }
    }
    return json(201, { frame });
  }

  async function saveCopy(event) {
    const authorization = event.headers?.authorization;
    if (!authorization || !validSession(authorization, (await store.getSecret()).sessionKey, now())) {
      return json(401, { error: 'Unlock Studio to save copy.' });
    }
    const body = requestBody(event, 8192);
    let payload;
    try {
      payload = body && JSON.parse(body);
    } catch {
      return json(400, { error: 'Invalid copy payload.' });
    }
    const text = payload?.text?.trim?.();
    const trigger = payload?.trigger?.trim?.();
    if (!text || text.length > 600 || !trigger || trigger.length > 120 || !text.includes(trigger)) {
      return json(400, { error: 'The trigger phrase must appear inside the text (up to 600 characters).' });
    }
    const copy = { text, trigger };
    if (store.putCopy) await store.putCopy(copy);
    return json(200, { copy });
  }

  async function updateFrame(event, id) {
    const authorization = event.headers?.authorization;
    if (!authorization || !validSession(authorization, (await store.getSecret()).sessionKey, now())) {
      return json(401, { error: 'Unlock Studio to edit photographs.' });
    }
    const body = requestBody(event, 4096);
    let payload;
    try {
      payload = body && JSON.parse(body);
    } catch {
      return json(400, { error: 'Invalid photograph update payload.' });
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return json(400, { error: 'Invalid photograph update payload.' });
    }
    const metadata = parseMetadata(payload);
    if (!metadata) return json(400, { error: metadataError });
    if (!store.updateFrame) return json(501, { error: 'Editing is not supported.' });
    const frame = await store.updateFrame(id, metadata);
    if (!frame) return json(404, { error: 'Photograph not found.' });
    return json(200, { frame });
  }

  async function deleteFrame(event, id) {
    const authorization = event.headers?.authorization;
    if (!authorization || !validSession(authorization, (await store.getSecret()).sessionKey, now())) {
      return json(401, { error: 'Unlock Studio to delete photographs.' });
    }
    if (!store.deleteFrame) return json(501, { error: 'Deletion is not supported.' });
    const deleted = await store.deleteFrame(id);
    if (!deleted) return json(404, { error: 'Photograph not found.' });
    const deletes = await Promise.allSettled(['thumb', 'full'].map(size => store.deleteImage(id, size)));
    for (const result of deletes) {
      if (result.status === 'rejected') onError(result.reason);
    }
    return json(200, { deleted: id });
  }

  return async event => {
    const { method } = event.requestContext.http;
    const path = event.rawPath;
    try {
      if (method === 'POST' && path === '/session') return await signIn(event);
      if (method === 'POST' && path === '/frames') return await publish(event);
      if (method === 'POST' && path === '/copy') return await saveCopy(event);
      const frameMatch = framePath.exec(path);
      if (frameMatch && idPattern.test(frameMatch[1])) {
        if (method === 'PATCH') return await updateFrame(event, frameMatch[1]);
        if (method === 'DELETE') return await deleteFrame(event, frameMatch[1]);
      }
      if (method === 'GET' && path === '/frames') {
        const before = event.queryStringParameters?.before;
        if (before && !idPattern.test(before)) return json(400, { error: 'Invalid archive cursor.' });
        const result = await store.listFrames(before);
        const copy = !before && store.getCopy ? await store.getCopy() : undefined;
        return json(200, copy ? { ...result, copy } : result);
      }
      const image = imagePath.exec(path);
      if (method === 'GET' && image && idPattern.test(image[1])) {
        const bytes = await store.readImage(image[1], image[2]);
        if (bytes) {
          return {
            statusCode: 200,
            headers: {
              'content-type': 'image/webp',
              'x-content-type-options': 'nosniff',
              'cache-control': 'public, max-age=31536000, immutable'
            },
            isBase64Encoded: true,
            body: bytes.toString('base64')
          };
        }
      }
      return json(404, { error: 'Not found.' });
    } catch (error) {
      onError(error);
      return json(503, { error: 'The archive is temporarily unavailable. Try again.' });
    }
  };
}
