// Consolidated unit suite (6 source files): tests/unit/rop6/rop6-core-fast-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP6AudioController } from '../../../src/packs/rop6/core/audio.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { handleRoP6EscapeKey } from '../../../src/packs/rop6/host/state.js';
import { createRoP6Boot, createRoP6PlayLoop, ROP6_SELECT_MOTION_TICKS, roP6SelectRowArt } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6Console, ROP6_CONSOLE_ASPX, ROP6_CONSOLE_COMMAND_URL, ROP6_CONSOLE_GRAY, ROP6_CONSOLE_HEADS, ROP6_CONSOLE_RED, ROP6_CONSOLE_STRINGS, ROP6_CONSOLE_TOKEN, roP6ConsoleNormalize, roP6ConsoleParseClearNumber, roP6ConsoleStatusPart1, roP6ConsoleStatusPart2 } from '../../../src/packs/rop6/core/console.js';
import { createRoP6Net, ROP6_COUPON_URL_BUFFER, ROP6_COUPON_URL_FMT, ROP6_COUPON_VERIFY_BASE, ROP6_COUPON_VERIFY_PARAMS, ROP6_NET_TABLE, roP6CouponVerifyUrl, roP6NetParams } from '../../../src/packs/rop6/core/net.js';
import { createRoP6OfflineServer } from '../../../src/packs/rop6/core/offline-server.js';
import { createRoP6GameSwitch, ROP6_CHALLENGE_ROWS, rop6Challenge2BitRead, rop6Challenge2BitWrite, rop6ChallengeCntOff } from '../../../src/packs/rop6/core/save.js';
import { getRoP6Text, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6Session, ROP6_VM_SELECT_SFX } from '../../../src/packs/rop6/core/vm.js';
import { loadRoP6CollectionArt, paintRoP6CollectionArt, paintRoP6CollectionList, paintRoP6CollectionMark, paintRoP6CollectionModeCounts, paintRoP6CollectionPlan, paintRoP6CollectionRates, paintRoP6CollectionScrollbar, planRoP6CollectionList, planRoP6CollectionPaint, roP6CollectionGaugeFill, roP6CollectionIndexText, roP6CollectionMedals, roP6CollectionNewCountText, roP6CollectionPointsText, roP6CollectionProgressText } from '../../../src/packs/rop6/render/collection-paint.js';
import { paintRoP6CostumePlan, planRoP6CostumePaint, ROP6_COSTUME_RATE_FONT, ROP6_COSTUME_STRIP_AREAS, ROP6_COSTUME_TAB_LABELS } from '../../../src/packs/rop6/render/costume-paint.js';
import { parseRoP6CostumeCatalog, ROP6_COSTUME_REST_ANIM, ROP6_COSTUME_REST_FRAME, roP6CostumeAnimMatch, roP6CostumeRestFrame } from '../../../src/packs/rop6/render/costume.js';
import { hudTimerOps } from '../../../src/packs/rop6/render/hud-paint.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { roP6SpriteSlots7 } from '../../../src/packs/rop6/render/spritestate.js';
import { rop6AudioHasFromManifest } from '../../../src/packs/rop6/resources/slim-manifest.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { mountRoP6CollectionScreen, refreshRoP6CollectionTrophyRow, ROP6_COLLECTION_ART_GUARD_DRAWS, ROP6_COLLECTION_CHALLENGE22, ROP6_COLLECTION_CLAIM_TASK, ROP6_COLLECTION_FORM, ROP6_COLLECTION_MEDAL_BODY_SLOT, ROP6_COLLECTION_MEDAL_SLOTS, ROP6_COLLECTION_MEDAL_TITLE_SLOT, ROP6_COLLECTION_MODES, ROP6_COLLECTION_RECTS, ROP6_COLLECTION_TABMARKS, ROP6_COLLECTION_TABTOUCH, rop6CollectionMedalForGrade, roP6CollectionRate, roP6CollectionRateText, roP6CollectionRowsModel, roP6CollectionSprintfMedal, rop6CollectionWindow, routeRoP6CollectionIntent } from '../../../src/packs/rop6/ui/collection.js';
import { mountRoP6ConsoleScreen } from '../../../src/packs/rop6/ui/console-screen.js';
import { createRoP6CostumeStore, createRoP6ItemPriceInfo, mountRoP6CostumeScreen, roP6CosUiState } from '../../../src/packs/rop6/ui/costume.js';
import { mountRoP6CouponPanel, mountRoP6Recommend, ROP6_COUPON_CELLS, ROP6_COUPON_FORM, ROP6_RECOMMEND_CELLS, ROP6_RECOMMEND_FORM, ROP6_RECOMMEND_POPUP_ORIGIN } from '../../../src/packs/rop6/ui/coupon.js';
import { roP6ChoiceRows, roP6HitChoice } from '../../../src/packs/rop6/ui/dialogue.js';
import { parseRoP6Form, parseRoP6Forms } from '../../../src/packs/rop6/ui/forms.js';
import { mountRoP6MainMenuHub } from '../../../src/packs/rop6/ui/main-menu.js';
import { mountRoP6Popup } from '../../../src/packs/rop6/ui/popup.js';
import { roP6EpisodeRowsModel } from '../../../src/packs/rop6/ui/screens.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from '../../../src/packs/rop6/ui/summary.js';
import { ROP6_SLOP_MAX_CSS, ROP6_SLOP_MIN_CSS, roP6InRect, roP6SlopDistance, roP6SlopInside, roP6SlopMargins, roP6SlopTarget } from '../../../src/packs/rop6/ui/touch-slop.js';
import { decodeFttEntry, parseFttContainer } from '../../../src/platform/primitives/ftt-container.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop6-challenge.test.js ---
await __suiteDescribe("rop6-challenge", async () => {
/** P6-AS step-5 H-BE1..H-BE4 proofs: the challenge feeds match the bytes
 *  (BE-challenges, re-derived: const 18 @0x1513c0-62, op111 kind 1 @0x14abda,
 *  max-guard bge @0x1511b8, threshold blt @0x1511d0, rewardable/newread legs,
 *  grade guards @0x150d3c-52, 2-bit geometry @0x150146-4a, newread one-way
 *  @0x150f96-9c). Grades rise ONLY via the server (SetChallengeGrade
 *  @0x150d10, no local caller) — the port invents NO grade writer: grades
 *  stay fresh 0 offline and op212 reads the leg-1 pool through defGs.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

function cntOf(gs, id) {
  const at = rop6ChallengeCntOff(id);
  return new DataView(gs.challenge.buffer, gs.challenge.byteOffset + at, 4).getInt32(0, true);
}

test('challenge: leg-1/3/4 2-bit accessors (MSB-first, bases, OOB, newread one-way)', () => {
  assert.equal(ROP6_CHALLENGE_ROWS, 99, 'GetXlsCount(CHALLENGE) @0x150c88');
  const gs = createRoP6GameSwitch({});
  for (const base of [0, 0x353, 0x386]) assert.equal(rop6Challenge2BitRead(gs.challenge, base, 20), 0, 'fresh zeros');
  rop6Challenge2BitWrite(gs.challenge, 0, 0, 1);
  rop6Challenge2BitWrite(gs.challenge, 0, 1, 2);
  rop6Challenge2BitWrite(gs.challenge, 0, 2, 3);
  rop6Challenge2BitWrite(gs.challenge, 0, 3, 1);
  assert.equal(gs.challenge[0], 0x6d, 'MSB-first pairs: 01|10|11|01 (rsb#3/lsl#1 @0x150146-4a)');
  for (const bad of [-1, 99, 100, 1.5]) {
    assert.throws(() => rop6Challenge2BitRead(gs.challenge, 0, bad), 'OOB read fails closed');
    assert.throws(() => rop6Challenge2BitWrite(gs.challenge, 0, bad, 1), 'OOB write fails closed');
  }
  rop6Challenge2BitWrite(gs.challenge, 0x386, 5, 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 1, 'newread sets');
  rop6Challenge2BitWrite(gs.challenge, 0x386, 5, 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 1, 'current>0 && val==1 silent-keeps (@0x150f96-9c)');
  rop6Challenge2BitWrite(gs.challenge, 0x386, 5, 0);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 0, 'the guard does not block val 0');
  rop6Challenge2BitWrite(gs.challenge, 0x386, 5, 2);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 2, 'the guard does not block val 2 (native cmp val,#1/beq)');
});

test('challenge: addChallengeCnt legs (tiers, max-guard, crossed, delta, OOB, grade index)', () => {
  const t20 = [10, 200, 450]; // SET_19 row 20, live in the loop; explicit here
  const gs = createRoP6GameSwitch({});
  for (let i = 0; i < 9; i += 1) {
    const r = gs.addChallengeCnt(20, 1, t20);
    assert.equal(r.crossed, false, `feed ${i + 1}/9 stays under next=10`);
  }
  const cross = gs.addChallengeCnt(20, 1, t20);
  assert.equal(cross.crossed, true, '10th feed crosses');
  assert.equal(cntOf(gs, 20), 10, 'counter word lands in leg 2');
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 20), 1, 'newread leg set');
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x353, 20), 1, 'rewardable leg set');
  assert.equal(gs.getChallengeGrade(20), 0, 'grades stay 0 (no grade writer exists)');
  gs.addChallengeCnt(20, 440, t20);
  assert.equal(cntOf(gs, 20), 450, 'counter reaches max');
  const kept = gs.addChallengeCnt(20, 1, t20);
  assert.equal(kept.kept, 'at-max', 'cur>=max returns WITHOUT writing (bge @0x1511b8)');
  assert.equal(cntOf(gs, 20), 450, 'counter untouched at max');
  assert.equal(kept.crossed, undefined, 'no cross at max');
  const gs2 = createRoP6GameSwitch({});
  const none = gs2.addChallengeCnt(20, 1, [-1, -1, -1]);
  assert.equal(none.kept, 'no-tier', 'all-(-1) row keeps');
  assert.equal(cntOf(gs2, 20), 0, '... without writing');
  for (const bad of [-1, 200, 99.5]) assert.ok(gs2.addChallengeCnt(bad, 1, t20).refused, `id ${bad} refuses`);
  const bare = gs2.addChallengeCnt(150, 3, null);
  assert.equal(bare.next, 3, 'id>=99 counter-only (tiers null): the word still lands');
  assert.equal(bare.crossed, false, '... with no tier legs');
  const zero = gs2.addChallengeCnt(20, 0, t20);
  assert.deepEqual([zero.cur, zero.next, zero.crossed], [0, 0, false], 'delta==0 passthrough shape');
  const gs3 = createRoP6GameSwitch({}); // server-set grade simulation (test surgery only)
  rop6Challenge2BitWrite(gs3.challenge, 0, 20, 1);
  assert.equal(gs3.getChallengeGrade(20), 1, 'grade reads back faithfully');
  gs3.addChallengeCnt(20, 199, t20);
  assert.equal(cntOf(gs3, 20), 199, 'counter under the grade-1 tier');
  assert.equal(rop6Challenge2BitRead(gs3.challenge, 0x353, 20), 0, '... no cross at 199 (next=tiers[1]=200)');
  const g2 = gs3.addChallengeCnt(20, 1, t20);
  assert.equal(g2.crossed, true, '200th count crosses the grade-1 tier');
});

test('challenge: grades stay 0 offline; OOB reads -1', () => {
  const gs = createRoP6GameSwitch({});
  gs.addChallengeCnt(32, 5, [-1, 1, -1]);
  assert.equal(cntOf(gs, 32), 5, 'counter feeds');
  assert.equal(gs.getChallengeGrade(32), 0, 'grade still 0 after crossings');
  for (const bad of [-1, 99, 250]) assert.equal(gs.getChallengeGrade(bad), -1, `grade id ${bad} -> -1 (@0x150d44/@0x150d4c)`);
});

async function bootLoop() {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return { b, loop: createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE }) };
}
function driveToEnd(loop, collect) {
  for (let i = 0; i < 30000; i += 1) {
    const r = loop.tick();
    for (const e of loop.events()) if (collect) collect(e);
    const waits = loop.waits();
    if (waits.includes('choice')) loop.answerChoice(0);
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    else if (waits.includes('itempop')) loop.closePopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') return r;
  }
  assert.fail('drive timed out');
  return null;
}

test('challenge LIVE: op199(68) first feed crosses on live SET_19 tiers (pop + post emit)', async () => {
  const { b, loop } = await bootLoop();
  const kinds = [];
  loop.startBlock(233095); // [1,64x5,199(id 68),195,195,2]; row 68 = [-1,-1,1]
  const r = driveToEnd(loop, (e) => { if (e.k === 'challenge-pop' || e.k === 'challenge-server-post') kinds.push(`${e.k}:${e.id}`); });
  assert.equal(r.status, 'done', `233095 drains (${r.status})`);
  assert.deepEqual(kinds, ['challenge-pop:68', 'challenge-server-post:68'], 'crossed legs emit pop then server-post');
  assert.equal(cntOf(b.gameSwitch, 68), 1, 'counter[68] == 1');
  assert.equal(rop6Challenge2BitRead(b.gameSwitch.challenge, 0x386, 68), 1, 'newread[68] set');
  assert.equal(rop6Challenge2BitRead(b.gameSwitch.challenge, 0x353, 68), 1, 'rewardable[68] set');
  assert.equal(b.gameSwitch.getChallengeGrade(68), 0, 'grade[68] stays 0');
});

test('challenge LIVE: item-got feeds challenge CONSTANT 18, first-got only (H-BE1)', async () => {
  const { b, loop } = await bootLoop();
  loop.startBlock(233092); // [1,80,64,108(idx 179),195,2]
  const r = driveToEnd(loop, null);
  assert.equal(r.status, 'done', `233092 drains (${r.status})`);
  assert.equal(cntOf(b.gameSwitch, 18), 1, 'first-got insert feeds id 18 (r1 const @0x1513c0)');
  assert.equal(cntOf(b.gameSwitch, 179), 0, '... NOT the item index (the old spray is gone)');
  loop.startBlock(233092);
  const r2 = driveToEnd(loop, null);
  assert.equal(r2.status, 'done', 'second insert drains');
  assert.equal(cntOf(b.gameSwitch, 18), 1, 'already-got insert feeds nothing (@0x151396 leg)');
});

test('challenge LIVE SF2: the op199 cross lands in the host toast queue (ShowChallPop @0x1a1bad), drained per frame', async () => {
  const { loop } = await bootLoop();
  assert.equal(typeof loop.challengeQueue, 'function', 'the loop exports the toast-queue verb (ExtraPopManager::AddExtraPop @0x1e1a04)');
  loop.startBlock(233095); // [1,64x5,199(id 68),195,195,2]; row 68 = [-1,-1,1]: first feed crosses
  const r = driveToEnd(loop, null);
  assert.equal(r.status, 'done', `233095 drains (${r.status})`);
  const q = loop.challengeQueue();
  assert.deepEqual(q.pops, [{ id: 68 }], 'the exact tier hit queued a toast (cur == tier)');
  assert.equal(q.posts.length, 1, 'the server post queued alongside the pop');
  assert.equal(q.posts[0].id, 68);
  assert.match(q.posts[0].refusal, /^rop6-challenge-post-offline/, 'task 0x29 is dead offline (no bridge route), named, never sent');
  const q2 = loop.challengeQueue();
  assert.deepEqual(q2.pops, [], 'the drain cleared the pops');
  assert.deepEqual(q2.posts, [], 'the drain cleared the posts');
});

test('challenge LIVE SF2: a non-crossing feed queues nothing (at-max is silent)', async () => {
  const { loop } = await bootLoop();
  loop.startBlock(233095);
  assert.equal(driveToEnd(loop, null).status, 'done');
  loop.challengeQueue?.();
  loop.startBlock(233095); // second feed: cur 1 >= maxT 1 -> at-max, no cross
  assert.equal(driveToEnd(loop, null).status, 'done', 'the second feed drains');
  const q = loop.challengeQueue();
  assert.deepEqual(q.pops, [], 'no pop without a cross');
  assert.deepEqual(q.posts, [], 'no post without a cross');
});

test('challenge: op111 bakes kind 1, op112 kind 2 (H-BE4)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  // [p6-HUB] G2: the VALUE is constant 1 on the device (theater `movs r3,#1`
  // @0x19ba2c op112 / @0x19ba54 op111; ORIG `movs r3,#1` @0x14abbc) — the
  // (b != 0) normalize is the STACK server-tail flag, never the value.
  for (const [id, want] of [[112150, [1, 15, 1, null]], [8420, [2, 16, 1, null]]]) {
    const captured = [];
    const sess = createRoP6Session({
      chunks: b.chunks,
      gs: b.gameSwitch,
      gameState: { setSwitchExtra: (...a) => { captured.push(a); } },
    });
    sess.fireBlock(id);
    for (let i = 0; i < 12 && captured.length === 0; i += 1) sess.tick(1000 + i * 16);
    assert.deepEqual(captured[0], want, `block ${id} calls setSwitchExtra(kind,idx,value,counts) = ${JSON.stringify(want)} (movs r1 @0x14abda/@0x14abb6; counts=null sans host)`);
  }
});
});

// --- tests/rop6-collection.test.js ---
await __suiteDescribe("rop6-collection", async () => {
/** RoP6 (회색도시 2) Collection screen (gap G4) proofs.
 *
 * Drives the REAL shipped form-21 blob + xlsx sheets through the real model
 * (`src/ui/rop6/collection.js`) and paint (`src/render/rop6/collection-paint.js`).
 * Guest vaddrs cite the pack-6 main binary (libmyst2.original.4a6c17d3.arm32).
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(here, '..');
const A6 = path.join(ROOT, 'public', 'assets6');

function loadForm21() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  const { forms } = parseRoP6Forms(dec.get('/0'), blobs);
  return { form: forms[ROP6_COLLECTION_FORM - 1], blob: blobs[20], info: dec.get('/0') };
}
function loadTables() {
  const b = fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'));
  return parseRoP6Tables(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}
const { form: FORM21, blob: BLOB21, info: INFO0 } = loadForm21();
const T = loadTables();
const dvOf = (rows) => new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
const sh = (n) => T.sheets[`SET_${String(n).padStart(2, '0')}`];
const fffd = (s) => [...s].filter((c) => c === '\uFFFD').length; // decode-based: a grep for the escape false-positives

function tiersOf(id) { // SET_19 tier thresholds s16@+8/+0xc/+0x10 ([r6,#8/#0xc/#0x10] @0x1694d2/@0x1694e6/@0x1694f8)
  const v = dvOf(sh(19).rows);
  return [v.getInt16(id * 24 + 8, true), v.getInt16(id * 24 + 0xc, true), v.getInt16(id * 24 + 0x10, true)];
}
function seedsOf(id) { // SET_19 newread seeds s8@+0x14 (InitChallenge @0x151032)
  return dvOf(sh(19).rows).getInt8(id * 24 + 0x14);
}

test('P6-CC form 21: blob pins + cited rects resolve by name', () => {
  assert.equal(BLOB21.length, 8368);
  assert.equal(FORM21.formId, 21);
  const els = rop6UiFormElements(BLOB21, INFO0, FORM21);
  assert.equal(els.length, 127);
  const byName = new Map(els.map((e) => [e.name, e]));
  const want = [
    ['m_pnlTouch_TrophyBtn', 8176, 910, 78, 220, 104], ['m_pnlTouch_EndingBtn', 8208, 910, 182, 220, 104],
    ['m_pnlTouch_ArtworkBtn', 8240, 910, 286, 220, 104], ['m_pnlTouch_SoundBtn', 8272, 910, 390, 220, 104],
    ['m_pnlTouch_TabBtn0', 8048, 757, -8, 154, 84], ['m_pnlTouch_TabBtn3', 8144, 294, -8, 154, 84],
    ['m_pnlTouch_CancelBtn', 8304, 4, -8, 135, 106],
    ['m_pnlTrophyBase', 1304, 0, 86, 903, 621], ['m_pnlEndingBase', 3240, 0, 86, 903, 621],
    ['m_pnlArtSoundBase', 4144, 0, 86, 903, 621],
    ['m_pnlTrophyFileBase', 1340, 0, 86, 941, 224], ['m_pnlEndingFileBase', 3276, 0, 86, 903, 203],
    ['m_pnlArtSoundFileBase', 4180, 0, 86, 903, 150],
    ['m_pnlEachModeCompRateArea', 5896, 169, 14, 464, 35], ['m_pnlTotalCompRateArea', 5864, 16, 14, 668, 35],
    ['m_pnlArtworkScreen', 8336, 0, 0, 1280, 768],
    ['m_pnlTouch_TrophyFile_Reword_AcceptBtn', 2892, 45, 138, 127, 101],
    ['m_pnlTouch_ArtSoundFile_ViewBtn', 4904, 25, 119, 124, 75],
    ['m_pnlTrophyFile_GageArea', 1872, 56, 233, 500, 16],
    ['m_sgArtSoundFile_StopBtn', 4788, 25, 119, 124, 75],
    ['m_sgSoundPlayingMark', 5732, 306, 470, 67, 27],
    ['m_pnlUpdateCount_Trophy0', 6452, 929, 82, 22, 35],
    ['m_pnlUpdateCount_Trophy2', 6644, 900, 82, 51, 35],
    ['m_pnlUpdateCount_Sound2', 7628, 900, 394, 51, 35],
    ['m_sgTabBtn0_NewMark', 7696, 728, -20, 114, 69],
    ['m_sgTabBtn3_NewMark', 7948, 265, -20, 114, 69],
  ];
  for (const [name, off, x, y, w, h] of want) {
    const e = byName.get(name);
    assert.ok(e, `named element ${name}`);
    assert.equal(e.offset, off, name);
    assert.deepEqual({ x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h }, { x, y, w, h }, name);
  }
  // Ending rows have NO touch panel anywhere in the blob (Dummy touch @0x165b4c).
  assert.ok(!els.some((e) => /EndingFile.*(Touch|Btn)/.test(e.name)), 'no ending row tap surface');
  // No Touch_StopBtn panel exists: the Stop clone carries its own tap handler
  // (SetEventHandler @0x169db8), hit-tested as the row's [row+0x1c] button.
  assert.ok(!els.some((e) => /Stop.*Touch|Touch.*Stop/.test(e.name)), 'no stop touch panel');
  // Tab-mark const pins (reversed order, matching the tab buttons).
  assert.deepEqual(ROP6_COLLECTION_TABMARKS.map((t) => [t.x, t.w, t.off]),
    [[728, 114, 7696], [573, 114, 7780], [419, 114, 7864], [265, 114, 7948]]);
  assert.deepEqual([ROP6_COLLECTION_RECTS.playingMark.x, ROP6_COLLECTION_RECTS.playingMark.y,
    ROP6_COLLECTION_RECTS.playingMark.w, ROP6_COLLECTION_RECTS.playingMark.h], [306, 470, 67, 27]);
});

test('P6-CC sheets: counts, strides, category census, subtab/rate/locked strings', () => {
  assert.deepEqual([sh(19).count, sh(19).stride], [99, 24]);
  assert.deepEqual([sh(20).count, sh(20).stride], [103, 20]);
  assert.deepEqual([sh(21).count, sh(21).stride], [30, 12]);
  assert.deepEqual([sh(22).count, sh(22).stride], [30, 12]);
  const census = (n, stride, at) => {
    const v = dvOf(sh(n).rows); const m = new Map();
    for (let r = 0; r < sh(n).count; r += 1) { const c = v.getInt16(r * stride + at, true); m.set(c, (m.get(c) || 0) + 1); }
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  };
  assert.deepEqual(census(19, 24, 0x16), [[0, 18], [1, 7], [2, 74]]); // b22 (BE §1)
  assert.deepEqual(census(20, 20, 2), [[0, 100], [1, 1], [2, 1], [3, 1]]);
  assert.deepEqual(census(21, 12, 0), [[0, 30]]); // artwork subtabs 1,2 are empty on shipped data
  assert.deepEqual(census(22, 12, 0), [[0, 29], [1, 1]]);
  const v7 = dvOf(sh(7).rows);
  const s7 = (slot) => getRoP6Text(T, v7.getUint32(slot, true));
  assert.deepEqual([0x84, 0x88, 0x8c].map(s7), ['게임진행', '수집요소', '기타']);
  assert.deepEqual([0x90, 0x94, 0x98, 0x9c].map(s7), ['배드', '노멀', '트루', '히든']);
  assert.deepEqual([0xa0, 0xa4, 0xa8].map(s7), ['시나리오', '클로즈업', '보너스']);
  assert.deepEqual([0xac, 0xb0].map(s7), ['BGM', '보너스']);
  assert.deepEqual([0x68, 0x6c, 0x70, 0x74, 0x78].map(s7), [
    '전체 수집율 %d%% (%d/%d)', '도전과제 수집율 %d%% (%d/%d)', '엔딩 수집율 %d%% (%d/%d)',
    '아트워크 수집율 %d%% (%d/%d)', '사운드 수집율 %d%% (%d/%d)',
  ]);
  assert.equal(s7(0x7c), '--달성해야 정보 표시--');
  assert.equal(s7(0x80), '--수집하지 못한 항목--');
  for (let off = 0x68; off <= 0xb0; off += 4) assert.equal(fffd(s7(off)), 0, `SET_07 slot 0x${off.toString(16)}`);
});

test('P6-CC sheets: numeric lanes (tiers, art sets, sound ids) + 9998 leg dead', () => {
  let tierMax = 0;
  for (let id = 0; id < 99; id += 1) for (const t of tiersOf(id)) { if (t > tierMax) tierMax = t; }
  assert.ok(tierMax > 0 && tierMax <= 9998, `max tier ${tierMax} keeps the >9998 leg @0x16946a dead`);
  const v21 = dvOf(sh(21).rows);
  for (let r = 0; r < 30; r += 1) { // LoadImgSet args @0x169e82/@0x169e98
    assert.ok(v21.getInt16(r * 12 + 8, true) >= 0 && v21.getInt16(r * 12 + 8, true) < 1940, `art set row ${r}`);
    assert.equal(v21.getInt16(r * 12 + 10, true), 0, `art cut row ${r}`);
  }
  const v22 = dvOf(sh(22).rows);
  for (let r = 0; r < 30; r += 1) { // ChPlaySound arg @0x169d34; all < SOUND rows
    const id = v22.getInt16(r * 12 + 2, true);
    assert.ok(id >= 0 && id < sh(1).count, `sound id row ${r}`);
    assert.ok(getRoP6Text(T, dvOf(sh(1).rows).getUint32(id * 24 + 16, true)).length > 0);
  }
  // Newread seeds: 25 ones (fresh-device trophy badges + 25% — InitChallenge @0x151032).
  let ones = 0; const perCat = [0, 0, 0];
  const v19 = dvOf(sh(19).rows);
  for (let id = 0; id < 99; id += 1) {
    if (seedsOf(id) === 1) { ones += 1; perCat[v19.getInt16(id * 24 + 0x16, true)] += 1; }
    else assert.equal(seedsOf(id), 0, `seed row ${id}`);
  }
  assert.equal(ones, 25);
  assert.deepEqual(perCat.reduce((a, b) => a + b, 0), 25);
  assert.deepEqual(perCat, [18, 7, 0], 'AV9 C4: cats 0-1 fully new, cat 2 none');
});

test('P6-CC model fresh-zero: all locked, 0% everywhere, locked strings exact', () => {
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf } });
  assert.equal(model.modes.length, 4);
  assert.deepEqual(model.modes.map((m) => m.subs.map((s) => s.rows.length)), [[18, 7, 74], [100, 1, 1, 1], [30, 0, 0], [29, 1]]);
  assert.deepEqual(model.modes.map((m) => m.subs.map((s) => s.name)),
    [['게임진행', '수집요소', '기타'], ['배드', '노멀', '트루', '히든'], ['시나리오', '클로즈업', '보너스'], ['BGM', '보너스']]);
  for (const m of model.modes) {
    assert.equal(m.rate.got, 0, m.key); assert.equal(m.rate.pct, 0, m.key);
    for (const s of m.subs) for (const r of s.rows) {
      assert.equal(r.isNew, false);
      if (m.key === 'trophy') { assert.equal(r.achieved, false); assert.equal(r.name, '--달성해야 정보 표시--'); }
      else { assert.equal(r.unlocked, false); assert.equal(r.name, '--수집하지 못한 항목--'); }
    }
  }
  assert.deepEqual([model.totalRate.got, model.totalRate.total, model.totalRate.pct], [0, 262, 0]);
  assert.equal(model.totalRateText, '전체 수집율 0% (0/262)');
  assert.equal(model.modes[0].rateText, '도전과제 수집율 0% (0/99)');
  assert.deepEqual(model.newCounts, [0, 0, 0, 0]);
});

test('P6-CC model seeded+unlocked: badges, rates, min-1 rule, content rows', () => {
  const extra = new Map([[0, new Map([[0, 1], [1, 2], [100, 1]])], [1, new Map([[0, 1]])], [2, new Map([[0, 2]])]]);
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: { tiers: tiersOf, getExtra: (k, id) => extra.get(k)?.get(id) ?? 0, getNewread: seedsOf },
  });
  assert.deepEqual(model.newCounts, [25, 2, 1, 0]); // 25 seeds + extra==1 rows
  assert.deepEqual(model.modes[0].rate, { got: 25, total: 99, pct: 25 });
  assert.equal(model.modes[0].rateText, '도전과제 수집율 25% (25/99)');
  assert.deepEqual(model.modes[1].rate, { got: 3, total: 103, pct: 2 }); // 100*3/103 = 2.9 -> 2
  assert.equal(model.modes[1].rateText, '엔딩 수집율 2% (3/103)');
  assert.deepEqual(model.modes[3].rate, { got: 1, total: 30, pct: 3 }); // 100*1/30 = 3.3 -> 3
  const seedsOnly = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } });
  assert.deepEqual([seedsOnly.totalRate.got, seedsOnly.totalRate.total, seedsOnly.totalRate.pct], [25, 262, 9]); // trunc(2500/262)
  assert.equal(seedsOnly.totalRateText, '전체 수집율 9% (25/262)');
  assert.deepEqual(roP6CollectionRate(1, 262), { got: 1, total: 262, pct: 1 }); // min-1 @0x16929a
  assert.deepEqual(roP6CollectionRate(0, 0), { got: 0, total: 0, pct: 0 }); // empty art subtab
  assert.equal(roP6CollectionRateText('사운드 수집율 %d%% (%d/%d)', { got: 29, total: 30, pct: 96 }), '사운드 수집율 96% (29/30)');
  const end0 = model.modes[1].subs[0].rows[0];
  assert.deepEqual([end0.unlocked, end0.isNew, end0.name], [true, true, '핸들링']);
  assert.ok(end0.desc.includes('소완국') && end0.hasHint && end0.hint.length > 0);
  assert.equal(fffd(end0.name + end0.desc + end0.hint), 0);
  const end1 = model.modes[1].subs[0].rows[1];
  assert.deepEqual([end1.unlocked, end1.isNew], [true, false]); // state 2 = seen
  const art0 = model.modes[2].subs[0].rows[0];
  assert.deepEqual([art0.name, art0.set, art0.cut], ['혼란', 727, 0]);
  const snd0 = model.modes[3].subs[0].rows[0];
  assert.equal(snd0.name, ' Twilight');
});

test('P6-CC model trophy progress: tiers, clamps, points cascade, gauge math', () => {
  const id = 21; // shipped three-tier row: [50,100,150] x [10,100,300] (BE's [20,100,597] triple exists nowhere at the code offsets)
  assert.deepEqual(tiersOf(id), [50, 100, 150]);
  const mk = (nr, grade, counter) => roP6CollectionRowsModel({
    tables: T, sw: { tiers: tiersOf, getNewread: (i) => (i === id ? nr : 0), getGrade: (i) => (i === id ? grade : 0), getCounter: (i) => (i === id ? counter : 0) },
  }).modes[0].subs.flatMap((s) => s.rows).find((r) => r.id === id);
  const r0 = mk(1, 0, 7);
  assert.deepEqual([r0.next, r0.max, r0.cur, r0.points, r0.over9998], [50, 150, 7, 10, false]);
  assert.equal(roP6CollectionProgressText(r0), '7/50');
  assert.equal(roP6CollectionGaugeFill(r0.cur, r0.next), Math.trunc((7 * 501) / 50));
  const r1 = mk(1, 1, 120);
  assert.deepEqual([r1.next, r1.cur, r1.points], [100, 120, 100]);
  assert.equal(roP6CollectionGaugeFill(r1.cur, r1.next), 501); // cur >= next -> full @0x169556
  const r2 = mk(1, 3, 9999);
  assert.deepEqual([r2.next, r2.cur, r2.points], [150, 150, 300]); // grade 3 -> tier 2 @0x150dae; cur clamps to next @0x16945c
  assert.equal(roP6CollectionGaugeFill(0, 20), 0); // cur <= 0 -> 0 @0x1695bc
  assert.equal(roP6CollectionGaugeFill(5, 0), 0);
  assert.deepEqual(roP6CollectionMedals(0), { bronze: false, silver: false, gold: false, blank: true });
  assert.deepEqual(roP6CollectionMedals(2), { bronze: true, silver: true, gold: false, blank: false });
  assert.equal(roP6CollectionIndexText({ pos: 41, achieved: true }), '42'); // pos+1 through native %d
  assert.equal(roP6CollectionIndexText({ pos: 0, achieved: true }), '1'); // unpadded native %d
  assert.equal(roP6CollectionIndexText({ pos: 0, achieved: false }), ''); // locked = blank (empty +0x48)
  assert.equal(roP6CollectionProgressText({ next: null }), '');
  assert.equal(roP6CollectionProgressText({ cur: 7, next: 50, over9998: false }), '7/50'); // %d/%d @0x7b15e0
  assert.equal(roP6CollectionProgressText({ cur: 7, next: 10050, over9998: true }), '7/???'); // %d/??? @0x7b15d8
  assert.equal(roP6CollectionPointsText({ points: 300 }), '+300'); // +%d @0x7b15e8
  assert.equal(roP6CollectionPointsText({ points: 0 }), '');
  assert.equal(ROP6_COLLECTION_CLAIM_TASK, 0x2a); // movs r0,#0x2a @0x169a28
});

test('P6-CC mount: mode/subtab taps, form cross-check, scroll windows', () => {
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const els = rop6UiFormElements(BLOB21, INFO0, rop6CloneFormAdjusted(FORM21, rop6AdjustFormTree(FORM21, BLOB21)));
  assert.deepEqual([scr.state.mode, scr.state.sub], [0, 0]);
  // Every mode touch rect routes to its named panel: the centre's topmost
  // blob element is the mode panel itself, barring only the fullscreen
  // artwork overlay @8336 (hidden unless art is open — entry usability).
  for (const m of ROP6_COLLECTION_MODES) {
    const cx = m.touch.x + 4; const cy = m.touch.y + 4;
    assert.deepEqual(scr.tapMode(cx, cy), { kind: 'mode', mode: m.idx, key: m.key, changed: m.idx !== 0 });
    const stack = els.filter((e) => cx >= e.rect.x && cx < e.rect.x + e.rect.w && cy >= e.rect.y && cy < e.rect.y + e.rect.h)
      .map((e) => e.offset).sort((a, b) => a - b);
    assert.ok(stack.includes(m.touch.off), `${m.key}: panel covers its centre`);
    assert.ok(stack.every((o) => o <= m.touch.off || o === 8336), `${m.key}: nothing above but the overlay`);
  }
  assert.deepEqual(scr.tapMode(0, 500), { kind: 'none', why: 'hit-elsewhere' });
  // Subtabs: ending has 4 live, sound 2; artwork sub 2 switches to an EMPTY list.
  scr.tapMode(165, 187);
  assert.equal(scr.tapTab(380, 10).sub, 0);
  assert.equal(scr.tapTab(845, 10).sub, 3);
  assert.equal(scr.subtab().rows.length, 1); // 히든 = row 102 only
  scr.tapMode(165, 396);
  assert.equal(scr.tapTab(845, 10).kind, 'none'); // only 2 live in sound mode
  scr.tapMode(165, 292);
  assert.equal(scr.tapTab(690, 10).sub, 2);
  assert.equal(scr.subtab().rows.length, 0); // 보너스 artwork: empty on shipped data
  assert.deepEqual(scr.window(), { first: 0, last: -1, y0: 0, scroll: 0, max: 0, count: 0 });
  // Scroll: trophy sub 0 (18 rows x 224 over 621): first/last/y0 verbatim.
  scr.tapMode(165, 83); scr.tapTab(380, 10);
  assert.deepEqual(scr.window(), { first: 0, last: 2, y0: 0, scroll: 0, max: 18 * 224 - 621, count: 18 });
  scr.scrollTo(224);
  assert.deepEqual(scr.window(), { first: 1, last: 3, y0: 0, scroll: 224, max: 18 * 224 - 621, count: 18 });
  scr.scrollTo(10 ** 9);
  const wmax = scr.window();
  assert.equal(wmax.scroll, 18 * 224 - 621);
  assert.equal(wmax.last, 17);
  const r0 = scr.rowRect(1);
  assert.deepEqual([r0.x, r0.w, r0.h], [377, 903, 224]); // anchored Form 21 base origin + pitch stack @0x168894
  // Cancel + artwork-screen taps.
  assert.deepEqual(scr.tapCancel(10, 10), { kind: 'cancel', cite: '@0x16a448' });
  assert.deepEqual(scr.tapCancel(500, 500), { kind: 'none', why: 'hit-elsewhere' });
  assert.deepEqual(scr.tapArtwork(640, 384), { kind: 'none', why: 'artwork-closed' });
  assert.throws(() => mountRoP6CollectionScreen({ formId: 20 }, model), /form 21/);
  assert.throws(() => mountRoP6CollectionScreen(FORM21, { modes: [] }), /bad-model/);
});

test('P6-CC taps: claim/view/play intents, refusals, release-new writes', () => {
  const extra = new Map([[1, new Map([[0, 1]])], [2, new Map([[0, 2]])]]);
  const writes = [];
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: {
      tiers: tiersOf, getNewread: seedsOf, getRewardable: (i) => (i === 0 ? 1 : 0),
      getExtra: (k, id) => extra.get(k)?.get(id) ?? 0,
      setExtra: (k, id, v) => writes.push(['extra', k, id, v]),
      setNewread: (id, v) => writes.push(['newread', id, v]),
    },
  });
  const hostSw = { setExtra: (k, id, v) => writes.push(['extra', k, id, v]), setNewread: (id, v) => writes.push(['newread', id, v]) };
  const scr = mountRoP6CollectionScreen(FORM21, model, { sw: hostSw });
  // Trophy row 0 (cat 0, pos 0): claim button tap -> T42 intent (routed by route()).
  scr.tapMode(165, 83); scr.tapTab(380, 10);
  const rr = scr.rowRect(0);
  const claim = scr.tapRow(rr.x + 722 + 4, rr.y + 52 + 4);
  assert.deepEqual(claim, { kind: 'claim', id: 0, qi: 0, task: 0x2a, cite: '@0x165e20/@0x169a32' });
  assert.deepEqual(scr.tapRow(rr.x + 400, rr.y + 40), { kind: 'none', why: 'trophy-body-untappable' });
  // Ending rows: Dummy touch, always none.
  scr.tapMode(165, 187); scr.tapTab(380, 10);
  const er = scr.rowRect(0);
  assert.deepEqual(scr.tapRow(er.x + 400, er.y + 40), { kind: 'none', why: 'ending-dummy-touch (@0x165b4c)' });
  // Artwork row 0 unlocked: view -> art intent -> close by screen tap.
  scr.tapMode(165, 292); scr.tapTab(380, 10);
  const ar = scr.rowRect(0);
  const view = scr.tapRow(ar.x + 25 + 4, ar.y + 33 + 4);
  assert.deepEqual(view, { kind: 'view-art', id: 0, set: 727, cut: 0, cite: '@0x169e88' });
  assert.deepEqual(scr.tapRow(ar.x + 400, ar.y + 40), { kind: 'none', why: 'artwork-open' });
  // The 99-unit guard swallows the immediate close tap; 10 draws arm it.
  const early = scr.tapArtwork(640, 384);
  assert.equal(early.kind, 'none');
  assert.ok(early.why.includes('artwork-guard-99'));
  scr.stepArt(ROP6_COLLECTION_ART_GUARD_DRAWS);
  const closed = scr.tapArtwork(640, 384);
  assert.equal(closed.kind, 'close-art');
  // Artwork row 1 LOCKED (extra 0): no button.
  const ar1 = scr.rowRect(1);
  assert.deepEqual(scr.tapRow(ar1.x + 25 + 4, ar1.y + 33 + 4), { kind: 'none', why: 'locked-row-no-button (@0x165c3a)' });
  // Sound row 0 (state 2 = seen): play intent with the sheet sound id.
  scr.tapMode(165, 396); scr.tapTab(380, 10);
  const sr = scr.rowRect(0);
  const play = scr.tapRow(sr.x + 25 + 4, sr.y + 33 + 4);
  assert.equal(play.kind, 'play-sound');
  assert.equal(play.soundId, dvOf(sh(22).rows).getInt16(2, true)); // ChPlaySound arg @0x169d34
  // Release-new over the sound subtab: no news -> no writes; trophy subtab writes 2s.
  assert.deepEqual(scr.releaseNew(0, 28), { writes: [] });
  scr.tapMode(165, 83); scr.tapTab(380, 10);
  const rel = scr.releaseNew(0, 17);
  assert.ok(rel.writes.length > 0 && rel.writes.every((w) => w.to === 2)); // SetChallengeNewRead(id,2) @0x16a2bc
  assert.ok(writes.some((w) => w[0] === 'newread' && w[2] === 2));
  // No host setters: named refusal, never throws.
  const bare = mountRoP6CollectionScreen(FORM21, roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } }));
  const refused = bare.releaseNew(0, 17);
  assert.equal(refused.refusal, 'rop6-collection-release-needs-host');
});

test('P6-CC paint: plans, pixels, rates, scrollbar, real artwork', async () => {
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf, getExtra: (k, id) => (k === 0 && id < 3 ? 1 : 0) } });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const px = new Uint8Array(1280 * 768);
  const texts = [];
  const ctx = {
    fill: 'none',
    setFill(k) { this.fill = k; },
    fillRect(x, y, w, h) {
      const y0 = Math.max(0, y); const y1 = Math.min(768, y + h);
      const x0 = Math.max(0, x); const x1 = Math.min(1280, x + w);
      for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) px[yy * 1280 + xx] = 1;
    },
    text(str, x, y, w, h, role) { texts.push({ str, x, y, w, h, role }); },
    drawImage() { texts.push({ str: '[art]', x: 0, y: 0, w: 0, h: 0, role: 'art' }); },
  };
  const plan = planRoP6CollectionList(scr);
  assert.equal(plan.mode, 'trophy');
  assert.equal(plan.rows.length, 3); // 621/224 -> first..last 0..2
  assert.ok(plan.rows[0].texts.some((t) => t.role === 'title' && t.str.length > 0));
  assert.ok(plan.rows.every((r) => r.gauge && r.medals));
  const stats = paintRoP6CollectionList(ctx, plan);
  assert.equal(stats.rows, 3);
  assert.ok(stats.texts > 0 && stats.fills > 0);
  const ink = px.reduce((a, b) => a + b, 0);
  assert.ok(ink > 20000, `non-blank paint (${ink} px)`); // a blank buffer fails here
  assert.ok(texts.some((t) => t.role === 'each-rate') === false); // rates painted separately
  const rstats = paintRoP6CollectionRates(ctx, scr);
  assert.equal(rstats.texts, 2);
  assert.ok(texts.some((t) => t.role === 'each-rate' && t.str === '도전과제 수집율 25% (25/99)'));
  assert.ok(texts.some((t) => t.role === 'total-rate' && t.str.startsWith('전체 수집율')));
  // Ending paint: locked rows show the locked template, unlocked show name+hint.
  scr.tapMode(165, 187); scr.tapTab(380, 10);
  const eplan = planRoP6CollectionList(scr);
  assert.equal(eplan.rows.length, 4); // 621/203 -> 0..3
  assert.ok(eplan.rows[0].texts.some((t) => t.role === 'title' && t.str === '핸들링'));
  assert.ok(eplan.rows[0].texts.some((t) => t.role === 'hint'));
  assert.ok(eplan.rows[3].texts.some((t) => t.role === 'locked' && t.str === '--수집하지 못한 항목--'));
  // Scrollbar: trophy sub 0 scrolls (18*224 > 621); sound sub 1 does not.
  scr.tapMode(165, 83); scr.tapTab(380, 10);
  const sb = paintRoP6CollectionScrollbar(ctx, scr);
  assert.ok(sb.thumb && sb.thumb.h >= 20 && sb.thumb.h < 551);
  scr.tapMode(165, 396); scr.tapTab(535, 10);
  assert.deepEqual(paintRoP6CollectionScrollbar(ctx, scr), { thumb: null }); // 1x150 < 621
  // Real artwork through the real loader: opaque pixels land, blank fails.
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const art = await loadRoP6CollectionArt({ kind: 'view-art', id: 0, set: 727, cut: 0 }, loader.loadImage);
  assert.ok(!art.refusal, `art refusal: ${art.refusal}`);
  assert.ok(art.opaquePx > 1000, `art 727/0 opaque ${art.opaquePx}`);
  const painted = paintRoP6CollectionArt(ctx, art);
  assert.equal(painted.painted, true);
  assert.deepEqual(painted.dst, { x: 0, y: 0, w: 1280, h: 768, off: 8336, id16: 0x7f });
  const bad = await loadRoP6CollectionArt({ kind: 'view-art', id: 0, set: 99999, cut: 0 }, loader.loadImage);
  assert.ok(bad.refusal.includes('rop6-collection-art-missing')); // refused by name, never throws
  assert.deepEqual(await loadRoP6CollectionArt({ kind: 'play-sound' }, loader.loadImage), { refusal: 'rop6-collection-art-bad-intent:play-sound' });
});

function makeRecordingAudio() {
  const els = new Map();
  const factory = ({ key }) => {
    const el = { loop: false, src: '', volume: 1, played: 0, paused: 0, play() { this.played += 1; }, pause() { this.paused += 1; } };
    els.set(key, el);
    return el;
  };
  const ctl = createRoP6AudioController({ tables: T, soundExists: () => true, createAudioElement: factory });
  return { ctl, els, ops: () => ctl.callsOf().map((c) => c.op) };
}

function soundRowFixture() {
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: { tiers: tiersOf, getNewread: seedsOf, getExtra: (k, id) => (k === 2 && id === 0 ? 2 : 0) },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  scr.tapMode(165, 396); scr.tapTab(380, 10);
  const r = scr.rowRect(0);
  return { model, scr, pt: { x: r.x + 25 + 4, y: r.y + 33 + 4 } };
}

test('P6-CC sound route: enter→preview→preview→stop→leave order on the real controller, close→restore', async () => {
  const prevPolicy = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    const { scr, pt } = soundRowFixture();
    const { ctl, ops } = makeRecordingAudio();
    const soundId = scr.subtab().rows[0].soundId;
    const entered = scr.tapMode(165, 396);
    assert.deepEqual(await routeRoP6CollectionIntent(scr, entered, { audio: ctl }), { entered: false, left: false }, 'already in 3: no edge');
    assert.deepEqual(ops(), [], 'no verbs without the mode edge');
    const away = scr.tapMode(165, 83);
    assert.deepEqual(await routeRoP6CollectionIntent(scr, away, { audio: ctl }), { entered: false, left: true });
    const back = scr.tapMode(165, 396);
    assert.deepEqual(await routeRoP6CollectionIntent(scr, back, { audio: ctl }), { entered: true, left: false });
    const play1 = scr.tapRow(pt.x, pt.y);
    assert.equal(play1.kind, 'play-sound');
    assert.deepEqual(await routeRoP6CollectionIntent(scr, play1, { audio: ctl }), { previewed: 0, soundId });
    assert.deepEqual(scr.state.playing, { id: 0, soundId });
    assert.equal(scr.state.markShown, true);
    const play2 = scr.tapRow(pt.x, pt.y);
    assert.equal(play2.kind, 'stop-sound', 'the playing row shows the Stop clone (@0x169b82-8e)');
    const stopOut = await routeRoP6CollectionIntent(scr, play2, { audio: ctl });
    assert.deepEqual(stopOut, { stopped: 0 });
    assert.equal(scr.state.playing, null);
    assert.equal(scr.state.markShown, false);
    const play3 = scr.tapRow(pt.x, pt.y);
    assert.equal(play3.kind, 'play-sound', 'stop swaps the Play clone back (@0x169f8c-9e)');
    await routeRoP6CollectionIntent(scr, play3, { audio: ctl });
    const leave = scr.tapMode(165, 83);
    await routeRoP6CollectionIntent(scr, leave, { audio: ctl });
    assert.deepEqual(scr.state.playing, { id: 0, soundId }, '+0x7f4 survives the mode leave (3 writers only)');
    assert.equal(scr.state.markShown, false, 'leave hides the mark (@0x16a0b2)');
    const stop6 = ['stop', 'stop', 'stop', 'stop', 'stop', 'stop'];
    assert.deepEqual(ops(), [
      ...stop6, 'restore-skip', 'restore-skip', // the first leave (fresh backup)
      'soundmode-backup', ...stop6, // enter @0x168d78-9e
      'stop', 'volume', 'play', // preview @0x169d00-3c
      'stop', // stop @0x169f58
      'stop', 'volume', 'play', // preview again
      ...stop6, 'restore-skip', 'restore-skip', // leave @0x169ff4-46
    ]);
    // Close (cancel) while in mode 3 restores too (ShowMenu(false)+mode3 @0x16a8fc).
    const { scr: scr2 } = soundRowFixture();
    const rec2 = makeRecordingAudio();
    const cancel = scr2.tapCancel(10, 10);
    assert.equal(cancel.kind, 'cancel');
    assert.deepEqual(await routeRoP6CollectionIntent(scr2, cancel, { audio: rec2.ctl }), { noop: true, restored: true });
    assert.deepEqual(rec2.ops(), [...stop6, 'restore-skip', 'restore-skip']);
    // Missing audio refuses by name and never throws.
    assert.equal((await routeRoP6CollectionIntent(scr, play1, {})).refusal, 'rop6-collection-audio-hostless');
  } finally {
    setActiveRoP6PatchPolicy(prevPolicy);
  }
});

test('P6-CC stop: plan button follows [menu+0x7f4], mark paints only while playing', async () => {
  const { scr, pt } = soundRowFixture();
  const { ctl } = makeRecordingAudio();
  const texts = [];
  const ctx = { setFill() {}, fillRect() {}, text(s, x, y, w, h, role) { texts.push(role); }, drawImage() {} };
  const px = [];
  const mctx = { setFill(k) { px.push(['fill', k]); }, fillRect(x, y, w, h) { px.push(['rect', x, y, w, h]); }, text() {}, drawImage() {} };
  assert.equal(planRoP6CollectionList(scr).rows[0].button, 'play');
  assert.deepEqual(paintRoP6CollectionMark(mctx, scr), { shown: false });
  await routeRoP6CollectionIntent(scr, scr.tapRow(pt.x, pt.y), { audio: ctl });
  assert.equal(planRoP6CollectionList(scr).rows[0].button, 'stop', 'Stop clone for idx == +0x7f4 (@0x169c74)');
  const shown = paintRoP6CollectionMark(mctx, scr);
  assert.deepEqual([shown.shown, shown.rect.x, shown.rect.y, shown.rect.w, shown.rect.h], [true, 306, 470, 67, 27]);
  const stop = scr.tapRow(pt.x, pt.y);
  assert.equal(stop.kind, 'stop-sound');
  await routeRoP6CollectionIntent(scr, stop, { audio: ctl });
  assert.equal(planRoP6CollectionList(scr).rows[0].button, 'play');
  assert.deepEqual(paintRoP6CollectionMark(mctx, scr), { shown: false });
});

test('P6-CC art route: staged set loads, guard needs 10 draws, fade hides', async () => {
  assert.equal(ROP6_COLLECTION_ART_GUARD_DRAWS, 10); // Init(0,100,10) @0x169eb6, guard @0x165fde
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: { tiers: tiersOf, getNewread: seedsOf, getExtra: (k, id) => (k === 1 && id === 0 ? 1 : 0) },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  scr.tapMode(165, 292); scr.tapTab(380, 10);
  const r = scr.rowRect(0);
  const view = scr.tapRow(r.x + 25 + 4, r.y + 33 + 4);
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const out = await routeRoP6CollectionIntent(scr, view, { loadImage: loader.loadImage });
  assert.equal(out.loaded.set, 727);
  assert.ok(out.loaded.opaquePx > 1000, `staged 727/0 opaque ${out.loaded.opaquePx}`);
  assert.equal(scr.tapArtwork(640, 384).kind, 'none', 'guard swallows the fresh tap');
  scr.stepArt(9);
  assert.equal(scr.tapArtwork(640, 384).kind, 'none', '9 draws still guard');
  scr.stepArt(1);
  assert.equal(scr.tapArtwork(640, 384).kind, 'close-art', '10 draws arm the close');
  assert.ok(scr.state.artFade, 'close starts the fade-out (Init(100,0,10) @0x165ff8)');
  scr.stepArt(9);
  assert.ok(scr.state.artFade, 'fading at 9');
  scr.stepArt(1);
  assert.equal(scr.state.artFade, null, 'hide at 0 (@0x16700c)');
  assert.equal((await routeRoP6CollectionIntent(scr, view, {})).refusal, 'rop6-collection-art-no-loader');
});

test('P6-CC claim: T42 through the real net handle, medal on every success', async () => {
  // The NetCB medal dispatch (r5 @0x1698b6/@0x16992a/@0x169954/@0x16993e).
  assert.deepEqual(rop6CollectionMedalForGrade(0), { grade: -1, slot: ROP6_COLLECTION_MEDAL_SLOTS.none, path: 'none' });
  assert.deepEqual(rop6CollectionMedalForGrade(1), { grade: 0, slot: ROP6_COLLECTION_MEDAL_SLOTS.bronze, path: 'bronze' });
  assert.deepEqual(rop6CollectionMedalForGrade(2), { grade: 1, slot: ROP6_COLLECTION_MEDAL_SLOTS.silver, path: 'silver' });
  assert.deepEqual(rop6CollectionMedalForGrade(3), { grade: 2, slot: ROP6_COLLECTION_MEDAL_SLOTS.gold, path: 'gold' });
  assert.deepEqual(ROP6_COLLECTION_MEDAL_SLOTS, { none: -1, bronze: 0x2f4, silver: 0x2f8, gold: 0x2fc });
  assert.deepEqual([ROP6_COLLECTION_MEDAL_BODY_SLOT, ROP6_COLLECTION_MEDAL_TITLE_SLOT], [0x2ec, 0x2f0]);
  assert.deepEqual(
    [0x2f4, 0x2f8, 0x2fc].map((slot) => getRoP6Text(T, dvOf(sh(7).rows).getUint32(slot, true))),
    ['브론즈 메달', '실버 메달', '골드 메달'],
  ); // grade names feed r8 (@0x169932/@0x16995e/@0x169948); none feeds "" (0x7b15ec)
  assert.equal(roP6CollectionSprintfMedal('%s 보상을 받았습니다.', ''), ' 보상을 받았습니다.');
  assert.equal(roP6CollectionSprintfMedal('0%s 3%d포인트', '골드 메달', 300), '0골드 메달 3300포인트');
  for (const grade of [0, 1, 2, 3]) {
    const gsCalls = [];
    const gs = {
      setChallengeGrade: (id, v) => gsCalls.push(['grade', id, v]),
      setChallRewardable: (id, v) => gsCalls.push(['rewardable', id, v]),
      completeChallenge: () => gsCalls.push(['complete']),
    };
    const net = createRoP6Net({ gs, tables: T });
    const model = roP6CollectionRowsModel({
      tables: T,
      sw: {
        tiers: tiersOf, getNewread: seedsOf, getGrade: () => grade, getCounter: () => 7,
        getRewardable: (i) => (i === 0 ? 1 : 0),
      },
    });
    const scr = mountRoP6CollectionScreen(FORM21, model);
    scr.tapMode(165, 83); scr.tapTab(380, 10);
    const rr = scr.rowRect(0);
    const intent = scr.tapRow(rr.x + 722 + 4, rr.y + 52 + 4);
    assert.equal(intent.kind, 'claim');
    const out = await routeRoP6CollectionIntent(scr, intent, { net });
    assert.equal(out.sent, true, `grade ${grade}: T42 sent`);
    assert.equal(out.exchange.task, 42, 'StartNetwork(0x2a) @0x169a32');
    assert.equal(out.exchange.params, 'qi=0', 'qi=[row,#0x10] @0x1699c8, key @0x7b271c');
    assert.equal(out.exchange.result, 0, 'the bridge echo succeeds');
    assert.ok(JSON.stringify(out.exchange.json).includes('"result_point"'), 'the bridge echo carries the point only (bridge-side; EA)');
    assert.ok(out.exchange.skipped.some((s) => s.includes('updated_rank(absent)')), 'grade leg skips on the absent key (GetInt32Json @0x19512d + cbz @0x1991ce/d2; SetChallengeGrade @0x1991e0 skipped)');
    assert.ok(out.exchange.skipped.some((s) => s.includes('updated_reward_switch(absent)')), 'reward-switch leg skips too (cbz @0x1991ee/f2; SetChallRewardable @0x199200 skipped)');
    assert.ok(gsCalls.some((c) => c[0] === 'complete'), 'the unconditional tail runs (Save @0x199212 + CompleteChallenge @0x19921e)');
    assert.ok(out.medal, `grade ${grade}: medal fires on success (@0x169916)`);
    const want = rop6CollectionMedalForGrade(grade);
    assert.equal(out.medal.grade, want.grade);
    assert.equal(out.medal.id, 0);
    // Two sprintf buffers (@0x1698d8-8e body, @0x1698fc-904 title); r8 = grade
    // name, or "" on the none path (0x7b15ec) — never the row name.
    const gradeNames = ['', '브론즈 메달', '실버 메달', '골드 메달'];
    assert.equal(out.medal.gradeName, gradeNames[grade]);
    assert.ok(!out.medal.body.includes('%s') && !out.medal.title.includes('%s') && !out.medal.title.includes('%d'), 'both templates formatted');
    const rowPts = model.modes[0].subs[0].rows[0].points;
    assert.ok(out.medal.title.includes(String(rowPts)), `title carries [row,#0x58] points (${rowPts})`);
    if (grade === 0) {
      assert.equal(out.medal.body, ' 보상을 받았습니다.', 'none body = sprintf(0x2ec, "")');
      assert.ok(!out.medal.body.includes(model.modes[0].subs[0].rows[0].name), 'none %s is empty, not the row name');
    } else {
      assert.ok(out.medal.body.includes(gradeNames[grade]) && out.medal.title.includes(gradeNames[grade]), 'medal paths format the grade name in');
    }
  }
  // The refresh re-reads the row; unknown ids refuse by name.
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf, getRewardable: () => 0 } });
  assert.equal(refreshRoP6CollectionTrophyRow(model, 0).row.id, 0);
  assert.equal(refreshRoP6CollectionTrophyRow(model, 999).refusal, 'rop6-collection-refresh-unknown:999');
  assert.equal(refreshRoP6CollectionTrophyRow({ modes: [] }, 0).refusal, 'rop6-collection-refresh-hostless');
});

test('P6-CC claim: challenge 22 disarmed, hostless claim refuses', () => {
  assert.deepEqual(ROP6_COLLECTION_CHALLENGE22, { id: 22, cap: 597, bar: 597 });
  assert.deepEqual(tiersOf(22), [-1, -1, 597], 'SET_19 row 22: the grade-2 bar is 597');
  const cat = dvOf(sh(19).rows).getInt16(22 * 24 + 0x16, true);
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  scr.tapMode(165, 83);
  scr.tapTab([380, 535, 690][cat], 10);
  const idx = scr.subtab().rows.findIndex((r) => r.id === 22);
  assert.ok(idx >= 0, 'row 22 found in its cat subtab');
  scr.scrollTo(idx * 224); // bring row 22 into the [first..last] window
  const r = scr.rowRect(idx);
  // Fresh rewardable(22) == 0: the button is disarmed until rewardable arms.
  assert.equal(scr.subtab().rows[idx].rewardable, 0);
  assert.deepEqual(scr.tapRow(r.x + 722 + 4, r.y + 52 + 4), { kind: 'none', why: 'trophy-body-untappable' });
  return routeRoP6CollectionIntent(scr, { kind: 'claim', id: 0, qi: 0, task: 0x2a }, {}).then((out) => {
    assert.equal(out.refusal, 'rop6-collection-claim-hostless', 'no net handle: named refusal, never throws');
  });
});

test('P6-CC counts: 99+ rule, per-mode digits, tab marks', () => {
  assert.deepEqual([0, 25, 99, 100, 1000].map(roP6CollectionNewCountText), ['0', '25', '99', '99+', '99+']);
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: {
      tiers: tiersOf, getNewread: seedsOf,
      getExtra: (k, id) => ((k === 0 && id < 3) || (k === 1 && id === 0) || (k === 2 && id === 0) ? 1 : 0),
    },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const draws = [];
  const ctx = {
    setFill(k) { draws.push(['fill', k]); },
    fillRect(x, y, w, h) { draws.push(['rect', x, y, w, h]); },
    text(s, x, y, w, h, role) { draws.push(['text', s, role]); },
    drawImage() {},
  };
  const stats = paintRoP6CollectionModeCounts(ctx, scr);
  assert.deepEqual(stats.modes.map((m) => m.text), ['25', '3', '1', '1']);
  assert.deepEqual(stats.modes[0].shown, [{ ch: '5', panel: 0 }, { ch: '2', panel: 1 }], 'right-aligned: ones → panel 0');
  assert.ok(draws.some((d) => d[0] === 'text' && d[1] === '5' && d[2] === 'count-trophy-0'));
  scr.tapMode(165, 83); scr.tapTab(380, 10);
  const stats2 = paintRoP6CollectionModeCounts(ctx, scr);
  assert.ok(stats2.tabs[0].mark, 'trophy tab 0 has news (18 ones)');
});

// [p6-VPF] F3: the mode paint plan — rows at the (377,86) container origin.
test('rop6 collection VPF: ops plan rebases rows onto the template', () => {
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: {
      tiers: tiersOf, getNewread: seedsOf,
      getExtra: (k, id) => ((k === 0 && id < 3) || (k === 1 && id === 0) || (k === 2 && id === 0) ? 1 : 0),
    },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const { ops, refused } = planRoP6CollectionPaint(scr);
  assert.deepEqual(refused, []);
  const blobs = new Map(ops.filter((o) => o.t === 'blob').map((o) => [o.name, o]));
  assert.deepEqual([blobs.get('contentsBg').off, blobs.get('contentsBg').x, blobs.get('contentsBg').y], [248, 377, 0]);
  assert.equal(blobs.get('cancel').off, 5964);
  // Tabs: trophy has 3, sub 0 -> visual 0 Act (native collection_main),
  // the rest NoAct directly (no reversal).
  assert.equal(blobs.get('tab0Act').off, 384);
  assert.equal(blobs.get('tab1NoAct').off, 588);
  assert.equal(blobs.get('tab2NoAct').off, 840);
  assert.ok(!blobs.has('tab3NoAct'));
  // Row 0 sits on the template: BG at (377,86), title text left at x=478.
  const bg0 = blobs.get('row0Bg');
  assert.ok(bg0.off === 1444 || bg0.off === 1528);
  assert.deepEqual([bg0.x, bg0.y], [377, 86]);
  const texts = new Map(ops.filter((o) => o.t === 'text').map((o) => [o.area, o]));
  const title0 = texts.get('row0-title') ?? texts.get('row0-locked');
  assert.ok(title0 && title0.str.length > 0);
  if (texts.has('row0-title')) {
    assert.deepEqual([title0.x, title0.y, title0.slot, title0.mode, title0.color], [478, 117 + 22, 0, 0x11, 0xffffffff]);
  }
  // Rates ride device-abs rects (the mount's are parent-relative).
  assert.ok(texts.has('eachRate') && texts.has('totalRate'));
  assert.equal(texts.get('totalRate').y, 719 + 17);
});

// [p6-VPF] F3: the painter — populated inks, gaps refuse, never throws.
test('rop6 collection VPF: painter inks rows; gaps refuse, never throw', () => {
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const plan = planRoP6CollectionPaint(scr);
  const calls = [];
  const target = {
    text: (str, x, y, o) => { calls.push(['text', str, x, y, o.color, o.slot]); },
    artwork: (set, cut) => { calls.push(['artwork', set, cut]); },
    blitBlob: (off, x, y) => { calls.push(['blob', off, x, y]); },
  };
  const art = { blob: () => ({}), artwork: () => ({ w: 8, h: 8 }) };
  const r = paintRoP6CollectionPlan(plan, target, art);
  assert.deepEqual(r.refused, []);
  assert.ok(r.painted.text > 0 && r.painted.blob > 0);
  assert.ok(calls.some((c) => c[0] === 'blob' && c[1] === 248));
  const r2 = paintRoP6CollectionPlan(plan, target, { blob: () => null, artwork: () => null });
  assert.ok(r2.refused.includes('rop6-collection-blob-missing-248'));
  assert.ok(r2.painted.text > 0, 'texts survive missing art');
  const r3 = paintRoP6CollectionPlan({ ops: [null, { t: 'bogus' }, { t: 'text' }] }, target, art);
  assert.equal(r3.painted.skipped, 3);
});
});

// --- tests/rop6-console.test.js ---
await __suiteDescribe("rop6-console", async () => {
/** RoP6 console proof: the bridge debug console's 12 commands, gates, latch,
 * status shape and dialog dispatch.
 *
 * [p6-EB]. Owns ONLY this file. The strings live in src/game/rop6/console.js
 * as fromCharCode tables transcribed from the .so/dex bytes (see the header
 * there for every address); this suite pins every row's UTF-8 byte length +
 * first/last codepoint (values from D:/p6-brief/tmp-EB/q9.py, which also
 * verified the module's full bytes against the .so/dex -- ALL 50 ROWS
 * BYTE-EXACT), then proves the gates, the latch, the parser, the status
 * assembly and the per-head host actions through the real factory.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const FFFD = String.fromCharCode(0xfffd);
const utf8len = (s) => Buffer.from(s, 'utf8').length;
const firstLast = (s) => [s.charCodeAt(0), s.charCodeAt(s.length - 1)];

// Every string row: [key, utf8 bytes, first codepoint, last codepoint].
// Lengths are the native memcpy/NUL spans (@0x22082c 0x1e9, @0x220a08 0x3c,
// @0x2207d0 0x39, @0x1e0bd0 0x68, @0x1e0cc4 0x28, @0x1e1100 0x42, ...).
const ROW_PINS = [
  ['HELP', 489, 0xc0ac, 0xae30],
  ['BODY_EXPORT_SAVE', 60, 0xc138, 0x002e],
  ['BODY_EXPORT_LOG', 57, 0xc624, 0x002e],
  ['BODY_EXPORT_REPORT', 77, 0xc138, 0x002e],
  ['BODY_IMPORT_SAVE', 50, 0xbd88, 0x002e],
  ['BODY_UNDO_IMPORT', 36, 0xc774, 0x002e],
  ['BODY_CLEAR_ALL', 93, 0xbaa8, 0x002e],
  ['CLEARN_SUFFIX', 117, 0xbd80, 0x002e],
  ['BODY_CLEAR_BAD', 70, 0xbd80, 0x0033],
  ['BODY_RESET', 47, 0xbaa8, 0x002e],
  ['BODY_UNKNOWN', 109, 0xc785, 0x002e],
  ['FAIL_NOT_READY', 104, 0xac8c, 0x002e],
  ['FAIL_UNREAD', 40, 0xc9c4, 0x002e],
  ['FAIL_COMMIT', 66, 0xbcc0, 0x002e],
  ['FAIL_EXC_PREFIX', 55, 0xc9c4, 0x0020],
  ['EXC_CHALLENGE', 47, 0x0043, 0x0065],
  ['EXC_DIMENSIONS', 33, 0x0047, 0x0065],
  ['BLOB_NORUNTIME', 53, 0x0045, 0x002e],
  ['BLOB_UNLATCHED', 62, 0x0045, 0x002e],
  ['ST_FB', 64, 0x000a, 0x002e],
  ['ST_P1_A', 24, 0xc774, 0x0020],
  ['ST_P1_B', 2, 0x002f, 0x0036],
  ['ST_P1_C', 69, 0x0020, 0x0020],
  ['ST_P1_D', 3, 0xbc88, 0xbc88],
  ['ST_P1_E', 22, 0x0020, 0x0020],
  ['ST_P1_F', 19, 0x000a, 0x0020],
  ['ST_NONE', 6, 0xc5c6, 0xc74c],
  ['ST_Q1', 23, 0x000a, 0x0020],
  ['ST_Q2', 13, 0x002f, 0x0020],
  ['ST_Q3', 21, 0x002f, 0x0020],
  ['ST_Q4', 1, 0x002f, 0x002f],
  ['ST_Q5', 19, 0x000a, 0x0020],
  ['ST_Q6', 15, 0x002f, 0x0020],
  ['ST_Q7', 15, 0x002f, 0x0020],
  ['ST_Q8', 13, 0x002f, 0x0020],
  ['ST_Q9', 15, 0x002f, 0x0020],
  ['ST_Q10', 17, 0x002f, 0x0020],
  ['ST_Q11', 18, 0x002f, 0x0020],
  ['ST_Q12', 24, 0x002f, 0x0020],
  ['ST_Q13', 1, 0x0025, 0x0025],
  ['DEX_RESET_SUFFIX', 59, 0x000a, 0x002e],
  ['DEX_RESTART_SUFFIX', 55, 0x000a, 0x002e],
  ['DEX_NULL_BODY', 39, 0xacb0, 0x002e],
  ['DEX_TITLE', 16, 0xba85, 0xb825],
  ['DEX_RESET_OK', 16, 0xbaa8, 0xae30],
  ['DEX_MNT_YES', 40, 0xc774, 0xb2a5],
  ['DEX_MNT_NO', 40, 0xc774, 0xc74c],
  ['DEX_RESET_TITLE', 19, 0xcc98, 0xc791],
  ['DEX_CANCEL', 6, 0xcde8, 0xc18c],
  ['DEX_OK', 6, 0xd655, 0xc778],
];

test('rop6-console: all 50 string rows pinned by bytes + edge codepoints', () => {
  assert.equal(Object.keys(ROP6_CONSOLE_STRINGS).length, ROW_PINS.length);
  for (const [key, len, first, last] of ROW_PINS) {
    const s = ROP6_CONSOLE_STRINGS[key];
    assert.equal(typeof s, 'string', key);
    assert.equal(utf8len(s), len, `${key} utf8 bytes`);
    assert.deepEqual(firstLast(s), [first, last], `${key} edge codepoints`);
    assert.equal(s.indexOf(FFFD), -1, `${key} no U+FFFD`);
    assert.equal(s.indexOf('\x00'), -1, `${key} no NUL`);
  }
});

test('rop6-console: heads, colors and gate literals', () => {
  assert.deepEqual(ROP6_CONSOLE_HEADS, {
    NONE: 'NONE',
    ERROR: 'ERROR',
    STATUS: 'STATUS',
    EXPORT_SAVE: 'EXPORT_SAVE',
    EXPORT_LOG: 'EXPORT_LOG',
    EXPORT_REPORT: 'EXPORT_REPORT',
    IMPORT_SAVE: 'IMPORT_SAVE',
    UNDO_IMPORT: 'UNDO_IMPORT',
    RESTART: 'RESTART',
    RESET: 'RESET',
  });
  assert.equal(ROP6_CONSOLE_RED, 0xffff0000);
  assert.equal(ROP6_CONSOLE_GRAY, 0xff444444);
  assert.equal(ROP6_CONSOLE_TOKEN, 'coupon');
  assert.equal(ROP6_CONSOLE_TOKEN.length, 6);
  assert.equal(ROP6_CONSOLE_COMMAND_URL, 'moderncity://command');
  assert.equal(ROP6_CONSOLE_COMMAND_URL.length, 20);
  assert.equal(ROP6_CONSOLE_ASPX, 'VerifyCouponA.aspx');
  assert.equal(ROP6_CONSOLE_ASPX.length, 18);
});

test('rop6-console: module file is clean ASCII (no NUL, no FFFD, LF)', () => {
  const raw = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'core', 'console.js'));
  assert.equal(raw.indexOf(0), -1, 'no NUL bytes');
  assert.ok(raw.every((b) => b < 0x80), 'ascii only');
  const text = raw.toString('utf8');
  assert.equal(text.indexOf(FFFD), -1, 'no U+FFFD');
  assert.equal(text.indexOf('\r'), -1, 'LF only');
});

test('rop6-console: normalization (lowercase + whitespace collapse)', () => {
  assert.equal(roP6ConsoleNormalize('STATUS'), 'status');
  assert.equal(roP6ConsoleNormalize('  Export   SAVE\t'), 'export save');
  assert.equal(roP6ConsoleNormalize('\t\r\n  HELP\n\n'), 'help');
  assert.equal(roP6ConsoleNormalize(''), '');
  assert.equal(roP6ConsoleNormalize('   '), '');
  // \v \f are NOT whitespace (@0x220454 mask 0x100002600): pass through.
  assert.equal(roP6ConsoleNormalize('a\vb\fc'), 'a\vb\fc');
  // Non-ASCII passes through untouched (UTF-8 bytes >= 0x80).
  const kor = ROP6_CONSOLE_STRINGS.ST_NONE;
  assert.equal(roP6ConsoleNormalize(`  ${kor} `), kor);
  // Digits and punctuation survive; case folds only A-Z.
  assert.equal(roP6ConsoleNormalize('Clear 3!'), 'clear 3!');
});

test('rop6-console: clear-number parse (strict int32, full consumption)', () => {
  assert.equal(roP6ConsoleParseClearNumber('1'), 1);
  assert.equal(roP6ConsoleParseClearNumber('6'), 6);
  assert.equal(roP6ConsoleParseClearNumber('01'), 1);
  assert.equal(roP6ConsoleParseClearNumber('00000000000000001'), 1);
  assert.equal(roP6ConsoleParseClearNumber('0'), 0);
  assert.equal(roP6ConsoleParseClearNumber('-1'), -1);
  assert.equal(roP6ConsoleParseClearNumber('-0'), 0);
  assert.equal(roP6ConsoleParseClearNumber('2147483647'), 2147483647);
  assert.equal(roP6ConsoleParseClearNumber(''), null);
  assert.equal(roP6ConsoleParseClearNumber('-'), null);
  assert.equal(roP6ConsoleParseClearNumber('+1'), null);
  assert.equal(roP6ConsoleParseClearNumber('3x'), null);
  assert.equal(roP6ConsoleParseClearNumber('1 2'), null);
  assert.equal(roP6ConsoleParseClearNumber(' 3'), null);
  assert.equal(roP6ConsoleParseClearNumber('2147483648'), null);
  assert.equal(roP6ConsoleParseClearNumber('99999999999999999999'), null);
  assert.equal(roP6ConsoleParseClearNumber('4294967297'), null);
});

function armedConsole(hooks = {}) {
  const con = createRoP6Console(hooks);
  assert.equal(con.armed, false);
  const opened = con.open({ token: 'coupon' });
  assert.equal(opened.opened, true);
  assert.equal(con.armed, true);
  return con;
}

test('rop6-console: the three open gates + latch + ready precondition', () => {
  const a = createRoP6Console();
  assert.deepEqual(a.open({ token: 'coupon' }), { opened: true, armed: true });
  // Latched: a second hit takes the normal path, no reopen (@0x1dc480).
  assert.deepEqual(a.open({ token: 'coupon' }), { opened: false, armed: true });

  const b = createRoP6Console();
  assert.deepEqual(
    b.open({ url: 'https://x/moderncity://command?y=1' }),
    { opened: true, armed: true },
  );
  const c = createRoP6Console();
  assert.deepEqual(
    c.open({ url: '/shop/VerifyCouponA.aspx?id=9' }),
    { opened: true, armed: true },
  );
  // Miss: nothing opens (@0x1dc490 normal path).
  const d = createRoP6Console();
  assert.deepEqual(d.open({ token: 'couponX', url: '/nothing' }), {
    opened: false,
    armed: false,
  });
  // Gates compare RAW bytes: case differs -> miss (no normalization).
  const e = createRoP6Console();
  assert.deepEqual(e.open({ token: 'COUPON' }), { opened: false, armed: false });
  const f = createRoP6Console();
  assert.deepEqual(
    f.open({ url: 'MODERNCITY://COMMAND' }),
    { opened: false, armed: false },
  );
  // Exchange flag byte clear (@0x1dc2f0): gates not evaluated.
  const g = createRoP6Console();
  assert.deepEqual(g.open({ token: 'coupon', ready: false }), {
    opened: false,
    armed: false,
  });
  // Missing fields behave as empty strings.
  const h = createRoP6Console();
  assert.deepEqual(h.open({}), { opened: false, armed: false });
  assert.deepEqual(h.open(), { opened: false, armed: false });
});

test('rop6-console: every command head + body + dismiss rule', () => {
  const S = ROP6_CONSOLE_STRINGS;
  const H = ROP6_CONSOLE_HEADS;
  const calls = [];
  const status = {
    p1: { done6: 3, episode: 4, motion: 12, points: 1500 },
    p2: null,
  };
  const con = armedConsole({
    applyClear: (which) => {
      calls.push(which);
      return { ok: true };
    },
    getStatus: () => status,
    getMaintenanceStatus: () => S.DEX_MNT_YES,
  });
  // help + empty share the (1,0) NONE leg (@0x220808).
  for (const input of ['help', '', '  HELP  ']) {
    const r = con.submit(input);
    assert.equal(r.head, H.NONE, input);
    assert.equal(r.body, S.HELP, input);
    assert.equal(r.action.dismiss, false, input);
    assert.equal(r.action.type, 'inline', input);
    assert.equal(r.action.color, ROP6_CONSOLE_GRAY, input);
    assert.equal(con.armed, true, `${input} stays armed (sub 0 < 2)`);
  }
  // status (1,1): part1 + fallback part2 here; stays armed.
  {
    const r = con.submit('STATUS');
    assert.equal(r.head, H.STATUS);
    assert.equal(r.body, roP6ConsoleStatusPart1(status.p1) + S.ST_FB);
    assert.equal(r.action.type, 'status');
    assert.equal(r.action.dismiss, false);
    assert.equal(r.action.clearInput, true);
    assert.equal(r.action.maintenance, S.DEX_MNT_YES);
    assert.equal(con.armed, true);
  }
  // Transfers: terminal, re-arming.
  const transfers = [
    ['export save', H.EXPORT_SAVE, S.BODY_EXPORT_SAVE, 'save'],
    ['export log', H.EXPORT_LOG, S.BODY_EXPORT_LOG, 'log'],
    ['export report', H.EXPORT_REPORT, S.BODY_EXPORT_REPORT, 'report'],
    ['import save', H.IMPORT_SAVE, S.BODY_IMPORT_SAVE, null],
    ['undo import', H.UNDO_IMPORT, S.BODY_UNDO_IMPORT, null],
  ];
  for (const [input, head, body, kind] of transfers) {
    const r = con.submit(input);
    assert.equal(r.head, head, input);
    assert.equal(r.body, body, input);
    assert.equal(r.action.dismiss, true, input);
    if (kind !== null) assert.equal(r.action.kind, kind, input);
    assert.equal(con.armed, false, `${input} re-arms (sub>=2)`);
    con.open({ token: 'coupon' });
  }
  // Unknown -> ERROR + help pointer; stays armed (kind 0 skips re-arm).
  {
    const r = con.submit('frobnicate');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BODY_UNKNOWN);
    assert.equal(r.action.color, ROP6_CONSOLE_RED);
    assert.equal(con.armed, true);
  }
  // 'clear' alone (len 5 < prefix 6 @0x20a170) is unknown, not clear-bad.
  {
    const r = con.submit('clear');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BODY_UNKNOWN);
  }
  // reset (1,9): confirm action, terminal.
  {
    const r = con.submit('reset');
    assert.equal(r.head, H.RESET);
    assert.equal(r.body, S.BODY_RESET);
    assert.equal(r.action.type, 'confirm-reset');
    assert.equal(r.action.title, S.DEX_RESET_TITLE);
    assert.equal(r.action.message, S.BODY_RESET + S.DEX_RESET_SUFFIX);
    assert.equal(r.action.ok, S.DEX_RESET_OK);
    assert.equal(r.action.cancel, S.DEX_CANCEL);
    assert.equal(con.armed, false);
    con.open({ token: 'coupon' });
  }
  // clear all -> applyClear('all') -> RESTART; clear n -> applyClear(n).
  {
    const r = con.submit('clear all');
    assert.equal(r.head, H.RESTART);
    assert.equal(r.body, S.BODY_CLEAR_ALL);
    assert.equal(r.action.type, 'restart');
    assert.equal(r.action.cancelable, false);
    assert.equal(r.action.message, S.BODY_CLEAR_ALL + S.DEX_RESTART_SUFFIX);
    assert.equal(r.action.ok, S.DEX_OK);
    assert.equal(con.armed, false);
    con.open({ token: 'coupon' });
  }
  {
    const r = con.submit('  CLEAR   3 ');
    assert.equal(r.head, H.RESTART);
    assert.equal(r.body, '3' + S.CLEARN_SUFFIX);
    assert.equal(con.armed, false);
    con.open({ token: 'coupon' });
  }
  assert.deepEqual(calls, ['all', 3]);
  // 'clear ' with a trailing space normalizes to 'clear' (len 5 < prefix 6
  // @0x20a170), so it is unknown -- the empty rest is unreachable after the
  // trim. Proved here, not assumed.
  {
    const r = con.submit('clear ');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BODY_UNKNOWN);
  }
  // Bad numbers -> the 1..6 ERROR body, no hook call, stays armed.
  for (const input of ['clear 0', 'clear 7', 'clear -1', 'clear x', 'clear 3x', 'clear +1']) {
    const before = calls.length;
    const r = con.submit(input);
    assert.equal(r.head, H.ERROR, input);
    assert.equal(r.body, S.BODY_CLEAR_BAD, input);
    assert.equal(calls.length, before, `${input} never reaches the applier`);
    assert.equal(con.armed, true, `${input} stays armed`);
  }
});

test('rop6-console: clear failures keep ERROR + armed, map the four bodies', () => {
  const S = ROP6_CONSOLE_STRINGS;
  const H = ROP6_CONSOLE_HEADS;
  const cases = [
    [{ ok: false, reason: 'not-ready' }, S.FAIL_NOT_READY],
    [{ ok: false, reason: 'unread' }, S.FAIL_UNREAD],
    [{ ok: false, reason: 'commit' }, S.FAIL_COMMIT],
    [
      { ok: false, reason: 'exception', message: S.EXC_CHALLENGE },
      S.FAIL_EXC_PREFIX + S.EXC_CHALLENGE,
    ],
    [
      { ok: false, reason: 'exception', message: S.EXC_DIMENSIONS },
      S.FAIL_EXC_PREFIX + S.EXC_DIMENSIONS,
    ],
  ];
  for (const [result, body] of cases) {
    const seen = [];
    const con = armedConsole({
      applyClear: (which) => {
        seen.push(which);
        return result;
      },
    });
    const r = con.submit('clear 2');
    assert.equal(r.head, H.ERROR, result.reason);
    assert.equal(r.body, body, result.reason);
    assert.equal(r.action.dismiss, false, result.reason);
    assert.deepEqual(seen, [2]);
    assert.equal(con.armed, true, `${result.reason} skips the re-arm`);
  }
});

test('rop6-console: status part shapes, none-legs, fallback and percent', () => {
  const S = ROP6_CONSOLE_STRINGS;
  // Part 1 legs: ep+1 + "bern"-suffix vs ST_NONE (tbnz bit31 @0x22271c).
  const full = roP6ConsoleStatusPart1({ done6: 6, episode: 0, motion: 0, points: 0 });
  assert.ok(full.startsWith(S.ST_P1_A + '6' + S.ST_P1_B + S.ST_P1_C));
  assert.ok(full.includes('1' + S.ST_P1_D), 'episode 0 shows 1+lessly');
  assert.ok(full.endsWith(S.ST_P1_F + '0'));
  const nones = roP6ConsoleStatusPart1({ done6: 0, episode: -1, motion: -5, points: -7 });
  assert.ok(nones.includes(S.ST_NONE + S.ST_P1_E + S.ST_NONE));
  assert.ok(nones.endsWith(S.ST_P1_F + '-7'), 'points is to_string(int)');
  // Part 2: null -> the 64-B fallback (tbz @0x1df1ac).
  assert.equal(roP6ConsoleStatusPart2(null), S.ST_FB);
  assert.equal(roP6ConsoleStatusPart2(undefined), S.ST_FB);
  // Part 2: full shape with all slots + pct = (24+25+26+20)*100//760.
  const p2 = {
    x0: 6, x21: 18, x22: 5, v1len: 18, x23: 200, x20: 500,
    x24: 100, x25: 25, x26: 20, x27: 42,
  };
  const body = roP6ConsoleStatusPart2(p2);
  const expect = S.ST_Q1 + '6' + S.ST_Q2 + '18' + S.ST_Q3 + '5' + S.ST_Q4 +
    '18' + S.ST_Q5 + '200' + S.ST_Q6 + '500' + S.ST_Q7 + '145' + S.ST_Q8 +
    '100' + S.ST_Q9 + '25' + S.ST_Q10 + '20' + S.ST_Q11 + '42' + S.ST_Q12 +
    '84' + S.ST_Q13;
  assert.equal(body, expect);
  // pct edges: 0 and the full house (163+597)*100//760 = 100.
  const zero = roP6ConsoleStatusPart2({
    x0: 0, x21: 0, x22: 0, v1len: 0, x23: 0, x20: 0,
    x24: 0, x25: 0, x26: 0, x27: 0,
  });
  assert.ok(zero.endsWith(S.ST_Q12 + '0' + S.ST_Q13));
  const max = roP6ConsoleStatusPart2({
    x0: 6, x21: 18, x22: 18, v1len: 18, x23: 222, x20: 597,
    x24: 103, x25: 30, x26: 30, x27: 99,
  });
  assert.ok(max.endsWith(S.ST_Q12 + '100' + S.ST_Q13));
});

test('rop6-console: submit gates, cancel, and the hook-throw null path', () => {
  const S = ROP6_CONSOLE_STRINGS;
  const H = ROP6_CONSOLE_HEADS;
  // Unlatched submit -> the @0x128083 blob (normal ret @0x1deb9c).
  {
    const con = createRoP6Console();
    const r = con.submit('help');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BLOB_UNLATCHED.slice('ERROR\n'.length));
    assert.equal(r.action.color, ROP6_CONSOLE_RED);
    assert.equal(con.armed, false);
  }
  // Disabled console ([state+0x4860]!=1 @0x1deb2c) -> same blob.
  {
    const con = createRoP6Console({ isConsoleEnabled: () => false });
    con.open({ token: 'coupon' });
    assert.equal(con.armed, true);
    const r = con.submit('help');
    assert.equal(r.body, S.BLOB_UNLATCHED.slice('ERROR\n'.length));
  }
  // No runtime (JNI cbz @0x25a5bc) -> the @0x128634 blob.
  {
    const con = createRoP6Console({ isRuntimeReady: () => false });
    const r = con.submit('help');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BLOB_NORUNTIME.slice('ERROR\n'.length));
  }
  // A throwing hook maps onto the JNI catch-all: red DEX_NULL_BODY (@03fff4
  // null leg), no re-arm, latch untouched.
  {
    const con = armedConsole({
      getStatus: () => {
        throw new Error('boom');
      },
    });
    const r = con.submit('status');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.DEX_NULL_BODY);
    assert.equal(r.action.color, ROP6_CONSOLE_RED);
    assert.equal(con.armed, true);
  }
  // Missing applyClear on a clear command -> same null path (not a crash).
  {
    const con = armedConsole();
    const r = con.submit('clear 1');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.DEX_NULL_BODY);
    assert.equal(con.armed, true);
  }
  // cancel() re-arms like a terminal command (@0x1e1314); unarmed cancel
  // is a no-op. cancel() is what Java calls on a non-terminal dismiss
  // (@040362-36a).
  {
    const con = armedConsole();
    assert.deepEqual(con.cancel(), { reArmed: true, armed: false });
    assert.equal(con.armed, false);
    assert.deepEqual(con.cancel(), { reArmed: false, armed: false });
    // Re-armed: the coupon flow opens it again.
    assert.deepEqual(con.open({ token: 'coupon' }), { opened: true, armed: true });
  }
  // submit() rejects non-strings loudly (programmer error, no native path).
  {
    const con = armedConsole();
    assert.throws(() => con.submit(null), TypeError);
    assert.throws(() => con.submit(42), TypeError);
  }
  // STATUS without a maintenance hook: body alone (non-MainActivity shape
  // @040074), input still cleared.
  {
    const status = { p1: { done6: 1, episode: 1, motion: 1, points: 1 }, p2: null };
    const con = armedConsole({ getStatus: () => status });
    const r = con.submit('status');
    assert.equal(r.action.maintenance, null);
    assert.equal(r.action.clearInput, true);
    assert.equal(r.body, roP6ConsoleStatusPart1(status.p1) + S.ST_FB);
  }
});
});

// --- tests/rop6-costume.test.js ---
await __suiteDescribe("rop6-costume", async () => {
/** Pack-6 (회색도시 2) costume screen round-10 suite (lane owner: P6-AM).
 *
 * Buy at price 0, real T18 prices, the T15 equip round trip and the
 * character preview cell — every leg driven through the REAL net handle +
 * the REAL offline server (EA-owned, consumed here) and the REAL staged
 * bytes (costume.png catalogue, gameui form 20/3, sprite.png frame tables,
 * image sets through the frozen assets loader). Run BY NAME:
 *   node --test tests/rop6-costume.test.js
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const A6 = path.join(here, '..', 'public', 'assets6');

function loadForms() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  const { forms } = parseRoP6Forms(dec.get('/0'), blobs);
  return { byId: (id) => forms[id - 1], blobs, info: dec.get('/0') };
}

function loadCatalog() {
  const dir = path.join(A6, 'blobs', 'costume.png');
  const info = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
  const records = [];
  for (let k = 0; k < 28; k += 1) records.push(new Uint8Array(fs.readFileSync(path.join(dir, `1_${k}.bin`))));
  return parseRoP6CostumeCatalog({ info, records });
}

function loadLoader() {
  return createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))),
    manifest: JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8')),
  });
}

const { byId, blobs, info: UIINFO } = loadForms();
const catalog = loadCatalog();
const spriteCache = new Map();
function spriteSetOf(set) {
  if (!spriteCache.has(set)) {
    const b = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${set}.bin`)));
    spriteCache.set(set, parseRoP6SpriteSet(b, set));
  }
  return spriteCache.get(set);
}

test('P6-AM r10: initCosBuyableData seeds costume 0 owned per part per char (phase 2 @0x151fdc-@0x152006)', () => {
  const store = createRoP6CostumeStore({ charCount: 2, theater: false });
  assert.equal(store.getCosBuyState(0, 0, 0), 0, 'the constructor stays the raw alloc (pinned fresh rows keep passing)');
  const out = store.initCosBuyableData();
  assert.deepEqual(out, { seeded: 2 });
  for (const i of [0, 1]) {
    for (const a of [0, 1]) {
      assert.equal(store.getCosBuyState(i, a, 0), 2, `SetCosBuyState(${i},${a},0,2) @0x151ff0/@0x152000`);
      assert.equal(store.getCosBuyState(i, a, 1), 0, 'only slot 0 is seeded');
    }
  }
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  const rows = cs.listing(0).rows;
  assert.equal(rows[0].uiState, 1, 'seeded + worn (fresh wear 0) -> uiState 1 (raw 2 current @0x184ae4-@0x184af0)');
  assert.ok(rows.slice(1).every((r) => r.uiState === 3), 'the rest stay locked (raw 0 -> 3 @0x1849bc-@0x1849c0)');
});

test('P6-AM r10: ItemPriceInfo mirrors the 20-B rows (ubfx splits, last-match-wins, NULL on empty)', () => {
  const pi = createRoP6ItemPriceInfo();
  assert.equal(pi.get(0, 0, 0), null, 'empty store reads NULL (count<=0 @0x14fb64/@0x14fb94)');
  assert.equal(pi.set(0, 0, 0, 100, 0), false, 'set with no rows is a silent no-op (cbz @0x14fb0c)');
  assert.ok(pi.make(0, 2), 'MakeCostumeInfo(0, 2) @0x14fabd');
  assert.equal(pi.count(0), 2);
  assert.equal(pi.set(0, 5, 0, 1, 1), false, 'idx >= count is a silent no-op (@0x14fb14-@0x14fb22)');
  // localIdx 0x00120_034: hi8 0x01, mid8 0x20, lo12 0x034.
  assert.ok(pi.set(0, 0, 0x120034, 5000, 10));
  assert.ok(pi.set(0, 1, 0x120034, 7000, 0));
  const hit = pi.get(0, 0x20, 0x34);
  assert.equal(hit.price, 7000, 'LAST match wins (no early exit @0x14fb74-@0x14fb86)');
  assert.equal(hit.discount, 0);
  assert.equal(hit.a, 1, 'bits[27:20] (ubfx @0x14fb26)');
  assert.equal(pi.get(0, 0x20, 0x35), null, 'c mismatch reads NULL');
  assert.equal(pi.get(1, 0x20, 0x34), null, 'other chars read NULL');
});

test('P6-AM r10: T18 through the real net handle yields zero price rows (bridge sends [])', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const net = createRoP6Net();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  const out = cs.refreshPrices();
  assert.equal(out.fetched, true);
  assert.equal(out.items, 0, 'costume_items [] -> the ble @0x199a62-@0x199a70 calls neither Make nor Set');
  assert.equal(out.exchange.task, 18);
  assert.equal(out.exchange.result, 0);
  assert.ok(out.exchange.url.includes('costume/status'), `T18 path is costume/status, got ${out.exchange.url}`);
  assert.equal(cs.priceOf(0, 3).price, 0, 'every lookup takes the slot-list NULL leg @0x184a5c-@0x184a60');
  assert.equal(cs.priceOf(0, 3).quirk, 'rop6-ui-cos-price-uninit-slot', 'the device reads uninit slot+0x3c (new @0x1849ca); the port models 0');
  assert.ok(cs.listing(0).rows.every((r) => r.price.price === 0), 'all rows price 0 under the bridge');
});

test('P6-AM r10: injected T18-shaped rows price through GetCostumeInfo (part/cos key)', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  // Host-fed rows in the T18 shape (the bridge never sends any; this pins
  // the Make/Set/Get call sequence @0x199a76-@0x199aee, not live data).
  const pi = createRoP6ItemPriceInfo();
  assert.ok(pi.make(0, 1));
  // part 0 head, costume 3: b = 0, c = 3 -> localIdx 0x000003.
  assert.ok(pi.set(0, 0, 0x3, 12000, 25));
  const cs2 = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, priceInfo: pi });
  assert.deepEqual(
    ((p) => ({ price: p.price, discount: p.discount }))(cs2.priceOf(0, 3)),
    { price: 12000, discount: 25 },
    'hit returns row price/discount (slot+0x3c @0x184a7a-@0x184a7c)',
  );
  assert.equal(cs2.priceOf(0, 2).price, 0, 'miss stays on the NULL leg');
  assert.equal(cs.priceOf(0, 3).price, 0, 'the default mount prices independently');
});

test('P6-AM r10: raw-1 row tap opens the buy question; YES sends task 23 and the grant lands owned', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const net = createRoP6Net();
  const popupMount = mountRoP6Popup(byId(3), blobs[2], UIINFO);
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net, popupMount });
  // The buyable mark's live writers (InitServerListData via T31 cos / T37
  // cos-w_cos, T17 script value) are bridge-dead (keys absent), so the
  // TEST seeds the mark via the store verb (the NetCB writer's own entry);
  // the 1 -> 2 transition below goes through task 23, never the seed.
  store.setCosBuyState(0, 0, 3, 1);
  const tap = cs.tapCostume(1099, 232); // PG6-07: Form 20 anchored -> row 3 is [1018, 1180)
  assert.equal(tap.economy.action, 'buy-question', 'raw 1 -> state 2 -> the question @0x182d22');
  assert.equal(tap.economy.refusal, 'rop6-ui-cos-buy-is-server-verdict', 'the TAP grants nothing (pinned tap scope)');
  const q = cs.openBuyQuestion(3, 0);
  assert.equal(q.question, 'buy');
  assert.equal(q.row.name, '젖은 머리');
  assert.equal(q.row.price, 0, 'T18-empty price at the question (slot+0x3c NULL leg)');
  assert.equal(q.popup.kind, 'point', 'ShowPopup_Point @0x18f8d8');
  assert.equal(q.popup.short, 1, 'YES/NO short (the Point legs pass 1)');
  assert.deepEqual(q.popup.buttons.filter((b) => b === 'yes' || b === 'no'), ['yes', 'no']);
  // A REAL tap on the YES sprite through the popup module (PressButton @0x18ead8).
  const yes = q.popup.hits.find((h) => h.button === 'yes');
  assert.ok(yes, 'the YES sprite resolves through the real form-3 hit list');
  const ans = cs.answerPopup(q.popup, yes.x + 1, yes.y + 1);
  assert.equal(ans.intent && ans.intent.confirm, true, 'YES confirms');
  const done = cs.answerBuyQuestion(ans.intent.confirm === true, { row: q.row });
  assert.equal(done.sent, true, 'YES sends (movs r0,#0x17 @0x1838d2, bl @0x1838dc)');
  assert.equal(done.exchange.task, 23);
  assert.equal(done.exchange.result, 0);
  assert.ok(done.exchange.url.includes('shop/purchaseItem'), `task 23 path, got ${done.exchange.url}`);
  assert.equal(done.exchange.json.result_point, 0, 'the bridge answers result_point 0 (price 0 — nothing deducts)');
  assert.equal(done.exchange.cb.cb, 'CharacterMenu::NetCB_BuyCostume', 'the T23 CB (GOT slot 0x93d660 -> @0x183785)');
  assert.equal(done.exchange.params, 'g_i=0&c_i=0&t=3&i=-1&cl_ms_i=-1', 'net.purchase guest builder: the buy-YES 4 i64s (char/part/cos @0x183758/@0x18385e/@0x183892 + explicit -1 @0x1838a4); cl_ms_i has no 5th slot');
  assert.equal(done.granted, true);
  assert.equal(done.grantedVia, 't23-leg', 'the PERMANENT T23 mirror applied the grant (EA-verified leg @0x199e16-@0x199e58)');
  assert.equal(store.getCosBuyState(0, 0, 3), 2, 'the T23 leg write lands in the 2-bit pool @0x199e58 (GS+0x344)');
  assert.equal(done.row.owned, true, 'NetCB_BuyCostume re-reads ==2 @0x1837d6-@0x1837da and the row shows owned');
  assert.equal(done.row.uiState, 0, 'owned but not worn -> uiState 0 (@0x184ae4-@0x184ae8)');
  assert.equal(done.row.art.set, 972, 'the owned row shows its real costume art, not the (100,6) icon');
});

test('P6-AM r10: buy NO sends nothing and writes nothing', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const net = createRoP6Net();
  const popupMount = mountRoP6Popup(byId(3), blobs[2], UIINFO);
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net, popupMount });
  store.setCosBuyState(0, 0, 3, 1);
  const q = cs.openBuyQuestion(3, 0);
  const no = q.popup.hits.find((h) => h.button === 'no');
  assert.ok(no, 'the NO sprite resolves');
  const ans = cs.answerPopup(q.popup, no.x + 1, no.y + 1);
  assert.equal(ans.intent && ans.intent.confirm, false, 'NO declines');
  const done = cs.answerBuyQuestion(ans.intent.confirm === true, { row: q.row });
  assert.equal(done.sent, false, 'NO leg beq @0x1838e0 (pop/return)');
  assert.equal(net.exchanges.length, 0, 'no exchange ran');
  assert.equal(store.getCosBuyState(0, 0, 3), 1, 'the mark is untouched');
});

test('P6-AM r10: equip YES rides T15 and persists the native A-sub7 lane', () => {
  const store = createRoP6CostumeStore({ charCount: 2, theater: false });
  const net = createRoP6Net();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net });
  store.setCosBuyState(0, 0, 2, 2); // host grant (pinned pattern)
  const done = cs.answerEquipQuestion(true, { part: 0, costume: 2 });
  assert.equal(done.sent, true, 'YES sends task 15 (movs r0,#0xf @0x1839a4, bl @0x1839ae)');
  assert.equal(done.exchange.task, 15);
  assert.equal(done.exchange.result, 0);
  assert.ok(done.exchange.url.includes('costume/wear'), `T15 path, got ${done.exchange.url}`);
  assert.equal(done.exchange.cb.cb, 'CostumeMenu::NetCB');
  assert.equal(done.writes.head.written, true, 'SetCosData(char,0,2,0) @0x1997bc (gate passed: owned)');
  assert.equal(done.writes.body.written, false, 'the -1 part is refused by mode 0 (cos<0 @0x1520d6)');
  assert.equal(store.wear[0], 2, 'wear[part 0] = 2');
  // The A-sub7 round trip: SaveCosData @0x151da8 (header charCount, 2 i32/char).
  assert.equal(done.save.length, 4 + 16 * 2);
  const dv = new DataView(done.save.buffer, done.save.byteOffset, done.save.byteLength);
  assert.equal(dv.getInt32(0, true), 2, 'header = charCount');
  assert.equal(dv.getInt32(4, true), 2, 'wear[0]');
  assert.equal(dv.getInt32(4 + 4 * 4, true), -1, 'buy stays -1 (freshBuy @0x151e72)');
  const back = createRoP6CostumeStore({ charCount: 2, theater: false });
  assert.deepEqual(back.decodeLane(done.save), { charCount: 2 });
  assert.equal(back.wear[0], 2, 'the lane round-trips the worn costume');
});

test('P6-AM r10: equip NO sends nothing; default YES wears (0,0)', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const net = createRoP6Net();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net });
  const no = cs.answerEquipQuestion(false, { part: 0, costume: 2 });
  assert.equal(no.sent, false, 'NO leg beq @0x1839b2');
  assert.equal(net.exchanges.length, 0);
  store.initCosBuyableData(); // costume 0 owned per part (the seed's role)
  store.setCosBuyState(0, 0, 2, 2);
  store.setCosData(0, 0, 2, 0);
  assert.equal(store.wear[0], 2);
  const def = cs.answerDefaultQuestion(true);
  assert.equal(def.sent, true, 'ChangeDef YES sends task 15 (0,0) (@0x183a3c-@0x183a4e)');
  assert.equal(def.exchange.task, 15);
  assert.deepEqual(def.wear.slice(0, 2), [0, 0], 'the T15 leg wrote wear 0/0 (@0x1997bc/@0x1997f8)');
  const defNo = cs.answerDefaultQuestion(false);
  assert.equal(defNo.sent, false, 'NO leg beq @0x1839c6->@0x183a5a');
});

test('P6-AM r10: no-net / no-popup-mount fail closed by name, never a throw', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const bare = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  assert.equal(bare.refreshPrices().refusal, 'rop6-ui-cos-price-no-net');
  assert.equal(bare.openBuyQuestion(3, 0).refusal, 'rop6-ui-cos-buy-no-popup-mount');
  assert.equal(bare.answerBuyQuestion(true, { row: { part: 0, idx: 3 } }).refusal, 'rop6-ui-cos-buy-no-net');
  assert.equal(bare.answerEquipQuestion(true, { part: 0, costume: 2 }).refusal, 'rop6-ui-cos-equip-no-net');
  assert.equal(bare.answerDefaultQuestion(true).refusal, 'rop6-ui-cos-equip-no-net');
  assert.equal(bare.answerPopup(null, 0, 0).refusal, 'rop6-ui-cos-popup-unopened');
  // The legacy tap-scope entries are untouched (pinned rows).
  assert.equal(bare.buy(4, 0).refused, 'rop6-ui-cos-buy-is-server-verdict');
  store.setCosBuyState(0, 0, 3, 1);
  assert.equal(bare.tapCostume(1099, 232).economy.action, 'buy-question');
});

test('P6-AM r10: anim nodes name (layer, frameSet, extra); guards refuse by name', () => {
  assert.equal(ROP6_COSTUME_REST_ANIM, 0, 'SetCurrentAnimationIndex(0,1) @0x145d40-@0x145d46');
  assert.equal(ROP6_COSTUME_REST_FRAME, 0, '[layer,#0x14] = 0 @0x1457e6');
  const m0 = catalog.modelForUid(0);
  assert.equal(m0.anims.length, 20);
  assert.deepEqual(roP6CostumeAnimMatch(m0, 0, 0), { layer: 0, frameSet: 0, extra: 0 });
  assert.deepEqual(roP6CostumeAnimMatch(m0, 0, 1), { layer: 1, frameSet: 0, extra: 0 });
  assert.equal(roP6CostumeAnimMatch(m0, -1, 0).refusal, 'rop6-costume-anim-oob');
  assert.equal(roP6CostumeAnimMatch(m0, 99, 0).refusal, 'rop6-costume-anim-oob');
  assert.equal(
    roP6CostumeAnimMatch({ anims: [{ nodes: [[9, 0, 0]] }] }, 0, 0).refusal,
    'rop6-costume-anim-layer-mismatch',
    'node[0] must equal layerIdx (@0x1457bc-@0x1457c0)',
  );
});

test('P6-AM r10: the rest frame resolves for all 59 layers at costume 0 (census)', () => {
  let ok = 0;
  const skips = {};
  for (const m of catalog.models) {
    for (const l of m.layers) {
      const r = roP6CostumeRestFrame({ model: m, layerIdx: l.index, costumeIdx: 0, spriteSetOf });
      if (r.skipped) skips[r.skipped] = (skips[r.skipped] || 0) + 1;
      else {
        ok += 1;
        assert.ok(r.matchedSet >= 0, 'a -1 match kills the layer (@0x145880/@0x1452a6)');
        assert.ok(r.parts.length > 0, 'zero parts skips (@0x145334)');
        assert.deepEqual(r.notes, [], 'shipped node[2] is 0 everywhere (the consumer refusal stays untriggered)');
      }
    }
  }
  assert.equal(ok, 59, `every layer resolves, got skips ${JSON.stringify(skips)}`);
  assert.deepEqual(skips, {});
});

test('P6-AM r10: the preview cell paints the equipped layers with real ink', async () => {
  const loader = loadLoader();
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  store.initCosBuyableData();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  const plans = cs.previewPlan({ spriteSetOf });
  assert.equal(plans.layers.length, 2);
  const [l0, l1] = plans.layers;
  assert.equal(l0.matchedSet, 172, 'body layer L0 (partLink 1) cos0 -> set 172');
  assert.equal(l1.matchedSet, 173, 'head layer L1 (partLink 0) cos0 -> set 173');
  assert.equal(l0.cut.frame, 0, 'spriteData[0].cuts[0].frame of base 153');
  assert.deepEqual(l0.parts.map((p) => p.image), [1], 'frame 0 part image (base 153)');
  assert.deepEqual(l1.parts.map((p) => p.image), [43], 'frame 0 part image (base 154)');
  assert.equal(l0.flip, 0, 'data1 bit7 0, fresh FX 0 (@0x145394-@0x14539c)');
  const painted = await cs.paintPreview(plans, (s, i) => loader.loadImage(s, i), { x: 300, y: 800 });
  const ink0 = painted[0].parts[0];
  const ink1 = painted[1].parts[0];
  assert.equal(ink0.art.opaquePx, 169891, 'getImage(172,1) 482x639 real ink through the real loader');
  assert.equal(ink1.art.opaquePx, 16198, 'getImage(173,43) 156x174 real ink through the real loader');
  assert.equal(ink0.x, 300 - 262, 'x = origin + anchor + cut.dx + part.dx (all else 0)');
  assert.equal(ink0.y, 800 - 639, 'y = origin + anchor + cut.dy + part.dy');
  assert.equal(ink1.x, 300 - 77);
  assert.equal(ink1.y, 800 - 748);
  assert.ok(roP6CosUiState(2, true) === 1, 'sanity: the ui-state mapping still holds');
});

test('P6-AM r10 gate (a): buying an already-owned costume labels already-owned (no write needed)', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const net = createRoP6Net();
  const popupMount = mountRoP6Popup(byId(3), blobs[2], UIINFO);
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net, popupMount });
  store.setCosBuyState(0, 0, 3, 2); // pre-owned before the exchange runs
  const q = cs.openBuyQuestion(3, 0);
  const done = cs.answerBuyQuestion(true, { row: q.row });
  assert.equal(done.sent, true);
  assert.equal(done.exchange.task, 23, 'the exchange still runs');
  assert.equal(done.granted, true);
  assert.equal(done.grantedVia, 'already-owned', 'gate defect (a): the bit was 2 when read — the mirror skipped the write (in-net.js leg hostless: gs lacks setCosBuyState)');
  assert.equal(store.getCosBuyState(0, 0, 3), 2);
});

test('P6-AM r10 gate (b): the display follows only landed wear writes', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const net = createRoP6Net();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net });
  // Costume 2 locked (fresh raw 0): the T15 mirror write is refused by the mode-0 ownership gate.
  const refused = cs.answerEquipQuestion(true, { part: 0, costume: 2 });
  assert.equal(refused.sent, true);
  assert.equal(refused.exchange.task, 15);
  assert.equal(refused.writes.head.written, false);
  assert.equal(store.wear[0], 0);
  assert.equal(refused.displayed[0], 0, 'gate defect (b): a refused write leaves the display alone (fresh display 0)');
  // Granted: the write lands and the display follows it.
  store.setCosBuyState(0, 0, 2, 2);
  const landed = cs.answerEquipQuestion(true, { part: 0, costume: 2 });
  assert.equal(landed.writes.head.written, true);
  assert.equal(store.wear[0], 2);
  assert.equal(landed.displayed[0], 2);
});

test('P6-AM r10 step c: theater-device store reads always-2 (T stub @0x1a2e44), explicit theater:false keeps O pool', () => {
  const dev = createRoP6CostumeStore({ charCount: 1, theater: true });
  assert.equal(dev.theater, true);
  assert.equal(dev.getCosBuyState(0, 0, 3), 2, 'fresh pool still reads owned on device (unowned leg dead)');
  assert.equal(dev.getCosBuyState(0, 1, 199), 2, 'every in-pool read is 2 (movs r0,#2; bx lr)');
  assert.equal(dev.getCosBuyState(0, 0, 9999), 2, 'the stub ignores its args — no bounds check survives');
  assert.equal(dev.getCosBuyState(-1, 0, 0), 2, 'char -1 reads 2 too (the heap-leg contents stay refused, but the stub value is exact)');
  const w = dev.setCosData(0, 0, 5, 0);
  assert.equal(w.written, true, 'the mode-0 ownership gate passes on device (st=2 > 1 @0x15210a)');
  const dflt = createRoP6CostumeStore({ charCount: 1 });
  assert.equal(dflt.theater, true, 'the default is the theater stub (T GetCosBuyState always 2)');
  assert.equal(dflt.getCosBuyState(0, 0, 3), 2);
  const o = createRoP6CostumeStore({ charCount: 1, theater: false });
  assert.equal(o.theater, false, 'explicit theater:false keeps O behavior (the default is now the T stub)');
  assert.equal(o.getCosBuyState(0, 0, 3), 0, 'O fresh pool reads 0');
  assert.equal(o.getCosBuyState(0, 0, 9999), 0, 'O out-of-pool reads 0');
});

// [p6-VPF] F3: the mode paint plan — chrome always, strips iff catalog-fed.
test('rop6 costume VPF: ops plan pins chrome; catalog rows emit strip art', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  const { ops, refused } = planRoP6CostumePaint(cs);
  assert.deepEqual(refused, []);
  const blobs = new Map(ops.filter((o) => o.t === 'blob').map((o) => [o.name, o]));
  assert.deepEqual([blobs.get('contentBg').off, blobs.get('contentBg').x, blobs.get('contentBg').y], [256, 461, 0]);
  assert.equal(blobs.get('costumeTab').off, 644);
  assert.equal(blobs.get('infoTab').off, 344);
  assert.equal(blobs.get('cancel').off, 10588);
  assert.equal(blobs.get('headLeft').off, 2180);
  // Catalog-fed rows carry real (set, cut) art at the ANCHORED strip areas.
  const strips = ops.filter((o) => o.t === 'strip');
  assert.ok(strips.length > 0, 'catalog rows emit strip ops');
  assert.ok(strips.every((o) => o.rectProof === 'byte' && o.set > 0 && o.w === 162 && o.h === 162));
  const head0 = strips.find((o) => o.area === 'part0row0');
  assert.deepEqual([head0.x, head0.y], [ROP6_COSTUME_STRIP_AREAS[0].x, ROP6_COSTUME_STRIP_AREAS[0].y]);
  // Bare mount (no catalog, the menu router's shape): chrome blobs + the
  // P6-UI-21 tab captions + totalRate imageNumber, never strip art.
  const bare = mountRoP6CostumeScreen(byId(20), { store: createRoP6CostumeStore({ charCount: 1, theater: false }), charIndex: 0 });
  const pb = planRoP6CostumePaint(bare);
  assert.ok(pb.ops.length > 0);
  assert.ok(pb.ops.some((o) => o.t === 'blob'));
  assert.ok(pb.ops.some((o) => o.t === 'text'));
  assert.ok(pb.ops.some((o) => o.t === 'imageNumber' && o.area === 'totalRate' && o.set === 99 && o.baseImg === 7));
  assert.ok(pb.ops.every((o) => o.t === 'blob' || o.t === 'text' || o.t === 'imageNumber'));
  assert.ok(!pb.ops.some((o) => o.t === 'strip'), 'catalog-less rows emit no strip art');
});

// [p6-VPF] F3: the painter — chrome inks, gaps refuse, never throws.
test('rop6 costume VPF: painter inks chrome; gaps refuse, never throw', () => {
  const store = createRoP6CostumeStore({ charCount: 1, theater: false });
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  const plan = planRoP6CostumePaint(cs);
  const calls = [];
  const target = {
    strip: (set, cut, x, y, w, h) => { calls.push(['strip', set, cut, x, y, w, h]); },
    blitBlob: (off, x, y) => { calls.push(['blob', off, x, y]); },
    text: (str, x, y) => { calls.push(['text', str, x, y]); },
  };
  const art = { blob: () => ({}), strip: () => ({ w: 162, h: 162 }) };
  const r = paintRoP6CostumePlan(plan, target, art);
  assert.deepEqual(r.refused, []);
  assert.ok(r.painted.blob > 0 && r.painted.strip > 0 && r.painted.text > 0 && r.painted.imageNumber > 0);
  assert.ok(calls.some((c) => c[0] === 'blob' && c[1] === 256));
  // [P6-UI-21] the header texts ink through target.text and totalRate rides native imageNumber (set 99, baseImg 7).
  assert.ok(calls.some((c) => c[0] === 'text' && c[1] === ROP6_COSTUME_TAB_LABELS.info));
  assert.ok(calls.some((c) => c[0] === 'text' && c[1] === ROP6_COSTUME_TAB_LABELS.costume));
  const rateOp = plan.ops.find((o) => o.t === 'imageNumber' && o.area === 'totalRate');
  assert.ok(rateOp && rateOp.set === ROP6_COSTUME_RATE_FONT.set && rateOp.baseImg === ROP6_COSTUME_RATE_FONT.baseImg);
  assert.ok(calls.some((c) => c[0] === 'strip' && c[1] === 99 && c[2] >= 7 && c[2] <= 16));
  // A target without text refuses every text op by name and never throws.
  const noText = { strip: () => {}, blitBlob: () => {} };
  const rNoText = paintRoP6CostumePlan(plan, noText, art);
  assert.ok(rNoText.painted.blob > 0 && rNoText.painted.strip > 0);
  assert.equal(rNoText.painted.text, 0);
  assert.ok(rNoText.refused.some((x) => x.startsWith('rop6-costume-text-no-target-')));
  const r2 = paintRoP6CostumePlan(plan, target, { blob: () => null, strip: () => null });
  assert.ok(r2.refused.includes('rop6-costume-blob-missing-256'));
  assert.ok(r2.refused.some((x) => x.startsWith('rop6-costume-strip-missing-')));
  const r3 = paintRoP6CostumePlan({ ops: [null, { t: 'bogus' }] }, target, art);
  assert.equal(r3.painted.skipped, 2);
});
});

// --- tests/rop6-coupon.test.js ---
await __suiteDescribe("rop6-coupon", async () => {
/** RoP6 coupon-flow entry proof: the guest verify-URL build, the served
 * GetURL route, the three raw gates + latch through the real console, the
 * form-28 coupon strip, the form-37 recommend field + submit, and status /
 * clear-all through the real console surface.
 *
 * [p6-EB step 2]. Owns ONLY this file. Addresses: guest
 * libmyst2.original.4a6c17d3.arm32 (THUMB) + bridge
 * libmoderncity2_bridge.so (AArch64, vaddr == file offset) + bridge
 * classes.dex. Form geometry pins the shipped blobs
 * (public/assets6/blobs/gameui.png/0.bin + 1_27/1_36/1_24.bin).
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const GUI = path.join(A6, 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GUI, '0.bin')));
const F28 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_27.bin')));
const F37 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_36.bin')));
const F25 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_24.bin')));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));

test('rop6 coupon: ServerData::GetCouponUrl build is byte-exact', () => {
  // Pool @0x14f378-82 -> fmt @0x7b0c08 + base @0x7b0c10 + params @0x7b0c50.
  assert.equal(ROP6_COUPON_URL_FMT, '%s%s');
  assert.equal(ROP6_COUPON_VERIFY_BASE, 'http://ppi-kakao.four33.co.kr:10001/events/VerifyCouponA.aspx?');
  assert.equal(ROP6_COUPON_VERIFY_PARAMS, 'ssn=%d&aid=%s');
  assert.equal(ROP6_COUPON_URL_BUFFER, 300); // memset 0x12c @0x14f2de
  const url = roP6CouponVerifyUrl(0, 'AB12CD');
  assert.equal(url, 'http://ppi-kakao.four33.co.kr:10001/events/VerifyCouponA.aspx?ssn=0&aid=AB12CD');
  assert.equal(url.length, ROP6_COUPON_VERIFY_BASE.length + 'ssn=0&aid=AB12CD'.length);
  // %d truncates to int32; aid passes through RAW (the gate reads raw bytes).
  assert.ok(roP6CouponVerifyUrl(1.9, 'x y Z').endsWith('ssn=1&aid=x y Z'));
  assert.ok(roP6CouponVerifyUrl(Number.NaN, '').endsWith('ssn=0&aid='));
  assert.ok(roP6CouponVerifyUrl(-3, null).endsWith('ssn=-3&aid='));
  // The built URL trips gate 3 (aspx) and NOT gate 2 (served scheme).
  assert.ok(url.indexOf(ROP6_CONSOLE_ASPX) >= 0);
  assert.equal(url.indexOf(ROP6_CONSOLE_COMMAND_URL), -1);
});

test('rop6 coupon: the GetURL route is already modelled (138-B JSON)', () => {
  const server = createRoP6OfflineServer();
  for (const fn of ['GetURL', 'GetURL2']) {
    const r = server.request('fn', `fn=${fn}`);
    assert.equal(r.code, 200);
    assert.equal(r.body.length, 138); // @0x12e99a content bytes (+NUL = 139)
    assert.equal(Buffer.from(r.body, 'utf8').length, 138);
    const json = JSON.parse(r.body);
    assert.equal(json.COUPON_URL, 'moderncity://command'); // @0x12e9e6, sole occurrence
    assert.equal(json.RST, 1);
    assert.equal(json.NOTICE_URL, '');
  }
});

test('rop6 coupon: the three gates fire on RAW bytes, misses take the normal path', () => {
  // Gate 1: len==6 + "coup"/"on" (@0x1dc310-44) = exact equality, raw.
  assert.deepEqual(createRoP6Console().open({ token: 'coupon', ready: true }), { opened: true, armed: true });
  for (const bad of ['Coupon', 'COUPON', 'coupon ', ' coupon', 'coupo', 'coupons', '']) {
    const c = createRoP6Console();
    assert.deepEqual(c.open({ token: bad, ready: true }), { opened: false, armed: false }, `token ${JSON.stringify(bad)} misses`);
  }
  // Gate 2: len>=20 + memchr 'm' + 20-B compare (@0x1dc36c-3cc) = substring.
  const needle2 = ROP6_CONSOLE_COMMAND_URL;
  assert.equal(needle2.length, 20);
  for (const url of [needle2, `xx${needle2}`, `${needle2}yy`, `a${needle2}b`]) {
    assert.equal(createRoP6Console().open({ token: '', url, ready: true }).opened, true, `url ${JSON.stringify(url)} hits`);
  }
  for (const url of ['', 'moderncity://comman', 'moderncity://commandx'.slice(0, 19), 'MODERNCITY://COMMAND']) {
    assert.equal(createRoP6Console().open({ token: '', url, ready: true }).opened, false, `url ${JSON.stringify(url)} misses`);
  }
  // Gate 3: len>=18 + memchr 'V' + 18-B compare (@0x1dc400-64) = substring.
  assert.equal(ROP6_CONSOLE_ASPX.length, 18);
  const built = roP6CouponVerifyUrl(0, 'TOKEN9');
  assert.equal(createRoP6Console().open({ token: '', url: built, ready: true }).opened, true, 'the guest-built verify URL trips gate 3 alone');
  for (const url of ['VerifyCouponA.asp', 'verifycoupona.aspx', 'VerifyCouponA.aspx'.slice(0, 17)]) {
    assert.equal(createRoP6Console().open({ token: '', url, ready: true }).opened, false, `url ${JSON.stringify(url)} misses`);
  }
  // The exchange flag ([sp,#0x1b8]==1 @0x1dc2f0-2f8) gates the cascade.
  const c = createRoP6Console();
  assert.deepEqual(c.open({ token: 'coupon', url: built, ready: false }), { opened: false, armed: false });
  // Non-strings never throw (miss as empty).
  assert.deepEqual(createRoP6Console().open({ ready: true }).opened, false);
  assert.deepEqual(createRoP6Console().open({ token: null, url: 42, ready: true }).opened, false);
});

test('rop6 coupon: the latch is one-shot (show @0x1dc928, re-show @0x1dc490)', () => {
  const c = createRoP6Console();
  assert.deepEqual(c.open({ token: ROP6_CONSOLE_TOKEN, ready: true }), { opened: true, armed: true });
  // Hit while latched: normal path, no re-show.
  assert.deepEqual(c.open({ token: ROP6_CONSOLE_TOKEN, ready: true }), { opened: false, armed: true });
  assert.equal(c.armed, true);
  // Cancel re-arms (@0x1e1314); the next hit shows again.
  assert.deepEqual(c.cancel(), { reArmed: true, armed: false });
  assert.deepEqual(c.open({ token: ROP6_CONSOLE_TOKEN, ready: true }), { opened: true, armed: true });
});

test('rop6 coupon: form-28 strip twins, guard chain and rects', () => {
  assert.equal(ROP6_COUPON_FORM, 28);
  const byRole = new Map(ROP6_COUPON_CELLS.map((cell) => [cell.role, cell]));
  assert.deepEqual(byRole.get('add-touch').rect, { x: 13, y: 323, w: 188, h: 53 });
  assert.equal(byRole.get('add-touch').blob, 4368);
  // sic: the shipped Use twin name is "UsnBtn".
  assert.equal(byRole.get('use-touch').name, 'm_pnlTouch_DiscountCoupon_UsnBtn');
  assert.deepEqual(byRole.get('use-touch').rect, { x: -136, y: 59, w: 276, h: 74 });
  assert.deepEqual(byRole.get('count').rect, { x: 61, y: 337, w: 88, h: 24 });
  const panel = mountRoP6CouponPanel(F28, INFO, { count: 3, selected: 1, indexCount: 6, entryType: 2, busy254: 0 });
  assert.equal(panel.formId, 28);
  assert.equal(panel.count, 3);
  // AddBtn center (107,350) -> RecommendMenu::Create, no guards.
  const add = panel.tap(107, 350);
  assert.equal(add.hit, 'm_pnlTouch_DiscountCoupon_AddBtn');
  assert.equal(add.intents[0].type, 'coupon-add');
  assert.match(add.intents[0].cite, /@0x186cfa/);
  // Use twin as-authored (0,90): guards pass -> task-20 intent.
  const use = panel.tap(0, 90);
  assert.equal(use.hit, 'm_pnlTouch_DiscountCoupon_UsnBtn');
  assert.equal(use.intents[0].type, 'coupon-use');
  assert.equal(use.intents[0].index, 1);
  // The guard chain, one leg at a time (@0x187551).
  const legs = [
    [{ busy254: 7 }, 'coupon-use-blocked', 'busy254'],
    [{ selected: 9 }, 'coupon-use-blocked', 'index'],
    [{ count: 0 }, 'coupon-use-empty', undefined],
    [{ entryType: 1 }, 'coupon-use-blocked', 'entry-type'],
  ];
  for (const [opts, type, why] of legs) {
    const p = mountRoP6CouponPanel(F28, INFO, { count: 3, selected: 1, indexCount: 6, entryType: 2, busy254: 0, ...opts });
    const t = p.tap(0, 90);
    assert.equal(t.intents[0].type, type, JSON.stringify(opts));
    if (why) assert.equal(t.intents[0].why, why);
  }
  // Header-frame offset applies to the Use twin only.
  const off = mountRoP6CouponPanel(F28, INFO, { count: 1, selected: 0, indexCount: 1, entryType: 2, busy254: 0, panelOffset: { x: 500, y: 0 } });
  assert.equal(off.tap(-100, 90).hit, null);
  assert.equal(off.tap(400, 90).hit, 'm_pnlTouch_DiscountCoupon_UsnBtn');
  assert.equal(off.tap(107, 350).hit, 'm_pnlTouch_DiscountCoupon_AddBtn', 'absolute twin ignores the offset');
  // Mission rows are not coupon hits.
  assert.equal(panel.tap(640, 700).hit, null);
  // Bad blobs refuse by name (the mainmenu precedent).
  assert.ok(mountRoP6CouponPanel(new Uint8Array(8), INFO).refusal.startsWith('rop6-coupon-bad-blob'));
  assert.ok(mountRoP6CouponPanel(F28, INFO.slice(0, 64)).refusal.startsWith('rop6-coupon-cell-absent'));
});

test('rop6 coupon: form-37 field, submit gate, twins and refusals', () => {
  assert.equal(ROP6_RECOMMEND_FORM, 37);
  assert.deepEqual({ ...ROP6_RECOMMEND_POPUP_ORIGIN }, { x: 640, y: 384 });
  const byRole = new Map(ROP6_RECOMMEND_CELLS.map((cell) => [cell.role, cell]));
  assert.deepEqual(byRole.get('input-touch').rect, { x: -150, y: -197, w: 499, h: 73 });
  assert.deepEqual(byRole.get('submit-touch').rect, { x: 349, y: -197, w: 125, h: 73 });
  assert.deepEqual(byRole.get('field').rect, { x: -132, y: -178, w: 329, h: 35 });
  const rec = mountRoP6Recommend(F37, INFO, {});
  assert.equal(rec.formId, 37);
  // Design twins = the anchored Form-37 store (P6-UI-17).
  assert.deepEqual(rec.twins['input-touch'], { x: 490, y: 187, w: 499, h: 73 });
  assert.deepEqual(rec.twins['submit-touch'], { x: 989, y: 187, w: 125, h: 73 });
  assert.deepEqual(rec.twins.field, { x: 508, y: 206, w: 329, h: 35 });
  // Fresh buffer submits empty (the @0x17184c skip, no network).
  assert.deepEqual(rec.submit().intents[0].type, 'recommend-submit-empty');
  // Focus tap -> type -> submit carries the id + task 0x30.
  const focus = rec.tap(741, 224);
  assert.equal(focus.intents[0].type, 'recommend-focus');
  assert.deepEqual(rec.type('TOKEN9'), { text: 'TOKEN9', empty: false });
  const sub = rec.tap(1052, 224);
  assert.equal(sub.intents[0].type, 'recommend-submit');
  assert.equal(sub.intents[0].id, 'TOKEN9');
  assert.equal(sub.intents[0].task, 0x30);
  // The 1px input/submit seam (design x=990) resolves to submit (z).
  assert.equal(rec.tap(990, 224).intents[0].type, 'recommend-submit');
  // Copy / close / help twins.
  assert.equal(rec.tap(1052, 374).intents[0].type, 'recommend-copy');
  assert.equal(rec.tap(178, 131).intents[0].type, 'recommend-close');
  assert.equal(rec.tap(1093, 130).intents[0].type, 'recommend-help');
  // SNS twins refuse by name with the address.
  const sns = rec.tap(545, 541);
  assert.equal(sns.intents[0].type, 'recommend-refused');
  assert.equal(sns.intents[0].name, 'recommend-sns-link0');
  assert.match(sns.intents[0].cite, /@0x1cfd85/);
  assert.equal(rec.tap(689, 541).intents[0].name, 'recommend-sns-link1');
  assert.equal(rec.tap(832, 541).intents[0].name, 'recommend-sns-link2');
  // The dim BG eats silently (no intent).
  assert.equal(rec.tap(10, 10).hit, null);
  assert.ok(mountRoP6Recommend(new Uint8Array(8), INFO).refusal.startsWith('rop6-coupon-bad-blob'));
});

test('rop6 coupon: net legs for tasks 19/20/48 + hub invite opens recommend', () => {
  assert.deepEqual({ ...ROP6_NET_TABLE[19] }, { task: 19, path: 'episode/status', post: false });
  assert.deepEqual({ ...ROP6_NET_TABLE[20] }, { task: 20, path: 'episode/applyDiscountCoupon', post: true });
  assert.deepEqual({ ...ROP6_NET_TABLE[48] }, { task: 48, path: 'referral/submit', post: true });
  assert.equal(roP6NetParams(20, { args: { i: 3 } }), 'i=3');
  assert.equal(roP6NetParams(48, {}), '');
  // InviteBtn @0x190229 opens form 37 (visible with inviteCount>0).
  const hub = mountRoP6MainMenuHub(F25, INFO, { server: { invite: 1 } });
  assert.deepEqual(hub.intentsFor('invite'), [{
    type: 'mainmenu-open',
    screen: 'recommend',
    arm: 0,
    cite: 'm_sgInviteBtn @0x190229 -> RecommendMenu::Create @0x1725e8 direct (form 37: r1=0x25 @0x172604)',
  }]);
  const hidden = mountRoP6MainMenuHub(F25, INFO, {});
  assert.deepEqual(hidden.intentsFor('invite'), [], 'inviteCount 0 hides the twin (CI gate, unchanged)');
});

test('rop6 coupon: status + clear-all through the real surface (J1 shape)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const T = b.tables;
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: T });
  const totals = () => {
    const m = roP6EpisodeRowsModel({
      records: T.sheets.SET_15.rows, count: T.sheets.SET_15.count,
      textAt: (o) => getRoP6Text(T, o),
      epiStateOf: (i) => gs.getEpiState(i), continueOf: () => false,
      goalRecords: T.sheets.SET_16.rows, goalCount: T.sheets.SET_16.count,
      clearStateOf: (j) => gs.getClearGoalState(j),
    });
    let listed = 0;
    for (const r of m.rows) listed += (r.listedMissions || []).length;
    return { tabs: m.tabs.length, listed };
  };
  assert.deepEqual(totals(), { tabs: 0, listed: 0 }, 'pre-login fresh menu is empty (J1)');
  const login = net.runLoginChain();
  assert.equal(login.ok, true);
  // [parity6b] THEATER T19 (@0x1ec538) writes SetEpiState(arrayIndex, episode_switch, 1)
  // per row; the offline bridge sends switch 2 (playable, uncleared) for all 64 rows,
  // opening all 6 main tabs while clearGoals stays 0 (0 listed missions).
  assert.deepEqual(totals(), { tabs: 6, listed: 0 }, 'post-login THEATER T19 opens all 6 main tabs with 0 listed missions');
  assert.equal(gs.getEpiState(0), 2, 'post-login main episode 0 is state 2 (playable, not cleared)');
  // Task 48 answers 4106 (rStatic @0x225690) -> popup + tail, no throw; the
  // submit leg still opens the coupon URL through the gate afterwards.
  const sub = net.referralSubmit();
  assert.equal(sub.result, 4106);
  assert.equal(sub.popup.task, 48);
  // The console opens through the gate on the guest-built URL alone (gate 3).
  const screen = mountRoP6ConsoleScreen({ hooks: net.consoleHooks() });
  const built = roP6CouponVerifyUrl(0, 'TOKEN9');
  assert.deepEqual(screen.show({ token: '', url: built, ready: true }), { opened: true, armed: true });
  assert.deepEqual(screen.show({ token: 'coupon', ready: true }).already, true, 'a showing dialog never re-shows (@0403c0-ec)');
  // status shows the real state (PG6-01: full Part-1 + Part-2 snapshot),
  // clears the input, stays open, gray.
  screen.type('status');
  const st = screen.submit();
  assert.equal(st.head, 'STATUS');
  assert.ok(st.body.includes('/6'), 'p1 done6/6 slot present');
  assert.ok(st.body.includes('현재 에피소드: 1번'), 'PG6-01: pre-clear cur_ep renders 1번');
  assert.ok(st.body.includes('로컬 기록: 본편 0/6'), 'PG6-01: full Part-2 snapshot rendered instead of ST_FB');
  assert.equal(st.cleared, true);
  assert.equal(st.dismissed, false);
  assert.deepEqual(st.output.color, ROP6_CONSOLE_GRAY);
  assert.equal(screen.view.showing, true);
  // An error head renders red and stays open.
  screen.type('clear 99');
  const bad = screen.submit();
  assert.equal(bad.head, 'ERROR');
  assert.deepEqual(bad.output.color, ROP6_CONSOLE_RED);
  assert.equal(screen.view.showing, true);
  // clear all runs the applier through the hooks -> RESTART + dismiss, and
  // the episode menu lists every story (J1: tabs 6 / listed 94).
  screen.type('clear all');
  const done = screen.submit();
  assert.equal(done.head, 'RESTART');
  assert.equal(done.dismissed, true);
  assert.equal(screen.view.showing, false);
  assert.deepEqual(totals(), { tabs: 6, listed: 94 }, 'clear all opens every story (J1 reproduced)');
  assert.equal(gs.getEpiState(0), 3, 'clear all promotes main episode 0 to cleared (state 3)');
  const clearSeq = screen.view.last.seq;
  assert.ok(Number.isInteger(clearSeq) && clearSeq > 0, 'submit sets positive integer view.last.seq');
  assert.deepEqual(screen.show({ token: '', url: built, ready: true }), { opened: true, armed: true });
  assert.equal(screen.view.last, null, 're-show resets stale view.last to null');
  screen.type('status');
  const stAfter = screen.submit();
  assert.ok(stAfter.body.includes('현재 에피소드: 없음'), 'PG6-01: clear all resets cur_ep to -1 (없음)');
  assert.ok(stAfter.body.includes('로컬 기록: 본편 6/6'), 'PG6-01: post-clear status renders full Part-2 snapshot');
  assert.ok(Number.isInteger(screen.view.last.seq) && screen.view.last.seq > clearSeq, 'subsequent submit advances view.last.seq');
  screen.dismiss();
  // A dismissed dialog refuses submit; a fresh show + non-terminal dismiss
  // re-arms (cancel @0x1e1314).
  assert.equal(screen.submit().refusal, 'rop6-consolescreen-not-showing');
  // Repeated terminal commands (e.g. reset -> Cancel -> re-open -> reset) clear
  // view.last on show() and emit strictly increasing positive integer seq values.
  assert.deepEqual(screen.show({ token: '', url: built, ready: true }), { opened: true, armed: true });
  assert.equal(screen.view.last, null, 'show clears view.last prior to first reset');
  screen.type('reset');
  const rst1 = screen.submit();
  assert.equal(rst1.head, 'RESET');
  assert.equal(rst1.dismissed, true);
  const seq1 = screen.view.last.seq;
  assert.ok(Number.isInteger(seq1) && seq1 > 0, 'first reset carries positive integer seq');
  assert.deepEqual(screen.show({ token: '', url: built, ready: true }), { opened: true, armed: true });
  assert.equal(screen.view.last, null, 're-show clears previous RESET view.last');
  screen.type('reset');
  const rst2 = screen.submit();
  assert.equal(rst2.head, 'RESET');
  assert.equal(rst2.dismissed, true);
  const seq2 = screen.view.last.seq;
  assert.ok(Number.isInteger(seq2) && seq2 > seq1, 'repeated reset across re-shows produces strictly increasing seq');
  const screen2 = mountRoP6ConsoleScreen({ hooks: net.consoleHooks() });
  screen2.show({ token: 'coupon', ready: true });
  screen2.type('help');
  const help = screen2.submit();
  assert.equal(help.head, 'NONE');
  assert.deepEqual(help.output.color, ROP6_CONSOLE_GRAY);
  assert.deepEqual(screen2.dismiss(), { dismissed: true, reArmed: true });
  // Paint ops carry the dex dialog chrome.
  const ops = screen2.ops();
  assert.equal(ops.title, ROP6_CONSOLE_STRINGS.DEX_TITLE);
  assert.equal(ops.hint, ROP6_CONSOLE_STRINGS.HELP);
  assert.equal(ops.ok, ROP6_CONSOLE_STRINGS.DEX_OK);
  assert.equal(ops.cancel, ROP6_CONSOLE_STRINGS.DEX_CANCEL);
});
});

// --- tests/rop6-dp-slop.test.js ---
await __suiteDescribe("rop6-dp-slop", async () => {
/** [p6-DP] PH-19 — the host-side touch slop (src/ui/rop6/slop.js) is pure and
 * never overrides a faithful hit. Geometry below is the REAL pack-6 data the
 * production lanes publish: the block-3010 choice rows
 * (rop6ChoiceHits=row0:-639,175,1351,85;row1:-639,297,1351,85), the frontier
 * HUD twins (_pnlTMenuBut 0,0,119,120 / _pnlTItemTogOff 0,125,65,77) and the
 * keypad cell size (132x100), at the portrait phone scale (390x234 CSS for
 * 1280x768 design) and the landscape one (650x390).
 *
 * [P6-C03] the choice route no longer consults the slop (CHOICE-04); the 3010
 * rows remain a pure geometry fixture. The section at the end pins the select's
 * player lane (P6-B009, the batch that owns this file).
 *
 * Suite by name: node --test tests/rop6-dp-slop.test.js
 */
 // [P6-C03]
 // [P6-C03]
 // [P6-C03] T5, T8
 // [P6-C03] T8
 // [P6-C03] T5
 // [P6-C03] T5
 // [P6-C03] T5
 // [P6-C03 / A-02]

const PORTRAIT = { sx: 390 / 1280, sy: 234 / 768 };
const LANDSCAPE = { sx: 650 / 1280, sy: 390 / 768 };
const DESKTOP = { sx: 1, sy: 1 };
const ROWS = [
  { index: 0, rect: { x: -639, y: 175, w: 1351, h: 85 } },
  { index: 1, rect: { x: -639, y: 297, w: 1351, h: 85 } },
];
const MENU_BUT = { name: '_pnlTMenuBut', rect: { x: 0, y: 0, w: 119, h: 120 } };
const ITEM_TOG = { name: '_pnlTItemTogOff', rect: { x: 0, y: 125, w: 65, h: 77 } };

test('the effective target is 44 CSS px, growth capped at 22 CSS px per side', () => {
  assert.equal(ROP6_SLOP_MIN_CSS, 44);
  assert.equal(ROP6_SLOP_MAX_CSS, 22);
  // ItemTogOff 65x77 design = 19.8x23.5 CSS in portrait -> grows 12.1 x 10.3 CSS px.
  const m = roP6SlopMargins(ITEM_TOG.rect, PORTRAIT);
  assert.ok(Math.abs(m.mx - (44 - 65 * PORTRAIT.sx) / 2) < 1e-9 && Math.abs(m.my - (44 - 77 * PORTRAIT.sy) / 2) < 1e-9);
  // A choice row is 412 CSS px wide: no horizontal growth; 25.9 CSS px tall: grows 9.05 px.
  const r = roP6SlopMargins(ROWS[0].rect, PORTRAIT);
  assert.equal(r.mx, 0);
  assert.ok(r.my > 9 && r.my < 9.1);
  // A zero-size rect is capped at 22, a big rect never grows.
  assert.deepEqual(roP6SlopMargins({ x: 0, y: 0, w: 0, h: 0 }, PORTRAIT), { mx: 22, my: 22 });
  assert.deepEqual(roP6SlopMargins({ x: 0, y: 0, w: 1280, h: 768 }, PORTRAIT), { mx: 0, my: 0 });
  // Landscape halves the problem; at desktop scale the HUD twins need nothing.
  assert.ok(roP6SlopMargins(ITEM_TOG.rect, LANDSCAPE).mx < m.mx);
  assert.deepEqual(roP6SlopMargins(ITEM_TOG.rect, DESKTOP), { mx: 0, my: 0 });
});

test('a faithful hit is NEVER moved (inside any target -> null)', () => {
  for (const [x, y] of [[36, 217], [700, 300], [-639, 175], [711, 259]]) {
    assert.equal(roP6InRect(ROWS[x === 700 ? 1 : 0].rect, x, y) || roP6InRect(ROWS[1].rect, x, y), true, `(${x},${y}) is inside a row`);
    assert.equal(roP6SlopTarget({ x, y }, ROWS, PORTRAIT), null, `(${x},${y}) keeps its faithful row`);
  }
  assert.equal(roP6SlopTarget({ x: 60, y: 60 }, [MENU_BUT, ITEM_TOG], PORTRAIT), null);
  assert.equal(roP6SlopTarget({ x: 64, y: 201 }, [MENU_BUT, ITEM_TOG], PORTRAIT), null, 'the last row/col of a rect is inside');
});

test('a miss in the 37-unit gap between two choice rows resolves to the NEAREST row', () => {
  // Gap rows y = 260..296. 262 is 3 units under row 0; 294 is 3 units above row 1.
  const a = roP6SlopTarget({ x: 100, y: 262 }, ROWS, PORTRAIT);
  assert.equal(a.target.index, 0);
  assert.deepEqual([a.x, a.y], [100, 259], 'moves to the nearest point INSIDE row 0');
  const b = roP6SlopTarget({ x: 100, y: 294 }, ROWS, PORTRAIT);
  assert.equal(b.target.index, 1);
  assert.deepEqual([b.x, b.y], [100, 297]);
  // Equidistant (y=278: 19 units from row 0's last row 259 and from row 1's 297): list order keeps row 0.
  assert.equal(roP6SlopTarget({ x: 100, y: 278 }, ROWS, PORTRAIT).target.index, 0);
  // Beyond the grown box (9.05 CSS = 29.7 design units above row 0) -> no slop.
  assert.equal(roP6SlopTarget({ x: 100, y: 175 - 31 }, ROWS, PORTRAIT), null);
  assert.equal(roP6SlopTarget({ x: 100, y: 175 - 29 }, ROWS, PORTRAIT).target.index, 0);
  // A miss to the RIGHT of the touch band (x >= 712) never grows sideways (row is 412 CSS wide).
  assert.equal(roP6SlopTarget({ x: 720, y: 200 }, ROWS, PORTRAIT), null);
});

test('HUD twins: a near-miss under the item toggle lands in it, a far miss does not', () => {
  // 5 design units right of the toggle (x=70), inside its y span.
  const p = roP6SlopTarget({ x: 70, y: 150 }, [MENU_BUT, ITEM_TOG], PORTRAIT);
  assert.equal(p.target.name, '_pnlTItemTogOff');
  assert.deepEqual([p.x, p.y], [64, 150]);
  assert.ok(roP6InRect(ITEM_TOG.rect, p.x, p.y));
  // 12.1 CSS px of growth = 39.7 design units: x=104 is 40 units right of the last column (64).
  assert.equal(roP6SlopTarget({ x: 105, y: 150 }, [MENU_BUT, ITEM_TOG], PORTRAIT), null);
  // The same near-miss at desktop scale is a plain miss (targets already >= 44 px).
  assert.equal(roP6SlopTarget({ x: 70, y: 150 }, [MENU_BUT, ITEM_TOG], DESKTOP), null);
});

test('accept() vetoes a point the router would not resolve; the centre and the next target are tried', () => {
  const tried = [];
  const veto = roP6SlopTarget({ x: 70, y: 150 }, [MENU_BUT, ITEM_TOG], PORTRAIT, {
    accept: (t, x, y) => { tried.push(`${t.name}@${x},${y}`); return x === 33 && y === 164; },
  });
  // centre of {0,125,65,77} = (32.5, 163.5) -> Math.round -> (33, 164)
  assert.deepEqual(tried, ['_pnlTItemTogOff@64,150', '_pnlTItemTogOff@33,164'], 'nearest point first, then the centre');
  assert.deepEqual([veto.x, veto.y], [33, 164]);
  assert.equal(roP6SlopTarget({ x: 70, y: 150 }, [MENU_BUT, ITEM_TOG], PORTRAIT, { accept: () => false }), null);
});

test('pure helpers: distances, inside points, bad input', () => {
  assert.deepEqual(roP6SlopDistance({ x: 10, y: 10, w: 10, h: 10 }, 15, 15, DESKTOP), { dxCss: 0, dyCss: 0, dist: 0 });
  assert.equal(roP6SlopDistance({ x: 10, y: 10, w: 10, h: 10 }, 22, 10, DESKTOP).dxCss, 3, 'last column is x+w-1');
  assert.deepEqual(roP6SlopInside({ x: 10, y: 10, w: 10, h: 10 }, -5, 99), { x: 10, y: 19 });
  assert.equal(roP6SlopInside({ x: 10, y: 10, w: 0, h: 10 }, 0, 0), null);
  assert.equal(roP6SlopTarget(null, ROWS, PORTRAIT), null);
  assert.equal(roP6SlopTarget({ x: 1, y: 1 }, ROWS, { sx: 0, sy: 1 }), null);
  assert.equal(roP6SlopTarget({ x: 1, y: 1 }, null, PORTRAIT), null);
  assert.equal(roP6SlopTarget({ x: NaN, y: 1 }, ROWS, PORTRAIT), null);
});

// ===========================================================================
// [P6-C03] the select's player lane (P6-B009): release -> highlight/confirm ->
// TalkBack fire, the slot-0 timer gate, misses, and the row-art plan.
// ===========================================================================
const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const SURFACE6 = { width: 1280, height: 768 };
const fetchJson6 = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes6 = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
async function c03Loop() {
  const b = await createRoP6Boot({ fetchJson: fetchJson6, fetchBytes: fetchBytes6, surface: SURFACE6 });
  return createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE6 });
}
function c03Park(loop, block) {
  loop.startBlock(block);
  for (let i = 0; i < 4000; i += 1) {
    const r = loop.tick();
    const w = r.waits || loop.waits();
    if (w.includes('choice')) return;
    assert.ok(!['done', 'refused', 'seam'].includes(r.status), `block ${block} stopped (${r.status}) before its choice`);
    if (w.includes('text')) loop.advanceText();
    if (w.includes('itempop')) loop.closePopup();
    if (w.includes('printpopup')) loop.resolvePrintPopup();
  }
  assert.fail(`block ${block} never parked on its choice`);
}
const c03Sel = (loop) => loop.crossState().path.filter((x) => /^select-(answer|timeout):/.test(x));

