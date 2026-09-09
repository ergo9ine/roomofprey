/**
 * S20-V01 (no behaviour change): Approved ROP1-B327 also removes the
 * shipped doubled word in help '기본 조작' line 3 ('인물파일파일' ->
 * '인물 파일'). This file pins the already-correct served behaviour so
 * the marker amendment has a production-path guard; it passes at the
 * base too.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): HelpMenu_setText
 * 0x499e8..0x49a18 selects bank-3 entry topic+8 via getLinkedText
 * 0x5dc44 (no transform), so topic 1 serves t/RTH_TOUCH entry 9
 * verbatim, whose line 3 ships '\아이콘3번째$: 인물파일파일'.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { getHelpBody, getHelpEntry } from '../src/resources/native-help-text.js';

test('S20-V01: help 기본 조작 line 3 serves 인물 파일 once and no doubled 파일파일', () => {
  const body = getHelpBody(1);
  // ROP1-B382 (S08-03, landed in L91) spaces this line's icon label: '아이콘 3번째'.
  assert.equal(body.split(';')[2], '\\아이콘 3번째$: 인물 파일', 'third authored line serves 인물 파일');
  assert.ok(!body.includes('파일파일'), 'body has no doubled 파일파일');
  assert.equal(body.split('인물 파일').length - 1, 1, '인물 파일 appears exactly once');
  assert.equal(body.split('키워드 파일').length - 1, 1, '키워드 파일 appears exactly once');
  assert.equal(getHelpEntry(9).byteOffset, 243, 'entry 9 framing unchanged');
});
