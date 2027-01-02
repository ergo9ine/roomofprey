import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PATCH_MODES,
  applyPatchPolicy,
  createActivePolicyStore,
  createPatchPolicy,
  createPatchPolicyFactory,
  normalizeOverrides,
  parseApprovedIds,
  resolveSearchPatchPolicy,
} from '../../../src/platform/contracts/patch-policy.js';
import * as rop1 from '../../../src/packs/rop1/domain/patches/policy.js';
import * as rop2 from '../../../src/packs/rop2/domain/patches/policy.js';
import * as rop3 from '../../../src/packs/rop3/domain/patches/policy.js';
import * as rop4 from '../../../src/packs/rop4/domain/patches/policy.js';
import * as rop5 from '../../../src/packs/rop5/core/patches/policy.js';
import * as rop6 from '../../../src/packs/rop6/core/patches/policy.js';

const EXPECTED_EXPORTS = Object.freeze({
  1: ['DEFAULT_PATCH_POLICY', 'PATCH_MODES', 'STRICT_ORIGINAL_POLICY', 'createPatchPolicy', 'getActivePatchPolicy', 'parseApprovedIds', 'setActivePatchPolicy'],
  2: ['DEFAULT_ROP2_PATCH_POLICY', 'ROP2_APPROVED_PATCHES', 'ROP2_PATCH_MODES', 'STRICT_ORIGINAL_ROP2_POLICY', 'applyRoP2Patch', 'createRoP2PatchPolicy', 'getActiveRoP2PatchPolicy', 'parseApprovedIds', 'resolveRoP2PatchPolicy', 'setActiveRoP2PatchPolicy'],
  3: ['DEFAULT_ROP3_PATCH_POLICY', 'PATCH_MODES', 'ROP3_APPROVED_PATCHES', 'ROP3_BEHAVIORAL_PATCH_IDS', 'STRICT_ROP3_PATCH_POLICY', 'applyRoP3Patch', 'createRoP3PatchPolicy', 'fireRoP3Patch', 'getActiveRoP3PatchPolicy', 'isRoP3PatchEnabled', 'parseApprovedIds', 'resolveRoP3PatchPolicy', 'setActiveRoP3PatchPolicy'],
  4: ['DEFAULT_ROP4_PATCH_POLICY', 'ROP4_BEHAVIORAL_PATCH_IDS', 'ROP4_PATCH_CATALOG', 'ROP4_PATCH_MODES', 'STRICT_ORIGINAL_ROP4_POLICY', 'applyRoP4Patch', 'createRoP4PatchPolicy', 'getActiveRoP4PatchPolicy', 'parseRoP4ApprovedIds', 'setActiveRoP4PatchPolicy'],
  5: ['DEFAULT_ROP5_PATCH_POLICY', 'ROP5_BEHAVIORAL_PATCH_IDS', 'ROP5_PATCH_CATALOG', 'ROP5_PATCH_MODES', 'STRICT_ORIGINAL_ROP5_POLICY', 'applyRoP5Patch', 'createRoP5PatchPolicy', 'getActiveRoP5PatchPolicy', 'parseRoP5ApprovedIds', 'resolveRoP5PatchPolicy', 'setActiveRoP5PatchPolicy'],
  6: ['DEFAULT_ROP6_PATCH_POLICY', 'ROP6_BEHAVIORAL_PATCH_IDS', 'ROP6_PATCH_CATALOG', 'ROP6_PATCH_MODES', 'STRICT_ORIGINAL_ROP6_POLICY', 'applyRoP6Patch', 'createRoP6PatchPolicy', 'getActiveRoP6PatchPolicy', 'parseRoP6ApprovedIds', 'resolveRoP6PatchPolicy', 'setActiveRoP6PatchPolicy'],
});

