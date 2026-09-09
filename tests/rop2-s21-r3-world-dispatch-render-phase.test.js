/** S21-06 (round 3) — a world OK dispatched at the cursor render tail runs the
 *  interpreter's INITIAL tick only; the destination EventMgr render belongs to
 *  the NEXT timer callback.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - Cursor_drawCursor @0x30eb8 runs Cursor_doingOkKey while the OLD
 *     GameFrame_Render draws (@0x31124, item arm @0x31170).
 *   - Cursor_doingOkKey @0x30dd4 pauses the chapter clock (@0x30e10
 *     GameFrame_TimerPause) and calls EventMgr_OnEventMsgOkKey @0x3f9e8
 *     (@0x30e1c).
 *   - EventMgr_checkAndDoEvent @0x3f938 runs exactly ONE EventMgr_tickEvent
 *     (@0x3f96c -> @0x3fa04), installs EventMgr (@0x3f980 -> @0x3f9?? owner),
 *     and returns; it never re-enters the new Render.
 *   - GameFrame_Render @0x45850 returns from Map_drawMap (@0x45858) into its
 *     own UI/timer tail (@0x45880), not EventMgr_Render.
 *  So the first maze door parks a script yield at the end of this callback
 *  with MainFrame and the play-time clock untouched; the following 50 ms
 *  callback is the next interpreter frame.
 *
 *  The port's rop2DrainWorldDispatch (src/app.js) used to run public
 *  session.tick(50) here, which increments MainFrame and charges 50 ms of
 *  play time inside one host callback. These tests execute the real function
 *  over the shipped SCR_M_126 door event (VFS scene 126, condition chunk 2 =
 *  0x08 -> function 8 = 431b0d120000040a01360100020b2e84).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';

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
const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

const FN_NAMES = ['rop2DrainWorldDispatch'];
const DECLS = extractDeclarations(appSrc, FN_NAMES);

function createWorldHarness() {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(126);
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2 = {
    session,
    noteDialogueArt: () => {},
    primeFrameArt: () => {},
    syncSceneFromVm: () => {},
  };
  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    Date,
    canvas,
    rop2,
    rop2VmFn: (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2ResetWorldNav: () => {},
    rop2WorldPendingDispatch: null,
  };
  vm.createContext(sandbox);
  vm.runInContext(DECLS.get('rop2DrainWorldDispatch'), sandbox);
  const settleEntry = () => {
    for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0); i += 1) {
      if (session.wait === 'dialogue') {
        while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
        session.requestDialogueAdvance(() => true);
      } else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      else if (session.wait === 'delay') session.cutDelay();
      session.tick(50);
    }
  };
  return { session, sandbox, canvas, settleEntry };
}

test('S21-06 ELF words: the cursor-tail OK dispatch performs one tick and no destination render', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // Cursor_drawCursor @0x30eb8 -> Cursor_doingOkKey
  assert.equal(u32(0x31124), 0xebffff2a, '0x31124: bl Cursor_doingOkKey (@0x30dd4)');
  assert.equal(u32(0x31170), 0xebffff17, '0x31170: bl Cursor_doingOkKey (item-cursor arm)');
  // Cursor_doingOkKey: pause then dispatch OK
  assert.equal(u32(0x30e10), 0xeb0048aa, '0x30e10: bl GameFrame_TimerPause (@0x430c0)');
  assert.equal(u32(0x30e1c), 0xeb003af1, '0x30e1c: bl EventMgr_OnEventMsgOkKey (@0x3f9e8)');
  // EventMgr_checkAndDoEvent @0x3f938: one tick, then install
  assert.equal(u32(0x3f96c), 0xeb000024, '0x3f96c: bl EventMgr_tickEvent (@0x3fa04)');
  assert.equal(u32(0x3f980), 0xebffe885, '0x3f980: bl EventMgr_setElementFunc/owner install');
  // GameFrame_Render @0x45850 keeps its own tail (no EventMgr_Render re-dispatch)
  assert.equal(u32(0x45858), 0xeb006612, '0x45858: bl Map_drawMap');
  assert.equal(u32(0x45880), 0xebfffe20, '0x45880: bl GameFrame_drawTimer (@0x45108)');
});

test('S21-06: shipped SCR_M_126 door2 dispatch does not run a second VM frame in the host callback', async () => {
  const h = createWorldHarness();
  h.settleEntry();
  assert.equal(h.session.wait, null, 'the shipped entry settles to a room-idle GameFrame');
  assert.equal(h.session.mapId, 126);

  const frameBefore = h.session.gameFrameCount;
  const playBefore = h.session.game.playTimeMs;
  const dispatched = h.session.dispatchEvent(2, 2);
  assert.equal(dispatched, true, 'shipped door event 2 (condition chunk 2 = 0x08) dispatched');
  assert.equal(h.session.wait, 'yield', 'function 8 parks the one-frame yield (431b0d120000040a01360100020b2e84)');
  assert.equal(h.session.gameFrameCount, frameBefore, 'dispatch itself takes no MainFrame_Process step');

  await h.sandbox.rop2DrainWorldDispatch({
    verbLabel: 'dispatchEvent(2,2)', kind: 'door', trigger: 2, eventId: 2,
    mapBefore: 126, effectsBefore: h.session.effects.length, dispatched,
  });

  assert.equal(h.session.wait, 'yield',
    'the host tail must NOT consume the yield: EventMgr_checkAndDoEvent @0x3f96c runs one tick only');
  assert.equal(h.session.gameFrameCount, frameBefore,
    'no invented MainFrame_Process increment in the dispatch callback');
  assert.equal(h.session.game.playTimeMs, playBefore,
    'no invented 50 ms play-time charge in the dispatch callback');

  // The NEXT timer callback (one admitted 50 ms frame) is the interpreter step.
  h.session.tick(50);
  assert.equal(h.session.wait, 'delay', 'the following callback resumes the script (op10 delay)');
  assert.equal(h.session.gameFrameCount, frameBefore + 1);
  assert.equal(h.session.game.playTimeMs, playBefore + 50);
});
