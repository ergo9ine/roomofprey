// Synthetic saved records and source-only producer shape; no product, VM,
// Canvas, game, native guest or runtime is executed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parse } from 'acorn';
import { RENDER_OBSERVATION_ORDER_LIMITS, verifyRenderObservationOrder,
  completedBeforeObservation } from '../tools/rop-audit/rop1-render-observation-order.mjs';

function fixture() {
  return {
    receipts: [
      { index: 0, requested_order: 0, clock_ms: 100000, completed_order: 1, completed_clock_ms: 100055 },
      { index: 1, requested_order: 3, clock_ms: 100055, completed_order: 5, completed_clock_ms: 100055 },
    ],
    rows: [
      { index: 0, observation_order: 2, clock_ms: 100055 },
      { index: 1, observation_order: 4, clock_ms: 100055 },
      { index: 2, observation_order: 6, clock_ms: 100055 },
    ],
  };
}

test('same-clock future completion is excluded while earlier and later captures retain exact candidates', () => {
  const { receipts, rows } = fixture(), result = verifyRenderObservationOrder(receipts, rows);
  assert.deepEqual(result, { requests: 2, completions: 2, observations: 3, events: 7 }); assert.equal(Object.isFrozen(result), true);
  assert.equal(receipts[1].completed_clock_ms <= rows[1].clock_ms, true, 'Clock-only correlation was ambiguous');
  assert.equal(completedBeforeObservation(receipts[1], rows[1]), false);
  assert.equal(completedBeforeObservation(receipts[0], rows[1]), true);
  assert.deepEqual(rows.map(row => receipts.filter(r => completedBeforeObservation(r, row)).map(r => r.index)), [[0], [0], [0, 1]]);
});

test('async completions may reverse request index without losing the dense total order', () => {
  const receipts = [
    { index: 0, requested_order: 0, clock_ms: 100000, completed_order: 3, completed_clock_ms: 100055 },
    { index: 1, requested_order: 1, clock_ms: 100000, completed_order: 2, completed_clock_ms: 100055 },
  ], rows = [{ index: 0, observation_order: 4, clock_ms: 100055 }];
  assert.deepEqual(verifyRenderObservationOrder(receipts, rows), { requests: 2, completions: 2, observations: 1, events: 5 });
});

test('surface observation before the first wrapped renderer request is permitted', () => {
  const receipts = [{ index: 0, requested_order: 1, clock_ms: 100000, completed_order: 2, completed_clock_ms: 100055 }],
    rows = [{ index: 0, observation_order: 0, clock_ms: 100000 }, { index: 1, observation_order: 3, clock_ms: 100055 }];
  verifyRenderObservationOrder(receipts, rows); assert.equal(completedBeforeObservation(receipts[0], rows[0]), false);
});

test('zero receipts with one truthful uncredited surface is a valid order-only record', () => {
  assert.deepEqual(verifyRenderObservationOrder([], [{ index: 0, observation_order: 0, clock_ms: 100000 }]),
    { requests: 0, completions: 0, observations: 1, events: 1 });
});

test('frozen caps admit the complete maximum dense record without adding any execution credit', () => {
  assert.deepEqual(RENDER_OBSERVATION_ORDER_LIMITS, { max_receipts: 4096, max_rows: 4096, max_events: 12288 });
  assert.equal(Object.isFrozen(RENDER_OBSERVATION_ORDER_LIMITS), true);
  const receipts = Array.from({ length: 4096 }, (_, index) => ({ index, requested_order: index * 2,
    completed_order: index * 2 + 1, clock_ms: 100000, completed_clock_ms: 100000 }));
  const rows = Array.from({ length: 4096 }, (_, index) => ({ index, observation_order: 8192 + index, clock_ms: 100000 }));
  assert.deepEqual(verifyRenderObservationOrder(receipts, rows), { requests: 4096, completions: 4096, observations: 4096, events: 12288 });
  assert.throws(() => { RENDER_OBSERVATION_ORDER_LIMITS.max_rows = 4097; }, TypeError);
});

