/** RoP4 gameover resolution + ending presentation (gameover job).
 *
 * Reverses and wires the two named product gaps:
 * - `resolveGameOver` was a halt ("kinds unaudited") and is now the mapped
 *   host verb: model the `FreeGameOver @0x809a0` release (busy `+0x141` :=
 *   `0xFF` `@0x809b8` = the `TickMovie` case-26 `@0x870c0` release, column
 *   `+0x143` cleared `@0x809bc`) and resume the SAME chunk, so the scripted
 *   op111 unlock runs live (the RoP3 `resolveCredits` shape — same-chunk
 *   tail — NOT RoP3's `enterMap` reload, NOT a verdict dispatch).
 * - reaching an ending SHOWS it: the boot drain constructs the committed
 *   `RoP4EndingScreen` and drives it to the quicksave prompt automatically
 *   (overlay copy + display unlock + trailing text); the continue is the
 *   explicit `dismissEndingQuicksave` verb. The screen contract is consumed
 *   unchanged (no edit under `src/render/`).
 *
 * Address-per-semantic reversal (all verified against
 * `.analysis/rop4/native/libroomofprey4.arm32`, VA == file offset):
 * - op26 body `@0x8b1fc` -> `bl LoadGameOver @0x80f6c` at `@0x8b208`: the
 *   SOLE `bl` caller binary-wide (whole-image scan), argless (width 0).
 * - `LoadGameOver @0x80f6c` takes NO kind: r0 is the EventMgr only, the
 *   sprite binding is fixed immediates (def `0x5ff` `@0x80f84/90`, image
 *   `0x5db` `@0x80f88/98`, `SP_LoadSpriteRes @0xcb094` `@0x80f9c` into
 *   `+0x144`), column `+0x143` := 0 (`@0x80fa8`), tail `b @0x809d8`
 *   (`@0x80fb0`) with mode r1 = 0 (`@0x80fa0`) -> frame `+0x184` := 0
 *   (`@0x809e0`), busy `+0x141` := 0 (`@0x809e4`), return (`@0x809e8`,
 *   0 != 2). The mode-2 immediate-free arm (`b @0x809a0 @0x809ec`) is
 *   unreachable from LoadGameOver. RoP2's `interp+0x45e` / `%100` quotient
 *   routing is gone. So the "kinds at @0x80f6c" are a singleton: the verb
 *   takes no argument, and the pending id stays null.
 * - `+0x141` has exactly TWO writers binary-wide: the mode store `@0x809e4`
 *   and `FreeGameOver`'s `0xFF` store `@0x809b8`. Two readers: `DrawGameOver`
 *   head (`ldrb @0x81868`) and the `@0x8a488` per-frame pump gate (skipped
 *   while `+0x7c5` set — skipping never auto-releases here).
 * - Hold: `TickMovie` case 26 `@0x870c0` (`ldrb @0x870c0; cmp #0xff
 *   @0x870c4; bne HOLD`).
 * - Pump: `DrawGameOver @0x81864` paints column `+0x143` (`ldrb @0x81888`),
 *   bumps frame (`strb @0x81904`), compares against `SP_GetMaxFrame
 *   @0xc993c` (`bl @0x81914`), rolls the column (`@0x81920-938`), and tails
 *   to `FreeGameOver` past column 3 (`b @0x809a0 @0x8196c`, second entry
 *   `@0x819a4`); per-column frame bounds are pinned in
 *   `tests/fixtures/rop4-endingscreen/gameover-columns.json`
 *   (`maxFrames [6,15,39,4]`).
 * - Continue: every death chunk scripts op111 next (`[..., 26, 111(id), 72,
 *   72, 42(1)]`); op111 `@0x8b770` -> `SetSwitchEndOn @0x93020` ->
 *   `SetSwitchEnd @0x92f7c` (guard `@0x92f84`, maxId 39) -> `ChangeFrame
 *   (2,0xd) @0x97bc8` quicksave tail. No overlay/credits/gallery on op111.
 * - Credits are op43 ONLY (`LoadStaff @0x83630`, `TickMovie` 43 `@0x870b0`
 *   hold `[+0x77c] != 0`; 2 corpus sites); only ending 35 pairs the roll
 *   with its own unlock (`bank:455:F0`). The auto path never sets
 *   `creditsInChunk` (op43 walls), and the screen contract throws a
 *   non-35 pairing — both pinned below.
 *
 * No image is ever opened here (ids, effects, state writes only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { getSwitchEnd } from '../src/game/profile.js';
import { ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';
import {
  RoP4EndingScreen,
  advanceGameOver,
  creditsReachable,
  createUnlockState,
  ROP4_CREDITS_PAIRED_ID,
  ROP4_GAMEOVER_DEF_ASSET,
  ROP4_GAMEOVER_IMG_ASSET,
  ROP4_GAMEOVER_MAX_COLUMN,
  ROP4_LOAD_GAMEOVER_ADDR,
  ROP4_DRAW_GAMEOVER_ADDR,
  ROP4_FREE_GAMEOVER_ADDR,
  ROP4_GAMEOVER_RELEASED,
} from '../src/render/rop4/endingscreen.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const COLUMNS = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-endingscreen', 'gameover-columns.json'), 'utf8'),
);

function synthMap(id, funcHex, condHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map(),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 gameover: op26 parks the typed wait with the audited hold cells armed', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[26], 0, 'op26 is argless (no kind operand exists)');
  const session = freshSession([synthMap(91, '1a', '00')]);
  const snap = session.loadMap(91);
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null });
  assert.equal(session.effects.filter((e) => e.type === 'gameover').length, 1);
  // `LoadGameOver @0x80f6c` writes mirrored here: column +0x143 := 0
  // (@0x80fa8), frame +0x184 := 0 (@0x809e0), busy +0x141 := mode 0 (@0x809e4).
  assert.deepEqual(session.gameoverHold, { column: 0, frame: 0, busy: 0x00 });
});

test('rop4 gameover: resolveGameOver fails closed outside the hold', () => {
  const idle = freshSession([synthMap(92, '11', '00')]);
  idle.loadMap(92);
  idle.tick();
  assert.equal(idle.snapshot().wait, null);
  assert.throws(() => idle.resolveGameOver(), /not waiting for game over/);
  const parked = freshSession([synthMap(93, '1a', '00')]);
  parked.loadMap(93);
  parked.pendingRequest = { type: 'route', id: 0 };
  assert.throws(() => parked.resolveGameOver(), /not waiting for game over/);
});

test('rop4 gameover: resolveGameOver models FreeGameOver and resumes the same chunk into op111', () => {
  // Synth death shape `[26, 111(7)]`: op26 `1a`, op111[7] `6f07`.
  const session = freshSession([synthMap(94, '1a6f07', '00')]);
  const parked = session.loadMap(94);
  assert.equal(parked.wait, 'gameover');
  const mark = session.effects.length;
  const out = session.resolveGameOver();
  // Release models `FreeGameOver @0x809a0`: busy +0x141 := 0xFF (@0x809b8 =
  // the TickMovie-26 @0x870c0 release), column +0x143 cleared (@0x809bc).
  assert.deepEqual(session.gameoverHold, { column: 0, frame: 0, busy: ROP4_GAMEOVER_RELEASED });
  const fresh = session.effects.slice(mark);
  assert.deepEqual(
    fresh.map((e) => e.type),
    ['gameoverResolve', 'ending', 'profileSave', 'quicksavePrompt'],
    'the same chunk resumes: release, then the scripted op111 unlock + quicksave tail',
  );
  assert.equal(fresh[0].via, 'FreeGameOver');
  assert.deepEqual([fresh[1].endingId, fresh[1].unlocked, fresh[1].isNew], [7, true, true]);
  // 11-byte 2-bit MSB bank: id 7 -> byte 1, shift 0 -> 0x01, neighbours clean.
  assert.deepEqual(session.profile.endings, [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(session.evaluateCondition({ code: 5, operands: Uint8Array.from([7]), offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 5, operands: Uint8Array.from([6]), offset: 0 }, 0), false);
  // op111 yields one frame (`mov r5,#0`, TickMovie 111 -> DEFAULT @0x86d30).
  assert.equal(out.wait, 'yield');
  const idle = session.tick();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
});

test('rop4 gameover: no-kind finding — every death parks identically and the verb takes no argument', () => {
  assert.equal(RoP4GameSession.prototype.resolveGameOver.length, 0, 'resolveGameOver takes no kind/verdict');
  for (const id of [0, 19, 34]) {
    const hex = `1a6f${id.toString(16).padStart(2, '0')}`;
    const session = freshSession([synthMap(100 + id, hex, '00')]);
    session.loadMap(100 + id);
    assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null }, `death ${id} carries no id`);
    const out = session.resolveGameOver();
    const ending = session.effects.find((e) => e.type === 'ending');
    assert.equal(ending.endingId, id, `death ${id} unlocks its own scripted site`);
    assert.equal(out.wait, 'yield');
  }
});

test('rop4 gameover: the DrawGameOver column pump releases exactly past column 3', () => {
  assert.deepEqual(COLUMNS.actions.maxFrames, [6, 15, 39, 4]);
  assert.equal(ROP4_GAMEOVER_MAX_COLUMN, 3);
  let st = { column: 0, frame: 0 };
  let frames = 0;
  for (;;) {
    const rolled = advanceGameOver({ ...st, maxFrame: COLUMNS.actions.maxFrames[st.column] });
    frames += 1;
    if (frames > 1000) throw new Error('column pump did not release');
    if (rolled.released) {
      st = rolled;
      break;
    }
    st = rolled;
  }
  // (6+1) + (15+1) + (39+1) + (4+1) DrawGameOver calls: columns 0..3 then
  // the column>3 tail to FreeGameOver (@0x81960-968).
  assert.equal(frames, 7 + 16 + 40 + 5);
  assert.deepEqual(st, { column: 4, frame: 0, released: true });
});

test('rop4 gameover: effect order names the death shape the host presents', () => {
  const session = freshSession([synthMap(95, '1a6f05', '00')]);
  session.loadMap(95);
  session.resolveGameOver();
  const types = session.effects.map((e) => e.type);
  assert.ok(types.indexOf('gameover') < types.indexOf('ending'), 'gameover precedes the unlock (gameoverInChunk derivation)');
  assert.ok(types.indexOf('ending') < types.indexOf('quicksavePrompt'), 'the ChangeFrame(2,0xd) tail follows the unlock');
  assert.equal(types.filter((t) => t === 'gameover').length, 1, 'no duplicate overlay on the path');
});

test('rop4 gameover: credits stay confined to ending 35', () => {
  assert.equal(ROP4_CREDITS_PAIRED_ID, 35);
  assert.equal(creditsReachable(35, true), true, 'only the attested bank:455:F0 pairing reaches');
  assert.equal(creditsReachable(35, false), false);
  for (const id of [0, 1, 19, 34, 36, 39]) {
    assert.equal(creditsReachable(id, true), false, `ending ${id} never pairs op43 even in-chunk`);
  }
  const rows = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8')).endings;
  assert.equal(rows.length, 40);
  const screen = new RoP4EndingScreen({ endings: rows });
  assert.throws(
    () => screen.start({ endingId: 39, gameoverInChunk: false, creditsInChunk: true, trailingTexts: [] }),
    /only ending 35 pairs/,
    'the contract refuses a credits roll on every ending (RoP2 shape rejected)',
  );
  screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true, trailingTexts: [] });
  const roll = screen.runCredits();
  assert.deepEqual(
    { op: roll.op, load: roll.load, tickmovie: roll.tickmovie, busy: roll.busy },
    { op: 43, load: '0x83630', tickmovie: '0x870b0', busy: '[EventMgr+0x77c] != 0' },
    'the roll is LoadStaff @0x83630 held on +0x77c, never a generic sequence',
  );
  screen.unlock(createUnlockState());
  screen.completeText();
  screen.quicksave();
  assert.equal(screen.phase, 'quicksave');
});

test('rop4 gameover: gallery ending auto-presents through the boot drain', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  boot.session.loadMap(211);
  boot.syncSceneFromVm();
  const entered = boot.runToIdle({});
  assert.equal(entered.idle, true);
  assert.equal(entered.ending ?? null, null, 'entry carries no unlock, so nothing presents');
  boot.session.dispatchEvent(255, 5);
  const walked = boot.runToIdle({});
  boot.syncSceneFromVm();
  assert.equal(walked.wall, null);
  assert.equal(walked.idle, true);
  assert.equal(walked.ending?.id, 39);
  assert.equal(walked.ending?.gameoverInChunk, false, 'gallery ids carry no op26 predecessor');
  assert.equal(walked.ending?.phase, 'quicksave');
  assert.deepEqual(walked.ending?.prompt, { type: 'quicksavePrompt', endingId: 39, frame: [2, 0xd] });
  const copy = walked.ending?.copy;
  const row = boot.content.endings[39];
  assert.deepEqual(
    { title: copy.title, categoryLabel: copy.categoryLabel, dsc: copy.dsc, hint: copy.hint },
    { title: row.title, categoryLabel: row.categoryLabel, dsc: row.dsc, hint: row.hint },
    'the overlay copy carries the catalog row with no image column invented',
  );
  assert.equal(copy.imageColumn, null);
  assert.equal(boot.endingScreen?.phase, 'quicksave');
  const outcome = boot.dismissEndingQuicksave();
  assert.deepEqual(outcome, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 39 });
  assert.throws(() => boot.dismissEndingQuicksave(), /no quicksave modal shown|not complete|no presented ending/);
});

test('rop4 gameover: death route parks the id-independent overlay, resolves to op111 live, presents, continues', async () => {
  const { gainItem4, selectItem4 } = await import('../src/game/rop4/inventory4.js');
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  boot.enterScene(7);
  const entered = boot.runToIdle({});
  boot.syncSceneFromVm();
  assert.equal(entered.idle, true);
  assert.deepEqual(gainItem4(boot.session.game, 24), { slot: 0, stored: true });
  assert.deepEqual(selectItem4(boot.session.game, 24), { selected: true, item: 24 });
  boot.session.dispatchEvent(2, 6);
  const parked = boot.runToIdle({});
  boot.syncSceneFromVm();
  assert.equal(parked.parked, 'gameover', 'the run parks at op26 one step before its op111 site');
  assert.ok(boot.session.snapshot().queue.some((q) => q.id === 10), 'the park holds chunk F10 mid-run');
  // The ending id is unknowable at the park (op26 argless): the host shows
  // the id-independent LoadGameOver binding, never an invented copy.
  assert.deepEqual(parked.endingHold, {
    overlay: 'gameover',
    load: `0x${ROP4_LOAD_GAMEOVER_ADDR.toString(16)}`,
    draw: `0x${ROP4_DRAW_GAMEOVER_ADDR.toString(16)}`,
    free: `0x${ROP4_FREE_GAMEOVER_ADDR.toString(16)}`,
    hold: '[EventMgr+0x141] != 0xFF',
    defAsset: ROP4_GAMEOVER_DEF_ASSET,
    imgAsset: ROP4_GAMEOVER_IMG_ASSET,
  });
  assert.equal(boot.endingScreen, null, 'no id-specific screen starts before the unlock names its id');
  // The bonus claim: the death-shaped route reaches op111 LIVE.
  const resumed = boot.resolveGameover();
  boot.syncSceneFromVm();
  assert.equal(resumed.idle, true, 'the resumed chunk drains past the unlock to idle');
  assert.equal(resumed.mapId, 7);
  const endingFx = boot.session.effects.find((e) => e?.type === 'ending' && e?.endingId === 1);
  assert.deepEqual(
    endingFx ? { endingId: endingFx.endingId, unlocked: endingFx.unlocked, isNew: endingFx.isNew } : null,
    { endingId: 1, unlocked: true, isNew: true },
    'op111[1] fires a live unlocked ending effect past the resolved hold',
  );
  assert.equal(
    boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([1]), offset: 0 }, 0),
    true,
    'cond 5 @0x8bc88 reads the latch back',
  );
  assert.equal(resumed.ending?.id, 1);
  assert.equal(resumed.ending?.gameoverInChunk, true, 'the death shape presents through the gameover hold');
  assert.equal(resumed.ending?.phase, 'quicksave');
  const copy = resumed.ending?.copy;
  const row = boot.content.endings[1];
  assert.deepEqual(
    { title: copy.title, categoryLabel: copy.categoryLabel, dsc: copy.dsc, hint: copy.hint },
    { title: row.title, categoryLabel: row.categoryLabel, dsc: row.dsc, hint: row.hint },
  );
  const outcome = boot.dismissEndingQuicksave();
  assert.deepEqual(outcome, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 1 });
});

/* --- RoP4 gameover acknowledge surface (gameover job) ---
 * The canvas had no gameover branch: taps during the op26 hold fell to the
 * room-tap dispatch (event-busy throw, parked forever). The surface is pure
 * (`src/render/rop4/gameover.js`): fullscreen acknowledge in logical
 * 400x240 (title-touch precedent — no native comp compares on this path),
 * stroke-only draw records, staged sprite binding cited, never invented.
 * No image is ever opened here (rects, words, effects only). */

