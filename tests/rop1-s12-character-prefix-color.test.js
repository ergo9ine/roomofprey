import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { getSwitchChar, setSwitchEvent } from '../src/game/state.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import { buildCharacterRows, createCharacterDetail } from '../src/ui/native-secondary-menu.js';
import { characterDetailPlan } from '../src/render/native-secondary-menu.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText, drawLaidOutPage } from '../src/render/text.js';

const json = name => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const catalogs = loadCatalogs(json('catalogs'));
const mapsJson = json('maps'), spritesJson = json('sprites');
const font = createBitmapFont(json('font'));
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function hostFunction(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0);
  return source.slice(start, source.indexOf('\n}', start) + 2);
}
const description = plan => plan.ops.find(op => op.op === 'text' && op.width !== undefined);
const word565 = ({r,g,b}) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
function referenceHost(session, packId = 1, row = 18) {
  const pixels = new Map();
  const ctx = { fillStyle: '', fillRect(x,y) { pixels.set(`${x},${y}`, this.fillStyle); } };
  const detail = createCharacterDetail({ catalogs, row });
  const c = vm.createContext({ GAME_PACK: { id: packId }, session,
    secondary: { kind: 'char', detail, leaf: {}, owner: { isLive: () => true } },
    characterDetailPlan, renderer: { ctx, font }, layoutText, drawLaidOutPage });
  vm.runInContext(hostFunction('buildSecondaryPlan') + '\n' + hostFunction('secondaryCanvasAdapter'), c);
  return { c, pixels, detail };
}
function choiceSession({ precedingDialogue = true } = {}) {
  const session = trackNativeNotebookColor(new GameSession({ mapsJson, spritesJson }));
  const map = mapsJson.maps.find(m => m.id === 17);
  const chunk = map.functions.chunks.find(c => c.id === 4);
  // Original mf/_FILE_M_17 function4 has 35[108,4,5] at offset28,
  // followed by 51[6,7,8,24,25] at offset32 (VFS choice address 0x4520d).
  const instructions = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: 17, chunkId: 4 })
    .filter(ins => ins.offset === 32 || (precedingDialogue && ins.offset === 28));
  session.mapId = 17;
  session.funcQueue = [{ id: 4, pc: 0, instructions }];
  return session;
}

test('ROP1-B36 (S12-05) a dialogue sets previous-color flag, but character description renders white', () => {
  // Native EventMgr_setTextScript 0x37664..0x37670 sets _checkColorPrv;
  // native ItemData_DrawText3 0x4a700 / HF_DrawTextAnchorH3 0x47b1c scanned length byte 0x24.
  // Approved ROP1-B36 always renders character descriptions in white.
  const session = choiceSession();
  assert.equal(session.nativeCheckColorPrv, false);
  session.pump();
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.nativeCheckColorPrv, true);
  session.advanceDialogue();
  assert.equal(session.wait, 'select');
  assert.equal(session.nativeCheckColorPrv, true);
  const h = referenceHost(session);
  const ink = description(h.c.buildSecondaryPlan(null));
  assert.equal(word565(ink.color), 0xffff);
  assert.equal(session.wait, 'select', 'reference rendering cannot resolve the choice');
  session.endEventToIdle();
  assert.equal(session.nativeCheckColorPrv, false);
  assert.equal(word565(description(h.c.buildSecondaryPlan(null)).color), 0xffff);
});

