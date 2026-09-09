/** Packs 1-4 window-blur focus gates (F06).
 *
 * v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03) returns
 * on focus loss with no guest event: a window blur that leaves the page
 * visible must not pause clocks/timers/BGM, flush touches, or release key
 * latches. Only a blur that arrives while hidden (a real suspend surfacing
 * through the focus route) hides. Packs 5/6 keep legacy blur-hides.
 *
 * Real production behavior, never source-string checks: the ACTUAL blur
 * listener callbacks + gate helpers are extracted from `src/app.js` (never
 * re-typed, never imported - the app module boots on import) and executed
 * in a `node:vm` sandbox with controlled fakes. Fails closed on shape
 * change (exactly-one-match assertions, no fallbacks).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });

function unwrap(node) {
  return node?.type === 'ExportNamedDeclaration' ? node.declaration : node;
}
function fnSource(name) {
  const matches = [];
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name === name) matches.push(node);
  }
  assert.equal(matches.length, 1, `exactly one actual source function ${name}`);
  return appSource.slice(matches[0].start, matches[0].end);
}
function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}
// Every window/document addEventListener('blur', callback) site in app.js.
function blurCallbacks() {
  const found = [];
  walk(ast, (node) => {
    if (node.type !== 'CallExpression' || node.callee?.type !== 'MemberExpression') return;
    if (node.callee.property?.name !== 'addEventListener') return;
    if (node.arguments?.[0]?.value !== 'blur' || !node.arguments?.[1]) return;
    found.push(node.arguments[1]);
  });
  return found;
}
function callbacksContaining(fragment) {
  return blurCallbacks().filter((cb) => appSource.slice(cb.start, cb.end).includes(fragment));
}
// The J2 clocks block: the top-level blur/focus IfStatement WITHOUT the
// R17 gas/BGM body (the R17 block mentions pauseTimerForAppHide; the J2
// block only freezes the frameLoop cadence via onAppHidden/onAppVisible).
function j2BlurBlockSource() {
  const blocks = ast.body.filter((node) => {
    if (node?.type !== 'IfStatement') return false;
    const src = appSource.slice(node.start, node.end);
    return src.includes("addEventListener('blur'") && src.includes('onAppHidden')
      && !src.includes('pauseTimerForAppHide');
  });
  assert.equal(blocks.length, 1, 'exactly one J2 blur/focus block');
  return appSource.slice(blocks[0].start, blocks[0].end);
}

const HELPERS = ['shouldSkipVisibleBlurForFocusLoss', 'shouldSkipKeyReleaseOnBlur']
  .map(fnSource).join('\n');

test('pack-1 J2 clocks: a visible blur freezes nothing, a hidden blur still hides (mid 244)', () => {
  const listeners = {};
  const calls = { hidden: 0, visible: 0 };
  const sandbox = {
    window: { addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); } },
    document: { hidden: false },
    GAME_PACK: { id: 1 },
    onAppHidden: () => { calls.hidden += 1; },
    onAppVisible: () => { calls.visible += 1; },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(`${HELPERS}\n${j2BlurBlockSource()}`, context);
  assert.equal((listeners.blur ?? []).length, 1, 'J2 blur wired once');
  vm.runInContext('__blur[0]()', Object.assign(context, { __blur: listeners.blur }));
  assert.equal(calls.hidden, 0, 'a visible blur freezes no J2 clock');
  context.document.hidden = true;
  vm.runInContext('__blur[0]()', Object.assign(context, { __blur: listeners.blur }));
  assert.equal(calls.hidden, 1, 'a hidden blur still hides');
});

test('packs 5/6 keep the legacy J2 blur-hide outside the v6 adapter', () => {
  for (const packId of [5, 6]) {
    const listeners = {};
    let hides = 0;
    const sandbox = {
      window: { addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); } },
      document: { hidden: false },
      GAME_PACK: { id: packId },
      onAppHidden: () => { hides += 1; },
      onAppVisible: () => {},
    };
    const context = vm.createContext(sandbox);
    vm.runInContext(`${HELPERS}\n${j2BlurBlockSource()}`, context);
    vm.runInContext('__blur[0]()', Object.assign(context, { __blur: listeners.blur }));
    assert.equal(hides, 1, `Pack${packId} keeps its legacy blur-hide`);
  }
});

test('pack-1 real pagehide freezes the J2 owner before visibilitychange; pageshow resumes it', () => {
  const listeners = {}, effects = [];
  const context = vm.createContext({
    window: { addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); } },
    document: { hidden: false }, GAME_PACK: { id: 1 }, appHidden: false,
    screen: 'game', lastTick: 7, lastPlaytimeTick: 7, lastSnap: { wait: null },
    pauseTimerForAppHide: () => effects.push('pause'), resumeTimerAfterAppShow: () => effects.push('resume'),
  });
  vm.runInContext(`${HELPERS}\n${fnSource('onAppHidden')}\n${fnSource('onAppVisible')}\n${j2BlurBlockSource()}`, context);
  assert.equal(listeners.pagehide.length, 1);
  listeners.pagehide[0]();
  assert.equal(context.appHidden, true, 'document.hidden may still be false on a real pagehide');
  listeners.pagehide[0]();
  assert.deepEqual(effects, ['pause']);
  listeners.pageshow[0]();
  assert.equal(context.appHidden, false);
  assert.deepEqual(effects, ['pause', 'resume']);
});

function fireCallback(cb, sandbox) {
  const context = vm.createContext(sandbox);
  vm.runInContext(HELPERS, context);
  const src = appSource.slice(cb.start, cb.end);
  vm.runInContext(`__cb = (${src}); __cb();`, context);
  return context;
}

test('pack-2 lifecycle: a visible blur suspends nothing, a hidden blur still suspends', () => {
  const matches = callbacksContaining('rop2OnAppHide');
  assert.equal(matches.length, 1, 'exactly one pack-2 lifecycle blur listener');
  for (const hidden of [false, true]) {
    let hides = 0;
    fireCallback(matches[0], {
      GAME_PACK: { id: 2 },
      document: { hidden },
      rop2OnAppHide: () => { hides += 1; },
    });
    assert.equal(hides, hidden ? 1 : 0, `hidden=${hidden} hides exactly when suspended`);
  }
});

test('pack-3 lifecycle: a visible blur suspends nothing, a hidden blur still suspends', () => {
  const matches = callbacksContaining('rop3OnAppHide');
  assert.equal(matches.length, 1, 'exactly one pack-3 lifecycle blur listener');
  for (const hidden of [false, true]) {
    let hides = 0;
    fireCallback(matches[0], {
      GAME_PACK: { id: 3 },
      document: { hidden },
      rop3OnAppHide: () => { hides += 1; },
    });
    assert.equal(hides, hidden ? 1 : 0, `hidden=${hidden} hides exactly when suspended`);
  }
});

test('pack-2 key latch: blur never releases in a known DOM state (mid 244 + 188)', () => {
  const matches = callbacksContaining('rop2KeyReleaseRoute');
  assert.equal(matches.length, 1, 'exactly one pack-2 key blur listener');
  // Known DOM state (visible or hidden): no v6 word synthesizes a key
  // event on focus loss, and 188 drops key UPs while paused.
  for (const hidden of [false, true]) {
    let releases = 0;
    fireCallback(matches[0], {
      GAME_PACK: { id: 2 },
      document: { hidden },
      gate: { isCurrent: () => true },
      token: 7,
      rop2KeyLatch: { code: 5 },
      ROP2_NOKEY: -1,
      rop2KeyReleaseRoute: () => { releases += 1; },
    });
    assert.equal(releases, 0, `hidden=${hidden} releases no latched key`);
  }
  // Unknown (non-DOM harness) state keeps the legacy release.
  let legacy = 0;
  fireCallback(matches[0], {
    GAME_PACK: { id: 2 },
    gate: { isCurrent: () => true },
    token: 7,
    rop2KeyLatch: { code: 5 },
    ROP2_NOKEY: -1,
    rop2KeyReleaseRoute: () => { legacy += 1; },
  });
  assert.equal(legacy, 1, 'unknown harness keeps the legacy release');
});
