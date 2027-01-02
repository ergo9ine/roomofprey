import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/adapters/ui/acquisition.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { ROP2_CASH_CONFIRM, ROP2_CASH_SHOP, ROP2_MAIN_MENU_ROWS } from '../../../src/packs/rop2/presentation/render/title.js';
import { createLocalStoragePort } from '../../../src/platform/adapters/storage-local.js';
import { decodeItemSave, encodeItemSave, encodeRunSave } from '../../../src/packs/rop2/domain/saves.js';
import { COLLECTION_ITEM_BITS, COLLECTION_ITEM_TYPES, ROP2_ITEM_SLOT_COUNT } from '../../../src/packs/rop2/application/collection.js';
import { createRop2SaveFlowsHost } from '../../../src/packs/rop2/adapters/save-flows.js';
import { createRop2OptionsHost } from '../../../src/packs/rop2/adapters/options.js';
import { createRop2RunLifecycleHost } from '../../../src/packs/rop2/adapters/run-lifecycle.js';
import { purchaseRop2TitleItem } from '../../../src/packs/rop2/adapters/state.js';
import { DEFAULT_ROP2_PATCH_POLICY, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';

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

// --- S08-R7-01 / ROP2-B19: option save refusal must be visible + retryable ---

function createMemoryStorage() {
  const map = new Map();
  const failKeys = new Set();
  return {
    map,
    failKeys,
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) {
      if (failKeys.has(key)) throw new Error(`quota refused: ${key}`);
      map.set(key, String(value));
    },
    removeItem(key) { map.delete(key); },
  };
}

function createSavesFixture(policy) {
  const published = [];
  const storage = createMemoryStorage();
  const adapter = createRoP2SavesAdapter({
    storage,
    publish: (key, value) => { published.push([key, value]); },
    policy,
  });
  const base = adapter.loadProfile();
  const before = {
    options: [...base.options],
    endings: [1, 0, 0, 0],
    smsAgreeCount: 7,
    didAgreeSmsCnt: 7,
  };
  const edited = {
    options: [...before.options],
    endings: [1, 2, 0, 0],
    smsAgreeCount: 9,
    didAgreeSmsCnt: 9,
  };
  edited.options[0] = edited.options[0] === 1 ? 0 : 1;
  return { adapter, published, storage, before, edited };
}

test('ROP2-B19 S08-R7-01: saveProfile returns false without false success when the sob write throws; retry recovers', () => {
  const { adapter, published, storage, before, edited } = createSavesFixture(DEFAULT_ROP2_PATCH_POLICY);
  const { sobKey, profileKey } = adapter.envelopeKeys;
  assert.equal(adapter.saveProfile(before), true);
  const sobBefore = storage.map.get(sobKey);
  const profileBefore = storage.map.get(profileKey);

  published.length = 0;
  storage.failKeys.add(sobKey);
  assert.equal(adapter.saveProfile(edited), false, 'genuine failure return for a throwing sob write');
  assert.equal(storage.map.get(sobKey), sobBefore, 'sob store untouched on refusal');
  assert.equal(storage.map.get(profileKey), profileBefore, 'profile store untouched on refusal');
  assert.equal(published.some(([key]) => key === 'rop2SaveProfile'), false, 'no false profile publish');
  assert.equal(published.some(([key]) => key === 'rop2SaveError'), true, 'failure is reported');

  storage.failKeys.clear();
  assert.equal(adapter.saveProfile(edited), true, 'retry of the exact change succeeds');
  assert.deepEqual(adapter.loadProfile().options, edited.options);
  assert.deepEqual(adapter.loadProfile().endings, edited.endings);
  assert.equal(adapter.loadProfile().smsAgreeCount, 9, 'SMS count carried with the retry');
  assert.equal(published.some(([key]) => key === 'rop2SaveProfile'), true);
});

test('ROP2-B19 S08-R7-01: saveProfile rolls the sob back when only the profile write throws; retry recovers', () => {
  const { adapter, published, storage, before, edited } = createSavesFixture(DEFAULT_ROP2_PATCH_POLICY);
  const { sobKey, profileKey } = adapter.envelopeKeys;
  assert.equal(adapter.saveProfile(before), true);
  const sobBefore = storage.map.get(sobKey);
  const profileBefore = storage.map.get(profileKey);

  published.length = 0;
  storage.failKeys.add(profileKey);
  assert.equal(adapter.saveProfile(edited), false, 'genuine failure return for a profile-only refusal');
  assert.equal(storage.map.get(sobKey), sobBefore, 'written sob rolled back to the previous record');
  assert.equal(storage.map.get(profileKey), profileBefore, 'profile store keeps the previous record');
  assert.equal(published.some(([key]) => key === 'rop2SaveProfile'), false, 'no false profile publish');
  assert.deepEqual(adapter.loadProfile().options, before.options, 'stores agree on the previous options');

  storage.failKeys.clear();
  assert.equal(adapter.saveProfile(edited), true, 'retry of the exact change succeeds');
  assert.deepEqual(adapter.loadProfile().options, edited.options);
  assert.deepEqual(adapter.loadProfile().endings, edited.endings);
  assert.equal(adapter.loadProfile().smsAgreeCount, 9);
});

test('ROP2-B19 S08-R7-01: strict-original saveProfile keeps the native unchecked publish', () => {
  const { adapter, published, storage, before, edited } = createSavesFixture(STRICT_ORIGINAL_ROP2_POLICY);
  const { sobKey } = adapter.envelopeKeys;
  assert.equal(adapter.saveProfile(before), true);
  published.length = 0;
  storage.failKeys.add(sobKey);
  assert.equal(adapter.saveProfile(edited), false);
  assert.equal(published.some(([key]) => key === 'rop2SaveProfile'), true, 'native false success preserved');
});

