// Consolidated unit suite (3 source files): tests/unit/rop5/rop5-core-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';
import { ROP5_TITLE_BGM_ID } from '../../../src/packs/rop5/core/audio.js';
import { createRoP5Boot, createRoP5TitleHosts, ROP5_INTRO_CLOSEPROC_VIA, ROP5_INTRO_FORM_INDEX, ROP5_INTRO_FRESH_MENU, ROP5_INTRO_MILESTONE_HIDDEN_REGS, ROP5_PLAY_ENTRY_BLOCK, ROP5_TITLE_FONTS, ROP5_VM_SEAM, rop5IntroCloseVisibility, rop5ProcReplay, rop5VoiceResult } from '../../../src/packs/rop5/host/boot.js';
import { ROP5_TRANSFER_STRINGS, ROP5_XFER_CODES, ROP5_XFER_DIAG_NAME, ROP5_XFER_GAME, ROP5_XFER_HOLD_FORMAT, ROP5_XFER_HOLD_KEY, ROP5_XFER_KINDS, ROP5_XFER_LEGACY_UNDO, ROP5_XFER_MAGIC, ROP5_XFER_MANIFEST_NAME, ROP5_XFER_MAX_COLLECT, ROP5_XFER_MAX_FILE, ROP5_XFER_MAX_IMPORT, ROP5_XFER_MAX_LOG, ROP5_XFER_MAX_MANIFEST, ROP5_XFER_MAX_TOTAL, ROP5_XFER_MIME, ROP5_XFER_MIN_LINES, ROP5_XFER_PORT_VERSION, ROP5_XFER_ROOTS, ROP5_XFER_SCHEMA, ROP5_XFER_STRINGS, ROP5_XFER_UNDO_FORMAT, ROP5_XFER_UNDO_KEY, ROP5_XFER_UNDO_NAME, ROP5_XFER_UNDO_TMP, rop5TransferAppendError, rop5TransferApply, rop5TransferB64Decode, rop5TransferB64Encode, rop5TransferB64UrlDecode, rop5TransferB64UrlEncode, rop5TransferBuildDiagnostics, rop5TransferBuildManifest, rop5TransferCollectAll, rop5TransferCollectRoot, rop5TransferComparePath, rop5TransferCrc32, rop5TransferCreateLane, rop5TransferDeflateRaw, rop5TransferDisplayTime, rop5TransferError, rop5TransferFailDialog, rop5TransferFailMessage, rop5TransferFlushLive, rop5TransferHasUndo, rop5TransferHumanBytes, rop5TransferInflateRaw, rop5TransferIsAllowedPayload, rop5TransferIsSha256, rop5TransferLaneKey, rop5TransferLanePath, rop5TransferLaneSuffix, rop5TransferLoadLive, rop5TransferMaintenanceStatus, rop5TransferMapStore, rop5TransferMetadataInteger, rop5TransferParseInt, rop5TransferParseLong, rop5TransferParseManifest, rop5TransferPlanFlush, rop5TransferReadAndValidate, rop5TransferReadHolds, rop5TransferReadUndoSlot, rop5TransferRootStores, rop5TransferSha256, rop5TransferSlotStore, rop5TransferSplitKeep, rop5TransferStage, rop5TransferStageModel, rop5TransferStageUndo, rop5TransferStorageKeys, rop5TransferSuggestedName, rop5TransferSummary, rop5TransferTimestamp, rop5TransferToHex, rop5TransferTrimCr, rop5TransferUtcNow, rop5TransferUtf8Bytes, rop5TransferUtf8Text, rop5TransferValidatePath, rop5TransferWriteBackup, rop5TransferWriteSave, rop5TransferWriteUndoSlot, rop5TransferZipList, rop5TransferZipReadEntry, rop5TransferZipWrite } from '../../../src/packs/rop5/core/save-archive.js';
import { ROP5_SAVE_NS } from '../../../src/packs/rop5/core/save.js';
import { bootRoP5Host } from '../../helpers/rop5-host-fixture.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { formRectAfterShow, toDesign, toSurface, truncHalf } from '../../../src/packs/rop5/core/coords.js';
import { hitTestRoP5Choice, ROP5_CHOICE_ROWS } from '../../../src/packs/rop5/ui/dialogue.js';
import { parseRoP5Form, parseRoP5Forms } from '../../../src/packs/rop5/ui/forms.js';
import { beenHit, formHitAt, isTouchable } from '../../../src/packs/rop5/ui/hittest.js';
import { bubbleTouch, clampTouch, createUiSession, dispatchKeypress, formKeypress, ROP5_PHASE_MOVE, ROP5_PHASE_PRESS, ROP5_PHASE_RELEASE, ROP5_TOUCH_MOVE, ROP5_TOUCH_PRESS, ROP5_TOUCH_RELEASE, touchType } from '../../../src/packs/rop5/ui/input.js';
import { ROP5_FORM_INTRO, wiringForForm } from '../../../src/packs/rop5/ui/wiring.js';
import { buildCensus, loadGameui } from '../../fixtures/rop5-ui/regen.mjs';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import path, { dirname, join } from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop5-title.test.js ---
await __suiteDescribe("rop5-title", async () => {
/** Pack-5 title proofs (P5-I): staged bytes, host wiring, paint plan, BGM,
 * and the touch chain (Cancel/RBB through touch type 3, NewGame to the VM
 * seam). Suite by name: `node --test tests/rop5-title.test.js`.
 *
 * Record: `.analysis/rop5/audit/I-title.md`. Native ground: guest
 * `libmyst.original.arm32` (THUMB); every branch cites its address in
 * `src/game/rop5/boot.js` (the P5-I section).
 * @module tests/rop5-title
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS5 = path.join(ROOT, 'public/assets5');
const sha256File = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const loadTables = () => parseRoP5Tables(
  new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin'))),
);

const stubDrawable = async ({ w, h }) => ({ stub: 'drawable', w, h });
const stubAudio = (log) => () => {
  const el = {
    src: '', loop: false, volume: 1, paused: true, ended: false,
    play() { this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
  };
  log.push(el);
  return el;
};

// The boot fetches the manifest once (createRoP5Boot); the app threads it into
// the title hosts so the P5-Y asset loader never refetches it (V-assets §6).
// Without it the loader fetches `manifest.json` itself — pinned in
// tests/rop5-assets.test.js; here it also keeps the suite fast.
let manifestDoc = null;
async function manifestOnce() {
  if (!manifestDoc) manifestDoc = await fetchJson('manifest.json');
  return manifestDoc;
}

async function titleHosts(opts = {}) {
  const els = [];
  const hosts = await createRoP5TitleHosts({
    fetchJson,
    fetchBytes,
    manifest: await manifestOnce(),
    tables: loadTables(),
    surface: { width: 960, height: 640 },
    createDrawable: stubDrawable,
    createAudioElement: stubAudio(els),
    ...opts,
  });
  return { hosts, els };
}

test('staging: script000 bytes are the pack entry, whole (H-boot-1)', async () => {
  const staged = path.join(ASSETS5, 'blobs/script000.png/container.bin');
  assert.equal(fs.statSync(staged).size, 702642);
  const { data } = await extractEntry(DEFAULT_PACK, 'script000.png');
  assert.equal(sha256File(staged), createHash('sha256').update(data).digest('hex'));
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  assert.equal(view.getUint32(0, true), 0);
  assert.equal(view.getUint32(8, true), 702642);
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
  const entry = manifest.files['blobs/script000.png/container.bin'];
  assert.equal(entry.bytes, 702642);
  assert.equal(entry.sha256, sha256File(staged));
  assert.ok(manifest.raw.some((r) => r.kind === 'script-bytes' && r.bytes === 702642));
});

test('staging: TTF fonts verify structurally (sfnt + OS/2 + cmap)', () => {
  assert.deepEqual(ROP5_TITLE_FONTS.map((f) => f.file), ['fonts/NanumGothic.ttf', 'fonts/yba.ttf']);
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
  for (const font of ROP5_TITLE_FONTS) {
    const full = path.join(ASSETS5, font.file);
    const bytes = fs.readFileSync(full);
    assert.equal(bytes.readUInt32BE(0), 0x00010000);
    const numTables = bytes.readUInt16BE(4);
    assert.ok(numTables >= 1 && numTables <= 64);
    const tags = new Set();
    for (let i = 0; i < numTables; i += 1) {
      const at = 12 + i * 16;
      tags.add(bytes.subarray(at, at + 4).toString('ascii'));
      assert.ok(bytes.readUInt32BE(at + 8) + bytes.readUInt32BE(at + 12) <= bytes.length);
    }
    assert.ok(tags.has('OS/2') && tags.has('cmap'));
    assert.equal(manifest.files[font.file].sha256, sha256File(full));
    assert.ok(manifest.raw.some((r) => r.kind === 'font-ttf' && r.rel === font.file));
  }
  assert.equal(fs.statSync(path.join(ASSETS5, 'fonts/NanumGothic.ttf')).size, 4288380);
  assert.equal(fs.statSync(path.join(ASSETS5, 'fonts/yba.ttf')).size, 5703396);
});

test('staging: every mp3 staged byte-identical (BGM + UI clicks pinned)', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
  assert.equal(manifest.counts.rawAudioFiles, 4177);
  assert.equal(manifest.raw.find((r) => r.kind === 'audio-files').count, 4177);
  for (const [id, name, bytes] of [[1, 'hc04d16.mp3', 2150818], [98, 'qb83d4910.mp3', 30511], [99, 'qb73e4811.mp3', 50574]]) {
    const staged = path.join(ASSETS5, 'audio', name);
    assert.equal(fs.statSync(staged).size, bytes, `sound ${id} ${name}`);
    const { data } = await extractEntry(DEFAULT_PACK, name);
    assert.equal(sha256File(staged), createHash('sha256').update(data).digest('hex'));
    assert.equal(manifest.files[`audio/${name}`].bytes, bytes);
  }
  const stagedNames = new Set(fs.readdirSync(path.join(ASSETS5, 'audio')));
  assert.equal(stagedNames.size, 4177);
});

test('staging: round-1 ftt verdicts preserved (refused 3, opaque 1)', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
  assert.equal(manifest.counts.refused, 3);
  assert.equal(manifest.counts.opaqueContainers, 1);
  assert.equal(manifest.counts.stagedImages, 8227);
  // script000 keeps its ftt-container verdict (magic-0, not ftt) AND its
  // servable bytes: `refused` names the ftt verdict, `raw` the bytes.
  assert.ok(manifest.refused.some((r) => r.name === 'script000.png'));
  assert.ok(manifest.files['blobs/script000.png/container.bin']);
});

test('hosts: mount stats + StartUp visibility (settled active subset, voice badges 61/64 shown)', async () => {
  const { hosts } = await titleHosts();
  assert.deepEqual(hosts.stats, {
    // [P5-G02] spriteSets/imageKeys count BOTH mounted surfaces (intro 44 +
    // pre-title 53: sets 776/777, +28 images); spriteCtrls stays the intro's.
    formId: 44, registered: 104, spriteCtrls: 70, spriteSets: 15, imageKeys: 114,
    imagePaths: { 'hot-json': 53, container: 13 },
  });
  assert.equal(ROP5_INTRO_FORM_INDEX, 43);
  assert.deepEqual([...ROP5_INTRO_MILESTONE_HIDDEN_REGS], [102, 103]);
  const entered = hosts.formHost.enterForm(44);
  assert.equal(entered.registered, 104);
  assert.equal(entered.shown, 23);
  assert.equal(entered.hidden.length, 81);
  assert.ok(entered.hidden.includes(102) && entered.hidden.includes(103));
  assert.deepEqual(entered.origin, { x: 0, y: 0 });
  assert.throws(() => hosts.formHost.enterForm(43), /rop5-form-unavailable/);
});

test('hosts: enterForm gates input and draw lists by name', async () => {
  const { hosts } = await titleHosts();
  assert.throws(
    () => hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 1, y: 1 }),
    /enterForm\(44\) required before handleInput/,
  );
  assert.throws(() => hosts.formHost.drawList(), /enterForm\(44\) required before drawList/);
});

test('paint plan: anchored single-state sprites + cfl-ui intro panels, no missing art', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  const list = hosts.formHost.drawList();
  assert.equal(list.formId, 44);
  assert.equal(list.closed, false);
  assert.equal(list.stats.sprites, 9);
  assert.equal(list.stats.panels, 30);
  assert.equal(list.stats.skippedHidden, 55);
  assert.equal(list.stats.missingImages, 0);
  assert.equal(list.stats.imageKeys, 114);
  const first = list.calls.find((c) => c.kind === 'sprite');
  assert.ok(first.set >= 0 && first.index >= 0 && first.cut === 0);
  assert.ok(first.parts.length > 0);
  for (const part of first.parts) {
    assert.match(part.image, /^\d+\/\d+$/);
    assert.ok(Number.isInteger(part.x) && Number.isInteger(part.y));
  }
  const regs = new Set(list.calls.map((c) => c.reg));
  assert.ok(regs.has(0), 'pnlBGLayer reg 0 present in Form 44 draw list');
  assert.ok(regs.has(78), 'RightBottomBtn1 reg 78 present in Form 44 draw list');
});

test('paint: mock ctx draws every sprite and panel part via cfl-ui; closed form paints nothing', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  const calls = [];
  const mock = {
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    drawImage: (...args) => { calls.push(args); },
  };
  const done = hosts.painters.paint(mock, hosts.formHost.drawList(), { width: 960, height: 640 });
  // Canonical cfl-ui Form 44 startup: 31 sprite/panel part blits + 3 text ops = 34 ops.
  assert.equal(done.closed, false);
  assert.equal(done.painted, 34);
  assert.equal(calls.length, 31);
  const { hosts: bare } = await titleHosts({ createDrawable: null });
  bare.formHost.enterForm(44);
  assert.throws(() => bare.painters.paint(mock, bare.formHost.drawList(), {}), /without createDrawable/);
  assert.throws(() => hosts.painters.paint(null, hosts.formHost.drawList(), {}), /ctx2d with drawImage/);
  // Anchored CancelBtn (reg 97: 830,0,130,130)
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 895, y: 65 });
  hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 895, y: 65 });
  assert.equal(hosts.formHost.drawList().closing.arg, 0);
  assert.equal(hosts.formHost.process(), null);
  assert.equal(hosts.formHost.drawList().closed, false);
  assert.notEqual(hosts.formHost.drawList().dead, true);
  const proc1 = hosts.formHost.process();
  assert.ok(proc1.closeProc);
  assert.equal(proc1.closeProc.arg, 0);
  assert.equal(proc1.closeProc.via, ROP5_INTRO_CLOSEPROC_VIA[0]);
  const closed = hosts.formHost.drawList();
  assert.equal(closed.closed, true);
  assert.equal(closed.dead, true);
  assert.deepEqual(hosts.painters.paint(mock, closed, {}), { painted: 0, closed: true });
});

test('BGM: sheet id 1 defers to the first gesture, then plays hc04d16.mp3', async () => {
  assert.equal(ROP5_TITLE_BGM_ID, 1);
  const { hosts, els } = await titleHosts();
  const started = hosts.audio.playBgmBySheetId(1);
  assert.deepEqual(started, { id: 1, file: 'hc04d16.mp3', state: 'deferred' });
  assert.equal(els.length, 1);
  assert.equal(els[0].src, 'assets5/audio/hc04d16.mp3');
  assert.equal(els[0].loop, true);
  assert.equal(els[0].volume, 0.4);
  const after = hosts.audio.firstGesture();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(hosts.audio.bgmState().state, 'playing');
  assert.equal(after.file, 'hc04d16.mp3');
  assert.throws(() => hosts.audio.playBgmBySheetId(4177), /outside SOUND rows/);
});

test('UI sound: SET_31 index 99 resolves SOUND 37 on the native FX channel', async () => {
  const { hosts, els } = await titleHosts();
  const played = hosts.audio.playUiSound(99);
  assert.deepEqual(played, { id: 99, file: 'pb9425a07.mp3' });
  assert.equal(els.length, 1);
  assert.equal(els[0].src, 'assets5/audio/pb9425a07.mp3');
  assert.equal(els[0].loop, false);
  assert.equal(els[0].volume, 0.6);
  assert.equal(hosts.audio.sfxLast().file, 'pb9425a07.mp3');
  assert.throws(() => hosts.audio.playUiSound(-1), /outside SET_31 rows/);
});

test('touch: RBB2 tap fires type 3, sound 98, fresh CostCash branch (visible when b22d=1)', async () => {
  const { hosts } = await titleHosts({ menuState: { b22d: 1 } });
  hosts.formHost.enterForm(44);
  // Anchored RBB2 (reg 99: 621,468,339,59)
  const press = hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 497 });
  assert.equal(press.status, 'fire');
  assert.equal(press.handlerId, 'OnKeypress/RightBottomBtn2');
  assert.equal(press.event.touchType, 1);
  assert.equal(press.result.sound, null);
  const release = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 497 });
  assert.equal(release.status, 'fire');
  assert.equal(release.event.touchType, 3);
  assert.equal(release.result.sound, 98);
  assert.equal(release.result.branch.kind, 'popup');
  assert.equal(release.result.branch.popup, 'CostCash');
  assert.equal(release.result.branch.textSlot, 0x1d8);
  assert.equal(release.result.branch.text, 'UNKNOWN_POPUP_TEXT');
  assert.equal(release.result.branch.callback, 'UNKNOWN_POPUP_CB');
});

test('touch: RBB1 fresh tap takes its CostCash branch; close arm closes', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  // Anchored RBB1 (reg 98: 621,556,339,59)
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const release = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(release.handlerId, 'OnKeypress/RightBottomBtn1');
  assert.equal(release.event.touchType, 3);
  assert.equal(release.result.branch.popup, 'CostCash');
  assert.equal(release.result.branch.textSlot, 0x1d8);
  const { hosts: closing } = await titleHosts({ menuState: { b22d: 1 } });
  closing.formHost.enterForm(44);
  closing.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const shut = closing.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(shut.result.closed, true);
  assert.equal(shut.result.branch.closeArg, 2);
  assert.equal(closing.formHost.drawList().closing.arg, 2);
});

test('touch: Cancel tap closes the form with sound 99 (voice stays hidden)', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  // Anchored CancelBtn (reg 97: 830,0,130,130)
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 895, y: 65 });
  const release = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 895, y: 65 });
  assert.equal(release.handlerId, 'OnKeypress/CancelBtn');
  assert.equal(release.event.touchType, 3);
  assert.equal(release.result.closed, true);
  assert.equal(release.result.sound, 99);
  assert.equal(hosts.formHost.drawList().closing.arg, 0);
  assert.equal(hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'press', x: 895, y: 65 }).status, 'closing');
  // The voice rects never fire: (50,520) sits inside the hidden VoiceBuyBtn (0,440,132,200).
  const { hosts: fresh } = await titleHosts();
  fresh.formHost.enterForm(44);
  const press = fresh.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 50, y: 520 });
  const up = fresh.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 50, y: 520 });
  for (const verdict of [press, up]) {
    assert.ok(verdict.handlerId !== 'OnKeypress/VoiceBuyBtn'
      && verdict.handlerId !== 'OnKeypress/VoiceDownloadBtn');
  }
});

test('touch: keys never reach the form (named ignore, never a throw)', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  const verdict = hosts.formHost.handleInput({ seq: 9, kind: 'key', code: 65 });
  assert.equal(verdict.status, 'ignored');
  assert.equal(verdict.reason, 'rop5-key-path-unknown');
});

test('NewGame: explicit state reaches the network leg and the VM refusal', async () => {
  assert.deepEqual(ROP5_VM_SEAM, { name: 'vm', owner: 'P5-J', factory: 'createRoP5Vm', methods: ['fireScript'] });
  const { hosts } = await titleHosts({ menuState: { b234: 1 } });
  hosts.formHost.enterForm(44);
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const release = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 585 });
  const branch = release.result.branch;
  assert.equal(branch.kind, 'network');
  assert.equal(branch.req, 0x1e);
  assert.equal(branch.callback, 'UNKNOWN_0x1E_CB');
  assert.equal(branch.next.kind, 'vm');
  assert.equal(branch.next.status, 'refused');
  assert.match(branch.next.refusal, /rop5-vm-unavailable/);
  // A vm half without the seam method refuses identically.
  const { hosts: half } = await titleHosts({ menuState: { b234: 1 }, vm: {} });
  half.formHost.enterForm(44);
  half.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const halfFire = half.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(halfFire.result.branch.next.status, 'refused');
  // A conforming vm half resolves the leg to the PROVEN boot entry block
  // (P5-M: J-vm §2/§6 + boot.json close `UNKNOWN_NEWGAME_SCRIPT`), and the
  // title arm still never calls `fireScript` itself — the play loop answers
  // req 0x1e offline and fires (M-play §2).
  let fired = 0;
  const { hosts: whole } = await titleHosts({
    menuState: { b234: 1 },
    vm: { fireScript: () => { fired += 1; } },
  });
  whole.formHost.enterForm(44);
  whole.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const deferred = whole.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(deferred.result.branch.next.status, 'entry');
  assert.equal(deferred.result.branch.next.block, ROP5_PLAY_ENTRY_BLOCK);
  assert.equal(deferred.result.branch.next.firedVia, 0x10a295);
  assert.equal(fired, 0);
});

test('NewGame: film/token states take their popup arms', async () => {
  const { hosts: film } = await titleHosts({ menuState: { b234: 1, b25b: 1 } });
  film.formHost.enterForm(44);
  film.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const costFilm = film.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(costFilm.result.branch.popup, 'CostFilm');
  assert.equal(costFilm.result.branch.textSlot, 0x438);
  const { hosts: token } = await titleHosts({ menuState: { b234: 1, b25b: 2, b259: 2 } });
  token.formHost.enterForm(44);
  token.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const costToken = token.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(costToken.result.branch.popup, 'CostToken');
  assert.equal(costToken.result.branch.textSlot, 0x434);
});

test('menu bytes validate by their reading width (u8/s8/s16)', async () => {
  const base = { fetchJson, fetchBytes, manifest: await manifestOnce(), tables: loadTables(), surface: { width: 960, height: 640 } };
  await assert.rejects(createRoP5TitleHosts({ ...base, menuState: { nope: 1 } }), /menu byte 'nope' unknown/);
  await assert.rejects(createRoP5TitleHosts({ ...base, menuState: { b22e: 256 } }), /b22e=256 outside u8/);
  await assert.rejects(createRoP5TitleHosts({ ...base, menuState: { b259: 128 } }), /b259=128 outside s8/);
  await assert.rejects(createRoP5TitleHosts({ ...base, menuState: { h236: 40000 } }), /h236=40000 outside s16/);
});

test('missing staged asset refuses by name (never a masked 404)', async () => {
  // [p5-Y] The image leg now runs through the P5-V asset loader: the loader
  // names its transport failure `rop5-asset-missing` and carries the exact
  // staged rel (plus the fetch cause) — the gameui/sprite blob legs still
  // refuse `rop5-title-asset-missing` through rop5TitleBytes.
  const manifest = await manifestOnce();
  const missing = async (rel) => { throw new Error(`자료를 불러오지 못했습니다: ${rel}`); };
  await assert.rejects(
    createRoP5TitleHosts({
      fetchJson: missing, fetchBytes, manifest, tables: loadTables(), surface: { width: 960, height: 640 },
    }),
    /rop5-asset-missing: cannot fetch images\/set\d+_img\d+\.json/,
  );
  const missingBytes = async (rel) => {
    if (rel.startsWith('blobs/')) throw new Error(`자료를 불러오지 못했습니다: ${rel}`);
    return fetchBytes(rel);
  };
  await assert.rejects(
    createRoP5TitleHosts({
      fetchJson, fetchBytes: missingBytes, manifest, tables: loadTables(), surface: { width: 960, height: 640 },
    }),
    /rop5-title-asset-missing \(blobs\/gameui\.png\/0\.bin/,
  );
});

test('boot path: staged script000 + live hosts drive a full frame', async () => {
  const hosts = {};
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: { width: 960, height: 640 }, hosts });
  assert.equal(boot.script.blocks, 23754);
  Object.assign(hosts, await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: stubDrawable, createAudioElement: stubAudio([]),
  }));
  assert.equal(boot.enterIntro().formId, 44);
  assert.equal(boot.startTitleBgm(1).file, 'hc04d16.mp3');
  boot.touchPress(790, 585);
  boot.touchRelease(790, 585);
  const frame = boot.tick();
  assert.equal(frame.dispatched, 2);
  assert.equal(frame.verdicts[1].handlerId, 'OnKeypress/RightBottomBtn1');
  assert.equal(frame.verdicts[1].event.touchType, 3);
  const painted = boot.paintFrame();
  assert.equal(painted.painted, false);
  // Form 44 control draw list emits the 9 visible sprite controls (17 parts)
  // while custom OnDraw panels render through cfl-ui/forms/intro-form.js.
  assert.equal(painted.calls.stats.sprites, 9);
  assert.ok(painted.calls.stats.spriteParts > 0);
});

test('loader move (P5-Y): the title art arrives through createRop5AssetLoader', async () => {
  const boot = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/host/boot.js'), 'utf8');
  const introMeta = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/ui/intro-meta.js'), 'utf8');
  assert.ok(boot.includes("import { createRop5AssetLoader } from '../resources/assets.js'"),
    'boot.js imports the P5-V loader (V-assets §6 handoff)');
  assert.ok(introMeta.includes('assets.loadImage(set, img)'), 'the title image loop runs on loadImage');
  assert.ok(!/images\.set\(key, rop5CheckedImage/.test(boot), 'the old rop5CheckedImage title loop is gone');

  // Every hot-set title image still matches the staged JSON byte-for-byte
  // through the loader (the app path threads boot.manifest; probe the same
  // contract the painters consume: {w,h,rgba}).
  const { hosts } = await titleHosts();
  assert.deepEqual({ ...hosts.stats.imagePaths }, { 'hot-json': 53, container: 13 },
    'the title reads both hot-set sprite JSON and chapter OnDraw container art through the loader');
  const staged = await fetchJson('images/set0264_img00.json');
  const viaLoader = await hosts.assets.loadImage(staged.set, staged.index);
  assert.equal(viaLoader.w, staged.w);
  assert.equal(viaLoader.h, staged.h);
  assert.equal(viaLoader.path, 'hot-json');
  const b64 = Buffer.from(viaLoader.rgba).toString('base64');
  assert.equal(b64, staged.rgba, 'loader bytes == staged JSON bytes (set 264 img 0)');
});

test('wiring: pack-5 host, server map, and frame CSS carry the pack-5 legs', () => {
  const host = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/host/session.js'), 'utf8');
  assert.ok(host.includes('startTitleBgm(ROP5_TITLE_BGM_ID)'));
  assert.ok(host.includes('canvas.dataset.rop5NewGame'));
  assert.ok(host.includes('canvas.dataset.rop5Fire'));
  const server = fs.readFileSync(path.join(ROOT, 'scripts/dev-server.mjs'), 'utf8');
  assert.ok(server.includes("startsWith('/assets5/')"));
  const httpStatic = fs.readFileSync(path.join(ROOT, 'scripts/lib/http-static.mjs'), 'utf8');
  assert.ok(httpStatic.includes("'.mp3': 'audio/mpeg'"));
  assert.ok(httpStatic.includes("'.ttf': 'font/ttf'"));
  const css = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
  assert.ok(css.includes('html[data-pack="5"] .frame-wrap'));
  assert.ok(css.includes('aspect-ratio: 960 / 640'));
  for (const font of ROP5_TITLE_FONTS) {
    assert.ok(css.includes(`font-family: "${font.family}"`));
    // stylesheet-relative on purpose: a root-absolute `/assets5/...` 404s when the one build is hosted under a
    // sub-path such as /roomofprey/ (README, 배포); tools/asset-completeness-rop5.mjs `sources.app-and-css` guards it too
    assert.ok(css.includes(`url("assets5/${font.file}")`));
    assert.ok(!css.includes(`url("/assets5/${font.file}")`));
  }
});

// ==========================================================================
// [p5-A01 C80] pointercancel: a cancelled contact releases like the APK
// (onTouchEvent ACTION_CANCEL dex 0x40b8c rel 008d-0093 -> cancelActive-
// Touches dex 0x40e70: type-2 release per tracked id at its LAST tracked
// Point; untracked cancels are silent). Without it the title capture
// latches and the next tap desyncs (input.js press @0x199c30 drops while
// captured; guest HandleTouchRelease @0x100f5a posts unconditionally, so
// the missing release is purely the host's unwired terminal event).
// ==========================================================================

test('behavior [p5-A01 C80]: pointercancel and lostpointercapture release the tracked point without stepping', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  const boot = handle.boot();
  const queue = () => boot.inputQueue;

  mock.emitPointer('pointerdown', { clientX: 300, clientY: 300 });
  mock.emitPointer('pointermove', { clientX: 320, clientY: 340, buttons: 1 });
  assert.equal(queue().length, 2);
  const tickBefore = mock.canvas.dataset.rop5Tick;
  mock.emitPointer('pointercancel', { clientX: 999, clientY: 999 });
  assert.equal(queue().length, 3);
  assert.equal(queue()[2].phase, 'cancelled', 'cancel clears the capture as a type-2 release');
  assert.equal(mock.canvas.dataset.rop5Tick, tickBefore, 'cancel enqueues only: no frame step');

  mock.emitPointer('pointerdown', { clientX: 400, clientY: 400 });
  mock.emitPointer('lostpointercapture', { clientX: 400, clientY: 400 });
  assert.equal(queue()[queue().length - 1].phase, 'cancelled', 'the trailing lostpointercapture is the same release path');

  mock.emitPointer('pointerdown', { clientX: 500, clientY: 500 });
  mock.emitPointer('pointerup', { clientX: 500, clientY: 500 });
  const count = queue().length;
  mock.emitPointer('pointercancel', { clientX: 1, clientY: 1 });
  assert.equal(queue().length, count, 'an untracked cancel stays silent');

  runtime.dispose();
  mock.dispose();
});

test('touch [p5-A01 C80]: the cancel release at the last point heals the latched capture', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  // Press RBB1, then LOSE the release (the pre-fix host had no terminal arm).
  const press = hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  assert.equal(press.status, 'fire');
  assert.equal(press.handlerId, 'OnKeypress/RightBottomBtn1');
  // The next press elsewhere is dropped: capture still latched (@0x199c30).
  const dropped = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'press', x: 895, y: 65 });
  assert.equal(dropped.status, 'dropped');
  assert.equal(dropped.reason, 'captured');
  // The fix: the host feeds the terminal release at the LAST tracked point
  // (cancelActiveTouches dex 0x40e70). Capture clears; the stale verdict
  // misroutes to the stale control (benign type-3 visual), and the
  // following tap fires normally.
  const stale = hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(stale.status, 'fire');
  assert.equal(stale.handlerId, 'OnKeypress/RightBottomBtn1');
  assert.equal(stale.event.touchType, 3);
  const press2 = hosts.formHost.handleInput({ seq: 4, kind: 'touch', phase: 'press', x: 895, y: 65 });
  assert.equal(press2.status, 'fire');
  assert.equal(press2.handlerId, 'OnKeypress/CancelBtn');
  const up2 = hosts.formHost.handleInput({ seq: 5, kind: 'touch', phase: 'release', x: 895, y: 65 });
  assert.equal(up2.event.touchType, 3);
  assert.equal(up2.result.closed, true);
});

test('[p5-S11] P5-C53 (TS-02) StartUp derives b22c from SET_32 row kind and b22d from Dg existence (0 for sub chapters)', async () => {
  const { hosts } = await titleHosts({ menuState: { b234: 1 } });
  hosts.formHost.enterForm(44);
  const s0 = hosts.formHost.startUp({ chapter: 0, existDg: true });
  assert.deepEqual(s0, { chapter: 0, row: 1, kind: 1, chapterArg: 126, b22c: 1, b22d: 1 });
  assert.equal(hosts.formHost.menuOf().b22d, 1);

  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const rbb1 = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(rbb1.result.closed, true);
  assert.equal(rbb1.result.branch.closeArg, 2);

  hosts.formHost.enterForm(44);
  assert.deepEqual(
    hosts.formHost.startUp({ chapter: 16, existDg: true }),
    { chapter: 16, row: 20, kind: 2, chapterArg: 156, b22c: 2, b22d: 0 },
  );
  assert.deepEqual(
    hosts.formHost.startUp({ chapter: 20, existDg: true }),
    { chapter: 20, row: 25, kind: 3, chapterArg: 163, b22c: 3, b22d: 1 },
  );
  assert.throws(() => hosts.formHost.startUp({ chapter: 99, existDg: true }), /no SET_32 row with index 99/);

  hosts.formHost.startUp({ chapter: 0, existDg: false });
  hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'press', x: 790, y: 585 });
  const freshTap = hosts.formHost.handleInput({ seq: 4, kind: 'touch', phase: 'release', x: 790, y: 585 });
  assert.equal(freshTap.result.branch.kind, 'network');
  assert.equal(freshTap.result.branch.req, 0x1e);
});

test('[p5-S11] P5-C53 (TS-04) __CloseForm keeps form 44 mounted in closing state with visibility/runtime records, then process() runs OnSpriteEnd_CloseProc', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  hosts.formHost.startUp({ chapter: 0, existDg: false });
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 895, y: 65 });
  hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 895, y: 65 });

  const cs = hosts.formHost.closeStateOf();
  assert.equal(cs.phase, 'closing');
  assert.equal(cs.arg, 0);
  const expectedHidden = [
    1, 2, 6, 7, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 22, 23,
    26, 27, 29, 30, 31, 32, 33, 34, 35, 36, 38, 61, 62, 64, 65, 66, 67,
    69, 70, 72, 73, 74, 76, 79, 81, 92, 93, 96, 98, 99,
  ];
  assert.equal(expectedHidden.length, 46);
  assert.deepEqual(cs.hidden, expectedHidden);
  assert.deepEqual(cs.shown, [3, 8, 16, 20, 24, 28, 37, 63, 95]);
  assert.deepEqual(cs.records, [
    { op: 'rbb', sprite: 'rt:0x248', idx: 0xed, mode: 2, at: 0x159166 },
    { op: 'runtime-group', group: 7, show: 'rt:0x278', at: 0x159172 },
    { op: 'runtime-group', group: 8, show: 'rt:0x288', at: 0x15917e },
    { op: 'runtime-group', group: 9, show: 'rt:0x2a0', at: 0x15918a },
    { op: 'runtime-hide', el: 'rt:0x290', at: 0x15919a },
    { op: 'runtime-hide', el: 'rt:0x2a4', at: 0x1591a8 },
    { op: 'runtime-action', els: [['rt:0x238', 2], ['rt:0x240', 3], ['rt:0x23c', 2], ['rt:0x244', 2]], at: 0x159276 },
    { op: 'film-count-hide', at: 0x159304 },
    { op: 'runtime-hide', el: 'rt:0x2d0', at: 0x159312 },
    { op: 'bg-alpha', a: 1, b: 12, at: 0x159320 },
  ]);

  const dl = hosts.formHost.drawList();
  assert.equal(dl.closed, false);
  assert.equal(dl.closing.arg, 0);
  assert.equal(dl.stats.sprites, 9);
  assert.equal(dl.stats.panels, 24);
  assert.equal(dl.stats.skippedHidden, 54);
  assert.equal(dl.stats.missingImages, 0);
  assert.equal(hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'press', x: 895, y: 65 }).status, 'closing');

  assert.equal(hosts.formHost.process(), null);
  assert.equal(hosts.formHost.drawList().closed, false);
  assert.notEqual(hosts.formHost.drawList().dead, true);
  const proc = hosts.formHost.process();
  assert.deepEqual(proc.closeProc, {
    arg: 0,
    chapter: 0,
    chapterArg: 126,
    via: ROP5_INTRO_CLOSEPROC_VIA[0],
  });
  assert.equal(hosts.formHost.drawList().dead, true);
  assert.equal(hosts.formHost.handleInput({ seq: 4, kind: 'touch', phase: 'press', x: 895, y: 65 }).status, 'dead');
  const mock = { save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() {} };
  assert.deepEqual(hosts.painters.paint(mock, hosts.formHost.drawList(), {}), { painted: 0, closed: true });
  assert.equal(hosts.formHost.process(), null);

  hosts.formHost.enterForm(44);
  assert.equal(hosts.formHost.closeStateOf().phase, 'open');
  assert.deepEqual(hosts.formHost.closeStateOf().hidden, []);
});

test('[p5-S11] P5-C53 pure rop5IntroCloseVisibility across b22c and b22d variants', () => {
  const baseShown = (reg) => reg !== 102 && reg !== 103;
  const sub = rop5IntroCloseVisibility({ b22c: 2, b22d: 1, b22e: 0 }, baseShown);
  assert.deepEqual(sub.shown, [3, 12, 16, 20, 24, 31, 37, 63, 71, 95]);
  assert.ok(sub.hidden.includes(8) && !sub.hidden.includes(12));
  assert.ok(sub.hidden.includes(28) && !sub.hidden.includes(31));
  assert.deepEqual(sub.records.slice(0, 2), [
    { op: 'rbb', sprite: 'rt:0x248', idx: 0xef, mode: 2, at: 0x15914e },
    { op: 'rbb', sprite: 'rt:0x24c', idx: 0xed, mode: 2, at: 0x159166 },
  ]);

  const kind0 = rop5IntroCloseVisibility({ b22c: 0, b22d: 0, b22e: 0 }, baseShown);
  assert.deepEqual(kind0.shown, [3, 12, 16, 20, 24, 37, 63, 71, 95]);
  for (let r = 26; r <= 34; r += 1) {
    assert.ok(!kind0.hidden.includes(r), `reg ${r} not hidden when b22c === 0`);
  }
});

test('[p5-S11] boot hooks route the CloseProc', async () => {
  const hosts = {};
  const boot = await createRoP5Boot({
    fetchJson,
    fetchBytes,
    surface: { width: 960, height: 640 },
    hosts,
  });
  const { hosts: th } = await titleHosts({ menuState: { b234: 1 } });
  Object.assign(hosts, th);

  // Without hooks: enterIntro + RBB1 tap + tick() has no routed result, but wait:
  // with no hooks, b22d is 0 so RBB1 takes the network arm and doesn't close; Cancel closes and process() produces closeProc with routed: null.
  // Let's test the bound hooks as specified in §4.4:
  const seen = [];
  boot.bindIntroHost({
    startUp: () => ({ chapter: 0, existDg: true }),
    closeProc: (r) => (seen.push(r), { ok: true }),
  });
  boot.enterIntro();
  assert.equal(hosts.formHost.menuOf().b22d, 1);

  boot.touchPress(790, 585);
  boot.touchRelease(790, 585);
  const f = boot.tick();
  assert.deepEqual(f.closeProc, {
    arg: 2,
    chapter: 0,
    chapterArg: 126,
    via: ROP5_INTRO_CLOSEPROC_VIA[2],
    routed: { ok: true },
  });
  assert.equal(seen.length, 1);

  // With hooks returning {ok:false}: after tick(), closeStateOf().phase === 'open' (re-entered).
  boot.bindIntroHost({
    startUp: () => ({ chapter: 0, existDg: true }),
    closeProc: () => ({ ok: false }),
  });
  boot.enterIntro();
  boot.touchPress(790, 585);
  boot.touchRelease(790, 585);
  const fRefused = boot.tick();
  assert.deepEqual(fRefused.closeProc.routed, { ok: false });
  assert.equal(hosts.formHost.closeStateOf().phase, 'open');

  // Idle tick without closing: frame.closeProc is undefined.
  assert.equal(boot.tick().closeProc, undefined);
});

test('[2차] __Proc_Replay @0x15a9c4: popup leg vs film leg + remain math', () => {
  const menu = { ...ROP5_INTRO_FRESH_MENU, b22d: 1, b22e: 1, h256: 7 };
  const pop = rop5ProcReplay(menu, {});
  assert.equal(pop.leg, 'popup'); // both bytes set @0x15a9d0/d6
  assert.equal(pop.textSlot, 0x424);
  assert.deepEqual(pop.args, { type: 0, style: 2, flag: 0 });
  const run = rop5ProcReplay({ ...menu, b22d: 0 }, { periodMs: 5000, startMs: 1000, nowMs: 3000, chA: 3, chB: 9 });
  assert.equal(run.leg, 'run');
  assert.equal(run.runVia, 0x183a10); // Run_ReplayChapter
  assert.equal(run.remainMs, 3000); // 5000-(3000-1000) @0x15aa94-bc
  assert.equal(run.chA, 3); assert.equal(run.chB, 9); assert.equal(run.level, 7);
  const stale = rop5ProcReplay({ ...menu, b22d: 0 }, { periodMs: 5000, startMs: 1000, nowMs: 9000 });
  assert.equal(stale.remainMs, 0); // elapsed >= period -> 0
  assert.equal(stale.chA, 'UNKNOWN_REPLAY_CHA'); // rows are host state, never invented
  const fresh = rop5ProcReplay({ ...ROP5_INTRO_FRESH_MENU }, {});
  assert.equal(fresh.leg, 'run'); assert.equal(fresh.remainMs, 0); // ctor zeroes +0x25c/+0x264
});

test('[2차] voice handlers @0x158d90/@0x158cdc: kit, gates, popups', () => {
  const menu = { ...ROP5_INTRO_FRESH_MENU, h236: 4 };
  assert.equal(rop5VoiceResult('buy', menu, 1).visual.reg, 72); // [+0x1a4]
  assert.equal(rop5VoiceResult('buy', menu, 2).visual.reg, 69); // [+0x198]
  const buy3 = rop5VoiceResult('buy', menu, 3);
  assert.equal(buy3.sound, 117); // PlayUISoundFx(0x75)
  assert.equal(buy3.branch.popup, 'CostCash');
  assert.equal(buy3.branch.textSlot, 0x1d0);
  assert.deepEqual(buy3.branch.args, { level: 4, style: 2, flag: 0 });
  assert.equal(buy3.showAllVoice, 'UNKNOWN_INTRO_99C_GATE'); // [xls+0x99c] runtime byte
  assert.equal(rop5VoiceResult('buy', { ...menu, b234: 1 }, 3).branch, null); // @0x158de4 early return
  assert.equal(rop5VoiceResult('download', menu, 1).visual.reg, 76); // [+0x1b4]
  const dl3 = rop5VoiceResult('download', menu, 3);
  assert.equal(dl3.visual.reg, 73); // [+0x1a8]
  assert.equal(dl3.branch.popup, 'OnlyText');
  assert.equal(dl3.branch.textSlot, 0x1d4);
  const gated = rop5VoiceResult('download', menu, 3, false);
  assert.equal(gated.acted, false); // GetSwitchBuyVoice==0 @0x158d06
  assert.equal(gated.gated, 'buy-voice');
  assert.equal(rop5VoiceResult('buy', menu, 0).acted, false); // tbb bhi
});

test('[2차] regs 102/103 authored-hidden in original gameui bytes (1_43.bin)', async () => {
  const { parseRoP5Form } = await import("../../../src/packs/rop5/ui/forms.js");
  const bytes = await fetchBytes('blobs/gameui.png/1_43.bin');
  const form = parseRoP5Form(bytes, { formIndex: ROP5_INTRO_FORM_INDEX });
  for (const reg of [102, 103]) {
    assert.equal(form.regOrder[reg].idWord & 0x8000, 0x8000, `reg ${reg} authored bit15 hidden`);
    assert.equal(form.regOrder[reg].idWord, 0xc001);
  }
});
});

// --- tests/rop5-transfer.test.js ---
await __suiteDescribe("rop5-transfer", async () => {
/** Pack-5 save transfer lane proofs (P5-C55 / SP-16).
 *
 * Owns ONLY this file. Reads (never writes): `src/game/rop5/transfer.js`
 * and the `ROP5_SAVE_NS` const from `src/game/rop5/save.js`.
 *
 * Every expectation is native-derived: dex offsets name the Gray City 1
 * APK method or string id they mirror (see scratch/impl/report.md). The
 * Korean pool text is pinned by length + a SHA-256 over the concatenated
 * pool (the pin itself is transcribed hex; the files are UTF-8) - any
 * wrong codepoint breaks the hash. Zip/deflate/sha expectations cross-check against node zlib
 * and node crypto (independent oracles, not the module itself).
 */


/** Dex-derived pool hash (126 rows, id-le32 + utf8 + 00 each; computed by
 *  two independent scripts over the APK classes.dex bytes). */
const POOL_SHA256 = '47de1d391bfd6ce5015634c49925c9cb9ae3c7b54581b06698d95f2a5ae6a27a';

const S = ROP5_XFER_STRINGS;
const T = ROP5_TRANSFER_STRINGS;

function memStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); return true; },
    removeItem: (k) => { m.delete(String(k)); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    dump: () => Object.fromEntries(m),
  };
}

