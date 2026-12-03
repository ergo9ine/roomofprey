// Consolidated unit suite (7 source files): tests/unit/rop1/rop1-core-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { OpeningSession } from '../../../src/game/opening.js';
import { answerChoice, choiceOptions, clearUse, combinableWith, combineItems, cycleUseItem, disassembleItem, disassemblyFor, dismissAcquisition, findRecipe, hitTest, inspectAt, inspectItem, INVENTORY_CAPACITY, isRoomIdle, listInventory, mapSpriteName, markKeywordRead, movePlayerCursor, pickUseSlot, POPUP_CHAR, POPUP_ITEM, POPUP_KEYWORD, recipeCountForMixCode, recipeIdForMixCode, recipesForItem, resetUseActor, resolveSceneLayout, selectUseCharacter, spriteCollisionRect, transferItemTo, tryRoomEdge, unlockedCharacters, unlockedKeywords, useItemOn, useTransferredItemOn } from '../../../src/game/player-actions.js';
import { changeNextUseItem, condDefaultSw, condUnderSw, createGameState, edgeEventFor, getSwitchChar, getSwitchEvent, getSwitchKeyword, getSwitchMiniMap, getSwitchQuest, getSwitchUnder, haveItem, initUseData, insertItem, INVENTORY_MAX_SLOTS, readNpcSwitch, removeItemAll, removeItemAt, restoreState, setEdgeMap, setSwitchChar, setSwitchEvent, setSwitchKeyword, setSwitchMiniMap, setSwitchQuest, setSwitchUnder, setUseChar, setUseItemSlot, snapshotState, writeNpcSwitch } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { rop4FillRectBlendingAlpha } from '../../../src/packs/rop4/render/prim565.js';
import { rop5TransferIsAllowedPayload, rop5TransferReadAndValidate, rop5TransferWriteSave, rop5TransferZipList, rop5TransferZipReadEntry, rop5TransferZipWrite } from '../../../src/packs/rop5/core/save-archive.js';
import { rop6ArchiveExportSave, rop6ArchiveIsAllowedPayload, rop6ArchiveReadAndValidate, rop6ArchiveZipList, rop6ArchiveZipReadEntry, rop6ArchiveZipWrite } from '../../../src/packs/rop6/core/save-archive.js';
import { createBrowserHostPort, resolveAssetUrl } from '../../../src/platform/adapters/browser-host.js';
import { createCanvas2DRenderPort } from '../../../src/platform/adapters/canvas2d-render.js';
import { createRafClockPort, createRafPump } from '../../../src/platform/adapters/clock-raf.js';
import { createDecodePool } from '../../../src/platform/adapters/decode-pool.js';
import { createDiagnosticDomPort } from '../../../src/platform/adapters/diagnostic-dom.js';
import { createDomInputPort } from '../../../src/platform/adapters/dom-input.js';
import { BoundedAssetCache, PACK_MEMORY_BUDGET_BYTES, releaseDrawable, ResourceScope } from '../../../src/platform/adapters/resource-scope.js';
import { createLocalStoragePort, createMemoryStorage, isQuotaError, probeBrowserStorage } from '../../../src/platform/adapters/storage-local.js';
import { createWebAudioPort } from '../../../src/platform/adapters/web-audio.js';
import { createPackDescriptor, createPackPlugin, validatePackDescriptor, validatePackPlugin } from '../../../src/platform/contracts/pack-plugin.js';
import { createAudioPort, createClockPort, createDiagnosticPort, createHostPort, createHostPorts, createInputPort, createNoopDiagnosticPort, createOfflineServicePort, createRenderPort, createStoragePort, PORT_NAMES, validateHostPorts } from '../../../src/platform/contracts/ports.js';
import { cloudSaveCacheKey, isCloudSaveKey, packIdForSaveKey } from '../../../src/platform/contracts/save-keys.js';
import { applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { base64ToU8, base64UrlToU8, u8ToBase64, u8ToBase64Url } from '../../../src/platform/primitives/base64.js';
import { BinaryReader, bytesToHex, hexToBytes, inRect, readS16LE, readU16BE, readU16LE, readU32BE, readU32LE } from '../../../src/platform/primitives/binary.js';
import { bits1LsbGet, bits1LsbSet, bits2MsbGet, bits2MsbSet, doorIndexMod100 } from '../../../src/platform/primitives/bitbank.js';
import { isPackError, PackError, wrapPackError } from '../../../src/platform/primitives/errors.js';
import { makeFrameClock } from '../../../src/platform/primitives/frame-clock.js';
import { createLogger, LOG_LEVELS } from '../../../src/platform/primitives/logger.js';
import { decodeLzmaRaw, decompressLzmaAlone, parseLzmaAloneHeader } from '../../../src/platform/primitives/lzma.js';
import { blendTableValue565, changeHsb565, createBlendTable565, createCanvasFb565, expand565, pack565Rgb, procPixelBlending565, wordToCss565 } from '../../../src/platform/primitives/rgb565.js';
import { crc32, deflateRaw, inflateRaw, isValidArchivePath, pumpTransformStream, sha256Hex, zipList, zipReadEntry, zipWrite } from '../../../src/platform/primitives/save-archive-zip.js';
import { clampCamera, clientToLogical, computeFitBox } from '../../../src/platform/primitives/viewport.js';
import { bootPack, packEntrySpecifier, resolvePackSelection } from '../../../src/platform/shell/boot.js';
import { createDialoguePager } from '../../../src/platform/shell/dialogue-pager.js';
import { createAudioGuard, createAudioOwner, isAutoplayBlockError, mediaErrorOf, releaseAudioElement, trackKeyFor } from '../../../src/platform/shell/host-audio.js';
import { applyPackDocumentAttributes, boundaryMessage, clampTouchToFrame, createGate as __imp_0_createGate, createHostShell, eventLogicalPoint, isEditableKeyTarget, isPrimaryPointerButton, shouldSkipVisibleBlurForFocusLoss } from '../../../src/platform/shell/host-shell.js';
import { bankText, callSeam, clientPointer, jsonCap, makePublisher, validateSurfaceAdapter } from '../../../src/platform/shell/surface-contract.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { bgmKeyForSnapshot, centerLaidOutPage, createGate as __imp_1_createGate, dialogueLayout, effectImagePlacement, exactIconAdvances, faceY, KEYWORD_SUBJECTS, NAME_TEXT_LEFT, NAME_TEXT_RIGHT, NAMEBOX_FILL_ALPHA, NAMEBOX_LEFT, NAMEBOX_RIGHT, NAMEBOX_SLANT_LEFT, NAMEBOX_SLANT_RIGHT, overlayForSnapshot, POPUP_HEADING, popupNotice, portraitPlacement, PROFILE_NAMES, RENDER_ORDER, speakerInfo, STANDARD_FRAME, STANDARD_TEXT } from '../../../src/render/scene.js';
import { centerLineOffset, layoutText } from '../../../src/render/text.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { getCharacterProfile, getItemDisAsmIdx, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { classifyFreshRestartState, isUsableFreshDeleteNotice, restartFreshFromTitleMain } from '../../headless/routes.mjs';
import * as espree from 'espree';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/platform-contracts.test.js ---
await __suiteDescribe("platform-contracts", async () => {
  const createGate = __imp_0_createGate;
/**
 * Phase 2A Platform Core Contracts, Architecture Invariants, Consolidated
 * Primitives (LZMA / ZIP / RGB565 / Binary), and Adapters test suite.
 */







const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const SRC_DIR = path.join(ROOT, 'src');

function walkJs(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full, out);
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function sampleDescriptor(overrides = {}) {
  return createPackDescriptor({
    id: 5,
    slug: 'rop5',
    title: 'Room of Prey 5',
    subtitle: 'Pack 5',
    playable: true,
    logical: { width: 480, height: 800 },
    orientation: 'portrait',
    dataBase: 'assets5/',
    audioBuses: ['bgm', 'sfx'],
    storageNamespace: 'rop5.',
    capabilities: { saveTransfer: true },
    ...overrides,
  });
}

function samplePorts(desc = sampleDescriptor()) {
  const noop = () => {};
  return createHostPorts({
    host: {
      pack: desc,
      inspect: false,
      searchParams: new URLSearchParams('?game=5'),
      fetchJson: async () => ({}),
      fetchBytes: async () => new Uint8Array(0),
      lockOrientation: async () => false,
      toggleFullscreen: async () => false,
      showFrameError: noop,
      hideFrameError: noop,
      setStatusText: noop,
      setLiveDialogue: noop,
    },
    clock: {
      now: () => 0,
      requestFrame: () => 1,
      cancelFrame: noop,
      scheduleDeferred: () => noop,
    },
    input: {
      subscribe: () => noop,
      toLogical: () => null,
      flushGestures: noop,
      getFocusModality: () => 'pointer',
    },
    audio: {
      play: noop,
      stop: noop,
      setBusVolume: noop,
      setMuted: noop,
      unlock: noop,
      suspend: noop,
      resume: noop,
      snapshot: () => ({ muted: false, unlocked: false, suspended: false, bgmKey: null, ok: true }),
    },
    storage: {
      getItem: () => null,
      setItem: noop,
      removeItem: noop,
      flush: async () => {},
      isQuotaError: () => false,
    },
    render: {
      logicalWidth: desc.logical.width,
      logicalHeight: desc.logical.height,
      getPrimaryContext: () => ({}),
      createOffscreenSurface: () => ({ width: 1, height: 1, getContext2D: () => ({}), dispose: noop }),
      decodeImage: async () => ({ width: 1, height: 1, close: noop }),
      present: noop,
    },
    offline: {
      request: async () => ({ ok: true }),
      readRecords: async () => [],
      recordResult: noop,
    },
    diag: createNoopDiagnosticPort(),
  });
}

/**
 * Minimal standard LZMA raw range encoder for literal-only & EOS-terminated
 * test payloads (validates real `lc/lp/pb` decoding + unknown-size EOS).
 */
function encodeLzmaLiterals(bytes, { lc = 0, lp = 0, pb = 0, eos = false } = {}) {
  const out = [];
  let low = 0n;
  let range = 0xFFFFFFFF;
  let cacheSize = 1;
  let cache = 0;

  const shiftLow = () => {
    const lowHi = Number(low >> 32n);
    if (lowHi !== 0 || Number(low & 0xFFFFFFFFn) < 0xFF000000) {
      let temp = cache;
      do {
        out.push((temp + lowHi) & 0xFF);
        temp = 0xFF;
      } while (--cacheSize > 0);
      cache = Number((low >> 24n) & 0xFFn);
    }
    cacheSize += 1;
    low = (low & 0x00FFFFFFn) << 8n;
  };

  const encodeBit = (probs, idx, bit) => {
    const prob = probs[idx];
    const bound = (range >>> 11) * prob;
    if (bit === 0) {
      range = bound >>> 0;
      probs[idx] = prob + ((2048 - prob) >>> 5);
    } else {
      low += BigInt(bound >>> 0);
      range = (range - bound) >>> 0;
      probs[idx] = prob - (prob >>> 5);
    }
    if ((range & 0xFF000000) === 0) {
      range = (range << 8) >>> 0;
      shiftLow();
    }
  };

  const encodeDirectBits = (val, numBits) => {
    for (let i = numBits - 1; i >= 0; i -= 1) {
      range >>>= 1;
      if (((val >>> i) & 1) !== 0) {
        low += BigInt(range);
      }
      if ((range & 0xFF000000) === 0) {
        range = (range << 8) >>> 0;
        shiftLow();
      }
    }
  };

  const encodeBitTree = (probs, numBits, symbol) => {
    let m = 1;
    for (let i = numBits - 1; i >= 0; i -= 1) {
      const bit = (symbol >>> i) & 1;
      encodeBit(probs, m, bit);
      m = (m << 1) | bit;
    }
  };

  const encodeBitTreeRev = (probs, base, numBits, symbol) => {
    let m = 1;
    for (let i = 0; i < numBits; i += 1) {
      const bit = symbol & 1;
      encodeBit(probs, base + m, bit);
      m = (m << 1) | bit;
      symbol >>>= 1;
    }
  };

  const isMatch = new Uint16Array(12 << 4).fill(1024);
  const isRep = new Uint16Array(12).fill(1024);
  const posSlot = Array.from({ length: 4 }, () => new Uint16Array(1 << 6).fill(1024));
  const alignProbs = new Uint16Array(1 << 4).fill(1024);
  const lenChoice = new Uint16Array(2).fill(1024);
  const lenLow = Array.from({ length: 16 }, () => new Uint16Array(8).fill(1024));
  const litProbs = new Uint16Array(0x300 << (lc + lp)).fill(1024);

  const pbMask = (1 << pb) - 1;
  const lpMask = (1 << lp) - 1;
  let state = 0;
  let prevByte = 0;
  let pos = 0;

  for (const byte of bytes) {
    const posState = pos & pbMask;
    encodeBit(isMatch, (state << 4) + posState, 0);
    const litState = ((pos & lpMask) << lc) + (prevByte >>> (8 - lc));
    const base = litState * 0x300;
    let symbol = 1;
    for (let i = 7; i >= 0; i -= 1) {
      const bit = (byte >>> i) & 1;
      encodeBit(litProbs, base + symbol, bit);
      symbol = (symbol << 1) | bit;
    }
    state = state < 4 ? 0 : (state < 10 ? state - 3 : state - 6);
    prevByte = byte;
    pos += 1;
  }

  if (eos) {
    // Emit a match with distance = 0xFFFFFFFF (LZMA End-Of-Stream marker).
    const posState = pos & pbMask;
    encodeBit(isMatch, (state << 4) + posState, 1);
    encodeBit(isRep, state, 0);
    // Match length = 2 (lenIdx = 0).
    encodeBit(lenChoice, 0, 0);
    encodeBitTree(lenLow[posState], 3, 0);
    // Distance 0xFFFFFFFF: posSlot = 63, numDirectBits = 26 (all 1s), align = 15 (all 1s).
    encodeBitTree(posSlot[0], 6, 63);
    encodeDirectBits(0x3FFFFFF, 26);
    encodeBitTreeRev(alignProbs, 0, 4, 0xF);
  }

  for (let i = 0; i < 5; i += 1) shiftLow();
  return new Uint8Array(out);
}

function buildLzmaAloneStream(rawBody, { lc = 0, lp = 0, pb = 0, dictSize = 65536, uncompSize = -1 } = {}) {
  const header = new Uint8Array(13);
  header[0] = (pb * 5 + lp) * 9 + lc;
  header[1] = dictSize & 0xFF;
  header[2] = (dictSize >>> 8) & 0xFF;
  header[3] = (dictSize >>> 16) & 0xFF;
  header[4] = (dictSize >>> 24) & 0xFF;
  if (uncompSize < 0) {
    header.fill(0xFF, 5, 13);
  } else {
    const lo = uncompSize >>> 0;
    const hi = Math.floor(uncompSize / 0x100000000) >>> 0;
    header[5] = lo & 0xFF;
    header[6] = (lo >>> 8) & 0xFF;
    header[7] = (lo >>> 16) & 0xFF;
    header[8] = (lo >>> 24) & 0xFF;
    header[9] = hi & 0xFF;
    header[10] = (hi >>> 8) & 0xFF;
    header[11] = (hi >>> 16) & 0xFF;
    header[12] = (hi >>> 24) & 0xFF;
  }
  const combined = new Uint8Array(header.length + rawBody.length);
  combined.set(header, 0);
  combined.set(rawBody, header.length);
  return combined;
}

/* -------------------------------------------------------------------------- */
/* 1. Architecture & Static Invariants                                        */
/* -------------------------------------------------------------------------- */

test('architecture: 0 Tarjan SCC import cycles across all src/**/*.js', () => {
  const files = walkJs(SRC_DIR).map((f) => path.resolve(f)).sort();
  assert.ok(files.length > 500, `expected >500 src files, got ${files.length}`);

  const graph = new Map();
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    const ast = espree.parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
    const edges = new Set();
    for (const node of ast.body) {
      if (
        (node.type === 'ImportDeclaration'
          || node.type === 'ExportNamedDeclaration'
          || node.type === 'ExportAllDeclaration')
        && node.source?.value?.startsWith('.')
      ) {
        const target = path.resolve(path.dirname(file), node.source.value);
        if (fs.existsSync(target)) edges.add(target);
      }
    }
    graph.set(file, [...edges]);
  }

  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const cycles = [];

  const strongConnect = (v) => {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);
    for (const w of graph.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }
    if (lowlink.get(v) === indices.get(v)) {
      const comp = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1 || (graph.get(v) ?? []).includes(v)) {
        cycles.push(comp.map((c) => path.relative(ROOT, c).replace(/\\/g, '/')));
      }
    }
  };

  for (const file of files) {
    if (!indices.has(file)) strongConnect(file);
  }

  assert.deepEqual(cycles, [], `found import cycles: ${JSON.stringify(cycles)}`);
});

