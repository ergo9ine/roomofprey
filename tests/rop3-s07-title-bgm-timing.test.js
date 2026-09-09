/** S07-05: Title BGM starts on the first Title_Render frame, not at mount.
 *
 * Native evidence:
 * - Title_SetElementFunc @ 0x3fb1c: 0x3fb48 bl SM_loadBgSoundClip(0) only loads clip 0.
 * - Title_Render @ 0x3ff88: @0x3ff94 ldrb MainFrame[+4]; beq 0x402b0: mov r0, #1;
 *   bl SM_PlayBg (0x8a564); strb 1, [MainFrame, #4] — BGM starts only on the first
 *   title frame after splash sequence (MainFrame[+4] latch).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { createRoP3AudioAdapter } from '../src/ui/rop3/audio.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

async function createHarness(appFile = 'src/app.js') {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle]); },
    drawImage(img, x, y) { ops.push(['drawImage', img.__id ?? 'unknown', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y, this.fillStyle]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  const renderer = {
    ctx,
    ops,
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };

  const canvasEl = { dataset: {} };
  const audioIntents = [];
  const baseAudio = createRoP3AudioAdapter(canvasEl, () => ({
    play() {}, pause() {}, load() {}, addEventListener() {}, removeEventListener() {},
  }), async () => new ArrayBuffer(0));

  const audioAdapter = {
    ...baseAudio,
    handle(event) {
      audioIntents.push(event);
      return baseAudio.handle(event);
    },
  };

  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', splash: true,
  });

  // Extract production titleOnPhase and titleNative from src/app.js
  const appSrc = fs.readFileSync(path.join(ROOT, appFile), 'utf8');

  // Extract pack-3 titleOnPhase body
  const phaseMatch = appSrc.match(/titleOnPhase\(phase,\s*opts\)\s*\{([\s\S]*?)\n\s{6}\},/);
  assert.ok(phaseMatch, 'pack 3 titleOnPhase must be present in src/app.js');

  let rop3TitleObserved = null;
  const rop3Host = { audio: audioAdapter };
  const canvas = canvasEl;
  // Construct titleOnPhase function from app.js source
  const titleOnPhase = new Function(
    'phase', 'opts', 'rop3Host', 'canvas', 'rop3TitleObserved',
    phaseMatch[1]
  ).bind(null);

  const hostSession = {
    titleOnPhase: (phase, opts) => titleOnPhase(phase, opts, rop3Host, canvas, rop3TitleObserved),
    titleHasSave: () => false,
    titleActivate: () => {},
  };

  // Extract titleNative from src/app.js
  const nativeMatch = appSrc.match(/titleNative:\s*\{([\s\S]*?)\n\s{6}\},/);
  assert.ok(nativeMatch, 'titleNative must be present in src/app.js');
  const makeTitleNative = new Function(
    'rop3', 'rop3Host', 'canvas',
    `return { ${nativeMatch[1]} };`
  );
  const titleNative = makeTitleNative(boot, rop3Host, canvas);

  return { boot, audioAdapter, audioIntents, canvasEl, hostSession, titleNative };
}

test('S07-05: Title BGM does not play at mount; plays only on first non-splash Title frame', async () => {
  const { boot, audioIntents, canvasEl, hostSession, titleNative } = await createHarness('src/app.js');

  const title = createRoP3TitleAdapter({
    canvas: canvasEl,
    session: hostSession,
    titleNative,
    touch: () => ({}),
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  // 1. Mount must be silent
  title.mount();
  assert.equal(
    audioIntents.filter((e) => e.type === 'title' && e.phase === 'enter').length,
    0,
    'Title BGM must not start at mount'
  );

  // 2. Painting during splash (111 frames) must remain silent
  let splashCount = 0;
  while (boot.splashPhase() !== null) {
    boot.stepMainFrame(); // MainFrame_Process @ 0x6e4d8 before Render @ 0x6e514
    const r = await titleNative.paint();
    assert.equal(r, 'splash');
    splashCount += 1;
    assert.equal(
      audioIntents.filter((e) => e.type === 'title' && e.phase === 'enter').length,
      0,
      `Title BGM must not start during splash frame ${splashCount}`
    );
  }
  assert.equal(splashCount, 111, 'splash must run exactly 111 frames');

  // 3. First non-splash frame triggers Title BGM
  boot.stepMainFrame();
  const titleResult = await titleNative.paint();
  assert.equal(titleResult, 'title', 'first frame after splash must be title');
  const enterEvents = audioIntents.filter((e) => e.type === 'title' && e.phase === 'enter');
  assert.equal(enterEvents.length, 1, 'Title BGM must start on the first Title frame');
});
