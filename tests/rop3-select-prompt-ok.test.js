/** S10-05 — an op89/90 answer must run the question textbox's own OK.
 *
 * Native EventMgr_setSelectOkKey @0x48cdc: after the close-phase bump
 * (@0x48d24-@0x48d30) and the setSelectSwitch write (@0x48d38) it tests the
 * latched opcode (`sub r3,r3,#0x59; cmp r3,#1`, @0x48d3c-@0x48d48) and
 * TAIL-CALLS EventMgr_keyPressedInTextBox @0x48c0c for ops 89/90
 * (`b #0x48c0c` @0x48d54). That machine @0x48c0c-@0x48c8c:
 *   - a still-typing page jumps the cursor to +0x9c (0x48c88/0x48c8c);
 *   - a fully typed string falls through to initTextBox @0x48b8c, which
 *     writes text id -1 (@0x48bb4) and zeroes the MainFrame counter
 *     (@0x48bdc `str r5,[r0]`).
 * The port's select commit left the prompt box untouched, so an early answer
 * kept the old typewriter cursor and a fully typed prompt stayed up through
 * the whole row fade.
 *
 * Drive: the real createRoP3Boot session on the shipped scripts. Scene 144 F0
 * is the entry-event op89 choice ([0,0,0,1,2,3,60] at byte 6, prompt text 0
 * = "}항목을 선택하세요.&"); scene 117 F0 carries the timed op90
 * ([20,1,1,2,3,38] at byte 32) whose STimer expiry answers through the same
 * setSelectOkKey.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const HAVE_PACK = fs.existsSync(path.join(ROOT, 'public', 'assets3', 'maps.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function fakeRenderer() {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    strokeRect: () => {}, drawImage: () => {}, beginPath: () => {}, rect: () => {},
    roundRect: () => {}, fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  return {
    ctx,
    ops,
    async loadImage(src) { return { __id: src, width: 240, height: 320, px: new Uint8ClampedArray(240 * 320 * 4) }; },
  };
}

async function bootScene(sceneId) {
  const base = path.join(ROOT, 'public', 'assets3');
  const boot = await createRoP3Boot({
    renderer: fakeRenderer(),
    fetchJson: async (name) => readJson(path.join(base, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  boot.session.resetRoP3Run();
  boot.enterScene(sceneId);
  return boot;
}

/** Drive the scene's entry event to its first player wait, answering any
 *  prior text/popup waits the way the host does (OK page / notice). */
function reachSelect(boot, max = 2000) {
  const s = boot.session;
  for (let i = 0; i < max; i += 1) {
    if (s.wait === 'select') return s;
    if (s.wait === 'dialogue') {
      boot.paintDialogue(s.dialogue.rawText, { mode: s.dialogue.mode ?? 0, opcode: s.dialogue.opcode ?? null, frameNo: 0 });
      const k = boot.completeDialogueReveal();
      if (k === 'close') s.advanceDialogue();
      else s.tick(50);
    } else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  throw new Error(`scene never parked on a select (wait=${s.wait})`);
}

const PAINT = (boot, opcode, frameNo = 0) => boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode, frameNo });

