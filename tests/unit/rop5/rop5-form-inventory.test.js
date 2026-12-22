// Pack 5 form inventory: pure unit tests for
// tools/diff-harness/rop5_form_inventory.mjs.
//
// Synthetic parsed-form fixtures pin the mapping semantics (observed /
// hidden / unobserved, unknown form/reg, geometry candidates, dynamic
// anchored layouts) without a browser or live game; one suite re-derives
// the inventory from the real staged gameui blobs through the existing
// parser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { roP5AnchoredLayout } from '../../../src/packs/rop5/core/coords.js';
import { ROP5_CONTROL_KINDS } from '../../../src/packs/rop5/ui/forms.js';
import {
  buildRoP5FormInventory,
  loadRoP5GameuiForms,
  parseRoP5FormInventoryArgs,
  readRoP5AuditSnapshots,
  validateRoP5AuditSnapshot,
} from '../../../tools/diff-harness/rop5_form_inventory.mjs';

function ctrl(kind, x, y, w, h, overrides = {}) {
  return {
    offset: 0,
    kind,
    kindName: ROP5_CONTROL_KINDS[kind] ?? null,
    idWord: 1,
    id16: 0,
    flags8: 0,
    x,
    y,
    w,
    h,
    children: [],
    childOffsets: [],
    tail: null,
    ...overrides,
  };
}

function form(formId, children, regOrder) {
  return {
    formIndex: formId - 1,
    formId,
    header: {
      idWord: 0, id16: 0, x: 0, y: 0, w: 960, h: 640,
      count: children.length, formMode: 0, headerParamA: 0, headerParamB: 0, headerParamC: 0,
    },
    children,
    regOrder,
  };
}

function liveNode(overrides = {}) {
  return {
    key: 'k',
    formId: 1,
    regIndex: 0,
    kind: 3,
    name: 'node',
    rect: { x: 0, y: 0, w: 10, h: 10 },
    clip: null,
    visible: true,
    touchable: true,
    source: 'test-source',
    z: 0,
    ...overrides,
  };
}

function snap(nodes, overrides = {}) {
  return {
    version: 1,
    surface: { width: 960, height: 640 },
    screen: 'test',
    stack: [{ formId: 1, screen: 'test' }],
    runtime: {},
    nodes,
    issues: [],
    inputs: [],
    ...overrides,
  };
}

/** Forms 1 and 11. Form 11 is data-only in the shipped form map, which
 *  proves the inventory never gates mapping on a sparse registry. */
function makeForms() {
  const child = ctrl(3, 5, 6, 50, 40);
  const parent = ctrl(8, 10, 20, 200, 200, {
    tail: { anchorMode: 0, marginX: 0, marginY: 0, count: 1 },
    children: [child],
  });
  const loose = ctrl(3, 300, 300, 10, 10, { idWord: 0 });
  const form1 = form(1, [parent, loose], [parent, child]);
  const a = ctrl(4, 0, 0, 80, 30);
  const b = ctrl(4, 90, 0, 80, 30);
  const form11 = form(11, [a, b], [a, b]);
  return { forms: [form1, form11], parent, child, loose, a, b };
}

function invForm(inventory, formId) {
  const row = inventory.forms.find((entry) => entry.formId === formId);
  assert.ok(row, `inventory form ${formId}`);
  return row;
}

