import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { hostContext } from './helpers/s07-host.js';
import { GameSession } from '../src/game/vm.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import {
  createMenuOwner, advanceOwner, restampState, isLiveFor,
  createHelpMenu, createQuitMenu, createOptionsMenu, createCharacterList, createKeywordMenu,
  helpKey, quitKey, optionsKey,
} from '../src/ui/native-secondary-menu.js';

// Approved ROP1-B287 (S08-01): HelpMenu_OnMsgOpen 0x49ba4..0x49bac stores -1
// and HelpMenu_setText 0x499e8..0x49a08 stores topic+8 into _talkTextIdx (the
// slot EventMgr_isTalkState 0x353c0 reads); HelpMenu_KeyPressed 0x4a13c..0x4a154
// then closes in game with QuitMenu_OnMsgMenu(0) only, so the APK keeps the
// talk state armed. The port keeps session.dialogue null instead (corrected
// behaviour). The pin below drives the REAL host path -- the extracted
// src/app.js openSecondary('help') + secondaryKey close (helpKey, runSecondaryEffect,
// secondaryCloseReason, closeSecondary) -- bound to a REAL GameSession, and then
// runs the REAL next event (map 4, inspect(7)) asserting no dialogue owner on
// every focus/yield/delay frame, a real opcode-14 cutDelay, and the real
// item-13 popup dismissal.
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const noop = () => {};

function makeSession() {
  const s = new GameSession({
    gamePack: { id: 1 }, mapsJson, spritesJson,
    imageDimensions: Object.fromEntries(Array.from({ length: 400 }, (_, i) => [i, { w: 240, h: 206 }])),
  });
  s.loadMap(4);
  // Settle the map-entry event so the room is idle before the Help round trip.
  for (let i = 0; i < 400 && (s.wait !== null || s.funcQueue.length > 0); i++) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') break;
    else { s.tick(); s.didRender(); }
  }
  return s;
}

function makeHost(session) {
  const menu = createNativeMenu();
  menu.open(2);
  const c = hostContext(
    ['openSecondary', 'closeSecondary', 'secondaryKey', 'secondaryKeyCode',
     'runSecondaryEffect', 'secondaryCloseReason', 'resolveSecondaryReturn'],
    {
      secondary: null, secondaryMount: null, secondaryMountSig: null,
      nativeMenu: menu, session, GAME_PACK: { id: 1 }, screen: 'game',
      catalogs: {}, request: 7, lastPanelSig: null, lastTitleSuspended: false,
      pendingOverviewMenuPoint: null, titleMount: null, titleMenu: null,
      bgmEnabled: false, audioOwner: null, halt: false, lastSnap: session.snapshot(),
      notify: (message) => { throw Error(message); },
      syncChrome: noop, requestMenuPaint: noop, requestTitlePaint: noop,
      nativeTitleReturnOwnsInput: () => false, ensureSecondaryLayer: () => null,
      stopBgmPlayback: noop, focusSecondaryLeaf: noop, focusTitleSelection: noop,
      createMenuOwner, advanceOwner, restampState, isLiveFor,
      createHelpMenu, createQuitMenu, createOptionsMenu, createCharacterList, createKeywordMenu,
      helpKey, quitKey, optionsKey,
      secondarySourceIngame: () => ({ charStates: [], keywordStates: [] }),
      currentProfileSafe: () => null, liveVmEndingBytes: () => new Uint8Array(3),
      unionEndingBytes: (a, b) => a ?? b ?? new Uint8Array(3), sanitizeOptionValues: (v) => v,
      buildCharacterRows: () => [], keywordPlanContext: () => ({}),
      openCharacterDetail: noop, openKeywordDetail: noop, closeSecondaryDetail: noop,
      rebuildKeywordCategory: noop, runOptionIntents: noop, secondaryOptionsCommit: noop,
      secondaryQuitAction: noop, handleMenuEffect: noop,
    },
  );
  return c;
}

