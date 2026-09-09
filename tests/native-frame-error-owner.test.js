/** Resave-recovery input/clock ownership: production-consumer tests.
 *
 * Boundary13-b r2 evidence: a trusted held ArrowRight while the visible
 * resave error owned pointer input still moved cursor85->90 and advanced
 * playtime11141.3->11509.8, because only canvas pointerdown was guarded.
 * These tests execute exact production bodies (never handwritten flow
 * clones) with minimal realistic dependencies and observe effects:
 * - the ownership predicate, the keydown modal block, the Continue/Retry
 *   click handlers, and the frameLoop/gameStep clock decisions all run as
 *   extracted production code; spies observe consumed keys, single
 *   hide/render/save effects, and frozen clocks.
 * - a case falls through to a FELL-THROUGH sentinel when the modal does not
 *   own the input, so removal/weakening of the guard fails the suite.
 * - static checks are labeled STATIC and assert presence/order only.
 * Browser/pixel proof stays with the independent NORMAL probes (Codex
 * reruns the two actual probes plus the narrow key/clock negative).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const cssSource = fs.readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');

function extractFunctionBody(source, name) {
  const marker = `function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains ${name}`);
  let parens = 0;
  let bodyStart = -1;
  for (let i = start + marker.length - 1; i < source.length; i++) {
    if (source[i] === '(') parens += 1;
    else if (source[i] === ')') {
      parens -= 1;
      if (parens === 0) {
        bodyStart = source.indexOf('{', i);
        break;
      }
    }
  }
  assert.ok(bodyStart > 0, `host source body opens for ${name}`);
  return bracedBody(source, bodyStart);
}

function bracedBody(source, bodyStart) {
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error('unbalanced body');
}

/** Exact production braced block starting at a unique marker. */
function extractBlock(source, marker) {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains block: ${marker.slice(0, 60)}`);
  const open = source.indexOf('{', start);
  assert.ok(open > start, 'block opens');
  return source.slice(start, open) + bracedBody(source, open);
}

function keyEvent(over = {}) {
  return {
    key: '',
    code: '',
    target: { tagName: 'CANVAS' },
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    isComposing: false,
    repeat: false,
    cancelable: true,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    ...over,
  };
}

const BUTTON_TARGET = { tagName: 'BUTTON' };

function buildOwnsGameplay() {
  const visBody = extractFunctionBody(appSource, 'isFrameErrorVisible');
  const ownBody = extractFunctionBody(appSource, 'frameErrorOwnsGameplay');
  return new Function(
    'document',
    'frameErrorRetryMode',
    `function isFrameErrorVisible()${visBody}\nfunction frameErrorOwnsGameplay()${ownBody}\nreturn frameErrorOwnsGameplay();`,
  );
}

function buildModalBlock(packId = 1) {
  const block = extractBlock(appSource, "if (screen === 'game' && frameErrorOwnsGameplay()) {");
  return new Function(
    'event',
    'mapped',
    'screen',
    'frameErrorOwnsGameplay',
    'isEditableKeyTarget',
    'isNativeActivatableTarget',
    'toggleSoundMuted',
    'toggleFullscreen',
    'GAME_PACK',
    `${block}\nreturn 'FELL-THROUGH';`,
  );
}

function runModal({ event, mapped, owns = true, calls = null, packId = 1 }) {
  const run = buildModalBlock(packId);
  const seen = calls ?? { sound: 0, full: 0 };
  const out = run(
    event,
    mapped,
    'game',
    () => owns,
    () => false,
    (target) => target === BUTTON_TARGET,
    () => { seen.sound += 1; },
    () => { seen.full += 1; },
    { id: packId },
  );
  return { out, seen };
}

test('ownership predicate holds only for visible resave recovery', () => {
  const run = buildOwnsGameplay();
  const doc = (hidden) => ({ getElementById: (id) => (id === 'frame-error' ? { hidden } : null) });
  assert.equal(run(doc(false), 'resave'), true);
  assert.equal(run(doc(true), 'resave'), false);
  assert.equal(run(doc(false), 'reload'), false);
  assert.equal(run({ getElementById: () => null }, 'resave'), false);
});

test('stale resave view retires without writing (production helper)', () => {
  const sigText = '{ sameSession, gateCurrent, menuOpen } = {}';
  assert.ok(
    appSource.includes(`export function frameErrorResaveDecision(${sigText})`),
    'production decision signature stable',
  );
  const body = extractFunctionBody(appSource, 'frameErrorResaveDecision');
  const decide = new Function(
    'input',
    `function frameErrorResaveDecision(${sigText})${body}; return frameErrorResaveDecision(input);`,
  );
  const run = (arg) => decide(arg);
  assert.equal(run({ sameSession: true, gateCurrent: true, menuOpen: false }), 'resave');
  assert.equal(run({ sameSession: true, gateCurrent: true, menuOpen: true }), 'retire');
  assert.equal(run({ sameSession: false, gateCurrent: true, menuOpen: false }), 'retire');
  assert.equal(run({ sameSession: true, gateCurrent: false, menuOpen: false }), 'retire');
  assert.equal(run({}), 'retire');
  assert.equal(run(), 'retire');
});

test('held ArrowRight under visible resave is consumed, never dispatched', () => {
  // The exact r2 counterexample shape: trusted repeat while the error owns
  // the frame. The production block must preventDefault and return before
  // any room/menu dispatch; there is no movement call inside it to observe,
  // so consumption + no fall-through is the observed effect.
  const { out, seen } = runModal({
    event: keyEvent({ key: 'ArrowRight', code: 'ArrowRight', repeat: true }),
    mapped: { action: 'right', allowRepeat: true },
  });
  assert.notEqual(out, 'FELL-THROUGH', 'modal owns the key');
  assert.equal(seen.sound, 0);
  assert.equal(seen.full, 0);
});

test('native7/quicksave/cancel under visible resave are consumed, error stays', () => {
  for (const [key, action] of [['7', 'chars'], ['9', 'keywords'], ['0', 'quicksave'], ['Escape', 'cancel']]) {
    const event = keyEvent({ key, code: `Digit${key === 'Escape' ? 0 : key}` });
    const { out } = runModal({ event, mapped: { action, allowRepeat: false } });
    assert.notEqual(out, 'FELL-THROUGH', `${key} owned by recovery`);
    assert.equal(event.defaultPrevented, true, `${key} default consumed`);
  }
});

test('chrome keys pass, buttons/modifiers/focus behavior untouched', () => {
  const sound = runModal({ event: keyEvent({ key: 'm' }), mapped: { action: 'sound', allowRepeat: false } });
  assert.equal(sound.seen.sound, 1, 'sound shortcut still runs');
  const full = runModal({ event: keyEvent({ key: 'f' }), mapped: { action: 'fullscreen', allowRepeat: false } });
  assert.equal(full.seen.full, 1, 'fullscreen shortcut still runs');
  // Focused-button Enter keeps native activation: no preventDefault, so the
  // real click handler fires exactly once through the browser.
  const btnEnter = keyEvent({ key: 'Enter', target: BUTTON_TARGET });
  const { out: btnOut } = runModal({ event: btnEnter, mapped: null });
  assert.equal(btnEnter.defaultPrevented, false, 'button activation preserved');
  assert.equal(btnOut, undefined, 'untouched path returns without dispatch');
  // Modifier chords and IME never route into recovery consumption.
  const mod = keyEvent({ key: 'ArrowRight', ctrlKey: true });
  runModal({ event: mod, mapped: { action: 'right', allowRepeat: true } });
  assert.equal(mod.defaultPrevented, false, 'modifier chord preserved');
  // Tab focus travel is unmapped and untouched.
  const tab = keyEvent({ key: 'Tab' });
  const { out: tabOut } = runModal({ event: tab, mapped: null });
  assert.equal(tab.defaultPrevented, false, 'Tab travel preserved');
  assert.equal(tabOut, undefined);
});

test('without ownership the same key falls through to real dispatch', () => {
  const event = keyEvent({ key: 'ArrowRight', code: 'ArrowRight', repeat: true });
  const { out } = runModal({
    event,
    mapped: { action: 'right', allowRepeat: true },
    owns: false,
  });
  assert.equal(out, 'FELL-THROUGH', 'guard removal would reach room dispatch');
  assert.equal(event.defaultPrevented, false);
});

function buildClickHandler(marker) {
  const full = extractBlock(appSource, marker);
  const arrow = full.indexOf('() =>');
  assert.ok(arrow > 0, `handler shape stable: ${marker.slice(0, 40)}`);
  const open = full.indexOf('{', arrow);
  return bracedBody(full, open);
}

test('Continue click hides exactly once and repaints without writing', () => {
  const body = buildClickHandler("cont.addEventListener('click', () => {");
  const calls = { hide: 0, render: 0, token: null };
  const run = new Function(
    'hideFrameError',
    'paintOwner',
    'renderGame',
    'request',
    `const h = () => ${body}; h(); return ${JSON.stringify('done')};`,
  );
  run(
    () => { calls.hide += 1; },
    { busy: () => false },
    (token) => { calls.render += 1; calls.token = token; },
    7,
  );
  assert.equal(calls.hide, 1, 'Continue retires the view exactly once');
  assert.equal(calls.render, 1, 'Continue repaints the current frame');
  assert.equal(calls.token, 7, 'repaint uses the live request, no new session');
  // Busy paint owner: still exactly one hide, no render, no duplication.
  const busy = { hide: 0, render: 0 };
  run(
    () => { busy.hide += 1; },
    { busy: () => true },
    () => { busy.render += 1; },
    7,
  );
  assert.deepEqual([busy.hide, busy.render], [1, 0]);
});

test('Retry click writes once for the live owner, retires stale owners', () => {
  const body = buildClickHandler("retry.addEventListener('click', () => {");
  const decisionBody = extractFunctionBody(appSource, 'frameErrorResaveDecision');
  const sigText = '{ sameSession, gateCurrent, menuOpen } = {}';
  function click({ sessionSame, gateCurrent, menuOpen, mode = 'resave' }) {
    const calls = { hide: 0, save: 0, chrome: 0, report: 0 };
    const session = { id: 1 };
    const run = new Function(
      'frameErrorRetryMode',
      'frameErrorOwner',
      'hideFrameError',
      'nativeMenu',
      'gate',
      'session',
      'requestQuickSave',
      'reportError',
      'request',
      'syncChrome',
      'frameErrorResaveDecision',
      `let lastPanelSig = 1;\nconst h = () => ${body}; h();\nreturn lastPanelSig;`,
    );
    const decision = new Function(
      'input',
      `function frameErrorResaveDecision(${sigText})${decisionBody}; return frameErrorResaveDecision(input);`,
    );
    const retired = run(
      mode,
      { session: sessionSame ? session : { id: 2 }, token: 3 },
      () => { calls.hide += 1; },
      { isOpen: () => menuOpen },
      { isCurrent: (token) => gateCurrent && token === 3 },
      session,
      () => { calls.save += 1; },
      () => { calls.report += 1; },
      3,
      () => { calls.chrome += 1; },
      decision,
    );
    return { calls, retired };
  }
  // Live owner, menu closed: exactly one hide + one NEW attempt.
  let r = click({ sessionSame: true, gateCurrent: true, menuOpen: false });
  assert.deepEqual([r.calls.hide, r.calls.save, r.calls.report], [1, 1, 0]);
  // Legitimate newer menu owner: retires with chrome sync, never writes.
  r = click({ sessionSame: true, gateCurrent: true, menuOpen: true });
  assert.deepEqual([r.calls.hide, r.calls.save], [1, 0]);
  assert.equal(r.calls.chrome, 1, 'stale view retires through chrome sync');
  assert.equal(r.retired, null, 'retire path clears the panel signature');
  // Replaced session or moved gate: same retire, no write into the new owner.
  r = click({ sessionSame: false, gateCurrent: true, menuOpen: false });
  assert.deepEqual([r.calls.hide, r.calls.save], [1, 0]);
  r = click({ sessionSame: true, gateCurrent: false, menuOpen: false });
  assert.deepEqual([r.calls.hide, r.calls.save], [1, 0]);
  // Asset-reload mode keeps its path: no save entry from this control.
  r = click({ sessionSame: true, gateCurrent: true, menuOpen: false, mode: 'reload' });
  assert.equal(r.calls.save, 0, 'reload control never starts a save attempt');
});

test('fake-DOM ownership inerts the menu layer under visible recovery', () => {
  const body = extractFunctionBody(appSource, 'syncFrameErrorOwnership');
  const run = new Function('document', 'frameWrap', `function syncFrameErrorOwnership()${body}\nsyncFrameErrorOwnership();`);
  const layer = { inert: false };
  const errorEl = { hidden: false, parentElement: null };
  let appended = 0;
  const frameWrap = {
    get lastElementChild() { return appended > 0 ? errorEl : {}; },
    append(el) { assert.equal(el, errorEl); appended += 1; errorEl.parentElement = frameWrap; },
  };
  errorEl.parentElement = frameWrap;
  const document = { getElementById: (id) => (id === 'frame-error' ? errorEl : id === 'native-menu-layer' ? layer : null) };
  run(document, frameWrap);
  assert.equal(layer.inert, true, 'menu layer inert while recovery shows');
  assert.equal(appended, 1, 'recovery owns stacking last');
  errorEl.hidden = true;
  run(document, frameWrap);
  assert.equal(layer.inert, false, 'hit-testing restored after retire');
});

function evalCondition(prefix) {
  const lineStart = appSource.lastIndexOf('\n', appSource.indexOf(prefix)) + 1;
  const lineEnd = appSource.indexOf('\n', lineStart);
  const line = appSource.slice(lineStart, lineEnd);
  const open = line.indexOf('if (') + 4;
  const close = line.lastIndexOf(') {');
  assert.ok(open > 3 && close > open, `single-line decision found: ${prefix.slice(0, 40)}`);
  const cond = line.slice(open, close);
  assert.ok(!cond.includes('\n'), 'decision is one expression');
  return cond;
}

test('clock freeze owns ticks while resave recovery shows (production decision)', () => {
  const cond = evalCondition('if (paused || minimapController.isOpen()');
  const run = new Function(
    'paused',
    'minimapController',
    'nativeMenu',
    'quickSaveOwnsInput',
    'frameErrorOwnsGameplay',
    `return (${cond});`,
  );
  const closed = { isOpen: () => false };
  assert.equal(run(false, { isOpen: () => false }, closed, () => false, () => true), true, 'error freezes');
  assert.equal(run(false, { isOpen: () => false }, closed, () => false, () => false), false, 'no modal runs');
  assert.equal(run(false, { isOpen: () => false }, { isOpen: () => true }, () => false, () => false), true, 'menu freeze preserved');
  assert.equal(run(false, { isOpen: () => false }, closed, () => true, () => false), true, 'quicksave freeze preserved');
  assert.equal(run(true, { isOpen: () => false }, closed, () => false, () => false), true, 'pause freeze preserved');
});

test('idle timer auto-resume is blocked while resave recovery owns (production decision)', () => {
  const cond = evalCondition('if (session.gamePack?.id !== 1 && isRoomIdle(snap) && !timerRun.running');
  const run = new Function(
    'isRoomIdle',
    'snap',
    'timerRun',
    'paused',
    'mg',
    'nativeMenu',
    'quickSaveOwnsInput',
    'frameErrorOwnsGameplay',
    'session = { gamePack: { id: 2 } }',
    `return (${cond});`,
  );
  const idleArgs = [(s) => s === 'idle', 'idle', { running: false, remainingMs: 5 }, false, null, { isOpen: () => false }, () => false];
  assert.equal(run(...idleArgs, () => true), false, 'no resume under recovery');
  assert.equal(run(...idleArgs, () => false), true, 'single resume after retire');
  assert.equal(run((s) => false, 'idle', { running: false, remainingMs: 5 }, false, null, { isOpen: () => false }, () => false, () => false), false, 'non-idle never resumes');
});

test('STATIC: modal guard precedes room/choice dispatch sites', () => {
  const modalIdx = appSource.indexOf("if (screen === 'game' && frameErrorOwnsGameplay()) {");
  assert.ok(modalIdx > 0, 'modal guard present');
  const quickIdx = appSource.indexOf('quickSaveKeyDecision(phase, mapped.action)');
  // onHandleEvent 0x56974..0x56990 forwards repeats; the pack-1 opt-in
  // remains after the recovery modal guard at this actual dispatch site.
  const popupIdx = appSource.indexOf('isOrdinaryPopupAckEvent(event, GAME_PACK.id === 1, GAME_PACK.id === 1)');
  const choiceIdx = appSource.indexOf("if (screen === 'game' && selecting");
  const switchIdx = appSource.indexOf('switch (mapped.action)');
  assert.ok(quickIdx > 0 && popupIdx > 0 && choiceIdx > 0 && switchIdx > 0, 'dispatch sites present');
  assert.ok(modalIdx > quickIdx, 'modal sits with the game-modal owners');
  assert.ok(modalIdx < popupIdx && modalIdx < choiceIdx && modalIdx < switchIdx, 'modal precedes room/choice dispatch');
});

test('STATIC: recovery panel stacks above the transparent native layers', () => {
  // Reads the UNSCOPED rule's z-index. Pack 4 is a 400x240 landscape game and
  // carries `html[data-pack="4"]` overrides that restate these same selectors to
  // fix their aspect-ratio only; those blocks declare no z-index, and taking the
  // first textual match silently picked one up. Skipping scoped blocks keeps this
  // asserting the base stacking contract. If this starts failing again, the base
  // rule itself lost its z-index -- which is the regression it is here to catch.
  const zOf = (selector) => {
    let at = cssSource.indexOf(selector);
    assert.ok(at >= 0, `stylesheet contains ${selector}`);
    while (at >= 0) {
      const open = cssSource.indexOf('{', at);
      const block = cssSource.slice(open, cssSource.indexOf('}', open));
      // the selector list this block belongs to: back to the previous `}` or start
      const listStart = cssSource.lastIndexOf('}', at) + 1;
      const scoped = cssSource.slice(listStart, open).includes('[data-pack=');
      const m = /z-index\s*:\s*(\d+)/.exec(block);
      if (!scoped && m) return Number(m[1]);
      at = cssSource.indexOf(selector, open);
    }
    assert.fail(`${selector} declares z-index in an unscoped rule`);
    return 0;
  };
  assert.ok(zOf('#frame-error') > zOf('#native-menu-layer'), 'recovery owns hits above menu layer');
  const rule = '.frame-wrap:has(#frame-error:not([hidden]))';
  assert.ok(cssSource.includes(rule), 'visible-error :has guard exists');
});

test('STATIC: failing attempts retire first and gate on the live owner', () => {
  const markers = [
    "showFrameError('저장 화면을 표시하지 못했습니다.'",
    "showFrameError(`저장 실패: ${error.message}`, { retryAction: 'resave'",
  ];
  for (const marker of markers) {
    const at = appSource.indexOf(marker);
    assert.ok(at > 0, `resave failure site present: ${marker.slice(0, 40)}`);
    const before = appSource.slice(Math.max(0, at - 1200), at);
    assert.ok(before.includes('if (!savingValid()) return;'), 'late/stale failure never delivers');
    assert.ok(before.includes('quickSaveState = null'), 'failed attempt retires before recovery shows');
  }
  // S24-04 (pack 1 only): the Quit-tab resave site shows the fixed Korean
  // sentence behind the nativePack1 gate; packs 2-6 keep the exception text
  // in the requestQuickSave tail (see rop1-s24-04-frame-error-keys).
  const quitMarker = "if (nativePack1) showFrameError('저장을 실패했습니다.'";
  const quitAt = appSource.indexOf(quitMarker);
  assert.ok(quitAt > 0, 'pack-1 quit resave site present');
  const quitBefore = appSource.slice(Math.max(0, quitAt - 1200), quitAt);
  assert.ok(quitBefore.includes('if (!savingValid()) return;'), 'late/stale failure never delivers');
  assert.ok(quitBefore.includes('retireNative();'), 'failed attempt retires before recovery shows');
});

test('STATIC: resave path keeps one write; reload geometry untouched', () => {
  const reqAt = appSource.indexOf('async function requestQuickSave');
  const reqEnd = appSource.indexOf('/** Help topic/page steps', reqAt);
  assert.ok(reqAt > 0 && reqEnd > reqAt, 'quicksave entry present');
  assert.equal((appSource.slice(reqAt, reqEnd).match(/saveGame\s*\(/g) ?? []).length, 1, 'exactly one storage call per attempt');
  assert.ok(appSource.includes("'다시 불러오기'"), 'default asset-reload label preserved');
  assert.ok(appSource.includes('cont.hidden = mode'), 'continue stays hidden outside resave');
  assert.ok(appSource.includes('location.reload()'), 'explicit reload recovery preserved');
});
