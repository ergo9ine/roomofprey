// M4 Classic core contract (black-box): Pack-2 framebuffer/renderer
// promotion from the Classic platform core, the declarative Pack-2
// host-policy catalog, and the pack2-js-driver title sentinels.
// Pure Node (`node:test` + `node:assert/strict`); behaviour is exercised
// through the public imports only, with no source-text pinning.
import assert from 'node:assert/strict';
import test from 'node:test';

import { ClassicSurfaceRenderer } from '../../../src/platform/classic/classic-surface-renderer.js';
import { ClassicFb565 } from '../../../src/platform/classic/fb565-factory.js';
import { opFillRect565 } from '../../../src/platform/render565/draw-list.js';
import { Rop2Fb565 } from '../../../src/packs/rop2/presentation/render/rop2-fb565.js';
import {
  Rop2Renderer,
  getRop2RendererForCanvas,
} from '../../../src/packs/rop2/presentation/render/rop2-renderer.js';
import {
  ROP2_APPROVED_PATCHES,
  createRoP2PatchPolicy,
} from '../../../src/packs/rop2/domain/patches/policy.js';
import {
  ROP2_HOST_PATCH_CATALOG,
  ROP2_HOST_PATCH_DOMAINS,
  createRoP2PatchAdapter,
  evaluateRoP2PatchDomain,
  resolveRoP2Policy,
} from '../../../src/packs/rop2/domain/patches/host-policy.js';
import { createEpisodeDriver } from '../../../tools/diff-harness/drivers/pack2-js-driver.mjs';

