import { apiBase } from './frames-config.js?v=20261123-02';

const root = document.documentElement;
const byId = id => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// --- 1. Theme Management & Top-Left Circular View Transition (CE style) ---
const metaTheme = byId('meta-theme-color');
const lampHandle = byId('lamp-handle');

function currentTheme() {
  return root.dataset.theme === 'light' ? 'light' : 'dark';
}

function syncThemeAttributes() {
  const theme = currentTheme();
  if (metaTheme) metaTheme.content = theme === 'light' ? '#fcfbf9' : '#0d0d0d';
  if (lampHandle) {
    const toLight = theme === 'dark';
    const label = toLight ? 'Pull cord to switch to light mode' : 'Pull cord to switch to dark mode';
    lampHandle.setAttribute('aria-checked', String(theme === 'light'));
    lampHandle.setAttribute('aria-label', label);
    lampHandle.title = label;
  }
}

function applyTheme(next) {
  root.dataset.theme = next;
  try {
    localStorage.setItem('zyulux-frames-theme', next);
  } catch {
    // Storage may be restricted in private tabs.
  }
  syncThemeAttributes();
}

function triggerThemeSwitch(originX = 20, originY = 0) {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  if (!document.startViewTransition || reducedMotion.matches) {
    applyTheme(next);
    return;
  }
  const x = Math.max(0, originX);
  const y = Math.max(0, originY);
  const vw = Math.max(window.innerWidth, document.documentElement.clientWidth, window.screen?.width || 0);
  const vh = Math.max(window.innerHeight, document.documentElement.clientHeight, window.screen?.height || 0);
  const far = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y)) + 24;

  root.classList.add('theme-switching');
  let vt;
  try {
    vt = document.startViewTransition(() => applyTheme(next));
  } catch {
    root.classList.remove('theme-switching');
    applyTheme(next);
    return;
  }
  vt.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 680, easing: 'cubic-bezier(.3,.6,.2,1)', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => {});
  vt.finished.finally(() => root.classList.remove('theme-switching'));
}

syncThemeAttributes();

// --- 2. Composed Weighted Pull-Cord Physics + 3.5s Homepage-Aura Studio Easter Egg ---
const lampPull = byId('lamp-pull');
const cordPath = byId('lamp-cord-path');
const pendant = byId('lamp-pendant');
const safelight = byId('safelight');
const studio = byId('studio');

const ANCHOR_X = 20;
const ANCHOR_Y = 0;
const REST_X = 20;
const getRestY = () => (window.innerWidth < 700 ? 84 : 156);
let restY = getRestY();
const PULL_THRESHOLD = 24;
const HOLD_AURA_DELAY_MS = 420;
const HOLD_EGG_MS = 3500;

const cord = {
  x: REST_X,
  y: restY,
  vx: 0,
  vy: 0,
  bowX: 0,
  dragging: false,
  pointerId: null,
  startX: 0,
  startY: 0,
  grabX: REST_X,
  grabY: restY,
  maxTravel: 0,
  maxPullDown: 0,
  lastHoverX: null,
  raf: 0,
  lastTick: 0,
  holdStart: 0,
  eggArmed: false
};

function renderCord() {
  const dx = cord.x - ANCHOR_X;
  const dy = Math.max(28, cord.y - ANCHOR_Y);
  // Single smooth catenary/quadratic curve: never kinks or buckles, softly lags at the belly
  const ctrlX = ANCHOR_X + dx * 0.38 + cord.bowX;
  const ctrlY = ANCHOR_Y + dy * 0.56;

  const d = `M${ANCHOR_X.toFixed(2)} ${ANCHOR_Y.toFixed(2)} Q${ctrlX.toFixed(2)} ${ctrlY.toFixed(2)} ${cord.x.toFixed(2)} ${cord.y.toFixed(2)}`;
  cordPath.setAttribute('d', d);

  // Tangent vector at the bottom tip (from control point to tip)
  const tx = cord.x - ctrlX;
  const ty = Math.max(14, cord.y - ctrlY);
  const angleDeg = Math.max(-38, Math.min(38, Math.atan2(ty, tx) * (180 / Math.PI) - 90));

  pendant.setAttribute('transform', `translate(${cord.x.toFixed(2)}, ${cord.y.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`);
  lampHandle.style.transform = `translate3d(${cord.x.toFixed(2)}px, ${cord.y.toFixed(2)}px, 0)`;
}

function stepCord(now) {
  cord.raf = 0;
  const dt = cord.lastTick ? Math.min(48, now - cord.lastTick) : 16.67;
  cord.lastTick = now;

  if (cord.dragging) {
    // Smooth belly relaxation toward natural catenary sag while held
    const targetBow = -(cord.x - ANCHOR_X) * 0.08;
    cord.bowX += (targetBow - cord.bowX) * 0.25;
    renderCord();

    const pullDown = cord.y - restY;
    if (pullDown >= PULL_THRESHOLD && studio.showModal) {
      if (!cord.holdStart) cord.holdStart = now;
      const holdMs = now - cord.holdStart;
      if (holdMs > HOLD_AURA_DELAY_MS) {
        const raw = Math.min(1, (holdMs - HOLD_AURA_DELAY_MS) / (HOLD_EGG_MS - HOLD_AURA_DELAY_MS));
        const smooth = raw * raw * (3 - 2 * raw);
        safelight.style.transition = 'none';
        safelight.style.opacity = (smooth * 0.88).toFixed(3);
      }
      if (holdMs >= HOLD_EGG_MS && !cord.eggArmed) {
        cord.eggArmed = true;
        pendant.classList.add('is-armed');
      }
    } else if (cord.holdStart > 0 || cord.eggArmed) {
      cord.holdStart = 0;
      cord.eggArmed = false;
      pendant.classList.remove('is-armed');
      safelight.style.transition = 'opacity 0.32s ease-out';
      safelight.style.opacity = '0';
    }

    cord.raf = requestAnimationFrame(stepCord);
    return;
  }

  const dx = cord.x - REST_X;
  const dy = cord.y - restY;

  // Weighted, composed pendulum horizontally + taut spring return vertically
  const ax = -0.068 * dx;
  const ay = -0.21 * dy;

  cord.vx = (cord.vx + ax) * 0.915;
  cord.vy = (cord.vy + ay) * 0.76;

  cord.x += cord.vx;
  cord.y += cord.vy;

  // Soft string belly follow-through lag
  const targetBow = -cord.vx * 1.45 - dx * 0.06;
  cord.bowX += (targetBow - cord.bowX) * 0.24;

  renderCord();

  if (
    Math.abs(dx) > 0.06 ||
    Math.abs(dy) > 0.06 ||
    Math.abs(cord.vx) > 0.04 ||
    Math.abs(cord.vy) > 0.04 ||
    Math.abs(cord.bowX) > 0.04
  ) {
    cord.raf = requestAnimationFrame(stepCord);
  } else {
    cord.x = REST_X;
    cord.y = restY;
    cord.vx = 0;
    cord.vy = 0;
    cord.bowX = 0;
    cord.lastTick = 0;
    renderCord();
  }
}

