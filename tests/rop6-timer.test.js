/** Pack-6 (회색도시 2) track CT: the countdown timers (EventTimer, THEATER).
 *
 *  Every walk drives REAL shipped blocks through the real play loop; the
 *  player's inputs are the test's (text taps, RollNumber wheels, the HUD
 *  draw a host makes, a menu open); NOTHING WINS ITSELF: an expiry is what a
 *  player who WAITS gets, a win is earned by the wheels. Byte citations live
 *  in src/game/rop6/timer.js and .analysis/rop6/audit/CT1-timers.md.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { createRoP6Session, rop6ChunksFromDecode } from '../src/game/rop6/vm.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import {
  createRoP6EventTimer, roP6TimerVerbOf, roP6SelectTimerVerbOf, roP6TimerDigits, roP6Itoa,
  ROP6_TIMER_TICK_MS, ROP6_TIMER_APPEAR_CUTS, ROP6_TIMER_SLOT, ROP6_TIMER_HUD_ART, ROP6_TIMER_SELECT_ART, ROP6_TIMER_TUTORIAL,
} from '../src/game/rop6/timer.js';
import { hudTimerOps, resolveRoP6SpriteFrames, ROP6_HUD_TIMER_FRAME, ROP6_HUD_TIMER_GAUGE } from '../src/render/rop6/hud-paint.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { readRoP6Save } from '../src/game/rop6/save.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

let bootP = null;
const boot = () => (bootP ??= createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE }));
let corpusP = null;
/** Every op-1 block of script000 (first wins, like vm.js byId) + the decode. */
function corpus() {
  corpusP ??= (async () => {
    const decoded = parseRoP6ScriptFile(await fetchBytes('blobs/script000.png/container.bin'), { decompress: (p) => decompressLzmaAlone(p) });
    const byId = new Map();
    const all = [];
    for (const c of decoded.chunks) {
      if (c.index === 0 || !c.stream) continue;
      const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
      for (const b of blocks) {
        if (b.id == null) continue;
        all.push(b);
        if (!byId.has(b.id)) byId.set(b.id, b);
      }
    }
    return { decoded, byId, all };
  })();
  return corpusP;
}
const u16 = (a, o) => a[o] | (a[o + 1] << 8);
const s16 = (a, o) => (u16(a, o) << 16) >> 16;
const u32 = (a, o) => (a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0;

/** The host's text/popup taps (player verbs) until a stop, a choice, or a cap. */
function drive(loop, { max = 6000, hud = false } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    if (hud && loop.status === 'done') loop.timerHudDraw();
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('choice')) return { r, choice: true };
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') return { r };
  }
  return { r, capped: true };
}
const hangul = (t) => typeof t === 'string' && [...t].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3);
function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, keys: () => [...m.keys()] };
}
/** The position blob the loop's last save wrote (save.js keeps it opaque). */
const savedPosition = (storage) => JSON.parse(new TextDecoder().decode(readRoP6Save(storage).vm));

// ---------------------------------------------------------------------------
// the model mirrors the EventTimer bodies
// ---------------------------------------------------------------------------

test('timer: StartTimer starts PAUSED (PauseTimer 0 then 1 @0x1b2e8e/@0x1b2e98), sec<=0 is a no-op (bge @0x1b2dd2), slot 1 never shows (@0x1b2eb8)', () => {
  const t = createRoP6EventTimer();
  assert.deepEqual(t.start(2, 0, 123, true, 10), { started: false }, 'sec 0: 0 >= dur -> return');
  assert.deepEqual(t.start(2, -5, 123, true, 10), { started: false }, 'a negative int64 is <= 0 too');
  assert.equal(t.armed(2), false);
  assert.equal(t.start(2, 10, 340015, true, 10).started, true);
  assert.equal(t.view(2, 500).paused, true, 'every timer starts paused');
  assert.equal(t.view(2, 500).elapsedMs, 0, 'a paused timer banks nothing');
  assert.equal(t.view(2, 500).totalMs, 10000, 'ms = sec*1000 (@0x1b2dda-@0x1b2e18)');
  t.start(1, 30, 206065, true, 10);
  assert.equal(t.view(1, 10).show, false, 'slot 1: the show byte is forced 0');
  assert.equal(t.view(1, 10).phase, 'rest', 'slot 1 has no sprite (SetTimerMotion returns @0x1b2c32): no appear');
  t.start(0, 10, 4, true, 10);
  assert.equal(t.view(0, 10).show, true);
  assert.equal(t.view(2, 10).appearLeft, ROP6_TIMER_APPEAR_CUTS);
});

test('timer: PauseTimer banks now-start and resume restamps; unarmed/same-state calls are no-ops; InitTimer(-1) clears all three', () => {
  const t = createRoP6EventTimer();
  assert.deepEqual(t.pause(2, false, 5), { changed: false }, 'unarmed: total <= 0 -> no-op (@0x1b2cda-@0x1b2ce0)');
  t.start(2, 10, 7, true, 0);
  assert.deepEqual(t.pause(2, true, 3), { changed: false }, 'already paused (@0x1b2ce4-@0x1b2cea)');
  t.pauseGame(false, 100); // resume at 100
  assert.equal(t.view(2, 130).elapsedMs, 30 * ROP6_TIMER_TICK_MS);
  t.pauseGame(true, 130); // bank 30 ticks
  assert.equal(t.view(2, 999).elapsedMs, 30 * ROP6_TIMER_TICK_MS, 'paused: the bank holds');
  t.pauseAll(false, 1000);
  assert.equal(t.view(2, 1010).elapsedMs, 40 * ROP6_TIMER_TICK_MS, 'banked 30 + running 10');
  t.start(1, 5, 9, false, 1000);
  t.start(0, 5, 9, true, 1000);
  assert.deepEqual(t.init(-1), { cleared: [0, 1, 2] });
  for (const i of [0, 1, 2]) assert.equal(t.armed(i), false, `slot ${i} cleared`);
  assert.equal(t.init(3).refused.startsWith('rop6-timer-init-bad-slot'), true, 'a bad slot refuses by name, never throws');
});

