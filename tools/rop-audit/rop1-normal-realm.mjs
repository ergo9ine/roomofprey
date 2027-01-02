// Exact product modules in one isolated VM realm. Importing this tool executes no game.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { Session } from 'node:inspector';
import { getCallSites, TextDecoder, TextEncoder } from 'node:util';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import { freeNames } from './rop1-normal-app-closure.mjs';
import { deriveNormalMiniClockSites } from './rop1-normal-mini-clock.mjs';
import { NORMAL_SOURCE_MODULE_LIMIT_BYTES } from './rop1-normal-source-limit.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const brands = new WeakSet();
const inside = (base, path) => { const r = relative(base, path); return r !== '' && !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep); };
const BRIDGE_NAME = '__ropAuditReadOnlyOwnerReferences';
// Modular Pack-1 source map (all paths are relative to `src/`). Legacy
// synthetic fixtures keep `app.js`; the real host uses the pack entrypoint and
// its extracted lanes. No path here is a job-supplied admission allowlist.
export const NORMAL_LEGACY_ENTRY_PATH = 'app.js';
export const NORMAL_PACK_ENTRY_PATH = 'packs/rop1/index.js';
export const NORMAL_PACK_DESCRIPTOR_PATH = 'packs/rop1/descriptor.js';
export const NORMAL_PACK_HOST_PREFIX = 'packs/rop1/host/';
export const NORMAL_COMMIT_WAITER_PATH = 'packs/rop1/host/options-saves.js';
export const NORMAL_PACK_CLOSURE_USE = 'SOURCE_METADATA_ONLY_MODULAR_PACK1_HOST_EXECUTED_WITH_READ_ONLY_OBSERVER_SUFFIX';
export const NORMAL_RAF_SOURCE_PATHS = Object.freeze([NORMAL_LEGACY_ENTRY_PATH, 'packs/rop1/host/frame-loop.js',
  'packs/rop1/host/boot.js', 'packs/rop1/minigames/controller.js', 'minigames/controller.js']);
const isMiniControllerPath = path => path === 'packs/rop1/minigames/controller.js' || path === 'minigames/controller.js';
export const normalSourceRelative = (path, sourceRoot) => relative(resolve(sourceRoot), resolve(path)).split(sep).join('/');
export const isNormalObserverEntryPath = path => path === NORMAL_LEGACY_ENTRY_PATH || path === NORMAL_PACK_ENTRY_PATH;
export const isNormalCommitWaiterSourcePath = path => path === NORMAL_LEGACY_ENTRY_PATH || path === NORMAL_COMMIT_WAITER_PATH;
export const isNormalPackSourcePath = path => path === NORMAL_PACK_ENTRY_PATH || path === NORMAL_PACK_DESCRIPTOR_PATH
  || path.startsWith(NORMAL_PACK_HOST_PREFIX);
/** Project root that contains the observer entry's `src/` directory. */
export function normalProjectRootOf(entryPath) {
  let current = resolve(entryPath);
  for (;;) {
    if (current.split(sep).at(-1) === 'src') return dirname(current);
    const parent = dirname(current);
    assert.notEqual(parent, current, 'Observer entry must live under a src directory');
    current = parent;
  }
}
/** Source-metadata-only closure for the modular Pack-1 host, stored in place of
 * the monolithic app closure. It records exact working-tree bytes/hashes of the
 * entry, descriptor and `host/*.js` lanes; it never executes or rewrites them. */
export function extractNormalPackSourceClosure(rows) {
  assert.ok(Array.isArray(rows), 'Modular Pack-1 source rows required');
  const files = rows.filter(row => isNormalPackSourcePath(row.path)).map(row => {
    assert.equal(typeof row.path, 'string'); assert.ok(Number.isSafeInteger(row.bytes) && row.bytes > 0);
    assert.match(row.sha256, /^[0-9a-f]{64}$/);
    return { path: row.path, bytes: row.bytes, sha256: row.sha256 };
  }).sort((a, b) => a.path.localeCompare(b.path));
  assert.equal(new Set(files.map(row => row.path)).size, files.length, 'Duplicate modular Pack-1 source path');
  assert.ok(files.some(row => row.path === NORMAL_PACK_ENTRY_PATH), 'Modular Pack-1 entry required');
  return { schema: 'rop1-normal-pack-source-closure-v1', status: 'SOURCE_METADATA_ONLY_MODULAR_PACK1_HOST_NOT_EXECUTED',
    entry: NORMAL_PACK_ENTRY_PATH, files,
    source_sha256: sha(files.map(row => row.path + '\0' + row.sha256 + '\0' + row.bytes).join('\n')) };
}
export function validateNormalPackSourceClosure(manifest, rows) {
  assert.deepEqual(manifest, extractNormalPackSourceClosure(rows), 'Modular Pack-1 source metadata differs');
  return { status: 'MODULAR_PACK1_SOURCE_METADATA_MATCHED', files: manifest.files.length };
}
// Appended read-only observation, not a replacement initializer or body. The
// original app bytes remain an exact prefix. No setter or game action is added.
export const NORMAL_APP_OBSERVER = `\nexport function ${BRIDGE_NAME}() { return {
  screen, session, renderer, request, gate, halt, lastSnap, gameFrame, titleFrame,
  titleMenu, titleMount, nativeMenu, secondary, mg, pendingActions, paintOwner,
  titlePaintBusy, revealShown, pageIndex, lastGeometry, splash, splashTitleReady,
  secondaryMount, timerRun, profile, appHidden, canvas, isRoomIdle,
}; }\n`;

// Separately admitted earned-route suffix. The old suffix and every legacy
// compiled hash stay unchanged. Trusted host copies these observations before
// the input driver can see them; no game action/setter is exported here.
export const NORMAL_EARNED_APP_OBSERVER = `\nexport function ${BRIDGE_NAME}() { return {
  screen, session, renderer, request, gate, halt, lastSnap, gameFrame, titleFrame,
  titleMenu, titleMount, nativeMenu, secondary, mg, pendingActions, paintOwner,
  titlePaintBusy, revealShown, pageIndex, lastGeometry, splash, splashTitleReady,
  secondaryMount, timerRun, profile, appHidden, canvas, isRoomIdle, pagesCache,
}; }\n`;

// First-ending route only. Keep both older observer suffixes byte-identical.
// terminalGo is read by the trusted host and copied to scalar observations;
// no resolver, setter or additional product action is exposed to the driver.
export const NORMAL_FIRST_ENDING_APP_OBSERVER = `\nexport function ${BRIDGE_NAME}() { return {
  screen, session, renderer, request, gate, halt, lastSnap, gameFrame, titleFrame,
  titleMenu, titleMount, nativeMenu, secondary, mg, pendingActions, paintOwner,
  titlePaintBusy, revealShown, pageIndex, lastGeometry, splash, splashTitleReady,
  secondaryMount, timerRun, profile, appHidden, canvas, isRoomIdle, pagesCache, terminalGo,
}; }\n`;

