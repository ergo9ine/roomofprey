// @ts-check
/**
 * Wave 4 Option A Stage 4C Pack-1 host-stack tests: the canonical
 * `ROP1_PLUGIN` descriptor/session-host wiring, the sixteen-lane
 * install/teardown contract, the keyboard-router document keydown/keyup
 * adapters and Title-key dispatch, the shared `frameLoop` seam the
 * menus/title lanes resolve as a function object, the Hide/Show visibility
 * lifecycle under both PatchPolicy modes, policy propagation and exact
 * restoration, and full `ROP1-B` catalog coverage of
 * `src/packs/rop1/host/*.js`.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
  getActivePatchPolicy,
  setActivePatchPolicy,
} from '../../../src/packs/rop1/domain/patches/policy.js';
import { ROP1_DESCRIPTOR, ROP1_PLUGIN } from '../../../src/packs/rop1/index.js';
import { createRop1SessionHost } from '../../../src/packs/rop1/adapters/session.js';
import { disposeRop1HostStack, installRop1HostStack } from '../../../src/packs/rop1/adapters/stack.js';
import { createRop1HostContextBase } from '../../../src/packs/rop1/adapters/state.js';
import {
  createHelpMenu,
  createMenuOwner,
  createOptionsMenu,
} from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createFakeDocument } from '../../helpers/dom-canvas-stub.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HOST_DIR = path.join(ROOT, 'src', 'packs', 'rop1', 'host');
const CATALOG_PATH = path.join(ROOT, 'docs', 'rewrite', 'rop1-b-catalog.json');
const PACK1_INDEX = path.join(ROOT, 'src', 'packs', 'rop1', 'index.js');
const OPTION_VALUES = [5, 0, 0, 2, 0];
const OPTION_ENDINGS = [0, 0, 0];

/** Every installed lane must publish at least one seam on `c.api`. */
const LANE_API = Object.freeze([
  ['dialogue-reveal', 'tickDialogueReveal'],
  ['audio', 'ensureTrack'],
  ['chrome-frame', 'syncChrome'],
  ['options-saves', 'applyOptionsLive'],
  ['choice-terminal', 'ensureNativeChoiceLayer'],
  ['session-actions', 'enterGame'],
  ['menus-secondary', 'openSecondary'],
  ['title-front', 'buildTitleMenu'],
  ['minigames', 'mountMinigame'],
  ['room-paint', 'renderGame'],
  ['frame-loop', 'frameLoop'],
  ['world-input', 'advanceInput'],
  ['input-router', 'routeCanvasPointer'],
  ['minimap-hud', 'createMinimapController'],
  ['keyboard-router', 'handleDocumentKeyDown'],
  ['boot', 'bootRop1Host'],
]);

/** `(c|h.c|host|ctx|source)?.api?.<key>` seam reads across the host lanes. */
const API_REF_RE = /(?:\bh\.c|\bc|\bhost|\bctx|\bsource)\s*\??\.\s*api\s*\??\.\s*([A-Za-z_$][\w$]*)/g;

/**
 * Headless Pack-1 host with a fake document/canvas and the full lane stack.
 * @param {{ patchPolicy?: any, screen?: string }} [options]
 * @returns {{ c: any, doc: any, canvas: any, docListeners: Map<string, Function[]> }}
 */
function createHostHarness({ patchPolicy = DEFAULT_PATCH_POLICY, screen = 'title' } = {}) {
  const { doc, canvas, docListeners } = createFakeDocument({ width: 240, height: 400, recordCalls: false });
  const c = createRop1HostContextBase({
    dom: { canvas },
    ports: {},
    runtime: { search: '', href: 'http://127.0.0.1/' },
    patchPolicy,
  });
  c.canvas = canvas;
  c.doc = doc;
  c.win = { addEventListener() {}, removeEventListener() {}, document: doc };
  installRop1HostStack(c);
  c.state.screen.screen = screen;
  return { c, doc, canvas, docListeners };
}

/**
 * Install a live secondary leaf without running the full notebook bootstrap.
 * @param {any} c
 * @param {'options' | 'help'} kind
 * @returns {void}
 */
function mountSecondaryLeaf(c, kind) {
  const owner = createMenuOwner(`test-${kind}`);
  const leaf = kind === 'options'
    ? createOptionsMenu({ options: OPTION_VALUES, endings: OPTION_ENDINGS, phase: 'nogame' })
    : createHelpMenu({ phase: 'nogame' });
  c.state.secondary.secondary = {
    kind,
    owner,
    phase: 'nogame',
    returnTo: { type: 'title-main' },
    leaf,
    detail: null,
  };
}