test('timer: DrawTimer — off = no check; the appear motion gates 9 drawn ticks; expiry exactly when elapsed >= total', () => {
  const t = createRoP6EventTimer();
  t.start(2, 10, 340015, true, 0);
  t.pauseGame(false, 0);
  assert.deepEqual(t.step(2, 5000, { on: false }), { on: false, expired: null }, 'IsTimerOnState false: DrawTimer returns before anything');
  for (let k = 1; k <= ROP6_TIMER_APPEAR_CUTS; k += 1) assert.equal(t.step(2, k, { on: true, draw: true }).phase, 'appear');
  const need = Math.ceil(10000 / ROP6_TIMER_TICK_MS);
  assert.equal(need, 304);
  assert.equal(t.step(2, need - 1, { on: true }).expired, null, '303 ticks = 9,999 ms < 10,000');
  const hit = t.step(2, need, { on: true });
  assert.deepEqual(hit.expired, { idx: 2, script: 340015 }, '304 ticks = 10,032 ms >= total');
  assert.equal(hit.remainingMs, 0, 'remaining clamps at 0 (@0x1b5bfa-@0x1b5c16)');
  // slot 1 (drawn false @0x1c7916) has no appear gate at all
  t.start(1, 1, 55, false, 0);
  t.pauseGame(false, 0);
  assert.equal(t.step(1, 30, { on: true, draw: false }).expired, null, '990 ms');
  assert.deepEqual(t.step(1, 31, { on: true, draw: false }).expired, { idx: 1, script: 55 }, '1,023 ms');
});

test('timer: DrawTime digits = three ITOA(q,2) fields over 60000/1000/10 with the STRICT d<rem take (@0x1b33b4-@0x1b33ba)', () => {
  assert.deepEqual(roP6TimerDigits(30000), ['00', '30', '00']);
  assert.deepEqual(roP6TimerDigits(29967), ['00', '29', '96']);
  assert.deepEqual(roP6TimerDigits(600000), ['10', '00', '00']);
  assert.deepEqual(roP6TimerDigits(59999), ['00', '59', '99']);
  assert.deepEqual(roP6TimerDigits(60000), ['00', '60', '00'], 'exactly one minute: 60000 < 60000 is false -> 0 minutes, 60 seconds');
  assert.deepEqual(roP6TimerDigits(1000), ['00', '00', '100'], 'exactly one second: the centis field takes 100 (ITOA never truncates)');
  assert.deepEqual(roP6TimerDigits(0), ['00', '00', '00']);
  assert.equal(roP6Itoa(5, 2), '05');
  assert.equal(roP6Itoa(0, 2), '00', 'v <= 0 emits no digit, only the pad (@0x1e5c32-@0x1e5c3c)');
  assert.equal(roP6Itoa(-3, 2), '00');
  assert.equal(roP6Itoa(123, 2), '123');
});

// ---------------------------------------------------------------------------
// the shipped population (enumerated statically, not sampled)
// ---------------------------------------------------------------------------

test('timer: census — 43 timer commands (op213 11 / op218 14 / op217 12 / op219 6), every op213 shows (mode 1), every expiry script ships as an ABSOLUTE id', async () => {
  const { byId, all } = await corpus();
  const count = { 213: 0, 214: 0, 215: 0, 216: 0, 217: 0, 218: 0, 219: 0 };
  const starts = [];
  for (const b of all) for (const c of b.commands) {
    if (c.op < 213 || c.op > 219) continue;
    count[c.op] += 1;
    assert.equal(c.flags4 & 1, 0, `op${c.op} @${b.id}: no var-gated operand (readArg @4 bit 0)`);
    if (c.op === 213) starts.push({ block: b.id, op: 213, mode: s16(c.args, 0), sec: s16(c.args, 2), script: u32(c.args, 4) });
    if (c.op === 218) starts.push({ block: b.id, op: 218, sec: u32(c.args, 0) | 0, script: u32(c.args, 4) });
  }
  assert.deepEqual(count, { 213: 11, 214: 0, 215: 0, 216: 0, 217: 12, 218: 14, 219: 6 });
  assert.equal(starts.length, 25);
  for (const s of starts.filter((x) => x.op === 213)) assert.equal(s.mode, 1, `op213 @${s.block} shows (s16@8 == 1)`);
  for (const s of starts) {
    assert.ok(s.sec > 0, `@${s.block} arms (sec ${s.sec} > 0)`);
    assert.ok(byId.has(s.script), `@${s.block}: the expiry script ${s.script} ships as an absolute id (RunEventScript(x,1) RAW)`);
    const rel = Math.floor(s.block / 1000) * 1000 + s.script;
    assert.ok(!byId.has(rel), `@${s.block}: band + ${s.script} would not ship — the RAW leg is the only reading`);
  }
  const scripts = [...new Set(starts.map((s) => s.script))].sort((a, b) => a - b);
  assert.deepEqual(scripts, [45017, 89008, 93016, 206065, 234013, 241019, 252013, 285019, 340015, 340016, 340017, 340018, 340019, 364013, 378010, 378011, 378012, 378013, 378019]);
});

