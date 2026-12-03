import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { loadManifest, groupChildren } from '../../src/resources/assets.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const html = `<!doctype html><meta charset="utf-8">
<style>body{margin:0}#host{position:relative;width:240px;height:400px}</style>
<div id="host"></div><script type="module">
import { mountMiniGame } from '/src/minigames/view.js';
import { MiniGameSession } from '/src/minigames/session.js';
import { loadManifest, groupChildren } from '/src/resources/assets.js';
import { createBitmapFont } from '/src/render/font.js';
import { createGestureGate, installHostGestureBoundary } from '/src/ui/gesture-gate.js';
const manifest = loadManifest(await (await fetch('/assets/manifest.json')).json());
const font = createBitmapFont(await (await fetch('/assets/font.json')).json());
const params = new URLSearchParams(location.search);
const id = Number(params.get('id'));
const sprites = id < 2 ? (await (await fetch('/assets/sprites.json')).json()).sprites : [];
const jobs = new Map(); let next = 0;
const state = window.s14 = { time: 2000, events: [], frameCount: 0, imageCost: 0, pictureDraws: 0, popupGlyphs: 0 };
const draw = CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage = function(...args) {
  if (this.canvas === state.handle?.currentCanvas()
      && args.length === 3 && args[1] >= 60 && args[1] < 180 && args[2] >= 126 && args[2] < 240) {
    state.pictureDraws++;
    if (state.imageCost) {
      state.events.push({ kind: 'image', time: state.time, x: args[1], y: args[2] });
      state.time += state.imageCost;
    }
  }
  return draw.apply(this, args);
};
state.session = new MiniGameSession({ id });
state.assets = {
  groupChildren: name => groupChildren(manifest, name),
  sprite: name => sprites.find(entry => entry.name === name),
  font: { ...font, drawGlyph(...args) { state.popupGlyphs++; return font.drawGlyph(...args); } },
};
if (params.get('timer') === 'deferred') {
  state.assets.timerStripReady = new Promise(resolve => {
    state.releaseTimer = async () => {
      const image = new Image();
      image.src = groupChildren(manifest, 'i/_IMG_TN')[0].src;
      await image.decode();
      state.assets.timerStrip = image;
      resolve(image);
    };
  });
}
// Optional: reproduce the real app's shared pack-1 gesture boundary
// (src/app.js bindPackHostInput: installHostGestureBoundary on document with
// the SAME gate mountMiniGame receives). Without it the view owns a private
// gate, which hides the app-level admission of non-canvas DOM owners.
let sharedGesture = null;
if (params.get('shared') === '1') {
  sharedGesture = createGestureGate();
  installHostGestureBoundary({
    owner: document, gesture: sharedGesture,
    isLive: () => Boolean(state.handle) && !state.handle.controller.destroyed
      && !state.handle.controller.finished,
    point: event => {
      const host = document.querySelector('#host').getBoundingClientRect();
      if (!(host.width > 0) || !(host.height > 0)) return null;
      return {
        x: Math.min(239, Math.max(0, Math.floor(((event.clientX - host.left) * 240) / host.width))),
        y: Math.min(399, Math.max(0, Math.floor(((event.clientY - host.top) * 400) / host.height))),
      };
    },
    release: entry => { try { state.handle?.controller?.deliverTouchUp?.(entry.id); } catch { /* closed */ } },
  });
}
state.handle = mountMiniGame(document.querySelector('#host'), {
  session: state.session, assets: state.assets,
  gesture: sharedGesture ?? undefined,
  nativeKeyRender: params.get('native') !== 'false',
  nativeDryerInput: id === 1 && params.get('native') !== 'false',
  now: () => state.time,
  scheduler: { requestFrame(fn) { jobs.set(++next, fn); return next; }, cancelFrame(n) { jobs.delete(n); } },
  onFrame: () => state.frameCount++,
  onTimerPause: paused => { state.events.push({ kind: 'pause', paused, time: state.time }); state.onTimerPause?.(paused); },
  timerRemainingMs: () => { state.events.push({ kind: 'timer', time: state.time }); return state.timerRemainingMs?.() ?? 60000; },
});
state.frame = (time = state.time) => {
  state.time = time; const due = [...jobs.values()]; jobs.clear();
  for (const fn of due) fn(time);
  return state.session.snapshot();
};
state.snapshot = () => state.session.snapshot();
state.ready = true;
</script>`;

export async function createS14Browser() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html); return; }
      const rel = url.pathname.startsWith('/assets/') ? `public${url.pathname}` : url.pathname.slice(1);
      const file = path.resolve(root, rel);
      if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
      const bytes = await readFile(file);
      res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.json') ? 'application/json' : 'image/png');
      res.end(bytes);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try { browser = await chromium.launch({ channel: 'chrome', headless: true }); }
  catch (error) { await new Promise(resolve => server.close(resolve)); throw error; }
  return {
    async game(id, options = {}) {
      const page = await browser.newPage({ viewport: { width: 240, height: 400 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      let release = () => {};
      try {
        if (options.holdImages || options.holdRecord) {
          const barrier = new Promise(resolve => { release = resolve; });
          const manifest = loadManifest(JSON.parse(await readFile(path.join(root, 'public/assets/manifest.json'), 'utf8')));
          const held = options.holdRecord
            ? new Set(groupChildren(manifest, options.holdRecord).map(item => new URL(item.src, 'http://localhost').pathname)) : null;
          await page.route('**/assets/images/**', async route => {
            if (!held || held.has(new URL(route.request().url()).pathname)) await barrier;
            await route.continue();
          });
        }
        await page.goto(`http://127.0.0.1:${server.address().port}/?id=${id}&native=${options.native !== false}&timer=${options.holdTimer ? 'deferred' : ''}&shared=${options.sharedGesture ? '1' : ''}`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.s14?.ready);
        if (!options.holdImages && !options.holdRecord) await page.waitForLoadState('networkidle');
        return { page, errors, release, async close() { release(); await page.close(); } };
      } catch (error) {
        release();
        await page.close().catch(() => {});
        throw error;
      }
    },
    async close() { await browser.close(); await new Promise(resolve => server.close(resolve)); },
  };
}
