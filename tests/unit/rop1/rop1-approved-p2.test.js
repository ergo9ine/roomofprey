// Consolidated unit suite (31 source files): tests/unit/rop1/rop1-approved-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { nativeSequenceCollisionRect } from '../../../src/game/cursor-geometry.js';
import { hexToBytes } from '../../../src/game/opening.js';
import { checkNativeCursorContact, NativeCursorInput, resolveSceneLayout, useItemOn } from '../../../src/game/player-actions.js';
import { ROP1_PACK } from '../../../src/game/registry.js';
import { decodeFunctionChunk, parseConditionChunk } from '../../../src/game/script.js';
import { insertItem, setSwitchEvent } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { mountMiniGame } from '../../../src/minigames/view.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { creditsPlan, paintCreditsPlan } from '../../../src/render/native-credits.js';
import { native565RasterCanvas } from '../../../src/render/native-presentation.js';
import { Renderer, titleBannerPlan } from '../../../src/render/renderer.js';
import { getEndingDsc, getKeywordDsc, getKeywordSubject, loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { createNativeCredits, creditsLastLineY, creditsRollEndYForLineCount, isCreditsRollCleared, NORMAL_STEP, PHASE0_Y0, PHASE1_THRESHOLD } from '../../../src/ui/native-credits.js';
import { createEndingDetail, createKeywordDetail } from '../../../src/ui/native-secondary-menu.js';
import { miniHost } from '../../helpers/s21-mini-host.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { deflateSync } from 'node:zlib';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-approved-b193-map10-event4-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b193-map10-event4-item-guard", async () => {
/**
 * Approved ROP1-B193 (S02-W14): Map 10 event 4 (stuck rod table) —
 * the stuck-rod branch sub[0] COND 11(44) -> fn 9 has no COND 6(1), so any held item replays the stuck-rod examine line. The port inserts COND 11(44) & COND 6(1) -> fn 6 before it, so a held item plays the wrong-item line while the bare hand keeps fn 9.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(10);
  session.mapId = 10;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  return session.evaluateAndQueue(map, chunk, 4).map((entry) => entry.id);
}

test('Approved ROP1-B193 (S02-W14): a held item in the completed state plays the fn 6 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 24, switches: [44] }), [6]);
  // Bare hand in the same completed state keeps the shipped fn 9.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [44] }), [9]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 24 }), [10]);
});

test('Approved ROP1-B193 (S02-W14): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 10);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 4)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.ok(table, `pack ${id} parses Map 10 chunk 4`);
    assert.equal(table.branches[0].at(-1).id, 9, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x2c, 0xff, 0xff, 0x09];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x0a;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 4)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches[0].at(-1).id, 10, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/core/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B193 \(S02-W14\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W14/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b194-map11-event4-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b194-map11-event4-item-guard", async () => {
/**
 * Approved ROP1-B194 (S02-W15): Map 11 event 4 (stuck rod table) —
 * the stuck-rod branch sub[0] COND 11(45) -> fn 6 has no COND 6(1), so any held item replays the stuck-rod examine line. The port inserts COND 11(45) & COND 6(1) -> fn 4 before it, so a held item plays the wrong-item line while the bare hand keeps fn 6.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(11);
  session.mapId = 11;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  return session.evaluateAndQueue(map, chunk, 4).map((entry) => entry.id);
}

test('Approved ROP1-B194 (S02-W15): a held item in the completed state plays the fn 4 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 20, switches: [45] }), [4]);
  // Bare hand in the same completed state keeps the shipped fn 6.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [45] }), [6]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 20 }), [7]);
});

test('Approved ROP1-B194 (S02-W15): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 11);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 4)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.ok(table, `pack ${id} parses Map 11 chunk 4`);
    assert.equal(table.branches[0].at(-1).id, 6, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x2d, 0xff, 0xff, 0x06];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x07;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 4)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches[0].at(-1).id, 7, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/core/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B194 \(S02-W15\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W15/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b195-map12-event4-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b195-map12-event4-item-guard", async () => {
/**
 * Approved ROP1-B195 (S02-W16): Map 12 event 4 (stuck rod table) —
 * the stuck-rod branch sub[0] COND 11(46) -> fn 10 has no COND 6(1), so any held item replays the stuck-rod examine line. The port inserts COND 11(46) & COND 6(1) -> fn 7 before it, so a held item plays the wrong-item line while the bare hand keeps fn 10.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(12);
  session.mapId = 12;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  return session.evaluateAndQueue(map, chunk, 4).map((entry) => entry.id);
}

test('Approved ROP1-B195 (S02-W16): a held item in the completed state plays the fn 7 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 23, switches: [46] }), [7]);
  // Bare hand in the same completed state keeps the shipped fn 10.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [46] }), [10]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 23 }), [11]);
});

test('Approved ROP1-B195 (S02-W16): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 12);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 4)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.ok(table, `pack ${id} parses Map 12 chunk 4`);
    assert.equal(table.branches[0].at(-1).id, 10, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x2e, 0xff, 0xff, 0x0a];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x0b;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 4)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches[0].at(-1).id, 11, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/core/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B195 \(S02-W16\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W16/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b196-map19-event8-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b196-map19-event8-item-guard", async () => {
/**
 * Approved ROP1-B196 (S02-W17): Map 19 event 8 (narrow duct) —
 * the narrow-duct branch sub[0] COND 11(83) -> fn 21 has no COND 6(1), so any held item plays the narrow-duct line. The port inserts COND 11(83) & COND 6(1) -> fn 7 before it, so a held item plays the wrong-item line while the bare hand keeps fn 21.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(19);
  session.mapId = 19;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 8);
  return session.evaluateAndQueue(map, chunk, 8).map((entry) => entry.id);
}

test('Approved ROP1-B196 (S02-W17): a held item in the completed state plays the fn 7 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 30, switches: [83] }), [7]);
  // Bare hand in the same completed state keeps the shipped fn 21.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [83] }), [21]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 30 }), [7]);
});

test('Approved ROP1-B196 (S02-W17): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 19);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 8);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 8)
      .find((node) => node.kind === 'branch' && node.branches.length === 8);
    assert.ok(table, `pack ${id} parses Map 19 chunk 8`);
    assert.equal(table.branches[0].at(-1).id, 21, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x53, 0xff, 0xff, 0x15];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x16;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 8)
    .find((node) => node.kind === 'branch' && node.branches.length === 8);
  assert.equal(table.branches[0].at(-1).id, 22, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/core/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B196 \(S02-W17\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W17/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b197-map32-event7-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b197-map32-event7-item-guard", async () => {
/**
 * Approved ROP1-B197 (S02-W18): Map 32 event 7 (main lever switch) —
 * the thrown-main-lever branch sub[0] COND 11(22) -> fn 34 has no COND 6(1), so any held item replays the lever line. The port inserts COND 11(22) & COND 6(1) -> fn 2 before it on top of Approved ROP1-B167, so a held item plays the wrong-item line while the bare hand keeps fn 34.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(32);
  session.mapId = 32;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  return session.evaluateAndQueue(map, chunk, 7).map((entry) => entry.id);
}

test('Approved ROP1-B197 (S02-W18): a held item in the completed state plays the fn 2 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 49, switches: [22] }), [2]);
  // Bare hand in the same completed state keeps the shipped fn 34.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [22] }), [34]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 52, profile: 8 }), [2]);
  assert.deepEqual(queueFor({ item: 52, profile: 8, switches: [21] }), [40]);
  assert.deepEqual(queueFor({ item: 52, profile: 8, switches: [18, 19, 20] }), [37]);
  assert.deepEqual(queueFor({ item: 52, profile: 8, cursorType: 0 }), [44]);
});

test('Approved ROP1-B197 (S02-W18): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 32);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 7)
      .find((node) => node.kind === 'branch' && node.branches.length === 12);
    assert.ok(table, `pack ${id} parses Map 32 chunk 7`);
    assert.equal(table.branches[0].at(-1).id, 34, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x16, 0xff, 0xff, 0x22];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x23;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 7)
    .find((node) => node.kind === 'branch' && node.branches.length === 12);
  assert.equal(table.branches[0].at(-1).id, 35, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/core/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B197 \(S02-W18\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W18/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b199-map5-scratch-zone-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b199-map5-scratch-zone-order", async () => {
/**
 * Approved ROP1-B199 (S02-X01): Map 5 (5층 / 창고안쪽) event 8 -> function 17
 * (the floor scratch marks) leaves event 12's gap zone (zone index 9) shown
 * and event 10's cabinet zone (zone index 7) hidden, although the cabinet has
 * not been pulled out yet (bit 34 clear). The player can then use the antenna
 * (item 17) on the gap and fish the key out of it before the cabinet scene
 * (function 24) and the intended key discovery (function 29) happen; a
 * re-entry in the same switch state loads entry function 2 which writes the
 * opposite (zone 7 shown, zone 9 hidden).
 *
 * Native evidence: EventMgr_setObjScript 0x384ac case 33 (0x384d8) reads three
 * bytes and tail-calls Objects_setShow 0x5a5d4; kind 6 writes the show byte at
 * _cEvtZone[index*0x28+0x10] (0x5a604), the byte Cursor_CheckObject reads at
 * 0x307bc. The shipped function 17 (VFS 0x2b2f7,
 * 25001f030086005d000e020425ff2025ff2125ff222106070021060901381a02372101)
 * ends with 21 06 07 00 / 21 06 09 01. EventMgr_doInterpreteEvent 0x390b4 /
 * EventMgr_doInterpreteSubEvent 0x391a0 pick the first branch that queues:
 * chunk 12 (VFS 0x2b14f, ff0405050305f324ffff1bf801f0111cf80107f322ffff1d)
 * branch 1 C6(1) & C14(17) -> F28 has no COND 11(34), unlike its sibling
 * branch 3 C11(34) -> F29.
 *
 * The port (pack 1 only) writes the entry function 2 form 21 06 07 01 /
 * 21 06 09 00 into function 17 and adds COND 11(34) to the antenna branch.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function eventQueue(mapId, chunkId, { item = 0, profile = 0, cursorType = 1, triggerType = 1, switches = [], clearCount = 0, gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile], clearCount });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = triggerType;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

function inspectAtPile(session, x, y) {
  session.game.cursor = { x, y };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(session.mapId), session.nativeCursorSpriteDefs);
}

test('Approved ROP1-B199 (S02-X01): the scratch marks keep the cabinet zone and hide the gap until bit 34', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  for (const sw of [29, 30, 31, 32]) setSwitchEvent(session.game, sw, 1);
  session.loadMap(5);
  drain(session);
  const map = session.mapsById.get(5);

  // Event 8 (the floor marks) queues function 17 through the shipped table.
  const queued = session.evaluateAndQueue(map, map.conditions.chunks.find((entry) => entry.id === 8), 8);
  assert.deepEqual(queued.map((entry) => entry.id), [17]);
  drain(session);
  assert.equal(session.game.objShow['6:7'], true, 'cabinet zone (index 7, event 10) stays shown');
  assert.equal(session.game.objShow['6:9'], false, 'gap zone (index 9, event 12) stays hidden');
  assert.equal(session.game.eventBytes[33 >> 3] & (1 << (33 & 7)), 1 << (33 & 7), 'bit 33 is set');

  // The cabinet is selectable and the real event 10 queues function 24.
  const cabinet = inspectAtPile(session, 118, 30);
  assert.deepEqual(cabinet.hit, { kind: 'zone', index: 7, eventId: 10 });
  assert.equal(session.inspect(10), true);
  drain(session);
  assert.equal(session.game.objShow['6:7'], false, 'function 24 hides the cabinet zone');
  assert.equal(session.game.objShow['6:9'], true, 'function 24 shows the gap zone');
  assert.equal(session.game.eventBytes[34 >> 3] & (1 << (34 & 7)), 1 << (34 & 7), 'bit 34 is set');

  // With the cabinet pulled, the antenna on the gap hands out the key.
  session.game.cursorType = 1;
  session.game.useData = [17, 0, 0];
  const gap = session.evaluateAndQueue(map, map.conditions.chunks.find((entry) => entry.id === 12), 12);
  assert.deepEqual(gap.map((entry) => entry.id), [28]);
  drain(session);
  assert.ok(session.game.itemSlots.includes(18), 'the key (item 18) was acquired');
  assert.equal(session.game.eventBytes[36 >> 3] & (1 << (36 & 7)), 1 << (36 & 7), 'bit 36 is set');
});

test('Approved ROP1-B199 (S02-X01): the antenna branch requires bit 34', () => {
  const before = { item: 17, switches: [29, 30, 31, 32, 33, 35] };
  const after = { item: 17, switches: [29, 30, 31, 32, 33, 34, 35] };
  // Controls: the bare hand keeps its shipped empty-gap and completed-gap lines.
  assert.deepEqual(eventQueue(5, 12, before), [7]);
  assert.deepEqual(eventQueue(5, 12, after), [28]);
  assert.deepEqual(eventQueue(5, 12, { ...before, cursorType: 0 }), []);
  assert.deepEqual(eventQueue(5, 12, { ...after, cursorType: 0 }), [29]);
  // A wrong item on the opened gap still plays the wrong-item line.
  assert.deepEqual(eventQueue(5, 12, { item: 12, switches: [36] }), [7]);
});

test('Approved ROP1-B199 (S02-X01): packs 2-6 and a non-matching chunk keep the shipped bytes', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 5);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 12);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const fn = session.decodeFunction(map, 17);
    assert.deepEqual(Array.from(fn.find((ins) => ins.offset === 21).operands), [6, 7, 0], `pack ${id} function 17 zone 7 write`);
    assert.deepEqual(Array.from(fn.find((ins) => ins.offset === 25).operands), [6, 9, 1], `pack ${id} function 17 zone 9 write`);
    const table = session.loadConditionChunk(map, bytes, 12)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    const antenna = table.branches.find((branch) => branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}`).join(' ') === 'c6 c14 f28');
    assert.deepEqual(antenna.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`),
      ['c6[1]', 'c14[17]', 'f28'], `pack ${id} keeps the shipped antenna branch`);
  }

  // A different asset (the sibling branch's function id) is left untouched.
  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x22
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x1d);
  assert.ok(at > 0, 'shipped sibling branch bytes present');
  edited[at + 4] = 0x1e;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 12)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  const antenna = table.branches.find((branch) => branch.at(-1).kind === 'func' && branch.at(-1).id === 28);
  assert.deepEqual(antenna.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}`), ['c6', 'c14', 'f28'],
    'a non-matching chunk keeps the shipped antenna branch');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b200-map1-wastebin-item-wrongline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b200-map1-wastebin-item-wrongline", async () => {
/**
 * Approved ROP1-B200 (S02-X02): Map 1 (5층 사무실) event 6 (overturned waste
 * bin, zone 2) has only the shipped branches C11(7) -> F13 (already searched)
 * and the unconditional F14 (bare-hand action: lighter item 1 + bit 7). No
 * branch reads the cursor type, so using any held item on the bin queues the
 * bare-hand F14 and hands out the lighter instead of the wrong-item line F10
 * the neighbouring objects use.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11
 * (0x3911c -> EventMgr_onConditions 0x38cc8 / EventMgr_onCondDefaultSw
 * 0x386d8) and COND 6 (0x38e88 compares the byte read by COND 6 with
 * Cursor_getCursorType 0x300a4); EventMgr_doInterpreteSubEvent 0x391a0 stops
 * at the first branch that queues. Chunk 6 of map 1 (VFS 0x25a69,
 * ff020501f307ffff0d0e) has no COND 6. The port (pack 1 only) inserts
 * COND 6(1) -> fn 10 before the shipped branches.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

const BIN_STATE = [1, 2, 3, 4, 6, 8];

function binSession({ item = 2, cursorType = 1, switches = BIN_STATE } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [item, 0, 0] });
  session.game.itemSlots = item === 0 ? [] : [item];
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(1);
  drain(session);
  session.game.cursorType = cursorType;
  return session;
}

function eventQueue(chunkId, { item = 0, cursorType = 1, switches = [], gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(1);
  session.mapId = 1;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B200 (S02-X02): an item on the waste bin plays the wrong-item line, not the lighter', () => {
  const session = binSession();
  assert.equal(session.inspect(6), true);
  drain(session);
  assert.equal(session.game.itemSlots.includes(1), false, 'the held item does not take the lighter');
  assert.equal(session.game.itemSlots.includes(2), true, 'the held candle is untouched');
  assert.equal(session.game.eventBytes[7 >> 3] & (1 << (7 & 7)), 0, 'bit 7 stays clear');

  // Control: the bare hand keeps the shipped action branch and still takes
  // the lighter through the real event dispatch.
  const bare = binSession({ item: 0, cursorType: 0 });
  assert.equal(bare.inspect(6), true);
  drain(bare);
  assert.equal(bare.game.itemSlots.includes(1), true, 'the bare hand still takes the lighter');
  assert.equal(bare.game.eventBytes[7 >> 3] & (1 << (7 & 7)), 1 << (7 & 7), 'bit 7 is set');
});

test('Approved ROP1-B200 (S02-X02): after the bin is emptied the held item still gets fn 10', () => {
  // Branch selection through the real chunk evaluator: bit 7 selects F13 for
  // the bare hand and must select the wrong-item F10 for a held item.
  assert.deepEqual(eventQueue(6, { item: 2, switches: [...BIN_STATE, 7] }), [10]);
  assert.deepEqual(eventQueue(6, { cursorType: 0, switches: [...BIN_STATE, 7] }), [13]);
  assert.deepEqual(eventQueue(6, { cursorType: 0, switches: BIN_STATE }), [14]);
});

test('Approved ROP1-B200 (S02-X02): packs 2-6 and a non-matching chunk keep the shipped branch', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 6);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 6)
      .find((node) => node.kind === 'branch' && node.branches.length === 2);
    assert.equal(table.branches.length, 2, `pack ${id} keeps two shipped branches`);
    assert.equal(table.branches[0].at(-1).id, 13, `pack ${id} keeps the shipped first branch`);
  }

  const edited = Uint8Array.from(bytes);
  assert.equal(edited.at(-1), 0x0e, 'shipped F14 byte');
  edited[edited.length - 1] = 0x0f;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 6)
    .find((node) => node.kind === 'branch' && node.branches.length === 2);
  assert.equal(table.branches.length, 2, 'a non-matching chunk is left untouched');

  // The production evaluator on a different asset keeps the shipped action
  // branch (the correction is keyed by the complete shipped chunk bytes).
  const editedMaps = JSON.parse(JSON.stringify(mapsJson));
  editedMaps.maps.find((entry) => entry.id === 1).conditions.chunks.find((entry) => entry.id === 6).hex
    = Buffer.from(edited).toString('hex');
  const editedSession = new GameSession({ mapsJson: editedMaps, spritesJson, nativeUseData: [2, 0, 0] });
  const editedMap = editedSession.mapsById.get(1);
  editedSession.mapId = 1;
  editedSession.game.cursorType = 1;
  editedSession.game.triggerType = 1;
  for (const sw of BIN_STATE) setSwitchEvent(editedSession.game, sw, 1);
  assert.deepEqual(editedSession.evaluateAndQueue(editedMap, editedMap.conditions.chunks.find((entry) => entry.id === 6), 6)
    .map((entry) => entry.id), [15], 'the edited asset keeps the shipped action branch');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b201-map1-spilled-waste-item-wrongline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b201-map1-spilled-waste-item-wrongline", async () => {
/**
 * Approved ROP1-B201 (S02-X03): Map 1 (5층 사무실) event 7 (the spilled
 * contents of the waste bin, zone 3) shares the cursor-blind table of event 6:
 * only C11(7) -> F13 (already searched) and the unconditional F14 (bare-hand
 * action: lighter item 1 + bit 7). Using any held item on the spilled waste
 * queues the bare-hand F14 and hands out the lighter instead of the wrong-item
 * line F10 the neighbouring objects use.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11
 * (0x3911c -> EventMgr_onConditions 0x38cc8 / EventMgr_onCondDefaultSw
 * 0x386d8) and COND 6 (0x38e88 compares the byte read by COND 6 with
 * Cursor_getCursorType 0x300a4); EventMgr_doInterpreteSubEvent 0x391a0 stops
 * at the first branch that queues. Chunk 7 of map 1 (VFS 0x25a73,
 * ff020501f307ffff0d0e) has no COND 6. The port (pack 1 only) inserts
 * COND 6(1) -> fn 10 before the shipped branches.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

const BIN_STATE = [1, 2, 3, 4, 6, 8];

function binSession({ item = 2, cursorType = 1, switches = BIN_STATE } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [item, 0, 0] });
  session.game.itemSlots = item === 0 ? [] : [item];
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(1);
  drain(session);
  session.game.cursorType = cursorType;
  return session;
}

function eventQueue(chunkId, { item = 0, cursorType = 1, switches = [], gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(1);
  session.mapId = 1;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B201 (S02-X03): an item on the spilled waste plays the wrong-item line', () => {
  const session = binSession();
  assert.equal(session.inspect(7), true);
  drain(session);
  assert.equal(session.game.itemSlots.includes(1), false, 'the held item does not take the lighter');
  assert.equal(session.game.itemSlots.includes(2), true, 'the held candle is untouched');
  assert.equal(session.game.eventBytes[7 >> 3] & (1 << (7 & 7)), 0, 'bit 7 stays clear');

  // Control: the bare hand keeps the shipped action branch.
  const bare = binSession({ item: 0, cursorType: 0 });
  assert.equal(bare.inspect(7), true);
  drain(bare);
  assert.equal(bare.game.itemSlots.includes(1), true, 'the bare hand still takes the lighter');
  assert.equal(bare.game.eventBytes[7 >> 3] & (1 << (7 & 7)), 1 << (7 & 7), 'bit 7 is set');
});

test('Approved ROP1-B201 (S02-X03): after the bin is emptied the held item still gets fn 10', () => {
  assert.deepEqual(eventQueue(7, { item: 2, switches: [...BIN_STATE, 7] }), [10]);
  assert.deepEqual(eventQueue(7, { cursorType: 0, switches: [...BIN_STATE, 7] }), [13]);
  assert.deepEqual(eventQueue(7, { cursorType: 0, switches: BIN_STATE }), [14]);
});

test('Approved ROP1-B201 (S02-X03): packs 2-6 and a non-matching chunk keep the shipped branch', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 7)
      .find((node) => node.kind === 'branch' && node.branches.length === 2);
    assert.equal(table.branches.length, 2, `pack ${id} keeps two shipped branches`);
    assert.equal(table.branches[0].at(-1).id, 13, `pack ${id} keeps the shipped first branch`);
  }

  const edited = Uint8Array.from(bytes);
  edited[edited.length - 1] = 0x0f;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 7)
    .find((node) => node.kind === 'branch' && node.branches.length === 2);
  assert.equal(table.branches.length, 2, 'a non-matching chunk is left untouched');

  const editedMaps = JSON.parse(JSON.stringify(mapsJson));
  editedMaps.maps.find((entry) => entry.id === 1).conditions.chunks.find((entry) => entry.id === 7).hex
    = Buffer.from(edited).toString('hex');
  const editedSession = new GameSession({ mapsJson: editedMaps, spritesJson, nativeUseData: [2, 0, 0] });
  const editedMap = editedSession.mapsById.get(1);
  editedSession.mapId = 1;
  editedSession.game.cursorType = 1;
  editedSession.game.triggerType = 1;
  for (const sw of BIN_STATE) setSwitchEvent(editedSession.game, sw, 1);
  assert.deepEqual(editedSession.evaluateAndQueue(editedMap, editedMap.conditions.chunks.find((entry) => entry.id === 7), 7)
    .map((entry) => entry.id), [15], 'the edited asset keeps the shipped action branch');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b202-map3-bed-item-wrongline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b202-map3-bed-item-wrongline", async () => {
/**
 * Approved ROP1-B202 (S02-X04): Map 3 (5층 병실) event 16 (bed sheet sprite 4)
 * is the bare stream C13(1) -> F25 with no cursor branch, so using any held
 * item on the bed queues the bare-hand action F25 and hands out the spanner
 * (item 12, bit 21) instead of the wrong-item line F7 the neighbouring
 * pick-ups use (event 15 here and map 4 event 7 carry COND 6(1)).
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 13
 * (trigger-type equality) and COND 6 (0x38e88 compares the byte read by
 * COND 6 with Cursor_getCursorType 0x300a4); EventMgr_doInterpreteSubEvent
 * 0x391a0 stops at the first branch that queues. Chunk 16 of map 3
 * (VFS 0x2803c, f10119) is the stream C13(1) F25. The port (pack 1 only)
 * replaces it with the two-branch form C13(1) & C6(1) -> F7 / C13(1) -> F25.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

const BED_STATE = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 20];

function bedSession({ item = 9, cursorType = 1 } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [item, 0, 0] });
  session.game.itemSlots = item === 0 ? [] : [item, 10];
  for (const sw of BED_STATE) setSwitchEvent(session.game, sw, 1);
  session.loadMap(3);
  drain(session);
  session.game.cursorType = cursorType;
  return session;
}

function eventQueue({ item = 0, cursorType = 1, triggerType = 1, gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(3);
  session.mapId = 3;
  session.game.cursorType = cursorType;
  session.game.triggerType = triggerType;
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  return session.evaluateAndQueue(map, chunk, 16).map((entry) => entry.id);
}

test('Approved ROP1-B202 (S02-X04): an item on the bed does not take the spanner', () => {
  const session = bedSession();
  assert.equal(session.inspect(16), true);
  drain(session);
  assert.equal(session.game.itemSlots.includes(12), false, 'the held item does not take the spanner');
  assert.equal(session.game.eventBytes[21 >> 3] & (1 << (21 & 7)), 0, 'bit 21 stays clear');

  // Control: the bare hand keeps the shipped action and still takes the spanner.
  const bare = bedSession({ item: 0, cursorType: 0 });
  assert.equal(bare.inspect(16), true);
  drain(bare);
  assert.equal(bare.game.itemSlots.includes(12), true, 'the bare hand still takes the spanner');
  assert.equal(bare.game.eventBytes[21 >> 3] & (1 << (21 & 7)), 1 << (21 & 7), 'bit 21 is set');
});

test('Approved ROP1-B202 (S02-X04): the cursor and trigger branches keep their shipped targets', () => {
  assert.deepEqual(eventQueue({ item: 9 }), [7]);
  assert.deepEqual(eventQueue({ cursorType: 0 }), [25]);
  assert.deepEqual(eventQueue({ item: 9, triggerType: 0 }), []);
  assert.deepEqual(eventQueue({ cursorType: 0, triggerType: 0 }), []);
});

test('Approved ROP1-B202 (S02-X04): packs 2-6 and a non-matching chunk keep the shipped stream', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 3);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const nodes = session.loadConditionChunk(map, bytes, 16);
    assert.deepEqual(nodes.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}`),
      ['c13', 'f25'], `pack ${id} keeps the shipped stream`);
  }

  const edited = Uint8Array.from(bytes);
  edited[2] = 0x1a;
  const session = new GameSession({ mapsJson, spritesJson });
  const nodes = session.loadConditionChunk(map, edited, 16);
  assert.deepEqual(nodes.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}`),
    ['c13', 'f26'], 'a non-matching chunk keeps the shipped stream');

  const editedMaps = JSON.parse(JSON.stringify(mapsJson));
  editedMaps.maps.find((entry) => entry.id === 3).conditions.chunks.find((entry) => entry.id === 16).hex
    = Buffer.from(edited).toString('hex');
  const editedSession = new GameSession({ mapsJson: editedMaps, spritesJson, nativeUseData: [9, 0, 0] });
  const editedMap = editedSession.mapsById.get(3);
  editedSession.mapId = 3;
  editedSession.game.cursorType = 1;
  editedSession.game.triggerType = 1;
  assert.deepEqual(editedSession.evaluateAndQueue(editedMap, editedMap.conditions.chunks.find((entry) => entry.id === 16), 16)
    .map((entry) => entry.id), [26], 'the edited asset keeps the shipped bare stream');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b203-map33-front-door-item-wrongline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b203-map33-front-door-item-wrongline", async () => {
/**
 * Approved ROP1-B203 (S02-X05): Map 33 (1층 현관) event 2 (the closed front
 * door, door 0) has only C11(153) -> F2 (door open / ending) and the
 * unconditional F3 (the 58-line final scene with the last choice). No branch
 * reads the cursor type, so using any held item on the closed door (where the
 * item cursor stays) starts the final scene instead of the wrong-item line F8
 * the neighbouring objects use.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11
 * (0x3911c -> EventMgr_onConditions 0x38cc8 / EventMgr_onCondDefaultSw
 * 0x386d8) and COND 6 (0x38e88 compares the byte read by COND 6 with
 * Cursor_getCursorType 0x300a4); EventMgr_doInterpreteSubEvent 0x391a0 stops
 * at the first branch that queues. Chunk 2 of map 33 (VFS 0x52c32,
 * ff020501f399ffff0203) has no COND 6. The port (pack 1 only) inserts
 * COND 6(1) -> fn 8 before the shipped branches.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

const DOOR_STATE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 21, 22, 23, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 68, 69];

function doorSession({ item = 39, cursorType = 1, switches = DOOR_STATE } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [item, 0, 0] });
  session.game.itemSlots = item === 0 ? [50] : [item, 50];
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(33);
  drain(session);
  session.game.cursorType = cursorType;
  return session;
}

function eventQueue({ item = 0, cursorType = 1, switches = [], gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(33);
  session.mapId = 33;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  return session.evaluateAndQueue(map, chunk, 2).map((entry) => entry.id);
}

test('Approved ROP1-B203 (S02-X05): an item on the closed front door plays the wrong-item line', () => {
  const session = doorSession();
  assert.equal(session.inspect(2), true);
  assert.equal(session.dialogue?.textId, 119, 'fn 8 wrong-item text is playing');
  drain(session);
  assert.equal(session.select, null, 'the final scene and its last choice did not start');

  // Control: the bare hand keeps the shipped final scene F3 (it starts with
  // the camera move, before its first text).
  const bare = doorSession({ item: 0, cursorType: 0 });
  assert.equal(bare.inspect(2), true);
  assert.equal(bare.dialogue, null, 'fn 3 starts with its camera command, not fn 8 text');
  assert.equal(bare.wait, 'camera');
  drain(bare);
});

test('Approved ROP1-B203 (S02-X05): the opened-door ending and foot cursor keep their targets', () => {
  // An open sentinel door selects the foot cursor (Cursor_CheckObject
  // 0x30870 -> Cursor_ChangeFootCursor), so cursorType 2 reaches F2.
  assert.deepEqual(eventQueue({ item: 39, cursorType: 2, switches: [153] }), [2]);
  assert.deepEqual(eventQueue({ item: 39, switches: [153] }), [8]);
  assert.deepEqual(eventQueue({ cursorType: 0, switches: [153] }), [2]);
  assert.deepEqual(eventQueue({ cursorType: 0 }), [3]);
});

test('Approved ROP1-B203 (S02-X05): packs 2-6 and a non-matching chunk keep the shipped branch', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 33);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 2)
      .find((node) => node.kind === 'branch' && node.branches.length === 2);
    assert.equal(table.branches.length, 2, `pack ${id} keeps two shipped branches`);
    assert.equal(table.branches[0].at(-1).id, 2, `pack ${id} keeps the shipped opened-door branch`);
  }

  const edited = Uint8Array.from(bytes);
  edited[edited.length - 1] = 0x04;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 2)
    .find((node) => node.kind === 'branch' && node.branches.length === 2);
  assert.equal(table.branches.length, 2, 'a non-matching chunk is left untouched');

  const editedMaps = JSON.parse(JSON.stringify(mapsJson));
  editedMaps.maps.find((entry) => entry.id === 33).conditions.chunks.find((entry) => entry.id === 2).hex
    = Buffer.from(edited).toString('hex');
  const editedSession = new GameSession({ mapsJson: editedMaps, spritesJson, nativeUseData: [39, 0, 0] });
  const editedMap = editedSession.mapsById.get(33);
  editedSession.mapId = 33;
  editedSession.game.cursorType = 1;
  editedSession.game.triggerType = 1;
  assert.deepEqual(editedSession.evaluateAndQueue(editedMap, editedMap.conditions.chunks.find((entry) => entry.id === 2), 2)
    .map((entry) => entry.id), [4], 'the edited asset keeps the shipped bare branch');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b204-map2-searched-pile-zone.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b204-map2-searched-pile-zone", async () => {
/**
 * Approved ROP1-B204 (S02-X06): Map 2 (5층 복도) event 7 (the pile, sprite 0,
 * os/_SPR_ANI_06) — function 17 (the search, queued by the C11(14) branch)
 * sets bit 15 and puts the sprite into motion 1, whose collision record has no
 * box. checkCollision 0x2ff8c rejects a zero-size target (0x2ffa0..0x2ffa8),
 * so after the search the game can never select the pile again and the
 * C11(15) -> F16 already-searched line (function 16) can never run.
 *
 * Native evidence: Cursor_CheckObject 0x30510 selects sprites only through
 * their collision box; GameData_setNpcObjectIdx 0x3c070 restores the stored
 * motion on every load (SS_LoadSpriteDataColl 0x5d604 gives os/_SPR_ANI_06
 * motion 0 [x -6, y -9, w 13, h 13] and motion 1 no box). Chunk 7 of map 2
 * (VFS 0x27486, ff020505f30fffff10f30effff11) is the only caller of F16.
 *
 * The port (pack 1 only) appends one event zone at the sprite's former box
 * (98,151,13,13), created by the event-4 F13 branch in the visit that reveals
 * the pile and by the entry chunk whenever bit 14 (revealed) or bit 15
 * (searched) is set, so function 16 stays selectable after re-entry and
 * Continue without changing the pre-search sprite selection. The two entry
 * guards are separate branches because a flat condition stream stops at the
 * first false test; the identical second zone is dropped by the ifAbsent
 * guard, so every entry creates exactly one zone.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function pileContact(session) {
  session.game.cursor = { x: 104, y: 157 };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(2), session.nativeCursorSpriteDefs);
}

function bitSet(session, bit) {
  return (session.game.eventBytes[bit >> 3] & (1 << (bit & 7))) !== 0;
}

function freshPileSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(2);
  drain(session);
  return session;
}

function contactAt(session, x, y) {
  session.game.cursor = { x, y };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(session.mapId),
    session.nativeCursorSpriteDefs).hit;
}

function eventSevenZones(session) {
  return session.game.zones.filter((zone) => zone.eventId === 7);
}

function revealPile(session) {
  assert.equal(session.inspect(4), true);
  drain(session);
  assert.equal(bitSet(session, 14), true);
  assert.equal(session.game.spriteMotions['0'], 0);
}

function leaveAndReturn(session) {
  session.loadMap(1);
  drain(session);
  session.loadMap(2);
  drain(session);
}

function continueSession(session) {
  const continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  return continued;
}

test('Approved ROP1-B204 (S02-X06): the searched pile stays selectable and plays function 16', () => {
  const session = freshPileSession();
  assert.equal(session.game.zones.length, 3, 'the shipped entry chunk creates three zones');
  assert.equal(pileContact(session).hit, null, 'before the light/search action the pile has no box and no zone');

  // Event 4 runs the light/search action F13 (bit 14, sprite motion 0).
  assert.equal(session.inspect(4), true);
  drain(session);
  assert.equal(bitSet(session, 14), true);
  assert.equal(session.game.spriteMotions['0'], 0);
  assert.equal(session.game.zones.length, 4, 'the light/search branch creates the event-7 zone');
  assert.deepEqual(pileContact(session).hit, { kind: 'sprite', index: 0, eventId: 7 }, 'the sprite still wins before the search');

  // Event 7 runs F17 (bit 15, motion 1); the appended zone keeps the event.
  assert.equal(session.inspect(7), true);
  drain(session);
  assert.equal(bitSet(session, 15), true);
  assert.equal(session.game.spriteMotions['0'], 1);
  const hit = pileContact(session).hit;
  assert.deepEqual(hit, { kind: 'zone', index: 3, eventId: 7 });
  assert.equal(session.inspect(hit.eventId), true);
  assert.equal(session.dialogue?.textId, 32, 'function 16 (already-searched line) is playing');
  drain(session);
});

test('Approved ROP1-B204 (S02-X06): re-entry and save/restore recreate the zone', () => {
  const session = freshPileSession();
  session.inspect(4); drain(session);
  session.inspect(7); drain(session);
  assert.equal(session.game.zones.length, 4);

  session.loadMap(1);
  drain(session);
  session.loadMap(2);
  drain(session);
  assert.equal(session.game.zones.length, 4, 'the entry chunk recreates the zone when bit 15 is set');
  assert.equal(session.game.spriteMotions['0'], 1, 'the searched motion survives re-entry');
  assert.deepEqual(pileContact(session).hit, { kind: 'zone', index: 3, eventId: 7 });

  const deserialized = GameSession.deserialize(session.serialize(), { mapsJson, spritesJson, imageDimensions });
  assert.equal(deserialized.game.zones.length, 4, 'the saved zone bank keeps the zone');
  assert.deepEqual(pileContact(deserialized).hit, { kind: 'zone', index: 3, eventId: 7 });

  const continued = GameSession.importCheckpoint(session.exportCheckpoint(), { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 4, 'the room checkpoint entry recreates the zone');
  assert.equal(continued.game.spriteMotions['0'], 1);
  assert.deepEqual(pileContact(continued).hit, { kind: 'zone', index: 3, eventId: 7 });
});

test('Approved ROP1-B204 (S02-X06): re-entry and Continue before the search keep F17 selectable afterwards', () => {
  for (const mode of ['re-entry', 'Continue']) {
    let session = freshPileSession();
    revealPile(session);
    assert.equal(eventSevenZones(session).length, 1, 'the reveal visit creates the zone once');

    if (mode === 're-entry') leaveAndReturn(session);
    else session = continueSession(session);

    assert.equal(bitSet(session, 15), false, 'the pile is not searched yet');
    assert.equal(eventSevenZones(session).length, 1,
      `${mode} before the search: the entry recreates exactly one zone from bit 14`);
    assert.deepEqual(pileContact(session).hit, { kind: 'sprite', index: 0, eventId: 7 },
      `${mode} before the search: the sprite still wins`);

    assert.equal(session.inspect(7), true);
    drain(session);
    assert.equal(bitSet(session, 15), true);
    assert.equal(session.game.spriteMotions['0'], 1);
    assert.equal(eventSevenZones(session).length, 1, `${mode}: function 17 does not duplicate the zone`);
    assert.deepEqual(pileContact(session).hit, { kind: 'zone', index: 3, eventId: 7 },
      `${mode}: function 17 leaves the searched pile selectable`);
    assert.equal(session.inspect(7), true);
    assert.equal(session.dialogue?.textId, 32, `${mode}: function 16 plays after the search`);
    drain(session);
  }
});

test('Approved ROP1-B204 (S02-X06): the entry zone is never duplicated and other hotspots keep their contact', () => {
  const session = freshPileSession();
  assert.equal(eventSevenZones(session).length, 0, 'the hidden pile has no zone');
  assert.equal(pileContact(session).hit, null, 'the hidden pile is not selectable');
  assert.deepEqual(contactAt(session, 160, 135), { kind: 'sprite', index: 1, eventId: 4 });
  assert.deepEqual(contactAt(session, 80, 104), { kind: 'zone', index: 1, eventId: 5 });
  assert.deepEqual(contactAt(session, 80, 138), { kind: 'zone', index: 2, eventId: 6 });

  revealPile(session);
  assert.deepEqual(pileContact(session).hit, { kind: 'sprite', index: 0, eventId: 7 },
    'the revealed sprite still wins over the zone created in the reveal visit');
  assert.deepEqual(contactAt(session, 160, 135), { kind: 'zone', index: 0, eventId: 4 });
  assert.deepEqual(contactAt(session, 80, 104), { kind: 'zone', index: 1, eventId: 5 });
  assert.deepEqual(contactAt(session, 80, 138), { kind: 'zone', index: 2, eventId: 6 });
  leaveAndReturn(session);
  assert.equal(eventSevenZones(session).length, 1, 'entry with bit 14 creates exactly one zone');
  assert.deepEqual(session.game.zones.slice(0, 3), [
    { x: 160, y: 126, w: 12, h: 18, eventId: 4, enabled: true },
    { x: 68, y: 100, w: 31, h: 9, eventId: 5, enabled: true },
    { x: 61, y: 132, w: 38, h: 11, eventId: 6, enabled: true },
  ], 'the three shipped zones keep their order and geometry');
  assert.deepEqual(pileContact(session).hit, { kind: 'sprite', index: 0, eventId: 7 },
    'sprites are scanned before zones');
  assert.deepEqual(contactAt(session, 160, 135), { kind: 'zone', index: 0, eventId: 4 });
  assert.deepEqual(contactAt(session, 80, 104), { kind: 'zone', index: 1, eventId: 5 });
  assert.deepEqual(contactAt(session, 80, 138), { kind: 'zone', index: 2, eventId: 6 });

  assert.equal(session.inspect(7), true);
  drain(session);
  assert.equal(eventSevenZones(session).length, 1, 'both bits set still create one zone');
  assert.deepEqual(pileContact(session).hit, { kind: 'zone', index: 3, eventId: 7 });
  assert.deepEqual(contactAt(session, 80, 138), { kind: 'zone', index: 2, eventId: 6 });

  const continued = continueSession(session);
  assert.equal(eventSevenZones(continued).length, 1, 'Continue with both bits set creates one zone');
  assert.deepEqual(pileContact(continued).hit, { kind: 'zone', index: 3, eventId: 7 });

  // Both event banks are global: an unrelated room can clear bit 14 while
  // the searched bit 15 stays set. The entry must still create the zone.
  setSwitchEvent(continued.game, 14, 0);
  leaveAndReturn(continued);
  assert.equal(bitSet(continued, 14), false);
  assert.equal(bitSet(continued, 15), true);
  assert.equal(eventSevenZones(continued).length, 1, 'bit 15 alone creates exactly one zone');
  assert.deepEqual(pileContact(continued).hit, { kind: 'zone', index: 3, eventId: 7 });

  // With bits 13 and 14 also cleared, event 4 runs F13 again; the reveal
  // branch must reuse the entry zone instead of appending a duplicate.
  setSwitchEvent(continued.game, 13, 0);
  assert.equal(continued.inspect(4), true);
  drain(continued);
  assert.equal(bitSet(continued, 14), true);
  assert.equal(continued.game.spriteMotions['0'], 0);
  assert.equal(eventSevenZones(continued).length, 1, 'function 13 does not duplicate the entry zone');
  assert.deepEqual(pileContact(continued).hit, { kind: 'sprite', index: 0, eventId: 7 },
    'motion 0 restores the sprite box, which still wins');
  assert.equal(continued.inspect(7), true);
  assert.equal(continued.dialogue?.textId, 32, 'bit 15 still selects the already-searched line');
  drain(continued);
});

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B204 (S02-X06): packs 2-6 and a non-matching chunk keep the shipped zones', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 2);
  const chunk0 = map.conditions.chunks.find((entry) => entry.id === 0);
  const chunk4 = map.conditions.chunks.find((entry) => entry.id === 4);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    assert.equal(session.loadConditionChunk(map, Uint8Array.from(Buffer.from(chunk0.hex, 'hex')), 0).length, 8,
      `pack ${id} keeps the shipped entry nodes`);
    const table = session.loadConditionChunk(map, Uint8Array.from(Buffer.from(chunk4.hex, 'hex')), 4)[0];
    assert.deepEqual(table.branches.map(signature), [
      'c11[14,255,255] f11', 'c11[13,255,255] f12', 'f13',
    ], `pack ${id} keeps the shipped light/search table`);
  }

  const edited = Uint8Array.from(Buffer.from(chunk4.hex, 'hex'));
  edited[edited.length - 1] = 0x0e;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 4)[0];
  assert.deepEqual(table.branches.map(signature), [
    'c11[14,255,255] f11', 'c11[13,255,255] f12', 'f14',
  ], 'a non-matching light/search chunk is left untouched');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b205-map24-lamp-frame-zone.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b205-map24-lamp-frame-zone", async () => {
/**
 * Approved ROP1-B205 (S02-X07): Map 24 (2층 복도) event 7 (the fluorescent
 * lamp frame, sprite 2, os/_SPR_ANI_64) — function 24 (the chair/lamp-tube
 * scene, queued by event 12 with bit 116 and item 44) sets bit 117 and puts
 * sprite 2 into motion 1, whose collision record has no box. checkCollision
 * 0x2ff8c rejects a zero-size target (0x2ffa0..0x2ffa8), so after the pick-up
 * the C11(117) -> F21 "lamp frame is empty" line (function 21) can never run.
 *
 * Native evidence: Cursor_CheckObject 0x30510 selects sprites only through
 * their collision box; GameData_setNpcObjectIdx 0x3c070 restores the stored
 * motion on every load (SS_LoadSpriteDataColl 0x5d604 gives os/_SPR_ANI_64
 * motion 0 [x -29, y -6, w 58, h 6] and motion 1 no box). Chunk 7 of map 24
 * (VFS 0x4b128, ff03030501f80108f375ffff1516) is the only caller of F21.
 *
 * The port (pack 1 only) appends one event zone at the sprite's former box
 * (85,43,58,6); motion 0 keeps its shipped box, so the sprite wins until F24.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function lampContact(session) {
  session.game.cursor = { x: 114, y: 46 };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(24), session.nativeCursorSpriteDefs);
}

function bitSet(session, bit) {
  return (session.game.eventBytes[bit >> 3] & (1 << (bit & 7))) !== 0;
}

function freshLampSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 116, 1);
  session.loadMap(24);
  drain(session);
  return session;
}

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B205 (S02-X07): the emptied lamp frame stays selectable and plays function 21', () => {
  const session = freshLampSession();
  assert.equal(session.game.zones.length, 3, 'the shipped entry chunk creates two zones plus the appended one');
  assert.deepEqual(session.game.zones[0], { x: 73, y: 95, w: 11, h: 12, eventId: 8, enabled: true });
  assert.deepEqual(session.game.zones[1], { x: 106, y: 125, w: 24, h: 15, eventId: 9, enabled: true });
  assert.deepEqual(lampContact(session).hit, { kind: 'sprite', index: 2, eventId: 7 }, 'the sprite box wins before the pick-up');

  // Event 9 (the chair/lamp-tube zone) with item 44 runs F24 through the
  // shipped table; move the cursor onto the zone first so the native contact
  // mode is the item cursor rather than the foot cursor of an open door.
  session.game.cursorType = 1;
  session.game.useData = [44, 0, 0];
  session.game.itemSlots = [44];
  const chair = session.refreshNativeCursorContact({ x: 116, y: 132 });
  assert.equal(chair.hit.eventId, 9);
  assert.equal(session.inspect(chair.hit.eventId), true);
  drain(session);
  assert.equal(bitSet(session, 117), true);
  assert.equal(session.game.spriteMotions['2'], 1, 'sprite 2 is in its empty motion');
  const hit = lampContact(session).hit;
  assert.deepEqual(hit, { kind: 'zone', index: 2, eventId: 7 });
  assert.equal(session.inspect(hit.eventId), true);
  drain(session);
  assert.ok(session.effects.some((effect) => effect.type === 'textbox' && effect.textId === 56),
    'function 21 (lamp frame is empty) played its line');
  assert.equal(session.select, null, 'no choice was opened');
});

test('Approved ROP1-B205 (S02-X07): re-entry and save/restore recreate the zone', () => {
  const session = freshLampSession();
  session.game.cursorType = 1;
  session.game.useData = [44, 0, 0];
  session.refreshNativeCursorContact({ x: 116, y: 132 });
  session.inspect(9); drain(session);
  assert.equal(session.game.zones.length, 3);

  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.equal(session.game.zones.length, 4, 'the entry chunk recreates the lamp zone on every load (plus the Approved ROP1-B248 chair zone: bit 117 is set)');
  assert.deepEqual(session.game.zones[3], { x: 113, y: 158, w: 56, h: 31, eventId: 5, enabled: true });
  assert.equal(session.game.spriteMotions['2'], 1, 'the empty motion survives re-entry');
  assert.deepEqual(lampContact(session).hit, { kind: 'zone', index: 2, eventId: 7 });

  const deserialized = GameSession.deserialize(session.serialize(), { mapsJson, spritesJson, imageDimensions });
  assert.deepEqual(lampContact(deserialized).hit, { kind: 'zone', index: 2, eventId: 7 });

  const continued = GameSession.importCheckpoint(session.exportCheckpoint(), { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.deepEqual(lampContact(continued).hit, { kind: 'zone', index: 2, eventId: 7 });
});

test('Approved ROP1-B205 (S02-X07): re-entry and Continue before and after the pick-up keep one zone', () => {
  let session = freshLampSession();
  assert.deepEqual(lampContact(session).hit, { kind: 'sprite', index: 2, eventId: 7 });

  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.equal(session.game.zones.length, 3, 're-entry before the pick-up keeps the appended zone once');
  assert.deepEqual(lampContact(session).hit, { kind: 'sprite', index: 2, eventId: 7 });

  let continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 3, 'Continue before the pick-up keeps the appended zone once');
  assert.deepEqual(lampContact(continued).hit, { kind: 'sprite', index: 2, eventId: 7 });

  session = continued;
  session.game.cursorType = 1;
  session.game.useData = [44, 0, 0];
  session.game.itemSlots = [44];
  session.refreshNativeCursorContact({ x: 116, y: 132 });
  assert.equal(session.inspect(9), true);
  drain(session);
  assert.equal(bitSet(session, 117), true);
  assert.deepEqual(lampContact(session).hit, { kind: 'zone', index: 2, eventId: 7 });

  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.equal(session.game.zones.length, 4, 're-entry after the pick-up keeps the lamp zone once (plus the Approved ROP1-B248 chair zone: bit 117 is set)');
  assert.deepEqual(session.game.zones[3], { x: 113, y: 158, w: 56, h: 31, eventId: 5, enabled: true });
  assert.deepEqual(lampContact(session).hit, { kind: 'zone', index: 2, eventId: 7 });

  continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 4, 'Continue after the pick-up keeps the lamp zone once (plus the Approved ROP1-B248 chair zone: bit 117 is set)');
  assert.deepEqual(continued.game.zones[3], { x: 113, y: 158, w: 56, h: 31, eventId: 5, enabled: true });
  assert.deepEqual(lampContact(continued).hit, { kind: 'zone', index: 2, eventId: 7 });
});

test('Approved ROP1-B205 (S02-X07): packs 2-6 and a non-matching chunk keep the shipped zones', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 24);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    assert.equal(session.loadConditionChunk(map, bytes, 0).length, 6, `pack ${id} keeps the shipped entry nodes`);
  }
  const edited = Uint8Array.from(bytes);
  assert.equal(edited[11], 0x71, 'shipped first branch switch 113');
  edited[11] = 0x70;
  const session = new GameSession({ mapsJson, spritesJson });
  const nodes = session.loadConditionChunk(map, edited, 0);
  assert.equal(nodes.length, 6, 'a non-matching entry chunk is left untouched');
  assert.equal(nodes.at(-1).kind, 'cond');
  assert.equal(nodes.at(-1).code, 3);
  assert.equal(nodes.at(-1).operands[6], 9, 'the shipped last zone is intact');
  assert.deepEqual(nodes[0].branches.map(signature)[0], 'c11[112,119,114] c7[1] f0',
    'the edited branch is left as parsed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b206-map28-drawer-empty-zone.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b206-map28-drawer-empty-zone", async () => {
/**
 * Approved ROP1-B206 (S02-X08): Map 28 (2층 좁은방) event 9 (the drawer,
 * sprite 0, os/_SPR_ANI_80) — function 11 (the small-key pick-up, queued by
 * event 9 with bit 198 and item 70) sets bit 199 and puts sprite 0 into motion
 * 2, whose collision record has no box. checkCollision 0x2ff8c rejects a
 * zero-size target (0x2ffa0..0x2ffa8), so after the pick-up the C11(199) -> F12
 * "drawer is empty" line (function 12) can never run.
 *
 * Native evidence: Cursor_CheckObject 0x30510 selects sprites only through
 * their collision box; GameData_setNpcObjectIdx 0x3c070 restores the stored
 * motion on every load (SS_LoadSpriteDataColl 0x5d604 gives os/_SPR_ANI_80
 * motion 0 [x -25, y -18, w 51, h 14] and motion 2 no box). Chunk 9 of map 28
 * (VFS 0x4eab9, ff050903050501f801f3c6fffff0460bf80102f3c7ffff0cf3c6ffff0d0e)
 * is the only caller of F12.
 *
 * The port (pack 1 only) appends one event zone at the sprite's former box
 * (153,113,51,14); motion 0 keeps its shipped box, so the sprite wins until
 * the pick-up.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function drawerContact(session) {
  session.game.cursor = { x: 178, y: 125 };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(28), session.nativeCursorSpriteDefs);
}

function bitSet(session, bit) {
  return (session.game.eventBytes[bit >> 3] & (1 << (bit & 7))) !== 0;
}

function freshDrawerSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 198, 1);
  session.loadMap(28);
  drain(session);
  session.game.cursorType = 1;
  session.game.useData = [70, 0, 0];
  session.game.itemSlots = [70];
  return session;
}

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B206 (S02-X08): the opened drawer stays selectable and plays function 12', () => {
  const session = freshDrawerSession();
  assert.equal(session.game.zones.length, 10, 'the shipped entry chunk creates nine zones plus the appended one');
  assert.deepEqual(session.game.zones[9], { x: 153, y: 113, w: 51, h: 14, eventId: 9, enabled: true });
  assert.deepEqual(drawerContact(session).hit, { kind: 'sprite', index: 0, eventId: 9 }, 'the sprite box wins before the pick-up');

  // Event 9 with the small key runs F11 through the shipped table.
  assert.equal(session.inspect(9), true);
  drain(session);
  assert.equal(bitSet(session, 199), true);
  assert.equal(session.game.spriteMotions['0'], 2, 'the drawer is in its empty motion');
  const hit = drawerContact(session).hit;
  assert.deepEqual(hit, { kind: 'zone', index: 9, eventId: 9 });
  assert.equal(session.inspect(hit.eventId), true);
  drain(session);
  assert.ok(session.effects.some((effect) => effect.type === 'textbox' && effect.textId === 10),
    'function 12 (drawer is empty) played its line');
  assert.equal(session.select, null, 'no choice was opened');
});

test('Approved ROP1-B206 (S02-X08): re-entry and save/restore recreate the zone', () => {
  const session = freshDrawerSession();
  session.inspect(9); drain(session);
  assert.equal(session.game.zones.length, 10);

  session.loadMap(3);
  drain(session);
  session.loadMap(28);
  drain(session);
  assert.equal(session.game.zones.length, 10, 'the entry chunk recreates the zone on every load');
  assert.equal(session.game.spriteMotions['0'], 2, 'the empty motion survives re-entry');
  assert.deepEqual(drawerContact(session).hit, { kind: 'zone', index: 9, eventId: 9 });

  const deserialized = GameSession.deserialize(session.serialize(), { mapsJson, spritesJson, imageDimensions });
  assert.deepEqual(drawerContact(deserialized).hit, { kind: 'zone', index: 9, eventId: 9 });

  const continued = GameSession.importCheckpoint(session.exportCheckpoint(), { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.deepEqual(drawerContact(continued).hit, { kind: 'zone', index: 9, eventId: 9 });
});

test('Approved ROP1-B206 (S02-X08): re-entry and Continue before and after the pick-up keep one zone', () => {
  let session = freshDrawerSession();
  assert.deepEqual(drawerContact(session).hit, { kind: 'sprite', index: 0, eventId: 9 });

  session.loadMap(3);
  drain(session);
  session.loadMap(28);
  drain(session);
  assert.equal(session.game.zones.length, 10, 're-entry before the pick-up keeps the appended zone once');
  assert.deepEqual(drawerContact(session).hit, { kind: 'sprite', index: 0, eventId: 9 });

  let continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 10, 'Continue before the pick-up keeps the appended zone once');
  assert.deepEqual(drawerContact(continued).hit, { kind: 'sprite', index: 0, eventId: 9 });

  session = continued;
  session.game.cursorType = 1;
  session.game.useData = [70, 0, 0];
  session.game.itemSlots = [70];
  assert.equal(session.inspect(9), true);
  drain(session);
  assert.equal(bitSet(session, 199), true);
  assert.deepEqual(drawerContact(session).hit, { kind: 'zone', index: 9, eventId: 9 });

  session.loadMap(3);
  drain(session);
  session.loadMap(28);
  drain(session);
  assert.equal(session.game.zones.length, 10, 're-entry after the pick-up keeps the appended zone once');
  assert.deepEqual(drawerContact(session).hit, { kind: 'zone', index: 9, eventId: 9 });

  continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 10, 'Continue after the pick-up keeps the appended zone once');
  assert.deepEqual(drawerContact(continued).hit, { kind: 'zone', index: 9, eventId: 9 });
});

test('Approved ROP1-B206 (S02-X08): packs 2-6 and a non-matching chunk keep the shipped zones', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 28);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    assert.equal(session.loadConditionChunk(map, bytes, 0).length, 12, `pack ${id} keeps the shipped entry nodes`);
  }
  const edited = Uint8Array.from(bytes);
  assert.equal(edited[5], 0xa4, 'shipped first branch switch 164');
  edited[5] = 0xa3;
  const session = new GameSession({ mapsJson, spritesJson });
  const nodes = session.loadConditionChunk(map, edited, 0);
  assert.equal(nodes.length, 12, 'a non-matching entry chunk is left untouched');
  assert.equal(nodes.at(-1).kind, 'cond');
  assert.equal(nodes.at(-1).code, 3);
  assert.equal(nodes.at(-1).operands[6], 13, 'the shipped last zone is intact');
  assert.deepEqual(nodes[0].branches.map(signature), ['c11[163,255,255] f0', 'f1']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b207-map24-first-cycle-number-zone.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b207-map24-first-cycle-number-zone", async () => {
/**
 * Approved ROP1-B207 (S02-X09): Map 24 (2층 복도) event 10 (the number painted
 * on the corridor wall, sprite 7, os/_SPR_ANI_70) — the first-cycle entry
 * functions 1 and 3 set motion 1, whose collision record is a mirrored frame
 * (SS_LoadSpriteDataColl 0x5d604: x 10, y 0, w -20, h -13); checkCollision
 * 0x2ff8c compares signed extents and can never hit it, so the first-cycle
 * arm F28 ("486") can never be selected. From the second cycle the entry sets
 * motion 2 (x -9, y -11, w 19, h 12) and F27 ("415") is selectable.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 / doInterpreteSubEvent
 * 0x391a0 pick chunk 10 (VFS 0x4b162, ff03030301f80108f7011b1c): branch 2
 * (no COND 7) -> F28; the entry chunk 0 (VFS 0x4b089) branches 1 and 3 queue
 * F1/F3 (motion 1) only in the first cycle. The port (pack 1 only) creates a
 * script-side event zone at the motion-2 box inside those two branches, so
 * later cycles keep the shipped sprite box and function 27.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function numberContact(session) {
  session.game.cursor = { x: 104, y: 91 };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(24), session.nativeCursorSpriteDefs);
}

function numberSession({ clearCount = 0, switches = [113, 114] } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(24);
  drain(session);
  return session;
}

function eventQueue(chunkId, { cursorType = 0, clearCount = 0, switches = [], gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount });
  const map = session.mapsById.get(24);
  session.mapId = 24;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B207 (S02-X09): the first-cycle number stays selectable and plays function 28', () => {
  const session = numberSession();
  assert.equal(session.game.spriteMotions['7'], 1, 'first cycle sets the mirrored motion 1');
  assert.deepEqual(session.game.zones[0], { x: 100, y: 85, w: 19, h: 12, eventId: 10, enabled: true });
  const hit = numberContact(session).hit;
  assert.deepEqual(hit, { kind: 'zone', index: 0, eventId: 10 });
  assert.equal(session.inspect(hit.eventId), true);
  drain(session);
  assert.ok(session.effects.some((effect) => effect.type === 'textbox' && effect.textId === 70),
    'function 28 ("486") played its line');
  assert.equal(session.select, null, 'no choice was opened');

  // Continue restores the first-cycle banks and re-runs the entry branch.
  const continued = GameSession.importCheckpoint(session.exportCheckpoint(), { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.spriteMotions['7'], 1);
  assert.deepEqual(numberContact(continued).hit, { kind: 'zone', index: 0, eventId: 10 });
});

test('Approved ROP1-B207 (S02-X09): the second cycle keeps the shipped sprite box and function 27', () => {
  const session = numberSession({ clearCount: 1 });
  assert.equal(session.game.spriteMotions['7'], 2, 'later cycles set motion 2');
  assert.equal(session.game.zones.some((zone) => zone.eventId === 10), false,
    'no first-cycle number zone is created');
  const hit = numberContact(session).hit;
  assert.deepEqual(hit, { kind: 'sprite', index: 7, eventId: 10 });
  assert.equal(session.inspect(hit.eventId), true);
  drain(session);
  assert.ok(session.effects.some((effect) => effect.type === 'textbox' && effect.textId === 69),
    'function 27 ("415") played its line');
  assert.deepEqual(eventQueue(10, { clearCount: 1, switches: [113, 114] }), [27]);
  assert.deepEqual(eventQueue(10, { clearCount: 0, switches: [113, 114] }), [28]);
});

test('Approved ROP1-B207 (S02-X09): branches 1 and 3 create the zone, other states do not', () => {
  // Branch 1 (bits 113, 119, 114 in the first cycle) also sets motion 1.
  const via119 = numberSession({ switches: [113, 114, 119] });
  assert.equal(via119.game.spriteMotions['7'], 1);
  assert.deepEqual(numberContact(via119).hit, { kind: 'zone', index: 0, eventId: 10 });
  // Before the number is shown (bits 113/114 clear) no zone is created.
  const early = numberSession({ switches: [] });
  assert.equal(early.game.zones.some((zone) => zone.eventId === 10), false,
    'no number zone exists before the number is shown');
  assert.equal(numberContact(early).hit, null);
});

test('Approved ROP1-B207 (S02-X09): re-entry and Continue keep the number zone before and after it is shown', () => {
  // Before the number is shown (bits 113/114 clear) the entry creates no zone.
  let early = numberSession({ switches: [] });
  const earlyState = () => {
    assert.equal(early.game.zones.some((zone) => zone.eventId === 10), false,
      'no number zone before the number is shown');
    assert.equal(numberContact(early).hit, null);
  };
  earlyState();
  early.loadMap(3);
  drain(early);
  early.loadMap(24);
  drain(early);
  earlyState();
  early = GameSession.importCheckpoint(early.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(early);
  earlyState();

  // After the number is shown, both first-cycle entry branches recreate it.
  let session = numberSession();
  const shownState = (target) => {
    assert.equal(target.game.spriteMotions['7'], 1);
    assert.deepEqual(numberContact(target).hit, { kind: 'zone', index: 0, eventId: 10 });
  };
  shownState(session);
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  shownState(session);
  session = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(session);
  shownState(session);

  // The same lifecycle holds after function 28 (the "486" line).
  assert.equal(session.inspect(10), true);
  drain(session);
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  shownState(session);
  const continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  shownState(continued);
});

test('Approved ROP1-B207 (S02-X09): packs 2-6 and a non-matching chunk keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 24);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 0)[0];
    assert.deepEqual(table.branches.map(signature), [
      'c11[113,119,114] c7[1] f0',
      'c11[113,119,114] f1',
      'c11[113,114,255] c7[1] f2',
      'c11[113,114,255] f3',
      'c11[118,255,255] f4',
      'c11[111,255,255] f5',
      'c7[1] f6',
      'f7',
    ], `pack ${id} keeps the shipped entry table`);
  }

  const edited = Uint8Array.from(bytes);
  assert.equal(edited[11], 0x71, 'shipped first branch switch 113');
  edited[11] = 0x70;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 0)[0];
  assert.deepEqual(table.branches.map(signature)[0], 'c11[112,119,114] c7[1] f0', 'the edited branch is left as parsed');
  assert.deepEqual(table.branches.map(signature)[1], 'c11[113,119,114] f1', 'no zone is inserted into branch 1');
  assert.deepEqual(table.branches.map(signature)[3], 'c11[113,114,255] f3', 'no zone is inserted into branch 3');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b208-map4-wall-opened-door-close.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b208-map4-wall-opened-door-close", async () => {
/**
 * Approved ROP1-B208 (S02-X11): Map 4 (5층 / 창고) entry chunk 0 sets door 0
 * to the open state with COND 2 (EvtObject_SetDoorWH 0x39a20, operand <= 99),
 * and branches 2, 3 and 5 queue functions 2, 3 and 5, which all write the door
 * state with op 32 (EvtObject_SetDoorState 0x3a1f4): F2 -> 32(0) open, F3/F5
 * -> 32(100) closed. The wall-opened branch C11(28) -> F4 has no op 32 at all,
 * so re-entering or loading the room after the wall was cut open (bit 28) and
 * before the rod is fitted (bit 25) leaves the closed shutter rendered open
 * while event 3 still answers that it is firmly closed.
 *
 * Native evidence: VFS map 4 function 4 (0x29984, 21040400210401002f00051c)
 * has no opcode 32; functions 3 (0x29976, 210404002104010020642f00051c) and
 * 5 (0x29990, 2f000520641c) contain 20 64. The port (pack 1 only) inserts
 * 20 64 before the shipped fade 2f 00 at byte offset 8 and declares it in
 * APPROVED_CORRECTED_INSTRUCTION_SITES.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function openWallSession({ switches = [22, 24, 27, 28] } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(4);
  drain(session);
  return session;
}

function mapsWithFunctionChunk(funcId, mutate) {
  const maps = JSON.parse(JSON.stringify(mapsJson));
  const map = maps.maps.find((entry) => entry.id === 4);
  const chunk = map.functions.chunks.find((entry) => entry.id === funcId);
  chunk.hex = mutate(Buffer.from(chunk.hex, 'hex')).toString('hex');
  return maps;
}

test('Approved ROP1-B208 (S02-X11): the wall-opened branch closes door 0 like its siblings', () => {
  const session = openWallSession();
  assert.equal(session.game.doors[0].state, 0, 'the closed shutter is in the closed state');

  // Sibling branches keep their shipped door commands.
  assert.equal(openWallSession({ switches: [22, 24, 27, 28, 25] }).game.doors[0].state, 0, 'rod branch F3 closes');
  assert.equal(openWallSession({ switches: [22] }).game.doors[0].state, 0, 'first-entry branch F5 closes');
  assert.equal(openWallSession({ switches: [26] }).game.doors[0].state, 1, 'opened-door branch F2 opens');

  // Leaving and returning (or loading in the room) recreates the state.
  session.loadMap(3);
  drain(session);
  session.loadMap(4);
  drain(session);
  assert.equal(session.game.doors[0].state, 0, 're-entry closes the shutter again');
});

test('Approved ROP1-B208 (S02-X11): the inserted op 32(100) sits before the shipped fade', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  const map = session.mapsById.get(4);
  const fn = session.decodeFunction(map, 4);
  assert.deepEqual(fn.map((ins) => [ins.offset, ins.opcode, Array.from(ins.operands)]), [
    [0, 33, [4, 4, 0]],
    [4, 33, [4, 1, 0]],
    [8, 32, [100]],
    [8, 47, [0, 5]],
    [11, 28, []],
  ]);
});

test('Approved ROP1-B208 (S02-X11): packs 2-6 and a non-matching function keep the shipped stream', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 4);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const fn = session.decodeFunction(map, 4);
    assert.equal(fn.length, 4, `pack ${id} keeps four shipped instructions`);
    assert.equal(fn.some((ins) => ins.opcode === 32), false, `pack ${id} inserts nothing`);
  }

  const mutations = [
    ['prepended opcode 0x1d', (bytes) => Buffer.concat([Buffer.from([0x1d]), bytes])],
    ['fade width operand', (bytes) => {
      const edited = Buffer.from(bytes);
      assert.equal(edited[9], 0x00, 'shipped fade width operand');
      edited[9] = 0x01;
      return edited;
    }],
  ];
  for (const [label, mutate] of mutations) {
    const session = new GameSession({ mapsJson: mapsWithFunctionChunk(4, mutate), spritesJson });
    const fn = session.decodeFunction(session.mapsById.get(4), 4);
    assert.equal(fn.some((ins) => ins.opcode === 32), false, `fn 4 ${label}: no inserted door close`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b222-map0124-scenery-item-wrongline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b222-map0124-scenery-item-wrongline", async () => {
/**
 * Approved ROP1-B222 (S02-V01): twelve scenery zones of maps 0, 1, 2 and 4
 * have no item-cursor branch. With an item armed (cursor type 1) the APK's
 * condition table takes the bare-hand arm, so the room's wrong-item line is
 * never played on: map 0 event 8 (wall speaker), map 1 events 10 (broken
 * wall) and 16 (half-open drawer), map 2 events 4 (light switch), 5 (barred
 * gap), 6 (boxes and cans) and 7 (searched pile), map 4 events 11..15
 * (drawer, planks, fallen lamp, device above the door, paint can).
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 reads one chunk byte
 * (0x390e4) and queues it at once when it is <= the function count
 * (0x39108 cmp sl,[_script+8] / 0x39110 ble 0x39130), with no cursor test.
 * The only cursor reader is COND 6: EventMgr_onConditions 0x38cc8 entry
 * 0x38e88 Token_getByte then cmp with Cursor_getCursorType 0x300a4. The
 * shipped chunks above carry no 0xf8 (COND 6) byte; every sibling object of
 * these rooms starts with COND 6(1) -> the room's wrong-item function
 * (map 0 fn 11, map 1 fn 10, map 2 fn 20, map 4 fn 10). The port (pack 1
 * only, keyed by the exact shipped chunk bytes) inserts COND 6(1) -> that
 * function ahead of the shipped arms; bare-hand, foot-cursor, switch and
 * named-item answers stay exactly as shipped. Map 2 event 4 already carries
 * Approved ROP1-B204's entry zone; map 2 event 7 (the searched pile) is
 * selectable only through that approved zone.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

const SHIPPED_PACK = { id: 2, opcodes: ROP1_PACK.opcodes };

// switches: the switch operands the chunk reads (COND 11); bare: the shipped
// answer for a switch subset (set of ids); wrong: the room's wrong-item fn.
const SITES = [
  { mapId: 0, eventId: 8, wrong: 11, switches: [], bare: () => [16] },
  { mapId: 1, eventId: 10, wrong: 10, switches: [], bare: () => [24] },
  { mapId: 1, eventId: 16, wrong: 10, switches: [], bare: () => [30] },
  {
    mapId: 2,
    eventId: 4,
    wrong: 20,
    switches: [14, 13],
    bare: (sw) => (sw.has(14) ? [11] : sw.has(13) ? [12] : [13]),
  },
  { mapId: 2, eventId: 5, wrong: 20, switches: [], bare: () => [14] },
  { mapId: 2, eventId: 6, wrong: 20, switches: [], bare: () => [15] },
  {
    mapId: 2,
    eventId: 7,
    wrong: 20,
    switches: [15, 14],
    bare: (sw) => (sw.has(15) ? [16] : sw.has(14) ? [17] : []),
  },
  { mapId: 4, eventId: 11, wrong: 10, switches: [], bare: () => [26] },
  { mapId: 4, eventId: 12, wrong: 10, switches: [], bare: () => [27] },
  { mapId: 4, eventId: 13, wrong: 10, switches: [], bare: () => [28] },
  { mapId: 4, eventId: 14, wrong: 10, switches: [], bare: () => [29] },
  { mapId: 4, eventId: 15, wrong: 10, switches: [], bare: () => [30] },
];

function subsets(ids) {
  const out = [];
  for (let mask = 0; mask < (1 << ids.length); mask++) out.push(ids.filter((_, index) => mask & (1 << index)));
  return out;
}

function queueFor({ mapId, eventId }, { cursorType, switches = [], gamePack, item = 1 } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === eventId);
  return session.evaluateAndQueue(map, chunk, eventId).map((entry) => entry.id);
}

function signature(nodes) {
  return JSON.stringify(nodes, (key, value) => (key === 'offset' || key === 'byteOffset' ? undefined : value));
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

test('Approved ROP1-B222 (S02-V01): a held item gets the wrong-item line on every corrected scenery zone', () => {
  for (const site of SITES) {
    for (const switches of subsets(site.switches)) {
      const label = `map ${site.mapId} event ${site.eventId} switches [${switches}]`;
      assert.deepEqual(queueFor(site, { cursorType: 0, switches }), site.bare(new Set(switches)),
        `${label}: the bare hand keeps the shipped arm`);
      assert.deepEqual(queueFor(site, { cursorType: 2, switches }), site.bare(new Set(switches)),
        `${label}: the foot cursor keeps the shipped arm`);
      assert.deepEqual(queueFor(site, { cursorType: 1, switches }), [site.wrong],
        `${label}: a held item gets the room's wrong-item function`);
    }
  }
});

test('Approved ROP1-B222 (S02-V01): every non-item state of the corrected chunks is unchanged', () => {
  for (const site of SITES) {
    for (const switches of subsets(site.switches)) {
      for (const cursorType of [0, 1, 2]) {
        const state = { cursorType, switches };
        const corrected = queueFor(site, state);
        const shipped = queueFor(site, { ...state, gamePack: SHIPPED_PACK });
        const label = `map ${site.mapId} event ${site.eventId} cursor ${cursorType} switches [${switches}]`;
        if (cursorType === 1) {
          assert.deepEqual(corrected, [site.wrong], `${label}: only the item arm was inserted`);
        } else {
          assert.deepEqual(corrected, shipped, `${label}: the shipped table answers exactly as before`);
        }
      }
    }
  }
});

test('Approved ROP1-B222 (S02-V01): packs 2-6 and non-matching chunks keep the shipped tables', () => {
  for (const site of SITES) {
    const map = mapsJson.maps.find((entry) => entry.id === site.mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === site.eventId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    const shipped = signature(parseConditionChunk(bytes, map.functions.count));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      assert.equal(signature(session.loadConditionChunk(map, bytes, site.eventId)), shipped,
        `pack ${id} keeps the shipped map ${site.mapId} event ${site.eventId} table`);
    }

    const edited = Uint8Array.from(bytes);
    assert.ok(edited[edited.length - 1] > 0, `map ${site.mapId} event ${site.eventId} ends on a function byte`);
    edited[edited.length - 1] -= 1;
    const session = new GameSession({ mapsJson, spritesJson });
    assert.equal(signature(session.loadConditionChunk(map, edited, site.eventId)),
      signature(parseConditionChunk(edited, map.functions.count)),
      `map ${site.mapId} event ${site.eventId}: a non-matching chunk is left untouched`);
  }

  const vmSrc = readFileSync(new URL('../src/packs/rop1/core/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B222 \(S02-V01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V01/);
});

test('Approved ROP1-B222 (S02-V01): the real inspect path plays the wrong-item text', () => {
  const cases = [
    { mapId: 0, eventId: 8, textId: 37 },
    { mapId: 2, eventId: 5, textId: 50 },
    { mapId: 4, eventId: 11, textId: 4 },
  ];
  for (const { mapId, eventId, textId } of cases) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [13, 0, 0] });
    session.game.itemSlots = [13];
    session.loadMap(mapId);
    drain(session);
    session.game.cursorType = 1;
    assert.equal(session.inspect(eventId), true, `map ${mapId} event ${eventId} queues an event`);
    assert.equal(session.dialogue?.textId, textId, `map ${mapId} event ${eventId}: the wrong-item line is playing`);
    assert.deepEqual(session.funcQueue.map((entry) => entry.id), [SITES.find((site) => site.mapId === mapId
      && site.eventId === eventId).wrong]);
    drain(session);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b223-doors-item-wrongline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b223-doors-item-wrongline", async () => {
/**
 * Approved ROP1-B223 (S02-V02): nine door events of maps 3, 4, 5, 7, 20, 21
 * and 29 have no item-cursor branch. On a closed door (state 0) the item
 * cursor stays (Cursor_CheckObject 0x30510 door loop 0x305c4..0x305e0 tests a
 * sentinel-image door in any state and calls Cursor_ChangeFootCursor 0x2fd04
 * only when door[+0x10] != 0 at 0x30870..0x3087c), so a held item plays the
 * bare-hand line. On the open door of index 0 the cursor rests on the door as
 * the foot cursor and arming an item from the menu sets cursor type 1
 * (setUseCursorIdx 0x2fecc), so OK walks through instead of playing the
 * room's wrong-item line.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 queues a byte <= the
 * function count at once (0x39108..0x39130) without a cursor test; COND 6 at
 * EventMgr_onConditions 0x38cc8 (0x38e88) is the only cursor reader. The
 * shipped chunks carry no 0xf8 byte. The port (pack 1 only, keyed by the
 * exact shipped chunk bytes) inserts COND 6(1) -> the room's wrong-item
 * function ahead of the shipped arms: map 3 fn 7, map 4 fn 10, map 5 fn 7
 * (behind its COND 13(1)), map 7 fn 18, map 20 fn 11, map 21 fn 8, map 29
 * fn 7. The foot cursor and the bare hand keep the shipped walk-through.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

const SHIPPED_PACK = { id: 2, opcodes: ROP1_PACK.opcodes };

// switches: the switch operands the chunk reads (COND 11); bare: the shipped
// answer for a switch subset; wrong: the room's wrong-item fn; open: the
// shipped walk-through arm (switch state, target map); extras: the COND 7/13
// state the chunk reads; textId: the wrong-item textbox.
const SITES = [
  {
    mapId: 3,
    eventId: 3,
    wrong: 7,
    switches: [22, 18, 19, 20],
    bare: (sw) => (sw.has(22) ? [4] : (sw.has(18) && sw.has(19) && sw.has(20) ? [5] : [6])),
    open: { switches: [22], targetMap: 4 },
    textId: 2,
  },
  {
    mapId: 4,
    eventId: 3,
    wrong: 10,
    switches: [29, 26],
    bare: (sw) => (sw.has(29) ? [7] : (sw.has(26) ? [8] : [9])),
    open: { switches: [29], targetMap: 5 },
    textId: 4,
  },
  {
    mapId: 5,
    eventId: 2,
    wrong: 7,
    switches: [],
    gated: true,
    bare: (sw, { trigger }) => (trigger === 1 ? [6] : []),
    extras: [{ trigger: 1 }, { trigger: 2 }],
    open: { switches: [37], targetMap: 4 },
    textId: 7,
  },
  {
    mapId: 7,
    eventId: 3,
    wrong: 18,
    switches: [],
    bare: () => [10],
    open: { switches: [], targetMap: 8 },
    textId: 37,
  },
  {
    mapId: 20,
    eventId: 2,
    wrong: 11,
    switches: [91, 90],
    bare: (sw, { clearCount }) => (sw.has(91) ? [5] : (sw.has(90) ? (clearCount >= 1 ? [6] : [7]) : [8])),
    extras: [{ clearCount: 0 }, { clearCount: 1 }],
    open: { switches: [91], targetMap: 21 },
    textId: 9,
  },
  { mapId: 20, eventId: 3, wrong: 11, switches: [], bare: () => [9], textId: 9 },
  { mapId: 20, eventId: 4, wrong: 11, switches: [], bare: () => [10], textId: 9 },
  {
    mapId: 21,
    eventId: 2,
    wrong: 8,
    switches: [],
    bare: () => [5],
    open: { switches: [], targetMap: 20 },
    textId: 23,
  },
  {
    mapId: 29,
    eventId: 2,
    wrong: 7,
    switches: [145],
    bare: (sw) => (sw.has(145) ? [3] : [4]),
    open: { switches: [145], targetMap: 30 },
    textId: 10,
  },
];

function subsets(ids) {
  const out = [];
  for (let mask = 0; mask < (1 << ids.length); mask++) out.push(ids.filter((_, index) => mask & (1 << index)));
  return out;
}

function queueFor({ mapId, eventId }, {
  cursorType, switches = [], trigger = 1, clearCount = 0, gamePack, item = 1,
} = {}) {
  const session = new GameSession({
    mapsJson, spritesJson, gamePack, clearCount, nativeUseData: [item, 0, 0],
  });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = trigger;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === eventId);
  return session.evaluateAndQueue(map, chunk, eventId).map((entry) => entry.id);
}

function signature(nodes) {
  return JSON.stringify(nodes, (key, value) => (key === 'offset' || key === 'byteOffset' ? undefined : value));
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

test('Approved ROP1-B223 (S02-V02): a held item gets the wrong-item line on every corrected door event', () => {
  for (const site of SITES) {
    for (const switches of subsets(site.switches)) {
      for (const extra of site.extras ?? [{}]) {
        const state = { switches, ...extra };
        const label = `map ${site.mapId} event ${site.eventId} switches [${switches}] ` +
          `trigger ${state.trigger ?? 1} clear ${state.clearCount ?? 0}`;
        assert.deepEqual(queueFor(site, { ...state, cursorType: 0 }), site.bare(new Set(switches), state),
          `${label}: the bare hand keeps the shipped arm`);
        assert.deepEqual(queueFor(site, { ...state, cursorType: 2 }), site.bare(new Set(switches), state),
          `${label}: the foot cursor keeps the shipped walk-through`);
        const itemArm = site.gated === true && (state.trigger ?? 1) !== 1 ? site.bare(new Set(switches), state) : [site.wrong];
        assert.deepEqual(queueFor(site, { ...state, cursorType: 1 }), itemArm,
          `${label}: a held item gets the room's wrong-item function`);
      }
    }
  }
});

test('Approved ROP1-B223 (S02-V02): every non-item state of the corrected chunks is unchanged', () => {
  for (const site of SITES) {
    for (const switches of subsets(site.switches)) {
      for (const extra of site.extras ?? [{}]) {
        for (const cursorType of [0, 1, 2]) {
          const state = { cursorType, switches, ...extra };
          const corrected = queueFor(site, state);
          const shipped = queueFor(site, { ...state, gamePack: SHIPPED_PACK });
          const label = `map ${site.mapId} event ${site.eventId} cursor ${cursorType} switches [${switches}]`;
          if (cursorType === 1 && (site.gated !== true || (state.trigger ?? 1) === 1)) {
            assert.deepEqual(corrected, [site.wrong], `${label}: only the item arm was inserted`);
          } else {
            assert.deepEqual(corrected, shipped, `${label}: the shipped table answers exactly as before`);
          }
        }
      }
    }
  }
});

test('Approved ROP1-B223 (S02-V02): packs 2-6 and non-matching chunks keep the shipped tables', () => {
  for (const site of SITES) {
    const map = mapsJson.maps.find((entry) => entry.id === site.mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === site.eventId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    const shipped = signature(parseConditionChunk(bytes, map.functions.count));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      assert.equal(signature(session.loadConditionChunk(map, bytes, site.eventId)), shipped,
        `pack ${id} keeps the shipped map ${site.mapId} event ${site.eventId} table`);
    }

    const edited = Uint8Array.from(bytes);
    assert.ok(edited[edited.length - 1] > 0, `map ${site.mapId} event ${site.eventId} ends on a function byte`);
    edited[edited.length - 1] -= 1;
    const session = new GameSession({ mapsJson, spritesJson });
    assert.equal(signature(session.loadConditionChunk(map, edited, site.eventId)),
      signature(parseConditionChunk(edited, map.functions.count)),
      `map ${site.mapId} event ${site.eventId}: a non-matching chunk is left untouched`);
  }

  const vmSrc = readFileSync(new URL('../src/packs/rop1/core/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B223 \(S02-V02\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V02/);
});

test('Approved ROP1-B223 (S02-V02): the real inspect path no longer walks through the open door', () => {
  for (const site of SITES.filter((entry) => entry.open !== undefined)) {
    // Item armed from the menu while the cursor rests on the open door: the
    // wrong-item line plays and the map does not change.
    const itemSession = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [12, 0, 0] });
    itemSession.game.itemSlots = [12];
    for (const sw of site.open.switches) setSwitchEvent(itemSession.game, sw, 1);
    itemSession.loadMap(site.mapId);
    drain(itemSession);
    itemSession.game.cursorType = 1;
    assert.equal(itemSession.inspect(site.eventId), true, `map ${site.mapId} event ${site.eventId} queues an event`);
    assert.equal(itemSession.dialogue?.textId, site.textId,
      `map ${site.mapId} event ${site.eventId}: the wrong-item line is playing`);
    assert.equal(itemSession.mapId, site.mapId, `map ${site.mapId}: the item does not walk through`);
    drain(itemSession);
    assert.equal(itemSession.mapId, site.mapId, `map ${site.mapId}: still in the room after the line`);

    // Control: the foot cursor on the same open door walks through.
    const footSession = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [12, 0, 0] });
    footSession.game.itemSlots = [12];
    for (const sw of site.open.switches) setSwitchEvent(footSession.game, sw, 1);
    footSession.loadMap(site.mapId);
    drain(footSession);
    footSession.game.cursorType = 2;
    assert.equal(footSession.inspect(site.eventId), true, `map ${site.mapId} foot cursor queues the walk-through`);
    drain(footSession);
    assert.equal(footSession.mapId, site.open.targetMap,
      `map ${site.mapId} event ${site.eventId}: the foot cursor still walks through`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b227-skip-silent-setter.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b227-skip-silent-setter", async () => {
// Approved ROP1-B227 (S01-V01, round 22): a SKIP ('#') request made in the
// one-frame yield after a silent opcode 23/24/53/56 - or in the frame of the
// OK that closes an acquisition popup - now starts the skip.
//
// APK chain (all addresses from libroomofprey1.arm32):
//   * EventMgr_KeyPressed 0x378fc: 0x379ac cmp r6,#0x23; 0x379b4 bl
//     EventMgr_isNtPopup 0x35508; 0x379bc/0x379c0 moveq/strbeq set
//     _bSkipEvent = 1. With a popup open the flag is never set.
//   * EventMgr_tickMovie 0x37c28: 0x37c38..0x37c44 _bSkipEvent -> bl
//     EventMgr_movieSkip 0x37a5c; 0x37d88 beq resumes the ordinary table.
//   * EventMgr_movieSkip 0x37a5c jump table 0x37a80: slots 23 (0x37adc),
//     24 (0x37ae0), 53 (0x37b54) and 56 (0x37b60) branch to 0x37bc4:
//     bl EvetMgr_stopSkip 0x35570 (strb #0 -> _bSkipEvent), mov r0,#0.
//   * The ordinary 23/24/53/56 arm 0x37da4 then clears _lastFuncIndex at
//     0x37d50 and returns 0, so the request had no effect (original bug).
// 0x389bc returns _bSkipEvent != 0 from EventMgr_setSwitch 0x380fc and
// EventMgr_setItemScript 0x36540: the script only yields one frame when no
// skip is active. The improvement keeps the skip: the one-frame wait ends,
// a pending popup acknowledgement is consumed and the ordinary skip drain
// continues, exactly as a '#' one frame earlier or later does. Acquisition
// popups still stop the skip (EvetMgr_stopSkip inside the 53(x,1)/56(x,2)
// arms 0x381e0/0x381e0) and are shown interactively.

// The real host admission predicate (EventMgr_KeyPressed 0x379ac..0x379c4)
// from src/app.js: the host calls session.setSkipEvent(true) only when it
// admits '#'.
const appSource = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const appAst = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
const entry = appAst.body.map(node => node.declaration ?? node)
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'skipEntryAllows');
assert.ok(entry, 'skipEntryAllows must exist in src/app.js');
const skipEntryAllows = vm.runInNewContext(`(${appSource.slice(entry.start, entry.end)})`, {
  GAME_PACK: { id: 1 },
  isRoomIdle: snap => snap.wait === null && (snap.queue?.length ?? 0) === 0,
});

const readJson = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}`, __TESTS_URL), 'utf8'));
const mapsJson = readJson('maps.json');
const spritesJson = readJson('sprites.json');
const manifest = readJson('manifest.json');
const imageDimensions = {};
{
  const imageById = new Map(manifest.images.map(image => [image.id, image]));
  for (const record of manifest.records) {
    if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = imageById.get(record.imageIds?.[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
}

function shippedSession(mapId) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(mapId);
  session.drainEffects();
  return session;
}

function syntheticSession(hex, pack = 1) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [1, 2, 3].map(id => ({ id, text: `text${id}` })) } };
  const session = new GameSession({
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900);
  session.drainEffects();
  return session;
}

const pending = (session) => {
  const current = session.funcQueue[0];
  return current?.instructions[current.pc - 1] ?? null;
};

/** Ordinary host frame drive: OK talks to textboxes, paint acks titles. */
function runToDone(session, max = 300) {
  let titleFrames = 0;
  for (let frame = 0; frame < max; frame++) {
    const snap = session.snapshot();
    if (snap.status === 'done') return { titleFrames, frames: frame };
    if (snap.wait === 'title' && snap.skipping !== true
      && snap.titleCounter !== null && snap.titleCounter >= 0) titleFrames += 1;
    if (snap.wait === 'dialogue' && !session.hasPendingNativeWaitAck()) {
      session.requestDialogueAdvance(() => true);
    }
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  throw new Error('runToDone budget exceeded');
}

function tickToYield(session, opcode, arg, max = 300) {
  for (let frame = 0; frame < max; frame++) {
    const ins = pending(session);
    if (session.wait === 'yield' && ins?.opcode === opcode
      && (arg === undefined || ins.operands[0] === arg)) return frame;
    if (session.wait === 'dialogue' && !session.hasPendingNativeWaitAck()) {
      session.requestDialogueAdvance(() => true);
    }
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  throw new Error(`tickToYield: opcode ${opcode}(${String(arg)}) yield not reached`);
}

function tickToPopup(session, opcode, arg, max = 300) {
  for (let frame = 0; frame < max; frame++) {
    const ins = pending(session);
    if (session.wait === 'popup' && session.popup !== null
      && ins?.opcode === opcode && (arg === undefined || ins.operands[0] === arg)) return frame;
    if (session.wait === 'dialogue' && !session.hasPendingNativeWaitAck()) {
      session.requestDialogueAdvance(() => true);
    }
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  throw new Error(`tickToPopup: opcode ${opcode}(${String(arg)}) acquisition not reached`);
}

// '#' after each of 56(13,1) 56(14,1) 56(15,1) in the shipped map 3
// function 2 (47(0,5) 32(100) 55(159,1) 56(13,1) 56(14,1) 56(15,1) 28()):
// the skip must survive and cut the title. The same event without a key
// paints 23 title frames.
test('Approved ROP1-B227: shipped map 3 silent 56 yield keeps SKIP and cuts the title', () => {
  const control = shippedSession(3);
  tickToYield(control, 56, 13);
  const plain = runToDone(control);
  assert.equal(plain.titleFrames, 23, 'un-keyed control paints the full title');

  for (const [value, label] of [[13, '56(13,1)'], [14, '56(14,1)'], [15, '56(15,1)']]) {
    const session = shippedSession(3);
    tickToYield(session, 56, value);
    assert.equal(pending(session).operands[1], 1);
    assert.equal(skipEntryAllows(session.snapshot()), true, `# is admitted after ${label}`);
    session.setSkipEvent(true);
    session.tick();
    assert.equal(session.skipping, true, `SKIP survives the ${label} yield`);
    assert.equal(session.wait, 'title', `${label}: the drain reaches the title in the skip tick`);
    const tail = runToDone(session);
    assert.equal(tail.titleFrames, 0, `${label}: the title is cut, not painted`);
  }
});

// Silent 53(value != 1): 53(11,2) 56(13,1) 28(). setSwitch returns before
// EventMgr_setEvtPopup (0x3817c cmp r5,#1 / beq 0x381e0), so the frame is a
// plain yield; '#' in it must start the skip.
test('Approved ROP1-B227: silent 53(11,2) yield keeps SKIP and cuts the title', () => {
  const control = syntheticSession('350b02380d011c');
  assert.equal(tickToYield(control, 53, 11), 0);
  const plain = runToDone(control);
  assert.equal(plain.titleFrames, 23, 'un-keyed control paints the full title');

  const session = syntheticSession('350b02380d011c');
  tickToYield(session, 53, 11);
  assert.equal(skipEntryAllows(session.snapshot()), true);
  session.setSkipEvent(true);
  session.tick();
  assert.equal(session.skipping, true, 'SKIP survives the silent 53 yield');
  assert.equal(session.wait, 'title');
  assert.equal(runToDone(session).titleFrames, 0);
});

// Acquisition popup: '#' with the popup open never sets the flag
// (EventMgr_isNtPopup 0x35508 at 0x379b4); OK closes the descriptor at key
// time (EventMgr_closeEvtPopup 0x354dc from 0x379e4..0x379c8), so '#' later
// in the same frame is admitted and must start the skip. 53(5,1) 56(13,1)
// 28(): after the acknowledgement the skip consumes the silent 56 and cuts
// the title.
test('Approved ROP1-B227: OK + # in one frame on an acquisition popup starts SKIP', () => {
  const control = syntheticSession('350501380d011c');
  assert.equal(tickToPopup(control, 53, 5), 0);
  assert.equal(control.popup.type, 1);
  assert.equal(skipEntryAllows(control.snapshot()), false, 'visible acquisition owns input');
  control.requestPopupDismiss(() => true);
  control.tick();
  assert.equal(control.skipping, false, 'OK alone never starts a skip');
  const plain = runToDone(control);
  assert.ok(plain.titleFrames > 10, 'OK-only control paints the full title');

  const session = syntheticSession('350501380d011c');
  tickToPopup(session, 53, 5);
  assert.equal(session.requestPopupDismiss(() => true), true);
  assert.equal(session.popup, null);
  assert.equal(session.hasPendingNativeWaitAck(), true);
  assert.equal(skipEntryAllows(session.snapshot()), true, 'closed descriptor admits #');
  session.setSkipEvent(true);
  session.tick();
  assert.equal(session.skipping, true, 'SKIP survives the popup-ack frame');
  assert.equal(session.hasPendingNativeWaitAck(), false, 'the acknowledgement is consumed');
  assert.equal(session.popup, null, 'skip must not restore the closed popup');
  assert.equal(session.wait, 'title');
  assert.equal(runToDone(session).titleFrames, 0);
});

// The shipped map 1 function 4 tail: 55(6,1) 56(9,1) 56(10,1) 56(11,1)
// 56(12,1) 56(8,2) 28(). A '#' in the silent 56(9,1) yield carries the skip
// to the 56(8,2) acquisition; the acquisition calls EvetMgr_stopSkip 0x35570
// so it is shown interactively (skipped stretches never suppress popups).
// OK + '#' in that popup frame must then cut the title.
test('Approved ROP1-B227: shipped map 1 function 4 skip reaches the shown acquisition and OK + # cuts the title', () => {
  const mid = shippedSession(1);
  tickToYield(mid, 56, 9);
  assert.equal(skipEntryAllows(mid.snapshot()), true);
  mid.setSkipEvent(true);
  mid.tick();
  assert.equal(mid.wait, 'popup', 'the skipped stretch shows its acquisition');
  assert.equal(mid.skipping, false, 'the acquisition stops the skip');
  assert.equal(pending(mid).opcode, 56);
  assert.deepEqual([...pending(mid).operands], [8, 2]);
  assert.equal(mid.popup.type, 2);

  const control = shippedSession(1);
  tickToPopup(control, 56, 8);
  assert.equal(control.popup.type, 2);
  control.requestPopupDismiss(() => true);
  control.tick();
  assert.ok(runToDone(control).titleFrames > 10, 'OK-only control paints the full title');

  const session = shippedSession(1);
  tickToPopup(session, 56, 8);
  assert.equal(session.popup.type, 2);
  assert.equal(skipEntryAllows(session.snapshot()), false, 'visible keyword popup owns input');
  assert.equal(session.requestPopupDismiss(() => true), true);
  assert.equal(skipEntryAllows(session.snapshot()), true);
  session.setSkipEvent(true);
  session.tick();
  assert.equal(session.skipping, true);
  assert.equal(session.hasPendingNativeWaitAck(), false);
  assert.equal(session.wait, 'title');
  assert.equal(runToDone(session).titleFrames, 0);
});

// Controls: the ordinary text skip is untouched, and the shared base keeps
// packs 2-6 on the old feed (only the pack-1 arm changes).
test('Approved ROP1-B227: # during ordinary text still discards it (unchanged)', () => {
  const session = syntheticSession('2701');
  assert.equal(session.wait, 'dialogue');
  assert.equal(skipEntryAllows(session.snapshot()), true);
  session.setSkipEvent(true);
  session.tick();
  assert.equal(session.wait, null);
  assert.equal(session.snapshot().status, 'done');
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`Approved ROP1-B227: pack ${pack} silent 56 yield keeps its prior drain`, () => {
    const session = syntheticSession('3800000e0a', pack);
    assert.equal(session.wait, 'yield');
    session.setSkipEvent(true);
    session.tick();
    assert.equal(session.wait, null);
    assert.equal(session.delayTicks, 0);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b229-credits-roll-end.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b229-credits-roll-end", async () => {
/** Approved ROP1-B229 (S17-V01): the pack-1 happy-ending credits roll must
 * run until its last 15px row has left the 400px viewport.
 *
 * Native rule re-derived from the binary:
 * - GameOver_StepLoad 0x3e238..0x3e24c computes the phase-0 threshold as
 *   floor((400 + 11*N)/3): mov r2,#0xb @0x3e238, mla r0,r2,r0,r3 (r3=lcdH)
 *   @0x3e240, __divsi3 by [obj+4]=3 @0x3e244, strh @0x3e24c.
 * - HF_DrawTextAnchorH2 advances the row top by 15, not 11: add r0,r0,#0xf
 *   @0x4874c, 0x4899c, 0x489dc, 0x48a8c, 0x48d6c.
 * - GameOver_StepDraw subtracts step from y BEFORE the draw (rsb r6,r2,r6
 *   @0x3dfb8, drawn @0x3e054) and switches phase 0 -> 1 after that draw
 *   when counter >= threshold (ldrsh counter/threshold + cmp + bge
 *   @0x3e0f4..0x3e100; non-strict).
 * For the 55 real rows the APK cuts the roll at 335 ticks with the last row
 * top at 205. The approved correction keeps the ROP1-B07 55-line count and
 * exits only when y + (N-1)*15 + 11 <= 0: ceil((400+15*(N-1)+11)/3) = 407.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const linked = loadLinkedText(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8')));
const font = createBitmapFont(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'font.json'), 'utf8')));

const LINES = 55;
const CLEAR_TICK = 407;

test('ROP1-B229: the real controller keeps rolling at tick 335 and exits at 407', () => {
  const c = createNativeCredits({ linked });
  assert.equal(c.state.lineCount, LINES);
  assert.equal(c.state.threshold, CLEAR_TICK);
  assert.equal(creditsRollEndYForLineCount(LINES), -821);

  for (let i = 0; i < 335; i += 1) c.step();
  // At the APK's own threshold the roll must still be on screen: nine
  // non-empty staff rows were visible here before the approved correction.
  assert.equal(c.state.phase, 0, 'tick 335 is still phase 0');
  assert.equal(c.state.counter, 335);
  assert.equal(c.state.y, PHASE0_Y0 - 335 * NORMAL_STEP);
  assert.equal(isCreditsRollCleared(c.state.y, LINES), false);

  let last = null;
  let switchedAt = null;
  for (let i = 336; c.state.phase === 0 && i <= 1000; i += 1) {
    const r = c.step();
    last = r.next;
    if (c.state.phase !== 0) switchedAt = i;
  }
  assert.equal(switchedAt, CLEAR_TICK);
  assert.equal(last.counter, CLEAR_TICK);
  assert.equal(last.y, PHASE0_Y0 - CLEAR_TICK * NORMAL_STEP);
  assert.equal(creditsLastLineY(last.y, LINES), -11);
  assert.equal(isCreditsRollCleared(last.y, LINES), true);
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, PHASE0_Y0);
});

test('ROP1-B229: THE END never replaces a roll frame that still has rows on screen', () => {
  const c = createNativeCredits({ linked });
  let previousRollY = c.state.y;
  let firstEnd = null;
  for (let i = 0; i < 2000 && !firstEnd; i += 1) {
    const r = c.step();
    if (r.next.phase === 0) {
      previousRollY = r.next.y;
      continue;
    }
    firstEnd = r;
  }
  assert.ok(firstEnd, 'the controller reaches THE END');
  assert.equal(isCreditsRollCleared(previousRollY, LINES), true,
    'the last drawn roll frame has no row inside the viewport');
  assert.equal(firstEnd.next.y, 397);
  // Paint that last roll frame through the real painter: no glyph may land
  // inside the 400px viewport (paint y is the row top; glyph rows are 11px).
  const paintedYs = [];
  const renderer = {
    ctx: { globalAlpha: 1, fillStyle: '', fillRect() {} },
    font: {
      advanceForChar: (ch) => font.advanceForChar(ch),
      extentForChar: (ch) => font.extentForChar(ch),
      drawGlyph: (ctx, ch, x, y, color) => { paintedYs.push(y); font.drawGlyph(ctx, ch, x, y, color); },
    },
  };
  const plan = creditsPlan(
    { ...firstEnd.next, owner: firstEnd.next.owner, phase: 0, y: previousRollY, counter: CLEAR_TICK },
    { roll: c.rollText, end: c.endText },
  );
  assert.equal(plan.ops[1].textId, 'credits:roll');
  assert.equal(paintCreditsPlan(renderer, {}, plan), 'painted');
  assert.ok(paintedYs.length > 0, 'the roll frame still has text to paint');
  const visible = paintedYs.filter((y) => y + 11 > 0 && y <= 399);
  assert.deepEqual(visible, [], 'no roll glyph row is inside the screen at the switch');
});

test('ROP1-B229: held keys never cut the roll short; the fast switch stays at the same roll position', () => {
  const c = createNativeCredits({ linked });
  let impulse = 0;
  let switchFrame = null;
  while (c.state.phase === 0 && impulse < 200) {
    c.pressKey();
    const r = c.step();
    impulse += 1;
    if (c.state.phase !== 0) switchFrame = r.next;
    assert.equal(c.state.phase === 0 || isCreditsRollCleared(r.next.y, LINES), true,
      `impulse ${impulse} must not switch while a row is on screen`);
    if (c.state.phase === 0) {
      assert.equal(r.next.y, PHASE0_Y0 - 3 * r.next.counter, 'y = 400 - 3*counter');
    }
  }
  assert.equal(impulse, 82, '82 five-count impulses are the first to reach 407');
  assert.equal(switchFrame.counter, 410, 'the fast step adds 5 per tick, so 410 is the first count >= 407');
  assert.equal(switchFrame.y, -830);
  assert.equal(isCreditsRollCleared(switchFrame.y, LINES), true);
  // One impulse earlier: counter 405, last row top -5 (still 6px inside).
  const before = createNativeCredits({ linked });
  for (let i = 0; i < 81; i += 1) {
    before.pressKey();
    before.step();
  }
  assert.equal(before.state.phase, 0);
  assert.equal(before.state.counter, 405);
  assert.equal(before.state.y, -815);
  assert.equal(isCreditsRollCleared(before.state.y, LINES), false);
});

test('ROP1-B229: the THE END phase keeps its native frames from its first frame on', () => {
  const c = createNativeCredits({ linked });
  while (c.state.phase === 0) c.step();
  const seen = [];
  for (let i = 0; i < 70; i += 1) {
    const r = c.step();
    assert.equal(r.drew, true);
    assert.equal(r.next.phase, 1);
    assert.equal(r.next.threshold, PHASE1_THRESHOLD);
    seen.push({ y: r.next.y, counter: r.next.counter });
    const plan = creditsPlan(r.next, { roll: c.rollText, end: c.endText });
    assert.equal(plan.ops[1].textId, 'credits:end');
    assert.equal(plan.ops[1].text, 'THE END');
  }
  assert.deepEqual(seen, Array.from({ length: 70 }, (_, i) => {
    const k = i + 1;
    return { y: Math.max(200, PHASE0_Y0 - k * NORMAL_STEP), counter: k };
  }));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b247-map7-sprite-show.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b247-map7-sprite-show", async () => {
/**
 * Approved ROP1-B247 (S03-01): Map 7 function 22 offset 39 opcode 33 kind-4
 * show (door 0) addresses animated sprite 0 (kind 5).
 *
 * Native evidence in libroomofprey1.arm32 (EventMgr_setObjScript 0x384ac,
 * opcode 33 arm at 0x384d8..0x3850c reads 3 bytes kind/index/visible and
 * tail-branches at 0x3850c to Objects_setShow 0x5a5d4; kind-4 arm at
 * 0x5a664..0x5a674 writes strb r2,[r1,#0x10] into _cEvtObj door slots while
 * kind-5 arm at 0x5a67c..0x5a68c writes _cAniObj sprite slots): the shipped
 * Map 7 function 22 holds 21 04 00 01 at offset 39 (33(4,0,1)) followed by
 * delay 5 and 30(0,1), and no Map 7 opcode 32 names door 0. The APK stores 1
 * into door 0's state byte (already 1); the port applies that one show to
 * animated sprite 0 (kind 5), leaving door 0 and every pixel unchanged.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function drain(session, limit = 200000) {
  for (let i = 0; i < limit; i++) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting') return;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'select') session.respondSelect(0);
    else { session.tick(); session.didRender(); }
  }
  throw new Error(`session did not settle: wait=${session.snapshot().wait}`);
}

function runEntryChunk(mapId, funcId, funcHex, gamePack = ROP1_PACK) {
  const customMap = {
    id: mapId,
    imageId: mapId,
    doors: [{ x: 10, y: 10, w: 20, h: 20, eventId: 3, imageIndex: 0, state: 1 }],
    sprites: [],
    zones: [],
    conditions: { chunks: [{ id: 0, hex: Buffer.from([funcId]).toString('hex') }] },
    functions: {
      chunks: Array.from({ length: funcId + 1 }, (_, i) => ({
        id: i,
        hex: i === funcId ? funcHex : '',
      })),
    },
    strings: { entries: [] },
  };
  const s = new GameSession({
    mapsJson: { maps: [customMap] },
    spritesJson: { sprites: [] },
    imageDimensions: { [mapId]: { w: 240, h: 206 } },
    gamePack,
  });
  s.loadMap(mapId);
  drain(s);
  return s.snapshot();
}

test('Approved ROP1-B247 (S03-01): Map 7 F22@39 show applies to sprite 0, door 0 and scene unchanged', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 7);
  const chunk = map.functions.chunks.find((entry) => entry.id === 22);
  const shipped = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'));
  const target = shipped.find((ins) => ins.offset === 39);
  assert.equal(target.opcode, 33);
  assert.deepEqual(Array.from(target.operands), [4, 0, 1]);

  const session = new GameSession({ mapsJson, spritesJson, imageDimensions: { 7: { w: 350, h: 206 } } });
  session.loadMap(7);
  drain(session);
  const live = session.mapsById.get(7);
  const before = session.snapshot();
  assert.equal(before.doors[0].state, 1);
  assert.equal(resolveSceneLayout(live, before).sprites[0].visible, true);

  insertItem(session.game, 12);
  const used = useItemOn(session, 0, 10);
  assert.equal(used.dispatched, true);
  drain(session);
  const after = session.snapshot();
  assert.equal(after.objShow['5:0'], true, 'Map 7 F22@39 shows animated sprite 0');
  assert.equal('4:0' in after.objShow, false, 'door 0 show flag is not written');
  assert.equal(after.doors[0].state, 1, 'door 0 state unchanged');
  assert.equal(resolveSceneLayout(live, after).sprites[0].visible, true, 'sprite 0 stays visible');
  assert.equal(resolveSceneLayout(live, after).sprites[0].x, 223);
  assert.equal(resolveSceneLayout(live, after).sprites[0].y, 169);
  assert.ok(session.effects.some((e) => e.type === 'objectShow' && e.mapId === 7 && e.kind === 5 && e.index === 0 && e.visible === true));
});

test('Approved ROP1-B247 (S03-01): non-matching Pack-1 sites and Packs 2-6 keep native kind 4', () => {
  const pad39 = '28'.repeat(39);
  const at39show = runEntryChunk(7, 22, `${pad39}21040001`);
  assert.equal(at39show.objShow['5:0'], true, 'pack-1 Map 7 F22@39 maps to kind 5');
  assert.equal('4:0' in at39show.objShow, false);

  const hideAt39 = runEntryChunk(7, 22, `${pad39}21040000`);
  assert.equal(hideAt39.objShow['4:0'], false, 'visible 0 at the same offset keeps kind 4');
  assert.equal(hideAt39.objShow['5:0'], undefined);

  const wrongChunk = runEntryChunk(7, 23, '21040001');
  assert.equal(wrongChunk.objShow['4:0'], true, 'wrong chunk keeps kind 4');
  assert.equal(wrongChunk.objShow['5:0'], undefined);

  const wrongMap = runEntryChunk(8, 22, `${pad39}21040001`);
  assert.equal(wrongMap.objShow['4:0'], true, 'wrong map keeps kind 4');
  assert.equal(wrongMap.objShow['5:0'], undefined);

  for (const id of [2, 3, 4, 5, 6]) {
    const pack = { ...ROP1_PACK, id };
    const snap = runEntryChunk(7, 22, `${pad39}21040001`, pack);
    assert.equal(snap.objShow['4:0'], true, `pack ${id} Map 7 F22@39 keeps kind 4`);
    assert.equal(snap.objShow['5:0'], undefined, `pack ${id} never touches sprite 0`);
  }
});

test('Approved ROP1-B247 (S03-01): the eight ROP1-B141 hides still map to kind 5', () => {
  const map4f0 = runEntryChunk(4, 0, '21040500');
  assert.equal(map4f0.objShow['5:5'], false, 'Map 4 F0@0 hides sprite 5');
  assert.equal(map4f0.objShow['4:5'], undefined);

  const map14f0 = runEntryChunk(14, 0, '21040000');
  assert.equal(map14f0.objShow['5:0'], false, 'Map 14 F0@0 hides sprite 0');
  assert.equal(map14f0.objShow['4:0'], undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b248-map24-chair-empty-zone.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b248-map24-chair-empty-zone", async () => {
/**
 * Approved ROP1-B248 (S02-01): Map 24 (4F corridor) event 5 (the heavy steel
 * chair, sprite 1, os/_SPR_ANI_65) — function 17 (the pick-up, queued by the
 * bare fallthrough of chunk 5) grants item 44 and puts the sprite into
 * motion 1 via EventMgr_setObjScript 0x385b4 -> AniObject_SetMotion 0x39a58
 * (stored in the NPC bank by setSwitchNpc 0x3baf8, restored on every load by
 * GameData_setNpcObjectIdx 0x3c070 for maps <= 52). Motion 1's stored bytes
 * (01 01 fe fe) become the degenerate box (1,1,-1,-1) after
 * SS_LoadSpriteDataColl 0x5d604 adds +1 to the sizes (0x5d6ec/0x5d6fc), i.e.
 * world (141,192,-1,-1); checkCollision 0x2ff8c rejects only a zero size
 * (0x2ffa0..0x2ffa8), so the APK still selects event 5 at 126 cursor
 * positions (x 131..144, y 182..190; y >= 191 is the bottom room edge of
 * Cursor_CheckMapEdge 0x3089c, which Cursor_CheckObject 0x30510 honors at
 * 0x30548) and answers function 16 (text 49 "의자가 있던 자리는 텅 비어있다.")
 * whenever bit 117 is set or item 44 is held. The port rejects the negative
 * box (Approved ROP1-B17), so the line could never be shown.
 *
 * The port (pack 1 only) creates an event zone at the chair's former
 * motion-0 box (sprite (140,191) + offset (-27,-33), size (56,31), i.e.
 * (113,158,56,31)) whenever bit 117 is set or item 44 is held: at room entry
 * (chunk 0, guarded two-arm table in the Approved ROP1-B204 style) and in the
 * visit where event 5 runs F17 (chunk 5 branch 3). Event 5's table itself is
 * unchanged, so F16 answers exactly when bit 117 is set or item 44 is held.
 * Motion 0 keeps its shipped box, so the sprite wins until the pick-up, and
 * the negative box stays rejected everywhere (Approved ROP1-B17 intact).
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

const CHAIR_ZONE = { x: 113, y: 158, w: 56, h: 31, eventId: 5, enabled: true };

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function chairContact(session, x = 137, y = 188) {
  session.game.cursor = { x, y };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(24), session.nativeCursorSpriteDefs);
}

function eventFiveZones(session) {
  return session.game.zones.filter((zone) => zone.eventId === 5);
}

// Function 16 opens with a camera move (opcode 2) that yields before the
// textbox; step until the dialogue is up and report its text id.
function dialogueTextAfterInspect(session, limit = 300) {
  for (let i = 0; i < limit && session.dialogue == null; i++) {
    if (!session.busy) break;
    if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  return session.dialogue?.textId ?? null;
}

function freshChairSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(24);
  drain(session);
  return session;
}

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B248 (S02-01): the emptied chair spot stays selectable and plays function 16', () => {
  const session = freshChairSession();
  assert.equal(eventFiveZones(session).length, 0, 'before the pick-up no event-5 zone exists');
  assert.deepEqual(chairContact(session, 140, 170).hit, { kind: 'sprite', index: 1, eventId: 5 },
    'before the pick-up the motion-0 sprite box wins');

  // Event 5 runs F17 (item 44, motion 1); the visit-time patch creates the zone.
  assert.equal(session.inspect(5), true);
  drain(session);
  assert.deepEqual(session.game.itemSlots, [44]);
  assert.equal(session.game.spriteMotions['1'], 1);
  assert.deepEqual(eventFiveZones(session), [CHAIR_ZONE], 'F17 creates the former-box zone in the same visit');
  assert.deepEqual(chairContact(session).hit, { kind: 'zone', index: 3, eventId: 5 });
  assert.equal(session.inspect(5), true);
  assert.equal(dialogueTextAfterInspect(session), 49, 'function 16 (the chair is gone) is playing with item 44 held');
  drain(session);

  // Re-entry recreates the zone from item 44 and keeps the line selectable.
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.equal(session.game.spriteMotions['1'], 1, 'the emptied motion survives re-entry');
  assert.deepEqual(eventFiveZones(session), [CHAIR_ZONE], 'the entry chunk recreates the zone from item 44');
  let bandHits = 0;
  for (let x = 131; x <= 144; x++) {
    for (let y = 182; y <= 190; y++) {
      const hit = chairContact(session, x, y).hit;
      if (hit?.eventId === 5) {
        bandHits++;
        assert.equal(hit.kind, 'zone', `event 5 at (${x},${y}) is the zone, never the negative-box sprite`);
      }
    }
  }
  assert.equal(bandHits, 126, 'every APK band position selects event 5');
  assert.equal(session.inspect(5), true);
  assert.equal(dialogueTextAfterInspect(session), 49, 'function 16 plays after re-entry');
  drain(session);
});

test('Approved ROP1-B248 (S02-01): bit 117 recreates the zone and the edge band still wins', () => {
  const session = freshChairSession();
  session.inspect(5);
  drain(session);
  // Function 24 consumes item 44 and sets bit 117; emulate its aftermath.
  session.game.itemSlots = [];
  setSwitchEvent(session.game, 117, 1);
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.deepEqual(eventFiveZones(session), [CHAIR_ZONE], 'bit 117 alone recreates exactly one zone');
  assert.deepEqual(chairContact(session).hit, { kind: 'zone', index: 3, eventId: 5 });
  assert.equal(session.inspect(5), true);
  assert.equal(dialogueTextAfterInspect(session), 49, 'function 16 plays from the bit-117 arm');
  drain(session);

  // The bottom room edge still claims y >= 191 (Cursor_CheckMapEdge 0x3089c).
  assert.equal(chairContact(session, 137, 193).edge, 2);
  assert.equal(chairContact(session, 200, 200).edge, 2);
});

test('Approved ROP1-B248 (S02-01): the negative box stays rejected and other hotspots keep their contact', () => {
  const def = new GameSession({ mapsJson, spritesJson }).nativeCursorSpriteDefs.get('os/_SPR_ANI_65');
  assert.deepEqual(nativeSequenceCollisionRect(def, 140, 191, 0), { x: 113, y: 158, w: 56, h: 31 },
    'the zone geometry is the motion-0 world box');
  assert.deepEqual(nativeSequenceCollisionRect(def, 140, 191, 1), { x: 141, y: 192, w: -1, h: -1 },
    'motion 1 keeps the degenerate box Approved ROP1-B17 rejects');

  const session = freshChairSession();
  session.inspect(5);
  drain(session);
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  // Full-room scan: post-pick-up event 5 is zone-only (B17 rejects the sprite).
  for (let x = 4; x <= 250; x++) {
    for (let y = 4; y <= 196; y++) {
      const contact = chairContact(session, x, y);
      if (contact.edge !== 0) continue;
      if (contact.hit?.eventId === 5) assert.equal(contact.hit.kind, 'zone', `event 5 at (${x},${y}) is never the sprite`);
    }
  }
  assert.deepEqual(chairContact(session, 114, 46).hit, { kind: 'sprite', index: 2, eventId: 7 },
    'the lamp sprite keeps its contact');
  assert.deepEqual(chairContact(session, 78, 101).hit, { kind: 'zone', index: 0, eventId: 8 },
    'the shipped event-8 zone keeps its contact');
});

test('Approved ROP1-B248 (S02-01): packs 2-6 and non-matching chunks keep the shipped tables', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 24);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    for (const chunkId of [0, 5]) {
      const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
      const shipped = session.loadConditionChunk(map, Uint8Array.from(Buffer.from(chunk.hex, 'hex')), chunkId);
      if (chunkId === 0) {
        assert.equal(shipped.length, 6, `pack ${id} keeps the shipped entry nodes`);
      } else {
        assert.deepEqual(shipped[0].branches.map(signature), [
          'c6[1] f8', 'c11[117,255,255] f16', 'c8[44] f16', 'f17',
        ], `pack ${id} keeps the shipped event-5 table`);
      }
    }
  }

  const chunk5 = map.conditions.chunks.find((entry) => entry.id === 5);
  const edited = Uint8Array.from(Buffer.from(chunk5.hex, 'hex'));
  edited[edited.length - 1] = 0x10;
  const session = new GameSession({ mapsJson, spritesJson });
  assert.deepEqual(session.loadConditionChunk(map, edited, 5)[0].branches.map(signature), [
    'c6[1] f8', 'c11[117,255,255] f16', 'c8[44] f16', 'f16',
  ], 'a non-matching event-5 chunk is left untouched');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b251-op44-disabled-fade.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b251-op44-disabled-fade", async () => {
/**
 * Approved ROP1-B251 (S09-01): EventMgr_setScreenEffect's direction-0 arm
 * 0x38454..0x3846c normalises only _screenAlpha == 255 to 254 and leaves the
 * disabled -1 sentinel (written by EventMgr_release 0x39894 and by opcode 46
 * with operand != 1 at 0x38a3c..0x38a4c). EventMgr_tickAlpha 0x352dc then
 * takes -1 to the floor in one tick, while 254 steps 249,241,229,211,184,...
 * The APK therefore pops the map-16 examine tint in on a first visit and
 * fades it in after a re-entry; the approved correction starts direction 0
 * from 254 so the tint always fades. Direction 1 and tickAlpha are unchanged.
 */

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function realSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions });
}

function driveIdle(session, maxSteps = 8000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (snap.wait === null && snap.queue.length === 0) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('drive budget exceeded');
}

function byte(value) { return (value & 255).toString(16).padStart(2, '0'); }

function synthetic(hex) {
  const map = {
    id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [] },
  };
  const context = {
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  };
  const session = new GameSession(context);
  session.loadMap(900);
  return session;
}

function collectFade44(session, maxSteps = 60) {
  driveToFade44(session);
  const alphas = [];
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fade halted: ${snap.error.message}`);
    if (snap.wait === 'fade44') alphas.push(snap.alpha);
    else if (alphas.length > 0) break;
    session.tick();
  }
  return alphas;
}

function driveToFade44(session, maxSteps = 8000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (snap.wait === 'fade44') return;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('fade44 budget exceeded');
}

// Map 16 first visit: entry F3/F4 leave _screenAlpha = -1; examine event 7
// runs F15's 44(0,160,0,0,180). The approved fade sequence equals the
// re-entry 255 start.
test('Approved ROP1-B251 (S09-01): map 16 first-visit examine fades the red tint from 254', () => {
  const session = realSession();
  session.enterMap(16);
  driveIdle(session);
  assert.equal(session.alpha, -1, 'first-visit entry leaves the disabled sentinel');
  assert.equal(session.inspect(7), true);
  assert.deepEqual(collectFade44(session), [254, 249, 241, 229, 211, 184, 180]);
});

// Map 116 F0 #5 runs 44(0,120,0,0,0) directly after a fresh map load, so the
// old -1 sentinel snapped the dark red in on the first frame.
test('Approved ROP1-B251 (S09-01): map 116 entry dark-red fade starts at 254 and steps to 0', () => {
  const session = realSession();
  session.enterMap(116);
  driveToFade44(session);
  assert.deepEqual(collectFade44(session), [254, 249, 241, 229, 211, 184, 143, 81, 19, 0]);
});

test('Approved ROP1-B251 (S09-01): direction 1 still keeps the disabled -1 until the first tick', () => {
  const session = synthetic('2c0132323d00');
  assert.equal(session.wait, 'fade44');
  assert.equal(session.alpha, -1);
  session.tick();
  assert.equal(session.alpha, 4);
});

test('Approved ROP1-B251 (S09-01): direction-0 floor 255 still settles at 255 on the first tick', () => {
  // S04-01: at floor 255 B251's -1 -> 254 start does not apply (floor < 255
  // only); the APK keeps -1 (EventMgr_setScreenEffect 0x38460..0x3846c leaves
  // -1 untouched, EventMgr_drawAlpha 0x35860 bhi skips the fill).
  const session = synthetic('2c0032323dff');
  assert.equal(session.alpha, -1);
  session.tick();
  assert.equal(session.alpha, 255);
  assert.equal(session.game.screenAlpha.dx, 0);
});

test('Approved ROP1-B251 (S09-01): a -1 start fades exactly like a 255 start', () => {
  const fromDisabled = collectFade44(synthetic('2c00a00000b4'));
  // 46(1) 47(0,5) drives the shared slot to 255, then the same opcode 44.
  const fromOpaque = collectFade44(synthetic('2e012f0005' + '2c00a00000b4'));
  assert.deepEqual(fromDisabled, [254, 249, 241, 229, 211, 184, 180]);
  assert.deepEqual(fromOpaque, fromDisabled);
});

// Keep the operand constants honest against the opcode widths used above.
test('Approved ROP1-B251 (S09-01): fixture opcodes match 44/46/47 widths', () => {
  assert.equal(byte(44), '2c');
  assert.equal(byte(46), '2e');
  assert.equal(byte(47), '2f');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b252-op20-first-wait.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b252-op20-first-wait", async () => {
/**
 * Approved ROP1-B252 (S09-02), round-23 follow-up: a '#' kept across the
 * opcode-20 event replacement must behave exactly like a '#' accepted at the
 * continuation event's first wait.
 *
 * Native rules re-derived from scratch/apk/assets/guest/libroomofprey1.arm32:
 * - EventMgr_KeyPressed 0x379ac..0x379c4 sets _bSkipEvent (GOT 0x8bbd8)
 *   unless EventMgr_isNtPopup 0x35508 admits a popup/select owner.
 * - EventMgr_tickEvent opcode-20 branch 0x3959c..0x395c4 stores
 *   _otherEvent = funcVar[0], calls EventMgr_endEvent(0) 0x3800c ->
 *   EventMgr_initTemp 0x37f64, whose 0x37fbc..0x37fd0 zeroes _bSkipEvent,
 *   then checkAndDoEvent(-1, id) 0x3943c runs the continuation unskipped.
 *   The APK therefore drops a '#' armed in the choice phase-0 frame or in
 *   the one-frame opcode-20 yield; the approved correction keeps it and
 *   replays it at the continuation's first wait.
 * - A '#' accepted at that wait survives an opcode-47 fade: the EventMgr_
 *   movieSkip arm for op47 (0x37b3c -> 0x37b8c) returns 0 without touching
 *   the flag, EventMgr_tickMovie 0x37d80..0x37d88 falls through to its normal
 *   arm, and the following text boxes are skipped. The opcode-44/47
 *   dispatch wrapper 0x38a54 clears a skip that is already set before the
 *   setter; it must not cancel the carried B252 skip.
 * - Four shipped choices continue with opcode 47 first: map 24 F6#30 ->
 *   event 11 (F31), map 31 F24#8 -> event 11 (F27), map 116 F2#5 -> event 2
 *   (F4) and map 116 F25#13 -> event 12 (F29).
 */


const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

// Same image-dimension derivation as the other pack-1 VM tests. Some rooms
// reached by these routes have no extracted background record (for example
// map 117); the test only exercises skip bookkeeping, so a neutral 240x400
// viewport stands in for those and leaves every wait/opcode decision intact.
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !/^mt\/_IMG_M_(\d+)$/.test(record.name)) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
for (const map of mapsJson.maps) {
  if (!imageDimensions[map.imageId]) imageDimensions[map.imageId] = { w: 240, h: 400 };
}

// Event owners that need a player answer: no skip drain can pass them.
const BLOCK = new Set(['select', 'popup', 'gameover', 'minigame', 'credits', 'blocked']);
// Waits whose completion needs an extra host service (OK / paint receipt).
const INPUT = new Set([...BLOCK, 'title', 'animation']);

function isTerminal(snap) {
  if (snap.error) return true;
  if (snap.wait === null && snap.queue.length === 0) return true;
  if (INPUT.has(snap.wait)) return true;
  return snap.wait === 'dialogue' && snap.skipping === false;
}

function stateOf(snap) {
  return {
    wait: snap.wait,
    mapId: snap.mapId,
    status: snap.status,
    select: snap.select?.id ?? null,
    dialogue: snap.dialogue?.textId ?? null,
    skipping: snap.skipping,
    error: snap.error?.message ?? null,
  };
}

/** Run the real VM services until the first blocking choice. */
function advanceToSelect(session, marker) {
  for (let step = 0; step < 1200; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`advanceToSelect halted: ${snap.error.message}`);
    if (snap.wait === 'select') {
      assert.ok(snap.select.id.includes(marker), `expected choice ${marker}, live ${snap.select.id}`);
      return session;
    }
    if (BLOCK.has(snap.wait)) throw new Error(`advanceToSelect stopped at ${snap.wait}`);
    if (snap.wait === 'dialogue' && !snap.skipping) session.advanceDialogue();
    else if (snap.wait === 'title' || snap.wait === 'animation') session.didRender();
    session.tick();
  }
  throw new Error('advanceToSelect budget exceeded');
}

/** Map 24's shipped entry: clear-count >= 1 runs F6, whose choice then
 *  replaces with event 11 (F31, opcode 47 first). */
function map24Choice() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.game.clearCount = 1;
  session.enterMap(24);
  return advanceToSelect(session, ':6:98:');
}

/** Real map data with an empty entry chunk and one extra condition chunk
 *  that dispatches the shipped function; every function, string and event
 *  chunk stays the shipped bytecode. */
function choiceSession(choice) {
  const maps = structuredClone(mapsJson);
  const map = maps.maps.find((item) => item.id === choice.mapId);
  map.conditions.chunks.find((item) => item.id === 0).hex = '';
  map.conditions.chunks.push({ id: 200, hex: choice.func.toString(16).padStart(2, '0') });
  const session = new GameSession({ mapsJson: maps, spritesJson, imageDimensions });
  session.enterMap(choice.mapId);
  assert.equal(session.inspect(200), true);
  return advanceToSelect(session, `:${choice.func}:${choice.offset}:`);
}

/** Arm the '#' in the finding's frame and run the op-20 replacement. */
function beginChoice(session, mode) {
  assert.equal(session.wait, 'select');
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  if (mode === 'phase0') session.setSkipEvent(true);
  session.finishSelectResume(id);
  assert.equal(session.wait, 'yieldTo');
  if (mode === 'yield') session.setSkipEvent(true);
  session.tick(); // EventMgr_tickEvent 0x3959c..0x395c4 replacement
  if (mode === 'control') session.setSkipEvent(true); // '#' at the first wait
  return session;
}

function dialogueWaits(states) {
  return states.filter((snap) => snap.wait === 'dialogue' && snap.dialogue !== null).map((snap) => snap.dialogue.textId);
}

function record(session, states) {
  const snap = session.snapshot();
  states.push(snap);
  return snap;
}

/** Control: tick until the first wait that needs a player answer. */
function driveControl(session) {
  const states = [];
  let snap = record(session, states);
  let ticks = 0;
  while (!isTerminal(snap) && ticks < 500) {
    session.tick();
    ticks += 1;
    snap = record(session, states);
  }
  return { end: stateOf(snap), ticks, texts: dialogueWaits(states) };
}

/** Kept skip: run to the same frame index (it may finish one frame earlier). */
function driveKept(session, ticks) {
  const states = [];
  let snap = record(session, states);
  for (let i = 0; i < ticks; i++) {
    if (isTerminal(snap)) break;
    session.tick();
    snap = record(session, states);
  }
  return { end: stateOf(snap), texts: dialogueWaits(states) };
}

function compareChoice(sessionFactory) {
  const control = driveControl(beginChoice(sessionFactory(), 'control'));
  const result = { control };
  for (const mode of ['phase0', 'yield']) {
    result[mode] = driveKept(beginChoice(sessionFactory(), mode), control.ticks);
  }
  return result;
}

test('Approved ROP1-B252 (S09-02): # in map 24 F6 phase 0 skips texts 86..89 like # at the op-47 fade wait', () => {
  const result = compareChoice(map24Choice);
  for (const text of [86, 87, 88, 89]) {
    assert.equal(result.control.texts.includes(text), false, `control must skip text ${text}`);
    assert.equal(result.phase0.texts.includes(text), false, `phase-0 # must skip text ${text}`);
  }
  assert.deepEqual(result.phase0.end, result.control.end);
});

test('Approved ROP1-B252 (S09-02): # in map 24 F6 op-20 yield skips texts 86..89 like # at the fade wait', () => {
  const result = compareChoice(map24Choice);
  for (const text of [86, 87, 88, 89]) {
    assert.equal(result.yield.texts.includes(text), false, `yield # must skip text ${text}`);
  }
  assert.deepEqual(result.yield.end, result.control.end);
});

/** Every shipped opcode 50/51 choice, in map/function order. */
function shippedChoices() {
  const choices = [];
  for (const map of mapsJson.maps) {
    for (const chunk of map.functions.chunks) {
      let instructions;
      try {
        instructions = decodeFunctionChunk(hexToBytes(chunk.hex));
      } catch {
        continue;
      }
      instructions.forEach((ins, index) => {
        if (ins.opcode === 50 || ins.opcode === 51) {
          choices.push({ mapId: map.id, func: chunk.id, offset: ins.offset, index });
        }
      });
    }
  }
  return choices;
}

test('Approved ROP1-B252 (S09-02): all 31 shipped choices drain like a # at their first wait', () => {
  const choices = shippedChoices();
  assert.equal(choices.length, 31);
  for (const choice of choices) {
    const label = `map ${choice.mapId} F${choice.func}#${choice.index} (offset ${choice.offset})`;
    const result = compareChoice(() => choiceSession(choice));
    assert.deepEqual(result.phase0.end, result.control.end, `${label}: phase-0 # end state`);
    assert.deepEqual(result.yield.end, result.control.end, `${label}: yield # end state`);
    // The four opcode-47 continuations are the ones this follow-up fixes:
    // their fade must be consumed in skip mode, not run to full duration.
    assert.equal(result.phase0.end.skipping, result.control.end.skipping, label);
    assert.equal(result.yield.end.skipping, result.control.end.skipping, label);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b252-op20-skip-replace.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b252-op20-skip-replace", async () => {
/**
 * Approved ROP1-B252 (S09-02): EventMgr_KeyPressed 0x379ac..0x379c0 accepts
 * '#' in the choice phase-0 frame (EventMgr_isSelectPopup 0x35554..0x35560
 * needs phase > 0) and in the one-frame opcode-20 yield (EventMgr_onFunctions
 * 0x38b2c..0x38b44), but the next EventMgr_tickEvent's opcode-20 branch
 * 0x3956c..0x395c4 calls endEvent(0) -> initTemp 0x37fbc..0x37fd0, which
 * clears _bSkipEvent before checkAndDoEvent(-1, id) starts the continuation.
 * The APK therefore drops that skip silently; the approved correction keeps
 * exactly a skip armed in those two frames across the replacement, like
 * Approved ROP1-B227. A skip that was already draining the replaced event
 * still ends with it.
 */

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function realSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions });
}

function drive(session, stop, maxSteps = 8000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (stop(snap)) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('drive budget exceeded');
}

/** Map 31's choice is reached through inspect event 3 (chunk 7 select). */
function choiceFrame() {
  const session = realSession();
  session.enterMap(31);
  drive(session, (snap) => snap.wait === null && snap.queue.length === 0);
  assert.equal(session.inspect(3), true);
  drive(session, (snap) => snap.wait === 'select');
  assert.notEqual(session.snapshot().select, null);
  return session;
}

function synthetic(funcs, conds) {
  const map = {
    id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: conds.map((hex, id) => ({ id, hex })) },
    functions: { chunks: funcs.map((hex, id) => ({ id, hex })) },
    strings: { entries: [{ id: 2, text: 'two' }, { id: 3, text: 'three' }] },
  };
  const context = {
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  };
  const session = new GameSession(context);
  session.loadMap(900);
  return session;
}