test('[P6-C03] T1 — 3010 untimed: release 1 highlights, release 2 confirms, the fire lands 24 loop frames later', async () => {
  const loop = await c03Loop();
  c03Park(loop, 3010);
  const ch0 = loop.published.choice;
  assert.deepEqual([ch0.highlighted, ch0.confirmLocked], [-1, false], 'untimed select opens unhighlighted');
  const r1 = loop.releaseChoiceRow(1);
  assert.deepEqual([r1.verb, r1.leg, r1.sfx, r1.highlighted, r1.prevHighlighted, r1.waits],
    ['choice-highlight:1', 'highlight', ROP6_VM_SELECT_SFX.highlight, 1, -1, ['choice']]);
  assert.equal(loop.choiceClose(), null, 'a highlight starts no close');
  for (let i = 0; i < 40; i += 1) loop.tick();
  assert.deepEqual(loop.waits(), ['choice'], 'a highlight never fires');
  assert.deepEqual(c03Sel(loop), [], 'no branch after 40 highlight frames');
  const V = loop.frame;
  const r2 = loop.releaseChoiceRow(1);
  assert.deepEqual([r2.verb, r2.leg, r2.sfx, r2.highlighted], ['choice-confirm:1', 'confirm', ROP6_VM_SELECT_SFX.confirm, 1]);
  assert.deepEqual(loop.choiceClose(), { row: 1, verbFrame: V, closeMotAt: V + 15, fireAt: V + 24 });
  const r3 = loop.releaseChoiceRow(0);
  assert.deepEqual([r3.verb, r3.leg, r3.sfx, r3.highlighted], ['choice-confirm-locked', null, null, 1], 'a locked select refuses silently');
  for (let i = 0; i < 23; i += 1) {
    loop.tick();
    assert.deepEqual(loop.waits(), ['choice'], `still parked at frame ${loop.frame}`);
    assert.deepEqual(c03Sel(loop), [], `no fire before V+24 (frame ${loop.frame})`);
    assert.deepEqual([loop.published.choice.highlighted, loop.published.choice.confirmLocked], [1, true]);
  }
  loop.tick();
  assert.equal(loop.frame, V + 24, 'the fire is the UI pass at V+24');
  assert.deepEqual(c03Sel(loop), ['select-answer:3012']);
  assert.deepEqual(loop.waits(), []);
  assert.deepEqual(loop.lastSelectClose(), { row: 1, verbFrame: V, closeMotAt: V + 15, fireAt: V + 24, end: 'fired', frame: V + 24 });
  assert.equal(loop.choiceClose(), null);
  assert.equal(loop.crossState().unattended, 1, 'a player release ends the unattended chain');
});

