import { apiBase } from './frames-config.js';

const byId = id => document.getElementById(id);
const viewer = byId('viewer');
const viewerImage = byId('viewer-image');
const studio = byId('studio');
const works = byId('works');
const archiveStatus = byId('archive-status');
const loadMore = byId('load-more');
const signIn = byId('sign-in');
const upload = byId('upload');
const publishButton = upload.querySelector('[type=submit]');
const lockButton = byId('sign-out');
const studioStatus = byId('studio-status');
const password = byId('studio-password');
let activePhoto;
let cursor = '';
let token = '';
let sessionTimer;
let signInRequest;

function photos() {
  return Array.from(document.querySelectorAll('main .photo'));
}

function showPhoto(photo) {
  const items = photos();
  const index = items.indexOf(photo);
  const caption = photo.parentElement.querySelector('figcaption');
  activePhoto = photo;
  viewerImage.alt = photo.querySelector('img').alt;
  viewerImage.src = photo.href;
  byId('viewer-title').textContent = caption.querySelector('h2, h3').textContent;
  byId('viewer-location').textContent = caption.querySelector('p')?.textContent ?? '';
  byId('viewer-position').textContent = `${index + 1} / ${items.length}`;
  byId('viewer-prev').disabled = index === 0;
  byId('viewer-next').disabled = index === items.length - 1;
}

function stepPhoto(direction) {
  const items = photos();
  const next = items[items.indexOf(activePhoto) + direction];
  if (next) {
    showPhoto(next);
    if (document.activeElement.disabled) {
      byId(direction > 0 ? 'viewer-prev' : 'viewer-next').focus();
    }
  }
}

document.querySelector('main').addEventListener('click', event => {
  const photo = event.target.closest('.photo');
  if (!photo || !viewer.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  photo.focus({ preventScroll: true });
  showPhoto(photo);
  viewer.showModal();
});

byId('viewer-prev').addEventListener('click', () => stepPhoto(-1));
byId('viewer-next').addEventListener('click', () => stepPhoto(1));
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') stepPhoto(-1);
  if (event.key === 'ArrowRight') stepPhoto(1);
});
viewer.addEventListener('close', () => { viewerImage.removeAttribute('src'); });

function renderPhoto(frame) {
  const figure = document.createElement('figure');
  figure.dataset.id = frame.id;
  const link = document.createElement('a');
  link.className = 'photo';
  const url = `${apiBase}/images/${encodeURIComponent(frame.id)}`;
  link.href = `${url}/full`;
  const img = document.createElement('img');
  img.src = `${url}/thumb`;
  img.srcset = frame.width > 720 ?
    `${url}/thumb 720w, ${url}/full ${frame.width}w` : '';
  img.sizes = '(max-width: 730px) 92vw, (max-width: 1600px) 55vw, 830px';
  img.width = frame.width;
  img.height = frame.height;
  img.alt = frame.alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  const caption = document.createElement('figcaption');
  const title = document.createElement('h3');
  title.textContent = frame.title;
  caption.append(title);
  if (frame.location) {
    const location = document.createElement('p');
    location.textContent = frame.location;
    caption.append(location);
  }
  link.append(img);
  figure.append(link, caption);
  return figure;
}

