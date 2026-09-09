/** S12 round-1 — out-of-game collection (CharMenu / KeywordDscMenu) host
 *  parity. Boots the REAL `?game=3` app with a native save envelope whose
 *  `kg_h` banks register ten characters and keyword 24 (the shipped keyword
 *  illustration 0), then drives the production pointer/key seams.
 *
 *  Native anchors:
 *   - CharMenu_Render @0x33f34: drawBg @0x33fbc BEFORE checkTouchPoint @0x33fec
 *     -> a touch changes the selection only after the frame that drew it.
 *   - CharMenu_OnMsgOpen @0x34110-@0x34144: stuSetPage(0x10/0x11) from the
 *     cursor at OPEN; CharMenu_KeyPressed @0x33e38 (keyboard) never repages,
 *     so keyboard paging leaves the attached touch page stale; the ONLY page
 *     moves are the touch arms 15008 -> 0x11 @0x33e0c / 15009 -> 0x10 @0x33d30.
 *   - KeywordDscMenu_KeyPressed @0x6ca9c hides the illustration for CLR/'0'
 *     with no stuSetPage; KeywordDscMenu_checkTouchPoint @0x6ab08 owns the
 *     page: out-of-game touch-open 15003 -> 0xc @0x6ac34, outside-image
 *     15000 -> 0xb @0x6aba4 only while stuGetPage() is still 0xc.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3, rop3SaveEnvelope, rop3Profile } from './helpers/rop3-s12-boot.js';

const app = await bootRoP3({
  save: rop3SaveEnvelope(rop3Profile({
    chars: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    profiles: [0, 1],
    keywords: [24],
  })),
});
const {
  flushFrames, driveUntil, key, keyup, press, fireTap, tap, ds, zoneOf,
} = app;

const MAINSEL = { x: 120, y: 153 }; // ROP3_MAINMENU_ROWS[0] centre (82,140,76,26)

async function toMenu() {
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) { fireTap(120, 200); await flushFrames(8); }
  assert.equal(ds().rop3TitlePhase, 'menu', 'title reached the main menu');
}

async function openCollection() {
  await toMenu();
  await tap(MAINSEL.x, MAINSEL.y, 12); // MainMenu row 0 -> StartMenu_OnMsgOpen(1)
  await driveUntil(() => ds().rop3TitlePhase === 'start', 40, 'start menu');
  const collectionRow = zoneOf('td/T_D_MM', 4, 15003); // StartMenu row 2 (컬렉션 리스트)
  // With a stored run the StartMenu cursor opens on row 1 (continue), so the
  // first tap moves and the second activates (StartMenuCommon_checkTouchPoint).
  await tap(collectionRow.x, collectionRow.y, 8);
  await tap(collectionRow.x, collectionRow.y, 12);
  await driveUntil(() => ds().rop3CollectionView === 'main', 60, 'CollMain');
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

async function openCharMenu() {
  for (let i = 0; i < 8 && ds().rop3CollectionView !== 'main' && ds().rop3CollectionView !== 'CharMenu'; i += 1) {
    await sustainedPress('Escape');
    await flushFrames(6);
  }
  if (ds().rop3CollectionView !== 'main' && ds().rop3CollectionView !== 'CharMenu') {
    throw new Error(`rop3 S12 host: stuck in ${ds().rop3CollectionView} before CharMenu`);
  }
  if (ds().rop3CollectionView === 'CharMenu') {
    await sustainedPress('Escape');
    await flushFrames(6);
  }
  const row0 = zoneOf('td/T_D_MM', 9, 15001); // CollMain row 0 (캐릭터 프로필)
  await tap(row0.x, row0.y, 4);
  if (ds().rop3CollectionView !== 'CharMenu') {
    await tap(row0.x, row0.y, 10);
  }
  await driveUntil(() => ds().rop3CollectionView === 'CharMenu', 40, 'CharMenu');
}

async function openKeywordMenu() {
  if (ds().rop3CollectionView !== 'main') {
    await sustainedPress('Escape');
    await flushFrames(6);
  }
  const row1 = zoneOf('td/T_D_MM', 9, 15002); // CollMain row 1 (키워드 파일)
  await tap(row1.x, row1.y, 4);
  await tap(row1.x, row1.y, 10);
  await driveUntil(() => ds().rop3CollectionView === 'KeywordMenu', 40, 'KeywordMenu');
}

await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
await openCollection();

test('[S12-06] CharMenu: keyboard paging leaves the APK 0x10 touch page stale (original bug)', async () => {
  await openCharMenu();
  assert.equal(ds().rop3CollectionView, 'CharMenu', 'the collection character list owns the frame');
  for (let i = 0; i < 7; i += 1) { press('ArrowDown'); await flushFrames(1); }
  // CharMenu_KeyPressed @0x33e8c/0x33f24 moves/selections but never repages.
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:7', 'seven Down moves land on cursor 7 (the APK list has 10 rows)');
  const drawnTitle = ds().rop3CollectionTitle;
  assert.ok(drawnTitle, 'row 7 has a name');

  // The drawn page is page 2, so the visible previous arrow sits at (33,321).
  // The APK touch table is still page 0x10, whose next-arrow zone starts at
  // x=69 (act 15008); (33,321) is therefore a MISS on the original.
  ds().rop3CollectionAct = '';
  await tap(33, 321, 4);
  assert.equal(ds().rop3CollectionAct, '', 'visible previous arrow is unresponsive on the stale 0x10 page');
  assert.equal(ds().rop3CollectionTitle, drawnTitle, 'the cursor did not jump to 6');

  // Touch paging still works: page 0x10 act 15008 swaps the stu page to 0x11
  // (@0x33e0c detach 4/attach 5 is the in-game twin), then the previous arrow
  // at (33,321) answers act 15009 (@0x33d30 -> stuSetPage(0x10)).
  await tap(100, 321, 4);
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:7', 'touch next keeps cursor 7 and attaches page 0x11');
  await tap(33, 321, 4);
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:6', 'after touch paging the previous arrow selects row 6 again');
});

test('[S12-V01] a collection tap changes the drawn selection only after the current frame (CharMenu_Render @0x33f34)', async () => {
  await openCharMenu(); // fresh OnMsgOpen -> cursor 0, page 0x10
  assert.equal(ds().rop3CollectionView, 'CharMenu');
  const row1 = zoneOf('td/T_D_MM', 0x10, 15002); // the second drawn character row
  ds().rop3CollectionAct = '';

  // CharMenu_Render @0x33f34 draws first (drawBg @0x33fbc) and only then runs
  // checkTouchPoint @0x33fec. A browser pointer event lands between frames, so
  // the native transition belongs to the END of the next drawn frame.
  fireTap(row1.x, row1.y);
  assert.equal(ds().rop3CollectionAct, '', 'the touch is queued, not applied on the pointer event');
  await flushFrames(1);
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:1', 'the post-draw phase applies the native transition');
  await flushFrames(3);
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:1', 'the transition runs exactly once');
});

test('[S12-V01] a pending tap dies at the native element reset (MainFrame_initTouchPoint @0x6e1d8)', async () => {
  await openCharMenu(); // fresh OnMsgOpen -> cursor 0, page 0x10
  assert.equal(ds().rop3CollectionView, 'CharMenu');
  ds().rop3CollectionAct = '';

  // (100,215) is act 15003 on CharMenu page 0x10 (a row tap) and act 15001 on
  // CollMain page 9 (the 캐릭터 프로필 row), so a stale replay would reopen
  // CharMenu. The pointer resolves its act and queues it; a key that lands
  // before the next menu frame runs CharMenu_KeyPressed(-16) ->
  // CollMain_OnMsgOpen(0) -> stuSetPage(9), and that reset invalidates the
  // queued act (MainFrame_initTouchPoint @0x6e1d8 -> stuInitActCode @0x8fe18).
  fireTap(100, 215);
  press('Escape');
  assert.equal(ds().rop3CollectionView, 'main', 'CLR returns to CollMain before the frame');
  await flushFrames(2);
  assert.equal(ds().rop3CollectionView, 'main', 'the stale CharMenu tap is not replayed on CollMain');
  assert.equal(ds().rop3CollectionAct, '', 'no CollMain row was activated');
  await flushFrames(3);
  assert.equal(ds().rop3CollectionView, 'main', 'still on the hub after the frame boundary');
});

test('[S12-15] KeywordDscMenu: keyboard CLR leaves the 0xc close-up touch page active (original bug)', async () => {
  await openKeywordMenu();
  assert.equal(ds().rop3CollectionView, 'KeywordMenu');
  await sustainedPress('Enter'); // KeywordMenu_KeyPressed -5 -> KeywordMenu_KeyProc @0x6cf6c -> KeywordDscMenu_OnMsgOpen (page 0xb)
  await flushFrames(10);
  assert.equal(ds().rop3CollectionView, 'keyworddsc', 'keyword 24 detail opened');
  const image = zoneOf('td/T_D_MM', 0xb, 15003); // the 0xb illustration button
  await tap(image.x, image.y, 6); // touch-open -> KeywordDscMenu_checkTouchPoint's 0xc @0x6ac34
  // The next frame still shows the close-up; keyboard CLR only hides it and
  // must NOT restore the 0xb page (KeywordDscMenu_KeyPressed @0x6ca9c).
  await sustainedPress('Escape');
  await flushFrames(6);
  assert.equal(ds().rop3CollectionView, 'keyworddsc', 'keyboard CLR hid the image but stayed on the detail');
  // (30,200) is inside the 0xc outside-image band and outside every 0xb zone.
  // On the stale page the original publishes act 15000 -> CLR -> KeywordMenu(0).
  await tap(30, 200, 6);
  assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'the stale 0xc page still answers the outside-image tap');
});

test('[S12-V01] chardsc: a pending back tap survives left/right navigation (CharDscMenu_DscLeftRight @0x321ac)', async () => {
  await openCharMenu();
  assert.equal(ds().rop3CollectionView, 'CharMenu');
  await sustainedPress('Enter'); // CharMenu -> charinfo
  await flushFrames(4);
  assert.equal(ds().rop3CollectionView, 'charinfo', 'entered charinfo');
  await sustainedPress('Enter'); // charinfo -> chardsc
  await flushFrames(4);
  assert.equal(ds().rop3CollectionView, 'chardsc', 'entered chardsc');

  // (100,40) is act 15000 on chardsc page 0x13 (cancel / back -> -16).
  // Native CharDscMenu_KeyPressed @0x32ae4 -> CharDscMenu_DscLeftRight @0x321ac
  // never calls stuSetPage or initTouchPoint, so the queued act survives and
  // runs after the next draw.
  fireTap(100, 40);
  await sustainedPress('ArrowRight'); // leftright reselects without a page reset
  assert.equal(ds().rop3CollectionView, 'chardsc', 'ArrowRight kept view in chardsc');
  await flushFrames(2);
  assert.equal(ds().rop3CollectionView, 'charinfo', 'the queued back tap executed after the frame and returned to charinfo');

  // Return to hub
  await sustainedPress('Escape');
  await flushFrames(4);
  await sustainedPress('Escape');
  await flushFrames(4);
  assert.equal(ds().rop3CollectionView, 'main', 'clean return to collection hub');
});

test('[S12-V01] collection close and reopen does not replay a stale hub tap (CollMain_KeyPressed(-16) @0x8f140)', async () => {
  for (let i = 0; i < 8 && ds().rop3CollectionView !== 'main'; i += 1) {
    await sustainedPress('Escape');
    await flushFrames(6);
  }
  assert.equal(ds().rop3CollectionView, 'main', 'on collection hub');
  ds().rop3CollectionAct = '';

  // Tap row 0 (CharMenu) then Escape before the frame. CollMain_KeyPressed(-16)
  // @0x8f140 -> StartMenu_OnMsgOpen(0) @0x8efd4 -> stuSetPage(4) resets the
  // touch act. When reopened, the collection must open to the hub and not
  // jump into CharMenu from the stale tap.
  const row0 = zoneOf('td/T_D_MM', 9, 15001);
  fireTap(row0.x, row0.y);
  await sustainedPress('Escape');
  assert.equal(ds().rop3CollectionView, 'closed', 'collection closed by Escape');
  await flushFrames(2);

  // Reopen collection from start menu
  const collectionRow = zoneOf('td/T_D_MM', 4, 15003);
  await tap(collectionRow.x, collectionRow.y, 12);
  await driveUntil(() => ds().rop3CollectionView === 'main' || ds().rop3CollectionView === 'CharMenu', 60, 'reopen collection');
  assert.equal(ds().rop3CollectionView, 'main', 'reopened collection stays on main hub, not stale CharMenu');
  await flushFrames(3);
  assert.equal(ds().rop3CollectionView, 'main', 'still on hub after 3 frames');
});

test('[S12-06] collection KeywordMenu latches digit 0 and refuses CLR until KeyProc clears it', async () => {
  // Native: KeywordMenu_KeyPressed @0x6b958 refuses every competitor while
  // _iKeyCode != -9999 (@0x6b974-0x6b990) and stores EVERY admitted code at
  // @0x6b9a0 (0x30 included), independent of _bInGame; KeywordMenu_KeyProc
  // @0x6cdfc clears the unused code at @0x6cf88 without a transition.
  await openKeywordMenu();
  await flushFrames(16);
  assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'the keyword list owns the frame');
  key('0');
  assert.ok(String(ds().rop3MenuKey).endsWith('key:0:queued'),
    `digit 0 occupies the one native slot (got ${ds().rop3MenuKey})`);
  key('Escape');
  assert.ok(String(ds().rop3MenuKey).endsWith('key:CLR:latched'),
    `CLR is refused while 0 is latched (got ${ds().rop3MenuKey})`);
  await flushFrames(3);
  assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'KeyProc clears 0 without closing the list');
  keyup('0');
  keyup('Escape');
  await flushFrames(2);
});

async function ensureKeywordMenu() {
  // openKeywordMenu always taps the hub row; tapping it while already inside
  // the list would double-tap a keyword row and open its detail. Only enter
  // when needed, then settle the paper-motion gate.
  if (ds().rop3CollectionView !== 'KeywordMenu') {
    await openKeywordMenu();
  }
  await flushFrames(16);
}

test('[S12-06] collection KeywordMenu latches digits 1/3 and refuses CLR until KeyProc clears them', async () => {
  // Native: KeywordMenu_KeyPressed @0x6b958 refuses every competitor while
  // _iKeyCode != -9999 (@0x6b974-0x6b990) and stores EVERY admitted code at
  // @0x6b9a0 — 0x31/0x33 take no immediate-action branch (@0x6ba8c/@0x6ba94
  // return). KeywordMenu_KeyProc @0x6cdfc routes 0x31/0x33 (@0x6cf4c/0x6cf54)
  // to @0x6d028, whose _bInGame test @0x6d038 falls through to the @0x6cf88
  // clear out-of-game: no tab switch, the list stays open.
  for (const digit of ['1', '3']) {
    await ensureKeywordMenu();
    assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'the keyword list owns the frame');
    key(digit);
    assert.ok(String(ds().rop3MenuKey).endsWith(`key:${digit}:queued`),
      `digit ${digit} occupies the one native slot (got ${ds().rop3MenuKey})`);
    key('Escape');
    assert.ok(String(ds().rop3MenuKey).endsWith('key:CLR:latched'),
      `CLR is refused while ${digit} is latched (got ${ds().rop3MenuKey})`);
    await flushFrames(3);
    assert.equal(ds().rop3CollectionView, 'KeywordMenu', `KeyProc clears ${digit} without closing the list`);
    keyup(digit);
    keyup('Escape');
    await flushFrames(2);
  }
});

test('[S12-06] collection KeywordMenu 1/3: a release or a Proc before CLR frees the slot', async () => {
  // KeywordMenu_KeyReleased @0x6b7ec stores -9999 unconditionally (@0x6b81c),
  // so a release before the next Proc cancels the latched 1/3 and the
  // following CLR is admitted. Likewise a Proc clears the latch (@0x6cf88),
  // so CLR on the next frame closes the list.
  for (const digit of ['1', '3']) {
    await ensureKeywordMenu();
    key(digit);
    assert.ok(String(ds().rop3MenuKey).endsWith(`key:${digit}:queued`),
      `digit ${digit} occupies the slot (got ${ds().rop3MenuKey})`);
    keyup(digit); // the release cancels the latch before Proc runs
    key('Escape');
    assert.ok(String(ds().rop3MenuKey).endsWith('key:CLR:queued'),
      `CLR is admitted after the ${digit} release (got ${ds().rop3MenuKey})`);
    await flushFrames(2);
    assert.equal(ds().rop3CollectionView, 'main', `CLR closes the list after the ${digit} release`);
    keyup('Escape');
    await flushFrames(2);
  }

  // Next-frame control: the Proc consumed the latch, so a fresh CLR closes.
  await ensureKeywordMenu();
  key('1');
  await flushFrames(1);
  assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'Proc clears 1 without closing the list');
  keyup('1');
  key('Escape');
  await flushFrames(2);
  assert.equal(ds().rop3CollectionView, 'main', 'CLR on the next frame closes the list');
  keyup('Escape');
  await flushFrames(2);
});
