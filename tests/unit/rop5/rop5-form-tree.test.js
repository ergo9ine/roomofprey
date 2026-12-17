/**
 * Room of Prey 5 — retained FormTree / TreePainter parity (Rewrite Wave 2).
 *
 * Loads the real staged `public/assets5/blobs/gameui.png` form blobs and pins:
 *   - anchored rects + `formMeta` from the shipped 76-form map
 *   - `resize` re-anchoring + version/dirty tracking
 *   - hydration visibility and the set-30 unread badge toggle
 *   - byte parity with `buildRop5FormPaintPlan`'s sprite ops
 *   - `setVisible` / `setSprite` / `setText` targeted updates
 *   - hit-test gates (modal form, hidden, swallow, touchable mask)
 *   - tree-painter caching + AsyncFormPrefetchGate coalescing
 *   - router FormStack modal suppression + `closeForm` semantics
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { rop5FormById } from '../../../src/packs/rop5/ui/form-map.js';
import { createRop5FormTree } from '../../../src/packs/rop5/ui/form-tree.js';
import { roP5AnchoredLayout } from '../../../src/packs/rop5/core/coords.js';
import {
  ROP5_FORM_HYDRATION,
  buildRop5FormPaintPlan,
} from '../../../src/packs/rop5/render/form-paint.js';
import {
  createRop5TreePainter,
  paintRop5FormTree,
} from '../../../src/packs/rop5/render/tree-painter.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import {
  ROP5_ID_HIDDEN,
  ROP5_ID_MODAL_MASK,
  ROP5_ID_SELF_HIT,
  ROP5_ID_SWALLOW,
  ROP5_ID_TOUCHABLE_MASK,
} from '../../../src/packs/rop5/ui/forms.js';
import { createAsyncFormPrefetchGate } from '../../../src/platform/ui-stack/prefetch-gate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const FORM_IDS = Object.freeze([4, 8, 12, 13, 14, 29, 43, 44]);

/** @param {number} formId */
function formBlob(formId) {
  return new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
}

/** @type {Record<number, any>} */
const forms = {};
for (const formId of FORM_IDS) forms[formId] = parseRoP5Form(formBlob(formId), { formIndex: formId - 1 });

/** @param {number} formId */
function treeFor(formId, extra = {}) {
  return createRop5FormTree(forms[formId], {
    surface: SURFACE,
    hydration: ROP5_FORM_HYDRATION[formId] ?? null,
    ...extra,
  });
}

/** @param {any[]} ops @param {number} setNo */
function opsOfSet(ops, setNo) {
  return ops.filter((op) => op.sprite.setNo === setNo);
}

/** @param {any} formId */
test('FormTree: anchored rects and formMeta come from the shipped form + map', () => {
  for (const formId of FORM_IDS) {
    const form = forms[formId];
    const tree = treeFor(formId);
    assert.equal(tree.formId, formId);
    assert.deepEqual(tree.formMeta, rop5FormById(formId));
    const layout = roP5AnchoredLayout(form, 960, 640);
    for (let reg = 0; reg < form.regOrder.length; reg += 1) {
      const node = tree.nodeByReg(reg);
      assert.ok(node, `form ${formId} reg ${reg} retained`);
      const expected = layout.get(form.regOrder[reg]);
      assert.deepEqual(node.rect, expected, `form ${formId} reg ${reg} anchored rect`);
    }
    assert.ok(tree.snapshot().nodes.length > 0);
  }
});

test('FormTree: resize re-anchors only on a real size change and bumps version', () => {
  const tree = treeFor(43);
  const version0 = tree.version;
  const before = tree.snapshot().nodes.map((node) => ({ ...node.rect }));
  assert.equal(tree.resize(960, 640), false, 'same size is a no-op');
  assert.equal(tree.version, version0, 'no-op resize keeps the version');
  assert.equal(tree.resize(1136, 640), true);
  assert.ok(tree.version > version0, 'real resize bumps version');
  const after = tree.snapshot().nodes.map((node) => ({ ...node.rect }));
  assert.ok(after.some((rect, i) => rect.x !== before[i].x || rect.w !== before[i].w), 'anchored rects moved');
});