test('[P6-C03] T2 — timed 39004 opens on row 0: one release confirms; another row highlights first', async () => {
  const loop = await c03Loop();
  c03Park(loop, 39004);
  const ch = loop.published.choice;
  assert.deepEqual([ch.seconds, ch.highlighted], [10, 0], 'timed select pre-highlights row 0 (@0x1b4e32)');
  const r = loop.releaseChoiceRow(0);
  assert.deepEqual([r.verb, r.leg, r.sfx], ['choice-confirm:0', 'confirm', 'select_second_select']);
  for (let i = 0; i < 24; i += 1) loop.tick();
  assert.deepEqual(c03Sel(loop), ['select-answer:39006']);

  const loop2 = await c03Loop();
  c03Park(loop2, 39004);
  const r1 = loop2.releaseChoiceRow(1);
  assert.deepEqual([r1.verb, r1.leg, r1.prevHighlighted], ['choice-highlight:1', 'highlight', 0]);
  const r2 = loop2.releaseChoiceRow(1);
  assert.equal(r2.verb, 'choice-confirm:1');
  for (let i = 0; i < 24; i += 1) loop2.tick();
  assert.deepEqual(c03Sel(loop2), ['select-answer:39007']);
});

test('[P6-C03] T3 — Sel3 row 2 is real; Sel2 row 2 refuses (25033)', async () => {
  const loop = await c03Loop();
  c03Park(loop, 45034);
  assert.equal(loop.published.choice.rowCount, 3, '45034 mounts the 3-row Sel3');
  assert.equal(loop.releaseChoiceRow(2).verb, 'choice-highlight:2');
  assert.equal(loop.releaseChoiceRow(2).verb, 'choice-confirm:2');
  for (let i = 0; i < 24; i += 1) loop.tick();
  assert.deepEqual(c03Sel(loop), ['select-answer:35']);

  const loop2 = await c03Loop();
  c03Park(loop2, 25033);
  const bad = loop2.releaseChoiceRow(2);
  assert.deepEqual([bad.verb, bad.leg, bad.sfx], ['bad-choice:2:of2', null, null], 'the dropped Sel2 third answer is unreachable');
  assert.equal(loop2.published.choice.highlighted, -1, 'a bad row changes nothing');
});

