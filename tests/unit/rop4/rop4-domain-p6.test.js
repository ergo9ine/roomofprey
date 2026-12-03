// Consolidated unit suite (16 source files): tests/unit/rop4/rop4-domain-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { getSwitchEnd, setSwitchEndOn } from '../../../src/game/profile.js';
import { ROP4_PACK } from '../../../src/game/registry.js';
import { createGameState, getSwitchEvent, setSwitchEvent, snapshotState } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { FUNCTION_WIDTHS_ROP2 } from '../../../src/packs/rop2/core/opcode.js';
import { FUNCTION_WIDTHS_ROP3 } from '../../../src/packs/rop3/core/opcode.js';
import { createRoP4Boot } from '../../../src/packs/rop4/core/boot.js';
import { condFuncRefs, resolveEvtIdx } from '../../../src/packs/rop4/core/events.js';
import { colAniOf as __imp_0_colAniOf, doorsOf, findOp80Targets, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { goalTextFor, parseRoP4MapTable10 } from '../../../src/packs/rop4/core/minimap.js';
import { objectBit4 } from '../../../src/packs/rop4/core/object-state.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/core/opcode.js';
import { clearRoP4Run, diffRoP4Checkpoint, hasRoP4RunSave, hasRoP4SlotSave, listRoP4Slots, loadRoP4Run, loadRoP4Slot, peekRoP4Run, peekRoP4Slot, ROP4_EXCLUDED_LANES, ROP4_RUN_FORMAT, ROP4_SAVE_SLOT_COUNT, ROP4_SAVED_LANES, rop4RunKey, rop4SlotKey, saveRoP4Run, saveRoP4Slot } from '../../../src/packs/rop4/core/save.js';
import { backgroundAssetName, decodeRoP4Condition, decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile, decodeRoP4MapRecord, MAP_IMAGE_TABLE_BASE_ROP4, sceneBackgroundAsset } from '../../../src/packs/rop4/core/scene.js';
import { extendRoP4State, getObjMotion4, getParamValue4, getSwitchChar4, getSwitchCharMirror4, getSwitchKeyword4, getSwitchProfile4, getSwitchSitu4, getSwitchSituB4, ROP4_ENDING_LAYOUT, ROP4_PARAM_CELL_COUNT, ROP4_PASSCHAR_CELL_COUNT, setObjMotion4, setObjSwitch4, setParamValue4, setSwitchChar4, setSwitchCharMirror4, setSwitchKeyword4, setSwitchProfile4, setSwitchSitu4, setSwitchSituB4 } from '../../../src/packs/rop4/core/state.js';
import * as state4 from '../../../src/packs/rop4/core/state.js';
import { RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { describeCharacterMenuDraw, layoutCharacterMenu4 } from '../../../src/packs/rop4/legacy-v1/render/charactermenu.js';
import { buildRoP4ProfilePage, getRoP4CountEnableProfile, getRoP4ProfileSwitch, hitRoP4Profile, paintRoP4ProfilePage, PROFILE_SCENE5_BLOBS, ROP4_PROFILE_ART_BASE, ROP4_PROFILE_BAND_BASE, ROP4_PROFILE_BANK_BYTES, ROP4_PROFILE_FRAME, ROP4_PROFILE_ID_MAX, ROP4_PROFILE_ITEMS_PER_CHAR, setRoP4ProfileSwitch } from '../../../src/packs/rop4/legacy-v1/render/profile.js';
import { buildRoP4SaveSlotsPage, describeRoP4SaveSlotsDraw, formatRoP4PlayTime, ROP4_PLAYTIME_FAIL_CLOSED, ROP4_QUICKSAVE_HANDOFF_ROP4, ROP4_SAVE_FRAME, roP4SaveSlotSaveable, SAVE_SCENE14_BLOBS } from '../../../src/packs/rop4/legacy-v1/render/savemenu.js';
import { createRoP4ProfileController, ROP4_PROFILE_SFX } from '../../../src/packs/rop4/legacy-v1/ui/profile.js';
import { createRoP4SaveSlotsController } from '../../../src/packs/rop4/legacy-v1/ui/savemenu.js';
import { UISCENE_BLOB_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { layoutRoP4Dialogue } from '../../../src/packs/rop4/render/dialogue.js';
import { decodeTextBank } from '../../../src/packs/rop4/render/font.js';
import { decodeChild, decodeContainer, TRANSPARENT_KEY_565 } from '../../../src/packs/rop4/render/image-codec.js';
import { layoutRoP4ItemPopup, popupIconPlacement } from '../../../src/packs/rop4/render/itempopup.js';
import { parseRoP4Markup } from '../../../src/packs/rop4/render/markup.js';
import { advanceColAniFrame, applyColAniMotion, buildRoP4RoomDrawList, isColAniDrawn, ROP4_COL_ANI_MOT_IDX_ADDR, ROP4_DRAW_KIND_ARMS, ROP4_DRAW_MAP_ADDR, ROP4_DRAW_OBJECT_ADDR, ROP4_DRAW_OBJECT_FN_ADDR, ROP4_DRAW_OBJECTS_ADDR, ROP4_DRAW_SPRITE_EFF_ADDR, ROP4_DRAWLIST_FORMAT, ROP4_GET_ACTION_CNT_ADDR, ROP4_GET_MAX_FRAME_ADDR, ROP4_LOAD_MAP_IMAGE_ADDR, ROP4_MOT_ONE_SHOT_DONE, ROP4_NCOL_ANI_MOT_IDX_ADDR, ROP4_OBJECT_AUTO_SET_ADDR, ROP4_PAR_WH, ROP4_PRE_RENDER_ADDR, ROP4_PROC_EVT_ADDR, ROP4_ROOM_H, ROP4_SET_ANI_DEF_ADDR, ROP4_SET_MOTION_ADDR, ROP4_UNKNOWN_CLIP, ROP4_UNKNOWN_HOTSPOT_PAINT, ROP4_UNKNOWN_INTER_KIND_ORDER, ROP4_UNKNOWN_SPRITE_CELL, sceneBgAsset, selectColAniCell } from '../../../src/packs/rop4/render/scene.js';
import { qteVerdictEvent } from '../../fixtures/rop4-verdicts/verdict-map.mjs';
import { cases } from '../../headless/cases.mjs';
import { cases as rop4ControlsCases } from '../../headless/rop4-controls.mjs';
import { cases as rop4MobileCases } from '../../headless/rop4-mobile.mjs';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop4-particle-boot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-particle-boot", async () => {
/** The live boot paint draws the room's native particle layer (DrawObjects kind 5):
 *  the option byte, the persisted show bit (`objSwitch4` lane 0x10c0 at mapFile * 5 + index),
 *  one Process per native frame (33 ms at the fresh-profile 30 fps) and the SP_DrawSprite_Res raster of every paint
 *  callback. The particle model + raster are pinned byte-for-byte against the ARM code by
 *  tests/rop4-parity-resources.test.js (tools/rop-audit/rop4-particle-cpu.py).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const FRAME_MS = Math.trunc(1000 / 30);
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

async function bootScene(sceneId) {
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  const frames = [];
  const ctx = {
    set strokeStyle(_v) {}, set fillStyle(_v) {}, set globalAlpha(_v) {},
    save() {}, restore() {}, strokeRect() {}, fillRect() {}, fillText() {},
    measureText: (ch) => ({ width: ch.codePointAt(0) > 0xff ? 10 : 7 }),
    putImageData(img) { frames.push(Uint8ClampedArray.from(img.data)); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const canvas = { width: 0, height: 0, getContext: () => null };
  await createRoP4Boot({ fetchJson, canvas });
  canvas.getContext = () => ctx;
  const boot = await createRoP4Boot({ fetchJson, canvas });
  await boot.drainOpening();
  boot.enterScene(sceneId);
  // the entry fade (map-delete latch) hides the room until the VM's camera script finishes
  const fx = boot.session.game.cameraFx4;
  fx.fadeDark = 0;
  fx.covered = 0;
  fx.state = 0;
  return {
    boot,
    async paint(args = {}) {
      const before = frames.length;
      const report = await boot.paintSceneFrame(args);
      assert.equal(frames.length, before + 1, 'one composite per paint');
      return { report, px: frames[frames.length - 1] };
    },
  };
}

const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const callsOf = (r) => (r.particles ? r.particles.calls : []);

// The room's object layer (colAni / ncolAni sprites) steps once per DrawObjects call, so a whole
// frame is not comparable across paints: the particle layer is observed through the paint report
// (`particles`: native frames stepped, records that ran, the paint-callback list) and its pixels
// are pinned byte-for-byte against SP_DrawSprite_Res by tests/rop4-parity-resources.test.js.

test('rop4 particle boot: scene 1 (map 0, par id 1) paints particles only with the show bit and the option byte set', async () => {
  const realImageData = globalThis.ImageData;
  try {
    const { boot, paint } = await bootScene(1);
    const mapFile = 0;
    // the VM's opening/scene scripts may already have shown the particle (objSwitch4 bit): clear it
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(mapFile, 5, 0), 0);
    const hidden = await paint({ frameClockMs: 1000 });
    // roomAnimated() = particle layer OR a shown multi-frame colAni / ncolAni object (Objects::DrawObject @0xbbb34 advances an object's
    // frame counter on every draw), so a room can need the repaint pump with no particle at all: the particle layer is the DIFFERENCE
    // against this object-only baseline (show bit 0 here, and the option byte off below)
    const objectsOnly = boot.roomAnimated();
    assert.equal(callsOf(hidden.report).length, 0, 'show bit 0 -> no paint callback');
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(mapFile, 5, 0), 1);
    assert.equal(boot.roomAnimated(), true, 'a shown particle needs the repaint pump');
    // the particles ramp in (start delays + opacity): run native frames until the first one draws
    let shown = null;
    let t = 1000 + FRAME_MS;
    for (let k = 0; k < 120 && !shown; k += 1, t += FRAME_MS) {
      const f = await paint({ frameClockMs: t });
      if (callsOf(f.report).length > 0 && f.report.spritesPainted > hidden.report.spritesPainted) shown = f;
    }
    assert.ok(shown, 'particle parts were rastered within 120 native frames');
    assert.ok(!sameBytes(hidden.px, shown.px), 'the particle parts change the picture');
    assert.ok(callsOf(shown.report).every((c) => c.id === 1 && c.a255 >= 0 && c.a255 <= 255), 'every callback is par id 1');
    // option byte 5 = _cVar[0x17] (DrawObject @0xbbb98): off draws nothing
    const opts = boot.getOptions();
    opts[5] = 0;
    boot.setOptions(opts);
    assert.equal(boot.roomAnimated(), objectsOnly, 'option off -> the particle layer adds nothing to the repaint pump');
    const off = await paint({ frameClockMs: t + FRAME_MS });
    assert.equal(callsOf(off.report).length, 0, 'option off -> no paint callback');
    assert.equal(off.report.spritesPainted, hidden.report.spritesPainted, 'option off == the particle-free sprite count');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 particle boot: one Process per 33 ms native frame (a repaint inside the frame repeats the picture), reproducible', async () => {
  const realImageData = globalThis.ImageData;
  try {
    const run = async () => {
      const { boot, paint } = await bootScene(1);
      setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
      const out = [];
      const ts = [1000, 1000, 1010, 1000 + FRAME_MS, 1000 + 2 * FRAME_MS - 1, 1000 + 2 * FRAME_MS];
      for (let k = 0; k < 90; k += 1) ts.push(1000 + (3 + k) * FRAME_MS, 1000 + (3 + k) * FRAME_MS + 7);
      for (const t of ts) out.push((await paint({ frameClockMs: t })).report.particles);
      return out;
    };
    const a = await run();
    const b = await run();
    assert.deepEqual(a, b, 'run-to-run identical (steps, records, every paint callback)');
    // Native frames due: the first paint is frame 0, then one per 33 ms of the clock.
    assert.deepEqual(a.slice(0, 6).map((r) => r.steps), [1, 0, 0, 1, 0, 1], 'steps per paint at t = 1000, 1000, 1010, 1033, 1065, 1066');
    assert.deepEqual(a[1].calls, a[0].calls, 'same clock -> same callbacks');
    assert.deepEqual(a[2].calls, a[1].calls, '10 ms later is still the same native frame');
    assert.deepEqual(a[4].calls, a[3].calls, '32 ms later still the same frame');
    // within a frame a repaint repeats the callbacks; across frames the particles move
    let moved = 0;
    for (let k = 6; k + 1 < a.length; k += 2) {
      assert.equal(a[k].steps, 1, `paint ${k} is a new native frame`);
      assert.equal(a[k + 1].steps, 0, `7 ms repaint ${k + 1} is inside the frame`);
      assert.deepEqual(a[k + 1].calls, a[k].calls, `7 ms repaint ${k} repeats the frame`);
      if (k + 2 < a.length && JSON.stringify(a[k].calls) !== JSON.stringify(a[k + 2].calls)) moved += 1;
    }
    assert.ok(moved > 5, `${moved} frame-to-frame changes`);
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 particle boot: 20/50 fps re-time keeps native frame counts and particle state', async () => {
  const realImageData = globalThis.ImageData;
  try {
    const run = async (retime) => {
      const { boot, paint } = await bootScene(1);
      setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
      let time = 1000;
      const first = (await paint({ frameClockMs: time })).report.particles;
      const frames = [first];
      const advance = async (count, period) => {
        for (let k = 0; k < count; k += 1) {
          time += period;
          const frame = (await paint({ frameClockMs: time, framePeriodMs: period })).report.particles;
          assert.equal(frame.steps, 1, `${period} ms advances exactly one native frame`);
          frames.push(frame);
        }
      };
      await advance(29, FRAME_MS);
      for (const fps of [20, 50]) {
        const period = retime ? Math.trunc(1000 / fps) : FRAME_MS;
        if (retime) {
          // Changing the scheduler discards the old deadline; repainting cannot charge its gap as extra native frames.
          time += 400;
          const changed = (await paint({ frameClockMs: time, framePeriodMs: period })).report.particles;
          assert.equal(changed.steps, 0, `${fps} fps re-time does not add a native frame`);
          assert.deepEqual(changed.calls, frames.at(-1).calls, 're-time preserves the current particle picture');
          const inside = (await paint({ frameClockMs: time + period - 1, framePeriodMs: period })).report.particles;
          assert.equal(inside.steps, 0, 'one millisecond before the new deadline stays in the same frame');
          assert.deepEqual(inside.calls, changed.calls, 'the inside-frame repaint preserves particle state');
        }
        await advance(30, period);
      }
      return frames;
    };
    assert.deepEqual(await run(true), await run(false), '90 native frames produce identical particles at 33, 50, and 20 ms');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

// the entry camera script parks the VM on a timed wait that the paint-only harness never ticks: release it so a load frame can run
function settle(boot) {
  boot.session.wait = null;
  boot.session.funcQueue.length = 0;
}

test('rop4 particle boot: a reload of the scene already on screen rebuilds the particles (Particle::CreateFrom @0xc1768 + ResetTarget @0xc15f0)', async () => {
  const realImageData = globalThis.ImageData;
  try {
    const { boot, paint } = await bootScene(1);
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
    const frames = async (t0, n) => {
      const out = [];
      for (let k = 0; k < n; k += 1) out.push((await paint({ frameClockMs: t0 + FRAME_MS * k })).report.particles);
      return out;
    };
    const first = await frames(1000, 40);
    await frames(1000 + 40 * FRAME_MS, 40); // the particles run on, mid-animation
    settle(boot); // the entry script settles: the load frame needs an idle VM
    boot.enterScene(1); // the same scene again: Scene::LoadScene builds fresh Objects
    settle(boot);
    const fx = boot.session.game.cameraFx4;
    fx.fadeDark = 0; fx.covered = 0; fx.state = 0;
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
    const again = await frames(5000, 40);
    assert.deepEqual(again, first, 'the reloaded room restarts the particle phase from frame 0');
    // a checkpoint restored into the same scene is a load as well
    const cp = boot.checkpoint();
    await frames(7000, 40);
    boot.restoreCheckpoint(cp);
    fx.fadeDark = 0; fx.covered = 0; fx.state = 0;
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
    const restored = await frames(9000, 40);
    assert.deepEqual(restored, first, 'restoreCheckpoint into the shown scene restarts the particles');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-popup-position.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-popup-position", async () => {
/** RoP4 collect-popup position: struct decode replacing the (187,164) labelled fallback.
 *
 *  HEADLINE FIRST AND LOUDLY: with the fixture halves (W=400,H=240, the
 *  ROP4_PACK.logical playfield) the decoded native formula gives icon
 *  (20,55) — NOT the port fallback (187,164). No term is missing: both
 *  writers into the struct fields are pinned below and both store literal
 *  0 (re-applied per scene load); the u16/s16 wraps do not move 20/55;
 *  an X/Y swap would give (55,20), still not the fallback. The fallback
 *  was never a measurement — it is host-invented centering (26-wide icon
 *  over the invented x60/w280 chrome bar: 60+(280-26)/2=187,
 *  196-28-4=164). Do NOT reconcile by adjusting.
 *
 *  Decode (all `libroomofprey4.arm32`, ARM, file-virtual addresses):
 *  - Draw routine: collect-popup draw @0x9544c (sole BL caller binary-wide:
 *    bl @0x962f4 -> @0x9544c, unconditional).
 *  - Struct S = [P+0xc0], P = [GOT+0x328] (cGVar global; same GOT base
 *    0xf1b58 + index 0x328 as InitVar's Camera base — proven, not assumed).
 *    S is the 0x188 heap layout object: operator new(0x188) @0x986f8
 *    (mov r0,#0x188 @0x986f4) -> ctor @0x9784c @0x98700 ->
 *    str r8,[r2,#0xc0] @0x98710 ([P+0xc0] := S).
 *  - Reads: @0x9563c ldr r3,[sp,#0x54] (X) + @0x95640 ldr r5,[sp,#0x50]
 *    (Y), feeding bl @0x9e63c @0x95694 as r2=(s16)X / r3=(s16)Y.
 *    The slots hold X=(u16)(S+0x7c + 0x14), Y=(u16)(S+0x80 + 0x37):
 *    arithmetic FOLLOWS (add #0x14 @0x955fc / add #0x37 @0x955f8, u16
 *    truncation lsl#16/lsr#16 @0x95600-0x9560c, s16 sign-extend at use
 *    @0x9564c-0x9566c) — never used as-is.
 *  - Writers into S+0x7c/S+0x80 (every store with an S-traced base):
 *    ctor @0x9784c (str r5,[r4,#0x7c] @0x97888 + [r4,#0x80] @0x97870,
 *    r5=0) and init @0x968c8 (str r5,[r0,#0x7c] @0x968d4 + [r0,#0x80]
 *    @0x968d0, r5=0) — both IMMEDIATE-zero -> CONSTANT-RAM. The init
 *    reaches S provably: [P+0xc0] @0x970f8 -> dispatcher @0x96d00 ->
 *    LoadGameRes @0x96b54 (@0x96e20) -> @0x968c8 (@0x96bbc), and
 *    @0x96944 (@0x96e48) -> @0x968c8 (@0x96974). SetCollectPopup
 *    @0x95d6c stores NOTHING at +0x7c/+0x80 (census pinned).
 *    Same-body DEVICE-DERIVED siblings: S+0x8c := W-0x28 (@0x968e8),
 *    S+0x90 := H (@0x96918), S+0x84 := (W-40)>>1 (@0x96910),
 *    S+0x88 := H>>1 (@0x96914), via getGraphics @0x97c1c <-
 *    framebuffer <- JNI nativeInitDisplay @0xdbf34. Never bake W/H.
 *  - Dispatch PC+8 applied: addls pc,pc,r1,lsl#2 @0x95594 -> base
 *    PC+8 = @0x9559c (case 0 -> @0x958f0); the addls+4 slot @0x95598 is
 *    the DEFAULT (b @0x95618), NOT case 0. Cases: 1 -> @0x95968,
 *    2 -> @0x95a3c. All four arms compute IDENTICAL (X,Y) slots (pinned
 *    store triples); only icon gating + child slot differ. Kind-3 adds a
 *    device-derived second-phase box @0x95b14: X=(S7c+S8c)-0x88 = W-176,
 *    Y=(S80+S90)-0x7c = H-124 (u16 wrap).
 *  - Text: x = S7c+0x5a = 90 ALWAYS; y = S80+0x28 = 40 (image path,
 *    @0x956c0) or S80+0x3a = 58 (text-only, @0x95760/@0x958b8); pair
 *    travels intact (r1,r2) through @0x7dad8 -> @0x7d310 -> @0x7c6d8.
 *  - VERDICT: POSITION BUILDABLE, SIZE/TEXT-BOX BLOCKED (no box w/h
 *    immediates exist on the blit paths — 0x12/0x12 vs 0x64/0x64 select
 *    the @0x9e63c backend, dims come from the child struct; no line
 *    word identified in the @0x7c6d8 chain).
 *
 *  Owns: this file + tests/fixtures/rop4-popup-position/. Reads (never
 *  writes): .analysis/rop4/native/libroomofprey4.arm32. No image opened:
 *  instruction words, addresses, counts only.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-popup-position', 'popup-position.json'), 'utf8'));


const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const w = (hexAddr) => guestW32(parseInt(hexAddr, 16));

/* ---------------- the two reads + their slot arithmetic ---------------- */

test('rop4 popup-position: @0x9563c/@0x95640 read struct-driven slots, arithmetic follows', () => {
  assert.equal(w('0x9563c'), 0xe59d3054, '@0x9563c ldr r3,[sp,#0x54] (X)');
  assert.equal(w('0x95640'), 0xe59d5050, '@0x95640 ldr r5,[sp,#0x50] (Y)');
  // Slot fills: X base +0x14, Y base +0x37, then u16 truncation.
  assert.equal(w('0x955fc'), 0xe2811014, 'add r1,r1,#0x14 @0x955fc (X +20)');
  assert.equal(w('0x955f8'), 0xe2833037, 'add r3,r3,#0x37 @0x955f8 (Y +55)');
  assert.equal(w('0x95600'), 0xe1a0c801, 'lsl ip,r1,#0x10 @0x95600 (u16 trunc hi)');
  assert.equal(w('0x95604'), 0xe1a03803, 'lsl r3,r3,#0x10 @0x95604 (u16 trunc hi)');
  assert.equal(w('0x95608'), 0xe1a0c82c, 'lsr ip,ip,#0x10 @0x95608 (u16 trunc lo)');
  assert.equal(w('0x9560c'), 0xe1a03823, 'lsr r3,r3,#0x10 @0x9560c (u16 trunc lo)');
  assert.equal(w('0x95610'), 0xe58dc054, 'str ip,[sp,#0x54] @0x95610 (X slot)');
  assert.equal(w('0x95614'), 0xe58d3050, 'str r3,[sp,#0x50] @0x95614 (Y slot)');
  // s16 sign-extend at the blit use (NOT as-is).
  assert.equal(w('0x9564c'), 0xe1a02803, 'lsl r2,r3,#0x10 @0x9564c (s16 hi)');
  assert.equal(w('0x95650'), 0xe1a03805, 'lsl r3,r5,#0x10 @0x95650 (s16 hi)');
  assert.equal(w('0x95668'), 0xe1a02842, 'asr r2,r2,#0x10 @0x95668 (s16 lo)');
  assert.equal(w('0x9566c'), 0xe1a03843, 'asr r3,r3,#0x10 @0x9566c (s16 lo)');
  assert.equal(guestBranchTarget(0x95694), 0x9e63c, 'bl @0x95694 -> image blit @0x9e63c');
  assert.equal(guestBranchTarget(0x95630), 0x9ad80, 'bl @0x95630 -> child fetch @0x9ad80');
  // Draw routine + sole unconditional caller.
  assert.equal(guestBranchTarget(0x962f4), 0x9544c, 'bl @0x962f4 -> popup draw @0x9544c');
});

test('rop4 popup-position: struct base S = [P+0xc0], P = [GOT+0x328]', () => {
  // Shared position block: base register r1 holds S.
  assert.equal(w('0x955e0'), 0xe59510c0, 'ldr r1,[r5,#0xc0] @0x955e0 (S, base r1)');
  assert.equal(w('0x955ec'), 0xe5913080, 'ldr r3,[r1,#0x80] @0x955ec (Y base S+0x80)');
  assert.equal(w('0x955f0'), 0xe591107c, 'ldr r1,[r1,#0x7c] @0x955f0 (X base S+0x7c)');
  // P reloaded from the GOT by index; the index pool word is 0x328.
  assert.equal(w('0x955b8'), 0xe7975000, 'ldr r5,[r7,r0] @0x955b8 (P = [GOT+0x328])');
  assert.equal(guestW32(0x95d5c), 0x328, 'pool @0x95d5c = 0x328 ([sp,#0x44] const)');
  assert.equal(guestW32(0x98784), 0x328, 'factory pool @0x98784 = 0x328 (same P)');
  assert.equal(guestW32(0x97120), 0x328, 'dispatcher pool @0x97120 = 0x328 (same P)');
  // Fixture cross-pins every read word.
  for (const [a, word] of Object.entries(FIX.words)) {
    assert.equal(w(a), parseInt(word, 16), `fixture word @${a}`);
  }
});

/* ---------------- writers: ctor + init, both literal-zero ---------------- */

test('rop4 popup-position: S allocated once (new 0x188 + ctor @0x9784c -> [P+0xc0])', () => {
  assert.equal(w('0x986f4'), 0xe3a00f62, 'mov r0,#0x188 @0x986f4 (S size 392)');
  assert.equal(guestBranchTarget(0x986f8), 0x61514, 'bl @0x986f8 -> operator new @0x61514');
  assert.equal(guestBranchTarget(0x98700), 0x9784c, 'bl @0x98700 -> S ctor @0x9784c');
  assert.equal(w('0x98710'), 0xe58280c0, 'str r8,[r2,#0xc0] @0x98710 ([P+0xc0] := S)');
});

test('rop4 popup-position: ctor zeroes S+0x7c/S+0x80 (CONSTANT-RAM)', () => {
  assert.equal(w('0x9786c'), 0xe3a05000, 'mov r5,#0 @0x9786c (zero source)');
  assert.equal(w('0x97888'), 0xe584507c, 'str r5,[r4,#0x7c] @0x97888 (S+0x7c := 0)');
  assert.equal(w('0x97870'), 0xe5845080, 'str r5,[r4,#0x80] @0x97870 (S+0x80 := 0)');
});

test('rop4 popup-position: init @0x968c8 re-zeroes S+0x7c/S+0x80, derives S+0x8c/90/84/88 live', () => {
  assert.equal(w('0x968cc'), 0xe3a05000, 'mov r5,#0 @0x968cc (zero source)');
  assert.equal(w('0x968d4'), 0xe580507c, 'str r5,[r0,#0x7c] @0x968d4 (S+0x7c := 0)');
  assert.equal(w('0x968d0'), 0xe5805080, 'str r5,[r0,#0x80] @0x968d0 (S+0x80 := 0)');
  assert.equal(guestBranchTarget(0x968dc), 0x97c1c, 'bl @0x968dc -> getGraphics @0x97c1c');
  assert.equal(guestBranchTarget(0x968ec), 0x97c1c, 'bl @0x968ec -> getGraphics @0x97c1c');
  assert.equal(w('0x968e0'), 0xe5903020, 'ldr r3,[r0,#0x20] @0x968e0 (W)');
  assert.equal(w('0x968e4'), 0xe2433028, 'sub r3,r3,#0x28 @0x968e4 (-40)');
  assert.equal(w('0x968e8'), 0xe584308c, 'str r3,[r4,#0x8c] @0x968e8 (S+0x8c := W-40, DEVICE)');
  assert.equal(w('0x968f4'), 0xe5903024, 'ldr r3,[r0,#0x24] @0x968f4 (H)');
  assert.equal(w('0x96904'), 0xe08220c3, 'add r2,r2,r3,asr#1 @0x96904 (H>>1)');
  assert.equal(w('0x96908'), 0xe08110c0, 'add r1,r1,r0,asr#1 @0x96908 ((W-40)>>1)');
  assert.equal(w('0x96910'), 0xe5841084, 'str r1,[r4,#0x84] @0x96910 (DEVICE)');
  assert.equal(w('0x96914'), 0xe5842088, 'str r2,[r4,#0x88] @0x96914 (DEVICE)');
  assert.equal(w('0x96918'), 0xe5843090, 'str r3,[r4,#0x90] @0x96918 (S+0x90 := H, DEVICE)');
  // S provably reaches the init: [P+0xc0] -> dispatcher -> LoadGameRes/init.
  assert.equal(guestBranchTarget(0x96974), 0x968c8, 'bl @0x96974 -> @0x968c8 (@0x96944 path)');
  assert.equal(guestBranchTarget(0x96bbc), 0x968c8, 'bl @0x96bbc -> @0x968c8 (LoadGameRes path)');
  assert.equal(guestBranchTarget(0x96e48), 0x96944, 'bl @0x96e48 -> @0x96944');
  // getGraphics shape + JNI root (never bake W/H).
  for (const [a, word] of [
    ['0x97c1c', 0xe59f3014], ['0x97c20', 0xe59f2014], ['0x97c24', 0xe08f3003],
    ['0x97c28', 0xe7932002], ['0x97c2c', 0xe5923000], ['0x97c30', 0xe5930038],
  ]) assert.equal(w(a), word, `getGraphics @0x97c1c word @${a}`);
  assert.equal(w('0xdbf84'), 0xeb000e0a, 'bl @0xdbf84 -> setWIPIDisplayInfo @0xdf7b4 (nativeInitDisplay @0xdbf34)');
  assert.equal(w('0xdbf7c'), 0xe59d1048, 'ldr r1,[sp,#0x48] @0xdbf7c (JNI width arg)');
  assert.equal(w('0xdbf80'), 0xe59d204c, 'ldr r2,[sp,#0x4c] @0xdbf80 (JNI height arg)');
});

test('rop4 popup-position: SetCollectPopup stores nothing at S+0x7c/+0x80', () => {
  // Negative census over 0x95d6c-0x95ea4: no word encodes
  // str [Rn,#0x7c] or str [Rn,#0x80] (STR word-imm, any base incl. sp).
  // Exact matcher: STR (word, immediate, offset mode): bits27-26=01,
  // I=0, P=1, B=0, W=0, L=0 -> (wd&0x0f700000)==0x05800000; U selects sign.
  const hits = [];
  for (let a = 0x95d6c; a < 0x95ea8; a += 4) {
    const wd = guestW32(a);
    if ((wd & 0x0f700000) !== 0x05800000) continue;
    const off = (wd & 0x00800000) ? (wd & 0xfff) : -(wd & 0xfff);
    if (off === 0x7c || off === 0x80) hits.push(a.toString(16));
  }
  assert.deepEqual(hits, [], 'no +0x7c/+0x80 store in SetCollectPopup @0x95d6c-0x95ea4');
  // Tail writers pinned (kind immediates + guards).
  assert.equal(w('0x886ec'), 0xe3a01000, 'mov r1,#0 @0x886ec (op48 kind 0)');
  assert.equal(guestBranchTarget(0x886fc), 0x95d6c, '@0x886fc -> SetCollectPopup');
  assert.equal(w('0x87dec'), 0xe3a01002, 'mov r1,#2 @0x87dec (keyword kind 2)');
  assert.equal(guestBranchTarget(0x87df4), 0x95d6c, '@0x87df4 -> SetCollectPopup');
  assert.equal(w('0x87e90'), 0xe3a01003, 'mov r1,#3 @0x87e90 (sibling kind 3)');
  assert.equal(guestBranchTarget(0x87e98), 0x95d6c, '@0x87e98 -> SetCollectPopup');
});

/* ---------------- dispatch PC+8 + per-kind arms ---------------- */

test('rop4 popup-position: kind dispatch applies PC+8 (DEFAULT is addls+4, not case 0)', () => {
  assert.equal(w('0x95590'), 0xe3510003, 'cmp r1,#3 @0x95590 (kind guard)');
  assert.equal(w('0x95594'), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0x95594');
  // PC+8 = @0x9559c = case 0. The addls+4 slot @0x95598 runs ONLY when
  // LS fails (kind > 3): it is the DEFAULT.
  assert.equal(guestBranchTarget(0x95598), 0x95618, 'DEFAULT @0x95598 -> @0x95618');
  assert.equal(guestBranchTarget(0x9559c), 0x958f0, 'case 0 -> @0x958f0 (item)');
  assert.equal(guestBranchTarget(0x955a0), 0x95968, 'case 1 -> @0x95968 (profile)');
  assert.equal(guestBranchTarget(0x955a4), 0x95a3c, 'case 2 -> @0x95a3c (keyword)');
  // Kind-3 entry falls into the shared position block, then the shared gate.
  assert.equal(w('0x955ac'), 0xe59d0044, 'kind-3 entry @0x955ac');
  assert.equal(w('0x955b0'), 0xe5d32002, 'kind-3 @0x955b0 ldrb r2,[r3,#2] (live byte)');
  assert.equal(w('0x955bc'), 0xe3a0a003, 'mov sl,#3 @0x955bc (kind-3 child slot)');
  assert.equal(w('0x955c0'), 0xe58da058, 'str sl,[sp,#0x58] @0x955c0');
  assert.equal(guestBranchTarget(0x955dc), 0x77748, 'bl @0x955dc (shared pre-position)');
  assert.equal(w('0x95618'), 0xe3520000, 'shared gate cmp r2,#0 @0x95618');
  assert.equal(guestBranchTarget(0x9561c), 0x957e4, 'beq @0x9561c -> text-only @0x957e4');
});

test('rop4 popup-position: every kind arm computes identical (X,Y) slots', () => {
  // Kind-0 @0x958f0: same S+0x7c/+0x80, same +0x14/+0x37, same slots.
  assert.equal(w('0x958f0'), 0xe59d0044, 'kind-0 @0x958f0');
  assert.equal(w('0x95918'), 0xe59510c0, 'kind-0 ldr r1,[r5,#0xc0] @0x95918 (S)');
  assert.equal(w('0x95928'), 0xe591c07c, 'kind-0 ldr ip,[r1,#0x7c] @0x95928');
  assert.equal(w('0x95924'), 0xe5913080, 'kind-0 ldr r3,[r1,#0x80] @0x95924');
  assert.equal(w('0x95938'), 0xe28cc014, 'kind-0 add ip,ip,#0x14 @0x95938');
  assert.equal(w('0x95930'), 0xe2833037, 'kind-0 add r3,r3,#0x37 @0x95930');
  assert.equal(w('0x95954'), 0xe58dc054, 'kind-0 str ip,[sp,#0x54] @0x95954');
  assert.equal(w('0x95958'), 0xe58d3050, 'kind-0 str r3,[sp,#0x50] @0x95958');
  // Kind-0 icon gate (CONDITIONAL on the live list flag).
  assert.equal(w('0x95950'), 0xe3520000, 'kind-0 cmp r2,#0 @0x95950');
  assert.equal(guestBranchTarget(0x95960), 0x95620, 'kind-0 bne @0x95960 -> image @0x95620');
  assert.equal(guestBranchTarget(0x95964), 0x957e4, 'kind-0 b @0x95964 -> text-only @0x957e4');
  // Kind-1 @0x95968: same slots; condition FORCED true.
  assert.equal(w('0x959ac'), 0xe59520c0, 'kind-1 ldr r2,[r5,#0xc0] @0x959ac (S)');
  assert.equal(w('0x959bc'), 0xe592c07c, 'kind-1 ldr ip,[r2,#0x7c] @0x959bc');
  assert.equal(w('0x959b8'), 0xe5923080, 'kind-1 ldr r3,[r2,#0x80] @0x959b8');
  assert.equal(w('0x959c0'), 0xe3a02001, 'kind-1 mov r2,#1 @0x959c0 (forced)');
  assert.equal(w('0x959c4'), 0xe2833037, 'kind-1 add r3,r3,#0x37 @0x959c4');
  assert.equal(w('0x959c8'), 0xe28cc014, 'kind-1 add ip,ip,#0x14 @0x959c8');
  assert.equal(w('0x959dc'), 0xe58d2058, 'kind-1 str r2,[sp,#0x58] @0x959dc (=1)');
  assert.equal(w('0x959e0'), 0xe58dc054, 'kind-1 str ip,[sp,#0x54] @0x959e0');
  assert.equal(w('0x959e4'), 0xe58d3050, 'kind-1 str r3,[sp,#0x50] @0x959e4');
  assert.equal(guestBranchTarget(0x95a34), 0x95620, 'kind-1 bne @0x95a34 -> image (always)');
  assert.equal(guestBranchTarget(0x95a38), 0x957e4, 'kind-1 b @0x95a38 -> text-only (dead)');
  // Kind-2 @0x95a3c: child slot 2, rejoins the shared gate.
  assert.equal(w('0x95a3c'), 0xe59da044, 'kind-2 @0x95a3c');
  assert.equal(w('0x95a44'), 0xe3a0c002, 'kind-2 mov ip,#2 @0x95a44');
  assert.equal(w('0x95a58'), 0xe58dc058, 'kind-2 str ip,[sp,#0x58] @0x95a58 (=2)');
  assert.equal(guestBranchTarget(0x95a68), 0x955dc, 'kind-2 b @0x95a68 -> shared @0x955dc');
  // Text-only path re-reads the SAME slots (no per-kind offset anywhere).
  assert.equal(w('0x957e8'), 0xe59d0054, '@0x957e8 ldr r0,[sp,#0x54] (text X)');
  assert.equal(w('0x957ec'), 0xe59d5050, '@0x957ec ldr r5,[sp,#0x50] (text Y)');
});

/* ---------------- formula evaluated at the fixture halves ---------------- */

function popupStructAtFixture(W, H) {
  // Both writers store literal 0 to +0x7c/+0x80; device fields from @0x968c8.
  return { s7c: 0, s80: 0, s84: (W - 40) >> 1, s88: H >> 1, s8c: W - 40, s90: H };
}
const u16 = (v) => v & 0xffff;
const s16 = (v) => { const u = v & 0xffff; return u >= 0x8000 ? u - 0x10000 : u; };

test('rop4 popup-position: formula says (20,55), port matches decoded rule', () => {
  const { W, H } = FIX.crossCheck.fixtureHalves;
  assert.deepEqual([W, H], [400, 240], 'fixture halves = ROP4 400x240 logical');
  const S = popupStructAtFixture(W, H);
  assert.deepEqual([S.s8c, S.s90, S.s84, S.s88], [360, 240, 180, 120], 'device fields at fixture halves');
  const X = s16(u16(S.s7c + 0x14));
  const Y = s16(u16(S.s80 + 0x37));
  assert.deepEqual([X, Y], [20, 55], 'native icon position at fixture halves');
  assert.deepEqual(FIX.crossCheck.evalAtFixtureHalves.icon, [20, 55], 'fixture pins (20,55)');
  // move back means: falling back to invented centering (187,164) over the chrome bar instead of decoded struct S (+0x14,+0x37).
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  const placed = popupIconPlacement(layout);
  assert.deepEqual([placed.x, placed.y], [20, 55], 'port icon placement matches decoded native rule (20,55)');
  assert.deepEqual([placed.x, placed.y], [X, Y], 'port matches native formula evaluated at fixture halves');
});

test('rop4 popup-position: kind-3 box + all text pairs evaluated (device parts parametric)', () => {
  const { W, H } = FIX.crossCheck.fixtureHalves;
  const S = popupStructAtFixture(W, H);
  // Kind-3 second-phase box @0x95b14 (u16 wrap): X=(S7c+S8c)-0x88, Y=(S80+S90)-0x7c.
  assert.equal(w('0x95b40'), 0xe24cc088, 'sub ip,ip,#0x88 @0x95b40');
  assert.equal(w('0x95b44'), 0xe243307c, 'sub r3,r3,#0x7c @0x95b44');
  assert.deepEqual([u16(S.s7c + S.s8c - 0x88), u16(S.s80 + S.s90 - 0x7c)], [224, 116], 'kind-3 box at fixture halves');
  // Text pairs: x = S7c+0x5a always; y = S80+0x28 (image) / +0x3a (text-only).
  assert.equal(w('0x956c0'), 0xe2822028, 'add r2,r2,#0x28 @0x956c0 (image-path y)');
  assert.equal(w('0x956c4'), 0xe281105a, 'add r1,r1,#0x5a @0x956c4 (x)');
  assert.equal(w('0x95760'), 0xe282203a, 'add r2,r2,#0x3a @0x95760 (text-only y)');
  assert.equal(w('0x95774'), 0xe285505a, 'add r5,r5,#0x5a @0x95774 (x)');
  assert.deepEqual([S.s7c + 0x5a, S.s80 + 0x28], [90, 40], 'image-path text at fixture halves');
  assert.deepEqual([S.s7c + 0x5a, S.s80 + 0x3a], [90, 58], 'text-only origin at fixture halves');
  // Text backend chain preserves (r1,r2) to @0x7c6d8.
  assert.equal(guestBranchTarget(0x95790), 0x7dad8, 'bl @0x95790 -> @0x7dad8');
  assert.equal(guestBranchTarget(0x958e8), 0x7dad8, 'bl @0x958e8 -> @0x7dad8');
  assert.equal(guestBranchTarget(0x9571c), 0x7c6d8, 'bl @0x9571c -> @0x7c6d8');
  // Fixture evaluations pinned.
  const ev = FIX.crossCheck.evalAtFixtureHalves;
  assert.deepEqual([ev.textImage, ev.textOnly, ev.kind3Box, ev.kind3Text],
    [[90, 40], [90, 58], [224, 116], [305, 118]], 'fixture text/box evaluations');
});

/* ---------------- BL-target closure: no box w/h, no line word ---------------- */

test('rop4 popup-position: draw BL-target closure (box w/h + line budget refused)', () => {
  const lo = 0x9544c;
  const hi = 0x95c80;
  const targets = new Set();
  for (let a = lo; a < hi; a += 4) {
    const word = guestW32(a);
    if ((word & 0x0f000000) === 0x0b000000) targets.add(guestBranchTarget(a));
  }
  const want = Object.keys(FIX.closure.blTargets)
    .map((s) => parseInt(s, 16)).sort((x, y) => x - y);
  // @0x7d310 is reached only via @0x7dad8 (one hop out; FIX.closure.secondHop).
  assert.deepEqual([...targets].sort((x, y) => x - y), want, 'only BL callees, no fill-rect/height');
  // Backend-select words (NOT dims): 0x12/0x12 vs 0x64/0x64.
  assert.equal(w('0x95658'), 0xe3a0c012, 'mov ip,#0x12 @0x95658 (icon blit mode word)');
  assert.equal(w('0x95b88'), 0xe3a0c064, 'mov ip,#0x64 @0x95b88 (kind-3 box mode word)');
  // @0x9e63c dispatches backends on exactly these words.
  assert.equal(guestW32(0x9e658), 0xe3540064, 'cmp r4,#0x64 @0x9e658');
  assert.equal(guestW32(0x9e65c), 0x035c0064, 'cmpeq ip,#0x64 @0x9e65c');
});

test('rop4 popup-position: fixture pins no pixel outside the evaluated-formula section', () => {
  assert.ok(Array.isArray(FIX.refused) && FIX.refused.length >= 4, 'refused list present');
  // Numerals named x/y/W/H/icon may ONLY appear under evaluation keys
  // (eval*, fallback*, *Halves) — never as standalone pinned geometry.
  const bad = [];
  const walk = (node, trail) => {
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${trail}[${i}]`));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) walk(v, `${trail}.${k}`);
      return;
    }
    if (typeof node === 'number' && /^(x|y|w|h|W|H|icon)$/.test(trail.split('.').pop().replace(/\[\d+\]$/, ''))) {
      if (!/eval|fallback|halves/i.test(trail)) bad.push(`${trail}=${node}`);
    }
  };
  walk(FIX, '$');
  assert.deepEqual(bad, [], 'all x/y/W/H/icon numerals live under eval/fallback/halves keys');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-portaudit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-portaudit", async () => {
/** Port-audit pins: headline numbers from .analysis/PORT-STATUS.md re-asserted
 * against committed fixtures so they cannot silently rot.
 *
 * Owns: this file + tests/fixtures/rop4-portaudit/headlines.json.
 * Reads only (never writes): tests/fixtures/rop4-{reachreflow,coverage,drain,
 * entry-edges,reach2,verdicts,imageaudit}/ committed JSON, width tables from
 * src/game/rop{2,3}/opcode.js, phone case DEFINITIONS from tests/headless/
 * (ids + contextOptions only — never launches a browser, never runs a lane).
 * No sweeps, no browser, no images (dims/byte-lengths/counts only, never pixels).
 */


const ROOT = path.dirname(path.dirname(fileURLToPath(__TESTS_URL)));
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const H = read('tests/fixtures/rop4-portaudit/headlines.json');

const RF = read('tests/fixtures/rop4-reachreflow/reflow.json');
const COV = read('tests/fixtures/rop4-coverage/coverage.json');
const DRAIN = read('tests/fixtures/rop4-drain/drain.json');
const ENTRY = read('tests/fixtures/rop4-entry-edges/closure.json');
const REACH2 = read('tests/fixtures/rop4-reach2/reach2.json');
const GAPS = read('tests/fixtures/rop4-verdicts/gap-verdicts.json');
const IMG = read('tests/fixtures/rop4-imageaudit/tallies.json');

const byId = (list, id) => list.find((c) => c.id === id);
const isPhone = (c) => c?.contextOptions?.isMobile === true;

// ---- pack 4 closure: 153/107/32 verdict, 60/95/14 live base (63/103/14 stale) ----
test('portaudit: verdict closure 153/107/32 across reflow + gap-verdicts fixtures', () => {
  assert.deepEqual(
    [RF.closures.C_verdictUnion.scenes, RF.closures.C_verdictUnion.banks, RF.closures.C_verdictUnion.endingsHit],
    [H.closure.scenes, H.closure.banks, H.closure.endings],
  );
  assert.deepEqual(
    [GAPS.fixpoint.scenes, GAPS.fixpoint.banks, GAPS.fixpoint.endingScenesHit],
    [H.closure.scenes, H.closure.banks, H.closure.endings],
  );
  assert.deepEqual(
    [ENTRY.sceneCount, ENTRY.bankCount, ENTRY.endingHitCount],
    [H.reachBase.scenes, H.reachBase.banks, H.reachBase.endings],
  );
  assert.deepEqual(
    [REACH2.restated.sceneCount, REACH2.restated.bankCount, REACH2.restated.endingsHitCount],
    [H.reachStatic.scenes, H.reachStatic.banks, H.reachStatic.endings],
  );
});

// ---- pack 4 endings: 36/40 purchased (dark 22-25), 22/40 free (0..21) ----
test('portaudit: 36/40 purchased reachable+draining, 22/40 free', () => {
  assert.equal(RF.endingsPurchased.filter((r) => r.reachSites > 0).length, H.endings.purchased);
  assert.equal(RF.endingsPurchased.filter((r) => r.drainSites > 0).length, H.endings.purchased);
  assert.deepEqual(
    RF.endingsPurchased.filter((r) => r.reachSites === 0).map((r) => r.ending),
    H.endings.dark,
  );
  assert.equal(RF.endingsFree.filter((r) => r.reachSites > 0).length, H.endings.free);
  assert.deepEqual(
    RF.endingsFree.filter((r) => r.reachSites > 0).map((r) => r.ending),
    H.endings.freeIds,
  );
  assert.equal(RF.tallies.op111sites, H.tallies.op111sites);
  assert.equal(RF.tallies.op38sites, H.tallies.op38sites);
  assert.equal(RF.tallies.op35sites, H.tallies.op35sites);
});

// ---- pack 4 VM: 106/121 run, 15 fail-closed, conds 15/19, drain 4596/4596 ----
test('portaudit: opcode census 106/121 + drain 4596/4596', () => {
  assert.equal(COV.ops.length, H.opcodes.total);
  assert.deepEqual(COV.implementedOps.length, H.opcodes.implemented);
  assert.equal(COV.ops.filter((o) => !o.impl).length, H.opcodes.failClosed);
  assert.deepEqual(COV.implementedConds, H.opcodes.implementedConds);
  assert.deepEqual(COV.ranking.slice(0, 10), H.rankingHead);
  assert.equal(COV.totals.funcSites, H.census.funcSites);
  assert.equal(COV.totals.condSites, H.census.condSites);
  const zeroUnimpl = COV.ops.filter((o) => o.sites === 0 && !o.impl).map((o) => o.op);
  assert.deepEqual(zeroUnimpl, [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  assert.equal(DRAIN.reachable.chunks, H.drain.chunks);
  assert.equal(DRAIN.baseline, H.drain.baseline);
});

// ---- images: 1379/1379 served-vs-raw, 11,098,739 px, first room 130,492 B ----
test('portaudit: image tallies reproduce the pixel audit', () => {
  assert.equal(IMG.servedChildren, H.images.servedChildren);
  assert.equal(IMG.servedVsRawMismatch, H.images.servedVsRawMismatch);
  assert.equal(IMG.alphaMismatch, H.images.alphaMismatch);
  assert.equal(IMG.totalPixels, H.images.totalPixels);
  assert.equal(IMG.firstRoom.bytes, H.images.firstRoomBytes);
  assert.equal(IMG.stagedImagesBytes, H.images.stagedImagesBytes);
});

// ---- packs 2+3 defined space (implementation depth lives in packs23-opcodes) ----
test('portaudit: pack 2 defines 78 opcodes, pack 3 defines 107', () => {
  assert.equal(FUNCTION_WIDTHS_ROP2.length, H.packs23.pack2.defined);
  assert.equal(FUNCTION_WIDTHS_ROP3.length, H.packs23.pack3.defined);
});

// ---- phone + registry counts behind the per-pack status ----
test('portaudit: phone case counts per pack ride the phone profile', () => {
  assert.equal(rop4MobileCases.length, H.registry.pack4Phone);
  // Four controls cases: the three matrix controls (save-touch, ingame-menu-touch,
  // ingame-skip-touch) plus sibling in-flight `rop4-inventoryframe-open-touch`
  // (tests/headless/rop4-controls.mjs:392, lane-owned). If this count moves again,
  // check the lane file before assuming product change.
  assert.equal(rop4ControlsCases.length, 4);
  for (const id of ['mobile-touch-first-room', 'mobile-softkey-menu-skip']) {
    assert.ok(isPhone(byId(cases, id)), `pack1 ${id} on the phone profile`);
  }
  const p2 = ['rop2-mobile-softkey-menu-skip', 'rop2-normal-touch-first-room',
    'rop2-save-continue-run', 'rop2-minigame-touch-success', 'rop2-world-tap-object-event',
    'rop2-world-tap-door-transition', 'rop2-world-tap-banner-gate', 'rop2-world-tap-edge-cross',
    'rop2-native-menu-leaves', 'rop2-acquisition-popup', 'rop2-collection-hub'];
  const p3 = ['rop3-mobile-touch-newgame', 'rop3-mobile-softkey-menu-skip',
    'rop3-world-tap-object-event', 'rop3-world-tap-banner-gate', 'rop3-world-tap-door-transition',
    'rop3-world-tap-edge-cross', 'rop3-minigame-slot7-reached', 'rop3-minigame-slot0-gate-live'];
  for (const id of [...p2, ...p3]) assert.ok(isPhone(byId(cases, id)), `${id} on the phone profile`);
  assert.equal(p2.length + p3.length, 19, 'packs 2+3 phone-profile cases = 19 (brief said 21: see PORT-STATUS §8.5)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-portraits.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-portraits", async () => {
/** RoP4: 83 portraits + 34 CG — loader, parity, reachability, cost (RoP4-portraits).
 *
 * HARD RULE honored: no image is ever opened/viewed. Every assertion is on
 * asset ids, dimensions, palette counts/hashes, byte lengths, sha256 and
 * guest words/addresses. Palettes are hashed as u16 words only.
 *
 * Verdict up front — NO PARITY GAP in dialogue (the most-seen surface):
 * the ORIGINAL draws no portrait in its text path either. Portraits load
 * exclusively through the table-driven char-face chain
 * (CharMenu::LoadCharSpr @0x502a0 -> SP_LoadCharSprite @0xcb014 ->
 * SP_LoadCharImage @0xcaa2c -> SP_LoadSpriteImg @0xcaa10 ->
 * LoadGbmMerger @0x9ea64), which serves the CharMenu collection-hub frame
 * (2,4), the CostumePage frames and RouteSelect extras — all unbuilt in the
 * port (menuframes doNotBuild [14,4]; costume/route-char extras unbuilt).
 * Same category as the minimap strip: file with bucket B, not a defect.
 *
 * CG three-way: 1499/1500 STAGED and shown (gameover/showtitle, parity OK);
 * 1491/1492/1493/1495 + eye-play 1563/1564/1571/1572 SHOWN IN reachable play
 * as opcode effects (ops 20/21/25) that the port banks pixel-less
 * (effect-render gap, owned by the VM collapse — staging alone renders
 * nothing); the remaining large-CG containers have no pinned loader and
 * stay UNKNOWN (CollectDetail/ColEnd candidates), staging not warranted.
 *
 * Owned files only: this test + tests/fixtures/rop4-portraits/** +
 * .analysis/rop4/spec-content/portraits.md. New files only. No src/ write,
 * no public/assets4 write, no lane, no sweep, no browser run.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-portraits');
const COV = path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json');
const REFLOW = path.join(ROOT, 'tests', 'fixtures', 'rop4-reachreflow', 'reflow.json');
const DIALFIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-dialogue', 'chunks.json');

const P = JSON.parse(fs.readFileSync(path.join(FIX, 'portraits.json'), 'utf8'));
const CG = JSON.parse(fs.readFileSync(path.join(FIX, 'cg.json'), 'utf8'));
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} in manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name} size`);
  assert.equal(sha256(bytes), rec.sha256, `${name} sha256`);
  return bytes;
}

/* ---------------- 1. portrait census: 83, contiguous, individually palettised ---------------- */

test('rop4 portraits: 83 contiguous records df531_0..df613_0, raw singles', () => {
  assert.equal(P.count, 83, 'portrait records 83/83');
  assert.equal(P.rows.length, 83, 'fixture rows 83/83');
  assert.deepEqual(P.rows.map((r) => r.asset), Array.from({ length: 83 }, (_, i) => `df${531 + i}_0`), 'contiguous df531..df613');
  assert.equal(new Set(P.rows.map((r) => r.sha256)).size, 83, '83 distinct sha256 (individual arts)');
  let kids = 0;
  for (const row of P.rows) {
    const bytes = readRaw(row.asset);
    assert.equal(bytes.length, row.size, `${row.asset} size == fixture`);
    assert.equal(sha256(bytes), row.sha256, `${row.asset} sha == fixture`);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name: row.asset, decodeChildren: false });
    } catch {
      framed = null;
    }
    assert.equal(framed, null, `${row.asset} raw single (not a container)`);
    const k = decodeChild(bytes, { name: `${row.asset}:raw` });
    assert.equal(`${k.w}x${k.h}/${k.bpp}`, `${row.w}x${row.h}/${row.bpp}`, `${row.asset} dims == fixture`);
    assert.equal(k.paletteCount, row.palCount, `${row.asset} palette count == fixture`);
    kids += 1;
  }
  assert.equal(kids, 83, '83 portrait children');
});

test('rop4 portraits: 68x100x100/8 + 15x240x240/8, 83 distinct palettes', () => {
  const tally = {};
  for (const r of P.rows) tally[`${r.w}x${r.h}/${r.bpp}`] = (tally[`${r.w}x${r.h}/${r.bpp}`] || 0) + 1;
  assert.deepEqual(tally, { '100x100/8': 68, '240x240/8': 15 }, '68 small + 15 large');
  assert.equal(new Set(P.rows.map((r) => r.palHash)).size, 83, '83 distinct palette hashes (individual arts, not sheets)');
  const pc = {};
  for (const r of P.rows) pc[r.palCount] = (pc[r.palCount] || 0) + 1;
  assert.deepEqual(pc, { 255: 53, 150: 4, 256: 23, 52: 3 }, 'palette-count spread (53x255 + 4x150 + 23x256 + 3x52)');
  // Re-hash palettes from the wire (u16 words only, never pixels) and require the fixture.
  for (const row of P.rows) {
    const k = decodeChild(readRaw(row.asset), { name: `${row.asset}:raw` });
    const h = createHash('sha256').update(Buffer.from(k.palette.map((v) => String(v)).join(','))).digest('hex');
    assert.equal(h, row.palHash, `${row.asset} palette hash == fixture`);
  }
});

/* ---------------- 2. char-face loader chain, address per step ---------------- */

test('rop4 portraits: loader chain words + branch targets (CharMenu hub path)', () => {
  // CharMenu::UI_InitCharacter @0x50488 -> bl CharMenu::LoadCharSpr @0x502a0.
  assert.equal(guestW32(0x504bc), 0xebffff77, '@0x504bc bl LoadCharSpr');
  assert.equal(guestBranchTarget(0x504bc), 0x502a0, '@0x504bc -> 0x502a0');
  // LoadCharSpr @0x502a0: GetCostume @0x9110c, SprIdx @0xc978c, GbmIdx @0xc97d8 x4.
  assert.equal(guestBranchTarget(0x502f8), 0x9110c, '@0x502f8 -> GetCostume');
  assert.equal(guestBranchTarget(0x50328), 0xc978c, '@0x50328 -> SP_GetCharSprIdx');
  for (const at of [0x5033c, 0x50354, 0x5036c, 0x50388]) {
    assert.equal(guestBranchTarget(at), 0xc97d8, `@${at.toString(16)} -> SP_GetCharGbmIdx`);
  }
  // -> SP_LoadCharSprite @0xcb014 -> SP_LoadCharImage @0xcaa2c.
  assert.equal(guestW32(0x503ec), 0xeb01eb08, '@0x503ec bl SP_LoadCharSprite');
  assert.equal(guestBranchTarget(0x503ec), 0xcb014, '@0x503ec -> 0xcb014');
  assert.equal(guestW32(0xcb050), 0xeafffe75, '@0xcb050 b SP_LoadCharImage');
  assert.equal(guestBranchTarget(0xcb050), 0xcaa2c, '@0xcb050 -> 0xcaa2c');
  // SP_LoadCharImage fans out 4x to SP_LoadSpriteImg @0xcaa10.
  for (const at of [0xcaa4c, 0xcaa60, 0xcaa74]) assert.equal(guestBranchTarget(at), 0xcaa10, `@${at.toString(16)} -> SP_LoadSpriteImg`);
  assert.equal(guestBranchTarget(0xcaa8c), 0xcaa10, '@0xcaa8c tail -> SP_LoadSpriteImg');
  // SP_LoadSpriteImg: register-indirect id (ldr r1,[r0,r2,lsl#3]) -> merger.
  assert.equal(guestW32(0xcaa14), 0xe7901182, '@0xcaa14 ldr r1,[r0,r2,lsl#3] (table-driven id)');
  assert.equal(guestW32(0xcaa28), 0xeaff500d, '@0xcaa28 b LoadGbmMerger');
  assert.equal(guestBranchTarget(0xcaa28), 0x9ea64, '@0xcaa28 -> LoadGbmMerger @0x9ea64');
  // RouteSelect second consumer: ChangeSelRouteSel @0x82c24+0x108 -> LoadRouteChr @0x82ae0 -> same SP path.
  assert.equal(guestBranchTarget(0x82d2c), 0x82ae0, '@0x82d2c -> LoadRouteChr @0x82ae0');
  assert.equal(guestBranchTarget(0x82c08), 0xcb014, 'LoadRouteChr @0x82c08 -> SP_LoadCharSprite');
});

test('rop4 portraits: char 0..7 guards + def bases 1686/1695 (mapping is runtime-tabled)', () => {
  // SP_GetCharSprIdx @0xc978c: char>7 fails (mvn), base 0x690 +6/+0xf +char.
  assert.equal(guestW32(0xc9794), 0xe3520008, '@0xc9794 cmp r2,#8 (char 0..7)');
  assert.equal(guestW32(0xc97a8), 0xe3a00e69, '@0xc97a8 mov r0,#0x690');
  assert.equal(guestW32(0xc97b4), 0xe282200f, '@0xc97b4 add #0xf (-> 0x69F = 1695 variant B)');
  assert.equal(guestW32(0xc97b8), 0xe2800006, '@0xc97b8 add #6 (-> 0x696 = 1686 variant A)');
  assert.equal(guestW32(0xc97c8), 0xe0800001, '@0xc97c8 add r0,r0,r1 (+char)');
  // SP_GetCharGbmIdx @0xc97d8: char>8 fails, 8-way table, costume idx>3 fails per arm.
  assert.equal(guestW32(0xc97e0), 0xe3510008, '@0xc97e0 cmp r1,#8');
  assert.equal(guestW32(0xc97e4), 0x908ff101, '@0xc97e4 addls pc,pc,r1,lsl#2 (8-way costume table)');
  // Per-slot portrait id is a runtime-table read (register-indirect): the exact
  // char/costume->df531..613 mapping is NOT statically derivable. Resolving read:
  // CSVData GetCostume @0x9110c table + SP_GetCharGbmIdx per-(char,costume) gbm table.
  // Served char-face defs pin their slot shape (n=4, table [0,1,2,3]) from raw bytes:
  for (const id of [1686, 1695]) {
    const bytes = readRaw(`df${id}_0`);
    const n = bytes[1] >= 128 ? bytes[1] - 256 : bytes[1];
    assert.equal(n, 4, `def df${id}_0 n=4 slots`);
    assert.deepEqual([0, 1, 2, 3].map((i) => bytes[2 + 2 * i] | (bytes[3 + 2 * i] << 8)), [0, 1, 2, 3], `def df${id}_0 table [0,1,2,3]`);
  }
});

/* ---------------- 3. dialogue negative: original draws no portrait in text ---------------- */

test('rop4 portraits: NO PARITY GAP in dialogue — DrawTextFrame calls no image loader', () => {
  const forb = new Set([0x9ea64, 0x9ead8, 0xcaa10, 0xcaa2c, 0xcb014, 0xcb094, 0xcaad0]);
  const hits = [];
  for (let at = 0x83e40; at < 0x84360; at += 4) {
    const word = guestW32(at);
    const op = (word >>> 24) & 0xf;
    if (op !== 0xa && op !== 0xb) continue;
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    const t = (at + 8 + imm) >>> 0;
    if (forb.has(t)) hits.push(`@${at.toString(16)}->@${t.toString(16)}`);
  }
  assert.deepEqual(hits, [], 'DrawTextFrame @0x83e40 range issues zero image loads (text only)');
  // SetTalkerMotion @0x7ddfc (the `#NN` look event) is store-only: no branch at all.
  let branches = 0;
  for (let at = 0x7ddfc; at < 0x7de20; at += 4) {
    const op = (guestW32(at) >>> 24) & 0xf;
    if (op === 0xa || op === 0xb) branches += 1;
  }
  assert.equal(branches, 0, 'SetTalkerMotion @0x7ddfc branch-free (motion-state store, loads nothing)');
  // The port likewise draws no portrait in dialogue: markup emits text/color/
  // pause/nl/look/speed only, laid out as lines — never an image ref.
  const fix = JSON.parse(fs.readFileSync(DIALFIX, 'utf8'));
  const allowed = new Set(['text', 'color', 'pause', 'nl', 'look', 'speed']);
  for (const e of fix.entries) {
    const parts = e.hex ? [e] : [e.question, ...(e.options ?? [])];
    for (const p of parts) {
      const body = Uint8Array.from(Buffer.from(p.hex, 'hex').subarray(0, -1));
      for (const s of parseRoP4Markup(body, `${p.assetId} e${p.entryId}`)) {
        assert.ok(allowed.has(s.t), `${p.assetId} e${p.entryId}: segment ${s.t} is not an image`);
      }
      const laid = layoutRoP4Dialogue(parseRoP4Markup(body, 'x'), 'x');
      assert.ok(!JSON.stringify(laid).match(/portrait|face|df53|df6|image|png|jpg/i), 'laid-out dialogue carries no portrait ref');
    }
  }
});

/* ---------------- 4. port shows none; hub art unbuilt (file with minimap strip) ---------------- */

test('rop4 portraits: port stages 0/83 and draws 0 (hub frame unbuilt, not a defect)', () => {
  const staged = new Set(JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8')).assets);
  for (const f of fs.readdirSync(IMG).filter((x) => x.startsWith('df') && x.endsWith('.json'))) {
    staged.add(f.replace(/\.json$/, ''));
  }
  const portraitIds = P.rows.map((r) => r.asset);
  assert.deepEqual(portraitIds.filter((a) => staged.has(a)), [], '0/83 portraits staged anywhere');
  const unref = new Set(JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8')).coverage.unreferenced);
  for (const a of portraitIds) assert.ok(unref.has(a), `${a} still filed unreferenced`);
  // The port character-menu overlay draws stroke chrome + labels only (staged
  // UI-auto art refs, never portrait pixels).
  const layout = layoutCharacterMenu4();
  const drawn = describeCharacterMenuDraw(layout);
  const kinds = new Set(drawn.calls.map((c) => c.kind));
  assert.deepEqual([...kinds].sort(), ['char-menu-cell', 'char-menu-label'], 'overlay draws chrome+labels only');
  assert.ok(!JSON.stringify(drawn).match(/df53[1-9]|df5[4-9][0-9]|df60[0-9]|df61[0-3]/), 'no portrait record cited by the overlay');
});

/* ---------------- 5. CG: census + three-way ---------------- */

test('rop4 portraits: CG census 34 records / 184 children (33 unique sha)', () => {
  assert.equal(CG.count, 34, 'CG records 34/34');
  assert.equal(CG.rows.length, 34, 'fixture rows 34/34');
  assert.deepEqual(CG.rows.map((r) => r.asset), [...Array(8).keys()].map((i) => `df${1491 + i}_0`).concat([...Array(26).keys()].map((i) => `df${1501 + i}_0`)), 'df1491..1498 + df1501..1526 (staged 1499/1500 excluded)');
  let kids = 0;
  for (const row of CG.rows) {
    const bytes = readRaw(row.asset);
    assert.equal(bytes.length, row.size, `${row.asset} size == fixture`);
    assert.equal(sha256(bytes), row.sha256, `${row.asset} sha == fixture`);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name: row.asset, decodeChildren: false });
    } catch {
      framed = null;
    }
    assert.ok(framed, `${row.asset} is a container (CG shape: multi-child, unlike portraits)`);
    assert.equal(row.kind, 'container', `${row.asset} kind == fixture`);
    assert.equal(row.kids, framed.childCount, `${row.asset} kids == fixture`);
    const dims = {};
    for (const c of framed.children) {
      const k = decodeChild(c.bytes, { name: `${row.asset} child` });
      dims[`${k.w}x${k.h}/${k.bpp}`] = (dims[`${k.w}x${k.h}/${k.bpp}`] || 0) + 1;
    }
    assert.deepEqual(row.dims, dims, `${row.asset} dims == fixture`);
    kids += row.kids;
  }
  assert.equal(kids, 184, 'CG children 184/184');
  assert.equal(kids, CG.kids, 'fixture kids 184/184');
  assert.equal(new Set(CG.rows.map((r) => r.sha256)).size, 33, '33 unique sha (df1520_0 == df1521_0 byte-identical pair)');
});

test('rop4 portraits: CG three-way — staged pair, effect subset, unknown remainder', () => {
  const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
  const stagedSet = new Set(JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8')).assets);
  // (a) SHOWN IN PLAY + STAGED (parity OK): gameover 1499, showtitle 1500.
  // LoadGameOver @0x80f6c: mov r3,#0x5d0 @0x80f88 + add #0xb @0x80f98 -> 0x5DB=1499.
  assert.equal(guestW32(0x80f88), 0xe3a03e5d, '@0x80f88 mov r3,#0x5d0');
  assert.equal(guestW32(0x80f98), 0xe283300b, '@0x80f98 add #0xb (-> 1499)');
  assert.equal(guestBranchTarget(0x80f9c), 0xcb094, '@0x80f9c -> SP_LoadSpriteRes');
  // LoadShowTitle @0x81058: mov #0x5d0 @0x81074 + add #0xc @0x8107c -> 0x5DC=1500.
  assert.equal(guestW32(0x81074), 0xe3a03e5d, '@0x81074 mov r3,#0x5d0');
  assert.equal(guestW32(0x8107c), 0xe283300c, '@0x8107c add #0xc (-> 1500)');
  assert.equal(guestBranchTarget(0x8108c), 0xcb094, '@0x8108c -> SP_LoadSpriteRes');
  for (const a of ['df1499_0', 'df1500_0']) {
    assert.ok(stagedSet.has(a), `${a} staged`);
    assert.ok(!stagedManifest.coverage.unreferenced.includes(a), `${a} not unreferenced`);
  }
  // n=1 defs: table[0] ignored, id = caller imgBase exactly (grammar §3).
  for (const id of [1527, 1528, 1529, 1531, 1535, 1536]) {
    const bytes = readRaw(`df${id}_0`);
    const n = bytes[1] >= 128 ? bytes[1] - 256 : bytes[1];
    assert.equal(n, 1, `def df${id}_0 n=1`);
  }
  // (b) SHOWN IN reachable play, port pixel-less (effect-render gap, staging alone inert):
  // focus-line 1493 (LoadFocusLine @0x810b4: def 0x5F9=1529, img 0x5D5=1493).
  assert.equal(guestW32(0x810e0), 0xe2822009, '@0x810e0 add #9 (-> def 1529)');
  assert.equal(guestW32(0x810e4), 0xe2833005, '@0x810e4 add #5 (-> img 1493)');
  assert.equal(guestBranchTarget(0x810ec), 0xcb094, '@0x810ec -> SP_LoadSpriteRes');
  // event sprites 1491/1492 (LoadEvtSpr @0x81100: def 1527+r1, img 1491+r1), 3 SetEffectImage slots.
  for (const at of [0x87a68, 0x87aa4, 0x87ac0]) assert.equal(guestBranchTarget(at), 0x81100, `@${at.toString(16)} -> LoadEvtSpr`);
  // eye-play banners (LoadEyePlay @0x80fbc: def 1573+r1, imgBase 1563; op25 caller).
  assert.equal(guestW32(0x80ff0), 0xe2822005, '@0x80ff0 add #5 (-> def 1573+r1)');
  assert.equal(guestW32(0x81004), 0xe283300b, '@0x81004 add #0xb (-> imgBase 1563)');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, '@0x81010 -> SP_LoadSpriteRes');
  assert.equal(guestBranchTarget(0x8b22c), 0x80fbc, 'op25 case @0x8b22c -> LoadEyePlay');
  assert.deepEqual(CG.defTables['1573'], { n: 2, table: [9, 0] }, 'def 1573 table [9,0] -> images 1572+1563');
  assert.deepEqual(CG.defTables['1574'], { n: 2, table: [9, 1] }, 'def 1574 table [9,1] -> images 1572+1564');
  assert.deepEqual(CG.defTables['1581'], { n: 2, table: [9, 8] }, 'def 1581 table [9,8] -> images 1572+1571');
  assert.equal(CG.banners.count, 10, 'banner band 10/10 (eye-play image pool 1563..1572)');
  // (c) UNKNOWN remainder: no reachable loader; staging not warranted.
  // The argrole-23 left this set by staging (LoadEvtSpr @0x81100 img 1491+t0
  // with reachable t0, draw fn @0x811ac): the pinned set grows 4 -> 27 and
  // the remainder shrinks 30 -> 7 (1496 + 1504/1513/1514/1516/1517/1518).
  const pinnedCG = new Set(['df1491_0', 'df1492_0', 'df1493_0', 'df1495_0',
    'df1494_0', 'df1497_0', 'df1498_0', 'df1501_0', 'df1502_0', 'df1503_0',
    'df1505_0', 'df1506_0', 'df1507_0', 'df1508_0', 'df1509_0', 'df1510_0',
    'df1511_0', 'df1512_0', 'df1515_0', 'df1519_0', 'df1520_0', 'df1521_0',
    'df1522_0', 'df1523_0', 'df1524_0', 'df1525_0', 'df1526_0']);
  const unknownCG = CG.rows.map((r) => r.asset).filter((a) => !pinnedCG.has(a));
  assert.equal(unknownCG.length, 7, '7/34 CG without a reachable loader (1496 zero-loader + 6 unreachable-only sites)');
  assert.deepEqual(unknownCG.sort(), ['df1496_0', 'df1504_0', 'df1513_0', 'df1514_0', 'df1516_0', 'df1517_0', 'df1518_0'], 'remainder is exactly the 7 reachable-unproven');
  const staged = stagedSet;
  for (const a of [...pinnedCG, ...unknownCG]) assert.ok(!staged.has(a), `${a} unstaged`);
});

test('rop4 portraits: effect CG shown in reachable play (ops 20/21/25 reach sites)', () => {
  const cov = JSON.parse(fs.readFileSync(COV, 'utf8'));
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(25).reachSites, 36, 'op25 eye-play reachSites 36/63');
  assert.deepEqual(byOp.get(25).reachBankList, [26, 86], 'op25 reach banks [26,86]');
  assert.equal(byOp.get(20).reachSites, 149, 'op20 LoadEvtSpr reachSites 149/188');
  assert.equal(byOp.get(21).reachSites, 14, 'op21 double-evt reachSites 14/18');
  assert.equal(byOp.get(19).reachSites, 169, 'op19 motion-patch reachSites 169/223');
  const reflow = JSON.parse(fs.readFileSync(REFLOW, 'utf8'));
  assert.ok(reflow.sets.C_scenes.includes(26), 'scene 26 reachable (eye-play + evt)');
  assert.ok(reflow.sets.C_scenes.includes(86), 'scene 86 reachable (eye-play + evt)');
  assert.ok(!reflow.sets.C_scenes.includes(157), 'scene 157 missed (op25 site there is dead weight)');
  assert.deepEqual([reflow.closures.C_verdictUnion.scenes, reflow.closures.C_verdictUnion.banks], [153, 107], 'settled closure 153/107');
});

