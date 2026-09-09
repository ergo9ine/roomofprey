/** S07-R2-02: Leaving Title enables MainMenu and restarts its BGM before LoadFrame_Process.
 *
 * Native evidence:
 * - Title_goNextState @ 0x3fedc:
 *   0x3fee0 bl Title_Finalize (0x3fe88..0x3fec4: image and sprite frees only; no audio release/play).
 *   0x3ff10..0x3ff18: sets loadWhat = 5.
 * - LoadFrame_SetElementFunc @ 0x6d6f4:
 *   0x6d704 loads GOT+0x3c0 = MainFrame_NullKey and installs it for both key slots at 0x6d730.
 *   Installs MainFrame_NullPoint for touch slots.
 * - LoadFrame_Process @ 0x6d8cc -> LoadFrame_Finalize @ 0x6d7e0:
 *   When loadWhat == 5 (0x6d858..0x6d864):
 *     0x6d85c bl MainMenu_OnMsgOpen(1) @ 0x712e0 (installs MainMenu element callbacks).
 *     0x6d864 bl SM_PlayBg(1) @ 0x8a564 (reloads and plays BGM clip 0).
 *     0x6d86c mvn r2, #0 (-1)
 *     0x6d874 str r2, [r3] (clears loadWhat to -1).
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

async function createHarness() {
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

  let rop3TitleObserved = null;
  const rop3Host = { audio: audioAdapter };
  const canvas = canvasEl;
  const titleOnPhase = (phase, opts) => {
    const prev = rop3TitleObserved;
    rop3TitleObserved = String(phase);
    canvas.dataset.rop3TitlePhase = String(phase);
    if (phase === 'title') { canvas.dataset.rop3State = 'title'; canvas.dataset.rop3VmState = 'title'; }
    try {
      if (phase === 'menu' && prev !== 'start-cancel' && opts?.silent !== true) rop3Host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
      else if (phase === 'start') rop3Host.audio.handle({ type: 'menu', menu: 'start', phase: 'open' });
      else if (phase === 'start-cancel') rop3Host.audio.handle({ type: 'menu', menu: 'start', phase: 'cancel' });
    } catch (error) {
      canvas.dataset.rop3AudioDrainError = String(error?.message ?? error);
    }
  };

  const hostSession = {
    titleOnPhase: (phase, opts) => titleOnPhase(phase, opts),
    titleHasSave: () => false,
    titleActivate: () => {},
  };

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const nativeMatch = appSrc.match(/titleNative:\s*\{([\s\S]*?)\n\s{6}\},/);
  assert.ok(nativeMatch, 'titleNative must be present in src/app.js');
  const makeTitleNative = new Function(
    'rop3', 'rop3Host', 'canvas', 'rop3OptionCells',
    `return { ${nativeMatch[1]} };`
  );
  const titleNative = makeTitleNative(boot, rop3Host, canvas, () => []);

  const title = createRoP3TitleAdapter({
    canvas: canvasEl,
    session: hostSession,
    titleNative,
    touch: () => ({}),
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  return { boot, audioAdapter, audioIntents, canvasEl, hostSession, titleNative, title };
}

test('S07-R2-02: Leaving Title installs LoadFrame(5), keys are inert until Process, and menu BGM starts at Process', async () => {
  const { boot, audioIntents, canvasEl, title } = await createHarness();

  title.mount();

  // Fast-forward through splash (111 frames)
  while (boot.splashPhase() !== null) {
    boot.stepMainFrame();
    await title.tick();
  }

  // First non-splash frame enters Title and starts title BGM
  boot.stepMainFrame();
  await title.tick();
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title', 'mounted at title');
  assert.equal(
    audioIntents.filter((e) => e.type === 'title' && e.phase === 'enter').length,
    1,
    'title BGM entered'
  );
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    0,
    'main menu BGM not started yet'
  );

  // 1st OK: mot 0 -> mot 1
  const k1 = title.handleKey('OK');
  assert.equal(k1, 'title-key');
  assert.equal(boot.titleStatus().motion, 1);
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title');

  // 2nd OK: mot 1 -> mot 5
  const k2 = title.handleKey('OK');
  assert.equal(k2, 'title-key');
  assert.equal(boot.titleStatus().motion, 5);
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title');

  // 3rd OK: mot 5 -> goNext (Title_goNextState @ 0x3fedc) installs LoadFrame(5) (NullKey @ 0x6d704)
  const k3 = title.handleKey('OK');
  assert.equal(k3, 'loader', '3rd OK installs LoadFrame NullKey');
  assert.equal(boot.titleStatus().loadWhat, 5, 'loadWhat is 5');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title', 'phase must NOT be menu before Process');
  assert.equal(
    audioIntents.filter((e) => e.type === 'title' && e.phase === 'exit').length,
    0,
    'Title_Finalize does not release BGM'
  );
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    0,
    'MainMenu BGM must NOT start before Process'
  );

  // 4th OK before the next frame: handled by MainFrame_NullKey (ignored)
  const k4 = title.handleKey('OK');
  assert.equal(k4, 'loader', '4th OK is swallowed by NullKey');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title', 'phase must still be title/inert');

  // Now the scheduled frame tick arrives: LoadFrame_Process @ 0x6d8cc -> LoadFrame_Finalize @ 0x6d7e0
  boot.stepMainFrame();
  await title.tick();
  assert.equal(boot.titleStatus().loadWhat, -1, 'LoadFrame finalized loadWhat to -1');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'menu', 'phase transitions to menu on Process');
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    1,
    'MainMenu BGM starts only on Process'
  );

  // 5th OK: now processed by MainMenu_KeyPressed, opens StartMenu
  const k5 = title.handleKey('OK');
  assert.equal(k5, 'activate-start-menu');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'start', '5th OK opens StartMenu');
});

test('S07-R2-02: Motion 5 animation completion defers MainMenu BGM and menu phase to the next Process', async () => {
  const { boot, audioIntents, canvasEl, title } = await createHarness();

  title.mount();

  // Fast-forward through splash
  while (boot.splashPhase() !== null) {
    boot.stepMainFrame();
    await title.tick();
  }

  // First non-splash frame
  boot.stepMainFrame();
  await title.tick();
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title');

  // Press OK to reach motion 5
  title.handleKey('OK'); // mot 0 -> 1
  title.handleKey('OK'); // mot 1 -> 5
  assert.equal(boot.titleStatus().motion, 5);

  // Step frames until motion 5 overruns
  let overrunFrame = 0;
  for (let i = 0; i < 100; i += 1) {
    boot.stepMainFrame();
    await title.tick();
    if (boot.titleStatus().loadWhat === 5) {
      overrunFrame = i;
      break;
    }
  }
  assert.ok(overrunFrame > 0, 'motion 5 overrun was detected');

  // On the exact frame motion 5 overran:
  // Title frame was painted, loadWhat was set to 5, but menu phase and menu BGM must NOT have fired yet!
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title', 'phase remains title on the overrun frame');
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    0,
    'menu BGM must NOT restart at the end of the title frame'
  );

  // Next frame: LoadFrame_Process runs, finalizes to menu, starts menu BGM
  boot.stepMainFrame();
  await title.tick();
  assert.equal(boot.titleStatus().loadWhat, -1, 'loadWhat finalized');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'menu', 'phase becomes menu on next Process');
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    1,
    'menu BGM starts on next Process'
  );
});
