#!/usr/bin/env node

// Reviewed native rules + real VM/menu/host paths. No browser or game edits.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { createRop1AuditContext, extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { checkpointContext, checkpointMemory } from './rop1-checkpoint-fast-audit.mjs';
import { verifyMapRecord } from './rop1-npc-fast-audit.mjs';
import { HOST_NAMES as RETURN_NAMES, loadMenuModules, openMenuThroughProcess } from './rop1-menu-return-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = b => createHash('sha256').update(b).digest('hex');
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const CANDIDATE_IDS = Object.freeze(['use-cursor-idx-never-armed', 'disabled-transfer-confirm-skips-entry-clear',
  'transfer-disable-latch', 'menu-host-status-banners', 'keyword-grid-touch-page2-page-local',
  'keyword-same-category-tap-reinit', 'choice-overview-body-tap-confirms', 'choice-overview-tab-hitbox-geometry',
  'keyword-enabled-scan-drops-id-80', 'minimap-button-toast-over-notebook']);
export const CANDIDATE_GROUPS = Object.freeze(CANDIDATE_IDS.map((id, index) => Object.freeze({ id,
  finding: ['P1-USE-CURSOR-MEMORY', 'P1-DISABLED-TRANSFER-CLEAR', 'P1-TRANSFER-DISABLE-LATCH', null,
    'P1-KEYWORD-TOUCH-TABLE', 'P1-KEYWORD-CATEGORY-REINIT', 'P1-CHOICE-REFERENCE-TOUCH', 'P1-CHOICE-REFERENCE-TOUCH', null, null][index],
  normal_route_proven: false,
})));
export function classifyNotebookCandidates(summary, chrome, corpus) {
  const fields = ['item_cursor_state_differences', 'disabled_transfer_tuple_differences', 'transfer_latch_differences', null,
    'keyword_touch_differences', 'keyword_category_differences', 'choice_body_differences', 'choice_tab_coordinate_differences', null, null];
  for (const key of fields.filter(Boolean)) assert.ok(Number.isInteger(summary[key]) && summary[key] >= 0, `Missing verdict evidence: ${key}`);
  return CANDIDATE_GROUPS.map((row, index) => ({ ...row,
    verdict: fields[index] ? (summary[fields[index]] > 0 ? 'CONTROLLED_LOGIC_DIFFERENCE' : 'CHECKED_CASES_MATCH')
      : index === 8 ? corpus.verdict : chrome.verdict,
    observed_differences: fields[index] ? summary[fields[index]] : null,
  }));
}
export const HOST_NAMES = Object.freeze([...new Set([...RETURN_NAMES, 'menuRecipients', 'menuTransferDisabled', 'menuUiText',
  'clearMenuDrafts', 'closeNativeMenu', 'handleMenuEffect', 'handleNativeMenuPointer', 'toggleMinimap', 'notify', 'runAction',
  'syncChrome', 'decodePacked2', 'secondarySourceIngame', 'keywordPlanContext', 'secondaryTouchAt', 'rebuildKeywordCategory',
  'openKeywordDetail', 'keywordEntryState', 'closeSecondaryDetail', 'syncNativeMenuLayer', 'resetActorAction', 'cycleItemAction', 'canLeaveToMenu',
  'runItemMenuEffectAction', 'itemMenuOwnsPoint', 'charSelOwnsPoint', 'applyMenuUseSlot',
  'secondaryRenderPoint', 'commitSecondaryRenderPoint', 'runSecondaryEffect',
  // Pack1 key1/key3 are queued on the room's NativeCursorInput owner and applied by the scheduled room Process.
  'processNativeCursorInput', 'syncNativeCursorMovementMode'])]);

function walkNotebookAst(node, visit) {
  if (!node || typeof node !== 'object' || typeof node.type !== 'string') return;
  visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key === 'range' || key === 'start' || key === 'end') continue;
    if (Array.isArray(value)) value.forEach(child => walkNotebookAst(child, visit));
    else if (value && typeof value === 'object' && typeof value.type === 'string') walkNotebookAst(value, visit);
  }
}

function notebookInitializerForSingle(text) {
  const initializers = {};
  for (const node of parse(text, { ecmaVersion: 'latest', sourceType: 'module' }).body) {
    if (node.type !== 'VariableDeclaration') continue;
    for (const d of node.declarations) if (['nativeMenu', 'MENU_ACTION_ALLOW'].includes(d.id.name)) {
      initializers[d.id.name] = text.slice(d.init.start, d.init.end);
    }
  }
  return initializers;
}

function notebookInitializerForModules(sources) {
  const initializers = {};
  for (const [index, entry] of sources.entries()) {
    const text = typeof entry === 'string' ? entry : entry?.text;
    if (typeof text !== 'string') throw new TypeError(`extractNotebookHost source[${index}] requires a string or { name, text }`);
    walkNotebookAst(parse(text, { ecmaVersion: 'latest', sourceType: 'module' }), node => {
      if (node.type === 'VariableDeclarator' && node.id?.name === 'MENU_ACTION_ALLOW' && node.init && !initializers.MENU_ACTION_ALLOW) {
        initializers.MENU_ACTION_ALLOW = text.slice(node.init.start, node.init.end);
      }
      // The former single-file host declared `let nativeMenu = createNativeMenu(...)`.
      // The modular lane creates it in session-actions.ensureNativeMenu; that
      // call is the initializer owner (local `const nativeMenu = ownerOf(...)`
      // aliases in other lanes are not initializers).
      if (node.type === 'CallExpression' && node.callee?.type === 'Identifier'
        && node.callee.name === 'createNativeMenu' && !initializers.nativeMenu) {
        initializers.nativeMenu = text.slice(node.start, node.end);
      }
    });
  }
  return initializers;
}

export function extractNotebookHost(source = readRop1HostSources()) {
  const host = extractHostFunctions(source, HOST_NAMES);
  const initializers = Array.isArray(source) ? notebookInitializerForModules(source) : notebookInitializerForSingle(source);
  assert.deepEqual(Object.keys(initializers).sort(), ['MENU_ACTION_ALLOW', 'nativeMenu']);
  return { ...host, initializers, initializer_hashes_lf: Object.fromEntries(Object.entries(initializers).map(([k, v]) => [k, sha(v.replaceAll('\r\n', '\n'))])) };
}

