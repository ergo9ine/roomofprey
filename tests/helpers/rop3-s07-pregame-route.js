/**
 * Reach a pre-game leaf the way the shipped game does: new game, first room,
 * System → Quit → Yes, then Options digits that never select KeywordMenu.
 *
 * GameMenu_select(1) @0x55cc4 tails to KeywordMenu_OnMsgOpen @0x6c94c.
 * CollMain_loadRes @0x8dcfc is the call that loads item slot 6
 * (ItemData_loadWhichItemData @0x6aa0c). A cold Options digit 3 skips it,
 * and CSV_getByte @0x6a6e0 faults on the null slot. That shortcut is not a route.
 *
 * After Quit the persistent menu cursor is tab 4 and the tab count is 5.
 * Digit 1 steps to tab 3 (Options). A second 1 steps to tab 2 (TimeLine).
 * Digit 3 from tab 3 steps to tab 4 (SysMenu). Tab 1 is never selected.
 */
import { ROP3_MAINMENU_ROWS } from '../../src/packs/rop3/presentation/render/main-menu.js';

export async function reachPregameLeaf(host, leaf, options = {}) {
  const { canvas, doc, flushFrames, driveUntil } = host;
  const titleSkip = options.titleSkip ?? 'centre';
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const keyup = (k) => doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const tap = async (x, y, frames = 6) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(frames);
  };
  const ds = () => canvas.dataset;

  await driveUntil(() => ds().rop3TitlePhase === 'title', 800, 'title mounted');
  // The r2 harness leaves the splash on a centre tap. bootRoP3 stays there
  // and leaves on a corner tap, which is what the old cold-save driver used.
  if (titleSkip === 'corner') {
    for (let i = 0; i < 100 && ds().rop3TitlePhase !== 'menu'; i += 1) await tap(10, 10, 14);
  } else {
    for (let i = 0; i < 40 && ds().rop3TitlePhase !== 'menu'; i += 1) {
      await tap(120, 200, 6);
      await flushFrames(14);
    }
  }
  if (ds().rop3TitlePhase !== 'menu') {
    throw new Error(`pregame route: main menu not reached (phase=${ds().rop3TitlePhase})`);
  }

  key('Enter');
  await flushFrames(16);
  key('Enter');
  await flushFrames(20);
  for (let i = 0; i < 1200 && !(ds().rop3VmState === 'idle' && ds().rop3VmMap === '1'); i += 1) {
    if (ds().rop3VmState === 'wait:select') key('ArrowDown');
    key('Enter');
    await flushFrames(2);
    keyup('Enter');
  }
  if (!(ds().rop3VmState === 'idle' && ds().rop3VmMap === '1')) {
    throw new Error(`pregame route: room 1 not reached (vm=${ds().rop3VmState} map=${ds().rop3VmMap})`);
  }

  key('Escape');
  await flushFrames(15);
  key('ArrowLeft');
  await flushFrames(3);
  key('Enter');
  await flushFrames(15);
  key('ArrowUp');
  key('Enter');
  await flushFrames(15);
  key('ArrowLeft');
  key('Enter');
  await flushFrames(20);
  if (ds().rop3TitlePhase !== 'menu') {
    throw new Error(`pregame route: title menu not restored (phase=${ds().rop3TitlePhase} leaf=${ds().rop3Leaf})`);
  }

  const row = ROP3_MAINMENU_ROWS[2].rect;
  const ox = Math.round(row.x + row.w / 2);
  const oy = Math.round(row.y + row.h / 2);
  await tap(ox, oy, 8);
  await tap(ox, oy, 12);

  if (leaf === 'timeline') {
    key('1');
    await flushFrames(10);
    keyup('1');
    key('1');
    await flushFrames(10);
    keyup('1');
    if (ds().rop3Leaf !== 'timeline') {
      throw new Error(`pregame route: timeline not reached (leaf=${ds().rop3Leaf} title=${ds().rop3TitleLeaf} key=${ds().rop3SoftkeyTap} menu=${ds().rop3Menu})`);
    }
    return;
  }
  if (leaf === 'sys') {
    key('1');
    await flushFrames(10);
    keyup('1');
    key('3');
    await flushFrames(10);
    keyup('3');
    if (ds().rop3Leaf !== 'sys') {
      throw new Error(`pregame route: sys not reached (leaf=${ds().rop3Leaf} title=${ds().rop3TitleLeaf} key=${ds().rop3SoftkeyTap} menu=${ds().rop3Menu})`);
    }
    return;
  }
  throw new Error(`pregame route: unknown leaf ${leaf}`);
}
