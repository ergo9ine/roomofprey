/** H2 pack-4 rendering audit proofs (`.analysis/rop4/audit/H2-render.md`).
 *
 *  Pins every finding of the P4-B render batch (verifier-corrected scope) as
 *  a LIVE behaviour or a source-level seam:
 *  - room-wireframe-overlay: the shipped room paints zero door/zone strokes;
 *    the debug geometry survives only on the `debugOverlay` (host `?inspect=1`) arm.
 *  - dialogue-system-font-fallback / dialogue-box-bottom-anchored: the caption
 *    walks the native per-glyph grid, the y-arm is SELECTED from the VM's
 *    dialogue mode cell ([evm+0x322] — the @0x842cc ldrh the selector reads).
 *  - camera-effect-ops-collapse: H1's published `cameraFx4` paints cover /
 *    fade / tone / shake in the map layer with exact terminals.
 *  - op110-flag1-halt: the kind-3 collect popup (DrawCollectPopup @0x9544c,
 *    arm @0x95b14) composites df2124_0 child 4 from H1's `charSwitch` park.
 *  - op75-event-icon-staged-never-painted: the icon loop @0x8000c paints the
 *    staged df2196_0 thumbs while the text frame is up (@0x843f4 host).
 *  - showtitle-card-not-painted: the op81 banner (def 1536 / img 1500,
 *    DrawShowTitle @0x8290c) composites for its native animation window.
 *  - sprite-mirror-ignored: the room blit honours `call.mirror` via the live
 *    native arm DrawImageMirror @0x9e73c (model-only: no shipped data sets it).
 *  - cursor-reticle-never-painted: the live seam calls `paintRoP4Cursor`
 *    every frame; art resolves by name and fails CLOSED (the cursor sprite
 *    family has no committed decoder — ROP4_UNKNOWN_CURSOR_ART stands, the
 *    never-CALLED half is what this closes).
 *  - timer-hud-never-painted: per-frame host hooks for the stopwatch
 *    (@0x92214, show byte timerShow4 + op44 run flag) and the select
 *    countdown (@0x85a3c, SetSelect timerSec).
 *  - inventory-stroke-chrome / charmenu-stroke-chrome / gallery-cells-unpainted:
 *    the host strokes are replaced by the committed native-shaped paints.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { ROP4_NATIVE_FONT_STATUS } from '../src/render/rop4/nativefont.js';
import { planRoP4CameraPaint4 } from '../src/render/rop4/camera.js';
import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import { objectsSetShow4 } from '../src/game/rop4/objstate4.js';
import { ROP4_UNKNOWN_CURSOR_ART } from '../src/render/rop4/cursor.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const BOOT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8');
const CSS_SRC = fs.readFileSync(path.join(ROOT, 'public', 'styles.css'), 'utf8');

function fakeCtx() {
  return {
    strokes: 0, fills: [], texts: [], put: 0, putImage: [],
    set strokeStyle(_v) {},
    set fillStyle(_v) {},
    set globalAlpha(_v) {},
    save() {}, restore() {},
    strokeRect() { this.strokes += 1; },
    fillRect(x, y, w, h) { this.fills.push([x, y, w, h]); },
    fillText(ch, x, y) { this.texts.push([ch, x, y]); },
    measureText(ch) { return { width: ch.codePointAt(0) > 0xff ? 10 : 7 }; },
    putImageData(img) { this.put += 1; this.putImage.push(img); },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
  };
}

async function bootedPaint() {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  const ctx = fakeCtx();
  const canvas = { width: 0, height: 0, getContext: () => null };
  await createRoP4Boot({ fetchJson, canvas });
  canvas.getContext = () => ctx;
  const boot = await createRoP4Boot({ fetchJson, canvas });
  await boot.drainOpening();
  return { boot, ctx, restore: () => {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  } };
}

/* ---------------- room-wireframe-overlay ---------------- */