test('timer: census — the SELECT slot: 150 op100, 15 carry a 10 s timer (s16@12), 128 none, 7 at -1', async () => {
  const { all } = await corpus();
  const hist = new Map();
  let timed = 0;
  for (const b of all) for (const c of b.commands) {
    if (c.op !== 100) continue;
    const sec = s16(c.args, 4);
    hist.set(sec, (hist.get(sec) ?? 0) + 1);
    if (sec > 0) timed += 1;
  }
  assert.deepEqual([...hist].sort((a, b) => a[0] - b[0]), [[-1, 7], [0, 128], [10, 15]]);
  assert.equal(timed, 15);
});

test('timer: the VM emits decode to the stage-2 reads (real blocks 89009 op213 and 206004 op218)', async () => {
  const b = await boot();
  const grab = (id) => {
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
    loop.startBlock(id);
    for (let i = 0; i < 200; i += 1) {
      loop.tick();
      const e = loop.events().find((x) => x.k === 'timer');
      if (e) return e;
    }
    return null;
  };
  assert.deepEqual(roP6TimerVerbOf(grab(89009)), { verb: 'start', idx: ROP6_TIMER_SLOT.hud, sec: 30, script: 89008, show: true });
  assert.deepEqual(roP6TimerVerbOf(grab(206004)), { verb: 'start', idx: ROP6_TIMER_SLOT.hidden, sec: 30, script: 206065, show: false });
  assert.deepEqual(roP6SelectTimerVerbOf({ k: 'select-start', args: [121, 0, 10, 4] }), { verb: 'start', idx: 0, sec: 10, script: 4, show: true });
  assert.deepEqual(roP6SelectTimerVerbOf({ k: 'select-start', args: [121, 0, 0xffff, 4] }), { verb: 'init', idx: 0 }, 'a -1 (0xffff) timer is <= 0: InitTimer(0) @0x1b4e48');
  assert.equal(roP6TimerVerbOf({ k: 'sound' }), null);
});

// ---------------------------------------------------------------------------
// the art the timer draws (numbers from the staged bytes, never viewed)
// ---------------------------------------------------------------------------

test('timer: the art — sprite set 8 (slot 2) and 0x102 (slot 0): rest 1 cut, appear 9, disappear 10; frame 0 = image 0 296x143 at dx -147; digits = set 8 images 4..13', async () => {
  for (const set of [ROP6_TIMER_HUD_ART.spriteSet, ROP6_TIMER_SELECT_ART.spriteSet]) {
    const p = parseRoP6SpriteSet(await fetchBytes(`blobs/sprite.png/1_${set}.bin`), set);
    assert.deepEqual(p.spriteDatas.map((d) => d.cuts.length), [1, ROP6_TIMER_APPEAR_CUTS, 10], `set ${set} motions`);
    assert.deepEqual(p.spriteDatas[1].cuts.map((c) => c.duration), Array(9).fill(0), 'the appear cuts carry duration 0 (rop6-timer-appear-ticks)');
    assert.deepEqual(p.frames[0].parts.map((q) => [q.image, q.dx, q.dy]), [[0, ROP6_HUD_TIMER_FRAME.dx, ROP6_HUD_TIMER_FRAME.dy]]);
  }
  assert.equal(parseRoP6SpriteSet(await fetchBytes('blobs/sprite.png/1_8.bin'), 8).header.imageSetNo, 8);
  assert.equal(parseRoP6SpriteSet(await fetchBytes('blobs/sprite.png/1_258.bin'), 258).header.imageSetNo, ROP6_TIMER_SELECT_ART.gaugeSet);
  const loader = createRop6AssetLoader({ fetchBytes });
  const f = await loader.loadImage(8, 0);
  assert.deepEqual([f.w, f.h], [ROP6_HUD_TIMER_FRAME.w, ROP6_HUD_TIMER_FRAME.h]);
  for (let d = 0; d < 10; d += 1) {
    const im = await loader.loadImage(ROP6_TIMER_HUD_ART.digitSet, ROP6_TIMER_HUD_ART.digitFirstImage + d);
    let ink = 0;
    for (let k = 3; k < im.rgba.length; k += 4) if (im.rgba[k] > 0) ink += 1;
    assert.equal(im.h, ROP6_TIMER_HUD_ART.boxH, `digit ${d} is ${ROP6_TIMER_HUD_ART.boxH} tall (the box height)`);
    assert.ok(ink > 500, `digit ${d} glyph paints ink (${ink})`);
  }
  await assert.rejects(loader.loadImage(8, 14), /missing/, 'set 8 places exactly 14 images (0..13)');
  const g = await loader.loadImage(ROP6_TIMER_SELECT_ART.gaugeSet, ROP6_TIMER_SELECT_ART.gaugeImage);
  assert.deepEqual([g.w, g.h], [ROP6_HUD_TIMER_GAUGE.w, ROP6_HUD_TIMER_GAUGE.h], 'the select gauge bar (image 0x147/1)');
  const sf = await loader.loadImage(ROP6_TIMER_SELECT_ART.gaugeSet, 0);
  assert.deepEqual([sf.w, sf.h], [ROP6_HUD_TIMER_FRAME.w, ROP6_HUD_TIMER_FRAME.h], 'the select frame (set 0x102 -> image set 0x147, image 0) has the same 296x143 box');
});

