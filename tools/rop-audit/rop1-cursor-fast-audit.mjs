#!/usr/bin/env node

// Ordinary cursor/input boundaries derived by directly reading the Pack1 ARM.
// Not a native CPU, whole host event loop, raster or story-reachability oracle.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { createRop1AuditContext, extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { NPC_MAP_IDS, NPC_CORPUS_SHA, verifyMapRecord } from './rop1-npc-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = v => createHash('sha256').update(v).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = v => JSON.parse(JSON.stringify(v));
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export function readCursorContract(bytes) {
  const native = readReviewedNative(bytes), word = at => native.read(at, 4).readUInt32LE();
  for (const [at, expected] of [[0x30d94, 0xe3a03005], [0x30dd4, 0xe3a00000],
    [0x507ac, 0xe3a01034], [0x507bc, 0xe5831004], [0x507cc, 0xe24cc068], [0x507d0, 0xe583c00c],
    [0x30d44, 0xe5856018], [0x30d68, 0xe584301c], [0x310b8, 0xe5d3304d], [0x31b58, 0xe5d3304d],
    [0x31644, 0xe5d3204c], [0x317a0, 0xe3a00028], [0x317c4, 0xe3e00027],
    [0x317e8, 0xe3a00028], [0x3180c, 0xe3e00027], [0x3198c, 0xe3e00005],
    [0x319dc, 0xe3a00006], [0x31a2c, 0xe3e00005], [0x31a7c, 0xe3a00006],
    [0x3185c, 0xe3e00008], [0x318a4, 0xe3a00009], [0x318ec, 0xe3e00008], [0x31934, 0xe3a00009],
    [0x3dd38, 0xe35a00c7], [0x319f4, 0xe3500f7d], [0x38bd0, 0xe3a00000]]) {
    assert.equal(word(at), expected, `Reviewed cursor instruction @${at.toString(16)}`);
  }
  const branch = (at, target) => { const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const p of [[0x50c28, 0x30d80], [0x30dd8, 0x30cfc], [0x388e4, 0x38bd0], [0x38bd4, 0x30cfc],
    [0x388f0, 0x38b8c], [0x38ba8, 0x30238], [0x38bb0, 0x3027c],
    [0x311d0, 0x4ead4], [0x31264, 0x4ead4], [0x31104, 0x31074], [0x31090, 0x30e3c],
    [0x3dd84, 0x3d784], [0x3d8d4, 0x3d9dc], [0x3d8ec, 0x3d9c8], [0x3d898, 0x3d9f0],
    [0x3d9f0, 0x4ee80], [0x3d7cc, 0x3d8f4], [0x3d8f8, 0x3d0cc], [0x3d900, 0x3d6d8], [0x3d924, 0x3b2b8]]) branch(...p);
  // Complete reviewed function bodies, plus explicitly bounded caller slices.
  // The movement model ends BEFORE CheckMapEdge/CheckObject and excludes options1/2.
  const spans = [[0x50bfc, 68], [0x30d80, 188], [0x30cfc, 132], [0x30418, 248], [0x2ff70, 28],
    [0x505c4, 1372], [0x4eb7c, 576], [0x4ead4, 168], [0x31118, 568], [0x30e3c, 568],
    [0x31074, 40], [0x31b14, 40], [0x3109c, 124], [0x31b3c, 124], [0x3162c, 1256],
    [0x3dc44, 284], [0x3cfe4, 160], [0x3d784, 752], [0x3c43c, 64], [0x3dd60, 68],
    [0x388a0, 92], [0x38b8c, 48], [0x38bd0, 16], [0x30238, 136], [0x4ee80, 44], [0x3c840, 56]];
  return { native, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

export function nativeViewport(w, h) {
  for (const n of [w, h]) assert.ok(Number.isInteger(n) && n >= 40 && n <= 4096, 'Reviewed logical image domain');
  // loadResource: DP=(0,52), DPW=LCDW, DPH=LCDH-104, here LCD=240x400.
  const displayed = { w: Math.min(w, 240), h: Math.min(h, 296) };
  return { dims: { w, h }, displayed, origin: { x: (240 - displayed.w) >> 1, y: 52 + ((296 - displayed.h) >> 1) },
    maxscroll: { x: Math.max(w - 240, 0), y: Math.max(h - 296, 0) },
    camera: { x: w < 240 ? 0 : (w >> 1) - 120, y: h < 296 ? 0 : (h >> 1) - 148 } };
}
export function nativeCenter(cursor, camera, view, force = false) {
  const loX = camera.x === 0 ? 0 : 40, loY = camera.y === 0 ? 0 : 20;
  const hiX = view.displayed.w - (camera.x === view.maxscroll.x ? 0 : 40);
  const hiY = view.displayed.h - (camera.y === view.maxscroll.y ? 0 : 20);
  const inside = cursor.x >= camera.x + loX && cursor.x <= camera.x + hiX
    && cursor.y >= camera.y + loY && cursor.y <= camera.y + hiY;
  return !force && inside ? { ...cursor }
    : { x: camera.x + (view.displayed.w >> 1), y: camera.y + 52 + (view.displayed.h >> 1) };
}
export function nativeAxis(p, c, delta, dim, display, max, deadzone) {
  // Literal branch order, NOT an unconditional final clamp. Injected states
  // can leave the valid cursor window on the negative scrolling path.
  let q = p + delta;
  if (delta >= 0) {
    if (q - c > display - deadzone) {
      if (c !== max) c = clamp(c + delta, 0, max);
      q = Math.min(q, dim - 10);
    }
  } else if (q - c < deadzone) {
    if (c === 0) q = Math.max(4, q);
    else c = clamp(c + delta, 0, max);
  }
  return { position: q, camera: c };
}
// Call nativeAxis with the actual native scroll-enable condition (image >= DP),
// including equality. Small images need a separate positive-path clamp.
export function nativeMove(cursor, camera, view, dx, dy) {
  const axis = (p, c, d, dim, show, max, dz, dp) => d === 0 ? { position: p, camera: c }
    : d > 0 && dim < dp ? { position: Math.min(p + d, dim - 10), camera: c }
      : nativeAxis(p, c, d, dim, show, max, dz);
  const x = axis(cursor.x, camera.x, dx, view.dims.w, view.displayed.w, view.maxscroll.x, 40, 240);
  const y = axis(cursor.y, camera.y, dy, view.dims.h, view.displayed.h, view.maxscroll.y, 20, 296);
  return { cursor: { x: x.position, y: y.position }, camera: { x: x.camera, y: y.camera } };
}
export function nativeKeyStep({ elapsed = 0, timestampPresent = true, double = false, visible = true } = {}) {
  assert.ok(Number.isSafeInteger(elapsed) && elapsed >= 0, 'Clock rollback/overflow not modeled');
  return !visible ? 0 : double ? 40 : !timestampPresent ? 5 : elapsed > 500 ? 9 : 6;
}
export function nativeDoubleTap(previousKey, key, gap) {
  assert.ok(Object.hasOwn(DIRS, key) && Number.isSafeInteger(gap) && gap >= 0);
  return previousKey === key && gap <= 199;
}

export function readCursorCorpus(root) {
  const read = name => JSON.parse(readFileSync(resolve(root, `public/assets/${name}.json`), 'utf8'));
  const mapsJson = read('maps'), manifest = read('manifest'), spritesJson = read('sprites'), records = [];
  assert.deepEqual(mapsJson.maps.map(m => m.id), NPC_MAP_IDS);
  for (const map of mapsJson.maps) {
    assert.match(map.path, /^mf\/_FILE_M_\d{2,3}$/);
    assert.equal(Number(map.path.split('_').at(-1)), map.id, 'Map identity must match original record');
    const matches = manifest.records.filter(r => r.name === map.path); assert.equal(matches.length, 1);
    const bytes = readFileSync(resolve(root, '.analysis/rop1/analysis/records', map.path.replace('/', '_') + '.bin'));
    verifyMapRecord(bytes, map, matches[0].sha256, { decodeFunctionChunk: () => [] });
    records.push({ name: map.path, sha256: sha(bytes) });
  }
  assert.equal(sha(records.map(r => `${r.name}:${r.sha256}`).join('\n')), NPC_CORPUS_SHA);
  const imageDimensions = {};
  for (const r of manifest.records.filter(r => r.name?.startsWith('mt/_IMG_M_'))) {
    const im = manifest.images.find(i => i.id === r.imageIds[0]); assert.ok(im);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  // Staged asset alias, not independently certified image/alias decoding here.
  imageDimensions[23] = { ...imageDimensions[18] };
  for (const m of mapsJson.maps) assert.ok(imageDimensions[m.imageId]);
  return { context: { mapsJson, spritesJson, imageDimensions }, records };
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const [k, v] of Object.entries(node)) if (k !== 'range') {
    if (Array.isArray(v)) for (const x of v) walk(x, visit); else if (v && typeof v === 'object') walk(v, visit);
  }
}
/**
 * Modular-lane cursor extraction. The idle direction owner is
 * `handleDirectionAction` (the former `switch (mapped.action)` cases), the hold
 * cell is `input.cursorHoldState` inside `cursorHoldOf`, and the movement call
 * is the lane's `moveSessionCursor` seam. The four reviewed direction branches
 * stay pinned even though the modular router dispatches them from one helper.
 * @param {{ name: string, text: string }[]} sources
 * @returns {any}
 */
export function extractModularCursorHost(sources) {
  const entry = sources.find(source => basename(typeof source === 'string' ? '' : source.name) === 'keyboard-router.js');
  assert.ok(entry, 'Missing reviewed host module keyboard-router.js');
  const text = typeof entry === 'string' ? entry : entry.text;
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const functions = new Map();
  walk(ast, n => { if (n.type === 'FunctionDeclaration' && n.id?.name) functions.set(n.id.name, n); });
  const hold = functions.get('cursorHoldOf');
  assert.ok(hold && containsNode(hold, n => n.type === 'MemberExpression' && n.property?.name === 'cursorHoldState'),
    'Review changed hold owner');
  const inside = (n, p) => n.range[0] >= p.range[0] && n.range[1] <= p.range[1];
  const refs = []; walk(ast, n => { if (n.type === 'Identifier' && n.name === 'cursorHoldState') refs.push(n); });
  assert.ok(refs.every(r => inside(r, hold)), 'Hold owner changed: review keyup/frame path');
  const cases = functions.get('handleDirectionAction');
  assert.ok(cases, 'Review changed idle input switch');
  const branches = ['left', 'right', 'up', 'down'];
  assert.ok(branches.slice(0, 3).every(action => containsNode(cases, n => n.type === 'BinaryExpression'
    && n.operator === '===' && n.left?.type === 'MemberExpression' && n.left.object?.name === 'mapped'
    && n.left.property?.name === 'action' && n.right?.value === action)), 'Movement branches changed');
  assert.ok(containsNode(cases, n => n.type === 'IfStatement' && n.alternate?.type === 'ExpressionStatement'
    && n.alternate.expression?.left?.name === 'dirY'), 'Movement default branch changed');
  const movement = []; walk(cases, n => { if (n.type === 'CallExpression' && n.callee?.name === 'callLane'
    && n.arguments[1]?.value === 'moveSessionCursor') movement.push(n); });
  assert.equal(movement.length, 1, 'Review changed moveSessionCursor seam');
  const host = extractHostFunctions(sources, ['moveSessionCursor', 'keyActionFor', 'isEditableKeyTarget',
    'skipEntryAllows', 'escapeArming', 'escapeCancelDecision', 'hasRetainedUseTuple',
    // Pack1 direction keys are no longer applied by the keydown callback: moveSessionCursor only
    // queues the key on the room's NativeCursorInput owner (731b6076, 16c8763f) and the scheduled
    // room Process applies it (processNativeCursorInput, native GameFrame_KeyProcess). Keyup
    // clears it (releaseNativeRoomKey). These real owners are extracted, never stubbed.
    'quickSaveOwnsInput', 'currentNativeCursorOwner', 'processNativeCursorInput',
    'syncNativeCursorMovementMode', 'releaseNativeRoomKey']);
  const fragments = { hold: text.slice(...hold.range), cases: text.slice(...cases.range), helpers: host.source };
  return { ...host, source: `${fragments.hold}\n${host.source}\n${fragments.cases}`,
    seam_sha256: Object.fromEntries(Object.entries(fragments).map(([k, v]) => [k, sha(v.replace(/\r\n/g, '\n'))])),
    movement_calls: branches.length };
}
function containsNode(node, predicate) {
  let found = false; walk(node, n => { if (predicate(n)) found = true; }); return found;
}
export function extractCursorHost(source = readRop1HostSources()) {
  if (Array.isArray(source)) return extractModularCursorHost(source);
  assert.equal(typeof source, 'string', 'extractCursorHost expects a single source string or readRop1HostSources() entries');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const switches = [], holders = [], refs = [], calls = [];
  walk(ast, n => {
    if (n.type === 'SwitchStatement' && n.discriminant.type === 'MemberExpression'
      && n.discriminant.object.name === 'mapped' && n.discriminant.property.name === 'action'
      && ['left', 'right', 'up', 'down', 'skip', 'cancel'].every(x => n.cases.some(c => c.test?.value === x))) switches.push(n);
    if (n.type === 'VariableDeclaration' && n.declarations.some(d => d.id.name === 'cursorHoldState')) holders.push(n);
    if (n.type === 'Identifier' && n.name === 'cursorHoldState') refs.push(n);
    if (n.type === 'CallExpression' && n.callee.name === 'moveSessionCursor') calls.push(n);
  });
  assert.equal(switches.length, 1, 'Review changed idle input switch'); assert.equal(holders.length, 1, 'Review changed hold owner');
  const cases = switches[0].cases.filter(c => ['left', 'right', 'up', 'down', 'skip', 'cancel'].includes(c.test?.value));
  const inside = (n, p) => n.range[0] >= p.range[0] && n.range[1] <= p.range[1];
  assert.ok(refs.every(r => inside(r, holders[0]) || cases.some(c => inside(r, c))), 'Hold owner changed: review keyup/frame path');
  assert.equal(calls.length, 4, 'Movement caller count changed: review frame/key owner');
  assert.ok(calls.every(r => cases.some(c => inside(r, c))), 'Movement outside reviewed idle cases');
  const host = extractHostFunctions(source, ['moveSessionCursor', 'keyActionFor', 'isEditableKeyTarget',
    'skipEntryAllows', 'escapeArming', 'escapeCancelDecision', 'hasRetainedUseTuple',
    // Pack1 direction keys are no longer applied by the keydown callback: moveSessionCursor only
    // queues the key on the room's NativeCursorInput owner (731b6076, 16c8763f) and the scheduled
    // room Process applies it (processNativeCursorInput, native GameFrame_KeyProcess). Keyup
    // clears it (releaseNativeRoomKey). These real owners are extracted, never stubbed.
    'quickSaveOwnsInput', 'currentNativeCursorOwner', 'processNativeCursorInput',
    'syncNativeCursorMovementMode', 'releaseNativeRoomKey']);
  const fragments = { hold: source.slice(...holders[0].range), cases: cases.map(c => source.slice(...c.range)).join('\n'), helpers: host.source };
  return { ...host, source: `${fragments.hold}\n${host.source}\nfunction dispatchCursorKey(mapped,event){switch(mapped.action){${fragments.cases}}}`,
    seam_sha256: Object.fromEntries(Object.entries(fragments).map(([k, v]) => [k, sha(v.replace(/\r\n/g, '\n'))])), movement_calls: calls.length };
}
export function cursorHost(host, session, actions) {
  let now = 1000; const trace = [];
  const snap = session.snapshot();
  const c = createRop1AuditContext({
    ...actions, session, screen: 'game', mg: null, halt: false, paused: false, INSPECT: false,
    request: 1, gate: { issue: () => 1, isCurrent: t => t === 1 },
    transferDraft: null, armedUseSlot: null, armedCombineSlot: null, useCursorArmed: false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    // Room owner state read by the extracted owners above (fresh-run values; nothing is open/pending).
    quickSaveState: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null, nativeCursorOwner: null,
    maps: new Map(), sprites: new Map(), // describeCursor arrives with `actions` (loaded from the audited root)
    resetActorAction: () => { throw new Error('Reset key not in fixture'); }, cycleItemAction: () => { throw new Error('Cycle key not in fixture'); },
    lastSnap: snap, lastPanelSig: null, paintOwner: { busy: () => true },
    runAction: (kind, fn) => { trace.push({ type: 'action', kind }); fn(1); },
    syncChrome: () => {}, unlockAudio: () => {}, notify: text => trace.push({ type: 'notify', text }),
    renderGame: () => { throw new Error('Painter outside cursor seam'); }, cancelTransfer: () => { throw new Error('Transfer not in fixture'); },
    Date: { now: () => now }, performance: { now: () => now }, gameTouchClock: () => now,
    GAME_PACK: { id: 1 },
  }, host?.hostModules ?? null);
  return { trace, context: c,
    press(event, at) { now = at; const e = { ...event, preventDefault: () => trace.push({ type: 'preventDefault' }) };
      const mapped = c.keyActionFor(e); c.handleDocumentKeyDown(e); return mapped ? copy(mapped) : mapped; },
    // One scheduled room Process / key release of the real owners (direction keys only).
    process(at) { now = at; c.processNativeCursorInput(); },
    release() { c.releaseNativeRoomKey(); },
    map(event) { const mapped = c.keyActionFor(event); return mapped ? copy(mapped) : mapped; },
    hold() { const hold = c.state.input.cursorHoldState; return hold ? copy(hold) : { dir: null, startTime: 0, lastTime: 0 }; } };
}
function fixture(core, w = 1024, h = 1024) {
  const map = { id: 0, musicId: 0, imageId: 0, name: 'controlled cursor', floor: '', sprites: [], doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } };
  const s = new core.GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w, h } } });
  s.enterMap(0); s.game.cursor = { x: 400, y: 400 }; s.camera = { x: 300, y: 300 }; return s;
}
function observation(s) { return { cursor: { ...s.game.cursor }, camera: { ...s.camera } }; }
function tally() { return { comparisons: 0, mismatches: 0, examples: [] }; }
function compare(t, input, expected, actual) {
  t.comparisons++; if (!same(expected, actual)) { t.mismatches++;
    if (t.examples.length < 12) t.examples.push({ input, expected: copy(expected), actual: copy(actual) }); }
}
function settleEntry(s, mapId, limit = 1200) {
  for (let steps = 0; steps <= limit; steps++) {
    if (s.mapId !== mapId) return { reason: 'map-change', steps, mapId: s.mapId, wait: s.wait, ...observation(s) };
    if (s.error) throw new Error(JSON.stringify(s.error));
    if (s.wait === null && s.funcQueue.length === 0) return { reason: 'idle', steps, mapId, wait: s.wait, ...observation(s) };
    if (['select', 'minigame', 'gameover', 'credits', 'blocked'].includes(s.wait)) return { reason: s.wait, steps, mapId, wait: s.wait, ...observation(s) };
    if (steps === limit) return { reason: 'limit', steps, mapId, wait: s.wait, ...observation(s) };
    if (s.wait === 'dialogue') s.advanceDialogue(); else if (s.wait === 'popup') s.dismissPopup(); else { s.didRender(); s.tick(); }
  }
}
export function replayMapEntry(core, context, mapId, seed, injectCenter = false) {
  const s = new core.GameSession(context); s.game.cursor = { ...seed };
  const original = s.evaluateAndQueue; let beforeC0 = null;
  s.evaluateAndQueue = function (map, chunk, id) {
    if (map.id === mapId && id === 0 && beforeC0 === null) {
      const dims = context.imageDimensions[map.imageId], view = nativeViewport(dims.w, dims.h);
      beforeC0 = observation(this);
      if (injectCenter) this.game.cursor = nativeCenter(this.game.cursor, view.camera, view, true);
    }
    return original.call(this, map, chunk, id);
  };
  s.enterMap(mapId); assert.ok(beforeC0, 'Actual entry must reach target C0');
  return { beforeC0, after: settleEntry(s, mapId) };
}

