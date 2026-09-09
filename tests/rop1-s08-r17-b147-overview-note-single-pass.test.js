// Approved ROP1-B147 (S08-01): the APK's notebook overview handles one touch
// twice when the note zone and the character-list scroll-bar zone intersect.
//
// GMenuFrame_checkTouchPoint 0x3b40c..0x3b430: a note hit (0x3a914 zone
// 0x43,lcdH/2-0x50,0x82,0x82) calls nBASE_KeyPressed(-5) and returns WITHOUT
// the tail `b MainFrame_initTouchPoint` (0x4df48) that every other exit takes
// through 0x3b3e0, so _tPointX/_tPointY survive. GMenuFrame_select 0x3b0a8
// case 1 (0x3b0e4..0x3b0f4) skips CharMenu_OnMsgOpen while the char count is
// <= 0, so nothing resets the point either. GMenuFrame_Render 0x3b484 then
// calls CharMenu_drawBg(0) (0x3b508 -> 0x2f738) in the SAME Render;
// CharMenu_drawBg 0x2f758 still sees the touch state and runs
// CharMenu_checkTouchPoint 0x2f604 -> MainFrame_checkScrollBar 0x4de3c
// (x=0xaf, y=0x75, half=0x2c => up 165,107,35,54 / down 165,161,35,54;
// MainFrame_isPointInZone 0x4db3c includes every edge, so the APK halves
// cover x 165..200, y 107..161 and y 161..215),
// whose halves send -1/-2 back to GMenuFrame_KeyPressed 0x3b144 -> tab
// prev/next plus GMenuFrame_initTemp(old tab). The port answers the note hit
// once (handleNativeMenuPointer -> nativeMenu.confirm) and never re-runs the
// point through the char preview's scroll halves, which is the approved
// improvement (same suppression as Approved ROP1-B105).
//
// The test drives the real host router (handleNativeMenuPointer), the real
// handleMenuEffect and the real openSecondary with the production menu owner
// and the real catalogs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  createNativeMenu, inCancel, overviewTabAt, inOverviewContent, resolveMenuAction,
} from '../src/ui/native-menu.js';
import {
  advanceOwner, buildCharacterRows, createCharacterList, createMenuOwner, restampState,
} from '../src/ui/native-secondary-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const hostSource = extractHostFunctions(source, [
  'openSecondary', 'secondarySourceIngame', 'decodePacked2', 'closeSecondary',
  'handleMenuEffect', 'handleNativeMenuPointer',
]).source;
const catalogs = loadCatalogs(JSON.parse(readFileSync(
  resolve(root, 'public/assets/catalogs.json'), 'utf8')));

// Packed char bank: [] decodes to 25 zero states (no enabled character),
// [64] sets row 0 to state 1 (one enabled character).
function make(charPacked = []) {
  const snap = {
    error: null, wait: null, queue: [], skipping: false, popup: null,
    inventory: [], switches: { char: charPacked, keywords: [] },
  };
  const notices = [];
  const c = {
    buildCharacterRows, createCharacterList, createMenuOwner, advanceOwner, restampState,
    catalogs, resolveMenuAction, inCancel, overviewTabAt, inOverviewContent,
    screen: 'game', halt: null, mg: null, paused: false,
    session: { snapshot: () => snap, gamePack: { id: 1 } },
    secondary: null, secondaryMount: null, secondaryMountSig: null,
    lastPanelSig: null, pendingOverviewMenuPoint: null,
    request: 7, GAME_PACK: { id: 1 },
    titleMount: null, lastTitleSuspended: false,
    openNativeMenu: () => true,
    quickSaveOwnsInput: () => false,
    minimapController: { isOpen: () => false },
    sanitizeOptionValues: () => [],
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    currentProfileSafe: () => null,
    ensureSecondaryLayer: () => null,
    focusTitleSelection: () => {},
    focusSecondaryLeaf: () => {},
    notify: (message) => { notices.push(message); },
    syncChrome: () => {},
    requestMenuPaint: () => {},
    requestTitlePaint: () => {},
    nativeTitleReturnOwnsInput: () => false,
    choiceTabAvailable: () => true,
    runSecondaryEffect: () => {},
    armedCombineSlot: null, transferDraft: null,
    pendingItemMenuPoint: null, pendingCharSelPoint: null,
    admittedCharSelRender: null, menuAcquireQueue: [],
    menuRecipients: () => [],
    lastSnap: snap,
  };
  const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => snap });
  c.nativeMenu = menu;
  vm.createContext(c);
  vm.runInContext(hostSource, c);
  menu.open(1);
  return { c, menu, notices };
}

