#!/usr/bin/env node

// Main-reviewed ARM reference, finite rule domains and actual JS host seams.
// This is not original CPU execution, a full playthrough or a raster oracle.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';
import { loadOriginalArt } from './rop3-digi-grasp-render-fast-audit.mjs';
import { recordingContext } from './rop2-primitive-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost, loadRop3AuditHostModules, readRop3HostSources, rop3SourceTexts } from './rop3-gauge-clock-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set(), SLOTS = [0, 13, 14, 15], ART = 'i/MGR_MINI_00';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const equal = (a, b) => a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));
const KEYS = [...Array.from({ length: 272 }, (_, i) => i - 16), -9999, -2147483648, 2147483647];
const cellsOf = (mask) => Array.from({ length: 10 }, (_, i) => (mask >> i) & 1);
const bitCount = (mask) => cellsOf(mask).reduce((a, b) => a + b, 0);
export const ANA_ART_PIN = Object.freeze({ name: ART, file: '0093-06f94bce.bin',
  sha256: '2dc939f0617d4916b3032cc1b3c0b5a775fd4f38e49b49e2cf19ef88377aa501', children: 2 });

export function readAnaContract(bytes) {
  const native = readReviewedRop3Native(bytes), word = (a) => native.read(a, 4).readUInt32LE();
  for (const [a, w] of [
    [0x79efc, 0xebffe141], [0x79fd4, 0xe59f21b4], [0x79fec, 0xe190a0f1], [0x79ff4, 0xebffe103],
    [0x7a018, 0xe0c7b793], [0x7a038, 0xe2833004], [0x7a05c, 0xe3520004], [0x7a060, 0xc3a02008],
    [0x7a064, 0xd3a02010], [0x7a0d8, 0xe1d160f4], [0x7a0e4, 0xebffe0c7], [0x7a0f8, 0xe1d330fa],
    [0x7a100, 0xe2833004], [0x7a1c0, 0x0a000064], [0x7a1fc, 0x03a02001], [0x7a24c, 0xe3530001],
    [0x7a264, 0x0a000035], [0x7a2a0, 0xe3520002], [0x7a2d0, 0xe19520d2], [0x7a2d8, 0xe1510002],
    [0x7a2dc, 0x0a000002], [0x7a300, 0xeb0054e4], [0x7a31c, 0x03a02000], [0x7a330, 0xe3a02002],
    [0x7a370, 0x03a03002], [0x71648, 0xe35c0f46], [0x7164c, 0xc24ccf4d], [0x71650, 0xc24cc002],
    [0x71654, 0xc1a0c78c], [0x71664, 0xe1c340b2], [0x7241c, 0xe1d300f2], [0x7e270, 0xe5c12000],
    [0x7e274, 0xe5c1200c], [0x7e278, 0xe5c1200b], [0x7e288, 0xe5c20001], [0x7da98, 0x15c3200b],
    [0x7dac8, 0x124cc001], [0x7dc08, 0x128cc001], [0x7dc14, 0x05c0300b], [0x7dc50, 0xe3520004],
    [0x7dc9c, 0xe3500004], [0x7dce0, 0xe3520004], [0x7dd48, 0xe3510000], [0x7dd24, 0xebfff572],
    [0x7dd34, 0xebfff54b], [0x7b3b4, 0xe19520d3], [0x7b3bc, 0xe2822009], [0x7b3dc, 0xe3520001],
    [0x7b3e4, 0xe3530004], [0x4ef3c, 0xe3540032], [0x4ef40, 0x03550001], [0x4ef6c, 0xeb00ac88],
  ]) assert.equal(word(a), w, `Reviewed Ana instruction @${a.toString(16)}`);
  for (const [literal, target] of [[0x7a180, 0xa8144], [0x7a190, 0xa8148], [0x7a188, 0xa8150], [0x7e5c0, 0xa8138], [0x7e5bc, 0xa8134]]) {
    assert.equal(word(0xa6900 + word(literal)), target, `Reviewed Ana GOT @${literal.toString(16)}`);
  }
  assert.equal(word(0xa6ac4), 0xbe360, 'Map_getDPY and Map_initVar share _iIDCamera');
  const shorts = (a, n) => Array.from({ length: n }, (_, i) => native.read(a + 2 * i, 2).readInt16LE());
  return { native, x: shorts(0xa8144, 2), selX: shorts(0xa8148, 3), y: shorts(0xa8150, 6),
    codes: Object.fromEntries([13, 14, 15].map((slot) => [slot, [...native.read(0xa8138 + (slot - 13) * 4, 4)]])),
    display: { width: 240, height: 400, cx: 120, dpy: (400 - 0x134 - 2) >> 1 }, cursorBias: word(0x7a038) & 255 };
}