const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const entry = ast.body.map(node => node.declaration ?? node)
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'skipEntryAllows');
const skipEntry = pack => vm.runInNewContext(`(${source.slice(entry.start, entry.end)})`, {
  GAME_PACK: { id: pack }, isRoomIdle: snap => snap.wait === null && snap.queue.length === 0,
});

test('Approved ROP1-B252 (S09-02): the host admits # at choice phase 0 only, never during the 8 animation frames', () => {
  const allows = skipEntry(1);
  const snap = { wait: 'select', select: { id: 7 }, queue: [{}] };
  const choice = { id: 7, phase: 0, closed: false, detached: false };
  assert.equal(allows(snap, choice), true);
  for (const phase of [1, 2, 4, 8, 9]) assert.equal(allows(snap, { ...choice, phase }), false);
});

test('Approved ROP1-B252 (S09-02): a # in the choice phase-0 frame drains the opcode-20 continuation', () => {
  const session = choiceFrame();
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  session.setSkipEvent(true); // '#' in the phase-0 frame
  session.finishSelectResume(id); // host closes the choice at phase 0
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.snapshot().skipping, true);
  session.tick();
  const end = session.snapshot();
  assert.equal(end.skipping, false);
  assert.equal(session.wait, null);
  assert.equal(end.status, 'done');
});

