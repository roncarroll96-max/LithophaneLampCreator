// Step 6: the light, and the base that holds it.

import { app, builtShape, isPanel, isLantern, isCylinder, isCube, where } from '../app.js';
import { section, fold, note, warn, caption, slider, choice, optionsOf, checkbox, numberRow, mm, mm2, pct } from '../ui.js';
import { SOCKETS, PANEL_BASE_KINDS, panelBaseKind } from '../core/base.js';
import { collarDims } from '../core/settings.js';
import { panelEdgeThickness } from '../core/panel.js';
import { lanternGeometry } from '../core/lantern.js';
import { partFiles } from '../exporting.js';
import { fitLine } from './export.js';

export function baseStep() {
  return isLantern() ? lanternLight() : isPanel() ? panelBase() : lampBase();
}

const puckSize = () => [
  numberRow('base.puckD', 'Puck diameter (mm)', 30, 160, { step: 0.5 }),
  numberRow('base.puckH', 'Puck height (mm)', 5, 60, { step: 0.5 }),
];
const FIT_TIP = 'Too tight? Add room. Too loose? Take some away.';

function evenGlow(why) {
  return section('Even glow',
    checkbox('evenGlow.on', 'Thinner plastic farther from the light', { group: 'field' }),
    app.settings.evenGlow.on ? slider('evenGlow.strength', 'Strength', 0, 1, 0.01, { fmt: pct }) : null,
    note(why));
}

/** The wall round the puck, its cable and the plug on it. */
function trayFold() {
  const b = app.settings.base;
  return fold('tray', 'Puck tray and cable', `${b.cableD} mm cable`,
    slider('base.rimH', 'Wall round the puck', 2, 15, 0.5, { fmt: mm }),
    numberRow('base.cableD', 'Cable thickness (mm)', 1.5, 10, { step: 0.5 }),
    slider('base.cableHoleH', 'Cable hole height', Math.max(2, b.cableD + 0.5), 20, 0.5, { fmt: mm, live: true }),
    numberRow('base.plugW', 'Plug width (mm)', 4, 40, { step: 0.5 }),
    numberRow('base.plugH', 'Plug height (mm)', 4, 40, { step: 0.5 }),
    note(`Thread the plug (the biggest part on the cable) down through the ${(b.plugW + 1).toFixed(1)} × ${(b.plugH + 1).toFixed(1)} mm hole in the tray's floor, then press the cable into the channel underneath. Only a ${(b.cableD + 1).toFixed(1)} × ${(+b.cableHoleH).toFixed(1)} mm hole shows at the back.`));
}
const notch = () => [
  slider('base.cableW', 'Cable notch width', 4, 30, 0.5, { fmt: mm }),
  slider('base.cableH', 'Cable notch height', 3, 20, 0.5, { fmt: mm }),
];

/** What the base comes to, and whether it fits the printer. */
function result(text, ...more) {
  const part = partFiles().find((p) => p.id === 'base');
  return app.baseInfo ? section('Your base', note(text), part?.size ? fitLine(part.size, part.diag) : null, ...more) : null;
}