function shaHex(bytes) {
  return rop5TransferToHex(rop5TransferSha256(bytes));
}

function entryOf(path, bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : rop5TransferUtf8Bytes(bytes);
  return { path, bytes: u8, size: u8.length, sha256: shaHex(u8) };
}

/** Assemble manifest text by hand (negative-test control). */
function manifestText({ meta = {}, entries = [], magic = ROP5_XFER_MAGIC } = {}) {
  const lines = [magic];
  for (const [k, v] of Object.entries(meta)) lines.push(`${k}=${v}`);
  for (const e of entries) lines.push(e);
  return `${lines.join('\n')}\n`;
}

function entryLine(path, size, sha) {
  return `entry=${rop5TransferB64UrlEncode(rop5TransferUtf8Bytes(path))}\t${size}\t${sha}`;
}

const BASE_META = {
  game: 'cityofmist1',
  formatVersion: '1',
  saveSchema: '1',
  minReaderSchema: '1',
  portVersion: 'v5',
  gameVersion: 'test',
  archiveType: 'save',
  createdUtc: '2026-10-12T00:00:00Z',
};

/** Build a STORED (method 0) zip by hand: no deflate cost for the
 *  cap tests, and it proves method-0 reads. */
function storedZip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = rop5TransferUtf8Bytes(e.name);
    const data = e.bytes instanceof Uint8Array ? e.bytes : rop5TransferUtf8Bytes(e.bytes);
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, rop5TransferCrc32(data), true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    local.push(lh, data);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, rop5TransferCrc32(data), true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + data.length;
  }
  let centralSize = 0;
  for (const c of central) centralSize += c.length;
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  let total = end.length + centralSize;
  for (const c of local) total += c.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of local) { out.set(c, p); p += c.length; }
  for (const c of central) { out.set(c, p); p += c.length; }
  out.set(end, p);
  return out;
}

