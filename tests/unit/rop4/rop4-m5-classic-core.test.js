// M5b Classic core contract (black-box): Pack-4 framebuffer/renderer
// promotion from the Classic platform core, the declarative Pack-4
// host-policy catalog (ROP4-B01..B44 + ROP4-D01..D02), the RoP4
// descriptor, and pack4-js-driver title sentinels.
// Pure Node (`node:test` + `node:assert/strict`); behaviour is exercised
// through public imports only, with no source-text pinning.
import assert from 'node:assert/strict';
import test from 'node:test';

import { ClassicSurfaceRenderer } from '../../../src/platform/classic/classic-surface-renderer.js';
import { ClassicFb565 } from '../../../src/platform/classic/fb565-factory.js';
import {
  ROP4_FB_HEIGHT,
  ROP4_FB_WIDTH,
  ROP4_TRANSPARENT_KEY,
  Rop4Fb565,
} from '../../../src/packs/rop4/presentation/render/rop4-fb565.js';
import {
  Rop4Renderer,
  getRop4RendererForCanvas,
} from '../../../src/packs/rop4/presentation/render/rop4-renderer.js';
import {
  ROP4_HOST_PATCH_CATALOG,
  ROP4_HOST_PATCH_DOMAINS,
  ROP4_PATCH_CATALOG,
  createRoP4PatchAdapter,
  createRoP4PatchPolicy,
  evaluateRoP4PatchDomain,
  fireRoP4Patch,
  isRoP4PatchEnabled,
  resolveRoP4Policy,
} from '../../../src/packs/rop4/domain/patches/index.js';
import { ROP4_DESCRIPTOR } from '../../../src/packs/rop4/descriptor.js';
import { createEpisodeDriver } from '../../../tools/diff-harness/drivers/pack4-js-driver.mjs';

