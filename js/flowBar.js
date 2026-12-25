// Finding your way: the steps along the top, and Back and Next under the open step.

import { app, $, goTo, photoList } from './app.js';
import { el } from './ui.js';
import { nextStep, prevStep, stepInfo, stepsFor } from './core/flow.js';
import { exportAll, showProgress } from './exporting.js';

const photos = () => photoList().length + app.loadingPhotos;

$('btnBack').addEventListener('click', () => { const to = prevStep(app.settings, app.step, photos()); if (to) goTo(to); });
$('btnNext').addEventListener('click', () => { const to = nextStep(app.settings, app.step, photos()); if (to) goTo(to); else exportAll(); });
$('btnStopExport').addEventListener('click', () => app.exporting?.stop());

let drawn = '';
/** Draws the step bar (when it changed), Back and Next, and the progress of an export. */
export function drawFlow() {
  const s = app.settings, count = photos();
  const steps = stepsFor(s).map((id) => ({
    id, here: id === app.step,
    done: id !== app.step && app.visited.includes(id) && (count > 0 || !['photo', 'adjust'].includes(id)),
  }));
  const key = JSON.stringify(steps);
  if (key !== drawn) {
    drawn = key;
    $('steps').replaceChildren(...steps.map(({ id, here, done }, i) => el('li', {},
      el('button', { type: 'button', class: 'step' + (here ? ' here' : done ? ' done' : ''), 'aria-current': here ? 'step' : null, title: stepInfo(id).title, onclick: () => goTo(id) },
        el('span', { class: 'step-dot', 'aria-hidden': 'true' }, done ? '✓' : String(i + 1)),
        el('span', { class: 'step-name' }, stepInfo(id).label, done ? el('span', { class: 'sr-only' }, ' (done)') : null)))));
    // On a narrow screen the bar can scroll: keep the open step in sight
    $('steps').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  const back = prevStep(s, app.step, count), next = nextStep(s, app.step, count);
  $('btnBack').hidden = !back;
  if (back) $('btnBack').title = `Back to ${stepInfo(back).label}`;
  const skip = app.step === 'photo' && !count; // choosing a photo is the main thing to do there
  $('btnNext').textContent = !next ? (app.exporting ? 'Building…' : 'Save all parts (3MF)') : skip ? 'Go on without a photo' : `Next: ${stepInfo(next).label}`;
  $('btnNext').classList.toggle('primary', !skip);
  $('btnNext').disabled = !next && !!app.exporting;

  $('exportStrip').hidden = !app.exporting;
  if (app.exporting) { $('exportName').textContent = `Building: ${app.exporting.name}`; showProgress(); }
}
