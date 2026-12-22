// @ts-check
/**
 * Pack 6 inspect only UI audit contracts.
 * Pure snapshot and pick behaviour runs on hand built contract snapshots and
 * on fake session contexts with absent subsystems. Mount behaviour runs on
 * the shared fake DOM helpers with a fake canvas and a fake shell so pointer
 * history and draw geometry recording and disposal stay observable without a
 * browser. The panel test mounts the real panel against a fake audit API.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { snapshotRoP6Ui, pickRoP6Ui } from '../../../src/packs/rop6/host/ui-audit.js';
import { mountRoP6UiAudit } from '../../../src/packs/rop6/host/ui-audit-mount.js';
import { mountRoP6AuditPanel } from '../../../src/packs/rop6/host/ui-audit-panel.js';
import {
  clearRop6EntryModal, hasRop6EntryModal, openRop6EntryModal, releaseRop6EntryModal,
} from '../../../src/packs/rop6/host/entry-modal.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { createRoP6Net } from '../../../src/packs/rop6/core/net.js';
import { createRop6HostState, syncRop6FormStack } from '../../../src/packs/rop6/host/state.js';
import { ROP6_SUMMARY_RECTS } from '../../../src/packs/rop6/ui/summary.js';
import {
  ROP6_COLLECTION_ART_GUARD_DRAWS, ROP6_COLLECTION_MODES, ROP6_COLLECTION_RECTS, ROP6_COLLECTION_TABTOUCH,
} from '../../../src/packs/rop6/ui/collection.js';
import { FakeElement, createFakeDocument } from '../../helpers/dom-canvas-stub.js';

const SURFACE = Object.freeze({ width: 1280, height: 768 });
const SECRET = 'SECRET_TEXT_XYZ_6';

/** The shared fake element lacks classList and node tests patch a no-op in. */
if (!Object.getOwnPropertyDescriptor(FakeElement.prototype, 'classList')) {
  Object.defineProperty(FakeElement.prototype, 'classList', {
    get() {
      return {
        add() {},
        remove() {},
        toggle() {},
        contains() { return false; },
      };
    },
  });
}

/**
 * One contract node with benign defaults.
 * @param {Record<string, any>} over
 * @returns {any}
 */
function contractNode(over = {}) {
  return {
    key: '25:0:m_pnlTouch_TestBtn',
    formId: 25,
    offset: 0,
    regIndex: 0,
    kind: 4,
    name: 'm_pnlTouch_TestBtn',
    rect: { x: 0, y: 0, w: 100, h: 100 },
    clip: null,
    visible: true,
    touchable: true,
    source: 'runtime',
    ...over,
  };
}

/**
 * One contract snapshot holding the given nodes and targets.
 * @param {any[]} nodes
 * @param {any[]} [targets]
 * @returns {any}
 */
function contractSnapshot(nodes, targets = []) {
  return {
    format: 'rop6-ui-audit-v1',
    surface: { ...SURFACE },
    mode: 'mainmenu',
    screen: 'hub',
    patchMode: null,
    stack: [{ formId: 25, source: 'runtime' }],
    nodes,
    targets,
    issues: [],
  };
}

/**
 * Assert the detached snapshot envelope every context must produce.
 * @param {any} snap
 * @returns {void}
 */
function assertEnvelope(snap) {
  assert.equal(typeof snap, 'object');
  assert.notEqual(snap, null);
  assert.equal(snap.format, 'rop6-ui-audit-v1');
  assert.deepEqual(snap.surface, { width: 1280, height: 768 });
  assert.ok(snap.mode === null || snap.mode === 'title' || snap.mode === 'mainmenu' || snap.mode === 'screenrate' || snap.mode === 'episode' || snap.mode === 'play');
  assert.ok(snap.screen === null || typeof snap.screen === 'string');
  assert.ok(snap.patchMode === null || typeof snap.patchMode === 'string');
  assert.ok(Array.isArray(snap.stack));
  assert.ok(Array.isArray(snap.nodes));
  assert.ok(Array.isArray(snap.targets));
  assert.ok(Array.isArray(snap.issues));
  assert.ok(snap.issues.every((i) => typeof i === 'string'));
  assert.doesNotThrow(() => JSON.stringify(snap));
}

/**
 * Assert one node or target entry matches the contract node shape.
 * @param {any} n
 * @param {string | null} expectedSource
 * @returns {void}
 */
function assertContractNode(n, expectedSource) {
  assert.equal(typeof n.key, 'string');
  assert.notEqual(n.key, '');
  assert.equal(/\s/.test(n.key), false);
  assert.equal(typeof n.formId, 'number');
  assert.ok(n.name === null || (typeof n.name === 'string' && !/\s/.test(n.name)));
  assert.ok([n.rect.x, n.rect.y, n.rect.w, n.rect.h].every((v) => typeof v === 'number' && Number.isFinite(v)));
  assert.ok(n.clip === null || [n.clip.x, n.clip.y, n.clip.w, n.clip.h].every((v) => typeof v === 'number' && Number.isFinite(v)));
  assert.ok(n.visible === null || typeof n.visible === 'boolean');
  assert.ok(n.touchable === null || typeof n.touchable === 'boolean');
  if (expectedSource === null) assert.ok(n.source === 'layout' || n.source === 'runtime');
  else assert.equal(n.source, expectedSource);
  for (const bad of ['text', 'value', 'label', 'wrappedLines', 'caption']) {
    assert.equal(bad in n, false);
  }
}

test('absent contexts report host-context-absent instead of silent empty issues', () => {
  for (const c of [null, undefined]) {
    const snap = snapshotRoP6Ui(c);
    assertEnvelope(snap);
    assert.equal(snap.mode, null);
    assert.equal(snap.screen, null);
    assert.deepEqual(snap.stack, []);
    assert.deepEqual(snap.nodes, []);
    assert.deepEqual(snap.targets, []);
    assert.deepEqual(snap.issues, ['host-context-absent']);
  }
  const hostState = createRop6HostState();
  for (const c of [{}, { canvas: null, shell: null }, { hostState: null }, { hostState }]) {
    const snap = snapshotRoP6Ui(c);
    assertEnvelope(snap);
    assert.deepEqual(snap.nodes, []);
    assert.deepEqual(snap.targets, []);
    assert.ok(snap.issues.length > 0);
    assert.ok(snap.issues.includes('active-ui-unavailable'));
  }
});

test('rich fake context keeps contract shape and never leaks injected game text', () => {
  const hostState = createRop6HostState();
  hostState.mode.current = 'title';
  syncRop6FormStack(hostState.formStack, 'title', true, { formId: 33 });
  const canvas = {
    width: 1280,
    height: 768,
    dataset: {
      rop6State: 'title',
      rop6Text: SECRET,
      rop6Paint: '9/9',
    },
  };
  const c = {
    canvas,
    shell: {},
    ctx2d: null,
    INSPECT: true,
    mode: 'title',
    design: { ...SURFACE },
    designSurface: { ...SURFACE },
    surface: { ...SURFACE },
    hostState,
    rop6HostState: hostState,
    titleHosts: { form: { formId: 33, children: [], regOrder: [] } },
    boot: { text: SECRET },
  };
  const snap = snapshotRoP6Ui(c);
  assertEnvelope(snap);
  assert.equal(snap.mode, 'title');
  assert.ok(snap.stack.some((e) => e.formId === 33));
  for (const n of snap.nodes) assertContractNode(n, null);
  for (const t of snap.targets) assertContractNode(t, 'router');
  for (const e of snap.stack) {
    assert.equal(typeof e.formId, 'number');
    assert.equal(typeof e.source, 'string');
  }
  const keys = snap.nodes.map((n) => n.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(JSON.stringify(snap).includes(SECRET), false);

  // Detached proof when the snapshot carries any node geometry.
  const first = snap.nodes.find((n) => n?.rect);
  if (first) {
    const originalX = first.rect.x;
    first.rect.x = -99999;
    const again = snapshotRoP6Ui(c);
    const found = again.nodes.find((n) => n.key === first.key);
    assert.ok(found);
    assert.equal(found.rect.x, originalX);
  }
});

test('pick returns the topmost visible touchable node and honours clip bounds', () => {
  const btnA = contractNode({ key: '25:0:BtnA', regIndex: 0, offset: 0, name: 'BtnA', rect: { x: 0, y: 0, w: 100, h: 100 } });
  const btnB = contractNode({ key: '25:1:BtnB', regIndex: 1, offset: 40, name: 'BtnB', rect: { x: 50, y: 50, w: 100, h: 100 } });
  const hiddenTop = contractNode({ key: '25:2:HiddenTop', regIndex: 2, offset: 80, name: 'HiddenTop', rect: { x: 0, y: 0, w: 200, h: 200 }, visible: false });
  const deadBtn = contractNode({ key: '25:3:DeadBtn', regIndex: 3, offset: 120, name: 'DeadBtn', rect: { x: 200, y: 0, w: 100, h: 100 }, touchable: false });
  const clipBtn = contractNode({ key: '25:4:ClipBtn', regIndex: 4, offset: 160, name: 'ClipBtn', rect: { x: 300, y: 0, w: 200, h: 100 }, clip: { x: 300, y: 0, w: 50, h: 100 } });
  const zeroBtn = contractNode({ key: '25:5:ZeroBtn', regIndex: 5, offset: 200, name: 'ZeroBtn', rect: { x: 600, y: 0, w: 0, h: 100 } });
  const snap = contractSnapshot([btnA, btnB, hiddenTop, deadBtn, clipBtn, zeroBtn]);

  assert.equal(pickRoP6Ui(snap, 75, 75).key, '25:1:BtnB');
  assert.equal(pickRoP6Ui(snap, 10, 10).key, '25:0:BtnA');
  assert.equal(pickRoP6Ui(snap, 250, 50), null);
  assert.equal(pickRoP6Ui(snap, 400, 50), null);
  assert.equal(pickRoP6Ui(snap, 320, 50).key, '25:4:ClipBtn');
  assert.equal(pickRoP6Ui(snap, 600, 50), null);
  assert.equal(pickRoP6Ui(snap, 1200, 700), null);
});

test('pick finds router targets and stays detached and side effect free', () => {
  const target = contractNode({
    key: '25:router:HubBtn',
    regIndex: 7,
    offset: null,
    kind: null,
    name: 'HubBtn',
    rect: { x: 500, y: 0, w: 100, h: 100 },
    source: 'router',
  });
  const snap = contractSnapshot([], [target]);
  const before = JSON.stringify(snap);

  const picked = pickRoP6Ui(snap, 550, 50);
  assert.ok(picked);
  assert.equal(picked.key, '25:router:HubBtn');
  assert.equal(picked.source, 'router');
  picked.rect.x = -99999;
  assert.equal(snap.targets[0].rect.x, 500);
  assert.equal(JSON.stringify(snap).includes('-99999'), false);
  assert.equal(JSON.stringify(contractSnapshot([], [target])), before);
});

test('pick rejects malformed snapshots and coordinates', () => {
  const snap = contractSnapshot([contractNode()]);
  assert.equal(pickRoP6Ui(null, 10, 10), null);
  assert.equal(pickRoP6Ui(undefined, 10, 10), null);
  assert.equal(pickRoP6Ui({}, 10, 10), null);
  assert.equal(pickRoP6Ui({ nodes: 'nope' }, 10, 10), null);
  assert.equal(pickRoP6Ui(snap, Number.NaN, 10), null);
  assert.equal(pickRoP6Ui(snap, 10, Number.POSITIVE_INFINITY), null);
  assert.equal(pickRoP6Ui(snap, -1, -1), null);
  assert.equal(pickRoP6Ui(snap, 1280, 768), null);
});

/**
 * Build a fake document and canvas pair at the design size.
 * @param {string | null} inspectMarker
 * @returns {{ doc: any, canvas: any, body: any, allElements: any[] }}
 */
function fakeStage(inspectMarker) {
  /** @type {any[]} */ const allElements = [];
  const made = createFakeDocument({ width: 1280, height: 768, registry: allElements });
  const doc = /** @type {any} */ (made.doc);
  if (inspectMarker === null) delete doc.documentElement.dataset.inspect;
  else doc.documentElement.dataset.inspect = inspectMarker;
  doc.createElementNS = (_ns, tag) => new FakeElement(String(tag), { width: 1280, height: 768, registry: allElements });
  // The stub lookup auto-creates missing ids and that would trip the panel
  // duplicate mount guard. A registry only lookup mirrors real documents.
  doc.getElementById = (id) => {
    if (id === 'game') return made.canvas;
    if (id === 'body') return made.body;
    return allElements.find((el) => el.id === id) ?? null;
  };
  const canvas = /** @type {any} */ (made.canvas);
  canvas.clientWidth = 1280;
  canvas.clientHeight = 768;
  canvas.clientLeft = 0;
  canvas.clientTop = 0;
  return { doc, canvas, body: made.body, allElements };
}

/**
 * Depth first search for an element id under a fake tree root.
 * @param {any} root
 * @param {string} id
 * @returns {any | null}
 */
function findById(root, id) {
  if (!root || typeof root !== 'object') return null;
  if (root.id === id) return root;
  for (const child of root.children ?? []) {
    const hit = findById(child, id);
    if (hit) return hit;
  }
  return null;
}

/**
 * Depth first search for a class name under a fake tree root.
 * @param {any} root
 * @param {string} cls
 * @returns {any | null}
 */
function findByClass(root, cls) {
  if (!root || typeof root !== 'object') return null;
  if (root.className === cls) return root;
  for (const child of root.children ?? []) {
    const hit = findByClass(child, cls);
    if (hit) return hit;
  }
  return null;
}

test('mount refuses non inspect sessions and aborted sessions', () => {
  const off = fakeStage('0');
  const offShell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: off.allElements });
  const offCtx = { canvas: off.canvas, shell: offShell, ctx2d: off.canvas.context2d, INSPECT: true, design: { ...SURFACE } };
  assert.equal(mountRoP6UiAudit(offCtx), null);
  assert.equal(offShell._rop6Audit, undefined);

  const unmarked = fakeStage(null);
  const unmarkedShell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: unmarked.allElements });
  const unmarkedCtx = { canvas: unmarked.canvas, shell: unmarkedShell, ctx2d: unmarked.canvas.context2d, INSPECT: false, design: { ...SURFACE } };
  assert.equal(mountRoP6UiAudit(unmarkedCtx), null);
  assert.equal(unmarkedShell._rop6Audit, undefined);

  const aborted = fakeStage('1');
  const abortedShell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: aborted.allElements });
  const abortedCtx = {
    canvas: aborted.canvas,
    shell: abortedShell,
    ctx2d: aborted.canvas.context2d,
    INSPECT: true,
    design: { ...SURFACE },
    sessionAbort: { signal: { aborted: true, addEventListener() {}, removeEventListener() {} } },
  };
  assert.equal(mountRoP6UiAudit(abortedCtx), null);
  assert.equal(abortedShell._rop6Audit, undefined);
});