test('ROP2-B19 S08-R7-01: persistRoP2Profile fails visibly, keeps the edit pending, and recovers', () => {
  const saveResult = { value: false };
  const statuses = [];
  const exported = {
    options: [0, 1, 1, 2, 1, 0, 1, 0],
    endings: [1, 2, 0, 0],
    smsAgreeCount: 3,
    didAgreeSmsCnt: 3,
  };
  const c = {
    canvas: { dataset: {} },
    patchPolicy: DEFAULT_ROP2_PATCH_POLICY,
    rop2Status: (message) => { statuses.push(message); },
    rop2: { session: { exportProfile: () => exported } },
    state: { session: { host: { saves: { saveProfile: () => saveResult.value } } } },
  };
  createRop2SaveFlowsHost(c);

  assert.equal(c.persistRoP2Profile(), false, 'genuine failure return');
  assert.equal(c.canvas.dataset.rop2ProfileStored, undefined, 'no false stored marker');
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, '1');
  assert.deepEqual(statuses, ['검은방 2 — 옵션 저장 실패 (저장 불가 상태).']);
  assert.deepEqual(c.rop2.pendingProfileSave.options, exported.options, 'exact edit kept pending');
  assert.deepEqual(c.rop2.pendingProfileSave.endings, exported.endings);
  assert.equal(c.rop2.pendingProfileSave.smsAgreeCount, 3);

  saveResult.value = true;
  assert.equal(c.persistRoP2Profile(), exported, 'success keeps the exported-profile return');
  assert.equal(c.canvas.dataset.rop2ProfileStored, '1,2,0,0');
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, undefined);
  assert.equal(c.rop2.pendingProfileSave, null);
});

function createTitleOptionsFixture(policy, saveOk) {
  const statuses = [];
  const store = { value: saveOk };
  let saveCalls = 0;
  const live = [1, 1, 1, 2, 1, 0, 1, 0];
  const c = {
    canvas: { dataset: {}, width: 240, height: 400 },
    patchPolicy: policy,
    rop2Status: (message) => { statuses.push(message); },
    ensureRoP2MenuArt: async () => {},
    rop2: {
      session: {
        getRoP2Options: () => [...live],
        setRoP2Options: (values) => { live.splice(0, live.length, ...values); },
        exportProfile: () => ({
          options: [...live],
          endings: [0, 0, 0, 0],
          smsAgreeCount: 0,
          didAgreeSmsCnt: 0,
        }),
      },
    },
    state: {
      input: { keyLatch: null },
      menu: { optOverlay: null },
      art: { menuArt: {} },
      session: {
        hfPen: { color: '#ffffff' },
        host: {
          title: { unmount() {}, mount() {} },
          audio: { handle() {} },
          saves: {
            saveProfile: () => { saveCalls += 1; return store.value; },
          },
        },
      },
    },
  };
  createRop2SaveFlowsHost(c);
  createRop2OptionsHost(c);
  return { c, statuses, store, live, saveCalls: () => saveCalls };
}

test('ROP2-B19 S08-R7-01: title options stay open on a refused save and an unedited reopen-close retries', async () => {
  const fix = createTitleOptionsFixture(DEFAULT_ROP2_PATCH_POLICY, false);
  const { c } = fix;
  await c.openRoP2TitleOptions();
  assert.ok(c.state.menu.optOverlay, 'overlay opens');
  c.cycleRoP2TitleOption(0, 'right');
  const editedRow0 = fix.live[0];
  assert.notEqual(editedRow0, 1, 'row 0 edited away from ON');

  assert.equal(c.closeRoP2TitleOptions(), false, 'patched refusal refuses the close');
  assert.ok(c.state.menu.optOverlay, 'overlay stays open for retry');
  assert.notEqual(c.canvas.dataset.rop2OptOverlay, 'closed');
  assert.equal(c.canvas.dataset.rop2ProfileStored, undefined, 'no false stored marker');
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, '1');
  assert.deepEqual(fix.statuses, ['검은방 2 — 옵션 저장 실패 (저장 불가 상태).']);
  assert.equal(c.rop2.pendingProfileSave.options[0], editedRow0, 'exact edit pending');
  assert.equal(fix.saveCalls(), 1);

  // Reopen (baseline synchs to the live edited values) and close unedited.
  await c.openRoP2TitleOptions();
  fix.store.value = true;
  assert.equal(c.closeRoP2TitleOptions(), true, 'unedited close still retries the pending save');
  assert.equal(fix.saveCalls(), 2, 'pending write retried');
  assert.equal(c.state.menu.optOverlay, null);
  assert.equal(c.canvas.dataset.rop2OptOverlay, 'closed');
  assert.equal(c.canvas.dataset.rop2ProfileStored, '0,0,0,0');
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, undefined);
  assert.equal(c.rop2.pendingProfileSave, null);
});

test('ROP2-B19 S08-R7-01: strict-original title options close unconditionally on a refused save', async () => {
  const fix = createTitleOptionsFixture(STRICT_ORIGINAL_ROP2_POLICY, false);
  const { c } = fix;
  await c.openRoP2TitleOptions();
  c.cycleRoP2TitleOption(0, 'right');
  assert.equal(c.closeRoP2TitleOptions(), true, 'native unchecked close preserved');
  assert.equal(c.state.menu.optOverlay, null);
  assert.equal(c.canvas.dataset.rop2OptOverlay, 'closed');
  assert.equal(c.canvas.dataset.rop2ProfileStored, '0,0,0,0', 'native stored marker preserved');
  assert.equal(c.rop2.pendingProfileSave, null);
});

// --- P2-10: refused shop-entry bag read must surface beside the preserved bag ---

