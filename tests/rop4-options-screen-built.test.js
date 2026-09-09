/** RoP4 options screen BUILT — the (2,27) `15_OPTION` paint + tap proofs.
 *
 *  Proves the screen the options job built over the byte adapter:
 *  - PAINT at two display sizes: every toggle-row position is DERIVED from the
 *    blob scene-15 cells (record df1882_0) at the LIVE halves, and the popup
 *    anchor is the live formula (W/2-101, H/2+52) => (99,172) at 400x240 and
 *    (299,292) at 800x480. A baked device value cannot satisfy BOTH sizes.
 *  - TAPS: each toggle runs the native wrap gates — {0..4} (level/slider,
 *    @0xbf0b4/@0xbf400-@0xbf408) and invert-over-{0,1} (@0xbf3d8/@0xbf45c) —
 *    per tests/fixtures/rop4-options-gauges-hud-faithful/words.json, and
 *    every row routes to its FS_Option_Setting @0x8cc94 selector arm.
 *  - The LEVEL row (selector 0) changes the byte and NOTHING else: the arm is
 *    the proven table DEFAULT (dead natively — no audio reader exists for
 *    FS+0x12); the port fires no preview, no volume, no vibrate for it.
 *  - A blank canvas scores 0 (paint with no rasters / all checks off).
 *  - Fail-closed by NAME: the LCD row (SelectPop confirm @0xbf4b4, arm words
 *    unpinned) and the slider page's zero-area touch rects.
 *  - The mount: title row 2 lands 'screen' (the named placeholder is gone),
 *    app.js routes rec.frame===27 to showOptionsScreen, persistence rides the
 *    boot.js byte adapter / profile lane, and the in-game menu's options entry
 *    stays the named titleflow/controls lines with no app mount.
 *
 *  No image is opened (hard rule); no device-derived value is baked.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildRoP4OptionsPlan, paintRoP4Options, rop4OptionsPopupAnchor, rop4OptionsComponentPos,
  ROP4_OPTIONS_FRAME, ROP4_OPTIONS_CELLS, ROP4_OPTIONS_ROWS, ROP4_OPTIONS_POPUP,
  ROP4_OPTIONS_FAIL_CLOSED, ROP4_OPTIONS_NATIVE,
} from '../src/render/rop4/options.js';
import {
  applyRoP4OptionAction, roP4OptionsCompTap, roP4OptionsBack, roP4OptionWrapUp,
  roP4OptionWrapDown, roP4OptionInvert, ROP4_OPTIONS_ARMS, ROP4_OPTIONS_TAPS, ROP4_OPTIONS_FRESH,
} from '../src/ui/rop4/options.js';
import { ROP4_TITLE_ROW_TARGETS, ROP4_SYSTEM_MENU, ROP4_OPTION_BYTES, setRoP4OptionByte } from '../src/game/rop4/titleflow.js';
import { ROP4_OPTION_DEFAULTS } from '../src/game/rop4/save4.js';
import { SELECT_SYSTEM_MENU_ROP4 } from '../src/render/rop4/controls.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULTS = [...ROP4_OPTION_DEFAULTS];

/* ---------------- 1. paint at two display sizes (live halves) ---------------- */

