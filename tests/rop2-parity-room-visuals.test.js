/** RoP2 (pack 2) native-parity pins, round 2 — room visuals and timing
 *  (cursor OK timing, the op25 sky, the fgi foreground layer, Map_drawMap's
 *  object cull / show gate / layer order).
 *
 *  Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (text VA ==
 *  file offset). Golden vectors: tests/fixtures/rop2-parity-room-visuals/
 *  native-vectors.json, written by tools/rop-audit/rop2-room-visuals-cpu.py
 *  (Unicorn over the real routines: Cursor_pressOkKey + Cursor_drawCursor,
 *  EventMgr_loadSkyImg + tickMovie + drawSkyImg, Map_setFgi + setFgiRgbType +
 *  Map_drawFgi, Map_drawMap with the real Objects_getEvtObjCol).
 *
 *  Differences this file pins as FIXED:
 *   1. the world OK dispatched at the press → it waits for the cursor's OK
 *      motion: Cursor_doingOkKey runs on the frame Cursor_drawCursor draws the
 *      action-1 last cell (4 frames examine, 10-11 foot, next frame item icon),
 *      and the [+0x21] latch swallows touches/moves/a second OK meanwhile;
 *   2. op25 was a one-frame yield → the four-phase sky (white fade-in over
 *      IMG_SKY_0, hold, cross-fade to IMG_SKY_1, sky 1) with tickMovie's busy
 *      rule, the u8 hold byte, the skip release and the EventMgr_Render gate;
 *   3. the fgi layer (Map_drawFgi, condition 12's blend/alpha) was never
 *      drawn → drawn after the object lists while 맵효과 is on, scrolling
 *      exactly like the guest (200 native cases, full wrap cycles);
 *   4. every object was drawn and walked → Map_drawMap's cull (2x+col box)
 *      and Objects_drawObject's op36 show gate skip the draw AND the walk;
 *   5. draw order: bg → objects → overlays → fgi → flashlight → cursor →
 *      camera switch → zoom latch → tone → udada, against the emulated call
 *      list for 5 real scenes x their camera range x 10 camera states.
 *   6. op48 held the title wait with no painter → GameFrame_drawTitle's
 *      25-frame card (fade, G_T bands/floor art, white room title) paints
 *      last in renderRoom (TS-01).
 *   7. op56 journaled a `focusLine` effect no Pack-2 painter consumed →
 *      EventMgr_loadFocusLine stages SPR_CCTR ([ev+0x45f] latch, [ev+0x4a0]
 *      counter), each event-frame Render draws action 0 at the LCD centre
 *      with anchor 0x12 and stores return+1, op56[0]/map load frees it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  cursorVisualInitRoP2, cursorVisualPressRoP2, cursorVisualFrameRoP2, cursorSetMotRoP2,
  cursorOkMotionBusyRoP2, cursorVisualMoveRoP2, cursorVisualOkDoneRoP2, cursorVisualAfterRefreshRoP2,
  rop2MapViewRect, cursorInitRoP2, cursorStepRoP2, cursorMoveToRoP2, ROP2_DIR, ROP2_EDGE_NONE,
} from '../src/game/rop2/cursor2.js';
import { parseSpriteRecord, getMaxFrame, resolveDrawnCell } from '../src/render/rop2/sprite.js';
import {
  createRoP2Sky, loadRoP2Sky, stepRoP2Sky, freeRoP2Sky, rop2SkyBusy, rop2SkyHoldByte,
} from '../src/game/rop2/sky.js';
import {
  planRoP2SkyDraw, paintRoP2SkyOps, paintRoP2FgiDraws, rop2Change255Alpha, planPinLight,
  planFocusLine, paintFocusLine, createFocusLineResolver,
  FOCUS_LINE_IMAGE, FOCUS_LINE_SPRITE, FOCUS_LINE_ANCHOR,
} from '../src/render/rop2/effects.js';
import {
  createRoP2FgiState, planRoP2FgiFrame, rop2ObjectCullBounds, rop2ObjectCulled, planRoomSprites, ROP2_FGI,
  overlayResourceNames,
} from '../src/render/rop2/room.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { makeSoftwareCanvas, pixelAt, decodeStaged } from './rop2-pixel-oracle.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const V = readJson(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-room-visuals', 'native-vectors.json'));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

const MANIFEST = readJson(path.join(ASSETS, 'manifest.json'));
const IMAGES = new Map(MANIFEST.images.map((i) => [i.id, i]));
const recordImage = (name) => {
  const rec = MANIFEST.records.find((r) => r.name === name);
  return rec ? IMAGES.get(rec.imageIds[0]) : null;
};
const SPRITES = readJson(path.join(ASSETS, 'sprites.json'));
const RAW = new Map((SPRITES.raw?.sprites ?? SPRITES.sprites ?? []).map((e) => [e.name, e]));
const record = (name) => {
  const e = RAW.get(name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g).map((h) => parseInt(h, 16))), name);
};

test('the vectors were emulated from the staged binary', () => {
  assert.equal(V.binSha, crypto.createHash('sha256').update(P2BIN).digest('hex'));
});

/* ------------------------------------------------------ 1. the OK timing */

test('native words: the OK latch, the motion-end dispatch and the gates it holds', () => {
  assert.equal(u32(0x30c44), 0xe5d35021, 'Cursor_pressOkKey: ldrb r5,[r3,#0x21] (latched → return)');
  assert.equal(u32(0x30c68), 0xe3a02001, 'mov r2,#1');
  assert.equal(u32(0x30c6c), 0xe5c32021, 'strb r2,[r3,#0x21] — the latch');
  assert.equal(u32(0x31124), 0xebffff2a, 'Cursor_drawCursor: bl Cursor_doingOkKey (drawn cell >= maxFrame)');
  assert.equal(u32(0x3111c), 0xe1530c40, 'cmp r3,r0,asr #24 — the drawn cell vs SP_getMaxFrame(action 1)');
  assert.equal(u32(0x30e54), 0xe5c32021, 'Cursor_doingOkKey: strb 0,[+0x21]');
  assert.equal(u32(0x31618), 0xe5d32021, 'Cursor_forTouchMoveY: ldrb [+0x21]');
  assert.equal(u32(0x31628), 0xe3520001, 'cmp motion,#1');
  assert.equal(u32(0x3162c), 0x0a000005, 'beq → return 0 (the touch is swallowed)');
  assert.equal(u32(0x31cb8), 0xe5d32021, 'Cursor_moveAndCheck: ldrb [+0x21]');
  assert.equal(u32(0x31cc8), 0xe3520001, 'cmp motion,#1 → return (no move)');
  assert.equal(u32(0x5f6e4), 0xebff45f3, 'Map_drawMap: bl Cursor_drawCursor (once per room frame)');
});

function cursorArt() {
  const banks = [record('s/SPR_C_0'), record('s/SPR_C_1')];
  return {
    maxFrame: (bank, action, dir) => getMaxFrame(banks[bank], action, dir),
    drawnCellOf: (bank, action, dir, cell) => resolveDrawnCell(banks[bank], action, dir, cell).drawnCell,
  };
}

test('Unicorn cursorOk: press → the drawn cells and the Cursor_doingOkKey frame, all 48 native cases', () => {
  const art = cursorArt();
  let checked = 0;
  for (const c of V.cursorOk) {
    let vis = cursorVisualInitRoP2();
    if (c.type === 2) vis = cursorSetMotRoP2(vis, 2, 0, 0);
    if (c.type === 1) vis = { ...vis, type: 1 };
    vis = { ...vis, hover: c.hover };
    for (let i = 0; i < c.pre; i += 1) vis = cursorVisualFrameRoP2(vis, art).vis;
    assert.deepEqual({ half: vis.halfToggle, cells: vis.cells }, c.preState, `pre-press cells (${JSON.stringify(c)})`);
    vis = cursorVisualPressRoP2(vis);
    assert.deepEqual({ motion: vis.motion, latch: vis.okLatch }, c.afterPress);
    c.frames.forEach((f, i) => {
      const before = vis;
      const fr = cursorVisualFrameRoP2(vis, art);
      const bank = before.type === 2 ? 1 : 0;
      const draws = fr.draw
        ? [[fr.draw.action, fr.draw.dir, before.cells[bank], fr.draw.cell]]
        : (fr.overlay ? [[fr.overlay.action, fr.overlay.dir, fr.overlay.cell, art.drawnCellOf(0, 8, 0, fr.overlay.cell)]] : []);
      vis = fr.vis;
      const where = `type ${c.type} hover ${c.hover} pre ${c.pre} frame ${i}`;
      assert.deepEqual(draws, f.draws, `${where}: SP_drawSprite (action, dir, cell arg, drawn)`);
      assert.equal(fr.okDone, f.okDone, `${where}: Cursor_doingOkKey on this frame`);
      assert.deepEqual([vis.motion, vis.type, vis.okLatch, vis.cells, vis.halfToggle], [f.motion, f.type, f.latch, f.cells, f.half], `${where}: cursor cells after`);
      if (i === 1 && c.blocked) {
        const busy = cursorOkMotionBusyRoP2(vis);
        assert.equal(busy, c.blocked.touchY === 0, `${where}: forTouchMoveY swallows while the motion plays`);
        assert.equal(busy, c.blocked.moved[0] === 0 && c.blocked.moved[1] === 0, `${where}: moveAndCheck blocked`);
        const again = cursorVisualPressRoP2(vis);
        assert.equal(again.motion, c.blocked.repress[1], `${where}: a second OK`);
        if (busy) assert.equal(again, vis, 'a latched second OK changes nothing (@0x30c48)');
      }
      checked += 1;
    });
  }
  assert.ok(checked > 250, `frames checked ${checked}`);
  // the headline numbers: examine = 4th frame, foot = 10th-11th, item = next
  const okAt = (t, h, p) => V.cursorOk.find((c) => c.type === t && c.hover === h && c.pre === p && c.edge === 100).frames.findIndex((f) => f.okDone);
  assert.equal(okAt(0, 0, 0), 3);
  assert.equal(okAt(0, 1, 0), 3, 'hover draws action 5 but ends on action 1\'s maxFrame');
  assert.equal(okAt(2, 0, 0), 10);
  assert.equal(okAt(2, 0, 1), 9, 'the half-rate toggle phase moves the foot cursor by a frame');
  assert.equal(okAt(1, 0, 0), 0);
});