test('H2 room-wireframe-overlay: the live room paints ZERO door/zone strokes', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    const report = await boot.paintSceneFrame({});
    assert.equal(report.painted, true);
    assert.equal(ctx.strokes, 0, 'the shipped game shows no hotspot wireframe (Map::DrawMap has no outline callers)');
    assert.match(report.overlay, /^off /);
    assert.ok(report.overlay.includes('Map::DrawMap @0xa9dfc'));
  } finally { restore(); }
});

test('H2 room-wireframe-overlay: debugOverlay keeps the inspect geometry strokes', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    const report = await boot.paintSceneFrame({ debugOverlay: true });
    const want = report.geometry.doors.length + report.geometry.zones.length;
    assert.ok(want > 0, 'scene 163 carries doors/zones to outline');
    assert.equal(ctx.strokes, want, 'one stroke per hotspot ONLY on the debug arm');
    assert.match(report.overlay, /inspect=1 gated/);
  } finally { restore(); }
});

/* ---------------- dialogue-system-font-fallback + bottom-anchored ---------------- */

test('H2 dialogue: the caption walks the native grid and the y-arm is SELECTED by mode', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    const r0 = await boot.paintSceneFrame({ caption: 'ab cd 가' });
    assert.equal(r0.text, ROP4_NATIVE_FONT_STATUS, 'the report carries the walker status (face unresolved, honest)');
    // Default arm @0x843b4: y = d4 + d8 - 0x27 over the live halves (0, 240).
    assert.equal(r0.dialogue.mode, 0);
    assert.equal(r0.dialogue.firstY, 240 - 0x27);
    // Mode 9 @0x8422c: centred y = d4 + (d8 >> 1) = 120; mode 1 @0x843dc: d12+5 = 5.
    ctx.texts.length = 0;
    const r9 = await boot.paintSceneFrame({ caption: 'ab cd 가', textMode: 9 });
    assert.equal(r9.dialogue.mode, 9);
    assert.equal(r9.dialogue.firstY, 120);
    const r1 = await boot.paintSceneFrame({ caption: 'ab cd 가', textMode: 1 });
    assert.equal(r1.dialogue.firstY, 5);
    // Han glyphs advance 10 (@0x7bd2c) and space 3 (@0x7bf9c) — the walk, not
    // one fillText per line: at least one fillText per NON-SPACE glyph.
    // [rop4-parity-text T1] createRoP4Boot installs the baked MX font (public/assets4/font-mx.json, the real
    // EFont::LoadFont faces df1683_0/df1684_0): glyphs are native bitmap blits (1x1 fillRect), never fillText.
    // The host-rasteriser fillText walk this assertion used to pin was only the labelled fallback.
    assert.equal(ctx.texts.length, 0, 'no host fillText once the real MX font is installed');
    assert.ok(ctx.fills.length > 20, 'the glyphs painted as native bitmap pixels');
    assert.ok(r0.dialogue.glyphs > 0 && r0.dialogue.advancePx >= r0.dialogue.glyphs);
    // Mode 2: clamp-5 @0x84450/54 + pitch-11 @0x84460 on the labelled fallback anchor.
    const r2 = await boot.paintSceneFrame({ caption: '1\n2\n3\n4\n5\n6\n7', textMode: 2 });
    assert.equal(r2.dialogue.lines, 5, 'mode-2 clamps to 5 rows');
    assert.equal(r2.dialogue.pitch, 11, 'mode-2 pitch 11 @0x84460');
    assert.equal(r2.dialogue.mode, 'mode2-fallback-anchor');
  } finally { restore(); }
});

/* ---------------- camera-effect-ops-collapse ---------------- */

