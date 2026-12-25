// Step 2: the size and options of the chosen shape. The usual values are filled in, and the more
// technical ones (wall thickness, opening, how parts fit) are folded up at the bottom.

import { app, changed, render, builtShape, isPanel, isLantern, isCylinder, isCube, isMoon, isSheet } from '../app.js';
import { section, fold, note, warn, caption, button, slider, choice, optionsOf, checkbox, numberRow, mm, mm2, pct, deg } from '../ui.js';
import { SIZE_PRESETS, minCubeRound, cubeRound, maxOpening } from '../core/settings.js';
import { PANEL_OUTLINES, RECT_SIZES, SIDE_SIZES, sizeLabel } from '../core/panel.js';
import { panelBaseKind } from '../core/base.js';
import { lanternGeometry, LANTERN_SIDE_COUNTS, LANTERN_TOPS } from '../core/lantern.js';
import { BODY_COLORS, TRIM_COLORS, DECOR_COLORS, DECOR_LABELS, ROOF_LABELS, TOPPER_LABELS } from '../core/christmas.js';
import { CYL_SIZES } from '../core/cylinder.js';
import { LID_STYLES } from '../core/lid.js';

const shapeSet = { group: 'shape' };
const inch = (sizes, custom = true) => [...Object.keys(sizes).map((k) => ({ value: k, label: sizes === SIDE_SIZES ? `${k} in` : k.replace('x', '×') })), custom ? { value: 'custom', label: 'Custom' } : null];

export function specsStep() {
  const own = isPanel() ? panelSpecs() : isLantern() ? lanternSpecs() : isCylinder() ? cylinderSpecs() : ballSpecs();
  return [...own, wallFold(), isSheet() ? null : openingFold()];
}

// ---------- Balls, football, Moon and cube ----------
function ballSpecs() {
  const s = app.settings, football = s.shape === 'football';
  const same = (p) => (isCube() ? p.cubeSize === s.cube.size
    : football ? p.footballLength === s.footballLength && p.footballWidth === s.footballWidth : p.diameter === s.diameter);
  // Typing a size picks the matching preset, or Custom
  const typed = { group: 'shape', after: () => { s.sizePreset = Object.keys(SIZE_PRESETS).find((k) => same(SIZE_PRESETS[k])) || 'custom'; } };
  return [
    isMoon() ? moonSection() : null,
    section('Size',
      choice('sizePreset', [
        ...Object.entries(SIZE_PRESETS).map(([k, v]) => ({ value: k, label: `${v.label} ${isCube() ? v.cubeSize : football ? v.footballLength : v.diameter}` })),
        { value: 'custom', label: 'Custom' },
      ], {
        group: 'shape',
        after: (k) => {
          const p = SIZE_PRESETS[k];
          if (!p) return;
          Object.assign(s, { diameter: p.diameter, footballLength: p.footballLength, footballWidth: p.footballWidth });
          s.cube.size = p.cubeSize;
        },
      }),
      isCube() ? numberRow('cube.size', 'Cube size (mm)', 60, 200, typed)
        : football ? [numberRow('footballLength', 'Length (mm)', 120, 320, typed), numberRow('footballWidth', 'Width (mm)', 70, 200, typed)]
        : numberRow('diameter', 'Diameter (mm)', 60, 250, typed)),
    football ? section('Tips',
      slider('footballTip', 'Oval to pointed', 0, 1, 0.01, { fmt: pct, ...shapeSet })) : null,
    isCube() ? section('Edges',
      slider('cube.round', 'Edge rounding', minCubeRound(s), 15, 0.5, { fmt: () => mm(cubeRound(s)), ...shapeSet }),
      slider('cube.border', 'Plain border round each photo', 2, 20, 0.5, { fmt: mm }),
      note('It prints upside down with its top face on the bed, so it needs no supports.')) : null,
  ];
}

function moonSection() {
  return section('Moon',
    choice('moon.mode', [
      { value: 'moon', label: 'Moon only', title: 'A classic moon lamp' },
      { value: 'photo', label: 'Photo + Moon', title: 'Your photo in a front window, fading into the Moon' },
    ], { after: () => { app.moonChosen = true; } }),
    slider('moon.craters', 'Crater depth', 0, 1, 0.01, { fmt: pct }),
    slider('moon.spin', 'Turn the Moon', -180, 180, 1, { fmt: deg }),
    app.moonPrep ? note('Moon maps: NASA Scientific Visualization Studio (CGI Moon Kit).')
      : app.moonFailed ? [warn('The Moon maps could not be loaded, so the Moon has no surface yet.'),
        button('Try again', () => { app.moonFailed = false; changed(); render(); })]
      : note('Loading the Moon maps…'));
}