function invControl(inventory, formId, regIndex) {
  const control = invForm(inventory, formId).controls.find((entry) => entry.regIndex === regIndex);
  assert.ok(control, `inventory form ${formId} reg ${regIndex}`);
  return control;
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rop5-form-inventory-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('form inventory args: defaults, =values, and rejections', () => {
  assert.deepEqual(parseRoP5FormInventoryArgs([]), { out: null, snapshots: null, help: false });
  assert.deepEqual(
    parseRoP5FormInventoryArgs(['--out', 'inv.json', '--snapshots', 'snaps']),
    { out: 'inv.json', snapshots: 'snaps', help: false },
  );
  assert.deepEqual(
    parseRoP5FormInventoryArgs(['--out=inv.json', '--snapshots=snaps', '--help']),
    { out: 'inv.json', snapshots: 'snaps', help: true },
  );
  for (const argv of [
    ['--out'],
    ['--out', '--snapshots'],
    ['--out='],
    ['--snapshots'],
    ['--out', 'a.json', '--out', 'b.json'],
    ['--bogus'],
    ['positional'],
    ['-x'],
  ]) {
    assert.throws(() => parseRoP5FormInventoryArgs(argv), /rop5_form_inventory:/, JSON.stringify(argv));
  }
});

test('snapshot validation detaches data and rejects invalid/empty snapshots', () => {
  const data = snap([liveNode({ rect: { x: 1, y: 2, w: 3, h: 4 } })]);
  const normalized = validateRoP5AuditSnapshot(data, 'snapshot t.json');
  data.nodes[0].rect.x = 999;
  assert.equal(normalized.nodes[0].rect.x, 1, 'normalized nodes are detached clones');

  const noScreen = snap([liveNode()]);
  delete noScreen.screen;
  const badClip = snap([liveNode({ clip: { x: 0, y: 0, w: -1, h: 4 } })]);
  const cases = [
    null,
    [],
    { ...snap([liveNode()]), version: 2 },
    snap([]),
    noScreen,
    snap([liveNode()], { surface: { width: 0, height: 640 } }),
    snap([liveNode({ rect: { x: 0, y: 0, w: -1, h: 4 } })]),
    snap([liveNode({ regIndex: -1 })]),
    snap([liveNode({ regIndex: 1.5 })]),
    snap([liveNode({ visible: 'yes' })]),
    badClip,
    snap([liveNode()], { issues: [{ key: 'x' }] }),
    snap([liveNode()], { stack: [{ formId: '1', screen: 's' }] }),
    snap([liveNode()], { inputs: {} }),
  ];
  for (const bad of cases) {
    assert.throws(() => validateRoP5AuditSnapshot(bad, 'snapshot bad.json'), /rop5_form_inventory:/);
  }
});

test('no snapshots: every registered control is unobserved, nothing is a candidate', () => {
  const { forms } = makeForms();
  const inventory = buildRoP5FormInventory({ forms, snapshots: [] });
  assert.equal(inventory.format, 'rop5-form-inventory-v1');
  assert.equal(inventory.forms.length, 2);
  assert.equal(inventory.counts.controlCount, 5);
  assert.equal(inventory.counts.registeredControlCount, 4);
  assert.equal(inventory.counts.unregisteredControlCount, 1);
  assert.equal(inventory.counts.observedControlCount, 0);
  assert.equal(inventory.counts.hiddenControlCount, 0);
  assert.equal(inventory.counts.unobservedControlCount, 4, 'only registered controls are counted');
  assert.deepEqual(inventory.unknown.forms, []);
  assert.deepEqual(inventory.unknown.regs, []);
  assert.deepEqual(inventory.geometryCandidates, []);
  const loose = invForm(inventory, 1).controls.find((entry) => entry.regIndex === null);
  assert.ok(loose, 'unregistered source control is listed with regIndex null');
  assert.equal(loose.observation, 'unobserved');
  assert.deepEqual(loose.observations, []);
});

test('live nodes map by formId+regIndex: observed, hidden, unobserved, unknown, unregistered', () => {
  const { forms } = makeForms();
  const a = snap([
    // Child absolute rect = parent (10,20) + authored (5,6): matched with
    // no candidate, proving comparison is never raw parent-relative equality.
    liveNode({ key: 'f1-child', formId: 1, regIndex: 1, kind: 3, rect: { x: 15, y: 26, w: 50, h: 40 } }),
    liveNode({ key: 'f1-parent', formId: 1, regIndex: 0, kind: 8, visible: false, rect: { x: 10, y: 20, w: 200, h: 200 } }),
    liveNode({ key: 'f11-a', formId: 11, regIndex: 0, kind: 4, rect: { x: 0, y: 0, w: 80, h: 30 } }),
    liveNode({ key: 'unknown-form', formId: 99, regIndex: 0, kind: 3 }),
    liveNode({ key: 'unknown-reg', formId: 1, regIndex: 999, kind: 3 }),
    liveNode({ key: 'loose-live', formId: 1, regIndex: null, kind: 3, rect: { x: 300, y: 300, w: 10, h: 10 } }),
  ], { issues: [{ code: 'test-issue', key: 'f1-child' }] });
  const b = snap([
    liveNode({ key: 'f1-child-hidden', formId: 1, regIndex: 1, kind: 3, visible: false, rect: { x: 999, y: 999, w: 50, h: 40 } }),
    liveNode({ key: 'f1-parent-moved', formId: 1, regIndex: 0, kind: 8, rect: { x: 11, y: 20, w: 200, h: 200 } }),
    liveNode({ key: 'f11-a-kind', formId: 11, regIndex: 0, kind: 9, rect: { x: 0, y: 0, w: 80, h: 30 } }),
  ]);
  // Input order reversed on purpose: processing sorts by snapshot file.
  const inventory = buildRoP5FormInventory({
    forms,
    snapshots: [{ file: 'b.json', data: b }, { file: 'a.json', data: a }],
  });

  assert.deepEqual(inventory.snapshots.map((entry) => entry.file), ['a.json', 'b.json']);
  assert.equal(inventory.snapshots[0].issueCount, 1);
  assert.equal(inventory.snapshotIssues.length, 1);
  assert.equal(inventory.snapshotIssues[0].code, 'test-issue');
  assert.equal(inventory.snapshotIssues[0].snapshotFile, 'a.json');

  const child = invControl(inventory, 1, 1);
  assert.equal(child.observation, 'observed');
  assert.deepEqual(child.observationCounts, { observed: 1, hidden: 1, total: 2 });
  assert.equal(child.observations[0].snapshotFile, 'a.json');
  assert.deepEqual(child.observations[0].geometry.expectedRect, { x: 15, y: 26, w: 50, h: 40 });
  assert.equal(child.observations[0].geometry.candidate, false);
  assert.equal(child.observations[1].geometry.candidate, false, 'hidden deltas are recorded, not candidates');
  assert.equal(child.observations[1].geometry.delta.dx, 999 - 15);

  const parent = invControl(inventory, 1, 0);
  assert.equal(parent.observation, 'observed', 'visible in b.json wins over hidden in a.json');
  assert.deepEqual(parent.observationCounts, { observed: 1, hidden: 1, total: 2 });

  const moved = inventory.geometryCandidates.find((c) => c.formId === 1 && c.regIndex === 0);
  assert.ok(moved);
  assert.deepEqual(moved.reasons, ['position-mismatch']);
  assert.deepEqual(moved.expectedRect, { x: 10, y: 20, w: 200, h: 200 });
  assert.deepEqual(moved.liveRect, { x: 11, y: 20, w: 200, h: 200 });
  assert.deepEqual(moved.delta, { dx: 1, dy: 0, dw: 0, dh: 0 });
  assert.equal(moved.snapshotFile, 'b.json');
  assert.equal(moved.sourceFile, 'public/assets5/blobs/gameui.png/1_0.bin');
  assert.equal(moved.nodeSource, 'test-source');

  const a11 = invControl(inventory, 11, 0);
  assert.equal(a11.observation, 'observed', 'form 11 maps despite the sparse form-map registry');
  const kindCandidate = inventory.geometryCandidates.find((c) => c.formId === 11 && c.regIndex === 0);
  assert.ok(kindCandidate);
  assert.deepEqual(kindCandidate.reasons, ['kind-mismatch']);

  const b11 = invControl(inventory, 11, 1);
  assert.equal(b11.observation, 'unobserved');
  assert.ok(
    !inventory.geometryCandidates.some((c) => c.formId === 11 && c.regIndex === 1),
    'unobserved is never a geometry candidate',
  );

  assert.deepEqual(
    inventory.unknown.forms.map((g) => [g.formId, g.nodeCount, g.snapshotFiles, g.nodes[0].key]),
    [[99, 1, ['a.json'], 'unknown-form']],
  );
  assert.deepEqual(
    inventory.unknown.regs.map((g) => [g.formId, g.regIndex, g.nodeCount, g.nodes[0].key]),
    [[1, 999, 1, 'unknown-reg']],
  );

  const form1 = invForm(inventory, 1);
  assert.deepEqual(form1.unregisteredObservedNodes.map((n) => n.key), ['loose-live']);
  const loose = form1.controls.find((entry) => entry.regIndex === null);
  assert.deepEqual(loose.observations, [], 'regIndex:null live nodes are not guessed onto source controls');

  assert.deepEqual(inventory.counts, {
    formCount: 2,
    controlCount: 5,
    registeredControlCount: 4,
    unregisteredControlCount: 1,
    snapshotCount: 2,
    snapshotNodeCount: 9,
    matchedNodeCount: 6,
    observedControlCount: 3,
    hiddenControlCount: 0,
    unobservedControlCount: 1,
    unregisteredObservedNodeCount: 1,
    unknownFormCount: 1,
    unknownFormNodeCount: 1,
    unknownRegCount: 1,
    unknownRegNodeCount: 1,
    geometryCandidateCount: 2,
    snapshotIssueCount: 1,
  });
});

test('anchored panels: expected rect follows the snapshot surface, not authored size', () => {
  // anchorMode 144 = x-start 2 / x-end 1: x = margin (0), w = surfaceW - x - margin.
  const panel = ctrl(8, 10, 5, 100, 50, { tail: { anchorMode: 144, marginX: 0, marginY: 0, count: 0 } });
  const forms = [form(2, [panel], [panel])];
  const data = snap([
    liveNode({ key: 'panel', formId: 2, regIndex: 0, kind: 8, rect: { x: 0, y: 5, w: 790, h: 50 } }),
  ], { surface: { width: 800, height: 640 } });
  const inventory = buildRoP5FormInventory({ forms, snapshots: [{ file: 's.json', data }] });
  const observation = invControl(inventory, 2, 0).observations[0];
  assert.deepEqual(observation.geometry.expectedRect, { x: 0, y: 5, w: 790, h: 50 });
  assert.equal(observation.geometry.candidate, false, 'surface-driven resize is not a candidate');
});

test('build is deterministic and rejects duplicate/inconsistent source data', () => {
  const { forms } = makeForms();
  const data = snap([liveNode({ key: 'n', formId: 11, regIndex: 1, kind: 4, rect: { x: 90, y: 0, w: 80, h: 30 } })]);
  const one = buildRoP5FormInventory({ forms, snapshots: [{ file: 's.json', data }] });
  const two = buildRoP5FormInventory({ forms, snapshots: [{ file: 's.json', data }] });
  assert.equal(JSON.stringify(one), JSON.stringify(two));

  assert.throws(() => buildRoP5FormInventory({ forms: [], snapshots: [] }), /non-empty/);
  assert.throws(
    () => buildRoP5FormInventory({ forms: [forms[0], forms[0]], snapshots: [] }),
    /duplicate form 1/,
  );
  assert.throws(
    () => buildRoP5FormInventory({
      forms,
      snapshots: [{ file: 's.json', data }, { file: 's.json', data }],
    }),
    /duplicate snapshot file/,
  );
  const orphan = ctrl(3, 0, 0, 10, 10);
  const stray = form(3, [ctrl(3, 0, 0, 10, 10)], [orphan]);
  assert.throws(() => buildRoP5FormInventory({ forms: [stray], snapshots: [] }), /not a control in the tree/);
});

test('readRoP5AuditSnapshots sorts files and rejects empty/invalid directories', () => {
  withTempDir((dir) => {
    fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify(snap([liveNode()])));
    fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify(snap([liveNode()])));
    fs.writeFileSync(path.join(dir, 'note.txt'), 'ignored');
    fs.mkdirSync(path.join(dir, 'c.json'));
    assert.deepEqual(readRoP5AuditSnapshots(dir).map((entry) => entry.file), ['a.json', 'b.json']);
  });
  withTempDir((dir) => {
    assert.throws(() => readRoP5AuditSnapshots(dir), /contains no \*\.json files/);
    fs.writeFileSync(path.join(dir, 'bad.json'), '{not json');
    assert.throws(() => readRoP5AuditSnapshots(dir), /not valid JSON/);
    fs.writeFileSync(path.join(dir, 'bad.json'), '  ');
    assert.throws(() => readRoP5AuditSnapshots(dir), /is empty/);
  });
  assert.throws(() => readRoP5AuditSnapshots(path.join(os.tmpdir(), 'rop5-no-such-dir-xyz')), /cannot read snapshots directory/);
});

