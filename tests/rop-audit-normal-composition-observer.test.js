// Passive host instrumentation controls on the ACTUAL Renderer/software Canvas.
// Synthetic scene/choice closure controls are not a normal route, guest primitive,
// phase alignment, all-writer census, or native/full-pack pixel proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';
import { Renderer } from './helpers/legacy-canvas2d-renderer.js';
import { GameSession } from '../src/packs/rop1/application/vm.js';
import { createNativeChoice } from '../src/packs/rop1/presentation/ui/native-choice.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { installNormalCompositionObserver } from '../tools/rop-audit/rop1-normal-gameplay-host.mjs';
import { NORMAL_SECOND_CYCLE_APP_OBSERVER, validateNormalObserver } from '../tools/rop-audit/rop1-normal-realm.mjs';
import { ROP1_HOST_FILES } from '../tools/rop-audit/pack-config.mjs';

const root = resolve(import.meta.dirname, '..');
const pixels = renderer => Buffer.from(renderer.ctx.getImageData(0, 0, 240, 400).data);
const scene = color => ({ screen: 'scene', map: null, overlay: { color, opacity: 1 }, effectSprite: null,
  effectImage: null, face: null, frame: null, name: null, text: null, popup: null, icons: null });
function observe(renderer, extra = {}) {
  const session = {}, state = { request: 2, map_id: 7, session_id: 1, clock_ms: 794430, pulse: 12626,
    input_pairs: 4000, game_frame: 1, reveal: 0, page: 0, native_page_pending: true,
    snapshot: { wait: 'select', mapId: 7, select: { id: 31, confirmed: true }, dialogue: { text: 'ABCD' } },
    choice: { id: 31, phase: 8, selection: 0, confirmed: true } };
  const rows = [], errors = []; let legacyOrder = 100;
  const observer = installNormalCompositionObserver(renderer, { rows, errors,
    readOwner: () => ({ ...state, session_ref: session, canvas_ref: renderer.canvas }), legacyOrder: () => legacyOrder, ...extra });
  return { observer, rows, errors, state, session, legacyOrder: () => legacyOrder };
}
function drawChoice(target) {
  target.ctx.fillStyle = 'rgb(150,150,150)'; target.ctx.fillRect(3, 7, 11, 13);
}

// Extract the actual host wiring, not a hand-written replacement. This control
// invokes the exact read-only suffix with real component objects, not app boot
// or a normal-route/new-game execution.
function actualWiring() {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), found = [];
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'installNormalCompositionObserver') found.push(node);
    for (const [key, value] of Object.entries(node)) if (!['start', 'end'].includes(key)) {
      if (Array.isArray(value)) for (const child of value) walk(child); else if (value?.type) walk(value);
    }
  };
  walk(ast); assert.equal(found.length, 1);
  const readOwner = found[0].arguments[1].properties.find(p => p.key.name === 'readOwner').value;
  return { source: source.slice(readOwner.start, readOwner.end), node: readOwner };
}