for (const [name, mutation] of [
  ['duplicate request', f => f.receipts[1].requested_order = 0],
  ['duplicate completion', f => f.receipts[1].completed_order = 1],
  ['duplicate observation', f => f.rows[1].observation_order = 2],
  ['request equals completion', f => f.receipts[1].completed_order = 3],
  ['completion before request', f => f.receipts[1].completed_order = 2],
  ['gapped global order', f => f.rows[2].observation_order = 7],
  ['global order not zero based', f => { for (const r of f.receipts) { r.requested_order++; r.completed_order++; } for (const r of f.rows) r.observation_order++; }],
  ['receipt request array reversed', f => { [f.receipts[0].requested_order, f.receipts[1].requested_order] = [3, 0]; f.receipts[0].completed_order = 5; f.receipts[1].completed_order = 1; }],
  ['row observation array reversed', f => [f.rows[0].observation_order, f.rows[1].observation_order] = [4, 2]],
  ['receipt index not dense', f => f.receipts[1].index = 0],
  ['row index not dense', f => f.rows[1].index = 0],
  ['request clock rollback', f => f.receipts[1].clock_ms = 100054],
  ['completion clock rollback', f => f.receipts[1].completed_clock_ms = 100054],
  ['observation clock rollback', f => f.rows[1].clock_ms = 100054],
  ['missing requested order', f => delete f.receipts[1].requested_order],
  ['missing completed order', f => delete f.receipts[1].completed_order],
  ['missing observation order', f => delete f.rows[1].observation_order],
  ['missing completion clock', f => delete f.receipts[1].completed_clock_ms],
]) test('rejects incompatible saved order: ' + name, () => {
  const f = fixture(); mutation(f); assert.throws(() => verifyRenderObservationOrder(f.receipts, f.rows));
});

for (const [name, bad] of [['boolean', true], ['string', '4'], ['null', null], ['negative', -1], ['fraction', 1.5],
  ['NaN', NaN], ['infinite', Infinity], ['unsafe', Number.MAX_SAFE_INTEGER + 1], ['outside event cap', 12288]]) {
  test('all order numbers reject ' + name + ' without coercion', () => {
    for (const field of ['requested_order', 'completed_order', 'observation_order']) {
      const f = fixture(); (field === 'observation_order' ? f.rows[1] : f.receipts[1])[field] = bad;
      assert.throws(() => verifyRenderObservationOrder(f.receipts, f.rows));
    }
  });
}

test('clocks and indexes reject boolean/string/nonfinite metadata rather than coercing it', () => {
  for (const bad of [true, '100055', NaN, Infinity, -1, 100055.5]) for (const [lane, field] of [
    ['receipts', 'clock_ms'], ['receipts', 'completed_clock_ms'], ['rows', 'clock_ms'], ['receipts', 'index'], ['rows', 'index']]) {
    const f = fixture(); f[lane][0][field] = bad; assert.throws(() => verifyRenderObservationOrder(f.receipts, f.rows));
  }
});

test('old evidence without any new orders is rejected without mutation or inferred supplementation', () => {
  const f = fixture(); for (const r of f.receipts) { delete r.requested_order; delete r.completed_order; } for (const r of f.rows) delete r.observation_order;
  const before = structuredClone(f); assert.throws(() => verifyRenderObservationOrder(f.receipts, f.rows)); assert.deepEqual(f, before);
});

test('arrays, empty rows, sparse records and over-cap arrays are fail-closed', () => {
  for (const [receipts, rows] of [[{}, []], [[], {}], [[], []], [new Array(1), fixture().rows], [fixture().receipts, new Array(1)],
    [new Array(4097), fixture().rows], [fixture().receipts, new Array(4097)]]) assert.throws(() => verifyRenderObservationOrder(receipts, rows));
});

test('required order fields cannot come from accessors, inherited records or modified prototypes', () => {
  let reads = 0; const f = fixture(); Object.defineProperty(f.receipts[0], 'requested_order', { get() { reads++; return 0; } });
  assert.throws(() => verifyRenderObservationOrder(f.receipts, f.rows)); assert.equal(reads, 0);
  const inherited = fixture(); inherited.rows[0] = Object.create(inherited.rows[0]); assert.throws(() => verifyRenderObservationOrder(inherited.receipts, inherited.rows));
});

