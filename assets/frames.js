import * as framesConfig from './frames-config.js?v=0f3876bd93';

const { apiBase, studioFeatures = {} } = framesConfig;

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

function triggerThemeSwitch(originX = 20, originY = 0, onReady = null) {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  if (!document.startViewTransition || reducedMotion.matches) {
    applyTheme(next);
    if (onReady) onReady();
    return;
  }
  const x = Math.max(0, originX);
  const y = Math.max(0, originY);
  const vw = Math.max(window.innerWidth, root.clientWidth);
  const vh = Math.max(window.innerHeight, root.clientHeight);
  const far = Math.ceil(Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y))) + 8;

  root.classList.add('theme-switching');
  let vt;
  try {
    vt = document.startViewTransition(() => applyTheme(next));
  } catch {
    root.classList.remove('theme-switching');
    applyTheme(next);
    if (onReady) onReady();
    return;
  }
  vt.ready.then(() => {
    if (onReady) onReady();
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 640, easing: 'cubic-bezier(.3,.6,.2,1)', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => {
    if (onReady) onReady();
  });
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
        safelight.classList.add('is-active');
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
      setTimeout(() => {
        if (!cord.holdStart) safelight.classList.remove('is-active');
      }, 340);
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
  if (safelight.classList.contains('is-active')) {
    safelight.style.transition = 'opacity 0.35s ease-out';
    safelight.style.opacity = '0';
    setTimeout(() => {
      if (!cord.holdStart) safelight.classList.remove('is-active');
    }, 360);
  }

  if (wasArmed && studio.showModal) {
    cord.vy = -2.2;
    openStudio(lampHandle);
    wakeCord();
  } else if (wasClick) {
    cord.vy = 5.4;
    cord.vx = 0.45;
    triggerThemeSwitch(20, 0, wakeCord);
  } else if (pulledEnough) {
    cord.vy = -2.6;
    triggerThemeSwitch(20, 0, wakeCord);
  } else {
    wakeCord();
  }
}

lampHandle.addEventListener('pointerup', releaseCord);
lampHandle.addEventListener('pointercancel', releaseCord);
lampHandle.addEventListener('lostpointercapture', releaseCord);
lampHandle.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    cord.vy = 5.2;
    cord.vx = 0.4;
    triggerThemeSwitch(20, 0, wakeCord);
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

