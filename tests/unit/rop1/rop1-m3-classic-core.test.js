// M3 Classic core contract (black-box): Classic promotion from Pack 1,
// the single canonical PatchPolicy store, the declarative Pack 1
// host-policy adapter, and the pack1-js-driver title/newgame sentinels.
// Pure Node (`node:test` + `node:assert/strict`); no source-text pinning
// on src/** files and no deepEqual on TypedArrays —
// framebuffer words are compared with a plain index loop reporting the
// first mismatching index.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path, { join } from 'node:path';
import test from 'node:test';

import * as classic from '../../../src/platform/classic/index.js';
import * as contract from '../../../src/platform/contracts/patch-policy.js';
import * as rop1Policy from '../../../src/packs/rop1/domain/patches/policy.js';
import {
  ROP1_B_PATCH_RE,
  ROP1_PATCH_CATALOG,
  ROP1_PATCH_DOMAINS,
  createRop1PatchAdapter,
  resolveRop1Policy,
} from '../../../src/packs/rop1/domain/patches/host-policy.js';
import { rop1FirePatch, rop1PatchEnabled, rop1PolicyOf } from '../../../src/packs/rop1/adapters/state.js';
import { Rop1Fb565 } from '../../../src/packs/rop1/presentation/render/fb565.js';
import { Rop1Renderer } from '../../../src/packs/rop1/presentation/render/rop1-renderer.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { createEpisodeDriver } from '../../../tools/diff-harness/drivers/pack1-js-driver.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..');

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
  return contract.createPatchPolicy({ mode, onPatchFired: (event) => events.push(event) });
}

test('src/platform/classic/index.js public contract & RGB565 parity with Rop1Renderer', async () => {
  assert.equal(typeof classic.ClassicRenderer, 'function');
  assert.equal(typeof classic.ClassicFb565, 'function');
  assert.equal(typeof classic.flashlightRadiusFor, 'function');
  assert.equal(typeof classic.focusRadiusFor, 'function');
  assert.equal(typeof classic.titleBannerPlan, 'function');
  assert.equal(classic.LOGICAL_WIDTH, 240);
  assert.equal(classic.LOGICAL_HEIGHT, 400);

  assert.deepEqual([...classic.FLASHLIGHT_RADII], [60, 59, 58, 59]);
  for (const [frame, expected] of [[0, 60], [1, 59], [2, 58], [3, 59], [4, 60], [5, 59], [6, 58], [8, 60]]) {
    assert.equal(classic.flashlightRadiusFor(frame), expected, `flashlightRadiusFor(${frame})`);
  }

  assert.equal(classic.focusRadiusFor({ phase: 'spot' }), 60);
  assert.equal(classic.focusRadiusFor({ phase: 'cancel', counter: 0 }), 210);
  assert.equal(classic.focusRadiusFor({ phase: 'hold', counter: 2 }), 100);
  assert.equal(classic.focusRadiusFor(null), null);
  assert.equal(classic.focusRadiusFor({ phase: 'move' }), null);

  const banner = classic.titleBannerPlan(10, 240, 400, null, true);
  assert.ok(banner, 'titleBannerPlan returns a plan for counter 10 (native565)');
  assert.equal(banner.bandY, 161);
  assert.equal(banner.bandAlpha, 190);
  assert.equal(banner.half, 60);

  assert.deepEqual(
    { ...classic.MINIMAP_CANCEL_ART },
    { record: 'c/RPT1', child: 9, x: 240, y: 400, anchor: 0x24, w: 20, h: 20 },
  );

  const font = createBitmapFont(JSON.parse(await readFile(path.join(ROOT, 'public', 'assets', 'font.json'), 'utf8')));

  const classicRenderer = new classic.ClassicRenderer(null);
  classicRenderer.setFont(font);
  const rop1Renderer = new Rop1Renderer(null);
  rop1Renderer.setFont(font);

  for (const [label, renderer] of [['ClassicRenderer', classicRenderer], ['Rop1Renderer', rop1Renderer]]) {
    assert.equal(renderer.fb.width, 240, `${label} fb width`);
    assert.equal(renderer.fb.height, 400, `${label} fb height`);
    assert.equal(renderer.fb.words.length, 240 * 400, `${label} fb words length`);
    assert.ok(renderer.fb instanceof classic.ClassicFb565, `${label} fb is a ClassicFb565`);
    assert.equal(renderer.fb.kind, 'rop1-fb565', `${label} fb kind`);
  }
  assert.ok(rop1Renderer instanceof classic.ClassicRenderer, 'Rop1Renderer extends ClassicRenderer');
  assert.ok(new Rop1Fb565(240, 400) instanceof classic.ClassicFb565, 'Rop1Fb565 extends ClassicFb565');

  classicRenderer.renderStatus({ lines: ['M3 CLASSIC CHECK'] });
  rop1Renderer.renderStatus({ lines: ['M3 CLASSIC CHECK'] });

  let nonZero = 0;
  for (let i = 0; i < classicRenderer.fb.words.length; i += 1) {
    if (classicRenderer.fb.words[i] !== 0) nonZero += 1;
  }
  assert.ok(nonZero > 0, 'renderStatus actually paints the status text');
  assertWordsIdentical(rop1Renderer.fb.words, classicRenderer.fb.words, 'renderStatus fb.words parity');
});

