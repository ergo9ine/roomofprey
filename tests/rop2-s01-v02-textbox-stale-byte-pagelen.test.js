/** S01-V02 — A fresh dialogue box inherits the previous box's page length (+0x8c)
 *  in CP949 BYTES; two quick OKs before its first tickTextBox page/close by byte span.
 *
 * Native rules in libroomofprey2.arm32 (ORIGINAL_BUG reproduced per parity policy):
 *   - EventMgr_initTextBox @0x3a3b8 (@0x3a3e8-0x3a42c): clears +0xc0, +0x7e(-1),
 *     +0x84, +0x80, +0x88, +0x94, +0x90, +0xbf, +0x9c, +0x78(-1), +0xac(-1), +0x98,
 *     but NEVER clears +0x8c (page byte length).
 *   - EventMgr_setTextBox @0x3c5a4: stores +0x98, +0x7c, +0x7e, +0x84 =
 *     EventMgr_getStringSize(id) - 1 (@0x3c5d4-0x3c5e0, CP949 byte length), +0xa0,
 *     +0x78, +0x94, +0xbf, +0x80, +0x90 (@0x3c60c-0x3c63c), and NEVER writes +0x8c.
 *     +0x8c is first updated on the next frame by EventMgr_tickTextBox @0x3dc94 ->
 *     EventMgr_setCurLineLength @0x3d140 (HF_GetByteLenPrintable @0x526f0 -> +0x8c @0x3d178).
 *   - EventMgr_keyPressedInTextBox @0x3d1f8: OK #1 sees +0x88 (0) < +0x8c (stale byte len)
 *     via EventMgr_isProceedTalk @0x39598 (@0x3d230) and sets +0x88 := +0x8c (@0x3d270-0x3d274).
 *     OK #2 before the next frame computes r3 = +0x88 + +0x80 (@0x3d23c-0x3d248) and
 *     compares against +0x84 (CP949 byte total, @0x3d24c): if r3 < +0x84 it advances
 *     +0x80 := r3, increments +0xbf, calls EventMgr_setCurLineLength, and zeroes +0x88
 *     (@0x3d254-0x3d268) instead of closing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';
import { createRoP2Boot, rop2DialoguePageView } from '../src/game/rop2/boot.js';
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

async function bootAtScene0VendingText53() {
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
  boot.enterScene(0);
  for (let n = 0; n < 2000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await boot.renderRoom({ gameFrame: true });
  // Scene 0 condition 13 branch 0: use item 0 (coin) on vending machine zone 13 -> function 19.
  s.game.useData[0] = 0;
  s.setItemCursor(0);
  assert.equal(s.dispatchEvent(2, 13), true);
  for (let n = 0; n < 200; n += 1) {
    if (s.wait === 'dialogue' && s.dialogue?.textId === 53) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue?.textId, 53);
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
    token: 's01-v02',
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

test('S01-V02: guest ELF words prove EventMgr_initTextBox and EventMgr_setTextBox preserve +0x8c in CP949 bytes', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const word = (addr) => BIN.readUInt32LE(addr);
  // EventMgr_initTextBox @0x3a3b8..0x3a434 zeroes +0x84, +0x80, +0x88, never +0x8c.
  assert.equal(word(0x3a3f0), 0xe5845084, '0x3a3f0: str r5,[r4,#0x84]');
  assert.equal(word(0x3a3f4), 0xe5845080, '0x3a3f4: str r5,[r4,#0x80]');
  assert.equal(word(0x3a3f8), 0xe5845088, '0x3a3f8: str r5,[r4,#0x88]');
  for (let addr = 0x3a3b8; addr < 0x3a438; addr += 4) {
    assert.notEqual(word(addr) & 0x0ff00fff, 0x0580008c, `initTextBox must not store +0x8c (@0x${addr.toString(16)})`);
  }
  // EventMgr_setTextBox @0x3c5a4..0x3c680 sets +0x84 = getStringSize(id) - 1 (CP949 bytes), never +0x8c.
  assert.equal(word(0x3c5d4), 0xebfff2f2, '0x3c5d4: bl 0x391a4 <EventMgr_getStringSize>');
  assert.equal(word(0x3c5dc), 0xe2401001, '0x3c5dc: sub r1,r0,#1');
  assert.equal(word(0x3c5e0), 0xe5841084, '0x3c5e0: str r1,[r4,#0x84]');
  for (let addr = 0x3c5a4; addr < 0x3c684; addr += 4) {
    assert.notEqual(word(addr) & 0x0ff00fff, 0x0580008c, `setTextBox must not store +0x8c (@0x${addr.toString(16)})`);
  }
  // EventMgr_keyPressedInTextBox @0x3d1f8 compares (+0x88 + +0x80) against +0x84 in bytes.
  assert.equal(word(0x3d23c), 0xe5941088, '0x3d23c: ldr r1,[r4,#0x88]');
  assert.equal(word(0x3d240), 0xe5943080, '0x3d240: ldr r3,[r4,#0x80]');
  assert.equal(word(0x3d244), 0xe5942084, '0x3d244: ldr r2,[r4,#0x84]');
  assert.equal(word(0x3d248), 0xe0813003, '0x3d248: add r3,r1,r3');
  assert.equal(word(0x3d24c), 0xe1530002, '0x3d24c: cmp r3,r2');
  assert.equal(word(0x3d250), 0xaa00000c, '0x3d250: bge 0x3d288 <initTextBox>');
  assert.equal(word(0x3d258), 0xe5843080, '0x3d258: str r3,[r4,#0x80]');
  assert.equal(word(0x3d264), 0xebffffb5, '0x3d264: bl 0x3d140 <EventMgr_setCurLineLength>');
  assert.equal(word(0x3d270), 0xe594308c, '0x3d270: ldr r3,[r4,#0x8c]');
  assert.equal(word(0x3d274), 0xe5843088, '0x3d274: str r3,[r4,#0x88]');
});

test('S01-V02: shipped scene 0 f19 vending machine (text 53 -> text 54) — fresh box inherits 28-byte pageLen so two quick OKs page to 1-byte "?" instead of closing', async () => {
  // Schedule A: two quick OKs on text 54 before its first tickTextBox frame.
  {
    const { boot, s } = await bootAtScene0VendingText53();
    await boot.primeFrameArt();
    const host = makeHostInputHarness(boot);

    // Text 53 ("}준용씨가 자판기 앞에 섰다.&"): 17 JS chars, 28 CP949 bytes.
    assert.equal(s.dialogue.rawText.length, 17);
    boot.advanceRoomTick(); // creation frame (cursor = 0)
    boot.advanceRoomTick(); // first typing tick measures +0x8c = 28 bytes

    // Close text 53 with two OKs; the scheduled VM frame installs op39 text 54.
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
    s.tick(50);
    assert.equal(s.wait, 'dialogue');
    assert.equal(s.dialogue?.textId, 54);
    // Text 54 ("왜, 음료수라도 뽑아먹고 싶어?"): also 17 JS chars, but 29 CP949 bytes!
    assert.equal(s.dialogue.rawText.length, 17);

    // Creation frame of text 54 arms the box (cursor = 0) BEFORE its first tickTextBox:
    // +0x8c still holds text 53's 28-byte pageLen.
    boot.advanceRoomTick();
    const fresh54 = boot.dialogueRevealState();
    assert.equal(fresh54.typed, 0);

    // Two OKs arrive before the next 50 ms frame:
    // OK #1 reveals 28 bytes (up to "왜, 음료수라도 뽑아먹고 싶어", omitting trailing '?').
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    const afterOk1 = boot.dialogueRevealState();

    // OK #2 sees pageStart(0) + cursor(28) = 28 < total(29) and turns to page 1 ('?') instead of closing!
    const k2 = host.pressOkKey({ repeat: true });
    assert.equal(k2.dialogueKey, 'page', 'second OK must turn to page 1 (28 < 29 bytes), not close');
    assert.equal(s.wait, 'dialogue');
    assert.equal(s.dialogue?.textId, 54, 'text 54 remains open on page 1');
    assert.equal(fresh54.pageLen, 28, 'fresh text 54 inherits stale +0x8c = 28 CP949 bytes');
    assert.equal(afterOk1.typed, 28);
    assert.equal(afterOk1.pageLen, 28);
    assert.equal(afterOk1.page, 0);
    const afterOk2 = boot.dialogueRevealState();
    assert.equal(afterOk2.page, 1);
    assert.equal(afterOk2.pageStart, 28);
    assert.equal(afterOk2.pageLen, 1, 'remaining page span is 1 byte ("?")');
    assert.equal(afterOk2.typed, 0);

    // Next frame types the 1-byte page "?", and a third OK closes text 54.
    boot.advanceRoomTick();
    const typedPage1 = boot.dialogueRevealState();
    assert.equal(typedPage1.typed, 1);
    assert.equal(typedPage1.glyphs, 1);
    const painted = boot.paintDialogue(s.dialogue.rawText);
    assert.equal(painted.drawn, 1);
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
  }

  // Schedule B: one OK per frame re-measures text 54 to 29 bytes on its first tickTextBox and closes in 2 OKs.
  {
    const { boot, s } = await bootAtScene0VendingText53();
    await boot.primeFrameArt();
    const host = makeHostInputHarness(boot);

    boot.advanceRoomTick();
    boot.advanceRoomTick();
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
    s.tick(50);
    assert.equal(s.dialogue?.textId, 54);

    boot.advanceRoomTick(); // creation frame (stale 28)
    boot.advanceRoomTick(); // first tickTextBox re-measures +0x8c = 29 bytes
    assert.equal(boot.dialogueRevealState().pageLen, 29);
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    boot.advanceRoomTick();
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
  }
});
