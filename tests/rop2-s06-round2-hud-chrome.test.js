/** Pack-2 (검은방 2) round-2 HUD/chrome fixes: S06-01, S06-02, S06-03, S06-V01, S06-06.
 *
 * Native ground (scratch/apk/assets/guest/libroomofprey2.arm32):
 *  - GameFrame_drawUI @0x42b0c ldrb [_iSpaceFrm] for BOTH strip alphas
 *    (@0x42ba0 / @0x42c14: (-40*frm-1)&0xff), blits, then stores frm-1 once
 *    (@0x42c80 ldrb / 0x42c8c subgt / 0x42c90 strbgt). Its only callers are
 *    GameFrame_Render @0x4585c and MiniGame_Render @0x686f0, so the fade
 *    steps once per owner frame, not once per web repaint.
 *  - Cursor_doingOkKey @0x30dd4 stores 4 at 0x30e34 inside GameFrame_Render's
 *    Map_drawMap (@0x45858 -> Cursor_drawCursor @0x5f6e4), i.e. BEFORE the
 *    same frame's drawUI @0x4585c; that frame draws 95 and stores 3.
 *  - EventMgr_Render @0x3fb08: 0x3fb5c bl EventMgr_tickEvent, 0x3fb60 cmp
 *    r0,#0, 0x3fb64 beq 0x3fc98 — the frame that finishes the event draws
 *    nothing (no Map_drawMap, no drawUI).
 *  - GameMenu_Render @0x49918 = GameMenu_drawBack (0x47fd4; in-game arm
 *    Map_drawMap @0x48048 + tint @0x4807c), drawTitleIcon 0x47a9c,
 *    drawCancel 0x4738c. drawUI's xref has no GameMenu caller, and kind 3 of
 *    GameFrame_drawUIBack @0x44424 (the actor badge) is called only from
 *    GameFrame_Render @0x45874.
 *  - GameFrame_SetElementFunc @0x432f4 (reached by GameMenu_Close @0x4997c)
 *    re-arms the situation badge whenever _isSituOn != 0: 0x43320 ldrb,
 *    0x43328 beq, 0x4332c mov r0,#1, 0x43330 bl GameFrame_setSituDraw
 *    @0x43298, which stores slide=9/mode=1 while shown (0x432d0-0x432e4);
 *    the next checkSitu @0x4356c steps slide to 8 (@0x435b0).
 *  - NetMenu_Render @0x6b9e0 draws Cancel only in states 4 and 6 (call sites
 *    0x6bf84 and 0x6be18); states 5/7/8/20/23/24 branch back at 0x6bca0
 *    without it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import {
  ROP2_MENU_BOTTOM,
  describeRoP2MenuDraw,
  roP2MenuBandAudit,
  validateRoP2MenuAssets,
} from '../src/render/rop2/menu.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootPack2() {
  assert.ok(fs.existsSync(path.join(ASSETS, 'manifest.json')), 'assets2 must be staged (no silent skip)');
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, renderer };
}

function settle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

/* --------------------------------------------------------------- S06-01 */

