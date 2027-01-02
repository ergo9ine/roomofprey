#!/usr/bin/env node

// Directly reviewed Timing glyph/input domains. Not native CPU/pixel execution.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SPRITE = 's/SPR_MINI_04_0', ATLAS = 'i/IMG_MINI_04_0';
const SPRITE_SHA = 'd32fe94b679b9c9877bd6958b23b8ec5314aff7dda81fa77919eda0f96df2f37';
const ROOTS = new Set();
const sha = (data) => createHash('sha256').update(data).digest('hex');
const signedByte = (value) => (value << 24) >> 24;

/** Narrow independent wire walk: SP_loadSprite @0x72440, only this pinned
 * non-collision, single-direction record. Counts are not port constants.
 * The payload matches original analysis/records/0757-a00e5fba.bin byte-for-byte. */
export function readReviewedTimingSprite(bytes) {
  assert.equal(sha(bytes), SPRITE_SHA, 'Unreviewed Timing sprite payload');
  assert.deepEqual([...bytes.subarray(0, 3)], [1, 0, 28]);
  let pos = 3;
  const actions = [];
  for (let action = 0; action < 28; action += 1) {
    assert.equal(bytes[pos++], 1, 'one reviewed direction');
    const count = bytes[pos++], cells = [];
    for (let frame = 0; frame < count; frame += 1) {
      const parts = bytes[pos++], children = [], start = pos;
      assert.ok(parts > 0 && parts < 128);
      for (let part = 0; part < parts; part += 1) {
        const tag = bytes[pos];
        if (tag !== 0x7f) children.push(bytes[pos + 1]);
        pos += tag !== 0x7f && (tag & 0x80) ? 9 : 4; // 0x7278c/0x72790
        assert.ok(pos <= bytes.length, 'complete part');
      }
      cells.push({ children, part_sha256: sha(bytes.subarray(start, pos)) });
    }
    actions.push({ count, cells });
  }
  assert.equal(pos, bytes.length, 'exact EOF');
  return { sha256: SPRITE_SHA, actions };
}

/** The Timing state block (calloc 0x64, MiniGame_LoadRes @0x68960) at the
 * offsets Timing_pressKey @0x6430c addresses: seqLen ldrsb +0x45 @0x64394,
 * penalty ldrb +0x46 @0x64368, command ldrb +0x47 @0x64350, frames strb
 * +0x48+4 @0x643c0, flags strb +0x51 @0x6435c, HP ldrb/strb +0x56
 * @0x64364/0x64378, pos ldrsb +0x57 @0x64348, round-done strb +0x58 @0x643d4
 * (Timing_Render @0x66118 reads the same +0x45/+0x47/+0x4c/+0x51). */
export const NATIVE_TIMING_BYTES = Object.freeze({ seqLen: 0x45, penalty: 0x46, cmd: 0x47, frame: 0x4c, flag: 0x51, hp: 0x56, pos: 0x57, roundDone: 0x58 });

/** Seed a port Timing state through the native byte block. The port keeps
 * that block as `mem` (its named fields are read-only snapshots re-derived
 * from it), so a seeded snapshot field alone changes nothing the port
 * executes. Writes the bytes, mirrors the snapshot so both views agree, and
 * drops the last frame's ops so the next plan runs on the seeded bytes. */
export function seedTimingState(state, { hp, pos, flags, command, frames } = {}) {
  if (!Array.isArray(state?.mem) || state.mem.length !== 0x64) throw new Error('Unreviewed port Timing state: expected the native calloc(0x64) block as mem');
  const B = NATIVE_TIMING_BYTES, mem = state.mem.slice(), s8 = (o) => (mem[o] << 24) >> 24, n = s8(B.seqLen);
  if (n !== state.seqLen) throw new Error('Port Timing snapshot disagrees with byte +0x45');
  const put = (o, v) => { if (!Number.isInteger(v)) throw new RangeError('Timing seed bytes must be integers'); mem[o] = v & 0xff; };
  if (hp !== undefined) put(B.hp, hp);
  if (pos !== undefined) put(B.pos, pos);
  for (const [values, at] of [[flags, B.flag], [command, B.cmd], [frames, B.frame]]) {
    if (values === undefined) continue;
    if (!Array.isArray(values) || values.length !== n) throw new RangeError('Timing seed arrays cover exactly seqLen glyphs');
    values.forEach((v, i) => put(at + i, v));
  }
  const row = (at, read) => Array.from({ length: n }, (_, i) => read(at + i));
  return { ...state, mem, frameOps: null, hp: s8(B.hp), pos: s8(B.pos), roundDone: mem[B.roundDone] !== 0,
    command: row(B.cmd, (o) => mem[o]), flags: row(B.flag, (o) => mem[o]), frames: row(B.frame, s8) };
}

