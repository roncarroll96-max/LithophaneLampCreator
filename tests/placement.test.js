// Placing photos and text (version 1.13): the first free side, moving to another shape and back,
// and keeping everything in place when the size changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, defaultPhotoSettings, SHAPES, bodyAxes, collarDims, cubePhotoSlot } from '../js/core/settings.js';
import { buildEllipsoidShape } from '../js/core/shapes.js';
import { buildPanel } from '../js/core/panel.js';
import { buildLanternStrip, sideOf, sideCenterU } from '../js/core/lantern.js';
import { buildCylinder } from '../js/core/cylinder.js';
import { defaultTextItem } from '../js/core/textLayer.js';
import { preparePhotoLayer } from '../js/core/field.js';
import {
  familyOf, maxPhotos, placeNames, placeOf, fillsPlace, newPhotoSpot, setFill, fillSides, moveToPlace, refitFaces, fitToFaces,
  recogniseFaces, collage, roundCylinder, rememberPlaces, moveToShape, rescale, fillWindow, slidePhoto, wrapTo,
} from '../js/core/placement.js';

const lamp = (shape, edit = () => {}) => {
  const s = defaultSettings(); s.shape = shape; edit(s);
  return { s, sh: build(s) };
};
function build(s) {
  const fam = familyOf(s);
  return fam === 'panel' ? buildPanel(s) : fam === 'lantern' ? buildLanternStrip(s) : fam === 'cylinder' ? buildCylinder(s)
    : buildEllipsoidShape(bodyAxes(s), collarDims(s).ro);
}
let n = 0;
const blank = () => ({ ...defaultPhotoSettings(), id: `p${++n}` });
/** Adds photos the way the app does: each in the next spot, the newest on top of the list. */
function add(s, sh, count) {
  for (let i = 0; i < count; i++) s.photos.unshift({ ...blank(), ...newPhotoSpot(s, sh, s.photos) });
  return s.photos;
}
const names = (s, sh, photos = s.photos) => photos.map((c) => placeNames(s)[placeOf(s, sh, c)] ?? null);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const square = () => 1;
/** Moves everything to another shape, as the app does; `kept` holds what was remembered for each family. */
function go(from, shape, kept = {}, edit = () => {}) {
  const s = from.s, was = { family: familyOf(s), shape: from.sh };
  s.shape = shape; edit(s);
  const sh = build(s), fam = familyOf(s);
  if (fam === was.family) rescale(s, was.shape, sh, s.photos, s.texts);
  else {
    kept[was.family] = rememberPlaces(was.shape, s.photos, s.texts);
    moveToShape(s, sh, was, s.photos, s.texts, kept[fam], square);
  }
  return { s, sh };
}

test('every shape belongs to a family and takes a sensible number of photos', () => {
  const fams = Object.keys(SHAPES).map((k) => familyOf(lamp(k).s));
  assert.deepEqual([...new Set(fams)], ['ball', 'cube', 'panel', 'lantern', 'cylinder']);
  assert.equal(familyOf(lamp('football').s), 'ball');
  assert.equal(maxPhotos(lamp('basketball').s), 6);
  assert.equal(maxPhotos(lamp('cylinder').s), 4);
  for (const sides of [3, 4, 5, 6]) assert.equal(maxPhotos(lamp('lantern', (s) => { s.lantern.sides = sides; }).s), sides);
});

test('new photos take the first free side, so a removed one\'s side is used again', () => {
  for (const shape of ['basketball', 'football', 'cube']) {
    const { s, sh } = lamp(shape);
    add(s, sh, 5);
    assert.deepEqual(names(s, sh), ['Top', 'Right', 'Left', 'Back', 'Front'], shape);
    s.photos.splice(4, 1); // the front one goes
    add(s, sh, 1);
    assert.equal(names(s, sh)[0], 'Front', `${shape}: the new one takes the empty front`);
    assert.equal(new Set(names(s, sh)).size, 5);
    add(s, sh, 1); // a sixth: a small one that isn't on anyone's side
    assert.ok(s.photos[0].coverage < 60 && s.photos[0].cubeFace == null, `${shape}: a small sixth photo`);
  }
  const { s, sh } = lamp('lantern');
  add(s, sh, 4);
  assert.deepEqual(names(s, sh), ['Left', 'Back', 'Right', 'Front']);
  s.photos.splice(2, 1); add(s, sh, 1);
  assert.equal(names(s, sh)[0], 'Right');
  assert.equal(newPhotoSpot(s, sh, s.photos).side, null, 'a full lantern has no side left');
});