test('S06-01: the strip fade steps once per owner frame and the event-return frame draws nothing', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  // The production host seam: EventMgr_Render @0x3fb64's no-draw frame.
  assert.equal(typeof boot.noteEventReturnFrame, 'function', 'boot exposes the event-return frame marker');
  boot.enterScene(0);
  settle(s);
  // An accepted hotspot OK: first-room pickup hotspot (event 1) dispatches,
  // then the host mirrors Cursor_doingOkKey's store (0x30e34) before the
  // slice's paint. The event owns that paint, so no strips are drawn on it.
  assert.equal(s.dispatchEvent(2, 1), true, 'first-room pickup event');
  boot.noteSpaceFlash();
  const frames = [];
  let returned = false;
  for (let n = 0; n < 400 && !returned; n += 1) {
    const busyAtHead = s.wait !== null || s.funcQueue.length > 0;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
    const endedHere = busyAtHead && s.wait === null && s.funcQueue.length === 0;
    boot.advanceRoomTick(); // one 50 ms slice = one MainFrame frame
    // Host: eventMgrBusyAtHead && returnedToIdle marks the EventMgr_Render
    // frame (0x3fb64) before the slice's repaints run.
    if (endedHere) boot.noteEventReturnFrame();
    const a = await boot.renderRoom();
    const b = await boot.renderRoom(); // the slice's second chained paint
    if (endedHere) {
      assert.equal(a.drawUI?.eventReturn, true, 'EventMgr_Render @0x3fc98: the finishing frame draws no strips');
      assert.equal(a.drawUI?.skipped, true);
      assert.equal(b.drawUI?.eventReturn, true, '... and neither does the slice\'s second repaint');
      assert.equal(boot.spaceFlashFrames(), 4, '... nor does it consume a fade step');
      frames.push(null);
      returned = true;
    } else if (a.drawUI) {
      assert.equal(b.drawUI.alpha255, a.drawUI.alpha255, 'a repaint of the same frame reuses the drawn alpha');
      frames.push(a.drawUI.alpha255);
    }
  }
  assert.equal(returned, true, 'the pickup event returns to idle');
  assert.deepEqual(frames, [null], 'no GameFrame frame draws the strips during the event; only the no-draw return frame');
  // The OK frame's drawUI drew 95 and stored 3 (the host's event paint does
  // not show the GameFrame chrome, but the counter steps), so the fade after
  // the event is 135,175,215,255 — one step per owner frame even though the
  // host paints every slice twice.
  const alphas = [];
  for (let n = 0; n < 5; n += 1) {
    boot.advanceRoomTick();
    const a = await boot.renderRoom();
    const b = await boot.renderRoom();
    assert.equal(b.drawUI.alpha255, a.drawUI.alpha255, 'the double paint does not burn a step');
    alphas.push(a.drawUI.alpha255);
  }
  assert.deepEqual(alphas, [135, 175, 215, 255, 255], 'the strips restore at the native rate (@0x42c8c)');
  assert.equal(boot.spaceFlashFrames(), 0);
});

/* ---------------------------------------------------------- S06-02/V01 */