for (const [clearCount, switch122, expectedChunk] of [[0, 0, 22], [1, 0, 21], [1, 1, 20], [2, 0, 21]]) {
  test(`S09-02 later-cycle notebook colour: clearCount=${clearCount}, switch122=${switch122}`, () => {
    // EventMgr_onConditions 0x38eb4..0x38ee0 compares _cntClear >= 1.
    // APK map12 event12 chooses 22 on cycle0, otherwise 21/20, whose
    // opcode53 at offset51 registers RDI5 row18=2. Map31 function7 has
    // 37(ff,7) at offset21, then 50(8,9,10,11,34,35,36) at offset24.
    // EventMgr_setTextScript 0x37664..0x37670 sets _checkColorPrv;
    // setSelect 0x36c74 and initTextBox 0x36000 retain it. H3
    // 0x47bb4..0x47c30 scans row18's length byte 0x24; GetColorBy
    // 0x476e8 + RGB565 packing 0x60408..0x60418 produce 0x4a49.
    // This is a bounded event replay, with room traversal omitted.
    const manifest = json('manifest');
    const imageDimensions = Object.fromEntries(manifest.records
      .filter(record => /^mt\/_IMG_M_\d+$/.test(record.name ?? ''))
      .map(record => {
        const image = manifest.images.find(image => image.id === record.imageIds[0]);
        return [Number(record.name.match(/\d+$/)[0]), { w: image.width, h: image.height }];
      }));
    const characterData = {
      profileOfRow: row => getCharacterProfile(catalogs, row),
      profileName: profile => getProfileName(catalogs, profile),
    };
    const session = trackNativeNotebookColor(new GameSession({ mapsJson, spritesJson, characterData, imageDimensions }));
    session.game.clearCount = clearCount;
    setSwitchEvent(session.game, 122, switch122);
    const advanceUntil = predicate => {
      for (let count = 0; count < 500; count++) {
        if (predicate()) return;
        if (session.wait === 'dialogue') session.advanceDialogue();
        else if (session.wait === 'popup') session.dismissPopup();
        else {
          assert.ok([null, 'yield', 'yieldTo', 'delay', 'camera'].includes(session.wait), `unexpected wait ${session.wait}`);
          session.tick();
          session.didRender();
        }
      }
      assert.fail('bounded event did not reach its expected state');
    };
    // Obtain the prior profile row from the shipped map104 instruction;
    // do not inject row18 or bypass the corpse's cycle-dependent branch.
    const map104 = session.mapsById.get(104);
    const prior = map104.functions.chunks.flatMap(chunk =>
      decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: 104, chunkId: chunk.id }))
      .find(ins => ins.opcode === 53 && ins.operands[0] === 17);
    assert.ok(prior);
    session.execute({ id: 0, pc: 0 }, prior);
    assert.ok(getSwitchChar(session.game, 17) > 0);
    session.endEventToIdle();
    session.mapId = 12;
    const map12 = session.mapsById.get(12);
    session.initCamera(map12, 12);
    const queued = session.evaluateAndQueue(map12, map12.conditions.chunks.find(chunk => chunk.id === 12), 12);
    assert.deepEqual(queued.map(entry => entry.id), [expectedChunk]);
    session.pump();
    advanceUntil(() => clearCount === 0
      ? session.wait === null && session.funcQueue.length === 0
      : getSwitchChar(session.game, 18) === 2);
    if (clearCount === 0) {
      assert.equal(getSwitchChar(session.game, 18), 0, 'row18 is unavailable on the first cycle');
      assert.ok(getSwitchChar(session.game, 17) > 0);
      return;
    }
    assert.deepEqual([15, 16, 17, 18].map(row => getSwitchChar(session.game, row)), [0, 0, 0, 2]);
    session.endEventToIdle();
    const h = referenceHost(session);
    assert.equal(word565(description(h.c.buildSecondaryPlan(null)).color), 0xffff, 'idle notebook remains white');
    session.mapId = 31;
    const map31 = session.mapsById.get(31);
    session.initCamera(map31, 31);
    assert.deepEqual(session.evaluateAndQueue(map31, map31.conditions.chunks.find(chunk => chunk.id === 3), 3)
      .map(entry => entry.id), [7]);
    session.pump();
    advanceUntil(() => session.wait === 'select');
    assert.match(session.select.id, /^select:31:7:24:/);
    assert.equal(session.nativeCheckColorPrv, true);
    const rows = buildCharacterRows(Array.from({ length: 25 }, (_, row) => getSwitchChar(session.game, row)), catalogs);
    assert.deepEqual(rows.filter(row => row.profile === 6).map(row => row.row), [18]);
    const choiceBefore = JSON.stringify(session.select);
    const ink = description(h.c.buildSecondaryPlan(null));
    assert.deepEqual([ink.x, ink.y, ink.width], [11, 332, 218]);
    assert.equal(word565(ink.color), 0xffff);
    const adapter = h.c.secondaryCanvasAdapter({});
    adapter.text(ink.text, ink.x, ink.y, ink.color, ink.align, ink.width);
    assert.ok(h.pixels.size > 0);
    assert.deepEqual([...new Set(h.pixels.values())], ['rgb(255,255,255)']);
    assert.equal(JSON.stringify(session.select), choiceBefore, 'reference paint preserves the pending choice');
    // EventMgr_initTemp 0x37fb4 clears the scan flag at event end.
    const positions = [...h.pixels.keys()];
    session.endEventToIdle();
    h.pixels.clear();
    const white = description(h.c.buildSecondaryPlan(null));
    adapter.text(white.text, white.x, white.y, white.color, white.align, white.width);
    assert.deepEqual([...h.pixels.keys()], positions);
    assert.deepEqual([...new Set(h.pixels.values())], ['rgb(255,255,255)']);
  });
}