test('[P6-C03] T4 — the slot-0 expiry beats the close only before SetCloseMot (V+15)', async () => {
  const prevPolicy = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    const control = await c03Loop();
    c03Park(control, 39004);
    const P = control.frame;
    let E = null;
    for (let i = 0; i < 1200 && E === null; i += 1) { control.tick(); if (c03Sel(control).length) E = control.frame - P; }
    assert.ok(E !== null, 'the control select expires on its own');
    assert.deepEqual(c03Sel(control), ['select-timeout:39005'], 'the natural expiry fires the default branch');

    const race = async (back) => {
      const loop = await c03Loop();
      c03Park(loop, 39004);
      const p2 = loop.frame;
      for (let i = 0; i < E - back; i += 1) loop.tick();
      const V = loop.frame;
      assert.equal(V, p2 + E - back);
      assert.equal(loop.releaseChoiceRow(0).leg, 'confirm');
      let cross = null;
      let at = null;
      for (let i = 0; i < 1200 && !cross; i += 1) { loop.tick(); const s = c03Sel(loop); if (s.length) { cross = s; at = loop.frame; } }
      return { cross, delta: at - V, close: loop.lastSelectClose() };
    };
    const r14 = await race(14);
    assert.deepEqual(r14.cross, ['select-timeout:39005'], 'an expiry at V+14 wins over the close');
    assert.equal(r14.delta, 14);
    assert.equal(r14.close.end, 'timeout');
    const r15 = await race(15);
    assert.deepEqual(r15.cross, ['select-answer:39006'], 'at V+15 the timer is hidden: the close fires');
    assert.equal(r15.delta, 24, 'the fire still lands at V+24');
    assert.equal(r15.close.end, 'fired');

    // [P6-C03 / A-02] SetCloseMot hides slot 0 at V+15 (closeMotAt): published timerState reflects the hide and hudTimerOps emits no gauge
    const traceLoop = await c03Loop();
    c03Park(traceLoop, 39004);
    traceLoop.releaseChoiceRow(0);
    for (let delta = 0; delta < 24; delta += 1) {
      const s0 = traceLoop.timerState().slots[0];
      const ops = hudTimerOps(traceLoop.timerState().slots).filter((op) => op.t === 'timer-gauge' || op.panel === '_evSelectTimer');
      if (delta < 15) {
        assert.equal(s0.show, true, `delta ${delta} timer show is true`);
        assert.equal(s0.on, true, `delta ${delta} timer on is true`);
        assert.ok(ops.length > 0, `delta ${delta} timer paints`);
      } else {
        assert.equal(s0.show, false, `delta ${delta} timer show is false (SetCloseMot hidden)`);
        assert.equal(s0.on, false, `delta ${delta} timer on is false`);
        assert.equal(ops.length, 0, `delta ${delta} emits no timer ops`);
      }
      traceLoop.tick();
    }
  } finally {
    setActiveRoP6PatchPolicy(prevPolicy);
  }
});

