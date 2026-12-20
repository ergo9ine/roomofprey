/**
 * Round-2 Pack 6 regression suite: verifies RoP6PatchPolicy contract, telemetry,
 * all 24 behavioral rules (`ROP6-B01`..`ROP6-B24`) in `'strict-original'` and
 * `'patched'` modes, unconditional JS porting fixes, and 27/27 doc parity.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import * as rop6PolicyMod from '../../../src/packs/rop6/core/patches/policy.js';
import {
  applyRoP6Patch,
  createRoP6PatchPolicy,
  DEFAULT_ROP6_PATCH_POLICY,
  getActiveRoP6PatchPolicy,
  parseRoP6ApprovedIds,
  resolveRoP6PatchPolicy,
  ROP6_BEHAVIORAL_PATCH_IDS,
  ROP6_PATCH_CATALOG,
  ROP6_PATCH_MODES,
  setActiveRoP6PatchPolicy,
  STRICT_ORIGINAL_ROP6_POLICY,
} from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6AudioController } from '../../../src/packs/rop6/core/audio.js';
import { createRoP6Boot, createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6Minigame, ROP6_LOCKPICK_SET23 } from '../../../src/packs/rop6/core/minigames/minigame.js';
import { createRoP6QteModel } from '../../../src/packs/rop6/core/minigames/qte.js';
import { createRoP6ConsoleHooks, createRoP6Net } from '../../../src/packs/rop6/core/net.js';
import { createRoP6OfflineServer } from '../../../src/packs/rop6/core/offline-server.js';
import { createRoP6GameSwitch, rop6IsThisEpisodeNum } from '../../../src/packs/rop6/core/save.js';
import { rop6ArchiveIsAllowedPayload } from '../../../src/packs/rop6/core/save-archive.js';
import {
  mapRoP6FileOfBlock,
  parseRoP6Script,
  parseRoP6ScriptFileMap,
  resolveRoP6Text,
} from '../../../src/packs/rop6/core/script.js';
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6TypingFont } from '../../../src/packs/rop6/core/text-print.js';
import {
  buildRoP6TheaterBundle,
  encodeRoP6TheaterPending,
} from '../../../src/packs/rop6/core/theater-bundle.js';
import { createRoP6TheaterPlay } from '../../../src/packs/rop6/core/theater-play.js';
import { createRoP6TheaterServer } from '../../../src/packs/rop6/core/theater-server.js';
import {
  createRoP6TheaterState,
  parseRoP6TheaterDat,
  ROP6_THEATER_LINK_CAP,
} from '../../../src/packs/rop6/core/theater-state.js';
import { createRoP6EventTimer, roP6TimerDigits, roP6TimerVerbOf } from '../../../src/packs/rop6/core/timer.js';
import { createRoP6Session } from '../../../src/packs/rop6/core/vm.js';
import { parseRoP6CostumeCatalog } from '../../../src/packs/rop6/render/costume.js';
import { planRoP6CostumePaint } from '../../../src/packs/rop6/render/costume-paint.js';
import { beginRoP6SpriteFade, stepRoP6FadeHide } from '../../../src/packs/rop6/render/field-animation.js';
import { planRoP6ImageFont } from '../../../src/packs/rop6/render/frame.js';
import { roP6PortraitSlotTick } from '../../../src/packs/rop6/render/paint.js';
import {
  paintRop6ScenePortraits,
  rop6SyncBootFullViewOption,
  rop6SyncVibFromOptionIntent,
} from '../../../src/packs/rop6/render/play-overlay.js';
import { mirrorRoP6PartsX } from '../../../src/packs/rop6/render/sprite.js';
import {
  layoutRoP6DeviceText,
  parseRoP6TagRuns,
  planRoP6TypingFrame,
} from '../../../src/packs/rop6/render/text.js';
import { ROP6_TRANSFER_COLORS } from '../../../src/packs/rop6/render/transfer-paint.js';
import { rop6PaintActionQteArt } from '../../../src/packs/rop6/render/ui-art-host.js';
import {
  createRoP6ContainerStore,
  createRoP6FetchScheduler,
  createRoP6Ph2Profile,
  createRop6Ph2AssetLoader,
} from '../../../src/packs/rop6/resources/asset-transport.js';
import { mountRoP6BacklogScreen, ROP6_BACKLOG_RECTS } from '../../../src/packs/rop6/ui/backlog.js';
import {
  mountRoP6CollectionScreen,
  roP6CollectionRowsModel,
  ROP6_COLLECTION_MODES,
  ROP6_COLLECTION_RECTS,
  routeRoP6CollectionIntent,
} from '../../../src/packs/rop6/ui/collection.js';
import { createRoP6CostumeStore, mountRoP6CostumeScreen } from '../../../src/packs/rop6/ui/costume.js';
import { roP6TalkLayout, stripRoP6TagBytes } from '../../../src/packs/rop6/ui/dialogue.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { createUiSession } from '../../../src/packs/rop6/ui/input.js';
import { rop6InvenCheckPass } from '../../../src/packs/rop6/ui/inventory-screen.js';
import { mountRoP6MainMenuHub } from '../../../src/packs/rop6/ui/main-menu.js';
import { createRoP6OptionScreen, ROP6_OPTION_BYTE_INDEX } from '../../../src/packs/rop6/ui/options.js';
import { roP6SaveLeg } from '../../../src/packs/rop6/ui/save-load.js';
import { createRoP6ScreenRate } from '../../../src/packs/rop6/ui/screen-rate.js';
import { mountRoP6EpisodeScreen, roP6EpisodeRowsModel } from '../../../src/packs/rop6/ui/screens.js';
import { mountRoP6ShopMenu, ROP6_SHOP_BUY_TASKS } from '../../../src/packs/rop6/ui/shop.js';
import { mountRoP6SummaryScreen, ROP6_SUMMARY_RECTS } from '../../../src/packs/rop6/ui/summary.js';
import { createRoP6TalentUi } from '../../../src/packs/rop6/ui/talent-screen.js';
import { createRoP6SkipAuto } from '../../../src/packs/rop6/ui/talk-extras.js';
import {
  buildRoP6TheaterParamLists,
  createRoP6TheaterParamHold,
  ROP6_THEATER_GATE_OPEN,
  roP6TheaterDecodeParam,
  roP6TheaterEditTarget,
  roP6TheaterWithSubType,
} from '../../../src/packs/rop6/ui/theater-editor-schema.js';
import {
  createRoP6TheaterContainer,
  createRoP6TheaterScrollBar,
  mountRoP6Theater,
} from '../../../src/packs/rop6/ui/theater.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const GAMEUI_DIR = path.join(ASSETS6, 'blobs', 'gameui.png');
const SURFACE = Object.freeze({ width: 1280, height: 768 });

const EXPECTED_IDS = Array.from(
  { length: 24 },
  (_, i) => `ROP6-B${String(i + 1).padStart(2, '0')}`,
);

const EXPECTED_POLICY_EXPORTS = Object.freeze([
  'DEFAULT_ROP6_PATCH_POLICY',
  'ROP6_BEHAVIORAL_PATCH_IDS',
  'ROP6_PATCH_CATALOG',
  'ROP6_PATCH_MODES',
  'STRICT_ORIGINAL_ROP6_POLICY',
  'applyRoP6Patch',
  'createRoP6PatchPolicy',
  'getActiveRoP6PatchPolicy',
  'parseRoP6ApprovedIds',
  'resolveRoP6PatchPolicy',
  'setActiveRoP6PatchPolicy',
]);

const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const readGameUiBlob = (name) => new Uint8Array(fs.readFileSync(path.join(GAMEUI_DIR, name)));

let cachedTables = null;
function getTables() {
  if (!cachedTables) {
    cachedTables = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin'))));
  }
  return cachedTables;
}

let cachedBootP = null;
function getBoot() {
  if (!cachedBootP) {
    cachedBootP = createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  }
  return cachedBootP;
}

let cachedCatalog = null;
function getCostumeCatalog() {
  if (!cachedCatalog) {
    const dir = path.join(ASSETS6, 'blobs', 'costume.png');
    const info = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
    const records = [];
    for (let k = 0; k < 28; k += 1) records.push(new Uint8Array(fs.readFileSync(path.join(dir, `1_${k}.bin`))));
    cachedCatalog = parseRoP6CostumeCatalog({ info, records });
  }
  return cachedCatalog;
}

function mkPolicies() {
  const fired = [];
  const strict = createRoP6PatchPolicy('strict-original', null, { onPatchFired: (e) => fired.push(e) });
  const patched = createRoP6PatchPolicy('patched', null, { onPatchFired: (e) => fired.push(e) });
  return { fired, strict, patched, reset: () => { fired.length = 0; } };
}

function u16le(v) {
  return [v & 0xff, (v >>> 8) & 0xff];
}

function u32le(v) {
  return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
}

function synthCmd(op, fwd, args = [], argc = 0) {
  const h = new Uint8Array(8 + fwd);
  h[0] = op & 0xff;
  h[1] = (op >> 8) & 0xff;
  h[2] = fwd;
  h[7] = argc;
  for (let i = 0; i < args.length; i += 1) h[8 + i] = args[i] & 0xff;
  return h;
}

function encodeSynthBlocks(blocks, strings = []) {
  const parts = [];
  let prevFwd = 0;
  const push = (h) => { h[3] = prevFwd; prevFwd = h[2]; parts.push(h); };
  for (const blk of blocks) {
    push(synthCmd(1, 4, u32le(blk.id)));
    for (const c of blk.cmds) push(c);
  }
  const cmdLen = parts.reduce((a, p) => a + p.length, 0);
  const enc = new TextEncoder();
  const strChunks = [];
  const offsets = [];
  let strLen = 0;
  for (const s of strings) {
    offsets.push(strLen);
    const b = enc.encode(s);
    const z = new Uint8Array(b.length + 1);
    z.set(b, 0);
    strChunks.push(z);
    strLen += z.length;
  }
  const stream = new Uint8Array(cmdLen + Math.max(1, strLen));
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  for (const z of strChunks) { stream.set(z, at); at += z.length; }
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  return {
    offsets,
    boot: {
      chunks: new Map([
        [1, { stream: ranges, bank: 0 }],
        [2, { stream, bank: cmdLen }],
      ]),
      gameSwitch: createRoP6GameSwitch({}),
      entry: { note: 'synthetic round2 test boot' },
      ctx2dOf: () => null,
    },
  };
}

function encodeSynthBoot(sceneCmds, strings = []) {
  return encodeSynthBlocks([{ id: 1000, cmds: sceneCmds }], strings);
}

function extractBlockTexts(bootObj, blockId) {
  const c1 = bootObj.chunks.get(1);
  const fmap = parseRoP6ScriptFileMap(c1.stream.subarray(c1.bank));
  const m = mapRoP6FileOfBlock(fmap, blockId);
  const chunk = bootObj.chunks.get((m.file ?? m) + 1);
  let markers = 0;
  let at = 0;
  while (at < chunk.bank) {
    if ((chunk.stream[at] | (chunk.stream[at + 1] << 8)) === 1) markers += 1;
    at += 8 + chunk.stream[at + 2];
  }
  const { blocks } = parseRoP6Script(chunk.stream, { bank: chunk.bank, count: markers });
  const blk = blocks.find((b) => b.id === blockId);
  const texts = [];
  for (const cmd of blk.commands) {
    if (cmd.op !== 64) continue;
    const off = new DataView(chunk.stream.buffer, chunk.stream.byteOffset + cmd.at + 12, 4).getUint32(0, true);
    const t = resolveRoP6Text(chunk.stream, chunk.bank, off);
    if (typeof t.text === 'string') texts.push(t.text);
  }
  return texts;
}

function makeAudioElFactory() {
  const created = [];
  return {
    created,
    createAudioElement: () => {
      const el = { src: '', loop: false, volume: 1, playCount: 0, paused: false, play() { this.playCount += 1; }, pause() { this.paused = true; } };
      created.push(el);
      return el;
    },
  };
}

function makeFakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    keys: () => [...m.keys()],
  };
}

function mountTheaterPair(patchPolicy, { seed, patchResponse } = {}) {
  const infoBytes = readGameUiBlob('0.bin');
  const blobs = {};
  for (let id = 43; id <= 56; id += 1) blobs[id] = readGameUiBlob(`1_${id - 1}.bin`);
  const st = createRoP6TheaterState();
  const rawSrv = createRoP6TheaterServer(st, {
    cash: 0,
    buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
  });
  if (seed) seed(rawSrv);
  const server = patchResponse
    ? {
      request(route, params) {
        const res = rawSrv.request(route, params);
        return patchResponse(route, res) ?? res;
      },
    }
    : rawSrv;
  const tm = mountRoP6Theater({
    blobs, infoBytes, server, play: { createRoP6TheaterPlay },
    tables: getTables(), gate: ROP6_THEATER_GATE_OPEN, patchPolicy,
  });
  tm.enter();
  return { tm, server: rawSrv };
}

function buildMiniFttContainer(payloadBytes) {
  const total = 32 + payloadBytes.length;
  const buf = new Uint8Array(total);
  const dv = new DataView(buf.buffer);
  buf[0] = 0x66; buf[1] = 0x74; buf[2] = 0x74; buf[3] = 0x00; // 'ftt\0'
  dv.setUint32(4, 0, true);
  dv.setUint32(8, total, true);
  buf[12] = 0; // FTT_TAG_DIR
  dv.setUint16(14, 1, true); // count = 1
  dv.setUint32(16, 0, true); // child[0] offset = 0 (at byte 20)
  buf[20] = 1; // FTT_TAG_FILE
  dv.setUint32(24, (payloadBytes.length << 8) >>> 0, true); // codec=0 RAW
  dv.setUint32(28, payloadBytes.length, true);
  buf.set(payloadBytes, 32);
  return buf;
}

// ---------------------------------------------------------------------------
// 1. RoP6PatchPolicy contract, overrides, URL resolution, stack & telemetry
// ---------------------------------------------------------------------------

test('RoP6PatchPolicy contract, 11 exports, overrides, URL resolution, active stack, and telemetry', () => {
  assert.deepEqual(Object.keys(rop6PolicyMod).sort(), EXPECTED_POLICY_EXPORTS);
  assert.deepEqual(ROP6_PATCH_MODES, ['strict-original', 'patched']);
  assert.equal(Object.isFrozen(ROP6_PATCH_MODES), true);
  assert.deepEqual(ROP6_BEHAVIORAL_PATCH_IDS, EXPECTED_IDS);
  assert.deepEqual(Object.keys(ROP6_PATCH_CATALOG), EXPECTED_IDS);
  assert.equal(Object.isFrozen(ROP6_PATCH_CATALOG), true);
  for (const id of EXPECTED_IDS) {
    assert.equal(Object.isFrozen(ROP6_PATCH_CATALOG[id]), true);
    assert.equal(ROP6_PATCH_CATALOG[id].id, id);
  }
  assert.equal(DEFAULT_ROP6_PATCH_POLICY.pack, 'rop6');
  assert.equal(DEFAULT_ROP6_PATCH_POLICY.mode, 'patched');
  assert.equal(DEFAULT_ROP6_PATCH_POLICY.isStrictOriginal, false);
  assert.equal(STRICT_ORIGINAL_ROP6_POLICY.pack, 'rop6');
  assert.equal(STRICT_ORIGINAL_ROP6_POLICY.mode, 'strict-original');
  assert.equal(STRICT_ORIGINAL_ROP6_POLICY.isStrictOriginal, true);

  assert.deepEqual(parseRoP6ApprovedIds('ROP6-B01+ROP6-B24+ROP6-B01'), ['ROP6-B01', 'ROP6-B24']);
  assert.throws(() => createRoP6PatchPolicy('bogus'), RangeError);
  assert.throws(() => createRoP6PatchPolicy('patched', 'bad'), TypeError);
  assert.throws(() => createRoP6PatchPolicy('patched', { BAD: true }), RangeError);
  assert.throws(() => createRoP6PatchPolicy('patched', { 'ROP6-B01': 1 }), TypeError);
  assert.throws(() => setActiveRoP6PatchPolicy({}), TypeError);

  const patchedOff = createRoP6PatchPolicy('patched', { 'ROP6-B01': false });
  assert.equal(patchedOff.isEnabled('ROP6-B01'), false);
  assert.equal(patchedOff.isEnabled('ROP6-B02'), true);

  const strictOn = createRoP6PatchPolicy('strict-original', { 'ROP6-B01': true });
  assert.equal(strictOn.isStrictOriginal, false);
  assert.equal(strictOn.isEnabled('ROP6-B01'), true);
  assert.equal(strictOn.isEnabled('ROP6-B02'), false);

  assert.equal(resolveRoP6PatchPolicy({ search: '?patchMode=strict-original' }), STRICT_ORIGINAL_ROP6_POLICY);
  assert.equal(resolveRoP6PatchPolicy({ search: '?patch=strict-original' }), STRICT_ORIGINAL_ROP6_POLICY);
  assert.equal(resolveRoP6PatchPolicy({ search: '?patch=original' }), STRICT_ORIGINAL_ROP6_POLICY);
  assert.equal(resolveRoP6PatchPolicy({ search: '?patchMode=patched' }), DEFAULT_ROP6_PATCH_POLICY);

  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(strictOn);
  try {
    assert.equal(getActiveRoP6PatchPolicy(), strictOn);
    setActiveRoP6PatchPolicy(null);
    assert.equal(getActiveRoP6PatchPolicy(), DEFAULT_ROP6_PATCH_POLICY);
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }

  const p = mkPolicies();
  assert.equal(applyRoP6Patch(p.strict, 'ROP6-B01', 'site.test', { n: 1 }), false);
  assert.equal(p.fired.length, 0);
  assert.equal(applyRoP6Patch(p.patched, 'ROP6-B01', 'site.test', { n: 2 }), true);
  assert.equal(p.fired.length, 1);
  assert.deepEqual(p.fired[0], { id: 'ROP6-B01', site: 'site.test', detail: { n: 2 } });
});

// ---------------------------------------------------------------------------
// 2. Dual-mode behavioral rules ROP6-B01 .. ROP6-B24
// ---------------------------------------------------------------------------

test('ROP6-B01: real shipped 55107 & 233027 invalid inline 0x07 preserves UTF-8 & ASCII in patched vs consumes in strict', async () => {
  const b = await getBoot();
  const s55107 = extractBlockTexts(b, 55107).find((t) => t.includes('\x07에'));
  const s233027 = extractBlockTexts(b, 233027).find((t) => t.includes('\x07C'));
  assert.ok(s55107 && s233027, 'shipped 55107/233027 invalid 0x07 strings present');

  const p = mkPolicies();
  const strict55 = stripRoP6TagBytes(s55107, { patchPolicy: p.strict });
  const strict233 = stripRoP6TagBytes(s233027, { patchPolicy: p.strict });
  const enc = new TextEncoder();
  const runsStrict = parseRoP6TagRuns(enc.encode(s233027), { patchPolicy: p.strict });
  assert.ok(!strict55.includes('에 버튼'), `strict swallows 0xEC lead byte: ${strict55}`);
  assert.equal(strict233, '3 F5 M6..');
  assert.equal(runsStrict.tagBytes.has(1), true);
  assert.equal(p.fired.length, 0);

  const patched55 = stripRoP6TagBytes(s55107, { patchPolicy: p.patched });
  const patched233 = stripRoP6TagBytes(s233027, { patchPolicy: p.patched });
  const runsPatched = parseRoP6TagRuns(enc.encode(s233027), { patchPolicy: p.patched });
  const layPatched = roP6TalkLayout({ nameId: -1, voice: -1, text: s233027, typing: false, ack: true, align: 0, inputMode: 1, autoTimer: 0 }, { width: 400, height: 12, patchPolicy: p.patched });
  assert.ok(patched55.includes('에 버튼을 끼워 놓았다.'));
  assert.equal(patched233, 'C3 F5 M6..');
  assert.equal(layPatched.plain, 'C3 F5 M6..');
  assert.equal(runsPatched.tagBytes.has(1), false);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B01'));
});

test('ROP6-B02: missing op3 target (real 1->1001 & caller tail) pops return frame in patched vs leaks in strict', async () => {
  const b = await getBoot();
  const p = mkPolicies();

  // Real shipped block 1 -> op3(1001) (absent target)
  const runReal1 = (pol) => {
    const s = createRoP6Session({ chunks: b.chunks, tables: b.tables, patchPolicy: pol });
    s.fireBlock(1);
    s.tick();
    return s;
  };
  runReal1(p.strict);
  assert.equal(p.fired.length, 0);
  runReal1(p.patched);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B02'));

  // Synthetic caller tail proves orphan frame re-runs caller tail under strict vs once under patched
  p.reset();
  const { boot: sb } = encodeSynthBoot([
    synthCmd(3, 4, u32le(9999), 1),
    synthCmd(39, 4, [5, 0, 0, 0]),
    synthCmd(2, 0),
  ]);
  const runTail = (pol) => {
    const s = createRoP6Session({ chunks: sb.chunks, patchPolicy: pol });
    s.fireBlock(1000);
    s.tick();
    return s.takeEvents().filter((e) => e.k === 'text-color').length;
  };
  assert.equal(runTail(p.strict), 2, 'strict leaks return frame and re-runs op39 tail');
  assert.equal(p.fired.length, 0);
  assert.equal(runTail(p.patched), 1, 'patched pops return frame so op39 runs once');
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B02'));
});

test('ROP6-B03: startEpisode resets Event+8 defOffsetLock in patched vs preserves stale lock in strict', async () => {
  const b = await getBoot();
  const p = mkPolicies();
  const runScenario = (pol) => {
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, patchPolicy: pol });
    loop.startBlock(2100);
    for (let i = 0; i < 200; i += 1) {
      const st = loop.tick();
      const waits = st.waits || [];
      if (waits.includes('text')) loop.advanceText();
      else if (waits.includes('choice')) loop.answerChoice(0);
      if (loop.defOffsetState().defLocked) break;
      if (st.status !== 'running' && st.status !== 'cross') break;
    }
    assert.equal(loop.defOffsetState().defLocked, true);
    loop.startEpisode({ epiNum: 0, goalIdx: 0 });
    return loop.defOffsetState();
  };

  assert.equal(runScenario(p.strict).defLocked, true);
  assert.equal(p.fired.length, 0);
  assert.equal(runScenario(p.patched).defLocked, false);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B03'));
});

test('ROP6-B04: real shipped block 372063 op129 slot=8 blocked in patched vs emitted OOB in strict', async () => {
  const b = await getBoot();
  const p = mkPolicies();
  const run372063 = (pol) => {
    const s = createRoP6Session({ chunks: b.chunks, tables: b.tables, patchPolicy: pol });
    s.fireBlock(372063);
    const talks = [];
    for (let i = 0; i < 40; i += 1) {
      const r = s.tick();
      for (const e of s.takeEvents()) if (e.k === 'talk-char') talks.push(e);
      if (r.waits?.includes('text')) s.advanceText();
      else if (r.waits?.includes('field')) s.resolveField();
      else if (r.waits?.includes('camera')) s.resolveCamera();
      else if (r.waits?.includes('obj')) s.resolveObj();
      else if (r.state === 'done' || r.state === 'idle') break;
    }
    return talks;
  };

  const strictTalks = run372063(p.strict);
  assert.ok(strictTalks.some((e) => e.talk?.slot === 8), 'strict emits slot=8 OOB');
  assert.equal(p.fired.length, 0);

  const patchedTalks = run372063(p.patched);
  assert.ok(!patchedTalks.some((e) => e.talk?.slot === 8), 'patched drops slot=8');
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B04'));
});

test('ROP6-B05: Inventory full insertItem rc, armedSlot decrement on earlier removeSlotIdx, and consecutive duplicates', () => {
  const p = mkPolicies();
  const fullCmds = [];
  for (let i = 1; i <= 10; i += 1) fullCmds.push(synthCmd(109, 4, [...u16le(i), 0, 0]));
  fullCmds.push(synthCmd(2, 0));
  const { boot: sbFull } = encodeSynthBoot(fullCmds);

  const runFull = (pol) => {
    const s = createRoP6Session({ chunks: sbFull.chunks, patchPolicy: pol });
    s.fireBlock(1000);
    s.tick();
    return s.itemState().slots.length;
  };
  assert.equal(runFull(p.strict), 9);
  assert.equal(p.fired.length, 0);
  assert.equal(runFull(p.patched), 9);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B05' && e.site === 'vm.insertItemFullReturn'));

  p.reset();
  const { boot: sbOps } = encodeSynthBlocks([
    {
      id: 1000,
      cmds: [
        synthCmd(109, 4, [...u16le(1), 0, 0]),
        synthCmd(109, 4, [...u16le(5), 0, 0]),
        synthCmd(109, 4, [...u16le(5), 0, 0]),
        synthCmd(109, 4, [...u16le(9), 0, 0]),
        synthCmd(2, 0),
      ],
    },
    { id: 1001, cmds: [synthCmd(110, 4, [...u16le(1), 0, 0]), synthCmd(2, 0)] },
    { id: 1002, cmds: [synthCmd(110, 4, [...u16le(5), 0, 0]), synthCmd(2, 0)] },
  ]);
  const runCursorAndDup = (pol) => {
    const s = createRoP6Session({ chunks: sbOps.chunks, patchPolicy: pol });
    s.fireBlock(1000); s.tick();
    s.useSpecificItem(9); // armedSlot = 3
    s.fireBlock(1001); s.tick(); // removes item 1 at slot 0 -> armedSlot should decrement 3 -> 2
    const armedAfter = s.itemState().cursor.armedSlot;
    s.fireBlock(1002); s.tick(); // removes consecutive duplicates [5, 5]
    return { armedAfter, slots: s.itemState().slots };
  };
  assert.deepEqual(runCursorAndDup(p.strict), { armedAfter: 3, slots: [5, 9] });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runCursorAndDup(p.patched), { armedAfter: 2, slots: [9] });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B05' && e.site === 'vm.removeSlotIdxArmedDecrement'));
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B05' && e.site === 'vm.removeItemIdxConsecutiveDup'));
});

test('ROP6-B06: rop6InvenCheckPass guards itemIdx < 0 before SET_11 lookup in patched vs reads pre-buffer OOB in strict', () => {
  const p = mkPolicies();
  const stride = 28;
  const buf = new ArrayBuffer(stride * 3);
  const dv = new DataView(buf);
  dv.setInt16(0x16, 7, true); // sits at offset -stride + 0x16 relative to rows starting at byteOffset = stride
  const fakeTables = {
    sheets: { SET_11: { count: 2, stride, rows: new Uint8Array(buf, stride, stride * 2) } },
  };
  assert.equal(rop6InvenCheckPass(fakeTables, -1, 1, [7], { patchPolicy: p.strict }), 0);
  assert.equal(p.fired.length, 0);
  assert.equal(rop6InvenCheckPass(fakeTables, -1, 1, [7], { patchPolicy: p.patched }), -1);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B06'));
});

test('ROP6-B07: GameSwitch::DeletePassChar bounds 4-byte shift (no events[0] OOB) and guards idx < 0', () => {
  const p = mkPolicies();
  const runDel = (pol, idx) => {
    const gs = createRoP6GameSwitch({ patchPolicy: pol });
    gs.flags68[0] = 1;
    gs.flags68[1] = 2;
    gs.flags6a[0] = 0xff;
    gs.flags6a[1] = 20;
    gs.events[0] = 0x5a;
    gs.deletePassChar(idx);
    return { c: [...gs.flags68], m: [...gs.flags6a] };
  };

  // idx=1 in strict reads events[0] (0x5a) into flags6a[1] when flags6a[0]===0xff triggers early exit
  assert.deepEqual(runDel(p.strict, 1), { c: [1, 0xff], m: [0xff, 0x5a] });
  assert.deepEqual(runDel(p.strict, -1), { c: [1, 0xff], m: [0xff, 1] });
  assert.equal(p.fired.length, 0);

  assert.deepEqual(runDel(p.patched, 1), { c: [1, 0xff], m: [0xff, 1] });
  assert.deepEqual(runDel(p.patched, -1), { c: [1, 2], m: [0xff, 20] });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B07'));
});

test('ROP6-B08: save failure / saveLocked reports SET_07 row 185 in patched vs false-OK row 184 in strict', async () => {
  const b = await getBoot();
  const p = mkPolicies();
  assert.equal(roP6SaveLeg({ netOk: true, saveOk: false, patchPolicy: p.strict }).row, 184);
  assert.equal(p.fired.length, 0);
  assert.equal(roP6SaveLeg({ netOk: true, saveOk: false, patchPolicy: p.patched }).row, 185);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B08'));

  p.reset();
  const runLocked = (pol) => {
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: makeFakeStorage(), patchPolicy: pol });
    loop.setSaveLock(1);
    return loop.saveManual({ netOk: true });
  };
  assert.equal(runLocked(p.strict).popup.row, 184);
  assert.equal(p.fired.length, 0);
  assert.equal(runLocked(p.patched).popup.row, 185);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B08'));
});

test('ROP6-B09: GetChallengeCnt isMaxed, ShowChallPop threshold crossing, AddSmallGoal 7-slot guard, IsThisEpisodeNum < 200', () => {
  const p = mkPolicies();
  const tiers = [3, 10, -1];
  const runChecks = (pol) => {
    const gs = createRoP6GameSwitch({ patchPolicy: pol });
    const cross = gs.addChallengeCnt(5, 5, tiers); // jumps 0 -> 5 crossing tier 3
    gs.setChallengeGrade(5, 1); // maxGrade is 1 (tier 10)
    gs.addChallengeCnt(5, 10, tiers); // curCnt >= 10
    const maxed = gs.getChallengeCnt(5, tiers).isMaxed;
    for (let k = 0; k < 7; k += 1) gs.addSmallGoalIdx(100 + k);
    const fullSlot = gs.addSmallGoalIdx(999);
    const slot0 = new DataView(gs.tailBlock.buffer, gs.tailBlock.byteOffset, gs.tailBlock.byteLength).getInt16(0, true);
    const epi200 = rop6IsThisEpisodeNum(200, { patchPolicy: pol });
    return { popupCrossed: cross.popupCrossed, maxed, fullSlot, slot0, epi200 };
  };

  assert.deepEqual(runChecks(p.strict), { popupCrossed: false, maxed: false, fullSlot: 0, slot0: 999, epi200: true });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runChecks(p.patched), { popupCrossed: true, maxed: true, fullSlot: -1, slot0: 100, epi200: false });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B09'));
});

test('ROP6-B10: roP6TimerDigits inclusive div <= rem fixes 60000ms, 1000ms, 10ms exact boundaries', () => {
  const p = mkPolicies();
  assert.deepEqual(roP6TimerDigits(60000, { patchPolicy: p.strict }), ['00', '60', '00']);
  assert.deepEqual(roP6TimerDigits(1000, { patchPolicy: p.strict }), ['00', '00', '100']);
  assert.deepEqual(roP6TimerDigits(10, { patchPolicy: p.strict }), ['00', '00', '00']);
  assert.equal(p.fired.length, 0);

  assert.deepEqual(roP6TimerDigits(60000, { patchPolicy: p.patched }), ['01', '00', '00']);
  assert.deepEqual(roP6TimerDigits(1000, { patchPolicy: p.patched }), ['00', '01', '00']);
  assert.deepEqual(roP6TimerDigits(10, { patchPolicy: p.patched }), ['00', '00', '01']);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B10'));
});

test('ROP6-B11: EventTimer LoadTimerData preserves sub-second ms & initialMs and gates checkpoint to slot 2', () => {
  const p = mkPolicies();
  const payload = {
    initialMs: [5000, -1, 10000],
    remainingMs: [500, -1, 1500],
    show: [1, 0, 1],
    script: [111, -1, 222],
  };
  const runLoad = (pol) => {
    const t = createRoP6EventTimer({ patchPolicy: pol });
    t.loadData(payload, 0);
    const v0 = t.view(0, 0, { on: true });
    const v2 = t.view(2, 0, { on: true });
    t.init(-1);
    t.start(1, 5, 333, false, 0);
    t.setCheckPoint(5, 444);
    const cp1 = t.step(1, 0, { on: true, draw: false }).checkpoint ?? null;
    return { stale0: v0.stale, rem0: v0.remainingMs, init0: v0.initialMs, rem2: v2.remainingMs, init2: v2.initialMs, cp1 };
  };

  const sStrict = runLoad(p.strict);
  assert.equal(sStrict.stale0, true);
  assert.equal(sStrict.rem2, 1000);
  assert.equal(sStrict.init2, 1000);
  assert.deepEqual(sStrict.cp1, { idx: 1, script: 444 });
  assert.equal(p.fired.length, 0);

  const sPatched = runLoad(p.patched);
  assert.equal(sPatched.stale0, false);
  assert.equal(sPatched.rem0, 500);
  assert.equal(sPatched.init0, 5000);
  assert.equal(sPatched.rem2, 1500);
  assert.equal(sPatched.init2, 10000);
  assert.equal(sPatched.cp1, null);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B11'));
});

test('m2-p6: EventTimer::AddTimer @T 0x1b2fdc — flag-signed delta, total<=0 guard, zero clamp; verb decoding for ops214/215/216', () => {
  const t = createRoP6EventTimer({});
  assert.equal(t.addTimer(1, 15, true).added, false, 'unarmed slot (total -1) no-ops (@T 0x1b30bc-c2)');
  t.start(1, 30, 999, false, 0);
  assert.equal(t.snapshot()[1].totalMs, 30000);
  assert.deepEqual(t.addTimer(1, 15, true), { added: true, totalMs: 45000 }, 'flag true adds deltaSec*1000');
  assert.deepEqual(t.addTimer(1, -5, true), { added: true, totalMs: 40000 }, 'negative delta subtracts');
  assert.deepEqual(t.addTimer(1, 10, false), { added: true, totalMs: 30000 }, 'flag false applies -deltaMs (the limit -1 leg)');
  assert.equal(t.snapshot()[1].initialMs, 30000, 'AddTimer never touches initialMs');
  assert.deepEqual(t.addTimer(1, -100, true), { added: true, totalMs: 0 }, 'a non-positive result clamps to 0 (@T 0x1b313a-4c)');
  assert.equal(t.addTimer(1, 5, true).added, false, 'total 0 now refuses further adds');
  assert.equal(t.addTimer(9, 5, true).refused !== undefined, true, 'bad slot refuses by name');
  assert.equal(t.addTimer(1, 1.5, true).refused !== undefined, true, 'non-integer delta refuses by name');
  // The vm verb decode (timer.js roP6TimerVerbOf): op214 slot is hardcoded 2
  // (@T 0x19b0cc), flag = (s16@8 == 1); op215 flag 0 / op216 flag 1.
  assert.deepEqual(roP6TimerVerbOf({ k: 'timer', op: 214, args: [1, 15] }), { verb: 'add', idx: 2, sec: 15, flag: true });
  assert.deepEqual(roP6TimerVerbOf({ k: 'timer', op: 214, args: [0, 15] }), { verb: 'add', idx: 2, sec: 15, flag: false });
  assert.deepEqual(roP6TimerVerbOf({ k: 'timer', op: 214, args: [1, 0xfff6] }), { verb: 'add', idx: 2, sec: -10, flag: true }, 'delta is s16 sign-extended');
  assert.deepEqual(roP6TimerVerbOf({ k: 'timer', op: 215, args: [45, 902] }), { verb: 'checkpoint', sec: 45, script: 902, flag: 0 });
  assert.deepEqual(roP6TimerVerbOf({ k: 'timer', op: 216, args: [30, 777] }), { verb: 'checkpoint', sec: 30, script: 777, flag: 1 });
});

test('ROP6-B12: timed choice confirmation stops timer slot 0 and rejects timeoutChoice once confirmLocked', () => {
  const p = mkPolicies();
  const { boot: sb } = encodeSynthBoot(
    [
      synthCmd(100, 8, [...u16le(1), 0, 0, ...u16le(5), ...u16le(99)]), // timed 5s, defaultBranch 99
      synthCmd(102, 8, [...u32le(0), ...u32le(11)]),
      synthCmd(102, 8, [...u32le(2), ...u32le(22)]),
      synthCmd(103, 0),
      synthCmd(2, 0),
    ],
    ['A', 'B'],
  );
  const runChoiceRace = (pol) => {
    const s = createRoP6Session({ chunks: sb.chunks, patchPolicy: pol });
    s.fireBlock(1000);
    s.tick();
    s.takeEvents();
    s.releaseChoiceRow(0); // timed choice starts highlighted at 0 -> confirms immediately
    const confirmEv = s.takeEvents().find((e) => e.k === 'select-confirm');
    const timeoutRes = s.timeoutChoice();
    return { stopTimer: !!confirmEv?.stopTimer, timeoutRes };
  };

  assert.deepEqual(runChoiceRace(p.strict), { stopTimer: false, timeoutRes: null });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runChoiceRace(p.patched), { stopTimer: true, timeoutRes: 'choice-confirm-locked' });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B12'));
});

test('ROP6-B13: EFont DrawTypingString budget=0 preLines, empty line stall, skip pageBase, and lineW spill', () => {
  const p = mkPolicies();
  const runFont = (pol) => {
    const f = createRoP6TypingFont({ patchPolicy: pol });
    f.setTyping({ widths: [40, 40, 40, 40, 40, 40], linesPerPage: 8, pixel: 0 });
    const fullFrame = f.draw();
    f.setTyping({ widths: [0, 30], linesPerPage: 2, pixel: 10 });
    f.draw();
    const afterEmptyCur = f.snapshot().curLine;
    f.setTyping({ widths: [20, 20, 20, 20, 20, 20], linesPerPage: 8, pixel: 10 });
    f.setInputTypingSkip(true);
    const skipBase = f.snapshot().pageBase;
    const bytes = new TextEncoder().encode('AAAA BBBB');
    const lay = layoutRoP6DeviceText(bytes, { maxWidth: 40, advance: () => 10, slot: 0 });
    const plan = planRoP6TypingFrame(bytes, lay, { blockLines: 2, preLines: null, rows: [{ line: 0, row: 0, reveal: 60 }] }, { slot: 0, patchPolicy: pol });
    return { preLines: fullFrame.preLines, afterEmptyCur, skipBase, row0Glyphs: plan.lines[0].glyphs.length };
  };

  const sStrict = runFont(p.strict);
  assert.equal(sStrict.preLines, 6);
  assert.equal(sStrict.afterEmptyCur, 0);
  assert.equal(sStrict.skipBase, 4);
  assert.equal(sStrict.row0Glyphs, 5, 'strict spills 2 glyphs from row 1 onto 3-glyph row 0');
  assert.equal(p.fired.length, 0);

  const sPatched = runFont(p.patched);
  assert.equal(sPatched.preLines, null);
  assert.equal(sPatched.afterEmptyCur, 1);
  assert.equal(sPatched.skipBase, 0);
  assert.equal(sPatched.row0Glyphs, 3);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B13'));
});

test('ROP6-B14: EventAuto resets autoFrames on Auto toggle OFF/ON and gates tickAuto on this.auto', () => {
  const p = mkPolicies();
  const runAuto = (pol) => {
    const ctl = createRoP6SkipAuto({ patchPolicy: pol });
    ctl.changeAutoMode(false); // ON
    const onFrames = ctl.autoFrames;
    ctl.armAutoFrames();
    for (let i = 0; i < 15; i += 1) ctl.tickAuto();
    ctl.changeAutoMode(false); // OFF
    const offFrames = ctl.autoFrames;
    const tickOff = ctl.tickAuto();
    return { onFrames, offFrames, afterTickOff: ctl.autoFrames, tickOffEnd: tickOff.end };
  };

  assert.deepEqual(runAuto(p.strict), { onFrames: 0, offFrames: 15, afterTickOff: 14, tickOffEnd: false });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runAuto(p.patched), { onFrames: 30, offFrames: 0, afterTickOff: 0, tickOffEnd: false });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B14'));
});

test('ROP6-B15: cflUi ProcessInputEvent_Touch checks 0x18000 before isAreaInner on release', () => {
  const p = mkPolicies();
  const child = { offset: 100, kind: 1, kindName: 'Panel', idWord: 0x4001, x: 10, y: 10, w: 50, h: 50, children: [] };
  const parent = { offset: 50, kind: 1, kindName: 'Container', idWord: 0x4001, x: 0, y: 0, w: 100, h: 100, children: [child] };
  const form = { header: { idWord: 0, x: 0, y: 0, w: 1280, h: 768 }, children: [parent] };
  const wiring = new Map([[parent, { event: 1, handler: 'OnKeypress/Parent', panel: 'Parent' }]]);

  const sStrict = createUiSession(form, { wiring, patchPolicy: p.strict });
  sStrict.press(20, 20);
  child.idWord = 0x8001; // hidden mid-press
  assert.equal(sStrict.release(500, 500).status, 'fire');
  assert.equal(p.fired.length, 0);

  child.idWord = 0x4001;
  const sPatched = createUiSession(form, { wiring, patchPolicy: p.patched });
  sPatched.press(20, 20);
  child.idWord = 0x8001;
  assert.equal(sPatched.release(500, 500).status, 'drag-end');
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B15'));
});

test('ROP6-B16: ScreenRateMenu validates type in {0, 1} and clamps corrupt initial fullview', () => {
  const p = mkPolicies();
  const sStrict = createRoP6ScreenRate({ fullview: 99, patchPolicy: p.strict });
  assert.equal(sStrict.selected, -1);
  assert.ok(sStrict.decide().refusal);
  assert.equal(sStrict.select(5).changed, true);
  assert.equal(sStrict.selected, 5);
  assert.equal(p.fired.length, 0);

  const sPatched = createRoP6ScreenRate({ fullview: 99, patchPolicy: p.patched });
  assert.equal(sPatched.selected, 0);
  assert.equal(sPatched.decide().k, 'screenrate-decision');
  assert.equal(sPatched.select(5).changed, false);
  assert.equal(sPatched.selected, 0);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B16'));
});

test('ROP6-B17: Sprite Hide fade starts from curAlpha and EventCutIn separates per-slot pctX/alpha', async () => {
  const p = mkPolicies();
  const hideStrict = beginRoP6SpriteFade(0, 10, { curAlpha: 100, patchPolicy: p.strict });
  assert.deepEqual(stepRoP6FadeHide(hideStrict, { patchPolicy: p.strict }), { done: true, alpha: 0, show: 0 });
  assert.equal(p.fired.length, 0);

  const hidePatched = beginRoP6SpriteFade(0, 10, { curAlpha: 100, patchPolicy: p.patched });
  assert.deepEqual(stepRoP6FadeHide(hidePatched, { patchPolicy: p.patched }), { done: false, alpha: 90, show: 1 });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B17'));

  // EventCutIn dual-slot pctX separation
  p.reset();
  const tables = getTables();
  const s11 = tables.sheets.SET_11;
  const dv11 = new DataView(s11.rows.buffer, s11.rows.byteOffset, s11.rows.byteLength);
  let slot1ImgIdx = -1;
  for (let i = 0; i < s11.count; i += 1) {
    if (dv11.getInt16(i * s11.stride + 18, true) >= 0) { slot1ImgIdx = i; break; }
  }
  assert.ok(slot1ImgIdx >= 0, 'shipped SET_11 has valid slot-1 cut-in image index');
  const { boot: sb } = encodeSynthBoot([
    synthCmd(190, 4, [...u16le(1), ...u16le(1)]),
    synthCmd(191, 4, [1, 25, ...u16le(slot1ImgIdx)]),
    synthCmd(2, 0),
  ]);
  const runCutIn = (pol) => {
    const loop = createRoP6PlayLoop({ boot: sb, tables, surface: SURFACE, patchPolicy: pol });
    loop.startBlock(1000);
    for (let i = 0; i < 6; i += 1) {
      loop.tick();
      if (loop.cutInState().some((c) => c.slot === 1)) break;
    }
    return loop.cutInState().find((c) => c.slot === 1)?.pctX;
  };
  assert.equal(runCutIn(p.strict), 50);
  assert.equal(p.fired.length, 0);
  assert.equal(runCutIn(p.patched), 25);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B17'));
});

test('ROP6-B18: QTE separates TDown from TMove, accumulates multi-poll cut advance, and lets bar>=100 win timeout tie', () => {
  const p = mkPolicies();
  const runQte = (pol) => {
    // 1) Same-frame TDown inside + TMove outside on tab (default ring center is 640,384)
    const tab = createRoP6QteModel(
      { kind: 'tab', budget: 30, win: 1, lose: 2 },
      { radius: 80, surfaceW: 1280, surfaceH: 768, patchPolicy: pol },
    );
    for (let i = 0; i < 12; i += 1) tab.tick();
    const ring = tab.state.children[0];
    tab.tick({ press: true, x: ring.x, y: ring.y });
    tab.tick({ move: true, x: 50, y: 50 });
    tab.tick();
    const downHit = tab.state.outside === 0;

    // 2) Multi-poll accumulate before draw on rush
    const rushPoll = createRoP6QteModel(
      { kind: 'rush', budget: 10, win: 1, lose: 2 },
      { cx: 500, cy: 300, radius: 100, fillPerTap: 10, surfaceW: 1280, surfaceH: 768, patchPolicy: pol },
    );
    rushPoll.tick(null, { draw: false });
    rushPoll.tick(null, { draw: false });
    rushPoll.draw();
    const multiPollElapsed = rushPoll.state.elapsed;

    // 3) Exact-frame timeout tie with bar >= 100 on rush (counter reaches budget=1 at frame 19)
    const rushTie = createRoP6QteModel(
      { kind: 'rush', budget: 1, win: 1, lose: 2 },
      { cx: 500, cy: 300, radius: 100, fillPerTap: 100, surfaceW: 1280, surfaceH: 768, patchPolicy: pol },
    );
    for (let i = 0; i < 25; i += 1) {
      if (rushTie.state.elName === 'current' && rushTie.state.counter === 1) break;
      rushTie.tick();
    }
    rushTie.tick({ press: true, x: 500, y: 300 });
    rushTie.tick(); // arms timeout & fills bar=100 on exact same frame
    rushTie.tick(); // ResultCheck resolves
    return { downHit, multiPollElapsed, tieResult: rushTie.state.elName };
  };

  assert.deepEqual(runQte(p.strict), { downHit: false, multiPollElapsed: 1, tieResult: 'fail' });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runQte(p.patched), { downHit: true, multiPollElapsed: 2, tieResult: 'success' });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B18'));
});

test('ROP6-B19: Lockpick keeps SET_23[10] slot-8 pin and Talent fixes TalkStop double-swipe/close drop & cancel-hidden uiClose', () => {
  const p = mkPolicies();
  assert.equal(ROP6_LOCKPICK_SET23[10][8], 2, 'shipped SET_23[10] carries type-2 pin at slot 8');
  const lpStrict = createRoP6Minigame({ game: 'lockpick', key: 10, win: 1, lose: 2 }, { patchPolicy: p.strict });
  assert.deepEqual(lpStrict.state.read().pins.map((x) => x.slot), [2, 4, 6]);
  assert.equal(p.fired.length, 0);
  const lpPatched = createRoP6Minigame({ game: 'lockpick', key: 10, win: 1, lose: 2 }, { patchPolicy: p.patched });
  assert.deepEqual(lpPatched.state.read().pins.map((x) => x.slot), [2, 4, 6, 8]);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B19'));

  p.reset();
  const runTalent = (pol) => {
    const tu = createRoP6TalentUi({ patchPolicy: pol, tutorialPause: false });
    tu.start({ label: 'test', beat: 1 });
    for (let i = 0; i < 200 && tu.state().state !== 5; i += 1) tu.tick();
    tu.talk({ op: 147, text: 'hello', a4: 10, win0: 0, win1: 60, stop: 777, close: true });
    for (let i = 0; i < 60 && !tu.view().talk?.stop?.armed; i += 1) tu.tick();
    const s1 = tu.swipe(150, 0).status;
    const s2 = tu.swipe(150, 0).status;
    let firedScp = null;
    for (let i = 0; i < 120; i += 1) {
      const fires = tu.tick();
      const hit = fires.find((f) => f.why === 'talk-stop');
      if (hit) { firedScp = hit.fire; break; }
    }
    const tu2 = createRoP6TalentUi({ patchPolicy: pol, tutorialPause: false });
    tu2.start({ label: 'hidden-cancel', beat: 1 }); // cancel is false during intro
    const closeOut = tu2.uiClose(1);
    return { s1, s2, firedScp, stuck: closeOut.stuck, endState: tu2.state().state };
  };
  assert.deepEqual(runTalent(p.strict), { s1: 'stopped', s2: 'stopped', firedScp: null, stuck: true, endState: 15 });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runTalent(p.patched), { s1: 'stopped', s2: 'ignored', firedScp: 777, stuck: false, endState: 18 });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B19'));
});

test('ROP6-B20: Audio blocks SET_03 popup_center_show VOICE0 clobber, missing-voice ducking, FX1 unduck, and VOICE1 stop', () => {
  const tables = getTables();
  const p = mkPolicies();
  const runAudio = (pol) => {
    const { createAudioElement } = makeAudioElFactory();
    const ctl = createRoP6AudioController({ tables, createAudioElement, soundExists: () => true, patchPolicy: pol });
    ctl.chSetVol(2, 0, 80); // VOICE0 vol = 80
    ctl.playUISound('popup_center_show'); // SET_03 row 2: slot=3, vol=100 -> aliases VOICE0 in strict
    const voice0AfterUi = ctl.channelState()[2][0].vol;

    const ctlMiss = createRoP6AudioController({
      tables, createAudioElement, soundExists: (name) => name === 's1.mp3' || name === 's2.mp3', patchPolicy: pol,
    });
    ctlMiss.chPlaySound(0, 0, 1, -1); // bus=0, slot=0, id=1
    ctlMiss.chSetVol(0, 0, 100);
    ctlMiss.chPlaySound(2, 0, 3, 1); // bus=2, slot=0, id=3 (missing voice file)
    const bgmAfterMissVoice = ctlMiss.channelState()[0][0].vol;

    ctl.chPlaySound(0, 0, 1, -1); // BGM0 vol=100
    ctl.chSetVol(0, 0, 100);
    ctl.chPlaySound(2, 1, 2, 1); // VOICE1 ducks BGM0 -> 70 (voiceActive stays false)
    ctl.chPlaySound(1, 1, 1, 1); // FX1 active
    ctl.stopChannel(1, 1); // FX1 stop unducks BGM0 when !voiceActive in patched vs stays ducked in strict
    const bgmAfterFx1Stop = ctl.channelState()[0][0].vol;

    ctl.chPlaySound(2, 1, 2, 1); // bus=2, slot=1, id=2
    ctl.stopAllExceptUi();
    const voice1AfterExcept = ctl.channelState()[2][1].id;
    return { voice0AfterUi, bgmAfterMissVoice, bgmAfterFx1Stop, voice1AfterExcept };
  };

  assert.deepEqual(runAudio(p.strict), { voice0AfterUi: 100, bgmAfterMissVoice: 70, bgmAfterFx1Stop: 70, voice1AfterExcept: 2 });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runAudio(p.patched), { voice0AfterUi: 80, bgmAfterMissVoice: 100, bgmAfterFx1Stop: 100, voice1AfterExcept: -1 });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B20'));
});

test('ROP6-B21: Audio linearizes initFirstVol/preview/optionSample, preserves FX loop on leaveSoundMode, clears Collection st.playing', async () => {
  const tables = getTables();
  const p = mkPolicies();
  const runAudio = (pol) => {
    const { createAudioElement } = makeAudioElFactory();
    const ctl = createRoP6AudioController({ tables, createAudioElement, soundExists: () => true, patchPolicy: pol });
    ctl.initFirstVolValue({ bgm: 50, eff: 50, voice: 50 });
    const bgmStored = ctl.channelState()[0][0].vol;
    ctl.chPlaySound(1, 0, 1, 1); // bus=1, slot=0, id=1 one-shot FX0 (loop=false)
    ctl.enterSoundMode();
    const prevRec = ctl.previewSound(1);
    const sampleRec = ctl.playOptionSample(0, 'event_press_auto_btn');
    ctl.leaveSoundMode();
    return {
      bgmStored,
      previewVol: prevRec.volume,
      sampleVol: sampleRec.volume,
      fxLoopAfterLeave: ctl.channelState()[1][0].loop,
    };
  };

  const aStrict = runAudio(p.strict);
  assert.equal(aStrict.bgmStored, 50);
  assert.equal(aStrict.previewVol, 50);
  assert.equal(aStrict.sampleVol, 25);
  assert.equal(aStrict.fxLoopAfterLeave, true);
  assert.equal(p.fired.length, 0);

  const aPatched = runAudio(p.patched);
  assert.equal(aPatched.bgmStored, 100);
  assert.equal(aPatched.previewVol, 100);
  assert.equal(aPatched.sampleVol, 50);
  assert.equal(aPatched.fxLoopAfterLeave, false);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B21'));

  // Collection st.playing clear on Sound mode exit
  p.reset();
  const form21 = parseRoP6Form(readGameUiBlob('1_20.bin'), { formIndex: 20 });
  const runColl = async (pol) => {
    const model = roP6CollectionRowsModel({ tables, sw: { getExtra: () => 1 } });
    const scr = mountRoP6CollectionScreen(form21, model, { patchPolicy: pol });
    const fakeAudio = { enterSoundMode() {}, previewSound() {}, leaveSoundMode() {} };
    await routeRoP6CollectionIntent(scr, scr.tapMode(165, 396), { audio: fakeAudio });
    const row0 = scr.subtab().rows[0];
    await routeRoP6CollectionIntent(scr, { kind: 'play-sound', id: row0.id, soundId: row0.soundId }, { audio: fakeAudio });
    assert.ok(scr.state.playing !== null);
    await routeRoP6CollectionIntent(scr, scr.tapMode(165, 83), { audio: fakeAudio });
    return scr.state.playing;
  };
  assert.notEqual(await runColl(p.strict), null);
  assert.equal(p.fired.length, 0);
  assert.equal(await runColl(p.patched), null);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B21'));
});

test('ROP6-B22: Theater VSBar1 zeroes stale thumb on list shrink and SContainer updates last when count <= 1', () => {
  const p = mkPolicies();
  const runScroll = (pol) => {
    const c = createRoP6TheaterContainer({ viewport: 574, barTrack: 562, patchPolicy: pol });
    c.setSizes([154, 154, 154, 154, 154, 85]);
    c.setCurrentValue(200, false, true);
    c.setSizes([154, 154, 85]); // shrinks below viewport 574
    const afterShrink = { len: c.bar.state.len, maxPos: c.bar.state.maxPos, pos: c.bar.state.pos };
    c.setSizes([154]); // count === 1
    c.setCurrentValue(0, false, true);
    const singleLast = c.state.last;
    const b = createRoP6TheaterScrollBar({ track: 562, patchPolicy: pol });
    b.setPageLength(574);
    b.setMaxValue(1200);
    b.setMaxValue(400);
    return { afterShrink, singleLast, barLen: b.state.len };
  };

  const sStrict = runScroll(p.strict);
  assert.equal(sStrict.afterShrink.len, 377);
  assert.equal(sStrict.afterShrink.maxPos, 185);
  assert.equal(sStrict.singleLast, 2);
  assert.ok(sStrict.barLen > 0);
  assert.equal(p.fired.length, 0);

  const sPatched = runScroll(p.patched);
  assert.deepEqual(sPatched.afterShrink, { len: 0, maxPos: 0, pos: 0 });
  assert.equal(sPatched.singleLast, 0);
  assert.equal(sPatched.barLen, 0);
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B22'));
});

test('ROP6-B23: MistTheater editor DecodeParam {n}, EDIT_MODE[20]=5, TEMP isolation, ParamHold outside, and Form 48/54/55 fixes', () => {
  const tables = getTables();
  const lists = buildRoP6TheaterParamLists(tables, ROP6_THEATER_GATE_OPEN);
  const p = mkPolicies();

  const runSchema = (pol) => {
    const decoded = roP6TheaterDecodeParam('a{c}b{n}c', { patchPolicy: pol });
    const editMode20 = roP6TheaterEditTarget({ ci: 20, params: ['1'] }, { patchPolicy: pol }).mode;
    const subA = roP6TheaterWithSubType(lists, 12, 0, { patchPolicy: pol });
    const lenBefore = subA.length;
    roP6TheaterWithSubType(lists, 12, 1, { patchPolicy: pol });
    const lenAfter = subA.length;
    const hold = createRoP6TheaterParamHold({ patchPolicy: pol });
    hold.inside(0, 1);
    hold.outside();
    return { decoded, editMode20, isolated: lenBefore === lenAfter && lenBefore > 0, holdK: hold.state.k };
  };

  assert.deepEqual(runSchema(p.strict), { decoded: 'a,b{n}c', editMode20: 8, isolated: false, holdK: 0 });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runSchema(p.patched), { decoded: 'a,b\nc', editMode20: 5, isolated: true, holdK: -1 });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B23'));

  // Form 48 Add-row slot gate, Form 54 SlotBuy/TestPlay offset (+188 vs +168), and Form 55 tabArm clear on miss
  p.reset();
  const runForms = (pol) => {
    const { tm } = mountTheaterPair(pol, {
      seed: (srv) => {
        srv.request('/theater/createstory', { st: 'st1' });
        srv.request('/theater/createscene', { st: 's1' });
        srv.request('/theater/insertScript', { si: '1', ci: '57', p: '407,0' });
      },
      patchResponse: (route, res) => {
        if (String(route).includes('/theater/story/')) {
          const obj = JSON.parse(res);
          obj.scene_slot_count = 0; obj.scene_slot_max = 10;
          obj.scene_total_count = 10; obj.scene_total_max = 10;
          return JSON.stringify(obj);
        }
        if (String(route).includes('loadscene')) {
          const obj = JSON.parse(res);
          obj.script_slot_expandable = 1;
          return JSON.stringify(obj);
        }
        return null;
      },
    });
    const stEdit = tm.rowTouchRect('m_pnlStoryItem_Touch_EditBtn', 0);
    tm.tap(stEdit.x + stEdit.w / 2, stEdit.y + stEdit.h / 2); // enter Form 48
    const form48HasAdd = tm.listView().rows.some((r) => r.kind === 'add');

    const sceneTab = tm.touchRect('m_pnlBottomBar_Touch_SceneBtn');
    tm.tap(sceneTab.x + sceneTab.w / 2, sceneTab.y + sceneTab.h / 2); // Form 44
    const scEdit = tm.rowTouchRect('m_pnlSceneItem_Touch_EditBtn', 0);
    tm.tap(scEdit.x + scEdit.w / 2, scEdit.y + scEdit.h / 2); // enter Form 54
    const rows54 = tm.listView().rows;
    const buy = rows54.find((r) => r.name === 'm_pnlSlotBuy');
    const tp = rows54.find((r) => r.name === 'm_pnlTestPlay');
    const slotBuyDelta = tp && buy ? tp.rowY - buy.rowY : null;

    const talkBtn = tm.touchRect('m_pnlBottomBar_Touch_TalkBtn');
    tm.tap(talkBtn.x + talkBtn.w / 2, talkBtn.y + talkBtn.h / 2); // open Form 55
    for (let i = 0; i < 6; i += 1) tm.tick();
    const tab1 = tm.touchRect('m_pnlTabBtnBase4_Touch#1');
    tm.touchDown(tab1.x + 10, tab1.y + 10);
    tm.touchUp(0, 0); // release outside tab 1
    return { form48HasAdd, slotBuyDelta, tabArmAfterMiss: tm.state.scriptEditer.tabArm };
  };
  assert.deepEqual(runForms(p.strict), { form48HasAdd: false, slotBuyDelta: 168, tabArmAfterMiss: 1 });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runForms(p.patched), { form48HasAdd: true, slotBuyDelta: 188, tabArmAfterMiss: -1 });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B23'));
});

test('ROP6-B24: @B bridge paramBoundary/collection_3/theatreFlag, Costume price init, and EpisodeMenu structIdx/bounds', () => {
  const p = mkPolicies();
  const runBridge = (pol) => {
    const srv = createRoP6OfflineServer(undefined, { patchPolicy: pol });
    const syncRes = JSON.parse(srv.request('/sync/up', 't_s=0|3').body);
    srv.state.content[2][7] = 9;
    const market = JSON.parse(srv.request('/auth/checkMarket', '').body);
    srv.state.collections[3] = [1, 7];
    srv.state.extras[3] = [2, 9];
    const dumped = srv.serialize();
    const srv2 = createRoP6OfflineServer(undefined, { patchPolicy: pol });
    srv2.load(dumped);
    return {
      syncCode: syncRes.result_code,
      marketTheatre: market.button.theatre_onoff,
      col3: srv2.state.collections[3],
      ext3: srv2.state.extras[3],
    };
  };

  assert.deepEqual(runBridge(p.strict), { syncCode: 4001, marketTheatre: 0, col3: [], ext3: [] });
  assert.equal(p.fired.length, 0);
  assert.deepEqual(runBridge(p.patched), { syncCode: 0, marketTheatre: 1, col3: [1, 7], ext3: [2, 9] });
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B24'));

  // CharacterMenu price slot clean init + EpisodeMenu structIdx vs epiIdx & NewStartBtn bounds
  p.reset();
  const form20 = parseRoP6Form(readGameUiBlob('1_19.bin'), { formIndex: 19 });
  const form28 = parseRoP6Form(readGameUiBlob('1_27.bin'), { formIndex: 27 });
  const tables = getTables();
  const s15 = tables.sheets.SET_15;
  const s16 = tables.sheets.SET_16;
  const textAt = (off) => String(off);
  const runUiB24 = (pol) => {
    const cs = mountRoP6CostumeScreen(form20, { store: createRoP6CostumeStore({ charCount: 1 }), charIndex: 0, catalog: getCostumeCatalog(), patchPolicy: pol });
    const priceQuirk = cs.priceOf(0, 3).quirk ?? null;
    const epModel = roP6EpisodeRowsModel({
      records: s15.rows, count: s15.count, textAt,
      epiStateOf: (i) => (i === 0 ? 0 : 2), // row 0 has no struct -> row 1 gets structIdx 0 !== index 1
      goalRecords: s16.rows, goalCount: s16.count,
      clearStateOf: () => 1,
      patchPolicy: pol,
    });
    const row0Goal = epModel.rows[0].missions[0]?.goalIdx ?? -1;
    const row1ListedGoal = epModel.rows[1].listedMissions[0]?.goalIdx ?? -1;
    const row1OwnGoal = epModel.rows[1].missions[0]?.goalIdx ?? -1;
    const epScreenRow1 = mountRoP6EpisodeScreen(form28, epModel, { selected: 1, patchPolicy: pol });
    const row1StartEpi = epScreenRow1.startFromRow(1).epiNum;
    const nonMainIdx = epModel.rows.findIndex((r) => r.type !== 0);
    const epScreen = mountRoP6EpisodeScreen(form28, epModel, { selected: nonMainIdx, patchPolicy: pol });
    const newOut = epScreen.tapEpisodeEntry('new');
    return {
      priceQuirk,
      row1UsedRow0Goals: row1ListedGoal === row0Goal,
      row1UsedOwnGoals: row1ListedGoal === row1OwnGoal,
      row1StartEpi,
      nonMainRefused: newOut.refusal ?? null,
    };
  };

  const uiStrict = runUiB24(p.strict);
  assert.equal(uiStrict.priceQuirk, 'rop6-ui-cos-price-uninit-slot');
  assert.equal(uiStrict.row1UsedRow0Goals, true, 'strict reads row 0 goals via structIdx=0');
  assert.equal(uiStrict.row1StartEpi, 0, 'strict dispatches structIdx=0');
  assert.equal(uiStrict.nonMainRefused, null);
  assert.equal(p.fired.length, 0);

  const uiPatched = runUiB24(p.patched);
  assert.equal(uiPatched.priceQuirk, null);
  assert.equal(uiPatched.row1UsedOwnGoals, true, 'patched reads row 1 goals via row.index=1');
  assert.equal(uiPatched.row1StartEpi, 1, 'patched dispatches row.index=1');
  assert.equal(uiPatched.nonMainRefused, 'rop6-ui-episode-newstart-out-of-bounds');
  assert.ok(p.fired.some((e) => e.id === 'ROP6-B24'));
});

// ---------------------------------------------------------------------------
// 3. Unconditional JS porting fix regressions
// ---------------------------------------------------------------------------

test('Unconditional core fixes: save-archive allowlist and vm openBacklog/op71/op142/op151/op182', () => {
  // save-archive.js: Dalvik if-nez fix allows files/*, shared_prefs/*, databases/*
  assert.equal(rop6ArchiveIsAllowedPayload('files/moderncity_state_v1.dat'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('shared_prefs/prefs.xml'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('databases/app.db'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('game/a'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('game/d_000'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('diagnostics/log.txt'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('other/evil.txt'), false);
  assert.equal(rop6ArchiveIsAllowedPayload('game/sub/a'), false);
  assert.equal(rop6ArchiveIsAllowedPayload('../files/a'), false);

  // vm.js: openBacklog turns Auto OFF idempotently (never ON from OFF) + closeBacklog clears backlogOpen
  const { boot: sb0 } = encodeSynthBoot([synthCmd(2, 0)]);
  const s0 = createRoP6Session({ chunks: sb0.chunks });
  assert.equal(s0.vmPrintState().auto, false);
  s0.openBacklog();
  assert.equal(s0.vmPrintState().auto, false, 'openBacklog must never toggle Auto ON from OFF');
  assert.equal(s0.vmPrintState().backlogOpen, true);
  s0.closeBacklog();
  assert.equal(s0.vmPrintState().backlogOpen, false);
  s0.changeAutoMode();
  assert.equal(s0.vmPrintState().auto, true);
  s0.openBacklog();
  assert.equal(s0.vmPrintState().auto, false, 'openBacklog turns active Auto OFF');

  // vm.js: op71 preserves win=2 + both mono strings; op142/151 clear auto; op182(4,0) clears skip
  const op71Args = new Uint8Array(24);
  new DataView(op71Args.buffer).setUint32(0, 0, true);
  new DataView(op71Args.buffer).setUint32(12, 6, true); // offset of 2nd string at cmd+20
  const { boot: sb1 } = encodeSynthBoot([
    synthCmd(71, 24, op71Args),
    synthCmd(182, 12, [...u16le(4), ...u16le(0)]),
    synthCmd(151, 4, u32le(0)),
    synthCmd(2, 0),
  ], ['first', 'second']);
  const s1 = createRoP6Session({ chunks: sb1.chunks });
  s1.fireBlock(1000);
  s1.tick();
  const monoEv = s1.takeEvents().find((e) => e.k === 'mono-show');
  assert.equal(monoEv.win, 2);
  assert.equal(monoEv.text, 'first');
  assert.equal(monoEv.monoText2, 'second');
  assert.deepEqual(monoEv.lines, ['first', 'second']);
  s1.setSkip(true);
  s1.changeAutoMode();
  s1.resolveMono();
  s1.tick();
  assert.equal(s1.vmPrintState().skip, false, 'op182(4,0) clears skip');
  assert.equal(s1.vmPrintState().auto, false, 'op151 clears auto');

  const { boot: sb2 } = encodeSynthBoot([
    synthCmd(142, 16, [0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    synthCmd(2, 0),
  ], ['label']);
  const s2 = createRoP6Session({ chunks: sb2.chunks });
  s2.changeAutoMode();
  s2.fireBlock(1000);
  s2.tick();
  assert.equal(s2.vmPrintState().auto, false, 'op142 clears auto');
});

test('Unconditional render fixes: paint bit-0 tick, play-overlay option9/slide, QTE set 27/28, frame HCENTER, sprite mirror, transfer color', () => {
  // paint.js: roP6PortraitSlotTick bit-0 odd/even stops idle portrait at odd motion
  const animData = { cuts: [{ duration: 1 }] };
  const tick1 = roP6PortraitSlotTick({ slot: 2, mode: 1, d: 0, motion: 2, baseMotion: 2 }, animData, { showTalkMotion: false });
  assert.equal(tick1.motion, 3, 'even idle motion steps to odd (2 -> 3)');
  const tick2 = roP6PortraitSlotTick({ slot: 2, mode: 1, d: 0, motion: 3, baseMotion: 2 }, animData, { showTalkMotion: false });
  assert.equal(tick2.motion, 3, 'odd idle motion holds at 3 instead of running away');

  // play-overlay.js: option9() sync + buildPortraitSlotEntry slide.dx/dy
  let appliedFv = null;
  let vibSet = null;
  const playStub = { option9: () => Uint8Array.from([0, 1, 1, 1, 50, 50, 100, 0, 0]) };
  assert.equal(rop6SyncBootFullViewOption(playStub, (v) => { appliedFv = v; }), true);
  assert.equal(appliedFv, 1);
  assert.equal(rop6SyncVibFromOptionIntent({ setVibOption: (v) => { vibSet = v; } }, { type: 'option-default-applied' }, playStub), true);
  assert.equal(vibSet, false);

  const tinyModel = {
    index: 0,
    layers: [{ partLink: 0, baseSet: 10, anchorX: 0, anchorY: 0 }],
    anims: Array.from({ length: 4 }, () => ({ nodes: [[0, 0]] })),
    parts: { 0: { costumes: [{ baseSet: 10, matches: [{ layerIdx: 0, imgSet: 10, revs: [] }] }] } },
  };
  const fakeSprite = {
    header: { imageSetNo: 10 },
    spriteDatas: Array.from({ length: 4 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0 }] })),
    frames: [{ parts: [{ image: 0, dx: 0, dy: 0, flip: 0 }] }],
  };
  const drawShift = (slide) => {
    const out = {};
    paintRop6ScenePortraits(
      { portraits: [{ charId: 0, slot: 2, motion: 2, flag: 2, y: 0, slide, portrait: { charId: 0, modelIdx: 0, layers: [{ partLink: 0, costumeIdx: 0, baseSet: 10 }] } }] },
      {
        catalog: { models: [tinyModel] },
        paintCtx: () => ({ save() {}, restore() {}, translate() {}, scale() {}, drawImage() {} }),
        ensureBaseSet() {}, ensureImage() {},
        getBaseSet: () => fakeSprite,
        getImage: () => ({ w: 20, h: 20, rgba: new Uint8Array(20 * 20 * 4) }),
        dsSet: (k, v) => { out[k] = v; },
      },
    );
    return out.rop6PortraitBox;
  };
  const b0 = drawShift({ dx: 0, dy: 0 }).split(',').map(Number);
  const b1 = drawShift({ dx: 40, dy: -15 }).split(',').map(Number);
  assert.equal(b1[0] - b0[0], 40);
  assert.equal(b1[1] - b0[1], -15);

  // ui-art-host.js: Release (set 27, data 0..3) vs Rush (set 28, data 4..7)
  const seen = [];
  const noopCtx = { save() {}, restore() {}, setTransform() {}, beginPath() {}, arc() {}, stroke() {}, fill() {}, fillText() {}, moveTo() {}, lineTo() {} };
  const fakeHost = {
    ctx2d: noopCtx,
    canvas: { width: 1280, height: 768 },
    ensureImage() { return null; },
    ensureSprite(set) {
      return {
        st: 'ready',
        parsed: {
          header: { imageSetNo: set },
          frames: [],
          spriteDatas: new Proxy({}, {
            get(_, prop) {
              if (typeof prop === 'string' && /^\d+$/.test(prop)) seen.push([set, Number(prop)]);
              return null;
            },
          }),
        },
      };
    },
  };
  const states = ['appear', 'current', 'success', 'fail'];
  rop6PaintActionQteArt(fakeHost, states.map((s) => ({ op: 'sprite', kind: 'release', state: s, x: 100, y: 100, radius: 50 })), 0);
  rop6PaintActionQteArt(fakeHost, states.map((s) => ({ op: 'sprite', kind: 'rush', state: s, x: 100, y: 100, radius: 50 })), 0);
  assert.deepEqual(seen, [
    [27, 0], [27, 1], [27, 2], [27, 3],
    [28, 4], [28, 5], [28, 6], [28, 7],
  ]);

  // frame.js: HCENTER (flags & 2)
  const imgPlan = planRoP6ImageFont('12', { x: 100, y: 20, w: 200, h: 40 }, {
    match: { 49: 1, 50: 2 }, alignFlags: 2, height: 20, tracking: 0,
  }, { glyphSize: () => ({ w: 20, h: 20 }) });
  assert.equal(imgPlan.glyphs[0].x, 180, 'HCENTER places 40px string inside [100..300] at x=180');

  // sprite.js: mirrorRoP6PartsX does not square scaleX and negates fx.rot
  const parts = [{ x: 10, imgW: 20, flip: 0, fx: { scaleX: 200, scaleY: 100, rot: 30 } }];
  mirrorRoP6PartsX(parts, 100);
  assert.equal(parts[0].x, 170);
  assert.equal(parts[0].fx.scaleX, 200);
  assert.equal(parts[0].fx.rot, -30);

  // transfer-paint.js: valid CSS hex '#cccccc'
  assert.equal(ROP6_TRANSFER_COLORS.status, '#cccccc');
});

test('Unconditional net & theater core fixes: console writes 10/12, Task 42 pump, 1-based IDs, link cap 100, cloneScene, dat/bundle', () => {
  const tables = getTables();
  const gs = createRoP6GameSwitch({});
  const net = createRoP6Net({ gs, tables });

  // net.js: console clear all writes 10 (setChallengeGrade -> grade 3 on Challenge 22) & 12 (setChallengeNewread -> 2)
  const hooks = createRoP6ConsoleHooks({ net, gs, tables });
  const cleared = hooks.applyClear('all');
  assert.equal(cleared.ok, true);
  assert.equal(gs.getChallengeGrade(22), 3, 'write #10 sets Challenge 22 grade to maxTier 3');
  assert.equal(gs.getChallengeNewread(22), 2, 'write #12 sets Challenge 22 newread to 2');

  // net.js: Task 42 /quest/reward completion pump returns updated_rank & credits cash when rewardable
  const gs2 = createRoP6GameSwitch({});
  const net2 = createRoP6Net({ gs: gs2, tables });
  const cashBefore = net2.server.state.cash;
  gs2.setChallRewardable(0, 1);
  const t42 = net2.start(42, { args: { qi: 0 } });
  assert.equal(t42.result, 0);
  assert.ok(t42.json.updated_rank >= 1, 'Task 42 pump returns updated_rank');
  assert.ok(net2.server.state.cash > cashBefore, 'Task 42 pump credits reward cash');

  // theater-state.js / theater-server.js / theater-bundle.js
  assert.equal(ROP6_THEATER_LINK_CAP, 100);
  const st = createRoP6TheaterState();
  assert.deepEqual([st.nextStory, st.nextScene, st.nextScript], [1, 1, 1]);

  const srv = createRoP6TheaterServer(st, { cash: 0 });
  const scRes = JSON.parse(srv.request('/theater/createscene', { st: 'orig' }));
  assert.equal(scRes.scene[0].idx, 1);
  const cloneRes = JSON.parse(srv.request('/theater/cloneScene', { qry: '1' }));
  assert.equal(cloneRes.result_code, 0);
  assert.equal(cloneRes.scene[0].idx, 2, 'hCloneScene returns newly created clone (idx 2, not source 1)');

  // 0-based legacy .dat remains loadable + n=1 empty-string script + CRLF
  const dat = [
    'MODERNCITY_THEATER_STATE_V2',
    'next_story=0',
    'next_scene=1',
    'next_script=1',
    'scene=0|||-1',
    'script=0|0|21||1|',
  ].join('\r\n') + '\r\n';
  const parsed = parseRoP6TheaterDat(dat);
  assert.equal(parsed.refusal, undefined);
  assert.equal(parsed.state.scenes[0].idx, 0);
  assert.deepEqual(parsed.state.scenes[0].scripts[0].params, ['']);
  assert.ok(parsed.state.nextStory >= 1 && parsed.state.nextScene >= 1);

  // encodeRoP6TheaterPending UTF-8 Korean filename
  const pending = encodeRoP6TheaterPending(1, '한글.theater', 'payload');
  const nul = pending.indexOf(0, 5);
  assert.equal(new TextDecoder().decode(pending.subarray(5, nul)), '한글.theater');
});

test('Unconditional UI fixes (part 1): inventory, shop, main-menu, collection, costume', () => {
  const tables = getTables();
  const infoBytes = readGameUiBlob('0.bin');

  // ui/inventory-screen.js: items 128..281 accepted without @O sxtb truncation (item 128 has passChar=9)
  assert.equal(rop6InvenCheckPass(tables, 128, 1, [9]), 0);

  // ui/shop.js: -3 -> 26, link 5 -> theater, modal popup blocks taps
  assert.equal(ROP6_SHOP_BUY_TASKS['-3'], 26);
  const shop = mountRoP6ShopMenu(readGameUiBlob('1_29.bin'), infoBytes, { tables });
  shop.tap(966, 193); // select slot 2
  shop.tap(966, 193); // open buy-confirm popup
  assert.equal(shop.popup.kind, 'buy-confirm');
  assert.deepEqual(shop.tap(570, 193).intents, [], 'modal popup blocks underlying slot taps');
  assert.deepEqual(shop.answerPopup(true), [{ type: 'shop-buy', task: 26, slot: 2 }]);
  shop.settleBuy(0);
  shop.tap(966, 392); // select slot 6 (linkType 5)
  assert.deepEqual(shop.tap(966, 392).intents, [{ type: 'shop-close', mode: 4, target: 'theater' }]);

  // ui/main-menu.js: arm 7 -> theater
  const hub = mountRoP6MainMenuHub(readGameUiBlob('1_24.bin'), infoBytes, { tables, server: { mist: 1 } });
  const th = hub.intentsFor('theater');
  assert.equal(th[0].type, 'mainmenu-open');
  assert.equal(th[0].screen, 'theater');
  assert.equal(th[0].arm, 7);

  // ui/collection.js: anchored mode touch x=158, base.x=377, claimBtn x=722, releaseNew decrements newCounts
  assert.equal(ROP6_COLLECTION_MODES[0].touch.x, 158);
  assert.equal(ROP6_COLLECTION_MODES[0].base.x, 377);
  assert.equal(ROP6_COLLECTION_RECTS.claimBtn.x, 722);
  const form21 = parseRoP6Form(readGameUiBlob('1_20.bin'), { formIndex: 20 });
  const cModel = roP6CollectionRowsModel({ tables, sw: { getNewread: (i) => (i === 0 ? 1 : 0) } });
  const beforeNew = cModel.newCounts[0];
  const cScr = mountRoP6CollectionScreen(form21, cModel, { sw: { setNewread() {} } });
  cScr.releaseNew();
  assert.equal(cModel.newCounts[0], beforeNew - 1);

  // ui/costume.js & render/costume-paint.js: decodeLane safe n!==charCount, -99 unchanged slot, mode=0/1 paint
  const store2 = createRoP6CostumeStore({ charCount: 2, theater: true });
  store2.setCosData(0, 0, 3, 0);
  const encoded2 = store2.encodeLane();
  const store1 = createRoP6CostumeStore({ charCount: 1, theater: true });
  assert.deepEqual(store1.decodeLane(encoded2), { charCount: 2 });
  assert.equal(store1.getCosData(0, 0, 0), 3);
  const form20 = parseRoP6Form(readGameUiBlob('1_19.bin'), { formIndex: 19 });
  let wearCall = null;
  const fakeNet = { costumeWear: (ch, h, b) => { wearCall = [ch, h, b]; return { result: 0 }; } };
  const cosScr = mountRoP6CostumeScreen(form20, { store: store1, charIndex: 0, catalog: getCostumeCatalog(), net: fakeNet });
  cosScr.answerEquipQuestion(true, { part: 0, costume: 2 });
  assert.deepEqual(wearCall, [0, 2, -99], 'unchanged body slot passes -99');
  const planMode0 = planRoP6CostumePaint({ mode: 0, infoList: () => ({ items: [{ unlocked: true, title: 'T', detail: 'D' }] }), listing: () => ({ rows: [] }) });
  const planMode1 = planRoP6CostumePaint({ mode: 1, infoList: () => ({ items: [] }), listing: () => ({ rows: [] }) });
  assert.ok(planMode0.ops.some((o) => o.t === 'text' && o.str === 'T'));
  assert.ok(planMode1.ops.some((o) => o.name === 'defaultBtn'));
  assert.ok(!planMode0.ops.some((o) => o.name === 'defaultBtn'));
});

test('Unconditional UI fixes (part 2): backlog, options, summary', () => {
  const tables = getTables();

  // ui/backlog.js: +72px shift, voiceSpriteRect, viewport clip
  const blLines = Array.from({ length: 20 }, (_, i) => ({ speaker: 0, voice: i === 0 ? 10 : -1, text: `line ${i}` }));
  const bl = mountRoP6BacklogScreen({ tables, lines: blLines });
  const r0 = bl.paintRows()[0];
  assert.equal(r0.nameRect.x - r0.bodyRect.x, 72);
  assert.deepEqual(r0.voiceSpriteRect, { x: r0.bodyRect.x, y: r0.top - 6, w: 72, h: 72 });
  bl.scrollToBottom();
  const offscreenR0 = bl.paintRows()[0];
  assert.equal(bl.tap(offscreenR0.voiceRect.x + 10, offscreenR0.voiceRect.y + 10).kind, 'none');
  assert.equal(bl.tap(ROP6_BACKLOG_RECTS.closeTouch.x + 10, ROP6_BACKLOG_RECTS.closeTouch.y + 10).kind, 'close');

  // ui/options.js: no hidden collabo, same-tab [], fullview lockstep
  const optStrings = {
    tab: ['G', 'S', 'N', 'A'], gameTitle: ['V', 'P', 'R'],
    gameLabels: [['Off', 'On'], ['Off', 'On'], ['5:3', 'Full']],
    soundTitle: ['B', 'E', 'V'], soundZero: '0', accountTitle: ['1', '2', '3', '4'],
    defaultGame: 'DG', defaultSound: 'DS', exit: 'EX',
  };
  const opt = createRoP6OptionScreen({ mode: 'ingame', option9: [1, 1, 0, 1, 50, 60, 100, 0, 0], strings: optStrings });
  assert.deepEqual(opt.tap(100, 50), [], 'no hidden collabo touch box in-game');
  assert.deepEqual(opt.tap(250, 40), [], 'same-tab re-tap returns []');
  opt.tap(900, 450); // toggle screen-rate 1 -> 0
  assert.equal(opt.bytes()[ROP6_OPTION_BYTE_INDEX.fullview], 0, 'bytes[fullview] stays in lockstep');

  // ui/summary.js: single-step tap() without latched scrollArm
  const pool = new Uint8Array(63);
  pool[0] = 0xff; // unlock first 8 summary nodes
  const sum = mountRoP6SummaryScreen({ tables, pool, maxEpi: 0 });
  for (let i = 0; i < 15; i += 1) sum.tick();
  const prevBtn = ROP6_SUMMARY_RECTS.scrollPrev;
  const tapOut = sum.tap(prevBtn.x + 10, prevBtn.y + 10);
  assert.equal(tapOut.kind, 'glide-start');
  assert.equal(sum.scrollArm(), 0, 'single tap does not latch scrollArm');
});

test('Unconditional asset-transport and minigame porting fixes', async () => {
  // resources/asset-transport.js: manifestOf clears rejected promise; evict doesn't leak st.held
  let manifestTries = 0;
  const dummyBytes = async () => new Uint8Array(0);
  const dummyDecoder = { decode: async (b) => b };
  const loader = createRop6Ph2AssetLoader(
    {
      fetchJson: async () => {
        manifestTries += 1;
        if (manifestTries === 1) throw new Error('transient');
        return { kind: 'rop6.manifest', delivery: { hotSets: [1], containerDir: 'blobs/' }, files: {} };
      },
      fetchBytes: dummyBytes,
    },
    createRoP6Ph2Profile({ fetchBytes: dummyBytes, decoder: dummyDecoder }),
  );
  await assert.rejects(() => loader.hotSets());
  assert.deepEqual(await loader.hotSets(), [1], 'manifestOf retries after rejection');

  const cA = buildMiniFttContainer(new Uint8Array(100));
  const cB = buildMiniFttContainer(new Uint8Array(100));
  const store = createRoP6ContainerStore({
    fetchBytes: async (rel) => (rel === 'a' ? cA : cB),
    decoder: { child: async (_k, _n, span) => ({ bytes: span.length }), drop: () => {} },
    scheduler: createRoP6FetchScheduler({ maxConcurrent: 2 }),
    budgetBytes: cA.length,
  });
  const recA = await store.container('a', 'a', cA.length);
  await store.container('b', 'b', cB.length);
  assert.equal(store.heldBytes(), cB.length, 'evicted record releases held bytes cleanly');
  await store.decodeChild(recA, '/0'); // re-reads evicted record handle without leaking st.held
  assert.equal(store.heldBytes(), cB.length, 'evicted record re-read does not leak st.held');

  // core/minigames/minigame.js: mode===0 gate, DialLock sub-detent rotate, RollNumber digitsOf zero-pad
  const kp = createRoP6Minigame({ game: 'keypad', keyText: '1234', win: 1, lose: 2 });
  assert.equal(kp.state.mode, 3);
  assert.equal(kp.state.digit(1).accepted, false, 'keypad rejects input during intro mode 3');
  kp.cancel();
  assert.equal(kp.state.mode, 3, 'keypad ignores cancel during intro mode 3');

  const dl = createRoP6Minigame({ game: 'dialLock', key: [1, 2, 3], count: 3, win: 1, lose: 2 });
  for (let i = 0; i < 20 && dl.state.read().mode !== 0; i += 1) dl.state.tick();
  dl.state.press();
  assert.equal(dl.state.rotate(4).shed, false);
  assert.equal(dl.state.rotate(4).shed, true, 'sub-detent 4 + 4 >= 7.2 accumulates and sheds a detent');

  const rn = createRoP6Minigame({ game: 'rollNumber', key: 7, win: 1, lose: 2 });
  assert.deepEqual(rn.state.key, [0, 0, 0, 7], 'digitsOf zero-pads short keys');
});

// ---------------------------------------------------------------------------
// 4. Documentation and policy catalog parity (24/24 rules, 27/27 triage)
// ---------------------------------------------------------------------------

test('Pack 6 docs stay in 1:1 sync with ROP6_PATCH_CATALOG and 27/27 triage', () => {
  const candidatesDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop6-original-bug-candidates.md'), 'utf8');
  const fixesDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop6-original-bug-fixes.md'), 'utf8');
  const auditDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop6-cleanroom-audit.md'), 'utf8');

  assert.match(candidatesDoc, /27\/27/);
  assert.match(candidatesDoc, /미결 0건/);
  assert.match(fixesDoc, /RoP6PatchPolicy/);
  assert.match(fixesDoc, /27\/27/);
  assert.match(fixesDoc, /미결 0건/);
  assert.match(auditDoc, /27\/27/);
  assert.match(auditDoc, /미결 0건/);

  for (const keepNative of ['OB6-02', 'OB6-03-surface', 'OB6-06-wire']) {
    assert.ok(candidatesDoc.includes(keepNative), `candidates doc missing ${keepNative}`);
    assert.ok(fixesDoc.includes(keepNative), `fixes doc missing ${keepNative}`);
    assert.ok(auditDoc.includes(keepNative), `audit doc missing ${keepNative}`);
  }
  for (const hostId of [
    'ROP6-OFFLINE-BRIDGE',
    'ROP6-THEATER-OFFLINE',
    'ROP6-CONSOLE-CLEARALL',
    'ROP6-screenrate',
    'PlayVib',
    'ROP6-BUILD-AUDIO',
  ]) {
    assert.ok(fixesDoc.includes(hostId), `fixes doc missing ${hostId}`);
  }
  for (const id of Object.keys(ROP6_PATCH_CATALOG)) {
    assert.ok(candidatesDoc.includes(id), `candidates doc missing ${id}`);
    assert.ok(fixesDoc.includes(id), `fixes doc missing ${id}`);
    assert.ok(auditDoc.includes(id), `audit doc missing ${id}`);
  }
  for (let i = 1; i <= 24; i += 1) {
    const sec = `| S${String(i).padStart(2, '0')} |`;
    assert.ok(auditDoc.includes(sec), `audit doc missing ${sec}`);
  }
});
