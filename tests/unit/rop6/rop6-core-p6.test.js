// Consolidated unit suite (3 source files): tests/unit/rop6/rop6-core-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { buildDeps, classifyRefusal, enumeratePolicies, ROP6_ARMS, ROP6_CLEAR_ENDINGS, ROP6_ENDINGS, ROP6_ROUTE, rop6MenuLadder, runClimb, runClimbSharded, runPositional, runPositionalSharded, runSweep, summarize, walkRoute } from '../../../scripts/rop6-route-verify.mjs';
import { ROP6_ARCHIVE_DIAG_NAME, ROP6_ARCHIVE_GAME_A, ROP6_ARCHIVE_GAME_D0, ROP6_ARCHIVE_MAGIC, ROP6_ARCHIVE_MANIFEST_NAME, ROP6_ARCHIVE_MAX_COLLECT, ROP6_ARCHIVE_MAX_FILE, ROP6_ARCHIVE_MAX_IMPORT, ROP6_ARCHIVE_MAX_MANIFEST, ROP6_ARCHIVE_MAX_TOTAL, ROP6_ARCHIVE_REFUSALS, ROP6_ARCHIVE_ROOTS, ROP6_ARCHIVE_STRINGS, ROP6_ARCHIVE_UNDO_NAME, rop6ArchiveApply, rop6ArchiveApplyCapability, rop6ArchiveB64Decode, rop6ArchiveB64Encode, rop6ArchiveB64UrlDecode, rop6ArchiveB64UrlEncode, rop6ArchiveBuildManifest, rop6ArchiveCheckedTotal, rop6ArchiveCollectLive, rop6ArchiveCollectPortFiles, rop6ArchiveCrc32, rop6ArchiveDeflateRaw, rop6ArchiveDisplayTime, rop6ArchiveExportSave, rop6ArchiveHasUndo, rop6ArchiveHumanBytes, rop6ArchiveInflateRaw, rop6ArchiveIsAllowedPayload, rop6ArchiveIsExcludedRuntimeFile, rop6ArchiveIsGuestSaveName, rop6ArchiveIsSha256, rop6ArchiveMaintenanceStatus, rop6ArchiveMapStore, rop6ArchiveMetadataInteger, rop6ArchiveParseManifest, rop6ArchiveReadAndValidate, rop6ArchiveSha256, rop6ArchiveSha256Hex, rop6ArchiveSlotStore, rop6ArchiveStage, rop6ArchiveStageUndo, rop6ArchiveSummary, rop6ArchiveTimestamp, rop6ArchiveTrimCr, rop6ArchiveUtcNow, rop6ArchiveUtf8Bytes, rop6ArchiveUtf8Text, rop6ArchiveValidatePath, rop6ArchiveWriteBackup, rop6ArchiveZipList, rop6ArchiveZipReadEntry, rop6ArchiveZipWrite } from '../../../src/packs/rop6/core/save-archive.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6GameSwitch, installRoP6Save, loadRoP6AFile, loadRoP6DData, makeRoP6MapRecord, readRoP6Save, readRoP6SaveContinueEpis, readRoP6SaveInvTail, readRoP6SaveMapTail, readRoP6SaveVarsTail, removeEpisodeCheckpoint, ROP6_A_SLOTS, ROP6_BIGGOAL_WORDS, ROP6_CHALLENGE_CNT_OFF, ROP6_CHALLENGE_CNT_WORDS, ROP6_D_FIXED, ROP6_EPI_ID_MAX, ROP6_EXTRA_GS_OFF, ROP6_EXTRA_POOL_BITS, ROP6_GOAL_POOL_BYTES, ROP6_GOAL_ROWS, ROP6_GS_ADDR, ROP6_GS_BIGGOAL_OFF, ROP6_GS_CHALLENGE_NEWREAD_OFF, ROP6_GS_CLEARGOAL_OFF, ROP6_GS_EPI_NUM_OFF, ROP6_GS_EPI_STATE_OFF, ROP6_GS_EVENT_BITS, ROP6_GS_EVENT_BYTES, ROP6_GS_EVENT_OFF, ROP6_GS_EXTRA_NEWREAD_OFF, ROP6_GS_GOALSTATE_OFF, ROP6_LANES, ROP6_MAPSET_RECORD_SAVED, ROP6_MISSION_HINT_ID_OFF, ROP6_MISSION_HINT_ID_WORDS, ROP6_MISSION_NEW_BYTES, ROP6_MISSION_NEW_OFF, ROP6_MISSION_SMALL_OFF, ROP6_MISSION_SMALL_WORDS, ROP6_MISSION_STATE_BYTES, ROP6_MISSION_STATE_OFF, ROP6_NETWORK_CANDIDATES, ROP6_PLAY_POS_FORMAT, ROP6_SAVE_FORMAT, ROP6_SAVE_FORMAT_V1, ROP6_SAVE_NS, ROP6_SUMMARY_POOL_BITS, rop6ASubSize, rop6B64ToBytes, rop6Challenge2BitRead, rop6ChallengeCntOff, rop6ClearGoalsDirty, rop6DeleteDFileName, rop6DFileEpisode, rop6DFileName, rop6DFileSize, rop6EncodeMapTail, rop6EpiBitLoc, rop6EventBitLoc, rop6Goal2BitLoc, rop6Goal2BitRead, rop6Goal2BitWrite, rop6LastDSaveInfo, rop6NormalizeSaveEnvelope, rop6SaveCaseDef, rop6SaveGameClear, rop6SaveGameList, rop6SaveGameRead, rop6SaveGameRestore, rop6SaveGameSnapshot, rop6SaveGameWrite, rop6SaveSlotView, rop6SfAFileSize, rop6SfAOffset, saveRoP6AFile, saveRoP6DData, serializeRoP6Save, writeRoP6Save } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6Script, parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { createRoP6EventTimer } from '../../../src/packs/rop6/core/timer.js';
import { rop6NumericOperate } from '../../../src/packs/rop6/core/vm.js';
import { createRoP6CostumeStore } from '../../../src/packs/rop6/ui/costume.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
function withStrictPolicy(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}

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