test('[P6-C03] T5 — ROP6_SELECT_MOTION_TICKS are the shipped lengths', () => {
  const info = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', '0.bin')));
  const read = (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
  const ticks = (set, data) => {
    const parsed = parseRoP6SpriteSet(read(`blobs/sprite.png/1_${set}.bin`), set);
    return parsed.spriteDatas[data].cuts.reduce((a, c) => a + (c.duration ?? 0) + 1, 0);
  };
  for (const [blobIdx, formId, offs] of [[3, 4, { tb: 108, ans: [248, 412], sans: [296, 460] }], [4, 5, { tb: 112, ans: [252, 416, 580], sans: [300, 464, 628] }]]) {
    const bytes = read(`blobs/gameui.png/1_${blobIdx}.bin`);
    const form = parseRoP6Form(bytes, { formIndex: blobIdx });
    const els = rop6UiFormElements(bytes, info, form);
    const names = new Set(els.map((e) => e.name));
    assert.ok(names.has('_sgTalkBack'), `form ${formId} names _sgTalkBack`);
    const slots = (off) => roP6SpriteSlots7(bytes, off);
    assert.deepEqual(slots(offs.tb)[2], { set: 4, data: 2 });
    assert.equal(ticks(4, 2), 9, 'TalkBack state 2 = 9 ticks');
    offs.ans.forEach((off, i) => {
      assert.ok(names.has(`_sgAns${i}`), `form ${formId} names _sgAns${i}`);
      assert.deepEqual(slots(off)[2], { set: 9, data: 2 });
      assert.equal(ticks(9, 2), 15, `Ans${i} state 2 = 15 ticks`);
    });
    offs.sans.forEach((off, i) => {
      assert.ok(names.has(`_sgSAns${i}`), `form ${formId} names _sgSAns${i}`);
      assert.deepEqual(slots(off)[0], { set: 9, data: 4 });
      assert.deepEqual(slots(off)[2], { set: 9, data: 5 });
      assert.equal(ticks(9, 4), 10, `SAns${i} state 0 = 10 ticks`);
      assert.equal(ticks(9, 5), 18, `SAns${i} state 2 = 18 ticks`);
    });
  }
  assert.deepEqual(ROP6_SELECT_MOTION_TICKS, { ANS_OUT: 15, SANS_IN: 10, SANS_OUT: 18, TALKBACK_OUT: 9, CONFIRM_FADE: 10 });
});

test('[P6-C03] T6 — CHOICE-04 host route (source guard)', () => {
  const indexSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const menusSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'ingame-menus.js'), 'utf8');
  const frameSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'frame-input.js'), 'utf8');
  assert.ok(!indexSrc.includes('rop6DpChoiceSlop') && !menusSrc.includes('rop6DpChoiceSlop') && !frameSrc.includes('rop6DpChoiceSlop'), 'the choice slop is gone');
  assert.ok(frameSrc.includes('rop6PpAnswerChoiceAt(dp.x, dp.y)'), 'the router passes the faithful point');
  assert.match(frameSrc, /if \(w\.includes\('choice'\)\) \{ c\.rop6PpAnswerChoiceAt\(dp\.x, dp\.y\);/u, 'the choice route is the faithful point');
  const start = menusSrc.indexOf('const rop6PpAnswerChoiceAt = ');
  const end = menusSrc.indexOf('\n    };\n', start);
  assert.ok(start >= 0 && end > start, 'the release handler is found');
  const body = menusSrc.slice(start, end);
  assert.ok(body.includes('play.releaseChoiceRow(idx)'), 'the handler releases through the player lane');
  assert.equal(/\banswerChoice\(/.test(body), false, 'the handler never calls the driver composite');
  assert.equal(body.includes('idx == null ? 0'), false, 'a miss never maps to row 0');
});