function textSection(bytes) {
  const base = bytes.readUInt32LE(32), stride = bytes.readUInt16LE(46), count = bytes.readUInt16LE(48);
  const stringHeader = base + stride * bytes.readUInt16LE(50), offset = bytes.readUInt32LE(stringHeader + 16);
  const strings = bytes.subarray(offset, offset + bytes.readUInt32LE(stringHeader + 20));
  for (let i = 0; i < count; i++) {
    const h = base + stride * i, p = bytes.readUInt32LE(h);
    if (strings.toString('utf8', p, strings.indexOf(0, p)) === '.text') return { va: bytes.readUInt32LE(h + 12), size: bytes.readUInt32LE(h + 20) };
  }
  throw new Error('Missing ELF .text');
}
export function readNotebookItemsContract(bytes) {
  const native = readReviewedNative(bytes), word = a => native.read(a, 4).readUInt32LE(), got = 0x766b0;
  const literal = at => { const w = word(at); assert.equal((w >>> 16) & 15, 15); assert.ok(w & 0x800000); return word(at + 8 + (w & 4095)); };
  for (const [add, ldr] of [[0x4b790, 0x4b788], [0x4b8cc, 0x4b8c0], [0x4bd04, 0x4bcfc],
    [0x2fed8, 0x2fecc], [0x4c104, 0x4c0f8], [0x4cabc, 0x4cab0]]) assert.equal(add + 8 + literal(ldr), got);
  const enableSlot = literal(0x4bd00); assert.equal(enableSlot, 0x6c8); assert.equal(word(got + enableSlot), 0x8f504);
  assert.equal(literal(0x4b8c8), enableSlot); assert.equal(literal(0x4b7c4), enableSlot);
  assert.equal(literal(0x2fed0), 0x7c8); assert.equal(word(got + 0x7c8), 0x87128);
  assert.equal(literal(0x4c1c8), 0x9b0); assert.equal(literal(0x4cae4), 0x9b0);
  for (const [at, expected] of [[0x2fee0, 0xe5820000], [0x4b920, 0xd3e03001], [0x4b924, 0xd5c53003],
    [0x4bd10, 0xe5823000], [0x51e68, 0xe0258592], [0x51e74, 0x15ca5003],
    [0x4cdc4, 0xe283300a], [0x4cdc8, 0xe5c43000], [0x3c104, 0xe3a07050], [0x3c108, 0xe3a08205],
    [0x4cee4, 0xe3a0100c], [0x4cee8, 0xe3a0200e]]) assert.equal(word(at), expected, `Reviewed ARM @${at.toString(16)}`);
  const branch = (at, target) => { const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const p of [[0x4b79c, 0x3c298], [0x4b768, 0x2fecc], [0x3c378, 0x2fecc], [0x30cd4, 0x3c2e0],
    [0x4b904, 0x3b6b4], [0x4bcbc, 0x4b8b8], [0x2f1ec, 0x4bcfc], [0x3b3a4, 0x3b3ec], [0x3b3d0, 0x4dd04],
    [0x3b400, 0x51c64], [0x3b40c, 0x3a914], [0x4c1ac, 0x51d30], [0x4c160, 0x4c1bc], [0x4cb10, 0x4cdc4],
    [0x4cdd0, 0x4ca14], [0x4ca44, 0x5152c], [0x5153c, 0x51508], [0x4ca54, 0x51788],
    [0x4cea8, 0x4c0f4], [0x4ceb8, 0x4caac], [0x3c144, 0x4a918], [0x4a8ec, 0x4a744], [0x3da08, 0x56504],
    [0x4bde4, 0x3b7dc], [0x3b7f4, 0x3b630]]) branch(...p);
  const text = textSection(bytes), directReferences = {}, enableLiterals = [];
  for (const target of [0x4bcfc, 0x4b8b8, 0x4bc80, 0x4a918]) directReferences[target] = [];
  for (let at = text.va; at < text.va + text.size; at += 4) {
    const w = word(at); if (w === enableSlot) enableLiterals.push(at);
    if (((w >>> 25) & 7) !== 5) continue;
    const target = (at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0;
    if (Object.hasOwn(directReferences, target)) directReferences[target].push(at);
  }
  assert.deepEqual(directReferences[0x4bcfc], [0x2f1ec]); assert.deepEqual(directReferences[0x4b8b8], [0x4bcbc]);
  assert.deepEqual(enableLiterals, [0x4ad14, 0x4b3f8, 0x4b448, 0x4b5d0, 0x4b748, 0x4b828, 0x4b934, 0x4bc78, 0x4bd1c]);
  const spans = [[0x2fecc, 124], [0x2fdcc, 88], [0x30c84, 120], [0x3c298, 256], [0x4b750, 220],
    [0x4b8b8, 132], [0x4bc80, 160], [0x3b6b4, 196], [0x4b3bc, 116], [0x4b428, 36],
    [0x4b44c, 396], [0x4b67c, 208], [0x4acc4, 84], [0x4bb58, 40], [0x4bc2c, 20], [0x2f1b0, 92],
    [0x3b388, 216], [0x3a884, 216], [0x4dd04, 144], [0x4db1c, 92], [0x4c0f4, 264],
    [0x51d30, 364], [0x51788, 164], [0x4ca14, 268], [0x4cbe0, 108], [0x4cdc4, 28],
    [0x4ce84, 116], [0x51508, 64], [0x4c024, 88], [0x3c0ec, 228], [0x4a744, 88], [0x4a8e0, 72], [0x3da00, 24],
    [0x4bdd0, 28], [0x3b7dc, 28], [0x3b0a8, 104]];
  return { native, directReferences, enableLiterals, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

export function nativeUseState(items, state, action, slot = 0) {
  assert.ok(items.length >= 1 && items.length <= 15 && items.every(n => Number.isInteger(n) && n >= 0 && n < 100));
  assert.ok([0, 1].includes(state.cursorType), 'Foot cursor path requires a separate oracle');
  const out = plain(state);
  if (action === 'use') { assert.ok(slot >= 0 && slot < items.length); out.useData = [items[slot], slot, 0]; out.useCursorIdx = items[slot]; out.cursorType = 1; }
  else if (action === 'reset') { const n = out.useCursorIdx === -1 ? 1 : 2; out.useData[2] = -1; out.cursorType = (out.cursorType - 1 + n) % n; }
  else if (action === 'cycle') {
    if (!(out.useCursorIdx !== -1 && out.cursorType === 0 && out.useData[0] !== -1)) {
      const next = out.useData[1] + 1 >= items.length ? 0 : out.useData[1] + 1;
      out.useData[0] = items[next]; out.useData[1] = next; if (items.length !== 1) out.useData[2] = -1;
      out.useCursorIdx = items[next];
    }
    out.cursorType = 1;
  } else throw new Error('Unknown native item action');
  return out;
}
export function nativeTransferLatch(previous, states) {
  assert.ok(previous === 0 || previous === -2); assert.ok(states.length === 25 && states.every(v => [0, 1, 2, 3].includes(v)));
  return states.filter(v => v === 1).length <= 0 ? -2 : previous;
}
const inside = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
/**
 * Approved Pack-1 touch corrections for this surface, declared once here
 * (owner decision 2026-10-28, touch-zone sweep 2026-11-12). The native
 * oracle below stays exactly as the APK behaves; these rectangles are the
 * approved additions/growth the production port applies on top:
 * - ROP1-B211 (S05-T04): painted category arrows drawArrow(3,83,121) =>
 *   x83..89 y119..123 and drawArrow(4,161,121) => x157..163 y119..123,
 *   wired to previous/next category.
 * - ROP1-B212 (S05-T05): state-2 NEW badge p/RMGC 17x7 at (cellX-2,cellY+8)
 *   unions the cell to x cellX-2..cellX+14, y cellY..cellY+14.
 * - ROP1-B219 (S05-T12): selected p/RMGM[1] 9x9 mark at the cell origin
 *   (anchor 0x12) unions the active grid cell to x cellX-4..cellX+11,
 *   y cellY-4..cellY+13 (selected NEW: 19x19 from cellX-4,cellY-4).
 * - ROP1-B214 (S05-T07): painted keyword page bar (drawScrollBar 0x3aab8 at
 *   175,138,42) is wired exactly as drawn: up arrow (175,135,5,7), track
 *   (176,145,3,42) and down arrow (175,191,5,7). The 35px native halves and
 *   every blank pixel around the art stay inert.
 * A comparison difference that falls inside one of these rectangles is an
 * approved difference, never an oracle change.
 */
export const APPROVED_KEYWORD_TOUCH_DIFFERENCES = Object.freeze([
  Object.freeze({ id: 'ROP1-B211', x: 83, y: 119, w: 7, h: 5 }),
  Object.freeze({ id: 'ROP1-B211', x: 157, y: 119, w: 7, h: 5 }),
  Object.freeze({ id: 'ROP1-B214', x: 175, y: 135, w: 5, h: 7 }),
  Object.freeze({ id: 'ROP1-B214', x: 176, y: 145, w: 3, h: 42 }),
  Object.freeze({ id: 'ROP1-B214', x: 175, y: 191, w: 5, h: 7 }),
]);
function keywordView(s, detailId = null) { return { selectedIndex: s.selectedIndex, page: s.page, focus: s.focus, detailId }; }
export function nativeKeywordTouch(state, x, y) {
  const { count, selectedIndex, focus } = state;
  if (!Number.isInteger(count) || count < 1 || count > 80 || selectedIndex < 0 || selectedIndex >= count || !['grid', 'category'].includes(focus)) throw new RangeError('Reviewed occupied keyword list required');
  assert.equal(state.page, Math.floor(selectedIndex / 25)); assert.equal(state.enabledIds.length, count);
  assert.ok(Number.isFinite(x) && Number.isFinite(y));
  const out = keywordView(state), page = Math.floor(selectedIndex / 25), rows = Math.ceil(Math.min(25, count - page * 25) / 5);
  // Native Table differs from ListPage: last row has all five hit zones,
  // and stores a PAGE-LOCAL cell with no start-index addition.
  for (let row = 0; row < rows; row++) for (let col = 0; col < 5; col++) {
    if (!inside(x, y, { x: 66 + col * 22, y: 138 + row * 20, w: 12, h: 14 })) continue;
    const cell = row * 5 + col;
    if (cell !== selectedIndex) return { ...out, selectedIndex: cell, page: 0 };
    if (focus === 'category') return { ...out, focus: 'grid' };
    return { ...out, detailId: state.enabledIds[cell] };
  }
  return out;
}
export function nativeChoiceOverviewTouch(tab, x, y) {
  assert.ok(tab === 1 || tab === 2);
  for (let t = 0; t < 5; t++) if (inside(x, y, { x: 13, y: 95 + 22 * t, w: 15, h: 15 })) {
    if (t !== 1 && t !== 2) break;
    return { tab: t, secondary: t === tab ? (t === 1 ? 'char' : 'keyword') : null };
  }
  return { tab, secondary: null };
}

export async function loadNotebookItemsModules(root) {
  const m = await loadMenuModules(root);
  for (const [name, path] of Object.entries({ state: 'src/platform/classic/state.js', script: 'src/platform/classic/script.js',
    catalogModule: 'src/resources/catalogs.js', cursor: 'src/packs/rop1/presentation/render/native-cursor.js', menuRender: 'src/packs/rop1/presentation/render/native-menu.js', minimap: 'src/platform/classic/minimap.js', secondaryRender: 'src/packs/rop1/presentation/render/native-secondary-menu.js' })) m[name] = await import(pathToFileURL(resolve(root, path)).href);
  const json = name => JSON.parse(readFileSync(resolve(root, `public/assets/${name}.json`), 'utf8'));
  m.catalogJson = json('catalogs'); m.catalogs = m.catalogModule.loadCatalogs(m.catalogJson); m.mapsJson = json('maps'); m.rawManifest = json('manifest');
  m.dom = extractHostFunctions(readFileSync(resolve(root, 'tests/native-network-menu.test.js'), 'utf8'), ['stubDoc']);
  m.hostModules = await loadRop1AuditHostModules(root);
  return m;
}
function createNotebookDom() {
  const makeEl = (tag) => {
    const listeners = {};
    const el = {
      tag, children: [], attrs: {}, textContent: '', style: {}, tabIndex: -1,
      append(child) { this.children.push(child); child.parentNode = this; return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(type, fn) {
        listeners[type] = type === 'click'
          ? (ev) => fn({ preventDefault() {}, stopPropagation() {}, ...(ev ?? {}) })
          : fn;
      },
      removeEventListener(type) { delete listeners[type]; },
      click() { listeners.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i < 0) throw new Error('no child');
        this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  return { doc: { createElement: makeEl, activeElement: null }, root,
    buttons() { const out = []; const walk = (el) => { if (el && el.tag === 'button') out.push(el); for (const child of el.children ?? []) walk(child); }; walk(root); return out; } };
}

function notebookDecodePacked2(packed, length) {
  const out = new Array(length).fill(0);
  for (let id = 0; id < length; id += 1) {
    const raw = Array.isArray(packed) ? packed[id >> 2] : undefined;
    const byte = Number.isInteger(raw) ? raw & 0xff : 0;
    out[id] = (byte >>> (6 - 2 * (id & 3))) & 3;
  }
  return out;
}

export function makeNotebookItemsHost(host, m, { inspect = false, choice = false, patchPolicy = null } = {}) {
  const { core, secondary: menus, nativeMenu: outer, profile: profiles, actions, choice: choiceModule, saves } = m;
  const dom = createNotebookDom(), noop = () => {}, storage = checkpointMemory(), events = [];
  const session = new core.GameSession(checkpointContext());
  session.enterMap(110); session.drainEffects();
  const profile = profiles.storeProfile(storage, { format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 0, 0], endings: [0, 0, 0] });
  storage.writes.length = 0;
  let now = 1000000;
  const statusEl = dom.doc.createElement('p'), liveEl = dom.doc.createElement('p');
  const buttons = Object.fromEntries(['startBtn', 'newcycleBtn', 'titleBtn', 'nextBtn', 'soundBtn', 'fullBtn', 'pauseBtn',
    'bagBtn', 'charsBtn', 'keywordsBtn', 'quicksaveBtn', 'minimapBtn'].map(name => [name, dom.doc.createElement('button')]));
  const c = createRop1AuditContext({
    doc: dom.doc, session, GAME_PACK: { id: 1, audio: null }, gate: { issue: () => 1, isCurrent: n => n === 1 },
    request: 1, screen: 'game', secondary: null, titleMenu: { state: { view: 'main' } },
    patchPolicy: patchPolicy ?? host?.patchPolicy ?? null,
    search: inspect ? '?inspect=1' : '',
    runtime: { search: inspect ? '?inspect=1' : '' },
    ...menus, ...profiles, ...actions, ...choiceModule, ...saves,
    profile, storage, catalogs: m.catalogs, maps: session.mapsById, sprites: new Map(), resolveSceneLayout: actions.resolveSceneLayout,
    timerRun: { running: true, endsAt: now + 60000, remainingMs: 60000, minutes: 1 },
    gameTickMs: 55, GAME_TICK_MS: 55, lastTick: 0, textRevealMode: 'basic',
    muted: false, bgmEnabled: true, sfxEnabled: true, playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null,
    mg: null, halt: false, paused: false, quitSaveGen: 0, saveProbe: false,
    pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null, choiceOwner: null,
    nativeCursorOwner: null, pendingNativeQuickSave: null, pendingNativeTitleReturn: null,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null, quickSaveState: null,
    retainedNativePlaytimePaused: false, pendingCheckpointPlaytimeResume: null,
    lastSnap: null, lastPanelSig: null, OPTION_FPS_PERIODS: [166, 100, 71, 55, 45],
    lastMapId: session.mapId, lastDialogueKey: null, pageIndex: 0, revealShown: 0, pagesCache: { key: null, pages: [] },
    INSPECT: inspect, terminalOccurrence: 0, noticeSeq: 0, playtimeMs: 0, lastPlaytimeTick: 0, lastMenuTick: 0,
    menuRepaintWanted: null, armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    menuAcquireQueue: [], menuAcquireGen: 0, pendingActions: [],
    dom: { ...buttons, status: statusEl, live: liveEl, frameWrap: dom.root, panels: dom.root },
    renderer: { invalidate: noop }, Date: { now: () => now }, performance: { now: () => now },
    ports: { paintOwner: { busy: () => false } },
    api: {
      hasTypedTerminalPending: () => false, terminalOwnsCanvas: () => false, retireAcquireMount: noop,
      syncPanels: noop, focusCanvas: noop, syncFrameErrorOwnership: noop, timerStatusText: () => null,
      mapTitleText: () => null, ensureNativeMenuLayer: () => dom.root, syncPlacedBank: noop,
      setMenuAcquireQueue: items => { c.menuAcquireQueue = plain(items); },
      renderGame: () => { c.lastSnap = c.session.snapshot(); },
      requestMenuPaint: () => { if (c.secondary?.renderPoint) c.commitSecondaryRenderPoint?.(c.secondaryRenderPoint?.()); },
      quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
      ensureTrack: noop, playEffectSound: noop, reportError: e => { throw e; }, pauseWithBoundary: e => { throw e; },
      OpeningHaltError: class extends Error {}, GameHaltError: m.core.GameHaltError ?? class extends Error {},
    },
  }, m.hostModules ?? null);
  // Record every drained effect batch exactly as the Process boundary receives
  // it, then forward to the shipped dispatcher.
  const forwardProcessEffects = c.api.processEffects;
  c.api.processEffects = (effects, token) => {
    events.push({ type: 'process-effects', effects: plain(effects) });
    return forwardProcessEffects(effects, token);
  };
  // The lane's ensureNativeMenu installs the real notebook owner (snapshot/
  // catalogs/transfer callbacks). Keep that object on the flat name the audit
  // reads; menus-secondary resolves it through c.api.nativeMenu().
  const nativeMenu = c.api.nativeMenu?.() ?? outer.createNativeMenu();
  Object.defineProperty(c, 'nativeMenu', { configurable: true, enumerable: true, writable: true, value: nativeMenu });
  for (const [name, button] of Object.entries(buttons)) { c[name] = button; c.dom[name] = button; }
  c.statusEl = statusEl; c.liveEl = liveEl; c.document = dom.doc; c.MENU_CADENCE_MS = 50;
  c.decodePacked2 = notebookDecodePacked2;
  const liveSession = () => c.state.session.session ?? session;
  c.menuRecipients = () => { try { return actions.unlockedCharacters(liveSession().snapshot(), m.catalogs); } catch { return []; } };
  c.menuTransferDisabled = () => (liveSession()?.gamePack?.id === 1 && nativeMenu.isTransferLatched?.() === true)
    || c.menuRecipients().length === 0;
  c.keywordPlanContext = () => ({ keywordStates: notebookDecodePacked2(liveSession()?.snapshot()?.switches?.keywords, 80),
    catalogs: m.catalogs, packId: 1 });
  if (choice) {
    const map = { id: 900, imageId: 0, doors: [], sprites: [], zones: [], conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '330708090304' }] },
      strings: { entries: [{ id: 7, text: '질문' }, { id: 8, text: '예' }, { id: 9, text: '아니오' }] } };
    c.session = new m.core.GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } } });
    c.session.loadMap(900); assert.equal(c.session.snapshot().wait, 'select');
    // Explicit owner-identity seam; choice rendering/animation was audited separately.
    c.syncChoiceOwner = () => ({ session: c.session, id: c.session.snapshot().select.id });
    m.state.setSwitchChar(c.session.game, 0, 1);
  }
  c.lastSnap = c.session.snapshot();
  c.syncChrome();
  return { ctx: c, session: c.session, dom, events,
    process: () => { now += c.gameTickMs; c.api.gameStep(c.state.session.request); } };
}
const useView = session => plain({ useData: session.game.useData, useCursorIdx: session.game.useCursorIdx, cursorType: session.game.cursorType });
function fillItems(h, m, items) { for (const id of items) m.state.insertItem(h.session.game, id); }
function openBagPopup(h, slot = 0) {
  const c = h.ctx; assert.equal(openMenuThroughProcess(h, 0), true); c.handleMenuEffect(c.nativeMenu.confirm());
  assert.equal(c.nativeMenu.snapshot().leaf, true); c.nativeMenu.setBagSel(slot); c.handleMenuEffect(c.nativeMenu.confirm());
  assert.equal(c.nativeMenu.snapshot().popupOpen, true);
}
function confirmPopup(h, index) {
  const c = h.ctx; let out = c.nativeMenu.touchPopup(index); c.handleMenuEffect(out);
  if (out.effect === 'select-popup') { out = c.nativeMenu.confirm(); c.handleMenuEffect(out); }
  return out.effect;
}
export function replayItemCursor(host, m) {
  const rows = [];
  for (let count = 1; count <= 4; count++) for (let slot = 0; slot < count; slot++) {
    const h = makeNotebookItemsHost(host, m), items = [13, 14, 15, 16].slice(0, count); fillItems(h, m, items);
    let expected = useView(h.session); openBagPopup(h, slot); assert.equal(confirmPopup(h, 0), 'use');
    const stages = [];
    for (const action of ['use', 'reset', 'cycle']) {
      // Pack1 key1/key3 only queue on the room's NativeCursorInput owner (731b6076); the scheduled room
      // Process applies them. Deliver through the shipped Process, never by calling with fromProcess.
      if (action === 'reset') { h.ctx.resetActorAction(); assert.ok(h.ctx.nativeCursorOwner?.input.key, 'queued reset'); h.process(); }
      if (action === 'cycle') { h.ctx.cycleItemAction(); assert.ok(h.ctx.nativeCursorOwner?.input.key, 'queued cycle'); h.process(); }
      expected = nativeUseState(items, expected, action, slot); const actual = useView(h.session);
      stages.push({ action, expected, actual, equal: same(expected, actual), tuple_equal: same(expected.useData, actual.useData) });
    }
    rows.push({ items, slot, stages, last_status: h.ctx.statusEl.textContent });
  }
  return rows;
}
export function replayDisabledTransfer(host, m) {
  const rows = [];
  for (const armed of [false, true]) for (const charState of [0, 1, 2, 3]) {
    const h = makeNotebookItemsHost(host, m); fillItems(h, m, [13, 14]);
    // Pack1 _useData is process-global and a fresh process starts at [0,0,0] (vm.js copyNativeUseData), which is
    // not a cleared tuple. The unarmed control starts from the reset state ([-1,-1,-1], resetUseActor) so a
    // disabled confirmation that correctly leaves it alone is distinguishable from a missing entry clear.
    if (armed) { openBagPopup(h); confirmPopup(h, 0); } else h.session.game.useData = [-1, -1, -1];
    m.state.setSwitchChar(h.session.game, 0, charState); openBagPopup(h);
    const before = useView(h.session), effect = confirmPopup(h, 3), after = useView(h.session);
    const expectedTuple = charState === 1 ? [13, 0, -1] : [-1, -1, -1];
    rows.push({ armed, charState, before, effect, after, expected_tuple: expectedTuple,
      tuple_equal: same(expectedTuple, after.useData), status: h.ctx.statusEl.textContent, popup_open: h.ctx.nativeMenu.snapshot().popupOpen });
  }
  return rows;
}
export function replayTransferLatch(host, m) {
  return [[0, 1], [2, 1], [1, 0, 1], [1, 1]].map(sequence => {
    const h = makeNotebookItemsHost(host, m); fillItems(h, m, [13]); let latch = 0; const stages = [];
    for (const value of sequence) {
      m.state.setSwitchChar(h.session.game, 0, value); openBagPopup(h);
      const chars = h.ctx.decodePacked2(h.session.snapshot().switches.char, 25); latch = nativeTransferLatch(latch, chars);
      const webDisabled = h.ctx.menuTransferDisabled(), plan = m.menuRender.describeNativeMenuDraw(h.ctx.nativeMenu.snapshot(), h.session.snapshot(), m.catalogs, { transferDisabled: webDisabled });
      const label = plan.draws.find(d => d.op === 'popup-label' && d.disabled === true);
      const effect = confirmPopup(h, 3); stages.push({ charState: value, expected_disabled: latch === -2, web_disabled: webDisabled,
        gray_label_requested: Boolean(label), effect, equal: (latch === -2) === webDisabled });
      h.ctx.closeNativeMenu();
    }
    return { sequence, stages };
  });
}