test('actual suffix/wiring reads the actual nativeTextboxRetired and own VM wait fields without full snapshots or body arrays', () => {
  const packSources = ROP1_HOST_FILES.map(path => ({ path, source: readFileSync(resolve(root, path), 'utf8') }));
  const { names } = validateNormalObserver(packSources, true, true, true);
  const bridge = new Function(...names, NORMAL_SECOND_CYCLE_APP_OBSERVER.replace('export function', 'function') + '\nreturn __ropAuditReadOnlyOwnerReferences();');
  const session = new GameSession({ maps: [], sprites: [] });
  assert.equal(Object.hasOwn(session, 'wait'), true); assert.equal(session.wait, null);
  session.wait = 'select'; session.snapshot = () => { throw new Error('Full snapshot must not be read per paint'); };
  const choice = createNativeChoice({ id: 'compact-owner', labels: ['yes', 'no'], body: 'x'.repeat(1024 * 1024) });
  const cache = { nativePagePending: false, nativeTextboxRetired: true, revealRetired: false, pages: ['x'.repeat(1024 * 1024)] };
  const values = { session, canvas: {}, request: 2, gameFrame: 1, revealShown: 0, pageIndex: 0,
    pagesCache: cache, choiceOwner: { session, controller: choice }, paintOwner: { busy: () => true }, pendingActions: [] };
  const read = () => bridge(...names.map(name => Object.hasOwn(values, name) ? values[name] : null));
  const wiring = actualWiring();
  const readOwner = vm.runInNewContext('(' + wiring.source + ')', { realm: { readOwnerReferences: read }, activeSession: session,
    sessionId: 1, clock: { now: () => 794430 }, pulseCount: 12626, inputCount: 4000 });
  const observed = readOwner();
  assert.equal(observed.native_textbox_retired, true); assert.equal(observed.native_page_pending, false);
  assert.equal(observed.vm_wait, 'select'); assert.equal(observed.choice.phase, 9); assert.equal(observed.choice.same_session, true);
  assert.equal(Object.hasOwn(observed, 'snapshot'), false); assert.equal(Object.hasOwn(observed.choice, 'body'), false);
  assert.equal(Object.hasOwn(observed.choice, 'labels'), false); assert.equal(Object.hasOwn(observed.choice, 'rows'), false);
  const { session_ref, canvas_ref, ...portable } = observed;
  assert.equal(session_ref, session); assert.equal(canvas_ref, values.canvas); assert.ok(Buffer.byteLength(JSON.stringify(portable)) < 1024);
  delete cache.nativeTextboxRetired; delete cache.nativePagePending;
  assert.equal(readOwner().native_textbox_retired, null, 'Absent web scalar stays unknown, never false/zero');
  assert.equal(readOwner().native_page_pending, null);
  const used = new Set();
  const collect = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'MemberExpression' && !node.computed && node.object.type === 'Identifier' && node.object.name === 'o') used.add(node.property.name);
    for (const [key, value] of Object.entries(node)) if (!['start', 'end'].includes(key)) {
      if (Array.isArray(value)) for (const child of value) collect(child); else if (value?.type) collect(value);
    }
  };
  collect(wiring.node); assert.deepEqual([...used].filter(name => !names.includes(name)), [], 'Only existing suffix references are used');
});