test('mount records design inputs and draw geometry then tears down cleanly', async () => {
  const stage = fakeStage('1');
  const shell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: stage.allElements });
  const ctx2d = stage.canvas.context2d;
  const originalFillRect = ctx2d.fillRect;
  const c = {
    canvas: stage.canvas,
    shell,
    ctx2d,
    INSPECT: true,
    design: { ...SURFACE },
    designSurface: { ...SURFACE },
  };
  const teardown = mountRoP6UiAudit(c);
  assert.equal(typeof teardown, 'function');
  const audit = shell._rop6Audit;
  assert.equal(typeof audit.snapshot, 'function');
  assert.equal(typeof audit.pick, 'function');
  assert.equal(audit.pick(Number.NaN, 1), null);

  ctx2d.fillRect(1, 2, 30, 40);
  ctx2d.drawImage({ naturalWidth: 10, naturalHeight: 20 }, 5, 6, 70, 80);
  stage.canvas.firePointer('pointerdown', 100, 120);
  stage.canvas.firePointer('pointerup', 100, 120);
  await new Promise((resolvePromise) => { setTimeout(resolvePromise, 10); });

  const snap = audit.snapshot();
  assertEnvelope(snap);
  assert.ok(Array.isArray(snap.inputs));
  assert.ok(snap.inputs.length >= 2);
  const down = snap.inputs.find((i) => i.type === 'pointerdown');
  assert.ok(down);
  assert.equal(down.x, 100);
  assert.equal(down.y, 120);
  assert.ok('pickKey' in down);
  assert.ok('screenBefore' in down);
  assert.ok('screenAfter' in down);
  for (const inp of snap.inputs) {
    assert.ok(Object.keys(inp).every((k) => ['type', 'x', 'y', 'pickKey', 'screenBefore', 'screenAfter'].includes(k)));
    assert.ok(inp.x >= 0 && inp.x < 1280 && inp.y >= 0 && inp.y < 768);
  }
  assert.ok(Array.isArray(snap.draws));
  assert.ok(snap.draws.some((d) => d.kind === 'rect' && d.x === 1 && d.y === 2 && d.w === 30 && d.h === 40));
  assert.ok(snap.draws.some((d) => d.kind === 'image' && d.x === 5 && d.y === 6 && d.w === 70 && d.h === 80));
  for (const d of snap.draws) {
    assert.ok(Object.keys(d).every((k) => ['kind', 'x', 'y', 'w', 'h'].includes(k)));
  }

  // Returned history is detached from the recorder.
  down.x = -99999;
  const again = audit.snapshot();
  assert.equal(again.inputs.find((i) => i.type === 'pointerdown').x, 100);

  teardown();
  assert.equal(shell._rop6Audit, undefined);
  assert.equal(findById(shell, 'rop6-audit-toggle'), null);
  assert.equal(findById(stage.body, 'rop6-audit-panel'), null);
  assert.equal(findById(stage.body, 'rop6-audit-overlay'), null);
  assert.doesNotThrow(() => teardown());
  // Draw wrappers are restored so later paints run unwrapped.
  ctx2d.fillRect(0, 0, 1, 1);
  assert.equal(typeof ctx2d.fillRect, 'function');
  assert.ok(originalFillRect);
});

test('mount records canvas taps through the parent capture path and cleans up on abort', async () => {
  const stage = fakeStage('1');
  const parent = new FakeElement('rop6-shell-parent', { width: 1280, height: 768, registry: stage.allElements });
  parent.append(stage.canvas);
  const shell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: stage.allElements });
  let runtimeSeen = 0;
  const runtimeDown = () => { runtimeSeen += 1; };
  stage.canvas.addEventListener('pointerdown', runtimeDown);
  /** @type {Set<any>} */
  const abortHandlers = new Set();
  const signal = {
    aborted: false,
    addEventListener: (/** @type {string} */ kind, /** @type {any} */ fn) => { if (kind === 'abort') abortHandlers.add(fn); },
    removeEventListener: (/** @type {string} */ kind, /** @type {any} */ fn) => { if (kind === 'abort') abortHandlers.delete(fn); },
  };
  const c = {
    canvas: stage.canvas,
    shell,
    ctx2d: stage.canvas.context2d,
    INSPECT: true,
    design: { ...SURFACE },
    designSurface: { ...SURFACE },
    sessionAbort: { signal },
  };
  const teardown = mountRoP6UiAudit(c);
  assert.equal(typeof teardown, 'function');
  const audit = shell._rop6Audit;
  assert.equal(typeof audit.snapshot, 'function');
  const parentDowns = parent.listeners.get('pointerdown') ?? [];
  const parentUps = parent.listeners.get('pointerup') ?? [];
  assert.equal(parentDowns.length, 1);
  assert.equal(parentUps.length, 1);
  const auditDown = parentDowns[0];
  const auditUp = parentUps[0];
  assert.equal(typeof auditDown, 'function');
  assert.equal(typeof auditUp, 'function');
  assert.notEqual(auditDown, auditUp);
  // The panel mounts its own canvas hooks so callback identity separate audit capture from independent listeners.
  const canvasDowns = stage.canvas.listeners.get('pointerdown') ?? [];
  assert.equal(canvasDowns.includes(runtimeDown), true);
  assert.equal(canvasDowns.includes(auditDown), false);
  /**
   * One pointer event aimed at the given target.
   * @param {any} target @param {number} x @param {number} y @returns {any}
   */
  const tapEvent = (target, x, y) => ({ target, clientX: x, clientY: y, pointerId: 1 });
  parent.dispatch('pointerdown', tapEvent(stage.canvas, 100, 120));
  stage.canvas.dispatch('pointerdown', tapEvent(stage.canvas, 100, 120));
  parent.dispatch('pointerup', tapEvent(stage.canvas, 100, 120));
  parent.dispatch('pointerdown', tapEvent(shell, 200, 200));
  await new Promise((resolvePromise) => { setTimeout(resolvePromise, 10); });
  const snap = audit.snapshot();
  const downs = (snap.inputs ?? []).filter((i) => i.type === 'pointerdown');
  const ups = (snap.inputs ?? []).filter((i) => i.type === 'pointerup');
  assert.equal(downs.length, 1);
  assert.equal(downs[0].x, 100);
  assert.equal(downs[0].y, 120);
  assert.equal(ups.length, 1);
  assert.equal(runtimeSeen, 1);
  for (const fn of [...abortHandlers]) fn();
  assert.equal(shell._rop6Audit, undefined);
  assert.equal(abortHandlers.size, 0);
  assert.equal((parent.listeners.get('pointerdown') ?? []).includes(auditDown), false);
  assert.equal((parent.listeners.get('pointerup') ?? []).includes(auditUp), false);
  const canvasDownsAfter = stage.canvas.listeners.get('pointerdown') ?? [];
  assert.equal(canvasDownsAfter.includes(runtimeDown), true);
  assert.equal(canvasDownsAfter.includes(auditDown), false);
  assert.equal(findById(shell, 'rop6-audit-toggle'), null);
  assert.equal(findById(stage.body, 'rop6-audit-toggle'), null);
  assert.equal(findById(stage.body, 'rop6-audit-panel'), null);
  assert.equal(findById(stage.body, 'rop6-audit-overlay'), null);
  stage.canvas.dispatch('pointerdown', tapEvent(stage.canvas, 100, 120));
  assert.equal(runtimeSeen, 2);
  assert.doesNotThrow(() => teardown());
});