const PACKS = Object.freeze([
  Object.freeze({
    n: 1, mod: rop1, label: 'PatchPolicy', packTag: null,
    ids: ['ROP1-B292', 'ROP1-B293'], args: 'options',
    create: rop1.createPatchPolicy, def: rop1.DEFAULT_PATCH_POLICY, strict: rop1.STRICT_ORIGINAL_POLICY,
    getActive: rop1.getActivePatchPolicy, setActive: rop1.setActivePatchPolicy,
    parse: rop1.parseApprovedIds, apply: null, resolve: null,
  }),
  Object.freeze({
    n: 2, mod: rop2, label: 'RoP2PatchPolicy', packTag: null,
    ids: ['ROP2-B01', 'ROP2-B02'], args: 'positional-fn',
    create: rop2.createRoP2PatchPolicy, def: rop2.DEFAULT_ROP2_PATCH_POLICY, strict: rop2.STRICT_ORIGINAL_ROP2_POLICY,
    getActive: rop2.getActiveRoP2PatchPolicy, setActive: rop2.setActiveRoP2PatchPolicy,
    parse: rop2.parseApprovedIds, apply: rop2.applyRoP2Patch, resolve: rop2.resolveRoP2PatchPolicy,
  }),
  Object.freeze({
    n: 3, mod: rop3, label: 'RoP3PatchPolicy', packTag: null,
    ids: ['ROP3-B01', 'ROP3-B02'], args: 'positional-fn',
    create: rop3.createRoP3PatchPolicy, def: rop3.DEFAULT_ROP3_PATCH_POLICY, strict: rop3.STRICT_ROP3_PATCH_POLICY,
    getActive: rop3.getActiveRoP3PatchPolicy, setActive: rop3.setActiveRoP3PatchPolicy,
    parse: rop3.parseApprovedIds, apply: rop3.applyRoP3Patch, resolve: rop3.resolveRoP3PatchPolicy,
  }),
  Object.freeze({
    n: 4, mod: rop4, label: 'RoP4PatchPolicy', packTag: 'rop4',
    ids: ['ROP4-B01', 'ROP4-B02'], args: 'positional-extra',
    create: rop4.createRoP4PatchPolicy, def: rop4.DEFAULT_ROP4_PATCH_POLICY, strict: rop4.STRICT_ORIGINAL_ROP4_POLICY,
    getActive: rop4.getActiveRoP4PatchPolicy, setActive: rop4.setActiveRoP4PatchPolicy,
    parse: rop4.parseRoP4ApprovedIds, apply: rop4.applyRoP4Patch, resolve: null,
  }),
  Object.freeze({
    n: 5, mod: rop5, label: 'RoP5PatchPolicy', packTag: 'rop5',
    ids: ['ROP5-B01', 'ROP5-B02'], args: 'positional-extra',
    create: rop5.createRoP5PatchPolicy, def: rop5.DEFAULT_ROP5_PATCH_POLICY, strict: rop5.STRICT_ORIGINAL_ROP5_POLICY,
    getActive: rop5.getActiveRoP5PatchPolicy, setActive: rop5.setActiveRoP5PatchPolicy,
    parse: rop5.parseRoP5ApprovedIds, apply: rop5.applyRoP5Patch, resolve: rop5.resolveRoP5PatchPolicy,
  }),
  Object.freeze({
    n: 6, mod: rop6, label: 'RoP6PatchPolicy', packTag: 'rop6',
    ids: ['ROP6-B01', 'ROP6-B02'], args: 'positional-extra',
    create: rop6.createRoP6PatchPolicy, def: rop6.DEFAULT_ROP6_PATCH_POLICY, strict: rop6.STRICT_ORIGINAL_ROP6_POLICY,
    getActive: rop6.getActiveRoP6PatchPolicy, setActive: rop6.setActiveRoP6PatchPolicy,
    parse: rop6.parseRoP6ApprovedIds, apply: rop6.applyRoP6Patch, resolve: rop6.resolveRoP6PatchPolicy,
  }),
]);

function createPackPolicy(entry, mode, overrides = null, onPatchFired = null) {
  if (entry.args === 'options') return entry.create({ mode, overrides, onPatchFired });
  if (entry.args === 'positional-fn') return entry.create(mode, overrides, onPatchFired);
  return entry.create(mode, overrides, onPatchFired ? { onPatchFired } : null);
}

function applyPackPatch(entry, policy, id, site, detail = null) {
  if (entry.apply) return entry.apply(policy, id, site, detail);
  if (!policy.isEnabled(id)) return false;
  policy.patchFired({ id, site, detail });
  return true;
}