test('ROP1-B147: zero enabled characters, the note-zone taps never move the highlight', () => {
  // 190,200 and 170,130 and 165,120 sit inside the port's strict note zone
  // (67..196 x 120..249) and its strict char-list scroll halves (up
  // x165..199 y107..160, down x165..199 y161..214). The APK's zones are
  // inclusive and one pixel wider (note 67..197 x 120..250, up 165..200 x
  // 107..161, down 165..200 x 161..215) and it tests the up half first, so
  // the same taps become a refused char-tab OK plus a CharMenu scroll half:
  // (190,200) -> tab 2, (170,130)/(165,120) -> tab 0. 165,119 is above the
  // note zone; 150,180 hits the note but no scroll half, so the APK runs
  // CharMenu_checkTouchPoint there yet no tab moves either.
  for (const [x, y] of [[190, 200], [170, 130], [165, 120], [165, 119], [150, 180]]) {
    const h = make([]);
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}: fixture starts on the character tab`);
    h.c.handleNativeMenuPointer({ x, y });
    const snap = h.menu.snapshot();
    assert.equal(snap.tab, 1, `${x},${y}: the tab highlight stays on tab 1`);
    assert.equal(snap.leaf, false, `${x},${y}: the overview stays an overview`);
    assert.equal(h.c.secondary, null, `${x},${y}: the zero-count char leaf stays refused`);
    assert.deepEqual(h.notices, [], `${x},${y}: the refusal is silent`);
  }
});

test('ROP1-B147: note-zone and scroll-zone boundaries keep the highlight on tab 1', () => {
  // Port strict B136 upper bounds: (197,200) is one past the note x edge
  // (the APK's inclusive note zone reaches 197) and (196,249) is one inside
  // the note y edge but outside the down scroll half (whose APK edge is 215).
  // In the APK 197,200 hits the note and then the down half, moving the tab
  // to 2; the approved strict bound keeps the port on tab 1. The note hit at
  // 196,249 is refused with zero characters and its moved point never reaches
  // a scroll half in either model.
  for (const [x, y] of [[197, 200], [196, 249]]) {
    const h = make([]);
    h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}: no scroll dispatch moves the highlight`);
    assert.equal(h.menu.snapshot().leaf, false, `${x},${y}: no leaf opens`);
    assert.equal(h.c.secondary, null, `${x},${y}: no secondary opens`);
  }
});

test('ROP1-B147: one enabled character, the same note tap opens the char leaf', () => {
  // CharMenu_OnMsgOpen 0x2f940 ends in MainFrame_ElementPointXY 0x4df7c, which
  // resets the touch point, so with a character the second pass never happens
  // and the note tap only opens the leaf. The port keeps that behaviour.
  for (const [x, y] of [[190, 200], [170, 130], [165, 120], [150, 180], [196, 249]]) {
    const h = make([64]);
    h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}: the highlight stays on tab 1`);
    assert.equal(h.c.secondary?.kind, 'char', `${x},${y}: the character leaf opens`);
    assert.equal(h.c.secondary.rows.length, 1, `${x},${y}: the one enabled row is present`);
  }
  // Outside both the note zone and the scroll halves nothing opens.
  // Approved ROP1-B216 (S05-T09): the character preview target now reaches the
  // drawn sex-symbol top row y116, so the outside point moves to y115.
  for (const [x, y] of [[165, 115], [197, 200]]) {
    const h = make([64]);
    h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}: outside the note zone`);
    assert.equal(h.c.secondary, null, `${x},${y}: no leaf opens`);
  }
});