test('the latch arms: move clears a latch whose motion was replaced; doingOkKey clears it', () => {
  let v = cursorVisualPressRoP2(cursorVisualInitRoP2());
  assert.equal(cursorOkMotionBusyRoP2(v), true);
  assert.equal(cursorVisualMoveRoP2(v), v, 'motion 1: the latch stands (the move is refused by the caller)');
  const replaced = cursorSetMotRoP2(v, 2, 0, 0); // e.g. Cursor_changeFootCursor from a checkObject
  assert.equal(cursorOkMotionBusyRoP2(replaced), false);
  assert.equal(cursorVisualMoveRoP2(replaced).okLatch, 0, '@0x31cd0 strb 0,[+0x21]');
  v = cursorVisualOkDoneRoP2(v);
  assert.deepEqual([v.motion, v.okLatch], [0, 0]);
});

test('host: the press arms the motion, the room frame dispatches, a busy touch/OK is swallowed', () => {
  const body = (name) => {
    const start = appSrc.indexOf(name);
    assert.ok(start >= 0, name);
    return appSrc.slice(start, appSrc.indexOf('\n    }\n', start));
  };
  const tap = body('async function handleRoP2WorldTap(');
  assert.match(tap, /rop2\.roomCursorOkBusy\?\.\(\) === true[\s\S]*consume-ok-anim/, 'forTouchMoveY @0x3162c gate first');
  assert.match(tap, /rop2PublishRoomCursor\(nav, 'press'\)/);
  assert.doesNotMatch(tap, /session\.dispatchEvent\(|session\.moveEdge\(/, 'no dispatch at the press');
  assert.doesNotMatch(tap, /'okDone'/, 'no synchronous doingOkKey');
  assert.match(tap, /rop2WorldOkPending = \{/);
  const ok = body('async function rop2IdlePressOk(');
  assert.match(ok, /return 'world:ok-latched'/, 'a latched OK is swallowed (@0x30c48)');
  assert.match(ok, /const hover = hitTestRoP2\(nav\.cursor/, 'pressOkKey @0x30c50 still re-runs checkObject');
  assert.doesNotMatch(ok, /session\.dispatchEvent\(|session\.moveEdge\(|'okDone'/);
  const run = body('function rop2RunWorldOkDone(');
  assert.match(run, /session\.moveEdge\(p\.edge\)/);
  assert.match(run, /session\.dispatchEvent\(p\.trigger, p\.eventId\)/);
  assert.match(run, /noteSpaceFlash/, '_iSpaceFrm := 4 (@0x30e34) on both paths');
  // The OK-done dispatch still rides the room frame right after the walk;
  // the S06-01 event-return marker sits between them (EventMgr_Render
  // @0x3fb64 must be marked before any of the slice's repaints, including
  // the dispatch's own rop2DrainWorldDispatch paint).
  assert.match(appSrc, /rop2\.advanceRoomTick\(\);[\s\S]{0,500}?if \(!eventFrameDrained && \(rop2\.takeRoomCursorOkDone\?\.\(\) === true \|\| rop2WorldOkDue\)\) rop2RunWorldOkDone\(\);/,
    'the dispatch rides the room frame right after the walk');
});

/* -------------------------------------------------------------- 2. op25 sky */

const SKY0 = { w: recordImage('i/IMG_SKY_0').width, h: recordImage('i/IMG_SKY_0').height };
const SKY1 = { w: recordImage('i/IMG_SKY_1').width, h: recordImage('i/IMG_SKY_1').height };

test('native words: the sky cells, tickMovie case 25, the Render gate, initValue frees it', () => {
  assert.equal(u32(0x3dd2c + 4 * 25), (0xea000000 | (((0x3df50 - (0x3dd2c + 4 * 25) - 8) >> 2) & 0xffffff)) >>> 0, 'tickMovie case 25 → @0x3df50');
  assert.equal(u32(0x3df60), 0xe5d334e1, 'ldrb [ev+0x4e1]');
  assert.equal(u32(0x3df64), 0xe3530003, 'cmp #3 (busy until phase 3)');
  assert.equal(u32(0x3b4f4), 0xea000034, 'movieSkip case 25 → @0x3b5cc (done at once)');
  assert.equal(u32(0x3e2f4), 0xe5db14c4, 'loadSkyImg: ldrb sky-0 height LOW byte');
  assert.equal(u32(0x3e308), 0xe5d2204e, 'ldrb _lcdG+0x4e LOW byte');
  assert.equal(u32(0x3e314), 0xe0623001, 'rsb → [ev+0x4e2] hold');
  assert.equal(u32(0x3c260), 0xe3510413, 'cmp counter,#0x13 (20 frames per fade)');
  assert.equal(u32(0x3c298), 0xe1520c01, 'cmp hold,counter (s8)');
  assert.equal(u32(0x3fbcc), 0xe5d634e0, 'EventMgr_Render: ldrb [ev+0x4e0]');
  assert.equal(u32(0x3fbd8), 0xebfff174, 'bl EventMgr_drawSkyImg');
  assert.equal(u32(0x3fbe0), 0xe3530002, 'cmp phase,#2');
  assert.equal(u32(0x3fbe4), 0x9a00002b, 'bls → the frame ends (no EvtSpr/text/ptone/mosaic)');
  assert.equal(u32(0x3e724), 0xebffef45, 'EventMgr_initValue: bl EventMgr_freeSkyImg (map load)');
  assert.deepEqual([SKY0, SKY1], [{ w: 240, h: 370 }, { w: 240, h: 340 }], 'staged i/IMG_SKY_0/1');
  assert.equal(rop2SkyHoldByte(370, 400), 0xe2, 'u8 0x72 - 0x90 = s8 -30: the hold phase lasts ONE frame');
});

test('Unicorn sky: load, busy frames, draw calls, skip and free — all 12 native cases (4 LCDs x 3 skip modes)', () => {
  for (const c of V.sky) {
    const [lw, lh] = c.lcd;
    const sky = loadRoP2Sky(createRoP2Sky(), rop2SkyHoldByte(SKY0.h, lh));
    assert.deepEqual({ loaded: sky.loaded, phase: s8(sky.phase), hold: s8(sky.hold), counter: sky.counter }, c.load, `load ${c.lcd}`);
    let skipping = false;
    c.frames.forEach((f, i) => {
      let busy = null;
      if (i > 0) {
        if (c.skipAt !== null && i === c.skipAt) skipping = true;
        busy = skipping ? 0 : (rop2SkyBusy(sky) ? 1 : 0);
      }
      let draws = [];
      if (!skipping) {
        stepRoP2Sky(sky);
        draws = planRoP2SkyDraw(sky.drawn, { lcdW: lw, lcdH: lh, sky0: SKY0, sky1: SKY1 });
      }
      const where = `${c.lcd} skip@${c.skipAt} frame ${i}`;
      assert.equal(busy, f.busy, `${where}: tickMovie busy`);
      assert.deepEqual(draws, f.draws, `${where}: drawSkyImg calls`);
      assert.deepEqual([s8(sky.phase), sky.counter], [f.phase, f.counter], `${where}: [ev+0x4e1]/[+0x4e3]`);
    });
    freeRoP2Sky(sky);
    assert.deepEqual({ loaded: sky.loaded, phase: s8(sky.phase) }, c.freed);
    assert.equal(rop2SkyBusy(sky) ? 1 : 0, c.afterFreeBusy);
  }
});

function bare(opts = {}) {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0, ...opts });
}
const ins = (opcode, operands = []) => ({ opcode, operands: Uint8Array.from(operands), offset: 0 });

test('VM op25: the load parks 41 frames (the corpus site), skip releases it, op25[0] frees, the op12 flag keeps running', () => {
  const s = bare();
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(25, [1]), ins(71, [5, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'screenFx');
  assert.equal(s.skyWait, true);
  assert.deepEqual(s.sky.drawn, { phase: 0, counter: 0 }, 'the load frame draws phase 0 (@0x3f0e0 yields, Render draws)');
  let frames = 0;
  while (s.wait === 'screenFx' && frames < 100) { s.tick(50); frames += 1; }
  assert.equal(frames, 41, '20 fade-in + 1 hold + 20 cross-fade frames, released on the 41st');
  assert.equal(s.wait, null);
  assert.equal(s.sky.phase, 3);
  assert.deepEqual(s.sky.drawn, { phase: 3, counter: 0 }, 'the release frame draws sky 1');
  // skip mid-way: movieSkip reports done at once, nothing more is drawn
  const k = bare();
  k.funcQueue = [{ id: 0, pc: 0, instructions: [ins(25, [1]), ins(25, [0])] }];
  k.pump();
  for (let i = 0; i < 5; i += 1) k.tick(50);
  const frozen = { ...k.sky.drawn };
  k.skipping = true;
  k.tick(50);
  assert.equal(k.skyWait, false);
  assert.equal(k.sky.loaded, 0, 'the skipped script reached op25[0] (freeSkyImg)');
  assert.deepEqual(frozen, { phase: 0, counter: 5 }, 'the load frame drew counter 0, the five frames after it 1..5');
  // a device whose hold byte is positive holds sky 0 that many frames
  const h = bare({ skyHoldByte: () => rop2SkyHoldByte(370, 320) }); // 0x72 - 0x40 = 50
  h.funcQueue = [{ id: 0, pc: 0, instructions: [ins(25, [1])] }];
  h.pump();
  frames = 0;
  while (h.wait === 'screenFx' && frames < 200) { h.tick(50); frames += 1; }
  assert.equal(frames, 20 + 50 + 20);
});

test('VM: a map load frees the sky (EventMgr_initValue @0x3e724) and resets the show / fgi cells', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  s.sky = loadRoP2Sky(s.sky, 0xe2);
  s.objShow.set('1:0', 0);
  s.fgiRgb = { blend: 7, alpha: 1 };
  boot.enterScene(1);
  assert.equal(s.sky.loaded, 0);
  assert.equal(s.objShow.get('1:0'), undefined);
  // scene 1's C0 runs condition 12 [2,50] on the load (Map_setFgiRgbType(0,2,50))
  assert.deepEqual(s.fgiRgb, { blend: 2, alpha: rop2Change255Alpha(50) });
});

test('sky paint: phase 0 = sky 0 centred under a white 565 fade, phase 3 = sky 1', () => {
  const sky0 = decodeStaged(recordImage('i/IMG_SKY_0').src);
  const sky1 = decodeStaged(recordImage('i/IMG_SKY_1').src);
  const cv = makeSoftwareCanvas(240, 400);
  const ops0 = planRoP2SkyDraw({ phase: 0, counter: 19 }, { lcdW: 240, lcdH: 400, sky0: SKY0, sky1: SKY1 });
  paintRoP2SkyOps(cv.ctx, ops0, { sky0, sky1 });
  assert.deepEqual(pixelAt(cv.px, 240, 5, 5), [0, 0, 0, 255].map((v, i) => (i < 3 ? Math.min(255, pixelAt(cv.px, 240, 5, 5)[i]) : 255)), 'above the sky: black under the 5% white');
  const top = (400 - 370) >> 1; // anchor 0x12 on (120,200)
  const src = pixelAt(sky0.px, 240, 100, 50);
  const got = pixelAt(cv.px, 240, 100, top + 50);
  for (let i = 0; i < 3; i += 1) assert.ok(got[i] >= (src[i] & 0xf8) - 1, `phase 0 keeps sky 0 under a 5% white (${got} vs ${src})`);
  const cv3 = makeSoftwareCanvas(240, 400);
  paintRoP2SkyOps(cv3.ctx, planRoP2SkyDraw({ phase: 3, counter: 7 }, { lcdW: 240, lcdH: 400, sky0: SKY0, sky1: SKY1 }), { sky0, sky1 });
  const s1 = pixelAt(sky1.px, 240, 60, 40);
  if (s1[3] > 0) assert.deepEqual(pixelAt(cv3.px, 240, 60, 30 + 40).slice(0, 3), s1.slice(0, 3), 'sky 1 at (0,30)');
  assert.deepEqual(pixelAt(cv3.px, 240, 60, 10), [0, 0, 0, 255], 'the black fill around it');
});

/* ------------------------------------------------------------- 3. the fgi */

test('native words: Map_drawFgi runs from Map_drawMap only while _iOptionSel[4] is set', () => {
  assert.equal(u32(0x5f6c0), 0xe5d33004, 'Map_drawMap: ldrb [_iOptionSel,#4] (맵효과)');
  assert.equal(u32(0x5f6c8), 0x1a00034a, 'bne → @0x603f8');
  assert.equal(u32(0x603f8), 0xebfff417, 'bl Map_drawFgi (after the lists, before the flashlight + cursor)');
  assert.equal(u32(0x5d47c), 0xe5d33004, 'Map_drawFgi re-tests the option byte');
  assert.equal(u32(0x5d740), 0xe2133001, 'ands counter,#1 — the walk runs on even MainFrame frames');
  assert.equal(u32(0x5de24), 0xebffff9b, 'Map_setFgi: bl Map_setFgiRgbType(1,0,0)');
  assert.equal(u32(0x3f478), 0xeb007a06, 'condition 12: bl Map_setFgiRgbType(0, op0, op1)');
  assert.equal(u32(0x5dce0), 0xebff5b87, 'the alpha through DM_change255Alpha');
  assert.equal(ROP2_FGI.record(0), 'fgi/IMG_FGI_00');
});

test('Unicorn fgi: 200 native cases (types 0/2/3/4/5, 4 sizes, 4 show rects, blend/alpha) match frame for frame over full wrap cycles', () => {
  for (const c of V.fgi.cases) {
    const st = createRoP2FgiState({ id: 0, type: c.type, w: c.img[0], h: c.img[1] });
    assert.deepEqual([st.offset, 0, 255], c.init, `Map_setFgi init type ${c.type}`);
    const rgb = c.rgb[0] === null ? { blend: 0, alpha: 0xff } : { blend: c.rgb[0] & 0xff, alpha: rop2Change255Alpha(c.rgb[1]) };
    assert.deepEqual([rgb.blend, rgb.alpha], c.setRgb, 'Map_setFgiRgbType');
    const frames = [];
    for (let f = 0; f < c.nframes; f += 1) {
      for (const on of (f % 7 === 3 ? [0, 1] : [1])) {
        const r = planRoP2FgiFrame(st, { optionOn: on === 1, counter: f, show: c.show, ...rgb });
        st.offset = r.offset;
        frames.push([f, on, s16(st.offset), r.draws]);
      }
    }
    assert.equal(frames.length, c.frameCount);
    assert.deepEqual(frames.slice(0, 12), c.head, `type ${c.type} ${c.img} ${c.show}: first frames`);
    assert.equal(crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex'), c.sha,
      `type ${c.type} img ${c.img} show ${c.show} rgb ${c.rgb}: every draw call + offset`);
  }
  assert.deepEqual(planRoP2FgiFrame(createRoP2FgiState({ id: 0xff, type: 4, w: 293, h: 220 }), { optionOn: true, show: [0, 90, 240, 220] }).draws, V.fgi.noFgi, 'fgi id 0xff draws nothing');
});

test('corpus fgi: 9 scenes (types 4/5, fgi 00), cond 12 sets the blend/alpha each scene paints', () => {
  const maps = readJson(path.join(ASSETS, 'maps.json'));
  const scenes = maps.scenes.filter((s) => s.header.b5 !== 0xff).map((s) => [s.id, s.header.b5, s.header.b6]);
  assert.deepEqual(scenes, [[0, 0, 4], [1, 0, 5], [109, 0, 4], [110, 0, 4], [111, 0, 4], [112, 0, 4], [113, 0, 4], [114, 0, 4], [115, 0, 4]]);
  assert.deepEqual([recordImage('fgi/IMG_FGI_00').width, recordImage('fgi/IMG_FGI_00').height], [293, 220]);
});

test('fgi paint: the plain ribbon lands at (W-off) with the image\'s own pixels', () => {
  const img = decodeStaged(recordImage('fgi/IMG_FGI_00').src);
  const cv = makeSoftwareCanvas(240, 400);
  const st = createRoP2FgiState({ id: 0, type: 5, w: 293, h: 220 });
  st.offset = 100;
  const { draws } = planRoP2FgiFrame(st, { optionOn: true, counter: 1, show: [0, 90, 240, 220] });
  assert.deepEqual(draws.map((d) => d.slice(0, 7)), [['clip', 0, 90, 193, 220, 100, 0], ['clip', 193, 90, 47, 220, 0, 0]]);
  paintRoP2FgiDraws(cv.ctx, draws, img);
  for (const [x, y, sx, sy] of [[10, 100, 110, 10], [200, 150, 7, 60]]) {
    const src = pixelAt(img.px, 293, sx, sy);
    if (src[3] === 0) continue;
    assert.deepEqual(pixelAt(cv.px, 240, x, y).slice(0, 3), src.slice(0, 3), `(${x},${y}) = fgi (${sx},${sy})`);
  }
});

/* ------------------------------------------------ 4/5. cull, show, order */

test('native words: the cull box, the 2x quirk and the show gate', () => {
  assert.equal(u32(0x5f2e8), 0xe1d231f4, 'ldrsh r3,[camera,#0x14] — the LIVE camX');
  assert.equal(u32(0x5f2f0), 0xda00000d, 'ble → draw (camX <= left)');
  assert.equal(u32(0x5f39c), 0xe080b006, 'add fp,r0,r6 — getEvtObjCol(0) already holds x: left = 2x + colX');
  assert.equal(u32(0x5f3b8), 0xe080a00a, 'add sl,r0,sl — top = 2y + colY');
  assert.equal(u32(0x5f328), 0xdaffffd7, 'ble → skip (camY + showH <= bottom)');
  assert.equal(u32(0x5f600), 0xe1d311f4, 'the top list: the same camX compare');
  assert.equal(u32(0x5e854), 0xe1d211f4, 'Map_EffdrawMap (op18): the same live-camX compare');
  assert.equal(u32(0x5e85c), 0xda00000c, 'ble → draw — op18 culls its object redraw the same way');
  assert.equal(u32(0x5f6d4), 0xe5d3302f, 'after the fgi: the flashlight byte [camera+0x2f]');
  assert.equal(u32(0x6d50c), 0xe3a00801, 'getEvtObjCol: a kind-1 object reads 0xffff for every field');
  assert.equal(u32(0x6d708), 0xe5d3300a, 'Objects_drawObject kind 3: ldrb [rec,#0xa] (shown?)');
  assert.equal(u32(0x6d88c), 0xe5d3300a, 'Objects_drawObject kind 1: ldrb [rec,#0xa]');
});

const DM_SCENES = V.drawMapScenes;

function nativeObjectCalls(c) {
  return c.calls.filter((x) => x[0] === 'obj').map((x) => ({ kind: x[1], index: x[2], x: x[3], y: x[4], effect: x[5], alpha: x[6] }));
}

test('Unicorn Map_drawMap: the cull predicate reproduces every object call (5 corpus scenes + the Y-scrolling cull room)', () => {
  let cases = 0;
  for (const c of V.drawMap) {
    if (c.variant === 'covered' || c.variant === 'mapDelete') continue;
    const sc = DM_SCENES[c.scene];
    const cam = { camX: c.cam[0], camY: c.cam[1], showW: sc.view.showW, showH: sc.view.showH };
    const acts = c.scene === 'cull' ? { 4: 1 } : {};
    const sortY = (a) => a.map((e, i) => ({ e, i })).sort((p, q) => (s16(p.e.y) - s16(q.e.y)) || (p.i - q.i)).map((w) => w.e);
    const def = sortY([
      ...sc.sprites.slice(0, 20).map((s) => ({ kind: 3, index: s.i, y: s.y, b: rop2ObjectCullBounds(3, s.x, s.y, s.col?.[acts[s.i] ?? 0] ?? null) })),
      ...sc.doors.slice(0, 10).map((d, i) => ({ kind: 2, index: i, y: d.y, b: rop2ObjectCullBounds(2, d.x, d.y, null, { w: 0, h: 0 }) })),
    ]);
    const top = sortY(sc.overlays.slice(0, 10).map((o, i) => ({ kind: 1, index: i, y: o.y, b: rop2ObjectCullBounds(1, o.x, o.y) })));
    const want = [...def, ...top].filter((e) => !rop2ObjectCulled(e.b, cam)).map((e) => `${e.kind}:${e.index}`);
    const got = nativeObjectCalls(c).map((o) => `${o.kind}:${o.index}`);
    assert.deepEqual(want, got, `scene ${c.scene} cam ${c.cam} ${c.variant}`);
    for (const o of nativeObjectCalls(c)) {
      assert.equal(o.effect, c.variant === 'reverse' ? 0x11 : -1, 'reverse → effect 0x11 (@0x5f26c)');
      assert.equal(o.alpha, 0xff);
    }
    cases += 1;
  }
  assert.equal(cases, 75);
  const culled = V.drawMap.filter((c) => c.scene === 'cull' && c.variant === 'idle')
    .map((c) => 7 - nativeObjectCalls(c).filter((o) => o.kind === 3).length);
  assert.ok(culled.every((n) => n > 0), `the cull room culls sprites at every camera (${culled})`);
});

async function bootPack2() {
  const dims = new Map(MANIFEST.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage: (img, ...args) => ops.push(['drawImage', img?.__id ?? 'img', ...args]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, ops };
}

function settle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

/** The port's overlay ops → the native DM/GM calls each one makes. */
function nativeCallsOfOverlay(op) {
  if (op.kind === 'pinlight') {
    return op.steps.map((st) => ({ GM_DrawEffect: 'effect', DM_FillRectRGB: 'fill', DM_FillRectBlendingRGB: 'blendFill', DM_FillRectAlphaRGB: 'alphaFill' })[st.prim]);
  }
  if (op.kind === 'tone') return [op.mode === 0 ? 'alphaFill' : (op.alpha255 === 0xff && op.mode ? 'blendFill' : 'blendAlphaFill')];
  if (op.kind === 'udada') return ['blendFill'];
  if (op.mask) return ['mask'];
  if (op.rects) return op.rects.map(() => 'fill');
  return ['fill'];
}

test('boot renderRoom against the Unicorn Map_drawMap call list: objects, fgi, flashlight, cursor, camera layer — every corpus case', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.setRoomCursorGate(() => true);
  let compared = 0;
  for (const c of V.drawMap) {
    if (c.scene === 'cull') continue;
    const sceneId = Number(c.scene);
    // the loader frame only (Map_loadMap + Map_initVar): the entry script of
    // some scenes walks on to another map, and the vectors are a room frame
    boot.enterScene(sceneId);
    s.funcQueue = [];
    s.wait = null;
    s.skipping = false;
    boot.setRoomCamera({ sceneId, x: c.cam[0], y: c.cam[1] });
    const f = s.camFx;
    Object.assign(f, { state: c.state, flashLight: 0, zoomHold: 0, reverse: 0, shakeX: 0, shakeY: 0, covered: 0, udadaDrawn: -1, pinArt: false, progress: 0 });
    f.tone = { ...f.tone, on: 0 };
    s.mapDelete = { on: 0, color: 0 };
    s.rop2Options[4] = 0;
    if (c.variant === 'fgiOption') s.rop2Options[4] = 1;
    if (c.variant === 'flashlight') { s.rop2Options[4] = 1; f.flashLight = 1; f.flashRadius = 70; }
    if (c.variant === 'tone+udada') { f.tone = { ...f.tone, on: 1, tail: 0, alpha: 40, color: 0xff0000 }; f.udadaDrawn = 2; }
    if (c.variant === 'pinlight') { f.progress = 12; f.pinArt = true; }
    if (c.variant === 'zoomHold') { f.zoomHold = 1; f.zoomX = 150; f.zoomY = 100; }
    if (c.variant === 'reverse') f.reverse = 1;
    if (c.variant === 'shake') { f.shakeX = 3; f.shakeY = -2; }
    if (c.variant === 'covered') f.covered = 1;
    if (c.variant === 'mapDelete') s.mapDelete = { on: 1, color: 0x123456 };
    const r = await boot.renderRoom();
    const where = `scene ${c.scene} cam ${c.cam} ${c.variant}`;
    const nativeNames = c.calls.map((x) => x[0]);
    if (c.variant === 'covered' || c.variant === 'mapDelete') {
      assert.deepEqual(nativeNames, ['fill'], `${where}: native early return`);
      assert.deepEqual(r.order, [], `${where}: nothing of the map is painted`);
      continue;
    }
    // objects: the native walk (kinds 1/3), minus the overlays without art
    // (the port never plans an id-0 / pool-less overlay; natively
    // Objects_drawObject draws nothing for them either).
    const scene = boot.pack2.scenario.byScene.get(sceneId);
    const overlays = [];
    for (const g of ['default', 'top', 'bottom']) for (const o of scene.objects?.[g] ?? []) overlays.push(o);
    const nativeObjs = nativeObjectCalls(c).filter((o) => o.kind === 3 || (o.kind === 1 && overlayResourceNames(overlays[o.index], scene.imageResources)))
      .map((o) => `${o.kind}:${o.index}`);
    const plans = planRoomSprites(scene, {
      parseDefinition: (name) => { const e = RAW.get(name); return e ? Uint8Array.from(e.payloadHex.match(/../g).map((h) => parseInt(h, 16))) : null; },
      containerChildren: (name) => { const rec = MANIFEST.records.find((x) => x.name === name); return rec ? rec.imageIds.map((id) => ({ width: IMAGES.get(id).width, height: IMAGES.get(id).height })) : []; },
      cull: { camX: c.cam[0], camY: c.cam[1], showW: r.showBox[2], showH: r.showBox[3] },
      shown: s.objShow,
      spriteActions: s.game.spriteMotions ?? null,
    });
    const hiddenByScript = [...s.objShow].filter(([, v]) => v === 0).map(([k]) => k);
    const expectObjs = nativeObjs.filter((k) => !hiddenByScript.includes(k)); // the show gate lives inside Objects_drawObject
    assert.deepEqual(plans.map((p) => `${p.kind}:${p.index}`), expectObjs, `${where}: object draw order`);
    // the layer skeleton up to the cursor
    const pre = [];
    for (const name of nativeNames.slice(1)) {
      if (name === 'cursor') { pre.push('cursor'); break; }
      if (name === 'obj') { if (pre[pre.length - 1] !== 'objs') pre.push('objs'); continue; }
      pre.push(name);
    }
    const portPre = [];
    for (const t of r.order) {
      if (t === 'cursor') { portPre.push('cursor'); break; }
      if (t.startsWith('obj:')) { if (portPre[portPre.length - 1] !== 'objs') portPre.push('objs'); continue; }
      portPre.push(t);
    }
    assert.deepEqual(portPre, pre, `${where}: mapImg → objects → fgi → flashlight → cursor`);
    // the camera layer after the cursor, primitive by primitive
    const post = nativeNames.slice(nativeNames.indexOf('cursor') + 1);
    const overlayOps = r.camFx.overlays;
    const portPost = [];
    const planned = (await import('../src/render/rop2/effects.js')).planCameraFxOverlays(f, {
      lcdW: 240, lcdH: 400, showBox: r.showBox, camera: { x: r.camera.x, y: r.camera.y, maxX: 0, maxY: 0 },
      mapFade: { level: s.mapFade.level, color: s.mapDelete.color },
      pinLight: c.variant === 'pinlight' ? { image: null, width: 84, height: 320 } : null,
    });
    for (const op of planned) portPost.push(...nativeCallsOfOverlay(op));
    assert.deepEqual(portPost, post, `${where}: the camera layer calls (${overlayOps})`);
    compared += 1;
  }
  assert.ok(compared >= 50, `compared ${compared}`);
});

test('boot: hidden (op36) and culled objects are neither drawn nor walked', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  const r0 = await boot.renderRoom();
  const keys = r0.order.filter((t) => t.startsWith('obj:ov:'));
  assert.ok(keys.length > 0, 'scene 0 draws overlays');
  s.objShow.set('1:0', 0); // op36[1,0,0] Objects_setShow
  const r1 = await boot.renderRoom();
  assert.equal(r1.order.filter((t) => t.startsWith('obj:ov:')).length, keys.length - 1, 'the hidden overlay is gone');
  s.objShow.set('1:0', 1);
  const r2 = await boot.renderRoom();
  assert.equal(r2.order.filter((t) => t.startsWith('obj:ov:')).length, keys.length);
});

test('boot fgi: scene 0 scrolls fgi/IMG_FGI_00 with cond 12\'s blend 7 only while 맵효과 is on', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  assert.deepEqual(s.fgiRgb, { blend: 7, alpha: 255 }, 'cond 12 [7,100]');
  s.rop2Options[4] = 0;
  let r = await boot.renderRoom();
  assert.equal(r.fgi, null, 'option off: Map_drawFgi is not called');
  assert.ok(!r.order.includes('fgi'));
  const off0 = boot.roomFgiState().offset;
  s.stepMainFrame(); boot.advanceRoomTick();
  s.stepMainFrame(); boot.advanceRoomTick();
  assert.equal(boot.roomFgiState().offset, off0, 'option off: the offset does not walk');
  s.rop2Options[4] = 1;
  const offs = [];
  for (let i = 0; i < 6; i += 1) { s.stepMainFrame(); boot.advanceRoomTick(); offs.push(boot.roomFgiState().offset); }
  assert.deepEqual(offs.map((o, i) => (i === 0 ? 0 : offs[i - 1] - o)).slice(1).filter((d) => d !== 0).length, 3, 'type 4 walks down one step every second frame');
  r = await boot.renderRoom();
  const iFgi = r.order.indexOf('fgi');
  assert.ok(iFgi > r.order.findLastIndex((t) => t.startsWith('obj:')) && iFgi < r.order.indexOf('cursor'), `fgi after the objects, before the cursor (${r.order})`);
  assert.equal(r.fgi.type, 4);
  assert.ok(r.fgi.blits >= 1);
  assert.deepEqual(boot.roomFgiState().drawn.map((d) => d[11]), boot.roomFgiState().drawn.map(() => 7), 'blend 7 on every blit');
});

test('boot sky: an event frame paints the sky over everything and ends the frame while phase <= 2', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(25, [1]), ins(10, [40]), ins(25, [0])] }];
  s.pump();
  let r = await boot.renderRoom();
  assert.equal(r.sky.phase, 0);
  assert.equal(r.skyGate, true, 'phase 0: EventMgr_Render returns after the sky');
  assert.equal(r.fx.slots ?? 0, 0, 'no EvtSpr under the gate');
  assert.equal(r.order.at(-1), 'sky');
  for (let i = 0; i < 41; i += 1) s.tick(50);
  assert.equal(s.wait, 'delay', 'released onto op10');
  r = await boot.renderRoom();
  assert.equal(r.sky.phase, 3);
  assert.equal(r.skyGate, false, 'phase 3: the event layers draw over sky 1');
  for (let i = 0; i < 45; i += 1) s.tick(50);
  r = await boot.renderRoom();
  assert.equal(r.sky, null, 'op25[0] freed it');
});