// ---------- Balls, cube and cylinder ----------
function lampBase() {
  const b = app.settings.base, info = app.baseInfo, cyl = isCylinder(), shape = builtShape();
  const inside = Math.round((cyl && shape ? shape.collar : collarDims(app.settings)).ri * 2); // what the light has to pass through
  const kinds = {
    puck: () => [
      ...puckSize(), note('Measure your puck with calipers. The base leaves a little room round it.'),
      choice('base.puckHold', [
        { value: 'tray', label: 'In a tray', title: 'The puck lifts with the lamp' },
        { value: 'hole', label: 'Open bottom', title: 'The puck goes in from below and stays on the table when you lift the lamp' },
      ]),
      note(b.puckHold !== 'tray' ? 'The puck stays on the table when you lift the lamp.'
        : info?.tray === 'cover' ? `The puck can't pass through the ${inside} mm opening, so it sits in a bottom cover that presses into the base (one more part to print).`
        : `The puck lifts with the lamp. It drops in from above, through the ${cyl ? 'cylinder' : 'opening'}.`),
    ],
    strip: () => [
      slider('base.riserD', 'Riser diameter', 16, Math.max(16, Math.floor(inside - 3)), 0.5, { fmt: mm }),
      slider('base.riserH', 'Riser height', 0, 200, 1, { fmt: (v) => (+v > 0 ? mm(v) : 'Auto (middle of the lamp)') }),
      note('Wrap the LED strip round the riser. Its wire goes in through the hole near the top and down to the notch.'),
      info?.riserLimited ? warn(`The riser was kept ${info.riserHeight.toFixed(0)} mm tall so it stays inside the lamp.`) : null,
    ],
    bulb: () => [
      choice('base.socket', Object.entries(SOCKETS).map(([value, v]) => ({ value, label: v.label }))),
      note(`The socket screws onto a 1/8" threaded lamp nipple through the top. The bulb must fit through the ${inside} mm ${cyl ? 'inside of the cylinder' : 'opening'}.`),
      info?.socketFits === false ? warn('This socket is wider than the opening. Use a smaller socket, or a bigger opening under Specs.') : null,
    ],
  };
  const tray = b.light === 'puck' && b.puckHold === 'tray';
  return [
    section('Light',
      choice('base.light', [
        { value: 'puck', label: 'LED puck', title: 'Sits inside the base and shines up through the opening' },
        { value: 'strip', label: 'LED strip on a riser', title: 'A hollow post rises into the lamp; the strip wraps round it' },
        { value: 'bulb', label: 'Bulb socket', title: 'Holds an E12 or E26 lamp socket' },
      ]),
      ...(kinds[b.light] || kinds.puck)()),
    isCube() || cyl ? evenGlow('The light sits low, so the top gets the least of it. This evens that out.') : null,
    tray ? trayFold() : null,
    fold('basefit', 'Base shape and fit', `${b.clearance.toFixed(2)} mm room`,
      slider('base.clearance', cyl ? 'Seat fit (extra room)' : 'Collar fit (extra room)', 0.1, 1.2, 0.05, { fmt: mm2 }), note(FIT_TIP),
      info?.tray === 'cover' ? [slider('base.coverFit', 'Bottom cover fit (extra room)', 0, 0.6, 0.05, { fmt: mm2 }), note(FIT_TIP)] : null,
      caption('Base shape'),
      choice('base.shape', [{ value: 'auto', label: 'Match the lamp', title: 'Round under balls, square under the cube' }, { value: 'round', label: 'Round' }, { value: 'square', label: 'Square' }]),
      slider('base.extra', 'Extra width', 0, 40, 1, { fmt: mm }),
      tray ? null : notch()),
    info ? result(`${info.width.toFixed(0)} mm ${info.square ? 'square' : 'across'} and ${info.height.toFixed(0)} mm tall${info.riserHeight ? `, with a ${info.riserHeight.toFixed(0)} mm riser` : ''}.`) : null,
  ];
}

// ---------- Flat panel ----------
const PANEL_BASE_ABOUT = {
  enclosure: 'A closed box the panel slides into from the top, with your LED puck on the back facing it.',
  lightbox: 'A base with an LED strip inside that lights the panel from behind.',
  stand: 'A small stand with a slot and no light, for a window or with a lamp behind it.',
  none: 'Just the panel: on its own feet (under Specs), in a window or in a frame.',
};