test('Approved ROP1-B252 (S09-02): a # in the opcode-20 yield frame drains the continuation', () => {
  const session = choiceFrame();
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  session.finishSelectResume(id);
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.yieldTo?.op, 20);
  session.setSkipEvent(true); // '#' in the one-frame yield
  session.tick();
  const end = session.snapshot();
  assert.equal(end.skipping, false);
  assert.equal(session.wait, null);
  assert.equal(end.status, 'done');
});

test('Approved ROP1-B252 (S09-02): the kept skip ends like a # at the follow-up first wait', () => {
  const control = choiceFrame();
  const controlId = control.snapshot().select.id;
  control.beginSelectConfirm(0, controlId);
  control.finishSelectResume(controlId);
  control.tick();
  assert.equal(control.wait, 'dialogue');
  assert.equal(control.snapshot().dialogue.textId, 110);
  control.setSkipEvent(true); // '#' one frame later: the native drain
  control.tick();
  const controlEnd = control.snapshot();

  const kept = choiceFrame();
  const keptId = kept.snapshot().select.id;
  kept.beginSelectConfirm(0, keptId);
  kept.setSkipEvent(true); // same intent, accepted one frame earlier
  kept.finishSelectResume(keptId);
  kept.tick();
  const keptEnd = kept.snapshot();

  assert.equal(keptEnd.skipping, controlEnd.skipping);
  assert.equal(kept.wait, control.wait);
  assert.equal(keptEnd.status, controlEnd.status);
});

