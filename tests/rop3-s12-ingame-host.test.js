/** S12 round-1 — in-game notebook (KeywordDscMenu) host parity.
 *  Boots the REAL `?game=3` app with a native save envelope whose `kg_h`
 *  keyword bank holds keyword 24 (환풍구의 나사, illustration 0), restarts the
 *  run from the title (the native StartMenu confirm chain), answers the whole
 *  opening through the shipped scripts with player input, then drives the
 *  GameMenu keyboard seam and the production pointer seam.
 *
 *  Native anchors:
 *   - KeywordDscMenu_Render @0x6b514 gates on the settled paper (0xe) before
 *     checkTouchPoint @0x6ab08.
 *   - KeywordDscMenu_checkTouchPoint @0x6ab08: in-game 15007 sends key 0x30
 *     (@0x6ac74) and, when `_isKeyImgShow` became 1, stuSetPage(0xb)
 *     (@0x6aba4); 15000 sends CLR (@0x6ac40) and stuSetPage(0xa) whenever the
 *     image is hidden afterwards (@0x6ac60).
 *   - KeywordDscMenu_KeyPressed @0x6ca9c: 0x30 opens/hides the illustration
 *     (@0x6cb88 / @0x6cae4) with NO stuSetPage; CLR while it is shown
 *     (@0x6cac8 -> @0x6cae4) also leaves the page untouched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';
import { bootRoP3, rop3SaveEnvelope, rop3Profile } from './helpers/rop3-s12-boot.js';

const app = await bootRoP3({
  save: rop3SaveEnvelope(rop3Profile({ chars: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], keywords: [24] })),
});
const {
  flushFrames, driveUntil, key, keyup, press, holdKey, fireTap, tap, ds, zoneOf,
} = app;

const MAINSEL = { x: 120, y: 153 }; // ROP3_MAINMENU_ROWS[0] centre

async function toMenu() {
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) { fireTap(120, 200); await flushFrames(8); }
  assert.equal(ds().rop3TitlePhase, 'menu', 'title reached the main menu');
}

/* KeywordMenu_KeyPressed @0x6b958 stores CLR/OK/tab in _iKeyCode;
 * KeywordMenu_KeyProc @0x6cdfc (@0x6cff0/@0x6cf6c/@0x6d028) applies it, while
 * KeywordMenu_KeyReleased @0x6b7ec clears _iKeyCode before Proc. Hold keys
 * across Process when KeywordMenu owns the frame. */
async function sustainedPress(k) {
  if (ds().rop3LeafView !== 'keyword' && ds().rop3CollectionView !== 'KeywordMenu') return press(k);
  key(k);
  await flushFrames(2);
  app.doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  return undefined;
}

async function confirmYes() { // Yes/No opens on 아니오 (_isYesNoLSel = 0)
  await sustainedPress('ArrowLeft');
  await flushFrames(2);
  await sustainedPress('Enter');
  await flushFrames(8);
}

/* Title -> StartMenu -> restart confirm chain -> the run starts. */
await toMenu();
await tap(MAINSEL.x, MAINSEL.y, 12); // MainMenu row 0 -> StartMenu_OnMsgOpen(1)
await driveUntil(() => ds().rop3TitlePhase === 'start', 40, 'start menu');
const startRow = zoneOf('td/T_D_MM', 4, 15001); // StartMenu row 0 (the stored run asks first)
await tap(startRow.x, startRow.y, 8); // move cursor 1 -> 0
await tap(startRow.x, startRow.y, 8); // activate -> RestartMenu
await driveUntil(() => ds().rop3TitlePhase === 'confirm', 20, 'restart confirm');
await confirmYes(); // RestartMenu 예 -> RestartQ
await confirmYes(); // RestartQ 예 -> GameData_loadDataType(2) + the saved card
assert.equal(ds().rop3SaveLoaded, 'restart:1099B', 'the run record was applied');
await fireTap(120, 200); // MainFrame_ElementAnyPointOK -> confirm:restart:yes
await flushFrames(10);

const tally = await walkRoP3WaitsByInput({
  ds, key, press, flushFrames,
  tap: (x, y) => { fireTap(x, y); },
  choose: 0, maxFrames: 8000,
});
assert.equal(tally.close, 112, 'the whole opening was answered by player input');
assert.equal(ds().rop3State, 'idle');
assert.equal(ds().rop3Map, '1', 'the opening lands on scene 1');
assert.equal(ds().rop3HostError, undefined, 'no host error while booting the run');

