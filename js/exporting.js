// Saving the files to print: which parts the lamp is made of, whether each fits the printer, and
// building them in the background (js/exportWorker.js) so the page stays responsive.

import { app, $, render, toast, builtShape, photoList, isCube, isPanel, isLantern, isCylinder, isMoon } from './app.js';
import { updatePictures } from './photos.js';
import { masksCurrent } from './text.js';
import { download } from './storage.js';
import { DETAIL_PRESETS, SHAPES, bodyAxes } from './core/settings.js';
import { estimateTriangles, stlBytes } from './core/mesh.js';
import { estimateCylinderTriangles } from './core/cylinder.js';
import { panelEdgeThickness } from './core/panel.js';
import { panelBaseKind } from './core/base.js';
import { LID_STYLES, buildLid } from './core/lid.js';
import { lanternPart, lanternSidePanel, lanternSideNames, LANTERN_TOPS } from './core/lantern.js';
import { trimPart, trimPartList, ROOF_LABELS } from './core/christmas.js';

const OUTER_STEP = 1.0; // mm; the smooth side needs far fewer points than the picture side
const detailStep = () => (DETAIL_PRESETS[app.settings.detail] || DETAIL_PRESETS.standard).step;

/** The start of every file name: the first photo's name, the shape and its size. */
export function projectBaseName() {
  const s = app.settings, shape = builtShape();
  const first = photoList().find((p) => app.images[p.id]);
  const n = ((first && app.images[first.id].name) || 'lamp').replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').slice(0, 40);
  if (shape && isLantern()) return `${n}-lantern${shape.sides === 4 ? '' : `-${shape.sides}-sided`}-${Math.round(shape.sideW)}x${Math.round(shape.H)}mm`;
  if (shape && isCylinder()) return `${n}-cylinder-${Math.round(shape.D)}x${Math.round(shape.H)}mm`;
  if (shape && isPanel()) return `${n}-panel-${shape.outline}-${Math.round(shape.W)}x${Math.round(shape.H)}mm`;
  return `${n}-${s.shape}-${s.shape === 'football' ? `${s.footballLength}x${s.footballWidth}mm` : `${isCube() ? s.cube.size : s.diameter}mm`}`;
}

// ---------- The printer ----------
/** Does a part of this size (mm) fit the printer? diag: its footprint when turned 45 degrees. */
export function fitCheck([x, y, z], diag) {
  const b = app.settings.bed, r = (v) => v.toFixed(0);
  if (z > b.z) return { cls: 'err', text: `Too tall for your printer (${r(z)} mm, it prints ${b.z} mm high).` };
  if ((x <= b.x && y <= b.y) || (x <= b.y && y <= b.x)) return { cls: 'ok', text: `Fits your printer (${r(x)} × ${r(y)} × ${r(z)} mm).` };
  if (diag && diag[0] <= b.x && diag[1] <= b.y) return { cls: 'warn', text: `Fits only placed diagonally: turn it 45° in your slicer (${r(x)} × ${r(y)} mm).` };
  return { cls: 'err', text: `Too big for your printer (${r(x)} × ${r(y)} mm on a ${b.x} × ${b.y} mm bed).` };
}

/** About how big the picture part's STL gets at each detail level (bytes); a lantern's is per panel. */
export function lampBytes(step) {
  const shape = builtShape(), f = app.field;
  if (!shape || !f) return 0;
  if (isLantern()) return stlBytes(estimateTriangles(lanternSidePanel(app.settings, shape.geo), OUTER_STEP, step));
  // The picture side gets the fine spacing (the outside for outside detail, a panel's front)
  const out = !!f.reliefOutside;
  return stlBytes(isCylinder() ? estimateCylinderTriangles(shape, out ? step : OUTER_STEP, out ? OUTER_STEP : step)
    : estimateTriangles(shape, out ? OUTER_STEP : step, f.hasRaised || out ? step : OUTER_STEP));
}

/** The lamp itself as it lies on the bed: { size, diag } in mm. */
function lampPrintSize(shape) {
  const s = app.settings;
  if (isCylinder()) return { size: [shape.D, shape.D, shape.H], diag: [shape.D, shape.D] };
  if (isPanel()) { // standing up; a curved panel's back sticks out a little past the front at the ends
    const T = panelEdgeThickness(s);
    const depth = shape.sag + T + (s.panel.feet ? 2 * Math.max(15, Math.min(35, shape.H * 0.12)) : 0);
    const width = shape.flat ? shape.W : 2 * (shape.R + T) * Math.sin(shape.W / 2 / shape.R);
    const d = (width + depth) * Math.SQRT1_2;
    return { size: [width, depth, shape.H], diag: [d, d] };
  }
  const ax = bodyAxes(s), d = Math.SQRT2 * Math.hypot(ax.a, ax.b);
  return { size: [ax.a * 2, ax.b * 2, isCube() ? ax.c - shape.funnelBottom + s.opening.collarHeight : ax.c * 2], diag: [d, d] };
}