test('[P6-C03] T7 — roP6SelectRowArt follows ChangeAnsMot\'s swap and the close', () => {
  const ser = (p) => p.map((r) => (r.sprite ? `${r.row}:${r.sprite}:${r.state}:${r.tick}:${r.alpha}:${r.ink}` : `${r.row}:hidden`)).join(';');
  const art = (o) => ser(roP6SelectRowArt(o));
  assert.equal(art({ rowCount: 2, highlighted: -1, ctick: 37 }), '0:ans:1:37:100:normal;1:ans:1:37:100:normal');
  assert.equal(art({ rowCount: 2, highlighted: 0, ctick: 12 }), '0:sans:1:12:100:selected;1:ans:1:12:100:normal');
  const e1 = { sansRow: 1, sansAt: 100, ansAt: {} };
  assert.equal(art({ rowCount: 2, highlighted: 1, ctick: 99, frame: 100, epoch: e1 }), '0:ans:1:99:100:normal;1:sans:0:0:100:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, ctick: 99, frame: 109, epoch: e1 }), '0:ans:1:99:100:normal;1:sans:0:9:100:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, ctick: 99, frame: 110, epoch: e1 }), '0:ans:1:99:100:normal;1:sans:1:0:100:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, ctick: 99, frame: 111, epoch: e1 }), '0:ans:1:99:100:normal;1:sans:1:1:100:selected');
  const e2 = { sansRow: 0, sansAt: 200, ansAt: { 1: 200 } };
  assert.equal(art({ rowCount: 2, highlighted: 0, frame: 203, epoch: e2 }), '0:sans:0:3:100:selected;1:ans:1:3:100:normal');
  const close = { row: 1, verbFrame: 300 };
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 300 }), '0:ans:2:0:100:normal;1:sans:2:0:100:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 301 }), '0:ans:2:1:90:normal;1:sans:2:1:90:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 309 }), '0:ans:2:9:10:normal;1:sans:2:9:10:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 310 }), '0:ans:2:10:0:normal;1:sans:2:10:0:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 314 }), '0:ans:2:14:0:normal;1:sans:2:14:0:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 315 }), '0:hidden;1:sans:2:15:0:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 317 }), '0:hidden;1:sans:2:17:0:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 318 }), '0:hidden;1:hidden');
  assert.equal(art({ rowCount: 3, highlighted: 2, close: { row: 2, verbFrame: 0 }, frame: 16 }), '0:hidden;1:hidden;2:sans:2:16:0:selected');
});