export function nativeTimingKey(state, key) {
  if (!Number.isInteger(key) || key < -2147483648 || key > 2147483647) throw new RangeError('Reviewed key must be int32');
  const s = { ...state, command: [...state.command], flags: [...state.flags], frames: [...state.frames] };
  if (key === -9999 || key === -16) return s; // KeyProc sentinel / Timing CLR
  if (s.pos < 0 || s.pos >= s.seqLen) throw new RangeError('Only valid glyph positions are reviewed; no native out-of-bounds model');
  const value = key === 42 ? 10 : key === 35 ? 11 : key >= 48 && key <= 57 ? key - 48 : 100;
  if (value === s.command[s.pos]) s.flags[s.pos] = 2;
  else { s.flags[s.pos] = 3; s.hp = Math.max(0, s.hp - s.penalty); }
  s.frames[s.pos] = 0; // 0x643c0 resets OLD glyph, not a shared counter
  s.pos += 1;
  if (s.pos >= s.seqLen) s.roundDone = true;
  else { s.frames[s.pos] = 0; s.flags[s.pos] = 1; } // 0x643cc/0x643d8
  return s;
}

/** One glyph of Timing_Render; frame returned by SP_drawSprite is written
 * back only for current/animating glyphs. Base draw is NOT an else-overlay. */
export function nativeTimingGlyph({ value, flag, frame, hp = 10, playing = true }, wire) {
  if (!Number.isInteger(value) || value < 0 || value > 11 || !Number.isInteger(flag) || flag < 0 || flag > 5
      || !Number.isInteger(frame) || frame < 0 || frame > 255 || !Number.isInteger(hp) || hp < 0 || hp > 10
      || typeof playing !== 'boolean') throw new RangeError('Unreviewed glyph state');
  const draws = [];
  const draw = (action) => {
    const counter = signedByte(frame), max = wire.actions[action].count - 1;
    const cell = counter < 0 || counter > max ? 0 : counter; // SP_drawSprite 0x7202c..58
    draws.push({ action, cell });
    return cell;
  };
  if (flag === 1) frame = draw(2 * value + 1); // 0x66344/0x66348
  else draw(2 * value); // 0x6629c: underlying glyph also for flags2..5
  let failure = false;
  if (flag === 2 || flag === 3) {
    const action = flag === 2 ? 24 : 26;
    if (signedByte(frame) > wire.actions[action].count - 1) {
      flag += 2; // 0x66610..24; checked before this frame's increment
      failure = hp === 0; // ANY settling glyph, not only wrong glyph
    } else frame = draw(action); // 0x66670/0x66678
  }
  if (flag === 4 || flag === 5) draw(flag === 4 ? 25 : 27); // 0x6656c..a4
  if (playing && !failure) frame = (frame + 1) & 255; // 0x662d4..e0
  return { flag, frame, failure, draws };
}

function nativeRow(state, wire) {
  const s = { ...state, flags: [...state.flags], frames: [...state.frames] }, draws = [];
  for (let i = 0; i < s.seqLen; i += 1) {
    const result = nativeTimingGlyph({ value: s.command[i], flag: s.flags[i], frame: s.frames[i], hp: s.hp, playing: s.popup === 'play' }, wire);
    s.flags[i] = result.flag; s.frames[i] = result.frame;
    if (result.failure) s.popup = 'failure';
    if (i === s.seqLen - 1 && [4, 5].includes(result.flag) && s.roundDone && s.hp !== 0) {
      throw new Error('Round rollover is deliberately outside this row oracle');
    }
    draws.push(result.draws);
  }
  return { state: s, draws };
}

