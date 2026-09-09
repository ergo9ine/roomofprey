/** S10-13 (mark-original): MenuFrame_initPageText @0x7820c-0x78220 passes
 *  length+1 to HF_GetLineCount reading one byte beyond the Pascal string payload.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - MenuFrame_initPageText @0x781ac (0x7820c-0x78220):
 *       0x7820c: mov r0, r7         (pointer to Pascal string)
 *       0x78210: ldrb r3, [r0], #1  (read Pascal length, advance to text payload)
 *       0x78214: add r3, r3, #1     (compute length + 1)
 *       0x78218: mov r1, r3
 *       0x7821c: str r3, [r6, #8]
 *       0x78220: bl #0x63250        (HF_GetLineCount @0x63250 with len+1)
 *       0x78224: strh r0, [r6]      (store line count in _pageText)
 *   - For ProfileDsc:51 at width 198 (0xc6 passed at CharDscMenu_selectInfo 0x320a0):
 *       Intrinsic lines = 2.
 *       With overlong byte (raw.next = 0x6a from next row), HF_GetLineCount returns 3 lines.
 *   - The port reproduces this native behavior in rop3NativeWrap (notebook.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import * as NB from '../src/render/rop3/notebook.js';
import * as CATNS from '../src/resources/rop3/catalogs3.js';

const ROOT = resolve(import.meta.dirname, '..');

test('S10-13: notebook.js carries ORIGINAL-BUG P3-S10-R2-13 marker comment', () => {
  const nbSrc = readFileSync(resolve(ROOT, 'src/render/rop3/notebook.js'), 'utf8');
  assert.match(
    nbSrc,
    /\/\/\s*ORIGINAL-BUG\s+P3-S10-R2-13:/,
    'notebook.js carries ORIGINAL-BUG P3-S10-R2-13 marker',
  );
});

test('S10-13: MenuFrame_initPageText @0x7820c-0x78220 overlong byte read reproduced in rop3NativeWrap', () => {
  const cat = CATNS.loadRoP3Catalogs(JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/catalogs.json'), 'utf8')));
  const raw = NB.rop3CatalogTextBytes(cat, 'ProfileDsc:51');
  assert.ok(raw, 'ProfileDsc:51 exists in catalog');
  assert.equal(raw.next, 0x6a, 'ProfileDsc:51 neighboring byte is 0x6a');

  // Intrinsic length only (without overlong byte) yields 2 lines:
  const intrinsicLines = NB.rop3HfLineCountBytes(raw.bytes, raw.bytes.length, 198);
  assert.equal(intrinsicLines, 2, 'ProfileDsc:51 intrinsic text is 2 lines');

  // rop3NativeWrap reproduces the original bug (reads len + 1 bytes), yielding 3 lines:
  const wrapped = NB.rop3NativeWrap(raw, 198);
  assert.equal(wrapped.pageLineCount, 3, 'rop3NativeWrap returns 3 lines due to reading overlong byte');
});
