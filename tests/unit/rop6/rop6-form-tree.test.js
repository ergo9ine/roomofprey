/**
 * Room of Prey 6 — Rewrite Wave 2 Step 2C: decoded ELF leaf tails, the
 * retained `FormTree`, the `TreePainter` cutover and the shared text layout.
 *
 * Loads the real staged `public/assets6/blobs/gameui.png` blobs and pins:
 *   - the 56-form census: 207 Sprite / 1156 SpriteGroup / 14 Custom / 2803 Panel
 *   - the kind-3/4/8 tail decode (cflUiSprite::Construct 0x1bc2d4,
 *     cflUiSpriteGroup::Construct 0x1bc7e8, cflUiCustom::Construct 0x1b896c)
 *   - `rop6AdjustFormTree` rect parity over the shipped forms
 *   - visibility/state/sprite/text/tick/draw-page updates and hit gates
 *   - the retained painter cache, prefetch coalescing and paint accounting
 *   - the pack-6 exact-fit wrap rule now served by platform/ui-stack
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ROP6_ID_DRAWPAGE,
  ROP6_ID_HIDDEN,
  ROP6_ID_MODAL_MASK,
  ROP6_ID_SELF_HIT,
  ROP6_ID_SWALLOW,
  ROP6_ID_TOUCHABLE_MASK,
  parseRoP6Form,
  rop6RuntimeSpriteIdWord,
  rop6UiStringAt,
} from '../../../src/packs/rop6/ui/forms.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from '../../../src/packs/rop6/ui/summary.js';
import {
  ROP6_SPRITEGROUP_STATE_TO_SLOT,
  createRop6FormTree,
  rop6FormDrawClip,
} from '../../../src/packs/rop6/ui/form-tree.js';
import {
  createRop6TreePainter,
  paintRop6FormTree,
} from '../../../src/packs/rop6/render/tree-painter.js';
import { rop6CachedFormArt, rop6PrefetchFormArt } from '../../../src/packs/rop6/render/ui-art-host.js';
import { createAsyncFormPrefetchGate } from '../../../src/platform/ui-stack/prefetch-gate.js';
import {
  advanceRoP6,
  lineHeightRoP6,
  utf8RoP6Step,
  wrapRoP6Bytes,
} from '../../../src/packs/rop6/render/text.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const GAMEUI = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const SURFACE = Object.freeze({ width: 1280, height: 768 });
const FORM_IDS = Object.freeze([1, 2, 3, 14, 17, 22, 25, 28]);

const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
const BLOBS = Array.from({ length: 56 }, (_, index) => new Uint8Array(fs.readFileSync(
  path.join(GAMEUI, `1_${index}.bin`),
)));
const FORMS = BLOBS.map((bytes, formIndex) => parseRoP6Form(bytes, { formIndex }));

/** @param {number} formId */
function formOf(formId) {
  return FORMS[formId - 1];
}

/** @param {number} formId */
function bytesOf(formId) {
  return BLOBS[formId - 1];
}

/** @param {any} form @param {(control: any) => void} visit */
function walkForm(form, visit) {
  const walk = (control) => {
    visit(control);
    for (const child of control.children) walk(child);
  };
  for (const child of form.children) walk(child);
}

/** @param {any} node @param {(entry: any) => void} visit */
function walkNode(node, visit) {
  visit(node);
  for (const child of node.children) walkNode(child, visit);
}

/** @param {any} tree */
function allNodes(tree) {
  const out = [];
  for (const root of tree.snapshot().nodes) walkNode(root, (node) => out.push(node));
  return out;
}

/** @param {number} formId */
function treeFor(formId, extra = {}) {
  return createRop6FormTree(formOf(formId), {
    formBytes: bytesOf(formId),
    infoBytes: INFO,
    surface: SURFACE,
    ...extra,
  });
}

/** @param {any} form */
function controlsOf(form) {
  const out = [];
  walkForm(form, (control) => out.push(control));
  return out;
}

test('gameui: all 56 blobs parse with the shipped kind census (4180 controls)', () => {
  const counts = { 3: 0, 4: 0, 8: 0, 9: 0 };
  let total = 0;
  for (const form of FORMS) {
    walkForm(form, (control) => {
      total += 1;
      counts[control.kind] += 1;
    });
  }
  assert.equal(FORMS.length, 56);
  assert.equal(total, 4180);
  assert.deepEqual(counts, { 3: 207, 4: 1156, 8: 14, 9: 2803 });
});

