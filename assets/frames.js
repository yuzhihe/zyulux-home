import { apiBase } from './frames-config.js?v=0f3876bd93';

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
    openStudio();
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
const copySubmitBtn = copyForm.querySelector('[type=submit]');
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
const uploadQueueEl = byId('upload-queue');
const uploadDetailsEl = byId('upload-details');
const uploadDetailsHint = byId('upload-details-hint');
const uploadMetadata = ['title', 'location', 'alt'].map(field => [field, byId(`upload-${field}`)]);
const studioArchiveEl = byId('studio-archive');
const studioArchiveCount = byId('studio-archive-count');
const studioArchiveEmpty = byId('studio-archive-empty');
const studioArchiveList = byId('studio-archive-list');

let activeStudioTab = 'copy';
let token = '';
let sessionTimer;
let signInRequest;
let uploadFiles = [];
let uploadBatch;
let previewObjectUrl = '';
let editingFrameId = null;
let confirmingDeleteId = null;
let busyFrameId = null;

function setStudioStatus(message = '', tone = 'neutral') {
  studioStatus.textContent = message;
  studioStatus.dataset.tone = tone;
}

function formatFileBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function syncUploadControls() {
  const busy = Boolean(uploadBatch);
  uploadImageInput.disabled = uploadFileClear.disabled = busy;
  for (const [, input] of uploadMetadata) input.disabled = busy;
  if (uploadQueueEl) uploadQueueEl.inert = busy;
  publishButton.disabled = !apiBase || busy || !uploadFiles.length;
  tabCopyBtn.disabled = busy;
  studioArchiveList.inert = busy;
  if (busy) uploadFileDrop.classList.remove('is-dragover');
}

function renderUploadQueue() {
  if (!uploadQueueEl) return;
  uploadQueueEl.hidden = uploadFiles.length < 2;
  uploadQueueEl.innerHTML = '';
  if (uploadFiles.length < 2) return;
  uploadFiles.forEach((file, idx) => {
    const li = document.createElement('li');
    li.className = 'studio-queue__item';

    const name = document.createElement('span');
    name.className = 'studio-queue__name';
    name.textContent = file.name;

    const size = document.createElement('span');
    size.className = 'studio-queue__size';
    size.textContent = formatFileBytes(file.size);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'studio-queue__remove';
    removeBtn.setAttribute('aria-label', `Remove ${file.name}`);
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', () => {
      const next = uploadFiles.filter((_, i) => i !== idx);
      setUploadFiles(next);
    });

    li.append(name, size, removeBtn);
    uploadQueueEl.append(li);
  });
}

function syncUploadFileUI() {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = '';
  }
  const [file] = uploadFiles;
  const count = uploadFiles.length;
  uploadFileClear.hidden = !count;
  uploadDetailsHint.hidden = count < 2;
  publishButton.textContent = count > 1 ? `Publish ${count} photographs` : 'Publish photograph';
  renderUploadQueue();
  syncUploadControls();
  if (!file) {
    uploadFileThumb.hidden = true;
    uploadFilePreview.removeAttribute('src');
    uploadFileName.textContent = 'Select or drop photographs';
    uploadFileHint.textContent = 'JPEG, PNG, WebP or AVIF · up to 4 MB each';
    return;
  }
  previewObjectUrl = URL.createObjectURL(file);
  uploadFilePreview.src = previewObjectUrl;
  uploadFileThumb.hidden = false;
  uploadFileName.textContent = count === 1 ? file.name : `${count} photographs ready`;
  const bytes = uploadFiles.reduce((total, selected) => total + selected.size, 0);
  uploadFileHint.textContent = count === 1 ? formatFileBytes(bytes) : `${formatFileBytes(bytes)} total`;
}

function setUploadFiles(files) {
  uploadFiles = Array.from(files);
  uploadImageInput.value = '';
  syncUploadFileUI();
}

