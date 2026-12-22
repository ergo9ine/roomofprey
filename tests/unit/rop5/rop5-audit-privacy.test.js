// @ts-check
/**
 * RoP5 UI audit mount privacy/lifecycle: only `dataset.inspect === '1'`
 * exposes the audit, draw ops/picks are whitelisted to numeric geometry
 * (no text/wrapped lines/values/nested fields), pointer history keeps
 * only the pick key in border-adjusted design coordinates, snapshots
 * are detached, and dispose releases listeners, timers, and the slot.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { mountRoP5UiAudit, sanitizeRoP5DrawOp } from '../../../src/packs/rop5/host/ui-audit-mount.js';
import { mountRoP5AuditPanel } from '../../../src/packs/rop5/host/ui-audit-panel.js';
import { FakeElement } from '../../helpers/dom-canvas-stub.js';

/** @param {any} [o] @returns {any} */
function ctrl(o = {}) {
  return {
    kind: o.kind ?? 4,
    kindName: o.kindName ?? 'Ctrl',
    regIndex: o.regIndex ?? null,
    rect: o.rect ?? { x: 0, y: 0, w: 10, h: 10 },
    clip: null,
    children: o.children ?? [],
    touchable: o.touchable ?? true,
    activeChildIndex: 0,
    ...(o.extra ?? {}),
  };
}
/** Tiny canvas/shell/state fixture; doc has no body so the panel stays a no-op in Node. @param {string} [inspect] @returns {any} */
function fixture(inspect = '1') {
  let screen = 'title';
  const doc = { documentElement: { dataset: { inspect } } };
  /** @type {Map<string, any>} */ const listeners = new Map();
  const canvas = {
    ownerDocument: doc,
    dataset: {},
    clientWidth: 480,
    clientHeight: 320,
    clientLeft: 2,
    clientTop: 3,
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 484, height: 326 }),
    /** @param {string} type @param {any} handler @param {any} opts @returns {void} */
    addEventListener(type, handler, opts) { listeners.set(type, { handler, opts }); },
    /** @param {string} type @param {any} handler @returns {void} */
    removeEventListener(type, handler) {
      const cur = listeners.get(type);
      if (cur?.handler === handler) listeners.delete(type);
    },
    /** @param {string} type @param {any} event @returns {void} */
    dispatch(type, event) { listeners.get(type)?.handler(event); },
  };
  const button = ctrl({
    kindName: 'Btn', regIndex: 2, rect: { x: 120, y: 120, w: 80, h: 40 },
    extra: { text: 'SECRET-TEXT', value: 99, nested: { secret: 1 } },
  });
  const panel = ctrl({
    kind: 8, kindName: 'Panel', regIndex: 1, touchable: false,
    rect: { x: 100, y: 100, w: 200, h: 100 }, children: [button],
  });
  const form = { formId: 43, roots: [panel], children: [] };
  const state = {
    designSurface: { width: 960, height: 640 },
    canvas,
    doc,
    cflUi: { visibleForms: () => [form] },
    router: { stackOf: () => [{ formId: 43, screen }], rowsOf: () => [] },
  };
  return { state, canvas, shell: {}, listeners, setScreen: (/** @type {string} */ s) => { screen = s; } };
}
/** @returns {Promise<void>} */
function tick() { return new Promise((resolve) => { setTimeout(resolve, 0); }); }
// Design (160,140) through rect(100,50)+border(2,3) at half scale.
const DESIGN_EVENT = { clientX: 182, clientY: 123, timeStamp: 42 };

test('gate: dataset.inspect !== "1" mounts nothing, even with inspect options', () => {
  const fx = fixture('0');
  fx.state.options = { inspect: true };
  assert.equal(mountRoP5UiAudit({ state: fx.state, canvas: fx.canvas, shell: fx.shell }), null);
  assert.equal(fx.shell._rop5Audit, undefined);
  assert.equal(fx.listeners.size, 0);
});

