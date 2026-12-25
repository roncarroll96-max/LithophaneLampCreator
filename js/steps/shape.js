// Step 1: pick a shape.

import { app, changed, render, hasPhotos } from '../app.js';
import { el, section } from '../ui.js';
import { SHAPES } from '../core/settings.js';

const isBall = (x) => x.body === 'sphere' || x.body === 'football';

function pick(key) {
  const s = app.settings;
  if (s.shape === key) return;
  s.shape = key;
  // Coming to the Moon with photos: show them on it, unless "Moon only" was chosen before
  if (key === 'moon' && hasPhotos() && !app.moonChosen) s.moon.mode = 'photo';
  changed('shape'); render();
}

export function shapeStep() {
  const now = app.settings.shape;
  const card = ([key, x]) => el('button', {
    type: 'button', class: 'shape-card' + (key === now ? ' active' : ''), 'aria-pressed': String(key === now),
    'data-key': `shape-${key}`, onclick: () => pick(key),
  }, el('img', { src: `img/shapes/${key}.webp`, alt: '', width: 180, height: 156 }), el('span', {}, x.label));
  const cards = (which) => el('div', { class: 'shape-grid' }, Object.entries(SHAPES).filter(([, x]) => which(x)).map(card));
  return [
    section('Balls', cards(isBall)),
    section('Other shapes', cards((x) => !isBall(x))),
    el('p', { class: 'shape-about', role: 'status' }, el('b', {}, SHAPES[now].label), SHAPES[now].about),
  ];
}