/* GameMenu -> keyword tab -> keyword 24 list -> KeywordDscMenu. */
async function openKeywordDsc() {
  if (ds().rop3Menu !== 'open') { key('Escape'); await flushFrames(6); }
  await driveUntil(() => ds().rop3Menu === 'open', 40, 'GameMenu open');
  if (ds().rop3MenuTab !== '1') {
    await sustainedPress('ArrowRight'); // GameMenu_KeyPressed @0x563a8: arrows still page on the touch build
    await flushFrames(6);
  }
  assert.equal(ds().rop3MenuTab, '1', 'keyword tab');
  if (!ds().rop3Leaf || ds().rop3Leaf === 'closed') {
    await sustainedPress('Enter'); // GameMenu_select -> KeywordMenu_OnMsgOpen
    await flushFrames(12);
  }
  assert.equal(ds().rop3Leaf, 'keyword');
  assert.match(String(ds().rop3LeafExtra), /id:24:/, 'keyword 24 is the one enabled in-game row');
  await sustainedPress('Enter'); // KeywordMenu_KeyPressed -5 -> KeywordMenu_KeyProc @0x6cf6c -> KeywordDscMenu_OnMsgOpen(0)
  await flushFrames(20); // paper 0xa -> 0xe gates checkTouchPoint
  assert.equal(ds().rop3LeafView, 'keyworddsc');
}

test('[S12-02] in-game close-up: touch-open attaches page 0xb; an outside tap dismisses via act 15000', async () => {
  await openKeywordDsc();
  // Page 0xa act 15007 (197,181)-(234,219) sends key 0x30 and then sets 0xb.
  await tap(215, 200, 8);
  assert.match(String(ds().rop3SoftkeyTap), /215,200:shell:img$/, 'the illustration opened');
  // Page 0xb's left outside band (0,128)-(52,281) is act 15000 -> CLR.
  await tap(26, 204, 8);
  assert.match(String(ds().rop3SoftkeyTap), /26,204:shell:imgclose$/, 'the 0xb outside zone dismissed the image (page 0xc misses)');
  assert.equal(ds().rop3LeafView, 'keyworddsc', 'the description itself stays open');
});

test('[S12-15] in-game: keyboard CLR hides the illustration but leaves the 0xb touch page stale (original bug)', async () => {
  // Start from a clean KeywordDscMenu_OnMsgOpen state whatever the previous
  // test left: CLR hides a shown image / returns to the list, then reopen.
  await sustainedPress('Escape');
  await flushFrames(6);
  if (ds().rop3LeafView === 'keyworddsc') { await sustainedPress('Escape'); await flushFrames(6); }
  assert.equal(ds().rop3LeafView, 'keyword', 'back on the keyword list');
  await sustainedPress('Enter');
  await flushFrames(20);
  assert.equal(ds().rop3LeafView, 'keyworddsc', 'fresh detail (imgShown false, page 0xa)');
  // Page 0xa act 15007 opens the illustration; the touch arm then sets 0xb.
  await tap(215, 200, 8);
  assert.match(String(ds().rop3SoftkeyTap), /shell:img$/);
  await sustainedPress('Escape'); // KeywordDscMenu_KeyPressed -16 while shown: hide only, no stuSetPage
  await flushFrames(8);
  assert.equal(ds().rop3LeafView, 'keyworddsc', 'CLR hid the image but kept the detail');
  assert.match(String(ds().rop3SoftkeyTap), /key:CLR:imgclose$/);
  // (26,204) is act 15000 on the stale 0xb page and outside every 0xa zone.
  await tap(26, 204, 8);
  assert.match(String(ds().rop3SoftkeyTap), /26,204:shell:back$/, 'the stale page still publishes the outside-image dismiss');
  assert.equal(ds().rop3LeafView, 'keyword', 'the dismiss returned to KeywordMenu(0)');
  // @0x6ac60 ran AFTER that dismiss had re-run KeywordMenu_OnMsgOpen(0). Its
  // stuSetPage(0xa) is stuClear @0x8fe3c + attach, so the 8/9 set is gone and
  // the visible list keeps ONLY page 0xa: page 9's icon grid (act 15010 at
  // 33,212) no longer answers and the detail must not reopen.
  await tap(33, 212, 8);
  assert.match(String(ds().rop3SoftkeyTap), /33,212:shell:miss$/, 'page 9 was cleared with pages 8/9');
  assert.equal(ds().rop3LeafView, 'keyword', 'the cleared icon-grid act cannot open the detail');
  // Only the 0xa page survives: its top-right act 15004 closes the leaf.
  await tap(215, 122, 8);
  assert.equal(ds().rop3Leaf, 'closed', 'the list inherited the 0xa page (apk stale-page consequence)');
});