test('timer: hudTimerOps — the slot-2 frame at the view centre (x 493..789) and, at rest, the digits in 54x52 boxes at x 560/618/676, y 40; the frame resolves real pixels', async () => {
  const t = createRoP6EventTimer();
  t.start(2, 30, 89008, true, 0);
  t.pauseGame(false, 0);
  const appear = hudTimerOps([t.view(2, 1, { on: true })]);
  assert.deepEqual(appear.map((o) => o.t), ['frame'], 'appearing: the frame only (DrawTimer returns before DrawTime @0x1b5d44)');
  assert.equal(appear[0].data, 1);
  for (let k = 1; k <= 9; k += 1) t.step(2, k, { on: true });
  const ops = hudTimerOps([t.view(2, 10, { on: true }), t.view(1, 10, { on: true })]);
  assert.deepEqual(ops.map((o) => o.t), ['frame', 'timer-digits'], 'slot 1 never draws');
  assert.deepEqual(ops[0].rect, { x: 493, y: 0, w: 296, h: 143 });
  const dg = ops[1];
  assert.deepEqual(dg.fields.map((f) => f.box), [
    { x: 560, y: 40, w: 54, h: 52 }, { x: 618, y: 40, w: 54, h: 52 }, { x: 676, y: 40, w: 54, h: 52 },
  ]);
  assert.deepEqual(dg.fields.map((f) => f.text), roP6TimerDigits(30000 - 10 * ROP6_TIMER_TICK_MS));
  assert.deepEqual(dg.fields[1].glyphs, ['8/6', '8/13'], "'2','9' -> images 6, 13 (the @0x859f34 match table)");
  const load = { loadImage: (s, i) => createRop6AssetLoader({ fetchBytes }).loadImage(s, i), fetchSpriteSet: (s) => fetchBytes(`blobs/sprite.png/1_${s}.bin`) };
  const { inkByPanel } = await resolveRoP6SpriteFrames(load, ops);
  assert.equal(inkByPanel._evTimer, 18356, 'the rest frame paints the same 18,356 ink px as the form cell (CH: Timer(8,0))');
  // the select slot gauge
  t.start(0, 10, 4, true, 0);
  t.pause(0, false, 0);
  for (let k = 1; k <= 9; k += 1) t.step(0, k, { on: true });
  const sel = hudTimerOps([t.view(0, 10, { on: true })]);
  assert.deepEqual(sel.map((o) => o.t), ['frame', 'timer-gauge']);
  assert.deepEqual({ x: sel[1].x, y: sel[1].y, num: sel[1].num, den: sel[1].den, clipW: sel[1].clipW, h: sel[1].h },
    { x: 558, y: 62, num: 9670, den: 10000, clipW: 163, h: 19 }, 'w*remaining/initial = 169*9670/10000 -> 163 (ldivmod truncates)');
  assert.deepEqual(hudTimerOps([t.view(0, 10, { on: false })]), [], 'off = nothing drawn');
});

// ---------------------------------------------------------------------------
// the play loop: waiting out a timer, winning before it, the HUD/pause legs
// ---------------------------------------------------------------------------

test('timer: (a) 89009 — a player who WAITS in the RollNumber gets the timeout: at 910 minigame ticks the minigame is killed (no lose fire) and 89008 fires RAW', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(89000, false);
  loop.startBlock(89009); // op67, op213 StartTimer(2, 30 s, 89008, show), op231 RollNumber (key 2982, win 7, lose 8), op2
  const first = loop.tick();
  assert.equal(first.refusal?.name, 'seam:wait:minigame', 'the RollNumber parks by name');
  const s2 = loop.timerState().slots[2];
  assert.deepEqual({ armed: s2.armed, paused: s2.paused, on: s2.on, script: s2.script, totalMs: s2.totalMs }, { armed: true, paused: false, on: true, script: 89008, totalMs: 30000 },
    'op231 resumed the countdown (PauseAllGameTimer(0) @0x19a4e0) and the live minigame keeps it on');
  const startFrame = loop.frame;
  let fireFrame = null;
  for (let i = 0; i < 2000 && fireFrame === null; i += 1) {
    loop.tick();
    const events = loop.events();
    assert.ok(!events.some((e) => e.k === 'verdict-fire'), 'no verdict script ever fires — the player never won or lost');
    if (loop.timerState().fired) fireFrame = loop.timerState().fired.frame;
  }
  assert.equal(fireFrame - startFrame, Math.ceil(30000 / ROP6_TIMER_TICK_MS), 'exactly 910 ticks x 33 ms = 30,030 ms >= 30,000');
  assert.deepEqual(loop.timerState().fired, { idx: 2, script: 89008, frame: fireFrame, via: 'raw' });
  assert.equal(loop.verdictState().minigame, null, 'CloseMiniGame -> KillForced: the RollNumber is gone');
  assert.deepEqual(loop.crossState().path, ['timer:2:89008'], 'the ONE fire is the timer (RunEventScript(89008,1), the RAW leg — no band add)');
  assert.equal(loop.timerState().slots[2].armed, false, 'InitTimer(2) @0x1b5ce8 after the fire');
  const next = loop.tick();
  assert.equal(loop.block, 89008);
  assert.ok((next.waits || []).includes('text') && hangul(loop.published.print?.text), `the timeout scene plays its real line: ${loop.published.print?.text}`);
});