test('paint plan derives every row position from the blob cells at the LIVE halves (never a baked pair)', () => {
  const a = buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: DEFAULTS });
  const b = buildRoP4OptionsPlan({ displayW: 800, displayH: 480, bytes: DEFAULTS });
  assert.equal(a.format, 'roomofprey4-options-plan-v1');
  assert.equal(a.frame.uiScene, '15_OPTION', 'the screen names its uiScene in the render layer');
  assert.equal(a.frame.compTotal, 30, '30 components in the frame UI list');
  for (const comp of a.components) {
    const other = b.components.find((c) => c.key === comp.key);
    assert.equal(other.base.x - comp.base.x, 200, `${comp.label}: x shifts with trunc(50*W/100) — 400->200 vs 800->400 (baking breaks here)`);
    assert.equal(other.base.y - comp.base.y, 120, `${comp.label}: y shifts with trunc(50*H/100)`);
  }
  const byKey = Object.fromEntries(a.components.map((c) => [c.key, c]));
  // spot values re-derived from the blob cells (record df1882_0 scene 15):
  assert.deepEqual({ x: byKey.checkBgm.base.x, y: byKey.checkBgm.base.y }, { x: 267, y: 70 }, 'check01_sound_bg (67,-50)+pct at 400x240');
  assert.deepEqual({ x: byKey.checkBgm.cells[0].x, y: byKey.checkBgm.cells[0].y, w: byKey.checkBgm.cells[0].w }, { x: 265, y: 71, w: 18 }, 'state cell (-2,1,18,18) @0x355f');
  assert.deepEqual({ x: byKey.levelPoint.base.x, y: byKey.levelPoint.base.y }, { x: 149, y: 133 }, 'sound_point (-51,13)');
  assert.deepEqual({ x: byKey.sliderPoint.base.x, y: byKey.sliderPoint.base.y }, { x: 149, y: 86 }, 'speed_point (-51,-34)');
  assert.equal(byKey.soundRow.blob, 7, 'touch comp 8 is the UI-list row opt_01_sound (blob index 7)');
  assert.equal(byKey.soundRow.container, 'df1928_0', 'art 110 resolves through the UI-auto wire to the STAGED container (no staging needed)');
  assert.equal(byKey.levelPoint.container, 'df1928_0', 'art 111 (def 2056, table slot 42) lands on the same staged container');
  assert.equal(byKey.back.container, 'df1910_0', 'back art 50 -> df1910_0 (staged)');
  assert.equal(byKey.close.container, 'df1886_0', 'close art 2 -> df1886_0 (staged)');
  // the sound row's first four state cells are the tap zones (frames 0..3):
  assert.deepEqual(byKey.soundRow.cells.slice(0, 4).map((c) => [c.x, c.y, c.w, c.h, c.action]), [
    [103 + 159, 39 + 29, 24, 21, 'bgm'],
    [103 + 159, 39 + 52, 24, 21, 'sfx'],
    [103 + 6, 39 + 89, 57, 21, 'level-down'],
    [103 + 149, 39 + 88, 54, 22, 'level-up'],
  ], 'tap zones come from the blob state cells at the live base (103,39 = -97,-81 + pct)');
  assert.throws(() => buildRoP4OptionsPlan({ displayW: 0, displayH: 240, bytes: DEFAULTS }), /never bake a device value/);
  assert.throws(() => buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: [1, 2, 3] }), /11-byte option row/);
  const src = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'options.js'), 'utf8');
  assert.equal(/\b(400|240)\b/.test(src), false, 'no device size literal anywhere in the paint module');
});

test('popup/footer text anchor is the LIVE formula: (99,172) at 400x240, (299,292) at 800x480', () => {
  assert.deepEqual({ ...rop4OptionsPopupAnchor(400, 240), via: undefined }, { x: 99, y: 172, via: undefined });
  assert.deepEqual({ ...rop4OptionsPopupAnchor(800, 480), via: undefined }, { x: 299, y: 292, via: undefined });
  const a = buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: DEFAULTS });
  const b = buildRoP4OptionsPlan({ displayW: 800, displayH: 480, bytes: DEFAULTS });
  assert.deepEqual(a.popup.anchor, rop4OptionsPopupAnchor(400, 240), 'the plan carries the live anchor (graphics+0x20/+0x24 @0xbf8a0/@0xbf8bc)');
  assert.deepEqual(b.popup.anchor, rop4OptionsPopupAnchor(800, 480), 'the SAME module at a second size proves nothing is baked (move back = a literal (99,172) and the 800x480 assert dies)');
  assert.deepEqual(ROP4_OPTIONS_POPUP.textIds, [0x9f, 0xaa], 'sound-page footer ids (strh @0xbea00/@0xbea08 -> Option+0x8c/+0x8e)');
  assert.equal(rop4OptionsComponentPos(ROP4_OPTIONS_CELLS.soundRow, 400, 240).x, 103);
  assert.throws(() => rop4OptionsPopupAnchor(undefined, 240), /live display size/);
});