test('ELF leaf tails: Sprite decodes cflUiSprite::Construct fields (0x1bc2d4)', () => {
  let sprites = 0;
  for (const form of FORMS) {
    walkForm(form, (control) => {
      if (control.kind !== 3) return;
      sprites += 1;
      const tail = control.tail;
      assert.equal(typeof tail.spriteSetId, 'number');
      assert.equal(typeof tail.spriteIndex, 'number');
      assert.equal(typeof tail.tileStepX, 'number');
      assert.equal(typeof tail.tileStepY, 'number');
      assert.equal(typeof tail.loopFlag, 'boolean');
      assert.ok(Number.isInteger(tail.animMode));
      assert.ok(tail.animMode >= 0 && tail.animMode <= 3);
      assert.equal(tail.raw.length, 8, 'raw tail is 8 B, not the old 16 B leaf span');
    });
  }
  assert.equal(sprites, 207);
  // A shipped sample: form 2 @680 is set 4 data 14, no tiling, no loop/anim bits.
  const sample = controlsOf(formOf(2)).find((control) => control.offset === 680);
  assert.deepEqual(
    {
      spriteSetId: sample.tail.spriteSetId,
      spriteIndex: sample.tail.spriteIndex,
      tileStepX: sample.tail.tileStepX,
      tileStepY: sample.tail.tileStepY,
      loopFlag: sample.tail.loopFlag,
      animMode: sample.tail.animMode,
      raw: sample.tail.raw.length,
    },
    { spriteSetId: 4, spriteIndex: 14, tileStepX: 0, tileStepY: 0, loopFlag: false, animMode: 0, raw: 8 },
  );
});

test('runtime sprite idWord gains the repeat playback bit in tree and clone only', () => {
  const sample = controlsOf(formOf(2)).find((control) => control.offset === 680);
  assert.equal(sample.idWord, 0x8001);
  assert.equal(sample.tail.loopFlag, false);

  const retainedTree = treeFor(2);
  const retained = retainedTree.nodeByOffset(680);
  assert.equal(retainedTree.nodeByName('_sprVoiceIcon'), retained);
  assert.equal(retained.idWord, 0x88001);

  const adjusted = rop6CloneFormAdjusted(formOf(2), rop6AdjustFormTree(formOf(2), bytesOf(2)));
  const cloned = controlsOf(adjusted).find((control) => control.offset === 680);
  assert.equal(cloned.idWord, 0x88001);
  assert.equal(cloned.tail.loopFlag, false);
  assert.equal(sample.idWord, 0x8001, 'raw parsed idWord stays unchanged');

  assert.equal(rop6RuntimeSpriteIdWord(3, 0x00800001), 0x00800001, 'kind 3 loop flag suppresses the bit');
  assert.equal(rop6RuntimeSpriteIdWord(3, 0x80008001), 0x80088001, 'kind 3 high bit stays unsigned');
  assert.equal(rop6RuntimeSpriteIdWord(3, 0x80800001), 0x80800001, 'kind 3 loop flag and high bit stay unchanged');
  assert.equal(rop6RuntimeSpriteIdWord(4, 0x8001), 0x8001, 'non sprite kind stays unchanged');
  assert.equal(rop6RuntimeSpriteIdWord(4, 0x80008001), 0x80008001, 'non sprite high bit stays unchanged');

  const leaf = (offset, kind, idWord) => ({
    offset,
    kind,
    kindName: kind === 3 ? 'Sprite' : 'SpriteGroup',
    idWord,
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    runtimeX: 0,
    runtimeY: 0,
    runtimeW: 10,
    runtimeH: 10,
    children: [],
    tail: kind === 3 ? { spriteSetId: 1, spriteIndex: 0 } : { slots: [] },
  });
  const leaves = [leaf(10, 3, 0x00800001), leaf(20, 4, 0x8001), leaf(30, 3, 0x80008001)];
  const synthetic = {
    formId: 92,
    header: { idWord: 0, x: 0, y: 0, w: 1280, h: 768 },
    children: leaves,
    regOrder: leaves,
  };
  const clonedSynthetic = rop6CloneFormAdjusted(synthetic, null);
  assert.deepEqual(
    clonedSynthetic.children.map((control) => control.idWord),
    [0x00800001, 0x8001, 0x80088001],
  );
  const syntheticTree = createRop6FormTree(synthetic, { surface: SURFACE });
  assert.deepEqual(
    [10, 20, 30].map((offset) => syntheticTree.nodeByOffset(offset).idWord),
    [0x00800001, 0x8001, 0x80088001],
  );
  assert.deepEqual(
    leaves.map((control) => control.idWord),
    [0x00800001, 0x8001, 0x80008001],
    'synthetic inputs stay unchanged',
  );
});

