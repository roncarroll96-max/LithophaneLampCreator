// Step 4: adjust the chosen photo: where it sits and what shows, its light and dark, its edges, and
// the background of a cut-out.

import { app, changed, render, toast, builtShape, photoList, selectedPhoto, photoAspect, isCube, isPanel, isLantern, isCylinder, where } from '../app.js';
import { el, section, note, caption, button, slider, choice, checkbox, checkRow, subTabs, mm, pct, deg, num2 } from '../ui.js';
import { fillsPlace, setFill, fitToFaces, placeOf, placeNames } from '../core/placement.js';
import { autoAdjust } from '../image.js';
import { drawThumbs, selectPhoto } from '../photos.js';
import { placeSelect } from './photo.js';

export function adjustStep() {
  const cfg = selectedPhoto(), im = cfg && app.images[cfg.id];
  if (!im) {
    return [el('div', { class: 'drop-card' },
      el('span', { class: 'drop-icon', 'aria-hidden': 'true' }),
      el('p', { class: 'drop-or' }, app.loadingPhotos ? 'Opening your photo…' : 'There is no photo to adjust yet. Choose one in the Photo step.'))];
  }
  const P = (key) => `photos.${photoList().indexOf(cfg)}.${key}`;
  const tabs = subTabs('adjust', {
    position: 'Position', tone: 'Light and dark',
    ...(fillsPlace(app.settings, cfg) ? {} : { edges: 'Edges' }),
    ...(im.base.alpha ? { cutout: 'Background' } : {}),
  });
  return [photoStrip(), tabs, ...{ position, tone, edges, cutout }[app.part.adjust](cfg, P, im)];
}

/** Several photos: small pictures to pick the one to adjust. */
function photoStrip() {
  const list = photoList(), s = app.settings, shape = builtShape();
  if (list.length < 2) return null;
  const names = placeNames(s);
  return el('div', { class: 'photo-strip', role: 'group', 'aria-label': 'Photo to adjust' }, list.map((c, i) => {
    const on = c.id === app.selectedPhoto, k = names && shape ? placeOf(s, shape, c) : null;
    const label = k != null ? names[k] : `Photo ${i + 1}`;
    return el('button', {
      type: 'button', class: 'strip-item' + (on ? ' active' : '') + (c.hidden ? ' is-hidden' : ''), 'aria-pressed': String(on),
      title: app.images[c.id]?.name, 'data-key': `strip-${c.id}`, onclick: () => selectPhoto(c.id),
    }, el('canvas', { 'data-photo': c.id, width: 1, height: 1 }), el('span', {}, label));
  }));
}

// ---------- Position ----------
function position(cfg, P) {
  const s = app.settings, fills = fillsPlace(s, cfg), place = placeSelect(cfg);
  const reset = (label, values) => button(label, () => { Object.assign(cfg, values); changed(); render(); });
  const setFills = (on) => {
    if (!isCube()) setFill(s, builtShape(), cfg, on);
    else if (!on) cfg.cubeFace = null;
    else {
      fitToFaces(s, builtShape(), photoList(), [cfg]);
      if (cfg.cubeFace == null) toast('Every side already has a photo. Move or remove one first.', 'err');
    }
    changed(); render();
  };
  const fillLabel = isCube() ? 'Fit to a side of the cube' : isCylinder() ? 'Go round the cylinder' : isPanel() ? 'Fill the whole panel' : null;
  const crop = section(fills ? null : 'Which part of the photo shows',
    slider(P('zoom'), 'Zoom', 0.5, 4, 0.01, { fmt: (v) => `${(+v).toFixed(2)}×` }),
    slider(P('panX'), 'Picture left / right', -0.5, 0.5, 0.005, { fmt: num2 }),
    slider(P('panY'), 'Picture up / down', -0.5, 0.5, 0.005, { fmt: num2 }),
    slider(P('rotate'), 'Turn', -180, 180, 0.5, { fmt: deg }),
    reset('Reset', { zoom: 1, panX: 0, panY: 0, rotate: 0 }));
  return [
    section(null,
      place ? el('div', { class: 'row' }, el('span', { class: 'grow' }, isLantern() ? 'Side' : 'Place'), place) : null,
      fillLabel ? checkRow(fillLabel, fills, setFills, 'fills') : null,
      fills && isCylinder() ? slider('cylinder.wrap', 'How far round', 0.2, 1, 0.01, { fmt: (v) => (+v >= 0.995 ? 'All the way' : pct(v)), live: true }) : null,
      fills && isCylinder() ? note(s.cylinder.wrap >= 0.995 ? 'The photo\'s two ends fade into each other at the back.' : 'A window at the front; the rest glows plain.') : null,
      isLantern() ? note(s.lantern.theme === 'christmas'
        ? `The Christmas frames cover the outer ${Math.round(s.lantern.trimCover)} mm of the picture.` : 'The pillars cover about 6 mm of the picture on the left and right.') : null,
      fills ? null : windowSliders(P)),
    crop,
  ];
}

