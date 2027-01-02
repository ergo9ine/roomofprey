// Consolidated unit suite (8 source files): tests/unit/rop3/rop3-native-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { hexToBytes } from '../../../src/platform/classic/opening.js';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { advanceRoP3Audio, createRoP3AudioAdapter, initialRoP3AudioState } from '../../../src/packs/rop3/application/audio-policy.js';
import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { createMiniGame as createRoP3MiniGame } from '../../../src/packs/rop3/domain/minigames/index.js';
import * as mini from '../../../src/packs/rop3/domain/minigames/index.js';
import { MINI_ACT_BASE, pointTimePressKey } from '../../../src/packs/rop3/application/minigames/touch.js';
import { decodeRoP3FunctionChunk, FUNCTION_WIDTHS_ROP3, ROP3_GEOMETRY } from '../../../src/packs/rop3/domain/opcode.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import { getSwitchCharRop3, getSwitchEventRop3, getSwitchMissionRop3, getSwitchSelectRop3, setSwitchEventRop3 } from '../../../src/packs/rop3/domain/state.js';
import { assertRoP3RouteWidths, ROP3_FUNCTION_ROUTES, ROP3_SKIP_STOP_OPS, ROP3_TRIGGER_GENERIC, ROP3_TRIGGER_OKKEY, ROP3_WAIT_KINDS, RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import * as W3 from '../../../src/packs/rop3/domain/world.js';
import { collMainTapOutcome, endDscTapOutcome, endingTapOutcome, endingWindow, ROP3_COLLECTION_ACT_BASE, ROP3_COLLMAIN, ROP3_COLLMAIN_ROUTES, ROP3_ENDDSC, ROP3_ENDING_MENU } from '../../../src/packs/rop3/presentation/render/collection.js';
import { ROP3_SEETIME_IMAGE, rop3SeeTimeDraws } from '../../../src/packs/rop3/presentation/render/effects.js';
import { describeHudBandDraw, describeHudSituationDraw, hudBandRect, hudZoneMap, paintRoP3HudBand, ROP3_HUD_ACT_TO_KEY, ROP3_HUD_KEY_SEMANTICS, ROP3_HUD_LCD, ROP3_HUD_LEGACY_SOFTKEYS, ROP3_HUD_SITU } from '../../../src/packs/rop3/presentation/render/hud.js';
import { hudTapKey } from '../../../src/packs/rop3/domain/hud-input.js';
import { createGmUiMachine, createPaperMachine, describeGameMenuFrameDraw, gameMenuActOutcome, gameMenuTabSnap, GM_UI_COUNTING, GM_UI_TRANSITIONS, gmBackdropAlphaPct, gmCaption, isMovableSelect, isMovingPaperMot, PAPER_CHAIN, ROP3_ACT_BASE, ROP3_GM_TABS, ROP3_GM_TD_PAGES, ROP3_TAB_VARIANTS, rop3HelpTap, tabStripHitMap } from '../../../src/packs/rop3/presentation/render/menu.js';
import { describeMiniMapDraw, describeMissionDraw, describeTimeLineDraw, leafPagePlan, miniMapTapOutcome, missionKeyOutcome, missionTapOutcome, missionWindow, refuseActivation, ROP3_CHAR_ACTS, ROP3_EXCLUDED_SURFACES, ROP3_FLOOR_MAP_CNT, ROP3_KEYWORD_ACTS, ROP3_LEAF_PAGE_TABLE, ROP3_MINIMAP, ROP3_MISSION, ROP3_QUITGAME_TAP, ROP3_TIMELINE, timelineBankIdx, timelineKeyProcOutcome, timelineSetCurPage, timelineTapOutcome } from '../../../src/packs/rop3/presentation/render/secondary.js';
import { getMaxFrame3 as __imp_3_getMaxFrame3, parseSpriteRecord3 as __imp_2_parseSpriteRecord3 } from '../../../src/packs/rop3/presentation/render/sprite.js';
import { initialRoP3TitleState, stepRoP3Title, titleDrawPhase, titleKeyPress } from '../../../src/packs/rop3/presentation/render/title.js';
import { loadRoP3Catalogs } from '../../../src/packs/rop3/domain/data/catalogs.js';
import * as c3 from '../../../src/packs/rop3/domain/data/catalogs.js';
import { getMaxFrame3 as __imp_1_getMaxFrame3, parseSpriteRecord3 as __imp_0_parseSpriteRecord3 } from '../../../src/packs/rop3/domain/data/sprites.js';
import { ACT_BASE, createRoP3Stu, decodeTouchLayout, TOUCH_PRESS } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3MenuAdapter } from '../../../src/packs/rop3/presentation/ui/index.js';
import { createYesNo, keyPressPopupMsg, ROP3_POPUP_MSG, tapYesNo } from '../../../src/packs/rop3/presentation/ui/popup.js';
import { createRoP3QuickSaveMachine, QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE, requestRoP3QuickSave, SAVE_STATE, SAVE_STEP } from '../../../src/packs/rop3/presentation/ui/quick-save.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { installHostGestureBoundary, observeHostLayout } from '../../../src/ui/gesture-gate.js';
import { drain, loadWorld, newSession } from '../../fixtures/rop3-routes/lib.mjs';
import { createRop3HostContext } from '../../helpers/rop3-host-test-harness.js';
import { decodePngRgba } from '../../helpers/rop2-pixel-oracle.mjs';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop3-s01-06-rng.test.js ---
await __suiteDescribe("rop3-s01-06-rng", async () => {
/** S01-06 — the pack-3 default UM_Rand stream.
 *
 *  Native rule (re-derived from scratch/apk/assets/guest/libroomofprey3.arm32):
 *    UM_Random @0x8f608: ldr the two saved cursors 0xa82b0 (= index 3) and
 *      0xa82b4 (= index 0) into the 31-word additive state table
 *      [0xa8234,0xa82b0); 0x8f638 add the two words (32-bit wrap), 0x8f63c
 *      store the sum back at the first cursor, 0x8f644 return sum >>> 1,
 *      0x8f640-0x8f678 advance both cursors and wrap at the table end.
 *    UM_Rand @0x8f698: UM_Abs (0x8f68c; a no-op for sum>>>1) then the
 *      inclusive remainder lo + value % (hi - lo + 1) through 0x9bad0.
 *    No UM_srand exists in the ELF: the cold .data image is the sequence
 *      start.
 *    MiniGame_Ana_CreateNumber @0x7a194 asks UM_Rand(0,1), (0,2)/(1,9),
 *      (0,2)/(0,8) and (0,9) with the native distinctness re-rolls.
 *    EventMgr_randCurSeeTime @0x44558 (op35 clock scramble state 11) asks
 *      UM_Rand(0,12), (0,59), (0,59).
 *  The expected values below were executed on the original function from the
 *  cold ELF state (UM_Rand 0x8f698 under Unicorn).
 */


const root = fileURLToPath(new URL('../', __TESTS_URL));

const mkMap = (id) => ({
  id, imageId: 0,
  doors: [0, 0, 0, 0, 0].map(() => ({ x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 0, unconfigured: false })),
  conditions: { count: 0, chunks: [] },
  functions: { count: 0, chunks: [] },
  strings: { count: 0, entries: [] },
  objects: { top: [], bottom: [], default: [] },
  sprites: [], imageResources: [],
});
function session() {
  return new RoP3GameSession({
    maps: [mkMap(0)], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}
const execOne = (g, op, operands) => g.execute({ id: 0, pc: 0, instructions: [] }, { opcode: op, operands, offset: 0 });

test('S01-06: the default UM_Rand starts from the cold additive state (op96 id-50 lock code)', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 96, [50, 0, 1]); // GameData_setSwitchEvent tail -> MiniGame_Ana_CreateNumber @0x7a194
  assert.deepEqual([...g.game.analogKey0], [1, 0, 2, 8],
    'UM_Rand cold draws: 0..1 -> 1, 0..2 -> 0, forced k2=2, 0..9 -> 8');
});

test('S01-06: the op35 clock scramble draws the native cold hour/minute/second', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 35, [3, 4, 5, 6]); // setEvtEffWrapTime: state 10 -> 11 after 48 frames
  let frame = null;
  for (let i = 0; i < 200 && frame === null; i += 1) {
    g.tick(50);
    const f = g.snapshot().seeTimeFrame;
    if (f && f.state === 11) frame = f;
  }
  assert.ok(frame, 'the clock reached EventMgr_randCurSeeTime state 11');
  assert.deepEqual([frame.hour, frame.min, frame.sec], [5, 54, 7],
    'UM_Rand(0,12)=5, UM_Rand(0,59)=54, UM_Rand(0,59)=7 from the cold state');
});

/* ---- the shared production call order: minigame launch and title variant ---- */

/** The REAL pack-3 host stack: `host/session-bridge.js` owns the session
 *  object and its `minigameCreateCtx` seam. */
function rop3MinigameCreateCtx(sessionObj) {
  const host = createRop3HostContext({ rop3: { session: sessionObj } });
  return (slot) => host.c.state.session.sessionObj.minigameCreateCtx(slot);
}

function clockScramble(g) {
  execOne(g, 35, [3, 4, 5, 6]); // setEvtEffWrapTime: state 10 -> 11 after 48 frames
  for (let i = 0; i < 200; i += 1) {
    g.tick(50);
    const f = g.snapshot().seeTimeFrame;
    if (f && f.state === 11) return f;
  }
  return null;
}

test('S01-06: a Light launch consumes the session UM_Rand stream before the next clock draw', () => {
  const g = session();
  g.enterMap(0);
  const ctx = rop3MinigameCreateCtx(g)(2);
  // MiniGame_Initialize @0x7e52c: slot 2 draws UM_Rand(0,1); the cold additive
  // state's first draw is 1. This is the SAME global UM_Random state the VM's
  // op35 EventMgr_randCurSeeTime @0x44558 draws from.
  assert.equal(createRoP3MiniGame(2, ctx).variant, 1,
    'MiniGame_Initialize @0x7e52c UM_Rand(0,1) = 1 from the cold state');
  const frame = clockScramble(g);
  assert.ok(frame, 'the clock reached EventMgr_randCurSeeTime state 11');
  // Native UM_Rand sequence after the single 0..1 draw: (0,12)=1, (0,59)=7,
  // (0,59)=2 (executed from the cold ELF state). Zero or two prior draws would
  // give the cold [5,54,7] or a later triplet instead.
  assert.deepEqual([frame.hour, frame.min, frame.sec], [1, 7, 2],
    'the host Light launch consumed exactly one draw from the shared stream');
});

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

async function createTitleBoot() {
  const base = path.join(root, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (name) => readJson(path.join(base, name));
  const manifestJson = readJson(path.join(base, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect() {}, drawImage() {}, fillText() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3' });
}

test('S01-06: Title_Render draws UM_Rand(2,4) lazily from the session stream after startup initializer', async () => {
  const boot = await createTitleBoot();
  // onStartApp @0x84eb4 -> AndroidInit_initGlobal @0x31e48 ->
  // GameData_initGlobal @0x4dae8 -> GameData_initDGameData @0x4d87c ->
  // MiniGame_Ana_CreateNumber @0x4d8b0: startup key generated before Title paints.
  assert.deepEqual([...boot.session.game.analogKey0], [1, 0, 2, 8],
    'onStartApp complete global initializer consumes (0,1),(0,2),(0,8),(0,8) and stores [1,0,2,8]');

  // One plain Title_Render frame must not draw: UM_Rand(2,4) @0x40310-@0x40318
  // sits only on the mot0/mot1 overrun arms (@0x402f4-@0x40324).
  let frames = 0;
  while (boot.titleStatus().motion === 0 && frames < 200) {
    assert.equal(await boot.paintTitle(), 'title');
    frames += 1;
  }
  assert.ok(frames < 200, 'the SPR_TITLE motion-0 intro overran');
  // After the 4 startup draws, the 5th UM_Rand draw (the first title overrun draw)
  // selects 3 (UM_Rand(2,4) @0x40318).
  assert.equal(boot.titleStatus().motion, 3, 'the overrun variant is UM_Rand(2,4) = 3 after startup initializer');
  assert.deepEqual([boot.session.rng(2, 4), boot.session.rng(2, 4)], [2, 2],
    'exactly one title draw hit the shared stream; subsequent draws match native stream');
});

test('S01-06: startup-then-new-game sequence generates second native key [1,0,2,7] (with or without title overrun)', async () => {
  // Scenario A: startup with no intervening draws before new game
  const bootA = await createTitleBoot();
  assert.deepEqual([...bootA.session.game.analogKey0], [1, 0, 2, 8], 'initial startup key');
  bootA.session.resetRoP3Run(); // GameData_initDGameData @0x4d8b0 separate new-game generation
  assert.deepEqual([...bootA.session.game.analogKey0], [1, 0, 2, 7],
    'second native new-game key with no intervening draws is [1,0,2,7]');

  // Scenario B: startup -> title overrun -> new game
  const bootB = await createTitleBoot();
  while (bootB.titleStatus().motion === 0) {
    await bootB.paintTitle();
  }
  assert.equal(bootB.titleStatus().motion, 3, 'title overrun selects 3');
  bootB.session.resetRoP3Run(); // GameData_initDGameData @0x4d8b0
  assert.deepEqual([...bootB.session.game.analogKey0], [1, 0, 2, 7],
    'second native new-game key after title overrun is [1,0,2,7]');
});
});

// --- tests/rop3-seetime-paint.test.js ---
await __suiteDescribe("rop3-seetime-paint", async () => {
/** [P3-C07] The see-time clock painter — EventMgr_drawEvtEffSeeTime @0x445a8
 *  (op29 face states 0..2, op35 warp states 10..12). Geometry vectors: the
 *  guest under Unicorn (tools/rop-audit/rop3_dlg_guest.py, real GM_LoadImage,
 *  GM_DrawEffectClip/DM_FillRectRGB logged; 2541 frames reproduced). Pixels:
 *  the 565 guest (real GM_DrawEffectClip -> GM_DrawImageRotateClip @0x5afcc)
 *  vs the staged PNG blitted at rop3SeeTimeDraws' cells. */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const W = 240; const H = 400;
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
const rec = manifest.records.find((r) => r.name === ROP3_SEETIME_IMAGE);
const img = manifest.images.find((i) => i.id === rec.imageIds[0]);
const png = decodePngRgba(path.join(ROOT, 'public', img.src));
const cstr = (va) => { let s = ''; for (let a = va; ELF[a] !== 0; a += 1) s += String.fromCharCode(ELF[a]); return s; };
function seedWords(seed) {
  let s = (seed >>> 0) || 1;
  const out = new Uint16Array(W * H);
  for (let i = 0; i < W * H; i += 1) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; out[i] = s >>> 16; }
  return out;
}
const sha = (a) => crypto.createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex');
const at = (f, lcdH = 400) => rop3SeeTimeDraws(f, { lcdW: 240, lcdH, imgW: 88, imgH: 14 });
const clips = (o) => o.filter((d) => d.op === 'clip');
const X = [82, 94, 102, 110, 122, 130, 138, 150];
function paint(fb, draws) {
  for (const d of draws) {
    if (d.op === 'fill') { for (let y = Math.max(0, d.y); y < Math.min(H, d.y + d.h); y += 1) fb.fill(d.color, y * W + Math.max(0, d.x), y * W + Math.min(W, d.x + d.w)); continue; }
    for (let yy = 0; yy < d.h; yy += 1) {
      for (let xx = 0; xx < d.w; xx += 1) {
        const i = ((d.sy + yy) * png.width + d.sx + xx) * 4;
        if (png.px[i + 3] === 0) continue; // palette index 0 (zeroSkipped) is transparent
        const x = d.x + xx; const y = d.y + yy;
        if (x >= 0 && y >= 0 && x < W && y < H) fb[y * W + x] = ((png.px[i] >> 3) << 11) | ((png.px[i + 1] >> 2) << 5) | (png.px[i + 2] >> 3);
      }
    }
  }
}

test('the art and its loader: "i/IMG_SEETIME_NUM" @0x9fdb8, 88x14 = eleven 8-px cells', () => {
  assert.equal(cstr(0x9fdb8), ROP3_SEETIME_IMAGE);
  assert.deepEqual([img.width, img.height, png.width, png.height], [88, 14, 88, 14]);
});

test('geometry vectors (Unicorn): face states, warp states, LCD height, odd states', () => {
  const row = (f, lcdH) => { const o = at(f, lcdH); const c = clips(o); return [o.some((d) => d.op === 'fill'), c[0]?.y ?? null, c.map((d) => d.x), c.map((d) => d.sx), c.every((d) => d.w === 8 && d.h === 14 && d.sy === 0)]; };
  for (const [f, lcdH, fill, y, sx] of [
    [{ state: 0, hour: 24, min: 0, sec: 0 }, 400, false, 269, [16, 32, 80, 0, 0, 80, 0, 8]],
    [{ state: 1, hour: 24, min: 0, sec: 0 }, 400, false, 270, [16, 32, 80, 0, 0, 80, 0, 16]],
    [{ state: 2, hour: 24, min: 0, sec: 3 }, 400, false, 271, [16, 32, 80, 0, 0, 80, 0, 24]],
    [{ state: 0, hour: 9, min: 30, sec: 0 }, 320, false, 229, [0, 72, 80, 24, 0, 80, 0, 8]],
    [{ state: 2, hour: 23, min: 50, sec: 0 }, 400, false, 271, [16, 24, 80, 40, 0, 80, 0, 24]],
    [{ state: 10, hour: 24, min: 0, sec: 3 }, 400, true, 196, [16, 32, 80, 0, 0, 80, 0, 24]],
    [{ state: 10, hour: 24, min: 0, sec: 0 }, 400, true, 193, [16, 32, 80, 0, 0, 80, 0, 0]],
    [{ state: 11, hour: 0, min: 7, sec: 14 }, 400, true, 193, [0, 0, 80, 0, 56, 80, 8, 32]],
    [{ state: 12, hour: 9, min: 30, sec: 0 }, 400, true, 193, [0, 72, 80, 24, 0, 80, 0, 0]],
    [{ state: 12, hour: 9, min: 30, sec: 3 }, 320, true, 156, [0, 72, 80, 24, 0, 80, 0, 24]],
    [{ state: 3, hour: 5, min: 7, sec: 45 }, 400, false, 269, [0, 40, 80, 0, 56, 80, 0, 0]],
    [{ state: 13, hour: 5, min: 7, sec: 45 }, 400, true, 193, [0, 40, 80, 0, 56, 80, 32, 40]],
    [{ state: 0x80, hour: 5, min: 7, sec: 45 }, 400, false, 269, [0, 40, 80, 0, 56, 80, 0, 0]],
    [{ state: 0, hour: 0xfb, min: 0xf9, sec: 0 }, 400, false, 269, [0, -40, 80, 0, -56, 80, 0, 8]],
    [{ state: 10, hour: 99, min: 59, sec: 0xfe }, 400, true, 191, [72, 72, 80, 40, 72, 80, 0, -16]],
  ]) assert.deepEqual(row(f, lcdH), [fill, y, X, sx, true], JSON.stringify(f));
  assert.deepEqual(at({ state: 0xff, hour: 1, min: 2, sec: 3 }), [], 'state -1 draws nothing (@0x445ec)');
  assert.deepEqual(at({ state: 10, hour: 1, min: 2, sec: 3 })[0], { op: 'fill', x: 0, y: 0, w: 240, h: 400, color: 0 });
  assert.deepEqual(rop3SeeTimeDraws({ state: 0, hour: 1, min: 2, sec: 3 }, { lcdW: 240, lcdH: 400 }).map((d) => [d.w, d.h]), Array(8).fill([0, 0]), 'unstaged art: GM_LoadImage failed -> 0-size cells');
});

test('pixels: the staged PNG at rop3SeeTimeDraws cells == the native GM_DrawEffectClip / DM_FillRectRGB frames (Unicorn sha256)', () => {
  const face = at({ state: 0, hour: 24, min: 0, sec: 0 });
  const black = new Uint16Array(W * H); paint(black, face);
  assert.equal(sha(black), '7082cce11036dd527da0dad9c14b2f8113b01f11d25db46353c099670879b527', 'setEvtEffSeeTime(1,24,0), first frame, black LCD');
  assert.equal(black.reduce((n, v) => n + (v !== 0 ? 1 : 0), 0), 354);
  const seeded = seedWords(0x1234); paint(seeded, face);
  assert.equal(sha(seeded), '7878a98a2ea820d8ef18211719c81d33c3ca4263ca47f98fb08f8b3bdd6b8e8c', 'the same over seed 0x1234 (index 0 transparent)');
  const warp = seedWords(0x1234); paint(warp, at({ state: 10, hour: 24, min: 0, sec: 3 }));
  assert.equal(sha(warp), '6f03060d111794a855604bfaf9ccbdd64c5988729b5b46fe51a8383ec32d30e5', 'setEvtEffWrapTime(24,0,9,30), first frame: black LCD + 24:00:03');
});

test('every shipped op29 time draws eight in-LCD cells of the strip', () => {
  const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
  let n = 0;
  for (const s of maps.scenes) {
    for (const c of s.functions.chunks) {
      let ins;
      try { ins = decodeRoP3FunctionChunk(c.hex); } catch { continue; } // the census decoder's own rule
      for (const i of ins) {
        if (i.opcode !== 29 || i.operands[0] === 0) continue;
        n += 1;
        for (const state of [0, 1, 2]) {
          for (const d of clips(at({ state, hour: i.operands[1], min: i.operands[2], sec: 0 }))) {
            assert.ok(d.x >= 0 && d.x + d.w <= W && d.y >= 0 && d.y + d.h <= H && d.sx >= 0 && d.sx <= 80 && d.sx % 8 === 0);
          }
        }
      }
    }
  }
  assert.equal(n, 38, '38 op29 on-sites');
});
});