test('ELF leaf tails: SpriteGroup holds all 5 ChangeState slots + 28 B raw (0x1bc7e8)', () => {
  let groups = 0;
  let parentLinks = 0;
  let soundNames = 0;
  let useParent = 0;
  let slot4Sets = 0;
  const resolved = new Set();
  for (const form of FORMS) {
    walkForm(form, (control) => {
      if (control.kind !== 4) return;
      groups += 1;
      const tail = control.tail;
      assert.equal(tail.slots.length, 5, 'all five states decode (0->0, 1->1, 2->2, 3/5->3, 4->4)');
      for (const slot of tail.slots) {
        assert.ok(Number.isInteger(slot.set));
        assert.ok(Number.isInteger(slot.data));
      }
      if (tail.parentLinkOffset >= 0) parentLinks += 1;
      if (tail.soundNameOffset >= 0) {
        soundNames += 1;
        const name = rop6UiStringAt(INFO, tail.soundNameOffset);
        assert.ok(typeof name === 'string' && name.length > 0, `sound @${tail.soundNameOffset} resolves`);
        resolved.add(name);
      }
      if (tail.useParentState) useParent += 1;
      if (tail.slots[4].set >= 0) slot4Sets += 1;
      assert.equal(tail.raw.length, 0x1c, 'raw rec+0x14..+0x2f is 28 B');
      assert.equal(tail.soundNameOffset >= 0, tail.soundNameOffset !== -1);
    });
  }
  assert.equal(groups, 1156);
  assert.equal(parentLinks, 379);
  assert.equal(soundNames, 374);
  assert.equal(useParent, 446);
  assert.equal(slot4Sets, 16, '16 SpriteGroups carry a non-empty slot 4 (the +0x24 pair)');
  assert.ok(resolved.has('minigame_keypad_close_btn'));
  assert.ok(resolved.has('popup_center_press_yes'));

  const keypad = createRop6FormTree(formOf(11), {
    formBytes: bytesOf(11),
    infoBytes: INFO,
    surface: SURFACE,
  }).nodeByOffset(1660);
  assert.equal(keypad.soundNameOffset, 2420);
  assert.equal(keypad.soundName, 'minigame_keypad_close_btn', 'FormTree attaches the pool SFX name');
  assert.equal(keypad.parentLinkOffset, 1905);
});

test('ELF leaf tails: Custom decodes [this+0x3c] and the shared pool decoder validates', () => {
  let customs = 0;
  for (const form of FORMS) {
    walkForm(form, (control) => {
      if (control.kind !== 8) return;
      customs += 1;
      assert.equal(typeof control.tail.customParam, 'number');
      assert.equal(control.tail.customParam, 0, 'shipped Custom records carry param 0');
      assert.equal(control.tail.raw.length, 4, 'raw rec+0x14..+0x17');
    });
  }
  assert.equal(customs, 14);
  assert.throws(() => rop6UiStringAt(new Uint8Array(4), 0), /rop6-ui-short-info/);
  assert.throws(() => rop6UiStringAt(INFO, -1), /rop6-ui-bad-string-offset/);
  assert.throws(() => rop6UiStringAt(INFO, 1.5), /rop6-ui-bad-string-offset/);
  assert.equal(rop6UiStringAt(INFO, INFO.length), null);
});

test('FormTree: anchored rects equal rop6AdjustFormTree on the shipped forms', () => {
  for (const formId of FORM_IDS) {
    const form = formOf(formId);
    const bytes = bytesOf(formId);
    const tree = treeFor(formId);
    const adj = rop6AdjustFormTree(form, bytes);
    for (const [offset, rect] of adj) {
      const node = tree.nodeByOffset(offset);
      assert.ok(node, `form ${formId} offset ${offset} retained`);
      assert.deepEqual(node.rect, { x: rect.x, y: rect.y, w: rect.w, h: rect.h }, `form ${formId} @${offset}`);
    }
    assert.equal(allNodes(tree).length, adj.size, 'every control retained once');
  }
});

