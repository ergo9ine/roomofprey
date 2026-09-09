// NB-MM-02: the Pack-1 pending-choice character shortcut (key 7) mounts the
// empty leaf when zero characters are unlocked, like the original
// GMenuFrame_OpenShortMenu key-7 arm (Initialize(1)+CharMenu_OnMsgOpen(1) at
// 0x3b2a0..0x3b2ac with NO count guard). The ordinary overview path keeps its
// zero-count refusal (bxle lr @0x3b0f4). The empty leaf is inert: nav dead
// (count<=1 @0x2fa30), OK ignored (count<=0 @0x2fa58), -3/-16 back to the
// overview (@0x2fa70 -> SetElementFunc). Packs 2..6 keep the refusal.
// Tests drive the REAL extracted app.js host functions (openSecondary,
// openReferenceShortcut, secondaryKey, secondaryRenderPoint) with stubbed
// owners and the real catalogs + menu components.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import {
  advanceOwner,
  buildCharacterRows,
  createCharacterList,
  createMenuOwner,
  characterListKey,
  characterListTouch,
  restampState,
} from '../src/ui/native-secondary-menu.js';
import { characterListPlan } from '../src/render/native-secondary-menu.js';
import { shortMenuLeafFor, isUnconfirmedChoiceSnapshot } from '../src/game/native-choice-host.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const actual = extractHostFunctions(source, [
  'openSecondary', 'openReferenceShortcut', 'secondaryKey', 'secondaryKeyCode',
  'secondaryRenderPoint', 'secondarySourceIngame', 'decodePacked2', 'closeSecondary',
]).source;
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));

// Pending unconfirmed blocking choice (native phase-9 owner) with the given
// packed char bank: [] decodes to 25 zero states (zero unlocked), [64] holds
// row 0 at state 1 (one unlocked).
function choiceSnap(charPacked) {
  return {
    error: null, wait: 'select', queue: [], skipping: false, popup: null,
    select: { id: 'sel-short-char', confirmed: false },
    switches: { char: charPacked, keywords: [] },
  };
}

function make(charPacked = [], packId = 1) {
  const snap = choiceSnap(charPacked);
  const c = {
    buildCharacterRows, createCharacterList, createMenuOwner, advanceOwner, restampState,
    characterListKey, characterListTouch,
    shortMenuLeafFor, isUnconfirmedChoiceSnapshot, isRoomIdle,
    catalogs,
    screen: 'game', halt: null, mg: null, paused: false,
    session: { snapshot: () => snap, gamePack: { id: packId } },
    secondary: null, secondaryMount: null, secondaryMountSig: null,
    lastPanelSig: null, pendingOverviewMenuPoint: null,
    request: 7,
    GAME_PACK: { id: packId },
    titleMount: null, lastTitleSuspended: false,
    menuOpen: false, openedTabs: [],
    nativeMenu: null, // set below (closure over c)
    openNativeMenu: (tab) => { c.menuOpen = true; c.openedTabs.push(tab); return true; },
    quickSaveOwnsInput: () => false,
    minimapController: { isOpen: () => false },
    sanitizeOptionValues: () => [],
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    currentProfileSafe: () => null,
    ensureSecondaryLayer: () => null,
    focusTitleSelection: () => {},
    focusSecondaryLeaf: () => {},
    notices: [],
    notify: (message) => { c.notices.push(message); },
    syncChrome: () => {},
    menuPaints: 0,
    requestMenuPaint: () => { c.menuPaints += 1; },
    requestTitlePaint: () => {},
    nativeTitleReturnOwnsInput: () => false,
    choiceTabAvailable: () => true,
    effects: [],
    runSecondaryEffect: (effect) => { c.effects.push(effect); },
  };
  c.nativeMenu = { isOpen: () => c.menuOpen, snapshot: () => ({ tab: 1 }) };
  vm.createContext(c);
  vm.runInContext(actual, c);
  return { c, snap };
}

test('NB-MM-02 pending-choice shortcut mounts the empty character leaf on Pack 1', () => {
  const { c } = make([], 1);
  const opened = c.openReferenceShortcut('chars');
  assert.equal(opened, true, 'choiceRef key 7 mounts the leaf with zero unlocked');
  assert.deepEqual(c.openedTabs, [1], 'tab-1 reference overview stands under the leaf');
  assert.equal(c.secondary?.kind, 'char');
  assert.equal(c.secondary?.phase, 'ingame');
  // Field-wise: extracted-host objects live in the vm realm, so deepEqual
  // would trip on the cross-realm prototype.
  assert.equal(c.secondary?.returnTo?.type, 'overview');
  assert.ok(c.secondary.owner.isLive(), 'the leaf owner stays live');
  assert.ok(Array.isArray(c.secondary.rows));
  assert.equal(c.secondary.rows.length, 0);
  const leaf = c.secondary.leaf;
  assert.equal(leaf.kind, 'char-list');
  assert.ok(Array.isArray(leaf.rows));
  assert.equal(leaf.rows.length, 0);
  assert.equal(leaf.pageCount, 1);
  // Empty render: no rows, no scrollbar, cancel still present.
  const plan = characterListPlan(leaf);
  assert.equal(plan.ops.filter((op) => op.op === 'text').length, 0);
  assert.equal(plan.ops.filter((op) => op.op === 'scrollbar').length, 0);
  assert.equal(plan.ops.filter((op) => op.op === 'fill').length, 0, 'no scrollbar track/thumb fills');
  assert.ok(plan.ops.some((op) => op.op === 'touch-zone' && op.action === 'cancel'));
});

