// The guided flow (version 1.13): which step comes next, and where a saved project carries on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, mergeSettings, SHAPES } from '../js/core/settings.js';
import { STEPS, stepInfo, stepsFor, takesPhotos, stepOrBefore, nextStep, prevStep, reopenAt } from '../js/core/flow.js';

const lamp = (shape, moonMode = 'moon') => { const s = defaultSettings(); s.shape = shape; s.moon.mode = moonMode; return s; };
/** The steps walked through with Next (or Back) from one end to the other. */
function walk(s, photos, next = true) {
  const out = [next ? 'shape' : 'export'];
  for (let id = out[0]; (id = (next ? nextStep : prevStep)(s, id, photos));) { out.push(id); assert.ok(out.length < 20, 'it ends'); }
  return out;
}

test('shape, specs, photo, adjust, then extras, base and export, for every shape', () => {
  const all = ['shape', 'specs', 'photo', 'adjust', 'extras', 'base', 'export'];
  assert.deepEqual(STEPS.map((x) => x.id), all);
  for (const x of STEPS) assert.ok(x.label && x.title, `${x.id} has a name and a title`);
  for (const shape of Object.keys(SHAPES).filter((k) => k !== 'moon')) {
    assert.deepEqual(stepsFor(lamp(shape)), all, shape);
    assert.deepEqual(walk(lamp(shape), 1), all, `${shape}, Next`);
    assert.deepEqual(walk(lamp(shape), 1, false), [...all].reverse(), `${shape}, Back`);
  }
  assert.equal(stepInfo('nonsense').id, 'shape');
});

test('without a photo, Next and Back skip Adjust (the step bar still has it)', () => {
  const s = lamp('sphere');
  assert.deepEqual(walk(s, 0), ['shape', 'specs', 'photo', 'extras', 'base', 'export']);
  assert.equal(prevStep(s, 'extras', 0), 'photo');
  assert.ok(stepsFor(s).includes('adjust'));
  assert.equal(nextStep(s, 'adjust', 0), 'extras', 'Next still works for someone who went there by the bar');
});

test('a Moon-only lamp has no photo steps; Photo + Moon has', () => {
  const moon = lamp('moon'), both = lamp('moon', 'photo');
  assert.equal(takesPhotos(moon), false);
  assert.equal(takesPhotos(both), true);
  assert.deepEqual(walk(moon, 0), ['shape', 'specs', 'extras', 'base', 'export']);
  assert.deepEqual(walk(moon, 2), ['shape', 'specs', 'extras', 'base', 'export'], 'even with photos waiting');
  assert.deepEqual(walk(both, 1).length, 7);
  assert.equal(takesPhotos(lamp('cube', 'moon')), true, 'the Moon setting only counts on the Moon');
});

test('a step this lamp doesn\'t have shows the one before it', () => {
  assert.equal(stepOrBefore(lamp('moon'), 'adjust'), 'specs');
  assert.equal(stepOrBefore(lamp('moon'), 'photo'), 'specs');
  assert.equal(stepOrBefore(lamp('moon'), 'extras'), 'extras');
  assert.equal(stepOrBefore(lamp('sphere'), 'adjust'), 'adjust');
  assert.equal(stepOrBefore(lamp('sphere'), 'nonsense'), 'shape');
});

test('an opened project carries on where it was saved; older ones on their photos', () => {
  assert.equal(reopenAt('base', lamp('sphere'), 1), 'base');
  assert.equal(reopenAt('adjust', lamp('moon'), 1), 'specs');
  assert.equal(reopenAt(undefined, lamp('sphere'), 2), 'photo', 'saved before there were steps, with photos');
  assert.equal(reopenAt(undefined, lamp('sphere'), 0), 'shape', 'saved before there were steps, empty');
  assert.equal(reopenAt('nonsense', lamp('sphere'), 0), 'shape');
  assert.equal(reopenAt(null, lamp('moon'), 1), 'specs', 'a Moon-only project with a photo left in it');
  assert.ok(SHAPES[mergeSettings({ shape: 'from a newer version' }).shape], 'a shape this version doesn\'t know');
});
