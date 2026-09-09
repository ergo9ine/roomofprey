/**
 * S15-V02 round-5 review fix: the headless save-failure console capture must
 * swallow ONLY the injected fault and forward every unrelated console.error
 * to the QA runner gate.
 *
 * Native reference: GameData_SaveGame 0x3be64 calls UM_FileWrite at 0x3bfb4,
 * ignores its result and sets _isMustRead=1 at 0x3bfc4; QuitMenu_ProcessSave
 * 0x5b8d4 always calls setPopupMsg(0,0x1e,0x50) at 0x5b91c. The port failure
 * report is the approved ROP1-B08 deviation (src/app.js:6417, 6664 plus
 * '저장을 실패했습니다.'), and scripts/qa-headless.mjs:1983 plus 2158 fail a
 * case on any page console.error. The overrides in tests/headless/cases.mjs
 * (keyboard-native-numeric and save-reload-idle) must therefore capture only
 * the injected fault text and forward all else, and assert exactly one
 * captured message plus the full resave panel text. The save fault is logged
 * after src/storage/saves.js:225 wraps the DOMException into
 * 'saves: storage write failed, prior checkpoint kept: Quota exceeded', so
 * the save-reload filter is /Quota exceeded/ (not the raw
 * 'QuotaExceededError: Quota exceeded' name).
 *
 * This suite executes the exact shipped override arrow functions extracted
 * from tests/headless/cases.mjs with stub window/console, so it drives the
 * production harness code rather than a copy.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', import.meta.url), 'utf8');

function bracedEnd(source, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  throw new Error('unbalanced braces in cases.mjs override');
}

function extractOverride(captureVar) {
  const initMarker = `window.${captureVar} = [];`;
  const initIdx = casesSource.indexOf(initMarker);
  assert.ok(initIdx >= 0, `cases.mjs initializes window.${captureVar}`);
  const assignMarker = 'console.error =';
  const assignIdx = casesSource.indexOf(assignMarker, initIdx);
  assert.ok(assignIdx > initIdx, `cases.mjs assigns console.error after ${captureVar} init`);
  const arrowIdx = casesSource.indexOf('=>', assignIdx);
  assert.ok(arrowIdx > assignIdx, 'override uses an arrow function');
  const openIdx = casesSource.indexOf('{', arrowIdx);
  assert.ok(openIdx > arrowIdx, 'override opens a block');
  const closeIdx = bracedEnd(casesSource, openIdx);
  const fnSource = casesSource.slice(casesSource.indexOf('(', assignIdx), closeIdx + 1);
  assert.ok(fnSource.startsWith('(...)') || fnSource.includes('...args'), 'extracted override is the (...args) function');
  return fnSource;
}

function runOverride(fnSource, windowStub, calls) {
  const factory = new Function('window', `return (${fnSource});`);
  const override = factory(windowStub);
  for (const args of calls) {
    override(...args);
  }
}

function makeWindow(captureVar, origVar) {
  const forwarded = [];
  const windowStub = {
    [captureVar]: [],
    [origVar]: (...args) => {
      forwarded.push(args.map((a) => String(a)).join(' '));
    },
  };
  return { windowStub, forwarded };
}

test('S15-V02 numeric override swallows only the fixture storage fault', () => {
  const fnSource = extractOverride('__numConsoleErrors');
  const { windowStub, forwarded } = makeWindow('__numConsoleErrors', '__numConsoleOrig');
  runOverride(fnSource, windowStub, [
    ['Error: saves: storage write failed, prior checkpoint kept: fixture storage fault'],
    ['UNRELATED-PROBE-ERROR numeric'],
  ]);
  assert.equal(windowStub.__numConsoleErrors.length, 1, 'exactly one injected fault is captured');
  assert.match(windowStub.__numConsoleErrors[0], /fixture storage fault/, 'captured text is the injected fault');
  assert.deepEqual(forwarded, ['UNRELATED-PROBE-ERROR numeric'], 'unrelated console.error is forwarded to the runner gate');
});

test('S15-V02 save-reload override swallows only the Quota exceeded fault', () => {
  const fnSource = extractOverride('__qsConsoleErrors');
  const { windowStub, forwarded } = makeWindow('__qsConsoleErrors', '__qsConsoleOrig');
  runOverride(fnSource, windowStub, [
    ['Error: saves: storage write failed, prior checkpoint kept: Quota exceeded'],
    ['UNRELATED-PROBE-ERROR save-reload'],
  ]);
  assert.equal(windowStub.__qsConsoleErrors.length, 1, 'exactly one injected fault is captured');
  assert.match(windowStub.__qsConsoleErrors[0], /Quota exceeded/, 'captured text is the injected fault');
  assert.deepEqual(forwarded, ['UNRELATED-PROBE-ERROR save-reload'], 'unrelated console.error is forwarded to the runner gate');
});

test('S15-V02 headless cases assert exactly one capture and the full resave panel text', () => {
  assert.ok(casesSource.includes('assert.equal(numConsole.length, 1'), 'numeric case asserts exactly one captured message');
  assert.ok(casesSource.includes('assert.equal(qsConsole.length, 1'), 'save-reload case asserts exactly one captured message');
  const fullPanel = '저장을 실패했습니다. 저장된 진행은 유지됩니다. 아래에서 다시 저장하거나 계속하세요.';
  assert.ok(casesSource.includes(`assert.equal(recoveryShown.text, '${fullPanel}'`), 'numeric case pins the full resave panel text');
  assert.ok(casesSource.includes(`assert.equal(failure.text, '${fullPanel}'`), 'save-reload case pins the full resave panel text');
});