// --- tests/rop3-shell-ingame.test.js ---
await __suiteDescribe("rop3-shell-ingame", async () => {
  const parseSpriteRecord3 = __imp_0_parseSpriteRecord3;
  const getMaxFrame3 = __imp_1_getMaxFrame3;
/** GAME-PACK 3 (RoP3) WAVE-4B: the in-game shell — HUD band, GameMenu frame,
 *  the leaves (incl. the three RoP3 adds), and the corrected goal model.
 *
 *  Every hit rect under test is RESOLVED FROM THE REAL DECODED td/ BANK
 *  (public/assets3/shell-records.json, exact-EOF decoder in
 *  src/packs/rop3/domain/data/touch-layout.js) — the structural rule that RoP2's
 *  hardcoded zone constants must be replaced by the data bank. Sprite cell
 *  counts for the two animation machines come from the REAL parsed
 *  s/SPR_GM_UP / s/SPR_GM_P records (public/assets3/sprites.json).
 *
 *  Pinned (job brief list):
 *   - the HUD band's six zones resolving from the real T_D_IG page 0 (+ the
 *     dead legacy softkey pair staying dead — no 0x23 in live in-room input);
 *   - the tab strip's hit map and the 9-state machine TICK-BY-TICK incl. the
 *     `-1` draw-nothing terminus and the state-9 -> 6 return;
 *   - the paper machine as a SEPARATE state (errata §5);
 *   - the page decision table per leaf incl. the _bInGame bank switch and the
 *     +4 act offset, cross-checked against the decoded banks themselves;
 *   - Mission's 5x3 grid at origin (18,182) stride (40,27), 2 pages of 15,
 *     exactly two icon states (errata §10);
 *   - TimeLine's two-axis paging with the (charStart+i)*33+(timeStart+j)
 *     <= 0x83 bank guard and the clamp the port adds (errata §9);
 *   - MiniMap's floor partition for every room 0..44 (errata §11);
 *   - the goal panel drawing with dashes at -1 (errata §7);
 *   - a fail-closed case where a malformed record throws BEFORE mutating.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const A3 = path.join(ROOT, 'public', 'assets3');
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const SHELL_PATH = path.join(A3, 'shell-records.json');
const SPRITES_PATH = path.join(A3, 'sprites.json');
const DEV_SKIP = !exists(SHELL_PATH) ? 'staged shell-records.json absent (dev checkout)' : false;

function shellRecords() {
  return JSON.parse(fs.readFileSync(SHELL_PATH, 'utf8'));
}
function decodeRecord(name, expectPages = null) {
  const rec = shellRecords().records[name];
  assert.ok(rec, `shell-records.json has no ${name}`);
  const bytes = Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  return decodeTouchLayout(bytes, { name, expectPages });
}
function parsedSprite(name) {
  const j = JSON.parse(fs.readFileSync(SPRITES_PATH, 'utf8'));
  const rec = j.sprites.find((s) => s.name === name);
  assert.ok(rec, `sprites.json has no ${name}`);
  const bytes = Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  return parseSpriteRecord3(bytes, name);
}

const IG = () => decodeRecord('td/T_D_IG', 15);
const GM = () => decodeRecord('td/T_D_GM', 25);
const MM = () => decodeRecord('td/T_D_MM', 48);

/* ============================== 1. the HUD band ============================ */

test('HUD band: the six zones resolve from the REAL T_D_IG page 0 to the six keys', { skip: DEV_SKIP }, () => {
  const ig = IG();
  const map = hudZoneMap(ig);
  assert.equal(map.length, 6);
  // exact bank rects (abs, half-open) -> keys, in attach order
  assert.deepEqual(map.map((z) => [z.act, z.x1, z.y1, z.x2, z.y2, z.key]), [
    [15000, 49, 370, 82, 399, 0x31],
    [15001, 84, 370, 124, 399, 0x33],
    [15002, 125, 370, 158, 399, 0x37],
    [15003, 159, 370, 191, 399, 0x39],
    [15005, 192, 374, 240, 400, -16],
    [15006, 0, 374, 48, 400, 0x2a],
  ]);
  // taps through the real stu runtime (first-hit-wins, page 0)
  const stu = createRoP3Stu();
  stu.initWithResource(ig);
  stu.setPage(0);
  assert.deepEqual([
    hudTapKey(stu, 49, 370).key, hudTapKey(stu, 84, 370).key, hudTapKey(stu, 125, 370).key,
    hudTapKey(stu, 159, 370).key, hudTapKey(stu, 192, 374).key, hudTapKey(stu, 0, 374).key,
  ], [0x31, 0x33, 0x37, 0x39, -16, 0x2a]);
  // half-open upper bound: x2/y2 EXCLUSIVE
  assert.equal(hudTapKey(stu, 82, 370).key, -5); // miss -> room cursor key
  assert.equal(hudTapKey(stu, 82, 370).cursorMove, true);
  assert.equal(hudTapKey(stu, 81, 370).key, 0x31);
  // the key semantics table covers exactly the six keys
  assert.deepEqual(Object.keys(ROP3_HUD_KEY_SEMANTICS).map(Number).sort((a, b) => a - b),
    [-16, 0x2a, 0x31, 0x33, 0x37, 0x39]);
});

test('HUD: the legacy hardcoded softkey pair stays DEAD — no 0x23 in any live path', () => {
  // errata §4: MainFrame_checkPointSoftKey @0x6df20 has zero references and
  // must not be ported; mutual exclusion is by td/ blob lifetime instead.
  assert.equal(ROP3_HUD_LEGACY_SOFTKEYS.verdict.startsWith('DEAD'), true);
  assert.equal(Object.values(ROP3_HUD_ACT_TO_KEY).includes(0x23), false);
  assert.equal(ROP3_HUD_ACT_TO_KEY[15004], undefined, 'page 0 publishes no act 15004 (inert table slot)');
});

test('HUD band draw: derived-from-bank rect, no magic y; select-popup suppression', { skip: DEV_SKIP }, () => {
  const ig = IG();
  const band = hudBandRect(ig);
  assert.equal(band.y, 370, 'band top = min bank zone y1');
  assert.equal(band.h, 30);
  const d = describeHudBandDraw({ decodedIG: ig, charName: '테스트' });
  assert.equal(d.suppressed, false);
  assert.ok(d.ops.some((o) => o.kind === 'outlineText' && o.text === '테스트'));
  const popup = describeHudBandDraw({ decodedIG: ig, selectPopupOpen: true });
  // [p3-G2] move-back-means: `GameFrame_drawGameBotUI @0x50cf8 bl isSelectPopup
  // / @0x50d0c bne #0x50d24` skips ONLY the mode-1 call — the tail
  // `mov r2,#2; b #0x50710 @0x50d2c-0x50d38` STILL draws the 0x1e right
  // softkey arm (full suppression existed at no native address).
  assert.equal(popup.suppressed, false);
  assert.equal(popup.mode1Suppressed, true, 'the select popup gates the mode-1 block only');
  assert.deepEqual(popup.ops.map((o) => o.child), [0x1e], 'the right softkey still paints');
});

/* ======================= 2. the tab strip hit map ========================== */

test('tab strip: five 38x38 tabs at x=20,60,105,144,183 y=2 from the REAL T_D_GM page 0', { skip: DEV_SKIP }, () => {
  const gm = GM();
  const tabs = tabStripHitMap(gm);
  assert.deepEqual(tabs.map((t) => [t.tab, t.act, t.x1, t.y1, t.x2 - t.x1, t.y2 - t.y1, t.leaf]), [
    [0, 15000, 20, 2, 38, 38, 'CharMenu'],
    [1, 15001, 60, 2, 38, 38, 'KeywordMenu'],
    [2, 15002, 105, 2, 38, 38, 'TimeLine'],
    [3, 15003, 144, 2, 38, 38, 'OptMainMenu'],
    [4, 15004, 183, 2, 38, 38, 'SysMenu'],
  ]);
  // the attach stack GameMenu_OnMsgOpen builds: page0 tabs + page1 pane + page2 bar
  const stu = createRoP3Stu();
  stu.initWithResource(gm);
  stu.setPage(0); stu.attachPage(1); stu.attachPage(2);
  assert.deepEqual(stu.attachedPages, [0, 1, 2]);
  assert.equal(stu.onEvent(TOUCH_PRESS, 110, 20), 15002, 'TimeLine tab tap wins on page 0 (attach order)');
  assert.equal(stu.onEvent(TOUCH_PRESS, 120, 150), 15005, 'content-pane tap resolves on page 1');
});

test('tab variants: each leaf page drops its own tab; ROP3_TAB_VARIANTS matches the decoded banks', { skip: DEV_SKIP }, () => {
  const gm = GM();
  for (const [leaf, v] of Object.entries(ROP3_TAB_VARIANTS)) {
    const page = gm.pages[v.page];
    assert.equal(page.zoneCount, 4, `${leaf} variant page ${v.page.toString(16)} has 4 tabs`);
    const sorted = [...page.zones].sort((a, b) => a.absX1 - b.absX1);
    sorted.forEach((z, i) => {
      assert.equal(z.act, 15000 + i, `${leaf} acts renumber left-to-right`);
    });
    const xs = sorted.map((z) => z.absX1);
    if (leaf === 'CharMenu') assert.deepEqual(xs, [60, 104, 144, 183]);
    if (leaf === 'KeywordMenu') assert.deepEqual(xs, [20, 104, 144, 183]);
    if (leaf === 'TimeLine') assert.deepEqual(xs, [20, 61, 144, 184]);
    if (leaf === 'OptMainMenu') assert.deepEqual(xs, [20, 61, 105, 183]);
    if (leaf === 'SysMenu') assert.deepEqual(xs, [20, 61, 105, 145]);
  }
  // OptMainMenu's fourth act is the FIFTH tab (@0x55f8c mov r0,#4)
  assert.equal(ROP3_TAB_VARIANTS.OptMainMenu.tabOfAct[15003], 4);
});

/* ================= 3. the 9-state tab-strip machine (tick) ================= */

test('strip machine open: 6 rendered frames, motion 0x00 cells then the -1... chain to tab+2, state 3', { skip: DEV_SKIP }, () => {
  const rec = parsedSprite('s/SPR_GM_UP');
  assert.equal(rec.actions.length, 64, 'SPR_GM_UP exposes 64 actions');
  const maxOf = (mot) => (mot < 0 ? -1 : getMaxFrame3(rec, mot & 0xff, 0));
  const ui = createGmUiMachine({ tab: () => 2 });
  ui.changeGmUiState(1);
  assert.equal(ui.upMot, 0, 'state 1 motion is ABSOLUTE 0 (no tab added)');
  assert.equal(maxOf(0), 2, 'action 0x00 has 3 cells');
  const rows = [];
  for (let f = 1; f <= 6; f += 1) {
    const r = ui.tickFrame(maxOf);
    // strip.mot/strip.cell = what was DRAWN this frame; upMot = motion after the chain
    rows.push([f, r.state, ui.gmUiFrm, r.strip.draw ? r.strip.mot : -1, r.strip.draw ? r.strip.cell : null, r.strip.chained, ui.upMot]);
  }
  // frames 1..3 draw cells 0,1,2 of motion 0; frame 3 draws the LAST cell and
  // the chain then re-motes to tab+2 (=4) for the following frames
  assert.deepEqual(rows[0], [1, 1, 1, 0, 0, false, 0]);
  assert.deepEqual(rows[2], [3, 1, 3, 0, 2, true, 4], 'chain fires on the LAST cell frame -> tab+2');
  assert.deepEqual(rows[3], [4, 1, 4, 4, 0, false, 4], 'tab+2 static art holds (1-cell action chains miss)');
  assert.deepEqual(rows[5], [6, 3, 0, 4, 0, false, 4], 'budget 6 -> state 3, motion re-set, frm 0');
});

test('strip machine close: state 2 motion 1 (2 cells), frame 2 chains to -1 = DRAW NOTHING, frame 5 -> state 0 + close', { skip: DEV_SKIP }, () => {
  const rec = parsedSprite('s/SPR_GM_UP');
  const maxOf = (mot) => (mot < 0 ? -1 : getMaxFrame3(rec, mot & 0xff, 0));
  let closed = 0;
  const ui = createGmUiMachine({ tab: () => 0, onClose: () => { closed += 1; } });
  ui.changeGmUiState(2);
  assert.equal(ui.upMot, 1);
  const seen = [];
  for (let f = 1; f <= 5; f += 1) {
    const r = ui.tickFrame(maxOf);
    seen.push([r.state, r.strip.draw, r.strip.mot]);
    if (r.events.includes('closed')) {
      assert.equal(f, 5, 'close lands exactly on frame 5 (budget 5)');
      break;
    }
  }
  assert.deepEqual(seen[0], [2, true, 1]);
  assert.deepEqual(seen[1], [2, true, 1]);
  assert.deepEqual(seen[2], [2, false, -1], 'the -1 draw-nothing terminus');
  assert.deepEqual(seen[4], [0, false, -1]);
  assert.equal(closed, 1, 'GameMenu_Close ran exactly once');
  assert.equal(ui.gmUiState, 0);
});

test('strip machine transitions: 5->6 (enter leaf), 9->6 (RETURN from sub-leaf, NOT 3), 7->8, 4->3; counter only ticks in {1,2,4,5,7,9}', { skip: DEV_SKIP }, () => {
  const rec = parsedSprite('s/SPR_GM_UP');
  const maxOf = (mot) => (mot < 0 ? -1 : getMaxFrame3(rec, mot & 0xff, 0));
  const ui = createGmUiMachine({ tab: () => 1 });
  // enter a leaf (state 5): motion tab+7 = 8, 3 cells -> state 6, exactly 3 frames
  ui.changeGmUiState(5);
  assert.equal(ui.upMot, 8);
  let r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf);
  assert.equal(r.state, 6, '5 -> 6 after 3 frames');
  assert.equal(ui.upMot, 1 + 0x0c, 'state 6 motion = tab+0xc');
  // return from a sub-leaf (state 9): motion tab+0x2c -> 3 frames -> 6 (NOT 3)
  ui.changeGmUiState(9);
  assert.equal(ui.upMot, 1 + 0x2c);
  r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf);
  assert.equal(r.state, 6, '9 -> 6 (errata §5: not back to top-level)');
  assert.deepEqual(GM_UI_TRANSITIONS[9], 6);
  // descend (7) -> 8 with the invisible tab+0x27 motion
  ui.changeGmUiState(7);
  r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf);
  assert.equal(r.state, 8);
  assert.equal(ui.upMot, 1 + 0x27);
  assert.equal(getMaxFrame3(rec, ui.upMot, 0), 0, 'tab+0x27 is a 1-cell action');
  // resting states never count frames
  for (const rest of [3, 6, 8]) {
    ui.changeGmUiState(rest);
    for (let f = 0; f < 5; f += 1) ui.tickFrame(maxOf);
    assert.equal(ui.gmUiFrm, 0, `state ${rest} keeps _iGmUiFrm frozen`);
  }
  // the counting set itself
  assert.deepEqual([...GM_UI_COUNTING].sort((a, b) => a - b), [1, 2, 4, 5, 7, 9]);
});

test('strip machine skip-animation: transients last ONE frame, state 1 shows tab+0xc art, close motion is -1', () => {
  const ui = createGmUiMachine({ tab: () => 1, skipAnim: () => true });
  ui.changeGmUiState(1);
  assert.equal(ui.upMot, 1 + 0x0c, 'skip mode state 1 uses state-6 art (visible one frame — the documented oddity)');
  let r = ui.tickFrame(() => 0);
  assert.equal(r.state, 3, 'one rendered frame');
  ui.changeGmUiState(2);
  assert.equal(ui.upMot, -1, 'skip-mode close motion is -1 immediately');
  r = ui.tickFrame(() => 0);
  assert.equal(r.state, 0);
  assert.ok(r.events.includes('closed'));
});

test('strip machine popup remap: motions shift into the 3-tab set (+0x11 / +0x0f), and -1 stays -1', () => {
  const ui = createGmUiMachine({ tab: () => 1, selectPopup: () => true });
  ui.changeGmUiState(3);
  assert.equal(ui.upMot, (1 + 2) + 0x11, 'low band +0x11');
  ui.changeGmUiState(7);
  assert.equal(ui.upMot, (1 + 0x22) + 0x0f, 'high band +0x0f');
  ui.changeGmUiSprMot(-1);
  assert.equal(ui.upMot, -1, 'low byte 0xff is in neither band — stored unchanged');
  // tabs 3/4 are blocked in popup mode (the 10 zero-part actions corroborate)
  assert.equal(isMovableSelect(3, true), false);
  assert.equal(isMovableSelect(2, true), true);
  assert.equal(gameMenuTabSnap(3, true), 0);
  assert.equal(gameMenuTabSnap(4, true), 2);
  assert.equal(gameMenuTabSnap(2, false), 2);
});

/* ==================== 4. the paper machine stays SEPARATE ================== */

test('paper machine: its own motion/cell pair; strip state changes never move it and vice versa', () => {
  const ui = createGmUiMachine({ tab: () => 0 });
  const paper = createPaperMachine({});
  ui.changeGmUiState(1);
  assert.equal(paper.paperMot, -1, 'GameMenu_OnMsgOpen starts the paper HIDDEN (@0x59184 changePaperState(-1))');
  assert.equal(ui.upMot, 0, 'and the strip at motion 0 — two states, one machine each');
  paper.changePaperState(9);
  assert.equal(paper.paperMot, 9);
  assert.equal(ui.upMot, 0, 'a paper change left the strip machine untouched');
  ui.changeGmUiState(5);
  assert.equal(paper.paperMot, 9, 'a strip change left the paper untouched');
});

test('paper machine: chain table settles to {6,7,8,0xd,0xe,0x11,0x12}; -1 draws nothing AT ALL (no letterboxes); 0xf -> 0x11', () => {
  const settled = new Set(Object.values(PAPER_CHAIN).filter((v) => v >= 0));
  assert.deepEqual([...settled].sort((a, b) => a - b), [6, 7, 8, 0x0d, 0x0e, 0x11, 0x12]);
  for (const m of settled) assert.equal(isMovingPaperMot(m), false, `motion ${m.toString(16)} is settled`);
  for (const m of [0, 5, 9, 0x0a, 0x0c, 0x0f, 0x10, -1]) assert.equal(isMovingPaperMot(m), true);
  const p = createPaperMachine({});
  let res = p.drawPaper(1, () => 1);
  assert.equal(res.hidden, true);
  assert.equal(res.ops.length, 0, 'motion -1 skips EVERYTHING including the letterboxes (@0x5513c beq)');
  p.changePaperState(0x0f);
  res = p.drawPaper(1, () => 1);
  assert.equal(res.ops[0].kind, 'sprite');
  assert.equal(res.ops[0].y, 200, 'in-game y = CY');
  assert.equal(res.ops[0].sprite, 's/SPR_GM_P_T', 'touch build uses the _T paper record');
  const fills = res.ops.filter((o) => o.kind === 'fill');
  assert.deepEqual(fills.map((f) => [f.y, f.h]), [[0, 45], [362, 38]], 'letterbox bands');
  res = p.drawPaper(1, () => 1); // cell 1 -> exhausts -> settle
  assert.equal(p.paperMot, 0x11);
  const out = createPaperMachine({ inGame: () => false });
  out.changePaperState(6);
  const o2 = out.drawPaper(1, () => 0);
  assert.equal(o2.ops[0].y, 188, 'out-of-game paper y = CY-12');
});

test('paper machine: every tab activation RESTARTS the paper (cell reset) while the strip only ever runs states 4/5', () => {
  const p = createPaperMachine({});
  p.changePaperState(0); // CharMenu mot 0
  p.drawPaper(1, () => 1); // advance cell
  assert.equal(p.paperCell, 1);
  p.changePaperState(9); // KeywordMenu opens -> fresh cell counter, new motion
  assert.equal(p.paperCell, 0, 'changePaperState zeroes _cSprPaper[0x40] (@0x521bc)');
  assert.equal(p.paperMot, 9);
});

test('paper machine: skip-animation routes through the fast-settle table (9 -> 0xd instantly)', () => {
  const p = createPaperMachine({ skipAnim: () => true });
  p.changePaperState(9);
  assert.equal(p.paperMot, 0x0d, 'transient replaced by its settled end motion (@0x521c4 -> getFastPaperMot)');
});

test('frame order glue: drawBg wash alpha schedule, caption cross-fade, changeGmUiFrm LAST', { skip: DEV_SKIP }, () => {
  assert.deepEqual([gmBackdropAlphaPct(1, 0), gmBackdropAlphaPct(1, 3)], [20, 40]);
  assert.deepEqual([0, 1, 2, 3, 4].map((f) => gmBackdropAlphaPct(2, f)), [40, 35, 30, 25, 20]);
  assert.equal(gmBackdropAlphaPct(3, 0), 40);
  const rec = parsedSprite('s/SPR_GM_UP');
  const maxOf = (mot) => (mot < 0 ? -1 : getMaxFrame3(rec, mot & 0xff, 0));
  const ui = createGmUiMachine({ tab: () => 2 });
  const paper = createPaperMachine({});
  ui.changeGmUiState(4); // tab cursor move: caption fades 0,50,100
  const frames = [];
  for (let f = 0; f < 3; f += 1) {
    const plan = describeGameMenuFrameDraw({ ui, paper, maxFrameOfUp: maxOf, maxFrameOfPaper: () => 0 });
    frames.push(plan.ops.find((o) => o.alphaPct !== undefined && o.child === 0xd)?.alphaPct ?? null);
  }
  assert.deepEqual(frames, [0, 50, 100], 'state-4 caption DM_change255Alpha(50*frm) cross-fade');
});

/* ==================== 5. tab input gating (checkTouchPoint) ================ */

test('tab taps dropped while closing; act 15007 emits -5 UNLESS state 1 (spec polarity fixed); current-tab tap resolves', () => {
  assert.deepEqual(gameMenuActOutcome(15002, { state: 2 }), { kind: 'drop' });
  assert.deepEqual(gameMenuActOutcome(15003, { state: 0, selectPopup: true }), { kind: 'drop' }, 'tabs 3/4 dropped while a select popup is up');
  assert.deepEqual(gameMenuActOutcome(15003, { state: 0, currentTab: 2 }), { kind: 'cursor', tab: 3, state: 4 }, 'non-current tab = cursor move only (never state 1)');
  assert.deepEqual(gameMenuActOutcome(15002, { state: 0, currentTab: 2 }), { kind: 'key', key: -5, via: 'GameMenu_select @0x55c80' });
  assert.deepEqual(gameMenuActOutcome(15007, { state: 1 }), { kind: 'drop' }, 'errata §5: -5 is SUPPRESSED during the open animation');
  assert.equal(gameMenuActOutcome(15007, { state: 3 }).key, -5);
  assert.equal(gameMenuActOutcome(15005, { state: 3 }).key, -16);
  assert.equal(gameMenuActOutcome(15006, { state: 3 }).key, -16);
});

/* =================== 6. page decision table + the +4 offset ================ */

test('page decision table: every leaf arm names its bank+pages, and T_D_GM leaf acts start at 15004', () => {
  const cases = [
    ['CharMenu', { inGame: true, charCur: 3 }, 'td/T_D_GM', [3, 4], 15004],
    ['CharMenu', { inGame: true, charCur: 9 }, 'td/T_D_GM', [3, 5], 15004],
    ['CharMenu', { inGame: false, charCur: 3 }, 'td/T_D_MM', [0x10], 15000],
    ['CharMenu', { inGame: false, charCur: 9 }, 'td/T_D_MM', [0x11], 15000],
    ['CharInfoMenu', { inGame: true }, 'td/T_D_GM', [6], 15004],
    ['CharInfoMenu', { inGame: false }, 'td/T_D_MM', [0x12], 15000],
    ['CharDscMenu', { inGame: true }, 'td/T_D_GM', [7], 15004],
    ['CharDscMenu', { inGame: false }, 'td/T_D_MM', [0x13], 15000],
    ['KeywordMenu', { inGame: true }, 'td/T_D_GM', [8, 9], 15004],
    ['KeywordMenu', { inGame: false }, 'td/T_D_MM', [0xa], 15000],
    ['KeywordDscMenu', { inGame: true, isKeyImgShow: false }, 'td/T_D_GM', [0xa], 15004],
    ['KeywordDscMenu', { inGame: true, isKeyImgShow: true }, 'td/T_D_GM', [0xb], 15004],
    ['KeywordDscMenu', { inGame: false, isKeyImgShow: false }, 'td/T_D_MM', [0xb], 15000],
    ['KeywordDscMenu', { inGame: false, isKeyImgShow: true }, 'td/T_D_MM', [0xc], 15000],
    ['MiniMap', { inGame: true }, 'td/T_D_IG', [0xc], 15000], // errata §8
    ['MissionMenu', { inGame: true }, 'td/T_D_IG', [0xa], 15000], // errata §8
    ['MissionMenu', { inGame: false }, 'td/T_D_MM', [0xf], 15000], // errata §8
    ['TimeLine', { inGame: true }, 'td/T_D_GM', [0xc, 0xd], 15004], // errata §8
    ['TimeLine', { inGame: true, isTimeQuick: true }, 'td/T_D_IG', [0xb], 15000],
    ['SysMenu', { inGame: true }, 'td/T_D_GM', [0x14, 0x15], 15004],
    ['OptMainMenu', { inGame: true }, 'td/T_D_GM', [0xe, 0xf], 15004],
    ['OptMainMenu', { inGame: false }, 'td/T_D_MM', [0x15], 15000],
    ['OptSndMenu', { inGame: true, sndVolOnOffMode: 0 }, 'td/T_D_GM', [0x10], 15004],
    ['OptSndMenu', { inGame: true, sndVolOnOffMode: 1 }, 'td/T_D_GM', [0x11], 15004],
    ['OptSndMenu', { inGame: false, sndVolOnOffMode: 0 }, 'td/T_D_MM', [0x16], 15000],
    ['OptSndMenu', { inGame: false, sndVolOnOffMode: 1 }, 'td/T_D_MM', [0x17], 15000],
    ['HelpMenu', { inGame: true }, 'td/T_D_GM', [0x17], 15004],
    ['HelpMenu', { inGame: false }, 'td/T_D_MM', [0x14], 15000],
    ['QuitGame', { inGame: true }, 'td/T_D_GM', [0x18], 15004],
  ];
  for (const [leaf, ctx, bank, pages, base] of cases) {
    const plan = leafPagePlan(leaf, ctx);
    assert.equal(plan.bank, bank, `${leaf} ${JSON.stringify(ctx)} bank`);
    assert.deepEqual(plan.pages, pages, `${leaf} ${JSON.stringify(ctx)} pages`);
    assert.equal(plan.actBase, base, `${leaf} ${JSON.stringify(ctx)} act base`);
  }
  // the offset IS exactly 4 between the GM arm and the MM/IG arm of each shared leaf
  assert.equal(leafPagePlan('CharMenu', { inGame: true }).actBase - leafPagePlan('CharMenu', { inGame: false }).actBase, 4);
  assert.equal(ROP3_CHAR_ACTS.inGame.cancel - ROP3_CHAR_ACTS.outGame.cancel, 4);
  assert.equal(ROP3_KEYWORD_ACTS.inGame.cell0 - ROP3_KEYWORD_ACTS.outGame.cell0, 4);
  // out-of-game-only and in-game-only errors
  assert.throws(() => leafPagePlan('MiniMap', { inGame: false }), /no out-of-game context/);
  assert.throws(() => leafPagePlan('SysMenu', { inGame: false }), /in-game only/);
  assert.throws(() => leafPagePlan('QuitGame', { inGame: false }), /in-game only/);
});

test('the page table against the DECODED banks: page ids exist and act ranges honour the bases', { skip: DEV_SKIP }, () => {
  const gm = GM(); const mm = MM(); const ig = IG();
  const banks = { 'td/T_D_GM': gm, 'td/T_D_MM': mm, 'td/T_D_IG': ig };
  for (const leaf of Object.keys(ROP3_LEAF_PAGE_TABLE)) {
    for (const ctx of [{ inGame: true, charCur: 0, isKeyImgShow: true, sndVolOnOffMode: 1 }, { inGame: false, charCur: 0, isKeyImgShow: true, sndVolOnOffMode: 1 }]) {
      let plan;
      try { plan = leafPagePlan(leaf, { ...ctx, isTimeQuick: false }); } catch { continue; } // documented out-of-context arms
      assert.ok(banks[plan.bank], `${leaf} bank ${plan.bank} loaded`);
      for (const pid of plan.pages) {
        const page = banks[plan.bank].pages[pid];
        assert.ok(page, `${leaf} page ${pid.toString(16)} of ${plan.bank} exists`);
      }
      // a T_D_GM leaf-content page never carries the tab-strip acts
      if (plan.bank === 'td/T_D_GM' && plan.pages.length > 1) {
        const content = banks['td/T_D_GM'].pages[plan.pages[plan.pages.length - 1]];
        const minAct = Math.min(...content.zones.map((z) => z.act));
        assert.ok(minAct >= plan.actBase, `${leaf} content acts start >= ${plan.actBase} (got ${minAct})`);
      }
    }
  }
  // TimeLine quick variant + Mission/MiniMap IG pages carry base-15000 acts
  assert.equal(Math.min(...ig.pages[0xb].zones.map((z) => z.act)), 15000);
  assert.equal(Math.min(...ig.pages[0xa].zones.map((z) => z.act)), 15000);
  assert.equal(Math.min(...ig.pages[0xc].zones.map((z) => z.act)), 15000);
  assert.equal(Math.min(...gm.pages[0xd].zones.map((z) => z.act)), 15004);
  assert.equal(Math.min(...mm.pages[0xf].zones.map((z) => z.act)), 15000);
  // collection hub pages live on T_D_MM with base 15000
  assert.equal(ROP3_COLLECTION_ACT_BASE, ACT_BASE);
  assert.equal(Math.min(...mm.pages[9].zones.map((z) => z.act)), 15000);
});

test('CharMenu runtime paging: in-game detach+attach keeps the tab strip; out-of-game setPage', () => {
  const plan = leafPagePlan('CharMenu', { inGame: true, charCur: 0 });
  assert.equal(plan.runtimePaging, 'detach+attach');
  assert.equal(leafPagePlan('CharMenu', { inGame: false }).runtimePaging, 'setPage');
});

/* ============================ 7. Mission leaf ============================== */

test('Mission: 5x3 grid origin (18,182) stride (40,27) cell 34x23, 2 pages of 15, drawn rect inside every bank zone', { skip: DEV_SKIP }, () => {
  assert.deepEqual([ROP3_MISSION.cols, ROP3_MISSION.rows, ROP3_MISSION.perPage, ROP3_MISSION.total, ROP3_MISSION.pages], [5, 3, 15, 20, 2]);
  assert.deepEqual([ROP3_MISSION.origin.x, ROP3_MISSION.origin.y], [18, 182]);
  assert.deepEqual([ROP3_MISSION.stride.x, ROP3_MISSION.stride.y], [40, 27]);
  const p1 = missionWindow(0);
  assert.equal(p1.cells.length, 15);
  assert.equal(p1.page, 1);
  assert.deepEqual([p1.cells[0].x, p1.cells[0].y], [18, 182]);
  assert.deepEqual([p1.cells[4].x, p1.cells[4].y], [178, 182]);
  assert.deepEqual([p1.cells[10].x, p1.cells[10].y], [18, 236]);
  const p2 = missionWindow(19);
  assert.equal(p2.page, 2);
  assert.equal(p2.cells.length, 5, 'page 2 draws 5 icons in row 0 and nothing else (row-break at idx>=20)');
  // the DRAW cells sit inside the TOUCH zones of the real T_D_IG page 0xa.
  const ig = IG();
  const zones = ig.pages[0xa].zones.filter((z) => z.act >= 15003 && z.act <= 15017);
  assert.equal(zones.length, 15);
  const zoneXs = [...new Set(zones.map((z) => z.absX1))].sort((a, b) => a - b);
  const zoneYs = [...new Set(zones.map((z) => z.absY1))].sort((a, b) => a - b);
  // touch columns lead the draw columns by 2px (draw x = zone x + 2)
  assert.deepEqual(zoneXs, [16, 56, 96, 136, 176]);
  assert.deepEqual(p1.cells.map((c) => c.x), p1.cells.map((c) => 18 + 40 * c.col));
  assert.ok(zoneYs.every((y) => y >= 181 && y <= 235), `zone rows within the band (${zoneYs.join(',')})`);
  // every draw cell is covered by exactly one same-index touch zone
  for (const cell of p1.cells) {
    const cover = zones.find((z) => z.absX1 <= cell.x && cell.x + 34 <= z.absX2 + 2 && z.absY1 <= cell.y && cell.y + 23 <= z.absY2 + 2);
    assert.ok(cover, `draw cell (${cell.x},${cell.y}) covered by a bank zone`);
  }
});

test('Mission icons are TWO-state; a 2-bit value is refused (the dash branch is dead code)', () => {
  assert.equal(ROP3_MISSION.iconStates.length, 2);
  assert.deepEqual(ROP3_MISSION.iconStates.map((s) => s.name), ['locked', 'cleared']);
  assert.deepEqual([ROP3_MISSION.iconStates[0].eff.slot, ROP3_MISSION.iconStates[0].eff.motion], [0, 0x0f]);
  assert.deepEqual([ROP3_MISSION.iconStates[1].eff.slot, ROP3_MISSION.iconStates[1].eff.motion], [1, 0x11]);
  assert.throws(
    () => describeMissionDraw({ inGame: true, cursor: 0, getSwitch: () => 2, texts: () => 'x' }),
    /dead code/,
  );
});

test('Mission tap = the cursor model on both banks; keys: 0x37 ignored out-of-game, paper-move swallows all', () => {
  assert.deepEqual(missionTapOutcome(15000), { kind: 'key', key: -16 });
  assert.deepEqual(missionTapOutcome(15001), { kind: 'key', key: -1 });
  assert.deepEqual(missionTapOutcome(15002), { kind: 'key', key: -2 });
  assert.deepEqual(missionTapOutcome(15006, { cursor: 0 }), { kind: 'move-cursor', to: 3 }, 'pageStart=0, cellIdx=3');
  assert.deepEqual(missionTapOutcome(15006, { cursor: 16 }), { kind: 'move-cursor', to: 18 }, 'pageStart=15 on page 2');
  assert.deepEqual(missionTapOutcome(15017, { cursor: 0 }), { kind: 'move-cursor', to: 14 }, 'last row-2 cell of page 1');
  assert.deepEqual(missionTapOutcome(15008, { cursor: 16 }), { kind: 'ignore' }, 'page 2 cell 5 -> idx 20 >= 20 ignored');
  assert.deepEqual(missionTapOutcome(15005, { cursor: 2 }), { kind: 'key', key: -5, note: 'Mission -5 resolves NOTHING (@0x87004->0x870fc) — commit is via the cursor model only' });
  assert.equal(missionKeyOutcome(0x37, { inGame: false }).kind, 'ignore');
  assert.equal(missionKeyOutcome(0x37, { inGame: true }).kind, 'close');
  assert.equal(missionKeyOutcome(-16, { inGame: false }).to, 'CollMain_OnMsgOpen(0)');
  assert.equal(missionKeyOutcome(-2, { inGame: true, paperMoving: true }).kind, 'swallow');
  assert.equal(missionKeyOutcome(-5, { inGame: true }).kind, 'nothing');
  assert.equal(missionKeyOutcome(-4, { inGame: true }).kind, 'keyLeftRight');
  assert.equal(missionKeyOutcome(0x38, { inGame: true }).kind, 'keyUpDownRow');
});

