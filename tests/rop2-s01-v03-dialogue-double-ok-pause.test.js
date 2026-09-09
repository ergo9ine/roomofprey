/** S01-V03 — Two OK keys inside one frame skip a dialogue pause stop.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_keyPressedInTextBox @0x3d1f8:
 *       * +0x78 > 0 dwell lock (@0x3d20c-0x3d218) -> return;
 *       * _iPauseState == 1 (@0x3d21c-0x3d22c) -> EventMgr_PauseText(0) @0x3d284;
 *       * EventMgr_isProceedTalk @0x39598 (+0x88 < +0x8c, @0x3d230-0x3d238) ->
 *         +0x88 := +0x8c (@0x3d270-0x3d274) and return;
 *       * else page/close (@0x3d23c-0x3d28c).
 *     Nothing in EventMgr_keyPressedInTextBox inspects the string or sets
 *     _iPauseState (@0xa18bb) to 1.
 *   - EventMgr_PauseText @0x3981c: the r0 != 0 arm (@0x3982c-0x39844, state := 1)
 *     is called ONLY from the glyph drawers HF_DrawTextAnchorH2 @0x55de4 and
 *     HF_DrawItemTextAnchorH2 @0x550a8 when drawing [pageStart, pageStart+cursor)
 *     on a render frame.
 *   - EventMgr_KeyPressed @0x3d29c: OK on a talk state tail-calls
 *     EventMgr_keyPressedInTextBox (@0x3d3e0-0x3d3e8, @0x3d468) immediately per
 *     key event, so a second OK before the next EventMgr_Render sees
 *     _iPauseState still != 1 and takes the page/close arm.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';
import { createRoP2Boot, rop2DialoguePageView } from '../src/game/rop2/boot.js';
import { setSwitchEvent } from '../src/game/state.js';
import { rop2TextBoxWrapWidth } from '../src/render/rop2/text.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const APP_AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function sliceFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, `missing function ${name} in src/app.js`);
  return APP_SOURCE.slice(found.start, found.end);
}

function slicePack2KeydownHandler() {
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (
      node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
    ) {
      handlers.push(APP_SOURCE.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  const found = handlers.find((code) => code.includes('rop2AdvanceDialogueTap'));
  assert.ok(found, 'pack-2 keydown handler not found in src/app.js');
  return found;
}

async function bootAtSceneText(sceneId, setupAndDispatch, targetTextId) {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });
  const s = boot.session;
  boot.enterScene(sceneId);
  for (let n = 0; n < 2000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await boot.renderRoom({ gameFrame: true });
  setupAndDispatch(s);
  for (let n = 0; n < 400; n += 1) {
    if (s.wait === 'dialogue' && s.dialogue?.textId === targetTextId) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue?.textId, targetTextId);
  return { boot, s };
}

function makeHostInputHarness(boot) {
  const keyFnBody = sliceFunction('rop2DialogueKey');
  const syncBody = sliceFunction('syncRoP2DialoguePaging');
  const tapBody = sliceFunction('rop2AdvanceDialogueTap');
  const keydownCode = slicePack2KeydownHandler();
  const canvas = { width: 240, height: 400, dataset: {} };
  const scope = {
    gate: { isCurrent: () => true },
    token: 's01-v03',
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    rop2Host: {
      audio: { noteGesture() {} },
      gameover: { handleKey: () => 'none' },
      credits: { handleKey: () => 'none' },
      select: { handleKey: () => 'none' },
      acquisition: { handleKey: () => 'none' },
    },
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2NativeKeyForBrowserKey,
    rop2MovieSkipArm: async () => 'none',
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2KeyIntent,
    rop2KeyLatch: { code: -1 },
    rop2GameFrameOwnsKeys: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    rop2Status: () => {},
    rop2RepaintAfterTap: async () => boot.session.snapshot(),
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2PrevWait: 'dialogue',
    rop2: boot,
    canvas,
  };
  const wired = new Function('scope', `with (scope) {
${keyFnBody}
${syncBody}
${tapBody}
const keydown = ${keydownCode};
return { advanceTap: rop2AdvanceDialogueTap, keydown };
}`)(scope);
  const pressOkKey = ({ repeat = false } = {}) => {
    let prevented = false;
    wired.keydown({
      key: 'Enter',
      repeat,
      target: null,
      preventDefault() { prevented = true; },
      stopPropagation() {},
    });
    return { prevented, softkeyTap: canvas.dataset.rop2SoftkeyTap, dialogueKey: canvas.dataset.rop2DialogueKey };
  };
  return { ...wired, pressOkKey, canvas };
}

test('S01-V03: guest ELF words prove EventMgr_keyPressedInTextBox never calls EventMgr_PauseText(1)', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const word = (addr) => BIN.readUInt32LE(addr);
  // EventMgr_keyPressedInTextBox @0x3d1f8:
  //   0x3d228: cmp r3, #1 (_iPauseState == 1)
  //   0x3d270: ldr r3, [r4, #0x8c]; 0x3d274: str r3, [r4, #0x88] (+0x88 := +0x8c)
  //   0x3d278: pop {r4, r5, r6, pc} (returns immediately without calling PauseText(1))
  //   0x3d27c: mov r0, #0; pop {r4, r5, r6, lr}; b EventMgr_PauseText @0x3981c
  assert.equal(word(0x3d228), 0xe3530001, '0x3d228: cmp r3,#1');
  assert.equal(word(0x3d270), 0xe594308c, '0x3d270: ldr r3,[r4,#0x8c]');
  assert.equal(word(0x3d274), 0xe5843088, '0x3d274: str r3,[r4,#0x88]');
  assert.equal(word(0x3d278), 0xe8bd8070, '0x3d278: pop {r4, r5, r6, pc}');
  assert.equal(word(0x3d27c), 0xe3a00000, '0x3d27c: mov r0,#0');
  assert.equal(word(0x3d284), 0xeafff164, '0x3d284: b 0x3981c <EventMgr_PauseText>');
  // HF_DrawTextAnchorH2 @0x55de0: mov r0,#1; bl 0x3981c <EventMgr_PauseText>
  assert.equal(word(0x55de0), 0xe3a00001, '0x55de0: mov r0,#1');
  assert.equal(word(0x55de4), 0xebff8e8c, '0x55de4: bl 0x3981c <EventMgr_PauseText>');
});

test('S01-V03: shipped scene 48 f11 op38 text 23 — two OK keys in one frame skip the pause and close; one OK per frame pauses', async () => {
  // Reach scene 48 condition 8 branch 0 (use item 65 on zone 8 -> function 11 -> op38 text 23).
  const reachText23 = () => bootAtSceneText(48, (s) => {
    s.game.useData[0] = 65;
    s.setItemCursor(65);
    assert.equal(s.dispatchEvent(2, 8), true);
  }, 23);

  // Schedule A: two OK keys inside one 50 ms frame while typing before '`'.
  {
    const { boot, s } = await reachText23();
    await boot.primeFrameArt();
    assert.equal(boot.dialogueInputBlocked(), false);
    const host = makeHostInputHarness(boot);

    boot.advanceRoomTick(); // creation frame sync (cursor = 0)
    boot.advanceRoomTick(); // first typing tick: 2 glyphs typed, before '`'
    const beforeKeys = boot.dialogueRevealState();
    assert.equal(beforeKeys.armed, true);
    assert.equal(beforeKeys.pauseState, 0);
    assert.ok(beforeKeys.typed > 0 && beforeKeys.typed < beforeKeys.pageLen);

    // OK #1 reveals the whole page; _iPauseState remains 0 because no frame draw ran yet.
    const k1 = host.pressOkKey({ repeat: false });
    assert.equal(k1.dialogueKey, 'reveal');
    const afterOk1 = boot.dialogueRevealState();
    assert.equal(afterOk1.typed, afterOk1.pageLen);
    assert.equal(afterOk1.pauseState, 0, 'OK #1 must not arm pauseState at key time');
    assert.equal(afterOk1.pauseSkip, 0);

    // OK #2 (auto-repeat in the same frame before next advanceRoomTick) sees pauseState == 0 and closes.
    const k2 = host.pressOkKey({ repeat: true });
    assert.equal(k2.dialogueKey, 'close');
    // Scheduled VM frame continues past text 23 to text 24.
    s.tick(50);
    assert.equal(s.dialogue?.textId, 24);
  }

  // Schedule B: one OK per 50 ms frame still arms the pause on the intervening frame draw.
  {
    const { boot, s } = await reachText23();
    await boot.primeFrameArt();
    const host = makeHostInputHarness(boot);

    boot.advanceRoomTick(); // creation frame
    boot.advanceRoomTick(); // first typing tick
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    assert.equal(boot.dialogueRevealState().pauseState, 0);

    // Next 50 ms frame runs rop2TextBoxTick -> observeDraw (HF_DrawTextAnchorH2 @0x55de4), arming pauseState = 1.
    boot.advanceRoomTick();
    assert.equal(boot.dialogueRevealState().pauseState, 1, 'next frame draw arms pauseState = 1');

    // OK on the following frame unpauses instead of closing.
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'unpause');
    assert.equal(boot.dialogueRevealState().pauseState, 2);
    assert.equal(boot.dialogueRevealState().pauseSkip, 1);
    assert.equal(s.dialogue?.textId, 23, 'box stays open after unpausing');

    boot.advanceRoomTick();
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
    s.tick(50);
    assert.equal(s.dialogue?.textId, 24);
  }
});

test('S01-V03: shipped scene 48 f20 op39 text 57 (two pauses) — unpausing pause #1 does not arm pause #2 before the next frame', async () => {
  const { boot, s } = await bootAtSceneText(48, (s48) => {
    setSwitchEvent(s48.game, 211, 1);
    s48.setItemCursor(-1);
    assert.equal(s48.dispatchEvent(2, 19), true);
  }, 57);
  await boot.primeFrameArt();
  const host = makeHostInputHarness(boot);

  boot.advanceRoomTick(); // creation frame
  boot.advanceRoomTick(); // first typing tick before pause #1
  // Reveal full page in frame 1, then let frame 2's draw arm pause #1 while cursor == pageLen.
  assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
  boot.advanceRoomTick();
  assert.equal(boot.dialogueRevealState().pauseState, 1, 'paused at first backtick with full page cursor');

  // Now two OKs inside one frame: (1) unpause pause #1 -> state 2 (must NOT arm pause #2), (2) close!
  assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'unpause');
  assert.equal(boot.dialogueRevealState().pauseState, 2, 'unpause must not arm pause #2 at key time');
  assert.equal(host.pressOkKey({ repeat: true }).dialogueKey, 'close');
  s.tick(50);
  assert.equal(s.dialogue?.textId, 58);
});