test('actual commit forwards exact options/prepared/this once and subsequent weak result linkage does not relabel it synchronous', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), actual = renderer.commitPreparedScene;
    let calls = 0, expectedPrepared, expectedOptions;
    renderer.commitPreparedScene = function (...args) {
      calls++; assert.equal(this, renderer); assert.equal(args.length, 2);
      assert.equal(args[0], expectedPrepared); assert.equal(args[1], expectedOptions);
      return Reflect.apply(actual, this, args);
    };
    const h = observe(renderer); expectedPrepared = await renderer.prepareScene(scene('#223344')); expectedOptions = { choice: drawChoice };
    const first = renderer.commitPreparedScene(expectedPrepared, expectedOptions); assert.equal(calls, 1); assert.equal(first.status, 'painted');
    const receipt = h.rows.findLast(r => r.kind === 'scene-commit-prepared');
    const second = renderer.commitPreparedScene(expectedPrepared, expectedOptions); assert.equal(calls, 2); assert.deepEqual(second, first);
    const again = h.rows.findLast(r => r.kind === 'scene-commit-prepared');
    assert.equal(again.prepare_receipt, receipt.prepare_receipt); assert.equal(again.prepare_link_scope, 'ACTUAL_PREPARED_RESULT_OBJECT_IDENTITY');
    assert.equal(h.observer.position().unobserved_prepare_results, 0); assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('actual ordinary composed paints retain all RGBA bytes and one visible method receipt per paint', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const control = new Renderer(env.createCanvas(240, 400)), observed = new Renderer(env.createCanvas(240, 400)), h = observe(observed);
    const unchangedOwner = structuredClone(h.state);
    for (const color of ['rgb(32,64,96)', 'rgb(56,132,216)']) {
      assert.deepEqual(await observed.render(scene(color)), await control.render(scene(color)));
      assert.ok(pixels(observed).equals(pixels(control)), 'All96000 RGBA pixels, no mask/tolerance');
    }
    assert.deepEqual(h.rows.map(r => [r.kind, r.status, r.visible_present]), [
      ['scene-paint-composed', 'painted', true], ['scene-paint-composed', 'painted', true] ]);
    assert.equal(h.legacyOrder(), 100); assert.deepEqual(h.state, unchangedOwner);
    assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('actual prepare preserves exact promise/this/argument identity and does not serialize resolved drawable assets', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), actual = renderer.prepareScene, state = scene('#123456');
    let returned, calls = 0, thenCalls = 0;
    renderer.prepareScene = function (...args) {
      assert.equal(this, renderer); assert.equal(args.length, 1); assert.equal(args[0], state); calls++;
      returned = Reflect.apply(actual, this, args);
      const actualThen = returned.then;
      returned.then = function (...callbacks) { thenCalls++; return Reflect.apply(actualThen, this, callbacks); };
      return returned;
    };
    const h = observe(renderer), before = pixels(renderer), promise = renderer.prepareScene(state);
    assert.equal(promise, returned); assert.equal(calls, 1); assert.equal(thenCalls, 0, 'Observer attaches no Promise reaction/microtask');
    assert.equal(h.observer.position().unobserved_prepare_results, 1);
    const prepared = await promise; assert.ok(pixels(renderer).equals(before));
    // An opaque/cyclic loaded asset is deliberately outside the return summary.
    const opaque = {}; opaque.self = opaque; prepared.resolved.opaque_test_asset = opaque;
    const result = renderer.commitPreparedScene(prepared, { choice: drawChoice });
    assert.equal(result.status, 'painted'); assert.equal(h.observer.position().unobserved_prepare_results, 0);
    assert.equal(h.rows[0].return_summary.type, 'THENABLE_IDENTITY_FORWARDED');
    assert.equal(h.rows[0].observed_prepared_summary.status, 'ready'); assert.equal(h.rows[0].observed_prepared_summary.generation, prepared.generation);
    assert.equal(h.rows[0].result_first_observed_at_commit, h.rows.findLast(r => r.kind === 'scene-commit-prepared').index);
    assert.equal(Object.hasOwn(h.rows[0].return_summary, 'resolved'), false);
    assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('actual private whole-frame commit links prepare and private paint without duplicate visible presents', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const control = new Renderer(env.createCanvas(240, 400)), observed = new Renderer(env.createCanvas(240, 400)), h = observe(observed);
    await control.render(scene('#203040')); await observed.render(scene('#203040'));
    const before = pixels(observed), plan = scene('#385078');
    const a = await control.prepareScene(plan), b = await observed.prepareScene(plan);
    assert.ok(pixels(observed).equals(before), 'Preparation has zero visible writes');
    const options = { choice: drawChoice };
    assert.deepEqual(observed.commitPreparedScene(b, options), control.commitPreparedScene(a, options));
    assert.ok(pixels(observed).equals(pixels(control)), 'Every private-composed/presented RGBA byte equals unobserved control');
    const commit = h.rows.findLast(r => r.kind === 'scene-commit-prepared'), child = h.rows.find(r => r.parent_commit === commit.index);
    assert.equal(h.rows[commit.prepare_receipt].kind, 'scene-prepare'); assert.equal(commit.status, 'painted');
    assert.equal(commit.target, 'LIVE_APP_CANVAS'); assert.equal(commit.visible_present, true); assert.equal(commit.owner_epoch_current, true);
    assert.equal(child.kind, 'scene-paint-composed'); assert.equal(child.target, 'PRIVATE_OR_OTHER_CANVAS'); assert.equal(child.visible_present, false);
    assert.equal(h.rows.filter(r => r.visible_present).length, 2); assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('commit-return state stays immutable when app later advances phase/reveal and capture remains observation-only', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), h = observe(renderer), plan = scene('#223344');
    plan.text = null; plan.arrow = null;
    const prepared = await renderer.prepareScene(plan); renderer.commitPreparedScene(prepared, { choice: drawChoice });
    const commit = h.rows.findLast(r => r.kind === 'scene-commit-prepared');
    assert.equal(commit.owner_before.choice.phase, 8); assert.equal(commit.owner_at_method_return.choice.phase, 8);
    assert.equal(commit.owner_at_method_return.reveal, 0); assert.equal(commit.owner_before.game_frame, 1);
    h.state.choice.phase = 7; h.state.reveal = 1; h.state.native_page_pending = false;
    assert.equal(commit.owner_before.choice.phase, 8); assert.equal(commit.owner_at_method_return.choice.phase, 8);
    assert.equal(commit.owner_at_method_return.reveal, 0); assert.equal(commit.owner_before.snapshot.select.id, 31);
    const link = h.observer.captureLink(renderer.canvas, 'a'.repeat(64), 169);
    assert.equal(link.completed_composition_receipt, commit.index); assert.equal(link.capture_index, 169);
    assert.equal(link.post_app_state, 'EXACT_EXISTING_CAPTURE_ROW_NOT_METHOD_RETURN_STATE');
    assert.equal(link.pixel_credit_unchanged, true); assert.match(link.scope, /NO_ALL_WRITER_CENSUS_OR_CAUSAL_CREDIT/);
    assert.equal(Object.hasOwn(link, 'pixel_credit'), false); assert.equal(h.legacyOrder(), 100);
    assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('actual stale generation keeps every displayed byte and never invokes the choice closure', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), h = observe(renderer);
    await renderer.render(scene('#112233')); const before = pixels(renderer);
    const prep = await renderer.prepareScene(scene('#445566')); renderer.invalidate(); let choices = 0;
    assert.equal(renderer.commitPreparedScene(prep, { choice() { choices++; } }).status, 'stale');
    assert.equal(choices, 0); assert.ok(pixels(renderer).equals(before));
    assert.equal(h.rows.at(-1).status, 'stale'); assert.equal(h.rows.at(-1).visible_present, false);
    assert.equal(h.observer.captureLink(renderer.canvas, 'b'.repeat(64), 1).completed_composition_receipt, 0);
    assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('actual private draw failure forwards identical exception and preserves the complete previous frame', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), h = observe(renderer);
    await renderer.render(scene('#334455')); const before = pixels(renderer), prep = await renderer.prepareScene(scene('#556677'));
    const thrown = new Error('intentional private composition negative control');
    assert.throws(() => renderer.commitPreparedScene(prep, { choice(target) { target.ctx.fillRect(0, 0, 20, 20); throw thrown; } }), e => e === thrown);
    assert.ok(pixels(renderer).equals(before)); const commit = h.rows.findLast(r => r.kind === 'scene-commit-prepared');
    assert.equal(commit.status, 'threw'); assert.equal(commit.visible_present, false);
    assert.match(commit.thrown, /intentional private composition negative control/); assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('actual rejected preparation preserves original promise/error without claiming a paint', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), actual = renderer.prepareScene;
    const thrown = new Error('intentional asset resolver rejection'); let returned;
    renderer.resolveSceneAssets = async () => { throw thrown; }; // Explicit fault, not a success-path renderer stub.
    renderer.prepareScene = function (...args) { returned = Reflect.apply(actual, this, args); return returned; };
    const h = observe(renderer), before = pixels(renderer), promise = renderer.prepareScene(scene('#123456'));
    assert.equal(promise, returned); await assert.rejects(promise, error => error === thrown);
    assert.ok(pixels(renderer).equals(before)); assert.equal(h.rows[0].status, 'ASYNC_RETURN_UNOBSERVED');
    assert.equal(h.rows[0].visible_present, false); assert.equal(h.observer.position().unobserved_prepare_results, 1);
    assert.equal(Object.hasOwn(h.rows[0], 'observed_prepared_summary'), false, 'No rejection/completion claimed without an actual commit argument');
    assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('observer read failure records invalid evidence but does not alter actual render return or pixels', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const control = new Renderer(env.createCanvas(240, 400)), renderer = new Renderer(env.createCanvas(240, 400));
    const h = observe(renderer, { readOwner() { throw new Error('intentional observation failure'); } });
    assert.deepEqual(await renderer.render(scene('#abcdef')), await control.render(scene('#abcdef')));
    assert.ok(pixels(renderer).equals(pixels(control))); assert.equal(h.rows.length, 0);
    assert.equal(h.errors.length, 1); assert.match(h.errors[0], /intentional observation failure/); h.observer.restore();
  } finally { env.restore(); }
});