test('Approved ROP1-B252 (S09-02): without # the continuation still waits for OK', () => {
  const session = choiceFrame();
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  session.finishSelectResume(id);
  session.tick();
  assert.equal(session.snapshot().skipping, false);
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.snapshot().dialogue.textId, 110);
});

test('Approved ROP1-B252 (S09-02): a skip already draining into opcode 20 still ends with the event', () => {
  // Function 1: textbox(255,2), opcode 20 -> event 10.
  // Event 10 (function 2): textbox(255,3), delay 2.
  const session = synthetic(['', '25ff02140a', '25ff030e02'], ['01', null, null, null, null, null, null, null, null, null, '02']);
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.snapshot().dialogue.textId, 2);
  session.setSkipEvent(true); // ordinary skip, not the choice/yield window
  session.tick();
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.snapshot().skipping, true);
  session.tick();
  const snap = session.snapshot();
  assert.equal(snap.skipping, false, 'the replacement ends the draining skip');
  assert.equal(session.wait, 'dialogue');
  assert.equal(snap.dialogue.textId, 3, 'the continuation waits for OK');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b256-minigame-entry-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b256-minigame-entry-latch", async () => {
// Approved ROP1-B256 (S13-Y01): Pack 1 starts every minigame with an empty
// key latch. Native room, event and minigame share _iKeyCode (0x8bdf0):
// GameFrame_checkTouchPoint 0x3c90c stores a HUD MENU tap (-16) and
// GameFrame_KeyProcess 0x3d958..0x3d978 keeps a held direction across the OK
// motion, while the entry chain (EventMgr_tickEvent 0x395e4 ->
// MiniGame_LoadMiniGame 0x538d4 -> LoadRes 0x561d0 -> Initialize 0x55864)
// never clears it. The first MiniGame_KeyProc 0x542f0..0x54310 then consumes
// -16/-5 and MiniGame_Render's popup branch 0x5500c at 0x5505c skips the
// instruction popup; a held direction blocks the first OK (and every Break
// tap, because MainFrame_setTouchReleaseTime 0x4e0f4 only clears id 1).
// The port already starts mountMinigame with controller._pendingNativeKey
// null, so popup 0 is painted and the first OK/tap acknowledges it. This test
// pins that approved behaviour (it passes at the base too).
//
// Reachability is the shipped Break launch: map 17 function chunk 7 is
// 25 ff 09 13 00 -> opcode 0x13 (19) id 0.

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));

