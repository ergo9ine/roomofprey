/** S10-08 — closing the notebook over a pending choice resets the check
 *  sprite to motion 9, cell 0.
 *
 * Native GameMenu_Close @0x5671c:
 *   0x56720 bl GameMenu_ReleaseRes @0x566dc
 *   0x56724 bl EventMgr_isSelectPopup @0x41a30   ([em+0x18] == 4 and the
 *          select timer byte [em+0x1a] == -1 or > 0; setSelect writes it at
 *          @0x43198 and every shipped op87..90 leaves it -1 or a second count)
 *   0x5672c bne 0x56744 -> 0x56748 b EventMgr_OnMsgEvent @0x41f54
 *   (only the non-select path reaches GameFrame_SetElementFunc @0x503a8,
 *    0x56730-0x56740)
 * EventMgr_OnMsgEvent @0x41fc0 reads the battle latch [em+0x75], else calls
 * isSelectPopup again (@0x41fcc); on either hit @0x41fd8-@0x41fe0 runs
 * `mov r0,#0; mov r1,#9; bl MenuFrame_changeCMCursorEff @0x77258` — slot 0
 * motion 9, cell 0 (changeCMCursorEff @0x77268 clears the cell).
 *
 * The port reset the check sprite only when the select id changed
 * (boot.drawSelectCMEff), so a GameMenu round-trip over the SAME select kept
 * the UP/DOWN motion 8 and its frozen cell. The app's GameMenu close now runs
 * the EventMgr_OnMsgEvent reset before the next select paint. The assertion
 * reads the drawn motion/cell the select painter publishes on
 * `rop3SelectPaintAudit` (paintRoP3SelectBar's SP_drawSprite return).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { canvas, ds, flushFrames, driveUntil, key, press, root } from './helpers/rop3-app-dom.js';
import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';

const BIN_PATH = path.join(root, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const HAVE_PACK = fs.existsSync(path.join(root, 'public', 'assets3', 'shell-records.json'));

/** The last select paint's drawn check-sprite state ({action, cell}). */
function cmState() {
  try {
    const audit = JSON.parse(ds().rop3SelectPaintAudit ?? 'null');
    return audit?.cmEffState ?? null;
  } catch { return null; }
}

test('guest words: GameMenu_Close sends a parked select to EventMgr_OnMsgEvent (changeCMCursorEff 0,9)', (t) => {
  if (!BIN) return t.skip('guest ELF not present (.analysis/rop3/native/guest3.arm32)');
  const pins = [
    [0x56720, 0xebffffed, 'bl GameMenu_ReleaseRes @0x566dc'],
    [0x56724, 0xebffacc1, 'bl EventMgr_isSelectPopup @0x41a30'],
    [0x5672c, 0x1a000004, 'bne 0x56744 (select popup branch)'],
    [0x56730, 0xebffe475, 'bl GameFrame_loadFromGameMenu @0x4f90c (non-select only)'],
    [0x56740, 0xeaffe718, 'b GameFrame_SetElementFunc @0x503a8 (non-select only)'],
    [0x56748, 0xeaffae01, 'b EventMgr_OnMsgEvent @0x41f54 (select branch)'],
    [0x41fc0, 0xe5d33075, 'ldrb r3,[r3,#0x75] (battle-select latch)'],
    [0x41fc8, 0x1a000002, 'bne 0x41fd8'],
    [0x41fcc, 0xebfffe97, 'bl EventMgr_isSelectPopup @0x41a30'],
    [0x41fd4, 0x0a000002, 'beq 0x41fe4 (neither: no CM reset)'],
    [0x41fd8, 0xe3a00000, 'mov r0,#0 (slot 0)'],
    [0x41fdc, 0xe3a01009, 'mov r1,#9 (motion 9)'],
    [0x41fe0, 0xeb00d49c, 'bl MenuFrame_changeCMCursorEff @0x77258'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

test('a notebook round-trip over a pending choice repaints the check sprite at motion 9 cell 0', { skip: !HAVE_PACK }, async () => {
  await import('../src/app.js');
  const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');
  const { ACT_BASE, loadTouchLayouts } = await import('../src/resources/rop3/touch-layout.js');

  await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const start = ROP3_MAINMENU_ROWS[0].rect;
  const startZone = layouts['td/T_D_MM'].pages[4].zones.find((z) => z.act === ACT_BASE + 1);
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  await tap(Math.round(start.x + start.w / 2), Math.round(start.y + start.h / 2));
  await tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));

  // The opening's tutorial choice is the only select before map 1; walk the
  // real host (title -> new game -> taps) until it parks.
  await walkRoP3WaitsByInput({
    ds, key, press, flushFrames,
    tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
    choose: 0, maxFrames: 8000,
    until: (d) => d.rop3State === 'wait:select',
  });
  await flushFrames(2);
  assert.equal(ds().rop3State, 'wait:select');
  assert.equal(ds().rop3SelectOp, '90', 'the opening choice is op90 @0x4328c');

  // UP/DOWN: EventMgr_KeyPressed @0x496dc-@0x496e4 changeCMCursorEff(0,8).
  // The first selected-row paint also consumes the new-id reset, so take the
  // motion-8 frame from the second key.
  key('ArrowDown');
  await flushFrames(2);
  key('ArrowDown');
  await flushFrames(1);
  const before = cmState();
  assert.equal(ds().rop3SelectSel, '1', 'cursor on row 1');
  await flushFrames(2);

  // CLR over the parked select opens the notebook (-16 arm @0x49804 ->
  // GameMenu_OnMsgOpen @0x59108); CLR again runs the close fade.
  key('Escape');
  await flushFrames(2);
  assert.equal(ds().rop3Menu, 'open', 'the notebook is parked over the live select');
  key('Escape');
  for (let i = 0; i < 40 && ds().rop3Menu !== 'closed'; i += 1) await flushFrames(1);
  assert.equal(ds().rop3Menu, 'closed');

  await flushFrames(1);
  const after = cmState();
  assert.deepEqual(after, { action: 9, cell: 0 },
    `GameMenu_Close @0x56748 -> EventMgr_OnMsgEvent @0x41fd8 repaints the check sprite at motion 9 cell 0 (got ${JSON.stringify(after)})`);
  assert.equal(before?.action, 8, `the choice was in the UP/DOWN check motion before the notebook (${JSON.stringify(before)})`);
  assert.equal(ds().rop3State, 'wait:select', 'the choice itself stays parked after the round-trip');
  assert.equal(ds().rop3SelectSel, '1', 'the cursor row is unchanged');
  assert.equal(ds().rop3HostError, undefined);
});