test('rop4 gameover surface: layout is the fullscreen logical rect with the staged binding', async () => {
  const m = await import('../src/render/rop4/gameover.js');
  assert.deepEqual(m.ROP4_GAMEOVER_LOGICAL, { w: 400, h: 240 });
  const layout = m.layoutRoP4Gameover();
  assert.equal(layout.overlay, 'gameover');
  assert.deepEqual(layout.acknowledge.rect, { x: 0, y: 0, w: 400, h: 240 });
  assert.ok(Object.isFrozen(layout) && Object.isFrozen(layout.acknowledge.rect));
  assert.deepEqual(layout.binding, {
    source: 'sprite',
    defAsset: 'df1535_0',
    imgAsset: 'df1499_0',
    load: '0x80f6c',
    draw: '0x81864',
    free: '0x809a0',
    hold: '[EventMgr+0x141] != 0xFF',
    staged: 'df1499_0 (9 children, public/assets4/images); df1535_0 def-only',
  });
  assert.match(layout.chrome, /no native comp compares/);
  assert.equal(layout.column, null);
  assert.equal(m.layoutRoP4Gameover({ column: 2 }).column, 2, 'live +0x143 rides the draw record');
  for (const bad of [{ column: 4 }, { column: -1 }, { column: 1.5 }, { column: '0' }]) {
    assert.throws(() => m.layoutRoP4Gameover(bad), /outside the native action range/, `column ${JSON.stringify(bad)} fails closed`);
  }
  assert.throws(() => m.layoutRoP4Gameover(null), /must be an object/);
});

