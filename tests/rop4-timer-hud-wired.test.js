/** RoP4 in-game stopwatch HUD WIRED — model + paint + VM tick + zero handoff.
 *
 * Owns: this file. Reads (never writes): src/game/rop4/timer4.js,
 * src/render/rop4/timerhud.js, src/render/rop4/effect-sprites.js,
 * src/game/rop4/vm-rop4.js, public/assets4/{defs,images}/**, the analysis
 * manifest. No git, no browser, no image opened (dims/ids/counts only).
 *
 * The read-only audit `tests/rop4-timer-hud-faithful.test.js` pins the native
 * words (draw @0x92214, anchors @0x923c4/@0x924e0, 8 blits, divisors, wall
 * clock @0x97f68, zero handoff @0x921d8). This file proves the BUILD: the
 * model formats by the native divisors, the paint lands the sprite at
 * (W/2-48, 1) and 8 glyph clips from (W/2-46, 6) with the +7 nudges, the VM
 * tick decrements from an INJECTED clock (not per op) and fires
 * CheckAndDoEvent(-1, 3) once then tears the HUD down.
 *
 * ASSET CORRECTION (verified, not assumed): the native asset id IS the
 * `df<id>_<sub>` name (loader @0x73eec formats "/d"+"f"+id+"_"+sub) — proven
 * by the digit strip (id 2120 -> `df2120_0`, the 108x14 4bpp 12-column strip;
 * VFS index 2120 = `df927_0` is an 8x10/14x11 pair, not a strip). So sprite
 * 2133 is `df2133_0` (198 B, 3 actions, parses exact-EOF; the audit's
 * "df939_0" is VFS index 2133 and does NOT parse as a def) and the HUD frame
 * image (base 0x847) is `df2119_0` (the staged "timeron" shell), not
 * `df926_0`. Both `df2119_0` and `df2120_0` are already served.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ROP4_TIMER4,
  startTimer4,
  remainingMs,
  expired,
  formatMMSSCC,
  timer4GlyphColumns,
} from '../src/game/rop4/timer4.js';
import {
  ROP4_TIMER_HUD,
  buildRoP4TimerHud,
  paintRoP4TimerHud,
  timerHudText,
} from '../src/render/rop4/timerhud.js';
import { compositeTimerHudPostRender } from '../src/render/rop4/effect-sprites.js';
import { loadRoP4SpriteDef, parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { expandStagedChild } from '../src/render/rop4/images.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const analysis = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

const fetchJson = async (url) => {
  assert.ok(url.startsWith('/assets4/'), `loader asked outside the pack: ${url}`);
  const p = path.join(ROOT, 'public', url.slice(1));
  assert.ok(fs.existsSync(p), `staged file absent for ${url}`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};
const stagedChildRaster = (asset, index) => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', `${asset}.json`), 'utf8'));
  const child = doc.children[index];
  assert.ok(child, `${asset} has child ${index}`);
  return { w: child.w, h: child.h, rgba: expandStagedChild(child) };
};
const countOpaque = (rgba, n) => {
  let k = 0;
  for (let i = 0; i < n; i += 1) if (rgba[i * 4 + 3] > 127) k += 1;
  return k;
};

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}
function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/* ---------------- 1. staging + asset identity ---------------- */

