// Approved ROP1-B125 (S12-01, round 14): a keyboard category change takes effect
// at once for keys in the same frame, rather than deferring the rebuild to drawBg.
// Native APK: KeywordMenu_KeyPressedInTab 0x4c870..0x4c8a4 stored raw _keyWordType
// and left count/selection untouched until KeywordMenu_drawBg 0x4cdc4..0x4cdd0;
// KeywordDscMenu_OnMsgOpen 0x4bdb0 opened _enAbledKeywordIdx of the stale category.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { createMenuOwner, advanceOwner, restampState, isLiveFor,
  createKeywordMenu, keywordKey, keywordTouch, createKeywordDetail,
  keywordDetailKey, keywordDetailTouch } from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan, createRecordingAdapter, paintPlan } from '../src/render/native-secondary-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const names = ['secondaryTouchAt', 'secondaryKey', 'secondaryKeyCode',
  'secondaryRenderPoint', 'commitSecondaryRenderPoint', 'closeSecondaryDetail',
  'runSecondaryEffect', 'openKeywordDetail', 'keywordEntryState',
  'keywordPlanContext', 'decodePacked2', 'buildSecondaryPlan',
  'commitMenuComposition', 'stampMenuPaintIdentity', 'requestMenuPaint',
  'charSelRenderPoint', 'charSelOwnsPoint'];
const hostSource = extractHostFunctions(source, names).source;
const noop = () => {};
const categoryIds = category => Array.from({ length: 80 }, (_, id) => id)
  .filter(id => getKeywordCategory(catalogs, id) === category);

function make({ focus = 'category', category = 0, allKeywords = false } = {}) {
  const c = vm.createContext({}), owner = createMenuOwner('keyword-unit');
  const states = new Array(80).fill(0);
  for (const id of [...categoryIds(0).slice(0, 1), ...categoryIds(1).slice(0, 4), ...categoryIds(2).slice(0, 2)]) states[id] = 3;
  if (allKeywords) states.fill(2);
  const packed = new Array(20).fill(0);
  states.forEach((state, id) => { packed[id >> 2] |= state << (6 - 2 * (id & 3)); });
  const session = { gamePack: { id: 1 }, snapshot: () => ({ switches: { keywords: packed } }) };
  const leaf = createKeywordMenu({ keywordStates: states, catalogs, category, focus, owner });
  const target = { kind: 'keyword', phase: 'ingame', owner, leaf, detail: null, renderPoint: null };
  const menu = createNativeMenu(); menu.open(2);
  Object.assign(c, { secondary: target, nativeMenu: menu, session, catalogs,
    request: 1, GAME_PACK: { id: 1 }, halt: false, lastSnap: session.snapshot(),
    lastPanelSig: null, menuRepaintWanted: null, menuAcquireQueue: [], menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, nativeMenuLayer: null,
    pendingCharSelPoint: null,
    gate: { isCurrent: token => token === c.request }, nativeTitleReturnOwnsInput: () => false,
    syncChrome: noop, notify: message => { throw new Error(message); },
    itemMenuRenderPoint: () => null, paintNativeMenu: noop,
    secondaryCanvasAdapter: () => c.adapter, assertSecondaryArtReady: noop,
    createMenuOwner, advanceOwner, restampState, isLiveFor, keywordKey, keywordTouch,
    createKeywordDetail, keywordDetailKey, keywordDetailTouch, keywordMenuPlan, paintPlan,
    adapter: createRecordingAdapter(), renderer: { present: noop },
  });
  vm.runInContext(hostSource, c);
  return { c, target, owner };
}

test('Approved ROP1-B125 (S12-01): Right then confirm then confirm in same frame opens newly selected category keyword', () => {
  const h = make();
  // Starts in category 0 with count 1.
  assert.equal(h.target.leaf.category, 0);
  assert.equal(h.target.leaf.focus, 'category');

  // Input sequence all within one frame before any Render/paint:
  h.c.secondaryKey('right'); // switches category 0 -> 1
  h.c.secondaryKey('confirm'); // enters grid
  h.c.secondaryKey('confirm'); // opens detail

  assert.ok(h.target.detail, 'keyword detail must be open');
  assert.equal(h.target.detail.kind, 'keyword-detail');
  const openedCategory = getKeywordCategory(catalogs, h.target.detail.id);
  assert.equal(openedCategory, 1, 'opened keyword must belong to newly selected category 1, not stale category 0');
});

test('Approved ROP1-B125 (S12-01): Right then Down enters grid of newly selected category immediately', () => {
  const h = make();
  assert.equal(h.target.leaf.category, 0);

  h.c.secondaryKey('right');
  h.c.secondaryKey('down');

  assert.equal(h.target.leaf.category, 1);
  assert.equal(h.target.leaf.focus, 'grid');
  assert.equal(h.target.leaf.selectedIndex, 0);
  assert.equal(h.target.leaf.count, 4);
});