/* ---------------- 2. taps wrap the FS bytes per the words ---------------- */

test('toggles invert over {0,1} (rsbs/movlo @0xbf3d8, compare-swap @0xbf45c); selectors 1/2/3 name the preview-1682 / vibrate-500 arms', () => {
  assert.deepEqual(roP4OptionInvert(0), 1);
  assert.deepEqual(roP4OptionInvert(1), 0);
  assert.equal(roP4OptionInvert(7), 0, 'the native compare-swap sends ANY nonzero to 0');
  for (const [action, byte] of [['bgm', 1], ['sfx', 2], ['vibrate', 3], ['speed0', 4], ['speed1', 5], ['speed2', 6], ['toggle-flag', 10]]) {
    const off = [...DEFAULTS]; off[byte] = 0;
    const one = applyRoP4OptionAction(action, off);
    assert.equal(one.bytes[byte], 1, `${action}: 0 -> 1`);
    assert.equal(one.bytes.filter((v, i) => i !== byte).join(), off.filter((v, i) => i !== byte).join(), `${action}: only byte ${byte} moves`);
    const two = applyRoP4OptionAction(action, one.bytes);
    assert.equal(two.bytes[byte], 0, `${action}: 1 -> 0 (double flip identity)`);
  }
  // arms: BGM/SFX fire preview 1682 only on 0->1; vibrate 500 ms on 0->1.
  const offBgm = [...DEFAULTS]; offBgm[1] = 0;
  assert.deepEqual(applyRoP4OptionAction('bgm', offBgm).fired?.sfx, 1682, 'preview SFX 1682 (@0x8cd90: mov #0x690 @0x8cd94 + add #2 @0x8cd98) iff 0->1');
  assert.equal(applyRoP4OptionAction('bgm', DEFAULTS).fired, null, 'turning BGM OFF fires nothing');
  const offVib = [...DEFAULTS]; offVib[3] = 0;
  assert.deepEqual(applyRoP4OptionAction('vibrate', offVib).fired?.ms, 500, 'SoundMgr::Vibrate 500 ms (@0x8cd44 mov r1,#0x1f4, tail b @0x8cd58)');
  assert.equal(applyRoP4OptionAction('speed0', DEFAULTS).fired, null, 'selectors 4..6 hit the default-return arms = SILENT');
  // comp/frame form (onReleasedComponent @0xbee4c release pairs):
  assert.equal(roP4OptionsCompTap(8, 0, offBgm).action, 'bgm');
  assert.equal(roP4OptionsCompTap(8, 1, offBgm).action, 'sfx');
  assert.equal(roP4OptionsCompTap(11, 2, DEFAULTS).action, 'speed2');
  assert.equal(roP4OptionsCompTap(12, 0, offVib).action, 'vibrate');
  assert.equal(roP4OptionsCompTap(9, 9, DEFAULTS), null, 'an unknown (comp,frame) pair is null — never a guessed row');
});

