// @ts-check
/**
 * RoP5 UI audit snapshot — focused contracts for `snapshotRoP5Ui` /
 * `pickRoP5Ui`: live `visibleForms()` geometry and flags, router targets
 * kept out of live nodes, effective extra/collection form ids, conservative
 * geometry issues, whitelisted dataset runtime fields, detached JSON, and
 * clipped topmost picking.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { snapshotRoP5Ui, pickRoP5Ui } from '../../../src/packs/rop5/host/ui-audit.js';
import {
  ROP5_CONTROL_KINDS,
  ROP5_ID_HIDDEN,
  ROP5_ID_REGISTER,
  ROP5_ID_SELF_HIT,
  ROP5_ID_SINGLE_CHILD,
} from '../../../src/packs/rop5/ui/forms.js';
import { createCflUiForm, createCflUiManager } from '../../../src/packs/rop5/ui/cfl-ui/index.js';

const SURFACE = Object.freeze({ width: 960, height: 640 });

function parsedControl(kind, o = {}) {
  return {
    offset: o.offset ?? 0,
    kind,
    kindName: ROP5_CONTROL_KINDS[kind],
    idWord: o.idWord ?? (ROP5_ID_SELF_HIT | ROP5_ID_REGISTER),
    id16: 0,
    x: o.x ?? 0,
    y: o.y ?? 0,
    w: o.w ?? 100,
    h: o.h ?? 100,
    depth: 0,
    children: o.children ?? [],
    tail: o.tail ?? {},
  };
}

function parsedFormOf(children, formId = 43) {
  const regOrder = [];
  const visit = (c) => {
    if ((c.idWord & ROP5_ID_REGISTER) !== 0) regOrder.push(c);
    for (const child of c.children) visit(child);
  };
  for (const child of children) visit(child);
  return {
    formIndex: formId - 1,
    formId,
    header: {
      idWord: 0, id16: 0, x: 0, y: 0, w: 960, h: 640, count: children.length, formMode: 0,
    },
    children,
    regOrder,
  };
}

function panelOf(children, o = {}) {
  return parsedControl(8, {
    ...o,
    children,
    tail: { anchorMode: 0, marginX: 0, marginY: 0, count: children.length, ...(o.tail ?? {}) },
  });
}

/** Plain duck-typed control (no flag methods) for audit-only fixtures. */
function plainCtrl(o) {
  return {
    kind: o.kind ?? 4,
    kindName: o.kindName ?? ROP5_CONTROL_KINDS[o.kind ?? 4],
    idWord: o.idWord ?? (ROP5_ID_SELF_HIT | ROP5_ID_REGISTER),
    regIndex: o.regIndex ?? null,
    rect: o.rect,
    clip: o.clip ?? null,
    children: o.children ?? [],
    activeChildIndex: o.activeChildIndex ?? 0,
    ...(o.extra ?? {}),
  };
}

function plainForm(formId, roots, extra = {}) {
  return { formId, idWord: 0, surface: SURFACE, roots, ...extra };
}

function byKey(snapshot) {
  return new Map(snapshot.nodes.map((n) => [n.key, n]));
}

test('empty state: versioned detached snapshot with default surface', () => {
  for (const state of [null, undefined, {}, { cflUi: { visibleForms: () => [] } }]) {
    const snap = snapshotRoP5Ui(state);
    assert.equal(snap.version, 1);
    assert.deepEqual(snap.surface, { width: 960, height: 640 });
    assert.equal(snap.screen, '');
    assert.deepEqual(snap.stack, []);
    assert.deepEqual(snap.nodes, []);
    assert.deepEqual(snap.targets, []);
    assert.deepEqual(snap.issues, []);
    assert.deepEqual(snap.inputs, []);
    assert.equal('draws' in snap, false);
    assert.equal(typeof snap.runtime, 'object');
    assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
  }
});

