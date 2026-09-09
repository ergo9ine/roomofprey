/** Pack-1 in-game menu paint, options/sound UI and quit row vs the NATIVE.
 *
 * READ-ONLY job: every native word below was READ from
 * `.analysis/rop4/native/libroomofprey1.arm32` (VA == file offset) with
 * struct reads, never ported from a sibling (the 0x8d49c-class render is
 * pack 2's). Pack-1's own routine is GMenuFrame_Render @0x3b484 with the
 * row table in GMenuFrame_select @0x3b0a8.
 *
 * PC+8 APPLIED LOUDLY: every `addls pc,pc,rN,lsl#2` table base below is
 * the addls address + 8; the addls+4 fall-through slot is the DEFAULT
 * (out-of-range) arm, never case 0.
 *
 * DEFECT pins are GREEN by design (documents wrong behaviour so it cannot
 * be re-discovered). Any fix is a DIFF in
 * `.analysis/rop1/menu-options-faithful.md`, never an edit (src/ closed).
 *
 * Value classes: IMMEDIATE (assembled constant), CONSTANT-RAM (save/state
 * byte read), DEVICE-DERIVED (lcd/input-size dependent).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

import {
  OPTION_LABEL_RTCM,
  OPTION_ROW_COUNT,
  QUIT_ROW_COUNT,
  QUIT_ROW_ORIGIN,
  QUIT_ROW_PITCH,
  QUIT_ROW_ZONE,
  QUIT_TEXT_IDS,
  createQuitMenu,
  optionApplyIntents,
  optionRowY,
  optionRowZone,
  quitRowOrigin,
  quitRowZone,
  quitTouch,
} from '../src/ui/native-secondary-menu.js';
// NOTE: src/app.js is a browser module (top-level location/document), so
// its values are pinned via appSrc text below, never imported.

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P1BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
const smokeSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'native-menu-smoke.mjs'), 'utf8');

/* ============ 1. NATIVE row table: GMenuFrame_select @0x3b0a8 ============ */
// PC+8: addls @0x3b0b4 -> base 0x3b0bc; +4 slot @0x3b0b8 is the DEFAULT.

