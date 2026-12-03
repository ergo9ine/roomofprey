import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/ui/host/acquisition.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';

function createPixelCanvasCtx(width = 240, height = 400, bg = [200, 160, 120, 255]) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const fillBg = ([r, g, b, a]) => {
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = a;
    }
  };
  fillBg(bg);

  const calls = [];
  const ctx = {
    canvas: { width, height },
    globalAlpha: 1,
    fillStyle: '#000000',
    textBaseline: 'top',
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    drawImage(img, x, y) { calls.push(['drawImage', img?.tag ?? null, x, y]); },
    fillText(text, x, y) { calls.push(['fillText', text, x, y]); },
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
    getImageData(x, y, w, h) {
      calls.push(['getImageData', x, y, w, h]);
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const sy = y + row;
        if (sy < 0 || sy >= height) continue;
        for (let col = 0; col < w; col += 1) {
          const sx = x + col;
          if (sx < 0 || sx >= width) continue;
          const srcIdx = (sy * width + sx) * 4;
          const dstIdx = (row * w + col) * 4;
          data[dstIdx] = pixels[srcIdx];
          data[dstIdx + 1] = pixels[srcIdx + 1];
          data[dstIdx + 2] = pixels[srcIdx + 2];
          data[dstIdx + 3] = pixels[srcIdx + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(imgData, dx, dy) {
      calls.push(['putImageData', dx, dy, imgData.width, imgData.height]);
      for (let row = 0; row < imgData.height; row += 1) {
        const ty = dy + row;
        if (ty < 0 || ty >= height) continue;
        for (let col = 0; col < imgData.width; col += 1) {
          const tx = dx + col;
          if (tx < 0 || tx >= width) continue;
          const srcIdx = (row * imgData.width + col) * 4;
          const dstIdx = (ty * width + tx) * 4;
          pixels[dstIdx] = imgData.data[srcIdx];
          pixels[dstIdx + 1] = imgData.data[srcIdx + 1];
          pixels[dstIdx + 2] = imgData.data[srcIdx + 2];
          pixels[dstIdx + 3] = imgData.data[srcIdx + 3];
        }
      }
    },
  };

  const pixelAt = (x, y) => {
    const idx = (y * width + x) * 4;
    return [pixels[idx], pixels[idx + 1], pixels[idx + 2], pixels[idx + 3]];
  };

  return { ctx, calls, pixelAt, fillBg };
}

function makeAcquisitionFixture() {
  const { ctx, calls, pixelAt, fillBg } = createPixelCanvasCtx(240, 400, [200, 160, 120, 255]);
  const hfPen = { color: '#4c4c4c' };
  const published = {};
  let frameCount = 0;
  let popup = { type: 2, keywordId: 7 };

  const adapter = createRoP2AcquisitionAdapter({
    canvas: ctx.canvas,
    ctx,
    hfPen,
    publish: (k, v) => { published[k] = v; },
    session: {
      popupState: () => popup,
      popupDismiss: () => { popup = null; },
      get gameFrameCount() { return frameCount; },
    },
    assets: () => ({
      banks: {
        CMENU: Array.from({ length: 16 }, (_, i) => ({ width: 13, height: 17, tag: `CMENU:${i}` })),
        GUI: Array.from({ length: 15 }, (_, i) => {
          if (i === 14) return { width: 5, height: 3, tag: 'GUI:14' };
          if (i === 13) return { width: 13, height: 7, tag: 'GUI:13' };
          return { width: 11, height: 15, tag: `GUI:${i}` };
        }),
      },
    }),
    content: () => ({
      keywords: [{ id: 7, subject: '서랍' }],
      textBanks: { 't/T_GM': { entries: new Array(25).fill('키워드 입수') } },
    }),
  });

  adapter.mount();
  return {
    adapter,
    ctx,
    hfPen,
    published,
    calls,
    pixelAt,
    fillBg,
    setFrame(next) { frameCount = next; },
    setPopup(next) { popup = next; },
  };
}

test('createRoP2AcquisitionAdapter: repeated paint avoids alpha accumulation, restores savedBase across arrow toggles, invalidates cleanly, and keeps hfPen white', () => {
  const fix = makeAcquisitionFixture();
  const { adapter, hfPen, calls, pixelAt, fillBg } = fix;

  // Frame 0 (arrowVisible = true): captures savedBase and paints once.
  const audit0 = adapter.paint();
  assert.ok(audit0);
  assert.equal(audit0.audit.filter((d) => d.kind === 'arrow').length, 2);
  assert.equal(hfPen.color, '#ffffff');
  const singlePassBody = pixelAt(10, 160);
  const singlePassBand = pixelAt(10, 150);
  assert.ok(singlePassBody[0] > 0 && singlePassBody[0] < 100, 'body alpha blended once over background');

  // Frame 1 (arrowVisible still true): cache hit skips repainting pixels and keeps hfPen white.
  fix.setFrame(1);
  hfPen.color = '#4c4c4c';
  const callsAfterPaint0 = calls.length;
  const audit1 = adapter.paint();
  assert.equal(audit1, audit0);
  assert.equal(calls.length, callsAfterPaint0, 'cache hit performs zero canvas operations');
  assert.deepEqual(pixelAt(10, 160), singlePassBody);
  assert.deepEqual(pixelAt(10, 150), singlePassBand);
  assert.equal(hfPen.color, '#ffffff');

  // Frame 5 (arrowVisible = false): restores savedBase before repainting so alpha stays single-pass.
  fix.setFrame(5);
  const audit5 = adapter.paint();
  assert.ok(audit5);
  assert.equal(audit5.audit.filter((d) => d.kind === 'arrow').length, 0);
  assert.deepEqual(pixelAt(10, 160), singlePassBody, 'body pixel stays single-pass after arrow OFF toggle');
  assert.deepEqual(pixelAt(10, 150), singlePassBand, 'band pixel stays single-pass after arrow OFF toggle');
  assert.equal(hfPen.color, '#ffffff');

  // Frame 10 (arrowVisible = true): restores savedBase before repainting arrow ON again.
  fix.setFrame(10);
  const audit10 = adapter.paint();
  assert.ok(audit10);
  assert.equal(audit10.audit.filter((d) => d.kind === 'arrow').length, 2);
  assert.deepEqual(pixelAt(10, 160), singlePassBody, 'body pixel stays single-pass after arrow ON toggle');
  assert.deepEqual(pixelAt(10, 150), singlePassBand, 'band pixel stays single-pass after arrow ON toggle');
  assert.equal(hfPen.color, '#ffffff');

  // Simulate room repaint with a distinct background + invalidate(): captures fresh savedBase.
  fillBg([80, 180, 220, 255]);
  assert.equal(adapter.invalidate(), true);
  const auditFresh = adapter.paint();
  assert.ok(auditFresh);
  const freshBody = pixelAt(10, 160);
  assert.notDeepEqual(freshBody, singlePassBody, 'invalidated paint composites over the updated room background');

  // Toggling arrow OFF after invalidate restores the NEW savedBase, not the old one.
  fix.setFrame(15);
  adapter.paint();
  assert.deepEqual(pixelAt(10, 160), freshBody, 'arrow toggle after invalidate preserves new single-pass background');
  assert.equal(hfPen.color, '#ffffff');
});

function createTitlePhaseHarness({ hasSave = true, refuseConfirmYes = false } = {}) {
  const dataset = {};
  const events = [];
  const phaseTransitions = [];
  const activations = [];

  const adapter = createRoP2TitleAdapter({
    publish: (k, v) => {
      events.push(['publish', k, v]);
      dataset[k] = String(v);
    },
    session: {
      titleHasSave: () => hasSave,
      titleSaveInfo: () => null,
      titleActivate: (target, row) => {
        activations.push([target, row]);
        if (refuseConfirmYes && String(target).endsWith(':yes')) {
          throw new Error('refused for test');
        }
        if (
          target === 'confirm:newGame:yes'
          || target === 'confirm:continue:yes'
          || target === 'confirm:restart:yes'
        ) {
          dataset.rop2TitlePhase = 'loadframe';
        }
      },
      titleOnPhase: (phase) => {
        const prev = dataset.rop2TitlePhase;
        events.push(['titleOnPhase', phase, prev]);
        phaseTransitions.push({ phase, prev });
        if (phase !== 'title-exit' && phase !== 'menu-render' && phase !== 'title-render') {
          dataset.rop2TitlePhase = String(phase);
        }
      },
    },
  });

  adapter.mount();
  adapter.handleKey('Enter'); // intro -> idle
  adapter.handleKey('Enter'); // idle -> exit
  adapter.handleKey('Enter'); // exit -> pendingToMenu
  adapter.tick(50); // -> menu
  assert.equal(adapter.status().phase, 'menu');

  adapter.handleKey('Enter'); // row 0 -> start
  assert.equal(adapter.status().phase, 'start');
  assert.equal(dataset.rop2TitlePhase, 'start');

  return { adapter, dataset, events, phaseTransitions, activations };
}

test('createRoP2TitleAdapter: returning from confirm or resreq via CLR or NO emits titleOnPhase(start) and publishes rop2TitlePhase=start', () => {
  const { adapter, dataset, events, phaseTransitions } = createTitlePhaseHarness();

  // 1. Dismiss confirm via CLR (default start cursor with save is row 1 = continue).
  adapter.handleKey('Enter');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(dataset.rop2TitlePhase, 'confirm');

  events.length = 0;
  phaseTransitions.length = 0;
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(dataset.rop2TitlePhase, 'start');
  assert.deepEqual(phaseTransitions, [{ phase: 'start', prev: 'confirm' }]);
  assert.deepEqual(events.filter(([kind, arg]) => kind === 'titleOnPhase' || (kind === 'publish' && arg === 'rop2TitlePhase')), [
    ['titleOnPhase', 'start', 'confirm'],
    ['publish', 'rop2TitlePhase', 'start'],
  ]);

  // 2. Answer NO on confirm (continue defaults to sel 0 = YES, move right -> sel 1 = NO).
  adapter.handleKey('Enter');
  assert.equal(adapter.status().phase, 'confirm');
  adapter.handleKey('right');
  events.length = 0;
  phaseTransitions.length = 0;
  assert.equal(adapter.handleKey('Enter'), 'confirm-no');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(dataset.rop2TitlePhase, 'start');
  assert.deepEqual(phaseTransitions, [{ phase: 'start', prev: 'confirm' }]);
  assert.deepEqual(events.filter(([kind, arg]) => kind === 'titleOnPhase' || (kind === 'publish' && arg === 'rop2TitlePhase')), [
    ['titleOnPhase', 'start', 'confirm'],
    ['publish', 'rop2TitlePhase', 'start'],
  ]);

  // 3. Dismiss resreq via CLR (move down to row 2 = restart -> confirm -> left to YES -> Enter -> resreq).
  adapter.handleKey('down');
  adapter.handleKey('Enter');
  assert.equal(adapter.status().phase, 'confirm');
  adapter.handleKey('left');
  assert.equal(adapter.handleKey('Enter'), 'resreq-open');
  assert.equal(adapter.status().phase, 'resreq');
  assert.equal(dataset.rop2TitlePhase, 'resreq');

  events.length = 0;
  phaseTransitions.length = 0;
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(dataset.rop2TitlePhase, 'start');
  assert.deepEqual(phaseTransitions, [{ phase: 'start', prev: 'resreq' }]);
  assert.deepEqual(events.filter(([kind, arg]) => kind === 'titleOnPhase' || (kind === 'publish' && arg === 'rop2TitlePhase')), [
    ['titleOnPhase', 'start', 'resreq'],
    ['publish', 'rop2TitlePhase', 'start'],
  ]);

  // 4. Answer NO on resreq (state 0, isRestart === 0 default -> Enter -> resreq-no).
  adapter.handleKey('Enter'); // restart confirm
  adapter.handleKey('left'); // YES
  adapter.handleKey('Enter'); // -> resreq state 0 (isRestart = 0)
  assert.equal(adapter.status().phase, 'resreq');
  assert.equal(dataset.rop2TitlePhase, 'resreq');

  events.length = 0;
  phaseTransitions.length = 0;
  assert.equal(adapter.handleKey('Enter'), 'resreq-no');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(dataset.rop2TitlePhase, 'start');
  assert.deepEqual(phaseTransitions, [{ phase: 'start', prev: 'resreq' }]);
  assert.deepEqual(events.filter(([kind, arg]) => kind === 'titleOnPhase' || (kind === 'publish' && arg === 'rop2TitlePhase')), [
    ['titleOnPhase', 'start', 'resreq'],
    ['publish', 'rop2TitlePhase', 'start'],
  ]);
});

test('createRoP2TitleAdapter: confirm YES with served seam does not overwrite loadframe, and refused seam returns to start', () => {
  const { adapter, dataset, phaseTransitions } = createTitlePhaseHarness();
  adapter.handleKey('Enter'); // continue confirm (sel 0 = YES)
  assert.equal(adapter.status().phase, 'confirm');

  phaseTransitions.length = 0;
  assert.equal(adapter.handleKey('Enter'), 'confirm-yes');
  assert.equal(dataset.rop2TitlePhase, 'loadframe', 'served confirm YES preserves loadframe phase');
  assert.deepEqual(phaseTransitions, [], 'titleOnPhase(start) must not overwrite loadframe');

  // ResReQ state 1 YES with served seam also preserves loadframe.
  const resreqHarness = createTitlePhaseHarness();
  resreqHarness.adapter.handleKey('down'); // restart
  resreqHarness.adapter.handleKey('Enter'); // confirm
  resreqHarness.adapter.handleKey('left'); // YES
  resreqHarness.adapter.handleKey('Enter'); // resreq state 0
  resreqHarness.adapter.handleKey('right'); // isRestart = 1
  assert.equal(resreqHarness.adapter.handleKey('Enter'), 'resreq-saved'); // state 1
  resreqHarness.phaseTransitions.length = 0;
  assert.equal(resreqHarness.adapter.handleKey('Enter'), 'confirm-yes');
  assert.equal(resreqHarness.dataset.rop2TitlePhase, 'loadframe');
  assert.deepEqual(resreqHarness.phaseTransitions, []);

  // Refused confirm YES falls back to start cleanly.
  const refusedHarness = createTitlePhaseHarness({ refuseConfirmYes: true });
  refusedHarness.adapter.handleKey('Enter'); // continue confirm (sel 0 = YES)
  refusedHarness.phaseTransitions.length = 0;
  assert.equal(refusedHarness.adapter.handleKey('Enter'), 'confirm-yes:seam-refused');
  assert.equal(refusedHarness.adapter.status().phase, 'start');
  assert.equal(refusedHarness.dataset.rop2TitlePhase, 'start');
  assert.deepEqual(refusedHarness.phaseTransitions, [{ phase: 'start', prev: 'confirm' }]);
});