test('architecture: zero export * shims in platform/consolidated modules and legacy files removed', () => {
  const checkedDirs = [
    path.join(SRC_DIR, 'platform'),
    path.join(SRC_DIR, 'packs', 'rop2'),
    path.join(SRC_DIR, 'packs', 'rop3'),
    path.join(SRC_DIR, 'packs', 'rop4'),
    path.join(SRC_DIR, 'packs', 'rop5'),
    path.join(SRC_DIR, 'packs', 'rop6'),
  ];
  const starExports = [];
  for (const dir of checkedDirs) {
    for (const file of walkJs(dir)) {
      const code = fs.readFileSync(file, 'utf8');
      const ast = espree.parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
      for (const node of ast.body) {
        if (node.type === 'ExportAllDeclaration' && !node.exported) {
          starExports.push(path.relative(ROOT, file).replace(/\\/g, '/'));
        }
      }
    }
  }
  assert.deepEqual(starExports, [], 'no export * compatibility shims allowed in platform/consolidated modules');

  for (const removed of [
    'src/core/binary.js',
    'src/game/rop5/lzma.js',
    'src/render/rop5/lzma.js',
    'src/render/rop6/lzma.js',
    'src/render/rop4/ui-prim565.js',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, removed)), false, `${removed} must remain deleted`);
  }
});

test('architecture: src/platform/{primitives,contracts} are 100% browser-global-free', () => {
  const forbidden = new Set([
    'window',
    'document',
    'localStorage',
    'sessionStorage',
    'navigator',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'HTMLCanvasElement',
    'OffscreenCanvas',
    'ImageBitmap',
    'Audio',
    'Worker',
    'console',
  ]);
  const pureDirs = [
    path.join(SRC_DIR, 'platform', 'primitives'),
    path.join(SRC_DIR, 'platform', 'contracts'),
  ];
  const violations = [];
  for (const dir of pureDirs) {
    for (const file of walkJs(dir)) {
      const code = fs.readFileSync(file, 'utf8');
      const ast = espree.parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
      const visit = (node, parent) => {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'Identifier' && forbidden.has(node.name)) {
          const isPropKey = parent?.type === 'Property' && parent.key === node && !parent.computed;
          const isMemberProp = parent?.type === 'MemberExpression' && parent.property === node && !parent.computed;
          if (!isPropKey && !isMemberProp) {
            violations.push(`${path.relative(ROOT, file).replace(/\\/g, '/')}:${node.name}`);
          }
        }
        for (const key of Object.keys(node)) {
          if (key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue;
          const val = node[key];
          if (Array.isArray(val)) val.forEach((child) => visit(child, node));
          else if (val && typeof val.type === 'string') visit(val, node);
        }
      };
      visit(ast, null);
    }
  }
  assert.deepEqual(violations, [], `browser globals leaked into pure platform layer: ${violations.join(', ')}`);
});

/* -------------------------------------------------------------------------- */
/* 2. Frozen Ports, PackDescriptor, PackPlugin & Boot Kernel                  */
/* -------------------------------------------------------------------------- */

test('contracts: all 8 Frozen Ports construct, validate, freeze, and reject invalid inputs', () => {
  assert.deepEqual(PORT_NAMES, ['host', 'clock', 'input', 'audio', 'storage', 'render', 'offline', 'diag']);
  const ports = samplePorts();
  assert.equal(Object.isFrozen(ports), true);
  for (const name of PORT_NAMES) {
    assert.equal(Object.isFrozen(ports[name]), true, `${name} port must be frozen`);
  }
  assert.equal(validateHostPorts(ports), ports);

  assert.throws(() => createHostPort({ ...ports.host, inspect: 'yes' }), (e) => isPackError(e, 'PORT_INVALID'));
  assert.throws(() => createClockPort({ now: () => 0 }), (e) => isPackError(e, 'PORT_INVALID'));
  assert.throws(() => createInputPort({ subscribe: () => () => {} }), (e) => isPackError(e, 'PORT_INVALID'));
  assert.throws(() => createAudioPort({ play: () => {} }), (e) => isPackError(e, 'PORT_INVALID'));
  assert.throws(() => createStoragePort({ getItem: () => null }), (e) => isPackError(e, 'PORT_INVALID'));
  assert.throws(() => createRenderPort({ ...ports.render, logicalWidth: 0 }), (e) => isPackError(e, 'PORT_INVALID'));
  assert.throws(() => createOfflineServicePort({ request: async () => ({}) }), (e) => isPackError(e, 'PORT_INVALID'));
  assert.throws(() => createDiagnosticPort({ enabled: 'true', publish() {}, emitTrace() {} }), (e) => isPackError(e, 'PORT_INVALID'));
});

test('contracts: PackDescriptor, PackPlugin, save-keys, and lazy bootPack lifecycle', async () => {
  const desc = sampleDescriptor();
  assert.equal(Object.isFrozen(desc), true);
  assert.equal(Object.isFrozen(desc.logical), true);
  assert.equal(Object.isFrozen(desc.audioBuses), true);
  assert.equal(validatePackDescriptor(desc), desc);

  assert.throws(() => createPackDescriptor({ ...desc, id: 7, slug: 'rop7' }), (e) => isPackError(e, 'PACK_DESCRIPTOR_INVALID'));
  assert.throws(() => createPackDescriptor({ ...desc, id: 5, slug: 'rop4' }), (e) => isPackError(e, 'PACK_DESCRIPTOR_INVALID'));
  assert.throws(() => createPackDescriptor({ ...desc, audioBuses: ['bgm', 'bgm'] }), (e) => isPackError(e, 'PACK_DESCRIPTOR_INVALID'));
  assert.throws(() => createPackDescriptor({ ...desc, orientation: 'square' }), (e) => isPackError(e, 'PACK_DESCRIPTOR_INVALID'));

  assert.equal(isCloudSaveKey('roomofprey5.sfa'), true);
  assert.equal(isCloudSaveKey('roomofprey6.save'), true);
  assert.equal(isCloudSaveKey('rop6.theater.dat.v1'), true);
  assert.equal(isCloudSaveKey('roomofprey.cloud-cache.u1'), false);
  assert.equal(cloudSaveCacheKey('u1', 'main'), 'roomofprey.cloud-cache.u1.scope.main');
  assert.equal(packIdForSaveKey('roomofprey.profile'), 1);
  assert.equal(packIdForSaveKey('roomofprey5.sfa'), 5);
  assert.equal(packIdForSaveKey('rop6.theater.dat.v1'), 6);
  assert.equal(packIdForSaveKey('unknown_key'), null);

  const sel = resolvePackSelection('?game=5&inspect=1&patch=strict-original');
  assert.equal(sel.gameId, 5);
  assert.equal(sel.select, false);
  assert.equal(sel.inspect, true);
  assert.equal(sel.patchMode, 'strict-original');
  assert.equal(resolvePackSelection('?game=99').select, true);
  assert.equal(packEntrySpecifier(5), '../../packs/rop5/index.js');

  const events = [];
  let loadedCount = 0;
  let disposed = 0;
  const plugin = createPackPlugin({
    descriptor: desc,
    create(ports, options) {
      assert.equal(options.patchMode, 'strict-original');
      return {
        async boot() { events.push('boot'); },
        step() {},
        paint() {},
        handleInput() {},
        onLifecycle(kind) { events.push(`life:${kind}`); },
        getSnapshot() { return { ok: true }; },
        dispose() { disposed += 1; events.push('dispose'); },
      };
    },
  });
  validatePackPlugin(plugin);

  const docListeners = new Map();
  const winListeners = new Map();
  const doc = {
    hidden: false,
    addEventListener(type, fn) { docListeners.set(type, fn); },
    removeEventListener(type) { docListeners.delete(type); },
  };
  const win = {
    addEventListener(type, fn) { winListeners.set(type, fn); },
    removeEventListener(type) { winListeners.delete(type); },
  };

  const booted = await bootPack({
    packId: 5,
    patchMode: 'strict-original',
    loaders: {
      5: async () => { loadedCount += 1; return { default: plugin }; },
      6: async () => { throw new Error('pack 6 must not load when booting pack 5'); },
    },
    createPorts: (d) => samplePorts(d),
    win,
    doc,
  });
  assert.equal(loadedCount, 1);
  doc.hidden = true;
  docListeners.get('visibilitychange')();
  doc.hidden = false;
  docListeners.get('visibilitychange')();
  winListeners.get('resize')();
  winListeners.get('pagehide')();
  booted.dispose();
  booted.dispose();
  assert.equal(disposed, 1);
  assert.deepEqual(events, ['boot', 'life:hidden', 'life:visible', 'life:resize', 'life:hidden', 'life:pagehide', 'dispose']);

  // Failed boot triggers deterministic teardown + wraps cause in PackError.
  let failedDisposed = 0;
  const failingPlugin = createPackPlugin({
    descriptor: desc,
    create() {
      return {
        async boot() { throw new Error('boom'); },
        step() {},
        paint() {},
        handleInput() {},
        onLifecycle() {},
        getSnapshot() { return {}; },
        dispose() { failedDisposed += 1; },
      };
    },
  });
  await assert.rejects(
    () => bootPack({
      packId: 5,
      loaders: { 5: async () => failingPlugin },
      createPorts: (d) => samplePorts(d),
    }),
    (err) => isPackError(err, 'BOOT_INIT_FAILED') && err.cause?.message === 'boom',
  );
  assert.equal(failedDisposed, 1);
});

/* -------------------------------------------------------------------------- */
/* 3. ResourceScope, BoundedAssetCache, PackError & Logger                    */
/* -------------------------------------------------------------------------- */

test('resource-scope: LIFO cleanup, child propagation, drawable release, and LRU eviction', () => {
  assert.equal(PACK_MEMORY_BUDGET_BYTES.rop6, 160 * 1024 * 1024);

  const order = [];
  const root = new ResourceScope();
  const child = root.createChild();
  let bitmapClosed = 0;
  const bitmap = { width: 16, height: 16, close() { bitmapClosed += 1; } };
  const fakeCanvas = { width: 32, height: 32, getContext() { return {}; } };
  root.trackDrawable(bitmap);
  child.trackDrawable(fakeCanvas);
  root.addCleanup(() => order.push('root-1'));
  root.addCleanup(() => order.push('root-2'));
  child.addCleanup(() => order.push('child-1'));

  let listenerAborted = false;
  const target = {
    addEventListener(_type, _fn, opts) {
      opts.signal.addEventListener('abort', () => { listenerAborted = true; });
    },
  };
  root.addEventListener(target, 'click', () => {});

  root.dispose();
  root.dispose();
  assert.equal(root.disposed, true);
  assert.equal(child.disposed, true);
  assert.equal(root.signal.aborted, true);
  assert.equal(listenerAborted, true);
  assert.equal(bitmapClosed, 1);
  assert.equal(fakeCanvas.width, 0);
  assert.equal(fakeCanvas.height, 0);
  assert.deepEqual(order, ['child-1', 'root-2', 'root-1']);

  // Post-dispose registration cleans up immediately.
  let lateReleased = 0;
  root.trackDrawable({ close() { lateReleased += 1; } });
  assert.equal(lateReleased, 1);
  assert.equal(releaseDrawable(null), false);

  // BoundedAssetCache LRU + pin + auto-release.
  const evicted = [];
  const cache = new BoundedAssetCache({
    maxBytes: 200,
    maxEntries: 2,
    onEvict: (key) => evicted.push(key),
  });
  let aClosed = 0;
  let bClosed = 0;
  const a = { close() { aClosed += 1; } };
  const b = { close() { bClosed += 1; } };
  const c = { close() {} };
  cache.set('a', a, 100);
  cache.set('b', b, 100);
  // Touch 'a' so 'b' becomes LRU.
  assert.equal(cache.get('a'), a);
  cache.pin('b');
  cache.set('c', c, 100);
  // 'b' is pinned, so 'a' is evicted instead of 'b'.
  assert.deepEqual(evicted, ['a']);
  assert.equal(aClosed, 1);
  assert.equal(bClosed, 0);
  assert.equal(cache.has('b'), true);
  assert.equal(cache.bytes, 200);
  assert.equal(cache.stats().hits, 1);
  assert.equal(cache.stats().evictions, 1);
  cache.clear();
  assert.equal(bClosed, 1);
  assert.equal(cache.size, 0);
  assert.equal(cache.bytes, 0);
});

test('primitives: PackError & createLogger structured contracts', () => {
  const rootCause = new TypeError('bad arg');
  const err = new PackError('ASSET_MISSING', 'missing asset', { cause: rootCause, detail: { id: 42 } });
  assert.equal(err.name, 'PackError');
  assert.equal(err.code, 'ASSET_MISSING');
  assert.equal(err.cause, rootCause);
  assert.deepEqual(err.detail, { id: 42 });
  assert.equal(isPackError(err), true);
  assert.equal(isPackError(err, 'ASSET_MISSING'), true);
  assert.equal(isPackError(err, 'OTHER'), false);
  const wrapped = wrapPackError('WRAPPED', 'outer', err);
  assert.equal(wrapped.cause, err);

  const silentLog = createLogger('silent-test');
  assert.equal(silentLog.info('ignored without sink'), false);

  const records = [];
  let tick = 100;
  const log = createLogger('platform', {
    sink: (entry) => records.push(entry),
    minLevel: 'warn',
    clock: () => { tick += 1; return tick; },
  });
  assert.equal(LOG_LEVELS.warn, 30);
  assert.equal(log.debug('nope'), false);
  assert.equal(log.info('nope'), false);
  assert.equal(log.warn('heads up', { n: 1 }), true);
  const child = log.child('boot');
  child.setLevel('debug');
  assert.equal(child.debug('detail'), true);
  assert.equal(records.length, 2);
  assert.equal(records[0].scope, 'platform');
  assert.equal(records[0].level, 'warn');
  assert.equal(Object.isFrozen(records[0]), true);
  assert.equal(records[1].scope, 'platform:boot');
  assert.equal(records[1].level, 'debug');
});

/* -------------------------------------------------------------------------- */
/* 4. Binary, Base64, Bitbank, FrameClock, Viewport & RGB565 (FF-08)          */
/* -------------------------------------------------------------------------- */