test('surface precedence: designSurface beats cflUi.surface beats default', () => {
  const fake = (extra) => ({
    cflUi: { surface: { width: 111, height: 222 }, visibleForms: () => [] },
    ...extra,
  });
  assert.deepEqual(
    snapshotRoP5Ui(fake({ designSurface: { width: 800, height: 600 } })).surface,
    { width: 800, height: 600 },
  );
  assert.equal(snapshotRoP5Ui(fake({ designSurface: { width: 800, height: 600 } })).runtime.surfaceSource, 'designSurface');
  assert.deepEqual(snapshotRoP5Ui(fake({})).surface, { width: 111, height: 222 });
  assert.equal(snapshotRoP5Ui(fake({})).runtime.surfaceSource, 'cflUi.surface');
});

test('live forms: effective visibility, single-child page, identity and asset ids', () => {
  const button = parsedControl(4, { x: 5, y: 6, w: 120, h: 40 });
  const hiddenImg = parsedControl(0, {
    x: 5, y: 60, w: 80, h: 30,
    idWord: ROP5_ID_SELF_HIT | ROP5_ID_REGISTER | ROP5_ID_HIDDEN,
    tail: { imageSetId: 9, imageIndex: 3 },
  });
  const sprite = parsedControl(3, {
    x: 200, y: 6, w: 60, h: 60,
    tail: { spriteSetId: 111, spriteIndex: 2, spriteAutoStart: false },
  });
  const pageA = parsedControl(4, { x: 0, y: 0, w: 90, h: 30 });
  const pageB = parsedControl(4, { x: 100, y: 0, w: 90, h: 30 });
  const pager = panelOf([pageA, pageB], {
    x: 5, y: 120, w: 220, h: 40,
    idWord: ROP5_ID_REGISTER | ROP5_ID_SINGLE_CHILD,
  });
  const panel = panelOf([button, hiddenImg, sprite, pager], { x: 10, y: 20, w: 400, h: 300 });
  const form = createCflUiForm(parsedFormOf([panel], 43), { surface: SURFACE });
  const manager = createCflUiManager({ surface: SURFACE });
  manager.showForm(form);

  // Prove the audit never ticks or probes: these throw if ever called.
  form.processTick = () => { throw new Error('processTick must not be called'); };
  form.hitTest = () => { throw new Error('hitTest must not be called'); };
  form.roots[0].processTick = () => { throw new Error('ctrl processTick must not be called'); };
  // Raw control text must never leak into the snapshot.
  form.roots[0].children[2].text = 'SECRET_TEXT_XYZ';

  const router = {
    stackOf: () => [{ formId: 43, screen: 'route' }],
    rowsOf: () => [],
  };
  const snap = snapshotRoP5Ui({ cflUi: manager, router, designSurface: SURFACE });

  assert.equal(snap.screen, 'route');
  assert.deepEqual(snap.stack, [{ formId: 43, screen: 'route' }]);
  assert.equal(snap.runtime.liveForms, 1);
  assert.equal(snap.runtime.hasCflUi, true);
  assert.equal(snap.runtime.hasRouter, true);
  assert.deepEqual(snap.targets, []); // rowsOf answered empty: no synthetic targets

  const nodes = snap.nodes;
  const btnNode = nodes.find((n) => n.name === 'Button' && n.rect.x === 15 && n.rect.y === 26);
  assert.ok(btnNode, 'button node with absolute anchored rect');
  assert.equal(btnNode.source, 'live');
  assert.equal(btnNode.formId, 43);
  assert.equal(typeof btnNode.regIndex, 'number');
  assert.equal(btnNode.visible, true);
  assert.equal(btnNode.touchable, true);
  assert.equal(btnNode.clip, null);
  assert.deepEqual(btnNode.effectiveClip, { x: 0, y: 0, w: 960, h: 640 });
  assert.equal(btnNode.screen, 'route');
  assert.equal(typeof btnNode.z, 'number');

  const imgNode = nodes.find((n) => n.kind === 0);
  assert.equal(imgNode.hidden, true);
  assert.equal(imgNode.visible, false);
  assert.equal(imgNode.imageSetId, 9);
  assert.equal(imgNode.imageIndex, 3);

  const spriteNode = nodes.find((n) => n.kind === 3);
  assert.equal(spriteNode.spriteSetId, 111);
  assert.equal(spriteNode.spriteIndex, 2);

  const pagerNode = nodes.find((n) => n.singleChild === true);
  assert.equal(pagerNode.activeChildIndex, 0);

  const pageNodes = nodes.filter((n) => n.depth === 2);
  assert.equal(pageNodes.length, 2);
  assert.equal(pageNodes[0].activeChild, true);
  assert.equal(pageNodes[0].visible, true);
  assert.equal(pageNodes[1].activeChild, false);
  assert.equal(pageNodes[1].visible, false);

  // No raw text anywhere; z increases in draw order.
  assert.equal(JSON.stringify(snap).includes('SECRET_TEXT_XYZ'), false);
  assert.equal('text' in btnNode, false);
  for (let i = 1; i < nodes.length; i += 1) assert.ok(nodes[i].z > nodes[i - 1].z);

  // Detached: mutating the source afterwards cannot change the snapshot.
  form.roots[0].rect.x = 999;
  assert.equal(snap.nodes.find((n) => n.key === btnNode.key).rect.x, 15);
});