test('guest words: setSelectOkKey tail-calls keyPressedInTextBox for ops 89/90 only', (t) => {
  if (!BIN) return t.skip('guest ELF not present (.analysis/rop3/native/guest3.arm32)');
  const pins = [
    [0x48d24, 0xe593201c, 'ldr r2,[r3,#0x1c] (close-phase counter)'],
    [0x48d30, 0xe583201c, 'str r2,[r3,#0x1c] (phase bumped before the OK action)'],
    [0x48d38, 0xeb001845, 'bl EventMgr_setSelectSwitch @0x4ee54'],
    [0x48d3c, 0xe5d43008, 'ldrb r3,[r4,#8] (latched opcode)'],
    [0x48d40, 0xe2433059, 'sub r3,r3,#0x59'],
    [0x48d44, 0xe3530001, 'cmp r3,#1'],
    [0x48d48, 0x9a000000, 'bls (ops 89/90 take the tail call)'],
    [0x48d4c, 0xe8bd8010, 'pop {r4,pc} (other ops return)'],
    [0x48d54, 0xeaffffac, 'b EventMgr_keyPressedInTextBox @0x48c0c'],
    [0x48c88, 0xe594309c, 'ldr r3,[r4,#0x9c] (typing: page end)'],
    [0x48c8c, 0xe5843098, 'str r3,[r4,#0x98] (cursor := page end)'],
    [0x48c94, 0xe5d4208c, 'unmeasured guard: ldrb r2,[r4,#0x8c]'],
    [0x48c98, 0xe3520000, 'unmeasured guard: cmp r2,#0'],
    [0x48c9c, 0x0affffe2, 'unmeasured guard: beq #0x48c2c (no-op return)'],
    [0x48c74, 0xe5d430bc, 'ldrb r3,[r4,#0xbc] (textAuto hold)'],
    [0x48c84, 0xeaffffc0, 'b EventMgr_initTextBox @0x48b8c (fully typed close)'],
    [0x48bb4, 0xe1c478b6, 'initTextBox: strh r7,[r4,#0x86] (text id = -1)'],
    [0x48bdc, 0xe5805000, 'initTextBox: str r5,[r0] (MainFrame counter = 0)'],
    [0x493fc, 0xe5903000, 'drawSelect tail: ldr r3,[r0] (MainFrame frame counter)'],
    [0x49400, 0xe3130001, 'drawSelect tail: tst r3,#1 (even/odd parity)'],
    [0x49404, 0x1a000008, 'drawSelect tail: bne #0x4942c (skip bump on odd frame)'],
    [0x4940c, 0xe592301c, 'drawSelect tail: ldr r3,[r2,#0x1c] (closePhase)'],
    [0x49414, 0xe3510006, 'drawSelect tail: cmp r1,#6 (phase in 1..7)'],
    [0x49418, 0x92833001, 'drawSelect tail: addls r3,r3,#1 (bump phase)'],
    [0x4941c, 0x9582301c, 'drawSelect tail: strls r3,[r2,#0x1c] (store bumped closePhase)'],
    // Poll order & input routing:
    // MainFrame_Process @0x6e4d8 increments frame counter, THEN calls nBASE_Process
    [0x6e4ec, 0xe2833001, 'MainFrame_Process: add r3,r3,#1 (counter++)'],
    [0x6e4f0, 0xe5803000, 'MainFrame_Process: str r3,[r0] (store counter before Process call)'],
    [0x6e510, 0xe1a0e00f, 'MainFrame_Process: mov lr,pc'],
    [0x6e514, 0xe593f000, 'MainFrame_Process: ldr pc,[r3] (call *nBASE_Process = EventMgr_Proc)'],
    // EventMgr_Proc @0x49948-0x49958 polls touch inside the frame process
    [0x49948, 0xeb009212, 'EventMgr_Proc: bl MainFrame_isTouchState @0x6e198'],
    [0x4994c, 0xe3500000, 'EventMgr_Proc: cmp r0,#0'],
    [0x49950, 0x0afffffb, 'EventMgr_Proc: beq #0x49944'],
    [0x49958, 0xeaffffc6, 'EventMgr_Proc: b EventMgr_checkTouchPoint @0x49878'],
    // EventMgr_checkTouchSelect @0x41f20-0x41f30 injects key -5 (OK) on tapped cursor row
    [0x41f20, 0xe59f3028, 'checkTouchSelect: ldr r3,[pc,#0x28]'],
    [0x41f24, 0xe3e00004, 'checkTouchSelect: mvn r0,#4 (key -5 = KEY_SELECT/OK)'],
    [0x41f28, 0xe7953003, 'checkTouchSelect: ldr r3,[r5,r3]'],
    [0x41f2c, 0xe1a0e00f, 'checkTouchSelect: mov lr,pc'],
    [0x41f30, 0xe593f000, 'checkTouchSelect: ldr pc,[r3] (call *nBASE_KeyPressed)'],
    // onHandleEvent @0x84e1c routes key directly, but touch records points for process polling
    [0x84e38, 0xe3500013, 'onHandleEvent: cmp r0,#0x13 (touch press)'],
    [0x84e3c, 0x0a000009, 'onHandleEvent: beq #0x84e68 (-> MainFrame_PointPress @0x6e464)'],
    [0x84e40, 0xe3500014, 'onHandleEvent: cmp r0,#0x14 (touch release)'],
    [0x84e44, 0x0a00000a, 'onHandleEvent: beq #0x84e74 (-> MainFrame_PointRelease @0x6dae4)'],
    [0x84e48, 0xe3500002, 'onHandleEvent: cmp r0,#2 (key press)'],
    [0x84e4c, 0x0a000003, 'onHandleEvent: beq #0x84e60 (-> direct key branch)'],
    [0x84e60, 0xe1a00001, 'onHandleEvent: mov r0,r1'],
    [0x84e64, 0xeaffa307, 'onHandleEvent: b #0x6da88 (MainFrame_KeyPressed direct)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

test('answering a choice while its question types completes the page (no early cursor)', { skip: !HAVE_PACK }, async () => {
  const boot = await bootScene(144);
  const s = reachSelect(boot);
  assert.equal(s.select.opcode, 89, 'scene 144 F0 entry select is the wide op89');
  assert.equal(s.dialogue.textId, 0, 'setSelect @0x43368 setTextBox(op[2])');
  assert.equal(s.dialogue.rawText, '}항목을 선택하세요.&');
  PAINT(boot, 89); // the box's first Render measures the page (cursor 0)
  PAINT(boot, 89);
  PAINT(boot, 89);
  const before = boot.dialogueRevealState();
  assert.ok(before.cursor > 0 && before.cursor < before.glyphs, `prompt still typing (${before.cursor}/${before.glyphs})`);

  s.beginSelectConfirm(0, s.select.id);
  const after = boot.dialogueRevealState();
  assert.equal(after.lastKey, 'reveal', 'keyPressedInTextBox @0x48c88 set the cursor to +0x9c');
  assert.equal(after.cursor, before.glyphs, 'the whole page is typed at the answer');
  assert.equal(after.paused, false);
  assert.ok(s.dialogue !== null, 'a still-typing box stays up');
  assert.equal(s.select.closePhase, 1, 'the row fade started on the same call');
  PAINT(boot, 89);
  assert.equal(boot.dialogueRevealState().cursor, before.glyphs, 'no glyphs left for the next frames');
});

test('answering a fully typed choice closes the question before the row fade', { skip: !HAVE_PACK }, async () => {
  const boot = await bootScene(144);
  const s = reachSelect(boot);
  PAINT(boot, 89); // first Render: the box measures its page
  for (let i = 0; i < 24; i += 1) {
    const st = boot.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot, 89);
  }
  const typed = boot.dialogueRevealState();
  assert.ok(typed.glyphs > 0 && typed.cursor >= typed.glyphs, 'the prompt is fully typed');

  s.beginSelectConfirm(0, s.select.id);
  const after = boot.dialogueRevealState();
  assert.equal(after.lastKey, 'close', 'keyPressedInTextBox @0x48c84 -> initTextBox');
  assert.equal(s.dialogue, null, 'initTextBox wrote text id -1 (@0x48bb4): no live box');
  assert.equal(after.armed, false, 'the boot textbox owner is released');
  const painted = boot.paintDialogue('', { mode: 0, opcode: 89, frameNo: 0 });
  assert.equal(painted.drawn, 0, 'nothing of the prompt is painted during the fade');
  assert.equal(s.select.closePhase, 1, 'the select itself still fades out');
});

test('the STimer timeout answers through the same textbox OK (reveal)', { skip: !HAVE_PACK }, async () => {
  const boot = await bootScene(117);
  const s = reachSelect(boot);
  assert.equal(s.select.opcode, 90, 'scene 117 F0 entry select is the timed op90');
  assert.equal(s.select.timerTotalSec, 20);
  PAINT(boot, 90);
  PAINT(boot, 90);
  const before = boot.dialogueRevealState();
  assert.ok(before.cursor > 0 && before.cursor < before.glyphs, 'the question is mid-typing at the expiry');
  s.moveSelectCursor(0 - s.select.selected); // drawSelect resumes the paused STimer on a row
  s.advanceGameTime(20000); // @0x493c0 resume: the paused arm banks no ms
  assert.equal(s.advanceGameTime(20000), 'timeout', 'drawSTimer expiry @0x48ea4 -> setSelectOkKey');
  const after = boot.dialogueRevealState();
  assert.equal(after.lastKey, 'reveal', 'the timeout ran the same keyPressedInTextBox OK');
  assert.equal(after.cursor, before.glyphs, 'expiry completes the page instead of leaving it half typed');
  assert.ok(s.dialogue !== null, 'the timeout still leaves the fade to finish');
});

test('answering a choice before its first prompt tick retains stale +0x9c without measuring (ORIGINAL-BUG S10-05)', { skip: !HAVE_PACK }, async () => {
  const boot = await bootScene(0);
  const s = reachSelect(boot);
  assert.equal(s.select.opcode, 90, 'scene 0 opening choice is op90');
  assert.equal(s.dialogue.rawText, '{[기본 조작]&} 튜토리얼을 보시겠습니까?&');
  assert.equal(s.dialogue.rawText.length, 25);
  // Before any paint/tick of the new prompt, an answer uses cached +0x9c from text 100 (13 bytes)
  s.beginSelectConfirm(0, s.select.id);
  const after = boot.dialogueRevealState();
  assert.equal(after.lastKey, 'reveal');
  assert.equal(after.cursor, 13, 'EventMgr_keyPressedInTextBox @0x48c88 sets cursor to cached +0x9c without measuring');
  assert.equal(after.glyphs, 13, 'unmeasured prompt exposes cached +0x9c length');

  // Unmeasured guard @0x48c94-@0x48c9c: further keys before the first tick do not page
  assert.equal(boot.completeDialogueReveal(), 'reveal');
  assert.equal(boot.dialogueRevealState().cursor, 13);

  // Once the real frame tick runs, setCurLineLength measures the full page (40 glyphs)
  PAINT(boot, 90);
  PAINT(boot, 90);
  const measured = boot.dialogueRevealState();
  assert.equal(measured.glyphs, 40, 'real tick measured full line length');
  assert.ok(measured.cursor >= 13, 'typewriter advances from 13');
  assert.equal(boot.completeDialogueReveal(), 'reveal', 'now measured, OK reveals full page');
  assert.equal(boot.dialogueRevealState().cursor, 40);
  assert.equal(boot.completeDialogueReveal(), 'close', 'subsequent OK closes');
});

test('fully typed choice OK via key resets the fade counter (MainFrame = 0), synchronizing the [1,1,2,2] paint cadence', { skip: !HAVE_PACK }, async () => {
  // Case 1: Key confirm with odd pre-confirm count
  const boot = await bootScene(144);
  const s = reachSelect(boot);
  PAINT(boot, 89);
  for (let i = 0; i < 24; i += 1) {
    const st = boot.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot, 89);
  }
  const typed = boot.dialogueRevealState();
  assert.ok(typed.glyphs > 0 && typed.cursor >= typed.glyphs, 'the prompt is fully typed');

  // Advance an odd number of ticks while wait is select
  s.tick(50);
  assert.equal(s.gameFrameCount & 1, 1, 'gameFrameCount is odd before confirm');

  s.beginSelectConfirm(0, s.select.id); // key default (via.touch is falsy)
  assert.equal(s.gameFrameCount, 0, 'initTextBox @0x48bdc reset MainFrame counter to 0');
  assert.equal(s.select.closePhase, 1, 'close phase starts at 1');

  // Observe painted phases over subsequent ticks
  const phases = [];
  for (let f = 0; f < 8 && s.wait === 'select'; f += 1) {
    phases.push(s.select.closePhase);
    s.tick(50);
  }
  assert.deepEqual(phases, [1, 1, 2, 2, 3, 3, 4, 4], 'painted phases step every 2 frames for key confirm');

  // Case 2: Key confirm with even pre-confirm count
  const boot2 = await bootScene(144);
  const s2 = reachSelect(boot2);
  PAINT(boot2, 89);
  for (let i = 0; i < 24; i += 1) {
    const st = boot2.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot2, 89);
  }
  assert.equal(s2.gameFrameCount & 1, 0, 'gameFrameCount is even before confirm');
  s2.beginSelectConfirm(0, s2.select.id);
  assert.equal(s2.gameFrameCount, 0, 'initTextBox @0x48bdc reset MainFrame counter to 0');
  const phases2 = [];
  for (let f = 0; f < 8 && s2.wait === 'select'; f += 1) {
    phases2.push(s2.select.closePhase);
    s2.tick(50);
  }
  assert.deepEqual(phases2, [1, 1, 2, 2, 3, 3, 4, 4], 'painted phases step every 2 frames for even pre-count key confirm');
});

test('fully typed choice OK via touch steps closePhase immediately on first tick ([1,2,2,3,3,4,4,5...])', { skip: !HAVE_PACK }, async () => {
  // Case 1: Touch confirm with odd pre-confirm count
  const boot = await bootScene(144);
  const s = reachSelect(boot);
  PAINT(boot, 89);
  for (let i = 0; i < 24; i += 1) {
    const st = boot.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot, 89);
  }
  const typed = boot.dialogueRevealState();
  assert.ok(typed.glyphs > 0 && typed.cursor >= typed.glyphs, 'the prompt is fully typed');

  s.tick(50);
  assert.equal(s.gameFrameCount & 1, 1, 'gameFrameCount is odd before confirm');

  s.beginSelectConfirm(0, s.select.id, { touch: true });
  assert.equal(s.gameFrameCount, -1, 'touch answer sets gameFrameCount to -1 so first tick reads 0 (even)');
  assert.equal(s.select.closePhase, 1, 'close phase starts at 1');

  const phases = [];
  for (let f = 0; f < 14 && s.wait === 'select'; f += 1) {
    phases.push(s.select.closePhase);
    s.tick(50);
  }
  assert.deepEqual(phases, [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8], 'touch painted phases step on even frame after 0');

  // Case 2: Touch confirm with even pre-confirm count
  const boot2 = await bootScene(144);
  const s2 = reachSelect(boot2);
  PAINT(boot2, 89);
  for (let i = 0; i < 24; i += 1) {
    const st = boot2.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot2, 89);
  }
  assert.equal(s2.gameFrameCount & 1, 0, 'gameFrameCount is even before confirm');

  s2.beginSelectConfirm(0, s2.select.id, { touch: true });
  assert.equal(s2.gameFrameCount, -1, 'touch answer sets gameFrameCount to -1 for even pre-count');
  const phases2 = [];
  for (let f = 0; f < 14 && s2.wait === 'select'; f += 1) {
    phases2.push(s2.select.closePhase);
    s2.tick(50);
  }
  assert.deepEqual(phases2, [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8], 'touch painted phases identical for even pre-count');
});

