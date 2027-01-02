// M2 shared platform contracts: pure black-box verification through public
// imports only (no source reads). Covers the patch-policy singletons and
// multi-pack registry, the Pack 1 overlay provider bridge, the Classic
// (Packs 1-4) opcode/HUD/framebuffer surface, the Myst (Packs 5-6) form,
// script, and asset contracts, and the static-architecture canary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import * as platform from '../../../src/platform/contracts/patch-policy.js';
import * as rop1 from '../../../src/packs/rop1/domain/patches/policy.js';
import {
  getPack1ScriptOverlayConstants,
  hasPackOverlayProvider,
  lookupDialogueOverlay,
  lookupHelpOverlay,
} from '../../../src/platform/contracts/patch-overlays.js';
// Side effect: registers the Pack 1 overlay provider on the platform bridge.
import '../../../src/packs/rop1/domain/patches/index.js';
import {
  ClassicFb565,
  ROP3_HUD_DESCRIPTOR,
  ROP3_HUD_LCD,
  getClassicOpcodeGeometry,
} from '../../../src/platform/classic/index.js';
import {
  MYST_FORM_CONTRACT_VERSION,
  createMystSwitchBank,
  isMystFttHeader,
  validateMystOpcodeSpec,
} from '../../../src/platform/myst/index.js';
import { findLayerInversionsForFile, runArchCanary } from '../../../scripts/lib/qa-static-arch.mjs';

const espree = createRequire(import.meta.resolve('eslint'))('espree');

test('platform and Pack 1 patch-policy singletons and accessors are identical', () => {
  assert.equal(platform.DEFAULT_PATCH_POLICY, rop1.DEFAULT_PATCH_POLICY);
  assert.equal(platform.STRICT_ORIGINAL_POLICY, rop1.STRICT_ORIGINAL_POLICY);
  assert.equal(platform.getActivePatchPolicy, rop1.getActivePatchPolicy);
  assert.equal(platform.setActivePatchPolicy, rop1.setActivePatchPolicy);
});

test('multi-pack registry resolves pack 99 and falls back to the default policy', () => {
  const store = platform.createActivePolicyStore({
    label: 'PatchPolicy',
    defaultPolicy: platform.STRICT_ORIGINAL_POLICY,
  });
  assert.equal(platform.registerActivePolicyStore(99, store), store);
  assert.equal(platform.getActivePolicyForPack(99), platform.STRICT_ORIGINAL_POLICY);

  const custom = platform.createPatchPolicy({ mode: 'patched' });
  store.setActive(custom);
  assert.equal(platform.getActivePolicyForPack(99), custom);
  store.setActive(null);
  assert.equal(platform.getActivePolicyForPack(99), platform.STRICT_ORIGINAL_POLICY);

  assert.equal(
    platform.getActivePolicyForPack(98),
    platform.DEFAULT_PATCH_POLICY,
    'unregistered packs fall back to DEFAULT_PATCH_POLICY',
  );
});

test('Pack 1 overlay registration feeds the platform overlay lookups', () => {
  assert.equal(hasPackOverlayProvider(1), true);

  const constants = getPack1ScriptOverlayConstants();
  assert.equal(Array.isArray(constants.APPROVED_CHOICE_LABEL_CORRECTIONS), true);
  assert.ok(
    constants.APPROVED_CHOICE_LABEL_CORRECTIONS.length > 0,
    'Pack 1 script-overlay constants carry approved choice-label corrections',
  );

  assert.equal(
    lookupHelpOverlay('native help text', { id: 0, policy: platform.STRICT_ORIGINAL_POLICY }),
    'native help text',
    'strict-original help lookup returns the verbatim native string',
  );
  assert.equal(
    lookupDialogueOverlay('native dialogue text', { policy: platform.STRICT_ORIGINAL_POLICY }),
    'native dialogue text',
    'strict-original dialogue lookup returns the verbatim native string',
  );
});

test('classic opcode geometry reports the frozen pack maxes and rejects unknown packs', () => {
  assert.equal(getClassicOpcodeGeometry(2).functionOpcodeMax, 77);
  assert.equal(getClassicOpcodeGeometry(3).functionOpcodeMax, 106);
  assert.equal(getClassicOpcodeGeometry(4).functionOpcodeMax, 120);
  assert.throws(() => getClassicOpcodeGeometry(99), RangeError);
});

test('ROP3 HUD descriptor carries the 240x400 LCD geometry', () => {
  assert.equal(ROP3_HUD_LCD.W, 240);
  assert.equal(ROP3_HUD_LCD.H, 400);
  assert.equal(ROP3_HUD_DESCRIPTOR.logical, ROP3_HUD_LCD);
  assert.equal(ROP3_HUD_DESCRIPTOR.logical.W, 240);
  assert.equal(ROP3_HUD_DESCRIPTOR.logical.H, 400);
});

test('ClassicFb565 allocates a 240x400 buffer and fillRect writes exact RGB565 words', () => {
  const fb = new ClassicFb565();
  assert.equal(fb.width, 240);
  assert.equal(fb.height, 400);
  assert.equal(fb.words.length, 240 * 400);

  fb.fillRectRgb(2, 3, 2, 1, [255, 0, 0]);
  const rowStart = 3 * 240;
  assert.equal(fb.words[rowStart + 2], 0xf800);
  assert.equal(fb.words[rowStart + 3], 0xf800);
  assert.equal(fb.words[rowStart + 1], 0);
  assert.equal(fb.words[rowStart + 4], 0);

  fb.fillRect565(0, 0, 1, 1, 0x07e0);
  assert.equal(fb.words[0], 0x07e0);
});

