// Step 5: the extras: a ball's lines, words, and how the parts without a photo glow.

import { app, changed, render, toast, builtShape, isSheet, isLantern, isCylinder, isMoon, where } from '../app.js';
import { el, section, note, warn, caption, button, slider, choice, optionsOf, checkbox, checkRow, subTabs, mm, pct, deg } from '../ui.js';
import { SHAPES, defaultSettings, markingWidth } from '../core/settings.js';
import { TEXT_FONTS, defaultTextItem } from '../core/textLayer.js';
import { lanternSideNames, sideCenterU, sideOf } from '../core/lantern.js';
import { PANEL_PATTERNS } from '../core/patterns.js';

const hasLines = () => !['none', 'moon'].includes(SHAPES[app.settings.shape].markings);

export function extrasStep() {
  const tabs = subTabs('extras', {
    ...(hasLines() ? { lines: 'Lines' } : {}), text: 'Text', ...(isMoon() ? {} : { plain: 'Plain areas' }),
  });
  return [tabs, ...{ lines, text, plain }[app.part.extras]()];
}

// ---------- Lines ----------
function lines() {
  const s = app.settings, m = s.markings, kind = SHAPES[s.shape].markings;
  const auto = markingWidth({ ...s, markings: { ...m, width: null } });
  const style = section(null,
    choice('markings.style', [
      { value: 'carved', label: 'Carved (dark)', title: 'Thicker plastic: the lines glow dark, the outside stays smooth' },
      { value: 'raised', label: 'Raised', title: 'The lines stick out from the surface' },
      { value: 'off', label: 'Off' },
    ]));
  if (m.style === 'off') return [style];
  return [
    style,
    section(null,
      checkRow(`Automatic line width (${auto} mm)`, m.width == null, (on) => { m.width = on ? null : auto; changed(); render(); }, 'auto-width'),
      m.width == null ? null : slider('markings.width', 'Line width', 0.8, 10, 0.1, { fmt: mm }),
      m.style === 'carved' ? slider('markings.darkness', 'Darkness', 0, 1, 0.01, { fmt: pct }) : slider('markings.raise', 'Raised height', 0.3, 3, 0.05, { fmt: mm }),
      slider('markings.fade', 'Hide lines under photos', 0, 1, 0.01, { fmt: pct }),
      kind === 'soccer' ? slider('markings.panelDark', 'Pentagon darkness', 0, 1, 0.01, { fmt: pct }) : null,
      kind === 'football' ? checkbox('footballStripes', 'End stripes (glow bright, like a college ball)') : null),
    kind === 'football' ? null : section('Turn the lines',
      slider('markings.yaw', 'Spin', -180, 180, 1, { fmt: deg }),
      slider('markings.pitch', 'Tilt forward / back', -90, 90, 1, { fmt: deg }),
      slider('markings.roll', 'Tilt sideways', -90, 90, 1, { fmt: deg }),
      button('Reset', () => {
        const { yaw, pitch, roll } = defaultSettings().markings;
        Object.assign(m, { yaw, pitch, roll }); changed(); render();
      })),
  ];
}

// ---------- Text ----------
function text() {
  const s = app.settings, items = s.texts;
  if (!items.some((t) => t.id === app.selectedText)) app.selectedText = items.at(-1)?.id ?? null;
  const it = items.find((t) => t.id === app.selectedText);
  const add = () => {
    const t = defaultTextItem(items.length), shape = builtShape();
    if (isLantern() && shape) t.panelX = sideCenterU(shape.sideW, 0, shape.sides); // on the front
    items.push(t); app.selectedText = t.id; changed(); render('text-words');
  };
  return [
    section(null,
      items.length ? el('ul', { class: 'photo-list' }, items.map(textCard)) : note(`Put a name, a number or a date on the ${where()}.`),
      button('Add text', add, items.length ? {} : { class: 'btn' })),
    ...(it ? [wording(it), placing(it)] : []),
  ];
}

function textCard(t) {
  const items = app.settings.texts, on = t.id === app.selectedText, font = TEXT_FONTS[t.font] || TEXT_FONTS.varsity;
  const remove = () => {
    const i = items.indexOf(t), gen = app.projectGen;
    items.splice(i, 1); changed(); render();
    toast('Text removed.', '', {
      label: 'Undo',
      run: () => { if (gen !== app.projectGen) return; items.splice(i, 0, t); app.selectedText = t.id; changed(); render(); },
    });
  };
  const copy = () => { // just below
    const c = { ...structuredClone(t), id: defaultTextItem().id, up: t.up - t.size * 1.6, panelY: t.panelY - t.size * 1.6 };
    items.splice(items.indexOf(t) + 1, 0, c); app.selectedText = c.id; changed(); render();
  };
  return el('li', { class: 'photo-card' + (on ? ' active' : '') + (t.hidden ? ' is-hidden' : '') },
    el('button', {
      type: 'button', class: 'photo-pick text-pick', 'aria-pressed': String(on), 'data-key': `text-${t.id}`,
      style: `font-family:${font.family};font-weight:${font.weight}`, onclick: () => { app.selectedText = t.id; render(); },
    }, t.text.trim() || '(empty)'),
    on ? el('div', { class: 'photo-actions' },
      button('Copy', copy, { title: 'The same words once more, just below' }),
      button(t.hidden ? 'Show' : 'Hide', () => { t.hidden = !t.hidden; changed(); render(); }, { 'data-key': 'hide' }),
      button('Remove', remove)) : null);
}

