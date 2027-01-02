#!/usr/bin/env node

// Reviewed native family rules/render order + actual web keydown/pump/painter.
// Semantic draw calls with synthetic transparent art, not original CPU/pixels.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';
import { extractInputHost } from './rop2-input-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (b) => createHash('sha256').update(b).digest('hex');
const SPRITE = 's/SPR_MINI_00_0', ATLAS = 'i/IMG_MINI_00_0';
const SPRITE_SHA = 'f4a11f1cc761f4ee6c54a2c4a83d1a19617c5a49d46e4e44a2c917b48c84c632';
const KEY_DOMAIN = [...Array.from({ length: 272 }, (_, i) => i - 16), -2147483648, 2147483647];
const copy = (s) => ({ ...s, ...(s.digits ? { digits: [...s.digits] } : {}), ...(s.tiles ? { tiles: [...s.tiles] } : {}) });

export function readAnaWire(bytes) {
  assert.equal(sha(bytes), SPRITE_SHA, 'Unreviewed Ana sprite');
  assert.deepEqual([...bytes.subarray(0, 3)], [1, 0, 2]);
  const counts = [];
  let pos = 3;
  for (let a = 0; a < 2; a += 1) {
    assert.equal(bytes[pos++], 1);
    const count = bytes[pos++]; counts.push(count);
    for (let f = 0; f < count; f += 1) {
      const parts = bytes[pos++];
      for (let p = 0; p < parts; p += 1) {
        assert.ok(bytes[pos] < 0x7f, 'Reviewed narrow Ana part'); pos += 4;
      }
    }
  }
  assert.equal(pos, bytes.length, 'Ana exact EOF');
  return { sha256: SPRITE_SHA, counts };
}

function validate(s) {
  if (![0, 1, 2, 3, 5, 7].includes(s.slot) || !['play', 'success', 'failure'].includes(s.popup)) throw new RangeError('Unreviewed family or popup');
  if (s.slot < 2 && (!Number.isInteger(s.cursor) || s.cursor < 0 || s.cursor > 3 || ![-1, 0, 1, 2].includes(s.mode)
      || !Number.isInteger(s.frame) || s.frame < -1 || s.frame > 5 || s.digits.length !== 4
      || s.digits.some((d) => !Number.isInteger(d) || d < 0 || d > 9))) throw new RangeError('Unreviewed Ana state');
  if ((s.slot === 2 || s.slot === 3) && (!Number.isInteger(s.count) || s.count < 0 || s.count > 3 || s.digits.length !== 3
      || s.digits.some((d, i) => i < s.count ? !Number.isInteger(d) || d < 1 || d > 9 : d !== -1)
      || ![-1, 1, 2, 3, 4, 5, 6, 7, 8, 9].includes(s.last) || ![0, 1].includes(s.okFlag) || ![0, 1].includes(s.clrFlag))) throw new RangeError('Unreviewed Digi state');
  if (s.slot === 7 && (!Number.isInteger(s.cursor) || s.cursor < 0 || s.cursor > 15 || !Number.isInteger(s.held) || s.held < -1 || s.held > 15
      || ![0, 1, 2].includes(s.swapCmd) || (s.swapCmd === 2 && s.held < 0) || s.tiles.length !== 16
      || new Set(s.tiles).size !== 16 || s.tiles.some((v) => !Number.isInteger(v) || v < 0 || v > 15))) throw new RangeError('Unreviewed Puzzle permutation/state');
}

