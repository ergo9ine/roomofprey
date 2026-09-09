/**
 * Approved ROP1-B221 (S12-V01, round 22): the transfer picker owns row
 * zones only for the recipients drawn on the current page.
 *
 * CharMenu_checkTouchPoint 0x2f644..0x2f654 tests
 * Menu_ProcessTouchListPage(_charMenu, 68, y0); that function installs zones
 * only for getLinePerPage(menu, curPage) rows (0x51b8c, loop 0x51be8..0x51c04,
 * 0x51c3c returns 0) so an empty slot on the last page has no zone. When the
 * row test misses, CharMenu_checkTouchPoint 0x2f66c..0x2f67c calls
 * MainFrame_checkScrollBar(175, CharMenu_getScrollBarY()=117, 88) 0x4de3c:
 * upper (165-10, 117-10, 35, 54) sends -1 at 0x4dee0, lower
 * (165-10, 117+44, 35, 54) sends -2 at 0x4dec4; CharSelMenu_KeyPressed
 * 0x2fb80 tail-calls key_UpDown 0x515f0, moving (and wrapping) the selection.
 *
 * The round-21 grown Pack-1 row target (x68..170, rowY-4..rowY+15;
 * Approved ROP1-B215 / ROP1-B221) applies to a PAINTED row. The tests drive
 * the production host router handleNativeMenuPointer through the same
 * notebook/bag/전달 setup used by the shipped game (real menu owner, real
 * snapshot, real recipient list); only rendering and audio are stubbed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { exprSource, loadFunctions } from './helpers/host-input-source.js';
import { loadCatalogs, getProfileName } from '../src/resources/catalogs.js';
import { insertItem, setSwitchChar } from '../src/game/state.js';
import {
  createNativeMenu, resolveMenuAction, slotAt, popupAt, inCancel,
  overviewTabAt, inOverviewContent,
} from '../src/ui/native-menu.js';
import { scrollBarHalfRects } from '../src/ui/native-secondary-menu.js';
import {
  unlockedCharacters, openTransferSlot, transferItemTo, inspectItem,
  savePopupArmedTuple, restorePopupArmedTuple, discardPopupArmedTuple,
} from '../src/game/player-actions.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const noop = () => {};

/**
 * Real host: notebook -> bag slot 0 -> action popup row 3 (전달) -> second
 * confirm opens the recipient picker. `rows` are the state-1 character rows
 * the room unlocked; `pack` selects the shared menu for the pack 2-6 control.
 */
function makePickerHost(rows, pack = 1) {
  const base = makeS05TouchHost({ pack });
  const { c, session } = base;
  for (const row of rows) setSwitchChar(session.game, row, 1);
  insertItem(session.game, 13);
  Object.assign(c, {
    catalogs,
    lastSnap: session.snapshot(),
    createNativeMenu,
    resolveMenuAction,
    unlockedCharacters,
    openTransferSlot,
    transferItemTo,
    inspectItem,
    getProfileName,
    savePopupArmedTuple,
    restorePopupArmedTuple,
    discardPopupArmedTuple,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    scrollBarHalfRects,
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    armedUseSlot: null,
    useCursorArmed: false,
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    MENU_ACTION_ALLOW: new Set(['transfer']),
    syncChrome: () => { c.lastSnap = session.snapshot(); },
    notify: noop,
    renderer: { invalidate: noop, present: noop },
    audioOwner: { markNativeRoomReturn: noop },
    focusCanvas: noop,
    closeSecondary: () => { c.secondary = null; },
    retireAcquireMount: noop,
    menuUiText: (_id, fallback) => fallback,
  });
  loadFunctions(c, [
    'menuRecipients', 'menuTransferDisabled', 'handleNativeMenuPointer',
    'handleMenuEffect', 'closeNativeMenu', 'clearMenuDrafts',
    'runItemMenuEffectAction', 'itemMenuOwnsPoint', 'charSelOwnsPoint',
  ]);
  c.nativeMenu = vm.runInContext(exprSource('nativeMenu'), c);
  c.nativeMenu.open(0);
  c.nativeMenu.confirm();
  c.handleMenuEffect(c.nativeMenu.touchSlot(0));
  c.handleMenuEffect(c.nativeMenu.touchPopup(3));
  c.handleMenuEffect(c.nativeMenu.touchPopup(3));
  assert.notEqual(c.transferDraft, null, '전달 picker is open');
  return { c, session };
}

