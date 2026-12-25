// One way in for every kind of lamp: build its shape, and its thickness field, whichever it is.
// No DOM: used by the page, the export worker and the tests.

import { buildEllipsoidShape } from './shapes.js';
import { createField } from './field.js';
import { bodyAxes, collarDims, SHAPES } from './settings.js';
import { buildPanel } from './panel.js';
import { createPanelField } from './panelField.js';
import { buildLanternStrip, createLanternField } from './lantern.js';
import { buildCylinder, createCylinderField } from './cylinder.js';

/** 'sphere', 'football', 'cube', 'panel', 'lantern' or 'cylinder'. */
export const bodyOf = (settings) => SHAPES[settings.shape]?.body || 'sphere';

/** The lamp's shape (a lantern's is the strip of all its sides). */
export function buildLampShape(settings) {
  const body = bodyOf(settings);
  if (body === 'panel') return buildPanel(settings);
  if (body === 'lantern') return buildLanternStrip(settings);
  if (body === 'cylinder') return buildCylinder(settings);
  return buildEllipsoidShape(bodyAxes(settings), collarDims(settings).ro);
}

/** Its thickness field. photos: { [photo id]: picture }; moon: the Moon map (only the Moon uses it). */
export function createLampField(settings, shape, photos, textMasks = null, moon = null) {
  const body = bodyOf(settings);
  if (body === 'panel') return createPanelField(settings, shape, photos, textMasks);
  if (body === 'lantern') return createLanternField(settings, shape, photos, textMasks);
  if (body === 'cylinder') return createCylinderField(settings, shape, photos, textMasks);
  return createField(settings, shape, photos, textMasks, moon);
}
