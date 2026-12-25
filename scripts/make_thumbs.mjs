// Makes the pictures on the Shape step (img/shapes/*.webp) by photographing the app's own preview.
// Run it again after changing how a shape looks. Needs Playwright (npm install --no-save playwright)
// and the app running: node server.js, then node scripts/make_thumbs.mjs [address]

import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = fileURLToPath(new URL('../img/shapes/', import.meta.url));
const W = 180, H = 156, SCALE = 4; // drawn bigger, then made smaller: smooth edges

// turn: degrees to the side, up: degrees from above, fill: how much of the picture the lamp takes
const LOOK = {
  basketball: {}, soccer: {}, baseball: {}, volleyball: {}, sphere: {}, moon: {},
  football: { fill: 1.05 },
  cube: { turn: 32, up: 24, fill: 0.88, photos: 5 }, panel: { turn: 16, up: 6, photos: 1 },
  lantern: { turn: 28, up: 12, fill: 0.86, photos: 4 }, cylinder: { up: 12, photos: 1, wide: true },
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', (e) => { throw e; });
await page.goto(process.argv[2] || 'http://localhost:5178/');
await page.waitForFunction(() => window.__litho?.field);
mkdirSync(OUT, { recursive: true });

/** Until the sharp picture and the real base are there. */
const settled = () => page.waitForFunction(() => {
  const a = window.__litho, v = window.__lithoPreview;
  return !a.dirty.shape && !a.dirty.field && !a.loadingPhotos && !v._drawing && a.baseKey && (a.settings.shape !== 'moon' || a.moonMap);
}, null, { timeout: 60000 });

for (const [key, look] of Object.entries(LOOK)) {
  await page.evaluate(async () => {
    // Nothing on the lamp, a bright glow and clear lines: these are seen at the size of a stamp
    const a = window.__litho, s = a.settings;
    a.step = 'shape'; s.photos.length = 0; a.images = {};
    s.photo.surround = 0.86;
    Object.assign(s.markings, { width: 5.5, darkness: 1 });
    s.moon.craters = 0.7; s.cube.border = 7;
  });
  await page.click('.step >> nth=0');
  await page.click(`[data-key="shape-${key === 'sphere' ? 'moon' : 'sphere'}"]`); // (so picking it always rebuilds)
  await page.waitForTimeout(100);
  await page.click(`[data-key="shape-${key}"]`);
  await settled();
  if (look.photos) {
    await page.evaluate(async ({ n, wide }) => {
      const scene = async (k) => { // hills, a sun and a tree
        const c = document.createElement('canvas'), w = c.width = wide ? 2400 : 1000, h = c.height = 1000, g = c.getContext('2d');
        const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#777'); sky.addColorStop(0.7, '#eee');
        g.fillStyle = sky; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 1000) {
          const dx = x + (k % 2) * 60;
          g.fillStyle = '#fff'; g.beginPath(); g.arc(dx + 700, 290, 120, 0, 7); g.fill();
          const hill = (pts, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - 200, h); for (const [px, py] of pts) g.lineTo(dx + px, py); g.lineTo(x + 1200, h); g.fill(); };
          hill([[-200, 760], [180, 360], [420, 640], [620, 480], [1200, 860]], '#666');
          hill([[-200, 900], [300, 730], [700, 800], [1200, 680]], '#222');
          g.fillStyle = '#111'; g.beginPath(); g.moveTo(dx + 250, 860); g.lineTo(dx + 340, 520); g.lineTo(dx + 430, 860); g.fill();
        }
        return new File([await new Promise((r) => c.toBlob(r, 'image/png'))], `scene${k}.png`, { type: 'image/png' });
      };
      await window.__lithoAddPhotos(await Promise.all(Array.from({ length: n }, (_, k) => scene(k))));
    }, { n: look.photos, wide: !!look.wide });
    await page.waitForTimeout(400);
    await settled();
  }
  const data = await page.evaluate(async ({ look, W, H, SCALE }) => {
    const v = window.__lithoPreview, { camera, renderer, scene, controls } = v;
    v.baseMat.color.setHex(0x6b5a55); // (dark on dark would not show this small)
    for (const m of [v.glowMat, v.collarGlow]) m.color.setRGB(1, 0.77, 0.46);
    v._floor.visible = v._pool.visible = false;
    scene.background.set(0x151117);
    renderer.setPixelRatio(1); renderer.setSize(W * SCALE, H * SCALE, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    const box = v._frameBox, tan = Math.tan((camera.fov * Math.PI) / 360), { turn = 0, up = 7, fill = 0.98 } = look;
    const dist = Math.max(box.h, (box.w * (turn ? 1.2 : 1)) / camera.aspect) / 2 / tan / fill + box.w / 2;
    const a = (turn * Math.PI) / 180, e = (up * Math.PI) / 180, t = controls.target;
    t.set(0, 0, v._aimZ);
    camera.position.set(Math.sin(a) * Math.cos(e) * dist, -Math.cos(a) * Math.cos(e) * dist, v._aimZ + Math.sin(e) * dist);
    camera.lookAt(t);
    renderer.render(scene, camera);
    let img = renderer.domElement;
    for (let k = SCALE / 2; k >= 1; k /= 2) { // half at a time, so the edges stay smooth
      const c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img = c;
    }
    v._floor.visible = v._pool.visible = true;
    const blob = await new Promise((r) => img.toBlob(r, 'image/webp', 0.86));
    v.resize();
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, { look, W, H, SCALE });
  writeFileSync(`${OUT}${key}.webp`, Buffer.from(data));
  console.log(key, data.length, 'bytes');
}
await browser.close();
