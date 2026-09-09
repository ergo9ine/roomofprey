/** Pack-4 Mission frame (9_COLLEC_MISS / Mission) faithfulness:
 *  frame id, ctor @0x53288, +0x92 writer, achievement bar division by 24,
 *  UI components, tabs, cell readers, and touch routing.
 *  Every claim is pinned against the native binary
 *  .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 *  READ-ONLY job; no git commit.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  calculateAchievementBudget,
  ACHIEVEMENT_BAR_ANCHOR_ROP4,
  ACHIEVEMENT_BAR_ANCHOR_COMP,
  achievementBarAnchor,
  resolveAchievementFrameState,
  planAchievementBarForFrame,
  renderAchievementBarForFrame,
} from '../src/render/rop4/achievement.js';
import { SCREEN_ROP4 } from '../src/render/rop4/controls.js';
import { ROP4_FRAME_CLASSES } from '../src/game/rop4/titleflow.js';
import { ROP4_CHARHUB_LANDINGS_ROP4 } from '../src/ui/rop4/charhub.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-mission-frame-faithful', 'mission.json'), 'utf8'));
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ---------------- 0. Fixture & Native Word Pins ---------------- */

test('mission-faithful fixture: every native word matches the binary byte-for-byte', () => {
  for (const [va, word] of Object.entries(FIX.wordTable)) {
    assert.equal(u32(parseInt(va, 16)).toString(16).padStart(8, '0'), word, `word @${va}`);
  }
});

test('PC+8: all three mission dispatches use addls+8 as table base and addls+4 as DEFAULT', () => {
  for (const spec of FIX.jumpTables) {
    assert.equal(u32(spec.addls) >>> 8, 0x908ff1, `addls pc,pc,rX,lsl#2 @${spec.addlsHex}`);
    assert.equal(spec.base, spec.addls + 8, `base = addls+8 @${spec.addlsHex} (PC+8 applied)`);
    assert.equal(branchTarget(spec.addls + 4), spec.def, `DEFAULT slot (+4) @${spec.addlsHex} -> @${spec.defHex}`);
  }
});

/* ---------------- 1. Locate the Mission Frame ---------------- */

test('mission frame identity: sub 9, class Mission, ctor @0x53288, scene 9_COLLEC_MISS', () => {
  assert.equal(ROP4_FRAME_CLASSES[9].cls, 'Mission');
  assert.equal(ROP4_FRAME_CLASSES[9].ctor, '0x53288');
  assert.equal(ROP4_FRAME_CLASSES[9].uiScene, '9_COLLEC_MISS');
  assert.equal(u32(0x53288), 0xe92d4070, 'push {r4, r5, r6, lr} @0x53288 (Mission::Mission ctor)');
  assert.equal(branchTarget(0x53294), 0x4a620, 'bl BaseFrame ctor @0x4a620');
});

test('mission routing: CharMenu hub (2,4) comp 7 and ColEnd (2,8) comp 7 open (5,9) Mission', () => {
  // CharMenu comp 7 arm -> (5,9)
  assert.equal(u32(0x508dc), 0xe3a00005, 'mov r0,#5 @0x508dc (verb 5 sibling)');
  assert.equal(u32(0x508e0), 0xe3a01009, 'mov r1,#9 @0x508e0 (sub 9 Mission)');
  assert.equal(branchTarget(0x508e4), 0x508a8, 'b ChangeFrame branch point @0x508a8');

  // ColEnd comp 7 arm -> (5,9)
  assert.equal(u32(0xd45a0), 0xe3a00005, 'mov r0,#5 @0xd45a0 (verb 5 sibling)');
  assert.equal(u32(0xd45a4), 0xe3a01009, 'mov r1,#9 @0xd45a4 (sub 9 Mission)');
  assert.equal(branchTarget(0xd45a8), 0x97bc8, 'bl ChangeFrame @0x97bc8');
});