test('{0..4} wraps ride level AND slider: up at 4 -> 0 (@0xbf0b4), down at 0 -> 4 (@0xbf400/@0xbf408); 5 is unreachable', () => {
  assert.deepEqual([roP4OptionWrapUp(0), roP4OptionWrapUp(3), roP4OptionWrapUp(4)], [1, 4, 0]);
  assert.deepEqual([roP4OptionWrapDown(0), roP4OptionWrapDown(1), roP4OptionWrapDown(4)], [4, 0, 3]);
  for (const [up, down, byte] of [['level-up', 'level-down', 0], ['slider-up', 'slider-down', 8]]) {
    let r = [...DEFAULTS]; // both live cells default to 2 (FS_OptSetFirstValue)
    const seq = [];
    for (let k = 0; k < 5; k += 1) { r = applyRoP4OptionAction(up, r).bytes; seq.push(r[byte]); }
    assert.deepEqual(seq, [3, 4, 0, 1, 2], `${up}: five taps cycle {0..4} with no sixth stop`);
    for (let k = 0; k < 5; k += 1) r = applyRoP4OptionAction(down, r).bytes;
    assert.equal(r[byte], DEFAULTS[byte], `${down}: five taps return to the start (wrap both ways)`);
  }
  // A FOREIGN stored 5 (possible only via a foreign profile envelope) follows
  // the native gate: cmp #0x3000000 @0xbf0b4 is gt at 5 -> 0 (the wrap never
  // walks through 5). What the port refuses is a WRITE of 5 (titleflow
  // setRoP4OptionByte range gate, pinned by rop4-options-gauges-hud-faithful).
  assert.equal(roP4OptionWrapUp(5), 0, 'up at a foreign 5 takes the native gt->0 arm (@0xbf0bc), never a sixth stop');
  assert.throws(() => setRoP4OptionByte([...DEFAULTS], 0, 5), /outside native range 0\.\.4/, 'no writer can store 5');
});

/* ---------------- 3. the level row (selector 0) is DEAD natively ---------------- */

test('selector 0: the level tap changes byte 0 and NOTHING else — arm = FS_Option_Setting table DEFAULT (silent)', () => {
  const res = applyRoP4OptionAction('level-up', DEFAULTS);
  assert.equal(res.value, 3);
  assert.equal(res.bytes[0], 3);
  assert.deepEqual(res.bytes.slice(1), DEFAULTS.slice(1), 'no other byte moves (no volume is written anywhere either — the adapter has none)');
  assert.equal(res.arm.kind, 'dead', 'the port keeps the proven dead arm: selector 0 misses the 8-case table (@0x8ccd8 -> @0x8cd0c return)');
  assert.equal(res.fired, null, 'nothing fires: SM_SetBgmVolume/SM_SetEffectVolume read FS+0x13/+0x14 only (sole-caller scan @0xc94f0/@0xc9478)');
  assert.match(res.arm.via, /@0x8cd0c/);
  assert.match(res.arm.note, /never heard/i, 'the arm note names the binary-wide reader proof (painted + persisted, never heard)');
  assert.equal(ROP4_OPTIONS_ARMS[0].live, null, 'selector 0 keeps the titleflow live:null spelling (pinned by rop4-options-gauges-hud-faithful)');
  assert.equal(ROP4_OPTIONS_ARMS[8].arm.kind, 'maxfps', 'selector 8 names SDKConfig::setMaxFPS @0x6215c (the only bool=1-boot-live selector) with the fps table unpinned -> value unapplied');
  assert.match(ROP4_OPTIONS_ARMS[8].arm.arm, /@0x6215c/);
});

/* ---------------- 4. blank canvas scores 0 ---------------- */

test('paint: a blank canvas scores 0 (no rasters supplied, checks off at byte 0), raster size is enforced', () => {
  const target = { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) };
  const plan = buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: DEFAULTS });
  const receipt = paintRoP4Options(plan, target, {});
  assert.equal(receipt.painted, 0, 'a blank canvas scores 0');
  assert.equal(receipt.drawn, 0);
  assert.ok(receipt.skipped.every((s) => typeof s.reason === 'string' && s.reason.length > 0), 'every skip names its reason (no silent absence)');
  assert.equal(target.data.some((v) => v !== 0), false, 'the canvas stays blank');
  const dark = buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  assert.equal(paintRoP4Options(dark, { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) }, {}).painted, 0);
  const cell = plan.components.find((c) => c.key === 'checkBgm');
  const bad = { w: 3, h: 3, rgba: new Uint8ClampedArray(36) };
  assert.throws(() => paintRoP4Options(plan, target, { checkBgm: bad }), /blob cell says 18x18/, 'a wrong-size raster is a caller bug (blob dims win)');
  const ok = { w: cell.cells[0].w, h: cell.cells[0].h, rgba: new Uint8ClampedArray(18 * 18 * 4).fill(255) };
  const hit = paintRoP4Options(plan, { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) }, { checkBgm: ok });
  assert.equal(hit.painted, 18 * 18, 'a supplied raster blits its cell exactly (alpha 255; black stays OPAQUE — only the 0xF81F key skips)');
});

