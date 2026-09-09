/** Quicksave DONE30 post-write late-fault recovery: actual production host consumer.
 *
 * HONEST SCOPE (post-write): this file executes the ACTUAL production
 * bodies extracted from `src/app.js` (never re-typed, never imported —
 * the app module boots on import, so importing it in Node fires real
 * fetch/boot side effects) in a `node:vm` sandbox with controlled
 * dependency spies: the real quick compositor branch
 * (`quickHolds && quickAtPaint`), the real `ackQuickSave`, the real
 * `quickSaveOwnsInput`, the real `frameLoop`, and the real
 * `quickSaveRetryDue` predicate. A faulted private30 composition is
 * observed through actual receipt writes (`quickSavePaint`) and actual
 * schedule calls (`renderGame`), never handwritten receipts.
 *
 * What this file does NOT prove: the initial storage write. No `saveGame`
 * body runs in this scope (the mock only counts unexpected calls, which
 * must stay zero). The complete one-write / real-receipt / once-ack
 * chain is proven by the maintained `save-reload-idle` browser case,
 * which asserts exact `localStorage` quick-slot bytes across write, ack,
 * failure, retry and Continue reload.
 *
 * Adaptation contract: exact export/binding AST shapes are required and
 * the file fails closed on any missing function, ambiguous binding, or
 * changed compositor gate. No `.analysis` imports.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import {
  QUICKSAVE_DONE_TEXT_ID,
  QUICKSAVE_NOTICE_WIDTH,
  QUICKSAVE_SAVING_TEXT_ID,
  QUICKSAVE_PHASE_DONE as PHASE_DONE,
  QUICKSAVE_PHASE_SAVING_OPEN as PHASE_OPEN,
  QUICKSAVE_PHASE_SAVING_WRITE as PHASE_WRITE,
  quickSaveKeyDecision,
} from '../src/ui/native-quicksave.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const readySource = fs.readFileSync(new URL('../src/ui/native-quicksave.js', import.meta.url), 'utf8');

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
function functionMap(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const map = new Map();
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name) {
      if (map.has(node.id.name)) throw new Error(`ambiguous source function ${node.id.name}`);
      map.set(node.id.name, node);
    }
  }
  return { ast, map };
}
function readLiteralConst(source, ast, name) {
  const found = ast.body
    .flatMap((node) => (node.type === 'VariableDeclaration' ? node.declarations : []))
    .filter((decl) => decl.id?.name === name);
  // `export const X = n` arrives as ExportNamedDeclaration wrapping the declaration.
  const exported = ast.body
    .filter((node) => node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'VariableDeclaration')
    .flatMap((node) => node.declaration.declarations)
    .filter((decl) => decl.id?.name === name);
  const all = [...found, ...exported];
  if (all.length !== 1 || all[0].init?.type !== 'Literal' || typeof all[0].init.value !== 'number') {
    throw new Error(`review actual binding ${name}: exact numeric literal required`);
  }
  return all[0].init.value;
}

const appFns = functionMap(appSource);
const readyFns = functionMap(readySource);

// The one real quick compositor gate: exactly one `quickHolds && quickAtPaint` branch.
const branches = [];
walk(appFns.ast, (node) => {
  if (node.type === 'IfStatement' && node.test?.type === 'LogicalExpression'
    && node.test.operator === '&&'
    && node.test.left?.name === 'quickHolds' && node.test.right?.name === 'quickAtPaint') {
    branches.push(node);
  }
});
assert.equal(branches.length, 1, 'exactly one actual quick compositor binding (no guessed fallback)');
const branchBlock = appSource.slice(branches[0].start, branches[0].end);

const readyNode = readyFns.map.get('isQuickSaveAckReady');
assert.ok(readyNode, 'actual readiness function binding');
const readyCode = readySource.slice(readyNode.start, readyNode.end);

const RETRY_MS = readLiteralConst(appSource, appFns.ast, 'QUICKSAVE_RETRY_MS');
const RETRY_START = readLiteralConst(appSource, appFns.ast, 'lastQuickRetry');
assert.equal(RETRY_MS, 120, 'production retry cadence');

function fixture({ fault }) {
  const counts = {
    prepare: 0, commit: 0, present: 0, finish: 0, retry: 0,
    notice: [], extraWrites: 0, privateTarget: false, syncChrome: 0,
  };
  const session = {};
  const target = { private: true };
  const mocks = {
    Date,
    QUICKSAVE_RETRY_MS: RETRY_MS,
    lastQuickRetry: RETRY_START,
    quickHolds: true,
    quickAtPaint: { gen: 4, phase: PHASE_DONE },
    quickSaveState: { gen: 4, phase: PHASE_DONE, session, token: 17 },
    pendingNativeTitleReturn: null,
    quickSavePaint: { gen: 4, seq: 8, phase: PHASE_WRITE },
    quickSaveGen: 4,
    QUICKSAVE_PHASE_DONE: PHASE_DONE,
    QUICKSAVE_PHASE_SAVING_OPEN: PHASE_OPEN,
    QUICKSAVE_PHASE_SAVING_WRITE: PHASE_WRITE,
    QUICKSAVE_DONE_TEXT_ID,
    QUICKSAVE_SAVING_TEXT_ID,
    QUICKSAVE_NOTICE_WIDTH,
    token: 17,
    request: 17,
    session,
    paintedSession: session,
    sceneState: {},
    halt: false,
    screen: 'game',
    paused: false,
    lastSnap: { wait: null },
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastPanelSig: null,
    lastGeometry: null,
    timerRun: { running: false, remainingMs: 0, minutes: 0 },
    roomTimerPaint: null,
    gate: { isCurrent: () => true },
    paintOwner: { isOwner: () => true, finish: () => { counts.finish += 1; }, busy: () => false },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    canvas: { setAttribute() {}, focus() {} },
    stampQuickSavePaint() {},
    syncChrome() { counts.syncChrome += 1; },
    resumeTimer: undefined, // replaced below by the REAL collected body when referenced
    lastPlaytimeTickAlias: 0,
    requestAnimationFrame() {},
    renderGame() { counts.retry += 1; return Promise.resolve(); },
    notify(text) { counts.notice.push(String(text)); },
    saveGame() { counts.extraWrites += 1; },
    describeCommonNoticeDraw: (x) => x,
    menuUiText: (_id, text) => text,
    paintCommonNotice: (t) => {
      counts.privateTarget = t === target;
      if (fault) throw new Error('late required DONE30 stroke');
    },
    renderer: {
      font: {},
      async prepareScene() { counts.prepare += 1; return { status: 'ready' }; },
      commitPreparedScene(_prepared, { choice }) {
        counts.commit += 1;
        choice(target);
        return { status: 'painted' };
      },
      present() { counts.present += 1; },
    },
  };
  // `resumeTimer` must be the REAL production body (it mutates timerRun);
  // drop the placeholder so the collector pulls the actual declaration.
  delete mocks.resumeTimer;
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
  collect(branches[0]);
  for (const name of ['quickSaveOwnsInput', 'ackQuickSave', 'frameLoop']) {
    const fn = appFns.map.get(name);
    assert.ok(fn, `missing actual source ${name}: fail closed, no guessed fallback`);
    definitions.set(name, fn);
    collect(fn);
  }
  const context = vm.createContext(mocks);
  vm.runInContext(
    `${readyCode}\n${[...definitions.values()].map((fn) => appSource.slice(fn.start, fn.end)).join('\n')}\nasync function auditQuick(){${branchBlock}}`,
    context,
  );
  return { counts, context, mocks, definitions: [...definitions.keys()] };
}

test('actual source successful private30 emits the current receipt', async () => {
  const good = fixture({ fault: false });
  await vm.runInContext('auditQuick()', good.context);
  assert.equal(good.counts.privateTarget, true, 'real branch painted the private target');
  assert.equal(good.counts.present, 1, 'exactly one actual present');
  assert.equal(
    vm.runInContext('isQuickSaveAckReady(quickSavePaint, quickSaveState)', good.context),
    true,
    'actual current30 receipt validates against the live owner',
  );
  assert.equal(good.counts.extraWrites, 0, 'post-write scope performs no store write');
});

test('actual current30 ack clears exactly once and forwards nothing', async () => {
  const good = fixture({ fault: false });
  await vm.runInContext('auditQuick()', good.context);
  assert.equal(vm.runInContext('ackQuickSave() === true && quickSaveState === null', good.context), true);
  assert.equal(vm.runInContext('ackQuickSave()', good.context), false, 'retired owner takes no second ack');
  assert.equal(vm.runInContext('quickSaveOwnsInput()', good.context), false, 'owner released');
  // No-owner input routing is a pure production decision (side-effect-free
  // import): with no phase there is nothing to consume or forward.
  assert.equal(quickSaveKeyDecision(null, 'confirm'), null);
  assert.equal(quickSaveKeyDecision(undefined, 'confirm'), null);
});

test('late private30 fault emits no fake receipt, present, or write', async () => {
  const bad = fixture({ fault: true });
  await vm.runInContext('auditQuick()', bad.context);
  assert.equal(bad.counts.privateTarget, true, 'fault struck the real private target');
  assert.equal(bad.counts.present, 0, 'no present on the faulted frame');
  assert.equal(bad.counts.extraWrites, 0, 'no store write on the faulted frame');
  assert.equal(vm.runInContext(`quickSavePaint.phase === ${PHASE_WRITE} && quickSavePaint.seq === 8`, bad.context), true);
});

test('unpainted live DONE cannot acknowledge; real frameLoop schedules retry', async () => {
  const bad = fixture({ fault: true });
  await vm.runInContext('auditQuick()', bad.context);
  assert.equal(vm.runInContext('quickSaveState !== null', bad.context), true, 'failed owner retained');
  assert.equal(vm.runInContext('ackQuickSave()', bad.context), false, 'no ack without the current receipt');
  assert.equal(vm.runInContext('quickSaveState !== null', bad.context), true, 'owner still retained');
  const before = bad.counts.retry;
  for (let i = 1; i <= 20 && vm.runInContext('quickSaveState !== null', bad.context); i++) {
    vm.runInContext(`frameLoop(${i * 50})`, bad.context);
  }
  assert.ok(bad.counts.retry > before, `real frameLoop scheduled same-plan renders (${bad.counts.retry - before})`);
  assert.equal(vm.runInContext('quickSaveState !== null', bad.context), true, 'owner held across schedules');
  assert.equal(bad.counts.extraWrites, 0, 'schedules never rewrite');
});

test('fault removal repaints the same plan: receipt, one ack, stale negatives', async () => {
  const bad = fixture({ fault: true });
  await vm.runInContext('auditQuick()', bad.context);
  // Fault removal is a fixture switch (the production repaint below is the
  // real branch on the same live owner); no receipt is assigned by hand.
  vm.runInContext('paintCommonNotice = (t) => { };', bad.context);
  await vm.runInContext('auditQuick()', bad.context);
  assert.equal(bad.counts.present, 1, 'same-plan repaint presents once');
  assert.equal(
    vm.runInContext('isQuickSaveAckReady(quickSavePaint, quickSaveState)', bad.context),
    true,
    'current receipt validates after the genuine repaint',
  );
  assert.equal(vm.runInContext('ackQuickSave()', bad.context), true, 'one actual acknowledgment');
  assert.equal(vm.runInContext('quickSaveState === null && ackQuickSave() === false', bad.context), true);
  assert.equal(bad.counts.extraWrites, 0, 'recovery performs no store write in this scope');
  // Stale-owner negatives against the retired fixture.
  assert.equal(vm.runInContext(`isQuickSaveAckReady({ gen: 4, seq: 9, phase: ${PHASE_DONE} }, { gen: 5, phase: ${PHASE_DONE} })`, bad.context), false);
  assert.equal(vm.runInContext(`isQuickSaveAckReady({ gen: 4, seq: 9, phase: ${PHASE_DONE} }, null)`, bad.context), false);
  assert.equal(vm.runInContext(`isQuickSaveAckReady({ gen: 4, seq: 7, phase: ${PHASE_WRITE} }, { gen: 4, phase: ${PHASE_DONE} })`, bad.context), false);
});

test('pure-unit labels: production key/touch decisions around the owner (not recovery evidence)', () => {
  // Labeled pure-unit checks on the real side-effect-free decisions. These
  // prove input routing only; recovery is proven by the host consumers above.
  assert.equal(quickSaveKeyDecision(PHASE_OPEN, 'confirm'), 'consume');
  assert.equal(quickSaveKeyDecision(PHASE_WRITE, 'confirm'), 'consume');
  assert.equal(quickSaveKeyDecision(PHASE_DONE, 'confirm'), 'ack-once');
});