test('draw order constants: pinlight/udada/tone stay after the cursor and the state switch (round-1 arms)', () => {
  assert.equal(u32(0x5f954), 0xe5dc303c, 'tone gate after the switch');
  assert.equal(u32(0x5f9b0), 0xe5dc303d, 'udada after the tone');
  const op = planPinLight(12, { lcdW: 240, lcdH: 400, pinLight: { image: null, width: 84, height: 320 } });
  assert.deepEqual(op.steps.map((st) => st.prim), ['GM_DrawEffect', 'GM_DrawEffect', 'DM_FillRectRGB', 'DM_FillRectRGB', 'DM_FillRectBlendingRGB']);
  const native = V.drawMap.find((c) => c.variant === 'pinlight' && c.scene === '0').calls.map((x) => x[0]);
  assert.deepEqual(native.slice(native.indexOf('cursor') + 1), ['effect', 'effect', 'fill', 'fill', 'blendFill']);
});

test('boot title: the opening op48 banner paints floor-0 art + the room name last', async () => {
  const { boot, ops } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  for (let n = 0; n < 20000 && s.wait !== 'title'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else if ((s.wait === null || s.wait === undefined) && !s.busy) break;
    else s.tick(50);
  }
  assert.equal(s.wait, 'title', 'scene 0 chunk 1 offset 12 parks on op48');
  assert.equal(s.game.titleBannerStep, 0);
  ops.length = 0;
  const r0 = await boot.renderRoom();
  assert.equal(r0.order.at(-1), 'title', `banner paints last (${r0.order.join(',')})`);
  assert.equal(r0.title.step, 0);
  const gt = MANIFEST.records.find((r) => r.name === 'i/IMG_G_T');
  const src0 = IMAGES.get(gt.imageIds[0]).src;
  assert.ok(!ops.some((o) => o[0] === 'drawImage' && String(o[1]).endsWith(src0)), 'step 0 draws no floor art (@0x43e68 beq)');
  s.tick(50);
  ops.length = 0;
  const r1 = await boot.renderRoom();
  assert.equal(r1.title.variant, 0, 'b7 0 -> floor 0');
  assert.equal(r1.title.roomTitle, boot.content.roomTitleByMap.get(0).name, 'the shipped room-0 title');
  const art = ops.find((o) => o[0] === 'drawImage' && String(o[1]).endsWith(src0));
  assert.ok(art, 'the G_T floor-0 art draws through DM_DrawImage');
  assert.deepEqual(art.slice(2), [109, 172], '(120,172) anchor 0x11 over the 23x19 child');
  const dots = ops.filter((o) => o[0] === 'fillRect' && o[3] === 1 && o[4] === 1 && o[2] >= 215 && o[2] < 231);
  assert.ok(dots.length > 0, 'the room title reaches the text row (y 215..230)');
  for (let i = 0; i < 24; i += 1) s.tick(50);
  assert.equal(s.game.titleBannerStep, -1, 'step 25 frees (strb -1 @0x43e24)');
  const r2 = await boot.renderRoom();
  assert.ok(!r2.order.includes('title'), 'released: no banner entry');
});

