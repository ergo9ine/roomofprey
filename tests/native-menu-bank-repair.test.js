/** Bounded packed-bank repair: actual corpus through canonical getters + consumer seam.
 *
 * Corpus: independent room0 fixture + REAL door registration at world(83,108):
 *   char bytes [68,4,64,17,1] => rows 0,2,6,8,13,15,19 (state1)
 *   keyword bytes [170,128,0,...,2] => state2 IDs 0,1,2,3,4,79
 * Decoded ONLY via the canonical `getSwitchChar` / `getSwitchKeyword`
 * facades (state.js `((byte >>> (6-2*(id&3))) & 3)`); never by re-typing
 * the shift in the test. Consumers are the real component builders and
 * the real `markKeywordRead` facade (existing keyword owner).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'espree';
import {
  createGameState,
  getSwitchChar,
  getSwitchKeyword,
} from '../src/game/state.js';
import {
  getCharacterProfile,
  getKeywordCategory,
  getKeywordDsc,
  getKeywordSubject,
  getProfileName,
  loadCatalogs,
} from '../src/resources/catalogs.js';
import {
  buildCharacterRows,
  buildKeywordEnabledIds,
  createCharacterDetail,
  createCharacterList,
  createKeywordDetail,
  createKeywordMenu,
  keywordCategoryZone,
  keywordKey,
  keywordTouch,
  mountKeywordMenu,
} from '../src/ui/native-secondary-menu.js';
import {
  characterFileEntries,
  markKeywordRead,
  unlockedCharacters,
} from '../src/game/player-actions.js';
import { GameSession } from '../src/game/vm.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));

const CHAR_PACKED = [68, 4, 64, 17, 1];
const KEYWORD_PACKED = [170, 128, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];

/** Decode packed banks through the canonical product getters (the contract). */
function decodedCorpus() {
  const state = createGameState();
  state.charBytes = [...CHAR_PACKED];
  state.keywordBytes = [...KEYWORD_PACKED];
  const charStates = Array.from({ length: 25 }, (_, id) => getSwitchChar(state, id));
  const keywordStates = Array.from({ length: 80 }, (_, id) => getSwitchKeyword(state, id));
  return { charStates, keywordStates };
}