export function extractTimingHost(source, extraSources = []) {
  const texts = Array.isArray(source) ? source : [source, ...extraSources];
  const wanted = new Set(['rop2MiniStep', 'runRop2GameSlice', 'paintRop2MiniFrame']), found = new Map();
  for (const text of texts) {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
        if (found.has(node.id.name)) throw new Error(`Duplicate host function ${node.id.name}`);
        found.set(node.id.name, text.slice(...node.range));
      }
      for (const child of Object.values(node)) {
        if (Array.isArray(child)) { for (const item of child) if (item?.type) visit(item); }
        else if (child?.type) visit(child);
      }
    };
    visit(parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  }
  for (const name of wanted) if (!found.has(name)) throw new Error(`Missing host seam ${name}`);
  return { source: [...found.values()].join('\n'), hashes: Object.fromEntries([...found].map(([name, code]) => [name, sha(code.replace(/\r\n/g, '\n'))])) };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

/** The actual painter is executed with transparent dimension-only surfaces.
 * Narrow blit identities are recorded; wide pixel/blend fidelity is NOT tested. */
function makeArt(manifest, parsed) {
  const imageById = new Map(manifest.images.map((image) => [image.id, image]));
  const images = {};
  for (const name of ['i/IMG_MINI_04', ATLAS, 'i/IMG_MINI_04_T', 'i/IMG_STIMER']) {
    const record = manifest.records.find((row) => row.name === name);
    assert.ok(record, `Missing record ${name}`);
    images[name] = record.imageIds.map((id, child) => {
      const { width, height } = imageById.get(id);
      return { name, child, width, height, px: new Uint8ClampedArray(width * height * 4) };
    });
  }
  return { images, sprites: { [SPRITE]: parsed }, spriteImages: { [ATLAS]: images[ATLAS] }, texts: { 't/T_MINI': true } };
}

function recordingContext() {
  const calls = [], noop = () => {};
  return { calls, canvas: { width: 240, height: 400 }, globalAlpha: 1,
    save: noop, restore: noop, fillRect: noop, beginPath: noop, roundRect: noop, rect: noop, fill: noop,
    translate: noop, scale: noop,
    drawImage: (image, ...args) => calls.push({ src: image.name, child: image.child, args }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop,
  };
}

function hostHarness(host, rules, painter, art, slot, value, latch, modules) {
  void host;
  const noop = () => {}, surface = { tick: noop, stepFrame: noop, status: () => ({ mounted: false }) }, ctx = recordingContext();
  const canvas = { width: 240, height: 400, dataset: {} };
  let plan;
  let clock = 0;
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    state: modules.hostState.createRop2HostState(),
  };
  c.state.session.gameStarted = true;
  c.rop2 = {
    session: { snapshot: () => ({ wait: 'minigame' }), minigameAdvanceClock: noop },
    content: null,
    appHidden: false,
    menuLoading: null,
  };
  c.state.session.sessionObj = { minigameAdvanceClock: noop };
  c.state.session.host = {
    audio: { handle: noop },
    title: surface, select: surface, acquisition: surface, gameover: surface, credits: surface,
  };
  c.state.session.collectionHub = surface;
  c.state.world.nav = { view: {} };
  c.state.menu.active = { isOpen: () => false };
  c.state.qm.active = null;
  // The real frame input stage (src/ui/rop2/keylatch.js): a key only
  // latches (MiniGame_KeyPressed @0x640d4); the next rop2GameSlice frame's
  // KeyProc (@0x67f98, via MiniGame_Process @0x68604) consumes it BEFORE
  // that frame's renderer (MiniGame_Render @0x68620).
  const keyLatch = latch.createRoP2KeyLatch();
  c.state.input.keyLatch = keyLatch;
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
  c.renderer = { ctx };
  c.describeRoP2MinigameDraw = (...args) => { plan = painter.describeRoP2MinigameDraw(...args); return plan; };
  c.validateRoP2MinigameArt = painter.validateRoP2MinigameArt;
  c.paintRoP2Minigame = painter.paintRoP2Minigame;
  c.nowMs = () => clock;
  c.state.mini.active = {
    state: rules.createMiniGame(slot, { rng: () => value, nowMs: 0 }),
    clockMs: 0, sfxSent: false, art, env: {}, firstRenderDone: false, slices: 0,
  };
  modules.minigames.createRop2MinigamesHost(c);
  modules.frameLoop.createRop2FrameLoopHost(c);
  c.rop2MiniStep(-5); // seeded start: the intro card closed (no frame rendered yet)
  const flushPending = () => {
    const mini = c.state.mini.active;
    const pending = mini?.renderPending;
    if (!pending) return;
    mini.renderPending = null;
    c.rop2MiniStep({ ...pending, draw: noop });
  };
  return {
    /** The keydown path's latch (the extracted app listener calls the same
     *  rop2MiniGameKeyPressed); returns whether the key latched. */
    press(key) { return latch.rop2MiniGameKeyPressed(keyLatch, key); },
    tick() { clock += 50; c.rop2GameSlice(50); flushPending(); },
    paint() {
      ctx.calls.length = 0;
      c.paintRop2MiniFrame();
      assert.equal(canvas.dataset.rop2MiniError, undefined);
      assert.equal(canvas.dataset.rop2MiniArt, 'painted');
      return { plan, calls: [...ctx.calls] };
    },
    state: () => c.state.mini.active.state,
  };
}