test('privacy: draw ops keep only numeric whitelist and stay detached', () => {
  const fx = fixture();
  const mounted = mountRoP5UiAudit({ state: fx.state, canvas: fx.canvas, shell: fx.shell });
  assert.ok(mounted);
  assert.deepEqual(Object.keys(mounted).sort(), ['dispose', 'recordDraw']);
  const op = {
    kind: 'text', formId: 43, regIndex: 14, setNo: 9, imgNo: 10, baseImg: 11, dataIdx: 12,
    cutIdx: 13, alpha: 200, x: 5, y: 6, w: 7, h: 8,
    box: [10, 20, 30, 40], clip: [0, 0, 960, 640], srcRect: [1, 2, 3, 4],
    text: 'SECRET-TEXT', wrappedLines: ['SECRET-LINE'], value: 12345, color: '#fff',
    custom: 'SECRET', nested: { text: 'SECRET' },
  };
  try {
    assert.deepEqual(sanitizeRoP5DrawOp(op), {
      kind: 'text', formId: 43, regIndex: 14, setNo: 9, imgNo: 10, baseImg: 11, dataIdx: 12,
      cutIdx: 13, alpha: 200, x: 5, y: 6, w: 7, h: 8, box: [10, 20, 30, 40], clip: [0, 0, 960, 640], srcRect: [1, 2, 3, 4],
    });
    mounted.recordDraw(op);
    mounted.recordDraw({ kind: 'bogusSECRET', value: 1, text: 'SECRET' });
    op.box[0] = 999;
    op.nested.text = 'MUTATED';
    const audit = fx.shell._rop5Audit;
    const snap = audit.snapshot();
    assert.equal(snap.draws.length, 1);
    assert.equal(snap.draws[0].box[0], 10);
    const json = JSON.stringify(snap);
    assert.ok(!json.includes('SECRET'));
    assert.ok(!json.includes('MUTATED'));
    assert.ok(!json.includes('wrappedLines'));
    snap.draws[0].box[0] = 777;
    assert.equal(audit.snapshot().draws[0].box[0], 10);
  } finally {
    mounted.dispose();
  }
  assert.equal(fx.shell._rop5Audit, undefined);
});

test('pointer history: border-adjusted design coords, pickKey only, screen before/after, last 32', async () => {
  const fx = fixture();
  const mounted = mountRoP5UiAudit({ state: fx.state, canvas: fx.canvas, shell: fx.shell });
  assert.ok(mounted);
  try {
    const audit = fx.shell._rop5Audit;
    assert.equal(fx.listeners.get('pointerdown')?.opts?.capture, true);
    assert.equal(fx.listeners.get('pointerup')?.opts?.capture, true);
    fx.canvas.dispatch('pointerdown', { ...DESIGN_EVENT });
    const before = audit.snapshot().inputs;
    assert.equal(before.length, 1);
    assert.equal(before[0].screenAfter, null);
    fx.setScreen('options');
    await tick();
    const first = audit.snapshot().inputs[0];
    assert.deepEqual(
      { type: first.type, x: first.x, y: first.y, pickKey: first.pickKey, screenBefore: first.screenBefore, screenAfter: first.screenAfter, t: first.t },
      { type: 'pointerdown', x: 160, y: 140, pickKey: 'f43#0/r2', screenBefore: 'title', screenAfter: 'options', t: 42 },
    );
    assert.equal('pick' in first, false);
    for (let i = 0; i < 40; i += 1) fx.canvas.dispatch('pointerup', { ...DESIGN_EVENT, timeStamp: 100 + i });
    await tick();
    const inputs = audit.snapshot().inputs;
    assert.equal(inputs.length, 32);
    assert.equal(inputs[0].seq, 10);
    assert.equal(inputs[inputs.length - 1].seq, 41);
    assert.equal(inputs[inputs.length - 1].type, 'pointerup');
  } finally {
    mounted.dispose();
  }
});