function stubDoc() {
  const makeEl = (tag) => ({
    tag, children: [], attrs: {}, textContent: '', style: {},
    append(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    addEventListener() {}, removeEventListener() {},
    click() {}, replaceChildren() { this.children.length = 0; },
    get firstChild() { return this.children[0] ?? null; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
  });
  const root = makeEl('div');
  return { doc: { createElement: makeEl, createTextNode: (t) => ({ text: t }) }, root };
}

test('corpus packed banks decode to exact rows/IDs in true catalog categories', () => {
  const { charStates, keywordStates } = decodedCorpus();
  // Character rows: exact expected set, all state1 (neighboring packed bits intact).
  assert.deepEqual(charStates.map((v, i) => (v !== 0 ? i : -1)).filter((i) => i >= 0), [0, 2, 6, 8, 13, 15, 19]);
  // Keyword state2: exact expected set incl. high ID79; phantom byte-index 19 absent.
  assert.deepEqual(keywordStates.map((v, i) => (v === 2 ? i : -1)).filter((i) => i >= 0), [0, 1, 2, 3, 4, 79]);
  assert.equal(keywordStates[19], 0);
  // True catalog categories.
  assert.deepEqual([0, 1, 4].map((id) => getKeywordCategory(catalogs, id)), [1, 1, 1]);
  assert.deepEqual([2, 3, 79].map((id) => getKeywordCategory(catalogs, id)), [2, 2, 2]);
  // Consumer seam: component snapshots carry exactly these IDs, ordered state-pass descending.
  assert.deepEqual([...buildKeywordEnabledIds(keywordStates, 1, catalogs)], [4, 1, 0]);
  assert.deepEqual([...buildKeywordEnabledIds(keywordStates, 2, catalogs)], [79, 3, 2]);
  assert.deepEqual([...buildKeywordEnabledIds(keywordStates, 0, catalogs)], []);
  assert.ok(!buildKeywordEnabledIds(keywordStates, 0, catalogs).includes(19));
  assert.ok(!buildKeywordEnabledIds(keywordStates, 1, catalogs).includes(19));
  assert.ok(!buildKeywordEnabledIds(keywordStates, 2, catalogs).includes(19));
  // Character consumer seam keeps row identity + profile mapping.
  const rows = buildCharacterRows(charStates, catalogs);
  assert.deepEqual(rows.map((r) => r.row), [0, 2, 6, 8, 13, 15, 19]);
  assert.deepEqual(rows.map((r) => r.profile), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(rows[0].name, getProfileName(catalogs, getCharacterProfile(catalogs, 0)));
});

test('pointer and keyboard category transitions rebuild identically; non-initial detail validates', () => {
  const { keywordStates } = decodedCorpus();
  const ctx = { keywordStates, catalogs };
  const fromCat1 = createKeywordMenu({ keywordStates, catalogs, category: 1, focus: 'category', revision: 0 });
  assert.deepEqual([...fromCat1.enabledIds], [4, 1, 0]);
  // Keyboard: left from category1 -> category0 (empty), right twice -> category2.
  const kb0 = keywordKey(fromCat1, 4, ctx).state;
  assert.equal(kb0.category, 0);
  assert.deepEqual([...kb0.enabledIds], []);
  assert.equal(kb0.selectedIndex, 0);
  assert.equal(kb0.page, 0);
  const kb2 = keywordKey(fromCat1, 6, ctx).state;
  assert.equal(kb2.category, 2);
  assert.deepEqual([...kb2.enabledIds], [79, 3, 2]);
  assert.equal(kb2.selectedIndex, 0);
  assert.equal(kb2.page, 0);
  // Pointer: touch category2 zone rebuilds to the same frozen list (no stale cat1 IDs).
  const zone2 = keywordCategoryZone(2);
  const pt2 = keywordTouch(fromCat1, zone2.x + 1, zone2.y + 1, ctx);
  assert.equal(pt2.effect, null); // rebuilt inline, keyboard parity
  assert.equal(pt2.state.category, 2);
  assert.deepEqual([...pt2.state.enabledIds], [79, 3, 2]);
  assert.deepEqual([...pt2.state.enabledIds], [...kb2.enabledIds]);
  assert.equal(pt2.state.selectedIndex, 0);
  assert.equal(pt2.state.page, 0);
  // Pointer without context still emits the host-rebuild effect with reset selection.
  const ptBare = keywordTouch(fromCat1, zone2.x + 1, zone2.y + 1, {});
  assert.equal(ptBare.effect?.type, 'keyword-category');
  assert.equal(ptBare.effect?.category, 2);
  assert.equal(ptBare.state.selectedIndex, 0);
  assert.equal(ptBare.state.page, 0);
  // Detail from the non-initial category validates + resolves exact source text.
  const grid = keywordKey(pt2.state, 5, ctx).state; // OK enters grid
  assert.equal(grid.focus, 'grid');
  const targetIndex = [...grid.enabledIds].indexOf(3);
  assert.ok(targetIndex >= 0);
  const atTarget = { ...grid, selectedIndex: targetIndex };
  const opened = keywordKey(atTarget, 5, ctx);
  assert.equal(opened.effect.type, 'open-keyword-detail');
  assert.equal(opened.effect.id, 3);
  assert.equal(opened.effect.markRead, true);
  const detail = createKeywordDetail({ id: 3, keywordState: 2, catalogs, category: 2, listIndex: targetIndex });
  assert.equal(detail.subject, getKeywordSubject(catalogs, 3));
  assert.equal(detail.text, getKeywordDsc(catalogs, 3));
  // DOM contract: buttons carry actual keyword IDs.
  const { doc, root } = stubDoc();
  mountKeywordMenu(doc, root, grid, {}, null);
  const ids = root.children[0].children.filter((c) => c.attrs['data-id'] !== undefined).map((c) => Number(c.attrs['data-id']));
  assert.deepEqual([...ids].sort((a, b) => a - b), [2, 3, 79]);
  assert.ok(!ids.includes(19));
});

test('detail ENTRY flips only its own 2 bits; return preserves frozen order/selection', () => {
  const imageDimensions = {};
  for (const record of manifest.records) {
    if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.images.find((image) => image.id === record.imageIds[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  session.game.charBytes = [...CHAR_PACKED];
  session.game.keywordBytes = [...KEYWORD_PACKED];
  const beforeBytes = [...session.game.keywordBytes];
  const beforeStates = Array.from({ length: 80 }, (_, id) => getSwitchKeyword(session.game, id));
  assert.equal(beforeStates[3], 2);
  const res = markKeywordRead(session, catalogs, 3);
  assert.deepEqual(res, { marked: true, state: 3 });
  const afterStates = Array.from({ length: 80 }, (_, id) => getSwitchKeyword(session.game, id));
  for (let id = 0; id < 80; id++) {
    if (id === 3) assert.equal(afterStates[id], 3);
    else assert.equal(afterStates[id], beforeStates[id], `keyword ${id} preserved`);
  }
  // Packed-byte proof: only byte0 bit-pair for ID3 changed (170 -> 171); byte19 (ID79) untouched.
  assert.equal(session.game.keywordBytes[0], beforeBytes[0] + 1);
  assert.deepEqual(session.game.keywordBytes.slice(1), beforeBytes.slice(1));
  assert.equal(getSwitchKeyword(session.game, 79), 2);
  // Frozen list is NOT re-sorted on read: snapshot before ENTRY is kept on return.
  const { keywordStates } = decodedCorpus();
  const menu = createKeywordMenu({ keywordStates, catalogs, category: 2, focus: 'grid', selectedIndex: 1, revision: 3 });
  assert.deepEqual([...menu.enabledIds], [79, 3, 2]);
  assert.deepEqual([...menu.enabledIds], [79, 3, 2]); // return trip keeps ENTRY snapshot
  assert.equal(menu.selectedIndex, 1);
  assert.equal(menu.page, 0);
});

test('character state1/2 visibility + row->profile detail; transfer stays state1-only', () => {
  const { charStates } = decodedCorpus();
  assert.ok(charStates.every((v) => v === 0 || v === 1)); // corpus has no state2; visibility covers both
  const withState2 = [...charStates];
  withState2[5] = 2;
  const rows = buildCharacterRows(withState2, catalogs);
  assert.ok(rows.some((r) => r.row === 5 && r.state === 2)); // state2 stays visible/red in normal list
  const detail = createCharacterDetail({ row: 0, listIndex: 0, page: 0, catalogs });
  assert.equal(detail.profile, getCharacterProfile(catalogs, 0));
  assert.equal(detail.name, getProfileName(catalogs, detail.profile));
  const list = createCharacterList({ rows: buildCharacterRows(charStates, catalogs) });
  assert.equal(list.pageCount, 2); // 7 rows over 5/page; page follows selection
  // Transfer facade unchanged: strictly state1.
  const snap = { switches: { char: [...CHAR_PACKED], keywords: [...KEYWORD_PACKED] } };
  const transfer = unlockedCharacters(snap, catalogs);
  assert.deepEqual(transfer.map((e) => e.row), [0, 2, 6, 8, 13, 15, 19]);
  const normal = characterFileEntries(snap, catalogs, {});
  assert.deepEqual(normal.map((e) => e.row), [0, 2, 6, 8, 13, 15, 19]);
  const with2 = { switches: { char: [...CHAR_PACKED], keywords: [...KEYWORD_PACKED] } };
  with2.switches.char = [...CHAR_PACKED];
  // Flip row5 to state2 in packed form: byte1 covers ids4..7; id5 0->2 sets bits5..4 to 10.
  with2.switches.char[1] = with2.switches.char[1] | (2 << (6 - 2 * (5 & 3)));
  const transfer2 = unlockedCharacters(with2, catalogs);
  assert.ok(!transfer2.some((e) => e.row === 5)); // state2 excluded from transfer
  assert.ok(characterFileEntries(with2, catalogs, {}).some((e) => e.row === 5 && e.state === 2));
});

function stripComments(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true, comment: true });
  let result = source;
  for (let i = ast.comments.length - 1; i >= 0; i--) {
    const [start, end] = ast.comments[i].range;
    result = result.slice(0, start) + ' '.repeat(end - start) + result.slice(end);
  }
  return result;
}

test('no static fake controls or test hooks in keyword product mounts', async () => {
  const { default: fsPromises } = await import('node:fs/promises');
  const ui = await fsPromises.readFile(new URL('../src/ui/native-secondary-menu.js', import.meta.url), 'utf8');
  const app = await fsPromises.readFile(new URL('../src/app.js', import.meta.url), 'utf8');
  for (const [name, code] of [['native-secondary-menu.js', ui], ['app.js', app]]) {
    const stripped = stripComments(code);
    assert.ok(!stripped.includes('data-testid'), `${name}: no test-id hooks`);
    assert.ok(!stripped.includes('__test'), `${name}: no test mutation hooks`);
    assert.ok(!stripped.includes('phantom'), `${name}: no phantom accomplices`);
  }
  for (const marker of ['data-testid', '__test', 'phantom']) {
    for (const snippet of [
      `const url = 'https://example.invalid'; root.setAttribute('${marker}', 'value');`,
      `const open = '/*'; root.setAttribute('${marker}', 'value'); const close = '*/';`,
      `const re = /https:\\/\\//; const hook = '${marker}';`,
      `const tpl = \`// literal\`; const hook = '${marker}';`,
    ]) {
      const stripped = stripComments(snippet);
      assert.ok(stripped.includes(marker), `negative control: retains ${marker} after comment-like literal`);
      assert.throws(() => {
        assert.ok(!stripped.includes(marker), 'must reject forbidden marker');
      }, /must reject forbidden marker/);
    }
  }
  const { doc, root } = stubDoc();
  const { keywordStates } = decodedCorpus();
  const menu = createKeywordMenu({ keywordStates, catalogs, category: 2, focus: 'grid', revision: 0 });
  mountKeywordMenu(doc, root, menu, {}, null);
  const actions = root.children[0].children.map((c) => c.attrs['data-action']).filter((a) => a !== undefined);
  assert.ok(actions.every((a) => ['keyword-category', 'keyword-select', 'keyword-confirm', 'cancel'].includes(String(a))));
});