class SyntheticKeyEvent extends Event {
  constructor(type, init = {}) {
    super(type, { bubbles: true, cancelable: true, composed: true });
    this.key = init.key ?? '';
    this.code = init.code ?? (/^\d$/.test(this.key) ? `Digit${this.key}` : this.key);
    this.repeat = init.repeat ?? false;
    this.location = 0;
    this.ctrlKey = false;
    this.altKey = false;
    this.metaKey = false;
    this.shiftKey = false;
    this.isComposing = false;
  }
}

class SyntheticPointerEvent extends Event {
  constructor(type, init = {}) {
    super(type, { bubbles: true, cancelable: true, composed: true });
    this.pointerId = init.pointerId ?? 1;
    this.isPrimary = true;
    this.button = 0;
    this.clientX = init.clientX ?? 120;
    this.clientY = init.clientY ?? 200;
  }
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => String(n.className || '').split(' ').includes(cls));

function roomLatch(kind) {
  const latch = new NativeCursorInput();
  const key = kind === 'menu'
    ? { kind: 'menu', nativeKey: -16 }
    : { kind: 'direction', dx: 1, dy: 0, nativeKey: -4 };
  if (!latch.queueKey({ ...key })) latch.key = { ...key };
  return latch;
}

describe('Approved ROP1-B256: minigame entry starts with an empty key latch', () => {
  it('the shipped Break launch is map 17 function chunk 7 opcode 19 id 0', () => {
    const map = mapsJson.maps.find((entry) => entry.id === 17);
    assert.ok(map, 'map 17 is shipped');
    const chunk = map.functions.chunks.find((entry) => entry.id === 7);
    assert.equal(chunk.hex, '25ff091300');
    assert.equal(chunk.hex.slice(6, 8), '13', 'opcode 0x13 = minigame handoff');
    assert.equal(chunk.hex.slice(8, 10), '00', 'Break (ID0)');
  });

  for (const kind of ['menu', 'direction']) {
    it(`a room ${kind} key never latches into the minigame: popup 0 is painted, first OK and Break taps work`, async (t) => {
      const h = await miniHost(t, 0);
      const c = h.c;
      // The room's shared latch is occupied when the event hands the frame to
      // the minigame (native _iKeyCode keeps the MENU tap / held direction).
      const latch = roomLatch(kind);
      c.session.nativeCursorInput = latch;
      // Count popup glyph paints to prove the instruction box really painted.
      const baseAssets = c.minigameAssets();
      let glyphs = 0;
      c.minigameAssets = () => ({ ...baseAssets, font: { drawGlyph() { glyphs += 1; } } });

      const loading = c.mountMinigame(0);
      assert.ok(c.mg?.controller, 'the real mountMinigame installed the controller');
      assert.equal(c.mg.controller._pendingNativeKey, null,
        'a fresh minigame latch, not the room _iKeyCode');
      assert.equal(c.mg.session.snapshot().popup, 0);
      assert.equal(latch.key?.kind, kind === 'menu' ? 'menu' : 'direction',
        'the room latch itself is untouched by the entry (native clears nothing)');

      await h.release();
      await loading;
      glyphs = 0;
      const clock = { t: 100000 };
      const pump = (dt = 50) => {
        clock.t += dt;
        const cb = c.frameLoop.miniFrame;
        c.frameLoop.miniFrame = null;
        if (typeof cb === 'function') cb(clock.t);
      };
      // First complete frame after art: popup 0 is on screen.
      pump();
      assert.equal(c.mg.session.snapshot().popup, 0);
      assert.ok(glyphs > 0, 'the instruction popup text was painted on the first Render');
      assert.deepEqual(c.mg.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);

      // First OK acknowledges the popup (native KeyProc -5 arm 0x54390).
      globalThis.document.dispatchEvent(new SyntheticKeyEvent('keydown', { key: 'Enter', code: 'Enter' }));
      pump();
      globalThis.document.dispatchEvent(new SyntheticKeyEvent('keyup', { key: 'Enter', code: 'Enter' }));
      assert.equal(c.mg.session.snapshot().popup, -1, 'the first OK closes the painted popup');
      assert.deepEqual(c.mg.session.snapshot().counters, [0, 0, 0, 0, 0, 0],
        'the acknowledge is not a hit');

      // Break taps work immediately: tap the first wall's native center.
      const canvas = c.mg.view.currentCanvas();
      canvas.dispatchEvent(new SyntheticPointerEvent('pointerdown', { clientX: 90, clientY: 151 }));
      pump();
      canvas.dispatchEvent(new SyntheticPointerEvent('pointerup', { clientX: 90, clientY: 151 }));
      assert.deepEqual(c.mg.session.snapshot().counters, [1, 0, 0, 0, 0, 0],
        'the first tap after entry hits wall 1');
    });
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b257-break-burst-origin.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b257-break-burst-origin", async () => {
// Approved ROP1-B257 (S13-Y02): the Break chip burst belongs to the wall that
// was struck. Native MiniGame_KeyProc 0x54980/0x54ce0 only sets Break[0]=1
// (0x54d04), and MiniGame_Render 0x55730 reads Break[1] (the cursor cell) at
// draw time, so the APK moves the burst when the cursor moves during its three
// frames. Pack 1 anchors the burst on the struck cell; a hit on another wall
// while it runs moves only its anchor there and keeps its frame counter
// (S13-03); the hammer keeps following the cursor.
// These tests drive the mounted view's real hit queue + paintWall path.

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const wallEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_00');
const hammerEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_01');

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.type = '';
    this._html = '';
  }
  set innerHTML(v) {
    this._html = String(v);
    for (const c of this.children) c._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html; }
  append(...nodes) {
    for (const n of nodes) {
      n._parent = this;
      this.children.push(n);
    }
  }
  contains(node) {
    if (node === this) return true;
    return (this.children || []).some((c) => c === node || (typeof c.contains === 'function' && c.contains(node)));
  }
  focus() {
    if (globalThis.document) globalThis.document.activeElement = this;
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else sig.addEventListener('abort', () => {
        const i = this._listeners.indexOf(rec);
        if (i >= 0) this._listeners.splice(i, 1);
      }, { once: true });
    }
  }
  dispatchEvent(ev) {
    if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
    if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
    ev.target = this;
    let node = this;
    while (node) {
      for (const l of [...node._listeners]) {
        if (l.type === ev.type) l.fn.call(node, ev);
      }
      if (ev.bubbles === false) break;
      node = node._parent;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true });
  }
}

