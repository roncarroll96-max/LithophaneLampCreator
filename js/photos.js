// The photos on the lamp: opening files, laying them out, dragging them in the preview, and the
// small grey pictures of them in the panel.

import { app, $, wire, changed, render, toast, builtShape, photoList, selectedPhoto, photoAspect, isPanel, isLantern, isCylinder, isSheet, where, lanternSides } from './app.js';
import { decodeImage, extractLuma, autoAdjust, processPhoto, shrinkBase, drawGray } from './image.js';
import { defaultPhotoSettings } from './core/settings.js';
import { takesPhotos } from './core/flow.js';
import {
  maxPhotos, newPhotoSpot, fillsPlace, collage, roundCylinder, fitToFaces, moveToPlace, familyOf, fillWindow, slidePhoto, wrapTo,
} from './core/placement.js';
import { placementAt } from './core/textLayer.js';
import { THETA_FRONT } from './core/shapes.js';

// ---------- The file pickers ----------
let replacing = null;
/** Asks for one or more photos to add. */
export const pickPhotos = () => $('filePhoto').click();
/** Asks for another picture to put in this photo's place. */
export const pickReplacement = (cfg) => { replacing = cfg.id; $('fileReplace').click(); };
$('filePhoto').addEventListener('change', (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (files.length) addPhotos(files);
});
$('fileReplace').addEventListener('change', (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) replacePhoto(replacing, f);
});

const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const photoRoom = () => maxPhotos(app.settings) - photoList().length - app.loadingPhotos;
const fullText = () => (isLantern() ? `This lantern holds ${lanternSides()} photos, one on each side. Remove one first.`
  : `This ${where()} holds ${maxPhotos(app.settings)} photos. Remove one first.`);

/** The shape as chosen now (built first when it was only just picked). */
function shapeNow() {
  if (app.dirty.shape || !builtShape()) wire.update(true);
  return builtShape();
}

// ---------- Opening files ----------
/** Re-encodes the photo at working size: JPEG, or PNG when it has transparency to keep. */
async function normalizedBlob(image, w, h, keepAlpha) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(image, 0, 0, w, h);
  return new Promise((resolve) => (keepAlpha ? c.toBlob(resolve, 'image/png') : c.toBlob(resolve, 'image/jpeg', 0.92)));
}
/** Reads one picture file. fresh: it is new (not from a saved project), so keep a copy at working size. */
async function readPicture(blob, name, fresh) {
  const image = await decodeImage(blob);
  try {
    const base = extractLuma(image);
    const stored = fresh ? await normalizedBlob(image, base.w, base.h, !!base.alpha) : blob;
    return { blob: stored, name: name || 'photo', base, processed: null, dirty: true };
  } finally {
    image.close?.();
  }
}
const isSmall = (im) => Math.max(im.base.originalW, im.base.originalH) < 900;
function busy(text) { $('busy').hidden = !text; $('busy').textContent = text || ''; }

/**
 * Adds photos: the first goes in the first free place (the front), the next in the next one, and
 * so on. Several at once become a collage on an empty panel, and go side by side round a cylinder.
 */
export async function addPhotos(files) {
  const s = app.settings, gen = app.projectGen;
  const stale = () => gen !== app.projectGen; // another project was opened meanwhile
  if (!takesPhotos(s)) {
    s.moon.mode = 'photo'; changed('field');
    toast('The Moon was set to "Photo + Moon" so your photo shows. You can change it back under Specs.');
  }
  const take = [...files].slice(0, Math.max(0, photoRoom()));
  if (!take.length) { toast(fullText(), 'err'); return; }
  // Several at once are laid out together, unless photos were already placed here by hand
  const together = take.length > 1 && (isPanel() || isCylinder()) && photoList().every((c) => fillsPlace(s, c));
  app.loadingPhotos += take.length;
  let added = 0, small = 0;
  const failed = [];
  try {
    for (const [i, f] of take.entries()) {
      busy(take.length > 1 ? `Opening photo ${i + 1} of ${take.length}…` : 'Opening photo…');
      let im = null;
      try { im = await readPicture(f, f.name, true); } catch { failed.push(f.name || 'one file'); }
      if (stale()) return;
      app.loadingPhotos--;
      if (!im) continue;
      const shape = shapeNow();
      const cfg = { ...defaultPhotoSettings(), ...newPhotoSpot(s, shape, s.photos), ...autoAdjust(im.base), id: newId() };
      app.images[cfg.id] = im;
      if (!s.photos.length) s.panel.photoId = cfg.id; // a "Match photo" panel takes this one's shape
      s.photos.splice(added++, 0, cfg); // on top of the older ones, in the order they were picked
      if (isSmall(im)) small++;
      if (together && s.photos.length > 1) layOut(shape);
      if (added === 1) app.selectedPhoto = cfg.id;
      changed('field'); render();
    }
  } finally {
    if (!stale()) busy('');
  }
  if (failed.length) toast(`${failed.length > 1 ? 'These files' : `"${failed[0]}"`} could not be opened in this browser. Try JPG or PNG.`, 'err');
  else if (files.length > take.length) toast(`Added ${added} of ${files.length} photos: this ${where()} holds ${maxPhotos(s)}.`, 'err');
  else if (small) toast(`${added > 1 ? 'Some of these photos are' : 'This photo is'} small (low resolution), so it may look blurry on the ${where()}.`, 'err');
}

