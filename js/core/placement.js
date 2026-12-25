// Where photos and text sit on each kind of shape: the spot a new photo starts in, laying several
// out, bringing everything along when another shape is picked, and keeping things in place when the
// size changes. No DOM.
//
// Shapes that place things the same way are one "family": every ball ('ball'), 'cube', 'panel',
// 'lantern' and 'cylinder'. Balls, cubes and lanterns have named places (front, back, ...), filled
// one photo each; a photo can also be moved off them by hand (not on a lantern).

import { SHAPES, MAX_PHOTOS, photoSlot, cubePhotoSlot, defaultPhotoSettings } from './settings.js';
import { lanternOptions, lanternSideNames, sideCenterU, sideOf } from './lantern.js';
import { wrapWindow } from './cylinder.js';

/** The photo settings that say where it sits (its tone, turn and cut-out settings stay with the photo). */
const PLACE_KEYS = ['around', 'centerY', 'coverage', 'projection', 'cubeFace', 'side', 'panelX', 'panelY', 'panelW',
  'aspect', 'feather', 'windowShape', 'zoom', 'panX', 'panY'];
const TEXT_KEYS = ['around', 'up', 'panelX', 'panelY'];
const SPOTS = ['Front', 'Back', 'Left', 'Right', 'Top'];
const FILL = { panelW: null, panelX: 0, panelY: 0, feather: 0 }; // fills a flat panel, right to its edge
const WRAP = { panelW: null, panelX: 0, panelY: 0, feather: 8 }; // goes round a cylinder

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = (v) => +v.toFixed(1);
const r3 = (v) => +v.toFixed(3); // (finer, so a size slider's many small steps don't add up to a shift)
/** x brought into -size/2 .. size/2 (degrees round a ball, or mm round a cylinder). */
export const wrapTo = (x, size) => ((((x + size / 2) % size) + size) % size) - size / 2;
const apart = (a, b) => Math.abs(wrapTo(a - b, 360));
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const sidesOf = (settings) => lanternOptions(settings).sides;

/** Which family the current shape belongs to. */
export function familyOf(settings) {
  const body = SHAPES[settings.shape]?.body || 'sphere';
  return body === 'sphere' || body === 'football' ? 'ball' : body;
}

/** How many photos the current shape takes: one per side on a lantern. */
export function maxPhotos(settings) {
  const fam = familyOf(settings);
  return fam === 'lantern' ? sidesOf(settings) : fam === 'cylinder' ? 4 : MAX_PHOTOS;
}

/** Does the photo fill its place (a cube face, a lantern side, the whole panel or the wrap)? */
export function fillsPlace(settings, cfg) {
  const fam = familyOf(settings);
  return fam === 'lantern' || (fam === 'cube' ? cfg.cubeFace != null : fam !== 'ball' && !(cfg.panelW > 0));
}

const onTop = (c, shape) => c.centerY > 0.6 * shape.elev(1);
const ballSlot = (n, shape) => photoSlot(n, Math.floor(shape.elev(1)) - 2);
const cubeSlot = (k, settings, shape) => ({ ...cubePhotoSlot(k, settings, shape), cubeFace: k < SPOTS.length ? k : null });

/** The face a photo covers: the one it is fitted to, or the one it was moved onto by hand (null: a small extra one). */
function faceUnder(cfg, settings, shape) {
  if (cfg.cubeFace != null) return cfg.cubeFace;
  if (cfg.coverage < 0.6 * cubePhotoSlot(0, settings, shape).coverage) return null;
  if (onTop(cfg, shape)) return 4;
  return [0, 1, 2, 3].find((k) => apart(cfg.around, cubePhotoSlot(k, settings, shape).around) <= 45) ?? null;
}