test('canonical PATCH_MODES, parseApprovedIds, and normalizeOverrides contracts', () => {
  assert.deepEqual(PATCH_MODES, ['strict-original', 'patched']);
  assert.equal(Object.isFrozen(PATCH_MODES), true);

  assert.deepEqual(parseApprovedIds('ROP1-B292 + ROP1-B293 + ROP1-B292'), ['ROP1-B292', 'ROP1-B293']);
  assert.deepEqual(parseApprovedIds(['ROP2-B01', 'ROP2-B01 + ROP2-B02']), ['ROP2-B01', 'ROP2-B02']);
  assert.deepEqual(parseApprovedIds(''), []);
  assert.deepEqual(parseApprovedIds(null), []);
  assert.deepEqual(parseApprovedIds(42), []);
  assert.equal(Object.isFrozen(parseApprovedIds('ROP1-B01')), true);

  const table = normalizeOverrides(new Map([['ROP1-B01', false], ['ROP1-B02', true]]));
  assert.equal(table['ROP1-B01'], false);
  assert.equal(table['ROP1-B02'], true);
  assert.equal(Object.isFrozen(table), true);
  assert.equal(normalizeOverrides(null), normalizeOverrides(undefined));
  assert.deepEqual(Object.keys({ ...normalizeOverrides({}) }), []);

  assert.throws(
    () => normalizeOverrides({ BAD: true }),
    (error) => error instanceof RangeError && error.message === "PatchPolicy: invalid override id 'BAD'",
  );
  assert.throws(
    () => normalizeOverrides({ 'ROP1-B01': 1 }),
    (error) => error instanceof TypeError && error.message === "PatchPolicy: override for 'ROP1-B01' must be a boolean",
  );
  assert.throws(
    () => normalizeOverrides({ BAD: true }, 'CustomPolicy'),
    (error) => error instanceof RangeError && error.message === "CustomPolicy: invalid override id 'BAD'",
  );
});

test('canonical createPatchPolicy covers modes, overrides, compound IDs, and telemetry', () => {
  const defaultPolicy = createPatchPolicy();
  assert.equal(defaultPolicy.mode, 'patched');
  assert.equal(defaultPolicy.isStrictOriginal, false);
  assert.equal(defaultPolicy.hasTelemetry, false);
  assert.equal(defaultPolicy.isEnabled('ROP1-B292'), true);
  assert.equal(defaultPolicy.isEnabled(''), true);

  const strict = createPatchPolicy({ mode: 'strict-original' });
  assert.equal(strict.mode, 'strict-original');
  assert.equal(strict.isStrictOriginal, true);
  assert.equal(strict.isEnabled('ROP1-B292'), false);

  const off = createPatchPolicy({ mode: 'patched', overrides: { 'ROP1-B292': false } });
  assert.equal(off.isIdEnabled('ROP1-B292'), false);
  assert.equal(off.isIdEnabled('ROP1-B293'), true);
  assert.equal(off.isEnabled('ROP1-B292 + ROP1-B293'), true);
  assert.equal(off.isEnabled('ROP1-B292'), false);
  assert.equal(off.isEnabled('ROP1-B292 + ROP1-B292'), false);

  const strictOn = createPatchPolicy({ mode: 'strict-original', overrides: { 'ROP1-B292': true } });
  assert.equal(strictOn.isStrictOriginal, false);
  assert.equal(strictOn.isEnabled('ROP1-B292'), true);
  assert.equal(strictOn.isEnabled('ROP1-B293'), false);

  const events = [];
  const telemetry = createPatchPolicy({
    mode: 'patched',
    overrides: { 'ROP1-B292': false },
    onPatchFired: (event) => events.push(event),
  });
  assert.equal(telemetry.patchFired({ id: 'ROP1-B292', site: 'skip.site' }), undefined);
  assert.equal(events.length, 0);
  telemetry.patchFired({
    id: 'ROP1-B292 + ROP1-B293',
    site: 'canonical.site',
    detail: { k: 1 },
    channels: ['state'],
    paths: ['state.value'],
  });
  assert.deepEqual(events, [{
    id: 'ROP1-B293',
    site: 'canonical.site',
    detail: { k: 1 },
    channels: ['state'],
    paths: ['state.value'],
  }]);
  assert.equal(Object.isFrozen(events[0]), true);

  assert.throws(
    () => createPatchPolicy({ mode: /** @type {any} */ ('bogus') }),
    (error) => error instanceof RangeError
      && error.message === "PatchPolicy: invalid mode 'bogus'; expected one of strict-original, patched",
  );
  assert.throws(
    () => createPatchPolicy({ onPatchFired: /** @type {any} */ (123) }),
    (error) => error instanceof TypeError && error.message === 'PatchPolicy: onPatchFired must be a function or null',
  );
});