test('mission nav: onReleasedComponent @0x51e84 routes comps 4/5/6 to siblings (5,4)/(5,7)/(5,8) and 28 to TopState', () => {
  // comp 4 -> (5,4) ProfileBase
  assert.equal(branchTarget(0x51ea8), 0x51fdc, 'comp 4 arm @0x51fdc');
  assert.equal(u32(0x51fdc), 0xe3a00005, 'mov r0,#5 @0x51fdc');
  assert.equal(u32(0x51fe0), 0xe3a01004, 'mov r1,#4 @0x51fe0');
  assert.equal(branchTarget(0x51fe4), 0x97bc8, 'bl ChangeFrame @0x97bc8');
  assert.equal(u32(0x51ff0), 0xe2811006, 'add r1,r1,#6 @0x51ff0 (SFX 0x656)');

  // comp 5 -> (5,7) Keyword
  assert.equal(branchTarget(0x51eac), 0x5201c, 'comp 5 arm @0x5201c');
  assert.equal(u32(0x5201c), 0xe3a00005, 'mov r0,#5 @0x5201c');
  assert.equal(u32(0x52020), 0xe3a01007, 'mov r1,#7 @0x52020');

  // comp 6 -> (5,8) ColEnd gallery
  assert.equal(branchTarget(0x51eb0), 0x5202c, 'comp 6 arm @0x5202c');
  assert.equal(u32(0x5202c), 0xe3a00005, 'mov r0,#5 @0x5202c');
  assert.equal(u32(0x52030), 0xe3a01008, 'mov r1,#8 @0x52030');

  // comp 28 (0x1c) -> ChangeFrame(4,0) TopState (Back)
  assert.equal(branchTarget(0x51f08), 0x51f18, 'comp 28 arm @0x51f18');
  assert.equal(u32(0x51f5c), 0xe3a00004, 'mov r0,#4 @0x51f5c (verb 4 TopState)');
  assert.equal(branchTarget(0x51f60), 0x97bc8, 'bl ChangeFrame @0x97bc8');
  assert.equal(u32(0x51f74), 0xe2811002, 'add r1,r1,#2 @0x51f74 (SFX 0x652)');
});

/* ---------------- 2. The +0x92 Writer & Achievement Formula ---------------- */

test('mission +0x92: ctor zeroes +0x92 @0x532d0; writer CM_GetAttainmentCnt @0x51bc0 counts completed missions', () => {
  // Ctor zeroes +0x92
  assert.equal(u32(0x532d0), 0xe5c43092, 'strb r3, [r4, #0x92] @0x532d0 (zeroed on construct)');

  // CM_GetAttainmentCnt resets +0x92 to 0
  assert.equal(u32(0x51c5c), 0xe5c54092, 'strb r4, [r5, #0x92] @0x51c5c (zeroed before loop, r4=0)');

  // Loop reads GetMissionSwitch @0x90f50 and increments +0x92 if != 0
  assert.equal(u32(0x51c80), 0xe1d310f6, 'ldrsh r1, [r3, #6] @0x51c80 (mission_id from gd+0x167e)');
  assert.equal(branchTarget(0x51c84), 0x90f50, 'bl GameData::GetMissionSwitch @0x51c84');
  assert.equal(u32(0x51c88), 0xe3500000, 'cmp r0, #0 @0x51c88 (switch check)');
  assert.equal(u32(0x51c98), 0x12822001, 'addne r2, r2, #1 @0x51c98 (increment unlocked count)');
  assert.equal(u32(0x51c9c), 0x15c52092, 'strbne r2, [r5, #0x92] @0x51c9c (store back to cell +0x92)');
});

test('mission achievement bar: CM_DrawAchievement @0x5265c divides by 24 (NOT 20), scales by 216', () => {
  assert.equal(u32(0x52660), 0xe1d039d2, 'ldrsb r3, [r0, #0x92] @0x52660 (reads scalar)');
  assert.equal(u32(0x52664), 0xe3a02064, 'mov r2, #0x64 @0x52664 (scalar * 100)');
  assert.equal(u32(0x5266c), 0xe0020293, 'mul r2, r3, r2 @0x5266c');

  // Division by 24 via magic multiplier 0x2aaaaaab
  assert.equal(u32(0x52b04), 0x2aaaaaab, 'constant 0x2aaaaaab @0x52b04 (2^34 / 24 = 715827882.666...)');
  assert.equal(u32(0x52684), 0xe0622143, 'rsb r2, r2, r3, asr #2 @0x52684 (division by 24 completed)');

  // Scale 216
  assert.equal(u32(0x52688), 0xe3a030d8, 'mov r3, #0xd8 @0x52688 (216 pixel strip scale)');
  assert.equal(u32(0x5268c), 0xe0030392, 'mul r3, r2, r3 @0x5268c');

  // Division by 100 via magic multiplier 0x51eb851f
  assert.equal(u32(0x52b08), 0x51eb851f, 'constant 0x51eb851f @0x52b08 (2^37 / 100 = 1374389534.72)');
  assert.equal(u32(0x526a8), 0xe062b2cb, 'rsb fp, r2, fp, asr #5 @0x526a8 (division by 100 completed: fp = budget in px)');

  // Verify the formula against calculateAchievementBudget(scalar, 24)
  for (let scalar = 0; scalar <= 24; scalar += 1) {
    const pct = Math.floor((scalar * 100) / 24);
    const expectedBudget = Math.floor((pct * 216) / 100);
    assert.equal(calculateAchievementBudget(scalar, 24), expectedBudget, `budget for scalar ${scalar}/24`);
  }
  assert.equal(calculateAchievementBudget(24, 24), 216, 'full 24/24 -> 216 px');
  assert.equal(calculateAchievementBudget(0, 24), 0, 'zero count -> 0 px');
});

