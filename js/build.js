// Builds the lamp from the settings and shows it in the preview: a quick, coarse version while
// something is changing, and a sharp one when it stops. The export builds its own full-size parts.

import { app, wire, changed, render, toast, builtShape, photoAspect, isSheet, isPanel, isLantern, isCylinder, isMoon } from './app.js';
import { preview, updateLegend } from './view.js';
import { updatePictures, processedPictures, drawThumbs } from './photos.js';
import { buildTextMasks, masksCurrent } from './text.js';
import { loadMoon } from './moonData.js';
import { bodyOf, buildLampShape, createLampField } from './core/lamp.js';
import { familyOf, fillSides, moveToShape, recogniseFaces, refitFaces, rememberPlaces, rescale } from './core/placement.js';
import { collarDims, maxOpening } from './core/settings.js';
import { resolvePanelSize } from './core/panel.js';
import { buildBase } from './core/base.js';
import { buildLid } from './core/lid.js';
import { lanternFrameMesh } from './core/lantern.js';
import { trimPreviewMesh, BODY_COLORS, TRIM_COLORS } from './core/christmas.js';
import { moonMap } from './core/moon.js';
import { meshSdf, gridStep } from './core/sdf.js';

const shown = { body: null, bumpy: false, fine: false }; // what the preview's surface was last built from

wire.update = (quick) => {
  const s = app.settings;
  try {
    if (updatePictures(quick)) drawThumbs();
    if (isPanel()) matchPhoto(s);
    const reshaped = app.dirty.shape || !builtShape();
    if (reshaped) reshape(s);
    if (isLantern()) fillSides(s, s.photos);
    if (familyOf(s) === 'cube') refitFaces(s, app.shape, s.photos);
    ensureTextMasks();
    app.field = createLampField(s, app.shape, processedPictures(), app.textMasks, isMoon() ? ensureMoon() : null);
    // The 3D surface only changes with the shape, raised parts or picture detail on the outside
    // (otherwise tone, photos and carved text only change the glow picture on it); a quick, coarse
    // surface gets its sharp one when things are still
    const bumpy = app.field.hasRaised || !!app.field.reliefOutside;
    if (reshaped || bumpy || shown.bumpy !== bumpy || (!quick && !shown.fine)) {
      preview.updateGeometry(app.field, !quick);
      shown.fine = !quick;
    }
    shown.bumpy = bumpy;
    updateLegend();
    preview.updateTexture(app.field, s, !quick);
    if (!quick) { app.dirty.field = false; wire.base(); if (app.step === 'export') render(); }
  } catch (err) {
    console.error(err);
    toast(err.message || String(err), 'err');
  }
};

/** A rectangle panel can take its photo's shape (the first photo that was added). */
function matchPhoto(s) {
  const from = s.photos.find((p) => p.id === s.panel.photoId) || s.photos.at(-1);
  if (from && !app.images[from.id]) return; // still being opened: keep the size it was saved with
  const size = resolvePanelSize(s.panel, from ? photoAspect(from) : null);
  if (size.width !== s.panel.width || size.height !== s.panel.height) { Object.assign(s.panel, size); app.dirty.shape = true; }
}

/** Builds the shape again and brings the photos and the text along to it. */
function reshape(s) {
  const was = app.placedFor, family = familyOf(s), body = bodyOf(s);
  if (!isSheet()) {
    const most = maxOpening(s);
    if (s.opening.diameter > most && most >= 20) {
      s.opening.diameter = most;
      toast(`The opening was made smaller (${most} mm) to fit this lamp size.`);
    }
  }
  const shape = buildLampShape(s);
  if (was && was.family !== family) {
    app.places[was.family] = rememberPlaces(was.shape, s.photos, s.texts);
    moveToShape(s, shape, was, s.photos, s.texts, app.places[family], photoAspect);
  } else if (was) rescale(s, was.shape, shape, s.photos, s.texts);
  else if (family === 'cube') recogniseFaces(s, shape, s.photos);
  Object.assign(app, { shape, collar: isSheet() ? null : collarDims(s), placedFor: { family, shape } });
  app.dirty.shape = false;

  const other = !was || body !== shown.body; // another kind of lamp: don't leave the old base under it
  if (other) { preview.clearBase(); app.baseInfo = null; app.baseKey = null; }
  shown.body = body;
  preview.updateStand(shape, app.collar, s);
  if (other) preview.frame(); else preview.settle();
  render(); // (the step shows sizes that come from the shape)
}

