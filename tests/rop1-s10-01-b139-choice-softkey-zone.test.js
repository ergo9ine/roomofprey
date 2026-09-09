/**
 * Approved ROP1-B139 (S10-01, round 16): Pending-choice MENU CLR soft-key touch zone.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - MainFrame_isPointInZone 0x4db3c..0x4db74: inclusive on all four edges
 *   (zx <= px <= zx + w && zy <= py <= zy + h).
 * - MainFrame_checkPointSoftKey2 0x4db78..0x4dbc0: calls MainFrame_isPointInZone
 *   with (x = lcdG[0x44] - 0x2a, y = lcdG[0x48] - 0x11, w = 0x28, h = 0xf) =
 *   (198, 383, 40, 15) on 240x400 -> x 198..238, y 383..398.
 * - EventMgr_checkTouchPoint 0x35788:
 *   - When EventMgr_isSelectPopup (0x35534) != 0 and phase (+0x1e) == 9
 *     (0x357a8..0x357b0 -> 0x357f8): tests MainFrame_checkPointSoftKey2 (0x35810);
 *     on hit calls GMenuFrame_OnMsgGameMenu(1) (0x3b2b8 at 0x35820), otherwise
 *     falls through to EventMgr_checkTouchSelect (0x35670 at 0x35828).
 *   - When EventMgr_isSelectPopup == 0 (0x3579c -> 0x357bc, including choice
 *     phase 0 and non-select EventMgr waits): calls MainFrame_checkPointSoftKey
 *     (0x4dc1c) -> '#' (0x23 at 0x4dc74) -> EventMgr_KeyPressed (0x379ac..0x379c0)
 *     for SKIP, else sends OK (-5 at 0x357e4).
 * - EventMgr_drawTextFrame 0x36f14..0x36f2c / 0x36f7c:
 *   - When isSelectPopup != 0: calls GameFrame_drawGameRBack (0x3cac4), which
 *     draws the 57px alpha-150 backing (x 183..239) and MI_DrawImage(W-2, H-2,
 *     _imgGameUi, child 2, anchor 0x24) at 0x3cbbc. DM_CalcAnchor 0x31df8
 *     places the 48x9 MENU CLR raster at x 190..237, y 389..397.
 *   - When isSelectPopup == 0: calls GameFrame_drawGameSkip (0x3c9b4), drawing
 *     the 39x10 '# SKIP' child 5 raster at x 199..237, y 388..397.
 * - GameFrame_checkTouchPoint 0x3c700 (0x3c760 sub r7, r7, #0x32): the ordinary
 *   room MENU CLR zone also starts at x = W - 50 = 190.
 *
 * Approved ROP1-B139 (S10-01): widen ONLY the Pack-1 phase-9 choice soft-key
 * zone so x0 = 190 (x 190..238, y 383..398), matching the drawn MENU CLR left
 * edge; keep y383..398, right edge x238, SKIP phases (x 198..238), checkTouchSelect
 * fallthrough at x <= 189, Approved ROP1-B92 left strip, B136 menu zones, and
 * Packs 2-6 unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameSession } from '../src/game/vm.js';
import { useItemOn } from '../src/game/player-actions.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import {
  CHOICE_SOFTKEY_ZONE,
  choiceRequestFor,
  isChoiceSoftkeyPoint,
} from '../src/game/native-choice-host.js';
import {
  HUD_ANCHOR_RIGHT_BOTTOM,
  HUD_CHILD_DIMS,
  HUD_RIGHT_LABEL,
  HUD_SKIP_LABEL,
  hitTestHudBottom,
} from '../src/render/native-hud.js';
import { applyAnchor } from '../src/render/anchors.js';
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
const shippedImageDimensions = HAVE_ASSETS
  ? Object.fromEntries(mapsJson.maps.map(m => [m.imageId, { w: 275, h: 206 }]))
  : null;

function makeShippedM0F21Host() {
  const h = makeS05TouchHost({ choice: false, pack: 1 });
  const session = new GameSession({
    mapsJson,
    spritesJson,
    imageDimensions: shippedImageDimensions,
    clearCount: 1,
    profile: {
      format: 'roomofprey-profile-v1',
      version: 1,
      options: [5, 0, 0, 3, 0],
      endings: [2, 0, 0],
    },
  });
  session.startNewGame({ route: 1 });
  const drainToIdle = () => {
    for (let guard = 0; guard < 2000 && (session.wait !== null || session.funcQueue.length > 0); guard += 1) {
      if (session.wait === 'dialogue') {
        session.advanceDialogue();
      } else if (session.wait === 'popup') {
        session.dismissPopup();
      } else {
        session.didRender();
        session.tick();
      }
    }
    assert.equal(session.wait, null);
    assert.equal(session.funcQueue.length, 0);
  };
  drainToIdle();
  // Shipped map-0 route to M0F21: door event 2 -> box event 13 (cutter 13) -> use cutter on box event 13.
  assert.equal(session.inspect(2), true);
  drainToIdle();
  assert.equal(session.inspect(13), true);
  drainToIdle();
  assert.equal(useItemOn(session, 0, 13).dispatched, true);
  for (let guard = 0; guard < 500 && session.wait !== 'select'; guard += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.didRender();
      session.tick();
    }
  }
  assert.equal(session.wait, 'select');
  assert.deepEqual(session.snapshot().select.options.map(o => o.labelText), ['이건 꿈이다', '아니, 현실이다']);
  session.drainEffects();

  h.session = session;
  h.c.session = session;
  h.c.lastSnap = session.snapshot();
  h.c.choiceOwner = {
    session,
    id: session.select.id,
    controller: createNativeChoice(choiceRequestFor(session.snapshot())),
    pendingPoint: null,
  };
  let finger = 0;
  return {
    ...h,
    session,
    tap(x, y) {
      const event = pointer(++finger, x, y);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
    renderChoicePoint() {
      h.c.consumeNativeChoicePoint();
    },
  };
}

function makeEventHost({ pack = 1, script = '25ff070e02', strings = [{ id: 7, text: 'Line' }] } = {}) {
  const h = makeS05Host({ pack, script, strings });
  const tickSkip = [];
  const acks = [];
  const origTick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => {
    tickSkip.push(h.session.skipping);
    return origTick(...args);
  };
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
    tap(x, y = 390) {
      const event = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
  };
}

test('ROP1-B139 ELF + HUD art: MENU CLR covers x190..237 while APK softkey2 tested x198..238', { skip: !HAVE_ELF && 'guest binary not staged' }, () => {
  const bin = readFileSync(ELF_PATH);
  const u32 = va => bin.readUInt32LE(va);
  const blTarget = va => {
    const w = u32(va);
    assert.equal((w >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    return va + 8 + ((w << 8) >> 8) * 4;
  };
  // MainFrame_checkPointSoftKey2 0x4db78 -> MainFrame_isPointInZone(W-0x2a, H-0x11, 0x28, 0xf)
  assert.equal(u32(0x4db90), 0xe3a0c028, 'w = 0x28 (40) @0x4db90');
  assert.equal(u32(0x4dba0), 0xe2433011, 'y = H - 0x11 (383) @0x4dba0');
  assert.equal(u32(0x4dba4), 0xe3a0c00f, 'h = 0x0f (15) @0x4dba4');
  assert.equal(u32(0x4dba8), 0xe242202a, 'x = W - 0x2a (198) @0x4dba8');
  assert.equal(blTarget(0x4dbb0), 0x4db3c, 'bl MainFrame_isPointInZone @0x4dbb0');
  // EventMgr_checkTouchPoint 0x35788 phase-9 branch 0x357f8..0x35828
  assert.equal(blTarget(0x35810), 0x4db78, 'bl MainFrame_checkPointSoftKey2 @0x35810');
  assert.equal(blTarget(0x35820), 0x3b2b8, 'bl GMenuFrame_OnMsgGameMenu(1) @0x35820');
  assert.equal(blTarget(0x35828), 0x35670, 'bl EventMgr_checkTouchSelect @0x35828');
  // GameFrame_drawGameRBack 0x3cac4 draws child 2 at (W-2, H-2) anchor 0x24 -> x190..237, y389..397
  assert.equal(u32(0x3cbb0), 0xe3a0c024, 'anchor 0x24 @0x3cbb0');
  assert.equal(u32(0x3cbb4), 0xe3a03002, 'child 2 (MENU CLR) @0x3cbb4');
  // GameFrame_checkTouchPoint 0x3c700 ordinary room MENU CLR left edge = W - 0x32 = 190
  assert.equal(u32(0x3c760), 0xe2477032, 'ordinary room MENU CLR x0 = W - 0x32 (190) @0x3c760');

  const menuDims = HUD_CHILD_DIMS[HUD_RIGHT_LABEL.child];
  const [mx, my] = applyAnchor(HUD_RIGHT_LABEL.x, HUD_RIGHT_LABEL.y, menuDims.w, menuDims.h, HUD_ANCHOR_RIGHT_BOTTOM);
  assert.deepEqual({ x0: mx, x1: mx + menuDims.w - 1, y0: my, y1: my + menuDims.h - 1 }, {
    x0: 190, x1: 237, y0: 389, y1: 397,
  });
  const skipDims = HUD_CHILD_DIMS[HUD_SKIP_LABEL.child];
  const [sx, sy] = applyAnchor(HUD_SKIP_LABEL.x, HUD_SKIP_LABEL.y, skipDims.w, skipDims.h, HUD_ANCHOR_RIGHT_BOTTOM);
  assert.deepEqual({ x0: sx, x1: sx + skipDims.w - 1, y0: sy, y1: sy + skipDims.h - 1 }, {
    x0: 199, x1: 237, y0: 388, y1: 397,
  });
});

test('Approved ROP1-B259 (S06-01): taps on every pixel of the drawn 57x15 MENU button (x183..239, y383..399) during shipped M0F21 choice install the reference notebook', { skip: !HAVE_ASSETS && 'pack-1 assets not staged' }, () => {
  // Fresh shipped M0F21 hosts for the drawn button corners (183,385) and (239,399)
  // through routeCanvasPointer -> consumeNativeChoicePoint before checking constants.
  for (const [x, y] of [[183, 385], [239, 399]]) {
    const fresh = makeShippedM0F21Host();
    fresh.tap(x, y);
    assert.equal(fresh.menu.isOpen(), false, `(${x},${y}) waits for Render`);
    fresh.renderChoicePoint();
    // S10-01: the Render-owned install commits after this tick's choice
    // paint; the notebook itself composes from the next 50 ms tick.
    assert.equal(fresh.menu.isOpen(), false, `(${x},${y}) installs the notebook after the Render paint`);
    assert.deepEqual(fresh.c.choiceOwner.pendingMenuOpen && {
      tab: fresh.c.choiceOwner.pendingMenuOpen.tab,
      refMode: fresh.c.choiceOwner.pendingMenuOpen.refMode,
    }, { tab: 1, refMode: true }, `(${x},${y}) installs GMenuFrame_OnMsgGameMenu(1)`);
  }
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });

  // Sweep the drawn button's left columns x183..198 across top (383), middle (390),
  // bottom (399) and the old native corners, driving routeCanvasPointer -> consumeNativeChoicePoint.
  const probePoints = [];
  for (let x = 183; x <= 198; x += 1) {
    for (const y of [383, 390, 399]) probePoints.push([x, y]);
  }
  probePoints.push([218, 390], [237, 383], [237, 397], [238, 398], [239, 385], [239, 399]);

  const h = makeShippedM0F21Host();
  for (const [x, y] of probePoints) {
    h.c.choiceOwner.pendingMenuOpen = null;
    h.tap(x, y);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) waits for Render`);
    h.renderChoicePoint();
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) installs the notebook after the Render paint`);
    assert.equal(h.c.choiceOwner.pendingMenuOpen?.tab, 1, `(${x},${y}) installs tab 1 (GMenuFrame_OnMsgGameMenu(1))`);
    assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true, `(${x},${y}) enters restricted choiceRef mode`);
    assert.equal(h.session.select.selected, 0, `(${x},${y}) does not move choice selection`);
    assert.equal(h.session.select.confirmed, false, `(${x},${y}) does not confirm the choice`);
  }

  // Outside the drawn button: x<183, y<383, y>399, and the Approved
  // ROP1-B92 left strip do NOT install the notebook.
  for (const [x, y] of [
    [182, 383], [182, 390], [182, 397], [182, 399],
    [218, 382], [190, 382], [197, 382],
    [20, 390], [5, 395],
  ]) {
    h.c.choiceOwner.pendingMenuOpen = null;
    h.tap(x, y);
    h.renderChoicePoint();
    assert.equal(h.c.choiceOwner.pendingMenuOpen, null, `(${x},${y}) outside x183..239/y383..399 must not install the notebook`);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) outside x183..239/y383..399 must not open the notebook`);
    assert.equal(h.session.select.selected, 0);
    assert.equal(h.session.select.confirmed, false);
  }
});

test('Approved ROP1-B259 (S06-01): the drawn MENU button x183..239 wins before checkTouchSelect while x182 falls through to checkTouchSelect', () => {
  // Construct a tall 3-way op50 choice whose bottom row (x32..207) extends across y=383..398,
  // directly proving that x183..197 routes to GMenuFrame_OnMsgGameMenu(1) BEFORE row hit testing
  // while x182 falls through to EventMgr_checkTouchSelect (choiceTapRow).
  const multi = Array.from({ length: 10 }, (_, i) => `L${i}`).join(';');
  const hFor = () => {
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
      pointInRowInclusive: (px, py, row) => (
        px >= row.x && px <= row.x + row.w - 1 && py >= row.y && py <= row.y + row.h - 1
      ),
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
      tap(x, y) {
        c.routeCanvasPointer({ x, y }, pointer(++finger, x, y));
      },
      renderPoint() {
        c.consumeNativeChoicePoint();
      },
    };
  };

  const probe = hFor();
  const row2 = probe.c.choiceOwner.controller.snapshot().rows[2];
  assert.ok(row2.x <= 182 && row2.x + row2.w - 1 >= 197, 'row 2 spans x182..197');
  assert.ok(row2.y <= 390 && row2.y + row2.h - 1 >= 390, 'row 2 covers y=390');

  // x=183..197 at y=390 hits the drawn MENU button BEFORE checkTouchSelect.
  for (const x of [183, 190, 194, 197]) {
    const h = hFor();
    h.tap(x, 390);
    h.renderPoint();
    // S10-01: the Render-owned install paints after this tick's choice frame.
    assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true, `(${x},390) installs the reference notebook instead of hitting row 2`);
    assert.equal(h.menu.isOpen(), false, `(${x},390) composes the notebook from the next tick`);
    assert.equal(h.session.select.selected, 0);
    assert.equal(h.session.select.confirmed, false);
  }

  // x=182 at y=390 misses the drawn button and falls through to checkTouchSelect, selecting row 2.
  const fallthrough = hFor();
  fallthrough.tap(182, 390);
  fallthrough.renderPoint();
  assert.equal(fallthrough.c.choiceOwner.pendingMenuOpen ?? null, null, '(182,390) does not install the reference notebook');
  assert.equal(fallthrough.menu.isOpen(), false, '(182,390) does not open reference notebook');
  assert.equal(fallthrough.session.select.selected, 2, '(182,390) falls through to checkTouchSelect and selects row 2');
  assert.equal(fallthrough.session.select.confirmed, false);
});

test('Approved ROP1-B259 (S06-01): SKIP phases cover the drawn button x183..239/y383..399 in Pack 1 and Packs 2-6 keep x198..238/y383..398 unchanged', () => {
  // 1) Non-select dialogue + delay EventMgr waits: x<183, y<383 and the B92
  // left strip must NOT start skip; every drawn-button pixel x183..239/y383..399 starts skip.
  for (const [x, y] of [[182, 390], [190, 382], [182, 399], [20, 390]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], false, `dialogue tap at (${x},${y}) must not arm SKIP`);
    assert.equal(h.session.skipping, false);
  }
  for (const [x, y] of [[183, 385], [190, 390], [193, 390], [197, 390], [198, 383], [198, 390], [237, 397], [238, 398], [238, 397], [237, 398], [239, 399]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], true, `dialogue tap at (${x},${y}) still arms SKIP`);
  }

  // Pure eventZoneTapDecision check on popup + dialogue + Approved ROP1-B92 left strip:
  // S06-01 (round 25): the grown zone needs the painted button, so these
  // synthetic snaps carry the framed (mode 0) dialogue the host runs.
  const probeHost = makeEventHost({ pack: 1 });
  const dialogueSnap = { error: null, wait: 'dialogue', dialogue: { mode: 0, face: null }, skipping: false, queue: [{ id: 1 }] };
  const popupSnap = { error: null, wait: 'popup', popup: { type: 2, id: 1 }, dialogue: { mode: 0, face: null }, skipping: false, queue: [{ id: 1 }] };
  for (const x of [182]) {
    assert.equal(probeHost.c.eventZoneTapDecision({ x, y: 390 }, dialogueSnap), null);
    assert.equal(probeHost.c.eventZoneTapDecision({ x, y: 390 }, popupSnap), null);
  }
  for (const [x, y] of [[183, 385], [190, 390], [197, 390], [198, 390], [239, 399], [238, 398]]) {
    assert.equal(probeHost.c.eventZoneTapDecision({ x, y }, dialogueSnap), 'start-skip');
    assert.equal(probeHost.c.eventZoneTapDecision({ x, y }, popupSnap), 'dismiss-popup');
  }
  // S06-01 (round 25): with no framed textbox the pre-B259 B145 zone decides.
  const bareDialogueSnap = { error: null, wait: 'dialogue', dialogue: null, skipping: false, queue: [{ id: 1 }] };
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 183, y: 385 }, bareDialogueSnap), null, 'no button (183,385) is ordinary OK');
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 238, y: 398 }, bareDialogueSnap), null, 'no button (238,398) is outside B145');
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 200, y: 390 }, bareDialogueSnap), 'start-skip', 'no button (200,390) still skips inside B145');
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 198, y: 382 }, dialogueSnap), null);
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 20, y: 390 }, dialogueSnap), null, 'Approved ROP1-B92 left strip unchanged');

  // 2) Choice phase 0 (after 8 confirmation paints, isSelectPopup == 0 -> SKIP):
  // every drawn-button pixel arms skip; phases 8..1 consume without menu/skip.
  for (const x of [183, 190, 197]) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(x, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.session.skipping, true, `phase 0 tap at (${x},390) arms SKIP`);
  }
  {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(182, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.session.skipping, false, 'phase 0 tap at (182,390) stays outside SKIP');
  }
  {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(198, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.session.skipping, true, 'phase 0 tap at (198,390) still arms SKIP');
  }
  for (const phase of [8, 1]) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(190, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.session.skipping, false);
  }

  // 3) Packs 2-6 shared-host paths remain identical at x198..238.
  for (const pack of [2, 3, 4]) {
    const choiceMiss = makeS05TouchHost({ choice: true, pack });
    choiceMiss.tap(197, 390);
    assert.equal(choiceMiss.menu.isOpen(), false, `pack ${pack} choice (197,390) stays outside softkey`);
    const choiceHit = makeS05TouchHost({ choice: true, pack });
    choiceHit.tap(198, 390);
    assert.equal(choiceHit.menu.isOpen(), true, `pack ${pack} choice (198,390) still opens softkey`);

    const evtMiss = makeEventHost({ pack });
    evtMiss.tap(197, 390);
    assert.equal(evtMiss.session.skipping, false, `pack ${pack} event (197,390) stays outside skip`);
    const evtHit = makeEventHost({ pack });
    evtHit.tap(198, 390);
    assert.equal(evtHit.session.skipping, true, `pack ${pack} event (198,390) still starts skip`);
  }
});