test('mission PostRender wrapper @0x52b20 calls CM_DrawAchievement at BL @0x52b5c on action(2)==3', () => {
  assert.equal(u32(0x52b2c), 0xe3a01002, 'mov r1, #2 @0x52b2c (comp 2)');
  assert.equal(branchTarget(0x52b34), 0x492b0, 'bl BaseFrame::UI_GetComponentAction @0x52b34');
  assert.equal(u32(0x52b40), 0xe3500403, 'cmp r0, #0x3000000 @0x52b40 (action == 3 gate)');
  assert.equal(branchTarget(0x52b5c), 0x5265c, 'bl Mission::CM_DrawAchievement @0x52b5c');
});

/* ---------------- 3. Render: Cells, Tabs, and Text ---------------- */

test('mission cells: 12 cells/page comps 16..27, states 1 (done) / 4 (not done), 2 rows of 6', () => {
  assert.equal(u32(0x517dc), 0xe3a0b00c, 'mov fp, #0xc @0x517dc (12 cells per page)');
  assert.equal(u32(0x517f8), 0xe3a05010, 'mov r5, #0x10 @0x517f8 (comp 16 start)');
  assert.equal(u32(0x51824), 0xe3a02001, 'mov r2, #1 @0x51824 (action 1 if done)');
  assert.equal(u32(0x51890), 0xe3a02004, 'mov r2, #4 @0x51890 (action 4 if not done)');

  // Paging arrows
  assert.equal(u32(0x517a0), 0xe3a0100c, 'mov r1, #0xc @0x517a0 (comp 12 next button)');
  assert.equal(u32(0x517c4), 0xe3a0100d, 'mov r1, #0xd @0x517c4 (comp 13 prev button)');
});

test('mission tabs: comps 9/10/11/31 -> tabs 0/1/2/3, text IDs 0xcb..0xce', () => {
  // Tab dispatch in CM_TabInit @0x51d0c
  assert.equal(u32(0x51e6c), 0xe5c430b2, 'strb r3, [r4, #0xb2] @0x51e6c (comp 9 -> tab 0 tep_all, r3=0)');
  assert.equal(u32(0x51e50), 0xe5c420b2, 'strb r2, [r4, #0xb2] @0x51e50 (comp 10 -> tab 1 tep_m01, r2=1)');
  assert.equal(u32(0x51e30), 0xe5c430b2, 'strb r3, [r4, #0xb2] @0x51e30 (comp 11 -> tab 2 tep_m02, r3=2)');
  assert.equal(u32(0x51e04), 0xe5c430b2, 'strb r3, [r4, #0xb2] @0x51e04 (comp 31 -> tab 3 tep_m03, r3=3)');

  // Tab text ID: [this+0xb2] + 0xcb @0x52b80
  assert.equal(u32(0x52b78), 0xe1d50bd2, 'ldrsb r0, [r5, #0xb2] @0x52b78 (current tab 0..3)');
  assert.equal(u32(0x52b80), 0xe28000cb, 'add r0, r0, #0xcb @0x52b80 (text IDs 0xcb..0xce)');
});

test('mission live halves: PostRender and CM_DrawMissionInfo read W/2 and H/2 live (DEVICE-DERIVED)', () => {
  // PostRender live halves @0x52b90-0x52bc0
  assert.equal(u32(0x52bb0), 0xe1a080c8, 'asr r8, r8, #1 @0x52bb0 (W/2 live)');
  assert.equal(u32(0x52bb4), 0xe2488056, 'sub r8, r8, #0x56 @0x52bb4 (W/2 - 86)');
  assert.equal(u32(0x52ba0), 0xe1a060c2, 'asr r6, r2, #1 @0x52ba0 (H/2 live)');
  assert.equal(u32(0x52bc0), 0xe286605a, 'add r6, r6, #0x5a @0x52bc0 (H/2 + 90)');

  // CM_DrawMissionInfo live halves @0x513e4-0x51444
  assert.equal(u32(0x513e4), 0xe1a010c1, 'asr r1, r1, #1 @0x513e4 (W/2 live)');
  assert.equal(u32(0x513e8), 0xe1a020c2, 'asr r2, r2, #1 @0x513e8 (H/2 live)');
  assert.equal(u32(0x513f0), 0xe2411056, 'sub r1, r1, #0x56 @0x513f0 (W/2 - 86)');
  assert.equal(u32(0x513f4), 0xe282205b, 'add r2, r2, #0x5b @0x513f4 (H/2 + 91)');
});

/* ---------------- 4. Anchor & Component Provenance ---------------- */