test('H2 camera: H1 cells -> ordered overlays, exact terminals, room hiding', () => {
  const base = createRoP4CameraFx();
  const walk = { coverStart: null };
  const idle = planRoP4CameraPaint4(base, { w: 400, h: 240 }, { walk });
  assert.equal(idle.hidesRoom, false);
  assert.deepEqual(idle.overlays, []);
  const covered = planRoP4CameraPaint4({ ...base, covered: 1 }, { w: 400, h: 240 }, { walk });
  assert.equal(covered.hidesRoom, true);
  assert.equal(covered.overlays[0].kind, 'covered');
  assert.equal(covered.overlays[0].exact, true);
  const ramp = { coverStart: null };
  planRoP4CameraPaint4({ ...base, state: 5, count: 10 }, { w: 400, h: 240 }, { walk: ramp });
  const mid = planRoP4CameraPaint4({ ...base, state: 5, count: 5 }, { w: 400, h: 240 }, { walk: ramp });
  assert.equal(mid.overlays[0].kind, 'cover');
  assert.equal(mid.overlays[0].alpha01, 0.5, 'the mid-ramp is the documented src-over of the wipe');
  const fade = planRoP4CameraPaint4(
    { ...base, state: 13, fadePct: 40, fadeColor: 0x00ffffff }, { w: 400, h: 240 }, { walk },
  );
  assert.deepEqual({ ...fade.overlays[0].color }, { r: 255, g: 255, b: 255 }, 'the white fade word @0xa7680');
  assert.equal(fade.overlays[0].alpha01, 0.4);
  const tone = planRoP4CameraPaint4(
    { ...base, toneActive: 1, toneCur: 30, toneColor: 0xff000000 }, { w: 400, h: 240 }, { walk },
  );
  assert.equal(tone.overlays[0].kind, 'tone');
  assert.equal(tone.overlays[0].alpha01, 0.3);
  const shake = planRoP4CameraPaint4({ ...base, shakeX: 250, shakeY: 3 }, { w: 400, h: 240 }, { walk });
  assert.deepEqual({ ...shake.shake }, { x: -6, y: 3 }, 's8 shake bytes @0xb8/@0xb9');
  assert.ok(idle.modelOnly.some((m) => m.startsWith('zoom')) && idle.modelOnly.some((m) => m.startsWith('flash')),
    'the unmodelled lanes fail closed BY NAME');
});

test('H2 camera: the paint composites the plan between the room and the dialogue box', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    const fx = boot.session.game.cameraFx4;
    fx.covered = 1;
    const report = await boot.paintSceneFrame({ caption: 'hi' });
    assert.equal(report.camera.hidesRoom, true);
    assert.equal(report.spritesPainted, 0, 'covered hides the room body (Map::DrawMap early-return shape)');
    assert.ok(report.camera.overlays.includes('covered'));
    assert.ok(ctx.fills.length >= 2, 'the exact black fill + the dialogue box fill');
    fx.covered = 0;
    fx.shakeX = 3;
    const shaken = await boot.paintSceneFrame({});
    assert.deepEqual(shaken.camera.shake, { x: 3, y: 0 });
    // the shake offsets the room, it does not hide it: show a colAni (op54 -> Objects::SetShow
    // @0xbb3f4) and the object layer paints parts at the shaken origin
    objectsSetShow4(boot.session.objects4, 1, 0, 1);
    const shown = await boot.paintSceneFrame({});
    assert.ok(shown.spritesPainted > 0, 'a shown object paints through the shaken frame');
  } finally { restore(); }
});

/* ---------------- op110 kind-3 collect popup ---------------- */

test('H2 op110 kind-3: the char-switch card is the HUD frame\'s channel-0 card (df2124_0 child 3 at (20, 55)); child 4 / the bottom-right corner is kind 4', async () => {
  // [rop4-parity-ui] The pre-audit pin put the op110 card at the @0x95b14 corner with child 4 and composited it into the room frame
  // under an 'itemPopup' park. @0x95b14 is the channel-1 (kind 4, mission) arm; SetCollectPopup(3, id) @0x95d6c goes to channel 0
  // whose text arm @0x955ac draws child 3 at (S7c + 0x14, S80 + 0x37) = (20, 55) anchor 0x12 (GrpMgr::DrawEffectClip @0x95694), as
  // replayed against the shipped routine in tests/rop4-parity-ui-hud2.test.js `collect_3_*` / `collect_4_*`.
  const { boot, restore } = await bootedPaint();
  try {
    const s = boot.session;
    s.effects.push({ type: 'charSwitch', mapId: boot.currentSceneId, opcode: 110, operands: [1, 1, 1],
      id: 1, value: 1, before: 0, wrote: true, mirrored: true, popupFired: true, collectKind: 3, via: 'SetSwitch6e' });
    s.queueCollect4(3, 1);
    const report = await boot.paintSceneFrame({});
    assert.equal(report.popup ?? null, null, 'the room frame composites no card any more (the HUD frame draws it)');
    const fix = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', `hud2-${n}.json`), 'utf8'));
    const steady = (doc) => doc.trace.flatMap((e) => e.d ?? []).filter((o) => o.op === 'region' && o.rec === 'df2124_0');
    const k3 = steady(fix('collect_3_2'));
    assert.ok(k3.length > 0 && k3.every((o) => o.child === 3 && o.x === 20 && o.y === 55 && o.anchor === 0x12), 'kind 3: child 3 at (20, 55), centre anchor');
    const k4 = steady(fix('collect_4_1'));
    assert.ok(k4.length > 0 && k4.every((o) => o.child === 4 && o.anchor === 0x12), 'kind 4: child 4 (the @0x95b14 arm)');
  } finally { restore(); }
});