test('timer: (b) 89009 — a player who SOLVES the RollNumber (wheels 2,9,8,2) before 30 s gets 89007, whose op217 clears the countdown: no timer fire in 2,000 more frames', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // The real records (slm.png 1_89 shown, 1_87 resident for 89007's ChangeMap(87)):
  // the story walks on the maps the device would load, never a stale band.
  loop.preloadFieldBytes(await fetchBytes('blobs/slm.png/1_87.bin'), 87);
  assert.equal(loop.loadFieldBytes(await fetchBytes('blobs/slm.png/1_89.bin'), 89).band, 89000, 'map 89 arms band 89000');
  loop.startBlock(89009);
  for (let i = 0; i < 120; i += 1) loop.tick(); // the player thinks for 4 s
  assert.equal(loop.verdictState().minigame?.game, 'rollNumber');
  assert.equal(loop.timerState().slots[2].elapsedMs, 119 * ROP6_TIMER_TICK_MS, 'the countdown ran during the minigame');
  for (const [wheel, turns] of [[0, 2], [1, 9], [2, 8], [3, 2]]) loop.minigameInput('roll', wheel, turns);
  assert.equal(loop.verdictState().minigame, null, 'the earned key released the model');
  assert.equal(loop.timerState().fired, null);
  let cleared = false;
  for (let i = 0; i < 2000; i += 1) {
    if (loop.status === 'done') loop.timerHudDraw(); // a host draws the HUD whenever the field is up
    const r = loop.tick();
    if (!cleared && loop.block === 89007 && loop.timerState().slots[2].armed === false) cleared = true;
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
  }
  const trail = loop.crossState().path;
  assert.deepEqual(trail.slice(0, 2), ['verdict:minigame:89007', 'map-first:87000'], 'the WIN fired 7 + band 89000, whose ChangeMap(87) carried the story on');
  assert.ok(cleared, '89007 opens with op217 InitTimer(2)');
  assert.equal(loop.timerState().slots[2].armed, false, 'the countdown stays cleared');
  assert.equal(loop.timerState().fired, null, `no expiry in ${loop.frame} frames (the old deadline was frame ~911)`);
  assert.ok(!trail.some((p) => p.startsWith('timer:')), `no timer cross: ${trail.join('>')}`);
});

test('timer: a FIELD countdown (340046: 10 s -> 340015) counts only while the HUD is up — no HUD, no time; a HUD close pauses; the HUD back resumes; 304 HUD ticks fire 340015 RAW', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false); // a band-0 offset: the RAW fire must still land on 340015 (no add)
  loop.startBlock(340046); // op133, op64, op67, op213 StartTimer(2, 10 s, 340015, show), op195 x2, op2
  const d = drive(loop);
  assert.equal(d.r.status, 'done', 'the scene drains to the frontier');
  for (let i = 0; i < 400; i += 1) loop.tick();
  const idle = loop.timerState().slots[2];
  assert.deepEqual({ armed: idle.armed, paused: idle.paused, elapsedMs: idle.elapsedMs, on: idle.on }, { armed: true, paused: true, elapsedMs: 0, on: false },
    'no HUD drawn = no IngameGame form = the timer stays paused and off');
  const h = loop.timerHudDraw();
  assert.deepEqual(h, { drawn: true, resumed: true, tutorial: ROP6_TIMER_TUTORIAL }, 'the first HUD draw resumes (@0x1af7a2) and names TutorialRun(0x16) (@0x1af77e)');
  assert.equal(loop.timerState().tutorial.refusal, 'rop6-timer-tutorial-unmodelled');
  let hudTicks = 0;
  for (let i = 0; i < 100; i += 1) { loop.tick(); hudTicks += 1; loop.timerHudDraw(); }
  // the player presses MenuBut: SetIngameCloseMot -> PauseAllTimer(1) @0x1af398
  assert.equal(loop.openIngameMenu(4).armed, true);
  const atClose = loop.timerState().slots[2].elapsedMs;
  for (let i = 0; i < 500; i += 1) loop.tick(); // the menu is open for 500 frames (no HUD)
  assert.equal(loop.timerState().slots[2].elapsedMs, atClose, 'paused while the HUD is closed');
  assert.equal(loop.closeIngameMenu().state, 4, 'mode 4 -> the in-game menu (state 4); the host shows it, then returns to the field');
  assert.equal(loop.timerHudDraw().resumed, true, 'the rebuilt HUD resumes on its first draw');
  let fired = null;
  for (let i = 0; i < 400 && !fired; i += 1) { loop.tick(); hudTicks += 1; fired = loop.timerState().fired; if (!fired) loop.timerHudDraw(); }
  assert.equal(hudTicks, Math.ceil(10000 / ROP6_TIMER_TICK_MS) + 1, '304 counted ticks (+1: the expiry is checked at the top of the next tick)');
  assert.deepEqual(loop.crossState().path, ['timer:2:340015'], 'RunEventScript(340015, 1): RAW, not 0 + 340015 relative');
  assert.equal(loop.block, 340015);
});

test('timer: the band-378 HIDDEN chain — 378014 arms slot 1 (4 s -> 378010), each link re-arms the next (2/2/1/1 s), every fire RAW from the never-drawn slot 1', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false); // RAW: the ids land whatever band is armed
  loop.startBlock(378014); // op1, op195, op218 StartTimer(1, 4 s, 378010, 0), op2
  const chain = ['timer:1:378010', 'timer:1:378011', 'timer:1:378012', 'timer:1:378013', 'timer:1:378019'];
  let sawHidden = false;
  for (let i = 0; i < 3000 && loop.crossState().path.length < chain.length; i += 1) {
    if (loop.status === 'done') loop.timerHudDraw(); // the player idles at the field (a host draws the HUD)
    const r = loop.tick();
    const s1 = loop.timerState().slots[1];
    if (s1.armed) {
      sawHidden = true;
      assert.equal(s1.show, false, 'slot 1 never shows (@0x1b2eb8)');
      assert.deepEqual(hudTimerOps([s1]), [], 'slot 1 is never drawn (DrawTimer(1,false) @0x1c7916, no sprite)');
    }
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
  }
  assert.ok(sawHidden, 'the hidden slot was armed');
  assert.deepEqual(loop.crossState().path.slice(0, chain.length), chain, 'the shipped chain fires link by link, RAW (RunEventScript(x,1) @0x1b5d94)');
});

