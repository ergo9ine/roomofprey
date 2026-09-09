/**
 * Approved ROP1-B157 (S09-V01): word-mode reveal completes exactly at the
 * page end.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_GetNextWord (0x47178): when the delimiter scan reaches the text end,
 *   0x472a8/0x472ac compute `add r0, r5, #1; rsb r0, r4, r0`, i.e.
 *   (end + 1) - start, one byte past the text.
 * - HF_GetNextLen (0x472c0) returns the in-range `end - start` at 0x47308
 *   (`rsb r0, r4, r5`).
 * - EventMgr_setCurLineLength (0x372a8): word mode calls HF_GetNextWord
 *   (0x37370), basic mode calls HF_GetNextLen (0x37334); the clamp at
 *   0x37344..0x3734c (`cmp r3, r0; ldrlt r2, [r4, sl]; strlt r3, [r2]`)
 *   replaces any larger length with _talkPageTotalLength.
 *
 * The pack-1 port never holds that out-of-range value: its word reveal stops
 * exactly at page.rawEnd, which is the approved improvement.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7];
const noop = () => {};

function make(text, { textMode = 'word' } = {}) {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 37, text, command: textOp, textMode });
  const c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    runAction: (_label, action) => action(1), consumeEntryEffects: noop });
  vm.runInContext(extractHostFunctions(source, ['advanceInput', 'afterResume']).source, c);
  h.paint();
  return h;
}

test('native HF_GetNextWord overshoots by one byte and setCurLineLength clamps it', () => {
  const native = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const word = (va) => native.read(va, 4).readUInt32LE();
  assert.equal(word(0x472a8), 0xe2850001, 'add r0, r5, #1');
  assert.equal(word(0x472ac), 0xe0640000, 'rsb r0, r4, r0 -> (end + 1) - start');
  assert.equal(word(0x47308), 0xe0640005, 'HF_GetNextLen -> end - start');
  assert.equal(word(0x37344), 0xe1530000, 'cmp _talkPageTotalLength, length');
  assert.equal(word(0x37348), 0xb794200a, 'ldrlt length pointer');
  assert.equal(word(0x3734c), 0xb5823000, 'strlt _talkPageTotalLength');
});

test('a word-mode page whose last word has no delimiter completes exactly at its end', () => {
  for (const text of ['AB CDE', '가나다라마']) {
    const h = make(text);
    const c = h.ctx;
    const page = c.pagesCache.pages[0];
    assert.equal(page.rawStart, 0);
    assert.equal(page.rawEnd, text.length);
    assert.equal(text.slice(page.rawStart, page.rawEnd), text);

    const steps = [];
    while (c.pagesCache.nativeRawOffset < page.rawEnd) {
      steps.push(h.step());
      assert.ok(c.pagesCache.nativeRawOffset <= page.rawEnd,
        `${text}: reveal offset must never pass the page end`);
    }
    // 'AB CDE' first stops after the delimiter, then consumes the undelimited
    // final word; '가나다라마' is one undelimited word from the start.
    if (text === 'AB CDE') assert.equal(steps[0].revealed, 3);
    assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
    assert.equal(steps.at(-1).revealed, c.flatPageItems(page).length);
    assert.equal(steps.at(-1).arrow, true);

    // Repaints and later owner ticks keep the completed offset at the end.
    h.paint();
    h.step();
    assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
  }
});