test('single canonical PatchPolicy store identity across classic / contract / rop1Policy', () => {
  assert.strictEqual(classic.getActivePatchPolicy, contract.getActivePatchPolicy);
  assert.strictEqual(classic.getActivePatchPolicy, rop1Policy.getActivePatchPolicy);
  assert.strictEqual(classic.setActivePatchPolicy, contract.setActivePatchPolicy);
  assert.strictEqual(classic.setActivePatchPolicy, rop1Policy.setActivePatchPolicy);
  assert.strictEqual(classic.DEFAULT_CLASSIC_PATCH_POLICY, contract.DEFAULT_PATCH_POLICY);
  assert.strictEqual(classic.DEFAULT_CLASSIC_PATCH_POLICY, rop1Policy.DEFAULT_PATCH_POLICY);
  assert.strictEqual(rop1Policy.STRICT_ORIGINAL_POLICY, contract.STRICT_ORIGINAL_POLICY);

  const previous = classic.getActivePatchPolicy();
  try {
    classic.setActivePatchPolicy(contract.STRICT_ORIGINAL_POLICY);
    assert.strictEqual(classic.getActivePatchPolicy(), contract.STRICT_ORIGINAL_POLICY);
    assert.strictEqual(contract.getActivePatchPolicy(), contract.STRICT_ORIGINAL_POLICY);
    assert.strictEqual(rop1Policy.getActivePatchPolicy(), contract.STRICT_ORIGINAL_POLICY);
    assert.equal(classic.getActivePatchPolicy().mode, 'strict-original');
  } finally {
    classic.setActivePatchPolicy(previous);
  }
  assert.strictEqual(classic.getActivePatchPolicy(), previous);
  assert.strictEqual(contract.getActivePatchPolicy(), previous);
  assert.strictEqual(rop1Policy.getActivePatchPolicy(), previous);
});

