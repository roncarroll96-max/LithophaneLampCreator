// The guided flow (version 1.13): the steps a lamp goes through, in order, and which comes next.
// No DOM.
//
//   Shape -> Specs -> Photo -> Adjust -> Extras -> Base -> Export
//
// Every step starts with settings that work, so nothing is locked: Next and Back lead the way, and
// the step bar jumps straight to any step. A lamp without photos ("Moon only") skips the photo steps.

import { SHAPES } from './settings.js';

export const STEPS = [
  { id: 'shape', label: 'Shape', title: 'Pick a shape', lead: 'You can change it later: your photos come along.' },
  { id: 'specs', label: 'Specs', title: 'Set the size and options', lead: 'The usual values are already filled in.' },
  { id: 'photo', label: 'Photo', title: 'Choose your photos' },
  { id: 'adjust', label: 'Adjust', title: 'Adjust the photo' },
  { id: 'extras', label: 'Extras', title: 'Add extras', lead: 'All of this is optional.' },
  { id: 'base', label: 'Base', title: 'Choose the light and base' },
  { id: 'export', label: 'Export', title: 'Save the files to print' },
];
const ORDER = STEPS.map((s) => s.id);
const PHOTO_STEPS = ['photo', 'adjust'];

export const stepInfo = (id) => STEPS.find((s) => s.id === id) || STEPS[0];

/** Does this lamp use photos? (Everything does, except a Moon set to "Moon only".) */
export const takesPhotos = (settings) => !(SHAPES[settings.shape]?.markings === 'moon' && settings.moon?.mode !== 'photo');

/** The steps this lamp goes through, in order (their ids). */
export const stepsFor = (settings) => ORDER.filter((id) => takesPhotos(settings) || !PHOTO_STEPS.includes(id));

/** The step to show for `id`: itself, or the one before it when this lamp doesn't have that step. */
export function stepOrBefore(settings, id) {
  const have = stepsFor(settings);
  for (let i = Math.max(0, ORDER.indexOf(id)); i > 0; i--) if (have.includes(ORDER[i])) return ORDER[i];
  return ORDER[0];
}

/** The steps Next and Back walk through: with no photo there is nothing to adjust. */
const walk = (settings, photos) => stepsFor(settings).filter((id) => photos > 0 || id !== 'adjust');

/** The step after `id`, or null at the end. photos: how many photos the lamp has. */
export function nextStep(settings, id, photos) {
  const at = ORDER.indexOf(id);
  return walk(settings, photos).find((k) => ORDER.indexOf(k) > at) || null;
}

/** The step before `id`, or null at the start. */
export function prevStep(settings, id, photos) {
  const at = ORDER.indexOf(id);
  return walk(settings, photos).reverse().find((k) => ORDER.indexOf(k) < at) || null;
}

/**
 * Where to carry on when a project is opened again: the step it was saved on, or for projects from
 * before there were steps, the photos when it has some and otherwise the start.
 */
export function reopenAt(savedStep, settings, photos) {
  if (ORDER.includes(savedStep)) return stepOrBefore(settings, savedStep);
  return photos > 0 ? stepOrBefore(settings, 'photo') : ORDER[0];
}
