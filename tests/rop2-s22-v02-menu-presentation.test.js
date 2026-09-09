/** S22-V02: a cold notebook's first frame reaches the LCD before the queued CLR.
 *
 * Native (`libroomofprey2.arm32`):
 *  - timerCB @0x68c60 is one synchronous callback: MainFrame_Process
 *    @0x68c80, MainFrame_Render @0x68c84, then CUSTOM_grpFlushLcd @0x68cb0
 *    (and CheckPlayBGM/CheckAndPlayEffect @0x68cb4/@0x68cb8).
 *  - GameFrame_KeyProc's CLR arm @0x44ec4 pauses both clocks and calls
 *    GameMenu_OnMsgOpen(-1) @0x4504c; the MainFrame_Render of that same
 *    callback dispatches the freshly installed owner's Render, and
 *    GameMenu_Render @0x49918 unconditionally paints drawBack @0x47fd4,
 *    drawTitleIcon @0x47a9c and drawCancel @0x4738c before its touch tail.
 *  - MainActivity$GameSurface.queueKey @0x3d1d4 only posts a runnable through
 *    GLSurfaceView.queueEvent; the queued second CLR cannot run inside the
 *    opening callback, and the completed notebook raster is LCD-flushed
 *    before it is delivered.
 *
 * The port composes the cold notebook on the working Canvas and releases the
 * deferred inputs. The physical presentation is a separate step
 * (renderer.present -> Texture2D update 0x817e4); if it is not performed in
 * that owning Process/Render/flush sequence, the queued CLR closes GameMenu
 * and the next scheduled frame overwrites the working canvas with the room,
 * so no complete notebook raster is ever displayed. This test drives the real
 * browser app: the production title flow starts a new game, the production
 * key listener opens the notebook while its menu-only art is still loading,
 * a second CLR is parked, and the page's own WebGL calls are observed to
 * prove the completed raster is uploaded/drawn before the CLR closes it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const PUB = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets2/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && urlPath.endsWith('.js')) return join(ROOT, urlPath.slice(1));
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

function chromePath() {
  return [process.env.ROP_CHROME, process.env.QA_HEADLESS_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe']
    .find((path) => path && existsSync(path));
}

function locatePack2Elf(root) {
  const rel = join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = join(root, rel);
  if (existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = join(root, common.stdout.trim(), '..', rel);
    if (existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

/** Menu-only art: `i/IMG_GM_T` images no other manifest record reuses.
 *  i/IMG_M_SUB shares 13 of them and is loaded by the title's host art, so
 *  only the unique ones are held; the title splash and the room then load
 *  normally while GameMenu_LoadRes's bank stays in flight. */
function menuOnlyArtUrls(root) {
  const manifest = JSON.parse(readFileSync(join(root, 'public', 'assets2', 'manifest.json'), 'utf8'));
  const record = manifest.records.find((r) => r.name === 'i/IMG_GM_T');
  assert.ok(record, 'i/IMG_GM_T is the GameMenu title bank (GameMenu_LoadRes 0x4a17c)');
  const owners = new Map();
  for (const r of manifest.records) {
    for (const id of r.imageIds ?? []) {
      if (!owners.has(id)) owners.set(id, []);
      owners.get(id).push(r.name);
    }
  }
  const byId = new Map(manifest.images.map((i) => [i.id, i]));
  const urls = [];
  for (const id of record.imageIds ?? []) {
    if ((owners.get(id) ?? []).some((name) => name !== 'i/IMG_GM_T')) continue;
    const image = byId.get(id);
    if (image) urls.push(image.src);
  }
  assert.ok(urls.length > 0, 'i/IMG_GM_T has menu-only images to hold');
  return urls;
}