export function nativeAnaAnswer(rng) {
  if (typeof rng !== 'function') throw new TypeError('Reviewed inclusive RNG required');
  let calls = 0;
  const draw = (lo, hi) => {
    if (++calls > 1000) throw new Error('RNG rejection budget exhausted; not a completed audit');
    const v = rng(lo, hi); if (!Number.isInteger(v) || v < lo || v > hi) throw new RangeError('RNG outside reviewed inclusive bounds'); return v;
  };
  const code = [draw(0, 1)]; code.push(code[0] === 1 ? draw(0, 2) : draw(1, 9));
  if (code[0] === 1 && code[1] === 1) code[1] = 2;
  const forced = code[0] === 0 && code[1] === 1 ? 2 : code[0] === 0 && code[1] === 2 ? 1
    : code[0] === 1 && code[1] === 2 ? 0 : code[0] === 1 && code[1] === 0 ? 2 : null;
  const reject = (at, lo, hi) => {
    let clean;
    do {
      clean = true;
      // Original traverses ALL earlier digits, continuing after a reroll,
      // then rescans if any collision occurred (7a244/7a298 loop heads).
      for (let i = 0; i < at; i += 1) if (code[at] === code[i]) { code[at] = draw(lo, hi); clean = false; }
    } while (!clean);
  };
  code.push(forced ?? draw(0, 2)); if (forced === null) reject(2, 0, 2);
  const high = code[2] === 2 ? 8 : 9; code.push(draw(0, high)); reject(3, 0, high);
  return code;
}
export function rawStream(prefix = []) {
  if (!prefix.every((v) => Number.isInteger(v) && v >= 0)) throw new RangeError('Nonnegative raw RNG words');
  let calls = 0;
  return { rng(lo, hi) {
    if (calls >= 1000) throw new Error('Controlled RNG budget exhausted');
    const at = calls++, raw = at < prefix.length ? prefix[at] : (at - prefix.length) % 10;
    return lo + raw % (hi - lo + 1);
  }, calls: () => calls };
}