test('clip inheritance: node clip is the explicit chain; pick respects it', () => {
  const child = plainCtrl({
    kind: 4, regIndex: 1, rect: { x: 100, y: 60, w: 80, h: 80 },
  });
  const parent = plainCtrl({
    kind: 8, idWord: ROP5_ID_REGISTER, regIndex: 0,
    rect: { x: 0, y: 0, w: 300, h: 200 }, clip: { x: 0, y: 0, w: 120, h: 80 },
    children: [child],
  });
  const snap = snapshotRoP5Ui({
    designSurface: SURFACE,
    cflUi: { visibleForms: () => [plainForm(9, [parent])] },
  });
  const childNode = snap.nodes.find((n) => n.regIndex === 1);
  assert.deepEqual(childNode.clip, { x: 0, y: 0, w: 120, h: 80 });
  assert.deepEqual(childNode.effectiveClip, { x: 0, y: 0, w: 120, h: 80 });
  assert.equal(childNode.touchable, true);

  // Inside the rect but past the clip edge: not pickable.
  assert.equal(pickRoP5Ui(snap, 150, 70), null);
  const picked = pickRoP5Ui(snap, 110, 70);
  assert.equal(picked.key, childNode.key);
});

test('pick: topmost visible touchable wins; misses and bad coords return null', () => {
  const btnA = plainCtrl({ regIndex: 0, rect: { x: 0, y: 0, w: 100, h: 100 } });
  const btnB = plainCtrl({ regIndex: 1, rect: { x: 50, y: 50, w: 100, h: 100 } });
  const overlayImg = plainCtrl({
    kind: 0, regIndex: 2, idWord: ROP5_ID_REGISTER, rect: { x: 0, y: 0, w: 200, h: 200 },
  });
  const hiddenBtn = plainCtrl({
    regIndex: 3, idWord: ROP5_ID_SELF_HIT | ROP5_ID_REGISTER | ROP5_ID_HIDDEN,
    rect: { x: 0, y: 0, w: 200, h: 200 },
  });
  const snap = snapshotRoP5Ui({
    designSurface: SURFACE,
    cflUi: { visibleForms: () => [plainForm(4, [btnA, btnB, overlayImg, hiddenBtn])] },
  });
  assert.equal(pickRoP5Ui(snap, 75, 75).regIndex, 1);
  assert.equal(pickRoP5Ui(snap, 10, 10).regIndex, 0);
  assert.equal(pickRoP5Ui(snap, 500, 500), null);
  assert.equal(pickRoP5Ui(snap, Number.NaN, 10), null);
  assert.equal(pickRoP5Ui(null, 10, 10), null);
  assert.equal(pickRoP5Ui({}, 10, 10), null);

  // Picked node is a detached copy.
  const picked = pickRoP5Ui(snap, 75, 75);
  picked.rect.x = -999;
  assert.equal(snap.nodes.find((n) => n.regIndex === 1).rect.x, 50);
});

