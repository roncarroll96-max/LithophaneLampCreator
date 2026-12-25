// The app's state, and the few things every screen needs: which shape it is, telling the app that
// something changed, and short messages. main.js plugs in what happens on a change (see `wire`).

import { defaultSettings, SHAPES } from './core/settings.js';
import { bodyOf } from './core/lamp.js';
import { stepOrBefore } from './core/flow.js';
import { familyOf } from './core/placement.js';
import { lanternOptions } from './core/lantern.js';

export const $ = (id) => document.getElementById(id);

/** All of the app's state in one object. */
export const app = {
  settings: defaultSettings(),
  // Where the user is in the flow (see core/flow.js), and the parts of the steps that have several
  step: 'shape',
  visited: ['shape'], // steps already seen (they get a tick)
  part: { adjust: 'position', extras: 'lines' },
  folds: {},          // which folded-up sections are open, by name
  // Loaded pictures by photo id: { blob, name, base: { w, h, lum, alpha }, processed: { w, h, data, alpha }, dirty }
  images: {},
  selectedPhoto: null, // id of the photo being edited
  selectedText: null,  // id of the text being edited
  loadingPhotos: 0,    // photos still being opened (they count towards the limit)
  projectGen: 0,       // goes up on New / Open, so a photo still loading for the old project is dropped
  // The lamp as built from the settings
  shape: null,
  collar: null,
  field: null,
  placedFor: null,     // { family, shape } the photo and text positions were made for (see core/placement.js)
  places: {},          // by family: where everything was when that kind of shape was last used
  textMasks: null,     // rendered text masks by item id
  moonPrep: null,      // prepared NASA Moon maps (loaded on first use)
  moonMap: null,       // Moon brightness for the current crater depth
  moonMapCraters: null,
  moonFailed: false,   // the Moon maps could not be loaded (retry from the Specs step)
  baseInfo: null,      // sizes of the current base (see core/base.js)
  baseKey: null,       // settings the preview base was last built from
  showOriginal: false, // the grey map shows the photo as it came
  dirty: { shape: true, field: true },
  edits: 0,            // goes up on every change
  exporting: null,     // { id, name, value (0..1), stop() } while a file is being built
  exported: [],        // what was saved since the last change, newest first
};

/** What the other parts of the app do when something changes. */
export const wire = {
  render: null,  // main.js: draws the open step
  update: null,  // build.js: rebuilds the lamp and its preview
  base: null,    // build.js: rebuilds only the base under it
  colors: null,  // build.js: the Christmas lantern's preview colours
  save: null,    // projects.js: the automatic save
};

let drawPending = 0, focusNext = null;
/** Redraws the step that is open (once, right after the current event). focusKey: the control to put the cursor in. */
export function render(focusKey = null) {
  focusNext = focusKey || focusNext;
  if (!drawPending) drawPending = setTimeout(() => { drawPending = 0; const key = focusNext; focusNext = null; wire.render(key); });
}

/** Opens a step (or the one before it, when this lamp doesn't have that one). */
export function goTo(id) {
  const to = stepOrBefore(app.settings, id);
  if (to === app.step) return;
  app.step = to;
  if (!app.visited.includes(to)) app.visited.push(to);
  wire.save(); render('step-title');
}

// ---------- Which lamp is it? ----------
export const isPanel = () => bodyOf(app.settings) === 'panel';
export const isLantern = () => bodyOf(app.settings) === 'lantern';
export const isCylinder = () => bodyOf(app.settings) === 'cylinder';
export const isCube = () => bodyOf(app.settings) === 'cube';
export const isMoon = () => SHAPES[app.settings.shape]?.markings === 'moon';
/** Flat shapes, rolled up or not (panel, lantern, cylinder): things are placed in mm on a sheet. */
export const isSheet = () => isPanel() || isLantern() || isCylinder();
/** "ball", "cube", "panel"... for sentences about the lamp. */
export function where() {
  const fam = familyOf(app.settings);
  return fam !== 'ball' ? fam : isMoon() ? 'Moon' : app.settings.shape === 'football' ? 'football' : 'ball';
}
export const lanternSides = () => lanternOptions(app.settings).sides;
/** The shape, once it has been built for the kind of lamp now chosen (null just after a switch). */
export const builtShape = () => (app.shape && app.placedFor?.family === familyOf(app.settings) ? app.shape : null);

// ---------- Photos ----------
export const photoList = () => app.settings.photos;
export const hasPhotos = () => photoList().some((p) => app.images[p.id]);
export const selectedPhoto = () => photoList().find((p) => p.id === app.selectedPhoto) || null;
/** A photo's height / width. */
export const photoAspect = (cfg) => { const im = app.images[cfg.id]; return im ? im.base.h / im.base.w : 1; };

// ---------- Changes ----------
let rafPending = false, idleTimer = null, baseTimer = null;
/**
 * Call after changing a setting. group: 'shape' (the shape itself changed), 'tone' (the selected
 * photo's brightness settings), 'base' (only the base under the lamp), 'colour' (only the
 * preview's colours) or 'field' (anything else).
 * A quick, coarse update follows at once and a sharp one when the changes stop.
 */
export function changed(group = 'field') {
  if (group === 'colour') { wire.colors(); wire.save(); return; }
  app.edits++; app.exported = [];
  // A base setting doesn't change a ball or cube, only the base under it: rebuild just that.
  // (On a sheet shape the light also steers even glow, so the lamp updates too.)
  if (group === 'base' && !isSheet()) {
    clearTimeout(baseTimer);
    baseTimer = setTimeout(() => wire.base(), 280);
    wire.save();
    return;
  }
  if (group === 'tone') { const im = app.images[app.selectedPhoto]; if (im) im.dirty = true; }
  if (group === 'shape') app.dirty.shape = true;
  app.dirty.field = true;
  if (!rafPending) {
    rafPending = true;
    const run = () => { rafPending = false; wire.update(true); };
    // (a new shape takes a moment to build: let the screen show the click first)
    requestAnimationFrame(app.dirty.shape ? () => setTimeout(run) : run);
  }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => wire.update(false), 280);
  wire.save();
}

// ---------- Messages ----------
let toastTimer;
/** A short message. kind: '' or 'err'. action: { label, run } adds a button (Undo). */
export function toast(msg, kind = '', action = null) {
  const t = $('toast');
  t.textContent = msg; t.className = 'toast ' + kind; t.hidden = false;
  if (action) {
    const b = document.createElement('button');
    b.className = 'btn small toast-action'; b.textContent = action.label;
    b.addEventListener('click', () => { t.hidden = true; action.run(); });
    t.append(b);
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, kind === 'err' || action ? 7000 : 3500);
}
