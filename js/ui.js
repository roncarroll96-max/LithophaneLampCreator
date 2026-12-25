// Building blocks for the steps' controls. Every control reads and writes one setting (by its path,
// like 'cube.size') and tells the app it changed. Controls carry data-key, so the one being used
// keeps the keyboard focus when a step is redrawn.

import { app, changed, render } from './app.js';
import { defaultSettings, defaultPhotoSettings } from './core/settings.js';
import { defaultTextItem } from './core/textLayer.js';

/** Makes an element: el('p', { class: 'note', onclick: fn }, 'text', otherElement, null...). */
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}

export const mm = (v) => `${(+v).toFixed(1)} mm`;
export const mm2 = (v) => `${(+v).toFixed(2)} mm`; // fits in 0.05 mm steps
export const pct = (v) => `${Math.round(v * 100)}%`;
export const deg = (v) => `${Math.round(v)}°`;
export const num2 = (v) => (+v).toFixed(2);

const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
function setPath(obj, path, val) {
  const keys = path.split('.'), last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = val;
}
/** A setting's default, including the per-photo and per-text ones. */
function defaultFor(path) {
  const m = path.match(/^(photos|texts)\.\d+\.(.+)$/);
  return m ? getPath(m[1] === 'photos' ? defaultPhotoSettings() : defaultTextItem(), m[2]) : getPath(defaultSettings(), path);
}
/** Which part of the app a setting changes: base settings only rebuild the base. */
const groupFor = (path) => (path.startsWith('base.') ? 'base' : 'field');

export const section = (title, ...kids) => el('section', { class: 'section' }, title ? el('h3', {}, title) : null, ...kids);
export const note = (text, cls = '') => el('p', { class: 'note ' + cls }, text);
export const warn = (text) => note(text, 'warn');
/** A small caption above a control that has none of its own. */
export const caption = (text) => el('div', { class: 'caption' }, text);
export const button = (label, onclick, attrs = {}) => el('button', { type: 'button', class: 'btn small', 'data-key': label, ...attrs, onclick }, label);

/** A section folded up under its title, with its main values in the title line. It stays open once opened. */
export function fold(name, title, summary, ...kids) {
  const d = el('details', { class: 'section fold', open: !!app.folds[name] },
    el('summary', { 'data-key': `fold-${name}` }, el('span', { class: 'fold-title' }, title), el('span', { class: 'fold-now' }, summary)), ...kids);
  d.addEventListener('toggle', () => { app.folds[name] = d.open; });
  return d;
}

/**
 * A slider. fmt: how its value reads; map: keeps the value within bounds that depend on others;
 * live: redraw the step when it is let go (for notes that depend on it).
 */
export function slider(path, label, min, max, step, { fmt = (v) => v, group = groupFor(path), map = (v) => v, live = false } = {}) {
  const s = app.settings, id = `c-${path.replace(/\./g, '-')}`, cur = getPath(s, path);
  const val = el('output', { class: 'val', title: 'Double-click to reset', for: id }, fmt(cur));
  const input = el('input', { type: 'range', id, min, max, step, value: cur, 'data-key': path });
  const show = (v) => { val.textContent = fmt(v); input.setAttribute('aria-valuetext', fmt(v)); };
  input.setAttribute('aria-valuetext', fmt(cur));
  const set = (v) => { setPath(s, path, v); show(v); changed(group); };
  input.addEventListener('input', () => set(map(parseFloat(input.value))));
  if (live) input.addEventListener('change', () => render());
  val.addEventListener('dblclick', () => {
    const d = defaultFor(path);
    if (typeof d !== 'number') return;
    input.value = d; set(d); if (live) render();
  });
  return el('div', { class: 'ctl' }, el('label', { for: id }, label), val, input);
}

/** Buttons to pick one of a few values. options: [{ value, label, title }]. after(value) runs before the redraw. */
export function choice(path, options, { group = groupFor(path), after } = {}) {
  return pickBar(options, getPath(app.settings, path), (v) => { setPath(app.settings, path, v); after?.(v); changed(group); render(); }, path);
}
/** The same look for choices that aren't one plain setting. */
export function pickBar(options, current, onPick, key) {
  return el('div', { class: 'segbar', role: 'group' }, options.filter(Boolean).map((o) => {
    const on = o.value === current;
    return el('button', {
      type: 'button', class: 'seg' + (on ? ' active' : ''), 'aria-pressed': String(on), title: o.title, style: o.style,
      'data-key': `${key}=${o.value}`, onclick: () => onPick(o.value),
    }, o.label);
  }));
}
/** { a: 'Label' } as options. */
export const optionsOf = (labels, titles = {}) => Object.entries(labels).map(([value, label]) => ({ value, label, title: titles[value] }));

export function checkbox(path, label, { group = groupFor(path), after } = {}) {
  return checkRow(label, !!getPath(app.settings, path), (on) => { setPath(app.settings, path, on); after?.(on); changed(group); render(); }, path);
}
export function checkRow(label, on, onChange, key) {
  const input = el('input', { type: 'checkbox', 'data-key': key });
  input.checked = on;
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', { class: 'check' }, input, label);
}

/** A typed-in number, kept between lo and hi. after(value) runs before the redraw. */
export function numberRow(path, label, lo, hi, { step = 1, group = groupFor(path), after } = {}) {
  const s = app.settings, cur = getPath(s, path);
  return el('label', { class: 'row num' }, el('span', { class: 'grow' }, label),
    numberBox(step === 1 ? Math.round(cur) : cur, lo, hi, step, path, label, (v) => { setPath(s, path, v); after?.(v); changed(group); render(); }));
}
export function numberBox(value, lo, hi, step, key, label, onChange) {
  const i = el('input', { type: 'number', min: lo, max: hi, step, value, inputmode: 'decimal', 'data-key': key, 'aria-label': label });
  i.addEventListener('change', () => {
    const v = parseFloat(i.value);
    const ok = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : value; // (nothing usable typed: back to what it was)
    i.value = i.defaultValue = ok;
    if (ok !== value) onChange(ok);
  });
  return i;
}

/** The parts of a step that has several (Adjust, Extras), as tabs. tabs: { key: 'Label' }. */
export function subTabs(step, tabs) {
  const keys = Object.keys(tabs);
  if (!keys.includes(app.part[step])) app.part[step] = keys[0];
  if (keys.length < 2) return null;
  return el('div', { class: 'subtabs', role: 'group' }, keys.map((k) => el('button', {
    type: 'button', class: 'subtab' + (k === app.part[step] ? ' active' : ''), 'aria-pressed': String(k === app.part[step]),
    'data-key': `part-${k}`, onclick: () => { app.part[step] = k; render(); },
  }, tabs[k])));
}