test('issues: conservative geometry diagnostics only', () => {
  const zeroBtn = plainCtrl({ regIndex: 0, rect: { x: 10, y: 10, w: 0, h: 40 } });
  const zeroImg = plainCtrl({
    kind: 0, regIndex: 1, idWord: ROP5_ID_REGISTER, rect: { x: 10, y: 60, w: 0, h: 40 },
  });
  const partialBtn = plainCtrl({ regIndex: 2, rect: { x: 950, y: 10, w: 40, h: 40 } });
  const offBtn = plainCtrl({ regIndex: 3, rect: { x: 1000, y: 10, w: 40, h: 40 } });
  const dupA = plainCtrl({ regIndex: 7, rect: { x: 300, y: 10, w: 40, h: 40 } });
  const dupB = plainCtrl({ regIndex: 7, rect: { x: 350, y: 10, w: 40, h: 40 } });
  const snap = snapshotRoP5Ui({
    designSurface: SURFACE,
    cflUi: { visibleForms: () => [plainForm(9, [zeroBtn, zeroImg, partialBtn, offBtn, dupA, dupB])] },
  });
  const codesFor = (reg) => snap.issues.filter((i) => i.regIndex === reg).map((i) => i.code);
  assert.deepEqual(codesFor(0), ['zero-size']);
  assert.deepEqual(codesFor(1), []); // non-touchable spacer: conservative silence
  assert.deepEqual(codesFor(2), ['partially-off-surface']);
  assert.deepEqual(codesFor(3), ['off-surface']);
  assert.ok(codesFor(7).includes('duplicate-reg'));
  assert.equal(new Set(snap.nodes.map((n) => n.key)).size, snap.nodes.length);
});

test('router targets: rowsOf rows stay out of nodes, live regs deduped', () => {
  const liveBtn = plainCtrl({ regIndex: 2, rect: { x: 0, y: 0, w: 100, h: 50 } });
  const form = plainForm(43, [liveBtn]);
  const router = {
    stackOf: () => [
      { formId: 43, screen: 'route' },
      { formId: 8, screen: 'popup' },
    ],
    rowsOf: (screen) => {
      if (screen === 'route') return Object.freeze([
        Object.freeze({ reg: 2, panel: 'OptionBtn', rect: { x: 0, y: 0, w: 100, h: 50 } }),
        Object.freeze({ reg: 3, panel: 'CollBut', rect: { x: 120, y: 0, w: 100, h: 50 } }),
        Object.freeze({ reg: 4, panel: 'DeadBtn', kind: 'route-node', clickable: false, rect: { x: 240, y: 0, w: 100, h: 50 } }),
      ]);
      if (screen === 'popup') return Object.freeze([
        Object.freeze({ reg: 0, panel: 'AllTouch', rect: { x: 0, y: 0, w: 960, h: 640 } }),
      ]);
      return null;
    },
  };
  const snap = snapshotRoP5Ui({
    designSurface: SURFACE,
    cflUi: { visibleForms: () => [form] },
    router,
  });
  assert.equal(snap.screen, 'popup');
  // Authored inventory is live-only: no synthetic router rows in nodes.
  assert.equal(snap.nodes.length, 1);
  assert.equal(snap.nodes[0].source, 'live');
  assert.equal(snap.nodes[0].regIndex, 2);
  assert.ok(snap.nodes.every((n) => n.source === 'live' && n.kind >= 0));

  // Uncovered router rows land in targets; the live-covered reg 2 is deduped.
  assert.deepEqual(snap.targets.map((t) => t.name), ['CollBut', 'DeadBtn', 'AllTouch']);
  const coll = snap.targets.find((t) => t.name === 'CollBut');
  assert.equal(coll.source, 'router-rows');
  assert.equal(coll.kind, -1); // unobserved kind is not guessed (targets only)
  assert.equal(coll.touchable, true);
  assert.equal(coll.visible, true);
  assert.equal(coll.screen, 'route');
  assert.deepEqual(coll.rect, { x: 120, y: 0, w: 100, h: 50 });

  const dead = snap.targets.find((t) => t.name === 'DeadBtn');
  assert.equal(dead.touchable, false);

  const allTouch = snap.targets.find((t) => t.name === 'AllTouch');
  assert.equal(allTouch.source, 'router-rows');
  assert.ok(allTouch.z > coll.z);
  // Router rows never pollute node tallies or geometry issues.
  assert.equal(snap.nodes.some((n) => n.name === 'CollBut'), false);
  assert.equal(snap.issues.some((i) => i.key.includes('/router:')), false);
});