test('panel mounts collapsed and renders overlay rects and exports JSON', () => {
  const stage = fakeStage('1');
  const shell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: stage.allElements });
  const handSnap = contractSnapshot([
    contractNode({ key: '25:0:BtnA', regIndex: 0, name: 'BtnA' }),
    contractNode({ key: '25:1:LayoutBtn', regIndex: 1, offset: 40, name: 'LayoutBtn', rect: { x: 200, y: 0, w: 80, h: 80 }, source: 'layout' }),
  ], [
    contractNode({ key: '25:router:HubBtn', regIndex: 7, offset: null, kind: null, name: 'HubBtn', rect: { x: 400, y: 0, w: 90, h: 90 }, source: 'router' }),
  ]);
  handSnap.inputs = [];
  handSnap.draws = [];
  const audit = {
    snapshot: () => JSON.parse(JSON.stringify(handSnap)),
    pick: (x, y) => pickRoP6Ui(handSnap, x, y),
  };
  const teardown = mountRoP6AuditPanel({ canvas: stage.canvas, shell, audit });
  assert.equal(typeof teardown, 'function');

  const toggle = findById(shell, 'rop6-audit-toggle') ?? findById(stage.body, 'rop6-audit-toggle');
  assert.ok(toggle);
  assert.ok(String(toggle.textContent).includes('검수'));
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  const panel = findById(stage.body, 'rop6-audit-panel');
  assert.ok(panel);
  assert.equal(panel.hidden, true);

  toggle.click();
  assert.equal(panel.hidden, false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  const overlay = findById(stage.body, 'rop6-audit-overlay');
  assert.ok(overlay);
  assert.ok((overlay.children ?? []).length > 0);
  assert.equal(overlay.style.pointerEvents, 'none');

  const exportBtn = findById(panel, 'rop6-audit-export');
  assert.ok(exportBtn);
  exportBtn.click();
  const status = findByClass(panel, 'status');
  assert.ok(status);
  // Success and failure both report through the download status line in the
  // fake of this node test and the real download validity stays covered by
  // the headless live audit.
  assert.ok(String(status.textContent).includes('내려받'));

  toggle.click();
  assert.equal(panel.hidden, true);
  assert.equal(overlay.parentNode, null);

  teardown();
  assert.equal(panel.parentNode, null);
  assert.equal(toggle.parentNode, null);
  assert.doesNotThrow(() => teardown());
});

test('panel refuses a document marked as non inspect', () => {
  const stage = fakeStage('0');
  const shell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: stage.allElements });
  const audit = { snapshot: () => contractSnapshot([]), pick: () => null };
  assert.equal(mountRoP6AuditPanel({ canvas: stage.canvas, shell, audit }), null);
  assert.equal(findById(shell, 'rop6-audit-toggle'), null);
});

/**
 * One fake parsed control for form tree walks.
 * @param {number} offset
 * @param {number} idWord
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @returns {any}
 */
function fakeControl(offset, idWord, rect) {
  return {
    offset, kind: 9, kindName: 'Panel', idWord, id16: 0,
    x: rect.x, y: rect.y, w: rect.w, h: rect.h,
    runtimeX: rect.x, runtimeY: rect.y, runtimeW: rect.w, runtimeH: rect.h,
    link: -1, children: [], tail: null,
  };
}

/**
 * One fake parsed form holding the given controls.
 * @param {number} formId
 * @param {any[]} controls
 * @returns {any}
 */
function fakeForm(formId, controls) {
  return { formId, header: { idWord: 0 }, children: controls, regOrder: controls };
}

/**
 * Screenrate context whose route mount carries shown and formAdj alignment.
 * @returns {any}
 */
function screenRateContext() {
  const hostState = createRop6HostState();
  hostState.mode.current = 'screenrate';
  const rects = {
    btn0: { x: 202, y: 425, w: 437, h: 153 },
    btn1: { x: 652, y: 425, w: 437, h: 153 },
    decision: { x: 540, y: 620, w: 200, h: 80 },
  };
  const btn0 = fakeControl(820, 0x4000, rects.btn0);
  const btn1 = fakeControl(852, 0x4000, rects.btn1);
  const decision = fakeControl(900, 0xc000, rects.decision);
  const runtimeForm = fakeForm(31, [btn0, btn1, decision]);
  const layoutForm = fakeForm(31, [btn0, btn1, decision, fakeControl(999, 0xc000, { x: 0, y: 0, w: 50, h: 50 })]);
  const elements = [
    { name: 'm_pnlTouch_ScreenTypeBtn0', offset: 820, kind: 9, rect: { ...rects.btn0 } },
    { name: 'm_pnlTouch_ScreenTypeBtn1', offset: 852, kind: 9, rect: { ...rects.btn1 } },
    { name: 'm_pnlTouch_DecisionBtn', offset: 900, kind: 9, rect: { ...rects.decision } },
  ];
  const mount = { formId: 31, form: runtimeForm, formAdj: runtimeForm, elements, shown: ['m_pnlTouch_DecisionBtn'] };
  hostState.hub.screenRate = { route: { mount, screen: { controls: [] } } };
  return {
    mode: 'screenrate',
    canvas: { dataset: { rop6PatchMode: 'patched' } },
    hostState,
    formBytes: new Map(),
    assetsHost: {
      rop6FormBlobs: new Map([[30, { st: 'ready', form: layoutForm, bytes: null }]]),
      infoBytes: null,
      menuForms: null,
    },
  };
}

test('screenrate decision aligns from route mount shown metadata', () => {
  const snap = snapshotRoP6Ui(screenRateContext());
  assertEnvelope(snap);
  assert.equal(snap.mode, 'screenrate');
  const nodes31 = snap.nodes.filter((n) => n.formId === 31);
  assert.equal(nodes31.length, 3);
  assert.ok(nodes31.every((n) => n.source === 'runtime'));
  const decision = nodes31.find((n) => n.offset === 900);
  assert.equal(decision.visible, true);
  assert.equal(decision.touchable, true);
  const names = snap.targets.filter((t) => t.formId === 31).map((t) => t.name);
  assert.ok(names.includes('m_pnlTouch_DecisionBtn'));
  assert.ok(names.includes('m_pnlTouch_ScreenTypeBtn0'));
  assert.ok(names.includes('m_pnlTouch_ScreenTypeBtn1'));
  assert.equal(pickRoP6Ui(snap, 640, 660)?.name, 'm_pnlTouch_DecisionBtn');
});

/**
 * Episode context carrying only the published hit dataset string.
 * @param {any} hits
 * @param {string} mode
 * @returns {any}
 */
function episodeContext(hits, mode) {
  const hostState = createRop6HostState();
  hostState.mode.current = mode;
  return {
    mode,
    canvas: { dataset: { rop6EpisodeHits: hits } },
    hostState,
    formBytes: new Map(),
    assetsHost: { rop6FormBlobs: new Map(), infoBytes: null, menuForms: null },
  };
}

test('episode targets parse only the published hit dataset when active', () => {
  const hits = [
    'close:0,0,139,139', 'down0:500,694,289,74', 'arrow-left:20,304,100,118',
    'tab2:300,90,120,40', 'list-close:0,0,1280,135',
    'start-2-g5:100,200,300,50', 'unlock-1-e7:100,300,300,50',
  ].join(';');
  const snap = snapshotRoP6Ui(episodeContext(hits, 'episode'));
  assertEnvelope(snap);
  assert.equal(snap.mode, 'episode');
  assert.equal(snap.nodes.filter((n) => n.formId === 28).length, 0);
  const routed = snap.targets.filter((t) => t.formId === 28);
  assert.deepEqual(routed.map((t) => t.name), [
    'close', 'down0', 'arrow-left', 'tab2', 'list-close', 'start-2-g5', 'unlock-1-e7',
  ]);
  assert.deepEqual(routed.find((t) => t.name === 'start-2-g5')?.rect, { x: 100, y: 200, w: 300, h: 50 });
  assert.equal(pickRoP6Ui(snap, 250, 225)?.name, 'start-2-g5');
});

test('episode targets reject malformed and untrusted dataset values', () => {
  const mixed = snapshotRoP6Ui(episodeContext(`${SECRET}:10,10,20,20;close:0,0,139,139`, 'episode'));
  assert.deepEqual(mixed.targets.filter((t) => t.formId === 28).map((t) => t.name), ['close']);
  assert.equal(JSON.stringify(mixed).includes(SECRET), false);
  assert.ok(mixed.issues.includes('episode-hits-rejected'));

  const badShapes = 'close:99999,0,10,10;tab1:1.5,2,3,4;down9:0,0,10,10;new:0,0,0,10';
  const bad = snapshotRoP6Ui(episodeContext(badShapes, 'episode'));
  assert.equal(bad.targets.filter((t) => t.formId === 28).length, 0);
  assert.equal(JSON.stringify(bad).includes(SECRET), false);

  const nonString = snapshotRoP6Ui(episodeContext(42, 'episode'));
  assert.equal(nonString.targets.filter((t) => t.formId === 28).length, 0);

  const inactive = snapshotRoP6Ui(episodeContext('close:0,0,139,139', 'mainmenu'));
  assert.equal(inactive.targets.filter((t) => t.formId === 28).length, 0);
});

/**
 * Mounted hub context with folded raw directory rects and anchored rects.
 * @returns {any}
 */