// --- tests/rop6-route-verify.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-route-verify", async () => {
/** P6-AT digit-era route-verifier suite — keeps scripts/rop6-route-verify.mjs honest.
 *
 *  Same discipline as tests/rop5-route-verify.test.js: the fast in-process walk
 *  must AGREE with the anchored live facts, the head table is the
 *  statically-enumerated ending census (Y §2, confirmed by Z-gate3) — never a
 *  sample — and the counts are a FLOOR: raise it as story lanes land, never
 *  lower it.
 *
 *  Digit-era facts (AR-routes2.md): the d6ace74/AJ prefix plays taps-only to
 *  the map-1 hub cycle and is pinned EXACTLY (12 cross-blocks / 78 lines /
 *  78 taps / 378 frames — AJ's "31 blocks" counts op3-chained executed
 *  blocks, invisible to the cross log); the in-game menu close then fires
 *  headSeq 14 (op196(1,14)@2012, the only such site corpus-wide) into the
 *  menu-gated epi-0 chapter 2014, whose release (op136@3103) the walk now
 *  WINS by the BA recipe (hold inside the r=144 circle) into 3018 -> row 1
 *  -> the full listing climb (11 rows + 6 hubs, exhausted at 331000). Rush /
 *  release / timing are JUDGED (P6-BA H-BA2); talent answers are modeless
 *  presses (H-BB3, credit = observed releases); fresh/stale talent holds
 *  stop BY NAME. Round-10 T band: tabRush chains are JUDGED node by node
 *  (the op139+Nxop140 group executes as a unit; N presses release it),
 *  keypad (T228/229/230) + passDecode (T233) are JUDGED through self-tick
 *  drives (AW §9.9; wrong ENTER loses @0x1ff216), cancels pump 11-tick
 *  outros. The PLAYER climb from New Game reaches ZERO endings
 *  (pinned explicitly with per-ending first missing links in the record);
 *  the ladder pin below holds the 94 type-0 rows from the shipped bytes.
 *  The POSITIONAL drive (H-BB1 fresh VM per row, GameSwitch carried) is
 *  EVIDENCE, never floors: the test pins only its main/sharded agreement.
 *
 *  BY NAME ONLY: node --test tests/rop6-route-verify.test.js
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');

let deps = null;
const depsOnce = async () => { if (!deps) deps = await buildDeps(); return deps; };

test('the route table is the New Game head + 5 arm heads + 9 ending heads', () => {
  assert.equal(ROP6_ROUTE.length, 15);
  assert.equal(ROP6_ROUTE[0].kind, 'newgame');
  assert.equal(ROP6_ROUTE[0].head, 1010); // the d6ace74 earned playthrough's entry (op195 + op72 @0x14a40c)
  assert.deepEqual(ROP6_ARMS.map((a) => `${a.arm}>${a.map}>${a.ending}`), [
    '30005>30>30006', '68011>157>68012', '112013>164>112150', '393009>401>393010', '394003>393>394004',
  ]); // Y §2: op73 SetScriptOffset(off,1) @0x176462 + ChangeMap @0x15f2f8, cited per pair
  assert.deepEqual(ROP6_ENDINGS.slice(), [30006, 68012, 112150, 224003, 311003, 393010, 390002, 394004, 395002]);
  assert.deepEqual(ROP6_CLEAR_ENDINGS.slice(), [30006, 68012, 112150, 224003, 311003, 393010]); // the six op79/op197 SetSwitchClear callers @0x14a312/@0x14b34e
  assert.equal(new Set(ROP6_ROUTE.map((r) => r.head)).size, ROP6_ROUTE.length, 'heads are unique');
});

test('every head is a REAL shipped block — static enumeration of all 367 chunks (trap #6: never sample)', async () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const ids = new Set();
  let markers = 0;
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) if (b.id != null) { markers += 1; ids.add(b.id); }
  }
  // The census fixture's numbers: 39,618 MARKERS, 257 shadowed -> 39,361 unique
  // ids. Floors only ever rise (new content ships markers, never loses them).
  assert.ok(markers >= 39618, `corpus markers: ${markers} (fixture 39,618)`);
  assert.ok(ids.size >= 39361, `unique ids: ${ids.size} (fixture 39,361)`);
  for (const step of ROP6_ROUTE) assert.ok(ids.has(step.head), `head ${step.head} ships`);
});

test('classifyRefusal speaks the loop/vm taxonomy and never swallows a name', () => {
  assert.equal(classifyRefusal({ kind: 'verdict', name: 'seam:wait:qte' }), 'verdict:qte');
  assert.equal(classifyRefusal({ name: 'rop6-play-cross-budget' }), 'cross-budget');
  assert.equal(classifyRefusal('rop6-entry-block-unnamed:999'), 'entry-refused');
  assert.equal(classifyRefusal({ name: 'opcode:47:CheckEvent' }), 'opcode:47');
  assert.equal(classifyRefusal({ name: 'query:isHaveItemIdx' }), 'query:isHaveItemIdx');
  assert.equal(classifyRefusal(null), null);
  assert.equal(classifyRefusal('brand-new-name'), 'brand-new-name', 'unknown names pass through NAMED, never as a silent null');
});

test('enumeratePolicies: width^depth routes, every one distinct — the stated bound', () => {
  assert.deepEqual(enumeratePolicies(0), [[]]);
  assert.equal(enumeratePolicies(3, 3).length, 27);
  assert.equal(enumeratePolicies(4, 3).length, 81);
  const seen = new Set(enumeratePolicies(3, 3).map((p) => p.join(',')));
  assert.equal(seen.size, 27);
});

test('LADDER: SET_16 carries the typed 94-row ladder 1010..1103 from the shipped bytes', async () => {
  const d = await depsOnce();
  const s16 = d.boot.tables.sheets.SET_16;
  assert.equal(s16.count, 278, 'SET_16 rows');
  assert.equal(s16.stride, 20, 'SET_16 stride');
  const ladder = rop6MenuLadder(d);
  assert.equal(ladder.length, 94, 'type-0 rows');
  // The +8 fire words are the contiguous ladder 1010..1103 (measured, never sampled).
  const firsts = ladder.map((r) => r.firstScript).sort((a, b) => a - b);
  assert.deepEqual(firsts, Array.from({ length: 94 }, (_, i) => 1010 + i));
  // The positional rotation: 1092 sorts behind 1093..1099 in row-index order.
  const byRow = [...ladder].sort((a, b) => a.goalIdx - b.goalIdx).map((r) => r.firstScript);
  assert.ok(byRow.indexOf(1092) > byRow.indexOf(1099), `1092 (row ${ladder.find((r) => r.firstScript === 1092).goalIdx}) sits behind 1099 (row ${ladder.find((r) => r.firstScript === 1099).goalIdx})`);
  // Every ladder row re-reads type 0 from byte+4 (the GetGoalType @0x152bd0 lane).
  for (const r of ladder) {
    const t = new DataView(s16.rows.buffer, s16.rows.byteOffset + r.goalIdx * s16.stride, s16.stride).getInt8(4);
    assert.equal(t, 0, `row ${r.goalIdx} is type 0`);
  }
  // Episodes ride the rows (s32@+0xc, EpisodeMenu::__Init @0x18bd98): mains 0..5 all present.
  const epis = new Set(ladder.map((r) => r.epi));
  for (const e of [0, 1, 2, 3, 4, 5]) assert.ok(epis.has(e), `episode ${e} has type-0 rows`);
});

test('ANCHOR: the digit-era New Game walk — d6ace74 prefix EXACT, then the release win into the full listing climb', async () => {
  const r = walkRoute(await depsOnce(), { head: 1010 });
  // THE PREFIX, frozen at the first hub cycle: 12 cross-blocks / 78 Hangul
  // lines / 78 taps / 378 frames. The HEAD (pre-digit) walker on this same
  // loop measures 12/78/78/378 to the digit (loop drift +1 frame vs AL's 377;
  // AJ's "31 blocks" counts op3-chained EXECUTED blocks — autoBranch @0x200a59
  // jumps intra-scene with no cross event — invisible to the cross log).
  // Zero pre-cycle drift from the digit, the closes, the QTE recipes, the
  // talent poll, or the listing gate.
  // [p6-VD] frames 378 -> 625 (blocks/lines/taps unchanged): the prefix crosses
  // 7 op121 waits of 1 s and 1 of 2 s (operand = SECONDS, SetDelayT @0x1b061c
  // x1000: 31 / 61 polls of the 33 ms clock instead of 1 -> +7 x 30 + 60 =
  // +270) and 23 op120 waits (ProcDelayFrm @0x1b0774: N polls, not N+1 ->
  // -23): 378 + 270 - 23 = 625.
  // P6-QT RE-PIN, +38 (blocks/lines/taps UNCHANGED): the ONE quick-time on this
  // prefix (the op141 tab at 2103) now runs the THEATER frame rule instead of resolving on the
  // press frame: 11 APPEAR frames before the ring is CURRENT (set 29 motion 0 = 11 cuts,
  // __UpdateProc_Appear @0x1f7cd0 -> ChangeState(0) @0x1f7ce6) + 27 frames from the judged press to
  // the verdict (the press is read by the NEXT frame tick, BeenTouchDown @0x27b844; the 25-cut
  // SUCCESS phase is noticed one frame later, @0x1f7cf4). Routing is untouched.
  // [p6-INT5] VD x QT compose additively: 378 + 247 + 38 = 663.
  // [p6-FAN] gap 5: +24 (blocks/lines/taps UNCHANGED): the 4 cover parks
  // (blocks 2007 x2, 2100 x2, op167/168 wait leg @0x19881a — the device poll
  // sees the pre-Update state, so the park holds until the pre-step poll
  // releases instead of releasing same-tick) cost 28 cover-wait ticks over
  // the prefix instead of 4 same-tick releases: 28 - 4 = +24.
  // [p6-INT6] merge: composed 663 + 24 = 687 (VD/QT ticks + FAN cover holds;
  // measured on this tree: 4 cover parks / 28 cover ticks in the prefix).
  assert.deepEqual(r.prefix, { blocks: 12, lines: 78, taps: 78, frames: 687 });
  assert.deepEqual(r.pathHead, [
    'map-first:2000', 'verdict:qte:2007', 'map-first:2100', 'map-first:2101', 'field-tap:2:2020', 'field-tap:3:2030',
  ], 'the hub arm, the earned QTE win, both chapter crosses, then the field taps — the d6ace74 playthrough');
  const visited = new Set(r.blockSet);
  for (const b of [1010, 2000, 2007, 2100, 2101, 2020, 2014, 1011, 3018]) assert.ok(visited.has(b), `anchor visits ${b}, got ${[...visited].sort((a, b) => a - b)}`);
  // THE CONTINUATION: at the map-1 hub cycle the in-game menu close fires
  // headSeq 14 (armed by op196(1,14)@2012 — the ONLY such site in all 367
  // chunks, executed op3-invisibly during the prefix) through the band lane
  // (14+2000=2014, IngameClose @0x15e1a0) into the menu-gated epi-0 chapter;
  // the release (op136@3103, win 18 + band 3000 -> 3018, which carries
  // op72(4) to row 1's arm) is WON by the BA hold-inside recipe, row 1 arms,
  // and the walk climbs the full listing (11 rows + 6 hubs + 11 closes).
  // [P6-C02 U1] every row/hub Start now runs Load case 0 (StartGame(new=1)
  // -> Load(0) @0x1c8ed4 -> InitDData @0x1f0d94): InitSaveDGameData memsets
  // the event bits (GS+0x32070, 0x4e3 @0x1a4376), so each hub drain after a
  // TRUE arm replays its first-time branches — the epi-1 bands re-arm
  // headSeq 4 (five extra 34004/35004 closes), the epi-0 hub replays judge
  // verdict 2007 twice more and arm row 111 (below). The K clear latch is
  // NOT cleared (Load case 0 has no LoadAData), so the listing only grows.
  assert.equal(r.menuCloses, 11, 'eleven menu-close fires (14 once, 4 seven times, 11 thrice; U1: events @0x1a4376 cleared per row Start, epi-1 bands re-arm headSeq 4)');
  assert.ok(r.verbTrace.some((v) => v.kind === 'menu-close' && v.mode === 2 && v.fired === 14), `the first close fired 14, got ${JSON.stringify(r.verbTrace)}`);
  assert.equal(r.menuSteps, 11, 'eleven listed rows fire (head 0 + row 1 + row 111 + the epi-1..5 chain; U1: the epi-0 hub prologue runs on cleared events @0x1a4376 and arms row 111)');
  assert.equal(r.hubSteps, 6, 'all six main hubs entered');
  assert.deepEqual(r.verdictsEarned, { qte: 6, talent: 0, minigame: 3 }, 'three earned tab QTEs + the earned release win + two replayed 2007 tab wins (U1: epi-0 hub replays on cleared events) + three lockpick wins');
  assert.deepEqual(r.menuListed, [0, 1, 41, 101, 102, 111, 120, 127, 167, 185, 186, 233], 'every listed row is fired; nothing more lists (U1: +111, armed by the epi-0 hub first-time prologue; the K clear latch survives Load case 0)');
  assert.deepEqual(r.carriedLocks, [], 'no arm under a carried lock — chapters self-clear via op74 on the player path (AO step 4 holds)');
  // THE STOP, NAMED: the listing is exhausted at row 233's drained chapter.
  assert.equal(r.stop, 'menu-listed-exhausted');
  assert.equal(r.detail, 'block:331000');
  assert.equal(r.silentMisses, 0, 'the map-1 record is applied at the door, so no FireScript silent-miss (block 0) is counted');
  // FLOORS, raised to what is now reached (never lowered): 193 / 2598 / 2669.
  // [P6-C02 U1] was 189 / 2031 / 2091: +4 blocks (1049 + the map-21 chain
  // 21000/21020/21025 the epi-0 hub prologue visits on cleared events) and
  // +567 replayed lines (hub/close chapters re-run their first-time text).
  assert.ok(r.blocks >= 193, `FLOOR: ${r.blocks} blocks from New Game (only ever rise)`);
  assert.ok(r.lines >= 2598, `${r.lines} real Hangul lines (floor: raise-only)`);
  assert.ok(r.taps >= 2669, `${r.taps} player taps — the loop advanced nothing alone (floor: raise-only)`);
});

test('FLOOR: every one of the nine endings walks to its own done at its proven head', async () => {
  const d = await depsOnce();
  const rows = ROP6_ROUTE.filter((s) => s.kind !== 'newgame').map((s) => walkRoute(d, { head: s.head }));
  const reached = new Set(rows.filter((r) => r.ending != null).map((r) => r.ending));
  for (const e of ROP6_ENDINGS) assert.ok(reached.has(e), `ending ${e} reached — floor 9`);
  assert.ok(reached.size >= 9, `FLOOR: ${reached.size} endings reached (cannot exceed the nine; cannot fall below)`);
  for (const r of rows) {
    assert.equal(r.stop, `ending:${r.ending}`, `head ${r.head} ends at its ending, got ${r.stop} ${r.detail}`);
    assert.ok(r.lines >= 2 && r.frames >= 20, `head ${r.head} played real dialogue (${r.lines} lines)`);
    const clearsOk = ROP6_CLEAR_ENDINGS.includes(r.ending) ? r.clears >= 1 : r.clears === 0;
    assert.ok(clearsOk, `SetSwitchClear discipline at ${r.ending}: clears=${r.clears}`);
  }
  // The five arm heads fire their endings through the ChangeMap+arm lane — the
  // locked offset survives ShowField @0x177ac4 and fires absolute through the
  // RunMapFirstScript slot -1 leg @0x177a70 (the label is map-first/show-field
  // depending on when the walker applied the map record; the TARGET is the claim).
  for (const arm of ROP6_ARMS) {
    const row = rows.find((r) => r.head === arm.arm);
    assert.ok(row.pathTail.some((e) => e.endsWith(`:${arm.ending}`)), `arm ${arm.arm} fired ${arm.ending} through the arm lane, got ${JSON.stringify(row.pathTail)}`);
  }
});

test('CLIMB: real player climb reaches 7/7 live offline endings + 395002 (bridge clear-all) + honest 390002 cut-draft record, main-thread and sharded', async () => {
  const d = await depsOnce();
  const climb = runClimb(d, { head: 1010 });
  // Segment 0 retains the greedy listing climb (11 rows + 6 hubs, exhausted at 331000);
  // Segments 1..7 play genuine inventory/talent/timer/QTE/minigame inputs through
  // createRoP6PlayLoop to all 7 live offline gameplay endings (30006, 68012, 112150,
  // 224003, 311003, 393010, 394004); Segment 8 documents 395002 via the Theater bridge
  // `clear all` write #12 SetChallengeGrade(22, 2); 390002 is honestly recorded in
  // unreachableEndings (0 shipped op72/script callers across 39,618 blocks).
  assert.deepEqual(
    climb.playerEndings.map((e) => e.id),
    [30006, 68012, 112150, 224003, 311003, 393010, 394004],
    '7/7 live offline gameplay endings reached via genuine player inputs',
  );
  assert.deepEqual(climb.bridgeEndings.map((e) => e.id), [395002], '395002 reached via documented Theater bridge clear-all grade 22');
  assert.deepEqual(
    climb.endings.map((e) => e.id),
    [30006, 68012, 112150, 224003, 311003, 393010, 394004, 395002],
    '8/9 playable endings reached (all 6 SetSwitchClear endings + 394004 + 395002)',
  );
  assert.deepEqual(climb.unreachableEndings.map((u) => u.id), [390002], '390002 honestly classified as unreferenced cut draft (0 callers)');
  for (const e of climb.endings) {
    const expectClear = ROP6_CLEAR_ENDINGS.includes(e.id);
    assert.equal(e.cleared, expectClear, `ending ${e.id} SetSwitchClear discipline (expected cleared=${expectClear})`);
    assert.ok(e.blocks >= 2 && e.frames >= 20, `ending ${e.id} walked real script frames (${e.blocks} blocks, ${e.frames} frames)`);
  }
  assert.deepEqual(climb.closeSkips, [], 'no close is ever declined — no unjudged park rides the menu');
  assert.deepEqual(climb.fieldSkips, [], 'no field tap is ever skipped — every park rides a close or nothing skippable');
  assert.equal(climb.results.length, 9, '1 baseline listing climb + 8 ending climb segments');
  const [seg] = climb.results;
  assert.equal(seg.stop, 'menu-listed-exhausted');
  assert.equal(seg.detail, 'block:331000');
  // [P6-C02 U1] +111>1049 second: the epi-0 hub prologue arms row 111 on
  // Load-case-0-cleared events (@0x1a4376) before any epi-1 row lists.
  assert.deepEqual(seg.menuFires, ['1>1011', '111>1049', '41>1024', '101>1040', '102>1041', '120>1052', '127>1053', '167>1065', '185>1069', '186>1070', '233>1091']);
  assert.deepEqual(seg.hubFires, ['epi0>hub1', 'epi1>hub31', 'epi2>hub69', 'epi3>hub170', 'epi4>hub245', 'epi5>hub322']);
  // [p6-INT6] merge: composed 677 + 24 = 701 (VD/QT ticks + FAN cover holds;
  // measured on this tree: 4 cover parks / 28 cover ticks in the prefix).
  assert.deepEqual(seg.prefix, { blocks: 12, lines: 85, taps: 85, frames: 701 }, 'the climb prefix (retap-ON)');
  assert.equal(seg.menuSteps, 11, 'FLOOR: eleven listed rows incl. U1 row 111 (only ever rise)');
  assert.equal(seg.hubSteps, 6, 'FLOOR: all six main hubs entered (only ever rise)');
  assert.equal(seg.menuCloses, 11, 'FLOOR: eleven menu-close fires (U1: retap re-arms 14 once, epi-1 4 seven times, 176000 11 twice; events @0x1a4376 cleared per Start)');
  assert.deepEqual(seg.menuListed, [0, 1, 41, 101, 102, 111, 120, 127, 167, 185, 186, 233], 'every listed row is fired; nothing more lists (U1: +111; the K clear latch survives Load case 0)');
  assert.deepEqual(seg.verdictsEarned, { qte: 9, talent: 0, minigame: 10 }, 'tab/release wins + their retap replays + lockpick wins re-judged per re-entry, all model-judged (U1: events cleared per Start, retap re-enters each park)');
  assert.deepEqual(seg.carriedLocks, [], 'no arm under a carried lock on the player path');
  assert.ok(seg.blocks >= 202, `FLOOR: ${seg.blocks} climb blocks (only ever rise)`);
  assert.ok(seg.lines >= 3833, `FLOOR: ${seg.lines} climb lines (only ever rise)`);
  assert.ok(seg.taps >= 3929, `FLOOR: ${seg.taps} climb taps (only ever rise)`);
  // The sharded second count agrees EXACTLY per segment (stop/blocks/blockSet/endings).
  const c2 = await runClimbSharded(climb, { workers: 2 });
  assert.deepEqual(c2.endings.map((e) => e.id), climb.endings.map((e) => e.id));
  assert.deepEqual(c2.playerEndings.map((e) => e.id), climb.playerEndings.map((e) => e.id));
  assert.equal(c2.results.length, climb.results.length);
  for (let i = 0; i < climb.results.length; i += 1) {
    assert.equal(c2.results[i].stop, climb.results[i].stop, `segment ${i} stop agrees sharded`);
    assert.equal(c2.results[i].blocks, climb.results[i].blocks, `segment ${i} blocks agree sharded`);
    assert.deepEqual(c2.results[i].blockSet, climb.results[i].blockSet, `segment ${i} blockSet agrees sharded`);
  }
});

test('STEER: block-routed overrides — the 3010 row-1 converges, the sprite tap fires first, the lockpick loss detours', async () => {
  const d = await depsOnce();
  // Both 3010 select rows converge through 3013 to the 3103 release: row 1
  // runs its own (shorter) text (2594 vs 2598 lines; [P6-C02 U1] was 2027
  // vs 2031 — both walks gain the same +567 Load-case-0 replay lines, the
  // branch still runs 4 lines shorter), wins the same release,
  // and exhausts the same listing — no select bypass exists.
  const s1 = walkRoute(d, { head: 1010, steer: new Map([[3010, 1]]) });
  assert.deepEqual(s1.steerHits, { 3010: 1 }, 'the steer fired at 3010\u2019s select');
  assert.equal(s1.stop, 'menu-listed-exhausted');
  assert.equal(s1.detail, 'block:331000');
  assert.equal(s1.lines, 2594, 'row 1\u2019s own text, then the same exhaustion (U1: +567 replay lines, events @0x1a4376 cleared per Start)');
  assert.equal(s1.blocks, 193, 'the same ground as the unsteered anchor (U1: +1049 and the map-21 chain 21000/21020/21025)');
  // AV28 §4, pinned round 10: taps 2087 EXACT (reproduced); frames 11126
  // (was 11105 — +21 from the T246/247/248 park timing on the player path,
  // the same renumber drift as the [2,2,7] delta below; routing identical).
  assert.equal(s1.taps, 2665, 'STEER 3010:1 taps (U1: +578 — the +567 replay text taps, five extra close taps, the row-111 arm tap, replay field/choice taps)');
  // [p6-VD] 11126 -> 14042: the walk crosses 103 op121 waits of 1 s, 3 of 2 s
  // and 4 of 3 s (31 / 61 / 91 polls of the 33 ms clock instead of 1: +103 x 30
  // + 3 x 60 + 4 x 90 = +3630) and 714 op120 waits (-714): 11126 + 2916 = 14042.
  // P6-QT: +76 = 2 x 38: this walk wins TWO tabs (2103 and the row-1 branch's 3102),
  // each +38 frames under the THEATER rule (11 appear + 27 to the verdict); taps/blocks/lines identical.
  // P6-QX: +153, measured per quick-time on both trees (scratch attrib.mjs): the 3012 slide (block
  // 3101, key 456, 80 frames) 1 -> 115 frames — the device's slide is won when its timer loop starts (CURRENT on
  // frame 36, after the 9-frame banner, the 18-frame guide and the 9-cut timer appear) and noticed 80 frames later
  // (result appear 40 calls + 30 loop frames + the 10-cut banner end); +1 because that verdict now resolves inside a
  // guest tick and is chased on the next one; the 3103 release 10 -> 48 frames (the 18-frame APPEAR, 11 held
  // frames, the result check, the 17-cut SUCCESS phase). Taps/blocks/lines identical.
  // [p6-INT5] VD x QT x QX compose additively: 11126 + 2916 + 76 + 153 = 14271.
  // [p6-FAN] gap 5: +758 (blocks/lines/taps UNCHANGED: 189 / 2027 / 2087):
  // the whole listing climb crosses 134 cover parks (op167/168 wait leg
  // @0x19881a pre-step poll): 892 cover-wait ticks instead of 134 same-tick
  // releases: 892 - 134 = +758.
  // [p6-INT6] merge: composed 14271 + 758 = 15029 (VD/QT/QX ticks + FAN cover
  // holds; measured on this tree: 134 cover parks / 892 cover ticks).
  // [P6-C02 U1] 15029 -> 19751 (+4722): the same Load-case-0 replays carry
  // their wait/QTE/cover frames again (epi-0 hub replays, five epi-1 close
  // chapters, each row head on cleared events @0x1a4376; routing identical).
  assert.equal(s1.frames, 19751, 'STEER 3010:1 frames');
  // T(69:uid2) is a type-3 sprite the loop lists since H-BC1 (frame-drawn
  // live, BC-sprite-taps §2): the tap steer fires it FIRST on map 69
  // (69020 -> 69028 -> 69029 -> op72(70)) over the SAME 179 blocks the
  // unsteered walk covers ([P6-C02 U1] was 176: +1049 and the map-21 chain,
  // minus 170011 — retap play on cleared events never drains at band
  // 170000) — tap order moves only lines/taps/frames.
  const s2opts = { head: 1010, policy: [], retapOnCycle: true, listingGate: true, closeSkips: new Set([2000]) };
  const s2 = walkRoute(d, { ...s2opts, steer: new Map([['tap:69', 2]]) });
  const s2u = walkRoute(d, { ...s2opts });
  assert.deepEqual(s2.steerHits, { 'tap:69': 2 }, 'the sprite tap fired (H-BC1 re-pin)');
  assert.equal(s2.blocks, 179, 'the close@2000-declined walk covers 179 blocks (was 158 pre-sprites; U1: events @0x1a4376 cleared per Start)');
  assert.deepEqual(s2.blockSet, s2u.blockSet, 'steered and unsteered cover the same ground');
  assert.deepEqual([s2.lines - s2u.lines, s2.taps - s2u.taps, s2.frames - s2u.frames], [2, 2, 7], 'tap order moves only the text/frame counts (round 10: 6 -> 7 — T246/247/248 park timing on the steered map-69 path, same 179 blocks under U1; P6-AO handoff 6)');
  // [P6-C02 U1] under Load case 0 the retap re-entries re-judge every park
  // (events @0x1a4376 cleared per Start): minigame 15 = the 36023/36022
  // pair five times + 177095 three times + 331045 twice (was 4, below).
  // The lockpick loss at 36020 detours through 36023 and rejoins: lose legs
  // re-arm (36023→36025) and carry no routing; the loss is a judged release
  // (minigame 4 = three wins + the loss).
  const s3 = walkRoute(d, { ...s2opts, steer: new Map([[36020, 1]]) });
  assert.equal(s3.steerHits[36020], 1, 'the lose hand fired at the lockpick park');
  assert.equal(s3.blocks, 180, 'the loss costs exactly its 36023 detour block (179 + 1; U1 ground as s2)');
  assert.deepEqual(s3.verdictsEarned, { qte: 3, talent: 0, minigame: 15 }, 'the loss is earned too (model-judged; U1: retap re-entries re-judge each park on cleared events)');
  assert.equal(s3.stop, 'menu-listed-exhausted');
});

test('a small sharded sweep agrees with single-thread walking and funnels every near-policy to the listing exhaustion', async () => {
  const rep = await runSweep({ workers: 2, depth: 2, width: 3, heads: [1010] });
  assert.equal(rep.routes, 9);
  const single = walkRoute(await depsOnce(), { head: 1010, policy: [1, 0], rngSeed: 0x2f6e2b1 + 1010 }); // same per-head seed the worker uses
  const match = rep.results.find((r) => r.policy.join(',') === '1,0');
  assert.deepEqual(match.blockSet, single.blockSet, 'the worker and the main thread walk the SAME bytes the SAME way');
  const sum = summarize(rep.results);
  assert.deepEqual(Object.keys(sum.stopsByClass), ['menu-listed-exhausted [block:331000]'],
    'all nine near-policies win the release, climb the listing, and exhaust it at 331000');
  assert.equal(sum.menuSteps, 99, 'every near-policy takes all 11 episode steps incl. U1 row 111 (9 × 11; events @0x1a4376 cleared per Start)');
  assert.equal(sum.verdictsEarned.minigame, 27, 'every near-policy earns the three lockpick wins (9 × 3)');
  for (const r of rep.results) assert.ok(r.blocks >= 193 && r.blocks <= 194, `near-policy ground is 193/194 blocks (U1: +1049 and the map-21 chain), got ${r.blocks} for [${r.policy.join('')}]`);
  for (const key of Object.keys(sum.stopsByClass)) {
    assert.ok(!/\bnull\b|\bundefined\b/.test(key), `stop class is named: ${key}`);
  }
});

test('NAMED STOPS: every stop class is explicit in the grammar — never a catch-all', async () => {
  const d = await depsOnce();
  // Every stop class walkRoute can emit, each with its producer named:
  // entry/cycle/menu/hub/field/drain/choice/cross/frame (the walker), verdict
  // parks (the models), talent motion holds (H-BB3), the hub-after-lock
  // backstop (H-BB1), endings, and the classifyRefusal taxonomy.
  // Round 10: qte-unjudged:tabRush-partial is RETIRED (chains drive now);
  // qte-unjudged:tabRush-node:N names a chain whose nodes did not all
  // pre-add (backstop — unobserved: every shipped chain pre-adds).
  const GRAMMAR = /^(?:entry-refused|cycle|cycle-menu-exhausted|menu-listed-exhausted|menu-row-oob|menu-type1-refused|menu-arm-refused|menu-field-refused|menu-fire-refused|menu-hub-refused|menu-hub-fire-refused|hub-refused|hub-after-lock:-?\d+|field-refused:[A-Za-z0-9:_-]+|drained-no-field|choice-no-rows|cross-budget|frame-cap|refused|qte-no-model|talent-no-model|talent-fresh-hold|talent-stale-hold|minigame-no-model|qte-unjudged:(?:timing|rush|release|tabRush-node:\d+)|minigame-unjudged:[a-zA-Z]+|minigame-refused:(?:lockpick|dialLock)|verdict-inert|ending:\d+|verdict:[a-z]+|opcode:\d+|query:[a-zA-Z]+|vm:[a-z-]+)$/;
  const seen = [];
  seen.push(walkRoute(d, { head: 1010 })); // the anchor: menu-listed-exhausted
  seen.push(walkRoute(d, { head: 1010, policy: [], retapOnCycle: true, listingGate: true, closeSkips: new Set([2000]) })); // the close-declined walk: menu-listed-exhausted
  seen.push(walkRoute(d, { head: 1062, startRow: 136, singleRow: true, listingGate: false, retapOnCycle: true })); // row 136: talent-fresh-hold at the 98-belt entry
  seen.push(walkRoute(d, { head: 1010, startRow: 0, singleRow: true, listingGate: false, retapOnCycle: true })); // row 0: cycle (row-terminal, no menu digit)
  seen.push(walkRoute(d, { head: 1097, startRow: 249, singleRow: true, listingGate: false, retapOnCycle: true })); // row 249: both tabRush chains driven, then cycle (row-terminal)
  for (const s of ROP6_ROUTE.filter((r) => r.kind !== 'newgame')) seen.push(walkRoute(d, { head: s.head })); // ending:* ×14
  for (const r of seen) {
    assert.match(r.stop, GRAMMAR, `stop class is explicit: ${r.stop} (head ${r.head})`);
    if (r.detail != null && /^(qte-unjudged|minigame-|verdict-inert|talent-(fresh|stale)-hold|cycle$|cross-budget|choice-no-rows)/.test(r.stop)) {
      assert.match(String(r.detail), /^block:-?\d+$/, `detail names its block: ${r.stop} ${r.detail}`);
    }
  }
  const classes = new Set(seen.map((r) => r.stop));
  assert.ok(classes.has('menu-listed-exhausted') && classes.has('talent-fresh-hold') && classes.has('cycle'), `observed: ${[...classes].sort().join(', ')}`);
});

test('TABRUSH: row 249 drives both chains node by node to observed releases, then cycles row-terminally', async () => {
  const d = await depsOnce();
  // The corpus "24" is the 7-chain TOTAL (counts 2+5+2+5+4+2+4 over chunks
  // 203/206/221/231/302/332/332); row 249 parks at the 361007 chain (op139
  // count 2, win 17) executed op3-invisibly behind loop.block 361016, then
  // at the 361009 chain (count 4, win 19). The op139+Nxop140 group executes
  // as a unit — all N nodes are added when the seam surfaces — so N presses
  // release each chain; credit counts the observed releases only.
  const r = walkRoute(d, { head: 1097, startRow: 249, singleRow: true, listingGate: false, retapOnCycle: true });
  assert.equal(r.stop, 'cycle');
  assert.equal(r.detail, 'block:364000');
  assert.equal(r.blocks, 32, 'was 5 behind the tabRush-partial stop');
  assert.deepEqual(r.verdictsEarned, { qte: 10, talent: 0, minigame: 0 }, 'both chains + slides + release + timing, all model-judged');
  assert.ok(!/tabRush/.test(r.stop), 'no tabRush stop class survives on this row');
});

test('TABRUSH (P6-QT): digit 0 plays each node at its ring inside its window and WINS both chains; digit 1 never touches a ring, every ring times out, and the chain LOSES at its end', async () => {
  const d = await depsOnce();
  const row = { head: 1097, startRow: 249, singleRow: true, listingGate: false, retapOnCycle: true };
  // THEATER rule (QT1-tabrush.md): a ring takes a touch only while CURRENT, inside 75 design px of its
  // x%,y% centre; an idle ring times out (budget frames) and the chain verdicts only once every ring is
  // gone (success >= N ? WIN : LOSE). The walker's verdict hands supply INPUTS only — the model judges.
  const win = walkRoute(d, row);
  assert.ok(win.verdictTrail.includes('verdict:qte:361017'), `chain 361007 WIN script (op139 win operand 17) fired: ${win.verdictTrail.join(' ')}`);
  assert.ok(win.verdictTrail.includes('verdict:qte:361019'), 'chain 361009 WIN script (operand 19) fired');
  assert.ok(!win.verdictTrail.includes('verdict:qte:361004'), 'and no chain lost on the greedy drive');
  // the LOSE leg: steer the QTE digit at the first chain's park (block 361016 is the last crossed block behind it)
  const lose = walkRoute(d, { ...row, steer: new Map([[361016, 1]]) });
  assert.deepEqual(lose.steerHits, { 361016: 1 }, 'the steer fired at the chain park');
  assert.ok(lose.verdictTrail.includes('verdict:qte:361004'), `chain 361007 LOSE script (op139 lose operand 4) fired: ${lose.verdictTrail.join(' ')}`);
  assert.ok(!lose.verdictTrail.includes('verdict:qte:361017'), 'the losing chain never ran its WIN branch');
  assert.equal(lose.stop, 'cycle', 'the lose branch rejoins and the row still ends row-terminally');
  assert.equal(lose.verdictsEarned.qte, win.verdictsEarned.qte - 3, 'the lose branch skips the win path’s three further quick-times (credit counts observed releases only)');
});

test('T-BAND: the six re-keyed verdict rows release win and cancel through the real loop', async () => {
  const d = await depsOnce();
  // AW §9.7, pinned through the walker's tick drives (win = the model's own
  // key + ENTER + outro ticks; cancel = the cancel leg + 11-tick outro):
  // morse "1358"/"4157"/"4157", type2 "82871061101", dial (6,33,35),
  // passDecode "481". Every leg below is an OBSERVED release (verdict scp
  // in the cross tail), never a model receipt.
  const legs = [
    [2351, 'keypad', 351, 352],
    [236016, 'keypad', 351, 352],
    [261016, 'keypad', 17, 18],
    [359026, 'keypad', 27, 28],
    [222075, 'dialLock', 76, 77],
    [239403, 'passDecode', 27, 28],
  ];
  for (const [head, game, win, lose] of legs) {
    const w = walkRoute(d, { head });
    assert.deepEqual(w.verdictsEarned, { qte: 0, talent: 0, minigame: 1 }, `head ${head} (${game}) wins by release`);
    assert.ok(w.pathTail.some((e) => e === `verdict:minigame:${win}`), `head ${head} win fires ${win}, got ${JSON.stringify(w.pathTail)}`);
    const c = walkRoute(d, { head, steer: new Map([[head, 1]]) });
    assert.deepEqual(c.verdictsEarned, { qte: 0, talent: 0, minigame: 1 }, `head ${head} (${game}) cancel escapes by release`);
    assert.deepEqual(c.steerHits, { [head]: 1 }, `the cancel steer fired at ${head}`);
    assert.ok(c.pathTail.some((e) => e === `verdict:minigame:${lose}`), `head ${head} cancel fires ${lose}, got ${JSON.stringify(c.pathTail)}`);
  }
});

test('POSITIONAL: the H-BB1 fresh-VM-per-row drive agrees main-thread vs sharded — EVIDENCE, never floors', async () => {
  const d = await depsOnce();
  // 94 rows, each from a fresh VM carrying only the GameSwitch store. The
  // test pins NOTHING absolute about the outcomes (no ending set, no counts
  // — positional numbers are EVIDENCE, AR-routes2.md §3): only that both
  // counts walked all 94 rows and agree per row exactly.
  const pos = runPositional(d, {});
  assert.equal(pos.rows, 94, 'all 94 type-0 rows walked');
  assert.equal(pos.rowOutcomes.length, 94);
  assert.equal(pos.jobs.length, 94);
  const c2 = await runPositionalSharded(pos, { workers: 4 });
  assert.equal(c2.rows, 94);
  assert.equal(c2.rowOutcomes.length, 94);
  assert.deepEqual(c2.endings.map((e) => e.id), pos.endings.map((e) => e.id), 'ending SET agrees sharded (agreement, not a floor)');
  for (let i = 0; i < pos.rowOutcomes.length; i += 1) {
    assert.equal(c2.rowOutcomes[i].stop, pos.rowOutcomes[i].stop, `row ${pos.rowOutcomes[i].goalIdx} stop agrees sharded`);
    assert.equal(c2.rowOutcomes[i].blocks, pos.rowOutcomes[i].blocks, `row ${pos.rowOutcomes[i].goalIdx} blocks agree sharded`);
    assert.deepEqual(c2.rowOutcomes[i].blockSet, pos.rowOutcomes[i].blockSet, `row ${pos.rowOutcomes[i].goalIdx} blockSet agrees sharded`);
    assert.deepEqual(c2.rowOutcomes[i].verdictsEarned, pos.rowOutcomes[i].verdictsEarned, `row ${pos.rowOutcomes[i].goalIdx} verdicts agree sharded`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop6-save.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-save", async () => {
/** RoP6 save proof: the flag store, the twelve lanes and the D/A round trip.
 *  [p6-AJ] adds the epi lane: guards, MSB-first pairs, the challenge counter
 *  and the PORT envelope carry.
 *
 * Owns ONLY this file. Reads (never writes): the pack-6 guest binary and the
 * shipped offline pack. Every fact the codec encodes is pinned against bytes
 * that the binary itself carries -- not against a synthetic argv where a real
 * instruction exists (job rule: "drive real shipped bytes through the real code").
 * The event-bit table position (GS+0x3206c) and size (0x4e3) are anchored to
 * the four instructions of GameSwitch::SaveDData that carry them; the load
 * mirror at GameSwitch::LoadDData is anchored to the matching four. The
 * GetDFileSize arithmetic (mapset + charpos + 0xa54) is pinned against its
 * five-instruction body at @0x153c51.
 *
 * Every pack-5 claim is re-derived from pack-6 bytes. Where they DIFFER (the
 * event bit-table offset, the within-byte bit order) the test names it.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const GUEST = path.join(
  ROOT,
  '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32',
);

// The binary loads its PT_LOAD segments at fixed vaddrs. `.text` and `.rodata`
// live inside PT_LOAD #1. For the pinned bytes below we compute the file
// offset from the first PT_LOAD segment.

function elfFirstLoad(bin) {
  const phoff = bin.readUInt32LE(0x1c);
  const phentsize = bin.readUInt16LE(0x2a);
  const phnum = bin.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const base = phoff + i * phentsize;
    const pType = bin.readUInt32LE(base);
    if (pType === 1) {
      const pOffset = bin.readUInt32LE(base + 4);
      const pVaddr = bin.readUInt32LE(base + 8);
      const pFilesz = bin.readUInt32LE(base + 16);
      return { pOffset, pVaddr, pFilesz };
    }
  }
  throw new Error('no PT_LOAD');
}

const BIN = fs.readFileSync(GUEST);
const LOAD = elfFirstLoad(BIN);
const toOff = (va) => va - LOAD.pVaddr + LOAD.pOffset;

// -- 1. the load-bearing bytes the codec encodes, pinned to the binary -------

test('flag store anchors: GS+0x3206c, 0x4e3 bytes, MSB-first bit math (from the real disasm)', () => {
  // GameSwitch::SaveDData @0x153ad5 field order at container offsets:
  //   [0..1] i16 from GS+0x32c; [2..5] i32 from GS+0x330; [6..1256] the bits.
  // The two scalar writes use Int16ToByte_LE @0x193f08 / Int32ToByte_LE @0x193ee0
  // -- both reached via the util singleton @0x953c0c (r7 in the disasm).
  assert.equal(ROP6_GS_EVENT_OFF, 0x3206c);
  assert.equal(ROP6_GS_EVENT_BYTES, 0x4e3);
  assert.equal(ROP6_GS_EVENT_BYTES, 1251);
  assert.equal(ROP6_GS_EVENT_BITS, 10008);

  // The memcpy instruction that copies the table into the D payload:
  //   0x153b10 add.w r1, r8, #0x6c     ; r8 = this + 0x32000 -> GS+0x3206c
  //   0x153b14 movw  r2, #0x4e3
  //   0x153b18 adds  r3, #4            ; running size 6 -> 10 for the copy dest
  //   0x153b1c adds  r0, r5, r3
  //   0x153b1e blx   memcpy
  assert.deepEqual(
    [...BIN.subarray(toOff(0x153b10), toOff(0x153b10) + 4)],
    [0x08, 0xf1, 0x6c, 0x01], // add.w r1, r8, #0x6c
    'SaveDData event source add.w r8,#0x6c',
  );
  assert.deepEqual(
    [...BIN.subarray(toOff(0x153b14), toOff(0x153b14) + 4)],
    [0x40, 0xf2, 0xe3, 0x42], // movw r2, #0x4e3
    'SaveDData event size movw #0x4e3',
  );

  // Load mirror in GameSwitch::LoadDData @0x154149:
  //   0x15417e add.w r3, r8, #0x6c
  //   0x154186 movw r2, #0x4e3
  assert.deepEqual(
    [...BIN.subarray(toOff(0x15417e), toOff(0x15417e) + 4)],
    [0x08, 0xf1, 0x6c, 0x03],
    'LoadDData event dest add.w r8,#0x6c',
  );
  assert.deepEqual(
    [...BIN.subarray(toOff(0x154186), toOff(0x154186) + 4)],
    [0x40, 0xf2, 0xe3, 0x42],
    'LoadDData event size movw #0x4e3',
  );

  // SetSwitchEvent @0x150a09 normalises (value>0?1:0) with `ite le /
  // movle #0 / movgt #1` @0x150a14-1a (trap #1: read with the following
  // two instructions -- no remap):
  //   0x150a14 d4 bf  ->  ite le
  //   0x150a16 00 23  ->  movs r3, #0
  //   0x150a18 01 23  ->  movs r3, #1
  assert.deepEqual([...BIN.subarray(toOff(0x150a14), toOff(0x150a14) + 6)],
    [0xd4, 0xbf, 0x00, 0x23, 0x01, 0x23]);

  // Bit position is MSB-first inside the byte (pack 5 was LSB-first):
  // SetBitSwitch @0x1501b8: after `and r2, r2, #7` it does
  //   0x1501da rsb.w r3, r3, #7        ; r3 = 7 - (id&7)
  //   0x1501de lsls.w r3, r2, r3       ; mask = 1 << (7 - (id&7))
  assert.deepEqual([...BIN.subarray(toOff(0x1501da), toOff(0x1501da) + 4)],
    [0xc3, 0xf1, 0x07, 0x03]);
  // And GetBitSwitch @0x150190: same `rsb.w r0, r0, #7` shift
  assert.deepEqual([...BIN.subarray(toOff(0x1501aa), toOff(0x1501aa) + 4)],
    [0xc0, 0xf1, 0x07, 0x00]);

  // Sanity: the model's placement agrees.
  assert.deepEqual(rop6EventBitLoc(0), { byte: 0, mask: 0x80 });
  assert.deepEqual(rop6EventBitLoc(7), { byte: 0, mask: 0x01 });
  assert.deepEqual(rop6EventBitLoc(8), { byte: 1, mask: 0x80 });
  assert.deepEqual(rop6EventBitLoc(47), { byte: 5, mask: 0x01 });
  assert.deepEqual(rop6EventBitLoc(10007), { byte: 1250, mask: 0x01 });
  // Refusal names the offender and does not crash the caller.
  assert.throws(() => rop6EventBitLoc(10008), /rop6-switchevent-id-oob:10008/);
  assert.throws(() => rop6EventBitLoc(-1), /rop6-switchevent-id-oob:-1/);
  assert.throws(() => rop6EventBitLoc(1.5), /rop6-switchevent-id-oob:1\.5/);
});

test('D-fixed size 0xa54 = sum of the twelve scalars + spans + 1 talent byte', () => {
  // Re-derived by reading every memcpy/mov in GameSwitch::SaveDData @0x153ad5
  // (see report §1). Sum = 2 + 4 + 0x4e3 + 0xbc + 2 + 2 + 0xc8 + 0x97 + 0x4c
  //                    + 2 + 0xe + 0x2ef + 1 = 0xa54
  const sum = 2 + 4 + 0x4e3 + 0xbc + 2 + 2 + 0xc8 + 0x97 + 0x4c + 2 + 0xe + 0x2ef + 1;
  assert.equal(sum, ROP6_D_FIXED);
  // The D-payload size function adds mapset + charpos on top, matching
  // GameSwitch::GetDFileSize @0x153c51 (which calls GetSaveMapSetDataSize @
  // 0x153c2c and GetCharPositionSaveSize @0x151c80 then adds 0xa40 + 0x14).
  // 0xa40 + 0x14 = 0xa54. Pinned against the real instruction bytes:
  assert.deepEqual([...BIN.subarray(toOff(0x153c60), toOff(0x153c60) + 4)],
    [0x05, 0xf5, 0x24, 0x65], // add.w r5, r5, #0xa40
    'GetDFileSize fixed 0xa40');
  assert.equal(BIN[toOff(0x153c64)], 0x14); // adds r5, #0x14
  assert.equal(BIN[toOff(0x153c64) + 1], 0x35);
  // GetSaveMapSetDataSize @0x153c2c returns 0x261*count + 4 (or 4 when
  // arg==false). Pinned: `movw r3,#0x261; mul r0,r3,r0; adds r0,#4`.
  assert.deepEqual([...BIN.subarray(toOff(0x153c3c), toOff(0x153c3c) + 4)],
    [0x40, 0xf2, 0x61, 0x23], // movw r3, #0x261
    'GetSaveMapSetDataSize 0x261');
  assert.equal(ROP6_MAPSET_RECORD_SAVED, 0x261);
});

// -- 2. fresh GameSwitch init defaults, from InitSaveDGameData @0x15354d ------

test('fresh GameSwitch matches the InitSaveDGameData memsets and stores', () => {
  // InitSaveDGameData @0x15354d writes:
  //   memset(GS+0x3206c, 0,    0x4e3)  (event bits)
  //   strh r3, [r4, #0x32c]  with r3 = -1  (headSlot)
  //   str  r3, [r4, #0x330]  with r3 = -1  (headSeq)
  //   memset(GS+0x31084, 0,    0xbc)   (side)
  //   memset(GS+0x32068, 0xff, 2)      (two 0xff bytes)
  //   strb r6, [GS+0x3206a], [GS+0x3206b] (two 0)
  //   memset(GS+0x31374, 0, 0x2ef)    (challenge; [p6-AS step 3]: was 0x3001374, typo)
  const gs = createRoP6GameSwitch();
  assert.equal(gs.headSlot, -1);
  assert.equal(gs.headSeq, -1);
  assert.equal(gs.events.length, 0x4e3);
  assert.ok(gs.events.every((b) => b === 0));
  assert.equal(gs.sideBlock.length, 0xbc);
  assert.ok(gs.sideBlock.every((b) => b === 0));
  assert.deepEqual([...gs.flags68], [0xff, 0xff]);
  assert.deepEqual([...gs.flags6a], [0, 0]);
  assert.equal(gs.challengeInD.length, 0x2ef);
  assert.ok(gs.challengeInD.every((b) => b === 0));
  assert.equal(gs.challenge.length, 0x4b5); // GetSaveChallengeDataSize
  assert.equal(gs.tutorial.length, 0x33); // GetSaveTutorialDataSize
  assert.equal(gs.option.length, 9);
  assert.equal(gs.popupTuto.length, 3);
});

// -- 3. D-lane codec is byte-exact and round-trips the script-written bit ---

test('saveDData tiles to rop6DFileSize; bit written by the store survives save+reload', () => {
  const gs = createRoP6GameSwitch({ charCount: 13 });
  gs.headSlot = 7;
  gs.headSeq = 0x11223344;
  for (let i = 0; i < gs.charPositions.length; i += 1) gs.charPositions[i] = i * 17 - 100;
  gs.mapRecords = [makeRoP6MapRecord(42), makeRoP6MapRecord(4242)];
  gs.mapRecords[0].spans[2].fill(0xa5);
  gs.mapRecords[0].flag = 0x5a;
  gs.mapRecords[1].tail = 0xfeed;
  gs.sideBlock.fill(0x3c);
  gs.block1952[7] = 0xff;
  gs.block1a1a[0x90] = 0xee;
  gs.block1ab1[0x11] = 0x77;
  gs.tailSlot = -1;
  gs.tailBlock.fill(0x21);
  gs.challengeInD[100] = 0xcd; // past the 70-byte goal-pool head (gate AV1l DEFECT 1)
  gs.goalStates[3] = 0xa0; // the modeled head syncs into the leg on save
  gs.talent = 0x9b;
  gs.events.fill(0);
  gs.setSwitchEvent(47, 1); // the famous pack-5 event id, re-derived placement
  gs.setSwitchEvent(10007, 1); // last bit in the table
  gs.setSwitchEvent(0, 5); // value > 0 normalises to set (ite/mov gt)
  gs.setSwitchEvent(1, 0); // value 0 -> clear (no-op on fresh)
  gs.setSwitchEvent(2, -3); // negative -> clear

  const bytes = saveRoP6DData(gs);
  assert.equal(bytes.length, rop6DFileSize(gs));
  // 0xa54 + (4 + 609*2 mapset) + (4 + 4*13 charpos) = 2644 + 1222 + 56 = 3922
  assert.equal(bytes.length, 3922);

  // The event table lives at container offset 6 (after the two head scalars).
  // The bytes there are exactly gs.events, byte for byte.
  const evSlice = bytes.subarray(6, 6 + 0x4e3);
  assert.deepEqual([...evSlice], [...gs.events]);
  // Bit 47 sits at byte 5, mask 0x01 (MSB-first: 7 - (47 & 7) = 0).
  assert.equal(evSlice[5], 0x01);
  assert.equal(evSlice[1250], 0x01); // bit 10007 -> byte 1250, mask 0x01
  assert.equal(evSlice[0], 0x80); // bit 0 -> byte 0, mask 0x80
  assert.equal(evSlice[1] & 0x40, 0); // bit 2 cleared

  // Round trip through LoadDData: fresh store, load the real bytes, deep-equal.
  const back = createRoP6GameSwitch();
  const consumed = loadRoP6DData(back, bytes);
  assert.equal(consumed, bytes.length);
  assert.deepEqual([...back.events], [...gs.events]);
  assert.equal(back.headSlot, gs.headSlot);
  assert.equal(back.headSeq, gs.headSeq);
  assert.deepEqual([...back.sideBlock], [...gs.sideBlock]);
  assert.deepEqual([...back.flags68], [0xff, 0xff]);
  assert.equal(back.block1952[7], 0xff);
  assert.equal(back.block1a1a[0x90], 0xee);
  assert.equal(back.block1ab1[0x11], 0x77);
  assert.equal(back.tailSlot, -1);
  assert.equal(back.challengeInD[100], 0xcd);
  assert.equal(back.challengeInD[3], 0xa0, 'the goal pool head synced into the D leg on save');
  assert.equal(back.goalStates[3], 0xa0, 'LoadDData @0x15425a mirrors the pool head (gate AV1l DEFECT 1)');
  assert.equal(back.talent, 0x9b);
  assert.deepEqual([...back.charPositions], [...gs.charPositions]);
  assert.equal(back.mapRecords.length, 2);
  assert.deepEqual([...back.mapRecords[0].spans[2]], [...gs.mapRecords[0].spans[2]]);
  assert.equal(back.mapRecords[0].flag, 0x5a);
  assert.equal(back.mapRecords[1].id, 4242);
  assert.equal(back.mapRecords[1].tail, 0xfeed);
  // Every event survives the trip.
  assert.equal(back.getSwitchEvent(47), 1);
  assert.equal(back.getSwitchEvent(0), 1);
  assert.equal(back.getSwitchEvent(10007), 1);
  assert.equal(back.getSwitchEvent(2), 0);
});

test('saveDData refusal: truncated input names the offender, does not mutate gs', () => {
  const gs = createRoP6GameSwitch();
  gs.setSwitchEvent(47, 1);
  const bytes = saveRoP6DData(gs);
  const truncated = bytes.subarray(0, 8);
  const gs2 = createRoP6GameSwitch();
  const before = [...gs2.events];
  assert.throws(() => loadRoP6DData(gs2, truncated), /D payload truncated/);
  assert.deepEqual([...gs2.events], before);
});

// -- 4. A file: eight sub-slots, tiling + round trip -------------------------

test('A file: FindSfAOffset slots tile to GetSaveFileSize', () => {
  const gs = createRoP6GameSwitch({ charCount: 13, kSize: 0x180 });
  assert.deepEqual([...ROP6_A_SLOTS],
    ['opt', 'agree', 'popupTuto', 'k', 'lastDSaveInfo', 'challenge', 'tutorial', 'costume']);
  assert.equal(rop6ASubSize(gs, 'opt'), 9);
  assert.equal(rop6ASubSize(gs, 'agree'), 4);
  assert.equal(rop6ASubSize(gs, 'popupTuto'), 3);
  assert.equal(rop6ASubSize(gs, 'k'), 0x180 + 8); // +8 reserve (FindSfAOffset @0x19bc2c)
  assert.equal(rop6ASubSize(gs, 'lastDSaveInfo'), 13);
  assert.equal(rop6ASubSize(gs, 'challenge'), 0x4b5);
  assert.equal(rop6ASubSize(gs, 'tutorial'), 0x33);
  assert.equal(rop6ASubSize(gs, 'costume'), 4 + 16 * 13); // GetUserCosDataSize @0x151e01
  // Offsets chain: each sub-slot is 1 flag byte + payload.
  let off = 0;
  for (const s of ROP6_A_SLOTS) {
    assert.equal(rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(s)), off);
    off += 1 + rop6ASubSize(gs, s);
  }
  assert.equal(rop6SfAFileSize(gs), off);
});

test('A file round trip: opt bytes and costume vectors survive', () => {
  const gs = createRoP6GameSwitch({ charCount: 13, kSize: 0x100 });
  gs.option.set([1, 40, 60, 1, 100, 1, 1, 0xde, 0xad]); // bg=40, eff=60, voice=100
  gs.agree = 42;
  gs.popupTuto.set([0, 1, 0]);
  gs.kData.fill(0x33);
  gs.lastDSave = { epi: 5, flag: 2, timestamp: 0x1122334455 };
  gs.challenge.fill(0x7e);
  gs.tutorial.fill(0x21);
  for (let i = 0; i < 13; i += 1) {
    gs.costume.wear[i] = -i;
    gs.costume.buy[i] = i + 1000;
  }
  const bytes = saveRoP6AFile(gs);
  assert.equal(bytes.length, rop6SfAFileSize(gs));
  // Every sub-slot has a 1 flag byte at its offset.
  for (const slot of ROP6_A_SLOTS) {
    const off = rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(slot));
    assert.equal(bytes[off], 1, `A/${slot} flag byte`);
  }
  const back = createRoP6GameSwitch({ charCount: 13, kSize: 0x100 });
  loadRoP6AFile(back, bytes);
  assert.deepEqual([...back.option], [...gs.option]);
  assert.equal(back.agree, 42);
  assert.deepEqual([...back.popupTuto], [0, 1, 0]);
  assert.deepEqual([...back.kData], [...gs.kData]);
  assert.equal(back.lastDSave.epi, 5);
  assert.equal(back.lastDSave.flag, 2);
  assert.equal(back.lastDSave.timestamp, 0x1122334455);
  assert.ok(back.challenge.every((b) => b === 0x7e));
  assert.ok(back.tutorial.every((b) => b === 0x21));
  assert.deepEqual([...back.costume.wear], [...gs.costume.wear]);
  assert.deepEqual([...back.costume.buy], [...gs.costume.buy]);
});

// -- 5. envelope + injected storage ------------------------------------------

function memStorage() {
  const map = new Map();
  return {
    setItem: (k, v) => map.set(k, v),
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    keys: () => [...map.keys()],
  };
}

test('envelope + storage: roomofprey6 namespace, foreign refuse, full bit round trip', () => {
  const gs = createRoP6GameSwitch({ charCount: 4, kSize: 0x40 });
  gs.setSwitchEvent(47, 1);
  const vmBlob = Uint8Array.from([1, 2, 3, 4]);
  const storage = memStorage();
  const keys = writeRoP6Save(storage, gs, vmBlob, 999);
  assert.deepEqual(keys, [`${ROP6_SAVE_NS}save`]);
  assert.ok(keys.every((k) => k.startsWith('roomofprey6.')));
  const { gs: back, vm, missing } = readRoP6Save(storage, { charCount: 4, kSize: 0x40 });
  assert.equal(missing, null);
  assert.equal(back.getSwitchEvent(47), 1);
  assert.deepEqual([...vm], [...vmBlob]);
  // Foreign envelope refuses by name and does not crash the caller.
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify({ format: 'roomofprey5.save/1' }));
  assert.throws(() => readRoP6Save(storage), /foreign/);
  storage.setItem(`${ROP6_SAVE_NS}save`, 'not json {{{');
  assert.throws(() => readRoP6Save(storage), /not JSON/);
  // Missing file -> { gs: null } without throwing.
  const fresh = memStorage();
  assert.equal(readRoP6Save(fresh).gs, null);
  // serializeRoP6Save/installRoP6Save is a pure pair (JSON round trip).
  const env = serializeRoP6Save(gs, vmBlob, 7);
  assert.equal(env.format, ROP6_SAVE_FORMAT);
  assert.equal(rop6SaveSlotView(env).vmFormat, ROP6_PLAY_POS_FORMAT);
  const s2 = installRoP6Save(JSON.parse(JSON.stringify(env)), { charCount: 4, kSize: 0x40 });
  assert.equal(s2.gs.getSwitchEvent(47), 1);
  assert.deepEqual([...s2.vm], [...vmBlob]);
});

// -- 6. lane ledger + network candidates ------------------------------------

test('twelve lanes: every row cites an address and a size or a "not a lane" reason', () => {
  // [p6-AJ] TWELVE rows: the Round-1 set (A/D/E/Opt/Agree/PopupTuto/K/
  // LastDSave/Challenge/Tutorial/Costume) + the PORT's Epi lane. The episode
  // NUMBER is native (K leg @0x1517ca copies [GS+6]), but the 2-bit STATE at
  // [GS+0x32550, 0x32938) is covered by NO copy leg of either file (every D/K/
  // challenge leg enumerated — see save.js ROP6_GS_EPI_STATE_OFF's block), so
  // the port carries it in the envelope, exactly as it carries the position
  // record. E is the dispatcher -- the report calls it out.
  const names = ROP6_LANES.map((r) => r.lane);
  assert.deepEqual([...names].sort(),
    ['A', 'Agree', 'Challenge', 'Costume', 'D', 'E', 'Epi', 'K', 'LastDSaveInfo',
      'Opt', 'PopupTuto', 'Tutorial'].sort());
  for (const row of ROP6_LANES) {
    assert.ok(/@0x[0-9a-f]{5,}/i.test(row.writer), `${row.lane} writer cites no address`);
    assert.ok(/@0x[0-9a-f]{5,}/i.test(row.reader), `${row.lane} reader cites no address`);
    assert.ok(row.size.length > 0, `${row.lane} needs a size`);
    if (row.dispatcher) continue;
    assert.equal(row.local, true, `${row.lane} must be local`);
  }
  // The dispatcher is NOT a payload lane (its file is null); the Epi lane is
  // the PORT envelope's, never a native file (file: null, port: true).
  assert.equal(ROP6_LANES.find((r) => r.lane === 'E').file, null);
  assert.equal(ROP6_LANES.find((r) => r.lane === 'Epi').file, null);
  assert.equal(ROP6_LANES.find((r) => r.lane === 'Epi').port, true);
  // The eight A-sub-slot lanes carry their slot index.
  const subLanes = ROP6_LANES.filter((r) => r.file === 'A' && typeof r.sub === 'number');
  assert.equal(subLanes.length, 8);
  assert.deepEqual([...subLanes.map((r) => r.sub)].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('network check: every candidate has a proven LOCAL writer', () => {
  // The p5 trap #3 shape: for each "looks server-fed" name, the local writer
  // was hunted first. This asserts the hunt produced a result -- it never
  // asserts "no network" (the engine has other networked classes).
  for (const row of ROP6_NETWORK_CANDIDATES) {
    assert.ok(row.verdict.length > 0);
    if (row.name.includes('ServerData::GetSwitchClearChapter')) continue; // removed
    assert.ok(/@0x[0-9a-f]{5,}/i.test(row.localWriter),
      `${row.name}: no local writer cited (trap #3 not cleared)`);
    assert.ok(/@0x[0-9a-f]{5,}/i.test(row.savedBy),
      `${row.name}: save path not cited`);
  }
});

// -- 7. xref-verified leg count ----------------------------------------------

test('the loop legs have the callers the report cites (xref counts)', () => {
  // SetSwitchEvent @0x150a09 has ONE caller: bl @0x14aa40 inside
  // GameScript::SetThreadFunc (the op195 handler). GetSwitchEvent @0x150a25 has
  // ONE: bl @0x148472 inside GameScript::CheckEvent+0x22. GameSwitch::SaveDData
  // @0x153ad5 has ONE caller: bl @0x19be1e inside GameUtilSave::SaveDData.
  // Each is verified in the report via the branch scanner (thumb, halfword).
  // Here we assert the model anchors to the same addresses the scanner reports.
  assert.equal(ROP6_GS_ADDR.setSwitchEvent, 0x150a09);
  assert.equal(ROP6_GS_ADDR.getSwitchEvent, 0x150a25);
  assert.equal(ROP6_GS_ADDR.saveDData, 0x153ad5);
  assert.equal(ROP6_GS_ADDR.loadDData, 0x154149);
  assert.equal(ROP6_GS_ADDR.pInstance, 0x9537e0);
});

// -- 4b. [p6-W] the COSTUME lane settles to the NATIVE layout (S-touch handoff) --

test('costume lane: header = charCount (not wear.length), 2 i32 words per character, fresh wear 0 / buy -1', () => {
  const gs = createRoP6GameSwitch({ charCount: 3 });
  assert.equal(gs.costume.wear.length, 6, 'i32[2*charCount] wear (GetCosData index a + 2i @0x151ede)');
  assert.equal(gs.costume.buy.length, 6, 'i32[2*charCount] buy');
  assert.ok(gs.costume.wear.every((v) => v === 0), 'fresh wear memset 0 @0x151e6a');
  assert.ok(gs.costume.buy.every((v) => v === -1), 'fresh buy memset 0xff = -1 @0x151e72');
  const bytes = saveRoP6AFile(gs);
  const off = rop6SfAOffset(gs, 7);
  const lane = bytes.subarray(off + 1, off + 1 + rop6ASubSize(gs, 'costume'));
  const dv = new DataView(lane.buffer, lane.byteOffset, lane.byteLength);
  assert.equal(dv.getInt32(0, true), 3, 'the header is charCount (SaveCosData bl GetCharCnt @0x151db0), NOT wear.length');
  assert.equal(lane.length, 4 + 16 * 3, 'GetUserCosDataSize @0x151e01: lsls #4 / adds #4');
  // BYTE-IDENTICAL to the screen lane's own encodeLane (costume.js claimed it IS
  // the native layout — settled from SaveCosData @0x151da8: the save now matches).
  const ui = createRoP6CostumeStore({ charCount: 3 });
  assert.deepEqual(Array.from(lane), Array.from(ui.encodeLane()), 'save.js lane == costume.js encodeLane, byte for byte');
  const back = createRoP6GameSwitch({ charCount: 3 });
  loadRoP6AFile(back, bytes);
  assert.deepEqual([...back.costume.wear], [...gs.costume.wear]);
  assert.deepEqual([...back.costume.buy], [...gs.costume.buy]);
  assert.deepEqual(ui.decodeLane(lane), { charCount: 3 });
});

test('costume lane: a store the native writer could not produce is refused by name, never resized', () => {
  const gs = createRoP6GameSwitch({ charCount: 2 });
  gs.costume.wear = new Int32Array(3); // odd — not 2*charCount
  assert.throws(() => rop6ASubSize(gs, 'costume'), /2\*charCount/);
  gs.costume.wear = new Int32Array(4);
  gs.costume.buy = new Int32Array(2); // lengths disagree
  assert.throws(() => saveRoP6AFile(gs), /not 2N\/2N/);
});

// -- 8. [p6-AJ] the epi lane: bytes, guards, bit order, persistence ----------

test('epi lane anchors: the IngameEvent/episode words pinned to real bytes', () => {
  // IngameEvent::ChangeMap @0x15f30c: `movs r4,#1; strb r4,[r0,#4]` — the
  // one-shot arm on [IngameEvent+4] (Singleton @0x9537e4), UNCONDITIONAL.
  assert.deepEqual([...BIN.subarray(toOff(0x15f30a), toOff(0x15f30a) + 4)], [0x01, 0x24, 0x04, 0x71]);
  // IngameEvent::ExitEvent @0x15f324: `strb r1,[r0,#4]` then @0x15f326 `bx lr`.
  assert.deepEqual([...BIN.subarray(toOff(0x15f324), toOff(0x15f324) + 4)], [0x01, 0x71, 0x70, 0x47]);
  // IngameEvent::Proc clears @0x165100: `movs r3,#0; strb r3,[r4,#4]` — one shot.
  assert.deepEqual([...BIN.subarray(toOff(0x165100), toOff(0x165100) + 4)], [0x00, 0x23, 0x23, 0x71]);
  // GameSwitch::SetCurEpisodeIdx @0x15079c: `strh r1,[r0,#6]; bx lr` — [GS+6].
  assert.deepEqual([...BIN.subarray(toOff(0x15079c), toOff(0x15079c) + 4)], [0xc1, 0x80, 0x70, 0x47]);
  // Fresh [GS+6] = -1: InitSaveCompareDGameData @0x1507a0 `mov.w r1,#-1` + tail b.w.
  assert.deepEqual([...BIN.subarray(toOff(0x1507a0), toOff(0x1507a0) + 6)], [0x4f, 0xf0, 0xff, 0x31, 0xff, 0xf7]);
  // The episode-word K leg: @0x1517ca `ldrsh r1,[r6,#6]` feeds Int32ToByte.
  assert.deepEqual([...BIN.subarray(toOff(0x1517ca), toOff(0x1517ca) + 4)], [0xb6, 0xf9, 0x06, 0x10]);
  // SetEpiState base: @0x152e8a `add.w r1,r5,#0x32000` + @0x152e90 `add.w r1,r1,#0x550`
  // -> GS+0x32550 EXACT, consumed by the FLSecureVal setter @0x150238 (@0x152e98 bl).
  assert.deepEqual([...BIN.subarray(toOff(0x152e8a), toOff(0x152e8a) + 4)], [0x05, 0xf5, 0x48, 0x31]);
  assert.equal(0x32000 + 0x550, ROP6_GS_EPI_STATE_OFF);
  // The guards, per access direction (trap #1 read with the branch legs):
  // GetEpiState @0x152c88 `cmp #0xc7; bhi -1` (UNSIGNED) @0x152c88-8c.
  assert.deepEqual([...BIN.subarray(toOff(0x152c88), toOff(0x152c88) + 4)], [0xc7, 0x29, 0x0a, 0x46]);
  assert.equal(BIN[toOff(0x152c8d)], 0xd8); // bhi (second halfword byte)
  // SetEpiState @0x152e70 `cmp #0xc7; bls` (SIGNED) — the footgun the port refuses for id < 0.
  assert.deepEqual([...BIN.subarray(toOff(0x152e70), toOff(0x152e70) + 2)], [0xc7, 0x29]);
  assert.equal(BIN[toOff(0x152e7b)], 0xd9); // bls (second halfword byte)
  // The 2-bit lane is MSB-FIRST: raw getter @0x150146 `rsb r0,r0,#3` + @0x15014a `lsls r0,#1`.
  assert.deepEqual([...BIN.subarray(toOff(0x150146), toOff(0x150146) + 6)], [0xc0, 0xf1, 0x03, 0x00, 0x40, 0x00]);
  // The challenge counter word: AddChallengeCnt @0x1511ba `add.w r3,r4,#0xc600` +
  // @0x1511c0 `add.w r3,#0x128` -> (id + 0xc728) << 2 + [r3,#4] = GS+0x31ca4 + 4*id,
  // and SaveChallengeData leg 2 copies 0x320 from GS+0x31ca4 (@0x150450 movw 0x1ca4).
  assert.deepEqual([...BIN.subarray(toOff(0x1511ba), toOff(0x1511ba) + 6)], [0x04, 0xf5, 0x46, 0x43, 0x0c, 0x99]);
  assert.equal(0xc600 + 0x128, 0xc728);
  assert.equal(4 * 0xc728 + 4, 0x31ca4);
  assert.deepEqual([...BIN.subarray(toOff(0x150450), toOff(0x150450) + 4)], [0x41, 0xf6, 0xa4, 0x41]); // movw r1,#0x1ca4
  assert.equal(ROP6_CHALLENGE_CNT_OFF + 4 * ROP6_CHALLENGE_CNT_WORDS, 0x33 + 0x320, 'the counter array IS leg 2, exactly 0x320 wide');
  // And the enumeration's near-miss: the ONLY copy touching the array's door is the
  // K lane's ONE byte at GS+0x3254f — @0x1517e8 movw #0x254f, @0x1517ec movt #3.
  assert.deepEqual([...BIN.subarray(toOff(0x1517e8), toOff(0x1517e8) + 8)], [0x42, 0xf2, 0x4f, 0x52, 0xc0, 0xf2, 0x03, 0x02]);
  assert.equal(0x32000 + 0x54f + 1, ROP6_GS_EPI_STATE_OFF, 'the state array starts EXACTLY one byte past the last copied byte');
});

test('epi lane behaviour: guards, MSB-first pairs, the answer==2 skip, refuses not crashes', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.epiNum, -1, 'fresh [GS+6] = -1 (@0x1507a0)');
  assert.equal(gs.getEpiState(0), 0);
  assert.equal(gs.getEpiState(-1), -1, 'UNSIGNED bhi @0x152c8c — negatives answer -1');
  assert.equal(gs.getEpiState(200), -1, 'id > 0xc7 @0x152c8c');
  // MSB-first: id 0 owns bits 7:6 of value byte 0, id 3 owns bits 1:0 (id>>2 = 20
  // entries apart, same as the 0x32550 + 20*(id>>2) + 0x10 addressing).
  assert.deepEqual(rop6EpiBitLoc(0), { byte: 0, mask: 0xc0 });
  assert.deepEqual(rop6EpiBitLoc(3), { byte: 0, mask: 0x03 });
  assert.deepEqual(rop6EpiBitLoc(4), { byte: 1, mask: 0xc0 });
  assert.equal(gs.setEpiState(0, 3, 0).written, true);
  assert.equal(gs.epiStates[0], 0xc0);
  assert.equal(gs.getEpiState(0), 3);
  assert.equal(gs.getEpiTab(1, 0), 1, 'PG6-03: clearing epi 0 (value === 3) marks epiTab(1, 0) = 1');
  assert.equal(gs.setEpiState(1, 2, 0).written, true);
  assert.equal(gs.getEpiState(1), 2, 'neighbour pair independent');
  assert.equal(gs.getEpiTab(1, 1), 0, 'opening epi 1 (value === 2) does not mark epiTab(1, 1)');
  // PG6-03 no-downgrade @T 0x1a3c70: old > 1 && value === 2 -> NO write regardless of _answer!
  const skipSameAns = gs.setEpiState(0, 2, 2);
  assert.equal(skipSameAns.written, false);
  assert.equal(skipSameAns.old, 3, 'the better state is reported and KEPT (answer=2)');
  const skipZeroAns = gs.setEpiState(0, 2, 0);
  assert.equal(skipZeroAns.written, false);
  assert.equal(skipZeroAns.old, 3, 'PG6-03: old=3 with value=2 and _answer=0 still keeps 3');
  // old > 1 with value === 3 still writes; SetEpiTab / GetEpiTab round-trip cleanly.
  assert.equal(gs.setEpiState(0, 3, 0).written, true);
  gs.setEpiTab(0, 3, 1);
  assert.equal(gs.getEpiTab(0, 3), 1);
  const epiTabCarry = rop6SaveSlotView(serializeRoP6Save(gs));
  assert.ok(typeof epiTabCarry.etab === 'string' && epiTabCarry.etab.length > 0, 'epiTab serializes in save K lane');
  const { gs: epiTabBack } = installRoP6Save(JSON.stringify(serializeRoP6Save(gs)));
  assert.equal(epiTabBack.getEpiTab(0, 3), 1, 'epiTab(0, 3) bit persists in save K lane');
  assert.equal(epiTabBack.getEpiTab(1, 0), 1, 'epiTab(1, 0) bit persists in save K lane');
  // Negative ids refuse BY NAME (the signed bls would index 20 bytes low).
  assert.match(gs.setEpiState(-1, 3, 0).refused, /0x152e7a/);
  assert.match(gs.setEpiState(5, 9, 0).refused, /2-bit/);
  // The challenge counter rides gs.challenge (A-leg 2), i32 LE at 0x33 + 4*id.
  assert.equal(gs.addChallengeCnt(7, 1).next, 1);
  assert.equal(gs.addChallengeCnt(7, 4).next, 5);
  const dv = new DataView(gs.challenge.buffer, gs.challenge.byteOffset, gs.challenge.byteLength);
  assert.equal(dv.getInt32(rop6ChallengeCntOff(7), true), 5);
  assert.match(gs.addChallengeCnt(200, 1).refused ?? gs.addChallengeCnt(-1, 1).refused, /rop6-challenge-cnt-id-/);
});

test('epi envelope: round-trips through the save key; foreign/absent epi never corrupts', () => {
  const gs = createRoP6GameSwitch({ charCount: 1 });
  gs.setCurEpisodeIdx(3);
  gs.setEpiState(2, 3, 0);
  gs.setSwitchEvent(47, 1);
  gs.addChallengeCnt(9, 1);
  // [P6-C09] the v1 projection: this test edits `epi` and expects the D to still
  // load, so it drives a v1 envelope (which migrates at read time).
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array([1, 2, 3]), 1234));
  assert.equal(env.epi.n, 3);
  assert.equal(env.epi.s.length, 68, '50 bytes base64');
  const { gs: back, vm } = installRoP6Save(JSON.stringify(env));
  assert.equal(back.epiNum, 3);
  assert.equal(back.getEpiState(2), 3);
  assert.equal(back.getSwitchEvent(47), 1);
  assert.equal(new DataView(back.challenge.buffer, back.challenge.byteOffset, back.challenge.byteLength).getInt32(rop6ChallengeCntOff(9), true), 1);
  assert.deepEqual([...vm], [1, 2, 3]);
  // An envelope WITHOUT the epi field (pre-p6-AJ save data) restores fresh.
  const legacy = { ...env };
  delete legacy.epi;
  const back2 = installRoP6Save(JSON.stringify(legacy)).gs;
  assert.equal(back2.epiNum, -1);
  assert.equal(back2.getEpiState(2), 0);
  assert.equal(back2.getSwitchEvent(47), 1, 'the native lanes still load');
  // A malformed epi blob (wrong length) is ignored, never a throw, never a partial write.
  const broken = { ...env, epi: { n: 'x', s: 'AAAA' } };
  const back3 = installRoP6Save(JSON.stringify(broken)).gs;
  assert.equal(back3.epiNum, -1);
  assert.equal(back3.getEpiState(2), 0);
  // And the localStorage envelope end to end.
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  writeRoP6Save(storage, gs, new Uint8Array([7]), 5);
  const read = readRoP6Save(storage);
  assert.equal(read.gs.epiNum, 3);
  assert.equal(read.gs.getEpiState(2), 3);
});

test('big-goal lane: GetBigGoalIdxByEpiNum @0x1507d8 guards UNSIGNED and InitCurBigGoal @0x152880 clears all six legs (incl. the 0xc8 tail the salvage missed)', () => {
  assert.equal(ROP6_GS_BIGGOAL_OFF, 0xc, 'i32[200] at GS+0xc (ldr [r0,#0xc] @0x1507e4)');
  assert.equal(ROP6_BIGGOAL_WORDS, 200, 'guard #0xc7 @0x1507da');
  const gs = createRoP6GameSwitch({ charCount: 0 });
  assert.equal(gs.getBigGoalIdxByEpiNum(0), 0, 'fresh = bss zero (the K lane persists it)');
  assert.equal(gs.getBigGoalIdxByEpiNum(-1), -1, 'the itet-else leg answers -1 for negatives (@0x1507e0)');
  assert.equal(gs.getBigGoalIdxByEpiNum(200), -1, '...and past 0xc7 (the cmp is UNSIGNED ls @0x1507da)');
  assert.equal(gs.getBigGoalIdxByEpiNum(199), 0, 'in-band edge reads');
  // poison every cleared region, then run the enable leg with [GS+6] = 5.
  gs.epiNum = 5;
  gs.bigGoal[5] = 41;
  gs.block1a1a.fill(7);
  gs.block1ab1.fill(7);
  gs.block1952.fill(7);
  gs.tailBlock.fill(7);
  const done = gs.initCurBigGoal(true);
  assert.deepEqual(done, { cleared: true, epi: 5 });
  assert.ok(gs.block1a1a.every((v) => v === 0), 'memset GS+0x31a1a,0,0x97 @0x152886-@0x152894');
  assert.ok(gs.block1ab1.every((v) => v === 0), 'memset GS+0x31ab1,0,0x4c @0x152898-@0x1528a6');
  assert.equal(gs.tailSlot, -1, 'strh -1 @GS+0x31afe @0x1528ba');
  assert.ok(gs.tailBlock.every((v) => v === 0xff), 'memset GS+0x31b00,0xff,0xe @0x1528bc-@0x1528d2');
  assert.ok(gs.block1952.every((v) => v === 0xff), 'memset GS+0x31952,0xff,0xc8 — the TAIL leg @0x1528d6-@0x1528e8 (veneer @0x502cb0 -> memset @0x10e1b8)');
  assert.equal(gs.bigGoal[5], -1, 'str -1,[GS+0xc + 4*epi] @0x1528d0');
  assert.equal(gs.getBigGoalIdxByEpiNum(5), -1, '...visible through the reader');
  // the enable-0 leg skips the two zero-clears but runs the rest (cbz @0x152884).
  gs.block1a1a.fill(7);
  gs.block1ab1.fill(7);
  gs.block1952.fill(7);
  gs.epiNum = 6;
  gs.bigGoal[6] = 9;
  gs.initCurBigGoal(false);
  assert.ok(gs.block1a1a.every((v) => v === 7), 'enable 0: the 0x97 clear is skipped');
  assert.ok(gs.block1ab1.every((v) => v === 7), 'enable 0: the 0x4c clear is skipped');
  assert.ok(gs.block1952.every((v) => v === 0xff), 'enable 0: the tail clear still runs (unconditional)');
  assert.equal(gs.bigGoal[6], -1);
  // the footgun: [GS+6] = -1 would index four bytes BELOW the array
  // (@0x1528cc add.lsl#2) — refused BY NAME, never a corrupt write; the
  // clears still ran (the native sequence has no early return).
  gs.epiNum = -1;
  gs.block1952.fill(7);
  const bad = gs.initCurBigGoal(true);
  assert.equal(bad.cleared, true);
  assert.match(String(bad.refused), /rop6-initcurbigoal-epi--1/);
  assert.ok(gs.block1952.every((v) => v === 0xff), 'the tail clear ran before the refusal');
});

// -- 8. [p6-AS] the goal 2-bit pools + SetGoalState (H-AX2/H-AU2) --------------

test('goal pool anchors: the op220/op223 call sites, the 2-bit math, the K leg (pinned bytes)', () => {
  // op220's case @0x14a702: idx = s16@8 (`ldrsh r1,[sp,#0x68]` @0x14a714),
  // state 1 (`movs r2,#1` @0x14a718), `bl SetGoalState @0x152d00` @0x14a720.
  // op223's case @0x14a63a: same fetch @0x14a64c, state 2 (`movs r2,#2`
  // @0x14a652), `bl SetGoalState` @0x14a658.
  assert.deepEqual([...BIN.subarray(toOff(0x14a718), toOff(0x14a718) + 2)], [0x01, 0x22], 'op220 state 1');
  assert.deepEqual([...BIN.subarray(toOff(0x14a720), toOff(0x14a720) + 4)], [0x08, 0xf0, 0xee, 0xfa], 'op220 bl SetGoalState');
  assert.deepEqual([...BIN.subarray(toOff(0x14a652), toOff(0x14a652) + 2)], [0x02, 0x22], 'op223 state 2');
  assert.deepEqual([...BIN.subarray(toOff(0x14a658), toOff(0x14a658) + 4)], [0x08, 0xf0, 0x52, 0xfb], 'op223 bl SetGoalState');
  assert.deepEqual([...BIN.subarray(toOff(0x14a64c), toOff(0x14a64c) + 2)], [0xbd, 0xf9], 'idx = ldrsh [sp,#0x68] (SIGNED)');
  // SetGoalState @0x152d00's lane calls: Set2BitSwitch @0x152d3c,
  // GetClearGoalState @0x152d76, SetClearGoalState @0x152d94, InitCurBigGoal
  // @0x152dea (the state-2/type-0 leg).
  assert.deepEqual([...BIN.subarray(toOff(0x152d3c), toOff(0x152d3c) + 4)], [0xfd, 0xf7, 0x0c, 0xfa], 'bl Set2BitSwitch @0x150158');
  assert.deepEqual([...BIN.subarray(toOff(0x152d76), toOff(0x152d76) + 4)], [0xff, 0xf7, 0x6f, 0xfb], 'bl GetClearGoalState @0x152458');
  assert.deepEqual([...BIN.subarray(toOff(0x152d94), toOff(0x152d94) + 4)], [0xff, 0xf7, 0x42, 0xfb], 'bl SetClearGoalState @0x15241c');
  assert.deepEqual([...BIN.subarray(toOff(0x152dea), toOff(0x152dea) + 4)], [0xff, 0xf7, 0x49, 0xfd], 'bl InitCurBigGoal @0x152880');
  // the state-1/type-0 stores: strh idx,[GS+0x31afe] @0x152e1c and THE
  // positive writer str idx,[GS+0xc+4*epi] @0x152e26.
  assert.deepEqual([...BIN.subarray(toOff(0x152e1c), toOff(0x152e1c) + 2)], [0xec, 0x52], 'strh r4,[r5,r3]');
  assert.deepEqual([...BIN.subarray(toOff(0x152e26), toOff(0x152e26) + 2)], [0xdc, 0x60], 'str r4,[r3,#0xc]');
  // Get2BitSwitch @0x15012c's MSB-first shift: `rsb.w r0,r0,#3` @0x150146
  // then `lsls r0,r0,#1` @0x15014a — shift = (3-pair)*2.
  assert.deepEqual([...BIN.subarray(toOff(0x150146), toOff(0x150146) + 4)], [0xc0, 0xf1, 0x03, 0x00], 'rsb.w r0,r0,#3');
  assert.deepEqual([...BIN.subarray(toOff(0x15014a), toOff(0x15014a) + 2)], [0x40, 0x00], 'lsls r0,r0,#1');
  // the K lane pins.
  assert.equal(ROP6_GS_GOALSTATE_OFF, 0x31374);
  assert.equal(ROP6_GS_CLEARGOAL_OFF, 0x31663);
  assert.equal(ROP6_GOAL_ROWS, 278);
  assert.equal(ROP6_GOAL_POOL_BYTES, 70);
  // SaveKData's `0x2ef@GS+0x31663` leg: `movw r1,#0x1663; movt r1,#3`
  // @0x151836-40, `movw r2,#0x2ef` @0x151844.
  assert.deepEqual([...BIN.subarray(toOff(0x151836), toOff(0x151836) + 8)],
    [0x41, 0xf2, 0x63, 0x61, 0xc0, 0xf2, 0x03, 0x01], 'K leg base GS+0x31663');
  assert.deepEqual([...BIN.subarray(toOff(0x151844), toOff(0x151844) + 4)],
    [0x40, 0xf2, 0xef, 0x22], 'K leg size 0x2ef');
});

test('goal 2-bit pools: MSB-first geometry, pair isolation, the guards', () => {
  // geometry: byte = id>>2, shift = (3-pair)*2 (the @0x150146-4a pair).
  assert.deepEqual(rop6Goal2BitLoc(0), { byte: 0, shift: 6 });
  assert.deepEqual(rop6Goal2BitLoc(3), { byte: 0, shift: 0 });
  assert.deepEqual(rop6Goal2BitLoc(4), { byte: 1, shift: 6 });
  assert.deepEqual(rop6Goal2BitLoc(277), { byte: 69, shift: 4 });
  assert.throws(() => rop6Goal2BitLoc(-1), /rop6-goal-id-oob/);
  assert.throws(() => rop6Goal2BitLoc(278), /rop6-goal-id-oob/);
  // pair isolation inside one byte: ids 0..3 share byte 0 as 0bVVVVVVVV.
  const pool = new Uint8Array(ROP6_GOAL_POOL_BYTES);
  rop6Goal2BitWrite(pool, 0, 1);
  rop6Goal2BitWrite(pool, 1, 2);
  rop6Goal2BitWrite(pool, 2, 3);
  rop6Goal2BitWrite(pool, 3, 1);
  assert.equal(pool[0], 0x6d, '01 10 11 01');
  assert.equal(pool[1], 0);
  rop6Goal2BitWrite(pool, 1, 0);
  assert.equal(pool[0], 0x4d, 'clearing id 1 keeps its neighbors');
  for (const id of [0, 1, 2, 3]) assert.equal(rop6Goal2BitRead(pool, id), [1, 0, 3, 1][id]);
  assert.equal(rop6Goal2BitRead(pool, 277), 0);
  // the getter guards (GetGoalState @0x1523e8/@0x1523fa, GetClearGoalState
  // @0x152460/@0x152472): idx<0 / >=278 -> -1, never a throw.
  const gs = createRoP6GameSwitch({});
  for (const bad of [-1, -300, 278, 999, NaN, 1.5, 'x', null]) {
    assert.equal(gs.getGoalState(bad), -1, `getGoalState(${String(bad)})`);
    assert.equal(gs.getClearGoalState(bad), -1, `getClearGoalState(${String(bad)})`);
  }
  assert.equal(gs.getGoalState(0), 0, 'fresh reads 0 (bss)');
  assert.equal(gs.getClearGoalState(277), 0);
  // the setter guards are SILENT no-ops (SetClearGoalState @0x152426-3a).
  assert.equal(gs.setClearGoalState(-1, 2), false);
  assert.equal(gs.setClearGoalState(278, 2), false);
  assert.ok(gs.clearGoals.every((v) => v === 0), 'no write landed');
  assert.equal(gs.setClearGoalState(101, 2), true);
  assert.equal(gs.getClearGoalState(101), 2);
});

test('SetGoalState: the type-0 state-1 leg (Init gate, strh, THE str, the latch)', () => {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 1;
  const legs = gs.setGoalState(101, 1, 0);
  assert.equal(legs.skipped, null);
  assert.equal(legs.goalBit, true, 'Set2BitSwitch(GS+0x31374) @0x152d3c');
  assert.equal(gs.getGoalState(101), 1);
  assert.equal(legs.init, true, '[GS+0x31afe]=-1 (fresh) != 101 -> InitCurBigGoal @0x152e0c');
  assert.equal(legs.slot, 101, 'strh @0x152e1c');
  assert.equal(gs.tailSlot, 101);
  assert.deepEqual(legs.bigGoal, { epi: 1, idx: 101 }, 'str @0x152e26');
  assert.equal(gs.bigGoal[1], 101);
  assert.deepEqual(legs.clear, { from: 0, to: 1 }, 'the latch @0x152d94');
  assert.equal(gs.getClearGoalState(101), 1);
  // the flag-0 gate: same state twice is a TOTAL no-op (@0x152dcc-2d8).
  gs.bigGoal[1] = 77;
  const again = gs.setGoalState(101, 1, 0);
  assert.equal(again.skipped, 'same');
  assert.equal(gs.bigGoal[1], 77, 'nothing re-ran');
  assert.equal(gs.getClearGoalState(101), 1);
  // the Init-skip: [GS+0x31afe]==idx skips InitCurBigGoal (@0x152e08 beq)
  // but the strh/str still run.
  const gs2 = createRoP6GameSwitch({});
  gs2.epiNum = 0;
  gs2.tailSlot = 41;
  const sk = gs2.setGoalState(41, 1, 0);
  assert.equal(sk.init, false);
  assert.equal(gs2.bigGoal[0], 41);
  assert.equal(gs2.tailSlot, 41);
});

test('SetGoalState: the epi<0 footgun refuses named, the other legs still run', () => {
  const gs = createRoP6GameSwitch({}); // epiNum fresh -1
  const legs = gs.setGoalState(41, 1, 0);
  assert.match(String(legs.bigGoal.refused), /rop6-setgoalstate-epi--1/);
  assert.equal(gs.bigGoal[0], 0, 'no corrupt write below the array');
  assert.equal(legs.slot, 41, 'strh @0x152e1c still ran (no early return)');
  assert.deepEqual(legs.clear, { from: 0, to: 1 }, 'the clear tail still ran');
  assert.equal(gs.getGoalState(41), 1, 'the 2-bit write still ran');
});

test('SetGoalState: state 2 on type-0 clears to -1 and latches 2; the latch never downgrades', () => {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 1;
  gs.setGoalState(101, 1, 0);
  assert.equal(gs.bigGoal[1], 101);
  const done = gs.setGoalState(101, 2, 0);
  assert.equal(done.init, true, 'InitCurBigGoal @0x152dea');
  assert.deepEqual(done.bigGoal, { epi: 1, idx: -1 }, 'str -1 @0x1528d0');
  assert.equal(gs.bigGoal[1], -1);
  assert.equal(gs.tailSlot, -1, 'strh -1 @0x1528ba');
  assert.deepEqual(done.clear, { from: 1, to: 2 });
  assert.equal(gs.getClearGoalState(101), 2);
  // op220 AFTER op223: the flag-0 gate passes (goal-state 2 != 1), the
  // pointer re-arms (native-faithful — only the CLEAR latches)...
  const re = gs.setGoalState(101, 1, 0);
  assert.equal(re.skipped, null);
  assert.equal(gs.bigGoal[1], 101, 'the str re-armed the pointer');
  assert.deepEqual(re.clear, { kept: 2, why: 'frozen' }, 'cur>1 keeps @0x152d86-88');
  assert.equal(gs.getClearGoalState(101), 2, 'the latch never downgrades');
});

test('SetGoalState: type-1 rows latch the clear pool and touch NOTHING else', () => {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0;
  const arm = gs.setGoalState(7, 1, 1);
  assert.equal(arm.init, false);
  assert.equal(arm.slot, null);
  assert.equal(arm.bigGoal, null, 'no str (the type-1 legs append small/hint pools only — H-CD1 Anchor B @0x152e52/@0x152e5a)');
  assert.deepEqual(arm.clear, { from: 0, to: 1 });
  assert.equal(gs.bigGoal[0], 0);
  assert.equal(gs.tailSlot, -1, 'fresh -1 (strh @0x1528ba on the fresh-boot InitCurBigGoal(true) @0x1535a0); the type-1 legs never touch the slot');
  const done = gs.setGoalState(7, 2, 1);
  assert.deepEqual(done.clear, { from: 1, to: 2 });
  assert.equal(gs.bigGoal[0], 0);
  assert.equal(gs.tailSlot, -1);
  // unknown type (host without tables): the joined tail still runs.
  const gs2 = createRoP6GameSwitch({});
  const unk = gs2.setGoalState(7, 1, null);
  assert.equal(unk.goalBit, true);
  assert.deepEqual(unk.clear, { from: 0, to: 1 });
  // oob idx: silent no-op out (@0x152d0e-22).
  const oob = gs2.setGoalState(278, 1, 0);
  assert.equal(oob.skipped, 'oob');
  assert.equal(gs2.getGoalState(277), 0);
});

test('save round trip: the clear pool persists via cg, the goal-state pool via the D leg', () => {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 1;
  gs.setGoalState(101, 2, 0);
  gs.setGoalState(7, 1, 1);
  assert.equal(rop6ClearGoalsDirty(gs), true);
  const env = serializeRoP6Save(gs, new Uint8Array([9]), 5);
  assert.equal(typeof env.cg, 'string', 'the dirty pool rides `cg`');
  assert.equal(env.cg.length, 96, '70 bytes base64');
  const back = installRoP6Save(JSON.stringify(env)).gs;
  assert.equal(back.getClearGoalState(101), 2);
  assert.equal(back.getClearGoalState(7), 1);
  assert.equal(back.bigGoal[1], -1, 'the bg carry still works');
  assert.equal(back.getGoalState(101), 2, 'the @0x31374 pool rides the D 0x2ef leg (SaveDData @0x153be2 — gate AV1l DEFECT 1)');
  assert.equal(back.getGoalState(7), 1);
  // a legacy envelope without `cg` restores fresh zeros, never a throw.
  const legacy = { ...env };
  delete legacy.cg;
  const back2 = installRoP6Save(JSON.stringify(legacy)).gs;
  assert.equal(back2.getClearGoalState(101), 0);
  // a malformed `cg` (wrong length) is ignored, never partial.
  const broken = { ...env, cg: 'AAAA' };
  assert.equal(installRoP6Save(JSON.stringify(broken)).gs.getClearGoalState(101), 0);
  // fresh stays clean: no `cg` until a latch lands.
  const fresh = createRoP6GameSwitch({});
  assert.equal(rop6ClearGoalsDirty(fresh), false);
  assert.equal('cg' in serializeRoP6Save(fresh, new Uint8Array([9]), 5), false);
});

// ---------------------------------------------------------------------------
// [p6-AS step 6] the surface-wave pools (H-CB1/H-CC2/H-CD1/H-CE4)
// ---------------------------------------------------------------------------

test('H-CB1: the summary bit pool @GS+0x32966 is MSB-first, first-only, maxEpi-raising', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(ROP6_SUMMARY_POOL_BITS, 504);
  assert.equal(gs.getSwitchSummary(5), 0, 'fresh zeros');
  assert.equal(gs.summaryMaxEpi, 0);
  assert.equal(gs.setSwitchSummary(5), 1, 'a fresh set returns the bit (native void; the port returns the bit)');
  assert.equal(gs.getSwitchSummary(5), 1);
  assert.equal(gs.summaryMaxEpi, 0, 'no SET_18 adapter = no maxEpi (synthetic sessions only)');
  assert.equal(gs.summaryBits[0], 0x04, 'MSB-first: bit 5 of byte 0 = 1<<(7-5)');
  assert.equal(gs.setSwitchSummary(504), 0, 'OOR (>=504) refuses');
  // With the host SET_18 adapter: the sheet count guards (@0x1526dc bls)
  // and the max-episode word raises to the ROW's s16 epi (lsl#4 + ldrsh
  // @0x152752-58 -> SetMaxEpisodeIdxForSummary @0x1507b4 — re-read this
  // round; the hunk's idx+1 was a simplification, the row epi is the bytes).
  const rows = new Uint8Array(222 * 16);
  new DataView(rows.buffer, 5 * 16, 2).setInt16(0, 3, true);
  new DataView(rows.buffer, 7 * 16, 2).setInt16(0, 9, true);
  const set18 = { count: 222, rows };
  gs.setSwitchSummary(7, set18);
  assert.equal(gs.summaryMaxEpi, 9, 'row 7 epi 9 raises the ceiling');
  gs.setSwitchSummary(5, set18);
  assert.equal(gs.summaryMaxEpi, 9, 'max() only — row 5 epi 3 never lowers it');
  assert.equal(gs.setSwitchSummary(222, set18), 0, 'the sheet count guards');
  assert.equal(gs.getSwitchSummary(5), 1, 'first-only: a set bit is never cleared (@0x152738-3a skips set bits)');
});

test('H-CE4: the fresh option payload is [1,1,0,1,50,60,100,0,0]', () => {
  // SetOptDefVal(-1) (vib 1 + fullview 1 + 50/60/100 via the -1 dispatch
  // @0x1531e6-1fa) + [GS+0x329db]=1 + rateGate 0 + spans 0 (@0x153284-8c),
  // read in the SaveOption @0x152f1d store order.
  const gs = createRoP6GameSwitch({});
  assert.deepEqual([...gs.option], [1, 1, 0, 1, 50, 60, 100, 0, 0]);
});

test('H-CC2: the Extra pools @GS+0x31c0a+51*kind are 2-bit MSB-first with sheet guards', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(ROP6_EXTRA_GS_OFF, 0x31c0a);
  assert.equal(ROP6_EXTRA_POOL_BITS, 204);
  assert.equal(gs.getSwitchExtra(1, 3), 0, 'kind 1 fresh zeros');
  assert.equal(gs.setSwitchExtra(1, 3, 1, [103, 30, 30]), true, 'the write lands');
  assert.equal(gs.getSwitchExtra(1, 3), 1, 'set bit reads back (@0x150b0c/@0x150b0e)');
  assert.equal(gs.setSwitchExtra(1, 3, 1, [103, 30, 30]), false, 'value-1 re-set is first-only (@0x15143a-52 skip leg)');
  assert.equal(gs.setSwitchExtra(1, 3, 2, [103, 30, 30]), true, 'the release write v=2 always lands');
  assert.equal(gs.getSwitchExtra(1, 3), 2);
  assert.equal(gs.setSwitchExtra(1, 200, 1, [103, 30, 30]), false, 'idx >= sheet count refuses (@0x1513f6-410)');
  assert.equal(gs.setSwitchExtra(3, 0, 1, null), false, 'kind > 2 refuses (the @0x151410 bls-fail — H-BE4)');
  assert.equal(gs.getSwitchExtra(1, 200, [103, 30, 30]), -1, 'the read guards the same way');
  // The InitChallenge newread seed (InitChallenge @0x151032): newread =
  // SET_19 s8 row+0x14 (25 ones shipped) — the host adapter carries the
  // sheet; fresh-save only (boot calls once at creation, never on resume).
  const ones = new Set([0, 5, 98]);
  assert.equal(gs.seedChallengeNewread({ count: 99, s8at: (r) => (ones.has(r) ? 1 : 0) }), 3);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 0), 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 98), 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 1), 0);
  assert.equal(gs.setChallengeNewread(0, 2), true, 'the release write (@0x150f78) lands');
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 0), 2);
  assert.equal(gs.seedChallengeNewread(null), 0, 'null adapter = no-op, never a throw');
});

test('m2-p6: SetSwitchExtra first-acquisition bumps counters 21/23 (+9 on kind 0), never on repeats or the v=2 release', () => {
  const counters = (gs) => [gs.getChallengeCounter(21), gs.getChallengeCounter(23), gs.getChallengeCounter(9)];
  const g0 = createRoP6GameSwitch({});
  assert.equal(g0.setSwitchExtra(0, 5, 1, [103, 30, 30]), true);
  assert.deepEqual(counters(g0), [1, 1, 1], 'kind 0 first write bumps 9+21+23 (@T 0x1a220c-2e)');
  assert.equal(g0.setSwitchExtra(0, 5, 1, [103, 30, 30]), false, 'value-1 re-set skips');
  assert.deepEqual(counters(g0), [1, 1, 1], 'the skipped re-set does not re-bump');
  assert.equal(g0.setSwitchExtra(0, 6, 1, [103, 30, 30]), true);
  assert.deepEqual(counters(g0), [2, 2, 2], 'a different id is a new first acquisition');
  const g1 = createRoP6GameSwitch({});
  g1.setSwitchExtra(1, 7, 1, [103, 30, 30]);
  assert.deepEqual(counters(g1), [1, 1, 0], 'kind 1 bumps 21+23 only');
  const g2 = createRoP6GameSwitch({});
  g2.setSwitchExtra(2, 9, 2, [103, 30, 30]);
  assert.deepEqual(counters(g2), [1, 1, 0], 'kind 2 first write (v=2) bumps 21+23');
  g2.setSwitchExtra(2, 9, 2, [103, 30, 30]);
  assert.deepEqual(counters(g2), [1, 1, 0], 'cur==2 is not a first acquisition: no bump');
});

test('m2-p6: ReturnScriptCosData clears both buy slots to -1 (wear untouched), OOB is silent', () => {
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setCosData(1, 0, 111, 1); gs.setCosData(1, 1, 222, 1);
  gs.setCosData(1, 0, 7, 0); gs.setCosData(1, 1, 8, 0);
  assert.equal(gs.returnScriptCosData(1), true);
  assert.deepEqual([gs.getRealCosDataForNetwork(1, 0, 1), gs.getRealCosDataForNetwork(1, 1, 1)], [-1, -1], 'buy cleared (@T 0x1a2f1e/@T 0x1a2f2e)');
  assert.deepEqual([gs.getRealCosDataForNetwork(1, 0, 0), gs.getRealCosDataForNetwork(1, 1, 0)], [7, 8], 'wear untouched');
  assert.equal(gs.getCosData(1, 0, 2), 0, 'third=2 returns 0 (@T 0x1a2cae)');
  assert.equal(gs.getRealCosDataForNetwork(1, 0, 2), 0, 'third=2 returns 0 (@T 0x1a2cf2)');
  assert.equal(gs.returnScriptCosData(9), false, 'OOB char: both SetCosData legs no-op');
  assert.equal(gs.returnScriptCosData(-1), false);
});

test('m4.5-p6: NumericOperate compound bitwise ops 34 (&) and 35 (|) match ARM32', () => {
  assert.equal(rop6NumericOperate(34, -1, 44377), 44377);
  assert.equal(rop6NumericOperate(35, 0b1100, 0b1010), 0b1110);
});

test('m4.5-p6: setChallengeGrade masks grade & 3 and setCheckPoint(0) arms ms=0', () => {
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  assert.equal(gs.setChallengeGrade(5, 5), true);
  assert.equal(gs.getChallengeGrade(5), 1);
  const t = createRoP6EventTimer({ patchMode: 'strict-original' });
  assert.deepEqual(t.setCheckPoint(0, 704), { armed: true, ms: 0, script: 704 });
  assert.deepEqual(t.checkpoint(), { ms: 0, script: 704, armed: true });
});

test('m2-p6: ShowGoal pool — 278-id guard, SetGoalState state-1 sets the bit, InitNonSave clears it', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.getShowGoal(5), 0, 'fresh pool reads 0');
  assert.equal(gs.setShowGoal(5), true);
  assert.equal(gs.getShowGoal(5), 1);
  assert.equal(gs.getShowGoal(277), 0);
  assert.equal(gs.getShowGoal(278), -1, 'idx >= GetXlsCount(0x10) -> -1 (@T 0x1a33ea)');
  assert.equal(gs.getShowGoal(-1), -1);
  assert.equal(gs.setShowGoal(278), false, 'OOB set is a silent no-op (@T 0x1a33b2)');
  assert.equal(gs.setShowGoal(5, 0), true, 'the port val leg clears (native sets 1 only)');
  assert.equal(gs.getShowGoal(5), 0);
  gs.epiNum = 1;
  const legs = gs.setGoalState(101, 1, 0);
  assert.equal(legs.showGoal, true, 'the state-1 type-0 leg calls SetShowGoal(idx) @0x152e28');
  assert.equal(gs.getShowGoal(101), 1);
  gs.initNonSaveGameData();
  assert.equal(gs.getShowGoal(101), 0, 'InitNonSaveGameData memsets GS+0x31200 @T 0x1a440c');
});

test('m2-p6: object switches — motion (span2 4-bit) / door (span1 2-bit) / on+show bits (span0), SetCurMap find-or-create, D persistence', () => {
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  assert.equal(gs.getSwitchObjMotion(7), 0, 'no current record: getter answers 0 (native cbz leg)');
  assert.equal(gs.getSwitchObjDoorOpen(7), 0);
  assert.equal(gs.mapRecords.length, 0, 'getters never mint a record');
  assert.equal(gs.setSwitchObjMotion(7, 9), true, 'first write materialises the default record');
  assert.equal(gs.getSwitchObjMotion(7), 9);
  assert.equal(gs.mapRecords.length, 1);
  assert.equal(gs.setSwitchObjMotion(7, 15), true);
  assert.equal(gs.getSwitchObjMotion(7), 15, 'top nibble round-trips (@T 0x1a0e10 ident0)');
  assert.equal(gs.setSwitchObjMotion(0, 3), true);
  assert.equal(gs.getSwitchObjMotion(0), 3, 'uids are independent bytes');
  assert.equal(gs.setSwitchObjDoorOpen(12, 3), true);
  assert.equal(gs.getSwitchObjDoorOpen(12), 3, 'door ident0 top pair (@T 0x1a0e68)');
  assert.equal(gs.setSwitchObjMotion(100, 1), false, 'uid > 99 refuses (port span guard; native would overrun)');
  assert.equal(gs.getSwitchObjMotion(100), 0);
  assert.equal(gs.setSwitchObjMotion(-1, 1), false);
  // OnAndMotion: flag sets show bit0 first, motion lands, bit2 = on (==1 only).
  assert.equal(gs.setSwitchObjOnAndMotion(7, 4, 1, 0), true);
  assert.deepEqual([gs.getSwitchObjMotion(7), gs.getObjOnBit(7), gs.getObjShowBit(7)], [4, 1, 0], 'flag 0: motion+on, show untouched');
  assert.equal(gs.setSwitchObjOnAndMotion(7, 6, 0, 1), true);
  assert.deepEqual([gs.getSwitchObjMotion(7), gs.getObjOnBit(7), gs.getObjShowBit(7)], [6, 0, 1], 'flag 1: show set, on cleared (val!=1)');
  assert.equal(gs.setObjShowBit(7, 0), true);
  assert.equal(gs.getObjShowBit(7), 0, 'op123 inline leg clears bit0 (@T 0x19b83c)');
  // SetCurMap: per-map records are isolated; re-selecting finds the same one.
  const rec5 = gs.setCurMap(5);
  assert.equal(rec5.id, 5);
  assert.equal(gs.getSwitchObjMotion(7), 0, 'a fresh map record starts at 0');
  gs.setSwitchObjMotion(7, 11);
  gs.setCurMap(-1);
  assert.equal(gs.getSwitchObjMotion(7), 6, 'back on the default record, its motion survived');
  gs.setCurMap(5);
  assert.equal(gs.getSwitchObjMotion(7), 11);
  assert.equal(gs.mapRecords.length, 2, 'find-or-create pushed exactly one record per map');
  // D persistence: spans ride the 609-byte saved record; load re-points cur
  // by the pre-load current id on the same store.
  const bytes = saveRoP6DData(gs);
  const gs2 = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  loadRoP6DData(gs2, bytes);
  assert.equal(gs2.mapRecords.length, 2);
  assert.equal(gs2.curMapRecord, null, 'a fresh store has no current record after load (SetCurMap re-wires it)');
  gs2.setCurMap(5);
  assert.equal(gs2.getSwitchObjMotion(7), 11, 'span2 bytes survived the D round trip');
  gs2.setSwitchObjDoorOpen(3, 2);
  const bytes2 = saveRoP6DData(gs2);
  loadRoP6DData(gs2, bytes2);
  assert.equal(gs2.getSwitchObjDoorOpen(3), 2, 'same-store load keeps cur by id');
  // Init legs release the vector and the current pointer together.
  gs2.initNonSaveGameData();
  assert.deepEqual(gs2.mapRecords, []);
  assert.equal(gs2.curMapRecord, null);
  assert.equal(gs2.getSwitchObjMotion(7), 0);
});

test('H-CD1: the mission slots are typed (s16[7] small / 2-bit states / MSB new bits / s16[100] hints)', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(ROP6_MISSION_HINT_ID_WORDS, 100);
  assert.equal(ROP6_MISSION_SMALL_WORDS, 7);
  // Fresh = the InitCurBigGoal(true) memsets (@0x1528bc-@0x1528d2 + the
  // enable-leg zeros @0x152886-@0x1528a6).
  assert.equal(gs.smallGoalSlots().length, 7);
  assert.equal(gs.smallGoalSlots().every((v) => v === -1), true, 'tailBlock fresh 0xff');
  assert.equal(gs.hintSlots().length, 100);
  assert.equal(gs.hintSlots().every((v) => v === -1), true, 'block1952 fresh 0xff');
  assert.equal(gs.getSmallGoalCnt(), 0, 'GetSmallGoalCnt @0x152580 counts non--1');
  assert.equal(gs.getHintCnt(), 0, 'GetHintCnt @0x152494 counts non--1');
  assert.equal(gs.tailSlot, -1, 'strh @0x1528ba on the fresh-boot call @0x1535a0');
  // Small-goal append (AddSmallGoal @0x152928): dup scans, -1 appends once.
  gs.addSmallGoalIdx(7);
  assert.deepEqual(gs.smallGoalSlots().slice(0, 2), [7, -1]);
  assert.equal(gs.getSmallGoalCnt(), 1);
  gs.addSmallGoalIdx(7);
  assert.equal(gs.getSmallGoalCnt(), 1, 'dup is a no-op (@0x152946 beq)');
  // Hint append (AddHint @0x1529d0): every SET_17 row whose link == idx
  // appends its ROW (first--1 slot only); the fake xls links row 3 to goal 7.
  const xls37 = { count: 10, linkAt: (r) => (r === 3 ? 7 : -1) };
  assert.deepEqual(gs.addHint(7, xls37), [3]);
  assert.deepEqual(gs.hintSlots().slice(0, 2), [3, -1]);
  assert.equal(gs.getHintCnt(), 1);
  assert.deepEqual(gs.addHint(7, null), [], 'null xls = no-op (synthetic sessions)');
  // State/new by GETIDX (2-bit @0x1a1a / bit @0x1ab1 MSB-first).
  assert.equal(gs.getHintStateByGetIdx(0), 1, 'AddHint sets the row state to 1 (@0x1529e2-84)');
  assert.equal(gs.getHintNewByGetIdx(0), 0);
  assert.deepEqual(gs.setHintShow(3), [{ hintId: 3 }], 'SetHintShow(3) @0x152b0c matches the slotted row (the kind-2 notice row)');
  assert.deepEqual(gs.setHintShow(3), [], 're-show skips: state 2 > 1 (@0x152b56 gate)');
  assert.equal(gs.getHintStateByGetIdx(0), 2, 'matched rows latch 2 (state<=1 only)');
  assert.equal(gs.getHintNewByGetIdx(0), 1, 'the @0x1ab1 new bit arms');
  gs.setHintReadByGetIdx(3);
  assert.equal(gs.getHintNewByGetIdx(0), 0, 'SetHintRead @0x1524f4 clears it');
  assert.equal(gs.getHintStateByGetIdx(99), -1, 'past the list end refuses');
});

test('H-CD1: SetHintClear writes the SLOTTED ROW (not the goal idx)', () => {
  // SetHintClear @0x152980: r1 still holds the block1952 entry @0x1529aa-c0.
  const gs = createRoP6GameSwitch({});
  const xls = { count: 10, linkAt: (r) => (r === 3 ? 7 : -1) };
  assert.deepEqual(gs.addHint(7, xls), [3], 'row 3 links goal 7, so it lists');
  assert.deepEqual(gs.setHintClear(7, xls), [3], 'link match on row 3');
  assert.equal(gs.getHintStateByGetIdx(0), 3, 'row 3 (not goal 7) cleared');
  assert.deepEqual(gs.setHintClear(7, null), [], 'null xls = no-op, never a throw');
});

test('H-CD1 Anchor B: the type-1 SetGoalState legs append small+hint (state 1) and clear (state 2)', () => {
  // The cbnz dispatch @0x152de8/@0x152dfa with the bl bodies @0x152e48
  // (SetHintClear) / @0x152e52 (AddSmallGoal) / @0x152e5a (AddHint).
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0;
  const xls = { count: 10, linkAt: (r) => (r === 0 ? 7 : -1) };
  const arm = gs.setGoalState(7, 1, 1, xls);
  assert.deepEqual(arm.small, { addSmall: 0, addHint: [0] }, 'slot 0 + row 0 appended');
  assert.equal(gs.smallGoalSlots()[0], 7, 'AddSmallGoal appends the goal idx (@0x152928)');
  assert.equal(gs.hintSlots()[0], 0, 'AddHint appends the LINKED ROW (@0x1529e0-84)');
  const done = gs.setGoalState(7, 2, 1, xls);
  assert.deepEqual(done.small, { setClear: [0] }, 'row 0 links goal 7, so it clears');
  assert.equal(gs.getHintStateByGetIdx(0), 3);
  assert.deepEqual(gs.setHintClear(8, xls), [], 'no row links goal 8');
});

test('H-CB1/H-CC2/H-CD1: the pools persist (D 0x2ef-adjacent legs + the K lane)', () => {
  const gs = createRoP6GameSwitch({});
  gs.setSwitchSummary(5);
  gs.setSwitchExtra(1, 3, 1, [103, 30, 30]);
  gs.addSmallGoalIdx(7);
  assert.deepEqual(gs.addHint(7, { count: 10, linkAt: (r) => (r === 3 ? 7 : -1) }), [3]);
  assert.deepEqual(gs.setHintShow(3), [{ hintId: 3 }]);
  const env = serializeRoP6Save(gs, new Uint8Array([9]), 5);
  const back = installRoP6Save(JSON.stringify(env)).gs;
  assert.equal(back.getSwitchSummary(5), 1, 'the summary bit rides the K sum lane');
  assert.equal(back.summaryMaxEpi, 0, 'no SET_18 adapter here, so the ceiling stays 0');
  assert.equal(back.getSwitchExtra(1, 3), 1, 'the extra bit rides the K extra lane');
  assert.equal(back.smallGoalSlots()[0], 7, 'the tailBlock rides the D leg');
  assert.equal(back.hintSlots()[0], 3, 'block1952 rides the D leg');
  assert.equal(back.getHintNewByGetIdx(0), 1, 'the @0x1ab1 new bit rides the D leg');
});

// ---------------------------------------------------------------------------
// [p6-AS step 7] H-CH2/H-CI3/H-CI4/H-CG1: the merge pool, the challenge reads,
// the continue stamp, and the load-leg install shape
// ---------------------------------------------------------------------------

test('rop6 save: the ItemMerge pool (0x7e @GS+0x31b8c) reads/writes + the @0x151372 early leg', async () => {
  const { ROP6_CHALLENGE_ITEMMERGE_OFF } = await import("../../../src/packs/rop6/core/save.js");
  assert.equal(ROP6_CHALLENGE_ITEMMERGE_OFF, 1079, '953 (ItemGot leg base) + 126 = the merge leg base; 1079+126 = 1205 = 0x4b5 exact slot end');
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.getItemMergeSwitch(0), 0, 'fresh pool reads 0');
  assert.equal(gs.getItemMergeSwitch(1000), -1, 'id>=0x3e8 -> -1 (GetItemMergeSwitch @0x150c6c bhs @0x150c70-72)');
  assert.equal(gs.getItemMergeSwitch(-1), -1);
  assert.deepEqual(gs.setItemMergeSwitch(0, 1), { written: true });
  assert.equal(gs.getItemMergeSwitch(0), 1, 'SetItemMergeSwitch @0x151320 writes the MSB-first bit');
  assert.deepEqual(gs.setItemMergeSwitch(0, 1), { written: false }, 'current==1 && value>0 -> silent no-write (@0x151372 bgt @0x15132e)');
  assert.equal(gs.getItemMergeSwitch(0), 1, 'still set');
  assert.deepEqual(gs.setItemMergeSwitch(0, 0), { written: true }, 'current==1 && value<=0 falls to the write (@0x151338)');
  assert.equal(gs.getItemMergeSwitch(0), 0, 'cleared');
  assert.deepEqual(gs.setItemMergeSwitch(1000, 1), { written: false }, 'id>=0x3e8 -> silent no-write (blo @0x15132c to the pop-return)');
  // The pool rides the save: set bit 41, round-trip, read it back.
  gs.setItemMergeSwitch(41, 1);
  const env = serializeRoP6Save(gs, new Uint8Array(0), 0);
  const back = installRoP6Save(JSON.parse(JSON.stringify(env))).gs;
  assert.equal(back.getItemMergeSwitch(41), 1, 'the merge bit survives the envelope (challenge A-slot)');
  assert.equal(back.getItemMergeSwitch(40), 0, 'neighbours stay clear');
});

test('rop6 save: GetChallengeNewRead @0x150f48 / GetChallRewardable @0x1510f4 / the GetChallengeCnt @0x150d80 counter out', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.getChallengeNewread(0), 0, 'fresh newread 0 (2-bit base 0x386 = GS+0x31fc4 leg)');
  assert.equal(gs.getChallengeNewread(99), -1, 'id>=total -> -1 (@0x150f50-58)');
  assert.equal(gs.getChallRewardable(0), 0, 'fresh rewardable 0 (2-bit base 0x353 = GS+0x31ff7 leg)');
  assert.equal(gs.getChallRewardable(-1), -1, 'id<0 -> -1 (@0x1510fc-104)');
  gs.setChallengeNewread(5, 1);
  assert.equal(gs.getChallengeNewread(5), 1, 'the newread write reads back');
  assert.equal(gs.getChallengeCounter(7), 0, 'fresh counter 0 (i32 @ leg 0x33+4*id)');
  gs.addChallengeCnt(7, 4);
  assert.equal(gs.getChallengeCounter(7), 4, 'the counter write reads back');
  assert.equal(gs.getChallengeCounter(99), -1, 'guarded 0..98 (the grade-call guard @0x150d90)');
});

test('rop6 save: [p6-EA H1] setChallengeCounter writes the T42/T43 counter directly (OOB/non-i32 refuse silent)', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.setChallengeCounter(7, 12345), true, 'the write lands');
  assert.equal(gs.getChallengeCounter(7), 12345, 'the direct write reads back via GetChallengeCnt @0x150d80');
  assert.equal(gs.setChallengeCounter(7, 1.5), false, 'non-i32 value = silent no-write');
  assert.equal(gs.getChallengeCounter(7), 12345, 'the refused write changed nothing');
  assert.equal(gs.setChallengeCounter(99, 1), false, 'id>=99 = silent no-write (grade-guard convention 0..98)');
  assert.equal(gs.setChallengeCounter(-1, 1), false, 'id<0 = silent no-write');
  gs.resetChallengeCnt(7);
  assert.equal(gs.getChallengeCounter(7), 0, 'resetChallengeCnt still zeroes the whole record (the -702 leg @0x19a5e6)');
});

test('rop6 save: the continue stamp formats the envelope instant (H-CI3; AM/PM, no weekday)', async () => {
  const { rop6ContinueStamp } = await import("../../../src/packs/rop6/core/save.js");
  assert.equal(rop6ContinueStamp(null), '', 'non-finite -> the hub default');
  assert.equal(rop6ContinueStamp(Number.NaN), '');
  // [p6-AO round 10] the device's "%.2d.%.2d.%.2d %s %.2d:%.2d" @0x7b23f8
  // has NO weekday: %s = "AM" @0x7b23e8 / "PM" @0x7b23ec by hour>11
  // (@0x1916ec/@0x19170a), 12-hour with 0 -> 12 (@0x1916f0-704).
  const at = (h, min) => rop6ContinueStamp(new Date(2026, 8, 28, h, min, 0).getTime());
  assert.equal(at(14, 5), '26.09.28 PM 02:05');
  assert.equal(at(0, 7), '26.09.28 AM 12:07', 'midnight hour 0 -> AM 12');
  assert.equal(at(11, 59), '26.09.28 AM 11:59');
  assert.equal(at(12, 0), '26.09.28 PM 12:00', 'noon hour 12 -> PM 12');
  assert.equal(at(23, 1), '26.09.28 PM 11:01');
  const d = new Date(2026, 8, 28, 14, 5, 0); // local-time construction (no TZ dependence)
  // The stamp rides installRoP6Save/readRoP6Save ('' on pre-stamp envelopes).
  const gs = createRoP6GameSwitch({});
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), d.getTime())); // [P6-C09] savedAtMs is a D-record key
  const inst = installRoP6Save(JSON.parse(JSON.stringify(env)));
  assert.equal(inst.savedAtMs, d.getTime());
  assert.equal(inst.stamp, rop6ContinueStamp(d.getTime()));
  const bare = installRoP6Save(JSON.parse(JSON.stringify({ ...env, savedAtMs: undefined })));
  assert.equal(bare.stamp, '', 'pre-stamp envelopes keep stamp blank');
  assert.equal(bare.savedAtMs, null);
});

test('rop6 save: [p6-AO round 10 step b] CH handoff — GetPassCharIndex/CheckCntExistPassChar read GS+0x32068/69', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.getPassCharIndex(0), -1, 'fresh 0xff -> -1 (@0x1509a8)');
  assert.equal(gs.getPassCharIndex(1), -1);
  assert.equal(gs.getPassCharIndex(2), -1, 'c>1 -> -1 (cmp #1 / ittte ls @0x1509aa-ae)');
  assert.equal(gs.getPassCharIndex(-1), -1);
  assert.equal(gs.checkCntExistPassChar(), 0, 'fresh count 0 (@0x150810)');
  gs.flags68.set([3, 9]);
  assert.equal(gs.checkCntExistPassChar(), 2);
  assert.equal(gs.getPassCharIndex(0), 3);
  assert.equal(gs.getPassCharIndex(1), 9);
  gs.flags68.set([0x80, 0xff]);
  assert.equal(gs.getPassCharIndex(0), -128, 's8 sign-extend (sxtb @0x1509ba shape)');
  assert.equal(gs.checkCntExistPassChar(), 1, '0x80 != 0xff counts (unsigned compares @0x15081c-26)');
});

test('rop6 save: installRoP6Save into + aSlots (the H-CG1 load shape: live store, A{k} only)', () => {
  // The live store holds played values; the envelope holds older ones.
  const live = createRoP6GameSwitch({});
  live.setSwitchEvent(100, 1);
  live.addChallengeCnt(7, 9);
  live.setChallengeNewread(7, 1);
  live.tailSlot = 5;
  const saved = createRoP6GameSwitch({});
  saved.setSwitchEvent(200, 1);
  saved.addChallengeCnt(7, 3);
  saved.tailSlot = 9;
  const env = serializeRoP6Save(saved, new Uint8Array(0), 0);
  const { gs } = installRoP6Save(JSON.parse(JSON.stringify(env)), { into: live, aSlots: ['k'] });
  assert.equal(gs, live, 'installs into the LIVE store (the native memcpy-into-singleton shape)');
  assert.equal(live.getSwitchEvent(200), 1, 'D payload restores (event 200 set)');
  assert.equal(live.getSwitchEvent(100), 0, 'D payload overwrites (live event 100 cleared — LoadDFile replaces)');
  assert.equal(live.tailSlot, 9, 'the saved tailSlot restores (after the load leg pre-arms -1)');
  assert.equal(live.getChallengeCounter(7), 9, 'challenge stays LIVE (A{5} not loaded — the Load-case-1 A{4,6}-and-rest asymmetry @0x19c9ce-ee, generalized exactly)');
  assert.equal(live.getChallengeNewread(7), 1, 'newread stays LIVE too');
});

// ---------------------------------------------------------------------------
// [p6-AO round 10] the character pools (charprofile opaque-K decode) + the
// inventory envelope carry (Item::SaveInven @0x14def0 shape)
// ---------------------------------------------------------------------------

test('rop6 save: char pool sizes are the native mallocs (59 -> 8, 597 -> 150)', async () => {
  const { rop6CharPoolBytes, rop6CharProfileBytes } = await import("../../../src/packs/rop6/core/save.js");
  assert.equal(rop6CharPoolBytes(59), 8, '(59>>3)+1 @0x15162c');
  assert.equal(rop6CharProfileBytes(597), 150, '(597>>2)+1 @0x151658');
  assert.equal(rop6CharPoolBytes(0), 1, 'count 0 still mallocs the +1 slack');
});

test('rop6 save: char pools Get/Set with guards and the one-way keep (op106 shape)', async () => {
  const { createRoP6GameSwitch } = await import("../../../src/packs/rop6/core/save.js");
  const gs = createRoP6GameSwitch({ charCount: 59, profileCount: 597 });
  assert.equal(gs.charBits.length, 8);
  assert.equal(gs.charProfile.length, 150);
  assert.equal(gs.getSwitchChar(0), 0, 'fresh zeros (InitSwitchChar @0x151684)');
  assert.equal(gs.getSwitchCharProfile(0), 0);
  assert.equal(gs.getSwitchChar(-1), -1, 'i<0 -> -1 @0x151c5c');
  assert.equal(gs.getSwitchChar(59), -1, 'i>=count -> -1 @0x151c64');
  assert.equal(gs.getSwitchCharProfile(597), -1, 'i>=count -> -1 @0x151a84');
  assert.equal(gs.setSwitchChar(60, 1), false, 'OOB set is silent @0x1516be');
  assert.equal(gs.setSwitchCharProfile(597, 1), 'oob');
  assert.equal(gs.getSwitchChar(7), 0);
  gs.setSwitchChar(7, 1);
  assert.equal(gs.charBits[0], 0x01, 'MSB-first bit 7 = byte low bit');
  assert.equal(gs.getSwitchChar(7), 1);
  gs.setSwitchChar(0, 1);
  assert.equal(gs.charBits[0], 0x81, 'MSB-first bit 0 = byte high bit');
  assert.equal(gs.setSwitchCharProfile(5, 1), 'wrote');
  assert.equal(gs.getSwitchCharProfile(5), 1);
  assert.equal(gs.charProfile[1], 0x10, 'MSB-first pair 1 = bits 4..5');
  assert.equal(gs.setSwitchCharProfile(5, 1), 'kept', 'cur>0 && a==1 keeps @0x151adc-e2');
  assert.equal(gs.setSwitchCharProfile(5, 3), 'wrote', 'a!=1 overwrites even over nonzero');
  assert.equal(gs.getSwitchCharProfile(5), 3);
});

test('rop6 save: the cp envelope field round-trips the native K section', async () => {
  const mod = await import("../../../src/packs/rop6/core/save.js");
  const { createRoP6GameSwitch, serializeRoP6Save, installRoP6Save } = mod;
  const gs = createRoP6GameSwitch({ charCount: 59, profileCount: 597 });
  let env = serializeRoP6Save(gs, new Uint8Array(0), 0);
  assert.equal(env.cp, undefined, 'fresh pools stay out of the envelope (the cg precedent)');
  gs.setSwitchChar(3, 1);
  gs.setSwitchCharProfile(594, 2);
  env = serializeRoP6Save(gs, new Uint8Array(0), 0);
  assert.equal(typeof env.cp, 'string', 'dirty pools ride `cp`');
  const back = installRoP6Save(JSON.parse(JSON.stringify(env)));
  assert.equal(back.gs.charCount, 59, 'counts ride the section headers');
  assert.equal(back.gs.profileCount, 597);
  assert.equal(back.gs.getSwitchChar(3), 1);
  assert.equal(back.gs.getSwitchCharProfile(597), -1, '597 is OOB (ids 0..596)');
  assert.equal(back.gs.getSwitchCharProfile(594), 2);
  // A corrupt section keeps the store untouched, never a throw.
  const live = createRoP6GameSwitch({ charCount: 59, profileCount: 597 });
  live.setSwitchCharProfile(9, 1);
  const bad = installRoP6Save(JSON.parse(JSON.stringify({ ...env, cp: 'AAAA' })));
  assert.equal(bad.gs.profileCount, 0, 'corrupt cp adopts nothing (4 bytes != 8+A+B)');
  assert.equal(bad.gs.getSwitchCharProfile(9), -1, 'unadopted store guards (count 0)');
  assert.equal(live.getSwitchCharProfile(9), 1, 'the live store is untouched');
  // Absent cp on a LIVE store zeroes the pools (the save predates unlocks).
  const bare = JSON.parse(JSON.stringify(env));
  delete bare.cp;
  installRoP6Save(bare, { into: live });
  assert.equal(live.getSwitchCharProfile(9), 0, 'live pools clear on a cp-less load');
});

test('rop6 save: the inv envelope field round-trips 27 native bytes with the u8 normalize', async () => {
  const { createRoP6GameSwitch, serializeRoP6Save, installRoP6Save } = await import("../../../src/packs/rop6/core/save.js");
  const gs = createRoP6GameSwitch({});
  const env0 = serializeRoP6Save(gs, new Uint8Array(0), 0);
  assert.equal(env0.inv, undefined, 'no inv passed -> the key stays absent');
  // 9 x (i16LE id + u8 first-flag): slot 0 = (41, first), slot 1 = (7, repeat).
  const inv = new Uint8Array(27);
  const dv = new DataView(inv.buffer);
  for (let s = 0; s < 9; s += 1) dv.setInt16(s * 3, -1, true);
  dv.setInt16(0, 41, true); inv[2] = 1;
  dv.setInt16(3, 7, true); inv[5] = 0;
  inv[8] = 9; // corrupt flag on an empty slot normalizes to 0, never a throw
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 0, { inv })); // [P6-C09] inv is a D-record key
  assert.equal(typeof env.inv, 'string');
  const back = installRoP6Save(JSON.parse(JSON.stringify(env)));
  assert.ok(back.inv instanceof Uint8Array);
  assert.equal(back.inv.length, 27);
  const bdv = new DataView(back.inv.buffer, back.inv.byteOffset, back.inv.byteLength);
  assert.equal(bdv.getInt16(0, true), 41, 'ids restore verbatim (strh @0x14df5c)');
  assert.equal(back.inv[2], 1);
  assert.equal(bdv.getInt16(3, true), 7);
  assert.equal(back.inv[5], 0);
  assert.equal(back.inv[8], 0, 'u8 normalizes to (b==1)?1:0 @0x14df64-6a');
  const bad = installRoP6Save(JSON.parse(JSON.stringify({ ...env, inv: 'AAAA' })));
  assert.equal(bad.inv, null, 'corrupt inv -> null (= fresh-empty)');
});

// ---------------------------------------------------------------------------
// [P6-C01] A-only Save cases must not replace the D checkpoint. Native
// oracle (THEATER libmyst2.theater.5579f076.arm32, re-read for this batch):
// GameUtilSave::Save @0x1f0c20 dispatches on `tbb [pc, r5]` @0x1f0c48; only
// cases 0/1 call SaveDFile, the rest write single A sub-slots (SaveAData
// @0x1f0830). op116 = Save(2) @0x19b994-0x19b99c, options = Save(3)
// @0x1cb9e6-0x1cb9f2 — neither touches the D payload, its SaveDData tail
// (bank/Map/Item/effect), the last-D stamp or the D file's existence.
// ---------------------------------------------------------------------------

const THEATER = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32');
const c01Env = (storage) => rop6SaveSlotView(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`))); // [P6-C09] the default episode's v1 projection
const c01SlotBytes = (gs, env, slot) => {
  const a = rop6B64ToBytes(env.a);
  const off = rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(slot));
  return a.subarray(off, off + 1 + rop6ASubSize(gs, slot));
};

test('P6-C01: the Save tbb table in the theater guest decodes to the port case map', () => {
  const bin = fs.readFileSync(THEATER);
  const load = elfFirstLoad(bin);
  const off = (va) => va - load.pVaddr + load.pOffset;
  // tbb [pc, r5] @0x1f0c48; targets are 0x1f0c4c + 2*table[i].
  assert.deepEqual(
    [...bin.subarray(off(0x1f0c4c), off(0x1f0c4c) + 10)],
    [0x1b, 0x05, 0x32, 0x3b, 0x40, 0x45, 0x4a, 0x4f, 0x54, 0x16],
    'the ten tbb bytes the dispatcher indexes',
  );
  // Decoded by hand from the case bodies: 0 D+A{3,4,6} @0x1f0c82, 1 D
  // @0x1f0c56, 2 A{3,6} @0x1f0cb0, 3 A{0} @0x1f0cc2, 4 A{1}, 5 A{2},
  // 6 A{5}, 7 A{6}, 8 A{7}, 9 A{3} @0x1f0c78 (A slot order = ROP6_A_SLOTS).
  assert.deepEqual(rop6SaveCaseDef(0), { writeD: true, aSlots: ['k', 'lastDSaveInfo', 'tutorial'] });
  assert.deepEqual(rop6SaveCaseDef(1), { writeD: true, aSlots: [] });
  assert.deepEqual(rop6SaveCaseDef(2), { writeD: false, aSlots: ['k', 'tutorial'] });
  assert.deepEqual(rop6SaveCaseDef(3), { writeD: false, aSlots: ['opt'] });
  assert.deepEqual(rop6SaveCaseDef(4), { writeD: false, aSlots: ['agree'] });
  assert.deepEqual(rop6SaveCaseDef(5), { writeD: false, aSlots: ['popupTuto'] });
  assert.deepEqual(rop6SaveCaseDef(6), { writeD: false, aSlots: ['challenge'] });
  assert.deepEqual(rop6SaveCaseDef(7), { writeD: false, aSlots: ['tutorial'] });
  assert.deepEqual(rop6SaveCaseDef(8), { writeD: false, aSlots: ['costume'] });
  assert.deepEqual(rop6SaveCaseDef(9), { writeD: false, aSlots: ['k'] });
  assert.equal(rop6SaveCaseDef(10), null);
  assert.equal(rop6SaveCaseDef(undefined), null);
});

test('P6-C01: op116 shape (Save case 2) keeps the stored D checkpoint, time and tails', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setSwitchEvent(1004, 1); // the checkpoint flag (block 2012's op114)
  gs.epiNum = 1;
  const inv = new Uint8Array(27); inv[0] = 5; inv[2] = 1;
  const vars = new Int32Array(32); vars[5] = 7;
  const vm = new TextEncoder().encode(JSON.stringify({ block: 2012, frame: 3 }));
  writeRoP6Save(storage, gs, vm, 1111111, { inv, map: { id: 4, sub: -1 }, vars, saveCase: 0 });
  const before = c01Env(storage);
  // Live play diverges past the checkpoint, then an op116 fires (the
  // shipped 46091 shape: op195(779,1) + op116; SP-03's flag 3001 pair).
  gs.setSwitchEvent(1004, 0);
  gs.setSwitchEvent(3001, 1);
  gs.setSwitchEvent(779, 1);
  gs.option[4] = 99; // an option edit is NOT part of case 2
  gs.tutorial[0] = 9; // tutorial (A slot 6) IS part of case 2
  writeRoP6Save(storage, gs, new TextEncoder().encode('{"block":9999}'), 2222222, { saveCase: 2 });
  const after = c01Env(storage);
  assert.equal(after.d, before.d, 'the D payload bytes are carried verbatim (no SaveDFile in case 2)');
  assert.equal(after.savedAtMs, 1111111, 'the last-D stamp does not advance (SaveLastDSaveInfo rides case 0 only)');
  assert.equal(after.vm, before.vm, 'the stored position is kept (position rides the D span)');
  assert.equal(after.map, before.map, 'the Map tail is kept');
  assert.equal(after.vars, before.vars, 'the script bank tail is kept');
  assert.equal(after.inv, before.inv, 'the Item tail is kept');
  const back = readRoP6Save(storage);
  assert.equal(back.hasD, true);
  assert.equal(back.gs.getSwitchEvent(1004), 1, 'Continue restores the checkpoint flag, not the live one');
  assert.equal(back.gs.getSwitchEvent(3001), 0, 'flag 3001 set after the checkpoint stays out (SP-03)');
  assert.equal(back.gs.getSwitchEvent(779), 0, 'flag 779 set after the checkpoint stays out (46091)');
  assert.equal(back.gs.tutorial[0], 9, 'A slot 6 (tutorial) did refresh from live');
  assert.equal(back.gs.option[4], 50, 'A slot 0 (opt) did not refresh under case 2');
});

test('P6-C01: options shape (Save case 3) refreshes only the opt slot', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 424242, { saveCase: 0 });
  const before = c01Env(storage);
  gs.setSwitchEvent(1004, 0); // live D diverges
  gs.option[4] = 77; // the option edit itself
  gs.tutorial[0] = 9; // not part of case 3
  gs.challenge[0] = 9; // not part of case 3
  writeRoP6Save(storage, gs, new Uint8Array(0), 999999, { saveCase: 3 });
  const after = c01Env(storage);
  assert.equal(after.d, before.d, 'D untouched by Save(3) @0x1f0cc2');
  assert.equal(after.savedAtMs, 424242, 'savedAtMs untouched');
  assert.notDeepEqual([...c01SlotBytes(gs, after, 'opt')], [...c01SlotBytes(gs, before, 'opt')], 'opt slot bytes changed');
  assert.equal(readRoP6Save(storage).gs.option[4], 77, 'the opt slot refreshed from live');
  assert.deepEqual([...c01SlotBytes(gs, after, 'tutorial')], [...c01SlotBytes(gs, before, 'tutorial')], 'tutorial slot bytes unchanged');
  assert.deepEqual([...c01SlotBytes(gs, after, 'challenge')], [...c01SlotBytes(gs, before, 'challenge')], 'challenge slot bytes unchanged');
  assert.equal(readRoP6Save(storage).gs.getSwitchEvent(1004), 1, 'stored D flag survives the options write');
});

test('P6-C01: an A-only write with no stored D creates no Continue checkpoint', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.option[2] = 1; // ScreenRate chosen (the device's first Save(3))
  gs.option[3] = 1;
  writeRoP6Save(storage, gs, new Uint8Array(0), 777, { saveCase: 3 });
  const env = c01Env(storage);
  assert.equal(env.d, null, 'no D payload is invented (Save(3) never calls SaveDFile)');
  const back = readRoP6Save(storage);
  assert.equal(back.hasD, false, 'IsExistContinueFile stays false: no D file');
  assert.equal(back.savedAtMs, null, 'no last-D stamp exists yet');
  assert.equal(back.gs.option[2], 1, 'the option byte still persists (the A file exists on device)');
  assert.equal(back.gs.getSwitchEvent(1004), 0, 'the D lane reads fresh');
  // The first real autosave (case 0) then creates the checkpoint in place.
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 888, { saveCase: 0 });
  const upgraded = readRoP6Save(storage);
  assert.equal(upgraded.hasD, true, 'case 0 creates the D checkpoint');
  assert.equal(upgraded.savedAtMs, 888);
  assert.equal(upgraded.gs.option[2], 1, 'the earlier option byte survives the upgrade');
  assert.equal(upgraded.gs.getSwitchEvent(1004), 1);
});

test('P6-C01: net-leg shapes refresh only their own A slots (case 6; T37 Save(7)+Save(6)+Save(9))', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 313131, { saveCase: 0 });
  const before = c01Env(storage);
  gs.setSwitchEvent(1004, 0);
  gs.challenge[0] = 9; // case 6 writes slot 5 (challenge)
  gs.tutorial[0] = 9; // case 6 does not write slot 6
  gs.option[4] = 99; // case 6 does not write slot 0
  writeRoP6Save(storage, gs, new Uint8Array(0), 646464, { saveCase: 6 });
  let after = c01Env(storage);
  assert.equal(after.d, before.d, 'D untouched by Save(6)');
  assert.equal(after.savedAtMs, 313131);
  assert.equal(readRoP6Save(storage).gs.challenge[0], 9, 'challenge refreshed');
  assert.deepEqual([...c01SlotBytes(gs, after, 'tutorial')], [...c01SlotBytes(gs, before, 'tutorial')], 'tutorial untouched by case 6');
  assert.deepEqual([...c01SlotBytes(gs, after, 'opt')], [...c01SlotBytes(gs, before, 'opt')], 'opt untouched by case 6');
  // T37's THEATER tail lands as one port persist over slots
  // {tutorial, challenge, k}: Save(7) @0x1ee360 + Save(6) @0x1ee36e +
  // Save(9) @0x1ee37c (audit-fix codex A-04 — the two-Save oracle came
  // from the old build's comment; Save(9)=A{3} carries the K unlocks,
  // port-side the `sum` K carry).
  gs.tutorial[0] = 7;
  gs.challenge[0] = 5;
  gs.summaryBits[0] = 128; // a K-lane unlock the sync applied
  writeRoP6Save(storage, gs, new Uint8Array(0), 717171, { saveASlots: ['tutorial', 'challenge', 'k'] });
  after = c01Env(storage);
  assert.equal(after.d, before.d, 'D untouched by the T37 trio');
  const backT37 = readRoP6Save(storage);
  assert.equal(backT37.gs.tutorial[0], 7, 'tutorial refreshed by Save(7)');
  assert.equal(backT37.gs.challenge[0], 5, 'challenge refreshed by Save(6)');
  assert.equal(backT37.gs.summaryBits[0], 128, 'the K summary unlock persists through Save(9)');
});

test('P6-C01: case 0 writes D from live but refreshes only A{3,4,6} of the A file', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  writeRoP6Save(storage, gs, new Uint8Array(0), 1000, { saveCase: 0 });
  // An options visit stores opt byte 77 through case 3.
  gs.option[4] = 77;
  writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 3 });
  // Live drifts again; the next autosave (case 0) must keep the stored
  // opt bytes while writing the live D and the live tutorial slot.
  gs.option[4] = 33;
  gs.tutorial[0] = 9;
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 3000, { saveCase: 0 });
  const back = readRoP6Save(storage);
  assert.equal(back.gs.option[4], 77, 'A slot 0 is not part of case 0: the stored byte wins');
  assert.equal(back.gs.tutorial[0], 9, 'A slot 6 (tutorial) is part of case 0');
  assert.equal(back.gs.getSwitchEvent(1004), 1, 'D written from live');
  assert.equal(back.savedAtMs, 3000, 'a D write stamps the new time');
});

// ---------------------------------------------------------------------------
// [P6-C01 audit-fix] the two auditors' latent-edge findings, each pinned
// to its THEATER bytes (re-read for the fix): SaveAData @0x1f0830
// (absent-file malloc+memset @0x1f0a26-0x1f0a3e, size-mismatch lane walk
// @0x1f08a2-0x1f0972, selected flag strb #1 @0x1f09c0), Save case 1
// @0x1f0c56-0x1f0c6a (SaveDFile only), Save case guard cmp/bhi
// @0x1f0c44-0x1f0c46, LoadAData init mode @0x1f07c8/@0x1f0b40.
// ---------------------------------------------------------------------------

const c01Flags = (gs, env) => {
  const a = rop6B64ToBytes(env.a);
  return ROP6_A_SLOTS.map((slot, i) => a[rop6SfAOffset(gs, i)]);
};

test('P6-C01 audit-fix: case 1 writes D only — the stored A file stays byte-identical', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.option[4] = 77;
  gs.tutorial[0] = 4;
  writeRoP6Save(storage, gs, new Uint8Array(0), 1000, { saveCase: 0 }); // tutorial lands (A{6})
  writeRoP6Save(storage, gs, new Uint8Array(0), 1000, { saveCase: 3 }); // opt lands (A{0})
  const before = c01Env(storage);
  gs.option[4] = 33; // live A lanes drift
  gs.tutorial[0] = 8;
  gs.challenge[0] = 9;
  gs.setSwitchEvent(1004, 1); // live D changes
  writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 1 });
  const after = c01Env(storage);
  assert.equal(after.a, before.a, 'case 1 @0x1f0c56 calls SaveDFile only: no SaveAData, A verbatim');
  assert.notEqual(after.d, before.d, 'D did refresh from live');
  const back = readRoP6Save(storage);
  assert.equal(back.gs.getSwitchEvent(1004), 1, 'the live D flag landed');
  assert.equal(back.gs.option[4], 77, 'the stored opt byte wins (muse A-01 / codex A-03)');
  assert.equal(back.gs.tutorial[0], 4, 'the stored tutorial byte wins');
  assert.equal(back.savedAtMs, 2000, 'a D write stamps the new time');
});

test('P6-C01 audit-fix: fresh case 0/1 write only their native A slots over a zeroed container', () => {
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.option[4] = 66;
  gs.challenge[0] = 9;
  gs.tutorial[0] = 3;
  // Case 1 on an absent A file: SaveDFile only — no A lane is created
  // (the port envelope carries the zeroed container: every flag 0).
  const s1 = memStorage();
  writeRoP6Save(s1, gs, new Uint8Array(0), 1000, { saveCase: 1 });
  const env1 = c01Env(s1);
  assert.deepEqual(c01Flags(gs, env1), [0, 0, 0, 0, 0, 0, 0, 0], 'case 1 creates no A data');
  assert.equal('epi' in env1, false, 'no K carries land under a D-only case');
  assert.equal(readRoP6Save(s1).hasD, true, 'the D checkpoint exists');
  assert.deepEqual(readRoP6Save(s1).aPresent, [], 'LoadAData sees every lane unwritten');
  // Case 0 on an absent A file: SaveDFile + SaveAData(3,4,6) over the
  // memset-fresh container (@0x1f0a26-0x1f0a3e + strb #1 @0x1f09c0).
  const s0 = memStorage();
  writeRoP6Save(s0, gs, new Uint8Array(0), 1000, { saveCase: 0 });
  const env0 = c01Env(s0);
  assert.deepEqual(c01Flags(gs, env0), [0, 0, 0, 1, 1, 0, 1, 0], 'only A{3,4,6} flags set');
  const back0 = readRoP6Save(s0);
  assert.equal(back0.gs.tutorial[0], 3, 'tutorial (A{6}) persisted');
  assert.equal(back0.gs.option[4], 50, 'opt reads fresh: case 0 never wrote it');
  assert.deepEqual(back0.aPresent, ['k', 'lastDSaveInfo', 'tutorial']);
});

test('P6-C01 audit-fix: a first A-only save leaves every other lane unwritten (native flags)', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.option[3] = 0; // a ScreenRate choice (Save(3) @0x1cf6d4)
  gs.seedChallengeNewread({ count: 2, s8at: () => 1 }); // live GS carries the init seed
  writeRoP6Save(storage, gs, new Uint8Array(0), 777, { saveCase: 3 });
  const env = c01Env(storage);
  assert.deepEqual(c01Flags(gs, env), [1, 0, 0, 0, 0, 0, 0, 0],
    'SaveAData on an absent file memsets zero and sets only the selected flag (codex A-01)');
  const back = readRoP6Save(storage);
  assert.deepEqual(back.aPresent, ['opt'], 'the load side records the challenge lane unwritten');
  assert.equal(back.gs.option[3], 0, 'the saved opt byte round-trips');
  // The challenge lane was NOT decoded from a fabricated zero body: the
  // store keeps its fresh bytes, so the boot init-mode seed can run.
  assert.equal(back.hasD, false);
});

test('P6-C01 audit-fix: an A-size drift repacks unselected lanes instead of replacing the file', () => {
  const storage = memStorage();
  // Prior geometry: charCount 2, kSize 0 (the auditors' migrated-size seed).
  const priorGs = createRoP6GameSwitch({ charCount: 2, profileCount: 4, kSize: 0 });
  priorGs.challenge[0] = 33;
  priorGs.tutorial[0] = 50;
  priorGs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, priorGs, new Uint8Array(0), 1000, { saveCase: 0 });
  writeRoP6Save(storage, priorGs, new Uint8Array(0), 1000, { saveCase: 6 }); // challenge lands via its own case
  const before = c01Env(storage);
  // Live geometry grows both variable lanes (charCount 3, kSize 32).
  const gs = createRoP6GameSwitch({ charCount: 3, profileCount: 4, kSize: 32 });
  gs.challenge[0] = 153;
  gs.tutorial[0] = 136;
  gs.option[4] = 66;
  writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 3 });
  const after = c01Env(storage);
  assert.equal(after.d, before.d, 'D untouched by the drifted Save(3)');
  assert.equal(after.savedAtMs, 1000);
  const back = readRoP6Save(storage, { charCount: 3, profileCount: 4, kSize: 32 });
  assert.equal(back.gs.option[4], 66, 'the selected opt lane refreshed');
  assert.equal(back.gs.challenge[0], 33, 'challenge migrated from the stored lane, not live (muse/codex A-02)');
  assert.equal(back.gs.tutorial[0], 50, 'tutorial migrated from the stored lane, not live');
  assert.equal(back.gs.getSwitchEvent(1004), 1, 'the D checkpoint still reads back');
});

test('P6-C01 audit-fix: an unknown saveCase is refused by name and writes nothing', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 1000, { saveCase: 0 });
  const before = storage.getItem(`${ROP6_SAVE_NS}save`);
  gs.setSwitchEvent(1004, 0);
  assert.throws(
    () => writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 99 }),
    /save case 99 outside 0\.\.9/,
    'native Save writes nothing above case 9 (cmp\/bhi @0x1f0c44); the codec refuses (muse A-03)',
  );
  assert.equal(storage.getItem(`${ROP6_SAVE_NS}save`), before, 'the stored envelope is untouched');
  assert.throws(
    () => writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 99, saveASlots: ['opt'] }),
    /save case 99 outside 0\.\.9/,
    'an A-slot list cannot turn an invalid native case into a write',
  );
  assert.equal(storage.getItem(`${ROP6_SAVE_NS}save`), before);
  assert.throws(
    () => serializeRoP6Save(gs, new Uint8Array(0), 2000, { saveCase: -1 }),
    /save case -1 outside 0\.\.9/,
  );
});

test('P6-C01 audit-fix: equal total A sizes still use the stored lane dimensions', () => {
  const storage = memStorage();
  const prior = createRoP6GameSwitch({ charCount: 1, kSize: 16 });
  prior.kData.fill(0x5a);
  prior.challenge[0] = 33;
  prior.tutorial[0] = 50;
  prior.costume.wear[0] = 123;
  writeRoP6Save(storage, prior, new Uint8Array(0), 1000);
  const before = c01Env(storage);
  // A legacy envelope has no port geometry record; recover it from its
  // written costume header. K shrinks by 16 while costume grows by 16.
  delete before.aGeometry;
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(before));
  const live = createRoP6GameSwitch({ charCount: 2, kSize: 0 });
  live.option[4] = 66;
  live.challenge[0] = 153;
  live.tutorial[0] = 136;
  writeRoP6Save(storage, live, new Uint8Array(0), 2000, { saveCase: 3 });
  const after = c01Env(storage);
  assert.equal(rop6B64ToBytes(after.a).length, rop6B64ToBytes(before.a).length);
  assert.deepEqual(after.aGeometry, { kLen: 16, charCount: 1 }, 'native same-size branch retains the stored header');
  for (const slot of ROP6_A_SLOTS.filter(slot => slot !== 'opt')) {
    assert.deepEqual(c01SlotBytes(prior, after, slot), c01SlotBytes(prior, before, slot), `${slot} stays byte-identical`);
  }
  assert.equal(after.d, before.d);
  assert.equal(after.savedAtMs, 1000);
  const back = readRoP6Save(storage);
  assert.equal(back.gs.option[4], 66);
  assert.equal(back.gs.challenge[0], 33, 'same total length does not authorize reading at live offsets');
  assert.equal(back.gs.tutorial[0], 50);
  assert.equal(back.gs.costume.wear[0], 123, 'the unselected costume payload survives');
  assert.deepEqual([...back.gs.kData], [...new Uint8Array(16).fill(0x5a)], 'options never discard the unselected K data');
});

test('P6-C01 audit-fix: resized legacy A geometry survives default reload and a second write', () => {
  const storage = memStorage();
  const prior = createRoP6GameSwitch({ charCount: 2, kSize: 0 });
  prior.challenge[0] = 33;
  prior.tutorial[0] = 50;
  prior.costume.wear[0] = 123;
  prior.costume.buy[3] = 456;
  writeRoP6Save(storage, prior, new Uint8Array(0), 1000);
  const before = c01Env(storage);
  delete before.aGeometry;
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(before));
  const live = createRoP6GameSwitch({ charCount: 3, kSize: 32 });
  live.option[4] = 66;
  live.challenge[0] = 153;
  live.tutorial[0] = 136;
  writeRoP6Save(storage, live, new Uint8Array(0), 2000, { saveCase: 3 });
  const after = c01Env(storage);
  for (const slot of ROP6_A_SLOTS.filter(slot => slot !== 'opt')) {
    const old = c01SlotBytes(prior, before, slot);
    const migrated = c01SlotBytes(live, after, slot);
    assert.deepEqual(migrated.subarray(0, Math.min(old.length, migrated.length)), old.subarray(0, Math.min(old.length, migrated.length)), slot);
  }
  const back = readRoP6Save(storage); // app startup supplies no sizing options
  assert.equal(back.gs.kData.length, 32);
  assert.equal(back.gs.challenge[0], 33);
  assert.equal(back.gs.tutorial[0], 50);
  assert.equal(back.gs.costume.wear[0], 123);
  assert.equal(back.gs.costume.buy[3], 456);
  back.gs.option[4] = 77;
  writeRoP6Save(storage, back.gs, new Uint8Array(0), 3000, { saveCase: 3 });
  const again = readRoP6Save(storage);
  assert.equal(again.gs.option[4], 77);
  assert.equal(again.gs.challenge[0], 33);
  assert.equal(again.gs.tutorial[0], 50);
  assert.equal(again.gs.costume.buy[3], 456);
  assert.equal(c01Env(storage).d, before.d);
  assert.equal(again.savedAtMs, 1000);
});

test('P6-C01 audit-fix: unwritten zero lanes retain their flags across a resize', () => {
  const storage = memStorage();
  const prior = createRoP6GameSwitch({ charCount: 2, kSize: 0 });
  prior.option[4] = 77;
  writeRoP6Save(storage, prior, new Uint8Array(0), 1000, { saveCase: 3 });
  const live = createRoP6GameSwitch({ charCount: 3, kSize: 32 });
  live.option[4] = 66;
  live.challenge[0] = 33;
  live.tutorial[0] = 136;
  writeRoP6Save(storage, live, new Uint8Array(0), 2000, { saveCase: 6 });
  assert.deepEqual(c01Flags(live, c01Env(storage)), [1, 0, 0, 0, 0, 1, 0, 0]);
  const back = readRoP6Save(storage);
  assert.equal(back.gs.option[4], 77);
  assert.equal(back.gs.challenge[0], 33);
  assert.equal(back.gs.tutorial[0], 0);
  assert.equal(back.hasD, false);
});

test('P6-C01 audit-fix: growing K retains its stored data prefix and zero reserve', () => {
  const storage = memStorage();
  const prior = createRoP6GameSwitch({ charCount: 2, kSize: 16 });
  prior.kData.fill(0x5a);
  prior.challenge[0] = 33;
  prior.tutorial[0] = 50;
  writeRoP6Save(storage, prior, new Uint8Array(0), 1000);
  const live = createRoP6GameSwitch({ charCount: 3, kSize: 32 });
  live.kData.fill(0x99);
  live.option[4] = 66;
  writeRoP6Save(storage, live, new Uint8Array(0), 2000, { saveCase: 3 });
  const back = readRoP6Save(storage);
  assert.deepEqual([...back.gs.kData], [...new Uint8Array(16).fill(0x5a), ...new Uint8Array(16)]);
  assert.equal(back.gs.challenge[0], 33);
  assert.equal(back.gs.tutorial[0], 50);
  assert.equal(back.gs.option[4], 66);
  const k = c01SlotBytes(live, c01Env(storage), 'k');
  assert.deepEqual([...k.subarray(-8)], [...new Uint8Array(8)]);
});

// ---------------------------------------------------------------------------
// [P6-C09] One D file per episode. Native oracle (THEATER guest, file offset =
// vaddr; every byte below was read for this batch): GetNewFileName @0x1ef81c
// names a D file sprintf("%s%03d","d_",epi); Save case 0 writes
// SaveDFile(11, ldrsb [GS+0xa]); IsExistContinueFile @0x1efbcc tests ONE
// episode's file; Load case 1 loads LoadDFile(11, ldrsb [GS+0xa]).
// ---------------------------------------------------------------------------

const c09Native = () => {
  const bin = fs.readFileSync(THEATER);
  const load = elfFirstLoad(bin);
  const off = (va) => va - load.pVaddr + load.pOffset;
  return {
    hex: (va, n) => [...bin.subarray(off(va), off(va) + n)].map((b) => b.toString(16).padStart(2, '0')).join(' '),
    u32: (va) => bin.readUInt32LE(off(va)),
    cstr: (va) => {
      let e = off(va);
      while (bin[e] !== 0) e += 1;
      return bin.subarray(off(va), e).toString('latin1');
    },
  };
};
const c09B64 = (bytes) => Buffer.from(bytes).toString('base64');
const c09Raw = (storage) => JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`));
const c09NewGs = () => createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
const c09Vm = (block) => new TextEncoder().encode(JSON.stringify({ block, frame: 0 }));
/** episode 0 (event 100, map {100,-1}, vars[3]=7, inv item 5 @1000) then episode 1 (event 200, map {200,-1} @2000) */
function c09TwoEpisodes() {
  const s = memStorage();
  const gs = c09NewGs();
  gs.setCurEpisodeIdx(0);
  gs.setSwitchEvent(100, 1);
  const inv = new Uint8Array(27);
  const dv = new DataView(inv.buffer);
  for (let i = 0; i < 9; i += 1) dv.setInt16(i * 3, -1, true);
  dv.setInt16(0, 5, true);
  inv[2] = 1;
  const vars = new Int32Array(32);
  vars[3] = 7;
  writeRoP6Save(s, gs, c09Vm(2000), 1000, { saveCase: 0, map: { id: 100, sub: -1 }, vars, inv });
  gs.setCurEpisodeIdx(1);
  gs.setSwitchEvent(100, 0);
  gs.setSwitchEvent(200, 1);
  writeRoP6Save(s, gs, c09Vm(3000), 2000, { saveCase: 0, map: { id: 200, sub: -1 } });
  return { s, gs };
}