test('NB-MM-02 ordinary path still refuses the empty leaf; packs 2..6 unchanged', () => {
  // Direct ordinary openSecondary with zero unlocked: the @0x3b0f4 guard.
  const direct = make([], 1);
  direct.c.menuOpen = true; // notebook already open
  assert.equal(direct.c.openSecondary('char', { phase: 'ingame', returnTo: { type: 'overview' } }), false);
  assert.equal(direct.c.secondary, null);
  // Non-choice idle never reaches openSecondary (overview tab only).
  const idle = make([], 1);
  idle.c.session.snapshot = () => ({ error: null, wait: null, queue: [], switches: { char: [], keywords: [] } });
  assert.equal(idle.c.openReferenceShortcut('chars'), true, 'idle shortcut opens the overview');
  assert.deepEqual(idle.c.openedTabs, [1]);
  assert.equal(idle.c.secondary, null, 'no leaf on the ordinary path');
  // Pack 2 choiceRef shortcut with zero unlocked keeps the old refusal.
  const pack2 = make([], 2);
  assert.equal(pack2.c.openReferenceShortcut('chars'), false);
  assert.equal(pack2.c.secondary, null);
  assert.deepEqual(pack2.c.openedTabs, [1], 'reference overview still stands');
  // Sanity: one unlocked character still mounts the normal leaf everywhere.
  for (const packId of [1, 2]) {
    const h = make([64], packId);
    assert.equal(h.c.openReferenceShortcut('chars'), true);
    assert.equal(h.c.secondary.leaf.rows.length, 1);
    assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  }
});

test('NB-MM-02 empty leaf keys: nav/OK inert, left/cancel return to the overview', () => {
  const { c } = make([], 1);
  assert.equal(c.openReferenceShortcut('chars'), true);
  const leaf = c.secondary.leaf;
  c.secondaryKey('up');
  c.secondaryKey('down');
  c.secondaryKey('confirm');
  c.secondaryKey('right');
  assert.equal(c.secondary.leaf, leaf, 'nav/OK/right leave the empty leaf untouched');
  assert.equal(c.effects.length, 0, 'no detail or close from nav/OK');
  assert.ok(c.secondary.owner.isLive());
  c.secondaryKey('left');
  assert.equal(c.effects.at(-1)?.type, 'close');
  assert.equal(c.effects.at(-1)?.reason, 'notebook-overview');
  c.secondaryKey('cancel');
  assert.equal(c.effects.at(-1)?.type, 'close');
  assert.equal(c.effects.at(-1)?.reason, 'cancel');
});

test('NB-MM-02 empty leaf touch: scrollbar halves inert, cancel closes', () => {
  const { c } = make([], 1);
  const owner = createMenuOwner('test-empty-char');
  const leaf = restampState({
    kind: 'char-list', rows: Object.freeze([]), selectedIndex: -1, page: 0, pageCount: 1,
  }, owner);
  c.secondary = {
    kind: 'char', owner, phase: 'ingame', returnTo: { type: 'overview' },
    leaf, detail: null, rows: Object.freeze([]), ids: null,
    renderPoint: { x: 175, y: 110 }, // CHAR_SCROLLBAR up half
  };
  const up = c.secondaryRenderPoint();
  assert.equal(up.result.state, leaf, 'scrollbar half moves no nonexistent selection');
  assert.equal(up.result.state.selectedIndex, -1);
  assert.ok(Number.isInteger(up.result.state.selectedIndex), 'never a NaN selection');
  assert.equal(up.result.effect, null);
  c.secondary.renderPoint = { x: 175, y: 212 }; // CHAR_SCROLLBAR down half
  const down = c.secondaryRenderPoint();
  assert.equal(down.result.state, leaf);
  assert.equal(down.result.effect, null);
  c.secondary.renderPoint = { x: 230, y: 390 }; // cancel zone
  const cancel = c.secondaryRenderPoint();
  assert.equal(cancel.result.effect?.type, 'close');
  assert.equal(cancel.result.effect?.reason, 'cancel');
});