/** The names of the shape's places, in the order they are filled, or null on a panel or cylinder. */
export function placeNames(settings) {
  const fam = familyOf(settings);
  return fam === 'lantern' ? lanternSideNames(sidesOf(settings)) : fam === 'ball' || fam === 'cube' ? SPOTS : null;
}
/** The placement settings for place k. */
function placeAt(settings, shape, k) {
  const fam = familyOf(settings);
  return fam === 'lantern' ? { side: k, panelW: null } : fam === 'cube' ? cubeSlot(k, settings, shape) : ballSlot(k, shape);
}
/** Is the photo in place k? */
function isAt(settings, shape, cfg, k) {
  const fam = familyOf(settings);
  if (fam === 'lantern') return cfg.side === k;
  if (fam === 'cube') return faceUnder(cfg, settings, shape) === k;
  const spot = ballSlot(k, shape);
  return onTop(cfg, shape) === onTop(spot, shape) && (onTop(cfg, shape) || apart(cfg.around, spot.around) < 45);
}
const places = (settings) => (placeNames(settings) || []).map((_, k) => k);
/** The place a photo is in (its number in placeNames), or null when it was put somewhere else by hand. */
export const placeOf = (settings, shape, cfg) => places(settings).find((k) => isAt(settings, shape, cfg, k)) ?? null;

/** The cylinder's quarter windows: front, right, back, left. */
function quarter({ C, H, band, rim }, n) {
  const w = C / 4 - 8;
  return {
    panelW: r1(w), panelX: r1(wrapTo((n * C) / 4, C)), panelY: r1((band - rim) / 2),
    aspect: +Math.min(1.5, (H - band - rim - 6) / w).toFixed(3), feather: 4,
  };
}

/**
 * Where a new photo starts: the first free side of a ball or cube (front, back, left, right, top,
 * then a small one more) or side of a lantern. The first photo on a panel or cylinder fills it;
 * later ones are smaller windows. facing: the way the photo faced on another shape; it then gets
 * the free place nearest to that.
 */
export function newPhotoSpot(settings, shape, photos, facing = null) {
  const fam = familyOf(settings);
  if (fam === 'panel') {
    if (!photos.length) return { ...FILL };
    const { W, H } = shape, spots = [[-0.22, 0.22], [0.22, 0.22], [-0.22, -0.22], [0.22, -0.22], [0, 0]];
    const taken = ([x, y]) => photos.some((c) => c.panelW > 0 && Math.abs(c.panelX - x * W) < 0.15 * W && Math.abs(c.panelY - y * H) < 0.15 * H);
    const [x, y] = spots.find((p) => !taken(p)) || spots[4];
    return { panelW: r1(W * 0.42), panelX: r1(x * W), panelY: r1(y * H), aspect: null, feather: 4 };
  }
  if (fam === 'cylinder') {
    if (!photos.length) return { ...WRAP };
    const taken = (n) => photos.some((c) => c.panelW > 0 && Math.abs(wrapTo(c.panelX - (n * shape.C) / 4, shape.C)) < shape.C / 8);
    return quarter(shape, [1, 2, 3, 0].find((n) => !taken(n)) ?? 0);
  }
  const free = places(settings).filter((k) => !photos.some((c) => isAt(settings, shape, c, k)));
  if (!free.length) return fam === 'lantern' ? { side: null, panelW: null } : placeAt(settings, shape, SPOTS.length);
  if (facing) {
    const off = (k) => {
      const f = photoFacing(placeAt(settings, shape, k), fam, shape);
      return f.top !== facing.top ? 200 : f.top ? 0 : apart(f.around, facing.around);
    };
    free.sort((a, b) => off(a) - off(b));
  }
  return placeAt(settings, shape, free[0]);
}

/** Panel, cylinder: a photo that filled it as a window in the middle instead, and the other way round. */
export const setFill = (settings, shape, cfg, on) => Object.assign(cfg, on ? (familyOf(settings) === 'cylinder' ? WRAP : FILL)
  : { panelW: r1(shape.W * (familyOf(settings) === 'cylinder' ? 0.3 : 0.6)), panelX: 0, panelY: 0, aspect: null, feather: 4 });

/** Lantern: gives every photo without a side the next free one (photos past the number of sides get none). */
export function fillSides(settings, photos) {
  const n = sidesOf(settings), used = new Set();
  for (const c of photos) if (c.side >= 0 && c.side < n && !used.has(c.side)) used.add(c.side); else c.side = null;
  for (const c of [...photos].reverse()) {
    if (c.side != null) continue;
    for (let k = 0; k < n && c.side == null; k++) if (!used.has(k)) { c.side = k; used.add(k); }
  }
}