test('P6-C09: the device names its D file d_%03d (GetNewFileName @0x1ef81c) and the ports names match, pinned in the theater guest bytes', () => {
  const { hex, u32, cstr } = c09Native();
  // kind 1: `ldr r1,[pc]` @0x1ef852, `ldr r2,[pc]` @0x1ef856, `mov r3,r6` (the episode) @0x1ef858, blx @0x1ef85e.
  assert.equal(hex(0x1ef852, 14), '05 49 20 46 05 4a 33 46 79 44 7a 44 58 f7');
  assert.equal(u32(0x1ef868) + 0x1ef85e, 0x85bb8c, 'literal + (insn+4) = the format string');
  assert.equal(u32(0x1ef86c) + 0x1ef860, 0x85bb94, 'literal + (insn+4) = the prefix string');
  assert.equal(cstr(0x85bb8c), '%s%03d');
  assert.equal(cstr(0x85bb94), 'd_');
  assert.equal(cstr(0x85bb88), 'a', 'the A file is the single name "a"');
  // the old names (never written by the port): GetFileName @0x1ef870
  assert.equal(cstr(0x85bb98), 'a_031');
  assert.equal(cstr(0x85bba0), '%s%s%03d');
  assert.equal(cstr(0x85bbac), 'd_014');
  assert.equal(cstr(0x85bbb4), '_');
  // 0x148434 is the `sprintf` PLT stub: add ip,pc,#0x600000 ; add ip,ip,#0xaa000 ; ldr pc,[ip,#0x748]! -> GOT 0x9f2b84
  // = R_ARM_JUMP_SLOT `sprintf` (.rel.plt, resolved with tools/rop-audit/native_elf.py _relocs()).
  assert.equal(hex(0x148434, 12), '08 c6 8f e2 aa ca 8c e2 48 f7 bc e5');
  const names = [[0, 'd_000'], [1, 'd_001'], [12, 'd_012'], [127, 'd_127'], [-1, 'd_-01'], [-100, 'd_-100'], [200, 'd_-56'], [256, 'd_000']];
  for (const [epi, name] of names) assert.equal(rop6DFileName(epi), name, `sprintf("%s%03d","d_",(signed char)${epi})`);
  assert.equal(rop6DFileEpisode('d_000'), 0);
  assert.equal(rop6DFileEpisode('d_012'), 12);
  assert.equal(rop6DFileEpisode('d_-01'), -1);
  for (const bad of ['d_0', 'd_1', 'd_0000', 'a', 'd_014_000', 'd_-1', 'd_128', 'd_-129', 7, null]) {
    assert.equal(rop6DFileEpisode(bad), null, `${String(bad)} is not a GetNewFileName(1,epi) result`);
  }
});