test('router targets pick: hitRect geometry for visible touchable targets only', () => {
  const router = {
    stackOf: () => [{ formId: 8, screen: 'popup' }],
    rowsOf: (screen) => (screen === 'popup' ? [
      { reg: 1, panel: 'LeftButton', rect: { x: 10, y: 10, w: 20, h: 20 }, hitRect: { x: 0, y: 0, w: 80, h: 80 } },
      { reg: 2, panel: 'HiddenButton', visible: false, rect: { x: 100, y: 10, w: 50, h: 50 } },
      { reg: 3, panel: 'DeadButton', clickable: false, rect: { x: 200, y: 10, w: 50, h: 50 } },
      { reg: 4, panel: 'BrokenButton', rect: { x: 300, y: 10, w: 0, h: 50 } },
    ] : null),
  };
  const snap = snapshotRoP5Ui({ designSurface: SURFACE, router });
  assert.equal(snap.nodes.length, 0);
  assert.equal(snap.targets.length, 4);
  assert.deepEqual(snap.stack, [{ formId: 8, screen: 'popup' }]);
  const left = snap.targets[0];
  assert.deepEqual(left.hitRect, { x: 0, y: 0, w: 80, h: 80 });
  assert.deepEqual(left.rect, { x: 10, y: 10, w: 20, h: 20 });

  // Inside hitRect but outside the visual rect still picks the target.
  const picked = pickRoP5Ui(snap, 70, 70);
  assert.equal(picked.name, 'LeftButton');
  assert.equal(picked.source, 'router-rows');
  // Invisible, non-touchable, and zero-size targets never pick.
  assert.equal(pickRoP5Ui(snap, 120, 30), null);
  assert.equal(pickRoP5Ui(snap, 220, 30), null);
  assert.equal(pickRoP5Ui(snap, 300, 30), null);
  // Picked target is a detached copy.
  picked.rect.x = -999;
  assert.equal(snap.targets[0].rect.x, 10);
});

test('title lane: empty router stack filled from live 53/54 forms via rop5State', () => {
  for (const formId of [53, 54]) {
    const btn = plainCtrl({ regIndex: 0, rect: { x: 0, y: 0, w: 100, h: 40 } });
    const snap = snapshotRoP5Ui({
      designSurface: SURFACE,
      canvas: { dataset: { rop5State: 'title' } },
      cflUi: { visibleForms: () => [plainForm(formId, [btn])] },
      router: { stackOf: () => [], rowsOf: () => [] },
    });
    assert.equal(snap.screen, 'title');
    assert.deepEqual(snap.stack, [{ formId, screen: 'title' }]);
    assert.equal(snap.nodes.length, 1);
    assert.equal(snap.nodes[0].formId, formId);
    assert.equal(snap.nodes[0].screen, 'title');
    assert.deepEqual(snap.targets, []);
  }
});

test('effective form ids: extra resolves vmView page, collection its sub-form, detail stays 15', () => {
  const extraBtn = plainCtrl({ regIndex: 1, rect: { x: 0, y: 0, w: 50, h: 50 } });
  const extraSnap = snapshotRoP5Ui({
    designSurface: SURFACE,
    cflUi: { visibleForms: () => [plainForm(50, [extraBtn])] },
    router: {
      stackOf: () => [{ formId: 48, screen: 'extra' }],
      formStackOf: () => ({
        entries: [{ payload: { frame: { screen: 'extra', vmView: { formId: 50 } } } }],
      }),
      rowsOf: (screen) => (screen === 'extra'
        ? [{ reg: 1, panel: 'ExtraBtn', rect: { x: 0, y: 0, w: 50, h: 50 } }]
        : null),
    },
  });
  assert.deepEqual(extraSnap.stack, [{ formId: 50, screen: 'extra' }]);
  assert.equal(extraSnap.screen, 'extra');
  assert.equal(extraSnap.nodes[0].screen, 'extra');
  assert.deepEqual(extraSnap.targets, []); // live reg 1 on actual form 50 dedupes the row

  const collBtn = plainCtrl({ regIndex: 0, rect: { x: 0, y: 0, w: 50, h: 50 } });
  const collRouter = {
    stackOf: () => [{ formId: 12, screen: 'collection' }],
    collectionViewOf: () => ({ formId: 56, tab: 'character' }),
    rowsOf: () => [],
  };
  const collSnap = snapshotRoP5Ui({
    designSurface: SURFACE,
    cflUi: { visibleForms: () => [plainForm(56, [collBtn])] },
    router: collRouter,
  });
  assert.deepEqual(collSnap.stack, [{ formId: 56, screen: 'collection' }]);
  assert.equal(collSnap.nodes[0].screen, 'collection');

  const detailSnap = snapshotRoP5Ui({
    designSurface: SURFACE,
    cflUi: { visibleForms: () => [plainForm(15, [plainCtrl({ regIndex: 0, rect: { x: 0, y: 0, w: 50, h: 50 } })])] },
    router: { ...collRouter, stackOf: () => [{ formId: 15, screen: 'collection' }] },
  });
  assert.deepEqual(detailSnap.stack, [{ formId: 15, screen: 'collection' }]); // detail 15 preserved
  assert.equal(detailSnap.nodes[0].screen, 'collection');
});