test('S06-02/V01: the notebook underlay is the bare Map_drawMap room while open and restores GameFrame chrome on close', async () => {
  const { boot, renderer } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  // Force the item-use actor off the hero: GameFrame_drawUIBack kind 3 then
  // draws IMG_GUI child 11 + the actor name (0x444d0-0x44538).
  s.game.useDataChar = (s.game.heroChar + 1) & 0x7f;
  const full = await boot.renderRoom();
  assert.equal(full.drawUI?.skipped, false, 'the GameFrame owner paints drawUI');
  assert.ok(full.actorBadge, '... and the actor badge');
  assert.equal(full.hudBand?.owner, 'idle');
  const bare = await boot.renderRoom({ gameFrame: false });
  assert.equal(bare.drawUI, null, 'GameMenu_Render never calls drawUI @0x42b0c');
  assert.equal(bare.actorBadge, null, 'drawUIBack kind 3 has no GameMenu caller (@0x45874 only)');
  assert.equal(bare.situation, null);
  assert.equal(bare.hudBand?.owner, 'quickmenu-none', 'no GameFrame softkey band under the notebook');

  // Drive the real host renderRoP2MenuFrame + publishRoP2BandAudit from src/app.js:
  //  - Open notebook (GameMenu_Render @0x49918 -> GameMenu_drawBack @0x47fd4 ->
  //    Map_drawMap @0x48048 + tint @0x4807c): bare map underlay, no drawUI/badge.
  //  - Closed notebook return after key/touch close (GameMenu_Close @0x49940 ->
  //    GameFrame_SetElementFunc @0x432f4 at 0x4997c, next frame GameFrame_Render
  //    @0x45850 -> drawUI @0x4585c / drawGameBotUI @0x45860 / drawUIBack @0x45874):
  //    paints with full GameFrame chrome (drawUI non-null, hudBand.owner 'idle').
  const ast = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });
  let renderNode = null;
  let bandNode = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'renderRoP2MenuFrame') renderNode = node;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'publishRoP2BandAudit') bandNode = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  assert.ok(renderNode, 'renderRoP2MenuFrame function declaration found');
  assert.ok(bandNode, 'publishRoP2BandAudit function declaration found');

  const rop2Menu = createRoP2NativeMenu({
    getSnapshot: () => s.snapshot(),
    getRoster: () => boot.routeGameMenuCharRoster(true),
    getContent: () => boot.content,
  });
  const roomRenders = [];
  let closeDuringFirstRender = false;
  const canvas = { width: 240, height: 400, dataset: {} };
  const rawSandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math,
    rop2: {
      session: s,
      content: boot.content,
      routeGameMenuCharRoster: (inGame) => boot.routeGameMenuCharRoster(inGame),
      renderRoom: async (options) => {
        if (closeDuringFirstRender) {
          closeDuringFirstRender = false;
          rop2Menu.close();
        }
        const result = await boot.renderRoom(options);
        roomRenders.push({ options, result });
        return result;
      },
    },
    rop2Menu,
    rop2MenuOpt: null,
    rop2MenuSaveRunner: null,
    rop2MenuLastResolvedCell: null,
    rop2Host: { audio: { handle() {} } },
    ensureRoP2MenuArt: async () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
    describeRoP2MenuDraw,
    validateRoP2MenuAssets: () => {},
    paintRoP2Menu: () => ({ leaf: {}, text: [] }),
    roP2MenuBandAudit,
    syncRoP2MenuChrome() {},
    getSwitchKeyword: () => 0,
    getSwitchChar: () => 0,
    keywordSwitchEnabled: () => false,
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    rop2MenuOptValues: () => undefined,
    rop2MiniMapExtras: () => ({}),
    rop2ProfileSwitchOf: () => 0,
    roP2ProfilePortraitAction: () => 23,
    renderer,
    canvas,
    ROP2_MENU_BOTTOM,
  };
  const hostCtx = vm.createContext(rawSandbox);
  vm.runInContext(APP_SRC.slice(bandNode.start, bandNode.end), hostCtx);
  vm.runInContext(APP_SRC.slice(renderNode.start, renderNode.end), hostCtx);

  // 1) Open notebook: underlay is bare Map_drawMap (gameFrame: false), band owner 'menu'.
  rop2Menu.open();
  await vm.runInContext('renderRoP2MenuFrame()', hostCtx);
  assert.equal(roomRenders.length, 1, 'open notebook renders room once');
  assert.equal(roomRenders[0].options?.gameFrame, false, 'open notebook passes gameFrame:false');
  assert.equal(roomRenders[0].result.drawUI, null, 'open notebook underlay omits drawUI');
  assert.equal(roomRenders[0].result.actorBadge, null, 'open notebook underlay omits actor badge');
  assert.equal(JSON.parse(canvas.dataset.rop2Band).owner, 'menu', 'open notebook owns the HUD band');

  // 2) Key/touch close (app.js:23132 / 23496): menu is already closed when
  //    renderRoP2MenuFrame runs -> must paint with full GameFrame chrome, never a bare gap frame.
  roomRenders.length = 0;
  rop2Menu.key('CLR');
  assert.equal(rop2Menu.isOpen(), false, 'CLR closes the root notebook');
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: false })', hostCtx);
  assert.equal(roomRenders.length, 1, 'closed-menu return paints full room once without a bare pass');
  assert.notEqual(roomRenders[0].result.drawUI, null, 'closed-menu return paints drawUI (@0x4585c)');
  assert.equal(roomRenders[0].result.drawUI?.skipped, false, 'closed-menu drawUI is active');
  assert.ok(roomRenders[0].result.actorBadge, 'closed-menu return restores the actor badge (@0x45874)');
  assert.equal(roomRenders[0].result.hudBand?.owner, 'idle', 'closed-menu return restores GameFrame band (@0x45860)');
  assert.equal(JSON.parse(canvas.dataset.rop2Band)?.owner, 'idle', 'dataset band audit reflects GameFrame idle owner');

  // 3) Mid-await close: if the menu closes while the bare underlay await is in flight,
  //    renderRoP2MenuFrame repaints with full GameFrame chrome before returning.
  roomRenders.length = 0;
  rop2Menu.open();
  closeDuringFirstRender = true;
  await vm.runInContext('renderRoP2MenuFrame()', hostCtx);
  assert.equal(roomRenders.length, 2, 'mid-await close repaints over the bare underlay with full chrome');
  assert.equal(roomRenders[0].options?.gameFrame, false);
  assert.notEqual(roomRenders[1].result.drawUI, null, 'mid-await close final paint includes drawUI');
  assert.ok(roomRenders[1].result.actorBadge, 'mid-await close final paint includes actor badge');
  assert.equal(roomRenders[1].result.hudBand?.owner, 'idle', 'mid-await close final paint has idle band');
  assert.equal(JSON.parse(canvas.dataset.rop2Band)?.owner, 'idle', 'mid-await close publishes idle band audit');

  // Source wiring check on renderRoP2MenuFrame body.
  const body = APP_SRC.slice(renderNode.start, renderNode.end);
  assert.match(body, /rop2\.renderRoom\([^)]*\{ gameFrame: false \} : undefined\)/,
    'renderRoP2MenuFrame gates gameFrame:false on the open menu');
});

/* --------------------------------------------------------------- S06-03 */