test('one-row admission cap invalidates observer evidence without skipping the actual second paint', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), control = new Renderer(env.createCanvas(240, 400)), h = observe(renderer, { maxRows: 1 });
    for (const color of ['#112233', '#445566']) {
      assert.deepEqual(await renderer.render(scene(color)), await control.render(scene(color))); assert.ok(pixels(renderer).equals(pixels(control)));
    }
    assert.equal(h.rows.length, 1); assert.equal(h.errors.length, 1); assert.match(h.errors[0], /Composition observer row cap/); h.observer.restore();
  } finally { env.restore(); }
});

test('physical present onto a detached request does not become current-owner or native pixel credit', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), h = observe(renderer);
    const prepared = await renderer.prepareScene(scene('#203040'));
    renderer.commitPreparedScene(prepared, { choice(target) { drawChoice(target); h.state.request++; } });
    const commit = h.rows.findLast(r => r.kind === 'scene-commit-prepared');
    assert.equal(commit.visible_present, true); assert.equal(commit.owner_epoch_current, false);
    assert.equal(commit.owner_before.request, 2); assert.equal(commit.owner_at_method_return.request, 3);
    const link = h.observer.captureLink(env.createCanvas(240, 400), 'c'.repeat(64), 2);
    assert.equal(link.completed_composition_receipt, null, 'Other/mini canvas has no room renderer proof');
    assert.equal(link.pixel_credit_unchanged, true); assert.deepEqual(h.errors, []); h.observer.restore();
  } finally { env.restore(); }
});

