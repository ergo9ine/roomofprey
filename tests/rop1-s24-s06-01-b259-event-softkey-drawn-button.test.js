/**
 * Approved ROP1-B259 (S06-01, round 24): the event SKIP / choice MENU soft key
 * follows the drawn button.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - GameFrame_drawGameSkip 0x3c9b4..0x3cab8: five 1-px rows
 *   DM_FillRectAlphaRGB(x = W-0x39 + t[i], y = H-0xf + i, w = 0x39 - t[i],
 *   h = 1, alpha 150, black) with t = [5,3,2,1,1] (rodata 0x6e46c), then
 *   DM_FillRectAlphaRGB(W-0x39, H-0xa, 0x39, 0xa, 150, black) at 0x3ca50,
 *   then MI_DrawImage(W-2, H-2, _imgGameUi child 5 'SKIP', anchor 0x24).
 *   On 240x400 that is the 57x15 rounded box x183..239, y385..399 (843 px).
 * - GameFrame_drawGameRBack 0x3cac4..0x3cbc8: same backing (table 0x6e480)
 *   plus child 2 'MENU CLR' at (W-2, H-2) anchor 0x24; drawn by
 *   EventMgr_drawTextFrame 0x36f2c while the select popup is up.
 * - MainFrame_checkPointSoftKey2 0x4db78 / MainFrame_isPointInZone 0x4db3c
 *   only accept x198..238, y383..398 in the APK, so the button's left 15
 *   columns, right column x239 and bottom row y399 fall through to OK (-5 at
 *   EventMgr_checkTouchPoint 0x357e4) or to EventMgr_checkTouchSelect
 *   (0x35828) instead of '#' / GMenuFrame_OnMsgGameMenu(1).
 *
 * Approved ROP1-B259: Pack 1 grows the SKIP and choice-MENU zones to the drawn
 * button plus the APK's two extra rows above it: x183..239, y383..399.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHOICE_SOFTKEY_ZONE,
  SKIP_SOFTKEY_ZONE,
  isChoiceSoftkeyPoint,
  isSkipSoftkeyPoint,
} from '../src/game/native-choice-host.js';
import { HUD_LOGICAL_W, rightBackingRows } from '../src/render/native-hud.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { loadFunctions, pointer } from './helpers/host-input-source.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ELF_PATH = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const HAVE_ELF = existsSync(ELF_PATH);

function blTarget(u32, va) {
  const word = u32(va);
  assert.equal((word >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
  return va + 8 + ((word << 8) >> 8) * 4;
}

test('ROP1-B259 ELF: the drawn SKIP and MENU CLR backing is the same 57x15 box x183..239, y385..399', { skip: !HAVE_ELF && 'guest binary not staged' }, () => {
  const bin = readFileSync(ELF_PATH);
  const u32 = va => bin.readUInt32LE(va);
  // Corner tables: both draws shave [5,3,2,1,1] pixels from the left edge.
  assert.deepEqual([0, 4, 8, 12, 16].map(i => u32(0x6e46c + i)), [5, 3, 2, 1, 1], 'drawGameSkip table @0x6e46c');
  assert.deepEqual([0, 4, 8, 12, 16].map(i => u32(0x6e480 + i)), [5, 3, 2, 1, 1], 'drawGameRBack table @0x6e480');

  // GameFrame_drawGameSkip 0x3c9b4: x0 = W - 0x39, y0 = H - 0xf.
  assert.equal(u32(0x3c9f0), 0xe597a044, 'ldr sl, [r7, #0x44] (W) @0x3c9f0');
  assert.equal(u32(0x3ca00), 0xe24aa039, 'sub sl, sl, #0x39 (57) @0x3ca00');
  assert.equal(u32(0x3ca04), 0xe241600f, 'sub r6, r1, #0xf (15) @0x3ca04');
  assert.equal(u32(0x3ca14), 0xe7981004, 'ldr r1, [r8, r4] (shave t[i]) @0x3ca14');
  assert.equal(u32(0x3ca20), 0xe2613039, 'rsb r3, r1, #0x39 (w = 57 - t[i]) @0x3ca20');
  assert.equal(u32(0x3ca28), 0xe08a1001, 'add r1, sl, r1 (x = W-57 + t[i]) @0x3ca28');
  assert.equal(blTarget(u32, 0x3ca40), 0x32b0c, 'bl DM_FillRectAlphaRGB (rows) @0x3ca40');
  assert.equal(u32(0x3ca58), 0xe1a0100a, 'mov r1, sl (x = W-57) @0x3ca58');
  assert.equal(u32(0x3ca5c), 0xe243200a, 'sub r2, r3, #0xa (y = H-10) @0x3ca5c');
  assert.equal(u32(0x3ca64), 0xe3a03039, 'mov r3, #0x39 (w = 57) @0x3ca64');
  assert.equal(blTarget(u32, 0x3ca7c), 0x32b0c, 'bl DM_FillRectAlphaRGB (body) @0x3ca7c');
  assert.equal(u32(0x3ca90), 0xe24c1002, 'sub r1, ip, #2 (y = H-2) @0x3ca90');
  assert.equal(u32(0x3ca94), 0xe2400002, 'sub r0, r0, #2 (x = W-2) @0x3ca94');
  assert.equal(u32(0x3ca9c), 0xe3a0c024, 'anchor 0x24 @0x3ca9c');
  assert.equal(u32(0x3caa0), 0xe3a03005, "child 5 ('SKIP') @0x3caa0");

  // GameFrame_drawGameRBack 0x3cac4: identical backing, child 2 ('MENU CLR').
  assert.equal(u32(0x3cb04), 0xe597a044, 'ldr sl, [r7, #0x44] (W) @0x3cb04');
  assert.equal(u32(0x3cb14), 0xe24aa039, 'sub sl, sl, #0x39 (57) @0x3cb14');
  assert.equal(u32(0x3cb1c), 0xe242600f, 'sub r6, r2, #0xf (15) @0x3cb1c');
  assert.equal(u32(0x3cb34), 0xe2613039, 'rsb r3, r1, #0x39 (w = 57 - t[i]) @0x3cb34');
  assert.equal(u32(0x3cb3c), 0xe08a1001, 'add r1, sl, r1 (x = W-57 + t[i]) @0x3cb3c');
  assert.equal(blTarget(u32, 0x3cb54), 0x32b0c, 'bl DM_FillRectAlphaRGB (rows) @0x3cb54');
  assert.equal(u32(0x3cb70), 0xe243200a, 'sub r2, r3, #0xa (y = H-10) @0x3cb70');
  assert.equal(u32(0x3cb78), 0xe3a03039, 'mov r3, #0x39 (w = 57) @0x3cb78');
  assert.equal(blTarget(u32, 0x3cb90), 0x32b0c, 'bl DM_FillRectAlphaRGB (body) @0x3cb90');
  assert.equal(u32(0x3cbb0), 0xe3a0c024, 'anchor 0x24 @0x3cbb0');
  assert.equal(u32(0x3cbb4), 0xe3a03002, "child 2 ('MENU CLR') @0x3cbb4");

  // The port's right corner panel paints exactly the 843 pixels of that box.
  const painted = new Set();
  for (const row of rightBackingRows()) {
    for (let y = row.y; y < row.y + row.h; y += 1) {
      for (let x = row.x; x < row.x + row.w; x += 1) painted.add(`${x},${y}`);
    }
  }
  assert.equal(painted.size, 843, 'the native backing paints 843 pixels');
  for (const key of painted) {
    const [x, y] = key.split(',').map(Number);
    assert.ok(x >= 183 && x <= HUD_LOGICAL_W - 1 && y >= 385 && y <= 399, `(${x},${y}) inside the drawn box`);
  }
});

function makeEventHost({ pack = 1 } = {}) {
  const h = makeS05Host({ pack, script: '25ff070e02', strings: [{ id: 7, text: 'Line' }] });
  const advances = [];
  const tickSkip = [];
  const origTick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => {
    tickSkip.push(h.session.skipping);
    return origTick(...args);
  };
  const origAdvance = h.c.advanceInput;
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {},
    backGestureInstalled: false,
    isFrameErrorVisible: () => false,
    isChoiceSoftkeyPoint,
    choiceOwnerLive: () => false,
    INSPECT: false,
    lastGeometry: null,
    advanceInput: () => {
      advances.push(true);
      return origAdvance?.();
    },
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
    dialogueLayout: () => null,
  });
  loadFunctions(h.c, ['routeCanvasPointer', 'eventZoneTapDecision']);
  let finger = 0;
  return {
    ...h,
    advances,
    tickSkip,
    tap(x, y) {
      const event = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
  };
}

test('ROP1-B259 event dialogue: taps on the drawn box start SKIP, taps just outside still advance the text', () => {
  // S06-01 (round 25): the pure decision only sees the grown zone while the
  // framed SKIP button is painted, so its synthetic dialogue snaps carry the
  // framed (mode 0) dialogue the production host runs.
  const framedSnap = { error: null, wait: 'dialogue', dialogue: { mode: 0, face: null }, skipping: false };
  for (const [x, y] of [[183, 385], [190, 399], [239, 392], [238, 398]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.c.eventZoneTapDecision({ x, y }, framedSnap),
      'start-skip', `(${x},${y}) is inside the drawn SKIP button`);
    assert.equal(h.tickSkip[0], true, `(${x},${y}) arms the native skip byte`);
    assert.equal(h.advances.length, 0, `(${x},${y}) does not advance the dialogue`);
  }
  for (const [x, y] of [[182, 392], [200, 382]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.c.eventZoneTapDecision({ x, y }, framedSnap),
      null, `(${x},${y}) is outside the drawn SKIP button`);
    assert.equal(h.tickSkip[0], false);
    assert.equal(h.advances.length, 1, `(${x},${y}) falls through to the ordinary OK advanceInput`);
  }
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  // A popup over a framed textbox still dismisses through the grown zone.
  const popupSnap = { error: null, wait: 'popup', popup: { type: 2, id: 7 }, dialogue: { mode: 0, face: null }, skipping: false };
  const probe = makeEventHost({ pack: 1 });
  for (const [x, y] of [[183, 385], [239, 392], [200, 390]]) {
    assert.equal(probe.c.eventZoneTapDecision({ x, y }, popupSnap), 'dismiss-popup', `(${x},${y}) dismisses the popup`);
  }
  // S06-01 (round 25): a popup with no framed textbox paints no button, so the
  // pre-B259 zone (B145: x198..237, y383..397) decides.
  const barePopupSnap = { error: null, wait: 'popup', popup: { type: 2, id: 7 }, dialogue: null, skipping: false };
  assert.equal(probe.c.eventZoneTapDecision({ x: 183, y: 385 }, barePopupSnap), null, 'bare popup (183,385) stays ordinary OK');
  assert.equal(probe.c.eventZoneTapDecision({ x: 200, y: 390 }, barePopupSnap), 'dismiss-popup', 'bare popup (200,390) still dismisses inside B145');
});

test('ROP1-B259 choice phase 9: taps on the drawn MENU box route to GMenuFrame_OnMsgGameMenu(1) before row hit testing', () => {
  for (const [x, y] of [[183, 385], [190, 399], [239, 392], [238, 398]]) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    const selected = h.session.snapshot().select.selected;
    h.tap(x, y);
    h.renderPoint();
    const pending = h.c.choiceOwner.pendingMenuOpen;
    assert.equal(pending?.tab, 1, `(${x},${y}) installs the reference notebook tab`);
    assert.equal(pending?.refMode, true, `(${x},${y}) enters restricted choiceRef mode`);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) composes the notebook from the next tick`);
    assert.equal(h.session.snapshot().select.selected, selected, `(${x},${y}) does not move the choice selection`);
  }
  const miss = makeS05TouchHost({ choice: true, pack: 1 });
  const selected = miss.session.snapshot().select.selected;
  miss.tap(182, 392);
  miss.renderPoint();
  assert.equal(miss.c.choiceOwner.pendingMenuOpen ?? null, null, '(182,392) misses the drawn MENU button');
  assert.equal(miss.menu.isOpen(), false, '(182,392) does not open the reference notebook');
  assert.equal(miss.session.snapshot().select.selected, selected, '(182,392) does not open the menu or confirm');
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
});

test('ROP1-B259 packs 2-6 keep the APK softkey zone x198..238, y383..398', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    assert.equal(isSkipSoftkeyPoint(183, 385, { packId: pack }), false, `pack ${pack} x183 stays outside`);
    assert.equal(isSkipSoftkeyPoint(182, 390, { packId: pack }), false, `pack ${pack} x182 stays outside`);
    assert.equal(isSkipSoftkeyPoint(198, 383, { packId: pack }), true, `pack ${pack} native corner stays inside`);
    assert.equal(isSkipSoftkeyPoint(238, 398, { packId: pack }), true, `pack ${pack} inclusive upper edge stays inside`);
    assert.equal(isChoiceSoftkeyPoint(183, 385, { packId: pack }), false, `pack ${pack} choice x183 stays outside`);
    assert.equal(isChoiceSoftkeyPoint(198, 383, { packId: pack }), true, `pack ${pack} choice native corner stays inside`);
  }
  // The shared host router keeps that native zone for packs 2-6.
  for (const pack of [2, 3, 4]) {
    const outside = makeEventHost({ pack });
    outside.tap(183, 385);
    outside.step();
    assert.equal(outside.tickSkip[0], false, `pack ${pack} tap at (183,385) does not start SKIP`);
    const inside = makeEventHost({ pack });
    inside.tap(238, 398);
    inside.step();
    assert.equal(inside.tickSkip[0], true, `pack ${pack} tap at (238,398) still starts SKIP`);
  }
});

test('ROP1-B259 (S06-01): the retained B139 marker states that B259 now decides both Pack-1 right-softkey bounds', () => {
  // Annotation requirement of the approved item: the B139 marker at the
  // eventZoneTapDecision site must not keep asserting its superseded x0=198
  // (SKIP/popup) and x0=190 (phase-9 choice) bounds. B259 grows both zones to
  // the drawn 57x15 button (x183..239, y383..399) and leaves Packs 2-6 on the
  // APK's x198..238, y383..398.
  const source = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  const start = source.indexOf('export function eventZoneTapDecision(');
  assert.ok(start >= 0, 'src/app.js defines eventZoneTapDecision');
  const end = source.indexOf('export function skipEntryAllows(', start);
  assert.ok(end > start, 'eventZoneTapDecision is followed by skipEntryAllows');
  const marker = source.slice(start, end).split('\n')
    .find(line => line.includes('Approved ROP1-B139'));
  assert.ok(marker, 'the retained B139 marker is present at the eventZoneTapDecision site');
  assert.doesNotMatch(marker, /x0=198|x0=190/,
    'the B139 marker no longer claims the superseded x0=198/x0=190 bounds');
  assert.match(marker, /Approved ROP1-B259 \(S06-01\)/,
    'the B139 marker names the approved correction that supersedes it');
  assert.match(marker, /x183\.\.239/, 'the B139 marker states the drawn-button x bounds');
  assert.match(marker, /y383\.\.399/, 'the B139 marker states the drawn-button y bounds');
  assert.match(marker, /Packs 2-6 retain x198\.\.238, y383\.\.398/,
    'the B139 marker keeps the APK zone for Packs 2-6');
});