test('Mission desc redaction: curSel<=4 OR switch set shows the real dsc, else t/T_SYS 0x18', () => {
  const texts = (bank, id) => (bank === 0 && id === 0x18 ? 'REDACTED' : 'x');
  const red = describeMissionDraw({ inGame: true, cursor: 6, getSwitch: () => 0, texts, titleOf: () => 't', dscOf: () => 'real' });
  assert.ok(red.ops.some((o) => o.text === 'REDACTED'));
  const shown = describeMissionDraw({ inGame: true, cursor: 6, getSwitch: () => 1, texts, titleOf: () => 't', dscOf: () => 'real' });
  assert.ok(shown.ops.some((o) => o.text === 'real'));
  const early = describeMissionDraw({ inGame: true, cursor: 4, getSwitch: () => 0, texts, titleOf: () => 't', dscOf: () => 'real' });
  assert.ok(early.ops.some((o) => o.text === 'real'), 'missions 0..4 are always readable');
});

/* ============================ 8. TimeLine leaf ============================= */

test('TimeLine two-axis paging: seeds, arrow pageOnly moves, cursor moves keep 2-col/5-row context, ends guard', () => {
  // char axis (visible 3 of 4, maxStart 1)
  let s = timelineSetCurPage('char', { sel: 2, start: 0 }, { init: true });
  assert.equal(s.start, 1, 'init seeds start=1 for cur>1');
  s = timelineSetCurPage('char', { sel: 0, start: 1 }, { init: true });
  assert.equal(s.start, 0, 'cur<=1 -> start 0');
  s = timelineSetCurPage('char', { sel: 0, start: 0 }, { pageOnly: true, key: -4 });
  assert.equal(s.start, 1, 'RIGHT scrolls one window');
  s = timelineSetCurPage('char', { sel: 0, start: 1 }, { pageOnly: true, key: -4 });
  assert.equal(s.start, 1, 'no scroll past maxStart');
  s = timelineSetCurPage('char', { sel: 2, start: 0 }, { key: -4 });
  assert.deepEqual([s.sel, s.start], [3, 1], 'cursor to 3 drags the window, NO wrap at the end');
  s = timelineSetCurPage('char', { sel: 0, start: 0 }, { key: -3 });
  assert.deepEqual([s.sel, s.start], [0, 0], 'guarded at the start');
  // time axis (visible 6 of 33, maxStart 27)
  s = timelineSetCurPage('time', { sel: 0, start: 5 }, { pageOnly: true, key: -2 });
  assert.equal(s.start, 6);
  s = timelineSetCurPage('time', { sel: 0, start: 27 }, { pageOnly: true, key: -2 });
  assert.equal(s.start, 27, 'clamped at 27');
  s = timelineSetCurPage('time', { sel: 10, start: 5 }, { key: -2 });
  assert.deepEqual([s.sel, s.start], [11, 6], 'cursor move drags keeping 5 rows of context');
  s = timelineSetCurPage('time', { sel: 0, start: 0 }, { key: -1 });
  assert.equal(s.latchRelease, -2, 'at the top end native tails into KeyReleased(-2)');
  s = timelineSetCurPage('time', { sel: 32, start: 27 }, { key: -2 });
  assert.equal(s.latchRelease, -2);
});

test('TimeLine PORT FIX #1 (errata §9): the init seed CLAMPS to 27 — the native clamp-to-27 was dead', () => {
  const native = (cur) => cur <= 2 ? 0 : cur - 2; // what the buggy native effectively computes
  for (const cur of [30, 31, 32]) {
    const port = timelineSetCurPage('time', { sel: cur }, { init: true });
    assert.equal(port.start, 27, `sel ${cur} must clamp to 27 (native seed ${native(cur)} walks off the bank)`);
  }
});

test('TimeLine bank guard: (charStart+i)*33+(timeStart+j) <= 0x83 skips, exactly like @0x54b04', () => {
  const bank = new Array(132).fill(0x11);
  assert.equal(timelineBankIdx(bank, 1, 27, 2, 5), 0x11, 'the last legal index is 131 = 0x83');
  assert.equal(timelineBankIdx(bank, 1, 28, 2, 5), null, 'an UNCLAMPED start 28 walks to 132 > 0x83 -> skipped');
  assert.equal(timelineBankIdx(bank, 4, 0, 0, 0), null, 'col index 4 -> 132 > 0x83 — the guard bounds against the 132-BYTE bank, not 4x33 logically');
  assert.equal(timelineBankIdx(bank, 0, 0, 2, 5), 0x11, 'legal cell (66+5=71) resolves');
});

test('TimeLine taps: cell sets BOTH cursors and never emits OK; the header tap passes SLOT 0 (port fix #2)', () => {
  // menu variant, T_D_GM page 0xd acts (base 15004)
  assert.deepEqual(timelineTapOutcome({ quick: false, act: 15004, charStart: 0, timeStart: 0 }), { kind: 'key', key: -16 });
  assert.deepEqual(timelineTapOutcome({ quick: false, act: 15005, charStart: 0, timeStart: 0 }), { kind: 'scroll', axis: 'char', key: -3 });
  assert.deepEqual(timelineTapOutcome({ quick: false, act: 15007, charStart: 0, timeStart: 0 }), { kind: 'key', key: -2 }, 'DOWN');
  assert.deepEqual(timelineTapOutcome({ quick: false, act: 15008, charStart: 0, timeStart: 0 }), { kind: 'key', key: -1 }, 'UP');
  const cell = timelineTapOutcome({ quick: false, act: 15014, charStart: 0, timeStart: 10 });
  assert.deepEqual(cell, { kind: 'cell', charSel: 0, timeSel: 15, ok: false }, 'col-major cells: 15009..15014 = col 0 rows 0..5, NO OK');
  const head = timelineTapOutcome({ quick: false, act: 15028, charStart: 1, timeStart: 0 });
  assert.deepEqual(head, { kind: 'header', charSel: 2, effSlot: 0, ok: false }, 'errata §9: slot 0, never the uninitialised register');
  const label = timelineTapOutcome({ quick: false, act: 15033, charStart: 0, timeStart: 4 });
  assert.deepEqual(label, { kind: 'label', timeSel: 7, ok: false });
  const tab = timelineTapOutcome({ quick: false, act: 15003, charStart: 0, timeStart: 0 });
  assert.equal(tab.tab, 4, 'page 0xc renumbers the SysMenu tab to act 15003');
  // quick variant (T_D_IG page 0xb): base 15000 and UP/DOWN SWAPPED
  assert.deepEqual(timelineTapOutcome({ quick: true, act: 15003, charStart: 0, timeStart: 0 }), { kind: 'key', key: -1 });
  assert.deepEqual(timelineTapOutcome({ quick: true, act: 15004, charStart: 0, timeStart: 0 }), { kind: 'key', key: -2 });
  assert.deepEqual(timelineTapOutcome({ quick: true, act: 15000, charStart: 0, timeStart: 0 }), { kind: 'key', key: -16 });
});

test('TimeLine keys: char axis fires ONCE per press; time axis auto-repeats after 500ms; tab jump menu-only', () => {
  assert.equal(timelineKeyProcOutcome(-3, { quick: false }).repeat, false);
  assert.equal(timelineKeyProcOutcome(-2, { quick: false, heldMs: 501, latched: true }).repeat, true);
  assert.equal(timelineKeyProcOutcome(-2, { quick: false, heldMs: 499, latched: true }).repeat, false, 'cmp r2,#0x1f4 — 500ms threshold');
  assert.equal(timelineKeyProcOutcome(0x31, { quick: true }).kind, 'none', 'quick variant has no tabs');
  assert.equal(timelineKeyProcOutcome(0x39, { quick: true }).kind, 'close');
  assert.equal(timelineKeyProcOutcome(-16, { quick: false }).to, 'DetailMenu_Close');
});

test('TimeLine draw plan: rules at x=33/91/149/207, cells at (47+58i, 196+16j), dashes on 0xFF, quick shifts every y by -12', () => {
  const bank = new Array(132).fill(0xFF);
  bank[0] = 7; // charStart 0 col
  const texts = (b, id) => `bank${b}:${id}`;
  const common = {
    bank, texts,
    getCharName: (c) => `C${c}`,
    isTabUnlocked: (t) => t !== 1,
    getDsc: (row) => `dsc-${row}`,
  };
  const menu = describeTimeLineDraw({ ...common, charStart: 0, timeStart: 0, charSel: 0, timeSel: 0 });
  const xs = [...new Set(menu.ops.filter((o) => o.w === 1 && o.h === 12).map((o) => o.x))].sort((a, b) => a - b);
  assert.deepEqual(xs, [33, 91, 149, 207]);
  const firstCell = menu.ops.find((o) => o.kind === 'gbm' && o.child === 9);
  assert.deepEqual([firstCell.x, firstCell.y], [47, 196]);
  const sel = menu.ops.find((o) => o.child === 0x0a);
  assert.deepEqual([sel.x, sel.y], [45, 194], 'selection highlight at cell-2');
  const dash = menu.ops.find((o) => o.kind === 'fill' && o.w === 8 && o.h === 2);
  assert.deepEqual([dash.x, dash.y], [119, 203], '0xFF -> 8x2 dash at cellX+14/cellY+7 (first empty cell = col 1)');
  assert.ok(menu.ops.some((o) => o.text === 'bank3:0'), 'locked column prints t/T_GAME id 0');
  assert.ok(menu.ops.some((o) => o.text === 'C0'));
  const quick = describeTimeLineDraw({ ...common, quick: true, charStart: 0, timeStart: 0, charSel: 0, timeSel: 0 });
  const qdash = quick.ops.find((o) => o.kind === 'fill' && o.w === 8 && o.h === 2);
  assert.deepEqual([qdash.x, qdash.y], [119, 191], 'the -12 y shift of the quick variant');
});

/* ============================ 9. MiniMap leaf ============================== */

test('MiniMap floor partition for EVERY room 0..44 (errata §11): 6+3+6+8+9+3+8+2 groups', () => {
  assert.deepEqual([...ROP3_FLOOR_MAP_CNT], [5, 8, 14, 22, 31, 34, 42]);
  const expectFloor = [];
  const sizes = [6, 3, 6, 8, 9, 3, 8, 2];
  let n = 0;
  for (const [f, len] of sizes.entries()) for (let k = 0; k < len; k += 1) expectFloor.push(f);
  assert.equal(expectFloor.length, 45);
  for (let idx = 0; idx <= 44; idx += 1) {
    const floor = c3.miniMapFloor(idx);
    assert.equal(floor, expectFloor[idx], `room ${idx} floor`);
    const mot = c3.miniMapMot(floor, idx);
    assert.ok(Number.isInteger(mot) && mot >= 0, `room ${idx} mot ${mot}`);
    if (floor === 0) assert.equal(mot, idx);
    else if (floor === 7) assert.equal(mot, Math.min(idx - 43, 1));
    else assert.equal(mot, idx - ROP3_FLOOR_MAP_CNT[floor - 1] - 1, `room ${idx} mot formula`);
  }
  // the partition lands exactly on the 45 d/DI_08 rows (catalogs3 expectation)
  assert.equal(c3.ROP3_EXPECTED_ROWS[8], 45);
});

test('MiniMap input: three page-0xc zones all close with -16; a miss only resets the touch point; popup dismisses with -5', { skip: DEV_SKIP }, () => {
  const ig = IG();
  const page = ig.pages[0xc];
  assert.equal(page.zoneCount, 3);
  assert.deepEqual([...new Set(page.zones.map((z) => z.act))], [15000]);
  const stu = createRoP3Stu();
  stu.initWithResource(ig);
  stu.setPage(0xc);
  for (const [x, y] of [[200, 100], [100, 50], [100, 380]]) {
    const act = stu.onEvent(TOUCH_PRESS, x, y);
    assert.deepEqual(miniMapTapOutcome(act), { kind: 'key', key: -16, to: 'Minimap_freeRes + GameFrame_SetElementFunc' });
  }
  assert.deepEqual(miniMapTapOutcome(stu.onEvent(TOUCH_PRESS, 100, 200)), { kind: 'touchpoint-init-only' });
  assert.equal(miniMapTapOutcome(-1, { popup: true }).key, -5, 'popup: the whole screen dismisses');
});

test('MiniMap draw: goal panel is CHROME-ALWAYS and -1 draws two 8x2 dashes at (116,301)/(116,321)', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  assert.equal(st.goalIdx, -1, 'the new-game default is -1 (not 0)');
  const cat = loadRoP3Catalogs(JSON.parse(fs.readFileSync(path.join(A3, 'catalogs.json'), 'utf8')));
  const panel0 = c3.getGoalPanel(cat, 0);
  assert.equal(panel0.placeholder, false);
  const plan0 = describeMiniMapDraw({ miniMapOn: true, floor: 0, mot: 0, roomTitle: '로비', goalPanel: panel0 });
  assert.ok(plan0.ops.some((o) => o.kind === 'fillBlend' && o.w === 215 && o.h === 39));
  assert.ok(plan0.ops.some((o) => o.kind === 'fill' && o.rgb === '#4c4944'));
  assert.ok(plan0.ops.some((o) => o.kind === 'outlineText' && typeof o.text === 'string'), 'real goal paints its title');
  assert.ok(!plan0.ops.some((o) => o.w === 8 && o.h === 2), 'a real goal has no dashes');
  const panel = c3.getGoalPanel(cat, -1);
  assert.equal(panel.placeholder, true, 'getGoalPanel(-1) is NOT null any more (errata §7)');
  const plan = describeMiniMapDraw({ miniMapOn: true, floor: 3, mot: 2, roomTitle: '창고', goalPanel: panel });
  const dashes = plan.ops.filter((o) => o.kind === 'fill' && o.w === 8 && o.h === 2);
  assert.deepEqual(dashes.map((d) => [d.x, d.y, d.rgb]), [[116, 301, '#404040'], [116, 321, '#404040']]);
  assert.ok(plan.ops.some((o) => o.kind === 'fillBlend' && o.w === 215), 'background still draws at -1 — it is NOT a hidden panel');
  assert.ok(!plan.ops.some((o) => o.kind === 'outlineText'));
  const off = describeMiniMapDraw({ miniMapOn: false, goalPanel: panel });
  assert.equal(off.popup, true);
  assert.ok(off.ops.some((o) => o.kind === 'fillBlend' && o.w === 225 && o.h === 40 && o.rgb === '#6e685c'));
});

/* ============================ 10. collection hub =========================== */

test('collection hub: page 9 rows + ending gallery paging from the decoded T_D_MM banks', { skip: DEV_SKIP }, () => {
  const mm = MM();
  assert.equal(mm.pages[9].zoneCount, 7); // 3 close/bands + 4 rows
  const rows = mm.pages[9].zones.filter((z) => z.act >= 15001 && z.act <= 15004);
  assert.equal(rows.length, 4);
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.row), [0, 1, 2, 3]);
  const tap0 = collMainTapOutcome(15001, { cursor: 1 });
  assert.deepEqual([tap0.kind, tap0.to], ['move-cursor', 0]);
  const tap1 = collMainTapOutcome(15003, { cursor: 2 });
  assert.deepEqual([tap1.kind, tap1.route.leaf], ['key', 'EndingMenu']);
  // EndingMenu 3x7 grid, 30 endings, 2 pages of 21
  assert.deepEqual([ROP3_ENDING_MENU.rows, ROP3_ENDING_MENU.cols, ROP3_ENDING_MENU.perPage, ROP3_ENDING_MENU.total], [3, 7, 21, 30]);
  assert.equal(endingWindow(0).cells.length, 21);
  assert.equal(endingWindow(25).cells.length, 9);
  const page = mm.pages[0xd];
  assert.equal(page.zones.filter((z) => z.act >= 15003 && z.act <= 15023).length, 21);
  assert.deepEqual(endingTapOutcome(15003, { cursor: 25 }), { kind: 'move-cursor', to: 21 }, 'page 2 cell 0 -> idx 21');
  assert.deepEqual(endingTapOutcome(15011, { cursor: 21 }), { kind: 'move-cursor', to: 29 }, 'page 2 holds 9 ids (21..29)');
  assert.deepEqual(endingTapOutcome(15012, { cursor: 21 }), { kind: 'ignore' }, 'page 2 cell 9 -> idx 30 past the 30 endings');
  assert.deepEqual(endingTapOutcome(15023, { cursor: 4 }), { kind: 'move-cursor', to: 20 }, 'page 1 cell 20 -> idx 20');
  assert.deepEqual(endingTapOutcome(15003, { cursor: 21 }), { kind: 'key', key: -5, to: 'EndDscMenu_OnMsgOpen @0x8e1d8' });
  // EndDsc page 0xe: close + two UNPROVEN buttons (host must route them)
  assert.equal(mm.pages[0xe].zoneCount, 5);
  assert.deepEqual(endDscTapOutcome(15000), { kind: 'key', key: -16, to: ROP3_ENDDSC.backTo });
  assert.equal(endDscTapOutcome(15001).route, null, 'UNPROVEN native button action stays unrouted');
});

/* ============================== 11. exclusions ============================= */

test('excluded-by-policy surfaces refuse activation with the reason cited', () => {
  // SB-19: the NetMenu is wired (createRoP3FrontAdapter); nothing refuses by policy.
  assert.deepEqual(ROP3_EXCLUDED_SURFACES, []);
  assert.equal(refuseActivation('NetMenu').reason, 'not an excluded surface (route unknown)');
  for (const s of ['CashMain', 'RankMain', 'CommMenu', 'SurveyMain/SurveyQ', 'InqueryMenu']) {
    assert.equal(refuseActivation(s).reason, 'not an excluded surface (route unknown)', `${s} implemented`);
  }
});

/* ============================ 12. fail-closed ============================== */

test('fail-closed: a malformed td/ record throws BEFORE mutating; a bad page id leaves the attach list intact', () => {
  const good = (() => {
    const rec = shellRecords().records['td/T_D_IG'];
    return Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  })();
  // pageCount inflated -> decode refuses (expectPages cross-check) and the
  // INPUT BYTES are never mutated by the decoder
  const before = Uint8Array.from(good);
  const bad = Uint8Array.from(good);
  bad[8] = 0x20; bad[9] = 0x00; // pageCount 32
  assert.throws(() => decodeTouchLayout(bad, { name: 'td/T_D_IG', expectPages: 15 }), /pageCount 32 != expected 15/);
  assert.deepEqual(Array.from(good), Array.from(before), 'the decoder never mutates its input');
  // truncated tail -> residue throw
  assert.throws(() => decodeTouchLayout(good.subarray(0, good.length - 2), { name: 'truncated' }), /residue|past EOF|truncated/);
  // the runtime: setPage with a bad id throws BEFORE clearing (never leaves a
  // half-applied page list)
  const stu = createRoP3Stu();
  stu.initWithResource(decodeTouchLayout(good, { name: 'td/T_D_IG', expectPages: 15 }));
  stu.setPage(0);
  stu.attachPage(0xc);
  const attached = stu.attachedPages;
  assert.throws(() => stu.setPage(99), /no page 99/);
  assert.deepEqual(stu.attachedPages, attached, 'the failed setPage left [0, 12] intact');
  assert.throws(() => stu.attachPage(-3), /no page/);
  assert.deepEqual(stu.attachedPages, attached);
});

/* ==================== 13. ACT_BASE table (+4 offset rule) ================== */

test('ROP3_ACT_BASE encodes the bank rule: GM 15004, MM/IG 15000', () => {
  assert.deepEqual({ ...ROP3_ACT_BASE }, { 'td/T_D_GM': 15004, 'td/T_D_MM': 15000, 'td/T_D_IG': 15000 });
});

test('[P3-C50/C51] the Sys sub-leaves answer their own T_D_GM pages (Unicorn: QuitGame_checkTouchPoint @0x52388 / HelpMenu_checkTouchPoint @0x528d0)', { skip: DEV_SKIP }, () => {
  const gm = GM();
  const hit = (pid, x, y) => { const z = gm.pages[pid].zones.find((zn) => x >= zn.absX1 && x < zn.absX2 && y >= zn.absY1 && y < zn.absY2); return z ? z.act : -1; };
  // quit page 0x18 — the drawn buttons sit INSIDE their zones (QuitGame_Render x = CX-7 -/+ 0x30, y = CY+0x40)
  assert.deepEqual([[65, 264], [161, 264], [85, 280], [214, 122], [60, 290]].map(([x, y]) => hit(0x18, x, y)), [15005, 15006, 15005, 15004, -1]);
  // native table (Unicorn, _isQuitGame 0/1) through the port's act map + cursor model
  for (const [sel, act, want] of [[0, 15005, 'move'], [0, 15006, 'resolve'], [1, 15005, 'resolve'], [1, 15006, 'move']]) {
    const r = tapYesNo(createYesNo({ isYesNoLSel: sel }), ROP3_QUITGAME_TAP[act]);
    assert.equal(r.outcome, want, `_isQuitGame ${sel} act ${act}`);
    if (want === 'move') assert.equal(r.isYesNoLSel, sel ? 0 : 1, '_isQuitGame := 1 - _isQuitGame (@0x52420-@0x52430)');
    else assert.equal(r.choice, sel ? 0 : 1, 'resolve on the selected side: 예 when _isQuitGame != 0 (@0x5942c)');
  }
  assert.equal(ROP3_QUITGAME_TAP[15004], 'cancel');
  for (const act of [15003, 15007, -1]) assert.equal(ROP3_QUITGAME_TAP[act], undefined);
  // help page 0x17
  assert.deepEqual([[47, 198], [100, 198], [127, 198], [187, 198], [100, 300], [226, 316], [100, 240], [226, 234], [214, 122], [20, 198]].map(([x, y]) => hit(0x17, x, y)),
    [15007, 15010, 15011, 15014, 15005, 15005, 15006, 15006, 15004, -1]);
  assert.deepEqual(rop3HelpTap(15010, { page: 0, inGame: true }), { kind: 'page', page: 3 }, 'Unicorn cur 0: setText(3)');
  assert.deepEqual(rop3HelpTap(15007, { page: 0, inGame: true }), { kind: 'none' }, 'same page: no-op @0x52964');
  assert.deepEqual(rop3HelpTap(15007, { page: 3, inGame: true }), { kind: 'page', page: 0 }, 'Unicorn cur 3: setText(0)');
});

test('[P3-C42] the top-level GameMenu owns T_D_GM pages 0/1/2 (GameMenu_OnMsgOpen @0x591dc-@0x591f8); the band strip is page 2 act 15007', { skip: DEV_SKIP }, () => {
  const gm = GM();
  assert.deepEqual([...ROP3_GM_TD_PAGES], [0, 1, 2]);
  const hit = (x, y) => { for (const p of ROP3_GM_TD_PAGES) { const z = gm.pages[p].zones.find((zn) => x >= zn.absX1 && x < zn.absX2 && y >= zn.absY1 && y < zn.absY2); if (z) return z.act; } return -1; };
  assert.deepEqual([[104, 385], [140, 385], [216, 387], [120, 180], [216, 330], [39, 21], [120, 290]].map(([x, y]) => hit(x, y)),
    [15007, 15007, 15007, 15005, 15006, 15000, -1]);
  assert.deepEqual(gameMenuActOutcome(15007, { state: 3, currentTab: 2 }), { kind: 'key', key: -5 }, '@0x566b4-@0x566b8');
  assert.equal(gameMenuActOutcome(15007, { state: 1 }).kind, 'drop', '@0x566ac-@0x566b0 (opening)');
  assert.deepEqual(gameMenuActOutcome(15005, { state: 3 }), { kind: 'key', key: -16 }, '@0x566c0-@0x566c4');
});
});

// --- tests/rop3-situation-banner.test.js ---
await __suiteDescribe("rop3-situation-banner", async () => {
/** [P3-C23] The RoP3 situation banner — `GameFrame_drawGameSituation @0x50ac8`.
 *
 *  Pinned to `.analysis/rop3/native/guest3.arm32` (every expectation below was
 *  produced by the native routines in Unicorn first, see
 *  tests/rop3-parity-vm.test.js for the native words and the VM machine):
 *
 *   - the draw plan: `Gbm_getWidth(_cGUIImage, 6)` (@0x50ae8, read before the
 *     [gf+7] gate @0x50aec) / 9 toward zero (smull 0x38e38e39 @0x50b14), x =
 *     s16(-([gf+8] * step)), y = s16(lcdH - 0x12) (@0x50b2c/@0x50b38), tail
 *     `drawUIBack(x, y, 0)` @0x50b50 -> the mode-0 arm @0x507d4 draws child
 *     0x1d on the touch build (`_isTouchPhone` GOT+0xc8c -> 0xb3357,
 *     MainFrame_IsTouchPhone @0x6da7c = mov r0,#1), anchor 9 (@0x507d8).
 *     Unicorn sequence B: x = -32, -28, ... -4, 0 over the nine slide frames;
 *   - the host painter (an exact AST slice of src/app.js): drawGameSituation's
 *     ONLY caller is GameFrame_Render @0x51e14 (after drawGameBotUI @0x51e10,
 *     before drawTimer @0x51e30), so the strip lands only on GameFrame frames,
 *     never under an EventMgr frame nor a shell element; SetElementFunc
 *     (@0x50488) re-arms it from the host closes;
 *   - the '*' key (T_D_IG act 15006 -> 0x2a @0x4f880, keypad '*'):
 *     GameFrame_KeyProc 0x2a @0x5106c = TimerPause(1) @0x51070 +
 *     RTimerPause(1) @0x51078, then checkAndDoEvent(-1, 4) only while
 *     _isSituOn (@0x51084-@0x511e0); the KeyProc entry gates (camera, title
 *     banner, cursor motion) drop it untouched.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));

/** i/MGR_GUI children in manifest order with their IHDR size (never viewed). */
const GUI = (() => {
  const rec = manifest.records.find((r) => r.name === 'i/MGR_GUI');
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  return rec.imageIds.map((id, child) => ({ child, width: byId.get(id).width, height: byId.get(id).height }));
})();

/* ---- production spans of the owning modular host lanes ---- */
/** One host lane file's source (`src/packs/rop3/host/<file>`). */
const laneSource = (file) => fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'host', file), 'utf8');
/** `source.slice(indexOf(a), indexOf(b, after a))` — a production span. */
const span = (source, a, b) => {
  const i = source.indexOf(a);
  assert.ok(i >= 0, `anchor ${a}`);
  const j = source.indexOf(b, i + a.length);
  assert.ok(j > i, `anchor ${b}`);
  return source.slice(i, j);
};

/** Scene-keyed maps carrying their ROOM (as boot.js builds them). */
function situSession(scenes) {
  const maps = scenes.map(({ id, roomId, conds = ['00'], funcs = ['5c07'] }) => ({
    id, roomId, header: { room: roomId }, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 1, entries: [{ id: 0, text: 'text' }] },
  }));
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
}

const ART = { banks: { 'i/MGR_GUI': GUI } };
const LCD = { W: 240, H: 400, CX: 120, CY: 200, dpy: 45 };

/** The REAL situation painter (room-paint.js) with a recording 2D context. */
function makePainter(s) {
  const ctx = { calls: [], globalAlpha: 1, drawImage(...a) { this.calls.push(a); }, save() {}, restore() {}, translate() {}, scale() {} };
  const { c } = createRop3HostContext({ rop3: { session: s }, renderer: { ctx } });
  c.paint = (lcd, art) => c.paintRoP3SituationFromLoop(lcd, art);
  return c;
}