/** Moves a photo to place k; a photo already there takes this one's old place (or the next free one). */
export function moveToPlace(settings, shape, photos, cfg, k) {
  const from = placeOf(settings, shape, cfg), other = photos.find((c) => c !== cfg && isAt(settings, shape, c, k));
  Object.assign(cfg, placeAt(settings, shape, k));
  if (other) Object.assign(other, from != null ? placeAt(settings, shape, from) : newPhotoSpot(settings, shape, photos.filter((c) => c !== other)));
}

/** Cube: keeps the photos that are fitted to a face the right size for it (the face or border may have changed). */
export function refitFaces(settings, shape, photos) {
  for (const c of photos) {
    if (c.cubeFace != null) Object.assign(c, pick(cubePhotoSlot(c.cubeFace, settings, shape), ['around', 'centerY', 'coverage']));
  }
}

/** Cube: fits every photo (or just the ones in `which`) to a face: the one it is on, or the next free one. */
export function fitToFaces(settings, shape, photos, which = photos) {
  const used = new Set(photos.map((c) => c.cubeFace).filter((k) => k != null));
  for (const c of which) {
    if (c.cubeFace != null) continue;
    const under = faceUnder(c, settings, shape);
    const k = under != null && !used.has(under) ? under : [0, 1, 2, 3, 4].find((f) => !used.has(f));
    if (k == null) continue;
    used.add(k); Object.assign(c, cubeSlot(k, settings, shape));
  }
}

/** Cube photos from before 1.13 didn't say which face they are fitted to: recognise the ones that fit one exactly. */
export function recogniseFaces(settings, shape, photos) {
  for (const c of photos) {
    if (c.cubeFace != null || c.projection !== 'planar') continue;
    const k = [0, 1, 2, 3, 4].find((f) => {
      const sl = cubePhotoSlot(f, settings, shape);
      return apart(c.around, sl.around) < 0.2 && Math.abs(c.centerY - sl.centerY) < 0.2 && Math.abs(c.coverage - sl.coverage) < 0.2;
    });
    if (k != null && !photos.some((x) => x.cubeFace === k)) c.cubeFace = k;
  }
}

/**
 * Lays photos out in a grid inside the panel's frame, in list order. aspectOf(photo) = its height /
 * width: the grid whose cells best match the photos' shape (and leave few empty) is used.
 */
export function collage(settings, shape, photos, aspectOf) {
  const { W, H } = shape, n = photos.length;
  const inset = settings.panel.frame ? settings.panel.frameWidth + 2 : 3, gap = 3;
  const mean = photos.reduce((a, c) => a + Math.log(aspectOf(c)), 0) / n;
  const grid = (cols) => {
    const rows = Math.ceil(n / cols);
    const cw = (W - 2 * inset - gap * (cols - 1)) / cols, ch = (H - 2 * inset - gap * (rows - 1)) / rows;
    return { cols, rows, cw, ch, score: Math.abs(Math.log(ch / cw) - mean) + 0.25 * (rows * cols - n) };
  };
  let best = grid(1);
  for (let k = 2; k <= n; k++) { const g = grid(k); if (g.score < best.score) best = g; }
  const { cols, rows, cw, ch } = best;
  photos.forEach((c, i) => {
    const r = Math.floor(i / cols), k = i % cols;
    const inRow = r === rows - 1 ? n - r * cols : cols; // centre a short last row
    const x0 = -W / 2 + inset + (W - 2 * inset - (inRow * cw + (inRow - 1) * gap)) / 2;
    Object.assign(c, {
      panelW: r1(cw), aspect: +(ch / cw).toFixed(3), feather: 2, windowShape: 'rect',
      panelX: r1(x0 + k * (cw + gap) + cw / 2), panelY: r1(H / 2 - inset - r * (ch + gap) - ch / 2),
    });
  });
}

/** Lays photos side by side round the cylinder, in list order (the first at the front). */
export function roundCylinder(shape, photos) {
  const { C, H, band, rim } = shape, n = photos.length;
  const cw = C / n - 4, ch = H - band - rim - 4;
  photos.forEach((c, i) => Object.assign(c, {
    panelW: r1(cw), aspect: +(ch / cw).toFixed(3), feather: 2, windowShape: 'rect',
    panelX: r1(wrapTo((i * C) / n, C)), panelY: r1((band - rim) / 2),
  }));
}