test('loadRoP5GameuiForms rejects wrong info count and missing form blobs', () => {
  const writeInfo = (dir, count) => {
    const gameuiDir = path.join(dir, 'blobs', 'gameui.png');
    fs.mkdirSync(gameuiDir, { recursive: true });
    const info = new Uint8Array(12);
    new DataView(info.buffer).setUint32(0, count, true);
    fs.writeFileSync(path.join(gameuiDir, '0.bin'), info);
  };
  withTempDir((dir) => {
    writeInfo(dir, 1);
    assert.throws(() => loadRoP5GameuiForms(dir), /claims 1 forms, expected 76/);
  });
  withTempDir((dir) => {
    writeInfo(dir, 76);
    assert.throws(() => loadRoP5GameuiForms(dir), /missing gameui form blobs: 1_0\.bin/);
  });
});

test('real gameui blobs: all 76 forms inventory and a live node maps onto form 1', () => {
  const forms = loadRoP5GameuiForms();
  assert.equal(forms.length, 76);
  assert.deepEqual(forms.map((f) => f.formId), Array.from({ length: 76 }, (_, i) => i + 1));

  const countControls = (/** @type {any} */ control) => 1
    + (control.children ?? []).reduce((/** @type {number} */ sum, /** @type {any} */ c) => sum + countControls(c), 0);
  const expectedControls = forms.reduce((sum, f) => sum
    + f.children.reduce((inner, c) => inner + countControls(c), 0), 0);
  const expectedRegistered = forms.reduce((sum, f) => sum + f.regOrder.length, 0);

  const inventory = buildRoP5FormInventory({ forms, snapshots: [] });
  assert.equal(inventory.counts.formCount, 76);
  assert.equal(inventory.counts.controlCount, expectedControls);
  assert.equal(inventory.counts.registeredControlCount, expectedRegistered);
  assert.equal(inventory.counts.unobservedControlCount, expectedRegistered);

  const first = forms[0];
  assert.ok(first.regOrder.length > 0, 'form 1 has a registered control');
  const firstLayout = roP5AnchoredLayout(first, 960, 640);
  const regIndex = first.regOrder.findIndex((control) => {
    const rect = firstLayout.get(control);
    return rect && rect.w > 0 && rect.h > 0 && rect.x >= 0 && rect.y >= 0 && rect.x < 960 && rect.y < 640;
  });
  assert.ok(regIndex >= 0, 'form 1 has a registered control inside the 960x640 surface');
  const expectedRect = firstLayout.get(first.regOrder[regIndex]);
  assert.ok(expectedRect);
  const data = snap([
    liveNode({
      key: 'real-f1r0',
      formId: 1,
      regIndex,
      kind: first.regOrder[regIndex].kind,
      rect: { ...expectedRect },
    }),
  ]);
  const mapped = buildRoP5FormInventory({ forms, snapshots: [{ file: 'live.json', data }] });
  const control = invControl(mapped, 1, regIndex);
  assert.equal(control.observation, 'observed');
  assert.deepEqual(control.observations[0].geometry.expectedRect, { ...expectedRect });
  assert.equal(control.observations[0].geometry.candidate, false);
  assert.equal(mapped.counts.observedControlCount, 1);
});