/**
 * Replace `c.api.frameLoop` with a spy that records real invocations and the
 * lane property writes (`nativeKeyCallback` hold, `nativeTimer` re-arm).
 * @param {any} c
 * @returns {{ calls: number, holds: number }}
 */
function spyFrameLoop(c) {
  const real = c.api.frameLoop;
  assert.equal(typeof real, 'function', 'the frame-loop lane publishes a callable frameLoop');
  const state = { calls: 0, holds: 0, active: real.nativeKeyCallback };
  const spy = function frameLoopSpy(...args) {
    state.calls += 1;
    return real(...args);
  };
  Object.defineProperty(spy, 'nativeKeyCallback', {
    get: () => state.active,
    set(value) {
      state.active = value;
      if (value === true) state.holds += 1;
    },
  });
  Object.defineProperty(spy, 'nativeTimer', {
    get: () => real.nativeTimer,
    set(value) { real.nativeTimer = value; },
  });
  c.api.frameLoop = spy;
  return state;
}

/** @returns {Set<string>} every `*.api.<key>` reference name in the lanes. */
function hostApiReferences() {
  const refs = new Set();
  const files = fs.readdirSync(HOST_DIR).filter((name) => name.endsWith('.js')).sort();
  for (const file of files) {
    const text = fs.readFileSync(path.join(HOST_DIR, file), 'utf8');
    for (const match of text.matchAll(API_REF_RE)) refs.add(match[1]);
  }
  return refs;
}

test('ROP1_PLUGIN uses the canonical descriptor and createRop1SessionHost with an idempotent dispose', () => {
  const previous = getActivePatchPolicy();
  try {
    setActivePatchPolicy(DEFAULT_PATCH_POLICY);
    assert.equal(ROP1_DESCRIPTOR.id, 1);
    // The canonical descriptor names the pack key as `slug`; accept a future
    // `key` alias without changing the frozen contract.
    assert.equal(ROP1_DESCRIPTOR.key ?? ROP1_DESCRIPTOR.slug, 'rop1');
    assert.equal(Object.isFrozen(ROP1_DESCRIPTOR), true);
    assert.deepEqual(ROP1_PLUGIN.descriptor, ROP1_DESCRIPTOR);
    assert.equal(typeof ROP1_PLUGIN.create, 'function');

    // createPackPlugin wraps the factory, so the wiring is asserted at the
    // source level exactly like the Pack-3 host-stack suite does.
    const source = fs.readFileSync(PACK1_INDEX, 'utf8');
    assert.match(source, /import \{ createRop1SessionHost \} from '\.\/host\/session\.js';/);
    assert.match(source, /create: createRop1SessionHost/);

    const pluginInstance = ROP1_PLUGIN.create({}, { patchMode: 'patched' });
    for (const method of ['boot', 'step', 'paint', 'handleInput', 'onLifecycle', 'getSnapshot', 'dispose']) {
      assert.equal(typeof pluginInstance[method], 'function', `plugin instance exposes ${method}()`);
    }
    assert.equal(pluginInstance.getSnapshot().pack, 1);
    pluginInstance.dispose();
    pluginInstance.dispose();
    assert.equal(pluginInstance.getSnapshot().state, 'disposed');

    const direct = createRop1SessionHost({});
    assert.equal(direct.getSnapshot().pack, 1);
    assert.equal(direct.getSnapshot().state, 'idle');
    direct.dispose();
    direct.dispose();
    assert.equal(direct.getSnapshot().state, 'disposed');
  } finally {
    setActivePatchPolicy(previous);
  }
});

test('installRop1HostStack installs all 16 lanes, covers every c.api reference, and disposes idempotently', () => {
  assert.equal(LANE_API.length, 16);
  assert.equal(installRop1HostStack(null), null);
  const c = createRop1HostContextBase();
  assert.equal(installRop1HostStack(c), c);
  assert.equal(c._rop1StackDisposed, false);
  assert.ok(c.state, 'the shared host state is created during install');

  for (const [lane, key] of LANE_API) {
    assert.equal(typeof c.api[key], 'function', `${lane} lane must publish ${key}()`);
  }
  const apiKeys = new Set(Object.keys(c.api));
  assert.ok(apiKeys.size >= LANE_API.length, 'the stack publishes more seams than lanes');

  const refs = hostApiReferences();
  assert.ok(refs.size > 100, `the host lanes read a broad api surface (${refs.size} keys)`);
  const missing = [...refs].filter((key) => !apiKeys.has(key));
  assert.deepEqual(missing, [], `installRop1HostStack must cover every lane api read: ${missing.join(', ')}`);

  let cleaned = 0;
  c.addCleanup(() => { cleaned += 1; });
  disposeRop1HostStack(c);
  assert.equal(c._rop1StackDisposed, true);
  assert.equal(c.cleanups.length, 0);
  assert.equal(cleaned, 1);
  disposeRop1HostStack(c);
  assert.equal(cleaned, 1, 'teardown is idempotent');
  disposeRop1HostStack(null);
});