function wakeCord() {
  if (reducedMotion.matches) {
    cord.x = REST_X;
    cord.y = restY;
    cord.vx = 0;
    cord.vy = 0;
    cord.bowX = 0;
    renderCord();
    return;
  }
  if (!cord.raf) {
    cord.lastTick = performance.now();
    cord.raf = requestAnimationFrame(stepCord);
  }
}

renderCord();

lampHandle.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  cord.dragging = true;
  cord.pointerId = event.pointerId;
  cord.startX = event.clientX;
  cord.startY = event.clientY;
  cord.grabX = cord.x;
  cord.grabY = cord.y;
  cord.maxTravel = 0;
  cord.maxPullDown = 0;
  cord.vx = 0;
  cord.vy = 0;
  cord.holdStart = 0;
  cord.eggArmed = false;
  pendant.classList.remove('is-armed');
  lampHandle.setPointerCapture(event.pointerId);
  wakeCord();
});

lampHandle.addEventListener('pointermove', event => {
  if (!cord.dragging) {
    // Subtle, poised micro-sway when mouse brushes past (never wild or unstable)
    if (event.pointerType === 'mouse' && !reducedMotion.matches) {
      const rawMx = event.movementX || (cord.lastHoverX !== null ? event.clientX - cord.lastHoverX : 0);
      cord.lastHoverX = event.clientX;
      if (Math.abs(rawMx) > 0.4) {
        const nudge = Math.max(-0.28, Math.min(0.28, rawMx * 0.022));
        cord.vx = Math.max(-0.65, Math.min(0.65, cord.vx + nudge));
        cord.bowX = Math.max(-2.2, Math.min(2.2, cord.bowX - nudge * 1.4));
        wakeCord();
      }
    }
    return;
  }
  if (event.pointerId !== cord.pointerId) return;

  const rawDx = event.clientX - cord.startX;
  const rawDy = event.clientY - cord.startY;
  cord.maxTravel = Math.max(cord.maxTravel, Math.hypot(rawDx, rawDy));

  // Long, smooth progressive downward pull (up to +185px below rest, never gets stuck halfway)
  const pullX = Math.max(-16, Math.min(54, rawDx * 0.62));
  const pullY = rawDy >= 0
    ? 185 * (1 - Math.exp(-rawDy / 220))
    : Math.max(-42, rawDy * 0.42);

  const prevX = cord.x;
  const prevY = cord.y;
  cord.x = Math.max(4, Math.min(74, cord.grabX + pullX));
  cord.y = Math.max(42, cord.grabY + pullY);
  cord.vx = (cord.x - prevX) * 0.35;
  cord.vy = (cord.y - prevY) * 0.35;
  cord.bowX = Math.max(-8, Math.min(8, -(cord.x - prevX) * 0.45));
  cord.maxPullDown = Math.max(cord.maxPullDown, cord.y - restY);
  renderCord();
});

lampHandle.addEventListener('pointerleave', () => {
  cord.lastHoverX = null;
});

function releaseCord(event) {
  if (!cord.dragging || event.pointerId !== cord.pointerId) return;
  cord.dragging = false;
  cord.pointerId = null;

  const pullDown = cord.y - restY;
  const wasClick = cord.maxTravel < 6;
  const pulledEnough = cord.maxPullDown >= PULL_THRESHOLD || pullDown >= 18;
  const wasArmed = cord.eggArmed;

  cord.holdStart = 0;
  cord.eggArmed = false;
  pendant.classList.remove('is-armed');
  safelight.style.transition = 'opacity 0.35s ease-out';
  safelight.style.opacity = '0';

  if (wasArmed && studio.showModal) {
    cord.vy = -2.2;
    openStudio();
  } else if (wasClick) {
    cord.vy = 5.4;
    cord.vx = 0.45;
    requestAnimationFrame(() => triggerThemeSwitch(20, 0));
  } else if (pulledEnough) {
    cord.vy = -2.6;
    requestAnimationFrame(() => triggerThemeSwitch(20, 0));
  }

  wakeCord();
}

lampHandle.addEventListener('pointerup', releaseCord);
lampHandle.addEventListener('pointercancel', releaseCord);
lampHandle.addEventListener('lostpointercapture', releaseCord);
lampHandle.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    cord.vy = 5.2;
    cord.vx = 0.4;
    wakeCord();
    requestAnimationFrame(() => triggerThemeSwitch(20, 0));
  }
});

// --- 3. Editable Two-Paragraph Intro Copy & Album Trigger ---
const COPY_STORAGE_KEY = 'zyulux-frames-copy';
const DEFAULT_COPY = {
  text: 'Light I kept from distant horizons, held before the clouds shifted.\n\nEach frame lingers in the quiet after the moment has passed.',
  trigger: 'distant horizons'
};

function loadStoredCopy() {
  try {
    const raw = localStorage.getItem(COPY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        typeof parsed?.text === 'string' &&
        parsed.text.trim() &&
        typeof parsed?.trigger === 'string' &&
        parsed.trigger.trim() &&
        parsed.text.includes(parsed.trigger.trim())
      ) {
        return { text: parsed.text.trim(), trigger: parsed.trigger.trim() };
      }
    }
  } catch {}
  return { ...DEFAULT_COPY };
}

let activeCopy = loadStoredCopy();
const introCopyEl = byId('intro-copy');
let triggerBtn = byId('gallery-trigger');
let eggDot = byId('egg-dot');

function createTriggerSpan(label) {
  const wrap = document.createElement('span');
  wrap.className = 'photo-stack-gallery';
  wrap.id = 'photo-stack-gallery';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'inline-trigger photo-stack-gallery__trigger';
  btn.id = 'gallery-trigger';
  btn.dataset.decoration = 'wave';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'photo-gallery-dialog');
  btn.textContent = label;

  wrap.append(btn);
  return { wrap, btn };
}

function createEggDotButton(char = '.') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'egg-dot';
  btn.id = 'egg-dot';
  btn.tabIndex = -1;
  btn.setAttribute('aria-hidden', 'true');
  btn.textContent = char;
  return btn;
}