/** Where a photo's window is on the lamp, and how big. */
function windowSliders(P) {
  const shape = builtShape();
  if (!shape) return null;
  if (isPanel() || isCylinder()) {
    const X = Math.round(shape.W / 2), Y = Math.round(shape.H / 2);
    return [
      slider(P('panelW'), 'Size', 10, Math.round(shape.W), 0.5, { fmt: (v) => `${mm(v)} wide` }),
      slider(P('panelX'), isCylinder() ? 'Round the cylinder' : 'Left / right', -X, X, 0.5, { fmt: mm }),
      slider(P('panelY'), 'Up / down', -Y, Y, 0.5, { fmt: mm }),
    ];
  }
  return [
    slider(P('coverage'), 'Size', 10, 360, 0.5, { fmt: (v) => `${Math.round((v / 360) * shape.eqPerimeter)} mm wide` }),
    slider(P('around'), `Round the ${where()}`, -180, 180, 0.5, { fmt: deg }),
    slider(P('centerY'), 'Up / down', Math.ceil(shape.elev(0.03)), Math.floor(shape.elev(1)), 0.5, { fmt: mm }),
  ];
}

// ---------- Light and dark ----------
function tone(cfg, P, im) {
  const hold = button('Hold: original', null, { title: 'Hold it down to compare with the photo as it came' });
  const original = (on) => { if (app.showOriginal !== on) { app.showOriginal = on; drawThumbs(); } };
  hold.addEventListener('pointerdown', () => original(true));
  hold.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') original(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) hold.addEventListener(ev, () => original(false));
  const auto = () => { Object.assign(cfg, autoAdjust(im.base)); changed('tone'); render(); toast('The photo was adjusted automatically.'); };
  const t = (key, label, min, max, step) => slider(P(key), label, min, max, step, { fmt: num2, group: 'tone' });
  return [
    section(null,
      el('div', { class: 'thumb-wrap' }, el('canvas', { id: 'thumb', role: 'img', 'aria-label': 'Grey map of the photo' })),
      note('Lighter areas print thinner and glow brighter.'),
      el('div', { class: 'row' }, button('Auto adjust', auto), hold)),
    section(null,
      t('brightness', 'Brightness', -0.4, 0.4, 0.01),
      t('contrast', 'Contrast', 0.5, 2, 0.01),
      t('gamma', 'Lift the shadows', 0.5, 2.5, 0.01),
      t('sharpen', 'Sharpen', 0, 2, 0.05),
      t('blackPoint', 'Black point', 0, 0.6, 0.005),
      t('whitePoint', 'White point', 0.4, 1, 0.005),
      checkbox(P('invert'), 'Invert (negative)', { group: 'tone' })),
  ];
}

// ---------- Edges (photos in their own window) ----------
function edges(cfg, P) {
  const sheet = isPanel() || isCylinder();
  return [section(null,
    slider(P('feather'), 'Soft edge', 0, 40, 0.5, { fmt: mm }),
    caption('Window shape'),
    choice(P('windowShape'), [{ value: 'rect', label: 'Rectangle' }, { value: 'oval', label: 'Oval' }]),
    checkRow('As tall as the photo', cfg.aspect == null, (on) => { cfg.aspect = on ? null : +photoAspect(cfg).toFixed(2); changed(); render(); }, 'tall'),
    cfg.aspect == null ? null : slider(P('aspect'), 'Window height', 0.25, sheet ? 2 : 1.6, 0.01, { fmt: (v) => `${pct(v)} of its width` }),
    sheet ? null : [
      caption('How it lies on the surface'),
      choice(P('projection'), [
        { value: 'natural', label: 'Natural', title: 'Nothing is squeezed; best on the sides' },
        { value: 'flat', label: 'Flat', title: 'Best on the top, or for a small photo' },
        { value: 'planar', label: 'Straight-on', title: 'As if projected from the front; no distortion on a cube\'s side' },
        { value: 'wrap', label: 'Wrap', title: 'Fills all the way round; best near full size' },
      ]),
    ])];
}

// ---------- Background (cut-out photos) ----------
function cutout(cfg, P) {
  return [section(null,
    note('This photo has a transparent background. What should show there?'),
    choice(P('background'), [
      { value: 'blend', label: 'Blend in', title: `The subject floats on whatever is behind it on the ${where()}` },
      { value: 'bright', label: 'Bright', title: 'A glowing halo behind the subject' },
      { value: 'dark', label: 'Dark', title: 'A dark background, so the subject stands out' },
    ]),
    slider(P('edgeSoft'), 'Edge softness', 0, 10, 0.5, { fmt: mm }))];
}
