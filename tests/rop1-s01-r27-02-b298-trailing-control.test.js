// Approved ROP1-B298 (S01-R27-02): a page ending with a zero-width control
// code completes on its last-glyph tick (arrow now, an OK now turns).
//
// Native evidence (libroomofprey1.arm32):
// - HF_IsEscape @0x47084 returns 1 for $ & ; \ { | } only.
// - HF_GetByteLenPrintable @0x4732c counts a trailing escape byte into the
//   page total (0x47390 bl HF_IsEscape; 0x473a0..0x473bc pos+1 and the loop
//   continues while pos < total and lines < maxLines), so
//   EventMgr_setCurLineLength @0x372a8 stores a _talkPageTotalLength that
//   includes it (0x372fc bl, 0x3730c str).
// - HF_GetNextLen @0x472c0 / HF_GetNextWord @0x47178 stop after the last
//   printable glyph (0x47310..0x47328 / 0x472b4..0x472bc; 0x47308 and
//   0x472a8..0x472ac are the run-off-the-end returns), so
//   EventMgr_isProceedTalk @0x353e8 (offset < total) stays 1 for one more
//   EventMgr_tickTextBox @0x373c0..0x37468 tick with no new glyph.
// - EventMgr_drawTextFrame @0x36f34..0x36f68 draws the down arrow only when
//   isProceedTalk is 0, and an OK in that extra tick takes the
//   page-still-typing arm 0x373e0..0x37400 (offset = total, textbox stays).
// APk probes on the same bytes show the same for a trailing ';' and a
// trailing space in HF_GetByteLenPrintable; HF_GetNextLen skips space/escape
// and HF_GetNextWord breaks after ' !,.?\n', so only a tail of escapes/spaces
// after the last glyph needs absorbing. The approved correction consumes
// that tail on the last-glyph tick instead of spending a second tick on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7];
const noop = () => {};

function make(text, { textMode = 'basic', command = textOp } = {}) {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 37, text, command, textMode });
  const c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    runAction: (_label, action) => action(1), consumeEntryEffects: noop });
  vm.runInContext(extractHostFunctions(source, ['advanceInput', 'afterResume']).source, c);
  h.paint();
  return h;
}

function revealUntilArrow(h) {
  const c = h.ctx;
  const page = c.pagesCache.pages[c.pageIndex];
  const rows = [];
  while (c.pagesCache.nativeRawOffset < page.rawEnd) {
    const row = h.step();
    rows.push(row);
    if (rows.length > 200) break;
  }
  return rows;
}

test('approved B298: shipped map 0 text 13 completes on its last glyph in basic mode', () => {
  const h = make('}문을 세게 밀고 당겨 보았지만, 꿈쩍도 하지 않았다.&', { textMode: 'basic' });
  const c = h.ctx;
  const page = c.pagesCache.pages[0];
  assert.equal(page.rawEnd, 31);
  const rows = revealUntilArrow(h);
  assert.equal(rows.length, 22, 'basic reveal finishes in 22 ticks, not 23');
  const items = c.flatPageItems(page);
  assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
  assert.equal(c.revealShown, items.length);
  assert.equal(rows.at(-1).arrow, true, 'arrow is on the last-glyph frame');
  assert.equal(rows.at(-2).arrow, false, 'arrow was hidden while glyphs remained');
});

test('approved B298: shipped map 0 text 13 completes on its last word in word mode', () => {
  const h = make('}문을 세게 밀고 당겨 보았지만, 꿈쩍도 하지 않았다.&', { textMode: 'word' });
  const c = h.ctx;
  const page = c.pagesCache.pages[0];
  const rows = revealUntilArrow(h);
  assert.equal(rows.length, 9, 'word reveal finishes in 9 ticks, not 10');
  assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
  assert.equal(rows.at(-1).arrow, true);
});

test('approved B298: trailing semicolon and trailing spaces also complete on the last glyph', () => {
  for (const text of ['AB;', 'AB ']) {
    const h = make(text, { textMode: 'basic' });
    const c = h.ctx;
    const page = c.pagesCache.pages[0];
    const first = h.step();
    const lastGlyph = h.step();
    assert.equal(lastGlyph.revealed, c.flatPageItems(page).length);
    assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
    assert.equal(lastGlyph.arrow, true, `${text}: arrow on the last-glyph frame`);
    assert.equal(first.arrow, false);
  }
});

test('approved B298: an OK on the completed trailing page advances at once', () => {
  const h = make('AB&', { command: [...textOp, 14, 10] });
  const c = h.ctx;
  h.step();
  const last = h.step();
  assert.equal(c.pagesCache.nativeRawOffset, 3);
  assert.equal(last.arrow, true);
  c.advanceInput();
  h.step();
  assert.equal(h.session.wait, 'delay', 'one OK retires the box instead of spending the tail tick');
});

test('control: a page without trailing controls finishes the same as before', () => {
  const basic = make('AB', { textMode: 'basic' });
  const basicRows = revealUntilArrow(basic);
  assert.equal(basicRows.length, 2);
  assert.equal(basicRows.at(-1).arrow, true);
  const word = make('가나', { textMode: 'word' });
  const wordRows = revealUntilArrow(word);
  assert.equal(wordRows.length, 1);
  assert.equal(wordRows.at(-1).arrow, true);
});