// New two-cycle observer only: preserve all three existing suffix byte strings.
export const NORMAL_SECOND_CYCLE_APP_OBSERVER = NORMAL_FIRST_ENDING_APP_OBSERVER
  .replace('pagesCache, terminalGo,', 'pagesCache, terminalGo, choiceOwner,');

// Modular Pack-1 read-only observer suffixes. The split host keeps its fields
// on the shared host context (`c.state`, `c.dom`, `c.renderer`, `c.gate`,
// `c.api`/`c.ports`), so each suffix captures that context from the existing
// `__ROP1_ON_HOST_CONTEXT__` seam, forwards any earlier observer callback and
// exposes the same canonical field names. `isRoomIdle` is imported from the
// already-static `game/player-actions.js` graph so the entry module needs no
// top-level lexical bindings. No clock read or scheduler call is added.
function packObserver(extraFields = '') {
  return `\nimport { isRoomIdle as __ropAuditIsRoomIdle } from '../../game/player-actions.js';
const __ropAuditPreviousHostContext = globalThis.__ROP1_ON_HOST_CONTEXT__;
let __ropAuditHostContext = null;
globalThis.__ROP1_ON_HOST_CONTEXT__ = c => {
  __ropAuditHostContext = c;
  if (typeof __ropAuditPreviousHostContext === 'function') __ropAuditPreviousHostContext(c);
};
export function ${BRIDGE_NAME}() {
  const c = __ropAuditHostContext;
  return {
    screen: c.state.screen.screen,
    session: c.state.session.session,
    renderer: c.renderer,
    request: c.state.session.request,
    gate: c.gate,
    halt: c.state.session.halt,
    lastSnap: c.state.session.lastSnap,
    gameFrame: c.state.screen.gameFrame,
    titleFrame: c.state.screen.titleFrame,
    titleMenu: c.state.title.titleMenu,
    titleMount: c.state.title.titleMount,
    nativeMenu: c.api?.nativeMenu?.() ?? c.ports?.nativeMenu,
    secondary: c.state.secondary.secondary,
    mg: c.state.minigame.mg,
    pendingActions: c.state.input.pendingActions,
    paintOwner: c.api?.paintOwner?.() ?? c.ports?.paintOwner,
    titlePaintBusy: c.state.title.titlePaintBusy,
    revealShown: c.state.screen.revealShown,
    pageIndex: c.state.screen.pageIndex,
    lastGeometry: c.state.screen.lastGeometry,
    splash: c.state.screen.splash,
    splashTitleReady: c.state.screen.splashTitleReady,
    secondaryMount: c.state.secondary.secondaryMount,
    timerRun: c.state.timers.timerRun,
    profile: c.state.session.profile,
    appHidden: c.state.chrome.appHidden,
    canvas: c.dom.canvas ?? c.canvas,
    isRoomIdle: __ropAuditIsRoomIdle${extraFields}
  };
}
`;
}
export const NORMAL_PACK_OBSERVER = packObserver();
export const NORMAL_EARNED_PACK_OBSERVER = packObserver(',\n    pagesCache: c.state.screen.pagesCache');
export const NORMAL_FIRST_ENDING_PACK_OBSERVER = packObserver(',\n    pagesCache: c.state.screen.pagesCache,\n    terminalGo: c.state.terminal.terminalGo');
export const NORMAL_SECOND_CYCLE_PACK_OBSERVER = packObserver(',\n    pagesCache: c.state.screen.pagesCache,\n    terminalGo: c.state.terminal.terminalGo,\n    choiceOwner: c.state.choice.choiceOwner');

// The two existing paint-receipt waiters have exactly two elapsed reads each:
// the deadline and the polling comparison (the latter is also reached after an
// await). Their real sleeps/timers stay untouched; a read samples the clock
// named below, never advances it and never manufactures a paint receipt.
//  - ensureQuickSaveCommit historically measures GAME_LOGICAL time.
//  - ensureSavingCommit is QuitMenu's saving-paint watchdog: HOST_WALL time.
// The modular Pack-1 lanes moved both functions into
// `packs/rop1/host/options-saves.js`; there each waiter samples a local
// `commitWallNow()` wrapper around the host wall clock. Both shapes are
// recognized structurally, and the modular helper shape names its own scope.
// reviewed_sha256 DOCUMENTS the exact function bytes whose clock domain was
// reviewed. Like the whole-file source epochs it is provenance, not a gate:
// admission is structural (commitWaiterRoles) and an edited function is only
// recorded as 'unreviewed' with its actual hash. Anything the structure does
// not identify uniquely stays denied at the call site (explicit, fail closed).
const HOST_WALL_COMMIT_WAITER_SCOPE = 'EXACT_OPTIONS_SAVES_COMMIT_WAITER_WALL_CLOCK';
const COMMIT_WAITERS = Object.freeze({
  ensureQuickSaveCommit: Object.freeze({ reviewed_sha256: 'a0df8670c501868a4ddedc0883ec88eb66cdbb4ee99e5ed4634fcb878948cae7',
    async_scope: 'EXACT_QUICKSAVE_COMMIT_LOGICAL_CLOCK' }),
  ensureSavingCommit: Object.freeze({ reviewed_sha256: '27f800be7e308d2237096034300946eb422a8709e54273d99ebb5c70dae9388f',
    async_scope: 'EXACT_SAVING_COMMIT_WALL_CLOCK' }),
});
const FUNCTION_NODE = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;
const isClockCall = node => node?.type === 'CallExpression' && node.callee?.type === 'MemberExpression' && !node.callee.computed
  && node.callee.property.name === 'now' && node.callee.object.type === 'Identifier' && ['Date', 'performance'].includes(node.callee.object.name);
const isPlainDateNow = node => isClockCall(node) && node.callee.object.name === 'Date' && !node.optional && !node.callee.optional && node.arguments.length === 0;
function* childNodes(node) {
  for (const [key, value] of Object.entries(node)) {
    if (['loc', 'start', 'end'].includes(key)) continue;
    if (Array.isArray(value)) { for (const child of value) if (child?.type) yield child; }
    else if (value?.type) yield value;
  }
}
function clockCallsWithin(root) {
  const calls = [];
  (function visit(node) { if (isClockCall(node)) calls.push(node); for (const child of childNodes(node)) visit(child); })(root);
  return calls;
}
const conditionOperands = test => test.type === 'LogicalExpression' ? [...conditionOperands(test.left), ...conditionOperands(test.right)] : [test];
/** Local zero-argument wrappers (`const commitWallNow = () => rop1WallNow(host)`)
 * are the modular options-saves clock seam. Only the exact host-wall helpers
 * are recognized; the wrapper must be declared in this function body. */
function commitWallHelpers(fn) {
  const helpers = new Set();
  for (const row of fn.body.body) if (row.type === 'VariableDeclaration') for (const declarator of row.declarations) {
    const init = declarator.init;
    if (declarator.id.type !== 'Identifier' || init?.type !== 'ArrowFunctionExpression' || init.async || init.params.length !== 0) continue;
    const body = init.body;
    const hostWall = body?.type === 'CallExpression' && !body.optional && body.callee.type === 'Identifier'
      && ['rop1WallNow', 'rop1PerfNow'].includes(body.callee.name);
    if (hostWall || isPlainDateNow(body)) helpers.add(declarator.id.name);
  }
  return helpers;
}
const commitNowCall = (node, helpers) => isPlainDateNow(node) || (node?.type === 'CallExpression' && !node.optional
  && node.arguments.length === 0 && node.callee.type === 'Identifier' && helpers.has(node.callee.name));