test('detached snapshot/pick, and dispose releases listeners, timers, and the shell slot', async () => {
  const fx = fixture();
  const mounted = mountRoP5UiAudit({ state: fx.state, canvas: fx.canvas, shell: fx.shell });
  assert.ok(mounted);
  const audit = fx.shell._rop5Audit;
  const snap1 = audit.snapshot();
  assert.equal(snap1.nodes.length, 2);
  snap1.nodes[0].rect.x = 9999;
  snap1.nodes.push({ key: 'fake' });
  const snap2 = audit.snapshot();
  assert.equal(snap2.nodes.length, 2);
  assert.equal(snap2.nodes[0].rect.x, 100);
  const picked = audit.pick(160, 140);
  assert.equal(picked.key, 'f43#0/r2');
  assert.deepEqual(picked.rect, { x: 120, y: 120, w: 80, h: 40 });
  assert.equal('text' in picked, false);
  assert.equal('value' in picked, false);
  assert.equal('nested' in picked, false);
  picked.rect.x = 0;
  assert.equal(audit.pick(160, 140).rect.x, 120);

  fx.canvas.dispatch('pointerdown', { ...DESIGN_EVENT });
  mounted.dispose();
  mounted.dispose();
  assert.equal(fx.shell._rop5Audit, undefined);
  assert.equal(fx.listeners.size, 0);
  fx.setScreen('options');
  await tick();
  // Timer was released on dispose: screenAfter stays unobserved (null).
  assert.equal(audit.snapshot().inputs[0].screenAfter, null);
  mounted.recordDraw({ kind: 'rect', formId: 43, box: [1, 2, 3, 4] });
  assert.equal(audit.snapshot().draws.length, 0);
  fx.canvas.dispatch('pointerdown', { ...DESIGN_EVENT });
  assert.equal(audit.snapshot().inputs.length, 1);
});

/** Shared fake element plus insertBefore/classList behaviour the panel expects. */
class PanelElement extends FakeElement {
  /** @returns {any} */
  get classList() { return { add() {}, remove() {}, toggle() {}, contains() { return false; } }; }
  /** @param {any} node @param {any} ref @returns {any} */
  insertBefore(node, ref) {
    const at = this.children.indexOf(ref);
    node.parentNode = this;
    if (at < 0) this.children.push(node);
    else this.children.splice(at, 0, node);
    return node;
  }
}

/**
 * Minimal mock DOM stage for the panel: bordered #game canvas, queued rAF win.
 * @param {string | undefined} inspect dataset.inspect marker (undefined = absent)
 * @returns {any}
 */
function panelStage(inspect) {
  /** @type {Map<number, any>} */ const pending = new Map();
  /** @type {number[]} */ const cancelled = [];
  /** @type {Map<string, any[]>} */ const winListeners = new Map();
  let nextId = 0;
  const win = {
    scrollX: 0, scrollY: 0, visualViewport: null,
    /** @param {string} type @param {any} fn @returns {void} */
    addEventListener(type, fn) {
      const arr = winListeners.get(type) ?? [];
      arr.push(fn); winListeners.set(type, arr);
    },
    /** @param {any} cb @returns {number} */
    requestAnimationFrame(cb) { nextId += 1; pending.set(nextId, cb); return nextId; },
    /** @param {number} id @returns {void} */
    cancelAnimationFrame(id) { cancelled.push(id); pending.delete(id); },
  };
  const head = new PanelElement('head');
  const body = new PanelElement('body');
  const doc = {
    documentElement: { dataset: inspect === undefined ? {} : { inspect } },
    head, body, defaultView: win,
    /** @param {string} tag @returns {any} */
    createElement(tag) { return new PanelElement(tag); },
    /** @param {any} _ns @param {string} tag @returns {any} */
    createElementNS(_ns, tag) { return new PanelElement(tag); },
  };
  const canvas = new PanelElement('canvas');
  Object.assign(canvas, {
    ownerDocument: doc, width: 960, height: 640,
    clientLeft: 1, clientTop: 1, clientWidth: 718, clientHeight: 478,
  });
  canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 720, height: 480, x: 10, y: 20, right: 730, bottom: 500 });
  /** @returns {void} */
  const flushRaf = () => {
    const cbs = [...pending.values()];
    pending.clear();
    for (const cb of cbs) cb();
  };
  return { doc, canvas, head, body, win, pending, cancelled, flushRaf };
}

/** Depth-first search over mock children. @param {any} root @param {(el: any) => boolean} pred @returns {any} */
function findDeep(root, pred) {
  if (!root || typeof root !== 'object') return null;
  if (pred(root)) return root;
  for (const child of root.children ?? []) {
    const hit = findDeep(child, pred);
    if (hit) return hit;
  }
  return null;
}

/** @param {any} root @param {string} id @returns {any} */
function findById(root, id) { return findDeep(root, (el) => el.id === id); }

/** @param {any} root @param {string} cls @returns {any} */
function findByClass(root, cls) { return findDeep(root, (el) => el.className === cls); }