/** The REAL '*' seam (quick-menu.js rop3SituationKey + its TimerPause banking half). */
function makeKey(s, extra = {}) {
  const { c } = createRop3HostContext({ rop3: { session: s } });
  c.rop3GameStarted = true;
  c.rop3Shell = { menu: null, leaf: null };
  c.rop3Mini = null;
  c.rop3Host = { saves: {} };
  c.rop3RoomWallPendingMs = 37.5;
  c.rop3RoomWallFracMs = 0;
  c.published = 0;
  Object.assign(c, extra);
  c.publishRoP3VmState = () => { c.published += 1; };
  c.key = () => c.rop3SituationKey();
  return c;
}
const timer = (elapsedMs) => ({ limitMs: 60000, elapsedMs, paused: false, loaded: true, style: 0 });

/* ================================ the draw plan =========================== */

test('[P3-C23] i/MGR_GUI: child 6 (the slide unit) and child 0x1d (the touch strip) are both 42x18; the unit is 4 px', () => {
  assert.equal(GUI.length, 31);
  assert.deepEqual([GUI[6].width, GUI[6].height], [42, 18]);
  assert.deepEqual([GUI[0x1d].width, GUI[0x1d].height], [42, 18]);
  assert.equal(Math.trunc(42 / 9), 4);
  assert.equal(ROP3_HUD_SITU.unitChild, 6);
  assert.equal(ROP3_HUD_SITU.childTouch, 0x1d);
});

test('[P3-C23] mode 0 (hidden) draws nothing — the [gf+7] gate @0x50aec-@0x50afc', () => {
  assert.deepEqual(describeHudSituationDraw({ mode: 0, count: 9, unitWidth: 42 }), []);
});

test('[P3-C23] the slide: counts 9..0 land at x = -36..0 on y = H - 18, child 0x1d, anchor 9 (Unicorn sequence B)', () => {
  const xs = [];
  for (let count = 9; count >= 0; count -= 1) {
    const ops = describeHudSituationDraw({ mode: count === 0 ? 2 : 1, count, unitWidth: GUI[6].width });
    assert.equal(ops.length, 1);
    const op = ops[0];
    assert.equal(op.kind, 'gbm');
    assert.equal(op.record, 'i/MGR_GUI');
    assert.equal(op.y, 382, 'ldrh [_lcdG,#0x4e] - 0x12');
    assert.equal(op.child, 0x1d, 'the touch build draws child 0x1d (@0x507f8)');
    assert.equal(op.anchor, 9, 'TOP|LEFT (@0x507d8)');
    assert.deepEqual(applyAnchor(op.x, op.y, GUI[0x1d].width, GUI[0x1d].height, op.anchor), [op.x, 382]);
    xs.push(op.x);
  }
  assert.deepEqual(xs, [-36, -32, -28, -24, -20, -16, -12, -8, -4, 0]);
  assert.equal(Object.is(xs[9], 0), true, 'the parked x is +0 (the s16 shift), never -0');
  // the parked box [0..42]x[382..400] sits beside the band's right softkey 0x1e
  // box [198..240]x[382..400] (tests/rop3-audit-G2-render.test.js) — no overlap
  const parked = [0, 382, 42, 400];
  const right = [198, 382, 240, 400];
  assert.ok(parked[2] <= right[0], 'the strip never covers the right softkey');
});

test('[P3-C23] keypad build child 6, the LIVE lcd height, and a missing unit width fails closed', () => {
  assert.equal(describeHudSituationDraw({ mode: 2, count: 0, unitWidth: 42, touch: false })[0].child, 6, 'moveq r1,#6 @0x507fc');
  assert.equal(describeHudSituationDraw({ mode: 2, count: 0, unitWidth: 42, lcd: { ...ROP3_HUD_LCD, H: 480 } })[0].y, 462, 'the live [_lcdG,#0x4e], never 400 baked in');
  assert.throws(() => describeHudSituationDraw({ mode: 1, count: 9, unitWidth: null }), RangeError);
});

/* ============================ the host painter ============================ */

test('[P3-C23] host paint: nothing on EventMgr frames, then the 4-px slide on GameFrame frames, parked at (0,382) child 0x1d', () => {
  const s = situSession([{ id: 0, roomId: 105, funcs: ['690201'] }]);
  const c = makePainter(s);
  const d = c.canvas.dataset;
  s.enterMap(0);
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:event:1:9', 'op105 parked the entry event: an EventMgr frame');
  s.tick();
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:event:1:9', 'the event-end frame is still EventMgr_Render (tickEvent -> SetElementFunc, no draw)');
  assert.equal(c.renderer.ctx.calls.length, 0, 'no strip drawn under an EventMgr frame');
  const xs = [];
  for (let i = 0; i < 10; i += 1) {
    s.tick();
    c.paint(LCD, ART);
    const call = c.renderer.ctx.calls.at(-1);
    xs.push(call[1]);
    assert.equal(call[2], 382, 'y = H - 18');
    assert.equal(call[0], GUI[0x1d], 'i/MGR_GUI child 0x1d (the touch build)');
  }
  assert.deepEqual(xs, [-32, -28, -24, -20, -16, -12, -8, -4, 0, 0]);
  assert.equal(d.rop3SituPaint, 'situ:2:0:0,382:29');
  const n = c.renderer.ctx.calls.length;
  c.rop3Shell.leaf = { kind: 'mission' };
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:shell', 'a shell element renders itself, never GameFrame_Render');
  assert.equal(c.renderer.ctx.calls.length, n);
  const off = situSession([{ id: 0, roomId: 1 }]);
  off.enterMap(0);
  off.tick();
  const c2 = makePainter(off);
  c2.paint(LCD, ART);
  assert.equal(c2.canvas.dataset.rop3SituPaint, 'situ:off', 'a room whose each-map bit is clear: [gf+7] = 0');
  assert.equal(c2.renderer.ctx.calls.length, 0);
});

test('[P3-C23] host paint fails closed on a missing slide unit (i/MGR_GUI[6], read by Gbm_getWidth @0x50ae8)', () => {
  const s = situSession([{ id: 0, roomId: 105, funcs: ['690201'] }]);
  s.enterMap(0);
  for (let i = 0; i < 14; i += 1) s.tick();
  const c = makePainter(s);
  c.paint(LCD, { banks: { 'i/MGR_GUI': GUI.map((g, i) => (i === 6 ? null : g)) } });
  assert.equal(c.canvas.dataset.rop3SituPaint, 'situ:missing:i/MGR_GUI[6]');
  assert.equal(c.renderer.ctx.calls.length, 0);
});

test('[P3-C23/A-01] host paint: a cursor OK animation that starts an event inside GameFrame_Render Map_drawMap(1) still draws the strip on that frame and suppresses it on the next EventMgr frame', () => {
  const s = situSession([{ id: 0, roomId: 1, conds: ['00', '', '', '', '01'], funcs: ['690101', '38ff00'] }]);
  s.enterMap(0);
  for (let i = 0; i < 15; i += 1) s.tick();
  assert.deepEqual(s.gameFrameSitu, { on: 1, mode: 2, count: 0 });
  const c = makePainter(s);
  const d = c.canvas.dataset;
  // Checkpoint right before the cursor OK animation finishes inside Map_drawMap(1)
  W3.cursorSetCursorMot(s.world3, 0x64, 1, 0);
  new DataView(s.world3.cur.buffer, s.world3.cur.byteOffset, s.world3.cur.byteLength).setInt16(W3.CUR.EVENT, 4, true);
  s.world3.cur[W3.CUR.ARMED] = 1;
  s.tick();
  assert.equal(s.world3LastDispatch?.dispatched, true);
  assert.equal(s.wait, 'dialogue');
  assert.equal(s._frameWasEvent, false);
  assert.equal(s.situView().gameFrame, true, 'GameFrame_Render @0x51e0c->@0x51e14 still owns this frame');
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:2:0:0,382:29');
  assert.equal(c.renderer.ctx.calls.length, 1);
  // Subsequent EventMgr frame suppresses the strip
  s.tick();
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:event:2:0');
  assert.equal(c.renderer.ctx.calls.length, 1);
});

test('[P3-C23] host source pins: Render order @0x51e10 -> @0x51e14 -> @0x51e30 -> @0x51e54; SetElementFunc twins re-arm', () => {
  const roomPaint = laneSource('room-paint.js');
  const band = span(roomPaint, 'async function paintRoP3HudBandFromLoop(c) {', 'async function stageRop3BattleArt(c) {');
  const order = [
    'paintRop3BandPlan(c, {',
    'paintRoP3SituationFromLoop(c, lcd, art);',
    "paintRop3BandClockStrip(c, art, lcd, wait, owner === 'gameFrame');",
    'paintRop3BandBanner(c, lcd, art, stepNow);',
  ];
  assert.match(span(roomPaint, 'function paintRop3BandBanner(c, lcd, art, step)', 'function stageRop3BattleArt(c) {'), /describeHudTitleBannerDraw\(/, 'the banner helper draws GameFrame_drawTitle @0x4f978');
  // [P3-S21-16] The event-owned early branch also names
  // paintRoP3SituationFromLoop (it publishes situ:event and draws nothing);
  // the Render ORDER pin starts at the GameFrame band paint.
  const bandAt = band.indexOf(order[0]);
  assert.ok(bandAt >= 0, `paintRoP3HudBandFromLoop carries ${order[0]}`);
  const at = [bandAt, ...order.slice(1).map((k) => band.indexOf(k, bandAt))];
  for (const [i, k] of order.entries()) assert.ok(at[i] >= 0, `paintRoP3HudBandFromLoop carries ${k}`);
  for (let i = 1; i < at.length; i += 1) assert.ok(at[i] > at[i - 1], `${order[i - 1]} before ${order[i]}`);
  const gateSrc = span(roomPaint, 'function resolveRop3BandSuppression(c, session) {', 'function publishRop3HudNameGate(');
  assert.match(gateSrc, /const midDrawGameFrame = session\._situMidDrawFrame === true && session\.situView\(\)\.gameFrame === true;/);
  assert.match(gateSrc, /if \(!midDrawGameFrame && session\.wait === 'dialogue'\)/);
  assert.match(gateSrc, /if \(!midDrawGameFrame && c\.rop3\.closeUpView\?\.\(\)\)/);
  const setEl = span(laneSource('quick-menu.js'), 'function rop3GameFrameSetElement(c) {', 'function rop3BankRoomWall(c) {');
  assert.ok(setEl.indexOf('sess.situReenter()') >= 0, 'rop3GameFrameSetElement re-arms (@0x50488)');
  assert.ok(setEl.indexOf('sess.situReenter()') < setEl.indexOf('if (!c.state.qm.itemEventOccur) return;'), 'the re-arm precedes the item event (@0x50454)');
  const leaf = span(laneSource('menus-shell.js'), 'function closeLeafOf(c, via) {', 'function openLeafOf(c, kind, options) {');
  const gate = leaf.indexOf('nb && !shell.menu');
  assert.ok(gate >= 0);
  assert.ok(leaf.indexOf('rop3GameFrameSetElement()', gate) > gate, 'MiniMap @0x86d28 / MissionMenu @0x87154 close into SetElementFunc');
});

/* ================================ the '*' key ============================= */

test("[P3-C23] '*' with the banner off: TimerPause banks the pending wall and pauses, no chunk 4 (KeyProc @0x5106c, Unicorn situ 0)", () => {
  const s = situSession([{ id: 0, roomId: 1 }]);
  s.enterMap(0);
  s.tick();
  s.game.timer2 = timer(1000);
  const c = makeKey(s);
  assert.equal(c.key(), 'off');
  assert.equal(s.game.timer2.elapsedMs, 1037, 'TimerPause(1) @0x5011c-@0x50138 banks the 37 whole ms of the running interval');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(c.rop3RoomWallPendingMs, undefined, 'the wall is consumed once');
  assert.equal(c.rop3RoomWallFracMs, 0.5, 'the sub-ms remainder carries');
  assert.equal(c.published, 0);
  assert.equal(s.game.eventKind, 0, 'checkAndDoEvent is not reached');
});

test("[P3-C23] '*' with the banner on runs the map's chunk 4 (checkAndDoEvent(-1, 4) @0x511d8-@0x511e0, Unicorn situ 1)", () => {
  const s = situSession([{ id: 0, roomId: 1, conds: ['00', '', '', '', '01'], funcs: ['690101', '38ff00'] }]);
  s.enterMap(0);
  for (let i = 0; i < 13; i += 1) s.tick();
  assert.equal(s.situView().on, 1);
  const c = makeKey(s);
  assert.equal(c.key(), 'chunk4');
  assert.equal(s.game.eventKind, 255);
  assert.equal(s.wait, 'dialogue', 'the situation event owns the frame');
  assert.equal(c.published, 1);
  assert.equal(c.key(), 'busy', 'KeyProc only runs on GameFrame frames');
});

test("[P3-C23] '*' is the GameFrame element's key: a shell element refuses it; the KeyProc entry gates drop it untouched", () => {
  const s = situSession([{ id: 0, roomId: 1 }]);
  s.enterMap(0);
  s.tick();
  assert.equal(makeKey(s, { rop3Shell: { menu: null, leaf: { kind: 'item' } } }).key(), 'refused');
  s.game.timer2 = timer(1000);
  s.game.titleBannerStep = 3; // [em+0x41c] bit 7 clear: the title banner gate @0x50f18
  const c = makeKey(s, { rop3RoomWallPendingMs: 20 });
  assert.equal(c.key(), 'gated:banner');
  assert.equal(c.rop3RoomWallPendingMs, 20, 'a gated key banks nothing (the pump charges the wall later)');
  assert.equal(s.game.timer2.paused, false, 'and pauses nothing');
});

test("[P3-C23] host source pins: hudKey owns 0x2a, the keypad '*' rides the same seam", () => {
  const bridge = laneSource('session-bridge.js');
  const hud = span(bridge, 'function rop3HudKey(c, key, point) {', 'function rop3HudPointKey(');
  assert.match(hud, /c\.state\.session\.sessionObj\.hudKeyArm\(k\)/);
  assert.ok(!hud.includes('surface is not owned here'), 'the 0x2a arm is owned now');
  const arm = span(bridge, 'function rop3HudKeyArm(c, key) {', 'function rop3HudHeldKey(');
  assert.match(arm, /case 0x2a: return rop3HudStarKey\(c, d\)/);
  const star = span(bridge, 'function rop3HudStarKey(c, d) {', '/* ============================== GameMenu seam');
  assert.match(star, /rop3SituationKey\(\)/);
  const router = laneSource('input-router.js');
  const kb = span(router, 'const ROP3_ROOM_SHORTCUT_KEY', '/* ------------------------------ shared reads ------------------------------ */');
  assert.match(kb, /'\*': 0x2a/);
  assert.match(router, /key === '9' \|\| key === '\*'/);
});

test("[P3-C23] real data: scene 2 (room 1) answers '*' with chunk 4 -> f6/f5/f4 by situ bit 2/1/0, nothing for bit 3", () => {
  const w = loadWorld();
  for (const [bit, fn] of [[2, 6], [1, 5], [0, 4], [3, null]]) {
    const s = newSession(w);
    s.game.eachMapSituBytes[0] = 1 << 1; // room 1 -> Map_getMapFileIdx 1
    s.loadMap(2);
    drain(s);
    assert.equal(s.situView().on, 1, 'checkSituSwOn armed it at the load and SetElementFunc re-armed it');
    s.game.swSituBytes = [1 << bit];
    const r = s.situKey();
    assert.equal(s.game.eventKind, 255);
    if (fn === null) {
      assert.equal(r.verdict, 'nofire');
    } else {
      assert.equal(r.verdict, 'chunk4');
      assert.equal(s.funcQueue[0].id, fn, `cond 9 situ ${bit} -> f${fn}`);
    }
  }
});
});

// --- tests/rop3-title-motion.test.js ---
await __suiteDescribe("rop3-title-motion", async () => {
  const parseSpriteRecord3 = __imp_0_parseSpriteRecord3;
  const getMaxFrame3 = __imp_1_getMaxFrame3;
/** Pack 3 title motion->action map + wrap rule, read from the native.
 *
 *  NEVER opens images. No browser. No src/ edits. Run this file alone:
 *  `node --test tests/rop3-title-motion.test.js`.
 *
 *  What this pins (U2 of tests/fixtures/boot-title-faithful/native-words.json):
 *  Title_changeSprMot @0x3f8dc body + its two helpers @0x3f84c/@0x3f88c +
 *  the Title_Render @0x3ff88 overrun dispatch @0x401f8-0x4038c. Words live in
 *  tests/fixtures/rop3-title-motion/native-words.json and every assertion
 *  below cites an instruction address. The disassembly source is
 *  .analysis/rop3/native/guest3.arm32, byte-identical to the APK asset
 *  assets/guest/libroomofprey3.arm32 (1135454 B).
 *
 *  Relation to tests/boot-title-faithful.test.js (NOT edited): that file pins
 *  the draws, the even-frame cell step (P3-C24), the key map, the exit, BGM track 0 and the
 *  per-frame SM_PlayBg site. EVERY assertion below is NEW: the motion byte
 *  stores, the pressMot transitions incl. the +3 variant rule, the -1 PRESS
 *  hide gate, the signed overrun compares, the full overrun dispatch
 *  (mot0 double-step, mot1 Rand(2,4), mot2/3/4 idle, mot5 goNext), the
 *  every-frame PRESS gate, the PRESS wrap, the no-jump-table proof, the
 *  first-entry state, and the SM_PlayBg-callee early-outs (U1 two levels).
 *
 *  PC+8: APPLIED and machine-checked. changeSprMot and both helpers contain
 *  NO `addls pc,pc,rN,lsl #2` (test 'no jump-table idiom' scans every
 *  recorded word). The three `add rX,pc,rY` sites are AL-cond base
 *  materializations (Rd=r4/r3/r4, never pc). The map is cmp/beq/bne branch
 *  logic, so there is no table base to misread by 4.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const words = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'rop3-title-motion', 'native-words.json'), 'utf8'));

/* ---------------- reference model: transcribed instruction-by-instruction.
 *  changeSprMot @0x3f8dc; helpers @0x3f84c (pure) / @0x3f88c (store).
 *  State: { motion, titleCell, pressMot, pressCell, flag }. Bytes are
 *  SIGNED where the native uses ldrsb/cmn/ble, UNSIGNED where it uses ldrb.
 *  ------------------------------------------------------------------------ */

const s8 = (v) => ((v | 0) << 24) >> 24;
const u8 = (v) => (v | 0) & 0xff;

/** Shared +3 core (helper bodies @0x3f860-0x3f87c / @0x3f894-0x3f8c4):
 *  r = (~arg)>>>31 (1 iff arg>=0); killed when flag==0; +3 iff r!=0. */
function variantPlus3(arg, flag) {
  let r = (~(arg | 0) >>> 31) & 1; // mvn + lsr #0x1f
  if (flag === 0) r = 0; // moveq r,#0
  return r !== 0 ? 3 : 0;
}

/** Pure helper @0x3f84c: returns (s8)(arg + plus3). No stores. */
function pressHelperPure(arg, flag) {
  return s8(arg + variantPlus3(arg, flag)); // addne/lslne/asrne
}

/** Title_changeSprMot @0x3f8dc. */
function changeSprMot(st, m) {
  const next = { ...st, titleCell: 0, motion: u8(m) }; // strb 0 @0x3f8fc; strb r0 @0x3f904
  if (m === 1) { // cmp r0,#1 @0x3f8e8; beq @0x3f908
    if (s8(next.pressMot) !== -1) return next; // ldrsb @0x3f920; cmn #1 @0x3f924; bne @0x3f928
    next.pressMot = s8(pressHelperPure(0, next.flag)); // mov r0,r5=0 @0x3f92c; bl @0x3f930
    next.pressCell = 0; // strb r5 @0x3f93c
    return next;
  }
  if (m === 5) { // cmp r0,#5 @0x3f90c; beq @0x3f910
    next.pressMot = s8(pressHelperPure(2, next.flag)); // mov r0,#2 @0x3f944; bl @0x3f948
    next.pressCell = 0; // strb r5 @0x3f954
  }
  return next; // pop @0x3f914 / @0x3f940 / @0x3f958
}

/** PRESS visible iff pressMot != -1 (Render @0x40028 ldrsb / @0x4002c cmn #1 / @0x40030 beq skip). */
function pressVisible(st) {
  return s8(st.pressMot) !== -1;
}

/** TITLE action is the motion byte itself (strb @0x3f904; ldrsb action @0x3fff8). */
function titleAction(motion) {
  return u8(motion);
}

/** Overrun detect: s8(cell) > s8(maxFrame) (Render @0x40204-0x40210, ble). */
function overruns(cell, maxFrame) {
  return s8(cell) > s8(maxFrame);
}

/** PRESS gate, runs EVERY frame (Render @0x4023c-0x40258). */
function pressGate(st) {
  return s8(st.pressMot) === s8(pressHelperPure(0, st.flag)); // beq @0x40258
}

/** Full frame-end: TITLE overrun dispatch + every-frame PRESS gate + PRESS wrap.
 *  maxTitle/maxPress are runtime SP_getMaxFrame results (passed in, never pinned
 *  here); rand24 injects UM_Rand(2,4) @0x40318. Returns { state, events }. */
function frameEnd(st, maxTitle, maxPress, rand24) {
  let next = { ...st };
  const events = [];
  if (overruns(next.titleCell, maxTitle)) {
    const m = u8(next.motion); // ldrb @0x40214
    if (m === 0) { // beq @0x4021c
      next = changeSprMot(next, 1); // @0x402f4-0x402f8
      next = changeSprMot(next, rand24); // fallthrough re-read @0x402fc -> mot1 Rand path @0x40310-0x40324
      events.push('mot0:idle-then-variant');
    } else if (((m - 1) >>> 0) <= 3) { // sub @0x40220; cmp #3 @0x40224; bls @0x40228
      if (m === 1) { // cmp #1 @0x4022c; beq @0x40230
        next = changeSprMot(next, rand24); // @0x40310-0x40324
        events.push('mot1:variant');
      } else {
        next = changeSprMot(next, 1); // mov r0,#1 @0x40234; bl @0x40238
        events.push('mot2/3/4:idle');
      }
    } else if (m === 5) { // cmp #5 @0x40264
      events.push('goNext'); // bl Title_goNextState @0x3fedc @0x4026c
    }
  }
  if (pressGate(next)) {
    if (overruns(next.pressCell, maxPress)) { // @0x4036c-0x40378
      next.pressMot = s8(pressHelperPure(1, next.flag)); // mov r0,#1 @0x4037c; bl @0x3f88c @0x40380
      next.pressCell = 0; // @0x40384
      events.push('press-wrap');
    }
  }
  return { state: next, events };
}

/* ---------------- fixture cross-check ---------------- */

test('fixture carries changeSprMot + both helpers + wrap + audio words', () => {
  assert.equal(words.source.guest_sha256_prefix, '292825e159251b23');
  assert.equal(words.changeSprMot.body.length, 32); // 0x3f8dc-0x3f958, returns only
  assert.equal(words.helpers.pure_0x3f84c.body.length, 14);
  assert.equal(words.helpers.store_0x3f88c.body.length, 17);
  assert.ok(words.render_wrap.words['0x40238'].length === 8);
  assert.equal(words.audio.tail_0x8a4bc.body.length, 35);
});

test('no jump-table idiom in changeSprMot or either helper (PC+8 N/A, machine-checked)', () => {
  // `addls pc,pc,rN,lsl #2` needs cond=LS(0x9), opcode=ADD(0x4), Rn=pc, Rd=pc.
  const bodies = [words.changeSprMot.body, words.helpers.pure_0x3f84c.body, words.helpers.store_0x3f88c.body];
  for (const body of bodies) {
    for (const ins of body) {
      const w = parseInt(ins.word, 16);
      const isTableBranch = (w >>> 28) === 0x9 && ((w >>> 21) & 0xf) === 0x4
        && ((w >>> 16) & 0xf) === 0xf && ((w >>> 12) & 0xf) === 0xf;
      assert.equal(isTableBranch, false, `${ins.addr} ${ins.asm} is not a table branch`);
      if ((w >>> 28) === 0xe && ((w >>> 26) & 0x3) === 0 && ((w >>> 21) & 0xf) === 0x4) {
        assert.notEqual((w >>> 12) & 0xf, 0xf, `${ins.addr}: plain add never targets pc`);
      }
    }
  }
  assert.equal(words.changeSprMot.jump_table_check.found_addls_pc, false);
  assert.equal(words.changeSprMot.jump_table_check.PC_plus_8_applied, true);
  // The only adds are the three AL base materializations (Rd=r4/r3/r4).
  assert.deepEqual(
    [...bodies[0], ...bodies[1], ...bodies[2]].filter((i) => i.asm.startsWith('add ')).map((i) => i.addr),
    ['0x3f8ec', '0x3f854', '0x3f89c']);
});

/* ---------------- U2a: motion->action map ---------------- */

test('TITLE cell=0 and motion=m on EVERY path (stores precede all branches)', () => {
  for (const m of [0, 1, 2, 3, 4, 5, 6]) {
    const s = changeSprMot({ motion: 9, titleCell: 41, pressMot: 2, pressCell: 7, flag: 0 }, m);
    assert.equal(s.titleCell, 0, `mot ${m}: strb @0x3f8fc`);
    assert.equal(s.motion, m, `mot ${m}: strb @0x3f904`);
  }
});

test('mot==1 gates on pressMot==-1 (signed ldrsb+cmn @0x3f920-0x3f928)', () => {
  const blocked = changeSprMot({ motion: 0, titleCell: 5, pressMot: 0, pressCell: 9, flag: 0 }, 1);
  assert.deepEqual([blocked.pressMot, blocked.pressCell], [0, 9], 'bne @0x3f928: PRESS side untouched');
  const open = changeSprMot({ motion: 0, titleCell: 5, pressMot: -1, pressCell: 9, flag: 0 }, 1);
  assert.deepEqual([open.pressMot, open.pressCell], [0, 0], 'helper(0) @0x3f930 + strb @0x3f93c');
  const openV = changeSprMot({ motion: 0, titleCell: 5, pressMot: -1, pressCell: 9, flag: 7 }, 1);
  assert.deepEqual([openV.pressMot, openV.pressCell], [3, 0], '+3 iff flag != 0');
  // 0xFF byte reads back as -1 through ldrsb, so the gate is byte-exact.
  const ff = changeSprMot({ motion: 0, titleCell: 5, pressMot: 0xff, pressCell: 9, flag: 0 }, 1);
  assert.deepEqual([ff.pressMot, ff.pressCell], [0, 0]);
});

test('mot==5 sets pressMot=helper(2); other motions leave PRESS alone', () => {
  const five = changeSprMot({ motion: 1, titleCell: 4, pressMot: 0, pressCell: 6, flag: 0 }, 5);
  assert.deepEqual([five.motion, five.pressMot, five.pressCell], [5, 2, 0]); // mov r0,#2 @0x3f944
  const fiveV = changeSprMot({ motion: 1, titleCell: 4, pressMot: 0, pressCell: 6, flag: 1 }, 5);
  assert.deepEqual([fiveV.pressMot, fiveV.pressCell], [5, 0]);
  for (const m of [0, 2, 3, 4, 6]) {
    const s = changeSprMot({ motion: 9, titleCell: 4, pressMot: 2, pressCell: 6, flag: 1 }, m);
    assert.deepEqual([s.pressMot, s.pressCell], [2, 6], `mot ${m}: fallthrough @0x3f914, no helper call`);
  }
});

test('helper +3 rule: negative args never gain +3; flag 0 kills it', () => {
  assert.equal(pressHelperPure(-1, 1), -1); // mvn+lsr gives r=0 for negatives
  assert.equal(pressHelperPure(-1, 0), -1);
  assert.equal(pressHelperPure(0, 0), 0);
  assert.equal(pressHelperPure(0, 5), 3);
  assert.equal(pressHelperPure(1, 0), 1);
  assert.equal(pressHelperPure(1, 5), 4);
  assert.equal(pressHelperPure(2, 0), 2);
  assert.equal(pressHelperPure(2, 9), 5);
});

test('PRESS hidden iff pressMot==-1; TITLE action IS the motion byte', () => {
  assert.equal(pressVisible({ pressMot: -1 }), false); // cmn #1/beq @0x4002c-0x40030 skips draw
  assert.equal(pressVisible({ pressMot: 0 }), true);
  assert.equal(pressVisible({ pressMot: 0xff }), false, 'ldrsb @0x40028: 0xFF is -1');
  for (const m of [0, 1, 2, 3, 4, 5]) assert.equal(titleAction(m), m); // strb @0x3f904 -> ldrsb @0x3fff8
});

/* ---------------- U2b: wrap rule ---------------- */

test('overrun detect is a SIGNED byte compare (ble @0x40210 / @0x40378)', () => {
  assert.equal(overruns(33, 32), true);
  assert.equal(overruns(32, 32), false, 'ble: equal is NOT overrun');
  assert.equal(overruns(-1, 5), false, 'ldrsb: 0xFF cell is -1, never overruns');
});

test('TITLE overrun dispatch: mot0 double-steps, mot1 takes Rand(2,4), mot2/3/4 idle, mot5 goNext', () => {
  const base = { titleCell: 100, pressMot: 9, pressCell: 0, flag: 0 };
  // mot0: change(1) [pressMot 9 != -1, PRESS untouched] then re-dispatch as 1 -> change(rand).
  let r = frameEnd({ ...base, motion: 0 }, 32, 40, 3);
  assert.deepEqual([r.state.motion, r.state.titleCell, r.state.pressMot], [3, 0, 9]);
  assert.ok(r.events.includes('mot0:idle-then-variant'));
  // mot1: pressMot untouched (7), motion = rand.
  r = frameEnd({ ...base, motion: 1, pressMot: 7 }, 32, 40, 2);
  assert.deepEqual([r.state.motion, r.state.pressMot], [2, 7]);
  assert.ok(r.events.includes('mot1:variant'));
  // mot2/3/4 -> change(1): TITLE mot=1/cell=0; PRESS side follows the -1 gate.
  for (const m of [2, 3, 4]) {
    r = frameEnd({ ...base, motion: m, pressMot: 7 }, 32, 40, 2);
    assert.deepEqual([r.state.motion, r.state.pressMot], [1, 7], `mot ${m}: gate closed, PRESS untouched`);
    r = frameEnd({ ...base, motion: m, pressMot: -1 }, 32, 40, 2);
    assert.deepEqual([r.state.motion, r.state.pressMot], [1, 0], `mot ${m}: gate open, helper(0)`);
  }
  // mot5 -> goNextState, no motion write.
  r = frameEnd({ ...base, motion: 5 }, 32, 40, 2);
  assert.deepEqual([r.state.motion, r.events[0]], [5, 'goNext']); // b @0x40270 to gate
  // other (unsigned ldrb, e.g. 6) -> gate only, no motion change, no goNext.
  r = frameEnd({ ...base, motion: 6 }, 32, 40, 2);
  assert.deepEqual([r.state.motion, r.events], [6, []]);
});

test('PRESS gate runs every frame even with no TITLE overrun; PRESS wrap sets helper(1)', () => {
  // No TITLE overrun (cell 3 <= max 32) but pressMot == helper(0) -> PRESS checked.
  let r = frameEnd({ motion: 1, titleCell: 3, pressMot: 0, pressCell: 50, flag: 0 }, 32, 8, 2);
  assert.deepEqual([r.state.pressMot, r.state.pressCell], [1, 0]); // mov r0,#1 @0x4037c
  assert.ok(r.events.includes('press-wrap'));
  assert.equal(r.state.motion, 1, 'no TITLE overrun -> no TITLE dispatch');
  // Variant flag: helper(0)=3 matches pressMot 3; wrap yields helper(1)=4.
  r = frameEnd({ motion: 1, titleCell: 3, pressMot: 3, pressCell: 50, flag: 1 }, 32, 8, 2);
  assert.deepEqual([r.state.pressMot, r.state.pressCell], [4, 0]);
  // Gate closed: pressMot 7 != helper(0)=0 -> PRESS overrun ignored.
  r = frameEnd({ motion: 1, titleCell: 3, pressMot: 7, pressCell: 50, flag: 0 }, 32, 8, 2);
  assert.deepEqual([r.state.pressMot, r.state.pressCell, r.events], [7, 50, []]);
  // Gate closed by flag mismatch: pressMot 0 != helper(0)=3 when flag set.
  r = frameEnd({ motion: 1, titleCell: 3, pressMot: 0, pressCell: 50, flag: 1 }, 32, 8, 2);
  assert.deepEqual([r.state.pressMot, r.state.pressCell, r.events], [0, 50, []]);
});

/* ---------------- init (first entry) ---------------- */

test('first-entry state is zero: no init writes in the title path', () => {
  // Read, not inferred: Initialize/SetElementFunc/Finalize/goNext/KeyPressed
  // bodies in the fixture carry no strb to the motion/cell/flag bytes
  // (Initialize only: resources + _isTitleToMenu=1 + zero @[base+0x96c]).
  assert.deepEqual(words.init.first_entry, { motion: 0, titleCell: 0, pressMot: 0, pressCell: 0 });
  const s = changeSprMot({ motion: 0, titleCell: 0, pressMot: 0, pressCell: 0, flag: 0 }, 0);
  assert.equal(pressVisible(s), true, 'PRESS action 0 drawn from frame one (pressMot 0 != -1)');
});

/* ---------------- U1 (bonus, two levels read) ---------------- */

test('SM_PlayBg callee: two silent early-outs, else unconditional re-issue (no latch, no same-track skip)', () => {
  const tail = words.audio.tail_0x8a4bc;
  // Every recorded compare is against #0: enable byte, handle word, mixer return.
  assert.deepEqual(tail.compares.map((c) => c.addr), ['0x8a4dc', '0x8a504', '0x8a514']);
  for (const c of tail.compares) assert.match(c.word, /^e35[03]0000$/);
  // Early-out paths store nothing: bne @0x8a4e0 falls to pop @0x8a4e4; bne @0x8a518 jumps back to pop.
  assert.deepEqual(tail.early_outs.map((e) => e.addr), ['0x8a4e0/0x8a4e4', '0x8a518']);
  // PLAY block @0x8a51c-0x8a540: one constant + two pass-through byte stores, no compare after them.
  assert.deepEqual(tail.stores_play_block.map((s) => s.addr), ['0x8a52c', '0x8a538', '0x8a540']);
  assert.match(tail.stores_play_block[0].value, /^1 /);
  assert.match(tail.verdict, /NO once-latch/);
});

/* ---------------- [P3-C24] the whole Title_Render frame vs Unicorn ---------------- */

test('[P3-C24] Title_Render: draw storeback, even-frame gate, post-dispatch PRESS max (words)', () => {
  const ELF = fs.readFileSync(path.join(here, '..', '.analysis', 'rop3', 'native', 'guest3.arm32'));
  const W = (a) => ELF.readUInt32LE(a);
  assert.deepEqual([W(0x40014), W(0x4001c)], [0xeb012bcf, 0xe5c70040], 'bl SP_drawSprite (TITLE); strb r0,[r7,#0x40]');
  assert.deepEqual([W(0x40068), W(0x4006c)], [0xeb012bba, 0xe5c70040], 'bl SP_drawSprite (PRESS); strb r0,[r7,#0x40]');
  assert.deepEqual([W(0x401b8), W(0x401bc), W(0x401c0), W(0x401c4)], [0xeb01130e, 0xe5903000, 0xe3130001, 0x1a000008], 'MainFrame[0] & 1: odd frames skip');
  assert.deepEqual([W(0x401d4), W(0x401dc), W(0x401e0), W(0x401d8), W(0x401e4), W(0x401e8)],
    [0xe5d20040, 0xe2800001, 0xe5c20040, 0xe5d31040, 0xe2812001, 0xe5c32040], 'ldrb/add #1/strb: u8 cells');
  assert.deepEqual([W(0x401fc), W(0x40200)], [0xe1d610d0, 0xeb0129ca], 'TITLE max: pre-dispatch motion');
  assert.deepEqual([W(0x40250), W(0x40368)], [0xe1d310d0, 0xeb012970], 'PRESS max: post-dispatch pressMot');
  assert.deepEqual([W(0x8afc4), W(0x8afcc), W(0x8afd4), W(0x8afdc), W(0x8afe0), W(0x8aff4), W(0x8afa0)],
    [0xe1590c40, 0xc3a02001, 0xe1922fa9, 0x13a01000, 0x01a01009, 0x11a09001, 0xe1a00009], 'SP_drawSprite returns 0 for an out-of-range cell');
  assert.deepEqual([W(0x6e4e8), W(0x6e4ec), W(0x6e4f0), W(0x6e4f8)], [0xe3530ffa, 0xe2833001, 0xe5803000, 0xda000002], 'MainFrame_Process');
});

test('[P3-C24] titleDrawPhase + stepRoP3Title replay the Unicorn Title_Render trace (real SPR_TITLE / SPR_PRESS)', () => {
  const S = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets3', 'sprites.json'), 'utf8'));
  const rec = (n) => {
    const s = S.sprites.find((x) => x.name === n && x.kind === 'definition');
    return parseSpriteRecord3(Uint8Array.from(s.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), n);
  };
  const R = { TITLE: rec('s/SPR_TITLE'), PRESS: rec('s/SPR_PRESS') };
  const maxFrameOf = (k, a) => getMaxFrame3(R[k], a, 0);
  const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
  // Unicorn: Title_SetElementFunc, then Title_Render at MainFrame[0] = 1..N (real SP_loadSpResS / SP_drawSprite /
  // SP_getMaxFrame over the shipped definitions; draw leaves, HF text, BGM and goNext stubbed; _isTouchPhone 1;
  // UM_Rand fixed). After-frame state = [motion, titleCell, pressMot, pressCell].
  const play = (rand, n, keyAfter = null) => {
    let st = initialRoP3TitleState();
    const after = []; const drawn = []; const events = [];
    for (let f = 1; f <= n; f += 1) {
      if (keyAfter !== null && f === keyAfter + 1) st = titleKeyPress(st).state; // Title_KeyPressed between frames
      st = titleDrawPhase(st, maxFrameOf);
      drawn.push([st.titleCell, st.pressCell]);
      const r = stepRoP3Title(st, f, maxFrameOf, rand);
      st = r.state;
      events.push(r.events);
      after.push([st.motion, st.titleCell, st.pressMot, st.pressCell]);
    }
    return { after, drawn, events };
  };
  const idle = play(2, 400);
  assert.equal(sha(idle.after), 'b85b5196026b2ed1e8237d8253a6c35dee9eb5c24167eb51f160b6555881b80c', 'UM_Rand 2, frames 1..400');
  assert.equal(sha(play(3, 200).after), 'd9d1efe141e6c11c59f1df9578356b981b68ec8741b6267545ede59e1806c2af', 'UM_Rand 3, frames 1..200');
  const at = (f) => idle.after[f - 1];
  assert.deepEqual(at(1), [0, 0, -1, 0], 'frame 1 reads MainFrame 1 (odd): no step');
  assert.deepEqual(at(2), [0, 1, -1, 1]);
  assert.deepEqual(at(65), [0, 32, -1, 32]);
  assert.deepEqual(at(66), [2, 0, 3, 0], 'mot0 overrun: change(1) opens PRESS at 3, then change(rand)');
  assert.deepEqual(at(72), [2, 3, 4, 0], 'PRESS action 3 (3 cells) checked post-dispatch, wraps to 4');
  assert.deepEqual(at(100), [1, 0, 4, 14]);
  assert.deepEqual(at(102), [2, 0, 4, 15]);
  assert.deepEqual(at(130), [2, 14, 4, 29]);
  assert.deepEqual(at(131), [2, 14, 4, 0], 'cell 29 > max 28: SP_drawSprite draws and stores 0');
  assert.deepEqual(idle.drawn[130], [14, 0], 'frame 131 paints PRESS cell 0');
  assert.deepEqual(at(132), [2, 15, 4, 1], 'and the loop runs on (no freeze)');
  assert.deepEqual(at(189), [2, 7, 4, 0]);
  assert.deepEqual(at(200), [2, 13, 4, 6]);
  assert.deepEqual(at(400), [2, 5, 4, 19]);
  assert.deepEqual([...new Set(idle.drawn.slice(72).map(([, p]) => p))].sort((x, y) => x - y), Array.from({ length: 29 }, (_, i) => i),
    'every action-4 cell 0..28 is painted, none above');
  const key = play(2, 98, 80);
  assert.deepEqual(key.after[79], [2, 7, 4, 4]);
  assert.deepEqual(key.after[80], [5, 0, 5, 0], 'changeSprMot(5): PRESS action 5');
  assert.deepEqual(key.after[88], [5, 4, 5, 4]);
  assert.deepEqual(key.after[97], [5, 9, 5, 9]);
  assert.ok(key.events[97].includes('goNext') && key.events.slice(80, 97).every((e) => !e.includes('goNext')), 'Title_goNextState first at frame 98');
});
});

