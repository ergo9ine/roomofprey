import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createKeywordMenu, buildKeywordEnabledIds, keywordTouch, keywordKey } from '../src/ui/native-secondary-menu.js';
import { overviewFullInitialize, overviewKeyboardTabChange } from '../src/render/native-menu-overview.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
function hostFunction(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return source.slice(start, source.indexOf('\n}', start) + 2);
}

function fixture(packId = 1) {
  const keywordStates = Array(80).fill(0);
  for (const id of [0, 1, 4, 5]) keywordStates[id] = 2;
  const context = { keywordStates, catalogs, packId };
  const leaf = createKeywordMenu({ ...context, category: 1, focus: 'grid' });
  const c = vm.createContext({
    GAME_PACK: { id: packId }, nativeMenu: {}, overviewPresentation: overviewFullInitialize(),
    secondary: { kind: 'keyword', phase: 'ingame', leaf, owner: { detach() {} } },
    secondaryMount: null, secondaryMountSig: null, lastPanelSig: null,
    ensureSecondaryLayer: () => null, keywordPlanContext: () => context,
    buildKeywordEnabledIds, overviewFullInitialize, overviewKeyboardTabChange,
  });
  vm.runInContext(['closeSecondary', 'resetOverviewPresentation', 'overviewPresentationOnKeyboardTabChange']
    .map(hostFunction).join('\n'), c);
  return { c, context, leaf };
}

test('ROP1-B37 (S12-R2-01) full notebook Initialize resets category first and clears unused slots', () => {
  // Native GMenuFrame_Initialize 0x3b224..0x3b230 ran KeywordMenu_init(0) with the old category
  // before KeywordMenu_initTemp 0x3b230 reset category to 0.
  // Approved ROP1-B37 resets category to 0 first and clears unused slots.
  const { c, context, leaf } = fixture();
  assert.deepEqual(leaf.enabledIds, [4, 1, 0]);
  context.keywordStates[4] = 3; // Opening its description marks it read; the live list stays frozen.
  c.closeSecondary();
  assert.deepEqual(c.nativeMenu.keywordEnabledSlots.slice(0, 3), [4, 1, 0]);
  c.resetOverviewPresentation();
  assert.deepEqual([...c.nativeMenu.keywordEnabledSlots.slice(0, 3)], [5, 0, 0]);
  const reopened = createKeywordMenu({ ...context, focus: 'grid', enabledSlots: c.nativeMenu.keywordEnabledSlots });
  assert.deepEqual(reopened.enabledSlots.slice(0, 3), [5, 0, 0]);
  // Touching blank cell is ignored; selection stays at 0.
  const blank = keywordTouch(reopened, 88, 138, context).state;
  assert.equal(keywordKey(blank, -5, context).effect.id, 5);
  assert.equal(keywordTouch(blank, 88, 138, context).effect, null);
  assert.equal(c.nativeMenu.keywordCategory, 0);
});

test('S12-R2-01 other packs do not acquire the Pack1 retained backing table', () => {
  const { c } = fixture(2);
  c.closeSecondary();
  c.resetOverviewPresentation();
  assert.equal(c.nativeMenu.keywordEnabledSlots, undefined);
  assert.equal(c.nativeMenu.keywordCategory, undefined);
});

test('S12-R2-01 keyboard initTemp resets the retained category without rebuilding its bytes', () => {
  // GMenuFrame_initTemp(2) 0x3b138 -> KeywordMenu_initTemp 0x4bfec.
  const { c } = fixture();
  c.closeSecondary();
  const slots = c.nativeMenu.keywordEnabledSlots;
  c.overviewPresentationOnKeyboardTabChange(2);
  assert.equal(c.nativeMenu.keywordCategory, 0);
  assert.equal(c.nativeMenu.keywordEnabledSlots, slots);
});