test('panel and cylinder: the first photo fills it, more start in different windows', () => {
  for (const shape of ['panel', 'cylinder']) {
    const { s, sh } = lamp(shape);
    add(s, sh, 4);
    assert.ok(fillsPlace(s, s.photos[3]), `${shape}: the first one fills`);
    const at = s.photos.slice(0, 3).map((c) => `${c.panelX},${c.panelY}`);
    assert.equal(new Set(at).size, 3, `${shape}: three different spots (${at})`);
    assert.ok(s.photos.slice(0, 3).every((c) => c.panelW > 0 && !fillsPlace(s, c)));
    assert.equal(placeNames(s), null);
    const gone = s.photos.splice(1, 1)[0]; add(s, sh, 1);
    assert.equal(s.photos[0].panelX, gone.panelX, `${shape}: the free spot is used again`);
    const c = s.photos[0];
    setFill(s, sh, c, true); assert.ok(fillsPlace(s, c) && c.panelX === 0);
    setFill(s, sh, c, false); assert.ok(!fillsPlace(s, c) && c.panelW < sh.W);
  }
  assert.equal(newPhotoSpot(lamp('panel').s, lamp('panel').sh, []).feather, 0, 'a photo filling a panel reaches its very edge');
});

test('moving a photo to another side swaps it with the one there', () => {
  for (const shape of ['soccer', 'cube', 'lantern']) {
    const { s, sh } = lamp(shape);
    add(s, sh, 3);
    const [c, b, a] = s.photos, order = [a, b, c], was = names(s, sh, order);
    moveToPlace(s, sh, s.photos, a, placeOf(s, sh, c));
    assert.deepEqual(names(s, sh, order), [was[2], was[1], was[0]], shape);
    const free = placeNames(s).length - 1;
    moveToPlace(s, sh, s.photos, a, free); // nobody there
    assert.equal(placeOf(s, sh, a), free);
    assert.deepEqual(names(s, sh, [b, c]), [was[1], was[0]], `${shape}: the others stay`);
  }
  // A photo put somewhere by hand has no side to give back: the other one takes the next free one
  const { s, sh } = lamp('basketball');
  add(s, sh, 2);
  const [back, front] = s.photos; front.around = 45;
  assert.equal(placeOf(s, sh, front), null, 'halfway between two sides');
  moveToPlace(s, sh, s.photos, front, 1);
  assert.deepEqual(names(s, sh, [front, back]), ['Back', 'Front']);
});

test('lantern: fewer sides leave a photo over, more sides bring it back', () => {
  const { s, sh } = lamp('lantern');
  add(s, sh, 4); s.lantern.sides = 3;
  fillSides(s, s.photos);
  assert.deepEqual(s.photos.map((c) => c.side), [null, 2, 1, 0]);
  s.lantern.sides = 6; fillSides(s, s.photos);
  assert.deepEqual(s.photos.map((c) => c.side), [3, 2, 1, 0]);
});

test('cube: fitted photos follow the border, size and rounding; ones moved by hand stay put', () => {
  const { s, sh } = lamp('cube');
  add(s, sh, 3);
  const byHand = s.photos[0]; Object.assign(byHand, { cubeFace: null, around: -80, coverage: 60 });
  const was = s.photos[2].coverage;
  s.cube.border = 18;
  refitFaces(s, sh, s.photos);
  assert.ok(s.photos[2].coverage < was - 10, `a wide border makes the photo smaller (${was} -> ${s.photos[2].coverage})`);
  near((s.photos[2].coverage / 360) * sh.eqPerimeter, 100 - 36 - 3, 0.6, 'face minus the border');
  assert.equal(byHand.coverage, 60);
  assert.equal(byHand.around, -80);
  fitToFaces(s, sh, s.photos);
  assert.deepEqual(names(s, sh), ['Left', 'Back', 'Front']);
  assert.ok(s.photos.every((c) => c.cubeFace != null && c.coverage === s.photos[2].coverage));
});