/* ---------------- op75 event icons ---------------- */

test('H2 op75: the icon loop @0x8000c paints the staged thumbs while the text frame is up', async () => {
  const { boot, restore } = await bootedPaint();
  try {
    const s = boot.session;
    s.effects.length = 0; // the opening really emits op75 icons; start from a clean queue
    s.effects.push({ type: 'iconImage', mapId: boot.currentSceneId, opcode: 75, operands: [0, 20, 12] });
    s.effects.push({ type: 'iconImage', mapId: boot.currentSceneId, opcode: 75, operands: [1, 34, 12] });
    s.effects.push({ type: 'iconImage', mapId: boot.currentSceneId, opcode: 75, operands: [2, 48, 12] });
    s.effects.push({ type: 'iconImage', mapId: boot.currentSceneId, opcode: 75, operands: [3, 62, 12] });
    s.wait = 'dialogue';
    const report = await boot.paintSceneFrame({});
    assert.equal(report.icons75.length, 3, 'the native queue caps at three (@0x80288 bgt drop)');
    assert.ok(report.icons75.every((i) => i.wrote > 0), 'df2196_0 children composited');
    assert.deepEqual(report.icons75[0].at, { x: 20, y: 12 }, 'entry (child, x, y) offsets the live origins');
    assert.equal(report.icons75[0].draw, '@0x8000c');
    assert.equal(report.icons75[0].host, '@0x843f4');
    s.wait = null;
    const bare = await boot.paintSceneFrame({});
    assert.deepEqual(bare.icons75, [], 'no parked text frame -> no icons (the @0x843f4 host rule)');
  } finally { restore(); }
});

/* ---------------- showtitle banner ---------------- */

test('H2 showtitle: the op81 card paints the VM\'s DrawShowTitle frame as the original\'s leaf calls (@0x8290c) [P4-C27]', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    // the record vm-rop4 drawShowTitle4 leaves for a frame of the opening's card (room 69, motion 0x16: action 23 carries the name)
    boot.session.showTitleDraw4 = { action: 23, frame: 0, motion: 0x16, entry: 69, text: true };
    const puts = ctx.put;
    const report = await boot.paintSceneFrame({});
    assert.equal(report.showTitle?.draw, '@0x8290c');
    assert.deepEqual([report.showTitle.def, report.showTitle.asset], ['df1536_0', 'df1500_0']);
    // the original's draw list of that frame (unicorn, B-S10 Appendix B, scenario A f6; scene 163's view: viewX 18, viewY 0, viewH 240)
    const R = (op, child, w, h, t, x, y, alpha, mode) => ({ op, rec: 'df1500_0', child, sx: 0, sy: 0, w, h, t, x, y, anchor: 18, alpha, mode });
    assert.deepEqual(report.showTitle.ops.slice(0, 4), [
      R('region', 1, 202, 115, 0, 119, 183, 255, 3), R('region', 0, 227, 1, 0, 131, 214, 255, 4),
      R('rot', 0, 227, 1, 2, 24, 187, 255, 4), R('region', 10, 21, 21, 0, 44, 199, 255, 4),
    ]);
    const text = report.showTitle.ops[4];
    assert.deepEqual([text.op, text.x, text.y, text.w, text.hex, text.args[4]], ['text', 31, 220, 1000, 'bab4bdc7', 0xdcd3b5]);
    assert.equal(report.showTitle.painted, true);
    assert.equal(report.showTitle.parts, 4);
    assert.ok(report.showTitle.glyphs > 0, 'the room name (CP949 bab4bdc7) drew through the MX glyphs');
    assert.ok(ctx.put >= puts + 2, 'the PostRender 565 pass wrote the frame back');
    boot.session.showTitleDraw4 = null;
    const none = await boot.paintSceneFrame({});
    assert.equal(none.showTitle, null, 'no Draw this frame -> no card');
  } finally { restore(); }
});