test('P6-C09: Save case 0 / SaveDFile / IsExistContinueFile take the episode (theater guest bytes)', () => {
  const { hex } = c09Native();
  // case 0 @0x1f0c82: movs r1,#0xb ; ldrsb.w r2,[r3,#0xa] ; bl SaveDFile
  assert.equal(hex(0x1f0c82, 20), '20 4b 20 46 0b 21 7b 44 1b 68 1b 68 93 f9 0a 20 ff f7 af f9');
  assert.equal(hex(0x1f0010, 6), '01 21 ff f7 71 fd', 'SaveDFile -> IsExistOldSaveFile(1,epi)');
  assert.equal(hex(0x1f0016, 4), '01 21 3a 46');
  assert.equal(hex(0x1f0026, 4), 'ff f7 f9 fb', 'read name = GetNewFileName(1,epi)');
  assert.equal(hex(0x1f0032, 4), 'ff f7 f3 fb', 'write name = GetNewFileName(1,epi)');
  assert.equal(hex(0x1f0174, 10), '20 46 39 46 01 22 ff f7 61 fc', 'DeleteDFile(epi,true) removes only the OLD name');
  assert.equal(hex(0x1efbcc, 14), '38 b5 0d 46 2a 46 01 21 04 46 ff f7 8f ff', 'IsExistContinueFile(epi): one episode');
});