/** @returns {any} fresh minimal panel snapshot (960x640 surface, no nodes) */
function panelSnapshot() {
  return { version: 1, surface: { width: 960, height: 640 }, screen: 'title', stack: [], nodes: [], targets: [], issues: [], inputs: [], draws: [], runtime: {} };
}

test('draws ring: bounded FIFO wrap-around stays detached', () => {
  const fx = fixture();
  const mounted = mountRoP5UiAudit({ state: fx.state, canvas: fx.canvas, shell: fx.shell });
  assert.ok(mounted);
  try {
    for (let i = 0; i < 255; i += 1) mounted.recordDraw({ kind: 'rect', formId: i, box: [i, 0, 10, 10] });
    const audit = fx.shell._rop5Audit;
    const snap = audit.snapshot();
    assert.equal(snap.draws.length, 200);
    assert.equal(snap.draws[0].formId, 55);
    assert.equal(snap.draws[0].box[0], 55);
    assert.equal(snap.draws[199].formId, 254);
    assert.equal(snap.draws[199].box[0], 254);
    for (let i = 0; i < snap.draws.length; i += 1) assert.equal(snap.draws[i].formId, 55 + i);
    snap.draws[0].formId = -1;
    snap.draws[0].box[0] = -1;
    snap.draws[199].formId = -1;
    const again = audit.snapshot();
    assert.equal(again.draws[0].formId, 55);
    assert.equal(again.draws[0].box[0], 55);
    assert.equal(again.draws[199].formId, 254);
  } finally {
    mounted.dispose();
  }
});

test('panel guard: mountRoP5AuditPanel is a no-op without dataset.inspect === "1"', () => {
  for (const inspect of [undefined, '0']) {
    const stage = panelStage(inspect);
    const dispose = mountRoP5AuditPanel({ canvas: stage.canvas, shell: {}, audit: { snapshot: () => panelSnapshot() } });
    assert.equal(typeof dispose, 'function');
    assert.equal(stage.body.children.length, 0);
    assert.equal(stage.head.children.length, 0);
    dispose();
    assert.equal(stage.body.children.length, 0);
    assert.equal(stage.head.children.length, 0);
  }
});

test('panel content-box alignment, pointer projection, and rAF cancellation on dispose', () => {
  const g = /** @type {any} */ (globalThis);
  const prevResizeObserver = g.ResizeObserver;
  const prevURL = g.URL;
  try {
    g.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    g.URL = class extends prevURL {
      static createObjectURL() { return 'blob:panel-test'; }
      static revokeObjectURL() {}
    };
    const stage = panelStage('1');
    const audit = { snapshot: () => panelSnapshot(), pick: () => null };
    const dispose = mountRoP5AuditPanel({ canvas: stage.canvas, shell: {}, audit });
    const overlay = findById(stage.body, 'rop5-audit-overlay');
    const panel = findById(stage.body, 'rop5-audit-panel');
    const toggle = findByClass(panel, 'rop5-audit-toggle');
    assert.ok(overlay && panel && toggle);
    toggle.click();
    stage.flushRaf();
    assert.equal(overlay.style.left, '11px');
    assert.equal(overlay.style.top, '21px');
    assert.equal(overlay.style.width, '718px');
    assert.equal(overlay.style.height, '478px');
    stage.canvas.dispatch('pointermove', { clientX: 11 + 359, clientY: 21 + 239 });
    const status = findByClass(panel, 'status');
    assert.ok(status);
    assert.match(String(status.textContent), /\(480, 320\)/);
    dispose();
    const dispose2 = mountRoP5AuditPanel({ canvas: stage.canvas, shell: {}, audit });
    const overlay2 = findById(stage.body, 'rop5-audit-overlay');
    const handles = [...stage.pending.keys()];
    assert.ok(overlay2);
    assert.equal(handles.length, 1);
    dispose2();
    assert.ok(stage.cancelled.includes(handles[0]));
    assert.equal(stage.pending.has(handles[0]), false);
    stage.flushRaf();
    assert.equal(overlay2.style.left, undefined);
  } finally {
    if (prevResizeObserver === undefined) delete g.ResizeObserver;
    else g.ResizeObserver = prevResizeObserver;
    if (prevURL === undefined) delete g.URL;
    else g.URL = prevURL;
  }
});