test('cube: photos from older projects are recognised as fitted only when they fit exactly', () => {
  const { s, sh } = lamp('cube');
  s.photos = [0, 1, 4].map((k) => ({ ...blank(), ...cubePhotoSlot(k, s, sh) }));
  s.photos.push({ ...blank(), ...cubePhotoSlot(2, s, sh), around: -84 });
  recogniseFaces(s, sh, s.photos);
  assert.deepEqual(s.photos.map((c) => c.cubeFace), [0, 1, 4, null]);
});

test('another shape: what faced the front, back, sides or top still does', () => {
  let l = lamp('basketball');
  add(l.s, l.sh, 5);
  const byName = () => Object.fromEntries(l.s.photos.map((c) => [c.id, placeNames(l.s)[placeOf(l.s, l.sh, c)]]));
  const was = byName();
  l = go(l, 'cube');
  assert.deepEqual(byName(), was, 'ball -> cube');
  assert.ok(l.s.photos.every((c) => c.cubeFace != null && c.projection === 'planar'), 'each fills its face');
  l.s.photos.pop(); // (4 left: back, left, right, top)
  l = go(l, 'lantern');
  const sides = byName();
  for (const c of l.s.photos) if (was[c.id] !== 'Top') assert.equal(sides[c.id], was[c.id], `cube -> lantern, ${was[c.id]}`);
  assert.equal(new Set(Object.values(sides)).size, 4, 'one photo on each side');
  // To a cylinder: side by side, still in the order they were round the lamp
  l = go(l, 'cylinder');
  const at = [...l.s.photos].sort((a, b) => wrapTo(a.panelX - 1, l.sh.C) - wrapTo(b.panelX - 1, l.sh.C)).map((c) => sides[c.id]);
  assert.deepEqual([...at, ...at].join(' ').includes('Front Right Back Left'), true, at.join(' '));
});

test('one photo goes to the front of a ball or cube, and fills a panel, lantern side or cylinder', () => {
  for (const from of ['basketball', 'cube', 'panel', 'lantern', 'cylinder']) {
    for (const to of ['basketball', 'cube', 'panel', 'lantern', 'cylinder']) {
      if (from === to) continue;
      let l = lamp(from); add(l.s, l.sh, 1);
      Object.assign(l.s.photos[0], { zoom: 2, panX: 0.2, brightness: 0.1, rotate: 90 });
      l = go(l, to);
      const c = l.s.photos[0];
      assert.equal(to === 'basketball' ? names(l.s, l.sh)[0] === 'Front' : fillsPlace(l.s, c), true, `${from} -> ${to}`);
      if (to === 'cube' || to === 'lantern') assert.equal(placeOf(l.s, l.sh, c), 0);
      assert.deepEqual([c.zoom, c.panX, c.brightness, c.rotate], [1, 0, 0.1, 90], 'its crop starts again, its tone and turn stay');
    }
  }
});

test('several photos become a collage on a panel and go side by side round a cylinder', () => {
  let l = lamp('cube'); add(l.s, l.sh, 4);
  l = go(l, 'panel');
  const { W, H } = l.sh, box = (c) => [c.panelX - c.panelW / 2, c.panelX + c.panelW / 2, c.panelY - (c.panelW * c.aspect) / 2, c.panelY + (c.panelW * c.aspect) / 2];
  for (const c of l.s.photos) {
    const [x0, x1, y0, y1] = box(c);
    assert.ok(x0 > -W / 2 && x1 < W / 2 && y0 > -H / 2 && y1 < H / 2, 'inside the panel');
    for (const d of l.s.photos) if (d !== c) { const b = box(d); assert.ok(x1 <= b[0] || b[1] <= x0 || y1 <= b[2] || b[3] <= y0, 'no overlap'); }
  }
  l = go(l, 'cylinder');
  const xs = l.s.photos.map((c) => wrapTo(c.panelX, l.sh.C)).sort((a, b) => a - b);
  for (let i = 1; i < 4; i++) near(xs[i] - xs[i - 1], l.sh.C / 4, 0.3, 'evenly round');
});