uploadImageInput.addEventListener('change', () => {
  if (uploadImageInput.files.length) setUploadFiles(uploadImageInput.files);
});
uploadFileClear.addEventListener('click', () => setUploadFiles([]));
uploadFilePreview.addEventListener('error', () => { uploadFileThumb.hidden = true; });
uploadFileDrop.addEventListener('dragover', event => {
  event.preventDefault();
  if (!uploadBatch) uploadFileDrop.classList.add('is-dragover');
});
uploadFileDrop.addEventListener('dragleave', () => uploadFileDrop.classList.remove('is-dragover'));
uploadFileDrop.addEventListener('drop', event => {
  event.preventDefault();
  uploadFileDrop.classList.remove('is-dragover');
  const files = event.dataTransfer?.files;
  if (!uploadBatch && files?.length) setUploadFiles(files);
});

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

function setStudioTab(tab, { clearStatus = true } = {}) {
  activeStudioTab = tab;
  const isCopy = tab === 'copy';
  tabCopyBtn.setAttribute('aria-selected', String(isCopy));
  tabFrameBtn.setAttribute('aria-selected', String(!isCopy));
  panelCopy.hidden = !isCopy;
  panelFrame.hidden = isCopy;
  if (clearStatus) setStudioStatus('');

  if (isCopy) {
    requestAnimationFrame(autoSizeCopyTextarea);
  } else {
    renderStudioArchive();
    if (!apiBase) {
      setStudioStatus('Local preview mode — connect FRAMES_API_URL to publish online.');
    }
    syncUploadControls();
  }
}

tabCopyBtn.addEventListener('click', () => setStudioTab('copy'));
tabFrameBtn.addEventListener('click', () => setStudioTab('frame'));