/** Puts another picture in a photo's place; it keeps its spot, and the light is adjusted for the new one. */
export async function replacePhoto(id, file) {
  const s = app.settings, gen = app.projectGen;
  busy('Opening photo…');
  try {
    const im = await readPicture(file, file.name, true);
    const cfg = s.photos.find((p) => p.id === id);
    if (gen !== app.projectGen || !cfg) return;
    Object.assign(cfg, autoAdjust(im.base), { zoom: 1, panX: 0, panY: 0, rotate: 0, invert: false });
    app.images[id] = im;
    changed('field'); render();
    if (isSmall(im)) toast(`This photo is small (low resolution), so it may look blurry on the ${where()}.`, 'err');
  } catch (err) {
    toast(err.message || 'Could not open that photo.', 'err');
  } finally {
    if (gen === app.projectGen) busy('');
  }
}

/** Fills in the pictures of an opened project. files: [{ id, name, blob }] */
export async function restorePhotos(files) {
  const s = app.settings, gen = app.projectGen, wanted = s.photos.length;
  if (!wanted) return;
  busy(wanted > 1 ? 'Opening your photos…' : 'Opening your photo…');
  for (const f of files) {
    if (!s.photos.some((p) => p.id === f.id)) continue;
    const im = await readPicture(f.blob, f.name, false).catch(() => null);
    if (gen !== app.projectGen) return; // another project was opened meanwhile
    if (im) { app.images[f.id] = im; changed(); render(); }
  }
  busy('');
  const lost = s.photos.filter((p) => !app.images[p.id]).length;
  s.photos = s.photos.filter((p) => app.images[p.id]);
  if (lost) { toast(`${lost > 1 ? `${lost} photos` : 'One photo'} in this project could not be opened.`, 'err'); changed(); render(); }
}

// ---------- Changing the list ----------
/** Chooses the photo to work on. */
export function selectPhoto(id) { app.selectedPhoto = id; app.showOriginal = false; render(); }
/** Lays the photos out together: a collage on a panel, side by side round a cylinder, one per cube face. */
export function layOut(shape = shapeNow()) {
  const s = app.settings;
  if (isPanel()) collage(s, shape, s.photos, photoAspect);
  else if (isCylinder()) roundCylinder(shape, s.photos);
  else fitToFaces(s, shape, s.photos);
  changed('field'); render();
}
export function movePhotoTo(cfg, k) {
  moveToPlace(app.settings, shapeNow(), photoList(), cfg, k);
  changed('field'); render();
}
/** Moves a photo up (-1) or down (1) the list: higher up is in front where photos overlap. */
export function reorderPhoto(cfg, by) {
  const list = photoList(), i = list.indexOf(cfg), j = i + by;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  changed('field'); render();
}
/** The same picture once more, in the next free place. */
export function copyPhoto(cfg) {
  const s = app.settings, src = app.images[cfg.id];
  if (!src || photoRoom() < 1) return;
  const copy = { ...structuredClone(cfg), ...newPhotoSpot(s, shapeNow(), s.photos), id: newId() };
  // (a window of another shape shows another part of the picture: start its crop again)
  if (isPanel() || isCylinder()) Object.assign(copy, { zoom: 1, panX: 0, panY: 0 });
  s.photos.unshift(copy);
  app.images[copy.id] = { ...src, processed: null, dirty: true };
  app.selectedPhoto = copy.id;
  changed('field'); render();
}
export function removePhoto(cfg) {
  const s = app.settings, list = s.photos, i = list.indexOf(cfg), im = app.images[cfg.id];
  const gen = app.projectGen, family = familyOf(s);
  list.splice(i, 1); delete app.images[cfg.id];
  if (app.selectedPhoto === cfg.id) app.selectedPhoto = (list[i] || list[i - 1])?.id ?? null;
  changed('field'); render();
  toast('Photo removed.', '', {
    label: 'Undo',
    run: () => {
      if (gen !== app.projectGen || photoRoom() < 1) return;
      if (family !== familyOf(s)) Object.assign(cfg, newPhotoSpot(s, shapeNow(), s.photos)); // another shape by now
      s.photos.splice(Math.min(i, s.photos.length), 0, cfg); app.images[cfg.id] = im;
      app.selectedPhoto = cfg.id;
      changed('field'); render();
    },
  });
}