test('keyboard-router attaches document keydown/keyup, routes Title 5 through dispatchTitleKey, and unbinds on dispose', () => {
  const { c, doc, docListeners } = createHostHarness({ screen: 'title' });
  assert.equal(c.state.input.keyboardRouterInstalled, true);
  assert.equal(c.state.input.keyboardRouterListenersInstalled, true);
  const keydownCount = (docListeners.get('keydown') ?? []).length;
  const keyupCount = (docListeners.get('keyup') ?? []).length;
  assert.ok(keydownCount >= 1, 'the keyboard-router lane attaches a document keydown listener');
  assert.ok(keyupCount >= 1, 'the keyboard-router lane attaches a document keyup listener');

  c.api.installKeyboardRouterListeners();
  assert.equal((docListeners.get('keydown') ?? []).length, keydownCount, 'keydown install is idempotent');
  assert.equal((docListeners.get('keyup') ?? []).length, keyupCount, 'keyup install is idempotent');

  // The route under test ends at title-front's dispatchTitleKey seam: the
  // stub menu records the canonical key press without needing the full
  // asset-backed title bootstrap.
  const pressed = [];
  c.state.title.titleMenu = {
    state: { view: 'title' },
    pressKey(key) {
      pressed.push(key);
      return { intent: null, changed: false };
    },
  };
  /** @returns {any} a fresh synthetic Title `5` keydown. */
  const titleKeyEvent = () => ({
    type: 'keydown',
    key: '5',
    code: 'Digit5',
    target: null,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
  });

  c.api.handleDocumentKeyDown(titleKeyEvent());
  assert.deepEqual(pressed, ['ok'], 'c.api.handleDocumentKeyDown routes Title 5 through dispatchTitleKey');

  doc.dispatch('keydown', titleKeyEvent());
  assert.deepEqual(pressed, ['ok', 'ok'], 'the document keydown listener routes Title 5 through dispatchTitleKey');

  assert.doesNotThrow(() => doc.dispatch('keyup', {
    type: 'keyup',
    key: '5',
    code: 'Digit5',
    target: null,
    preventDefault() {},
  }));

  disposeRop1HostStack(c);
  assert.ok((docListeners.get('keyup') ?? []).length < keyupCount, 'dispose detaches the document keyup listener');
  assert.ok((docListeners.get('keydown') ?? []).length < keydownCount, 'dispose detaches the document keydown listener');
  doc.dispatch('keydown', titleKeyEvent());
  assert.deepEqual(pressed, ['ok', 'ok'], 'a disposed stack no longer routes title keys');
});

test('c.api.frameLoop stays callable and the menus/title lanes use it as an object, never as frameLoop(undefined)', () => {
  const { c } = createHostHarness({ screen: 'title' });
  assert.equal(typeof c.api.frameLoop, 'function');
  assert.equal(c.api.frameLoop, c.runtime.frameLoop);
  assert.equal(c.api.frameLoop, c.ports.frameLoop);
  const spy = spyFrameLoop(c);

  // menus-secondary: title Options commit (runOptionsKey -> withNativeKeyCallback).
  mountSecondaryLeaf(c, 'options');
  c.api.secondaryKey('confirm');
  assert.equal(spy.holds, 1, 'the Options commit takes the native key-callback hold');

  // menus-secondary: title Help close (runHelpKey -> withNativeKeyCallback).
  mountSecondaryLeaf(c, 'help');
  c.api.secondaryKey('cancel');
  assert.equal(spy.holds, 2, 'the Help close takes the native key-callback hold');

  // title-front: the startup splash arms the native timer through frameLoop.
  c.api.enterStartupSplash();
  assert.equal(c.state.screen.screen, 'splash');
  const timer = c.api.frameLoop.nativeTimer;
  assert.ok(timer, 'the splash tick resolves the live native timer');
  assert.equal(timer.showAdmission, true);
  assert.equal(typeof timer.deadline, 'number');

  assert.equal(spy.calls, 0, 'no lane may invoke frameLoop(undefined)');
  disposeRop1HostStack(c);
});