test('FormTree: hydration and the set-30 unread badge follow form-paint visibility', () => {
  const tree = treeFor(43);
  assert.equal(opsOfSet(tree.collectVisibleSprites(), 30).length, 0, 'blank unread ovals suppressed');
  assert.ok(tree.requiredSpriteSets().includes(470));
  assert.ok(!tree.requiredSpriteSets().includes(30));

  const version0 = tree.version;
  assert.equal(tree.applyHydration(ROP5_FORM_HYDRATION[43], 3), true);
  assert.ok(tree.version > version0, 'badge toggle bumps version');
  assert.ok(opsOfSet(tree.collectVisibleSprites(), 30).length > 0, 'live badge keeps its oval');
  assert.ok(tree.requiredSpriteSets().includes(30), 'badge set prefetches while unread');

  tree.applyHydration(ROP5_FORM_HYDRATION[43], 0);
  assert.equal(opsOfSet(tree.collectVisibleSprites(), 30).length, 0, 'badge hides again at zero');
});

test('FormTree: collectVisibleSprites is byte-identical to buildRop5FormPaintPlan', () => {
  for (const formId of [4, 8, 12, 13, 14, 29, 44]) {
    const tree = treeFor(formId);
    const frame = { screen: 'parity', formId };
    const router = {
      stackOf: () => [frame],
      formOf: (id) => forms[id] ?? null,
      rowsOf: () => [],
      vmViewOf: () => null,
      frameInfoOf: () => null,
      optionStateOf: () => null,
      popupStateOf: () => null,
      pressedPanelOf: () => null,
    };
    const plan = buildRop5FormPaintPlan(router, { surface: SURFACE });
    assert.deepEqual(plan.frames[0].spriteOps, tree.collectVisibleSprites(), `form ${formId} sprite ops`);
  }
});

test('FormTree: setVisible / setSprite / setText are targeted dirty updates', () => {
  const tree = treeFor(4);
  const node = tree.nodeByReg(16);
  assert.ok(node, 'form 4 reg 16 is the SaveBut card');
  const version0 = tree.version;

  assert.equal(tree.setVisible(16, false), true);
  assert.ok(tree.version > version0);
  assert.ok(!tree.collectVisibleSprites().some((op) => op.sprite.setNo === 4 && op.sprite.dataIdx === 3));

  tree.setVisible(16, true);
  const version1 = tree.version;
  assert.equal(tree.setSprite(16, 999, 2, 1), true);
  assert.ok(tree.version > version1);
  const op = tree.collectVisibleSprites().find((entry) => entry.sprite.setNo === 999);
  assert.deepEqual(op.sprite, { setNo: 999, dataIdx: 2, cutIdx: 1 });

  const version2 = tree.version;
  assert.equal(tree.setText(16, '저장하기'), true);
  assert.ok(tree.version > version2);
  assert.equal(tree.nodeByReg(16).text, '저장하기');

  tree.markClean();
  assert.equal(tree.dirty, false);
  assert.ok(tree.snapshot().nodes.every(function dirtyOff(entry) {
    return entry.dirty === false && entry.children.every(dirtyOff);
  }));
  assert.equal(tree.setVisible(9999, true), false, 'unknown reg is a no-op');
});

function syntheticControl(overrides = {}) {
  return {
    kind: 3,
    idWord: ROP5_ID_SELF_HIT | 0x1,
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    children: [],
    tail: { spriteSetId: 9, spriteIndex: 0 },
    ...overrides,
  };
}

function syntheticForm(children, headerIdWord = 0) {
  return {
    formId: 90,
    header: { idWord: headerIdWord, x: 0, y: 0, w: 960, h: 640 },
    children,
    regOrder: children,
  };
}

test('FormTree: hitTest honours modal, hidden, swallow and touchable gates', () => {
  const touchable = treeForSynthetic([syntheticControl()]);
  assert.ok(touchable.hitTest(50, 50), 'SELF_HIT leaf answers');
  assert.equal(touchable.hitTest(500, 500), null, 'outside the leaf misses');

  const hidden = treeForSynthetic([syntheticControl({ idWord: ROP5_ID_HIDDEN | 0x1 })]);
  assert.equal(hidden.hitTest(50, 50), null, 'hidden leaf never hits');

  const swallow = treeForSynthetic([syntheticControl({ idWord: ROP5_ID_SWALLOW | 0x1 })]);
  assert.equal(swallow.hitTest(50, 50), null, 'swallow subtree never hits');

  const modal = treeForSynthetic([syntheticControl()], ROP5_ID_MODAL_MASK);
  assert.equal(modal.hitTest(50, 50), null, 'modal form gate kills the hit');

  const plain = treeForSynthetic([syntheticControl({ idWord: 0x1 })]);
  assert.equal(plain.hitTest(50, 50), null, 'plain leaf is not touchable');

  const container = treeForSynthetic([{
    ...syntheticControl({ kind: 8, w: 200, h: 200 }),
    children: [syntheticControl({ idWord: 0x1, x: 10, y: 10, w: 20, h: 20 })],
  }]);
  const hit = container.hitTest(100, 100);
  assert.equal(hit?.kind, 8, 'container SELF_HIT wins when no child hits');
  assert.equal((hit.idWord & ROP5_ID_TOUCHABLE_MASK), ROP5_ID_SELF_HIT);
});