test('rop4 timer-hud: sprite def df2133_0 staged byte-verified + exact-EOF (the 36-range and qte extra pins stand)', async () => {
  const { def, bytes, record } = await loadRoP4SpriteDef(fetchJson, 'df2133_0');
  const rec = byName.get('df2133_0');
  assert.ok(rec, 'df2133_0 in the analysis manifest');
  assert.equal(bytes.length, rec.size, 'payload size == manifest size');
  assert.equal(bytes.length, 198, 'df2133_0 is 198 raw bytes');
  assert.equal(sha256(bytes), rec.sha256, 'payload sha256 == manifest sha256');
  assert.deepEqual(record, { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 }, 'record provenance');
  assert.equal(def.consumed, bytes.length, 'exact-EOF');
  assert.equal(def.exactEof, true, 'exactEof flag');
  assert.equal(def.actionCount, 3, 'three actions');
  assert.deepEqual([...def.relImages], [0], 'one relative image (base = the passed id)');
  // The def pins nothing (no pointer to paint); the sprite paint uses its
  // anchor words. The staged manifest records the proof.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'defs', 'manifest.json'), 'utf8'));
  assert.equal(manifest.count, 36, 'the 36-range census never moved');
  assert.equal(manifest.exactEof, '36/36', '36-range exact-EOF intact');
  assert.equal(manifest.totalRawBytes, 107809, '36-range raw bytes intact');
  assert.deepEqual(manifest.extra.ids, [2180], 'the qte extra section never moved');
  assert.equal(manifest.extra.count, 1, 'qte extra count intact');
  assert.deepEqual(manifest.timerSprite.ids, [2133], 'timer def staged in its own section');
  assert.equal(manifest.timerSprite.count, 1, 'timer def count 1');
  assert.equal(manifest.timerSprite.totalRawBytes, 198, 'timer def raw bytes 198');
  assert.equal(manifest.timerSprite.exactEof, '1/1', 'timer def exact-EOF 1/1');
  // df939_0 (VFS index 2133) is NOT a sprite-def: the loader formats the
  // df-name from the id, so the "df939_0" audit name was a VFS-index slip.
  const rec939 = byName.get('df939_0');
  const raw939 = new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec939.index).padStart(4, '0')}-${rec939.hash}.bin`)));
  // NATIVE CORRECTION (tests/rop4-parity-resources.test.js): df939_0 IS a
  // valid sprite-def (colAni def 938+1, flag byte 0xf0: SP_LoadSprite @0xcaad0
  // consumes all 33 bytes incl. the hi-flag per-sequence trailers); the old
  // "does not parse" assertion pinned a parser that ignored those trailers.
  // The slip is still proven: df939_0 is a different record than def 2133.
  assert.notEqual(rec939.sha256, rec.sha256, 'df939_0 is not the bytes of def 2133 (different record)');
  assert.notEqual(raw939.length, bytes.length, 'df939_0 is not the 198-byte def 2133');
});

test('rop4 timer-hud: the staged frame + strip rasters decode with content (ids verified against the native bases)', () => {
  // Strip: id 0x848 = 2120 -> df2120_0, the 12-column 108x14 digit strip.
  const strip = stagedChildRaster('df2120_0', 0);
  assert.deepEqual({ w: strip.w, h: strip.h }, { w: 108, h: 14 }, 'df2120_0 child 0 is 108x14');
  assert.ok(countOpaque(strip.rgba, strip.w * strip.h) > 0, 'the strip renders content');
  // Frame: id 0x847 = 2119 -> df2119_0 (the staged "timeron" shell), NOT df926_0.
  const frame = stagedChildRaster('df2119_0', 0);
  assert.equal(frame.w, 93, 'df2119_0 child 0 width');
  assert.equal(frame.h, 24, 'df2119_0 child 0 height');
  assert.ok(countOpaque(frame.rgba, frame.w * frame.h) > 0, 'the frame renders content');
});

/* ---------------- 2. format: native divisors + truncations ---------------- */

test('rop4 timer-hud: formatMMSSCC by the native divisors (edge 59.99 s, 1 h) and the 8 glyph columns', () => {
  assert.equal(ROP4_TIMER4.hourMs, 3600000, 'hour divisor 0x36ee80');
  assert.equal(ROP4_TIMER4.minuteMs, 60000, 'minute divisor 0xea60');
  assert.equal(ROP4_TIMER4.secondMs, 1000, 'second divisor 0x3e8');
  assert.equal(ROP4_TIMER4.csDiv, 10, 'centisecond divisor 0xa');
  assert.equal(formatMMSSCC(0), '00:00.00');
  assert.equal(formatMMSSCC(1), '00:00.00', '1 ms truncates to 0 cs');
  assert.equal(formatMMSSCC(10), '00:00.01');
  assert.equal(formatMMSSCC(990), '00:00.99');
  assert.equal(formatMMSSCC(1000), '00:01.00');
  assert.equal(formatMMSSCC(59990), '00:59.99', 'edge 59.99 s');
  assert.equal(formatMMSSCC(60000), '01:00.00');
  assert.equal(formatMMSSCC(3661000), '01:01.00');
  // Exactly 1 h strips the hour (the native computes the hour quotient ONLY to
  // subtract it — it is never displayed), so it reads 00:00.00.
  assert.equal(formatMMSSCC(3600000), '00:00.00', 'edge 1 h: the hour is stripped, never shown');
  assert.equal(formatMMSSCC(-5000), '00:00.00', 'negative clamps to 0 (the display arm)');
  assert.equal(timerHudText(12345), '00:12.34');
  assert.deepEqual(timer4GlyphColumns(12345), [0, 0, ROP4_TIMER4.colonColumn, 1, 2, ROP4_TIMER4.dotColumn, 3, 4],
    'MM tens, MM ones, colon, SS tens, SS ones, dot, CC tens, CC ones');
});

/* ---------------- 3. model arm/remain/expire ---------------- */

test('rop4 timer-hud: the model decrements from the injected clock (a state fold, never per op)', () => {
  const t = { accMs: 0, baseMs: 0, runFlag: 0, durSs: 0, expiryEvt: 0 };
  startTimer4(t, 20000, 1000);
  assert.deepEqual(t, { accMs: 20000, baseMs: 1000, runFlag: 1, durSs: -1, expiryEvt: 0 },
    'arm: acc=20000, base=arm stamp, run=1, TimerOff pattern');
  assert.equal(remainingMs(t, 1000), 20000, 'at the arm instant: the full duration');
  assert.equal(remainingMs(t, 11000), 10000, '10 s later: 10 s left');
  assert.equal(remainingMs(t, 21000), 0, 'at expiry: 0');
  assert.equal(remainingMs(t, 21500), -500, 'spent: signed (the paint clamps)');
  assert.equal(expired(t, 20500), false, 'not expired while positive');
  assert.equal(expired(t, 21000), true, 'expired at zero');
  assert.equal(expired(t, 21500), true, 'expired past zero');
  // runFlag 0 is the paused/static arm: expired() is false regardless.
  t.runFlag = 0;
  assert.equal(expired(t, 99000), false, 'a stopped timer never expires');
});

/* ---------------- 4. plan: anchors, cells, nudges, sizes, gates ---------------- */

test('rop4 timer-hud: plan anchors the sprite + 8 glyphs; 800x480 shifts every box by exactly (+200,+120)', () => {
  const a = buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 12345, show: 1, run: 1, stripW: 108, stripH: 14 });
  assert.equal(a.visible, true);
  assert.deepEqual({ ...a.sprite }, { x: 152, y: 1 }, 'sprite at (W/2-48, 1)');
  assert.deepEqual({ baseX: a.baseX, baseY: a.baseY }, { baseX: 154, baseY: 6 }, 'digits base at (W/2-46, 6)');
  assert.equal(a.cellW, 9, 'cell = floor(108/12)');
  assert.equal(a.text, '00:12.34');
  // Exact column x from the native formula base_x + k*cell + nudge.
  assert.deepEqual(a.glyphs.map((g) => g.x), [154, 163, 172, 179, 188, 197, 204, 213],
    'the pinned column x sequence (the +7 nudges after the colon and the dot)');
  assert.deepEqual(a.glyphs.map((g) => g.y), new Array(8).fill(6), 'every glyph sits at base_y');
  assert.deepEqual(a.glyphs.map((g) => g.column), [0, 0, 10, 1, 2, 11, 3, 4], 'source columns MM:SS.CC');
  // The +7 nudges: g3 jumps only +7 past the colon's cell (not +cell), g6 +7 past the dot's cell.
  assert.equal(a.glyphs[3].x - a.glyphs[2].x, 7, 'after the colon: +7 nudge (@0x92658)');
  assert.equal(a.glyphs[3].x - (a.baseX + 3 * a.cellW), -2, 'g3 = base + 2*cell + 7 (not 3*cell)');
  assert.equal(a.glyphs[6].x - a.glyphs[5].x, 7, 'after the dot: +7 nudge (@0x92778)');
  assert.equal(a.glyphs[6].x, a.baseX + 4 * a.cellW + 14, 'g6 = base + 4*cell + 14');
  assert.equal(a.glyphs[7].x, a.baseX + 5 * a.cellW + 14, 'g7 = base + 5*cell + 14');

  const b = buildRoP4TimerHud({ w: 800, h: 480, remainingMs: 12345, show: 1, run: 1, stripW: 108, stripH: 14 });
  assert.deepEqual({ ...b.sprite }, { x: 352, y: 121 }, 'the sprite shifts by (+200,+120)');
  assert.equal(b.baseX - a.baseX, 200, 'glyph boxes shift +200 in x');
  assert.equal(b.baseY - a.baseY, 120, 'glyph boxes shift +120 in y');
  for (let i = 0; i < 8; i += 1) {
    assert.equal(b.glyphs[i].x - a.glyphs[i].x, 200, `glyph ${i} x shifts +200`);
    assert.equal(b.glyphs[i].y - a.glyphs[i].y, 120, `glyph ${i} y shifts +120`);
  }
});

test('rop4 timer-hud: the plan is hidden when show == 0 or run == 0, and never bakes the strip', () => {
  for (const p of [
    { w: 400, h: 240, remainingMs: 5000, show: 0, run: 1 },
    { w: 400, h: 240, remainingMs: 5000, show: 1, run: 0 },
    { w: 400, h: 240, remainingMs: 5000, show: 0, run: 0 },
  ]) {
    const plan = buildRoP4TimerHud(p); // no stripW required while hidden
    assert.equal(plan.visible, false, `hidden for show=${p.show} run=${p.run}`);
    assert.deepEqual(plan.glyphs, [], 'no glyph ops');
    assert.equal(plan.sprite, null, 'no sprite');
  }
  // Visible with no live strip geometry fails closed (never a baked 108/14).
  assert.throws(() => buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 5000, show: 1, run: 1 }),
    /stripW .*never bake 108/, 'missing live stripW names the word');
  assert.throws(() => buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 5000, show: 1, run: 1, stripW: 108 }),
    /stripH .*never bake 14/, 'missing live stripH names the word');
});

/* ---------------- 5. paint ---------------- */

test('rop4 timer-hud: paint writes the frame + 8 glyph columns with content; hidden/blank scores 0', () => {
  const frame = stagedChildRaster('df2119_0', 0);
  const strip = stagedChildRaster('df2120_0', 0);
  const blank = () => ({ width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) });
  const target = blank();
  const plan = buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 12345, show: 1, run: 1, stripW: strip.w, stripH: strip.h });
  const receipt = paintRoP4TimerHud(target, plan, { frame, strip });
  assert.ok(receipt.painted > 0, `painted ${receipt.painted} pixels`);
  assert.deepEqual({ ...receipt.sprite }, { x: 152, y: 1 }, 'frame blitted at the anchor');
  assert.equal(receipt.glyphs.length, 8, '8 glyph clips');
  assert.ok(receipt.glyphs.every((g) => g.wrote > 0), 'every glyph column wrote pixels');
  // Every glyph's box is non-empty and distinct.
  assert.deepEqual(receipt.glyphs.map((g) => g.x), plan.glyphs.map((g) => g.x));
  // Hidden plan: 0 painted on a blank canvas.
  const hidden = buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 0, show: 0, run: 1 });
  assert.equal(paintRoP4TimerHud(blank(), hidden, { frame, strip }).painted, 0, 'hidden plan scores 0');
  // The PostRender seam (effect-sprites) is the same paint.
  const seamWords = { w: 400, h: 240, remainingMs: 12345, show: 1, run: 1, stripW: strip.w, stripH: strip.h, assets: { frame, strip } };
  const seam = compositeTimerHudPostRender(blank(), seamWords);
  assert.equal(seam.visible, true);
  assert.equal(seam.receipt.painted, paintRoP4TimerHud(blank(),
    buildRoP4TimerHud(seamWords), { frame, strip }).painted, 'seam paints identically');
});

/* ---------------- 6. VM tick + zero handoff ---------------- */

test('rop4 timer-hud: the VM tick decrements from the injected clock (not per op) and fires event 3 once, tearing down', () => {
  const session = freshSession([synthMap(920, '2c140001')]); // op44: 20 s, show 1
  assert.equal(session.loadMap(920).wait, null, 'op44 continues');
  const t = session.game.insTimer4;
  assert.deepEqual(
    [t.accMs, t.runFlag, t.durSs, t.expiryEvt, session.timerShow4, session.game.timerLatch4],
    // [rop4-parity-saves] TimerOn @0x92964 calls TimerOff @0x92044 first, which stores
    // [gd+0x189c] := 0xff (`mvn r2,#0; strb @0x9206c`): the Unicorn vector
    // (clock-vectors.json 'arm-paused-then-run') records evt 255 after TimerOn, not 0.
    [20000, 1, -1, 0xff, 1, -1],
    'armed: acc 20000, run 1, TimerOff pattern, show 1, latch cleared',
  );
  // No clock injected yet: the timer is frozen (existing unit suites stay green).
  for (let i = 0; i < 30; i += 1) session.tick();
  assert.equal(session.effects.filter((e) => e.type === 'timerExpiry').length, 0, 'no clock => no expiry');
  // A live clock decrements at the read, frame by frame (never per opcode).
  // The first frame with a clock resumes the ARMED-PAUSED timer (native TimerOn arms
  // paused; `AllTimerPause(0)` @0x96850 stamps it at the first state-3 frame).
  session.tick(0);
  const before = t.accMs;
  assert.equal(remainingMs(t, 3000), 17000, 'remaining tracks the injected clock');
  session.tick(3000);
  assert.equal(t.accMs, before, 'the clock advances remaining, not accMs (state fold, not op)');
  session.tick(11000);
  assert.equal(remainingMs(t, 11000), 9000, 'still counting at 11 s');
  assert.equal(session.snapshot().wait, null);
  // Spy the deferred dynamic dispatch.
  const dispatched = [];
  const orig = session.dispatchDynamicEvent.bind(session);
  session.dispatchDynamicEvent = (trigger, eventId) => { dispatched.push([trigger, eventId]); return orig(trigger, eventId); };
  // At 20 s the handoff runs: teardown + deferred CheckAndDoEvent(-1, 3).
  session.tick(20000);
  assert.equal(session.effects.filter((e) => e.type === 'timerExpiry').length, 1, 'exactly one timerExpiry');
  assert.deepEqual(
    [t.accMs, t.runFlag, t.durSs, t.expiryEvt, session.timerShow4, session.game.timerLatch4],
    [0, 0, -1, 0xff, 0, 3],
    'TimerOff teardown: acc 0, run 0, durSs -1, expiryEvt 0xff, show 0, latch = event 3',
  );
  assert.equal(session.rop4PendingGoto, 3, 'the handoff defers CheckAndDoEvent(-1, 3)');
  // The next tick fires it exactly once.
  session.tick(20100);
  assert.deepEqual(dispatched, [[255, 3]], 'CheckAndDoEvent(-1, 3) fired once');
  assert.equal(session.rop4PendingGoto, null, 'pending cleared');
  // Further frames never re-fire.
  session.tick(20200);
  session.tick(30000);
  assert.equal(session.effects.filter((e) => e.type === 'timerExpiry').length, 1, 'the latch keeps it to once');
  assert.deepEqual(dispatched, [[255, 3]], 'no second dispatch');
});