/* ---------------- 5. fail closed by name ---------------- */

test('LCD row + slider-page rects fail CLOSED by name (a labelled fallback is not a decode)', () => {
  assert.throws(() => applyRoP4OptionAction('lcd', DEFAULTS), /SelectPop confirm @0xbf4b4/, 'the LCD tap refuses: its arm words are not in the fixture');
  assert.match(ROP4_OPTIONS_FAIL_CLOSED.lcdRow, /@0xbf4b4/);
  assert.match(ROP4_OPTIONS_FAIL_CLOSED.sliderRects, /UNKNOWN-option-slider-rects/);
  assert.match(ROP4_OPTIONS_FAIL_CLOSED.childSelect, /UNKNOWN-ui-child-select/, 'which staged child a cell shows stays state-driven — the painter takes caller rasters, never invents a child');
  assert.equal(ROP4_OPTIONS_TAPS['lcd:0'].byte, 7);
});

/* ---------------- 6. back -> caller frame + commit ---------------- */

test('back commits OptionDataSave @0xbe70c and pops to the CALLER frame (close arm @0xbf070 ChangeFrame(3,2))', () => {
  const t = roP4OptionsBack(DEFAULTS, { caller: 'title-menu' });
  assert.match(t.commit.via, /@0xbe70c/);
  assert.deepEqual({ v: t.returnTo.verb, f: t.returnTo.frame, s: t.returnTo.sub }, { v: 3, f: 1, s: 0 }, 'title caller -> MenuFrame (1,0) via ReturnFrame @0x4a138');
  assert.equal(t.sfx, 0x656);
  const g = roP4OptionsBack(DEFAULTS, { caller: 'ingame-menu' });
  assert.equal(g.returnTo.screen, 'GameFrame', 'in-game caller pops back to GameFrame (the (2,27) push came from SelectSystemMenu @0x97204)');
  assert.deepEqual(g.bytes, DEFAULTS, 'back never mutates the row');
});

/* ---------------- 7. the mount + pins moved forward ---------------- */

test('mount: title row 2 lands on the BUILT screen (placeholder replaced), rows 1/4 keep theirs', () => {
  assert.equal(ROP4_TITLE_ROW_TARGETS[2].landing, 'screen', 'row 2 -> the built options screen (was: named placeholder)');
  assert.match(ROP4_TITLE_ROW_TARGETS[2].builtIn, /src\/render\/rop4\/options\.js/);
  assert.match(ROP4_TITLE_ROW_TARGETS[2].builtIn, /src\/ui\/rop4\/options\.js/);
  assert.equal(ROP4_TITLE_ROW_TARGETS[2].absentInPort, undefined, 'the ABSENT sentence is gone (move back means: it returns and these two asserts fail)');
  for (const index of [1, 4]) assert.equal(ROP4_TITLE_ROW_TARGETS[index].landing, 'placeholder', `row ${index} still fails closed by name`);
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  // The title row 2 -> Option (2,27) and the screen itself are the ported native frames now (frames/menu.js SelectMenu @0xac150,
  // frames/option.js replayed by tests/rop4-parity-ui-option.test.js); the page persists the 11-byte record the frame saves
  // (FS_SaveOptionData request) through the boot.js byte adapter / profile lane.
  assert.match(app, /optionsWrite: \(bytes\) => rop4OptionsWrite\(bytes\)/, 'FS_SaveOptionData requests persist through rop4OptionsWrite');
  assert.match(app, /rop4Boot\.setOptions\(rop4OptionsBytes\)[\s\S]*?rop4Boot\.saveOptionsProfile\(rop4StorageOf\(\)\)/, 'persistence rides the boot.js byte adapter (getOptions/setOptions/saveOptionsProfile) when a scene boot is live');
  assert.match(app, /saveRoP4Profile\(storage, \{ endings, options: \[\.\.\.rop4OptionsBytes\] \}\)/, 'at the title the row persists through the profile lane (FS_SaveOptionData @0x8e398 counterpart)');
  // In-game options entry: the audit H3 blocker `state4-system-menu-
  // unmounted-menu-uncloseable` MOUNTED the state-4 system menu; its Options
  // row now calls the built screen in-game (ChangeFrame(2,27) @0x97204) —
  // the expectation moved with the fix (the caller spelling was ready).
  assert.deepEqual([ROP4_SYSTEM_MENU[1].frame, ROP4_SYSTEM_MENU[1].sub, ROP4_SYSTEM_MENU[1].addr], [2, 27, '0x97204'], 'titleflow.js:266 names the in-game entry');
  assert.equal(SELECT_SYSTEM_MENU_ROP4[1].changeFrame.join(), [2, 27].join(), 'controls.js:281 mirrors the @0x971fc arm');
  const hud = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop4', 'frames', 'gamehud.js'), 'utf8');
  assert.match(hud, /case 1: \/\/ Option\n\s*h\.changeFrame\(2, 0x1b\);/, 'the system-menu Options row pushes the native Option frame in-game (CallFrame(2,27) @0x97204, frames/gamehud.js)');
});