export function nativeFamilyKey(state, key) {
  validate(state);
  if (!Number.isInteger(key) || key < -2147483648 || key > 2147483647) throw new RangeError('Key must be int32');
  if (state.popup !== 'play') throw new RangeError('Family key oracle is PLAY-only; shared popup gate is separate');
  const s = copy(state);
  if (s.done || key === -9999) return s;
  if (s.slot === 5) { s.done = true; s.success = true; return s; } // 68270
  if (s.slot === 2 || s.slot === 3) {
    if (key >= 49 && key <= 57) {
      if (s.count <= 2) { s.last = key - 48; s.digits[s.count++] = s.last; }
    } else if (key === -5) s.okFlag = 1; // renderer decides, 6848c
    else if (key === -16) { s.clrFlag = 1; if (s.count > 0) s.digits[--s.count] = -1; }
  } else if (s.slot < 2) {
    if (key === -1 || key === 50) { if (s.cursor > 0) s.cursor -= 1; }
    else if (key === -2 || key === 56) { if (s.cursor <= 2) s.cursor += 1; }
    else if (key === -3 || key === 52) { s.digits[s.cursor] = (s.digits[s.cursor] + 9) % 10; s.mode = 0; s.frame = 0; }
    else if (key === -4 || key === 54) { s.digits[s.cursor] = (s.digits[s.cursor] + 1) % 10; s.mode = 1; s.frame = 0; }
    else if (key === -5 || key === 53) s.mode = 2;
  } else {
    if (key === -1 || key === 50) { if (s.cursor > 3) s.cursor -= 4; }
    else if (key === -2 || key === 56) { if (s.cursor <= 11) s.cursor += 4; }
    else if (key === -3 || key === 52) { if (s.cursor % 4 > 0) s.cursor -= 1; }
    else if (key === -4 || key === 54) { if (s.cursor % 4 <= 2) s.cursor += 1; }
    else if (key === -5 || key === 53) { if (s.held === -1) s.held = s.cursor; else s.swapCmd = 2; }
    else if (key === -16) { s.done = true; s.success = false; }
  }
  return s;
}

export function nativeClockDraw(answer) {
  if (!Array.isArray(answer) || answer.length !== 4 || answer.some((v) => !Number.isInteger(v) || v < -128 || v > 255)) throw new RangeError('Four reviewed raw/signed bytes required');
  const s8 = (n) => (n << 24) >> 24;
  // First sum is itself sign-extended AFTER addition @64ed0/64edc.
  const value = s8((s8(answer[0]) === 1 ? 10 : 0) + (answer[1] & 255));
  const result = [['clock', 0, -42, -66 + 11 * (value - 1)]];
  if ((answer[2] & 255) !== 0) result.push(['clock', 1, 4, -66 + 22 * (s8(answer[2]) - 1)]);
  if ((answer[3] & 255) !== 0) result.push(['clock', 2, 23, -66 + 11 * (s8(answer[3]) - 1)]);
  return result;
}

export function nativeFamilyFrame(state, counts = [4, 4]) {
  validate(state);
  const s = copy(state), draws = [];
  if (s.done) return { state: s, draws };
  if (s.slot === 5) return { state: s, draws: nativeClockDraw(s.answer) };
  if (s.slot < 2) {
    const spinning = s.mode === 0 || s.mode === 1;
    // 677d8..67908 skips the selected digit while spin is active. Sprite and
    // marks are emitted AFTER the entire digit loop, not inside its row.
    for (let i = 0; i < 4; i += 1) if (!spinning || i !== s.cursor) draws.push(['digit', i, s.digits[i]]);
    if (spinning) {
      const max = counts[s.mode] - 1; // SP_getMaxFrame @719b4 returns count-1
      if (s.frame < max) { // BLT @6793c, not <=
        const cell = s.frame < 0 ? 0 : s.frame;
        draws.push(['spin', s.cursor, s.mode, cell]); s.frame = cell + 1; // strb r0 @679c8, then +1 @6794c
      } else { s.mode = -1; s.frame += 1; } // mvn/strb @67944..67950
      // Both spin arms leave through 6794c..67954 `b 67894`: the cursor-row
      // marks follow the sprite on EVERY spin frame, not only the settle one.
      draws.push(['mark', s.cursor, 0], ['mark', s.cursor, 2]);
    } else if (s.mode === 2) {
      s.mode = -1;
      s.popup = s.digits.every((d, i) => d === s.answer[i]) ? 'success' : 'failure';
    } else draws.push(['mark', s.cursor, 0], ['mark', s.cursor, 2]);
  } else if (s.slot === 2 || s.slot === 3) {
    if (s.slot === 3) for (const digit of s.answer) if (digit !== -1) draws.push(['finger', digit]);
    if (s.last !== -1) { draws.push(['press', s.last]); s.last = -1; }
    for (let i = 0; i < s.count; i += 1) draws.push(['entered', i, s.digits[i]]);
    if (s.okFlag) { draws.push(['press', 100]); s.okFlag = 0; s.popup = s.digits.every((d, i) => d === s.answer[i]) ? 'success' : 'failure'; }
    if (s.clrFlag) { draws.push(['press', 101]); s.clrFlag = 0; }
  } else {
    for (let i = 0; i < 16; i += 1) {
      if (s.swapCmd === 2 && (i === s.held || i === s.cursor)) continue; // 667c8/667d4
      draws.push(['tile', i, s.tiles[i]]);
      // 668a0..668d8: DM_FillRectBlendingRGB(x, y, 0x22, [sp]=0x22, mode 3, 0x717171)
      if (s.swapCmd === 0 && i === s.held) draws.push(['held-band', i, ...NATIVE_PUZZLE_HELD_BAND]);
    }
    if (s.swapCmd > 0) {
      if (s.swapCmd === 2) {
        [s.tiles[s.held], s.tiles[s.cursor]] = [s.tiles[s.cursor], s.tiles[s.held]];
        if (s.tiles.every((v, i) => i === 0 || s.tiles[i - 1] < v)) s.popup = 'success';
      }
      s.swapCmd -= 1; s.held = -1; // 668f8..66904, includes cmd1 recovery frame
    } else for (const rect of NATIVE_PUZZLE_CURSOR) draws.push(['cursor', s.cursor, ...rect]); // tail call @6692c, AFTER all tiles
  }
  return { state: s, draws };
}