// --- tests/rop3-touch-gate.test.js ---
await __suiteDescribe("rop3-touch-gate", async () => {
/** The REAL pack-3 host owners (input-router.js / minigames.js / frame-loop.js).
 *  v6 197/181/188/198; current-layout adaptation. */

const pointer = (id = 7, x = 30, y = 50, isPrimary) => ({
  pointerId: id, pointerType: 'touch', clientX: x, clientY: y, isPrimary,
  button: 0, preventDefault() {}, stopImmediatePropagation() {}, target: {},
});
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** The installed host stack with the Release-family hold fixture. The mini
 *  record's `state` accessor counts the lane's MiniGame_KeyReleased deliveries
 *  (`rop3DeliverTouchUp` calls the lane-local rop3MiniStep). */
function fixture(values = {}, rop3 = null) {
  const steps = [];
  const host = createRop3HostContext({ rop3: rop3 ?? undefined });
  const context = host.c;
  let state = { family: 'Release' };
  context.rop3Mini = {
    slot: 8, art: null, clockMs: 0, loading: false, touchReleaseX: -1,
    get state() { return state; },
    set state(next) { state = next; steps.push({ type: 'keyup', key: mini.KEY.OK }); },
  };
  Object.assign(context, values);
  return { ...host, context, steps, gesture: context.rop3Gesture };
}

test('pack-3 tracked release answers once per frame (first UP wins, mid 181/197)', () => {
  const { context, steps, gesture, dispose } = fixture();
  gesture.pointerDown(pointer(9, 10, 20, true), 10, 20);
  gesture.pointerDown(pointer(2, 30, 40, false), 30, 40);
  context.rop3ReleaseTrackedTouchHold();
  // MainFrame_setTouchReleaseTime @0x6e32c returns while signed _tReleaseX>0
  // (0x6e348-0x6e358), so a cancel flush's ascending UP entries deliver ONE
  // MiniGame_KeyReleased (the first, id 2) until MainFrame_initTouchPoint.
  assert.deepEqual(steps.map(input => [input.type, input.key]), [['keyup', mini.KEY.OK]]);
  assert.equal(context.rop3Mini.touchReleaseX, 30, 'the delivered UP is the first ascending entry (id 2, x 30)');
  assert.deepEqual(gesture.trackedIds, [], 'both tracked entries are still consumed');
  context.rop3ReleaseTrackedTouchHold();
  assert.equal(steps.length, 1);
  dispose();
});

test('pack-3 Release: a bare pointerup releases nothing, the first tracked one releases once (mid 197)', () => {
  const { context, steps, gesture, dispose } = fixture();
  context.handleRoP3PointerUp(pointer(999));
  assert.equal(steps.length, 0, 'foreign UP cannot clear a keyboard hold');
  gesture.pointerDown(pointer(7, 10, 20, true), 10, 20);
  gesture.pointerDown(pointer(8, 30, 40, false), 30, 40);
  context.handleRoP3PointerUp(pointer(7, 10, 20, true));
  assert.equal(gesture.accepting, true, 'primary-first lift is POINTER_UP, not final UP');
  context.handleRoP3PointerUp(pointer(8, 30, 40, false));
  context.handleRoP3PointerUp(pointer(8));
  // Only one MainFrame_PointRelease reaches MiniGame_KeyReleased before the
  // next frame: the first UP stores _tReleaseX>0, the second returns
  // (setTouchReleaseTime @0x6e32c, 0x6e348-0x6e358).
  assert.deepEqual([steps.length, context.rop3Mini.touchReleaseX], [1, 10], 'only the id-7 UP (x 10) released');
  assert.equal(gesture.accepting, false);
  dispose();
});

test('pack-3 Release: pointercancel releases a tracked hold like a lift (mid 181)', () => {
  const { context, steps, gesture, dispose } = fixture();
  gesture.pointerDown(pointer(9, 10, 20, true), 10, 20);
  gesture.pointerDown(pointer(2, 30, 40, false), 30, 40);
  context.handleRoP3PointerCancel(pointer(999));
  assert.deepEqual([steps.length, context.rop3Mini.touchReleaseX], [1, 30], 'one release per frame (_tReleaseX @0x6e32c), first ascending id 2');
  context.handleRoP3PointerCancel(pointer(999));
  assert.equal(steps.length, 1);
  dispose();
});

/** Mutable host-adapter stub for tests that only need the pre-game tap tail. */
function hostStub() {
  return {
    audio: { noteGesture() {}, suspend() {}, handle() {} },
    saves: {},
    title: { handlePointer: () => 'none' },
    front: {},
    menu: {},
  };
}

test('pack-3 tap gate covers every owner, rejects third contacts and flushes stale DOWN first', async () => {
  let lastPointer = null;
  const { context, steps, gesture, dispose } = fixture({
    rop3SoftkeyTapBusy: false, isPrimaryPointerButton: () => true,
    eventLogicalPoint: (event) => {
      lastPointer = event.pointerId;
      return { x: event.clientX, y: event.clientY };
    },
    rop3Host: hostStub(),
  });
  // The tap router's first act (routeRoP3LogicalTap) is the admitted DOWN.
  context.state.session.host.audio.noteGesture = () => steps.push(['down', lastPointer]);
  for (const event of [pointer(9, 10, 20, true), pointer(2, 30, 40, false), pointer(3, 50, 60, false)]) {
    context.runRoP3SoftkeyTap(event); await settle();
  }
  assert.deepEqual(steps.slice(0, 2), [['down', 9], ['down', 2]]);
  assert.deepEqual(gesture.contactIds, [2, 3, 9]);
  context.runRoP3SoftkeyTap(pointer(10, 70, 80, true)); await settle();
  // The stale-gesture flush delivers every tracked UP to the host, but the
  // frame's setTouchReleaseTime @0x6e32c grants MiniGame_KeyReleased only to
  // the first one (id 2).
  assert.deepEqual(steps.slice(2), [{ type: 'keyup', key: mini.KEY.OK }, ['down', 10]]);
  assert.equal(context.rop3Mini.touchReleaseX, 30, 'the flushed UP was the first tracked id (2)');
  dispose();
});

test('pack-3 minigame handoff preserves the host gesture across owners', () => {
  const { context, gesture, dispose } = fixture({}, { session: { pendingRequest: null } });
  gesture.pointerDown(pointer(7, 10, 20, true), 10, 20);
  context.mountRoP3Minigame();
  assert.deepEqual(gesture.trackedIds, [7], 'an already-mounted owner must not erase host admission');
  context.rop3ReleaseTrackedTouchHold(pointer(7));
  assert.deepEqual(gesture.trackedIds, []);
  dispose();
});

test('pack-3 keydown while hidden is dropped before any gesture or dispatch (mid 188)', () => {
  for (const hidden of [true, false]) {
    let consulted = 0;
    const { context, dispose } = fixture({
      rop3AppHidden: hidden,
      isEditableKeyTarget: () => { consulted++; return true; },
      rop3Host: { audio: { noteGesture() {} } },
    });
    context.handleRoP3Keydown({ key: '5', target: {}, preventDefault() {}, stopPropagation() {} });
    assert.equal(consulted, hidden ? 0 : 1);
    dispose();
  }
});

test('pack-3 keyup while hidden is dropped; visible still releases (mid 188)', () => {
  for (const hidden of [true, false]) {
    let releases = 0;
    const { context, dispose } = fixture({
      rop3AppHidden: hidden, rop3Mini: null, rop3GameStarted: true,
      rop3Shell: { menu: null, leaf: null },
    }, {
      session: {
        game: {},
        world3KeyUp: () => releases++,
        snapshot: () => ({ mapId: 0, wait: null, error: null, queue: [], inventory: [], dialogue: null }),
        situView: () => ({ on: 0, mode: 0, count: 0 }),
      },
    });
    context.handleRoP3Keyup({ key: '5', target: {} });
    // S22-06: mapped keyup releases only the active owner (room idle here), not both
    assert.equal(releases, hidden ? 0 : 1);
    dispose();
  }
});

test('pack-3 hide flushes a tracked touch hold; a key-only hold survives (mid 181/188)', () => {
  for (const tracked of [true, false]) {
    const { context, gesture, steps, dispose } = fixture({
      rop3PumpLastTs: 9, rop3GameStarted: false,
      rop3Shell: { menu: null, leaf: null }, // the real closure always has it; the bag/minimap owner read
      rop3Host: hostStub(),
    });
    context.state.session.host.audio.suspend = () => steps.push('pauseBgm');
    context.rop3HostBoundary = installHostGestureBoundary({
      gesture, isLive: context.rop3InputLive, point: () => null, release: context.rop3DeliverTouchUp,
    });
    if (tracked) {
      gesture.pointerDown(pointer(9, 10, 20, true), 10, 20);
      gesture.pointerDown(pointer(2, 30, 40, false), 30, 40);
    }
    context.rop3OnAppHide();
    // The hide flush cancels ascending (2 then 9); the guest's
    // setTouchReleaseTime @0x6e32c only lets the first UP release the hold.
    assert.deepEqual(steps.map((s) => (s === 'pauseBgm' ? s : 'up')), tracked ? ['up', 'pauseBgm'] : ['pauseBgm']);
    if (tracked) assert.equal(context.rop3Mini.touchReleaseX, 30, 'the first flushed UP is id 2');
    assert.equal(context.rop3AppHidden, true);
    // The scheduling carry resets, but the wall-clock sample survives the
    // hide: MainFrame_HideNotify @0x6e5f4 only stops MyTimer deliveries, it
    // never re-stamps the clocks.
    assert.equal(context.rop3PumpLastTs, 9);
    context.rop3ReleaseTrackedTouchHold(pointer(9));
    assert.equal(steps.length, tracked ? 2 : 1, 'late hidden lift never releases again');
    dispose();
  }
});

test('pack-3 actual layout changes flush; unchanged resize notifications preserve the hold (browser-adaptive)', () => {
  const { context, steps, gesture, dispose } = fixture();
  let rect = { left: 0, top: 0, width: 480, height: 800 };
  const layout = observeHostLayout({ getBoundingClientRect: () => rect }, context.rop3ReleaseTrackedTouchHold);
  try {
    gesture.pointerDown(pointer(7, 10, 20, true), 10, 20);
    layout.sample();
    assert.equal(steps.length, 0);
    rect = { ...rect, width: 320, height: 533 };
    layout.sample();
    assert.equal(steps.length, 1, 'synchronous initial sample catches change before any observer notification');
    layout.sample();
    assert.equal(steps.length, 1);
  } finally { layout.disconnect(); dispose(); }
});

test('[P3-C40] while the art loads rop3MiniStep is MainFrame_NullKey: every key, touch, keyup and frame is dropped, nothing latches', () => {
  const { c: context, dispose } = createRop3HostContext();
  const start = mini.createMiniGame(10, { nowMs: 0 }); // Grasp opens in PLAY (no intro card)
  context.rop3Mini = { slot: 10, state: start, art: null, clockMs: 0, loading: true };
  for (const input of [{ type: 'key', key: mini.KEY.RIGHT }, { type: 'touch', act: 15001 },
    { type: 'tick', nowMs: 50, frames: 1, wallMs: 50 }, { type: 'keyup', key: mini.KEY.RIGHT }]) {
    assert.equal(context.rop3MiniStep(input), 'loader', input.type);
  }
  assert.equal(context.rop3Mini.state, start, 'the state object is untouched');
  assert.equal(context.rop3Mini.pressedSinceFrame, undefined, 'nothing latched');
  assert.equal(context.canvas.dataset.rop3MiniInput, 'loader:keyup');
  context.rop3Mini.loading = false; // LoadFrame_Finalize -> MiniGame_SetElementFunc
  context.rop3MiniStep({ type: 'key', key: mini.KEY.RIGHT });
  context.rop3MiniStep({ type: 'tick', nowMs: 50, frames: 1, wallMs: 50 });
  assert.equal(context.rop3Mini.state.cursor, 1, 'the same key after Finalize moves the Grasp cursor on the next frame (DG-003: HEAD moved it pre-art)');
  dispose();
});

test('[P3-C39/A-01] Release (slots 8/9) host queue: touch down/up before render clears immediately (zero gauge); sustained hold gains and reaches success', () => {
  for (const slot of [8, 9]) {
    const { c: context, dispose } = createRop3HostContext({
      rop3: {
        session: {
          game: {},
          pauseRoP3Timers() {},
          snapshot: () => ({ mapId: 0, wait: null, error: null, queue: [], inventory: [], dialogue: null }),
          situView: () => ({ on: 0, mode: 0, count: 0 }),
        },
      },
    });
    context.rop3Mini = { slot, state: mini.createMiniGame(slot, { nowMs: 1000 }), art: {}, clockMs: 1000, loading: false };
    const touchDown = (act) => {
      const pressKey = pointTimePressKey(slot, act);
      if (pressKey !== null) context.rop3MiniStep({ type: 'key', key: pressKey });
      context.rop3MiniStep({ type: 'touch', act });
    };
    const tick = () => {
      context.rop3Mini.clockMs += 50;
      context.rop3MiniStep({ type: 'tick', nowMs: context.rop3Mini.clockMs, wallMs: 50 });
    };
    // Short tap on INTRO closes popup via checkTouchPoint preamble even when released before render
    touchDown(MINI_ACT_BASE);
    context.rop3DeliverTouchUp({ id: 1 });
    tick();
    assert.equal(context.rop3Mini.state.popup, mini.POPUP.PLAY, `slot ${slot}: intro closes on tap`);
    assert.equal(context.rop3Mini.state.gauge, 0, `slot ${slot}: no gauge on intro close`);
    // 100 rapid down/up pairs before render: Unicorn releaseRapidTap stays PLAY / gauge 0
    for (let i = 0; i < 100; i += 1) {
      touchDown(MINI_ACT_BASE);
      context.rop3DeliverTouchUp({ id: 1 });
      tick();
    }
    assert.equal(context.rop3Mini.state.popup, mini.POPUP.PLAY, `slot ${slot}: 100 pre-render taps stay PLAY`);
    assert.equal(context.rop3Mini.state.gauge, 0, `slot ${slot}: 100 pre-render taps grant 0 gauge`);
    assert.equal(context.rop3Mini.state.mouseCTime, 0, `slot ${slot}: _lMouseCTime remains 0`);
    // Sustained hold reaches SUCCESS / gauge 100
    touchDown(MINI_ACT_BASE);
    for (let i = 0; i < 100; i += 1) tick();
    assert.equal(context.rop3Mini.state.popup, mini.POPUP.SUCCESS, `slot ${slot}: sustained hold reaches SUCCESS`);
    assert.equal(context.rop3Mini.state.gauge, 100, `slot ${slot}: sustained hold reaches gauge 100`);
    context.rop3DeliverTouchUp({ id: 1 });
    assert.equal(context.rop3Mini.state.mouseCTime, 0, `slot ${slot}: release clears _lMouseCTime`);
    dispose();
  }
});
});