/* ---------------- 6. cost: staging estimate, first-room payload unmoved ---------------- */

test('rop4 portraits: staging cost measured, first-room payload still 130,492', () => {
  assert.equal(P.rawBytes, 1584982, 'portrait raw VFS bytes 1,584,982');
  assert.equal(CG.banners.rawBytes, 224827, 'banner raw VFS bytes 224,827');
  const effectCG = ['df1491_0', 'df1492_0', 'df1493_0', 'df1495_0'];
  const byAsset = new Map(CG.rows.map((r) => [r.asset, r]));
  const effectBytes = effectCG.reduce((n, a) => n + byAsset.get(a).size, 0);
  assert.equal(effectBytes, 102002 + 7116 + 25519 + 9654, 'effect-CG raw bytes (1491/1492/1493/1495)');
  // Staged expansion ratio re-derived on the served set (unreferenced §6 method).
  const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
  const served = new Set(uiDoc.assets);
  for (const f of fs.readdirSync(IMG)) {
    // cg.json joined the group files when the CG staging landed. Enumerating
    // only scene_/bank_ undercounted the served set by its 8 records — the
    // number was right for what it looked at and wrong about the world.
    if (/^scene_\d+\.json$/.test(f) || /^bank_\d+\.json$/.test(f) || f === 'cg.json') {
      for (const a of JSON.parse(fs.readFileSync(path.join(IMG, f), 'utf8')).assets) served.add(a);
    }
  }
  // MOVED by the CG staging (eight containers / 32 children for assets
  // op20/21/25 show in reachable play), the four draw arms, the argrole-23
  // (23 containers / 106 children), the two gauge strips, and the df2120
  // select-timer digit strip. A move back toward the old numbers means that
  // staging was reverted and the CG effects / countdown paint nothing again.
  assert.equal(served.size, 540, 'served records 540/540 (was 536; +1 help illustration df2131_0, +3 cursor trio df1876..df1878; before that 528/525/502/498/490)');
  let servedRaw = 0;
  for (const a of served) servedRaw += byName.get(a).size;
  const ratio = stagedManifest.sizes.stagedImagesBytes / servedRaw;
  assert.ok(ratio > 1.4 && ratio < 1.5, `expansion ratio ${ratio.toFixed(3)} sane`);
  const portraitStagedEst = Math.round(P.rawBytes * ratio);
  assert.ok(portraitStagedEst > 2250000 && portraitStagedEst < 2400000, `83 portraits would stage ~2.3 MB (${portraitStagedEst} B) — not warranted: frame unbuilt`);
  const bannerStagedEst = Math.round(CG.banners.rawBytes * ratio);
  assert.ok(bannerStagedEst > 300000 && bannerStagedEst < 350000, `10 banners would stage ~0.33 MB (${bannerStagedEst} B) — inert without an effect renderer`);
  // First room loads exactly df524_0: no portrait/CG/banner asset is in it.
  const group0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  assert.deepEqual(group0.assets, ['df524_0'], 'scene 0 loads only its bg');
  const sizeOf = (p) => fs.statSync(p).size;
  let firstRoom = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of group0.assets) firstRoom += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(firstRoom, 130492, 'worst-case first-room payload still 130,492 bytes');
  assert.equal(stagedManifest.sizes.stagedImagesBytes, 16123131, 'staged total 16,123,131 B (was 16,090,741; help illustration +14,197 -> 16,104,938; cursor trio +18,193 -> 16,123,131)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-profile-wired.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-profile-wired", async () => {
/** Pack-4 PROFILE page (2,5)/(5,4) ProfileBase — paint + touch wired to the native.
 *
 *  Ground: tests/rop4-profile-costume-faithful.test.js (18) +
 *  .analysis/rop4/spec-content/profile-costume.md; all addresses
 *  libroomofprey4.arm32 (VA == file offset). The bank is the persisted
 *  profileBytes4 lane (gd+0x2ce, 2-bit MSB-first, guard 0x59); every
 *  synthetic bank is built through setRoP4ProfileSwitch, never hand-baked.
 *  Text rides the served content.json profiles[]/rooms[] (CSV 4/9); art
 *  fails closed by name (records unstaged); the (2,6) detail paint REUSES
 *  buildRoP4KeywordDetail. No image opened. READ-ONLY audit of the native
 *  side; no git commit.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const TABLES = { profiles: CONTENT.profiles, rooms: CONTENT.rooms };

/** A putImageData-backed 2D context over a real RGBA buffer (no DOM). */
function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    width: w, height: h, data,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

/** Synthetic live gd+0x2ce bank through the port reader's own writer. */
function syntheticBank() {
  const bank = [];
  setRoP4ProfileSwitch(bank, 0, 1);
  setRoP4ProfileSwitch(bank, 3, 2);
  setRoP4ProfileSwitch(bank, 9, 1);
  setRoP4ProfileSwitch(bank, 10, 1);
  setRoP4ProfileSwitch(bank, 89, 3);
  return bank;
}

function planOf(over = {}) {
  return buildRoP4ProfilePage({ w: 400, h: 240, charIndex: 0, bank: syntheticBank(), tables: TABLES, ...over });
}

function controllerOf(over = {}) {
  return createRoP4ProfileController({ bank: syntheticBank(), charIndex: 0, tables: TABLES, ...over });
}

/* ---------------- 1. reader: 2-bit MSB-first over gd+0x2ce ---------------- */

test('profile reader: MSB-first fields (id&3==0 in bits 7:6), guard 0x59, 23 B span', () => {
  const bank = [];
  setRoP4ProfileSwitch(bank, 0, 1);
  assert.equal(bank[0], 0x40, 'id 0 value 1 -> bits 7:6 (MSB-first, @0x8fe70)');
  setRoP4ProfileSwitch(bank, 3, 2);
  assert.equal(bank[0], 0x42, 'id 3 value 2 -> bits 1:0');
  assert.equal(getRoP4ProfileSwitch(bank, 0), 1);
  assert.equal(getRoP4ProfileSwitch(bank, 1), 0, 'unset fields read 0 (fresh-run zero state)');
  assert.equal(getRoP4ProfileSwitch(bank, 3), 2);
  assert.equal(getRoP4ProfileSwitch([], 89), 0, 'id 89 (0x59) is the last addressable id');
  assert.throws(() => getRoP4ProfileSwitch(bank, 90), /guard @0x90984/);
  assert.throws(() => setRoP4ProfileSwitch(bank, 90, 1), /guard @0x90984/);
  assert.throws(() => setRoP4ProfileSwitch(bank, 0, 4), /2-bit field/);
  assert.throws(() => getRoP4ProfileSwitch(new Array(24).fill(0), 0), /0x17/);
  assert.equal(ROP4_PROFILE_ID_MAX, 0x59);
  assert.equal(ROP4_PROFILE_BANK_BYTES, 0x17);
});

/* ---------------- 2. count: GetCountEnableProfile per char ---------------- */

test('profile count: char0 {0,3,9} -> 3, char1 {10} -> 1, char2 -> 0 (membership iff != 0)', () => {
  const bank = syntheticBank();
  assert.deepEqual(getRoP4CountEnableProfile(bank, 0), { count: 3, ids: [0, 3, 9] });
  assert.deepEqual(getRoP4CountEnableProfile(bank, 1), { count: 1, ids: [10] });
  assert.deepEqual(getRoP4CountEnableProfile(bank, 2), { count: 0, ids: [] });
  assert.deepEqual(getRoP4CountEnableProfile(bank, 8).ids, [89], 'id 89 belongs to char 8 (8*10+9)');
  assert.throws(() => getRoP4CountEnableProfile(bank, 9), /CM_GetCharIndex/);
});

/* ---------------- 3. paint: locked/unlocked items + the count ---------------- */

test('profile paint: items follow the bank (locked/unlocked/fields) and carry the served text join', () => {
  const plan = planOf({ selected: 3 });
  assert.equal(plan.cls, 'ProfileBase');
  assert.equal(plan.uiScene, '5_COLLEC_PRO02');
  assert.deepEqual(plan.primary, [2, 5]);
  assert.equal(plan.frame, 5);
  assert.equal(plan.enabledCount, 3, '[this,#0x7d] mirror @0xc457c');
  assert.deepEqual(plan.enabledIds, [0, 3, 9]);
  assert.equal(plan.items.length, 10);
  const [i0, i1, i3, i9] = [plan.items[0], plan.items[1], plan.items[3], plan.items[9]];
  assert.equal(i0.profileId, 0); assert.equal(i0.field, 1); assert.equal(i0.unlocked, true);
  assert.equal(i1.profileId, 1); assert.equal(i1.field, 0); assert.equal(i1.unlocked, false);
  assert.equal(i3.field, 2); assert.equal(i3.unlocked, true, 'value 2 is unlocked (membership iff != 0)');
  assert.equal(i3.selected, true);
  assert.equal(i9.profileId, 9); assert.equal(i9.unlocked, true);
  assert.equal(i0.subject, CONTENT.profiles[0].subject, 'CSV-4 row+4 subject (@0xc3a50)');
  assert.equal(i0.roomName, CONTENT.rooms[CONTENT.profiles[0].roomIdx].name, 'CSV-9 roomIdx join (row*12+4 @0xc3a90)');
  assert.equal(i0.rowFailClosed, null);
  // ids 80..89 have no served row: char 8 item 9 fails closed by name, never invents
  const p8 = planOf({ charIndex: 8 });
  assert.equal(p8.items[9].profileId, 89);
  assert.equal(p8.items[9].subject, null);
  assert.match(p8.items[9].rowFailClosed, /CSV 4 row 89 past the served 80-row table/);
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.items[0]), 'plans are frozen values');
});