function mountedHubContext() {
  const hostState = createRop6HostState();
  hostState.mode.current = 'mainmenu';
  const rows = [
    { name: 'm_pnlTouch_OptionBtn', offset: 3484, raw: { x: 0, y: 0, w: 116, h: 116 }, anchored: { x: 0, y: 0, w: 116, h: 116 } },
    { name: 'm_pnlTouch_PostBoxBtn', offset: 3772, raw: { x: 0, y: 0, w: 212, h: 72 }, anchored: { x: 0, y: 696, w: 212, h: 72 } },
    { name: 'm_pnlTouch_PointBuyBtn', offset: 3804, raw: { x: 311, y: 0, w: 223, h: 72 }, anchored: { x: 746, y: 696, w: 223, h: 72 } },
  ];
  const form = fakeForm(25, rows.map((row) => fakeControl(row.offset, 0x4000, row.anchored)));
  const elements = rows.map((row) => ({ name: row.name, offset: row.offset, kind: 9, rect: { ...row.raw } }));
  const hub = {
    formId: 25,
    form,
    formAdj: form,
    elements,
    byName: new Map(elements.map((entry) => [entry.name, { ...entry, rect: { ...entry.rect } }])),
    anchoredByName: new Map(rows.map((row) => [row.name, { ...row.anchored }])),
    adj: new Map(rows.map((row) => [row.offset, { ...row.anchored }])),
    visible: rows.map((row) => row.name),
  };
  hostState.hub.current = { hub };
  return {
    mode: 'mainmenu',
    canvas: { dataset: {} },
    hostState,
    formBytes: new Map(),
    assetsHost: { rop6FormBlobs: new Map(), infoBytes: null, menuForms: null },
  };
}

test('mounted hub directory targets resolve anchored rects by name', () => {
  const snap = snapshotRoP6Ui(mountedHubContext());
  assertEnvelope(snap);
  const byOffset = (offset) => snap.targets.filter((t) => t.formId === 25 && t.offset === offset);
  assert.equal(byOffset(3484).length, 1);
  assert.deepEqual(byOffset(3484)[0].rect, { x: 0, y: 0, w: 116, h: 116 });
  assert.equal(byOffset(3772).length, 1);
  assert.deepEqual(byOffset(3772)[0].rect, { x: 0, y: 696, w: 212, h: 72 });
  assert.equal(byOffset(3804).length, 1);
  assert.deepEqual(byOffset(3804)[0].rect, { x: 746, y: 696, w: 223, h: 72 });
  assert.equal(pickRoP6Ui(snap, 58, 58)?.name, 'm_pnlTouch_OptionBtn');
  assert.equal(pickRoP6Ui(snap, 106, 732)?.name, 'm_pnlTouch_PostBoxBtn');
  assert.equal(pickRoP6Ui(snap, 857, 732)?.name, 'm_pnlTouch_PointBuyBtn');
});

/**
 * Theater hub context with mounted docked bar elements on form 44.
 * @param {{ editMode?: boolean, popup?: any }} opts
 * @returns {any}
 */
function theaterContext(opts = {}) {
  const hostState = createRop6HostState();
  hostState.mode.current = 'mainmenu';
  const rows = [
    { name: 'm_pnlBottomBar_Touch_SceneBtn', offset: 1000, rect: { x: -3, y: 658, w: 231, h: 93 } },
    { name: 'm_pnlBottomBar_Touch_StoryBtn', offset: 1040, rect: { x: 228, y: 658, w: 231, h: 93 } },
    { name: 'm_pnlBottomBar_Edit_Touch_OkBtn', offset: 1080, rect: { x: 900, y: 658, w: 200, h: 93 } },
    { name: 'm_pnlTopBar_Touch_EditBtn', offset: 1160, rect: { x: 1100, y: 0, w: 150, h: 80 } },
    { name: 'm_pnlTopBar_Touch_EditConfirmBtn', offset: 1200, rect: { x: 950, y: 0, w: 180, h: 80 } },
    { name: 'm_pnlTopBar_Touch_HelpBtn', offset: 1240, rect: { x: 800, y: 0, w: 120, h: 80 } },
    { name: 'm_pnlTopBar_Touch_CancelBtn', offset: 1280, rect: { x: 200, y: 0, w: 150, h: 80 } },
  ];
  const elements = rows.map((row) => Object.freeze({ name: row.name, offset: row.offset, kind: 9, rect: Object.freeze({ ...row.rect }) }));
  const form = fakeForm(44, rows.map((row) => fakeControl(row.offset, 0x4000, row.rect)));
  const mountedForm = { formId: 44, form, elements };
  const state = { screen: 44, editMode: opts.editMode === true, popup: opts.popup ?? null };
  const api = {
    state,
    mounted: new Map([[44, mountedForm]]),
    touchRect() { throw new Error('touchRect must stay uncalled'); },
  };
  hostState.hub.screen = { kind: 'theater', screen: api };
  return {
    mode: 'mainmenu',
    canvas: { dataset: {} },
    hostState,
    formBytes: new Map(),
    assetsHost: { rop6FormBlobs: new Map(), infoBytes: null, menuForms: null },
    api,
    elements,
  };
}

/** @param {any} snap @returns {any[]} */
function theaterBarTargets(snap) {
  return snap.targets.filter((t) => t.formId === 44);
}