/** Byte-identical TypedArray comparison via index loop (never deepEqual). */
function assertWordsIdentical(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: length`);
  for (let i = 0; i < expected.length; i += 1) {
    if (actual[i] !== expected[i]) {
      assert.fail(`${label}: first mismatching index ${i}: ${actual[i]} !== ${expected[i]}`);
    }
  }
}

function makePolicy(mode, events) {
  return createRoP2PatchPolicy({ mode, onPatchFired: (event) => events.push(event) });
}

test('Rop2Fb565 extends ClassicFb565 and clone() is an independent copy', () => {
  const fb = new Rop2Fb565(4, 2);
  assert.ok(fb instanceof ClassicFb565, 'Rop2Fb565 extends ClassicFb565');
  assert.equal(fb.kind, 'rop2-fb565');
  assert.equal(fb.workingExpansion, 'replicate');
  assert.equal(fb.width, 4);
  assert.equal(fb.height, 2);

  fb.words.set([0x1234, 0x8000, 0xffff, 0x0001, 0x07e0, 0xf800, 0x001f, 0x2a4b]);
  fb.setClip(1, 1, 2, 1);
  fb.saveClip();

  const copy = fb.clone();
  assert.ok(copy instanceof Rop2Fb565, 'clone stays a Rop2Fb565');
  assert.ok(copy instanceof ClassicFb565, 'clone stays a ClassicFb565');
  assert.notEqual(copy, fb);
  assert.equal(copy.kind, 'rop2-fb565');
  assert.equal(copy.workingExpansion, 'replicate');
  assert.equal(copy.width, 4);
  assert.equal(copy.height, 2);
  assertWordsIdentical(copy.words, fb.words, 'clone words');
  assert.deepEqual(copy.clip, fb.clip, 'clone clip');
  assert.notEqual(copy._clipStack, fb._clipStack, 'clone clip stack is its own array');
  assert.equal(copy._clipStack.length, fb._clipStack.length, 'clone clip stack depth');

  copy.words[0] = 0;
  copy.clip.x = 99;
  if (copy._clipStack.length > 0) copy._clipStack[0].x = 99;
  assert.equal(fb.words[0], 0x1234, 'clone words are independent');
  assert.notEqual(fb.clip.x, 99, 'clone clip is independent');
  if (fb._clipStack.length > 0) {
    assert.notEqual(fb._clipStack[0].x, 99, 'clone clip-stack entries are independent');
  }
});

test('Rop2Renderer extends ClassicSurfaceRenderer and maps canvas objects', () => {
  const canvas = {};
  const renderer = new Rop2Renderer(canvas);
  assert.ok(renderer instanceof ClassicSurfaceRenderer, 'Rop2Renderer extends ClassicSurfaceRenderer');
  assert.ok(renderer.fb instanceof Rop2Fb565, 'renderer fb is a Rop2Fb565');
  assert.ok(renderer.fb instanceof ClassicFb565, 'renderer fb is a ClassicFb565');
  assert.equal(renderer.fb.width, 240);
  assert.equal(renderer.fb.height, 400);
  assert.equal(renderer.fb.kind, 'rop2-fb565');
  assert.equal(renderer.fb.workingExpansion, 'replicate');

  assert.equal(getRop2RendererForCanvas(canvas), renderer, 'canvas object maps to its live renderer');
  assert.equal(getRop2RendererForCanvas({}), null, 'unregistered canvas object maps to null');
  assert.equal(getRop2RendererForCanvas(null), null);
  assert.equal(getRop2RendererForCanvas(undefined), null);
  assert.equal(getRop2RendererForCanvas('canvas'), null);
  assert.equal(getRop2RendererForCanvas(42), null);

  const replacement = new Rop2Renderer(canvas);
  assert.equal(getRop2RendererForCanvas(canvas), replacement, 'a second renderer on the canvas replaces the mapping');

  const headless = new Rop2Renderer(null);
  assert.ok(headless instanceof ClassicSurfaceRenderer);
  assert.equal(headless.canvas, null);
  assert.equal(getRop2RendererForCanvas(null), null, 'null canvas stays unmapped');
});

test('Rop2Renderer draw-list, snapshot/restore and byte parity', () => {
  const renderer = new Rop2Renderer(null);
  assert.equal(renderer.lastDrawList, null, 'lastDrawList starts null');

  const list = {
    ops: [opFillRect565(0, 0, 2, 2, 0xf800), opFillRect565(2, 0, 2, 2, 0x07e0)],
  };
  const executed = renderer.executeDrawList(list);
  assert.equal(executed.executed, 2);
  assert.equal(renderer.lastDrawList, list, 'live-fb run is remembered');
  assert.equal(renderer.fb.words[0], 0xf800);
  assert.equal(renderer.fb.words[2], 0x07e0);

  const other = new Rop2Fb565(8, 8);
  const custom = renderer.executeDrawList([opFillRect565(0, 0, 1, 1, 0xffff)], { fb: other });
  assert.equal(custom.executed, 1);
  assert.equal(other.words[0], 0xffff, 'custom fb painted');
  assert.equal(renderer.lastDrawList, list, 'custom-fb run is not remembered');
  assert.equal(renderer.fb.words[0], 0xf800, 'live fb untouched by the custom run');

  const presentCalls = [];
  const presenter = {
    presentFb(fb) {
      presentCalls.push(fb);
      return true;
    },
  };
  assert.equal(renderer.installPresentation(presenter), true);
  const rendered = renderer.renderDrawList(list);
  assert.equal(rendered.executed, 2, 'renderDrawList returns the execute result');
  assert.equal(presentCalls.length, 1, 'present runs by default');
  assert.equal(presentCalls[0], renderer.fb, 'presenter received the live fb');
  renderer.renderDrawList(list, { present: false });
  assert.equal(presentCalls.length, 1, 'present: false skips present()');
  renderer.renderDrawList(list, { present: true });
  assert.equal(presentCalls.length, 2, 'present: true presents');
  renderer.renderDrawList(list, {});
  assert.equal(presentCalls.length, 3, 'empty opts presents');

  const snapshotRenderer = new Rop2Renderer(null);
  snapshotRenderer.fb.words[0] = 0x1234;
  snapshotRenderer.fb.words[1] = 0x8000;
  const snap = snapshotRenderer.snapshotFb();
  assert.ok(snap instanceof Rop2Fb565, 'snapshotFb returns a Rop2Fb565');
  assert.notEqual(snap, snapshotRenderer.fb);
  snapshotRenderer.fb.words[0] = 0x1111;
  assert.equal(snap.words[0], 0x1234, 'snapshot is a copy');
  snapshotRenderer.clear();
  assert.equal(snapshotRenderer.fb.words[0], 0);
  snapshotRenderer.restoreFb(snap);
  assertWordsIdentical(snapshotRenderer.fb.words, snap.words, 'restoreFb words');
  assert.throws(() => snapshotRenderer.restoreFb(new Rop2Fb565(2, 2)), TypeError);

  const bytes = snapshotRenderer.toRgb565Bytes();
  assert.equal(bytes.length, 240 * 400 * 2);
  assert.deepEqual([...bytes.subarray(0, 4)], [0x34, 0x12, 0x00, 0x80], 'little-endian RGB565 bytes');
  const out = new Uint8Array(240 * 400 * 2);
  assert.equal(snapshotRenderer.toRgb565Bytes(out), out, 'toRgb565Bytes reuses the output buffer');
  assert.deepEqual([...out.subarray(0, 4)], [0x34, 0x12, 0x00, 0x80]);
});

test('host-policy catalog partitions every approved patch exactly once', () => {
  const approvedIds = Object.keys(ROP2_APPROVED_PATCHES);
  const expectedIds = Array.from({ length: 26 }, (_, i) => `ROP2-B${String(i + 1).padStart(2, '0')}`);
  assert.deepEqual(approvedIds, expectedIds, 'approved patches are ROP2-B01..ROP2-B26');

  assert.deepEqual(
    Object.keys(ROP2_HOST_PATCH_CATALOG).sort(),
    [...ROP2_HOST_PATCH_DOMAINS].sort(),
    'catalog domains match the exported domain list',
  );

  const approved = new Set(approvedIds);
  const counts = new Map();
  let catalogTotal = 0;
  for (const domain of ROP2_HOST_PATCH_DOMAINS) {
    const ids = ROP2_HOST_PATCH_CATALOG[domain];
    assert.ok(Array.isArray(ids), `catalog domain ${domain} is an array`);
    assert.ok(ids.length > 0, `catalog domain ${domain} is non-empty`);
    for (const id of ids) {
      catalogTotal += 1;
      assert.ok(approved.has(id), `catalog id ${id} is an approved patch`);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  assert.equal(catalogTotal, approvedIds.length, 'catalog holds no extra ids');
  for (const id of approvedIds) {
    assert.equal(counts.get(id), 1, `${id} appears in exactly one catalog domain`);
  }
});

test('host-policy dual-mode evaluation and telemetry firing', () => {
  for (const domain of ROP2_HOST_PATCH_DOMAINS) {
    const ids = [...ROP2_HOST_PATCH_CATALOG[domain]];

    const strictEvents = [];
    const strictPolicy = makePolicy('strict-original', strictEvents);
    const strictEval = evaluateRoP2PatchDomain(domain, strictPolicy);
    assert.equal(strictEval.domain, domain);
    assert.equal(strictEval.mode, 'strict-original');
    assert.deepEqual([...strictEval.enabled], [], `${domain}: strict-original enables nothing`);
    assert.deepEqual([...strictEval.disabled], ids, `${domain}: strict-original disables every id`);

    const patchedEvents = [];
    const patchedPolicy = makePolicy('patched', patchedEvents);
    const patchedEval = evaluateRoP2PatchDomain(domain, patchedPolicy);
    assert.equal(patchedEval.domain, domain);
    assert.equal(patchedEval.mode, 'patched');
    assert.deepEqual([...patchedEval.enabled], ids, `${domain}: patched enables every id`);
    assert.deepEqual([...patchedEval.disabled], [], `${domain}: patched disables nothing`);
  }

  const strictEvents = [];
  const strictAdapter = createRoP2PatchAdapter(makePolicy('strict-original', strictEvents));
  assert.equal(strictAdapter.isEnabled('ROP2-B01'), false);
  assert.equal(strictAdapter.isEnabled('INVALID'), false);
  assert.equal(strictAdapter.fire('ROP2-B01', 'm4.test', { ok: true }), false);
  assert.equal(strictEvents.length, 0, 'strict-original fires no telemetry');
  assert.throws(() => strictAdapter.evaluateDomain('nonexistent'), RangeError);

  const patchedEvents = [];
  const patchedAdapter = createRoP2PatchAdapter(makePolicy('patched', patchedEvents));
  assert.equal(patchedAdapter.isEnabled('ROP2-B01'), true);
  assert.equal(patchedAdapter.isEnabled('INVALID'), false);
  assert.equal(patchedAdapter.fire('ROP2-B01', 'm4.test', { ok: true }), true);
  assert.equal(patchedEvents.length, 1, 'patched fires exactly one telemetry event');
  assert.equal(patchedEvents[0].id, 'ROP2-B01');
  assert.equal(patchedEvents[0].site, 'm4.test');
  assert.deepEqual(patchedEvents[0].detail, { ok: true });
  assert.deepEqual([...patchedEvents[0].channels], ['state', 'visual']);
  assert.deepEqual([...patchedEvents[0].paths], ['state', 'visual']);
});

test('resolveRoP2Policy binds this when calling effectivePatchPolicy()', () => {
  const policy = makePolicy('patched', []);

  const sessionSeen = [];
  const session = {
    effectivePatchPolicy() {
      sessionSeen.push(this);
      return policy;
    },
  };
  const sessionHandle = { session };
  assert.equal(resolveRoP2Policy(sessionHandle), policy, 'session policy resolves through the handle');
  assert.ok(sessionSeen.length > 0, 'session effectivePatchPolicy was called');
  assert.ok(sessionSeen.every((receiver) => receiver === session), 'session method is bound to the session');

  const handleSeen = [];
  const handle = {
    effectivePatchPolicy() {
      handleSeen.push(this);
      return policy;
    },
  };
  assert.equal(resolveRoP2Policy(handle), policy, 'handle policy resolves directly');
  assert.ok(handleSeen.length > 0, 'handle effectivePatchPolicy was called');
  assert.ok(handleSeen.every((receiver) => receiver === handle), 'handle method is bound to the handle');
});

/** Shared title-entry state sentinels for the pack2 driver. */
function assertTitleState(state, label) {
  assert.equal(state.bInGame, 0, `${label}: bInGame`);
  assert.equal(state.rankTimeMs, 359999000, `${label}: rankTimeMs`);
  assert.equal(state.audio.volumeLevel, 20, `${label}: audio.volumeLevel`);
  assert.equal(state.audio.vibrator, 1, `${label}: audio.vibrator`);
  assert.equal(state.audio.bgmPlaying, 0, `${label}: audio.bgmPlaying`);
  assert.equal(state.audio.currentBgmClipIdx, -1, `${label}: audio.currentBgmClipIdx`);
  assert.equal(state.audio.currentEffClipIdx, 0, `${label}: audio.currentEffClipIdx`);
  assert.equal(state.audio.sceneBgmIdx, 0, `${label}: audio.sceneBgmIdx`);
  assert.equal(state.audio.requestedBgmIdx, 0, `${label}: audio.requestedBgmIdx`);
  assert.equal(state.audio.optionsRealBgIdx, 0, `${label}: audio.optionsRealBgIdx`);
  assert.equal(state.mapToLoad, 0, `${label}: mapToLoad`);
  assert.deepEqual(state.useData, [0, 0, 0, 0], `${label}: useData`);
}

test('pack2-js-driver title entry sentinels and pointer tap', async () => {
  const driver = await createEpisodeDriver({ entry: 'title', seed: 1 });
  try {
    assertTitleState(driver.readState(), 'initial readState');

    const step0 = driver.step({ kind: 'read' }, 0);
    assert.equal(step0.step, 0, 'first observation is step 0');
    assert.equal(step0.ledgers, null, 'title observation carries no ledgers');
    assertTitleState(step0.state, 'step 0 observation');

    const tapped = driver.step({ kind: 'pointer', action: 'tap', x: 120, y: 200 }, 1);
    assert.equal(tapped.state.bInGame, 0, 'a title pointer tap never enters the game');
  } finally {
    driver.close();
  }
});
