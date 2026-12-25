// Preview data (no Three.js): a light grid mesh of the outer surface plus a "glow" texture
// in (theta, s) space that shows how bright each spot will be when lit from below.

import { TWO_PI } from './shapes.js';

export const MU = 1.1; // light absorption of white PLA per mm (approx.)

/** Grid over (theta, s). Column NT duplicates column 0 so the texture wraps cleanly. */
export function buildPreviewGrid(field, NT = 360, NS = 180) {
  const cols = NT + 1, rows = NS + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const ev = {};
  for (let i = 0; i < rows; i++) {
    const s = i / NS;
    for (let j = 0; j < cols; j++) {
      field.eval((j / NT) * TWO_PI, s, ev);
      const v = i * cols + j;
      positions[v * 3] = ev.x; positions[v * 3 + 1] = ev.y; positions[v * 3 + 2] = ev.z;
      uvs[v * 2] = j / NT; uvs[v * 2 + 1] = s;
    }
  }
  const indices = new Uint32Array(NT * NS * 6);
  let o = 0;
  for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
    const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
    // outward-facing when viewed from outside (theta increases counter-clockwise from above)
    indices[o++] = a; indices[o++] = b; indices[o++] = d;
    indices[o++] = a; indices[o++] = d; indices[o++] = c;
  }
  return { positions, uvs, indices };
}

/**
 * Fills rows y0 up to y1 of the glow texture (data: RGBA8, width TW over theta, height TH over s),
 * so a big one can be drawn a slice at a time.
 * mode 'glow' = simulated backlight brightness; 'thickness' = grey map of wall thickness
 * (white = Thinnest, black = Thickest; carved and raised lines past Thickest stay black).
 */
export function fillGlowRows(data, field, settings, TW, TH, mode, y0, y1) {
  const ev = {};
  const { tMin, tMax } = settings;
  for (let y = y0; y < y1; y++) {
    const s = (y + 0.5) / TH;
    const rowFalloff = 1.12 - 0.3 * s; // the light sits below the ball
    for (let x = 0; x < TW; x++) {
      field.eval(((x + 0.5) / TW) * TWO_PI, s, ev);
      const wall = ev.t + ev.raise; // raised markings add to the total wall the light passes through
      // the cube reports how much light reaches each spot; balls use a simple top-to-bottom fade
      const falloff = ev.light != null ? Math.min(1.6, ev.light) : rowFalloff;
      let g;
      if (mode === 'thickness') {
        // Same greys as the Photo panel's grey map: white = Thinnest, black = Thickest (or more)
        const v = 1 - (wall - tMin) / (tMax - tMin);
        g = Math.round(255 * Math.min(1, Math.max(0, v)));
      } else {
        const v = Math.exp(-MU * (wall - tMin)) * falloff;
        g = Math.round(255 * Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2));
      }
      const o = (y * TW + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = g; data[o + 3] = 255;
    }
  }
}