test('P2-10 title cash entry: a refused titleLoadItemData latches rop2TitleError and the shop still opens', () => {
  const dataset = {};
  const adapter = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    session: {
      titleHasSave: () => true,
      titleSaveInfo: () => null,
      titleLoadItemData: () => false,
      saveItemState: () => ({ itemSlots: [4], collSwitch: 0 }),
      titleOnPhase: (phase) => {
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
  const cashRow = ROP2_MAIN_MENU_ROWS.findIndex((r) => r.target === 'cash-shop');
  assert.ok(cashRow > 0, 'cash-shop row exists below the cursor start');
  for (let i = 0; i < cashRow; i += 1) adapter.handleKey('down');
  adapter.handleKey('Enter'); // -> cash shop (NetMenu state 30)
  assert.equal(adapter.status().phase, 'cash', 'shop still opens on the preserved live bag');
  assert.match(dataset.rop2TitleError ?? '', /titleLoadItemData/, 'load refusal is latched instead of silently wiping the bag');
});

test('P2-10 real port cold shop: refused entry read blocks the shop on the menu; retry loads [4] and opens', () => {
  const toHex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');
  const backingMap = new Map();
  let armed = false;
  let runKey = null;
  const backing = {
    getItem(k) {
      if (armed && k === runKey) {
        armed = false;
        const e = new Error('storage read refused');
        e.name = 'SecurityError';
        throw e;
      }
      return backingMap.has(k) ? backingMap.get(k) : null;
    },
    setItem(k, v) { backingMap.set(String(k), String(v)); },
    removeItem(k) { backingMap.delete(String(k)); },
  };
  const port = createLocalStoragePort({ storage: backing });
  const game = { itemSlots: [], collSwitch: 0 };
  const saves = createRoP2SavesAdapter({
    storage: port,
    publish: () => {},
    policy: DEFAULT_ROP2_PATCH_POLICY,
    session: {
      saveGameState: () => game,
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
    },
  });
  runKey = saves.status().keys.runKey;
  backingMap.set(runKey, JSON.stringify({
    format: 'roomofprey2-native-save-v1',
    savedAtMs: 1,
    at: toHex(encodeRunSave({ mapId: 1, mapTitleIdx: 1, miniMapIdx: 0 }, { policy: DEFAULT_ROP2_PATCH_POLICY })),
    ia: toHex(encodeItemSave({ itemSlots: [4], collSwitch: 0 })),
  }));
  const rawBefore = backingMap.get(runKey);

  const dataset = {};
  const adapter = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    session: {
      titleHasSave: () => true,
      titleSaveInfo: () => null,
      titleLoadItemData: () => saves.loadItemRecord(),
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
      titleOnPhase: (phase) => {
        if (phase !== 'title-exit' && phase !== 'menu-render' && phase !== 'title-render') {
          dataset.rop2TitlePhase = String(phase);
        }
      },
    },
  });
  adapter.mount();
  adapter.handleKey('Enter');
  adapter.handleKey('Enter');
  adapter.handleKey('Enter');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const cashRow = ROP2_MAIN_MENU_ROWS.findIndex((r) => r.target === 'cash-shop');
  for (let i = 0; i < cashRow; i += 1) adapter.handleKey('down');

  armed = true;
  adapter.handleKey('Enter'); // cold entry: bag read #1 denied through the real port
  assert.equal(adapter.status().phase, 'menu', 'shop entry blocked on the refused reload, still navigable on the menu');
  assert.match(dataset.rop2TitleError ?? '', /storage-read-failed/, 'diagnostic reason surfaced');
  assert.deepEqual(game.itemSlots, [], 'empty live bag untouched; no stale-owned purchase reachable');
  assert.equal(backingMap.get(runKey), rawBefore, 'stored at/ia preserved byte-for-byte');

  adapter.handleKey('Enter'); // explicit retry of entry
  assert.equal(adapter.status().phase, 'cash', 'retry opens the shop');
  assert.deepEqual(game.itemSlots, [4], 'retry loaded the stored [4] into the live bag');
});

// --- ROP2-B19: storage refusals paint a visible on-canvas notice ---