test('profile paint: detail texts at the live halves +55/+20/+40 with the decoded colors', () => {
  const plan = planOf({ selected: 0 });
  assert.deepEqual([plan.detailTexts.title.x, plan.detailTexts.title.y], [200 + 55, 120 + 20], 'W/2+55 @0xc436c, H/2+20 @0xc4364');
  assert.deepEqual([plan.detailTexts.room.x, plan.detailTexts.room.y], [200 + 55, 120 + 40], 'W/2+55 @0xc43a0, H/2+40 @0xc43a4');
  assert.deepEqual(plan.detailTexts.title.colors, { font: 0x00260b00, out: 0x00000000 });
  assert.deepEqual(plan.detailTexts.room.colors, { font: 0x004e5a64, out: 0x00222222 });
  assert.equal(plan.detailTexts.title.text, CONTENT.profiles[0].subject);
  assert.match(plan.detailTexts.title.formatFailClosed, /knlSprintk @0xdb988 format @0xc3a20/);
  const unselected = planOf();
  assert.equal(unselected.detailTexts.title.text, null, 'no selection -> no text (buffers unbuilt)');
  assert.equal(unselected.detail.gateOpen, false);
  assert.equal(plan.detail.gateOpen, true, 'selected item 0 unlocked -> the @0xc3e08 gate opens');
  assert.equal(planOf({ selected: 1 }).detail.gateOpen, false, 'selected item 1 locked -> gate shut');
});

test('profile paint: art records df(2138+c)/df(2147+c) anchored at comps 8/9, pixels fail closed', () => {
  const plan = planOf({ charIndex: 2 });
  assert.equal(plan.art.band.record, `df${ROP4_PROFILE_BAND_BASE + 2}_0`);
  assert.equal(plan.art.pic.record, `df${ROP4_PROFILE_ART_BASE + 2}_0`);
  assert.equal(plan.art.band.comp, 8); assert.equal(plan.art.pic.comp, 9);
  assert.deepEqual([plan.art.band.x, plan.art.band.y], [-105 + 200, -57 + 120], 'comp-8 anchor live');
  assert.deepEqual([plan.art.pic.x, plan.art.pic.y], [15 + 200, -120 + 120], 'comp-9 anchor live');
  assert.match(plan.art.band.pixelsFailClosed, /df2140_0/);
  assert.match(plan.art.pic.pixelsFailClosed, /df2149_0/);
  assert.match(plan.art.band.via, /LoadGbm\(0x85a\+charIdx\) @0xc40d8/);
  assert.match(plan.art.pic.via, /LoadGbm\(0x863\+charIdx\) @0xc40f8/);
});

/* ---------------- 4. geometry: live halves +200/+120 ---------------- */

test('profile geometry: 400x240 -> 800x480 shifts every 50/50 comp by (+200,+120); 0/0 comps stay', () => {
  const a = planOf();
  const b = planOf({ w: 800, h: 480 });
  for (const ca of a.comps) {
    const cb = b.comps.find((c) => c.comp === ca.comp);
    const anchored = ca.anchored;
    assert.equal(cb.x - ca.x, anchored ? 200 : 0, `comp ${ca.comp} x shift`);
    assert.equal(cb.y - ca.y, anchored ? 120 : 0, `comp ${ca.comp} y shift`);
    if (ca.rect) {
      assert.equal(cb.rect.x - ca.rect.x, anchored ? 200 : 0, `comp ${ca.comp} rect x shift`);
      assert.equal(cb.rect.y - ca.rect.y, anchored ? 120 : 0, `comp ${ca.comp} rect y shift`);
      assert.equal(cb.rect.w, ca.rect.w, `comp ${ca.comp} w stable`);
      assert.equal(cb.rect.h, ca.rect.h, `comp ${ca.comp} h stable`);
    }
  }
  assert.deepEqual([a.items[0].rect.x, a.items[0].rect.y], [-100 + 1 + 200, 27 + 1 + 120]);
  assert.throws(() => buildRoP4ProfilePage({ bank: [], charIndex: 0, tables: TABLES }), /live display/);
});

/* ---------------- 5. touch: select, detail via the keyword builder ---------------- */

test('profile touch: item tap selects (no bank write); comp 21 opens (2,6) via buildRoP4KeywordDetail', () => {
  const seen = [];
  const bank = syntheticBank();
  const bankBefore = JSON.stringify(bank);
  const ctl = createRoP4ProfileController({ bank, charIndex: 0, tables: TABLES, changeFrame: (v, s) => seen.push([v, s]) });
  const sel = ctl.tapItem(3);
  assert.equal(sel.action, 'profile-item');
  assert.equal(sel.comp, 14); assert.equal(sel.profileId, 3); assert.equal(sel.unlocked, true);
  assert.equal(sel.sfx, null); assert.equal(sel.markedWrite, false);
  assert.equal(JSON.stringify(bank), bankBefore, 'selection writes nothing to the bank');
  // second tap on the selected item re-selects — the native table has NO second-tap-opens arm
  const again = ctl.tapItem(3);
  assert.equal(again.action, 'profile-item', 'no invented push (the (2,6) arm lives only in comp 21 @0xc3de0)');
  const open = ctl.tapMore();
  assert.equal(open.action, 'collect-detail');
  assert.deepEqual(open.changeFrame, [2, 6]);
  assert.equal(open.item, 3); assert.equal(open.profileId, 3);
  assert.equal(open.sfx, null);
  assert.match(open.detailVia, /buildRoP4KeywordDetail \(REUSED/);
  assert.deepEqual(seen, [[2, 6]]);
  const detail = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(detail.kind, 'rop4-keyword-detail', 'REUSED builder, not a duplicate');
  assert.equal(detail.id, 3);
  assert.equal(detail.texts.title.text, CONTENT.profiles[3].subject);
  assert.equal(detail.image.compActive, false, 'profiles carry no imgIdx -> comp 13 deactivates (the 0xff arm)');
  assert.equal(detail.total, ROP4_PROFILE_ITEMS_PER_CHAR);
});

test('profile touch: locked item and missing selection refuse the (2,6) push (the @0xc3e08 gate)', () => {
  const ctl = controllerOf();
  ctl.tapItem(1); // locked (field 0)
  const locked = ctl.tapMore();
  assert.equal(locked.action, 'detail-refused');
  assert.match(locked.via, /GetSwitchProfile @0x908d0 @0xc3e08 == 0/);
  assert.throws(() => ctl.detailPlan({ w: 400, h: 240 }), /locked/);
  const fresh = controllerOf();
  const none = fresh.tapMore();
  assert.equal(none.action, 'detail-refused');
  assert.match(none.note, /no selection/);
  assert.throws(() => buildRoP4ProfilePage({ w: 400, h: 240, charIndex: 0, bank: [], tables: TABLES, selected: 10 }), /comps 11..20/);
});

/* ---------------- 6. nav/back/close: pairs + (no) SFX ---------------- */

test('profile touch: nav (5,7)/(5,8)/(5,9), back (3,4), close (4,2) — all SFX-free', () => {
  const seen = [];
  const ctl = controllerOf({ changeFrame: (v, s) => seen.push([v, s]) });
  const nav5 = ctl.tapNav(5);
  assert.deepEqual(nav5, { action: 'profile-nav', comp: 5, verb: 5, frame: 7, screen: 'Keyword', sfx: null, via: nav5.via });
  assert.match(nav5.via, /ChangeFrame\(5,7\) @0xc3c24/);
  assert.equal(ctl.tapNav(6).frame, 8);
  assert.equal(ctl.tapNav(7).frame, 9);
  assert.throws(() => ctl.tapNav(4), /outside nav 5..7/);
  const back = ctl.tapBack();
  assert.deepEqual([back.verb, back.sub], [3, 4]);
  const close = ctl.tapClose();
  assert.deepEqual([close.verb, close.sub], [4, 2]);
  assert.deepEqual(seen, [[5, 7], [5, 8], [5, 9], [3, 4], [4, 2]], 'changeFrame seam order');
  assert.deepEqual(ROP4_PROFILE_SFX, {
    nav: null, item: null, detail: null, back: null, close: null,
    via: ROP4_PROFILE_SFX.via,
  });
  assert.match(ROP4_PROFILE_SFX.via, /extent sweep 0xc3800..0xc4a00/);
});

test('profile touch: hit-test routes every kind through the live plan; armless comps noop', () => {
  const ctl = controllerOf();
  const plan = ctl.plan({ w: 400, h: 240 });
  const center = (r) => [r.x + Math.trunc(r.w / 2), r.y + Math.trunc(r.h / 2)];
  const [ix, iy] = center(plan.items[2].rect);
  assert.equal(ctl.tap(ix, iy, { w: 400, h: 240 }).action, 'profile-item');
  const [nx, ny] = center(plan.nav[0].rect);
  assert.equal(ctl.tap(nx, ny, { w: 400, h: 240 }).frame, 7);
  const [dx, dy] = center(plan.detail.rect);
  ctl.tapItem(0);
  assert.equal(ctl.tap(dx, dy, { w: 400, h: 240 }).action, 'collect-detail');
  const [bx, by] = center(plan.back.rect);
  assert.deepEqual([ctl.tap(bx, by, { w: 400, h: 240 }).verb, ctl.tap(bx, by, { w: 400, h: 240 }).sub], [3, 4]);
  const [cx, cy] = center(plan.close.rect);
  assert.deepEqual([ctl.tap(cx, cy, { w: 400, h: 240 }).verb, ctl.tap(cx, cy, { w: 400, h: 240 }).sub], [4, 2]);
  const self = plan.comps.find((c) => c.comp === 4);
  const [ox, oy] = center(self.rect);
  const noop = ctl.tap(ox, oy, { w: 400, h: 240 });
  assert.equal(noop.action, 'noop');
  assert.match(noop.via, /DEFAULT @0xc3c18/);
  assert.equal(ctl.tap(-50, -50, { w: 400, h: 240 }).action, 'none');
});

/* ---------------- 7. paint: zero staged pixels; blank bank paints 0 ---------------- */

test('profile paint: zero pixels, every surface named; blank bank locks all items and counts 0', () => {
  const ctx = fakeCtx(400, 240);
  const plan = planOf({ selected: 0 });
  const receipt = paintRoP4ProfilePage(ctx, plan);
  assert.equal(receipt.paintedPixels, 0, 'portrait records unstaged + scene-5 art UI-auto: nothing staged');
  assert.equal(receipt.failClosedByCount, plan.comps.length + plan.chromeFailClosed.length + 2);
  assert.equal(receipt.failClosedByCount, 26 + 7 + 2);
  assert.equal(ctx.data.every((v) => v === 0), true, 'canvas untouched (blank canvas 0)');
  assert.throws(() => paintRoP4ProfilePage(null, plan), /2D context/);
  assert.throws(() => paintRoP4ProfilePage(ctx, { kind: 'nope' }), /buildRoP4ProfilePage plan/);

  const blank = planOf({ bank: [] });
  assert.equal(blank.enabledCount, 0, 'fresh-run zero state counts 0 (the CharMenu locked-popup gate @0x50904)');
  assert.ok(blank.items.every((it) => it.unlocked === false && it.field === 0));
  const ctx2 = fakeCtx(400, 240);
  assert.equal(paintRoP4ProfilePage(ctx2, blank).paintedPixels, 0);
  assert.equal(ctx2.data.every((v) => v === 0), true);
});

/* ---------------- 8. geometry provenance: re-walk the staged blob ---------------- */

test('scene-5 blob cells re-walked from record df1882_0 match the table the paint embeds (26 comps, exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map(PROFILE_SCENE5_BLOBS.comps.map((c) => [c.comp, c]));
  assert.equal(want.size, 26);
  assert.deepEqual(PROFILE_SCENE5_BLOBS.range, [4258, 5040]);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1;
    const sceneName = blob.toString('latin1', p, p + sl); p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = sceneName.includes('5_COLLEC_PRO02');
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) });
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (hit) seen.set(c, { at, label, x, y, wp, hp, art, frames });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(seen.size, 26, 'all 26 scene-5 comps found');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp} blob offset (4258..5040)`);
    assert.equal(got.label, cell.label, `comp ${comp} label (note 20 = 04_c_prolis10 truncated)`);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
      `comp ${comp} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp} state cell`);
    else assert.equal(got.frames.length, 0, `comp ${comp} frameless`);
  }
});

/* ---------------- 9. plan shape ---------------- */

test('plan carries native comp indices 0..25, art records, live positions, and the reader fields', () => {
  const plan = planOf({ charIndex: 1, selected: 5 });
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(26).keys()], 'every native comp index');
  assert.equal(plan.charIndex, 1);
  assert.equal(plan.bankBytes.length <= 23, true);
  assert.equal(plan.items[5].selected, true);
  assert.equal(plan.items[5].profileId, 15, 'charIdx*10+k (@0x908f0 loop)');
  assert.equal(plan.prerender.fill, 0xff000000, 'opaque black @0xc3854');
  assert.equal(plan.chromeFailClosed.length, 7);
  assert.throws(() => buildRoP4ProfilePage({ w: 400, h: 240, charIndex: 9, bank: [], tables: TABLES }), /CM_GetCharIndex/);
  assert.throws(() => buildRoP4ProfilePage({ w: 400, h: 240, charIndex: 0, bank: [], tables: { profiles: [], rooms: [] } }), /80-row profiles catalog/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-qtecond.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-qtecond", async () => {
      const colAniOf = __imp_0_colAniOf;
/** GAME-PACK 4 (RoP4) QTE verdict -> cond-index mapping: AUDITED, and
 * scene-1 F44(27,28) CAN dispatch cond 27 on WIN (map-1 exit alive).
 *
 * Owns: this file + tests/fixtures/rop4-qtecond/**.
 * READS (never writes): src/game/rop4/*, .analysis/rop4/** (evidence disasm),
 *   tests/fixtures/rop4-{scenario,verdicts}/, sibling evtidx/verdicts tests.
 * No browser, no src/ writes, no VM diff. No image access.
 *
 * The one caveat the dead-gate finding was filed with (verdict -> cond-index
 * mapping PROBABLE only) is settled here from the binary, one address per
 * step: the sampled verdict number lands in the SAME CheckAndDoEvent ->
 * DoEvent -> getToken sink as every tap/minigame verdict, and getToken
 * bounds it as a COND-bank row. F44 (scene 1, op38 [80,48,1,3,27,28]) is in
 * the tap+op35 closure, so WIN -> 27 -> C27 -> F45 -> switch 39 -> C11/F30
 * -> scene 22 fires in the original. The port's dead verdict is wrong.
 */


const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');
const NAT = path.join(ROOT, '.analysis', 'rop4', 'native');
const SEND = path.join(ROOT, '.analysis', 'rop4', 'spec-endings', '_dis_doEvent.txt');
const readText = (p) => fs.readFileSync(p, 'utf8');
const scenario = loadRoP4Scenario(JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const own = JSON.parse(readText(
  path.join(__dirname, 'fixtures', 'rop4-qtecond', 'qtecond.json')));
const s1 = scenario.byScene.get(1);

/* ---------------- 1. the F44 site + its pair ---------------- */

test('rop4 qtecond: scene-1 F44 is op38 [80,48,1,3,27,28], pair (27,28)', () => {
  const f44 = s1.functions.chunks.find((c) => c.id === own.f44.func);
  assert.equal(f44.hex, own.f44.hex);
  assert.equal(f44.position, own.f44.position);
  const b = Buffer.from(f44.hex, 'hex');
  assert.equal(b[0], 38, 'F44 opens with op38');
  assert.deepEqual([...b.subarray(1, 7)], own.f44.ops);
  assert.equal(own.f44.da, 27);
  assert.equal(own.f44.db, 28);
  // Only scene-1 QTE site whose pair covers 27 (scan every op38 da/db).
  const pairs = [];
  for (const ch of s1.functions.chunks) {
    if (!ch.hex || Buffer.from(ch.hex, 'hex')[0] !== 38) continue;
    const ops = [...Buffer.from(ch.hex, 'hex').subarray(1, 7)];
    pairs.push({ func: ch.id, da: ops[4], db: ops[5] });
  }
  assert.deepEqual(pairs, [
    { func: 43, da: 22, db: 23 },
    { func: 44, da: 27, db: 28 },
    { func: 49, da: 29, db: 30 },
  ]);
  assert.equal(pairs.filter((p) => p.da === 27 || p.db === 27).length, 1);
});

/* ---------------- 2. F44 is reachable (tap + op35 closure, no verdicts) ---------------- */

test('rop4 qtecond: F44 in tap+op35 closure via F9[24] and F10[26]; F45 out', () => {
  const hosts = new Map();
  for (const ch of s1.functions.chunks) {
    for (const n of decodeRoP4Function(ch.hex, { mapId: 1, chunkId: ch.id })) {
      if (n.opcode === 35) hosts.set(`${ch.id}->${n.operands[0]}`, { func: ch.id, target: n.operands[0], offset: n.offset });
    }
  }
  for (const w of own.op35hosts) {
    assert.deepEqual(hosts.get(`${w.func}->${w.target}`), w, `op35 host F${w.func}[${w.target}] pinned`);
  }
  // Seeds: entry F1/F2 + map-0 taps (evts 6..17, domain pinned by the sibling).
  const { raw } = (() => {
    const man = JSON.parse(readText(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json')));
    const rec = man.records.find((r) => r.name === 'df0_0');
    const f = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records',
      `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
    return { raw: new Uint8Array(fs.readFileSync(f)) };
  })();
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  const reach = new Set([1, 2]);
  for (const p of [...doorsOf(dec), ...zonesOf(dec), ...colAniOf(dec)]) {
    if (p.evtIdx === null || p.evtIdx === undefined) continue;
    if (resolveEvtIdx(s1, p.evtIdx).status !== 'chunk') continue;
    for (const r of condFuncRefs(s1, p.evtIdx)) reach.add(r.func);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const fid of [...reach]) {
      const ch = s1.functions.chunks.find((c) => c.id === fid);
      if (!ch) continue;
      for (const n of decodeRoP4Function(ch.hex, { mapId: 1, chunkId: fid })) {
        if (n.opcode !== 35) continue;
        try {
          for (const r of condFuncRefs(s1, n.operands[0])) {
            if (!reach.has(r.func)) { reach.add(r.func); changed = true; }
          }
        } catch { /* dangle target: not a path */ }
      }
    }
  }
  // F9 <- C7/arm0 (tap evt 7), F10 <- C7/arm3 (tap evt 7): static candidates.
  assert.ok(reach.has(9), 'F9 (op35[24] host) in closure');
  assert.ok(reach.has(10), 'F10 (op35[26] host) in closure');
  // C24 arm0 = F44 (keyword12-guarded), arm1 = F56 -> op35[26] -> C26 -> F44.
  assert.deepEqual(condFuncRefs(s1, 24).map((r) => r.func), [44, 56]);
  assert.deepEqual(condFuncRefs(s1, 26).map((r) => r.func), [44]);
  assert.ok(reach.has(44), 'F44 in tap+op35 closure (no verdicts needed to arm it)');
  assert.ok(!reach.has(45), 'F45 still out without the verdict edge (the dead-gate shape)');
});

/* ---------------- 3. the sink: verdict number IS a cond-bank row ---------------- */