export async function runTimingAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM modules are cached');
  ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const tools = [fileURLToPath(import.meta.url), resolve(HERE, 'rop2-minigame-fast-audit.mjs'), resolve(HERE, 'source-fingerprint.mjs')];
  const hashes = tools.map((file) => sha(readFileSync(file)));
  const native = readReviewedRop2Native(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32')));
  const sprites = JSON.parse(readFileSync(resolve(root, 'public/assets2/sprites.json'), 'utf8'));
  const raw = sprites.sprites.find((record) => record.name === SPRITE);
  assert.ok(raw, 'Timing wire record exists');
  const bytes = Buffer.from(raw.payloadHex, 'hex'), wire = readReviewedTimingSprite(bytes);
  const load = (path) => import(pathToFileURL(resolve(root, path)).href);
  const [rules, painter, sprite, latch, stateHost, minigamesHost, frameLoopHost] = await Promise.all([
    load('src/packs/rop2/application/minigames/index.js'), load('src/packs/rop2/presentation/render/minigame.js'),
    load('src/packs/rop2/presentation/render/sprite.js'), load('src/packs/rop2/presentation/ui/key-latch.js'),
    load('src/packs/rop2/adapters/state.js'), load('src/packs/rop2/adapters/minigames.js'), load('src/packs/rop2/adapters/frame-loop.js'),
  ]);
  const parsed = sprite.parseSpriteRecord(bytes, SPRITE);
  const art = makeArt(JSON.parse(readFileSync(resolve(root, 'public/assets2/manifest.json'), 'utf8')), parsed);
  const host = extractTimingHost([
    readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'minigames.js'), 'utf8'),
    readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8'),
  ]);
  const modules = { hostState: stateHost, minigames: minigamesHost, frameLoop: frameLoopHost };
  const checks = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (input, expected, actual) => {
      row.cases += 1;
      if (JSON.stringify(expected) === JSON.stringify(actual)) return;
      row.mismatches += 1;
      if (row.samples.length < 12) row.samples.push({ input, expected, actual });
    };
  };
  const counts = check('sprite-cell-counts', 'Independent pinned wire walk vs actual port parser, all 28 actions');
  for (let action = 0; action < 28; action += 1) counts({ action }, wire.actions[action].count, parsed.actions[action].dirs[0].cellCount);
  const keys = check('valid-position-key-rules', 'Same seeded 3/5-glyph variants, valid positions, all 12 expected glyphs, HP ladder values, 274 integer keys; isolates known slot-configuration reversal');
  const keyDomain = [...Array.from({ length: 272 }, (_, i) => i - 16), -2147483648, 2147483647];
  const fields = (s) => ({ hp: s.hp, pos: s.pos, roundDone: s.roundDone, flags: [...s.flags] });
  for (const slot of [4, 8]) {
    const base = rules.stepMiniGame(rules.createMiniGame(slot, { rng: () => 0, nowMs: 0 }), -5).state;
    // Same variant, not same native slot. Both variants exist in original;
    // initialization mismatch is independently checked by the earlier tool.
    const hpDomain = base.seqLen === 3 ? [10, 8, 6, 4, 2, 0] : [10, 6, 2, 0];
    for (let pos = 0; pos < base.seqLen; pos += 1) for (let value = 0; value < 12; value += 1) for (const hp of hpDomain) for (const key of keyDomain) {
      const flags = Array.from({ length: base.seqLen }, (_, i) => i < pos ? 4 : i === pos ? 1 : 0);
      const seed = { hp, pos, flags, command: base.command.map(() => value), frames: base.command.map(() => 0) };
      keys({ slot, pos, value, hp, key }, fields(nativeTimingKey({ ...base, ...seed }, key)), fields(rules.stepMiniGame(seedTimingState(base, seed), key).state));
    }
  }
  const internal = check('internal-no-key-sentinel', 'Injected internal -9999 sentinel only; no user-input route or gameplay exposure claim');
  for (const slot of [4, 8]) {
    const s = rules.stepMiniGame(rules.createMiniGame(slot, { rng: () => 0, nowMs: 0 }), -5).state;
    internal({ slot, key: -9999 }, fields(s), fields(rules.stepMiniGame(s, -9999).state));
  }
  const looping = check('host-current-glyph-loop', 'Two real slots x12 initial glyphs x33 controlled 50ms frames (rop2GameSlice = Process+Render, then the paint of what that Render drew); compare only first current glyph cell, not native cadence or mismatched row layout');
  const hostTraces = [];
  for (const slot of [4, 8]) for (let value = 0; value < 12; value += 1) {
    const live = hostHarness(host, rules, painter, art, slot, value, latch, modules);
    let originalFrame = 0;
    const trace = [];
    for (let step = 0; step <= 32; step += 1) {
      const expected = nativeTimingGlyph({ value, flag: 1, frame: originalFrame }, wire);
      // rop2Pump order: the 50 ms slice (MiniGame_Render @0x68620 draws and
      // mutates) runs BEFORE the paint, which shows that frame's ops.
      live.tick();
      const { plan, calls } = live.paint();
      const first = plan.draws.find((d) => d.op === 'sprite' && d.src === SPRITE);
      assert.ok(first, 'Actual host emitted first glyph');
      const resolved = sprite.drawSpriteCell(parsed, null, { action: first.action, dir: 0, cell: first.cell, firstFrame: false });
      const actual = { action: first.action, cell: resolved.drawnCell };
      looping({ slot, value, step }, expected.draws[0], actual);
      if (value === 0) trace.push({ step, port_counter: first.cell, native: expected.draws[0], port: actual,
        port_narrow_blits_sha256: sha(JSON.stringify(calls.filter((call) => call.src === ATLAS))) });
      originalFrame = expected.frame;
    }
    if (value === 0) hostTraces.push({ slot, trace });
  }
  const layers = check('glyph-base-plus-overlay', 'Two real slots x12 glyph values x6 flags at frame0; states seeded through the native byte block (+0x51 flag), actual planner and actual painter narrow-blit sequence; transparent dimension-only art');
  for (const slot of [4, 8]) for (let value = 0; value < 12; value += 1) for (let flag = 0; flag <= 5; flag += 1) {
    const started = rules.stepMiniGame(rules.createMiniGame(slot, { rng: () => value, nowMs: 0 }), -5).state;
    const s = seedTimingState(started, { flags: [flag, ...started.flags.slice(1)] });
    const full = painter.describeRoP2MinigameDraw(s, {});
    const first = full.draws.find((op) => op.op === 'sprite' && op.src === SPRITE);
    const actualOps = full.draws.filter((op) => op.op === 'sprite' && op.src === SPRITE && op.x === first.x);
    const nativeOps = nativeTimingGlyph({ value, flag, frame: 0 }, wire).draws.map(({ action, cell }) => ({ ...first, action, cell }));
    const render = (ops) => {
      const ctx = recordingContext();
      painter.paintRoP2Minigame(ctx, { ...full, draws: ops }, art);
      return { actions: ops.map((op) => op.action), narrow_children: ctx.calls.filter((c) => c.src === ATLAS).map((c) => c.child) };
    };
    layers({ slot, value, flag }, render(nativeOps), render(actualOps));
  }
  const staggered = check('staggered-first-two-keys', 'Same seeded variant: latch key -> frame (KeyProc then Render) -> paint, twice, then three key-free frames; first two positions only; no round rollover or wall-clock claim');
  const staggeredTraces = [];
  for (const slot of [4, 8]) {
    const live = hostHarness(host, rules, painter, art, slot, 0, latch, modules);
    const portStart = live.state();
    let original = { ...portStart, command: [...portStart.command], flags: [...portStart.flags], frames: portStart.command.map(() => 0) };
    const trace = [];
    for (let draw = 0; draw < 5; draw += 1) {
      // A key between frames only latches (MiniGame_KeyPressed @0x640d4);
      // the next frame's KeyProc @0x67f98 presses it, then Render draws.
      if (draw < 2) { original = nativeTimingKey(original, 48); assert.ok(live.press(48), 'latch empty at a frame boundary'); }
      const result = nativeRow(original, wire);
      live.tick();
      const { plan } = live.paint();
      const glyphGroups = new Map();
      for (const op of plan.draws.filter((d) => d.op === 'sprite' && d.src === SPRITE)) {
        if (!glyphGroups.has(op.x)) glyphGroups.set(op.x, []);
        glyphGroups.get(op.x).push(op);
      }
      const actual = [...glyphGroups.values()].slice(0, 2).map((ops) => {
        const d = ops.at(-1);
        const resolved = sprite.drawSpriteCell(parsed, null, { action: d.action, dir: 0, cell: d.cell, firstFrame: false });
        return { action: d.action, cell: resolved.drawnCell };
      });
      const expected = result.draws.slice(0, 2).map((ops) => ops.at(-1)); // overlay/current only, base omission counted separately
      staggered({ slot, draw }, expected, actual);
      trace.push({ draw, native: expected, port: actual, native_frames_after: result.state.frames.slice(0, 2), port_frames_after: live.state().frames.slice(0, 2) });
      original = result.state;
    }
    staggeredTraces.push({ slot, trace });
  }
  const after = measureSource ? fingerprint(root) : null;
  const toolsUnchanged = JSON.stringify(hashes) === JSON.stringify(tools.map((file) => sha(readFileSync(file))));
  const certified = Boolean(before && after && before.fingerprint === after.fingerprint && toolsUnchanged);
  return {
    schema_version: 1, pack: 2, audit_kind: 'native-derived-timing-glyphs-and-keys',
    status: !certified ? 'INCOMPLETE' : checks.some((row) => row.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, native_sha256: native.sha256,
    sprite_payload_sha256: wire.sha256, tools_unchanged: toolsUnchanged,
    tool_sha256: Object.fromEntries(tools.map((file, i) => [file, hashes[i]])), extracted_host_lf_sha256: host.hashes,
    cases: checks.reduce((n, row) => n + row.cases, 0), mismatches: checks.reduce((n, row) => n + row.mismatches, 0),
    checks, host_traces: hostTraces, staggered_traces: staggeredTraces, duration_ms: Math.round(performance.now() - started),
    not_checked: [
      'Original CPU/device, real-time frame cadence, actual pixel/alpha/blend output, audio, font, full game routes',
      'Art surfaces have correct manifest dimensions but transparent synthetic pixels; narrow blit identity and control flow only',
      'ID4/8 configuration is decoded by rop2-minigame-fast-audit (timing-slot-initialization); seeded key/staggered variants here follow the port seqLen',
      'Round rollover, random distribution, timer expiry, post-result host teardown, keys after pos>=seqLen, browser keydown mapping and touch walks (keys enter at the product latch)',
      'Internal NOKEY injection is a module-contract observation; actual gameplay exposure is unproven',
    ],
  };
}

async function main() {
  let root = process.cwd(), output;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-timing-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++];
    if (option === '--root') root = resolve(args[i]); else output = resolve(args[i]);
  }
  const result = await runTimingAudit(root), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json);
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => { console.error(error.stack); process.exitCode = 2; });