// ---------- The parts ----------
/**
 * Every file the lamp prints from: [{ id, group, name, size, diag, how, file, message, picture }].
 * how: a line about printing it; message: what the export worker builds; picture: it needs the photos.
 */
export function partFiles() {
  const s = app.settings, shape = builtShape(), base = projectBaseName();
  if (!shape) return [];
  if (isLantern()) return lanternFiles(shape.geo, base);
  const info = app.baseInfo, box = !!info?.box;
  const parts = [{
    id: 'lamp', name: isPanel() ? 'Panel' : SHAPES[s.shape].label, picture: true, ...lampPrintSize(shape), file: `${base}-${s.detail}.stl`, message: {},
    how: isCylinder() ? 'Prints standing up, the open top up. No supports.'
      : isPanel() ? 'Prints standing up on its bottom edge. No supports; a brim helps a tall or thin panel stay put.'
      : isCube() ? 'Already turned upside down, its top face on the bed. No supports.'
      : 'Prints with the opening down. Turn on supports in your slicer for the curve just above the collar.',
  }];
  if (info) {
    parts.push({
      id: 'base', name: box ? 'Box' : 'Base', message: { kind: 'base', part: 'base' },
      // (the box prints face down, so on the bed it is as wide and tall as it stands)
      size: box ? [info.width, info.height, info.depth] : isPanel() ? [info.width, info.depth, info.height] : [info.width, info.width, info.totalHeight],
      file: box ? `${base}-panel-box.stl` : `${base}-base-${isPanel() ? panelBaseKind(s) : s.base.light}.stl`,
      how: box ? 'Already turned face down (the frame on the bed). No supports.'
        : info.flip ? 'Already turned upside down (its top on the bed). No supports.' : 'Prints standing up, as it sits on the table. No supports.',
    });
    if (box || info.tray === 'cover') {
      parts.push({
        id: 'cover', name: box ? 'Box back' : 'Base bottom cover', message: { kind: 'base', part: 'cover' },
        file: box ? `${base}-panel-box-back.stl` : `${base}-base-bottom-cover.stl`,
        how: box ? 'Prints flat with the puck\'s holder up. No supports.' : 'Prints as it sits, the wall round the puck up. No supports.',
      });
    }
  }
  const lid = isCylinder() ? buildLid(s, shape) : null;
  if (lid) {
    parts.push({
      id: 'lid', name: `Lid (${LID_STYLES[s.cylinder.lid]})`, message: { kind: 'lid', part: 'lid' }, file: `${base}-lid-${s.cylinder.lid}.stl`,
      how: 'Already turned upside down (the cap on the bed). No supports.',
    });
  }
  return parts;
}

function lanternFiles(geo, base) {
  const s = app.settings, n = geo.n;
  const part = (id, name, file, p, group) => ({ id, group, name, size: p.size, how: p.how, file: `${base}-${file}.stl`, message: { kind: 'lantern', part: id } });
  const trimFiles = {
    xframe: `side-frame-print-${n}`, xbase: `base-print-${n}`, xlattice: `roof-lattice-print-${n}`,
    xdecor: s.lantern.decor === 'holly' ? 'holly' : 'snowflakes', xtopper: s.lantern.topper === 'star' ? 'star' : 'ring',
  };
  return [
    ...lanternSideNames(n).map((side, k) => {
      const cfg = photoList().find((c) => c.side === k && app.images[c.id]);
      return {
        id: `panel${k}`, group: 'panels', name: `${side}: ${cfg ? app.images[cfg.id].name : 'plain, no photo'}`, picture: true, size: [geo.W, geo.T, geo.H],
        file: `${base}-${side.toLowerCase().replace(/\s+/g, '-')}-panel-${s.detail}.stl`, message: { kind: 'lantern', part: 'panel', side: k },
      };
    }),
    part('pillar', `Pillar (print ${n})`, `pillar-print-${n}`, lanternPart(s, 'pillar', geo), 'frame'),
    part('base', 'Base', 'base', lanternPart(s, 'base', geo), 'frame'),
    part('top', `Top (${LANTERN_TOPS[geo.top.style] || ROOF_LABELS[geo.top.style]})`, `top-${geo.top.style}`, lanternPart(s, 'top', geo), 'frame'),
    ...(geo.theme === 'christmas' ? trimPartList(s, geo) : []).flatMap(([key, label]) => {
      const p = trimPart(s, key, geo);
      return p ? [part(key, label, `trim-${trimFiles[key]}`, p, 'trim')] : [];
    }),
  ];
}