test('rop4 gameover surface: hit-test derives from the measured rect, dispatch words pinned', async () => {
  const m = await import('../src/render/rop4/gameover.js');
  const { touchInRegion4 } = await import('../src/render/rop4/controls.js');
  const layout = m.layoutRoP4Gameover();
  const r = layout.acknowledge.rect;
  // Rect-relative derivation (pack-4 rule): the probe point is the rect
  // centre, hit-tested against the same rect — never a hardcoded pixel.
  const cx = r.x + (r.w >> 1);
  const cy = r.y + (r.h >> 1);
  assert.ok(touchInRegion4(cx, cy, r.x, r.y, r.w, r.h), 'probe sits in the native-shape rect');
  assert.equal(m.gameoverHitAt(layout, cx, cy), 'acknowledge');
  assert.equal(m.gameoverHitAt(layout, 0, 0), 'acknowledge');
  assert.equal(m.gameoverHitAt(layout, 399, 239), 'acknowledge');
  assert.equal(m.gameoverHitAt(layout, 400, 239), null, 'right edge is exclusive');
  assert.equal(m.gameoverHitAt(layout, 0, 240), null, 'bottom edge is exclusive');
  assert.equal(m.gameoverHitAt(layout, -1, 0), null);
  assert.equal(m.gameoverHitAt(layout, 200.5, 120), null, 'non-integer points never hit');
  assert.equal(m.gameoverHitAt(layout, 200, null), null);
  assert.throws(() => m.gameoverHitAt(null, 200, 120), /acknowledge region required/);
  assert.deepEqual(
    [m.ROP4_GAMEOVER_TAP, m.ROP4_GAMEOVER_DISPATCH, m.ROP4_GAMEOVER_MISS_TAP, m.ROP4_GAMEOVER_MISS_DISPATCH],
    ['gameover-acknowledge', 'resolve-gameover', 'gameover-miss', 'parked:gameover'],
    'the canvas branch publishes exactly these words (single spelling)',
  );
});

