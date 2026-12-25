// Step 7: save the files to print. (The orange button under it saves every part in one file.)

import { app, wire, render, hasPhotos, isPanel, isLantern, where } from '../app.js';
import { el, section, fold, note, warn, button, numberBox } from '../ui.js';
import { DETAIL_PRESETS } from '../core/settings.js';
import { takesPhotos } from '../core/flow.js';
import { partFiles, exportPart, fitCheck, lampBytes } from '../exporting.js';

/** A line saying whether something this big fits the printer. */
export function fitLine(size, diag) {
  const f = fitCheck(size, diag);
  return el('p', { class: 'fit ' + f.cls }, f.text);
}
const mb = (bytes) => `${bytes < 10e6 ? (bytes / 1e6).toFixed(1) : Math.round(bytes / 1e6)} MB`;

export function exportStep() {
  const parts = partFiles(), all = app.exported.find((x) => x.id === 'all');
  if (!parts.length) return [note('Building your lamp…')];
  const noPhoto = !hasPhotos() && takesPhotos(app.settings);
  return [
    noPhoto ? warn(`There is no photo yet, so this makes a plain ${where()}.`) : null,
    section(null,
      note('The orange button saves one 3MF file with every part in it, named and turned for printing. In your slicer, press Arrange to spread them over your plates.'),
      all ? savedLine(all, ` with ${all.names.length} parts`) : null),
    detail(),
    printer(),
    section('Or save one part at a time (STL)', ...partList(parts)),
    isLantern() ? note('To put it together: push the pillars onto the base\'s pegs, slide the panels down into the base, then press the top on.') : null,
    note(`Print the ${where()} in white${isLantern() ? ' and the frame in dark plastic' : isPanel() || app.baseInfo ? ', and the base in dark plastic so no light leaks out' : ''}.`),
    el('p', { class: 'note' }, el('a', { href: 'tips.html', target: '_blank', rel: 'noopener' }, 'Slicer settings that generally work well')),
  ];
}

/** How fine the picture is, with a warning when that makes a very big file. */
function detail() {
  const s = app.settings, about = { draft: 'For quick test prints', standard: 'Best for most prints', fine: 'For close-up portraits' };
  const bytes = lampBytes((DETAIL_PRESETS[s.detail] || DETAIL_PRESETS.standard).step);
  // Phones and tablets have far less memory than a computer, so they are warned sooner
  const touch = matchMedia('(pointer: coarse)').matches;
  return section('Picture detail',
    Object.entries(DETAIL_PRESETS).map(([key, d]) => {
      const radio = el('input', { type: 'radio', name: 'detail', value: key, 'data-key': `detail-${key}`, onchange: () => { s.detail = key; wire.save(); render(); } });
      radio.checked = s.detail === key;
      return el('label', { class: 'detail-opt' + (s.detail === key ? ' active' : '') }, radio,
        el('span', { class: 'grow' }, `${d.label} (${d.step} mm)`, el('small', {}, about[key])),
        el('span', { class: 'size' }, `STL up to ${mb(lampBytes(d.step))}${isLantern() ? ' a side' : ''}`));
    }),
    touch && bytes > 150e6 ? warn(`About ${mb(bytes)} may be too big for a phone or tablet, and the export could fail. Try Standard or Draft.`)
      : bytes > 400e6 ? warn(`About ${mb(bytes)} is slow to build and slow to open in a slicer. Standard is usually enough.`) : null);
}

function printer() {
  const b = app.settings.bed;
  const box = (k, label) => el('label', {}, label, numberBox(b[k], 50, 1000, 1, `bed-${k}`, `Printer ${label.toLowerCase()} (mm)`, (v) => { b[k] = v; wire.save(); render(); }));
  return fold('bed', 'Your printer', `${b.x} × ${b.y} × ${b.z} mm`,
    el('div', { class: 'row bed' }, box('x', 'Width'), box('y', 'Depth'), box('z', 'Height')),
    note('The space your printer can print in (mm). It is used to check that every part fits.'));
}

function savedLine(x, extra = '') {
  return el('p', { class: 'saved' }, `Saved${extra}: ${mb(x.bytes)}, about ${Math.round(x.volumeCm3 * 1.24)} g of PLA when printed solid.`);
}

const GROUPS = { panels: 'Panels', frame: 'Frame', trim: 'Christmas trim' };

function partList(parts) {
  const row = (p, shared) => {
    const done = app.exported.find((x) => x.id === p.id);
    return el('li', { class: 'part' },
      el('div', { class: 'row' }, el('b', { class: 'grow' }, p.name),
        button('Save STL', () => exportPart(p), { disabled: !!app.exporting, 'data-key': `part-${p.id}`, 'aria-label': `Save ${p.name} as an STL file` })),
      shared ? null : [p.size ? fitLine(p.size, p.diag) : null, p.how ? note(p.how) : null],
      done ? savedLine(done) : null);
  };
  if (!isLantern()) return [el('ul', { class: 'part-list' }, parts.map((p) => row(p)))];
  return Object.entries(GROUPS).map(([group, title]) => {
    const own = parts.filter((p) => p.group === group);
    if (!own.length) return null;
    // Every panel is the same size: say it once
    const about = group === 'panels' ? [fitLine(own[0].size), note('Each prints standing up on its bottom edge. No supports; a brim helps tall panels stay put.')]
      : group === 'trim' ? [note('Prints flat, in your second colour. Glue it on with super glue or a PLA glue pen.')] : [];
    return [el('h4', {}, title), ...about, el('ul', { class: 'part-list' }, own.map((p) => row(p, group === 'panels')))];
  });
}