function assertWordsIdentical(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: length`);
  for (let i = 0; i < expected.length; i += 1) {
    if (actual[i] !== expected[i]) {
      assert.fail(`${label}: first mismatching index ${i}: ${actual[i]} !== ${expected[i]}`);
    }
  }
}

function makePolicy(mode, events) {
  return createRoP4PatchPolicy({ mode, onPatchFired: (event) => events.push(event) });
}

test('Rop4Fb565 extends ClassicFb565 with zero-copy views, snapshots, onMutate, and independent clone', () => {
  let dirtyCount = 0;
  const fb = new Rop4Fb565(8, 4, { onMutate: () => { dirtyCount += 1; } });
  assert.ok(fb instanceof ClassicFb565, 'Rop4Fb565 extends ClassicFb565');
  assert.equal(fb.kind, 'rop4-fb565');
  assert.equal(fb.workingExpansion, 'replicate');
  assert.equal(ROP4_FB_WIDTH, 400);
  assert.equal(ROP4_FB_HEIGHT, 240);
  assert.equal(ROP4_TRANSPARENT_KEY, 0xf81f);
  assert.equal(fb.w, 8);
  assert.equal(fb.h, 4);
  assert.equal(fb.px, fb.words);
  assert.equal(fb.data, fb.words);
  assert.equal(fb.asSurface4().px, fb.words);
  assert.equal(fb.asUiFb565().data, fb.words);

  fb.fillRect565(0, 0, 2, 1, 0xf800);
  assert.ok(dirtyCount >= 1, 'onMutate fires on mutation');
  const snap = fb.snapshotWords();
  fb.fillRect565(0, 0, 2, 1, 0x07e0);
  assert.equal(fb.words[0], 0x07e0);
  assert.equal(fb.restoreWords(snap), true);
  assert.equal(fb.words[0], 0xf800);
  assert.throws(() => fb.restoreWords(new Uint16Array(2)), RangeError);

  fb.setClip(1, 1, 3, 2);
  fb.saveClip();
  const copy = fb.clone();
  assert.ok(copy instanceof Rop4Fb565);
  assert.ok(copy instanceof ClassicFb565);
  assert.notEqual(copy, fb);
  assertWordsIdentical(copy.words, fb.words, 'clone words');
  copy.words[0] = 0x1234;
  copy.clip.x = 99;
  assert.equal(fb.words[0], 0xf800);
  assert.notEqual(fb.clip.x, 99);
});

test('Rop4Renderer extends ClassicSurfaceRenderer without asset store, coalesces presents, and wraps display layouts', async () => {
  const canvas = { width: 400, height: 240 };
  const renderer = new Rop4Renderer(canvas);
  assert.ok(renderer instanceof ClassicSurfaceRenderer);
  assert.ok(renderer.fb instanceof Rop4Fb565);
  assert.ok(renderer.fb instanceof ClassicFb565);
  assert.equal(renderer.fb.width, 400);
  assert.equal(renderer.fb.height, 240);
  assert.equal(renderer.assetStore, null);
  assert.equal(renderer.cache, null);
  assert.equal(getRop4RendererForCanvas(canvas), renderer);
  assert.equal(getRop4RendererForCanvas(null), null);
  await assert.rejects(renderer.loadImage('/missing.png', 'png'), /asset store unavailable/);

  let presents = 0;
  let disposals = 0;
  assert.equal(renderer.installPresentation({
    presentFb() {
      presents += 1;
      return true;
    },
    dispose() {
      disposals += 1;
    },
  }), true);

  renderer.fb.fillRect565(0, 0, 2, 2, 0xf800);
  renderer.fb.fillRect565(2, 0, 2, 2, 0x07e0);
  await Promise.resolve();
  assert.equal(presents, 1, 'same-turn mutations coalesce');

  renderer.beginPresentBatch();
  renderer.fb.fillRect565(4, 0, 1, 1, 0x001f);
  await Promise.resolve();
  assert.equal(presents, 1, 'batched mutations stay deferred');
  renderer.endPresentBatch();
  await Promise.resolve();
  assert.equal(presents, 2, 'batch close flushes once');

  // Named snapshots inherited from ClassicSurfaceRenderer.
  assert.ok(renderer.captureSnapshot('bg'));
  renderer.fb.fillRect565(0, 0, 1, 1, 0x0000);
  assert.equal(renderer.restoreSnapshot('bg'), true);
  assert.equal(renderer.fb.words[0], 0xf800);

  // paintGfxOps / executeDrawList / renderDrawList work headlessly.
  const list = { format: 'rop4-draw-list-v1', width: 400, height: 240, ops: [{ kind: 'fillRect', x: 0, y: 0, w: 2, h: 2, argb: 0xff0000ff }] };
  assert.ok(renderer.paintGfxOps([]));
  const execRes = renderer.executeDrawList(list);
  assert.ok(execRes);
  assert.equal(renderer.lastDrawList, list);
  const renderRes = renderer.renderDrawList(list, { present: false });
  assert.ok(renderRes);
  assert.equal(presents, 2);

  renderer.dispose();
  assert.equal(disposals, 1);
  assert.equal(renderer.present(), false);
  renderer.dispose();
  assert.equal(disposals, 1);
});

test('ROP4 host-policy catalog partitions all 46 approved patch IDs (ROP4-B01..B44 + D01..D02) exactly once', () => {
  const approvedIds = Object.keys(ROP4_PATCH_CATALOG);
  const expected = new Set([
    ...Array.from({ length: 44 }, (_, i) => `ROP4-B${String(i + 1).padStart(2, '0')}`),
    'ROP4-D01',
    'ROP4-D02',
  ]);
  assert.equal(approvedIds.length, expected.size);
  for (const id of approvedIds) assert.ok(expected.has(id), `unexpected approved id ${id}`);

  assert.deepEqual(
    Object.keys(ROP4_HOST_PATCH_CATALOG).sort(),
    [...ROP4_HOST_PATCH_DOMAINS].sort(),
  );
  assert.deepEqual([...ROP4_HOST_PATCH_CATALOG.net], ['ROP4-D01', 'ROP4-D02']);

  const counts = new Map();
  let total = 0;
  for (const domain of ROP4_HOST_PATCH_DOMAINS) {
    const ids = ROP4_HOST_PATCH_CATALOG[domain];
    assert.ok(Array.isArray(ids) && ids.length > 0, `domain ${domain} non-empty`);
    for (const id of ids) {
      total += 1;
      assert.ok(expected.has(id), `unknown catalog id ${id}`);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  assert.equal(total, expected.size);
  for (const id of expected) {
    assert.equal(counts.get(id), 1, `${id} appears exactly once`);
  }
});

test('ROP4 host-policy dual-mode evaluation, both call shapes, and bound resolveRoP4Policy', () => {
  for (const domain of ROP4_HOST_PATCH_DOMAINS) {
    const ids = [...ROP4_HOST_PATCH_CATALOG[domain]];
    const strictEval = evaluateRoP4PatchDomain(domain, makePolicy('strict-original', []));
    assert.equal(strictEval.mode, 'strict-original');
    assert.deepEqual([...strictEval.enabled], []);
    assert.deepEqual([...strictEval.disabled], ids);

    const patchedEval = evaluateRoP4PatchDomain(domain, makePolicy('patched', []));
    assert.equal(patchedEval.mode, 'patched');
    assert.deepEqual([...patchedEval.enabled], ids);
    assert.deepEqual([...patchedEval.disabled], []);
  }

  const events = [];
  const patched = makePolicy('patched', events);
  assert.equal(isRoP4PatchEnabled(patched, 'ROP4-B01'), true);
  assert.equal(isRoP4PatchEnabled('ROP4-B01', patched), true);
  assert.equal(isRoP4PatchEnabled(patched, 'INVALID'), false);
  assert.equal(fireRoP4Patch(patched, 'ROP4-B01', 'm5b.host', { ok: true }), true);
  assert.equal(fireRoP4Patch('ROP4-D01', 'm5b.policy', { ok: 2 }, patched), true);
  assert.equal(events.length, 2);
  assert.equal(events[0].id, 'ROP4-B01');
  assert.equal(events[1].id, 'ROP4-D01');

  const strictAdapter = createRoP4PatchAdapter(makePolicy('strict-original', []));
  assert.equal(strictAdapter.isEnabled('ROP4-B01'), false);
  assert.equal(strictAdapter.fire('ROP4-B01', 'm5b.strict'), false);
  assert.throws(() => strictAdapter.evaluateDomain('unknown'), RangeError);

  const sessionSeen = [];
  const session = {
    effectivePatchPolicy() {
      sessionSeen.push(this);
      return patched;
    },
  };
  assert.equal(resolveRoP4Policy({ session }), patched);
  assert.deepEqual(sessionSeen, [session]);
});

test('ROP4 descriptor and pack4-js-driver title sentinels match invariants', async () => {
  assert.equal(ROP4_DESCRIPTOR.id, 4);
  assert.equal(ROP4_DESCRIPTOR.slug, 'rop4');
  assert.equal(ROP4_DESCRIPTOR.dataBase, 'assets4/');
  assert.equal(ROP4_DESCRIPTOR.storageNamespace, 'roomofprey4.');
  assert.equal(ROP4_DESCRIPTOR.orientation, 'landscape');
  assert.deepEqual(ROP4_DESCRIPTOR.logical, { width: 400, height: 240 });

  const driver = await createEpisodeDriver({ entry: 'title', seed: 1 });
  try {
    const step0 = driver.step({ kind: 'read' }, 0);
    assert.equal(step0.step, 0);
    assert.equal(step0.ledgers, null);
    assert.equal(step0.visual, null);
    assert.equal(typeof step0.state.rngSeedWord, 'number');
  } finally {
    driver.close();
  }
});