function createPaintableTitleHarness({ flags: flagOverrides = {} } = {}) {
  const { ctx, calls } = createPixelCanvasCtx(240, 400, [24, 24, 24, 255]);
  for (const m of ['translate', 'scale', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'arc', 'rect', 'clearRect', 'setTransform', 'resetTransform', 'clip', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo']) {
    if (typeof ctx[m] !== 'function') ctx[m] = (...a) => calls.push([m, ...a]);
  }
  ctx.measureText ??= (text) => ({ width: String(text).length * 10 });
  const dataset = {};
  const activations = [];
  const purchases = [];
  const fakeSprite = (frames) => ({
    header: { actionCount: frames.length },
    actions: frames.map((maxFrame) => ({ maxFrame, dirCount: 1, dirs: [{ cells: [{ parts: [{ image: 0, child: 0, x: 0, y: 0, type: 0, op: 'drawEffect' }] }] }] })),
  });
  const assets = {
    banks: { CMENU: Array(25).fill({ width: 1, height: 1 }), I: Array(140).fill({ width: 1, height: 1 }) },
    sprites: {
      TITLE: fakeSprite([20, 40, 10, 1]), MAIN: fakeSprite(Array(40).fill(1)),
      M_SUB: fakeSprite(Array(11).fill(16)), CONN: fakeSprite([1, 1, 1, 1]),
    },
    spriteImages: {
      TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }],
      M_SUB: [{ width: 1, height: 1 }], CONN: [{ width: 1, height: 1 }],
    },
  };
  const flags = {
    hasSave: true, refuseDelete: false, refuseResreqSave: false, refuseDirectYes: false,
    loadRefused: false, saveRefused: false,
    ...flagOverrides,
  };
  const backingMap = new Map();
  let runKey = null;
  const backing = {
    getItem(k) {
      if (flags.loadRefused && k === runKey) {
        const e = new Error('storage read refused');
        e.name = 'SecurityError';
        throw e;
      }
      return backingMap.has(k) ? backingMap.get(k) : null;
    },
    setItem(k, v) {
      if (flags.saveRefused && k === runKey) {
        const e = new Error(`quota refused: ${k}`);
        e.name = 'QuotaExceededError';
        throw e;
      }
      backingMap.set(String(k), String(v));
    },
    removeItem(k) { backingMap.delete(String(k)); },
  };
  const port = createLocalStoragePort({ storage: backing });
  const game = {
    itemSlots: [...(flagOverrides.ownedSlots ?? [])],
    collSwitch: flagOverrides.collSwitch ?? 0,
  };
  const saves = createRoP2SavesAdapter({
    storage: port,
    publish: () => {},
    policy: DEFAULT_ROP2_PATCH_POLICY,
    session: {
      saveGameState: () => game,
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
    },
  });
  runKey = saves.status().keys.runKey;
  const toHex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');
  const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));
  const seedStoredItems = (itemSlots, collSwitch = game.collSwitch, { syncLive = false } = {}) => {
    if (syncLive) {
      game.itemSlots = [...itemSlots];
      game.collSwitch = collSwitch;
    }
    const prev = backingMap.has(runKey) ? JSON.parse(backingMap.get(runKey)) : null;
    backingMap.set(runKey, JSON.stringify({
      format: 'roomofprey2-native-save-v1',
      savedAtMs: 1,
      ...(prev?.at ? { at: prev.at } : {}),
      ia: toHex(encodeItemSave({ itemSlots, collSwitch })),
    }));
  };
  const readStoredItems = () => {
    const raw = backingMap.get(runKey);
    if (!raw) return null;
    const env = JSON.parse(raw);
    return typeof env.ia === 'string' ? decodeItemSave(fromHex(env.ia)) : null;
  };
  if (game.itemSlots.length > 0 || game.collSwitch !== 0) {
    seedStoredItems(game.itemSlots, game.collSwitch);
  }
  const adapter = createRoP2TitleAdapter({
    canvas: ctx.canvas,
    ctx,
    policy: DEFAULT_ROP2_PATCH_POLICY,
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => assets,
    content: () => ({
      textBanks: {
        't/T_MAINM': { entries: Array(40).fill('본문') },
        't/T_SYS': { entries: Object.assign(Array(20).fill('라벨'), { 0: '예', 1: '아니오', 16: 'OK' }) },
        't/T_CASH': {
          entries: Object.assign(Array(32).fill('상품'), {
            0: '키워드 열쇠',
            1: '프로필 열쇠',
            2: '500원',
            3: '보유',
            4: '키워드 컬렉션 열쇠',
            5: '프로필 컬렉션 열쇠',
            6: '구매하시겠습니까?',
            7: '정보이용료 안내',
            8: '강제종료 주의',
            9: '아이템 입수',
            10: '구매하였습니다.',
            11: '네트워크 접속 실패',
            12: '확인',
            13: '취소',
            28: '*확인',
          }),
        },
        't/T_HELP': { entries: Array(20).fill('도움') },
      },
    }),
    session: {
      titleHasSave: () => flags.hasSave,
      titleSaveInfo: () => null,
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
      titleLoadItemData: () => saves.loadItemRecord(),
      titlePurchaseItem: (item) => {
        purchases.push(item);
        return purchaseRop2TitleItem(game, saves, item, DEFAULT_ROP2_PATCH_POLICY);
      },
      titleActivate: (target, row) => {
        activations.push([target, row]);
        if (flags.refuseDelete && target === 'confirm:newGame:delete') return false;
        if (flags.refuseResreqSave && target === 'confirm:restart:save') return false;
        if (flags.refuseDirectYes && target === 'confirm:newGame:yes') return false;
        if (target === 'confirm:newGame:yes' || target === 'confirm:continue:yes' || target === 'confirm:restart:yes') {
          dataset.rop2TitlePhase = 'loadframe';
        }
      },
      titleOnPhase: (phase) => {
        if (phase !== 'title-exit' && phase !== 'menu-render' && phase !== 'title-render') {
          dataset.rop2TitlePhase = String(phase);
        }
      },
    },
  });
  adapter.mount();
  adapter.handleKey('Enter');
  adapter.handleKey('Enter');
  adapter.handleKey('Enter');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  adapter.handleKey('Enter'); // row 0 -> start
  assert.equal(adapter.status().phase, 'start');
  return { adapter, dataset, activations, purchases, calls, flags, game, saves, seedStoredItems, readStoredItems };
}

function assertNoticePainted(h, text, expectedY = 352) {
  const mark = h.calls.length;
  const composed = h.adapter.paint();
  assert.ok(composed, 'paint produced a frame');
  assert.equal(composed.notice?.audit?.find((d) => d.kind === 'text')?.text, text, 'notice text in paint audit');
  assert.ok(
    composed.notice.audit.some((d) => d.kind === 'popup-frame' && d.y === expectedY && d.h === 19),
    'notice strip sits clear of UI controls',
  );
  assert.ok(
    h.calls.slice(mark).some((c) => c[0] === 'fillText' && c[1] === text && c[3] === expectedY + 4),
    'notice text actually drawn on the canvas this frame',
  );
  return composed;
}

function assertCashNoticePainted(h, text, expectedDscText) {
  const expectedY = ROP2_CASH_SHOP.dsc.y - 19 - 3;
  const composed = assertNoticePainted(h, text, expectedY);
  assert.equal(composed.kind, 'rop2-cash-shop', 'no success frame painted on refusal');
  const frame = composed.notice.audit.find((d) => d.kind === 'popup-frame');
  const noticeText = composed.notice.audit.find((d) => d.kind === 'text');
  const dscBox = composed.audit.find((d) => d.kind === 'dsc-box');
  const dscText = composed.audit.find((d) => d.kind === 'text' && d.y >= dscBox.y);
  const rowsBottom = Math.max(...composed.audit.filter((d) => d.kind === 'alpha-rect').map((r) => r.y + r.h));
  assert.deepEqual(
    [dscBox.y, dscBox.h, dscText.y, dscText.text],
    [ROP2_CASH_SHOP.dsc.y, ROP2_CASH_SHOP.dsc.h, ROP2_CASH_SHOP.dsc.textY, expectedDscText],
  );
  assert.deepEqual([frame.y, frame.h, noticeText.y], [319, 19, 323]);
  assert.ok(frame.y >= rowsBottom, 'cash notice sits below item rows');
  assert.equal(dscBox.y - (frame.y + frame.h), 3, 'cash notice bottom sits 3px above description box');
  assert.ok(frame.y + frame.h <= dscBox.y && frame.y + frame.h <= 370, 'cash notice does not intersect dsc box or cancel controls');
  return composed;
}

