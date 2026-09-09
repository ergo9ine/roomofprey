import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import {
  createCharacterList,
  buildCharacterRows,
  createCharacterDetail,
  createKeywordMenu,
  createKeywordDetail,
  createOptionsMenu,
  createHelpMenu,
  createQuitMenu,
  mountCharacterList,
  mountCharacterDetail,
  mountKeywordMenu,
  mountKeywordDetail,
  mountOptionsMenu,
  mountHelpMenu,
  mountQuitMenu,
  characterListKey,
  keywordTouch,
  keywordCategoryZone,
  createMenuOwner,
} from '../src/ui/native-secondary-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { loadFunctions } from './helpers/host-input-source.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

function stubDoc() {
  const listeners = new Map();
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
      addEventListener(type, fn) {
        if (!listeners.has(el)) listeners.set(el, {});
        listeners.get(el)[type] = fn;
      },
      removeEventListener(type) {
        if (listeners.has(el)) delete listeners.get(el)[type];
      },
      click() { listeners.get(el)?.click?.(); },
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
  return {
    doc: { createElement: makeEl },
    root,
    collect() {
      const out = { buttons: [], statuses: [] };
      const walk = (el) => {
        if (!el || typeof el !== 'object') return;
        if (el.tag === 'button') out.buttons.push(el);
        if (el.tag === 'p' && (el.attrs?.role === 'status' || el.attrs?.['role'] === 'status')) out.statuses.push(el);
        for (const c of el.children ?? []) walk(c);
      };
      walk(root);
      return out;
    },
  };
}

const hasHangul = (s) => /[\uAC00-\uD7A3]/.test(String(s));
const isEnglishDeveloper = (s) => /option row|options back|previous help|next help|close help|quit menu row|character list|keyword category|character row|previous keyword|next keyword|previous keyword page|next keyword page|close character|close keyword|cancel(?!.*[\uAC00-\uD7A3])/.test(String(s));