test('primitives: binary, base64, bitbank, frame-clock, viewport, and rgb565 FF-08', () => {
  const bytes = new Uint8Array([0x34, 0x12, 0xFE, 0xFF, 0x78, 0x56, 0x34, 0x12]);
  assert.equal(readU16LE(bytes, 0), 0x1234);
  assert.equal(readS16LE(bytes, 2), -2);
  assert.equal(readU32LE(bytes, 4), 0x12345678);
  assert.equal(readU16BE(bytes, 0), 0x3412);
  assert.equal(readU32BE(bytes, 4), 0x78563412);
  const r = new BinaryReader(bytes);
  assert.equal(r.u16(), 0x1234);
  assert.equal(r.i16(), -2);
  assert.equal(r.u32(), 0x12345678);
  assert.equal(bytesToHex(hexToBytes('deadbeef')), 'deadbeef');
  assert.equal(inRect(5, 5, { x: 0, y: 0, w: 10, h: 10 }), true);
  assert.equal(inRect(10, 5, { x: 0, y: 0, w: 10, h: 10 }), false);

  const sample = new Uint8Array([0, 1, 2, 251, 252, 253, 254, 255]);
  assert.deepEqual(base64ToU8(u8ToBase64(sample)), sample);
  assert.deepEqual(base64UrlToU8(u8ToBase64Url(sample)), sample);

  // Bitbank: door mod 100 + 2-bit MSB vs 1-bit LSB (FF-06).
  assert.equal(doorIndexMod100(100), 0);
  assert.equal(doorIndexMod100(105), 5);
  const bank2 = new Uint8Array(4);
  bits2MsbSet(bank2, 1, 2);
  assert.equal(bits2MsbGet(bank2, 1), 2);
  const bank1 = new Uint8Array(4);
  bits1LsbSet(bank1, 9, 1);
  assert.equal(bits1LsbGet(bank1, 9), 1);

  // Frame clock: MIDAS 50 ms tick + 10 ms early-admit (41 ms advances 1 clean frame).
  const clk = makeFrameClock({ gameTickMs: 50 }, { earlyAdmitMs: 10 });
  assert.equal(clk.advance(0), 0);
  assert.equal(clk.advance(41), 1);
  assert.equal(clk.carry, 0);
  assert.equal(clk.advance(100), 2);
  assert.equal(clk.frames, 3);

  // Viewport: 0x0 rect returns null (BUG-24).
  assert.equal(clientToLogical(10, 10, { left: 0, top: 0, width: 0, height: 0 }, 240, 320), null);
  assert.deepEqual(clientToLogical(120, 160, { left: 0, top: 0, width: 240, height: 320 }, 240, 320), { x: 120, y: 160 });
  assert.equal(computeFitBox(1000, 500, 240, 320).height, 500);
  assert.equal(clampCamera(500, 400, 200), 200);
  assert.equal(clampCamera(-10, 300, 150), 0);

  // RGB565 FF-08: Pack 2 mode-5 divisor 32 (trunc(31*15/(32-10))=21) vs Pack 3 divisor 31 (trunc(31*15/(31-10))=22).
  assert.equal(blendTableValue565(5, 10, 15, { mode5Divisor: 32 }), 21);
  assert.equal(blendTableValue565(5, 10, 15, { mode5Divisor: 31 }), 22);
  const tbl3 = createBlendTable565({ mode5Divisor: 31 });
  const dst = pack565Rgb(255, 0, 0);
  const src = pack565Rgb(0, 0, 255);
  assert.equal(procPixelBlending565(src, dst, 2, 0, { table: tbl3, zeroAlphaNoop: true }), dst);
  assert.notEqual(procPixelBlending565(src, dst, 2, 0, { table: tbl3, zeroAlphaNoop: false }), dst);
  assert.deepEqual(expand565(pack565Rgb(255, 255, 255)), [255, 255, 255]);
  assert.equal(changeHsb565(0x0000, 10, 10, 10, 0x0000), 0x0000);
  assert.equal(changeHsb565(0xf81f, 10, 10, 10, 0xf81f), 0xf81f);

  // Canvas fallback: createCanvasFb565().fillOpaque passes {x,y,w,h} rect & CSS/alpha cleanly.
  const fills = [];
  const exactCtx = {
    canvas: { width: 100, height: 100 },
    globalAlpha: 0.25,
    globalCompositeOperation: 'lighter',
    fillStyle: '',
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 4, f: 6 }),
    getImageData: () => ({ data: new Uint8ClampedArray(16) }),
    putImageData: () => {},
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, fillStyle: this.fillStyle, alpha: this.globalAlpha, op: this.globalCompositeOperation });
    },
  };
  createCanvasFb565(exactCtx).fillOpaque(10, 20, 30, 50, dst);
  assert.deepEqual(fills[0], {
    x: 6, y: 14, w: 20, h: 30, fillStyle: wordToCss565(dst), alpha: 1, op: 'source-over',
  });
  assert.equal(exactCtx.globalAlpha, 0.25);
  assert.equal(exactCtx.globalCompositeOperation, 'lighter');

  // rop4FillRectBlendingAlpha preserves non-source-over fallback composite (e.g. mode 3 -> multiply).
  const blendFills = [];
  const fallbackCtx = {
    globalAlpha: 0.5,
    globalCompositeOperation: 'copy',
    fillStyle: '',
    fillRect(x, y, w, h) {
      blendFills.push({ x, y, w, h, fillStyle: this.fillStyle, alpha: this.globalAlpha, op: this.globalCompositeOperation });
    },
  };
  assert.equal(rop4FillRectBlendingAlpha(fallbackCtx, 2, 3, 10, 12, 3, 0x80ff0000), 'fallback');
  assert.deepEqual(blendFills[0], {
    x: 2, y: 3, w: 10, h: 12, fillStyle: wordToCss565(dst), alpha: 0x80 / 255, op: 'multiply',
  });
  assert.equal(fallbackCtx.globalAlpha, 0.5);
  assert.equal(fallbackCtx.globalCompositeOperation, 'copy');
});

/* -------------------------------------------------------------------------- */
/* 5. Consolidated LZMA (`DUP-03`, `BUG-08`, `BUG-25`)                        */
/* -------------------------------------------------------------------------- */

test('lzma: decodes lc=0 and lc>0 (BUG-25 prevByte litState), unknown-size EOS (BUG-08), and enforces bounds', () => {
  const payload = new TextEncoder().encode('Room of Prey LZMA canonical test payload 0123456789!');

  // 1. lc=0, lp=0, pb=0 exact size
  const raw0 = encodeLzmaLiterals(payload, { lc: 0, lp: 0, pb: 0 });
  assert.deepEqual(decodeLzmaRaw(raw0, 0, 0, 0, payload.length), payload);

  // 2. lc=3, lp=0, pb=2 (standard LZMA-Alone default — exercises prevByte in litState)
  const raw3 = encodeLzmaLiterals(payload, { lc: 3, lp: 0, pb: 2 });
  const alone3 = buildLzmaAloneStream(raw3, { lc: 3, lp: 0, pb: 2, uncompSize: payload.length });
  const hdr3 = parseLzmaAloneHeader(alone3);
  assert.deepEqual({ lc: hdr3.lc, lp: hdr3.lp, pb: hdr3.pb, unpackSize: hdr3.unpackSize }, {
    lc: 3, lp: 0, pb: 2, unpackSize: payload.length,
  });
  assert.deepEqual(decompressLzmaAlone(alone3), payload);

  // 3. lc=2, lp=2, pb=1 (non-zero lc AND lp AND pb)
  const raw221 = encodeLzmaLiterals(payload, { lc: 2, lp: 2, pb: 1 });
  assert.deepEqual(decodeLzmaRaw(raw221, 2, 2, 1, payload.length), payload);

  // 4. Unknown-size stream (-1 / 0xFFFFFFFFFFFFFFFF) terminated by EOS marker (BUG-08)
  const rawEos = encodeLzmaLiterals(payload, { lc: 3, lp: 0, pb: 2, eos: true });
  const aloneUnknown = buildLzmaAloneStream(rawEos, { lc: 3, lp: 0, pb: 2, uncompSize: -1 });
  assert.equal(parseLzmaAloneHeader(aloneUnknown).unknownSize, true);
  assert.deepEqual(decompressLzmaAlone(aloneUnknown), payload);

  // 5. Premature EOS marker before declared size fails closed with PackError('LZMA_ERROR')
  const aloneOverDeclared = buildLzmaAloneStream(rawEos, { lc: 3, lp: 0, pb: 2, uncompSize: payload.length + 10 });
  assert.throws(
    () => decompressLzmaAlone(aloneOverDeclared),
    (e) => e instanceof PackError && e.code === 'LZMA_ERROR' && /premature EOS/i.test(e.message),
  );

  // 6. maxOut cap rejects over-limit unknown-size stream
  assert.throws(
    () => decompressLzmaAlone(aloneUnknown, { maxOut: 8 }),
    (e) => e instanceof PackError && e.code === 'LZMA_ERROR' && /exceeds cap/i.test(e.message),
  );
});

/* -------------------------------------------------------------------------- */
/* 6. Consolidated Save Archive ZIP (`DUP-06`, `BUG-01`, `FF-10`)             */
/* -------------------------------------------------------------------------- */

test('save-archive-zip: CRC-32, SHA-256, ZIP bomb cap (BUG-01 zero unhandledRejection), & Pack 5/6 round-trip', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  assert.equal(await sha256Hex(new Uint8Array(0)), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(isValidArchivePath('a/b.json'), true);
  assert.equal(isValidArchivePath('../escape'), false);
  assert.equal(isValidArchivePath('/abs'), false);

  // Track unhandledRejection to verify BUG-01 pump.catch draining.
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  try {
    // Highly compressible 512 KiB zero payload deflated to ~500 bytes, inflated with 8 KiB cap.
    const bigZeros = new Uint8Array(512 * 1024);
    const bombDeflated = await deflateRaw(bigZeros);
    assert.ok(bombDeflated.length < 4096, 'bomb payload must compress tightly');
    await assert.rejects(
      () => inflateRaw(bombDeflated, { maxBytes: 8192 }),
      (e) => e instanceof PackError && e.code === 'ARCHIVE_INFLATE_CAP',
    );

    // Failing transform stream propagates cleanly with zero unhandledRejection.
    const brokenTransform = new TransformStream({
      transform() { throw new Error('transform-boom'); },
    });
    await assert.rejects(
      () => pumpTransformStream(brokenTransform, new Uint8Array(128)),
      /transform-boom/,
    );
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.deepEqual(unhandled, [], 'no unhandledRejection allowed during stream abort/failure');
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }

  // Direct ZIP round-trip (deflate + store).
  const hello = new TextEncoder().encode('hello room of prey '.repeat(40));
  const rawZip = await zipWrite([
    { name: 'meta.txt', bytes: hello, method: 8 },
    { name: 'tiny.bin', bytes: new Uint8Array([1, 2, 3]), method: 0 },
  ]);
  const listing = zipList(rawZip);
  assert.deepEqual(listing.map((e) => e.name), ['meta.txt', 'tiny.bin']);
  assert.deepEqual(await zipReadEntry(rawZip, listing[0]), hello);
  assert.deepEqual(await zipReadEntry(rawZip, listing[1]), new Uint8Array([1, 2, 3]));

  // Pack 5 & Pack 6 round-trips through consolidated framing + FF-10 root-policy separation.
  assert.equal(rop5TransferIsAllowedPayload('game/d_000'), false, 'FF-10: Pack 5 rejects game/ root');
  assert.equal(rop6ArchiveIsAllowedPayload('game/d_000'), true, 'FF-10: Pack 6 allows game/d_000');

  const p5Zip = await rop5TransferZipWrite([{ name: 'p5.txt', bytes: hello }]);
  const p5Entries = rop5TransferZipList(p5Zip);
  assert.deepEqual(await rop5TransferZipReadEntry(p5Zip, p5Entries[0]), hello);
  const p5Saved = await rop5TransferWriteSave(
    [{ path: 'files/roomofprey5.slot1', bytes: hello, size: hello.length, sha256: await sha256Hex(hello) }],
    { archiveType: 'save', createdUtc: '2026-01-01T00:00:00Z' },
  );
  const p5Validated = await rop5TransferReadAndValidate(p5Saved.bytes);
  assert.equal(p5Validated.fileCount, 1);
  assert.deepEqual(p5Validated.files.get('files/roomofprey5.slot1'), hello);

  const p6Zip = await rop6ArchiveZipWrite([{ name: 'p6.txt', bytes: hello }]);
  const p6Entries = rop6ArchiveZipList(p6Zip);
  assert.deepEqual(await rop6ArchiveZipReadEntry(p6Zip, p6Entries[0]), hello);
  const p6Saved = await rop6ArchiveExportSave(
    [{ path: 'game/d_000', bytes: hello }],
    { createdUtc: '2026-01-01T00:00:00Z' },
  );
  const p6Validated = await rop6ArchiveReadAndValidate(p6Saved.bytes);
  assert.equal(p6Validated.fileCount, 1);
  assert.deepEqual(p6Validated.files.get('game/d_000'), hello);
});

/* -------------------------------------------------------------------------- */
/* 7. Platform Adapters & Shell Helpers                                       */
/* -------------------------------------------------------------------------- */

test('adapters: storage-local, browser-host, clock-raf, dom-input, canvas2d, web-audio, decode-pool, diag, shell', async () => {
  // storage-local: SecurityError degrades cleanly to memory storage.
  const deniedWin = {};
  Object.defineProperty(deniedWin, 'localStorage', {
    get() {
      const err = new Error('blocked');
      err.name = 'SecurityError';
      throw err;
    },
  });
  assert.equal(probeBrowserStorage(deniedWin).kind, 'denied');
  let fallbackProbe = null;
  const storagePort = createLocalStoragePort({
    win: deniedWin,
    onFallback: (p) => { fallbackProbe = p; },
  });
  assert.equal(fallbackProbe.kind, 'denied');
  storagePort.setItem('k', 'v');
  assert.equal(storagePort.getItem('k'), 'v');
  storagePort.removeItem('k');
  assert.equal(storagePort.getItem('k'), null);
  assert.equal(isQuotaError({ name: 'QuotaExceededError' }), true);
  const mem = createMemoryStorage({ length: 1, key: () => 'a', getItem: () => '1' });
  assert.equal(mem.getItem('a'), '1');

  // browser-host: subpath resolution, Range header, HTTP failure -> PackError.
  assert.equal(resolveAssetUrl('/maps/1.json', 'https://example.test/sub/assets5/'), 'https://example.test/sub/assets5/maps/1.json');
  const seenFetches = [];
  const hostPort = createBrowserHostPort({
    pack: sampleDescriptor(),
    fetcher: async (url, init) => {
      seenFetches.push({ url, init });
      if (url.endsWith('bad.json')) return { ok: false, status: 404 };
      return {
        ok: true,
        status: 200,
        json: async () => ({ loaded: true }),
        arrayBuffer: async () => new Uint8Array([9, 8]).buffer,
      };
    },
  });
  assert.deepEqual(await hostPort.fetchJson('index.json'), { loaded: true });
  assert.deepEqual(await hostPort.fetchBytes('blob.bin', { range: [0, 1] }), new Uint8Array([9, 8]));
  assert.equal(seenFetches[1].init.headers.Range, 'bytes=0-1');
  await assert.rejects(() => hostPort.fetchJson('bad.json'), (e) => isPackError(e, 'HOST_FETCH_FAILED'));

  // clock-raf: hidden-tab pump stops scheduling (BUG-20).
  let rafQueue = [];
  let hidden = false;
  const clockPort = createRafClockPort({
    now: () => 10,
    raf: (cb) => { rafQueue.push(cb); return rafQueue.length; },
    caf: () => { rafQueue = []; },
  });
  const ticks = [];
  const pump = createRafPump({ clock: clockPort, onFrame: (dt) => ticks.push(dt), isHidden: () => hidden });
  pump.start();
  assert.equal(rafQueue.length, 1);
  rafQueue.shift()(100);
  rafQueue.shift()(116);
  hidden = true;
  pump.pause();
  assert.equal(rafQueue.length, 0);
  hidden = false;
  pump.resume();
  assert.equal(rafQueue.length, 1);
  rafQueue.shift()(5000); // first frame after resume resets dt to 0 (no catch-up spike)
  pump.stop();
  assert.deepEqual(ticks, [0, 16, 0]);

  // dom-input: 0x0 rect ignored (BUG-24) + ResourceScope cleanup.
  const scope = new ResourceScope();
  const handlers = new Map();
  let rect = { left: 0, top: 0, width: 0, height: 0 };
  const fakeEl = {
    getBoundingClientRect: () => rect,
    addEventListener(type, fn, opts) {
      handlers.set(type, fn);
      opts?.signal?.addEventListener('abort', () => handlers.delete(type));
    },
  };
  const { port: inputPort } = createDomInputPort({
    target: fakeEl,
    logicalWidth: 240,
    logicalHeight: 320,
    now: () => 50,
    scope,
  });
  const received = [];
  inputPort.subscribe((ev) => received.push(ev));
  handlers.get('pointerdown')({ clientX: 10, clientY: 10, pointerId: 1 });
  assert.equal(received.length, 0, '0x0 rect pointerdown must be ignored');
  rect = { left: 0, top: 0, width: 240, height: 320 };
  handlers.get('pointerdown')({ clientX: 12, clientY: 34, pointerId: 1 });
  handlers.get('keydown')({ code: 'Tab', key: 'Tab', repeat: false, shiftKey: false });
  assert.equal(received.length, 2);
  assert.deepEqual({ lx: received[0].lx, ly: received[0].ly }, { lx: 12, ly: 34 });
  assert.equal(inputPort.getFocusModality(), 'tab');
  scope.dispose();
  assert.equal(handlers.size, 0);

  // canvas2d-render: null context throws PackError (BUG-16); surfaces tracked in scope.
  const badRender = createCanvas2DRenderPort({
    canvas: { getContext: () => null },
    logicalWidth: 240,
    logicalHeight: 320,
  });
  assert.throws(() => badRender.getPrimaryContext(), (e) => isPackError(e, 'RENDER_NO_CONTEXT'));

  // web-audio: 3 buses + AbortError safety + suspend/resume.
  const createdAudio = [];
  const audioPort = createWebAudioPort({
    createElement(src) {
      const el = {
        src,
        muted: false,
        volume: 1,
        loop: false,
        currentTime: 0,
        paused: true,
        play() {
          this.paused = false;
          const err = new Error('aborted');
          err.name = 'AbortError';
          return Promise.reject(err);
        },
        pause() { this.paused = true; },
      };
      createdAudio.push(el);
      return el;
    },
  });
  audioPort.play('bgm', 'track01.ogg', { loop: true, volume: 0.5 });
  await Promise.resolve();
  assert.equal(audioPort.snapshot().ok, true, 'AbortError must not poison audio ok flag');
  assert.equal(createdAudio[0].volume, 0.5);
  audioPort.suspend();
  assert.equal(createdAudio[0].paused, true);
  audioPort.setMuted(true);
  assert.equal(createdAudio[0].volume, 0);

  // decode-pool: worker crash replays on main thread without detaching caller buffers; terminate clears timers.
  const callerBuf = new Uint8Array([10, 20, 30, 40]);
  let timersActive = 0;
  class CrashingWorker {
    constructor() {
      this.onmessage = null;
      this.onerror = null;
    }
    postMessage() {
      this.onerror?.({ message: 'crash' });
    }
    terminate() {}
  }
  const pool = createDecodePool({
    mode: 'auto',
    maxWorkers: 1,
    workerUrl: 'fake.js',
    WorkerCtor: CrashingWorker,
    fallbackHandler: (msg) => ({ ok: true, sum: msg.bytes.reduce((a, b) => a + b, 0) }),
    setTimer: () => { timersActive += 1; return timersActive; },
    clearTimer: () => { timersActive = Math.max(0, timersActive - 1); },
  });
  const pendingBeforeTerm = pool.submit('decode', { bytes: callerBuf });
  pool.terminate();
  await assert.rejects(() => pendingBeforeTerm, (e) => isPackError(e, 'DECODE_POOL_TERMINATED'));
  assert.equal(timersActive, 0, 'terminate() must clear all pending ready timers');
  assert.deepEqual(callerBuf, new Uint8Array([10, 20, 30, 40]), 'caller buffer must remain intact');

  // diagnostic-dom: no-op when disabled, bounded traces when enabled.
  const fakeNode = { dataset: {} };
  const diagOff = createDiagnosticDomPort({ enabled: false, element: fakeNode });
  diagOff.port.publish('state', 'live');
  diagOff.port.emitTrace('boot', { ok: true });
  assert.equal(fakeNode.dataset.state, undefined);
  assert.equal(diagOff.getTraces().length, 0);

  const diagOn = createDiagnosticDomPort({ enabled: true, element: fakeNode, traceLimit: 2 });
  diagOn.port.publish('state', 'live');
  diagOn.port.emitTrace('t1');
  diagOn.port.emitTrace('t2');
  diagOn.port.emitTrace('t3');
  assert.equal(fakeNode.dataset.state, 'live');
  assert.deepEqual(diagOn.getTraces().map((t) => t.event), ['t2', 't3']);

  // surface-contract & dialogue-pager.
  const pub = makePublisher({ canvas: fakeNode });
  pub('page', 2);
  assert.equal(fakeNode.dataset.page, '2');
  assert.equal(callSeam({ ping: (x) => x + 1 }, 'ping', 4), 5);
  assert.equal(callSeam(null, 'ping'), null);
  assert.equal(clientPointer({ mapper: { toLogical: (x, y) => ({ x: x * 2, y: y * 2 }) } }, (x, y) => x + y)(3, 4), 14);
  assert.equal(jsonCap('abcdef', 4), '"abc…');
  assert.equal(bankText({ textBanks: { ui: { entries: ['hello'] } } }, 'ui', 0), 'hello');
  assert.equal(validateSurfaceAdapter({
    mount() {}, tick() {}, paint() {}, handlePointer() {}, handleClientPointer() {},
    handleKey() {}, dismiss() {}, unmount() {}, status() {},
  }), true);

  const pager = createDialoguePager({ lines: ['L1', 'L2', 'L3', 'L4'], linesPerPage: 3 });
  assert.equal(pager.pageCount, 2);
  assert.deepEqual(pager.currentLines(), ['L1', 'L2', 'L3']);
  assert.equal(pager.next(), true);
  assert.deepEqual(pager.currentLines(), ['L4']);
  assert.equal(pager.next(), false);
  assert.equal(pager.prev(), true);
  assert.equal(pager.pageIndex, 0);
});