function allKeywordStates(m, session) { for (let id = 0; id < 80; id++) m.state.setSwitchKeyword(session.game, id, 3); }
function keywordHost(host, m, category, selectedIndex, focus) {
  const h = makeNotebookItemsHost(host, m), c = h.ctx; allKeywordStates(m, h.session);
  assert.equal(openMenuThroughProcess(h, 2), true); c.handleMenuEffect(c.nativeMenu.confirm()); assert.equal(c.secondary.kind, 'keyword');
  for (let i = 0; i < category; i++) c.secondaryKey('right');
  c.secondaryKey('confirm'); for (let i = 0; i < selectedIndex; i++) c.secondaryKey('right');
  if (focus === 'category') c.secondaryKey('cancel');
  assert.equal(c.secondary.leaf.category, category); assert.equal(c.secondary.leaf.selectedIndex, selectedIndex); assert.equal(c.secondary.leaf.focus, focus);
  return h;
}
export function replayKeywordGrid(host, m) {
  const keywordStates = Array(80).fill(3), examples = [], hostRows = []; let comparisons = 0, differences = 0, page2Differences = 0, blankDifferences = 0;
  for (let category = 0; category < 3; category++) {
    const base = m.secondary.createKeywordMenu({ keywordStates, catalogs: m.catalogs, category });
    for (let selectedIndex = 0; selectedIndex < base.count; selectedIndex++) for (const focus of ['grid', 'category']) {
      const state = m.secondary.createKeywordMenu({ keywordStates, catalogs: m.catalogs, category, selectedIndex, focus });
      for (let cell = 0; cell < 25; cell++) for (const [dx, dy] of [[0, 0], [12, 14], [-1, 0], [13, 0], [0, -1], [0, 15]]) {
        const x = 66 + 22 * (cell % 5) + dx, y = 138 + 20 * Math.floor(cell / 5) + dy;
        const expected = nativeKeywordTouch(state, x, y), result = m.secondary.keywordTouch(state, x, y, { keywordStates, catalogs: m.catalogs });
        const actual = keywordView(result.state, result.effect?.type === 'open-keyword-detail' ? result.effect.id : null), equal = same(expected, actual); comparisons++;
        if (!equal) {
          differences++; if (state.page > 0) page2Differences++; if (state.page * 25 + cell >= state.count) blankDifferences++;
          if (examples.length < 16 || (state.page > 0 && !examples.some(r => r.page > 0))) examples.push({ category, count: state.count, selectedIndex, page: state.page, focus, x, y, cell, expected, actual });
        }
      }
    }
    for (const selectedIndex of [...new Set([0, Math.min(25, base.count - 1), base.count - 1])]) for (const focus of ['grid', 'category']) {
      for (const cell of [0, 1, 24]) {
        const h = keywordHost(host, m, category, selectedIndex, focus), c = h.ctx, before = plain(c.secondary.leaf);
        const x = 67 + 22 * (cell % 5), y = 139 + 20 * Math.floor(cell / 5), expected = nativeKeywordTouch(before, x, y);
        c.handleNativeMenuPointer({ x, y }); const actual = keywordView(c.secondary.leaf, c.secondary.detail?.id ?? null);
        hostRows.push({ category, selectedIndex, focus, cell, expected, actual, equal: same(expected, actual) });
      }
    }
  }
  return { comparisons, differences, page2_differences: page2Differences, blank_cell_differences: blankDifferences, examples, host_rows: hostRows };
}
export function replayKeywordCategory(host, m) {
  const rows = [];
  for (let category = 0; category < 3; category++) for (const selectedIndex of [0, 7, category === 2 ? 10 : 25]) for (const focus of ['grid', 'category']) for (const changed of [false, true]) {
    const h = keywordHost(host, m, category, selectedIndex, focus), c = h.ctx, target = changed ? (category + 1) % 3 : category;
    const before = keywordView(c.secondary.leaf); c.handleNativeMenuPointer({ x: 99 + 20 * target, y: 117 });
    const expected = { selectedIndex: 0, page: 0, focus: 'category', detailId: null }, actual = keywordView(c.secondary.leaf);
    rows.push({ kind: 'selection-reset', category, target, selectedIndex, focus, before, expected, actual, equal: same(expected, actual) });
  }
  // Real detail entry changes state2 to state3. Same-category tap must
  // rebuild the state1/state2/state3 ordered list as well as reset index.
  for (let category = 0; category < 3; category++) {
    const h = makeNotebookItemsHost(host, m), c = h.ctx;
    const ids = m.catalogJson.groups['6'].rows.filter(r => r.category === category).map(r => r.id).reverse();
    for (const id of ids) m.state.setSwitchKeyword(h.session.game, id, 2);
    openMenuThroughProcess(h, 2); c.handleMenuEffect(c.nativeMenu.confirm());
    for (let i = 0; i < category; i++) c.secondaryKey('right');
    assert.deepEqual(plain(c.secondary.leaf.enabledIds), ids);
    c.secondaryKey('confirm'); c.secondaryKey('confirm');
    assert.equal(c.secondary.detail.id, ids[0]); assert.equal(m.state.getSwitchKeyword(h.session.game, ids[0]), 3);
    c.handleNativeMenuPointer({ x: 1, y: 1 }); assert.equal(c.secondary.detail, null);
    const before = { ...keywordView(c.secondary.leaf), enabledIds: plain(c.secondary.leaf.enabledIds) };
    c.handleNativeMenuPointer({ x: 99 + category * 20, y: 117 });
    const expected = { selectedIndex: 0, page: 0, focus: 'category', detailId: null, enabledIds: [...ids.slice(1), ids[0]] };
    const actual = { ...keywordView(c.secondary.leaf), enabledIds: plain(c.secondary.leaf.enabledIds) };
    rows.push({ kind: 'read-mark-list-rebuild', category, read_id: ids[0], before, expected, actual, equal: same(expected, actual) });
  }
  return rows;
}
export function replayChoiceOverview(host, m) {
  const examples = [], domRows = [], bodyRows = [], ordinaryControls = []; let comparisons = 0, differences = 0;
  for (const tab of [1, 2]) {
    const h = makeNotebookItemsHost(host, m, { choice: true }), c = h.ctx; assert.equal(c.openNativeMenu(tab, { choiceRef: true }), true);
    const choiceBefore = plain(h.session.snapshot().select);
    for (let x = 0; x <= 39; x++) for (let y = 90; y <= 201; y++) {
      c.closeSecondary(); c.nativeMenu.close(false); c.nativeMenu.open(tab, { choiceRef: true });
      const expected = nativeChoiceOverviewTouch(tab, x, y); c.handleNativeMenuPointer({ x, y });
      const actual = { tab: c.nativeMenu.snapshot().tab, secondary: c.secondary?.kind ?? null }; comparisons++;
      if (!same(expected, actual)) { differences++; if (examples.length < 12) examples.push({ tab, x, y, expected, actual }); }
    }
    for (const method of ['canvas', 'dom']) {
      c.closeSecondary(); c.nativeMenu.close(false); c.nativeMenu.open(tab, { choiceRef: true });
      c.syncNativeMenuLayer();
      const buttons = h.dom.buttons(), tabs = buttons.filter(b => b.getAttribute('data-menu-action') === 'tab').map(b => ({ tab: b.getAttribute('data-tab'), style: plain(b.style), disabled: Boolean(b.disabled) }));
      if (method === 'dom') {
        const button = buttons.find(b => b.getAttribute('data-menu-action') === 'overview-confirm');
        if (button) { button.click(); domRows.push({ tab, tabs, body_style: plain(button.style) }); }
        else domRows.push({ tab, tabs, body_style: null });
      } else c.handleNativeMenuPointer({ x: 100, y: 150 });
      const expected = nativeChoiceOverviewTouch(tab, 100, 150), actual = { tab: c.nativeMenu.snapshot().tab, secondary: c.secondary?.kind ?? null };
      bodyRows.push({ tab, method, expected, actual, equal: same(expected, actual) });
    }
    assert.deepEqual(plain(h.session.snapshot().select), choiceBefore, 'Notebook inspection must retain the pending VM choice');
    const ordinary = makeNotebookItemsHost(host, m); m.state.setSwitchChar(ordinary.session.game, 0, 1);
    openMenuThroughProcess(ordinary, tab); ordinary.ctx.handleNativeMenuPointer({ x: 100, y: 150 });
    ordinaryControls.push({ tab, secondary: ordinary.ctx.secondary?.kind ?? null, equal: ordinary.ctx.secondary?.kind === (tab === 1 ? 'char' : 'keyword') });
  }
  return { comparisons, differences, examples, body_rows: bodyRows, mounted_rects: domRows, ordinary_controls: ordinaryControls };
}