// ---------------------------------------------------------------- another shape is picked
/** Which way a photo faces: { around: degrees from the front (+ = right), top }, or null on a flat panel. */
function photoFacing(cfg, fam, shape) {
  if (fam === 'panel') return null;
  if (fam === 'lantern') return { around: cfg.side == null ? 180 : wrapTo((360 * cfg.side) / shape.sides, 360), top: false };
  if (fam === 'cylinder') return { around: cfg.panelW > 0 ? (360 * cfg.panelX) / shape.C : 0, top: false };
  return { around: cfg.around, top: onTop(cfg, shape) };
}

/** Where a text sits: degrees round from the front, and its height from -1 (bottom) to 1 (top). */
function textSpot(t, fam, shape) {
  if (fam === 'ball' || fam === 'cube') return { around: t.around, h: t.up / Math.abs(shape.elev(t.up > 0 ? 1 : 0)) };
  const h = t.panelY / (shape.H / 2);
  if (fam === 'cylinder') return { around: (360 * t.panelX) / shape.C, h };
  if (fam === 'panel') return { around: (120 * t.panelX) / shape.W, h };
  const { sideW: W, sides: n } = shape, k = sideOf(W, t.panelX, n);
  return { around: (360 / n) * (k + (t.panelX - sideCenterU(W, k, n)) / W), h };
}

/** Puts a text at such a spot. On a lantern it goes well inside the nearest side, clear of the pillars. */
function putText(t, { around, h }, fam, shape) {
  const a = wrapTo(around, 360), hc = clamp(h, -0.9, 0.9);
  if (fam === 'ball' || fam === 'cube') { t.around = r1(a); t.up = r1(hc * Math.abs(shape.elev(hc > 0 ? 1 : 0))); return; }
  t.panelY = r1(hc * (shape.H / 2));
  if (fam === 'cylinder') t.panelX = r1((a / 360) * shape.C);
  else if (fam === 'panel') t.panelX = Math.abs(a) > 90 ? 0 : r1(clamp(a / 120, -0.4, 0.4) * shape.W);
  else {
    const { sideW: W, sides: n } = shape, step = 360 / n, k = Math.round(a / step);
    t.panelX = r1(sideCenterU(W, ((k % n) + n) % n, n) + clamp((a - k * step) / step, -0.25, 0.25) * W);
  }
}

/** What moveToShape needs to put everything back exactly: remember this when leaving a shape. */
export const rememberPlaces = (shape, photos, texts) => ({
  shape,
  photos: Object.fromEntries(photos.map((c) => [c.id, pick(c, PLACE_KEYS)])),
  texts: Object.fromEntries(texts.map((t) => [t.id, pick(t, TEXT_KEYS)])),
});

/**
 * Brings the photos and text along to another family of shapes. What faced the front still does,
 * the back stays at the back, and so on; several photos on a panel become a collage and on a
 * cylinder go side by side round it. from: { family, shape } they were on. kept: what
 * rememberPlaces returned the last time this family was left (or null): those go back exactly
 * where they were.
 */
export function moveToShape(settings, shape, from, photos, texts, kept, aspectOf) {
  const fam = familyOf(settings), blank = pick(defaultPhotoSettings(), PLACE_KEYS);
  const facing = new Map(photos.map((c) => [c, photoFacing(c, from.family, from.shape)]));
  const known = photos.filter((c) => kept?.photos[c.id]), rest = photos.filter((c) => !kept?.photos[c.id]);
  for (const c of known) Object.assign(c, kept.photos[c.id]);
  for (const t of texts) {
    if (kept?.texts[t.id]) Object.assign(t, kept.texts[t.id]);
    else putText(t, textSpot(t, from.family, from.shape), fam, shape);
  }
  if (kept) rescale(settings, kept.shape, shape, known, texts.filter((t) => kept.texts[t.id]));

  // The rest, the ones facing the front first
  const turn = (c) => { const f = facing.get(c); return f ? Math.abs(wrapTo(f.around, 360)) + (f.top ? 500 : 0) : 0; };
  rest.sort((a, b) => turn(a) - turn(b));
  for (const c of rest) Object.assign(c, blank);
  if (!known.length && rest.length > 1 && fam === 'panel') { collage(settings, shape, rest, aspectOf); return; }
  if (!known.length && rest.length > 1 && fam === 'cylinder') {
    // side by side in the order they were round the old shape, going right from the front
    const right = (c) => { const f = facing.get(c); return f ? (wrapTo(f.around, 360) + 360.01) % 360 : 0; };
    roundCylinder(shape, [rest[0], ...rest.slice(1).sort((a, b) => right(a) - right(b))]);
    return;
  }
  const placed = [...known];
  for (const c of rest) {
    Object.assign(c, newPhotoSpot(settings, shape, placed, facing.get(c)));
    placed.push(c);
  }
}