test('S12-05 shipped map50 replacement clears the flag before its choice and notebook', () => {
  // EventMgr_tickEvent 0x395b8 calls endEvent(0) -> initTemp
  // 0x38014/0x37fb4 before checkAndDoEvent(-1,id) at 0x395c4.
  // APK mf/_FILE_M_50 function3 at VFS0x54efa ends with20[3];
  // condition3 starts function4's choice50 at VFS0x54f67.
  const session = trackNativeNotebookColor(new GameSession({ mapsJson, spritesJson }));
  const chunk = mapsJson.maps.find(map => map.id === 50).functions.chunks.find(chunk => chunk.id === 3);
  session.mapId = 50;
  session.funcQueue = [{ id: 3, pc: 0, instructions: decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: 50, chunkId: 3 }) }];
  const dispatchFlags = [];
  const evaluateAndQueue = session.evaluateAndQueue;
  session.evaluateAndQueue = function (...args) {
    dispatchFlags.push(this.nativeCheckColorPrv);
    return evaluateAndQueue.apply(this, args);
  };
  session.pump();
  let dialogues = 0;
  while (session.wait === 'dialogue' && dialogues < 100) {
    assert.equal(session.nativeCheckColorPrv, true);
    dialogues++;
    session.advanceDialogue();
  }
  assert.equal(dialogues, 27);
  assert.equal(session.wait, 'yieldTo');
  assert.deepEqual(session.yieldTo, { op: 20, eventId: 3 });
  assert.equal(session.nativeCheckColorPrv, true, 'opcode20 defers endEvent until the handoff tick');
  session.tick();
  assert.deepEqual(dispatchFlags, [false], 'initTemp clears the old flag before replacement dispatch');
  assert.equal(session.wait, 'select');
  assert.match(session.select.id, /^select:50:4:0:/);
  assert.equal(session.nativeCheckColorPrv, false);
  for (let i = 0; i < 10; i++) session.tick();
  assert.equal(session.wait, 'select');
  assert.equal(session.nativeCheckColorPrv, false);
  assert.equal(word565(description(referenceHost(session).c.buildSecondaryPlan(null)).color), 0xffff);
});

test('S12-05 opcode19 clears the previous-color flag at its deferred minigame handoff', () => {
  // EventMgr_tickEvent 0x395e4 loads the minigame, then 0x395ec calls
  // endEvent(0) -> initTemp; the 0x37fb4 store clears _checkColorPrv.
  const session = choiceSession();
  session.pump();
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.nativeCheckColorPrv, true);
  session.funcQueue = [{ id: 4, pc: 0, instructions: [{ opcode: 19, operands: [3], offset: 0 }] }];
  session.advanceDialogue();
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.nativeCheckColorPrv, true, 'the queued opcode has not ended the event yet');
  session.tick();
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader.kind, 8);
  assert.equal(session.pendingLoader.miniId, 3);
  assert.equal(session.nativeCheckColorPrv, false);
});