test('FormTree: node lookup by name/offset/reg, visibility and state updates', () => {
  const tree = treeFor(1);
  const menu = tree.nodeByName('_sgMenuBut');
  assert.ok(menu);
  assert.equal(menu, tree.nodeByOffset(124));
  assert.equal(menu, tree.nodeByReg(menu.regIndex));
  assert.equal(menu.regIndex, 1, '_cusBefore registers first; the menu SpriteGroup is next');
  assert.equal(tree.nodeByName('missing-name'), null);
  assert.equal(tree.nodeByOffset(999999), null);
  assert.equal(tree.nodeByReg(9999), null);

  const before = tree.collectVisibleSprites().length;
  assert.equal(tree.setVisible('_sgMenuBut', false), true);
  assert.ok(tree.version > 0);
  assert.equal(tree.collectVisibleSprites().length, before - 1);
  assert.equal(tree.setVisible('_sgMenuBut', true), true);
  assert.equal(tree.collectVisibleSprites().length, before);
  assert.equal(tree.setVisible('missing-name', true), false);

  const states = tree.nodeByName('_sgMenuBut').slots;
  assert.equal(tree.setState('_sgMenuBut', -1), true);
  assert.equal(tree.collectVisibleSprites().some((op) => op.offset === 124), false, 'state -1 is the clear leg');
  for (let state = 0; state <= 5; state += 1) {
    assert.equal(tree.setState('_sgMenuBut', state), true);
    const op = tree.collectVisibleSprites().find((entry) => entry.offset === 124) ?? null;
    const idx = ROP6_SPRITEGROUP_STATE_TO_SLOT[state];
    const slot = states[idx];
    if (slot.set < 0 || slot.data < 0) {
      assert.equal(op, null, `state ${state} has no paint slot`);
    } else {
      assert.equal(op.set, slot.set);
      assert.equal(op.data, slot.data);
      assert.equal(op.state, state);
    }
  }
  assert.equal(tree.setState('_sgMenuBut', 6), false);
  assert.equal(tree.setState('missing-name', 0), false);
});

test('FormTree: setSprite/setText/setTick/setDrawPage/markClean are targeted dirty updates', () => {
  const tree = treeFor(1);
  const menuOffset = 124;
  assert.equal(tree.setSprite('_sgMenuBut', 999, 7, 2), true);
  const op = tree.collectVisibleSprites().find((entry) => entry.offset === menuOffset);
  assert.deepEqual(op, {
    offset: menuOffset,
    name: '_sgMenuBut',
    kind: 4,
    rect: { ...tree.nodeByOffset(menuOffset).rect },
    clip: { x: 0, y: 0, w: 115, h: 114 },
    set: 999,
    data: 7,
    cutIdx: 2,
    tick: 0,
    state: 0,
  });
  assert.equal(tree.setSprite('_sgMenuBut', 1.5, 7), false);
  assert.equal(tree.setSprite('_pnlTimer', 1, 2), false, 'non-sprite controls stay untouched');

  assert.equal(tree.setText('_pnlTimer', 'hello'), true);
  assert.equal(tree.nodeByName('_pnlTimer').text, 'hello');
  assert.equal(tree.setText('_pnlTimer', null), true);
  assert.equal(tree.nodeByName('_pnlTimer').text, null);
  assert.equal(tree.setText('missing', 'x'), false);

  assert.equal(tree.setTick('_sgMenuBut', 12), true);
  assert.equal(tree.nodeByOffset(menuOffset).tick, 12);
  assert.equal(tree.setTick('_sgMenuBut', -1), false);

  assert.equal(tree.setDrawPage('_sgMenuBut', 1), true);
  assert.equal(tree.nodeByOffset(menuOffset).drawPage, 1);
  assert.equal(tree.setDrawPage('_sgMenuBut', -1), false);

  tree.markClean();
  assert.equal(tree.dirty, false);
  assert.ok(allNodes(tree).every((node) => node.dirty === false));
});

test('FormTree: requiredSpriteSets is sorted, unique, visible-only and includes group slots', () => {
  const tree = treeFor(2);
  assert.deepEqual(tree.requiredSpriteSets(), [4, 18, 19, 20]);
  for (const [index, value] of tree.requiredSpriteSets().entries()) {
    if (index > 0) assert.ok(value > tree.requiredSpriteSets()[index - 1]);
  }
  assert.equal(tree.setVisible('_sgTalkBack', false), true);
  assert.ok(!tree.requiredSpriteSets().includes(4), 'hidden Sprite leaves the prefetch set');
  const hidden = tree.nodeByName('_sgTalkBack');
  assert.equal(tree.setVisible(hidden.name, true), true);
  assert.ok(tree.requiredSpriteSets().includes(4));
});

