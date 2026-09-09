/** S08-13: a wrapped Help line never keeps the space that caused the wrap.
 *
 *  Native HF_DrawTextAnchorH2 0x67d78: the leading-space test `cmp r4,#0x20;
 *  cmpeq pen,#0` (0x68064..0x6806c) sits at the top of the glyph loop, and the
 *  overflow arm loops back to it (0x68084) BEFORE admitting the next byte, so
 *  an ASCII space is suppressed at every new line start. Help lays the page out
 *  at width 198 (HelpMenu_setText @0x527fc -> MenuFrame_initPageText 0x781ac,
 *  width 0xc6) and HF_DrawTextAnchorH2 draws the wrapped lines.
 *
 *  The shipped strings expose four affected line heads (zero-based body lines
 *  of the page): T_HELP_Android3 line 8 and T_HELP_Android4 lines 6, 7, 33.
 *  The port's menu layout used to admit the overflowing space on the new
 *  line, shifting every glyph of those lines 4 px right.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadShellTexts } from '../src/resources/rop3/texts.js';
import { layoutRoP3HfText } from '../src/render/rop3/text.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHELL = path.join(ROOT, 'public', 'assets3', 'shell-records.json');
const staged = fs.existsSync(SHELL);

function pageLines(t, page) {
  const str = t.banks['t/T_HELP_Android'].entries[page];
  assert.ok(typeof str === 'string' && str.length > 0, `Help page ${page} text`);
  return layoutRoP3HfText(str, { width: 198, maxLines: 999 }).pages.flatMap((p) => p.lines);
}

test('Help layout suppresses the space that overflows onto a new line (width 198)', { skip: !staged }, () => {
  const texts = loadShellTexts(JSON.parse(fs.readFileSync(SHELL, 'utf8')));

  const cases = [[3, 8], [4, 6], [4, 7], [4, 33]];
  for (const [page, index] of cases) {
    const line = pageLines(texts, page)[index];
    assert.ok(line, `page ${page} line ${index} exists`);
    const first = line.items[0];
    assert.ok(first, `page ${page} line ${index} has glyphs`);
    assert.notEqual(first.char, ' ', `page ${page} line ${index} must not start with a space`);
    assert.equal(first.x, 0, `page ${page} line ${index} first glyph sits at the line origin`);
  }

  // The "OFF로 설정" Help line (page 4 body line 33) starts with O, not a space.
  const offLine = pageLines(texts, 4)[33];
  assert.equal(offLine.items[0].char, 'O');
  assert.equal(offLine.items[0].x, 0);
});