test('runtime + inputs: whitelisted dataset fields only, no play queries, no raw text', () => {
  let statusCalled = false;
  let phaseOfCalled = false;
  let worldOfCalled = false;
  const play = {
    phaseOf: () => { phaseOfCalled = true; return 'WRONG'; },
    worldOf: () => { worldOfCalled = true; return 'WRONG'; },
    status: () => { statusCalled = true; return 'SECRET_SAVE_TEXT'; },
  };
  const snap = snapshotRoP5Ui({
    designSurface: SURFACE,
    canvas: {
      dataset: {
        rop5State: 'play',
        rop5PlayPhase: 'scene',
        rop5PlayBlock: '42',
        rop5PlayWaits: 'staff,flashlight',
        rop5PatchMode: 'patched',
        rop5PlayFrames: '123',
        rop5PlayText: 'SECRET_PLAY_TEXT',
      },
    },
    play,
    disposed: false,
    inputs: [
      { x: 12, y: 34, type: 'press', text: 'SECRET_INPUT_TEXT', t: 99 },
      { x: 'bad', y: 1 },
      'junk',
    ],
  });
  assert.equal(statusCalled, false);
  assert.equal(phaseOfCalled, false);
  assert.equal(worldOfCalled, false);
  assert.equal(snap.runtime.phase, 'scene');
  assert.equal(snap.runtime.block, 42);
  assert.deepEqual(snap.runtime.waits, ['staff', 'flashlight']);
  assert.equal(snap.runtime.patchMode, 'patched');
  assert.equal(snap.runtime.frames, 123);
  assert.equal('world' in snap.runtime, false);
  assert.equal(snap.runtime.disposed, false);
  assert.deepEqual(snap.inputs, [{ x: 12, y: 34, type: 'press', t: 99 }]);
  const json = JSON.stringify(snap);
  assert.equal(json.includes('SECRET'), false);
});

test('draws: included only when an observed draws/history array exists', () => {
  const withDraws = snapshotRoP5Ui({
    designSurface: SURFACE,
    draws: [
      { kind: 'sprite', formId: 43, x: 1, y: 2, w: 30, h: 40, text: 'SECRET' },
      { nope: true },
    ],
  });
  assert.deepEqual(withDraws.draws, [{ x: 1, y: 2, w: 30, h: 40, kind: 'sprite', formId: 43 }]);
  assert.equal(JSON.stringify(withDraws).includes('SECRET'), false);
  const without = snapshotRoP5Ui({ designSurface: SURFACE });
  assert.equal('draws' in without, false);
});

test('snapshot keys are unique across duplicate live form instances', () => {
  const make = () => plainForm(5, [plainCtrl({ regIndex: 0, rect: { x: 0, y: 0, w: 10, h: 10 } })]);
  const snap = snapshotRoP5Ui({
    designSurface: SURFACE,
    cflUi: { visibleForms: () => [make(), make()] },
  });
  assert.equal(snap.nodes.length, 2);
  assert.equal(new Set(snap.nodes.map((n) => n.key)).size, 2);
  assert.ok(snap.nodes[1].z > snap.nodes[0].z);
  assert.equal(byKey(snap).size, 2);
});