test('FormTree: hitTest honours modal/hidden/swallow/touchable gates and reverse z', () => {
  const leaf = (offset, extra = {}) => ({
    offset,
    kind: 3,
    kindName: 'Sprite',
    idWord: ROP6_ID_SELF_HIT,
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    runtimeX: 0,
    runtimeY: 0,
    runtimeW: 100,
    runtimeH: 100,
    children: [],
    tail: { spriteSetId: 1, spriteIndex: 0 },
    ...extra,
  });
  const form = (children, headerIdWord = 0) => ({
    formId: 90,
    header: { idWord: headerIdWord, x: 0, y: 0, w: 1280, h: 768 },
    children,
    regOrder: children,
  });
  const make = (children, headerIdWord = 0) => createRop6FormTree(form(children, headerIdWord), { surface: SURFACE });

  const touchable = make([leaf(10)]);
  const hit = touchable.hitTest(50, 50);
  assert.ok(hit);
  assert.equal((hit.idWord & ROP6_ID_TOUCHABLE_MASK), ROP6_ID_SELF_HIT);
  assert.equal(touchable.hitTest(500, 500), null);

  assert.equal(make([leaf(10, { idWord: ROP6_ID_HIDDEN | ROP6_ID_SELF_HIT })]).hitTest(50, 50), null);
  assert.equal(make([leaf(10, { idWord: ROP6_ID_SWALLOW | ROP6_ID_SELF_HIT })]).hitTest(50, 50), null);
  assert.equal(make([leaf(10)], ROP6_ID_MODAL_MASK).hitTest(50, 50), null);
  assert.equal(make([leaf(10, { idWord: 0 })]).hitTest(50, 50), null, 'plain leaves are not touchable');

  const reverse = make([
    leaf(10, { x: 0, y: 0, w: 100, h: 100 }),
    leaf(20, { x: 0, y: 0, w: 100, h: 100 }),
  ]);
  assert.equal(reverse.hitTest(50, 50).offset, 20, 'last constructed child is on top');
});

test('FormTree: drawPage bit22 tests only the selected page child', () => {
  const child = (offset, x) => ({
    offset,
    kind: 3,
    kindName: 'Sprite',
    idWord: ROP6_ID_SELF_HIT,
    x,
    y: 0,
    w: 50,
    h: 50,
    runtimeX: x,
    runtimeY: 0,
    runtimeW: 50,
    runtimeH: 50,
    children: [],
    tail: { spriteSetId: 1, spriteIndex: 0 },
  });
  const panel = {
    offset: 500,
    kind: 9,
    kindName: 'Panel',
    idWord: ROP6_ID_DRAWPAGE,
    x: 0,
    y: 0,
    w: 300,
    h: 300,
    runtimeX: 0,
    runtimeY: 0,
    runtimeW: 300,
    runtimeH: 300,
    tail: { count: 2 },
    children: [child(10, 0), child(20, 100)],
  };
  const tree = createRop6FormTree({
    formId: 91,
    header: { idWord: 0, x: 0, y: 0, w: 1280, h: 768 },
    children: [panel],
    regOrder: [panel],
  }, { surface: SURFACE });

  assert.equal(tree.hitTest(10, 10).offset, 10);
  assert.equal(tree.hitTest(110, 10), null, 'unselected page is not tested');
  assert.equal(tree.setDrawPage(500, 1), true);
  assert.equal(tree.hitTest(10, 10), null);
  assert.equal(tree.hitTest(110, 10).offset, 20);
  assert.equal(tree.hitTest(10, 10, { drawPageOf: () => 0 }).offset, 10, 'opts.drawPageOf wins');
  assert.equal(tree.setDrawPage(500, -1), false);
});

test('FormTree: real form 1 hit walks up to the touchable twin', () => {
  const tree = treeFor(1);
  const menu = tree.nodeByName('_sgMenuBut');
  const hit = tree.hitTest(menu.rect.x + 10, menu.rect.y + 10);
  assert.ok(hit);
  assert.equal(hit.name, '_pnlTMenuBut');
  assert.equal((hit.idWord & ROP6_ID_TOUCHABLE_MASK), ROP6_ID_SELF_HIT);
});

test('TreePainter: retains one tree per form and invalidates cleanly', () => {
  const painter = createRop6TreePainter();
  const form = formOf(1);
  const t1 = painter.ensureTree(form, { formBytes: bytesOf(1), infoBytes: INFO });
  const t2 = painter.ensureTree(form, { formBytes: bytesOf(1), infoBytes: INFO });
  assert.equal(t1, t2);
  const t3 = painter.ensureTree(formOf(2), { formBytes: bytesOf(2), infoBytes: INFO });
  assert.notEqual(t1, t3);

  const changedBytes = Uint8Array.from(bytesOf(1));
  const t4 = painter.ensureTree(form, { formBytes: changedBytes, infoBytes: INFO });
  assert.notEqual(t1, t4, 'identity change rebuilds the tree');
  assert.notEqual(changedBytes, bytesOf(1));

  assert.deepEqual(
    painter.collectSpriteOps(form, { formBytes: bytesOf(1), infoBytes: INFO }),
    treeFor(1).collectVisibleSprites(),
  );
  assert.equal(painter.invalidate(form), true);
  assert.equal(painter.invalidate(form), false);
  assert.notEqual(painter.ensureTree(form, { formBytes: bytesOf(1), infoBytes: INFO }), t4);
  assert.equal(painter.ensureTree(null), null);
});

