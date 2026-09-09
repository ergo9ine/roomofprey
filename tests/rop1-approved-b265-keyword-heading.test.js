/** Approved ROP1-B265 (S11-V03, round 25): keyword page headings follow list/popup names.
 *
 * Native: KeywordData_getSubject 0x4a854 returns string 0 of the
 * i/RDI6_touch row (used by KeywordMenu_drawBg, bl at 0x4ccc8, and
 * EventMgr_drawEvtPopup, bl at 0x3646c); the first segment of string 1
 * (KeywordData_getDsc 0x4a840) is the heading KeywrodDscMenu_drawText
 * (bl at 0x4be3c) draws on the keyword page. Rows 38, 54, 79 store
 * different titles in the two strings. The port heads those pages with
 * the list/popup name; the list rows, popups and page bodies stay
 * unchanged, and the second '지애의 비밀' keyword (64) is untouched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getKeywordDsc, getKeywordSubject } from '../src/resources/catalogs.js';
import { createKeywordDetail } from '../src/ui/native-secondary-menu.js';

const raw = JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;
const rawSubject = (id) => raw.groups['6'].rows[id].subject;

function headingOf(dsc) {
  assert.ok(dsc.startsWith('}'), 'dsc starts with the heading marker');
  const semi = dsc.indexOf(';');
  assert.ok(semi > 1, 'dsc carries a heading segment');
  return dsc.slice(1, semi);
}

const CHANGED = new Map([
  [38, ['}움직인 작은 방;', '}움직인 작은방;']],
  [54, ['}지애의 비밀;', '}지애의 비밀?;']],
  [79, ['}퀵 세이브;', '}퀵세이브;']],
]);

test('for every keyword the page heading equals its list/popup name', () => {
  for (let id = 0; id < 80; id++) {
    assert.equal(headingOf(getKeywordDsc(catalogs, id)), getKeywordSubject(catalogs, id), `kw${id} heading follows subject`);
  }
});

test('keyword pages 38, 54, 79 head with the list/popup name', () => {
  for (const [id, [oldHeading, newHeading]] of CHANGED) {
    const before = rawDsc(id);
    const after = getKeywordDsc(catalogs, id);
    assert.ok(before.includes(oldHeading), `kw${id} raw keeps old heading`);
    assert.equal(after, before.replaceAll(oldHeading, newHeading), `kw${id} differs only by the heading`);
    assert.equal(getKeywordSubject(catalogs, id), rawSubject(id), `kw${id} subject unchanged`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(headingOf(detail.text), detail.subject, `kw${id} page heading follows subject`);
  }
});

test('the second 지애의 비밀 keyword (64) keeps its heading', () => {
  assert.equal(getKeywordSubject(catalogs, 64), '지애의 비밀');
  // Approved ROP1-B318 (S20-04) corrects the body '알콜중독' to
  // '알코올중독'; the heading still follows the subject.
  // Approved ROP1-B389 (S12-03) and ROP1-B391 (S12-V01) correct the
  // body '그만 두었을' to '그만두었을' and '오래 전에' to '오래전에'.
  assert.equal(getKeywordDsc(catalogs, 64), rawDsc(64).replaceAll('알콜중독', '알코올중독').replaceAll('그만 두었을', '그만두었을').replaceAll('오래 전에', '오래전에'));
  assert.equal(headingOf(getKeywordDsc(catalogs, 64)), '지애의 비밀');
});

test('list names and page bodies are unchanged (except approved kw42/kw64/kw14/kw69)', () => {
  for (let id = 0; id < 80; id++) {
    if (id === 42 || id === 14 || id === 69) continue;
    assert.equal(getKeywordSubject(catalogs, id), rawSubject(id), `kw${id} subject unchanged`);
  }
  // Approved ROP1-B319 (S20-05): keyword 42 serves '두 사람' in the list
  // name and the page heading together.
  assert.equal(getKeywordSubject(catalogs, 42), '두 사람의 죽음', 'kw42 subject serves 두 사람');
  assert.equal(headingOf(getKeywordDsc(catalogs, 42)), getKeywordSubject(catalogs, 42),
    'kw42 heading follows the corrected subject');
  // Approved ROP1-B336 (S11-V01): keywords 14 and 69 serve the spaced
  // subjects in the list name and the page heading together.
  assert.equal(getKeywordSubject(catalogs, 14), '낙서 뒤 단어', 'kw14 subject serves 낙서 뒤 단어');
  assert.equal(headingOf(getKeywordDsc(catalogs, 14)), getKeywordSubject(catalogs, 14),
    'kw14 heading follows the corrected subject');
  assert.equal(getKeywordSubject(catalogs, 69), '벽의 긁힌 자국', 'kw69 subject serves 벽의 긁힌 자국');
  assert.equal(headingOf(getKeywordDsc(catalogs, 69)), getKeywordSubject(catalogs, 69),
    'kw69 heading follows the corrected subject');
  for (const id of CHANGED.keys()) {
    const before = rawDsc(id);
    const after = getKeywordDsc(catalogs, id);
    assert.equal(after.slice(after.indexOf(';')), before.slice(before.indexOf(';')), `kw${id} body unchanged`);
  }
});
