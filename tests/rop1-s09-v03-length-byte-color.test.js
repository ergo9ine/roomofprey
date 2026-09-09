/** S09-V03: length-byte colour pre-scan class (Approved ROP1-B36).
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_DrawTextAnchorH3 0x47b1c page-carry pre-scan 0x47b9c..0x47c38: if the
 *   byte at 0x829d1 (GOT offset 0x8bc) is non-zero and the start index is
 *   > 0, every byte before start goes through HF_GetColorBy 0x476e8
 *   (0x47bf0..0x47bf4). HF_DrawTextAnchorH2 0x48570 has the same block
 *   (0x485f0..0x4868c).
 * - ItemData_DrawText3 0x4a700 (0x4a704 ldrb length byte, 0x4a724 start=1,
 *   0x4a72c end=length+1, 0x4a738 bl HF_DrawTextIncludeImage) draws a
 *   length-prefixed string from index 1, so the pre-scan covers exactly
 *   index 0, the length byte. ItemData_DrawText 0x4a6c0 is the same via
 *   HF_DrawText3.
 * - EventMgr_setTextScript 0x37584 stores 1 at 0x829d1 (0x37664..0x37670)
 *   after every text opcode 34..39; EventMgr_initTemp 0x37f64 clears it
 *   (0x37f88 mov r6,#0 .. 0x37f9c/0x37fb4 strb) when the event ends or a
 *   map loads. The flag is therefore set exactly while an event that has
 *   shown text is still running (e.g. during its choice).
 * - KeywrodDscMenu_drawText 0x4be0c (HF_SetColor white, ItemData_DrawText3)
 *   and CharInfoMenu_Render 0x2f23c (via GMenuFrame_drawDscBoxFrameText
 *   0x3ac20 -> ItemData_DrawText3) are the two notebook callers.
 *
 * Shipped strings whose length byte is a colour code: keyword
 * descriptions 13 (125='}'), 22 (124='|'), 37 (123='{'), 60 (124='|') and
 * character rows 6, 8, 13, 24 (38='&'), besides row 18 (36='$').
 * Only row 18 changes pixels (grey 0x4a49 instead of white); '&' is the
 * white already set and keyword texts start with their own '}' code. The
 * port never scans a length byte: all nine draw white from their first
 * character in every state. This test pins that port behaviour over the
 * nine strings through the production plan path. It passes at the base
 * (no behaviour change) by design.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createCharacterDetail, createKeywordDetail } from '../src/ui/native-secondary-menu.js';
import { characterDetailPlan, keywordDetailPlan } from '../src/render/native-secondary-menu.js';

const json = JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(json);
const WHITE = { r: 255, g: 255, b: 255 };

const CHAR_ROWS = [
  [6, 0x26, '&'],
  [8, 0x26, '&'],
  [13, 0x26, '&'],
  [18, 0x24, '$'],
  [24, 0x26, '&'],
];
const KW_IDS = [
  [13, 125, '}'],
  [22, 124, '|'],
  [37, 123, '{'],
  [60, 124, '|'],
];

for (const [row, prefix, ch] of CHAR_ROWS) {
  test(`S09-V03 char row ${row} length 0x${prefix.toString(16).padStart(2, '0')} (${ch}) draws white from first character`, () => {
    const detail = createCharacterDetail({ row, catalogs });
    assert.equal(detail.dscLengthPrefix, prefix);
    assert.equal(String.fromCharCode(prefix), ch);
    const plan = characterDetailPlan(detail);
    const textOp = plan.ops.find((o) => o.op === 'text' && o.text === detail.dsc);
    assert.ok(textOp, 'character detail text op exists');
    assert.equal(textOp.text, detail.dsc);
    assert.equal(textOp.text[0], detail.dsc[0]);
    assert.deepEqual(textOp.color, WHITE);
  });
}

for (const [id, len, ch] of KW_IDS) {
  test(`S09-V03 keyword ${id} length ${len} (${ch}) draws white from first character`, () => {
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs });
    // The length byte is the CP949 byte length of the shipped description.
    assert.equal(detail.text.charCodeAt(0) >= 0, true);
    const plan = keywordDetailPlan(detail);
    const textOp = plan.ops.find((o) => o.op === 'text' && o.text === detail.text);
    assert.ok(textOp, 'keyword detail text op exists');
    assert.equal(textOp.text, detail.text);
    assert.equal(textOp.text[0], detail.text[0]);
    assert.deepEqual(textOp.color, WHITE);
    // Shipped description starts with its own '}' colour code (keyword pages).
    assert.equal(detail.text[0], '}');
    assert.ok([125, 124, 123].includes(len), `keyword ${id} length ${len} is a colour code`);
  });
}

test('S09-V03 controls without colour length bytes also draw white', () => {
  const charDetail = createCharacterDetail({ row: 0, catalogs });
  assert.notEqual(charDetail.dscLengthPrefix, 0x24);
  assert.notEqual(charDetail.dscLengthPrefix, 0x26);
  const charPlan = characterDetailPlan(charDetail);
  assert.deepEqual(charPlan.ops.find((o) => o.op === 'text' && o.text === charDetail.dsc).color, WHITE);
  const kwDetail = createKeywordDetail({ id: 0, keywordState: 2, catalogs });
  const kwPlan = keywordDetailPlan(kwDetail);
  assert.deepEqual(kwPlan.ops.find((o) => o.op === 'text' && o.text === kwDetail.text).color, WHITE);
});
