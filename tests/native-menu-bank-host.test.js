/** Actual host packed-bank seam: real app.js supply functions, real corpus snapshot.
 *
 * Executes the genuine `decodePacked2` / `secondarySourceIngame` /
 * `keywordPlanContext` / `rebuildKeywordCategory` / `runSecondaryEffect` /
 * `keywordEntryState` / `openKeywordDetail` / `closeSecondaryDetail` source
 * (espree-extracted from `src/app.js`, never re-typed) in a vm sandbox
 * against a real GameSession holding the actual packed corpus banks:
 *   char [68,4,64,17,1] / keywords [170,128,0,...,2].
 * Real `buildKeywordEnabledIds` / `advanceOwner` / `restampState` /
 * `createKeywordDetail` / `markKeywordRead` facades are injected; paint and
 * profile side-channels are inert stubs. No product test hooks.
 *
 * Each case FAILS on the pre-repair host: raw/padded bytes in the supply,
 * a no-op `keyword-category` effect (stale first-category list retained),
 * or first-opened-whitelist detail validation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { GameSession } from '../src/game/vm.js';
import { getSwitchKeyword } from '../src/game/state.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  advanceOwner,
  buildKeywordEnabledIds,
  createKeywordDetail,
  createKeywordMenu,
  createMenuOwner,
  restampState,
} from '../src/ui/native-secondary-menu.js';
import { markKeywordRead as markKeywordReadFacade } from '../src/game/player-actions.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

const CHAR_PACKED = [68, 4, 64, 17, 1];
const KEYWORD_PACKED = [170, 128, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];

/** Real session snapshot carrying the actual packed corpus banks. */
function corpusSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  session.game.charBytes = [...CHAR_PACKED];
  session.game.keywordBytes = [...KEYWORD_PACKED];
  return session;
}

function extractedHostBankFunctions() {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const names = new Set([
    'decodePacked2',
    'secondarySourceIngame',
    'keywordPlanContext',
    'rebuildKeywordCategory',
    'runSecondaryEffect',
    'keywordEntryState',
    'openKeywordDetail',
    'closeSecondaryDetail',
  ]);
  const parts = [];
  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && names.has(node.id.name)) {
      parts.push(source.slice(...node.range));
    }
  }
  assert.equal(parts.length, 8, `expected 8 extracted host bank functions, got ${parts.length}`);
  return parts.join('\n');
}

const functions = extractedHostBankFunctions();

/** vm sandbox: real facades in, inert paint/profile stubs, mutable host `secondary`. */
function sandbox(session, secondary) {
  const calls = { sync: 0, paint: 0, title: 0, notify: [] };
  const ctx = {
    GAME_PACK: { id: 1 },
    session,
    halt: null,
    lastSnap: null,
    catalogs,
    secondary,
    request: 7,
    lastPanelSig: 'old',
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    sanitizeOptionValues: (options) => [...options],
    unionEndingBytes: (endings) => [...endings],
    liveVmEndingBytes: () => [0, 0, 0],
    buildKeywordEnabledIds,
    advanceOwner,
    restampState,
    createKeywordDetail,
    markKeywordRead: markKeywordReadFacade,
    syncChrome: () => { calls.sync += 1; },
    requestMenuPaint: () => { calls.paint += 1; },
    requestTitlePaint: () => { calls.title += 1; },
    notify: (message) => calls.notify.push(message),
    openCharacterDetail: () => { throw new Error('unexpected character branch'); },
    runOptionIntents: () => { throw new Error('unexpected options branch'); },
    secondaryOptionsCommit: () => { throw new Error('unexpected commit branch'); },
    secondaryQuitAction: () => { throw new Error('unexpected quit branch'); },
    secondaryCloseReason: () => { throw new Error('unexpected close branch'); },
  };
  vm.createContext(ctx);
  vm.runInContext(functions, ctx);
  return { ctx, calls };
}

test('host supply decodes the packed corpus banks (not raw/padded bytes)', () => {
  const session = corpusSession();
  const seam = sandbox(session, null);
  const src = JSON.parse(vm.runInContext('JSON.stringify(secondarySourceIngame())', seam.ctx));
  assert.equal(src.charStates.length, 25);
  assert.equal(src.keywordStates.length, 80);
  assert.deepEqual(
    src.charStates.map((v, i) => (v !== 0 ? i : -1)).filter((i) => i >= 0),
    [0, 2, 6, 8, 13, 15, 19],
  );
  assert.deepEqual(
    src.keywordStates.map((v, i) => (v === 2 ? i : -1)).filter((i) => i >= 0),
    [0, 1, 2, 3, 4, 79],
  );
  assert.equal(src.keywordStates[19], 0); // no phantom byte-index keyword
  const plan = JSON.parse(vm.runInContext('JSON.stringify(keywordPlanContext())', seam.ctx));
  assert.equal(plan.packId, 1);
  assert.deepEqual(plan.keywordStates, src.keywordStates);
});

