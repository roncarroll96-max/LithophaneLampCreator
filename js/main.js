// Lithophane Lamp Creator. Starts the app and draws the step that is open.
//
//   app.js        the state, and telling the app that something changed
//   steps/*.js    what each step shows (built from the controls in ui.js)
//   flowBar.js    the steps along the top, Back and Next
//   photos.js     opening, placing and dragging photos
//   build.js      builds the lamp and its base for the preview (preview.js, view.js)
//   exporting.js  the files to print      projects.js  saving and opening
//   core/*.js     the geometry, without any page: also used by the export and the tests

import { app, $, wire, goTo, photoList, render } from './app.js';
import { el } from './ui.js';
import { stepInfo, stepOrBefore } from './core/flow.js';
import { preview, updateHint } from './view.js';
import './build.js';
import { addPhotos, drawThumbs } from './photos.js';
import { drawFlow } from './flowBar.js';
import { openProject, startUp } from './projects.js';
import { loadAllFonts } from './text.js';
import { APP_VERSION } from './version.js';
import { shapeStep } from './steps/shape.js';
import { specsStep } from './steps/specs.js';
import { photoStep } from './steps/photo.js';
import { adjustStep } from './steps/adjust.js';
import { extrasStep } from './steps/extras.js';
import { baseStep } from './steps/base.js';
import { exportStep } from './steps/export.js';

$('appVersion').textContent = `v${APP_VERSION}`;

// ---------- Drawing the open step ----------
const DRAW = { shape: shapeStep, specs: specsStep, photo: photoStep, adjust: adjustStep, extras: extrasStep, base: baseStep, export: exportStep };
const body = $('stepBody');
let drawnStep = null, drawnFor = -1;

wire.render = (focusKey) => {
  app.step = stepOrBefore(app.settings, app.step);
  const turned = app.step !== drawnStep || drawnFor !== app.projectGen;
  if (!turned && (sliding || typing())) { waiting = true; return; } // don't pull a control out of someone's hand
  waiting = false; drawnStep = app.step; drawnFor = app.projectGen;
  if (!photoList().some((p) => p.id === app.selectedPhoto)) app.selectedPhoto = photoList()[0]?.id ?? null;

  const { title, lead } = stepInfo(app.step), top = turned ? 0 : body.scrollTop;
  const key = focusKey || (body.contains(document.activeElement) ? document.activeElement.dataset.key : null);
  body.replaceChildren(
    el('h2', { class: 'step-title', tabindex: -1, 'data-key': 'step-title' }, title),
    ...[lead ? el('p', { class: 'step-lead' }, lead) : null, DRAW[app.step]()].flat(Infinity).filter(Boolean));
  body.scrollTop = top;
  const target = key && body.querySelector(`[data-key="${CSS.escape(key)}"]`);
  if (target) {
    target.focus({ preventScroll: !focusKey || turned });
    if (focusKey && target.matches('input[type=text]')) target.select();
  }
  drawThumbs(); drawFlow(); updateHint();
};

// A step redrawn while a slider is held or a number half typed would lose it: wait until it is let go
let sliding = false, waiting = false;
const typing = () => {
  const a = document.activeElement;
  return body.contains(a) && a.matches('input[type=text], input[type=number]') && a.value !== a.defaultValue;
};
const letGo = () => { sliding = false; if (waiting) render(); };
body.addEventListener('pointerdown', (e) => { sliding = e.target.type === 'range'; });
for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, letGo);
body.addEventListener('change', (e) => { if (e.target.matches('input[type=text], input[type=number]')) e.target.defaultValue = e.target.value; }, true);
body.addEventListener('focusout', () => { if (waiting) render(); });

// ---------- Dropping photos or a project anywhere on the page ----------
let depth = 0;
const dropping = (on) => { if (!on) depth = 0; $('dropHint').hidden = !on; };
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { e.preventDefault(); depth++; dropping(true); } });
window.addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) dropping(false); });
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault(); dropping(false);
  const files = [...e.dataTransfer.files], project = files.find((f) => /\.(lithoproj|json)$/i.test(f.name));
  if (project) { openProject(project); return; }
  if (!files.length) return;
  addPhotos(files);
  if (app.step !== 'adjust') goTo('photo');
});

// ---------- Start ----------
loadAllFonts();
startUp();

// Handles for the browser's console and for tests (the page also checks window.__litho to see that the app started)
window.__litho = app;
window.__lithoPreview = preview;
window.__lithoAddPhotos = addPhotos;