const goodCode = (code) => Array.isArray(code) && code.length === 4 && code.every((v) => Number.isInteger(v) && v >= 0 && v <= 9);
function validate(s) {
  if (!SLOTS.includes(s.slot) || !goodCode(s.code) || !Array.isArray(s.cells) || s.cells.length !== 10
    || !s.cells.every((v) => v === 0 || v === 1) || s.count !== s.cells.reduce((a, b) => a + b, 0) || s.count > 4
    || !Number.isInteger(s.cursor) || s.cursor < 0 || s.cursor > 9 || ![0, 1].includes(s.armed)
    || (s.armed && ![4, 9].includes(s.cursor))) throw new RangeError('Reviewed reachable Ana state');
}
export function nativeAnaVerdict(code, cells) {
  if (!goodCode(code) || !Array.isArray(cells) || cells.length !== 10 || !cells.every((v) => v === 0 || v === 1)) throw new RangeError('Reviewed Ana verdict domain');
  for (let i = 0; i < 4; i += 1) if (cells[(code[i] + 9) % 10] !== 1) return false;
  return true;
}
function keyClass(k) {
  for (const [key, alias] of [[-1, 50], [-2, 56], [-3, 52], [-4, 54], [-5, 53]]) if (k === key || k === alias) return key;
  return 0;
}
export function nativeAnaKey(state, key) {
  validate(state);
  if (!Number.isInteger(key) || key < -2147483648 || key > 2147483647 || state.popup !== 'play') throw new RangeError('Reviewed Ana play key');
  const s = { ...state, cells: [...state.cells] };
  switch (keyClass(key)) {
    case -1: if (s.armed) s.armed = 0; else if (s.cursor % 5 !== 0) s.cursor -= 1; break;
    case -2: if (s.cursor % 5 === 4) s.armed = 1; else s.cursor += 1; break;
    case -3: if (s.cursor > 4) s.cursor -= 5; break;
    case -4: if (s.cursor <= 4) s.cursor += 5; break;
    case -5:
      if (s.armed) s.popup = nativeAnaVerdict(s.code, s.cells) ? 'success' : 'failure';
      else if (s.count !== 4 || s.cells[s.cursor] !== 0) { s.cells[s.cursor] ^= 1; s.count += s.cells[s.cursor] ? 1 : -1; }
      break;
    default: break;
  }
  return s;
}
const stateView = (s) => ({ cursor: s.cursor, armed: s.armed, count: s.count, cells: s.cells, popup: s.popup });
const stateNumber = (s) => {
  // Packing is injective only over this domain. Reject malformed web output
  // instead of allowing out-of-range bits to alias a valid native state.
  validate(s); assert.ok(['play', 'success', 'failure', 'intro'].includes(s.popup));
  return s.cells.reduce((mask, v, i) => mask | v << i, 0) | s.cursor << 10 | s.armed << 14 | s.count << 15
    | ({ play: 0, success: 1, failure: 2, intro: 3 }[s.popup] << 18);
};
export function reachableAnaStates(code) {
  if (!goodCode(code)) throw new RangeError('Reviewed reachability code');
  const first = { slot: 0, code, cells: cellsOf(0), cursor: 0, armed: 0, count: 0, popup: 'play' };
  const states = [first], seen = new Set([stateNumber(first)]);
  for (let i = 0; i < states.length; i += 1) for (const key of [-1, -2, -3, -4, -5]) {
    const next = nativeAnaKey(states[i], key); if (next.popup !== 'play') continue;
    const packed = stateNumber(next); if (!seen.has(packed)) { seen.add(packed); states.push(next); }
    if (states.length > 4632) throw new Error('Reviewed Ana state graph did not close');
  }
  return states;
}

export function nativeAnaContent(s, c, images) {
  validate(s); const { cx, dpy } = c.display;
  const box = (child, x, y) => ({ child, x, y, width: images[ART][child].width, height: images[ART][child].height });
  return { marks: s.cells.flatMap((v, i) => v ? [box(0, cx + c.x[Math.floor(i / 5)], dpy + c.y[i % 5])] : []),
    cursor: box(1, cx + c.selX[s.armed ? 2 : Math.floor(s.cursor / 5)], dpy + c.y[s.armed ? 5 : s.cursor % 5] + c.cursorBias) };
}
export function webAnaContent(painter, state, art, env = {}) {
  // native leaf vocabulary (2026-10-01 parity port): the Ana content is the
  // GM_DrawEffect calls on the slot gbm; everything else is the common frame.
  const p = painter.describeRoP3MinigameDraw({ ...state, frameOps: null, dpy: env.origin?.oy ?? state.dpy }, env), r = recordingContext(), known = new Set(art.images[ART]);
  const draw = r.ctx.drawImage;
  Object.defineProperty(r.ctx, 'filter', { get: () => 'none', set: (v) => assert.equal(v, 'none', 'New color processing requires review') });
  r.ctx.drawImage = function (img, ...args) {
    assert.ok(known.has(img)); assert.equal(this.globalAlpha, 1); assert.equal(this.globalCompositeOperation, 'source-over'); draw.call(this, img, ...args);
  };
  painter.paintRoP3Minigame(r.ctx, { ...p, draws: p.draws.filter((d) => d.k === 'eff' && d.src === ART) }, art); r.assertBalanced();
  const boxes = r.calls.map((call) => {
    assert.equal(call.kind, 'image', 'New selected Ana primitive requires review'); assert.equal(call.src, ART);
    assert.equal(call.args.length, 2, 'Transformed Ana image needs raster review'); assert.ok([0, 1].includes(call.child));
    const img = art.images[ART][call.child]; return { child: call.child, x: call.args[0], y: call.args[1], width: img.width, height: img.height };
  });
  const cursors = boxes.filter((b) => b.child === 1); assert.equal(cursors.length, 1); assert.equal(boxes.at(-1), cursors[0]);
  return { marks: boxes.filter((b) => b.child === 0), cursor: cursors[0] };
}