test('host-shell & host-audio: shared pack host shell and audio owner contracts', () => {
  // applyPackDocumentAttributes: sets data-inspect and data-pack (omitted when setDataPack === false).
  const attrs = new Map();
  const fakeDoc = {
    hidden: false,
    documentElement: { setAttribute: (k, v) => attrs.set(k, v) },
    getElementById: () => null,
    querySelector: () => null,
  };
  assert.equal(applyPackDocumentAttributes({ pack: { id: 5 }, inspect: true, setDataPack: true, doc: fakeDoc }), true);
  assert.equal(attrs.get('data-inspect'), '1');
  assert.equal(attrs.get('data-pack'), '5');

  const attrsP3 = new Map();
  const fakeDocP3 = {
    hidden: false,
    documentElement: { setAttribute: (k, v) => attrsP3.set(k, v) },
    getElementById: () => null,
    querySelector: () => null,
  };
  applyPackDocumentAttributes({ pack: { id: 3 }, inspect: false, setDataPack: false, doc: fakeDocP3 });
  assert.equal(attrsP3.get('data-inspect'), '0');
  assert.equal(attrsP3.has('data-pack'), false);

  // Pure shell helpers
  assert.equal(shouldSkipVisibleBlurForFocusLoss(5, fakeDoc), true);
  assert.equal(shouldSkipVisibleBlurForFocusLoss(6, fakeDoc), false);
  assert.equal(shouldSkipVisibleBlurForFocusLoss(5, { hidden: true }), false);
  assert.equal(boundaryMessage({ name: 'GameHaltError' }), '미구현 구간에서 멈췄습니다');
  assert.equal(boundaryMessage(new Error('boom')), '오류가 발생했습니다');
  assert.deepEqual(clampTouchToFrame({ x: -10, y: 700 }, 960, 640), { x: 0, y: 639 });
  assert.equal(clampTouchToFrame({ x: NaN, y: 0 }, 960, 640), null);
  assert.equal(isPrimaryPointerButton({ pointerType: 'touch', button: 0 }), true);
  assert.equal(isPrimaryPointerButton({ pointerType: 'mouse', button: 0 }), true);
  assert.equal(isPrimaryPointerButton({ pointerType: 'mouse', button: 2 }), false);
  assert.equal(isEditableKeyTarget({ tagName: 'INPUT' }), true);
  assert.equal(isEditableKeyTarget({ tagName: 'CANVAS', isContentEditable: false }), false);
  assert.deepEqual(
    eventLogicalPoint(
      { clientX: 50, clientY: 25 },
      100,
      100,
      { surface: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 50 }) } },
    ),
    { x: 50, y: 50 },
  );

  // createGate + createHostShell
  const gate = createGate();
  const t1 = gate.issue();
  const t2 = gate.issue();
  assert.equal(gate.isCurrent(t1), false);
  assert.equal(gate.isCurrent(t2), true);

  const shell = createHostShell({ pack: sampleDescriptor({ id: 5 }), search: '?game=5&inspect=1', doc: fakeDoc });
  assert.equal(shell.inspect, true);
  assert.equal(shell.pack.id, 5);
  const req1 = shell.issueRequest();
  assert.equal(shell.isCurrent(req1), true);
  assert.equal(typeof shell.bindPackHostInput, 'function');
  assert.equal(typeof shell.setMarginTapHandler, 'function');

  // host-audio helpers + createAudioOwner
  assert.equal(isAutoplayBlockError({ name: 'NotAllowedError' }), true);
  assert.equal(isAutoplayBlockError(new Error('decode failed')), false);
  assert.match(mediaErrorOf({ error: { code: 3 } }).message, /code 3/);
  const released = { paused: false, src: 'a.mp3', loaded: false, pause() { this.paused = true; }, load() { this.loaded = true; } };
  releaseAudioElement(released);
  assert.equal(released.paused, true);
  assert.equal(released.src, '');
  assert.equal(released.loaded, true);

  const audioGuard = createAudioGuard();
  const g1 = audioGuard.begin();
  assert.equal(audioGuard.isCurrent(g1), true);
  audioGuard.invalidate();
  assert.equal(audioGuard.isCurrent(g1), false);

  assert.equal(trackKeyFor({ bgm: { id: 7, enabled: 1 } }), 'bgm:7');
  assert.equal(trackKeyFor({ bgm: { id: 7, enabled: 0 } }), 'stop');
  assert.equal(trackKeyFor({}), null);

  const owner = createAudioOwner({
    createPlayer: (src) => ({ pause() {}, play: () => Promise.resolve(), load() {}, volume: 1, loop: false, src }),
  });
  assert.equal(owner.setVolume(3), 3);
  assert.throws(() => owner.setVolume(6), RangeError);
  assert.equal(owner.snapshot().muted, false);
  assert.equal(owner.snapshot().volume, 3);
  owner.setMuted(true);
  assert.equal(owner.snapshot().muted, true);
});
});

// --- tests/player-actions-hittest.test.js ---
await __suiteDescribe("player-actions-hittest", async () => {
/** Native hit order/collision rect (R14) and item-cursor arming (R38). */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));

function synthMap({ id = 900, conds = [''], funcs = [''], imageId = 0 } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}
const idleSession = (maps) => {
  const s = new GameSession({
    mapsJson: { maps },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(maps[0].id);
  return s;
};

/** Minimal snapshot carrying doors/zones for hit testing. */
function snapWith({ doors = [], zones = [] } = {}) {
  return {
    doors, zones, sprites: [], spriteMotions: {}, objPos: {}, objShow: {},
    cursor: { x: 0, y: 0, type: 0, visible: true },
    viewport: { dims: { w: 275, h: 206 } }, edgeMap: [-1, -1, -1, -1],
  };
}
const mapRecord = { sprites: [] };

// ---------- R14 ----------

test('door at (10,10,8,8) is hit for cursor x in 0..22 (14x14 rect)', () => {
  const snap = snapWith({
    doors: [{ x: 10, y: 10, w: 8, h: 8, eventId: 7, imageIndex: -1, state: 1 }],
  });
  for (const x of [0, 10, 22]) {
    const hit = hitTest({ x, y: 14 }, snap, mapRecord);
    assert.deepEqual(hit, { kind: 'door', eventId: 7, index: 0 }, `x=${x}`);
  }
  assert.equal(hitTest({ x: 23, y: 14 }, snap, mapRecord), null);
  assert.equal(hitTest({ x: -1, y: 14 }, snap, mapRecord), null);
});

test('overlapping zone and door picks the door (native order)', () => {
  const snap = snapWith({
    doors: [{ x: 10, y: 10, w: 8, h: 8, eventId: 7, imageIndex: -1, state: 0 }],
    zones: [{ x: 0, y: 0, w: 60, h: 60, eventId: 3, enabled: true }],
  });
  assert.deepEqual(hitTest({ x: 14, y: 14 }, snap, mapRecord), { kind: 'door', eventId: 7, index: 0 });
  assert.deepEqual(hitTest({ x: 40, y: 40 }, snap, mapRecord), { kind: 'zone', eventId: 3, index: 0 });
});

test('zero-size targets never hit; first door wins', () => {
  const snap = snapWith({
    doors: [
      { x: 10, y: 10, w: 0, h: 0, eventId: 7, imageIndex: -1, state: 1 },
      { x: 10, y: 10, w: 8, h: 8, eventId: 8, imageIndex: -1, state: 1 },
    ],
  });
  assert.deepEqual(hitTest({ x: 14, y: 14 }, snap, mapRecord), { kind: 'door', eventId: 8, index: 1 });
  const empty = snapWith({
    doors: [{ x: 10, y: 10, w: 0, h: 8, eventId: 7, imageIndex: -1, state: 1 }],
  });
  assert.equal(hitTest({ x: 14, y: 14 }, empty, mapRecord), null);
});

test('visible sprite beats a zone; hidden sprites are skipped', () => {
  const spriteMap = { sprites: [{ x: 100, y: 100, eventId: 9, resourceId: 0 }] };
  const snap = snapWith({
    zones: [{ x: 80, y: 80, w: 60, h: 60, eventId: 3, enabled: true }],
  });
  // No sprite defs: provisional radius target around (100,100).
  assert.deepEqual(hitTest({ x: 100, y: 100 }, snap, spriteMap), { kind: 'sprite', eventId: 9, index: 0 });
  assert.deepEqual(hitTest({ x: 130, y: 130 }, snap, spriteMap), { kind: 'zone', eventId: 3, index: 0 });
});

test('map-4 native resolution: sprite 6 at motion 1 steals zone 16; at motion 0 the zone wins', () => {
  // Real map-4 geometry (replay-ending-4 n=35): zone 16 is (112,135,12,17);
  // sprite 6 (os/_SPR_ANI_18) sits at (120,147) with a dir-0 collision
  // rect (-3,-7,7,6) -> (117,140,7,6) in motions 1+ (all other dirs 0x7f),
  // and an explicitly empty motion 0. Cursor_CheckObject 0x30510 scans
  // sprite kind 5 (0x30648..0x3072c) before zone kind 6 (0x30740..0x30808)
  // with the cursor collision rect via checkCollision 0x2ff8c, so the
  // (118,143.5) tap natively selects event 9 once n=34's script moves the
  // sprite to motion 1, and event 16 while it rests at motion 0.
  const sprites = Array.from({ length: 7 }, () => ({ x: 0, y: 0, eventId: null, resourceId: 0 }));
  sprites[6] = { x: 120, y: 147, eventId: 9, resourceId: 18 };
  const map4 = { sprites };
  const base = snapWith({
    zones: [{ x: 112, y: 135, w: 12, h: 17, eventId: 16, enabled: true }],
  });
  const armed1 = { ...base, spriteMotions: { 6: 1 } };
  assert.deepEqual(
    hitTest({ x: 118, y: 143.5 }, armed1, map4, spriteDefs),
    { kind: 'sprite', eventId: 9, index: 6 },
  );
  const armed0 = { ...base, spriteMotions: {} };
  assert.deepEqual(
    hitTest({ x: 118, y: 143.5 }, armed0, map4, spriteDefs),
    { kind: 'zone', eventId: 16, index: 0 },
  );
});

// ---------- R38 ----------

test('transfer arm sets cursor type 1 (setUseCursorIdx 0x2fecc)', () => {
  const s = idleSession([synthMap({})]);
  insertItem(s.game, 5);
  setSwitchChar(s.game, 0, 1);
  const snap = s.snapshot();
  transferItemTo(s, snap, catalogs, 0, 0);
  assert.equal(s.snapshot().cursor.type, 1);
  assert.ok(s.snapshot().useData[0] >= 0);
});

test('pickUseSlot and cycleUseItem arm the item cursor', () => {
  const s = idleSession([synthMap({})]);
  insertItem(s.game, 5);
  pickUseSlot(s, 0);
  assert.equal(s.snapshot().cursor.type, 1);
  insertItem(s.game, 6);
  cycleUseItem(s, s.snapshot());
  assert.equal(s.snapshot().cursor.type, 1);
});

// Approved ROP1-B129 (S11-02): a real room change resets _useData to [-1,-1,-1]
// (GameData_initUseData where the cursor falls back to examine mode) instead of
// retaining the armed tuple.
test('enterMap resets cursor type 0 and clears useData', () => {
  const s = idleSession([synthMap({ id: 900 }), synthMap({ id: 901 })]);
  insertItem(s.game, 5);
  pickUseSlot(s, 0);
  assert.equal(s.snapshot().cursor.type, 1);
  const tuple = [...s.snapshot().useData];
  assert.ok(tuple[0] >= 0);
  s.loadMap(901);
  assert.equal(s.snapshot().cursor.type, 0);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
});
});

