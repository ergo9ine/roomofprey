// M5a Classic core contract (black-box): Pack-3 framebuffer/renderer
// promotion from the Classic platform core, the declarative Pack-3
// host-policy catalog (ROP3-B01..B35 + ROP3-D1), and the RoP3 descriptor.
// Pure Node (`node:test` + `node:assert/strict`); behaviour is exercised
// through public imports only, with no source-text pinning.
import assert from 'node:assert/strict';
import test from 'node:test';

import { ClassicSurfaceRenderer } from '../../../src/platform/classic/classic-surface-renderer.js';
import { ClassicFb565 } from '../../../src/platform/classic/fb565-factory.js';
import { opFillRect565 } from '../../../src/platform/render565/draw-list.js';
import {
  ROP3_FB_HEIGHT,
  ROP3_FB_WIDTH,
  Rop3Fb565,
} from '../../../src/packs/rop3/presentation/render/rop3-fb565.js';
import {
  Rop3Renderer,
  getRop3RendererForCanvas,
} from '../../../src/packs/rop3/presentation/render/rop3-renderer.js';
import {
  ROP3_APPROVED_PATCHES,
  ROP3_HOST_PATCH_CATALOG,
  ROP3_HOST_PATCH_DOMAINS,
  createRoP3PatchAdapter,
  createRoP3PatchPolicy,
  evaluateRoP3PatchDomain,
  fireRoP3Patch,
  isRoP3PatchEnabled,
  resolveRoP3Policy,
} from '../../../src/packs/rop3/domain/patches/index.js';
import {
  ROP3_DESCRIPTOR,
  ROP3_HUD_DESCRIPTOR,
} from '../../../src/packs/rop3/descriptor.js';