function renderIntroCopy(copyConfig) {
  activeCopy = {
    text: copyConfig.text.trim(),
    trigger: copyConfig.trigger.trim()
  };

  const paragraphs = activeCopy.text
    .split(/\n\s*\n|\n/)
    .map(line => line.trim())
    .filter(Boolean);

  if (!paragraphs.length) {
    paragraphs.push(DEFAULT_COPY.text);
  }

  introCopyEl.innerHTML = '';
  let triggerPlaced = false;
  let newTriggerBtn = null;
  let newEggDot = null;

  paragraphs.forEach((paraText, pIdx) => {
    const p = document.createElement('p');
    p.className = 'intro-line';

    let working = paraText;
    const isLastPara = pIdx === paragraphs.length - 1;
    let trailingDotChar = '';

    if (isLastPara && /[.。]$/.test(working)) {
      trailingDotChar = working.slice(-1);
      working = working.slice(0, -1);
    }

    if (!triggerPlaced && activeCopy.trigger && working.includes(activeCopy.trigger)) {
      const idx = working.indexOf(activeCopy.trigger);
      const before = working.slice(0, idx);
      const after = working.slice(idx + activeCopy.trigger.length);
      if (before) p.append(document.createTextNode(before));
      const { wrap, btn } = createTriggerSpan(activeCopy.trigger);
      p.append(wrap);
      newTriggerBtn = btn;
      triggerPlaced = true;
      if (after) p.append(document.createTextNode(after));
    } else {
      p.append(document.createTextNode(working));
    }

    if (isLastPara) {
      newEggDot = createEggDotButton(trailingDotChar || '.');
      p.append(newEggDot);
    }

    introCopyEl.append(p);
  });

  if (!triggerPlaced) {
    // Fallback if trigger coincided with stripped trailing dot
    const firstP = introCopyEl.querySelector('.intro-line');
    if (firstP) {
      firstP.innerHTML = '';
      const { wrap, btn } = createTriggerSpan(activeCopy.trigger || DEFAULT_COPY.trigger);
      firstP.append(wrap);
      newTriggerBtn = btn;
    }
  }

  triggerBtn = newTriggerBtn;
  eggDot = newEggDot;
  bindTriggerEvents(triggerBtn);
  bindEggDotEvents(eggDot);
}

// --- 4. Scattered Photo Gallery Data & State Machine (Danny Williams design) ---
const GALLERY_ROTATIONS = [-3, 4, 2, -2, -4, 3];
const STACK_ROTATIONS = [-9, 1, 9];
const PREVIEW_CLOSE_DELAY_MS = 180;
const STACK_WIDTH = 150;
const STACK_HEIGHT = 142;
const VIEWPORT_PAD = 16;

const DEFAULT_PHOTOS = [
  {
    id: 'mount-temple',
    title: 'Mount Temple',
    location: 'Alberta, Canada',
    previewSrc: './assets/mt-temple-portrait.webp',
    src: './assets/mt-temple-portrait.webp',
    alt: 'The first light touches a snowy summit above a dark forest.',
    caption: 'Mount Temple — First alpine light touching the snow-covered east ridge above Bow Valley in Alberta, Canada.',
    focalPoint: { x: 50, y: 48 }
  },
  {
    id: 'cloud-sea',
    title: 'Above the Cloud Sea',
    location: 'Stratosphere Study',
    previewSrc: './assets/cloud-sea-portrait.webp',
    src: './assets/cloud-sea-portrait.webp',
    alt: 'A golden horizon glowing over an endless sea of clouds in fine halftone.',
    caption: 'Above the Cloud Sea — Quiet halftone study of dawn breaking across an unbroken marine layer.',
    focalPoint: { x: 50, y: 50 }
  },
  {
    id: 'isle-of-skye',
    title: 'Under the Weather',
    location: 'Isle of Skye, Scotland',
    previewSrc: './assets/skye-alt-portrait.jpg',
    src: './assets/skye-alt-portrait.jpg',
    alt: 'Low clouds hang over a green ridge on the Isle of Skye.',
    caption: 'Under the Weather — Heavy Atlantic rain clouds pressing low against the Trotternish ridge on the Isle of Skye.',
    focalPoint: { x: 50, y: 52 }
  },
  {
    id: 'quiet-shore',
    title: 'Quiet Shore',
    location: 'Halftone Study',
    previewSrc: './assets/frames/coastal-drift-960.webp',
    src: './assets/frames/coastal-drift.webp',
    alt: 'Cumulus clouds drift over a pale turquoise sea and quiet white sand shore in soft halftone.',
    caption: 'Quiet Shore — Summer cumulus drifting over shallow turquoise water and pale sand rendered in screen grain.',
    focalPoint: { x: 54, y: 52 }
  },
  {
    id: 'alpine-timberline',
    title: 'Timberline Shadow',
    location: 'Canadian Rockies',
    previewSrc: './assets/frames/mount-temple-640.webp',
    src: './assets/frames/mount-temple-1280.webp',
    alt: 'Dense subalpine spruce forest below a cold blue mountain face.',
    caption: 'Timberline Shadow — Deep cobalt shadows lingering in the subalpine spruce belt while the summit catches morning rose.',
    focalPoint: { x: 28, y: 72 }
  },
  {
    id: 'highland-moor',
    title: 'Trotternish Moor',
    location: 'Scottish Highlands',
    previewSrc: './assets/frames/skye-960.webp',
    src: './assets/skye-alt.jpg',
    alt: 'Weather-worn fence posts standing in deep highland grass below basalt cliffs.',
    caption: 'Trotternish Moor — Weathered timber posts along the wind-combed moorland at the foot of the Quiraing.',
    focalPoint: { x: 76, y: 65 }
  }
];

let archivePhotos = [...DEFAULT_PHOTOS];

const stackPosition = byId('stack-position');
const stackButton = byId('stack-button');
const dialogEl = byId('photo-gallery-dialog');
const galleryStage = byId('gallery-stage');
const detailEl = byId('gallery-detail');
const detailMedia = byId('detail-media');
const detailPreviewImg = byId('detail-preview-img');
const detailFullImg = byId('detail-full-img');
const detailCaption = byId('detail-caption');
const galleryClosePos = byId('gallery-close-pos');
const galleryCloseBtn = byId('gallery-close-btn');
const framesMain = byId('frames-main');
const worksHidden = byId('works');

const preloaded = new Set();
function preloadImage(src) {
  if (!src || preloaded.has(src)) return;
  preloaded.add(src);
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
}

function getActiveSix() {
  return archivePhotos.slice(0, 6);
}

let state = {
  view: 'rest', // 'rest' | 'preview' | 'gallery' | 'detail'
  pinned: false,
  selectedId: null
};
let hoverCloseTimer = 0;
let suppressTriggerFocus = false;
let detailToken = 0;
let gallerySessionToken = 0;
let closeBtnHideTimer = 0;
let stackHideTimer = 0;
let activeGalleryAnimations = [];

function clearHoverTimer() {
  if (hoverCloseTimer) {
    clearTimeout(hoverCloseTimer);
    hoverCloseTimer = 0;
  }
}

function cancelActiveGalleryAnimations() {
  activeGalleryAnimations.forEach(a => a.cancel());
  activeGalleryAnimations = [];
}