/** Build a Java `ZipOutputStream`-shaped DEFLATED zip (the device writer,
 *  `putBytes` @0x44b48: no preset sizes): data-descriptor flag (bit 3) on
 *  the local AND central headers, zero crc/sizes in the local header, a
 *  signed descriptor after each entry's data, and the real crc/sizes only
 *  in the central directory. Deflate comes from node zlib (oracle). */
function javaDescriptorZip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = rop5TransferUtf8Bytes(e.name);
    const data = e.bytes instanceof Uint8Array ? e.bytes : rop5TransferUtf8Bytes(e.bytes);
    const comp = deflateRawSync(data);
    const crc = rop5TransferCrc32(data);
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0008, true);
    lv.setUint16(8, 8, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    const dd = new Uint8Array(16);
    const dvv = new DataView(dd.buffer);
    dvv.setUint32(0, 0x08074b50, true);
    dvv.setUint32(4, crc, true);
    dvv.setUint32(8, comp.length, true);
    dvv.setUint32(12, data.length, true);
    local.push(lh, comp, dd);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0008, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + comp.length + dd.length;
  }
  let centralSize = 0;
  for (const c of central) centralSize += c.length;
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  let total = end.length + centralSize;
  for (const c of local) total += c.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of local) { out.set(c, p); p += c.length; }
  for (const c of central) { out.set(c, p); p += c.length; }
  out.set(end, p);
  return out;
}

function throwsCode(fn, code) {
  try {
    fn();
  } catch (err) {
    assert.equal(err?.code, code, `want ${code}, got ${err?.code} (${err?.message})`);
    return err;
  }
  assert.fail(`expected throw ${code}`);
}

async function throwsCodeAsync(fn, code) {
  try {
    await fn();
  } catch (err) {
    assert.equal(err?.code, code, `want ${code}, got ${err?.code} (${err?.message})`);
    return err;
  }
  assert.fail(`expected throw ${code}`);
}

test('pool integrity: 126 dex-verbatim rows pinned by hash', () => {
  assert.equal(Object.keys(ROP5_XFER_STRINGS).length, 65);
  assert.equal(Object.keys(ROP5_TRANSFER_STRINGS).length, 61);
  for (const pool of [ROP5_XFER_STRINGS, ROP5_TRANSFER_STRINGS]) {
    const ids = new Set();
    for (const [key, row] of Object.entries(pool)) {
      assert.equal(typeof row.id, 'number', key);
      assert.equal(typeof row.text, 'string', key);
      assert.ok(row.text.length > 0, key);
      assert.ok(!ids.has(row.id), `dup id ${row.id}`);
      ids.add(row.id);
    }
  }
  const h = createHash('sha256');
  for (const pool of [ROP5_XFER_STRINGS, ROP5_TRANSFER_STRINGS]) {
    for (const row of Object.values(pool)) {
      const id = Buffer.alloc(4);
      id.writeUInt32LE(row.id);
      h.update(id);
      h.update(Buffer.from(row.text, 'utf8'));
      h.update(Buffer.from([0]));
    }
  }
  assert.equal(h.digest('hex'), POOL_SHA256);
});

test('pool spot checks: ASCII rows exact, regex rows are 2 chars', () => {
  assert.equal(S.MAGIC.text, 'CITYOFMIST1_SAVE_EXPORT_V1');
  assert.equal(S.FMT_UTC.text, "yyyy-MM-dd'T'HH:mm:ss'Z'");
  assert.equal(S.FMT_DISP.text, 'yyyy.MM.dd HH:mm');
  assert.equal(T.FMT_STAMP.text, 'yyyyMMdd-HHmmss');
  assert.equal(S.RX_NL.text.length, 2);
  assert.equal(S.RX_NL.text.charCodeAt(0), 92);
  assert.equal(S.RX_NL.text.charCodeAt(1), 110);
  assert.equal(S.RX_TAB.text.charCodeAt(1), 116);
  assert.equal(S.BACKSLASH.text, String.fromCharCode(92));
  assert.equal(T.MIME_ZIP.text, 'application/zip');
  assert.equal(T.G_PREFIX.text, 'cityofmist1-');
});

test('constants mirror the dex statics', () => {
  assert.equal(ROP5_XFER_MAGIC, S.MAGIC.text);
  assert.deepEqual([...ROP5_XFER_ROOTS], ['files', 'shared_prefs', 'databases']);
  assert.equal(ROP5_XFER_MANIFEST_NAME, 'manifest.txt');
  assert.equal(ROP5_XFER_DIAG_NAME, 'diagnostics/log.txt');
  assert.equal(ROP5_XFER_MAX_FILE, 0x4000000);
  assert.equal(ROP5_XFER_MAX_MANIFEST, 2097152);
  assert.equal(ROP5_XFER_MAX_TOTAL, 0x10000000);
  assert.equal(ROP5_XFER_MAX_COLLECT, 4096);
  assert.equal(ROP5_XFER_MAX_IMPORT, 4097);
  assert.equal(ROP5_XFER_MIN_LINES, 7);
  assert.equal(ROP5_XFER_MAX_LOG, 0x1000000);
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(`${ROP5_XFER_MAGIC}\na=1\nb=2\nc=3\nd=4\n`)), 'E_NOT_SAVE');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(`${ROP5_XFER_MAGIC}\na=1\nb=2\nc=3\nd=4\ne=5\n`)), 'E_BAD_TYPE');
  assert.deepEqual({ ...ROP5_XFER_SCHEMA }, { formatVersion: 1, saveSchemaMin: 1, saveSchemaMax: 1000, minReaderSchema: 1 });
  assert.equal(ROP5_XFER_GAME, 'cityofmist1');
  assert.equal(ROP5_XFER_UNDO_NAME, 'cityofmist1_last_pre_import.zip');
  assert.equal(ROP5_XFER_UNDO_TMP, 'cityofmist1_last_pre_import.zip.tmp');
  assert.equal(ROP5_XFER_LEGACY_UNDO, 'moderncity_last_pre_import.zip');
  assert.equal(ROP5_XFER_PORT_VERSION, 'v5');
  assert.deepEqual({ ...ROP5_XFER_CODES }, { save: 4701, log: 4702, report: 4703, import: 4704 });
  assert.deepEqual({ ...ROP5_XFER_MIME }, { save: 'application/zip', log: 'text/plain', report: 'application/zip' });
  assert.deepEqual([...ROP5_XFER_KINDS], ['save', 'log', 'report']);
  assert.equal(ROP5_SAVE_NS, 'roomofprey5.');
  assert.equal(ROP5_XFER_UNDO_KEY, 'roomofprey5.xfer.undo');
  assert.equal(ROP5_XFER_HOLD_KEY, 'roomofprey5.xfer.hold');
});

test('sha256 matches node crypto (vectors + 1MB random)', () => {
  assert.equal(shaHex(new Uint8Array(0)), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(shaHex(rop5TransferUtf8Bytes('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const big = randomBytes(1 << 20);
  assert.equal(shaHex(big), createHash('sha256').update(big).digest('hex'));
});

test('hex/crc32 vectors', () => {
  assert.equal(rop5TransferToHex(new Uint8Array([0, 1, 15, 16, 255])), '00010f10ff');
  assert.equal(rop5TransferCrc32(rop5TransferUtf8Bytes('123456789')), 0xcbf43926);
  assert.equal(rop5TransferCrc32(new Uint8Array(0)), 0);
});

test('base64 RFC vectors round-trip; bad input returns null', () => {
  const enc = rop5TransferB64Encode;
  const dec = (s) => rop5TransferUtf8Text(rop5TransferB64Decode(s));
  assert.equal(enc(rop5TransferUtf8Bytes('')), '');
  assert.equal(enc(rop5TransferUtf8Bytes('f')), 'Zg==');
  assert.equal(enc(rop5TransferUtf8Bytes('fo')), 'Zm8=');
  assert.equal(enc(rop5TransferUtf8Bytes('foo')), 'Zm9v');
  assert.equal(enc(rop5TransferUtf8Bytes('foob')), 'Zm9vYg==');
  assert.equal(enc(rop5TransferUtf8Bytes('fooba')), 'Zm9vYmE=');
  assert.equal(enc(rop5TransferUtf8Bytes('foobar')), 'Zm9vYmFy');
  assert.equal(dec('Zm9vYmFy'), 'foobar');
  assert.equal(rop5TransferB64Decode('a'), null);
  assert.equal(rop5TransferB64Decode('ab=c'), null);
  assert.equal(rop5TransferB64Decode('ab'), null);
  assert.equal(rop5TransferB64Decode('a==='), null);
});

test('base64url: url-safe alphabet, padding accepted, junk throws E_ENTRY', () => {
  assert.equal(rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('foo')), 'Zm9v');
  assert.equal(rop5TransferB64UrlEncode(new Uint8Array([251, 255])), '-_8');
  assert.equal(rop5TransferUtf8Text(rop5TransferB64UrlDecode('Zg==')), 'f');
  assert.equal(rop5TransferUtf8Text(rop5TransferB64UrlDecode('Zg')), 'f');
  throwsCode(() => rop5TransferB64UrlDecode('a'), 'E_ENTRY');
  throwsCode(() => rop5TransferB64UrlDecode('a==='), 'E_ENTRY');
  throwsCode(() => rop5TransferB64UrlDecode('ab=c'), 'E_ENTRY');
  throwsCode(() => rop5TransferB64UrlDecode('***'), 'E_ENTRY');
});

test('split keeps trailing empties like Java limit -1', () => {
  assert.deepEqual(rop5TransferSplitKeep('a/b/', '/'), ['a', 'b', '']);
  assert.deepEqual(rop5TransferSplitKeep('a/b', '/'), ['a', 'b']);
  assert.deepEqual(rop5TransferSplitKeep('/', '/'), ['', '']);
  assert.deepEqual(rop5TransferSplitKeep('', '/'), ['']);
  assert.deepEqual(rop5TransferSplitKeep('a\n', '\n'), ['a', '']);
  assert.deepEqual(rop5TransferSplitKeep('a\tb\tc\t', '\t'), ['a', 'b', 'c', '']);
});

test('deflate/inflate round-trip and zlib cross-check', async () => {
  const data = rop5TransferUtf8Bytes('pack-5 transfer lane. '.repeat(1000));
  const comp = await rop5TransferDeflateRaw(data);
  assert.deepEqual(Buffer.from(await rop5TransferInflateRaw(comp)), Buffer.from(data));
  assert.deepEqual(Buffer.from(inflateRawSync(comp)), Buffer.from(data));
  assert.deepEqual(Buffer.from(await rop5TransferInflateRaw(deflateRawSync(data))), Buffer.from(data));
  const big = randomBytes(1 << 20);
  const bigComp = await rop5TransferDeflateRaw(big);
  assert.deepEqual(Buffer.from(await rop5TransferInflateRaw(bigComp)), Buffer.from(big));
});

test('utf8 replacement matches new String(bytes, UTF_8)', () => {
  assert.equal(rop5TransferUtf8Text(new Uint8Array([0xff, 0xfe])), String.fromCharCode(0xfffd, 0xfffd));
  assert.equal(rop5TransferUtf8Text('x'), '');
});

test('validatePath accepts sane paths incl. 1024-char and non-ASCII', () => {
  assert.equal(rop5TransferValidatePath('files/a'), 'files/a');
  assert.equal(rop5TransferValidatePath('files/roomofprey5.sfa'), 'files/roomofprey5.sfa');
  assert.equal(rop5TransferValidatePath('files/' + String.fromCharCode(0xd55c)), 'files/' + String.fromCharCode(0xd55c));
  const edge = 'files/' + 'a'.repeat(1024 - 'files/'.length);
  assert.equal(edge.length, 1024);
  assert.equal(rop5TransferValidatePath(edge), edge);
});

test('validatePath rejects every dex leg with E_PATH', () => {
  const bad = [
    null, undefined, 42, '',
    'x'.repeat(1025),
    '/files/a',
    String.fromCharCode(92) + 'files',
    'files' + String.fromCharCode(92) + 'a',
    'files/a' + String.fromCharCode(0),
    'files//a',
    'files/./a',
    'files/../a',
    'files/a/',
    'files/a' + String.fromCharCode(1),
    'files/a' + String.fromCharCode(0x7f),
    'files/a' + String.fromCharCode(0x9f),
    '..',
    '.',
  ];
  for (const p of bad) throwsCode(() => rop5TransferValidatePath(p), 'E_PATH');
  // 0x9f-adjacent: 0xa0 is NOT ISO control (passes the char leg).
  assert.equal(rop5TransferValidatePath('files/a' + String.fromCharCode(0xa0)), 'files/a' + String.fromCharCode(0xa0));
});

test('allowlist: city1 has no game root and no guest-save gate', () => {
  assert.equal(rop5TransferIsAllowedPayload('diagnostics/log.txt'), true);
  assert.equal(rop5TransferIsAllowedPayload('files/roomofprey5.sfa'), true);
  assert.equal(rop5TransferIsAllowedPayload('shared_prefs/x.xml'), true);
  assert.equal(rop5TransferIsAllowedPayload('databases/x.db'), true);
  assert.equal(rop5TransferIsAllowedPayload('game/a'), false);
  assert.equal(rop5TransferIsAllowedPayload('manifest.txt'), false);
  assert.equal(rop5TransferIsAllowedPayload('files'), false);
  assert.equal(rop5TransferIsAllowedPayload(''), false);
  assert.equal(rop5TransferIsAllowedPayload(null), false);
});

test('isSha256: 64 lowercase hex only', () => {
  assert.equal(rop5TransferIsSha256('a'.repeat(64)), true);
  assert.equal(rop5TransferIsSha256('0123456789abcdef'.repeat(4)), true);
  assert.equal(rop5TransferIsSha256('a'.repeat(63)), false);
  assert.equal(rop5TransferIsSha256('a'.repeat(65)), false);
  assert.equal(rop5TransferIsSha256('A'.repeat(64)), false);
  assert.equal(rop5TransferIsSha256('g'.repeat(64)), false);
  assert.equal(rop5TransferIsSha256(''), false);
  assert.equal(rop5TransferIsSha256(null), false);
});

test('trimCr strips exactly one CR', () => {
  assert.equal(rop5TransferTrimCr('a\r'), 'a');
  assert.equal(rop5TransferTrimCr('a'), 'a');
  assert.equal(rop5TransferTrimCr('a\r\r'), 'a\r');
  assert.equal(rop5TransferTrimCr(''), '');
});

test('metadataInteger: fallback, plus/minus, strict digits', () => {
  assert.equal(rop5TransferMetadataInteger(new Map(), 'k', 7), 7);
  assert.equal(rop5TransferMetadataInteger(new Map([['k', '3']]), 'k', 7), 3);
  assert.equal(rop5TransferMetadataInteger({ k: '+3' }, 'k', 7), 3);
  assert.equal(rop5TransferMetadataInteger({ k: '-2' }, 'k', 7), -2);
  for (const v of [' 3', '3 ', '3a', '', '0x10', '9999999999', '-9999999999']) {
    throwsCode(() => rop5TransferMetadataInteger({ k: v }, 'k', 7), 'E_LIST_NUM');
  }
});

test('parseLong/parseInt: strict digits plus 64/32-bit range', () => {
  assert.equal(rop5TransferParseLong('0'), 0);
  assert.equal(rop5TransferParseLong('-5'), -5);
  assert.equal(rop5TransferParseLong('+1'), 1);
  assert.equal(rop5TransferParseLong(String(Number.MAX_SAFE_INTEGER)), Number.MAX_SAFE_INTEGER);
  for (const v of ['', ' 1', '1 ', '++1', '1a', '9223372036854775807', '9007199254740992']) {
    assert.throws(() => rop5TransferParseLong(v));
  }
  assert.equal(rop5TransferParseInt('2147483647'), 2147483647);
  assert.equal(rop5TransferParseInt('+7'), 7);
  for (const v of ['2147483648', '-2147483649', 'x']) assert.throws(() => rop5TransferParseInt(v));
});

test('buildManifest lays out the head and entry lines in order', () => {
  const e = entryOf('files/b', 'B!');
  const text = rop5TransferBuildManifest([e], { archiveType: 'save', createdUtc: 'CUTC', gameVersion: 'gv' });
  const head = 'CITYOFMIST1_SAVE_EXPORT_V1\ngame=cityofmist1\nformatVersion=1\nsaveSchema=1\n'
    + 'minReaderSchema=1\nportVersion=v5\ngameVersion=gv\narchiveType=save\ncreatedUtc=CUTC\nfileCount=1\n';
  assert.ok(text.startsWith(head), text.slice(0, 200));
  const b64 = rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('files/b'));
  assert.ok(text.endsWith(`entry=${b64}\t2\t${e.sha256}\n`), text.slice(-120));
});

test('parseManifest round-trips the builder output', () => {
  const list = [entryOf('files/a', 'A'), entryOf('shared_prefs/p', 'P')];
  const text = rop5TransferBuildManifest(list, { archiveType: 'report', createdUtc: 'U', gameVersion: 'g' });
  const m = rop5TransferParseManifest(rop5TransferUtf8Bytes(text));
  assert.equal(m.archiveType, 'report');
  assert.equal(m.createdUtc, 'U');
  assert.equal(m.fileCount, 2);
  assert.equal(m.entries.size, 2);
  assert.equal(m.entries.get('files/a').size, 1);
  assert.equal(m.entries.get('shared_prefs/p').sha256, list[1].sha256);
});

test('parseManifest: short/magic failures report E_NOT_SAVE', () => {
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes('short\n')), 'E_NOT_SAVE');
  const badMagic = manifestText({ meta: BASE_META, entries: [] }).replace('CITYOFMIST1_SAVE_EXPORT_V1', 'CITYOFMIST2_SAVE_EXPORT_V1');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(badMagic)), 'E_NOT_SAVE');
});

test('parseManifest tolerates CRLF, blanks, unknown keys, foreign game', () => {
  const e = entryOf('files/a', 'A');
  let text = manifestText({
    meta: { ...BASE_META, fileCount: '1', extraKey: 'ignored', game: 'cityofmist9' },
    entries: [entryLine('files/a', e.size, e.sha256)],
  });
  text = text.replace(/\n/g, '\r\n') + '\n\n';
  const m = rop5TransferParseManifest(rop5TransferUtf8Bytes(text));
  assert.equal(m.fileCount, 1);
  assert.equal(m.entries.get('files/a').sha256, e.sha256);
  const minimal = manifestText({ meta: { archiveType: 'save', fileCount: '0', createdUtc: 'u', pad1: 'x', pad2: 'y' }, entries: [] });
  assert.equal(rop5TransferParseManifest(rop5TransferUtf8Bytes(minimal)).fileCount, 0);
});

test('parseManifest entry legs: b64/path/gate/dup/size/sha/fields', () => {
  const e = entryOf('files/a', 'A');
  const good = entryLine('files/a', e.size, e.sha256);
  const parse = (entries, meta = { ...BASE_META, fileCount: String(entries.length) }) => () => rop5TransferParseManifest(
    rop5TransferUtf8Bytes(manifestText({ meta, entries })),
  );
  throwsCode(parse(['entry=!!!\t1\t' + 'a'.repeat(64)]), 'E_ENTRY');
  const badPath = rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('../x'));
  throwsCode(parse([`entry=${badPath}\t1\t${'a'.repeat(64)}`]), 'E_PATH');
  const disallowed = rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('game/x'));
  throwsCode(parse([`entry=${disallowed}\t1\t${'a'.repeat(64)}`]), 'E_ENTRY');
  throwsCode(parse([good, good], { ...BASE_META, fileCount: '2' }), 'E_ENTRY');
  throwsCode(parse([entryLine('files/a', -1, e.sha256)]), 'E_ENTRY');
  throwsCode(parse([entryLine('files/a', ROP5_XFER_MAX_FILE + 1, e.sha256)]), 'E_ENTRY');
  throwsCode(parse([entryLine('files/a', 'x', e.sha256)]), 'E_ENTRY');
  throwsCode(parse([entryLine('files/a', e.size, 'A'.repeat(64))]), 'E_ENTRY');
  throwsCode(parse(['entry=' + rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('files/a')) + '\t1']), 'E_ENTRY');
  throwsCode(parse([good + '\t']), 'E_ENTRY');
});

