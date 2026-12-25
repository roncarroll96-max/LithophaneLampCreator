// Step 3: choose the photos and say where each one goes.

import { app, changed, render, builtShape, photoList, isPanel, isLantern, isCylinder, isCube, isMoon, lanternSides } from '../app.js';
import { el, section, note, button } from '../ui.js';
import { maxPhotos, placeNames, placeOf, fillsPlace } from '../core/placement.js';
import { pickPhotos, pickReplacement, photoRoom, selectPhoto, movePhotoTo, reorderPhoto, copyPhoto, removePhoto, layOut } from '../photos.js';

/** What this shape does with photos, in a sentence or two. */
function guide() {
  const s = app.settings, max = maxPhotos(s), shape = builtShape();
  if (isLantern()) return `One photo fills each of the ${lanternSides()} sides. Pick several at once to fill them all.`;
  if (isPanel()) return `One photo fills the panel. Pick several at once to make a collage (up to ${max}).`;
  if (isCylinder()) {
    const wide = shape ? `, best about ${(shape.C / (shape.H - shape.band - shape.rim)).toFixed(1)} times as wide as it is tall` : '';
    return `One wide photo goes all the way round${wide}. Or pick up to ${max} to go side by side.`;
  }
  if (isCube()) return 'One photo goes on each side and one on top: front, back, left, right, top.';
  if (isMoon()) return `Your photo goes on the front and fades into the Moon. You can add up to ${max}.`;
  return `The first photo goes on the front, the next on the back, then left, right and top (up to ${max}).`;
}

/** A list to pick the photo's place from (front, back...), or null on a panel or cylinder, which have none. */
export function placeSelect(cfg) {
  const s = app.settings, names = placeNames(s), shape = builtShape();
  if (!names || !shape) return null;
  const at = placeOf(s, shape, cfg), list = photoList();
  const taken = (k) => list.some((c) => c !== cfg && placeOf(s, shape, c) === k);
  const box = el('select', { class: 'place', 'data-key': `place-${cfg.id}`, 'aria-label': `Where ${app.images[cfg.id]?.name || 'this photo'} goes`, onchange: () => movePhotoTo(cfg, +box.value) },
    at == null ? el('option', { value: '', disabled: true, selected: true }, isLantern() ? 'Not shown' : 'Placed by hand') : null,
    names.map((name, k) => el('option', { value: k, selected: k === at }, name + (taken(k) ? ' (swap)' : ''))));
  return box;
}

function photoCard(cfg, i) {
  const s = app.settings, list = photoList(), on = cfg.id === app.selectedPhoto, name = app.images[cfg.id]?.name || 'photo';
  const under = placeNames(s) ? null : fillsPlace(s, cfg) ? (isCylinder() ? 'Goes round the cylinder' : 'Fills the panel') : 'In its own window';
  // Where photos can lie over each other, the order matters
  const layers = list.length > 1 && !isLantern() && !(isCube() && list.every((c) => fillsPlace(s, c)));
  return el('li', { class: 'photo-card' + (on ? ' active' : '') + (cfg.hidden ? ' is-hidden' : '') },
    el('div', { class: 'photo-top' },
      el('button', { type: 'button', class: 'photo-pick', 'aria-pressed': String(on), 'data-key': `photo-${cfg.id}`, onclick: () => selectPhoto(cfg.id) },
        el('canvas', { 'data-photo': cfg.id, class: 'photo-thumb', width: 1, height: 1 }),
        el('span', { class: 'photo-name' }, el('span', {}, name), under || cfg.hidden ? el('small', {}, cfg.hidden ? 'Hidden' : under) : null)),
      placeSelect(cfg)),
    on ? el('div', { class: 'photo-actions' },
      button('Change', () => pickReplacement(cfg), { title: 'Put another picture in this place' }),
      button('Copy', () => copyPhoto(cfg), { disabled: photoRoom() < 1, title: 'The same picture once more, in the next free place' }),
      button(cfg.hidden ? 'Show' : 'Hide', () => { cfg.hidden = !cfg.hidden; changed(); render(); }, { 'data-key': 'hide' }),
      button('Remove', () => removePhoto(cfg)),
      layers ? [
        button('↑', () => reorderPhoto(cfg, -1), { disabled: i === 0, 'aria-label': 'Bring forward', title: 'Bring forward, over the photo above it in this list' }),
        button('↓', () => reorderPhoto(cfg, 1), { disabled: i === list.length - 1, 'aria-label': 'Send back', title: 'Send back, behind the photo below it in this list' }),
      ] : null) : null);
}

export function photoStep() {
  const s = app.settings, list = photoList(), max = maxPhotos(s);
  const privacy = note('Your photos stay on this device. Nothing is uploaded.');
  if (!list.length) {
    return [
      el('div', { class: 'drop-card' },
        el('span', { class: 'drop-icon', 'aria-hidden': 'true' }),
        button(app.loadingPhotos ? 'Opening…' : 'Choose photos', pickPhotos, { class: 'btn primary', disabled: app.loadingPhotos > 0 }),
        el('p', { class: 'drop-or' }, 'or drop them anywhere on this page')),
      note(guide()), privacy,
    ];
  }
  const overlap = list.length > 1 && !isLantern() && list.some((c) => !fillsPlace(s, c));
  return [
    section(null,
      el('ul', { class: 'photo-list' }, list.map(photoCard)),
      el('div', { class: 'row' },
        button(app.loadingPhotos ? 'Opening…' : 'Add photos', pickPhotos, { 'data-key': 'add-photos', disabled: photoRoom() < 1 || app.loadingPhotos > 0 }),
        el('span', { class: 'note grow' }, list.length > max ? `${list.length} photos` : `${list.length} of ${max}`),
        list.length > 1 && isPanel() ? button('Arrange as collage', () => layOut(), { title: 'Lay the photos out in a grid, in list order' })
          : list.length > 1 && isCylinder() ? button('Arrange round it', () => layOut(), { title: 'Put the photos side by side round the cylinder, the first at the front' })
          : isCube() && list.some((c) => !fillsPlace(s, c)) ? button('Fit to the sides', () => layOut(), { title: 'Fit every photo to a side of the cube' })
          : null)),
    isLantern() && list.length > max ? note(`This lantern has ${max} sides, so it shows ${max} photos. Remove the others, or give it more sides under Specs.`, 'warn') : null,
    list.length < max ? note(guide()) : null,
    overlap ? note('Where photos overlap, the one higher in the list is in front.') : null,
    privacy,
  ];
}