// ---------- Flat panel ----------
function panelSpecs() {
  const s = app.settings, p = s.panel, rect = p.outline === 'rect', shape = builtShape();
  return [
    section('Panel shape',
      choice('panel.outline', optionsOf(PANEL_OUTLINES), { group: 'shape', after: (v) => { p.size = v === 'rect' ? 'photo' : '6'; } }),
      p.outline === 'circle' || p.outline === 'heart' ? note('It has a small flat on the bottom so it stands up and sits in a base.') : null),
    section('Size',
      choice('panel.size', rect ? [{ value: 'photo', label: 'Match photo', title: 'The photo\'s own shape: nothing is cropped' }, ...inch(RECT_SIZES)] : inch(SIDE_SIZES), shapeSet),
      rect && p.size === 'photo' ? numberRow('panel.longSide', 'Longest side (mm)', 50, 300, shapeSet) : null,
      rect && p.size === 'custom' ? [numberRow('panel.width', 'Width (mm)', 30, 300, shapeSet), numberRow('panel.height', 'Height (mm)', 30, 300, shapeSet)] : null,
      !rect && p.size === 'custom' ? numberRow('panel.side', 'Size across (mm)', 40, 300, shapeSet) : null,
      shape ? note(`${sizeLabel(shape.W, shape.H)}.${rect && RECT_SIZES[p.size] ? ' Portrait or landscape follows the photo.' : ''}`) : null),
    section('Curve',
      slider('panel.curve', 'Side to side', 0, 120, 1, { fmt: (v) => (+v < 0.5 ? 'Flat' : deg(v)), ...shapeSet, live: true }),
      note('A curved panel stands on its own and spreads the light more evenly.'),
      p.curve >= 0.5 && panelBaseKind(s) === 'enclosure' ? warn('The enclosed box only holds a flat panel. Pick another base in the Base step, or keep it flat.') : null),
    section('Frame and feet',
      checkbox('panel.frame', `Raised frame round the edge (on the ${s.reliefSide === 'outside' ? 'front' : 'back'})`, shapeSet),
      p.frame ? [
        slider('panel.frameWidth', 'Frame width', 2, 20, 0.5, { fmt: mm }),
        slider('panel.frameExtra', 'Frame thickness', 0.5, 4, 0.1, { fmt: (v) => mm(s.tMax + +v) }),
      ] : null,
      checkbox('panel.feet', 'Feet, to stand without a base'),
      p.feet && panelBaseKind(s) !== 'none' ? warn('With feet on, the panel won\'t fit the slot of a base. Set the base to None in the Base step, or turn the feet off.') : null),
  ];
}

// ---------- Lantern ----------
/** Each top style's starting height (mm). */
const TOP_HEIGHTS = { classic: 32, pagoda: 60, lid: 14 };