test('parseManifest metadata legs: shape and dup keys', () => {
  const e = entryOf('files/a', 'A');
  const good = entryLine('files/a', e.size, e.sha256);
  const meta = { ...BASE_META, fileCount: '1' };
  const withLine = (line) => manifestText({ meta, entries: [good] }).replace('\nfileCount=1\n', `\nfileCount=1\n${line}\n`);
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(withLine('nokey'))), 'E_ENTRY');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(withLine('=v'))), 'E_ENTRY');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(withLine('game=dup'))), 'E_ENTRY');
});

test('parseManifest schemas: exact version, newer quirks', () => {
  const meta = (patch) => manifestText({ meta: { ...BASE_META, fileCount: '0', ...patch }, entries: [] });
  const parse = (patch) => () => rop5TransferParseManifest(rop5TransferUtf8Bytes(meta(patch)));
  throwsCode(parse({ formatVersion: '2' }), 'E_VERSION');
  throwsCode(parse({ formatVersion: 'x' }), 'E_LIST_NUM');
  throwsCode(parse({ saveSchema: '0' }), 'E_NEWER');
  throwsCode(parse({ saveSchema: '1001' }), 'E_NEWER');
  throwsCode(parse({ minReaderSchema: '0' }), 'E_NEWER');
  throwsCode(parse({ minReaderSchema: '2' }), 'E_NEWER');
});

test('parseManifest tail: type/count/clock legs', () => {
  const e = entryOf('files/a', 'A');
  const good = entryLine('files/a', e.size, e.sha256);
  const meta = { ...BASE_META, fileCount: '1' };
  const noType = { ...meta };
  delete noType.archiveType;
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: noType, entries: [good] }))), 'E_BAD_TYPE');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, archiveType: 'x' }, entries: [good] }))), 'E_BAD_TYPE');
  const noCount = { ...meta };
  delete noCount.fileCount;
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: noCount, entries: [good] }))), 'E_LIST_INFO');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, fileCount: 'x' }, entries: [good] }))), 'E_LIST_INFO');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, fileCount: '2' }, entries: [good] }))), 'E_LIST');
  const noClock = { ...meta };
  delete noClock.createdUtc;
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: noClock, entries: [good] }))), 'E_LIST');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, createdUtc: 'u'.repeat(65) }, entries: [good] }))), 'E_LIST');
  const garbageClock = rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, createdUtc: 'not-a-date' }, entries: [good] })));
  assert.equal(garbageClock.createdUtc, 'not-a-date');
  const report = rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, archiveType: 'report' }, entries: [good] })));
  assert.equal(report.archiveType, 'report');
});

test('parseManifest rejects 4097 entries with E_LIST', () => {
  const entries = [];
  for (let i = 0; i < 4097; i += 1) entries.push(entryLine(`files/f${i}`, 1, 'a'.repeat(64)));
  const meta = { ...BASE_META, fileCount: '4097' };
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta, entries }))), 'E_LIST');
});

test('clocks: UTC instant, KST filename stamp', () => {
  const at = new Date(Date.UTC(2026, 9, 12, 0, 0, 0));
  assert.equal(rop5TransferUtcNow(at), '2026-10-12T00:00:00Z');
  assert.equal(rop5TransferTimestamp(at), '20261012-090000');
  assert.equal(rop5TransferSuggestedName('save', 'TS'), 'cityofmist1-save-TS.zip');
  assert.equal(rop5TransferSuggestedName('log', 'TS'), 'cityofmist1-log-TS.txt');
  assert.equal(rop5TransferSuggestedName('report', 'TS'), 'cityofmist1-report-TS.zip');
});

test('displayTime formats strict UTC, echoes anything else', () => {
  assert.equal(rop5TransferDisplayTime('2026-10-12T00:00:00Z'), '2026.10.12 09:00');
  assert.equal(rop5TransferDisplayTime('garbage'), 'garbage');
  assert.equal(rop5TransferDisplayTime('2026-13-12T00:00:00Z'), '2026-13-12T00:00:00Z');
  assert.equal(rop5TransferDisplayTime('2026-10-12T25:00:00Z'), '2026-10-12T25:00:00Z');
  assert.equal(rop5TransferDisplayTime(null), null);
});

test('humanBytes legs and summary shape', () => {
  assert.equal(rop5TransferHumanBytes(0), '0 B');
  assert.equal(rop5TransferHumanBytes(1023), '1023 B');
  assert.equal(rop5TransferHumanBytes(1024), '1.0 KB');
  assert.equal(rop5TransferHumanBytes(1536), '1.5 KB');
  assert.equal(rop5TransferHumanBytes(1048576), '1.0 MB');
  assert.equal(rop5TransferHumanBytes(-5), '-5 B');
  const s = rop5TransferSummary('2026-10-12T00:00:00Z', 104);
  assert.ok(s.startsWith(S.SUM_TIME.text));
  assert.ok(s.includes('2026.10.12 09:00'));
  assert.ok(s.includes(S.SUM_BYTES.text));
  assert.ok(s.endsWith('104 B'));
});

test('comparePath follows UTF-16 code-unit order', () => {
  assert.equal(rop5TransferComparePath('a', 'a'), 0);
  assert.ok(rop5TransferComparePath('a', 'b') < 0);
  assert.ok(rop5TransferComparePath('b', 'a') > 0);
  assert.ok(rop5TransferComparePath('a', 'aa') < 0);
  assert.ok(rop5TransferComparePath('Z', 'a') < 0);
  assert.ok(rop5TransferComparePath('databases/x', 'files/a') < 0);
});

test('zip write/read round-trip: order, mtime 0, EFS bit', async () => {
  const nonAscii = 'files/' + String.fromCharCode(0xd55c);
  const bytes = await rop5TransferZipWrite([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('M') },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
    { name: nonAscii, bytes: new Uint8Array(0) },
  ]);
  const list = rop5TransferZipList(bytes);
  assert.deepEqual(list.map((e) => e.name), ['manifest.txt', 'files/a', nonAscii]);
  assert.deepEqual(list.map((e) => e.method), [8, 8, 8]);
  assert.equal(rop5TransferUtf8Text(await rop5TransferZipReadEntry(bytes, list[1], {})), 'A');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(dv.getUint16(10, true), 0);
  assert.equal(dv.getUint16(12, true), 0);
  assert.equal(dv.getUint16(6, true) & 0x0800, 0);
  const secondOff = 30 + 'manifest.txt'.length + list[0].compSize;
  assert.equal(dv.getUint32(secondOff, true), 0x04034b50);
  const thirdOff = secondOff + 30 + 'files/a'.length + list[1].compSize;
  assert.equal(dv.getUint16(thirdOff + 6, true) & 0x0800, 0x0800);
});

test('zip deflate output is real deflate (node zlib reads it)', async () => {
  const manifest = rop5TransferUtf8Bytes('manifest-body');
  const bytes = await rop5TransferZipWrite([{ name: 'manifest.txt', bytes: manifest }]);
  const [entry] = rop5TransferZipList(bytes);
  assert.deepEqual(Buffer.from(inflateRawSync(entry.data)), Buffer.from(manifest));
});

test('zip reads method-0 stored entries', async () => {
  const bytes = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('M') },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('AA') },
  ]);
  const list = rop5TransferZipList(bytes);
  assert.deepEqual(list.map((e) => e.method), [0, 0]);
  assert.equal(rop5TransferUtf8Text(await rop5TransferZipReadEntry(bytes, list[1], {})), 'AA');
});

test('zip refusals: structural breaks refuse by name', async () => {
  const good = await rop5TransferZipWrite([{ name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('M') }]);
  throwsCode(() => rop5TransferZipList(new Uint8Array(30).fill(7)), 'rop5-xfer-bad-zip');
  throwsCode(() => rop5TransferZipList(new Uint8Array(10)), 'rop5-xfer-bad-zip');
  throwsCode(() => rop5TransferZipList(good.subarray(0, good.length - 30)), 'rop5-xfer-bad-zip');
  const centralOff = new DataView(good.buffer).getUint32(good.length - 6, true);
  const flip = (off, v) => {
    const c = good.slice();
    new DataView(c.buffer).setUint16(centralOff + off, v, true);
    return c;
  };
  throwsCode(() => rop5TransferZipList(flip(8, 0x0001)), 'rop5-xfer-bad-zip');
  throwsCode(() => rop5TransferZipList(flip(10, 12)), 'rop5-xfer-bad-zip');
  // CRC flip (central) -> bad entry.
  const badCrc = good.slice();
  new DataView(badCrc.buffer).setUint32(centralOff + 16, rop5TransferCrc32(rop5TransferUtf8Bytes('M')) ^ 0xff, true);
  const [entry2] = rop5TransferZipList(badCrc);
  await throwsCodeAsync(() => rop5TransferZipReadEntry(badCrc, entry2, {}), 'rop5-xfer-bad-entry');
  // Bad comp bytes (crc/size of the real data, garbage payload) -> inflate refusal.
  const garbage = storedZip([{ name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('M') }]);
  const patched = garbage.slice();
  const gcOff = new DataView(patched.buffer).getUint32(patched.length - 6, true);
  new DataView(patched.buffer).setUint16(gcOff + 10, 8, true);
  const [gentry] = rop5TransferZipList(patched);
  await throwsCodeAsync(() => rop5TransferZipReadEntry(patched, gentry, {}), 'rop5-xfer-bad-entry');
});

test('zip accepts device-shaped bit-3 data-descriptor entries', async () => {
  // The device writer never presets sizes (putBytes @0x44b48, writeSave
  // payload loop @0x44e0e), so every genuine device export carries bit 3;
  // the device reader (ZipInputStream @0x4399c) accepts it. Central
  // crc/sizes are authoritative.
  const e = entryOf('files/a', 'device-bytes');
  const man = manifestText({
    meta: { ...BASE_META, fileCount: '1' },
    entries: [entryLine('files/a', e.size, e.sha256)],
  });
  const bytes = javaDescriptorZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('device-bytes') },
  ]);
  const list = rop5TransferZipList(bytes);
  assert.deepEqual(list.map((x) => x.name), ['manifest.txt', 'files/a']);
  assert.equal(rop5TransferUtf8Text(await rop5TransferZipReadEntry(bytes, list[1], {})), 'device-bytes');
  const v = await rop5TransferReadAndValidate(bytes, {});
  assert.equal(v.fileCount, 1);
  assert.equal(rop5TransferUtf8Text(v.files.get('files/a')), 'device-bytes');
});

test('zip codec overrides round-trip through node zlib', async () => {
  const data = rop5TransferUtf8Bytes('override me '.repeat(50));
  const bytes = await rop5TransferZipWrite([{ name: 'manifest.txt', bytes: data }], {
    deflateRaw: async (b) => deflateRawSync(b),
  });
  const [entry] = rop5TransferZipList(bytes);
  assert.deepEqual(
    Buffer.from(await rop5TransferZipReadEntry(bytes, entry, { inflateRaw: async (b) => inflateRawSync(b) })),
    Buffer.from(data),
  );
});

test('map/slot stores and undo presence', () => {
  const store = rop5TransferMapStore();
  assert.deepEqual(store.list(), []);
  assert.equal(store.read('a'), null);
  store.write('a', new Uint8Array([1]));
  assert.deepEqual(store.list(), ['a']);
  const snap = store.snapshot();
  store.write('b', new Uint8Array([2]));
  store.restore(snap);
  assert.deepEqual(store.list(), ['a']);
  store.remove('a');
  assert.deepEqual(store.list(), []);
  const slot = rop5TransferSlotStore();
  assert.equal(rop5TransferHasUndo(slot), false);
  slot.write(new Uint8Array([9]));
  assert.equal(rop5TransferHasUndo(slot), true);
  slot.clear();
  assert.equal(rop5TransferHasUndo(slot), false);
});

test('collect merges roots in ROOTS order, then sorts by path', () => {
  const stores = rop5TransferRootStores();
  stores.files.write('b', 'FB');
  stores.databases.write('a', 'DA');
  stores.shared_prefs.write('c', 'PC');
  const out = rop5TransferCollectAll(stores);
  assert.deepEqual(out.map((e) => e.path), ['databases/a', 'files/b', 'shared_prefs/c']);
  assert.equal(out[0].size, 2);
  assert.equal(out[0].sha256, shaHex(rop5TransferUtf8Bytes('DA')));
});

test('collect caps share the single E_DATA_BIG message', () => {
  const many = rop5TransferMapStore();
  for (let i = 0; i < 4097; i += 1) many.write(`f${i}`, 'x');
  throwsCode(() => rop5TransferCollectRoot(many, 'files'), 'E_DATA_BIG');
  const big = rop5TransferMapStore();
  big.write('big', new Uint8Array(ROP5_XFER_MAX_FILE + 1));
  throwsCode(() => rop5TransferCollectRoot(big, 'files'), 'E_DATA_BIG');
  const tot = rop5TransferMapStore();
  for (let i = 0; i < 5; i += 1) tot.write(`t${i}`, new Uint8Array(60 << 20));
  throwsCode(() => rop5TransferCollectRoot(tot, 'files'), 'E_DATA_BIG');
});

test('writeSave: kinds, diag-last order, count/total caps', async () => {
  const list = [entryOf('files/b', 'B'), entryOf('files/a', 'A')];
  const save = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  assert.equal(save.fileCount, 2);
  assert.equal(save.totalBytes, 2);
  assert.deepEqual(rop5TransferZipList(save.bytes).map((e) => e.name), ['manifest.txt', 'files/b', 'files/a']);
  const report = await rop5TransferWriteSave(list, { archiveType: 'report', createdUtc: 'U', gameVersion: 'g', diagnostics: 'D' });
  assert.deepEqual(
    rop5TransferZipList(report.bytes).map((e) => e.name),
    ['manifest.txt', 'files/b', 'files/a', 'diagnostics/log.txt'],
  );
  await throwsCodeAsync(() => rop5TransferWriteSave(list, {
    archiveType: 'report', createdUtc: 'U', gameVersion: 'g', diagnostics: 'x'.repeat(ROP5_XFER_MAX_FILE + 1),
  }), 'E_DIAG_BIG');
  const crowd = [];
  for (let i = 0; i < 4097; i += 1) crowd.push(entryOf(`files/f${i}`, 'x'));
  await throwsCodeAsync(() => rop5TransferWriteSave(crowd, { archiveType: 'save', createdUtc: 'U' }), 'E_EXPORT_COUNT');
  const fat = [{ path: 'files/a', bytes: new Uint8Array([1]), size: ROP5_XFER_MAX_TOTAL + 1, sha256: 'a'.repeat(64) }];
  await throwsCodeAsync(() => rop5TransferWriteSave(fat, { archiveType: 'save', createdUtc: 'U' }), 'E_DATA_BIG');
});

test('appendError keeps the FIRST error (device append @0x43fa8)', () => {
  const a = new Error('a');
  const b = new Error('b');
  assert.equal(rop5TransferAppendError(null, b), b);
  assert.equal(rop5TransferAppendError(a, b), a);
  assert.deepEqual(a.suppressed, [b]);
});

test('readAndValidate round-trips an export', async () => {
  const list = [entryOf('files/b', 'B'), entryOf('databases/d', 'DD')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const v = await rop5TransferReadAndValidate(saved.bytes, {});
  assert.equal(v.archiveType, 'save');
  assert.equal(v.createdUtc, 'U');
  assert.equal(v.fileCount, 2);
  assert.equal(v.totalBytes, 3);
  assert.equal(rop5TransferUtf8Text(v.files.get('databases/d')), 'DD');
});

test('readAndValidate: dup/dir names report E_PATH', async () => {
  const e = entryOf('files/a', 'A');
  const man = manifestText({
    meta: { ...BASE_META, fileCount: '1' },
    entries: [entryLine('files/a', e.size, e.sha256)],
  });
  const dup = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(dup, {}), 'E_PATH');
  const dir = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'files/sub/', bytes: new Uint8Array(0) },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(dir, {}), 'E_PATH');
});

test('readAndValidate: 4098 entries report E_TOO_MANY', async () => {
  const parts = [{ name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('manifest') }];
  for (let i = 0; i < 4097; i += 1) parts.push({ name: `files/f${i}`, bytes: new Uint8Array([i & 255]) });
  const zip = storedZip(parts);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(zip, {}), 'E_TOO_MANY');
});

test('readAndValidate: manifest size boundary and not-totalled proof', async () => {
  const edge = storedZip([{ name: 'manifest.txt', bytes: new Uint8Array(ROP5_XFER_MAX_MANIFEST) }]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(edge, {}), 'E_NOT_SAVE');
  const big = storedZip([{ name: 'manifest.txt', bytes: new Uint8Array(ROP5_XFER_MAX_MANIFEST + 1) }]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(big, {}), 'E_MANIFEST_BIG');
  // 256 MiB of payloads + a 2 MiB manifest passes: the manifest is not totalled.
  const payloads = [];
  for (let i = 0; i < 4; i += 1) payloads.push(entryOf(`files/p${i}`, new Uint8Array(64 << 20)));
  const man = rop5TransferBuildManifest(payloads, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const manPad = rop5TransferUtf8Bytes(man + '\n'.repeat(ROP5_XFER_MAX_MANIFEST - rop5TransferUtf8Bytes(man).length));
  assert.equal(manPad.length, ROP5_XFER_MAX_MANIFEST);
  const zip = storedZip([
    { name: 'manifest.txt', bytes: manPad },
    ...payloads.map((p) => ({ name: p.path, bytes: p.bytes })),
  ]);
  const v = await rop5TransferReadAndValidate(zip, {});
  assert.equal(v.fileCount, 4);
  assert.equal(v.totalBytes, 256 << 20);
});

test('readAndValidate: gate and cap legs', async () => {
  const e = entryOf('files/a', 'A');
  const man = manifestText({
    meta: { ...BASE_META, fileCount: '1' },
    entries: [entryLine('game/x', 1, e.sha256)],
  });
  const disallowed = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'game/x', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(disallowed, {}), 'E_UNREADABLE');
  const bigBytes = new Uint8Array(ROP5_XFER_MAX_FILE + 1);
  const bigMan = rop5TransferBuildManifest([entryOf('files/big', bigBytes)], { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const big = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(bigMan) },
    { name: 'files/big', bytes: bigBytes },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(big, {}), 'E_FILE_BIG');
  const tots = [];
  for (let i = 0; i < 4; i += 1) tots.push(entryOf(`files/t${i}`, new Uint8Array(64 << 20)));
  tots.push(entryOf('files/last', new Uint8Array([7])));
  const totMan = rop5TransferBuildManifest(tots, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const tot = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(totMan) },
    ...tots.map((p) => ({ name: p.path, bytes: p.bytes })),
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(tot, {}), 'E_FILE_BIG');
});

test('readAndValidate: inflate caps abort mid-stream, not after full inflate', async () => {
  // Device pump @0x43ada-@0x43b26 aborts with E_FILE_BIG the moment the
  // streamed per-file total crosses the cap, before any size/sha check.
  // A lying central `size` (small) must therefore still report E_FILE_BIG,
  // never the size-mismatch bad-entry a post-inflate check would give.
  const zeros = new Uint8Array(ROP5_XFER_MAX_FILE + (1 << 20));
  // The manifest sha is a dummy: the cap must fire before any cross-check.
  const man = manifestText({
    meta: { ...BASE_META, fileCount: '1' },
    entries: [entryLine('files/big', 3, 'a'.repeat(64))],
  });
  const lying = javaDescriptorZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'files/big', bytes: zeros },
  ]);
  const dv = new DataView(lying.buffer, lying.byteOffset, lying.byteLength);
  const centralOff = dv.getUint32(lying.length - 6, true);
  // Second central entry (files/big): shrink its declared size to 3.
  const firstNameLen = dv.getUint16(centralOff + 28, true);
  const second = centralOff + 46 + firstNameLen;
  dv.setUint32(second + 24, 3, true);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(lying, {}), 'E_FILE_BIG');
  // The default inflate refuses past its byte budget instead of
  // materializing the whole output first.
  const comp = deflateRawSync(new Uint8Array(8 << 20));
  await throwsCodeAsync(
    () => rop5TransferInflateRaw(comp, { maxBytes: 1 << 20, capCode: 'E_FILE_BIG' }),
    'E_FILE_BIG',
  );
  const under = await rop5TransferInflateRaw(comp, { maxBytes: 8 << 20, capCode: 'E_FILE_BIG' });
  assert.equal(under.length, 8 << 20);
});

test('readAndValidate: manifest cross-check legs', async () => {
  const e = entryOf('files/a', 'A');
  const man = (entries, fileCount) => manifestText({
    meta: { ...BASE_META, fileCount: String(fileCount) },
    entries,
  });
  const good = entryLine('files/a', e.size, e.sha256);
  const noMan = storedZip([{ name: 'files/a', bytes: rop5TransferUtf8Bytes('A') }]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(noMan, {}), 'E_NO_MANIFEST');
  const extra = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man([good], 1)) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
    { name: 'files/b', bytes: rop5TransferUtf8Bytes('B') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(extra, {}), 'E_LIST');
  const swapped = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man([good], 1)) },
    { name: 'files/b', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(swapped, {}), 'E_CORRUPT');
  const wrongSize = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man([entryLine('files/a', 9, e.sha256)], 1)) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(wrongSize, {}), 'E_CORRUPT');
  const wrongSha = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man([entryLine('files/a', 1, 'b'.repeat(64))], 1)) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(wrongSha, {}), 'E_CORRUPT');
});

test('stage: transfer errors as-is, foreign errors wrap E_STAGE_WRAP', async () => {
  await throwsCodeAsync(() => rop5TransferStage(new Uint8Array(10), {}), 'rop5-xfer-bad-zip');
  const boom = () => { throw new TypeError('nope'); };
  const err = await throwsCodeAsync(() => rop5TransferStage(new Uint8Array(10), { inflateRaw: boom }), 'rop5-xfer-bad-zip');
  assert.ok(!('cause' in err) || err.cause === undefined);
  const foreignBytes = new Proxy(new Uint8Array(64), {
    get() { throw new TypeError('foreign'); },
  });
  const foreign = await throwsCodeAsync(() => rop5TransferStage(foreignBytes, {}), 'E_STAGE_WRAP');
  assert.ok(foreign.cause instanceof TypeError);
});