test('rop4 timer-hud: a fresh op44 arm re-arms the handoff (latch cleared), and op44 stop hides the HUD', () => {
  const session = freshSession([synthMap(921, '2c140001')]);
  session.loadMap(921);
  session.tick(0); // first state-3 frame resumes the armed-paused timer (AllTimerPause(0) @0x96850)
  session.tick(21000); // expire + tear down
  assert.equal(session.game.timerLatch4, 3, 'fired');
  session.tick(21100); // flush the deferred dispatch so the room is idle again
  session.loadMap(921); // re-enter -> op44 runs again
  assert.equal(session.game.insTimer4.accMs, 20000, 're-armed');
  assert.equal(session.game.timerLatch4, -1, 'latch cleared by the fresh arm');
  assert.equal(session.timerShow4, 1, 'show re-armed');
  // op44 value 0 = the live stop arm (TimerOff) -> HUD hidden.
  const stop = freshSession([synthMap(922, '2c000000')]);
  stop.loadMap(922);
  stop.game.insTimer4.accMs = 5000;
  stop.timerShow4 = 1;
  stop.loadMap(922);
  assert.equal(stop.timerShow4, 0, 'stop arm hides the HUD');
  // [rop4-parity-saves] the op44 stop arm is `b TimerOff @0x888a0`; TimerOff @0x92044 runs
  // TimerInit @0x9147c first (`strd 0,0,[gd+0x18a0]` @0x91498 zeroes the limit, + stamp,
  // elapsed, show, pause). The old pin ("leaves acc alone") was non-native.
  assert.equal(stop.game.insTimer4.accMs, 0, 'the stop arm is the FULL TimerOff: the limit is zeroed');
});