test('chrome-frame + frame-loop Hide/Show lifecycle toggles chrome.appHidden under patched and strict-original', () => {
  for (const [mode, patchPolicy] of [
    ['patched', DEFAULT_PATCH_POLICY],
    ['strict-original', STRICT_ORIGINAL_POLICY],
  ]) {
    const { c, doc } = createHostHarness({ patchPolicy, screen: 'title' });
    const delivery = c.api.pack1FrameDelivery;
    assert.equal(c.state.chrome.appHidden, false, `${mode}: starts visible`);

    doc.hidden = true;
    doc.dispatch('visibilitychange', {});
    assert.equal(c.state.chrome.appHidden, true, `${mode}: Hide sets appHidden`);
    doc.hidden = false;
    doc.dispatch('visibilitychange', {});
    // MainFrame_ShowNotify is queued behind the frame; the next rAF pump
    // delivers it (GameSurface.onDrawFrame -> pack1FrameDelivery.retry()).
    delivery.retry();
    assert.equal(c.state.chrome.appHidden, false, `${mode}: Show clears appHidden`);

    doc.hidden = true;
    doc.dispatch('pagehide', {});
    assert.equal(c.state.chrome.appHidden, true, `${mode}: pagehide sets appHidden`);
    doc.hidden = false;
    doc.dispatch('pageshow', {});
    delivery.retry();
    assert.equal(c.state.chrome.appHidden, false, `${mode}: pageshow clears appHidden`);

    c.api.appHidden();
    assert.equal(c.state.chrome.appHidden, true, `${mode}: api.appHidden sets appHidden`);
    c.api.appVisible();
    delivery.retry();
    assert.equal(c.state.chrome.appHidden, false, `${mode}: api.appVisible clears appHidden`);
    assert.equal(c.api.isAppHidden(), false);
    disposeRop1HostStack(c);
  }
});

test('PatchPolicy propagates through createRop1SessionHost (option and ?patchMode=) and dispose restores it exactly', () => {
  const previous = getActivePatchPolicy();
  try {
    setActivePatchPolicy(DEFAULT_PATCH_POLICY);
    const strictHost = createRop1SessionHost({ patchMode: 'strict-original' });
    assert.equal(getActivePatchPolicy(), STRICT_ORIGINAL_POLICY);
    assert.equal(strictHost.getSnapshot().state, 'idle');
    strictHost.dispose();
    assert.equal(getActivePatchPolicy(), DEFAULT_PATCH_POLICY);

    const searchHost = createRop1SessionHost({ search: '?game=1&patchMode=strict-original' });
    assert.equal(getActivePatchPolicy(), STRICT_ORIGINAL_POLICY);
    searchHost.dispose();
    assert.equal(getActivePatchPolicy(), DEFAULT_PATCH_POLICY);

    setActivePatchPolicy(STRICT_ORIGINAL_POLICY);
    const patchedHost = createRop1SessionHost({ patchMode: 'patched' });
    assert.equal(getActivePatchPolicy(), DEFAULT_PATCH_POLICY);
    patchedHost.dispose();
    assert.equal(getActivePatchPolicy(), STRICT_ORIGINAL_POLICY);

    const pluginHost = ROP1_PLUGIN.create({}, { patchMode: 'strict-original' });
    assert.equal(getActivePatchPolicy(), STRICT_ORIGINAL_POLICY);
    pluginHost.dispose();
    assert.equal(getActivePatchPolicy(), STRICT_ORIGINAL_POLICY, 'symmetric mode leaves the policy untouched');
  } finally {
    setActivePatchPolicy(previous);
  }
});

test('all 126 ungated_app_js ROP1-B ids are policy-gating sites inside src/packs/rop1/host', () => {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const entries = catalog.entries.filter((/** @type {any} */ entry) => entry.category === 'ungated_app_js');
  assert.equal(entries.length, 126);
  assert.equal(catalog.summary.byCategory.ungated_app_js, 126);

  const files = fs.readdirSync(HOST_DIR).filter((name) => name.endsWith('.js')).sort();
  const hostText = files.map((file) => fs.readFileSync(path.join(HOST_DIR, file), 'utf8')).join('\n');
  const catalogIds = new Set(catalog.entries.map((/** @type {any} */ entry) => entry.id));
  const missing = [];
  for (const entry of entries) {
    const quoted = `'${entry.id}'`;
    assert.ok(hostText.includes(quoted), `${entry.id} must appear as a quoted policy id`);
    assert.match(hostText, new RegExp(`\\([^()]{0,120}${quoted}`), `${entry.id} must be passed to a gating call`);
    if (!catalogIds.has(entry.id)) missing.push(entry.id);
  }
  assert.deepEqual(missing, []);

  const quotedIds = new Set(
    [...hostText.matchAll(/'((?:ROP[1-6])-[BD][0-9A-Za-z_-]+)'/g)].map((match) => match[1]),
  );
  assert.ok(quotedIds.size >= 126, `the host lanes quote ${quotedIds.size} canonical patch ids`);
  const unknown = [...quotedIds].filter((id) => !catalogIds.has(id));
  assert.deepEqual(unknown, [], 'every quoted patch id is catalogued');
});