function positionStack() {
  if (!triggerBtn) return;
  const rect = triggerBtn.getBoundingClientRect();
  const introRect = introCopyEl?.getBoundingClientRect();
  const left = Math.min(
    Math.max(Math.round(rect.left + rect.width / 2 - STACK_WIDTH / 2), VIEWPORT_PAD),
    window.innerWidth - STACK_WIDTH - VIEWPORT_PAD
  );
  // If the trigger wraps below the first line on narrow viewports, anchor above the copy block so cards don't cover text.
  const anchorTop = introRect && rect.top - introRect.top > 12
    ? introRect.top - 12
    : rect.top;
  const top = Math.max(12, Math.round(anchorTop - STACK_HEIGHT - 4));
  stackPosition.style.setProperty('--photo-stack-gallery-stack-left', `${left}px`);
  stackPosition.style.setProperty('--photo-stack-gallery-stack-top', `${top}px`);
}

function renderStackDOM() {
  const six = getActiveSix();
  stackButton.innerHTML = '';

  six.forEach((photo, index) => {
    const isPreview = index < 3;
    const slot = document.createElement('span');
    slot.className = 'photo-stack-gallery__stack__slot';
    slot.dataset.photoId = photo.id;
    if (!isPreview) slot.dataset.concealed = 'true';

    const card = document.createElement('span');
    card.className = 'photo-stack-gallery__stack__card';

    const img = document.createElement('img');
    img.src = photo.previewSrc;
    img.alt = '';
    img.width = 480;
    img.height = 640;
    img.decoding = 'async';
    img.draggable = false;
    if (photo.focalPoint) {
      img.style.objectPosition = `${photo.focalPoint.x}% ${photo.focalPoint.y}%`;
    }

    card.append(img);
    slot.append(card);
    stackButton.append(slot);
  });
}

function renderGalleryStageDOM() {
  const six = getActiveSix();
  galleryStage.innerHTML = '';

  six.forEach((photo, index) => {
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'photo-stack-gallery__gallery__slot';
    slot.dataset.photoId = photo.id;
    slot.setAttribute('aria-label', `View ${photo.title}`);
    slot.style.setProperty('--card-rotation', `${GALLERY_ROTATIONS[index] ?? 0}deg`);

    const card = document.createElement('span');
    card.className = 'photo-stack-gallery__gallery__card';

    const img = document.createElement('img');
    img.src = photo.previewSrc;
    img.alt = photo.alt;
    img.width = 480;
    img.height = 640;
    img.decoding = 'async';
    img.draggable = false;
    if (photo.focalPoint) {
      img.style.objectPosition = `${photo.focalPoint.x}% ${photo.focalPoint.y}%`;
    }

    card.append(img);
    slot.append(card);

    slot.addEventListener('pointerenter', () => preloadImage(photo.src));
    slot.addEventListener('focus', () => preloadImage(photo.src));
    slot.addEventListener('click', event => {
      event.stopPropagation();
      openPhotoDetail(photo.id);
    });

    galleryStage.append(slot);
  });
}

function showPreviewStack(pinned = false) {
  if (state.view === 'gallery' || state.view === 'detail') return;
  clearHoverTimer();
  clearTimeout(stackHideTimer);
  positionStack();
  state.view = 'preview';
  state.pinned = state.pinned || pinned;
  triggerBtn?.setAttribute('aria-expanded', 'true');
  stackPosition.hidden = false;
  stackPosition.classList.remove('no-transition');
  delete stackPosition.dataset.parked;
  delete stackPosition.dataset.returning;
  requestAnimationFrame(() => {
    stackPosition.classList.add('is-visible');
  });
  getActiveSix().forEach(p => preloadImage(p.previewSrc));
}

function hidePreviewStack() {
  if (state.view !== 'preview') return;
  clearHoverTimer();
  state.view = 'rest';
  state.pinned = false;
  stackButton.dataset.fanned = 'false';
  triggerBtn?.setAttribute('aria-expanded', 'false');
  stackPosition.classList.remove('is-visible');
  clearTimeout(stackHideTimer);
  stackHideTimer = setTimeout(() => {
    if (state.view === 'rest') stackPosition.hidden = true;
  }, 220);
}

function syncCloseButton(visible, detailMode = false) {
  clearTimeout(closeBtnHideTimer);
  if (visible) {
    galleryClosePos.hidden = false;
    galleryCloseBtn.setAttribute(
      'aria-label',
      detailMode ? 'Back to scattered photo gallery' : 'Close scattered photo gallery'
    );
    requestAnimationFrame(() => {
      galleryClosePos.classList.add('is-visible');
    });
  } else {
    galleryClosePos.classList.remove('is-visible');
    closeBtnHideTimer = setTimeout(() => {
      if (state.view === 'rest' || state.view === 'preview') {
        galleryClosePos.hidden = true;
      }
    }, 280);
  }
}