function lanternSpecs() {
  const s = app.settings, L = s.lantern, geo = lanternGeometry(s), rect = L.outline !== 'square';
  return [
    section('Sides and size',
      caption('Number of sides'),
      choice('lantern.sides', LANTERN_SIDE_COUNTS.map((k) => ({ value: k, label: String(k), title: { 3: 'A triangle', 4: 'A square', 5: 'A pentagon', 6: 'A hexagon' }[k] })), shapeSet),
      caption('Each side is a'),
      choice('lantern.outline', [{ value: 'rect', label: 'Rectangle' }, { value: 'square', label: 'Square' }], { group: 'shape', after: (v) => { L.size = v === 'square' ? '6' : '4x6'; } }),
      choice('lantern.size', inch(rect ? RECT_SIZES : SIDE_SIZES), shapeSet),
      rect && L.size !== 'custom' ? choice('lantern.orient', [{ value: 'portrait', label: 'Portrait (tall)' }, { value: 'landscape', label: 'Landscape (wide)' }], shapeSet) : null,
      rect && L.size === 'custom' ? [numberRow('lantern.width', 'Panel width (mm)', 50, 250, shapeSet), numberRow('lantern.height', 'Panel height (mm)', 50, 250, shapeSet)] : null,
      !rect && L.size === 'custom' ? numberRow('lantern.side', 'Panel size (mm)', 60, 250, shapeSet) : null,
      note(`Each panel is ${sizeLabel(geo.W, geo.H)}. The whole lantern is ${Math.round(geo.footprint[0])} × ${Math.round(geo.footprint[1])} mm and ${Math.round(geo.totalHeight)} mm tall.`),
      geo.puckFits ? null : warn(`Your light (a ${geo.puckD} mm puck) is too wide for this lantern: the inside is ${Math.round(2 * geo.inner)} mm across. Use bigger panels, more sides or a smaller puck.`)),
    section('Style',
      choice('lantern.theme', [
        { value: 'plain', label: 'Plain', title: 'The lantern with one of the three tops' },
        { value: 'christmas', label: 'Christmas', title: 'A Christmas roof, a topper and trim pieces to glue on' },
      ], shapeSet),
      L.theme === 'christmas' ? christmasControls(geo) : topControls(geo)),
    fold('frame', 'Frame and fit', `${geo.P.toFixed(0)} mm pillars`,
      slider('lantern.pillar', 'Pillar thickness', 14, 24, 0.5, { fmt: (v) => mm(Math.max(+v, geo.P)), ...shapeSet, live: true }),
      geo.P > L.pillar + 0.01 ? note(`These ${geo.T.toFixed(1)} mm panels need pillars of at least ${geo.P.toFixed(1)} mm, so each edge sits 4 mm deep in its slot.`) : null,
      slider('lantern.baseH', 'Base height', 20, 50, 1, { fmt: mm, ...shapeSet }),
      slider('lantern.slotFit', 'Slot fit (extra room)', 0.1, 1.2, 0.05, { fmt: mm2, ...shapeSet, live: true }),
      slider('lantern.pegFit', 'Peg fit (extra room)', 0.05, 0.6, 0.05, { fmt: mm2, ...shapeSet }),
      note(`The slots are ${geo.sw.toFixed(1)} mm wide for ${geo.T.toFixed(1)} mm panels, and each edge goes ${geo.insert.toFixed(1)} mm in. Print the base and one pillar first to check the fit: too tight, add room; too loose, take some away.`)),
  ];
}

function topControls(geo) {
  const L = app.settings.lantern, t = geo.top;
  const max = t.style === 'pagoda' ? Math.floor(t.zA) : 80;
  const min = t.style === 'classic' ? Math.ceil(t.hF + t.bh + t.capH + 4) : t.style === 'pagoda' ? t.hF + 14 : t.hF + 3;
  return [
    caption('Top'),
    choice('lantern.top', optionsOf(LANTERN_TOPS, {
      classic: 'Crossed beams, posts with caps and an open lattice', pagoda: 'A sloped roof with eaves and vents', lid: 'A flat cap with vent holes',
    }), { group: 'shape', after: (v) => { L.topH = TOP_HEIGHTS[v]; } }),
    slider('lantern.topH', 'Top height', min, max, 1, { fmt: (v) => mm(Math.min(max, Math.max(min, v))), ...shapeSet }),
    slider('lantern.overhang', 'Overhang', 0, 30, 0.5, { fmt: mm, ...shapeSet, live: true }),
    t.style === 'pagoda' && L.overhang > 0 && t.ov === 0 ? warn('Eaves shorter than 3 mm are left off (too small to print well).') : null,
    t.style === 'pagoda' && t.ov > 0 && L.overhang > t.ov ? warn(`The pagoda's eaves reach out ${t.ov.toFixed(0)} mm at most, so they print without supports.`) : null,
    t.style === 'pagoda' ? note('A lower top leaves an opening at the peak that lets heat and light out.') : null,
  ];
}

/** Christmas: roof, topper, decoration, frame width, eaves and the preview's colours. */
function christmasControls(geo) {
  const L = app.settings.lantern, t = geo.top;
  const colors = (path, all) => choice(path, Object.entries(all).map(([k, hex]) => ({
    value: k, label: k[0].toUpperCase() + k.slice(1), style: `border-bottom: 3px solid #${hex.toString(16).padStart(6, '0')}`,
  })), { group: 'colour' });
  return [
    note('The lantern prints in your main colour. The trim prints flat in a second colour and glues on.'),
    caption('Roof'), choice('lantern.xRoof', optionsOf(ROOF_LABELS), shapeSet),
    caption('Topper'), choice('lantern.topper', optionsOf(TOPPER_LABELS), shapeSet),
    caption('Decoration'),
    choice('lantern.decor', optionsOf(DECOR_LABELS), { group: 'shape', after: (v) => { [L.bodyColor, L.trimColor] = DECOR_COLORS[v]; } }),
    slider('lantern.trimCover', 'Frame over the picture', 6, 25, 1, { fmt: mm, ...shapeSet, live: true }),
    note(`The frames cover the outer ${geo.xmas.cover.toFixed(0)} mm of each picture: keep faces and words away from the edges.`),
    slider('lantern.overhang', 'Eaves', 3, 30, 0.5, { fmt: mm, ...shapeSet, live: true }),
    note(`The roof is ${Math.round(t.height)} mm tall at ${Math.round((Math.atan(t.k) * 180) / Math.PI)} degrees${t.k > 0.6 ? ', a little steeper so the inside still prints without supports' : ''}.`),
    caption('Preview colours (choose your filaments in your slicer)'),
    colors('lantern.bodyColor', BODY_COLORS), colors('lantern.trimColor', TRIM_COLORS),
  ];
}