/** The deadline read (`const D = Date.now() + ...` directly in the function body) and the polling read (`Date.now() >= D` /
 * `> D` as an operand of an `if` condition, never inside a nested closure). Each must be unique: zero or several candidates is an
 * ambiguity and nothing is admitted. Statement positions are deliberately not pinned, so inserting or reordering lines is an edit,
 * not a fault. The modular `commitWallNow()` wrapper is admitted through the same two roles. */
function commitWaiterRoles(fn) {
  const helpers = commitWallHelpers(fn), deadlines = [];
  for (const row of fn.body.body) if (row.type === 'VariableDeclaration') for (const declarator of row.declarations) {
    const init = declarator.init;
    if (declarator.id.type === 'Identifier' && init?.type === 'BinaryExpression' && init.operator === '+' && commitNowCall(init.left, helpers))
      deadlines.push({ call: init.left, name: declarator.id.name, host_wall: !isPlainDateNow(init.left) });
  }
  if (deadlines.length !== 1) return { reason: deadlines.length ? 'AMBIGUOUS_DEADLINE_INITIALIZER' : 'NO_DEADLINE_INITIALIZER' };
  const [{ call: deadline, name, host_wall: hostWall }] = deadlines, polls = [];
  (function visit(node) {
    if (FUNCTION_NODE.test(node.type)) return;
    if (node.type === 'IfStatement') for (const operand of conditionOperands(node.test))
      if (operand.type === 'BinaryExpression' && ['>=', '>'].includes(operand.operator) && commitNowCall(operand.left, helpers)
        && operand.right.type === 'Identifier' && operand.right.name === name) polls.push(operand.left);
    for (const child of childNodes(node)) visit(child);
  })(fn.body);
  if (polls.length !== 1) return { reason: polls.length ? 'AMBIGUOUS_POLL_COMPARISON' : 'NO_POLL_COMPARISON' };
  return { deadline, poll: polls[0], host_wall: hostWall };
}
const clockRow = (call, extra = {}) => ({ kind: call.callee.object?.name ?? call.callee.name ?? 'UNKNOWN', call_line: call.loc.start.line,
  call_column: call.loc.start.column + 1, start: call.start, end: call.end, ...extra });
function reviewCommitWaiters(source, ast) {
  const records = [], admitted = new Map();
  const declared = ast.body.map(row => row.type === 'ExportNamedDeclaration' ? row.declaration : row).filter(row => row?.type === 'FunctionDeclaration');
  for (const [name, policy] of Object.entries(COMMIT_WAITERS)) {
    const matches = declared.filter(fn => fn.id?.name === name);
    if (matches.length === 0) { records.push({ function_name: name, status: 'missing', reason: 'NO_TOP_LEVEL_FUNCTION_DECLARATION',
      reviewed_sha256: policy.reviewed_sha256, sha256: null, admitted_sites: [], unadmitted_clock_sites: [] }); continue; }
    for (const fn of matches) {
      const actual = sha(source.slice(fn.start, fn.end)), clocks = clockCallsWithin(fn);
      const roles = matches.length === 1 && fn.async && !fn.generator ? commitWaiterRoles(fn)
        : { reason: matches.length > 1 ? 'AMBIGUOUS_FUNCTION_DECLARATION' : 'NOT_A_PLAIN_ASYNC_DECLARATION' };
      const base = { function_name: name, reviewed_sha256: policy.reviewed_sha256, sha256: actual, line: fn.loc.start.line };
      if (!roles.deadline) {
        records.push({ ...base, status: 'unadmitted', reason: roles.reason, admitted_sites: [], unadmitted_clock_sites: clocks.map(call => clockRow(call)) });
        continue;
      }
      const status = actual === policy.reviewed_sha256 ? 'reviewed' : 'unreviewed';
      const scope = { async_scope: roles.host_wall ? HOST_WALL_COMMIT_WAITER_SCOPE : policy.async_scope,
        ...(status === 'unreviewed' ? { function_review: 'unreviewed', function_sha256: actual } : {}) };
      for (const call of [roles.deadline, roles.poll]) admitted.set(call.start, scope);
      records.push({ ...base, status, reason: null,
        admitted_sites: [clockRow(roles.deadline, { role: 'deadline' }), clockRow(roles.poll, { role: 'poll' })],
        unadmitted_clock_sites: clocks.filter(call => call !== roles.deadline && call !== roles.poll).map(call => clockRow(call)) });
    }
  }
  return { records, admitted };
}
/** Per-function record for the two commit waiters: the ACTUAL function hash, its reviewed hash, the structurally admitted sites and any
 * other clock site found inside the function (reported, never admitted).
 * status: 'reviewed' (exact reviewed bytes), 'unreviewed' (edited, same two roles, still admitted), 'unadmitted' (present but the
 * roles are missing or ambiguous: nothing admitted), 'missing' (no top-level declaration). Never throws for an edit; unparsable source
 * still throws. */
export function commitWaiterReview(source) {
  return reviewCommitWaiters(source, parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true })).records;
}
/** Console warning once per call for each waiter that is not exactly the reviewed bytes. Never throws: this is provenance, not a gate. */
export function warnUnreviewedCommitWaiters(records, { includeMissing = false, warn = (...args) => console.warn(...args) } = {}) {
  let warned = 0;
  for (const record of records) {
    if (record.status === 'reviewed' || (record.status === 'missing' && !includeMissing)) continue;
    warn('[rop-audit] WARNING: ' + record.function_name + ' is ' + record.status.toUpperCase() + ' (actual sha256 ' + record.sha256 + ', reviewed '
      + record.reviewed_sha256 + ')' + (record.reason ? ' [' + record.reason + ']' : '') + '; ' + record.admitted_sites.length + ' clock site(s) admitted, '
      + record.unadmitted_clock_sites.length + ' other clock site(s) denied at the call. Actual hash is recorded in the realm inventory.');
    warned++;
  }
  return warned;
}