test('P6-C09: two episodes keep two D files in one envelope (the SP-02/SP-05/TS-07 reproducer)', () => {
  const { s, gs } = c09TwoEpisodes();
  assert.deepEqual(s.keys(), ['roomofprey6.save'], 'one storage key (the cloud-save allowlist keeps covering every byte)');
  const raw = c09Raw(s);
  assert.equal(raw.format, 'roomofprey6.save/2');
  assert.deepEqual(Object.keys(raw.dFiles).sort(), ['d_000', 'd_001']);
  const r0 = readRoP6Save(s, { epi: 0 });
  assert.equal(r0.gs.getSwitchEvent(100), 1, 'episode 0 keeps its own flags');
  assert.equal(r0.gs.getSwitchEvent(200), 0);
  assert.deepEqual(r0.map, { id: 100, sub: -1 });
  assert.equal(r0.savedAtMs, 1000);
  assert.equal(r0.vars[3], 7);
  assert.equal(r0.inv.length, 27);
  assert.equal(r0.hasD, true);
  assert.equal(r0.dName, 'd_000');
  assert.equal(r0.epi, 0);
  assert.equal(r0.dBytes.length, rop6DFileSize(gs), 'the decoded D payload rides back');
  const r1 = readRoP6Save(s, { epi: 1 });
  assert.equal(r1.gs.getSwitchEvent(100), 0);
  assert.equal(r1.gs.getSwitchEvent(200), 1);
  assert.deepEqual(r1.map, { id: 200, sub: -1 });
  assert.equal(r1.savedAtMs, 2000);
  assert.equal(r1.vars, null, 'episode 1 wrote no bank: nothing of episode 0 leaks in');
  assert.equal(r1.inv, null);
  const def = readRoP6Save(s);
  assert.equal(def.epi, 1, 'no explicit episode = the K-lane [GS+0xa] (Load(1,-1) @0x1e2d4c)');
  assert.equal(def.gs.getSwitchEvent(200), 1);
  assert.deepEqual(readRoP6SaveContinueEpis(s), [0, 1], 'IsExistContinueFile per episode');
  const none = readRoP6Save(s, { epi: 2 });
  assert.equal(none.hasD, false, 'an episode without a file has no Continue');
  assert.equal(none.dBytes, null);
  assert.deepEqual(readRoP6SaveContinueEpis(memStorage()), []);
});