const selectedAbs = (h) => {
  const s = h.c.nativeMenu.snapshot();
  return s.transferPage * 5 + s.transferSel;
};
const tap = (h, x, y) => h.c.handleNativeMenuPointer({ x, y });
/** Put the picker on `abs` without going through the router. */
function park(h, abs) {
  if (selectedAbs(h) !== abs) h.c.nativeMenu.touchTransfer(abs);
  assert.equal(selectedAbs(h), abs, `selection parked on ${abs}`);
}
/** Row slot geometry used by the Pack-1 transfer chooser. */
const rowTop = (r) => 120 + 21 * r - 4;
const ROW_BOTTOM = (r) => rowTop(r) + 19; // rowY-4..rowY+15

test('ROP1-B221: 7 recipients, page 2 — every pixel beside an empty slot scrolls like the APK', () => {
  // map 0 event 2 unlocks rows 0,2,6,8,13,15,19 (7 recipients: page 2 has
  // rows 5 and 6, empty slots r=2, r=3, r=4).
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19]);
  assert.equal(h.c.menuRecipients().length, 7);
  park(h, 5);
  assert.deepEqual([h.c.nativeMenu.snapshot().transferPage, h.c.nativeMenu.snapshot().transferSel], [1, 0]);

  // Empty slot y ranges: 158..177 (r=2), 179..198 (r=3), 200..219 (r=4).
  // Upper half (port strict bounds, Approved ROP1-B136): 107..160 -> -1.
  for (let y = 158; y <= 160; y++) {
    for (let x = 165; x <= 170; x++) {
      park(h, 5);
      tap(h, x, y);
      assert.equal(selectedAbs(h), 4, `(${x},${y}) is the upper scroll half (APK -1, wraps 5 -> 4)`);
    }
  }
  // Lower half: 161..215 -> -2. y=161 is the B136 shared edge (down).
  const emptyRanges = [[161, 177], [179, 198], [200, 215]];
  for (const [from, to] of emptyRanges) {
    for (let y = from; y <= to; y++) {
      for (let x = 165; x <= 170; x++) {
        park(h, 5);
        tap(h, x, y);
        assert.equal(selectedAbs(h), 6, `(${x},${y}) is the lower scroll half (APK -2, 5 -> 6)`);
      }
    }
  }
  // x<=164 beside an empty slot is outside both the row zone (no recipient)
  // and MainFrame_checkScrollBar's 165..200 strip: inert.
  for (const [x, y] of [[164, 185], [100, 185], [68, 200], [67, 170]]) {
    park(h, 5);
    tap(h, x, y);
    assert.equal(selectedAbs(h), 5, `(${x},${y}) beside an empty slot stays inert`);
  }
  // x171..199 is outside the row union and stays the native scroll strip.
  for (const x of [171, 180, 199]) {
    park(h, 5);
    tap(h, x, 185);
    assert.equal(selectedAbs(h), 6, `(${x},185) keeps the native lower half`);
  }
});