test('timer: the SELECT slot — a timed choice (89002: 10 s, default 4) waited out takes the default branch (SelectAns(-1) -> 89004); answered in time it never times out', async () => {
  const b = await boot();
  const wait = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  wait.loadDefOffset(89000, false);
  wait.startBlock(89002);
  assert.equal(drive(wait).choice, true, 'the choice opens');
  let n = 0;
  for (; n < 1000 && !wait.timerState().fired; n += 1) wait.tick();
  assert.equal(n, Math.ceil(10000 / ROP6_TIMER_TICK_MS) + 1, '304 counted open frames (+1: the frame-C pass runs at the top of tick C+1)');
  assert.deepEqual(wait.timerState().fired, { idx: 0, script: 4, frame: wait.frame - 1, via: 'select-timeout' });
  wait.tick();
  assert.deepEqual(wait.crossState().path, ['select-timeout:89004'], 'the default branch 4 + band through the SelectAns lane');
  const ans = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  ans.loadDefOffset(89000, false);
  ans.startBlock(89002);
  drive(ans);
  for (let i = 0; i < 100; i += 1) ans.tick();
  assert.equal(ans.answerChoice(0).refusal ?? null, null);
  for (let i = 0; i < 600; i += 1) ans.tick();
  assert.equal(ans.timerState().fired, null, 'answered at ~3 s: the rows are gone, the select timer never checks again');
  assert.ok(ans.crossState().path.every((p) => p.startsWith('select-answer:')), ans.crossState().path.join('>'));
});

test('timer: startEpisode is a fresh EventTimer (IngameMain::Init -> ctor -> InitTimer(-1)); startBlock (the merge-pop re-entry) keeps the countdown, paused like every script start', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(89000, false);
  loop.startBlock(89009);
  loop.tick();
  assert.equal(loop.timerState().slots[2].armed, true);
  assert.equal(loop.timerState().slots[2].paused, false, 'op231 resumed it (the RollNumber runs)');
  loop.startBlock(89010);
  assert.equal(loop.timerState().slots[2].armed, true, 'a host-named scene keeps the slots');
  assert.equal(loop.timerState().slots[2].paused, true, 'its start pauses the game timers (Event::RunEventScript @0x1c8fa8)');
  loop.startEpisode({ epiNum: 0 });
  assert.deepEqual(loop.timerState().slots.map((s) => s.armed), [false, false, false]);
});

test('timer: forceExitVerdict releases a verdict owner with NO fire and refuses other kinds by name', async () => {
  const { decoded } = await corpus();
  const session = createRoP6Session({ chunks: rop6ChunksFromDecode(decoded) });
  assert.match(session.forceExitVerdict('talent').refusal, /^rop6-force-exit-kind:talent/);
  assert.deepEqual(session.forceExitVerdict('minigame'), { fired: null });
  assert.ok(!session.takeEvents().some((e) => e.k === 'verdict-fire'), 'nothing fires');
});

// ---------------------------------------------------------------------------
// the save carry: SaveTimerData @0x1b3918 / LoadTimerData @0x1b3a90
// ---------------------------------------------------------------------------

test('timer: SaveTimerData/LoadTimerData — remaining = total - elapsed (the same numbers with or without the pause), the load restarts PAUSED with whole seconds, a sub-second or negative remaining reloads STALE and expires at its first on-check', () => {
  const t = createRoP6EventTimer();
  assert.equal(t.saveData(0), null, 'nothing armed: no carry (the all -1 payload)');
  t.start(2, 10, 340015, true, 0);
  t.pauseGame(false, 0);
  const peek = t.saveData(100, { pauseFirst: false });
  assert.deepEqual(peek, { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 10000 - 100 * ROP6_TIMER_TICK_MS], show: [0, 0, 1], script: [-1, -1, 340015] },
    'remaining = total - banked after the bank takes the running span (@0x1b3962-@0x1b39f6)');
  assert.equal(t.view(2, 100).paused, false, 'pauseFirst:false leaves the live slot running');
  const body = t.saveData(100);
  assert.deepEqual(body, peek, 'the body (PauseAllTimer(1) @0x1b392c first) writes the same numbers');
  assert.equal(t.view(2, 100).paused, true, '... and leaves every slot paused (never undone by the save)');
  const u = createRoP6EventTimer();
  assert.deepEqual(u.loadData(body, 50), { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] }, '6,700 ms -> 6 s (__aeabi_ldivmod @0x1b3b9c truncates)');
  const v = u.view(2, 50);
  assert.deepEqual({ paused: v.paused, totalMs: v.totalMs, initialMs: v.initialMs, phase: v.phase, script: v.script, show: v.show },
    { paused: true, totalMs: 6000, initialMs: 6000, phase: 'appear', script: 340015, show: true }, 'StartTimer(2, 6, ...) @0x1b3bc4: paused, appear motion, initial := 6000');
  assert.equal(u.armed(0) || u.armed(1), false, 'a saved -1 stays unarmed');
  // STALE: seconds <= 0 but not -1 — StartTimer returns @0x1b2dd2 and the memcpy'd total stays
  const w = createRoP6EventTimer();
  const stale = { initialMs: [10000, -1, 10000], remainingMs: [-53000, -1, 400], show: [1, 0, 1], script: [4, -1, 7] };
  assert.deepEqual(w.loadData(stale, 0).slots, [{ idx: 0, sec: -53, stale: true }, { idx: 2, sec: 0, stale: true }]);
  assert.equal(w.armed(2), true, 'total 400 != -1: armed');
  assert.equal(w.step(2, 0, { on: false }).expired, null, 'off: no check');
  assert.deepEqual(w.step(2, 0, { on: true }).expired, { idx: 2, script: 7 }, 'the raw-clock elapsed >= 400: expires at the FIRST on-check');
  assert.deepEqual(w.loadData(null, 0), { loaded: false, slots: [] });
  assert.equal(w.armed(0), false, 'a null carry (the all -1 payload) clears every slot');
  const bad = w.loadData({ remainingMs: [1, 2] }, 0);
  assert.match(bad.refusal, /^rop6-timer-load-bad-payload/, 'a malformed carry refuses by name, never throws');
  assert.equal([0, 1, 2].some((i) => w.armed(i)), false, '... with every slot clear');
});