// The Help round trip through the production host functions.
function helpRoundTrip(c) {
  assert.equal(c.openSecondary('help', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.kind, 'help');
  assert.equal(c.secondary.leaf.kind, 'help-menu');
  assert.equal(c.secondary.leaf.topic, 0);
  c.secondaryKey('right'); // topic cycle through the host dispatch
  assert.equal(c.secondary.leaf.topic, 1);
  c.secondaryKey('cancel'); // HelpMenu_KeyPressed close -> QuitMenu return
  assert.equal(c.secondary.kind, 'quit');
}

test('Approved ROP1-B287 (S08-01): host Help open/close path never arms session dialogue', () => {
  const s = makeSession();
  assert.equal(s.dialogue, null, 'no dialogue before Help');
  const c = makeHost(s);
  assert.equal(c.openSecondary('help', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.kind, 'help');
  assert.equal(s.dialogue, null, 'opening Help leaves session.dialogue untouched');
  assert.equal(s.popup, null, 'opening Help leaves session.popup untouched');
  c.secondaryKey('right');
  assert.equal(c.secondary.leaf.topic, 1, 'topic cycle runs through the host');
  assert.equal(s.dialogue, null, 'topic cycle leaves session.dialogue untouched');
  c.secondaryKey('cancel');
  assert.equal(c.secondary.kind, 'quit', 'Help closes back to QuitMenu (QuitMenu_OnMsgMenu(0))');
  assert.equal(s.dialogue, null, 'closing Help leaves session.dialogue untouched (APK would keep _talkTextIdx 13 => isTalkState 1)');
  assert.equal(s.popup, null, 'closing Help leaves session.popup untouched');
  assert.equal(s.wait, null, 'the room is still idle after the Help round trip');
});

test('Approved ROP1-B287 (S08-01): the real next event after the Help round trip has no dialogue owner', () => {
  const s = makeSession();
  const c = makeHost(s);
  helpRoundTrip(c);
  assert.equal(s.dialogue, null, 'no dialogue after the Help round trip');

  assert.equal(s.inspect(7), true, 'inspect(7) fires the cutter-knife event');
  const kinds = new Set();
  let frames = 0;
  let delaysCut = 0;
  while (s.wait !== 'popup' && s.wait !== null && frames < 400) {
    kinds.add(s.wait);
    assert.equal(s.dialogue, null, `no dialogue owner on ${s.wait} frame ${frames} (APK routes OK into the armed text box)`);
    assert.equal(s.snapshot().dialogue, null, `snapshot dialogue null on ${s.wait} frame ${frames}`);
    if (s.wait === 'delay') {
      assert.ok(s.delayTicks > 0, `a real opcode-14 delay runs (delayTicks ${s.delayTicks})`);
      s.cutDelay();
      assert.equal(s.delayTicks, 0, 'cutDelay zeroes the real delay (APK would swallow the key into _proceedTalk)');
      delaysCut++;
    }
    s.tick();
    s.didRender();
    frames++;
  }
  assert.equal(s.wait, 'popup', 'the real item popup is reached');
  assert.ok(frames > 0 && frames < 400, `the event ran (${frames} frames)`);
  assert.ok(kinds.has('focus') && kinds.has('yield') && kinds.has('delay'),
    `focus/yield/delay frames all ran (${[...kinds].sort().join(',')})`);
  assert.ok(delaysCut >= 1, 'a real delay was cut');
  assert.deepEqual(s.popup, { type: 0, itemId: 13, arg: 0, title: null, text: null },
    'the real item-13 acquisition popup');
  s.dismissPopup();
  assert.equal(s.popup, null, 'OK dismisses the real item-13 popup (APK would swallow it into _proceedTalk)');
  assert.equal(s.dialogue, null, 'no dialogue armed throughout');
});

test('Approved ROP1-B287 (S08-01): both Approved markers exist at the host and the reducer', () => {
  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const secSrc = fs.readFileSync(new URL('../src/ui/native-secondary-menu.js', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('// Approved ROP1-B287 (S08-01)'), 'openSecondary marks Approved ROP1-B287 at the host help site');
  assert.ok(secSrc.includes('// Approved ROP1-B287 (S08-01)'), 'createHelpMenu marks Approved ROP1-B287 at the help factory');
});