/* ---------------- sprite mirror ---------------- */

test('H2 sprite-mirror: room object sprites run the SP_DrawSpriteEff player (DrawImageMirror @0x9e73c arm)', () => {
  const UISPRITE = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'uisprite.js'), 'utf8');
  assert.ok(UISPRITE.includes('DrawImageMirror'), 'the player carries the mirror arm (parity-tested in rop4-parity-ui)');
  assert.ok(BOOT_SRC.includes('drawObjects4'), 'the room paint draws objects through the DrawObjects port');
  assert.ok(!BOOT_SRC.includes('call.mirror === true'), 'the old per-call mirror flag is gone: the flip bits live in the def parts');
});

/* ---------------- host seams (app.js) ---------------- */

const fn = (name) => {
  const i = APP_SRC.indexOf(`async function ${name}`) >= 0 ? APP_SRC.indexOf(`async function ${name}`) : APP_SRC.indexOf(`function ${name}`);
  assert.ok(i >= 0, `${name} exists in app.js`);
  const j = APP_SRC.indexOf('\n    }', i);
  return APP_SRC.slice(i, j < 0 ? i + 4000 : j + 6);
};

test('H2 cursor-reticle: the live painter composites the reticle every frame (art fail-closes)', () => {
  const body = fn('rop4PaintCursorTail');
  assert.ok(body.includes('buildRoP4CursorPaint4') && body.includes('paintRoP4Cursor(ctx'),
    'the never-called seam is called live');
  assert.ok(body.includes("cursorArtRecordName4"), 'art resolves BY NAME (never a baked id)');
  assert.ok(body.includes('rop4CursorPaint'), 'the paint publishes its dataset word');
  assert.ok(BOOT_SRC.includes('roomDims()'), 'the clamp window still rides the staged bg dims');
  assert.ok(APP_SRC.includes("import { buildRoP4CursorPaint4, paintRoP4Cursor, cursorArtRecordName4 }"),
    'the cursor paint module is imported by the host');
  assert.ok(typeof ROP4_UNKNOWN_CURSOR_ART === 'string' && ROP4_UNKNOWN_CURSOR_ART.includes('DrawCursor @0x5e7d8'),
    'the unstaged-art fail-closed name survives (the cursor sprite family has no decoder — LoadRes @0x60508 binds defs 1876-1878 / imgs 1879-1881 which the committed parsers refuse)');
  assert.ok(CSS_SRC.includes('canvas[data-game="4"]') && /canvas\[data-game="4"\]\s*\{\s*\n\s*cursor: none;/.test(CSS_SRC),
    'the OS pointer leaves the pack-4 playfield (the device had none)');
});

test('H2 timer-hud: the per-frame hook composites the stopwatch; the select countdown is the choice box\'s own', () => {
  const hud = fn('rop4PaintTimerHudTail');
  assert.ok(hud.includes('buildRoP4TimerHud') && hud.includes('paintRoP4TimerHud'), 'the stopwatch seam runs');
  assert.ok(hud.includes('timerShow4') && hud.includes('insTimer4'), 'the show byte gd+0x18b9 + run flag gd+0x18b8 gate it');
  assert.ok(hud.includes("'df2119_0'") && hud.includes("'df2120_0'"), 'frame img 0x847 + strip img 0x848, live-staged');
  // [P4-C31] DrawSTimer @0x85a3c has one caller, DrawSelect (bl @0x85fc0): the countdown is drawn by the choice box, never by the page
  assert.ok(!APP_SRC.includes('rop4PaintSelectTimerTail') && !APP_SRC.includes('rop4SelectTimer ='), 'no page-side select countdown');
  assert.ok(!APP_SRC.includes("from './render/rop4/select-timer.js'"), 'the page does not import the select clock model');
  const box = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'select4.js'), 'utf8');
  assert.ok(box.includes('stimerCells4(') && box.includes('drawImageClip('), 'the choice box draws the MM:SS.CC cells itself');
  assert.ok(APP_SRC.includes('@0x92214') && APP_SRC.includes('@0x85a3c'), 'both native draws are cited in the host');
});

