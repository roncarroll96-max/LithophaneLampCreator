// The 3D preview and what is on it: how the lamp is shown (lit, plain, thickness), the light's
// colour, reading the wall thickness, dragging the chosen photo and clicking text into place.

import { Preview, LIGHT_COLORS } from './preview.js';
import { app, $, changed, render, builtShape, photoList, selectedPhoto, isSheet, where } from './app.js';
import { grabPhoto, dragPhoto, dropPhoto, selectPhoto } from './photos.js';
import { fillsPlace } from './core/placement.js';
import { placementAt } from './core/textLayer.js';

export const preview = (() => {
  try {
    return new Preview($('viewport'));
  } catch (err) {
    // No WebGL (turned off, blocked, or a very old graphics driver): explain instead of dead buttons
    $('fatalMsg').textContent = 'Your browser could not start 3D graphics (WebGL). Turn on "Use graphics acceleration" '
      + 'in the browser settings, update the browser, or try another one (Chrome, Edge, Firefox or Safari).';
    $('fatal').hidden = false;
    throw err;
  }
})();

// ---------- Lit, plain or thickness ----------
/** Marks one button of a group as the chosen one. */
function choose(buttons, chosen) {
  for (const b of buttons) { b.classList.toggle('active', b === chosen); b.setAttribute('aria-pressed', String(b === chosen)); }
}
const views = [...document.querySelectorAll('.view-toggle .seg')];
for (const b of views) {
  b.addEventListener('click', () => {
    choose(views, b);
    preview.setMode(b.dataset.view);
    $('thickLegend').hidden = b.dataset.view !== 'thickness';
    $('lightPick').hidden = b.dataset.view !== 'glow';
  });
}
$('btnResetView').addEventListener('click', () => preview.frame());

/** The legend of the Thickness view: its ends are the thinnest and thickest wall. */
export function updateLegend() {
  $('thickMin').textContent = `${app.settings.tMin.toFixed(2)} mm`;
  $('thickMax').textContent = `${app.settings.tMax.toFixed(2)} mm`;
  $('thickHint').textContent = `Point at the ${where()} to read the wall thickness.`;
}

// The light's colour: a viewer preference, remembered in this browser (not saved in projects)
{
  let pick = 'warm';
  try { const v = localStorage.getItem('lightColor'); if (LIGHT_COLORS[v]) pick = v; } catch { /* storage blocked */ }
  const dots = Object.entries(LIGHT_COLORS).map(([key, c]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'light-dot'; b.dataset.light = key; b.title = `${c.label} light`;
    b.setAttribute('aria-label', `${c.label} light`);
    b.style.background = `rgb(${c.rgb.map((x) => Math.round(x * 255)).join(',')})`;
    b.addEventListener('click', () => {
      choose(dots, b); preview.setLightColor(key);
      try { localStorage.setItem('lightColor', key); } catch { /* storage blocked */ }
    });
    return b;
  });
  $('lightPick').append(...dots);
  choose(dots, dots.find((b) => b.dataset.light === pick));
  preview.setLightColor(pick);
}

// ---------- Pointing at the lamp ----------
/** What is on the lamp where the pointer is. */
const at = (h) => { const ev = {}; app.field.eval(h.u * 2 * Math.PI, Math.min(1, Math.max(0, h.v)), ev); return ev; };

preview.onHover = (h) => {
  const box = $('thickReadout');
  if (!h || !app.field) { box.hidden = true; return; }
  const ev = at(h);
  box.textContent = `${ev.t.toFixed(2)} mm${ev.raise > 0.01 ? ` + ${ev.raise.toFixed(2)} raised` : ''}`;
  box.style.left = `${h.x}px`; box.style.top = `${h.y}px`;
  box.hidden = false;
};

const onPhotos = () => app.step === 'photo' || app.step === 'adjust';
const placingText = () => app.step === 'extras' && app.part.extras === 'text';

// Pressing on the chosen photo takes hold of it; pressing anywhere else turns the view as usual
preview.onDragStart = (h) => onPhotos() && grabPhoto(h);
preview.onDragMove = (h) => { dragPhoto(h); if (!app.dragged) { app.dragged = true; updateHint(); } };
preview.onDragEnd = dropPhoto;

// A click chooses the photo there, or puts the text there
preview.onPick = (h) => {
  const shape = builtShape();
  if (!shape || !app.field) return;
  if (onPhotos()) {
    const id = at(h).photoId;
    if (id && id !== app.selectedPhoto) selectPhoto(id);
  } else if (placingText()) {
    const it = app.settings.texts.find((t) => t.id === app.selectedText);
    if (!it) return;
    const ev = isSheet() ? at(h) : null;
    Object.assign(it, ev ? { panelX: +ev.u.toFixed(1), panelY: +ev.v.toFixed(1) } : placementAt(shape, h.u * 2 * Math.PI, Math.min(1, Math.max(0, h.v))));
    changed(); render();
  }
};

/** One short line on the preview: what can be done there in this step. */
export function updateHint() {
  const touch = matchMedia('(hover: none)').matches, cfg = selectedPhoto();
  const text = app.step === 'photo' && !photoList().length && !app.loadingPhotos ? (touch ? '' : 'Drop your photos here')
    : onPhotos() && cfg && !app.dragged ? (fillsPlace(app.settings, cfg) ? 'Drag the photo to choose what shows' : 'Drag the photo to move it')
    : placingText() && app.selectedText ? `${touch ? 'Tap' : 'Click'} the ${where()} to put the text there`
    : '';
  $('viewHint').textContent = text;
  $('viewHint').hidden = !text;
}