function treeForSynthetic(children, headerIdWord = 0) {
  return createRop5FormTree(syntheticForm(children, headerIdWord), { surface: SURFACE });
}

test('TreePainter: retains one tree per form and coalesces shared sprite sets', async () => {
  const loads = [];
  const gate = createAsyncFormPrefetchGate({
    load: async (key) => { loads.push(String(key)); },
  });
  const painter = createRop5TreePainter({ prefetchGate: gate });
  const t1 = painter.ensureTree(forms[43], { surface: SURFACE, hydration: ROP5_FORM_HYDRATION[43] });
  const t2 = painter.ensureTree(forms[43], { surface: SURFACE, hydration: ROP5_FORM_HYDRATION[43] });
  assert.equal(t1, t2, 'same parsed form retains one tree');
  assert.notEqual(painter.ensureTree(forms[14], { surface: SURFACE, hydration: ROP5_FORM_HYDRATION[14] }), t1);

  const r1 = await painter.prefetchForm(forms[43], { surface: SURFACE, hydration: ROP5_FORM_HYDRATION[43] });
  const r2 = await painter.prefetchForm(forms[14], { surface: SURFACE, hydration: ROP5_FORM_HYDRATION[14] });
  assert.equal(r1.formKey, '43');
  assert.equal(r2.formKey, '14');
  assert.equal(r1.ready, true);
  assert.equal(r2.ready, true);
  // Wave 2 canonical banks (Forms 43+14): every visible tree sprite set.
  assert.deepEqual(
    [...new Set(loads)].sort((a, b) => Number(a) - Number(b)),
    ['17', '21', '28', '263', '460', '470', '892', '893', '894', '895', '896', '1167'],
    'every required set requested',
  );
  assert.equal(loads.filter((key) => key === '470').length, 1, 'shared set 470 loaded once');
  assert.ok(gate.snapshot().readyKeys.includes('470'));

  const ops = painter.collectSpriteOps(forms[43], { surface: SURFACE, hydration: ROP5_FORM_HYDRATION[43] });
  assert.deepEqual(ops, treeFor(43).collectVisibleSprites());

  assert.equal(painter.invalidate(forms[43]), true);
  assert.equal(painter.invalidate(forms[43]), false);
  assert.notEqual(
    painter.ensureTree(forms[43], { surface: SURFACE, hydration: ROP5_FORM_HYDRATION[43] }),
    t1,
    'invalidate drops the retained tree',
  );
});

test('TreePainter: paintRop5FormTree walks the retained ops and marks clean', () => {
  const tree = treeFor(43);
  const ops = tree.collectVisibleSprites();
  const assets = {
    spriteSet: () => null,
    spriteImage: () => null,
    imageSize: () => null,
  };
  const ctx = {
    save() {}, restore() {}, drawImage() {},
  };
  const painted = paintRop5FormTree(ctx, tree, assets, { viewW: 960, viewH: 640 });
  assert.ok(Number.isInteger(painted) && painted >= 0, 'paint count is a number');
  assert.ok(ops.length > 0, 'the route form has native ops');
  assert.equal(tree.dirty, false, 'painting marks the retained tree clean');
});

test('Router FormStack: modal suppression and closeForm semantics survive the cutover', () => {
  const router = createRoP5FormRouter({ forms, surface: SURFACE });
  assert.deepEqual(router.formStackOf(), {
    entries: [], size: 0, top: null, modalTopIndex: -1, focusTrapped: false,
  });
  assert.equal(router.open('route').opened, true);
  assert.equal(router.open('popup', { popupType: 0 }).opened, true);
  const snap = router.formStackOf();
  assert.equal(snap.size, 2);
  assert.deepEqual(router.stackOf().map((frame) => frame.screen), ['route', 'popup']);
  assert.equal(snap.top.modal, true, 'popup entry is modal');
  assert.equal(snap.modalTopIndex, 1);
  assert.equal(router.isSuppressed('route'), true);
  assert.equal(router.isSuppressed('popup'), false);

  const closed = router.closeForm('route');
  assert.equal(closed.closed, true);
  assert.deepEqual([...closed.removed], ['route', 'popup'], 'closeForm removes the named frame and overlays above it');
  assert.deepEqual(router.stackOf(), []);
  assert.equal(router.closeForm('route').closed, false);
  assert.deepEqual([...router.closeForm('route').removed], []);
});