/** Puzzle_Render held band @0x668a0..0x668d8: [w, h, blend mode, rgb]. */
export const NATIVE_PUZZLE_HELD_BAND = Object.freeze([0x22, 0x22, 3, 0x717171]);
/** MiniGame_Puzzle_drawCursor @0x65598: the EIGHT DM_FillRectBlendingRGB
 * calls (mode [sp+4] = 4) in call order, each [dx, dy, w, h, mode, rgb]
 * from the cell's top-left (x = ox-0x44+34*(cursor%4), y = oy-0x53+34*
 * (cursor/4) @0x655d0..0x65604). The 4th call stores the OLD 0x848484 at
 * [sp+8] @0x65688 before 0x3d3d3d is loaded @0x6568c. */
export const NATIVE_PUZZLE_CURSOR = Object.freeze([
  [0, 0, 0x22, 1, 4, 0x848484], [0, 1, 1, 0x21, 4, 0x848484], [0x21, 1, 1, 0x21, 4, 0x848484], [1, 0x21, 0x20, 1, 4, 0x848484], // @65644/65660/65680/656a8
  [1, 0, 0x20, 1, 4, 0x3d3d3d], [1, 2, 1, 0x1f, 4, 0x3d3d3d], [0x20, 2, 1, 0x1f, 4, 0x3d3d3d], [2, 0x20, 0x1e, 1, 4, 0x3d3d3d], // @656c4/656e4/65700/6571c
].map((rect) => Object.freeze(rect)));

export function extractFamilyHost(source, extraSources = []) {
  const texts = Array.isArray(source) ? source : [source, ...extraSources];
  const input = extractInputHost(texts), wanted = new Set(['rop2FrameOwnerOnce', 'rop2Pump', 'rop2PaintFrame', 'paintRop2MiniFrame']), found = new Map();
  const visit = (node, text) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      if (found.has(node.id.name)) throw new Error(`Duplicate host function ${node.id.name}`);
      found.set(node.id.name, text.slice(...node.range));
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) { for (const c of child) if (c?.type) visit(c, text); }
      else if (child?.type) visit(child, text);
    }
  };
  for (const text of texts) {
    visit(parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }), text);
  }
  for (const name of wanted) if (!found.has(name)) throw new Error(`Missing host seam ${name}`);
  return { source: `${input.source}\n${[...found.values()].join('\n')}`, hashes: { ...input.hashes, ...Object.fromEntries([...found].map(([name, text]) => [name, sha(text.replace(/\r\n/g, '\n'))])) } };
}