test('going back to a shape puts everything back exactly where it was there', () => {
  const kept = {};
  let l = lamp('basketball'); add(l.s, l.sh, 3);
  Object.assign(l.s.photos[1], { around: 77.5, centerY: 12, coverage: 55, zoom: 1.7, feather: 3, windowShape: 'oval' });
  l.s.texts = [{ ...defaultTextItem(), id: 't', around: 33, up: -20 }];
  const snap = (list) => JSON.stringify(list.map(({ panelX, panelY, side, cubeFace, ...c }) => c));
  const was = [snap(l.s.photos), snap(l.s.texts)];
  for (const via of ['cube', 'panel', 'lantern', 'cylinder']) l = go(l, via, kept);
  const added = { ...blank(), ...newPhotoSpot(l.s, l.sh, l.s.photos) }; // one more photo while away
  l.s.photos.unshift(added);
  l = go(l, 'soccer', kept);
  assert.equal(snap(l.s.photos.slice(1)), was[0]);
  assert.equal(snap(l.s.texts), was[1]);
  assert.equal(names(l.s, l.sh)[0], 'Back', 'the new one gets a free side'); // (the others are front, left and moved to the right)
});

test('text comes along: a name on the front stays on the front, in the middle of a lantern\'s side', () => {
  let l = lamp('volleyball');
  l.s.texts = [{ ...defaultTextItem(), id: 'a', around: 0, up: -25 }, { ...defaultTextItem(), id: 'b', around: 180, up: 30 }];
  const [a, b] = l.s.texts;
  l = go(l, 'lantern');
  const W = l.sh.sideW, off = (t) => t.panelX - sideCenterU(W, sideOf(W, t.panelX, 4), 4);
  assert.deepEqual([sideOf(W, a.panelX, 4), sideOf(W, b.panelX, 4)], [0, 2], 'front and back');
  near(off(a), 0, 0.1, 'middle of its side'); near(off(b), 0, 0.1, 'middle of its side');
  assert.ok(a.panelY < 0 && b.panelY > 0 && Math.abs(a.panelY) < l.sh.H / 2, 'low stays low, high stays high');
  l = go(l, 'cylinder');
  near(a.panelX, 0, 0.1, 'front'); near(Math.abs(b.panelX), l.sh.C / 2, 0.1, 'back');
  l = go(l, 'panel');
  assert.ok(Math.abs(a.panelX) < l.sh.W / 2 && Math.abs(b.panelX) < l.sh.W / 2, 'both on the panel');
  l = go(l, 'cube');
  near(a.around, 0, 0.1, 'front of the cube');
});

test('another size keeps photos and text in place, however many small steps it takes', () => {
  let l = lamp('sphere'); add(l.s, l.sh, 5);
  l.s.texts = [{ ...defaultTextItem(), id: 't', up: 40 }];
  const top = l.s.photos[0], was = [top.centerY / l.sh.elev(1), 40 / l.sh.elev(1)];
  for (let d = 150; d <= 170; d += 1) l = go(l, 'sphere', {}, (s) => { s.diameter = d; });
  near(top.centerY / l.sh.elev(1), was[0], 0.001, 'a photo on top stays on top');
  near(l.s.texts[0].up / l.sh.elev(1), was[1], 0.001, 'text keeps its height on the ball');
  // A collage still fills the panel, whatever its new shape
  l = lamp('panel', (s) => { Object.assign(s.panel, { size: 'custom', width: 150, height: 150 }); }); add(l.s, l.sh, 4);
  collage(l.s, l.sh, l.s.photos, square);
  const rel = () => l.s.photos.map((c) => [c.panelX / l.sh.W, c.panelY / l.sh.H, c.panelW / l.sh.W, (c.panelW * c.aspect) / l.sh.H]);
  const before = rel();
  l = go(l, 'panel', {}, (s) => { s.panel.width = 210; s.panel.height = 120; });
  rel().forEach((r, i) => r.forEach((v, j) => near(v, before[i][j], 0.002, `collage photo ${i + 1}`)));
  // Text on a lantern stays on its side
  l = lamp('lantern'); l.s.texts = [{ ...defaultTextItem(), id: 't', panelX: sideCenterU(l.sh.sideW, 1, 4) + 10, panelY: 20 }];
  l = go(l, 'lantern', {}, (s) => { s.lantern.size = '8x10'; });
  assert.equal(sideOf(l.sh.sideW, l.s.texts[0].panelX, 4), 1);
  l = go(l, 'lantern', {}, (s) => { s.lantern.sides = 6; });
  assert.equal(sideOf(l.sh.sideW, l.s.texts[0].panelX, 6), 1);
  l = go(l, 'lantern', {}, (s) => { s.lantern.sides = 3; });
  assert.equal(sideOf(l.sh.sideW, l.s.texts[0].panelX, 3), 1);
});