test('stage model: summary and close semantics', async () => {
  const list = [entryOf('files/a', 'A')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: '2026-10-12T00:00:00Z', gameVersion: 'g' });
  const validated = await rop5TransferReadAndValidate(saved.bytes, {});
  const direct = rop5TransferStageModel(validated);
  assert.equal(direct.archiveType, 'save');
  const staged = await rop5TransferStage(saved.bytes, {});
  assert.equal(staged.fileCount, 1);
  assert.ok(staged.summary().includes('2026.10.12 09:00'));
  assert.equal(staged.closed, false);
  staged.close();
  assert.equal(staged.closed, true);
  assert.equal(staged.files.size, 0);
  staged.close();
});

test('stageUndo: empty slot reports E_NO_UNDO', async () => {
  await throwsCodeAsync(() => rop5TransferStageUndo(rop5TransferSlotStore(null), {}), 'E_NO_UNDO');
  const list = [entryOf('files/a', 'A')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const staged = await rop5TransferStageUndo(rop5TransferSlotStore(saved.bytes), {});
  assert.equal(staged.fileCount, 1);
});

test('apply: null/closed stage throws E_RESELECT (shared site @0x448c0)', async () => {
  const stores = rop5TransferRootStores();
  const slot = rop5TransferSlotStore();
  const n = await throwsCodeAsync(() => rop5TransferApply(null, stores, slot, {}), 'E_RESELECT');
  assert.equal(n.message, S.E_RESELECT.text);
  const list = [entryOf('files/a', 'A')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const staged = await rop5TransferStage(saved.bytes, {});
  staged.close();
  await throwsCodeAsync(() => rop5TransferApply(staged, stores, slot, {}), 'E_RESELECT');
});

test('apply: backup-first, wholesale replace, diag dropped', async () => {
  const stores = rop5TransferRootStores();
  stores.files.write('roomofprey5.sfa', rop5TransferUtf8Bytes('OLD'));
  stores.files.write('roomofprey5.stale', rop5TransferUtf8Bytes('STALE'));
  const slot = rop5TransferSlotStore();
  const list = [entryOf('files/roomofprey5.sfa', 'NEW'), entryOf('shared_prefs/p', 'P')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const staged = await rop5TransferStage(saved.bytes, {});
  const r = await rop5TransferApply(staged, stores, slot, { createdUtc: 'B', gameVersion: 'g' });
  assert.deepEqual(r.applied.sort(), ['files/roomofprey5.sfa', 'shared_prefs/p']);
  assert.equal(r.droppedDiag, false);
  assert.equal(rop5TransferUtf8Text(stores.files.read('roomofprey5.sfa')), 'NEW');
  assert.equal(stores.files.read('roomofprey5.stale'), null);
  const backup = await rop5TransferReadAndValidate(slot.read(), {});
  assert.equal(backup.fileCount, 2);
  assert.equal(rop5TransferUtf8Text(backup.files.get('files/roomofprey5.sfa')), 'OLD');
  const withDiag = await rop5TransferWriteSave([entryOf('files/a', 'A')], {
    archiveType: 'report', createdUtc: 'U', gameVersion: 'g', diagnostics: 'D',
  });
  const staged2 = await rop5TransferStage(withDiag.bytes, {});
  const r2 = await rop5TransferApply(staged2, stores, slot, { createdUtc: 'B2', gameVersion: 'g' });
  assert.equal(r2.droppedDiag, true);
  assert.deepEqual(stores.databases.list(), []);
});

test('apply rolls back the window and keeps the FIRST rollback error', async () => {
  const boom = new Error('boom');
  const rb1 = new Error('rb1');
  const rb2 = new Error('rb2');
  const throwing = (writeErr, restoreErr) => {
    const inner = rop5TransferMapStore();
    return {
      list: () => inner.list(),
      read: (r) => inner.read(r),
      write: () => { throw writeErr; },
      remove: (r) => inner.remove(r),
      clear: () => inner.clear(),
      snapshot: () => inner.snapshot(),
      restore: () => { throw restoreErr; },
    };
  };
  // Fail during shared_prefs replace: files restaged, shared_prefs moved-only.
  const stores = { files: rop5TransferMapStore(), shared_prefs: throwing(boom, rb2), databases: rop5TransferMapStore() };
  stores.files.write('k', rop5TransferUtf8Bytes('LIVE'));
  stores.files.restore = () => { throw rb1; };
  const list = [entryOf('files/k', 'STAGED'), entryOf('shared_prefs/p', 'P')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const staged = await rop5TransferStage(saved.bytes, {});
  const err = await throwsCodeAsync(() => rop5TransferApply(staged, stores, rop5TransferSlotStore(), {}), 'E_APPLY_WRAP');
  assert.equal(err.cause, boom);
  assert.equal(boom.suppressed.length, 1);
  const first = boom.suppressed[0];
  assert.equal(first, rb1);
  assert.equal(rb1.suppressed[0].code, 'E_ROLLBACK_RESTORE');
  assert.equal(rb1.suppressed[0].cause, rb2);
  // A transfer error trigger rethrows as-is (the IOException leg).
  const tTrigger = rop5TransferError('E_DATA_BIG');
  const inner2 = rop5TransferMapStore();
  const stores2 = {
    files: {
      list: () => inner2.list(),
      read: (r) => inner2.read(r),
      write: () => { throw tTrigger; },
      remove: (r) => inner2.remove(r),
      clear: () => inner2.clear(),
      snapshot: () => inner2.snapshot(),
      restore: (s) => inner2.restore(s),
    },
    shared_prefs: rop5TransferMapStore(),
    databases: rop5TransferMapStore(),
  };
  const staged2 = await rop5TransferStage(saved.bytes, {});
  await throwsCodeAsync(() => rop5TransferApply(staged2, stores2, rop5TransferSlotStore(), {}), 'E_DATA_BIG');
});

test('backup propagates collect errors untouched; slot-write failure wraps E_BACKUP', async () => {
  const stores = rop5TransferRootStores();
  stores.files.write('big', new Uint8Array(ROP5_XFER_MAX_FILE + 1));
  const slot = rop5TransferSlotStore(new Uint8Array([1]));
  await throwsCodeAsync(() => rop5TransferWriteBackup(stores, slot, {}), 'E_DATA_BIG');
  assert.deepEqual(slot.read(), new Uint8Array([1]));
  const ok = rop5TransferRootStores();
  ok.files.write('a', 'A');
  const badSlot = { read: () => null, write: () => { throw new Error('quota'); }, clear: () => {} };
  await throwsCodeAsync(() => rop5TransferWriteBackup(ok, badSlot, {}), 'E_BACKUP');
});

test('fail message/dialog mirror failOnUi', () => {
  assert.equal(rop5TransferFailMessage(new Error('plain')), 'plain');
  const n = rop5TransferError('rop5-xfer-no-message', { message: null });
  assert.equal(rop5TransferFailMessage(n), 'PackError: null');
  assert.equal(rop5TransferFailMessage(new Error('   ')), 'Error:    ');
  const d = rop5TransferFailDialog('OP', new Error('m'), true);
  assert.equal(d.title, T.R_FAIL_TITLE.text);
  assert.equal(d.message, `OP${T.NL2.text}m`);
  assert.equal(d.restart, true);
  assert.equal(rop5TransferFailDialog('OP', n, false).restart, false);
});

test('lane mapping: keys round-trip, own and foreign keys excluded', () => {
  assert.equal(rop5TransferLanePath('roomofprey5.sfa'), 'files/roomofprey5.sfa');
  assert.equal(rop5TransferLanePath('roomofprey5.b.3'), 'files/roomofprey5.b.3');
  assert.equal(rop5TransferLanePath(ROP5_XFER_UNDO_KEY), null);
  assert.equal(rop5TransferLanePath(ROP5_XFER_HOLD_KEY), null);
  assert.equal(rop5TransferLanePath('other.k'), null);
  assert.equal(rop5TransferLanePath('roomofprey5.'), null);
  assert.equal(rop5TransferLaneKey('files/roomofprey5.sfa'), 'roomofprey5.sfa');
  assert.equal(rop5TransferLaneKey('files/roomofprey5.xfer.undo'), null);
  assert.equal(rop5TransferLaneKey('files/roomofprey5.xfer.hold'), null);
  assert.equal(rop5TransferLaneKey('files/other'), null);
  assert.equal(rop5TransferLaneKey('shared_prefs/x'), null);
  assert.equal(rop5TransferLaneSuffix('roomofprey5.pos'), 'pos');
  assert.equal(rop5TransferLaneSuffix('nope'), null);
});

test('storageKeys lists and refuses honestly', () => {
  const st = memStorage({ a: '1', b: '2' });
  assert.deepEqual(rop5TransferStorageKeys(st).sort(), ['a', 'b']);
  throwsCode(() => rop5TransferStorageKeys({ getItem: () => null, setItem: () => true }), 'rop5-xfer-no-enumeration');
  throwsCode(() => rop5TransferStorageKeys(null), 'rop5-xfer-no-enumeration');
  const flaky = { length: 1, key: () => { throw new Error('denied'); } };
  throwsCode(() => rop5TransferStorageKeys(flaky), 'rop5-xfer-no-enumeration');
});

test('loadLive projects lanes and merges holds', () => {
  const st = memStorage({
    'roomofprey5.sfa': '{"a":1}',
    'roomofprey5.pos': 'POS',
    'foreign.k': 'X',
    [ROP5_XFER_UNDO_KEY]: '{"format":"roomofprey5.xfer-undo/1","zip":"eA=="}',
  });
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({
    format: ROP5_XFER_HOLD_FORMAT,
    files: { 'shared_prefs/p': rop5TransferB64Encode(rop5TransferUtf8Bytes('P')) },
  }));
  const stores = rop5TransferLoadLive(st);
  assert.deepEqual(stores.files.list().sort(), ['roomofprey5.pos', 'roomofprey5.sfa']);
  assert.equal(rop5TransferUtf8Text(stores.files.read('roomofprey5.sfa')), '{"a":1}');
  assert.equal(rop5TransferUtf8Text(stores.shared_prefs.read('p')), 'P');
  assert.deepEqual(stores.databases.list(), []);
});

test('loadLive skips null reads and read throws like missing files', () => {
  const st = memStorage({ 'roomofprey5.a': 'A' });
  const rawGet = st.getItem;
  st.getItem = (k) => {
    if (k === 'roomofprey5.a') return null;
    if (k === ROP5_XFER_HOLD_KEY) throw new Error('denied');
    return rawGet(k);
  };
  st.setItem('roomofprey5.b', 'B');
  const stores = rop5TransferLoadLive(st);
  assert.deepEqual(stores.files.list(), ['roomofprey5.b']);
});

test('holds refuse foreign and corrupt envelopes (never silent)', () => {
  const st = memStorage();
  assert.deepEqual(rop5TransferReadHolds(st), {});
  st.setItem(ROP5_XFER_HOLD_KEY, '{nope');
  throwsCode(() => rop5TransferReadHolds(st), 'rop5-xfer-bad-hold');
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({ format: 'other', files: {} }));
  throwsCode(() => rop5TransferReadHolds(st), 'rop5-xfer-bad-hold');
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({ format: ROP5_XFER_HOLD_FORMAT, files: { 'files/roomofprey5.sfa': 'eA==' } }));
  throwsCode(() => rop5TransferReadHolds(st), 'rop5-xfer-bad-hold');
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({ format: ROP5_XFER_HOLD_FORMAT, files: { 'shared_prefs/p': '!!!' } }));
  throwsCode(() => rop5TransferReadHolds(st), 'rop5-xfer-bad-hold');
});

test('undo slot: envelopes, foreign data, content-unchecked bytes', () => {
  const st = memStorage();
  assert.equal(rop5TransferReadUndoSlot(st), null);
  st.setItem(ROP5_XFER_UNDO_KEY, 'foreign');
  assert.equal(rop5TransferReadUndoSlot(st), null);
  st.setItem(ROP5_XFER_UNDO_KEY, JSON.stringify({ format: ROP5_XFER_UNDO_FORMAT, zip: '!!!' }));
  assert.equal(rop5TransferReadUndoSlot(st), null);
  st.setItem(ROP5_XFER_UNDO_KEY, JSON.stringify({ format: ROP5_XFER_UNDO_FORMAT, zip: rop5TransferB64Encode(rop5TransferUtf8Bytes('garbage-bytes')) }));
  assert.equal(rop5TransferUtf8Text(rop5TransferReadUndoSlot(st)), 'garbage-bytes');
  assert.equal(rop5TransferWriteUndoSlot(st, rop5TransferUtf8Bytes('Z')), true);
  assert.equal(rop5TransferUtf8Text(rop5TransferReadUndoSlot(st)), 'Z');
  const refusing = memStorage();
  refusing.setItem = () => false;
  assert.equal(rop5TransferWriteUndoSlot(refusing, new Uint8Array([1])), false);
});

test('planFlush: writes, deletes, hold fold, hold cleanup', () => {
  const st = memStorage({
    'roomofprey5.keep': 'K',
    'roomofprey5.stale': 'S',
    [ROP5_XFER_HOLD_KEY]: JSON.stringify({ format: ROP5_XFER_HOLD_FORMAT, files: {} }),
  });
  const stores = rop5TransferRootStores();
  stores.files.write('roomofprey5.keep', rop5TransferUtf8Bytes('K2'));
  stores.files.write('roomofprey5.new', rop5TransferUtf8Bytes('N'));
  stores.shared_prefs.write('p', rop5TransferUtf8Bytes('P'));
  const plan = rop5TransferPlanFlush(st, stores);
  assert.deepEqual(plan.writes.map((w) => w.key).sort(), ['roomofprey5.keep', 'roomofprey5.new']);
  assert.equal(plan.writes.find((w) => w.key === 'roomofprey5.keep').value, 'K2');
  assert.deepEqual(plan.deletes, ['roomofprey5.stale']);
  assert.ok(plan.holdWrite && plan.holdWrite.key === ROP5_XFER_HOLD_KEY);
  assert.deepEqual(Object.keys(JSON.parse(plan.holdWrite.value).files), ['shared_prefs/p']);
  assert.equal(plan.holdDelete, false);
  // The plan snapshots every key it will touch (null = absent) so a failed
  // flush can roll the live lanes back like the device apply window.
  assert.equal(plan.snapshot.get('roomofprey5.keep'), 'K');
  assert.equal(plan.snapshot.get('roomofprey5.new'), null);
  assert.equal(plan.snapshot.get('roomofprey5.stale'), 'S');
  assert.ok(plan.snapshot.has(ROP5_XFER_HOLD_KEY));
  const empty = rop5TransferRootStores();
  const plan2 = rop5TransferPlanFlush(st, empty);
  assert.deepEqual(plan2.deletes.sort(), ['roomofprey5.keep', 'roomofprey5.stale']);
  assert.equal(plan2.holdWrite, null);
  assert.equal(plan2.holdDelete, true);
});

test('planFlush refuses deletes without removeItem, naming keys', () => {
  const keys = ['roomofprey5.stale', ROP5_XFER_HOLD_KEY];
  const st = {
    getItem: (k) => (k === 'roomofprey5.stale' ? 'S' : null),
    setItem: () => true,
    key: (i) => keys[i] ?? null,
    length: keys.length,
  };
  const err = throwsCode(() => rop5TransferPlanFlush(st, rop5TransferRootStores()), 'rop5-xfer-no-remove');
  assert.ok(err.message.includes('roomofprey5.stale'));
  assert.ok(err.message.includes(ROP5_XFER_HOLD_KEY));
});

test('flushLive writes first, reports failures honestly', () => {
  const order = [];
  const st = memStorage({ 'roomofprey5.stale': 'S' });
  const rawSet = st.setItem;
  const rawDel = st.removeItem;
  st.setItem = (k, v) => { order.push(`set:${k}`); return rawSet(k, v); };
  st.removeItem = (k) => { order.push(`del:${k}`); return rawDel(k); };
  const r = rop5TransferFlushLive(st, {
    writes: [{ key: 'roomofprey5.a', value: 'A' }],
    deletes: ['roomofprey5.stale'],
    holdWrite: { key: ROP5_XFER_HOLD_KEY, value: '{}' },
    holdDelete: false,
  });
  assert.deepEqual(r.failed, []);
  assert.equal(r.written, 2);
  assert.equal(r.deleted, 1);
  assert.deepEqual(order, [`set:roomofprey5.a`, `set:${ROP5_XFER_HOLD_KEY}`, 'del:roomofprey5.stale']);
  const bad = memStorage();
  bad.setItem = (k) => (k === 'roomofprey5.no' ? false : true);
  bad.removeItem = () => { throw new Error('denied'); };
  const r2 = rop5TransferFlushLive(bad, {
    writes: [{ key: 'roomofprey5.no', value: 'x' }, { key: 'roomofprey5.ok', value: 'y' }],
    deletes: ['roomofprey5.gone'],
    holdWrite: null,
    holdDelete: false,
  });
  assert.equal(r2.written, 0); // first failed write aborts immediately before writing later entries
  // A failed write stops the flush: deletes never run (no 'denied' entry),
  // so live data the import meant to replace is not destroyed on failure.
  assert.equal(r2.failed.length, 1);
  assert.equal(r2.deleted, 0);
  assert.ok(r2.failed.some((f) => f.key === 'roomofprey5.no' && f.error.includes('false')));
  assert.equal(r2.rolledBack, false);
});

test('flushLive rolls the live lanes back from the plan snapshot on failure', () => {
  const st = memStorage({ 'roomofprey5.a': 'A0', 'roomofprey5.b': 'B0' });
  const stores = rop5TransferRootStores();
  stores.files.write('roomofprey5.a', rop5TransferUtf8Bytes('A1'));
  stores.files.write('roomofprey5.c', rop5TransferUtf8Bytes('C1'));
  const plan = rop5TransferPlanFlush(st, stores);
  const rawSet = st.setItem;
  st.setItem = (k, v) => (v === 'A1' ? false : rawSet(k, v));
  const r = rop5TransferFlushLive(st, plan);
  assert.equal(r.failed.length, 1);
  assert.equal(r.rolledBack, true);
  assert.deepEqual(r.rollbackFailed, []);
  // a restored, b never deleted, the newly written c removed again.
  assert.deepEqual(st.dump(), { 'roomofprey5.a': 'A0', 'roomofprey5.b': 'B0' });
});

test('diagnostics mirror the device text and the 16 MiB cap', () => {
  const d = rop5TransferBuildDiagnostics({
    utcNow: 'U',
    appId: 'A',
    os: 'O',
    api: 1,
    device: 'D',
    abis: 'a,b',
    gameState: 'GS',
    persistedReport: 'PR\n',
    logText: 'LOG',
  });
  assert.ok(d.startsWith(T.D_HEAD.text + 'U'), d.slice(0, 60));
  assert.ok(d.includes(T.D_APP.text + 'A'));
  // collectDiagnostics @0x45492-@0x454c2: D_ANDROID + RELEASE + D_API_PRE
  // + SDK_INT + D_DEVICE (its leading ")" closes the API paren).
  assert.ok(d.includes(T.D_ANDROID.text + 'O' + T.D_API_PRE.text + '1' + T.D_DEVICE.text + 'D'));
  assert.ok(d.includes(T.D_ABI_HEAD.text + 'a,b'));
  assert.ok(d.includes(T.D_STATE_HEAD.text + 'GS\n'));
  assert.ok(d.includes('PR\n' + T.D_LOG_HEAD.text + 'LOG'));
  const capped = rop5TransferBuildDiagnostics({ utcNow: 'U', logText: 'y'.repeat(100), maxLogBytes: 10 });
  assert.ok(capped.endsWith('y'.repeat(10) + T.G_TRUNC.text));
  const cappedDefault = rop5TransferBuildDiagnostics({ utcNow: 'U', logText: 'z'.repeat(ROP5_XFER_MAX_LOG + 1) });
  assert.ok(cappedDefault.endsWith('z'.repeat(ROP5_XFER_MAX_LOG) + T.G_TRUNC.text));
  const failed = rop5TransferBuildDiagnostics({ utcNow: 'U', gameStateError: 'E1', logError: 'E2' });
  assert.ok(failed.includes(T.D_STATE_FAIL.text + 'E1\n'));
  assert.ok(failed.includes(T.D_LOG_FAIL.text + 'E2\n'));
});

test('maintenance status reflects the slot', () => {
  assert.equal(rop5TransferMaintenanceStatus(true), T.T_MNT_YES.text);
  assert.equal(rop5TransferMaintenanceStatus(false), T.T_MNT_NO.text);
});

function pinnedLane(storage, hooks = {}) {
  return rop5TransferCreateLane({
    storage,
    gameVersion: 'gv-test',
    utcNow: () => '2026-10-12T00:00:00Z',
    timestamp: () => '20261012-090000',
    ...hooks,
  });
}

test('lane export save: artifact, manifest, no slot side effect', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA', 'foreign.k': 'X' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  assert.equal(out.kind, 'save');
  assert.equal(out.filename, 'cityofmist1-save-20261012-090000.zip');
  assert.equal(out.mime, 'application/zip');
  assert.equal(out.archiveType, 'save');
  assert.equal(out.fileCount, 1);
  assert.equal(out.totalBytes, 3);
  assert.equal(out.needsRestart, true);
  assert.ok(out.manifestText.includes('gameVersion=gv-test'));
  assert.equal(st.getItem(ROP5_XFER_UNDO_KEY), null);
  const v = await rop5TransferReadAndValidate(out.bytes, {});
  assert.equal(v.files.size, 1);
  assert.equal(rop5TransferUtf8Text(v.files.get('files/roomofprey5.sfa')), 'SFA');
});

test('lane export log: raw text, never stops the guest', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  let stops = 0;
  const lane = pinnedLane(st, { stopGuest: () => { stops += 1; return true; } });
  const out = await lane.requestExport('log', { diagnostics: 'DIAG' });
  assert.equal(out.filename, 'cityofmist1-log-20261012-090000.txt');
  assert.equal(out.mime, 'text/plain');
  assert.equal(rop5TransferUtf8Text(out.bytes), 'DIAG');
  assert.equal(out.needsRestart, false);
  assert.equal(stops, 0);
});

test('lane export report carries the diagnostics entry last', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('report', { diagnostics: 'DIAG' });
  assert.equal(out.filename, 'cityofmist1-report-20261012-090000.zip');
  assert.equal(out.archiveType, 'report');
  assert.deepEqual(
    rop5TransferZipList(out.bytes).map((e) => e.name),
    ['manifest.txt', 'files/roomofprey5.sfa', 'diagnostics/log.txt'],
  );
  const m = rop5TransferParseManifest(rop5TransferUtf8Bytes(out.manifestText));
  assert.ok(m.entries.has('diagnostics/log.txt'));
});

