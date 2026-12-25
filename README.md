# Lithophane Lamp Creator

Turn photos into 3D-printable lithophane lamps (STL): balls (basketball, soccer, football,
baseball/softball, volleyball, plain), a Moon, a cube with a photo on each side, flat panels, a
cylinder with a wide photo wrapped round it, or a lantern of 3 to 6 panels in a frame, plus a matching base for an LED puck, an LED strip or a bulb. Everything runs in your browser;
photos never leave your computer. Works on desktop, tablet and phone.

See [APP-SPEC.md](APP-SPEC.md) for the full specification.

## Use it online
Open **<https://roncarroll96-max.github.io/LithophaneLampCreator/>** on a computer, tablet or phone.
Nothing to install, and your photos stay on your device.

## Run it on this PC
Double-click **start.bat**. It starts a tiny local web server and opens
<http://localhost:5178> in your browser. Close the black window to stop it.
(Needs Node.js, free from nodejs.org.)

## How to use
The app takes you through seven steps. **Next** and **Back** at the bottom lead the way; the numbers along the
top jump straight to any step. Every step starts with settings that work, so change only what you want.

1. **Shape**: pick one from the pictures: basketball, soccer ball, football, baseball, volleyball, Moon, plain sphere,
   cube, flat panel, lantern or cylinder. You can change it later: your photos and text come along to the same places,
   and going back to an earlier shape puts everything back as it was.
2. **Specs**: the size and options of that shape. Wall thickness, the opening and other fine details are folded up at
   the bottom.
   - **Balls**: Small 100 / Medium 150 / Large 200 mm or your own size (footballs 160 × 100 / 240 × 150 / 280 × 175 mm,
     and tips from oval to pointed). The **Moon** can be Moon only or Photo + Moon, with crater depth and turning.
   - **Cube**: size, edge rounding and the plain border round each photo.
   - **Flat panel**: rectangle (match the photo, 4×6, 5×7, 8×10 in or custom), square, circle or heart; a curve; a raised
     frame; optional feet.
   - **Lantern**: 3 to 6 sides, the panel size, and the top (standard roof, pagoda roof or simple lid). The **Christmas**
     style has a low or two-tier roof, a ring or star on top, and flat trim pieces (side frames, base strips,
     snowflakes or holly) to print in a second colour and glue on. Pillars, slots and pegs are under "Frame and fit".
   - **Cylinder**: Small, Medium, Large or custom, and a **lid** if you like (solid, diamond lattice, honeycomb,
     snowflake or round holes).
   - **Picture detail on the** (under Wall thickness) puts the picture's bumps outside (facing you, often crisper when
     lit; the default) or inside (smooth ball); on a panel, front or back.
3. **Photo**: choose one or more photos, or drop them anywhere on the page. Light and dark are adjusted automatically.
   A ball or cube takes up to 6 (front, back, left, right, top, and one more), a lantern one for each side, a panel up to 6
   as a collage, and a cylinder one wide photo all the way round or up to 4 side by side. Pick each photo's place from
   the list next to its name; change, copy, hide or remove it there too.
4. **Adjust**: for each photo its position, size and which part shows (or just drag it on the lamp), light and dark, and
   its edges. A cut-out photo (transparent background, e.g. from your phone's "lift subject") also gets a
   **Background**: blend in, bright or dark.
5. **Extras**, all optional: **Lines** (a ball's lines: carved, raised or off, width, turning), **Text** (names, numbers or
   dates: click the lamp to place them) and **Plain areas** (how bright the lamp glows without a photo, and on panels,
   lanterns and cylinders a pattern: diamond lattice, honeycomb, wood grain or stars and snowflakes).
6. **Base**: choose the light (LED puck, LED strip on a riser, or bulb socket) and enter its size. A puck can sit in a
   **tray** (the default: it lifts with the lamp) or stand on the table in the open bottom. Under a ball or the cube the
   tray is a separate **bottom cover** that presses into the base. A flat panel has its own choices: an
   **enclosed box** with your puck on the back (the default), a light box with an LED strip, a slot stand or none.
7. **Export**: the orange button saves **one 3MF file with every part in it**, each named and turned for printing; in your
   slicer, press Arrange to place them. Or save each part as its own STL. Pick the picture detail (each choice shows the
   largest its file can be) and see whether every part fits your printer.

Then print: balls with the opening down and slicer supports for the curve just above the collar; everything else without
supports (the app says how for each part).

Above the preview, **Thickness** shows the walls as a grey map: point at the lamp to read the thickness in mm. In the
**Lit** view the dots change the colour of the light (only in the preview).

**Print tips** (link in the header, also in the Export step) opens a page of slicer
settings that generally work well: 100% sparse infill, 3 to 4 wall loops, layer height, seam,
supports, how each file goes on the bed, the base, and troubleshooting.

Work is auto-saved in the browser. **Save project** downloads a `.lithoproj` file
(photos + settings) you can reopen later or send to someone. Both carry on at the step where you left off.

## For developers
- Plain HTML + JavaScript modules, no build step. Three.js is vendored in `vendor/three` and the
  text fonts (SIL Open Font License) in `vendor/fonts` (refresh both with `npm install && npm run vendor`).
- `js/core/` has no browser dependencies (shapes, lithophane field, mesh, STL) and is shared
  by the page, the export Web Worker and the tests. `core/flow.js` holds the steps and their order, `core/placement.js`
  where photos and text go on each shape.
- The page: `js/main.js` starts it and draws the open step from `js/steps/` (one file per step, built from the controls in
  `js/ui.js`); `js/app.js` holds the state; `js/photos.js`, `js/build.js`, `js/view.js`, `js/exporting.js` and
  `js/projects.js` do the work.
- The pictures on the Shape step (`img/shapes/`) are photos of the app's own preview: `node scripts/make_thumbs.mjs`
  makes them again (it needs Playwright and the app running).
- `npm test` runs the tests (watertight shells, sizes, thickness range, STL format, the steps, where photos go).
- To host: upload the folder (without `node_modules`) to any static host.