function unlockStudioUI({ fresh = false } = {}) {
  signIn.hidden = true;
  studioTabs.hidden = false;
  studioWorkspace.hidden = false;
  lockButton.hidden = false;
  if (fresh) {
    copyTextInput.value = activeCopy.text;
    copyTriggerInput.value = activeCopy.trigger;
    setStudioTab('copy');
  } else {
    setStudioTab(activeStudioTab, { clearStatus: false });
  }
  requestAnimationFrame(() => {
    if (activeStudioTab === 'copy') {
      autoSizeCopyTextarea();
      if (fresh) copyTextInput.focus();
    }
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

async function persistCopy(rawCopy, { savingMessage, successMessage, removeLocalOnSuccess = false }) {
  const session = token;
  if (!session) {
    lockStudio('Unlock Studio with your password first.');
    return false;
  }
  const normalized = normalizeCopyTrigger(rawCopy.text, rawCopy.trigger);
  if (!normalized.text || !normalized.trigger || !normalized.text.includes(normalized.trigger)) {
    setStudioStatus('The album trigger phrase must appear inside the lines above.', 'error');
    return false;
  }

  copySubmitBtn.disabled = copyResetBtn.disabled = lockButton.disabled = true;
  setStudioStatus(savingMessage);
  try {
    let saved = normalized;
    if (apiBase && session !== 'local-preview') {
      const response = await request('/copy', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(normalized)
      });
      if (session !== token) return false;
      if (response?.copy?.text && response?.copy?.trigger) {
        saved = normalizeCopyTrigger(response.copy.text, response.copy.trigger);
      }
    }

    copyTextInput.value = saved.text;
    copyTriggerInput.value = saved.trigger;
    autoSizeCopyTextarea();
    renderIntroCopy(saved);
    try {
      if (removeLocalOnSuccess) {
        localStorage.removeItem(COPY_STORAGE_KEY);
      } else {
        localStorage.setItem(COPY_STORAGE_KEY, JSON.stringify(saved));
      }
    } catch {}
    setStudioStatus(successMessage, 'ok');
    return true;
  } catch (error) {
    if (session !== token) return false;
    if (error.status === 401) {
      lockStudio('Session expired. Unlock Studio to continue.');
    } else {
      setStudioStatus(error.message || 'Could not update lines. Try again.', 'error');
    }
    return false;
  } finally {
    if (session === token) {
      copySubmitBtn.disabled = copyResetBtn.disabled = lockButton.disabled = false;
    }
  }
}

copyForm.addEventListener('submit', async event => {
  event.preventDefault();
  await persistCopy(
    { text: copyTextInput.value, trigger: copyTriggerInput.value },
    { savingMessage: 'Saving lines…', successMessage: 'Lines updated.' }
  );
});

copyResetBtn.addEventListener('click', async () => {
  if (!token) return;
  await persistCopy(DEFAULT_COPY, {
    savingMessage: 'Restoring default lines…',
    successMessage: 'Restored default lines.',
    removeLocalOnSuccess: true
  });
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
    previewSrc: `${url}/thumb`,
    src: `${url}/full`,
    alt,
    caption: [heading, alt].filter(Boolean).join(' — '),
    focalPoint: { x: 50, y: 50 },
    remote: true
  };
}

function renderStudioArchive() {
  if (!studioArchiveEl || !studioArchiveList || !studioArchiveCount) return;
  studioArchiveCount.textContent = `${archivePhotos.length}`;
  if (studioArchiveEmpty) studioArchiveEmpty.hidden = archivePhotos.length > 0;
  studioArchiveList.innerHTML = '';

  archivePhotos.forEach(photo => {
    const li = document.createElement('li');
    li.className = 'studio-archive__item';

    const row = document.createElement('div');
    row.className = 'studio-archive__row';

    const thumb = document.createElement('span');
    thumb.className = 'studio-archive__thumb';
    const img = document.createElement('img');
    img.src = photo.previewSrc;
    img.alt = '';
    img.decoding = 'async';
    thumb.append(img);

    const info = document.createElement('div');
    info.className = 'studio-archive__info';
    const titleEl = document.createElement('span');
    titleEl.className = 'studio-archive__title';
    titleEl.textContent = photo.title || 'Untitled';
    info.append(titleEl);
    if (photo.location) {
      const locEl = document.createElement('span');
      locEl.className = 'studio-archive__location';
      locEl.textContent = photo.location;
      info.append(locEl);
    }

    const actions = document.createElement('div');
    actions.className = 'studio-archive__actions';
    const isBusy = busyFrameId === photo.id;

    if (confirmingDeleteId === photo.id) {
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'studio-secondary studio-archive__danger';
      confirmBtn.textContent = isBusy ? 'Deleting…' : 'Confirm delete';
      confirmBtn.disabled = isBusy;
      confirmBtn.addEventListener('click', () => handleDeleteFrame(photo.id));

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'studio-secondary';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.disabled = isBusy;
      cancelBtn.addEventListener('click', () => {
        confirmingDeleteId = null;
        renderStudioArchive();
      });
      actions.append(confirmBtn, cancelBtn);
    } else {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'studio-secondary';
      editBtn.textContent = editingFrameId === photo.id ? 'Close' : 'Edit';
      editBtn.disabled = isBusy;
      editBtn.addEventListener('click', () => {
        confirmingDeleteId = null;
        editingFrameId = editingFrameId === photo.id ? null : photo.id;
        renderStudioArchive();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'studio-secondary';
      delBtn.textContent = 'Delete';
      delBtn.disabled = isBusy;
      delBtn.addEventListener('click', () => {
        editingFrameId = null;
        confirmingDeleteId = photo.id;
        renderStudioArchive();
      });
      actions.append(editBtn, delBtn);
    }

    row.append(thumb, info, actions);
    li.append(row);

    if (editingFrameId === photo.id) {
      const form = document.createElement('form');
      form.className = 'studio-archive__editor';

      const fieldRow = document.createElement('div');
      fieldRow.className = 'studio-field-row';

      const titleField = document.createElement('div');
      titleField.className = 'studio-field';
      const titleLabel = document.createElement('label');
      titleLabel.textContent = 'Title';
      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.maxLength = 100;
      titleInput.value = photo.title;
      titleField.append(titleLabel, titleInput);

      const locField = document.createElement('div');
      locField.className = 'studio-field';
      const locLabel = document.createElement('label');
      locLabel.textContent = 'Location';
      const locInput = document.createElement('input');
      locInput.type = 'text';
      locInput.maxLength = 100;
      locInput.value = photo.location;
      locField.append(locLabel, locInput);

      fieldRow.append(titleField, locField);

      const altField = document.createElement('div');
      altField.className = 'studio-field';
      const altLabel = document.createElement('label');
      altLabel.textContent = 'Caption & description';
      const altInput = document.createElement('textarea');
      altInput.className = 'studio-textarea--compact';
      altInput.rows = 2;
      altInput.maxLength = 240;
      altInput.value = photo.alt;
      altField.append(altLabel, altInput);

      const editorActions = document.createElement('div');
      editorActions.className = 'studio-actions';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'submit';
      saveBtn.className = 'studio-submit';
      saveBtn.textContent = isBusy ? 'Saving…' : 'Save changes';
      saveBtn.disabled = isBusy;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'studio-secondary';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.disabled = isBusy;
      cancelBtn.addEventListener('click', () => {
        editingFrameId = null;
        renderStudioArchive();
      });

      editorActions.append(saveBtn, cancelBtn);
      form.append(fieldRow, altField, editorActions);

      form.addEventListener('submit', async event => {
        event.preventDefault();
        await handleUpdateFrame(photo.id, {
          title: titleInput.value.trim(),
          location: locInput.value.trim(),
          alt: altInput.value.trim()
        });
      });

      li.append(form);
    }

    studioArchiveList.append(li);
  });
}

async function handleUpdateFrame(id, payload) {
  const session = token;
  if (!session || !apiBase || session === 'local-preview') return;
  busyFrameId = id;
  renderStudioArchive();
  setStudioStatus('Saving photograph details…');
  try {
    const { frame } = await request(`/frames/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${session}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    if (session !== token) return;
    const updated = toGalleryEntry(frame);
    const idx = archivePhotos.findIndex(p => p.id === id);
    if (idx >= 0) {
      archivePhotos[idx] = updated;
      loadingArchiveChanges?.add(id);
      renderStackDOM();
      renderGalleryStageDOM();
      if (state.view === 'detail' && state.selectedId === id) {
        detailCaption.textContent = updated.caption;
        detailCaption.hidden = !updated.caption;
        detailPreviewImg.alt = updated.alt;
      }
    }
    editingFrameId = null;
    setStudioStatus('Photograph updated.', 'ok');
  } catch (error) {
    if (session !== token) return;
    if (error.status === 401) lockStudio('Session expired. Unlock Studio to continue.');
    else setStudioStatus(error.message || 'Could not update photograph. Try again.', 'error');
  } finally {
    busyFrameId = null;
    if (session === token) renderStudioArchive();
  }
}

async function handleDeleteFrame(id) {
  const session = token;
  if (!session || !apiBase || session === 'local-preview') return;
  busyFrameId = id;
  renderStudioArchive();
  setStudioStatus('Removing photograph…');
  try {
    await request(`/frames/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session}` }
    });
    if (session !== token) return;
    archivePhotos = archivePhotos.filter(p => p.id !== id);
    loadingArchiveChanges?.add(id);
    if (state.view === 'detail' && state.selectedId === id) {
      closePhotoDetailToGallery();
    }
    renderStackDOM();
    renderGalleryStageDOM();
    confirmingDeleteId = null;
    setStudioStatus('Photograph removed from the archive.', 'ok');
  } catch (error) {
    if (session !== token) return;
    if (error.status === 401) lockStudio('Session expired. Unlock Studio to continue.');
    else setStudioStatus(error.message || 'Could not remove photograph. Try again.', 'error');
  } finally {
    busyFrameId = null;
    if (session === token) renderStudioArchive();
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
  loadingArchiveChanges = new Set();
  try {
    const collected = [];
    let cursor = null;
    let remoteCopy = null;
    for (let page = 0; page < 20; page++) {
      const query = cursor ? `/frames?before=${encodeURIComponent(cursor)}` : '/frames';
      const data = await request(query);
      if (page === 0 && data.copy) remoteCopy = data.copy;
      if (Array.isArray(data.frames) && data.frames.length) {
        collected.push(...data.frames);
      }
      if (!data.next) break;
      cursor = data.next;
    }

    if (remoteCopy?.text && remoteCopy?.trigger && remoteCopy.text.includes(remoteCopy.trigger)) {
      const normalized = normalizeCopyTrigger(remoteCopy.text, remoteCopy.trigger);
      if (normalized.text !== activeCopy.text || normalized.trigger !== activeCopy.trigger) {
        renderIntroCopy(normalized);
      }
      try {
        localStorage.setItem(COPY_STORAGE_KEY, JSON.stringify(normalized));
      } catch {}
    }

    // Preserve Studio changes made while the initial archive pages were loading.
    const fetchedPhotos = collected.filter(frame => !loadingArchiveChanges.has(String(frame.id))).map(toGalleryEntry);
    archivePhotos = [...archivePhotos, ...fetchedPhotos];
    renderStackDOM();
    renderGalleryStageDOM();
    renderStudioArchive();
  } catch (err) {
    console.warn('Could not load remote frames:', err);
  } finally {
    loadingArchiveChanges = undefined;
  }
}

function lockStudio(message = '', { keepUpload = false } = {}) {
  clearTimeout(sessionTimer);
  token = '';
  editingFrameId = null;
  confirmingDeleteId = null;
  busyFrameId = null;
  uploadBatch?.abort();
  uploadBatch = undefined;
  if (keepUpload) {
    syncUploadControls();
  } else {
    upload.reset();
    setUploadFiles([]);
  }
  copySubmitBtn.disabled = copyResetBtn.disabled = false;
  lockButton.disabled = false;
  studioTabs.hidden = true;
  studioWorkspace.hidden = true;
  lockButton.hidden = true;
  signIn.hidden = false;
  setStudioStatus(message, message ? 'error' : 'neutral');
  if (studio.open) password.focus();
}

function openStudio() {
  if (!studio.showModal) return;
  if (token) unlockStudioUI({ fresh: false });
  studio.showModal();
  if (!token) {
    requestAnimationFrame(() => password.focus());
  }
}

studio.addEventListener('close', () => {
  signInRequest?.abort();
  signIn.reset();
  if (!token) {
    setStudioStatus('');
  }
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
    unlockStudioUI({ fresh: true });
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
    unlockStudioUI({ fresh: true });
  } catch (error) {
    if (!attempt.signal.aborted) {
      const message = error.status || error.name === 'TimeoutError' ? error.message : 'Studio could not be reached. Try again.';
      setStudioStatus(message, 'error');
    }
  } finally {
    signInRequest = undefined;
    signIn.reset();
    submit.disabled = false;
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

upload.addEventListener('submit', async event => {
  event.preventDefault();
  const session = token;
  const files = uploadFiles;
  if (!session || !apiBase || uploadBatch || !files.length) return;

  const metadata = uploadMetadata.map(([field, input]) => [field, input.value.trim()]);
  const failures = [];
  const batch = new AbortController();
  uploadBatch = batch;
  lockButton.disabled = true;
  syncUploadControls();
  try {
    for (const [index, file] of files.entries()) {
      const progress = `${index + 1} / ${files.length}`;
      let entry;
      try {
        setStudioStatus(`Preparing ${progress}…`);
        const image = await prepareFile(file);
        if (batch.signal.aborted) return;
        const form = new FormData();
        for (const [field, value] of metadata) form.set(field, value);
        form.set('image', image, 'photograph');
        setStudioStatus(`Publishing ${progress}…`);
        const { frame } = await request('/frames', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session}` },
          body: form,
          signal: batch.signal,
          timeoutMs: 45000
        });
        if (!frame?.id) throw new Error('The archive returned an incomplete response. Try again.');
        entry = toGalleryEntry(frame);
      } catch (error) {
        if (batch.signal.aborted) return;
        if (error.status === 401) {
          setUploadFiles([...failures.map(failure => failure.file), ...files.slice(index)]);
          lockStudio('Session expired. Unlock Studio to continue.', { keepUpload: true });
          return;
        }
        failures.push({ file, message: error.message || 'Publishing failed. Try again.' });
        continue;
      }

      if (!archivePhotos.some(photo => photo.id === entry.id)) {
        archivePhotos.unshift(entry);
        loadingArchiveChanges?.add(entry.id);
        renderStackDOM();
        renderGalleryStageDOM();
        renderStudioArchive();
      }
    }

    const noun = files.length === 1 ? 'photograph' : 'photographs';
    if (failures.length) {
      setUploadFiles(failures.map(failure => failure.file));
      const details = failures.map(({ file, message }) => `${file.name} — ${message}`).join(' ');
      setStudioStatus(`Published ${files.length - failures.length} of ${files.length} ${noun}. ${failures.length} failed. ${details}`, 'error');
    } else {
      upload.reset();
      if (uploadDetailsEl) uploadDetailsEl.open = false;
      setUploadFiles([]);
      setStudioStatus(`Published ${files.length} ${noun}.`, 'ok');
    }
  } finally {
    if (uploadBatch === batch) {
      uploadBatch = undefined;
      lockButton.disabled = false;
      syncUploadControls();
    }
  }
});

if (apiBase && worksHidden) {
  loadPhotos();
}