test('isMystFttHeader accepts the ftt magic and rejects PNG and random headers', () => {
  assert.equal(isMystFttHeader(new Uint8Array([0x66, 0x74, 0x74, 0x00, 0x01, 0x02])), true);
  assert.equal(isMystFttHeader(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), false);
  assert.equal(isMystFttHeader(new Uint8Array([0x01, 0x02, 0x03, 0x04])), false);
  assert.equal(isMystFttHeader(new Uint8Array([0x66, 0x74])), false);
});

test('createMystSwitchBank(4) sets and gets 2-bit and 1-bit switches cleanly', () => {
  const bank = createMystSwitchBank(4);
  assert.equal(bank.bytes.length, 4);
  assert.deepEqual(Array.from(bank.bytes), [0, 0, 0, 0]);

  assert.equal(bank.setSwitch(0, 2), true);
  assert.equal(bank.getSwitch(0), 2);
  assert.equal(bank.setSwitch(5, 3), true);
  assert.equal(bank.getSwitch(5), 3);
  assert.equal(bank.setSwitchSelect(0, 1), true);
  assert.equal(bank.getSwitchSelect(0), 1);
  assert.equal(bank.getSwitchSelect(1), 0);
  assert.deepEqual(Array.from(bank.bytes), [0x81, 0x30, 0, 0]);

  assert.equal(bank.setSwitchSelect(0, 0), true);
  assert.equal(bank.getSwitchSelect(0), 0);
  assert.equal(bank.bytes[0], 0x80);
});

test('validateMystOpcodeSpec accepts a valid spec and rejects invalid specs', () => {
  const valid = validateMystOpcodeSpec({ op: 42, name: 'testOp', argc: 3, fwdBytes: 12 });
  assert.deepEqual({ ...valid }, { op: 42, name: 'testOp', argc: 3, fwdBytes: 12 });
  assert.throws(() => validateMystOpcodeSpec({ op: 0x10000, name: 'testOp', argc: 3 }), RangeError);
  assert.throws(() => validateMystOpcodeSpec({ op: 1, name: '', argc: 0 }), TypeError);
});

test('MYST_FORM_CONTRACT_VERSION is a non-empty string', () => {
  assert.equal(typeof MYST_FORM_CONTRACT_VERSION, 'string');
  assert.ok(MYST_FORM_CONTRACT_VERSION.length > 0);
});

test('runArchCanary catches the synthetic pack-core inversion and unreachable node', () => {
  const canary = runArchCanary(espree);
  assert.equal(canary.inversionCaught, true, 'pack-core -> render inversion must be caught');
  assert.equal(canary.unreachableCaught, true, 'unreachable src node must be caught');
  assert.equal(canary.ok, true);
});

function layerInversionsFor(fromRel, spec) {
  return findLayerInversionsForFile(fromRel, [{ spec, line: 1, kind: 'static' }]);
}

test('pack domain/application/presentation layer inversions are caught fail-closed', () => {
  const cases = [
    ['src/packs/rop1/domain/example.js', '../application/example.js', 'domain-layer-inversion'],
    ['src/packs/rop1/domain/example.js', '../presentation/example.js', 'domain-layer-inversion'],
    ['src/packs/rop1/domain/example.js', '../adapters/example.js', 'domain-layer-inversion'],
    ['src/packs/rop1/domain/example.js', '../render/example.js', 'domain-layer-inversion'],
    ['src/packs/rop1/domain/example.js', '../host/example.js', 'domain-layer-inversion'],
    ['src/packs/rop2/application/example.js', '../presentation/example.js', 'application-layer-inversion'],
    ['src/packs/rop2/application/example.js', '../adapters/example.js', 'application-layer-inversion'],
    ['src/packs/rop2/application/example.js', '../host/example.js', 'application-layer-inversion'],
    ['src/packs/rop3/presentation/example.js', '../adapters/example.js', 'presentation-layer-inversion'],
    ['src/packs/rop3/presentation/example.js', '../host/example.js', 'presentation-layer-inversion'],
  ];
  for (const [fromRel, spec, kind] of cases) {
    const inversions = layerInversionsFor(fromRel, spec);
    assert.equal(inversions.length, 1, `${fromRel} -> ${spec} must be caught`);
    assert.equal(inversions[0].kind, kind);
    assert.equal(inversions[0].from, fromRel);
    assert.equal(inversions[0].spec, spec);
  }
});

test('valid pack layer inward edges produce no inversions', () => {
  const cases = [
    ['src/packs/rop1/adapters/example.js', '../presentation/example.js'],
    ['src/packs/rop1/adapters/example.js', '../application/example.js'],
    ['src/packs/rop1/adapters/example.js', '../domain/example.js'],
    ['src/packs/rop1/presentation/example.js', '../application/example.js'],
    ['src/packs/rop1/presentation/example.js', '../domain/example.js'],
    ['src/packs/rop1/application/example.js', '../domain/example.js'],
  ];
  for (const [fromRel, spec] of cases) {
    assert.deepEqual(layerInversionsFor(fromRel, spec), [], `${fromRel} -> ${spec} must pass cleanly`);
  }
});