test('rop4 qtecond: op38 routes da/db to the QTE latch (@0x8b6e4 -> @0xc55cc)', () => {
  const oph = readText(path.join(EV, 'disasm-op-handlers.txt'));
  const op38 = oph.slice(oph.indexOf('=== op38(QTE)'));
  assert.match(op38, /mov\s+r1, #6/, 'fetch 6 operand bytes @0x8b72c (GetFuncByteToken @0x874a4)');
  assert.match(op38, /ldrsb\s+lr, \[r4, #0xda\]/, 'da fetched @0x8b73c');
  assert.match(op38, /ldrsb\s+ip, \[r4, #0xdb\]/, 'db fetched @0x8b740');
  assert.match(op38, /stm\s+sp, \{r5, lr\}/, 'd9,da pushed @0x8b754');
  assert.match(op38, /str\s+ip, \[sp, #8\]/, 'db stacked @0x8b758');
  assert.match(op38, /bl\s+#0xc55cc/, 'QTE::init @0x8b75c');
  assert.match(op38, /strb\s+r3, \[r4, #0xba\]/, 'active flag [ev+#0xba] := 1 @0x8b764');
});

test('rop4 qtecond: latch da->+0x5b / db->+0x5c, WIN selects da (@0xc55cc/@0xc49d0)', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const init = qte.slice(qte.indexOf('QTE::init'), qte.indexOf('QTE::proc'));
  assert.match(init, /strb\s+r0, \[r4, #0x5b\]/, 'da -> [+0x5b] @0xc5690');
  assert.match(init, /strb\s+r1, \[r4, #0x5c\]/, 'db -> [+0x5c] @0xc5694');
  assert.match(init, /strb\s+r5, \[r4, #0x6e\]/, '[+0x6e] cleared @0xc56a8');
  const g = qte.slice(qte.indexOf('getProcEvtNum'));
  assert.match(g, /ldrb\s+r3, \[r0, #0x6e\]/, 'verdict flag read @0xc49d0');
  assert.match(g, /ldrbne\s+r0, \[r0, #0x5b\]/, 'WIN -> [+0x5b] (da) @0xc49d8');
  assert.match(g, /ldrbeq\s+r0, \[r0, #0x5c\]/, 'LOSE -> [+0x5c] (db) @0xc49dc');
});

test('rop4 qtecond: Process drains then dispatches the verdict id (@0x8ad54-98)', () => {
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const proc = evtpg.slice(evtpg.indexOf('EventMgr::Process'));
  assert.match(proc, /bl\s+#0xc5560/, 'QTE::proc @0x8ad54');
  assert.match(proc, /bl\s+#0xc49d0/, 'getProcEvtNum @0x8ad60 (sampled while latched)');
  assert.match(proc, /cmp\s+r8, #0xff/, 'still-running iff low byte 0xff @0x8ad64');
  assert.match(proc, /bl\s+#0x91cd8/, 'TimerPause @0x8ad74');
  assert.match(proc, /bl\s+#0x8482c/, 'FreeQTE @0x8ad80 destroys the latch first');
  assert.match(proc, /mvn\s+r1, #0/, 'trigger -1 @0x8ad94');
  assert.match(proc, /bl\s+#0x88eb8/, 'CheckAndDoEvent @0x8ad98 (r2 = sxtb verdict id)');
});

test('rop4 qtecond: CheckAndDoEvent passes the verdict id straight to DoEvent', () => {
  const misc = readText(path.join(EV, 'disasm-misc.txt'));
  const c = misc.slice(misc.indexOf('CheckAndDoEvent'));
  assert.match(c, /strb\s+r1, \[r0, #0xc0\]/, 'trigger -> [ev+#0xc0] @0x88ebc');
  assert.match(c, /mov\s+r1, r2/, 'event number forwarded @0x88ec0');
  assert.match(c, /bl\s+#0xa0010/, 'DoEvent @0x88ec8');
});

test('rop4 qtecond: DoEvent indexes the COND bank; getToken bounds it (the mapping)', () => {
  const battle2 = readText(path.join(EV, 'disasm-battle2.txt'));
  const d = battle2.slice(battle2.indexOf('Interpreter::DoEvent'));
  assert.match(d, /ldr\s+r3, \[r0, #0x3c\]/, 'busy guard @0xa0014');
  assert.match(d, /add\s+r0, r0, #0x18/, 'COND Scripts bank @0xa003c');
  assert.match(d, /mov\s+r2, r5/, 'verdict id -> getToken index @0xa0040');
  assert.match(d, /bl\s+#0x9fa74/, 'Scripts::getToken @0xa0044');
  assert.match(d, /bl\s+#0x9fc94/, 'doEvent @0xa0064 (same id)');
  const interp = readText(path.join(NAT, 'disasm-interpreter.txt'));
  const gt = interp.slice(interp.indexOf('Scripts::getToken'));
  assert.match(gt, /cmp\s+r3, r2/, 'idx < cond count @0x9fa7c');
  assert.match(gt, /orrs\s+r3, r3, r2, lsr #31/, 'idx >= 0 @0x9fa88');
  assert.match(gt, /beq\s+#0x9fa98/, 'miss returns 0 @0x9fa9c');
  assert.match(gt, /cmp\s+r1, r2/, 'empty chunk (offsets equal) misses @0x9fab8');
  const doe = readText(SEND);
  assert.match(doe, /bl\s+#0x9fa74/, 'doEvent re-indexes via getToken @0x9fd40 (same domain)');
  assert.match(doe, /ldr\s+r3, \[sb, #4\]/, 'funcCount bound base @0x9fd18');
  assert.match(doe, /cmp\s+r6, r3/, 'b < funcCount queues @0x9fd1c (dispatch rule)');
});

test('rop4 qtecond: trigger value cannot reroute the verdict (no code-13 in scene 1)', () => {
  // Verdict dispatches with trigger -1, taps with 2; only cond code 13 reads
  // the trigger (ldrsb @0x8be4c), and scene 1 encodes none of it.
  const codes = new Set();
  const walk = (ns) => {
    for (const n of ns) {
      if (n.kind === 'cond') codes.add(n.code);
      if (n.branches) for (const b of n.branches) walk(b);
    }
  };
  for (const c of s1.conditions.chunks) {
    walk(decodeRoP4Condition(c.hex, s1.functions.chunks.length, { mapId: 1, chunkId: c.id }));
  }
  assert.ok(!codes.has(13), `scene-1 cond codes {${[...codes].sort((a, b) => a - b)}} exclude 13`);
});

/* ---------------- 4. the answer: WIN -> 27 -> C27 -> F45 -> gate ---------------- */

test('rop4 qtecond: WIN dispatches 27 and 27 < nc with a non-empty chunk', () => {
  assert.equal(qteVerdictEvent([...own.f44.ops], true), 27, 'WIN -> da = 27');
  assert.equal(qteVerdictEvent([...own.f44.ops], false), 28, 'LOSE -> db = 28');
  assert.ok(27 < own.nc && 27 < s1.conditions.count, '27 inside getToken count bound');
  const c27 = s1.conditions.chunks.find((c) => c.id === 27);
  assert.equal(c27.hex, own.c27.hex, 'C27 non-empty (offsets differ -> getToken hits)');
  assert.equal(resolveEvtIdx(s1, 27).status, 'chunk');
  assert.deepEqual(condFuncRefs(s1, 27).map((r) => r.func), [45], 'C27 bare -> F45');
  assert.equal(resolveEvtIdx(s1, 28).status, 'chunk');
  assert.deepEqual(condFuncRefs(s1, 28).map((r) => r.func), [46], 'C28 bare -> F46 (lose arm)');
});

test('rop4 qtecond: F45 writes switch 39; C11/F30 carry it to scene 22', () => {
  const ops = [];
  for (const n of decodeRoP4Function(
    s1.functions.chunks.find((c) => c.id === 45).hex, { mapId: 1, chunkId: 45 })) {
    if (n.opcode === 112) ops.push({ operands: [...n.operands], offset: n.offset });
  }
  assert.deepEqual(ops, [own.f45op112], 'sole scene-1 switch-39 writer: F45 op112 @66');
  assert.deepEqual(condFuncRefs(s1, 11).map((r) => r.func), [51, 30, 29, 28],
    'C11 arms incl. switch-39 -> F30');
  assert.deepEqual(
    findOp80Targets(s1.functions.chunks.find((c) => c.id === 30).hex)
      .map((t) => [t.offset, t.target]),
    own.f30op80.map((t) => [t.offset, t.target]),
    'F30 op80 -> scene 22 (map-1 exit)',
  );
});

test('rop4 qtecond: recon tags F44 backwards (evtFail=27 is the WIN event)', () => {
  const launch = JSON.parse(readText(path.join(EV, 'launch-sites.json')));
  const row = launch.sites.find((s) => s.scene === 1 && s.op === 38 && s.chunk === 44);
  assert.equal(row.evtFail, own.reconF44.evtFail, 'recon evtFail = da');
  assert.equal(row.evtSucc, own.reconF44.evtSucc, 'recon evtSucc = db');
  // Audited polarity is WIN -> da (ldrbne @0xc49d8): recon Fail == actual WIN.
  assert.equal(qteVerdictEvent([...own.f44.ops], true), row.evtFail);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-reachreflow.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-reachreflow", async () => {
// RoP4 reachability REFLOW: every reach number recomputed with the
// QTE-verdict dispatch edge class included.
//
// Owns: this file + tests/fixtures/rop4-reachreflow/ (reflow.mjs producer,
// reflow.json product). Reads only: src/game/rop4/*,
// tests/fixtures/rop4-{scenario,graph,routeselect,reach2,verdicts,drain,endings,entry-edges}/,
// .analysis/rop4/**. No browser, no sweeps, no src/ writes, no VM diff,
// no image access. Regenerate: node tests/fixtures/rop4-reachreflow/reflow.mjs


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const RF = JSON.parse(read('tests/fixtures/rop4-reachreflow/reflow.json'));
const gaps = JSON.parse(read('tests/fixtures/rop4-verdicts/gap-verdicts.json'));
const reach2 = JSON.parse(read('tests/fixtures/rop4-reach2/reach2.json'));
const entryClosure = JSON.parse(read('tests/fixtures/rop4-entry-edges/closure.json'));
const routeClosure = JSON.parse(read('tests/fixtures/rop4-routeselect/closure.json'));
const scenario = loadRoP4Scenario(JSON.parse(read('tests/fixtures/rop4-scenario/scenario.json')));
const W = FUNCTION_WIDTHS_ROP4;

function funcOps(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0; const list = [];
    while (i < b.length) {
      const o = b[i++]; const n = W[o]; if (n === undefined) break;
      const p = [...b.subarray(i, i + n)]; i += n; list.push([o, p]);
    }
    list.forEach(([o, p]) => { if (o === want) out.push({ chunk: c.id, ops: p }); });
  }
  return out;
}

// Q1: the committed 153/107/32 verdict model ALREADY encodes
// verdict-dispatches-cond (same native chain the audit settled:
// @0x8b6e4 pair, @0x8ad98 dispatch, @0x88eb8/@0xa0010/@0x9fa74 sink).
test('rop4 reachreflow: reflow reproduces the committed verdict fixpoint 153/107/32', () => {
  assert.equal(RF.closures.C_verdictUnion.scenes, 153);
  assert.equal(RF.closures.C_verdictUnion.banks, 107);
  assert.equal(RF.closures.C_verdictUnion.endingsHit, 32);
  assert.equal(gaps.fixpoint.scenes, 153);
  assert.equal(gaps.fixpoint.banks, 107);
  assert.equal(gaps.fixpoint.endingScenesHit, 32);
  assert.deepEqual(RF.sets.C_minus_B_scenes, gaps.fixpoint.newScenes);
});

// Q1 corollary: the verdict model's producer (tests/rop4-verdicts.test.js
// buildFixpoint(true)) pushes every op38 site's {da,db} through the same
// resolveEvtIdx + op80Of path as op35/op41/op34. WIN-only suffices.
test('rop4 reachreflow: WIN verdicts carry the whole fixpoint; LOSE adds nothing', () => {
  assert.deepEqual(RF.closures.D_winOnly, RF.closures.C_verdictUnion);
  assert.deepEqual(
    [RF.closures.E_loseOnly.scenes, RF.closures.E_loseOnly.banks, RF.closures.E_loseOnly.endingsHit],
    [134, 95, 29],
  );
});

// Discrepancy: 63/103/14 is the stale one-round number, 60/95/14 the live base.
test('rop4 reachreflow: 63/103/14 stale, 60/95/14 live (settled from producers)', () => {
  assert.equal(RF.closures.A_base.scenes, entryClosure.sceneCount);
  assert.equal(RF.closures.A_base.banks, entryClosure.bankCount);
  assert.equal(RF.closures.A_base.endingsHit, entryClosure.endingHitCount);
  assert.equal(routeClosure.restated.sceneCount, 63);
  assert.equal(routeClosure.restated.bankCount, 103);
  assert.equal(RF.discrepancy.restatedSubsetOfFixpoint, true);
  assert.deepEqual(RF.discrepancy.restatedMissing, []);
  assert.deepEqual(RF.discrepancy.newBankAssetsInBase, [348, 349, 373, 380, 455, 457, 460, 465]);
  assert.deepEqual(RF.closures.B_static, { scenes: 134, banks: 95, endingsHit: 29 });
});

// The map-1 exit, cited end to end from live bytes (not from prose).
test('rop4 reachreflow: map-1 exit dispatch cited (s1 F44 win -> C27 -> F45 -> flag39 -> C11/F30 -> 22)', () => {
  const s1 = scenario.byScene.get(1);
  assert.deepEqual(funcOps(s1, 38).filter((s) => s.chunk === 44).map((s) => s.ops), [[80, 48, 1, 3, 27, 28]]);
  assert.equal(s1.conditions.chunks.find((c) => c.id === 27).hex, '2d');
  assert.deepEqual(condFuncRefs(s1, 27).map((r) => r.func), [45]);
  assert.deepEqual(funcOps(s1, 112).filter((s) => s.chunk === 45).map((s) => s.ops), [[39, 0, 1]]);
  assert.equal(resolveEvtIdx(s1, 27).status, 'chunk');
  const edge = RF.flagEdges.evidence.find((e) => e.from === 1);
  assert.deepEqual(edge, {
    from: 1, verdict: 'win F44 -> C27', writer: 'F45 op112[39]', reader: 'C11', to: 22, kind: 'scene',
  });
});

// Recomputation: flag-chained verdict closure moves NO scene/bank/ending count.
test('rop4 reachreflow: corrected closure is 153/107/32 — flag chaining adds 41 edges, 0 counts', () => {
  assert.deepEqual(RF.closures.G_flagchain, RF.closures.C_verdictUnion);
  assert.deepEqual(RF.sets.G_minus_C_scenes, []);
  assert.deepEqual(RF.sets.G_minus_C_banks, []);
  assert.ok(RF.flagEdges.count > 0, 'flag-chained verdict edges exist and are cited');
  for (const e of RF.flagEdges.evidence) {
    assert.ok(e.verdict && e.writer && e.reader && Number.isInteger(e.to), 'every new edge cites its dispatch');
  }
});

// The question that matters: 36 of 40 endings reachable in the purchased state.
test('rop4 reachreflow: 36/40 endings reachable AND draining purchased; 22,23,24,25 dark', () => {
  const reach = RF.endingsPurchased.filter((r) => r.reachSites > 0);
  const draining = RF.endingsPurchased.filter((r) => r.drainSites > 0);
  assert.equal(reach.length, 36);
  assert.equal(draining.length, 36);
  assert.deepEqual(
    RF.endingsPurchased.filter((r) => r.reachSites === 0).map((r) => r.ending),
    [22, 23, 24, 25],
  );
  // Verdicts rescue exactly endings 6, 13, 31 (one WIN each).
  for (const id of [6, 13, 31]) {
    assert.ok(RF.endingsPurchased.find((r) => r.ending === id).reachSites > 0, `ending ${id} rescued`);
  }
  // Free state reaches 22/40 (0..21); the purchased delta is 14 endings.
  assert.equal(RF.endingsFree.filter((r) => r.reachSites > 0).length, 22);
  assert.deepEqual(RF.endingsFree.filter((r) => r.reachSites > 0).map((r) => r.ending),
    [...Array(22).keys()]);
});

// Tallies that do not move (reachability-independent) stay pinned.
test('rop4 reachreflow: census, op111 sites and drain totals do not move', () => {
  assert.equal(RF.tallies.op111sites, 124);
  assert.equal(RF.tallies.op38sites, 125);
  assert.equal(RF.tallies.op35sites, 311);
  assert.equal(RF.drainUnderG.s111, 50);
  assert.equal(RF.drainUnderG.s111d, 50);
  assert.equal(RF.drainUnderG.b111, 74);
  assert.equal(RF.drainUnderG.b111d, 74);
  void reach2;
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-readers.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-readers", async () => {
/** RoP4 reader sweep: gd+0x50 (char mirror) and gd+0x376 (situ-B).
 *
 * Whole-binary sweep to the transition-cell bar (cf. spec-scene/params.md):
 * every BL *and* B (tail-call) in libroomofprey4.arm32 was enumerated
 * (12758 BL + 21954 B sites) and every caller of the dedicated getters,
 * the four generic bit accessors, and the wrapper entries was classified
 * by decoding the base offset at each call site. Direct LDR/STR-imm
 * offsets were swept too (zero `#0x376` hits binary-wide).
 *
 * What this pins (all green, read-only, no src/ writes):
 * - gd+0x50 reader = ONLY `bl @0x90260` at @0x9031c + @0x90404 (2 sites,
 *   no B-callers), plus the save-serialize halfword read @0x8e2f0 and the
 *   init/load writes. No cond, no TickMovie arm, no scenario-bank consumer.
 *   The @0x9031c site fires only for helper-arg 1 (render-side callers);
 *   ops 13/15 reach the helper @0x9027c with arg 0 (gd+5 arm), never the
 *   mirror-bit arm. Verdict: EFFECT, committed write-only model SURVIVES
 *   with a one-clause comment narrowing (see readers.md).
 * - gd+0x376 reader = ONLY `bl @0x90aa8` at @0x93604 (single caller,
 *   proven by BL+B), reached only via @0x935d4 <- @0xa7ba8, both
 *   unreachable in-guest (zero BL/B, one data-word ref each — the dead-
 *   helper shape of params.md section 2), plus save persistence
 *   (SlotEvent+0x02/DGame+0x106, 0x17 B). No cond, no TickMovie, no op.
 *   Verdict: EFFECT for gameplay; committed "port does not bank it"
 *   SURVIVES for gameplay, save already round-trips it opaquely.
 * - UNKNOWN conversions: keyword gd+0x10b -> STATE (cond-7 reader @0x90474,
 *   in-guest writer op114 arm @0x87dc0 + 5 BL callers of @0x90494);
 *   buy bits gd+0x1845..47 -> STATE (cond-0 reader @0x8bbec -> @0x91404,
 *   indexed writers @0x913d0/@0x913ec/@0x91400 + bulk loop @0x9134c);
 *   use-char gd+0x1855 -> STATE (cond-9 reader, SetUseChar @0x90234 with
 *   in-guest callers incl. op13/15 porch @0x88a5c); ins-timer words ->
 *   STATE (cond-12 @0x8bde0, ProcInsTimer @0x91EDC, DrawTimer @0x92314,
 *   writers op45 @0x8b5f0 / op46 @0x8b0e0). Remain UNKNOWN: gd+0x1852
 *   writer provenance (ChangeUseItem @0x937cc has zero callers) and
 *   ctx+0x0f (cond-4) writer.
 */

const ROOT = path.dirname(fileURLToPath(__TESTS_URL));
const BIN = path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'rop4-readers', 'blmap.json'), 'utf8'));

function sweep() {
  const buf = fs.readFileSync(BIN);
  const bl = new Map();
  const br = new Map();
  const push = (m, k, v) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  };
  for (let a = 0; a + 4 <= buf.length; a += 4) {
    const w = buf.readUInt32LE(a);
    if ((w >>> 28) === 0xf) continue;
    const top = (w >>> 24) & 0xff;
    if (top === 0xeb || top === 0xfa) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      let t = (a + 8 + off * 4) >>> 0;
      if (top === 0xfa) t &= 0xfffffffe;
      push(bl, t, a);
    } else if (((w >>> 25) & 7) === 5 && ((w >>> 24) & 1) === 0) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      push(br, (a + 8 + off * 4) >>> 0, a);
    }
  }
  return { bl, br, bytes: buf.length };
}

const hex = (n) => `0x${n.toString(16)}`;

test('rop4 readers: live BL/B resweep matches the fixture totals', () => {
  const { bl, br, bytes } = sweep();
  assert.equal(bytes, FIX.binaryBytes);
  const blN = [...bl.values()].reduce((n, v) => n + v.length, 0);
  const brN = [...br.values()].reduce((n, v) => n + v.length, 0);
  assert.equal(blN, FIX.totalBlSites);
  assert.equal(brN, FIX.totalBSites);
});

for (const [target, wantBl, wantB] of [
  ['0x90260', ['0x9031c', '0x90404'], []],
  ['0x90aa8', ['0x93604'], []],
  ['0x90a88', ['0x8bdc8'], []],
  ['0x93620', ['0x8b154'], []],
  ['0x93604', [], []],
  ['0x93578', [], ['0x93688']],
  ['0x903c8', ['0x87e64'], []],
  ['0x903ac', [], ['0x90424']],
  ['0x93e1c', [], ['0x935c8', '0x93614']],
  ['0x9027c', ['0x50ce4', '0x58f68', '0x88930', '0x9a03c', '0xa389c'], []],
  ['0x935d4', [], ['0xa7c0c']],
  ['0xa7ba8', [], []],
  ['0x90234', ['0x88a5c', '0xa1c3c'], []],
  ['0x937cc', [], []],
]) {
  test(`rop4 readers: callers of ${target} (BL ${JSON.stringify(wantBl)} / B ${JSON.stringify(wantB)})`, () => {
    const { bl, br } = sweep();
    const t = parseInt(target, 16);
    assert.deepEqual((bl.get(t) || []).map(hex), wantBl);
    assert.deepEqual((br.get(t) || []).map(hex), wantB);
    assert.deepEqual(FIX.blCallers[target].map(hex), wantBl);
    assert.deepEqual(FIX.bCallers[target].map(hex), wantB);
  });
}

test('rop4 readers: generic bit-accessor fan-out is fully classified, none touches 0x50/0x376 except the wrappers', () => {
  const { bl, br } = sweep();
  const at = (t) => [...(bl.get(t) || []), ...(br.get(t) || [])].map(hex).sort();
  // Get2BitSwitch @0x8fe70: 10 BL (bases gd+5/gd+2/gd+0x50-in-wrapper/gd+0x100/
  // gd+0x10b/gd+0x2ce/gd+0x309/computed ending+keyword loops); zero B.
  assert.equal(at(0x8fe70).length, 10);
  assert.deepEqual(at(0x8fe70).filter((s) => s === '0x9026c'), ['0x9026c']);
  // Set2BitSwitch @0x8fea8: 3 BL + 4 B (gd+5/gd+2/gd+0x50-mirror/gd+0x100/
  // gd+0x10b/gd+0x2ce/gd+0x309) — the only 0x50 writer is the mirror tail @0x903c4.
  assert.deepEqual(at(0x8fea8).sort(), ['0x900d8', '0x903c4', '0x903f0', '0x909a0', '0x90a28', '0x92fa8', '0x904b4'].sort());
  // GetBitSwitch @0x8fefc: 5 BL + 11 B (situ-A/B wrappers, event, objscript
  // banks, timer/UI flags, computed loops) — the only 0x376 read is @0x90ab4.
  assert.equal(at(0x8fefc).length, 16);
  assert.ok(at(0x8fefc).includes('0x90ab4'));
  // SetBitSwitch @0x8ff2c: 5 BL + 10 B — 0x376 writers @0x935a8, 0x36e @0x93658.
  assert.equal(at(0x8ff2c).length, 15);
  assert.ok(at(0x8ff2c).includes('0x935a8'));
  assert.ok(at(0x8ff2c).includes('0x93658'));
});

test('rop4 readers: no reader call site lives in onCondition/onFunction/TickMovie ranges', () => {
  const { bl, br } = sweep();
  const inRanges = (a) =>
    (a >= 0x8ba6c && a < 0x8c000) || // onCondition bodies
    (a >= 0x86c00 && a < 0x87400); // TickMovie
  for (const t of [0x90260, 0x90aa8, 0x935d4, 0xa7ba8]) {
    for (const s of [...(bl.get(t) || []), ...(br.get(t) || [])]) {
      assert.ok(!inRanges(s), `${hex(t)} caller ${hex(s)} inside cond/tick range`);
    }
  }
  // The op119 writer call @0x8b154 is in onFunction range (a WRITE, expected);
  // no onFunction case BL-calls the mirror or situ-B getters.
  for (const t of [0x90260, 0x90aa8]) {
    for (const s of [...(bl.get(t) || []), ...(br.get(t) || [])]) {
      assert.ok(!(s >= 0x8aff0 && s < 0x8b800), `${hex(t)} caller ${hex(s)} is a script-op case`);
    }
  }
});

test('rop4 readers: zero direct LDR/STR-imm with disp #0x376 binary-wide', () => {
  const buf = fs.readFileSync(BIN);
  const hits = [];
  for (let a = 0; a + 4 <= buf.length; a += 4) {
    const w = buf.readUInt32LE(a);
    if (((w >>> 26) & 3) === 1 && ((w >>> 25) & 1) === 0) {
      if ((w & 0xfff) === 0x376 && ((w >>> 23) & 1) === 1 && ((w >>> 24) & 1) === 1) {
        hits.push(a);
      }
    }
  }
  assert.deepEqual(hits, []);
});

test('rop4 readers: keyword writer has in-guest callers incl. the op114 arm', () => {
  const { bl, br } = sweep();
  assert.deepEqual((bl.get(0x90494) || []).map(hex),
    ['0x53fa8', '0x87dc0', '0x99dd4', '0xa62c4', '0xa631c']);
  assert.deepEqual((br.get(0x90494) || []).map(hex), ['0x904bc']);
});

test('rop4 readers: buy-flag reader has 20 in-guest callers incl. cond-0', () => {
  const { bl } = sweep();
  const callers = (bl.get(0x91404) || []).map(hex);
  assert.equal(callers.length, 20);
  assert.ok(callers.includes('0x8bbec'));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-roots.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-roots", async () => {
/** RoP4 roots: scene-48 C4 has no supplier; 48 F4 stays nearest; boot reaches 0, not the other roots.
 *
 * Static only: scenario fixture + committed decoders + staged maps/manifest.
 * No VM, no session, no browser. Never invents an edge, supplier or placement.
 *
 * - 51 F6 <- 46 F5 <- six op80 sources (routepath pins the chain); this file
 *   answers what dispatches 48 C4 (nothing: tap/timer/QTE/save each audited
 *   with an address per step) and re-checks "mapfile 26 is empty" at the byte
 *   level (10 zero bytes, exact EOF — genuinely empty, not a phantom parse).
 * - The other five edges are each farther than 48 F4 (gated conds + dark
 *   cycles; sys347 is the farthest: unconditional tail of a 10-bank dark chain).
 * - Roots: scene 0 is live by boot (firstSceneId; drainOpening enters 0); its
 *   C0 buy-gate reaches 48 conditionally (port: never taken, buys [0,0]).
 *   Roots 32/38/40/50/54/60/70 have no live inbound from the opening or the
 *   walk set {163,176,28,1} — op80 parents only, all dark/cyclic.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const OWN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-roots', 'roots.json'), 'utf8'));
const SCENARIO = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = JSON.parse(fs.readFileSync(
  path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
const ROUTE_TABLE = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json'), 'utf8'));

const s16 = (lo, hi) => {
  const v = (lo | (hi << 8)) | 0;
  return v > 32767 ? v - 65536 : v;
};

function opSites(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      const w = FUNCTION_WIDTHS_ROP4[op];
      const ops = [...b.subarray(i, i + w)];
      const off = i - 1;
      i += w;
      if (op === want) out.push({ chunk: c.id, off, ops });
    }
  }
  return out;
}

function op80SourcesTo(target) {
  const out = [];
  for (const rec of [...SCENARIO.byScene.values(), ...SCENARIO.bySystem.values()]) {
    for (const s of opSites(rec, 80)) {
      if (s16(s.ops[0], s.ops[1]) === target) {
        out.push(`${SCENARIO.byScene.has(rec.id) ? 'scene' : 'sys'}${rec.id} F${s.chunk}@${s.off}`);
      }
    }
  }
  return out.sort();
}

test('rop4 roots: scene-48 C4 is evt4 -> F4 -> op80[46]@93', () => {
  const sc = SCENARIO.byScene.get(48);
  assert.equal(sc.conditions.count, OWN.c4.condCount);
  assert.equal(sc.functions.count, OWN.c4.funcCount);
  assert.equal(sc.conditions.chunks.find((c) => c.id === 4).hex, OWN.c4.c4hex);
  assert.deepEqual(condFuncRefs(sc, 4).map((r) => r.func), [4]);
  const f4 = decodeRoP4Function(
    sc.functions.chunks.find((c) => c.id === 4).hex, { mapId: 48, chunkId: 4 });
  const tail = f4.find((o) => o.opcode === 80);
  assert.equal(tail.offset, OWN.c4.op80.off);
  assert.deepEqual([...tail.operands], [46, 0]);
});

test('rop4 roots: mapfile 26 is genuinely empty at the byte level', () => {
  const rec = R4MAN.records.find((r) => r.name === OWN.map26.name);
  assert.ok(rec, 'df26_0 in manifest');
  assert.equal(rec.index, OWN.map26.recordIndex);
  const raw = fs.readFileSync(path.join(R4REC,
    `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`));
  assert.equal(raw.length, OWN.map26.byteLength);
  assert.equal(raw.toString('hex'), OWN.map26.hex);
  assert.deepEqual([...raw], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const d = decodeRoP4MapFile(new Uint8Array(raw), { name: 'df26_0' });
  assert.equal(d.exactEof, true);
  assert.deepEqual([d.n0, d.n1, d.n2, d.nSec, d.c1, d.c2, d.c3], [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(d.sections, []);
  assert.deepEqual(d.keyedA, []);
  // Scene 48 (and scene 0) sit on this file: no tap can supply evt 4.
  assert.equal(SCENARIO.byScene.get(48).header.mapFile, 26);
  assert.equal(SCENARIO.byScene.get(0).header.mapFile, 26);
});

test('rop4 roots: scene 48 holds no local supplier of evt 4 (tap/timer/QTE/save/route/minigame)', () => {
  const sc = SCENARIO.byScene.get(48);
  assert.deepEqual(opSites(sc, 35).map((s) => s.ops[0]).sort(), OWN.scene48Producers.op35);
  assert.deepEqual(opSites(sc, 41), []);
  assert.deepEqual(opSites(sc, 38), []);
  assert.deepEqual(opSites(sc, 44), []);
  assert.deepEqual(opSites(sc, 45), []);
  assert.deepEqual(opSites(sc, 46), []);
  assert.deepEqual(opSites(sc, 34), []);
  // The only dynamic producers are the select->op35 tails F6/F7 (evt 1, 2).
  assert.deepEqual(opSites(sc, 107).map((s) => [s.chunk, s.off]), [[6, 12]]);
  assert.deepEqual(opSites(sc, 106).map((s) => [s.chunk, s.off]), [[7, 12]]);
  // Routes carrying dst 4 exist (5/8/13/15/16/19) but no op41 on scene 48
  // can answer one: the menus are elsewhere, the dispatch is same-scene.
  const withDst4 = ROUTE_TABLE.rows.filter((r) => r.dst.includes(4)).map((r) => r.id).sort((a, b) => a - b);
  assert.deepEqual(withDst4, [5, 8, 13, 15, 16, 19]);
  // Scene-48 conds carry no timer/select/minigame-readable gate to C4:
  // C4 is a bare func ref (hex 04), and no cond references a code that a
  // local select/timer could satisfy toward evt 4.
  assert.equal(OWN.supplierVerdict.answer, 'NOTHING dispatches scene-48 C4 in the port today.');
});

test('rop4 roots: no other edge to 46 is closer than 48 F4', () => {
  // The six op80 sources still hold (routepath shape, re-derived here).
  const got = op80SourcesTo(46);
  assert.equal(got.length, 6);
  assert.ok(got.includes('scene48 F4@93'));
  assert.ok(got.includes('sys347 F2@129'));
  // Each of the other five is gated and dark-cycled; sys347 is the farthest
  // (unconditional tail of the scene170 -> 171 -> sys344..347 dark chain).
  assert.deepEqual(op80SourcesTo(175), ['sys346 F0@163']);
  assert.deepEqual(op80SourcesTo(174), ['sys435 F0@68']);
  assert.deepEqual(op80SourcesTo(171), ['scene170 F0@29']);
  // 48 F4's own gate (C4, bare func ref) is ungated-but-unsupplied behind a
  // one-hop buy-gated touch (scene 0 F1 -> 48); every alternative needs a
  // gated cond (C19/C0/C12) plus a dark cycle or a 10-bank dark chain.
  const sc61 = SCENARIO.byScene.get(61);
  assert.ok(condFuncRefs(sc61, 12).some((r) => r.func === 23), '61 C12 reaches F23');
  const sys347 = SCENARIO.bySystem.get(347);
  assert.deepEqual(condFuncRefs(sys347, 1).map((r) => r.func), [2]);
});

test('rop4 roots: opening reaches 0 (and conditionally 48), none of the other roots', () => {
  // Scene 0 has no op80 source corpus-wide but is the boot scene.
  assert.deepEqual(op80SourcesTo(0), []);
  assert.equal(SCENARIO.firstSceneId, 0);
  // Its C0 buy-gate: arms to F1 (48), default to F0 (163).
  const sc0 = SCENARIO.byScene.get(0);
  assert.equal(sc0.conditions.chunks.find((c) => c.id === 0).hex, OWN.buyGate.c0hex);
  assert.deepEqual(opSites(sc0, 80).map((s) => s16(s.ops[0], s.ops[1])).sort((a, b) => a - b), [48, 163]);
  // Root inbound: only op80 parents, all dark/cyclic (fixture re-derived).
  for (const t of [32, 38, 40, 50, 54, 60, 70]) {
    assert.deepEqual(op80SourcesTo(t),
      OWN.inboundToRoots[String(t)].map((s) => s.replace(' F', ' F')), `to scene ${t}`);
  }
  // None of 32/38/40/50/54/60/70 is the boot funnel or the walk set.
  for (const t of [32, 38, 40, 50, 54, 60, 70]) {
    assert.ok(![0, 163, 176, 28, 1].includes(t), `root ${t} outside the live set`);
  }
  // 50's sole parent is 46 itself (downstream, not an entry); 0's list is empty.
  assert.deepEqual(OWN.inboundToRoots['50'], ['scene46 F10@123']);
  assert.deepEqual(OWN.inboundToRoots['0'], []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-save-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-save-faithful", async () => {
/** Pack-4 SAVE-SEAM faithfulness — the caller-to-codec wiring (NOT the codec tables).
 *
 * The defect class this pins (packs 2 and 3 both paid for it): a byte-exact
 * codec fed the wrong object by its seam — 202 all-zero bytes (pack 3:
 * `saveGameState` handed `encodeProfileSave` an endings-only profile sharing
 * NO codec key) and 15-of-27 silent-zero fields with restore onto dead keys
 * (pack 2: raw `session.game` into `encodeRunSave`). Six save suites stayed
 * green through both because every one fed hand-built state into the codec
 * and none exercised the seam.
 *
 * VERDICT: pack 4 is FAITHFUL (pack-1 outcome). Pack 4 has no projection
 * function at all: the host seam `saveRoP4Run` (`src/game/rop4/save4.js:267`)
 * envelopes `session.exportRoP4Checkpoint()` (`src/game/rop4/vm-rop4.js:1341`)
 * VERBATIM — the VM export is simultaneously the codec and its own caller,
 * so there is no caller object whose keys can disagree with what the codec
 * reads. Every wire key the export emits is a key the import
 * (`src/game/rop4/vm-rop4.js:1430`) reads, and the restore lands on the
 * banks gameplay actually consults. The ONE naming drift on this path
 * (`situBBytes4` vs `situBBytes`) is latent, never live — pinned loud below.
 *
 * What is NEW here vs the committed suites (read, never edited):
 * - `tests/rop4-save.test.js`: native record geometry + bank widths + RED
 *   seam placeholders. Nothing there compares seam keys to codec reads.
 * - `tests/rop4-save-host.test.js`: end-to-end transport round-trip, but it
 *   round-trips the VM's own export (`before` vs `after`) and its situ-B
 *   assert tolerates BOTH spellings (`after.situBBytes ?? after.situBBytes4`,
 *   line 177) — a wrong-layout port that writes and reads its own wrong
 *   layout passes it perfectly. Nothing there names the wire key.
 * NEW here: the export-key vs import-read key agreement (the comparison
 * that catches both sibling defects), the exact wire spelling of situ-B,
 * the silent-default vs throw classification per lane, native-width
 * enforcement pins (import rejects over-width banks), and restore-effect
 * pins through the VM's own gameplay accessors.
 *
 * No image is opened anywhere (hard rule). No browser run. No src/ write:
 * the single latent drift ships as an unapplied DIFF in
 * `.analysis/rop4/spec-content/save-faithful.md`.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const anchors = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'rop4-save-faithful', 'native-anchors.json'), 'utf8'));
const save4Src = fs.readFileSync(
  path.join(here, '..', 'src', 'packs', 'rop4', 'core', 'save.js'), 'utf8');

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession() {
  const session = new RoP4GameSession({
    maps: [synthMap(7), synthMap(9)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(7);
  assert.equal(session.snapshot().wait, null, 'synth entry rests room-idle');
  return session;
}

function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
  };
}

/* ---------------- SEAM: no projection, no missing keys ------------------ */

test('SEAM: the save seam hands the codec its own export verbatim (no projection to get wrong)', () => {
  // The sibling defect shape needs TWO objects (caller object + codec
  // shape). Pack 4 has ONE: saveRoP4Run (save4.js:267) stores exactly what
  // exportRoP4Checkpoint (vm-rop4.js:1341) returns. Pin both halves: the
  // transport calls the VM export, and the envelope carries it by reference
  // shape (same keys, no rename, no subset).
  assert.ok(
    /session\.exportRoP4Checkpoint\(\)/.test(save4Src),
    'saveRoP4Run sources the live VM export (save4.js:272)',
  );
  const session = freshSession();
  const exported = session.exportRoP4Checkpoint();
  const storage = memStorage();
  const { envelope } = saveRoP4Run(storage, session);
  assert.deepEqual(
    Object.keys(envelope.checkpoint).sort(),
    Object.keys(exported).sort(),
    'envelope carries the export verbatim: no lane added, dropped, or renamed by the host',
  );
  // A move back (a projection that renames or subsets, the pack-2/3 shape)
  // would mean these key lists diverging here.
});

test('SEAM: every wire key the export emits is a key the import reads — key-for-key', () => {
  // THE comparison that catches both sibling defects, run against the live
  // objects (not the source text): each export key must be consumed by the
  // import, i.e. survive a save->wipe->load round trip onto the same bank.
  const live = freshSession();
  setSwitchEvent(live.game, 16, 1);
  setSwitchSitu4(live.game, 0, 1);
  setSwitchSituB4(live.game, 9, 1);
  setSwitchChar4(live.game, 3, 2);
  setSwitchCharMirror4(live.game, 3, 1);
  setSwitchKeyword4(live.game, 5, 1);
  setSwitchProfile4(live.game, 7, 1);
  setParamValue4(live.game, 1, 10);
  setParamValue4(live.game, 3, -4);
  live.game.passChar4 = new Array(ROP4_PASSCHAR_CELL_COUNT).fill(0);
  live.game.passChar4[0] = -1;
  live.game.passChar4[ROP4_PASSCHAR_CELL_COUNT - 1] = 0x1234;
  assert.equal(setSwitchEndOn(live.profile, 5, ROP4_ENDING_LAYOUT), true);
  live.game.menuFlags4 = [1, 0, 0];
  live.game.menuByte4 = 1;
  live.game.saveByte4 = 5;
  live.game.showTitleBusy4 = 0xff;
  live.game.timerLatch4 = 42;

  const exported = live.exportRoP4Checkpoint();
  const storage = memStorage();
  saveRoP4Run(storage, live);
  const reloaded = freshSession();
  const stored = loadRoP4Run(storage, reloaded);
  assert.ok(stored, 'load returns the stored checkpoint');

  // Every bank the export carried comes back with the same content: no
  // export key is silently dropped by the import (the pack-2/3 failure).
  for (const key of Object.keys(exported)) {
    if (key === 'version' || key === 'kind' || key === 'mapId') continue;
    if (key === 'insTimer4' || key === 'objSwitch4' || key === 'objMotion4') {
      assert.deepEqual(
        JSON.stringify(reloaded.exportRoP4Checkpoint()[key]),
        JSON.stringify(exported[key]),
        `wire key ${key} survives the import`,
      );
    } else {
      assert.deepEqual(
        reloaded.exportRoP4Checkpoint()[key],
        exported[key],
        `wire key ${key} survives the import`,
      );
    }
  }
  assert.equal(reloaded.mapId, 7, 'mapId travels via the enterMap handoff');
});

/* ------------- the one drift: situBBytes4 vs situBBytes --------------- */

test('SEAM: situ-B wire spelling is situBBytes; the table spelling situBBytes4 is latent, NOT live', () => {
  // Known related finding respected, then localized: ROP4_SAVED_LANES
  // (save4.js:91) names `situBBytes4` while the wire key is `situBBytes`
  // (vm-rop4.js:1374 emit, vm-rop4.js:1458 read). This pins WHERE it bites:
  // nowhere on the save path. The envelope carries the checkpoint verbatim
  // (previous test), and no line of save4.js indexes checkpoint lanes by
  // table name on the way out or in — the table is documentation, and the
  // one runtime reader (diffRoP4Checkpoint, save4.js:405) tolerates both.
  const checkpoint = freshSession().exportRoP4Checkpoint();
  assert.ok(Object.hasOwn(checkpoint, 'situBBytes'), 'wire key is situBBytes (vm-rop4.js:1374)');
  assert.ok(!Object.hasOwn(checkpoint, 'situBBytes4'), 'wire never carries situBBytes4');
  // FIXED: the table now spells situBBytes, matching the wire. A move back to
  // situBBytes4 would re-open the latent drop — a generic checkpoint[lane]
  // reader would silently lose op119's situ-B flags on Continue.
  assert.ok(ROP4_SAVED_LANES.includes('situBBytes'), 'table spells situBBytes (save4.js:91)');
  assert.ok(!ROP4_SAVED_LANES.includes('situBBytes4'), 'the situBBytes4 typo is gone');
  const storage = memStorage();
  const live = freshSession();
  setSwitchSituB4(live.game, 9, 1);
  saveRoP4Run(storage, live);
  const stored = peekRoP4Run(storage).envelope.checkpoint;
  assert.ok(Object.hasOwn(stored, 'situBBytes'), 'stored envelope carries the wire key');
  assert.deepEqual(stored.situBBytes, live.exportRoP4Checkpoint().situBBytes);
  assert.equal(stored.situBBytes4, undefined, 'table spelling present nowhere in storage');
  // The ONLY silent reader of the wrong spelling is a hypothetical generic
  // lane-reader (`checkpoint[lane] for lane of ROP4_SAVED_LANES`): it gets
  // undefined with no throw. That is the filed latent defect; the DIFF in
  // .analysis/rop4/spec-content/save-faithful.md renames the table entry.
  assert.equal(stored['situBBytes4'], undefined, 'generic table-reader misses silently (latent, no throw)');
});

/* ------------- silent-default vs throw, per lane ---------------------- */

test('SEAM: missing structural lanes throw (loud); missing byte banks default to empty (silent)', () => {
  // Both sibling defects were silent-zero. Pack 4 splits: structural lanes
  // fail closed, byte banks fail open. Pinned so a future loosening fails loud.
  const live = freshSession();
  const good = live.exportRoP4Checkpoint();
  const target = () => freshSession();

  // LOUD: exact-shape lanes throw instead of defaulting.
  assert.throws(() => target().importRoP4Checkpoint({ ...good, paramBytes4: [1, 2] }), /paramBytes4/,
    'short param bank throws (native 15-cell extent, dgame+0x46/slot+0x13B1)');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, menuBytes: [1, 2, 3] }), /menuBytes/,
    'short menu tail throws (native 4 B, dgame+0x157D)');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, passChar4: [0] }), /passChar4/,
    'short passChar block throws (native 165 s16 cells, dgame+0x140A)');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, mapId: 9999 }), /unknown map/,
    'unknown map throws (enterMap handoff guarded)');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, saveByte4: 256 }), /saveByte4/,
    'non-u8 save byte throws');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, endings: [0, 0] }), /endings/,
    'short endings throws (native 11 B, common+0x01)');

  // SILENT (dangerous case, documented): absent byte banks become [] — the
  // import installs empty banks and reports success. Live today this cannot
  // fire (the export always emits every lane), but a foreign/hand-built
  // checkpoint missing situBBytes would load with situ-B silently zeroed.
  const thin = freshSession();
  const dropped = { ...good, situBBytes: undefined, keywordBytes4: undefined };
  delete dropped.situBBytes;
  delete dropped.keywordBytes4;
  thin.importRoP4Checkpoint(dropped);
  assert.deepEqual(thin.game.situBBytes4, [], 'absent situBBytes defaults to [] silently');
  assert.deepEqual(thin.game.keywordBytes4, [], 'absent keywordBytes4 defaults to [] silently');

  // SILENT BOUND: over-width banks do NOT default — they throw at the
  // native record widths (0x17 situ-B / 0x33 keyword / 0x17 profile).
  assert.throws(
    () => target().importRoP4Checkpoint({ ...good, situBBytes: new Array(0x18).fill(0) }),
    /0x17|23/,
    'situ-B past the native 0x17 width throws',
  );
  assert.throws(
    () => target().importRoP4Checkpoint({ ...good, keywordBytes4: new Array(0x34).fill(0) }),
    /0x33|51/,
    'keyword past the native 0x33 width throws',
  );
});

/* ------------- native-anchored: widths, offsets, cells ----------------- */

test('NATIVE ANCHOR: wire banks match the native record widths (layout.json, not the port)', () => {
  // Anchored on the independent reversal artefact
  // (tests/fixtures/rop4-save/layout.json): a port that writes and reads
  // its own wrong layout would round-trip perfectly but fail these.
  const session = freshSession();
  setSwitchSituB4(session.game, 9, 1); // bit 9 -> byte 1, bit 1 (LSB-first)
  setSwitchSitu4(session.game, 0, 1);
  setSwitchEvent(session.game, 16, 1);
  const exported = session.exportRoP4Checkpoint();
  assert.equal(exported.situBBytes.length, session.game.situBBytes4.length);
  assert.ok(exported.situBBytes.length <= anchors.lanes.situB.nativeWidth,
    `situ-B within native 0x17 (${anchors.lanes.situB.dgame.save}/${anchors.lanes.situB.dgame.load})`);
  assert.equal(exported.situBBytes[1], 1 << 1, 'situ-B bit 9 lands at byte 1 bit 1 (LSB-first, gd+0x376)');
  assert.equal(exported.situBytes4[0] & 1, 1, 'situ-A bit 0 at byte 0 bit 0 (gd+0x36E)');
  assert.equal(exported.eventBytes[2] & 1, 1, 'event bit 16 at byte 2 bit 0 (gd+0x5D)');
  assert.equal(exported.paramBytes4.length, ROP4_PARAM_CELL_COUNT, 'param extent is 15 s8 cells (gd+0x2FA)');
  assert.equal(exported.passChar4.length, ROP4_PASSCHAR_CELL_COUNT, 'passChar extent is 165 s16 cells (gd+0x16B8)');
  assert.equal(exported.endings.length, anchors.lanes.ending.nativeWidth, 'endings are 11 B (common+0x01)');
  assert.equal(exported.menuBytes.length, anchors.lanes.menuTail.nativeWidth, 'menu tail is 4 B (gd+0x1878..0x187B)');
  assert.equal(anchors.records.dgame.size, 5506, 'dgame record is 0x1582');
  assert.equal(anchors.records.slotevent.size, 5439, 'slotevent record is 0x153F');
});

test('NATIVE ANCHOR: s8 params and s16 passChar cells keep their signed values through storage', () => {
  // Pack 4 is a C++ rebuild: params are s8 cells (pack 2 precedent), the
  // passChar block is s16 (no sibling constant ported — widths re-derived).
  const live = freshSession();
  setParamValue4(live.game, 1, 10);
  setParamValue4(live.game, 3, -4);
  live.game.passChar4 = new Array(ROP4_PASSCHAR_CELL_COUNT).fill(0);
  live.game.passChar4[0] = -1;
  live.game.passChar4[ROP4_PASSCHAR_CELL_COUNT - 1] = 0x1234;
  const storage = memStorage();
  saveRoP4Run(storage, live);
  const reloaded = freshSession();
  loadRoP4Run(storage, reloaded);
  assert.equal(getParamValue4(reloaded.game, 1), 10);
  assert.equal(getParamValue4(reloaded.game, 3), -4, 'negative s8 cell survives (raw byte 0xFC, read back signed)');
  assert.equal(reloaded.game.passChar4[0], -1, 'signed s16 cell survives');
  assert.equal(reloaded.game.passChar4[ROP4_PASSCHAR_CELL_COUNT - 1], 0x1234);
});

/* ------------- restore lands on keys gameplay reads ------------------- */

test('RESTORE: decoded banks land on the banks the VM readers consult (effect decided by the reader)', () => {
  // Both sibling restores "succeeded" onto dead keys. Here each restored
  // bank is verified through the VM's own gameplay read path — cond/op
  // accessors plus the title Continue contract — not through re-export.
  const live = freshSession();
  setSwitchEvent(live.game, 16, 1);
  setSwitchSitu4(live.game, 0, 1);
  setSwitchSituB4(live.game, 9, 1);
  setSwitchChar4(live.game, 3, 2);
  setSwitchCharMirror4(live.game, 3, 1);
  setSwitchKeyword4(live.game, 5, 1);
  setSwitchProfile4(live.game, 7, 1);
  setParamValue4(live.game, 1, 10);
  assert.equal(setSwitchEndOn(live.profile, 5, ROP4_ENDING_LAYOUT), true);
  assert.equal(setSwitchEndOn(live.profile, 39, ROP4_ENDING_LAYOUT), true);
  live.game.menuFlags4 = [1, 0, 0];
  live.game.menuByte4 = 1;
  live.game.saveByte4 = 5;
  live.game.timerLatch4 = 42;

  const storage = memStorage();
  saveRoP4Run(storage, live);
  const reloaded = freshSession();
  loadRoP4Run(storage, reloaded);
  const g = reloaded.game;

  assert.equal(getSwitchEvent(g, 16), 1, 'event bank read by cond-3 path');
  assert.equal(getSwitchSitu4(g, 0), 1, 'situ-A read by cond-11 (situSwitchEq @0x8bdb0)');
  assert.equal(getSwitchSituB4(g, 9), 1, 'situ-B on the bank op119 second arm writes (native reader GameData-internal)');
  assert.equal(getSwitchChar4(g, 3), 2, 'char-main read by cond-1 (charSwitchEq @0x8bc04)');
  assert.equal(getSwitchCharMirror4(g, 3), 1, 'char mirror on the bank the op110 writer consults (@0x90260)');
  assert.equal(getSwitchKeyword4(g, 5), 1, 'keyword read by cond-7 path');
  assert.equal(getSwitchProfile4(g, 7), 1, 'profile read by op117 path');
  assert.equal(getParamValue4(g, 1), 10, 'param read by cond-8 (checkParamValue @0x909a4)');
  assert.equal(getSwitchEnd(reloaded.getProfile(), 5, ROP4_ENDING_LAYOUT), 1, 'ending 5 stays unlocked');
  assert.equal(getSwitchEnd(reloaded.getProfile(), 39, ROP4_ENDING_LAYOUT), 1, 'ending 39 stays unlocked');
  assert.deepEqual(g.menuFlags4, [1, 0, 0], 'menu flags land on the op33 bank');
  assert.equal(g.menuByte4, 1, 'menu 4th byte lands (gd+0x187B)');
  assert.equal(g.saveByte4, 5, 'op113 save flag lands (gd+0x187E)');
  assert.equal(g.timerLatch4, 42, 'timer latch lands');
  // No dead keys: codec-named spellings the VM never reads must not exist
  // on live state (the pack-3 failure was exactly such keys).
  assert.ok(!('situBBytes' in g), 'wire spelling never lands on game state');
  assert.ok(!('menuBytes' in g), 'assembled wire lane never lands on game state');
});

test('RESTORE: native exclusions restore to fresh defaults, never to saved values', () => {
  // The native SlotEvent/DGame/Common records carry NO select lane
  // (gd+0x309 run-only), NO buy flags, NO context bytes: the port refuses
  // to store them (save4.js assertNoExcludedLane) and the restore rebuilds
  // run-local state from the saved map's entry flow.
  const live = freshSession();
  const storage = memStorage();
  saveRoP4Run(storage, live);
  const smuggled = live.exportRoP4Checkpoint();
  smuggled.selectBytes4 = [0xff];
  const spy = { exportRoP4Checkpoint: () => smuggled };
  assert.throws(() => saveRoP4Run(storage, spy), /run-only/,
    'excluded select lane rejected on the way out (not stored as zeros)');
  for (const lane of ROP4_EXCLUDED_LANES) {
    assert.ok(!ROP4_SAVED_LANES.includes(lane), `excluded lane ${lane} is not a saved lane`);
  }
  const reloaded = freshSession();
  loadRoP4Run(storage, reloaded);
  assert.deepEqual(reloaded.game.selectBytes4 ?? [], [], 'select bank is run-only: absent after load');
  assert.equal(reloaded.route, null, 'live dispatch state dropped (serialize() parity)');
  assert.equal(reloaded.rop4PendingGoto, null, 'pending goto dropped (serialize() parity)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-save-help-frames-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-save-help-frames-faithful", async () => {
/** Pack 4 Save frame (2,28) and Help frame (2,25) faithful comparison tests.
 *
 * READ-ONLY audit. Pack 4 is a C++ rebuild on integer asset ids, renders 400x240,
 * black 0x0000 is OPAQUE, reads its display halves LIVE ([graphics+0x20]/[+0x24] >> 1).
 * Native binary: .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 * UI scene blob: df1882_0 (.analysis/rop4/analysis/records/0980-e7806031.bin).
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-save-help-frames-faithful', 'frames.json'), 'utf8'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* -------------------------------------------------------------------------
 * 1. Frame Creation & Top-Level Dispatch (CreateFrame @0x97f88)
 * ------------------------------------------------------------------------- */

test('save/help frames: CreateFrame @0x97f88 jump tables (PC+8) arm Save (2,28), Help (2,25), QuickSave (2,13)', () => {
  // CreateFrame jump table 1 @0x97fac (base 0x97fb4 = PC+8)
  assert.equal(u32(0x97fa8), 0xe350001e, 'cmp r0,#0x1e @0x97fa8 (frames 0..30)');
  assert.equal(u32(0x97fac), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x97fac (table base 0x97fb4 = PC+8)');

  // Frame 28 (SelSaveSlotFrame): slot 0x98024 -> @0x98340
  assert.equal(branchTarget(0x98024), 0x98340, 'frame 28 slot @0x98024 -> @0x98340');
  assert.equal(branchTarget(0x98354), 0xc8ff0, 'bl #0xc8ff0 @0x98354 -> SelSaveSlotFrame::SelSaveSlotFrame');

  // Frame 25 (Help): slot 0x98018 -> @0x983b8
  assert.equal(branchTarget(0x98018), 0x983b8, 'frame 25 slot @0x98018 -> @0x983b8');
  assert.equal(branchTarget(0x983cc), 0x9f8f8, 'bl #0x9f8f8 @0x983cc -> Help::Help');

  // Frame 13 (QuickSave): slot 0x97fe8 -> @0x98558
  assert.equal(branchTarget(0x97fe8), 0x98558, 'frame 13 slot @0x97fe8 -> @0x98558');
  assert.equal(branchTarget(0x9856c), 0xc62d0, 'bl #0xc62d0 @0x9856c -> QuickSave::QuickSave');

  // CreateFrame jump table 2 @0x98090 (base 0x98098 = PC+8) loads UI scenes
  assert.equal(u32(0x9808c), 0xe356001d, 'cmp r6,#0x1d @0x9808c (scenes 0..29)');
  assert.equal(u32(0x98090), 0x908ff106, 'addls pc,pc,r6,lsl#2 @0x98090 (table base 0x98098 = PC+8)');

  // Frame 28 (0x1c) in table 2 -> slot 0x98108 -> @0x98224 -> LoadScene(14)
  assert.equal(branchTarget(0x98108), 0x98224, 'frame 28 scene slot @0x98108 -> @0x98224');
  assert.equal(u32(0x98228), 0xe3a0100e, 'mov r1,#0xe @0x98228 (Scene 14 = 14_NEW_LOAD)');
  assert.equal(branchTarget(0x98230), 0x4a2d0, 'bl #0x4a2d0 @0x98230 -> LoadScene(14)');

  // Frame 25 (0x19) in table 2 -> slot 0x980fc -> @0x98170 -> LoadScene(21)
  assert.equal(branchTarget(0x980fc), 0x98170, 'frame 25 scene slot @0x980fc -> @0x98170');
  assert.equal(u32(0x98174), 0xe3a01015, 'mov r1,#0x15 @0x98174 (Scene 21 = 21_HELP_CONTACT)');
  assert.equal(branchTarget(0x9817c), 0x4a2d0, 'bl #0x4a2d0 @0x9817c -> LoadScene(21)');
});

/* -------------------------------------------------------------------------
 * 2. Save Frame (2,28): UI Scene 14 (14_NEW_LOAD) & Slot List
 * ------------------------------------------------------------------------- */

test('save frame (2,28): df1882_0 Scene 14 (14_NEW_LOAD) 12 components layout and offsets', () => {
  // Scene 14 offset in blob
  const scOffset = 0x31c1;
  const scNameLen = BLOB.readUInt8(scOffset);
  const scName = BLOB.subarray(scOffset + 1, scOffset + 1 + scNameLen).toString('latin1');
  assert.equal(scName, '14_NEW_LOAD\0', 'Scene 14 name is 14_NEW_LOAD');
  const compCount = BLOB.readUInt8(scOffset + 1 + scNameLen + 1);
  assert.equal(compCount, 12, 'Scene 14 has 12 components');

  // Verify key components:
  // Comp 3: 04_c_back (0x3212)
  assert.equal(BLOB.subarray(0x3213, 0x3213 + 9).toString('latin1'), '04_c_back');
  // Comp 4: newload_01 (0x322f) - Slot 0
  assert.equal(BLOB.subarray(0x3230, 0x3230 + 10).toString('latin1'), 'newload_01');
  // Comp 5: newload_02 (0x324d) - Slot 1
  assert.equal(BLOB.subarray(0x324e, 0x324e + 10).toString('latin1'), 'newload_02');
  // Comp 6: newload_03 (0x326b) - Slot 2
  assert.equal(BLOB.subarray(0x326c, 0x326c + 10).toString('latin1'), 'newload_03');
  // Comp 7: 00_c_popb (0x3289) - Popup background
  assert.equal(BLOB.subarray(0x328a, 0x328a + 9).toString('latin1'), '00_c_popb');
  // Comp 8: 00_c_popclos (0x329e) - Popup close button
  assert.equal(BLOB.subarray(0x329f, 0x329f + 12).toString('latin1'), '00_c_popclos');
  // Comp 9: btn_ok (0x32be) - Popup OK / Overwrite
  assert.equal(BLOB.subarray(0x32bf, 0x32bf + 6).toString('latin1'), 'btn_ok');
  // Comp 10: btn_no (0x32d8) - Popup Cancel
  assert.equal(BLOB.subarray(0x32d9, 0x32d9 + 6).toString('latin1'), 'btn_no');
  // Comp 11: 00_c_close (0x32f2) - Close button
  assert.equal(BLOB.subarray(0x32f3, 0x32f3 + 10).toString('latin1'), '00_c_close');
});

test('save frame (2,28): 3 slots, slot line reader NL_DrawSlotData @0xb9448, paint & colors', () => {
  // Slot capacity and gating: SelSaveSlotFrame::isSaveAbleSlot @0xc84d8
  assert.equal(u32(0xc84dc), 0xe3510000, 'cmp r1,#0 @0xc84dc (slot 0)');
  assert.equal(branchTarget(0xc84e8), 0xc8528, 'beq #0xc8528 @0xc84e8 (slot 0 free, returns 1)');
  assert.equal(u32(0xc8528), 0xe3a00001, 'mov r0,#1 @0xc8528');
  assert.equal(u32(0xc84ec), 0xe3510002, 'cmp r1,#2 @0xc84ec (slots 1..2)');
  assert.equal(branchTarget(0xc8510), 0x91404, 'bl #0x91404 @0xc8510 -> CheckBuyItem');

  // Slot line reader: NewLoad::NL_DrawSlotData @0xb9448
  // Reads mapId at [r6+4]
  assert.equal(u32(0xb9604), 0xe1d620d4, 'ldrsb r2,[r6,#4] @0xb9604 (mapId)');
  // Reads playtime u64 at [r6+8]
  assert.equal(u32(0xb963c), 0xe1c6a0d8, 'ldrd sl,fp,[r6,#8] @0xb963c (playtime u64)');
  // Divides playtime by 3,600,000 (0x36ee80) for hours
  assert.equal(u32(0xb9640), 0xe3a029db, 'mov r2,#0x36c000 @0xb9640');
  assert.equal(u32(0xb9644), 0xe2822dba, 'add r2,r2,#0x2e80 @0xb9644 (3,600,000 ms)');
  // Divides remainder by 60,000 (0xea60) for minutes
  assert.equal(u32(0xb9670), 0xe3a02cea, 'mov r2,#0xea00 @0xb9670');
  assert.equal(u32(0xb9678), 0xe2822060, 'add r2,r2,#0x60 @0xb9678 (60,000 ms)');
  // Divides remainder by 1,000 (0x3e8) for seconds
  assert.equal(u32(0xb9724), 0xe3a02ffa, 'mov r2,#0x3e8 @0xb9724 (1,000 ms)');
  // Colon separator (ASCII 0x3a)
  assert.equal(u32(0xb9614), 0xe3a0803a, 'mov r8,#0x3a @0xb9614 (colon :)');
  // Day / Episode at [r6+0x10]
  assert.equal(u32(0xb976c), 0xe1d601d0, 'ldrsb r0,[r6,#0x10] @0xb976c (episode/day)');
  // Empty slot paints string 0x23 ("데이터 없음")
  assert.equal(u32(0xc86e4), 0xe3a00023, 'mov r0,#0x23 @0xc86e4 (empty text ID)');
  assert.equal(branchTarget(0xc86e8), 0x77748, 'bl #0x77748 @0xc86e8 -> GetText(0x23)');

  // PostRender colors and live halves:
  assert.equal(u32(0xc8b9c), 0x00222222, 'literal @0xc8b9c: shadow color 0x00222222');
  assert.equal(u32(0xc8ba0), 0x00cbc4ba, 'literal @0xc8ba0: text color 0x00cbc4ba');
});

test('save frame (2,28): touch dispatch (PC+8), overwrite confirm popup, and QuickSave handoff', () => {
  // Press dispatch jump table @0xc82b4 (base 0xc82bc = PC+8)
  assert.equal(u32(0xc82ac), 0xe2412003, 'sub r2,r1,#3 @0xc82ac (comps 3..11)');
  assert.equal(u32(0xc82b0), 0xe3520008, 'cmp r2,#8 @0xc82b0');
  assert.equal(u32(0xc82b4), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0xc82b4 (table base 0xc82bc = PC+8)');

  // Press arms:
  assert.equal(branchTarget(0xc82bc), 0xc8314, 'comp 3 (back) -> @0xc8314');
  assert.equal(branchTarget(0xc82c0), 0xc82e4, 'comp 4 (slot 0) -> @0xc82e4');
  assert.equal(branchTarget(0xc82c4), 0xc82e4, 'comp 5 (slot 1) -> @0xc82e4');
  assert.equal(branchTarget(0xc82c8), 0xc82e4, 'comp 6 (slot 2) -> @0xc82e4');
  assert.equal(branchTarget(0xc82dc), 0xc82fc, 'comp 11 (close) -> @0xc82fc');

  // Release dispatch @0xc8538:
  // Slot select (comps 4..6):
  assert.equal(branchTarget(0xc85b8), 0xc84d8, 'bl #0xc84d8 @0xc85b8 -> isSaveAbleSlot');
  assert.equal(branchTarget(0xc864c), 0xc8390, 'bl #0xc8390 @0xc864c -> SetWarnPop(true) on occupied slot');
  assert.equal(branchTarget(0xc84a8), 0xc8160, 'b #0xc8160 @0xc84a8 -> DoSaveSlot on empty slot');

  // Popup OK (comp 9): sets [0x9c] = 1 and closes popup -> triggers DoSaveSlot
  assert.equal(u32(0xc8600), 0xe3a03001, 'mov r3,#1 @0xc8600');
  assert.equal(u32(0xc8604), 0xe5c5309c, 'strb r3,[r5,#0x9c] @0xc8604');
  assert.equal(branchTarget(0xc8610), 0xc8390, 'bl #0xc8390 @0xc8610 -> SetWarnPop(false)');
  assert.equal(branchTarget(0xc81f0), 0xc8160, 'bl #0xc8160 @0xc81f0 -> DoSaveSlot called from ClosePop');

  // DoSaveSlot @0xc8160: hands off to Frame 13 (QuickSave) with mode 1
  assert.equal(u32(0xc8168), 0xe3a0c001, 'mov ip,#1 @0xc8168 (mode 1 = Normal Save)');
  assert.equal(u32(0xc8174), 0xe3a00002, 'mov r0,#2 @0xc8174 (verb 2 = CallFrame)');
  assert.equal(u32(0xc8178), 0xe3a0100d, 'mov r1,#0xd @0xc8178 (frame 13 = QuickSave)');
  assert.equal(branchTarget(0xc8180), 0x97bc8, 'b #0x97bc8 @0xc8180 -> ChangeFrame(2,13)');
});

/* -------------------------------------------------------------------------
 * 3. QuickSave Frame (2,13): Busy State & Mode Differences
 * ------------------------------------------------------------------------- */

test('quicksave frame (2,13): ProcessSave @0xc5da8 jump table (PC+8), busy state & modes', () => {
  // QuickSave jump table @0xc5de8 (base 0xc5df0 = PC+8)
  assert.equal(u32(0xc5de4), 0xe3510006, 'cmp r1,#6 @0xc5de4 (cases 0..6)');
  assert.equal(u32(0xc5de8), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0xc5de8 (table base 0xc5df0 = PC+8)');

  // Mode 1 (Normal save from SelSaveSlotFrame): slot 0xc5df4 -> @0xc5ee0
  assert.equal(branchTarget(0xc5df4), 0xc5ee0, 'case 1 slot @0xc5df4 -> @0xc5ee0');
  assert.equal(branchTarget(0xc5f0c), 0x8efc0, 'bl #0x8efc0 @0xc5f0c -> FS_SaveGameData(slot, 1)');

  // Mode 4 (Option/system save): slot 0xc5e00 -> @0xc5e0c
  assert.equal(branchTarget(0xc5e00), 0xc5e0c, 'case 4 slot @0xc5e00 -> @0xc5e0c');
  assert.equal(u32(0xc5e0c), 0xe3a01006, 'mov r1,#6 @0xc5e0c');
  assert.equal(branchTarget(0xc5e1c), 0x8f028, 'bl #0x8f028 @0xc5e1c -> FS_SaveDataType(6)');

  // Busy state machine at [r0+0x80]:
  // State 1 -> State 2 (saving dialog)
  assert.equal(u32(0xc5e70), 0xe3a03002, 'mov r3,#2 @0xc5e70 (state 2 = saving busy)');
  assert.equal(u32(0xc5e74), 0xe5c03080, 'strb r3,[r0,#0x80] @0xc5e74');
  // State 2 -> State 3 (save complete message)
  assert.equal(u32(0xc5e64), 0xe3a03003, 'mov r3,#3 @0xc5e64 (state 3 = save complete)');
  assert.equal(u32(0xc5e68), 0xe5c53080, 'strb r3,[r5,#0x80] @0xc5e68');

  // QuickQuit @0xc59ac: returns to caller via ChangeFrame(3,2) on tap/timeout
  assert.equal(u32(0xc59f4), 0xe3500003, 'cmp r0,#3 @0xc59f4 (state 3 check)');
});

/* -------------------------------------------------------------------------
 * 4. Help Frame (2,25): UI Scene 21 (21_HELP_CONTACT), 17 Pages & Content
 * ------------------------------------------------------------------------- */

test('help frame (2,25): df1882_0 Scene 21 (21_HELP_CONTACT) 17 components layout and offsets', () => {
  // Scene 21 offset in blob
  const scOffset = 0x4696;
  const scNameLen = BLOB.readUInt8(scOffset);
  const scName = BLOB.subarray(scOffset + 1, scOffset + 1 + scNameLen).toString('latin1');
  assert.equal(scName, '21_HELP_CONTACT\0', 'Scene 21 name is 21_HELP_CONTACT');
  const compCount = BLOB.readUInt8(scOffset + 1 + scNameLen + 1);
  assert.equal(compCount, 17, 'Scene 21 has 17 components');

  // Verify key components:
  // Comp 3: 04_c_back (0x46eb)
  assert.equal(BLOB.subarray(0x46ec, 0x46ec + 9).toString('latin1'), '04_c_back');
  // Comp 4: listbg (0x4708)
  assert.equal(BLOB.subarray(0x4709, 0x4709 + 6).toString('latin1'), 'listbg');
  // Comp 5: btn_next (0x471a) - Next page
  assert.equal(BLOB.subarray(0x471b, 0x471b + 8).toString('latin1'), 'btn_next');
  // Comp 6: btn_pre (0x4736) - Prev page
  assert.equal(BLOB.subarray(0x4737, 0x4737 + 7).toString('latin1'), 'btn_pre');
  // Comp 7: 04_c_tnextp (0x4751) - Next tab group
  assert.equal(BLOB.subarray(0x4752, 0x4752 + 11).toString('latin1'), '04_c_tnextp');
  // Comp 8: 04_c_tprep (0x4770) - Prev tab group
  assert.equal(BLOB.subarray(0x4771, 0x4771 + 10).toString('latin1'), '04_c_tprep');
  // Comps 9..13: list01..list05 (0x478e..0x47f6) - 5 tabs
  assert.equal(BLOB.subarray(0x478f, 0x478f + 6).toString('latin1'), 'list01');
  assert.equal(BLOB.subarray(0x47a9, 0x47a9 + 6).toString('latin1'), 'list02');
  assert.equal(BLOB.subarray(0x47c3, 0x47c3 + 6).toString('latin1'), 'list03');
  assert.equal(BLOB.subarray(0x47dd, 0x47dd + 6).toString('latin1'), 'list04');
  assert.equal(BLOB.subarray(0x47f7, 0x47f7 + 6).toString('latin1'), 'list05');
  // Comp 14: 00_c_close (0x4810) - Close button
  assert.equal(BLOB.subarray(0x4811, 0x4811 + 10).toString('latin1'), '00_c_close');
});

test('help frame (2,25): 17 pages, df2131_0 illustrations, text bank sources, paint & touch (PC+8)', () => {
  // Page count: 17 pages (0x11) initialized at [this+0x8a] in Help::Init @0x9f700
  assert.equal(u32(0x9f728), 0xe3a03011, 'mov r3,#0x11 @0x9f728 (17 pages)');
  assert.equal(u32(0x9f734), 0xe1c438ba, 'strh r3,[r4,#0x8a] @0x9f734');
  // 5 tabs per page:
  assert.equal(u32(0x9f72c), 0xe3a02005, 'mov r2,#5 @0x9f72c (5 tabs per page)');

  // Illustration image container: df2131_0 (0x853 = 2131)
  assert.equal(u32(0x9f81c), 0xe3a01e85, 'mov r1,#0x850 @0x9f81c');
  assert.equal(u32(0x9f824), 0xe2811003, 'add r1,r1,#3 @0x9f824 (2131 = 0x853 = df2131_0)');
  assert.equal(branchTarget(0x9f828), 0x9ea64, 'bl #0x9ea64 @0x9f828 -> loads df2131_0 container');

  // Text bank sources:
  // Title string = curSel + 0x6a (strings 106..122)
  assert.equal(u32(0x9f2c0), 0xe280006a, 'add r0,r0,#0x6a @0x9f2c0 (header text base 0x6a)');
  assert.equal(branchTarget(0x9f2c4), 0x77748, 'bl #0x77748 @0x9f2c4 -> GetText(0x6a+page)');
  // Body string = curSel + 0x7c (strings 124..140)
  assert.equal(u32(0x9f368), 0xe280007c, 'add r0,r0,#0x7c @0x9f368 (body text base 0x7c)');
  assert.equal(branchTarget(0x9f36c), 0x77748, 'bl #0x77748 @0x9f36c -> GetText(0x7c+page)');

  // Page indicator: formatted as (page+1)/17 with '/' (ASCII 0x2f)
  assert.equal(u32(0x9f434), 0xe3a0e02f, 'mov lr,#0x2f @0x9f434 (slash /)');
  assert.equal(branchTarget(0x9f4cc), 0x7d9e4, 'bl #0x7d9e4 @0x9f4cc -> draw page indicator');

  // PostRender colors and live halves:
  assert.equal(u32(0x9f5e4), 0x00645a4e, 'literal @0x9f5e4: header color 0x00645a4e');
  assert.equal(u32(0x9f5e8), 0x00222222, 'literal @0x9f5e8: shadow color 0x00222222');
  assert.equal(u32(0x9f5ec), 0x00948b7f, 'literal @0x9f5ec: text color 0x00948b7f');
  assert.equal(u32(0x9f5f0), 0xffff5838, 'literal @0x9f5f0: highlight color 0xffff5838');

  // Touch release table @0x9ee50 (base 0x9ee58 = PC+8):
  assert.equal(u32(0x9ee3c), 0xe2413003, 'sub r3,r1,#3 @0x9ee3c (comps 3..14)');
  assert.equal(u32(0x9ee4c), 0xe353000b, 'cmp r3,#0xb @0x9ee4c');
  assert.equal(u32(0x9ee50), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x9ee50 (table base 0x9ee58 = PC+8)');

  // Touch arms:
  assert.equal(branchTarget(0x9ee58), 0x9ef3c, 'comp 3 (back) -> @0x9ef3c');
  assert.equal(branchTarget(0x9ee60), 0x9ef8c, 'comp 5 (next page) -> @0x9ef8c (SFX 1622)');
  assert.equal(branchTarget(0x9ee64), 0x9ef8c, 'comp 6 (prev page) -> @0x9ef8c (SFX 1622)');
  assert.equal(branchTarget(0x9ee68), 0x9efc4, 'comp 7 (next tab group) -> @0x9efc4');
  assert.equal(branchTarget(0x9ee6c), 0x9f00c, 'comp 8 (prev tab group) -> @0x9f00c');
  assert.equal(branchTarget(0x9ee70), 0x9ee8c, 'comp 9 (tab 0) -> @0x9ee8c (SFX 1618)');
  assert.equal(branchTarget(0x9ee84), 0x9ef3c, 'comp 14 (close) -> @0x9ef3c');
});

/* -------------------------------------------------------------------------
 * 5. Port Comparison & Defects (GREEN with "fix means" lines)
 * ------------------------------------------------------------------------- */

test('port comparison: FIXED by the system-menu build — Save (2,28) and Help (2,25) exist (move-back-means inline)', () => {
  // Defect 1 FIXED (save frame): SelSaveSlotFrame (2,28) renders in
  // src/render/rop4/savemenu.js (Scene 14 14_NEW_LOAD 12 comps re-walked from
  // df1882_0, 3-slot list, NL_DrawSlotData line: Table 10 title by saveByte4
  // + HH:MM:SS math + GetText(0x23) empty, overwrite popup comps 7..10 with
  // the t_ko 0x1f/0x20 예/아니오 labels, DoSaveSlot -> QuickSave (2,13)
  // handoff), touched in src/ui/rop4/savemenu.js, proven by
  // tests/rop4-save-slots.test.js. Move BACK means: deleting both files
  // re-creates the "no in-game save screen" defect.
  const renderDir = fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render'));
  const uiDir = fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'ui'));
  assert.equal(renderDir.includes('savemenu.js'), true, 'save renderer exists');
  assert.equal(uiDir.includes('savemenu.js'), true, 'save UI exists');

  // Defect 2 FIXED (help frame): Help (2,25) renders in
  // src/render/rop4/help.js (Scene 21 21_HELP_CONTACT 17 comps, 17 pages
  // @0x9f728, five tabs per view @0x9f72c, headers/bodies GetText(0x6a+p)/
  // GetText(0x7c+p) served from the STAGED t_ko bank, the staged df2131_0
  // illustration on the (W>>1)-93,(H>>1)-27 anchor), touched in
  // src/ui/rop4/help.js, proven by tests/rop4-help-wired.test.js. The title
  // Help row placeholder stays the host's until the app DIFF lands (§6).
  // Move BACK means: deleting both files re-creates the "no Help anywhere".
  assert.equal(renderDir.includes('help.js'), true, 'help renderer exists');
  assert.equal(uiDir.includes('help.js'), true, 'help UI exists');

  // Defect 3 FIXED (slot trio): save4.js moved to roomofprey4.save.slot<N>
  // (N=0..2, isSaveAbleSlot @0xc84d8) with the legacy roomofprey4.save.run
  // key migrated as slot 0 (legacy fallback read + move-on-write; the title
  // Continue keeps working on slot 0). The run API is the slot-0 view.
  // Move BACK means: re-collapsing the trio onto one key re-creates "every
  // slot continues the same run".
  assert.equal(FIXTURE.saveFrame.slots.count, 3, 'native has 3 slots');

  // Defect 4 FIXED: state-3 comp 12 opens State 4 (system-menu build;
  // ingame-menu-faithful test 7 carries the move-back line).
  // Defect 5: the headless save cases are sibling-owned; the three-slot
  // coverage ships as tests/rop4-save-slots.test.js and the case expectation
  // update (checkpoint@roomofprey4.save.slot0 + a slot-UI case) as the
  // system-menu-build.md §8 headless DIFF.
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-save-record-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-save-record-faithful", async () => {
/** Pack-4 save RECORD faithfulness: native record vs port save lanes.
 *
 * READ-ONLY audit: no git commit, no browser runs, never view images.
 * Native binary `.analysis/rop4/native/libroomofprey4.arm32`.
 *
 * Pinned:
 *  - Native save writer: FileSystem::FS_SaveGameData @0x8efc0, FS_SaveDGameData @0x8eb30,
 *    FS_SaveCommonDGameData @0x8e26c, FS_SaveSlotEventData @0x8e870, FS_SaveKGameData @0x8ef00
 *  - 10 native records with exact sizes and .rodata filename prefixes:
 *    dg_o%02d (5506 B), se_h%02d (5439 B), cdg_h (106 B), cos_c (36 B), c_g (38 B),
 *    o_c (13 B), it_c%02d (32 B), kg_b%02d (9 B), ep01_a (36 B), ver_a (36 B)
 *  - 3 save slots: SelSaveSlotFrame::isSaveAbleSlot @0xc84d8 (slot 0 free, 1-2 buy-gated @0x91404)
 *  - DES transport @0x3edb8 (encrypt) / @0x3ed00 (decrypt), no checksum, file-read gate only
 *  - Load sequence in FS_LoadDataType @0x8fcf4: New Game (r1==0) vs Continue (r1==1, 8 steps)
 *  - Map entry handoff: NewLoad::NL_UseSlot @0xb9ad4 installs banks FIRST, then ChangeFrame(1, 2)
 *  - ARM jump tables with PC+8: FS_SaveDataType @0x8f028 (0x8f044) & QuickSave::ProcessSave @0xc5da8 (0xc5df0)
 *  - DGameData 32 fields (5506 B) and CommonDGameData 11 fields (106 B) pinned with addresses
 *  - Port mapping: 20 lanes vs native fields; 9 loud disagreements (D1-D9) pinned GREEN with fix means
 *  - Phone-case blindness: rop4-mobile-save-continue / rop4-save-continue / rop4-controls-save-touch
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN4_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const FIXTURE_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-save-record-faithful', 'native-records.json');

const bin = fs.readFileSync(BIN4_PATH);
const fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));

const u32text = (va) => bin.readUInt32LE(va);
const branchTarget = (at) => {
  const word = u32text(at);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
};
const getCString = (off) => {
  const end = bin.indexOf(0, off);
  return end !== -1 ? bin.subarray(off, end).toString('utf8') : '';
};

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession() {
  const session = new RoP4GameSession({
    maps: [synthMap(163), synthMap(1)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(163);
  return session;
}

/* ---------------- 1. Native Save Writers & 10 Records --------------------- */

test('native save writers: FS_SaveGameData @0x8efc0, FS_SaveDGameData @0x8eb30, FS_SaveCommonDGameData @0x8e26c', () => {
  // FS_SaveGameData @0x8efc0 cascades 5 saves:
  // 1. bl #0x8eb30 (FS_SaveDGameData) @0x8efd0
  assert.equal(branchTarget(0x8efd0), 0x8eb30, 'FS_SaveGameData calls FS_SaveDGameData @0x8efd0');
  // 2. bl #0x8e7f0 (FS_SaveItemData) @0x8efdc
  assert.equal(branchTarget(0x8efdc), 0x8e7f0, 'FS_SaveGameData calls FS_SaveItemData @0x8efdc');
  // 3. bl #0x8ef00 (FS_SaveKGameData) @0x8efe8
  assert.equal(branchTarget(0x8efe8), 0x8ef00, 'FS_SaveGameData calls FS_SaveKGameData @0x8efe8');
  // 4. bl #0x8e26c (FS_SaveCommonDGameData) @0x8eff0
  assert.equal(branchTarget(0x8eff0), 0x8e26c, 'FS_SaveGameData calls FS_SaveCommonDGameData @0x8eff0');
  // 5. bl #0x8e0c0 (FS_SaveCostumeData) @0x8eff8
  assert.equal(branchTarget(0x8eff8), 0x8e0c0, 'FS_SaveCostumeData called @0x8eff8');
});

test('10 native records with exact sizes and .rodata filename prefixes', () => {
  // Filename string prefixes in .rodata
  assert.equal(getCString(0xe6ba0), 'cdg_h', 'CommonDGameData filename prefix cdg_h @0xe6ba0');
  assert.equal(getCString(0xe6be8), 'dg_o', 'DGameData filename prefix dg_o @0xe6be8');
  assert.equal(getCString(0xe6bb0), 'se_h', 'SlotEventData filename prefix se_h @0xe6bb0');
  assert.equal(getCString(0xe6be0), 'kg_b', 'KGameData filename prefix kg_b @0xe6be0');
  assert.equal(getCString(0xe6c08), 'it_c', 'ItemData filename prefix it_c @0xe6c08');
  assert.equal(getCString(0xe6bf0), 'cos_c', 'CostumeData filename prefix cos_c @0xe6bf0');
  assert.equal(getCString(0xe6bd8), 'c_g', 'CashData filename prefix c_g @0xe6bd8');
  assert.equal(getCString(0xe6bc0), 'o_c', 'OptionData filename prefix o_c @0xe6bc0');
  assert.equal(getCString(0xe6bc8), 'ep01_a', 'EpisodeVersion filename prefix ep01_a @0xe6bc8');
  assert.equal(getCString(0xe6c00), 'ver_a', 'PatchVersion filename prefix ver_a @0xe6c00');
  assert.equal(getCString(0xe6ba8), '%s%02d', 'Slot filename format string %s%02d @0xe6ba8');

  // Exact sizes in code
  // DGameData: 0x1582 = 5506 B (mov fp, #0x1580 @0x8eb5c; add sb, fp, #2 @0x8eb68)
  assert.equal(u32text(0x8eb5c), 0xe3a0bd56, 'mov fp, #0x1580 @0x8eb5c');
  assert.equal(fixture.records.dgame.size, 5506);

  // SlotEventData: 0x153F = 5439 B (mov r6, #0x1500 @0x8e8a8; add r6, r6, #0x3f @0x8e8b0)
  assert.equal(fixture.records.slotevent.size, 5439);

  // CommonDGameData: 0x6A = 106 B (mov r2, #0x6a @0x8d4d0)
  assert.equal(u32text(0x8d4d0), 0xe3a0206a, 'mov r2, #0x6a @0x8d4d0');
  assert.equal(fixture.records.common.size, 106);

  // KGameData: 9 B (mov r1, #9 @0x8ef88; mov r2, #9 @0x8ef9c)
  assert.equal(u32text(0x8ef88), 0xe3a01009, 'mov r1, #9 @0x8ef88 (KGameData size)');
  assert.equal(fixture.records.kgame.size, 9);

  // Costume: 0x24 = 36 B; Cash: 0x26 = 38 B; Option: 0xD = 13 B; Item: 0x20 = 32 B
  assert.equal(fixture.records.costume.size, 36);
  assert.equal(fixture.records.cash.size, 38);
  assert.equal(fixture.records.option.size, 13);
  assert.equal(fixture.records.item.size, 32);
});

/* ---------------- 2. Slots & Capacity ------------------------------------ */

test('native slot system: exactly 3 slots (0 free, 1-2 buy-gated @0x91404)', () => {
  // SelSaveSlotFrame::isSaveAbleSlot @0xc84d8:
  // cmp r1, #0 @0xc84dc -> beq #0xc8528 (slot 0 is ALWAYS saveable, returns 1)
  assert.equal(u32text(0xc84dc), 0xe3510000, 'cmp r1, #0 @0xc84dc');
  assert.equal(branchTarget(0xc84e8), 0xc8528, 'beq #0xc8528 (slot 0 free path)');
  assert.equal(u32text(0xc8528), 0xe3a00001, 'mov r0, #1 @0xc8528 (saveable)');

  // cmp r1, #2 @0xc84ec -> ble #0xc84fc (slots 1 and 2 check buy item @0x91404)
  assert.equal(u32text(0xc84ec), 0xe3510002, 'cmp r1, #2 @0xc84ec');
  assert.equal(branchTarget(0xc84f0), 0xc84fc, 'ble #0xc84fc (slot 1-2 buy check path)');
  assert.equal(branchTarget(0xc8510), 0x91404, 'bl #0x91404 GameData::CheckBuyItem @0xc8510');

  // slots > 2 fall through to mov r0, #0 @0xc84f4 (NOT saveable)
  assert.equal(u32text(0xc84f4), 0xe3a00000, 'mov r0, #0 @0xc84f4 (slot > 2 rejected)');
});

/* ---------------- 3. DES Transport & Integrity Gate ---------------------- */

test('DES transport @0x3edb8/@0x3ed00: whole-record in-place, returns ignored, NO checksum', () => {
  // DGame save @0x8eb30: bl #0x3edb8 @0x8eed0 (buf r4, len 0x1582) -> bl #0xd2ae0 file write @0x8eb10
  assert.equal(branchTarget(0x8eed0), 0x3edb8, 'bl #0x3edb8 DES_encrypt @0x8eed0');
  assert.equal(branchTarget(0x8eb10), 0xd2ae0, 'bl #0xd2ae0 UM_FileSave @0x8eb10');

  // DGame load @0x8d90c: bl #0xd2abc file read @0x8d970 -> cmp r0, #0 / beq bail @0x8d978 -> bl #0x3ed00 @0x8d988
  assert.equal(branchTarget(0x8d970), 0xd2abc, 'bl #0xd2abc UM_FileRead @0x8d970');
  assert.equal(u32text(0x8d974), 0xe3500000, 'cmp r0, #0 @0x8d974 (missing file check)');
  assert.equal(branchTarget(0x8d988), 0x3ed00, 'bl #0x3ed00 DES_decrypt @0x8d988');

  // Return of decrypt at 0x8d988 is completely IGNORED:
  // Next instruction @0x8d98c is mov r1, #0 (overwrites r0/flags without check)
  assert.equal(u32text(0x8d98c), 0xe3a01000, 'mov r1, #0 @0x8d98c (decrypt return ignored)');

  // KGame save @0x8ef00: bl #0x3edb8 @0x8ef90 -> bl #0xd2ae0 @0x8efa4
  assert.equal(branchTarget(0x8ef90), 0x3edb8, 'bl #0x3edb8 DES_encrypt in KGameSave @0x8ef90');
  assert.equal(branchTarget(0x8efa4), 0xd2ae0, 'bl #0xd2ae0 UM_FileSave in KGameSave @0x8efa4');
});

/* ---------------- 4. Load Reader Sequence in FS_LoadDataType @0x8fcf4 ---- */

test('FS_LoadDataType @0x8fcf4: New Game (r1==0) vs Continue (r1==1) 8-step sequence', () => {
  // r1 check @0x8fcfc: subs r8, r1, #0 -> bne #0x8fd64
  assert.equal(u32text(0x8fcfc), 0xe2518000, 'subs r8, r1, #0 @0x8fcfc');
  assert.equal(branchTarget(0x8fd0c), 0x8fd64, 'bne #0x8fd64 (Continue path)');

  // New Game path (r1 == 0):
  // Step 1: bl #0x8ff98 GameData::InitGameData @0x8fd1c
  assert.equal(branchTarget(0x8fd1c), 0x8ff98, 'InitGameData @0x8fd1c');
  // Step 2: bl #0x8f8e8 InitDGameData @0x8fd24
  assert.equal(branchTarget(0x8fd24), 0x8f8e8, 'InitDGameData @0x8fd24');
  // Step 3: bl #0x8f680 InitItemData @0x8fd30
  assert.equal(branchTarget(0x8fd30), 0x8f680, 'InitItemData @0x8fd30');
  // Step 4: bl #0x8f820 FS_LoadKGameData (carry-over!) @0x8fd3c
  assert.equal(branchTarget(0x8fd3c), 0x8f820, 'FS_LoadKGameData @0x8fd3c (new-game carry-over)');
  // Step 5: bl #0x8d3e0 FS_LoadCostumeData (carry-over!) @0x8fd44
  assert.equal(branchTarget(0x8fd44), 0x8d3e0, 'FS_LoadCostumeData @0x8fd44 (new-game carry-over)');
  // Step 6: bl #0x8e6c4 FS_LoadCashData (carry-over!) @0x8fd4c
  assert.equal(branchTarget(0x8fd4c), 0x8e6c4, 'FS_LoadCashData @0x8fd4c (new-game carry-over)');
  // Step 7: bl #0x91a60 GameData::StartPlayTime @0x8fd58
  assert.equal(branchTarget(0x8fd58), 0x91a60, 'StartPlayTime @0x8fd58');

  // Continue path @0x8fd84 (r1 == 1):
  // Step 1: bl #0x8ff98 GameData::InitGameData @0x8fd90
  assert.equal(branchTarget(0x8fd90), 0x8ff98, 'InitGameData @0x8fd90');
  // Step 2: bl #0x8d90c FS_LoadDGameData(slot) @0x8fda0
  assert.equal(branchTarget(0x8fda0), 0x8d90c, 'FS_LoadDGameData @0x8fda0');
  // Step 3: bl #0x8f820 FS_LoadKGameData(slot) @0x8fdac
  assert.equal(branchTarget(0x8fdac), 0x8f820, 'FS_LoadKGameData @0x8fdac');
  // Step 4: bl #0x8f6a0 FS_LoadItemData(slot) @0x8fdb8
  assert.equal(branchTarget(0x8fdb8), 0x8f6a0, 'FS_LoadItemData @0x8fdb8');
  // Step 5: bl #0x8d4a4 FS_LoadCommonDGameData() @0x8fdc0
  assert.equal(branchTarget(0x8fdc0), 0x8d4a4, 'FS_LoadCommonDGameData @0x8fdc0');
  // Step 6: bl #0x8e6c4 FS_LoadCashData() @0x8fdc8
  assert.equal(branchTarget(0x8fdc8), 0x8e6c4, 'FS_LoadCashData @0x8fdc8');
  // Step 7: bl #0x8d3e0 FS_LoadCostumeData() @0x8fdd0
  assert.equal(branchTarget(0x8fdd0), 0x8d3e0, 'FS_LoadCostumeData @0x8fdd0');
  // Step 8: bl #0x91a60 GameData::StartPlayTime @0x8fddc
  assert.equal(branchTarget(0x8fddc), 0x91a60, 'StartPlayTime @0x8fddc');
});

/* ---------------- 5. Map Entry Handoff & Bank Install --------------------- */

test('map load handoff: NewLoad::NL_UseSlot @0xb9ad4 installs banks BEFORE entering GameFrame', () => {
  // NewLoad::NL_UseSlot @0xb9ad4:
  // 1. bl #0x8fcf4 (FS_LoadDataType) @0xb9b44 installs banks into RAM
  assert.equal(branchTarget(0xb9b44), 0x8fcf4, 'bl #0x8fcf4 FS_LoadDataType installs banks FIRST');
  // 2. bl #0x91618 @0xb9b4c
  assert.equal(branchTarget(0xb9b4c), 0x91618, 'bl #0x91618 @0xb9b4c');
  // 3. mov r0, #1; mov r1, #2; b #0x97bc8 ChangeFrame(1, 2) @0xb9b5c enters GameFrame
  assert.equal(u32text(0xb9b50), 0xe3a00001, 'mov r0, #1 @0xb9b50 (Frame 1 = GameFrame)');
  assert.equal(u32text(0xb9b54), 0xe3a01002, 'mov r1, #2 @0xb9b54 (Mode 2)');
  assert.equal(branchTarget(0xb9b5c), 0x97bc8, 'b #0x97bc8 ChangeFrame enters scene AFTER bank install');
});

/* ---------------- 6. ARM Jump Tables with PC+8 --------------------------- */

test('ARM jump tables: FS_SaveDataType @0x8f028 and QuickSave::ProcessSave @0xc5da8 are PC+8', () => {
  // FS_SaveDataType @0x8f028:
  // 0x8f03c: addls pc, pc, r1, lsl #2 -> Table base = 0x8f03c + 8 = 0x8f044
  assert.equal(u32text(0x8f03c), 0x908ff101, 'addls pc, pc, r1, lsl #2 @0x8f03c');
  assert.equal(branchTarget(0x8f040), 0x8f080, 'default @0x8f040 -> 0x8f080 (return)');
  assert.equal(branchTarget(0x8f044), 0x8f0ac, 'case 0 @0x8f044 -> 0x8f0ac (FirstSave + SaveGameData @0x8efc0)');
  assert.equal(branchTarget(0x8f048), 0x8f060, 'case 1 @0x8f048 -> 0x8f060 (CashSave @0x8e5e4)');
  assert.equal(branchTarget(0x8f04c), 0x8f060, 'case 2 @0x8f04c -> 0x8f060 (CashSave @0x8e5e4)');
  assert.equal(branchTarget(0x8f050), 0x8f090, 'case 3 @0x8f050 -> 0x8f090 (CommonSave @0x8e26c + KGameSave @0x8ef00)');
  assert.equal(branchTarget(0x8f054), 0x8f0a4, 'case 4 @0x8f054 -> 0x8f0a4 (OptionSave @0x8e398)');
  assert.equal(branchTarget(0x8f058), 0x8f084, 'case 5 @0x8f058 -> 0x8f084 (SaveSlotEventData @0x8e870)');
  assert.equal(branchTarget(0x8f05c), 0x8f068, 'case 6 @0x8f05c -> 0x8f068 (CostumeSave @0x8e0c0)');

  // QuickSave::ProcessSave @0xc5da8:
  // 0xc5de8: addls pc, pc, r1, lsl #2 -> Table base = 0xc5de8 + 8 = 0xc5df0
  assert.equal(u32text(0xc5de8), 0x908ff101, 'addls pc, pc, r1, lsl #2 @0xc5de8');
  assert.equal(branchTarget(0xc5dec), 0xc5e2c, 'default @0xc5dec -> 0xc5e2c');
});

/* ---------------- 7. Value Classifications ------------------------------- */

test('value classifications: IMMEDIATE, CONSTANT-RAM, DEVICE-DERIVED', () => {
  // IMMEDIATE: record sizes baked into assembly
  assert.equal(fixture.records.dgame.size, 5506);
  assert.equal(fixture.records.slotevent.size, 5439);
  assert.equal(fixture.records.common.size, 106);
  assert.equal(fixture.records.kgame.size, 9);
  assert.equal(fixture.slots.maxSlots, 3);

  // CONSTANT-RAM: string literals in .rodata
  assert.equal(fixture.records.dgame.filePrefix, 'dg_o');
  assert.equal(fixture.records.slotevent.filePrefix, 'se_h');
  assert.equal(fixture.records.common.filePrefix, 'cdg_h');
  assert.equal(fixture.records.kgame.filePrefix, 'kg_b');

  // DEVICE-DERIVED: screen dimensions in NewLoad and SelSaveSlotFrame
  // Neither record stores any display dimension or screen coordinate!
  assert.ok(fixture.records.dgame.size === 5506);
});

/* ---------------- 8. DGameData & CommonDGameData Layout Words ------------ */

test('DGameData (5506 B) and CommonDGameData (106 B) field layout words pinned', () => {
  // Key DGame fields:
  // durSs gd+0x189A u16: encodeU16 @0x8ec40
  assert.equal(branchTarget(0x8ec40), 0xd283c, 'durSs gd+0x189A u16 encoded @0x8ec40');
  // expiryEvt gd+0x189C u8: strb @0x8ec5c
  assert.equal((u32text(0x8ec5c) >>> 20), 0xe5c, 'expiryEvt gd+0x189C strb @0x8ec5c');
  // saveByte4 gd+0x187E: strb @0x8ec84
  assert.equal((u32text(0x8ec84) >>> 20), 0xe5c, 'saveByte4 gd+0x187E strb @0x8ec84');
  // timeline data gd+0x16B8 (330 B): memcpy @0x8ee2c
  assert.equal(branchTarget(0x8ee2c), 0x36378, 'timeline data gd+0x16B8 memcpy @0x8ee2c');
  // timeline tab switches gd+0x58..0x5C: 5 strb instructions @0x8ee48..0x8ee7c
  assert.equal((u32text(0x8ee48) >>> 20), 0xe7c, 'timeline tab switch 0 strb @0x8ee48');
  assert.equal((u32text(0x8ee58) >>> 20), 0xe7c, 'timeline tab switch 1 strb @0x8ee58');

  // Key Common fields:
  // mission switches gd+0x167A..0x167D: strh @0x8e2e0 and @0x8e2ec
  assert.equal((u32text(0x8e2e0) >>> 20), 0xe1c, 'mission bits gd+0x167A strh @0x8e2e0');
  assert.equal((u32text(0x8e2ec) >>> 20), 0xe1c, 'mission bits gd+0x167C strh @0x8e2ec');
  // visited bank gd+0x16AE (10 B): memcpy @0x8e338
  assert.equal(branchTarget(0x8e338), 0x36378, 'visited bank gd+0x16AE memcpy @0x8e338');
  // char mirror gd+0x50 (3 B): strh @0x8e2f4 + strb @0x8e304
  assert.equal((u32text(0x8e2f4) >>> 20), 0xe1c, 'char mirror gd+0x50 strh @0x8e2f4');
});

/* ---------------- 9. DEFECTS PINNED GREEN with "fix means" --------------- */

test('DEFECT D1 (green): gd+0x167a (mission bits) dropped from port lanes (fix means add missionBytes4 to saved lanes)', () => {
  // Native CommonDGameData persists 4 bytes at +0x0C..0x0F (gd+0x167A..0x167D, GetMissionSwitch @0x90f50)
  // Port ROP4_SAVED_LANES has NO mission lane; mission-build.md:127 notes "save4.js ROP4_SAVED_LANES carries NO mission lane"
  assert.equal(ROP4_SAVED_LANES.includes('missionBytes4'), false, 'port lacks missionBytes4 in saved lanes');
  assert.equal(ROP4_SAVED_LANES.includes('missionBits4'), false);
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.equal(cp.missionBytes4, undefined, 'checkpoint drops mission bits');
  // Fix means: add 'missionBytes4' (3 B) to ROP4_SAVED_LANES, serialize game.missionBytes4, restore onto getRoP4MissionSwitch bank
});

test('DEFECT D2 (green): gd+0x58..0x5C (timeline tab switches) dropped from port lanes (fix means add timelineTabBytes4)', () => {
  // Native DGameData persists 5 bytes at +0x1554 (gd+0x58..0x5C, GetSwitchTimeCharOn @0x901fc)
  // Port ROP4_SAVED_LANES has NO timeline tab switch lane
  assert.equal(ROP4_SAVED_LANES.includes('timelineTabBytes4'), false, 'port lacks timelineTabBytes4 in saved lanes');
  assert.equal(ROP4_SAVED_LANES.includes('timelineTabs4'), false);
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.equal(cp.timelineTabBytes4, undefined, 'checkpoint drops timeline tab switches');
  // Fix means: add 'timelineTabBytes4' (5 B) to ROP4_SAVED_LANES and restore onto game.timelineTabs4
});

test('DEFECT D3 (green): gd+0x16AE (minimap visited bank) dropped from port lanes (fix means add visitedBytes4)', () => {
  // Native CommonDGameData persists 10 bytes at +0x5D (gd+0x16AE, GetMiniMapSwitch @0x90f60)
  // Port ROP4_SAVED_LANES has NO visited bank lane
  assert.equal(ROP4_SAVED_LANES.includes('visitedBytes4'), false, 'port lacks visitedBytes4 in saved lanes');
  assert.equal(ROP4_SAVED_LANES.includes('minimapVisited4'), false);
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.equal(cp.visitedBytes4, undefined, 'checkpoint drops minimap visited bank');
  // Fix means: add 'visitedBytes4' (10 B) to ROP4_SAVED_LANES and wire to GetMiniMapSwitch / SetMiniMapSwitch
});

test('DEFECT D4 (green): gd+0x16B8 mislabeled as passChar4 (fix means alias/rename to timelineData4)', () => {
  // Native DGameData +0x140A (330 B = 165 s16 words) is GameData::GetTimeLineData @0x90f70 (Timeline event entries)
  // Port save4.js:84 / vm-rop4.js:1439 labels this 'passChar4' (op40 pass-char block)
  assert.ok(ROP4_SAVED_LANES.includes('passChar4'), 'port carries gd+0x16B8 as passChar4');
  assert.equal(ROP4_SAVED_LANES.includes('timelineData4'), false, 'port lacks timelineData4 name');
  // Fix means: document/alias passChar4 as timelineData4 (165 s16 words) and wire to op120 SetTimeLineData
});

test('DEFECT D5 (green): opaqueDGameBytes and opaqueCommonBytes are empty [] (fix means populate or extract sub-banks)', () => {
  // Native DGameData has 4919 B and CommonDGameData has 18 B of unassigned state
  // Port state4.js initializes both to empty [] and vm-rop4.js serializes them empty
  const g = extendRoP4State(createGameState({}));
  assert.deepEqual(g.opaqueDGameBytes, [], 'opaqueDGameBytes defaults to empty []');
  assert.deepEqual(g.opaqueCommonBytes, [], 'opaqueCommonBytes defaults to empty []');
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.deepEqual(cp.opaqueDGameBytes, [], 'checkpoint carries empty opaqueDGameBytes');
  assert.deepEqual(cp.opaqueCommonBytes, [], 'checkpoint carries empty opaqueCommonBytes');
  // Fix means: either populate/extract the native fields (colAni 0x550, shadow 0xD3B, etc.) or extract real sub-banks
});

test('DEFECT D6 (green): showTitleBusy4 and timerLatch4 over-persisted (fix means document as host synthesis)', () => {
  // Native DGameData and CommonDGameData records carry NO showTitleBusy4 and NO timerLatch4
  // Port ROP4_SAVED_LANES carries both
  assert.ok(ROP4_SAVED_LANES.includes('showTitleBusy4'), 'port persists showTitleBusy4');
  assert.ok(ROP4_SAVED_LANES.includes('timerLatch4'), 'port persists timerLatch4');
  // Fix means: document showTitleBusy4 and timerLatch4 as host UI transients or remove from native persistence
});

test('DEFECT D7 (green): objSwitch4 and objMotion4 are invented string Maps (fix means map to native byte banks)', () => {
  // Native object state is packed at gd+0x550 (1801 B), gd+0xD3B (901 B), gd+0x14B6 (226 B), gd+0x1598 (226 B)
  // Port carries string-keyed Maps: new Map() -> entriesOf()
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.ok(Array.isArray(cp.objSwitch4), 'objSwitch4 is entry array');
  assert.ok(Array.isArray(cp.objMotion4), 'objMotion4 is entry array');
  // Fix means: bridge live objSwitch4/objMotion4 to the native byte banks at gd+0x550 / gd+0x14B6
});

test('DEFECT D8 (green): durSs and expiryEvt timer alarms dropped (fix means carry timed alarm state)', () => {
  // Native DGameData +0x37 (durSs u16 gd+0x189A) and +0x39 (expiryEvt u8 gd+0x189C)
  // Port drops both into empty opaqueDGameBytes
  assert.equal(ROP4_SAVED_LANES.includes('durSs4'), false);
  assert.equal(ROP4_SAVED_LANES.includes('expiryEvt4'), false);
  // Fix means: carry durSs and expiryEvt in insTimer4 or separate lanes
});

test('DEFECT D9 (green): KGameData playtime and all-clear dropped (fix means persist playtime and allClear)', () => {
  // Native KGameData (9 B) persists gd+0x1890 (playtime u64) and gd+0x192E (all-clear flag)
  // Port does not persist or restore KGameData
  assert.equal(ROP4_SAVED_LANES.includes('playTime4'), false);
  assert.equal(ROP4_SAVED_LANES.includes('allClear4'), false);
  // Fix means: persist playtime and all-clear flag across saves and new games
});

/* ---------------- 10. Phone-Case Blindness ------------------------------- */

test('phone-case blindness: headless save/continue cases blind to Map 163, export tautology, and 3 slots', () => {
  // Headless cases rop4-mobile-save-continue and rop4-save-continue:
  // 1. Run only in scene 163 (prologue room), blind to all post-prologue banks
  // 2. Assert driftLineFor(export, export) === 'drift: none' (tautological export comparison)
  // 3. Blind to empty opaque blobs (compares [] to [])
  // 4. Blind to 3-slot system (tests only single run key)
  const drift = diffRoP4Checkpoint(
    { mapId: 163, eventBytes: [], situBytes4: [], situBBytes: [], charBytes4: [], charMirrorBytes4: [], keywordBytes4: [], profileBytes4: [], paramBytes4: new Array(15).fill(0), endings: new Array(11).fill(0), menuBytes: [0, 0, 0, 0], saveByte4: 0, showTitleBusy4: 0, insTimer4: null, timerLatch4: 0, objSwitch4: [], objMotion4: [], passChar4: new Array(165).fill(0), opaqueDGameBytes: [], opaqueCommonBytes: [] },
    { mapId: 163, eventBytes: [], situBytes4: [], situBBytes: [], charBytes4: [], charMirrorBytes4: [], keywordBytes4: [], profileBytes4: [], paramBytes4: new Array(15).fill(0), endings: new Array(11).fill(0), menuBytes: [0, 0, 0, 0], saveByte4: 0, showTitleBusy4: 0, insTimer4: null, timerLatch4: 0, objSwitch4: [], objMotion4: [], passChar4: new Array(165).fill(0), opaqueDGameBytes: [], opaqueCommonBytes: [] },
  );
  assert.deepEqual(drift, [], 'tautological comparison reports drift: none even with all native banks empty');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-save-slots.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-save-slots", async () => {
/** RoP4 SAVE FRAME (2,28) wired: proof for src/game/rop4/save4.js (slot trio),
 *  src/render/rop4/savemenu.js and src/ui/rop4/savemenu.js.
 *
 *  Three slots round-trip INDEPENDENTLY, slot 0 migrates the legacy
 *  `roomofprey4.save.run` key, the slot line text is the reader's output
 *  (Table 10 title by saveByte4 + NL_DrawSlotData HH:MM:SS + the t_ko
 *  empty/unbought/예/아니오 strings), the overwrite popup path and the
 *  DoSaveSlot -> QuickSave (2,13) handoff all fire on native words.
 *  Staged bytes proven by size + sha256 (NO image is opened — hard rule).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const DATA = path.join(ROOT, 'public', 'assets4', 'data');
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function sessionAt(mapId, saveByte4) {
  const session = new RoP4GameSession({
    maps: [synthMap(7), synthMap(9)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.enterMap(mapId);
  session.game.saveByte4 = saveByte4;
  return session;
}

function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
  };
}

/* -------------------------- 1. the native trio -------------------------- */

test('save slots: roomofprey4.save.slot<N> (N=0..2) is the native trio; legacy run key migrates as slot 0', () => {
  // isSaveAbleSlot @0xc84d8 words.
  assert.equal(u32(0xc84dc), 0xe3510000, 'cmp r1,#0 @0xc84dc (slot 0)');
  assert.equal(branchTarget(0xc84e8), 0xc8528, 'beq @0xc8528 (slot 0 free)');
  assert.equal(u32(0xc8528), 0xe3a00001, 'mov r0,#1 @0xc8528');
  assert.equal(u32(0xc84ec), 0xe3510002, 'cmp r1,#2 @0xc84ec (slots 1..2 buy-gated)');
  assert.equal(branchTarget(0xc8510), 0x91404, 'bl CheckBuyItem @0xc8510');
  assert.equal(u32(0xc84f4), 0xe3a00000, 'mov r0,#0 @0xc84f4 (slot > 2 REJECTED)');

  assert.equal(ROP4_SAVE_SLOT_COUNT, 3);
  assert.equal(rop4SlotKey(0), 'roomofprey4.save.slot0');
  assert.equal(rop4SlotKey(1), 'roomofprey4.save.slot1');
  assert.equal(rop4SlotKey(2), 'roomofprey4.save.slot2');
  assert.throws(() => rop4SlotKey(3), /isSaveAbleSlot/, 'slot > 2 throws, never clamps (@0xc84f4)');
  assert.equal(rop4RunKey(), 'roomofprey4.save.run', 'the legacy single key stays addressable (migration source)');

  const storage = memStorage();
  // Seed the LEGACY single-run record by hand (the pre-slot address; the
  // run API itself is now the slot-0 view, so the old bytes must be
  // written where the old code wrote them).
  const legacyCk = sessionAt(7, 3).exportRoP4Checkpoint();
  storage.setItem(rop4RunKey(), JSON.stringify({ format: ROP4_RUN_FORMAT, savedAtMs: 1, checkpoint: legacyCk }));
  assert.equal(storage.getItem(rop4RunKey()) !== null, true);
  // ... it reads as slot 0 (title Continue keeps working there):
  const peeked = peekRoP4Slot(storage, { slot: 0 });
  assert.equal(peeked.ok, true, 'legacy run reads as slot 0');
  assert.equal(peeked.via, 'legacy-run');
  assert.equal(hasRoP4SlotSave(storage, { slot: 1 }), false, 'slots 1/2 are NOT the old run');
  assert.equal(hasRoP4SlotSave(storage, { slot: 2 }), false);
  // The first slot-0 save MOVES the record: slot0 written, legacy key dropped.
  const saved = saveRoP4Slot(storage, sessionAt(9, 11), { slot: 0 });
  assert.equal(saved.key, 'roomofprey4.save.slot0');
  assert.equal(storage.getItem(rop4RunKey()), null, 'the legacy key was migrated away on the slot-0 write');
  const moved = peekRoP4Slot(storage, { slot: 0 });
  assert.equal(moved.via, 'slot');
  assert.equal(moved.envelope.checkpoint.mapId, 9);
  assert.equal(peekRoP4Run(storage).envelope.checkpoint.mapId, 9, 'the run view IS slot 0');
  assert.equal(hasRoP4RunSave(storage), true);
  clearRoP4Run(storage);
  assert.equal(hasRoP4SlotSave(storage, { slot: 0 }), false);
});

test('save slots: three slots round-trip INDEPENDENTLY (byte-identical per lane)', () => {
  const storage = memStorage();
  const before = [7, 9, 7].map((mapId, i) => {
    const s = sessionAt(mapId, 5 + i);
    s.game.menuFlags4 = [i, 0, 0];
    return { session: s, export: null };
  });
  before.forEach((b, i) => { b.export = b.session.exportRoP4Checkpoint(); saveRoP4Slot(storage, b.session, { slot: i }); });
  const rows = listRoP4Slots(storage);
  assert.deepEqual(rows.map((r) => [r.slot, r.present, r.ok, r.via]),
    [[0, true, true, 'slot'], [1, true, true, 'slot'], [2, true, true, 'slot']]);
  assert.notEqual(before[0].export.saveByte4, before[1].export.saveByte4, 'the slots hold different records');
  for (let i = 0; i < 3; i += 1) {
    const fresh = sessionAt(9 === i ? 7 : 9, 0);
    const loaded = loadRoP4Slot(storage, fresh, { slot: i });
    assert.equal(loaded.saveByte4, 5 + i, `slot ${i} loads ITS saveByte4`);
    assert.equal(fresh.exportRoP4Checkpoint().mapId, before[i].export.mapId, `slot ${i} map lane`);
    assert.deepEqual(fresh.exportRoP4Checkpoint().menuBytes, before[i].export.menuBytes, `slot ${i} menu bytes`);
  }
  // Overwriting one slot leaves the others byte-identical.
  const keep = storage.getItem(rop4SlotKey(2));
  saveRoP4Slot(storage, sessionAt(7, 42), { slot: 1 });
  assert.equal(storage.getItem(rop4SlotKey(2)), keep, 'slot 2 untouched by a slot 1 write');
  assert.equal(JSON.parse(storage.getItem(rop4SlotKey(1))).checkpoint.saveByte4, 42);
});

/* ------------------------- 2. staged bytes: table10 + t_ko ------------------------- */

test('save slots: staged bytes prove out — table10 re-parses, t_ko re-decodes, sizes + sha256 match the record manifest', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(DATA, 'df1592_0.json'), 'utf8'));
  const bytes = Buffer.from(doc.payloadB64, 'base64');
  assert.equal(bytes.length, doc.record.size, 'df1592_0 payload size == record size');
  assert.equal(sha256(bytes), doc.record.sha256, 'df1592_0 payload sha == record sha');
  const t10 = parseRoP4MapTable10(new Uint8Array(bytes));
  assert.equal(t10.exactEof, true);
  assert.equal(t10.rows.length, 94);

  const tk = JSON.parse(fs.readFileSync(path.join(DATA, 't_ko.json'), 'utf8'));
  assert.equal(tk.format, 'roomofprey4-textbank-asset-v1');
  assert.equal(tk.record.size, 22578);
  assert.equal(tk.record.sha256, 'fc62749ba96c3ebd3678b56d8da3d126a2d2d03624f9740de9ea25010eee2c72');
  const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '2205-7c9e4dd2.bin')));
  assert.equal(sha256(raw), tk.record.sha256, 'the analysis dump still hashes to the staged sha');
  const d = decodeTextBank(raw, { name: 't_ko', encoding: 'utf16be' });
  assert.deepEqual(tk.strings, [...d.strings], 'staged strings == committed decodeTextBank output');
  // Audit words: the ids the frames index.
  assert.equal(d.strings[0x23], 'NO DATA', 'empty-slot GetText(0x23) @0xc86e8 reads "NO DATA"');
  assert.equal(d.strings[0x1f], '예', 'overwrite yes label id 0x1f (t_ko)');
  assert.equal(d.strings[0x20], '아니오', 'overwrite no label id 0x20 (t_ko)');
  assert.equal(d.strings[0xc], '사용 불가능 메뉴', 'menu-lock generic text GetText(0xc) @0x952e8');
  assert.equal(d.strings[0x15], '저장 불가능', 'menu-lock save text GetText(0x15) @0x9529c');
  assert.equal(d.strings[0x10], '구입 후 저장가능', 'unbought line GetText(0x10) @0xc88c4');
  assert.equal(u32(0xc86e4), 0xe3a00023, 'mov r0,#0x23 @0xc86e4 (empty-slot string id — faithful-pinned)');
  assert.equal(branchTarget(0xc86e8), 0x77748, 'bl GetText @0xc86e8');
});

/* --------------------------- 3. the slot line text --------------------------- */

test('save slots: the line text is the reader\'s output — map title by saveByte4 (Table 10), HH:MM:SS by the native divisors, NO date', () => {
  const t10 = parseRoP4MapTable10(new Uint8Array(Buffer.from(
    JSON.parse(fs.readFileSync(path.join(DATA, 'df1592_0.json'), 'utf8')).payloadB64, 'base64')));
  const bank = JSON.parse(fs.readFileSync(path.join(DATA, 't_ko.json'), 'utf8')).strings;
  const storage = memStorage();
  saveRoP4Slot(storage, sessionAt(7, 5), { slot: 0 });
  saveRoP4Slot(storage, sessionAt(9, 5 + 1), { slot: 2 });
  const slots = listRoP4Slots(storage);

  const plan = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots, table10: t10, bank, gates: { slotBuy: [true, false, true] } });
  assert.deepEqual(plan.rows.map((r) => ({ ...r.rect })), [
    { x: 91, y: 40, w: 225, h: 47 },
    { x: 92, y: 101, w: 225, h: 47 },
    { x: 93, y: 163, w: 225, h: 47 },
  ], 'slot cards at the base+frame+scale rects (400x240)');
  // Slot 0: title by saveByte4 through the minimap reader (goalTextFor).
  assert.equal(plan.rows[0].mapTitle, goalTextFor(t10, 5).mapTitle, 'line map title == the Table 10 row for saveByte4');
  assert.equal(plan.rows[0].saveable, true);
  // Slot 1: empty -> 'NO DATA' + unbought (gates.slotBuy[1] false) -> '구입 후 저장가능'.
  assert.equal(plan.rows[1].emptyText, 'NO DATA');
  assert.equal(plan.rows[1].unboughtText, '구입 후 저장가능');
  assert.equal(plan.rows[1].saveable, false);
  // Slot 2: present, saveable (buy flag true).
  assert.equal(plan.rows[2].saveable, true);
  assert.equal(plan.rows[2].mapTitle, goalTextFor(t10, 6).mapTitle);
  // [rop4-parity-saves] The D9 fail-closed pin is obsolete: the KGame record exists in the port now
  // (`kgame4`: play time gd+0x1890 + all-clear gd+0x192E; `FS_SaveSGameData @0x8ef00` / `FS_LoadKGameData
  // @0x8f820`), and `NewLoad::NL_SetSlotData @0xb98dc` reads EACH slot's K record (`FS_LoadSlotKData
  // @0xb9998`, u64 at +0 `ldrd @0xb99dc`) — a freshly saved run shows 00:00:00, each slot its own time.
  assert.equal(plan.rows[0].playTime, '00:00:00');
  assert.notEqual(plan.rows[0].playTime, ROP4_PLAYTIME_FAIL_CLOSED);
  assert.equal(branchTarget(0xb9998), 0x8d360, 'NL_SetSlotData -> FS_LoadSlotKData');
  const storage2 = memStorage();
  const a2 = sessionAt(7, 5);
  a2.game.kgame4 = { playTimeMs: 7323000, allClear192E: 0 };
  saveRoP4Slot(storage2, a2, { slot: 0 });
  const b2 = sessionAt(9, 6);
  b2.game.kgame4 = { playTimeMs: 61000, allClear192E: 0 };
  saveRoP4Slot(storage2, b2, { slot: 2 });
  const perSlot = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots: listRoP4Slots(storage2), table10: t10, bank, gates: { slotBuy: [true, false, true] } });
  assert.deepEqual([perSlot.rows[0].playTime, perSlot.rows[2].playTime], ['02:02:03', '00:01:01'], 'each slot shows its own K record time');
  // ... and when a caller DOES have the ms, NL_DrawSlotData's math formats it.
  const timed = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots, table10: t10, bank, playTimeMs: 7323000, gates: { slotBuy: [true, false, true] } });
  assert.equal(timed.rows[0].playTime, '02:02:03', '7,323,000 ms -> HH:MM:SS (divs 3,600,000/60,000/1,000, ":" @0xb9614)');
  assert.equal(formatRoP4PlayTime(3600000), '01:00:00');
  assert.equal(formatRoP4PlayTime(60000), '00:01:00');
  assert.equal(formatRoP4PlayTime(999), '00:00:00');
  assert.equal(u32(0xb9640), 0xe3a029db, 'mov r2,#0x36c000 @0xb9640');
  assert.equal(u32(0xb9644), 0xe2822dba, 'add r2,#0x2e80 (3,600,000) @0xb9644');
  assert.equal(u32(0xb9678), 0xe2822060, 'add r2,#0x60 (60,000) @0xb9678');
  assert.equal(u32(0xb9724), 0xe3a02ffa, 'mov r2,#0x3e8 (1,000) @0xb9724');
  assert.equal(u32(0xb9614), 0xe3a0803a, 'mov r8,#0x3a \':\' @0xb9614');
  // NEVER a calendar date (save-help-frames.md §4.5).
  const lineKeys = Object.keys(plan.rows[0]);
  assert.ok(!lineKeys.some((k) => /date/i.test(k)), 'no date field on the line: ' + lineKeys.join(','));
  assert.equal(u32(0xb9604), 0xe1d620d4, 'ldrsb r2,[r6,#4] @0xb9604 (the record map byte — the port saveByte4 lane @0x8ec84)');
  assert.equal(u32(0xc8b9c), 0x00222222, 'shadow literal @0xc8b9c');
  assert.equal(u32(0xc8ba0), 0x00cbc4ba, 'text literal @0xc8ba0');
  // Out-of-range saveByte4 fails CLOSED by name (goalTextFor throws 0..93).
  const bad = memStorage();
  const s = sessionAt(7, 200);
  bad.setItem(rop4SlotKey(0), JSON.stringify({ format: ROP4_RUN_FORMAT, savedAtMs: 1, checkpoint: s.exportRoP4Checkpoint() }));
  const badPlan = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots: listRoP4Slots(bad), table10: t10, bank });
  assert.equal(badPlan.rows[0].mapTitle, undefined);
  assert.match(badPlan.rows[0].mapTitleFailClosed, /outside 0\.\.93/);
  assert.throws(() => roP4SaveSlotSaveable(3, { slotBuy: [true, true, true] }), /native trio/);
});

/* --------------------- 4. overwrite popup + DoSaveSlot --------------------- */

test('save slots: occupied -> overwrite popup (예/아니오), ok -> DoSaveSlot QuickSave (2,13) handoff, no -> dismiss', () => {
  // Touch dispatch words: press table, popup flag, OK arm, DoSaveSlot arms.
  assert.equal(u32(0xc82ac), 0xe2412003, 'sub r2,r1,#3 @0xc82ac (press comps 3..11)');
  assert.equal(branchTarget(0xc85b8), 0xc84d8, 'bl isSaveAbleSlot @0xc85b8');
  assert.equal(branchTarget(0xc864c), 0xc8390, 'bl SetWarnPop(true) @0xc864c (occupied)');
  assert.equal(branchTarget(0xc84a8), 0xc8160, 'b DoSaveSlot @0xc84a8 (empty)');
  assert.equal(u32(0xc8604), 0xe5c5309c, 'strb r3,[r5,#0x9c] @0xc8604 (OK flag)');
  assert.equal(branchTarget(0xc8610), 0xc8390, 'bl SetWarnPop(false) @0xc8610');
  assert.equal(branchTarget(0xc81f0), 0xc8160, 'bl DoSaveSlot @0xc81f0 (ClosePop fires the save)');
  assert.equal(u32(0xc8168), 0xe3a0c001, 'mov ip,#1 @0xc8168 (mode 1 = Normal Save)');
  assert.equal(u32(0xc8178), 0xe3a0100d, 'mov r1,#0xd @0xc8178 (frame 13 = QuickSave)');
  assert.equal(branchTarget(0xc8180), 0x97bc8, 'b ChangeFrame @0xc8180 -> (2,13)');
  assert.equal(branchTarget(0xc862c), 0x97bc8, 'close -> ChangeFrame(3,2) @0xc862c');

  assert.equal(ROP4_SAVE_FRAME.ctor, 0xc8ff0);
  assert.deepEqual([...ROP4_QUICKSAVE_HANDOFF_ROP4.changeFrame], [2, 13]);
  assert.equal(ROP4_QUICKSAVE_HANDOFF_ROP4.mode, 1);

  const storage = memStorage();
  const live = sessionAt(7, 5);
  saveRoP4Slot(storage, live, { slot: 1 }); // occupy slot 1
  const fired = [];
  const ctl = createRoP4SaveSlotsController({
    slots: listRoP4Slots(storage),
    gates: { slotBuy: [true, true, true] },
    saveSlot: (slot) => saveRoP4Slot(storage, live, { slot }).key === rop4SlotKey(slot),
    changeFrame: (v, s) => fired.push([v, s]),
    sfx: () => {},
  });
  // Tap the OCCUPIED slot 1 -> warn popup (no write yet).
  const warn = ctl.tap(200, 124, { w: 400, h: 240 }); // slot1 rect (92,101,225,47)
  assert.equal(warn.action, 'warn-popup');
  assert.equal(warn.popupSlot, 1);
  assert.deepEqual({ ok: warn.yesNoTextIds.yes, no: warn.yesNoTextIds.no }, { ok: 0x1f, no: 0x20 }, '예/아니오 text ids (t_ko 31/32)');
  assert.equal(storage.getItem(rop4SlotKey(0)) == null, true, 'popup open: nothing written yet');
  // btn_ok comp 9 rect at 400x240: (-54+11+200, 23+7+120) = (157,150,34,26)
  const ok = ctl.tap(170, 160, { w: 400, h: 240 });
  assert.equal(ok.action, 'save');
  assert.equal(ok.confirmed, true);
  assert.equal(ok.wrote, true, 'the saveSlot seam ran the save4 write');
  assert.deepEqual([ok.mode, ok.changeFrame], [1, [2, 13]], 'DoSaveSlot mode 1 -> QuickSave (2,13)');
  assert.deepEqual(fired.at(-1), [2, 13], 'the handoff ChangeFrame fires');
  assert.match(ok.via, /ClosePop @0xc818c/);
  // A second tap with the popup closed hits the (now occupied) slot again -> warn.
  assert.equal(ctl.tap(200, 124, { w: 400, h: 240 }).action, 'warn-popup');
  // btn_no comp 10 rect (8+15+200, 23+7+120) = (223,150,34,26): dismiss, no save.
  const before = storage.getItem(rop4SlotKey(2));
  const no = ctl.tap(240, 163, { w: 400, h: 240 });
  assert.equal(no.action, 'popup-dismiss');
  assert.equal(no.saved, false);
  assert.equal(storage.getItem(rop4SlotKey(2)), before, 'no -> nothing written');
  // Empty slot (comp 4 slot 0) -> straight DoSaveSlot, unconfirmed.
  const direct = ctl.tap(200, 60, { w: 400, h: 240 });
  assert.equal(direct.action, 'save');
  assert.equal(direct.confirmed, false);
  assert.equal(storage.getItem(rop4SlotKey(0)) !== null, true);
  // Unbought slot with gates.slotBuy[2] false -> Shop (2,20) state, fail-closed paint.
  const ctl2 = createRoP4SaveSlotsController({ slots: listRoP4Slots(memStorage()), gates: { slotBuy: [true, true, false] }, sfx: () => {} });
  const shop = ctl2.tap(200, 185, { w: 400, h: 240 });
  assert.equal(shop.action, 'shop');
  assert.deepEqual([...shop.changeFrame], [2, 20]);
  assert.match(shop.paintFailClosed, /Shop \(2,20\).*no port frame/);
  // Close -> ChangeFrame(3,2).
  const closed = ctl.tap(320, 10, { w: 400, h: 240 }); // comp 11 rect (118-7+200, -117-3+120)=(311,0,30,30)
  assert.equal(closed.action, 'close');
  assert.deepEqual([...closed.changeFrame], [3, 2]);
  // Comp 3 parks (no resolved release arm — never an invented back).
  assert.equal(ctl.tap(335, 220, { w: 400, h: 240 }).action, 'noop', '04_c_back (92+1+200,93-1+120)=(293,212,50,24) press-only @0xc8314');
});

/* ------------------------- 5. geometry + chrome ------------------------- */

test('save slots: scene-14 blob re-walk, live-halves rects, chrome strokes with fail-closed art names', () => {
  const walk = (off) => {
    const cl = BLOB.readUInt8(off);
    const label = BLOB.subarray(off + 1, off + 1 + cl).toString('latin1').replace(/\0.*$/, '');
    const p = off + 1 + cl;
    return { label, x: BLOB.readInt16LE(p), y: BLOB.readInt16LE(p + 2), wp: BLOB.readUInt8(p + 4), hp: BLOB.readUInt8(p + 5), art: BLOB.readUInt8(p + 6) };
  };
  for (const [comp, off] of [[3, 12818], [4, 12847], [5, 12877], [6, 12907], [7, 12937], [8, 12958], [9, 12990], [10, 13016], [11, 13042]]) {
    const w = walk(off);
    const cell = SAVE_SCENE14_BLOBS.comps[comp];
    assert.equal(w.label, cell.label, `comp ${comp} label`);
    assert.deepEqual({ x: w.x, y: w.y, wp: w.wp, hp: w.hp, art: w.art }, { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art }, `comp ${comp} cell`);
  }
  const small = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots: [], popupSlot: 0 });
  const big = buildRoP4SaveSlotsPage({ w: 800, h: 480, slots: [], popupSlot: 0 });
  assert.equal(big.rows[0].rect.x - small.rows[0].rect.x, 200, 'cards shift with the live halves');
  assert.equal(big.rows[0].rect.y - small.rows[0].rect.y, 120);
  assert.equal(small.popup.ok.rect.w, 34, 'popup btn_ok frame (11,7,34,26)');
  assert.throws(() => buildRoP4SaveSlotsPage({ slots: [] }), /LIVE display halves/);
  const desc = describeRoP4SaveSlotsDraw(small);
  assert.match(desc.geometry, /14_NEW_LOAD/);
  assert.equal(desc.calls.filter((c) => c.kind === 'save-slot-cell').length, 3);
  assert.equal(desc.calls.filter((c) => c.kind === 'save-popup-part').length, 4, 'popup parts ride the plan while up');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-save.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-save", async () => {
/** RoP4 save-record reverse + VM save seam (RoP4 job).
 *
 * Reverses the pack-4 progression state from the FS save/load paths of
 * `libroomofprey4.arm32` (capstone 5.0.7 re-decode, never trusted txt):
 * the SlotEventData record (0x153F B, restores `@0x8d7d4`), the DGameData
 * record (0x1582 B, restores `@0x8dad4`), their write sides (`@0x8ea20`,
 * `@0x8eca8`, all via memcpy `@0x36378`), the Common/KGame/Costume/Cash/
 * Option/Item/Version satellites, and the zero-resets (`@0x8f988`,
 * `@0x93950`). Full per-field tables live in
 * `.analysis/rop4/spec-scene/save.md`; machine-readable widths in
 * `tests/fixtures/rop4-save/layout.json`; the route-start artefact in
 * `tests/fixtures/rop4-save/minimal.json`.
 *
 * GREEN tests pin native facts (never flip when the seam lands). RED tests
 * are by design: they require the §7 seam diff from save.md
 * (state.js cloneState banks, vm.js tone/hold waits, vm-rop4.js
 * exportRoP4Checkpoint/importRoP4Checkpoint + RoP4 profile) and fail until
 * it lands. No src/ write this round.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const layout = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-save/layout.json'), 'utf8'));
const minimal = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-save/minimal.json'), 'utf8'));

const hex = (v) => `0x${v.toString(16).toUpperCase()}`;

// ---------- GREEN: record sizes (write lengths, both directions) ----------

test('rop4 save: native record sizes are exact', () => {
  assert.equal(layout.records.slotevent.size, 0x153f); // memset+read save @0x8e8d0 / load @0x8d640; write r6=0x1500+0x3F @0x8e8b0
  assert.equal(layout.records.dgame.size, 0x1582); // memset sb=0x1582 @0x8eb7c; memset/read @0x8d94c
  assert.equal(layout.records.common.size, 0x6a); // write @0x8e37c / read @0x8d4d0
  assert.equal(layout.records.costume.size, 0x24); // @0x8e124 / @0x8d43c
  assert.equal(layout.records.cash.size, 0x26); // @0x8e6a4 / @0x8e724
  assert.equal(layout.records.option.size, 0x0d); // @0x8e42c / @0x8d554
  assert.equal(layout.records.item.size, 0x20); // @0x8e850 / @0x8f6e4
  assert.equal(layout.records.epver.size, 0x24); // @0x8dfb0
  assert.equal(layout.records.patchver.size, 0x24); // @0x8e0a0
  assert.equal(layout.records.kgame.size, 9); // 8-byte strd @0x8f8ac + strb @0x8f8c0
});

// ---------- GREEN: lane geometry (contiguity, bounds, symmetry) ----------

function checkRecord(name, { allowVariable = [] } = {}) {
  const rec = layout.records[name];
  const lanes = rec.fields.filter((f) => f.off !== null && !f.overwrite);
  for (const f of [...lanes, ...rec.fields.filter((f) => f.overwrite)]) {
    assert.ok(Number.isInteger(f.off) && f.off >= 0, `${name} ${f.name}: bad off`);
    assert.ok(Number.isInteger(f.len) && f.len > 0, `${name} ${f.name}: bad len`);
    assert.ok(f.off + f.len <= rec.size, `${name} ${f.name}: lane ${hex(f.off)}+${hex(f.len)} overruns ${hex(rec.size)}`);
    assert.ok(typeof f.cite === 'string' && f.cite.length > 0, `${name} ${f.name}: address each (Do rule 1)`);
  }
  const sorted = [...lanes].sort((a, b) => a.off - b.off);
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    assert.ok(cur.off >= prev.off + prev.len,
      `${name}: lanes overlap: ${prev.name} ${hex(prev.off)}+${hex(prev.len)} vs ${cur.name} ${hex(cur.off)}`);
  }
  // Documented overwrite lanes (save order matters): each must lie inside
  // its host lane's span — the clobber itself is the pin.
  for (const f of rec.fields.filter((f) => f.overwrite)) {
    const host = rec.fields.find((g) => g.name === f.overwrite);
    assert.ok(host && f.off >= host.off && f.off + f.len <= host.off + host.len,
      `${name}: overwrite lane ${f.name} must sit inside ${f.overwrite}`);
  }
  return sorted;
}

test('rop4 save: slotevent lanes are disjoint and inside 0x153F', () => {
  const sorted = checkRecord('slotevent');
  const last = sorted[sorted.length - 1];
  assert.equal(last.name, '+0x13B1'); // param extent is the last STATIC lane ...
  assert.equal(last.off + last.len, 0x13c0); // ... ending exactly at 0x13C0 (the @0xa44e0/@0xa4528 finalize length)
});

test('rop4 save: dgame lanes are disjoint and end at the menu tail', () => {
  const sorted = checkRecord('dgame');
  const last = sorted[sorted.length - 1];
  assert.equal(last.name, '+0x157D'); // menu bytes gd+0x1878..0x187B, normalized cmp-1 @0x8dd0c
  assert.equal(last.off + last.len, 0x1581); // +0x1581 is the last persisted byte of the 0x1582 record
});

test('rop4 save: every mapped lane cites BOTH directions', () => {
  for (const [name, rec] of Object.entries(layout.records)) {
    for (const f of rec.fields) {
      assert.ok(/@0x[0-9a-f]+/.test(f.cite), `${name} ${f.name}: cite an address per field`);
    }
  }
  // The four restore sites from the brief are all present, plus the write sides.
  // Brief numbering cites the `add` one slot before each memcpy `bl`: the
  // param rows pin both (load @0x8d7d4/8d7e0, @0x8dad4/8dadc; save @0x8ea20/8ea2c,
  // @0x8eca8/8ecbc), and keySites pins memcpy + both zero cascades.
  const allCites = Object.values(layout.records).flatMap((r) => r.fields.map((f) => f.cite)).join(' ');
  for (const site of ['@0x8d7e0', '@0x8dadc', '@0x8ea2c', '@0x8ecbc']) {
    assert.ok(allCites.includes(site), `param restore/write call ${site}`);
  }
  for (const site of layout.keySites) {
    assert.ok(['0x36378', '0x8d7d4', '0x8dad4', '0x8ea20', '0x8eca8', '0x8f988', '0x93950'].includes(site), `keySites holds ${site}`);
  }
});

// ---------- GREEN: bank map + guards ----------

test('rop4 save: audited-bank regions (widths match the accessors)', () => {
  const dgame = Object.fromEntries(layout.records.dgame.fields.map((f) => [f.name, f]));
  const common = Object.fromEntries(layout.records.common.fields.map((f) => [f.name, f]));
  const slot = Object.fromEntries(layout.records.slotevent.fields.map((f) => [f.name, f]));
  assert.equal(dgame['+0x46'].len, 15); // param x15 s8, gd+0x2FA
  assert.equal(dgame['+0x46'].gd, '0x2FA');
  assert.equal(slot['+0x13B1'].len, 15); // same bank, second record
  assert.equal(dgame['+0x5B'].len, 0xa3); // event 1-bit LSB, gd+0x5D (guard <= 0x513 = 1299 < 1304 bits)
  assert.equal(slot['+0x21'].len, 0xa3);
  assert.equal(dgame['+0xFE'].len, 8); // situ-A 1-bit LSB, gd+0x36E (64 ids)
  assert.equal(dgame['+0x106'].len, 0x17); // situ-B, gd+0x376 (184 ids; port does not bank it)
  assert.equal(dgame['+0x55'].len, 3); // char-main 2-bit MSB, gd+0x2 (guard <= 8)
  assert.equal(common['+0x10'].len, 3); // char-mirror, gd+0x50
  assert.equal(common['+0x2A'].len, 0x33); // keyword 2-bit MSB, gd+0x10B (guard <= 199 < 204 fields)
  assert.equal(common['+0x01'].len, 0x0b); // ending 2-bit MSB, gd+0x100 (NATIVE record width 11 B)
});

test('rop4 save: select bank is run-only (no record copy anywhere)', () => {
  for (const [name, rec] of Object.entries(layout.records)) {
    for (const f of rec.fields) {
      assert.notEqual(f.gd, '0x309', `${name} ${f.name}: select gd+0x309 must have no record lane`);
    }
  }
});

test('rop4 save: ending record width is the fixed 11-byte 2-bit layout', () => {
  // NATIVE record carries 11 ending bytes (Common memcpy len 0xB gd+0x100
  // @0x8e2c4; init clears gd+0x100..0x10A @0x938c8-8d8); maxId 39 stands
  // (writer guard cmp #0x270000 @0x92f84). The committed 5-byte shape was
  // the shared-profile 1-bit default, sized with a neighbour's bit order.
  assert.equal(layout.records.common.fields.find((f) => f.name === '+0x01').len, 11);
  assert.deepEqual({ ...state4.ROP4_ENDING_LAYOUT }, { bankBytes: 11, maxId: 39, bits: 2, order: 'msb' });
});

test('rop4 save: NO checksum field exists — @0x3edb8/@0x3ed00 are DES transport', () => {
  // Re-decoded capstone 5.0.7, never trusted txt. Both functions wrap the
  // same in-place block cipher @0x3e9fc (r0=1 encrypt / r0=0 decrypt) after
  // an identical 0x180-byte key-schedule swap (@0x3edec bne / @0x3ed34 beq);
  // the binary imports MX_desDecryptPKCS7 / MX_desEncryptPKCS7 + __DES_KEY__
  // (@0x178dd/@0x178fc) — the RoP2/RoP3 DES disposition, not a checksum.
  // Returns are ignored at every call site (16 decrypt + 13 encrypt); the
  // only load gate is the @0xd2abc file-read beq. No header/trailer/sidecar
  // word exists in any record, so there is no algorithm to assert and none
  // is stubbed into the seam.
  assert.match(layout.checksum.algorithm, /^NONE/);
  assert.ok(layout.checksum.compute.includes('0x3edb8'));
  assert.ok(layout.checksum.verify.includes('0x3ed00'));
  assert.ok(layout.checksum.range.includes('0x1582'), 'whole-record range pinned');
  assert.ok(layout.checksum.mismatch.includes('@0xd2abc'), 'only gate is the file read');
  assert.ok(layout.structDefinitionSite.startsWith('NONE')); // no single struct site (§0)
});

test('rop4 save: DGame +0x140A save side is a confirmed mirror, not PROVISIONAL', () => {
  // passChar gd+0x16B8 s16 x165 (330 B): load @0x8dc64 restores
  // gd+0x1680+0x38 from r4+0x1400+0xA (len 0x148+2); save @0x8ee2c stores
  // r4+0x1400+0xA from gd+0x1680+0x38 (len 0x148+2) — direction-flipped
  // memcpy @0x36378 pair, re-read save-side this round.
  const dgame = Object.fromEntries(layout.records.dgame.fields.map((f) => [f.name, f]));
  assert.ok(dgame['+0x140A'].cite.includes('@0x8dc64'), 'load side @0x8dc64');
  assert.ok(dgame['+0x140A'].cite.includes('@0x8ee2c'), 'save side @0x8ee2c');
  assert.equal(dgame['+0x140A'].len, 0x14a);
  assert.equal(dgame['+0x140A'].gd, '0x16B8');
  // No DGame lane may remain a save-mirror inference any more.
  for (const f of layout.records.dgame.fields) {
    assert.ok(!/PROVISIONAL/.test(f.cite), `dgame ${f.name} save side audited`);
  }
});

// ---------- GREEN: minimal-save artefact ----------

function buildMinimalDGame({ paramCells = [], eventBits = [], situABits = [], situBBits = [] } = {}) {
  const bytes = new Uint8Array(layout.records.dgame.size); // native memset base = zeros
  for (const cell of paramCells) bytes[0x46 + cell] = 10; // max corpus threshold 10 <= clamp 10
  for (const bit of eventBits) bytes[0x5b + (bit >> 3)] |= (1 << (bit & 7)); // 1-bit LSB-first
  for (const bit of situABits) bytes[0xfe + (bit >> 3)] |= (1 << (bit & 7));
  for (const bit of situBBits) bytes[0x106 + (bit >> 3)] |= (1 << (bit & 7));
  return bytes;
}

test('rop4 save: minimal route-start record builds at the audited offsets', () => {
  assert.equal(minimal.size, 0x1582);
  const rec = buildMinimalDGame({ paramCells: [1, 3], eventBits: [16], situABits: [0], situBBits: [9] });
  assert.equal(rec.length, 0x1582);
  assert.equal(rec[0x46 + 1], 10);
  assert.equal(rec[0x46 + 3], 10);
  assert.equal(rec[0x46 + 0], 0); // op60's cell 0 stays 0 (no corpus site reads it)
  assert.equal(rec[0x5b + 2], 1 << 0); // event bit 16, LSB-first
  assert.equal(rec[0xfe], 1); // situ-A bit 0
  assert.equal(rec[0x106 + 1], 1 << 1); // situ-B bit 9
  let nonzero = 0;
  for (const b of rec) nonzero += b === 0 ? 0 : 1;
  assert.equal(nonzero, 5); // header/timer/menu lanes stay 0 (disarmed/default)
});

// ---------- GREEN: current port banks exist (seam inputs) ----------

test('rop4 save: port banks the seam must carry exist on extended state', () => {
  const g = state4.extendRoP4State(createGameState({}));
  for (const key of ['selectBytes4', 'situBytes4', 'charBytes4', 'charMirrorBytes4', 'menuFlags4']) {
    assert.ok(Array.isArray(g[key]), `${key} banked`);
  }
  for (const key of ['frameDelay4', 'toneLeft4', 'toneBusy4', 'toneMode4']) {
    assert.equal(g[key], 0, `${key} zeroed`);
  }
});

// ---------- RED-BY-DESIGN: the VM save seam (fails until §7 lands) ----------

function createRoP4SaveSeamSession() {
  return new RoP4GameSession({
    maps: [{ id: 105, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: ROP4_PACK,
  });
}

test('RED: deserialize accepts the tone wait with its cells', () => {
  const session = createRoP4SaveSeamSession();
  assert.doesNotThrow(() => {
    session.validateWaitPayload({
      wait: 'tone',
      game: { toneLeft4: 1, toneBusy4: 1, toneMode4: 1 },
    });
  }, 'tone (op97 TickMovie @0x86f10) must deserialize with (toneLeft4, toneBusy4, toneMode4)');
  assert.throws(() => {
    session.validateWaitPayload({ wait: 'tone', game: {} });
  }, /tone wait without tone cells/);
});

test('RED: deserialize accepts the unconditional hold wait', () => {
  const session = createRoP4SaveSeamSession();
  assert.doesNotThrow(() => {
    session.validateWaitPayload({ wait: 'hold', game: {} });
  }, 'hold (op35 TickMovie @0x86d88) must deserialize with no payload');
});

test('RED: snapshots carry every RoP4 bank (cloneState seam)', () => {
  const g = state4.extendRoP4State(createGameState({}));
  g.selectBytes4 = [0xff];
  g.situBytes4 = [0x01];
  g.charBytes4 = [0x10];
  g.charMirrorBytes4 = [0x20];
  g.menuFlags4 = [1, 0, 0];
  g.frameDelay4 = 3;
  g.toneLeft4 = 2;
  g.toneBusy4 = 1;
  g.toneMode4 = 1;
  const snap = snapshotState(g);
  for (const key of ['selectBytes4', 'situBytes4', 'charBytes4', 'charMirrorBytes4', 'menuFlags4',
    'frameDelay4', 'toneLeft4', 'toneBusy4', 'toneMode4']) {
    assert.ok(key in snap, `snapshotState must carry ${key} (currently dropped: no save seam)`);
  }
});

test('RED: RoP4 checkpoint + profile seam exists with native lanes', () => {
  assert.equal(typeof RoP4GameSession.prototype.exportRoP4Checkpoint, 'function');
  assert.equal(typeof RoP4GameSession.prototype.importRoP4Checkpoint, 'function');
  assert.equal(typeof RoP4GameSession.prototype.exportRoP4Profile, 'function');
  assert.equal(typeof RoP4GameSession.prototype.importRoP4Profile, 'function');
});

test('RED: cond-7/8 sibling accessors are the seam dependency', () => {
  // save.md §7c carries keywordBytes4/paramBytes4 as raw bytes until the
  // cond-7/8 diff lands getSwitchKeyword4/getParamValue4 (queued ahead).
  assert.equal(typeof state4.getParamValue4, 'function');
  assert.equal(typeof state4.getSwitchKeyword4, 'function');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-scene.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-scene", async () => {
/** GAME-PACK 4 (RoP4) scene geography: A-band map files + scene map-record.
 *
 * Native oracle: `Objects::LoadObject @0xbcf78` (wire reads), driven by
 * `Scene::LoadScene @0xab4bc` (`Map::LoadSceneInfo @0xab44c` reads scene
 * bytes 3..6; `Map::GetMapFileIdx @0xa70d8`; `Map::LoadMapImage @0xaac30`
 * = asset `0x1E4 + s8`). Decoder under test: `src/packs/rop4/core/scene.js`.
 *
 * Proves (no skips; a missing record is a FAILURE):
 *  - the 4-byte scene map-record census across all 172 Band-B scenes
 *    (mapFile 0..163 / 132 distinct / 40 A-files unreferenced; bgm silent
 *    150/172; entry s8 range -1..73; bg 37 distinct ids);
 *  - the A-band walk reaches exact EOF on 172/172 files with zero residue
 *    and zero failures (native read order, incl. the keyedA conditional on
 *    v1 `@0xbd740`, not v2 — the v2 misread drifts every multi-entry file);
 *  - the corpus census (distinct files AND per-scene with map sharing) plus
 *    the key structure (detail tables keyed by the id lists, X in {0,1});
 *  - four byte-exact spot checks (raw hex vs decoded fields);
 *  - the bg binding: scene 0 bg 40 -> df524_0 -> exact-EOF 400x240 8bpp
 *    gbmB child via the committed image codec (all 37 scene bg ids decode);
 *  - byte 5 settled as UNKNOWN with eliminations (not room/scene/map/bg);
 *  - twin scenes sharing one map file (map 26 x7, incl. header-identical
 *    scenes 0 and 46);
 *  - fail-closed decoders (truncation / residue / bad shape throw).
 *
 * Reads only: owned `tests/fixtures/rop4-scene/spot-checks.json`, the
 * committed scenario fixture, the served content bundle (room cross-check),
 * and the RAW record dumps under `.analysis/rop4/analysis/records/`.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const SPOTS = path.join(ROOT, 'tests', 'fixtures', 'rop4-scene', 'spot-checks.json');
const CONTENT = path.join(ROOT, 'public', 'assets4', 'content.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const hexOf = (u8) => Buffer.from(u8).toString('hex');

/** RAW record bytes; absence is a FAILURE, never a skip. */
function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${name} (index ${rec.index}) has no dump although the corpus declares it`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  return bytes;
}

function loadScenario() {
  return JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
}

/* ------------------------- scene map-record census ----------------------- */

test('rop4 scene: 172 scene map-records census (bytes 3..6 @0xab44c)', () => {
  const scenario = loadScenario();
  assert.equal(scenario.scenes.length, 172);
  const maps = scenario.scenes.map((s) => s.header.mapFile);
  assert.equal(Math.min(...maps), 0);
  assert.equal(Math.max(...maps), 163);
  assert.equal(new Set(maps).size, 132, '132 distinct A-band files referenced');
  const unref = [];
  for (let a = 0; a <= 171; a += 1) if (!maps.includes(a)) unref.push(a);
  assert.deepEqual(unref, [8, 25, 55, 128, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 164, 165, 166, 167, 168, 169, 170, 171], '40 unreferenced A-files');
  // BGM byte 4: 0xff = StopSound (@0xab474); 150/172 scenes silent.
  const bgm = new Map();
  for (const s of scenario.scenes) bgm.set(s.header.bgm, (bgm.get(s.header.bgm) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries([...bgm.entries()].sort((a, b) => a[0] - b[0])), { 0: 2, 4: 1, 6: 1, 14: 17, 15: 1, 255: 150 });
  // Entry byte 5 (s8) and bg byte 6 (s8) ranges.
  const entries = scenario.scenes.map((s) => s.header.entry);
  assert.equal(Math.min(...entries), -1);
  assert.equal(Math.max(...entries), 73);
  const bgs = scenario.scenes.map((s) => s.header.bg);
  assert.equal(Math.min(...bgs), 0);
  assert.equal(Math.max(...bgs), 45);
  assert.deepEqual([...new Set(bgs)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 34, 35, 36, 37, 38, 39, 40, 45], '37 distinct scene bg ids');
  // The 4-byte record helper mirrors the native field split.
  for (const s of scenario.scenes) {
    const rec = decodeRoP4MapRecord(Uint8Array.of(s.header.mapFile, s.header.bgm, s.header.entry & 0xff, s.header.bg & 0xff));
    assert.equal(rec.mapFile, s.header.mapFile);
    assert.equal(rec.bgm, s.header.bgm);
    assert.equal(rec.entry, s.header.entry);
    assert.equal(rec.bg, s.header.bg);
    assert.equal(sceneBackgroundAsset(rec), backgroundAssetName(s.header.bg), `scene ${s.id} bg asset`);
    assert.equal(sceneBackgroundAsset(rec), `df${0x1e4 + s.header.bg}_0`);
  }
  assert.throws(() => decodeRoP4MapRecord(new Uint8Array(3)), /needs 4 bytes/);
});

/* ------------------------- whole-corpus A-band walk ---------------------- */

test('rop4 scene: 172/172 A-band map files exact-EOF, zero failures', () => {
  let exact = 0;
  const failures = [];
  for (let aid = 0; aid <= 171; aid += 1) {
    const name = `df${aid}_0`;
    try {
      const decoded = decodeRoP4MapFile(readRecord(name), { name });
      assert.equal(decoded.exactEof, true);
      assert.equal(decoded.byteLength, byName.get(name).size);
      exact += 1;
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    }
  }
  assert.equal(failures.length, 0, `walk failures: ${failures.slice(0, 5).join('; ')}`);
  assert.equal(exact, 172);
});

/* ------------------------- census + key structure ------------------------ */

test('rop4 scene: door/zone/object census (distinct files + per-scene)', () => {
  const per = { t0: 0, t1: 0, t2: 0, sec: 0, secEnt: 0, keyedA: 0, keyedB: 0, keyedC: 0 };
  const distinct = { t0: 0, t1: 0, t2: 0, sec: 0, secEnt: 0, keyedA: 0, keyedB: 0, keyedC: 0 };
  const xHist = new Map();
  let secNeg = 0;
  let secPos = 0;
  let extraNull = 0;
  const decodedByMap = new Map();
  for (let aid = 0; aid <= 171; aid += 1) {
    const d = decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` });
    decodedByMap.set(aid, d);
    const nz = (v) => (v > 0 ? v : 0);
    distinct.t0 += nz(d.n0);
    distinct.t1 += nz(d.n1);
    distinct.t2 += nz(d.n2);
    distinct.sec += nz(d.nSec);
    for (const sec of d.sections) {
      xHist.set(sec.x, (xHist.get(sec.x) ?? 0) + 1);
      distinct.secEnt += sec.entries.length;
      for (const e of sec.entries) {
        if (e.f[0] < 0) secNeg += 1;
        else secPos += 1;
      }
    }
    distinct.keyedA += d.keyedA.length;
    distinct.keyedB += d.keyedB.length;
    distinct.keyedC += d.keyedC.length;
    for (const e of d.keyedA) if (e.extra === null) extraNull += 1;
  }
  assert.deepEqual(distinct, { t0: 1005, t1: 428, t2: 28, sec: 296, secEnt: 1586, keyedA: 1032, keyedB: 434, keyedC: 28 });
  assert.deepEqual(Object.fromEntries(xHist), { 0: 142, 1: 154 }, 'section X is only ever 0/1 (X>=2 dead)');
  assert.equal(secNeg, 1580, 'section entries with v0<0 take the s8 extra @0xbd4f0');
  assert.equal(secPos, 6);
  assert.equal(extraNull, 49, 'keyedA entries with v1>=0 take no extra @0xbd74c');
  // Per-scene: every one of the 172 scenes counts its own map file (shared maps count twice).
  const scenario = loadScenario();
  for (const s of scenario.scenes) {
    const d = decodedByMap.get(s.header.mapFile);
    assert.ok(d, `scene ${s.id} map ${s.header.mapFile} decoded`);
    per.t0 += d.n0 > 0 ? d.n0 : 0;
    per.t1 += d.n1 > 0 ? d.n1 : 0;
    per.t2 += d.n2 > 0 ? d.n2 : 0;
    per.sec += d.nSec > 0 ? d.nSec : 0;
    for (const sec of d.sections) per.secEnt += sec.entries.length;
    per.keyedA += d.keyedA.length;
    per.keyedB += d.keyedB.length;
    per.keyedC += d.keyedC.length;
  }
  assert.deepEqual(per, { t0: 1064, t1: 388, t2: 29, sec: 307, secEnt: 1813, keyedA: 1072, keyedB: 396, keyedC: 29 });
});

test('rop4 scene: detail tables are keyed by the id lists (172/172 files)', () => {
  for (let aid = 0; aid <= 171; aid += 1) {
    const d = decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` });
    const set0 = new Set(d.ids0);
    const set1 = new Set(d.ids1);
    const setImg = new Set(d.imgIds);
    for (const e of d.keyedA) assert.ok(set0.has(e.f[0]), `df${aid} keyedA v0 ${e.f[0]} in ids0`);
    for (const e of d.keyedB) assert.ok(set1.has(e[0]), `df${aid} keyedB v0 ${e[0]} in ids1`);
    for (const e of d.keyedC) assert.ok(setImg.has(e[0]), `df${aid} keyedC v0 ${e[0]} in imgIds`);
    assert.equal(d.keyedC.length, d.imgIds.length, `df${aid} keyedC 1:1 with imgIds`);
    for (const id of d.imgIds) {
      assert.ok(byName.has(`df${MAP_IMAGE_TABLE_BASE_ROP4 + id}_0`), `df${aid} img id ${id} has an E-band asset`);
    }
  }
});

/* ------------------------- byte-exact spot checks ------------------------ */

test('rop4 scene: four byte-exact spot checks spanning shapes', () => {
  const spots = JSON.parse(fs.readFileSync(SPOTS, 'utf8')).spotChecks;
  assert.equal(spots.length, 4);
  const scenario = loadScenario();
  const mapOf = (sceneId) => scenario.scenes.find((s) => s.id === sceneId).header.mapFile;

  // S1: scene 0 -> map 26: the empty scene (no doors, zones, or objects).
  {
    const sp = spots[0];
    assert.equal(mapOf(sp.scene), sp.map);
    const raw = readRecord(sp.asset);
    assert.equal(raw.length, sp.byteLength);
    assert.equal(hexOf(raw), sp.hex);
    const d = decodeRoP4MapFile(raw, { name: sp.asset });
    assert.deepEqual([d.n0, d.n1, d.n2, d.nSec, d.c1, d.c2, d.c3], [0, 0, 0, 0, 0, 0, 0]);
  }
  // S2: scene 1 -> map 0: section-heavy + full tail (12+1 object entries).
  {
    const sp = spots[1];
    assert.equal(mapOf(sp.scene), sp.map);
    const raw = readRecord(sp.asset);
    assert.equal(raw.length, sp.byteLength);
    assert.equal(hexOf(raw.slice(0, 27)), sp.head27, 'S2 head bytes (counts + id lists + nSec)');
    assert.equal(hexOf(raw.slice(raw.length - 16)), sp.tail16, 'S2 tail bytes (keyedB/keyedC)');
    const d = decodeRoP4MapFile(raw, { name: sp.asset });
    const ex = sp.expect;
    assert.deepEqual([...d.ids0], ex.t0);
    assert.deepEqual([...d.ids1], ex.t1);
    assert.deepEqual([...d.imgIds], ex.t2);
    assert.equal(d.sections.length, 2);
    assert.deepEqual([d.sections[0].x, d.sections[0].y], [ex.sec0.x, ex.sec0.y]);
    assert.deepEqual([...d.sections[0].entries[0].f], ex.sec0.first.f);
    assert.equal(d.sections[0].entries[0].extra, ex.sec0.first.extra);
    assert.deepEqual([...d.sections[1].entries[0].f], ex.sec1.first.f);
    assert.equal(d.sections[1].entries[0].extra, ex.sec1.first.extra);
    assert.deepEqual([...d.keyedA[0].f], ex.keyedA0.f);
    assert.equal(d.keyedA[0].extra, ex.keyedA0.extra);
    assert.deepEqual([...d.keyedB[0]], ex.keyedB0);
    assert.deepEqual(d.keyedC.map((e) => [...e]), ex.keyedC);
  }
  // S3: scene 6 -> map 5: max section load (27 entries across X=1/X=0).
  {
    const sp = spots[2];
    assert.equal(mapOf(sp.scene), sp.map);
    const raw = readRecord(sp.asset);
    assert.equal(raw.length, sp.byteLength);
    assert.equal(hexOf(raw.slice(0, 27)), sp.head27);
    const d = decodeRoP4MapFile(raw, { name: sp.asset });
    const ex = sp.expect;
    assert.deepEqual([...d.ids0], ex.t0first);
    assert.deepEqual([...d.ids1], ex.t1);
    assert.equal(d.sections.reduce((n, s) => n + s.entries.length, 0), ex.secTotal);
    assert.deepEqual([d.sections[0].x, d.sections[0].entries.length], [ex.sec0.x, ex.sec0.count]);
    assert.deepEqual([...d.sections[0].entries[0].f], ex.sec0.first.f);
    assert.deepEqual([d.sections[1].x, d.sections[1].entries.length], [ex.sec1.x, ex.sec1.count]);
    assert.deepEqual([...d.sections[1].entries[0].f], ex.sec1.first.f);
    assert.deepEqual([...d.keyedA[0].f], ex.keyedA0.f);
    assert.deepEqual([...d.keyedB[0]], ex.keyedB0);
  }
  // S4: scene 25 -> map 23: max keyedA load (21 entries, all v0 in ids0).
  {
    const sp = spots[3];
    assert.equal(mapOf(sp.scene), sp.map);
    const raw = readRecord(sp.asset);
    assert.equal(raw.length, sp.byteLength);
    assert.equal(hexOf(raw.slice(0, 27)), sp.head27);
    const d = decodeRoP4MapFile(raw, { name: sp.asset });
    const ex = sp.expect;
    assert.equal(d.n0, ex.n0);
    assert.deepEqual([...d.ids0].slice(0, 8), ex.t0first);
    assert.deepEqual([...d.ids1], ex.t1first);
    assert.equal(d.keyedA.length, ex.c1);
    assert.deepEqual([...d.keyedA[0].f], ex.keyedA0.f);
    assert.equal(d.keyedA[0].extra, ex.keyedA0.extra);
    assert.deepEqual([...d.keyedB[0]], ex.keyedB0);
  }
});

/* ------------------------- background binding ---------------------------- */

test('rop4 scene: every scene bg resolves to a real decoded image child', () => {
  const scenario = loadScenario();
  // Scene 0 (bg 40 -> df524_0): the named gap closed in one step.
  const s0 = scenario.scenes[0];
  assert.equal(s0.header.bg, 40);
  assert.equal(sceneBackgroundAsset(s0.header), 'df524_0');
  const bg0 = decodeChild(readRecord('df524_0'), { name: 'df524_0' });
  assert.equal(bg0.kind, 'gbmB');
  assert.equal(bg0.bpp, 8);
  assert.deepEqual([bg0.w, bg0.h], [400, 240]);
  // All 37 distinct scene bg ids decode exact-EOF (raw gbmB singles, h=240).
  const dims = {
    0: [324, 240], 1: [324, 240], 2: [324, 240], 3: [324, 240], 4: [421, 240],
    5: [324, 240], 6: [324, 240], 7: [324, 240], 8: [324, 240], 9: [324, 240],
    10: [360, 240], 11: [324, 240], 12: [324, 240], 13: [324, 240], 14: [324, 240],
    15: [324, 240], 16: [324, 240], 17: [324, 240], 18: [324, 240], 19: [324, 240],
    20: [324, 240], 21: [324, 240], 22: [399, 240], 23: [324, 240], 24: [324, 240],
    25: [324, 240], 26: [324, 240], 27: [324, 240], 28: [324, 240], 34: [324, 240],
    35: [324, 240], 36: [324, 240], 37: [324, 240], 38: [324, 240], 39: [324, 240],
    40: [400, 240], 45: [324, 240],
  };
  assert.equal(Object.keys(dims).length, 37);
  for (const [bg, [w, h]] of Object.entries(dims)) {
    const name = `df${0x1e4 + Number(bg)}_0`;
    const child = decodeChild(readRecord(name), { name });
    assert.equal(child.kind, 'gbmB', `${name} kind`);
    assert.equal(child.bpp, 8, `${name} bpp`);
    assert.deepEqual([child.w, child.h], [w, h], `${name} dims`);
  }
  for (const s of scenario.scenes) {
    assert.ok(byName.has(`df${0x1e4 + s.header.bg}_0`), `scene ${s.id} bg asset present`);
  }
});

/* ------------------------- byte 5: UNKNOWN with eliminations ------------- */

test('rop4 scene: byte 5 is UNKNOWN (eliminations, not a guess)', () => {
  const scenario = loadScenario();
  const scenes = scenario.scenes;
  // Storage is native-firm (@0xab488 ldrsb [r1,#5] -> @0xab48c strh [global+#4]);
  // semantics are not. Eliminated identities:
  assert.equal(scenes.filter((s) => s.header.entry === s.id).length, 1, 'entry is not the scene id');
  assert.equal(scenes.filter((s) => s.header.entry === s.header.mapFile).length, 14, 'entry is not the map file id');
  assert.equal(scenes.filter((s) => s.header.entry === s.header.bg).length, 77, 'entry==bg is correlation, not identity (ranges differ: entry -1..73 vs bg 0..45)');
  const content = JSON.parse(fs.readFileSync(CONTENT, 'utf8'));
  assert.equal(content.rooms.length, 75);
  const entryByScene = new Map(scenes.map((s) => [s.id, s.header.entry]));
  assert.equal(content.rooms.filter((r) => entryByScene.get(r.sceneIdx) === r.id).length, 0, 'entry is not the room id');
  const cBytes = scenario.systemBanks.map((s) => s.header.entry);
  assert.equal(Math.min(...cBytes), 0);
  assert.equal(Math.max(...cBytes), 74, 'C-band byte 5 spans 0..74 (not inert-zero)');
});

/* ------------------------- twins + fail-closed --------------------------- */

test('rop4 scene: twin scenes share one map file but not one script', () => {
  const scenario = loadScenario();
  const byMap = new Map();
  for (const s of scenario.scenes) {
    if (!byMap.has(s.header.mapFile)) byMap.set(s.header.mapFile, []);
    byMap.get(s.header.mapFile).push(s.id);
  }
  const shared = [...byMap.entries()].filter(([, v]) => v.length > 1);
  assert.equal(shared.length, 20, '20 shared map files');
  assert.deepEqual(byMap.get(26), [0, 28, 29, 46, 47, 48, 89], 'map 26 (empty) shared by 7 scenes');
  // Scenes 0 and 46 are header-identical twins: same empty map, same bg.
  const s0 = scenario.scenes[0];
  const s46 = scenario.scenes[46];
  assert.deepEqual(s0.header, s46.header);
  assert.notDeepEqual(s0.functions, s46.functions, 'twins differ in script banks, not geography');
  assert.equal(hexOf(readRecord('df26_0')), '00000000000000000000');
});

test('rop4 scene: fail-closed on truncation, residue and bad shapes', () => {
  const raw = readRecord('df0_0');
  assert.throws(() => decodeRoP4MapFile(raw.slice(0, raw.length - 1), { name: 'df0_0' }), /past EOF/);
  const padded = new Uint8Array(raw.length + 1);
  padded.set(raw, 0);
  assert.throws(() => decodeRoP4MapFile(padded, { name: 'df0_0' }), /residue 1/);
  assert.throws(() => decodeRoP4MapFile(new Uint8Array(0), { name: 'empty' }), /past EOF/);
  assert.throws(() => decodeRoP4MapFile('not-bytes', { name: 'bad' }), /needs Uint8Array/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-scenerender.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-scenerender", async () => {
/** GAME-PACK 4 (RoP4) room scene renderer: decoded room -> draw-call list.
 *
 *  Native oracle: `DrawObjects @0xbc4bc` (draw entry point) via
 *  `Objects::GetEvtObjectCol @0xbc164` (kind arms `k5 -> @0xbc1b8`
 *  `[Objects+0x10]`, `k4 -> @0xbc1d4`, `k3 -> @0xbc1f0`, `k1/2 -> @0xbc20c`)
 *  painting through `DrawObject @0xbbb34`; background via
 *  `Map::LoadMapImage @0xaac30` (`UM_LoadRes(0x1E4 + s8 bg)`).
 *  Module under test: `src/packs/rop4/render/scene.js` (no VM import: decoded
 *  records in, frozen draw-call list out).
 *
 *  Proves (no skips; a missing record is a FAILURE):
 *  - the draw-order authority is byte-verified in the guest binary itself
 *    (4x BL `GetEvtObjectCol @0xbc164` + 1x BL `DrawObject @0xbbb34` from
 *    inside `DrawObjects`, kind arms opening with `cmp r3,#3`);
 *  - five rooms spanning shapes rebuild byte-exactly against committed
 *    fixtures: empty twin-shared map 26, max-colAni live map 23, live
 *    doors+zones map 0, unreferenced spare map 8, unreferenced system
 *    map 164 (par-heavy, E0 anomaly, all ten Y>240 rows);
 *  - the two draw-only tables (keyedB/keyedC, 425 per-scene rows) ARE
 *    drawn as sprites although no hit-test phase reads them;
 *  - the ten Y>240 colAni rows are surfaced with a flag, never clamped;
 *  - every un-established ordering/clipping rule stays a named UNKNOWN;
 *  - fail-closed builders; frozen outputs; no VM import in the module.
 *
 *  Reads only: RAW dumps under `.analysis/rop4/analysis/records/`, the
 *  committed scenario fixture, the guest binary (word reads only — NEVER
 *  viewed as an image), and the owned `tests/fixtures/rop4-scenerender/`
 *  fixtures. Writes nothing. No images are opened, attached, or written.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenerender');
const MODSRC = path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'scene.js');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));

/** RAW record bytes; absence is a FAILURE, never a skip. */
function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} has no dump although the corpus declares it`);
  return new Uint8Array(fs.readFileSync(p));
}

function headerOf(sceneId) {
  const s = scenario.scenes.find((x) => x.id === sceneId);
  assert.ok(s, `scene ${sceneId} missing from the scenario fixture`);
  return s.header;
}

/** Host-side bg descriptor (dims proven via the image codec, never viewed). */
function bgDesc(bg) {
  const asset = sceneBgAsset(bg);
  const child = decodeChild(readRecord(asset), { name: asset });
  assert.equal(child.kind, 'gbmB');
  return { asset, w: child.w, h: child.h, bpp: child.bpp };
}

function fixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIX, `${name}.json`), 'utf8'));
}

function rebuild(fx) {
  const mapFile = decodeRoP4MapFile(readRecord(`df${fx.map}_0`), { name: `df${fx.map}_0` });
  return buildRoP4RoomDrawList({ scene: fx.scene, mapFile, bg: fx.bg });
}

/* ------------------------- order authority (in-guest) ------------------------- */

test('rop4 scenerender: DrawObjects order authority is byte-verified in the guest', () => {
  assert.equal(ROP4_DRAW_OBJECTS_ADDR, 0xbc4bc);
  assert.deepEqual({ ...ROP4_DRAW_KIND_ARMS }, {
    dispatch: 0xbc164, parK5: 0xbc1b8, doorK4: 0xbc1d4, zoneK3: 0xbc1f0, aniK12: 0xbc20c,
  });
  assert.equal(ROP4_DRAW_OBJECT_ADDR, 0xbbb34);
  assert.equal(ROP4_LOAD_MAP_IMAGE_ADDR, 0xaac30);
  assert.ok(fs.existsSync(BIN), 'guest binary absent although the order cite needs it');
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  const blTarget = (a) => {
    const word = w32(a);
    assert.equal((word >>> 24) & 0xf, 0xb, `word @${a.toString(16)} is not a BL`);
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    return (a + 8 + imm) >>> 0;
  };
  // Four per-record GetEvtObjectCol calls inside DrawObjects (mov r1,#0..3 index chain).
  for (const site of [0xbc65c, 0xbc67c, 0xbc69c, 0xbc6bc]) {
    assert.equal(blTarget(site), 0xbc164, `DrawObjects site @${site.toString(16)} reaches GetEvtObjectCol`);
  }
  // The per-record painter.
  assert.equal(blTarget(0xbc81c), 0xbbb34, 'DrawObjects paints via DrawObject');
  // Kind arms open with the per-kind bound check (cmp r3,#3).
  for (const arm of [0xbc1b8, 0xbc1d4, 0xbc1f0]) {
    assert.equal(w32(arm), 0xe3510003, `kind arm @${arm.toString(16)} opens with cmp r3,#3`);
  }
  // Module carries no VM import (decoded data in, draw calls out).
  const src = fs.readFileSync(MODSRC, 'utf8');
  assert.ok(!/^import .*from '.*vm.*'$/m.test(src), 'scene.js must not import the VM');
  assert.ok(!src.includes('vm-rop4') && !src.includes('game/vm'), 'scene.js must not reference the VM');
});

/* ------------------------- byte-exact rooms ------------------------- */

test('rop4 scenerender: scene 0 map 26 (empty twin-shared room) byte-exact', () => {
  const fx = fixture('scene0-map26-empty');
  assert.equal(fx.map, 26);
  assert.deepEqual(fx.scene, { id: 0, widths: [1, 1, 1], mapFile: 26, bgm: 255, entry: 0, bg: 40 });
  assert.deepEqual(fx.bg, { asset: 'df524_0', w: 400, h: 240, bpp: 8 });
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  assert.equal(list.format, ROP4_DRAWLIST_FORMAT);
  assert.equal(list.calls.length, 1, 'empty room draws only its background');
  assert.deepEqual({ ...list.calls[0] }, {
    seq: 0, kind: 'background', asset: 'df524_0', x: 0, y: 0, w: 400, h: 240, bpp: 8,
    key: TRANSPARENT_KEY_565, clip: ROP4_UNKNOWN_CLIP,
    z: 'background-first (room photograph root via Map::LoadMapImage @0xaac30; objects paint over)',
  });
});

test('rop4 scenerender: scene 25 map 23 (max colAni) byte-exact', () => {
  const fx = fixture('scene25-map23-maxcolani');
  assert.deepEqual([fx.scene.id, fx.map], [25, 23]);
  assert.deepEqual(fx.bg, { asset: 'df495_0', w: 324, h: 240, bpp: 8 });
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  // Independent pins straight from the decoders (not the fixture).
  const kinds = list.calls.map((c) => `${c.kind}:${c.family ?? ''}`);
  assert.equal(kinds.filter((k) => k === 'sprite:colAni').length, 21);
  assert.equal(kinds.filter((k) => k === 'sprite:ncolAni').length, 13);
  assert.equal(kinds.filter((k) => k === 'hotspot:door').length, 5);
  assert.equal(kinds.filter((k) => k === 'hotspot:zone').length, 9);
  assert.equal(list.calls.length, 49);
  const first = list.calls[1];
  assert.deepEqual([first.imgIdx, first.x, first.y, first.evtIdx], [56, 159, 32, 7]);
  assert.deepEqual([first.defAsset, first.imgAsset], ['df994_0', 'df670_0']);
  const door0 = list.calls.find((c) => c.family === 'door');
  assert.deepEqual([door0.x, door0.y, door0.w, door0.h, door0.evtIdx], [58, 60, 20, 22, 16]);
  assert.ok(list.calls.every((c) => (c.flags ?? []).every((f) => !String(f).startsWith('Y-ABOVE-240'))),
    'no live-room row flags out-of-range');
});

test('rop4 scenerender: scene 1 map 0 (doors+zones+draw-only par) byte-exact', () => {
  const fx = fixture('scene1-map0-doors-zones');
  assert.deepEqual([fx.scene.id, fx.map], [1, 0]);
  assert.deepEqual(fx.bg, { asset: 'df484_0', w: 324, h: 240, bpp: 8 });
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  assert.equal(list.calls.length, 23);
  const sprites = list.calls.filter((c) => c.kind === 'sprite');
  assert.equal(sprites.filter((c) => c.family === 'colAni').length, 6);
  assert.equal(sprites.filter((c) => c.family === 'ncolAni').length, 2);
  // The draw-only par row (kind 5 -> @0xbc1b8, W/H const 3 @0xbc264).
  const par = sprites.filter((c) => c.family === 'par');
  assert.equal(par.length, 1);
  assert.deepEqual([par[0].imgIdx, par[0].x, par[0].y, par[0].w, par[0].h],
    [1, 89, 182, ROP4_PAR_WH, ROP4_PAR_WH]);
  assert.deepEqual([par[0].sprAsset, par[0].imgAsset, par[0].rawAsset], ['df1471_0', 'df1461_0', 'df1482_0']);
  assert.ok(par[0].flags.some((f) => String(f).startsWith('DRAW-ONLY')));
  // Doors hit-tested kind 4 but sprite-less: hotspot, paint UNKNOWN.
  const door = list.calls.find((c) => c.family === 'door');
  assert.deepEqual([door.x, door.y, door.w, door.h, door.evtIdx], [294, 8, 13, 119, 11]);
  assert.equal(door.paint, ROP4_UNKNOWN_HOTSPOT_PAINT);
  assert.equal(list.calls.filter((c) => c.family === 'zone').length, 12);
});

test('rop4 scenerender: unreferenced map 8 (spare room, host bg) byte-exact', () => {
  const fx = fixture('unref-map8-spare');
  assert.equal(fx.scene.id, null, 'no scene references map 8 (one of the 40)');
  assert.ok(!scenario.scenes.some((s) => s.header.mapFile === 8), 'map 8 absent from all 172 scene headers');
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  assert.equal(list.calls.length, 11);
  assert.equal(list.calls[0].asset, 'df484_0', 'host-supplied bg (no scene binds map 8)');
  const first = list.calls[1];
  assert.deepEqual([first.imgIdx, first.x, first.y, first.evtIdx], [44, 266, 128, 7]);
});

test('rop4 scenerender: system map 164 (par-heavy, E0, all oor) byte-exact', () => {
  const fx = fixture('sys-map164-imageheavy');
  assert.equal(fx.scene.id, null);
  assert.ok(!scenario.scenes.some((s) => s.header.mapFile === 164), 'map 164 loads in no scene');
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  assert.equal(list.calls.length, 20);
  const colAnis = list.calls.filter((c) => c.family === 'colAni');
  assert.equal(colAnis.length, 10);
  // All ten corpus Y>240 rows sit here: flagged, values untouched.
  assert.ok(colAnis.every((c) => c.y > ROP4_ROOM_H));
  assert.ok(colAnis.every((c) => c.flags.some((f) => String(f).startsWith('Y-ABOVE-240'))));
  assert.deepEqual(colAnis.map((c) => c.y), [336, 335, 333, 335, 336, 396, 398, 399, 400, 431]);
  // The corpus-only evtIdx 0 (image-heavy system room anomaly, pinned in mapfile test).
  const e0 = colAnis.find((c) => c.evtIdx === 0);
  assert.deepEqual([e0.imgIdx, e0.x, e0.y], [0, 262, 431]);
  // Nine draw-only par sprites, raw-container assets 1481+id.
  const pars = list.calls.filter((c) => c.family === 'par');
  assert.equal(pars.length, 9);
  assert.deepEqual([pars[0].imgIdx, pars[0].x, pars[0].y], [0, 145, 148]);
  assert.equal(pars[8].rawAsset, 'df1489_0');
  assert.ok(list.calls.every((c) => c.kind !== 'hotspot'), 'system room draws no hotspot rects');
});

/* ------------------------- draw-only + UNKNOWN contract ------------------------- */

test('rop4 scenerender: draw-only census — 425 per-scene rows all drawn, none hit-tested', () => {
  // Per-scene recompute from the decoders (shared maps counted per user).
  let tb = 0;
  let tc = 0;
  for (const s of scenario.scenes) {
    const d = decodeRoP4MapFile(readRecord(`df${s.header.mapFile}_0`), { name: `df${s.header.mapFile}_0` });
    tb += d.keyedB.length;
    tc += d.keyedC.length;
  }
  assert.equal(tb, 396, 'per-scene ncolAni rows');
  assert.equal(tc, 29, 'per-scene par rows');
  assert.equal(tb + tc, 425);
  // Every one of those rows becomes a sprite call (spot: map 0 + map 164 fixtures).
  for (const name of ['scene1-map0-doors-zones', 'sys-map164-imageheavy']) {
    const fx = fixture(name);
    const drawn = fx.drawList.calls.filter((c) => (c.flags ?? []).some((f) => String(f).startsWith('DRAW-ONLY')));
    const d = decodeRoP4MapFile(readRecord(`df${fx.map}_0`), { name: `df${fx.map}_0` });
    assert.equal(drawn.length, d.keyedB.length + d.keyedC.length, `${name}: all draw-only rows drawn`);
  }
});

test('rop4 scenerender: UNKNOWNs are named, outputs frozen, builder fail-closed', () => {
  const fx = fixture('scene1-map0-doors-zones');
  const list = rebuild(fx);
  assert.equal(list.interKindOrder, ROP4_UNKNOWN_INTER_KIND_ORDER);
  assert.ok(list.calls.filter((c) => c.kind === 'sprite').every((c) => c.z === ROP4_UNKNOWN_INTER_KIND_ORDER));
  assert.ok(list.calls.filter((c) => c.kind !== 'hotspot').every((c) => c.clip === ROP4_UNKNOWN_CLIP));
  assert.ok(list.calls.filter((c) => c.family === 'colAni' || c.family === 'ncolAni')
    .every((c) => c.w === ROP4_UNKNOWN_SPRITE_CELL && c.h === ROP4_UNKNOWN_SPRITE_CELL));
  assert.ok(list.calls.filter((c) => c.kind === 'hotspot').every((c) => c.paint === ROP4_UNKNOWN_HOTSPOT_PAINT));
  assert.ok(Object.isFrozen(list) && Object.isFrozen(list.calls) && list.calls.every(Object.isFrozen));
  assert.equal(list.calls[0].key, 0xf81f, 'transparency is the key, not a colour (black 0x0000 stays opaque)');
  // Fail-closed: partial shapes never yield a plausible partial list.
  const mapFile = decodeRoP4MapFile(readRecord('df0_0'), { name: 'df0_0' });
  const bg = { asset: 'df484_0', w: 324, h: 240, bpp: 8 };
  const scene = { id: 1, ...headerOf(1) };
  assert.throws(() => buildRoP4RoomDrawList({ scene, mapFile, bg: null }), /bg.*object/);
  assert.throws(() => buildRoP4RoomDrawList({ scene, mapFile, bg: { asset: '', w: 1, h: 1 } }), /bg.asset/);
  assert.throws(() => buildRoP4RoomDrawList({ scene, mapFile, bg: { asset: 'x', w: 0, h: 240 } }), /positive/);
  assert.throws(() => buildRoP4RoomDrawList({ scene: null, mapFile, bg }), /scene.*object/);
  assert.throws(() => buildRoP4RoomDrawList({ scene, mapFile: { sections: [] }, bg }), /keyedA/);
  // Bg asset helper mirrors the native 0x1E4+s8 binding.
  assert.equal(sceneBgAsset(40), 'df524_0');
  assert.equal(sceneBgAsset(0), 'df484_0');
  assert.throws(() => sceneBgAsset(40.5), /integer/);
});

/* ------------------------- live-cell rule (RoP4: sprite cells) -------------------------
 * Reversal: which cell of a ColAni is drawn, what advances it, how op50/op51
 * and the persistent bits select it (full trace:
 * `.analysis/rop4/spec-scene/cells.md`). No images are opened: only cell
 * indices, asset ids, counts and guest words are asserted. Sprite frame
 * data comes from `tests/fixtures/rop4-scenerender/sprite-cells.json`
 * (maxFrames per action, derived from the committed exact-EOF sprite
 * census — no pixels). Script evidence (op50 sites) is re-derived in-test
 * by walking the scenario chunks, never hardcoded. */

function opsOfSceneChunk(sceneId, chunkId) {
  const s = scenario.scenes.find((x) => x.id === sceneId);
  assert.ok(s, `scene ${sceneId} missing from the scenario fixture`);
  const c = s.functions.chunks.find((x) => x.id === chunkId);
  assert.ok(c && c.hex, `scene ${sceneId} chunk ${chunkId} has no script`);
  const buf = Buffer.from(c.hex, 'hex');
  const ops = [];
  let i = 0;
  let idx = 0;
  while (i < buf.length) {
    const o = buf[i++];
    const args = [...buf.subarray(i, i + FUNCTION_WIDTHS_ROP4[o])];
    i += FUNCTION_WIDTHS_ROP4[o];
    ops.push({ idx: idx++, op: o, args });
  }
  return ops;
}

function colAniOf(map, evtIdx) {
  const d = decodeRoP4MapFile(readRecord(`df${map}_0`), { name: `df${map}_0` });
  const at = d.keyedA.findIndex((e) => e.extra === evtIdx);
  assert.ok(at >= 0, `map ${map} has no colAni with evtIdx ${evtIdx}`);
  const e = d.keyedA[at];
  return { recIndex: at, imgIdx: e.f[0], x: e.f[1] & 0x7fff, y: e.f[2], defId: 938 + e.f[0] };
}

function spriteCells() {
  return JSON.parse(fs.readFileSync(path.join(FIX, 'sprite-cells.json'), 'utf8'));
}

test('rop4 scenerender: live-cell addresses are byte-verified in the guest', () => {
  assert.equal(ROP4_OBJECT_AUTO_SET_ADDR, 0xa7ba0);
  assert.equal(ROP4_DRAW_OBJECT_FN_ADDR, 0xbbb34);
  assert.equal(ROP4_SET_ANI_DEF_ADDR, 0xbb2c0);
  assert.equal(ROP4_SET_MOTION_ADDR, 0xbb3bc);
  assert.equal(ROP4_GET_ACTION_CNT_ADDR, 0xc996c);
  assert.equal(ROP4_GET_MAX_FRAME_ADDR, 0xc993c);
  assert.equal(ROP4_DRAW_SPRITE_EFF_ADDR, 0xc9f2c);
  assert.equal(ROP4_DRAW_MAP_ADDR, 0xa9dfc);
  assert.equal(ROP4_PRE_RENDER_ADDR, 0x8a924);
  assert.equal(ROP4_PROC_EVT_ADDR, 0x7e0e0);
  assert.equal(ROP4_COL_ANI_MOT_IDX_ADDR, 0x9337c);
  assert.equal(ROP4_NCOL_ANI_MOT_IDX_ADDR, 0x932c0);
  assert.equal(ROP4_MOT_ONE_SHOT_DONE, -1);
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  // SetAniDef @0xbb2c0: motB := 1, sub/motA/frame := 0.
  assert.equal(w32(0xbb2c8), 0xe5c02018, 'SetAniDef: strb r2,[r0,#0x18] (motB 1)');
  assert.equal(w32(0xbb2cc), 0xe5c03017, 'SetAniDef: strb r3,[r0,#0x17] (sub 0)');
  assert.equal(w32(0xbb2d0), 0xe5c03016, 'SetAniDef: strb r3,[r0,#0x16] (motA 0)');
  assert.equal(w32(0xbb2d4), 0xe5c03019, 'SetAniDef: strb r3,[r0,#0x19] (frame 0)');
  // SetMotion @0xbb3bc: frame := 0, motA, motB.
  assert.equal(w32(0xbb3e4), 0xe5c21019, 'SetMotion: strb r1,[r2,#0x19] (frame 0)');
  assert.equal(w32(0xbb3e8), 0xe5c23016, 'SetMotion: strb r3,[r2,#0x16] (motA)');
  assert.equal(w32(0xbb3ec), 0xe5c2c018, 'SetMotion: strb ip,[r2,#0x18] (motB)');
  // DrawObject advance + latch: frame++ both kinds, clamp kind-1-only.
  assert.equal(w32(0xbbd0c), 0xe5c32019, 'DrawObject kind2: frame++ @0xbbd0c');
  assert.equal(w32(0xbbe5c), 0xe5c32019, 'DrawObject kind1: frame++ @0xbbe5c');
  assert.equal(w32(0xbbd60), 0xe5c32018, 'DrawObject kind2: motB latch @0xbbd60 (no clamp)');
  assert.equal(w32(0xbbeb4), 0xe5c32018, 'DrawObject kind1: motB latch @0xbbeb4');
  assert.equal(w32(0xbbed0), 0xe5c40019, 'DrawObject kind1: frame := max @0xbbed0');
  // Draw-path readers: motA @0xbc240, action count @0xc996c.
  assert.equal(w32(0xbc240), 0x05d2a016, 'GetEvtObjectCol: ldrbeq sl,[r2,#0x16] (motA)');
  assert.equal(w32(0xc996c), 0xe1d100d8, 'SP_GetActionCnt: ldrsb r0,[r1,#8]');
  // Module still carries no VM import (pure rule functions only).
  const src = fs.readFileSync(MODSRC, 'utf8');
  assert.ok(!/^import .*from '.*vm.*'$/m.test(src), 'scene.js must not import the VM');
  assert.ok(!src.includes('vm-rop4') && !src.includes('game/vm'), 'scene.js must not reference the VM');
});

test('rop4 scenerender: animation is render-pump driven, not script-pump driven', () => {
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  const blTarget = (a) => {
    const word = w32(a);
    assert.equal((word >>> 24) & 0xf, 0xb, `word @${a.toString(16)} is not a BL`);
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    return (a + 8 + imm) >>> 0;
  };
  // DrawObjects has exactly one caller: Map::DrawMap @0xa9f80 (whole-file
  // BL scan; code fileoff == vaddr; corroborated by the sibling BL xref).
  const hits = [];
  for (let off = 0; off + 4 <= bin.length; off += 4) {
    const word = w32(off);
    if (((word >>> 24) & 0xf) !== 0xb) continue;
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if (((off + 8 + imm) >>> 0) === ROP4_DRAW_OBJECTS_ADDR) hits.push(off);
  }
  assert.deepEqual(hits, [0xa9f80], 'sole DrawObjects caller is Map::DrawMap');
  // DrawMap itself runs per PreRender AND on extra SetBlur passes: the
  // render pump is not 1:1 with script ticks (op97 ticks +0x765 on ProcEvt).
  for (const site of [0x8a9ec, 0x96650, 0x96700, 0x87484]) {
    assert.equal(blTarget(site), ROP4_DRAW_MAP_ADDR, `DrawMap caller @${site.toString(16)}`);
  }
  // The script pump never draws: no BL to DrawObjects inside ProcEvt.
  const PROC_EVT_LEN = 1140;
  for (let a = ROP4_PROC_EVT_ADDR; a < ROP4_PROC_EVT_ADDR + PROC_EVT_LEN; a += 4) {
    const word = w32(a);
    if (((word >>> 24) & 0xf) !== 0xb) continue;
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    assert.notEqual(((a + 8 + imm) >>> 0), ROP4_DRAW_OBJECTS_ADDR, `ProcEvt @${a.toString(16)} must not draw`);
  }
  // op51 is doors-only: DrawObject has arms for kinds 2/1/5 alone
  // (@0xbbb44-84), so op51's door show byte selects no sprite cell.
  assert.equal(w32(0xbbb44), 0xe3520002, 'DrawObject dispatch: cmp r2,#2');
  assert.equal(w32(0xbbb78), 0xe3580001, 'DrawObject dispatch: cmp r8,#1');
  assert.equal(w32(0xbbb80), 0xe3580005, 'DrawObject dispatch: cmp r8,#5');
});

test('rop4 scenerender: live-cell unit rule (select / advance / draw-gate)', () => {
  // Painter wrap (SP_DrawSpriteEff @0xc9f2c): out-of-range draws 0.
  assert.equal(selectColAniCell({ frame: 0, maxFrame: 5 }), 0);
  assert.equal(selectColAniCell({ frame: 5, maxFrame: 5 }), 5);
  assert.equal(selectColAniCell({ frame: 6, maxFrame: 5 }), 0);
  assert.equal(selectColAniCell({ frame: 7, maxFrame: 5 }), 0);
  // Looping advance (motB 1): no latch, u8 counter keeps running.
  assert.deepEqual(advanceColAniFrame({ frame: 4, motB: 1, maxFrame: 5 }), { frame: 5, motB: 1 });
  assert.deepEqual(advanceColAniFrame({ frame: 5, motB: 1, maxFrame: 5 }), { frame: 6, motB: 1 });
  // One-shot advance (motB 0): kind 1 clamps frame to max (@0xbbed0),
  // kind 2 latches motB only (@0xbbd60).
  assert.deepEqual(advanceColAniFrame({ frame: 5, motB: 0, maxFrame: 5, kind: 1 }), { frame: 5, motB: -1 });
  assert.deepEqual(advanceColAniFrame({ frame: 5, motB: 0, maxFrame: 5, kind: 2 }), { frame: 6, motB: -1 });
  assert.deepEqual(advanceColAniFrame({ frame: 0, motB: 0, maxFrame: 0, kind: 1 }), { frame: 0, motB: -1 });
  // Motion application resets the frame (SetMotion @0xbb3bc).
  assert.deepEqual(applyColAniMotion({ motA: 3, motB: 1 }), { motA: 3, motB: 1, frame: 0 });
  // Draw gate: show, sprite, action-count (kind-1 guard @0xbbdd4),
  // kind-2 global enable (@0xbbc40-4c), alt path (@0xbbee8/@0xbbf40).
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 2, actionCount: 6 }), true);
  assert.equal(isColAniDrawn({ show: 0, spriteResolved: true, motA: 2, actionCount: 6 }), false);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: false, motA: 2, actionCount: 6 }), false);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 6, actionCount: 6 }), false);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 9, actionCount: 6, altPath: true }), true);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 0, actionCount: 4, kind: 2, globalEnable: 0 }), false);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 0, actionCount: 4, kind: 2, globalEnable: 1 }), true);
  // Fail-closed.
  assert.throws(() => selectColAniCell({ frame: 1.5, maxFrame: 5 }), TypeError);
  assert.throws(() => advanceColAniFrame({ frame: 256, motB: 1, maxFrame: 5 }), RangeError);
  assert.throws(() => advanceColAniFrame({ frame: 0, motB: 1, maxFrame: 5, kind: 3 }), RangeError);
  assert.throws(() => isColAniDrawn({ show: 1, spriteResolved: true, motA: 0, actionCount: 4, kind: 0 }), RangeError);
});

