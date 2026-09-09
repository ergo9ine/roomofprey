// Approved ROP1-B235 (S10-02): confirming a choice while its prompt page is
// still typing must retire the prompt box on the first textbox service tick.
//
// Native path (ELF libroomofprey1.arm32):
//  - EventMgr_KeyPressed 0x37980 stores popup phase 8, 0x37988 calls
//    setQuestSwitch and 0x37990 tail-calls EventMgr_keyPressedInTextBox
//    (0x35450: _proceedTalk = 1).
//  - EventMgr_tickMovie 0x37d44 checks isSelectPopup and calls
//    EventMgr_tickTextBox 0x373a0 (0x37ed4).
//  - EventMgr_tickTextBox's page-still-typing arm 0x373e0..0x373fc only
//    completes the page and clears _proceedTalk; the page-complete arm
//    0x37418..0x37444 calls EventMgr_initTextBox at 0x3746c and retires.
//  - EventMgr_drawTextFrame 0x36f14 picks MENU CLR through
//    GameFrame_drawGameRBack while isSelectPopup is true (0x36f2c) and the
//    phase-0 SKIP raster through GameFrame_drawGameSkip (0x36f7c).
//
// The APK therefore keeps the completed prompt through the eight confirm
// paints and draws it with SKIP after the bars (the original bug). The
// approved correction retires a confirmed choice's box in the same service
// tick, so the textbox region of the first confirm frame equals the
// late-confirm frame and no SKIP label appears before the follow-up event.
//
// This test drives the shipped map 113 entry choice through the real VM
// (GameSession + public/assets/maps.json), the real native choice controller,
// the actual app.js choiceConfirmRow / tickDialogueReveal / gameStep, and the
// actual buildSceneState + planHudForSnapshot scene builder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { getSwitchQuest } from '../src/game/state.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { choiceRequestFor } from '../src/game/native-choice-host.js';
import { planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const extras = extractHostFunctions(source, ['advanceInput', 'afterResume', 'frameLoop',
  'nextTickAnchor', 'choiceConfirmRow', 'choiceSelectRow', 'handleChoiceKey', 'cursorForSnapshot']);
const empty = () => {};

function imageDimensionsFromManifest() {
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
  const imageById = new Map(manifest.images.map(image => [image.id, image]));
  const dimensions = {};
  for (const record of manifest.records) {
    const name = record.name ?? '';
    if (!name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    const image = imageById.get(record.imageIds?.[0]);
    if (Number.isInteger(id) && image) dimensions[id] = { w: image.width, h: image.height };
  }
  return dimensions;
}

async function makeShippedChoice() {
  const modules = await loadDialogueChoiceModules(root);
  const h = makeDialogueChoiceHost(host, modules, { opcode: 51, text: 'ABCD', command: [51, 7, 8, 9, 3, 4] });
  const c = h.ctx;
  const mapsJson = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8'));
  const spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
  const imageDimensions = imageDimensionsFromManifest();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(113);
  let snap = session.snapshot();
  for (let i = 0; i < 4000 && snap.wait !== 'select'; i++) {
    snap = session.tick();
    if (snap.wait === 'dialogue') {
      session.advanceDialogue();
      snap = session.snapshot();
    }
  }
  assert.equal(snap.wait, 'select', 'shipped map 113 entry choice is reachable');
  assert.equal(snap.mapId, 113);
  assert.equal(snap.select?.opcode, 51);
  session.gamePack = { ...session.gamePack, id: 1 };
  const owner = {
    session,
    id: snap.select.id,
    controller: createNativeChoice(choiceRequestFor(snap)),
    pendingPoint: null,
    textboxProceed: undefined,
  };
  vm.runInContext(extras.source, c);
  Object.assign(c, {
    request: 1,
    lastPanelSig: null,
    pendingActions: [],
    paintBusy: false,
    paintOwner: { busy: () => c.paintBusy },
    appHidden: false,
    runAction: (_label, action) => action(1),
    requestAnimationFrame: empty,
    tickTimer: empty,
    resumeTimer: empty,
    revalidateMenuOwnership: empty,
    consumeEntryEffects: empty,
    reportError: error => { throw error; },
    timerStatusText: () => 'off',
    session,
    choiceOwner: owner,
    lastSnap: session.snapshot(),
    maps: session.mapsById,
    imageDimensions,
    planHudForSnapshot,
    ROP1_HUD_DESCRIPTOR,
  });
  c.pagesCache = {
    key: null,
    pages: [],
    textbox: null,
    nativePagePending: false,
    nativeRevealPage: 0,
    nativeRawOffset: 0,
  };
  c.pageIndex = 0;
  c.revealShown = 0;
  c.gameFrame = 0;
  session.drainEffects();
  await h.paint();
  return { h, c, session, owner, body: session.dialogue };
}

function frame(c, session) {
  const scene = c.buildSceneState(session.snapshot());
  return {
    retired: c.pagesCache.nativeTextboxRetired === true,
    shown: c.revealShown,
    text: scene.text !== null,
    frame: scene.frame !== null,
    arrow: scene.arrow !== null,
    right: scene.hud?.textRight ?? null,
  };
}

async function revealWholePage(c) {
  for (let i = 0; i < 20; i++) {
    const page = c.pagesCache.pages[c.pageIndex];
    if (page && c.pagesCache.nativeRawOffset >= page.rawEnd) return;
    await c.gameStep(1);
  }
  const page = c.pagesCache.pages[c.pageIndex];
  assert.ok(page && c.pagesCache.nativeRawOffset >= page.rawEnd, 'prompt page finished typing');
}

test('Approved ROP1-B235 (S10-02): an early choice confirm retires the prompt like a late confirm', async () => {
  // Early: OK one real VM tick after the choice appears, while its prompt page
  // is still typing (native _talkPageOffset < _talkPageTotalLength, 0x373dc).
  const early = await makeShippedChoice();
  await early.c.gameStep(1);
  const earlyPage = early.c.pagesCache.pages[early.c.pageIndex];
  assert.ok(earlyPage, 'dialogue layout built the shipped prompt page');
  assert.ok(early.c.pagesCache.nativeRawOffset < earlyPage.rawEnd, 'prompt page is still typing');
  assert.equal(early.session.select.confirmed, false);
  early.c.choiceConfirmRow(0, early.owner.id);
  assert.equal(early.session.select.confirmed, true);
  assert.equal(early.owner.controller.snapshot().phase, 8);
  assert.equal(early.owner.textboxProceed.textbox, early.body);
  assert.equal(getSwitchQuest(early.session.game, 20), 1, 'OK still commits the quest switch');
  // The first textbox service after OK is the APK's page-still-typing arm
  // (0x373e0..0x373fc); the approved correction retires in that same tick.
  await early.c.gameStep(1);
  assert.equal(early.session.wait, 'select');
  assert.equal(early.session.select.id, early.owner.id);
  assert.equal(early.c.pagesCache.nativeTextboxRetired, true, 'partial prompt retires in one step');
  assert.equal(early.c.revealShown, 0);
  assert.equal(early.owner.textboxProceed, null);
  const earlyFirst = frame(early.c, early.session);
  assert.deepEqual(earlyFirst, {
    retired: true, shown: 0, text: false, frame: false, arrow: false, right: null,
  });
  for (let phase = 8; phase >= 1; phase--) {
    assert.equal(early.owner.controller.snapshot().phase, phase);
    assert.deepEqual(frame(early.c, early.session), earlyFirst, `confirm phase ${phase}`);
    assert.equal(early.owner.controller.onPaintSuccess().effect, 'painted');
    if (phase > 1) await early.c.gameStep(1);
  }
  assert.equal(early.owner.controller.snapshot().phase, 0);
  await early.c.gameStep(1); // phase-0 close: finishSelectResume, yieldTo opcode20
  assert.equal(early.session.wait, 'yieldTo');
  assert.equal(early.session.yieldTo.op, 20);
  assert.equal(early.session.select, null);
  assert.deepEqual(frame(early.c, early.session), earlyFirst, 'phase-0 close never revives the prompt');
  assert.equal(early.c.buildSceneState(early.session.snapshot()).hud?.textRight ?? null, null,
    'no SKIP label between the choice and its follow-up event');
  await early.c.gameStep(1); // EventMgr_endEvent -> initTextBox replaces the event
  assert.equal(early.session.wait, 'dialogue');
  assert.notEqual(early.session.dialogue, early.body, 'opcode20 hands over to a fresh textbox');

  // Late: the same choice after the prompt finished typing. The APK already
  // retires here (0x37418..0x3746c); the correction must leave it unchanged.
  const late = await makeShippedChoice();
  await revealWholePage(late.c);
  assert.equal(late.session.select.confirmed, false);
  late.c.choiceConfirmRow(0, late.owner.id);
  await late.c.gameStep(1);
  assert.equal(late.c.pagesCache.nativeTextboxRetired, true);
  const lateFirst = frame(late.c, late.session);
  assert.deepEqual(lateFirst, earlyFirst, 'early and late confirm first frames are identical');
  assert.equal(lateFirst.right, null);
});

test('Approved ROP1-B235 (S10-02): an unconfirmed typing prompt keeps its box and MENU label', async () => {
  const { c, session, owner } = await makeShippedChoice();
  for (let i = 0; i < 3; i++) await c.gameStep(1);
  assert.equal(session.select.confirmed, false);
  assert.notEqual(c.pagesCache.nativeTextboxRetired, true);
  const scene = c.buildSceneState(session.snapshot());
  assert.notEqual(scene.text, null, 'unconfirmed prompt still draws');
  assert.equal(scene.hud.textRight, 'menu', 'isSelectPopup phase 9 keeps MENU CLR');
  assert.equal(owner.controller.snapshot().phase, 9);
});