// --- tests/player-actions-use-tuple.test.js ---
await __suiteDescribe("player-actions-use-tuple", async () => {
/** Menu-confirm use-tuple reset (ItemPopupList_select 0x4b79c -> initUseData). */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

function synthMap({ id = 900 } = {}) {
  return {
    id, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] },
    strings: { entries: [] },
  };
}
const idleSession = () => {
  const s = new GameSession({
    mapsJson: { maps: [synthMap({})] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(900);
  return s;
};

test('key 1 uses the selected cursor index when a consumed item tuple remains', () => {
  // Original normal route: selected cursor -1, tuple 2b0100 -> 2b01ff,
  // cursor 0 -> 0. The retained item type is not an armed cursor.
  for (const [selected, before, after] of [[-1, 0, 0], [-1, 1, 0], [1, 0, 1], [1, 1, 0]]) {
    const s = idleSession();
    insertItem(s.game, 42);
    s.game.useData = [43, 1, 0];
    s.game.useCursorIdx = selected;
    s.setCursorType(before);
    resetUseActor(s, s.snapshot());
    assert.equal(s.game.cursorType, after, `selected=${selected}, cursor=${before}`);
    assert.deepEqual([...s.game.useData], [43, 1, -1]);
    assert.equal(s.game.useCursorIdx, selected);
    assert.deepEqual(s.snapshot().inventory, [42]);
  }
});

/** First item type with a native disassembly row. */
function disassemblableType() {
  for (let t = 0; t < 100; t++) {
    if (getItemDisAsmIdx(catalogs, t) >= 0 && disassemblyFor(catalogs, t)?.outputs.some((v) => v !== -1)) return t;
  }
  throw new Error('no disassemblable item in catalogs');
}
/** First item type with no disassembly row. */
function plainType() {
  for (let t = 0; t < 100; t++) {
    if (getItemDisAsmIdx(catalogs, t) < 0) return t;
  }
  throw new Error('no plain item in catalogs');
}

/** Arm `type` as the use item: tuple [type,slot,0], cursor type 1. */
function armType(session, type) {
  insertItem(session.game, type);
  const slot = session.game.itemSlots.indexOf(type);
  pickUseSlot(session, slot);
  assert.deepEqual([...session.game.useData], [type, slot, 0]);
  assert.equal(session.game.cursorType, 1);
  return slot;
}

test('disassembling the armed item clears the tuple (map29 C3 gate closes)', () => {
  const s = idleSession();
  const armed = disassemblableType();
  const slot = armType(s, armed);
  const out = disassembleItem(s, catalogs, slot);
  assert.ok(out.outputs.length > 0);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
  // Map 29 exit C3 (cursorType==1 && useData[0]==armed) no longer matches.
  const v = s.snapshot();
  assert.equal(v.cursor.type === 1 && v.useData[0] === armed, false);
  // Disassemble confirm runs the native entry clear (0x4b79c -> initUseData
  // 0x3c298), whose armed-only cursor write resets type to 0.
  // Move back means: cursorType stays 1 here (armed-stale D1).
  assert.equal(s.game.cursorType, 0);
});

test('disassembling an unrelated item still clears the armed tuple (0x4b79c unconditional)', () => {
  const s = idleSession();
  const armed = plainType();
  armType(s, armed);
  const other = disassemblableType();
  insertItem(s.game, other);
  disassembleItem(s, catalogs, s.game.itemSlots.indexOf(other));
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
  assert.ok(s.snapshot().inventory.includes(armed)); // armed item itself survives
});

test('failed disassemble still clears the tuple (confirm-entry semantics)', () => {
  const s = idleSession();
  const armed = plainType();
  armType(s, armed);
  assert.throws(() => disassembleItem(s, catalogs, 0), /cannot be disassembled/);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
});

test('combining the armed item clears the tuple (recipe 7: 55+52->56)', () => {
  const s = idleSession();
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  pickUseSlot(s, 0);
  assert.deepEqual([...s.snapshot().useData], [55, 0, 0]);
  const out = combineItems(s, catalogs, 0, 1);
  assert.equal(out.result, 56);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
  assert.deepEqual([...s.snapshot().inventory], [56]);
});

test('combining unrelated items still clears the armed tuple (0x4b79c unconditional)', () => {
  const s = idleSession();
  const armed = plainType();
  armType(s, armed);
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  const a = s.game.itemSlots.indexOf(55);
  const b = s.game.itemSlots.indexOf(52);
  combineItems(s, catalogs, a, b);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
  assert.ok(s.snapshot().inventory.includes(armed));
});

test('same-slot combine confirm is a silent no-op (native @0x4b61c, merge stays armed)', () => {
  const s = idleSession();
  const armed = plainType();
  armType(s, armed);
  const invBefore = [...s.snapshot().inventory];
  assert.deepEqual(combineItems(s, catalogs, 0, 0), { noop: true });
  assert.deepEqual([...s.snapshot().inventory], invBefore, 'no-op consumes nothing');
  // Move back means: throws /two distinct slots/ with an RTGM16 notice + disarm.
});

test('pack-1 key 3 with an empty bag is a silent no-op (INV-001)', () => {
  // Native GameData_changeNextUseItem @0x3c2e0: count 0 takes ble @0x3c30c
  // to mov r0,#0 @0x3c388 with zero stores; caller Cursor_changeItem @0x30c84
  // writes the cursor type only strne @0x30ce8, so return 0 changes nothing.
  const s = idleSession();
  assert.equal(s.gamePack.id, 1);
  assert.deepEqual([...s.game.itemSlots], []);
  // Default helper keeps the legacy throw (packs 2..6 contract).
  assert.throws(() => changeNextUseItem(s.game), /inventory empty/);
  assert.equal(changeNextUseItem(s.game, { silentEmpty: true }), null);
  const tupleBefore = [...s.game.useData];
  const cursorBefore = s.game.cursorType;
  const idxBefore = s.game.useCursorIdx;
  assert.equal(cycleUseItem(s, s.snapshot()), null);
  assert.deepEqual([...s.game.useData], tupleBefore, 'tuple untouched');
  assert.equal(s.game.cursorType, cursorBefore, 'cursor mode untouched');
  assert.equal(s.game.useCursorIdx, idxBefore, 'cursor index untouched');
});
});

// --- tests/player-actions.test.js ---
await __suiteDescribe("player-actions", async () => {
/** Player-action facade: hit testing, inventory lifecycle, acquisitions. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));
const mapsById = new Map(mapsJson.maps.map((map) => [map.id, map]));

const freshGame = () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  return session;
};

/** Drive auto-waits; dialogue/popup via callbacks; fail loudly on select. */
function drive(session, { onDialogue, onPopup, maxSteps = 30000 } = {}) {
  let dialogues = 0;
  let popups = [];
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return { dialogues, popups };
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue':
        dialogues += 1;
        if (onDialogue) onDialogue(snap);
        session.advanceDialogue();
        break;
      case 'popup':
        popups.push(snap.popup);
        if (onPopup) onPopup(snap);
        session.dismissPopup();
        break;
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      case 'select':
        throw new Error('drive: unexpected blocking choice');
      case 'minigame':
      case 'gameover':
        throw new Error(`drive: unexpected ${snap.wait} handoff`);
      default:
        session.tick();
        break;
    }
  }
}

test('new game reaches map 0 room idle with exact entry state', () => {
  const session = freshGame();
  const { dialogues, popups } = drive(session);
  const snap = session.snapshot();
  assert.equal(snap.mapId, 0);
  assert.ok(isRoomIdle(snap));
  assert.ok(dialogues >= 10);
  assert.ok(popups.length >= 4); // keyword acquisitions on the opening path
  // Room-0 entry queue [1,2]: door 0 setup then overridden to closed,
  // cursor placed, title completed, BGM 2 selected.
  assert.equal(snap.doors[0].w, 29);
  assert.equal(snap.doors[0].h, 48);
  assert.equal(snap.doors[0].state, 0);
  assert.equal(snap.doors[0].eventId, 2);
  assert.deepEqual([snap.cursor.x, snap.cursor.y], [80, 103]);
  assert.equal(snap.zones.length, 10);
  assert.ok(snap.titleCounter === null || snap.titleCounter === -1); // title shown (24 render acks) then cleared
  assert.equal(snap.bgm.selected, 2);
  assert.equal(INVENTORY_CAPACITY, 15);
});

test('hit test uses exact zones/doors and native sprite collision', () => {
  const session = freshGame();
  drive(session);
  const snap = session.snapshot();
  const map0 = mapsById.get(0);
  // Zone event 3 rect (2,144,32,49).
  assert.deepEqual(hitTest({ x: 6, y: 150 }, snap, map0, spriteDefs), { kind: 'zone', eventId: 3, index: 0 });
  // Door 0 rect (69,84,29,48), state 0 stays investigable.
  assert.deepEqual(hitTest({ x: 75, y: 100 }, snap, map0, spriteDefs), { kind: 'door', eventId: 2, index: 0 });
  // Central sealed box sprite (176,152) inside its native collision union.
  const rect = spriteCollisionRect(spriteDefs.get(mapSpriteName(0)), 176, 152);
  assert.ok(rect !== null, 'sprite def carries a native collision rect');
  const inside = { x: rect.x + 1, y: rect.y + 1 };
  assert.deepEqual(hitTest(inside, snap, map0, spriteDefs).eventId, 13);
  // Empty floor misses everything.
  assert.equal(hitTest({ x: 130, y: 30 }, snap, map0, spriteDefs), null);
});

test('first door inspection runs function 10 with real acquisitions', () => {
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  const result = inspectAt(session, { x: 75, y: 100 }, session.snapshot(), map0, spriteDefs);
  assert.equal(result.dispatched, true);
  assert.equal(result.hit.eventId, 2);
  const seen = drive(session);
  assert.ok(seen.dialogues >= 10);
  const popupTypes = seen.popups.map((popup) => popup.type);
  assert.equal(popupTypes.filter((type) => type === POPUP_CHAR).length, 7);
  assert.ok(popupTypes.includes(POPUP_KEYWORD));
  const snap = session.snapshot();
  assert.equal(snap.mapId, 0); // the door stays closed; no transition
  assert.ok(isRoomIdle(snap));
  assert.equal(getSwitchEvent(session.game, 2), 1);
  const chars = unlockedCharacters(snap, catalogs);
  assert.equal(chars.length, 7);
  assert.deepEqual(chars.map((c) => c.name), ['김주환', '임선호', '박다희', '정은영', '여승아', '윤지애', '허강민']);
  const keywords = unlockedKeywords(snap, catalogs);
  const subjects = keywords.map((k) => k.subject);
  assert.ok(subjects.includes('인물 파일'));
  assert.ok(subjects.includes('폐소공포증'));
});

test('box-first alternate path inspects without granting items', () => {
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  const rect = spriteCollisionRect(spriteDefs.get(mapSpriteName(0)), 176, 152);
  const result = inspectAt(session, { x: rect.x + 1, y: rect.y + 1 }, session.snapshot(), map0, spriteDefs);
  assert.equal(result.dispatched, true);
  assert.equal(result.hit.eventId, 13);
  drive(session);
  const snap = session.snapshot();
  assert.ok(isRoomIdle(snap));
  assert.deepEqual(listInventory(snap, catalogs), []);
});

test('inspect/use input validates room phase; type and slot stay distinct', () => {
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  assert.throws(() => inspectAt(session, { x: 75, y: 100 }, { ...session.snapshot(), wait: 'dialogue', queue: [] }, map0), /room busy/);
  const { insertItem } = { insertItem: null };
  void insertItem;
  assert.throws(() => pickUseSlot(session, 0), /out of range|empty/);
  assert.throws(() => useItemOn(session, 0, 3), /out of range|empty/);
});

test('inventory lifecycle: select, item-use dispatch, combine, disassemble', async () => {
  const { insertItem } = await import("../../../src/game/state.js");
  const session = freshGame();
  drive(session);
  insertItem(session.game, 1); // 라이터
  insertItem(session.game, 2); // 초
  let snap = session.snapshot();
  assert.deepEqual(listInventory(snap, catalogs).map((e) => e.name), ['라이터', '초']);
  assert.equal(inspectItem(session, 0, catalogs).name, '라이터');
  // Mix-code path: items 1 and 2 both carry code 0 -> recipe 0 -> result 3.
  assert.deepEqual(recipesForItem(catalogs, 1), [0]);
  assert.deepEqual(findRecipe(catalogs, 1, 2), { mixId: 0, result: 3 });
  assert.equal(combinableWith(catalogs, snap, 0).length, 1);
  // Item 40 code 115 -> recipes 11 and 5 (never recipe 115).
  assert.equal(recipeCountForMixCode(115), 2);
  assert.equal(recipeIdForMixCode(115, 0), 11);
  assert.equal(recipeIdForMixCode(115, 1), 5);
  assert.deepEqual(findRecipe(catalogs, 49, 40), { mixId: 11, result: 50 });
  // Approved ROP1-B31 (S11-03): processItemMerge 0x4b4b0 searches only the
  // first item's recipes, so 52 then 55 finds nothing. The port searches both.
  assert.deepEqual(recipesForItem(catalogs, 55), [7]);
  assert.deepEqual(recipesForItem(catalogs, 52), [6]);
  assert.deepEqual(findRecipe(catalogs, 55, 52), { mixId: 7, result: 56 });
  assert.deepEqual(findRecipe(catalogs, 52, 55), { mixId: 7, result: 56 });
  // Normal 使用 clears the tuple and resets the actor to protagonist 0.
  pickUseSlot(session, 1);
  assert.deepEqual([...session.game.useData], [2, 1, 0]);
  clearUse(session);
  assert.deepEqual([...session.game.useData], [-1, -1, -1]);
  // Item-use on zone event 3 dispatches with cursor type 1.
  const used = useItemOn(session, 0, 3);
  assert.equal(used.type, 1);
  assert.equal(session.game.cursorType, 1);
  assert.equal(used.dispatched, true);
  drive(session);
  clearUse(session);
  // Combine 라이터+초 -> 녹은 초 via the compact store: entries shift
  // toward the front, only the result is appended, useData untouched.
  const combined = combineItems(session, catalogs, 0, 1);
  assert.equal(combined.resultName, '녹은 초');
  assert.equal(combined.heading, '조합 성공!');
  snap = session.snapshot();
  assert.deepEqual(listInventory(snap, catalogs).map((e) => e.type), [3]);
  assert.ok(!snap.inventory.includes(null)); // compact: no holes
  assert.deepEqual([...session.game.useData], [-1, -1, -1]); // cleared earlier, never adjusted
  // Disassemble a native-disassemblable item end to end.
  const disItem = catalogs.groups['0'].rows.findIndex((row) => row.disAsmIdx >= 0);
  assert.ok(disItem >= 0);
  const plan = disassemblyFor(catalogs, disItem);
  assert.ok(plan.outputs.some((v) => v !== -1));
  insertItem(session.game, disItem);
  snap = session.snapshot();
  const slot = snap.inventory.findIndex((t) => t === disItem);
  const result = disassembleItem(session, catalogs, slot);
  assert.equal(result.heading, '분해 성공!');
  snap = session.snapshot();
  assert.ok(!snap.inventory.includes(disItem));
  for (const output of result.outputs) assert.ok(snap.inventory.includes(output.type));
  assert.throws(() => disassembleItem(session, catalogs, 0), /cannot be disassembled/);
});

test('compact order matches native removal-then-append', async () => {
  const { insertItem } = await import("../../../src/game/state.js");
  const session = freshGame();
  drive(session);
  for (const type of [0, 1, 2, 4]) insertItem(session.game, type);
  combineItems(session, catalogs, 1, 2); // 라이터+초 -> 녹은 초
  assert.deepEqual(
    session.snapshot().inventory.filter((s) => s !== null && s !== undefined),
    [0, 4, 3],
  );
  const session2 = freshGame();
  drive(session2);
  for (const type of [0, 14, 4]) insertItem(session2.game, type);
  disassembleItem(session2, catalogs, 1); // 상자 -> 15, 16
  assert.deepEqual(
    session2.snapshot().inventory.filter((s) => s !== null && s !== undefined),
    [0, 4, 15, 16],
  );
});

test('character selection and edge probing use native rules', async () => {
  const session = freshGame();
  drive(session);
  assert.throws(() => selectUseCharacter(session, session.snapshot(), catalogs, 0), /not unlocked/);
  assert.throws(() => selectUseCharacter(session, session.snapshot(), catalogs, 99), /bad character row/);
  // Edge probe on map 0 with no mapped edges dispatches nothing.
  const probe = tryRoomEdge(session, session.snapshot());
  assert.deepEqual(probe, { edge: null, dispatched: false });
  assert.ok(isRoomIdle(session.snapshot())); // probing never disturbs idle
  assert.throws(
    () => tryRoomEdge(session, { ...session.snapshot(), wait: 'dialogue', queue: [] }),
    /room busy/,
  );
});

test('scene layout shares resolved sprite/door/zone state', () => {
  const session = freshGame();
  drive(session);
  const snap = session.snapshot();
  const map0 = mapsById.get(0);
  const layout = resolveSceneLayout(map0, snap);
  assert.equal(layout.sprites.length, map0.sprites.length);
  assert.ok(layout.sprites.every((s) => s.visible));
  assert.equal(layout.sprites[0].seq, 0);
  assert.equal(layout.doors[0].eventId, 2);
  assert.equal(layout.zones.length, 10);
  assert.throws(() => resolveSceneLayout(map0, null), TypeError);
});

test('combine refuses without a native recipe; same-slot no-ops; full disassembly refuses', async () => {
  const { insertItem } = await import("../../../src/game/state.js");
  const session = freshGame();
  drive(session);
  insertItem(session.game, 0); // 핀 (mix -1)
  insertItem(session.game, 1); // 라이터
  assert.equal(findRecipe(catalogs, 0, 1), null);
  assert.throws(() => combineItems(session, catalogs, 0, 1), /no native recipe/);
  // Same-slot confirm is a native silent no-op (@0x4b61c): no throw, merge stays armed.
  assert.deepEqual(combineItems(session, catalogs, 0, 0), { noop: true });
  // Approved ROP1-B30 (S11-02): processItemDisAsm 0x4b67c would consume the
  // source and drop outputs that do not fit. The port throws before removeItemAt.
  const disItem = catalogs.groups['0'].rows.findIndex((row) => row.disAsmIdx >= 0);
  while (session.game.itemSlots.filter((s) => s !== null).length < INVENTORY_CAPACITY) {
    insertItem(session.game, 0);
  }
  session.game.itemSlots[0] = disItem;
  const before = [...session.game.itemSlots];
  assert.throws(() => disassembleItem(session, catalogs, 0), /inventory full/);
  assert.deepEqual(session.game.itemSlots, before);
});

test('acquisition dismissal validates popup type and surfaces catalog text', () => {
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  inspectAt(session, { x: 75, y: 100 }, session.snapshot(), map0, spriteDefs);
  // Drive to the first character popup (function 10 profile registrations).
  let guard = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(snap.error.message);
    if (guard++ > 30000) throw new Error('no popup reached');
    if (snap.wait === 'popup') break;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  const snap = session.snapshot();
  assert.equal(snap.popup.type, POPUP_CHAR);
  assert.throws(() => dismissAcquisition(session, catalogs, POPUP_ITEM), /not 0/);
  assert.throws(() => dismissAcquisition(session, catalogs, POPUP_KEYWORD), /not 2/);
  const detail = dismissAcquisition(session, catalogs, POPUP_CHAR);
  assert.equal(detail.heading, '캐릭터 갱신');
  assert.equal(detail.subject, '김주환');
  assert.ok(detail.text.length > 0);
});

test('first-room character-use route stores profile id and reaches map 1', () => {
  // Legal full route with no seeded flags: newgame 105->106->0, door event 2
  // grants character rows, box event 13 grants cutter 13, cutter on box
  // grants pin 0, pin + Kim profile on door opens it, plain inspect exits.
  // Native condition 9 compares useData[2] against the RDI4 profile id
  // (Kim row 0 -> profile 1); the facade must convert row -> profile.
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  assert.equal(session.snapshot().mapId, 0);

  // Door first: 7 character rows + 인물 파일/폐소공포증 keywords.
  inspectAt(session, { x: 75, y: 100 }, session.snapshot(), map0, spriteDefs);
  drive(session);
  let chars = unlockedCharacters(session.snapshot(), catalogs);
  assert.equal(chars.length, 7);
  assert.equal(getCharacterProfile(catalogs, 0), 1);
  assert.equal(getProfileName(catalogs, getCharacterProfile(catalogs, 0)), '김주환');

  // Locked alternate row of the same profile stays unselectable.
  assert.throws(() => selectUseCharacter(session, session.snapshot(), catalogs, 1), /not unlocked/);

  // Central box grants the cutter.
  const boxRect = spriteCollisionRect(spriteDefs.get(mapSpriteName(0)), 176, 152);
  assert.ok(boxRect !== null);
  inspectAt(session, { x: boxRect.x + 1, y: boxRect.y + 1 }, session.snapshot(), map0, spriteDefs);
  drive(session);
  assert.deepEqual(session.snapshot().inventory, [13]);

  // Cutter on box grants the pin (cutter consumed).
  useItemOn(session, session.snapshot().inventory.indexOf(13), 13);
  drive(session);
  assert.deepEqual(session.snapshot().inventory, [0]);

  // Pin on the door without a character fails natively: stays closed on map 0.
  useItemOn(session, session.snapshot().inventory.indexOf(0), 2);
  drive(session);
  assert.equal(session.snapshot().mapId, 0);
  assert.equal(session.snapshot().doors[0].state, 0);

  // Wrong 전달 recipient also fails: row 2 -> profile 2 is not Kim.
  // (Native explicit transfer flow: transferItemTo + useTransferredItemOn.
  // A free-standing character select followed by normal 使用 would reset
  // the actor to protagonist 0 per ItemPopupList_select 0x4b79c..804.)
  const wrong = transferItemTo(session, session.snapshot(), catalogs, session.snapshot().inventory.indexOf(0), 2);
  assert.equal(wrong.profile, getCharacterProfile(catalogs, 2));
  assert.equal(session.game.useData[2], 2);
  useTransferredItemOn(session, 2);
  drive(session);
  assert.equal(session.snapshot().mapId, 0);
  assert.equal(session.snapshot().doors[0].state, 0);

  // Correct 전달 row 0 maps to profile 1 (not raw row 0).
  const applied = transferItemTo(session, session.snapshot(), catalogs, session.snapshot().inventory.indexOf(0), 0);
  assert.equal(applied.profile, 1);
  assert.equal(session.game.useData[2], 1);
  useTransferredItemOn(session, 2);
  drive(session);
  assert.equal(session.snapshot().mapId, 0);
  assert.equal(session.snapshot().doors[0].state, 1);
  assert.deepEqual([...session.game.useData], [-1, -1, -1]);

  // Open door exits to map 1 on plain inspect.
  inspectAt(session, { x: 75, y: 100 }, session.snapshot(), map0, spriteDefs);
  drive(session);
  assert.equal(session.snapshot().mapId, 1);
});

test('normal use resets a prior actor; transfer keeps the chosen profile', async () => {
  const { insertItem } = await import("../../../src/game/state.js");
  const session = freshGame();
  drive(session);
  insertItem(session.game, 0);
  insertItem(session.game, 1);
  // Forged actor (as a prior transfer would leave) is wiped by normal 使用.
  session.game.useData = [0, 0, 1];
  pickUseSlot(session, 0);
  assert.deepEqual([...session.game.useData], [0, 0, 0]);
  // Key-1 reset clears only the actor byte, keeping item type/slot.
  session.game.useData = [0, 0, 2];
  resetUseActor(session, session.snapshot());
  assert.deepEqual([...session.game.useData], [0, 0, -1]);
  assert.equal(session.game.cursorType, 0);
});

test('item-cursor cycle advances with wrap; actor clears unless single item', async () => {
  const { insertItem } = await import("../../../src/game/state.js");
  const session = freshGame();
  drive(session);
  // Empty bag: Pack 1 is a silent no-op (INV-001, native return 0 changes
  // nothing); only other packs keep the legacy throw. freshGame() defaults
  // to Pack 1, so probe the gate with a swapped pack id and restore it.
  const pack = session.gamePack;
  session.gamePack = { id: 2 };
  assert.throws(() => cycleUseItem(session, session.snapshot()), /empty/);
  session.gamePack = pack;
  insertItem(session.game, 0);
  insertItem(session.game, 1);
  session.game.useData = [0, 0, 2];
  assert.deepEqual(cycleUseItem(session, session.snapshot()), { slot: 1, type: 1 });
  assert.deepEqual([...session.game.useData], [1, 1, -1]); // actor cleared (2 items)
  assert.deepEqual(cycleUseItem(session, session.snapshot()), { slot: 0, type: 0 });
  // Single held item preserves the actor.
  session.game.itemSlots = [0];
  session.game.useData = [0, 0, 2];
  assert.deepEqual(cycleUseItem(session, session.snapshot()), { slot: 0, type: 0 });
  assert.deepEqual([...session.game.useData], [0, 0, 2]);
});

test('player movement follows deadzone without jumps; refuses while busy', () => {
  const session = freshGame();
  drive(session);
  assert.equal(session.snapshot().mapId, 0);
  // Room idle: repeated small steps are accepted and stay in bounds.
  const before = session.snapshot();
  const { snapshot: after } = movePlayerCursor(session, before, 1, 0, { fast: false });
  assert.equal(after.cursor.x, before.cursor.x + 5); // native ordinary speed
  const { snapshot: fast } = movePlayerCursor(session, after, 0, 1, { fast: true });
  assert.equal(fast.cursor.y, after.cursor.y + 9); // native fast speed
  // World bounds clamp to 4..size-10 on map 0 (275x206 -> x 4..265).
  for (let i = 0; i < 200; i++) movePlayerCursor(session, session.snapshot(), 1, 0, { fast: true });
  const edge = session.snapshot();
  assert.ok(edge.cursor.x <= 265);
  // Busy waits refuse without mutating.
  const busySnap = { ...session.snapshot(), wait: 'dialogue', queue: [] };
  assert.throws(() => movePlayerCursor(session, busySnap, 1, 0), /room busy/);
  // The earlier moves can leave native option-1 camera work reserved. That
  // owner rejects all keys before direction validation; test invalid input
  // in a fresh idle room instead of bypassing the camera guard.
  const idleSession = freshGame();
  drive(idleSession);
  assert.equal(idleSession.cursorCameraTarget, null);
  assert.throws(() => movePlayerCursor(idleSession, idleSession.snapshot(), 2, 0), /-1\.\.1/);
});

test('choices never autoselect and validate indices', () => {
  const session = freshGame();
  drive(session);
  assert.throws(() => choiceOptions(session.snapshot()), /no selection/);
  assert.throws(() => answerChoice(session, 0), /not waiting for selection/);
  const stub = {
    game: {},
    snapshot: () => ({
      wait: 'select',
      select: { bodyTextId: 1, options: [{ labelText: '가', questId: 3 }, { labelText: '나', questId: 4 }], selected: 0 },
    }),
    respondSelect: (index) => {
      assert.equal(index, 1);
      return 'ok';
    },
  };
  assert.deepEqual(choiceOptions(stub.snapshot()).map((o) => o.labelText), ['가', '나']);
  assert.equal(answerChoice(stub, 1), 'ok');
});

test('markKeywordRead flips unread 2 to read 3 exactly once', () => {
  const session = freshGame();
  setSwitchKeyword(session.game, 10, 2);
  assert.deepEqual(markKeywordRead(session, catalogs, 10), { marked: true, state: 3 });
  assert.deepEqual(markKeywordRead(session, catalogs, 10), { marked: false, state: 3 });
  setSwitchKeyword(session.game, 11, 1);
  assert.deepEqual(markKeywordRead(session, catalogs, 11), { marked: false, state: 1 });
  assert.throws(() => markKeywordRead(session, catalogs, 9999), RangeError);
});
});