test('rop4 gameover surface: draw records are assertable, pixel-free, binding-carrying', async () => {
  const m = await import('../src/render/rop4/gameover.js');
  const layout = m.layoutRoP4Gameover({ column: 1 });
  const desc = m.describeRoP4GameoverDraw(layout);
  assert.equal(desc.overlay, 'gameover');
  assert.equal(desc.column, 1);
  assert.deepEqual(desc.calls.map((c) => c.kind), ['gameover-frame', 'gameover-label', 'gameover-hint-label']);
  assert.deepEqual(desc.calls[0].rect, { x: 0, y: 0, w: 400, h: 240 });
  assert.equal(desc.calls[0].stroke, '#fff');
  assert.match(desc.calls[1].text, /df1535_0 \+ df1499_0/, 'the label names the staged pair, never pixels');
  assert.match(desc.geometry, /host-chrome fullscreen acknowledge/);
  assert.throws(() => m.describeRoP4GameoverDraw(null), /acknowledge region required/);
});

test('rop4 gameover surface: overlay art is staged (img) or def-only (def) — nothing invented', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(A4, 'images', 'df1499_0.json'), 'utf8'));
  assert.equal(doc.asset, 'df1499_0');
  assert.equal(doc.childCount, 9, 'gameover image pixels staged (9 children)');
  assert.equal(doc.children.length, 9);
  assert.deepEqual([doc.children[0].w, doc.children[0].h], [148, 37]);
  assert.equal(fs.existsSync(path.join(A4, 'images', 'df1535_0.json')), false, 'def df1535_0 ships no pixel file: def-only cite stands');
});