function openScatteredGallery() {
  clearHoverTimer();
  clearTimeout(stackHideTimer);
  cancelActiveGalleryAnimations();
  const token = ++gallerySessionToken;

  positionStack();
  if (stackPosition.hidden) {
    stackPosition.hidden = false;
  }

  const stackSlots = new Map(
    Array.from(stackButton.querySelectorAll('.photo-stack-gallery__stack__slot'), el => [el.dataset.photoId, el])
  );

  const firstGeom = new Map();
  stackSlots.forEach((slotEl, id) => {
    const cardEl = slotEl.querySelector('.photo-stack-gallery__stack__card') || slotEl;
    const rect = cardEl.getBoundingClientRect();
    firstGeom.set(id, {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      width: cardEl.offsetWidth || rect.width
    });
  });

  state.view = 'gallery';
  state.selectedId = null;
  root.classList.add('gallery-open');
  triggerBtn?.setAttribute('aria-expanded', 'true');
  stackPosition.dataset.parked = 'true';
  stackPosition.classList.remove('is-visible', 'no-transition');

  dialogEl.hidden = false;
  detailEl.hidden = true;
  detailEl.classList.remove('is-active');
  framesMain.inert = true;
  syncCloseButton(true, false);

  const stageSlots = Array.from(galleryStage.querySelectorAll('.photo-stack-gallery__gallery__slot'));
  stageSlots.forEach(slot => {
    delete slot.dataset.dimmed;
    delete slot.dataset.selected;
    slot.disabled = false;
  });

  requestAnimationFrame(() => {
    if (token !== gallerySessionToken || state.view !== 'gallery') return;
    dialogEl.classList.add('is-open');

    if (!reducedMotion.matches) {
      stageSlots.forEach((slotEl, idx) => {
        const id = slotEl.dataset.photoId;
        const first = firstGeom.get(id);
        const last = slotEl.getBoundingClientRect();
        const lastW = slotEl.offsetWidth || last.width;
        if (!first || !first.width || !lastW) return;

        const dx = first.cx - (last.left + last.width / 2);
        const dy = first.cy - (last.top + last.height / 2);
        const scale = first.width / lastW;

        const slotAnim = slotEl.animate(
          [
            {
              transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`,
              opacity: idx >= 3 ? 0 : 1
            },
            {
              transform: 'translate3d(0px, 0px, 0) scale(1)',
              opacity: 1
            }
          ],
          { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        activeGalleryAnimations.push(slotAnim);
        slotAnim.onfinish = () => slotAnim.cancel();

        const cardEl = slotEl.querySelector('.photo-stack-gallery__gallery__card');
        if (cardEl && cardEl.animate) {
          const fromRot = STACK_ROTATIONS[idx] ?? 0;
          const toRot = GALLERY_ROTATIONS[idx] ?? 0;
          const rotAnim = cardEl.animate(
            [
              { transform: `rotate(${fromRot}deg)` },
              { transform: `rotate(${toRot}deg)` }
            ],
            { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );
          activeGalleryAnimations.push(rotAnim);
          rotAnim.onfinish = () => rotAnim.cancel();
        }
      });
    }

    galleryCloseBtn.focus({ preventScroll: true });
  });
}

async function openPhotoDetail(photoId) {
  const tokenId = ++detailToken;
  const six = getActiveSix();
  const photoIndex = six.findIndex(p => p.id === photoId);
  if (photoIndex < 0) return;
  const photo = six[photoIndex];
  const cardRotation = GALLERY_ROTATIONS[photoIndex] ?? 0;

  const stageSlots = Array.from(galleryStage.querySelectorAll('.photo-stack-gallery__gallery__slot'));
  const selectedSlot = stageSlots.find(el => el.dataset.photoId === photoId);
  if (!selectedSlot) return;

  const fromRect = selectedSlot.getBoundingClientRect();

  detailFullImg.classList.remove('is-loaded');
  detailFullImg.removeAttribute('src');
  detailPreviewImg.removeAttribute('src');

  state.view = 'detail';
  state.selectedId = photoId;
  syncCloseButton(true, true);

  const previewUrl = selectedSlot.querySelector('img')?.currentSrc || photo.previewSrc;
  const focalPos = photo.focalPoint ? `${photo.focalPoint.x}% ${photo.focalPoint.y}%` : '50% 50%';
  detailPreviewImg.alt = photo.alt;
  detailPreviewImg.style.objectPosition = focalPos;
  detailFullImg.style.objectPosition = focalPos;
  detailCaption.textContent = photo.caption || `${photo.title}${photo.location ? ` — ${photo.location}` : ''}`;

  detailEl.style.visibility = 'hidden';
  detailEl.hidden = false;
  detailPreviewImg.src = previewUrl;

  await detailPreviewImg.decode().catch(() => {});
  if (tokenId !== detailToken || state.view !== 'detail' || state.selectedId !== photoId) return;

  stageSlots.forEach(slot => {
    slot.disabled = true;
    if (slot.dataset.photoId === photoId) {
      slot.dataset.selected = 'true';
      delete slot.dataset.dimmed;
    } else {
      slot.dataset.dimmed = 'true';
      delete slot.dataset.selected;
    }
  });

  const toRect = detailMedia.getBoundingClientRect();
  detailEl.style.visibility = '';

  if (!reducedMotion.matches && fromRect.width && toRect.width) {
    const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
    const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
    const sx = fromRect.width / toRect.width;
    const sy = fromRect.height / toRect.height;

    const anim = detailMedia.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) rotate(${cardRotation}deg)`
        },
        {
          transform: 'translate3d(0px, 0px, 0) scale(1, 1) rotate(0deg)'
        }
      ],
      { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' }
    );
    anim.onfinish = () => anim.cancel();
  }

  requestAnimationFrame(() => {
    if (tokenId === detailToken && state.view === 'detail') {
      detailEl.classList.add('is-active');
    }
  });

  if (photo.src && photo.src !== photo.previewSrc && photo.src !== previewUrl) {
    const fullLoader = new Image();
    fullLoader.decoding = 'async';
    fullLoader.src = photo.src;
    fullLoader.decode().then(() => {
      if (tokenId === detailToken && state.view === 'detail' && state.selectedId === photoId) {
        detailFullImg.src = photo.src;
        detailFullImg.classList.add('is-loaded');
      }
    }).catch(() => {
      if (
        fullLoader.complete &&
        fullLoader.naturalWidth > 0 &&
        tokenId === detailToken &&
        state.view === 'detail' &&
        state.selectedId === photoId
      ) {
        detailFullImg.src = photo.src;
        detailFullImg.classList.add('is-loaded');
      }
    });
  }
}

function clearDetailImages() {
  detailPreviewImg.removeAttribute('src');
  detailFullImg.removeAttribute('src');
  detailFullImg.classList.remove('is-loaded');
}

function closePhotoDetailToGallery() {
  if (state.view !== 'detail') return;
  detailToken++;
  const photoId = state.selectedId;
  const six = getActiveSix();
  const photoIndex = six.findIndex(p => p.id === photoId);
  const cardRotation = GALLERY_ROTATIONS[photoIndex] ?? 0;

  const stageSlots = Array.from(galleryStage.querySelectorAll('.photo-stack-gallery__gallery__slot'));
  const selectedSlot = stageSlots.find(el => el.dataset.photoId === photoId);
  const detailRect = detailMedia.getBoundingClientRect();

  state.view = 'gallery';
  state.selectedId = null;
  syncCloseButton(true, false);

  detailEl.classList.remove('is-active');
  detailEl.hidden = true;
  clearDetailImages();

  stageSlots.forEach(slot => {
    slot.disabled = false;
    delete slot.dataset.dimmed;
    delete slot.dataset.selected;
  });

  if (selectedSlot && detailRect.width && !reducedMotion.matches) {
    const last = selectedSlot.getBoundingClientRect();
    const dx = (detailRect.left + detailRect.width / 2) - (last.left + last.width / 2);
    const dy = (detailRect.top + detailRect.height / 2) - (last.top + last.height / 2);
    const sx = detailRect.width / last.width;
    const sy = detailRect.height / last.height;

    const cardEl = selectedSlot.querySelector('.photo-stack-gallery__gallery__card');
    const anim = selectedSlot.animate(
      [
        { transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` },
        { transform: 'translate3d(0px, 0px, 0) scale(1, 1)' }
      ],
      { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    activeGalleryAnimations.push(anim);
    anim.onfinish = () => anim.cancel();

    if (cardEl && cardEl.animate) {
      const rotAnim = cardEl.animate(
        [
          { transform: 'rotate(0deg)' },
          { transform: `rotate(${cardRotation}deg)` }
        ],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
      activeGalleryAnimations.push(rotAnim);
      rotAnim.onfinish = () => rotAnim.cancel();
    }
  }
}

function closeGalleryToRest() {
  if (state.view !== 'gallery' && state.view !== 'detail') return;
  detailToken++;
  cancelActiveGalleryAnimations();
  const token = ++gallerySessionToken;

  if (state.view === 'detail') {
    detailEl.classList.remove('is-active');
    detailEl.hidden = true;
    clearDetailImages();
  }

  positionStack();
  clearTimeout(stackHideTimer);
  delete stackPosition.dataset.parked;
  stackPosition.classList.remove('is-visible', 'no-transition');
  stackPosition.hidden = false;

  const stackSlots = new Map(
    Array.from(stackButton.querySelectorAll('.photo-stack-gallery__stack__slot'), el => [el.dataset.photoId, el])
  );
  const stageSlots = Array.from(galleryStage.querySelectorAll('.photo-stack-gallery__gallery__slot'));

  state.view = 'rest';
  state.pinned = false;
  state.selectedId = null;
  root.classList.remove('gallery-open');
  stackButton.dataset.fanned = 'false';
  triggerBtn?.setAttribute('aria-expanded', 'false');
  framesMain.inert = false;
  syncCloseButton(false);
  dialogEl.classList.remove('is-open');

  if (!reducedMotion.matches && stageSlots.length) {
    let completed = 0;
    const total = stageSlots.length;
    const collapseAnims = [];

    const finalizeCollapse = () => {
      if (token !== gallerySessionToken || state.view !== 'rest') return;
      stackPosition.classList.add('no-transition', 'is-visible');
      void stackPosition.offsetWidth;
      dialogEl.hidden = true;
      collapseAnims.forEach(a => a.cancel());

      requestAnimationFrame(() => {
        if (token !== gallerySessionToken || state.view !== 'rest') return;
        stackPosition.classList.remove('no-transition');
        stackPosition.classList.remove('is-visible');
        clearTimeout(stackHideTimer);
        stackHideTimer = setTimeout(() => {
          if (token === gallerySessionToken && state.view === 'rest') {
            stackPosition.hidden = true;
          }
        }, 200);
      });
    };

    stageSlots.forEach((slotEl, idx) => {
      const id = slotEl.dataset.photoId;
      const targetSlot = stackSlots.get(id);
      const targetCard = targetSlot?.querySelector('.photo-stack-gallery__stack__card') || targetSlot;
      const first = slotEl.getBoundingClientRect();
      const firstW = slotEl.offsetWidth || first.width;
      const last = targetCard?.getBoundingClientRect();
      const lastW = targetCard?.offsetWidth || last?.width || 0;

      if (!firstW || !last || !lastW) {
        completed++;
        if (completed >= total) finalizeCollapse();
        return;
      }

      const dx = (last.left + last.width / 2) - (first.left + first.width / 2);
      const dy = (last.top + last.height / 2) - (first.top + first.height / 2);
      const scale = lastW / firstW;

      const keyframes = idx < 3
        ? [
            { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 1 },
            { transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`, opacity: 1 }
          ]
        : [
            { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 1 },
            {
              transform: `translate3d(${(dx * 0.72).toFixed(2)}px, ${(dy * 0.72).toFixed(2)}px, 0) scale(${(1 + (scale - 1) * 0.72).toFixed(4)})`,
              opacity: 0,
              offset: 0.6
            },
            { transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`, opacity: 0 }
          ];

      const anim = slotEl.animate(keyframes, {
        duration: 380,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      });
      collapseAnims.push(anim);
      activeGalleryAnimations.push(anim);

      if (idx < 3) {
        const cardEl = slotEl.querySelector('.photo-stack-gallery__gallery__card');
        if (cardEl && cardEl.animate) {
          const fromRot = GALLERY_ROTATIONS[idx] ?? 0;
          const toRot = STACK_ROTATIONS[idx] ?? 0;
          const rotAnim = cardEl.animate(
            [
              { transform: `rotate(${fromRot}deg)` },
              { transform: `rotate(${toRot}deg)` }
            ],
            { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
          );
          collapseAnims.push(rotAnim);
          activeGalleryAnimations.push(rotAnim);
        }
      }

      anim.onfinish = () => {
        completed++;
        if (completed >= total) finalizeCollapse();
      };
    });
  } else {
    dialogEl.hidden = true;
    stackPosition.hidden = true;
  }

  suppressTriggerFocus = true;
  triggerBtn?.focus({ preventScroll: true });
  requestAnimationFrame(() => {
    suppressTriggerFocus = false;
  });
}

const fineHoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

function bindTriggerEvents(btn) {
  if (!btn) return;
  let lastPointerType = '';

  btn.addEventListener('pointerdown', event => {
    lastPointerType = event.pointerType || '';
  });

  btn.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') {
      stackButton.dataset.fanned = 'false';
      showPreviewStack(false);
    }
  });

  btn.addEventListener('pointerleave', () => {
    if (state.view === 'preview' && !state.pinned) {
      clearHoverTimer();
      hoverCloseTimer = setTimeout(() => hidePreviewStack(), PREVIEW_CLOSE_DELAY_MS);
    }
  });

  btn.addEventListener('focus', () => {
    if (suppressTriggerFocus) return;
    if (!fineHoverQuery.matches || lastPointerType === 'touch') return;
    if (state.view === 'rest') showPreviewStack(false);
  });

  btn.addEventListener('blur', () => {
    if (state.view === 'preview' && !state.pinned) {
      clearHoverTimer();
      hoverCloseTimer = setTimeout(() => hidePreviewStack(), PREVIEW_CLOSE_DELAY_MS);
    }
  });

  btn.addEventListener('click', () => {
    clearHoverTimer();
    const isTouchLike = lastPointerType === 'touch' || lastPointerType === 'pen' || !fineHoverQuery.matches;
    lastPointerType = '';
    if (isTouchLike) {
      openScatteredGallery();
      return;
    }
    if (state.view === 'rest') {
      showPreviewStack(true);
      stackButton.dataset.fanned = 'true';
    } else if (state.view === 'preview') {
      openScatteredGallery();
    }
  });
}

function bindEggDotEvents(dot) {
  if (!dot) return;
  let dotClicks = [];
  let tapTintTimer = 0;
  dot.addEventListener('click', () => {
    const now = performance.now();
    dotClicks = dotClicks.filter(t => now - t <= 1500);
    dotClicks.push(now);

    dot.classList.add('is-tapped');
    clearTimeout(tapTintTimer);
    tapTintTimer = setTimeout(() => dot.classList.remove('is-tapped'), 220);

    if (dotClicks.length >= 3) {
      dotClicks = [];
      openStudio();
    }
  });
}

// Initialize Copy & Gallery DOM
renderIntroCopy(activeCopy);
renderStackDOM();
renderGalleryStageDOM();

stackButton.addEventListener('pointerenter', event => {
  clearHoverTimer();
  if (event.pointerType === 'mouse') {
    stackButton.dataset.fanned = 'true';
  }
});

stackButton.addEventListener('pointerleave', () => {
  stackButton.dataset.fanned = 'false';
  if (state.view === 'preview' && !state.pinned) {
    clearHoverTimer();
    hoverCloseTimer = setTimeout(() => hidePreviewStack(), PREVIEW_CLOSE_DELAY_MS);
  }
});

stackButton.addEventListener('focus', () => {
  clearHoverTimer();
  stackButton.dataset.fanned = 'true';
});

stackButton.addEventListener('blur', () => {
  stackButton.dataset.fanned = 'false';
  if (state.view === 'preview' && !state.pinned) {
    clearHoverTimer();
    hoverCloseTimer = setTimeout(() => hidePreviewStack(), PREVIEW_CLOSE_DELAY_MS);
  }
});

stackButton.addEventListener('click', () => {
  openScatteredGallery();
});

galleryCloseBtn.addEventListener('click', () => {
  if (state.view === 'detail') {
    closePhotoDetailToGallery();
  } else if (state.view === 'gallery') {
    closeGalleryToRest();
  }
});

dialogEl.addEventListener('click', event => {
  if (
    state.view === 'detail' &&
    !detailMedia.contains(event.target) &&
    !byId('detail-meta').contains(event.target)
  ) {
    closePhotoDetailToGallery();
  }
});

document.addEventListener('pointerdown', event => {
  if (state.view === 'preview') {
    if (!triggerBtn?.contains(event.target) && !stackPosition.contains(event.target)) {
      hidePreviewStack();
    }
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (state.view === 'detail') {
      event.preventDefault();
      closePhotoDetailToGallery();
    } else if (state.view === 'gallery') {
      event.preventDefault();
      closeGalleryToRest();
    } else if (state.view === 'preview') {
      event.preventDefault();
      hidePreviewStack();
      triggerBtn?.focus({ preventScroll: true });
    }
  }
});

window.addEventListener('resize', () => {
  const nextRestY = getRestY();
  if (nextRestY !== restY) {
    restY = nextRestY;
    if (!cord.dragging) {
      cord.y = restY;
      cord.vx = 0;
      cord.vy = 0;
      cord.bowX = 0;
      renderCord();
    }
  }
  if (state.view === 'preview') positionStack();
});

// --- 5. Restrained, Password-Protected Studio Dialog (Words & Photograph) ---
const signIn = byId('sign-in');
const upload = byId('upload');
const publishButton = upload.querySelector('[type=submit]');
const lockButton = byId('sign-out');
const studioStatus = byId('studio-status');
const password = byId('studio-password');

const studioTabs = byId('studio-tabs');
const studioWorkspace = byId('studio-workspace');
const tabCopyBtn = byId('tab-copy');
const tabFrameBtn = byId('tab-frame');
const panelCopy = byId('studio-panel-copy');
const panelFrame = byId('studio-panel-frame');
const copyForm = byId('copy-form');
const copyTextInput = byId('copy-text');
const copyTriggerInput = byId('copy-trigger');
const useSelectionBtn = byId('use-selection-btn');
const copyResetBtn = byId('copy-reset');

const uploadImageInput = byId('upload-image');
const uploadFileDrop = byId('upload-file-drop');
const uploadFileThumb = byId('upload-file-thumb');
const uploadFilePreview = byId('upload-file-preview');
const uploadFileName = byId('upload-file-name');
const uploadFileHint = byId('upload-file-hint');
const uploadFileClear = byId('upload-file-clear');

let activeStudioTab = 'copy';
let token = '';
let sessionTimer;
let signInRequest;
let previewObjectUrl = '';

function setStudioStatus(message = '', tone = 'neutral') {
  studioStatus.textContent = message;
  studioStatus.dataset.tone = tone;
}

function formatFileBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function syncUploadFileUI() {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = '';
  }
  const file = uploadImageInput?.files?.[0];
  if (!file) {
    uploadFileThumb.hidden = true;
    uploadFilePreview.removeAttribute('src');
    uploadFileName.textContent = 'Choose an image';
    uploadFileHint.textContent = 'JPEG, PNG, WebP or AVIF · up to 4 MB';
    uploadFileClear.hidden = true;
    return;
  }
  previewObjectUrl = URL.createObjectURL(file);
  uploadFilePreview.src = previewObjectUrl;
  uploadFileThumb.hidden = false;
  uploadFileName.textContent = file.name;
  uploadFileHint.textContent = formatFileBytes(file.size);
  uploadFileClear.hidden = false;
}

if (uploadImageInput) {
  uploadImageInput.addEventListener('change', syncUploadFileUI);
  uploadFileClear.addEventListener('click', () => {
    uploadImageInput.value = '';
    syncUploadFileUI();
  });
  uploadFileDrop.addEventListener('dragover', event => {
    event.preventDefault();
    uploadFileDrop.classList.add('is-dragover');
  });
  uploadFileDrop.addEventListener('dragleave', () => {
    uploadFileDrop.classList.remove('is-dragover');
  });
  uploadFileDrop.addEventListener('drop', event => {
    event.preventDefault();
    uploadFileDrop.classList.remove('is-dragover');
    if (event.dataTransfer?.files?.length) {
      uploadImageInput.files = event.dataTransfer.files;
      syncUploadFileUI();
    }
  });
}

function autoSizeCopyTextarea() {
  if (!copyTextInput) return;
  copyTextInput.style.height = 'auto';
  const nextHeight = Math.max(148, copyTextInput.scrollHeight + 4);
  copyTextInput.style.height = `${nextHeight}px`;
}

copyTextInput.addEventListener('input', () => {
  autoSizeCopyTextarea();
  if (studioStatus.dataset.tone === 'error') setStudioStatus('');
});
copyTriggerInput.addEventListener('input', () => {
  if (studioStatus.dataset.tone === 'error') setStudioStatus('');
});

function setStudioTab(tab) {
  activeStudioTab = tab;
  const isCopy = tab === 'copy';
  tabCopyBtn.setAttribute('aria-selected', String(isCopy));
  tabFrameBtn.setAttribute('aria-selected', String(!isCopy));
  panelCopy.hidden = !isCopy;
  panelFrame.hidden = isCopy;
  setStudioStatus('');

  if (isCopy) {
    requestAnimationFrame(autoSizeCopyTextarea);
  } else if (!apiBase) {
    setStudioStatus('Local preview mode — connect FRAMES_API_URL to publish online.');
    publishButton.disabled = true;
  } else {
    publishButton.disabled = false;
  }
}

tabCopyBtn.addEventListener('click', () => setStudioTab('copy'));
tabFrameBtn.addEventListener('click', () => setStudioTab('frame'));

function unlockStudioUI() {
  signIn.hidden = true;
  studioTabs.hidden = false;
  studioWorkspace.hidden = false;
  lockButton.hidden = false;
  copyTextInput.value = activeCopy.text;
  copyTriggerInput.value = activeCopy.trigger;
  setStudioTab('copy');
  requestAnimationFrame(() => {
    autoSizeCopyTextarea();
    copyTextInput.focus();
  });
}

function syncSelectionButtonState() {
  const start = copyTextInput.selectionStart ?? 0;
  const end = copyTextInput.selectionEnd ?? 0;
  const selected = copyTextInput.value.slice(start, end).trim();
  useSelectionBtn.classList.toggle('is-ready', Boolean(selected && !selected.includes('\n')));
}

copyTextInput.addEventListener('select', syncSelectionButtonState);
copyTextInput.addEventListener('keyup', syncSelectionButtonState);
copyTextInput.addEventListener('mouseup', syncSelectionButtonState);

useSelectionBtn.addEventListener('click', () => {
  const start = copyTextInput.selectionStart ?? 0;
  const end = copyTextInput.selectionEnd ?? 0;
  const selected = copyTextInput.value.slice(start, end).trim().replace(/[.。,，;；!！?？]+$/, '');
  if (!selected || selected.includes('\n')) {
    setStudioStatus('Highlight a word or phrase inside the lines first.', 'error');
    return;
  }
  copyTriggerInput.value = selected;
  useSelectionBtn.classList.remove('is-ready');
  setStudioStatus(`Trigger set to “${selected}”.`, 'ok');
});

copyForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!token) {
    lockStudio('Unlock Studio with your password first.');
    return;
  }
  const text = copyTextInput.value.trim();
  const trigger = copyTriggerInput.value.trim();
  if (!text || !trigger || !text.includes(trigger)) {
    setStudioStatus('The album trigger phrase must appear inside the lines above.', 'error');
    return;
  }

  renderIntroCopy({ text, trigger });
  try {
    localStorage.setItem(COPY_STORAGE_KEY, JSON.stringify({ text, trigger }));
  } catch {}

  if (apiBase && token !== 'local-preview') {
    try {
      await request('/copy', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ text, trigger })
      });
    } catch (error) {
      if (error.status === 401) {
        lockStudio('Session expired. Unlock Studio to continue.');
        return;
      }
    }
  }

  setStudioStatus('Lines updated.', 'ok');
});

copyResetBtn.addEventListener('click', () => {
  if (!token) return;
  copyTextInput.value = DEFAULT_COPY.text;
  copyTriggerInput.value = DEFAULT_COPY.trigger;
  autoSizeCopyTextarea();
  renderIntroCopy(DEFAULT_COPY);
  try {
    localStorage.removeItem(COPY_STORAGE_KEY);
  } catch {}
  setStudioStatus('Restored default lines.', 'ok');
});

function toGalleryEntry(frame) {
  const url = `${apiBase}/images/${encodeURIComponent(frame.id)}`;
  return {
    id: String(frame.id),
    title: frame.title,
    location: frame.location || '',
    previewSrc: `${url}/thumb`,
    src: `${url}/full`,
    alt: frame.alt,
    caption: `${frame.title}${frame.location ? ` (${frame.location})` : ''} — ${frame.alt}`,
    focalPoint: { x: 50, y: 50 },
    remote: true
  };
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
  try {
    const { frames, copy } = await request('/frames');
    if (
      copy?.text &&
      copy?.trigger &&
      copy.text.includes(copy.trigger) &&
      !localStorage.getItem(COPY_STORAGE_KEY)
    ) {
      renderIntroCopy(copy);
    }
    const known = new Set(archivePhotos.map(p => p.id));
    const additions = frames.filter(frame => !known.has(String(frame.id))).map(toGalleryEntry);
    if (additions.length) {
      archivePhotos = [...additions, ...archivePhotos];
      renderStackDOM();
      renderGalleryStageDOM();
    }
  } catch (err) {
    console.warn('Could not load remote frames:', err);
  }
}

function lockStudio(message = '') {
  clearTimeout(sessionTimer);
  token = '';
  upload.reset();
  syncUploadFileUI();
  publishButton.disabled = lockButton.disabled = false;
  studioTabs.hidden = true;
  studioWorkspace.hidden = true;
  lockButton.hidden = true;
  signIn.hidden = false;
  setStudioStatus(message, message ? 'error' : 'neutral');
  if (studio.open) password.focus();
}

function openStudio() {
  if (!studio.showModal) return;
  if (token) {
    unlockStudioUI();
  } else {
    lockStudio();
  }
  studio.showModal();
  if (!token) {
    requestAnimationFrame(() => password.focus());
  }
}

studio.addEventListener('close', () => {
  signInRequest?.abort();
  signIn.reset();
  lockStudio();
});

lockButton.addEventListener('click', () => lockStudio());

signIn.addEventListener('submit', async event => {
  event.preventDefault();
  const supplied = password.value;
  if (!supplied) return;

  if (!apiBase) {
    const isLocalPreview = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    if (!isLocalPreview) {
      setStudioStatus('The publishing service has yet to be connected.', 'error');
      signIn.reset();
      return;
    }
    token = 'local-preview';
    signIn.reset();
    unlockStudioUI();
    return;
  }

  const submit = signIn.querySelector('button');
  const attempt = new AbortController();
  signInRequest = attempt;
  submit.disabled = true;
  setStudioStatus('Unlocking…');
  try {
    const session = await request('/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: supplied }),
      signal: attempt.signal
    });
    if (attempt.signal.aborted || !studio.open) return;
    token = session.token;
    sessionTimer = setTimeout(() => lockStudio('Session expired. Unlock Studio to continue.'), session.expiresIn * 1000);
    unlockStudioUI();
  } catch (error) {
    if (!attempt.signal.aborted) {
      setStudioStatus(error.status ? error.message : 'Studio could not be reached. Try again.', 'error');
    }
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
    context.fillStyle = '#0d0d0d';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.91, 0.82]) {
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
  setStudioStatus('Preparing photograph…');
  try {
    const file = byId('upload-image').files[0];
    const form = new FormData();
    for (const field of ['title', 'location', 'alt']) form.set(field, byId(`upload-${field}`).value.trim());
    form.set('image', await prepareFile(file), 'photograph');
    if (session !== token) return;
    setStudioStatus('Publishing…');
    const { frame } = await request('/frames', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session}` },
      body: form
    });
    const entry = toGalleryEntry(frame);
    if (!archivePhotos.some(p => p.id === entry.id)) {
      archivePhotos.unshift(entry);
      renderStackDOM();
      renderGalleryStageDOM();
    }
    if (session === token) {
      upload.reset();
      syncUploadFileUI();
      setStudioStatus('Published to the archive.', 'ok');
    }
  } catch (error) {
    if (session !== token) return;
    if (error.status === 401) lockStudio('Session expired. Unlock Studio to continue.');
    else setStudioStatus(error.message || 'Publishing failed. Try again.', 'error');
  } finally {
    if (session === token) publishButton.disabled = lockButton.disabled = false;
  }
});

if (apiBase && worksHidden) {
  loadPhotos();
}