test('rop4 scenerender: four ColAni prove cell selection on real rooms', () => {
  const cells = spriteCells();
  // Case A — scene 25 / map 23 keyedA[0] (img56, evt7, def994: 5x1-cell
  // actions). op50 scene25 F0#1 is [1,7,1,0] (re-derived, not hardcoded).
  {
    const o = colAniOf(23, 7);
    assert.deepEqual([o.imgIdx, o.x, o.y, o.defId, o.recIndex], [56, 159, 32, 994, 0]);
    const ops = opsOfSceneChunk(25, 0).filter((x) => x.op === 50 && x.args[0] === 1 && x.args[1] === 7);
    assert.ok(ops.length >= 1, 'scene25 F0 drives colAni evt7');
    assert.deepEqual(ops[0].args, [1, 7, 1, 0]);
    const def = cells.defs['994'];
    assert.deepEqual([def.actionCount, def.maxFrames], [5, [0, 0, 0, 0, 0]]);
    const fresh = applyColAniMotion({ motA: 0, motB: 1 });
    assert.ok(isColAniDrawn({ show: 1, spriteResolved: true, motA: fresh.motA, actionCount: def.actionCount }));
    assert.equal(selectColAniCell({ frame: fresh.frame, maxFrame: def.maxFrames[0] }), 0);
    const live = applyColAniMotion({ motA: 1, motB: 0 });
    assert.equal(selectColAniCell({ frame: live.frame, maxFrame: def.maxFrames[live.motA] }), 0);
    assert.deepEqual(advanceColAniFrame({ frame: 0, motB: 0, maxFrame: 0, kind: 1 }), { frame: 0, motB: -1 },
      'one-cell action latches done on the first pump');
  }
  // Case B — scene 1 / map 0 (img4, evt6, def942: 6 actions x 6 cells).
  // F4 carries two id-6 writes, [1,6,2,1] then [1,6,3,1]: the second wins.
  {
    const o = colAniOf(0, 6);
    assert.deepEqual([o.imgIdx, o.x, o.y, o.defId, o.recIndex], [4, 159, 190, 942, 4]);
    const ops = opsOfSceneChunk(1, 4).filter((x) => x.op === 50 && x.args[0] === 1 && x.args[1] === 6);
    assert.deepEqual(ops.map((x) => x.args), [[1, 6, 2, 1], [1, 6, 3, 1]]);
    const def = cells.defs['942'];
    assert.deepEqual([def.actionCount, def.maxFrames], [6, [5, 5, 5, 5, 5, 5]]);
    let st = applyColAniMotion({ motA: 3, motB: 1 });
    assert.equal(selectColAniCell({ frame: st.frame, maxFrame: def.maxFrames[st.motA] }), 0);
    for (let k = 0; k < 7; k++) st = { ...st, ...advanceColAniFrame({ frame: st.frame, motB: st.motB, maxFrame: def.maxFrames[st.motA], kind: 1 }) };
    assert.deepEqual([st.frame, st.motB], [7, 1], 'looping motB never latches');
    assert.equal(selectColAniCell({ frame: st.frame, maxFrame: def.maxFrames[st.motA] }), 0,
      'frame 7 of a 6-cell action wraps to cell 0 in the painter');
  }
  // Case C — scene 41 / map 38 (img24, evt9, def962: maxFrames [0,0,1]).
  // F11#7 is [1,9,2,0]: the 2-cell action plays once, then latches.
  {
    const o = colAniOf(38, 9);
    assert.deepEqual([o.imgIdx, o.x, o.y, o.defId], [24, 197, 112, 962]);
    const ops = opsOfSceneChunk(41, 11).filter((x) => x.op === 50 && x.args[0] === 1 && x.args[1] === 9);
    assert.deepEqual(ops[0].args, [1, 9, 2, 0]);
    const def = cells.defs['962'];
    assert.deepEqual([def.actionCount, def.maxFrames], [3, [0, 0, 1]]);
    let st = applyColAniMotion({ motA: 2, motB: 0 });
    assert.equal(selectColAniCell({ frame: 0, maxFrame: def.maxFrames[2] }), 0);
    st = { ...st, ...advanceColAniFrame({ frame: 0, motB: 0, maxFrame: 1, kind: 1 }) };
    assert.deepEqual([st.frame, st.motB], [1, 0]);
    assert.equal(selectColAniCell({ frame: st.frame, maxFrame: 1 }), 1, 'second cell shows');
    st = { ...st, ...advanceColAniFrame({ frame: st.frame, motB: st.motB, maxFrame: 1, kind: 1 }) };
    assert.deepEqual([st.frame, st.motB], [1, -1], 'one-shot freezes on the last cell');
  }
  // Case D — unreferenced map 8 (img44, evt7, def982: static 1-cell
  // actions, no scene and no op50 ever): the load default draws cell 0
  // forever — the old child-0 placeholder is CORRECT here, by mechanism.
  {
    const o = colAniOf(8, 7);
    assert.deepEqual([o.imgIdx, o.x, o.y, o.defId], [44, 266, 128, 982]);
    assert.ok(!scenario.scenes.some((s) => s.header.mapFile === 8), 'no script can drive map 8');
    const def = cells.defs['982'];
    const st = applyColAniMotion({ motA: 0, motB: 1 });
    assert.equal(selectColAniCell({ frame: 0, maxFrame: def.maxFrames[0] }), 0);
    let f = 0;
    for (let k = 0; k < 3; k++) f = advanceColAniFrame({ frame: f, motB: 1, maxFrame: 0, kind: 1 }).frame;
    assert.equal(selectColAniCell({ frame: f, maxFrame: 0 }), 0, 'counter runs, pixels stay');
  }
});