const T = (it, key) => `texts.${app.settings.texts.indexOf(it)}.${key}`;

function wording(it) {
  const font = TEXT_FONTS[it.font] || TEXT_FONTS.varsity;
  const words = el('input', { type: 'text', value: it.text, maxlength: 40, class: 'text-input', 'aria-label': 'The words', 'data-key': 'text-words' });
  words.addEventListener('input', () => { it.text = words.value; changed(); });
  words.addEventListener('change', () => render());
  return section(null,
    words,
    caption('Font'),
    choice(T(it, 'font'), Object.entries(TEXT_FONTS).map(([k, f]) => ({ value: k, label: f.label, style: `font-family:${f.family};font-weight:${f.weight}` }))),
    caption('Style'),
    choice(T(it, 'style'), [
      { value: 'carved', label: 'Carved (dark)', title: 'Thicker plastic: glows dark, the outside stays smooth' },
      { value: 'bright', label: 'Bright', title: 'Thinner plastic: glows lighter than what is around it' },
      isSheet() ? null : { value: 'raised', label: 'Raised', title: 'Sticks out from the outside' },
    ]),
    it.style !== 'raised' ? null : isSheet() ? warn(`Raised text prints as carved on a ${where()}.`) : slider(T(it, 'raise'), 'Raised height', 0.3, 3, 0.05, { fmt: mm }),
    slider(T(it, 'size'), 'Letter height', 4, 60, 0.5, { fmt: mm, live: true }),
    it.size < font.minSize ? warn(`Letters under ${font.minSize} mm may not print cleanly in this font.`) : null,
    slider(T(it, 'arc'), 'Bend (smile to arch)', -180, 180, 1, { fmt: deg }),
    checkbox(T(it, 'outline'), 'Bright outline (helps over dark photo areas)'));
}

function placing(it) {
  const s = app.settings, shape = builtShape();
  if (!shape) return null;
  const turn = slider(T(it, 'rotate'), 'Turn', -180, 180, 1, { fmt: deg });
  const intro = note(`Click the ${where()} to put the text there, then fine-tune it here.`);
  if (!isSheet()) {
    return section('Where it goes', intro,
      slider(T(it, 'around'), `Round the ${where()}`, -180, 180, 0.5, { fmt: deg }),
      slider(T(it, 'up'), 'Up / down', Math.ceil(shape.elev(0.03)), Math.floor(shape.elev(0.97)), 0.5, { fmt: mm }), turn);
  }
  const X = Math.round(shape.W / 2), Y = Math.round(shape.H / 2);
  const side = (u) => {
    const n = shape.sides, k = sideOf(shape.sideW, +u, n), off = +u - sideCenterU(shape.sideW, k, n);
    return `${lanternSideNames(n)[k]}, ${Math.abs(off) < 0.5 ? 'middle' : `${Math.abs(off).toFixed(0)} mm ${off < 0 ? 'left' : 'right'}`}`;
  };
  return section('Where it goes', intro,
    slider(T(it, 'panelX'), isLantern() ? 'Round the lantern' : isCylinder() ? 'Round the cylinder' : 'Left / right', -X, X, 0.5, { fmt: isLantern() ? side : mm }),
    slider(T(it, 'panelY'), 'Up / down', -Y, Y, 0.5, { fmt: mm }), turn,
    isLantern() ? note(s.lantern.theme === 'christmas' ? `Keep words about ${Math.round(s.lantern.trimCover + 2)} mm away from a panel's edges: the Christmas frames cover them.`
      : 'Keep words about 6 mm away from a panel\'s side edges: they sit in the pillars.')
      : isCylinder() ? note(`Keep words off the plain bands: ${shape.band} mm at the bottom and ${shape.rim} mm at the top.`) : null);
}

// ---------- Plain areas ----------
function plain() {
  const s = app.settings, wall = (v) => (s.tMin + (1 - v) * (s.tMax - s.tMin)).toFixed(2); // as in the Thickness view
  return [
    section(null,
      slider('photo.surround', 'Brightness', 0, 1, 0.01, { fmt: (v) => `${pct(v)} (${wall(v)} mm)` }),
      note(`How bright the ${where()} glows where there is no photo.`)),
    isSheet() ? section('Pattern',
      choice('pattern.kind', optionsOf(PANEL_PATTERNS)),
      s.pattern.kind === 'none' ? null : slider('pattern.size', 'Pattern size', 6, 40, 1, { fmt: mm }),
      note(isLantern() ? 'Fills every side that has no photo.' : isCylinder() ? 'Fills the wall where there is no photo, and joins up at the back.'
        : 'Fills the panel where there is no photo.')) : null,
  ];
}