export function contentTokens(draws, state, sprite, parsed) {
  const out = [];
  for (const d of draws) {
    if (state.slot < 2) {
      if (d.src === 'i/IMG_MINI_00' && d.op === 'imageClip') out.push(['digit', (d.y + 24) / 21, d.clipX / 10]);
      if (d.src === 'i/IMG_MINI_00' && d.op === 'image') out.push(['mark', (d.y + 23) / 21, d.child]);
      if (d.src === SPRITE) out.push(['spin', (d.y + 19) / 21, d.action, sprite.drawSpriteCell(parsed, null, { action: d.action, dir: 0, cell: d.cell }).drawnCell]);
    } else if (state.slot === 2 || state.slot === 3) {
      if (d.op === 'finger') out.push(['finger', d.digit]);
      if (d.op === 'pressFlash') out.push(['press', d.digit]);
      if (d.src === 'i/IMG_MINI_02' && d.op === 'imageClip') out.push(['entered', d.x / 13 - 3 + state.count, d.clipX / 12 + 1]);
    } else if (state.slot === 5 && d.src === 'i/IMG_MINI_05') out.push(['clock', d.child, d.x, d.y]);
    else if (state.slot === 7) {
      // Cell = floor of the offset from the board origin (ox-0x44, oy-0x53);
      // a rect's in-cell offset (dx, dy) is always < 34.
      const col = Math.floor((d.x + 68) / 34), row = Math.floor((d.y + 83) / 34), i = col + 4 * row;
      const dx = d.x + 68 - 34 * col, dy = d.y + 83 - 34 * row;
      if (d.src === 'i/IMG_MINI_07') out.push(['tile', dx || dy ? `off-grid ${dx},${dy}` : i, d.child]);
      if (d.op === 'fillBlend' && d.mode === 3) out.push(['held-band', dx || dy ? `off-grid ${dx},${dy}` : i, d.w, d.h, d.mode, d.rgb]);
      if (d.op === 'fillBlend' && d.mode !== 3) out.push(['cursor', i, dx, dy, d.w, d.h, d.mode, d.rgb]);
    }
  }
  return out;
}

export function drawProjection(draws, slot) {
  // Compare within each wheel row / tile cell. Merely moving independent
  // rows past each other is NOT evidence of a visual defect. Full original
  // operation sequences still remain in host_traces for direct inspection.
  if (slot < 2 || slot === 7) return Array.from({ length: slot === 7 ? 16 : 4 }, (_, i) => draws.filter((d) => d[1] === i));
  return draws;
}

function makeArt(manifest, parsed) {
  const images = {}, byId = new Map(manifest.images.map((i) => [i.id, i]));
  for (const name of ['i/IMG_MINI_00', ATLAS, 'i/IMG_MINI_02', 'i/IMG_MINI_05', 'i/IMG_MINI_07']) {
    const row = manifest.records.find((r) => r.name === name); assert.ok(row, name);
    images[name] = row.imageIds.map((id, child) => { const { width, height } = byId.get(id); return { name, child, width, height, px: new Uint8ClampedArray(width * height * 4) }; });
  }
  return { images, sprites: { [SPRITE]: parsed }, spriteImages: { [ATLAS]: images[ATLAS] }, texts: { 't/T_MINI': true } };
}

function makeState(rules, slot) {
  return rules.stepMiniGame(rules.createMiniGame(slot, { answer: slot === 2 || slot === 3 ? [9, 6, 1] : [1, 2, 3, 4], nowMs: 0 }), -5).state;
}