// --- tests/restart-fresh-notice.test.js ---
await __suiteDescribe("restart-fresh-notice", async () => {
/** Fresh-restart acknowledgement boundary: seams + whole-helper doubles.
 *
 * Covers the repaired `restartFreshFromTitleMain` in
 * `tests/headless/routes.mjs` — the SINGLE implementation under test.
 * Pure tests pin the owner-aware classifier; whole-helper tests execute
 * the ACTUAL exported helper against a UI contract double (no browser)
 * for both real branches, the r1 stale-inspector repro shape, and
 * hidden/mismatched notices. A stale inspector pre with a still-owned
 * title fails closed; hidden/retired owners never authorize an ack.
 */

// --- Pure classifier controls (plain observations, no browser) ---

test('empty-origin control: parsed session with released ownership is a session', () => {
  assert.equal(
    classifyFreshRestartState({ controls: [], sessionLive: true, noticeVisible: false }),
    'session',
  );
  assert.equal(
    classifyFreshRestartState({ controls: null, sessionLive: true, noticeVisible: false }),
    'session',
  );
  assert.equal(isUsableFreshDeleteNotice({ present: false }), false);
});

test('represented-checkpoint control: owned notice with no session is a notice', () => {
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-delete-ok'],
      sessionLive: false,
      noticeVisible: true,
    }),
    'notice',
  );
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: false, hidden: false, width: 240, height: 400 }),
    true,
  );
});

test('missing-notice negative: fresh menu with neither session nor notice is not terminal', () => {
  // The driver fails closed here (neither session nor notice); it never
  // swallows this as success and never force-clicks a missing control.
  assert.equal(
    classifyFreshRestartState({ controls: ['fresh-0', 'fresh-1'], sessionLive: false, noticeVisible: false }),
    'fresh-menu',
  );
  assert.equal(
    classifyFreshRestartState({ controls: ['main-0'], sessionLive: false, noticeVisible: false }),
    'unknown',
  );
});

test('stale-notice negatives: hidden/disabled/zero-rect controls are unusable', () => {
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: true, hidden: false, width: 240, height: 400 }),
    false,
  );
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: false, hidden: true, width: 240, height: 400 }),
    false,
  );
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: false, hidden: false, width: 0, height: 400 }),
    false,
  );
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: false, hidden: false, width: NaN, height: 400 }),
    false,
  );
  assert.equal(isUsableFreshDeleteNotice(null), false);
});

test('stale/conflict/mismatch negatives fail closed instead of succeeding', () => {
  // Stale live flag with a still-owned fresh menu is never a session.
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-0', 'fresh-1', 'cancel'],
      sessionLive: true,
      noticeVisible: false,
    }),
    'stale',
  );
  // A stale non-session pre (receipt markup) with an owned title is stale.
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-0', 'fresh-1', 'cancel'],
      sessionLive: false,
      noticeVisible: false,
      stalePre: true,
    }),
    'stale',
  );
  // A live flag while the owned notice holds the staged run is a
  // conflict, never an ackable notice and never a session.
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-delete-ok'],
      sessionLive: true,
      noticeVisible: true,
    }),
    'conflict',
  );
  // A usable rect without the current notice owner never authorizes ack.
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-0', 'fresh-1', 'cancel'],
      sessionLive: false,
      noticeVisible: true,
    }),
    'mismatch',
  );
});

// --- Whole-helper UI contract double (models the native title owner) ---

const NOTICE_RECT = { x: 460, y: 12, width: 360, height: 600 };
const VIEW_CONTROLS = {
  main: ['main-0', 'main-1', 'main-2', 'main-3', 'main-4'],
  new: ['new-0', 'new-1', 'cancel'],
  fresh: ['fresh-0', 'fresh-1', 'cancel'],
  notice: ['fresh-delete-ok'],
  game: [],
};

function makeTitleDouble({ checkpoint, stalePreText = null, noticeMode = 'owned', stuckFresh = false } = {}) {
  const events = [];
  const clicks = [];
  const mouseClicks = [];
  const st = { view: 'main', freshSelected: false, session: null, acks: 0 };
  const controls = () => [...(VIEW_CONTROLS[st.view === 'notice-hidden' ? 'fresh' : st.view] ?? [])];
  const noticeObs = () => {
    const base = { present: false, disabled: false, hidden: false, width: 0, height: 0, x: 0, y: 0 };
    if (st.view === 'notice' && noticeMode === 'owned') {
      return { present: true, disabled: false, hidden: false, ...NOTICE_RECT };
    }
    if (st.view === 'notice' && noticeMode === 'hidden') {
      return { present: true, disabled: false, hidden: true, ...NOTICE_RECT };
    }
    if (noticeMode === 'mismatched' && (st.view === 'fresh' || st.view === 'notice')) {
      // Usable rect with no current notice owner: never ackable.
      return { present: true, disabled: false, hidden: false, ...NOTICE_RECT };
    }
    return base;
  };
  const preText = () => {
    if (st.session) return JSON.stringify({ mapId: 105, wait: 'dialogue', funcId: 1, pc: 0 });
    return stalePreText;
  };
  const page = {
    async evaluate(fn) {
      const seam = fn?.seam;
      if (seam === 'fresh-title-controls') return controls();
      if (seam === 'fresh-restart-state') {
        const text = preText();
        let snapOk = false;
        let snapMapId = null;
        const prePresent = text !== null && text !== undefined;
        if (prePresent) {
          try {
            const parsed = JSON.parse(text);
            if (parsed && typeof parsed === 'object' && Number.isFinite(parsed.mapId)) {
              snapOk = true;
              snapMapId = parsed.mapId;
            }
          } catch { /* stale markup: never live */ }
        }
        return { controls: controls(), snapOk, snapMapId, prePresent, notice: noticeObs() };
      }
      if (seam === 'fresh-ack-point') {
        const n = noticeObs();
        if (!isUsableFreshDeleteNotice(n)) return null;
        return { x: n.x + n.width / 2, y: n.y + n.height / 2, w: n.width, h: n.height };
      }
      if (seam === 'fresh-status') return st.session ? '이야기를 재생 중입니다.' : '타이틀 화면입니다.';
      throw new Error(`contract double: unexpected evaluate seam ${String(seam)}`);
    },
    async click(selector) {
      const m = String(selector).match(/data-control="([^"]+)"/);
      if (!m) throw new Error(`contract double: unexpected selector ${selector}`);
      const id = m[1];
      clicks.push(id);
      if (id === 'title-any') { st.view = 'main'; return; }
      if (id === 'main-0') { st.view = 'new'; return; }
      if (id === 'new-0') { st.view = 'fresh'; st.freshSelected = false; return; }
      if (id === 'fresh-0') {
        if (!st.freshSelected) { st.freshSelected = true; return; }
        if (stuckFresh) return; // first tap only selected; confirm never advances
        if (checkpoint) { st.view = noticeMode === 'mismatched' ? 'fresh' : 'notice'; return; }
        st.session = { mapId: 105 };
        st.view = 'game';
        return;
      }
      if (id === 'fresh-delete-ok') throw new Error('contract double: helper must ack via mouse, never control click');
      // cancel / fresh-1 / new-1: inert for this boundary.
    },
    mouse: {
      async click(x, y) {
        mouseClicks.push({ x, y });
        if (st.view === 'notice' && noticeMode === 'owned'
          && x >= NOTICE_RECT.x && x <= NOTICE_RECT.x + NOTICE_RECT.width
          && y >= NOTICE_RECT.y && y <= NOTICE_RECT.y + NOTICE_RECT.height) {
          st.acks += 1;
          st.session = { mapId: 105 };
          st.view = 'game';
          return;
        }
        throw new Error(`contract double: stray physical click at ${x},${y} in view ${st.view}`);
      },
    },
    async waitForTimeout() { /* contract double: no sleeps */ },
  };
  const ctx = { page, record: (e) => { events.push(e); } };
  return {
    ctx, events, clicks, mouseClicks, st,
    routes: (name) => events.filter((e) => e.route === name),
  };
}

