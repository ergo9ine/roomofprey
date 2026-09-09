/**
 * Approved ROP1-B381 (S08-02): the APK's t/RTGM system-menu labels join
 * words that standard spacing separates; pack 1 serves the spaced standard.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): the VFS bank t/RTGM
 * (record 466) holds id 0 '게임복귀', id 3 '게임종료', id 6 '아이템가방',
 * id 29 '저장중' and id 30 '저장완료' (no 0x20 byte). QuitMenu_drawBg
 * 0x5bb48..0x5bb6c draws RTGM 0..3 (getLinkedText(0,i) @0x5bb54, HF_DrawText
 * @0x5bb6c at x=0x43); QuikSave_OnMsgOpen 0x5b798..0x5b7a0 installs
 * setPopupMsg(0,0x1d,0x50) '저장중'; QuitMenu_ProcessSave 0x5b910..0x5b91c
 * installs setPopupMsg(0,0x1e,0x50) '저장완료'; drawDscBox 0x4add8..0x4adf8
 * paints getLinkedText(0,6) '아이템가방' in the bag overview box. The shipped
 * catalog JSON stays verbatim; pack 1 serves '게임 복귀', '게임 종료',
 * '아이템 가방', '저장 중', '저장 완료' through getUiText (the production
 * path quitRowLabels/menuUiText use), the quit accessible fallback, and the
 * bag-name fallback. The same bank's id 5 '빈슬롯' already rides ROP1-B335.
 * The corrected strings keep their layout: popup 80px holds 41px/52px;
 * quit rows draw ink inside 67..116; the detail box is 218px. Packs 2-6 keep
 * the shipped labels (their banks hardcode their own strings).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadCatalogs, getUiText } from '../src/resources/catalogs.js';
import { createBitmapFont } from '../src/render/font.js';
import { commonNoticeTextWidth } from '../src/render/native-common-notice.js';
import { createQuitMenu, mountQuitMenu } from '../src/ui/native-secondary-menu.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const textWidth = (text) => {
  let w = 0;
  for (const ch of text) { try { w += font.advanceForChar(ch); } catch { w += 8; } }
  return w;
};

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener() {},
      removeEventListener() {},
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  const collect = () => {
    const out = [];
    const walk = (el) => {
      if (!el || typeof el !== 'object') return;
      if (el.tag === 'button') out.push(el.attrs['aria-label']);
      for (const c of el.children ?? []) walk(c);
    };
    walk(root);
    return out;
  };
  return { doc: { createElement: makeEl }, root, collect };
}

test('ROP1-B381 (S08-02): getUiText serves the spaced standard for RTGM 0/3/6/29/30', () => {
  const cases = [
    [0, '게임복귀', '게임 복귀'],
    [3, '게임종료', '게임 종료'],
    [6, '아이템가방', '아이템 가방'],
    [29, '저장중', '저장 중'],
    [30, '저장완료', '저장 완료'],
  ];
  for (const [id, shipped, standard] of cases) {
    assert.equal(raw.rtgm.entries[id].text, shipped, `raw RTGM ${id} keeps ${shipped}`);
    assert.equal(getUiText(catalogs, id), standard, `served RTGM ${id} is ${standard}`);
    assert.ok(!getUiText(catalogs, id).includes(shipped), `served RTGM ${id} drops ${shipped}`);
  }
  // Untouched neighbours stay as shipped.
  assert.equal(getUiText(catalogs, 1), '저장하기', 'RTGM 1 stays as shipped');
  assert.equal(getUiText(catalogs, 2), '도움말', 'RTGM 2 stays as shipped');
  assert.equal(getUiText(catalogs, 5), '빈 슬롯', 'RTGM 5 keeps the B335 spacing');
});

test('ROP1-B381 (S08-02): spaced save labels fit the 80px popup', () => {
  // Production mirror (src/app.js) reads menuUiText -> getUiText; the same
  // served strings are what the popup paints. Popup frame is 80px wide.
  for (const text of ['저장 중', '저장 완료']) {
    assert.ok(commonNoticeTextWidth(text) <= 80, `'${text}' fits the 80px popup (${commonNoticeTextWidth(text)}px)`);
  }
  assert.equal(commonNoticeTextWidth('저장 중'), 41, '저장 중 is 41px');
  assert.equal(commonNoticeTextWidth('저장 완료'), 52, '저장 완료 is 52px');
});

test('ROP1-B381 (S08-02): corrected labels keep their row and box layout', () => {
  // Quit rows: drawn at x=67 in 50x18 zones; the spaced advance (51px)
  // keeps ink inside 67..116 as measured in the repro (joined 44px).
  assert.ok(textWidth('게임 복귀') <= 52, '게임 복귀 advance stays within the row sky');
  assert.ok(textWidth('게임 종료') <= 52, '게임 종료 advance stays within the row sky');
  assert.ok(textWidth('게임 복귀') > textWidth('게임복귀'), 'spaced form is wider than the shipped form');
  // The bag overview description box is 218px wide.
  assert.ok(textWidth('아이템 가방') <= 218, '아이템 가방 fits the 218px detail box');
  for (const text of ['게임 복귀', '게임 종료', '아이템 가방', '저장 중', '저장 완료']) {
    assert.ok(!/^[.,!?;:]/.test(text), `'${text}' does not start with punctuation`);
  }
});

test('ROP1-B381 (S08-02): the pack-1 quit layer names rows with the served spaced text', () => {
  // Production path: app.js quitRowLabels() = [0..3].map(id => getUiText(...)).
  const labels = [0, 1, 2, 3].map((id) => getUiText(catalogs, id));
  const { doc, root, collect } = stubDoc();
  mountQuitMenu(doc, root, createQuitMenu({ selectedIndex: 0 }), { packId: 1 }, null, labels);
  const names = collect();
  assert.deepEqual(names.slice(0, 4), ['게임 복귀', '저장하기', '도움말', '게임 종료'], 'pack-1 mounted rows use the served spaced text');
  assert.equal(names[4], '취소', 'cancel icon still named 취소');
  // The no-labels fallback (pack 1) matches the served text.
  const fallback = stubDoc();
  mountQuitMenu(fallback.doc, fallback.root, createQuitMenu({ selectedIndex: 1 }), { packId: 1 }, null, null);
  assert.deepEqual(fallback.collect().slice(0, 4), ['게임 복귀', '저장하기', '도움말', '게임 종료'], 'pack-1 fallback matches');
});

test('ROP1-B381 (S08-02): packs 2-6 quit naming is unchanged', () => {
  const { doc, root, collect } = stubDoc();
  mountQuitMenu(doc, root, createQuitMenu({ selectedIndex: 0 }), { packId: 2 }, null, null);
  const names = collect();
  assert.deepEqual(names.slice(0, 4), ['quit row 0', 'quit row 1', 'quit row 2', 'quit row 3'], 'packs 2-6 keep the English fallback');
  assert.equal(names[4], 'cancel', 'packs 2-6 cancel keeps the English name');
});

test('ROP1-B381 (S08-02): SERVED_TEXT_OVERRIDES declare every B381 override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [id, vfs, port] of [
    [0, '게임복귀', '게임 복귀'],
    [3, '게임종료', '게임 종료'],
    [6, '아이템가방', '아이템 가방'],
    [29, '저장중', '저장 중'],
    [30, '저장완료', '저장 완료'],
  ]) {
    const o = overrides['t/RTGM']?.[id];
    assert.ok(o, `t/RTGM#${id} must be declared`);
    assert.equal(o.vfs, vfs, `t/RTGM#${id} vfs must equal the raw entry`);
    assert.equal(o.port, getUiText(catalogs, id), `t/RTGM#${id} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B381', `t/RTGM#${id} approved id`);
  }
});

test('ROP1-B381 (S08-02): the markers sit on their sites', () => {
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  const secondarySrc = fs.readFileSync(path.join(ROOT, 'src/ui/native-secondary-menu.js'), 'utf8');
  const panelsSrc = fs.readFileSync(path.join(ROOT, 'src/ui/panels.js'), 'utf8');
  assert.match(catalogsSrc, /\/\/ Approved ROP1-B381 \(S08-02\):/);
  assert.match(appSrc, /\/\/ Approved ROP1-B381 \(S08-02\):/);
  assert.match(secondarySrc, /\/\/ Approved ROP1-B381 \(S08-02\):/);
  assert.match(panelsSrc, /\/\/ Approved ROP1-B381 \(S08-02\):/);
});