export function inspectAnaMount(source, extraSources = []) {
  const texts = rop3SourceTexts(source, extraSources), functions = [], envs = [];
  for (const text of texts) {
    const walk = (node, inside) => {
      if (!node || typeof node !== 'object') return;
      const inMount = inside || (node.type === 'FunctionDeclaration' && ['mountRoP3Minigame', 'createRop3MiniRecord'].includes(node.id?.name));
      if (node.type === 'FunctionDeclaration' && ['mountRoP3Minigame', 'createRop3MiniRecord'].includes(node.id?.name)) {
        functions.push({ node, text });
      }
      if (node.type === 'Property' && node.key?.name === 'env' && node.value?.type === 'CallExpression'
        && node.value.callee?.name === 'rop3MiniRoomEnv') envs.push(node.value);
      for (const v of Object.values(node)) {
        if (Array.isArray(v)) { for (const child of v) if (child?.type) walk(child, inMount); }
        else if (v?.type) walk(v, inMount);
      }
    };
    walk(parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }), false);
  }
  const ctxAssignments = (node) => {
    const keys = [];
    const scan = (child) => {
      if (!child || typeof child !== 'object') return;
      if (child.type === 'AssignmentExpression' && child.left?.type === 'MemberExpression'
        && child.left.object?.name === 'createCtx') keys.push(child.left.property?.name);
      for (const v of Object.values(child)) {
        if (Array.isArray(v)) { for (const x of v) if (x?.type) scan(x); }
        else if (v?.type) scan(v);
      }
    };
    scan(node);
    return keys;
  };
  const mounts = functions.filter(({ node }) => ctxAssignments(node).length > 0);
  assert.equal(mounts.length, 1, 'One actual Ana mount declaration required');
  assert.equal(envs.length, 1, 'One actual Ana painter environment required');
  const mount = mounts[0], keys = ctxAssignments(mount.node);
  // 2026-10-01: the mount hands MiniGame_Initialize its native inputs through
  // the create ctx (backImgIdx, Map_getDPY, Map_getShowY, _isTouchPhone) and
  // the painter env is the ctx+0x30 room image (rop3MiniRoomEnv()).
  assert.deepEqual(keys, ['backImgIdx', 'dpy', 'showY', 'touch'], 'Mount environment changed; review DPY/origin propagation');
  return { sha256: sha(mount.text.slice(...mount.node.range).replace(/\r\n/g, '\n')), environment_keys: keys, scope: 'AST-checked actual mount environment; async asset loading NOT executed' };
}
async function census(root, load) {
  const [{ loadRoP3Scenario }, { decodeRoP3FunctionChunk }] = await Promise.all([load('src/packs/rop3/domain/scenario.js'), load('src/packs/rop3/domain/opcode.js')]);
  const data = loadRoP3Scenario(JSON.parse(readFileSync(resolve(root, 'public/assets3/maps.json'))));
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets3/manifest.json'))), sites = []; let chunks = 0;
  for (const [scene, room] of data.byScene) for (const chunk of room.functions.chunks) {
    chunks += 1;
    for (const op of decodeRoP3FunctionChunk(chunk.hex)) {
      if (!(op.opcode === 23 && SLOTS.includes(op.operands[0])) && !(op.opcode === 96 && op.operands[0] === 50 && op.operands[1] === 0 && op.operands[2] === 1)) continue;
      const name = `ms/SCR_M_${String(scene).padStart(2, '0')}`, rec = manifest.records.find((r) => r.name === name); assert.ok(rec);
      const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`, raw = readFileSync(resolve(root, '.analysis/rop3/analysis/records', file));
      assert.equal(sha(raw), rec.sha256); assert.equal(raw.length, rec.size);
      const code = Buffer.from(chunk.hex, 'hex'), at = raw.indexOf(code); assert.ok(at >= 0 && raw.indexOf(code, at + 1) === -1, 'Unique original chunk required');
      sites.push({ scene, room: room.roomId, chunk: chunk.id, offset: op.offset, record_offset: at + op.offset,
        opcode: op.opcode, operands: [...op.operands], file, sha256: rec.sha256 });
    }
  }
  return { chunks, sites, scope: 'Static original-record occurrences, not full-story reachability' };
}
function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
export function dialRoute(code) {
  if (!goodCode(code)) throw new RangeError('Reviewed dial route code');
  let cursor = 0; const keys = [null];
  const move = (target) => {
    if (Math.floor(cursor / 5) !== Math.floor(target / 5)) { keys.push(target >= 5 ? 'ArrowRight' : 'ArrowLeft'); cursor += target >= 5 ? 5 : -5; }
    while (cursor < target) { keys.push('ArrowDown'); cursor += 1; }
    while (cursor > target) { keys.push('ArrowUp'); cursor -= 1; }
  };
  for (const cell of new Set(code.map((v) => (v + 9) % 10))) { move(cell); keys.push('Enter'); }
  move(Math.floor(cursor / 5) * 5 + 4); keys.push('ArrowDown', 'Enter'); return keys;
}

export async function runAnaAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-minigame-fast-audit.mjs', 'rop3-digi-grasp-render-fast-audit.mjs', 'rop3-gauge-clock-fast-audit.mjs',
    'rop2-primitive-fast-audit.mjs', 'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((f) => resolve(HERE, f))];
  const hashes = files.map((f) => sha(readFileSync(f))), c = readAnaContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const art = loadOriginalArt(root, [ANA_ART_PIN]), load = (f) => import(pathToFileURL(resolve(root, f)).href);
  const [rules, nativeMg, painter, artContract, state3, vm3, registry] = await Promise.all(['src/packs/rop3/domain/minigames/index.js', 'src/packs/rop3/domain/minigames/native.js',
    'src/packs/rop3/presentation/render/minigame.js', 'src/packs/rop3/domain/minigames/contract.js', 'src/packs/rop3/domain/state.js', 'src/packs/rop3/application/vm.js', 'src/game/registry.js'].map(load));
  const hostSources = readRop3HostSources(root), hostModules = await loadRop3AuditHostModules(load);
  const host = extractGaugeHost(hostSources), mount = inspectAnaMount(hostSources);
  const live = createRop3MiniHost(host, rules, painter, artContract, hostModules), scriptSites = await census(root, load), checks = [], traces = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (expected, actual, sample = () => ({})) => { row.cases += 1; if (equal(expected, actual)) return; row.mismatches += 1;
      if (row.samples.length < 3) row.samples.push({ ...sample(), expected, actual }); };
  };
  const init = check('ana-initialization', 'Four slots, zeroed cells/cursor/count, disarmed intro, supplied/static code');
  const axes = check('ana-coordinate-tables', '2 mark X +3 cursor X +6 true Y table entries; padding before Y is not part of table');
  for (const [name, native, web] of [['x', c.x, artContract.GEO.analogX], ['selX', c.selX, artContract.GEO.analogSelX], ['y', c.y, artContract.GEO.analogY]]) {
    for (let i = 0; i < native.length; i += 1) axes(native[i], web[i], () => ({ table: name, index: i }));
  }
  const rngCheck = check('ana-random-uniqueness', '5400 controlled raw prefixes (2x9x3x10x10), dynamic inclusive ranges and bounded rerolls; no distribution claim');
  let exactRngDifferences = 0;
  for (let a = 0; a < 2; a += 1) for (let b = 0; b < 9; b += 1) for (let d = 0; d < 3; d += 1) for (let e = 0; e < 10; e += 1) for (let f = 0; f < 10; f += 1) {
    const prefix = [a, b, d, e, f], nr = rawStream(prefix), wr = rawStream(prefix), expected = nativeAnaAnswer(nr.rng), actual = state3.roP3AnalogKeyFromRng(wr.rng);
    assert.equal(new Set(expected).size, 4); if (!equal(expected, actual) || nr.calls() !== wr.calls()) exactRngDifferences += 1;
    rngCheck(true, new Set(actual).size === 4, () => ({ prefix, native_code: expected, web_code: actual, native_calls: nr.calls(), web_calls: wr.calls() }));
  }
  const masks = Array.from({ length: 1024 }, (_, i) => i).filter((m) => bitCount(m) <= 4), cursorStates = Array.from({ length: 10 }, (_, cursor) => ({ cursor, armed: 0 })).concat([{ cursor: 4, armed: 1 }, { cursor: 9, armed: 1 }]);
  assert.equal(reachableAnaStates([0, 1, 2, 3]).length, masks.length * cursorStates.length, 'Finite legal-state graph must close on the declared domain');
  const keyCheck = check('ana-keys', '4 slots x386 masks(count<=4) x12 reachable cursor/armed states x275 signed keys; actual family reducer; popup aftermath excluded');
  const render = check('ana-content-geometry', 'Same4x386x12 states, selected child0 marks then child1 cursor; logical240x400, DPY45; not raster or chrome');
  const cursorX = check('ana-cursor-x-control', '12 cursor/armed states with equalized origin; isolate use of cursor table from unrelated Y defects');
  for (const slot of SLOTS) {
    const code = slot === 0 ? [0, 1, 2, 3] : c.codes[slot], created = rules.createMiniGame(slot, { answer: code });
    init({ code, ...stateView({ cursor: 0, armed: 0, count: 0, cells: cellsOf(0), popup: 'intro' }) }, { code: created.code, ...stateView(created) }, () => ({ slot }));
    for (const mask of masks) for (const cur of cursorStates) {
      const base = { ...created, code, ...cur, count: bitCount(mask), cells: cellsOf(mask), popup: 'play' };
      const expectedByClass = new Map([0, -1, -2, -3, -4, -5].map((k) => [k, nativeAnaKey(base, k)]));
      for (const key of KEYS) {
        const actual = { ...base, cells: [...base.cells] }; nativeMg.nativeArms.keyProcAna(actual, key);
        const expected = expectedByClass.get(keyClass(key));
        keyCheck(stateNumber(expected), stateNumber(actual), () => ({ slot, mask, ...cur, key, native_state: stateView(expected), web_state: stateView(actual) }));
      }
      render(nativeAnaContent(base, c, art.images), webAnaContent(painter, base, art), () => ({ slot, mask, ...cur }));
      if (slot === 0 && mask === 0) cursorX(nativeAnaContent(base, c, art.images).cursor.x,
        webAnaContent(painter, base, art, { origin: { ox: 120, oy: 45 } }).cursor.x, () => cur);
    }
  }
  const verdict = check('ana-verdict', 'All5040 ordered unique four-digit codes x386 legal selection masks; includes codes outside the date generator subset');
  const boards = masks.map(cellsOf);
  for (let a = 0; a < 10; a += 1) for (let b = 0; b < 10; b += 1) for (let d = 0; d < 10; d += 1) for (let e = 0; e < 10; e += 1) {
    const code = [a, b, d, e]; if (new Set(code).size !== 4) continue;
    for (let i = 0; i < masks.length; i += 1) verdict(nativeAnaVerdict(code, boards[i]), nativeMg.nativeArms.checkSucFail({ slot: 0, code, cells: boards[i] }) === 1, () => ({ code, mask: masks[i] }));
  }
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] }, objects: { top: [], bottom: [], default: [] }, sprites: [], imageResources: [] };
  const nr = rawStream([0, 0, 0, 3]), wr = rawStream([0, 0, 0, 3]), nativeCode = nativeAnaAnswer(nr.rng);
  const session = new vm3.RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 280 }]]), gamePack: registry.ROP3_PACK, rng: wr.rng });
  session.enterMap(0); session.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 96, operands: [50, 0, 1], offset: 0 });
  const webCode = [...session.game.analogKey0], vmCheck = check('actual-vm-ana-generation', 'Real execute op96[50,0,1] on empty map with controlled RNG; no full story route');
  vmCheck(true, new Set(webCode).size === 4, () => ({ native_code: nativeCode, web_code: webCode }));
  const hostState = check('actual-host-ana-state', 'Four fresh minigame routes, three static codes and VM-generated slot0 answer; one key per50ms callback, stop at result popup');
  const hostDraw = check('actual-host-ana-render', 'Same routes, observed host drawImage calls agree with selected painter projection; dimensions-only supplied art');
  const keyMap = { ArrowUp: -1, ArrowDown: -2, ArrowLeft: -3, ArrowRight: -4, Enter: -5 };
  for (const slot of SLOTS) {
    const expectedCode = slot === 0 ? nativeCode : c.codes[slot], actualCode = slot === 0 ? webCode : c.codes[slot];
    let s = { slot, code: expectedCode, cursor: 0, armed: 0, count: 0, cells: cellsOf(0), popup: 'play' };
    live.start(slot, { ctx: { answer: actualCode }, images: art.images }); const frames = [];
    for (const [i, key] of dialRoute(actualCode).entries()) {
      if (key) { s = nativeAnaKey(s, keyMap[key]); live.key(key); }
      await live.pump(150 + i * 50); const expected = nativeAnaContent(s, c, art.images), actual = webAnaContent(painter, live.state(), art);
      assert.deepEqual(live.images().filter((im) => im.src === ART).map(({ child, args }) => ({ child, args })),
        [...actual.marks, actual.cursor].map(({ child, x, y }) => ({ child, args: [x, y] })));
      hostState(stateView(s), stateView(live.state()), () => ({ slot, frame: i + 1, key }));
      hostDraw(expected, actual, () => ({ slot, frame: i + 1, key }));
      frames.push({ frame: i + 1, key, native_state: stateView(s), web_state: stateView(live.state()), expected, actual });
    }
    traces.push({ slot, native_code: expectedCode, web_code: actualCode, frames });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = equal(hashes, files.map((f) => sha(readFileSync(f))));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'ana-rules-rng-and-render', status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, native_sha256: c.native.sha256, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), host_sha256: host.hashes, mount_environment: mount, original_art: art.evidence, script_sites: scriptSites,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks, host_traces: traces,
    diagnostics: { exact_rng_code_or_call_differences: exactRngDifferences, native_cursor_flags: { left_or_submit: 16, right: 8 },
      flag_scope: 'Native argument8/16 vs untransformed drawImage noted, but orientation/raster result NOT counted as another defect', excluded_selection_masks_over_four: 638 },
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Original CPU/device/browser and full-frame pixels, original-vs-PNG colors/alpha, original cursor transform8/16 raster output',
      'RNG distributions, unbounded rejection streams, every VM generation/restore route, invalid persisted answers and full story reachability',
      'Keyup/touch/pending-key races, popup/GUI/background/font/audio, async asset fetch and full VM return',
      'Only logical240x400 native DPY45; the mount is AST-inspected, not its asynchronous asset-load workflow',
      'No game implementation changed; matched finite rules do not prove whole-family or whole-game parity',
    ] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-ana-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++], value = resolve(args[i]); if (option === '--root') root = value; else output = value;
  }
  const r = await runAnaAudit(root), json = `${JSON.stringify(r, null, 2)}\n`; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