function normalizeCopyTrigger(text, trigger) {
  const cleanText = text.trim();
  const cleanTrigger = trigger.trim();
  if (!cleanText || !cleanTrigger) return { text: cleanText, trigger: cleanTrigger };
  const paragraphs = cleanText.split(/\n\s*\n|\n/).map(line => line.trim()).filter(Boolean);
  if (!paragraphs.length) return { text: cleanText, trigger: cleanTrigger };
  const lastIdx = paragraphs.length - 1;
  const lastPara = paragraphs[lastIdx];
  const hasTrailingDot = /[.。]$/.test(lastPara);
  if (!hasTrailingDot) return { text: cleanText, trigger: cleanTrigger };

  const bodyWithoutLastDot = paragraphs
    .map((p, idx) => (idx === lastIdx ? p.slice(0, -1) : p))
    .join('\n');
  if (!bodyWithoutLastDot.includes(cleanTrigger) && /[.。]$/.test(cleanTrigger)) {
    const stripped = cleanTrigger.slice(0, -1).trim();
    if (stripped && bodyWithoutLastDot.includes(stripped)) {
      return { text: cleanText, trigger: stripped };
    }
  }
  return { text: cleanText, trigger: cleanTrigger };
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

    let matchPhrase = '';
    if (!triggerPlaced && activeCopy.trigger) {
      if (working.includes(activeCopy.trigger)) {
        matchPhrase = activeCopy.trigger;
      } else if (isLastPara && trailingDotChar && paraText.includes(activeCopy.trigger) && /[.。]$/.test(activeCopy.trigger)) {
        const core = activeCopy.trigger.slice(0, -1);
        if (core && working.includes(core)) {
          matchPhrase = core;
        }
      }
    }

    if (matchPhrase) {
      const idx = working.indexOf(matchPhrase);
      const before = working.slice(0, idx);
      const after = working.slice(idx + matchPhrase.length);
      if (before) p.append(document.createTextNode(before));
      const { wrap, btn } = createTriggerSpan(matchPhrase);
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
    // Preserve all paragraph text and trailing eggDot; append a non-destructive trigger on the first paragraph.
    const firstP = introCopyEl.querySelector('.intro-line');
    if (firstP) {
      const { wrap, btn } = createTriggerSpan(activeCopy.trigger || DEFAULT_COPY.trigger);
      const existingEgg = firstP.querySelector('#egg-dot');
      if (existingEgg) {
        firstP.insertBefore(document.createTextNode(' '), existingEgg);
        firstP.insertBefore(wrap, existingEgg);
      } else {
        firstP.append(document.createTextNode(' '), wrap);
      }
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

let archivePhotos = [];
let loadingArchiveChanges;

const stackPosition = byId('stack-position');
const stackButton = byId('stack-button');
const dialogEl = byId('photo-gallery-dialog');
const galleryContainer = byId('gallery-container');
const galleryStage = byId('gallery-stage');
const galleryEmpty = byId('gallery-empty');
const detailEl = byId('gallery-detail');
const detailMedia = byId('detail-media');
const detailPreviewImg = byId('detail-preview-img');
const detailFullImg = byId('detail-full-img');
const detailCaption = byId('detail-caption');
const detailNav = byId('detail-nav');
const detailPrevBtn = byId('detail-prev');
const detailNextBtn = byId('detail-next');
const detailCounter = byId('detail-counter');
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

function getPreviewPhotos() {
  return archivePhotos.slice(0, 6);
}

function getCardRotation(index) {
  return GALLERY_ROTATIONS[index % GALLERY_ROTATIONS.length] ?? 0;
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
  const preview = getPreviewPhotos();
  stackButton.dataset.count = String(Math.min(preview.length, 3));
  stackButton.innerHTML = '';

  preview.forEach((photo, index) => {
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

function getPhotoAspect(photo) {
  return photo?.width > 0 && photo?.height > 0 ? photo.width / photo.height : 4 / 3;
}

function renderGalleryStageDOM() {
  const count = archivePhotos.length;
  const isOverflow = count > 6;
  if (count > 0) galleryStage.dataset.count = String(count);
  else delete galleryStage.dataset.count;
  if (isOverflow) galleryStage.dataset.overflow = 'true';
  else delete galleryStage.dataset.overflow;
  if (galleryEmpty) galleryEmpty.hidden = count > 0;

  galleryStage.innerHTML = '';

  archivePhotos.forEach(photo => {
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'photo-stack-gallery__gallery__slot';
    slot.dataset.photoId = photo.id;
    slot.setAttribute('aria-label', photo.title ? `View ${photo.title}` : 'View photograph');
    slot.style.setProperty('--photo-aspect', String(getPhotoAspect(photo)));
    if (state.view === 'detail') {
      slot.disabled = true;
      slot.dataset[photo.id === state.selectedId ? 'selected' : 'dimmed'] = 'true';
    }

    const card = document.createElement('span');
    card.className = 'photo-stack-gallery__gallery__card';

    const img = document.createElement('img');
    img.src = photo.previewSrc;
    img.alt = photo.alt;
    if (photo.width && photo.height) {
      img.width = photo.width;
      img.height = photo.height;
    }
    img.decoding = 'async';
    img.draggable = false;
    img.addEventListener('load', () => {
      if (img.naturalWidth && img.naturalHeight) {
        const naturalAspect = img.naturalWidth / img.naturalHeight;
        if (!photo.width || !photo.height || Math.abs(naturalAspect - getPhotoAspect(photo)) > 0.01) {
          photo.width = img.naturalWidth;
          photo.height = img.naturalHeight;
          slot.style.setProperty('--photo-aspect', String(naturalAspect));
        }
      }
    }, { once: true });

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
  if (state.view === 'detail') syncDetailNav(archivePhotos.findIndex(photo => photo.id === state.selectedId));
}

function showPreviewStack(pinned = false) {
  if (state.view === 'gallery' || state.view === 'detail' || !archivePhotos.length) return;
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
  getPreviewPhotos().forEach(p => preloadImage(p.previewSrc));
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
    stackPosition.classList.add('no-transition', 'is-visible');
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
  stackPosition.hidden = true;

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

    if (!reducedMotion.matches) {
      // Read all destination rects in one batch before mutating styles or creating animations
      const lastRects = stageSlots.map(slotEl => {
        const rect = slotEl.getBoundingClientRect();
        return {
          cx: rect.left + rect.width / 2,
          cy: rect.top + rect.height / 2,
          width: slotEl.offsetWidth || rect.width
        };
      });

      const fallbackOrigin = firstGeom.values().next().value;
      stageSlots.forEach((slotEl, idx) => {
        const id = slotEl.dataset.photoId;
        const first = firstGeom.get(id) || fallbackOrigin;
        const last = lastRects[idx];
        if (!first || !first.width || !last.width) return;

        const dx = first.cx - last.cx;
        const dy = first.cy - last.cy;
        const scale = first.width / last.width;
        const fromRot = STACK_ROTATIONS[idx] ?? 0;

        const slotAnim = slotEl.animate(
          [
            {
              transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotate(${fromRot}deg)`,
              opacity: idx >= 3 ? 0 : 1
            },
            {
              transform: 'translate3d(0px, 0px, 0) scale(1) rotate(0deg)',
              opacity: 1
            }
          ],
          { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        activeGalleryAnimations.push(slotAnim);
        slotAnim.onfinish = () => slotAnim.cancel();
      });
    }

    dialogEl.classList.add('is-open');
    galleryCloseBtn.focus({ preventScroll: true });
  });
}

function syncDetailNav(photoIndex) {
  if (!detailNav || !detailCounter) return;
  const total = archivePhotos.length;
  detailNav.hidden = total <= 1;
  detailCounter.textContent = `${photoIndex + 1} / ${total}`;
}

function openPhotoDetail(photoId, { animateFromSlot = true } = {}) {
  const tokenId = ++detailToken;
  const photoIndex = archivePhotos.findIndex(p => p.id === photoId);
  if (photoIndex < 0) return;
  const photo = archivePhotos[photoIndex];

  const stageSlots = Array.from(galleryStage.querySelectorAll('.photo-stack-gallery__gallery__slot'));
  const selectedSlot = stageSlots.find(el => el.dataset.photoId === photoId);
  if (!selectedSlot) return;

  if (!animateFromSlot) {
    selectedSlot.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  const fromRect = animateFromSlot ? selectedSlot.getBoundingClientRect() : null;

  detailFullImg.classList.remove('is-loaded');
  detailFullImg.removeAttribute('src');

  state.view = 'detail';
  state.selectedId = photoId;
  syncCloseButton(true, true);
  syncDetailNav(photoIndex);

  const previewUrl = selectedSlot.querySelector('img')?.currentSrc || photo.previewSrc;
  detailMedia.style.setProperty('--photo-aspect', String(getPhotoAspect(photo)));
  detailPreviewImg.alt = photo.alt;
  if (detailPreviewImg.src !== previewUrl) {
    detailPreviewImg.src = previewUrl;
  }
  detailCaption.textContent = photo.caption;
  detailCaption.hidden = !photo.caption;

  detailEl.hidden = false;
  const toRect = detailMedia.getBoundingClientRect();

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

  if (animateFromSlot && !reducedMotion.matches && fromRect?.width && toRect.width) {
    const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
    const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
    const sx = fromRect.width / toRect.width;
    const sy = fromRect.height / toRect.height;

    const anim = detailMedia.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
        },
        {
          transform: 'translate3d(0px, 0px, 0) scale(1, 1)'
        }
      ],
      { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    activeGalleryAnimations.push(anim);
    anim.onfinish = () => anim.cancel();
  }

  requestAnimationFrame(() => {
    if (tokenId === detailToken && state.view === 'detail') {
      detailEl.classList.add('is-active');
    }
  });

  if (archivePhotos.length > 1) {
    const nextPhoto = archivePhotos[(photoIndex + 1) % archivePhotos.length];
    const prevPhoto = archivePhotos[(photoIndex - 1 + archivePhotos.length) % archivePhotos.length];
    preloadImage(nextPhoto.src);
    preloadImage(prevPhoto.src);
  }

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

function stepPhotoDetail(delta) {
  if (state.view !== 'detail' || archivePhotos.length <= 1) return;
  const idx = archivePhotos.findIndex(p => p.id === state.selectedId);
  if (idx < 0) return;
  const nextIdx = (idx + delta + archivePhotos.length) % archivePhotos.length;
  openPhotoDetail(archivePhotos[nextIdx].id, { animateFromSlot: false });
}

function clearDetailImages() {
  detailFullImg.removeAttribute('src');
  detailFullImg.classList.remove('is-loaded');
}

function closePhotoDetailToGallery() {
  if (state.view !== 'detail') return;
  detailToken++;
  const photoId = state.selectedId;

  const stageSlots = Array.from(galleryStage.querySelectorAll('.photo-stack-gallery__gallery__slot'));
  const selectedSlot = stageSlots.find(el => el.dataset.photoId === photoId);
  const detailRect = detailMedia.getBoundingClientRect();
  const lastRect = selectedSlot?.getBoundingClientRect();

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

  if (selectedSlot && lastRect && detailRect.width && !reducedMotion.matches) {
    const dx = (detailRect.left + detailRect.width / 2) - (lastRect.left + lastRect.width / 2);
    const dy = (detailRect.top + detailRect.height / 2) - (lastRect.top + lastRect.height / 2);
    const sx = detailRect.width / lastRect.width;
    const sy = detailRect.height / lastRect.height;

    const anim = selectedSlot.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
        },
        {
          transform: 'translate3d(0px, 0px, 0) scale(1, 1)'
        }
      ],
      { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    activeGalleryAnimations.push(anim);
    anim.onfinish = () => anim.cancel();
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
  stackPosition.classList.add('no-transition', 'is-visible');
  stackPosition.hidden = false;

  const stackSlots = new Map(
    Array.from(stackButton.querySelectorAll('.photo-stack-gallery__stack__slot'), el => [el.dataset.photoId, el])
  );
  const stageSlots = Array.from(galleryStage.querySelectorAll('.photo-stack-gallery__gallery__slot'));

  // Batch all geometry reads at true scale(1) before hiding stackPosition or mutating DOM classes
  const fallbackTarget = stackSlots.values().next().value;
  const fallbackCard = fallbackTarget?.querySelector('.photo-stack-gallery__stack__card') || fallbackTarget;
  const fallbackLast = fallbackCard?.getBoundingClientRect();
  const fallbackLastW = fallbackCard?.offsetWidth || fallbackLast?.width || 0;
  const collapseMetrics = !reducedMotion.matches && stageSlots.length
    ? stageSlots.map((slotEl, idx) => {
        const id = slotEl.dataset.photoId;
        const targetSlot = stackSlots.get(id);
        const targetCard = targetSlot?.querySelector('.photo-stack-gallery__stack__card') || targetSlot;
        const first = slotEl.getBoundingClientRect();
        const firstW = slotEl.offsetWidth || first.width;
        const last = targetCard ? targetCard.getBoundingClientRect() : fallbackLast;
        const lastW = targetCard ? (targetCard.offsetWidth || last?.width || 0) : fallbackLastW;
        return { slotEl, idx, first, firstW, last, lastW };
      })
    : [];

  stackPosition.classList.remove('is-visible', 'no-transition');
  stackPosition.hidden = true;

  state.view = 'rest';
  state.pinned = false;
  state.selectedId = null;
  root.classList.remove('gallery-open');
  stackButton.dataset.fanned = 'false';
  triggerBtn?.setAttribute('aria-expanded', 'false');
  framesMain.inert = false;
  syncCloseButton(false);
  dialogEl.classList.remove('is-open');

  if (collapseMetrics.length) {
    let completed = 0;
    const total = collapseMetrics.length;
    const collapseAnims = [];

    const finalizeCollapse = () => {
      if (token !== gallerySessionToken || state.view !== 'rest') return;
      dialogEl.hidden = true;
      stackPosition.hidden = true;
      collapseAnims.forEach(a => a.cancel());
    };

    collapseMetrics.forEach(({ slotEl, idx, first, firstW, last, lastW }) => {
      if (!firstW || !last || !lastW) {
        completed++;
        if (completed >= total) finalizeCollapse();
        return;
      }

      const dx = (last.left + last.width / 2) - (first.left + first.width / 2);
      const dy = (last.top + last.height / 2) - (first.top + first.height / 2);
      const scale = lastW / firstW;
      const deltaRot = STACK_ROTATIONS[idx] ?? 0;

      const keyframes = idx < 3
        ? [
            {
              transform: 'translate3d(0px, 0px, 0) scale(1) rotate(0deg)',
              opacity: 1
            },
            {
              transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotate(${deltaRot}deg)`,
              opacity: 1,
              offset: 0.74
            },
            {
              transform: `translate3d(${dx.toFixed(2)}px, ${(dy + 2).toFixed(2)}px, 0) scale(${(scale * 0.96).toFixed(4)}) rotate(${deltaRot}deg)`,
              opacity: 0
            }
          ]
        : [
            {
              transform: 'translate3d(0px, 0px, 0) scale(1) rotate(0deg)',
              opacity: 1
            },
            {
              transform: `translate3d(${(dx * 0.74).toFixed(2)}px, ${(dy * 0.74).toFixed(2)}px, 0) scale(${(1 + (scale - 1) * 0.74).toFixed(4)}) rotate(${(deltaRot * 0.74).toFixed(2)}deg)`,
              opacity: 0,
              offset: 0.56
            },
            {
              transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotate(${deltaRot}deg)`,
              opacity: 0
            }
          ];

      const anim = slotEl.animate(keyframes, {
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      });
      collapseAnims.push(anim);
      activeGalleryAnimations.push(anim);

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
    if (isTouchLike || !archivePhotos.length) {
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
      openStudio(dot);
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

detailPrevBtn?.addEventListener('click', event => {
  event.stopPropagation();
  stepPhotoDetail(-1);
});

detailNextBtn?.addEventListener('click', event => {
  event.stopPropagation();
  stepPhotoDetail(1);
});

let detailSwipe = null;
detailMedia.addEventListener('pointerdown', event => {
  if (!event.isPrimary || state.view !== 'detail') return;
  detailSwipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
detailMedia.addEventListener('pointerup', event => {
  if (!detailSwipe || event.pointerId !== detailSwipe.id) return;
  const dx = event.clientX - detailSwipe.x;
  const dy = event.clientY - detailSwipe.y;
  detailSwipe = null;
  if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.3) {
    stepPhotoDetail(dx < 0 ? 1 : -1);
  }
});
detailMedia.addEventListener('pointercancel', () => {
  detailSwipe = null;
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
  if (studio.open) return;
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
  } else if (state.view === 'detail' && event.key === 'ArrowLeft') {
    event.preventDefault();
    stepPhotoDetail(-1);
  } else if (state.view === 'detail' && event.key === 'ArrowRight') {
    event.preventDefault();
    stepPhotoDetail(1);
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

// --- 5. Studio workbench ---
const signIn = byId('sign-in');
const unlockButton = signIn.querySelector('button');
const password = byId('studio-password');
const studioStatus = byId('studio-status');
const studioScroll = byId('studio-scroll');
const studioTabs = byId('studio-tabs');
const studioWorkspace = byId('studio-workspace');
const studioConfirm = byId('studio-confirm');
const confirmButton = byId('studio-confirm-action');
const studioSections = {
  frame: { tab: byId('tab-frame'), panel: byId('studio-panel-frame') },
  archive: { tab: byId('tab-archive'), panel: byId('studio-panel-archive') },
  copy: { tab: byId('tab-copy'), panel: byId('studio-panel-copy') }
};

const copyForm = byId('copy-form');
const copySubmitBtn = copyForm.querySelector('[type=submit]');
const copyTextInput = byId('copy-text');
const copyTriggerInput = byId('copy-trigger');
const copyTriggerHint = byId('copy-trigger-hint');
const copyPreview = byId('copy-preview');
const useSelectionBtn = byId('use-selection-btn');
const copyResetBtn = byId('copy-reset');

const upload = byId('upload');
const publishButton = upload.querySelector('[type=submit]');
const uploadImageInput = byId('upload-image');
const uploadReplacement = byId('upload-replacement');
const uploadFileDrop = byId('upload-file-drop');
const uploadFileClear = byId('upload-file-clear');
const uploadChoose = byId('upload-choose');
const uploadAdd = byId('upload-add');
const uploadQueueTools = byId('upload-queue-tools');
const uploadViewPublished = byId('upload-view-published');
const uploadRemove = byId('upload-remove');
const uploadRemoveAction = uploadRemove.parentElement;
const uploadPreview = byId('upload-preview');
const uploadPreviewImage = byId('upload-preview-img');
const uploadImageUnavailable = byId('upload-image-unavailable');
const uploadEmpty = byId('upload-empty');
const uploadEmptyMessage = byId('upload-empty-message');
const uploadPreviewName = byId('upload-preview-name');
const uploadPreviewStatus = byId('upload-preview-status');
const uploadFileHint = byId('upload-file-hint');
const uploadIssues = byId('upload-issues');
const uploadSelection = byId('upload-selection');
const uploadSummary = byId('upload-summary');
const uploadQueueEl = byId('upload-queue');
const uploadDetailsEl = byId('upload-details');
const uploadDetailsHint = byId('upload-details-hint');
const uploadMetadata = ['title', 'location', 'alt'].map(field => [field, byId('upload-' + field)]);
const uploadStop = byId('upload-stop');
const uploadProgress = byId('upload-progress');
const uploadProgressText = byId('upload-progress-text');
const uploadMeter = byId('upload-meter');

const studioArchiveTitle = byId('studio-archive-title');
const studioArchiveCount = byId('studio-archive-count');
const studioArchiveEmpty = byId('studio-archive-empty');
const studioArchiveList = byId('studio-archive-list');
const studioArchiveRetry = byId('studio-archive-retry');
const studioArchiveLayout = byId('studio-archive-layout');
const studioArchiveSelection = byId('studio-archive-selection');
const studioArchiveImage = byId('studio-archive-image');
const studioArchiveUnavailable = byId('studio-archive-unavailable');
const studioArchiveBack = byId('studio-archive-back');
const studioArchivePhotoTitle = byId('studio-archive-photo-title');
const studioArchiveCaption = byId('studio-archive-caption');
const studioArchiveEdit = byId('studio-archive-edit');
const studioArchiveEditor = byId('studio-archive-editor');
const archiveDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

let activeStudioTab = 'frame';
let studioOpener;
let token = '';
let sessionTimer;
let sessionExpired = false;
let resumeStudioDrafts = false;
let signInRequest;
let studioBusy = false;
let confirmStudioAction;
let uploadFiles = [];
let uploadBatch;
let uploadPaused = false;
let selectedUpload;
let replacingUpload;
let sampleQueueLoaded = false;
let archiveState = apiBase ? 'loading' : 'ready';
let selectedArchiveId;
let lastPublishedId;
let editingFrame;
const studioMessages = {};

function updateStudioStatus() {
  const status = studioMessages[token ? activeStudioTab : 'unlock'];
  const message = status?.message || '';
  if (studioStatus.textContent !== message) studioStatus.textContent = message;
  studioStatus.dataset.tone = status?.tone || 'neutral';
}

function setStudioStatus(message = '', tone = 'neutral', section = token ? activeStudioTab : 'unlock') {
  studioMessages[section] = { message, tone };
  updateStudioStatus();
}

function animateStudioContent(element, distance = 10, duration = 190) {
  if (!studio.open || reducedMotion.matches || !element.animate) return;
  for (const animation of element.getAnimations()) {
    if (animation.id === 'studio-content-entry') animation.cancel();
  }
  element.animate([
    { opacity: 0.18, transform: `translateY(${distance}px)` },
    { opacity: 1, transform: 'translateY(0)' }
  ], { duration, easing: 'cubic-bezier(0.22, 0.68, 0.25, 1)' }).id = 'studio-content-entry';
}

function setStudioTab(section) {
  const changed = section !== activeStudioTab;
  if (changed) studioScroll.scrollTop = 0;
  activeStudioTab = section;
  for (const [name, { tab, panel }] of Object.entries(studioSections)) {
    const active = name === section;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    panel.hidden = !active;
  }
  updateStudioStatus();
  if (changed && signIn.hidden) animateStudioContent(studioSections[section].panel);
}

const studioTabNames = Object.keys(studioSections);
for (const name of studioTabNames) {
  studioSections[name].tab.addEventListener('click', () => setStudioTab(name));
}
studioTabs.addEventListener('keydown', event => {
  if (event.target.getAttribute('role') !== 'tab') return;
  const last = studioTabNames.length - 1;
  let index = studioTabNames.indexOf(activeStudioTab);
  if (event.key === 'ArrowRight') index = index === last ? 0 : index + 1;
  else if (event.key === 'ArrowLeft') index = index === 0 ? last : index - 1;
  else if (event.key === 'Home') index = 0;
  else if (event.key === 'End') index = last;
  else return;
  event.preventDefault();
  setStudioTab(studioTabNames[index]);
  studioSections[activeStudioTab].tab.focus();
});

function askStudioConfirmation(title, message, actionLabel, action, { danger = false, thumbnail } = {}) {
  byId('studio-confirm-title').textContent = title;
  byId('studio-confirm-message').textContent = message;
  confirmButton.textContent = actionLabel;
  confirmButton.classList.toggle('studio-danger', danger);
  const image = byId('studio-confirm-image');
  image.hidden = !thumbnail;
  if (thumbnail) image.src = thumbnail;
  else image.removeAttribute('src');
  confirmStudioAction = action;
  studioConfirm.showModal();
}

studioConfirm.addEventListener('submit', event => {
  event.preventDefault();
  const action = confirmStudioAction;
  studioConfirm.close();
  confirmStudioAction = undefined;
  if (event.submitter === confirmButton) action?.();
});
studioConfirm.addEventListener('cancel', () => { confirmStudioAction = undefined; });

function studioElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function studioRowButton(text, label, action) {
  const button = studioElement('button', 'studio-secondary', text);
  button.type = 'button';
  button.disabled = studioBusy;
  if (label) {
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  button.addEventListener('click', action);
  return button;
}

function studioPhotoRow(photo, title, details, select) {
  const thumb = studioElement('span', 'studio-list__thumb');
  if (photo.previewSrc) {
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => image.remove(), { once: true });
    image.src = photo.previewSrc;
    thumb.append(image);
  }
  const info = document.createElement('span');
  const heading = studioElement('strong', 'studio-list__title', title);
  heading.title = title;
  info.append(heading);
  for (const { text, tone } of details) {
    if (!text) continue;
    const detail = studioElement('span', 'studio-list__detail', text);
    detail.title = text;
    if (tone) detail.dataset.tone = tone;
    info.append(detail);
  }
  const row = studioElement('button', 'studio-list__row');
  row.type = 'button';
  row.disabled = studioBusy;
  row.setAttribute('aria-pressed', String(photo.id === selectedArchiveId));
  row.dataset.frameId = photo.id;
  row.addEventListener('click', select);
  row.append(thumb, info);
  const item = document.createElement('li');
  item.append(row);
  return item;
}

function formatFileBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function photographCount(count) {
  return count + (count === 1 ? ' photograph' : ' photographs');
}

const readyToPublish = entry => !entry.unknown && !entry.needsReplacement && entry.status !== 'Published';

function syncUploadControls() {
  const busy = studioBusy;
  const ready = uploadFiles.filter(readyToPublish).length;
  uploadImageInput.disabled = uploadReplacement.disabled = uploadChoose.disabled = uploadAdd.disabled = busy;
  uploadFileClear.disabled = busy || uploadFiles.some(entry => entry.unknown);
  uploadFileClear.hidden = uploadFiles.length < 2;
  uploadRemove.disabled = busy || Boolean(selectedUpload?.unknown);
  for (const [, input] of uploadMetadata) input.disabled = busy;
  publishButton.disabled = !apiBase || !navigator.onLine || busy || !ready;
  uploadViewPublished.hidden = busy || !lastPublishedId;
  if (uploadBatch) publishButton.textContent = 'Publishing…';
  else if (uploadPaused && ready) publishButton.textContent = 'Continue · ' + photographCount(ready);
  else if (ready > 1) publishButton.textContent = 'Publish ' + photographCount(ready);
  else if (ready === 1 && uploadFiles.some(entry => readyToPublish(entry) && entry.error)) {
    publishButton.textContent = 'Retry photograph';
  } else publishButton.textContent = 'Publish photograph';
  uploadSummary.textContent = uploadBatch ? 'Publishing photographs'
    : ready > 1 ? ready + ' ready to publish' : !uploadFiles.length ? 'Upload photographs'
      : !ready ? 'Queue needs attention' : 'Ready to publish';
  uploadProgress.hidden = !uploadBatch;
  uploadStop.hidden = !uploadBatch || uploadBatch.total < 2;
  uploadStop.disabled = Boolean(uploadBatch?.stop);
  uploadStop.textContent = uploadBatch?.stop ? 'Stopping…' : 'Stop after current';
  if (busy) uploadFileDrop.classList.remove('is-dragover');
}

function selectQueuedPhoto(entry) {
  if (selectedUpload === entry) return;
  selectedUpload = entry;
  for (const [key, input] of uploadMetadata) input.value = entry?.metadata[key] ?? '';
}

function queuedPhotoStatus(entry) {
  if (entry.unknown) return 'Publication unconfirmed';
  if (entry.error) return 'Needs attention';
  return entry.status || 'Ready to publish';
}

function renderQueuedPhoto() {
  const entry = selectedUpload;
  uploadSelection.hidden = uploadPreview.hidden = uploadQueueTools.hidden = uploadDetailsEl.hidden = !entry;
  uploadEmpty.hidden = uploadEmptyMessage.hidden = uploadFileHint.hidden = Boolean(entry);
  if (!entry) {
    uploadPreviewImage.removeAttribute('src');
    return;
  }
  if (uploadPreviewImage.getAttribute('src') !== entry.url) {
    uploadPreviewImage.hidden = false;
    uploadImageUnavailable.hidden = true;
    uploadPreviewImage.src = entry.url;
  }
  uploadPreviewImage.alt = entry.metadata.alt || 'Preview of ' + entry.file.name;
  uploadPreviewName.textContent = entry.file.name;
  uploadPreviewStatus.textContent = formatFileBytes(entry.file.size) + ' · ' + queuedPhotoStatus(entry);
  uploadDetailsHint.textContent = 'Details for ' + entry.file.name;
}

function renderUploadIssues() {
  const issues = uploadFiles.filter(entry => entry.error || entry.unknown);
  uploadIssues.hidden = !issues.length;
  uploadIssues.replaceChildren(...issues.map(entry => {
    const item = document.createElement('li');
    const info = document.createElement('div');
    info.append(studioElement('strong', '', entry.file.name),
      studioElement('span', 'studio-hint', entry.error));
    item.append(info);
    if (entry.unknown) {
      const check = studioRowButton(studioFeatures.publicationLookup ? 'Check status' : 'Refresh archive',
        'Check publication of ' + entry.file.name, () => checkQueuedPublication(entry));
      if (!uploadFiles.some(readyToPublish)) check.className = 'studio-submit';
      item.append(check);
    } else if (entry.needsReplacement) {
      item.append(studioRowButton('Replace', 'Replace ' + entry.file.name, () => {
        replacingUpload = entry;
        uploadReplacement.click();
      }));
    }
    return item;
  }));
}

function renderUploadQueue() {
  if (!uploadFiles.includes(selectedUpload)) selectQueuedPhoto(uploadFiles[0]);
  renderQueuedPhoto();
  const focused = document.activeElement?.dataset.queueEntry;
  uploadQueueEl.hidden = uploadFiles.length < 2;
  uploadQueueEl.replaceChildren(...(uploadFiles.length > 1 ? uploadFiles.map(entry => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'studio-thumb';
    button.dataset.queueEntry = entry.requestId;
    button.setAttribute('aria-pressed', String(selectedUpload === entry));
    button.setAttribute('aria-label', 'Preview ' + entry.file.name + ', ' + queuedPhotoStatus(entry));
    button.title = entry.file.name;
    const image = document.createElement('img');
    image.alt = '';
    image.src = entry.url;
    image.addEventListener('error', () => image.replaceWith(document.createTextNode('—')), { once: true });
    button.append(image);
    if (entry.error || entry.unknown) {
      const mark = studioElement('span', 'studio-thumb__status', entry.unknown ? '?' : '!');
      mark.setAttribute('aria-hidden', 'true');
      button.append(mark);
    }
    button.addEventListener('click', () => {
      selectQueuedPhoto(entry);
      renderUploadQueue();
    });
    item.append(button);
    return item;
  }) : []));
  if (focused) Array.from(uploadQueueEl.querySelectorAll('button')).find(button => button.dataset.queueEntry === focused)?.focus();
  renderUploadIssues();
  syncUploadControls();
}

function removeUploadEntry(entry) {
  if (entry.url) URL.revokeObjectURL(entry.url);
  uploadFiles = uploadFiles.filter(item => item !== entry);
}

function clearUploadQueue() {
  for (const { url } of uploadFiles) if (url) URL.revokeObjectURL(url);
  uploadFiles = [];
  uploadPaused = false;
  replacingUpload = undefined;
  renderUploadQueue();
}

function addUploadFiles(files, replacement) {
  if (studioBusy) return;
  let unsupported = 0;
  let duplicates = 0;
  for (const file of files) {
    const { name, size, lastModified } = file;
    if (!size || !(/\.(jpe?g|png|webp|avif|heic|heif)$/i.test(name) ||
      /^image\/(jpeg|png|webp|avif|heic|heif)$/.test(file.type))) {
      unsupported++;
      continue;
    }
    if (uploadFiles.some(({ file: queued }) => queued.name === name &&
      queued.size === size && queued.lastModified === lastModified)) {
      duplicates++;
      continue;
    }
    const entry = {
      file,
      url: URL.createObjectURL(file),
      requestId: crypto.randomUUID(),
      metadata: { title: '', location: '', alt: '', ...replacement?.metadata }
    };
    if (replacement && uploadFiles.includes(replacement)) {
      URL.revokeObjectURL(replacement.url);
      uploadFiles[uploadFiles.indexOf(replacement)] = entry;
      selectQueuedPhoto(entry);
    } else uploadFiles.push(entry);
  }
  renderUploadQueue();
  const feedback = [uploadFiles.length ? photographCount(uploadFiles.length) + ' queued.' : 'Queue is empty.'];
  if (duplicates) feedback.push(photographCount(duplicates) + ' already queued.');
  if (unsupported) feedback.push(unsupported + ' skipped. Choose a supported, non-empty image.');
  setStudioStatus(feedback.join(' '), unsupported ? 'error' : 'neutral', 'frame');
}

const chooseUploadFiles = () => uploadImageInput.click();
uploadChoose.addEventListener('click', chooseUploadFiles);
uploadAdd.addEventListener('click', chooseUploadFiles);
uploadViewPublished.addEventListener('click', () => {
  setStudioTab('archive');
  if (lastPublishedId && archivePhotos.some(photo => photo.id === lastPublishedId)) {
    selectArchivePhoto(lastPublishedId);
  } else studioSections.archive.tab.focus();
});
uploadPreviewImage.addEventListener('error', () => {
  if (!uploadPreviewImage.getAttribute('src')) return;
  uploadPreviewImage.hidden = true;
  uploadImageUnavailable.hidden = false;
});
uploadPreviewImage.addEventListener('load', () => {
  if (activeStudioTab === 'frame') animateStudioContent(uploadPreviewImage, 0, 145);
});
function bindStudioRemoveHint(action, button) {
  action.addEventListener('pointerleave', () => {
    if (!button.matches(':focus-visible')) delete action.dataset.hintDismissed;
  });
  button.addEventListener('focus', () => { delete action.dataset.hintDismissed; });
}

bindStudioRemoveHint(uploadRemoveAction, uploadRemove);
studio.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || studioConfirm.open) return;
  const hint = Array.from(studio.querySelectorAll('.studio-remove-hint'))
    .find(element => element.getClientRects().length && getComputedStyle(element).visibility === 'visible');
  if (!hint) return;
  event.preventDefault();
  hint.parentElement.dataset.hintDismissed = '';
});
uploadRemove.addEventListener('click', () => {
  if (!selectedUpload || selectedUpload.unknown || studioBusy) return;
  const index = uploadFiles.indexOf(selectedUpload);
  removeUploadEntry(selectedUpload);
  selectQueuedPhoto(uploadFiles[Math.min(index, uploadFiles.length - 1)]);
  renderUploadQueue();
  (uploadFiles.length ? uploadRemove : uploadChoose).focus();
  setStudioStatus(uploadFiles.length ? photographCount(uploadFiles.length) + ' queued.' : 'Queue is empty.', 'neutral', 'frame');
});

for (const [key, input] of uploadMetadata) {
  input.addEventListener('input', () => {
    if (selectedUpload) selectedUpload.metadata[key] = input.value;
    if (key === 'alt' && selectedUpload) renderQueuedPhoto();
  });
}
uploadImageInput.addEventListener('change', () => {
  const wasEmpty = !uploadFiles.length;
  addUploadFiles(uploadImageInput.files);
  uploadImageInput.value = '';
  if (wasEmpty && uploadFiles.length) uploadAdd.focus();
});
uploadReplacement.addEventListener('change', () => {
  if (uploadReplacement.files.length && replacingUpload) {
    addUploadFiles(uploadReplacement.files, replacingUpload);
    uploadAdd.focus();
  }
  uploadReplacement.value = '';
  replacingUpload = undefined;
});
uploadFileClear.addEventListener('click', () => {
  if (uploadFiles.some(entry => entry.unknown)) return;
  askStudioConfirmation('Clear the upload queue?', 'Queued photographs and their unsaved details will be removed.',
    'Clear queue', () => {
      clearUploadQueue();
      uploadChoose.focus();
      setStudioStatus('Queue cleared.', 'neutral', 'frame');
    });
});

uploadFileDrop.addEventListener('dragover', event => {
  if (!Array.from(event.dataTransfer.types).includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = studioBusy ? 'none' : 'copy';
  if (!studioBusy) uploadFileDrop.classList.add('is-dragover');
});
uploadFileDrop.addEventListener('dragleave', event => {
  if (!uploadFileDrop.contains(event.relatedTarget)) uploadFileDrop.classList.remove('is-dragover');
});
studioSections.frame.panel.addEventListener('dragover', event => {
  if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault();
});
studioSections.frame.panel.addEventListener('drop', event => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  uploadFileDrop.classList.remove('is-dragover');
  if (uploadFileDrop.contains(event.target)) addUploadFiles(event.dataTransfer.files);
});

function selectedTrigger() {
  const selected = copyTextInput.value.slice(copyTextInput.selectionStart, copyTextInput.selectionEnd)
    .trim().replace(/[.。,，;；!！?？]+$/, '');
  return selected.length <= 120 && !selected.includes('\n') ? selected : '';
}

function syncSelectionButtonState() {
  useSelectionBtn.disabled = studioBusy || !selectedTrigger();
}

function getWordsDraft() {
  return normalizeCopyTrigger(copyTextInput.value, copyTriggerInput.value);
}

function sameLines(a, b) {
  return a.text === b.text && a.trigger === b.trigger;
}

function syncWords() {
  const draft = getWordsDraft();
  const { text, trigger } = draft;
  const match = trigger && text.includes(trigger) && !trigger.includes('\n') ? text.indexOf(trigger) : -1;
  copyTriggerInput.setAttribute('aria-invalid', String(Boolean(trigger && match < 0)));
  copyTriggerHint.dataset.tone = match >= 0 ? 'ok' : trigger ? 'error' : '';
  const hint = match >= 0 ? 'The highlighted phrase opens the album.'
    : trigger ? 'Use a phrase that appears exactly as written in the lines.'
      : 'Use a phrase from a single line to open the album.';
  if (copyTriggerHint.textContent !== hint) copyTriggerHint.textContent = hint;
  copyPreview.replaceChildren();
  if (match >= 0) {
    copyPreview.append(text.slice(0, match), studioElement('mark', '', trigger), text.slice(match + trigger.length));
  } else {
    copyPreview.textContent = text || 'Your lines will appear here.';
  }
  copySubmitBtn.disabled = studioBusy || match < 0 || sameLines(draft, activeCopy);
  copyResetBtn.disabled = studioBusy ||
    (sameLines(draft, DEFAULT_COPY) && sameLines(activeCopy, DEFAULT_COPY));
  syncSelectionButtonState();
}

function loadWordsDraft(copy) {
  copyTextInput.value = copy.text;
  copyTriggerInput.value = copy.trigger;
  copyTextInput.setSelectionRange(0, 0);
  syncWords();
}

for (const input of [copyTextInput, copyTriggerInput]) {
  input.addEventListener('input', () => {
    setStudioStatus('', 'neutral', 'copy');
    syncWords();
  });
}
for (const event of ['select', 'selectionchange', 'keyup', 'mouseup']) {
  copyTextInput.addEventListener(event, syncSelectionButtonState);
}
useSelectionBtn.addEventListener('click', () => {
  const phrase = selectedTrigger();
  if (!phrase) return;
  copyTriggerInput.value = phrase;
  copyTriggerInput.focus();
  setStudioStatus('', 'neutral', 'copy');
  syncWords();
});

function syncStudioControls() {
  const busy = studioBusy;
  copyTextInput.disabled = copyTriggerInput.disabled = busy;
  studioArchiveRetry.disabled = busy || archiveState === 'loading';
  studioArchiveEdit.disabled = busy || archiveState !== 'ready';
  for (const row of studioArchiveList.querySelectorAll('button')) row.disabled = busy;
  for (const control of studioArchiveEditor.querySelectorAll('button, input, textarea')) {
    control.disabled = busy || archiveState !== 'ready' || (control === editingFrame?.save && editingFrame.conflicted);
  }
  syncWords();
  syncUploadControls();
  for (const control of uploadIssues.querySelectorAll('button')) control.disabled = busy;
}

function beginStudioOperation(focusTarget) {
  studioBusy = true;
  if (studio.open && focusTarget) focusTarget.focus({ preventScroll: true });
  syncStudioControls();
}

function endStudioOperation() {
  studioBusy = false;
  syncStudioControls();
  if (sessionExpired) expireStudioSession();
}

function studioRequestError(error, fallback) {
  return error.status || error.name === 'TimeoutError' ? error.message : fallback;
}

async function persistCopy(copy, restoringDefaults = false) {
  if (!token || studioBusy) return;
  const session = token;
  beginStudioOperation(studioSections.copy.panel);
  setStudioStatus(restoringDefaults ? 'Restoring defaults…' : 'Saving lines…', 'neutral', 'copy');
  try {
    let saved = copy;
    if (apiBase && session !== 'local-preview') {
      const response = await request('/copy', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + session,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(copy)
      });
      if (response?.copy?.text && response?.copy?.trigger) {
        saved = normalizeCopyTrigger(response.copy.text, response.copy.trigger);
      }
    }

    renderIntroCopy(saved);
    loadWordsDraft(saved);
    try {
      if (restoringDefaults) localStorage.removeItem(COPY_STORAGE_KEY);
      else localStorage.setItem(COPY_STORAGE_KEY, JSON.stringify(saved));
    } catch {}
    setStudioStatus(restoringDefaults ? 'Default lines restored.' : 'Lines saved.', 'ok', 'copy');
  } catch (error) {
    if (error.status === 401) sessionExpired = true;
    else setStudioStatus(studioRequestError(error, 'Could not save the lines. Check your connection and try again.'), 'error', 'copy');
  } finally {
    endStudioOperation();
    if (document.activeElement === studioSections.copy.panel) copyTextInput.focus({ preventScroll: true });
  }
}

copyForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!copySubmitBtn.disabled) persistCopy(getWordsDraft());
});

copyResetBtn.addEventListener('click', () => {
  askStudioConfirmation('Restore default lines?',
    'This replaces the gallery lines and album trigger phrase with the original text. Any unsaved edits will be lost.',
    'Restore defaults', () => persistCopy(DEFAULT_COPY, true));
});

function toGalleryEntry(frame) {
  const url = `${apiBase}/images/${encodeURIComponent(frame.id)}`;
  const { title = '', location = '', alt = '' } = frame;
  const heading = title && location ? `${title} (${location})` : title || location;
  return {
    id: String(frame.id),
    title,
    location,
    width: Number(frame.width) || 0,
    height: Number(frame.height) || 0,
    revision: frame.revision,
    previewSrc: `${url}/thumb`,
    src: `${url}/full`,
    alt,
    caption: [heading, alt].filter(Boolean).join(' — '),
    focalPoint: { x: 50, y: 50 },
    remote: true
  };
}

function frameDate(id) {
  const stamp = /^\d{13}(?=-)/.exec(id);
  return stamp ? archiveDate.format(Number(stamp[0])) : '';
}

function renderStudioArchive() {
  const count = archivePhotos.length;
  studioArchiveCount.textContent = archiveState === 'ready' || count ? String(count) : '';
  studioArchiveRetry.hidden = archiveState !== 'error';
  const emptyMessage = {
    loading: 'Loading published photographs…',
    ready: count ? '' : 'Published photographs will appear here.',
    error: count ? 'Could not refresh the archive. This list may be out of date.'
      : 'Could not load the archive. Check your connection and retry.'
  }[archiveState];
  studioArchiveEmpty.hidden = !emptyMessage;
  studioArchiveEmpty.textContent = emptyMessage;
  studioArchiveEmpty.dataset.tone = archiveState === 'error' ? 'error' : '';

  const focusedId = document.activeElement?.closest('#studio-archive-list button')?.dataset.frameId;
  const selected = archivePhotos.find(photo => photo.id === selectedArchiveId) || archivePhotos[0];
  selectedArchiveId = selected?.id;
  studioArchiveList.replaceChildren(...archivePhotos.map(photo => {
    const title = photo.title || 'Untitled photograph';
    const details = [
      { text: photo.location },
      { text: [frameDate(photo.id), photo.width && photo.height ? photo.width + ' × ' + photo.height + ' px' : ''].filter(Boolean).join(' · ') }
    ];
    return studioPhotoRow(photo, title, details, () => selectArchivePhoto(photo.id));
  }));
  studioArchiveSelection.hidden = !selected;
  if (selected) {
    if (studioArchiveImage.getAttribute('src') !== selected.src) {
      studioArchiveImage.hidden = false;
      studioArchiveUnavailable.hidden = true;
      studioArchiveImage.src = selected.src;
    }
    studioArchiveImage.alt = selected.alt || selected.title || 'Published photograph';
    studioArchivePhotoTitle.textContent = selected.title || 'Untitled photograph';
    const description = [selected.location, selected.alt].filter(Boolean).join(' · ');
    studioArchiveCaption.textContent = description;
    studioArchiveCaption.hidden = !description;
  } else {
    studioArchiveImage.removeAttribute('src');
    studioArchiveLayout.removeAttribute('data-detail');
  }
  const form = editingFrame?.id === selected?.id ? editingFrame?.form : undefined;
  if (studioArchiveEditor.firstElementChild !== form) studioArchiveEditor.replaceChildren(...(form ? [form] : []));
  studioArchiveEditor.hidden = Boolean(!form);
  studioArchiveEdit.hidden = Boolean(form);
  studioArchiveEdit.disabled = studioBusy || archiveState !== 'ready';
  if (focusedId && activeStudioTab === 'archive') focusArchivePhoto(focusedId);
}

function focusArchivePhoto(id) {
  const row = Array.from(studioArchiveList.querySelectorAll('button'))
    .find(button => button.dataset.frameId === id);
  (row || studioArchiveTitle).focus({ preventScroll: true });
}

function selectArchivePhoto(id) {
  if (studioBusy) return;
  if (!archivePhotos.some(photo => photo.id === id)) {
    focusArchivePhoto(id);
    return;
  }
  const showDetails = () => {
    const wasOpen = studioArchiveLayout.hasAttribute('data-detail');
    studioArchiveLayout.dataset.detail = '';
    if (studioArchiveBack.getClientRects().length) {
      if (!wasOpen) {
        studioScroll.scrollTop = 0;
        animateStudioContent(studioArchiveSelection);
      }
      studioArchivePhotoTitle.focus({ preventScroll: true });
    } else focusArchivePhoto(id);
  };
  if (selectedArchiveId === id) {
    showDetails();
    return;
  }
  const select = () => {
    editingFrame = undefined;
    selectedArchiveId = id;
    setStudioStatus('', 'neutral', 'archive');
    renderStudioArchive();
    showDetails();
  };
  if (archiveDraftChanged()) {
    askStudioConfirmation('Discard unsaved details?',
      'Opening another photograph will discard the current edits.', 'Discard edits', select);
  } else select();
}

studioArchiveBack.addEventListener('click', () => {
  studioArchiveLayout.removeAttribute('data-detail');
  animateStudioContent(studioArchiveList);
  focusArchivePhoto(selectedArchiveId);
  document.activeElement?.scrollIntoView({ block: 'nearest' });
});
studioArchiveImage.addEventListener('error', () => {
  if (!studioArchiveImage.getAttribute('src')) return;
  studioArchiveImage.hidden = true;
  studioArchiveUnavailable.hidden = false;
});
studioArchiveEdit.addEventListener('click', () => {
  const photo = archivePhotos.find(item => item.id === selectedArchiveId);
  if (photo) showFrameEditor(photo);
});

function archiveEditorField(field, label, value, maxLength) {
  const container = studioElement('div', 'studio-field');
  const labelElement = studioElement('label', '', label);
  const input = document.createElement(field === 'alt' ? 'textarea' : 'input');
  input.id = 'edit-frame-' + field;
  input.name = field;
  input.maxLength = maxLength;
  input.value = value;
  if (field === 'alt') {
    input.rows = 2;
    input.className = 'studio-textarea--compact';
  } else {
    input.type = 'text';
  }
  labelElement.htmlFor = input.id;
  container.append(labelElement, input);
  return container;
}

function showFrameEditor(photo) {
  const form = studioElement('form', 'studio-archive__editor');
  const row = studioElement('div', 'studio-field-row');
  row.append(archiveEditorField('title', 'Title', photo.title, 100),
    archiveEditorField('location', 'Location', photo.location, 100));
  const actions = studioElement('div', 'studio-actions');
  const save = studioElement('button', 'studio-submit', 'Save details');
  save.type = 'submit';
  const cancel = studioRowButton('Cancel', '', () => {
    if (!archiveDraftChanged()) closeFrameEditor();
    else askStudioConfirmation('Discard unsaved details?', 'Your changes to this photograph will be lost.',
      'Discard edits', closeFrameEditor);
  });
  const removeAction = uploadRemoveAction.cloneNode(true);
  delete removeAction.dataset.hintDismissed;
  const remove = removeAction.querySelector('button');
  remove.removeAttribute('id');
  remove.disabled = false;
  remove.setAttribute('aria-label', 'Delete ' + (photo.title || 'Untitled photograph'));
  removeAction.querySelector('.studio-remove-hint').textContent = 'Delete photograph';
  bindStudioRemoveHint(removeAction, remove);
  remove.addEventListener('click', () => {
    askStudioConfirmation('Delete photograph?',
      '“' + (photo.title || 'Untitled photograph') + '” will be permanently removed from the public gallery.',
      'Delete photograph', () => deleteStudioFrame(photo.id), { danger: true, thumbnail: photo.previewSrc });
  });
  actions.append(save, cancel, removeAction);
  form.append(row, archiveEditorField('alt', 'Caption / image description', photo.alt, 240), actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const fields = Array.from(new FormData(form), ([name, value]) => [name, value.trim()]);
    saveStudioFrame(photo.id, Object.fromEntries(fields));
  });
  editingFrame = { id: photo.id, form, revision: photo.revision, original: photo, save };
  setStudioStatus('', 'neutral', 'archive');
  renderStudioArchive();
  form.elements.title.focus();
}

function closeFrameEditor() {
  editingFrame = undefined;
  renderStudioArchive();
  studioArchiveEdit.focus({ preventScroll: true });
}

function archiveDraftChanged() {
  if (!editingFrame) return false;
  return Array.from(new FormData(editingFrame.form), ([name, value]) => value.trim() !== editingFrame.original[name]).some(Boolean);
}

function showArchiveConflict(latest) {
  if (!editingFrame) return;
  const current = editingFrame;
  current.form.querySelector('[data-latest-frame]')?.remove();
  current.conflicted = true;
  const comparison = studioElement('div', 'studio-form');
  comparison.dataset.latestFrame = '';
  comparison.append(studioElement('p', 'studio-hint', 'This photograph changed in another window. Your edits are still here.'));
  for (const [field, label] of [['title', 'Title'], ['location', 'Location'], ['alt', 'Caption']]) {
    comparison.append(studioElement('p', 'studio-hint', label + ': ' + (latest[field] || '—')));
  }
  comparison.append(studioRowButton('Keep my edits against this version', '', () => {
    current.revision = latest.revision;
    current.original = latest;
    current.conflicted = false;
    comparison.remove();
    syncStudioControls();
    current.save.focus();
  }));
  current.form.append(comparison);
}

async function saveStudioFrame(id, payload) {
  if (!token || !apiBase || studioBusy || editingFrame?.id !== id || editingFrame.conflicted || archiveState !== 'ready') return;
  beginStudioOperation(studioArchiveTitle);
  setStudioStatus('Saving photograph details…', 'neutral', 'archive');
  try {
    const { frame } = await request('/frames/' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(studioFeatures.revisions ? { ...payload, revision: editingFrame.revision } : payload)
    });
    const updated = toGalleryEntry(frame);
    const index = archivePhotos.findIndex(photo => photo.id === id);
    if (index >= 0) {
      archivePhotos[index] = updated;
      loadingArchiveChanges?.add(id);
      renderStackDOM();
      renderGalleryStageDOM();
      if (state.view === 'detail' && state.selectedId === id) {
        detailCaption.textContent = updated.caption;
        detailCaption.hidden = !updated.caption;
        detailPreviewImg.alt = updated.alt;
      }
    }
    editingFrame = undefined;
    renderStudioArchive();
    setStudioStatus('Photograph details saved.', 'ok', 'archive');
  } catch (error) {
    if (error.status === 401) sessionExpired = true;
    else if (error.status === 409 && error.data?.frame) {
      showArchiveConflict(error.data.frame);
      setStudioStatus('Review the latest saved details before trying again.', 'error', 'archive');
    }
    else setStudioStatus(studioRequestError(error, 'Could not save the photograph details. Check your connection and try again.'), 'error', 'archive');
  } finally {
    endStudioOperation();
    if (document.activeElement === studioArchiveTitle) {
      if (editingFrame?.id === id) editingFrame.form.elements.title.focus({ preventScroll: true });
      else studioArchiveEdit.focus({ preventScroll: true });
    }
  }
}

async function deleteStudioFrame(id) {
  if (!token || !apiBase || studioBusy || archiveState !== 'ready') return;
  const index = archivePhotos.findIndex(photo => photo.id === id);
  let nextFocusId = id;
  beginStudioOperation(studioArchiveTitle);
  setStudioStatus('Deleting photograph…', 'neutral', 'archive');
  try {
    await request('/frames/' + encodeURIComponent(id), {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + token }
    });
    archivePhotos = archivePhotos.filter(photo => photo.id !== id);
    loadingArchiveChanges?.add(id);
    if (editingFrame?.id === id) editingFrame = undefined;
    if (state.view === 'detail' && state.selectedId === id) closePhotoDetailToGallery();
    renderStackDOM();
    renderGalleryStageDOM();
    nextFocusId = archivePhotos[Math.min(index, archivePhotos.length - 1)]?.id;
    if (selectedArchiveId === id) selectedArchiveId = nextFocusId;
    studioArchiveLayout.removeAttribute('data-detail');
    if (lastPublishedId === id) lastPublishedId = undefined;
    renderStudioArchive();
    setStudioStatus('Photograph deleted from the archive.', 'ok', 'archive');
  } catch (error) {
    if (error.status === 401) sessionExpired = true;
    else setStudioStatus(studioRequestError(error, 'Could not delete the photograph. Check your connection and try again.'), 'error', 'archive');
  } finally {
    endStudioOperation();
    if (document.activeElement === studioArchiveTitle) focusArchivePhoto(nextFocusId);
  }
}

async function request(path, { timeoutMs = 20000, signal, ...options } = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timeoutError = new Error('Request timed out. Check your connection and try again.');
  timeoutError.name = 'TimeoutError';
  const timer = setTimeout(() => controller.abort(timeoutError), timeoutMs);
  try {
    const response = await fetch(`${apiBase}${path}`, { ...options, signal: controller.signal });
    const data = await response.json().catch(() => null);
    controller.signal.throwIfAborted();
    if (!response.ok || !data) {
      const error = new Error(data?.error || data?.message || 'The archive is temporarily unavailable. Try again.');
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  } catch (error) {
    if (controller.signal.reason === timeoutError) throw timeoutError;
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

async function loadPhotos() {
  if (loadingArchiveChanges) return;
  const copyAtStart = activeCopy;
  loadingArchiveChanges = new Set();
  archiveState = 'loading';
  renderStudioArchive();
  try {
    const collected = [];
    let cursor = null;
    let remoteCopy = null;
    for (let page = 0; page < 20; page++) {
      const query = cursor ? '/frames?before=' + encodeURIComponent(cursor) : '/frames';
      const data = await request(query);
      if (page === 0 && data.copy) remoteCopy = data.copy;
      if (Array.isArray(data.frames) && data.frames.length) collected.push(...data.frames);
      if (!data.next) break;
      cursor = data.next;
    }

    if (activeCopy === copyAtStart && remoteCopy?.text && remoteCopy?.trigger && remoteCopy.text.includes(remoteCopy.trigger)) {
      const normalized = normalizeCopyTrigger(remoteCopy.text, remoteCopy.trigger);
      if (!sameLines(normalized, activeCopy)) {
        const draftUntouched = sameLines(getWordsDraft(), activeCopy);
        renderIntroCopy(normalized);
        if (draftUntouched) loadWordsDraft(normalized);
        else syncWords();
      }
      try {
        localStorage.setItem(COPY_STORAGE_KEY, JSON.stringify(normalized));
      } catch {}
    }

    // Preserve Studio changes made while the initial archive pages were loading.
    const fetchedPhotos = collected.filter(frame => !loadingArchiveChanges.has(String(frame.id))).map(toGalleryEntry);
    const localChanges = archivePhotos.filter(photo => !photo.remote || loadingArchiveChanges.has(photo.id));
    archivePhotos = [...localChanges, ...fetchedPhotos];
    renderStackDOM();
    renderGalleryStageDOM();
    archiveState = 'ready';
  } catch (error) {
    archiveState = 'error';
    console.warn('Could not load remote frames:', error);
  } finally {
    loadingArchiveChanges = undefined;
    renderStudioArchive();
    syncStudioControls();
  }
}

studioArchiveRetry.addEventListener('click', () => {
  studioArchiveTitle.focus();
  loadPhotos();
});

function expireStudioSession() {
  clearTimeout(sessionTimer);
  sessionExpired = false;
  resumeStudioDrafts = true;
  token = '';
  if (studioConfirm.open) studioConfirm.close();
  confirmStudioAction = undefined;
  studioTabs.hidden = studioWorkspace.hidden = true;
  signIn.hidden = false;
  studioScroll.scrollTop = 0;
  setStudioStatus('Session expired. Unlock Studio to continue.', 'error', 'unlock');
  if (studio.open) password.focus({ preventScroll: true });
}

function unlockStudioUI() {
  if (!resumeStudioDrafts) {
    loadWordsDraft(activeCopy);
    setStudioTab('frame');
  }
  resumeStudioDrafts = false;
  signIn.hidden = true;
  studioTabs.hidden = studioWorkspace.hidden = false;
  studioScroll.scrollTop = 0;
  syncStudioControls();
  updateStudioStatus();
  if (activeStudioTab === 'copy') copyTextInput.focus();
  else studioSections[activeStudioTab].tab.focus();
  loadSampleQueue();
}

function openStudio(opener) {
  if (!studio.showModal || studio.open) return;
  studioOpener = opener;
  studio.showModal();
  (token ? studioSections[activeStudioTab].tab : password).focus({ preventScroll: true });
}

function resetSignIn() {
  signIn.reset();
  password.readOnly = unlockButton.disabled = false;
  password.removeAttribute('aria-invalid');
}

studio.addEventListener('close', () => {
  if (studio.open) return;
  signInRequest?.abort();
  signInRequest = undefined;
  resetSignIn();
  if (!token && !resumeStudioDrafts) setStudioStatus('', 'neutral', 'unlock');
  const opener = studioOpener?.isConnected ? studioOpener : eggDot || lampHandle;
  opener?.focus({ preventScroll: true });
});

window.addEventListener('offline', () => {
  syncUploadControls();
  setStudioStatus('You are offline. The queue is still here.', 'error', 'frame');
});
window.addEventListener('online', () => {
  syncUploadControls();
  setStudioStatus('Connection restored.', 'ok', 'frame');
});
password.addEventListener('input', () => {
  if (password.getAttribute('aria-invalid') === 'true') password.removeAttribute('aria-invalid');
  setStudioStatus('', 'neutral', 'unlock');
});

signIn.addEventListener('submit', async event => {
  event.preventDefault();
  const supplied = password.value;
  if (!supplied || signInRequest) return;
  if (!apiBase) {
    if (location.hostname !== '127.0.0.1' && location.hostname !== 'localhost') {
      setStudioStatus('The publishing service is unavailable. Try again once it is connected.', 'error');
      resetSignIn();
      password.focus();
      return;
    }
    token = 'local-preview';
    resetSignIn();
    unlockStudioUI();
    return;
  }

  const attempt = new AbortController();
  signInRequest = attempt;
  password.readOnly = unlockButton.disabled = true;
  password.focus();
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
    sessionTimer = setTimeout(() => {
      if (studioBusy) sessionExpired = true;
      else expireStudioSession();
    }, session.expiresIn * 1000);
    resetSignIn();
    unlockStudioUI();
  } catch (error) {
    if (!attempt.signal.aborted) {
      if (error.status === 401) {
        password.value = '';
        password.setAttribute('aria-invalid', 'true');
      }
      setStudioStatus(studioRequestError(error, 'Could not unlock Studio. Check your connection and try again.'), 'error');
    }
  } finally {
    if (signInRequest === attempt) {
      signInRequest = undefined;
      password.readOnly = unlockButton.disabled = false;
    }
  }
});

async function prepareFile(file) {
  const maxBytes = 4 * 1024 * 1024;
  const canKeepOriginal = file.size <= maxBytes && /^image\/(jpeg|png|webp|avif)$/.test(file.type);
  if (canKeepOriginal && file.size <= 800 * 1024) return file;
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
    for (const [type, quality] of [['image/webp', 0.86], ['image/jpeg', 0.86], ['image/jpeg', 0.78]]) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, type, quality));
      if (blob?.type === type && blob.size && blob.size <= maxBytes) {
        return canKeepOriginal && file.size <= blob.size ? file : blob;
      }
    }
  } catch {
    // Some browsers cannot decode a phone's original format.
  } finally {
    URL.revokeObjectURL(url);
  }
  if (canKeepOriginal) return file;
  throw new Error('This photograph could not be resized. Try exporting it as a JPEG under 4 MB.');
}

async function loadSampleQueue() {
  if (!studioFeatures.localPreview || sampleQueueLoaded || !new URLSearchParams(location.search).has('sample')) return;
  sampleQueueLoaded = true;
  const session = token;
  try {
    const files = await Promise.all(['evening-road.jpg', 'city-at-dusk.jpg'].map(async name => {
      const response = await fetch(apiBase + '/samples/' + name);
      if (!response.ok) throw new Error('Could not load the preview sample.');
      const image = await response.blob();
      return new File([image], name, { type: image.type });
    }));
    if (token === session) addUploadFiles(files);
  } catch (error) {
    if (token === session) setStudioStatus(error.message, 'error', 'frame');
  }
}

function registerPublishedFrame(frame) {
  const photo = toGalleryEntry(frame);
  lastPublishedId = photo.id;
  if (archivePhotos.some(item => item.id === photo.id)) return;
  archivePhotos.unshift(photo);
  loadingArchiveChanges?.add(photo.id);
  renderStackDOM();
  renderGalleryStageDOM();
  renderStudioArchive();
}

async function checkQueuedPublication(entry) {
  if (!token || studioBusy || !entry.unknown) return;
  if (!studioFeatures.publicationLookup) {
    await loadPhotos();
    setStudioStatus('Check the refreshed archive. This server cannot confirm the original request.', 'neutral', 'frame');
    return;
  }
  beginStudioOperation(uploadIssues);
  setStudioStatus('Checking ' + entry.file.name + '…', 'neutral', 'frame');
  try {
    const result = await request('/publications/' + encodeURIComponent(entry.requestId), {
      headers: { Authorization: 'Bearer ' + token }
    });
    if (result.status === 'published' && result.frame?.id) {
      registerPublishedFrame(result.frame);
      removeUploadEntry(entry);
      setStudioStatus('Publication confirmed for ' + entry.file.name + '.', 'ok', 'frame');
    } else if (result.status === 'not-published') {
      entry.unknown = false;
      entry.error = 'Confirmed: this photograph was not published. You can retry.';
      setStudioStatus(entry.error, 'neutral', 'frame');
    } else {
      setStudioStatus('The result is still unconfirmed. Try checking again later.', 'neutral', 'frame');
    }
  } catch (error) {
    if (error.status === 401) sessionExpired = true;
    else setStudioStatus('Could not check the result. The photograph is still unconfirmed.', 'error', 'frame');
  } finally {
    endStudioOperation();
    renderUploadQueue();
    if (studio.open && token) (uploadIssues.querySelector('button') || (uploadFiles.length ? uploadAdd : uploadChoose)).focus();
  }
}

function updateUploadProgress(batch, phase) {
  uploadMeter.max = batch.total;
  uploadMeter.value = batch.finished;
  uploadProgressText.textContent = phase + ' ' + batch.currentName + ' · ' + (batch.finished + 1) + ' of ' + batch.total +
    ' · ' + batch.finished + ' finished';
  setStudioStatus(phase + ' photograph ' + (batch.finished + 1) + ' of ' + batch.total + '…', 'neutral', 'frame');
}

uploadStop.addEventListener('click', () => {
  if (!uploadBatch) return;
  uploadBatch.stop = true;
  uploadProgress.focus({ preventScroll: true });
  syncUploadControls();
  setStudioStatus('Stopping after the current photograph.', 'neutral', 'frame');
});

upload.addEventListener('submit', async event => {
  event.preventDefault();
  if (!token || publishButton.disabled) return;

  const files = uploadFiles.filter(readyToPublish);
  const batch = { total: files.length, finished: 0, published: 0, failed: 0, unconfirmed: 0, stop: false };
  uploadPaused = false;
  lastPublishedId = undefined;
  uploadBatch = batch;
  beginStudioOperation();
  uploadProgress.focus({ preventScroll: true });
  try {
    for (const entry of files) {
      if (batch.stop || sessionExpired) break;
      entry.error = '';
      entry.status = 'Preparing…';
      batch.currentName = entry.file.name;
      renderUploadQueue();
      updateUploadProgress(batch, 'Preparing');
      let phase = 'prepare';
      try {
        const image = await prepareFile(entry.file);
        if (sessionExpired) {
          entry.status = '';
          break;
        }
        phase = 'publish';
        const form = new FormData();
        for (const [field, value] of Object.entries(entry.metadata)) form.set(field, value.trim());
        if (studioFeatures.publicationLookup) form.set('requestId', entry.requestId);
        form.set('image', image, 'photograph');
        entry.status = 'Publishing…';
        renderUploadQueue();
        updateUploadProgress(batch, 'Publishing');
        const { frame } = await request('/frames', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token },
          body: form,
          timeoutMs: 45000
        });
        if (!frame?.id) throw new Error('Missing photograph in publish response.');
        registerPublishedFrame(frame);
        entry.status = 'Published';
        batch.published++;
      } catch (error) {
        entry.status = '';
        if (error.status === 401) {
          sessionExpired = true;
          break;
        }
        if (phase === 'publish' && (!error.status || error.status >= 500 || error.status === 409)) {
          entry.unknown = true;
          entry.error = 'Could not confirm publication. Check status before retrying.';
          batch.unconfirmed++;
        } else {
          entry.needsReplacement = phase === 'prepare' || [413, 422].includes(error.status);
          entry.error = phase === 'prepare' ? error.message
            : studioRequestError(error, 'Could not publish this photograph. Check your connection and try again.');
          batch.failed++;
        }
      }
      batch.finished++;
    }
  } finally {
    const shouldRestoreFocus = uploadProgress.contains(document.activeElement) || document.activeElement === uploadStop;
    const publishedEntries = files.filter(entry => entry.status === 'Published');
    for (const entry of publishedEntries) removeUploadEntry(entry);
    if (!uploadFiles.length) {
      upload.reset();
      uploadDetailsEl.open = false;
    }
    uploadBatch = undefined;
    uploadPaused = batch.stop && uploadFiles.some(readyToPublish);
    renderUploadQueue();
    endStudioOperation();
    if (token) {
      const summary = batch.published ? 'Published ' + photographCount(batch.published) + '. ' : '';
      if (batch.failed || batch.unconfirmed) {
        const outcomes = [batch.failed && batch.failed + ' failed', batch.unconfirmed && batch.unconfirmed + ' unconfirmed']
          .filter(Boolean).join(' · ');
        setStudioStatus(summary + outcomes + '. Review the queue.', 'error', 'frame');
      } else if (batch.stop && uploadFiles.length) {
        setStudioStatus(summary + 'Publishing stopped. Remaining photographs are queued.', 'neutral', 'frame');
      } else if (batch.published) {
        setStudioStatus(summary.trim(), 'ok', 'frame');
      }
      if (shouldRestoreFocus) {
        const recovery = uploadIssues.querySelector('button');
        const next = !publishButton.disabled ? publishButton : recovery || (uploadFiles.length ? uploadAdd : uploadChoose);
        next.focus();
      }
    }
  }
});

byId('upload-local-hint').hidden = Boolean(apiBase);
loadWordsDraft(activeCopy);
renderUploadQueue();
renderStudioArchive();

if (apiBase && worksHidden) {
  loadPhotos();
}

function openStudioFromLink() {
  if (location.hash === '#studio') openStudio(eggDot || lampHandle);
}
window.addEventListener('hashchange', openStudioFromLink);
openStudioFromLink();