test('P6-C09: A-only Save cases never touch any D file (SaveDFile runs for cases 0/1 only)', () => {
  const { s, gs } = c09TwoEpisodes();
  const before = JSON.stringify(c09Raw(s).dFiles);
  for (const c of [2, 3, 6, 7, 8, 9]) {
    gs.option[4] = 50 + c;
    writeRoP6Save(s, gs, c09Vm(9999), 5000 + c, { saveCase: c });
    assert.equal(JSON.stringify(c09Raw(s).dFiles), before, `case ${c} leaves every D file byte-identical (savedAtMs included)`);
  }
  writeRoP6Save(s, gs, c09Vm(9999), 6000, { saveASlots: ['tutorial', 'challenge', 'k'] });
  assert.equal(JSON.stringify(c09Raw(s).dFiles), before, 'the T37 trio leaves every D file alone');
  assert.deepEqual(readRoP6SaveContinueEpis(s), [0, 1]);
});

test('P6-C09: a case-0 write replaces only its own episode file', () => {
  const { s, gs } = c09TwoEpisodes();
  const d1 = JSON.stringify(c09Raw(s).dFiles.d_001);
  const d0 = JSON.stringify(c09Raw(s).dFiles.d_000);
  gs.setCurEpisodeIdx(0);
  gs.setSwitchEvent(300, 1);
  writeRoP6Save(s, gs, c09Vm(4000), 3000, { saveCase: 0, map: { id: 101, sub: -1 } });
  const raw = c09Raw(s);
  assert.equal(JSON.stringify(raw.dFiles.d_001), d1, 'episode 1 file byte-identical, savedAtMs included');
  assert.notEqual(JSON.stringify(raw.dFiles.d_000), d0, 'episode 0 file changed');
  assert.equal(raw.dFiles.d_000.savedAtMs, 3000);
  assert.deepEqual(readRoP6Save(s, { epi: 0 }).map, { id: 101, sub: -1 });
  assert.equal(raw.epi.n, 0, 'the K lane follows the written episode');
});

test('P6-C09: no-case writes and serialize-with-prior keep the other episodes; serialize without a prior yields one record', () => {
  const { s, gs } = c09TwoEpisodes();
  const d1 = JSON.stringify(c09Raw(s).dFiles.d_001);
  gs.setCurEpisodeIdx(0);
  writeRoP6Save(s, gs, c09Vm(7777), 4000); // the doSave / transfer-commit shape: no case
  assert.equal(JSON.stringify(c09Raw(s).dFiles.d_001), d1);
  assert.equal(c09Raw(s).dFiles.d_000.savedAtMs, 4000);
  const withPrior = serializeRoP6Save(gs, c09Vm(1), 5000, { prior: c09Raw(s) });
  assert.deepEqual(Object.keys(withPrior.dFiles).sort(), ['d_000', 'd_001']);
  assert.equal(JSON.stringify(withPrior.dFiles.d_001), d1);
  const alone = serializeRoP6Save(gs, c09Vm(1), 5000);
  assert.deepEqual(Object.keys(alone.dFiles), ['d_000'], 'a single record without a prior');
  // a corrupt/foreign prior counts as none
  const foreign = serializeRoP6Save(gs, c09Vm(1), 5000, { prior: { format: 'roomofprey5.save/1' } });
  assert.deepEqual(Object.keys(foreign.dFiles), ['d_000']);
});

test('P6-C09: a v1 single-slot envelope migrates at read time to the K-lane episode file (legacy: 1) and persists on the next write', () => {
  const gs = c09NewGs();
  gs.setCurEpisodeIdx(3);
  gs.setSwitchEvent(47, 1);
  const flat = rop6SaveSlotView(serializeRoP6Save(gs, c09Vm(2222), 4242, { map: { id: 7, sub: -1 } }));
  const v1 = {
    format: ROP6_SAVE_FORMAT_V1,
    a: flat.a,
    aGeometry: flat.aGeometry,
    epi: flat.epi,
    d: c09B64(saveRoP6DData(gs)),
    vm: flat.vm,
    vmFormat: ROP6_PLAY_POS_FORMAT,
    savedAtMs: 4242,
    map: c09B64(rop6EncodeMapTail({ id: 7, sub: -1 })),
  };
  const key = `${ROP6_SAVE_NS}save`;
  const s = memStorage();
  s.setItem(key, JSON.stringify(v1));
  const rd = readRoP6Save(s);
  assert.equal(rd.dName, 'd_003');
  assert.equal(rd.epi, 3);
  assert.equal(rd.dLegacy, true);
  assert.equal(rd.gs.getSwitchEvent(47), 1);
  assert.deepEqual(rd.map, { id: 7, sub: -1 });
  assert.equal(rd.savedAtMs, 4242);
  assert.deepEqual(readRoP6SaveContinueEpis(s), [3]);
  assert.equal(s.getItem(key), JSON.stringify(v1), 'a read never rewrites the stored value');
  // the first write of any kind persists the migrated record verbatim (+ legacy: 1)
  const live = c09NewGs();
  live.setCurEpisodeIdx(3);
  writeRoP6Save(s, live, c09Vm(1), 9, { saveCase: 3 });
  let raw = c09Raw(s);
  assert.equal(raw.format, 'roomofprey6.save/2');
  assert.deepEqual(raw.dFiles.d_003, { savedAtMs: 4242, d: v1.d, vm: v1.vm, vmFormat: ROP6_PLAY_POS_FORMAT, map: v1.map, legacy: 1 });
  // a case-0 write in episode 1 adds d_001 and keeps d_003 (still legacy)
  live.setCurEpisodeIdx(1);
  writeRoP6Save(s, live, c09Vm(1), 10, { saveCase: 0 });
  raw = c09Raw(s);
  assert.deepEqual(Object.keys(raw.dFiles).sort(), ['d_001', 'd_003']);
  assert.equal(raw.dFiles.d_003.legacy, 1);
  assert.equal(raw.dFiles.d_001.legacy, undefined, 'a fresh write is a current-format record');
  // v1 variants
  assert.deepEqual(rop6NormalizeSaveEnvelope({ ...v1, d: null, vm: '', map: undefined }).dFiles, {}, 'a B001 A-only v1 envelope has no D file');
  const noEpi = { ...v1 };
  delete noEpi.epi;
  assert.deepEqual(Object.keys(rop6NormalizeSaveEnvelope(noEpi).dFiles), ['d_-01'], 'no K episode -> d_-01');
  const mapOnly = { ...v1, d: null };
  s.setItem(key, JSON.stringify(mapOnly));
  assert.deepEqual(readRoP6SaveMapTail(s), { id: 7, sub: -1 }, 'a v1 record with only a Map leg exists');
  assert.deepEqual(readRoP6SaveContinueEpis(s), [], 'but it is no Continue file (no D payload)');
  assert.equal(readRoP6Save(s).hasD, false);
});

test('P6-C09: shape beats the format string; a foreign family still refuses', () => {
  const gs = c09NewGs();
  gs.setSwitchEvent(47, 1);
  const flat = rop6SaveSlotView(serializeRoP6Save(gs, c09Vm(1), 77));
  const s = memStorage();
  // `/2` with top-level d and no dFiles = a v1 shape (what an intermediate writer would produce)
  s.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify({ ...flat, format: 'roomofprey6.save/2' }));
  const rd = readRoP6Save(s);
  assert.equal(rd.hasD, true);
  assert.equal(rd.dLegacy, true);
  assert.equal(rd.gs.getSwitchEvent(47), 1);
  s.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify({ format: 'roomofprey5.save/1' }));
  assert.throws(() => readRoP6Save(s), /foreign/);
  assert.throws(() => installRoP6Save({ format: 'roomofprey5.save/1' }), /is not roomofprey6/);
  assert.equal(readRoP6SaveMapTail(s), null);
});

test('P6-C09: the stored tails (map/vars/inv) are per episode and never throw', () => {
  const { s } = c09TwoEpisodes();
  assert.deepEqual(readRoP6SaveMapTail(s, 0), { id: 100, sub: -1 });
  assert.deepEqual(readRoP6SaveMapTail(s, 1), { id: 200, sub: -1 });
  assert.equal(readRoP6SaveMapTail(s, 5), null);
  assert.deepEqual(readRoP6SaveMapTail(s), { id: 200, sub: -1 }, 'default = the K-lane episode');
  assert.equal(readRoP6SaveVarsTail(s, 0)[3], 7);
  assert.equal(readRoP6SaveVarsTail(s, 1), null);
  assert.equal(readRoP6SaveInvTail(s, 0).length, 27);
  assert.equal(readRoP6SaveInvTail(s, 1), null);
  assert.equal(readRoP6SaveInvTail(s, 5), null);
  const bad = memStorage();
  bad.setItem(`${ROP6_SAVE_NS}save`, 'not json {{{');
  for (const read of [readRoP6SaveMapTail, readRoP6SaveVarsTail, readRoP6SaveInvTail, readRoP6SaveContinueEpis]) {
    assert.doesNotThrow(() => read(bad, 0));
  }
  assert.equal(readRoP6SaveMapTail(bad, 0), null);
  assert.deepEqual(readRoP6SaveContinueEpis(bad), []);
});

test('P6-C09: the game-root helpers expose the A file + one d_%03d per episode', () => {
  const { s } = c09TwoEpisodes();
  const env = c09Raw(s);
  assert.deepEqual(rop6SaveGameList(env), ['a', 'd_000', 'd_001']);
  assert.equal(rop6SaveGameRead(env, 'a'), env.a);
  assert.equal(rop6SaveGameRead(env, 'd_001'), env.dFiles.d_001.d);
  assert.equal(rop6SaveGameRead(env, 'd_009'), null);
  const wrote = rop6SaveGameWrite(env, 'd_012', 'QUJD', 99);
  assert.deepEqual(wrote.dFiles.d_012, { savedAtMs: 99, d: 'QUJD' }, 'a whole new file: no stale tails');
  assert.deepEqual(rop6SaveGameList(wrote), ['a', 'd_000', 'd_001', 'd_012']);
  assert.equal(JSON.stringify(wrote.dFiles.d_000), JSON.stringify(env.dFiles.d_000), 'the other files are kept');
  const rewrite = rop6SaveGameWrite(env, 'd_000', 'QUJD', 50);
  assert.deepEqual(rewrite.dFiles.d_000, { savedAtMs: 50, d: 'QUJD' }, 'a rewritten file drops its old map/vars/inv/vm');
  assert.equal(rop6SaveGameWrite(env, 'a', 'WFla').a, 'WFla');
  assert.throws(() => rop6SaveGameWrite(env, 'a_031', 'QUJD'), /rop6-transfer-bad-game-rel:a_031/);
  assert.throws(() => rop6SaveGameWrite(env, 'x', 'QUJD'), /rop6-transfer-bad-game-rel:x/);
  const cleared = rop6SaveGameClear(env);
  assert.deepEqual(cleared.dFiles, {});
  assert.equal('a' in cleared, false);
  assert.deepEqual(cleared.epi, env.epi, 'the other shared keys stay (as the DC store clear did)');
  assert.deepEqual(rop6SaveGameList(cleared), []);
  const miss = rop6SaveSlotView(env, 9);
  assert.equal(miss.d, null);
  assert.equal(miss.savedAtMs, null);
  assert.equal(miss.format, ROP6_SAVE_FORMAT_V1);
  assert.equal(rop6NormalizeSaveEnvelope(JSON.stringify(env)).dFiles.d_000.savedAtMs, 1000, 'normalize accepts a JSON string');
  const snap = rop6SaveGameSnapshot(env);
  assert.equal(snap.hasEnvelope, true);
  const partial = rop6SaveGameWrite(cleared, 'a', 'WFla', 777);
  const restored = rop6SaveGameRestore(partial, snap);
  assert.deepEqual(restored, env, 'snapshot/restore preserves every episode D record (map/vars/inv/vm/savedAtMs) and shared lanes');
  assert.equal(JSON.stringify(restored), JSON.stringify(env), 'restored envelope serialises with identical key order');
  assert.equal(rop6SaveGameRestore(partial, rop6SaveGameSnapshot(null)), null, 'restoring an empty snapshot clears a partial envelope');
});

test('P6-C08 S1: every slot-4 write assembles SaveLastDSaveInfo from live state; A-only cases keep the stored body', () => {
  const s = memStorage();
  const gs = c09NewGs();
  gs.setCurEpisodeIdx(2);
  gs.setEpiState(2, 3, 0);
  const slot4 = () => Buffer.from(c01SlotBytes(gs, c09Raw(s), 'lastDSaveInfo')).toString('hex');
  writeRoP6Save(s, gs, new Uint8Array(0), 1700000000123, { saveCase: 0 });
  assert.equal(slot4(), '0102000000017b68e5cf8b010000', 'flag 01; i32 2; u8 (GetEpiState(2)==3) = 1; i64 ms LE');
  assert.deepEqual(gs.lastDSave, { epi: 2, flag: 1, timestamp: 1700000000123 });
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 2, clear: 1, ts: 1700000000123 }, 'd_002 was just written');
  const rec0 = gs.getLastSaveEpiNumAndClear();
  for (const [t, extra] of [[2000, { saveCase: 2 }], [3000, { saveCase: 3 }], [4000, { saveCase: 1 }], [4500, { saveASlots: ['tutorial', 'challenge', 'k'] }]]) {
    writeRoP6Save(s, gs, new Uint8Array(0), t, extra);
    assert.equal(slot4(), '0102000000017b68e5cf8b010000', 'unchanged (case 1 writes no A @0x1f0c56-0x1f0c6a; cases 2/3 and the T37 trio do not list slot 4)');
    assert.deepEqual(gs.getLastSaveEpiNumAndClear(), rec0);
  }
  writeRoP6Save(s, gs, new Uint8Array(0), 5555, {});
  assert.equal(slot4(), '010200000001b315000000000000');
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 2, clear: 1, ts: 5555 });
  gs.setCurEpisodeIdx(3);
  writeRoP6Save(s, gs, new Uint8Array(0), 7777, { saveCase: 0 });
  assert.equal(slot4(), '010300000000611e000000000000');
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 3, clear: 0, ts: 7777 });
  assert.deepEqual(readRoP6Save(s).gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 3, clear: 0, ts: 7777 }, "the boot's LoadLastDSaveInfo");
  assert.equal(rop6LastDSaveInfo(gs, Number.NaN).timestamp, 0);
});

test('P6-C08 S2: LoadLastDSaveInfo at install — init leg, IsThisEpisodeNum, existence by sxtb, clear = (byte == 1), K-only installs leave it', () => withStrictPolicy(() => {
  const KEY = `${ROP6_SAVE_NS}save`;
  const s0 = memStorage();
  const g0 = c09NewGs();
  g0.setCurEpisodeIdx(1);
  writeRoP6Save(s0, g0, new Uint8Array(0), 10, { saveCase: 3 });
  assert.deepEqual(readRoP6Save(s0).gs.getLastSaveEpiNumAndClear(), { present: 0, epi: -1, clear: 0, ts: 0 });
  assert.deepEqual(c09NewGs().getLastSaveEpiNumAndClear(), { present: 0, epi: -1, clear: 0, ts: 0 });
  const putSlot4 = (st, g, epi, flag, ts) => {
    const env = c09Raw(st);
    const a = rop6B64ToBytes(env.a);
    const off = rop6SfAOffset(g, 4);
    a[off] = 1;
    const dv = new DataView(a.buffer, a.byteOffset, a.byteLength);
    dv.setInt32(off + 1, epi, true);
    a[off + 5] = flag;
    dv.setBigInt64(off + 6, BigInt(ts), true);
    env.a = c09B64(a);
    st.setItem(KEY, JSON.stringify(env));
  };
  const s = memStorage();
  const g = c09NewGs();
  g.setCurEpisodeIdx(0);
  writeRoP6Save(s, g, new Uint8Array(0), 100, { saveCase: 0 });
  const rd = () => readRoP6Save(s).gs.getLastSaveEpiNumAndClear();
  putSlot4(s, g, 201, 1, 9);
  assert.deepEqual(rd(), { present: 0, epi: -1, clear: 0, ts: 0 }, 'IsThisEpisodeNum: cmp #0xc8; hi @0x1a151c');
  putSlot4(s, g, 200, 1, 9);
  assert.deepEqual(rd(), { present: 0, epi: 200, clear: 1, ts: 9 }, 'valid, epi stored @0x1a4234; IsExistContinueFile(sxtb 200 = -56) finds no d_-56');
  const env2 = c09Raw(s);
  env2.dFiles['d_-56'] = env2.dFiles.d_000;
  s.setItem(KEY, JSON.stringify(env2));
  assert.deepEqual(rd(), { present: 1, epi: 200, clear: 1, ts: 9 });
  putSlot4(s, g, 0, 2, 9);
  assert.deepEqual(rd(), { present: 1, epi: 0, clear: 0, ts: 9 }, 'clear = (byte == 1) @0x1f078c-0x1f0796');
  putSlot4(s, g, 0, 1, 9);
  removeEpisodeCheckpoint(s, 0);
  assert.deepEqual(rd(), { present: 0, epi: 0, clear: 1, ts: 9 }, 'the slot survives, the file does not');
  const live = c09NewGs();
  live.setLastSaveEpiNumAndClear(1, 5, 1, 42, () => true);
  installRoP6Save(c09Raw(s), { into: live, aSlots: ['k'] });
  assert.deepEqual(live.getLastSaveEpiNumAndClear(), { present: 1, epi: 5, clear: 1, ts: 42 }, 'Load case 1 reads LoadAData(3) only @0x1f0de6');
}));

test('P6-C08 S3: a slot the port wrote before C08 (all-zero body) reads as the K-lane episode\'s record; the next slot-4 write replaces it', () => {
  const KEY = `${ROP6_SAVE_NS}save`;
  const build = ({ withSavedAtMs = true, withD = true, withEpi = true, cleared = false } = {}) => {
    const g = c09NewGs();
    g.setCurEpisodeIdx(3);
    if (cleared) g.setEpiState(3, 3, 0);
    return {
      format: ROP6_SAVE_FORMAT_V1,
      a: c09B64(saveRoP6AFile(g)),
      aGeometry: { kLen: g.kData.length, charCount: 2 },
      ...(withEpi ? { epi: { n: 3, s: c09B64(g.epiStates) } } : {}),
      d: withD ? c09B64(saveRoP6DData(g)) : null,
      vm: '',
      vmFormat: ROP6_PLAY_POS_FORMAT,
      ...(withSavedAtMs ? { savedAtMs: 4242 } : {}),
    };
  };
  const load = (v1) => {
    const s = memStorage();
    s.setItem(KEY, JSON.stringify(v1));
    return { s, rd: readRoP6Save(s) };
  };
  const first = load(build());
  assert.deepEqual(first.rd.gs.lastDSave, { epi: 0, flag: 0, timestamp: 0 });
  assert.deepEqual(first.rd.gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 3, clear: 0, ts: 4242 });
  assert.deepEqual(load(build({ withSavedAtMs: false })).rd.gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 3, clear: 0, ts: null });
  assert.deepEqual(load(build({ withD: false })).rd.gs.getLastSaveEpiNumAndClear(), { present: 0, epi: 3, clear: 0, ts: null });
  assert.deepEqual(load(build({ withEpi: false })).rd.gs.getLastSaveEpiNumAndClear(), { present: 0, epi: -1, clear: 0, ts: 0 });
  assert.equal(load(build({ cleared: true })).rd.gs.getLastSaveEpiNumAndClear().clear, 1);
  const g2 = c09NewGs();
  g2.setCurEpisodeIdx(3);
  writeRoP6Save(first.s, g2, new Uint8Array(0), 5000, { saveCase: 0 });
  assert.deepEqual(readRoP6Save(first.s).gs.lastDSave, { epi: 3, flag: 0, timestamp: 5000 });
});

test('P6-C08 S4: removeEpisodeCheckpoint = DeleteDFile(epi, false): only that episode\'s record goes; shared lanes and other files stay byte-identical; never throws', () => {
  const KEY = `${ROP6_SAVE_NS}save`;
  const { s } = c09TwoEpisodes();
  const before = c09Raw(s);
  assert.deepEqual(removeEpisodeCheckpoint(s, 0), { removed: true, dName: 'd_000' });
  const after = c09Raw(s);
  assert.deepEqual(Object.keys(after.dFiles), ['d_001']);
  assert.deepEqual(after.dFiles.d_001, before.dFiles.d_001);
  for (const k of Object.keys(before)) {
    if (k === 'dFiles') continue;
    assert.deepEqual(after[k], before[k], `${k} stays`);
  }
  assert.deepEqual(readRoP6SaveContinueEpis(s), [1]);
  const rawStr = s.getItem(KEY);
  assert.deepEqual(removeEpisodeCheckpoint(s, 0), { removed: false, dName: 'd_000', skip: 'rop6-delete-d-no-file' });
  assert.equal(s.getItem(KEY), rawStr);
  assert.equal(removeEpisodeCheckpoint(memStorage(), 0).skip, 'rop6-delete-d-no-envelope');
  const foreign = memStorage();
  foreign.setItem(KEY, JSON.stringify({ format: 'roomofprey5.save/1' }));
  assert.equal(removeEpisodeCheckpoint(foreign, 0).skip, 'rop6-delete-d-foreign-envelope');
  assert.equal(foreign.getItem(KEY), JSON.stringify({ format: 'roomofprey5.save/1' }));
  assert.equal(removeEpisodeCheckpoint(null, 0).refusal, 'rop6-delete-d-no-storage');
  const { s: sThrow } = c09TwoEpisodes();
  const throwing = { getItem: (k) => sThrow.getItem(k), setItem: () => { throw new Error('boom'); } };
  assert.match(removeEpisodeCheckpoint(throwing, 0).refusal, /^rop6-delete-d-write-failed:/);
  assert.equal(rop6DeleteDFileName(0), 'd_000');
  assert.equal(rop6DeleteDFileName(-1), 'd_-01');
  assert.equal(rop6DeleteDFileName(-100), 'd_-100');
  assert.equal(rop6DeleteDFileName(200), 'd_200');
  assert.equal(rop6DFileName(200), 'd_-56', 'ldrsh @0x198caa vs ldrsb @0x1f0c8e');
  const env200 = rop6SaveGameWrite(c09Raw(s), 'd_200', 'AAAA', 1);
  s.setItem(KEY, JSON.stringify(env200));
  assert.equal(removeEpisodeCheckpoint(s, 200).removed, true);
  const g = c09NewGs();
  g.setCurEpisodeIdx(3);
  const v1 = {
    format: ROP6_SAVE_FORMAT_V1,
    a: c09B64(saveRoP6AFile(g)),
    aGeometry: { kLen: g.kData.length, charCount: 2 },
    epi: { n: 3, s: c09B64(g.epiStates) },
    d: c09B64(saveRoP6DData(g)),
    vm: '',
    vmFormat: ROP6_PLAY_POS_FORMAT,
    savedAtMs: 4242,
  };
  const sv1 = memStorage();
  sv1.setItem(KEY, JSON.stringify(v1));
  assert.equal(removeEpisodeCheckpoint(sv1, 3).removed, true);
  const rawV1 = c09Raw(sv1);
  assert.equal(rawV1.format, 'roomofprey6.save/2');
  assert.deepEqual(rawV1.dFiles, {});
});

// ---------------------------------------------------------------------------
// [P6-C10] op198 = Tutorial::Run + SetSwitchExtra(0,id,1) + GameUtilSave::Save(2,-1,-1) +
// StartScriptNetwork(36) (THEATER case @0x19b54c). Save case 2 writes A{3,6}; the Extra pools ride
// the K payload (SaveKData memcpy 0x99 bytes from GS+0x31c0e @0x1a2572-0x1a2580), so the unlock
// survives a reload while every D file, the slot-4 body and the runtime last-save record stay.
// ---------------------------------------------------------------------------

const c10Native = () => {
  const bin = fs.readFileSync(THEATER);
  const load = elfFirstLoad(bin);
  const off = (va) => va - load.pVaddr + load.pOffset;
  const hex = (va, n) => bin.subarray(off(va), off(va) + n).toString('hex');
  /** THUMB-2 BL / B.W (T4) target at `pc`, or null. */
  const branchAt = (pc) => {
    const w1 = bin.readUInt16LE(off(pc));
    const w2 = bin.readUInt16LE(off(pc) + 2);
    if ((w1 & 0xf800) !== 0xf000 || ((w2 & 0xd000) !== 0xd000 && (w2 & 0xd000) !== 0x9000)) return null;
    const S = (w1 >> 10) & 1;
    let imm = (S << 24) | ((~(((w2 >> 13) & 1) ^ S) & 1) << 23) | ((~(((w2 >> 11) & 1) ^ S) & 1) << 22) | ((w1 & 0x3ff) << 12) | ((w2 & 0x7ff) << 1);
    if (S) imm -= 1 << 25;
    return (pc + 4 + imm) >>> 0;
  };
  return { bin, off, hex, branchAt };
};

test('P6-C10: op198 runs Save(2,-1,-1) between its unlock and its T36 send (THEATER @0x19b54c), byte-identical to the op116 Save leg', () => {
  const { bin, off, hex, branchAt } = c10Native();
  // SetThreadFunc level 2: the delta table @0x199544 is indexed by op - 0x3e (adr/ldr.w/add/bx @0x19953a)
  const caseOf = (op) => ((0x199544 + bin.readUInt32LE(off(0x199544 + 4 * (op - 0x3e)))) & ~1) >>> 0;
  assert.equal(caseOf(198), 0x19b54c, 'op198 -> entry 136 -> 0x19b54c');
  assert.equal(caseOf(116), 0x19b98c, 'op116 -> entry 54 -> 0x19b98c');
  assert.equal(branchAt(0x19b556), 0x1a56ec, 'Tutorial::Run(0x17, 0, 0, 0) comes first');
  assert.equal(hex(0x19b560, 4), 'bdf96820', 'ldrsh.w r2,[sp,#0x68]: the s16 id');
  assert.equal(branchAt(0x19b570), 0x1a2134, 'bl GameSwitch::SetSwitchExtra(0, id, 1, 1, 0)');
  assert.equal(hex(0x19b574, 4), 'dff83c3c', 'ldr.w r3,[pc,#0xc3c]');
  assert.equal(hex(0x19b98c, 4), 'dff82438', 'op116: ldr.w r3,[pc,#0x824]');
  const lit = (pc, imm) => ((pc + 4) & ~3) + imm;
  assert.equal(lit(0x19b574, 0xc3c), 0x19c1b4);
  assert.equal(lit(0x19b98c, 0x824), 0x19c1b4, 'both read the one GameUtilSave GOT literal');
  assert.equal(bin.readInt32LE(off(0x19c1b4)), -0x34c0, 'r5 0x9f2b60 - 0x34c0 = GOT 0x9ef6a0 = &Singleton<GameUtilSave>::_pInstance');
  assert.equal(hex(0x19b578, 6), '4ff0ff320221', 'mov.w r2,#-1; movs r1,#2');
  assert.equal(hex(0x19b990, 6), '4ff0ff320221', 'op116: the same two instructions');
  assert.equal(hex(0x19b582, 2), '1346', 'mov r3,r2: Save(2, -1, -1)');
  assert.equal(branchAt(0x19b584), 0x1f0c20, 'bl GameUtilSave::Save');
  assert.equal(branchAt(0x19b99c), 0x1f0c20, 'op116: bl GameUtilSave::Save');
  assert.equal(hex(0x19b588, 4), '20462421', 'mov r0,r4; movs r1,#0x24: nothing between Save and the send');
  assert.equal(branchAt(0x19b58c), 0x198bbc, 'bl GameScript::StartScriptNetwork(36)');
  assert.equal(branchAt(0x19b590), 0x199270, 'b.w the common SetThreadFunc return (the op table park byte holds the wait)');
  // Save: the lock returns first (ldrb [r0,#0x36] @0x1f0c26, cbz @0x1f0c30, pop @0x1f0c32); case 2 = A{3,6}
  assert.equal(hex(0x1f0c26, 4), '90f83610');
  assert.equal(hex(0x1f0cb2, 2), '0321');
  assert.equal(branchAt(0x1f0cb4), 0x1f0830, 'SaveAData(3): the K payload');
  assert.equal(hex(0x1f0cba, 2), '0621');
  assert.equal(branchAt(0x1f0cbc), 0x1f0830, 'SaveAData(6): the tutorial lane');
  assert.deepEqual(rop6SaveCaseDef(2), { writeD: false, aSlots: ['k', 'tutorial'] });
  // SaveKData: memcpy(buf, GS+0x31c0e, 0x99) = the three 51-byte Extra pools
  assert.equal(hex(0x1a2572, 12), '41f60e41c0f2030171189922', 'movw r1,#0x1c0e; movt r1,#3; adds r1,r6,r1; movs r2,#0x99');
});

test('P6-C10: a Save case 2 write carries the Extra pools (op198 id 17): the unlock reloads; every D file, the slot-4 body and the runtime record stay', () => {
  const { s, gs } = c09TwoEpisodes();
  const before = c09Raw(s);
  const rec0 = gs.getLastSaveEpiNumAndClear();
  const slotHex = (env, name) => Buffer.from(c01SlotBytes(gs, env, name)).toString('hex');
  assert.equal(Array.isArray(before.ext), false, 'no unlock yet: the ext carry is absent (fresh pools)');
  assert.equal(gs.setSwitchExtra(0, 17, 1, [103, 30, 30]), true, 'SetSwitchExtra(kind 0, id 17, 1): the first unlock lands');
  writeRoP6Save(s, gs, c09Vm(9999), 5000, { saveCase: 2 });
  const after = c09Raw(s);
  assert.equal(JSON.stringify(after.dFiles), JSON.stringify(before.dFiles), 'both D files byte-identical (case 2 calls no SaveDFile)');
  assert.equal(slotHex(after, 'lastDSaveInfo'), slotHex(before, 'lastDSaveInfo'), 'slot 4 is not a case-2 slot');
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), rec0, 'no SetLastSaveEpiNumAndClear after a case-2 write');
  assert.deepEqual([c01SlotBytes(gs, after, 'k')[0], c01SlotBytes(gs, after, 'tutorial')[0]], [1, 1], 'the A{3,6} flags');
  const pools = after.ext.map((p) => rop6B64ToBytes(p));
  assert.deepEqual(pools.map((p) => p.length), [51, 51, 51], 'three 51-byte pools (0x99 = 3 x 51)');
  assert.equal(pools[0][4], 0x10, 'Set2BitSwitch @0x1a0e94: byte 17 >> 2 = 4, pair 1: 1 << (3 - 1) * 2 = 0x10');
  assert.equal(pools.flatMap((p) => [...p]).filter((v) => v !== 0).length, 1, 'nothing else is set');
  const back = readRoP6Save(s);
  assert.equal(back.gs.getSwitchExtra(0, 17), 1, 'the reload reads ending 17 unlocked');
  assert.equal(back.hasD, true, 'the K-lane episode (1) still owns its Continue file');
  assert.deepEqual(readRoP6SaveContinueEpis(s), [0, 1]);
  // A repeated op198 on the same id: SetSwitchExtra skips (cur > 0 and value == 1) but the Save
  // still runs (no branch between the two calls); the stored byte stays 0x10.
  assert.equal(gs.setSwitchExtra(0, 17, 1, [103, 30, 30]), false);
  writeRoP6Save(s, gs, c09Vm(9999), 6000, { saveCase: 2 });
  assert.equal(rop6B64ToBytes(c09Raw(s).ext[0])[4], 0x10);
  assert.equal(JSON.stringify(c09Raw(s).dFiles), JSON.stringify(before.dFiles));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop6-savearchive.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-savearchive", async () => {
/** RoP6 save-archive proof: the bridge's SaveArchive @044c40-@046d0c, device-exact.
 *
 * [p6-DC]. Owns ONLY this file. Pins the 56 dex-verbatim strings (one digest
 * over all rows, computed from strings machine-checked against classes.dex),
 * the codecs (sha256 vs node:crypto, b64url vs Buffer), every import-gate
 * rejection with its dex string, export through the real deflate codec
 * (import of a real export rejects E_NOT_ALLOWED, device-exact — only
 * game-only archives stage), and apply's backup-first + rollback +
 * capability refusals over in-memory root stores.
 */