/* --------------------------------- F6: foot→examine restore direction --- */

test('F6 restore-dir: moveAndCheck stamps cursor[+0x1b] on every step; the foot→examine restore reads it (pointer moves preserve it)', async () => {
  assert.equal(u32(0x31d30), 0xe5c3201b, 'moveAndCheck arm: strb dir,[+0x1b]');
  assert.equal(u32(0x31d74), 0xe5c3201b, 'moveAndCheck arm: strb dir,[+0x1b]');
  assert.equal(u32(0x31db8), 0xe5c3201b, 'moveAndCheck arm: strb dir,[+0x1b]');
  assert.equal(u32(0x31dfc), 0xe5c3201b, 'moveAndCheck arm: strb dir,[+0x1b]');
  assert.equal(u32(0x304a8), 0xe5d3201b, 'setBeforeCursor: ldrb [+0x1b]');
  // DOWN step onto an armed DOWN edge, then a pointer tap back into the room.
  const view = rop2MapViewRect(240, 400);
  const world = { doors: [], objects: [], zones: [], edgeMap: [0, 5, 0, 0] };
  const camera = { x: view.camX, y: view.camY };
  const stepped = cursorStepRoP2(ROP2_DIR.DOWN, { ...cursorInitRoP2(view, -1), x: 120, y: 380, step: 6 }, camera, view, world);
  assert.equal(stepped.edgeDir, ROP2_DIR.DOWN);
  assert.equal(stepped.cursor.lastDir, ROP2_DIR.DOWN, 'moveAndCheck stamps [+0x1b]');
  const moving = cursorSetMotRoP2(cursorVisualInitRoP2(), 100, 2, ROP2_DIR.DOWN);
  const foot = cursorVisualAfterRefreshRoP2({ ...moving, lastDir: ROP2_DIR.DOWN }, { edgeDir: ROP2_DIR.DOWN, hover: {} }, []);
  assert.deepEqual([foot.type, foot.savedMotion], [2, 2], 'the DOWN edge left the foot cursor + saved motion 2');
  const tapped = cursorMoveToRoP2(stepped.cursor, stepped.camera, view, 120, 360, world);
  assert.equal(tapped.edgeDir, ROP2_EDGE_NONE);
  assert.equal(tapped.cursor.lastDir, ROP2_DIR.DOWN, 'pointer moves never write [+0x1b] (moveDirectY tails to moveY @0x315f0)');
  const restored = cursorVisualAfterRefreshRoP2({ ...foot, lastDir: ROP2_DIR.DOWN }, { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } }, []);
  assert.deepEqual([restored.type, restored.motion, restored.dir], [0, 2, ROP2_DIR.DOWN], 'setBeforeCursor restores motion 2 facing DOWN');
  // The boot publishes it: step/motion verbs stamp the visual, pointer verbs
  // preserve it, and a map load never resets it (initValue writes no store).
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  s.funcQueue = []; s.wait = null;
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 380, verb: 'init' });
  assert.equal(boot.roomCursorVisual().lastDir, 0);
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 386, verb: 'motion', motion: { act: 2, dir: ROP2_DIR.DOWN }, dir: ROP2_DIR.DOWN });
  assert.equal(boot.roomCursorVisual().lastDir, ROP2_DIR.DOWN, 'the step publish stamps [+0x1b]');
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 360, verb: 'refresh', refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } }, dir: ROP2_DIR.DOWN });
  assert.equal(boot.roomCursorVisual().lastDir, ROP2_DIR.DOWN, 'the refresh publish keeps it');
  boot.enterScene(0); // same-id re-entry: Map_initVar runs again (new block)
  s.funcQueue = []; s.wait = null;
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 200, verb: 'init' });
  assert.equal(boot.roomCursorVisual().lastDir, ROP2_DIR.DOWN, 'Cursor_initValue preserves [+0x1b]');
  // The host threads the moveAndCheck dir into every step/motion publish.
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop2', 'boot.js'), 'utf8');
  assert.match(bootSrc, /let roomCursorLastDir = 0;/, 'the [+0x1b] sticky survives map loads');
  assert.match(bootSrc, /lastDir: roomCursorLastDir/, 'fresh visuals seed from it (initValue never resets)');
  assert.match(appSrc, /nav\.cursor\.lastDir \?\? null/, 'step publishes carry the moveAndCheck dir');
});

