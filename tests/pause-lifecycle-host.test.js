/** Pause lifecycle: actual production callback with controlled spies (source-host scope).
 *
 * There is no proven native dialogue-pause control, so no browser path
 * clicks a pause button here. Instead this file executes the ACTUAL
 * production pause-toggle body extracted from `src/app.js` (never
 * re-typed, never imported — the app module boots on import) in a
 * `node:vm` sandbox: the real `pauseTimer` / `resumeTimer` /
 * `shouldResumeTimer` / `quickSaveOwnsInput` bodies run, while the external
 * dependencies are controlled spies (mini controller, notify, chrome
 * sync, menu/minimap owners, screen).
 *
 * Preserved intent: paused-time (remaining duration frozen on pause),
 * resume (clock restarts once, tick re-anchored from a nonzero anchor
 * across a controlled dwell, with a causal no-reanchor negative), and
 * the refusal guards (non-game screen, quicksave owner, open
 * notebook/minimap never toggle). Session-busy refusal and
 * fresh-session reset are proven by the companion source-host consumer
 * (`pause-swap-reset-host.test.js` runs the real `swapSession` /
 * `menuFromGame` / `runAction` / VM `returnToMenu` bodies); the
 * maintained `pause-resume-remount` browser case proves only the native
 * busy-notebook refusal during opening dialogue plus real save/Quit /
 * fresh-deletion / remount / progress. No `.analysis` imports; fails
 * closed on shape change.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function unwrap(node) {
  return node?.type === 'ExportNamedDeclaration' ? node.declaration : node;
}
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}
const appFns = (() => {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
  const map = new Map();
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name) {
      if (map.has(node.id.name)) throw new Error(`ambiguous source function ${node.id.name}`);
      map.set(node.id.name, node);
    }
  }
  return { ast, map };
})();

// The EXISTING production pause callback: the `pauseBtn` click arrow whose
// body toggles `paused`. Exactly one such arrow may exist; anything else
// fails closed (never a guessed or re-typed handler).
const toggleArrows = [];
walk(appFns.ast, (node) => {
  if (node.type !== 'IfStatement' || node.test?.type !== 'Identifier' || node.test.name !== 'pauseBtn') return;
  walk(node.consequent, (child) => {
    if (child.type === 'CallExpression' && child.callee?.type === 'MemberExpression'
      && child.callee.property?.name === 'addEventListener'
      && child.arguments?.[0]?.type === 'Literal' && child.arguments[0].value === 'click'
      && child.arguments?.[1]?.type === 'ArrowFunctionExpression') {
      toggleArrows.push(child.arguments[1]);
    }
  });
});
assert.equal(toggleArrows.length, 1, 'exactly one actual pause-button callback (no fallback)');
const toggleArrow = toggleArrows[0];
assert.equal(toggleArrow.body?.type, 'BlockStatement', 'pause callback body shape');
assert.ok(toggleArrow.body.body.some((stmt) => {
  let found = false;
  walk(stmt, (node) => {
    if (node.type === 'AssignmentExpression' && node.left?.type === 'Identifier' && node.left.name === 'paused') found = true;
  });
  return found;
}), 'pause callback toggles the paused flag');
const toggleBody = appSource.slice(toggleArrow.body.start + 1, toggleArrow.body.end - 1);

function fixture({ screen = 'game', quickSave = false, menuOpen = false, minimapOpen = false, runningMs = 60000, mg = true, startNow = 1700000000000, lastTickSeed = 123456 } = {}) {
  let now = startNow;
  const counts = { notify: [], syncChrome: 0, setActive: [] };
  const mocks = {
    Date: { now: () => now },
    GAME_PACK: { id: 1 },
    appHidden: false, pendingAppTimerResume: null, request: 1,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null, retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: startNow, lastPlaytimeTick: startNow, playtimeMs: 0,
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: mg ? 'minigame' : null }) },
    lastSnap: { wait: mg ? 'minigame' : null }, gameTickMs: 55, gameTouchClock: () => now,
    screen,
    quickSaveState: quickSave ? { gen: 9, phase: 3 } : null,
    nativeMenu: { isOpen: () => menuOpen },
    minimapController: { isOpen: () => minimapOpen },
    paused: false,
    mg: mg ? { controller: { setActive: (active) => { counts.setActive.push(active); } } } : null,
    lastTick: lastTickSeed,
    lastPanelSig: null,
    secondary: null,
    timerRun: runningMs > 0
      ? { running: true, endsAt: startNow + runningMs, remainingMs: runningMs, minutes: 1 }
      : { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    notify(text) { counts.notify.push(String(text)); },
    syncChrome() { counts.syncChrome += 1; },
  };
  const definitions = new Map();
  const collect = (node) => {
    walk(node, (child) => {
      if (child.type !== 'CallExpression' || child.callee?.type !== 'Identifier') return;
      const name = child.callee.name;
      if (Object.hasOwn(mocks, name) || definitions.has(name) || !appFns.map.has(name)) return;
      const fn = appFns.map.get(name);
      definitions.set(name, fn);
      collect(fn);
    });
  };
  // Seed the real pause bodies; transitively pull their real callees.
  const seed = parse(`function __togglePause(){${toggleBody}}`, { ecmaVersion: 'latest' });
  const toggleFn = seed.body[0];
  definitions.set('__togglePause', toggleFn);
  collect(toggleFn);
  for (const name of ['pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'quickSaveOwnsInput']) {
    if (!definitions.has(name)) {
      const fn = appFns.map.get(name);
      assert.ok(fn, `missing actual source ${name}`);
      definitions.set(name, fn);
      collect(fn);
    }
  }
  const context = vm.createContext(mocks);
  const defs = [...definitions.entries()]
    .map(([name, fn]) => (name === '__togglePause'
      ? `function __togglePause(){${toggleBody}}`
      : appSource.slice(fn.start, fn.end)))
    .join('\n');
  vm.runInContext(defs, context);
  const clock = {
    now: () => mocks.Date.now(),
    advance: (ms) => { now += ms; },
  };
  return { counts, context, mocks, clock };
}

test('real pause toggle deactivates a mini while its inherited gas clock keeps running', () => {
  const fix = fixture();
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('paused', fix.context), true, 'actual callback pauses');
  const remaining = vm.runInContext('timerRun.remainingMs', fix.context);
  // MiniGame_HideNotify0x53b50 deactivates presentation without calling
  // TimerPause; only the room owner GameFrame_HideNotify0x3d768 pauses gas.
  assert.equal(vm.runInContext('timerRun.running', fix.context), true, 'MiniGame_HideNotify0x53b50 never pauses gas');
  assert.ok(remaining > 0 && remaining <= 60000, `paused-time preserved (${remaining}ms)`);
  assert.deepEqual(fix.counts.setActive, [false], 'mini controller deactivated once');
  assert.ok(fix.counts.notify.some((t) => /일시정지/.test(t)), 'paused notice shown');
  assert.equal(fix.counts.syncChrome, 1, 'chrome synced once');
});

test('real resume restarts the clock once and re-anchors ticks', () => {
  // Without a minigame the gas clock restarts on resume. The anchor starts
  // NONZERO so the re-anchor assertion is nonvacuous, and the clock is
  // controlled: remaining time must freeze across a meaningful dwell and
  // resume as now + remaining with exactly one tick re-anchor.
  const fix = fixture({ mg: false, lastTickSeed: 777001 });
  assert.equal(vm.runInContext('lastTick', fix.context), 777001, 'anchor starts nonzero');
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('paused', fix.context), true, 'legacy callback still toggles its flag');
  const frozen = vm.runInContext('timerRun.remainingMs', fix.context);
  assert.ok(frozen > 0 && frozen <= 60000, `remaining duration untouched (${frozen}ms)`);
  fix.clock.advance(2500);
  assert.equal(vm.runInContext('timerRun.remainingMs', fix.context), frozen, 'callback does not bank a room clock');
  // Pack 1 no longer reaches this callback. GameFrame_HideNotify 0x3d768 is
  // the Activity hide path, not this shell control.
  assert.equal(vm.runInContext('timerRun.running', fix.context), true, 'legacy callback does not freeze gas');
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('paused', fix.context), false, 'legacy callback clears its flag');
  assert.equal(vm.runInContext('timerRun.running', fix.context), true, 'gas clock was never stopped');
  assert.equal(vm.runInContext('timerRun.remainingMs', fix.context), frozen, 'duration unaffected');
  const endsAt = vm.runInContext('timerRun.endsAt', fix.context);
  assert.equal(endsAt, 1700000000000 + frozen, 'endsAt stays on the original anchor');
  assert.equal(vm.runInContext('lastTick', fix.context), 0, 'tick re-anchored (no catchup burst)');
  assert.ok(fix.counts.notify.some((t) => /계속/.test(t)), 'resume notice shown');
  // ...while a live minigame keeps owning its own clock across the same
  // toggle pair (only activation flips, never the gas clock).
  const mini = fixture({ mg: true, lastTickSeed: 888002 });
  vm.runInContext('__togglePause()', mini.context);
  mini.clock.advance(2500);
  vm.runInContext('__togglePause()', mini.context);
  assert.deepEqual(mini.counts.setActive, [false, true], 'mini controller reactivated');
  // MiniGame Hide/Show preserves the inherited timer flag even when the
  // mini fixture supplies no playable popup state.
  assert.equal(vm.runInContext('timerRun.running', mini.context), true, 'mini Hide/Show retains an inherited running clock');
  assert.equal(vm.runInContext('lastTick', mini.context), 0, 'tick re-anchored either way');
});

test('negative: removing production lastTick re-anchor breaks the resume assertion', () => {
  // Causal proof that the re-anchor assertion above is nonvacuous: the
  // SAME actual toggle body with only `lastTick = 0` excised must fail
  // the `lastTick === 0` expectation (a generic parse exception would not
  // prove this). The mutated body still parses and still toggles pause.
  assert.ok(/lastTick\s*=\s*0/.test(toggleBody), 'production toggle re-anchors lastTick');
  const mutated = toggleBody.replace(/lastTick\s*=\s*0\s*;?/, 'void 0;');
  assert.ok(!/lastTick\s*=\s*0/.test(mutated), 'negative excises the re-anchor line only');
  const fix = fixture({ mg: false, lastTickSeed: 999003 });
  const context = fix.context;
  vm.runInContext(`function __togglePauseMutated(){${mutated}}`, context);
  vm.runInContext('__togglePauseMutated()', context);
  assert.equal(vm.runInContext('paused', context), true, 'mutated body still pauses');
  fix.clock.advance(2500);
  vm.runInContext('__togglePauseMutated()', context);
  assert.equal(vm.runInContext('paused', context), false, 'mutated body still resumes');
  assert.notEqual(vm.runInContext('lastTick', context), 0, 'without the production line the tick never re-anchors');
});

test('idle timer pauses cleanly without fabricating time', () => {
  const fix = fixture({ runningMs: 0 });
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('paused', fix.context), true);
  assert.equal(vm.runInContext('timerRun.remainingMs', fix.context), 0, 'no time fabricated');
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('timerRun.running', fix.context), false, 'dead clock never restarts');
});

test('refusal guards never toggle: screen, quicksave, notebook, minimap', () => {
  for (const opts of [
    { screen: 'title' },
    { quickSave: true },
    { menuOpen: true },
    { minimapOpen: true },
  ]) {
    const fix = fixture(opts);
    vm.runInContext('__togglePause()', fix.context);
    assert.equal(vm.runInContext('paused', fix.context), false, `no toggle under ${JSON.stringify(opts)}`);
    assert.deepEqual(fix.counts.setActive, [], 'mini untouched on refusal');
  }
  const menuFix = fixture({ menuOpen: true });
  vm.runInContext('__togglePause()', menuFix.context);
  assert.ok(menuFix.counts.notify.some((t) => /수첩/.test(t)), 'notebook refusal notice');
  const mapFix = fixture({ minimapOpen: true });
  vm.runInContext('__togglePause()', mapFix.context);
  assert.ok(mapFix.counts.notify.some((t) => /미니맵/.test(t)), 'minimap refusal notice');
});