async function request(path, options) {
  const response = await fetch(`${apiBase}${path}`, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || data?.message || 'The archive is temporarily unavailable. Try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

async function loadPhotos() {
  loadMore.disabled = true;
  try {
    const query = cursor ? `?before=${encodeURIComponent(cursor)}` : '';
    const { frames, next } = await request(`/frames${query}`);
    const known = new Set(Array.from(works.children, figure => figure.dataset.id));
    const additions = frames.filter(frame => !known.has(frame.id)).map(renderPhoto);
    const staticWork = works.querySelector(':scope > figure:not([data-id])');
    if (staticWork) staticWork.before(...additions);
    else works.append(...additions);
    cursor = next || '';
    loadMore.hidden = !cursor;
    loadMore.firstChild.textContent = 'More photographs ';
    archiveStatus.hidden = true;
  } catch {
    archiveStatus.textContent = 'Recent photographs could not be loaded.';
    archiveStatus.hidden = false;
    loadMore.firstChild.textContent = 'Try again ';
    loadMore.hidden = false;
  } finally {
    loadMore.disabled = false;
  }
}

function lockStudio(message = '') {
  clearTimeout(sessionTimer);
  token = '';
  upload.hidden = true;
  upload.reset();
  publishButton.disabled = lockButton.disabled = false;
  signIn.hidden = !apiBase;
  studioStatus.textContent = message;
  if (studio.open && apiBase) password.focus();
}

byId('studio-toggle').hidden = !studio.showModal;
byId('studio-toggle').addEventListener('click', () => {
  if (!apiBase) studioStatus.textContent = 'The publishing service has yet to be connected.';
  signIn.hidden = !apiBase || Boolean(token);
  studio.showModal();
});
studio.addEventListener('close', () => {
  signInRequest?.abort();
  signIn.reset();
  lockStudio();
});
lockButton.addEventListener('click', () => lockStudio());

signIn.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = signIn.querySelector('button');
  const attempt = new AbortController();
  signInRequest = attempt;
  submit.disabled = true;
  studioStatus.textContent = 'Unlocking…';
  try {
    const session = await request('/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password.value }),
      signal: attempt.signal
    });
    if (attempt.signal.aborted || !studio.open) return;
    token = session.token;
    sessionTimer = setTimeout(() => lockStudio('Session expired. Unlock Studio to continue.'), session.expiresIn * 1000);
    signIn.hidden = true;
    upload.hidden = false;
    studioStatus.textContent = '';
    byId('upload-image').focus();
  } catch (error) {
    if (!attempt.signal.aborted) studioStatus.textContent = error.status ? error.message : 'Studio could not be reached. Try again.';
  } finally {
    signInRequest = undefined;
    signIn.reset();
    submit.disabled = false;
  }
});

async function prepareFile(file) {
  const maxBytes = 4 * 1024 * 1024;
  if (file.size <= maxBytes && /^image\/(jpeg|png|webp|avif)$/.test(file.type)) return file;
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    const maxEdge = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(1, 2400 / maxEdge);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#111210';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.91, .82]) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= maxBytes) return blob;
    }
  } catch {
    // Some browsers cannot decode a phone's original format.
  } finally {
    URL.revokeObjectURL(url);
  }
  throw new Error('This photograph could not be resized. Try exporting it as a JPEG under 4 MB.');
}

upload.addEventListener('submit', async event => {
  event.preventDefault();
  const session = token;
  publishButton.disabled = lockButton.disabled = true;
  studioStatus.textContent = 'Preparing photograph…';
  try {
    const file = byId('upload-image').files[0];
    const form = new FormData();
    for (const field of ['title', 'location', 'alt']) form.set(field, byId(`upload-${field}`).value.trim());
    form.set('image', await prepareFile(file), 'photograph');
    if (session !== token) return;
    studioStatus.textContent = 'Publishing…';
    const { frame } = await request('/frames', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session}` },
      body: form
    });
    if (![...works.children].some(figure => figure.dataset.id === frame.id)) works.prepend(renderPhoto(frame));
    if (session === token) {
      upload.reset();
      studioStatus.textContent = 'Published to the archive.';
    }
  } catch (error) {
    if (session !== token) return;
    if (error.status === 401) lockStudio('Session expired. Unlock Studio to continue.');
    else studioStatus.textContent = error.message || 'Publishing failed. Try again.';
  } finally {
    if (session === token) publishButton.disabled = lockButton.disabled = false;
  }
});

if (apiBase) {
  loadMore.addEventListener('click', loadPhotos);
  loadPhotos();
}