// ---------- Cylinder ----------
function cylinderSpecs() {
  const s = app.settings, cy = s.cylinder, shape = builtShape();
  return [
    section('Size',
      choice('cylinder.size', [...Object.entries(CYL_SIZES).map(([k, v]) => ({ value: k, label: v.label, title: `${v.d} × ${v.h} mm` })), { value: 'custom', label: 'Custom' }],
        { group: 'shape', after: (v) => { if (v === 'custom' && shape) { cy.diameter = shape.D; cy.height = shape.H; } } }),
      cy.size === 'custom' ? [numberRow('cylinder.diameter', 'Diameter (mm)', 60, 200, shapeSet), numberRow('cylinder.height', 'Height (mm)', 60, 250, shapeSet)] : null,
      shape ? note(`${Math.round(shape.D)} mm across and ${Math.round(shape.H)} mm tall. It has a ${shape.rim} mm plain rim at the top and a ${shape.band} mm plain band at the bottom that drops into the base.`) : null),
    section('Lid',
      choice('cylinder.lid', optionsOf(LID_STYLES, {
        none: 'Open at the top', solid: 'A flat cap', diamond: 'Criss-cross strips', honeycomb: 'Six-sided holes', snowflake: 'A snowflake in an open circle', holes: 'Rings of round holes',
      }), { group: 'base' }),
      (cy.lid || 'none') !== 'none' ? [
        slider('cylinder.lidFit', 'Lid fit (extra room)', 0, 0.6, 0.05, { fmt: mm2, group: 'base' }),
        note('The lid\'s short lip drops inside the top rim. Too tight? Add room. Too loose? Take some away.'),
      ] : null),
  ];
}

// ---------- Folded up: for every shape ----------
function wallFold() {
  const s = app.settings, out = s.reliefSide === 'outside', panel = isPanel();
  // The thickest wall also shapes the cube's edges, the lantern's slots and the cylinder's bands
  const group = isCube() || isLantern() || isCylinder() ? 'shape' : 'field';
  return fold('wall', 'Wall thickness', `${s.tMin.toFixed(1)} to ${s.tMax.toFixed(1)} mm`,
    slider('tMin', 'Thinnest (brightest)', 0.4, 2, 0.05, { fmt: mm2, map: (v) => Math.min(v, s.tMax - 0.5), live: true }),
    slider('tMax', 'Thickest (darkest)', 1.5, 5, 0.05, { fmt: mm2, map: (v) => Math.max(v, s.tMin + 0.5), group, live: true }),
    note('Typical for white PLA: 0.8 to 3.0 mm.'),
    isLantern() ? note('The picture detail faces out, toward the room; the smooth side faces the light.') : [
      caption('Picture detail on the'),
      choice('reliefSide', panel ? [{ value: 'inside', label: 'Back' }, { value: 'outside', label: 'Front' }] : [{ value: 'inside', label: 'Inside' }, { value: 'outside', label: 'Outside' }]),
      note(panel ? (out ? 'The picture and the frame face you, which usually looks crisper when lit. The back is flat.' : 'The front stays smooth; the picture and the frame are on the back.')
        : out ? `The picture detail faces you, which usually looks crisper when lit, but the outside is not smooth to the touch.${isCube() ? ' The top face keeps its detail inside, because it prints flat on the bed.' : ''}`
        : 'The outside stays smooth, like a real ball.'),
    ]);
}

function openingFold() {
  const s = app.settings;
  return fold('opening', 'Opening and collar', `${s.opening.diameter} mm`,
    slider('opening.diameter', 'Opening diameter', 20, Math.max(20, Math.min(90, maxOpening(s))), 0.5, { fmt: mm, ...shapeSet, live: true }),
    slider('opening.collarHeight', 'Collar height', 2, 15, 0.5, { fmt: mm, ...shapeSet }),
    slider('opening.collarWall', 'Collar wall', 1.2, 4, 0.1, { fmt: mm, ...shapeSet }),
    note('The collar drops into the base, and the light shines up through the opening.'));
}