test('S06-03: GameFrame_SetElementFunc re-arms the situation badge without a sampled frame', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  assert.equal(typeof boot.noteGameFrameSetElement, 'function', 'boot exposes the GameFrame_SetElementFunc rearm');
  boot.enterScene(19); // its entry function enables the room badge (op77 [29,1])
  settle(s);
  for (let i = 0; i < 12; i += 1) { s.tick(50); boot.advanceRoomTick(); boot.tickGameFrameSitu(); }
  assert.deepEqual(boot.situState(), { mode: 2, slide: 0, dots: 0, on: 1 }, 'the badge is fully shown');
  // GameFrame_SetElementFunc @0x43320-0x43330: _isSituOn != 0 -> setSituDraw(1)
  // -> slide=9/mode=1 (@0x432d0-0x432e4); the next checkSitu steps to 8.
  boot.noteGameFrameSetElement();
  assert.deepEqual(boot.situState(), { mode: 1, slide: 9, dots: 0, on: 1 }, 're-armed on the owner handoff');
  s.tick(50);
  boot.advanceRoomTick();
  boot.tickGameFrameSitu();
  assert.deepEqual(boot.situState(), { mode: 1, slide: 8, dots: 0, on: 1 }, 'the next Process draws the first slide step');
  // A hidden badge is not resurrected by the handoff (0x43328 beq): op77
  // value 0 clears _isSituOn, and SetElementFunc then draws nothing.
  s.effects.push({ type: 'situSwitch', value: 0 });
  boot.tickGameFrameSitu();
  assert.equal(boot.situState().on, 0, 'op77 clear hides the badge');
  boot.noteGameFrameSetElement();
  assert.deepEqual(boot.situState(), { mode: 0, slide: 9, dots: 0, on: 0 }, 'a hidden badge stays hidden');
  // Host wiring: the notebook close (GameMenu_Close @0x4997c) and the
  // QuickMenu return (QuickMenu_PassKey/Close @0x6f934/@0x6f990) run it.
  assert.match(APP_SRC, /onClose: \(\) => \{ rop2\.noteGameFrameSetElement\?\.\(\); syncRoP2MenuChrome\(\); \}/,
    'GameMenu_Close re-arms the badge');
  const qm = APP_SRC.slice(APP_SRC.indexOf('function rop2QmAfter('), APP_SRC.indexOf('async function rop2QmKey('));
  assert.match(qm, /rop2\.noteGameFrameSetElement\?\.\(\)/, 'QuickMenu_PassKey/Close re-arms the badge');
});

/* --------------------------------------------------------------- S06-06 */

test('S06-06: the net screens that natively omit Cancel validate without cancel ops', async () => {
  const content = readJson(path.join(ASSETS, 'content.json'));
  const menuFor = (netState) => ({
    open: true, overview: false, tab: 4, installed: 4, sub: null, anim: 0, notice: null,
    netmanage: { netState, cursor: 1 },
  });
  const snap = { gameFrameCount: 0, inventory: [] };
  for (const netState of [4, 6]) {
    const ops = describeRoP2MenuDraw(menuFor(netState), snap, content, { inGame: true });
    assert.equal(ops.suppressCancel, false, `NetMenu state ${netState} draws Cancel @0x6bf84/@0x6be18`);
    assert.equal(ops.draws.filter((d) => d.kind === 'cancel-band' || d.kind === 'cancel-label').length, 2);
  }
  for (const netState of [5, 7, 8, 20, 23, 24]) {
    const ops = describeRoP2MenuDraw(menuFor(netState), snap, content, { inGame: true });
    assert.equal(ops.suppressCancel, true, `NetMenu state ${netState} branches back at 0x6bca0 with no Cancel`);
    assert.equal(ops.draws.filter((d) => d.kind === 'cancel-band' || d.kind === 'cancel-label').length, 0);
    // Missing banks still fail closed (the popup frame/text need real art),
    // but the optional Cancel must not be reported as missing chrome.
    let message = '';
    try { validateRoP2MenuAssets(ops, { banks: {}, font: null }); } catch (error) { message = String(error.message); }
    assert.ok(message.length > 0, 'the validator still fails closed on missing art');
    assert.doesNotMatch(message, /cancel ops/, `state ${netState}: no cancel requirement`);
    let forced = '';
    try { validateRoP2MenuAssets({ ...ops, suppressCancel: false }, { banks: {}, font: null }); } catch (error) { forced = String(error.message); }
    assert.match(forced, /cancel ops/, 'the gate still requires Cancel when the owner draws it');
  }
});
