/**
 * Surface S12 Round 3 — S12-03:
 *   Locked keyword tabs must not reveal a retained keyword title or location
 *   after restart.
 *
 * Native ARM32 (libroomofprey2.arm32):
 *   - GameData_initForRestart @0x42098: 0x42230..0x42244 resets
 *     _iKeywordAccessStatus to [0, 0, 0, 2] while preserving _switchKeyword.
 *   - GameData_LoadGame @0x42298: arg-zero restart (@0x4239c..0x423a0 ->
 *     @0x42798) calls GameData_initForRestart, restores the saved 42 keyword
 *     bytes (@0x427b4..0x427cc), and state 2 calls GameData_initForRestart
 *     again at @0x426f8 before auto-save.
 *   - KeywordMenu_drawBg @0x59d58: 0x59e00..0x59e18 skips the grid when
 *     _bInGame != 0 and _iKeywordAccessStatus[cat] == 0; after all footer
 *     prep arms join at @0x5a0a4 -> @0x5a114 (MenuFrame_drawItemDscBox),
 *     0x5a140..0x5a14c tests _iKeywordAccessStatus[cat] == 0 and branches to
 *     the epilogue @0x5a0b0 before drawing any title frame, subject, room or
 *     category footer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, backgroundName } from '../src/game/rop2/scenario.js';
import { getSwitchChar, getSwitchKeyword } from '../src/game/state.js';
import { loadManifest } from '../src/resources/assets.js';
import { keywordSwitchEnabled, loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import {
  createRoP2SavesAdapter,
  projectRoP2RunRecord,
  importRoP2RunRecord,
} from '../src/ui/rop2/host/saves.js';
import { describeRoP2MenuDraw, paintRoP2Menu } from '../src/render/rop2/menu.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const branchTarget = (buf, va) => {
  let off = buf.readUInt32LE(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'assets2/');
const imageDimensions = new Map();
for (const room of scenario.byRoom.values()) {
  const rec = manifest.recordByName.get(backgroundName(room.imageId));
  const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
}
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));

function loadSprite(name) {
  const rec = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(rec, `missing sprite ${name} in public/assets2/sprites.json`);
  return parseSpriteRecord(Buffer.from(rec.payloadHex, 'hex'), name);
}

const SPR_GM_T = loadSprite('s/SPR_GM_T');
const SPR_M_SUB = loadSprite('s/SPR_M_SUB');

function makeImg(w, h) {
  return { width: w, height: h, px: new Uint8ClampedArray(w * h * 4) };
}

function makeDummyCtx(w = 240, h = 400) {
  return {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    roundRect() {},
    closePath() {},
    fill() {},
    stroke() {},
    putImageData() {},
    getImageData: (_x, _y, gw = w, gh = h) => ({ width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4) }),
  };
}

function buildMenuArt(drawnStrings) {
  const CMENU = [];
  CMENU[0] = makeImg(123, 127);
  CMENU[1] = makeImg(125, 119);
  CMENU[2] = makeImg(19, 19);
  CMENU[3] = makeImg(21, 21);
  CMENU[4] = makeImg(6, 7);
  CMENU[6] = makeImg(18, 5);
  CMENU[7] = makeImg(5, 9);
  CMENU[8] = makeImg(5, 9);
  CMENU[9] = makeImg(17, 7);
  CMENU[10] = makeImg(17, 7);
  CMENU[11] = makeImg(9, 12);
  CMENU[12] = makeImg(18, 12);
  CMENU[13] = makeImg(18, 12);
  CMENU[14] = makeImg(12, 14);
  CMENU[15] = makeImg(13, 17);
  CMENU[16] = makeImg(9, 14);
  CMENU[17] = makeImg(9, 14);
  CMENU[18] = makeImg(14, 13);
  CMENU[19] = makeImg(16, 15);
  CMENU[20] = makeImg(9, 14);
  CMENU[21] = makeImg(8, 13);
  CMENU[22] = makeImg(8, 13);
  CMENU[23] = makeImg(5, 7);
  CMENU[24] = makeImg(5, 7);

  const GMEM = [];
  GMEM[0] = makeImg(5, 5);
  for (let i = 1; i <= 12; i += 1) GMEM[i] = makeImg(15, 13);
  GMEM[13] = makeImg(29, 5);
  GMEM[14] = makeImg(22, 5);
  GMEM[15] = makeImg(14, 5);
  GMEM[16] = makeImg(25, 5);
  GMEM[17] = makeImg(13, 5);
  GMEM[18] = makeImg(9, 11);
  GMEM[19] = makeImg(9, 11);

  return {
    banks: { CMENU, GMEM, I: [makeImg(16, 16)] },
    sprites: { GM_T: SPR_GM_T, M_SUB: SPR_M_SUB },
    spriteImages: {
      GM_T: Array.from({ length: 64 }, () => makeImg(64, 32)),
      M_SUB: Array.from({ length: 64 }, () => makeImg(64, 20)),
    },
    font: {
      font: {},
      layout: (text) => ({ text: String(text ?? ''), pages: [{ lines: [{ items: [{ char: String(text ?? '') }] }] }] }),
      drawPage: (_ctx, page) => {
        const lineText = (page?.lines ?? [])
          .map((l) => (l.items ?? []).map((it) => it.char ?? '').join(''))
          .join('\n');
        drawnStrings.push(lineText);
      },
    },
    makeTemp: (w, h) => {
      const ctx = makeDummyCtx(w, h);
      return { width: w, height: h, ctx, getContext: () => ctx };
    },
  };
}

function drainSessionToIdle(session, maxSteps = 3000) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < maxSteps) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'session drained to idle');
  assert.equal(session.funcQueue?.length ?? 0, 0, 'function queue drained');
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('S12-03 native ELF words: KeywordMenu_drawBg returns at @0x5a14c when access byte is zero; restart resets access to [0,0,0,2]', (t) => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return t.skip('Pack-2 ELF not available');
  const buf = fs.readFileSync(elfPath);

  // KeywordMenu_drawBg @0x59e10..0x59e18: cmp r3, #0; beq 0x5a048 (skip grid when access == 0)
  assert.equal(buf.readUInt32LE(0x59e10), 0xe3530000, '0x59e10: cmp r3, #0');
  assert.equal(branchTarget(buf, 0x59e18), 0x5a048, '0x59e18: beq 0x5a048');
  // KeywordMenu_drawBg @0x5a114: bl MenuFrame_drawItemDscBox @0x628cc
  assert.equal(branchTarget(buf, 0x5a114), 0x628cc, '0x5a114: bl MenuFrame_drawItemDscBox');
  // KeywordMenu_drawBg @0x5a140..0x5a14c: ldrb r3,[r2,r3]; cmp r3,#0; beq 0x5a0b0 (return before title/footer)
  assert.equal(buf.readUInt32LE(0x5a140), 0xe7d23003, '0x5a140: ldrb r3, [r2, r3]');
  assert.equal(buf.readUInt32LE(0x5a148), 0xe3530000, '0x5a148: cmp r3, #0');
  assert.equal(branchTarget(buf, 0x5a14c), 0x5a0b0, '0x5a14c: beq 0x5a0b0');
  // GameData_initForRestart @0x42234..0x42244: [3]=2, [1]=0, [2]=0, [0]=0
  assert.equal(buf.readUInt32LE(0x42234), 0xe3a00002, '0x42234: mov r0, #2');
  assert.equal(buf.readUInt32LE(0x42238), 0xe5c30003, '0x42238: strb r0, [r3, #3]');
  // GameData_LoadGame @0x423a0 -> 0x42798 bl GameData_initForRestart @0x42098, and @0x426f8 bl GameData_initForRestart
  assert.equal(branchTarget(buf, 0x423a0), 0x42798, '0x423a0: beq 0x42798');
  assert.equal(branchTarget(buf, 0x42798), 0x42098, '0x42798: bl GameData_initForRestart');
  assert.equal(branchTarget(buf, 0x426f8), 0x42098, '0x426f8: bl GameData_initForRestart');
});

test('S12-03: after restart, touching locked category-1 tab (108,136) hides retained keyword 31 title, frame, room and category footer', () => {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });

  const storage = makeMemoryStorage();
  const saves = createRoP2SavesAdapter({
    storage,
    publish: () => {},
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({
        itemSlots: [...(session.game.itemSlots ?? [])],
        collSwitch: session.game.collSwitch ?? 0,
      }),
      installRunSave: (decoded, { full }) => {
        importRoP2RunRecord(session, decoded.run, { full });
      },
    },
  });

  // 1) Normal scene-6 entry (ms/SCR_M_06 function 0 offset 489: op72(31, 2)) acquires keyword 31 ("이전의 사건").
  session.enterMap(6);
  drainSessionToIdle(session);
  assert.equal(getSwitchKeyword(session.game, 31), 2, 'scene 6 entry acquires keyword 31 at switch 2');
  const kw31 = content.keywordById.get(31);
  assert.equal(kw31?.category, 1);
  assert.equal(kw31?.subject, '이전의 사건');

  // Save the run and perform restart (GameData_LoadGame(0) -> full: false), then start in first room (scene 0).
  assert.equal(saves.saveRun(), true);
  assert.ok(saves.loadRun({ full: false }), 'restart loadRun({ full: false }) succeeds');
  assert.deepEqual(session.game.keywordAccessStatus, [0, 0, 0, 2], 'restart resets access bytes to [0, 0, 0, 2]');
  session.enterMap(0);
  drainSessionToIdle(session);

  // Restart retains keyword 31 while SCR_M_00 keeps category-1 access closed (keywordAccessStatus[1] === 0).
  assert.equal(getSwitchKeyword(session.game, 31), 2, 'restart preserves acquired keyword 31');
  assert.equal(session.game.keywordAccessStatus[1], 0, 'first room keeps category-1 access zero');

  const menu = createRoP2NativeMenu({
    getSnapshot: () => session.snapshot(),
    getRoster: () => session.charMenuRoster(),
    getCharRoster: (inGame = true) => session.gameMenuCharRoster({ inGame }),
    getContent: () => content,
    getKeywordCountByCat: (cat) => content.keywords.filter((k) => k.category === cat && keywordSwitchEnabled(getSwitchKeyword(session.game, k.id))).length,
    getKeywordSwitch: (id) => getSwitchKeyword(session.game, id),
    isKeywordEnabled: (id) => keywordSwitchEnabled(getSwitchKeyword(session.game, id)),
    getKeywordAccess: () => [...session.game.keywordAccessStatus],
  });

  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [...session.game.keywordAccessStatus] });
  menu.beginRender({ scheduled: true });

  // Touch second keyword-category tab at (108, 136): selects category 1 with gridFocus (kwTab === 0).
  const touchRes = menu.touch(108, 136);
  assert.equal(touchRes.verdict, 'kw-cat');
  menu.beginRender({ scheduled: true });
  const msnap = menu.snapshot();
  assert.equal(msnap.cat, 1, 'category 1 selected');
  assert.equal(msnap.kwTab, 0, 'grid focus active after KeywordMenu_Render prologue');

  const kwSwitches = new Map();
  for (const kw of content.keywords) {
    kwSwitches.set(kw.id, getSwitchKeyword(session.game, kw.id));
  }

  const buildExtra = (inGame, kwAccess) => ({
    rosterIds: session.gameMenuCharRoster({ inGame }),
    seen: new Set(),
    kwSwitch: kwSwitches,
    kwEnabled: (id) => keywordSwitchEnabled(kwSwitches.get(id)),
    inGame,
    charSwitch: (id) => getSwitchChar(session.game, id),
    kwAccess,
    mapIndex: session.rop2RoomId ?? session.mapId,
  });

  // 2) Locked category 1 (kwAccess[1] === 0): grid AND footer must be empty (only dsc-box).
  const lockedPlan = describeRoP2MenuDraw(msnap, session.snapshot(), content, buildExtra(true, [...session.game.keywordAccessStatus]));
  assert.equal(lockedPlan.tabKey, 'keyword');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'kw-rect').length, 0, 'locked tab hides grid cells (@0x59e18)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'kw-icon').length, 0, 'locked tab hides grid icons (@0x59e18)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'dsc-box').length, 1, 'draws empty description box (@0x5a114)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'edge-box').length, 0, 'locked tab suppresses title frame (@0x5a14c)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'num-title').length, 0, 'locked tab suppresses retained keyword title (@0x5a14c)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'text').length, 0, 'locked tab suppresses room and category footer (@0x5a14c)');

  const drawnStrings = [];
  const art = buildMenuArt(drawnStrings);
  paintRoP2Menu(makeDummyCtx(), lockedPlan, art);
  assert.deepEqual(drawnStrings, [], 'paintRoP2Menu draws no text in the locked category panel');

  // 3) Positive controls: opening category 1 (kwAccess[1] === 2) or out-of-game Collection reveals retained entries normally.
  const unlockedPlan = describeRoP2MenuDraw(msnap, session.snapshot(), content, buildExtra(true, [0, 2, 0, 2]));
  assert.equal(unlockedPlan.draws.filter((d) => d.kind === 'kw-rect').length, 4, 'unlocked category 1 shows all 4 retained scene-6 cells (ids 34..31)');
  assert.equal(unlockedPlan.draws.some((d) => d.kind === 'edge-box'), true);
  assert.equal(unlockedPlan.draws.some((d) => d.kind === 'num-title' && d.text === '여승아'), true);
  assert.equal(unlockedPlan.draws.some((d) => d.kind === 'text' && d.text === '사다리의 방'), true);
  assert.equal(unlockedPlan.draws.some((d) => d.kind === 'text' && d.text === '류태현 루트'), true);
  const unlockedKw31Plan = describeRoP2MenuDraw({ ...msnap, sel: 3 }, session.snapshot(), content, buildExtra(true, [0, 2, 0, 2]));
  assert.equal(unlockedKw31Plan.draws.some((d) => d.kind === 'num-title' && d.text === '이전의 사건'), true);

  const collectionPlan = describeRoP2MenuDraw(msnap, session.snapshot(), content, buildExtra(false, [0, 0, 0, 2]));
  assert.equal(collectionPlan.draws.some((d) => d.kind === 'edge-box'), true, 'out-of-game Collection is unaffected');
});