function panelBase() {
  const s = app.settings, info = app.baseInfo, kind = panelBaseKind(s), edge = panelEdgeThickness(s);
  const slotNote = note(`The slot is ${(edge + s.base.clearance).toFixed(1)} mm wide for a ${edge.toFixed(1)} mm panel edge. ${FIT_TIP}`);
  const slot = slider('base.clearance', 'Slot fit (extra room)', 0.1, 1.2, 0.05, { fmt: mm2, live: true });
  const box = info?.box;
  return [
    section('Base',
      choice('base.panelKind', optionsOf(PANEL_BASE_KINDS)), note(PANEL_BASE_ABOUT[kind]),
      kind !== 'none' && s.panel.feet ? warn('Turn the panel\'s feet off under Specs: they won\'t fit the slot.') : null,
      box && info.curved ? warn('The box holds a flat panel. Set Curve to Flat under Specs, or choose another base.') : null,
      box && !info.puckFits ? warn(`This puck is too big for this panel's box: the inside is ${Math.round(info.inside)} mm across. Use a bigger panel, a smaller puck or another base.`) : null),
    kind === 'enclosure' ? section('Light: LED puck', ...puckSize(),
      numberRow('base.cableD', 'Cable thickness (mm)', 1.5, 10, { step: 0.5 }),
      slider('base.boxDepth', 'Puck to panel', 0, 120, 1, { fmt: (v) => (+v > 0 ? mm(v) : `Auto${info?.dist ? ` (${Math.round(info.dist)} mm)` : ''}`) }),
      note('Farther gives a more even glow but a deeper box. The cable leaves at the bottom of the back.')) : null,
    kind === 'lightbox' ? section('Light: LED strip',
      slider('base.stripW', 'LED strip width', 5, 20, 0.5, { fmt: mm }),
      note('Stick the strip on the leaning floor of the trough behind the slot. A 10 mm USB strip works well.')) : null,
    kind === 'enclosure' || kind === 'lightbox' ? evenGlow('Evens out the picture where less light reaches it.') : null,
    kind === 'enclosure' ? fold('basefit', 'Box and fit', `${s.base.boxCover} mm frame`,
      slider('base.boxCover', 'Frame over the picture', 2, 20, 0.5, { fmt: mm }), slot, slotNote,
      slider('base.coverFit', 'Back fit (extra room)', 0, 0.6, 0.05, { fmt: mm2 }),
      note('Too tight to press the back on? Add room. Falls off? Take some away.'))
      : kind !== 'none' ? fold('basefit', 'Size and fit', `${s.base.clearance.toFixed(2)} mm room`,
        slot, slotNote, slider('base.extra', 'Extra width', 0, 40, 1, { fmt: mm }),
        kind === 'lightbox' ? slider('base.cableW', 'Cable notch width', 4, 30, 0.5, { fmt: mm }) : null) : null,
    kind === 'none' || !info ? null : result(box
      ? `${info.width.toFixed(0)} mm wide, ${info.height.toFixed(0)} mm tall and ${info.depth.toFixed(0)} mm deep. The back is a separate part that presses on.`
      : `${info.width.toFixed(0)} × ${info.depth.toFixed(0)} mm and ${info.height.toFixed(0)} mm tall. The panel sits ${info.slotDepth} mm deep in the slot.`),
  ];
}

// ---------- Lantern ----------
function lanternLight() {
  const geo = lanternGeometry(app.settings);
  return [
    section('Light: LED puck', ...puckSize(), note('Measure your puck with calipers.'),
      geo.puckFits ? null : warn(`This puck is too wide for the lantern: the inside is ${Math.round(2 * geo.inner)} mm across. Use a smaller puck, or bigger panels under Specs.`),
      choice('base.puckHold', [
        { value: 'tray', label: 'In a tray', title: 'A closed floor: the puck lifts with the lantern' },
        { value: 'hole', label: 'Hole in the floor', title: 'The puck stands on the table in a round hole' },
      ]),
      note(geo.tray ? 'It sits on the base\'s closed floor, so it lifts with the lantern.'
        : 'It stands on the table in the round hole. Lift the lantern off to switch it on or change its batteries.')),
    evenGlow('The puck sits low in the middle, so the bottoms of the panels get the most light. This evens that out.'),
    geo.tray ? trayFold() : fold('tray', 'Cable notch', `${app.settings.base.cableW} × ${app.settings.base.cableH} mm`, notch(), note('A USB puck\'s cable leaves through it at the back.')),
    note(`The base is part of the lantern's frame: ${Math.round(geo.baseSize[0])} × ${Math.round(geo.baseSize[1])} mm and ${geo.hB.toFixed(0)} mm tall. Its height is under Specs.`),
  ];
}
