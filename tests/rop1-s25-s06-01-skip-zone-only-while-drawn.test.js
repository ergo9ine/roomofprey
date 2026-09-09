/**
 * S06-01 (round 25): the grown Approved ROP1-B259 SKIP/MENU zone applies only
 * while the button is drawn.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - EventMgr_checkTouchPoint 0x35788 calls MainFrame_checkPointSoftKey
 *   0x4dc1c -> MainFrame_checkPointSoftKey2 0x4db78 unconditionally for
 *   every non-select event wait (x198..238, y383..398 inclusive); a miss
 *   sends ordinary OK (-5 at 0x357e4). The zone test never looks at the
 *   text state.
 * - EventMgr_drawText 0x371f4..0x37200 / EventMgr_drawTextFrame
 *   0x36dd8..0x36f7c draw GameFrame_drawGameSkip 0x3c9b4 only in the framed
 *   talk state with _talkPosition <= 1. Script delay, camera move, fade,
 *   image/animation waits and centred/caption text (opcode 34 mode 2,
 *   opcode 38 mode 3) draw no button.
 *
 * Approved ROP1-B259 (S06-01, round 24) grew the Pack-1 SKIP/MENU zone to
 * the drawn 57x15 button plus the APK's two extra rows (x183..239,
 * y383..399) in every non-select event wait; round 25 gates it on the
 * painted button: framed talk keeps x183..239/y383..399, every other
 * non-select event phase keeps the pre-B259 Pack-1 zone (Approved
 * ROP1-B145: x198..237, y383..397) and the strip outside it is ordinary
 * OK. The phase-9 choice MENU zone falls back to the pre-B259 Approved
 * ROP1-B139 zone (x190..238, y383..398) when no MENU button is painted.
 * Packs 2-6 keep x198..238, y383..398.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameSession } from '../src/game/vm.js';
import { planHudForSnapshot } from '../src/render/native-hud.js';
import * as choiceHost from '../src/game/native-choice-host.js';
import { isChoiceSoftkeyPoint, isSkipSoftkeyPoint } from '../src/game/native-choice-host.js';

const { CHOICE_SOFTKEY_ZONE, CHOICE_SOFTKEY_ZONE_NO_BUTTON, SKIP_SOFTKEY_ZONE, SKIP_SOFTKEY_ZONE_NO_BUTTON } = choiceHost;
import { makeS05Host } from './helpers/s05-input-host.js';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { loadExpressions, loadFunctions, pointer } from './helpers/host-input-source.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MAPS_PATH = resolve(ROOT, 'public/assets/maps.json');
const SPRITES_PATH = resolve(ROOT, 'public/assets/sprites.json');
const HAVE_ASSETS = existsSync(MAPS_PATH) && existsSync(SPRITES_PATH);
const mapsJson = HAVE_ASSETS ? JSON.parse(readFileSync(MAPS_PATH, 'utf8')) : null;
const spritesJson = HAVE_ASSETS ? JSON.parse(readFileSync(SPRITES_PATH, 'utf8')) : null;

// Framed op37 textbox (mode 0, face null): planHudForSnapshot paints 'skip'.
const FRAMED = { mode: 0, face: null };
// Centred op34 textbox (mode 2): planHudForSnapshot paints no label.
const CENTRED = { mode: 2, face: null };
// Caption op38 textbox (mode 3): planHudForSnapshot paints no label.
const CAPTION = { mode: 3, face: null };

function pureDecision() {
  const h = makeS05Host({ pack: 1, script: '25ff070e02', strings: [{ id: 7, text: 'Line' }] });
  Object.assign(h.c, { isChoiceSoftkeyPoint, INSPECT: false });
  loadFunctions(h.c, ['eventZoneTapDecision']);
  return h.c.eventZoneTapDecision;
}

function makeEventHost({ pack = 1, script = '25ff070e02' } = {}) {
  const h = makeS05Host({ pack, script, strings: [{ id: 7, text: 'Line' }] });
  const tickSkip = [];
  const advances = [];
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
    tickSkip,
    advances,
    tap(x, y) {
      const event = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
  };
}

function makeOpeningHost(pack = 1) {
  const h = makeS05TouchHost({ pack });
  const session = new GameSession({ mapsJson, spritesJson });
  session.startNewGame({ route: 0 });
  Object.assign(h.c, {
    session,
    lastSnap: session.snapshot(),
    lastGeometry: null,
    lastMapId: session.snapshot().mapId,
    isChoiceSoftkeyPoint,
  });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['isLeftSoftkeyPoint', 'eventZoneTapDecision', 'routeCanvasPointer']);
  let finger = 0;
  return {
    ...h,
    session,
    tap(x, y) {
      const ev = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, ev);
      h.c.pack1Gesture?.pointerUp(ev);
    },
  };
}

test('S06-01: the grown B259 zones are used only with a drawn button; the pre-B259 Pack-1 zones apply without it', () => {
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE_NO_BUTTON }, { x0: 198, x1: 237, y0: 383, y1: 397 },
    'Approved ROP1-B145 strict zone without the button');
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE_NO_BUTTON }, { x0: 190, x1: 238, y0: 383, y1: 398 },
    'Approved ROP1-B139 choice zone without the MENU button');

  // Drawn (default): every pixel of the grown box still skips.
  assert.equal(isSkipSoftkeyPoint(183, 385), true);
  assert.equal(isSkipSoftkeyPoint(239, 399), true);
  assert.equal(isChoiceSoftkeyPoint(183, 385), true);
  assert.equal(isChoiceSoftkeyPoint(239, 399), true);

  // Not drawn: the grown-only strip (x183..197, x238..239, y398..399) is
  // outside; the B145/B139 cores still hit.
  for (const [x, y] of [[183, 385], [190, 390], [239, 390], [200, 399], [238, 398]]) {
    assert.equal(isSkipSoftkeyPoint(x, y, { buttonDrawn: false }), false, `SKIP (${x},${y}) outside B145`);
  }
  for (const [x, y] of [[198, 383], [237, 397], [200, 390]]) {
    assert.equal(isSkipSoftkeyPoint(x, y, { buttonDrawn: false }), true, `SKIP (${x},${y}) inside B145`);
  }
  for (const [x, y] of [[183, 385], [189, 390], [239, 399], [190, 399]]) {
    assert.equal(isChoiceSoftkeyPoint(x, y, { buttonDrawn: false }), false, `MENU (${x},${y}) outside B139`);
  }
  for (const [x, y] of [[190, 390], [238, 398], [200, 390]]) {
    assert.equal(isChoiceSoftkeyPoint(x, y, { buttonDrawn: false }), true, `MENU (${x},${y}) inside B139`);
  }

  // Packs 2-6 ignore buttonDrawn and keep x198..238, y383..398.
  for (const pack of [2, 3]) {
    assert.equal(isSkipSoftkeyPoint(183, 385, { packId: pack, buttonDrawn: false }), false);
    assert.equal(isSkipSoftkeyPoint(238, 398, { packId: pack, buttonDrawn: false }), true);
    assert.equal(isChoiceSoftkeyPoint(183, 385, { packId: pack, buttonDrawn: false }), false);
    assert.equal(isChoiceSoftkeyPoint(238, 398, { packId: pack, buttonDrawn: false }), true);
  }
});

test('S06-01 pure: eventZoneTapDecision gates the grown zone on the painted SKIP button', () => {
  const decide = pureDecision();
  // Framed talk (button drawn): the grown zone applies.
  const framedSnap = { error: null, wait: 'dialogue', dialogue: FRAMED, skipping: false, queue: [{ id: 1 }] };
  for (const [x, y] of [[183, 385], [239, 399], [200, 390]]) {
    assert.equal(decide({ x, y }, framedSnap), 'start-skip', `framed (${x},${y}) starts SKIP`);
  }
  // Centred (opcode 34 mode 2) and caption (mode 3) text: no button drawn.
  for (const [name, dialogue] of [['centred', CENTRED], ['caption', CAPTION]]) {
    const snap = { error: null, wait: 'dialogue', dialogue, skipping: false, queue: [{ id: 1 }] };
    assert.equal(planHudForSnapshot(snap).textRight, null, `${name} paints no SKIP button`);
    for (const [x, y] of [[190, 390], [183, 399], [239, 390]]) {
      assert.equal(decide({ x, y }, snap), null, `${name} (${x},${y}) is ordinary OK`);
    }
    assert.equal(decide({ x: 200, y: 390 }, snap), 'start-skip', `${name} (200,390) is inside B145 and still skips`);
  }
  // Delay/camera/fade/image waits: no dialogue, no button.
  for (const wait of ['delay', 'camera', 'fade', 'image', 'animation']) {
    const snap = { error: null, wait, dialogue: null, skipping: false, queue: [{ id: 1 }] };
    assert.equal(planHudForSnapshot(snap).textRight, null, `${wait} paints no SKIP button`);
    for (const [x, y] of [[190, 390], [183, 399], [238, 398]]) {
      assert.equal(decide({ x, y }, snap), null, `${wait} (${x},${y}) is ordinary OK`);
    }
    assert.equal(decide({ x: 200, y: 390 }, snap), 'start-skip', `${wait} (200,390) still skips`);
  }
  // Popup without a framed textbox: the B145 zone decides; zone hits still dismiss.
  const popupSnap = { error: null, wait: 'popup', popup: { type: 2, id: 7 }, dialogue: null, skipping: false, queue: [{ id: 1 }] };
  assert.equal(decide({ x: 183, y: 385 }, popupSnap), null, 'popup (183,385) no longer dismisses through the grown zone');
  assert.equal(decide({ x: 200, y: 390 }, popupSnap), 'dismiss-popup', 'popup (200,390) still dismisses inside B145');
  const framedPopup = { ...popupSnap, dialogue: FRAMED };
  assert.equal(decide({ x: 183, y: 385 }, framedPopup), 'dismiss-popup', 'popup over framed text dismisses through the grown zone');
});

test('S06-01 production path: centred text (opcode 34 mode 2) tap at (183,399) advances instead of skipping', () => {
  const h = makeEventHost({ script: '22070e02' });
  assert.equal(h.session.snapshot().dialogue?.mode, 2, 'host sits in centred text');
  assert.equal(planHudForSnapshot(h.session.snapshot()).textRight, null, 'no SKIP button is painted');
  h.tap(183, 399);
  h.step();
  assert.equal(h.tickSkip[0], false, '(183,399) must not arm SKIP');
  assert.equal(h.session.skipping, false);
  assert.equal(h.advances.length, 1, '(183,399) falls through to the ordinary OK advance');
});

test('S06-01 production path: framed talk keeps the grown B259 zone', () => {
  for (const [x, y] of [[183, 385], [239, 399], [200, 390]]) {
    const h = makeEventHost({ script: '25ff070e02' });
    assert.equal(planHudForSnapshot(h.session.snapshot()).textRight, 'skip', 'the SKIP button is painted');
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], true, `framed tap at (${x},${y}) arms SKIP`);
    assert.equal(h.advances.length, 0, `framed tap at (${x},${y}) does not advance the dialogue`);
  }
});

test('S06-01 production path: map 105 opening delay tap at (190,390) cuts the delay instead of skipping', { skip: !HAVE_ASSETS && 'pack-1 assets not staged' }, () => {
  const h = makeOpeningHost(1);
  const snap = h.session.snapshot();
  assert.equal(snap.wait, 'delay', 'the shipped opening starts with a script delay');
  assert.equal(planHudForSnapshot(snap).textRight, null, 'no SKIP button is painted on the opening delay');
  h.tap(190, 390);
  h.step();
  assert.equal(h.session.skipping, false, '(190,390) cuts the delay as ordinary OK, never SKIP');
  assert.equal(h.session.effectSprite?.id, 1, 'the OK cut the opening delay');

  const inside = makeOpeningHost(1);
  inside.tap(200, 390);
  inside.step();
  assert.equal(inside.session.skipping, true, '(200,390) is inside the pre-B259 zone and still starts SKIP');
});