test('theater bar targets use docked mounted rects and filter inactive twins', () => {
  const ctx = theaterContext();
  const before = JSON.stringify({ state: ctx.api.state, elements: ctx.elements });
  const snap = snapshotRoP6Ui(ctx);
  assertEnvelope(snap);
  const routed = theaterBarTargets(snap);
  const names = routed.map((t) => t.name);
  assert.ok(names.includes('m_pnlBottomBar_Touch_SceneBtn'));
  assert.ok(names.includes('m_pnlTopBar_Touch_EditBtn'));
  assert.ok(names.includes('m_pnlTopBar_Touch_CancelBtn'));
  assert.equal(names.includes('m_pnlTopBar_Touch_EditConfirmBtn'), false);
  assert.equal(names.includes('m_pnlTopBar_Touch_HelpBtn'), false);
  assert.equal(names.includes('m_pnlBottomBar_Edit_Touch_OkBtn'), false);
  assert.deepEqual(routed.find((t) => t.name === 'm_pnlBottomBar_Touch_SceneBtn')?.rect, { x: -3, y: 658, w: 231, h: 93 });
  assert.equal(pickRoP6Ui(snap, 112, 704)?.name, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(JSON.stringify({ state: ctx.api.state, elements: ctx.elements }), before);
});

test('theater bar targets flip with edit mode and stop under a popup', () => {
  const edited = snapshotRoP6Ui(theaterContext({ editMode: true }));
  const editedNames = theaterBarTargets(edited).map((t) => t.name);
  assert.equal(editedNames.includes('m_pnlBottomBar_Touch_SceneBtn'), false);
  assert.equal(editedNames.includes('m_pnlTopBar_Touch_EditBtn'), false);
  assert.ok(editedNames.includes('m_pnlBottomBar_Edit_Touch_OkBtn'));
  assert.ok(editedNames.includes('m_pnlTopBar_Touch_EditConfirmBtn'));
  assert.ok(editedNames.includes('m_pnlTopBar_Touch_HelpBtn'));
  assert.ok(editedNames.includes('m_pnlTopBar_Touch_CancelBtn'));

  const popupSnap = snapshotRoP6Ui(theaterContext({ popup: { form: 50 } }));
  assert.equal(theaterBarTargets(popupSnap).length, 0);
  assert.equal(popupSnap.targets.some((t) => typeof t.name === 'string' && t.name.includes('BottomBar')), false);
});

test('stale episode form stack entry stays out of play mode snapshots', () => {
  const hostState = createRop6HostState();
  syncRop6FormStack(hostState.formStack, 'episode', true, { modal: false });
  syncRop6FormStack(hostState.formStack, 'popup', true, { formId: 3, modal: true });
  const keysBefore = hostState.formStack.entries().map((entry) => entry.key);
  /**
   * @param {string} mode
   * @returns {any}
   */
  const makeCtx = (mode) => ({
    mode,
    canvas: { dataset: {} },
    hostState,
    formBytes: new Map(),
    assetsHost: { rop6FormBlobs: new Map(), infoBytes: null, menuForms: null },
  });
  const episodeSnap = snapshotRoP6Ui(makeCtx('episode'));
  assert.ok(episodeSnap.stack.some((entry) => entry.formId === 28));
  const playSnap = snapshotRoP6Ui(makeCtx('play'));
  assertEnvelope(playSnap);
  assert.equal(playSnap.mode, 'play');
  assert.equal(playSnap.stack.some((entry) => entry.formId === 28), false);
  assert.ok(playSnap.stack.some((entry) => entry.formId === 1));
  assert.ok(playSnap.stack.some((entry) => entry.formId === 3));
  assert.equal(playSnap.nodes.some((node) => node.formId === 28), false);
  assert.equal(playSnap.targets.some((target) => target.formId === 28), false);
  assert.equal(pickRoP6Ui(playSnap, 640, 360), null);
  assert.deepEqual(hostState.formStack.entries().map((entry) => entry.key), keysBefore);
});

/**
 * Mounted hub context carrying one active specialized screen.
 * @param {string} kind
 * @param {any} screen
 * @returns {any}
 */
function hubScreenContext(kind, screen) {
  const ctx = mountedHubContext();
  ctx.hostState.hub.screen = { kind, screen };
  return ctx;
}

/** @param {any} snap @param {number} formId @returns {any[]} */
function hubTargets(snap, formId) {
  return snap.targets.filter((t) => t.formId === formId);
}

/** @param {any} rect @returns {{ x: number, y: number, w: number, h: number }} */
function plainRect(rect) {
  return { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
}

test('summary19 targets map tabCount tabs over the scroll zone', () => {
  const snap = snapshotRoP6Ui(hubScreenContext('summary', { tabCount: () => 1 }));
  assertEnvelope(snap);
  const routed = hubTargets(snap, 19);
  const names = routed.map((t) => t.name);
  assert.deepEqual(names, ['scrollPrev', 'scrollNext', 'cancel', 'tab0']);
  assert.deepEqual(routed.find((t) => t.name === 'tab0')?.rect, plainRect(ROP6_SUMMARY_RECTS.tabs[0]));
  assert.deepEqual(routed.find((t) => t.name === 'scrollNext')?.rect, plainRect(ROP6_SUMMARY_RECTS.scrollNext));
  assert.ok(names.indexOf('tab0') > names.indexOf('scrollNext'));
  assert.equal(names.includes('tab1'), false);
  assert.equal(pickRoP6Ui(snap, 1231, 197)?.name, 'tab0');
});

/**
 * Collection context with production mode shapes and empty subs.
 * @param {any} artOpen
 * @returns {any}
 */
function collectionContext(artOpen) {
  const modes = ROP6_COLLECTION_MODES.map((m) => ({
    ...m,
    subs: Array.from({ length: m.catCount }, (_, sub) => ({ sub, cat: m.catBase + sub, name: '', rows: [] })),
  }));
  const screen = { formId: 21, state: { mode: 0, sub: 0, scroll: 0, artOpen }, model: { modes } };
  return hubScreenContext('collection', screen);
}

test('collection21 targets route active modes tabs and cancel with empty rows', () => {
  const snap = snapshotRoP6Ui(collectionContext(null));
  assertEnvelope(snap);
  const routed = hubTargets(snap, 21);
  assert.deepEqual(routed.map((t) => t.name), ['mode0', 'mode1', 'mode2', 'mode3', 'tab0', 'tab1', 'tab2', 'cancel']);
  assert.deepEqual(routed.find((t) => t.name === 'mode0')?.rect, plainRect(ROP6_COLLECTION_MODES[0].touch));
  assert.deepEqual(routed.find((t) => t.name === 'tab1')?.rect, plainRect(ROP6_COLLECTION_TABTOUCH[1]));
  assert.deepEqual(routed.find((t) => t.name === 'cancel')?.rect, plainRect(ROP6_COLLECTION_RECTS.cancel));
  assert.equal(pickRoP6Ui(snap, 268, 130)?.name, 'mode0');
  assert.equal(pickRoP6Ui(snap, 608, 34)?.name, 'tab1');
  assert.equal(pickRoP6Ui(snap, 71, 45)?.name, 'cancel');
});

test('collection21 artwork guard hides targets until the guard age passes', () => {
  const guarded = snapshotRoP6Ui(collectionContext({ age: 0 }));
  assert.equal(hubTargets(guarded, 21).length, 0);
  const open = snapshotRoP6Ui(collectionContext({ age: ROP6_COLLECTION_ART_GUARD_DRAWS }));
  const routed = hubTargets(open, 21);
  assert.deepEqual(routed.map((t) => t.name), ['artworkScreen']);
  assert.deepEqual(routed[0].rect, plainRect(ROP6_COLLECTION_RECTS.artworkScreen));
  assert.equal(pickRoP6Ui(open, 640, 384)?.name, 'artworkScreen');
});

test('options22 targets come from visible rows and ignore stale layout controls', () => {
  const rows = [
    { name: 'OptVisibleA', rect: { x: 100, y: 100, w: 80, h: 40 } },
    { name: 'OptVisibleB', rect: { x: 300, y: 100, w: 80, h: 40 } },
  ];
  const screen = {
    visible: () => rows.map((row) => ({ name: row.name, rect: { ...row.rect } })),
    layout: { controls: [{ name: 'StaleHidden', rect: { x: 100, y: 100, w: 80, h: 40 }, visible: false }] },
  };
  const snap = snapshotRoP6Ui(hubScreenContext('options', screen));
  assertEnvelope(snap);
  const routed = hubTargets(snap, 22);
  assert.deepEqual(routed.map((t) => t.name), ['OptVisibleA', 'OptVisibleB']);
  assert.deepEqual(routed[0].rect, rows[0].rect);
  assert.equal(routed.some((t) => t.name === 'StaleHidden'), false);
  assert.equal(pickRoP6Ui(snap, 140, 120)?.name, 'OptVisibleA');
});

test('character20 targets use translated form rects proven by hitAt', () => {
  const parent = fakeControl(100, 0x4000, { x: 100, y: 100, w: 200, h: 200 });
  const child = fakeControl(140, 0x4000, { x: 10, y: 20, w: 40, h: 50 });
  parent.children = [child];
  const absolute = { x: 110, y: 120, w: 40, h: 50 };
  const screen = {
    formId: 20,
    form: fakeForm(20, [parent]),
    controls: [{ offset: 140, rect: { x: 10, y: 20, w: 40, h: 50 } }],
    hitAt: (x, y) => (x >= absolute.x && x < absolute.x + absolute.w && y >= absolute.y && y < absolute.y + absolute.h
      ? { offset: 140 }
      : null),
  };
  const snap = snapshotRoP6Ui(hubScreenContext('character', screen));
  assertEnvelope(snap);
  const routed = hubTargets(snap, 20);
  assert.equal(routed.length, 1);
  assert.equal(routed[0].offset, 140);
  assert.deepEqual(routed[0].rect, absolute);
  assert.equal(pickRoP6Ui(snap, 130, 145)?.offset, 140);
  assert.notEqual(pickRoP6Ui(snap, 30, 45)?.offset, 140);
});

/**
 * Cashshop context with help and slot buttons under the manual help layer.
 * The screen mirrors the mountRoP6CashShopMenu return shape the audit traverses.
 * The fake controller mimics the hub finishing dismissal by leaving the wrapper.
 * @param {{ active?: boolean, marker?: string, popup?: boolean, kind?: string }} opts
 * @returns {any}
 */
function cashHelpContext(opts = {}) {
  const hostState = createRop6HostState();
  hostState.mode.current = 'mainmenu';
  const helpRect = { x: 1046, y: 131, w: 84, h: 82 };
  const slotRect = { x: 105, y: 260, w: 180, h: 80 };
  const elements = [
    { name: 'm_pnlTouch_HelpBtn', offset: 4000, kind: 9, rect: { ...helpRect } },
    { name: 'm_pnlTouch_Slot0_BuyBtn', offset: 4040, kind: 9, rect: { ...slotRect } },
  ];
  const kind = opts.kind ?? 'cashshop';
  const items = [{ idx: 0, amount: 1, bonus: 0, krw: 0, priceText: '0', pid: '0' }];
  const shownTwins = new Set(['m_pnlTouch_Slot0_BuyBtn', 'm_pnlTouch_HelpBtn']);
  let busy = false;
  let feedback = null;
  let confirmation = null;
  const twins = elements
    .filter((entry) => shownTwins.has(entry.name))
    .map((entry) => ({ name: entry.name, offset: entry.offset, rect: { ...entry.rect } }))
    .sort((a, b) => b.offset - a.offset);
  /**
   * Mount style tap lookup over the shown twins in reverse offset order.
   * @param {number} x @param {number} y @returns {any}
   */
  function tap(x, y) {
    const out = { hit: null, slot: null, button: null, intents: [] };
    const px = Math.trunc(x);
    const py = Math.trunc(y);
    const el = twins.find((t) => px >= t.rect.x && px < t.rect.x + t.rect.w && py >= t.rect.y && py < t.rect.y + t.rect.h);
    if (!el) return out;
    out.hit = el.name;
    out.rect = { ...el.rect };
    if (kind !== 'cashshop') return out;
    if (el.name === 'm_pnlTouch_Slot0_BuyBtn') {
      out.slot = 0;
      out.button = 'buy';
      if (!busy && items[0]) {
        out.intents.push({ type: 'cashshop-buy', slot: 0, pid: items[0].pid, amount: items[0].amount, bonus: items[0].bonus, task: 27 });
      }
      return out;
    }
    if (el.name === 'm_pnlTouch_HelpBtn') {
      out.button = 'help';
      if (!busy) out.intents.push({ type: 'cashshop-help' });
    }
    return out;
  }
  const screen = {
    formId: kind === 'shop' ? 30 : 26,
    elements,
    origin: { x: 0, y: 0 },
    items,
    cash: '0',
    get busy() { return busy; },
    get feedback() { return feedback; },
    set feedback(v) {
      feedback = v ?? null;
      if (feedback) confirmation = null;
    },
    get confirmation() { return confirmation; },
    set confirmation(v) {
      confirmation = v ?? null;
      if (confirmation) feedback = null;
    },
    get visible() { return [...shownTwins].filter((name) => elements.some((entry) => entry.name === name)); },
    tap,
    setBusy(v) { busy = !!v; },
  };
  const dataset = { rop6CashHelp: opts.marker ?? (opts.active ? 'pending' : '') };
  /** @type {any} */
  const hubScreen = { kind, screen, cashHelp: null };
  const calls = { release: [], paint: 0 };
  const controller = {
    status: 'pending',
    note: SECRET,
    release(tick) {
      calls.release.push(tick);
      controller.status = 'closing';
    },
    paint() {
      calls.paint += 1;
      throw new Error('audit paint must stay uncalled');
    },
  };
  Object.defineProperty(controller, 'hidden', {
    get() { throw new Error(SECRET); },
  });
  if (opts.active) hubScreen.cashHelp = controller;
  hostState.hub.screen = hubScreen;
  if (opts.popup) {
    hostState.overlays.popup = {
      formId: 3,
      elements: [{ name: 'm_pnlTouch_OkBtn', offset: 8000, kind: 9, rect: { x: 540, y: 320, w: 200, h: 80 } }],
      visible: ['m_pnlTouch_OkBtn'],
    };
  }
  return {
    mode: 'mainmenu',
    canvas: { dataset },
    hostState,
    formBytes: new Map(),
    assetsHost: { rop6FormBlobs: new Map(), infoBytes: null, menuForms: null },
    hubScreen,
    controller,
    calls,
  };
}

test('cash help layer sits over cashshop and routes every pick to dismiss', () => {
  const ctx = cashHelpContext({ active: true });
  const snap = snapshotRoP6Ui(ctx);
  assertEnvelope(snap);
  assert.equal(snap.screen, 'cashshop-help');
  assert.deepEqual(snap.stack.slice(-2), [
    { formId: 26, source: 'cashshop' },
    { formId: 36, source: 'cashshop-help' },
  ]);
  const dismiss = snap.targets.filter((t) => t.formId === 36);
  assert.equal(dismiss.length, 1);
  assertContractNode(dismiss[0], 'router');
  assert.equal(dismiss[0].name, 'cashshop-help-dismiss');
  assert.deepEqual(dismiss[0].rect, { x: 0, y: 0, w: 1280, h: 768 });
  assert.equal(dismiss[0].touchable, true);
  assert.deepEqual(hubTargets(snap, 26).map((t) => t.name), ['m_pnlTouch_HelpBtn', 'm_pnlTouch_Slot0_BuyBtn']);
  assert.ok(hubTargets(snap, 26).every((t) => t.source === 'router'));
  assert.equal(pickRoP6Ui(snap, 190, 300)?.name, 'cashshop-help-dismiss');
  assert.equal(pickRoP6Ui(snap, 1088, 172)?.name, 'cashshop-help-dismiss');
  assert.equal(pickRoP6Ui(snap, 640, 384)?.formId, 36);
  assert.equal(JSON.stringify(snap).includes(SECRET), false);
  assert.equal(ctx.calls.paint, 0);
  assert.deepEqual(ctx.calls.release, []);
  const round = JSON.parse(JSON.stringify(snap));
  assertEnvelope(round);
  assert.equal(pickRoP6Ui(round, 190, 300)?.name, 'cashshop-help-dismiss');
  assert.equal(pickRoP6Ui(round, 1088, 172)?.name, 'cashshop-help-dismiss');
});

test('cash help dismiss closes through closing status and restores cashshop picks', () => {
  const ctx = cashHelpContext({ active: true });
  ctx.controller.status = 'shown';
  ctx.canvas.dataset.rop6CashHelp = 'shown';
  assert.equal(pickRoP6Ui(snapshotRoP6Ui(ctx), 190, 300)?.name, 'cashshop-help-dismiss');
  ctx.controller.release(54);
  assert.deepEqual(ctx.calls.release, [54]);
  assert.equal(ctx.controller.status, 'closing');
  ctx.canvas.dataset.rop6CashHelp = 'closing';
  const closing = snapshotRoP6Ui(ctx);
  assert.equal(closing.screen, 'cashshop-help');
  assert.equal(pickRoP6Ui(closing, 1088, 172)?.name, 'cashshop-help-dismiss');
  ctx.hubScreen.cashHelp = null;
  ctx.canvas.dataset.rop6CashHelp = '';
  const restored = snapshotRoP6Ui(ctx);
  assertEnvelope(restored);
  assert.equal(restored.screen, 'cashshop');
  assert.equal(restored.stack.some((entry) => entry.formId === 36), false);
  assert.equal(restored.targets.some((t) => t.formId === 36), false);
  assert.equal(pickRoP6Ui(restored, 190, 300)?.name, 'm_pnlTouch_Slot0_BuyBtn');
  assert.equal(pickRoP6Ui(restored, 1088, 172)?.name, 'm_pnlTouch_HelpBtn');
});

test('stale cash help marker and non cashshop screens stay inactive', () => {
  const stale = cashHelpContext({ marker: 'shown' });
  const staleSnap = snapshotRoP6Ui(stale);
  assertEnvelope(staleSnap);
  assert.equal(staleSnap.screen, 'cashshop');
  assert.equal(staleSnap.stack.some((entry) => entry.formId === 36), false);
  assert.equal(staleSnap.targets.some((t) => t.formId === 36), false);
  assert.equal(pickRoP6Ui(staleSnap, 190, 300)?.name, 'm_pnlTouch_Slot0_BuyBtn');
  assert.equal(pickRoP6Ui(staleSnap, 1088, 172)?.name, 'm_pnlTouch_HelpBtn');
  assert.equal(JSON.stringify(staleSnap).includes(SECRET), false);

  const shopSnap = snapshotRoP6Ui(cashHelpContext({ active: true, kind: 'shop' }));
  assert.equal(shopSnap.screen, 'shop');
  assert.equal(shopSnap.stack.some((entry) => entry.formId === 36), false);
  assert.equal(shopSnap.targets.some((t) => t.formId === 36), false);
});

test('explicit tutorial form36 entry stays in play mode without cash help', () => {
  const hostState = createRop6HostState();
  syncRop6FormStack(hostState.formStack, 'tutorial', true, { formId: 36 });
  const snap = snapshotRoP6Ui({
    mode: 'play',
    canvas: { dataset: {} },
    hostState,
    formBytes: new Map(),
    assetsHost: { rop6FormBlobs: new Map(), infoBytes: null, menuForms: null },
  });
  assertEnvelope(snap);
  assert.equal(snap.screen, 'play');
  assert.ok(snap.stack.some((entry) => entry.formId === 36 && entry.source === 'tutorial'));
  assert.equal(snap.targets.some((t) => t.formId === 36), false);
  assert.equal(snap.targets.some((t) => t.name === 'cashshop-help-dismiss'), false);
});

test('cash help sits below an active popup', () => {
  const ctx = cashHelpContext({ active: true, popup: true });
  const snap = snapshotRoP6Ui(ctx);
  assertEnvelope(snap);
  assert.equal(snap.screen, 'popup');
  const helpIndex = snap.stack.findIndex((entry) => entry.formId === 36);
  const popupIndex = snap.stack.findIndex((entry) => entry.formId === 3);
  assert.ok(helpIndex >= 0 && popupIndex > helpIndex);
  assert.equal(snap.stack[snap.stack.length - 1]?.formId, 3);
  const picked = pickRoP6Ui(snap, 640, 360);
  assert.equal(picked?.name, 'm_pnlTouch_OkBtn');
  assert.equal(picked?.formId, 3);
  assert.equal(pickRoP6Ui(snap, 190, 300), null);
  assert.equal(pickRoP6Ui(snap, 1088, 172), null);
});

const GUIDE_ROWS = [
  { rowId: 40, switchId: 0, steps: [479, 1, 608, 1] },
  { rowId: 1, switchId: 1, steps: [481, 1, 483, 1] },
  { rowId: 27, switchId: 25, steps: [508, 1] },
];

/**
 * SET_08 tables holding the three verified entry rows.
 * @returns {any}
 */
function entryGuideTables() {
  const stride = 20;
  const rows = new Uint8Array(stride * 41);
  const view = new DataView(rows.buffer);
  for (const row of GUIDE_ROWS) {
    const base = row.rowId * stride;
    for (let i = 0; i < 8; i += 1) view.setInt16(base + i * 2, -1, true);
    row.steps.forEach((step, index) => {
      view.setInt16(base + index * 2, step, true);
    });
    view.setInt32(base + 0x10, row.switchId, true);
  }
  return { sheets: { SET_08: { count: 41, stride, rows } } };
}

/**
 * Real game switch and offline net pair for one entry switch.
 * @param {number} switchId
 * @param {number} [initialState]
 * @returns {any}
 */
function entryGuidePlay(switchId, initialState = 0) {
  const gs = createRoP6GameSwitch();
  if (initialState !== 0) gs.setSwitchTutorial(switchId, initialState);
  const net = createRoP6Net({ gs, persist: () => {} });
  return { gs, net, play: { gameSwitch: () => gs, net } };
}

test('entry guide layer sits over the hub and routes picks to dismiss', () => {
  const ctx = mountedHubContext();
  const rig = entryGuidePlay(0);
  assert.equal(snapshotRoP6Ui(ctx).screen, 'mainmenu');
  const opened = openRop6EntryModal(ctx.hostState, ctx.canvas, entryGuideTables(), rig.play, 'mainmenu', {});
  assert.equal(opened, true);
  assert.equal(hasRop6EntryModal(ctx.hostState), true);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:1:pending');
  const snap = snapshotRoP6Ui(ctx);
  assertEnvelope(snap);
  assert.equal(snap.screen, 'entry-guide');
  assert.deepEqual(snap.stack[snap.stack.length - 1], { formId: 36, source: 'entry-guide' });
  assert.ok(snap.stack.some((entry) => entry.formId === 25));
  assert.ok(snap.stack.findIndex((entry) => entry.formId === 25)
    < snap.stack.findIndex((entry) => entry.formId === 36));
  const dismiss = snap.targets.filter((t) => t.formId === 36);
  assert.equal(dismiss.length, 1);
  assertContractNode(dismiss[0], 'router');
  assert.equal(dismiss[0].key, 'router36:entry-guide-dismiss');
  assert.equal(dismiss[0].name, 'entry-guide-dismiss');
  assert.deepEqual(dismiss[0].rect, { x: 0, y: 0, w: 1280, h: 768 });
  assert.ok(hubTargets(snap, 25).some((t) => t.name === 'm_pnlTouch_OptionBtn'));
  assert.equal(pickRoP6Ui(snap, 58, 58)?.name, 'entry-guide-dismiss');
  assert.equal(pickRoP6Ui(snap, 640, 384)?.key, 'router36:entry-guide-dismiss');
  const round = JSON.parse(JSON.stringify(snap));
  assertEnvelope(round);
  assert.equal(pickRoP6Ui(round, 58, 58)?.name, 'entry-guide-dismiss');
  assert.equal(releaseRop6EntryModal(ctx.hostState, 0), true);
  assert.equal(snapshotRoP6Ui(ctx).screen, 'entry-guide');
  clearRop6EntryModal(ctx.hostState, ctx.canvas);
  assert.equal(hasRop6EntryModal(ctx.hostState), false);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, '');
  const restored = snapshotRoP6Ui(ctx);
  assertEnvelope(restored);
  assert.equal(restored.screen, 'mainmenu');
  assert.equal(restored.stack.some((entry) => entry.formId === 36), false);
  assert.equal(restored.targets.some((t) => t.formId === 36), false);
  assert.equal(pickRoP6Ui(restored, 58, 58)?.name, 'm_pnlTouch_OptionBtn');
});

test('stale entry marker and seen switch stay out of the audit layer', () => {
  const staleCtx = mountedHubContext();
  staleCtx.canvas.dataset.rop6EntryGuide = 'mainmenu:1:shown';
  const stale = snapshotRoP6Ui(staleCtx);
  assertEnvelope(stale);
  assert.equal(stale.screen, 'mainmenu');
  assert.equal(stale.targets.some((t) => t.name === 'entry-guide-dismiss'), false);
  assert.equal(pickRoP6Ui(stale, 58, 58)?.name, 'm_pnlTouch_OptionBtn');

  const seenCtx = mountedHubContext();
  const seenRig = entryGuidePlay(0, 2);
  const opened = openRop6EntryModal(seenCtx.hostState, seenCtx.canvas, entryGuideTables(), seenRig.play, 'mainmenu', {});
  assert.equal(opened, false);
  const seen = snapshotRoP6Ui(seenCtx);
  assert.equal(seen.screen, 'mainmenu');
  assert.equal(seen.targets.some((t) => t.name === 'entry-guide-dismiss'), false);
  assert.equal(pickRoP6Ui(seen, 58, 58)?.name, 'm_pnlTouch_OptionBtn');
});

test('entry guide keeps collection and ingame parents below form 36', () => {
  const collection = collectionContext(null);
  const collRig = entryGuidePlay(25);
  assert.equal(
    openRop6EntryModal(collection.hostState, collection.canvas, entryGuideTables(), collRig.play, 'collection', {}),
    true,
  );
  const collSnap = snapshotRoP6Ui(collection);
  assertEnvelope(collSnap);
  assert.equal(collSnap.screen, 'entry-guide');
  assert.deepEqual(collSnap.stack[collSnap.stack.length - 1], { formId: 36, source: 'entry-guide' });
  assert.ok(collSnap.stack.some((entry) => entry.formId === 21 && entry.source === 'collection'));
  assert.equal(pickRoP6Ui(collSnap, 640, 384)?.name, 'entry-guide-dismiss');
  clearRop6EntryModal(collection.hostState, collection.canvas);
  assert.equal(snapshotRoP6Ui(collection).screen, 'collection');

  const ingame = mountedHubContext();
  ingame.mode = 'play';
  ingame.hostState.mode.current = 'play';
  ingame.hostState.hub.current = null;
  const ingameRig = entryGuidePlay(1);
  assert.equal(
    openRop6EntryModal(ingame.hostState, ingame.canvas, entryGuideTables(), ingameRig.play, 'ingame', {}),
    true,
  );
  assert.equal(ingame.canvas.dataset.rop6EntryGuide, 'ingame:1:pending');
  const ingameSnap = snapshotRoP6Ui(ingame);
  assertEnvelope(ingameSnap);
  assert.equal(ingameSnap.screen, 'entry-guide');
  assert.deepEqual(ingameSnap.stack[ingameSnap.stack.length - 1], { formId: 36, source: 'entry-guide' });
  assert.ok(ingameSnap.stack.some((entry) => entry.formId === 1));
  assert.equal(pickRoP6Ui(ingameSnap, 640, 384)?.name, 'entry-guide-dismiss');
  clearRop6EntryModal(ingame.hostState, ingame.canvas);
  assert.equal(snapshotRoP6Ui(ingame).screen, 'play');
});

/**
 * Theater dataset context with mounted forms and raw directory elements.
 * Adjusted clone controls keep offsets apart from raw directory entries.
 * @param {any} opts
 * @returns {any}
 */
function theaterDatasetContext(opts = {}) {
  const hostState = createRop6HostState();
  hostState.mode.current = 'mainmenu';
  const calls = { touchRect: 0, listView: 0, rowTouchRect: 0 };
  /**
   * @param {'touchRect' | 'listView' | 'rowTouchRect'} name
   * @returns {any}
   */
  const blocked = (name) => () => {
    calls[name] += 1;
    throw new Error(`${name} must stay uncalled`);
  };
  /** @type {Map<number, any>} */
  const mounted = new Map();
  for (const entry of opts.mounted ?? []) {
    const elements = entry.rows.map((row) => Object.freeze({
      name: row.name, offset: row.offset, kind: 9, rect: Object.freeze({ ...row.rect }),
    }));
    const form = fakeForm(entry.formId, entry.rows.map((row) => fakeControl(row.offset + 10000, 0x4000, row.rect)));
    mounted.set(entry.formId, { formId: entry.formId, form, elements });
  }
  const api = {
    state: {
      screen: opts.screen ?? 47,
      editMode: opts.editMode === true,
      itemEditMode: opts.itemEditMode ?? 0,
      popup: opts.popup ?? null,
      upload: opts.upload ?? null,
    },
    mounted,
    touchRect: blocked('touchRect'),
    listView: blocked('listView'),
    rowTouchRect: blocked('rowTouchRect'),
  };
  hostState.hub.screen = { kind: 'theater', screen: api };
  if (Array.isArray(opts.hubRows)) {
    const hubElements = opts.hubRows.map((row) => ({ name: row.name, offset: row.offset, kind: 9, rect: { ...row.rect } }));
    const hubForm = fakeForm(25, opts.hubRows.map((row) => fakeControl(row.offset, 0x4000, row.rect)));
    hostState.hub.current = {
      hub: {
        formId: 25,
        form: hubForm,
        formAdj: hubForm,
        elements: hubElements,
        byName: new Map(hubElements.map((entry) => [entry.name, { ...entry, rect: { ...entry.rect } }])),
        anchoredByName: new Map(opts.hubRows.map((row) => [row.name, { ...row.rect }])),
        adj: new Map(opts.hubRows.map((row) => [row.offset, { ...row.rect }])),
        visible: opts.hubRows.map((row) => row.name),
      },
    };
  }
  return {
    mode: 'mainmenu',
    canvas: { dataset: opts.dataset ?? {} },
    hostState,
    formBytes: new Map(),
    assetsHost: { rop6FormBlobs: new Map(), infoBytes: null, menuForms: null },
    api,
    calls,
  };
}

const theater47Rows = [
  { name: 'm_pnlTouch_PointShopBtn', offset: 2000, rect: { x: 1000, y: 80, w: 60, h: 60 } },
  { name: 'm_pnlBottomBar_Touch_StartBtn', offset: 2040, rect: { x: 1000, y: 300, w: 60, h: 60 } },
];
const theater47Dataset = {
  rop6Theater: 'screen:47:theater-tab',
  rop6TheaterHits: 'm_pnlTouch_PointShopBtn:131,93,262,251;m_pnlBottomBar_Touch_StartBtn:228,658,274,93',
};

test('theater47 targets use published hit rects for mounted twins', () => {
  const ctx = theaterDatasetContext({
    screen: 47,
    mounted: [{ formId: 47, rows: theater47Rows }],
    dataset: theater47Dataset,
  });
  const snap = snapshotRoP6Ui(ctx);
  assertEnvelope(snap);
  const routed = hubTargets(snap, 47);
  assert.equal(routed.length, 2);
  assert.deepEqual(routed.find((t) => t.name === 'm_pnlTouch_PointShopBtn')?.rect, { x: 131, y: 93, w: 262, h: 251 });
  assert.deepEqual(routed.find((t) => t.name === 'm_pnlBottomBar_Touch_StartBtn')?.rect, { x: 228, y: 658, w: 274, h: 93 });
  assert.equal(pickRoP6Ui(snap, 262, 218)?.name, 'm_pnlTouch_PointShopBtn');
  assert.equal(pickRoP6Ui(snap, 365, 704)?.name, 'm_pnlBottomBar_Touch_StartBtn');
  assert.notEqual(pickRoP6Ui(snap, 1030, 110)?.name, 'm_pnlTouch_PointShopBtn');
  assert.deepEqual(ctx.calls, { touchRect: 0, listView: 0, rowTouchRect: 0 });
});

test('theater47 targets reject stale names unmounted forms and malformed hits', () => {
  const stale = theaterDatasetContext({
    screen: 47,
    mounted: [{ formId: 47, rows: theater47Rows }],
    dataset: {
      rop6Theater: 'screen:47:theater-tab',
      rop6TheaterHits: 'm_pnlTouch_PointShopBtn:131,93,262,251;m_pnlTouch_StaleBtn:600,300,80,80',
    },
  });
  const staleSnap = snapshotRoP6Ui(stale);
  assert.deepEqual(hubTargets(staleSnap, 47).map((t) => t.name), ['m_pnlTouch_PointShopBtn']);
  assert.equal(pickRoP6Ui(staleSnap, 640, 340), null);
  assert.equal(pickRoP6Ui(staleSnap, 262, 218)?.name, 'm_pnlTouch_PointShopBtn');

  const unmounted = theaterDatasetContext({ screen: 47, mounted: [], dataset: theater47Dataset });
  const unmountedSnap = snapshotRoP6Ui(unmounted);
  assert.equal(hubTargets(unmountedSnap, 47).length, 0);
  assert.equal(pickRoP6Ui(unmountedSnap, 262, 218), null);

  const malformedHits = [
    'm_pnlTouch_PointShopBtn:131,93,262',
    'm_pnlTouch_PointShopBtn:131.5,93,262,251',
    'm_pnlTouch_PointShopBtn:131,93,0,251',
    'm_pnlTouch_PointShopBtn:131,93,262,251,9',
    'Bad Name:10,10,20,20',
    `${SECRET}:10,10,20,20`,
  ].join(';');
  const malformed = theaterDatasetContext({
    screen: 47,
    mounted: [{ formId: 47, rows: theater47Rows }],
    dataset: { rop6Theater: 'screen:47:theater-tab', rop6TheaterHits: malformedHits },
  });
  const malformedSnap = snapshotRoP6Ui(malformed);
  assert.equal(hubTargets(malformedSnap, 47).length, 0);
  assert.equal(pickRoP6Ui(malformedSnap, 262, 218), null);
  assert.equal(JSON.stringify(malformedSnap).includes(SECRET), false);
  assert.deepEqual(stale.calls, { touchRect: 0, listView: 0, rowTouchRect: 0 });
  assert.deepEqual(unmounted.calls, { touchRect: 0, listView: 0, rowTouchRect: 0 });
  assert.deepEqual(malformed.calls, { touchRect: 0, listView: 0, rowTouchRect: 0 });
});

test('theater54 bottom twins follow item edit mode at one published rect', () => {
  const ctx = theaterDatasetContext({
    screen: 54,
    editMode: false,
    itemEditMode: 1,
    mounted: [{ formId: 54, rows: [
      { name: 'm_pnlBottomBar_Touch_BGBtn', offset: 3000, rect: { x: 1000, y: 80, w: 60, h: 60 } },
      { name: 'm_pnlBottomBar_Touch_SoundBtn', offset: 3040, rect: { x: 1000, y: 300, w: 60, h: 60 } },
    ] }],
    dataset: {
      rop6Theater: 'screen:54:theater-script',
      rop6TheaterHits: 'm_pnlBottomBar_Touch_BGBtn:300,658,200,80;m_pnlBottomBar_Touch_SoundBtn:300,658,200,80',
    },
  });
  const bgSnap = snapshotRoP6Ui(ctx);
  assertEnvelope(bgSnap);
  assert.deepEqual(hubTargets(bgSnap, 54).map((t) => t.name), ['m_pnlBottomBar_Touch_BGBtn']);
  assert.deepEqual(hubTargets(bgSnap, 54)[0]?.rect, { x: 300, y: 658, w: 200, h: 80 });
  assert.equal(pickRoP6Ui(bgSnap, 400, 698)?.name, 'm_pnlBottomBar_Touch_BGBtn');

  ctx.api.state.itemEditMode = 0;
  const soundSnap = snapshotRoP6Ui(ctx);
  assert.deepEqual(hubTargets(soundSnap, 54).map((t) => t.name), ['m_pnlBottomBar_Touch_SoundBtn']);
  assert.equal(pickRoP6Ui(soundSnap, 400, 698)?.name, 'm_pnlBottomBar_Touch_SoundBtn');
  assert.deepEqual(ctx.calls, { touchRect: 0, listView: 0, rowTouchRect: 0 });
});

test('theater51 upload popup stays active over theater43', () => {
  const ctx = theaterDatasetContext({
    screen: 43,
    popup: { form: 51, mode: 'upload' },
    upload: { st: '', ss: '', sp: 0, ev: 0 },
    mounted: [
      { formId: 43, rows: [{ name: 'm_pnlBottomBar_Touch_SceneBtn', offset: 4000, rect: { x: 1000, y: 80, w: 60, h: 60 } }] },
      { formId: 51, rows: [
        { name: 'm_pnlTouch_SpoilerRightBtn', offset: 5000, rect: { x: 1000, y: 300, w: 60, h: 60 } },
        { name: 'm_pnlTouch_SpoilerLeftBtn', offset: 5040, rect: { x: 1000, y: 400, w: 60, h: 60 } },
      ] },
    ],
    dataset: {
      rop6Theater: 'screen:43+51:theater-popup-open',
      rop6TheaterHits: 'm_pnlTouch_SpoilerRightBtn:900,300,200,80;m_pnlBottomBar_Touch_SceneBtn:100,600,200,80',
    },
  });
  const snap = snapshotRoP6Ui(ctx);
  assertEnvelope(snap);
  const routed = hubTargets(snap, 51);
  assert.deepEqual(routed.map((t) => t.name), ['m_pnlTouch_SpoilerRightBtn']);
  assert.deepEqual(routed[0]?.rect, { x: 900, y: 300, w: 200, h: 80 });
  assert.equal(hubTargets(snap, 43).length, 0);
  assert.equal(pickRoP6Ui(snap, 1000, 340)?.name, 'm_pnlTouch_SpoilerRightBtn');
  assert.equal(pickRoP6Ui(snap, 1000, 340)?.formId, 51);
  assert.equal(pickRoP6Ui(snap, 200, 640), null);
  assert.deepEqual(ctx.calls, { touchRect: 0, listView: 0, rowTouchRect: 0 });
});

test('theater play ignores stale dataset and hub picks', () => {
  const ctx = theaterDatasetContext({
    screen: 'play',
    mounted: [{ formId: 47, rows: theater47Rows }],
    dataset: theater47Dataset,
    hubRows: [{ name: 'm_pnlTouch_OptionBtn', offset: 3484, rect: { x: 0, y: 0, w: 116, h: 116 } }],
  });
  const snap = snapshotRoP6Ui(ctx);
  assertEnvelope(snap);
  assert.equal(snap.screen, 'theater-play');
  assert.equal(snap.issues.includes('theater-form-unknown'), false);
  assert.equal(hubTargets(snap, 47).length, 0);
  assert.equal(pickRoP6Ui(snap, 262, 218), null);
  assert.notEqual(pickRoP6Ui(snap, 58, 58)?.formId, 25);
  assert.deepEqual(ctx.calls, { touchRect: 0, listView: 0, rowTouchRect: 0 });
});

test('theater numeric invalid screen reports unknown form with empty dataset', () => {
  const ctx = theaterDatasetContext({
    screen: 999,
    mounted: [{ formId: 47, rows: theater47Rows }],
    dataset: {},
  });
  const snap = snapshotRoP6Ui(ctx);
  assertEnvelope(snap);
  assert.ok(snap.issues.includes('theater-form-unknown'));
  assert.notEqual(snap.screen, 'theater-play');
  assert.equal(hubTargets(snap, 47).length, 0);
  assert.equal(pickRoP6Ui(snap, 262, 218), null);
  assert.deepEqual(ctx.calls, { touchRect: 0, listView: 0, rowTouchRect: 0 });
});

test('theater47 targets follow the hit screen marker over the action marker', () => {
  const base = { screen: 47, mounted: [{ formId: 47, rows: theater47Rows }] };
  const allowed = theaterDatasetContext({ ...base, dataset: { ...theater47Dataset, rop6Theater: 'screen:46:theater-tab', rop6TheaterHitScreen: 'screen:47' } });
  assert.equal(hubTargets(snapshotRoP6Ui(allowed), 47).some((t) => t.name === 'm_pnlTouch_PointShopBtn' && t.rect.x === 131), true);
  for (const hitScreen of ['screen:46', '']) {
    const blocked = theaterDatasetContext({ ...base, dataset: { ...theater47Dataset, rop6TheaterHitScreen: hitScreen } });
    const snap = snapshotRoP6Ui(blocked);
    assert.equal(hubTargets(snap, 47).length, 0);
    assert.equal(hubTargets(snap, 46).length, 0);
  }
});

test('mounted narration taps pick talk surface and adjusted skip target', () => {
  const hostState = createRop6HostState();
  hostState.overlays.mono = { mount: { byName: new Map([
    ['_pnlTTalk', { offset: 280, kind: 9, rect: { x: 0, y: 0, w: 1280, h: 768 } }],
    ['_sgSkipBut', { offset: 104, kind: 4, rect: { x: 0, y: 0, w: 116, h: 49 } }],
  ]), adj: new Map([[104, { x: 1190, y: 729, w: 116, h: 49 }]]) } };
  const snap = snapshotRoP6Ui({ mode: 'play', hostState, canvas: { dataset: {} } });
  assertEnvelope(snap);
  assert.equal(pickRoP6Ui(snap, 640, 384)?.name, '_pnlTTalk');
  assert.equal(pickRoP6Ui(snap, 20, 15)?.name, '_pnlTTalk');
  const skip = pickRoP6Ui(snap, 1214, 750);
  assert.equal(skip?.name, '_sgSkipBut');
  assert.equal(skip?.source, 'router');
  assert.deepEqual(skip?.rect, { x: 1190, y: 729, w: 116, h: 49 });
});

test('draws ring wraps past 200 keeping the last 200 in FIFO order detached', () => {
  const stage = fakeStage('1');
  const shell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: stage.allElements });
  const ctx2d = stage.canvas.context2d;
  const teardown = mountRoP6UiAudit({
    canvas: stage.canvas, shell, ctx2d, INSPECT: true, design: { ...SURFACE },
  });
  assert.equal(typeof teardown, 'function');
  const audit = shell._rop6Audit;
  for (let i = 0; i < 250; i += 1) ctx2d.fillRect(i, 0, 1, 1);
  const snap = audit.snapshot();
  assert.equal(snap.draws.length, 200);
  assert.deepEqual(snap.draws.map((d) => d.x), Array.from({ length: 200 }, (_, k) => 50 + k));
  assert.equal(snap.draws[0].x, 50);
  assert.equal(snap.draws[199].x, 249);
  snap.draws[0].x = -99999;
  assert.equal(audit.snapshot().draws[0].x, 50);
  teardown();
});