test('the comparison helper validates finite own order fields but requires full-array validation first', () => {
  const f = fixture(); verifyRenderObservationOrder(f.receipts, f.rows);
  assert.equal(completedBeforeObservation(f.receipts[0], f.rows[0]), true);
  for (const bad of [true, '2', null, -1, Infinity]) {
    assert.throws(() => completedBeforeObservation({ completed_order: bad }, f.rows[0]));
    assert.throws(() => completedBeforeObservation(f.receipts[0], { observation_order: bad }));
  }
  assert.throws(() => completedBeforeObservation({}, f.rows[0])); assert.throws(() => completedBeforeObservation(f.receipts[0], {}));
});

test('success verification and candidate comparisons never mutate caller records', () => {
  const f = fixture(), before = structuredClone(f); for (const r of [...f.receipts, ...f.rows]) Object.freeze(r);
  Object.freeze(f.receipts); Object.freeze(f.rows); verifyRenderObservationOrder(f.receipts, f.rows);
  completedBeforeObservation(f.receipts[0], f.rows[1]); assert.deepEqual(f, before);
});

test('module import is inert with only the assert dependency and no timers/DOM/source execution', () => {
  const moduleUrl = new URL('../tools/rop-audit/rop1-render-observation-order.mjs', import.meta.url).href;
  const script = `import assert from 'node:assert/strict';
    const names=['document','requestAnimationFrame','performance'];
    for(const name of names)Object.defineProperty(globalThis,name,{configurable:true,get(){throw Error('platform touched');}});
    const before=names.map(name=>Object.getOwnPropertyDescriptor(globalThis,name));
    const m=await import(${JSON.stringify(moduleUrl)});
    assert.deepEqual(names.map(name=>Object.getOwnPropertyDescriptor(globalThis,name)),before);
    assert.equal(typeof m.verifyRenderObservationOrder,'function');process.stdout.write('INERT');`;
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', script], { windowsHide: true, encoding: 'utf8', cwd: process.cwd() }), 'INERT');
  const source = readFileSync(new URL('../tools/rop-audit/rop1-render-observation-order.mjs', import.meta.url), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  assert.deepEqual(ast.body.filter(n => n.type === 'ImportDeclaration').map(n => n.source.value), ['node:assert/strict']);
});

test('producer assigns exactly one private shared order at request, completion entry and synchronous capture only', () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), nodes = [];
  const walk = n => { if (!n || typeof n !== 'object') return; if (n.type) nodes.push(n); for (const value of Object.values(n)) {
    if (Array.isArray(value)) value.forEach(walk); else if (value?.type) walk(value); } }; walk(ast);
  const orderVariable = nodes.filter(n => n.type === 'VariableDeclarator' && n.id.name === 'evidenceOrder');
  assert.equal(orderVariable.length, 1); assert.equal(orderVariable[0].init.value, 0);
  const updates = nodes.filter(n => n.type === 'UpdateExpression' && n.argument.name === 'evidenceOrder');
  assert.equal(updates.length, 3); assert.ok(updates.every(n => n.operator === '++' && n.prefix === false));
  assert.match(source, /requested_order: evidenceOrder\+\+/); assert.match(source, /observation_order: evidenceOrder\+\+/);
  assert.match(source, /Promise\.resolve\(result\)\.then\(value => \{\s*report\.receipts\[call\]\.completed_order = evidenceOrder\+\+;/);
  const capture = nodes.find(n => n.type === 'VariableDeclarator' && n.id.name === 'capture'); assert.ok(capture); assert.equal(capture.init.async, false);
  const body = source.slice(capture.start, capture.end); assert.equal(/\bawait\b/.test(body), false);
  assert.match(source, /const result = actualRender\.apply\(this, args\)/);
  assert.match(source, /input: \{ key: 'Enter', code: 'Enter', hold_pulses: 1 \}/);
  assert.match(source, /max_pulses: 2550, max_inputs: 256, max_rows: 4096/);
  assert.match(source, /max_pulses: 96, max_inputs: 0, max_rows: 128/);
});