test('timer: StartTimer re-arms a STALE slot as a fresh paused countdown — it rewrites total/initial/start/banked (@0x1b2e1e/@0x1b2e2e/@0x1b2e5a/@0x1b2e74) and pauses (@0x1b2e8e/@0x1b2e98): 304 counted ticks for 10 s, 910 for 30 s, not the 9 appear ticks + 1', () => {
  // slot 0 saved 16.5 s after an answered timed choice (SelectAns @0x1b5760 / InitSelect
  // @0x1b570c never touch slot 0, so it ran on unchecked): remaining -6,500 -> loads STALE
  const t = createRoP6EventTimer();
  assert.deepEqual(t.loadData({ initialMs: [10000, -1, -1], remainingMs: [-6500, -1, -1], show: [1, 0, 0], script: [3, -1, -1] }, 0).slots, [{ idx: 0, sec: -6, stale: true }]);
  assert.equal(t.view(0, 0).stale, true);
  // the next timed op100 -> SetSelectStart -> StartTimer(0, 10, default 3, 1) @0x1b4e2e at tick 100
  assert.deepEqual(t.start(0, 10, 3, true, 100), { started: true });
  const v = t.view(0, 100);
  assert.deepEqual({ stale: v.stale, paused: v.paused, totalMs: v.totalMs, initialMs: v.initialMs, elapsedMs: v.elapsedMs, phase: v.phase },
    { stale: false, paused: true, totalMs: 10000, initialMs: 10000, elapsedMs: 0, phase: 'appear' }, 'a fresh countdown, PAUSED, with the appear motion');
  t.pause(0, false, 100); // DrawSelectAns PauseTimer(0,0) @0x1b3ce4 (the rows draw)
  let counted = 0;
  let expired = null;
  for (let k = 101; k < 2000 && !expired; k += 1) { counted += 1; expired = t.step(0, k, { on: true, draw: true }).expired; }
  assert.equal(counted, Math.ceil(10000 / ROP6_TIMER_TICK_MS), '304 counted ticks (the 9 appear ticks run inside them), as for a never-saved slot');
  assert.deepEqual(expired, { idx: 0, script: 3 });
  // slot 2 the same: 400 ms saved -> STALE; op213 re-arms 30 s before the first on-check
  const u = createRoP6EventTimer();
  assert.deepEqual(u.loadData({ initialMs: [-1, -1, 30000], remainingMs: [-1, -1, 400], show: [0, 0, 1], script: [-1, -1, 89008] }, 0).slots, [{ idx: 2, sec: 0, stale: true }]);
  u.start(2, 30, 89008, true, 10); // op213 StartTimer(2, 30 s, 89008, show) @0x19b110
  u.pauseGame(false, 10); // the HUD's first draw @0x1af7a2
  let n2 = 0;
  let e2 = null;
  for (let k = 11; k < 3000 && !e2; k += 1) { n2 += 1; e2 = u.step(2, k, { on: true, draw: true }).expired; }
  assert.equal(n2, Math.ceil(30000 / ROP6_TIMER_TICK_MS), '910 counted ticks = 30,030 ms');
  assert.deepEqual(e2, { idx: 2, script: 89008 });
});