// ---------- Building the files ----------
/** Browsers before 2023 (e.g. Firefox before 114) can't run the export code (a module worker). */
const moduleWorkers = (() => {
  let ok = false;
  try {
    const w = new Worker(URL.createObjectURL(new Blob([''], { type: 'text/javascript' })), { get type() { ok = true; return 'module'; } });
    w.terminate();
  } catch { /* not supported */ }
  return ok;
})();
const workerUrl = new URL('./exportWorker.js', import.meta.url);
const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

/**
 * A plain-language reason the export worker failed. The export code is loaded when the export
 * starts: on the local copy that fails if start.bat was closed, online if the internet dropped.
 */
async function workerErrorText(e, what, detailHint) {
  const reachable = await fetch(workerUrl, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok, () => false);
  if (!reachable) {
    return isLocal
      ? 'Export could not start: the app\'s local server is not running. Run start.bat again, then export.'
      : 'Export could not start: the app could not reach its website. Check the internet connection and try again.';
  }
  return `${what} could not be built${e?.message ? `: ${e.message}` : ''}.${detailHint ? ' Try a lower detail level.' : ''}`;
}

/** Copies of each visible photo's adjusted picture (the copies move to the worker), always at full size. */
function photoPayload() {
  updatePictures(false);
  const photos = {}, transfer = [];
  for (const cfg of photoList()) {
    const pr = !cfg.hidden && app.images[cfg.id]?.processed;
    if (!pr) continue;
    const data = pr.data.slice(), alpha = pr.alpha ? pr.alpha.slice() : null;
    photos[cfg.id] = { w: pr.w, h: pr.h, data, alpha };
    transfer.push(data.buffer); if (alpha) transfer.push(alpha.buffer);
  }
  return { photos, transfer };
}

/** Builds one file in the background and saves it to the downloads. */
function build({ id, name, file, message, picture, type = 'model/stl' }) {
  if (app.exporting || !builtShape()) return;
  if (!moduleWorkers) {
    toast('This browser is too old to export. Update it, or use an up-to-date Chrome, Edge, Firefox or Safari.', 'err');
    return;
  }
  // Without its maps a Moon would export as a smooth ball
  if (picture && isMoon() && !app.moonMap) {
    toast(app.moonFailed ? 'The Moon maps could not be loaded, so the Moon can\'t be exported yet. Try again under Specs.'
      : 'The Moon maps are still loading. Export again in a moment.', 'err');
    return;
  }
  if (picture && !masksCurrent(app.settings.texts, app.textMasks)) {
    toast('The text is still being drawn. Export again in a moment.', 'err');
    return;
  }
  const { photos, transfer } = picture ? photoPayload() : { photos: {}, transfer: [] };
  const worker = new Worker(workerUrl, { type: 'module' }), edits = app.edits;
  const job = { id, name, value: 0, stop: () => { finish(); toast('Export stopped.'); } };
  const finish = () => { worker.terminate(); if (app.exporting === job) app.exporting = null; render(); };
  const fail = (text) => { if (app.exporting === job) { finish(); toast(text, 'err'); } };
  worker.onmessage = ({ data: msg }) => {
    if (msg.type === 'progress') { job.value = msg.value; showProgress(); }
    else if (msg.type === 'error') fail(`${name} could not be built: ${msg.message}`);
    else if (msg.type === 'done') {
      download(new Blob(msg.stl, { type }), file);
      if (edits === app.edits) app.exported = [{ ...msg.stats, id, file }, ...app.exported.filter((x) => x.id !== id)]; // (not if the lamp changed since)
      finish(); toast(`Saved ${file}`);
    }
  };
  worker.onerror = async (e) => fail(await workerErrorText(e, name, picture));
  worker.postMessage({
    ...message, settings: structuredClone(app.settings), photos, textMasks: picture ? app.textMasks : null, moon: picture && isMoon() ? app.moonMap : null,
    stepInner: detailStep(), stepOuter: OUTER_STEP,
  }, transfer);
  app.exporting = job;
  render();
}
export const exportPart = (part) => build(part);
/** Every part in one 3MF file, named and turned for printing. */
export const exportAll = () => build({
  id: 'all', name: 'The 3MF file', file: `${projectBaseName()}-all-parts-${app.settings.detail}.3mf`, type: 'model/3mf', picture: true,
  message: { kind: '3mf', title: projectBaseName() },
});

/** Moves the progress bar (drawn with the step's Back and Next buttons, see js/flowBar.js). */
export function showProgress() {
  const bar = $('exportBar'), v = Math.round((app.exporting?.value || 0) * 100);
  if (bar) { bar.style.width = `${v}%`; bar.parentElement.setAttribute('aria-valuenow', v); $('exportPct').textContent = `${v}%`; }
}