class CanvasEl extends El {
  constructor() {
    super('canvas');
    this.calls = [];
    this._ctx = null;
    this._w = 0;
    this._h = 0;
  }
  get width() { return this._w; }
  set width(v) { this._w = v; }
  get height() { return this._h; }
  set height(v) { this._h = v; }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (!this._ctx) {
      const canvas = this;
      this._ctx = {
        imageSmoothingEnabled: true,
        canvas,
        drawImage(...args) { canvas.calls.push(['drawImage', ...args]); },
        fillRect(...args) { canvas.calls.push(['fillRect', canvas._ctx.fillStyle, ...args]); },
        clearRect(...args) { canvas.calls.push(['clearRect', ...args]); },
        getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
        putImageData(...args) { canvas.calls.push(['putImageData', ...args]); },
        createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      };
      this._ctx.fillStyle = '#000';
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 240, height: this.height || 400 };
  }
}

function makeDom() {
  const pendingImages = [];
  const canvases = [];
  class FakeImage {
    set src(u) {
      this._src = u;
      const d = { w: 8, h: 8 };
      this.naturalWidth = d.w;
      this.naturalHeight = d.h;
      this.width = d.w;
      this.height = d.h;
      pendingImages.push(() => { if (this.onload) this.onload(); });
    }
    get src() { return this._src; }
  }
  const document = {
    activeElement: null,
    createElement(tag) {
      if (tag === 'canvas') {
        const c = new CanvasEl();
        canvases.push(c);
        return c;
      }
      return new El(tag);
    },
  };
  return { document, window: { addEventListener() {} }, FakeImage, canvases,
    flushImages: () => { pendingImages.splice(0).forEach((j) => j()); } };
}

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let i = 0; i < 8; i += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function fixturePng(width, height) {
  const chunk = (type, bytes) => {
    const result = Buffer.alloc(bytes.length + 12);
    result.writeUInt32BE(bytes.length);
    result.write(type, 4);
    bytes.copy(result, 8);
    result.writeUInt32BE(crc32(result.subarray(4, result.length - 4)), result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 4 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}

function installDom(t) {
  const dom = makeDom();
  const prev = {
    document: globalThis.document, window: globalThis.window, Image: globalThis.Image,
    fetch: globalThis.fetch, createImageBitmap: globalThis.createImageBitmap,
  };
  globalThis.document = dom.document;
  globalThis.window = dom.window;
  globalThis.Image = dom.FakeImage;
  // PNG loader (renderer.js rule): a real PNG signature/IHDR reaches the
  // fixture decoder; createImageBitmap reports the real scripted dimensions.
  const dims = new Map([['h0', [26, 45]], ['h1', [23, 45]], ['h2', [120, 146]], ['bg', [206, 206]]]);
  globalThis.fetch = async (url) => {
    const [width, height] = dims.get(url) ?? [8, 8];
    const bytes = fixturePng(width, height);
    return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  globalThis.createImageBitmap = async (blob) => {
    const bytes = Buffer.from(await blob.arrayBuffer());
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  };
  t.afterEach(() => {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Image = prev.Image;
    globalThis.fetch = prev.fetch;
    if (prev.createImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prev.createImageBitmap;
  });
  return dom;
}

function wallAssets() {
  return {
    groupChildren: (name) => {
      if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
      if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
      if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
      if (name === 'p/_IMG_G_UI') return Array.from({ length: 5 }, () => ({ url: 'hud' }));
      if (name === 'p/RMGC') return Array.from({ length: 5 }, () => ({ url: 'arrow' }));
      throw new Error(`unknown ${name}`);
    },
    sprite: (name) => {
      if (name === 's/_SPR_M_0_00') return wallEntry;
      if (name === 's/_SPR_M_0_01') return hammerEntry;
      throw new Error(`unknown ${name}`);
    },
  };
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => (n.className || '').split(' ').includes(cls));

function clock() {
  let t = 0;
  const pending = new Map();
  let next = 1;
  const scheduler = {
    requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
    cancelFrame(id) { pending.delete(id); },
  };
  return {
    scheduler,
    now: () => t,
    frames(n = 1) {
      for (let i = 0; i < n; i += 1) {
        t += 16;
        const jobs = [...pending.values()];
        pending.clear();
        for (const cb of jobs) cb(t);
      }
    },
  };
}

async function settle(dom, ck) {
  dom.flushImages();
  for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0));
  ck.frames(2);
  for (let i = 0; i < 2; i += 1) await new Promise((r) => setTimeout(r, 0));
}

async function mount(t) {
  const dom = installDom(t);
  const ck = clock();
  const container = new El('div');
  const handle = mountMiniGame(container, {
    id: 0,
    nativeKeyRender: true,
    now: ck.now,
    scheduler: ck.scheduler,
    assets: wallAssets(),
  });
  t.after(() => handle.destroy());
  const root = container.children[0];
  await settle(dom, ck);
  await handle.firstPaint;
  const wall = byClass(root, 'mg-wall')[0];
  const confirm = byClass(root, 'mg-btn').find((b) => b.textContent === '확인');
  const press = (key) => root.dispatchEvent({ type: 'keydown', key, bubbles: true });
  // popup 0 is painted first; the first OK dismisses it in one scheduled Render.
  confirm.click();
  ck.frames(1);
  assert.equal(handle.session.snapshot().popup, -1);
  const debrisDraws = () => {
    wall.calls.length = 0;
    ck.frames(1);
    return wall.calls
      .filter((c) => c[0] === 'drawImage' && c.length === 4 && /^w(?:17|18|19)$/.test(c[1]?._src))
      .map((c) => [c[1]._src, c[2], c[3]]);
  };
  const hammerDraws = () => wall.calls
    .filter((c) => c[0] === 'drawImage' && c.length === 4 && [23, 26].includes(c[1]?.width))
    .map((c) => [c[1].width, c[2], c[3]]);
  return { dom, ck, root, handle, wall, press, debrisDraws, hammerDraws };
}

const FRAME0 = [['w19', 82, 150], ['w19', 78, 158], ['w17', 97, 167]];
const FRAME1 = [['w18', 65, 164], ['w18', 97, 144], ['w19', 83, 158], ['w17', 88, 127], ['w17', 59, 184]];
const FRAME2 = [['w18', 45, 147], ['w17', 134, 130], ['w17', 103, 192], ['w17', 75, 99]];

describe('Approved ROP1-B257: Break chip burst stays on the struck wall', () => {
  it('a RIGHT cursor move during the burst does not move the chips', async (t) => {
    const h = await mount(t);
    h.press('5');
    const f0 = h.debrisDraws();
    assert.deepEqual(f0, FRAME0, 'hit on cell 0 draws burst frame 0 at (83,157)');
    h.press('ArrowRight');
    const f1 = h.debrisDraws();
    assert.equal(h.handle.session.snapshot().selected, 1, 'the cursor really moved to cell 1');
    assert.deepEqual(f1, FRAME1, 'frame 1 stays on struck cell 0 (the APK draws it at Break[1] = (147,157))');
    assert.deepEqual(h.debrisDraws(), FRAME2);
  });

  it('the hammer keeps following the moved cursor while the burst stays put', async (t) => {
    const h = await mount(t);
    h.press('5');
    h.debrisDraws();
    h.press('ArrowRight');
    h.debrisDraws();
    assert.deepEqual(h.hammerDraws(), [[26, 138, 139]],
      'hammer frame 1 at the moved cursor cell 1 origin (147,157) + (-9,-18)');
  });

  it('a hit on another wall during the burst moves its anchor, keeping its frame (S13-03)', async (t) => {
    const h = await mount(t);
    h.press('5');
    assert.deepEqual(h.debrisDraws(), FRAME0);
    h.press('ArrowRight');
    assert.deepEqual(h.debrisDraws(), FRAME1);
    // Second real hit, cell 1, while the first burst is still running.
    h.press('5');
    const continued = h.debrisDraws();
    assert.equal(h.handle.session.snapshot().counters[1], 1, 'the second hit landed on cell 1');
    assert.deepEqual(continued.map((c) => c[0]), FRAME2.map((c) => c[0]),
      'the burst continues to frame 2 (S13-03: the APK never restarts a running burst)');
    assert.deepEqual(continued.map((c) => [c[1], c[2]]), [[109, 147], [198, 130], [167, 192], [139, 99]],
      'frame 2 is drawn at struck cell 1 (147,157)');
    assert.deepEqual(h.debrisDraws(), [], 'the burst ends after its third frame');
  });

  it('a same-cell repeat hit leaves the running burst on its frame schedule', async (t) => {
    const h = await mount(t);
    h.press('5');
    assert.deepEqual(h.debrisDraws(), FRAME0);
    h.press('5');
    assert.deepEqual(h.debrisDraws(), FRAME1, 'the burst continues instead of restarting');
    assert.equal(h.handle.session.snapshot().counters[0], 2);
    assert.deepEqual(h.debrisDraws(), FRAME2);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b258-break-shake-strip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b258-break-shake-strip", async () => {
// Approved ROP1-B258 (S13-Y03): the Break wall-break shake must not leave the
// previous frame in the strip its offset uncovers. Native MiniGame_Render
// 0x54e00 copies the 240x400 cache at (Break[9],Break[10]) through
// MC_grpCopyFrameBuffer 0x5f49c without clearing, so the APK keeps old pixels
// in up to 5 edge columns/rows. Pack 1 clears that strip to native black
// (0x000000) before the shaken copy; the copy, offsets (same UM_Rand calls),
// four-frame length and every non-shake frame stay as they are.
// The test mounts the real ID0 view with the Pack-1 RGB565 presentation and
// reads the persistent raster, the same surface the shake copy lands on.

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const wallEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_00');
const hammerEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_01');

/* ---- tiny software canvas (real pixels, no browser) ---- */

const RGB = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/;

class PixCanvas {
  constructor() {
    this.tagName = 'CANVAS';
    this.nodeType = 1;
    this.className = '';
    this.style = {};
    this.textContent = '';
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.calls = [];
    this._ctx = null;
    this._w = 0;
    this._h = 0;
    this._pixels = new Uint8ClampedArray(0);
  }
  get width() { return this._w; }
  set width(v) {
    this._w = Math.max(0, Math.trunc(v) || 0);
    this._pixels = new Uint8ClampedArray(this._w * this._h * 4);
  }
  get height() { return this._h; }
  set height(v) {
    this._h = Math.max(0, Math.trunc(v) || 0);
    this._pixels = new Uint8ClampedArray(this._w * this._h * 4);
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  append(...nodes) { for (const n of nodes) { n._parent = this; this.children.push(n); } }
  addEventListener() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: this._w || 240, height: this._h || 400 }; }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (this._ctx) return this._ctx;
    const canvas = this;
    const colorOf = (style) => {
      const s = String(style);
      const m = RGB.exec(s);
      if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), 255];
      if (s === '#000' || s === '#000000') return [0, 0, 0, 255];
      return [0, 0, 0, 255];
    };
    const put = (x, y, rgba) => {
      if (x < 0 || y < 0 || x >= canvas._w || y >= canvas._h) return;
      const i = (y * canvas._w + x) * 4;
      canvas._pixels[i] = rgba[0];
      canvas._pixels[i + 1] = rgba[1];
      canvas._pixels[i + 2] = rgba[2];
      canvas._pixels[i + 3] = rgba[3];
    };
    const fill = (x, y, w, h, rgba) => {
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) put(x + col, y + row, rgba);
      }
    };
    const copy = (src, sx, sy, sw, sh, dx, dy) => {
      const source = src?._pixels;
      if (!source) {
        // Fixture image (natural size): the 206x206 map crop is grey, art is black.
        const w = src?.width ?? src?.naturalWidth ?? 0;
        const h = src?.height ?? src?.naturalHeight ?? 0;
        const solid = w === 206 && h === 206 ? [131, 133, 138, 255] : [0, 0, 0, 255];
        fill(dx, dy, sw ?? w, sh ?? h, solid);
        return;
      }
      for (let row = 0; row < sh; row += 1) {
        for (let col = 0; col < sw; col += 1) {
          const sx0 = sx + col;
          const sy0 = sy + row;
          if (sx0 < 0 || sy0 < 0 || sx0 >= (src.width || 0) || sy0 >= (src.height || 0)) continue;
          const si = (sy0 * src.width + sx0) * 4;
          if (source[si + 3] === 0) continue;
          put(dx + col, dy + row, source.subarray(si, si + 4));
        }
      }
    };
    this._ctx = {
      canvas,
      imageSmoothingEnabled: false,
      fillStyle: '#000',
      drawImage(src, ...args) {
        canvas.calls.push(['drawImage', src, ...args]);
        if (args.length === 2) {
          const w = src?.width ?? src?.naturalWidth ?? 0;
          const h = src?.height ?? src?.naturalHeight ?? 0;
          copy(src, 0, 0, w, h, args[0], args[1]);
        } else if (args.length === 8) {
          copy(src, args[0], args[1], args[2], args[3], args[4], args[5]);
        }
      },
      fillRect(x, y, w, h) {
        canvas.calls.push(['fillRect', this.fillStyle, x, y, w, h]);
        fill(x, y, w, h, colorOf(this.fillStyle));
      },
      clearRect(x, y, w, h) {
        fill(x, y, w, h, [0, 0, 0, 0]);
      },
      getImageData(x, y, w, h) {
        const data = new Uint8ClampedArray(w * h * 4);
        for (let row = 0; row < h; row += 1) {
          for (let col = 0; col < w; col += 1) {
            const si = ((y + row) * canvas._w + (x + col)) * 4;
            const di = (row * w + col) * 4;
            data[di] = canvas._pixels[si] ?? 0;
            data[di + 1] = canvas._pixels[si + 1] ?? 0;
            data[di + 2] = canvas._pixels[si + 2] ?? 0;
            data[di + 3] = canvas._pixels[si + 3] ?? 0;
          }
        }
        return { width: w, height: h, data };
      },
      putImageData(img, dx = 0, dy = 0) {
        for (let row = 0; row < img.height; row += 1) {
          for (let col = 0; col < img.width; col += 1) {
            const si = (row * img.width + col) * 4;
            put(dx + col, dy + row, img.data.subarray(si, si + 4));
          }
        }
      },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      save() {}, restore() {},
    };
    return this._ctx;
  }
}

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.type = '';
    this._html = '';
  }
  set innerHTML(v) {
    this._html = String(v);
    for (const c of this.children) c._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html; }
  append(...nodes) { for (const n of nodes) { n._parent = this; this.children.push(n); } }
  contains(node) {
    if (node === this) return true;
    return (this.children || []).some((c) => c === node || (typeof c.contains === 'function' && c.contains(node)));
  }
  focus() {}
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else sig.addEventListener('abort', () => {
        const i = this._listeners.indexOf(rec);
        if (i >= 0) this._listeners.splice(i, 1);
      }, { once: true });
    }
  }
  dispatchEvent(ev) {
    if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
    if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
    ev.target = this;
    let node = this;
    while (node) {
      for (const l of [...node._listeners]) {
        if (l.type === ev.type) l.fn.call(node, ev);
      }
      if (ev.bubbles === false) break;
      node = node._parent;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true });
  }
}

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let i = 0; i < 8; i += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function fixturePng(width, height) {
  const chunk = (type, bytes) => {
    const result = Buffer.alloc(bytes.length + 12);
    result.writeUInt32BE(bytes.length);
    result.write(type, 4);
    bytes.copy(result, 8);
    result.writeUInt32BE(crc32(result.subarray(4, result.length - 4)), result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 4 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}

function installDom(t) {
  const pendingImages = [];
  const canvases = [];
  class FakeImage {
    set src(u) {
      this._src = u;
      this.naturalWidth = 8;
      this.naturalHeight = 8;
      this.width = 8;
      this.height = 8;
      pendingImages.push(() => { if (this.onload) this.onload(); });
    }
    get src() { return this._src; }
  }
  const document = {
    activeElement: null,
    createElement(tag) {
      if (tag === 'canvas') {
        const c = new PixCanvas();
        canvases.push(c);
        return c;
      }
      return new El(tag);
    },
  };
  const prev = {
    document: globalThis.document, window: globalThis.window, Image: globalThis.Image,
    fetch: globalThis.fetch, createImageBitmap: globalThis.createImageBitmap,
  };
  globalThis.document = document;
  globalThis.window = { addEventListener() {} };
  globalThis.Image = FakeImage;
  const dims = new Map([['h0', [26, 45]], ['h1', [23, 45]], ['h2', [120, 146]], ['bg', [206, 206]]]);
  globalThis.fetch = async (url) => {
    const [width, height] = dims.get(url) ?? [8, 8];
    const bytes = fixturePng(width, height);
    return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  globalThis.createImageBitmap = async (blob) => {
    const bytes = Buffer.from(await blob.arrayBuffer());
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  };
  t.after(() => {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Image = prev.Image;
    globalThis.fetch = prev.fetch;
    if (prev.createImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prev.createImageBitmap;
  });
  return { document, canvases, flushImages: () => { pendingImages.splice(0).forEach((j) => j()); } };
}

function wallAssets() {
  return {
    groupChildren: (name) => {
      if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
      if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
      if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
      throw new Error(`unknown ${name}`);
    },
    sprite: (name) => {
      if (name === 's/_SPR_M_0_00') return wallEntry;
      if (name === 's/_SPR_M_0_01') return hammerEntry;
      throw new Error(`unknown ${name}`);
    },
  };
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => (n.className || '').split(' ').includes(cls));

function clock() {
  let t = 0;
  const pending = new Map();
  let next = 1;
  return {
    scheduler: {
      requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
      cancelFrame(id) { pending.delete(id); },
    },
    now: () => t,
    frames(n = 1) {
      for (let i = 0; i < n; i += 1) {
        t += 16;
        const jobs = [...pending.values()];
        pending.clear();
        for (const cb of jobs) cb(t);
      }
    },
  };
}

async function settle(dom) {
  dom.flushImages();
  for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0));
}

const pixelsOf = (ctx, x, y, w, h) => ctx.getImageData(x, y, w, h).data;

describe('Approved ROP1-B258: Break shake clears the uncovered edge strip', () => {
  it('a shaken frame has black uncovered columns and the shifted cache elsewhere', async (t) => {
    const dom = installDom(t);
    const ck = clock();
    const container = new El('div');
    // UM_Rand(-5,5) per axis, one pair per process pass. Native order x then y.
    const samples = [-5, 0, 0, 4, -3, 2, 0, 0];
    const handle = mountMiniGame(container, {
      id: 0,
      now: ck.now,
      scheduler: ck.scheduler,
      assets: wallAssets(),
      nativeRandom: { range(lo, hi) { assert.deepEqual([lo, hi], [-5, 5]); return samples.shift(); } },
      nativeRgb565Presentation: true,
    });
    t.after(() => handle.destroy());
    await settle(dom);
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    ck.frames(1);
    assert.equal(handle.session.snapshot().popup, -1);

    const visible = byClass(root, 'mg-wall')[0];
    const raster = native565RasterCanvas(visible);
    assert.notEqual(raster, visible, 'Pack-1 drawing lands on the persistent raster');
    const ctx = raster.getContext('2d');
    const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];

    // A non-shake frame: the HUD rule bar y=25 spans x0..239, including x=239.
    handle.session.counters[0] = 14;
    handle.controller.sync();
    assert.deepEqual(pixel(239, 25), [79, 79, 79, 255], 'rule bar reaches the right edge');
    assert.deepEqual(pixel(239, 26), [0, 0, 0, 255]);

    // 15th hit: Break[0xb]=5 (MiniGame_KeyProc 0x54d34..0x54d3c) arms the shake.
    byClass(root, 'mg-wall-grid')[0].children[0].click();
    assert.equal(handle.session.snapshot().counters[0], 15);
    // First Process pass: remaining 4, sample (-5,0); MiniGame_Render copies
    // the cache to x=-5 and the APK leaves x=235..239 untouched.
    ck.frames(1);
    for (let y = 0; y < 400; y += 47) {
      for (let x = 235; x < 240; x += 1) {
        assert.deepEqual(pixel(x, y), [0, 0, 0, 255],
          `uncovered right column (${x},${y}) is black, not the previous frame`);
      }
    }
    assert.deepEqual(pixel(234, 25), [79, 79, 79, 255], 'the shifted cache keeps the rule bar at x=234');
    assert.deepEqual(pixel(235, 26), [0, 0, 0, 255]);

    // Second pass: remaining 3, sample (0,4); the top 4 rows are uncovered.
    ck.frames(1);
    for (let y = 0; y < 4; y += 1) {
      for (const x of [0, 120, 239]) assert.deepEqual(pixel(x, y), [0, 0, 0, 255]);
    }
    assert.deepEqual(pixel(239, 29), [79, 79, 79, 255], 'cache shifted down by 4 keeps the bar at y=29');

    // Third pass: remaining 2, sample (-3,2); right 3 columns and top 2 rows.
    ck.frames(1);
    for (let y = 0; y < 400; y += 53) {
      for (let x = 237; x < 240; x += 1) assert.deepEqual(pixel(x, y), [0, 0, 0, 255]);
    }

    // Fourth pass: remaining 1, sample (0,0): no strip exists and the packet
    // must be pixel-identical to a plain repaint of the same state.
    ck.frames(1);
    assert.deepEqual(pixel(239, 25), [79, 79, 79, 255], 'a zero offset covers every pixel');
    const settled = Buffer.from(pixelsOf(ctx, 0, 0, 240, 400));
    handle.controller.sync();
    assert.equal(Buffer.compare(settled, Buffer.from(pixelsOf(ctx, 0, 0, 240, 400))), 0,
      'offset (0,0) frames and non-shake repaints stay pixel-identical');

    // Fifth pass clears the shake (remaining 0) and draws unshifted.
    ck.frames(1);
    assert.deepEqual(pixel(239, 25), [79, 79, 79, 255]);
    assert.deepEqual(pixel(0, 25), [79, 79, 79, 255]);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b263-keyword-typos.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b263-keyword-typos", async () => {
/** Approved ROP1-B263 (S11-V01, round 25): corrected keyword-page typos.
 *
 * Native: KeywordData_getDsc 0x4a840 calls CSV_getText 0x4a7a4 as
 * CSV_getText(6, id, 3, 1) — string 1 of the i/RDI6_touch row — and the
 * sole caller KeywrodDscMenu_drawText (bl at 0x4be3c) draws it verbatim.
 * The shipped rows carry six misspellings (13: 벗기가나, 27: 발견했.,
 * 52/65/67: 웬지, 73: 3층에 맡았던). The port serves the corrected words
 * for those rows only; every other character stays as shipped.
 */

const raw = JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;

const CORRECTED = new Map([
  [13, ['벗기가나', '벗기거나']],
  [27, ['발견했. 손이', '발견했다. 손이']],
  [52, ['웬지', '왠지']],
  [65, ['웬지', '왠지']],
  [67, ['웬지', '왠지']],
  [73, ['3층에 맡았던', '3층에서 맡았던']],
  // Approved ROP1-B301 (S20-02): keywords 17/49 '여러가지' -> '여러 가지'.
  [17, ['여러가지', '여러 가지']],
  [49, ['여러가지', '여러 가지']],
  // Approved ROP1-B307 (S20-V03): keyword 69 '아랫쪽' -> '아래쪽'.
  [69, ['아랫쪽', '아래쪽']],
  // Approved ROP1-B388 (S12-02) and ROP1-B390 (S12-04) whole-row pins:
  // allow only these replacements over the shipped row.
  [34, ['취침전', '취침 전']],
  [51, ['어긋난데다', '어긋난 데다']],
  [31, ['다음날', '다음 날']],
  [56, ['단독행동을', '단독 행동을']],
]);
// Keywords 38, 54, 79 page headings are pinned by the B265 test instead;
// keyword 47's rename is pinned by the B294 test (tests/rop1-s19-approved-opening-text.test.js).
const HEADING_IDS = new Set([38, 54, 79, 47]);
// Keywords 45, 48, 68 room tags are pinned by the B310 test instead
// (tests/rop1-approved-b310-keyword-room-tags.test.js); keyword 69 is in CORRECTED above.
// Keywords 6, 62 spacing is pinned by the B311 test instead
// (tests/rop1-approved-b311-keyword-spacing.test.js).
const B310_IDS = new Set([45, 48, 68]);
const B311_IDS = new Set([6, 62]);
// Keywords corrected by ROP1-B319 (8, 42), ROP1-B320 (5, 43, 74, 75),
// ROP1-B321 (0, 39) and ROP1-B318 (64) are pinned by their own tests.
const S20_IDS = new Set([0, 5, 8, 39, 42, 43, 64, 74, 75]);
// Keywords corrected by ROP1-B336 (14), ROP1-B337 (9), ROP1-B338 (1, 16, 22)
// and ROP1-B339 (66) are pinned by their own tests.
const R30_IDS = new Set([1, 9, 14, 16, 22, 66]);
// Keywords corrected by ROP1-B364 (50), ROP1-B371 (21, 30, 70)
// are pinned by their own tests.
const R34_IDS = new Set([21, 30, 50, 70]);
// Keyword 23 corrected by ROP1-B396 (S09-04, round 36): '음이라고'
// -> '[음]이라고', matching the bracketed siblings keyword 18/33.
const S09_IDS = new Set([23]);
// Keywords corrected by this branch (ROP1-B388 34, 51; ROP1-B390 31, 56)
// are whole-row checked here against the shipped row with only those
// replacements applied; the other round-36 rows (8, 45, 64, 74, 75 above)
// are pinned by their own tests. Keyword 12 (ROP1-B389) and ending 6
// (ROP1-B390) are excluded by the layout rule and stay verbatim.

test('getKeywordDsc changes only approved text in corrected keyword rows', () => {
  for (const [id, [oldWord, newWord]] of CORRECTED) {
    const before = rawDsc(id);
    const after = getKeywordDsc(catalogs, id);
    assert.ok(before.includes(oldWord), `kw${id} raw keeps typo ${oldWord}`);
    assert.ok(after.includes(newWord), `kw${id} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `kw${id} no longer serves ${oldWord}`);
    // Keyword 69 carries three approved corrections (ROP1-B307 + ROP1-B310 + ROP1-B336),
    // keyword 27 carries ROP1-B263 plus ROP1-B322 (장대같은 -> 장대 같은) and ROP1-B338 ('방안에서' -> '방 안에서'),
    // keyword 17 carries ROP1-B301 plus ROP1-B320 ('듯 하다' -> '듯하다') and ROP1-B338 ('질나쁜' -> '질 나쁜') plus ROP1-B390 ('서류뭉치에' -> '서류 뭉치에').
    let expected = before.replaceAll(oldWord, newWord);
    if (id === 69) expected = expected.replaceAll('[3층 작은방]', '[3층 회전하는방]').replaceAll('벽의 긁힌자국', '벽의 긁힌 자국').replaceAll('천정', '천장');
    if (id === 27) expected = expected.replaceAll('장대같은', '장대 같은').replaceAll('방안에서', '방 안에서');
    if (id === 17) expected = expected.replaceAll('듯 하다', '듯하다').replaceAll('질나쁜', '질 나쁜').replaceAll('서류뭉치에', '서류 뭉치에');
    if (id === 65) expected = expected.replaceAll('화이트 보드', '화이트보드');
    assert.equal(after, expected, `kw${id} differs only by the correction`);
  }
  assert.equal(getKeywordDsc(catalogs, 65).split('왠지').length - 1, 2, 'kw65 both occurrences corrected');
});

test('keyword page (createKeywordDetail) shows corrected text', () => {
  for (const id of CORRECTED.keys()) {
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    const [oldWord, newWord] = CORRECTED.get(id);
    assert.ok(detail.text.includes(newWord), `kw${id} page serves ${newWord}`);
    assert.ok(!detail.text.includes(oldWord), `kw${id} page drops ${oldWord}`);
  }
});

test('other keywords are served verbatim from the catalog', () => {
  for (let id = 0; id < 80; id++) {
    if (CORRECTED.has(id) || HEADING_IDS.has(id) || B310_IDS.has(id) || B311_IDS.has(id) || S20_IDS.has(id) || R30_IDS.has(id) || R34_IDS.has(id) || S09_IDS.has(id)) continue;
    assert.equal(getKeywordDsc(catalogs, id), rawDsc(id), `kw${id} unchanged`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b264-ending-typos.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b264-ending-typos", async () => {
/** Approved ROP1-B264 (S11-V02, round 25): corrected ending-page typos.
 *
 * Native: EndData_getDsc 0x4a804 calls CSV_getText 0x4a7a4 as
 * CSV_getText(1, id, 2, 2) — string 2 of the i/RDI1 row — and the sole
 * caller KeywrodDscMenu_drawText (bl at 0x4bed4) draws it verbatim.
 * The shipped rows 14 (위기를 해쳐 나가는) and 15 (당신의 눈에 보인
 * 마지막으로 보인 사람) carry typos. The port serves the corrected
 * wording for those rows only, through getEndingDsc and the ending-detail
 * seam; every other character stays as shipped.
 */

const raw = JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['1'].rows[id].dsc;

const CORRECTED = new Map([
  [14, ['위기를 해쳐 나가는', '위기를 헤쳐 나가는']],
  [15, ['당신의 눈에 보인 마지막으로 보인 사람은', '당신의 눈에 마지막으로 보인 사람은']],
]);

function endingsWith(...ids) {
  const bytes = [0, 0, 0];
  for (const id of ids) bytes[id >> 3] |= 1 << (id & 7);
  return bytes;
}

test('getEndingDsc serves corrected wording for endings 14 and 15', () => {
  for (const [id, [oldWord, newWord]] of CORRECTED) {
    const before = rawDsc(id);
    const after = getEndingDsc(catalogs, id);
    assert.ok(before.includes(oldWord), `ending ${id} raw keeps typo`);
    assert.ok(after.includes(newWord), `ending ${id} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `ending ${id} no longer serves the typo`);
    assert.equal(after, before.replaceAll(oldWord, newWord), `ending ${id} differs only by the correction`);
  }
});

test('ending detail (createEndingDetail) shows corrected text', () => {
  const detail14 = createEndingDetail({ id: 14, endingsBytes: endingsWith(14), catalogs });
  assert.ok(detail14.text.includes('위기를 헤쳐 나가는'), 'ending 14 detail serves corrected wording');
  assert.ok(!detail14.text.includes('해쳐 나가는'), 'ending 14 detail drops the typo');
  const detail15 = createEndingDetail({ id: 15, endingsBytes: endingsWith(15), catalogs });
  assert.ok(detail15.text.includes('당신의 눈에 마지막으로 보인 사람은'), 'ending 15 detail serves corrected wording');
  assert.ok(!detail15.text.includes('눈에 보인 마지막으로 보인'), 'ending 15 detail drops the doubled 보인');
});

test('other endings are served verbatim from the catalog', () => {
  for (let id = 0; id < 18; id++) {
    // Approved ROP1-B319 (S20-05) corrects ending 1 ('두번째');
    // ROP1-B337 + ROP1-B338 correct endings 7 ('안 된다') and 10 ('격앙', '상처 입히는');
    // ROP1-B345 (S17-V02) corrects ending 12 ('시간 낭비').
    if (CORRECTED.has(id) || id === 1 || id === 7 || id === 10 || id === 12) continue;
    assert.equal(getEndingDsc(catalogs, id), rawDsc(id), `ending ${id} unchanged`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b265-keyword-heading.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b265-keyword-heading", async () => {
/** Approved ROP1-B265 (S11-V03, round 25): keyword page headings follow list/popup names.
 *
 * Native: KeywordData_getSubject 0x4a854 returns string 0 of the
 * i/RDI6_touch row (used by KeywordMenu_drawBg, bl at 0x4ccc8, and
 * EventMgr_drawEvtPopup, bl at 0x3646c); the first segment of string 1
 * (KeywordData_getDsc 0x4a840) is the heading KeywrodDscMenu_drawText
 * (bl at 0x4be3c) draws on the keyword page. Rows 38, 54, 79 store
 * different titles in the two strings. The port heads those pages with
 * the list/popup name; the list rows, popups and page bodies stay
 * unchanged, and the second '지애의 비밀' keyword (64) is untouched.
 */

const raw = JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;
const rawSubject = (id) => raw.groups['6'].rows[id].subject;

function headingOf(dsc) {
  assert.ok(dsc.startsWith('}'), 'dsc starts with the heading marker');
  const semi = dsc.indexOf(';');
  assert.ok(semi > 1, 'dsc carries a heading segment');
  return dsc.slice(1, semi);
}

const CHANGED = new Map([
  [38, ['}움직인 작은 방;', '}움직인 작은방;']],
  [54, ['}지애의 비밀;', '}지애의 비밀?;']],
  [79, ['}퀵 세이브;', '}퀵세이브;']],
]);

test('for every keyword the page heading equals its list/popup name', () => {
  for (let id = 0; id < 80; id++) {
    assert.equal(headingOf(getKeywordDsc(catalogs, id)), getKeywordSubject(catalogs, id), `kw${id} heading follows subject`);
  }
});

test('keyword pages 38, 54, 79 head with the list/popup name', () => {
  for (const [id, [oldHeading, newHeading]] of CHANGED) {
    const before = rawDsc(id);
    const after = getKeywordDsc(catalogs, id);
    assert.ok(before.includes(oldHeading), `kw${id} raw keeps old heading`);
    assert.equal(after, before.replaceAll(oldHeading, newHeading), `kw${id} differs only by the heading`);
    assert.equal(getKeywordSubject(catalogs, id), rawSubject(id), `kw${id} subject unchanged`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(headingOf(detail.text), detail.subject, `kw${id} page heading follows subject`);
  }
});

test('the second 지애의 비밀 keyword (64) keeps its heading', () => {
  assert.equal(getKeywordSubject(catalogs, 64), '지애의 비밀');
  // Approved ROP1-B318 (S20-04) corrects the body '알콜중독' to
  // '알코올중독'; the heading still follows the subject.
  // Approved ROP1-B389 (S12-03) and ROP1-B391 (S12-V01) correct the
  // body '그만 두었을' to '그만두었을' and '오래 전에' to '오래전에'.
  assert.equal(getKeywordDsc(catalogs, 64), rawDsc(64).replaceAll('알콜중독', '알코올중독').replaceAll('그만 두었을', '그만두었을').replaceAll('오래 전에', '오래전에'));
  assert.equal(headingOf(getKeywordDsc(catalogs, 64)), '지애의 비밀');
});

test('list names and page bodies are unchanged (except approved kw42/kw64/kw14/kw69)', () => {
  for (let id = 0; id < 80; id++) {
    if (id === 42 || id === 14 || id === 69) continue;
    assert.equal(getKeywordSubject(catalogs, id), rawSubject(id), `kw${id} subject unchanged`);
  }
  // Approved ROP1-B319 (S20-05): keyword 42 serves '두 사람' in the list
  // name and the page heading together.
  assert.equal(getKeywordSubject(catalogs, 42), '두 사람의 죽음', 'kw42 subject serves 두 사람');
  assert.equal(headingOf(getKeywordDsc(catalogs, 42)), getKeywordSubject(catalogs, 42),
    'kw42 heading follows the corrected subject');
  // Approved ROP1-B336 (S11-V01): keywords 14 and 69 serve the spaced
  // subjects in the list name and the page heading together.
  assert.equal(getKeywordSubject(catalogs, 14), '낙서 뒤 단어', 'kw14 subject serves 낙서 뒤 단어');
  assert.equal(headingOf(getKeywordDsc(catalogs, 14)), getKeywordSubject(catalogs, 14),
    'kw14 heading follows the corrected subject');
  assert.equal(getKeywordSubject(catalogs, 69), '벽의 긁힌 자국', 'kw69 subject serves 벽의 긁힌 자국');
  assert.equal(headingOf(getKeywordDsc(catalogs, 69)), getKeywordSubject(catalogs, 69),
    'kw69 heading follows the corrected subject');
  for (const id of CHANGED.keys()) {
    const before = rawDsc(id);
    const after = getKeywordDsc(catalogs, id);
    assert.equal(after.slice(after.indexOf(';')), before.slice(before.indexOf(';')), `kw${id} body unchanged`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b268-title-fade.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b268-title-fade", async () => {
/**
 * Approved ROP1-B268 (S04-01, round 25): the room-title banner's floor badge
 * and left divider fade with the rest of the banner on its four fade frames.
 *
 * Native evidence (libroomofprey1.arm32):
 * - EvetMgr_drawMapTitle 0x35dd0 computes r8 = 50 on counters 3/21
 *   (0x35ea8), 150 on 4/20 (0x35ebc), 255 otherwise (0x35eb8) and calls
 *   DM_SetAlpha(r8) at 0x35ec4. The badge is drawn via GM_DrawEffect with a
 *   literal alpha 0xff from the caller's stack (0x35edc/0x35ee0) which
 *   tail-calls opaque GM_DrawImageRotateClip (0x40ad8), and the left divider
 *   (x=66) via DM_DrawLineRGB with literal RGB 0xa3 (0x35f4c..0x35f68); the
 *   right divider and room name follow r8. The port improves the badge to
 *   alpha a/255 and the native x66 divider to round(163*a/255) = 32/96.
 */

const LOGICAL_WIDTH = 240;
const LOGICAL_HEIGHT = 400;

function createRecordingCanvas() {
  const pixels = new Uint8ClampedArray(LOGICAL_WIDTH * LOGICAL_HEIGHT * 4);
  for (let p = 0; p < pixels.length; p += 4) pixels.set([30, 60, 90, 255], p);
  const draws = [];
  const fills = [];
  const ctx = {
    canvas: { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT },
    globalAlpha: 1,
    fillStyle: '#000',
    drawImage(source, x, y) {
      draws.push({ width: source.width, height: source.height, x, y, alpha: ctx.globalAlpha });
      for (let row = 0; row < source.height; row += 1) {
        for (let col = 0; col < source.width; col += 1) {
          const dx = x + col, dy = y + row;
          if (dx < 0 || dy < 0 || dx >= LOGICAL_WIDTH || dy >= LOGICAL_HEIGHT) continue;
          pixels.set([255, 255, 255, 255], (dy * LOGICAL_WIDTH + dx) * 4);
        }
      }
    },
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: ctx.fillStyle, alpha: ctx.globalAlpha });
      for (let row = Math.max(0, y); row < Math.min(LOGICAL_HEIGHT, y + h); row += 1) {
        for (let col = Math.max(0, x); col < Math.min(LOGICAL_WIDTH, x + w); col += 1) {
          pixels.set([0, 0, 0, 255], (row * LOGICAL_WIDTH + col) * 4);
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const source = ((y + row) * LOGICAL_WIDTH + x) * 4;
        data.set(pixels.subarray(source, source + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row += 1) {
        const source = row * image.width * 4;
        pixels.set(image.data.subarray(source, source + image.width * 4),
          ((y + row) * LOGICAL_WIDTH + x) * 4);
      }
    },
  };
  const canvas = { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT, getContext: () => ctx };
  return { canvas, ctx, draws, fills };
}

test('Approved ROP1-B268: native plan scales the left divider, legacy keeps 163', () => {
  assert.equal(titleBannerPlan(21, 240, 348, 3, true).decor.gray, 'rgb(32,32,32)');
  assert.equal(titleBannerPlan(3, 240, 348, 3, true).decor.gray, 'rgb(32,32,32)');
  assert.equal(titleBannerPlan(20, 240, 348, 3, true).decor.gray, 'rgb(96,96,96)');
  assert.equal(titleBannerPlan(4, 240, 348, 3, true).decor.gray, 'rgb(96,96,96)');
  assert.equal(titleBannerPlan(19, 240, 348, 3, true).decor.gray, 'rgb(163,163,163)');
  assert.equal(titleBannerPlan(10, 240, 348, 3, true).decor.gray, 'rgb(163,163,163)');
  assert.equal(titleBannerPlan(5, 240, 348, 3, true).decor.gray, 'rgb(163,163,163)');
  // Legacy policy (other packs) stays opaque 163.
  assert.equal(titleBannerPlan(21, 240, 348, 3, false).decor.gray, 'rgb(163,163,163)');
  assert.equal(titleBannerPlan(20, 240, 348, 3, false).decor.gray, 'rgb(163,163,163)');
  const src = readFileSync('src/render/renderer.js', 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B268 \(S04-01\):/);
});

test('Approved ROP1-B268: production paint fades badge alpha and left divider on fade frames', async () => {
  const cases = [
    { counter: 21, a: 50, gray: 'rgb(32,32,32)' },
    { counter: 20, a: 150, gray: 'rgb(96,96,96)' },
    { counter: 4, a: 150, gray: 'rgb(96,96,96)' },
    { counter: 3, a: 50, gray: 'rgb(32,32,32)' },
    { counter: 19, a: 255, gray: 'rgb(163,163,163)' },
    { counter: 10, a: 255, gray: 'rgb(163,163,163)' },
  ];
  for (const { counter, a, gray } of cases) {
    const view = createRecordingCanvas();
    const renderer = new Renderer(view.canvas);
    renderer.setFont({ drawLine() {} });
    const status = await renderer.render({
      screen: 'scene', map: null,
      title: { counter, nativeRgb565: true, showW: 240, showBottom: 348, floor: 3, text: 'X', badgeImage: { width: 25, height: 16 } },
    });
    assert.equal(status.status, 'painted');
    const badgeDraw = view.draws.find((d) => d.width === 25 && d.height === 16);
    assert.ok(badgeDraw, `counter ${counter}: badge draws`);
    assert.deepEqual([badgeDraw.x, badgeDraw.y], [35, 163], `counter ${counter}: badge position unchanged`);
    assert.equal(badgeDraw.alpha, a / 255, `counter ${counter}: badge alpha ${a}/255`);
    const left = view.fills.find((f) => f.x === 66 && f.y === 161 && f.w === 1);
    assert.ok(left, `counter ${counter}: left divider fills`);
    assert.equal(left.style, gray, `counter ${counter}: left divider ${gray}`);
    assert.equal(left.alpha, 1, `counter ${counter}: left divider opaque scaled grey`);
    const right = view.fills.find((f) => f.x === 77 && f.y === 172 && f.w === 1);
    assert.ok(right, `counter ${counter}: right divider fills`);
    assert.equal(right.style, `rgb(${a},${a},${a})`, `counter ${counter}: right divider unchanged`);
  }
  // Untouched fade-adjacent frames stay opaque (counters 22..5 except 21/20/4/3).
  for (const counter of [5, 6, 18]) {
    const view = createRecordingCanvas();
    const renderer = new Renderer(view.canvas);
    renderer.setFont({ drawLine() {} });
    await renderer.render({
      screen: 'scene', map: null,
      title: { counter, nativeRgb565: true, showW: 240, showBottom: 348, floor: 3, text: 'X', badgeImage: { width: 25, height: 16 } },
    });
    const badgeDraw = view.draws.find((d) => d.width === 25 && d.height === 16);
    assert.equal(badgeDraw.alpha, 1, `counter ${counter}: badge opaque`);
    const left = view.fills.find((f) => f.x === 66 && f.y === 161 && f.w === 1);
    assert.equal(left.style, 'rgb(163,163,163)', `counter ${counter}: left divider opaque`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