test('ROP2-B19 title delete refusal: visible notice, key navigation escapes, retry succeeds, no false yes', () => {
  const h = createPaintableTitleHarness();
  const { adapter } = h;
  h.flags.refuseDelete = true;
  adapter.handleKey('up'); // continue -> new-game row
  assert.equal(adapter.status().startSel, 0);
  adapter.handleKey('Enter');
  assert.equal(adapter.status().phase, 'confirm');
  adapter.handleKey('left'); // NO -> YES
  assert.equal(adapter.handleKey('Enter'), 'confirm-yes:seam-refused');
  assert.equal(adapter.status().phase, 'start', 'refusal returns to the start menu');
  assert.equal(adapter.status().titleNotice, '저장 실패');
  assert.match(h.dataset.rop2TitleError ?? '', /REFUSED "confirm:newGame:delete"/);
  assert.deepEqual(h.activations, [['confirm:newGame:delete', 0]], 'one delete attempt, no false new-game yes');
  assertNoticePainted(h, '저장 실패');

  assert.equal(adapter.handleKey('down'), 'move', 'keys navigate away from the failure');
  assert.equal(adapter.status().titleNotice, null, 'navigation dismisses the notice');
  assert.equal(h.activations.length, 1, 'the dismissing key activated nothing');

  adapter.handleKey('up');
  adapter.handleKey('Enter');
  adapter.handleKey('left');
  h.flags.refuseDelete = false;
  assert.equal(adapter.handleKey('Enter'), 'delete-notice', 'retry reaches the real delete notice');
  assert.equal(adapter.status().titleNotice, null);
  assert.equal(adapter.handleKey('Enter'), 'confirm-yes');
  assert.deepEqual(
    h.activations.map(([target]) => target),
    ['confirm:newGame:delete', 'confirm:newGame:delete', 'confirm:newGame:yes'],
    'exactly one delete per deliberate retry, then one real yes',
  );
});

test('ROP2-B19 ResReQ save refusal: visible notice on start, navigation escapes, retry saves and starts', () => {
  const h = createPaintableTitleHarness();
  const { adapter } = h;
  h.flags.refuseResreqSave = true;
  adapter.handleKey('down'); // continue -> restart row
  assert.equal(adapter.status().startSel, 2);
  adapter.handleKey('Enter');
  adapter.handleKey('left'); // YES
  assert.equal(adapter.handleKey('Enter'), 'resreq-open');
  adapter.handleKey('right'); // isRestart = 1
  assert.equal(adapter.handleKey('Enter'), 'resreq-save:seam-refused');
  assert.equal(adapter.status().phase, 'start', 'refusal returns to the start menu, never the saved frame');
  assert.equal(adapter.status().resreq.resState, 0, 'no false 저장했습니다 state');
  assert.equal(adapter.status().titleNotice, '저장 실패');
  assert.deepEqual(h.activations, [['confirm:restart:save', 0]], 'no false restart yes');
  assertNoticePainted(h, '저장 실패');

  assert.equal(adapter.handleKey('down'), 'move', 'keys navigate away from the failure');
  assert.equal(adapter.status().titleNotice, null);

  h.flags.refuseResreqSave = false;
  adapter.handleKey('up'); // back to restart row
  adapter.handleKey('Enter');
  adapter.handleKey('left');
  assert.equal(adapter.handleKey('Enter'), 'resreq-open');
  adapter.handleKey('right');
  assert.equal(adapter.handleKey('Enter'), 'resreq-saved', 'retry performs the restart save');
  assert.equal(adapter.status().titleNotice, null);
  assert.equal(adapter.handleKey('Enter'), 'confirm-yes');
  assert.deepEqual(
    h.activations.map(([target]) => target),
    ['confirm:restart:save', 'confirm:restart:save', 'confirm:restart:yes'],
  );
});

test('ROP2-B19 cold new-game direct refusal: notice paints and start navigation stays active', () => {
  const h = createPaintableTitleHarness({ flags: { hasSave: false } });
  const { adapter } = h;
  assert.equal(adapter.status().startSel, 0);
  h.flags.refuseDirectYes = true;
  assert.equal(adapter.handleKey('Enter'), 'activate:new-game:seam-refused');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().titleNotice, '저장 실패');
  assert.deepEqual(h.activations, [['confirm:newGame:yes', 0]]);
  assertNoticePainted(h, '저장 실패');

  assert.equal(adapter.handleKey('down'), 'move', 'cold entry keeps active navigation after failure');
  assert.equal(adapter.status().startSel, 1);
  assert.equal(adapter.status().titleNotice, null);

  adapter.handleKey('up');
  h.flags.refuseDirectYes = false;
  assert.equal(adapter.handleKey('Enter'), 'activate:new-game');
  assert.equal(adapter.status().titleNotice, null);
  assert.equal(h.activations.length, 2, 'only the deliberate retry re-asks the host');
});