// ---------- The base under the lamp (a coarse version of the real one) ----------
wire.colors = () => {
  const L = app.settings.lantern;
  preview.setLanternColors(BODY_COLORS[L.bodyColor] ?? BODY_COLORS.green, TRIM_COLORS[L.trimColor] ?? TRIM_COLORS.gold);
};

wire.base = () => {
  const s = app.settings, shape = builtShape();
  if (!shape) return;
  // What the base depends on (the lantern's preview colours only recolour it)
  const key = JSON.stringify([s.base, s.shape, s.diameter, s.footballLength, s.footballWidth, s.footballTip, s.cube, s.opening, s.tMax,
    isPanel() ? s.panel : null, isLantern() ? { ...s.lantern, bodyColor: null, trimColor: null } : null, isCylinder() ? s.cylinder : null]);
  if (key === app.baseKey) return;
  const first = app.baseKey == null;
  app.baseKey = key;
  try {
    if (isLantern()) { // the lantern's frame: base, pillars and top
      const frame = lanternFrameMesh(s, meshSdf), xmas = s.lantern.theme === 'christmas';
      app.baseInfo = frame.info;
      preview.setBase(frame.positions, frame.indices, { ...frame.info, colored: xmas, trim: xmas ? trimPreviewMesh(s, meshSdf) : null });
      wire.colors();
    } else {
      const base = buildBase(s, shape);
      app.baseInfo = base?.info || null;
      if (!base) preview.clearBase(); // a panel without a base
      else {
        let mesh = meshSdf(base.sdf, base.bounds, gridStep(base.bounds, 1.2, 3e6));
        // A cylinder's lid is shown on its top, with the base (it is not a lithophane either)
        const lid = isCylinder() ? buildLid(s, shape) : null;
        if (lid) mesh = joinMeshes(mesh, meshSdf(lid.sitSdf, lid.sitBounds, 0.8), base.info.seatFloor + shape.H);
        preview.setBase(mesh.positions, mesh.indices, base.info);
      }
    }
    if (first) preview.refit(); else preview.settle();
    if (['specs', 'base', 'export'].includes(app.step)) render(); // (they show its size)
  } catch (err) {
    console.error(err);
  }
};

/** Two meshes as one, the second raised by dz. */
function joinMeshes(a, b, dz) {
  const positions = new Float32Array(a.positions.length + b.positions.length);
  positions.set(a.positions);
  for (let i = 0; i < b.positions.length; i += 3) {
    const o = a.positions.length + i;
    positions[o] = b.positions[i]; positions[o + 1] = b.positions[i + 1]; positions[o + 2] = b.positions[i + 2] + dz;
  }
  const indices = new Uint32Array(a.indices.length + b.indices.length), nv = a.positions.length / 3;
  indices.set(a.indices);
  for (let i = 0; i < b.indices.length; i++) indices[a.indices.length + i] = b.indices[i] + nv;
  return { positions, indices };
}

// ---------- The Moon maps (loaded the first time the Moon is chosen) ----------
let moonLoading = false;
function ensureMoon() {
  if (!app.moonPrep) {
    if (!moonLoading && !app.moonFailed) {
      moonLoading = true;
      loadMoon()
        .then((prep) => { app.moonPrep = prep; changed(); })
        .catch((err) => {
          console.error(err); app.moonFailed = true;
          toast(`The Moon maps could not be loaded: ${err.message || err}`, 'err');
        })
        .finally(() => { moonLoading = false; render(); });
    }
    return null;
  }
  const { craters } = app.settings.moon;
  if (!app.moonMap || app.moonMapCraters !== craters) {
    app.moonMap = moonMap(app.moonPrep, craters);
    app.moonMapCraters = craters;
  }
  return app.moonMap;
}

// ---------- Text (drawn from the fonts in the background, then the preview follows) ----------
let drawingText = false;
function ensureTextMasks() {
  const items = app.settings.texts;
  if (drawingText || masksCurrent(items, app.textMasks)) return;
  drawingText = true;
  buildTextMasks(items)
    .then((m) => { app.textMasks = m; changed(); })
    .catch((err) => { console.error(err); toast(`Text could not be drawn: ${err.message || err}`, 'err'); })
    .finally(() => { drawingText = false; });
}