// S08-02: OptionMenu_Render 0x5af0c draws only the note art, five Korean rows (t/RTCM 0..3,5 plus ON/OFF/기본/단어) and the cancel icon;
// HelpMenu_Render 0x49d1c draws only topic title/body (t/RTH_TOUCH) plus version literal;
// QuitMenu_drawBg 0x5bae8 draws t/RTGM 0..3 (게임복귀, 저장하기, 도움말, 게임종료) plus the cancel icon.
// No English developer sentence exists in the ELF.
// S08-02 review: OptionMenu_drawBg 0x5abec loads _optionMenu.sel[3] at 0x5ae98 (ldrb ip,[r3,#3]),
// computes step=value+1 at 0x5aea0 (add ip,ip,#1) and calls OptionMenu_drawStep 0x5ab28 to paint
// 1..5 filled step bars out of 5 (optionsPlan bars: filled i < value+1). The internal OPTION_FPS
// table [6,10,14,18,22] at 0x77f08 passed to MyTimer_setDefaultFPS 0x56720 (OptionMenu_SetValue
// 0x5af8c..0x5af94) is never drawn; the accessible name must be the drawn step value+1.
test('S08-02: Options 1 puts no status and names rows with the drawn Korean text (pack 1)', () => {
  const { doc, root, collect } = stubDoc();
  const state = createOptionsMenu({ options: [5, 0, 1, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 1 });
  mountOptionsMenu(doc, root, state, { packId: 1 });
  // Move selection: remount with a different row (the production host rebuilds the mount per transition).
  const { root: root2, doc: doc2 } = stubDoc();
  const state2 = createOptionsMenu({ options: [5, 0, 1, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 2 });
  mountOptionsMenu(doc2, root2, state2, { packId: 1 });
  const c1 = collect();
  assert.deepEqual(c1.statuses, [], 'no role=status on first mount');
  const labels = c1.buttons.map((b) => b.attrs['aria-label']);
  assert.deepEqual(labels.slice(0, 5), ['사운드 ON', '배경음 ON', '효과음 OFF', '속도 4', '텍스트 기본'], `row labels: ${JSON.stringify(labels)}`);
  assert.equal(labels[5], '취소');
  assert.ok(!labels.some(isEnglishDeveloper), `no English developer label: ${JSON.stringify(labels)}`);
  const c2 = (() => {
    const out = { buttons: [], statuses: [] };
    const walk = (el) => {
      if (!el || typeof el !== 'object') return;
      if (el.tag === 'button') out.buttons.push(el);
      if (el.tag === 'p' && el.attrs?.role === 'status') out.statuses.push(el);
      for (const c of el.children ?? []) walk(c);
    };
    walk(root2);
    return out;
  })();
  assert.deepEqual(c2.statuses, [], 'no role=status after selection change');
});

test('S08-02: Help 1 puts no status, help arrows/close are Korean, body not exposed (pack 1)', () => {
  const { doc, root, collect } = stubDoc();
  const state = createHelpMenu({ topic: 0, page: 1, phase: 'ingame' });
  mountHelpMenu(doc, root, state, { packId: 1 });
  const c = collect();
  assert.deepEqual(c.statuses, [], 'no role=status');
  const labels = c.buttons.map((b) => b.attrs['aria-label']);
  // Topic arrows, page halves (pageCount 2) and close.
  assert.deepEqual(labels.slice(0, 5), ['이전 항목', '다음 항목', '이전 쪽', '다음 쪽', '닫기'], `help labels: ${JSON.stringify(labels)}`);
  assert.ok(!labels.some(isEnglishDeveloper));
  assert.ok(!labels.some((l) => String(l).includes('page') && /[a-z]/i.test(String(l))), 'no page sentence');
  // Body text is not exposed as a button label.
  assert.ok(!labels.some((l) => String(l).includes('밀실을 조사')), 'help body not exposed');
});

test('S08-02: Quit 1 puts no status and names rows with the drawn RTGM text (pack 1)', () => {
  const { doc, root, collect } = stubDoc();
  const state = createQuitMenu({ selectedIndex: 0 });
  // Approved ROP1-B381 (S08-02) retarget: the host passes the spaced labels
  // getUiText now serves ('게임 복귀' / '게임 종료'), and the pack-1 fallback
  // matches them.
  const rtcm = ['게임 복귀', '저장하기', '도움말', '게임 종료'];
  mountQuitMenu(doc, root, state, { packId: 1 }, null, rtcm);
  const c = collect();
  assert.deepEqual(c.statuses, [], 'no role=status');
  const labels = c.buttons.map((b) => b.attrs['aria-label']);
  assert.deepEqual(labels.slice(0, 4), rtcm);
  assert.equal(labels[4], '취소');
  assert.ok(!labels.some(isEnglishDeveloper));
  // Fallback without labels is also Korean when packId is 1.
  const { doc: doc2, root: root2 } = stubDoc();
  mountQuitMenu(doc2, root2, createQuitMenu({ selectedIndex: 3 }), { packId: 1 }, null, null);
  const labels2 = [];
  const walk = (el) => {
    if (el?.tag === 'button') labels2.push(el.attrs['aria-label']);
    for (const ch of el?.children ?? []) walk(ch);
  };
  walk(root2);
  assert.deepEqual(labels2.slice(0, 4), rtcm);
});

test('S08-02: Character and keyword lists put no status and use Korean names (pack 1, S12 surface)', async () => {
  const charStates = new Array(25).fill(0);
  charStates[0] = 1; charStates[2] = 1; charStates[3] = 2; charStates[5] = 2; charStates[8] = 1; charStates[9] = 1; charStates[10] = 1;
  const rows = buildCharacterRows(charStates, catalogs);
  const list = createCharacterList({ rows });
  const { doc, root, collect } = stubDoc();
  mountCharacterList(doc, root, list, { packId: 1 });
  const c = collect();
  assert.deepEqual(c.statuses, [], 'character list puts no status');
  const labels = c.buttons.map((b) => b.attrs['aria-label']);
  assert.ok(labels.length >= 2);
  assert.ok(labels.slice(0, 5).every(hasHangul), `character rows Korean: ${JSON.stringify(labels)}`);
  assert.ok(!labels.some(isEnglishDeveloper), `no English: ${JSON.stringify(labels)}`);
  assert.ok(labels.some((l) => l === '취소'));

  // Build a keyword menu with 30 enabled ids (2 pages) to include page bars.
  const ids = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) ids.push(id);
  const kwStates = new Array(80).fill(0);
  for (const id of ids.slice(0, 30)) kwStates[id] = 2;
  const kw = createKeywordMenu({ keywordStates: kwStates, catalogs, category: 1, focus: 'grid' });
  const kdoc = stubDoc();
  mountKeywordMenu(kdoc.doc, kdoc.root, kw, { packId: 1, keywordStates: kwStates });
  const kc = kdoc.collect();
  assert.deepEqual(kc.statuses, [], 'keyword list puts no status');
  const klabels = kc.buttons.map((b) => b.attrs['aria-label']);
  assert.ok(klabels.some((l) => l === '탈출을 위한 힌트' || l === '범인 추리의 단서' || l === '기능 및 시스템 정보'), `category hints: ${JSON.stringify(klabels)}`);
  assert.ok(klabels.some((l) => l === '이전 항목'));
  assert.ok(klabels.some((l) => l === '다음 항목'));
  assert.ok(klabels.some((l) => l === '이전 쪽'));
  assert.ok(klabels.some((l) => l === '취소'));
  assert.ok(!klabels.some(isEnglishDeveloper), `no English keyword label: ${JSON.stringify(klabels)}`);
});

// S08-02 review: OptionMenu_drawBg 0x5abec: value 0..4 at 0x5ae98, step=value+1 at 0x5aea0,
// OptionMenu_drawStep 0x5ab28 paints 1..5 filled bars. OPTION_FPS [6,10,14,18,22] at 0x77f08
// (MyTimer_setDefaultFPS 0x56720 via OptionMenu_SetValue 0x5af8c..0x5af94) is internal only.
test('S08-02 review: Option row 3 names the drawn speed step 1..5 (not the internal FPS table)', () => {
  for (let value = 0; value < 5; value++) {
    const { doc, root, collect } = stubDoc();
    const state = createOptionsMenu({ options: [5, 0, 1, value, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 3 });
    mountOptionsMenu(doc, root, state, { packId: 1 });
    const labels = collect().buttons.map((b) => b.attrs['aria-label']);
    assert.equal(labels[3], `속도 ${value + 1}`, `value ${value} -> step ${value + 1}: ${JSON.stringify(labels)}`);
    assert.equal(labels[3].includes('undefined'), false, 'no undefined for valid values');
  }
  // Out-of-range row 3 values are rejected instead of emitting '속도 undefined'.
  const bad = stubDoc();
  const badState = createOptionsMenu({ options: [5, 0, 1, 5, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 3 });
  assert.throws(() => mountOptionsMenu(bad.doc, bad.root, badState, { packId: 1 }),
    /speed index 0\.\.4/, 'row 3 value 5 is outside the drawn step range 0..4');
  const bad2 = stubDoc();
  const badState2 = createOptionsMenu({ options: [5, 0, 1, -1, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 3 });
  assert.throws(() => mountOptionsMenu(bad2.doc, bad2.root, badState2, { packId: 1 }),
    /speed index 0\.\.4/, 'row 3 value -1 is outside the drawn step range 0..4');
});

// S08-02 review: CharInfoMenu_OnMsgOpen 0x2f5a4 (AnyPointOK dismiss) and KeywordDscMenu_OnMsgOpen
// 0x4bdac draw only the detail art/name; the pack-1 dismiss surface is named '닫기' with no status.
test('S08-02 review: Character and keyword details use packId gate (pack 1 Korean vs pack 2 English)', () => {
  const charDetail = createCharacterDetail({ row: 0, catalogs });
  const k1 = stubDoc();
  mountCharacterDetail(k1.doc, k1.root, charDetail, { packId: 1 });
  const k1c = k1.collect();
  assert.deepEqual(k1c.statuses, [], 'char detail pack 1 has no status');
  assert.equal(k1c.buttons[0].attrs['aria-label'], '닫기', `char detail pack1 label: ${JSON.stringify(k1c.buttons.map((b) => b.attrs['aria-label']))}`);
  const k2 = stubDoc();
  mountCharacterDetail(k2.doc, k2.root, charDetail, { packId: 2 });
  const k2c = k2.collect();
  assert.equal(k2c.statuses.length, 1, 'char detail pack 2 keeps developer status');
  assert.ok(String(k2c.buttons[0].attrs['aria-label']).startsWith('close character detail'), 'char detail pack2 English label');
  assert.notEqual(k2c.buttons[0].attrs['aria-label'], '닫기');

  const kwDetail = createKeywordDetail({ id: 0, keywordState: 2, catalogs, packId: 1 });
  const w1 = stubDoc();
  mountKeywordDetail(w1.doc, w1.root, kwDetail, { packId: 1 });
  const w1c = w1.collect();
  assert.deepEqual(w1c.statuses, [], 'keyword detail pack 1 has no status');
  assert.equal(w1c.buttons[0].attrs['aria-label'], '닫기');
  const w2 = stubDoc();
  mountKeywordDetail(w2.doc, w2.root, kwDetail, { packId: 2 });
  const w2c = w2.collect();
  assert.equal(w2c.statuses.length, 1, 'keyword detail pack 2 keeps developer status');
  assert.ok(String(w2c.buttons[0].attrs['aria-label']).startsWith('close keyword detail'), 'keyword detail pack2 English label');
});

// S08-02 review: production host syncSecondaryLayer in src/app.js must pass GAME_PACK.id as
// packId into every secondary mount — reverting src/app.js must break this test.
// Provenance: src/app.js:5509 mountCharacterDetail, :5532 mountKeywordDetail, :5569 mountQuitMenu.
test('S08-02 review: syncSecondaryLayer passes GAME_PACK.id as packId into detail and quit mounts', () => {
  const charStates = new Array(25).fill(0);
  charStates[0] = 1;
  const rows = buildCharacterRows(charStates, catalogs);
  const charDetail = createCharacterDetail({ row: 0, catalogs });
  const kwDetail = createKeywordDetail({ id: 0, keywordState: 2, catalogs, packId: 1 });
  const quitState = createQuitMenu({ selectedIndex: 0 });
  const charList = createCharacterList({ rows });
  const owner = createMenuOwner('s08-review-host');
  const cases = [
    { kind: 'char', leaf: charList, detail: charDetail, mountKey: 'mountCharacterDetail' },
    { kind: 'keyword', leaf: createKeywordMenu({ keywordStates: new Array(80).fill(0), catalogs, category: 1 }), detail: kwDetail, mountKey: 'mountKeywordDetail' },
    { kind: 'quit', leaf: quitState, detail: null, mountKey: 'mountQuitMenu' },
  ];
  for (const packId of [1, 2]) {
    for (const c of cases) {
      const { doc, layer } = menuDocument();
      let captured = null;
      const mount = (_doc, _layer, _state, actions) => { captured = actions; return { unmount() {} }; };
      const ctx = vm.createContext({
        GAME_PACK: { id: packId },
        document: doc,
        secondary: { kind: c.kind, leaf: c.leaf, detail: c.detail, owner },
        secondaryMount: null, secondaryMountSig: null,
        secondarySignature: () => 'review-host',
        ensureSecondaryLayer: () => layer,
        mountCharacterDetail: mount,
        mountKeywordDetail: mount,
        mountQuitMenu: mount,
        mountCharacterList: mount,
        mountKeywordMenu: mount,
        mountOptionsMenu: mount,
        mountHelpMenu: mount,
        quitRowLabels: () => null,
        eventLogicalPoint: () => ({ x: 0, y: 0 }),
        unlockAudio: () => {},
        secondaryTouchAt: () => {},
        closeSecondaryDetail: () => {},
        secondaryCancel: () => {},
        secondaryHelpTopic: () => {},
        secondaryHelpPage: () => {},
        secondaryOptionsCommit: () => {},
        secondaryQuitAction: () => {},
        keywordPlanContext: () => ({ keywordStates: null }),
        console,
      });
      loadFunctions(ctx, ['syncSecondaryLayer', 'eventLogicalPoint']);
      ctx.syncSecondaryLayer();
      assert.ok(captured, `${c.kind} mount was called (packId=${packId})`);
      assert.equal(captured.packId, packId, `${c.kind} ${c.mountKey} receives packId ${packId}`);
    }
  }
});

// S08-02 round 3: pack 1 mounts write no role=status (CharMenu_OnMsgOpen 0x2f9b4,
// KeywordMenu_OnMsgOpen 0x4cf4c draw art only); headless oracles need the live
// selection from non-announced data-* hooks instead of the removed status text.
test('S08-02 round 3: pack-1 char/keyword mounts expose non-announced selection data-* and write no status', () => {
  const charStates = new Array(25).fill(0);
  charStates[0] = 1; charStates[2] = 1; charStates[3] = 2; charStates[5] = 2; charStates[8] = 1; charStates[9] = 1; charStates[10] = 1;
  const rows = buildCharacterRows(charStates, catalogs);
  const list = createCharacterList({ rows });
  const first = stubDoc();
  mountCharacterList(first.doc, first.root, list, { packId: 1 });
  const wrapAttrs = (root) => (root.children[0]?.attrs ?? {});
  assert.deepEqual(first.collect().statuses, [], 'char list pack 1 writes no status');
  assert.equal(wrapAttrs(first.root)['data-selected-index'], String(list.selectedIndex), 'char hook carries selectedIndex');
  assert.equal(wrapAttrs(first.root)['data-selected-row'], String(rows[list.selectedIndex].row), 'char hook carries selected row');
  assert.equal(wrapAttrs(first.root)['data-total'], String(rows.length), 'char hook carries total');
  assert.equal(wrapAttrs(first.root)['data-page'], String(list.page), 'char hook carries page');
  assert.equal(wrapAttrs(first.root)['data-page-count'], String(list.pageCount), 'char hook carries pageCount');
  const confirm = first.collect().buttons.find((b) => b.attrs['data-action'] === 'char-confirm');
  assert.ok(confirm, 'char-confirm button mounted');
  assert.equal(confirm.attrs['data-list-index'], String(list.selectedIndex), 'char-confirm marks the hooked selection');
  // Production key path: ArrowDown (-2) advances the selection; the hook must follow.
  const stepped = characterListKey(list, -2).state;
  const second = stubDoc();
  mountCharacterList(second.doc, second.root, stepped, { packId: 1 });
  assert.equal(wrapAttrs(second.root)['data-selected-index'], String(stepped.selectedIndex), 'char hook follows key selection');
  assert.equal(wrapAttrs(second.root)['data-selected-row'], String(rows[stepped.selectedIndex].row), 'char hook row follows key selection');
  // Pack 2 keeps the developer status and exposes no hook.
  const third = stubDoc();
  mountCharacterList(third.doc, third.root, list, { packId: 2 });
  assert.equal(third.collect().statuses.length, 1, 'char list pack 2 keeps developer status');
  assert.equal(wrapAttrs(third.root)['data-selected-index'], undefined, 'char hook is pack-1 only');

  const ids1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) ids1.push(id);
  const kwStates = new Array(80).fill(0);
  for (const id of ids1.slice(0, 30)) kwStates[id] = 2;
  const kw = createKeywordMenu({ keywordStates: kwStates, catalogs, category: 1, focus: 'grid' });
  const kwDoc = stubDoc();
  mountKeywordMenu(kwDoc.doc, kwDoc.root, kw, { packId: 1, keywordStates: kwStates });
  assert.deepEqual(kwDoc.collect().statuses, [], 'keyword menu pack 1 writes no status');
  assert.equal(wrapAttrs(kwDoc.root)['data-category'], String(kw.category), 'keyword hook carries category');
  assert.equal(wrapAttrs(kwDoc.root)['data-selected-index'], String(kw.selectedIndex), 'keyword hook carries selectedIndex');
  assert.equal(wrapAttrs(kwDoc.root)['data-count'], String(kw.enabledIds.length), 'keyword hook carries count');
  const kwConfirm = kwDoc.collect().buttons.find((b) => b.attrs['data-action'] === 'keyword-confirm');
  assert.ok(kwConfirm, 'keyword-confirm button mounted');
  assert.equal(kwConfirm.attrs['data-list-index'], String(kw.selectedIndex), 'keyword-confirm marks the hooked selection');
  // Production touch path: tapping category zone 2 selects it; the hook must follow.
  const zone = keywordCategoryZone(2);
  const tapped = keywordTouch(kw, zone.x + 1, zone.y + 1, { packId: 1, keywordStates: kwStates, catalogs }).state;
  assert.equal(tapped.category, 2, 'category touch selects category 2');
  const kwDoc2 = stubDoc();
  mountKeywordMenu(kwDoc2.doc, kwDoc2.root, tapped, { packId: 1, keywordStates: kwStates });
  assert.equal(wrapAttrs(kwDoc2.root)['data-category'], '2', 'keyword hook follows category touch');
  const kwDoc3 = stubDoc();
  mountKeywordMenu(kwDoc3.doc, kwDoc3.root, kw, { packId: 2, keywordStates: kwStates });
  assert.equal(kwDoc3.collect().statuses.length, 1, 'keyword menu pack 2 keeps developer status');
  assert.equal(wrapAttrs(kwDoc3.root)['data-category'], undefined, 'keyword hook is pack-1 only');
});

// S08-02 round 4: GMenuFrame_OpenShortMenu 0x3b26c (cmp r0,#0x37 -> 0x3b2a0)
// opens the short menu with no count guard, and CharMenu_OnMsgOpen 0x2f940..0x2f9b4
// has no count check either. src/app.js builds the pack-1 empty character leaf
// {kind:'char-list', rows:[], selectedIndex:-1, page:0, pageCount:1} for that
// arm; mountCharacterList must mount it (cancel control only) without throwing.
test('S08-02 round 4: pack-1 empty character leaf mounts with only the cancel button', () => {
  const leaf = Object.freeze({ kind: 'char-list', rows: Object.freeze([]), selectedIndex: -1, page: 0, pageCount: 1 });
  const { doc, root, collect } = stubDoc();
  assert.doesNotThrow(() => mountCharacterList(doc, root, leaf, { packId: 1 }), 'empty leaf mount must not throw');
  const c = collect();
  assert.deepEqual(c.statuses, [], 'no role=status on empty leaf');
  assert.equal(c.buttons.length, 1, `exactly one button: ${JSON.stringify(c.buttons.map((b) => b.attrs))}`);
  assert.equal(c.buttons[0].attrs['data-action'], 'cancel');
  assert.equal(c.buttons[0].attrs['aria-label'], '취소');
  const wrapAttrs = root.children[0]?.attrs ?? {};
  assert.equal(wrapAttrs['data-selected-index'], '-1', 'selection hook still records the empty index');
  assert.equal(wrapAttrs['data-selected-row'], undefined, 'no selected-row hook without a selected entry');
  assert.equal(wrapAttrs['data-total'], '0', 'total hook records zero rows');
});
