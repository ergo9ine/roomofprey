import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createKeywordMenu, createKeywordDetail, keywordKey, keywordTouch,
  keywordCategoryZone } from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan } from '../src/render/native-secondary-menu.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function hostFunction(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0);
  return source.slice(start, source.indexOf('\n}', start) + 2);
}
function context() {
  const keywordStates = Array(80).fill(0);
  keywordStates[5] = 2;
  return { keywordStates, catalogs, packId: 1 };
}

test('ROP1-B34 (S12-01) blank final-row cell ignores touch and unacquired detail cannot open', () => {
  // Native Menu_ProcessTouchTable 0x51d30 (0x51e68..0x51e74) accepted all 5 cells
  // in the final row; approved ROP1-B34 ignores touches beyond enabled items on the page.
  // Native KeywordDscMenu_OnMsgOpen 0x4bd44 read the backing byte; detail requires acquired state.
  const ctx = context();
  const menu = createKeywordMenu({ ...ctx, focus: 'grid' });
  const touched = keywordTouch(menu, 88, 138, ctx);
  assert.equal(touched.state.selectedIndex, 0, 'blank cell touch does not change selection');
  assert.equal(touched.effect, null, 'blank cell touch produces no effect');
  assert.equal(touched.state, menu, 'blank cell touch leaves state unchanged');
  assert.throws(() => createKeywordDetail({ id: 0, keywordState: 0, catalogs, packId: 1 }),
    /keyword detail needs an acquired state/);
});

test('S12-01 category rebuild and reopen retain bytes beyond the new enabled count', () => {
  // getKeywordType 0x3c150..0x3c15c only overwrites matching entries;
  // getCountEnableKeywordType 0x3c18c never clears the remaining array.
  const ctx = context();
  for (const id of [4, 48, 1, 0]) ctx.keywordStates[id] = 2;
  const old = createKeywordMenu({ ...ctx, category: 1, focus: 'grid' });
  assert.deepEqual(old.enabledIds, [48, 4, 1, 0]);
  ctx.keywordStates.fill(0);
  ctx.keywordStates[5] = 2;
  const zone = keywordCategoryZone(0);
  const changed = keywordMenuPlan(keywordTouch(old, zone.x, zone.y, ctx).state, ctx).renderState;
  assert.deepEqual(changed.enabledIds, [5]);
  assert.deepEqual(changed.enabledSlots.slice(0, 5), [5, 4, 1, 0, 0]);
  const reopened = createKeywordMenu({ ...ctx, focus: 'grid', enabledSlots: changed.enabledSlots });
  const blank = keywordTouch(reopened, 88, 138, ctx).state;
  assert.equal(blank, reopened, 'blank cell touch is ignored');
  assert.equal(keywordTouch(reopened, 66, 158, ctx).state, reopened, 'no extra blank row');
});

test('ROP1-B34 (S12-01) production detail validation rejects stale Pack1 slot', () => {
  // Native KeywordDscMenu_OnMsgOpen 0x4bd44 read stale RAM slot;
  // approved ROP1-B34 restricts validation to enabledIds.
  const ctx = context();
  const leaf = Object.freeze({ ...createKeywordMenu({ ...ctx, focus: 'grid' }), selectedIndex: 1 });
  const c = vm.createContext({ secondary: { leaf }, GAME_PACK: { id: 1 },
    session: { snapshot: () => ({ switches: { keywords: Array(20).fill(0) } }) }, halt: false });
  vm.runInContext(hostFunction('decodePacked2') + '\n' + hostFunction('keywordEntryState'), c);
  assert.equal(c.keywordEntryState(0), null, 'stale slot 0 is rejected');
  assert.equal(c.keywordEntryState(19), null, 'unrelated IDs remain rejected');
  c.GAME_PACK.id = 2;
  assert.equal(c.keywordEntryState(0), null);
});

test('other packs keep ignoring blank keyword cells', () => {
  const ctx = context(); ctx.packId = 2;
  const menu = createKeywordMenu({ ...ctx, focus: 'grid' });
  assert.equal(keywordTouch(menu, 88, 138, ctx).state, menu);
  assert.equal(keywordKey(menu, -5, ctx).effect.id, 5);
  assert.throws(() => createKeywordDetail({ id: 0, keywordState: 0, catalogs, packId: 2 }));
});

test('S12-01 production close retains Pack1 backing slots for the next notebook opening', () => {
  const ctx = context();
  const leaf = createKeywordMenu(ctx);
  for (const packId of [1, 2]) {
    const nativeMenu = {};
    const c = vm.createContext({ secondary: { kind: 'keyword', phase: 'ingame', leaf,
      owner: { detach() {} } }, secondaryMount: null, GAME_PACK: { id: packId },
      nativeMenu, ensureSecondaryLayer: () => null });
    vm.runInContext(hostFunction('closeSecondary'), c);
    c.closeSecondary();
    assert.equal(nativeMenu.keywordEnabledSlots, packId === 1 ? leaf.enabledSlots : undefined);
  }
});