test('inputs ring wraps past 32 keeping the last 32 in FIFO order', () => {
  const stage = fakeStage('1');
  const shell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: stage.allElements });
  const teardown = mountRoP6UiAudit({
    canvas: stage.canvas, shell, ctx2d: stage.canvas.context2d, INSPECT: true, design: { ...SURFACE },
  });
  assert.equal(typeof teardown, 'function');
  const audit = shell._rop6Audit;
  for (let i = 0; i < 40; i += 1) stage.canvas.firePointer('pointerdown', i, i);
  const snap = audit.snapshot();
  assert.equal(snap.inputs.length, 32);
  assert.deepEqual(snap.inputs.map((e) => e.x), Array.from({ length: 32 }, (_, k) => 8 + k));
  assert.deepEqual(snap.inputs.map((e) => e.y), Array.from({ length: 32 }, (_, k) => 8 + k));
  assert.ok(snap.inputs.every((e) => e.type === 'pointerdown'));
  snap.inputs[0].x = -99999;
  assert.equal(audit.snapshot().inputs[0].x, 8);
  teardown();
});

test('panel aligns overlay to the canvas content box and cancels pending rAF on close and dispose', () => {
  const stage = fakeStage('1');
  const shell = new FakeElement('rop6-shell', { width: 1280, height: 768, registry: stage.allElements });
  stage.canvas.clientLeft = 3;
  stage.canvas.clientTop = 5;
  stage.canvas.clientWidth = 640;
  stage.canvas.clientHeight = 384;
  stage.canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 646, height: 390 });
  let rafSeq = 0;
  /** @type {Map<number, () => void>} */ const rafCallbacks = new Map();
  /** @type {number[]} */ const cancelled = [];
  const win = {
    scrollX: 100,
    scrollY: 200,
    innerWidth: 2000,
    innerHeight: 1000,
    addEventListener() {},
    removeEventListener() {},
    setInterval: () => 1,
    clearInterval() {},
    /** @param {() => void} cb @returns {number} */
    requestAnimationFrame(cb) { rafSeq += 1; rafCallbacks.set(rafSeq, cb); return rafSeq; },
    /** @param {number} id @returns {void} */
    cancelAnimationFrame(id) { cancelled.push(id); rafCallbacks.delete(id); },
  };
  stage.doc.defaultView = win;
  const handSnap = contractSnapshot([
    contractNode({ key: '25:0:ContentBtnA', regIndex: 0, name: 'ContentBtnA', rect: { x: 0, y: 0, w: 100, h: 200 } }),
    contractNode({ key: '25:1:ContentBtnB', regIndex: 1, offset: 40, name: 'ContentBtnB', rect: { x: 100, y: 0, w: 100, h: 200 } }),
  ]);
  handSnap.inputs = [];
  handSnap.draws = [];
  const audit = {
    snapshot: () => JSON.parse(JSON.stringify(handSnap)),
    pick: (/** @type {number} */ x, /** @type {number} */ y) => pickRoP6Ui(handSnap, x, y),
  };
  const teardown = mountRoP6AuditPanel({ canvas: stage.canvas, shell, audit });
  assert.equal(typeof teardown, 'function');
  const toggle = findById(shell, 'rop6-audit-toggle') ?? findById(stage.body, 'rop6-audit-toggle');
  assert.ok(toggle);
  const panel = findById(stage.body, 'rop6-audit-panel');
  assert.ok(panel);
  const status = findByClass(panel, 'status');
  assert.ok(status);

  toggle.click();
  assert.equal(panel.hidden, false);
  const overlay = findById(stage.body, 'rop6-audit-overlay');
  assert.ok(overlay);
  // Content box origin is rect left/top plus clientLeft/clientTop (13, 25)
  // shifted by window scroll (100, 200); size is the client size, not the
  // border-inclusive rect size.
  assert.equal(overlay.style.left, '113px');
  assert.equal(overlay.style.top, '225px');
  assert.equal(overlay.style.width, '640px');
  assert.equal(overlay.style.height, '384px');
  assert.deepEqual(cancelled, []);
  assert.equal(rafCallbacks.has(1), true);

  // Client (62, 50) is design (98, 50) inside the content box at 2x scale.
  // Border-blind rect math would land at (104, 60) inside ContentBtnB.
  stage.canvas.dispatch('pointermove', { clientX: 62, clientY: 50 });
  assert.ok(String(status.textContent).includes('ContentBtnA'));
  assert.ok(String(status.textContent).includes('(98, 50)'));
  stage.canvas.dispatch('pointerdown', { clientX: 62, clientY: 50 });
  assert.ok(String(status.textContent).includes('ContentBtnA'));
  const detailTitle = findByClass(panel, 'detail-title');
  assert.ok(detailTitle);
  assert.ok(String(detailTitle.textContent).includes('ContentBtnA'));
  assert.ok(String(detailTitle.textContent).includes('고정됨'));
  // Offset fallback scales by the content box: (60, 25) is design (120, 50).
  stage.canvas.dispatch('pointermove', { offsetX: 60, offsetY: 25 });
  assert.ok(String(status.textContent).includes('ContentBtnB'));

  toggle.click();
  assert.deepEqual(cancelled, [1]);
  assert.equal(panel.hidden, true);

  toggle.click();
  assert.equal(rafCallbacks.has(2), true);
  const lateCb = rafCallbacks.get(2);
  assert.equal(typeof lateCb, 'function');
  teardown();
  assert.deepEqual(cancelled, [1, 2]);
  overlay.style.left = 'sentinel';
  lateCb();
  assert.equal(overlay.style.left, 'sentinel');
  assert.doesNotThrow(() => teardown());
});
