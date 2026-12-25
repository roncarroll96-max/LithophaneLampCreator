// Saving and opening work: the automatic save in this browser, project files, and New.

import { app, $, wire, changed, render, toast, hasPhotos } from './app.js';
import { restorePhotos } from './photos.js';
import { projectBaseName } from './exporting.js';
import { autosave, loadAutosave, saveProjectFile, readProjectFile, projectPhotos } from './storage.js';
import { defaultSettings, defaultPhotoSettings, mergeSettings, MAX_PHOTOS } from './core/settings.js';
import { defaultTextItem } from './core/textLayer.js';
import { STEPS, reopenAt } from './core/flow.js';

/** Everything a project holds. */
const project = () => ({
  settings: app.settings, step: app.step, visited: app.visited,
  photos: app.settings.photos.filter((p) => app.images[p.id]).map((p) => ({ id: p.id, name: app.images[p.id].name, blob: app.images[p.id].blob })),
});

// ---------- The automatic save ----------
let saveTimer, opening = 0;
wire.save = () => {
  clearTimeout(saveTimer);
  // (not while a project's photos are still being opened: it would be saved without them)
  saveTimer = setTimeout(() => { if (opening) wire.save(); else autosave(project()); }, 1200);
};

// ---------- Opening ----------
/** Starts over with these settings. */
function begin(settings) {
  app.projectGen++;
  Object.assign(app, {
    settings, images: {}, selectedPhoto: null, selectedText: null, loadingPhotos: 0, textMasks: null, placedFor: null, places: {},
    moonChosen: false, step: 'shape', visited: ['shape'], part: { adjust: 'position', extras: 'lines' },
  });
  $('busy').hidden = true;
}

const PHOTO_KEYS = Object.keys(defaultPhotoSettings());
async function applyProject(proj) {
  const s = mergeSettings(proj.settings), files = projectPhotos(proj);
  // Projects from before several photos: the one photo's settings lived in settings.photo
  if (!(Array.isArray(s.photos) && s.photos.length) && files.length) {
    const cfg = { ...defaultPhotoSettings(), id: files[0].id };
    for (const k of PHOTO_KEYS) if (k !== 'id' && k in (s.photo || {})) cfg[k] = s.photo[k];
    s.photos = [cfg];
  }
  s.photo = { surround: s.photo?.surround ?? 0.55 };
  // Keep only well-formed entries (a damaged or hand-edited file shouldn't break the app)
  const items = (list, fresh) => (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object' && typeof x.id === 'string').map((x) => ({ ...fresh(), ...x }));
  s.photos = items(s.photos, defaultPhotoSettings).slice(0, MAX_PHOTOS);
  s.texts = items(s.texts, defaultTextItem);
  begin(s);
  // Carry on at the step it was saved on
  app.step = reopenAt(proj.step, s, s.photos.length);
  const seen = Array.isArray(proj.visited) ? proj.visited : STEPS.slice(0, STEPS.findIndex((x) => x.id === app.step)).map((x) => x.id);
  app.visited = STEPS.map((x) => x.id).filter((id) => seen.includes(id) || id === app.step);
  changed('shape'); render();
  opening++;
  try { await restorePhotos(files); } finally { opening--; }
}

/** Opens a project file. */
export async function openProject(file) {
  try {
    await applyProject(await readProjectFile(file));
    toast(`Opened ${file.name}`);
  } catch (err) {
    console.error(err);
    toast(err.message || 'That project could not be opened.', 'err');
  }
}

/** Carries on where the last session stopped, or starts fresh. */
export async function startUp() {
  const saved = await loadAutosave();
  try {
    if (saved?.settings) { await applyProject(saved); return; }
  } catch (err) {
    console.error(err);
    begin(defaultSettings());
    toast('Your last session could not be restored, so the app started fresh.', 'err');
  }
  changed('shape'); render();
}

// ---------- New ----------
// A new project keeps your own sizes, printer, wall thickness and base
const KEEP = ['bed', 'sizePreset', 'diameter', 'footballLength', 'footballWidth', 'tMin', 'tMax', 'opening', 'cube', 'panel', 'lantern', 'cylinder', 'base', 'detail'];

/** Is there work worth asking about before it is cleared? (Picking a shape or a size is not.) */
function hasWork() {
  const s = app.settings, d = defaultSettings();
  return hasPhotos() || s.texts.length > 0
    || ['markings', 'moon', 'footballTip', 'footballStripes', 'evenGlow', 'photo', 'pattern'].some((k) => JSON.stringify(s[k]) !== JSON.stringify(d[k]));
}

$('btnNew').addEventListener('click', () => {
  if (hasWork() && !confirm('Start a new lamp? The photos, text and settings of this one will be cleared. Save the project first if you want to keep it.')) return;
  const old = app.settings, s = defaultSettings();
  for (const k of KEEP) if (old[k] !== undefined) s[k] = structuredClone(old[k]);
  s.panel.photoId = null;
  begin(s);
  changed('shape'); render('step-title');
});

$('btnSaveProject').addEventListener('click', async () => {
  try {
    await saveProjectFile(project(), `${projectBaseName()}.lithoproj`);
    toast('Project saved to your downloads.');
  } catch (err) {
    console.error(err);
    toast(`The project could not be saved: ${err.message || err}`, 'err');
  }
});
$('btnOpenProject').addEventListener('click', () => $('fileProject').click());
$('fileProject').addEventListener('change', (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) openProject(f);
});