function hostHarness(host, rules, painter, art, latchModule, modules) {
  void host;
  const noop = () => {}, surface = { tick: noop, stepFrame: noop, paint: noop, status: () => ({ mounted: false }) }, calls = [];
  let plan = null;
  const canvas = { width: 240, height: 400, dataset: {} };
  // 565 primitives (DM_FillRectBlendingRGB etc.) read back and put pixels:
  // each putImageData is recorded as the primitive's footprint.
  const ctx = { canvas, globalAlpha: 1, save: noop, restore: noop, beginPath: noop, roundRect: noop, rect: noop, fill: noop,
    translate: noop, scale: noop, moveTo: noop, lineTo: noop, stroke: () => calls.push(['stroke']),
    fillRect: (...args) => calls.push(['fillRect', ...args]), drawImage: (image, ...args) => calls.push(['image', image.name, image.child, ...args]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (image, x, y) => calls.push(['put', x, y, image.width, image.height]) };
  const clock = { v: 100 };
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    state: modules.hostState.createRop2HostState(),
  };
  c.state.session.gameStarted = true;
  c.state.session.sessionObj = { minigameAdvanceClock: noop };
  c.rop2 = {
    session: { snapshot: () => ({ wait: 'minigame' }), minigameAdvanceClock: noop },
    content: null,
    appHidden: false,
    menuLoading: null,
  };
  c.state.menu.active = { isOpen: () => false };
  c.state.qm.active = null;
  c.state.session.host = {
    audio: { handle: noop, noteGesture: noop },
    title: surface, select: surface, acquisition: surface, gameover: surface, credits: surface,
  };
  c.state.session.collectionHub = surface;
  c.rop2Status = noop;
  c.rop2EventTouchFrameHead = noop;
  c.rop2QmClosedTapFrameHead = noop;
  c.rop2VmFn = () => noop;
  c.rop2PublishWaitState = noop;
  c.rop2ConsumeMenuHandoff = noop;
  c.rop2WorldSaveAdvance = noop;
  c.rop2CollectionSaveAdvance = noop;
  c.rop2FinishWorldDispatchJournal = noop;
  c.syncRoP2SurfaceTransitions = noop;
  c.drainRop2Audio = noop;
  c.nowMs = () => clock.v;
  c.renderer = { ctx };
  c.describeRoP2MinigameDraw = (...args) => { plan = painter.describeRoP2MinigameDraw(...args); return plan; };
  c.validateRoP2MinigameArt = painter.validateRoP2MinigameArt;
  c.paintRoP2Minigame = painter.paintRoP2Minigame;
  c.stepMiniGame = rules.stepMiniGame;
  c.applyPointer = rules.applyPointer;
  // ONE shared _iKeyCode/_tPoint latch (the host's rop2KeyLatch): the actual
  // keydown listener only latches (MiniGame_KeyPressed @0x640d4); the next
  // rop2GameSlice frame's KeyProc (@0x67f98) consumes it before the renderer.
  const keyLatch = latchModule.createRoP2KeyLatch();
  c.state.input.keyLatch = keyLatch;
  modules.minigames.createRop2MinigamesHost(c);
  modules.frameLoop.createRop2FrameLoopHost(c);
  modules.inputRouter.createRop2InputRouterHost(c);
  const collect = () => { assert.equal(canvas.dataset.rop2HostError, undefined); assert.equal(canvas.dataset.rop2MiniError, undefined); assert.ok(plan, 'Actual host painted'); return { state: c.state.mini.active.state, plan, calls: [...calls] }; };
  return { state: () => c.state.mini.active.state, latch: keyLatch,
    reset(s) { canvas.dataset = {}; Object.assign(keyLatch, latchModule.createRoP2KeyLatch()); c.state.mini.active = { state: s, art, env: {}, clockMs: 0, sfxSent: false }; plan = null; calls.length = 0; },
    key(key) { c.handleRop2Keydown({ key, target: null, preventDefault: noop, stopPropagation: noop }); },
    async pump(ts) {
      calls.length = 0; plan = null; clock.v = ts;
      c.state.frame.busy = false; c.state.frame.due = ts - 10; c.state.frame.lastSample = ts - 50;
      c.rop2Pump();
      for (let i = 0; i < 8; i += 1) await Promise.resolve();
      return collect();
    },
    paint() { calls.length = 0; plan = null; c.paintRop2MiniFrame(); return collect(); },
  };
}

