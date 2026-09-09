/** Native menu host-repair regressions (bounded, labeled fixtures only).
 *
 * Covers the actual consumer seams changed by the host repair, with no
 * shipped mutable test APIs and no earned-story claims:
 * - audio seam: percent 0..100 normalizes once to owner level 0..5.
 * - acquisition keys: raw Enter/Space confirm even over a focused button.
 * - timer resume: any modal owner blocks the central resume boundary.
 * - reader readiness: strict paint-identity numbers reject missing fields
 *   before Number conversion and require a committed sequence.
 * - acquisition controls: a retired/replaced OK never acknowledges.
 * - title stage: a suspended (leaf-owned) stage handles/stops nothing.
 * - notice compositor: the common notice op paints on tab4, not just tab0.
 *
 * Synthetic inventory/profile/timing fixtures below are labeled as such;
 * they are host/input/persistence/async regression fixtures, never earned
 * story proof.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { strictPaintNum } from './headless/helpers.mjs';
import {
  describeAcquisitionDraw,
  mountNativeAcquisitionLayer,
} from '../src/ui/native-acquisition.js';
import { describeNativeMenuDraw } from '../src/render/native-menu.js';
import {
  createNativeTitleMenu,
  mountNativeTitleMenu,
} from '../src/ui/native-title-menu.js';

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};
async function importApp(storage) {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  globalThis.localStorage = storage;
  return import('../src/app.js');
}

test('audio seam normalizes percent 0..100 to level 0..5 (volume100 valid)', async () => {
  const app = await importApp(memoryStorage());
  assert.equal(app.volumeLevelFromPercent(0), 0);
  assert.equal(app.volumeLevelFromPercent(20), 1);
  assert.equal(app.volumeLevelFromPercent(40), 2);
  assert.equal(app.volumeLevelFromPercent(60), 3);
  assert.equal(app.volumeLevelFromPercent(80), 4);
  assert.equal(app.volumeLevelFromPercent(100), 5);
  assert.throws(() => app.volumeLevelFromPercent(NaN), /finite/);
  assert.throws(() => app.volumeLevelFromPercent(Infinity), /finite/);
});

test('acquisition confirm keys fire even over a focused underlying button', async () => {
  const app = await importApp(memoryStorage());
  assert.equal(app.isAcquisitionConfirmEvent({ key: 'Enter', code: 'Enter' }), true);
  assert.equal(app.isAcquisitionConfirmEvent({ key: ' ', code: 'Space' }), true);
  assert.equal(app.isAcquisitionConfirmEvent({ key: 'Enter', code: 'Wrong' }), true);
  assert.equal(app.isAcquisitionConfirmEvent({ key: 'Escape', code: 'Escape' }), false);
  assert.equal(app.isAcquisitionConfirmEvent({ key: 'ArrowDown', code: 'ArrowDown' }), false);
  assert.equal(app.isAcquisitionConfirmEvent(null), false);
});

test('central resume boundary stays paused under any modal owner', async () => {
  const app = await importApp(memoryStorage());
  assert.equal(app.shouldResumeTimer({}), true);
  assert.equal(app.shouldResumeTimer({ menuOpen: true }), false);
  assert.equal(app.shouldResumeTimer({ secondaryOpen: true }), false);
  assert.equal(app.shouldResumeTimer({ mgOpen: true }), false);
  assert.equal(app.shouldResumeTimer({ minimapOpen: true }), false);
  // Save-success and save-failure dwells both hold the pause: the menu
  // still owns input in either branch, so no single-owner resume fires.
  assert.equal(app.shouldResumeTimer({ menuOpen: true, secondaryOpen: true }), false);
});

test('reader readiness rejects missing identity before Number conversion', () => {
  assert.equal(strictPaintNum(null), null);
  assert.equal(strictPaintNum(undefined), null);
  assert.equal(strictPaintNum(''), null);
  assert.equal(strictPaintNum('   '), null);
  assert.equal(strictPaintNum('2'), 2);
  assert.equal(strictPaintNum(0), 0);
  assert.equal(strictPaintNum('not-a-number'), null);
  // All-missing fields never fake a zero/ready match.
  const menu = { menuEpoch: strictPaintNum(null), paintEpoch: strictPaintNum(null) };
  assert.ok(!(menu.menuEpoch !== null && menu.menuEpoch === menu.paintEpoch));
});

test('a retired acquisition OK never acknowledges the next output', () => {
  const listeners = [];
  const doc = {
    createElement: () => {
      const el = {
        attrs: {}, style: {},
        setAttribute(k, v) { el.attrs[k] = v; },
        addEventListener(name, fn) { listeners.push(fn); },
        append() {},
      };
      return el;
    },
  };
  const container = {
    children: [],
    append(c) { container.children.push(c); },
    replaceChildren() { container.children = []; },
  };
  const modelFor = (itemId) => describeAcquisitionDraw({
    type: 0, itemId, name: `item${itemId}`, common: '아이템 입수',
  });
  let firstAcks = 0;
  let secondAcks = 0;
  // First output mounts; host retires it before the second mounts (the
  // mount itself clears the container, but only unmount retires the
  // detached callback).
  const first = mountNativeAcquisitionLayer(doc, container, modelFor(15), { onAck: () => { firstAcks += 1; } });
  first.unmount();
  mountNativeAcquisitionLayer(doc, container, modelFor(16), { onAck: () => { secondAcks += 1; } });
  listeners[0](); // stale detached first-OK callback: must stay inert
  assert.equal(firstAcks, 0);
  assert.equal(secondAcks, 0);
  listeners[1](); // current OK acknowledges exactly once
  assert.equal(secondAcks, 1);
});

test('suspended title stage handles and stops no key (leaf owns input)', () => {
  const els = [];
  const doc = {
    activeElement: null,
    createElement: () => {
      const el = {
        attrs: {}, style: {}, children: [],
        listeners: {},
        setAttribute(k, v) { el.attrs[k] = String(v); },
        getAttribute(k) { return el.attrs[k] ?? null; },
        removeAttribute(k) { delete el.attrs[k]; },
        addEventListener(name, fn) { el.listeners[name] = fn; },
        removeEventListener(name) { delete el.listeners[name]; },
        append(child) { el.children.push(child); },
        replaceChildren() { el.children = []; },
        focus() {},
      };
      els.push(el);
      return el;
    },
  };
  const container = { children: [], append(c) { container.children.push(c); }, removeChild() {} };
  const fireKey = (stage, key, code) => {
    let prevented = false;
    let stopped = false;
    stage.listeners.keydown({
      key, code, defaultPrevented: false, isComposing: false,
      ctrlKey: false, metaKey: false, altKey: false, target: {},
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; },
    });
    return { prevented, stopped };
  };
  // Active stage: ArrowDown dismisses the splash to the main menu
  // (handoff long past: the HandsOnFrame_Finalize 0x490a0 /
  // TitleFrame_KeyPressed 0x5e1f0-0x5e204 ~0.5s gate is open).
  const live = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000 });
  const liveMount = mountNativeTitleMenu(doc, container, live, { isSuspended: () => false });
  const liveStage = container.children[0];
  const seen = fireKey(liveStage, 'ArrowDown', 'ArrowDown');
  assert.equal(seen.prevented, true);
  assert.equal(live.state.view, 'main');
  assert.equal(live.state.mainSelected, 0);
  liveMount.unmount();
  // Suspended stage (nogame secondary open): the same key reaches the
  // host unhandled/unstopped, and the background selection is retained.
  const held = createNativeTitleMenu({ hasCheckpoint: false, endings: [] });
  const heldMount = mountNativeTitleMenu(doc, container, held, { isSuspended: () => true });
  const heldStage = container.children[container.children.length - 1];
  assert.equal(heldStage.attrs.inert, '');
  const blocked = fireKey(heldStage, 'ArrowDown', 'ArrowDown');
  assert.equal(blocked.prevented, false);
  assert.equal(blocked.stopped, false);
  assert.equal(held.state.view, 'title');
  // A background control click while suspended fires no title intent.
  const bgButton = heldStage.children.find((c) => c.listeners.click);
  assert.ok(bgButton);
  bgButton.listeners.click();
  assert.equal(held.state.view, 'title');
  heldMount.unmount();
});

test('common notice op paints on tab4 (not only tab0) with exact text', () => {
  const openSnap = (tab, notice, noticeWidth = null) => ({
    open: true, tab, leaf: false, bagSel: 0, popupOpen: false, popupSel: 0,
    transferPage: 0, transferSel: 0, notice, noticeQueue: [], noticeWidth, epoch: 1, rev: 2,
  });
  const snap = { inventory: [1, 2, 5] };
  const withNotice = describeNativeMenuDraw(openSnap(4, '저장완료', 80), snap, {}, {});
  const notices = withNotice.draws.filter((d) => d.op === 'common-notice');
  assert.equal(notices.length, 1);
  assert.equal(notices[0].text, '저장완료');
  // Caller-proven save frame: 80x27 at (80,186), never the 88x46 action popup.
  assert.deepEqual(notices[0].frame, { x: 80, y: 186, w: 80, h: 27 });
  const tab0 = describeNativeMenuDraw(openSnap(0, '조합 성공!', 80), snap, {}, {});
  assert.equal(tab0.draws.filter((d) => d.op === 'common-notice').length, 1);
  const quiet = describeNativeMenuDraw(openSnap(4, null), snap, {}, {});
  assert.equal(quiet.draws.filter((d) => d.op === 'common-notice').length, 0);
});
