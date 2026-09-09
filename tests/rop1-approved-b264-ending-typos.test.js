/** Approved ROP1-B264 (S11-V02, round 25): corrected ending-page typos.
 *
 * Native: EndData_getDsc 0x4a804 calls CSV_getText 0x4a7a4 as
 * CSV_getText(1, id, 2, 2) — string 2 of the i/RDI1 row — and the sole
 * caller KeywrodDscMenu_drawText (bl at 0x4bed4) draws it verbatim.
 * The shipped rows 14 (위기를 해쳐 나가는) and 15 (당신의 눈에 보인
 * 마지막으로 보인 사람) carry typos. The port serves the corrected
 * wording for those rows only, through getEndingDsc and the ending-detail
 * seam; every other character stays as shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getEndingDsc } from '../src/resources/catalogs.js';
import { createEndingDetail } from '../src/ui/native-secondary-menu.js';

const raw = JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['1'].rows[id].dsc;

const CORRECTED = new Map([
  [14, ['위기를 해쳐 나가는', '위기를 헤쳐 나가는']],
  [15, ['당신의 눈에 보인 마지막으로 보인 사람은', '당신의 눈에 마지막으로 보인 사람은']],
]);

function endingsWith(...ids) {
  const bytes = [0, 0, 0];
  for (const id of ids) bytes[id >> 3] |= 1 << (id & 7);
  return bytes;
}

test('getEndingDsc serves corrected wording for endings 14 and 15', () => {
  for (const [id, [oldWord, newWord]] of CORRECTED) {
    const before = rawDsc(id);
    const after = getEndingDsc(catalogs, id);
    assert.ok(before.includes(oldWord), `ending ${id} raw keeps typo`);
    assert.ok(after.includes(newWord), `ending ${id} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `ending ${id} no longer serves the typo`);
    assert.equal(after, before.replaceAll(oldWord, newWord), `ending ${id} differs only by the correction`);
  }
});

test('ending detail (createEndingDetail) shows corrected text', () => {
  const detail14 = createEndingDetail({ id: 14, endingsBytes: endingsWith(14), catalogs });
  assert.ok(detail14.text.includes('위기를 헤쳐 나가는'), 'ending 14 detail serves corrected wording');
  assert.ok(!detail14.text.includes('해쳐 나가는'), 'ending 14 detail drops the typo');
  const detail15 = createEndingDetail({ id: 15, endingsBytes: endingsWith(15), catalogs });
  assert.ok(detail15.text.includes('당신의 눈에 마지막으로 보인 사람은'), 'ending 15 detail serves corrected wording');
  assert.ok(!detail15.text.includes('눈에 보인 마지막으로 보인'), 'ending 15 detail drops the doubled 보인');
});

test('other endings are served verbatim from the catalog', () => {
  for (let id = 0; id < 18; id++) {
    // Approved ROP1-B319 (S20-05) corrects ending 1 ('두번째');
    // ROP1-B337 + ROP1-B338 correct endings 7 ('안 된다') and 10 ('격앙', '상처 입히는');
    // ROP1-B345 (S17-V02) corrects ending 12 ('시간 낭비').
    if (CORRECTED.has(id) || id === 1 || id === 7 || id === 10 || id === 12) continue;
    assert.equal(getEndingDsc(catalogs, id), rawDsc(id), `ending ${id} unchanged`);
  }
});