test('ROP2-B19 start menu read refusal: all 3 actions block direct start, paint notice, navigate, and retry to confirm', () => {
  const h = createPaintableTitleHarness();
  const { adapter } = h;
  assert.equal(adapter.status().startSel, 1);
  for (const [row, target, kind, confirmSel] of [[1, 'continue', 'continue', 0], [0, 'new-game', 'newGame', 1], [2, 'restart', 'restart', 1]]) {
    while (adapter.status().startSel !== row) assert.equal(adapter.handleKey(adapter.status().startSel > row ? 'up' : 'down'), 'move');
    h.flags.hasSave = null;
    assert.equal(adapter.handleKey('Enter'), `activate:${target}:read-refused`);
    assert.deepEqual([adapter.status().phase, adapter.status().startSel, adapter.status().titleNotice, h.dataset.rop2TitlePhase], ['start', row, '불러오기 실패', 'start']);
    assert.match(h.dataset.rop2TitleError ?? '', /titleHasSave.*storage-read-failed/);
    assert.deepEqual(h.activations, [], 'never triggers confirm:newGame:yes or direct activation');
    assert.equal(assertNoticePainted(h, '불러오기 실패').kind, 'rop2-start-menu');

    assert.equal(adapter.handleKey('down'), 'move', 'navigation remains active while failure shows');
    assert.deepEqual([adapter.status().startSel, adapter.status().titleNotice, adapter.paint()?.notice], [row + 1, null, undefined]);
    assert.equal(adapter.handleKey('up'), 'move');

    h.flags.hasSave = true;
    assert.equal(adapter.handleKey('Enter'), `confirm:${target}`);
    assert.deepEqual([adapter.status().phase, adapter.status().confirmKind, adapter.status().confirmSel, adapter.status().titleNotice, h.dataset.rop2TitlePhase], ['confirm', kind, confirmSel, null, 'confirm']);
    assert.deepEqual(h.activations, [], 'retry opens normal confirm without direct activation');
    const confirmPaint = adapter.paint();
    assert.deepEqual([confirmPaint?.kind, confirmPaint?.notice, h.dataset.rop2TitleSel, h.dataset.rop2TitleError], ['rop2-confirm', undefined, `confirm:${confirmSel}`, '']);
    assert.equal(adapter.handleKey('CLR'), 'dismiss');
    assert.equal(adapter.status().startSel, row);
  }
});

test('ROP2-B19 shop read refusal: notice on the menu, key and tap escapes, retry opens the shop', () => {
  const h = createPaintableTitleHarness();
  const { adapter } = h;
  const keywordKeyId = COLLECTION_ITEM_TYPES.keyword;
  const keywordCollBit = 1 << COLLECTION_ITEM_BITS[keywordKeyId];
  assert.equal(ROP2_CASH_SHOP.icon.child0, keywordKeyId);
  h.seedStoredItems([keywordKeyId], keywordCollBit); // cold live bag remains [] until shop read succeeds

  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  const cashRow = ROP2_MAIN_MENU_ROWS.findIndex((r) => r.target === 'cash-shop');
  assert.ok(cashRow > 0, 'cash-shop row exists on main menu');
  const toCashRow = () => {
    while (adapter.status().cursor !== cashRow) assert.equal(adapter.handleKey('down'), 'move');
  };

  h.flags.loadRefused = true;
  toCashRow();
  assert.equal(adapter.status().cursor, cashRow);
  assert.equal(adapter.handleKey('Enter'), 'activate-cash-shop');
  assert.equal(adapter.status().phase, 'menu', 'shop does not open on unreadable data');
  assert.equal(adapter.status().titleNotice, '불러오기 실패');
  assert.match(h.dataset.rop2TitleError ?? '', /storage-read-failed/);
  assert.deepEqual(h.purchases, [], 'no purchase reachable from the refused entry');
  assert.deepEqual(h.game.itemSlots, [], 'live bag remains untouched while stored ia is unreadable');
  const refusedPaint = assertNoticePainted(h, '불러오기 실패');
  assert.equal(refusedPaint.kind, 'rop2-main-menu');

  assert.equal(adapter.handleKey('up'), 'move', 'keys navigate away from the failure');
  assert.equal(adapter.status().cursor, cashRow - 1);
  assert.equal(adapter.status().titleNotice, null);
  assert.equal(adapter.paint()?.notice, undefined, 'dismissed notice disappears on next paint');

  toCashRow();
  assert.equal(adapter.handleKey('Enter'), 'activate-cash-shop'); // refused again
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().titleNotice, '불러오기 실패');
  const row0 = ROP2_MAIN_MENU_ROWS[0].origin;
  assert.equal(adapter.handlePointer(row0.x, row0.y), 'move', 'a tap on another row escapes by moving');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 0);
  assert.equal(adapter.status().titleNotice, null, 'tap navigation dismisses the notice');
  assert.deepEqual(h.purchases, [], 'the dismissing tap bought nothing');
  assert.equal(adapter.paint()?.notice, undefined, 'tap escape clears painted notice');

  h.flags.loadRefused = false;
  toCashRow();
  assert.equal(adapter.handleKey('Enter'), 'activate-cash-shop');
  assert.equal(adapter.status().phase, 'cash', 'retry opens the shop once the read succeeds');
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.deepEqual(adapter.status().cash.owned, [true, false]);
  assert.equal(adapter.status().cash.shopSel, 1, 'owned item 130 advances shop selection to item 131');
  assert.deepEqual(h.game.itemSlots, [keywordKeyId]);
  assert.equal(h.game.collSwitch, keywordCollBit);
  assert.equal(adapter.status().titleNotice, null);
  const shopPaint = adapter.paint();
  assert.equal(shopPaint?.kind, 'rop2-cash-shop');
  assert.equal(shopPaint.notice, undefined);
  assert.ok(shopPaint.audit.some((d) => d.kind === 'text' && d.text === '보유'));
});

function openCashShop(h) {
  const { adapter } = h;
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // start -> menu
  assert.equal(adapter.status().phase, 'menu');
  const cashRow = ROP2_MAIN_MENU_ROWS.findIndex((r) => r.target === 'cash-shop');
  assert.ok(cashRow > 0, 'cash-shop row exists on main menu');
  while (adapter.status().cursor !== cashRow) assert.equal(adapter.handleKey('down'), 'move');
  assert.equal(adapter.status().cursor, cashRow);
  assert.equal(adapter.handleKey('Enter'), 'activate-cash-shop'); // -> cash shop
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.status().cash.screen, 'shop');
}