// --- tests/rop3-vm.test.js ---
await __suiteDescribe("rop3-vm", async () => {
  const parseSpriteRecord3 = __imp_2_parseSpriteRecord3;
  const getMaxFrame3 = __imp_3_getMaxFrame3;
/** GAME-PACK 3 (RoP3) VM tests — the 107-opcode width geometry, the corpus
 *  walks (2923 cond already covered in rop3-cond.test.js; 3774 func here),
 *  the NEW handler duties (op18 gameover + the ItemData_getEndSection
 *  cascade, op23/24/61 deferred trio, op95 unlock + auto-quicksave, the
 *  93..106 setSwitch family, 97/105, battle 46/47), the runtime machine
 *  (bounds, waits, timers, popups, select) — and the end-to-end proof that
 *  the whole corpus drives through the guarded VM without a single halt.
 *
 * Every corpus number is asserted against `.analysis/rop3/spec-port/
 * opcodes.md` (steps 1/2/11/14/22), which was itself re-measured on the
 * staged pack before this port was written.
 */


const root = new URL('..', __TESTS_URL);
const mapsFile = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const manifestFile = ['public/assets3/manifest.json', '.analysis/rop3/assets/manifest.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const contentFile = fileURLToPath(new URL('public/assets3/content.json', root));

function loadScenario() {
  if (!mapsFile) return null;
  return loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
}
function buildMaps(scenario) {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return maps;
}
function buildImageDimensions() {
  const dims = new Map();
  if (!manifestFile) { dims.set(0, { w: 275, h: 206 }); return dims; }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
function endSectionTable() {
  if (!fs.existsSync(contentFile)) return null;
  return JSON.parse(fs.readFileSync(contentFile, 'utf8')).endings.map((r) => r.section);
}
function freshSession(extraMaps = []) {
  const scenario = loadScenario();
  assert.ok(scenario, 'staged RoP3 maps.json present');
  const maps = [...buildMaps(scenario), ...extraMaps];
  return new RoP3GameSession({
    maps,
    sprites: [],
    imageDimensions: buildImageDimensions(),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: endSectionTable(),
  });
}
/** Synthetic single-scene session: cond chunks / func chunks given as hex. */
function syntheticSession({ conds, funcs, maps = null }) {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: maps ?? [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: endSectionTable(),
  });
}
const s8 = (v) => (v > 127 ? v - 256 : v);

// ---------- the 107-width geometry ----------

test('rop3 func widths: 107 entries, table integrity sum-checks (opcodes.md step 1)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP3.length, 107);
  assert.equal(assertRoP3RouteWidths(FUNCTION_WIDTHS_ROP3), true);
  assert.equal(ROP3_FUNCTION_ROUTES.length, 107);
  assert.equal(ROP3_GEOMETRY.functionOpcodeMax, 106);
  // the 17 solver corrections (step 3) are present:
  const fixed = { 8: 4, 17: 8, 29: 3, 35: 4, 42: 6, 63: 2, 65: 2, 66: 3, 67: 3, 69: 1, 75: 2, 77: 2, 78: 4, 79: 0, 93: 2, 94: 2, 102: 1 };
  for (const [op, w] of Object.entries(fixed)) assert.equal(FUNCTION_WIDTHS_ROP3[Number(op)], w, `op${op} must be the NATIVE width ${w}`);
  // the movePos runtime table @0x9fd84 (04 05 05 05 00 00 00 04 05):
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((o) => FUNCTION_WIDTHS_ROP3[o]), [4, 5, 5, 5, 1, 1, 2, 4, 5]);
  // setSelect computed widths 87=5,88=4,89=7,90=6 (two independent derivations):
  assert.deepEqual([87, 88, 89, 90].map((o) => FUNCTION_WIDTHS_ROP3[o]), [5, 4, 7, 6]);
});

test('rop3 func corpus: 3774/3774 chunks walk to EXACT EOF — zero failures, zero exemptions, zero escapes', () => {
  const scenario = loadScenario();
  let total = 0; let exact = 0; let escapes = 0;
  const failures = [];
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      total += 1;
      try {
        const ins = decodeRoP3FunctionChunk(hexToBytes(chunk.hex), { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY);
        exact += 1;
        escapes += ins.filter((i) => i.escape === true).length;
      } catch (error) {
        failures.push({ scene: scene.id, chunk: chunk.id, why: error.message.slice(0, 120) });
      }
    }
  }
  assert.equal(total, 3774, 'function chunk count');
  assert.equal(exact, 3774, `all func chunks exact-EOF under the frozen native table; failures: ${JSON.stringify(failures.slice(0, 5))}`);
  // vm-runtime step 10 claimed ONE escape site (SCR_M_95 F1@23 ff 00 0d);
  // under the FROZEN final table that 0xff is op56's operand at @22, not a
  // stream boundary — the walk never needs the escape (asserted, documented).
  assert.equal(escapes, 0, 'no 0xFF escape fires at an instruction boundary under the frozen table');
});

test('rop3 func corpus: usage histogram + dead opcodes match opcodes.md step 22', () => {
  const scenario = loadScenario();
  const hist = new Map();
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      for (const ins of decodeRoP3FunctionChunk(hexToBytes(chunk.hex), { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY)) {
        if (ins.opcode >= 0) hist.set(ins.opcode, (hist.get(ins.opcode) ?? 0) + 1);
      }
    }
  }
  assert.equal(hist.get(56) ?? 0, 8179, 'op56 PDir+textbox (most common opcode)');
  assert.equal(hist.get(13) ?? 0, 4373, 'op13 frame delay');
  assert.equal(hist.get(96) ?? 0, 2804, 'op96 event switch (PORT_PLAN\'s "TimeLine" was wrong)');
  assert.equal(hist.get(92) ?? 0, 2341, 'op92 SM_PlayEff');
  assert.equal(hist.get(39) ?? 0, 2011, 'op39 Objects_setMotion');
  for (const dead of [0, 42, 63, 65, 66, 100]) assert.equal(hist.get(dead) ?? 0, 0, `op${dead} must be corpus-dead`);
  let live = 0;
  for (let op = 0; op <= 106; op += 1) if ((hist.get(op) ?? 0) > 0) live += 1;
  assert.equal(live, 101, '101 live of 107 (dead set {0,42,63,65,66,100})');
});

test('rop3 endings census: op18 53 sites / ids {0..23,25}; op95 6 sites / ids {24,26,27,28,29}; union = 0..29', () => {
  const scenario = loadScenario();
  const op18 = []; const op95 = [];
  const walk = (scene) => {
    for (const chunk of scene.functions.chunks) {
      let p = 0;
      const bytes = hexToBytes(chunk.hex);
      while (p < bytes.length) {
        const op = bytes[p];
        if (op === 0xff) { p += 3; continue; }
        if (op === 18) op18.push({ site: `${scene.scene?.path ?? scene.id} F${chunk.id}@${p}`, id: bytes[p + 1] % 100, chunkLen: chunk.length });
        if (op === 95) op95.push({ site: `${scene.scene?.path ?? scene.id} F${chunk.id}@${p}`, id: bytes[p + 1], chunkLen: chunk.length });
        p += 1 + FUNCTION_WIDTHS_ROP3[op];
      }
    }
  };
  for (const scene of scenario.byScene.values()) walk(scene);
  assert.equal(op18.length, 53, 'op18 gameover sites (the "54" was the bad-table artifact)');
  assert.deepEqual([...new Set(op18.map((s) => s.id))].sort((a, b) => a - b), [...Array(24).keys()].concat(25));
  assert.ok(op18.every((s) => s.id < 100), 'all 53 corpus args < 100 -> the %100 quotient is provably unused');
  assert.equal(op95.length, 6, 'op95 unlock sites (was 4 under the broken table)');
  assert.deepEqual(op95.map((s) => s.site).sort(), [
    'ms/SCR_M_142 F2@139', 'ms/SCR_M_143 F2@58', 'ms/SCR_M_143 F3@139',
    'ms/SCR_M_131 F20@56', 'ms/SCR_M_169 F1@30', 'ms/SCR_M_219 F1@65',
  ].sort());
  assert.deepEqual([...new Set(op95.map((s) => s.id))].sort((a, b) => a - b), [24, 26, 27, 28, 29]);
  // THE ENDING-26 "ALIGNMENT DEFECT" IS GONE: both id-26 sites parse to exact
  // EOF as ordinary 146-byte chunks.
  for (const s of op95.filter((x) => x.id === 26)) assert.equal(s.chunkLen, 146, `frozen site ${s.site}`);
  const union = new Set([...op18.map((s) => s.id), ...op95.map((s) => s.id)]);
  assert.equal(union.size, 30, 'all 30 endings directly placed — no recovery heuristic needed');
});

// ---------- op18 / op95 gameover + unlock cascades ----------

test('op18 gameover: stopSkip, id interp+0x505, embedded setSwitchEndOn cascade, wait; resolve re-enters', () => {
  // entry chunk 0 is EMPTY; chunk 1 (dispatchable) runs `12 19` -> op18 id 25
  // (d/DI_05 section 0 -> setMissionSwitch(4,1)).
  const g = syntheticSession({ conds: ['', '00'], funcs: ['1219'] });
  g.enterMap(0);
  g.skipping = true; // op18 is a stop-point: the flag must die
  g.dispatchEvent(255, 1);
  assert.equal(g.error, null);
  assert.equal(g.skipping, false, 'op18 calls EventMgr_stopSkip first');
  assert.equal(g.wait, 'gameover');
  assert.equal(g.game.gameOverId, 25);
  assert.equal(g.hasEnding(25), 1, 'the unlock is EMBEDDED in every death');
  assert.deepEqual(Array.from(g.game.swMissionBytes).map((b) => (b >> 4) & 1), [1, 0, 0], 'section 0 -> setMissionSwitch(4,1)');
  const resolve = g.resolveGameOver();
  assert.equal(resolve.mapId, 0);
  assert.equal(g.wait, null, 'resolve re-enters the scene fresh (browser-local save seam)');
});

test('op95 end-unlock: cascade (id 26 -> mission 0xE + clearCnt) + QuickSave_OnMsgOpen(1); op25 never gates it (@0x450a0-@0x450b8 reads no flag)', () => {
  const spy = (s) => {
    const calls = [];
    s.pauseRoP3Timers = function (flag) { calls.push(flag); return RoP3GameSession.prototype.pauseRoP3Timers.call(this, flag); };
    return calls;
  };
  const g = syntheticSession({ conds: ['00'], funcs: ['5f1a'] }); // op95 id 26 (d/DI_05 section 2)
  const gCalls = spy(g);
  g.game.timer2.limitMs = 60000; g.game.timer2.paused = false;
  g.enterMap(0);
  assert.equal(g.hasEnding(26), 1);
  assert.equal(g.game.clearCount, 1, 'section 2 sets clearCnt(1) — the ONLY clearCnt setter among the 30');
  const b2 = (v) => ((g.game.swMissionBytes[v >> 3] >> (v & 7)) & 1);
  assert.equal(b2(0xe), 1, 'section 2 sets mission 0xE');
  assert.deepEqual(g.effects.filter((e) => e.type === 'quicksavePrompt').pop(),
    { type: 'quicksavePrompt', mapId: 0, endingId: 26, msg: 0x12, arg: 0x50 });
  assert.deepEqual(gCalls, [true], 'OnMsgOpen(1) pause trio @0x53124-@0x53138');
  assert.equal(g.game.timer2.paused, true);
  assert.ok(g.effects.some((e) => e.type === 'profileSave'), 'new ending persists the profile');
  // op25 (QuickSave_setNoSave(1) @0x4b1b8) then op95: the flag is raised AND ignored.
  const h = syntheticSession({ conds: ['00'], funcs: ['195f1b'] }); // op25 (w0) then op95 id 27
  const hCalls = spy(h);
  h.game.timer2.limitMs = 60000; h.game.timer2.paused = false;
  h.enterMap(0);
  assert.equal(h.game.noSave, true, 'op25 still raises _isNoSave');
  assert.deepEqual(h.effects.filter((e) => e.type === 'quicksavePrompt').pop(),
    { type: 'quicksavePrompt', mapId: 0, endingId: 27, msg: 0x12, arg: 0x50 },
    'the op25 route gets the SAME OnMsgOpen(1) request: no 0x14, no blocked flag');
  assert.deepEqual(hCalls, [true]);
  assert.equal(h.game.timer2.paused, true);
  assert.equal(h.hasEnding(27), 1);
});

test('ending cascade table: every id 0..29 sets bit + exactly its section effect (content.json d/DI_05 sec column)', () => {
  const sections = endSectionTable();
  assert.equal(sections.length, 30);
  for (let id = 0; id <= 29; id += 1) {
    const g = freshSession();
    g.mapId = 0;
    const isNew = g.unlockEnding(id);
    assert.equal(isNew, true, `fresh unlock ${id}`);
    assert.equal(g.hasEnding(id), 1);
    assert.equal(g.unlockEnding(id), false, 'already unlocked returns false (native early-return)');
    const mission = g.game.swMissionBytes;
    const bitAt = (v) => ((mission[v >> 3] >> (v & 7)) & 1);
    if (sections[id] === 0) assert.equal(bitAt(4), 1, `id ${id} sec 0 -> mission 4`);
    else if (sections[id] === 1) assert.equal(bitAt(5), 1, `id ${id} sec 1 -> mission 5`);
    else if (sections[id] === 2) {
      assert.equal(bitAt(0xe), 1, `id ${id} sec 2 -> mission 0xE`);
      assert.equal(g.game.clearCount, 1, `id ${id} sec 2 -> clearCnt 1`);
    } else {
      assert.equal(g.game.clearCount, 0, `id ${id} sec >=3 -> bank bit only`);
    }
  }
  assert.equal(sections[26], 2, 'cross-check spec-endings/table.md: id 26 is the only clearCnt setter');
  const guard = freshSession();
  guard.mapId = 0;
  assert.equal(guard.unlockEnding(30), false, 'id 30 rejected by the id <= 0x1d guard');
});

// ---------- deferred trio: op23 / op24 / op61 (+ op28) ----------

test('op23 minigame request: two-stage latch (id, backImgIdx), next-tick launch, timer pause policy by id', () => {
  // op23 '1707ff' -> (7,-1): stage 1 only latches and yields
  const g = syntheticSession({ conds: ['00'], funcs: ['1707ff'] });
  g.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true };
  g.enterMap(0);
  assert.equal(g.game.miniIdx, -1, 'not launched yet (TickEvent intercepts on the NEXT frame)');
  g.tick(); // the 'yield' clears -> tickEvent case 0x17 runs MiniGame_LoadMiniGame
  assert.equal(g.wait, 'minigame');
  assert.equal(g.pendingRequest.id, 7);
  assert.equal(g.pendingRequest.backImgIdx, -1, 'second operand is the BACKGROUND IMAGE index (not a flag); -1 = keep current');
  assert.equal(g.pendingRequest.loadWhat, 6);
  assert.equal(g.game.timer2.paused, true, 'id 7 pauses the timers');
  // ids 1 and 0xC do NOT pause
  const h = syntheticSession({ conds: ['00'], funcs: ['170100'] });
  h.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true };
  h.enterMap(0);
  h.tick();
  assert.equal(h.game.timer2.paused, false, 'minigame id 1 runs without pausing the clock');
});

test('op23 -> resolveMinigame: registry-frozen SUC/FAIL bits, 0xff = no bit, origin re-entry', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['1700ff'] }); // id 0
  g.enterMap(0);
  g.tick();
  assert.equal(g.pendingRequest.id, 0);
  g.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(getSwitchEventRop3(g.game, 51), 1, 'SUC[0] = 51');
  assert.equal(g.mapId, 0, 'origin scene re-entered, tail discarded');
  const h = syntheticSession({ conds: ['00'], funcs: ['1701ff'] }); // id 1 — SUC/FAIL both 0xff
  h.enterMap(0);
  h.tick();
  h.resolveMinigame({ id: 1, outcome: 'failure' });
  assert.equal(h.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null, '0xff exitSwitch latches NO bit');
});

test('op24 deferred event: latches, next frame re-dispatches checkAndDoEvent(0xFF, id)', () => {
  // func0: op24 id 2. cond 2: funcref 1 -> func1: op22(minimapOn)=1 marker op.
  const g = syntheticSession({ conds: ['00', '', '01'], funcs: ['1802', '1601'] });
  // conds[0]='00' funcref0; conds[1]='' filler; conds[2]='01' funcref 1
  g.enterMap(0);
  assert.equal(g.game.isMiniMapOn, 0);
  g.tick(); // yield -> stage: dispatch(255, 2) -> queues func1
  assert.equal(g.game.isMiniMapOn, 1, 'op24 tail-dispatched chunk 2 (trigger 0xFF)');
  assert.equal(g.game.eventKind, 255, 'the trigger byte landed at _eventManager+0 (cond 11 source)');
});

test('op24 deferred dispatch clears skip (initNewTemp @0x49c50-64): the chained event plays at normal speed', () => {
  // func0: op24 id 2. cond 2: funcref 1 -> func1: op13 x5 then op62.
  const g = syntheticSession({ conds: ['00', '', '01'], funcs: ['1802', '0d053e'] });
  g.enterMap(0);
  g.skipping = true; // armed any time before the deferred tick
  g.tick(); // yield -> stage: initNewTemp + dispatch(255, 2)
  assert.equal(g.skipping, false, 'initNewTemp clears the skip latch on the op24 tick');
  assert.equal(g.game.titleBannerStep, -1, '[em+0x41c] := -1');
  assert.equal(g.wait, 'delay', 'op13 parks instead of fast-forwarding through');
  assert.equal(g.delayTicks, 5, 'the full 5-frame hold runs; op62 untouched');
});

test('op61 deferred map + op28 scene flag: loadWhat 4 then 5; the one-tick yield', () => {
  const mk = (id) => ({
    id,
    imageId: 0,
    doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: id === 0 ? '00' : '' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 3, hex: id === 0 ? '1c3d01' : '' }] }, // op28 then op61 map 1
    strings: { count: 0, entries: [] },
  });
  const g = new RoP3GameSession({ maps: [mk(0), mk(1)], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0, endSections: endSectionTable() });
  g.enterMap(0);
  assert.equal(g.mapId, 0, 'op61 does NOT load instantly — the event ends first');
  assert.equal(g.game.leaveToScene, 1, 'op28 set interp[0x502]');
  for (let i = 0; i < 6 && g.mapId === 0; i += 1) g.tick(); // op28 yield, op61 yield, drain, postDrain
  assert.equal(g.mapId, 1);
  const load = g.effects.filter((e) => e.type === 'mapLoad' || e.type === 'sceneResources');
  assert.deepEqual(load.map((e) => e.loadWhat ?? (e.type === 'sceneResources' ? 5 : null)).filter((x) => x), [4, 5]);
});

// ---------- select 87..90 ----------

test('select ops 87..90: rows 3/2/3/2 and operand consumption 5/4/7/6 (two independent derivations)', () => {
  const widths = { 87: 5, 88: 4, 89: 7, 90: 6 };
  for (const [op, w] of Object.entries(widths)) {
    const ins = decodeRoP3FunctionChunk(Uint8Array.from([Number(op), ...Array(w).fill(0)]), {}, ROP3_GEOMETRY);
    assert.equal(ins.length, 1);
    assert.equal(ins[0].operands.length, w);
  }
  const g = syntheticSession({ conds: ['00'], funcs: ['570a01020305'] }); // op87 secs10 labels1..3 switchBase 5
  g.enterMap(0);
  assert.equal(g.wait, 'select');
  assert.equal(g.skipping, false, 'ops 87..90 are stopSkip points');
  assert.equal(g.select.options.length, 3);
  assert.equal(g.select.timerTotalSec, 10);
  assert.equal(g.select.switchBase, 5);
  const h = syntheticSession({ conds: ['00'], funcs: ['5a000a0b010209'] }); // op90 secs0 style a text b labels 1,2 switch 9
  h.enterMap(0);
  assert.equal(h.select.options.length, 2);
  assert.equal(h.select.timerTotalSec, -1, 'operand[0]=0 => 0xFFFF => NO countdown');
});

test('select countdown: 10 s armed -> times out with < 1 s left (drawSTimer floor seconds) by committing the cursor row (switch (base*4+choice)&0xff := 1) and resumes', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['570a01020305'] });
  g.enterMap(0);
  // [rop3-parity-select] setSelect opens on "none" (cursor = row count, @0x43298);
  // a tap lands a row through the single move verb (delta = row - cursor).
  assert.equal(g.select.selected, 3, 'opens with no row highlighted');
  g.moveSelectCursor(1 - g.select.selected); // highlight row 1
  // [rop3-parity-select] setSelect arms the STimer PAUSED (@0x43338);
  // drawSelect @0x49474 resumes it on the first frame with a row under the
  // cursor; drawSTimer @0x48d64 shows FLOOR seconds and expires below 1 s.
  assert.equal(g.advanceGameTime(500), null, 'the resume frame accrues nothing');
  assert.equal(g.select.timerElapsedMs, 0);
  assert.equal(g.advanceGameTime(9000), null);
  assert.equal(g.select.displaySeconds, 1, '1000 ms left -> 1');
  assert.equal(g.advanceGameTime(1), 'timeout', '999 ms left -> 0 -> setSelectOkKey');
  const v = ((g.game.swSelectBytes[(5 * 4 + 1) >> 2] >> ((3 - ((5 * 4 + 1) & 3)) * 2)) & 3);
  assert.equal(v, 1, 'timeout == the OK key: (switchBase*4 + highlighted) := 1');
  for (let i = 0; i < 40 && g.wait === 'select'; i += 1) g.advanceGameTime(1); // close fade drains (one step per OTHER frame)
  assert.equal(g.wait, null, 'the select wait released');
});

test('select Up/Down WRAP like MenuFrame_shiftRow @0x7784c (Unicorn key_boundaries); none -> row 0; answered rejects', async () => {
  const { createRoP3SelectAdapter } = await import("../../../src/packs/rop3/presentation/ui/select.js");
  // EventMgr_KeyPressed(-1 UP / -2 DOWN) on the real guest (codex native-probes key_boundaries)
  const NATIVE = [[3, 0, 'up', 2], [3, 0, 'down', 1], [3, 1, 'up', 0], [3, 1, 'down', 2], [3, 2, 'up', 1], [3, 2, 'down', 0], [3, 3, 'up', 0], [3, 3, 'down', 0],
    [2, 0, 'up', 1], [2, 0, 'down', 1], [2, 1, 'up', 0], [2, 1, 'down', 0], [2, 2, 'up', 0], [2, 2, 'down', 0]];
  for (const [rows, from, key, to] of NATIVE) {
    const g = syntheticSession({ conds: ['00'], funcs: [rows === 3 ? '570001020305' : '5a000a0b010209'] }); // op87 untimed / op90 untimed
    g.enterMap(0);
    if (from !== rows) g.moveSelectCursor(from - g.select.selected);
    const a = createRoP3SelectAdapter({
      publish: () => {},
      session: {
        selectState: () => (g.wait === 'select' ? { options: g.select.options, selected: g.select.selected, closePhase: g.select.closePhase, id: g.select.id, opcode: g.select.opcode } : null),
        selectShift: (d) => g.moveSelectCursor(d), selectConfirm: (r, id) => g.beginSelectConfirm(r, id), selectBack: () => true,
      },
    });
    a.mount();
    a.handleKey(key);
    assert.equal(g.select.selected, to, `op${g.select.opcode} cursor ${from} ${key} -> ${to}`);
  }
  const g = syntheticSession({ conds: ['00'], funcs: ['570001020305'] });
  g.enterMap(0);
  assert.deepEqual(g.moveSelectCursor(-3), { moved: true, selected: 0 }); // the adapter's none -> 0 (@0x4984c)
  assert.deepEqual(g.moveSelectCursor(-1), { moved: true, selected: 2 }); // up wrap @0x778a4
  assert.deepEqual(g.moveSelectCursor(1), { moved: true, selected: 0 }); // down wrap @0x77900
  assert.deepEqual(g.moveSelectCursor(0), { moved: false, selected: 0 });
  assert.throws(() => g.moveSelectCursor(0.5), RangeError);
  assert.throws(() => g.moveSelectCursor(Number.NaN), RangeError);
  assert.deepEqual(g.effects.filter((e) => e.type === 'selectCursor').map((e) => e.selected), [0, 2, 0]);
  g.beginSelectConfirm(0, g.select.id);
  assert.deepEqual(g.moveSelectCursor(-1), { moved: false, answered: true, selected: 0 }); // +0x1c guard @0x496d0
});

test('guest words behind the select wrap', (t) => {
  const p = fileURLToPath(new URL('.analysis/rop3/native/guest3.arm32', root));
  if (!fs.existsSync(p)) return t.skip('guest ELF not present');
  const BIN = fs.readFileSync(p);
  for (const [a, w, why] of [
    [0x496d0, 0xe598701c, 'ldr r7,[popup,#0x1c] answered guard'], [0x49714, 0x0a00004b, 'cursor==rows -> none arm'],
    [0x4984c, 0xe1c870b0, 'none arm strh 0'], [0x49724, 0xea00b891, 'b MenuFrame_keyUpDown'],
    [0x77994, 0xe3e01002, 'UP -> -3'], [0x7798c, 0xe3e01003, 'DOWN -> -4'],
    [0x778a8, 0xe2405001, 'up wrap sub'], [0x778b0, 0xe0252593, 'up wrap mla'],
    [0x77904, 0xe2605001, 'down wrap rsb'], [0x77908, 0xe0251593, 'down wrap mla'],
    [0x43264, 0xe3a02001, 'setSelect cols=1'], [0x7740c, 0xe5c42005, 'setSelMenu strb cols,[#5]'], [0x77414, 0xe1c060b2, 'setSelMenu strh rows,[#2]'],
  ]) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

test('select commit + op104 route through setSelectSwitch: (158, 1) completes mission 13 (@0x4ee7c-98)', () => {
  // scene-76 shape: op89 [10,1,104,105,106,107,39], row 2 -> (39*4+2)&0xff = 158.
  const g = syntheticSession({ conds: ['00'], funcs: ['590a0168696a6b27'] });
  g.enterMap(0);
  g.moveSelectCursor(2 - g.select.selected);
  g.beginSelectConfirm(2, g.select.id);
  assert.equal(getSwitchSelectRop3(g.game, 158), 1, 'the answer bank still latches');
  assert.equal(getSwitchMissionRop3(g.game, 13), 1, 'mission 13 awarded on commit');
  assert.deepEqual(g.game.missionPushLog, [13], 'through GameData_setMissionSwitch');
  assert.ok(g.effects.some((e) => e.type === 'missionSwitch' && e.id === 0xd && e.value === 1));
  // another row of the same question awards nothing:
  const h = syntheticSession({ conds: ['00'], funcs: ['590a0168696a6b27'] });
  h.enterMap(0);
  h.moveSelectCursor(0 - h.select.selected);
  h.beginSelectConfirm(0, h.select.id);
  assert.equal(getSwitchSelectRop3(h.game, 156), 1);
  assert.equal(getSwitchMissionRop3(h.game, 13), 0);
  // op104 takes the same tail (scene-145 writes value 0: inert):
  const k = syntheticSession({ conds: ['00'], funcs: ['68270201'] }); // op104 [39,2,1]
  k.enterMap(0);
  assert.equal(getSwitchMissionRop3(k.game, 13), 1, 'mission 13 awarded via op104');
  const n = syntheticSession({ conds: ['00'], funcs: ['68270200'] }); // op104 [39,2,0]
  n.enterMap(0);
  assert.equal(getSwitchMissionRop3(n.game, 13), 0, 'value 0 takes the plain return');
});

// ---------- timers ----------

test('chapter timer op31: SECONDS unit (60 s -> 60000 ms, NOT 3.6M), armed PAUSED, room-idle tick resumes', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['1f3c0001'] });
  g.enterMap(0);
  const t = g.game.timer2;
  assert.equal(t.limitMs, 60000);
  assert.equal(t.paused, true, 'TimerOn arms PAUSED (the frame-Process rule resumes it)');
  assert.equal(t.style, 1);
  g.tick(); // room-idle resume: TimerPause(0) @0x50114 restamps the anchor
  assert.equal(t.paused, false);
  assert.equal(t.elapsedMs, 0, 'the resume frame owns no interval from before its anchor');
  g.advanceGameClock(5000);
  assert.equal(t.elapsedMs, 5000);
  // op32 TimePlus: [30 s, sign 0] SUBTRACTs, [30 s, sign 1] adds (s16 secs)
  const g2 = syntheticSession({ conds: ['00'], funcs: ['1f3c0000 201e0000 201e0001'.replace(/ /g, '')] });
  g2.enterMap(0);
  assert.equal(g2.game.timer2.limitMs, 60000 - 30000 + 30000);
});