// ---------- The adjusted pictures ----------
/**
 * Brings every photo's adjusted picture up to date. While a slider moves (quick), a small copy is
 * adjusted; the full-size picture follows when it stops. Returns true when any changed.
 */
export function updatePictures(quick) {
  let any = false;
  for (const cfg of photoList()) {
    const im = app.images[cfg.id];
    if (!im) continue;
    if (quick && im.dirty && im.processed) {
      im.small ||= shrinkBase(im.base);
      im.processed = processPhoto(im.small, cfg); im.dirty = false; im.needFull = true; any = true;
    } else if (!im.processed || im.dirty || (!quick && im.needFull)) {
      im.processed = processPhoto(im.base, cfg); im.dirty = false; im.needFull = false; any = true;
    }
  }
  return any;
}
/** The adjusted picture of every photo, by id (what the thickness field draws). */
export function processedPictures() {
  const m = {};
  for (const p of photoList()) { const im = app.images[p.id]; if (im && im.processed) m[p.id] = im.processed; }
  return m;
}

/** What shows in a cut-out photo's empty area on the lamp. */
const behind = (cfg) => (cfg.background === 'bright' ? 1 : cfg.background === 'dark' ? 0 : app.settings.photo.surround);
/** Draws the grey maps: <canvas data-photo="id"> small ones, and #thumb, the selected photo's big one. */
export function drawThumbs() {
  for (const c of document.querySelectorAll('canvas[data-photo]')) {
    const cfg = photoList().find((p) => p.id === c.dataset.photo), im = cfg && app.images[cfg.id];
    if (im?.processed) drawGray(c, im.processed, 160, behind(cfg));
  }
  const big = $('thumb'), cfg = selectedPhoto(), im = cfg && app.images[cfg.id];
  const src = im && (app.showOriginal ? im.base : im.processed);
  if (big && src) drawGray(big, src, 640, behind(cfg));
}

// ---------- Dragging the selected photo on the lamp ----------
let grab = null;
const inside = (h) => [h.u * 2 * Math.PI, Math.min(1, Math.max(0, h.v))];
/** Pressed on the lamp at h: takes hold of the selected photo if that is what's there. */
export function grabPhoto(h) {
  const shape = builtShape(), cfg = selectedPhoto(), s = app.settings;
  if (!cfg || !app.field || !shape) return false;
  const ev = {};
  app.field.eval(...inside(h), ev);
  if (ev.photoId !== cfg.id) return false;
  const start = { panX: cfg.panX, panY: cfg.panY };
  if (isSheet()) {
    const u0 = ev.u, v0 = ev.v, x0 = cfg.panelX, y0 = cfg.panelY, round = shape.kind === 'cylinder';
    const all = round ? shape.C : shape.kind === 'lantern' ? shape.sides * shape.sideW : 0; // once round it
    const win = fillsPlace(s, cfg) ? fillWindow(s, shape, cfg) : null;
    grab = (at) => {
      app.field.eval(...inside(at), ev);
      const du = all ? wrapTo(ev.u - u0, all) : ev.u - u0, dv = ev.v - v0;
      if (win) { slidePhoto(cfg, start, du, dv, win, photoAspect(cfg)); return; }
      const x = x0 + du, y = y0 + dv, X = shape.W / 2, Y = shape.H / 2;
      cfg.panelX = +(round ? wrapTo(x, shape.C) : Math.max(-X, Math.min(X, x))).toFixed(1);
      cfg.panelY = +Math.max(-Y, Math.min(Y, y)).toFixed(1);
    };
    return true;
  }
  const from = placementAt(shape, ...inside(h));
  if (fillsPlace(s, cfg)) { // fitted to a cube's face: the picture slides inside it
    const win = fillWindow(s, shape, cfg), top = cfg.cubeFace === 4, a = THETA_FRONT + (cfg.around * Math.PI) / 180;
    const right = top ? [1, 0] : [-Math.sin(a), Math.cos(a)]; // the way right is on that face
    const at0 = [ev.sx, ev.sy, ev.sz];
    grab = (at) => {
      app.field.eval(...inside(at), ev);
      const dx = ev.sx - at0[0], dy = ev.sy - at0[1];
      slidePhoto(cfg, start, dx * right[0] + dy * right[1], top ? dy : ev.sz - at0[2], win, photoAspect(cfg));
    };
    return true;
  }
  const dA = wrapTo(cfg.around - from.around, 360), dY = cfg.centerY - from.up;
  grab = (at) => {
    const p = placementAt(shape, ...inside(at));
    cfg.around = +wrapTo(p.around + dA, 360).toFixed(1);
    cfg.centerY = +Math.min(shape.elev(1), Math.max(shape.elev(0.03), p.up + dY)).toFixed(1);
  };
  return true;
}
export function dragPhoto(h) { if (grab && h) { grab(h); changed('field'); } }
export function dropPhoto() { if (grab) { grab = null; render(); } }