test('pins moved forward: the ABSENT defect block became a BUILT pin, and the census row is NAMED', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'options.js')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'ui', 'rop4', 'options.js')), true);
  const faithful = fs.readFileSync(path.join(ROOT, 'tests', 'rop4-options-gauges-hud-faithful.test.js'), 'utf8');
  assert.match(faithful, /options screen BUILT/, 'the defect test now pins the built screen (move back means: the ABSENT pin returns together with the orphaned screen)');
  assert.equal(/src', 'render', 'rop4', 'options\.js'\)\)\s*===\s*false|'options\.js'\)\), false\)/.test(faithful), false, 'no ABSENT existence pin survives');
  const census = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-surface-census', 'surfaces.json'), 'utf8'));
  const row = census.surfaces.find((r) => r.id === 'options-sound-screen');
  // UNCOMPARED -> NAMED when the screen was built; NAMED -> COMPARED once the Option frame itself (frame 27, scene 15) was replayed frame by
  // frame against the shipped frame under Unicorn (tests/rop4-parity-ui-option.test.js)
  assert.equal(row.status, 'COMPARED', 'the census row moved UNCOMPARED -> NAMED -> COMPARED');
  assert.ok(row.tests.includes('tests/rop4-parity-ui-option.test.js'), 'the row names the frame-by-frame replay');
  assert.ok(row.tests.length > 0 && row.tests.every((t) => fs.existsSync(path.join(ROOT, t))), 'the row names this unit');
});

test('the fresh row == the native defaults and the row->selector table is the 11-byte FS view', () => {
  assert.deepEqual(ROP4_OPTIONS_FRESH, [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], 'FS_OptSetFirstValue @0x8e44c');
  assert.equal(ROP4_OPTIONS_ARMS.length, 11);
  assert.deepEqual(ROP4_OPTIONS_ARMS.map((a) => a.selector), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(ROP4_OPTIONS_ARMS.map((a) => a.fs), ROP4_OPTION_BYTES.map((b) => b.fs), 'selector byte == FS+0x12+i view (titleflow ROP4_OPTION_BYTES)');
  assert.equal(ROP4_OPTIONS_ROWS.length, 8, 'the eight toggle components of the task-header set (8/11/12/14/19/20/0x16/0x1b)');
  assert.deepEqual(ROP4_OPTIONS_ROWS.map((r) => r.comp), [8, 11, 12, 14, 19, 20, 0x16, 0x1b]);
  assert.match(ROP4_OPTIONS_NATIVE.settler, /@0x8cc94/);
});