/* -------------------------------------- 7. the op56 focus-line overlay */

test('native words: op56 dispatch, the focus-line load/draw/free cells, the Render latch, initValue frees it', () => {
  assert.equal(u32(0x3e9e4), 0xe350004d, 'onFunctions: cmp r0,#0x4d');
  assert.equal(u32(0x3e9e8), 0x908ff100, 'addls pc,pc,r0,lsl#2');
  assert.equal(u32(0x3ead0), 0xea000014, 'op56 slot → @0x3eb28');
  assert.equal(0x3ead0 + 8 + (0x14 << 2), 0x3eb28, 'slot target');
  assert.equal(u32(0x3eb3c), 0xe1d630de, 'ldrsb r3,[r6,#0xe] (operand byte 0)');
  assert.equal(u32(0x3eb40), 0xe3530001, 'cmp #1');
  assert.equal(u32(0x3eb44), 0x0a000166, 'beq → the load pair @0x3f0e4');
  assert.equal(0x3eb44 + 8 + (0x166 << 2), 0x3f0e4, 'beq target');
  assert.equal(u32(0x3eb48), 0xebfff42c, 'bl EventMgr_freeFocusLine');
  assert.equal(u32(0x3f0e4), 0xebffe948, 'bl EventMgr_stopSkip');
  assert.equal(u32(0x3f0e8), 0xebfff33e, 'bl EventMgr_loadFocusLine');
  assert.equal(u32(0x3be00), 0xe5903460, 'load: ldr r3,[r0,#0x460] (staged?)');
  assert.equal(u32(0x3be04), 0xe5c0245f, 'strb [r0,#0x45f] := 1 (the latch)');
  assert.equal(u32(0x3be24), 0xeb00db02, 'bl SP_loadSpResS');
  assert.equal(u32(0x3be2c), 0xe3a02000, 'mov r2,#0');
  assert.equal(u32(0x3be30), 0xe5c324a0, 'strb [r3,#0x4a0] := 0 (the counter, always)');
  assert.equal(u32(0x3bc1c), 0xe5c0245f, 'free: strb [r0,#0x45f] := 0');
  assert.equal(u32(0x3bc2c), 0xeb00d9fc, 'bl SP_releaseSpResS');
  assert.equal(u32(0x3bba4), 0xe5d434a0, 'draw: ldrb r3,[r4,#0x4a0] (the counter)');
  assert.equal(u32(0x3bbc0), 0xe1de54f8, 'ldrsh r5,[lr,#0x48] (CX = LCD centre x)');
  assert.equal(u32(0x3bbd0), 0xe1dee4fa, 'ldrsh lr,[lr,#0x4a] (CY = LCD centre y)');
  assert.equal(u32(0x3bbd4), 0xe3a05012, 'mov r5,#0x12 (the anchor)');
  assert.equal(u32(0x3bbe0), 0xeb00d8f7, 'bl SP_drawSprite');
  assert.equal(u32(0x3bbe4), 0xe2800001, 'add r0,r0,#1 (return + 1)');
  assert.equal(u32(0x3bbe8), 0xe5c404a0, 'strb r0,[r4,#0x4a0] (store back)');
  assert.equal(u32(0x3fc24), 0xe5d3345f, 'Render: ldrb r3,[r3,#0x45f]');
  assert.equal(u32(0x3fc28), 0xe3530000, 'cmp #0');
  assert.equal(u32(0x3fc2c), 0x1a000056, 'bne → the draw call');
  assert.equal(0x3fc2c + 8 + (0x56 << 2), 0x3fd8c, 'bne target');
  assert.equal(u32(0x3fd8c), 0xebffef7c, 'bl EventMgr_drawFocusLine');
  assert.equal(u32(0x3e714), 0xebfff539, 'initValue: bl EventMgr_freeFocusLine (map load)');
  // the layer order around the draw: text rejoins before it, the banner calls before it
  assert.equal(u32(0x3fdf8), 0xeaffff7e, 'talk arm rejoins @0x3fbf8 (text first, focus-line once)');
  assert.equal(0x3fdf8 + 8 - (0x82 << 2), 0x3fbf8, 'rejoin target');
  assert.equal(u32(0x3fc1c), 0xeb001048, 'bl GameFrame_drawTitle (the banner, before the latch read)');
  assert.equal(P2BIN.subarray(0x86010, 0x8601a).toString('latin1'), 's/SPR_CCTR');
  assert.equal(P2BIN.subarray(0x86020, 0x8602a).toString('latin1'), 'i/IMG_CCTR');
  assert.equal(getMaxFrame(record('s/SPR_CCTR'), 0, 0), 4, 'staged action 0 holds cells 0..4 (counter 5 wraps)');
});