test('tick alarm op34 fires ONCE with trigger 0xFF at the threshold; expiry sets event bit 44 + chunk 3 + TimerOff', () => {
  // func0: arm 60 s timer, alarm at 45 s -> chunk 3. cond3: funcref 1;
  // func1: op22 marker (isMiniMapOn = 1).
  const g = syntheticSession({ conds: ['00', '', '', '01'], funcs: ['1f3c0000 222d0003'.replace(/ /g, ''), '1601'] });
  g.enterMap(0);
  assert.equal(g.game.tickTimeS, 45);
  for (let i = 0; i < 16; i += 1) g.tick(); // 16 idle frames = 800 ms: remaining 59200 > 45000
  assert.equal(g.game.tickTimeS, 45, 'alarm not yet');
  for (let i = 0; i < 400 && !g.effects.some((e) => e.type === 'timerAlarm'); i += 1) g.tick();
  const alarms = g.effects.filter((e) => e.type === 'timerAlarm');
  assert.equal(alarms.length, 1, 'the alarm fired EXACTLY once');
  assert.equal(g.game.tickTimeS, -1);
  assert.equal(g.game.tickEvtNum, -1);
  for (let i = 0; i < 10 && !(g.wait === null && g.funcQueue.length === 0); i += 1) g.tick(); // drain the fired chunk
  assert.equal(g.game.isMiniMapOn, 1, 'chunk 3 dispatched (trigger 0xFF path)');
  // now past the limit with the alarm disarmed -> expiry:
  for (let i = 0; i < 1500 && g.game.timer2.limitMs > 0; i += 1) g.tick();
  assert.equal(getSwitchEventRop3(g.game, 0x2c), 1, 'event BIT 44 (0x2c), NOT RoP1\'s 110');
  assert.equal(g.game.timer2.limitMs, 0, 'TimerOff');
});

test('R-timer op33: arms frame+0x58 selector; op61... timer conditions and expiry follow the SELECTED clock', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['212d00'] }); // op33 45 s
  g.enterMap(0);
  assert.equal(g.game.rTimer.limitMs, 45000);
  assert.equal(g.game.rTimerOn, true, 'RTimerOn sets the selector byte');
  const h = syntheticSession({ conds: ['00'], funcs: ['210000'] }); // 0 -> RTimerOff
  h.game.rTimer = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true };
  h.game.rTimerOn = true;
  h.enterMap(0);
  assert.equal(h.game.rTimerOn, false);
});

test('fireTimerExpiry seam refuses to fake expiry (honest-clock rule, RoP2 precedent)', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['1f3c0000'] });
  g.enterMap(0);
  g.game.timer2.paused = false;
  assert.throws(() => g.fireTimerExpiry(), /has not reached zero/);
});

// ---------- waits / skip ----------

test('wait machine: ROP3_WAIT_KINDS matches the tickMovie @0x49D7C groups for representative ops', () => {
  assert.ok(ROP3_WAIT_KINDS.mapEffect.has(1) && ROP3_WAIT_KINDS.mapEffect.has(86));
  assert.ok(ROP3_WAIT_KINDS.cameraMove.has(2));
  assert.ok(ROP3_WAIT_KINDS.cursorMove.has(9));
  assert.ok(ROP3_WAIT_KINDS.dialogueCounted.has(44) && ROP3_WAIT_KINDS.dialoguePlain.has(56));
  assert.ok(ROP3_WAIT_KINDS.acquisitionPopup.has(37) && ROP3_WAIT_KINDS.acquisitionPopup.has(102));
  assert.ok(ROP3_WAIT_KINDS.gameover.has(18));
  assert.ok(ROP3_WAIT_KINDS.frameDelay.has(13));
  assert.ok(ROP3_WAIT_KINDS.select.has(88));
  assert.ok(ROP3_WAIT_KINDS.titleBanner.has(62));
  assert.ok(ROP3_WAIT_KINDS.none.has(11) && ROP3_WAIT_KINDS.none.has(101));
});

test('op13 frame delay: N ticks exactly; skip zeroes the delay; non-stop-point op69 keeps the flag', () => {
  const g = syntheticSession({ conds: ['', '00'], funcs: ['0d054501'] }); // op13[5]; op69[ff] mapReverse (CONT)
  g.enterMap(0);
  g.dispatchEvent(255, 1);
  assert.equal(g.wait, 'delay');
  assert.equal(g.delayTicks, 5);
  for (let i = 0; i < 5; i += 1) g.tick();
  assert.equal(g.wait, null, 'released at <=0 — the _eventManager[4] s32 rule');
  assert.equal(g.game.mapInverted, true, 'op69 ran AFTER the delay');
  const h = syntheticSession({ conds: ['', '00'], funcs: ['0d054501'] });
  h.enterMap(0);
  h.skipping = true;
  h.dispatchEvent(255, 1);
  assert.notEqual(h.wait, 'delay', 'skip-gated: op13 continues while fast-forwarding');
  // stop-points vs non-stop-points:
  // [p3-G1] skip-stop-list-too-broad: the native EventMgr_onFunctions stopSkip
  //   census is `bl #0x4187c` at exactly 0x4aee0 (87..90), 0x4b100 (30), 0x4b114
  //   (29/35), 0x4b310 (18), 0x4b46c (74 when b0==1), 0x4b480 (79 unconditional)
  //   + the op72 inline byte clear @0x4af34 (+ op16 inside setEffectImage @0x4ab80).
  //   The screen-effect setters merely READ em+0x17 to finalize and KEEP skipping.
  //   MOVE-BACK-MEANS: 63/64/70/73/84/85... are NOT stop-points (native @0x4ae34
  //   arm has no stopSkip). The old pin listed them; the binary refutes it.
  for (const op of [18, 29, 30, 35, 72, 79, 87, 88, 89, 90]) assert.ok(ROP3_SKIP_STOP_OPS.includes(op), `op${op} stop-point`);
  for (const op of [63, 64, 69, 70, 71, 73, 80, 84, 85, 86]) assert.ok(!ROP3_SKIP_STOP_OPS.includes(op), `op${op} is NOT a stop-point`);
});

test('acquisition popups: item 0 / char 1 / keyword 2 / profile 3 stop points + silent twins never pop', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['2536'] }); // op37 item 0x36 (54)
  g.enterMap(0);
  assert.equal(g.wait, 'popup');
  assert.equal(g.popup.type, 0);
  assert.deepEqual(g.game.itemSlots, [54]);
  g.dismissPopup();
  assert.equal(g.popup, null, 'the OK clears the notice descriptor');
  assert.equal(g.wait, null, 'isNtPopup is false at the key; the pump is deferred to the next frame');
  g.tick();
  assert.equal(g.wait, null);
  // op93 char row 0 := 1 pops type 1; the op94 silent twin writes WITHOUT popping
  const h = syntheticSession({ conds: ['00'], funcs: ['5d00015e0102'] });
  h.enterMap(0);
  assert.equal(h.wait, 'popup');
  let pops = h.effects.filter((e) => e.type === 'popup');
  assert.equal(pops.length, 1, 'op93 popped once, op94 has not run yet (blocked)');
  assert.equal(pops[0].popupType, 1);
  h.dismissPopup();
  h.tick(); // the EventMgr frame after the notice OK resumes the script
  for (let i = 0; i < 5 && h.wait !== null; i += 1) h.tick();
  assert.equal(getSwitchCharRop3(h.game, 0), 1);
  assert.equal(getSwitchCharRop3(h.game, 1), 2, 'op94 applied the same state write silently');
  pops = h.effects.filter((e) => e.type === 'popup');
  assert.equal(pops.length, 1, 'the silent twin NEVER pops');
  // op99 keyword -> 2 pops type 2
  const k = syntheticSession({ conds: ['00'], funcs: ['630202'] });
  k.enterMap(0);
  assert.ok(k.effects.some((e) => e.type === 'popup' && e.popupType === 2));
});

test('op96 event switch tail: id 202 + value EXACTLY 1 completes mission 12 (setSwitchEvent @0x4ef48-68)', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['60ca0001'] }); // op96 [202,0,1]
  g.enterMap(0);
  assert.equal(getSwitchEventRop3(g.game, 202), 1, 'the event bit still latches');
  assert.equal(getSwitchMissionRop3(g.game, 12), 1, 'mission 12 awarded');
  assert.deepEqual(g.game.missionPushLog, [12], 'through GameData_setMissionSwitch (push log)');
  assert.ok(g.effects.some((e) => e.type === 'missionSwitch' && e.id === 0xc && e.value === 1), 'missionSwitch effect journalled');
  // value 0 clears the bit and awards nothing (native r6 = (value == 1)):
  const h = syntheticSession({ conds: ['00'], funcs: ['60ca0000'] });
  h.enterMap(0);
  assert.equal(getSwitchEventRop3(h.game, 202), 0);
  assert.equal(getSwitchMissionRop3(h.game, 12), 0);
  assert.equal(h.game.missionPushLog, undefined);
  // any other id awards nothing:
  const k = syntheticSession({ conds: ['00'], funcs: ['602c0001'] }); // op96 [44,0,1]
  k.enterMap(0);
  assert.equal(getSwitchMissionRop3(k.game, 12), 0);
});

test('battle pair op47/op46 (NEW): start creates the Gbm slot + active-UI byte -1, end releases; both non-blocking', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['2f2e'] }); // op47 then op46
  g.enterMap(0);
  assert.equal(g.wait, null, 'non-blocking (r5=1 CONT)');
  const kinds = g.effects.filter((e) => e.type === 'battleStart' || e.type === 'battleEnd').map((e) => e.type);
  assert.deepEqual(kinds, ['battleStart', 'battleEnd']);
  assert.equal(g.game.battle, null, 'end released it');
});

test('face anchor +0xd8 stays CX-relative (native d8 = CX + port d8)', () => {
  // [P3-C21 refuted] The VM deliberately stores +0xd8 RELATIVE to CX: the native
  // writers add ldrsh _lcdG+0x48 (setTextBox_BattleTwo @0x4a350 = CX;
  // setCenterFace @0x415f0 = CX + DX; setTextBoxWithFace @0x43cdc = CX;
  // setSelect @0x432fc = CX) and the only consumer, boot.paintFaces @0x1903,
  // adds lcdW >> 1. These VM values are the native d8 minus CX.
  const CASES = [
    ['2c0001020000000000', 0, 'op44 setTextBox_BattleTwo @0x4a340/@0x4a350 stores CX'],
    ['2d000100000000', -0x2d, 'op45 setCenterFace @0x4a1c4: DX[1]'],
    ['2d000500000000', -0x41, 'op45 setCenterFace @0x4a1c4: DX[5]'],
    ['31000000', 0, 'op49 setTextBoxWithFace @0x43cd8/@0x43cdc stores CX'],
    ['32030000', -0x3a, 'op50 setCenterFace @0x43be8: DX[3]'],
    ['2f570001020305', 0, 'op47+op87 setSelect @0x43144 -> setCenterFace default arm @0x41654'],
  ];
  for (const [chunk, d8, why] of CASES) {
    const g = syntheticSession({ conds: ['00'], funcs: [chunk] });
    g.enterMap(0);
    assert.equal(g.faces3.d8, d8, `${chunk}: ${why}`);
  }
});

test('event triggers: hotspot dispatches 2 (not RoP1 1); edges/deferrals/timer use 0xFF; cond 11 sees the stored byte', () => {
  const g = syntheticSession({ conds: ['00'], funcs: [''] });
  g.enterMap(0);
  g.inspect(0);
  assert.equal(g.game.eventKind, ROP3_TRIGGER_OKKEY, 'OnEventMsgOkKey mov r0,#2');
  assert.equal(g.game.triggerType, 2);
  g.dispatchEvent(ROP3_TRIGGER_GENERIC, 0);
  assert.equal(g.game.eventKind, 255);
  assert.equal(g.dispatchEvent(ROP3_TRIGGER_GENERIC, -3), false);
});

// ---------- end-to-end: the whole corpus drives through the guarded VM ----------

test('rop3 WHOLE CORPUS end-to-end: all 221 scenes enter and run through the 107-route guarded VM with ZERO halts; 213 settle idle, the 2 staff-roll loopers ({111,112}) keep pumping', { timeout: 300000 }, () => {
  const scenario = loadScenario();
  const maps = buildMaps(scenario);
  const endSections = endSectionTable();
  const dims = buildImageDimensions();
  const settled = []; const looping = []; const errors = {};
  for (const scene of scenario.byScene.values()) {
    const g = new RoP3GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP3_PACK, clearCount: 0, endSections });
    let done = false;
    try {
      g.enterMap(scene.id);
      let guard = 0;
      for (;;) {
        if (guard++ > 6000) break;
        assert.equal(g.error, null, `scene ${scene.id} halted: ${g.error?.message}`);
        // Counted boxes (op48/54/55, [em+0x80] dwell) ignore OK while the
        // dwell runs (keyPressedInTextBox @0x48c28) and close themselves on
        // the frame clock; op53's close-up hold takes the OK arm @0x497dc.
        if (g.wait === 'dialogue' && !((g.dialogue?.dwell ?? 0) > 0)) { g.advanceDialogue(); continue; }
        if (g.wait === 'closeUp') { g.releaseCloseUp(); g.tick(); continue; }
        if (g.wait === 'popup') { if (g.popup !== null) g.dismissPopup(); else g.tick(); continue; }
        if (g.wait === 'select') { g.respondSelect(0); continue; }
        if (g.wait === 'gameover') { g.resolveGameOver(); continue; }
        if (g.wait === 'minigame') { g.resolveMinigame({ id: g.pendingRequest.id, outcome: 'success' }); continue; }
        if (g.wait === null && g.funcQueue.length === 0) { done = true; break; }
        g.tick();
      }
    } catch (error) {
      errors[scene.id] = error.message;
    }
    (done ? settled : looping).push(scene.id);
  }
  assert.deepEqual(errors, {}, 'no scene halts, no guard ever throws, no unknown opcode across the whole corpus');
  // The former census (213 settle, {111,112} "staff-roll loopers") was the
  // gameover reload death-loop: resolveGameOver re-entered the map and
  // re-fired op18 (38 re-fires, zero credits). With the native resume
  // (freeGameOver @0x43548 teardown, continue the chunk after op18 @0x4b30c)
  // every record settles. Move back means: a scene that loops here again is
  // a re-fire, not a cinematic.
  assert.equal(settled.length, 221, 'all 221 scenes reach true room idle');
  assert.deepEqual([...new Set(looping)].sort((a, b) => a - b), [],
    'no never-settling script remains once gameover resumes the tail instead of reloading');
});

test('route table honesty: widths agree with the geometry for all 107 entries', () => {
  assert.equal(assertRoP3RouteWidths(), true);
  // and the escape decode is consumed inertly at the boundary (native default handler is inert under the CONT policy)
  const ins = decodeRoP3FunctionChunk(Uint8Array.from([0xff, 0x00, 0x0d, 0x5c, 0x00]), {}, ROP3_GEOMETRY);
  assert.equal(ins[0].escape, true);
  assert.equal(ins[0].opcode, -1);
  assert.equal(ins[1].opcode, 92);
});

test('selectUseChar writes the cond-7 actor field (useDataChar @0xbcad3): the predicate flips', () => {
  // cond chunk 0: useCharEq(1) then funcref 0 (code 7 -> predicate byte
  // 0xF7 = 254-7, width 1); func 0: op22 marker (isMiniMapOn = 1).
  const g = syntheticSession({ conds: ['f70100'], funcs: ['1601'] });
  g.enterMap(0);
  // entry auto-dispatch ran with the hero-mirrored actor 0: gate shut.
  assert.equal(g.game.useDataChar, 0, 'initUseData/initUseChar mirror the hero (0), not -1');
  assert.deepEqual(g.game.useData, [-1, -1]);
  assert.equal(g.game.isMiniMapOn, 0, 'cond-7(actor 1) is FALSE for the hero actor');
  // a different actor leaves the predicate clear: the dispatch queues nothing.
  g.selectUseChar(5);
  assert.equal(g.game.useDataChar, 5);
  assert.deepEqual(g.game.useData, [-1, -1], 'the actor write must NOT land in the item tuple');
  assert.equal(g.dispatchEvent(255, 0), false, 'cond-7(actor 1) is FALSE for actor 5');
  assert.equal(g.game.isMiniMapOn, 0);
  // the matching actor flips the predicate through the legal facade.
  g.selectUseChar(1);
  assert.equal(g.game.useDataChar, 1);
  assert.equal(g.dispatchEvent(255, 0), true, 'cond-7(actor 1) is TRUE for actor 1');
  assert.equal(g.game.isMiniMapOn, 1, 'the gated func ran: cond-7 read useDataChar, not the orphan field');
  // facade contract parity with the base setter: s8 range enforced.
  assert.throws(() => g.selectUseChar(200), /-128..127/);
});

test('rop3 vm [P3-C33]: scene 165 op25 sets noSave, enterMap keeps it, resetRoP3Run clears it', () => {
  const drainWaits = (s, max = 800) => {
    let n = 0;
    while (s.busy && n < max && !s.error) {
      n += 1;
      if (s.wait === 'gameover' || s.wait === 'credits' || s.wait === 'minigame') break;
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(50); }
      else s.tick(50);
    }
    return n;
  };
  const s = freshSession();
  s.loadMap(165);
  drainWaits(s);
  assert.equal(s.game.noSave, true, 'scene 165 entry event sets noSave');
  s.enterMap(0);
  assert.equal(s.game.noSave, true, 'enterMap (lw4 twin) keeps noSave');
  s.resetRoP3Run();
  assert.equal(s.game.noSave, false, 'resetRoP3Run clears noSave');
});

// ---------- P3-C45: fast-forward keeps every hard yield and the op23/op24 latch ----------

function drainToRoomIdleC45(g) {
  for (let i = 0; i < 400 && !(g.wait === null && g.funcQueue.length === 0); i += 1) {
    if (g.wait === 'dialogue') g.advanceDialogue();
    else if (g.wait === 'popup') { if (g.popup !== null) g.dismissPopup(); else g.tick(50); }
    else if (g.wait === 'select') g.beginSelectConfirm(0, g.select.id);
    else g.tick();
  }
  assert.equal(g.wait, null);
}

test('P3-C45 skip: scene 5 F14 launches minigame 8 on the third skip frame (doInterpreteScript @0x4b500-@0x4b508, tickEvent @0x4bef8/@0x4bf50)', () => {
  const g = freshSession();
  g.enterMap(5);
  drainToRoomIdleC45(g);
  setSwitchEventRop3(g.game, 46, 1);
  setSwitchEventRop3(g.game, 48, 0);
  setSwitchEventRop3(g.game, 49, 0);
  g.game.cursorType = 1;
  g.game.useData = [13, 0];
  g.dispatchEvent(ROP3_TRIGGER_OKKEY, 5); // C5 queues F14 only
  assert.deepEqual(g.funcQueue.map((e) => e.id), [14]);
  assert.equal(g.wait, 'dialogue', 'op56 @6 parks');
  g.setSkipEvent(true);
  g.tick(); // frame A: movieSkip(56) @0x49b78, op50/56 continue, op97 @27 returns 0 (@0x4aea4)
  assert.deepEqual([g.wait, g.skipping, g.game.latchedOpcode, g.funcQueue[0].pc], ['yield', true, 97, 8]);
  assert.equal(g._rop3Stage, null);
  g.tick(); // frame B: op92 (r5=1 @0x4b3e0), op84 (skip epilogue @0x4ae44), op23 @33 returns 0 (@0x4b1f8)
  assert.deepEqual([g.wait, g.skipping, g.game.latchedOpcode], ['yield', true, 23]);
  assert.deepEqual(g._rop3Stage, { kind: 'minigame', id: 8, backImgIdx: -1 });
  assert.equal(g.pendingRequest, null, 'the request waits for the next tickEvent');
  g.tick(); // frame C: [em+8] == 0x17 -> MiniGame_LoadMiniGame @0x4bf50 + initTemp @0x4bf54
  assert.equal(g.wait, 'minigame');
  assert.deepEqual(g.pendingRequest, { type: 'minigame', id: 8, slot: 8, backImgIdx: -1, originMap: 5, loadWhat: 6 });
  assert.deepEqual([g.game.miniIdx, g.skipping, g.game.titleBannerStep, g._rop3Stage, g.funcQueue.length], [8, false, -1, null, 0],
    'initTemp clears the skip byte (@0x49cbc) and the title byte (@0x49cb8); the tail is torn down');
});

test('P3-C45 skip: an op24 tail dispatches its chained event on the next frame (tickEvent @0x4bf00/@0x4bf28, initNewTemp @0x49c50-@0x49c64)', () => {
  const g = syntheticSession({ conds: ['00', '', '01'], funcs: ['0d021802', '1601'] }); // F0: op13[2] op24[2]; C2 -> F1: op22[1]
  g.enterMap(0);
  assert.equal(g.wait, 'delay');
  g.setSkipEvent(true);
  g.tick(); // movieSkip case 13 (@0x49bc0) zeroes the delay; op24 returns 0 (@0x4b1dc): the frame ends on the latch
  assert.deepEqual([g.wait, g.skipping, g.game.latchedOpcode, g.game.isMiniMapOn], ['yield', true, 24, 0]);
  assert.deepEqual(g._rop3Stage, { kind: 'event', id: 2 });
  g.tick(); // initNewTemp clears skip; checkAndDoEvent(-1, 2) runs F1 at normal speed
  assert.deepEqual([g.skipping, g.game.isMiniMapOn, g.wait, g._rop3Stage], [false, 1, 'yield', null]);
});

test('P3-C45 skip: a 63..86 setter keeps interpreting (@0x4ae40 -> skip epilogue @0x4ae44); the next hard yield ends the frame', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['0d02' + '4001' + '1601' + '0d05'] }); // op13[2] op64[1] op22[1] op13[5]
  g.enterMap(0);
  g.setSkipEvent(true);
  g.tick();
  assert.equal(g.effects.filter((e) => e.type === 'blur').length, 1, 'op64 ran');
  assert.deepEqual([g.wait, g.game.isMiniMapOn, g.funcQueue[0] ? g.funcQueue[0].pc : -1, g.skipping], ['yield', 1, 3, true],
    'op64 did not end the frame; op22 (r5 = 0) did');
  g.tick();
  assert.deepEqual([g.wait, g.funcQueue.length, g.skipping], [null, 0, false], 'op13 skipped; the event end clears skip');
});

test('P3-C45: a stage fires only on its own latch ([em+8] @0x4bef4) and dies with the event (initTemp @0x49cac)', () => {
  const g = syntheticSession({ conds: ['', '', '01', '00'], funcs: ['0e', '1601'] }); // C3 -> F0: op14; C2 -> F1: op22
  g.enterMap(0);
  g._rop3Stage = { kind: 'event', id: 2 }; // stale: no op24 executed
  g.dispatchEvent(255, 3);
  assert.deepEqual([g.wait, g.game.latchedOpcode], ['yield', 14]);
  g.tick();
  assert.equal(g.game.isMiniMapOn, 0, 'the stale stage never dispatched');
  assert.equal(g._rop3Stage, null);
  g._rop3Stage = { kind: 'minigame', id: 1, backImgIdx: -1 };
  g.endEventToIdle();
  assert.equal(g._rop3Stage, null);
  const sc = loadScenario();
  assert.deepEqual([9, 11, 105].map((id) => sc.byScene.get(id)?.roomId), [3, 3, 107], 'SCR header byte 3 roomId for scenes 9/11/105');
});

// ---------- P3-C05: the opening's effect sprites, frame by frame (VM ticks) ----------

function evtSprHooks() {
  const spr = JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets3/sprites.json', root)), 'utf8'));
  const recs = new Map();
  const rec = (name) => {
    if (!recs.has(name)) {
      const e = spr.sprites.find((x) => x.name === name);
      recs.set(name, e ? parseSpriteRecord3(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), name) : null);
    }
    return recs.get(name);
  };
  return { rec, hooks: { evtSprMaxFrame: (n, m) => (rec(n) ? getMaxFrame3(rec(n), m, 0) : -1), evtSprLoadable: () => true } };
}

test('P3-C05 opening: op16 @265 loads EVT_00 at the centre; drawEffSprite steps it once per frame, op15 x4 resets, op14 frees', () => {
  const { rec, hooks } = evtSprHooks();
  assert.equal(getMaxFrame3(rec('s/SPR_EVT_00'), 0, 0), 39, 'SP_getMaxFrame(EVT_00, motion 0, dir 0)');
  assert.equal(getMaxFrame3(rec('s/SPR_EVT_00'), 4, 0), 10);
  const g = freshSession();
  Object.assign(g.world3Hooks, hooks);
  g.enterMap(0);
  const frames = [];
  for (let i = 0; i < 3000 && g.mapId === 0 && g.wait !== 'select'; i += 1) {
    if (g.wait === 'dialogue' && !Number.isInteger(g.dialogue?.dwell)) { g.advanceDialogue(); continue; }
    g.tick();
    if (g.evtSprFrame !== null && (g.evtSprFrame.length > 0 || frames.length > 0)) {
      frames.push({ lat: g.game.latchedOpcode, d: g.evtSprFrame.map((x) => ({ ...x })), play: g.evtSpr.slots[0].play, flag: g.evtSpr.flag, count: g.evtSpr.count });
      if (g.evtSprFrame.length === 0 && g.game.latchedOpcode === 14) break; // the F0 op14 @316 frame
    }
  }
  assert.deepEqual(frames[0], { lat: 16, d: [{ slot: 0, id: 0, name: 's/SPR_EVT_00', container: 'i/MGR_EVT_00', motion: 0, cell: 0, x: 120, y: 200 }], play: 0, flag: 1, count: 1 },
    'the op16 frame itself draws cell 0 at (CX, CY) (position 4, @0x4412c)');
  const m0 = frames.filter((f) => f.d[0]?.motion === 0).map((f) => f.d[0].cell);
  assert.deepEqual(m0.slice(0, 40), Array.from({ length: 40 }, (_, k) => k), '+1 per drawn frame (@0x43fb8)');
  assert.ok(m0.length > 40 && m0.slice(40).every((c) => c === 39), 'then the one-shot holds its last cell');
  const end = frames.findIndex((f) => f.d[0]?.cell === 39);
  assert.deepEqual([frames[end].play, frames[end].flag], [2, 0], 'play 2 and [em+0x501] = 0 on the frame that draws cell 39');
  assert.deepEqual(frames.filter((f) => f.lat === 15).map((f) => [f.d[0].motion, f.d[0].cell]), [[1, 0], [2, 0], [3, 0], [4, 0]],
    'each op15 (@298..@310) is its own frame and restarts at cell 0 (@0x40ea8)');
  assert.deepEqual(frames.filter((f) => f.d[0]?.motion === 4).map((f) => f.d[0].cell), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const last = frames.at(-1);
  assert.deepEqual([last.lat, last.d, last.count], [14, [], 0], 'op14 @316 frees both slots (@0x4ac44)');
});

test('U-S1 skip: a stop-skip park is serviced on the NEXT frame (stopSkip @0x41890, tickMovie @0x4bf08 / skip test @0x49d5c, class 35 @0x4a038)', () => {
  const run = (hex, skip) => {
    const g = syntheticSession({ conds: ['00'], funcs: ['0d02' + hex + '1601'] }); // op13[2] <op> op22[1]
    g.enterMap(0);
    if (skip) g.setSkipEvent(true);
    let n = 0;
    while (g.game.isMiniMapOn !== 1 && n < 400 && !g.error) { g.tick(); n += 1; }
    assert.equal(g.error, null);
    return n;
  };
  for (const [label, hex, plain] of [
    ['op35 seeTime clock', '2301020304', 141], ['op72 fade', '48010005', 9], ['op79', '4f', 70],
    ['op16 (already right)', '1001000004', 3], ['op29 (already right)', '1d011800', 3],
  ]) {
    assert.equal(run(hex, false), plain, `${label}: frames without skip`);
    assert.equal(run(hex, true), plain - 1, `${label}: under skip only the skipped op13 frame is saved`);
  }
});

test('P3-C07 opening: the clock frames the painter receives (F0 op29 24:00, F1 op35 warp, F1 op29 09:30)', () => {
  const g = freshSession();
  g.enterMap(0);
  const seq = [];
  for (let i = 0; i < 4000 && g.wait !== 'select'; i += 1) {
    if (g.wait === 'dialogue' && !Number.isInteger(g.dialogue?.dwell)) { g.advanceDialogue(); continue; }
    g.tick();
    const f = g.seeTimeFrame;
    if (f) seq.push(f.state === 11 ? '11' : `${f.state}:${f.hour}:${f.min}:${f.sec}`);
  }
  const runs = [];
  for (const s of seq) { if (runs.length && runs.at(-1)[0] === s) runs.at(-1)[1] += 1; else runs.push([s, 1]); }
  assert.deepEqual(runs, [
    ['0:24:0:0', 13], ['1:24:0:0', 13], ['2:24:0:0', 15],
    ['10:24:0:3', 12], ['10:24:0:2', 12], ['10:24:0:1', 12], ['10:24:0:0', 13], ['11', 41],
    ['12:9:30:0', 12], ['12:9:30:1', 12], ['12:9:30:2', 12], ['12:9:30:3', 13],
    ['0:9:30:3', 13], ['1:9:30:3', 13], ['2:9:30:3', 15],
  ]);
});

test('[P3-C10] real cond-18 pars: scene 1 animates its PAR_PO_00 set at idle; scene 16 entry op43 hides its par', () => {
  const PARJ = JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets3/particles.json', root)), 'utf8')).records;
  for (const [scene, drawn] of [[1, true], [16, false]]) {
    const g = freshSession();
    g.world3Hooks = { ...g.world3Hooks, parObjRes: (n) => (PARJ[n] ? Uint8Array.from(Buffer.from(PARJ[n], 'hex')) : null), parMaxFrame: () => 0, drawLists: () => ({ par: g.game.parObjs.length }) };
    g.enterMap(scene);
    for (let i = 0; i < 400 && !(g.wait === null && g.funcQueue.length === 0); i += 1) {
      if (g.wait === 'dialogue' && !Number.isInteger(g.dialogue?.dwell)) g.advanceDialogue(); else if (g.wait === 'popup') { if (g.popup !== null) g.dismissPopup(); else g.tick(); } else g.tick();
    }
    assert.equal(g.wait, null, `scene ${scene} reaches room idle`);
    g.tick();
    const n = g.world3Frame.filter((o) => o.op === 'parParticle').length;
    assert.equal(n > 0, drawn, `scene ${scene}: ${n} par draws`);
    assert.equal(g.game.objShow['5:0'], drawn);
  }
});
});