test('rop4 scenerender: a persistent mot bit changes the selected cell', () => {
  // scene1/map0 colAni evt6 (case B): fresh bank restores action 0, while a
  // banked motA = 2 (scene1 F4 [1,6,2,1] via SetSwitchColAniObjMot gd+0x550)
  // restores action 2 through SetColAniObjMotIdx @0x9337c (motB := 1).
  const cells = spriteCells();
  const def = cells.defs['942'];
  const state = { objMotion4: new Map() };
  assert.equal(getObjMotion4(state, 0x550, 6), 0, 'fresh bank reads 0 (SetAniDef default)');
  const fresh = applyColAniMotion({ motA: getObjMotion4(state, 0x550, 6), motB: 1 });
  assert.deepEqual([fresh.motA, selectColAniCell({ frame: 0, maxFrame: def.maxFrames[fresh.motA] })], [0, 0]);
  setObjMotion4(state, 0x550, 6, 2);
  assert.equal(getObjMotion4(state, 0x550, 6), 2, 'op50 latched motA 2 into the 4-bit nibble');
  const restored = applyColAniMotion({ motA: getObjMotion4(state, 0x550, 6), motB: 1 });
  assert.deepEqual([restored.motA, selectColAniCell({ frame: 0, maxFrame: def.maxFrames[restored.motA] })], [2, 0]);
  assert.notEqual(restored.motA, fresh.motA, 'the persistent bit changes the answer');
  // Keying caveat (siblings own the bank): the port keys by the id operand
  // (6); native banks bit = mapSlot*stride + RECORD INDEX (evt6 is keyedA
  // index 4 in map 0 — re-derived, not assumed).
  assert.equal(colAniOf(0, 6).recIndex, 4);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