test('observer restoration retains original methods and refuses a competing writer or duplicate restore', async () => {
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400)), names = ['prepareScene', 'paintComposedScene', 'commitPreparedScene'];
    const originals = names.map(name => renderer[name]), h = observe(renderer), wrapper = renderer.prepareScene;
    renderer.prepareScene = originals[0]; assert.throws(() => h.observer.restore(), /observer owner changed/);
    renderer.prepareScene = wrapper; h.observer.restore();
    assert.deepEqual(names.map(name => renderer[name]), originals); assert.throws(() => h.observer.restore(), /restored twice/);
  } finally { env.restore(); }
});

test('normal second-cycle integration uses only passive wrappers and preserves legacy pixel-credit gates', () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), calls = [];
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'installNormalCompositionObserver') calls.push(node);
    for (const [key, value] of Object.entries(node)) if (!['start', 'end'].includes(key)) {
      if (Array.isArray(value)) for (const child of value) visit(child); else if (value?.type) visit(value);
    }
  };
  visit(ast); assert.equal(calls.length, 1);
  assert.ok(source.includes('if (secondCycle) {\n      report.composition_receipts = []'));
  const integration = source.slice(calls[0].start, calls[0].end);
  assert.ok(integration.includes('const o = realm.readOwnerReferences()'));
  const activeCalls = [];
  const inspectIntegration = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier'
      && ['live', 'pulse', 'advance', 'capture', 'renderGame'].includes(node.callee.name)) activeCalls.push(node.callee.name);
    for (const [key, value] of Object.entries(node)) if (!['start', 'end'].includes(key)) {
      if (Array.isArray(value)) for (const child of value) inspectIntegration(child); else if (value?.type) inspectIntegration(value);
    }
  };
  inspectIntegration(calls[0]); assert.deepEqual(activeCalls, []);
  assert.ok(source.includes("pixel_credit: latest ? 'CAUSAL_CURRENT_RENDERER_RECEIPT' : 'SURFACE_OBSERVATION_ONLY'"));
  assert.ok(source.includes("stage === 'first-stable-room'")); assert.ok(source.includes("stage === 'earned-stable-room19'"));
  assert.ok(source.includes('before: beforeComposition, after: compositionObserver.position()'));
  assert.ok(source.includes('EXISTING_PENDING_WORK_SETTLE_ONLY_NO_INPUT_RAF_OR_LOGICAL_TICK_ADDED'));
  assert.equal(integration.includes('o.session?.snapshot()'), false, 'No full VM snapshot/array copy per composition receipt');
  const observer = ast.body.find(n => n.type === 'ExportNamedDeclaration' && n.declaration?.id?.name === 'installNormalCompositionObserver').declaration;
  const forbidden = [];
  const passive = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'AwaitExpression') forbidden.push('await');
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && !node.callee.computed
      && ['then', 'finally', 'advance', 'pulse', 'requestAnimationFrame', 'queueMicrotask'].includes(node.callee.property.name)) forbidden.push(node.callee.property.name);
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier'
      && ['queueMicrotask', 'setTimeout', 'setImmediate', 'requestAnimationFrame'].includes(node.callee.name)) forbidden.push(node.callee.name);
    for (const [key, value] of Object.entries(node)) if (!['start', 'end'].includes(key)) {
      if (Array.isArray(value)) for (const child of value) passive(child); else if (value?.type) passive(value);
    }
  };
  passive(observer); assert.deepEqual(forbidden, [], 'No extra microtask/await/clock/RAF scheduling is inserted');
});