test('[S12-05] browser key 0 reaches the in-game KeywordDscMenu (KeywordDscMenu_KeyPressed @0x6ca9c)', async () => {
  // Reset to a closed leaf so the following open is independent of the
  // previous test's outcome; the GameMenu itself stays open on tab 1.
  if (ds().rop3Leaf !== 'closed') {
    await sustainedPress('Escape');
    await flushFrames(6);
    if (ds().rop3Leaf !== 'closed') { await sustainedPress('Escape'); await flushFrames(6); }
  }
  assert.equal(ds().rop3Leaf, 'closed');
  await openKeywordDsc();
  key('0'); // MathFrame_KeyPressed 0x30: loadKeywordImg + _isKeyImgShow = 1
  await flushFrames(6);
  assert.equal(ds().rop3SoftkeyTap, 'key:0:img', "the browser '0' reaches the detail");
  assert.equal(ds().rop3LeafView, 'keyworddsc');
  key('0'); // 0x30 while shown: release + hide
  await flushFrames(6);
  assert.equal(ds().rop3SoftkeyTap, 'key:0:imgclose', "the second '0' hides it");
});

test('[S12-08] in-game keyword: keyup before KeyProc cancels Enter / Escape', async () => {
  if (ds().rop3LeafView === 'keyworddsc') {
    await holdKey('Escape', 1);
    await flushFrames(6);
  }
  assert.equal(ds().rop3LeafView, 'keyword');
  // Synchronous keydown + keyup before a frame cancels the pending action
  press('Enter');
  await flushFrames(6);
  assert.equal(ds().rop3LeafView, 'keyword', 'early release cancelled Enter before KeyProc');
});

test('[S12-06] in-game timeline latches unused 7/9/*/# and refuses RIGHT until KeyProc clears them', async () => {
  // Native: TimeLine_KeyPressed @0x54180 refuses every competitor while
  // _iKeyCode != -9999 (@0x5419c-0x541b8) and stores ALL admitted codes at
  // @0x541c8 (0x37/0x39/0x2a/0x23 included); TimeLine_KeyProc @0x59f6c clears
  // the unused code at @0x5a0e0 without moving. MainFrame_KeyPressed @0x6da88
  // dispatches every key to the active element, so the in-game host must
  // forward 7/9/*/# to the open keyword/timeline leaf.
  // Back to the keyword list, then tab-switch to the timeline leaf.
  if (ds().rop3LeafView === 'keyworddsc') {
    press('Escape');
    await flushFrames(6);
    if (ds().rop3LeafView === 'keyworddsc') { await holdKey('Escape'); await flushFrames(6); }
  }
  if (ds().rop3Leaf !== 'closed' && ds().rop3Leaf !== 'timeline') {
    key('3');
    await flushFrames(8);
    keyup('3');
    await flushFrames(8);
  }
  if (ds().rop3Leaf === 'closed') {
    await driveUntil(() => ds().rop3Menu === 'open', 60, 'game menu');
    while (ds().rop3MenuTab !== '2') { press('ArrowRight'); await flushFrames(8); }
    press('Enter');
    await flushFrames(16);
  }
  assert.equal(ds().rop3Leaf, 'timeline', 'the in-game timeline leaf owns the frame');
  await flushFrames(12);
  const cursorPos = () => {
    const m = /char:(-?\d+):time:(\d+)/.exec(String(ds().rop3LeafExtra));
    return m ? [Number(m[1]), Number(m[2])] : null;
  };
  for (const k of ['7', '9', '*', '#']) {
    for (let i = 0; i < 4; i += 1) { await holdKey('ArrowLeft'); await flushFrames(2); }
    const before = cursorPos();
    assert.ok(before, 'the open timeline publishes its cursor');
    key(k);
    assert.ok(String(ds().rop3MenuKey).endsWith(`key:${k}:queued`),
      `unused ${k} occupies the one native slot (got ${ds().rop3MenuKey})`);
    key('ArrowRight');
    assert.ok(String(ds().rop3MenuKey).endsWith('right:latched'),
      `RIGHT is refused while ${k} is latched (got ${ds().rop3MenuKey})`);
    await flushFrames(3);
    assert.deepEqual(cursorPos(), before, `KeyProc clears ${k} without moving`);
    keyup(k);
    keyup('ArrowRight');
    await flushFrames(2);
  }
});