function assertWordsIdentical(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: length`);
  for (let i = 0; i < expected.length; i += 1) {
    if (actual[i] !== expected[i]) {
      assert.fail(`${label}: first mismatching index ${i}: ${actual[i]} !== ${expected[i]}`);
    }
  }
}

function makePolicy(mode, events) {
  return createRoP3PatchPolicy({ mode, onPatchFired: (event) => events.push(event) });
}

test('Rop3Fb565 extends ClassicFb565, supports onMutate, and clone() is independent', () => {
  let dirtyCount = 0;
  const fb = new Rop3Fb565(4, 2, { onMutate: () => { dirtyCount += 1; } });
  assert.ok(fb instanceof ClassicFb565, 'Rop3Fb565 extends ClassicFb565');
  assert.equal(fb.kind, 'rop3-fb565');
  assert.equal(fb.workingExpansion, 'replicate');
  assert.equal(fb.width, 4);
  assert.equal(fb.height, 2);
  assert.equal(ROP3_FB_WIDTH, 240);
  assert.equal(ROP3_FB_HEIGHT, 400);

  fb.fillRect565(0, 0, 2, 1, 0xf800);
  assert.ok(dirtyCount >= 1, 'onMutate fires on framebuffer mutations');
  fb.words.set([0x1234, 0x8000, 0xffff, 0x0001, 0x07e0, 0xf800, 0x001f, 0x2a4b]);
  fb.setClip(1, 1, 2, 1);
  fb.saveClip();

  const copy = fb.clone();
  assert.ok(copy instanceof Rop3Fb565, 'clone stays a Rop3Fb565');
  assert.ok(copy instanceof ClassicFb565, 'clone stays a ClassicFb565');
  assert.notEqual(copy, fb);
  assert.equal(copy.kind, 'rop3-fb565');
  assert.equal(copy.workingExpansion, 'replicate');
  assertWordsIdentical(copy.words, fb.words, 'clone words');
  assert.deepEqual(copy.clip, fb.clip, 'clone clip');

  copy.words[0] = 0;
  copy.clip.x = 99;
  assert.equal(fb.words[0], 0x1234, 'clone words are independent');
  assert.notEqual(fb.clip.x, 99, 'clone clip is independent');
});

test('Rop3Renderer extends ClassicSurfaceRenderer, maps canvases, and coalesces presents', async () => {
  const canvas = { width: 240, height: 400 };
  const renderer = new Rop3Renderer(canvas);
  assert.ok(renderer instanceof ClassicSurfaceRenderer, 'Rop3Renderer extends ClassicSurfaceRenderer');
  assert.ok(renderer.fb instanceof Rop3Fb565, 'renderer fb is a Rop3Fb565');
  assert.ok(renderer.fb instanceof ClassicFb565, 'renderer fb is a ClassicFb565');
  assert.equal(renderer.fb.width, 240);
  assert.equal(renderer.fb.height, 400);
  assert.equal(renderer.fb.kind, 'rop3-fb565');
  assert.equal(renderer.fb.workingExpansion, 'replicate');

  assert.equal(getRop3RendererForCanvas(canvas), renderer);
  assert.equal(getRop3RendererForCanvas({}), null);
  assert.equal(getRop3RendererForCanvas(null), null);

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
  assert.equal(presents, 1, 'multiple mutations in one turn coalesce into one present');

  renderer.beginPresentBatch();
  renderer.fb.fillRect565(4, 0, 1, 1, 0x001f);
  await Promise.resolve();
  assert.equal(presents, 1, 'batched mutations stay deferred');
  renderer.endPresentBatch();
  await Promise.resolve();
  assert.equal(presents, 2, 'ending batch flushes one present');

  // Named snapshots inherited from ClassicSurfaceRenderer.
  assert.ok(renderer.captureSnapshot('menu'));
  renderer.fb.fillRect565(0, 0, 1, 1, 0x0000);
  assert.equal(renderer.restoreSnapshot('menu'), true);
  assert.equal(renderer.fb.words[0], 0xf800);

  // Draw-list execution works headlessly.
  const list = { ops: [opFillRect565(0, 0, 1, 1, 0x1234)] };
  assert.equal(renderer.executeDrawList(list).executed, 1);
  assert.equal(renderer.fb.words[0], 0x1234);

  renderer.dispose();
  assert.equal(disposals, 1);
  assert.equal(renderer.present(), false);
  renderer.dispose();
  assert.equal(disposals, 1);
});

test('ROP3 host-policy catalog partitions every approved patch ID (ROP3-B01..B35 + ROP3-D1) exactly once', () => {
  const approvedIds = Object.keys(ROP3_APPROVED_PATCHES);
  const expected = new Set([
    ...Array.from({ length: 35 }, (_, i) => `ROP3-B${String(i + 1).padStart(2, '0')}`),
    'ROP3-D1',
  ]);
  assert.equal(approvedIds.length, expected.size);
  for (const id of approvedIds) assert.ok(expected.has(id), `unexpected approved id ${id}`);

  assert.deepEqual(
    Object.keys(ROP3_HOST_PATCH_CATALOG).sort(),
    [...ROP3_HOST_PATCH_DOMAINS].sort(),
  );
  assert.deepEqual([...ROP3_HOST_PATCH_CATALOG.net], ['ROP3-D1']);

  const counts = new Map();
  let total = 0;
  for (const domain of ROP3_HOST_PATCH_DOMAINS) {
    const ids = ROP3_HOST_PATCH_CATALOG[domain];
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

test('ROP3 host-policy dual-mode evaluation, both call shapes, and bound resolveRoP3Policy', () => {
  for (const domain of ROP3_HOST_PATCH_DOMAINS) {
    const ids = [...ROP3_HOST_PATCH_CATALOG[domain]];
    const strictEval = evaluateRoP3PatchDomain(domain, makePolicy('strict-original', []));
    assert.equal(strictEval.mode, 'strict-original');
    assert.deepEqual([...strictEval.enabled], []);
    assert.deepEqual([...strictEval.disabled], ids);

    const patchedEval = evaluateRoP3PatchDomain(domain, makePolicy('patched', []));
    assert.equal(patchedEval.mode, 'patched');
    assert.deepEqual([...patchedEval.enabled], ids);
    assert.deepEqual([...patchedEval.disabled], []);
  }

  const events = [];
  const patched = makePolicy('patched', events);
  // Host order and policy.js order both work through the barrel.
  assert.equal(isRoP3PatchEnabled(patched, 'ROP3-B01'), true);
  assert.equal(isRoP3PatchEnabled('ROP3-B01', patched), true);
  assert.equal(isRoP3PatchEnabled(patched, 'INVALID'), false);
  assert.equal(fireRoP3Patch(patched, 'ROP3-B01', 'm5a.host', { ok: true }), true);
  assert.equal(fireRoP3Patch('ROP3-D1', 'm5a.policy', { ok: 2 }, patched), true);
  assert.equal(events.length, 2);
  assert.equal(events[0].id, 'ROP3-B01');
  assert.equal(events[1].id, 'ROP3-D1');

  const strictAdapter = createRoP3PatchAdapter(makePolicy('strict-original', []));
  assert.equal(strictAdapter.isEnabled('ROP3-B01'), false);
  assert.equal(strictAdapter.fire('ROP3-B01', 'm5a.strict'), false);
  assert.throws(() => strictAdapter.evaluateDomain('unknown'), RangeError);

  const sessionSeen = [];
  const session = {
    effectivePatchPolicy() {
      sessionSeen.push(this);
      return patched;
    },
  };
  assert.equal(resolveRoP3Policy({ session }), patched);
  assert.deepEqual(sessionSeen, [session]);
});

test('ROP3 descriptor and HUD contract match Pack 3 invariants', () => {
  assert.equal(ROP3_DESCRIPTOR.id, 3);
  assert.equal(ROP3_DESCRIPTOR.slug, 'rop3');
  assert.equal(ROP3_DESCRIPTOR.dataBase, 'assets3/');
  assert.equal(ROP3_DESCRIPTOR.storageNamespace, 'roomofprey3.');
  assert.deepEqual(ROP3_DESCRIPTOR.logical, { width: 240, height: 400 });
  assert.equal(ROP3_HUD_DESCRIPTOR.logical.W, 240);
  assert.equal(ROP3_HUD_DESCRIPTOR.logical.H, 400);
});