test('whole helper: empty-origin publishes a parsed session with no ack', async () => {
  const dbl = makeTitleDouble({ checkpoint: false });
  await restartFreshFromTitleMain(dbl.ctx, { label: 'empty' });
  assert.ok(dbl.st.session && dbl.st.session.mapId === 105, 'actual session created');
  assert.equal(dbl.st.acks, 0, 'empty origin needs no acknowledgement');
  assert.deepEqual(dbl.mouseClicks, [], 'no physical click on the fast path');
  assert.ok(dbl.routes('empty-empty-origin-no-notice').length >= 1, 'empty-origin path recorded');
  assert.equal(dbl.routes('empty-fresh-delete-ack').length, 0, 'no ack recorded');
  assert.deepEqual(dbl.clicks, ['main-0', 'new-0', 'fresh-0', 'fresh-0'], 'select-then-confirm taps only');
});

test('whole helper: represented checkpoint stages notice, then exactly one physical ack', async () => {
  const dbl = makeTitleDouble({ checkpoint: true, noticeMode: 'owned' });
  await restartFreshFromTitleMain(dbl.ctx, { label: 'staged' });
  assert.ok(dbl.st.session && dbl.st.session.mapId === 105, 'staged run published after ack');
  assert.equal(dbl.st.acks, 1, 'exactly one NEW trusted acknowledgement');
  assert.deepEqual(dbl.mouseClicks, [{ x: 640, y: 312 }], 'one physical click at the rect center');
  assert.ok(!dbl.clicks.includes('fresh-delete-ok'), 'never re-clicks the held fresh control');
  const observed = dbl.routes('staged-fresh-confirm-observed');
  assert.ok(observed.some((e) => e.sessionLive === false && e.noticeVisible === true),
    'no-session-before-ack observed on the notice');
  assert.equal(dbl.routes('staged-fresh-delete-notice').length, 1, 'notice recorded once');
  assert.equal(dbl.routes('staged-fresh-delete-ack').length, 1, 'ack recorded once');
});

test('whole helper: stale inspector with current fresh owner fails without session', async () => {
  // Exact r1 repro shape: owner stays fresh, an old session pre lingers,
  // the first fresh-0 only selects. Previously accepted as success with
  // actualSessionCreated=false; now it must fail closed.
  const dbl = makeTitleDouble({
    checkpoint: false,
    stuckFresh: true,
    stalePreText: JSON.stringify({ mapId: 0, wait: 'dialogue', funcId: 9, pc: 3 }),
  });
  await assert.rejects(
    restartFreshFromTitleMain(dbl.ctx, { label: 'stale-inspector-negative' }),
    /genuine parsed session/,
    'stale snapshot with owned title fails for the intended behavioral reason',
  );
  assert.equal(dbl.st.session, null, 'no session invented from the stale pre');
  assert.equal(dbl.st.acks, 0, 'no acknowledgement on the stale path');
  assert.equal(dbl.routes('stale-inspector-negative-empty-origin-no-notice').length, 0, 'no false success recorded');
  assert.equal(dbl.routes('stale-inspector-negative-fresh-delete-ack').length, 0, 'no ack recorded');
});

test('whole helper: hidden notice never authorizes an ack', async () => {
  const dbl = makeTitleDouble({ checkpoint: true, noticeMode: 'hidden', stuckFresh: true });
  await assert.rejects(
    restartFreshFromTitleMain(dbl.ctx, { label: 'hidden-notice-negative' }),
    /genuine parsed session/,
    'hidden notice fails for the intended behavioral reason',
  );
  assert.equal(dbl.st.session, null, 'no session without a usable owned notice');
  assert.equal(dbl.st.acks, 0, 'hidden control never acked');
  assert.deepEqual(dbl.mouseClicks, [], 'no physical click at a hidden control');
});

test('whole helper: mismatched notice rect without current owner fails', async () => {
  const dbl = makeTitleDouble({ checkpoint: true, noticeMode: 'mismatched' });
  await assert.rejects(
    restartFreshFromTitleMain(dbl.ctx, { label: 'mismatch-negative' }),
    /genuine parsed session/,
    'owner mismatch fails for the intended behavioral reason',
  );
  assert.equal(dbl.st.session, null, 'no session published off-owner');
  assert.equal(dbl.st.acks, 0, 'mismatched rect never acked');
});
});

