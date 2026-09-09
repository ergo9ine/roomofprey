// Unit contracts for the exact app helper/options and the backToTitle prefix
// ending at session=null. This is not an earned route or native/web execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const functions = new Map(ast.body.filter(n => n.type === 'FunctionDeclaration').map(n => [n.id.name, n]));
const helper = functions.get('nativeUseDataForSession');
assert.ok(helper, 'actual app helper exists');
const retained = ast.body.find(n => n.type === 'VariableDeclaration'
  && n.declarations.some(d => d.id.name === 'retainedNativeUseData'));
assert.ok(retained, 'actual process-memory initializer exists');
const body = node => source.slice(node.start, node.end);
const plain = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url)));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url)));

function context(pack = 1, session = null) {
  const c = vm.createContext({ GAME_PACK: { id: pack }, session, mapsJsonRaw: mapsJson,
    spritesJsonRaw: spritesJson, imageDimensions: {}, stagedProfile: undefined,
    currentProfile: () => undefined, characterData: undefined });
  vm.runInContext(`${body(retained)}\n${body(helper)}`, c);
  return c;
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

const constructors = [];
for (const [owner, fn] of functions) walk(fn.body, node => {
  if (node.type === 'NewExpression' && node.callee.name === 'GameSession') {
    assert.equal(node.arguments.length, 1, owner);
    constructors.push({ owner, options: node.arguments[0] });
  }
});
assert.deepEqual(constructors.map(r => r.owner).sort(), ['enterGame', 'loadFromSlot', 'titleFreshFlow']);
const loadCalls = [];
walk(functions.get('loadFromSlot'), node => {
  if (node.type === 'CallExpression' && node.callee.name === 'loadGame') loadCalls.push(node);
});
assert.equal(loadCalls.length, 1);
const contexts = [...constructors, { owner: 'loadFromSlot loadGame context', options: loadCalls[0].arguments[2] }];
for (const row of contexts) {
  assert.equal(row.options.type, 'ObjectExpression');
  const properties = row.options.properties.filter(p => p.key?.name === 'nativeUseData');
  assert.equal(properties.length, 1, row.owner);
  assert.equal(properties[0].value.type, 'CallExpression', row.owner);
  assert.equal(properties[0].value.callee.name, 'nativeUseDataForSession', row.owner);
  assert.equal(properties[0].value.arguments.length, 0, row.owner);
}
const optionsFor = (c, row) => vm.runInContext(`(${body(row.options)})`, c);

test('actual process initializer starts at [-1, -1, -1] and helper returns isolated cold/live tuples', () => {
  const c = context();
  const cold = c.nativeUseDataForSession();
  assert.deepEqual(plain(cold), [-1, -1, -1]);
  cold[0] = 99;
  assert.deepEqual(plain(c.nativeUseDataForSession()), [-1, -1, -1], 'caller cannot mutate process cache');
  const live = [29, 0, -1];
  c.session = { snapshot: () => ({ useData: live }) };
  const copy = c.nativeUseDataForSession();
  assert.deepEqual(plain(copy), live); assert.notEqual(copy, live);
  copy[1] = 7; assert.deepEqual(live, [29, 0, -1]);
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1]);
});

test('all three actual constructor option expressions and load context preserve live bytes without shared staging arrays', () => {
  const live = [29, 0, -1], c = context(1, { snapshot: () => ({ useData: live }) });
  for (const row of contexts) {
    const cold = optionsFor(context(), row);
    assert.deepEqual(new GameSession(cold).snapshot().useData, [-1, -1, -1], `${row.owner} cold process`);
    const first = optionsFor(c, row), second = optionsFor(c, row);
    assert.deepEqual(plain(first.nativeUseData), live, row.owner);
    assert.notEqual(first.nativeUseData, second.nativeUseData, row.owner);
    assert.notEqual(first.nativeUseData, live, row.owner);
    const a = new GameSession(first), b = new GameSession(second);
    assert.deepEqual(a.snapshot().useData, [29, 0, -1], row.owner);
    first.nativeUseData[0] = 77;
    a.game.useData[1] = -1;
    assert.deepEqual(b.snapshot().useData, [29, 0, -1], row.owner);
    assert.deepEqual(live, [29, 0, -1], row.owner);
    assert.deepEqual(plain(c.nativeUseDataForSession()), live, row.owner);
  }
});