const B = (s) => Buffer.from(String(s), 'utf8');
const U8 = (s) => new Uint8Array(Buffer.from(String(s), 'utf8'));
const shaNode = (b) => crypto.createHash('sha256').update(b).digest('hex');

test('archive strings: 56 dex-verbatim rows (digest + spots)', () => {
  const keys = Object.keys(ROP6_ARCHIVE_STRINGS);
  assert.equal(keys.length, 56);
  const joined = keys.map((k) => `${k}=${ROP6_ARCHIVE_STRINGS[k].text}`).join('|');
  assert.equal(shaNode(B(joined)), '8af282954936a4c51efeb0e95ce3ee3cc5d9cef4cc43ac794027b192872794c3');
  assert.equal(Buffer.from(joined, 'utf8').length, 2841);
  assert.equal(ROP6_ARCHIVE_MAGIC, 'CITYOFMIST2_SAVE_EXPORT_V1');
  assert.equal(
    ROP6_ARCHIVE_STRINGS.MAGIC_HEAD.text,
    'CITYOFMIST2_SAVE_EXPORT_V1\ngame=cityofmist2\nformatVersion=1\nsaveSchema=1\nminReaderSchema=1\nportVersion=',
  );
  assert.equal(ROP6_ARCHIVE_STRINGS.E_NOT_SAVE.text, '회색도시 2 세이브 파일이 아닙니다.');
  assert.equal(ROP6_ARCHIVE_STRINGS.S_COUNT.text, '개\n용량: ');
  assert.deepEqual(ROP6_ARCHIVE_ROOTS, ['files', 'shared_prefs', 'databases', 'game']);
});

test('codecs: sha256 matches node:crypto (incl. block edges)', () => {
  const cases = ['', 'abc', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'w'.repeat(119)];
  for (const c of cases) {
    assert.equal(rop6ArchiveSha256Hex(U8(c)), shaNode(B(c)), `sha256(${JSON.stringify(c.slice(0, 8))}..len${c.length})`);
  }
  const rnd = crypto.randomBytes(2000);
  assert.equal(rop6ArchiveSha256Hex(new Uint8Array(rnd)), shaNode(rnd));
  assert.equal(rop6ArchiveSha256Hex(U8('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('codecs: crc32 of 123456789 + empty', () => {
  assert.equal(rop6ArchiveCrc32(U8('123456789')), 0xcbf43926);
  assert.equal(rop6ArchiveCrc32(new Uint8Array(0)), 0);
});

test('codecs: b64url round-trips + JDK decode rules', () => {
  for (let len = 0; len < 12; len += 1) {
    const bytes = new Uint8Array(crypto.randomBytes(Math.max(1, len)));
    const enc = rop6ArchiveB64UrlEncode(len === 0 ? new Uint8Array(0) : bytes);
    assert.equal(enc, Buffer.from(len === 0 ? new Uint8Array(0) : bytes).toString('base64url'));
    assert.deepEqual(rop6ArchiveB64UrlDecode(enc), len === 0 ? new Uint8Array(0) : bytes);
  }
  assert.throws(() => rop6ArchiveB64UrlDecode('ab$c'), (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.key === 'E_ENTRY');
  assert.throws(() => rop6ArchiveB64UrlDecode('abcde'), (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.key === 'E_ENTRY');
  assert.deepEqual(rop6ArchiveB64UrlDecode('YWI='), U8('ab'));
  assert.deepEqual(rop6ArchiveB64UrlDecode('YQ=='), U8('a'));
  assert.equal(rop6ArchiveUtf8Text(new Uint8Array([0xff, 0xfe])), '\ufffd\ufffd');
});

test('codecs: b64 carriers round-trip, null on bad input', () => {
  const bytes = new Uint8Array(crypto.randomBytes(100));
  const enc = rop6ArchiveB64Encode(bytes);
  assert.equal(enc, Buffer.from(bytes).toString('base64'));
  assert.deepEqual(rop6ArchiveB64Decode(enc), bytes);
  assert.equal(rop6ArchiveB64Decode('!!!'), null);
  assert.equal(rop6ArchiveB64Decode('abc'), null);
});

test('gate: guest save names', () => {
  assert.equal(rop6ArchiveIsGuestSaveName('a'), true);
  assert.equal(rop6ArchiveIsGuestSaveName('a_031'), true);
  assert.equal(rop6ArchiveIsGuestSaveName('d_0'), true);
  assert.equal(rop6ArchiveIsGuestSaveName('d_031'), true);
  for (const bad of ['d_', 'd', 'd_12a', 'a_03', 'A', 'a_031 ', '', 'd_-1', null]) {
    assert.equal(rop6ArchiveIsGuestSaveName(bad), false, JSON.stringify(bad));
  }
});

test('gate: excluded runtime files', () => {
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/last_http_error.txt'), true);
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/last_runtime_error.txt'), true);
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/.inject-9/staged.zip'), true);
  // Any files/*.tmp matches the suffix rule (the real undo slot lives in
  // no_backup/, outside the roots, so it never reaches the collector).
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/save_undo.tmp'), true);
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/a.tmp'), true);
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/moderncity_state_v1.dat'), false);
});

test('gate: sha shape', () => {
  assert.equal(rop6ArchiveIsSha256('e'.repeat(64)), true);
  assert.equal(rop6ArchiveIsSha256('E'.repeat(64)), false);
  assert.equal(rop6ArchiveIsSha256('e'.repeat(63)), false);
  assert.equal(rop6ArchiveIsSha256('g'.repeat(64)), false);
});

test('gate: validatePath accepts legal, throws E_PATH on each shape', () => {
  assert.equal(rop6ArchiveValidatePath('manifest.txt'), 'manifest.txt');
  assert.equal(rop6ArchiveValidatePath('files/a b/c.dat'), 'files/a b/c.dat');
  assert.equal(rop6ArchiveValidatePath('x'.repeat(1024)), 'x'.repeat(1024));
  const bads = ['', 'x'.repeat(1025), '/a', '\\a', 'a\\b', 'a\0b', 'a//b', 'a/./b', 'a/../b', '..', '.', 'a\neb', 'a\x7fb', 'a\x80b', 'a\x9fb'];
  for (const bad of bads) {
    assert.throws(() => rop6ArchiveValidatePath(bad), (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.key === 'E_PATH', JSON.stringify(bad));
  }
  // A lone surrogate is NOT an ISO control: the device lets it through.
  assert.equal(rop6ArchiveValidatePath('files/\ud800.dat'), 'files/\ud800.dat');
  // U+00A0 is past the control range: allowed (explicit escape: the char is invisible).
  assert.equal(rop6ArchiveValidatePath('files/a\xa0b.dat'), 'files/a\xa0b.dat');

test('manifest: build layout is byte-exact (node:crypto oracle)', () => {
  const entries = [
    { path: 'files/moderncity_state_v1.dat', bytes: U8('moderncity_state_v1\nserial=7\n') },
    { path: 'game/a', bytes: new Uint8Array([1, 2, 3, 4]) },
  ];
  const text = rop6ArchiveBuildManifest(entries, { archiveType: 'save', createdUtc: '2026-09-28T04:00:00Z', portVersion: 'roomofprey-web/6' });
  const b64 = (s) => Buffer.from(s, 'utf8').toString('base64url');
  const expected = 'CITYOFMIST2_SAVE_EXPORT_V1\ngame=cityofmist2\nformatVersion=1\nsaveSchema=1\nminReaderSchema=1\nportVersion=roomofprey-web/6\n'
    + 'archiveType=save\ncreatedUtc=2026-09-28T04:00:00Z\nfileCount=2\n'
    + `entry=${b64('files/moderncity_state_v1.dat')}\t29\t${shaNode(B('moderncity_state_v1\nserial=7\n'))}\n`
    + `entry=${b64('game/a')}\t4\t${shaNode(Buffer.from([1, 2, 3, 4]))}\n`;
  assert.equal(text, expected);
  // Both files/* and game/* are allowed by isAllowedPayload (Dalvik if-nez @044e46).
  const parsedFull = rop6ArchiveParseManifest(text);
  assert.equal(parsedFull.metadata.fileCount, 2);
  assert.equal(parsedFull.entries.length, 2);
  const gameOnly = rop6ArchiveBuildManifest([{ path: 'game/a', bytes: new Uint8Array([1, 2, 3, 4]) }], { archiveType: 'save', createdUtc: '2026-09-28T04:00:00Z', portVersion: 'roomofprey-web/6' });
  const parsed = rop6ArchiveParseManifest(gameOnly);
  assert.deepEqual(parsed.metadata, {
    formatVersion: 1, saveSchema: 1, minReaderSchema: 1, game: 'cityofmist2',
    archiveType: 'save', createdUtc: '2026-09-28T04:00:00Z', fileCount: 1, portVersion: 'roomofprey-web/6',
  });
  assert.equal(parsed.entries.length, 1);
});

test('manifest: every rejection with its dex key', () => {
  const good = (over = {}) => {
    const m = rop6ArchiveBuildManifest([{ path: 'game/a', bytes: U8('A') }], { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' });
    return m;
  };
  const goodText = good();
  const Tamper = (fn, key) => {
    const lines = goodText.split('\n');
    assert.throws(() => rop6ArchiveParseManifest(fn(lines).join('\n')), (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.key === key, key);
  };
  assert.throws(() => rop6ArchiveParseManifest('a\nb\nc'), (e) => e.key === 'E_NOT_SAVE');
  Tamper((l) => (l[0] = 'NOPE', l), 'E_NOT_SAVE');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = 'entry=only-two\tparts', l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = 'entry=!!!\t1\t' + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('../x', 'utf8').toString('base64url')}\t1\t` + 'e'.repeat(64), l), 'E_PATH');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('other/x', 'utf8').toString('base64url')}\t1\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/not_save', 'utf8').toString('base64url')}\t1\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => { const i = l.indexOf(l.find((x) => x.startsWith('entry='))); l.splice(i + 1, 0, l[i]); return l; }, 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/a', 'utf8').toString('base64url')}\tnan\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/a', 'utf8').toString('base64url')}\t-1\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/a', 'utf8').toString('base64url')}\t67108865\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/a', 'utf8').toString('base64url')}\t1\tzzz`, l), 'E_ENTRY');
  Tamper((l) => (l.push('no-equals-here'), l), 'E_ENTRY');
  Tamper((l) => (l.push('game=cityofmist2'), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf('formatVersion=1')] = 'formatVersion=2', l), 'E_VERSION');
  Tamper((l) => (l[l.indexOf('saveSchema=1')] = 'saveSchema=0', l), 'E_NEWER');
  Tamper((l) => (l[l.indexOf('saveSchema=1')] = 'saveSchema=1001', l), 'E_NEWER');
  Tamper((l) => (l[l.indexOf('minReaderSchema=1')] = 'minReaderSchema=2', l), 'E_NEWER');
  Tamper((l) => l.filter((x) => !x.startsWith('game=')), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('game=cityofmist2')] = 'game=other', l), 'E_FOREIGN_GAME');
  Tamper((l) => l.filter((x) => !x.startsWith('archiveType=')), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('archiveType=save')] = 'archiveType=log', l), 'E_BAD_TYPE');
  Tamper((l) => l.filter((x) => !x.startsWith('createdUtc=')), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('createdUtc=2026-09-28T04:00:00Z')] = `createdUtc=${'x'.repeat(65)}`, l), 'E_LIST_INFO');
  Tamper((l) => l.filter((x) => !x.startsWith('fileCount=')), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('fileCount=1')] = 'fileCount=zzz', l), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('fileCount=1')] = 'fileCount=2', l), 'E_LIST');
  // Empty lines skip; CRLF tolerated; untrimmed values fail the equals.
  const withBlanks = goodText.replace('fileCount=1\n', 'fileCount=1\n\n');
  assert.equal(rop6ArchiveParseManifest(withBlanks).entries.length, 1);
  assert.equal(rop6ArchiveParseManifest(goodText.split('\n').join('\r\n')).entries.length, 1);
  Tamper((l) => (l[l.indexOf('game=cityofmist2')] = 'game= cityofmist2', l), 'E_FOREIGN_GAME');
  // metadataInteger: missing -> default, bad -> E_LIST_NUM.
  assert.equal(rop6ArchiveMetadataInteger(new Map(), 'saveSchema', 1), 1);
  assert.throws(() => rop6ArchiveMetadataInteger(new Map([['saveSchema', 'x']]), 'saveSchema', 1), (e) => e.key === 'E_LIST_NUM');
  assert.equal(rop6ArchiveMetadataInteger(new Map([['saveSchema', '7']]), 'saveSchema', 1), 7);
  // checkedTotal bounds.
  assert.equal(rop6ArchiveCheckedTotal(10, 5), 15);
  assert.throws(() => rop6ArchiveCheckedTotal(ROP6_ARCHIVE_MAX_TOTAL, 1), (e) => e.key === 'E_DATA_BIG');
});

test('display: utcNow/timestamp/displayTime/humanBytes/summary', () => {
  assert.match(rop6ArchiveUtcNow(new Date('2026-09-28T04:05:06Z')), /^2026-09-28T04:05:06Z$/);
  assert.equal(rop6ArchiveTimestamp(new Date('2026-09-28T04:05:06Z')), '20260928-130506');
  assert.equal(rop6ArchiveDisplayTime('2026-09-28T04:05:06Z'), '2026.09.28 13:05');
  assert.equal(rop6ArchiveDisplayTime('2026-09-28T20:00:00Z'), '2026.09.29 05:00');
  for (const bad of ['nope', '2026-13-01T00:00:00Z', '2026-02-30T00:00:00Z', '2026-09-28T24:00:00Z', '2026-09-28 04:05:06', '']) {
    assert.equal(rop6ArchiveDisplayTime(bad), bad, JSON.stringify(bad));
  }
  assert.equal(rop6ArchiveHumanBytes(0), '0 B');
  assert.equal(rop6ArchiveHumanBytes(1023), '1023 B');
  assert.equal(rop6ArchiveHumanBytes(1024), '1.0 KB');
  assert.equal(rop6ArchiveHumanBytes(1536), '1.5 KB');
  assert.equal(rop6ArchiveHumanBytes(1048576), '1.0 MB');
  assert.equal(rop6ArchiveSummary({ createdUtc: '2026-09-28T04:05:06Z', fileCount: 3, totalBytes: 2048 }), '저장 시각: 2026.09.28 13:05\n파일: 3개\n용량: 2.0 KB');
});

test('zip: write -> list -> read round-trips (deflated + stored)', async () => {
  const payload = U8('hello save archive '.repeat(40));
  const bytes = await rop6ArchiveZipWrite([
    { name: 'manifest.txt', bytes: U8('m') },
    { name: 'game/a', bytes: payload },
    { name: 'files/empty.dat', bytes: new Uint8Array(0) },
    { name: 'files/stored.dat', bytes: U8('raw'), method: 0 },
  ]);
  const list = rop6ArchiveZipList(bytes);
  assert.deepEqual(list.map((e) => e.name), ['manifest.txt', 'game/a', 'files/empty.dat', 'files/stored.dat']);
  assert.deepEqual(list.map((e) => e.method), [8, 8, 8, 0]);
  assert.equal(list[1].compSize < payload.length, true);
  for (const e of list) {
    const u8 = new Uint8Array(bytes);
    const time = u8[e.offset + 10] | (u8[e.offset + 11] << 8);
    const date = u8[e.offset + 12] | (u8[e.offset + 13] << 8);
    assert.equal(time, 0);
    assert.equal(date, 0);
  }
  assert.deepEqual(await rop6ArchiveZipReadEntry(bytes, list[1]), payload);
  assert.deepEqual(await rop6ArchiveZipReadEntry(bytes, list[2]), new Uint8Array(0));
  assert.deepEqual(await rop6ArchiveZipReadEntry(bytes, list[3]), U8('raw'));
  // zlib holds the other end: our deflate inflates, zlib's deflate reads.
  const zl = zlib.deflateRawSync(Buffer.from(payload));
  assert.deepEqual(await rop6ArchiveInflateRaw(new Uint8Array(zl)), payload);
  assert.deepEqual(zlib.inflateRawSync(Buffer.from(await rop6ArchiveDeflateRaw(payload))), Buffer.from(payload));
});

test('zip: 300 KiB random payloads pump without stalling (concurrent reader)', async () => {
  // Random bytes defeat the transform's queues: awaiting every write before
  // the first read deadlocks (the browser export busy-dialog stall).
  const big = new Uint8Array(crypto.randomBytes(300 * 1024));
  const deflated = await rop6ArchiveDeflateRaw(big);
  assert.deepEqual(await rop6ArchiveInflateRaw(deflated), big);
  assert.deepEqual(zlib.inflateRawSync(Buffer.from(deflated)), Buffer.from(big));
  const bytes = await rop6ArchiveZipWrite([
    { name: 'manifest.txt', bytes: U8('m') },
    { name: 'game/a', bytes: big },
  ]);
  const list = rop6ArchiveZipList(bytes);
  assert.deepEqual(await rop6ArchiveZipReadEntry(bytes, list[1]), big);
});

test('zip: structural failures refuse by name (JDK-text parity)', async () => {
  const bytes = await rop6ArchiveZipWrite([{ name: 'manifest.txt', bytes: U8('stored-payload'), method: 0 }]);
  assert.throws(() => rop6ArchiveZipList(new Uint8Array([1, 2, 3])), (e) => /bad-zip/.test(e.message));
  const noEnd = new Uint8Array(bytes.length - 1);
  noEnd.set(new Uint8Array(bytes).subarray(0, noEnd.length));
  assert.throws(() => rop6ArchiveZipList(noEnd), (e) => /bad-zip/.test(e.message));
  const list = rop6ArchiveZipList(bytes);
  await assert.rejects(rop6ArchiveZipReadEntry(bytes, { ...list[0], method: 12 }), (e) => e.message === 'invalid compression method');
  const tampered = new Uint8Array(bytes);
  tampered[42] ^= 0xff; // stored data starts at 30 + len('manifest.txt')
  const list2 = rop6ArchiveZipList(tampered);
  await assert.rejects(rop6ArchiveZipReadEntry(tampered, list2[0]), (e) => e.message === 'invalid entry CRC');
});

test('export works; import of a real export stages files/* and game/* (Dalvik @044e46)', async () => {
  assert.equal(ROP6_ARCHIVE_UNDO_NAME, 'cityofmist2_last_pre_import.zip');
  const collected = rop6ArchiveCollectPortFiles({
    gameA: U8('A-file-bytes'),
    gameD: U8('D-payload-bytes'),
    files: new Map([
      ['moderncity_state_v1.dat', U8('moderncity_state_v1\nserial=7\n')],
      ['roomofprey6.port.json', U8('{"format":"roomofprey6.save/1"}')],
      ['last_http_error.txt', U8('must be excluded')],
    ]),
  });
  assert.deepEqual(collected.map((e) => e.path), [
    'files/moderncity_state_v1.dat',
    'files/roomofprey6.port.json',
    'game/a',
    'game/d_0',
  ]);
  const out = await rop6ArchiveExportSave(collected, { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'roomofprey-web/6' });
  assert.equal(out.archiveType, 'save');
  assert.equal(out.fileCount, 4);
  const names = rop6ArchiveZipList(out.bytes).map((e) => e.name);
  assert.deepEqual(names, ['manifest.txt', ...collected.map((e) => e.path)]);
  // A real export carrying files/* + game/* stages cleanly (Dalvik if-nez @044e46 allows non-"game" ROOTS).
  const stagedFull = await rop6ArchiveStage(out.bytes);
  assert.equal(stagedFull.archiveType, 'save');
  assert.equal(stagedFull.fileCount, 4);
  assert.deepEqual([...stagedFull.files.keys()].sort(), [
    'files/moderncity_state_v1.dat',
    'files/roomofprey6.port.json',
    'game/a',
    'game/d_0',
  ]);
  // A game-only archive still stages cleanly too.
  const legal = await rop6ArchiveExportSave([
    { path: 'game/a', bytes: U8('A-file-bytes') },
    { path: 'game/d_0', bytes: U8('D-payload-bytes') },
  ], { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'roomofprey-web/6' });
  const staged = await rop6ArchiveStage(legal.bytes);
  assert.equal(staged.archiveType, 'save');
  assert.equal(staged.fileCount, 2);
  assert.equal(staged.files.get('game/a').length, U8('A-file-bytes').length);
  assert.ok(staged.summary().startsWith('저장 시각: 2026.09.28 13:00\n파일: 2개\n용량: '));
});

test('export: report appends diagnostics/log.txt last', async () => {
  const out = await rop6ArchiveExportSave([{ path: 'game/a', bytes: U8('A') }], {
    createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p', diagnostics: 'diag-text',
  });
  assert.equal(out.archiveType, 'report');
  const names = rop6ArchiveZipList(out.bytes).map((e) => e.name);
  assert.deepEqual(names, ['manifest.txt', 'game/a', 'diagnostics/log.txt']);
  const staged = await rop6ArchiveStage(out.bytes);
  assert.equal(staged.files.get('diagnostics/log.txt').length, 9);
});