function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runCursorAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop1-npc-fast-audit.mjs', 'rop1-checkpoint-fast-audit.mjs',
    'rop1-audio-fast-audit.mjs', 'rop1-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map(f => resolve(HERE, f))];
  const hashes = files.map(f => sha(readFileSync(f)));
  const proof = readCursorContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))), corpus = readCursorCorpus(root);
  const [core, opening, playerActions, script, nativeCursor] = await Promise.all(['src/packs/rop1/application/vm.js', 'src/platform/classic/opening.js', 'src/packs/rop1/application/player-actions.js', 'src/platform/classic/script.js', 'src/packs/rop1/presentation/render/native-cursor.js']
    .map(f => import(pathToFileURL(resolve(root, f)).href)));
  const actions = { ...playerActions, describeCursor: nativeCursor.describeCursor };
  const hostModules = await loadRop1AuditHostModules(root);
  const host = { ...extractCursorHost(readRop1HostSources(root)), root, hostModules };
  const geometries = [...new Map(corpus.context.mapsJson.maps.map(m => { const d = corpus.context.imageDimensions[m.imageId]; return [`${d.w}x${d.h}`, d]; })).values()];
  const viewport = tally(), movement = tally(), centering = tally(), op8 = tally(), touch = tally(), speedBank = tally(), speedMove = tally();
  const s = fixture(core), geometryRows = [];
  for (const [index, dims] of [...geometries, { w: 350, h: 410 }].entries()) {
    const n = nativeViewport(dims.w, dims.h), v = opening.computeViewport(dims.w, dims.h);
    compare(viewport, dims, { displayed: n.displayed, origin: n.origin, maxscroll: n.maxscroll, camera: n.camera },
      { displayed: v.displayed, origin: v.origin, maxscroll: v.maxscroll, camera: opening.targetScroll(dims.w >> 1, dims.h >> 1, v) });
    const start = movement.comparisons, errors = movement.mismatches;
    for (const axis of ['x', 'y']) {
      const dim = axis === 'x' ? dims.w : dims.h, max = n.maxscroll[axis];
      for (let c = 0; c <= max; c++) for (let p = 4; p <= dim - 10; p++) for (const d of [-40, -9, -6, -5, 5, 6, 9, 40]) {
        const cur = { x: 80, y: 80, [axis]: p }, cam = { x: 0, y: 0, [axis]: c }, dx = axis === 'x' ? d : 0, dy = axis === 'y' ? d : 0;
        compare(movement, { dims, axis, p, c, d }, nativeMove(cur, cam, n, dx, dy), core.applyCursorDelta(cur, cam, v, dx, dy));
      }
    }
    geometryRows.push({ ...dims, domain: index < geometries.length ? 'staged-corpus-dimensions' : 'controlled-tall-image',
      comparisons: movement.comparisons - start, mismatches: movement.mismatches - errors });
    const cams = max => [...new Set([0, Math.floor(max / 2), max])];
    for (const x of cams(n.maxscroll.x)) for (const y of cams(n.maxscroll.y)) {
      const cam = { x, y }, points = (c, show, dim, dz) => [...new Set([-1, 0, 4, dim - 10, dim, dim + 1,
        c, c + show, c - 1, c + show + 1, c + dz - 1, c + dz, c + dz + 1, c + show - dz - 1, c + show - dz, c + show - dz + 1])];
      for (const px of points(x, n.displayed.w, dims.w, 40)) for (const py of points(y, n.displayed.h, dims.h, 20)) {
        s.viewport = v; s.camera = { ...cam }; s.game.cursor = { x: px, y: py };
        const expected = nativeCenter(s.game.cursor, cam, n); s.moveCenter();
        compare(centering, { dims, cam, cursor: { x: px, y: py } }, expected, s.game.cursor);
      }
      s.viewport = v; s.camera = { ...cam }; s.execute({ pc: 0 }, { opcode: 8, operands: [] });
      compare(op8, { dims, cam }, nativeCenter({ x: 0, y: 0 }, cam, n, true), s.game.cursor);
    }
    // Identical valid world target, OK-in-progress=0. No DOM/OK dispatch oracle.
    for (const visible of [true, false]) {
      s.viewport = v; s.camera = { x: 0, y: 0 }; s.game.cursor = { x: 80, y: 80 }; s.game.cursorVisible = visible;
      const expected = nativeMove(s.game.cursor, s.camera, n, 20, 10); s.touchMoveTo(100, 90);
      compare(touch, { dims, visible, ok_in_progress: 0, target: { x: 100, y: 90 } }, expected, observation(s));
    }
  }
  const bankSession = fixture(core);
  for (let def = 0; def <= 255; def++) {
    const fast = 255 - def; bankSession.execute({ pc: 0 }, { opcode: 11, operands: [def, fast] });
    compare(speedBank, { def, fast }, { def: def === 255 ? 5 : def, fast: fast === 255 ? 9 : fast },
      { def: bankSession.game.cursorDefSpd, fast: bankSession.game.cursorFastSpd });
    for (const accelerated of [false, true]) {
      bankSession.game.cursor = { x: 400, y: 400 }; bankSession.camera = { x: 300, y: 300 };
      const step = nativeKeyStep({ elapsed: accelerated ? 501 : 0 }), expected = { x: 400 + step, y: 400 };
      bankSession.movePlayer(1, 0, { fast: accelerated }); compare(speedMove, { def, fast, accelerated }, expected, bankSession.game.cursor);
    }
  }
  const entry = tally(), routes = [], seed = { x: 17, y: 29 }, sites = { 8: [], 11: [] }; let chunks = 0;
  for (const map of corpus.context.mapsJson.maps) {
    const dims = corpus.context.imageDimensions[map.imageId], view = nativeViewport(dims.w, dims.h);
    const actual = replayMapEntry(core, corpus.context, map.id, seed), control = replayMapEntry(core, corpus.context, map.id, seed, true);
    compare(entry, { mapId: map.id, seed }, { cursor: nativeCenter(seed, view.camera, view, true), camera: view.camera }, actual.beforeC0);
    routes.push({ mapId: map.id, equal: same(actual.after, control.after), actual: actual.after, center_only_control: control.after });
    for (const c of map.functions.chunks) { chunks++;
      for (const i of script.decodeFunctionChunk(Buffer.from(c.hex, 'hex'), { mapId: map.id, chunkId: c.id })) {
        if (Object.hasOwn(sites, i.opcode)) sites[i.opcode].push({ mapId: map.id, chunkId: c.id, offset: i.offset, operands: [...i.operands] });
      }
    }
  }
  const keyCases = [];
  const keyRun = (label, direction, events) => {
    const actual = fixture(core), seam = cursorHost(host, actual, actions), n = nativeViewport(1024, 1024);
    let expected = observation(actual), key = null, pressed = 0, lastKey = null, lastAt = 0, double = false;
    const rows = [];
    for (const e of events) {
      const previousExpected = copy(expected), previousActual = observation(actual);
      if (e.type === 'up') { key = null; pressed = 0; seam.release(); }
      if (e.type === 'down') {
        if (key === null) { key = direction; pressed = e.at; double = nativeDoubleTap(lastKey, key, e.at - lastAt); lastKey = key; lastAt = e.at; }
        seam.press({ key: `Arrow${direction[0].toUpperCase()}${direction.slice(1)}`, shiftKey: e.shift === true, repeat: e.repeat === true }, e.at);
      }
      if (e.type === 'frame' || e.type === 'down') {
        if (key !== null) { const step = nativeKeyStep({ elapsed: e.at - pressed, double }), [dx, dy] = DIRS[key];
          expected = nativeMove(expected.cursor, expected.camera, n, dx * step, dy * step); double = false; }
        // Same explicit frame stimulus, but host keydown delivery is separate. The queued key is applied by
        // the real room Process (processNativeCursorInput) at this frame's time, before the VM tick.
        seam.process(e.at); actual.didRender(); actual.tick();
      }
      const observed = observation(actual), delta = (a, b) => ({ x: a.cursor.x - b.cursor.x, y: a.cursor.y - b.cursor.y });
      const expectedDelta = delta(expected, previousExpected), actualDelta = delta(observed, previousActual);
      rows.push({ event: e, equal: same(expected, observed) && same(expectedDelta, actualDelta),
        expected: copy(expected), actual: observed, expected_delta: expectedDelta, actual_delta: actualDelta });
    }
    keyCases.push({ label, direction, rows, host_hold: seam.hold(), host_trace: seam.trace });
  };
  for (const direction of Object.keys(DIRS)) {
    keyRun('held-single-keydown', direction, [{ type: 'down', at: 1000 }, ...[1100, 1200, 1499, 1500, 1501].map(at => ({ type: 'frame', at }))]);
    keyRun('held-repeat-boundary', direction, [1000, 1300, 1499, 1500, 1501].map((at, i) => ({ type: 'down', at, repeat: i > 0 })));
    keyRun('shift-first-press', direction, [{ type: 'down', at: 1000, shift: true }]);
    for (const gap of [198, 199, 200]) keyRun(`double-tap-${gap}`, direction,
      [{ type: 'down', at: 1000 }, { type: 'up', at: 1010 }, { type: 'down', at: 1000 + gap }]);
    keyRun('released-300ms-taps', direction, [1000, 1300, 1600].flatMap(at => [{ type: 'down', at }, { type: 'up', at: at + 10 }]));
  }
  const policySession = fixture(core), policyHost = cursorHost(host, policySession, actions);
  const mappings = ['2', '8', '4', '6', '#', 'Escape'].map(key => ({ key, actual: policyHost.map({ key }) }));
  policyHost.press({ key: '#' }, 1000); policyHost.press({ key: 'Escape' }, 2000);
  const policy = { mappings, idle_empty_selection_trace: policyHost.trace,
    native_idle_hash: 'toggles Map_changeDrawCollision byte', native_clr: 'pauses gas/playtime and opens menu0',
    classification: { digits_2_8: 'documented-PC-numpad-host-policy', escape_vs_clr: 'different-host-alias-not-equivalent-key',
      idle_hash: 'native-byte-toggle-versus-host-idle-entry-only; native-overlay-pixels-not-reviewed' } };
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((f, i) => sha(readFileSync(f)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  const groups = { viewport, movement, centering, op8, touch, speed_bank: speedBank, speed_move: speedMove, entry };
  const comparisons = Object.values(groups).reduce((n, g) => n + g.comparisons, 0), mismatches = Object.values(groups).reduce((n, g) => n + g.mismatches, 0);
  return { schema_version: 1, pack: 1, audit_kind: 'ordinary-cursor-input-and-entry',
    status: !sealed ? 'INCOMPLETE' : mismatches || keyCases.some(k => k.rows.some(r => !r.equal)) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), native_sha256: proof.native.sha256, reviewed_native: proof.reviewed,
    corpus_sha256: NPC_CORPUS_SHA, original_records: corpus.records.length, function_chunks: chunks,
    web_decoder_opcode_census: sites, host_seam_sha256: host.seam_sha256, host_function_lf_sha256: host.hashes_lf,
    movement_call_count: host.movement_calls, geometry_domains: geometryRows, groups, comparisons, mismatches,
    map_entry_seed: seed, entry_isolation: routes, entry_isolation_mismatches: routes.filter(r => !r.equal).length,
    key_sequences: keyCases, policy, duration_ms: Math.round(performance.now() - started),
    not_checked: ['Original ARM-derived rules, not original CPU execution; logical LCD240x400, no native hardware/OS repeat timing',
      'Movement option0 coordinate writes before native edge/hover callbacks; options1/2, hover/edge dispatch and pixels not certified',
      'Full finite axis position/camera domains include injected states that may be unreachable; tall image is controlled, not shipped',
      'Center decision boundary samples, not every 2D state; image dimensions and alias23->18 are staged, not independently image-decoded',
      'Map-entry differential injects only native center before actual C0 in the SAME web VM; no native script semantics or fresh-play reachability proof',
      'Entry stops at map change, choice/minigame/terminal or1200steps; different termination reasons remain visible, not counted as full routes',
      'Host extracts actual idle key clauses/helpers; queue runs synchronously, chrome/painter are boundary doubles, no full DOM event loop',
      'Frame stimuli use actual GameSession ticks plus reviewed caller census; no claim of measured browser frame or native FPS cadence',
      'Frozen per-call clock, no rollback or mid-instruction500ms crossing; Shift/PC numpad are host extensions',
      'Touch uses valid same-world target and native OK-byte0; no pointer mapping, OK-byte1 equivalence or subsequent OK activation proof',
      'Opcode8/11 presence census uses current web decoder over raw-certified chunks; all native opcode widths not independently reaudited here',
      'Speed operand vectors (v,255-v) cover each byte marginal, not all65536pairs; actual VM opcode path tested without shipped reachability',
      'Hash idle native collision-byte toggle proven, native renderer/Android event exposure not reviewed; Escape is not native CLR'] };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; if (!['--root', '--output'].includes(flag) || seen.has(flag) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop1-cursor-fast-audit.mjs [--root path] [--output new-file.json]');
    seen.add(flag); const value = resolve(args[++i]); if (flag === '--root') root = value; else output = value;
  }
  if (output && existsSync(output)) throw new Error(`EEXIST: evidence is not overwritten: ${output}`);
  const r = await runCursorAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