// --- tests/scene.test.js ---
await __suiteDescribe("scene", async () => {
  const createGate = __imp_1_createGate;
/** Opening-scene geometry tests over real data + live font/text APIs. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const fontJson = JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8'));
const font = createBitmapFont(fontJson);
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const recordImage = (name) => {
  const record = manifest.records.find((r) => r.name === name);
  return imageById.get(record.imageIds[0]);
};
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));
// Exact map-image dimensions for the session camera geometry (live opening-api.md).
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const record = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (record) {
    const first = imageById.get(record.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const freshSession = () => {
  const session = new OpeningSession({ mapsJson, spritesJson, imageDimensions });
  session.startNewGame();
  return session;
};
const mapString = (mapId, textId) => mapsJson.maps.find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const layOut = (snap) => {
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const laidOut = layoutText(snap.dialogue.rawText, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
  });
  // Centered boxes shift via the scene adapter (text.js center is broken
  // upstream); left boxes pass through untouched.
  const pages = layout.align === 'center'
    ? laidOut.pages.map((page) => centerLaidOutPage(page, layout.wrapWidth))
    : laidOut.pages;
  return { layout, laidOut: { ...laidOut, pages } };
};

test('state-effect alpha is inverse opacity; alpha<0 disables', () => {
  // Re-baselined for the native RGB overlay (EventMgr_drawAlpha 0x35844
  // fills the stored EventMgr_setColor 0x35594 RGB, not black/white-only):
  // color is now the canvas-ready rgb() string; alpha>=255 also disables.
  assert.deepEqual(overlayForSnapshot({ alpha: 0, black: true }), { color: 'rgb(0,0,0)', opacity: 1, storedAlpha: 0 });
  const mid = overlayForSnapshot({ alpha: 105, black: true });
  assert.equal(mid.opacity, (255 - 105) / 255);
  assert.equal(overlayForSnapshot({ alpha: -1, black: false }), null);
  assert.equal(overlayForSnapshot({ alpha: 255 }), null);
  assert.equal(overlayForSnapshot(null), null);
  assert.equal(overlayForSnapshot({ alpha: 0, screenColor: { r: 255, g: 255, b: 255 } }).color, 'rgb(255,255,255)');
  assert.equal(overlayForSnapshot({ alpha: 0, screenColor: { r: 160, g: 0, b: 0 } }).color, 'rgb(160,0,0)');
});

test('native render order covers map/overlay/effects/face/text', () => {
  assert.deepEqual([...RENDER_ORDER], ['clear', 'map', 'alpha', 'effectSprite', 'effectImage', 'face', 'textFrame', 'text', 'popup']);
  assert.ok(RENDER_ORDER.indexOf('alpha') < RENDER_ORDER.indexOf('effectSprite'));
  assert.ok(RENDER_ORDER.indexOf('effectImage') < RENDER_ORDER.indexOf('text'));
});

test('real effect-image positions: RPE8 (0,212), RPE9 (133,202), RPE10 (86,171)', () => {
  const show = { x: 0, y: 52, w: 240 }; // viewport-origin shape; concrete maps use geometry below
  const rpe8 = recordImage('u/RPE8');
  const rpe9 = recordImage('u/RPE9');
  const rpe10 = recordImage('u/RPE10');
  assert.deepEqual([rpe8.width, rpe8.height], [82, 164]);
  assert.deepEqual([rpe9.width, rpe9.height], [107, 174]);
  assert.deepEqual([rpe10.width, rpe10.height], [68, 58]);
  // Anchor-point placements per native mode rules (faceY 301 -> bottom 376).
  assert.deepEqual(effectImagePlacement(2, 82, 164, show), { x: 0, y: 376, anchor: 0x0c });
  assert.deepEqual(effectImagePlacement(3, 107, 174, show), { x: 133, y: 376, anchor: 0x0c });
  assert.deepEqual(effectImagePlacement(4, 68, 58, show), { x: 120, y: 200, anchor: 0x12 });
  // Painted top-left corners after the native anchor rule.
  assert.deepEqual(applyAnchor(0, 376, 82, 164, 0x0c), [0, 212]);
  assert.deepEqual(applyAnchor(133, 376, 107, 174, 0x0c), [133, 202]);
  assert.deepEqual(applyAnchor(120, 200, 68, 58, 0x12), [86, 171]);
});

test('mode<=0/mode1 placements use the viewport origin, not camera world', () => {
  // Map 105 background is really 275x206: default scroll (17, 0).
  const geometry = viewportGeometry(275, 206, undefined, undefined);
  assert.deepEqual([geometry.camX, geometry.camY], [17, 0]);
  const show = { x: geometry.originX, y: geometry.originY, w: geometry.displayedW };
  assert.deepEqual(effectImagePlacement(0, 10, 10, show), { x: show.x, y: show.y, anchor: 9 });
  assert.deepEqual(effectImagePlacement(1, 10, 10, show), { x: show.x + show.w - 10, y: show.y, anchor: 9 });
});

test('verified speaker labels; 255 suppressed; 110 is right-side ???', () => {
  assert.deepEqual(PROFILE_NAMES, ['류태현', '김주환', '임선호', '박다희', '정은영', '여승아', '윤지애', '허강민', '하무열', '류태현', '???']);
  assert.deepEqual(speakerInfo(110), { name: '???', side: 'right', index: 10 });
  // Profile 10 is itself the 11th table row ('???'), shown left (10 <= 99).
  assert.deepEqual(speakerInfo(10), { name: '???', side: 'left', index: 10 });
  assert.deepEqual(speakerInfo(1), { name: '김주환', side: 'left', index: 1 });
  assert.equal(speakerInfo(255), null);
  assert.equal(speakerInfo(null), null);
});

test('standard textbox geometry matches the native frame contract', () => {
  assert.deepEqual({ ...STANDARD_FRAME }, { x: 1, y: 328, w: 238, h: 57 });
  assert.deepEqual([STANDARD_TEXT.x, STANDARD_TEXT.y, STANDARD_TEXT.wrapWidth, STANDARD_TEXT.maxLines, STANDARD_TEXT.lineHeight],
    [11, 337, 218, 3, 15]);
  const layout = dialogueLayout({ dialogue: { mode: 0, profileId: 10 } }, false);
  assert.equal(layout.kind, 'standard');
  assert.deepEqual(layout.frame, { x: 1, y: 328, w: 238, h: 57 });
  assert.equal(layout.skipMap, false);
  assert.equal(layout.name.text, '???');
  assert.equal(layout.name.side, 'left');
  const right = dialogueLayout({ dialogue: { mode: 0, profileId: 110 } }, false);
  assert.equal(right.name.text, '???');
  assert.equal(right.name.side, 'right');
  const suppressed = dialogueLayout({ dialogue: { mode: 0, profileId: 255 } }, false);
  assert.equal(suppressed.name, null);
});

test('exact native namebox: white 180/255 rect + slants, black text', () => {
  assert.equal(NAMEBOX_FILL_ALPHA, 180 / 255);
  assert.deepEqual({ ...NAMEBOX_LEFT }, { x: 1, y: 313, w: 43, h: 15 });
  assert.deepEqual({ ...NAMEBOX_RIGHT }, { x: 196, y: 313, w: 43, h: 15 });
  assert.deepEqual({ ...NAME_TEXT_LEFT }, { x: 6, y: 315 });
  assert.deepEqual({ ...NAME_TEXT_RIGHT }, { x: 201, y: 315 });
  assert.deepEqual(NAMEBOX_SLANT_LEFT.map((s) => ({ ...s })), [
    { x: 44, y: 314, w: 2, h: 14 },
    { x: 46, y: 315, w: 1, h: 13 },
    { x: 47, y: 316, w: 1, h: 12 },
    { x: 48, y: 318, w: 1, h: 10 },
  ]);
  assert.deepEqual(NAMEBOX_SLANT_RIGHT.map((s) => ({ ...s })), [
    { x: 194, y: 314, w: 2, h: 14 },
    { x: 193, y: 315, w: 1, h: 13 },
    { x: 192, y: 316, w: 1, h: 12 },
    { x: 191, y: 318, w: 1, h: 10 },
  ]);
  const left = dialogueLayout({ dialogue: { mode: 0, profileId: 10 } }, false);
  assert.deepEqual([left.name.x, left.name.y], [6, 315]);
  assert.equal(left.name.color, '#000');
  assert.deepEqual(left.name.box, { x: 1, y: 313, w: 43, h: 15 });
  assert.equal(left.name.slants.length, 4);
  const right = dialogueLayout({ dialogue: { mode: 0, profileId: 110 } }, false);
  assert.deepEqual([right.name.x, right.name.y], [201, 315]);
  assert.equal(right.name.color, '#000');
  assert.deepEqual(right.name.box, { x: 196, y: 313, w: 43, h: 15 });
  assert.equal(right.name.slants.length, 4);
});

test('centered mode-2 text: no map/frame/name; y 190 idle, 228 with effects', () => {
  const idle = dialogueLayout({ dialogue: { mode: 2, profileId: null } }, false);
  assert.equal(idle.kind, 'centered');
  assert.equal(idle.skipMap, true);
  assert.equal(idle.frame, null);
  assert.equal(idle.name, null);
  // Box (11, 218 wide) centers on screen x 120: 11 + 218/2.
  assert.deepEqual([idle.origin.x, idle.origin.y], [11, 190]);
  assert.equal(idle.wrapWidth, 218);
  assert.equal(idle.maxLines, 2);
  assert.equal(idle.lineHeight, 15);
  const active = dialogueLayout({ dialogue: { mode: 2, profileId: null } }, true);
  assert.deepEqual([active.origin.x, active.origin.y], [11, 228]);
  assert.equal(active.wrapWidth, 218);
  assert.equal(active.maxLines, 2);
});

test('mode-2 absolute screen goldens: native center minus floor(widthAcc/2)', () => {
  // Native HF_GetWidth2 accumulates from 1, so widthAcc = advance + 1 and
  // screen x = 120 - floor(widthAcc / 2). Scene contract (origin.x 11 +
  // centerLineOffset floor((218 - advance) / 2)) agrees exactly.
  const layCentered = (rawText) => {
    const layout = dialogueLayout({ dialogue: { mode: 2, profileId: null } }, false);
    const laidOut = layoutText(rawText, {
      font, width: layout.wrapWidth, maxLines: layout.maxLines,
      lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
    });
    const page = centerLaidOutPage(laidOut.pages[0], layout.wrapWidth);
    return { layout, page };
  };
  // Single Korean glyph: advance 11, acc 12 -> x 114, y 190.
  {
    const { layout, page } = layCentered('가');
    assert.equal(page.lines[0].width, 11);
    const [item] = page.lines[0].items;
    assert.deepEqual([layout.origin.x + item.x, layout.origin.y + item.y], [114, 190]);
  }
  // Single ASCII: advance 7, acc 8 -> x 116, y 190.
  {
    const { layout, page } = layCentered('?');
    assert.equal(page.lines[0].width, 7);
    const [item] = page.lines[0].items;
    assert.deepEqual([layout.origin.x + item.x, layout.origin.y + item.y], [116, 190]);
  }
  // Two-Korean line: advance 22, acc 23 -> first glyph x 109.
  {
    const { layout, page } = layCentered('가가');
    assert.equal(page.lines[0].width, 22);
    const [first] = page.lines[0].items;
    assert.deepEqual([layout.origin.x + first.x, layout.origin.y + first.y], [109, 190]);
  }
  // Centered icon: draw width 23 (exact c/RPT1 child 0), off 97;
  // glyph pen x abs 108, art drawX abs 105 (native -3 lives in text.js).
  {
    const { layout, page } = layCentered('a');
    assert.equal(page.lines[0].width, 23);
    const [icon] = page.lines[0].items;
    assert.equal(icon.kind, 'icon');
    assert.deepEqual([layout.origin.x + icon.x, layout.origin.y + (icon.y ?? 0)], [108, 190]);
    assert.equal(layout.origin.x + (icon.drawX ?? icon.x), 105);
  }
});

test('keyword popup subjects verified; unknown ids diagnose, never blank', () => {
  assert.equal(POPUP_HEADING, '키워드 입수');
  assert.deepEqual({ ...KEYWORD_SUBJECTS }, { 0: '의문의 초대', 1: '각자의 사연', 2: '키워드 파일', 79: '퀵세이브' });
  assert.deepEqual(popupNotice(0), { heading: '키워드 입수', subject: '의문의 초대', known: true });
  assert.deepEqual(popupNotice(79), { heading: '키워드 입수', subject: '퀵세이브', known: true });
  const unknown = popupNotice(99);
  assert.equal(unknown.known, false);
  assert.ok(unknown.subject.includes('99'));
  // Explicit app-supplied subject always wins (exact label passthrough).
  assert.equal(popupNotice(1, '키워드 입수', '각자의 사연').subject, '각자의 사연');
});

test('fullscreen mode-1 frame: (1,2) height 385, maxlines floor(385/17)', () => {
  const layout = dialogueLayout({ dialogue: { mode: 1, profileId: null } }, false);
  assert.equal(layout.kind, 'fullscreen');
  assert.deepEqual([layout.frame.x, layout.frame.y, layout.frame.h], [1, 2, 385]);
  assert.equal(layout.maxLines, 22);
  assert.equal(layout.name, null);
});

test('portraits: y 301, x 0 left / 240-w right', () => {
  assert.equal(faceY(400), 301);
  assert.deepEqual(portraitPlacement('left', 60), { x: 0, y: 301 });
  assert.deepEqual(portraitPlacement('right', 60), { x: 180, y: 301 });
});

test('icon advances are exact c/RPT1 widths, validated, never guessed', () => {
  assert.deepEqual([...iconWidths], [23, 30, 28, 9, 10, 10, 8, 10, 10]);
  assert.throws(() => exactIconAdvances([1, 2, 3]), TypeError);
  assert.throws(() => exactIconAdvances([1, 2, 3, 4, 5, 6, 7, 8, -1]), RangeError);
});

test('recovered font covers every map-105 dialogue glyph (no fallback boxes)', () => {
  const entries = mapsJson.maps.find((m) => m.id === 105).strings.entries;
  const missing = new Set();
  for (const entry of entries) {
    for (const ch of entry.text) {
      if ('&|{}$\\;'.includes(ch)) continue; // zero-width controls, not glyphs
      if (ch >= 'a' && ch <= 'i') continue; // none in 105, but icons are art, not font
      if (!font.hasChar(ch)) missing.add(ch);
    }
  }
  assert.deepEqual([...missing], []);
});

test('real dialogue layout preserves colors and never drops overflow', () => {
  const raw = mapString(105, 30); // '}너희는;살아있을 자격이 없다.&'
  const { laidOut } = layOut({ dialogue: { mode: 0, profileId: 10, rawText: raw }, effectSprite: null });
  assert.equal(laidOut.pages.length, 1);
  assert.equal(laidOut.pages[0].lines.length, 2); // ';' newline
  for (const line of laidOut.pages[0].lines) {
    assert.ok(line.items.length > 0);
    assert.ok(line.items.every((item) => item.color === '#d6b082')); // '}' color kept
  }
  // Mixed colors survive per glyph (string 32: '{파티&를 시작할 시간이다.').
  const mixed = layOut({ dialogue: { mode: 0, profileId: 10, rawText: mapString(105, 32) }, effectSprite: null });
  const colors = new Set(mixed.laidOut.pages.flatMap((p) => p.lines).flatMap((l) => l.items).map((i) => i.color));
  assert.ok(colors.has('#ddc566'));
  assert.ok(colors.has('#ffffff'));
  // Overflow paginates without loss: every raw glyph lands on exactly one page.
  const long = `${mapString(105, 6)};${mapString(105, 6)};${mapString(105, 6)};${mapString(105, 6)}`;
  const over = layOut({ dialogue: { mode: 0, profileId: 10, rawText: long }, effectSprite: null });
  assert.ok(over.laidOut.pages.length > 1);
  for (const page of over.laidOut.pages) assert.ok(page.lines.length <= 3);
  const glyphs = over.laidOut.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((i) => i.kind === 'glyph').map((i) => i.char).join('');
  const printable = [...long].filter((ch) => ch !== ';').join('');
  // Wrapped-line leading spaces are skipped natively; all other glyphs survive in order.
  assert.equal(glyphs.replace(/ /g, ''), printable.replace(/ /g, ''));
});

test('generation gate rejects stale commits (reviewer stale-geometry defect)', () => {
  const gate = createGate();
  const stale = gate.issue();
  const live = gate.issue();
  assert.equal(gate.isCurrent(stale), false);
  assert.equal(gate.isCurrent(live), true);
  assert.equal(gate.isCurrent(9999), false);
  // The fixed discipline: only non-null geometry on the live token commits.
  let committed = 'newest';
  const maybeCommit = (token, geometry) => { if (gate.isCurrent(token) && geometry !== null) committed = geometry; };
  maybeCommit(stale, null); // stale earlier render: nothing to commit
  assert.equal(committed, 'newest');
  maybeCommit(stale, 'stale-geometry'); // stale late resolve: rejected
  assert.equal(committed, 'newest');
  maybeCommit(live, 'live-geometry');
  assert.equal(committed, 'live-geometry');
});

test('audio keys avoid per-click restarts and honor stop', () => {
  assert.equal(bgmKeyForSnapshot({ bgm: { id: 7, enabled: 1 } }), 'bgm:7');
  assert.equal(bgmKeyForSnapshot({ bgm: { id: 7, enabled: 0 } }), 'stop');
  assert.equal(bgmKeyForSnapshot({ bgm: null }), null);
  assert.equal(bgmKeyForSnapshot(null), null);
});

test('live opening composition: first dialogue is right-side ??? over RPE9', () => {
  const session = freshSession();
  for (let i = 0; i < 10; i++) session.tick(); // two 5-tick waits, sprite + image
  session.tick(); // image wait clears -> first dialogue
  const snap = session.snapshot();
  // Live camera contract: session scroll is already (17, 0) for 275x206.
  assert.deepEqual(snap.camera, { x: 17, y: 0 });
  assert.equal(snap.mapId, 105);
  assert.equal(snap.dialogue.profileId, 110);
  assert.deepEqual(snap.effectImage, { id: 9, mode: 3, resource: 'u/RPE9' });
  const { layout, laidOut } = layOut(snap);
  assert.equal(layout.kind, 'standard');
  assert.equal(layout.name.text, '???');
  const rpe9 = recordImage('u/RPE9');
  const placement = effectImagePlacement(snap.effectImage.mode, rpe9.width, rpe9.height, { x: 0, y: 52, w: 240 });
  assert.deepEqual(applyAnchor(placement.x, placement.y, rpe9.width, rpe9.height, placement.anchor), [133, 202]);
  // Re-baselined: native RGB overlay (EventMgr_drawAlpha 0x35844).
  assert.deepEqual(overlayForSnapshot(snap), { color: 'rgb(0,0,0)', opacity: 1, storedAlpha: 0 });
  assert.ok(laidOut.pages.length >= 1);
  assert.ok(laidOut.pages[0].lines.length >= 1);
});

test('center adapter offsets lines around x 120 without touching text.js center', () => {
  const { layout, laidOut } = layOut({ dialogue: { mode: 2, profileId: null, rawText: mapString(105, 27) }, effectSprite: null });
  assert.equal(layout.align, 'center');
  assert.equal(layout.origin.y, 190);
  assert.equal(layout.wrapWidth, 218);
  const raw = layoutText(mapString(105, 27), { font, width: 218, maxLines: 2, align: 'left', iconAdvance: iconWidths });
  laidOut.pages[0].lines.forEach((line, li) => {
    const plain = raw.pages[0].lines[li];
    const off = centerLineOffset(line.width, 218);
    assert.equal(Math.min(...line.items.map((i) => i.x)), off); // centered on 120
    // Both pens shift by exactly the center offset; nothing else changes.
    line.items.forEach((item, k) => {
      assert.equal(item.x - plain.items[k].x, off);
      assert.equal((item.drawX ?? item.x) - (plain.items[k].drawX ?? plain.items[k].x), off);
      assert.equal(item.char, plain.items[k].char);
      assert.equal(item.color, plain.items[k].color);
    });
  });
});
});

// --- tests/state-bank.test.js ---
await __suiteDescribe("state-bank", async () => {
/** Persistent state-bank unit tests (src/game/state.js). No map data needed. */

test('event bits are 1-bit LSB-first; set iff value === 1 else clear', () => {
  const s = createGameState();
  assert.equal(getSwitchEvent(s, 2), 0);
  setSwitchEvent(s, 2, 1);
  assert.equal(getSwitchEvent(s, 2), 1);
  assert.deepEqual(s.eventBytes, [0b00000100]);
  setSwitchEvent(s, 2, 0);
  assert.equal(getSwitchEvent(s, 2), 0);
  setSwitchEvent(s, 9, 7); // nonzero-but-not-1 clears
  assert.equal(getSwitchEvent(s, 9), 0);
  setSwitchEvent(s, 9, 1);
  assert.equal(getSwitchEvent(s, 9), 1);
  assert.throws(() => getSwitchEvent(s, -1), RangeError);
  assert.throws(() => setSwitchEvent(s, 1.5), RangeError);
});

test('under and minimap bits share LSB-first semantics on separate banks', () => {
  const s = createGameState();
  setSwitchUnder(s, 3, 1);
  assert.equal(getSwitchUnder(s, 3), 1);
  assert.equal(getSwitchEvent(s, 3), 0);
  setSwitchMiniMap(s, 12, true);
  assert.equal(getSwitchMiniMap(s, 12), 1);
  assert.equal(getSwitchUnder(s, 12), 0);
  setSwitchMiniMap(s, 12, false);
  assert.equal(getSwitchMiniMap(s, 12), 0);
});

test('char/quest/keyword banks are 2-bit MSB-first', () => {
  const s = createGameState();
  setSwitchChar(s, 0, 1);
  setSwitchQuest(s, 1, 2);
  setSwitchKeyword(s, 3, 3);
  assert.deepEqual(s.charBytes, [0b01000000]);
  assert.deepEqual(s.questBytes, [0b00100000]);
  assert.deepEqual(s.keywordBytes, [0b00000011]);
  assert.equal(getSwitchChar(s, 0), 1);
  assert.equal(getSwitchQuest(s, 1), 2);
  assert.equal(getSwitchKeyword(s, 3), 3);
  // Neighboring rows do not disturb each other.
  setSwitchChar(s, 1, 2);
  assert.equal(getSwitchChar(s, 0), 1);
  assert.equal(getSwitchChar(s, 1), 2);
  assert.throws(() => getSwitchQuest(s, -2), RangeError);
});

test('condition 11/12 ignore 255 and require every other bit', () => {
  const s = createGameState();
  assert.equal(condDefaultSw(s, [255, 255, 255]), true);
  assert.equal(condUnderSw(s, [255, 255, 255]), true);
  assert.equal(condDefaultSw(s, [4, 255, 255]), false);
  setSwitchEvent(s, 4, 1);
  assert.equal(condDefaultSw(s, [4, 255, 255]), true);
  assert.equal(condDefaultSw(s, [1, 2, 3]), false);
  setSwitchEvent(s, 1, 1);
  setSwitchEvent(s, 2, 1);
  setSwitchEvent(s, 3, 1);
  assert.equal(condDefaultSw(s, [1, 2, 3]), true);
  assert.equal(condUnderSw(s, [1, 2, 3]), false);
  setSwitchUnder(s, 1, 1);
  setSwitchUnder(s, 2, 1);
  setSwitchUnder(s, 3, 1);
  assert.equal(condUnderSw(s, [1, 2, 3]), true);
  assert.throws(() => condDefaultSw(s, [1, 2]), TypeError);
});

test('edge map slots 0..3 hold event ids; canMoveMap gates edges', () => {
  const s = createGameState();
  assert.equal(edgeEventFor(s, 0), -1);
  assert.equal(edgeEventFor(s, 1), -1); // unmapped (-1)
  setEdgeMap(s, 0, 7);
  assert.equal(edgeEventFor(s, 1), 7);
  assert.equal(edgeEventFor(s, 2), -1);
  setEdgeMap(s, 1, 0); // mapping to event 0 does not enable
  assert.equal(edgeEventFor(s, 2), -1);
  setEdgeMap(s, 1, 200); // 200 is negative signed: disabled
  assert.equal(edgeEventFor(s, 2), -1);
  assert.throws(() => setEdgeMap(s, 4, 1), RangeError);
  assert.throws(() => setEdgeMap(s, 0, 300), RangeError);
});

test('useData triple defaults to -1; slot/char selection validated', () => {
  const s = createGameState();
  assert.deepEqual(s.useData, [-1, -1, -1]);
  insertItem(s, 13);
  insertItem(s, 6);
  setUseItemSlot(s, 1);
  assert.deepEqual(s.useData, [6, 1, -1]);
  setUseChar(s, 1);
  assert.deepEqual(s.useData, [6, 1, 1]);
  initUseData(s);
  assert.deepEqual(s.useData, [-1, -1, -1]);
  assert.throws(() => setUseItemSlot(s, 5), RangeError);
  assert.throws(() => setUseChar(s, 200), RangeError);
});

test('cursor speeds default to native 5/9', () => {
  const s = createGameState();
  assert.deepEqual([s.cursorDefSpd, s.cursorFastSpd], [5, 9]);
});

test('inventory is compact with 15 slots: order preserved, full never throws', () => {
  const s = createGameState();
  assert.equal(insertItem(s, 205), false);
  assert.deepEqual(s.itemSlots, []);
  assert.equal(insertItem(s, 113), true); // 113 % 100 = 13
  assert.equal(haveItem(s, 13), true);
  assert.equal(haveItem(s, 113), false);
  insertItem(s, 1);
  insertItem(s, 2);
  insertItem(s, 3);
  assert.deepEqual(s.itemSlots, [13, 1, 2, 3]);
  assert.equal(removeItemAll(s, 13), true);
  assert.deepEqual(s.itemSlots, [1, 2, 3]); // compacted, order kept
  insertItem(s, 4);
  assert.deepEqual(s.itemSlots, [1, 2, 3, 4]); // appended, not [1,4,3]
  assert.equal(removeItemAll(s, 13), false);
  assert.equal(haveItem(s, -1), false);
  assert.throws(() => haveItem(s, 128), RangeError);
  for (let i = 0; i < 11; i++) assert.equal(insertItem(s, 50 + i), true);
  assert.equal(s.itemSlots.length, 15);
  assert.equal(insertItem(s, 70), false); // full: unchanged, no throw
  assert.equal(s.itemSlots.length, 15);
  assert.ok(!s.itemSlots.includes(70));
});

test('removeItemAt removes one slot entry for combine flows', () => {
  const s = createGameState();
  insertItem(s, 10);
  insertItem(s, 20);
  insertItem(s, 30);
  assert.equal(removeItemAt(s, 2), 30); // higher slot first, as native merge
  assert.deepEqual(s.itemSlots, [10, 20]);
  assert.equal(removeItemAt(s, 0), 10);
  assert.deepEqual(s.itemSlots, [20]);
  assert.throws(() => removeItemAt(s, 5), RangeError);
  assert.throws(() => removeItemAt(s, -1), RangeError);
});

test('snapshot/restore round-trips banks; version mismatch rejected', () => {
  const s = createGameState({ clearCount: 0 });
  setSwitchEvent(s, 151, 1);
  setSwitchQuest(s, 13, 1);
  insertItem(s, 41);
  s.useData = [41, 0, -1];
  s.edgeMap = [3, -1, -1, -1];
  const copy = snapshotState(s);
  copy.eventBytes[18] = 0; // bit 151 lives in byte 18
  assert.equal(getSwitchEvent(s, 151), 1); // deep copy
  const back = restoreState(copy);
  assert.equal(getSwitchEvent(back, 151), 0);
  assert.equal(getSwitchQuest(back, 13), 1);
  assert.deepEqual(back.itemSlots, [41]);
  assert.deepEqual(back.useData, [41, 0, -1]);
  assert.deepEqual(back.edgeMap, [3, -1, -1, -1]);
  assert.throws(() => restoreState({ version: 999 }), TypeError);
  assert.throws(() => restoreState(null), TypeError);
  assert.equal(INVENTORY_MAX_SLOTS, 15);
});

test('NPC bank keeps 2-bit motions, never booleanized', () => {
  const s = createGameState();
  writeNpcSwitch(s, 4, 6, 2);
  assert.equal(readNpcSwitch(s, 4, 6), 2);
  assert.equal(readNpcSwitch(s, 4, 5), 0);
  assert.equal(readNpcSwitch(s, 0, 6), 0);
  const back = restoreState(snapshotState(s));
  assert.equal(readNpcSwitch(back, 4, 6), 2);
});
});