test('canonical createPatchPolicyFactory parameterizes pack tags, telemetry catalogs, and overrides', () => {
  const catalog = Object.freeze({
    'ROP1-B01': Object.freeze({ channels: Object.freeze(['state']), paths: Object.freeze(['state.value']) }),
  });
  const events = [];
  const factory = createPatchPolicyFactory({
    pack: 'rop9',
    label: 'RoP9PatchPolicy',
    argsStyle: 'positional-extra',
    catalog,
    attachCatalogTelemetry: true,
    strictOverrides: true,
  });
  const policy = factory('patched', null, { onPatchFired: (event) => events.push(event) });
  assert.equal(policy.pack, 'rop9');
  assert.equal(policy.mode, 'patched');
  policy.patchFired({ id: 'ROP1-B01', site: 'factory.site' });
  assert.deepEqual(events[0].channels, ['state']);
  assert.deepEqual(events[0].paths, ['state.value']);

  assert.throws(
    () => factory('patched', 'bad'),
    (error) => error instanceof TypeError
      && error.message === 'RoP9PatchPolicy: overrides must be a plain object, Map, null, or undefined',
  );
  assert.throws(
    () => factory(123),
    (error) => error instanceof RangeError && error.message === "RoP9PatchPolicy: invalid mode '123'",
  );

  const optionsFactory = createPatchPolicyFactory({ label: 'OptionsPolicy' });
  const optionsPolicy = optionsFactory({ mode: 'strict-original' });
  assert.equal(optionsPolicy.mode, 'strict-original');
});

test('canonical createActivePolicyStore, applyPatchPolicy, and resolveSearchPatchPolicy', () => {
  const base = createPatchPolicy();
  const store = createActivePolicyStore({ label: 'PatchPolicy', defaultPolicy: base });
  const custom = createPatchPolicy({ mode: 'strict-original' });
  assert.equal(store.getActive(), base);
  assert.equal(store.setActive(custom), custom);
  assert.equal(store.getActive(), custom);
  assert.equal(store.setActive(null), base);
  assert.throws(
    () => store.setActive({}),
    (error) => error instanceof TypeError
      && error.message === 'PatchPolicy: policy must be created by createPatchPolicy()',
  );

  const events = [];
  const telemetry = createPatchPolicy({ onPatchFired: (event) => events.push(event) });
  assert.equal(applyPatchPolicy(null, 'ROP1-B01', 'null.policy'), false);
  assert.equal(applyPatchPolicy(custom, 'ROP1-B01', 'strict.site'), false);
  assert.equal(events.length, 0);
  assert.equal(applyPatchPolicy(telemetry, 'ROP1-B01', 'apply.site', { n: 2 }), true);
  assert.deepEqual(events, [{ id: 'ROP1-B01', site: 'apply.site', detail: { n: 2 } }]);

  const config = {
    defaultPolicy: base,
    strictPolicy: custom,
    createPolicy: (mode) => createPatchPolicy({ mode: /** @type {any} */ (mode) }),
    getActive: () => base,
  };
  assert.equal(resolveSearchPatchPolicy({ search: '?patchMode=strict-original' }, config), custom);
  assert.equal(resolveSearchPatchPolicy({ search: '?patch=original' }, config), custom);
  assert.equal(resolveSearchPatchPolicy({ search: '?patchMode=patched' }, config), base);
  assert.equal(resolveSearchPatchPolicy({ patchPolicy: custom }, config), custom);
  assert.equal(resolveSearchPatchPolicy({}, config), base);
  const created = resolveSearchPatchPolicy({ patchMode: 'strict-original' }, config);
  assert.notEqual(created, custom);
  assert.equal(created.mode, 'strict-original');

  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '?patch=original' } });
  try {
    assert.equal(resolveSearchPatchPolicy(null, config), custom);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'location', descriptor);
    else delete globalThis.location;
  }
});