function driveCashToPending(adapter) {
  const confirmLeftX = ROP2_CASH_CONFIRM.rows.x0 - (ROP2_CASH_CONFIRM.rows.w >> 1);
  const confirmRightX = ROP2_CASH_CONFIRM.rows.x1 - (ROP2_CASH_CONFIRM.rows.w >> 1);
  assert.equal(adapter.handleKey('Enter'), 'cash-detail'); // detail (yes selected on left)
  assert.equal(adapter.status().cash.screen, 'detail');
  assert.equal(adapter.status().cash.cashBuy, 1);

  assert.equal(adapter.handleKey('Enter'), 'cash-confirm-a'); // confirmA (확인 selected on left)
  assert.equal(adapter.status().cash.screen, 'confirmA');
  assert.equal(adapter.status().cash.cashBuy, 1);

  assert.equal(adapter.handleKey('Enter'), 'cash-confirm-b'); // confirmB (cursor starts on right 취소)
  assert.equal(adapter.status().cash.screen, 'confirmB');
  assert.equal(adapter.status().cash.cashBuy, 0);
  const confirmNoPaint = adapter.paint();
  assert.equal(confirmNoPaint?.kind, 'rop2-cash-confirm');
  assert.deepEqual(
    confirmNoPaint.audit.filter((d) => d.kind === 'sel-rect').map((d) => [d.x, d.selected]),
    [[confirmLeftX, false], [confirmRightX, true]],
  );

  assert.equal(adapter.handleKey('left'), 'move'); // right 취소 -> left *확인
  assert.equal(adapter.status().cash.cashBuy, 1);
  const confirmYesPaint = adapter.paint();
  assert.equal(confirmYesPaint?.kind, 'rop2-cash-confirm');
  assert.deepEqual(
    confirmYesPaint.audit.filter((d) => d.kind === 'sel-rect').map((d) => [d.x, d.selected]),
    [[confirmLeftX, true], [confirmRightX, false]],
  );

  assert.equal(adapter.handleKey('Enter'), 'cash-attempt'); // pending
  assert.equal(adapter.status().cash.screen, 'pending');
}

test('ROP2-B19 cash purchase refusal: bag-full notice paints, no success frame, retry purchases once', () => {
  const h = createPaintableTitleHarness();
  const { adapter } = h;
  const keywordKeyId = COLLECTION_ITEM_TYPES.keyword;
  const profileKeyId = COLLECTION_ITEM_TYPES.profile;
  const fullSlots = Array.from({ length: ROP2_ITEM_SLOT_COUNT }, (_, i) => i + 1);
  assert.equal(fullSlots.includes(keywordKeyId), false);
  assert.equal(fullSlots.includes(profileKeyId), false);
  h.seedStoredItems(fullSlots, 0, { syncLive: true });

  openCashShop(h);
  assert.deepEqual(adapter.status().cash.owned, [false, false]);
  assert.equal(adapter.status().cash.shopSel, 0);

  driveCashToPending(adapter);
  adapter.tick(50, 0, { deferBridgeTail: true });
  const pendingPaint = adapter.paint();
  assert.equal(pendingPaint?.kind, 'rop2-net-connecting');
  assert.equal(pendingPaint.notice, undefined);
  assert.deepEqual(h.purchases, [], 'purchase waits until host-frame tail flush');

  assert.equal(adapter.flushHostFrameTail(), false, 'refused completion reports no success');
  assert.equal(adapter.status().cash.screen, 'shop', 'refusal lands back on the shop list');
  assert.equal(adapter.status().cash.successItem, undefined, 'no false success item');
  assert.deepEqual(adapter.status().cash.owned, [false, false]);
  assert.equal(adapter.status().cash.shopSel, 0);
  assert.equal(adapter.status().titleNotice, '가방이 가득 찼습니다');
  assert.match(h.dataset.rop2TitleError ?? '', /bag-full/);
  assert.deepEqual(h.purchases, [0]);
  assert.equal(h.game.itemSlots.length, ROP2_ITEM_SLOT_COUNT, 'bag stays at 12-slot cap');
  assert.equal(h.game.itemSlots.includes(keywordKeyId), false, 'item 130 not inserted into full bag');
  assert.equal(h.game.collSwitch, 0);
  assert.deepEqual(h.readStoredItems(), { itemSlots: fullSlots, collSwitch: 0 });
  assertCashNoticePainted(h, '가방이 가득 찼습니다', '키워드 컬렉션 열쇠');

  assert.equal(adapter.handleKey('down'), 'move', 'keys navigate away from the failure');
  assert.equal(adapter.status().titleNotice, null);
  assert.equal(adapter.status().cash.shopSel, 1);
  const movedPaint = adapter.paint();
  assert.equal(movedPaint?.kind, 'rop2-cash-shop');
  assert.equal(movedPaint.notice, undefined);

  const freedSlots = fullSlots.slice(0, ROP2_ITEM_SLOT_COUNT - 1);
  h.seedStoredItems(freedSlots, 0, { syncLive: true });
  driveCashToPending(adapter);
  adapter.tick(50, 1, { deferBridgeTail: true });
  const retryPendingPaint = adapter.paint();
  assert.equal(retryPendingPaint?.kind, 'rop2-net-connecting');
  assert.equal(retryPendingPaint.notice, undefined);
  assert.deepEqual(h.purchases, [0]);

  assert.equal(adapter.flushHostFrameTail(), true, 'retry completes the purchase');
  assert.equal(adapter.status().cash.screen, 'success');
  assert.equal(adapter.status().cash.successItem, 1);
  assert.deepEqual(adapter.status().cash.owned, [false, true]);
  assert.equal(adapter.status().titleNotice, null);
  assert.deepEqual(h.purchases, [0, 1]);
  const expectedSlots = [...freedSlots, profileKeyId];
  const expectedCollSwitch = 1 << COLLECTION_ITEM_BITS[profileKeyId];
  assert.equal(h.game.itemSlots.length, ROP2_ITEM_SLOT_COUNT);
  assert.deepEqual(h.game.itemSlots, expectedSlots);
  assert.equal(h.game.collSwitch, expectedCollSwitch);
  assert.deepEqual(h.readStoredItems(), { itemSlots: expectedSlots, collSwitch: expectedCollSwitch });

  assert.equal(adapter.flushHostFrameTail(), false, 'a second flush cannot double-buy');
  assert.deepEqual(h.purchases, [0, 1]);
  assert.deepEqual(h.game.itemSlots, expectedSlots);
  const composed = adapter.paint();
  assert.ok(composed);
  assert.equal(composed.kind, 'rop2-cash-success');
  assert.equal(composed.notice, undefined, 'no stale failure strip over the success frame');
  assert.ok(
    composed.audit.some((d) => d.kind === 'image' && d.bank === 'I' && d.child === ROP2_CASH_SHOP.icon.child0 + 1),
    'success frame paints the bought cash item icon (131)',
  );

  assert.equal(adapter.handleKey('Enter'), 'cash-shop');
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.deepEqual(adapter.status().cash.owned, [false, true]);
  assert.equal(adapter.status().cash.shopSel, 0, 'only unowned item 130 remains selectable');
});