test('TreePainter: prefetch coalesces shared keys across forms through AsyncFormPrefetchGate', async () => {
  const loads = [];
  const gate = createAsyncFormPrefetchGate({ load: async (key) => { loads.push(String(key)); } });
  const painter = createRop6TreePainter({ prefetchGate: gate });
  const f2 = formOf(2);
  const f4 = formOf(4);
  const r2 = await painter.prefetchForm(f2, { formBytes: bytesOf(2), infoBytes: INFO });
  const r4 = await painter.prefetchForm(f4, { formBytes: bytesOf(4), infoBytes: INFO });
  assert.equal(r2.formKey, '2');
  assert.equal(r4.formKey, '4');
  assert.equal(r2.ready, true);
  assert.equal(r4.ready, true);
  assert.deepEqual([...new Set(loads)].sort(), ['18', '19', '20', '242', '4']);
  assert.equal(loads.filter((key) => key === '4').length, 1, 'shared set 4 loads once');
  assert.ok(gate.snapshot().readyKeys.includes('4'));

  const noGate = createRop6TreePainter();
  const fallback = await noGate.prefetchForm(f2, { formBytes: bytesOf(2), infoBytes: INFO });
  assert.deepEqual(fallback, { formKey: '2', ready: true, loaded: [], failed: [] });
});

/** A one-part parsed sprite set that exercises planRoP6Frame. */
function fakeSet() {
  return {
    header: { imageSetNo: 2 },
    spriteDatas: [null, { cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }],
    frames: [{ parts: [{ image: 0, dx: 3, dy: 4, flip: 0, link: 0 }] }],
    links: [],
  };
}

function paintCtx() {
  return {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {}, restore() {}, drawImage() {}, translate() {}, scale() {}, rotate() {},
  };
}

test('container clip threads ancestor intersections to sprite and group ops', () => {
  const shipped = treeFor(13).collectVisibleSprites().find((op) => op.set === 26 && op.data === 25);
  assert.ok(shipped);
  assert.deepEqual(shipped.rect, { x: 417, y: 207, w: 307, h: 307 });
  assert.deepEqual(shipped.clip, { x: 417, y: 207, w: 435, h: 421 });

  const control = (offset, kind, kindName, idWord, x, y, w, h, children, tail) => ({
    offset, kind, kindName, idWord, x, y, w, h,
    runtimeX: x, runtimeY: y, runtimeW: w, runtimeH: h, children, tail,
  });
  const sprite = (offset, x, y, w, h) => control(
    offset, 3, 'Sprite', 0, x, y, w, h, [], { spriteSetId: 2, spriteIndex: 0 },
  );
  const group = (offset, x, y, w, h) => control(
    offset, 4, 'SpriteGroup', 0, x, y, w, h, [], { slots: [{ set: 2, data: 1 }] },
  );
  const makeTree = (children) => createRop6FormTree({
    formId: 93,
    header: { idWord: 0, x: 0, y: 0, w: 1280, h: 768 },
    children,
    regOrder: children,
  }, { surface: SURFACE });
  const opAt = (tree, offset) => tree.collectVisibleSprites().find((op) => op.offset === offset);

  const nestedInner = control(200, 10, 'SplitContainer', 0, 50, 50, 200, 200, [
    sprite(310, 100, 100, 200, 200),
    group(320, 120, 120, 50, 50),
  ], {});
  const nestedOuter = control(100, 9, 'Panel', 0, 0, 0, 200, 200, [nestedInner], {});
  const nestedTree = makeTree([nestedOuter]);
  const nestedSprite = opAt(nestedTree, 310);
  assert.ok(nestedSprite);
  assert.deepEqual(nestedSprite.rect, { x: 150, y: 150, w: 200, h: 200 });
  assert.deepEqual(nestedSprite.clip, { x: 50, y: 50, w: 150, h: 150 });
  const nestedGroup = opAt(nestedTree, 320);
  assert.ok(nestedGroup);
  assert.deepEqual(nestedGroup.clip, { x: 50, y: 50, w: 150, h: 150 });
  nestedSprite.clip.x = -1;
  assert.equal(nestedGroup.clip.x, 50, 'emitted clips are independent copies');
  assert.deepEqual(opAt(nestedTree, 310).clip, { x: 50, y: 50, w: 150, h: 150 });

  const zeroInner = control(220, 18, 'SplitCell', 0, 150, 0, 100, 100, [sprite(330, 0, 0, 10, 10)], {});
  const zeroOuter = control(120, 9, 'Panel', 0, 0, 0, 100, 100, [zeroInner], {});
  const zeroTree = makeTree([zeroOuter]);
  const zeroOp = opAt(zeroTree, 330);
  assert.ok(zeroOp);
  assert.deepEqual(zeroOp.clip, { x: 150, y: 0, w: 0, h: 100 });

  let draws = 0;
  const zeroCtx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    drawImage() { draws += 1; },
  };
  const zeroHost = {
    ensureSprite: (setNo) => (setNo === 2 ? { st: 'ready', parsed: fakeSet() } : { st: 'loading' }),
    ensureImage: () => ({ st: 'ready', im: { w: 8, h: 8, rgba: new Uint8Array(256) } }),
  };
  assert.equal(paintRop6FormTree(zeroCtx, zeroTree, zeroHost), 0, 'zero area clip skips painting');
  assert.equal(draws, 0);

  const drawPanel = control(400, 15, 'DrawPanel', ROP6_ID_DRAWPAGE, 10, 10, 100, 100, [
    sprite(410, 80, 80, 60, 60),
    sprite(420, 90, 90, 60, 60),
  ], {});
  const drawTree = makeTree([drawPanel]);
  assert.deepEqual(drawTree.collectVisibleSprites().map((op) => op.offset), [410]);
  assert.deepEqual(opAt(drawTree, 410).clip, { x: 10, y: 10, w: 100, h: 100 });
  assert.equal(drawTree.setDrawPage(400, 1), true);
  assert.deepEqual(drawTree.collectVisibleSprites().map((op) => op.offset), [420]);
  assert.deepEqual(opAt(drawTree, 420).clip, { x: 10, y: 10, w: 100, h: 100 });
});