/** Lexical call sites, not arbitrary filename/line allowlist supplied by a job. */
export function clockSites(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  // requestQuickSave samples the playtime clock synchronously, before its
  // first suspension. Do not admit its later clocks or any nested closure.
  // The broker additionally requires the legacy observer entry module and its
  // exact compiled VM source.
  const quickSavePrefixes = new Set();
  const commitWaiterScopes = reviewCommitWaiters(source, ast).admitted;
  for (const statement of ast.body) {
    const fn = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (fn?.type !== 'FunctionDeclaration' || !fn.async || fn.id?.name !== 'requestQuickSave') continue;
    let firstAwait = Infinity;
    function findAwait(node) {
      if (!node?.type) return;
      if (node.type === 'AwaitExpression') firstAwait = Math.min(firstAwait, node.start);
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(findAwait);
        else if (value?.type) findAwait(value);
      }
    }
    findAwait(fn.body);
    const candidates = fn.body.body.flatMap(row => {
      const assignment = row.type === 'ExpressionStatement' ? row.expression : null;
      const call = assignment?.type === 'AssignmentExpression' && assignment.operator === '='
        && assignment.left.type === 'Identifier' && assignment.left.name === 'lastPlaytimeTick' ? assignment.right : null;
      const callee = call?.type === 'CallExpression' && !call.optional && call.arguments.length === 0 ? call.callee : null;
      return callee?.type === 'MemberExpression' && !callee.computed && !callee.optional
        && callee.object.type === 'Identifier' && callee.object.name === 'Date' && callee.property.name === 'now' ? [call] : [];
    });
    if (candidates.length === 1 && candidates[0].end < firstAwait) quickSavePrefixes.add(candidates[0].start);
  }
  const rows = [];
  function walk(node, functions = []) {
    if (!node || typeof node !== 'object') return;
    const next = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)
      ? [...functions, node] : functions;
    const callee = node.type === 'CallExpression' ? node.callee : null;
    if (callee?.type === 'MemberExpression' && !callee.computed && callee.property.name === 'now'
      && callee.object.type === 'Identifier' && ['Date', 'performance'].includes(callee.object.name)) {
      rows.push({ kind: callee.object.name, line: callee.property.loc.start.line, column: callee.property.loc.start.column + 1,
        call_line: node.loc.start.line, call_column: node.loc.start.column + 1,
        start: node.start, end: node.end, sha256: sha(source.slice(node.start, node.end)),
        function_name: next.at(-1)?.id?.name ?? null, async: next.some(f => f.async === true),
        ...(quickSavePrefixes.has(node.start) ? { async_prefix: 'QUICKSAVE_BEFORE_FIRST_AWAIT' } : {}),
        ...(commitWaiterScopes.get(node.start) ?? {}) });
    }
    for (const [key, value] of Object.entries(node)) {
      if (['loc', 'start', 'end'].includes(key)) continue;
      if (Array.isArray(value)) { for (const child of value) if (child?.type) walk(child, next); }
      else if (value?.type) walk(value, next);
    }
  }
  walk(ast);
  return rows;
}

/** Fixed original-source RAF owners. This is not a job-supplied site allowlist.
 * `app.js` is the legacy monolithic owner; modular Pack-1 owns the same pump in
 * `packs/rop1/host/frame-loop.js` (`rop1RequestFrame(c, loop)`) and starts it in
 * `packs/rop1/host/boot.js` (`request(callback)` inside `startFramePump`). */
export function rafOwnershipSites(source, sourcePath) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  const rows = [], normalizedPath = String(sourcePath).replaceAll('\\', '/').replace(/^src\//, '');
  const modularMiniFactory = isMiniControllerPath(normalizedPath) && ast.body.some(row => {
    const declaration = row.type === 'ExportNamedDeclaration' ? row.declaration : row;
    return declaration?.type === 'FunctionDeclaration' && declaration.id?.name === 'createMiniGameController';
  });
  function member(node, object, property) {
    return node?.type === 'MemberExpression' && !node.computed && !node.optional && node.object.type === 'Identifier'
      && node.object.name === object && node.property.name === property;
  }
  function frameId(node) {
    return node?.type === 'MemberExpression' && !node.computed && !node.optional && node.object.type === 'ThisExpression'
      && node.property.name === '_frameId';
  }
  function miniCallback(node) {
    if (node?.type !== 'ArrowFunctionExpression' || node.async || node.params.length !== 1
      || node.params[0].type !== 'Identifier') return false;
    const call = node.body, callee = call?.callee;
    return call?.type === 'CallExpression' && !call.optional && callee?.type === 'MemberExpression' && !callee.computed && !callee.optional
      && callee.object.type === 'ThisExpression' && callee.property.name === '_frame'
      && call.arguments.length === 1 && call.arguments[0].type === 'Identifier'
      && call.arguments[0].name === node.params[0].name;
  }
  function walk(node, functions = [], methodName = null) {
    if (!node || typeof node !== 'object') return;
    const next = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)
      ? [...functions, node.id?.name ?? methodName ?? null] : functions;
    if (node.type === 'CallExpression' && !node.optional) {
      const callee = node.callee, fn = next.at(-1), args = node.arguments;
      let operation = null, role = null, location = null;
      if (normalizedPath === NORMAL_LEGACY_ENTRY_PATH && next.length === 1 && ['frameLoop', 'boot'].includes(fn)
        && callee.type === 'Identifier' && callee.name === 'requestAnimationFrame'
        && args.length === 1 && args[0].type === 'Identifier' && args[0].name === 'frameLoop') {
        operation = 'request'; role = 'app'; location = callee.loc.start;
      } else if (normalizedPath === 'packs/rop1/host/frame-loop.js' && next.length === 1 && fn === 'frameLoopBody'
        && callee.type === 'Identifier' && callee.name === 'rop1RequestFrame' && args.length === 2
        && args[0].type === 'Identifier' && args[0].name === 'c' && args[1].type === 'Identifier' && args[1].name === 'loop') {
        operation = 'request'; role = 'app'; location = callee.loc.start;
      } else if (normalizedPath === 'packs/rop1/host/boot.js' && next.length === 1 && fn === 'startFramePump'
        && callee.type === 'Identifier' && callee.name === 'request' && args.length === 1
        && args[0].type === 'ArrowFunctionExpression' && !args[0].async && args[0].params.length === 1
        && args[0].params[0].type === 'Identifier') {
        operation = 'request'; role = 'app'; location = callee.loc.start;
      } else if (isMiniControllerPath(normalizedPath) && modularMiniFactory && next.length === 2
        && ['createMiniGameController', 'createFrameMethods'].includes(next[0]) && fn === '_schedule'
        && member(callee, 'scheduler', 'requestFrame') && miniCallback(args[0])) {
        operation = 'request'; role = 'imported-mini'; location = callee.property.loc.start;
      } else if (isMiniControllerPath(normalizedPath) && modularMiniFactory && next.length === 2
        && ['createMiniGameController', 'createFrameMethods'].includes(next[0]) && fn === '_stopFrames'
        && member(callee, 'scheduler', 'cancelFrame') && frameId(args[0])) {
        operation = 'cancel'; role = 'imported-mini'; location = callee.property.loc.start;
      }
      if (operation) rows.push({ operation, role, line: location.line, column: location.column + 1,
        call_line: node.loc.start.line, call_column: node.loc.start.column + 1, start: node.start, end: node.end,
        sha256: sha(source.slice(node.start, node.end)), function_name: fn });
    }
    for (const [key, value] of Object.entries(node)) {
      if (['loc', 'start', 'end'].includes(key)) continue;
      const hint = key === 'value' && node.type === 'Property' && node.method && !node.computed
        ? node.key.name ?? node.key.value : null;
      if (Array.isArray(value)) { for (const child of value) if (child?.type) walk(child, next); }
      else if (value?.type) walk(value, next, hint);
    }
  }
  walk(ast); return rows;
}