export function readKeywordCorpus(root, m, { recordsRoot = resolve(root, '.analysis/records') } = {}) {
  recordsRoot = resolve(recordsRoot);
  const records = [], categories = [];
  for (const meta of [m.catalogJson.sources['6'], m.catalogJson.sources['6'].alternate]) {
    const bytes = readFileSync(resolve(recordsRoot, meta.file)); assert.equal(sha(bytes), meta.sha256); assert.equal(bytes.length, meta.size);
    assert.equal(sha(bytes), meta.name === 'i/RDI6_touch' ? '6327f44e6b7c7e62e602529cc51aa2a953befff42e2789a940095a77c027a9f5' : '2bb30d1176d1c2d399a13ff527052007c2de4fd13389b172be1ba631a19cb34b');
    let p = 0; const cats = [];
    while (p < bytes.length) { const size = bytes.readInt16LE(p); assert.ok(size >= 1 && p + size + 2 <= bytes.length); cats.push(bytes.readInt8(p + 2)); p += size + 2; }
    assert.equal(p, bytes.length); assert.equal(cats.length, 80); categories.push(cats);
    records.push({ file: meta.file, sha256: sha(bytes), size: bytes.length, rows: cats.length, category_counts: [0, 1, 2].map(c => cats.filter(v => v === c).length), row80_category_offset: p + 2, row80_file_backed: false });
  }
  assert.deepEqual(categories[0], categories[1]); assert.deepEqual(categories[0], m.catalogJson.groups['6'].rows.map(r => r.category));
  const mapRecords = [], sites = []; let chunks = 0, instructions = 0;
  for (const map of m.mapsJson.maps) {
    const matches = m.rawManifest.records.filter(r => r.name === map.path); assert.equal(matches.length, 1);
    const raw = readFileSync(resolve(root, '.analysis/rop1/analysis/records', map.path.replace('/', '_') + '.bin'));
    verifyMapRecord(raw, map, matches[0].sha256, m.script); mapRecords.push({ path: map.path, sha256: sha(raw) });
    for (const chunk of map.functions.chunks) {
      chunks++; const decoded = m.script.decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: map.id, chunkId: chunk.id }); instructions += decoded.length;
      for (const ins of decoded) if (ins.opcode === 56) sites.push({ map: map.id, chunk: chunk.id, offset: ins.offset, id: (ins.operands[0] << 24) >> 24, value: (ins.operands[1] << 24) >> 24 });
    }
  }
  const mapFingerprint = sha(mapRecords.map(r => `${r.path}:${r.sha256}`).join('\n'));
  assert.equal(mapFingerprint, 'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419', 'Re-review changed original map corpus');
  const h = makeNotebookItemsHost(m.host, m); m.state.setSwitchKeyword(h.session.game, 80, 3);
  const context = h.ctx.keywordPlanContext(), states81 = [...context.keywordStates, 0];
  const model81withZero = m.secondary.createKeywordMenu({ keywordStates: states81, catalogs: m.catalogs });
  states81[80] = 3; let enabled80Error = null;
  try { m.secondary.createKeywordMenu({ keywordStates: states81, catalogs: m.catalogs }); } catch (e) { enabled80Error = e.message; }
  return { records, keyword_records_root: recordsRoot, maps: mapRecords.length, map_record_fingerprint: mapFingerprint, chunks, instructions,
    keyword_commands: sites.length, writes80: sites.filter(s => s.id === 80), max_id: Math.max(...sites.map(s => s.id)),
    host_decoded_count: context.keywordStates.length, host_id80_present: Object.hasOwn(context.keywordStates, 80),
    model_accepts_81_zero_tail: model81withZero.count === 0, enabled80_error: enabled80Error,
    verdict: 'BOUNDARY_DIFFERENCE_NORMAL_CONTENT_LOSS_NOT_PROVEN' };
}
export function reviewedNotebookCss(css) {
  const lfSha = sha(css.replaceAll('\r\n', '\n'));
  // The first two epochs differ only by Pack5-scoped layout/font additions.
  // Reviewed 2026-10-03 against 0e4bcc35: the third adds only #rop6-shell
  // hiding and .series-select/html[data-series-select] rules; existing Pack1
  // rules are unchanged. Still pin the ENTIRE file: no arbitrary suffix or
  // later override may inherit the visual verdict.
  const reviewed = ['147c6ef3ccd6babb78cb8e88d4013ecf303877d5a4196578bd5222bd00fc374f',
    '6ebe53d1b0f87dbb64c31c425ecdf828a588182ee75f2dbf2d625a0fd598e673',
    '104daafa5782214e627088a08f891175a9186d5c4ebf8020215907769c4d74be',
    // Fourth epoch (9f16772f, reviewed 2026-10-05): only the two Pack5-scoped RoP5 @font-face URLs became
    // stylesheet-relative; the #status clip rule and the .controls/.shortcuts hiding rule are unchanged.
    '273508cfdeb2fdf44eab49678be72bf23976cf07ac441d5426a9416bf6aa2a7c'].includes(lfSha);
  const statusRule = css.match(/html:not\(\[data-inspect="1"\]\) #status\s*\{([^}]+)\}/)?.[1];
  const controlsRule = css.match(/html:not\(\[data-inspect="1"\]\) \.controls,[\s\S]*?\.shortcuts\s*\{\s*display:\s*none;?\s*\}/)?.[0];
  return { reviewed, css_sha256: sha(css), css_lf_sha256: lfSha,
    status_rule_lf_sha256: statusRule ? sha(statusRule.replaceAll('\r\n', '\n')) : null,
    controls_rule_lf_sha256: controlsRule ? sha(controlsRule.replaceAll('\r\n', '\n')) : null,
    ordinary_status_clipped_by_css: Boolean(statusRule && /clip:\s*rect\(0 0 0 0\)/.test(statusRule) && /overflow:\s*hidden/.test(statusRule)),
    ordinary_controls_hidden_by_css: Boolean(controlsRule) };
}
export function auditNotebookChrome(root, host, m) {
  const rules = reviewedNotebookCss(readFileSync(resolve(root, 'public/styles.css'), 'utf8'));
  const rows = [];
  for (const inspect of [false, true]) {
    const h = makeNotebookItemsHost(host, m, { inspect }), c = h.ctx; openMenuThroughProcess(h, 0); let toggles = 0;
    c.minimapController.toggle = () => { toggles++; }; c.toggleMinimap();
    rows.push({ inspect, button_hidden: Boolean(c.minimapBtn.hidden), button_tab_index: c.minimapBtn.tabIndex ?? null,
      status: c.statusEl.textContent, minimap_toggles: toggles });
  }
  return { ...rules,
    status_keeps_aria_live: /id="status"[^>]*aria-live="polite"/.test(readFileSync(resolve(root, 'public/index.html'), 'utf8')),
    minimap_rows: rows, verdict: rules.reviewed && rules.ordinary_status_clipped_by_css && rules.ordinary_controls_hidden_by_css && rows[0].button_hidden ? 'ORDINARY_VISIBLE_BANNER_CLAIMS_REFUTED' : 'REVIEW_REQUIRED' };
}

function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runNotebookItemsAudit(root, { measureSource = true, recordsRoot } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process; ESM source cache'); ROOTS.add(root);
  const started = performance.now(), files = [fileURLToPath(import.meta.url), ...['source-fingerprint.mjs', 'rop1-minigame-fast-audit.mjs',
    'rop1-audio-fast-audit.mjs', 'rop1-menu-return-fast-audit.mjs', 'rop1-checkpoint-fast-audit.mjs', 'rop1-npc-fast-audit.mjs'].map(f => resolve(HERE, f))];
  const hashes = files.map(f => sha(readFileSync(f))), before = measureSource ? fingerprint(root) : null;
  const proof = readNotebookItemsContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const m = await loadNotebookItemsModules(root), host = extractNotebookHost(readRop1HostSources(root)); m.host = host;
  const corpus = readKeywordCorpus(root, m, { recordsRoot }), cursor = replayItemCursor(host, m), disabled = replayDisabledTransfer(host, m), latch = replayTransferLatch(host, m);
  const grid = replayKeywordGrid(host, m), category = replayKeywordCategory(host, m), choice = replayChoiceOverview(host, m), chrome = auditNotebookChrome(root, host, m);
  const summary = { candidates_reviewed: CANDIDATE_IDS.length, item_cursor_cases: cursor.length, item_cursor_state_differences: cursor.flatMap(r => r.stages).filter(r => !r.equal).length,
    item_cursor_tuple_differences: cursor.flatMap(r => r.stages).filter(r => !r.tuple_equal).length, disabled_transfer_cases: disabled.length,
    disabled_transfer_tuple_differences: disabled.filter(r => !r.tuple_equal).length, transfer_latch_stages: latch.flatMap(r => r.stages).length,
    transfer_latch_differences: latch.flatMap(r => r.stages).filter(r => !r.equal).length, keyword_touch_comparisons: grid.comparisons, keyword_touch_differences: grid.differences,
    keyword_host_cases: grid.host_rows.length, keyword_host_differences: grid.host_rows.filter(r => !r.equal).length,
    keyword_category_cases: category.length, keyword_category_differences: category.filter(r => !r.equal).length,
    choice_tab_coordinate_cases: choice.comparisons, choice_tab_coordinate_differences: choice.differences,
    choice_body_cases: choice.body_rows.length, choice_body_differences: choice.body_rows.filter(r => !r.equal).length };
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((p, i) => sha(readFileSync(p)) === hashes[i]);
  const rawUnchanged = corpus.records.every(r => sha(readFileSync(resolve(corpus.keyword_records_root, r.file))) === r.sha256);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged && rawUnchanged);
  return { schema_version: 1, pack: 1, audit_kind: 'notebook-item-use-transfer-keyword-touch-choice-reference-chrome',
    status: !sealed || chrome.verdict === 'REVIEW_REQUIRED' ? 'INCOMPLETE' : Object.entries(summary).some(([k, v]) => k.includes('differences') && v > 0) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', candidate_ids: CANDIDATE_IDS, candidate_verdicts: classifyNotebookCandidates(summary, chrome, corpus),
    source_before: before, source_after: after, tools_unchanged: unchanged, keyword_records_unchanged: rawUnchanged,
    tool_sha256: Object.fromEntries(files.map((p, i) => [p, hashes[i]])), native_sha256: proof.native.sha256, reviewed_native: proof.reviewed,
    native_direct_branch_references: proof.directReferences, native_enable_slot_literals: proof.enableLiterals,
    host_function_lf_sha256: host.hashes_lf, host_initializer_lf_sha256: host.initializer_hashes_lf, dom_helper_lf_sha256: m.dom.hashes_lf,
    summary, corpus, cursor, disabled_transfer: disabled, transfer_latch: latch, keyword_grid: grid, keyword_category: category, choice_overview: choice, chrome,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Independent ARM rule translation, not native CPU execution, rendered APK frames or physical touch/keyboard delivery',
      'Actual app functions, nativeMenu initializer, menus, player actions and VM execute; paint/timer/audio/storage/focus and accessibility delivery use explicit doubles',
      'Controlled empty-map inventory/character/keyword banks are not normal new-game acquisition routes; native latch activation reachability and lifecycle reset are not certified',
      'Choice VM waits on a real opcode51 in an isolated room; choice owner identity is a seam, not an animation/paint recheck',
      'Keyword touch oracle stops at selection/focus/detail intent; out-of-list writes on blank last-row cells are recorded but subsequent native invalid access is not simulated',
      '26/43/11 populated category tests use all real IDs with controlled state3, not proof that every ID is simultaneously obtainable in a playthrough',
      'Keyword map command census binds all extracted map bytes, not execution of every route, opening interpreter state or every save/load bank writer',
      'ID80 lacks file-backed catalog data: no invented native category/detail or claim of a normally missing keyword',
      'Nine GOT-slot literals/direct branch references are checked; computed pointers, external native calls, memory corruption and process-wide liveness are not exhausted',
      'CSS clipping and actual button hidden state refute ordinary visible banners; diagnostic/accessibility messages are retained and no browser CSS/pixel or screen-reader execution is claimed',
      'Other Pack1 surfaces and packs2/3/4 remain unfinished; comparison counts are not bug counts or a completion percentage',
    ] };
}
async function main() {
  let root = process.cwd(), output, recordsRoot; const seen = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; if (!['--root', '--output', '--records-root'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --records-root ORIGINAL_RECORDS --output NEW.json');
    seen.add(key); if (key === '--root') root = args[++i]; else if (key === '--records-root') recordsRoot = args[++i]; else output = args[++i];
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence');
  const result = await runNotebookItemsAudit(root, { recordsRoot }), json = JSON.stringify(result, null, 2);
  if (output) writeFileSync(output, `${json}\n`, { flag: 'wx' });
  console.log(output ? JSON.stringify({ output, status: result.status, summary: result.summary, duration_ms: result.duration_ms }, null, 2) : json);
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