test('H2 frame chrome: inventory/charmenu/gallery replaced the invented strokes', () => {
  // the inventory is the shipped Inventory frame (frames/inventory.js, replayed by tests/rop4-parity-inventory.test.js): GameFrame::SelectMenu(1)
  // opens it with CallFrame(2, 3), so the page keeps no raster of its own (the staged-icon painter paintRoP4InventoryChrome and its wireframe
  // cell loop are gone with the old overlay)
  assert.ok(!APP_SRC.includes('paintRoP4InventoryChrome') && !APP_SRC.includes('paintInventoryFrame4'), 'the page-owned inventory raster is gone');
  assert.ok(!/ctx\.strokeRect\(call\.rect\.x \+ 0\.5/.test(APP_SRC), 'the wireframe cell loop is gone');
  const invFrame = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop4', 'frames', 'inventory.js'), 'utf8');
  assert.ok(invFrame.includes('Inventory::') && invFrame.includes('CallFrame(2, 3)'), 'the inventory is the ported native frame (frame id 3, UI scene 3)');
  assert.ok(APP_SRC.includes("d.rop4Phase === 'inventory'") || APP_SRC.includes("rop4Phase === 'inventory'"), 'the host pauses/resumes by the native Inventory frame phase');
  // the page no longer paints a character-menu overlay: the side bar is the GameFrame HUD (frames/gamehud.js) and CharMenu is a ported frame
  assert.ok(!APP_SRC.includes('dark-gate@0x50bb4') && !APP_SRC.includes("call.kind === 'char-menu-cell'"), 'the invented CharMenu overlay and its strokes are gone');
  // the gallery is the shipped ColEnd frame (frames/colend.js, replayed by tests/rop4-parity-notebook-colend.test.js): its PostRender paints the
  // gauge and the unlocked / total count through the EFont leaf (CE_DrawAchievement @0xd3600), the page no longer draws a gallery of its own
  const colend = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop4', 'frames', 'colend.js'), 'utf8');
  assert.ok(colend.includes('CE_DrawAchievement @0xd3600'), 'the ColEnd frame paints the achievement gauge and counters');
  assert.ok(!APP_SRC.includes('const rop4GalleryView'), 'the invented page gallery is gone');
});

test('H2 host paint plumbing: every room repaint routes the frame painter', () => {
  assert.ok(APP_SRC.includes('async function rop4PaintFrame('), 'the wrapper exists');
  assert.ok(APP_SRC.includes('await rop4PaintFrameOverlays()'), 'overlays ride every paint');
  assert.ok((APP_SRC.match(/rop4Boot\.paintSceneFrame\(/g) ?? []).length === 1,
    'only the wrapper calls boot.paintSceneFrame (no site bypasses the hooks)');
  assert.ok((APP_SRC.match(/await rop4PaintFrame\(/g) ?? []).length >= 15,
    'the live rooms/pages/tails all route through the wrapper');
  assert.ok(APP_SRC.includes('extra.debugOverlay = INSPECT === true'), 'the wireframe gates on the host ?inspect=1 flag');
  assert.ok(!APP_SRC.includes('rop4ShowTitleWin'), 'no host-timed op81 window: the card is the VM\'s own Draw [P4-C27]');
  assert.ok(BOOT_SRC.includes('session.showTitleDraw4'), 'boot.js paints the VM\'s Draw record');
});