test('declarative Pack 1 host-policy.js contract & host/state.js helper parity', () => {
  const expectedDomains = ['render', 'audio', 'input', 'menus', 'saves', 'room', 'title', 'terminal', 'minigames', 'dialogue', 'script'];
  assert.equal(ROP1_PATCH_DOMAINS.length, 11);
  assert.deepEqual([...ROP1_PATCH_DOMAINS], expectedDomains);
  assert.deepEqual(Object.keys(ROP1_PATCH_CATALOG).sort(), [...expectedDomains].sort());

  const allIds = [];
  for (const domain of expectedDomains) {
    const entry = ROP1_PATCH_CATALOG[domain];
    assert.ok(entry, `catalog entry for domain ${domain}`);
    assert.equal(entry.domain, domain);
    assert.ok(entry.ids.length > 0, `catalog ${domain} is non-empty`);
    for (const id of entry.ids) {
      assert.ok(ROP1_B_PATCH_RE.test(id), `catalog id ${id} matches ROP1_B_PATCH_RE`);
      allIds.push(id);
    }
  }
  assert.equal(new Set(allIds).size, allIds.length, 'every catalog id is assigned exactly once');

  const strictEvents = [];
  const strictAdapter = createRop1PatchAdapter(makePolicy('strict-original', strictEvents));
  assert.equal(strictAdapter.isEnabled('ROP1-B142'), false);
  assert.equal(strictAdapter.fire('ROP1-B142', 'test.site', null, true), false);
  assert.equal(strictEvents.length, 0);
  const strictRender = strictAdapter.evaluateDomain('render');
  assert.equal(strictRender.enabled.length, 0);
  assert.deepEqual([...strictRender.enabled], []);
  assert.ok(strictRender.disabled.includes('ROP1-B142'));
  assert.equal(strictRender.mode, 'strict-original');

  const patchedEvents = [];
  const patchedPolicy = makePolicy('patched', patchedEvents);
  const patchedAdapter = createRop1PatchAdapter(patchedPolicy);
  assert.equal(patchedAdapter.isEnabled('ROP1-B142'), true);
  assert.equal(patchedAdapter.isEnabled('INVALID'), false);
  assert.equal(patchedAdapter.fire('ROP1-B142', 'test.site', { ok: true }, true), true);
  assert.equal(patchedEvents.length, 1);
  assert.equal(patchedEvents[0].id, 'ROP1-B142');
  assert.equal(patchedEvents[0].site, 'test.site');
  assert.deepEqual(patchedEvents[0].detail, { ok: true });
  assert.deepEqual([...patchedEvents[0].channels], ['visual']);
  assert.deepEqual([...patchedEvents[0].paths], ['visual.framebuffer', 'visual.draws']);
  assert.throws(() => patchedAdapter.evaluateDomain('nonexistent'), RangeError);
  assert.ok(patchedAdapter.evaluateDomain('render').enabled.includes('ROP1-B142'));

  // host/state.js helpers must behave identically to host-policy.js.
  for (const mode of ['patched', 'strict-original']) {
    const adapterEvents = [];
    const policyForAdapter = makePolicy(mode, adapterEvents);
    const adapter = createRop1PatchAdapter(policyForAdapter);

    assert.strictEqual(rop1PolicyOf(policyForAdapter), policyForAdapter, `rop1PolicyOf bare (${mode})`);
    assert.strictEqual(rop1PolicyOf({ policy: policyForAdapter }), policyForAdapter, `rop1PolicyOf {policy} (${mode})`);
    assert.strictEqual(
      rop1PolicyOf({ state: { policy: { value: policyForAdapter } } }),
      policyForAdapter,
      `rop1PolicyOf state.policy.value (${mode})`,
    );
    assert.strictEqual(resolveRop1Policy(policyForAdapter), policyForAdapter);
    assert.strictEqual(adapter.resolvePolicy(), policyForAdapter);

    assert.equal(rop1PatchEnabled(policyForAdapter, 'ROP1-B142'), adapter.isEnabled('ROP1-B142'), `enabled parity (${mode})`);
    assert.equal(rop1PatchEnabled(policyForAdapter, 'INVALID'), false, `invalid id rejected (${mode})`);

    const stateEvents = [];
    const policyForState = makePolicy(mode, stateEvents);
    const viaAdapter = createRop1PatchAdapter(policyForAdapter).fire('ROP1-B142', 'test.site', { ok: true }, true);
    const viaState = rop1FirePatch(policyForState, 'ROP1-B142', 'test.site', { ok: true }, true);
    assert.equal(viaState, viaAdapter, `fire parity (${mode})`);
    assert.deepEqual(stateEvents, adapterEvents, `fire telemetry parity (${mode})`);
  }
});

test('pack1-js-driver.mjs title/newgame sentinels & semantic ledgers', async () => {
  const titleDriver = await createEpisodeDriver({ root: ROOT, entry: 'title' });
  try {
    const titleState = titleDriver.readState();
    assert.equal(titleState.bInGame, 0);
    assert.equal(titleState.mapToLoad, 0);
    const titleObs = titleDriver.step({ kind: 'tick' });
    assert.equal(titleObs.ledgers, null);
    assert.equal(titleObs.state.bInGame, 0);
    assert.equal(titleObs.state.mapToLoad, 0);
  } finally {
    titleDriver.close();
  }

  const newGameDriver = await createEpisodeDriver({ root: ROOT, entry: 'newgame' });
  try {
    const newGameState = newGameDriver.readState();
    assert.equal(newGameState.bInGame, 1);
    assert.equal(newGameState.mapToLoad, -1);
    const newGameObs = newGameDriver.step({ kind: 'tick' });
    assert.notEqual(newGameObs.ledgers, null);
    assert.ok(Array.isArray(newGameObs.ledgers.audio), 'ledgers.audio is an Array');
    assert.ok(Array.isArray(newGameObs.ledgers.storage), 'ledgers.storage is an Array');
    assert.deepEqual(Object.keys(newGameObs.ledgers).sort(), ['audio', 'storage']);
    assert.equal(newGameObs.state.bInGame, 1);
    assert.equal(newGameObs.state.mapToLoad, -1);
  } finally {
    newGameDriver.close();
  }
});

test('src/render/renderer.js is retired from src/', () => { assert.equal(existsSync(join(ROOT, 'src', 'render', 'renderer.js')), false); });