test('lane export refusals: kind, guest stop, collect errors', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  await throwsCodeAsync(() => lane.requestExport('bogus'), 'E_BAD_TYPE');
  const halted = pinnedLane(st, { stopGuest: () => false });
  await throwsCodeAsync(() => halted.requestExport('save'), 'R_GUEST_STOP');
  const fat = memStorage();
  fat.setItem('roomofprey5.big', 'x');
  const fatLane = pinnedLane(fat);
  fat.getItem = (k) => (k === 'roomofprey5.big' ? 'x'.repeat(ROP5_XFER_MAX_FILE + 1) : null);
  await throwsCodeAsync(() => fatLane.requestExport('save'), 'E_DATA_BIG');
});

test('lane stageImport validates without touching live state', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  const before = st.dump();
  const staged = await lane.stageImport(out.bytes);
  assert.equal(staged.fileCount, 1);
  assert.deepEqual(st.dump(), before);
  staged.close();
});

test('lane confirmModel composes the device dialog data', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  const staged = await lane.stageImport(out.bytes);
  const m = lane.confirmModel(staged, {});
  assert.equal(m.title, T.T_IMPORT_TITLE.text);
  assert.equal(m.question, T.T_IMPORT_HEAD.text);
  assert.equal(m.message, T.T_IMPORT_HEAD.text + T.NL2.text + staged.summary() + T.T_UNDO_COVER.text);
  assert.equal(m.ok, T.T_DO_IMPORT.text);
  assert.equal(m.cancel, T.T_CANCEL.text);
  const u = lane.confirmModel(staged, { isUndo: true });
  assert.equal(u.title, T.T_UNDO_TITLE.text);
  assert.equal(u.question, T.T_UNDO_HEAD.text);
  assert.equal(u.ok, T.T_DO_UNDO.text);
  staged.close();
});

test('lane applyImport: done model, storage updated, slot written, stage closed', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'OLD', 'roomofprey5.stale': 'S', 'foreign.k': 'X' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  st.setItem('roomofprey5.sfa', 'NEWER');
  st.setItem('roomofprey5.extra', 'EXTRA');
  const staged = await lane.stageImport(out.bytes);
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, true);
  assert.equal(r.restart, true);
  assert.equal(r.title, T.R_IMPORT_DONE_TITLE.text);
  assert.equal(r.message, T.R_IMPORT_DONE.text + T.R_RESTART_TAIL.text);
  assert.deepEqual(r.applied, ['files/roomofprey5.sfa', 'files/roomofprey5.stale']);
  assert.equal(r.droppedDiag, false);
  assert.equal(st.getItem('roomofprey5.sfa'), 'OLD');
  assert.equal(st.getItem('roomofprey5.stale'), 'S');
  assert.equal(st.getItem('roomofprey5.extra'), null);
  assert.equal(st.getItem('foreign.k'), 'X');
  assert.equal(staged.closed, true);
  assert.equal(lane.hasUndo(), true);
  assert.equal(lane.maintenanceStatus(), T.T_MNT_YES.text);
});

test('lane applyImport failure: fail model, restart flagged, stage closed', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st, { stopGuest: () => false });
  const out = await pinnedLane(st).requestExport('save');
  const staged = await lane.stageImport(out.bytes);
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, false);
  assert.equal(r.restart, true);
  assert.equal(r.error.code, 'R_GUEST_STOP');
  assert.equal(r.dialog.title, T.R_FAIL_TITLE.text);
  assert.ok(r.dialog.message.startsWith(T.R_APPLY_FAIL_TITLE.text + T.NL2.text));
  assert.equal(staged.closed, true);
  const lane2 = pinnedLane(st);
  const closed = await lane2.stageImport(out.bytes);
  closed.close();
  const r2 = await lane2.applyImport(closed, {});
  assert.equal(r2.ok, false);
  assert.equal(r2.error.code, 'E_RESELECT');
  assert.ok(r2.dialog.message.includes(S.E_RESELECT.text));
});

test('lane applyImport flush failure rolls live lanes and undo slot back', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'OLD' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  st.setItem('roomofprey5.sfa', 'NEWER');
  st.setItem('roomofprey5.extra', 'EXTRA');
  const staged = await lane.stageImport(out.bytes);
  const rawSet = st.setItem;
  st.setItem = (k, v) => {
    if (k === 'roomofprey5.sfa' && v === 'OLD') return false;
    return rawSet(k, v);
  };
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'rop5-xfer-flush-failed');
  assert.ok(r.error.message.includes('roomofprey5.sfa'));
  assert.equal(st.getItem(ROP5_XFER_UNDO_KEY), null); // prior undo slot restored on rollback
  // Device apply @0x44724 rolls the window back on any failure: the live
  // lanes are exactly the pre-import state (extra not deleted either).
  assert.equal(st.getItem('roomofprey5.sfa'), 'NEWER');
  assert.equal(st.getItem('roomofprey5.extra'), 'EXTRA');
});

test('lane requestUndo: empty fast-fail dialog, blob staging', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  assert.equal(lane.hasUndo(), false);
  assert.equal(lane.maintenanceStatus(), T.T_MNT_NO.text);
  const err = await throwsCodeAsync(() => lane.requestUndo(), 'E_NO_UNDO');
  assert.deepEqual(err.dialog, { title: T.T_UNDO_TITLE.text, message: T.T_UNDO_NONE_MSG.text, restart: false });
  const out = await lane.requestExport('save');
  st.setItem('roomofprey5.sfa', 'NEWER');
  const staged = await lane.stageImport(out.bytes);
  await lane.applyImport(staged, {});
  const und = await lane.requestUndo();
  assert.equal(und.fileCount, 1);
  const r = await lane.applyImport(und, { isUndo: true });
  assert.equal(r.ok, true);
  assert.equal(r.title, T.R_UNDO_DONE_TITLE.text);
  assert.equal(st.getItem('roomofprey5.sfa'), 'NEWER');
});

test('lane restartNow and suggestedName passthrough', async () => {
  const st = memStorage();
  let restarts = 0;
  const lane = pinnedLane(st, { restart: () => { restarts += 1; } });
  lane.restartNow();
  assert.equal(restarts, 1);
  assert.equal(lane.suggestedName('save', 'S'), 'cityofmist1-save-S.zip');
  pinnedLane(st).restartNow();
});

test('round-trip: export, mutate, import restores byte-exact lanes', async () => {
  const live = {
    'roomofprey5.sfa': JSON.stringify({ format: 'roomofprey5.save/1', savedAtMs: 7, sfa: 'QQ==' }),
    'roomofprey5.b.3': JSON.stringify({ format: 'roomofprey5.save/1', savedAtMs: 8, rec: 'Qg==' }),
    'roomofprey5.pos': JSON.stringify({ format: 'roomofprey5.looppos/1', chapter: 4 }),
  };
  const st = memStorage({ ...live, 'foreign.k': 'X' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  for (const k of Object.keys(live)) st.setItem(k, 'MUTATED');
  st.setItem('roomofprey5.extra', 'EXTRA');
  const staged = await lane.stageImport(out.bytes);
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, true);
  for (const [k, v] of Object.entries(live)) assert.equal(st.getItem(k), v);
  assert.equal(st.getItem('roomofprey5.extra'), null);
  assert.equal(st.getItem('foreign.k'), 'X');
});

test('round-trip: opaque holds survive import and re-export identically', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({
    format: ROP5_XFER_HOLD_FORMAT,
    files: {
      'shared_prefs/prefs.xml': rop5TransferB64Encode(rop5TransferUtf8Bytes('<prefs/>')),
      'files/device-only.bin': rop5TransferB64Encode(new Uint8Array([1, 2, 3, 250])),
    },
  }));
  const lane = pinnedLane(st);
  const before = await lane.requestExport('save');
  const staged = await lane.stageImport(before.bytes);
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, true);
  const after = await lane.requestExport('save');
  const v = await rop5TransferReadAndValidate(after.bytes, {});
  assert.equal(rop5TransferUtf8Text(v.files.get('shared_prefs/prefs.xml')), '<prefs/>');
  assert.deepEqual(v.files.get('files/device-only.bin'), new Uint8Array([1, 2, 3, 250]));
  assert.equal(after.manifestText, before.manifestText);
  const man = rop5TransferParseManifest(rop5TransferUtf8Bytes(after.manifestText));
  for (const path of man.entries.keys()) {
    assert.ok(!path.includes('xfer.undo') && !path.includes('xfer.hold'), path);
  }
});
});