test('[P6-C03] T8 — CHOICE-04 misses: the anchored _pnlTAns rows hit half-open; the gap, the edges and the corner capture nothing', () => {
  // cflUiElement::BeenHit (T @0x247d64): `cmp x0,x; bgt miss` @0x247d8e-90, `x0+w; cmp x,..; bge miss`
  // @0x247d94-98; `cmp y0,y; bgt miss` @0x247d9e-a0, `y0+h; cmp y,..; ite ge -> 0` @0x247da4-ac — so
  // x0 <= x < x0+w and y0 <= y < y0+h. A DOWN that hits no row captures nothing (cflUi::
  // ProcessInputEvent_Touch @0x23df7c -> @0x23dfde-e4), so its UP (no captured element: `cmp r6,#0; beq`
  // @0x23ded4-d6) reaches no ChangeAnsMot — the host's roP6HitChoice null answers nothing.
  const rowsOf = (blob) => {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', `1_${blob}.bin`)));
    return roP6ChoiceRows(parseRoP6Form(bytes, { formIndex: blob }), { formBytes: bytes });
  };
  const sel2 = rowsOf(3);
  assert.equal(sel2.map((r) => `row${r.index}:${r.rect.x},${r.rect.y},${r.rect.w},${r.rect.h}`).join(';'), 'row0:0,175,1350,85;row1:0,296,1350,85', 'Sel2 (form 4) anchored rows');
  const hit2 = ([x, y]) => roP6HitChoice(sel2, x, y);
  assert.deepEqual([[640, 175], [640, 259], [640, 296], [640, 380], [0, 217], [1349, 217]].map(hit2), [0, 0, 1, 1, 0, 0], 'inside = the row');
  assert.deepEqual([[640, 260], [640, 278], [640, 295], [640, 381], [640, 174], [1350, 217], [50, 50], [640, 700]].map(hit2), [null, null, null, null, null, null, null, null], 'the gap (y 260..295), both half-open edges, the corner and the open screen are misses');
  const sel3 = rowsOf(4);
  assert.equal(sel3.map((r) => `row${r.index}:${r.rect.x},${r.rect.y},${r.rect.w},${r.rect.h}`).join(';'), 'row0:0,139,1350,85;row1:0,241,1350,85;row2:0,342,1350,85', 'Sel3 (form 5) anchored rows');
  assert.deepEqual([[640, 223], [640, 224], [640, 240], [640, 241], [640, 326], [640, 341], [640, 342], [640, 427]].map(([x, y]) => roP6HitChoice(sel3, x, y)), [0, null, null, 1, null, null, 2, null], 'Sel3: the gaps and the half-open edges miss');
});