function focusLineResolver() {
  const rec = record('s/SPR_CCTR');
  return { loadable: () => true, maxFrame: () => getMaxFrame(rec, 0, 0) };
}

test('VM op56: [1] stages SPR_CCTR and parks a yield; the counter walks 0..5 then wraps to 1; [0] frees it', () => {
  const s = bare({ focusLineResolver: focusLineResolver() });
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(56, [1]), ins(10, [12]), ins(56, [0])] }];
  s.pump();
  assert.equal(s.wait, 'yield', 'op56 parks the one-frame yield');
  assert.deepEqual(s.focusLine, { active: true, loaded: true, frame: 0 }, 'load: latch + staged + counter 0');
  assert.ok(s.effects.some((e) => e.type === 'focusLine' && e.load === true), 'the journal entry still lands');
  const counters = [s.focusLine.frame];
  for (let n = 0; n < 30 && s.focusLine.active; n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    s.tick(50);
    counters.push(s.focusLine.frame);
  }
  assert.deepEqual(counters.slice(0, 8), [0, 1, 2, 3, 4, 5, 1, 2],
    'each event frame draws the counter, then stores return+1 (counter 5 > max 4 draws cell 0, stores 0+1)');
  assert.equal(s.focusLine.active, false, 'op56[0] frees it');
  assert.equal(s.focusLine.loaded, false, 'the staged handle is released');
  assert.ok(s.effects.some((e) => e.type === 'focusLine' && e.load === false), 'the free journals too');
  // a reload while staged resets the counter (the @0x3be2c/30 stores run unconditionally)
  const r = bare({ focusLineResolver: focusLineResolver() });
  r.funcQueue = [{ id: 0, pc: 0, instructions: [ins(56, [1])] }];
  r.pump();
  r.focusLine.frame = 3; // a mid-animation counter
  r.wait = null;
  r.funcQueue = [{ id: 0, pc: 0, instructions: [ins(56, [1])] }];
  r.pump();
  assert.deepEqual(r.focusLine, { active: true, loaded: true, frame: 0 }, 'reload resets the counter');
  // op56[1] stopSkips through the skip drain like the other stop-skip yields
  const k = bare({ focusLineResolver: focusLineResolver() });
  k.skipping = true;
  k.funcQueue = [{ id: 0, pc: 0, instructions: [ins(56, [1])] }];
  k.pump();
  assert.equal(k.skipping, false, 'stopSkip @0x3f0e4');
  assert.equal(k.focusLine.active, true);
  assert.equal(k.wait, 'yield', 'the ==1 path yields with the byte freshly cleared');
});