// Execute the original function only through its session=null statement.
// Later screen/renderer/audio cleanup and complete title entry are not tested.
const back = functions.get('backToTitle');
const nullIndex = back.body.body.findIndex(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'AssignmentExpression' && n.expression.left.name === 'session'
  && n.expression.right.type === 'Literal' && n.expression.right.value === null);
assert.ok(nullIndex >= 0, 'actual backToTitle clears the current session');
const backPrefix = source.slice(back.start, back.body.body[nullIndex].end) + '\n}';
function installBackPrefix(c, reads) {
  Object.assign(c, { request: 4, gate: { issue: () => 5 }, quickSaveGen: 2,
    quickSaveState: { old: true }, detachChoiceOwner: () => reads.push('detach'), screen: 'game' });
  vm.runInContext(backPrefix, c);
}

test('actual backToTitle prefix caches before session=null and later title reads stay isolated', () => {
  const reads = [], live = [29, 0, -1];
  const c = context(1, { snapshot() { assert.notEqual(c.session, null); reads.push('snapshot'); return { useData: live }; } });
  installBackPrefix(c, reads); c.backToTitle({ mainMenu: true });
  assert.deepEqual(reads, ['detach', 'snapshot']);
  assert.equal(c.session, null); assert.equal(c.screen, 'title');
  assert.equal(c.request, 5); assert.equal(c.quickSaveGen, 3); assert.equal(c.quickSaveState, null);
  live[0] = 99;
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1], 'cache was copied before old session release');
  for (const row of contexts) assert.deepEqual(plain(optionsFor(c, row).nativeUseData), [29, 0, -1], row.owner);
  c.backToTitle();
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1], 'already-title call preserves cache');
  const output = c.nativeUseDataForSession(); output[2] = 0;
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1]);
});

test('Pack2..6 helper/options stay undefined and title prefix never reads or caches the live tuple', () => {
  for (let pack = 2; pack <= 6; pack++) {
    const reads = [], c = context(pack, { snapshot() { throw Error('Other-pack nativeUseData read'); } });
    assert.equal(c.nativeUseDataForSession(), undefined, `pack${pack}`);
    for (const row of contexts) assert.equal(optionsFor(c, row).nativeUseData, undefined, `pack${pack} ${row.owner}`);
    installBackPrefix(c, reads); c.backToTitle();
    assert.equal(c.session, null); assert.deepEqual(reads, ['detach']);
    assert.deepEqual(plain(vm.runInContext('retainedNativeUseData', c)), [-1, -1, -1]);
    assert.equal(c.nativeUseDataForSession(), undefined);
  }
});

// L18-INT-01: backToTitle must take exactly one snapshot to preserve both process
// useData (_useData 0x8bd90) and live route (_cntClear 0x829c4, LoadFrame_Process 0x4d7dc).
test('L18-INT-01: backToTitle takes exactly one snapshot to cache both useData and live route', () => {
  const reads = [], live = [29, 0, -1];
  const c = context(1, {
    snapshot() {
      assert.notEqual(c.session, null);
      reads.push('snapshot');
      return { useData: live, clearCount: 1 };
    },
  });
  c.retainedLiveRoute = 0;
  installBackPrefix(c, reads);
  c.backToTitle({ mainMenu: true });
  assert.deepEqual(reads, ['detach', 'snapshot']);
  assert.equal(c.session, null);
  assert.equal(c.retainedLiveRoute, 1);
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1]);
});