test('TreePainter: paintRop6FormTree blits through the planner and marks the tree clean', () => {
  const tree = treeFor(1);
  const set = fakeSet();
  const host = {
    ensureSprite: (setNo) => (setNo === 2 ? { st: 'ready', parsed: set } : { st: 'loading' }),
    ensureImage: () => ({ st: 'ready', im: { w: 8, h: 8, rgba: new Uint8Array(256) } }),
  };
  tree.setTick('_sgMenuBut', 0);
  const painted = paintRop6FormTree(paintCtx(), tree, host);
  assert.equal(painted, 1, 'one visible op, one part');
  assert.equal(tree.dirty, false);

  const store = {
    sets: new Map([[2, set]]),
    dims: () => ({ w: 8, h: 8 }),
    image: () => ({ w: 8, h: 8, rgba: new Uint8Array(256) }),
  };
  const stored = paintRop6FormTree(paintCtx(), tree, null, store);
  assert.equal(stored, 1, 'the {sets,dims,image} store path paints too');
  assert.equal(paintRop6FormTree(paintCtx(), null, host), 0);
});

test('cached form art clips match retained tree ops on all shipped forms', () => {
  const inherited = { x: 10, y: 10, w: 100, h: 100 };
  assert.deepEqual(rop6FormDrawClip(9, { x: 0, y: 0, w: 50, h: 60 }, inherited), { x: 10, y: 10, w: 40, h: 50 });
  const spriteClip = rop6FormDrawClip(3, { x: 0, y: 0, w: 5, h: 5 }, inherited);
  assert.deepEqual(spriteClip, inherited);
  assert.notEqual(spriteClip, inherited);
  assert.deepEqual(rop6FormDrawClip(4, { x: 0, y: 0, w: 5, h: 5 }, inherited), inherited);
  assert.deepEqual(rop6FormDrawClip(0, { x: 0, y: 0, w: 50, h: 60 }, inherited), { x: 10, y: 10, w: 40, h: 50 });

  let totalOps = 0;
  for (const [index, form] of FORMS.entries()) {
    const formId = index + 1;
    const art = rop6CachedFormArt({ st: 'ready', form, bytes: bytesOf(formId) }, INFO);
    assert.ok(art, `form ${formId} has cached art`);
    assert.ok(art.tree, `form ${formId} has a retained tree`);
    for (const node of allNodes(art.tree)) {
      assert.ok(art.clipByOff.has(node.offset), `form ${formId} offset ${node.offset} has a cached clip`);
    }
    const ops = art.tree.collectVisibleSprites();
    totalOps += ops.length;
    for (const op of ops) {
      assert.deepEqual(art.clipByOff.get(op.offset), op.clip, `form ${formId} offset ${op.offset} clipByOff matches op clip`);
      const named = op.name ? art.byName.get(op.name) : null;
      if (named && named.offset === op.offset) {
        assert.deepEqual(named.clipRect, op.clip, `form ${formId} offset ${op.offset} clipRect matches op clip`);
      }
    }
  }
  assert.ok(totalOps > 0, 'shipped forms emit visible sprite ops');

  const art13 = rop6CachedFormArt({ st: 'ready', form: formOf(13), bytes: bytesOf(13) }, INFO);
  assert.deepEqual(art13.clipByOff.get(216), { x: 417, y: 207, w: 435, h: 421 });
});