test('import: every walk rejection with its dex key', async () => {
  const manifestFor = (files) => rop6ArchiveBuildManifest(files, { archiveType: 'save', createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' });
  const stored = (name, bytes) => ({ name, bytes, method: 0 });
  // Duplicate names (dirs count for dups too).
  {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      stored('game/a', U8('A')),
      stored('game/a', U8('A')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_DUP');
  }
  // Directory entries throw E_PATH (the trailing slash is an empty
  // segment under split-limit--1; the isDirectory leg is dead on device too).
  {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      { name: 'files/sub/', bytes: new Uint8Array(0), method: 0 },
      stored('game/a', U8('A')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_PATH');
  }
  // >4097 non-dir entries (manifest + 4097 files = 4098 counted).
  // Gate-legal game/d_N names: files/* would trip E_NOT_ALLOWED first.
  {
    const many = [];
    for (let i = 0; i < 4097; i += 1) many.push(stored(`game/d_${i}`, U8('x')));
    const manifest = rop6ArchiveBuildManifest(many.map((e, i) => ({ path: `game/d_${i}`, bytes: U8('x') })), { archiveType: 'save', createdUtc: 't', portVersion: 'p' });
    const zip = await rop6ArchiveZipWrite([stored('manifest.txt', U8(manifest)), ...many], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_TOO_MANY');
  }
  // Disallowed payload (allowlist before any byte is read): non-ROOTS paths
  // and non-guest-save names under game/ fail with E_NOT_ALLOWED (0x3223).
  for (const badName of ['other/x.bin', 'cache/x.dat', 'game/not_save', 'game/sub/a']) {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      stored(badName, U8('A')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_NOT_ALLOWED' && e.stringId === 0x3223, badName);
  }
  // Missing manifest.
  {
    const zip = await rop6ArchiveZipWrite([stored('game/a', U8('A'))], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_NO_MANIFEST');
  }
  // files.size != entries.size.
  {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      stored('game/a', U8('A')),
      stored('game/d_0', U8('D')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_LIST');
  }
  // Size / sha mismatch.
  {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      stored('game/a', U8('BB')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_ENTRY_MISMATCH');
  }
  // Per-file > 64 MiB (stored zeros: the walk trips before the manifest
  // is ever parsed, so the manifest bytes are filler).
  {
    const big = new Uint8Array(ROP6_ARCHIVE_MAX_FILE + 1);
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8('filler-manifest-never-parsed')),
      { name: 'game/a', bytes: big, method: 0 },
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_FILE_BIG');
  }
  // Manifest > 2 MiB.
  {
    const manifest = `CITYOFMIST2_SAVE_EXPORT_V1\npad=${'z'.repeat(ROP6_ARCHIVE_MAX_MANIFEST)}\n`;
    const zip = await rop6ArchiveZipWrite([stored('manifest.txt', U8(manifest))]);
    await assert.rejects(rop6ArchiveStage(zip), (e) => e.key === 'E_MANIFEST_BIG');
  }
  // Total > 256 MiB across files (one shared 60 MiB chunk, five entries;
  // gate-legal game/d_N names so the walk reaches the totals check).
  {
    const chunk = new Uint8Array(60 * 1024 * 1024);
    const entries = [stored('manifest.txt', U8('filler-manifest-never-parsed'))];
    for (let i = 0; i < 5; i += 1) entries.push({ name: `game/d_${i}`, bytes: chunk, method: 0 });
    const zip = await rop6ArchiveZipWrite(entries, { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_DATA_BIG');
  }
  // Export totals too (checkedTotal in writeSave refuses before zipping).
  {
    const chunk = new Uint8Array(60 * 1024 * 1024);
    const files = [];
    for (let i = 0; i < 5; i += 1) files.push({ path: `files/c${i}.dat`, bytes: chunk });
    const out = await rop6ArchiveExportSave(files, { createdUtc: 't', portVersion: 'p' }).catch((e) => e);
    assert.ok(out instanceof PackError && out.pack === 'rop6' && out.kind === 'archive' && out.key === 'E_DATA_BIG');
  }
});

test('apply: backup first, wholesale replace, undo restores, redo toggles', async () => {
  // Game-only stores/archives (device-legal payload): the apply mechanics
  // proof. Real exports carry files/* and never reach apply (E_NOT_ALLOWED).
  const mkStores = () => ({
    files: rop6ArchiveMapStore(),
    game: rop6ArchiveMapStore(new Map([['a', U8('A1')], ['d_0', U8('D1')]])),
    undo: rop6ArchiveSlotStore(),
  });
  const stores = mkStores();
  assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  // Export v1, mutate to v2, import v1 -> v1 is back, undo -> v2 is back.
  const v1 = await rop6ArchiveExportSave(rop6ArchiveCollectLive(stores), { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' });
  stores.game.write('a', U8('A2'));
  stores.game.write('d_0', U8('D2'));
  assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  const staged = await rop6ArchiveStage(v1.bytes);
  const applied = await rop6ArchiveApply(staged, stores, { createdUtc: '2026-09-28T05:00:00Z', portVersion: 'p' });
  assert.deepEqual([...applied.applied].sort(), ['game/a', 'game/d_0']);
  assert.deepEqual(stores.game.read('d_0'), U8('D1'));
  assert.deepEqual(stores.game.read('a'), U8('A1'));
  assert.equal(rop6ArchiveHasUndo(stores.undo), true);
  // The undo slot holds the pre-apply v2 state (backup FIRST, outside roots).
  const undo = await rop6ArchiveStageUndo(stores.undo);
  assert.equal(undo.files.get('game/d_0').length, U8('D2').length);
  await rop6ArchiveApply(undo, stores, { createdUtc: '2026-09-28T06:00:00Z', portVersion: 'p' });
  assert.deepEqual(stores.game.read('d_0'), U8('D2'));
  assert.equal(rop6ArchiveHasUndo(stores.undo), true);
  // Absent staged root wipes the live root (device wholesale replace).
  const onlyGame = await rop6ArchiveExportSave([{ path: 'game/a', bytes: U8('Ax') }], { createdUtc: 't', portVersion: 'p' });
  await rop6ArchiveApply(await rop6ArchiveStage(onlyGame.bytes), stores, { createdUtc: 't', portVersion: 'p' });
  assert.deepEqual(stores.files.list().sort(), []);
  assert.deepEqual(stores.game.read('a'), U8('Ax'));
});

test('apply: capability refusals touch nothing (no backup either)', async () => {
  const mkDeviceShaped = async (extraFiles) => {
    const files = [{ path: 'game/a', bytes: U8('A') }, ...extraFiles];
    const manifest = rop6ArchiveBuildManifest(files, { archiveType: 'save', createdUtc: 't', portVersion: 'p' });
    const zip = await rop6ArchiveZipWrite([
      { name: 'manifest.txt', bytes: U8(manifest) },
      ...files.map((f) => ({ name: f.path, bytes: f.bytes })),
    ]);
    return rop6ArchiveStage(zip);
  };
  // Disallowed roots outside ROOTS still reject at stage (E_NOT_ALLOWED);
  // shared_prefs/* and databases/* pass stage and refuse at apply-capability.
  {
    const files = [{ path: 'game/a', bytes: U8('A') }, { path: 'other/x.bin', bytes: U8('x') }];
    const manifest = rop6ArchiveBuildManifest(files, { archiveType: 'save', createdUtc: 't', portVersion: 'p' });
    const zip = await rop6ArchiveZipWrite([
      { name: 'manifest.txt', bytes: U8(manifest) },
      ...files.map((f) => ({ name: f.path, bytes: f.bytes })),
    ]);
    await assert.rejects(rop6ArchiveStage(zip), (e) => e.key === 'E_NOT_ALLOWED');
  }
  for (const extra of [
    [{ path: 'shared_prefs/x.xml', bytes: U8('x') }],
    [{ path: 'databases/x.db', bytes: U8('x') }],
  ]) {
    const staged = await mkDeviceShaped(extra);
    assert.ok(staged.fileCount >= 2, 'shared_prefs/databases pass allowlist stage');
    const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
    await assert.rejects(rop6ArchiveApply(staged, stores), (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.stringId === null && /rop6-savearchive-apply-refused/.test(e.message));
    assert.deepEqual(stores.game.read('a'), U8('keep'));
    assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  }
  // Defense-in-depth: a hand-built staged object carrying roots with no
  // port store still refuses at apply-capability before anything is touched
  // (no backup either). files/* is NOT in this set: the port files store
  // holds it, so only the staged gate (above) rejects it.
  for (const extra of [
    new Map([['game/a', U8('A')], ['shared_prefs/x.xml', U8('x')]]),
    new Map([['game/a', U8('A')], ['databases/x.db', U8('x')]]),
  ]) {
    const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
    await assert.rejects(rop6ArchiveApply({ files: extra }, stores), (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.stringId === null && /rop6-savearchive-apply-refused/.test(e.message));
    assert.deepEqual(stores.game.read('a'), U8('keep'));
    assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  }
  // game/a_031 passes the gate and refuses at apply-capability (no port slot; SP-11 is not part of P6-C09).
  for (const extra of [
    [{ path: 'game/a_031', bytes: U8('x') }],
  ]) {
    const staged = await mkDeviceShaped(extra);
    assert.ok(staged.fileCount >= 2, 'the gate accepts device-shaped payload');
    const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
    await assert.rejects(rop6ArchiveApply(staged, stores), (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.stringId === null && /rop6-savearchive-apply-refused/.test(e.message));
    assert.deepEqual(stores.game.read('a'), U8('keep'));
    assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  }
  // [P6-C09] 2+ game/d_* payloads are no longer refused: apply @0462d4 copies every staged file under its OWN
  // name (the guest keeps one D file per episode, GetNewFileName(1,epi) @0x1ef81c = d_%03d), independently.
  {
    const staged2 = await mkDeviceShaped([{ path: 'game/d_1', bytes: U8('x') }, { path: 'game/d_2', bytes: U8('y') }]);
    const stores2 = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
    const applied2 = await rop6ArchiveApply(staged2, stores2, { createdUtc: 't', portVersion: 'p' });
    assert.ok(applied2.applied.includes('game/d_1') && applied2.applied.includes('game/d_2'));
    assert.deepEqual(stores2.game.read('d_1'), U8('x'));
    assert.deepEqual(stores2.game.read('d_2'), U8('y'));
  }
  // One d_* keeps its own name (no collapse into a slot: the guest would open d_009, never d_9); a report's diag drops.
  const staged = await mkDeviceShaped([{ path: 'game/d_9', bytes: U8('D9') }, { path: 'diagnostics/log.txt', bytes: U8('diag') }]);
  const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(), undo: rop6ArchiveSlotStore() };
  const r = await rop6ArchiveApply(staged, stores, { createdUtc: 't', portVersion: 'p' });
  assert.deepEqual(stores.game.read('d_9'), U8('D9'));
  assert.equal(stores.game.read('d_0'), null, 'the legacy single-slot name is never invented');
  assert.deepEqual(r.dropped, ['diagnostics/log.txt']);
  assert.equal(stores.files.read('diagnostics/log.txt'), null);
});

test('apply: missing staged, rollback on write throw, undo edge', async () => {
  const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
  await assert.rejects(rop6ArchiveApply(null, stores), (e) => e.key === 'E_ROOT_MISSING');
  await assert.rejects(rop6ArchiveStageUndo(stores.undo), (e) => e.key === 'E_NO_UNDO');
  const staged = await rop6ArchiveStage((await rop6ArchiveExportSave([{ path: 'game/a', bytes: U8('new') }], { createdUtc: 't', portVersion: 'p' })).bytes);
  const failing = {
    files: rop6ArchiveMapStore(),
    undo: rop6ArchiveSlotStore(),
    game: {
      ...rop6ArchiveMapStore(new Map([['a', U8('keep')]])),
      write: () => { throw new Error('quota'); },
    },
  };
  await assert.rejects(rop6ArchiveApply(staged, failing, { createdUtc: 't', portVersion: 'p' }), (e) => e.key === 'E_APPLY_WRAP');
  assert.deepEqual(failing.game.read('a'), U8('keep'));
  assert.equal(rop6ArchiveMaintenanceStatus(true, { yes: 'Y', no: 'N' }), 'Y');
  assert.equal(rop6ArchiveMaintenanceStatus(false, { yes: 'Y', no: 'N' }), 'N');
});

/* Transfer + failure overlays (src/ui/rop6/transfer.js has no suite of its
 *  own this round — the flows are proven here in-process and end to end in
 *  tests/headless/rop6-dc-cases.mjs). */

test('transfer: strings are 109 dex-verbatim rows (digest + spots)', async () => {
  const t = await import("../../../src/packs/rop6/ui/transfer.js");
  const keys = Object.keys(t.ROP6_TRANSFER_STRINGS);
  assert.equal(keys.length, 109);
  const joined = keys.map((k) => `${k}=${t.ROP6_TRANSFER_STRINGS[k].text}`).join('|');
  assert.equal(shaNode(B(joined)), 'f57232f078d8911ca5394bc1af4994b2bc545494aef9108035289437c441eff0');
  assert.equal(Buffer.from(joined, 'utf8').length, 4542);
  assert.equal(t.ROP6_TRANSFER_STRINGS.R_GUEST_STOP.text, '게임을 안전하게 정지하지 못했습니다.');
  assert.equal(t.ROP6_TRANSFER_STRINGS.H_BACK.text, '게임 오류 화면으로 돌아가기');
  assert.equal(t.rop6TransferSuggestedName('save', '20260928-130506'), 'cityofmist2-save-20260928-130506.zip');
  assert.equal(t.rop6TransferSuggestedName('log', '20260928-130506'), 'cityofmist2-log-20260928-130506.txt');
});

test('transfer: decline predicate (result_code first, then RST)', async () => {
  const { rop6TransferIsDeclined } = await import("../../../src/packs/rop6/ui/transfer.js");
  assert.equal(rop6TransferIsDeclined('{"result_code":0}'), false);
  assert.equal(rop6TransferIsDeclined('{"result_code":9001,"message_desc":"x"}'), true);
  assert.equal(rop6TransferIsDeclined('{"result_code":4102}'), true);
  assert.equal(rop6TransferIsDeclined('{"RST":1}'), false);
  assert.equal(rop6TransferIsDeclined('{"RST":0}'), true);
  assert.equal(rop6TransferIsDeclined('{"RST":1,"result_code":0}'), false);
  assert.equal(rop6TransferIsDeclined('{"RST":0,"result_code":0}'), false);
  assert.equal(rop6TransferIsDeclined('{"result_code":"0"}'), false);
  assert.equal(rop6TransferIsDeclined('not json'), false);
  assert.equal(rop6TransferIsDeclined('{}'), false);
  assert.equal(rop6TransferIsDeclined('[1]'), false);
});

test('transfer: detail layout matches the dex preview shape', async () => {
  const { rop6TransferBuildDetail, rop6TransferTruncateUtf8 } = await import("../../../src/packs/rop6/ui/transfer.js");
  const detail = rop6TransferBuildDetail({
    exchange: 'preview', transport: 'localhost:12004', method: 'POST', endpoint: '/theater/example',
    handler: '<unmapped-theater-route>', requestBody: 'si=2&qry=12%7C11%5E16%7C12',
    response: '{"result_code":9001,"message_desc":"Preview"}',
  });
  assert.equal(detail, 'exchange=preview\ntransport=localhost:12004\nmethod=POST\nendpoint=/theater/example\nhandler=<unmapped-theater-route>\nrequestBody=si=2&qry=12%7C11%5E16%7C12\nresponse={"result_code":9001,"message_desc":"Preview"}');
  const long = `{"pad":"${'z'.repeat(5000)}"}`;
  const trunc = rop6TransferBuildDetail({ exchange: '1', transport: 't', method: 'm', endpoint: '/e', handler: 'h', requestBody: 'b'.repeat(2000), response: long });
  const respLine = trunc.split('\n').find((l) => l.startsWith('response='));
  assert.equal(Buffer.from(respLine.slice('response='.length), 'utf8').length, 2048);
  assert.equal(rop6TransferTruncateUtf8('한글'.repeat(500), 1024).length <= 1024, true);
  assert.equal(Buffer.from(rop6TransferTruncateUtf8('한글'.repeat(500), 1024), 'utf8').length <= 1024, true);
});

test('transfer: report + diagnostics layouts', async () => {
  const t = await import("../../../src/packs/rop6/ui/transfer.js");
  const http = t.rop6TransferBuildHttpReport({
    time: 'T', appId: 'A', appVersion: '1', appCode: '2', device: 'D', android: 'N', api: '9', detail: 'DET', runtimeStatus: 'RS',
  });
  assert.equal(http, 'reportVersion=1\ntime=T\ncategory=offline-http\napp=A 1 (2)\ndevice=D\nandroid=N (API 9)\n\n--- Failed local HTTP exchange ---\nDET\n\n--- Runtime status ---\nRS');
  const fatal = t.rop6TransferBuildFailureReport({
    time: 'T', thread: 'TH', tid: '7', appId: 'A', appVersion: '1', appCode: '2', device: 'D',
    android: 'N', api: '9', abis: 'AB', memFree: '1', memTotal: '2', memMax: '3', runtimeStatus: 'RS', stack: 'ST',
  });
  assert.equal(fatal, 'reportVersion=2\ntime=T\ncategory=guest-runtime\nthread=TH (tid=7)\napp=A 1 (2)\ndevice=D\nandroid=N (API 9)\nabis=AB\njavaMemory=free:1,total:2,max:3\nRS\n\n--- Java exception ---\nST');
  const diag = t.rop6TransferCollectDiagnostics({
    utcNow: 'U', appId: 'A', android: 'N', api: '9', device: 'M O', abis: ['arm64', 'x64'],
    runtimeStatus: 'RS\n', runtimeReport: U8('rt-bytes'), httpReport: null, logText: 'LOG\n', logCapped: true,
  });
  assert.ok(diag.startsWith('회색도시 2 오류 기록\n기록 시각(UTC): U\n앱 ID: A\nAndroid: N (API 9)\n기기: M O\nABI: arm64,x64\n\n=== 게임 상태 ===\nRS\n'));
  assert.ok(diag.includes('\n=== 마지막 런타임 오류 ===\nrt-bytes'));
  assert.ok(!diag.includes('마지막 HTTP 오류'));
  assert.ok(diag.endsWith('\n=== Logcat ===\nLOG\n\n[기록이 길어 일부만 저장했습니다]\n'));
  const args = t.rop6TransferStatusArgs({ copied: true, persisted: true, fatal: false });
  assert.ok(args.text.startsWith('요청·응답 트레이스를 클립보드에 자동 복사했습니다. 내부 파일 last_http_error.txt에도 저장했습니다.'));
  assert.ok(args.joinRefusal.startsWith('rop6-transfer-status-format'));
});

test('transfer: export works, import round-trips files/* + game/*, undo restores and no-ops when empty', async () => {
  const t = await import("../../../src/packs/rop6/ui/transfer.js");
  const A = {
    collect: rop6ArchiveCollectPortFiles,
    exportSave: rop6ArchiveExportSave,
    stage: rop6ArchiveStage,
    apply: rop6ArchiveApply,
    hasUndo: rop6ArchiveHasUndo,
    stageUndo: rop6ArchiveStageUndo,
  };
  const files = rop6ArchiveMapStore(new Map([['moderncity_state_v1.dat', U8('serial=1')]]));
  const game = rop6ArchiveMapStore(new Map([['a', U8('A1')], ['d_0', U8('D1')]]));
  const undo = (await import("../../../src/packs/rop6/core/save-archive.js")).rop6ArchiveSlotStore();
  const stores = () => ({ files, game, undo });
  let savedTarget = null;
  const tr = t.createRoP6Transfer({
    archive: A,
    stores,
    collectLive: () => ({ gameA: game.read('a'), gameD: game.read('d_0'), files: new Map([['moderncity_state_v1.dat', files.read('moderncity_state_v1.dat')]]) }),
    pickSaveTarget: async (pick) => { savedTarget = pick; return { write: async (bytes) => { savedTarget.bytes = bytes; } }; },
    pickOpenFile: async () => ({ bytes: savedTarget.bytes }),
    now: () => new Date('2026-09-28T04:00:00Z'),
  });
  await tr.requestExport('save');
  assert.equal(tr.dialog.kind, 'result');
  assert.equal(tr.dialog.restartAfter, true);
  assert.match(savedTarget.name, /^cityofmist2-save-20260928-130000\.zip$/);
  tr.resultOk();
  // Undo with no backup before any import: the title+msg no-op.
  assert.equal(rop6ArchiveHasUndo(undo), false);
  const noop = await tr.requestUndo();
  assert.equal(noop.noop, true);
  assert.equal(tr.dialog.title, '이전 세이브로 되돌리기');
  assert.equal(tr.dialog.message, '이전 세이브가 없습니다.');
  tr.resultOk();
  // Importing the real export (carrying files/* + game/*) confirms, applies, writes undo, and restarts.
  game.write('d_0', U8('D2'));
  files.write('moderncity_state_v1.dat', U8('serial=2'));
  await tr.requestImport();
  assert.equal(tr.dialog.kind, 'confirm');
  assert.equal(tr.dialog.title, '세이브 파일 불러오기');
  assert.ok(tr.dialog.message.includes('파일: 3개'));
  await tr.confirmPositive();
  assert.equal(tr.dialog.kind, 'result');
  assert.equal(tr.dialog.title, '불러오기 완료');
  assert.equal(tr.dialog.restartAfter, true);
  assert.deepEqual(game.read('d_0'), U8('D1'));
  assert.deepEqual(files.read('moderncity_state_v1.dat'), U8('serial=1'));
  assert.equal(tr.resultOk().restarted, true);
  assert.equal(rop6ArchiveHasUndo(undo), true);
  // Undo restores the pre-import D2 + serial=2 state.
  await tr.requestUndo();
  assert.equal(tr.dialog.title, '이전 세이브로 되돌리기');
  await tr.confirmPositive();
  assert.deepEqual(game.read('d_0'), U8('D2'));
  assert.deepEqual(files.read('moderncity_state_v1.dat'), U8('serial=2'));
  assert.equal(tr.resultOk().restarted, true);
  // Cancel paths refuse cleanly.
  assert.equal((await tr.confirmPositive()).refusal, 'rop6-transfer-no-confirm');
  assert.equal(tr.resultOk().refusal, 'rop6-transfer-no-result');
});

test('transfer: game-only archives still confirm/apply/undo (mechanics)', async () => {
  const t = await import("../../../src/packs/rop6/ui/transfer.js");
  const A = {
    collect: rop6ArchiveCollectPortFiles,
    exportSave: rop6ArchiveExportSave,
    stage: rop6ArchiveStage,
    apply: rop6ArchiveApply,
    hasUndo: rop6ArchiveHasUndo,
    stageUndo: rop6ArchiveStageUndo,
  };
  // Empty files store: every archive on this path is game-only (gate-legal).
  const files = rop6ArchiveMapStore();
  const game = rop6ArchiveMapStore(new Map([['a', U8('A1')], ['d_0', U8('D1')]]));
  const undo = (await import("../../../src/packs/rop6/core/save-archive.js")).rop6ArchiveSlotStore();
  const stores = () => ({ files, game, undo });
  const gameOnly = (await rop6ArchiveExportSave([
    { path: 'game/a', bytes: U8('A1') },
    { path: 'game/d_0', bytes: U8('D1') },
  ], { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' })).bytes;
  const tr = t.createRoP6Transfer({
    archive: A,
    stores,
    collectLive: () => ({ gameA: game.read('a'), gameD: game.read('d_0'), files: new Map() }),
    pickOpenFile: async () => ({ bytes: gameOnly }),
    now: () => new Date('2026-09-28T04:00:00Z'),
  });
  game.write('d_0', U8('D2'));
  await tr.requestImport();
  assert.equal(tr.dialog.kind, 'confirm');
  assert.equal(tr.dialog.title, '세이브 파일 불러오기');
  assert.ok(tr.dialog.message.includes('파일: 2개'));
  await tr.confirmPositive();
  assert.equal(tr.dialog.title, '불러오기 완료');
  assert.deepEqual(game.read('d_0'), U8('D1'));
  assert.equal(tr.resultOk().restarted, true);
  await tr.requestUndo();
  assert.equal(tr.dialog.title, '이전 세이브로 되돌리기');
  await tr.confirmPositive();
  assert.deepEqual(game.read('d_0'), U8('D2'));
  assert.equal(tr.resultOk().restarted, true);
});

test('P6-C14 transfer: save export enters maintenance and stops the guest before collecting/writing (HL-06)', async () => {
  const t = await import("../../../src/packs/rop6/ui/transfer.js");
  const order = [];
  const A = {
    collect: (live) => { order.push('collect'); return [{ path: 'game/a', bytes: live }]; },
    exportSave: async (files) => { order.push('export'); return { bytes: files[0].bytes }; },
    stage: rop6ArchiveStage,
    apply: rop6ArchiveApply,
    hasUndo: rop6ArchiveHasUndo,
    stageUndo: rop6ArchiveStageUndo,
  };
  const tr = t.createRoP6Transfer({
    archive: A,
    collectLive: () => { order.push('live'); return U8('A1'); },
    pickSaveTarget: async () => ({ write: async () => { order.push('write'); } }),
    beginMaintenance: () => { order.push('begin'); },
    stopGuest: () => { order.push('stop'); return true; },
    now: () => new Date('2026-09-28T04:00:00Z'),
  });
  assert.deepEqual(await tr.requestExport('save'), { ok: true });
  assert.deepEqual(order, ['begin', 'stop', 'live', 'collect', 'export', 'write'], 'maintenance + guest stop precede the snapshot and the write');
  assert.equal(tr.dialog.kind, 'result');
  assert.equal(tr.dialog.restartAfter, true, 'a maintenance export only resumes through restart (a fresh owner)');
  // A guest that cannot stop refuses by name and writes nothing.
  const order2 = [];
  const tr2 = t.createRoP6Transfer({
    archive: A,
    collectLive: () => { order2.push('live'); return U8('A1'); },
    pickSaveTarget: async () => ({ write: async () => { order2.push('write'); } }),
    beginMaintenance: () => { order2.push('begin'); },
    stopGuest: () => { order2.push('stop'); return false; },
    now: () => new Date('2026-09-28T04:00:00Z'),
  });
  await tr2.requestExport('save');
  assert.deepEqual(order2, ['begin', 'stop'], 'no snapshot or write after a refused stop');
  assert.ok(tr2.dialog.message.includes('게임을 안전하게 정지하지 못했습니다.'), 'the device guest-stop text (0x31ff) names the refusal');
});

test('transfer: http queue (cap 8) + fatal takeover + taps', async () => {
  const t = await import("../../../src/packs/rop6/ui/transfer.js");
  const toasts = [];
  const tr = t.createRoP6Transfer({ toast: (m) => toasts.push(m), clipboardWrite: () => true, persistReport: () => true });
  for (let i = 0; i < 10; i += 1) tr.reportHttpFailure(`exchange=${i}\nresponse={"result_code":1}`);
  assert.equal(tr.httpQueued, 8);
  const shown = tr.pollHttp();
  assert.equal(shown.id, 3);
  assert.equal(tr.pollHttp(), null);
  assert.equal(tr.httpCopy().copied, true);
  assert.deepEqual(toasts, ['서버 오류 로그를 복사했습니다.']);
  tr.httpDismiss();
  assert.equal(tr.pollHttp().id, 4);
  const fatal = tr.reportFatal({ stack: 'boom\nat x' });
  assert.ok(fatal.report.includes('reportVersion=2'));
  assert.ok(fatal.report.endsWith('\n\n--- Java exception ---\nboom\nat x'));
  assert.equal(tr.fatalCopy().copied, true);
  assert.equal(toasts[1], '오류 로그를 복사했습니다.');
  assert.equal((await t.rop6TransferTapAction(tr, 'http-back')).ok, true);
  assert.equal((await t.rop6TransferTapAction(tr, 'nope')).refusal, 'rop6-transfer-bad-hit:nope');
  assert.equal(t.rop6TransferFailMessage(new Error('')), 'Error');
  assert.equal(t.rop6TransferFailMessage(null), 'null');
  tr.destroy();
  assert.equal(tr.dialog, null);
});

test('P6-C14 fixer: opening a non-latching log busy/result modal notifies input ownership synchronously', async () => {
  const { createRoP6Transfer } = await import("../../../src/packs/rop6/ui/transfer.js");
  const seen = [];
  let finishWrite;
  const pending = new Promise((resolve) => { finishWrite = resolve; });
  const tr = createRoP6Transfer({
    archive: {}, appFacts: { diagnostics: () => 'native-log' },
    pickSaveTarget: async () => ({ write: () => pending }),
    beginMaintenance: () => { throw new Error('log export must never enter maintenance'); },
    onModalOpen: () => { seen.push(tr.dialog.kind); },
  });
  const exportPromise = tr.requestExport('log');
  await Promise.resolve();
  assert.deepEqual(seen, ['busy'], 'ownership changes before awaiting the file writer or another display frame');
  finishWrite();
  await exportPromise;
  assert.deepEqual(seen, ['busy', 'result']);
  assert.equal(tr.dialog.restartAfter, false, 'log export keeps the native live guest');
});

test('P6-C14 fixer: HTTP ownership notification is synchronous, deduped, and a throwing cancel hook cannot break presentation', async () => {
  const { createRoP6Transfer } = await import("../../../src/packs/rop6/ui/transfer.js");
  let opens = 0;
  const tr = createRoP6Transfer({ onModalOpen: () => { opens += 1; assert.ok(tr.http); throw new Error('capture gone'); } });
  tr.reportHttpFailure('first');
  assert.equal(tr.pollHttp().detail, 'first');
  assert.equal(opens, 1);
  tr.reportHttpFailure('second');
  assert.equal(tr.pollHttp(), null, 'an already-open HTTP surface retains ownership');
  assert.equal(opens, 1);
  tr.httpDismiss();
  assert.equal(tr.pollHttp().detail, 'second');
  assert.equal(opens, 2);
});

test('transfer-paint: plans publish device metrics + hits', async () => {
  const p = await import("../../../src/packs/rop6/render/transfer-paint.js");
  const vb = { x: 0, y: 0, w: 1280, h: 768 };
  const busy = p.planRoP6TransferBusy({ kind: 'busy', text: 'working…' }, vb);
  assert.equal(busy.hits.length, 0);
  assert.equal(busy.ops[0].fill, 'rgba(0,0,0,0.55)');
  const confirm = p.planRoP6TransferConfirm({ kind: 'confirm', title: 'T', message: 'M1\nM2', negative: 'N', positive: 'P' }, vb);
  assert.deepEqual(confirm.hits.map((h) => h.id), ['confirm-negative', 'confirm-positive']);
  assert.equal(p.rop6TransferHit(confirm.hits, confirm.hits[1].x + 2, confirm.hits[1].y + 2), 'confirm-positive');
  assert.equal(p.rop6TransferHit(confirm.hits, 0, 0), null);
  const http = p.planRoP6HttpFailure({ status: { text: 'st' }, report: 'R1\nR2\nR3\nR4\nR5' }, vb);
  assert.equal(http.ops[0].fill, '#1f1800');
  assert.deepEqual(http.hits.map((h) => h.id), ['http-copy', 'http-back']);
  assert.ok(http.ops.some((o) => o.t === 'text' && o.mono === true));
  assert.equal(http.more, 0);
  const fatal = p.planRoP6Fatal({ status: { text: 'st' }, report: 'R' }, vb);
  assert.deepEqual(fatal.hits.map((h) => h.id), ['fatal-copy', 'fatal-quit']);
  assert.equal(fatal.ops[0].fill, '#300000');
  assert.ok(fatal.ops.some((o) => o.t === 'rect' && o.fill === '#180000'));
  assert.ok(!fatal.ops.some((o) => o.t === 'rect' && (o.fill === '#1f1800' || o.fill === '#141000')));
  const rec = [];
  const n = p.paintRoP6TransferOps(http.ops, {
    fillRect: (x, y, w, h, fill) => rec.push(['r', x, y, w, h, fill]),
    text: (str, x, y, opts) => rec.push(['t', str, x, y, opts.size]),
  });
  assert.equal(n, http.ops.length);
  assert.ok(rec.length > 10);
});
});

test('gate: allowlist (Dalvik if-nez @044e46 allows files/*, shared_prefs/*, databases/* alongside game/*)', () => {
  for (const ok of [
    'diagnostics/log.txt', 'game/a', 'game/a_031', 'game/d_7',
    'files/moderncity_state_v1.dat', 'files/x', 'shared_prefs/x.xml', 'databases/x.db',
  ]) {
    assert.equal(rop6ArchiveIsAllowedPayload(ok), true, JSON.stringify(ok));
  }
  for (const bad of ['game/x', 'game/a/b', 'game/', 'other/x', 'manifest.txt', '', null]) {
    assert.equal(rop6ArchiveIsAllowedPayload(bad), false, JSON.stringify(bad));
  }
});

test('P6-C09: collect exports one game/d_%03d per episode file; apply restores each under its own name (device apply @0462d4)', async () => {
  // Native: GameUtilSave::GetNewFileName(1, epi) @0x1ef81c = sprintf("%s%03d","d_",epi) — one D file per episode;
  // collect @046664 walks the whole game root, apply @0462d4 copies every staged file under its own name.
  const mk = (entries) => ({
    files: rop6ArchiveMapStore(),
    game: rop6ArchiveMapStore(new Map(entries)),
    undo: rop6ArchiveSlotStore(),
  });
  const stores = mk([['a', U8('A1')], ['d_002', U8('D2')], ['d_000', U8('D0')]]);
  const collected = rop6ArchiveCollectLive(stores);
  assert.deepEqual(collected.map((e) => e.path), ['game/a', 'game/d_000', 'game/d_002'], 'sorted, one entry per D file');
  assert.deepEqual(collected.find((e) => e.path === 'game/d_002').bytes, U8('D2'));
  // an explicit gameDs map (the host's collectLive shape)
  const viaMap = rop6ArchiveCollectPortFiles({ gameA: U8('A'), gameDs: new Map([['d_001', U8('x')], ['d_000', U8('y')]]) });
  assert.deepEqual(viaMap.map((e) => e.path), ['game/a', 'game/d_000', 'game/d_001']);
  // a hostile name is contained by the path validator, never exported
  assert.throws(() => rop6ArchiveCollectPortFiles({ gameDs: new Map([['../x', U8('x')]]) }), (e) => e.key === 'E_PATH');
  // export, mutate, then stage and apply the earlier export: every file is back with exact bytes
  const v1 = await rop6ArchiveExportSave(collected, { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' });
  stores.game.write('a', U8('A2'));
  stores.game.write('d_000', U8('mutated'));
  stores.game.write('d_005', U8('extra'));
  const staged = await rop6ArchiveStage(v1.bytes);
  const applied = await rop6ArchiveApply(staged, stores, { createdUtc: '2026-09-28T05:00:00Z', portVersion: 'p' });
  assert.deepEqual([...applied.applied].sort(), ['game/a', 'game/d_000', 'game/d_002']);
  assert.deepEqual(stores.game.list().sort(), ['a', 'd_000', 'd_002'], 'the root is replaced wholesale (d_005 is gone)');
  assert.deepEqual(stores.game.read('d_000'), U8('D0'));
  assert.deepEqual(stores.game.read('d_002'), U8('D2'));
  assert.deepEqual(stores.game.read('a'), U8('A1'));
  // a staged {game/a, game/d_001, game/d_002} applies both episode files independently
  const staged2 = await rop6ArchiveStage((await rop6ArchiveExportSave([
    { path: 'game/a', bytes: U8('A') }, { path: 'game/d_001', bytes: U8('E1') }, { path: 'game/d_002', bytes: U8('E2') },
  ], { createdUtc: 't', portVersion: 'p' })).bytes);
  const stores2 = mk([['a', U8('keep')]]);
  await rop6ArchiveApply(staged2, stores2, { createdUtc: 't', portVersion: 'p' });
  assert.deepEqual(stores2.game.read('d_001'), U8('E1'));
  assert.deepEqual(stores2.game.read('d_002'), U8('E2'));
  // the legacy single-file API still exports game/d_0 (and d_0 round-trips verbatim)
  assert.equal(ROP6_ARCHIVE_GAME_D0, 'game/d_0');
  assert.ok(!ROP6_ARCHIVE_REFUSALS.some((r) => /multi-d/.test(r.name)), 'the multi-d_* refusal is retired');
});

test('P6-C09 fixer (A-01): failed archive rollback through the production DC game store and createRoP6SafeStorage preserves every episode checkpoint and its D-tail metadata (rollback @045aa0 -> renameTo @045b0c, LoadDData @0x1f0260)', async () => {
  const save = await import("../../../src/packs/rop6/core/save.js");
  const archive = await import("../../../src/packs/rop6/core/save-archive.js");
  const { createRoP6SafeStorage } = await import("../../../src/packs/rop6/core/session-resilience.js");
  const { createRop6DcStores } = await import("../../../src/packs/rop6/host/tools-transfer.js");
  const data = new Map();
  let rejected = false;
  let inject = false;
  let applySaveWrites = 0;
  const rawStorage = {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    removeItem: (k) => data.delete(k),
    setItem: (k, v) => {
      if (inject && k === 'roomofprey6.save' && ++applySaveWrites === 3) {
        rejected = true;
        throw new DOMException('Injected storage I/O failure', 'UnknownError');
      }
      data.set(k, String(v));
    },
  };
  const safeStorage = createRoP6SafeStorage(() => rawStorage);
  const storage = safeStorage.handle();
  const gs = save.createRoP6GameSwitch();
  const inv = new Uint8Array(27);
  new DataView(inv.buffer).setInt16(0, 5, true);
  inv[2] = 1;
  const vars = new Int32Array(32);
  vars[5] = 19;
  for (const epi of [0, 1]) {
    gs.setCurEpisodeIdx(epi);
    gs.setSwitchEvent(100 + epi, 1);
    save.writeRoP6Save(
      storage,
      gs,
      new TextEncoder().encode(JSON.stringify({ block: 20000 + epi, timer: { remaining: 99 } })),
      1000 + epi,
      { map: { id: 20 + epi, sub: -1 }, vars, inv },
    );
  }
  const makeStores = () => createRop6DcStores({
    storage: () => storage,
    storageState: () => safeStorage.state(),
    getPlay: () => null,
  });
  const stores = makeStores();
  const observe = (epi = null) => {
    const r = save.readRoP6Save(storage, Number.isInteger(epi) ? { epi } : {});
    return {
      map: r.map,
      vars5: r.vars?.[5] ?? null,
      inv0: r.inv ? new DataView(r.inv.buffer).getInt16(0, true) : null,
      vmBytes: r.vm.length,
      savedAtMs: r.savedAtMs,
      hasD: r.hasD,
      ev0: r.gs.getSwitchEvent(100),
      ev1: r.gs.getSwitchEvent(101),
    };
  };
  const before = observe();
  const episodeStatesBefore = [0, 1].map((epi) => ({ epi, ...observe(epi) }));
  const originalRaw = storage.getItem('roomofprey6.save');
  const exported = await archive.rop6ArchiveExportSave(
    [
      { path: 'game/a', bytes: stores.game.read('a') },
      { path: 'game/d_001', bytes: stores.game.read('d_001') },
    ],
    { createdUtc: '2026-10-17T00:00:00Z', portVersion: 'audit' },
  );
  const staged = await archive.rop6ArchiveStage(exported.bytes);
  inject = true;
  await assert.rejects(
    archive.rop6ArchiveApply(staged, stores),
    (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.key === 'E_APPLY_WRAP',
  );
  assert.equal(rejected, true, 'the injected I/O failure fired after clear + incoming A write');
  assert.deepEqual(observe(), before, 'default checkpoint preserves map, vars, inv, vm and savedAtMs after rollback');
  assert.deepEqual(
    [0, 1].map((epi) => ({ epi, ...observe(epi) })),
    episodeStatesBefore,
    'every episode checkpoint preserves its full D record and timestamp after rollback',
  );
  assert.equal(storage.getItem('roomofprey6.save'), originalRaw, 'the serialized save envelope is identical after rollback');
  assert.deepEqual(stores.game.list(), ['a', 'd_000', 'd_001']);
});

test('BUG-01: ZIP-bomb claiming tiny size aborts mid-stream with RoP6ArchiveError without allocating full payload', async () => {
  // 5 MiB of zeros compresses to ~5 KiB raw-deflate (~1000:1 bomb).
  const bombPlain = new Uint8Array(5 * 1024 * 1024);
  const bombComp = new Uint8Array(zlib.deflateRawSync(Buffer.from(bombPlain)));
  assert.ok(bombComp.length < 16 * 1024, `bomb compresses small (${bombComp.length} B)`);

  // Build a zip whose manifest is valid, and whose game/a entry lies about its size (claims 64 B).
  const manifest = rop6ArchiveBuildManifest(
    [{ path: 'game/a', bytes: new Uint8Array(64) }],
    { archiveType: 'save', createdUtc: '2026-11-25T00:00:00Z', portVersion: 'p' },
  );
  // Write stored placeholders first, then craft a real zip with a lying deflated entry.
  const honestZip = await rop6ArchiveZipWrite([
    { name: 'manifest.txt', bytes: U8(manifest), method: 0 },
    { name: 'game/a', bytes: bombPlain, method: 8 },
  ], { deflateRaw: async () => bombComp });
  // Patch the central-directory + local-header uncompressed size for `game/a` to 64 (lying ZIP bomb).
  const bombZip = new Uint8Array(honestZip);
  const list = rop6ArchiveZipList(bombZip);
  const entry = list.find((e) => e.name === 'game/a');
  const dv = new DataView(bombZip.buffer, bombZip.byteOffset, bombZip.byteLength);
  dv.setUint32(entry.offset + 22, 64, true); // local header uncompressed size
  // Patch central directory entry uncompressed size (+24 from central record start).
  const eocdOff = bombZip.length - 22;
  const cdOff = dv.getUint32(eocdOff + 16, true);
  let p = cdOff;
  for (let i = 0; i < list.length; i += 1) {
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const nm = Buffer.from(bombZip.subarray(p + 46, p + 46 + nlen)).toString('utf8');
    if (nm === 'game/a') {
      dv.setUint32(p + 24, 64, true);
      break;
    }
    p += 46 + nlen + xlen + clen;
  }

  // Spy on DecompressionStream to measure actual inflated bytes read before cancellation.
  const RealDS = globalThis.DecompressionStream;
  let inflatedBytesRead = 0;
  let cancelCalls = 0;
  class SpyDS extends RealDS {
    constructor(fmt) {
      super(fmt);
      const realReadable = super.readable;
      const realGetReader = realReadable.getReader.bind(realReadable);
      Object.defineProperty(this, 'readable', {
        get() {
          return {
            getReader() {
              const r = realGetReader();
              return {
                async read() {
                  const res = await r.read();
                  if (!res.done && res.value) inflatedBytesRead += res.value.length;
                  return res;
                },
                cancel(reason) {
                  cancelCalls += 1;
                  return r.cancel(reason);
                },
                releaseLock() { return r.releaseLock(); },
              };
            },
          };
        },
      });
    }
  }
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  globalThis.DecompressionStream = SpyDS;
  try {
    await assert.rejects(
      rop6ArchiveStage(bombZip),
      (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.message === 'invalid entry size',
    );
    assert.ok(cancelCalls >= 1, 'reader.cancel() aborted mid-stream');
    assert.ok(
      inflatedBytesRead < 512 * 1024,
      `aborted early after ${inflatedBytesRead} B instead of inflating full 5 MiB`,
    );

    // Direct inflateRaw cap with explicit dex key.
    inflatedBytesRead = 0;
    cancelCalls = 0;
    await assert.rejects(
      rop6ArchiveInflateRaw(bombComp, { maxBytes: 128, capKey: 'E_FILE_BIG' }),
      (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.key === 'E_FILE_BIG',
    );
    assert.ok(cancelCalls >= 1);
    assert.ok(inflatedBytesRead < 512 * 1024, `direct inflate cap stopped at ${inflatedBytesRead} B`);

    // Manifest bomb claiming > 2 MiB aborts at ROP6_ARCHIVE_MAX_MANIFEST with E_MANIFEST_BIG.
    inflatedBytesRead = 0;
    const bigManifestZip = await rop6ArchiveZipWrite([
      { name: 'manifest.txt', bytes: bombPlain, method: 8 },
    ], { deflateRaw: async () => bombComp });
    await assert.rejects(
      rop6ArchiveStage(bigManifestZip),
      (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && e.key === 'E_MANIFEST_BIG',
    );
    assert.ok(
      inflatedBytesRead <= ROP6_ARCHIVE_MAX_MANIFEST + 512 * 1024,
      `manifest bomb stopped near 2 MiB cap (${inflatedBytesRead} B, not 5 MiB)`,
    );
  } finally {
    globalThis.DecompressionStream = RealDS;
    await new Promise((r) => setTimeout(r, 20));
    process.off('unhandledRejection', onUnhandled);
  }
  assert.deepEqual(unhandled, [], 'zero unhandledRejection events on ZIP-bomb abort');
});

test('BUG-01: deflate/inflate error paths drain pump cleanly with zero unhandledRejection', async () => {
  const RealCS = globalThis.CompressionStream;
  const RealDS = globalThis.DecompressionStream;
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);

  class FailingStream {
    constructor() {
      this.readable = {
        getReader: () => ({
          read: () => Promise.reject(new Error('pump read exploded')),
          cancel: () => Promise.resolve(),
          releaseLock: () => {},
        }),
      };
      this.writable = {
        getWriter: () => ({
          write: () => Promise.reject(new Error('writer write exploded')),
          close: () => Promise.resolve(),
          abort: () => Promise.resolve(),
          releaseLock: () => {},
        }),
      };
    }
  }

  try {
    // Real DecompressionStream fed corrupt bytes.
    await assert.rejects(
      rop6ArchiveInflateRaw(new Uint8Array([0xff, 0xee, 0xdd, 0xcc])),
      (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && /bad-deflate/.test(e.message),
    );
    // Failing writer + failing reader pump in both deflate and inflate.
    globalThis.CompressionStream = FailingStream;
    await assert.rejects(rop6ArchiveDeflateRaw(U8('payload')), /writer write exploded/);
    globalThis.DecompressionStream = FailingStream;
    await assert.rejects(
      rop6ArchiveInflateRaw(U8('payload')),
      (e) => e instanceof PackError && e.pack === 'rop6' && e.kind === 'archive' && /bad-deflate/.test(e.message),
    );
    await new Promise((r) => setTimeout(r, 20));
  } finally {
    globalThis.CompressionStream = RealCS;
    globalThis.DecompressionStream = RealDS;
    process.off('unhandledRejection', onUnhandled);
  }
  assert.deepEqual(unhandled, [], 'zero unhandledRejection events when writer.write and pump both fail');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