const core = (s) => ({ popup: s.popup, done: s.done, success: s.success,
  ...(s.digits ? { digits: [...s.digits] } : {}), ...(s.cursor !== undefined ? { cursor: s.cursor } : {}),
  ...(s.count !== undefined ? { count: s.count } : {}), ...(s.tiles ? { tiles: [...s.tiles], held: s.held } : {}) });

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runFamilyAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM modules are cached');
  ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const tools = [fileURLToPath(import.meta.url), resolve(HERE, 'rop2-input-fast-audit.mjs'), resolve(HERE, 'rop2-minigame-fast-audit.mjs'), resolve(HERE, 'source-fingerprint.mjs')];
  const hashes = tools.map((f) => sha(readFileSync(f)));
  const native = readReviewedRop2Native(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32')));
  const initialPuzzle = [...native.read(0x86454, 16)];
  const raw = JSON.parse(readFileSync(resolve(root, 'public/assets2/sprites.json'), 'utf8')).sprites.find((r) => r.name === SPRITE);
  assert.ok(raw, 'Ana wire record'); const wireBytes = Buffer.from(raw.payloadHex, 'hex'), wire = readAnaWire(wireBytes);
  const load = (p) => import(pathToFileURL(resolve(root, p)).href);
  const [rules, painter, sprite, latchModule, hostState, minigamesHost, frameLoopHost, inputRouterHost] = await Promise.all([
    load('src/packs/rop2/application/minigames/index.js'), load('src/packs/rop2/presentation/render/minigame.js'),
    load('src/packs/rop2/presentation/render/sprite.js'), load('src/packs/rop2/presentation/ui/key-latch.js'),
    load('src/packs/rop2/adapters/state.js'), load('src/packs/rop2/adapters/minigames.js'),
    load('src/packs/rop2/adapters/frame-loop.js'), load('src/packs/rop2/adapters/input-router.js'),
  ]);
  const modules = { hostState, minigames: minigamesHost, frameLoop: frameLoopHost, inputRouter: inputRouterHost };
  const parsed = sprite.parseSpriteRecord(wireBytes, SPRITE), host = extractFamilyHost([
    'src/packs/rop2/adapters/state.js',
    'src/packs/rop2/adapters/frame-loop.js',
    'src/packs/rop2/adapters/minigames.js',
    'src/packs/rop2/adapters/input-router.js',
    'src/runtime/shell.js',
  ].map((path) => readFileSync(resolve(root, path), 'utf8')));
  const art = makeArt(JSON.parse(readFileSync(resolve(root, 'public/assets2/manifest.json'), 'utf8')), parsed), live = hostHarness(host, rules, painter, art, latchModule, modules);
  const checks = [], hostTraces = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (input, expected, actual) => { row.cases += 1; if (JSON.stringify(expected) === JSON.stringify(actual)) return; row.mismatches += 1; if (row.samples.length < 8) row.samples.push({ input, expected, actual }); };
  };
  const staticData = check('native-static-data', 'Pinned original static answers/Puzzle board/Ana sprite counts vs actual registry/parser');
  staticData('Ana static', [...native.read(0x8d4c0, 4)], rules.createMiniGame(0).answer);
  staticData('Digi static', [...native.read(0x8d4c8, 3)], rules.createMiniGame(2).answer);
  staticData('Puzzle board', initialPuzzle, rules.createMiniGame(7).tiles);
  staticData('Ana cells', wire.counts, parsed.actions.map((a) => a.dirs[0].cellCount));
  const anaKeys = check('ana-control-core', 'Slots0/1 x4 cursors x10 active digits x3 modes x274 keys; other digits fixed, post-frame digit/cursor/verdict only; animation separately checked');
  for (const slot of [0, 1]) for (let cursor = 0; cursor < 4; cursor += 1) for (let value = 0; value < 10; value += 1) for (const mode of [-1, 0, 1]) {
    const s = makeState(rules, slot); s.cursor = cursor; s.mode = mode; s.digits = [0, 1, 2, 3]; s.digits[cursor] = value;
    for (const key of KEY_DOMAIN) anaKeys({ slot, cursor, value, mode, key }, core(nativeFamilyFrame(nativeFamilyKey(s, key), wire.counts).state), core(rules.stepMiniGame(rules.stepMiniGame(s, key).state, { nowMs: 50, frames: 1 }).state));
  }
  const anaVerdict = check('ana-all-digit-verdicts', 'All 10000 four-digit vectors x2 slots xOK/-5 and printable5; one pinned valid answer per slot; popup after the KeyProc (still PLAY: OK only stores mode 2 @685c8) AND after the next Ana_Render (verdict @67958..67978)');
  for (const slot of [0, 1]) {
    const s = makeState(rules, slot);
    for (let number = 0; number < 10000; number += 1) {
      s.digits = String(number).padStart(4, '0').split('').map(Number);
      for (const key of [-5, 53]) {
        const nativeKeyed = nativeFamilyKey(s, key), portKeyed = rules.stepMiniGame(s, key).state;
        anaVerdict({ slot, number, key }, [nativeKeyed.popup, nativeFamilyFrame(nativeKeyed, wire.counts).state.popup],
          [portKeyed.popup, rules.stepMiniGame(portKeyed, { nowMs: 50, frames: 1 }).state.popup]);
      }
    }
  }
  const digiKeys = check('digi-all-entered-prefixes', 'All 820 valid digit prefixes incl repeats x2 slots x274 keys; post-frame count/digits/verdict only, flags/draw timing separate');
  for (const slot of [2, 3]) {
    const base = makeState(rules, slot);
    for (let count = 0; count <= 3; count += 1) for (let value = 0; value < 9 ** count; value += 1) {
      let rest = value; const digits = [-1, -1, -1];
      for (let i = 0; i < count; i += 1) { digits[i] = rest % 9 + 1; rest = Math.floor(rest / 9); }
      const s = { ...base, count, digits };
      for (const key of KEY_DOMAIN) digiKeys({ slot, count, digits, key }, core(nativeFamilyFrame(nativeFamilyKey(s, key)).state), core(rules.stepMiniGame(rules.stepMiniGame(s, key).state, { nowMs: 50, frames: 1 }).state));
    }
  }
  const puzzleKeys = check('puzzle-cursor-and-pickup-core', '16 cursors x17 held states x274 keys on original board/cmd0; post-frame core excludes independently audited cmd recovery phase');
  const puzzleBase = makeState(rules, 7);
  for (let cursor = 0; cursor < 16; cursor += 1) for (let held = -1; held < 16; held += 1) for (const key of KEY_DOMAIN) {
    const s = { ...puzzleBase, cursor, held };
    puzzleKeys({ cursor, held, key }, core(nativeFamilyFrame(nativeFamilyKey(s, key)).state), core(rules.stepMiniGame(rules.stepMiniGame(s, key).state, { nowMs: 50, frames: 1 }).state));
  }
  const swap = check('puzzle-one-swap-neighbour-verdicts', 'Identity, all120 one-transposition neighbours, original board x256 selected/held pairs; seeded pending cmd2, post-frame board/verdict only');
  const identity = Array.from({ length: 16 }, (_, i) => i), boards = [identity, initialPuzzle];
  for (let a = 0; a < 16; a += 1) for (let b = a + 1; b < 16; b += 1) { const board = [...identity]; [board[a], board[b]] = [board[b], board[a]]; boards.push(board); }
  for (let board = 0; board < boards.length; board += 1) for (let cursor = 0; cursor < 16; cursor += 1) for (let held = 0; held < 16; held += 1) {
    const s = { ...puzzleBase, cursor, held, swapCmd: 2, tiles: boards[board] };
    swap({ board, cursor, held }, core(nativeFamilyFrame(s).state), core(rules.stepMiniGame(s, { nowMs: 50, frames: 1 }).state));
  }
  const clockKeys = check('clock-play-keys', '274 external integer keys in PLAY; internal NOKEY excluded, popup gate audited separately');
  for (const key of KEY_DOMAIN) { const s = makeState(rules, 5); clockKeys({ key }, core(nativeFamilyKey(s, key)), core(rules.stepMiniGame(s, key).state)); }
  const clockDraw = check('clock-valid-answer-geometry', '720 generated-answer-domain vectors plus unset[-1,-1,-1,-1]; ordered child and x/y only, not all possible corrupt save bytes');
  const clockAnswers = [[-1, -1, -1, -1]];
  for (let a = 0; a <= 1; a += 1) for (let b = a ? 0 : 1; b <= (a ? 2 : 9); b += 1) for (let c = 0; c <= 5; c += 1) for (let d = 0; d <= 9; d += 1) clockAnswers.push([a, b, c, d]);
  for (const answer of clockAnswers) { const s = { ...makeState(rules, 5), answer }; clockDraw({ answer }, nativeClockDraw(answer), contentTokens(painter.describeRoP2MinigameDraw(s).draws, s, sprite, parsed)); }
  const anaDrawing = check('ana-seeded-spin-and-settle-draws', '2slots x4cursors x2directions x5counters0..4; original vs actual painter on identical entry state; per-row content/order, not independent cross-row reorder');
  for (const slot of [0, 1]) for (let cursor = 0; cursor < 4; cursor += 1) for (const mode of [0, 1]) for (let frame = 0; frame <= 4; frame += 1) {
    const s = { ...makeState(rules, slot), cursor, mode, frame };
    live.reset(s); const port = live.paint();
    anaDrawing({ slot, cursor, mode, frame }, drawProjection(nativeFamilyFrame(s, wire.counts).draws, slot), drawProjection(contentTokens(port.plan.draws, port.state, sprite, parsed), slot));
  }
  const puzzleDrawing = check('puzzle-seeded-cursor-order', '16 cursors x17 held values at cmd0; original cursor after tiles vs actual host painter plan and actual Canvas call order');
  for (let cursor = 0; cursor < 16; cursor += 1) for (let held = -1; held < 16; held += 1) {
    const s = { ...puzzleBase, cursor, held }; live.reset(s); const port = live.paint();
    puzzleDrawing({ cursor, held }, drawProjection(nativeFamilyFrame(s).draws, 7), drawProjection(contentTokens(port.plan.draws, port.state, sprite, parsed), 7));
    if (cursor === 0 && held === -1) hostTraces.push({ name: 'puzzle-initial-painter', native: nativeFamilyFrame(s).draws, actual_canvas: port.calls.filter((c) => (c[0] === 'put' && c[1] >= 120 - 0x44 && c[2] >= 200 - 0x53 && c[1] < 120 - 0x44 + 136 && c[2] < 200 - 0x53 + 136) || c[1] === 'i/IMG_MINI_07') });
  }
  const pumpDraw = check('actual-pump-transient-draws', 'Actual keydown -> actual rAF pump at controlled50ms intervals -> real planner/painter; one key per native processing frame, not browser/native cadence certification');
  const recovery = check('actual-puzzle-next-frame-pickup', 'Original shuffled board, pick/right/swap/pick one per frame; extra pickup differs even without key bursts');
  const scenarios = [
    { name: 'ana-spin', slot: 1, inputs: ['ArrowRight', null, null, null, null] },
    { name: 'digi-digit', slot: 2, inputs: ['9', null, null] },
    { name: 'digi-clear', slot: 2, inputs: ['9', 'Backspace', null] },
    { name: 'digi-wrong-submit', slot: 2, inputs: ['Enter', null, null] },
    { name: 'puzzle-swap-next-pick', slot: 7, inputs: ['Enter', 'ArrowRight', 'Enter', 'Enter', null] },
  ];
  const mapped = { ArrowRight: -4, Backspace: -16, Enter: -5, 9: 57 };
  for (const scenario of scenarios) {
    let original = makeState(rules, scenario.slot); live.reset(makeState(rules, scenario.slot));
    const trace = [];
    for (let i = 0; i < scenario.inputs.length; i += 1) {
      const key = scenario.inputs[i];
      if (key !== null) { original = nativeFamilyKey(original, mapped[key]); live.key(key); }
      const result = nativeFamilyFrame(original, wire.counts); original = result.state;
      const port = await live.pump(150 + 50 * i), actualDraws = contentTokens(port.plan.draws, port.state, sprite, parsed);
      pumpDraw({ scenario: scenario.name, step: i, key }, drawProjection(result.draws, scenario.slot), drawProjection(actualDraws, scenario.slot));
      trace.push({ step: i, key, native_core: core(original), port_core: core(port.state), native_phase: original.swapCmd ?? null, port_phase: port.state.swapCmd ?? null,
        native_draws: result.draws, port_draws: actualDraws, canvas_calls_sha256: sha(JSON.stringify(port.calls)) });
      if (scenario.slot === 7) recovery({ step: i, key }, { held: original.held, swapCmd: original.swapCmd }, { held: port.state.held, swapCmd: port.state.swapCmd });
    }
    hostTraces.push({ name: scenario.name, trace });
  }
  const after = measureSource ? fingerprint(root) : null, toolsUnchanged = JSON.stringify(hashes) === JSON.stringify(tools.map((f) => sha(readFileSync(f))));
  const certified = Boolean(before && after && before.fingerprint === after.fingerprint && toolsUnchanged);
  return { schema_version: 1, pack: 2, audit_kind: 'native-derived-family-core-and-actual-pump-draws',
    status: !certified ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, native_sha256: native.sha256, ana_sprite_sha256: wire.sha256, tools_unchanged: toolsUnchanged,
    tool_sha256: Object.fromEntries(tools.map((f, i) => [f, hashes[i]])), extracted_host_lf_sha256: host.hashes,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks, host_traces: hostTraces,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Original CPU/device/browser, wall-clock/event/refresh cadence; pump timestamps controlled and unrelated services stubbed',
      'Core-rule projection excludes animation tokens and pending swap phase; separate draw and recovery domains expose differences instead of certifying all state',
      'All16! Puzzle permutations, every persisted answer, corrupt saves, arbitrary native bytes, complete game-route reachability and post-result host teardown',
      'Transparent dimension-only art executes real painter, not original pixels, blending/alpha fidelity, exact cursor rectangle geometry, font or audio',
      'Clock valid generated-answer domain and unset store only; Ana slot0 has no known launch site; seeded states are not whole-route proof',
      'Native prefix/state oracles are manually reviewed from pinned ARM, not independently executing that CPU',
    ] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-family-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++]; if (option === '--root') root = resolve(args[i]); else output = resolve(args[i]);
  }
  const result = await runFamilyAudit(root), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => { console.error(error.stack); process.exitCode = 2; });