// Modular Pack-1 lexical facts. State factories and lane API registrations
// turn former app.js module-level names into object-literal keys; collecting
// those keys (plus top-level declarations/imports) is the split-host analogue
// of the legacy single-module binding scan.
const isStateFactoryName = name => name === 'createRop1HostContextBase' || /^createRop1.*State$/.test(name);
function addObjectPropertyKeys(root, defined) {
  (function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'ObjectExpression') for (const property of node.properties) {
      if (property.type !== 'Property' || property.computed) continue;
      const key = property.key;
      if (key.type === 'Identifier') defined.add(key.name);
      else if (key.type === 'Literal' && typeof key.value === 'string') defined.add(key.value);
    }
    for (const child of childNodes(node)) visit(child);
  })(root);
}
function addPackModuleBindings(ast, defined) {
  function bindings(node) { if (!node) return; if (node.type === 'Identifier') defined.add(node.name);
    else if (node.type === 'ObjectPattern') for (const p of node.properties) bindings(p.value ?? p.argument);
    else if (node.type === 'ArrayPattern') for (const p of node.elements) bindings(p);
    else if (node.type === 'AssignmentPattern') bindings(node.left); else if (node.type === 'RestElement') bindings(node.argument); }
  for (const original of ast.body) {
    const n = ['ExportNamedDeclaration', 'ExportDefaultDeclaration'].includes(original.type) ? original.declaration : original;
    if (n?.type === 'VariableDeclaration') for (const d of n.declarations) bindings(d.id);
    if (['FunctionDeclaration', 'ClassDeclaration'].includes(n?.type)) bindings(n.id);
    if (original.type === 'ImportDeclaration') for (const i of original.specifiers) bindings(i.local);
  }
  (function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && isStateFactoryName(node.id?.name)) addObjectPropertyKeys(node.body, defined);
    if (node.type === 'VariableDeclaration') for (const declarator of node.declarations) {
      if (declarator.id.type === 'Identifier' && isStateFactoryName(declarator.id.name) && declarator.init)
        addObjectPropertyKeys(declarator.init, defined);
    }
    if (node.type === 'CallExpression' && !node.optional && node.callee.type === 'Identifier'
      && node.callee.name === 'registerRop1LaneApi' && node.arguments[1]?.type === 'ObjectExpression')
      addObjectPropertyKeys(node.arguments[1], defined);
    for (const child of childNodes(node)) visit(child);
  })(ast);
}

export function validateNormalObserver(source, earnedObserver = false, firstEndingObserver = false, secondCycleObserver = false) {
  assert.equal(typeof earnedObserver, 'boolean', 'Literal earned observer profile');
  assert.equal(typeof firstEndingObserver, 'boolean', 'Literal first-ending observer profile');
  assert.ok(!firstEndingObserver || earnedObserver, 'First-ending observer requires earned route profile');
  assert.equal(typeof secondCycleObserver, 'boolean');
  assert.ok(!secondCycleObserver || firstEndingObserver, 'Second cycle requires the first-ending observer');
  const suffix = secondCycleObserver ? NORMAL_SECOND_CYCLE_APP_OBSERVER : firstEndingObserver ? NORMAL_FIRST_ENDING_APP_OBSERVER : earnedObserver ? NORMAL_EARNED_APP_OBSERVER : NORMAL_APP_OBSERVER;
  const packSuffix = secondCycleObserver ? NORMAL_SECOND_CYCLE_PACK_OBSERVER : firstEndingObserver ? NORMAL_FIRST_ENDING_PACK_OBSERVER : earnedObserver ? NORMAL_EARNED_PACK_OBSERVER : NORMAL_PACK_OBSERVER;
  if (typeof source === 'string') {
    const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), defined = new Set();
    function bindings(node) { if (!node) return; if (node.type === 'Identifier') defined.add(node.name);
      else if (node.type === 'ObjectPattern') for (const p of node.properties) bindings(p.value ?? p.argument);
      else if (node.type === 'ArrayPattern') for (const p of node.elements) bindings(p);
      else if (node.type === 'AssignmentPattern') bindings(node.left); else if (node.type === 'RestElement') bindings(node.argument); }
    for (const original of ast.body) { const n = original.type === 'ExportNamedDeclaration' ? original.declaration : original;
      if (n?.type === 'VariableDeclaration') for (const d of n.declarations) bindings(d.id);
      if (['FunctionDeclaration', 'ClassDeclaration'].includes(n?.type)) bindings(n.id);
      if (n?.type === 'ImportDeclaration') for (const i of n.specifiers) bindings(i.local); }
    const needed = freeNames(suffix); for (const name of needed) assert.ok(defined.has(name), 'Unknown read-only observer binding: ' + name);
    return { names: needed, observer_sha256: sha(suffix), state_writes: false };
  }
  assert.ok(Array.isArray(source) && source.length > 0, 'Application source string or Pack-1 source records');
  const defined = new Set();
  for (const record of source) {
    assert.ok(record && typeof record === 'object' && !Array.isArray(record), 'Plain Pack-1 source record');
    assert.equal(typeof record.path, 'string'); assert.ok(record.path.length > 0, 'Non-empty Pack-1 source path');
    assert.equal(typeof record.source, 'string', 'Pack-1 source text');
    addPackModuleBindings(parse(record.source, { ecmaVersion: 'latest', sourceType: 'module' }), defined);
  }
  const needed = freeNames(suffix); for (const name of needed) assert.ok(defined.has(name), 'Unknown read-only observer binding: ' + name);
  return { names: needed, observer_sha256: sha(packSuffix), state_writes: false };
}

/**
 * The factory owns the clock, module cache and source registry. No VM context,
 * arbitrary eval/compiler, mutable provider or site-registration API escapes.
 * codeGeneration is disabled; product modules are compiled only from readSource.
 * SourceTextModule's private instance + exact retained bytes admit each site.
 */