// ---------------------------------------------------------------- the size changes
/**
 * The same shape in another size: everything keeps its place on the lamp (a photo on the very top
 * stays on the top, a collage still fills the panel, a lantern's text stays on its side).
 */
export function rescale(settings, from, to, photos, texts) {
  const fam = familyOf(settings);
  if (fam === 'ball' || fam === 'cube') {
    const k = to.elev(1) / from.elev(1);
    if (Math.abs(k - 1) < 1e-4) return;
    for (const c of photos) if (fam === 'ball' || c.cubeFace == null) c.centerY = r3(c.centerY * k);
    for (const t of texts) t.up = r3(t.up * k);
    return;
  }
  const kx = to.W / from.W, ky = to.H / from.H;
  if (fam === 'lantern') {
    if (from.sideW === to.sideW && from.sides === to.sides && from.H === to.H) return;
    for (const t of texts) {
      const k = sideOf(from.sideW, t.panelX, from.sides), off = (t.panelX - sideCenterU(from.sideW, k, from.sides)) / from.sideW;
      t.panelX = r3(sideCenterU(to.sideW, Math.min(k, to.sides - 1), to.sides) + off * to.sideW);
      t.panelY = r3(t.panelY * ky);
    }
    return;
  }
  if (Math.abs(kx - 1) < 1e-4 && Math.abs(ky - 1) < 1e-4) return;
  for (const c of photos) {
    if (!(c.panelW > 0)) continue;
    c.panelX = r3(c.panelX * kx); c.panelY = r3(c.panelY * ky); c.panelW = r3(c.panelW * kx);
    if (c.aspect != null) c.aspect = +((c.aspect * ky) / kx).toFixed(3);
  }
  for (const t of texts) { t.panelX = r3(t.panelX * kx); t.panelY = r3(t.panelY * ky); }
}

// ---------------------------------------------------------------- dragging a photo in its place
/** The window a photo that fills its place shows through: how wide (mm), and its height / width. */
export function fillWindow(settings, shape, cfg) {
  const fam = familyOf(settings);
  if (fam === 'cube') return { W: (cfg.coverage / 360) * shape.eqPerimeter, aspect: cfg.aspect ?? 1 };
  if (fam === 'cylinder') return wrapWindow(settings, shape);
  const W = fam === 'lantern' ? shape.sideW : shape.W;
  return { W, aspect: shape.H / W };
}

/**
 * Slides a photo inside its window, so the picture follows the pointer: it moved (dx, dy) mm (right,
 * up) from where the drag started. start: { panX, panY } then. win: its window, { W, aspect };
 * imgAspect: the picture's height / width. It stops where the picture's edge would come into the window.
 */
export function slidePhoto(cfg, start, dx, dy, { W, aspect }, imgAspect) {
  const z = Math.max(0.05, cfg.zoom) * Math.max(1, aspect / imgAspect);
  const rot = (-(cfg.rotate || 0) * Math.PI) / 180, px = dx / W, py = -dy / W;
  const turned = Math.abs(cfg.rotate || 0) > 0.01;
  const roomX = turned ? 0.5 : Math.abs(0.5 - 0.5 / z), roomY = turned ? 0.5 : Math.abs(0.5 - (0.5 * aspect) / (z * imgAspect));
  const x = start.panX - (px * Math.cos(rot) - py * Math.sin(rot)) / z;
  const y = start.panY - (px * Math.sin(rot) + py * Math.cos(rot)) / (z * imgAspect);
  // (a picture already moved further with the sliders isn't pulled back)
  const keep = (v, room, from) => +clamp(v, -Math.max(room, Math.abs(from)), Math.max(room, Math.abs(from))).toFixed(4);
  cfg.panX = keep(x, roomX, start.panX); cfg.panY = keep(y, roomY, start.panY);
}