test('[P6-C03 / A-01] T9 — CHOICE-04 DOWN capture contract (source guard)', () => {
  const indexSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const menusSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'ingame-menus.js'), 'utf8');
  const frameSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'frame-input.js'), 'utf8');
  // DOWN capture lives in host/frame-input.js (rop6HostState.ingame.choice.capture); the
  // release-inside check (validCapture) rides the handler in host/ingame-menus.js.
  const captureOwner = `${indexSrc}\n${menusSrc}\n${frameSrc}`;
  assert.ok(captureOwner.includes('choice.capture'), 'the host tracks the choice DOWN capture');
  assert.ok(frameSrc.includes('capture = { start: ch.start, row: downIdx, pointerId:'), 'frame-input records the DOWN hit row and pointer');
  assert.ok(menusSrc.includes('validCapture'), 'the release validates release-inside against DOWN capture');
  assert.ok(indexSrc.includes("canvas.addEventListener('pointercancel', onPointerCancel);"), 'pointercancel clears capture');
  assert.ok(indexSrc.includes("canvas.addEventListener('lostpointercapture', onPointerCancel);"), 'lostpointercapture clears capture');
});
});

test('handleRoP6EscapeKey exits only from top-level title/mainmenu and closes overlays/subscreens internally', () => {
  const mkEvent = (extra = {}) => {
    let prevented = false;
    return {
      event: { key: 'Escape', preventDefault() { prevented = true; }, ...extra },
      wasPrevented: () => prevented,
    };
  };

  for (const rootMode of ['title', 'mainmenu']) {
    let exits = 0;
    const { event, wasPrevented } = mkEvent();
    assert.equal(
      handleRoP6EscapeKey({
        event,
        isBlocked: false,
        mode: rootMode,
        hubScreenKind: null,
        overlayKind: null,
        onExitToSelector: () => { exits += 1; },
      }),
      'exit',
    );
    assert.equal(exits, 1);
    assert.equal(wasPrevented(), true);
  }

  for (const sub of [
    { mode: 'episode', hubScreenKind: null },
    { mode: 'mainmenu', hubScreenKind: 'options' },
    { mode: 'mainmenu', hubScreenKind: 'theater' },
  ]) {
    let subClosed = 0;
    let exits = 0;
    const { event, wasPrevented } = mkEvent();
    assert.equal(
      handleRoP6EscapeKey({
        event,
        isBlocked: false,
        mode: sub.mode,
        hubScreenKind: sub.hubScreenKind,
        overlayKind: null,
        onCloseSubscreen: () => { subClosed += 1; },
        onExitToSelector: () => { exits += 1; },
      }),
      'subscreen',
    );
    assert.equal(subClosed, 1);
    assert.equal(exits, 0);
    assert.equal(wasPrevented(), true);
  }

  const overlays = [];
  let exitsAfterOverlay = 0;
  const ov = mkEvent();
  assert.equal(
    handleRoP6EscapeKey({
      event: ov.event,
      isBlocked: false,
      mode: 'mainmenu',
      hubScreenKind: 'theater',
      overlayKind: 'recommend',
      onCloseOverlay: (kind) => overlays.push(kind),
      onExitToSelector: () => { exitsAfterOverlay += 1; },
    }),
    'overlay',
  );
  assert.deepEqual(overlays, ['recommend']);
  assert.equal(exitsAfterOverlay, 0);
  assert.equal(ov.wasPrevented(), true);

  for (const blocked of [
    { mode: 'play' },
    { mode: 'screenrate' },
    { isBlocked: true, mode: 'title' },
    { mode: 'title', eventExtra: { metaKey: true } },
    { mode: 'title', eventExtra: { repeat: true } },
    { mode: 'title', eventExtra: { target: { tagName: 'INPUT' } } },
  ]) {
    let called = 0;
    const { event, wasPrevented } = mkEvent(blocked.eventExtra);
    assert.equal(
      handleRoP6EscapeKey({
        event,
        isBlocked: blocked.isBlocked ?? false,
        mode: blocked.mode,
        hubScreenKind: null,
        overlayKind: null,
        onCloseOverlay: () => { called += 1; },
        onCloseSubscreen: () => { called += 1; },
        onExitToSelector: () => { called += 1; },
      }),
      'none',
    );
    assert.equal(called, 0);
    assert.equal(wasPrevented(), false);
  }
});

test('PG6-18 slim-manifest: rop6AudioHasFromManifest enforces --audio=core pruned decision without dropping fallback', () => {
  const coreManifest = {
    slim: 1,
    delivery: {
      audioDecision: {
        mode: 'core',
        files: ['audio/s472.mp3', 'audio/ingame_menu_left_tab.mp3'],
      },
    },
  };
  const hasCore = rop6AudioHasFromManifest(coreManifest);
  assert.equal(hasCore('s472.mp3'), true);
  assert.equal(hasCore('audio/s472.mp3'), true);
  assert.equal(hasCore('ingame_menu_left_tab.mp3'), true);
  assert.equal(hasCore('v0001.mp3'), false, '--audio=core omits unlisted voice MP3s');

  const fullManifest = { files: { 'audio/s472.mp3': { size: 123 } } };
  const hasFull = rop6AudioHasFromManifest(fullManifest);
  assert.equal(hasFull('s472.mp3'), true);
  assert.equal(hasFull('missing_voice.mp3'), false);

  const slimAll = rop6AudioHasFromManifest({ slim: 1 });
  assert.equal(slimAll('v0001.mp3'), true, 'unconstrained slim (--audio=all) permits all tracks');
});