test('select adapter handlePointer passes { touch: true } to selectConfirm seam, handleKey omits it', () => {
  const pointerCalls = [];
  const keyCalls = [];
  const adapter = createRoP3SelectAdapter({
    session: {
      selectState: () => ({
        options: [{ labelText: 'opt0' }, { labelText: 'opt1' }, { labelText: 'opt2' }],
        selected: 0,
        closePhase: 0,
        id: 'sel:test',
        opcode: 87,
      }),
      selectShift: () => {},
      selectConfirm: (row, id, via) => {
        if (via !== undefined) pointerCalls.push([row, id, via]);
        else keyCalls.push([row, id]);
      },
      selectBack: () => {},
    },
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectRowHs: () => [26, 26, 26],
  });
  adapter.mount();

  // Pointer confirm on selected row 0
  const pointerVerdict = adapter.handlePointer(100, 290);
  assert.equal(pointerVerdict, 'confirm');
  assert.deepEqual(pointerCalls, [[0, 'sel:test', { touch: true }]]);

  // Key confirm on selected row 0
  const keyVerdict = adapter.handleKey('OK');
  assert.equal(keyVerdict, 'confirm');
  assert.deepEqual(keyCalls, [[0, 'sel:test']]);
});

test('STimer timeout tail step respects MainFrame parity and textbox close state', { skip: !HAVE_PACK }, async () => {
  // Parity 1: Prompt fully typed -> initTextBox zeroes MainFrame -> even tail-steps 1 -> 2
  const boot1 = await bootScene(117);
  const s1 = reachSelect(boot1);
  assert.equal(s1.select.opcode, 90);
  PAINT(boot1, 90);
  for (let i = 0; i < 24; i += 1) {
    const st = boot1.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot1, 90);
  }
  s1.moveSelectCursor(0 - s1.select.selected);
  s1.gameFrameCount = 5; // selection-local counter: never the native parity source
  s1._mainFrameCount = 5; // live MainFrame_Get word (initTextBox @0x48bdc will zero it)
  s1.advanceGameTime(20000);
  assert.equal(s1.advanceGameTime(20000), 'timeout');
  assert.equal(s1.gameFrameCount, 0, 'initTextBox zeroed the local counter on close');
  assert.equal(s1._mainFrameCount, 0, 'initTextBox @0x48bdc zeroed the live MainFrame word');
  assert.equal(s1.select.closePhase, 2, 'even tail-step stepped 1 -> 2 in timeout frame');

  // Parity 2: Prompt still typing on odd MainFrame word -> MainFrame not zeroed -> odd skips tail-step (stays 1)
  const boot2 = await bootScene(117);
  const s2 = reachSelect(boot2);
  PAINT(boot2, 90);
  PAINT(boot2, 90);
  s2.moveSelectCursor(0 - s2.select.selected);
  s2.advanceGameTime(20000); // 1st slice: timer banks elapsed ms
  // S19-02: drawSelect's tail step @0x493f8-@0x4941c reads the GLOBAL MainFrame word (MainFrame_Get),
  // not the select-only tick count (gameFrameCount); the word is what the test controls.
  s2.gameFrameCount = 4; // selection-local counter: even, but NOT the native parity source
  s2._mainFrameCount = 5; // odd on the timeout frame (advanceGameTime itself does not step it)
  assert.equal(s2.advanceGameTime(20000), 'timeout');
  assert.equal(s2._mainFrameCount & 1, 1, 'MainFrame remains odd (initTextBox did not run)');
  assert.equal(s2.select.closePhase, 1, 'odd MainFrame skipped tail-step (stays 1)');
  s2._mainFrameCount = 6; // the next frame's MainFrame_Process
  s2.advanceGameTime(50);
  assert.equal(s2.select.closePhase, 2, 'next even frame steps to 2');
});

test('ORIGINAL-BUG marker hygiene: uses bare finding id S10-05 without P3- prefix', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  const tbSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop3', 'textbox.js'), 'utf8');
  assert.match(bootSrc, /\/\/\s*ORIGINAL-BUG\s+S10-05:/, 'boot.js has ORIGINAL-BUG S10-05 marker');
  assert.doesNotMatch(bootSrc, /\/\/\s*ORIGINAL-BUG\s+P3-S10-05:/, 'boot.js does not have P3-S10-05 marker');
  assert.match(tbSrc, /\/\/\s*ORIGINAL-BUG\s+S10-05:/, 'textbox.js has ORIGINAL-BUG S10-05 marker');
  assert.doesNotMatch(tbSrc, /\/\/\s*ORIGINAL-BUG\s+P3-S10-05:/, 'textbox.js does not have P3-S10-05 marker');
});