test('p1 native menu rows: select dispatch words + PC+8 table (5 rows, order item/char/keyword/option/quit)', () => {
  assert.equal(u32(P1BIN, 0x3b0a8), 0xe59f3060, 'ldr r3 @0x3b0a8 (select entry)');
  assert.equal(u32(P1BIN, 0x3b0b0), 0xe3500004, 'cmp r0,#4 @0x3b0b0 (IMMEDIATE: 5 rows 0..4)');
  assert.equal(u32(P1BIN, 0x3b0b4), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x3b0b4 (base 0x3b0bc = PC+8)');
  assert.equal(u32(P1BIN, 0x3b0b8), 0xea000004, 'DEFAULT +4 slot @0x3b0b8 -> @0x3b0d0 (bx lr, never case 0)');
  assert.equal(u32(P1BIN, 0x3b0d0), 0xe12fff1e, 'bx lr @0x3b0d0 (default: silent no-op)');
  // Arms (base-relative, PC+8 applied): case0 item / case1 char / case2
  // keyword / case3 option / case4 quit.
  assert.equal(u32(P1BIN, 0x3b0bc), 0xea000006, 'case0 @0x3b0bc -> ItemMenu arm @0x3b0dc');
  assert.equal(u32(P1BIN, 0x3b0c0), 0xea000007, 'case1 @0x3b0c0 -> char-guard arm @0x3b0e4');
  assert.equal(u32(P1BIN, 0x3b0c4), 0xea00000d, 'case2 @0x3b0c4 -> keyword arm @0x3b100');
  assert.equal(u32(P1BIN, 0x3b0c8), 0xea00000e, 'case3 @0x3b0c8 -> option arm @0x3b108');
  assert.equal(u32(P1BIN, 0x3b0cc), 0xea000000, 'case4 @0x3b0cc -> quit arm @0x3b0d4');
  assert.equal(u32(P1BIN, 0x3b0dc), 0xe3a00001, 'mov r0,#1 @0x3b0dc (item open arg, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b0d4), 0xe3a00001, 'mov r0,#1 @0x3b0d4 (quit open arg, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b100), 0xe3a00001, 'mov r0,#1 @0x3b100 (keyword open arg, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b108), 0xe3a00001, 'mov r0,#1 @0x3b108 (option open arg, IMMEDIATE)');
});

test('p1 native menu rows: char arm has an empty-list guard (state-dependent row)', () => {
  // case1 reads the char count (ldrsb, CONSTANT-RAM) and silently returns
  // (bxle lr) when empty: the ONLY state-dependent row of the five.
  assert.equal(u32(P1BIN, 0x3b0ec), 0xe1d330d0, 'ldrsb r3,[r3] @0x3b0ec (char count, CONSTANT-RAM)');
  assert.equal(u32(P1BIN, 0x3b0f0), 0xe3530000, 'cmp r3,#0 @0x3b0f0 (IMMEDIATE bound)');
  assert.equal(u32(P1BIN, 0x3b0f4), 0xd12fff1e, 'bxle lr @0x3b0f4 (empty -> silent no-open)');
  assert.equal(u32(P1BIN, 0x3b0f8), 0xe3a00001, 'mov r0,#1 @0x3b0f8 (char open arg past the guard)');
});

/* ============ 2. NATIVE paint: GMenuFrame_Render @0x3b484 ============ */
// PC+8: cmp/cmp+addls @0x3b4b8/@0x3b4bc -> base 0x3b4c4; +4 slot @0x3b4c0
// is the DEFAULT -> drawCancel. Same 5-way order as select, WITHOUT the
// char guard; drawBack/drawMap/drawNoteBg run first for every leaf.

test('p1 native menu paint: render dispatch words (same 5 leaves, default draws cancel)', () => {
  assert.equal(u32(P1BIN, 0x3b484), 0xe92d4010, 'push @0x3b484 (GMenuFrame_Render entry)');
  assert.equal(u32(P1BIN, 0x3b4b8), 0xe3530004, 'cmp r3,#4 @0x3b4b8 (IMMEDIATE: 5 leaves)');
  assert.equal(u32(P1BIN, 0x3b4bc), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x3b4bc (base 0x3b4c4 = PC+8)');
  assert.equal(u32(P1BIN, 0x3b4c0), 0xea000006, 'DEFAULT +4 slot @0x3b4c0 -> @0x3b4e0 (drawCancel)');
  assert.equal(u32(P1BIN, 0x3b4c4), 0xea00000c, 'case0 @0x3b4c4 -> ItemMenu_drawBg @0x3b4fc');
  assert.equal(u32(P1BIN, 0x3b4c8), 0xea00000e, 'case1 @0x3b4c8 -> CharMenu_drawBg @0x3b508');
  assert.equal(u32(P1BIN, 0x3b4cc), 0xea000010, 'case2 @0x3b4cc -> KeywordMenu_drawBg @0x3b514');
  assert.equal(u32(P1BIN, 0x3b4d0), 0xea000013, 'case3 @0x3b4d0 -> OptionMenu_drawBg @0x3b524');
  assert.equal(u32(P1BIN, 0x3b4d4), 0xeaffffff, 'case4 @0x3b4d4 -> QuitMenu_drawBg @0x3b4d8 (b #-1)');
});

test('p1 native menu paint: preview (r0=0) vs cursor (r0=1) drawBg modes', () => {
  // The render dispatch calls every leaf drawBg with r0=0 (overview
  // preview, no selection marker); the dedicated leaf renders call with
  // r0=1 (QuitMenu_Render @0x5bbe0: mov r0,#1 then QuitMenu_drawBg).
  assert.equal(u32(P1BIN, 0x5bbe0), 0xe92d4010, 'push @0x5bbe0 (QuitMenu_Render entry)');
  assert.equal(u32(P1BIN, 0x5bbec), 0xe3a00001, 'mov r0,#1 @0x5bbec (cursor mode, IMMEDIATE)');
});

test('p1 native menu rows: count + touch immediates (setSelMenu 5, strip 13/15x5, zone 30x22)', () => {
  assert.equal(u32(P1BIN, 0x3b23c), 0xe3a01005, 'mov r1,#5 @0x3b23c (setSelMenu count, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b2e8), 0xe3a0c005, 'mov ip,#5 @0x3b2e8 (icon-strip rows, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b2ec), 0xe3a0000d, 'mov r0,#0xd @0x3b2ec (strip x=13, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b2dc), 0xe3a0200f, 'mov r2,#0xf @0x3b2dc (strip w=15, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3af48), 0xe3a0101e, 'mov r1,#0x1e @0x3af48 (touch zone 30, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3af4c), 0xe3a02016, 'mov r2,#0x16 @0x3af4c (touch zone 22, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b4f0), 0xe3a00013, 'mov r0,#0x13 @0x3b4f0 (render touch route, IMMEDIATE)');
  // Strip y/pitch come from GMenuFrame_getMenuIconY @0x3a884 /
  // getMenuIconGapY @0x3a8b4 (called, results unread here): DEVICE-DERIVED.
});

/* ============ 3. NATIVE options: OptionMenu_drawBg @0x5abec ============ */

test('p1 native options: 5 rows, RTCM ids 0,1,2,3 + row4 id5, pitch 24', () => {
  assert.equal(u32(P1BIN, 0x5ac88), 0xe3540004, 'cmp r4,#4 @0x5ac88 (row4 special label, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5ad68), 0xe3540005, 'cmp r4,#5 @0x5ad68 (loop bound: 5 rows, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5ad88), 0xe2855018, 'add r5,r5,#0x18 @0x5ad88 (row pitch 24, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5ac9c), 0xe1a01004, 'mov r1,r4 @0x5ac9c (label id = row, rows 1..3)');
  assert.equal(u32(P1BIN, 0x5aca0), 0xe3a00001, 'mov r0,#1 @0x5aca0 (label bank 1 = RTCM, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5ad94), 0xe3a01005, 'mov r1,#5 @0x5ad94 (row4 label RTCM id 5, IMMEDIATE)');
});

test('p1 native options: selected-row marker is GBM child 3, anchor 0x11, y+10', () => {
  assert.equal(u32(P1BIN, 0x5aeb8), 0xe3a01003, 'mov r1,#3 @0x5aeb8 (marker child 3, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5aeb4), 0xe3a0c011, 'mov ip,#0x11 @0x5aeb4 (marker anchor, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5aec0), 0xe285300a, 'add r3,r5,#0xa @0x5aec0 (marker y = rowY+10, IMMEDIATE)');
});

test('p1 native options: row3 is the step row (drawStep), rows 0/1/2/4 are LRSelect toggles', () => {
  assert.equal(u32(P1BIN, 0x5aea8), 0xebffff1e, 'bl OptionMenu_drawStep @0x5aea8 (row3 widget)');
});

/* ============ 4. NATIVE quit: QuitMenu_Select @0x5b958 ============ */
// PC+8: addls @0x5b968 -> base 0x5b970; +4 slot @0x5b96c is the DEFAULT.

test('p1 native quit: 4-row dispatch words + PC+8 table (resume/save/help/title)', () => {
  assert.equal(u32(P1BIN, 0x5b964), 0xe3500003, 'cmp r0,#3 @0x5b964 (IMMEDIATE: 4 rows 0..3)');
  assert.equal(u32(P1BIN, 0x5b968), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x5b968 (base 0x5b970 = PC+8)');
  assert.equal(u32(P1BIN, 0x5b96c), 0xea00000a, 'DEFAULT +4 slot @0x5b96c -> @0x5b99c (pop return)');
  assert.equal(u32(P1BIN, 0x5b970), 0xea000014, 'case0 @0x5b970 -> resume @0x5b9c8 (GMenuFrame_Finalize)');
  assert.equal(u32(P1BIN, 0x5b974), 0xea000001, 'case1 @0x5b974 -> save path @0x5b980');
  assert.equal(u32(P1BIN, 0x5b978), 0xea000010, 'case2 @0x5b978 -> help @0x5b9c0 (HelpMenu_OnMsgOpen)');
  assert.equal(u32(P1BIN, 0x5b97c), 0xea000007, 'case3 @0x5b97c -> title-leave @0x5b9a0');
  assert.equal(u32(P1BIN, 0x5b9c8), 0xe8bd4010, 'pop @0x5b9c8 (resume arm preamble)');
});

test('p1 native quit: row3 leaves via setLoadWhat(5); row1 saves with RTGM29/30 width 80', () => {
  assert.equal(u32(P1BIN, 0x5b9b4), 0xe3a00005, 'mov r0,#5 @0x5b9b4 (quit arg, IMMEDIATE)');
  // The bl at @0x5b9bc targets LoadFrame_setLoadWhat @0x4d548 (lw5 -> NF2
  // main menu per the surface census; PC+8 N/A, direct bl, applied as read).
  assert.equal(u32(P1BIN, 0x5b9d4), 0xe3a0101d, 'mov r1,#0x1d @0x5b9d4 (RTGM id 29 saving, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b9d8), 0xe3a02050, 'mov r2,#0x50 @0x5b9d8 (notice width 80, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b914), 0xe3a0101e, 'mov r1,#0x1e @0x5b914 (RTGM id 30 done, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b918), 0xe3a02050, 'mov r2,#0x50 @0x5b918 (notice width 80, IMMEDIATE)');
});

test('p1 native quit: save states 3->2->1 gate every key and touch', () => {
  assert.equal(u32(P1BIN, 0x5b8ec), 0xe3530003, 'cmp r3,#3 @0x5b8ec (saving state, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b900), 0xe3a03002, 'mov r3,#2 @0x5b900 (3->2 first frame, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b8f4), 0xe3530002, 'cmp r3,#2 @0x5b8f4 (write state, IMMEDIATE)');
});

test('p1 native quit: touch order is save-gate first, then cancel, list, icon strip', () => {
  // QuitMenu_checkTouchPoint @0x5ba68 / QuitMenu_KeyPressed @0x5bc00 both
  // open via QuitMenu_KeyPressForSave; cancel routes to
  // GMenuFrame_isBackGameMenuTab @0x3afbc (overview, timer stays paused).
  assert.equal(u32(P1BIN, 0x5ba68), 0xe92d4070, 'push @0x5ba68 (QuitMenu_checkTouchPoint entry)');
  assert.equal(u32(P1BIN, 0x5bc00), 0xe92d4070, 'push @0x5bc00 (QuitMenu_KeyPressed entry)');
  assert.equal(u32(P1BIN, 0x3afbc), 0xe92d4010, 'push @0x3afbc (isBackGameMenuTab entry)');
});

/* ============ 5. PORT agreement pins (pack-1 path, un-suffixed) ============ */

test('port pack-1 menu: 5 tabs in native order, quit/options reachable from tabs 4/3', () => {
  assert.equal(QUIT_ROW_COUNT, 4, 'port quit rows 4 == native QuitMenu_Select cases 0..3');
  assert.deepEqual(QUIT_TEXT_IDS, [0, 1, 2, 3], 'port quit RTGM ids match native row order');
  assert.equal(OPTION_ROW_COUNT, 5, 'port option rows 5 == native drawBg loop bound');
  assert.deepEqual([...OPTION_LABEL_RTCM], [0, 1, 2, 3, 5], 'port option RTCM ids match native label ids');
  assert.ok(appSrc.includes("case 'option-info':"), 'port tab3 confirm reaches the options leaf');
  assert.ok(appSrc.includes("openSecondary('options', { phase: 'ingame'"), 'port tab3 opens ingame options');
  assert.ok(appSrc.includes("const kind = plan.panel === 'chars' ? 'char' : plan.panel === 'keywords' ? 'keyword' : 'quit'"),
    'port tab4 fallback opens the quit leaf (native select case4 -> QuitMenu)');
});

test('port pack-1 options: pitch 24, LR/step widgets, profile-cell persistence with live readers', () => {
  assert.equal(optionRowY('ingame', 1) - optionRowY('ingame', 0), 24, 'port option pitch 24 == native add #0x18');
  const z = optionRowZone('ingame', 0, 240, 400, 1);
  // Approved ROP1-B220 (S05-T13): the selected underline paints through
  // rowY+15, so the Pack-1 row is 18 rows tall (110x18); packs 2-6 keep 15.
  assert.deepEqual([z.w, z.h], [110, 18], 'port Pack-1 option touch zone 110x18');
  assert.deepEqual([optionRowZone('ingame', 0, 240, 400, 2).w, optionRowZone('ingame', 0, 240, 400, 2).h],
    [110, 15], 'packs 2-6 keep the native 110x15');
  const intents = optionApplyIntents(1, 0, [0, 0, 0]);
  assert.ok(intents.some((i) => i.type === 'audio-bgm-enabled' && i.on === true), 'row1 drives the BGM cell');
  assert.ok(appSrc.includes('SFX_GATED_BY_SFX_OPTION = true'), 'ROP1-B51 makes the persisted Pack1 SFX row effective');
  assert.ok(appSrc.includes('commitOptionsTransaction'), 'options persist through the single profile owner');
  assert.ok(appSrc.includes('setBgmEnabled(intent.on === true)'), 'BGM cell has a live reader (effect, not just state)');
  assert.ok(appSrc.includes('setGameFps(intent.fps)'), 'row3 speed cell has a live reader');
});

test('port pack-1 quit: 4 rows at 67,120+20i, zones 50x18, two-tap touch, effect mapping', () => {
  assert.deepEqual(quitRowOrigin(0), { x: 67, y: 120 }, 'port quit origin');
  assert.deepEqual(quitRowOrigin(3), { x: 67, y: 180 }, 'port quit pitch 20 (native QuitMenu_drawBg body unread: GAP, not disagreement)');
  assert.deepEqual({ ...quitRowZone(2) }, { x: 67, y: 160, w: 50, h: 18 }, 'port quit zone 50x18');
  const q = createQuitMenu({});
  const moved = quitTouch(q, 80, 165);
  assert.equal(moved.state.selectedIndex, 2, 'different-row touch selects only (native Menu_ProcessTouchMenuList)');
  assert.equal(moved.effect, null, 'different-row touch runs no action');
  const fired = quitTouch(moved.state, 80, 165);
  assert.deepEqual(fired.effect, { type: 'quit-action', index: 2 }, 'same-row touch runs the row action');
  assert.ok(appSrc.includes('if (index === 3) {') || appSrc.includes('backToTitle({ mainMenu: true })'),
    'port quit row3 leaves for the title (native mov r0,#5 -> setLoadWhat(5))');
  const helpCalls = [];
  const host = {
    GAME_PACK: { id: 1 }, secondary: { kind: 'quit', leaf: fired.state },
    nativeTitleReturnOwnsInput: () => false,
    openSecondary: (kind, opts) => helpCalls.push({ kind, opts }),
  };
  vm.createContext(host);
  vm.runInContext(extractHostFunctions(appSrc, ['secondaryQuitAction']).source, host);
  host.secondaryQuitAction(fired.effect.index);
  assert.equal(helpCalls.length, 1);
  assert.equal(helpCalls[0].kind, 'help');
  assert.equal(helpCalls[0].opts.phase, 'ingame');
  assert.equal(helpCalls[0].opts.returnTo.type, 'quit');
  assert.equal(helpCalls[0].opts.returnTo.sel, 2, 'native Help returns to the selected QuitMenu row 2');
  assert.ok(appSrc.includes('const slot = QUICK_SLOT'), 'port quit save overwrites the quick slot (native sole GameData_SaveGame caller)');
});

/* ============ 6. DEFECTS pinned GREEN (fix means ...) ============ */

test('DEFECT D1 (structural): port paints menu in two owners (base overview + secondary leaf); native has one GMenuFrame_Render', () => {
  // Native GMenuFrame_Render @0x3b484 draws overview AND the selected leaf
  // (QuitMenu_drawBg/OptionMenu_drawBg arms above) plus drawCancel in ONE
  // dispatch. The port splits base (src/ui/native-menu.js) and secondary
  // (src/ui/native-secondary-menu.js) owners. No player-visible paint delta
  // is established (r0=0 preview vs r0=1 cursor modes are mirrored), so
  // this is structural, not visual.
  // FIX MEANS: a DIFF unifying tab3/4 confirm through one paint owner while
  // keeping the preview/cursor word split; never touch src/ here.
  assert.ok(appSrc.includes("openSecondary('options', { phase: 'ingame'"), 'options leaf lives in the secondary owner');
  assert.ok(true, 'GREEN: structural split documented');
});

test('FIXED D2 (was: visible micro): empty char list is a silent no-open like the native', () => {
  // Native: bxle lr @0x3b0f4 (pinned above) = silent stay. Port
  // openSecondary('char') now refuses silently too (no notify).
  // Move back means: a notify/toast reappears on the zero-row char path.
  assert.ok(!appSrc.includes('열람할 캐릭터가 없습니다.'), 'no port toast (native: silent, bxle lr @0x3b0f4)');
  assert.ok(appSrc.includes('if (rows.length === 0)'), 'the zero-row refuse gate still exists (gate MATCHES, output now silent too)');
});

test('DEFECT D3 (adapter): native quit row3 runs ad calls (FSAD) before setLoadWhat(5); port skips them', () => {
  // @0x5b9a0 path: MX_FSADSetCB + MX_FSADRequest, then mov r0,#5 ->
  // setLoadWhat. No browser ad SDK exists; the skip is environmental.
  // FIX MEANS: document as adapter (never add fake ad calls to match bytes).
  assert.ok(!appSrc.includes('MX_FSAD'), 'port has no FSAD step (environmental, pinned)');
  assert.ok(true, 'GREEN: ad-step absence documented as adapter');
});

test('DEFECT D4 (coverage): phone cases never open options/quit, never assert row order or geometry', () => {
  // The mobile-softkey-menu-skip walk (phone viewport) taps tabs 0/1, the
  // bag confirm and slot 1, then cancels: tabs 3/4 are never confirmed and
  // no quit/options leaf ever opens on a phone point.
  const start = casesSrc.indexOf("id: 'mobile-softkey-menu-skip'");
  assert.ok(start >= 0, 'phone menu case exists');
  const end = casesSrc.indexOf('rop2-mobile-softkey-menu-skip', start);
  const phone = casesSrc.slice(start, end >= 0 ? end : undefined);
  assert.ok(phone.includes('overview-confirm'), 'phone walk enters the bag (tab 0) only');
  assert.ok(!phone.includes('data-tab="3"'), 'GREEN: phone walk never confirms tab 3 (options)');
  assert.ok(!phone.includes('data-tab="4"'), 'GREEN: phone walk never confirms tab 4 (quit)');
  assert.ok(!phone.includes('backToTitle'), 'GREEN: phone walk never exercises quit-to-title');
  // Desktop smoke covers options rows 0/1 + quit row2 (help) only: quit
  // row1 save (RTGM29/30) and row3 title-leave have no browser case.
  assert.ok(smokeSrc.includes('native-options-menu'), 'smoke opens the options leaf');
  assert.ok(smokeSrc.includes('native-quit-menu"] >> button[data-row="2"]'), 'smoke taps quit row2 (help)');
  assert.ok(!smokeSrc.includes('native-quit-menu"] >> button[data-row="1"]'), 'GREEN: no case taps quit row1 (save)');
  assert.ok(!smokeSrc.includes('native-quit-menu"] >> button[data-row="3"]'), 'GREEN: no case taps quit row3 (title-leave)');
  // FIX MEANS: phone touch taps on tab3/tab4 + row taps (needs a browser
  // chain; forbidden in this session, drift-watch covers the paths).
});
