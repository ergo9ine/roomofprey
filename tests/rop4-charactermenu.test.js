/** RoP4 character-menu overlay: unit pins for src/render/rop4/charactermenu.js.
 *
 *  Every served byte is cross-checked against the committed decoders
 *  (`controls.js` rects/art/dispatch, `uiscene.json` fixture labels) —
 *  never against itself. No DOM, no VM, no pixels.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONTROLS_ROP4,
  SUBMENU_COMP_ROP4,
  SELECT_MENU_ROP4,
  touchInRegion4,
} from '../src/render/rop4/controls.js';
import {
  ROP4_CHARMENU_LOGICAL,
  CHARMENU_SYSTEM_MENU_ROP4,
  CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4,
  CHARMENU_COLLECT_OPEN_DISPATCH_ROP4,
  CHARMENU_MAP_OPEN_DISPATCH_ROP4,
  CHARMENU_CURSOR_DISPATCH_ROP4,
  CHARMENU_ICONTALK_DISPATCH_ROP4,
  CHARMENU_LOCK_POPUP_DISPATCH_ROP4,
  CHARMENU_INVENTORY_COMP_ROP4,
  CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4,
  CHARMENU_TIMELINE_COMP_ROP4,
  CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4,
  CHARMENU_OPEN_DISPATCH_ROP4,
  CHARMENU_CLOSE_DISPATCH_ROP4,
  CHARMENU_INERT_DISPATCH_ROP4,
  CHARMENU_MISS_DISPATCH_ROP4,
  CHARMENU_FAIL_CLOSED_ROP4,
  layoutCharacterMenu4,
  characterMenuHitAt,
  selectCharacterMenuAt,
  describeCharacterMenuDraw,
  characterMenuGateOpen4,
  createCharacterMenu4,
} from '../src/render/rop4/charactermenu.js';

test('rop4 charactermenu: logical playfield is the pack 400x240', () => {
  assert.deepEqual({ ...ROP4_CHARMENU_LOGICAL }, { w: 400, h: 240 });
});

test('rop4 charactermenu: 9 entries 4..12, rects/art/labels byte-equal to the committed decoders', () => {
  const layout = layoutCharacterMenu4();
  assert.equal(layout.entries.length, 9);
  assert.deepEqual(layout.entries.map((e) => e.comp), [4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const cell = CONTROLS_ROP4.find((c) => c.control === 'submenu-cell');
  const wantLabels = {
    4: '00_c_icontalk', 5: '01_m_bg', 6: '01_m_hand', 7: '01_m_chang',
    8: '01_m_inven', 9: '01_m_collect', 10: '01_m_time', 11: '01_m_map', 12: '01_m_menu',
  };
  for (const entry of layout.entries) {
    assert.deepEqual({ ...entry.rect }, { ...cell.rect[`comp${entry.comp}`] },
      `comp${entry.comp} rect must equal controls.js submenu-cell`);
    assert.equal(entry.art, cell.art[`comp${entry.comp}`],
      `comp${entry.comp} art must equal controls.js wire id`);
    assert.equal(entry.label, wantLabels[entry.comp],
      `comp${entry.comp} label must equal the blob label`);
    assert.match(entry.staged, /^df189\d_0 \(def = wire \d+ \+ 1945\)$/,
      `comp${entry.comp} staged ref must name the ui.json container`);
  }
  // Art ids are the staged submenu bank (ui.json controls-wire surface).
  assert.deepEqual(layout.entries.map((e) => e.art), [1, 8, 9, 10, 11, 12, 13, 14, 15]);
});

test('rop4 charactermenu: dispatch mapping equals SUBMENU_COMP_ROP4 release arms', () => {
  const layout = layoutCharacterMenu4();
  for (const entry of layout.entries) {
    const arm = SUBMENU_COMP_ROP4.release.find((r) => r.comp === entry.comp);
    assert.ok(arm, `comp${entry.comp} has a release arm`);
    assert.equal(entry.selectMenu, arm.selectMenu);
    assert.equal(entry.releaseAddr, arm.addr);
  }
  // SelectMenu index order pinned to slot words (controls.js corrected table).
  assert.equal(SELECT_MENU_ROP4[5].target, 0x973c4);
  assert.equal(SELECT_MENU_ROP4[6].target, 0x972bc);
});

test('rop4 charactermenu: comp5 inert with a 0x0 box; comp6/7 twins', () => {
  const layout = layoutCharacterMenu4();
  const bg = layout.entries.find((e) => e.comp === 5);
  assert.deepEqual(bg.dest, { kind: 'inert' });
  assert.equal(bg.selectMenu, null);
  assert.deepEqual({ ...bg.rect }, { x: 351, y: 1, w: 0, h: 0 });
  const hand = layout.entries.find((e) => e.comp === 6);
  const chang = layout.entries.find((e) => e.comp === 7);
  assert.deepEqual({ ...hand.rect }, { ...chang.rect });
  assert.equal(hand.selectMenu, chang.selectMenu);
  assert.equal(hand.selectMenu, 0);
});

test('rop4 charactermenu: hit-test is the inclusive AABB over native rects', () => {
  const layout = layoutCharacterMenu4();
  const centers = { 4: [67, 218], 6: [379, 25], 8: [381, 78], 9: [382, 118], 10: [381, 192], 11: [380, 157], 12: [382, 226] };
  for (const [comp, [x, y]] of Object.entries(centers)) {
    const hit = characterMenuHitAt(layout, x, y);
    assert.ok(hit, `center (${x},${y}) hits comp${comp}`);
    assert.equal(hit.comp, Number(comp));
    assert.ok(touchInRegion4(x, y, hit.rect.x, hit.rect.y, hit.rect.w, hit.rect.h));
  }
  // Inclusive edges: top-left corner of the comp-12 rect hits.
  assert.equal(characterMenuHitAt(layout, 366, 215)?.comp, 12);
  // Misses and non-integers.
  assert.equal(characterMenuHitAt(layout, 200, 120), null);
  assert.equal(characterMenuHitAt(layout, 382.5, 226), null);
  // Comp-5 anchor hits inert (native DEFAULT @0x97514 arm).
  const bgHit = characterMenuHitAt(layout, 351, 1);
  assert.equal(bgHit?.comp, 5);
  assert.equal(selectCharacterMenuAt(layout, 351, 1).outcome, 'inert');
});

test('rop4 charactermenu: state-4 ENTRY is comp12 -> SelectMenu(6,1) @0x97614 -> SetGFState(4) @0x97488', () => {
  // FIXED (system-menu build): this test pinned the CLOSE path
  // (CHARMENU_CLOSE_ROP4 `{comp:12, dismissAddr:0x97458}` + outcome 'close' =
  // dismiss to play) — the ingame-menu audit's CRITICAL defect: @0x97458 is
  // the ENTER-state-4 tail (StopSound + AllTimerPause + SetGFState(4)), NOT
  // a dismiss, and comp 12 hid Save/Option/Help/Title. Move BACK means:
  // re-typing CHARMENU_SYSTEM_MENU_ROP4 as the old close object + the
  // {kind:'close'} dest re-shuts the system menu out of play (and the
  // CHARMENU_CLOSE_DISPATCH_ROP4 stays only the host back-to-play word).
  assert.deepEqual({ ...CHARMENU_SYSTEM_MENU_ROP4 }, {
    comp: 12, selectMenu: 6, r2: 1, selectAddr: 0x972bc, enterAddr: 0x97458,
    setState4Addr: 0x97484, setGFStateAddr: 0x96d00, releaseAddr: 0x97614,
  });
  assert.equal(CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4, 'menu:system-menu-open');
  assert.equal(CHARMENU_CLOSE_DISPATCH_ROP4, 'menu:character-menu-close');
  const layout = layoutCharacterMenu4();
  const out = selectCharacterMenuAt(layout, 382, 226);
  assert.equal(out.outcome, 'system-menu');
  assert.equal(out.comp, 12);
  assert.equal(out.selectMenu, 6);
  assert.equal(out.dispatch, CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4);
  assert.match(out.via, /SetGFState\(4\) @0x97488/);
});

test('rop4 charactermenu: comp8 inven is served by the inventory frame, not fail-closed', () => {
  // the frame side is the native Inventory frame now (frames/inventory.js, opened by GameFrame::SelectMenu(1) = ChangeFrame(2, 3));
  // the overlay keeps its own open dispatch word
  assert.equal(CHARMENU_INVENTORY_COMP_ROP4, 8);
  assert.equal(CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4, 'menu:inventory-open');
  const layout = layoutCharacterMenu4();
  const inven = layout.entries.find((e) => e.comp === 8);
  assert.deepEqual(inven.dest, { kind: 'inventory' });
  assert.equal(inven.selectMenu, 1);
  assert.equal(inven.releaseAddr, 0x9767c);
  const out = selectCharacterMenuAt(layout, 381, 78);
  assert.equal(out.outcome, 'inventory');
  assert.equal(out.comp, 8);
  assert.equal(out.selectMenu, 1);
  assert.equal(out.dispatch, CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4);
});

test('rop4 charactermenu: every entry routes its native outcome (fail-closed map empty; closed gates lock)', () => {
  // FIXED (system-menu build): comp 4 'menu:unbuilt-talk-confirm', comps 6/7
  // 'menu:unbuilt-hand-change', comp 9 'menu:unbuilt-collection' and comp 11
  // 'menu:unbuilt-map' all LEFT this map for their native outcomes (icontalk
  // event 4 @0x973e4, ChangeCursorType @0x949b8, hub (2,4) @0x97358, minimap
  // (2,15) @0x973b8); comp 12 left 'close'. Move BACK means: restoring any
  // reason re-breaks the live route in layoutCharacterMenu4/
  // selectCharacterMenuAt (the dest kinds + aliases become the only claim).
  assert.deepEqual({ ...CHARMENU_FAIL_CLOSED_ROP4 }, {});
  const layout = layoutCharacterMenu4();
  const open = { menuFlags4: [0, 0, 0], mapId: 163 };
  assert.deepEqual(
    { 4: 'icontalk', 6: 'cursor', 7: 'cursor', 8: 'inventory', 9: 'collect', 10: 'timeline', 11: 'map', 12: 'system-menu' },
    Object.fromEntries([4, 6, 7, 8, 9, 10, 11, 12].map((comp) => {
      const spots = { 4: [67, 218], 6: [379, 25], 7: [379, 25], 8: [381, 78], 9: [382, 118], 10: [381, 192], 11: [380, 157], 12: [382, 226] };
      return [comp, selectCharacterMenuAt(layout, ...spots[comp], open).outcome];
    })),
  );
  assert.equal(selectCharacterMenuAt(layout, 382, 118, { menuFlags4: [1, 0, 0], mapId: 163 }).dispatch,
    CHARMENU_LOCK_POPUP_DISPATCH_ROP4, 'comp 9 with gd+0x1878 != 0 -> SetMenuLockPop @0x95228 (@0x97318)');
  assert.equal(selectCharacterMenuAt(layout, 380, 157, { menuFlags4: [0, 0, 0], mapId: 0 }).outcome, 'lock-popup',
    'comp 11 with map row == 0 locks (@0x973a8)');
  assert.equal(selectCharacterMenuAt(layout, 200, 120).dispatch, CHARMENU_MISS_DISPATCH_ROP4);
  assert.equal(CHARMENU_OPEN_DISPATCH_ROP4, 'menu:character-menu-open');
  assert.equal(CHARMENU_INERT_DISPATCH_ROP4, 'menu:character-menu-inert');
  assert.equal(CHARMENU_ICONTALK_DISPATCH_ROP4, 'menu:icontalk-event');
  assert.equal(CHARMENU_CURSOR_DISPATCH_ROP4, 'menu:cursor-type');
  assert.equal(CHARMENU_COLLECT_OPEN_DISPATCH_ROP4, 'menu:collect-open');
  assert.equal(CHARMENU_MAP_OPEN_DISPATCH_ROP4, 'menu:minimap-open');
});

test('rop4 charactermenu: comp10 time is served by the timeline frame, not fail-closed', async () => {
  // FIXED (timeline build): was 10: 'menu:unbuilt-timeline' (comp 10
  // fail-closed, frame (2,14) ABSENT). The native arm is SelectMenu(3)
  // @0x973ec -> ChangeFrame(2,14) @0x97444 gated on [gd+0x1879]==0 @0x97404 /
  // [gd+0x192b] @0x97420 (host applies; timeline-build.md §3). Move BACK
  // means: deleting the 'timeline' dest branch + alias re-orphan the frame
  // and this test fails on the missing dispatch word.
  const { ROP4_TIMELINE_FRAME } = await import('../src/render/rop4/timeline.js');
  assert.equal(CHARMENU_TIMELINE_COMP_ROP4, 10);
  assert.equal(CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, 'menu:timeline-open');
  assert.deepEqual([ROP4_TIMELINE_FRAME.verb, ROP4_TIMELINE_FRAME.frame], [2, 14]);
  const layout = layoutCharacterMenu4();
  const time = layout.entries.find((e) => e.comp === 10);
  assert.deepEqual(time.dest, { kind: 'timeline' });
  assert.equal(time.selectMenu, 3);
  assert.equal(time.releaseAddr, 0x97654);
  const out = selectCharacterMenuAt(layout, 381, 192);
  assert.equal(out.outcome, 'timeline');
  assert.equal(out.comp, 10);
  assert.equal(out.selectMenu, 3);
  assert.equal(out.dispatch, CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4);
});

test('rop4 charactermenu: gate respected — opens at idle, refuses off-idle', () => {
  assert.equal(characterMenuGateOpen4(null), true);
  assert.equal(characterMenuGateOpen4(undefined), true);
  assert.equal(characterMenuGateOpen4('route'), false);
  assert.equal(characterMenuGateOpen4('dialogue'), false);
  const menu = createCharacterMenu4();
  assert.equal(menu.isOpen(), false);
  assert.equal(menu.open('route'), false);
  assert.equal(menu.isOpen(), false);
  assert.equal(menu.open(null), true);
  assert.equal(menu.isOpen(), true);
  assert.equal(menu.close(), true);
  assert.equal(menu.isOpen(), false);
});

test('rop4 charactermenu: draw records carry staged refs, never pixels', () => {
  const layout = layoutCharacterMenu4();
  const desc = describeCharacterMenuDraw(layout);
  assert.equal(desc.calls.length, 18);
  const cells = desc.calls.filter((c) => c.kind === 'char-menu-cell');
  assert.deepEqual(cells.map((c) => c.comp), [4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const cellCall of cells) {
    assert.match(cellCall.staged, /^STAGED:df189\d_0 /);
    assert.match(cellCall.chrome, /host chrome/);
  }
  assert.match(desc.transparency, /0x0000.*opaque/);
  assert.match(desc.geometry, /blob rects/);
});