export function createNormalRealm({ root, readSource, platform, observe = () => {}, startMs = 100000, bridge = true, frameQueue, miniClockAlias = false, earnedObserver = false, firstEndingObserver = false, secondCycleObserver = false }) {
  assert.equal(typeof vm.SourceTextModule, 'function', 'Normal realm requires --experimental-vm-modules; no fallback execution');
  assert.equal(typeof readSource, 'function'); assert.ok(Number.isSafeInteger(startMs) && startMs >= 0);
  assert.equal(typeof miniClockAlias, 'boolean', 'Literal boolean miniClockAlias required');
  assert.equal(typeof earnedObserver, 'boolean', 'Literal boolean earnedObserver required');
  assert.equal(typeof firstEndingObserver, 'boolean', 'Literal boolean firstEndingObserver required');
  assert.ok(!firstEndingObserver || earnedObserver, 'First-ending observer requires earned route profile');
  assert.equal(typeof secondCycleObserver, 'boolean');
  assert.ok(!secondCycleObserver || firstEndingObserver, 'Second cycle requires the first-ending observer');
  root = resolve(root); const sourceRoot = resolve(root, 'src');
  // The queue is a trusted host platform capability, not a security boundary.
  // Capture only its two own data functions; no mutable configuration or caller
  // site registry is supplied. Existing realms with no capability are unchanged.
  let rafQueue = null;
  if (frameQueue !== undefined) {
    assert.ok(frameQueue && Object.getPrototypeOf(frameQueue) === Object.prototype, 'Plain RAF queue capability required');
    assert.deepEqual(Reflect.ownKeys(frameQueue).sort(), ['cancel', 'request']);
    const descriptors = Object.getOwnPropertyDescriptors(frameQueue);
    for (const name of ['request', 'cancel']) assert.ok(Object.hasOwn(descriptors[name], 'value')
      && typeof descriptors[name].value === 'function', 'Own RAF queue data function required: ' + name);
    rafQueue = Object.freeze({ request: descriptors.request.value, cancel: descriptors.cancel.value });
  }
  let time = startMs, running = false, closed = false, reads = 0, denied = 0;
  const modules = new Map(), ledger = [], timers = new Set();
  const rafIds = new Map(), rafLedger = []; let rafRequests = 0, rafCancels = 0, rafDenied = 0;
  const inspector = new Session(), scripts = new Map();
  const realmName = 'ROP1 normal ' + randomBytes(16).toString('hex');
  let contextId = null;
  inspector.connect();
  inspector.on('Runtime.executionContextCreated', ({ params }) => {
    if (params.context.name === realmName) { assert.equal(contextId, null); contextId = params.context.id; }
  });
  inspector.on('Debugger.scriptParsed', ({ params }) => scripts.set(String(params.scriptId), params));
  for (const method of ['Runtime.enable', 'Debugger.enable']) {
    let done = false, error = null;
    inspector.post(method, (e) => { error = e; done = true; });
    assert.ok(done && !error, 'Passive inspector registration must finish before realm creation');
  }
  const emit = (kind, data = {}) => { const row = structuredClone({ index: ledger.length, kind, clock_ms: time, ...data });
    ledger.push(row); observe(structuredClone(row)); return structuredClone(row); };
  // RAF attribution has its own optional ledger; legacy clock/lifecycle receipts
  // never acquire new event kinds, including when the new capability is used.
  const emitRaf = (kind, data = {}) => { const row = structuredClone({ index: rafLedger.length, kind, clock_ms: time, ...data });
    rafLedger.push(row); return structuredClone(row); };
  function sample(kind) {
    assert.ok(running && !closed, 'Clock read outside admitted module execution');
    // Native scriptId is bound by passive Debugger/Runtime receipts to this
    // exact VM context and compiled bytes. Identical names/locations or even
    // identical source in another context cannot impersonate this caller.
    const caller = getCallSites(8)[2];
    const identifier = caller?.scriptName; const admitted = modules.get(identifier);
    const script = scripts.get(String(caller?.scriptId));
    const line = caller?.lineNumber, column = caller?.columnNumber;
    const site = admitted?.sites.find(s => s.kind === kind && s.line === line && s.column === column);
    const quickSavePrefix = admitted?.relative_path === NORMAL_LEGACY_ENTRY_PATH
      && site?.async_prefix === 'QUICKSAVE_BEFORE_FIRST_AWAIT';
    const commitWaiterOwner = admitted && isNormalCommitWaiterSourcePath(admitted.relative_path);
    const quickSaveCommit = commitWaiterOwner && (site?.async_scope === 'EXACT_QUICKSAVE_COMMIT_LOGICAL_CLOCK'
      || site?.async_scope === HOST_WALL_COMMIT_WAITER_SCOPE);
    const savingCommitWall = commitWaiterOwner && (site?.async_scope === 'EXACT_SAVING_COMMIT_WALL_CLOCK'
      || site?.async_scope === HOST_WALL_COMMIT_WAITER_SCOPE);
    if (!admitted || !site || (site.async && !quickSavePrefix && !quickSaveCommit && !savingCommitWall) || script?.executionContextId !== contextId
      || script.hash !== admitted.compiled_sha256 || admitted.module.context !== context) {
      denied++; emit('clock-denied', { clock_kind: kind, identifier: identifier ?? null, line, column,
        script_id: String(caller?.scriptId), actual_context_id: script?.executionContextId ?? null, expected_context_id: contextId,
        actual_script_hash: script?.hash ?? null, expected_script_hash: admitted?.compiled_sha256 ?? null, site_found: Boolean(site),
        reason: site?.async ? 'ASYNC_CLOCK_CALL_UNSUPPORTED' : 'UNKNOWN_OR_UNBOUND_CLOCK_CALL' });
      throw new Error('NORMAL_CLOCK_UNSUPPORTED: ' + kind + ':' + identifier + ':' + line + ':' + column);
    }
    reads++; const value = savingCommitWall ? NativeDate.now() : time;
    emit('clock-read', { clock_kind: kind, clock_domain: savingCommitWall ? 'HOST_WALL' : 'GAME_LOGICAL', value, identifier, source_sha256: admitted.original_sha256,
      script_id: String(caller.scriptId), execution_context_id: contextId, compiled_sha256: script.hash, site });
    return value;
  }
  function logicalDateNow() { return sample('Date'); }
  function logicalPerformanceNow() { return sample('performance'); }
  function admitRaf(operation) {
    assert.ok(running && !closed, 'RAF request outside admitted module execution');
    // Bound native scheduler functions remain transparent in V8 getCallSites:
    // this is the actual original caller, not a filename or callback guess.
    const caller = getCallSites(8)[2], identifier = caller?.scriptName, admitted = modules.get(identifier);
    const script = scripts.get(String(caller?.scriptId));
    const line = caller?.lineNumber, column = caller?.columnNumber;
    const site = admitted?.raf_sites.find(s => s.operation === operation && s.line === line && s.column === column);
    if (!admitted || !site || script?.executionContextId !== contextId || script.hash !== admitted.compiled_sha256
      || admitted.module.context !== context) {
      rafDenied++; emitRaf('raf-owner-denied', { operation, identifier: identifier ?? null, line, column,
        script_id: String(caller?.scriptId), actual_context_id: script?.executionContextId ?? null,
        expected_context_id: contextId, actual_script_hash: script?.hash ?? null,
        expected_script_hash: admitted?.compiled_sha256 ?? null, site_found: Boolean(site), reason: 'UNKNOWN_OR_UNBOUND_RAF_CALL' });
      throw new Error('NORMAL_RAF_UNSUPPORTED: ' + operation + ':' + identifier + ':' + line + ':' + column);
    }
    return { operation, role: site.role, identifier, source_sha256: admitted.original_sha256,
      compiled_sha256: script.hash, script_id: String(caller.scriptId), execution_context_id: contextId, site };
  }
  function ownedRequestAnimationFrame(callback) {
    const ownership = admitRaf('request'); assert.equal(typeof callback, 'function', 'Original RAF callback required');
    // Pass the exact callback through. This broker does not call it, wrap it,
    // manufacture a pulse, advance a clock, or replace registration order.
    const id = rafQueue.request(ownership.role, callback, structuredClone(ownership));
    assert.ok(Number.isSafeInteger(id) && id > 0 && !rafIds.has(id), 'Fresh positive RAF id required');
    rafIds.set(id, ownership.role); rafRequests++; emitRaf('raf-owner-request', { id, ownership }); return id;
  }
  function ownedCancelAnimationFrame(id) {
    const ownership = admitRaf('cancel');
    assert.ok(Number.isSafeInteger(id) && id > 0 && rafIds.get(id) === ownership.role, 'RAF cancellation must name this source owner');
    // History is retained: cancellation of an already-run/cancelled own id has
    // normal queue no-op semantics, but an unknown or another owner's id fails.
    rafQueue.cancel(id, structuredClone(ownership)); rafCancels++; emitRaf('raf-owner-cancel', { id, ownership });
  }
  function rafScriptReceipts() {
    if (!rafQueue) return [];
    const receipts = [], ids = new Set();
    // Compilation admission is independently retained by the passive Inspector,
    // not reconstructed from a RAF call or a clock read. A loaded owner need
    // not have executed either one. Other contexts cannot become candidates.
    for (const name of NORMAL_RAF_SOURCE_PATHS) {
      const identifier = pathToFileURL(resolve(sourceRoot, name)).href, admitted = modules.get(identifier);
      const candidates = [...scripts.values()].filter(script => script.url === identifier && script.executionContextId === contextId);
      if (!admitted) { assert.equal(candidates.length, 0, 'Unknown fixed RAF script compilation'); continue; }
      assert.equal(admitted.module.context, context, 'Original RAF module owns the private context');
      assert.equal(candidates.length, 1, 'Exactly one Inspector compilation for the original RAF module');
      const script = candidates[0], scriptId = String(script.scriptId);
      assert.match(scriptId, /^\d+$/); assert.ok(!ids.has(scriptId), 'Distinct original RAF compilation IDs'); ids.add(scriptId);
      assert.equal(script.hash, admitted.compiled_sha256, 'Inspector RAF compilation matches exact original bytes and observer suffix');
      receipts.push({ identifier, source_sha256: admitted.original_sha256, compiled_sha256: script.hash,
        script_id: scriptId, execution_context_id: contextId });
    }
    // After close these are only retained compilation notifications; this is
    // not live Inspector reproof, an instruction trace or a security sandbox.
    return structuredClone(receipts);
  }
  const logicalPerformance = Object.freeze({ now: logicalPerformanceNow });
  const NativeDate = Date;
  // Constructors/ISO timestamps retain real Date semantics; only explicitly
  // admitted Date.now and performance.now calls belong to this elapsed lane.
  const logicalDate = new Proxy(NativeDate, { get(target, key, receiver) { return key === 'now' ? logicalDateNow : Reflect.get(target, key, receiver); },
    set() { throw new Error('Clock mutation forbidden'); }, defineProperty() { throw new Error('Clock mutation forbidden'); }, deleteProperty() { throw new Error('Clock mutation forbidden'); } });
  const context = vm.createContext({ ...platform }, { name: realmName, codeGeneration: { strings: false, wasm: false } });
  assert.ok(Number.isSafeInteger(contextId), 'Private VM execution context must be observed');
  // Standard platform constructors are host capabilities, not emulated APIs or
  // a security-isolation guarantee. The CPU Canvas returns host ImageData bytes;
  // bridge their Uint8ClampedArray brand without copying/rebranding those bytes.
  // Define only private globals; never modify shared host constructors/prototypes.
  for (const [name, value] of [['Date', logicalDate], ['performance', logicalPerformance], ['TextDecoder', TextDecoder], ['TextEncoder', TextEncoder], ['Uint8ClampedArray', Uint8ClampedArray]])
    Object.defineProperty(context, name, { value, writable: false, configurable: false, enumerable: true });
  if (rafQueue) for (const [name, value] of [['requestAnimationFrame', ownedRequestAnimationFrame], ['cancelAnimationFrame', ownedCancelAnimationFrame]])
    Object.defineProperty(context, name, { value, writable: false, configurable: false, enumerable: true });
  context.setTimeout = (fn, milliseconds, ...args) => {
    assert.equal(typeof fn, 'function'); assert.ok(Number.isFinite(milliseconds) && milliseconds >= 0);
    // Real timers are separate DOM/resource hints, not logical RAF pulses.
    const id = setTimeout(() => { timers.delete(id); if (!closed) fn(...args); }, milliseconds);
    timers.add(id); emit('wall-timer-registered', { milliseconds }); return id;
  };
  context.clearTimeout = id => { timers.delete(id); clearTimeout(id); };
  const resolveModule = (specifier, parent) => {
    assert.ok(typeof specifier === 'string' && /^\.\.?\//.test(specifier), 'Only local relative product imports');
    const path = resolve(dirname(fileURLToPath(parent)), specifier);
    assert.ok(inside(sourceRoot, path) && /\.js$/.test(path), 'Product import outside src');
    return pathToFileURL(path).href;
  };
  function getModule(identifier) {
    if (modules.has(identifier)) return modules.get(identifier).module;
    const path = fileURLToPath(identifier); assert.ok(inside(sourceRoot, path));
    const suppliedBytes = readSource(path); assert.ok(Buffer.isBuffer(suppliedBytes) && suppliedBytes.length > 0 && suppliedBytes.length <= NORMAL_SOURCE_MODULE_LIMIT_BYTES);
    const original = Buffer.from(suppliedBytes);
    const source = original.toString('utf8'); assert.ok(Buffer.from(source).equals(original), 'UTF8 exact product module');
    const relativePath = normalSourceRelative(path, sourceRoot), observerEntry = isNormalObserverEntryPath(relativePath);
    const legacyObserverEntry = relativePath === NORMAL_LEGACY_ENTRY_PATH, packObserverEntry = relativePath === NORMAL_PACK_ENTRY_PATH;
    assert.ok(!source.includes(BRIDGE_NAME), 'Observer namespace collision');
    if (packObserverEntry && bridge) assert.ok(!source.includes('__ropAuditHostContext'), 'Observer host-context namespace collision');
    if (legacyObserverEntry && bridge) validateNormalObserver(source, earnedObserver, firstEndingObserver, secondCycleObserver);
    const tierSuffix = (plain, earned, first, second) => secondCycleObserver ? second
      : firstEndingObserver ? first : earnedObserver ? earned : plain;
    const observerSuffix = legacyObserverEntry
      ? tierSuffix(NORMAL_APP_OBSERVER, NORMAL_EARNED_APP_OBSERVER, NORMAL_FIRST_ENDING_APP_OBSERVER, NORMAL_SECOND_CYCLE_APP_OBSERVER)
      : tierSuffix(NORMAL_PACK_OBSERVER, NORMAL_EARNED_PACK_OBSERVER, NORMAL_FIRST_ENDING_PACK_OBSERVER, NORMAL_SECOND_CYCLE_PACK_OBSERVER);
    const compiled = source + (observerEntry && bridge ? observerSuffix : '');
    const module = new vm.SourceTextModule(compiled, { context, identifier,
      initializeImportMeta(meta) { meta.url = identifier; },
      async importModuleDynamically(specifier, parent) {
        const next = getModule(resolveModule(specifier, parent.identifier));
        if (next.status === 'unlinked') await next.link(linker);
        if (next.status === 'linked') await next.evaluate({ timeout: 5000 });
        assert.equal(next.status, 'evaluated'); return next;
      } });
    // The optional original defaultNow alias is fixed to this product module.
    // It still passes sample()'s running, exact script/hash/context and site
    // gates. Default inventory/ledger/summary fields and sites are unchanged.
    const sites = clockSites(source);
    if (miniClockAlias && relativePath === 'minigames/controller.js') sites.push(...deriveNormalMiniClockSites(source));
    // The commit waiters live in the legacy app or the modular options-saves
    // lane. Their ACTUAL hashes and reviewed/unreviewed status are recorded in
    // the inventory; an edited waiter warns once and never fails here (a site
    // the structure cannot identify is denied when it is actually read).
    const commitWaiters = isNormalCommitWaiterSourcePath(relativePath) ? commitWaiterReview(source) : null;
    if (commitWaiters) warnUnreviewedCommitWaiters(commitWaiters, { includeMissing: bridge });
    const record = { module, path, relative_path: relativePath, identifier, original, original_sha256: sha(original), compiled_sha256: sha(compiled),
      observer_appended: observerEntry && bridge, sites, ...(commitWaiters ? { commit_waiters: commitWaiters } : {}),
      ...(rafQueue ? { raf_sites: rafOwnershipSites(source, relativePath) } : {}) };
    modules.set(identifier, record); emit('module-compiled', { path, identifier, bytes: original.length, sha256: record.original_sha256,
      compiled_sha256: record.compiled_sha256, observer_appended: record.observer_appended, original_prefix_exact: compiled.startsWith(source), sites: record.sites });
    if (record.observer_appended) { assert.equal(observerIdentifier, null, 'Exactly one observer-bearing entry'); observerIdentifier = identifier; }
    return module;
  }
  const linker = (specifier, parent) => getModule(resolveModule(specifier, parent.identifier));
  // A waiter that is not the reviewed bytes keeps its structural sites but the summary says so (suffix only when it applies).
  const unreviewedWaiterNote = () => [...modules.values()].some(r => r.commit_waiters?.some(w => w.status === 'unreviewed'))
    ? '_UNREVIEWED_COMMIT_WAITER_BYTES' : '';
  // Synthetic in-memory fixtures default to `app.js`; a real checkout uses the
  // legacy app while it exists and the modular Pack-1 entry after 4C-3.
  const defaultEntryPath = () => {
    if (existsSync(resolve(sourceRoot, NORMAL_LEGACY_ENTRY_PATH))) return NORMAL_LEGACY_ENTRY_PATH;
    if (existsSync(resolve(sourceRoot, NORMAL_PACK_ENTRY_PATH))) return NORMAL_PACK_ENTRY_PATH;
    return NORMAL_LEGACY_ENTRY_PATH;
  };
  let observerIdentifier = null;
  const api = {
    async evaluateEntry(entry = resolve(sourceRoot, defaultEntryPath())) {
      assert.ok(!running && !closed); assert.ok(inside(sourceRoot, resolve(entry))); running = true;
      const module = getModule(pathToFileURL(resolve(entry)).href);
      await module.link(linker); await module.evaluate({ timeout: 5000 }); return module.namespace;
    },
    readOwnerReferences() {
      assert.ok(running && !closed && bridge); assert.ok(observerIdentifier, 'Observer-bearing entry must be evaluated');
      const app = modules.get(observerIdentifier)?.module;
      assert.equal(app?.status, 'evaluated'); return app.namespace[BRIDGE_NAME]();
    },
    exported(path, name) {
      assert.ok(running && !closed); const module = modules.get(pathToFileURL(resolve(path)).href)?.module;
      assert.equal(module?.status, 'evaluated'); return module.namespace[name];
    },
    clock: Object.freeze({ now: () => time, advance(next) { assert.ok(!closed && Number.isSafeInteger(next) && next > time); const previous = time; time = next; emit('clock-advance', { previous, value: time }); } }),
    inventory: () => structuredClone([...modules.values()].map(r => ({ path: r.path, identifier: r.identifier, bytes: r.original.length, sha256: r.original_sha256,
      compiled_sha256: r.compiled_sha256, observer_appended: r.observer_appended, source: r.original.toString('utf8'), sites: r.sites,
      ...(r.commit_waiters ? { commit_waiters: r.commit_waiters } : {}) }))),
    summary: () => ({ reads, denied, modules: modules.size, timers: timers.size, logical_ms: time - startMs, clock_ms: time, closed,
      clock_domain: 'Admitted Date.now/performance.now in one product-module realm; constructor/ISO and host wall clocks are separate',
      physical_clock_parity: 'NOT_PROVEN', security_sandbox: 'NOT_PROVEN_NOT_SECURITY_SANDBOX',
      async_clock_ownership: [...modules.values()].some(r => r.sites.some(s => s.async_scope === 'EXACT_SAVING_COMMIT_WALL_CLOCK'))
        ? 'ONLY_APP_QUICKSAVE_LOGICAL_AND_PINNED_SAVING_WALL_SITES_ADMITTED_OTHER_ASYNC_DENIED' + unreviewedWaiterNote()
        : [...modules.values()].some(r => r.sites.some(s => s.async_prefix === 'QUICKSAVE_BEFORE_FIRST_AWAIT'
          || s.async_scope === 'EXACT_QUICKSAVE_COMMIT_LOGICAL_CLOCK'))
        ? 'ONLY_APP_QUICKSAVE_PREFIX_AND_PINNED_COMMIT_WAITER_ADMITTED_OTHER_ASYNC_DENIED' + unreviewedWaiterNote()
        : 'LEXICAL_ASYNC_SITES_DENIED_HELPER_AFTER_AWAIT_NOT_PROVEN' }),
    ledger: () => structuredClone(ledger),
    rafLedger: () => structuredClone(rafLedger),
    rafScriptReceipts,
    rafSummary: () => ({ enabled: Boolean(rafQueue), requests: rafRequests, cancels: rafCancels, denied: rafDenied,
      scope: 'EXACT_ORIGINAL_LEXICAL_SOURCE_SITES_PRIVATE_CONTEXT_AND_COMPILED_HASH',
      callback_execution: 'TRUSTED_QUEUE_OWNED_NOT_EXECUTED_BY_REALM_BROKER' }),
    close() { assert.equal(closed, false); for (const id of timers) clearTimeout(id); timers.clear(); closed = true; emit('realm-closed'); inspector.disconnect(); return api.summary(); },
  };
  Object.freeze(api); brands.add(api); return api;
}

export function assertNormalRealm(realm) { assert.ok(brands.has(realm), 'Only the factory-owned live realm is admitted'); }