test('ROP2-B19 cash purchase read refusal: keeps selection 1 when both unowned, paints read notice, and retries 131 once', () => {
  const h = createPaintableTitleHarness({ flags: { ownedSlots: [4] } });
  const { adapter } = h;
  const profileKeyId = COLLECTION_ITEM_TYPES.profile;
  const profileCollBit = 1 << COLLECTION_ITEM_BITS[profileKeyId];

  openCashShop(h);
  assert.deepEqual([adapter.status().cash.owned, adapter.status().cash.shopSel], [[false, false], 0]);
  assert.equal(adapter.handleKey('down'), 'move');
  assert.equal(adapter.status().cash.shopSel, 1);

  driveCashToPending(adapter);
  h.flags.loadRefused = true;
  adapter.tick(50, 0, { deferBridgeTail: true });
  assert.equal(adapter.flushHostFrameTail(), false, 'storage-read-failed refuses completion');
  const refused = adapter.status();
  assert.deepEqual(
    [refused.cash.screen, refused.cash.successItem, refused.cash.owned, refused.cash.shopSel, refused.titleNotice],
    ['shop', undefined, [false, false], 1, '불러오기 실패'],
  );
  assert.match(h.dataset.rop2TitleError ?? '', /storage-read-failed/);
  assert.deepEqual({ p: h.purchases, s: h.game.itemSlots, c: h.game.collSwitch, d: h.readStoredItems() }, { p: [1], s: [4], c: 0, d: { itemSlots: [4], collSwitch: 0 } });
  const refusedPaint = assertCashNoticePainted(h, '불러오기 실패', '프로필 컬렉션 열쇠');
  assert.deepEqual(refusedPaint.audit.filter((d) => d.kind === 'alpha-rect').map((d) => d.rgb), ['#383c32', '#7a7d6d']);

  h.flags.loadRefused = false;
  driveCashToPending(adapter);
  adapter.tick(50, 1, { deferBridgeTail: true });
  assert.equal(adapter.flushHostFrameTail(), true, 'same-item retry completes');
  assert.equal(adapter.flushHostFrameTail(), false, 'second flush cannot double-buy');
  const retried = adapter.status();
  assert.deepEqual([retried.cash.screen, retried.cash.successItem, retried.cash.owned, retried.titleNotice], ['success', 1, [false, true], null]);
  assert.deepEqual(
    { p: h.purchases, s: h.game.itemSlots, c: h.game.collSwitch, d: h.readStoredItems() },
    { p: [1, 1], s: [4, profileKeyId], c: profileCollBit, d: { itemSlots: [4, profileKeyId], collSwitch: profileCollBit } },
  );
  const successPaint = adapter.paint();
  assert.equal(successPaint?.kind, 'rop2-cash-success');
  assert.equal(successPaint.notice, undefined);
  assert.ok(successPaint.audit.some((d) => d.kind === 'image' && d.bank === 'I' && d.child === ROP2_CASH_SHOP.icon.child0 + 1));
});

test('ROP2-B19 run-lifecycle: refused new-run auto-save remounts on start with visible notice and live navigation', async () => {
  const h = createPaintableTitleHarness();
  const { adapter } = h;
  // Park the title on the trapped confirm/delete-notice phase the failed
  // run gets unmounted from (navigation there is swallowed by design).
  adapter.handleKey('up');
  adapter.handleKey('Enter');
  adapter.handleKey('left');
  assert.equal(adapter.handleKey('Enter'), 'delete-notice');
  assert.equal(adapter.status().deleteNotice, true);

  const statuses = [];
  const c = {
    canvas: { dataset: {} },
    patchPolicy: DEFAULT_ROP2_PATCH_POLICY,
    rop2Status: (m) => statuses.push(m),
    rop2ReleaseRunInterpreter: () => {},
    rop2: { session: { profile: {} } },
    state: {
      session: {
        gameStarted: false,
        startInFlight: false,
        fx: {},
        host: {
          pendingLoadWhat3: null,
          pendingLoadWhat5: false,
          audio: { handle() {} },
          title: adapter,
          saves: { beginNewGame: () => false },
        },
      },
      menu: { active: {}, lastResolvedCell: 'x' },
    },
  };
  createRop2RunLifecycleHost(c);
  await c.startRop2Run('new');

  assert.equal(c.state.session.gameStarted, false, 'no false run start');
  assert.equal(c.canvas.dataset.rop2SaveError, 'rop2 host: new game auto-save failed');
  assert.deepEqual(statuses, ['검은방 2 — 새 게임 저장에 실패했습니다. 보유한 컬렉션 아이템은 그대로 남아 있습니다.']);
  assert.equal(adapter.status().phase, 'start', 'remount lands on the start menu, not the trapped notice');
  assert.equal(adapter.status().deleteNotice, false);
  assert.equal(adapter.status().confirmKind, null);
  assert.equal(adapter.status().titleNotice, '저장 실패');
  assertNoticePainted(h, '저장 실패');

  const selBefore = adapter.status().startSel;
  assert.equal(adapter.handleKey('down'), 'move', 'navigation is active after the remount');
  assert.notEqual(adapter.status().startSel, selBefore);
  assert.equal(adapter.status().titleNotice, null, 'navigation dismisses the notice');
});