test('host pointer category effect rebuilds the frozen list (no stale whitelist)', () => {
  const session = corpusSession();
  // Initial opening in category 1 through the real host plan context.
  const boot = sandbox(session, null);
  const planStates = JSON.parse(vm.runInContext('JSON.stringify(keywordPlanContext())', boot.ctx)).keywordStates;
  const owner = createMenuOwner('host-category');
  const leaf = createKeywordMenu({ keywordStates: planStates, catalogs, category: 1, focus: 'category', revision: 0, owner });
  assert.deepEqual([...leaf.enabledIds], [4, 1, 0]);
  const secondary = {
    kind: 'keyword', phase: 'ingame', leaf, detail: null, ids: [...leaf.enabledIds], owner,
  };
  const seam = sandbox(session, secondary);
  // Pointer category transition consumed by the real host effect dispatcher.
  vm.runInContext('runSecondaryEffect({ type: "keyword-category", category: 2 })', seam.ctx);
  assert.equal(secondary.leaf.category, 2);
  assert.deepEqual([...secondary.leaf.enabledIds], [79, 3, 2]);
  assert.equal(secondary.leaf.selectedIndex, 0);
  assert.equal(secondary.leaf.page, 0);
  // And back to the empty first category: genuinely empty, not stale IDs.
  vm.runInContext('runSecondaryEffect({ type: "keyword-category", category: 0 })', seam.ctx);
  assert.equal(secondary.leaf.category, 0);
  assert.deepEqual([...secondary.leaf.enabledIds], []);
});

test('host detail entry validates the current category; 2->3 keeps bits; close keeps order', () => {
  const session = corpusSession();
  const boot = sandbox(session, null);
  const planStates = JSON.parse(vm.runInContext('JSON.stringify(keywordPlanContext())', boot.ctx)).keywordStates;
  const owner = createMenuOwner('host-detail');
  const leaf = createKeywordMenu({
    keywordStates: planStates, catalogs, category: 2, focus: 'grid', selectedIndex: 1, revision: 0, owner,
  });
  assert.deepEqual([...leaf.enabledIds], [79, 3, 2]);
  // Stale first-category whitelist retained on purpose: the host must NOT use it.
  const secondary = {
    kind: 'keyword', phase: 'ingame', leaf, detail: null, ids: [4, 1, 0], owner,
  };
  const seam = sandbox(session, secondary);
  assert.equal(vm.runInContext('keywordEntryState(3)', seam.ctx), 2);
  assert.equal(vm.runInContext('keywordEntryState(19)', seam.ctx), null); // phantom rejected
  assert.equal(vm.runInContext('keywordEntryState(0)', seam.ctx), null); // live 2, wrong frozen category
  const before = [...session.game.keywordBytes];
  vm.runInContext('openKeywordDetail(3, 1)', seam.ctx);
  // Only ID3's own 2-bit pair changed (packed byte0 170 -> 171); ID79 untouched.
  assert.equal(session.game.keywordBytes[0], before[0] + 1);
  assert.deepEqual(session.game.keywordBytes.slice(1), before.slice(1));
  assert.equal(getSwitchKeyword(session.game, 3), 3);
  assert.equal(getSwitchKeyword(session.game, 79), 2);
  assert.equal(vm.runInContext('keywordEntryState(3)', seam.ctx), 3); // live read status follows
  const opened = JSON.parse(vm.runInContext('JSON.stringify({ id: secondary.detail.id, listIndex: secondary.detail.listIndex })', seam.ctx));
  assert.deepEqual(opened, { id: 3, listIndex: 1 });
  assert.deepEqual([...secondary.leaf.enabledIds], [79, 3, 2]); // ENTRY never rebuilds
  // Detail close preserves the frozen order, selection, and page.
  vm.runInContext('closeSecondaryDetail()', seam.ctx);
  assert.equal(secondary.detail, null);
  assert.deepEqual([...secondary.leaf.enabledIds], [79, 3, 2]);
  assert.equal(secondary.leaf.selectedIndex, 1);
  assert.equal(secondary.leaf.page, 0);
});

test('host bank functions stay free of test-only mutation hooks', () => {
  const ui = fs.readFileSync(new URL('../src/ui/native-secondary-menu.js', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  for (const [name, code] of [['native-secondary-menu.js', ui], ['app.js', app]]) {
    assert.ok(!code.includes('data-testid'), `${name}: no test-id hooks`);
    assert.ok(!code.includes('__test'), `${name}: no test mutation hooks`);
  }
  void createKeywordDetail;
});