test('ui-art-host: rop6CachedFormArt reuses the retained tree and normalized slots', () => {
  const form = formOf(1);
  const formRec = { st: 'ready', form, bytes: bytesOf(1) };
  const a = rop6CachedFormArt(formRec, INFO);
  const b = rop6CachedFormArt(formRec, INFO);
  assert.equal(a, b, 'one entry per parsed form + info identity');
  assert.ok(a.tree);
  assert.equal(a.tree, b.tree);
  assert.deepEqual(a.adj.get(124), { x: 0, y: 0, w: 119, h: 118 });
  const menu = a.byName.get('_sgMenuBut');
  assert.deepEqual(
    { offset: menu.offset, name: menu.name, kind: menu.kind, idWord: menu.idWord, regIndex: menu.regIndex },
    { offset: 124, name: '_sgMenuBut', kind: 4, idWord: a.tree.nodeByOffset(124).idWord, regIndex: 1 },
  );
  const slots = a.slotsByName.get('_sgMenuBut');
  assert.equal(slots.length, 5);
  assert.deepEqual(slots[0], { set: 2, data: 1 });
  assert.deepEqual(slots[4], { set: 0xffff, data: 0xffff }, 'missing tail slots normalize for blitSteady');
  assert.equal(a.slotsByOff.get(124), slots);
  assert.equal(rop6CachedFormArt({ st: 'loading' }, INFO), null);
});

test('ui-art-host: rop6PrefetchFormArt delegates through the retained painter', async () => {
  const loads = [];
  const gate = createAsyncFormPrefetchGate({ load: async (key) => { loads.push(String(key)); } });
  const f2 = { st: 'ready', form: formOf(2), bytes: bytesOf(2) };
  const f4 = { st: 'ready', form: formOf(4), bytes: bytesOf(4) };
  const r2 = await rop6PrefetchFormArt(f2, INFO, gate);
  const r4 = await rop6PrefetchFormArt(f4, INFO, gate);
  assert.equal(r2.formKey, '2');
  assert.equal(r4.formKey, '4');
  assert.deepEqual([...new Set(loads)].sort(), ['18', '19', '20', '242', '4']);
  assert.equal(loads.filter((key) => key === '4').length, 1);
  const skipped = await rop6PrefetchFormArt({ st: 'loading' }, INFO, gate);
  assert.deepEqual([skipped.ready, skipped.loaded, skipped.failed], [false, [], []]);
});

test('render/text.js: pack-6 wrap continues on an exact fit (breakOnExactFit false)', () => {
  const bytes = new Uint8Array([0x41, 0x42, 0x43, 0x44]);
  const measure5 = (_bytes, _start, len) => len * 5;
  assert.deepEqual(wrapRoP6Bytes(bytes, 0, 4, 7, 10, measure5), { bytes: 4, lines: 3 });
  assert.deepEqual(wrapRoP6Bytes(bytes, 0, 2, 10, 10, measure5), { bytes: 2, lines: 0 }, 'exact final fit does not break');
  assert.deepEqual(wrapRoP6Bytes(bytes, 0, 4, 7, 1, measure5), { bytes: 2, lines: 1 }, 'maxLines caps consumption');
  const threeByte = new Uint8Array([0xe1, 0x00, 0x00, 0x41]);
  assert.equal(utf8RoP6Step(threeByte, 0), 3);
  assert.equal(utf8RoP6Step(threeByte, 3), 1);
  assert.deepEqual(advanceRoP6({ x: 10, maxX: 20 }, 8, 1), { x: 20, wrapped: false });
  assert.deepEqual(advanceRoP6({ x: 10, maxX: 20 }, 9, 1), { x: 0, wrapped: true });
  assert.equal(lineHeightRoP6(20, 4, 0), 0);
  assert.equal(lineHeightRoP6(20, 4, 3), 68);
});