for (const entry of PACKS) {
  test(`Pack ${entry.n} policy.js preserves its exact public exports`, () => {
    assert.deepEqual(Object.keys(entry.mod).sort(), EXPECTED_EXPORTS[entry.n]);
  });

  test(`Pack ${entry.n} parity: modes, compound IDs, overrides, telemetry, and active store`, () => {
    const [idA, idB] = entry.ids;
    assert.equal(entry.def.mode, 'patched');
    assert.equal(entry.def.isStrictOriginal, false);
    assert.equal(entry.strict.mode, 'strict-original');
    assert.equal(entry.strict.isStrictOriginal, true);
    if (entry.packTag) {
      assert.equal(entry.def.pack, entry.packTag);
      assert.equal(entry.strict.pack, entry.packTag);
    } else {
      assert.equal('pack' in entry.def, false);
    }

    assert.equal(entry.def.isEnabled(idA), true);
    assert.equal(entry.def.isEnabled(`${idA} + ${idB}`), true);
    assert.equal(entry.strict.isEnabled(idA), false);
    assert.equal(entry.strict.isEnabled(`${idA} + ${idB}`), false);
    assert.deepEqual(entry.parse(`${idA}+${idB}+${idA}`), [idA, idB]);

    const strictOn = createPackPolicy(entry, 'strict-original', { [idA]: true });
    assert.equal(strictOn.isStrictOriginal, false);
    assert.equal(strictOn.isEnabled(idA), true);
    assert.equal(strictOn.isEnabled(idB), false);

    const patchedOff = createPackPolicy(entry, 'patched', { [idA]: false, [idB]: false });
    assert.equal(patchedOff.isEnabled(`${idA} + ${idB}`), false);
    assert.equal(patchedOff.isEnabled(idA), false);
    const patchedOne = createPackPolicy(entry, 'patched', { [idA]: false });
    assert.equal(patchedOne.isEnabled(`${idA} + ${idB}`), true);

    const fired = [];
    const telemetry = createPackPolicy(entry, 'patched', null, (event) => fired.push(event));
    assert.equal(telemetry.hasTelemetry, true);
    assert.equal(applyPackPatch(entry, entry.strict, idA, 'strict.site'), false);
    assert.equal(fired.length, 0);
    assert.equal(applyPackPatch(entry, telemetry, idA, 'parity.site', { n: 3 }), true);
    assert.equal(fired.length, 1);
    assert.equal(fired[0].id, idA);
    assert.equal(fired[0].site, 'parity.site');
    assert.deepEqual(fired[0].detail, { n: 3 });
    assert.equal(Object.isFrozen(fired[0]), true);

    if (entry.n === 2) {
      assert.deepEqual(fired[0].channels, ['state', 'visual']);
      assert.deepEqual(fired[0].paths, ['state', 'visual']);
    } else if (entry.n === 3) {
      assert.deepEqual(fired[0].channels, ['state', 'storage']);
      assert.deepEqual(fired[0].paths, ['playTimeMs', 'rankTimeMs', 'mission9', 'compPercent']);
    } else {
      assert.equal('channels' in fired[0], false);
      assert.equal('paths' in fired[0], false);
    }

    fired.length = 0;
    telemetry.patchFired({ id: idA, site: 'explicit.site', channels: ['c'], paths: ['p'] });
    assert.deepEqual(fired[0].channels, ['c']);
    assert.deepEqual(fired[0].paths, ['p']);

    fired.length = 0;
    telemetry.patchFired({ id: `${idA} + ${idB}`, site: 'compound.site' });
    assert.equal(fired.length, 2);
    assert.deepEqual(fired.map((event) => event.id), [idA, idB]);

    const previous = entry.getActive();
    const custom = createPackPolicy(entry, 'strict-original');
    try {
      assert.equal(entry.setActive(custom), custom);
      assert.equal(entry.getActive(), custom);
      assert.equal(entry.setActive(null), entry.def);
    } finally {
      entry.setActive(previous);
    }
    assert.throws(
      () => entry.setActive({}),
      (error) => error instanceof TypeError
        && error.message === `${entry.label}: policy must be created by create${entry.label}()`,
    );
  });

  test(`Pack ${entry.n} parity: exact validation errors`, () => {
    const [idA] = entry.ids;
    assert.throws(
      () => createPackPolicy(entry, /** @type {any} */ ('bogus')),
      (error) => error instanceof RangeError
        && error.message === `${entry.label}: invalid mode 'bogus'; expected one of strict-original, patched`,
    );
    assert.throws(
      () => createPackPolicy(entry, 'patched', { BAD: true }),
      (error) => error instanceof RangeError
        && error.message === `${entry.label}: invalid override id 'BAD'`,
    );
    assert.throws(
      () => createPackPolicy(entry, 'patched', { [idA]: 1 }),
      (error) => error instanceof TypeError
        && error.message === `${entry.label}: override for '${idA}' must be a boolean`,
    );
    assert.throws(
      () => createPackPolicy(entry, 'patched', null, /** @type {any} */ (123)),
      (error) => error instanceof TypeError
        && error.message === `${entry.label}: onPatchFired must be a function or null`,
    );
    if (entry.n >= 5) {
      assert.throws(
        () => createPackPolicy(entry, 'patched', /** @type {any} */ ('bad')),
        (error) => error instanceof TypeError
          && error.message === `${entry.label}: overrides must be a plain object, Map, null, or undefined`,
      );
    }
  });
}