test('ROP1-B36 (S12-05) the real bitmap paragraph renders white and does not use gray pen', () => {
  // Approved ROP1-B36: character description renders white regardless of checkColorPrv.
  const h = referenceHost({ nativeCheckColorPrv: true });
  assert.equal(h.detail.dscLengthPrefix, 36);
  const ink = description(h.c.buildSecondaryPlan(null));
  const adapter = h.c.secondaryCanvasAdapter({});
  adapter.text(ink.text, ink.x, ink.y, ink.color, ink.align, ink.width);
  // Approved ROP1-B318 (S20-04) widens row 18 by one glyph
  // ('알콜' -> '알코올'), so the ink coverage is 542, not 513.
  assert.equal(h.pixels.size, 542);
  assert.deepEqual([...new Set(h.pixels.values())], ['rgb(255,255,255)']);
  const positions = [...h.pixels.keys()];
  h.pixels.clear();
  h.c.session.nativeCheckColorPrv = false;
  const white = description(h.c.buildSecondaryPlan(null));
  adapter.text(white.text, white.x, white.y, white.color, white.align, white.width);
  assert.deepEqual([...h.pixels.keys()], positions);
  assert.deepEqual([...new Set(h.pixels.values())], ['rgb(255,255,255)']);
});

test('ROP1-B36 (S12-05) all shipped character descriptions render white regardless of flag', () => {
  // Raw RDI5 row18 is [size38, profile6, length36, text...]; approved ROP1-B36
  // renders white for all descriptions.
  for (let row = 0; row < 25; row++) {
    const detail = createCharacterDetail({ row, catalogs });
    const normal = description(characterDetailPlan(detail));
    const previous = description(characterDetailPlan(detail, 240, 400, { packId: 1, checkColorPrv: true }));
    assert.equal(word565(normal.color), 0xffff);
    assert.equal(word565(previous.color), 0xffff, `row${row}`);
  }
});

test('a choice without a preceding text opcode keeps the original white description', () => {
  const session = choiceSession({ precedingDialogue: false });
  session.pump();
  assert.equal(session.wait, 'select');
  assert.equal(session.nativeCheckColorPrv, false);
  const h = referenceHost(session);
  assert.equal(word565(description(h.c.buildSecondaryPlan(null)).color), 0xffff);
});

test('skipped dialogue does not set the prefix scan flag before a choice reference', () => {
  // EventMgr_setTextScript 0x3759c..0x375a8 returns on the skip flag
  // before reaching the _checkColorPrv=1 store at 0x37670.
  const session = choiceSession();
  session.skipping = true;
  session.pump();
  assert.equal(session.wait, 'select');
  assert.equal(session.nativeCheckColorPrv, false);
  assert.equal(word565(description(referenceHost(session).c.buildSecondaryPlan(null)).color), 0xffff);
});

test('other packs keep white character descriptions even with a Pack1 flag in a test double', () => {
  for (const packId of [2,3,4,5,6]) {
    const h = referenceHost({ nativeCheckColorPrv: true }, packId);
    assert.equal(word565(description(h.c.buildSecondaryPlan(null)).color), 0xffff);
  }
});

test('Pack1 tracking covers an already-started checkpoint dialogue and preserves it on reattachment', () => {
  const session = choiceSession();
  session.pump();
  session.nativeCheckColorPrv = true;
  assert.equal(trackNativeNotebookColor(session), session);
  assert.equal(session.nativeCheckColorPrv, true);
  const restored = new GameSession({ mapsJson, spritesJson });
  restored.mapId = session.mapId;
  restored.wait = 'dialogue';
  restored.dialogue = { ...session.dialogue };
  assert.equal(trackNativeNotebookColor(restored).nativeCheckColorPrv, true);
  restored.resetTransient();
  assert.equal(restored.nativeCheckColorPrv, false);
});

test('Pack2-6 sessions are returned with their methods and fields unchanged', () => {
  for (const id of [2,3,4,5,6]) {
    const session = { gamePack: { id }, execute() {}, resetTransient() {} };
    const entries = Object.entries(session);
    assert.equal(trackNativeNotebookColor(session), session);
    assert.deepEqual(Object.entries(session), entries);
  }
});