test('rop4 gameover surface: native takes no input on the hold (reversal, byte-pinned)', () => {
  const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x8626c), 0xe5d42141, 'KeyReleased @0x8626c: ldrb r2,[r4,#0x141]');
  assert.equal(w32(0x86270), 0xe35200ff, 'KeyReleased @0x86270: cmp r2,#0xff');
  assert.equal(w32(0x86274), 0x0a00000a, 'KeyReleased @0x86274: beq past the swallow');
  assert.equal(w32(0x86278), 0xe8bd8070, 'KeyReleased @0x86278: pop-pc return — releases swallowed while the roll plays');
  assert.equal(w32(0x847c8), 0xe5d037c5, 'KeyPressed @0x847c8: ldrb r3,[r0,#0x7c5] — never reads +0x141');
  assert.equal(w32(0x8697c), 0xe3a00000, 'MovieSkip @0x8697c: mov r0,#0 — op26 skip refused');
  assert.equal(w32(0x809b8), 0xe5c10141, 'FreeGameOver @0x809b8: the SOLE 0xFF store to +0x141');
  assert.equal(w32(0x8196c), 0xeafffc0b, 'DrawGameOver @0x8196c: column>3 tail branches to FreeGameOver');
});

test('rop4 gameover surface: the in-game skip still refuses op26 (no back door)', async () => {
  const { skipRefusedWait4, movieSkipArm4, SKIP_REFUSE_WAIT4 } = await import('../src/render/rop4/controls.js');
  assert.equal(skipRefusedWait4('gameover'), true, 'the host never pulses the VM for a gameover skip tap');
  assert.equal(movieSkipArm4(26), 'refuse', 'op26 carries the refuse arm @0x8697c');
  for (const w of ['route', 'dialogue', 'select', 'qte', 'minigame', 'itemPopup']) {
    assert.equal(skipRefusedWait4(w), true, `${w} refusal untouched`);
  }
  assert.ok(SKIP_REFUSE_WAIT4.includes('gameover'), 'refusal list still names gameover');
  assert.equal(skipRefusedWait4(null), false, 'room-idle skip still pulses');
});