// --- tests/rop3-volume-saveui-faithful.test.js ---
await __suiteDescribe("rop3-volume-saveui-faithful", async () => {
/** Pack-3 VOLUME PATH + SAVE-UI FLOW vs the native (volume/options blocks
 *  moved forward by the volume-path fix; the S1-S6 save-UI blocks keep
 *  pinning the shipped wrong behaviour).
 *
 * Surface-census rows `volume-path` and `save-ui-flow` are UNCOMPARED: no
 * tests/*.test.js names the pack-3 volume routine or the QuikSave UI/notice
 * screens (the save CODEC/SEAM is compared elsewhere: projectProfileSave /
 * applyProfileSave, 6/18 fields sourced). Pack 2's analogues were wrong (no
 * volume path at all; a save flow whose two-phase popup the port skipped),
 * so this file compares pack 3's own words — never ported pack-2 audio
 * (pack 2's level is `_iVolumeLevel` 0x28 with a x20 row scale; pack 3 is its
 * own routine at its own address).
 *
 * Binary: `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 * PC+8 is applied to the one `addls` dispatch below (the addls+4 slot is the
 * DEFAULT, never case 0); every branch target is decoded, never assumed.
 *
 * Verdicts (both values first, player impact in the note):
 *  V-A FIXED (was: VOLUME NEVER APPLIED): native scales EVERY BGM/SFX play
 *      by level*20 (@0x8a2e0). The port now carries the level cell in the
 *      policy (init 5, `mov r1,#5 @0x53d70` — the gate-true alt pinning 1 was
 *      REJECTED: unresolved phone-only gate, no browser on/off-volume mode,
 *      5*20 = 100 keeps the factory default full) and assigns `.volume` on
 *      every play + live-apply on change (src/packs/rop3/application/audio-policy.js applyVolume +
 *      the @0x8a2a4 twin in handle()). Proof: tests/rop3-volume-path-built.js.
 *  V-B FIXED (was: NO PACK-3 VOLUME CHAIN): native row 0 -> OptMainMenu_setValue
 *      @0x53cb4 -> SM_SetVolume @0x8a27c (store + live apply); rows 1/2 gates.
 *      Port: the reducer reads the options event (row 0 stores, rows 1/2
 *      toggle bgmEnabled/sfxEnabled, rows 3..9 hit the DEFAULT arm @0x53d40);
 *      adapter.handleOptionRow + src/packs/rop3/domain/options.js own the act->row
 *      decode, tap cycles and the sob persistence lane (profile envelope
 *      options[0..2]). The rop3LeafTap mount is the REPORTED one-line app.js
 *      diff (app.js is sibling-owned, not edited here).
 *  V-C SINGLE SHARED LEVEL (match): native has NO separate BGM/SFX levels —
 *      the BGM thunk @0x8a564 falls into the SFX tail and both share the
 *      @0x8a2c4 applier; rows 1/2 are on/off gates, not levels. The port now
 *      matches on purpose: ONE volumeLevel cell scales both kinds, the
 *      intents still carry no level (volume is a play-time operand).
 *  S3 FIXED (was: SYS-ROW WRONG MESSAGE): native menu-row save is mode-0 -> busy
 *      0x10 width 0x50; port quicksave3/saves mode-0 handles sys 'save' row with
 *      busy 0x10 @ 0x50, step-2 write, done 0x11 @ 240.
 *  S4 FIXED (was: DONE WIDTH 240 NEVER PRODUCED): native done msg renders at
 *      width [lcd+0x4c] = 240; port quicksave3/saves produces width 240 on step 2->1.
 *  S5 FIXED (was: WRITE-BEFORE-MODAL): native opens busy -> writes at step 2 ->
 *      done; port quicksave3 opens busy first, writes at step 2, swaps to done.
 *  S6 (re-read in SB-11): @0x530e4-@0x530f4 is the _isNoSave read of the dead OnMsgOpen(0); a second request while the notice stands is ignored port-side (no 0x14, no pause, zero extra writes). The noSave refusal is SysMenu_select row 1 (rop3-quicksave-faithful).
 *  Matches: no overwrite prompt on either side (single-slot design); popup
 *      closes on OK only (swallow rule); op95 blocked -> 0x14; saveType(0)
 *      full trio == saveRun trio (sibling); no fade on either side
 *      (provisional: no ramp code in the SM play tails).
 *
 * Effect vs state (READER decides): the volume level persists in BSS but is
 * applied ONLY at the two x20 sites (@0x8a2a4 live-apply, @0x8a2e0 per-play);
 * a level that persisted but was never applied would not be built — both
 * sites are byte-read, and the port now reproduces BOTH readers (applyVolume
 * on every play + the live-apply on a row-0 change), so the level is built
 * on both sides.
 *
 * NEW vs the model suites (read, never edited): rop3-surface-census (pins the
 * UNCOMPARED rows exist), rop3-save-audio-twin (corpus tallies, envelopes,
 * bgm:0 case), rop13-audio-parity (id subsets, widths), saves-faithful-13
 * (codec + seam). NEW here: every x20/volume/option-dispatch word, the
 * factory default, the shared-tail proof, the 0x10/0x12/0x14 modal words with
 * widths, the S3-S6 defect pins + fix-means lines, the volume chain pins
 * (moved forward by the fix, each with a move-back-means line) and the
 * blindness pins. No assertion below duplicates those files.
 *
 * S1-S6 blocks are MOVED FORWARD: both volume/options pins and save-UI pins
 * assert the FIXED behaviour, each with a "move back means" line.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const here = path.dirname(fileURLToPath(__TESTS_URL));
const repo = path.join(here, '..');
const GUEST = path.join(repo, '.analysis', 'rop3', 'native', 'guest3.arm32');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'rop3-volume-saveui-faithful', 'native-words.json'), 'utf8'));

const guest = fs.readFileSync(GUEST);
const u32 = (va) => guest.readUInt32LE(va);
/** Decode `b`/`bl` at `at`, assert it lands on `want`. */
function assertBranch(at, want, label) {
  const w = u32(at);
  assert.ok((w >>> 24) === 0xea || (w >>> 24) === 0xeb, `${label}: word ${w.toString(16)} at ${at.toString(16)} is b/bl`);
  let off = (w & 0xffffff) << 2;
  if (off & 0x2000000) off -= 0x4000000; // sign-extend bit 25
  assert.equal(at + 8 + off, want, `${label}: branch target`);
  return w;
}

/* ------------------------- V: per-play level*20 applier ------------------ */

test('native per-play volume: level*20 -> clip volume @0x8a2c4 (BGM+SFX share it)', () => {
  assert.equal(u32(0x8a2e0), 0xe3a01014, 'mov r1,#0x14 @0x8a2e0');
  assert.equal(u32(0x8a2e4), 0xe0010190, 'mul r1,r0,r1 @0x8a2e4 (level * 20)');
  assert.equal(u32(0x8a2e8), 0xe1a00003, 'mov r0,r3 @0x8a2e8 (clip handle into place)');
  assertBranch(0x8a2ec, 0x94158, 'b clip-set-volume @0x8a2ec');
  // Called on the shared tail AFTER the signed level load, behind the on/off gate.
  assertBranch(0x8a4f4, 0x8a2c4, 'bl applier @0x8a4f4');
  assert.equal(u32(0x8a4f0), 0xe1d300d0, 'ldrsb r0,[r3] @0x8a4f0 (signed level load)');
  // BGM enters through the SAME tail: thunk @0x8a564 ends b @0x8a4bc.
  assertBranch(0x8a57c, 0x8a4bc, 'BGM thunk tail-share @0x8a57c');
  // The only twin x20 site is the live-apply in SM_SetVolume; the third
  // mov-0x14+mul image-wide (@0x7EC40) is a 20-byte-struct table index.
  assert.equal(u32(0x8a2a4), 0xe3a01014, 'mov r1,#0x14 @0x8a2a4 (live-apply twin)');
  assert.equal(u32(0x8a2a8), 0xe0010190, 'mul r1,r0,r1 @0x8a2a8');
  assertBranch(0x8a2b0, 0x94158, 'live-apply b clip-set-volume @0x8a2b0');
  assert.equal(u32(0x7ec40), 0xe3a01014, 'mov r1,#0x14 @0x7EC40');
  assert.equal(u32(0x7ec4c), 0xe0010190, 'mul r1,r0,r1 @0x7EC4C');
  assert.equal(u32(0x7ec50), 0xe7920001, 'ldr r0,[r2,r1] @0x7EC50 — indexed load, NOT volume');
});

test('native options dispatch: row 0 -> SM_SetVolume (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0x53ccc), 0xe3500009, 'cmp r0,#9 @0x53ccc (10 rows 0..9)');
  assert.equal(u32(0x53cd0), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x53cd0');
  // Table base = addls addr + 8 = 0x53cd8 (PC+8 applied); +4 slot is DEFAULT.
  assertBranch(0x53cd4, 0x53d40, 'DEFAULT slot @0x53cd4 -> no-op');
  assert.equal(u32(0x53d40), 0xe12fff1e, 'bx lr @0x53d40 (DEFAULT body)');
  assertBranch(0x53cd8, 0x53d14, 'row 0 arm @0x53cd8');
  assertBranch(0x53cdc, 0x53d1c, 'row 1 arm @0x53cdc (BGM on/off)');
  assertBranch(0x53ce0, 0x53d28, 'row 2 arm @0x53ce0 (SFX on/off)');
  assert.equal(u32(0x53d14), 0xe1a00001, 'mov r0,r1 @0x53d14 (row value into place)');
  assertBranch(0x53d18, 0x8a2c0, 'b SM_SetVolume @0x53d18');
  assertBranch(0x8a2c0, 0x8a27c, 'SM_SetVolume entry @0x8a2c0 -> body @0x8a27c');
  assert.equal(u32(0x8a298), 0xe5cc0000, 'strb r0,[ip] @0x8a298 (cell store first)');
  // Rows 1/2 are on/off stores, NOT levels: both bodies are strb;bx lr.
  assert.equal(u32(0x53d1c), 0xe25c0000, 'subs r0,ip,#0 @0x53d1c (row-1 booleanize)');
  assert.equal(u32(0x53d28), 0xe25c0000, 'subs r0,ip,#0 @0x53d28 (row-2 booleanize)');
});

test('native factory default: row 0 := 5 (alternate path pins 1, gate OPEN)', () => {
  assert.equal(u32(0x53d70), 0xe3a01005, 'mov r1,#5 @0x53d70');
  assertBranch(0x53d74, 0x53cb4, 'bl OptMainMenu_setValue @0x53d74 (r0 == 0 here)');
  assert.ok(WORDS.volume.factoryDefault.row.includes('row 0'), 'fixture: default lands on row 0');
  assert.ok(WORDS.volume.defaultAlt.bytes.includes('row0 := 1'), 'fixture: alt path targets row 0');
});

/* --------------------- V-A/V-B: volume chain (FIXED) --------------------- */

test('V-A FIXED: every pack-3 BGM/SFX play carries the level x20, row-0 change live-applies', () => {
  const audioSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'application', 'audio-policy.js'), 'utf8');
  assert.ok(/\.volume =/.test(audioSrc), 'the adapter assigns el.volume (per-play @0x8a2c4 applier + @0x8a2a4 twin)');
  const gameSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'application', 'vm.js'), 'utf8');
  assert.equal(gameSrc.includes('.volume'), false, 'the VM still never touches volume — scale 0x8a2c4 is the SM layer');
  // Default level 5: full blast, as the native @0x8a2e0 scale says (5*20 = 100).
  const probe = { loop: false, volume: 0.75, play() { return Promise.resolve(); }, pause() {} };
  const adapter = createRoP3AudioAdapter({ publish: () => {}, createPlayer: () => probe });
  adapter.mount();
  adapter.handle({ type: 'map', music: 5 });
  assert.equal(probe.volume, 1.0, 'BGM play: level 5 x20 /100');
  assert.equal(probe.loop, true, 'loop IS applied as before');
  // Off-default: the row-0 event quiets the CURRENT track (live apply) AND later plays.
  adapter.handle({ type: 'options', row: 0, value: 2 });
  assert.equal(probe.volume, 0.4, 'SM_SetVolume live-apply twin @0x8a2a4: the playing clip goes quiet now');
  adapter.handle({ type: 'opcode', opcode: 92, operand: 1 });
  assert.equal(probe.volume, 0.4, 'the SAME cell scales SFX (one level, @0x8a57c tail share)');
  // Intents still carry NO level lane — volume is a play-time operand.
  const step = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 5 });
  assert.deepEqual(step.intents, [{ play: 'bgm', id: 5, loop: 1 }]);
  assert.ok(!('volume' in step.intents[0]) && !('level' in step.intents[0]), 'the level rides the policy cell, never the intent');
  // move back means: the adapter stops assigning el.volume on play/live-apply
  // or the policy drops volumeLevel — native scales EVERY play (@0x8a2e0/
  // @0x8a2a4 words pinned above), so full-blast-after-slider-down = V-A back.
});

test('V-B FIXED: the options chain exists port-side — setValue rows 0/1/2, gates, DEFAULT arm, row handler + lane', () => {
  // The reducer reads the options event now (row 0 -> cell store @0x8a298,
  // rows 1/2 -> booleanized gates @0x8a09c/@0x8a0bc, rows 3..9 -> @0x53d40).
  const step = advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 0, value: 5 });
  assert.equal(step.state.volumeLevel, 5, 'row 0 stores the level cell (no throw anymore)');
  assert.ok('volumeLevel' in initialRoP3AudioState(), 'policy carries the volume cell (init 5, mov r1,#5 @0x53d70)');
  assert.ok('sfxEnabled' in initialRoP3AudioState(), 'policy carries the row-2 on/off gate');
  assert.equal(advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 3, value: 2 }).state.volumeLevel,
    5, 'row 3 hits the DEFAULT arm @0x53d40: untouched');
  // The leaf row handler + persistence lane modules exist in src/ui/rop3.
  const adapter = createRoP3AudioAdapter({ publish: () => {}, createPlayer: () => null });
  assert.equal(typeof adapter.handleOptionRow, 'function', 'opt-leaf act -> setValue -> store/gate (the @0x53cb4 reader)');
  const optSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'domain', 'options.js'), 'utf8');
  assert.ok(optSrc.includes('OPTION_LANE_DEFAULTS'), 'sob lane module (profile envelope options[0..2], _iOptionSel mirror)');
  // The leaf arm (the one-line diff the fix job reported) is APPLIED at
  // integration: rop3LeafTap dispatches `kind === 'opt'` acts to
  // rop3Host.audio.handleOptionRow(act, rop3Host.saves) ahead of its generic
  // fall-through. Move back means: the mount line is gone and the opt leaf's
  // taps fall through to `act:<n>` again — rows dead, level never applied.
  const nbSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'adapters', 'notebook.js'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'adapters', 'menus-shell.js'), 'utf8');
  const rop2Src = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop2', 'adapters', 'options.js'), 'utf8');
  assert.ok(rop2Src.includes('c.state.session.host.audio.setBgmEnabled'), 'pack-2 gate stays as built');
  // [rop3-parity-title-menu] the opt leaf is natively a NAVIGATION page:
  // OptMainMenu_select @0x556d0 (jump table @0x556ec: row 0 -> @0x55740
  // OptSndMenu_OnMsgOpen, row 1 -> @0x55700 OptGrpMenu, row 2 -> @0x55748
  // OptSpdMenu, row 3 -> keyLR(9) 진동); the cells change on the Sound page
  // (OptSndMenu_KeyPressed @0x59a9c -> keyLR @0x53e1c -> setValue @0x53cb4).
  // The leaf now runs that machine (src/packs/rop3/presentation/render/option-menu.js, Unicorn
  // vectors in tests/rop3-parity-title-menu.test.js) and the host maps the
  // SM_SetVolume / SM_SetPlayBGM / SM_SetPlayEff trace onto the same
  // options events the row handler used.
  assert.equal(u32(0x556ec), 0xea000013, 'select row 0 -> @0x55740 (b OptSndMenu_OnMsgOpen), not a setValue');
  assert.ok(nbSrc.includes('const calls = rop3OptTap(st, hit);') && nbSrc.includes('rop3OptExec(calls, `tap:${hit}`)'), 'opt-leaf taps run the native page machine (rop3OptTap trace executed by rop3OptExec)');
  assert.match(shellSrc, /case 'SM_SetVolume':[\s\S]{0,160}?type: 'options', row: 0/, 'the Sound page volume cell reaches the options event');
  assert.match(shellSrc, /case 'SM_SetPlayBGM':[\s\S]{0,160}?type: 'options', row: 1/, 'row 1 gate');
  assert.match(shellSrc, /case 'SM_SetPlayEff':[\s\S]{0,160}?type: 'options', row: 2/, 'row 2 gate');
  assert.ok(nbSrc.includes('opt: leafTapOpt'), 'opt leaf opens (rows:4) — its tap arm is the diff');
  // move back means: the reducer rejects the options event again (the old
  // throw) or handleOptionRow/the lane module disappear — row, reader and
  // cell vanish port-side and the sound surface turns decorative (V-B back).
});

test('MATCH V-C: single shared level natively — rows 1/2 are gates, and fade is absent both sides', () => {
  // Native: BGM thunk shares the SFX tail (pinned above); rows 1/2 store
  // booleans (subs/movne + strb bodies), so no second level exists to port.
  assert.equal(WORDS.volume.perPlay.shared.startsWith('BGM thunk'), true, 'fixture records the shared tail');
  const audioSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'application', 'audio-policy.js'), 'utf8');
  assert.equal(/fade/i.test(audioSrc), false, 'port has no fade either — match (provisional: no ramp code in the SM play tails)');
});

/* ------------------------- S: save-modal words --------------------------- */

test('native save-modal open words: mode-0 busy 0x10, blocked 0x14, mode-1 0x12 (widths 0x50)', () => {
  assert.equal(u32(0x530fc), 0xe3a02003, 'mov r2,#3 @0x530fc (step := 3)');
  assert.equal(u32(0x53104), 0xe5c32000, 'strb @0x53104');
  assert.equal(u32(0x5310c), 0xe3a01010, 'mov r1,#0x10 @0x5310c (mode-0 busy text)');
  assert.equal(u32(0x53110), 0xe3a02050, 'mov r2,#0x50 @0x53110 (busy width)');
  assertBranch(0x53114, 0x7750c, 'bl MenuFrame_setPopupMsg @0x53114');
  assert.equal(u32(0x531b0), 0xe3a01014, 'mov r1,#0x14 @0x531b0 (blocked text, no step store)');
  assert.equal(u32(0x531b4), 0xe3a02050, 'mov r2,#0x50 @0x531b4');
  assertBranch(0x531b8, 0x7750c, 'bl popup @0x531b8');
  assert.equal(u32(0x531a0), 0xe3a01012, 'mov r1,#0x12 @0x531a0 (mode-1 arg==1 collection text)');
  assert.equal(u32(0x531a4), 0xe3a02050, 'mov r2,#0x50 @0x531a4');
  assertBranch(0x531a8, 0x7750c, 'bl popup @0x531a8');
  assert.equal(u32(0x53188), 0xe3a02003, 'mov r2,#3 @0x53188 (mode-1 step := 3)');
  assert.deepEqual(
    { ...ROP3_POPUP_MSG, SAVING: 0x10, SAVED: 0x11, COLLECTING: 0x12, COLLECTED: 0x13, NO_SAVE_SPECIAL: 0x14 }.SAVING,
    0x10, 'port msg table agrees on the ids (widths/phases are the gap, not ids)',
  );
});

test('port modal behaviour that MATCHES: message ids, swallow-until-OK, blocked-0x14 on the SysMenu noSave refusal', () => {
  const adapter = createRoP3MenuAdapter({ publish: () => {} });
  adapter.mount();
  adapter.openQuickSave({ msgId: 0x10, text: '' });
  assert.equal(adapter.status().popup, true, 'popup mounted');
  // Native MenuFrame_keyPressPopupMsg swallows everything, closes on OK only.
  assert.equal(keyPressPopupMsg({ open: true, bank: 0, msgId: 0x10, width: 0x50, text: '' }, -1).closed, false);
  assert.equal(keyPressPopupMsg({ open: true, bank: 0, msgId: 0x10, width: 0x50, text: '' }, -5).closed, true);
  // Single slot on both sides: no overwrite/confirm prompt exists natively or port-side.
});

/* ------------------------- S3/S4/S5/S6: port save-UI (FIXED) -------------- */

test('S3 FIXED (was: SYS-ROW WRONG MESSAGE): sys save row / mode-0 path opens busy 0x10 @ width 0x50, not collection 0x12', () => {
  const machine = createRoP3QuickSaveMachine();
  const res = machine.requestQuickSave({ mode: 0 });
  assert.equal(res.ok, true);
  assert.equal(res.msgId, ROP3_POPUP_MSG.SAVING, 'mode-0 busy is 0x10 (SAVING), not 0x12');
  assert.equal(res.width, QUICKSAVE_POPUP_WIDTH_BUSY, 'busy width is 0x50 (80)');
  assert.equal(machine.popup.msgId, 0x10);
  assert.equal(machine.popup.width, 0x50);
  assert.equal(machine.quickSaveState, SAVE_STATE.MANUAL);

  // The sys-row save arm lives in the menus-shell lane: the reported one-line
  // diff swaps the call to rop3Host.saves.requestQuickSave.
  const shellSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'adapters', 'menus-shell.js'), 'utf8');
  assert.ok(shellSrc.includes("if (row?.action === 'save')"), 'sys-row save arm exists in menus-shell.js');
  // move back means: mode-0 save opens msg 0x12 instead of 0x10, showing collection text on manual save (S3 back).
});

test('S4 FIXED (was: DONE WIDTH 240 NEVER PRODUCED): done-phase width 240 is produced port-side', () => {
  let writes = 0;
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun() { writes += 1; return true; } },
  });
  machine.requestQuickSave({ mode: 0 });
  assert.equal(machine.popup.width, 0x50, 'busy phase is width 0x50');
  machine.processSave(); // 3 -> 2
  const doneRes = machine.processSave(); // 2 -> 1 (write + done popup)
  assert.equal(doneRes.step, SAVE_STEP.DONE);
  assert.equal(doneRes.width, 240, 'done-phase width is 240 ([lcd+0x4c] @0x53264)');
  assert.equal(machine.popup.width, 240, 'popup width is 240');
  assert.equal(writes, 1);
  // move back means: the done phase keeps width 0x50 instead of 240 ([lcd+0x4c] @0x53264) — S4 back.
});

test('S5+S6 FIXED: write-before-modal and no re-entry guard on menu-row/key paths', () => {
  let writes = 0;
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun() { writes += 1; return true; } },
  });

  // S5: busy popup opens FIRST, write happens at step 2 (never before opening modal)
  const openRes = machine.requestQuickSave({ mode: 0 });
  assert.equal(openRes.ok, true);
  assert.equal(openRes.step, 3, 'step 3 on open');
  assert.equal(machine.popup.msgId, 0x10);
  assert.equal(writes, 0, 'write has NOT happened yet: open busy first (native: busy open -> step-2 write -> done)');

  // S6: re-entry guard while modal/step active -> ignored with NO write
  const reenter = machine.requestQuickSave({ mode: 0 });
  assert.equal(reenter.ok, false);
  assert.equal(reenter.ignored, true);
  assert.equal(reenter.msgId, 0x10);
  assert.equal(writes, 0, 'zero extra writes on re-entry');

  // Step 3 -> 2
  machine.processSave();
  assert.equal(machine.saveStep, 2);
  assert.equal(writes, 0, 'step 2 before write');

  // Re-entry during step 2
  const reenter2 = machine.requestQuickSave({ mode: 0 });
  assert.equal(reenter2.ok, false);
  assert.equal(reenter2.ignored, true);
  assert.equal(reenter2.msgId, 0x10);
  assert.equal(writes, 0, 'zero writes during step 2 re-entry');

  // Step 2 -> 1: write happens, swap to done
  const doneRes = machine.processSave();
  assert.equal(doneRes.step, 1);
  assert.equal(doneRes.width, 240);
  assert.equal(writes, 1, 'write happened exactly once at step-2 transition');

  // Release per KeyPressed @0x53020
  const rel = machine.handleKey(-5);
  assert.equal(rel.closed, true);
  assert.equal(machine.saveStep, 0);
  assert.equal(machine.quickSaveState, 0);
  // move back means: writing before opening the busy popup (S5 back) or
  // allowing re-entry to write again without 0x14 guard (S6 back).
});

/* ------------------------- phone-case blindness -------------------------- */

test('phone cases would NOT catch V-A/V-B/S3/S4/S5/S6 (blindness pins)', () => {
  const casesSrc = fs.readFileSync(path.join(repo, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const saveCase = casesSrc.slice(casesSrc.indexOf("id: 'rop3-save-continue-inventory'"));
  const saveBody = saveCase.slice(0, saveCase.indexOf('/* ------------------- continue'));
  assert.equal(saveBody.includes('msgId'), false, 'save case never reads the notice text (S3-blind)');
  // 'width' alone is now a false friend: the sibling codec work added a dg_u
  // field comment (offset 0x2E width 0x5e) — the BLINDNESS claim is about the
  // POPUP side: no msg id, no popup width literal, no popup key ever read.
  assert.equal(
    saveBody.includes('0x10') || saveBody.includes('width:') || saveBody.includes('rop3MenuPopup'), false,
    'save case never asserts popup msg ids/widths (S4-blind; codec-comment noise excluded)',
  );
  assert.equal(saveBody.includes('volume'), false, 'save case never touches volume (V-blind)');
  // [p3-G3] the manual save is driven through the GameMenu sys row
  // (SysMenu_select row 1 @0x56774) + a @0x52444 tap-release, NOT a
  // `press('0')` (native '0' is inert in the room — KeyProc default @0x51098 —
  // and the Digi pad owns 0x30). The blindness still holds: the save case
  // drives the row + reads the round-trip envelope but never the notice msg
  // id, the popup width literal, or the volume cell (S3/S4/S5/S6-blind).
  assert.ok(saveBody.includes('rop3-save-row') || saveBody.includes('savePt'),
    'save case drives the native sys-row save — and still cannot see S3/S5/S6');
  assert.equal(saveBody.includes("press('0')"), false,
    "save case no longer presses the removed '0' alias (the native room keypad has no save key)");
  const bgmCase = casesSrc.slice(casesSrc.indexOf("id: 'rop3-title-bgm'"));
  assert.ok(bgmCase.slice(0, 3000).includes("bgm:0"), 'title-bgm case asserts bgm:0 only — volume-deaf');
  assert.equal(casesSrc.includes('.volume'), false, 'no rop3 headless file asserts element volume anywhere');
});
});