// --- tests/rop5-ui.test.js ---
await __suiteDescribe("rop5-ui", async () => {
/** RoP5 UI form host proofs: records, Intro census, hit-test, reducer.
 *
 * Every pin cites the engine address or shipped byte offset it came from
 * (record: `.analysis/rop5/audit/F-ui.md`). If a pin fails after an engine
 * re-read, move the EXPECTATION back to the newly proven value ??never
 * loosen the assertion to fit the code.
 */

const HERE = dirname(fileURLToPath(__TESTS_URL));
const FIX = join(HERE, 'fixtures', 'rop5-ui', 'census.json');

async function introForm() {
  const { info, blobs } = await loadGameui();
  return parseRoP5Forms(info, blobs).forms[43];
}

// Shown-state override: Show(1) clears id bit15 (@0x19c378). The shipped
// Intro authors nearly everything hidden; game logic (`__ChangeVisibleUICtrl`
// @0x158a38, called through `StartUp` @0x159575) shows panels at runtime.
const shown = () => (control) => control.idWord & ~0x8000;

describe('rop5-ui census', () => {
  it('reproduces the committed census from pack bytes', async () => {
    const committed = JSON.parse(readFileSync(FIX, 'utf8'));
    const fresh = await buildCensus();
    // The committed census predates the form-header field rename, so its
    // header keys carry the legacy names in the same order the parser
    // emits today. Re-key each committed header onto the current names
    // (values untouched) so the deep-equal still pins every value.
    const headerKeys = Object.keys(fresh.forms[0].header);
    for (const f of committed.forms) {
      const values = Object.values(f.header);
      f.header = Object.fromEntries(headerKeys.map((k, i) => [k, values[i]]));
    }
    assert.deepEqual(fresh, committed);
  });

  it('parses 76 forms with id = index+1 (CreateForm sl=formId-1 @0x15afcc)', async () => {
    const { info, blobs } = await loadGameui();
    const parsed = parseRoP5Forms(info, blobs);
    assert.equal(parsed.count, 76);
    assert.equal(parsed.forms.length, 76);
    assert.equal(parsed.forms[43].formId, 44);
    assert.equal(ROP5_FORM_INTRO, 44); // cBaseFormIntro::ID @0x2b6084
  });
});

describe('rop5-ui record layout', () => {
  it('decodes base fields straight off blob bytes (several forms)', async () => {
    const { blobs } = await loadGameui();
    for (const index of [0, 13, 43, 60]) {
      const bytes = blobs[index];
      const form = parseRoP5Form(bytes, { formIndex: index });
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
      assert.equal(form.header.idWord, view.getUint32(0, true));
      assert.equal(form.header.x, view.getInt16(8, true));
      assert.equal(form.header.w, view.getUint16(12, true));
      assert.equal(form.header.count, bytes[0x10]);
      assert.equal(form.children.length, bytes[0x10]);
      for (const child of form.children) {
        assert.equal(child.idWord, view.getUint32(child.offset, true));
        assert.equal(child.kind, bytes[child.offset + 6]); // factory switch @0x19fe00
        assert.equal(child.x, view.getInt16(child.offset + 8, true));
        assert.equal(child.y, view.getInt16(child.offset + 10, true));
      }
    }
  });

  it('reads the Intro header: 960x640 id 0x4001 (1_43.bin @0)', async () => {
    const form = await introForm();
    assert.deepEqual(
      { ...form.header },
      {
        idWord: 0x4001, // bit14: form self-hit @0x19f590
        id16: 0,
        x: 0,
        y: 0,
        w: 960,
        h: 640,
        count: 37,
        formMode: 0, // -> [form+0x54] @0x19ddbc; 0 = plain HitTestImpl
        headerParamA: 0,
        headerParamB: 0,
        headerParamC: 0,
      },
    );
  });

  it('proves sprite art refs on a real record (reg1 @220: set 464 idx 31)', async () => {
    const form = await introForm();
    const sprite = form.regOrder[1];
    assert.equal(sprite.kindName, 'Sprite');
    assert.equal(sprite.offset, 220);
    // s16[+0x10] -> ResolveSpriteInfoPtr @0x19ac80, s16[+0x12] -> SetSpriteIndex.
    assert.equal(sprite.tail.spriteSetId, 464);
    assert.equal(sprite.tail.spriteIndex, 31);
  });
});

describe('rop5-ui Intro census', () => {
  it('pins 37 top-level, 126 total, 104 registered, kinds {3:70, 8:56}', async () => {
    const form = await introForm();
    assert.equal(form.children.length, 37);
    assert.equal(form.regOrder.length, 104); // wiring max idx 103 (F-ui.md §5)
    let total = 0;
    const kinds = {};
    const visit = (control) => {
      total += 1;
      kinds[control.kind] = (kinds[control.kind] ?? 0) + 1;
      for (const child of control.children) visit(child);
    };
    form.children.forEach(visit);
    assert.equal(total, 126);
    assert.deepEqual(kinds, { 3: 70, 8: 56 });
  });

  it('wires exactly the 17 OnConstruct entries, all kind 8', async () => {
    const form = await introForm();
    const { wiring, registryIndex } = wiringForForm(form);
    assert.equal(wiring.size, 17);
    assert.equal(registryIndex.size, 104);
    for (const [control, entry] of wiring) {
      assert.equal(control.kind, 8);
      assert.equal(registryIndex.get(control), entry.regIndex);
    }
  });

  it('pins the 5 keypress panels (rects from 1_43.bin)', async () => {
    const form = await introForm();
    const { wiring } = wiringForForm(form);
    const byHandler = new Map([...wiring.values()].map((entry) => [entry.handler, entry]));
    const at = (handler) => {
      const entry = byHandler.get(handler);
      const control = [...wiring].find(([, e]) => e === entry)[0];
      return { entry, control };
    };
    // CancelBtn: reg97 @3356 (0,0,130,130); thunk @0x1052dd slot +0x158 -> @0x159505.
    const cancel = at('OnKeypress/CancelBtn');
    assert.equal(cancel.entry.regIndex, 97);
    assert.equal(cancel.control.offset, 3356);
    assert.deepEqual([cancel.control.x, cancel.control.y, cancel.control.w, cancel.control.h], [0, 0, 130, 130]);
    assert.equal(cancel.entry.thunk, 0x1052dd);
    assert.equal(cancel.entry.slot, 0x158);
    assert.equal(cancel.entry.target, 0x159505);
    // RightBottomBtn1: reg98 @3384 (0,25,339,59).
    const rbb1 = at('OnKeypress/RightBottomBtn1');
    assert.equal(rbb1.entry.regIndex, 98);
    assert.equal(rbb1.control.offset, 3384);
    assert.deepEqual([rbb1.control.x, rbb1.control.y, rbb1.control.w, rbb1.control.h], [0, 25, 339, 59]);
    // RightBottomBtn2: reg99 (0,113,339,59) ??reaches __Proc_NewGame @0x15a109.
    const rbb2 = at('OnKeypress/RightBottomBtn2');
    assert.equal(rbb2.entry.regIndex, 99);
    assert.deepEqual([rbb2.control.x, rbb2.control.y, rbb2.control.w, rbb2.control.h], [0, 113, 339, 59]);
    // Voice pair: regs 102/103, both (0,0,132,200).
    for (const handler of ['OnKeypress/VoiceBuyBtn', 'OnKeypress/VoiceDownloadBtn']) {
      const voice = at(handler);
      assert.deepEqual([voice.control.x, voice.control.y, voice.control.w, voice.control.h], [0, 0, 132, 200]);
    }
    assert.equal(at('OnKeypress/VoiceBuyBtn').entry.regIndex, 102);
    assert.equal(at('OnKeypress/VoiceDownloadBtn').entry.regIndex, 103);
  });
});

describe('rop5-ui hit-test', () => {
  it('uses [X,X+W)x[Y,Y+H): CancelBtn edges with the panel shown', async () => {
    const form = await introForm();
    const opts = { originX: 0, originY: 0, idWordOf: shown() };
    // (0,0): the touch layer holds 7 overlapping panels; the LAST wired
    // child (VoiceDownload reg103, (0,0,132,200)) is topmost (@0x19f45c).
    assert.equal(formHitAt(form, 0, 0, opts).control, form.regOrder[103]);
    // (131,129): inside Voice (w132) but past Cancel (w130, exclusive @0x19f84c).
    assert.equal(formHitAt(form, 131, 129, opts).control, form.regOrder[103]);
    // (132,0): past every touch panel -> unwired fullscreen panel reg95/96?
    // reg95/96 are hidden-cleared here and touchable (0x...01|0x4000? no:
    // 0x8001&0x1c000==0 after clear -> NOT touchable) -> form self-hit.
    const edge = formHitAt(form, 132, 0, opts);
    assert.ok(edge && !edge.control && edge.form === form);
  });

  it('honours z order: later children win (Voice pair over Cancel)', async () => {
    const form = await introForm();
    const opts = { originX: 0, originY: 0, idWordOf: shown() };
    // (5,5) sits in CancelBtn AND both Voice panels; reg103 wins (last).
    const hit = formHitAt(form, 5, 5, opts);
    assert.equal(hit.control, form.regOrder[103]);
    assert.deepEqual(hit.chain.map((c) => c.offset), [3312]); // parent = touch layer @3312
  });

  it('skips authored-hidden panels (bit15 @0x19f83c) until shown', async () => {
    const form = await introForm();
    // Authored: CancelBtn id 0xc001 has bit15 -> no hit at (129,129)...
    // ...but reg94 (Tutorial2, id 0x1, fullscreen) ??bit14 clear -> Element
    // path needs 0x4000: miss. Form self-hit (0x4001, touchable) wins.
    const miss = formHitAt(form, 129, 129, { originX: 0, originY: 0 });
    assert.ok(miss && !miss.control && miss.form === form);
    // Shown: CancelBtn's Voice sibling (reg103) takes (129,129).
    const hit = formHitAt(form, 129, 129, { originX: 0, originY: 0, idWordOf: shown() });
    assert.equal(hit.control, form.regOrder[103]);
  });

  it('pins zero as-authored touchables: Intro needs runtime Show (StartUp)', async () => {
    const form = await introForm();
    const touchables = form.regOrder.filter((c) => (c.idWord & 0x1c000) === 0x4000);
    assert.deepEqual(touchables, []); // every panel/sprite authors bit15 or lacks bit14
    // ...so an authored-only hit-test can only ever return the form node.
    const hit = formHitAt(form, 5, 5, { originX: 0, originY: 0 });
    assert.ok(hit && !hit.control && hit.form === form);
  });

  it('returns null outside the form rect and under the modal gate', async () => {
    const form = await introForm();
    assert.equal(formHitAt(form, 960, 0, { originX: 0, originY: 0 }), null); // exclusive high
    assert.equal(formHitAt(form, -1, 320, { originX: 0, originY: 0 }), null);
    assert.equal(formHitAt(form, 5, 5, { originX: 0, originY: 0, formIdWord: 0x800000 }), null); // @0x19f5b2
  });

  it('applies the runtime origin (SetFormPos) before testing', async () => {
    const form = await introForm();
    const opts = { originX: 0, originY: 0, idWordOf: shown() };
    assert.equal(formHitAt(form, 5, 5, opts).control, form.regOrder[103]);
    // Shifted 10px right: the form gate itself misses (5,5) -> null (@0x19f55a),
    // while (15,5) maps to design (5,5) -> reg103 as before.
    assert.equal(formHitAt(form, 5, 5, { ...opts, originX: 10 }), null);
    assert.equal(formHitAt(form, 15, 5, { ...opts, originX: 10 }).control, form.regOrder[103]);
  });

  it('Touchable is (id&0x1c000)==0x4000 (@0x19b0fd)', async () => {
    const form = await introForm();
    assert.equal(isTouchable(form.regOrder[97]), false); // 0xc001: bit15 set
    assert.equal(isTouchable(form.regOrder[97], { idWordOf: shown() }), true); // 0x4001
    assert.equal(isTouchable(form.regOrder[0]), false); // BGLayer 0x8001: no bit14
  });

  it('beenHit adjusts through ancestors only when asked (FindLogPos @0x19f5f2)', async () => {
    const form = await introForm();
    const cancel = form.regOrder[97]; // child of touch layer @3312 (0,0,960,640)
    const layer = form.regOrder[96];
    assert.equal(layer.offset, 3312);
    const idWordOf = shown();
    assert.equal(beenHit(cancel, 5, 5, [], { idWordOf }), true);
    assert.equal(beenHit(cancel, 5, 5, [{ x: 10, y: 0 }], { adjust: true, idWordOf }), false);
    assert.equal(beenHit(cancel, 5, 5, [{ x: 10, y: 0 }], { idWordOf }), true); // j=0: no adjust
  });

  it('refuses nonzero form modes (MDI @0x19bc04)', async () => {
    const form = await introForm();
    assert.throws(() => formHitAt(form, 5, 5, { formMode: 1 }), /unsupported-form-mode/);
  });
});

describe('rop5-ui input codes', () => {
  it('pins touch codes, phases and the touch-type table (@0x1a067e)', () => {
    assert.equal(ROP5_TOUCH_PRESS, 6);
    assert.equal(ROP5_TOUCH_MOVE, 7);
    assert.equal(ROP5_TOUCH_RELEASE, 10);
    assert.equal(ROP5_PHASE_PRESS, 1);
    assert.equal(ROP5_PHASE_RELEASE, 2);
    assert.equal(ROP5_PHASE_MOVE, 4);
    assert.equal(touchType(6, true), 1);
    assert.equal(touchType(6, false), 1); // press ignores hit
    assert.equal(touchType(7, true), 1);
    assert.equal(touchType(7, false), 2);
    assert.equal(touchType(10, true), 3); // <- activation
    assert.equal(touchType(10, false), 4);
    assert.equal(touchType(4, true), 0);
    assert.equal(touchType(8, true), 0); // pinch codes never classify
    assert.equal(clampTouch(0x1ffff), 0xffff); // uxth @0x100f9a
  });
});

describe('rop5-ui keypress reducer', () => {
  async function keyCtx() {
    const form = await introForm();
    const { wiring, registryIndex } = wiringForForm(form);
    return { form, ctx: { wiring, registryIndex, idWordOf: shown(), formOrigin: { x: 0, y: 0 } } };
  }

  it('fires CancelBtn on press with hit forced (code 6 skips re-test @0x19ba1e)', async () => {
    const { form, ctx } = await keyCtx();
    const cancel = form.regOrder[97];
    const out = formKeypress(form, cancel, [form.regOrder[96]], { code: 6, x: 5, y: 5 }, ctx);
    assert.equal(out.status, 'fire');
    assert.equal(out.handlerId, 'OnKeypress/CancelBtn');
    assert.equal(out.event.hit, true);
    assert.equal(out.event.touchType, 1);
    assert.equal(out.event.regIndex, 97);
  });

  it('re-tests on release: inside->type 3, outside->type 4 (@0x19ba24)', async () => {
    const { form, ctx } = await keyCtx();
    const cancel = form.regOrder[97];
    const chain = [form.regOrder[96]];
    const inside = formKeypress(form, cancel, chain, { code: 10, x: 5, y: 5 }, ctx);
    assert.equal(inside.event.touchType, 3);
    const outside = formKeypress(form, cancel, chain, { code: 10, x: 500, y: 500 }, ctx);
    assert.equal(outside.event.touchType, 4);
  });

  it('bubbles unwired/hidden controls, swallows bit16 (@0x19ba04)', async () => {
    const { form, ctx } = await keyCtx();
    const unwired = form.regOrder[96]; // touch layer: no wiring entry
    assert.equal(formKeypress(form, unwired, [], { code: 6, x: 5, y: 5 }, ctx).status, 'bubble');
    const hiddenCtx = { ...ctx, idWordOf: (c) => c.idWord }; // authored: bit15 set
    assert.equal(
      formKeypress(form, form.regOrder[97], [], { code: 6, x: 5, y: 5 }, hiddenCtx).status,
      'bubble',
    );
    const swallowCtx = { ...ctx, idWordOf: (c) => c.idWord | 0x10000 };
    assert.equal(
      formKeypress(form, form.regOrder[97], [], { code: 6, x: 5, y: 5 }, swallowCtx).status,
      'swallowed',
    );
  });

  it('bubbles from a nested miss up to the wired parent', async () => {
    const { form, ctx } = await keyCtx();
    // RBB1 contains no wired children; firing at it directly still works,
    // and bubbling from it reaches itself first (chain order @0x19b18a).
    const rbb1 = form.regOrder[98];
    const out = bubbleTouch(form, rbb1, [form.regOrder[96]], { code: 10, x: 5, y: 30 }, ctx);
    assert.equal(out.status, 'fire');
    assert.equal(out.handlerId, 'OnKeypress/RightBottomBtn1');
    assert.equal(out.event.touchType, 3);
  });

  it('dispatches to registered handlers, throws on unknown ids', async () => {
    const { form, ctx } = await keyCtx();
    const cancel = form.regOrder[97];
    const fired = formKeypress(form, cancel, [form.regOrder[96]], { code: 10, x: 5, y: 5 }, ctx);
    const seen = [];
    const handlers = new Map([['OnKeypress/CancelBtn', (f, e) => seen.push([f.formId, e.touchType]) && 1]]);
    assert.equal(dispatchKeypress(form, fired, handlers).result, 1);
    assert.deepEqual(seen, [[44, 3]]);
    assert.throws(() => dispatchKeypress(form, fired, new Map()), /unknown-handler.*form 44 @3356/);
  });
});

describe('rop5-ui touch session', () => {
  async function session() {
    const form = await introForm();
    const { wiring, registryIndex } = wiringForForm(form);
    return createUiSession(form, {
      originX: 0,
      originY: 0,
      wiring,
      registryIndex,
      idWordOf: shown(),
    });
  }

  it('press captures, release-inside activates Cancel... (topmost wins)', async () => {
    const ui = await session();
    const press = ui.press(5, 5);
    assert.equal(press.status, 'fire');
    assert.equal(press.handlerId, 'OnKeypress/VoiceDownloadBtn'); // z-top @3356+... (reg103)
    assert.ok(ui.capture && ui.capture.offset === 3524);
    const release = ui.release(5, 5);
    assert.equal(release.status, 'fire');
    assert.equal(release.event.touchType, 3);
    assert.equal(ui.capture, null); // cleared @0x199d30
  });

  it('drops a second press while captured, ignores stray moves (@0x199c30)', async () => {
    const ui = await session();
    ui.press(5, 5);
    assert.equal(ui.press(6, 6).status, 'dropped');
    ui.release(5, 5);
    assert.equal(ui.move(7, 7).status, 'ignored');
    assert.equal(ui.release(7, 7).status, 'ignored');
  });

  it('move-outside hovers without firing; release-outside fires type 4', async () => {
    const ui = await session();
    ui.press(5, 5);
    const move = ui.move(500, 500);
    assert.equal(move.status, 'hover'); // transfer, no FireEvent @0x199c9e
    assert.ok(ui.capture && ui.capture.offset === 3524); // capture kept
    const release = ui.release(500, 500);
    assert.equal(release.status, 'fire');
    assert.equal(release.event.touchType, 4);
  });

  it('press-miss captures nothing and fires nothing', async () => {
    const ui = await session();
    // (959,639): inside the form but past every shown touchable -> form node.
    const out = ui.press(959, 639);
    assert.equal(out.status, 'unhandled');
    assert.ok(ui.capture && ui.capture.kindName === 'Form');
    ui.release(959, 639);
  });
});

describe('rop5-ui coords', () => {
  it('fills the surface at (0,0): SetFormPos+SetSize (@0x19accc/@0x19b25b)', () => {
    assert.deepEqual(formRectAfterShow(960, 640), { x: 0, y: 0, w: 960, h: 640 });
    assert.deepEqual(formRectAfterShow(1280, 720), { x: 0, y: 0, w: 1280, h: 720 });
    assert.equal(formRectAfterShow(960, 640, { position: false }), null); // j==0 skips
    assert.deepEqual(formRectAfterShow(960, 640, { uiFlags: 2, uiYOverride: 100 }), {
      x: 0,
      y: 100,
      w: 960,
      h: -540,
    });
  });

  it('halves truncate toward zero and translate 1:1 (no scale)', () => {
    assert.equal(truncHalf(3), 1);
    assert.equal(truncHalf(-3), -1);
    assert.deepEqual(toDesign(10, 20, { x: 10, y: 5 }), { x: 0, y: 15 });
    assert.deepEqual(toSurface(0, 15, { x: 10, y: 5 }), { x: 10, y: 20 });
  });
});

describe('rop5-ui refusals', () => {
  it('throws unknown-control-kind naming form and offset (kinds 10/13/>17)', async () => {
    const { blobs } = await loadGameui();
    const bytes = new Uint8Array(blobs[43]);
    bytes[220 + 6] = 10; // reg1 kind -> NULL path @0x19ff20
    assert.throws(() => parseRoP5Form(bytes, { formIndex: 43 }), /unknown-control-kind.*form 44 @220/);
    bytes[220 + 6] = 18;
    assert.throws(() => parseRoP5Form(bytes, { formIndex: 43 }), /unknown-control-kind/);
  });

  it('throws on truncation, count mismatch and cycles', async () => {
    const { info, blobs } = await loadGameui();
    assert.throws(() => parseRoP5Form(new Uint8Array(10), { formIndex: 0 }), /short-form/);
    const short = new Uint8Array(blobs[0].slice(0, 100));
    assert.throws(() => parseRoP5Form(short, { formIndex: 0 }), /short-form|control-overrun/);
    assert.throws(() => parseRoP5Forms(info, blobs.slice(0, 75)), /form-count/);
    // Cycle: form 43's touch layer (count 7 @3312+0x10) first child -> self.
    const cycled = new Uint8Array(blobs[43]);
    new DataView(cycled.buffer).setUint16(3312 + 0x1c, 3312, true);
    assert.throws(() => parseRoP5Form(cycled, { formIndex: 43 }), /record-cycle/);
  });

  it('throws wiring-overrun/kind on inconsistent tables', async () => {
    const form = await introForm();
    assert.throws(() => wiringForForm({ formId: 44, regOrder: [] }), /wiring-overrun/);
    const bad = { formId: 44, regOrder: form.regOrder.slice() };
    bad.regOrder[97] = form.regOrder[1]; // keypress entry onto a Sprite
    assert.throws(() => wiringForForm(bad), /wiring-kind/);
  });
});

// ---------------------------------------------------------------------------
// P5-X: the choice rows made finger-answerable (record X-touch.md section 1)
// ---------------------------------------------------------------------------

const {
  ROP5_SELECT_TWO,
  ROP5_SELECT_THREE,
  ROP5_CHOICE_BANDS,
  placeRoP5ChoiceRows,
  getRoP5ChoiceRows,
  setRoP5ChoiceSurface,
  clearRoP5ChoiceSurface,
  createRoP5Choice,
  confirmRoP5Choice,
} = await import("../../../src/packs/rop5/ui/dialogue.js");

describe('rop5-ui P5-X choice placement', () => {
  it('the authored table is untouched (K-scene section 7 blob rects)', async () => {
    assert.deepEqual(ROP5_CHOICE_ROWS.two.map((r) => r.touch), [
      { x: -159, y: -155, w: 1280, h: 65 },
      { x: -159, y: -66, w: 1280, h: 65 },
    ]);
    assert.deepEqual(ROP5_CHOICE_BANDS.two, { x0: -159, x1: 1121, y0: -155, y1: -1 });
    assert.deepEqual(ROP5_CHOICE_BANDS.three, { x0: -159, x1: 1121, y0: -169, y1: 54 });
  });

  it('placeRoP5ChoiceRows puts every row fully inside every shipped surface (154/223 bands)', () => {
    for (const [w, h] of [[358, 239], [720, 480], [960, 640]]) {
      for (const mode of [ROP5_SELECT_TWO, ROP5_SELECT_THREE]) {
        const rows = placeRoP5ChoiceRows(mode, w, h);
        assert.equal(rows.length, mode + 2);
        for (const [i, r] of rows.entries()) {
          assert.ok(r.touch.x >= 0 && r.touch.y >= 0, `${mode} row ${i} origin in bounds`);
          assert.ok(r.touch.x + r.touch.w <= w, `${mode} row ${i} right edge in bounds`);
          assert.ok(r.touch.y + r.touch.h <= h, `${mode} row ${i} bottom edge in bounds`);
          assert.ok(r.touch.w > 0 && r.touch.h === 65, `${mode} row ${i} keeps the authored 65px height`);
          for (const [j, s] of rows.entries()) {
            if (j === i) continue;
            const overlap = !(s.touch.y + s.touch.h <= r.touch.y || r.touch.y + r.touch.h <= s.touch.y);
            assert.ok(!overlap, `${mode} rows ${i}/${j} stay disjoint (authored 89/79 px pitch)`);
          }
        }
      }
    }
  });

  it('a tap at row N center answers choice N (both shipped row counts, every surface)', () => {
    for (const mode of [ROP5_SELECT_TWO, ROP5_SELECT_THREE]) {
      for (const [w, h] of [[358, 239], [720, 480], [960, 640]]) {
        const rows = placeRoP5ChoiceRows(mode, w, h);
        const st = createRoP5Choice({
          mode,
          answers: Array.from({ length: mode + 2 }, (_, i) => ({ text: `a${i}`, branch: 100 + i })),
        });
        for (let i = 0; i < rows.length; i += 1) {
          const cx = rows[i].touch.x + Math.trunc(rows[i].touch.w / 2);
          const cy = rows[i].touch.y + Math.trunc(rows[i].touch.h / 2);
          assert.ok(cx < w && cy < h, 'center is an in-bounds finger tap');
          const idx = hitTestRoP5Choice(rows, cx, cy);
          assert.equal(idx, i, `mode ${mode} surface ${w}x${h}: tap row ${i} answers row ${i}`);
          const conf = confirmRoP5Choice(st, idx, { rowVisible: true });
          assert.equal(conf.ok, true);
          assert.equal(conf.branch, 100 + i, 'the branch is the tapped answer own branch');
          st.confirmed = false;
          st.selection = -1;
        }
        // the gap between the first two rows answers nothing (no wrong-row bleed)
        const gapY = Math.trunc((rows[0].touch.y + rows[0].touch.h + rows[1].touch.y) / 2);
        assert.ok(gapY > rows[0].touch.y + rows[0].touch.h && gapY < rows[1].touch.y, 'the gap band exists');
        assert.equal(hitTestRoP5Choice(rows, Math.trunc(w / 2), gapY), -1);
      }
    }
  });

  it('getRoP5ChoiceRows: authored until the loop mounts the surface, placed after', () => {
    clearRoP5ChoiceSurface();
    assert.equal(getRoP5ChoiceRows(ROP5_SELECT_TWO), ROP5_CHOICE_ROWS.two);
    assert.equal(getRoP5ChoiceRows(ROP5_SELECT_THREE), ROP5_CHOICE_ROWS.three);
    const surf = setRoP5ChoiceSurface(358, 239);
    assert.deepEqual(surf, { width: 358, height: 239 });
    const placed = getRoP5ChoiceRows(ROP5_SELECT_TWO);
    assert.equal(placed[0].touch.y, 42);
    assert.equal(placed[1].touch.y, 131);
    assert.equal(placed[0].touch.x, 0);
    assert.equal(placed[0].touch.w, 358);
    assert.equal(hitTestRoP5Choice(placed, 179, 60), 0);
    assert.equal(hitTestRoP5Choice(placed, 179, 160), 1);
    clearRoP5ChoiceSurface();
  });

  it('placement fails closed on a bad mode or a bad surface', () => {
    assert.throws(() => placeRoP5ChoiceRows(2, 358, 239), /choice-mode/);
    assert.throws(() => placeRoP5ChoiceRows(0, 0, 239), /placement-surface/);
    assert.throws(() => setRoP5ChoiceSurface(1.5, 239), /placement-surface/);
  });
});

/* ---------------------------- P5-FC game-over ------------------------------ *
 * The op255 death popup as a finger-answerable screen. Every pin cites the
 * bytes re-read THIS session (record FC-gameover.md §1-§3): the popup is
 * cGameSmallPopupForm form 59 shown by `ShowPopup_CostToken` @0x176c28 type 5
 * (@0x176c54 `movs r1,#5`), YES=LeftBtn writes [0x240]=1 @0x176356 (sound
 * 124 @0x176346), NO=RightBtn writes 0 @0x1762fa (sound 125 @0x1762ea), the
 * ACT is a type-3 release inside (@0x1a067e gate @0x176320-24 — types 1/2
 * only swap the pressed sprite), the give-up leg is RunGameOverRetryScp
 * @0x142454 ([ev+0x23c]=1 @0x142468 + RunEventScript([ev+0x238]) @0x14247e)
 * and the YES leg is StartNetwork(0x1d) @0x1424e8 — refused by name.
 * -------------------------------------------------------------------------- */
describe('rop5-ui P5-FC game-over popup (op255, form 59, router screen)', () => {
  it('the small-popup wiring is the @0x105944 registration set (12 rows)', async () => {
    const m = await import("../../../src/packs/rop5/ui/gameover.js");
    const rows = m.ROP5_SMALLPOPUP_WIRING;
    assert.equal(rows.length, 12, '5 draw + 7 keypress rows (OnConstruct @0x105944)');
    assert.deepEqual(rows.filter((r) => r.ev === 1).map((r) => r.reg), [76, 77, 78, 79, 80, 81, 82]);
    assert.deepEqual(rows.filter((r) => r.ev === 3).map((r) => r.reg), [0, 13, 19, 25, 66]);
    assert.deepEqual(
      rows.filter((r) => r.ev === 1).map((r) => r.panel),
      ['pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn', 'pnlTouch_CenterBtn',
        'pnlTouch_CashSendBtn', 'pnlTouch_CPI_Icon', 'pnlTouch_VoiceAllBuyBtn'],
    );
    assert.equal(rows.find((r) => r.panel === 'pnlTouch_LeftBtn').code, 0x1058fd);
    assert.equal(m.ROP5_FORM_SMALLPOPUP, 59, 'cBaseFormSmallPopup::ID @0x2b6048 == 59');
    assert.equal(m.ROP5_GAMEOVER_POPUP_TYPE, 5, 'ShowPopup_CostToken __StartUp type @0x176c54');
    assert.equal(m.ROP5_GAMEOVER_SOUND_YES, 124, 'movs r1,#0x7c @0x176346');
    assert.equal(m.ROP5_GAMEOVER_SOUND_NO, 125, 'movs r1,#0x7d @0x1762ea');
  });

  it('the view carries the op255 operands and names the runtime text lane', async () => {
    const m = await import("../../../src/packs/rop5/ui/gameover.js");
    const v = m.createRoP5GameOverView({ retryScript: 1003, giveUpScript: 1004 });
    assert.equal(v.retryScript, 1003);
    assert.equal(v.giveUpScript, 1004);
    assert.equal(v.answer, null);
    assert.equal(v.closeAnswersNo, true, '[popup+0x1d5]==2 -> X answers NO @0x1763ae-ba');
    assert.match(v.textRefusal ?? '', /rop5-gameover-text-offset-runtime/, 'the pool field is runtime-computed (@0x1423ec)');
    const bad = m.createRoP5GameOverView({ retryScript: -7, giveUpScript: 1.5 });
    assert.equal(bad.retryScript, null, 'a non-integer id is refused to null, never a throw');
    assert.equal(bad.giveUpScript, null);
  });

  it('a REAL router tap on NO queues answerGameOverRetryGiveUp and closes (types 1/2 inert)', async () => {
    const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
    const router = createRoP5FormRouter({ forms: {}, surface: { width: 358, height: 239 } });
    const opened = router.vmOpen('gameover', { retryScript: 1003, giveUpScript: 1004, text: '다시 도전하시겠습니까?' });
    assert.equal(opened.opened, true, 'the screen mounts with the op255 model');
    const rows = router.rowsOf('gameover');
    const no = rows.find((r) => r.kind === 'no');
    assert.equal(no.panel, 'pnlTouch_RightBtn');
    assert.ok(rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239), 'every row rests inside the surface');
    // the press phase never answers (type 1 only swaps the sprite @0x17632a-2c)
    const press = router.press(no.rect.x + 2, no.rect.y + 2);
    assert.equal(press.handled, false, 'type 1 is not the ACT');
    // a release OUTSIDE is a no-op, not an answer
    const outside = router.release(no.rect.x - 100 >= 0 ? no.rect.x - 100 : 0, 0);
    void outside;
    assert.ok(router.stackOf().some((f) => f.screen === 'gameover'), 'still open: the release never landed inside');
    // the ACT: press + release INSIDE (type 3 @0x1a067e)
    router.press(no.rect.x + 2, no.rect.y + 2);
    const rel = router.release(no.rect.x + 2, no.rect.y + 2);
    assert.equal(rel.handled, true);
    assert.equal(rel.touchType, 3, 'release inside -> touch type 3 -> ACT (@0x1762e4)');
    assert.deepEqual(router.vmVerbs(), [{ screen: 'gameover', verb: 'answerGameOverRetryGiveUp' }],
      'the CB leg for NO: RunGameOverRetryScp(false) @0x142454');
    assert.deepEqual(router.stackOf(), [], '__CloseForm @0x175f90: the frame leaves with its answer');
    // X answers the same give-up leg (CloseBtn @0x176375 with [0x1d5]==2 @0x1763ae-ba)
    const opened2 = router.vmOpen('gameover', { retryScript: 1, giveUpScript: 2, text: 't' });
    const x = opened2.rows.find((r) => r.panel === 'pnlTouch_CloseBtn');
    router.press(x.rect.x + 1, x.rect.y + 1);
    const rel2 = router.release(x.rect.x + 1, x.rect.y + 1);
    assert.equal(rel2.handled, true);
    assert.equal(rel2.panel, 'pnlTouch_CloseBtn', 'the X control sits above the card backdrop (z @0x19f45c)');
    assert.deepEqual(router.vmVerbs(), [{ screen: 'gameover', verb: 'answerGameOverRetryGiveUp' }],
      'X on THIS popup answers NO (@0x1763ae-@0x1763ba)');
    assert.equal(opened2.screen, 'gameover');
  });

  it('a REAL tap on YES refuses the charge and keeps offline give-up available', async () => {
    const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
    const router = createRoP5FormRouter({ forms: {}, surface: { width: 358, height: 239 } });
    const opened = router.vmOpen('gameover', { retryScript: 1003, giveUpScript: 1004, text: 't' });
    const yes = opened.rows.find((r) => r.kind === 'yes');
    assert.equal(yes.panel, 'pnlTouch_LeftBtn');
    router.press(yes.rect.x + 2, yes.rect.y + 2);
    const rel = router.release(yes.rect.x + 2, yes.rect.y + 2);
    assert.equal(rel.handled, true, 'YES answers (answer=1 @0x176356)');
    assert.deepEqual(router.vmVerbs(), [], 'NO release verb is queued — the retry needs the 0x1d reply (@0x1424e8)');
    const refusals = router.logOf().filter((e) => e.fx === 'refusal').map((e) => String(e.reason));
    assert.ok(refusals.some((r) => /rop5-gameover-retry-charge-pending/.test(r) && /0x1424e8/.test(r)),
      `the YES leg names its network evidence (${refusals.join(' | ')})`);
    assert.ok(refusals.some((r) => /0x142528/.test(r)), 'the refusal cites the NetCB gate too');
    assert.equal(router.stackOf().at(-1).screen, 'gameover');
    assert.match(router.vmViewOf('gameover').text, /오프라인/);
    const no = router.rowsOf('gameover').find((r) => r.kind === 'no');
    router.press(no.rect.x + 2, no.rect.y + 2);
    router.release(no.rect.x + 2, no.rect.y + 2);
    assert.deepEqual(router.vmVerbs(), [{ screen: 'gameover', verb: 'answerGameOverRetryGiveUp' }]);
    assert.deepEqual(router.stackOf(), [], 'the subsequent give-up closes the popup');
  });

  it('the paint plan carries the strings and the dim behind the card', async () => {
    const m = await import("../../../src/packs/rop5/ui/gameover.js");
    const view = m.createRoP5GameOverView({ retryScript: 1, giveUpScript: 2, text: '%d을(를) 사용해 재도전', cost: 2, labels: { yes: '예', no: '아니오' } });
    const rows = m.roP5GameOverRows(view, 358, 239);
    const plan = m.roP5GameOverPlan(view, rows);
    assert.equal(plan.shown, true);
    const texts = plan.ops.filter((o) => o.kind === 'text').map((o) => o.text);
    assert.ok(texts.includes('2을(를) 사용해 재도전'), 'the %d substitution uses the HOST-supplied cost only');
    assert.ok(texts.includes('예') && texts.includes('아니오'));
    assert.ok(plan.ops[0].color === 0xff000000, 'the card dim is black');
    assert.equal(m.formatGameOverText('%d 토큰', null), '— 토큰',
      'a missing cost drops the placeholder, never invents a number');
  });

  it('a closed/absent frame never throws and an inert panel refuses by name', async () => {
    const m = await import("../../../src/packs/rop5/ui/gameover.js");
    const view = m.createRoP5GameOverView({});
    const rows = m.roP5GameOverRows(view, 960, 640);
    const card = rows.find((r) => r.kind === 'card');
    const r1 = m.roP5GameOverActivate(view, card);
    assert.equal(r1.fx[0].type, 'refusal');
    assert.match(r1.fx[0].reason, /rop5-gameover-row-inert/);
    const answered = { ...view, closed: true };
    assert.deepEqual(m.roP5GameOverRows(answered, 960, 640), [], 'a closed popup has no rows');
    const r2 = m.roP5GameOverActivate(answered, card);
    assert.equal(r2.fx[0].kind, 'gameover-already-closed', 'never a throw out of the touch path');
  });
});

/* ------------------------------ [p5-S05] P5-C02 ---------------------------- *
 * A router-mounted inquiry carries the ExitInquiryAns SET_26 result through
 * the `args`-bearing vm-verb (SelectCurAns @0x17f090 -> ExitInquiryAns
 * @0x140c80 -> RunEventScript(result,0,0,0) @0x140c94).
 * -------------------------------------------------------------------------- */
describe('rop5-ui [p5-S05] P5-C02 inquiry result verb', () => {
  it('the QuestBut release pauses timer 1; the [0xf0] end carries the SET_26 result', async () => {
    const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
    const m = await import("../../../src/packs/rop5/ui/inquiry.js");
    const router = createRoP5FormRouter({ forms: {}, surface: { width: 960, height: 640 } });
    const opened = router.vmOpen('inquiry', { question: 'Q?', timeMs: 5000 });
    assert.equal(opened.opened, true);
    router.vmSetView('inquiry', m.roP5InquirySetAnswers(
      router.vmViewOf('inquiry'),
      [34, 35, 36, -1, -1, -1, -1],
      [14, 15, 15, null, null, null, null],
    ));
    // [p5-S06] P5-C28: clear the quest-in intro so QuestBut is live.
    router.vmSetView('inquiry', m.roP5InquiryTick(router.vmViewOf('inquiry')));
    router.vmSetView('inquiry', m.roP5InquiryTick(router.vmViewOf('inquiry')));
    const row = router.rowsOf('inquiry').find((r) => r.panel === 'pnlQuestBut');
    const cx = row.rect.x + 2;
    const cy = row.rect.y + 2;
    router.press(cx, cy);
    const rel = router.release(cx, cy);
    assert.equal(rel.handled, true);
    assert.deepEqual(router.vmVerbs(), [{ screen: 'inquiry', verb: 'inquiryTimerPause', args: [true] }],
      'ETimerPause(1,1) @0x17ea66');
    const t1 = m.roP5InquiryTick(router.vmViewOf('inquiry'));
    assert.equal(t1.stage, 'confirm', '[0x164] end -> state 4 @0x17f78a');
    const fx = m.roP5InquiryTick(m.roP5InquirySelectPopYesNo(t1, true).view).fx;
    assert.ok(fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveInquiryAns' && f.args[0] === 14),
      'the result rides the verb at the [0xf0] end (@0x17f0b6 SET_26 s16 -> @0x140c94)');
  });
});

describe('rop5-ui [p5-S06] P5-C26 subs chain through the real router', () => {
  it('clue -> state 5/6 -> CommonPopup type 1 NO/YES -> film -> S9 -> S13 loop -> AllTouch -> CloseSubs(n)', async () => {
    const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
    const m = await import("../../../src/packs/rop5/ui/inquiry.js");
    const { info, blobs } = await loadGameui();
    const forms = {};
    for (const f of parseRoP5Forms(info, blobs).forms) forms[f.formId] = f;
    const played = [];
    const router = createRoP5FormRouter({
      forms, surface: { width: 960, height: 640 }, audio: { playUiSound: (id) => played.push(id) },
    });
    const tap = (screen, panel, at = null) => {
      const row = (router.rowsOf(screen) ?? []).find((r) => r.panel === panel);
      assert.ok(row, `router row ${screen}/${panel}`);
      const x = row.rect.x + (at ? at.x : Math.floor(row.rect.w / 2));
      const y = row.rect.y + (at ? at.y : Math.floor(row.rect.h / 2));
      router.press(x, y);
      return router.release(x, y);
    };
    // One play-loop frame of the subs drain (boot.js): sound fx -> PlayUISoundFx,
    // popup fx -> ShowCommonPopup(type, text) through the router.
    const tick = () => {
      const n = m.roP5SubsTick(router.vmViewOf('subs'));
      router.vmSetView('subs', n);
      for (const f of n.fx) {
        if (f.type === 'sound') played.push(f.id);
        else if (f.type === 'popup') assert.equal(router.showScriptPopup(f.popupType, f.text, 0, 'subs').opened, true); // the boot drain owner tag
      }
      return n;
    };
    const stack = () => router.stackOf().map((f) => f.screen);
    assert.equal(router.vmOpen('subs', {
      idx: 0, n: 384, clueTexts: ['a', 'B', 'c', 'd', 'e'], clueAns: [0, 1, 0, 0, 0], answer: 1, meter: 2,
    }).opened, true);
    router.vmSetView('subs', m.roP5SubsReveal(m.roP5SubsSetQuestion(router.vmViewOf('subs'), 0, 'Q', 385, 386, 2), 5));
    // PressEachClue @0x180a14 (state 4, clue < shown) -> state 5 by a real release.
    tap('subs', 'pnlClue_00');
    assert.equal(router.vmViewOf('subs').stage, 'highlight');
    tap('subs', 'pnlClue_01'); // state 5 != 4: the gate @0x180a1c-22 drops it
    assert.equal(router.vmViewOf('subs').selected, 0, 'a tap during state 5 does not re-select');
    let n = null;
    for (let i = 0; i < 20; i += 1) n = tick();
    assert.equal(n.stage, 'confirm', 'state 5 (10 f) + state 6 (10 f) -> state 11');
    assert.deepEqual(stack(), ['subs', 'popup'], 'ShowCommonPopup(1) @0x180326 stacks form 8 over form 0x22');
    assert.deepEqual(router.rowsOf('subs'), [], 'no subs rows while the confirm popup is up');
    assert.deepEqual(played, [0x50], 'SetCommonType(1) open sound @0x12ed5e');
    // NO -> CommonPopup SelectYesNo(0): sound 82 @0x12e424, SetDead, Subs SetSubsState(4,0) @0x180ade.
    tap('popup', 'RightButton');
    assert.deepEqual(stack(), ['subs']);
    assert.equal(router.vmViewOf('subs').stage, 'answer');
    assert.deepEqual(played, [0x50, 82]);
    // Re-answer the same wrong clue and confirm YES.
    tap('subs', 'pnlClue_00');
    for (let i = 0; i < 20; i += 1) tick();
    assert.deepEqual(stack(), ['subs', 'popup']);
    tap('popup', 'LeftButton'); // the YES centre (A-01: anchored rest, no overlap)
    assert.deepEqual(stack(), ['subs']);
    let v = router.vmViewOf('subs');
    assert.equal(v.stage, 'film');
    assert.equal(v.correct, false, '[0x13a]=1 != [0x142]=0');
    assert.deepEqual(played, [0x50, 82, 0x50, 81, 0x54], 'popup YES 81 @0x12e424, then the wrong 0x54 @0x180acc');
    for (let i = 0; i < 10; i += 1) assert.equal(tick().stage, 'film');
    n = tick();
    assert.equal(n.stage, 'damage', 'the 11th film draw enters S9 @0x180936');
    assert.deepEqual(n.fx.filter((f) => f.type === 'subs-meter').map((f) => f.meter), [0], 'AddSubsDamage(2) at meter 2');
    for (let i = 0; i < 7; i += 1) assert.equal(tick().stage, 'damage');
    n = tick();
    assert.equal(n.stage, 'fail', 'the 8th poll with meter 0 -> SetSubsState(13,1) @0x18040c');
    assert.equal(played.at(-1), 0x70, 'S13 sound @0x18039c');
    assert.deepEqual(router.rowsOf('subs'), [], 'the [0x104] motion: [0x100] not yet shown, AllTouch inert');
    n = tick();
    assert.equal(n.phase, 'loop');
    assert.deepEqual(router.rowsOf('subs').map((r) => r.panel), ['pnlAllTouch']);
    tap('subs', 'pnlAllTouch'); // @0x180072-84 -> ChangeMotSpr(6,[0x108])
    v = router.vmViewOf('subs');
    assert.equal(v.phase, 'out');
    n = tick();
    assert.equal(n.stage, 'closed');
    assert.deepEqual(n.fx.map((f) => [f.type, f.verb ?? f.id]), [['vm-verb', 'resolveSubs'], ['run-event-script', 384]],
      'CloseSubs @0x180aec: SetDead first, then RunEventScript([0x11c])');
  });
});

/* ------------------------------ P5-FC QTE ---------------------------------- *
 * The form layer over the byte-settled verdict machine (EB §2): what the
 * player can SEE — press circle (radius per kind), countdown, gauge, and the
 * win/lose feedback — never a second opinion about who wins.
 * -------------------------------------------------------------------------- */
describe('rop5-ui P5-FC quick-time surface (form layer over the verdict machine)', () => {
  it('a tab tap inside the r=75 circle reads as WIN feedback and fires the win script id', async () => {
    const q = await import("../../../src/packs/rop5/ui/qte.js");
    const { createRoP5QteVerdict, stepRoP5QteVerdict } = await import("../../../src/packs/rop5/core/minigames/minigame.js");
    const machine = createRoP5QteVerdict(
      { win: 9001, lose: 9002 },
      { kind: 'tab', cx: 179, cy: 119, durations: { 0: 1, 1: 30, 2: 2, 3: 2 } },
    );
    let s = q.roP5QteSurface(machine);
    assert.equal(s.phase, 'appear');
    assert.deepEqual(s.refusals, [], 'tab needs no refusal: verdict + radius settled (@0x11d3d1/@0x11d402)');
    let m = stepRoP5QteVerdict(machine); // appear budget 1 -> enter Current
    m = stepRoP5QteVerdict(m); // frames 1 >= 1 -> CURRENT
    s = q.roP5QteSurface(m);
    assert.equal(s.phase, 'current');
    assert.equal(s.target.r, 75, 'tab radius @0x11d402 `movs r2,#0x4b`');
    assert.equal(s.timeLeftFrac, 1, 'budget 30, frames 0');
    const rows = q.roP5QteRows(s, 358, 239);
    assert.equal(rows[0].kind, 'qte-target');
    const act = q.roP5QteSurfaceActivate(s, rows[0], [179, 119]);
    assert.equal(act.fx[0].type, 'qte-press');
    assert.equal(act.fx[0].inside, true, 'circle test @0x11cd42 <= r^2');
    m = stepRoP5QteVerdict(m, { press: [179, 119] }); // -> Success
    s = q.roP5QteSurface(m);
    assert.equal(s.phase, 'win', 'state 2 = __UpdateState_Success @0x11d330');
    m = stepRoP5QteVerdict(m);
    m = stepRoP5QteVerdict(m);
    m = stepRoP5QteVerdict(m); // success budget 2 -> terminal code 5
    s = q.roP5QteSurface(m);
    assert.equal(s.finished, true);
    assert.equal(s.terminalCode, 5, 'win terminal @0x11cd11 >= [6] -> 5');
    assert.equal(s.fired, 9001, 'RunEventScript([qte+0x20]) @0x11e562-66');
    assert.equal(s.feedback, 'win');
    const plan = q.roP5QtePlan(s, 358, 239);
    assert.ok(plan.ops.some((o) => o.kind === 'band' && o.color === 0xff00ff00), 'the player sees the WIN band');
  });

  it('a mistimed tap in the r=140 circle shows LOSE, and the window marker only lights in [5,29]', async () => {
    const q = await import("../../../src/packs/rop5/ui/qte.js");
    const { createRoP5QteVerdict, stepRoP5QteVerdict } = await import("../../../src/packs/rop5/core/minigames/minigame.js");
    // enter CURRENT (appear budget 0 -> one step)
    let m = stepRoP5QteVerdict(createRoP5QteVerdict(
      { win: 7, lose: 8 },
      { kind: 'timing', cx: 200, cy: 120, durations: { 0: 0, 1: 40, 2: 2, 3: 2 } },
    ));
    let s = q.roP5QteSurface(m);
    assert.equal(s.phase, 'current');
    assert.equal(s.target.r, 140, 'timing radius @0x11d486 `movs r2,#0x8c`');
    assert.equal(s.windowActive, false, 'frames 0 < windowLo 5 (@0x11d4ee subs #5)');
    for (let i = 0; i < 5; i += 1) m = stepRoP5QteVerdict(m);
    s = q.roP5QteSurface(m);
    assert.equal(s.windowActive, true, 'frames 5 is the window floor (@0x11d4ee-4f2)');
    // a miss OUTSIDE the circle is not a verdict (@0x11d490): stays current
    m = stepRoP5QteVerdict(m, { press: [200, 500] });
    assert.equal(q.roP5QteSurface(m).phase, 'current', 'a tap outside r=140 is ignored');
    // an in-circle tap inside the window WINS
    m = stepRoP5QteVerdict(m, { press: [200, 120] });
    assert.equal(q.roP5QteSurface(m).phase, 'win', 'in-window tap @0x11d4ec->@0x11d4b0');
    // --- a separate machine proves the OUT-OF-WINDOW in-circle tap FAILS ---
    let mm = stepRoP5QteVerdict(createRoP5QteVerdict(
      { win: 7, lose: 8 },
      { kind: 'timing', cx: 200, cy: 120, durations: { 0: 0, 1: 40, 2: 2, 3: 2 } },
    ));
    mm = stepRoP5QteVerdict(mm, { press: [200, 120] }); // frames 1, in circle, before window
    assert.equal(q.roP5QteSurface(mm).phase, 'lose', 'an early in-circle tap is the mistime FAIL (@0x11d4be)');
    // --- and the plain timeout FAILS too ---
    let mt = stepRoP5QteVerdict(createRoP5QteVerdict(
      { win: 7, lose: 8 },
      { kind: 'timing', cx: 200, cy: 120, durations: { 0: 0, 1: 2, 2: 0, 3: 0 } },
    ));
    mt = stepRoP5QteVerdict(mt); // frames 1
    mt = stepRoP5QteVerdict(mt); // frames 2
    mt = stepRoP5QteVerdict(mt); // frames 2 >= budget 2 -> FAIL @0x11d464-6a
    mt = stepRoP5QteVerdict(mt); // fail budget 0 -> terminal 6
    const st = q.roP5QteSurface(mt);
    assert.equal(st.feedback, 'lose');
    assert.equal(st.fired, 8, 'RunEventScript([qte+0x22]) @0x11e572-76');
    assert.equal(st.terminalCode, 6, 'lose terminal @0x11cd29 -> 6');
  });

  it('rush/release with no positive bump rate: gauge stays 0, names missing rate, never wins', async () => {
    const q = await import("../../../src/packs/rop5/ui/qte.js");
    const { createRoP5QteVerdict, stepRoP5QteVerdict } = await import("../../../src/packs/rop5/core/minigames/minigame.js");
    const s = q.createRoP5QteSurface({ kind: 'rush', cx: 100, cy: 100, win: 1, lose: 2 }, {});
    assert.equal(s.gaugeFrac, 0);
    assert.ok(s.refusals.some((r) => /rop5-qte-rate-missing/.test(r)),
      'missing op-derived bumpPerFrame fails closed with rop5-qte-rate-missing');
    let m = stepRoP5QteVerdict(createRoP5QteVerdict(
      { win: 1, lose: 2 },
      { kind: 'rush', cx: 100, cy: 100, durations: { 0: 0, 1: 500 } },
    ));
    for (let i = 0; i < 60; i += 1) m = stepRoP5QteVerdict(m, { press: [100, 100] });
    const fs = q.roP5QteSurface(m);
    assert.equal(fs.finished, false, 'bump 0 never fills the 288 gauge — an honest non-win');
    assert.equal(fs.gaugeFrac, 0);
  });

  it('the host centre + the op-derived rate make the rush readable AND winnable (P5-HC, @0x11cfbc/@0x11cd74/@0x11d72e-3a)', async () => {
    const q = await import("../../../src/packs/rop5/ui/qte.js");
    const { createRoP5QteVerdict, stepRoP5QteVerdict } = await import("../../../src/packs/rop5/core/minigames/minigame.js");
    // Exactly the machine the [p5-HA] boot arm builds once the host
    // `qteCenter` answers the collision centre ([elem+0xc]/[+0x10], art leg
    // @0x11d6f2) and the installer feeds the op-derived rate 288/u16@10:
    const m0 = createRoP5QteVerdict(
      { win: 9100, lose: 9200 },
      { kind: 'rush', cx: 260, cy: 200, durations: { 0: 0, 1: 1000, 2: 2, 3: 2 }, bumpPerFrame: 96 },
    );
    let s = q.roP5QteSurface(m0);
    assert.equal(s.pressRefused, null, 'the host centre settles the press geometry — the refusal clears');
    assert.deepEqual(s.refusals, [], 'centre + positive rate: NOTHING left to refuse ([p5-HC]: the rate claim was stale)');
    assert.equal(s.target.r, 140, 'rush collision radius @0x11cfbc `movs r2,#0x8c`');
    assert.equal(s.target.x, 260);
    assert.equal(s.target.y, 200);
    const rows = q.roP5QteRows(s, 358, 239);
    assert.equal(rows[0].kind, 'qte-target');
    assert.deepEqual({ x: rows[0].rect.x, y: rows[0].rect.y, w: rows[0].rect.w, h: rows[0].rect.h },
      { x: 120, y: 60, w: 238, h: 179 }, 'the row IS the clamped bbox of the winning circle');
    const act = q.roP5QteSurfaceActivate(s, rows[0], [260, 200]);
    assert.equal(act.fx[0].type, 'qte-press');
    assert.equal(act.fx[0].inside, true, 'the centre point passes the engine test @0x11cd42');
    let m = stepRoP5QteVerdict(m0); // APPEAR budget 0 -> CURRENT
    m = stepRoP5QteVerdict(m, { press: [260, 200] }); // gauge 96
    m = stepRoP5QteVerdict(m, { press: [260, 200] }); // gauge 192
    s = q.roP5QteSurface(m);
    assert.equal(s.gaugeFrac, 192 / 288, 'the gauge bar reads [elem+0x36]/288 (@0x11cd74 `cmp r2,#0x120`)');
    assert.equal(s.feedback, null, 'no verdict while the gauge runs');
    for (let i = 0; i < 8 && !m.finished; i += 1) m = stepRoP5QteVerdict(m, { press: [260, 200] });
    s = q.roP5QteSurface(m);
    assert.equal(s.finished, true);
    assert.equal(s.terminalCode, 5, 'gauge 288 arms Success (return 8) -> terminal code 5 @0x11cd11');
    assert.equal(s.fired, 9100, 'win script [qte+0x20] @0x11e562-66');
    assert.equal(s.feedback, 'win', 'the player SEES the win');
    const plan = q.roP5QtePlan(s, 358, 239);
    const circle = plan.ops.find((o) => o.kind === 'circle');
    assert.equal(circle.r, 140, 'the DRAWN circle is the collision circle: same centre, same radius');
    assert.ok(plan.ops.some((o) => o.kind === 'band' && o.color === 0xff00ff00), 'the WIN band @0x11e562-76');
  });

  it('the plan pins the engine dim (alpha 0x3c @0x11df1c-22) and the target circle cite', async () => {
    const q = await import("../../../src/packs/rop5/ui/qte.js");
    const s = q.createRoP5QteSurface({ kind: 'tab', win: 1, lose: 2, xPct: 50, yPct: 50 }, { surfaceW: 358, surfaceH: 239 });
    assert.equal(s.target.x, 179, 'trunc(50*358/100) @0x11e072-98');
    assert.equal(s.target.y, 119);
    const plan = q.roP5QtePlan(s, 358, 239);
    const dim = plan.ops[0];
    assert.equal(dim.color, 0xff000000);
    assert.ok(Math.abs(dim.alpha - 60 / 100) < 1e-6, 'ROP5_QTE_DIM_ALPHA 0x3c (60%)');
    const circle = plan.ops.find((o) => o.kind === 'circle');
    assert.equal(circle.r, 75);
    assert.match(circle.addr, /0x11cd42/);
  });

  it('a surface with no attributed centre or unknown kind refuses honestly and never throws', async () => {
    const q = await import("../../../src/packs/rop5/ui/qte.js");
    const s = q.createRoP5QteSurface({ kind: 'timing', win: 1, lose: 2 }, { surfaceW: 358, surfaceH: 239 });
    assert.equal(s.target, null);
    assert.match(s.pressRefused, /rop5-qte-press-geometry-unsettled/);
    const rows = q.roP5QteRows(s, 358, 239);
    assert.equal(rows[0].kind, 'qte-notarget');
    const r = q.roP5QteSurfaceActivate(s, rows[0], [10, 10]);
    assert.equal(r.fx[0].type, 'refusal', 'data, not a throw');
    const slide = q.createRoP5QteSurface({ kind: 'slide', win: 1, lose: 2 }, { cx: 100, cy: 100 });
    assert.deepEqual(slide.refusals, [], 'active QTE kinds carry no legacy verdict refusal when geometry is settled');
    const unk = q.createRoP5QteSurface({ kind: 'bogus-qte', win: 1, lose: 2 }, { cx: 100, cy: 100 });
    assert.deepEqual(unk.refusals, ['rop5-qte-unknown-kind:bogus-qte']);
  });
});
});