test('ROP1-B221: 8 recipients, page 2 — empty slots still pass to the scrollbar; drawn rows win', () => {
  // map 0 function 9 unlocks rows 0,2,6,8,13,15,19,23 (8 recipients: page 2
  // has rows 5,6,7; empty slots r=3, r=4).
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19, 23]);
  assert.equal(h.c.menuRecipients().length, 8);
  park(h, 5);

  // Every pixel of the drawn rows still selects that recipient, even the
  // x165..170 columns that overlap the scrollbar halves (Approved B215/B221).
  for (const [r, abs] of [[0, 5], [1, 6]]) {
    for (let y = rowTop(r); y <= ROW_BOTTOM(r); y++) {
      for (let x = 68; x <= 170; x++) {
        park(h, 7);
        tap(h, x, y);
        assert.equal(selectedAbs(h), abs, `drawn row ${r} pixel (${x},${y}) selects ${abs}`);
      }
    }
  }
  // Drawn row r=2 (abs 7, y158..177) keeps every pixel, including the
  // x165..170 columns that overlap the upper half at y158..160.
  for (let y = rowTop(2); y <= ROW_BOTTOM(2); y++) {
    for (let x = 68; x <= 170; x++) {
      park(h, 5);
      tap(h, x, y);
      assert.equal(selectedAbs(h), 7, `drawn row 2 pixel (${x},${y}) selects 7, not the scroll half`);
    }
  }

  // Empty slots r=3 (179..198) and r=4 (200..219): the lower half moves 5 -> 6.
  for (const [from, to] of [[179, 198], [200, 215]]) {
    for (let y = from; y <= to; y++) {
      for (let x = 165; x <= 170; x++) {
        park(h, 5);
        tap(h, x, y);
        assert.equal(selectedAbs(h), 6, `empty-slot pixel (${x},${y}) is the lower scroll half`);
      }
    }
  }
  for (const [x, y] of [[164, 185], [100, 200], [67, 190]]) {
    park(h, 5);
    tap(h, x, y);
    assert.equal(selectedAbs(h), 5, `(${x},${y}) beside an empty slot stays inert`);
  }
});

test('ROP1-B221: tapping the selected drawn row confirms the transfer', () => {
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19, 23]);
  park(h, 7);
  const profile = h.c.menuRecipients()[7].profile;
  tap(h, 100, 165); // drawn row r=2, abs 7
  assert.equal(h.c.nativeMenu.isOpen(), false, 'selected drawn row confirms and closes the picker');
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.session.game.useData[2], profile, 'the chosen recipient profile is applied');
});

test('ROP1-B221: the full first page keeps every row target', () => {
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19]);
  // Page 1 has five recipients: all five row slots exist, including the
  // x165..170 columns that overlap the scrollbar halves.
  park(h, 4);
  for (const [r, abs] of [[0, 0], [1, 1], [2, 2], [3, 3]]) {
    for (const [x, y] of [[68, rowTop(r)], [100, rowTop(r) + 10], [165, rowTop(r)], [170, ROW_BOTTOM(r)]]) {
      park(h, (abs + 1) % 5);
      tap(h, x, y);
      assert.equal(selectedAbs(h), abs, `first-page row ${r} pixel (${x},${y}) selects ${abs}`);
    }
  }
  // Row 4's upper edge y200..204 lies in the lower scroll half only for
  // x171+; the drawn row still owns x68..170.
  for (const [x, y] of [[68, 200], [100, 210], [165, 200], [170, 219]]) {
    park(h, 3); // leave row 4 before the tap so it selects, not confirms
    tap(h, x, y);
    assert.equal(selectedAbs(h), 4, `first-page row 4 pixel (${x},${y}) selects 4`);
  }
});

test('ROP1-B221: packs 2-6 keep the native 92x11 row and scrollbar routing', () => {
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19, 23], 2);
  assert.equal(h.c.menuRecipients().length, 8);
  park(h, 5);
  // Native 92x11 row: x165..170 is already the scrollbar strip, x100 beside
  // the empty slot is the unchanged inert cell (the row loop still runs all
  // five slots for packs 2-6).
  tap(h, 100, 185);
  assert.equal(selectedAbs(h), 5, 'pack 2 x100 beside an empty slot stays inert');
  tap(h, 165, 185);
  assert.equal(selectedAbs(h), 6, 'pack 2 x165 keeps the lower scroll half');
});