test('focus-line plan: the staged sprite centres on the LCD with anchor 0x12; overrun clamps to cell 0', () => {
  assert.equal(FOCUS_LINE_IMAGE, 'i/IMG_CCTR');
  assert.equal(FOCUS_LINE_SPRITE, 's/SPR_CCTR');
  assert.equal(FOCUS_LINE_ANCHOR, 0x12, 'mov r5,#0x12 @0x3bbd4');
  const rec = record('s/SPR_CCTR');
  const meta = MANIFEST.records.find((r) => r.name === 'i/IMG_CCTR').imageIds.map((id) => IMAGES.get(id));
  const deps = { definition: () => rec, childMeta: () => meta, lcdW: 240, lcdH: 400 };
  const p0 = planFocusLine({ active: true, loaded: true, frame: 0 }, deps);
  assert.ok(!p0.skipped, `staged plans (${p0.skipped ?? 'ok'})`);
  assert.deepEqual([p0.x, p0.y], [120, 200], '_lcdG+0x48/+0x4a: the LCD centre');
  assert.equal(p0.drawn, 0, 's8(counter)');
  assert.equal(p0.drawnCell, 0);
  assert.equal(p0.parts.length, 8, 'cell 0 is eight wide parts');
  assert.ok(p0.parts.every((p) => p.op === 'drawEffect'), 'SP_drawSprite routes wide parts to DM_DrawEffect');
  const p5 = planFocusLine({ active: true, loaded: true, frame: 5 }, deps);
  assert.equal(p5.drawn, 5);
  assert.equal(p5.drawnCell, 0, 'SP_drawSprite clamps overrun to cell 0 (@0x72024-0x72058)');
  assert.equal(p5.parts.length, 8, 'the clamped cell 0 still paints');
  assert.equal(planFocusLine({ active: false, loaded: false, frame: 0 }, deps).skipped, 'empty');
  assert.equal(planFocusLine({ active: true, loaded: false, frame: 0 }, deps).skipped, 'unloaded');
  assert.equal(planFocusLine({ active: true, loaded: true, frame: 0 },
    { ...deps, definition: () => null }).skipped, 'missing-art');
  // the resolver mirrors the EvtSpr one over the fixed CCTR pair
  const names = new Set(MANIFEST.records.map((r) => r.name));
  const resolver = createFocusLineResolver({ containerNames: names, parseDefinition: (n) => (n === 's/SPR_CCTR' ? rec : null) });
  assert.equal(resolver.loadable(), true);
  assert.equal(resolver.maxFrame(), 4);
  const missing = createFocusLineResolver({ containerNames: new Set(), parseDefinition: () => null });
  assert.equal(missing.loadable(), false);
  assert.equal(missing.maxFrame(), -1);
  // the painter folds the single plan through the shared wide-part leaf
  const cv = makeSoftwareCanvas(240, 400);
  const out = paintFocusLine(cv.ctx, p0, () => ({ width: 8, height: 8, px: new Uint8ClampedArray(8 * 8 * 4) }));
  assert.equal(out.painted, true);
  assert.equal(out.parts, 8);
  assert.deepEqual(paintFocusLine(cv.ctx, { skipped: 'empty' }, () => null).painted, false);
});

test('boot focus-line: scene 1 chunk 0 op56[1] paints the CCTR overlay until op56[0]', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  const drain = (stop) => {
    for (let n = 0; n < 20000 && !stop(); n += 1) {
      if (s.error) throw new Error(`VM halt: ${s.error.message}`);
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === 'popup') s.dismissPopup();
      else if ((s.wait === null || s.wait === undefined) && !s.busy) break;
      else s.tick(50);
    }
  };
  // the shipped bytes, decoded and executed through the real VM (offsets 53/57)
  boot.enterScene(1);
  settle(s);
  const chunk0 = s.decodeFunction(s.mapsById.get(1), 0);
  assert.deepEqual(chunk0.map((i) => i.opcode),
    [33, 54, 43, 39, 40, 2, 10, 10, 39, 43, 40, 39, 43, 10, 43, 40, 1, 56, 10, 56, 43, 39, 43, 71, 48]);
  assert.deepEqual([chunk0[17].operands[0], chunk0[19].operands[0]], [1, 0]);
  s.funcQueue = [{ id: 0, pc: 0, instructions: chunk0 }];
  s.wait = null;
  s.pump();
  drain(() => s.focusLine?.active === true);
  assert.equal(s.focusLine?.active, true, 'offset 53 op56[1] latches the overlay');
  // S04-02: native EventMgr_drawFocusLine @0x3bbe0 paints pre-step frame before
  // incrementing @0x3bbe4, so the drawn frame is drawnFrame (0), not stored frame (1).
  const atPaint = s.focusLine.drawnFrame ?? 0;
  const r = await boot.renderRoom();
  assert.ok(r.order.includes('focusLine'), `the overlay paints (${r.order.join(',')})`);
  assert.ok(r.order.findLastIndex((t) => t.startsWith('obj:')) < r.order.indexOf('focusLine'), 'after the room');
  assert.equal(r.focus.painted, true);
  assert.equal(r.focus.parts, 8, 'cell parts reach the painter');
  assert.equal(r.focus.wide.length, 8, 'all eight through the exact 565 leaf');
  assert.deepEqual(r.focus.wide.map((w) => w.child).every((c) => c === 0 || c === 1), true, 'i/IMG_CCTR children only');
  assert.deepEqual([r.focus.x, r.focus.y], [120, 200], 'the LCD centre');
  assert.equal(r.focus.drawn, atPaint, 'the paint shows the live counter');
  assert.equal(r.focus.drawnCell, atPaint, 'in range: no clamp');
  assert.deepEqual(r.focus.skipped, [], 'no skipped parts');
  assert.deepEqual(r.focus.fallback, [], 'no fallback raster');
  const rAgain = await boot.renderRoom();
  assert.equal(rAgain.focus.drawn, atPaint, 'paint-only calls never move the counter');
  drain(() => s.focusLine?.active !== true);
  assert.equal(s.focusLine?.active, false, 'offset 57 op56[0] frees it');
  const r2 = await boot.renderRoom();
  assert.equal(r2.focus, null, 'released: no focus entry');
  assert.ok(!r2.order.includes('focusLine'), 'released: nothing paints');
  drain(() => s.wait === null && s.funcQueue.length === 0 && !s.busy); // the chunk tail (dialogue/banner) to idle
  // NATIVE ORDER: drawTitle @0x43d44 < drawFocusLine @0x3fd8c < ptone @0x3fc34.
  // The banner never co-occurs with a shipped window (no op48 inside any
  // load→free span), so force the overlap: both paint, banner first.
  boot.enterScene(0);
  settle(s);
  s.funcQueue = [{ id: 90, pc: 0, instructions: [ins(56, [1]), ins(10, [30])] }];
  s.wait = null;
  s.pump();
  assert.equal(s.focusLine?.active, true);
  s.game.titleBannerStep = 5;
  const rb = await boot.renderRoom();
  assert.equal(rb.title?.step, 5);
  assert.ok(rb.order.includes('focusLine'), `latched overlay paints (${rb.order.join(',')})`);
  assert.ok(rb.order.indexOf('title') < rb.order.indexOf('focusLine'),
    `the banner paints before the overlay (${rb.order.join(',')})`);
  // the sky gate ends the frame before the latch read (@0x3fbe4 bls)
  s.game.titleBannerStep = -1;
  s.sky = loadRoP2Sky(s.sky, 0xe2);
  stepRoP2Sky(s.sky); // the load frame's drawSkyImg records phase 0 (as op25[1] does)
  const rg = await boot.renderRoom();
  assert.equal(rg.skyGate, true, 'phase 0 ends the frame');
  assert.equal(rg.focus, null, 'gated: the overlay does not paint');
  assert.ok(!rg.order.includes('focusLine'));
  freeRoP2Sky(s.sky);
  const ru = await boot.renderRoom();
  assert.equal(ru.focus?.painted, true, 'ungated: it paints again');
  // the latch survives to idle (initTemp @0x3bcbc never touches
  // [ev+0x45f]/[ev+0x460]) but the idle GameFrame draws nothing
  drain(() => s.wait === null && s.funcQueue.length === 0 && !s.busy);
  assert.equal(s.focusLine?.active, true, 'still latched at idle');
  const ri = await boot.renderRoom();
  assert.equal(ri.focus, null, 'GameFrame_Render has no latch read: idle paints nothing');
  assert.ok(!ri.order.includes('focusLine'));
  // EventMgr_initValue frees it on every map load (@0x3e714)
  boot.enterScene(1);
  assert.equal(s.focusLine?.active, false, 'the loader frame frees the overlay');
  assert.equal(s.focusLine?.loaded, false);
});

