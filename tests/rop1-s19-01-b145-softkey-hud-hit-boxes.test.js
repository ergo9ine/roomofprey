/**
 * Approved ROP1-B145 (S19-01, round 17): Strict upper bounds on Pack-1 in-game
 * soft-key and room HUD touch zones (with Approved ROP1-B92 and ROP1-B139 on
 * the same strict rule).
 *
 * Native APK reference (libroomofprey1.arm32):
 * - MainFrame_isPointInLine 0x4db1c..0x4db38:
 *   `cmp r0, r1; movlt r0, #0; bxlt lr; add r1, r2, r1; cmp r1, r0; movlt r0, #0; movge r0, #1`
 *   accepts `start <= p <= start + len` (len + 1 positions, upper edge inclusive).
 * - MainFrame_isPointInZone 0x4db3c..0x4db74:
 *   `cmp r0, r2; cmpge r1, r3; blt miss; add r2, ip, r2; cmp r0, r2; bgt miss; add r3, r0, r3; cmp r3, r1; movge r0, #1`
 *   accepts `zx <= x <= zx + zw && zy <= y <= zy + zh` (both upper edges inclusive).
 * - MainFrame_checkPointSoftKey2 0x4db78..0x4dbc0:
 *   declares `(W - 0x2a, H - 0x11, 0x28, 0x0f)` = `(198, 383, 40, 15)` on 240x400.
 * - MainFrame_checkPointSoftKey1 0x4dbcc..0x4dc10:
 *   declares `(0, H - 0x11, 0x28, 0x0f)` = `(0, 383, 40, 15)` on 240x400.
 * - MainFrame_checkPointSoftKey 0x4dc1c..0x4dc88:
 *   dispatches `'#'` (0x23) on softKey2 hit else `'*'` (0x2a) on softKey1 hit.
 * - EventMgr_checkTouchPoint 0x35788..0x3582c:
 *   non-select (`isSelectPopup == 0`) calls MainFrame_checkPointSoftKey at 0x357d4
 *   else sends OK (`-5` at 0x357e4); select phase 9 (`[em + 0x1e] == 9`) calls
 *   MainFrame_checkPointSoftKey2 at 0x35810 -> GMenuFrame_OnMsgGameMenu(1) (0x3b2b8)
 *   else EventMgr_checkTouchSelect (0x35670).
 * - GameFrame_checkTouchPoint 0x3c700..0x3c964:
 *   bottom band `MainFrame_isPointInLine(y, H - 0x14, 0x14)` = `(380, 20)`;
 *   x zones `[68, 89, 110, 131, 152, 0, 190]` with lengths `20` (`'1'`, `'3'`,
 *   `'7'`, `'9'`, `'0'`), `40` (`'*'`), and `50` (`CLR` `-16`).
 *
 * Approved ROP1-B145 (S19-01): Pack 1 uses strict upper bounds (`x < x0 + w`,
 * `y < y0 + h`), giving left MAP / B92 strip `x0..39, y383..397` and
 * room HUD band `y380..399` with `star 0..39`, icons `68..87`, `89..108`,
 * `110..129`, `131..150`, `152..171`, `CLR 190..239`. Packs 2-6 stay unchanged.
 *
 * Approved ROP1-B259 (S06-01): the drawn SKIP/MENU button is the 57x15
 * rounded backing at x183..239, y385..399 (GameFrame_drawGameSkip 0x3c9b4 /
 * GameFrame_drawGameRBack 0x3cac4, corner tables 0x6e46c/0x6e480). For those
 * two right-softkey zones Pack 1 now uses the drawn-button rule: x183..239,
 * y383..399 (the button plus the APK's two extra rows), superseding B145's
 * strict upper bounds and B139's x190 widening for them only. Every other
 * B145 zone above keeps its strict bounds.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameSession } from '../src/game/vm.js';
import { createNativeChoice, pointInRowInclusive } from '../src/ui/native-choice.js';
import {
  CHOICE_SOFTKEY_ZONE,
  SKIP_SOFTKEY_ZONE,
  choiceRequestFor,
  isChoiceSoftkeyPoint,
  isSkipSoftkeyPoint,
} from '../src/game/native-choice-host.js';
import {
  HUD_HIT_RANGES,
  HUD_TOUCH_Y0,
  HUD_TOUCH_Y1,
  ROP2_HUD_DESCRIPTOR,
  ROP2_HUD_EVENT_ZONES,
  hitTestHudBottom,
} from '../src/render/native-hud.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { loadExpressions, loadFunctions, pointer } from './helpers/host-input-source.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ELF_PATH = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const MAPS_PATH = resolve(ROOT, 'public/assets/maps.json');
const SPRITES_PATH = resolve(ROOT, 'public/assets/sprites.json');
const HAVE_ELF = existsSync(ELF_PATH);
const HAVE_ASSETS = existsSync(MAPS_PATH) && existsSync(SPRITES_PATH);

const mapsJson = HAVE_ASSETS ? JSON.parse(readFileSync(MAPS_PATH, 'utf8')) : null;
const spritesJson = HAVE_ASSETS ? JSON.parse(readFileSync(SPRITES_PATH, 'utf8')) : null;

function makeOpeningHost(pack = 1) {
  const h = makeS05TouchHost({ pack });
  const session = new GameSession({ mapsJson, spritesJson });
  session.startNewGame({ route: 0 });
  session.gamePack = { ...session.gamePack, id: pack };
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

function makeEventHost({ pack = 1, script = '25ff070e02', strings = [{ id: 7, text: 'Line' }] } = {}) {
  const h = makeS05Host({ pack, script, strings });
  const tickSkip = [];
  const acks = [];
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
    dismissPopupOfType: type => acks.push(type),
    advanceInput: () => {
      advances.push(true);
      return origAdvance?.();
    },
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
    dialogueLayout: () => null,
  });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['routeCanvasPointer', 'eventZoneTapDecision', 'isLeftSoftkeyPoint']);
  let finger = 0;
  return {
    ...h,
    tickSkip,
    acks,
    advances,
    tap(x, y) {
      const event = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
  };
}

function makeIdleHudHost(pack = 1) {
  const h = makeS05Host({ w: 275, h: 206, pack });
  const hudActions = [];
  const worldMoves = [];
  const origTouchMoveTo = h.session.touchMoveTo.bind(h.session);
  h.session.touchMoveTo = (x, y, opts) => {
    worldMoves.push({ x, y, axis: opts?.axis ?? null });
    return origTouchMoveTo(x, y, opts);
  };
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {},
    backGestureInstalled: false,
    backGestureScreen: null,
    isFrameErrorVisible: () => false,
    eventZoneTapDecision: () => null,
    hitTestHudBottom,
    viewportGeometry,
    isChoiceSoftkeyPoint,
    pointInRowInclusive,
    INSPECT: false,
    runAction: (_label, run) => run(h.c.request),
  });
  loadFunctions(h.c, [
    'routeCanvasPointer',
    'queueNativeWorldPoint',
    'consumeNativeWorldPoint',
    'choiceOwnerLive',
  ]);
  h.c.dispatchHudAction = action => hudActions.push(action);
  let finger = 0;
  return {
    ...h,
    hudActions,
    worldMoves,
    tapAndRender(x, y) {
      const ev = pointer(++finger, x, y);
      h.c.routeCanvasPointer({ x, y }, ev);
      if (pack === 1) h.c.consumeNativeWorldPoint();
    },
  };
}

test('ROP1-B145 ELF proof: MainFrame_isPointInLine/isPointInZone upper bounds and declared soft-key/HUD sizes', { skip: !HAVE_ELF && 'guest binary not staged' }, () => {
  const bin = readFileSync(ELF_PATH);
  const u32 = va => bin.readUInt32LE(va);
  // MainFrame_isPointInLine 0x4db1c: add r1, r2, r1; cmp r1, r0; movlt r0, #0; movge r0, #1
  assert.equal(u32(0x4db28), 0xe0821001, 'add r1, r2, r1 @0x4db28');
  assert.equal(u32(0x4db2c), 0xe1510000, 'cmp r1, r0 @0x4db2c');
  assert.equal(u32(0x4db34), 0xa3a00001, 'movge r0, #1 (inclusive start+len) @0x4db34');
  // MainFrame_isPointInZone 0x4db3c: add r2, ip, r2; cmp r0, r2; bgt; add r3, r0, r3; cmp r3, r1; movlt #0; movge #1
  assert.equal(u32(0x4db50), 0xe1500002, 'cmp r0, r2 @0x4db50');
  assert.equal(u32(0x4db54), 0xca000005, 'bgt miss (inclusive x+w) @0x4db54');
  assert.equal(u32(0x4db68), 0xa3a00001, 'movge r0, #1 (inclusive y+h) @0x4db68');
  // MainFrame_checkPointSoftKey2 0x4db78: (W-0x2a, H-0x11, 0x28, 0x0f) = (198, 383, 40, 15)
  assert.equal(u32(0x4db90), 0xe3a0c028, 'softKey2 w = 40 @0x4db90');
  assert.equal(u32(0x4dba0), 0xe2433011, 'softKey2 y = H - 17 (383) @0x4dba0');
  assert.equal(u32(0x4dba4), 0xe3a0c00f, 'softKey2 h = 15 @0x4dba4');
  assert.equal(u32(0x4dba8), 0xe242202a, 'softKey2 x = W - 42 (198) @0x4dba8');
  // MainFrame_checkPointSoftKey1 0x4dbcc: (0, H-0x11, 0x28, 0x0f) = (0, 383, 40, 15)
  assert.equal(u32(0x4dbe4), 0xe3a0e028, 'softKey1 w = 40 @0x4dbe4');
  assert.equal(u32(0x4dbec), 0xe3a02000, 'softKey1 x = 0 @0x4dbec');
  assert.equal(u32(0x4dbf4), 0xe2433011, 'softKey1 y = H - 17 (383) @0x4dbf4');
  assert.equal(u32(0x4dbf8), 0xe3a0e00f, 'softKey1 h = 15 @0x4dbf8');
  // GameFrame_checkTouchPoint 0x3c700: band (H-0x14, 0x14) = (380, 20), icon len 0x14 (20), CLR len 0x32 (50), star len 0x28 (40)
  assert.equal(u32(0x3c7b0), 0xe3a02014, 'HUD band len = 20 @0x3c7b0');
  assert.equal(u32(0x3c7b8), 0xe2411014, 'HUD band y0 = H - 20 (380) @0x3c7b8');
  assert.equal(u32(0x3c7f4), 0xe3a02032, 'HUD CLR len = 50 @0x3c7f4');
  assert.equal(u32(0x3c880), 0xe3a02028, 'HUD star len = 40 @0x3c880');
});

test('Approved ROP1-B259 (S06-01): SKIP soft key covers the drawn box x183..239, y383..399; x182/y382 fall through to OK while (183,385), (238,398) and (239,399) start SKIP', () => {
  // Non-select dialogue EventMgr wait: outside the drawn button the ordinary
  // OK path still runs.
  for (const [x, y] of [[182, 398], [183, 382], [198, 382], [182, 383], [239, 382], [182, 399]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], false, `(${x},${y}) must NOT arm SKIP in Pack 1`);
    assert.equal(h.session.skipping, false);
    assert.equal(h.advances.length, 1, `(${x},${y}) falls through to ordinary OK advanceInput`);
  }
  for (const [x, y] of [[183, 385], [183, 399], [239, 385], [239, 399], [238, 398], [198, 383], [237, 397]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], true, `(${x},${y}) inside the drawn SKIP button must arm SKIP`);
    assert.equal(h.advances.length, 0);
  }
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });

  // Shipped opening sequence (Surface S19): a tap outside the button (182,398)
  // cuts the initial delay as OK, while the drawn button corners start SKIP.
  // S06-01 (round 25): the opening phase is a script delay with no painted
  // button, so the grown B259 zone no longer applies there: the old button
  // corners (183,385), (238,398) and (239,399) now fall outside the pre-B259
  // B145 zone (x198..237, y383..397) and cut the delay as ordinary OK, while
  // (200,390) stays inside B145 and still starts SKIP.
  if (HAVE_ASSETS) {
    for (const [x, y] of [[182, 398], [183, 382], [183, 385], [238, 398], [239, 399]]) {
      const h = makeOpeningHost(1);
      h.tap(x, y);
      h.step();
      assert.equal(h.session.skipping, false, `opening tap at (${x},${y}) must not start SKIP`);
      assert.equal(h.session.effectSprite?.id, 1, `opening tap at (${x},${y}) falls through to OK`);
    }
    for (const [x, y] of [[200, 390]]) {
      const skipHit = makeOpeningHost(1);
      skipHit.tap(x, y);
      skipHit.step();
      assert.equal(skipHit.session.skipping, true, `opening tap at (${x},${y}) inside B145 still starts SKIP`);
    }
  }

  // Choice phase 0 (isSelectPopup == 0): the drawn-button SKIP zone applies to consumeNativeChoicePoint too.
  for (const [x, y, expected] of [
    [238, 398, true],
    [237, 398, true],
    [238, 397, true],
    [237, 397, true],
    [198, 383, true],
    [183, 385, true],
    [239, 399, true],
    [182, 398, false],
    [183, 382, false],
  ]) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(x, y);
    h.renderPoint();
    assert.equal(h.session.skipping, expected, `choice phase 0 tap at (${x},${y})`);
  }
});

test('Approved ROP1-B145 (S19-01) + ROP1-B92: left MAP soft key uses strict 40x15 (x0..39, y383..397); (40,390) misses while (39,397) hits, and events fall through to OK', () => {
  const probe = makeEventHost({ pack: 1 });
  assert.equal(probe.c.isLeftSoftkeyPoint(0, 383), true);
  assert.equal(probe.c.isLeftSoftkeyPoint(39, 397), true);
  assert.equal(probe.c.isLeftSoftkeyPoint(40, 390), false, '(40,390) no longer hits left soft key');
  assert.equal(probe.c.isLeftSoftkeyPoint(40, 398), false);
  assert.equal(probe.c.isLeftSoftkeyPoint(39, 398), false);
  assert.equal(probe.c.isLeftSoftkeyPoint(0, 398), false);
  assert.deepEqual({ ...probe.c.LEFT_SOFTKEY_ZONE }, { x0: 0, x1: 39, y0: 383, y1: 397 });

  // Approved ROP1-B92: both inside [0,40) x [383,398) and outside (40,390) / (40,398) fall through to OK during events.
  for (const [x, y] of [[0, 383], [39, 397], [40, 390], [40, 398], [39, 398]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.session.skipping, false);
    assert.equal(h.advances.length, 1, `event tap at (${x},${y}) falls through to OK`);
  }
});

test('Approved ROP1-B259 (S06-01): Pack-1 phase-9 choice MENU zone is the drawn button x183..239, y383..399', () => {
  // Tall 3-way choice whose bottom row spans x32..207 across y=383..398:
  // every pixel of the drawn box (183..239 x 383..399) opens
  // GMenuFrame_OnMsgGameMenu(1); (182,398) is outside the button and falls
  // through to EventMgr_checkTouchSelect (selecting row 2).
  const multi = Array.from({ length: 10 }, (_, i) => `L${i}`).join(';');
  const makeTallChoiceHost = () => {
    const base = makeS05Host({
      w: 275,
      h: 206,
      pack: 1,
      script: '320708090a030405',
      strings: [
        { id: 7, text: 'Choose' },
        { id: 8, text: multi },
        { id: 9, text: multi },
        { id: 10, text: multi },
      ],
    });
    const { c, session } = base;
    Object.assign(c, {
      nativeTitleReturnOwnsInput: () => false,
      noteGameTouchForGhostClick() {},
      backGestureInstalled: false,
      backGestureScreen: null,
      isFrameErrorVisible: () => false,
      eventZoneTapDecision: () => null,
      hitTestHudBottom,
      isChoiceSoftkeyPoint,
      pointInRowInclusive,
      INSPECT: false,
      runAction: (_label, run) => run(c.request),
      choiceOwner: {
        session,
        id: session.select.id,
        controller: createNativeChoice(choiceRequestFor(session.snapshot())),
        pendingPoint: null,
      },
    });
    loadFunctions(c, [
      'routeCanvasPointer', 'queueNativeChoicePoint', 'consumeNativeChoicePoint',
      'choiceOwnerLive', 'choiceTapRow', 'choiceConfirmRow',
    ]);
    let finger = 0;
    return {
      ...base,
      tapAndRender(x, y) {
        c.routeCanvasPointer({ x, y }, pointer(++finger, x, y));
        c.consumeNativeChoicePoint();
      },
    };
  };

  for (const [x, y] of [[183, 385], [190, 383], [197, 397], [198, 383], [237, 397], [239, 399]]) {
    const h = makeTallChoiceHost();
    h.tapAndRender(x, y);
    // S10-01: the Render-owned install commits after this tick's choice
    // paint; the notebook composes on the next 50 ms tick.
    assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true, `(${x},${y}) installs the choice reference notebook`);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) composes the notebook from the next tick`);
    assert.equal(h.session.select.selected, 0);
  }

  const rowFallthrough = makeTallChoiceHost();
  const row2 = rowFallthrough.c.choiceOwner.controller.snapshot().rows[2];
  assert.ok(row2.y <= 398 && row2.y + row2.h - 1 >= 398, 'row 2 covers y=398');
  rowFallthrough.tapAndRender(182, 398);
  assert.equal(rowFallthrough.c.choiceOwner.pendingMenuOpen ?? null, null, '(182,398) misses the drawn MENU button');
  assert.equal(rowFallthrough.menu.isOpen(), false, '(182,398) misses the drawn MENU button');
  assert.equal(rowFallthrough.session.select.selected, 2, '(182,398) falls through to checkTouchSelect on row 2');

  for (const [x, y] of [[182, 383], [182, 397], [198, 382], [239, 382], [20, 390], [5, 395]]) {
    const h = makeTallChoiceHost();
    h.tapAndRender(x, y);
    assert.equal(h.c.choiceOwner.pendingMenuOpen ?? null, null, `(${x},${y}) misses the drawn MENU button`);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) misses the drawn MENU button`);
  }
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
});

test('Approved ROP1-B145 (S19-01): room HUD uses strict upper bounds (band y380..399; star 0..39; icons 68..87, 89..108, 110..129, 131..150, 152..171; CLR 190..239)', () => {
  // Right edges of star, the 5 shortcut icons (88, 109, 130, 151, 172), and CLR (240)
  // are consumed in-band gaps in Pack 1: neither HUD action nor world cursor runs.
  for (const x of [40, 88, 109, 130, 151, 172, 240]) {
    const h = makeIdleHudHost(1);
    h.tapAndRender(x, 390);
    assert.deepEqual(h.hudActions, [], `x=${x}, y=390 must not dispatch left HUD icon`);
    assert.deepEqual(h.worldMoves, [], `x=${x}, y=390 stays consumed in HUD band`);
  }

  // Declared inclusive interior edges (39, 87, 108, 129, 150, 171, 239 at y=380 and y=399) still dispatch.
  const expectedHits = [
    [39, 397, 'minimap'],
    [39, 399, 'minimap'],
    [87, 399, 'cursor-reset'],
    [108, 399, 'cycle-item'],
    [129, 399, 'chars'],
    [150, 399, 'keywords'],
    [171, 399, 'quicksave'],
    [239, 380, 'notebook'],
    [239, 399, 'notebook'],
  ];
  for (const [x, y, action] of expectedHits) {
    const h = makeIdleHudHost(1);
    h.tapAndRender(x, y);
    assert.deepEqual(h.hudActions, [action], `(${x},${y}) dispatches ${action}`);
  }

  // Band y=400 and y=379 are outside the HUD band.
  assert.equal(hitTestHudBottom(120, 379), null);
  assert.equal(hitTestHudBottom(120, 400), null);
  const y400Host = makeIdleHudHost(1);
  y400Host.tapAndRender(120, 400);
  assert.deepEqual(y400Host.hudActions, [], '(120,400) is outside HUD band y380..399');

  assert.equal(HUD_TOUCH_Y0, 380);
  assert.equal(HUD_TOUCH_Y1, 399);
  assert.deepEqual(HUD_HIT_RANGES.map(r => [r.x0, r.x1, r.action]), [
    [0, 39, 'minimap'],
    [68, 87, 'cursor-reset'],
    [89, 108, 'cycle-item'],
    [110, 129, 'chars'],
    [131, 150, 'keywords'],
    [152, 171, 'quicksave'],
    [190, 239, 'notebook'],
  ]);
});

test('Approved ROP1-B145 (S19-01): Packs 2-6 keep inclusive soft-key and HUD bounds unchanged', () => {
  // RoP2 dedicated HUD descriptors keep their inclusive APK bounds.
  assert.deepEqual(ROP2_HUD_EVENT_ZONES, {
    right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    left: { x0: 0, x1: 40, y0: 383, y1: 398 },
  });
  assert.deepEqual(hitTestHudBottom(238, 398, ROP2_HUD_DESCRIPTOR), { key: 'CLR', action: 'notebook' });

  // Shared-host Pack 2-6 paths keep (238,398) and HUD inclusive right edges unchanged.
  for (const pack of [2, 3, 4, 5, 6]) {
    assert.equal(isSkipSoftkeyPoint(238, 398, { packId: pack }), true);
    assert.equal(isChoiceSoftkeyPoint(238, 398, { skip: true, packId: pack }), true);

    const evt = makeEventHost({ pack });
    evt.tap(238, 398);
    assert.equal(evt.session.skipping, true, `pack ${pack} event (238,398) still starts SKIP`);

    const choice = makeS05TouchHost({ choice: true, pack });
    choice.tap(238, 398);
    assert.equal(choice.menu.isOpen(), true, `pack ${pack} choice (238,398) still opens softkey`);

    const hud = makeIdleHudHost(pack);
    hud.tapAndRender(88, 390);
    assert.deepEqual(hud.hudActions, ['cursor-reset'], `pack ${pack} shared-host HUD keeps x=88`);
  }
});
