/** RoP4 pack wiring (RoP4): registry entry + module hand-offs, Node-side.
 *
 * Proves the pack-4 wiring WITHOUT a browser: the registry descriptor,
 * the title -> new-game -> funnel chain, the op34 minigame hand-off
 * contract, the op26/op111 ending-screen routing, and the connected
 * scene/dialogue/input call sites. Every live-VM gap (op43 unimplemented,
 * unstaged scene banks) is asserted as a named boundary, never faked
 * green. (op34/op38 were specified-not-driven here until greedy2 wired
 * them to the minigame host: now `run`, driven in rop4-greedy2.test.js.)
 *
 * Ownership: pack-4 wiring job. No RoP1/RoP2/RoP3 module under test.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  ROP1_PACK,
  ROP2_PACK,
  ROP3_PACK,
  ROP4_PACK,
  SERIES_GAME_IDS,
  SERIES_PACKS,
  getGamePack,
  getPackOrientation,
  parseGameSelection,
  resolveGamePackFromSearch,
} from '../src/game/registry.js';
import {
  CONDITION_CODE_MAX_ROP4,
  CONDITION_WIDTHS_ROP4,
  FUNCTION_OPCODE_MAX_ROP4,
  FUNCTION_WIDTHS_ROP4,
} from '../src/game/rop4/opcode.js';
import { createTitleFlow, evalScene0Entry } from '../src/game/rop4/titleflow.js';
import {
  launchMinigame,
  MinigameSession,
  BlockPuzzleSession,
  DoorBlockSession,
  VERDICT_TRIGGER,
} from '../src/game/rop4/minigame-host.js';
import {
  RoP4EndingScreen,
  isDeathEnding,
  isGalleryEnding,
  creditsReachable,
  createUnlockState,
  applyUnlock,
  ROP4_CREDITS_PAIRED_ID,
  ROP4_ENDING_COUNT,
} from '../src/render/rop4/endingscreen.js';
import { buildRoP4RoomDrawList } from '../src/render/rop4/scene.js';
import { parseRoP4Markup } from '../src/render/rop4/markup.js';
import { layoutRoP4Dialogue, layoutRoP4Select } from '../src/render/rop4/dialogue.js';
import { tapAction4, touchPhase4, classifyKey4 } from '../src/game/rop4/input4.js';
import { resolveEvtIdx } from '../src/game/rop4/events4.js';
import { ROP4_FUNCTION_ROUTES } from '../src/game/rop4/vm-rop4.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', import.meta.url), 'utf8'));

// ---- 1. registry: pack 4 registered the way packs 1-3 are ----

test('rop4 registry: pack descriptor carries the proven native constants', () => {
  assert.equal(ROP4_PACK.id, 4);
  assert.equal(ROP4_PACK.slug, 'rop4');
  assert.equal(ROP4_PACK.playable, true);
  assert.equal(ROP4_PACK.orientation, 'landscape');
  assert.deepEqual({ ...ROP4_PACK.logical }, { width: 400, height: 240 });
  assert.equal(ROP4_PACK.dataBase, 'assets4/');
  assert.deepEqual([...ROP4_PACK.bootFiles], ['content.json', 'textbanks.json', 'audio.json']);
  assert.equal(ROP4_PACK.scenarioSource, 'rop4-scene-merged');
  assert.notEqual(ROP4_PACK.scenarioSource, ROP1_PACK.scenarioSource);
  assert.notEqual(ROP4_PACK.scenarioSource, ROP2_PACK.scenarioSource);
  assert.notEqual(ROP4_PACK.scenarioSource, ROP3_PACK.scenarioSource);
  assert.equal(ROP4_PACK.opcodes.functionWidths, FUNCTION_WIDTHS_ROP4);
  assert.equal(ROP4_PACK.opcodes.conditionWidths, CONDITION_WIDTHS_ROP4);
  assert.equal(ROP4_PACK.opcodes.functionOpcodeMax, FUNCTION_OPCODE_MAX_ROP4);
  assert.equal(ROP4_PACK.opcodes.conditionCodeMax, CONDITION_CODE_MAX_ROP4);
  assert.equal(ROP4_PACK.opcodes.functionWidths.length, 121);
  assert.equal(ROP4_PACK.opcodes.conditionWidths.length, 19);
  assert.equal(ROP4_PACK.opcodes.branchCountSigned, true);
  assert.equal(ROP4_PACK.opcodes.nulInclusiveStrings, true);
  assert.deepEqual({ ...ROP4_PACK.endings }, { count: 40, bankBytes: 11, maxId: 39 });
  assert.equal(ROP4_PACK.minigames.maxId, 10);
  assert.equal(ROP4_PACK.minigames.count, 11);
  assert.equal(ROP4_PACK.storage.profileKey, 'roomofprey4.profile');
  assert.equal(ROP4_PACK.hud, null);
});

test('rop4 registry: series order resolves game 4 to the playable pack', () => {
  // The series selector lists 검은방 1..6 (entries 5/6 added with the front
  // door, src/entry.js); pack 4 keeps index 3 and stays the same descriptor.
  assert.deepEqual([...SERIES_GAME_IDS], [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(SERIES_PACKS.map((pack) => pack.id), [1, 2, 3, 4, 5, 6]);
  assert.equal(SERIES_PACKS[3], ROP4_PACK);
  assert.equal(getGamePack(4), ROP4_PACK);
  assert.equal(getPackOrientation(ROP4_PACK), 'landscape');
  assert.equal(resolveGamePackFromSearch('?game=4'), ROP4_PACK);
  assert.deepEqual(parseGameSelection('?game=4'), { gameId: 4, selector: false });
});

test('rop4 registry: packs 1-3 resolve exactly as before', () => {
  assert.equal(resolveGamePackFromSearch(''), ROP1_PACK);
  assert.equal(resolveGamePackFromSearch('?game=1'), ROP1_PACK);
  assert.equal(getGamePack(2), ROP2_PACK);
  assert.equal(getGamePack(3), ROP3_PACK);
  assert.equal(getPackOrientation(ROP1_PACK), 'portrait');
  assert.equal(getPackOrientation(ROP2_PACK), 'portrait');
  assert.equal(getPackOrientation(ROP3_PACK), 'portrait');
});

// ---- 2. title flow -> new game -> scene 0 -> funnel ----

test('rop4 wiring: title boot drives to the enterGame handoff', () => {
  const flow = createTitleFlow({ content });
  const boot = flow.boot();
  assert.equal(boot.frame, 1);
  const splash = flow.tapTitle();
  assert.equal(splash.frame, 0);
  const menu = flow.selectMenuEntry(0, { savePresent: false });
  assert.equal(menu.frame, 10);
  const gameStart = flow.gameStartButton(0, { saveExists: false });
  assert.equal(gameStart.frame, 11);
  const handoff = flow.newLoadSlot(0, { occupied: false });
  assert.equal(handoff.kind, 'enterGame');
  assert.equal(handoff.sub, 2);
  assert.equal(handoff.screen, 'GameFrame');
  assert.equal(handoff.saveMode, 'new');
  assert.equal(flow.snapshot().frame, 1);
  assert.equal(flow.snapshot().sub, 2);
});

test('rop4 wiring: scene-0 funnel defaults to 163, buy arms to 48', () => {
  assert.deepEqual(evalScene0Entry({}), { scene: 163, chunk: 'F0', arm: 'default', op80: 163, hex: '5a010000000050a300' });
  assert.equal(evalScene0Entry({ buy1: true }).scene, 48);
  assert.equal(evalScene0Entry({ buy2: true }).scene, 48);
});

test('rop4 wiring: live-service + save-gated menu entries refuse, never fake', () => {
  const flow = createTitleFlow({ content });
  flow.boot();
  flow.tapTitle();
  for (const excluded of [3, 5, 6]) {
    assert.throws(() => flow.selectMenuEntry(excluded, { savePresent: true }), /live-service-excluded/);
  }
  assert.throws(() => flow.selectMenuEntry(1, { savePresent: false }), /needs a save file/);
});

// ---- 3. op34 hand-off: launch shape + one-shot verdict dispatch ----

test('rop4 wiring: op34 operands map to minigame-host launch fields', () => {
  const block = launchMinigame({
    gameIdx: 0, prompt: 'tutorial', winEvt: 10, loseEvt: 11, data: { row: [1, 2, 3, 4, 5, 6, 7, 8, 0] },
  });
  assert.ok(block instanceof BlockPuzzleSession);
  assert.equal(block.winEvt, 10);
  assert.equal(block.loseEvt, 11);
  const door = launchMinigame({
    gameIdx: 4, prompt: null, winEvt: 20, loseEvt: 21,
    data: { window: [{ type: 0, orient: 1 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] },
  });
  assert.ok(door instanceof DoorBlockSession);
  assert.throws(() => launchMinigame({ gameIdx: 11, winEvt: 1, loseEvt: 2 }), RangeError);
});

test('rop4 wiring: resolve() latches once and emits the CheckAndDoEvent record', () => {
  const session = new MinigameSession({ gameIdx: 5, prompt: null, winEvt: 30, loseEvt: 31 });
  const dispatch = session.resolve(true);
  assert.deepEqual({ ...dispatch }, { trigger: 0xFF, event: 30, bool: true });
  assert.equal(VERDICT_TRIGGER, 0xFF);
  assert.equal(session.resolve(false), null);
  assert.equal(session.resolveCount, 1);
  assert.ok(!('bank' in session) && !('switchBank' in session), 'verdicts write NO bank');
  const lost = new MinigameSession({ gameIdx: 5, prompt: null, winEvt: 30, loseEvt: 31 });
  assert.deepEqual({ ...lost.resolve(false) }, { trigger: 0xFF, event: 31, bool: false });
});

test('rop4 wiring: op43 is the credits and runs — the fail-closed era is over', () => {
  const routeOf = (op) => ROP4_FUNCTION_ROUTES[op];
  assert.equal(routeOf(34).route, 'run', 'op34 wired to the minigame host (greedy2)');
  assert.equal(routeOf(38).route, 'run', 'op38 wired to QteSession (greedy2)');
  // op43 is MovieSkip/staff-roll. It was fail-closed for most of this port and
  // that pin outlived the landing by half a day. A move BACK to 'fail-closed'
  // would mean the credits stopped rolling and ending 35 lost its staff park --
  // the only ending in the pack that reaches one.
  assert.equal(routeOf(43).route, 'run');
  assert.equal(routeOf(111).route, 'run');
  assert.equal(routeOf(26).route, 'run');
});

// ---- 4. op26/op111 hand-off: death vs gallery routing ----

test('rop4 wiring: death ending holds gameover, unlocks, quicksaves, continues', () => {
  assert.equal(content.endings.length, 40);
  assert.ok(isDeathEnding(19));
  assert.ok(!isGalleryEnding(19));
  const screen = new RoP4EndingScreen({ endings: content.endings });
  assert.equal(screen.start({ endingId: 19, gameoverInChunk: true, trailingTexts: ['a', 'b'] }), 'gameover-hold');
  const copy = screen.overlayCopy();
  assert.equal(copy.title, content.endings[19].title);
  assert.equal(copy.imageColumn, null);
  assert.equal(screen.releaseGameover(), 'unlock');
  const unlockState = createUnlockState();
  screen.unlock(unlockState);
  assert.deepEqual(screen.completeText(), ['a', 'b']);
  const prompt = screen.quicksave();
  assert.equal(prompt.type, 'quicksavePrompt');
  assert.deepEqual(prompt.frame, [2, 0xd]);
  const outcome = screen.dismissQuicksave();
  assert.deepEqual({ ...outcome }, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 19 });
});

test('rop4 wiring: gallery endings carry no gameover; only ending 35 reaches credits', () => {
  assert.ok(isGalleryEnding(35));
  assert.equal(ROP4_CREDITS_PAIRED_ID, 35);
  assert.equal(creditsReachable(35, true), true);
  assert.equal(creditsReachable(35, false), false);
  assert.equal(creditsReachable(19, true), false);
  const screen = new RoP4EndingScreen({ endings: content.endings });
  assert.equal(screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true }), 'credits');
  screen.runCredits();
  screen.unlock(createUnlockState());
  // Unattested pairings throw instead of inventing a flow.
  assert.throws(() => screen.start({ endingId: 36, gameoverInChunk: false, creditsInChunk: true }), RangeError);
  assert.throws(() => screen.start({ endingId: 19, gameoverInChunk: false }), RangeError);
  assert.throws(() => screen.start({ endingId: 35, gameoverInChunk: true }), RangeError);
});

test('rop4 wiring: unlock bank counts through the 11-byte 2-bit state', () => {
  const state = createUnlockState();
  applyUnlock(state, 19);
  applyUnlock(state, 35);
  assert.equal(state.bank.length, 11);
  assert.equal(ROP4_ENDING_COUNT, 40);
});

// ---- 5. connected call sites: scene render + dialogue + input ----

test('rop4 wiring: room draw list builds background-first with sprite assets', () => {
  const list = buildRoP4RoomDrawList({
    scene: { id: 0, mapFile: 0, bgm: 255, entry: 0, bg: 40 },
    mapFile: {
      sections: [],
      keyedA: [{ f: [5, 10, 20], extra: 7 }],
      keyedB: [],
      keyedC: [],
    },
    bg: { asset: 'df524_0', w: 400, h: 240, bpp: 8 },
  });
  const calls = list.calls;
  assert.equal(calls[0].kind, 'background');
  assert.equal(calls[0].asset, 'df524_0');
  const sprite = calls.find((c) => c.kind === 'sprite');
  assert.equal(sprite.family, 'colAni');
  assert.equal(sprite.defAsset, 'df943_0');
  assert.equal(sprite.imgAsset, 'df619_0');
  assert.equal(sprite.evtIdx, 7);
});

test('rop4 wiring: markup parses to laid-out pause-delimited pages', () => {
  // Markup input is CP949 body bytes (NUL stripped); ASCII-only keeps it trivial.
  const body = Uint8Array.from(Buffer.from('ab;cd`ef', 'latin1'));
  const segments = parseRoP4Markup(body, 'chunk');
  const laid = layoutRoP4Dialogue(segments, 'chunk');
  assert.equal(laid.pages.length, 2);
  assert.equal(laid.pages[0].lines.map((l) => l.text).join('|'), 'ab|cd');
  assert.equal(laid.pages[1].lines.map((l) => l.text).join('|'), 'ef');
});

test('rop4 wiring: select layout bars follow the op family', () => {
  const group = layoutRoP4Select({ opcode: 104, options: ['a', 'b', 'c'] }, 'select');
  assert.equal(group.barCount, 3);
  assert.equal(group.bars.length, 3);
  assert.equal(group.question, null);
  const asked = layoutRoP4Select({ opcode: 106, options: ['a', 'b', 'c'], question: '?' }, 'select');
  assert.equal(asked.question.text, '?');
  assert.throws(() => layoutRoP4Select({ opcode: 104, options: ['a', 'b'] }, 'select'), /needs 3 bars/);
});

test('rop4 wiring: tap resolves placement to a cond chunk, misses stop clean', () => {
  const decodedMap = {
    sections: [{ x: 1, y: 1, count: 1, entries: [{ f: [10, 20, 30, 40], extra: 7 }] }],
    keyedA: [],
  };
  const sceneRecord = {
    id: 0,
    conditions: { count: 8, chunks: [{ id: 7, hex: 'ff' }] },
    functions: { count: 0, chunks: [] },
  };
  const hit = tapAction4(decodedMap, sceneRecord, 20, 30);
  assert.equal(hit.tap.kind, 'hit');
  assert.equal(hit.tap.hit.evtIdx, 7);
  assert.deepEqual({ ...hit.resolution }, { status: 'chunk', condId: 7 });
  const miss = tapAction4(decodedMap, sceneRecord, 390, 230);
  assert.equal(miss.tap.kind, 'miss');
  assert.equal(miss.resolution, null);
});

test('rop4 wiring: evtIdx misses dangle by named reason, never chunk 0', () => {
  const bank = { conditions: { count: 2, chunks: [{ id: 0, hex: 'ff' }, { id: 1, hex: '' }] } };
  assert.deepEqual({ ...resolveEvtIdx(bank, 5) }, { status: 'dangle', reason: 'out-of-range' });
  assert.deepEqual({ ...resolveEvtIdx(bank, -1) }, { status: 'dangle', reason: 'negative' });
  assert.deepEqual({ ...resolveEvtIdx(bank, 1) }, { status: 'dangle', reason: 'empty-chunk' });
});

test('rop4 wiring: key + touch-phase classification follows the audited masks', () => {
  assert.equal(classifyKey4(0x10), 'ok');
  assert.equal(classifyKey4(0x1000), 'ok');
  assert.equal(classifyKey4(0x40000), 'skip');
  assert.equal(classifyKey4(1), 'direction');
  assert.equal(classifyKey4(0x8000), 'direction');
  assert.equal(classifyKey4(0xdead), 'unknown');
  assert.deepEqual({ ...touchPhase4('press', true) }, { kind: 'cursor-track' });
  assert.deepEqual({ ...touchPhase4('release', true) }, { kind: 'confirm-tap' });
  assert.deepEqual({ ...touchPhase4('release', false) }, { kind: 'ignored', why: 'outside-game-frame' });
});