test('rop4 gameover surface: ending 12 is scripted op26 -> op111[12] and resolves live', async () => {
  // Corpus-static: scene 51 F6 carries op26 immediately before op111[12].
  const sc = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const r51 = sc.byScene.get(51);
  const f6 = r51.functions.chunks.find((c) => c.id === 6);
  const ins = decodeRoP4Function(f6.hex, { mapId: 51, chunkId: 6 });
  const at = ins.findIndex((i) => i.opcode === 111 && Array.from(i.operands).join(',') === '12');
  assert.ok(at > 0, 'scene 51 F6 carries an op111[12] site');
  assert.equal(ins[at - 1].opcode, 26, 'op26 is the last thing before the ending-12 unlock');
  assert.equal(ins[at - 1].offset, 102);
  assert.equal(ins[at].offset, 103);
  // Liveness: the same death shape ([26, 111(12)]: op26 `1a`, op111[12] `6f0c`)
  // parks, then one host resolve runs the unlock + profile bit + quicksave tail.
  const session = freshSession([synthMap(112, '1a6f0c', '00')]);
  assert.equal(session.loadMap(112).wait, 'gameover');
  const mark = session.effects.length;
  session.resolveGameOver();
  assert.deepEqual(
    session.effects.slice(mark).map((e) => e.type),
    ['gameoverResolve', 'ending', 'profileSave', 'quicksavePrompt'],
  );
  const ending = session.effects.slice(mark).find((e) => e.type === 'ending');
  assert.equal(ending.endingId, 12);
  assert.equal(getSwitchEnd(session.profile, 12, ROP4_ENDING_LAYOUT), 1, 'profile end-bit set');
});