test('S22-V02 cold notebook frame is uploaded/drawn before the parked CLR closes it', { timeout: 360_000 }, async () => {
  const binPath = locatePack2Elf(ROOT);
  if (existsSync(binPath)) {
    const buf = readFileSync(binPath);
    // timerCB @0x68c60: Process 0x68c80, Render 0x68c84, LCD flush 0x68cb0.
    assert.equal(buf.readUInt32LE(0x68c80), 0xebffccc5, '0x68c80: bl MainFrame_Process');
    assert.equal(buf.readUInt32LE(0x68c84), 0xebffcae0, '0x68c84: bl MainFrame_Render');
    assert.equal(buf.readUInt32LE(0x68cb0), 0xebff08d8, '0x68cb0: bl CUSTOM_grpFlushLcd');
    // GameMenu_Render @0x49918 opens with drawBack 0x47fd4.
    assert.equal(buf.readUInt32LE(0x4991c), 0xebfff9ac, '0x4991c: bl GameMenu_drawBack');
    // GameFrame_KeyProc CLR arm @0x44ec4 -> GameMenu_OnMsgOpen(-1) @0x4504c.
    assert.equal(buf.readUInt32LE(0x44ec4), 0xe3a00001, '0x44ec4: mov r0,#1 (TimerPause)');
    assert.equal(buf.readUInt32LE(0x4504c), 0xeb0013e8, '0x4504c: bl GameMenu_OnMsgOpen');
  }

  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome)');
  const { chromium } = await import('playwright-core');
  const heldUrls = menuOnlyArtUrls(ROOT);
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 384, height: 642 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript((heldList) => {
      const probe = globalThis.__s22v02 = {
        held: [], hold: true, uploads: [], draws: [], closedAt: null, sawOpen: false,
      };
      const heldSet = new Set(heldList);
      // A cold GameMenu_LoadRes is a slow browser image request. Defer only the
      // Image src assignment of the menu-only bank; every other request and
      // the room/title art load normally. Releasing runs the production
      // renderer.loadImage -> onload path unchanged.
      const srcDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          let pathname = null;
          try { pathname = new URL(String(value), location.href).pathname; } catch { pathname = null; }
          if (probe.hold && pathname && heldSet.has(pathname)) {
            probe.held.push({ img: this, value: String(value) });
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      probe.release = () => {
        probe.hold = false;
        const queued = probe.held.splice(0);
        for (const { img, value } of queued) srcDesc.set.call(img, value);
        return queued.length;
      };
      // Observe the production presenter's physical calls on the pack-2
      // GL_NEAREST surface (Texture2D update 0x817e4). The dataset flags name
      // the frame the working canvas held at that instant: rop2Menu 'open'
      // plus a published rop2MenuPaint audit is a completed notebook raster.
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const isRop2 = (gl) => gl?.canvas?.dataset?.rop2Presentation === 'nearest';
      const gameDataset = () => document.getElementById('game')?.dataset ?? {};
      const frameState = () => {
        const d = gameDataset();
        return { menu: d.rop2Menu ?? null, paint: d.rop2MenuPaint ? 1 : 0 };
      };
      const texSub = proto.texSubImage2D;
      proto.texSubImage2D = function (...args) {
        if (isRop2(this)) probe.uploads.push(frameState());
        return texSub.apply(this, args);
      };
      const draw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        if (isRop2(this)) probe.draws.push(frameState());
        return draw.apply(this, args);
      };
      const watch = (canvas) => {
        const d = canvas.dataset ?? {};
        if (d.rop2Menu === 'open') probe.sawOpen = true;
        if (probe.sawOpen && d.rop2Menu === 'closed' && probe.closedAt === null) {
          probe.closedAt = { uploads: probe.uploads.length, draws: probe.draws.length };
        }
      };
      const attach = () => {
        const canvas = document.getElementById('game');
        if (!canvas) return false;
        new MutationObserver(() => watch(canvas)).observe(canvas, { attributes: true });
        return true;
      };
      if (!attach()) document.addEventListener('DOMContentLoaded', attach, { once: true });
    }, heldUrls);

    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/?game=2`, { waitUntil: 'domcontentloaded' });
    // GameInfo 71 + logo 42 + title intro: the boot splash needs the host art.
    await page.waitForFunction(() => document.getElementById('game')?.dataset?.rop2TitlePhase === 'title', null, { timeout: 150_000 });

    const state = () => page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      return {
        phase: d.rop2TitlePhase ?? null,
        wait: d.rop2State ?? null,
        menu: d.rop2Menu ?? null,
        paint: Boolean(d.rop2MenuPaint),
        soft: d.rop2SoftkeyTap ?? null,
      };
    });

    // Production title flow: any key leaves Title_KeyPressed for the main
    // menu, OK on row 0 opens StartMenu, OK on its first row starts the new
    // game. Then every Enter advances the shipped opening (dialogue/popup/
    // delay/select) until the room idles.
    let started = false;
    for (let i = 0; i < 600 && !started; i += 1) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(120);
      const st = await state();
      if (st.wait === 'idle') started = true;
    }
    assert.ok(started, 'the shipped new game reached room idle');
    // Let the room banner/camera gate open (GameFrame_KeyProc @0x44d84 waits
    // for Map_getCameraState 0 and the em[0x370] banner bit).
    await page.waitForTimeout(6000);

    // First CLR: latch the key, let the production frame owner run
    // GameFrame_KeyProc, then release it. Repeat until the camera/banner gate
    // admits it; the menu must install while its art is still held.
    let opened = false;
    for (let i = 0; i < 20 && !opened; i += 1) {
      await page.keyboard.down('Escape');
      await page.waitForTimeout(300);
      await page.keyboard.up('Escape');
      await page.waitForTimeout(400);
      opened = (await state()).menu === 'open';
    }
    assert.ok(opened, 'the first CLR installed GameMenu');
    const cold = await page.evaluate(() => ({
      held: globalThis.__s22v02.held.length,
      paint: Boolean(document.getElementById('game')?.dataset?.rop2MenuPaint),
    }));
    assert.ok(cold.held > 0, 'GameMenu_LoadRes art is still in flight (cold open)');
    assert.equal(cold.paint, false, 'no notebook frame has painted yet');

    // The second CLR arrives during the cold art fetch: it is parked behind
    // the opening frame (the GL FIFO cannot deliver it inside the callback).
    await page.keyboard.down('Escape');
    await page.waitForTimeout(250);
    await page.keyboard.up('Escape');
    await page.waitForTimeout(150);
    const parked = await state();
    assert.equal(parked.menu, 'open', 'the parked CLR has not closed the notebook yet');
    assert.equal(parked.soft, 'key:CLR:defer-menu-first-frame');

    // Freeze the scheduled pump so only the owning cold-open continuation can
    // present the first frame; the release below is the art request finishing.
    await page.evaluate(() => { globalThis.requestAnimationFrame = () => 0; });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const p = globalThis.__s22v02;
      p.uploads.length = 0;
      p.draws.length = 0;
      p.closedAt = null;
    });
    const released = await page.evaluate(() => globalThis.__s22v02.release());
    assert.ok(released > 0, 'the held menu art request completes');

    await page.waitForFunction(() => document.getElementById('game')?.dataset?.rop2Menu === 'closed', null, { timeout: 30_000 });
    const observed = await page.evaluate(() => ({
      uploads: globalThis.__s22v02.uploads,
      draws: globalThis.__s22v02.draws,
      closedAt: globalThis.__s22v02.closedAt,
      soft: document.getElementById('game')?.dataset?.rop2SoftkeyTap ?? null,
    }));

    // The physical upload of the completed notebook raster, and the GL draw
    // that presents it, both happen while GameMenu is still the open owner
    // and the menu paint audit is published.
    const menuUpload = observed.uploads.findIndex((u) => u.menu === 'open' && u.paint === 1);
    assert.notEqual(menuUpload, -1,
      'a completed notebook raster is uploaded while GameMenu is open');
    const menuDraw = observed.draws.findIndex((d) => d.menu === 'open' && d.paint === 1);
    assert.notEqual(menuDraw, -1,
      'the uploaded notebook texture is drawn while GameMenu is open');
    // Ordering: the close that the parked CLR performs is observed after the
    // upload/draw. A missing marker means the CLR closed the owner before the
    // frame was ever presented.
    assert.ok(observed.closedAt, 'the parked CLR closed GameMenu after the cold load');
    assert.ok(menuUpload < observed.closedAt.uploads,
      `notebook upload ${menuUpload} precedes the queued CLR close at upload ${observed.closedAt.uploads}`);
    assert.ok(menuDraw < observed.closedAt.draws,
      `notebook draw ${menuDraw} precedes the queued CLR close at draw ${observed.closedAt.draws}`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
