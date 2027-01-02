// Consolidated unit suite (6 source files): tests/unit/platform/platform-native.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createTrackedHttpServer, parseRange, sendStaticFile } from '../../../scripts/lib/http-static.mjs';
import { withFileDescriptor, withTempDir } from '../../../scripts/lib/node-resources.mjs';
import { listZipEntries, openZip, readZipEntry } from '../../../scripts/lib/zip-reader.mjs';
import { extractEntry as extractRop5Entry, readCentralDirectory as readRop5Cd } from '../../../scripts/rop5-pack.mjs';
import { runWorkStealingPool } from '../../../scripts/rop6-solve.mjs';
import { safeReturnTo } from '../../../server/lib/http-redirect.js';
import { createLocalSaveService } from '../../../server/local-save-service.js';
import { ROP2_DIALOGUE_LINES_PER_PAGE, rop2DialogueAdvance, rop2DialoguePageView } from '../../../src/packs/rop2/adapters/boot.js';
import { DIALOGUE_WIDTH as W2, layoutRoP2Text, tokenizeRoP2 } from '../../../src/packs/rop2/presentation/render/text.js';
import { DIALOGUE_WIDTH as W3, layoutRoP3Text, tokenizeRoP3 } from '../../../src/packs/rop3/presentation/render/text.js';
import { createRoP5Boot, createRoP5PlayLoop, rop5HudFormGeometry, rop5RouterForms } from '../../../src/packs/rop5/host/boot.js';
import { createRoP5EmptyPayload, ROP5_SAVE_NS, ROP5_SAVE_SIZES, rop5ListSavedChapters, writeRoP5Agree, writeRoP5Dg, writeRoP5SfA } from '../../../src/packs/rop5/core/save.js';
import { createRoP5GameSwitch } from '../../../src/packs/rop5/core/vm.js';
import { placeRoP5ChoiceRows, ROP5_SELECT_THREE, ROP5_SELECT_TWO } from '../../../src/packs/rop5/ui/dialogue.js';
import { roP5HudFormOps, roP5HudMenuButRect } from '../../../src/packs/rop5/ui/hud.js';
import { createRoP5FormRouter, ROP5_ROUTE_CLOSE_TICKS } from '../../../src/packs/rop5/ui/router.js';
import { createIndexedDbBackedStorage, DEFAULT_IDB_STORAGE_NOTICE } from '../../../src/platform/adapters/storage-idb.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeFttEntry as decodeRop6Entry, foldChecksum, FTT_CHECKSUM_BIT as FTT6_CHECKSUM_BIT, FTT_CODEC_RAW as FTT6_CODEC_RAW, parseFttContainer as parseRop6Container } from '../../../src/platform/primitives/ftt-container.js';
import { runPack4Completeness } from '../../../tools/apk-kb/pack4-completeness.mjs';
import { ALL_PACK_IDS, KB_BUDGET_BYTES, KB_FORMAT, kbPackDir, measureDir, REPO_ROOT as __imp_0_REPO_ROOT } from '../../../tools/apk-kb/packs.mjs';
import { queryKb } from '../../../tools/apk-kb/query.mjs';
import { runVerify } from '../../../tools/apk-kb/verify.mjs';
import { compareRgb565WithRgba8, compareStep, injectCanaryMutation, sha256Hex } from '../../../tools/diff-harness/comparator.mjs';
import { generateActionTrace, mulberry32, runSeededFuzz, runTraceEpisode } from '../../../tools/diff-harness/fuzzer.mjs';
import { shrinkTrace, writeReproducer } from '../../../tools/diff-harness/shrinker.mjs';
import { DiffWorkerClient, REPO_ROOT as __imp_1_REPO_ROOT } from '../../../tools/diff-harness/worker-client.mjs';
import { createFakeDocument, FakeElement } from '../../helpers/dom-canvas-stub.js';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs, { createReadStream, existsSync, mkdtempSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path, { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/apk-kb.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("apk-kb", async () => {
      const REPO_ROOT = __imp_0_REPO_ROOT;
/** Tests for the unified 6-APK Knowledge Base (`tools/apk-kb/`).
 *
 * Verifies:
 *   - Tracked `reference/kb/rop{1..6}/` schema, self-hash pins & <= 30 MiB budget
 *   - 6/6 APK & container SHA-256 bindings (including Pack 6 dual guests + 004566.bin)
 *   - Packs 1–4 DWARF structs/functions + Packs 1–6 AArch64 bridge + DEX/JNI bindings
 *   - Instant (< 50 ms) queries across Packs 1–6 without opening any APK
 *   - Pack 4 standalone asset completeness parity (all 10 checks incl. src/ & pins)
 *   - Streaming APK safety (zero whole-APK RAM loads in extract_kb.py)
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const QUERY_CLI = path.join(REPO_ROOT, 'tools', 'apk-kb', 'query.mjs');

test('apk-kb: reference/kb/ exists, matches schema-v1, and stays within <= 30 MiB budget', () => {
  assert.equal(path.resolve(HERE, '..'), REPO_ROOT);
  const schemaPath = path.join(REPO_ROOT, 'reference', 'kb', 'schema-v1.json');
  assert.ok(fs.existsSync(schemaPath), 'reference/kb/schema-v1.json present');
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  assert.equal(schema.title, KB_FORMAT);

  const sz = measureDir(path.join(REPO_ROOT, 'reference', 'kb'));
  assert.ok(sz.files >= 49, `expected >= 49 KB files (6*8 + schema), got ${sz.files}`);
  assert.ok(sz.bytes > 1024 * 1024, `expected > 1 MiB KB payload, got ${sz.bytes}`);
  assert.ok(sz.bytes <= KB_BUDGET_BYTES, `reference/kb/ ${(sz.bytes / 1048576).toFixed(2)} MiB exceeds 30 MiB budget`);

  for (const packId of ALL_PACK_IDS) {
    const mf = JSON.parse(fs.readFileSync(path.join(kbPackDir(packId), 'manifest.json'), 'utf8'));
    assert.equal(mf.format, KB_FORMAT);
    assert.equal(mf.pack, packId);
    assert.equal(mf.referenceAssets?.apkSha256Match, true, `pack ${packId} APK SHA matches reference/assets`);
    assert.equal(mf.referenceAssets?.containerSha256Match, true, `pack ${packId} container SHA matches reference/assets`);
  }
});

test('apk-kb: 6/6 KB verification & live APK SHA-256 bindings pass', async () => {
  const rep = await runVerify({
    packs: [1, 2, 3, 4, 5, 6],
    skipAssets: true,
    quiet: true,
  });
  assert.equal(rep.ok, true, `verify failures: ${rep.failures.join('; ')}`);
  assert.equal(rep.packsPassed, 6);
  for (const p of [1, 2, 3, 4]) {
    assert.equal(rep.kb[p].apkLiveStatus, 'verified', `tracked pack ${p} APK live SHA-256 verified`);
  }
  for (const p of [5, 6]) {
    assert.ok(
      rep.kb[p].apkLiveStatus === 'verified' || rep.kb[p].apkLiveStatus === 'absent-gitignored',
      `pack ${p} live APK status=${rep.kb[p].apkLiveStatus}`,
    );
  }
});

test('apk-kb: Pack 6 indexes both original & theater (004566.bin) guests + all 6 AArch64 bridges', () => {
  const p6Manifest = JSON.parse(fs.readFileSync(path.join(kbPackDir(6), 'manifest.json'), 'utf8'));
  const roles = p6Manifest.guests.map((g) => g.role).sort();
  assert.deepEqual(roles, ['guest', 'guest_theater']);
  const theater = p6Manifest.guests.find((g) => g.role === 'guest_theater');
  assert.equal(theater.referenceAssetPath, 'reference/assets/rop6/files/004566.bin');
  assert.equal(theater.referenceAssetMatch, true, 'Pack 6 theater ELF SHA-256 matches tracked 004566.bin');

  for (const packId of ALL_PACK_IDS) {
    const syms = JSON.parse(fs.readFileSync(path.join(kbPackDir(packId), 'symbols.json'), 'utf8'));
    assert.ok(syms.binaries.bridge, `pack ${packId} bridge present`);
    assert.equal(syms.binaries.bridge.arch, 'aarch64');
    assert.ok(syms.binaries.bridge.dynsymCount >= 5900, `pack ${packId} bridge dynsymCount=${syms.binaries.bridge.dynsymCount}`);
    assert.ok(syms.binaries.bridge.jniExports.length >= 12, `pack ${packId} bridge jniExports`);
  }
});

test('apk-kb: instant (< 50 ms) queries across Packs 1–6 (addr, sym, dwarf, jni, dex, xref, op, asset, str)', async () => {
  // Pack 1 addr query
  const p1Addr = await queryKb({ pack: 1, cmd: 'at', value: '0x3c878' });
  assert.ok(p1Addr.elapsedMs < 50, `p1 --addr took ${p1Addr.elapsedMs} ms (>= 50 ms)`);
  assert.equal(p1Addr.matches[0]?.name, 'GameFrame_checkTouchPoint');
  assert.equal(p1Addr.matches[0]?.offsetHex, '+0x178');

  // Pack 1 DWARF & asset & str
  const p1Dwarf = await queryKb({ pack: 1, cmd: 'dwarf', value: '' });
  assert.ok(p1Dwarf.elapsedMs < 50, `p1 dwarf took ${p1Dwarf.elapsedMs} ms`);
  assert.equal(p1Dwarf.stripped, false);
  assert.ok(p1Dwarf.structs.length > 0 && p1Dwarf.functions.length > 0);

  const p1Asset = await queryKb({ pack: 1, cmd: 'asset', value: 'c/RPT' });
  assert.ok(p1Asset.elapsedMs < 50, `p1 asset took ${p1Asset.elapsedMs} ms`);
  assert.ok(p1Asset.matches.some((m) => m.name === 'c/RPT'));

  // Pack 2-4 DWARF populated
  for (const p of [2, 3, 4]) {
    const dw = await queryKb({ pack: p, cmd: 'dwarf', value: '' });
    assert.ok(dw.elapsedMs < 50, `p${p} dwarf took ${dw.elapsedMs} ms`);
    assert.equal(dw.stripped, false, `pack ${p} DWARF extracted`);
    assert.ok(dw.structs.length > 0 && dw.functions.length > 0, `pack ${p} DWARF non-empty`);
  }

  // Pack 4 JNI binding
  const p4Jni = await queryKb({ pack: 4, cmd: 'jni', value: 'NativeBridge' });
  assert.ok(p4Jni.elapsedMs < 50, `p4 jni took ${p4Jni.elapsedMs} ms`);
  assert.ok(p4Jni.matches.length >= 10);
  assert.ok(p4Jni.matches.every((b) => typeof b.bridgeVa === 'number' && b.bridgeVa > 0));

  // Pack 5 DEX host class
  const p5Dex = await queryKb({ pack: 5, cmd: 'dex', value: 'AudioBridge' });
  assert.ok(p5Dex.elapsedMs < 50, `p5 dex took ${p5Dex.elapsedMs} ms`);
  assert.ok(p5Dex.classes.length >= 1);

  // Pack 6 guest_theater symbol + xref + opcode 182
  const p6Op = await queryKb({ pack: 6, cmd: 'op', value: '182' });
  assert.ok(p6Op.elapsedMs < 50, `p6 op took ${p6Op.elapsedMs} ms`);
  assert.equal(p6Op.matches[0]?.id, 182);

  const p6TheaterXref = await queryKb({ pack: 6, cmd: 'xref', value: '0x199238', bin: 'guest_theater' });
  assert.ok(p6TheaterXref.elapsedMs < 50, `p6 theater xref took ${p6TheaterXref.elapsedMs} ms`);
  assert.equal(p6TheaterXref.targets.length, 1);
  assert.ok(p6TheaterXref.targets[0].callees.length > 0);
});

test('apk-kb: CLI query.mjs --pack 1 --addr 0x3c878 --json returns accurate result under 50 ms', () => {
  const out = execFileSync(process.execPath, [QUERY_CLI, '--pack', '1', '--addr', '0x3c878', '--json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const doc = JSON.parse(out);
  assert.equal(doc.pack, 1);
  assert.equal(doc.matches[0]?.name, 'GameFrame_checkTouchPoint');
  assert.ok(doc.elapsedMs < 50, `CLI query internal elapsedMs=${doc.elapsedMs} ms`);
});

test('apk-kb: Pack 4 standalone asset completeness verifier passes all 10 checks', async () => {
  const rep = await runPack4Completeness({ hash: true, build: false });
  assert.equal(rep.ok, true, `pack 4 completeness failures: ${rep.failures.join('; ')}`);
  assert.equal(rep.checks.length, 10);
  for (const c of rep.checks) {
    assert.equal(c.ok, true, `check ${c.id} failed: ${c.failures.join('; ')}`);
  }
});

test('apk-kb: extract_kb.py streams APKs cleanly without whole-file read_bytes()', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'tools', 'apk-kb', 'extract_kb.py'), 'utf8');
  assert.equal(src.includes('.read_bytes()'), false, 'extract_kb.py must never read whole APK into RAM');
  assert.match(src, /with zipfile\.ZipFile\(/);
  assert.match(src, /with zf\.open\(/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/diff-harness.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("diff-harness", async () => {
      const REPO_ROOT = __imp_1_REPO_ROOT;
// Empirical verification suite for tools/diff-harness/ (Phase 1 Item 4 / E3 G4).
// Proves:
//   1. Persistent Unicorn ARM32 snapshot/restore < 0.5 s on Pack 1 + clean Pack 2/3/4 probes.
//   2. 4-channel comparator detects 1-bit state mutations, 1-px RGB565 mutations,
//      audio/storage ledger drift, RNG drift, and enforces strict-original vs patched modes.
//   3. Deterministic mulberry32 fuzzer + delta-debugging shrinker reduce a multi-step
//      failing trace with a canary divergence to a minimal <= 10-step reproducer JSON.
//   4. Clean worker shutdown (`quit` / `finally`, zero orphan Python processes).


function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function makeSyntheticObservation({ width = 8, height = 4 } = {}) {
  const fb = Buffer.alloc(width * height * 2);
  for (let i = 0; i < width * height; i += 1) {
    fb.writeUInt16LE((i * 137) & 0xFFFF, i * 2);
  }
  return {
    pack: 1,
    step: 1,
    clock_ms: 100055,
    state: {
      mapId: 0,
      bInGame: 1,
      owners: ['GameFrame_Process', 'GameFrame_Render', 'GameFrame_KeyPressed'],
      bag: [0xFF, 0xFF, 0xFF],
      banks: {
        event: [0, 0, 0, 0],
        char: [1, 0],
      },
    },
    ledgers: {
      audio: [{ op: 'play', handle: 0x30001000, name: 'm/BGM01', parameter: -1 }],
      storage: [{ op: 'read', name: 'save0', size: 128, exists: false }],
    },
    visual: {
      width,
      height,
      format: 'RGB565LE',
      framebuffer_sha256: sha256Hex(fb),
      framebuffer_deflate_b64: deflateSync(fb, { level: 1 }).toString('base64'),
      draws: [['region', 'bg0', 0, 0, 0, 8, 4, 0, 0]],
    },
    rng: {
      mode: 'inject',
      calls: [{ seq: 1, lo: -5, hi: 5, value: 2 }],
      total_calls: 1,
      state_digest: 'abc123',
    },
  };
}

test('4-channel comparator detects 1-bit state, 1-px RGB565, ledger, and RNG mutations', () => {
  const base = makeSyntheticObservation();
  const exact = compareStep(base, structuredClone(base), { mode: 'strict-original' });
  assert.equal(exact.ok, true);
  assert.equal(exact.diffs.length, 0);

  // 1-bit state mutation
  const { mutated: stateMut, injected: stateInfo } = injectCanaryMutation(base, 'state-1bit', {
    bank: 'event',
    index: 2,
    bit: 3,
  });
  const stateCmp = compareStep(base, stateMut, { mode: 'strict-original' });
  assert.equal(stateCmp.ok, false);
  assert.equal(stateCmp.channels.state.ok, false);
  assert.equal(stateCmp.channels.state.diffs.length, 1);
  assert.equal(stateCmp.channels.state.diffs[0].path, stateInfo.path);
  assert.equal(stateCmp.channels.state.diffs[0].xorMask, 1 << 3);
  assert.equal(stateCmp.channels.state.diffs[0].differingBits, 1);

  // 1-pixel RGB565 framebuffer mutation
  const { mutated: pxMut } = injectCanaryMutation(base, 'pixel-1px', { x: 5, y: 2 });
  const pxCmp = compareStep(base, pxMut, { mode: 'strict-original' });
  assert.equal(pxCmp.ok, false);
  assert.equal(pxCmp.channels.visual.ok, false);
  assert.equal(pxCmp.channels.visual.pixelSummary.different_pixels, 1);
  assert.deepEqual(pxCmp.channels.visual.pixelSummary.bounds, [5, 2, 5, 2]);
  assert.equal(pxCmp.channels.visual.pixelSummary.first[0].x, 5);
  assert.equal(pxCmp.channels.visual.pixelSummary.first[0].y, 2);
  assert.equal(pxCmp.channels.visual.pixelSummary.first[0].xor, 1);

  // Audio/storage ledger mutation
  const { mutated: ledMut } = injectCanaryMutation(base, 'ledger');
  const ledCmp = compareStep(base, ledMut, { mode: 'strict-original' });
  assert.equal(ledCmp.ok, false);
  assert.equal(ledCmp.channels.ledgers.ok, false);
  assert.equal(ledCmp.channels.ledgers.domain, 'audio-and-storage-call-ledger-not-pcm');

  // RNG mutation
  const { mutated: rngMut } = injectCanaryMutation(base, 'rng');
  const rngCmp = compareStep(base, rngMut, { mode: 'strict-original' });
  assert.equal(rngCmp.ok, false);
  assert.equal(rngCmp.channels.rng.ok, false);
});

test('comparator enforces strict-original vs patched ROP*-Bxx write-set contract', () => {
  const base = makeSyntheticObservation();
  const { mutated: pxMut } = injectCanaryMutation(base, 'pixel-1px', { x: 1, y: 1 });
  pxMut.patchFired = [{ id: 'ROP1-B140', site: 'EventMgr_drawDnArrow' }];

  // strict-original rejects even when patchFired is declared
  const strictRes = compareStep(base, pxMut, { mode: 'strict-original' });
  assert.equal(strictRes.ok, false);
  assert.equal(strictRes.explainedDiffs.length, 0);
  assert.equal(strictRes.unexplainedDiffs.length, 1);

  // patched mode accepts ONLY the declared visual write-set of ROP1-B140
  const patchedRes = compareStep(base, pxMut, { mode: 'patched' });
  assert.equal(patchedRes.ok, true);
  assert.equal(patchedRes.explainedDiffs.length, 1);
  assert.equal(patchedRes.explainedDiffs[0].explainedBy.id, 'ROP1-B140');
  assert.equal(patchedRes.unexplainedDiffs.length, 0);

  // Collateral state mutation outside ROP1-B140's visual write-set MUST still fail in patched mode!
  const { mutated: collateral } = injectCanaryMutation(pxMut, 'state-1bit', { bank: 'char', index: 0, bit: 0 });
  const collateralRes = compareStep(base, collateral, { mode: 'patched' });
  assert.equal(collateralRes.ok, false);
  assert.equal(collateralRes.explainedDiffs.length, 1);
  assert.equal(collateralRes.unexplainedDiffs.length, 1);
  assert.equal(collateralRes.unexplainedDiffs[0].channel, 'state');
});

test('RGB565 vs RGBA8 classifier separates quantization bucket differences from true pixel diffs', () => {
  const native565 = Buffer.alloc(4); // 2x1
  const px0 = (16 << 11) | (32 << 5) | 16; // R5=16, G6=32, B5=16
  native565.writeUInt16LE(px0, 0);
  native565.writeUInt16LE(px0, 2);

  // Same 5/6/5 high bits, slightly different low 3/2/3 bits in RGBA8
  const rgbaBucket = Buffer.from([
    (16 << 3) | 1, (32 << 2) | 1, (16 << 3) | 1, 255,
    (16 << 3) | 0, (32 << 2) | 0, (16 << 3) | 0, 255,
  ]);
  const bucketRes = compareRgb565WithRgba8(native565, rgbaBucket, 2, 1);
  assert.equal(bucketRes.different_pixels, 0);
  assert.equal(bucketRes.classification, 'SAME_RGB565_BUCKET_RGBA8_DIFFERENCE');

  // True 1-px RGB565 divergence
  const rgbaDiv = Buffer.from(rgbaBucket);
  rgbaDiv[0] = 17 << 3;
  const divRes = compareRgb565WithRgba8(native565, rgbaDiv, 2, 1);
  assert.equal(divRes.different_pixels, 1);
  assert.equal(divRes.classification, 'RGB565_DIVERGENCE');
});

test('mulberry32 fuzzer generates deterministic traces within pack bounds', () => {
  const r1 = mulberry32(42);
  const r2 = mulberry32(42);
  assert.deepEqual(
    Array.from({ length: 16 }, () => r1()),
    Array.from({ length: 16 }, () => r2()),
  );
  const t1 = generateActionTrace(99, 25, { pack: 4, rngSyncSeed: 777 });
  const t2 = generateActionTrace(99, 25, { pack: 4, rngSyncSeed: 777 });
  assert.deepEqual(t1, t2);
  assert.equal(t1[0].kind, 'rng_sync');
  assert.equal(t1.length, 26);
  for (const act of t1) {
    if (act.kind === 'pointer') {
      assert.ok(act.x >= 0 && act.x < 400);
      assert.ok(act.y >= 0 && act.y < 240);
    }
  }
});

test('Pack 1 persistent worker: snapshot/restore < 0.5 s, 1-bit & 1-px canary, shrinker <= 10 steps, clean shutdown', async () => {
  const worker = new DiffWorkerClient({ root: REPO_ROOT });
  const workerPid = worker.pid;
  assert.ok(Number.isInteger(workerPid) && workerPid > 0, 'Worker PID must be assigned');
  const tmpDir = mkdtempSync(join(tmpdir(), 'diff-harness-test-'));

  try {
    const boot = await worker.boot(1, { include_fb: true });
    assert.equal(boot.pack, 1);
    assert.equal(boot.vfs_records, 522);
    assert.equal(boot.screen.width, 240);
    assert.equal(boot.screen.height, 400);

    const snap = await worker.snapshot('title');
    assert.equal(snap.name, 'title');
    assert.ok(snap.bytes > 0);

    // Step forward, capture full observation, restore snapshot, and prove < 500ms + exact determinism
    const obsA = await worker.step({ kind: 'tick' }, { includeFb: true });
    await worker.step({ kind: 'key', code: 53 }, { includeFb: false });
    const restore = await worker.restore('title');
    assert.ok(
      restore.elapsed_ms < 500,
      `Pack 1 restore took ${restore.elapsed_ms}ms (must be < 500ms)`,
    );
    const obsB = await worker.step({ kind: 'tick' }, { includeFb: true });
    assert.equal(compareStep(obsA, obsB, { mode: 'strict-original' }).ok, true);

    // Canary 1: 1-bit state mutation on live Pack 1 observation
    const stateMut = injectCanaryMutation(obsB, 'state-1bit');
    const stateCmp = compareStep(obsA, stateMut.mutated, { mode: 'strict-original' });
    assert.equal(stateCmp.ok, false);
    assert.equal(stateCmp.channels.state.diffs[0].differingBits, 1);

    // Canary 2: 1-px RGB565 framebuffer mutation on live Pack 1 observation
    const pxMut = injectCanaryMutation(obsB, 'pixel-1px', { x: 120, y: 200 });
    const pxCmp = compareStep(obsA, pxMut.mutated, { mode: 'strict-original' });
    assert.equal(pxCmp.ok, false);
    assert.equal(pxCmp.channels.visual.pixelSummary.different_pixels, 1);
    assert.equal(pxCmp.channels.visual.pixelSummary.first[0].x, 120);
    assert.equal(pxCmp.channels.visual.pixelSummary.first[0].y, 200);

    // Two native runs of each seeded input using the same cached snapshot.
    const fuzz = await runSeededFuzz(worker, {
      pack: 1,
      snapshotName: 'title',
      seeds: 3,
      steps: 8,
      nativeReplay: true,
    });
    assert.equal(fuzz.comparison, 'native-replay');
    assert.equal(fuzz.passed, 3);
    assert.equal(fuzz.diverged, 0);
    assert.ok(fuzz.maxRestoreMs < 500, `Max fuzz restore ${fuzz.maxRestoreMs}ms >= 500ms`);

    // Delta-debugging shrinker on a 25-step trace where a 2-step sequence triggers a canary divergence
    const trace = generateActionTrace(2026, 25, { pack: 1 });
    trace[9] = { kind: 'key', code: 53, dt_ms: 55, tag: 'arm' };
    trace[18] = { kind: 'pointer', action: 'tap', x: 120, y: 200, dt_ms: 55, tag: 'fire' };

    const repro = await shrinkTrace(
      trace,
      async (candidate) => {
        await worker.restore('title');
        let armed = false;
        for (const act of candidate) {
          const obs = await worker.step(act, { includeFb: false });
          if (act.tag === 'arm') armed = true;
          if (armed && act.tag === 'fire') {
            const fault = injectCanaryMutation(obs, 'state-1bit');
            const cmp = compareStep(obs, fault.mutated, { mode: 'strict-original' });
            return { failed: !cmp.ok, divergence: cmp };
          }
        }
        return { failed: false, divergence: null };
      },
      { maxSteps: 10, matchChannel: 'state' },
    );

    assert.equal(repro.withinTarget, true);
    assert.ok(repro.shrunkLength <= 10, `Expected <= 10 shrunk steps, got ${repro.shrunkLength}`);
    assert.equal(repro.shrunkLength, 2, 'Exact 2-step arm->fire dependency should shrink to 2 steps');
    assert.equal(repro.steps[0].tag, 'arm');
    assert.equal(repro.steps[1].tag, 'fire');

    const reproPath = join(tmpDir, 'pack1-canary-repro.json');
    writeReproducer(reproPath, repro);
    const saved = JSON.parse(readFileSync(reproPath, 'utf8'));
    assert.equal(saved.schema, 'diff-harness-repro-v1');
    assert.equal(saved.shrunkLength, 2);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
    await worker.close();
  }

  assert.equal(worker.closed, true);
  assert.equal(isPidAlive(workerPid), false, `Orphan Python worker PID ${workerPid} still alive after close()`);
});

test('Packs 2, 3, and 4 probe cleanly with < 0.5 s snapshot/restore and deterministic stepping', async () => {
  const worker = new DiffWorkerClient({ root: REPO_ROOT });
  const workerPid = worker.pid;
  const expected = [
    { pack: 2, vfs: 1111, w: 240, h: 400 },
    { pack: 3, vfs: 1411, w: 240, h: 400 },
    { pack: 4, vfs: 2206, w: 400, h: 240 },
  ];

  try {
    for (const cfg of expected) {
      const boot = await worker.boot(cfg.pack, { fast_draws: false });
      assert.equal(boot.pack, cfg.pack);
      assert.equal(boot.vfs_records, cfg.vfs);
      assert.equal(boot.screen.width, cfg.w);
      assert.equal(boot.screen.height, cfg.h);

      await worker.snapshot(`p${cfg.pack}-init`);
      const step1 = await worker.step({ kind: 'tick' }, { includeFb: true });
      await worker.step({ kind: 'rng_sync', mode: 'inject', seed: 12345 }, { includeFb: false });
      const restore = await worker.restore(`p${cfg.pack}-init`);
      assert.ok(
        restore.elapsed_ms < 500,
        `Pack ${cfg.pack} restore took ${restore.elapsed_ms}ms (must be < 500ms)`,
      );
      const step1Replay = await worker.step({ kind: 'tick' }, { includeFb: true });
      const cmp = compareStep(step1, step1Replay, { mode: 'strict-original' });
      assert.equal(cmp.ok, true, `Pack ${cfg.pack} deterministic replay after restore failed`);
    }
  } finally {
    await worker.close();
  }

  assert.equal(worker.closed, true);
  assert.equal(isPidAlive(workerPid), false, `Orphan Python worker PID ${workerPid} still alive`);
});

test('Seeded CLI fails closed without a product JS driver', () => {
  const result = spawnSync(
    process.execPath,
    [join(REPO_ROOT, 'tools/diff-harness/cli.mjs'), '--pack', '1', '--seeds', '25', '--steps', '30', '--json'],
    { cwd: REPO_ROOT, encoding: 'utf8', windowsHide: true, timeout: 10000 },
  );
  assert.equal(result.status, 2, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, false);
  assert.equal(report.status, 'UNAVAILABLE');
  assert.equal(report.comparison, 'native-vs-js');
  assert.equal(report.full_pack_parity, 'NOT_PROVEN');
  assert.match(report.reason, /independent product JS driver/);
  assert.equal('passed' in report, false);
});

test('Differential episode receives only inputs and reports independent state mismatches', async () => {
  const trace = [{ kind: 'tick' }];
  let restored = 0;
  const worker = {
    restore: async () => ({ elapsed_ms: ++restored }),
    step: async () => makeSyntheticObservation(),
  };
  await assert.rejects(runTraceEpisode(worker, { trace }), /independent JS step function/);
  await assert.rejects(runSeededFuzz(worker, { seeds: 1 }), /independent JS episode factory/);
  assert.equal(restored, 0);
  const result = await runTraceEpisode(worker, {
    trace,
    jsStepFn: async (...input) => {
      assert.deepEqual(input, [trace[0], 0]);
      const independent = makeSyntheticObservation();
      independent.state.mapId = 1;
      return independent;
    },
  });
  assert.equal(result.comparison, 'native-vs-js');
  assert.equal(result.status, 'diverged');
  assert.equal(result.divergence.unexplainedDiffs[0].path, 'state.mapId');
});

test('Native replay detects changes between separate executions', async () => {
  let restored = 0;
  const worker = {
    restore: async () => ({ elapsed_ms: ++restored }),
    step: async () => {
      const observation = makeSyntheticObservation();
      observation.state.mapId = restored;
      return observation;
    },
  };
  const result = await runSeededFuzz(worker, { nativeReplay: true, seeds: 1, steps: 1 });
  assert.equal(restored, 2);
  assert.equal(result.comparison, 'native-replay');
  assert.equal(result.passed, 0);
  assert.equal(result.diverged, 1);
  assert.equal(result.episodes[0].divergence.unexplainedDiffs[0].path, 'state.mapId');
});

test('CLI --pack 1 --canary exits 0 and emits valid JSON report', () => {
  const out = execFileSync(
    process.execPath,
    [join(REPO_ROOT, 'tools/diff-harness/cli.mjs'), '--pack', '1', '--canary', '--json'],
    { cwd: REPO_ROOT, encoding: 'utf8', windowsHide: true, timeout: 60000 },
  );
  const report = JSON.parse(out);
  assert.equal(report.ok, true);
  assert.equal(report.pack, 1);
  assert.equal(report.comparison, 'native-canary');
  assert.equal(report.full_pack_parity, 'NOT_PROVEN');
  assert.equal(report.checks.restoreUnder500ms, true);
  assert.equal(report.checks.deterministicReplay, true);
  assert.equal(report.checks.state1BitDetected, true);
  assert.equal(report.checks.pixel1PxDetected, true);
  assert.equal(report.checks.patchedModeExplainsApprovedDelta, true);
  assert.equal(report.checks.shrinkerReducedToMax10, true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p1-tooling-io.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p1-tooling-io", async () => {
/** Phase 1 Item 5 verification tests:
 *  - scripts/lib/http-static.mjs streaming HEAD/Range (proving zero full-file read) & socket cleanup
 *  - scripts/lib/zip-reader.mjs + scripts/rop5-pack.mjs CRC-32 offset (+16, not +14) fix
 *  - scripts/rop6-pack.mjs 0x80 checksum verification fix (0xca953de7 XOR fold)
 *  - server/lib/http-redirect.js + server/local-save-service.js safeReturnTo credential-URL rejection
 *  - tests/helpers/rop4-host-stub.js & tests/helpers/lib/fake-browser-dom.js getAttribute fix
 *  - scripts/lib/node-resources.mjs withTempDir & withFileDescriptor cleanup guarantees
 *  - scripts/rop6-solve.mjs runWorkStealingPool dynamic dispatch & fail-fast exit cleanup
 *  - scripts/check_py_resources.py positive & negative resource-safety checks
 */

const ROOT = resolve(__TESTS_DIR, '..');

/** Build a valid single-entry STORED ZIP where DOS mod-date (+14) is distinct from real CRC-32 (+16). */
function buildStoredZip(name, payload, { modTime = 0x1234, modDate = 0x5a21, corruptPayloadByte = false } = {}) {
  const nameBuf = Buffer.from(name, 'utf8');
  const data = Buffer.from(payload);
  const realCrc = crc32(data, 0) >>> 0;
  const storedData = Buffer.from(data);
  if (corruptPayloadByte && storedData.length > 0) storedData[0] ^= 0xff;

  const lh = Buffer.alloc(30 + nameBuf.length);
  lh.writeUInt32LE(0x04034b50, 0);
  lh.writeUInt16LE(20, 4);
  lh.writeUInt16LE(0, 6);
  lh.writeUInt16LE(0, 8); // STORED
  lh.writeUInt16LE(modTime, 10);
  lh.writeUInt16LE(modDate, 12);
  lh.writeUInt32LE(realCrc, 14);
  lh.writeUInt32LE(data.length, 18);
  lh.writeUInt32LE(data.length, 22);
  lh.writeUInt16LE(nameBuf.length, 26);
  lh.writeUInt16LE(0, 28);
  nameBuf.copy(lh, 30);

  const cdOffset = lh.length + storedData.length;
  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0, 8);
  cd.writeUInt16LE(0, 10); // STORED
  cd.writeUInt16LE(modTime, 12);
  cd.writeUInt16LE(modDate, 14); // deliberately distinct from CRC-32 at +16
  cd.writeUInt32LE(realCrc, 16);
  cd.writeUInt32LE(data.length, 20);
  cd.writeUInt32LE(data.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt16LE(0, 30);
  cd.writeUInt16LE(0, 32);
  cd.writeUInt16LE(0, 34);
  cd.writeUInt16LE(0, 36);
  cd.writeUInt32LE(0, 38);
  cd.writeUInt32LE(0, 42); // local header offset
  nameBuf.copy(cd, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return { bytes: Buffer.concat([lh, storedData, cd, eocd]), realCrc, modDate };
}

/** Build a minimal pack-6 ftt\0 variant-1 container with a single raw file carrying the 0x80 checksum bit. */
function buildRop6ChecksumContainer(payload, { tamperChecksum = false } = {}) {
  const data = Buffer.from(payload);
  const trailer = Buffer.alloc(4);
  const expectedChecksum = foldChecksum(data, data.length);
  trailer.writeUInt32LE(tamperChecksum ? ((expectedChecksum ^ 1) >>> 0) : expectedChecksum, 0);

  // Root DIR chunk: [u8 type=0][u8 b1=0][u16 count=1][u32 offset[0]=0]
  const rootDir = Buffer.alloc(8);
  rootDir.writeUInt8(0, 0);
  rootDir.writeUInt8(0, 1);
  rootDir.writeUInt16LE(1, 2);
  rootDir.writeUInt32LE(0, 4);

  // Child FILE chunk: [u8 type=1][u8 subtype=0][u16 0][u32 lo=(data.length<<8)|codec|0x80][u32 hi=data.length] + payload + checksum
  const fileHdr = Buffer.alloc(12);
  fileHdr.writeUInt8(1, 0);
  fileHdr.writeUInt8(0, 1);
  fileHdr.writeUInt16LE(0, 2);
  fileHdr.writeUInt32LE(((data.length << 8) | FTT6_CODEC_RAW | FTT6_CHECKSUM_BIT) >>> 0, 4);
  fileHdr.writeUInt32LE(data.length, 8);

  const totalSize = 12 + rootDir.length + fileHdr.length + data.length + trailer.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x00747466, 0); // 'ftt\0'
  header.writeUInt32LE(1, 4); // variant 1
  header.writeUInt32LE(totalSize, 8);

  return Buffer.concat([header, rootDir, fileHdr, data, trailer]);
}

test('http-static streams Range with bounded createReadStream, performs zero reads on HEAD, and tears down keep-alive sockets', async () => {
  await withTempDir('p1-http-static-', async (dir) => {
    const samplePath = join(dir, 'sample.bin');
    const payload = Buffer.alloc(65536);
    for (let i = 0; i < payload.length; i += 1) payload[i] = (i * 31 + 7) & 0xff;
    writeFileSync(samplePath, payload);

    const streamCalls = [];
    const server = createTrackedHttpServer(async (req, res) => {
      try {
        await sendStaticFile(req, res, samplePath, {
          createReadStream(filePath, opts) {
            streamCalls.push({ filePath, opts });
            return createReadStream(filePath, opts);
          },
        });
      } catch {
        res.writeHead(500);
        res.end();
      }
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. HEAD with and without Range must perform ZERO file reads.
      const headFull = await fetch(`${baseUrl}/sample.bin`, { method: 'HEAD' });
      assert.equal(headFull.status, 200);
      assert.equal(headFull.headers.get('content-length'), '65536');
      assert.equal(headFull.headers.get('accept-ranges'), 'bytes');
      assert.equal((await headFull.arrayBuffer()).byteLength, 0);

      const headRange = await fetch(`${baseUrl}/sample.bin`, {
        method: 'HEAD',
        headers: { Range: 'bytes=100-149' },
      });
      assert.equal(headRange.status, 206);
      assert.equal(headRange.headers.get('content-range'), 'bytes 100-149/65536');
      assert.equal(headRange.headers.get('content-length'), '50');
      assert.equal(streamCalls.length, 0, 'HEAD must never open a read stream');

      // 2. GET with Range opens createReadStream strictly for { start: 100, end: 149 }.
      const ranged = await fetch(`${baseUrl}/sample.bin`, {
        headers: { Range: 'bytes=100-149' },
      });
      assert.equal(ranged.status, 206);
      assert.equal(ranged.headers.get('content-range'), 'bytes 100-149/65536');
      const slice = Buffer.from(await ranged.arrayBuffer());
      assert.deepEqual(slice, payload.subarray(100, 150));
      assert.equal(streamCalls.length, 1);
      assert.deepEqual(streamCalls[0].opts, { start: 100, end: 149 });

      // 3. Unsatisfiable Range returns 416 without opening any read stream.
      const unsat = await fetch(`${baseUrl}/sample.bin`, {
        headers: { Range: 'bytes=999999-' },
      });
      assert.equal(unsat.status, 416);
      assert.equal(unsat.headers.get('content-range'), 'bytes */65536');
      assert.equal(streamCalls.length, 1);

      // 4. parseRange edge cases match RFC 9110.
      assert.deepEqual(parseRange('bytes=-16', 100), { from: 84, to: 99 });
      assert.deepEqual(parseRange('bytes=10-5', 100), { unsat: true });
      assert.equal(parseRange('bytes=0-1,2-3', 100), null);

      // 5. Open raw keep-alive TCP socket must not block closeGracefully().
      const idleSocket = net.createConnection({ host: '127.0.0.1', port });
      await new Promise((done) => idleSocket.once('connect', done));
      const t0 = Date.now();
      await server.closeGracefully(1000);
      const elapsed = Date.now() - t0;
      idleSocket.destroy();
      assert.ok(elapsed < 1000, `closeGracefully took ${elapsed}ms with open keep-alive socket`);
    } finally {
      await server.closeGracefully(1000);
    }
  });
});

test('zip-reader & rop5-pack read real CRC-32 at central-directory offset +16 (not +14 mod-date)', async () => {
  await withTempDir('p1-zip-crc-', async (dir) => {
    const payload = Buffer.from('Room of Prey central directory CRC-32 verification payload');
    const good = buildStoredZip('probe.txt', payload);
    const bad = buildStoredZip('probe.txt', payload, { corruptPayloadByte: true });
    const goodPath = join(dir, 'good.zip');
    const badPath = join(dir, 'bad.zip');
    writeFileSync(goodPath, good.bytes);
    writeFileSync(badPath, bad.bytes);

    // Direct zip-reader check: CRC must equal realCrc (offset +16), never modDate (+14).
    const cd = listZipEntries(goodPath);
    assert.equal(cd.entries.length, 1);
    assert.equal(cd.entries[0].crc, good.realCrc);
    assert.notEqual(cd.entries[0].crc & 0xffff, good.modDate);

    const handle = openZip(goodPath);
    try {
      const extracted = handle.readEntry('probe.txt', { verifyCrc: true });
      assert.deepEqual(extracted, payload);
    } finally {
      handle.close();
    }

    // Corrupt payload must fail CRC-32 verification.
    const badCd = listZipEntries(bad.bytes);
    assert.throws(() => readZipEntry(bad.bytes, badCd.entries[0], { verifyCrc: true }), /crc mismatch/i);

    // rop5-pack.mjs cutover check: readCentralDirectory & extractEntry use +16 CRC.
    const rop5Cd = readRop5Cd(goodPath);
    assert.equal(rop5Cd.entries[0].crc, good.realCrc);
    const rop5Extracted = await extractRop5Entry(goodPath, 'probe.txt');
    assert.deepEqual(rop5Extracted.data, payload);
  });
});

test('rop6-pack accepts valid 0x80 checksummed entries (0xca953de7 XOR fold) and rejects tampered checksums', () => {
  const payload = Buffer.from('Gray City 2 checksummed ftt payload 0123456789abcdef');
  const validContainer = buildRop6ChecksumContainer(payload);
  const parsedValid = parseRop6Container(validContainer, { name: 'valid.ftt' });
  assert.equal(parsedValid.entries.length, 1);
  assert.equal(parsedValid.entries[0].file.hasChecksum, true);
  const decoded = decodeRop6Entry(validContainer, parsedValid.entries[0], { name: 'valid.ftt' });
  assert.deepEqual(decoded.checksum, { present: true, valid: true });
  assert.deepEqual(decoded.data, payload);

  const tamperedContainer = buildRop6ChecksumContainer(payload, { tamperChecksum: true });
  const parsedTampered = parseRop6Container(tamperedContainer, { name: 'tampered.ftt' });
  assert.throws(
    () => decodeRop6Entry(tamperedContainer, parsedTampered.entries[0], { name: 'tampered.ftt' }),
    (err) => err instanceof PackError && err.code === 'FTT_ERROR' && /checksum/i.test(err.message),
  );
});

test('safeReturnTo rejects credential-URL bypasses both in unit tests and live local-save-service redirects', async () => {
  // Valid same-origin destinations (supporting both returnTo and return_to).
  assert.equal(safeReturnTo(new URL('http://127.0.0.1:4173/api/session?returnTo=%2Fplay%3Fgame%3D5%23top')), '/play?game=5#top');
  assert.equal(safeReturnTo(new URL('http://127.0.0.1:4173/api/session?return_to=%2Findex.html%3Fgame%3D1')), '/index.html?game=1');

  // Credentialed, foreign, protocol-relative, backslash, control-char, and auth-loop targets all fall back to '/'.
  for (const evil of [
    'https://user:pass@127.0.0.1/',
    'http://alice:secret@localhost:4173/play',
    '//user:pass@evil.example/',
    '//evil.example/path',
    '/\\evil.example/',
    '/foo\r\nSet-Cookie: a=b',
    '/signin-with-chatgpt',
    '/signout-with-chatgpt',
    '/callback',
    'relative/path',
  ]) {
    assert.equal(safeReturnTo(evil, '/', { origin: 'http://127.0.0.1:4173' }), '/', `must reject: ${JSON.stringify(evil)}`);
  }

  // Live HTTP redirect through local-save-service.js (also verifies SQLite worker sync close() releases dir on Windows).
  await withTempDir('p1-save-redirect-', async (dir) => {
    const service = await createLocalSaveService({
      databasePath: join(dir, 'saves.sqlite'),
      enableMockAuth: true,
    });
    const server = createTrackedHttpServer(async (req, res) => {
      const handled = await service.handleRequest(req, res);
      if (!handled) {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address();
    try {
      const res = await fetch(
        `http://127.0.0.1:${port}/signin-with-chatgpt?returnTo=${encodeURIComponent('https://user:pass@127.0.0.1/steal')}`,
        { redirect: 'manual' },
      );
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('location'), '/');
    } finally {
      await server.closeGracefully(1000);
      service.close();
    }
  });
});

test('FakeElement.getAttribute returns stored attribute value (not attribute name) and null when absent', () => {
  const el = new FakeElement('btn');
  assert.equal(el.getAttribute('data-rop4-control'), null);
  el.setAttribute('data-rop4-control', 'new-game');
  assert.equal(el.getAttribute('data-rop4-control'), 'new-game');
  assert.notEqual(el.getAttribute('data-rop4-control'), 'data-rop4-control');

  const { doc } = createFakeDocument({ width: 400, height: 240 });
  const created = doc.createElement('button');
  created.setAttribute('aria-label', 'Start');
  assert.equal(created.getAttribute('aria-label'), 'Start');
});

test('withTempDir & withFileDescriptor clean up on both success and thrown errors', async () => {
  let createdSync = null;
  const syncRet = withTempDir('p1-tmp-sync-', (dir) => {
    createdSync = dir;
    assert.ok(dir.startsWith(tmpdir()), 'temp dir must live inside os.tmpdir()');
    writeFileSync(join(dir, 'a.txt'), 'ok');
    assert.equal(existsSync(dir), true);
    return 42;
  });
  assert.equal(syncRet, 42);
  assert.equal(existsSync(createdSync), false);

  let createdErr = null;
  await assert.rejects(
    withTempDir('p1-tmp-err-', async (dir) => {
      createdErr = dir;
      writeFileSync(join(dir, 'b.txt'), 'boom');
      throw new Error('intentional async failure');
    }),
    /intentional async failure/,
  );
  assert.equal(existsSync(createdErr), false);

  let capturedFd = -1;
  withTempDir('p1-fd-check-', (dir) => {
    const file = join(dir, 'data.bin');
    writeFileSync(file, 'hello');
    assert.throws(() => {
      withFileDescriptor(file, 'r', (fd) => {
        capturedFd = fd;
        const buf = Buffer.alloc(5);
        assert.equal(readSync(fd, buf, 0, 5, 0), 5);
        assert.equal(buf.toString('utf8'), 'hello');
        throw new Error('fd error');
      });
    }, /fd error/);
    // Reading from the closed FD must throw EBADF.
    assert.throws(() => readSync(capturedFd, Buffer.alloc(1), 0, 1, 0), (err) => err?.code === 'EBADF');
  });
});

test('runWorkStealingPool steals work dynamically across uneven workers and terminates siblings on unexpected worker exit', async () => {
  // 1. Fast worker steals remaining tasks while slow worker handles one slow task.
  const counts = [0, 0];
  const { results } = await runWorkStealingPool({
    items: [1, 2, 3, 4, 5, 6],
    workers: 2,
    createWorker(index) {
      const w = new EventEmitter();
      w.postMessage = (msg) => {
        if (msg.type === 'stop') {
          setImmediate(() => w.emit('exit', 0));
          return;
        }
        counts[index] += 1;
        const delay = index === 0 ? 60 : 2;
        setTimeout(() => w.emit('message', { type: 'result', row: msg.item * 10 }), delay);
      };
      w.terminate = async () => 0;
      setImmediate(() => w.emit('message', { type: 'ready' }));
      return w;
    },
  });
  assert.deepEqual(results.sort((a, b) => a - b), [10, 20, 30, 40, 50, 60]);
  assert.ok(counts[1] > counts[0], `fast worker should steal more items than slow worker (${counts[1]} vs ${counts[0]})`);

  // 2. Unexpected worker exit rejects immediately and terminates sibling workers.
  let siblingTerminated = false;
  await assert.rejects(
    runWorkStealingPool({
      items: [1, 2, 3, 4],
      workers: 2,
      createWorker(index) {
        const w = new EventEmitter();
        w.postMessage = (msg) => {
          if (msg.type === 'stop') return;
          if (index === 0) {
            setTimeout(() => w.emit('exit', 1), 10);
          }
          // Worker 1 hangs intentionally until terminated.
        };
        w.terminate = async () => {
          if (index === 1) siblingTerminated = true;
          return 0;
        };
        setImmediate(() => w.emit('message', { type: 'ready' }));
        return w;
      },
    }),
    /exited unexpectedly/i,
  );
  assert.equal(siblingTerminated, true, 'sibling worker must be terminated on crash');
});

test('check_py_resources.py rejects unmanaged open/Path.open/ZipFile/Image.open/Popen/Uc and passes clean code', () => {
  withTempDir('p1-py-check-', (dir) => {
    const badPy = join(dir, 'bad.py');
    const goodPy = join(dir, 'good.py');
    writeFileSync(badPy, [
      'import subprocess, zipfile',
      'from pathlib import Path',
      'from PIL import Image',
      'from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM',
      'data = open("a.txt").read()',
      'text = Path("b.txt").open("r").read()',
      'z = zipfile.ZipFile("c.zip")',
      'im = Image.open("d.png")',
      'p = subprocess.Popen(["echo", "hi"])',
      'u = Uc(UC_ARCH_ARM, UC_MODE_ARM)',
    ].join('\n'));
    writeFileSync(goodPy, [
      'import subprocess, zipfile',
      'from pathlib import Path',
      'from PIL import Image',
      'from uc_session import UcSession',
      'with open("a.txt") as f: data = f.read()',
      'with Path("b.txt").open("r") as f: text = f.read()',
      'with zipfile.ZipFile("c.zip") as z: names = z.namelist()',
      'with Image.open("d.png") as im: size = im.size',
      'with subprocess.Popen(["echo", "hi"]) as p: p.wait()',
      'with UcSession(1, 0) as u: pass',
    ].join('\n'));

    const runPy = join(ROOT, 'scripts', 'run-python.mjs');
    const checker = join(ROOT, 'scripts', 'check_py_resources.py');
    const badRes = spawnSync(process.execPath, [runPy, checker, badPy], { encoding: 'utf8', windowsHide: true });
    assert.notEqual(badRes.status, 0, 'checker must fail on unmanaged resources');
    for (const rule of ['[open]', '[Path.open]', '[ZipFile]', '[Image.open]', '[Popen]', '[Uc]']) {
      assert.ok(badRes.stdout.includes(rule), `expected rule ${rule} in output:\n${badRes.stdout}`);
    }

    const goodRes = spawnSync(process.execPath, [runPy, checker, goodPy], { encoding: 'utf8', windowsHide: true });
    assert.equal(goodRes.status, 0, `checker must pass on clean code:\n${goodRes.stdout}\n${goodRes.stderr}`);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p3-types-py.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p3-types-py", async () => {
const ROOT = resolve(__TESTS_DIR, '..');

const EXPECTED_WAVE_A = [
  'src/platform/contracts/pack-plugin.js',
  'src/platform/primitives/errors.js',
  'src/platform/primitives/base64.js',
  'src/platform/primitives/bitbank.js',
  'src/platform/primitives/frame-clock.js',
  'src/platform/primitives/viewport.js',
  'src/platform/primitives/binary.js',
  'src/platform/primitives/save-archive-zip.js',
  'src/platform/primitives/alpha-domains.js',
  'src/platform/primitives/anchors.js',
  'src/platform/primitives/catalog-csv.js',
  'src/platform/primitives/cfl-draw.js',
  'src/platform/primitives/cfl-script.js',
  'src/platform/primitives/cp949.js',
  'src/platform/primitives/hnf-font.js',
  'src/platform/shell/surface-contract.js',
  'src/platform/shell/dialogue-pager.js',
  'src/platform/shell/host-shell.js',
  'src/runtime/ports.js',
  'src/runtime/shell.js',
  'src/runtime/lifecycle.js',
  'src/runtime/browser-ports.js',
  'src/runtime/runtime.js',
  'src/platform/adapters/storage-local.js',
  'src/platform/adapters/ftt-asset-loader.js',
];

const EXPECTED_WAVE_B = [
  'src/packs/rop1/domain/patches/policy.js',
  'src/packs/rop1/domain/patches/dialogue-overlay.js',
  'src/packs/rop1/domain/patches/catalog-overlay.js',
  'src/packs/rop1/domain/patches/help-overlay.js',
  'src/packs/rop1/domain/patches/script-overlay.js',
  'src/packs/rop1/domain/patches/index.js',
  'src/entry.js',
  'src/game/registry.js',
  'src/game/series-list.js',
  'src/ui/game-select.js',
  'src/storage/safe-storage.js',
  'server/save-worker.js',
  'server/local-save-service.js',
  'server/lib/http-redirect.js',
  'server/lib/sqlite-worker.js',
];

const EXPECTED_WAVE_C = [
  'scripts/lib/http-static.mjs',
  'scripts/lib/zip-reader.mjs',
  'scripts/lib/extract-common.mjs',
  'scripts/lib/stage-pack.mjs',
  'scripts/lib/node-resources.mjs',
  'scripts/lib/qa-gate/classifier.mjs',
  'scripts/qa-gate.mjs',
  'scripts/qa-standards.mjs',
  'scripts/run-python.mjs',
];

const ALL_EXPECTED = [...EXPECTED_WAVE_A, ...EXPECTED_WAVE_B, ...EXPECTED_WAVE_C];

test(`tsconfig.check.json covers all ${ALL_EXPECTED.length} Wave A-C modules with // @ts-check`, () => {
  const cfgPath = join(ROOT, 'tsconfig.check.json');
  assert.ok(existsSync(cfgPath), 'tsconfig.check.json must exist at repo root');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const co = cfg.compilerOptions;
  assert.equal(co.allowJs, true);
  assert.equal(co.noEmit, true);
  assert.equal(co.target, 'ESNext');
  assert.equal(co.module, 'NodeNext');
  assert.equal(co.moduleResolution, 'NodeNext');
  assert.equal(co.noImplicitThis, true);
  assert.equal(co.alwaysStrict, true);
  assert.equal(co.skipLibCheck, true);

  const included = new Set(cfg.include || []);
  for (const rel of ALL_EXPECTED) {
    assert.ok(included.has(rel), `tsconfig.check.json missing ${rel}`);
    const full = join(ROOT, rel);
    assert.ok(existsSync(full), `included file missing on disk: ${rel}`);
    const lines = readFileSync(full, 'utf8').split(/\r?\n/);
    const checkLine = lines[0].startsWith('#!') ? lines[1] : lines[0];
    assert.equal(
      checkLine.trim(),
      '// @ts-check',
      `${rel} must begin with // @ts-check (after optional shebang)`,
    );
  }

  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts?.typecheck, 'tsc -p tsconfig.check.json --noEmit');
});

test('owned server and scripts modules use static node:sqlite and import.meta.dirname', () => {
  const sqliteWorker = readFileSync(join(ROOT, 'server/lib/sqlite-worker.js'), 'utf8');
  assert.match(sqliteWorker, /import\s*\{\s*DatabaseSync\s*\}\s*from\s*['"]node:sqlite['"]/);
  assert.doesNotMatch(sqliteWorker, /await\s+import\(\s*['"]node:sqlite['"]\s*\)/);

  const localSave = readFileSync(join(ROOT, 'server/local-save-service.js'), 'utf8');
  assert.doesNotMatch(localSave, /await\s+import\(\s*['"]node:sqlite['"]\s*\)/);

  for (const rel of [
    'server/local-save-service.js',
    'scripts/lib/extract-common.mjs',
    'scripts/qa-gate.mjs',
    'scripts/qa-standards.mjs',
  ]) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    assert.ok(src.includes('import.meta.dirname'), `${rel} should use import.meta.dirname`);
    assert.doesNotMatch(
      src,
      /fileURLToPath\(\s*new\s+URL\(/,
      `${rel} should not use legacy fileURLToPath(new URL(..., import.meta.url))`,
    );
  }
});

test('tsc -p tsconfig.check.json --noEmit exits 0 with 0 errors', () => {
  const res = process.platform === 'win32'
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'tsc -p tsconfig.check.json --noEmit'], {
      cwd: ROOT,
      encoding: 'utf8',
      windowsHide: true,
    })
    : spawnSync('tsc', ['-p', 'tsconfig.check.json', '--noEmit'], {
      cwd: ROOT,
      encoding: 'utf8',
      windowsHide: true,
    });
  assert.equal(res.error, undefined, `tsc launch failed: ${res.error?.message}`);
  assert.equal(res.status, 0, `tsc reported errors:\n${res.stdout}\n${res.stderr}`);
});

test('scripts/*.py and scripts/lib/*.py have 100% function type annotations and explicit UTF-8 encodings', () => {
  const auditCode = [
    'import ast, json, pathlib',
    'root = pathlib.Path(".")',
    'files = sorted(pathlib.Path("scripts").rglob("*.py"))',
    'report = {"files": len(files), "totalFunctions": 0, "missingAnnotations": [], "missingFuture": [], "missingEncoding": [], "compiledStructs": 0}',
    'for p in files:',
    '    src = p.read_text(encoding="utf-8")',
    '    tree = ast.parse(src, filename=str(p))',
    '    has_future = any(isinstance(n, ast.ImportFrom) and n.module == "__future__" and any(a.name == "annotations" for a in n.names) for n in tree.body)',
    '    if not has_future: report["missingFuture"].append(p.as_posix())',
    '    for n in ast.walk(tree):',
    '        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):',
    '            report["totalFunctions"] += 1',
    '            args = list(n.args.posonlyargs) + list(n.args.args) + list(n.args.kwonlyargs)',
    '            if n.args.vararg: args.append(n.args.vararg)',
    '            if n.args.kwarg: args.append(n.args.kwarg)',
    '            unann = [a.arg for a in args if a.annotation is None and a.arg not in ("self", "cls")]',
    '            if unann or n.returns is None:',
    '                report["missingAnnotations"].append({"file": p.as_posix(), "line": n.lineno, "name": n.name, "args": unann, "noReturn": n.returns is None})',
    '        elif isinstance(n, ast.Call):',
    '            if isinstance(n.func, ast.Attribute) and isinstance(n.func.value, ast.Name) and n.func.value.id == "struct" and n.func.attr == "Struct":',
    '                report["compiledStructs"] += 1',
    '            kw = {k.arg: k.value for k in n.keywords}',
    '            if isinstance(n.func, ast.Name) and n.func.id == "open":',
    '                mode = None',
    '                if len(n.args) >= 2 and isinstance(n.args[1], ast.Constant): mode = n.args[1].value',
    '                elif "mode" in kw and isinstance(kw["mode"], ast.Constant): mode = kw["mode"].value',
    '                if not (isinstance(mode, str) and "b" in mode) and "encoding" not in kw:',
    '                    report["missingEncoding"].append({"file": p.as_posix(), "line": n.lineno, "call": "open"})',
    '            elif isinstance(n.func, ast.Attribute) and n.func.attr in ("read_text", "write_text"):',
    '                if "encoding" not in kw:',
    '                    report["missingEncoding"].append({"file": p.as_posix(), "line": n.lineno, "call": n.func.attr})',
    '            elif isinstance(n.func, ast.Attribute) and n.func.attr == "open":',
    '                mode = None',
    '                if len(n.args) >= 1 and isinstance(n.args[0], ast.Constant): mode = n.args[0].value',
    '                elif "mode" in kw and isinstance(kw["mode"], ast.Constant): mode = kw["mode"].value',
    '                if not (isinstance(mode, str) and "b" in mode) and "encoding" not in kw:',
    '                    report["missingEncoding"].append({"file": p.as_posix(), "line": n.lineno, "call": ".open"})',
    'print(json.dumps(report))',
  ].join('\n');

  const res = spawnSync(
    process.execPath,
    [join(ROOT, 'scripts', 'run-python.mjs'), '-c', auditCode],
    { cwd: ROOT, encoding: 'utf8', windowsHide: true },
  );
  assert.equal(res.status, 0, `python AST audit failed:\n${res.stdout}\n${res.stderr}`);
  const report = JSON.parse(res.stdout.trim());
  assert.ok(report.files >= 10, `expected >= 10 Python scripts, found ${report.files}`);
  assert.ok(report.totalFunctions >= 175, `expected >= 175 functions, found ${report.totalFunctions}`);
  assert.deepEqual(report.missingFuture, [], 'all scripts/*.py must import annotations from __future__');
  assert.deepEqual(report.missingAnnotations, [], '100% of functions in scripts/*.py must have full param + return annotations');
  assert.deepEqual(report.missingEncoding, [], 'every text-mode open/read_text/write_text must pass explicit encoding=');
  assert.ok(report.compiledStructs > 0, 'hot struct formats must be precompiled into module-level struct.Struct constants');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p4-pack5-completion.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p4-pack5-completion", async () => {
const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

/** Minimal spec-faithful in-memory mock IndexedDB factory for Node unit tests. */
function createMockIndexedDB(backing = new Map()) {
  const schedule = (fn) => queueMicrotask(fn);
  const makeRequest = (exec) => {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null };
    schedule(() => {
      try {
        req.result = exec();
        req.onsuccess?.({ target: req });
      } catch (err) {
        req.error = err;
        req.onerror?.({ target: req });
      }
    });
    return req;
  };
  const getDbStore = (dbName, storeName) => {
    const key = `${dbName}::${storeName}`;
    if (!backing.has(key)) backing.set(key, new Map());
    return backing.get(key);
  };
  return {
    backing,
    open(dbName) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      schedule(() => {
        const stores = new Set();
        const db = {
          objectStoreNames: {
            contains: (name) => stores.has(name),
          },
          createObjectStore(name) {
            stores.add(name);
            getDbStore(dbName, name);
          },
          transaction(storeName) {
            const map = getDbStore(dbName, storeName);
            const tx = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore() {
                return {
                  getAllKeys: () => makeRequest(() => [...map.keys()]),
                  getAll: () => makeRequest(() => [...map.values()]),
                  put: (val, k) => makeRequest(() => { map.set(k, val); return k; }),
                  delete: (k) => makeRequest(() => { map.delete(k); }),
                  clear: () => makeRequest(() => { map.clear(); }),
                };
              },
            };
            schedule(() => queueMicrotask(() => tx.oncomplete?.({ target: tx })));
            return tx;
          },
          close() {},
        };
        req.result = db;
        req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };
}

/** Quota-capped localStorage mock (simulates the browser ~5 MB localStorage ceiling). */
function createQuotaLocalStorage(maxBytes = 5_000_000, initial = {}) {
  const map = new Map(Object.entries(initial));
  const usedBytes = () => {
    let n = 0;
    for (const [k, v] of map) n += k.length + String(v).length;
    return n;
  };
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) {
      const s = String(v);
      const prev = map.has(k) ? map.get(k).length : 0;
      if (usedBytes() - prev + (map.has(k) ? 0 : k.length) + s.length > maxBytes) {
        const err = new Error('QuotaExceededError: localStorage 5 MB limit reached');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(k, s);
    },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
}

const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
const stubAudio = () => ({
  playAudioEvent() {},
  tickSound() {},
  setOption() {},
  playUiSound(id) { return { id, file: 'stub' }; },
  playBgmFromSaved() { return { state: 'deferred' }; },
  snapshot() {
    return {
      ch: Array.from({ length: 6 }, () => ({ index: -1, vol: 60, loop: 1, playing: false })),
      opt: { vib: 1, bg: 60, eff: 60, voice: 60 },
    };
  },
});

async function makeBootDeps() {
  const surface = { width: 960, height: 640 };
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface, hosts: {} });
  const forms = await rop5RouterForms(fetchBytes);
  const hudForm = await rop5HudFormGeometry(fetchBytes, surface);
  return { boot, forms, hudForm, surface };
}

test('[p4-pack5] IndexedDB storage migrates localStorage keys and round-trips 11+ MB multi-chapter saves losslessly', async () => {
  const sharedBacking = new Map();
  const mockIdb = createMockIndexedDB(sharedBacking);
  const preLegacy = createQuotaLocalStorage(5_000_000, {
    [`${ROP5_SAVE_NS}agree`]: JSON.stringify({ format: 'roomofprey5-agree/1', version: 2 }),
    [`${ROP5_SAVE_NS}pos`]: JSON.stringify({ format: 'roomofprey5-pos/1', chapter: 0, block: 1001 }),
    [`${ROP5_SAVE_NS}hostprofile`]: JSON.stringify({ version: 1, clears: [0, 1] }),
    'unrelated.key': 'keep-untouched',
  });

  const store1 = createIndexedDbBackedStorage({
    dbName: 'roomofprey5-saves',
    storeName: 'kv',
    prefix: ROP5_SAVE_NS,
    fallbackStorage: preLegacy,
    indexedDB: mockIdb,
  });
  await store1.ready;

  assert.equal(store1.status().mode, 'idb');
  assert.equal(store1.status().migrated, 3, 'migrated all 3 pre-existing roomofprey5.* keys');
  assert.equal(store1.getItem(`${ROP5_SAVE_NS}hostprofile`), JSON.stringify({ version: 1, clears: [0, 1] }));

  // Write full 25 chapters (dg.0..24 + b.0..24) + sfa + agree totaling > 11.5 MB (> 2x localStorage cap!)
  const bigChunk = 'A'.repeat(235_000); // ~235 KB per chapter blob x 50 keys = ~11.75 MB
  let totalBytes = 0;
  const expectedByKey = new Map();
  for (let ch = 0; ch < 25; ch += 1) {
    const dgKey = `${ROP5_SAVE_NS}dg.${ch}`;
    const bKey = `${ROP5_SAVE_NS}b.${ch}`;
    const dgVal = JSON.stringify({ chapter: ch, kind: 'dg', marker: `ch-${ch}`, pad: bigChunk });
    const bVal = JSON.stringify({ chapter: ch, kind: 'b', marker: `b-${ch}`, pad: bigChunk });
    assert.equal(store1.setItem(dgKey, dgVal), true);
    assert.equal(store1.setItem(bKey, bVal), true);
    expectedByKey.set(dgKey, dgVal);
    expectedByKey.set(bKey, bVal);
    totalBytes += dgVal.length + bVal.length;
  }
  const sfaWrite = writeRoP5SfA(store1, new Uint8Array(ROP5_SAVE_SIZES.sfa), 123456);
  const agreeWrite = writeRoP5Agree(store1, 3, 123456);
  assert.equal(sfaWrite.ok, true);
  assert.equal(agreeWrite.ok, true);
  totalBytes += ROP5_SAVE_SIZES.sfa;
  assert.ok(totalBytes > 12 * 1024 * 1024, `expected > 12 MiB written (incl. 1.7 MB SfA), got ${totalBytes} B`);

  await store1.flush();
  store1.close();

  // Simulate full browser reload with empty localStorage: all 11+ MB must reload from IndexedDB!
  const freshEmptyLocal = createQuotaLocalStorage(5_000_000);
  const store2 = createIndexedDbBackedStorage({
    dbName: 'roomofprey5-saves',
    storeName: 'kv',
    prefix: ROP5_SAVE_NS,
    fallbackStorage: freshEmptyLocal,
    indexedDB: mockIdb,
  });
  await store2.ready;
  assert.equal(store2.status().mode, 'idb');
  const chapters = rop5ListSavedChapters(store2, 'dg');
  assert.deepEqual(chapters, Array.from({ length: 25 }, (_, i) => i));
  for (const [key, want] of expectedByKey) {
    assert.equal(store2.getItem(key), want, `lossless round-trip for ${key}`);
  }
  store2.close();
});

test('[p4-pack5] storage adapter falls back to in-memory + player notice when IDB and localStorage are both denied', async () => {
  const notices = [];
  const deniedLocal = {
    get length() { throw new Error('SecurityError'); },
    key() { throw new Error('SecurityError'); },
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('SecurityError'); },
    removeItem() { throw new Error('SecurityError'); },
  };
  const deniedIdb = {
    open() { throw new Error('SecurityError: IndexedDB denied'); },
  };
  const store = createIndexedDbBackedStorage({
    prefix: ROP5_SAVE_NS,
    fallbackStorage: deniedLocal,
    indexedDB: deniedIdb,
    onNotice: (msg) => notices.push(msg),
  });
  await store.ready;
  assert.equal(store.status().mode, 'memory');
  assert.equal(notices.length, 1);
  assert.equal(notices[0].mode, 'memory');
  assert.equal(notices[0].text, DEFAULT_IDB_STORAGE_NOTICE);
  assert.equal(store.setItem(`${ROP5_SAVE_NS}dg.0`, 'ephemeral-save'), true);
  assert.equal(store.getItem(`${ROP5_SAVE_NS}dg.0`), 'ephemeral-save');
  store.removeItem(`${ROP5_SAVE_NS}dg.0`);
  assert.equal(store.getItem(`${ROP5_SAVE_NS}dg.0`), null);
});

test('[p4-pack5] source audit: boot, HUD, choice and voice stubs removed', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/host/boot.js'), 'utf8');
  const hudSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/ui/hud.js'), 'utf8');
  const dlgSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/ui/dialogue.js'), 'utf8');
  const routerSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/ui/router.js'), 'utf8');

  assert.equal(bootSrc.includes('rop5-hud-tuto-unmodelled'), false, 'tutorial stub removed');
  assert.equal(bootSrc.includes('PAINT STUB'), false, 'boot HUD paint stub removed');
  assert.equal(hudSrc.includes('PAINT STUB'), false, 'hud.js paint stub removed');
  assert.equal(bootSrc.includes('rop5-play-choice-origin-unpinned'), false, 'boot choice-origin refusal removed');
  assert.equal(dlgSrc.includes('rop5-play-choice-origin-unpinned'), false, 'dialogue choice-origin refusal removed');
  assert.equal(routerSrc.includes('rop5-play-choice-origin-unpinned'), false, 'router choice-origin refusal removed');
  assert.equal(bootSrc.includes("where: 'voice-stub'"), false, 'the web voice button supports replay');
});

test('[p4-pack5] voice button replays the current spoken line without advancing it', async () => {
  const { boot, forms, hudForm, surface } = await makeBootDeps();
  const events = [];
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, hudForm, surface, storage: createQuotaLocalStorage(15_000_000),
    router: createRoP5FormRouter({ forms, surface }),
    audio: { ...stubAudio(), playAudioEvent: (event) => events.push(event) },
    measure: (_b, _p, len) => (len === 3 ? 14 : 7),
  });
  play.startBlock(154004);
  let frame = play.frame([]);
  for (let i = 0; i < 60 && !frame.waits.includes('text'); ++i) frame = play.frame([]);
  assert.ok(frame.waits.includes('text'));
  assert.match(frame.text, /선생님/);
  events.length = 0;
  const point = { kind: 'touch', x: 42, y: 41 };
  play.handleTouch({ ...point, seq: 1, phase: 'press' });
  const replay = play.handleTouch({ ...point, seq: 2, phase: 'release' });
  assert.equal(replay.verb, 'voice-replay');
  assert.equal(replay.voice, 3479);
  assert.deepEqual(events.filter((event) => event.line), [
    { k: 'play', bus: 2, ch: 0, id: 3479, loop: 1, line: true },
  ]);
  const after = play.frame([]);
  assert.equal(after.block, frame.block);
  assert.equal(after.text, frame.text);
  assert.ok(after.waits.includes('text'));
});

test('[p4-pack5] closed stubs runtime: op252 tutorial bits, Form-1 HUD, anchored choice/route, k2/k10, PlayDirection_ChapterClear, offline routes', async () => {
  const { boot, forms, hudForm, surface } = await makeBootDeps();
  const storage = createQuotaLocalStorage(15_000_000);
  let play = null;
  const router = createRoP5FormRouter({
    forms,
    surface,
    save: (info) => play.doSave({ ...info, via: 'router' }),
    onProfileClose: (viewed) => play.closeProfileMenu(viewed),
  });
  const art = {
    loadSetBytes: (setNo) => {
      const p = path.join(ASSETS5, 'blobs', 'sprite.png', `1_${setNo}.bin`);
      return fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null;
    },
  };
  play = createRoP5PlayLoop({
    boot,
    tables: boot.tables,
    audio: stubAudio(),
    surface,
    storage,
    hudForm,
    router,
    art,
    measure: (_b, _p, len) => (len === 3 ? 14 : 7),
  });

  // 1. Tutorial bit table GS+0x2c1b1 (small-UI 6->7 remap + AvailableTouchForTuto + @0x11a6e4 raw val semantics)
  const gsSmall = createRoP5GameSwitch({ isSmallUi: () => true });
  gsSmall.setTutorialSwitch(6, 1);
  assert.equal(gsSmall.getTutorialSwitch(7), 1);
  assert.equal(gsSmall.availableTouchForTuto(-1), 0);
  assert.equal(gsSmall.availableTouchForTuto(6), 1);
  gsSmall.setTutorialSwitch(6, 0);
  assert.equal(gsSmall.availableTouchForTuto(-1), 1);
  // SetTutorialSwitch @0x11a6e4 passes raw s8(val) to SetBitSwitch (bit set iff val === 1),
  // while curTutorial updates to eff for any sv > 0.
  gsSmall.setTutorialSwitch(2, 2);
  assert.equal(gsSmall.getTutorialSwitch(2), 0);
  assert.equal(gsSmall.currentTutorialIdx(), 2);
  gsSmall.setTutorialSwitch(3, 6);
  assert.equal(gsSmall.getTutorialSwitch(3), 0);
  assert.equal(gsSmall.currentTutorialIdx(), 3);
  gsSmall.setTutorialSwitch(3, 1);
  assert.equal(gsSmall.getTutorialSwitch(3), 1);
  assert.equal(gsSmall.currentTutorialIdx(), 3);
  gsSmall.setTutorialSwitch(3, 0);
  assert.equal(gsSmall.getTutorialSwitch(3), 0);
  assert.equal(gsSmall.currentTutorialIdx(), -1);
  // SetSwitchSelectCur @0x11b138 only updates bef/clears siblings when s8(val) === 1.
  gsSmall.setSwitchSelectCur(5, 2, 3, 2);
  assert.equal(gsSmall.getSwitchSelectCur(5, 2), 0);
  assert.equal(gsSmall.getSwitchSelectBef(5, 2), 0);
  gsSmall.setSwitchSelectCur(5, 2, 1, 2);
  assert.equal(gsSmall.getSwitchSelectCur(5, 2), 1);
  assert.equal(gsSmall.getSwitchSelectBef(5, 2), 1);

  // 2. Anchored Form-1 HUD & Choice / Route coordinates (fnUiAdjustAreaByAnchor @0x199e24)
  assert.deepEqual(roP5HudMenuButRect(surface, hudForm.form), { x: 860, y: 0, w: 100, h: 100 });
  const hudOps = roP5HudFormOps({ form: hudForm.form, surface, menuArt: 'rest', itemActive: true });
  assert.equal(hudOps.find((o) => o.role === 'hud-menubut').x, 851);
  assert.equal(hudOps.find((o) => o.role === 'hud-pass').x, 0);

  const two960 = placeRoP5ChoiceRows(ROP5_SELECT_TWO, 960, 640);
  assert.deepEqual(two960.map((r) => r.touch.y), [165, 254]);
  const three960 = placeRoP5ChoiceRows(ROP5_SELECT_THREE, 960, 640);
  assert.deepEqual(three960.map((r) => r.touch.y), [151, 230, 309]);

  router.open('route');
  const routeRows = router.rowsOf('route');
  const optRow = routeRows.find((r) => r.panel === 'OptionBtn');
  const collRow = routeRows.find((r) => r.panel === 'CollectionBtn');
  const extraRow = routeRows.find((r) => r.panel === 'ExtraBtn');
  assert.deepEqual({ x: optRow.rect.x, y: optRow.rect.y }, { x: 828, y: 435 });
  assert.deepEqual({ x: collRow.rect.x, y: collRow.rect.y }, { x: 0, y: 435 });
  assert.deepEqual({ x: extraRow.rect.x, y: extraRow.rect.y }, { x: 0, y: 514 });

  // 3. Offline route destinations (Extra/Shop/Invitation/Friend + Intro selector 0 + Profile k2 dtor)
  const tapRect = (rect) => {
    const cx = rect.x + Math.trunc(rect.w / 2);
    const cy = rect.y + Math.trunc(rect.h / 2);
    router.press(cx, cy);
    return router.release(cx, cy);
  };
  for (const [panel, screen, closePanel] of [
    ['ExtraBtn', 'extra', 'ExtraCancel'],
    ['ShopBtn', 'shop', 'CancelBtn'],
    ['InvitationBtn', 'invitation', 'CancelBtn'],
    ['FriendBtn', 'friend', 'CancelBtn'],
  ]) {
    const row = router.rowsOf('route').find((r) => r.panel === panel);
    assert.ok(row, `route row ${panel} present`);
    tapRect(row.rect);
    for (let i = 1; i < ROP5_ROUTE_CLOSE_TICKS; ++i) router.tick();
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], `${panel} waits for the closing animation`);
    router.tick();
    assert.deepEqual(router.stackOf().map((f) => f.screen), [screen], `${panel} opens ${screen}`);
    const cancel = router.rowsOf(screen).find((r) => r.panel === closePanel);
    tapRect(cancel.rect);
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], `${screen} ${closePanel} returns to route`);
  }

  // Boasting form (selector 7, form 67) opens and returns cleanly to route on CancelBtn
  router.close();
  router.open('boasting', { origin: 'route' });
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['boasting']);
  tapRect(router.rowsOf('boasting').find((r) => r.panel === 'CancelBtn').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route']);

  // k10 SwitchSelectBef persistence (RunSelectEvent @0x14054a) via GameSwitch + SfA slot 3
  const gsSel = createRoP5GameSwitch({});
  gsSel.setSwitchSelectCur(12, 2, 1, 3);
  assert.equal(gsSel.getSwitchSelectCur(12, 2), 1);
  assert.equal(gsSel.getSwitchSelectBef(12, 2), 1);
  assert.equal(gsSel.getSwitchSelectBef(500, 0), -1, 'OOB kind returns -1 matching ARM32 Thumb-2');

  // 4. k2 profile-menu dtor (@0x16d7e8..@0x16d884) persists ProfileNewRead across reload
  assert.equal(play.profileNewReadOf(0), 1);
  assert.equal(play.profileNewReadOf(5), 1);
  router.open('profile', { origin: 'route', profiles: [0, 5] });
  tapRect(router.rowsOf('profile').find((r) => r.panel === 'ProfileSlot_5').rect);
  tapRect(router.rowsOf('profile').find((r) => r.panel === 'CancelBtn').rect);
  assert.equal(play.profileNewReadOf(5), 0);
  assert.equal(play.profileNewReadOf(0), 1);
  // Confirm k2 saved to SfA slot 3 and survives reload into a fresh play loop
  const playReload = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: stubAudio(), surface, storage, hudForm,
    measure: (_b, _p, len) => (len === 3 ? 14 : 7),
  });
  playReload.restoreSave([0]);
  assert.equal(playReload.profileNewReadOf(5), 0);
  assert.equal(playReload.profileNewReadOf(0), 1);

  // 5. PlayDirection_ChapterClear (@0x15ff20 -> SET_40 463/57, 15 cuts)
  play.setChapter(0);
  play.setMainMenuClearEffect(true);
  assert.equal(play.status().mainMenuClearEffect, 1);
  router.close();
  router.open('route');
  play.frame([]);
  assert.equal(play.status().mainMenuClearEffect, 0, 'clear effect consumed on route appear');
  const dir = play.status().chapterClearDirection;
  assert.ok(dir && dir.setNo === 463 && dir.dataIdx === 57, `PlayDirection_ChapterClear armed: ${JSON.stringify(dir)}`);
  assert.ok(play.sceneView().fx.some((op) => op.role === 'chapter-clear-direction' && op.sprite.setNo === 463 && op.sprite.dataIdx === 57));
  for (let i = 0; i < 20; i += 1) play.frame([]);
  assert.equal(play.status().chapterClearDirection.active, false, 'PlayDirection_ChapterClear completes after 15 cuts');

  // 6. Real Dg payload save/restore sanity check
  const dgWrite = writeRoP5Dg(storage, 2, new Uint8Array(8), createRoP5EmptyPayload('ed'), 999);
  assert.equal(dgWrite.ok, true);
  assert.ok(rop5ListSavedChapters(storage, 'dg').includes(2));
});

test('[p4-pack5] Thumb-2 cflScript/GameSwitch/anchor VM sub-oracle (--probe) passes with 0 mismatches', () => {
  const stdout = execFileSync(
    process.execPath,
    [path.join(ROOT, 'scripts/run-python.mjs'), path.join(ROOT, 'tools/diff-harness/pack5_vm_oracle.py'), '--probe'],
    { cwd: ROOT, encoding: 'utf8', timeout: 60000 },
  );
  const report = JSON.parse(stdout);
  assert.equal(report.ok, true, JSON.stringify(report.mismatches));
  assert.equal(report.arch, 'ARM32-Thumb2');
  assert.deepEqual(report.mismatches, []);
  assert.ok(report.totalChecks >= 55, `expected >= 55 oracle checks, got ${report.totalChecks}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/packs23-textaudit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("packs23-textaudit", async () => {
/** Packs 2/3 text audit: every served string vs the raw source bytes.
 *
 *  Owns ONLY this file + tests/fixtures/packs23-textaudit/. Reads (never writes):
 *  public/assets2|3/maps.json (scene strings), public/assets2|3/linked-text.json
 *  (t/T_* shell banks), raw VFS dumps under .analysis/rop2|3/analysis/records/
 *  via .analysis/rop2|3/assets/manifest.json, frozen ending routes under
 *  tests/fixtures/rop2|3-routes/ending-N.json, and the committed renderers
 *  src/packs/rop2/presentation/render/text.js + src/packs/rop3/presentation/render/text.js (+ the pack-2 host paging
 *  API in src/packs/rop2/adapters/boot.js). No browser, no sweep, no src/ edits.
 *
 *  WHAT THE BYTE COMPARISON PROVES (honest scope): each served string is
 *  compared against a fresh walk of the RAW record bytes under the documented
 *  framing (RoP2 8-byte SCR header / RoP3 7-byte header, cond+func banks, u8
 *  count + u8 lengths with the NUL INSIDE the declared length; linked banks
 *  [u16 total][u16 count][u16 offsets][NUL CP949]). That framing is the
 *  maps2.py / build_rop3_assets.py grammar reimplemented in-test — there is
 *  NO committed JS scene-string decoder to compare against, and served scene
 *  entries carry no hex/offsets, so this is NOT an independent-decoder check.
 *  What anchors it: every scene walks to exact EOF, every string carries its
 *  inline NUL, served byteLength == record size, and served counts match the
 *  walked counts. A port-to-itself round-trip could pass with wrong bytes;
 *  this cannot — the bytes come from the APK dumps.
 *
 *  KNOWN DECODER-LABEL LIMIT (pinned, not a defect): Node's euc-kr is KS X
 *  1001-only, so one valid CP949 string (pack 3 s173 e18, 쫒 = A669, a CP949
 *  extension row) throws under fatal euc-kr. It is verified separately via a
 *  strict python cp949 decode of the exact raw slice. Any FURTHER euc-kr
 *  throw is a loud failure.
 *
 *  KNOWN SOURCE PADDING (pinned, not a defect): t/T_MINI + t/T_TOUCH_MINI
 *  carry 56 single-NUL (size-1, text '') reserved slots. The source genuinely
 *  carries them; served '' is faithful. They are dead padding, excluded from
 *  the linked N/N with their ids pinned.
 *
 *  What each test proves (and what would be a real defect):
 *  1. N/N decode: every served string's raw slice ends 00, has no interior
 *     00, decodes (fatal) to exactly the served text, is non-empty (outside
 *     pinned padding), and carries no U+FFFD. ANY other failure names bank +
 *     offset and fails loudly.
 *  2. No rewording: served text == raw decode everywhere (mismatch list
 *     empty) — the port renders different words nowhere.
 *  3. Paging: multi-page counts pinned; whole-stream == paged-stream for ALL
 *     strings; every empty last page is a trailing-blank `;` split (pinned
 *     lists), never a lost tail; the pack-2 host fix (page API + tap advance)
 *     is walked over EVERY multi-page string, not just the 47 known sites.
 *  4. Boundaries: longest strings named, buckets populated with a smooth tail
 *     (a truncation bug makes a cliff), every scene's last string ends at EOF,
 *     u8-length edge counts pinned (max wire < 255 everywhere).
 *  5. Reachability: fraction of scene strings in scenes walked by the frozen
 *     ending routes; the rest is dead content, reported, not dressed as a gap.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const PIN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'packs23-textaudit', 'tallies.json'), 'utf8'));
const FATAL = new TextDecoder('euc-kr', { fatal: true });
const LOOSE = new TextDecoder('euc-kr');
const VENV_SUB = [process.platform === 'win32' ? 'Scripts' : 'bin', process.platform === 'win32' ? 'python.exe' : 'python'];
const VENV_PY = [path.join(ROOT, '.venv', ...VENV_SUB), path.join(ROOT, '.venv-audit', ...VENV_SUB)].find((p) => fs.existsSync(p)) ?? null;
const PYTHON = process.env.ROOMOFPREY_PYTHON ?? VENV_PY;

const PACK = {
  2: { headerLen: 8, layout: layoutRoP2Text, tokenize: tokenizeRoP2, width: W2, scenePrefix: 'ms/SCR_M_' },
  3: { headerLen: 7, layout: layoutRoP3Text, tokenize: tokenizeRoP3, width: W3, scenePrefix: 'ms/SCR_M_' },
};

function loadServed(pack) {
  return {
    maps: JSON.parse(fs.readFileSync(path.join(ROOT, 'public', `assets${pack}`, 'maps.json'), 'utf8')),
    linked: JSON.parse(fs.readFileSync(path.join(ROOT, 'public', `assets${pack}`, 'linked-text.json'), 'utf8')),
  };
}
function manifestByName(pack) {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', `rop${pack}`, 'assets', 'manifest.json'), 'utf8'));
  return new Map(m.records.filter((r) => r.name).map((r) => [r.name, r]));
}
function readRaw(pack, rec) {
  const dir = path.join(ROOT, '.analysis', `rop${pack}`, 'analysis', 'records');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${String(rec.index).padStart(4, '0')}-`));
  assert.ok(f, `raw dump for record ${rec.index} (${rec.name}) present`);
  const bytes = new Uint8Array(fs.readFileSync(path.join(dir, f)));
  assert.equal(bytes.length, rec.size, `${rec.name}: dump size == manifest size`);
  return bytes;
}
const pad2 = (id) => String(id).padStart(2, '0');

/** Fresh walk of one scene record under the documented framing. */
function walkScene(bytes, headerLen, label) {
  let pos = headerLen;
  const banks = [];
  for (let b = 0; b < 2; b += 1) {
    // maps2.py / build_rop3_assets.py rule verbatim: width > 1 -> u16 lengths,
    // else u8 (width 0 occurs on empty banks; it still means u8).
    const width = bytes[b];
    const count = bytes[pos]; pos += 1;
    const lens = [];
    for (let i = 0; i < count; i += 1) {
      if (width > 1) { lens.push(bytes[pos] | (bytes[pos + 1] << 8)); pos += 2; }
      else { lens.push(bytes[pos]); pos += 1; }
    }
    const chunks = [];
    for (const len of lens) { chunks.push({ start: pos, len }); pos += len; }
    banks.push({ width, count, chunks });
  }
  const count = bytes[pos]; pos += 1;
  const lens = Array.from(bytes.subarray(pos, pos + count)); pos += count;
  const strings = [];
  for (const len of lens) { strings.push({ start: pos, len, raw: bytes.subarray(pos, pos + len) }); pos += len; }
  return { cond: banks[0], func: banks[1], strings, consumed: pos, size: bytes.length };
}

function walkLinked(bytes, label) {
  const total = bytes[0] | (bytes[1] << 8);
  const count = bytes[2] | (bytes[3] << 8);
  assert.equal(total, bytes.length, `${label}: total u16 == record size`);
  const offs = [];
  for (let i = 0; i < count; i += 1) offs.push(bytes[4 + 2 * i] | (bytes[5 + 2 * i] << 8));
  assert.equal(offs[0], 4 + 2 * count, `${label}: first string at offset-table end`);
  return offs.map((start, i) => ({
    start, end: i + 1 < count ? offs[i + 1] : total, raw: bytes.subarray(start, i + 1 < count ? offs[i + 1] : total),
  }));
}

/** Strict python-cp949 decode of exception slices (Node euc-kr is KS X 1001-only). */
function verifyCp949Exceptions(cases) {
  if (cases.length === 0) return [];
  const payload = JSON.stringify(cases.map((c) => ({ label: c.label, hex: Buffer.from(c.raw).toString('hex'), text: c.served })));
  const script = 'import json,sys; cs=json.loads(sys.stdin.buffer.read().decode("utf-8")); out=[];\n'
    + 'for c in cs:\n'
    + '    try: dec=bytes.fromhex(c["hex"]).decode("cp949")\n'
    + '    except Exception as e: out.append(c["label"]+": python cp949 threw "+str(e)); continue\n'
    + '    if dec != c["text"]: out.append(c["label"]+": python cp949 decode != served text")\n'
    + 'print(json.dumps(out))';
  const res = PYTHON
    ? execFileSync(PYTHON, ['-c', script], { input: payload, encoding: 'utf8' })
    : execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'run-python.mjs'), '-c', script], { input: payload, encoding: 'utf8' });
  return JSON.parse(res);
}

function glyphStream(tokenize, text) {
  const out = [];
  for (const t of tokenize(text)) if (t.type === 'glyph' && t.char !== ' ') out.push(t.char);
  return out;
}
function pageGlyphs(page) {
  const out = [];
  for (const l of page.lines) for (const it of l.items) if (it.kind === 'glyph' && it.char !== ' ') out.push(it.char);
  return out;
}
const allGlyphs = (layout) => pageGlyphs({ lines: layout.pages.flatMap((p) => p.lines) });

function routeVisitedScenes(pack) {
  const dir = path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`);
  const files = fs.readdirSync(dir).filter((f) => /^ending-\d+\.json$/.test(f));
  const visited = new Set();
  let withSteps = 0;
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!j.steps?.length) continue;
    withSteps += 1;
    for (const st of j.steps) {
      const m = st?.bank?.mapId ?? st?.beforeMap ?? null;
      if (Number.isInteger(m)) visited.add(m);
    }
  }
  return { files: files.length, withSteps, visited };
}

for (const pack of [2, 3]) {
  const P = PACK[pack];
  const pin = pack === 2 ? PIN.pack2 : PIN.pack3;

  test(`packs23 textaudit p${pack}: scenes+linked decode N/N against raw dumps (CP949-fatal)`, () => {
    const { maps, linked } = loadServed(pack);
    const byName = manifestByName(pack);
    assert.equal(maps.scenes.length, pin.scenes, `p${pack} scene census`);
    const failures = [];
    const exceptions = [];
    let sceneN = 0;
    let empty = 0;
    for (const s of maps.scenes) {
      const name = `${P.scenePrefix}${pad2(s.id)}`;
      const raw = readRaw(pack, byName.get(name));
      assert.equal(s.byteLength, raw.length, `scene ${s.id} served byteLength == raw record size`);
      const w = walkScene(raw, P.headerLen, `p${pack} scene ${s.id}`);
      assert.equal(w.consumed, w.size, `p${pack} scene ${s.id} exact EOF`);
      assert.equal(w.strings.length, s.strings.count, `p${pack} scene ${s.id} string count`);
      assert.equal(w.cond.count, s.conditions.count, `p${pack} scene ${s.id} cond count (framing guard)`);
      assert.equal(w.func.count, s.functions.count, `p${pack} scene ${s.id} func count (framing guard)`);
      w.strings.forEach((ws, i) => {
        const e = s.strings.entries[i];
        const label = `s${s.id} e${e.id}`;
        sceneN += 1;
        if (ws.len !== e.byteLength) { failures.push(`${label}@${ws.start}: served byteLength ${e.byteLength} != raw ${ws.len}`); return; }
        if (ws.raw.length === 0 || ws.raw[ws.raw.length - 1] !== 0x00) { failures.push(`${label}@${ws.start}: missing NUL`); return; }
        for (let k = 0; k < ws.raw.length - 1; k += 1) {
          if (ws.raw[k] === 0x00) { failures.push(`${label}@${ws.start}: interior NUL`); return; }
        }
        const body = ws.raw.subarray(0, ws.raw.length - 1);
        let dec;
        try {
          dec = FATAL.decode(body);
        } catch {
          exceptions.push({ label, raw: Array.from(body), served: e.text });
          return;
        }
        if (dec.length === 0) { empty += 1; failures.push(`${label}@${ws.start}: decodes empty`); return; }
        if (LOOSE.decode(body).includes('�')) { failures.push(`${label}@${ws.start}: replacement char`); return; }
        if (dec !== e.text) { failures.push(`${label}@${ws.start}: served text != raw decode (rewording)`); }
      });
    }
    assert.equal(sceneN, pin.sceneStrings, `p${pack} scene string census`);
    // Pinned CP949-extension exceptions verified by strict python cp949, not trusted.
    assert.deepEqual(exceptions.map((c) => c.label).sort(), [...pin.cp949Exceptions].sort(), `p${pack} cp949-exception set is exactly the pinned one`);
    assert.deepEqual(verifyCp949Exceptions(exceptions), [], `p${pack} pinned exceptions decode strict-cp949 to the served text`);
    // Linked banks.
    let linkedN = 0;
    let linkedEmpty = 0;
    const emptyIds = {};
    for (const [name, bank] of Object.entries(linked.banks)) {
      const raw = readRaw(pack, byName.get(name));
      const entries = walkLinked(raw, `p${pack} ${name}`);
      assert.equal(entries.length, bank.count, `p${pack} ${name} count`);
      entries.forEach((we, i) => {
        const e = bank.entries[i];
        const label = `${name}[${e.id}]`;
        linkedN += 1;
        if (we.start !== e.byteOffset || we.end - we.start !== e.size) {
          failures.push(`${label}: served off/size ${e.byteOffset}/${e.size} != raw ${we.start}/${we.end - we.start}`);
          return;
        }
        if (we.raw[we.raw.length - 1] !== 0x00) { failures.push(`${label}: missing NUL`); return; }
        const body = we.raw.subarray(0, we.raw.length - 1);
        if (body.length === 0) {
          linkedEmpty += 1;
          (emptyIds[name] ??= []).push(e.id);
          if (e.text !== '') failures.push(`${label}: source-empty slot served non-empty`);
          return;
        }
        let dec;
        try { dec = FATAL.decode(body); }
        catch { failures.push(`${label}: CP949-fatal threw`); return; }
        if (dec.length === 0) { empty += 1; failures.push(`${label}: decodes empty`); return; }
        if (LOOSE.decode(body).includes('�')) { failures.push(`${label}: replacement char`); return; }
        if (dec !== e.text) { failures.push(`${label}: served text != raw decode (rewording)`); }
      });
    }
    assert.equal(linkedN, pin.linkedStrings, `p${pack} linked string census`);
    assert.equal(empty, 0, `p${pack} no empty scene-string decodes`);
    if (pack === 3) {
      assert.equal(linkedEmpty, pin.decodeEmpty, 'p3 56 source-empty linked slots');
      assert.deepEqual(emptyIds, pin.linkedEmptyBanks, 'p3 empty slots are exactly the pinned T_MINI/T_TOUCH_MINI padding');
    } else {
      assert.equal(linkedEmpty, 0, 'p2 has no empty linked strings');
    }
    assert.deepEqual(failures, [], `p${pack} no decode failure (bank + offset named above)`);
  });

  test(`packs23 textaudit p${pack}: paging — multi count pinned, no lost tail, fix covers all`, () => {
    const { maps } = loadServed(pack);
    let multi = 0;
    let trailingBlank = 0;
    const emptyLast = [];
    const multiLabels = [];
    for (const s of maps.scenes) {
      for (const e of s.strings.entries) {
        const label = `s${s.id} e${e.id}`;
        const expected = glyphStream(P.tokenize, e.text);
        const whole = P.layout(e.text, { width: P.width, maxLines: 999 });
        assert.deepEqual(allGlyphs(whole), expected, `${label}: layout preserves the string (no drop/dup/reorder)`);
        const paged = P.layout(e.text, { width: P.width, maxLines: 3 });
        assert.deepEqual(allGlyphs(paged), expected, `${label}: paged layout loses nothing between pages`);
        assert.equal(paged.pages.length, Math.ceil(whole.pages[0].lines.length / 3), `${label}: page count = ceil(lines/3)`);
        const page0 = pageGlyphs(paged.pages[0]).length;
        if (paged.pages.length > 1 && page0 < expected.length) {
          multi += 1;
          multiLabels.push({ label, text: e.text });
        } else if (paged.pages.length > 1) {
          trailingBlank += 1;
        }
        if (pageGlyphs(paged.pages[paged.pages.length - 1]).length === 0) emptyLast.push(label);
      }
    }
    assert.equal(multi, pin.multipage, `p${pack} content multi-page string count`);
    assert.equal(trailingBlank, pin.trailingBlankSplit, `p${pack} trailing-blank splits`);
    assert.deepEqual(emptyLast.sort(), [...pin.emptyLastPage].sort(), `p${pack} every empty last page is a pinned trailing-blank split — none is a lost tail`);
    // The pack-2 host fix walked generically: every multi-page string pages to
    // close-only-at-last through the committed host API (not just the 47 sites).
    if (pack === 2) {
      assert.equal(ROP2_DIALOGUE_LINES_PER_PAGE, 3, 'host page budget is the native default');
      for (const { label, text } of multiLabels) {
        const seen = [];
        // F1 moved the UNKNOWN-op default wrap to the native DEFAULT arm
        // (lcdW-20 @0x3c660 = 220, not the op37/41 arm's 200): a string that
        // is multi at 200 can be one page at 220 — and at ONE page the host
        // must close on the first tap (never spin). Move-back-means: pinning
        // '>1 page' here re-wraps the default arm at the 200 mis-width.
        let view = rop2DialoguePageView(text, 0);
        assert.ok(view && view.pageCount >= 1, `${label}: host view resolves at the live default arm`);
        for (let i = 0; i < view.pageCount; i += 1) {
          view = rop2DialoguePageView(text, i);
          assert.equal(rop2DialogueAdvance(view), i < view.pageCount - 1 ? 'page' : 'close', `${label} p${i}: tap pages until the last, closes only there`);
          seen.push(pageGlyphs(view.page).join(''));
        }
        assert.deepEqual(seen.join(''), glyphStream(P.tokenize, text).join(''), `${label}: host page walk reproduces the string exactly once`);
      }
    }
  });

  test(`packs23 textaudit p${pack}: boundaries — longest named, no cliff, last string at EOF`, () => {
    const { maps, linked } = loadServed(pack);
    let longest = { n: -1, label: '' };
    let sceneLongest = { n: -1, label: '' };
    const buckets = { '1-8': 0, '9-16': 0, '17-32': 0, '33-64': 0, '65-128': 0, '129+': 0 };
    let nearEdge = 0;
    for (const s of maps.scenes) {
      for (const e of s.strings.entries) {
        if (e.byteLength > longest.n) longest = { n: e.byteLength, label: `s${s.id} e${e.id}` };
        if (e.byteLength > sceneLongest.n) sceneLongest = { n: e.byteLength, label: `s${s.id} e${e.id}` };
        const k = e.byteLength <= 8 ? '1-8' : e.byteLength <= 16 ? '9-16' : e.byteLength <= 32 ? '17-32' : e.byteLength <= 64 ? '33-64' : e.byteLength <= 128 ? '65-128' : '129+';
        buckets[k] += 1;
        if (e.byteLength >= 250) nearEdge += 1;
      }
    }
    for (const bank of Object.values(linked.banks)) {
      for (const e of bank.entries) {
        const size = e.size ?? Buffer.from(e.text, 'utf8').length;
        if (e.size > longest.n) longest = { n: e.size, label: `${bankNameOf(linked, bank)}[${e.id}]` };
      }
    }
    function bankNameOf(linkedJson, bank) {
      return Object.keys(linkedJson.banks).find((k) => linkedJson.banks[k] === bank);
    }
    assert.equal(sceneLongest.n, pin.sceneLongest, `p${pack} longest scene wire`);
    assert.equal(sceneLongest.label, pin.sceneLongestLabel, `p${pack} longest scene identity`);
    assert.equal(longest.n, pin.longestWire, `p${pack} longest wire overall`);
    assert.equal(longest.label, pin.longestLabel, `p${pack} longest identity`);
    assert.deepEqual(buckets, pin.buckets, `p${pack} length distribution`);
    for (const [k, v] of Object.entries(buckets)) assert.ok(v > 0, `p${pack} bucket ${k} populated (${v})`);
    assert.ok(buckets['33-64'] > buckets['65-128'] && buckets['65-128'] > buckets['129+'], `p${pack} smooth tail, no cliff`);
    assert.equal(nearEdge, pin.nearU8EdgeCount, `p${pack} strings near the u8 length edge`);
    assert.ok(sceneLongest.n < 255, `p${pack} no scene string hits the u8 truncation edge`);
    // Last string of every scene ends exactly at EOF (walked raw offsets).
    const byName = manifestByName(pack);
    let ok = 0;
    const zeroString = [];
    for (const s of maps.scenes) {
      const raw = readRaw(pack, byName.get(`${P.scenePrefix}${pad2(s.id)}`));
      const w = walkScene(raw, P.headerLen, `p${pack} scene ${s.id}`);
      if (w.strings.length === 0) { zeroString.push(s.id); continue; }
      const last = w.strings[w.strings.length - 1];
      assert.equal(last.start + last.len, raw.length, `p${pack} scene ${s.id} last string ends at EOF`);
      ok += 1;
    }
    assert.equal(ok + zeroString.length, pin.scenes, `p${pack} all scenes end at EOF`);
    assert.deepEqual(zeroString, pin.zeroStringScenes, `p${pack} only the pinned scenes carry no text`);
  });

  test(`packs23 textaudit p${pack}: reachability — fraction of scene text on walked routes`, () => {
    const { maps, linked } = loadServed(pack);
    const { files, withSteps, visited } = routeVisitedScenes(pack);
    assert.equal(files, pin.routes.files, `p${pack} frozen route file census`);
    assert.equal(withSteps, pin.routes.withSteps, `p${pack} routes with steps`);
    assert.equal(visited.size, pin.routes.visitedScenes, `p${pack} visited-scene union`);
    let reach = 0;
    let tot = 0;
    for (const s of maps.scenes) {
      tot += s.strings.count;
      if (visited.has(s.id)) reach += s.strings.count;
    }
    assert.equal(tot, pin.sceneStrings, `p${pack} scene census`);
    assert.equal(reach, pin.routes.reachableStrings, `p${pack} reachable scene strings`);
    const pct = (100 * reach / tot).toFixed(1);
    assert.ok(reach > 0 && reach < tot, `p${pack} ${reach}/${tot} (${pct}%) scene strings on walked routes; remainder is untraveled dead content, not a defect`);
    assert.equal(Object.keys(linked.banks).length, pin.linkedBanks, `p${pack} linked-bank census (menu/shell text, reachable via menus)`);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