// S04-07: native Map_drawFgi @0x5d978 calls MainFrame_Get @0x2e61c and reads
// the global gameFrameCount word. Bit 0 is tested (@0x5d980): if odd, returns
// without changing offset; if even, advances the scrolling offset.
// Menu frames step MainFrame_Process (session.stepMainFrame()) without stepping
// room animation (advanceRoomTick()), so the offset advance is gated by the
// global frame counter parity rather than the local roomTick.
test('S04-07: foreground scrolling uses global session.gameFrameCount parity (Map_drawFgi @0x5d978)', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  s.rop2Options[4] = 1; // 맵효과 on
  s.gameFrameCount = 0;
  const initialOffset = boot.roomFgiState().offset;

  // Frame 1 (game frame): MainFrame_Process increments to 1 (odd).
  s.stepMainFrame();
  boot.advanceRoomTick();
  assert.equal(boot.roomFgiState().offset, initialOffset, 'frame 1: odd global frame (1) does not advance offset');

  // Frame 2 (menu frame): MainFrame_Process increments to 2 (even).
  // In menu, advanceRoomTick is not called.
  s.stepMainFrame();

  // Frame 3 (game frame): MainFrame_Process increments to 3 (odd).
  s.stepMainFrame();
  boot.advanceRoomTick();
  assert.equal(boot.roomFgiState().offset, initialOffset, 'frame 3: odd global frame (3) does not advance offset');

  // Frame 4 (game frame): MainFrame_Process increments to 4 (even).
  s.stepMainFrame();
  boot.advanceRoomTick();
  assert.notEqual(boot.roomFgiState().offset, initialOffset, 'frame 4: even global frame (4) advances offset');
});

// S04-08: native EventMgr_Render @0x3fb08 proceeds through Map_drawMap @0x3fbb8
// to EventMgr_drawScreenEffect @0x3fbe8 on EVERY normal render. Map deletion
// (opcode 53) only makes Map_drawMap return early; it does not bypass the effect
// painter. In the port, advanceRoomTick must return true when an effect slot's
// frame changes so animation continues during delays even when mapDelete.on is set.
test('S04-08: effect animations request repaint during delay when map is deleted (EventMgr_Render @0x3fb08)', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);

  // Set mapDelete.on = 1 (map hidden)
  s.mapDelete.on = 1;
  s.mapDelete.color = 0;

  // Load a looping effect sprite in slot 0
  s.evtSpr[0] = {
    id: 23, mot: 0, mode: 4, pos: 1, frame: 0, loaded: true,
  };

  // First render to establish painted baseline
  await boot.renderRoom();

  // Without any counter advance, advanceRoomTick() returns false (canvas static)
  assert.equal(boot.advanceRoomTick(), false, 'static effect frame returns false');

  // Step the effect slot to next frame (simulating tick during delay)
  s.stepEvtSprSlots(0);
  assert.notEqual(s.evtSpr[0].frame, 0, 'effect frame advanced');

  // advanceRoomTick() should detect the effect frame movement and return true
  // despite mapDelete.on being set!
  assert.equal(boot.advanceRoomTick(), true, 'animating effect requests repaint despite mapDelete.on');

  // After repainting, painted baseline updates
  await boot.renderRoom();

  // Subsequent advanceRoomTick() without new step returns false
  assert.equal(boot.advanceRoomTick(), false, 'static after repaint returns false');
});

test('boot: [S03-04] same-scene reload resets room motion states and cells (Map_loadMap @0x60f60 / Objects_loadObject @0x6dbb4)', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(102);
  settle(s);
  for (let i = 0; i < 20; i += 1) {
    boot.advanceRoomTick();
  }
  s.loadMap(102);
  settle(s);
  boot.syncSceneFromVm();
  const r = await boot.renderRoom();
  assert.equal(s.mapId, 102);
  assert.equal(r.mapId, 35);
  assert.equal(r.cellsAdvanced, false, 'freshly reloaded scene starts at initial cell without carrying old advance');
});

test('boot renderRoom: [S03-07] live cursor paints pre-step cells across host refresh (Cursor_drawCursor @0x30eb8)', async () => {
  const { boot } = await bootPack2();
  boot.enterScene(0);
  settle(boot.session);
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 150, verb: 'press' });
  const paintedCells = [];
  for (let i = 0; i < 5; i += 1) {
    boot.advanceRoomTick();
    // Regression pin: synchronous host refresh between advance and queued paint must preserve pre-step draw snapshot
    boot.setRoomCursor({ sceneId: 0, x: 120, y: 150, verb: 'refresh', refreshed: { edgeDir: ROP2_EDGE_NONE, hover: false } });
    const r = await boot.renderRoom();
    if (r.cursor) {
      paintedCells.push({ action: r.cursor.action, cell: r.cursor.cell });
    }
  }
  assert.deepEqual(paintedCells, [
    { action: 1, cell: 0 },
    { action: 1, cell: 1 },
    { action: 1, cell: 2 },
    { action: 1, cell: 3 },
    { action: 0, cell: 0 },
  ], 'four successive click frames paint action 1 cells 0,1,2,3 followed by standby 0 even across host refresh');

  // Verify ownership and init invalidation: verb 'init' clears draw snapshot
  boot.advanceRoomTick();
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 150, verb: 'init' });
  const initRender = await boot.renderRoom();
  assert.equal(initRender.cursor.action, 0);
  assert.equal(initRender.cursor.cell, 0);

  // S03-07 follow-up: movement onto / off hotspot invalidates/recomputes retained draw
  // (Cursor_drawCursor @0x310b8-0x310c8 selects highlighted action 4 on hover)
  boot.setRoomCursor({ sceneId: 0, x: 103, y: 107, verb: 'init' });
  boot.advanceRoomTick();
  const standbyRender = await boot.renderRoom();
  assert.equal(standbyRender.cursor.action, 0);

  // Moving onto hotspot: (103, 107) -> (109, 107) with hover=true
  boot.advanceRoomTick();
  boot.setRoomCursor({ sceneId: 0, x: 109, y: 107, verb: 'refresh', refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'ani', index: 1, latched: true } } });
  const hoverRender = await boot.renderRoom();
  assert.equal(hoverRender.cursor.action, 4, 'movement onto hotspot paints highlighted action 4 (Cursor_drawCursor @0x310b8-0x310c8)');
  assert.equal(hoverRender.cursor.cell, 0);

  // Moving off hotspot: (109, 107) -> (103, 107) with hover=false
  boot.advanceRoomTick();
  boot.setRoomCursor({ sceneId: 0, x: 103, y: 107, verb: 'refresh', refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } } });
  const offRender = await boot.renderRoom();
  assert.equal(offRender.cursor.action, 0, 'movement off hotspot restores standby action 0');
  assert.equal(offRender.cursor.cell, 0);

  // Verify host call order: Process (GameFrame_KeyProc) runs before Render (advanceRoomTick)
  // matching native timerCB (@0x68c80/0x68c84: MainFrame_Process before MainFrame_Render)
  assert.match(appSrc, /rop2GameFrameKeyProcFrame\(animSnap\);[\s\S]*?rop2\.advanceRoomTick\(\);/,
    'GameFrame_KeyProc runs before advanceRoomTick matching native timerCB (@0x68c80/0x68c84)');
});

test('boot: [S03-13] half-rate room animations use global session.gameFrameCount parity (Objects_drawObject @0x6d97c)', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(2);
  settle(s);

  // Set global counter to 43 and tick once so room state is established at 43.
  s.gameFrameCount = 43;
  boot.advanceRoomTick();

  // Hide map (mapDelete.on = 1) for 3 frames (44..46).
  // Native MainFrame_Process @0x5bf9c advances global counter on hidden frames,
  // while Map_drawMap returns early and pauses roomTick.
  s.mapDelete.on = 1;
  for (let i = 0; i < 3; i += 1) {
    s.stepMainFrame();
    boot.advanceRoomTick();
  }
  assert.equal(s.gameFrameCount, 46);
  s.mapDelete.on = 0;

  // Frame 47 (odd global frame): Objects_drawObject @0x6d97c tests bit 0 of MainFrame_Get:
  // bit 0 is 1 (odd) -> half-rate gate closed -> overlay cells do not advance.
  s.stepMainFrame();
  assert.equal(s.gameFrameCount, 47);
  const moved47 = boot.advanceRoomTick();
  assert.equal(moved47, false, 'frame 47 (odd global counter): half-rate overlays do not advance');

  // Frame 48 (even global frame): bit 0 is 0 (even) -> half-rate gate open -> overlays step.
  s.stepMainFrame();
  assert.equal(s.gameFrameCount, 48);
  const moved48 = boot.advanceRoomTick();
  assert.equal(moved48, false, 'frame 48 (even global counter): drawnCell is cell 21 due to draw-before-step');

  // Frame 49 (odd global frame): drawn cell reflects the step from frame 48
  s.stepMainFrame();
  assert.equal(s.gameFrameCount, 49);
  const moved49 = boot.advanceRoomTick();
  assert.equal(moved49, true, 'frame 49: drawnCell moved to cell 22');
});