test('dragging a photo that fills its place: the picture follows the pointer and never shows its edge', () => {
  for (const [shape, imgAspect] of [['lantern', 0.7], ['panel', 1.5], ['cube', 1.25], ['cylinder', 0.6]]) {
    for (const turn of [0, 30]) {
      const { s, sh } = lamp(shape); add(s, sh, 1);
      const c = s.photos[0]; c.rotate = turn; c.zoom = 2;
      const win = fillWindow(s, sh, c), img = { w: 200, h: Math.round(200 * imgAspect), data: new Float32Array(1) };
      const uv = (x, y) => { // which spot of the picture shows at (x, y) mm in the window (as blendLayers works it out)
        const L = preparePhotoLayer(c, img, win.W, win.W * win.aspect), px = x / L.W, py = -y / L.W;
        return [0.5 + c.panX + (px * L.cr - py * L.sr) / L.zoom / L.cover, 0.5 + c.panY + (px * L.sr + py * L.cr) / L.zoom / (L.cover * L.imgAspect)];
      };
      const from = uv(3, 5);
      slidePhoto(c, { panX: 0, panY: 0 }, 4, -6, win, img.h / img.w);
      const to = uv(7, -1);
      near(to[0], from[0], 1e-3, `${shape} ${turn}: across`); near(to[1], from[1], 1e-3, `${shape} ${turn}: up`);
      if (turn) continue;
      slidePhoto(c, { panX: 0, panY: 0 }, 5000, 5000, win, img.h / img.w);
      const left = uv(-win.W / 2, 0)[0], top = uv(0, (win.W * win.aspect) / 2)[1], bottom = uv(0, (-win.W * win.aspect) / 2)[1];
      assert.ok(left > -1e-3 && bottom < 1 + 1e-3 && top > -1e-3, `${shape}: it stops at the picture's edge (${left}, ${top}, ${bottom})`);
    }
  }
});

test('round the cylinder: photos and text at the back carry on across the seam', async () => {
  const { createCylinderField } = await import('../js/core/cylinder.js');
  const { s, sh } = lamp('cylinder'); add(s, sh, 2);
  roundCylinder(sh, s.photos);
  const flat = (v) => ({ w: 40, h: 40, data: new Float32Array(1600).fill(v) });
  const f = createCylinderField(s, sh, { [s.photos[0].id]: flat(0.1), [s.photos[1].id]: flat(0.9) });
  const o = {}, share = {};
  for (let i = 0; i < 720; i++) { f.evalUV(((i + 0.5) / 720 - 0.5) * sh.C, 5, o); share[o.photoId] = (share[o.photoId] || 0) + 1 / 720; }
  for (const c of s.photos) near(share[c.id], 0.48, 0.02, 'each photo covers its half');
  // A 100 mm wide block of "text" in the middle of the back
  const mask = { w: 400, h: 80, cx: 200, cy: 40, mmPerPx: 0.25 };
  for (const k of ['letters', 'halo', 'clear']) mask[k] = new Float32Array(400 * 80).fill(1);
  s.photos = []; s.texts = [{ ...defaultTextItem(), id: 't', panelX: sh.C / 2, panelY: 0 }];
  const g = createCylinderField(s, sh, null, { t: mask }), plain = createCylinderField({ ...s, texts: [] }, sh, null);
  let mm = 0;
  for (let i = 0; i < 4000; i++) {
    const u = ((i + 0.5) / 4000 - 0.5) * sh.C;
    if (g.evalUV(u, 0, o).t > plain.evalUV(u, 0, {}).t + 0.5) mm += sh.C / 4000;
  }
  near(mm, 100, 1, 'the whole word shows');
});