test('mission anchor: component 8 in df1882_0 is 04_c_box at byte offset 7705', () => {
  assert.equal(ACHIEVEMENT_BAR_ANCHOR_ROP4.label, '04_c_box');

  const anchor = achievementBarAnchor('mission');
  assert.equal(anchor.scene, 9);
  assert.equal(anchor.comp, ACHIEVEMENT_BAR_ANCHOR_COMP);
  assert.equal(anchor.blobAt, 7705);
  assert.equal(anchor.baseX, -94);
  assert.equal(anchor.baseY, -78);
  assert.equal(anchor.wPct, 50);
  assert.equal(anchor.hPct, 50);

  // Position derived from live SCREEN_ROP4 (400x240)
  assert.equal(anchor.x, -94 + Math.trunc(50 * SCREEN_ROP4.w / 100)); // 106
  assert.equal(anchor.y, -78 + Math.trunc(50 * SCREEN_ROP4.h / 100)); // 42
  assert.equal(anchor.x, 106);
  assert.equal(anchor.y, 42);

  // Bar tile start: compX + 10, compY + 31
  assert.equal(anchor.x + 10, 116);
  assert.equal(anchor.y + 31, 73);
});

/* ---------------- 5. Port Status: ABSENT & Fail Closed ---------------- */

// Pin MOVED FORWARD by the mission build job (gallery-mount.md §6 / cea1620
// hub-faithful precedent — the same falsified-by-design shape): the paint +
// touch modules are now BUILT and pinned WIRED by
// tests/rop4-mission-frame-wired.test.js; the app.js mount stays a reported
// DIFF. Move BACK means: deleting src/render/rop4/mission.js and
// src/ui/rop4/mission.js re-creates the renderer/UI-ABSENT state this test
// pinned at decode time. The charhub placeholder and the achievement
// fail-closed pins below are UNMOVED (their files were not touched).
test('mission port status: renderer + UI built (pin moved forward), gauges resolver +0x92 still fails closed by name', () => {
  // Renderer built under src/render/rop4/ (was [] at decode time)
  const renderers = fs.readdirSync(path.join(ROOT, 'src', 'render', 'rop4'));
  assert.deepEqual(renderers.filter((f) => /mission/i.test(f)), ['mission.js'], 'mission renderer built at src/render/rop4/mission.js');

  // UI built under src/ui/rop4/ (was [] at decode time)
  const uis = fs.readdirSync(path.join(ROOT, 'src', 'ui', 'rop4'));
  assert.deepEqual(uis.filter((f) => /mission/i.test(f)), ['mission.js'], 'mission UI built at src/ui/rop4/mission.js');

  // The hub landing of the Mission frame is a NATIVE frame now: CharMenu::onReleasedComponent comp 7 -> ChangeFrame(5, 9) @0x508a0.. leads to
  // the ported Mission frame (src/ui/rop4/frames/mission.js, replayed against the shipped class under Unicorn by
  // tests/rop4-parity-notebook-mission.test.js, mounted by src/ui/rop4/frontmount.js). The old 'placeholder' / 'Mission frame (5,9) — ABSENT'
  // pin described a port state the binary does not have.
  assert.equal(ROP4_CHARHUB_LANDINGS_ROP4['5,9'].landing, 'native-frame');
  assert.equal(ROP4_CHARHUB_LANDINGS_ROP4['5,9'].nativeFrame, 'Mission');
  assert.equal(ROP4_CHARHUB_LANDINGS_ROP4['5,9'].absentInPort, undefined);

  // Achievement resolution fails closed by name
  const reason = /Mission frame state source \(cell \+0x92 @0x52660\) is unmodelled in the port \(fail closed\)/;
  assert.throws(() => resolveAchievementFrameState('mission', { opened: 12 }), reason);
  assert.throws(() => planAchievementBarForFrame('mission', { count: 12 }), reason);
  assert.throws(() => renderAchievementBarForFrame('mission', {}, {}), reason);
});

test('catalog mission counts: content.json confirms 24 total missions across 3 groups (6, 10, 8)', () => {
  assert.equal(CONTENT.counts.missions, 24, 'catalog counts.missions == 24');
  assert.equal(CONTENT.missions.length, 24, 'catalog missions array length == 24');

  const g0 = CONTENT.missions.filter((m) => m.group === 0);
  const g1 = CONTENT.missions.filter((m) => m.group === 1);
  const g2 = CONTENT.missions.filter((m) => m.group === 2);

  assert.equal(g0.length, 6, 'group 0 (Level 0 / tab tep_m01) has 6 missions');
  assert.equal(g1.length, 10, 'group 1 (Level 1 / tab tep_m02) has 10 missions');
  assert.equal(g2.length, 8, 'group 2 (Level 2 / tab tep_m03) has 8 missions');
});