test('Pack 2 resolveRoP2PatchPolicy prefers explicit policies and falls back to active', () => {
  const previous = rop2.getActiveRoP2PatchPolicy();
  const custom = rop2.createRoP2PatchPolicy('strict-original');
  try {
    assert.equal(rop2.resolveRoP2PatchPolicy(null), previous);
    assert.equal(rop2.resolveRoP2PatchPolicy(custom), custom);
    rop2.setActiveRoP2PatchPolicy(custom);
    assert.equal(rop2.resolveRoP2PatchPolicy(undefined), custom);
  } finally {
    rop2.setActiveRoP2PatchPolicy(previous);
  }
  const fired = [];
  const undefinedFirst = rop2.createRoP2PatchPolicy(undefined, { 'ROP2-B01': false }, (event) => fired.push(event));
  assert.equal(undefinedFirst.mode, 'patched');
  assert.equal(undefinedFirst.isEnabled('ROP2-B01'), false);
  undefinedFirst.patchFired({ id: 'ROP2-B02', site: 'undefined.first' });
  assert.equal(fired.length, 1);
});

test('Pack 3 resolve/is/fire/apply helpers share the active policy fallback', () => {
  const previous = rop3.getActiveRoP3PatchPolicy();
  const fired = [];
  const custom = rop3.createRoP3PatchPolicy('patched', null, (event) => fired.push(event));
  try {
    assert.equal(rop3.resolveRoP3PatchPolicy({}), previous);
    assert.equal(rop3.resolveRoP3PatchPolicy(custom), custom);
    rop3.setActiveRoP3PatchPolicy(custom);
    assert.equal(rop3.resolveRoP3PatchPolicy(null), custom);
    assert.equal(rop3.isRoP3PatchEnabled('ROP3-B01'), true);
    rop3.fireRoP3Patch('ROP3-B01', 'fire.site', { n: 4 });
    assert.equal(fired.length, 1);
    assert.deepEqual(fired[0].channels, ['state', 'storage']);
    assert.equal(rop3.applyRoP3Patch(custom, 'ROP3-B02', 'apply.site'), true);
    assert.equal(fired.length, 2);
  } finally {
    rop3.setActiveRoP3PatchPolicy(previous);
  }
});

for (const entry of [PACKS[4], PACKS[5]]) {
  test(`Pack ${entry.n} resolveRoP${entry.n}PatchPolicy parses query bags and explicit modes`, () => {
    const { resolve, def, strict } = entry;
    assert.equal(resolve({ search: '?patchMode=strict-original' }), strict);
    assert.equal(resolve({ search: '?patch=strict-original' }), strict);
    assert.equal(resolve({ search: '?patch=original' }), strict);
    assert.equal(resolve({ search: '?patchMode=patched' }), def);
    assert.equal(resolve({ search: '?patchMode=bogus' }), entry.getActive());
    assert.equal(resolve({ patchPolicy: strict }), strict);
    const byMode = resolve({ patchMode: 'strict-original' });
    assert.notEqual(byMode, strict);
    assert.equal(byMode.mode, 'strict-original');
    assert.equal(resolve(null), entry.getActive());

    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'location');
    Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '?patch=original' } });
    try {
      assert.equal(resolve(null), strict);
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'location', descriptor);
      else delete globalThis.location;
    }
  });
}