test('timer: a STALE select slot on the continue lane — 217002 (10 s, default 3) answered in time, saved 16.5 s later (remaining -6,500), continued: the next timed choice runs its full 10 s (305 ticks, like a fresh loop), not 10', async () => {
  const b = await boot();
  const timeoutTicks = (loop) => {
    let n = 0;
    while (n < 2000 && !loop.timerState().fired) { loop.tick(); n += 1; }
    return n;
  };
  // control: a fresh loop, 217002 waited out
  const control = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  control.loadDefOffset(217000, false);
  control.startBlock(217002);
  assert.equal(drive(control).choice, true, 'the timed choice opens');
  const want = timeoutTicks(control);
  assert.equal(want, Math.ceil(10000 / ROP6_TIMER_TICK_MS) + 1, '304 counted open frames (+1: the frame-C pass runs at the top of tick C+1)');
  // A: the player answers at 3.3 s and plays on; slot 0 keeps running unchecked (SelectAns
  // @0x1b5760 -> RunEventScript @0x1b5790 pauses slots 1/2 only, then InitSelect @0x1b570c)
  const storage = memStorage();
  const A = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  A.loadDefOffset(217000, false);
  A.startBlock(217002);
  assert.equal(drive(A).choice, true);
  for (let i = 0; i < 100; i += 1) A.tick();
  assert.equal(A.answerChoice(0).refusal ?? null, null, 'answered in time');
  for (let i = 0; i < 400; i += 1) {
    const r = A.tick();
    const w = r.waits || [];
    if (w.includes('text')) A.advanceText();
    else if (w.includes('itempop')) A.closePopup();
    else if (w.includes('printpopup')) A.resolvePrintPopup();
    if (A.status === 'done') A.timerHudDraw();
  }
  assert.equal(A.timerState().fired, null, 'the answered choice never times out');
  assert.equal(A.autosave().saved, true);
  const pos = savedPosition(storage);
  assert.deepEqual(pos.timer, { initialMs: [10000, -1, -1], remainingMs: [-6500, -1, -1], show: [1, 0, 0], script: [3, -1, -1] },
    'SaveTimerData: remaining = total - banked = 10,000 - 16,500 (slot 0 ran on after the answer)');
  // B: the continue lane on a fresh page (ctor InitTimer(-1), then LoadTimerData): slot 0 loads STALE
  const B = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  assert.deepEqual(B.timerLoad(pos.timer), { loaded: true, slots: [{ idx: 0, sec: -6, stale: true }] }, '-6,500 ms -> -6 s: StartTimer returns @0x1b2dd2, the slot keeps the memcpyd total');
  B.loadDefOffset(217000, false);
  B.startBlock(217002);
  assert.equal(drive(B).choice, true, 'the next timed choice opens');
  const s0 = B.timerState().slots[0];
  assert.equal(timeoutTicks(B), want, `the full 10 s: ${want} ticks, as on a fresh loop`);
  assert.deepEqual({ stale: s0.stale, totalMs: s0.totalMs }, { stale: false, totalMs: 10000 }, 'SetSelectStart -> StartTimer(0, 10, 3, 1) @0x1b4e2e re-armed it fresh');
  B.tick();
  assert.deepEqual(B.crossState().path, ['select-timeout:217003'], 'then the default branch 3 + band 217000');
});

test('timer: the carry — an op114 autosave INSIDE a running countdown (340046 armed, 100 HUD ticks, then 340035 saves) restores it on the continue lane: paused, whole seconds, the HUD resumes it, 340015 fires', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.loadDefOffset(0, false);
  loop.startBlock(340046); // op213 StartTimer(2, 10 s, 340015, show)
  assert.equal(drive(loop).r.status, 'done');
  assert.equal(loop.timerHudDraw().resumed, true);
  for (let i = 0; i < 100; i += 1) { loop.tick(); loop.timerHudDraw(); }
  assert.equal(loop.timerState().slots[2].remainingMs, 10000 - 100 * ROP6_TIMER_TICK_MS);
  // The player's next scene: 340035 (no timer op; op114 near its end). Its
  // start pauses the countdown (RunEventScript @0x1c8fa8 — the merge-pop
  // close's RunEventScript([0x4b4],0) @0x1aa29a for a host-named scene).
  loop.startBlock(340035);
  assert.equal(loop.timerState().slots[2].paused, true, 'the scene start paused the countdown');
  assert.equal(drive(loop).r.status, 'done');
  assert.equal(loop.lastSave?.saved, true, 'op114 wrote the save');
  const pos = savedPosition(storage);
  assert.equal(pos.block, 340035);
  assert.deepEqual(pos.timer, { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 6700], show: [0, 0, 1], script: [-1, -1, 340015] },
    'SaveTimerData inside SaveDData @0x1eff68: remaining = 10,000 - 3,300');
  // the continue lane on a fresh page: the ctor's InitTimer(-1), then LoadTimerData
  const again = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  again.loadDefOffset(0, false);
  assert.deepEqual(again.timerLoad(pos.timer), { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] });
  again.startBlock(pos.block);
  assert.equal(drive(again).r.status, 'done');
  for (let i = 0; i < 50; i += 1) again.tick();
  const idle = again.timerState().slots[2];
  assert.deepEqual({ paused: idle.paused, elapsedMs: idle.elapsedMs, totalMs: idle.totalMs, phase: idle.phase }, { paused: true, elapsedMs: 0, totalMs: 6000, phase: 'appear' },
    'restored PAUSED with its whole seconds; no HUD = no time');
  assert.equal(again.timerHudDraw().resumed, true, 'the HUD resumes it (@0x1af7a2)');
  let n = 0;
  let fired = null;
  for (; n < 400 && !fired; n += 1) { again.tick(); fired = again.timerState().fired; if (!fired) again.timerHudDraw(); }
  assert.equal(n, Math.ceil(6000 / ROP6_TIMER_TICK_MS) + 1, '182 counted ticks (+1: checked at the top of the next tick); the 9 appear ticks run inside them');
  assert.deepEqual(again.crossState().path, ['timer:2:340015'], 'the restored countdown fires RAW');
  // loadManual (the dead Load button's host verb) rides the same carry
  const lm = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const r = lm.loadManual({ confirm: true });
  assert.equal(r.installed, true);
  assert.deepEqual(r.timer, { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] }, 'LoadDData @0x1f0378 -> LoadTimerData');
  // a save with nothing armed carries no `timer` key (every other save blob is unchanged)
  const plainStorage = memStorage();
  const plain = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: plainStorage });
  plain.startBlock(2009);
  plain.tick();
  assert.equal(plain.autosave().saved, true);
  assert.equal('timer' in savedPosition(plainStorage), false);
});
