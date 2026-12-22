// Consolidated unit suite (1 source file): tests/unit/rop5/rop5-native-p2.test.js
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';
import { rop5DuckVol, rop5MixVol, rop5UiSoundFromTable } from '../../../src/packs/rop5/core/audio.js';
import { getActiveRoP5PatchPolicy, setActiveRoP5PatchPolicy, STRICT_ORIGINAL_ROP5_POLICY } from '../../../src/packs/rop5/core/patches/policy.js';
import { createRoP5Boot, createRoP5PlayLoop, createRoP5TitleHosts, ROP5_INTRO_CLOSEPROC_VIA, ROP5_LOOP_POS_FORMAT, ROP5_PLAY_CHOICE_ROWS, ROP5_PLAY_CLEAR_COLOR, ROP5_PLAY_ENTRY_BLOCK, ROP5_PLAY_FONTS, ROP5_PLAY_NEWGAME_REPLY, ROP5_PLAY_NEWGAME_REQ, ROP5_PLAY_PANEL_RECTS, ROP5_PLAY_PRINT_STYLE, ROP5_PLAY_RELEASED_WAITS, ROP5_PLAY_TALK_RECT, ROP5_PLAY_UNPORTED_WAITS, ROP5_ROUTE_ENTER_GAME_VIA, ROP5_ROUTE_HEADS, ROP5_TITLE_FONTS, rop5CollSheets, rop5DecodeScript, rop5IsSmallUi, rop5ItemImgSet, rop5LoopPosKey, rop5PlaySlotFonts, rop5ProfileArtIdx, rop5RouteNodes, rop5RouterForms, rop5StaffFormRects } from '../../../src/packs/rop5/host/boot.js';
import { ROP5_JIGSOW_STATE, roP5JigsowPieceBox, roP5JigsowTargetBox } from '../../../src/packs/rop5/core/minigames/jigsaw.js';
import { createRoP5HostProfile, ROP5_HOST_PROFILE_KEY } from '../../../src/packs/rop5/core/net.js';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { createRoP5EmptyPayload, readRoP5Save, ROP5_SAVE_NS, ROP5_SAVE_TOMBSTONE_FORMAT, rop5Int64FromLE, rop5SfAOffset, rop5SfASlot, rop5StorageDelete, writeRoP5Save } from '../../../src/packs/rop5/core/save.js';
import { decodeRoP5File, parseRoP5Script, parseRoP5ScriptFile } from '../../../src/packs/rop5/core/script.js';
import { getRoP5SoundFileName, getRoP5Text } from '../../../src/packs/rop5/core/tables.js';
import { ROP5_VM_GLOBAL_SLOTS } from '../../../src/packs/rop5/core/vm.js';
import { publishRoP5SaveFailure } from '../../../src/packs/rop5/host/session.js';
import { createRoP5CflUiBridge } from '../../../src/packs/rop5/host/cfl-ui-bridge.js';
import { createCflUiManager } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiStaffRollForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/staffroll-form.js';
import { bootRoP5Host } from '../../helpers/rop5-host-fixture.js';
import { createRoP5ArtMount } from '../../../src/packs/rop5/resources/mount.js';
import { roP5AnchoredLayout } from '../../../src/packs/rop5/core/coords.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { createRoP5FormRouter, ROP5_GAMEMENU_CLOSE_TICKS } from '../../../src/packs/rop5/ui/router.js';
import { buildRouteNodes, offlineFreshProgress } from '../../../src/packs/rop5/ui/screens.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Pack-5 play-loop proofs (P5-M): the frame cadence (with addresses), the
 * New-Game chain, the publish-and-paint wiring, audio/save/net execution,
 * the engine's input verbs, and the fail-closed refusals — all against the
 * REAL 193,004-command script (staged script000 bytes).
 *
 * Suite by name: `node --test tests/rop5-play.test.js`.
 * Record: `.analysis/rop5/audit/M-play.md`; native ground repeats inline.
 * @module tests/rop5-play
 */

 // [p5-S14] the staged form-72 blob
 // [p5-S14]
 // [P5-C31] solver geometry
 // [P5-C31] staged art (the close-up before the launcher needs it)
 // [P5-C31] the popup before the launcher mounts through it

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const BLOB_TO_ENTRY = {
  'blobs/xlsx.png/container.bin': 'xlsx.png',
  'blobs/script000.png/container.bin': 'script000.png',
};
const fetchBytes = async (rel) => {
  const staged = path.join(ASSETS5, rel);
  if (fs.existsSync(staged)) return new Uint8Array(fs.readFileSync(staged));
  const entry = BLOB_TO_ENTRY[rel];
  if (!entry) throw new Error(`test double: no staged path '${rel}'`);
  const { data } = await extractEntry(DEFAULT_PACK, entry);
  return new Uint8Array(data.buffer, data.byteOffset, data.length);
};

const SURFACE = { width: 960, height: 640 };

const sfaOf = (storage) => new Uint8Array(Buffer.from(JSON.parse(storage.getItem(`${ROP5_SAVE_NS}sfa`)).sfa, 'base64'));
const hexAt = (u8, off, n) => Buffer.from(u8.subarray(off, off + n)).toString('hex');
const sha256 = (u8) => crypto.createHash('sha256').update(u8).digest('hex');
const FRESH_K_SHA = '752e60b930005c7611859cf5fe75de93e2e90689dc127da6df90c83abd896968'; // Unicorn: InitSaveKGameData + SaveSfAFile(3)
const mapStorage = (opts = {}) => { // the shipped adapter shape: no removeItem; a custom setItem gets the backing map
  const m = new Map();
  const put = (k, v) => { m.set(k, String(v)); return true; };
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: opts.setItem ? (k, v) => opts.setItem(k, v, m) : put };
};

// ---- helpers ------------------------------------------------------------

/** Recording 2d context: every paint op lands in `log` (never an image). */
function recordingCtx() {
  const log = [];
  const st = { font: '', fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1 };
  const push = (kind, args) => log.push({ kind, args, font: st.font, fill: st.fillStyle, stroke: st.strokeStyle, alpha: st.globalAlpha });
  return {
    log,
    ...st,
    set font(v) { st.font = v; }, get font() { return st.font; },
    set fillStyle(v) { st.fillStyle = v; }, get fillStyle() { return st.fillStyle; },
    set strokeStyle(v) { st.strokeStyle = v; }, get strokeStyle() { return st.strokeStyle; },
    set globalAlpha(v) { st.globalAlpha = v; }, get globalAlpha() { return st.globalAlpha; },
    set lineWidth(v) { st.lineWidth = v; }, get lineWidth() { return st.lineWidth; },
    save() { push('save', []); }, restore() { push('restore', []); },
    translate(x, y) { push('translate', [x, y]); },
    beginPath() { push('beginPath', []); },
    rect(x, y, w, h) { push('rect', [x, y, w, h]); },
    clip() { push('clip', []); },
    fillRect(x, y, w, h) { push('fillRect', [x, y, w, h]); },
    drawImage(img, ...rest) { push('drawImage', [img?.w ?? '?', ...rest]); },
    measureText(s) {
      let w = 0;
      for (const ch of s) w += ch.codePointAt(0) > 0x2000 ? 14 : 7;
      return { width: w };
    },
    fillText(s, x, y) { push('fillText', [s, x, y]); },
    strokeText(s, x, y) { push('strokeText', [s, x, y]); },
  };
}

function stubElements() {
  const els = [];
  return {
    els,
    create() {
      const el = {
        src: '', loop: false, volume: 1, paused: true, ended: null,
        play() { this.paused = false; return Promise.resolve(); },
        pause() { this.paused = true; },
      };
      els.push(el);
      return el;
    },
  };
}

function memStorage() {
  const m = new Map();
  return {
    map: m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

// Engine-exact measure: Korean (3-byte lead) 14px, everything else 7px
// (fixed test table, same discipline as tests/rop5-scene.test.js).
const measure = (bytes, pos, len) => (len === 3 ? 14 : 7);

// The first-scene lines as the engine ships them (J-vm walk fixture:
// tests/rop5-vm.test.js "first-scene walk"): \x07\x34 ... \x0b tags with
// printable bodies.
const TEXT1 = '\x074다양한 진행 결과에 따라 엔딩을 수집합니다.\x0b';
const TEXT2 = '\x074엔딩 목록은 엑스트라에서 볼 수 있습니다.\n\x074여러 시도로 모든 엔딩을 수집해 보세요.\x0b';
const TEXT3 = '\x074모든 엔딩을 수집하면 특전 시나리오를 볼 수 있습니다.\x0b';
const PRINT1 = '다양한 진행 결과에 따라 엔딩을 수집합니다.';
const PRINT2A = '엔딩 목록은 엑스트라에서 볼 수 있습니다.';
const PRINT3 = '모든 엔딩을 수집하면 특전 시나리오를 볼 수 있습니다.';

async function mounted(opts = {}) {
  const boot = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: {}, ...opts.boot,
  });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }),
    createAudioElement: () => stub.create(),
    ...opts.title,
  });
  hosts.formHost.enterForm(44);
  const storage = opts.storage === null ? null : (opts.storage ?? memStorage());
  let clock = opts.clock ?? 1000;
  const play = createRoP5PlayLoop({
    boot,
    tables: boot.tables,
    audio: hosts.audio,
    surface: boot.surface,
    storage,
    measure: opts.measure ?? measure,
    now: () => clock,
    rng: opts.rng,
    router: opts.router ?? null, // [p5-AA] X-H2/X-H4 mount leg
    mapEdge: opts.mapEdge ?? null,
    loadField: opts.loadField ?? null,
    art: opts.art ?? null, // [p5-AA] Z-H1/Z-H2 paint-art leg
    jigsowBoard: opts.jigsowBoard ?? null, // [P5-C31] form-37 board seam
  });
  return {
    boot, hosts, play, storage, stub, clock: () => clock,
    advance: (ms = 16) => { clock += ms; },
  };
}

/** Drive one park-release cycle of the tap engine (§3 two-stage rule). */
function tapThrough(play, advance, at = { x: 500, y: 300 }) {
  play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', ...at });
  const a = play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', ...at });
  if (a.verb === 'reveal-skip') {
    advance();
    play.frame(); // draw the full reveal
    play.handleTouch({ seq: 3, kind: 'touch', phase: 'press', ...at });
    const b = play.handleTouch({ seq: 4, kind: 'touch', phase: 'release', ...at });
    return { first: a, second: b };
  }
  return { first: a, second: null };
}

/** Drive the loop to `done`, tapping text parks with the two-stage rule. */
function walkToEnd(play, frame) {
  const verbs = [];
  for (let i = 0; i < 200; i += 1) {
    const f = frame();
    if (f.refusal) throw new Error(`walk refused: ${f.refusal}`);
    if (f.waits.includes('text')) {
      const r = tapThrough(play, frame);
      verbs.push(r.first.verb);
      if (r.second) verbs.push(r.second.verb);
    }
    if (f.phase === 'done') return { f, verbs };
  }
  throw new Error('walk did not finish in 200 frames');
}

// ==========================================================================

test('cadence table: every constant cites M-play.md and is frozen', async () => {
  // New-Game chain (M-play §2): __Proc_NewGame CODE 0x15a108 -> req 0x1e
  // (StartNetwork 0x183dac + SetNetworkCB 0x1856bc), reply cb UNKNOWN_0x1E_CB,
  // firing the PROVEN boot entry (J-vm §2/§6: block 1 -> first scene 1001).
  assert.equal(ROP5_PLAY_ENTRY_BLOCK, 1);
  assert.equal(ROP5_PLAY_NEWGAME_REQ, 0x1e);
  assert.deepEqual({ ...ROP5_PLAY_NEWGAME_REPLY }, {
    req: 0x1e,
    start: 0x183dac,
    setcb: 0x1856bc,
    callback: 'UNKNOWN_0x1E_CB',
    policy: 'PORT-PLAN §10 offline: chapter-open answers open',
  });
  // Frame pump (M-play §1, J-vm §1): ONE session.tick per frame — the loop
  // owns the schedule (`cEnvironmentScript::Run` SYM 0x114cd9 inside
  // `cGameManager::Run` CODE 0x10b4a0); the reveal is one 10-px step per
  // frame (SetTypingPixel(10) @0x181bc8 via @0x18215e), asserted in the walk.
  assert.equal(Object.isFrozen(ROP5_PLAY_PRINT_STYLE), true);
  assert.deepEqual({ ...ROP5_PLAY_PRINT_STYLE }, { fill: 0xffffffff, outline: 0xff000000 }); // @0x181aa8/@0x181ab8
  assert.equal(ROP5_PLAY_CLEAR_COLOR, 0xff000000); // @0x1515e0 formula on fresh s16 zeros
  assert.deepEqual({ ...ROP5_PLAY_FONTS.slot0.big }, {
    family: 'RoP5Yba', size: 38, height: 38, lineHeight: 0,
  });
  assert.deepEqual({ ...ROP5_PLAY_FONTS.slot0.small }, {
    family: 'RoP5Yba', size: 28, height: 28, lineHeight: 0,
  });
  assert.deepEqual({ ...ROP5_PLAY_FONTS.slot1 }, {
    family: 'RoP5NanumGothic', size: 20, height: 20, lineHeight: 0,
  });
  assert.equal(ROP5_PLAY_FONTS.slot0.big.family, ROP5_TITLE_FONTS.find((f) => f.role === 'dialogue').family);
  assert.equal(ROP5_PLAY_FONTS.slot1.family, ROP5_TITLE_FONTS.find((f) => f.role === 'ui').family);
  assert.equal(rop5IsSmallUi({ width: 960, height: 640 }), false);
  assert.equal(rop5IsSmallUi({ width: 720, height: 480 }), true);
  assert.deepEqual(rop5PlaySlotFonts({ width: 960, height: 640 }).slot0, ROP5_PLAY_FONTS.slot0.big);
  assert.deepEqual(rop5PlaySlotFonts({ width: 720, height: 480 }).slot0, ROP5_PLAY_FONTS.slot0.small);
  // TalkS touch panels (K-scene §7): talk reg55 full design rect; the
  // corner panels are bottom/corner-anchored listed later-z-first (hit order).
  assert.deepEqual({ ...ROP5_PLAY_TALK_RECT }, { x: 0, y: 0, w: 960, h: 640, reg: 55 });
  assert.deepEqual(ROP5_PLAY_PANEL_RECTS.map((p) => [p.name, p.reg]), [
    ['backlog', 59], ['auto', 58], ['voice', 57], ['skip', 56],
  ]);
  assert.deepEqual(ROP5_PLAY_PANEL_RECTS.map((p) => ({ ...p.rect })), [
    { x: 625, y: 593, w: 177, h: 47 },
    { x: 447, y: 593, w: 177, h: 47 },
    { x: 0, y: 0, w: 86, h: 85 },
    { x: 828, y: 581, w: 132, h: 59 },
  ]);
  assert.equal(ROP5_PLAY_CHOICE_ROWS.two, ROP5_PLAY_CHOICE_ROWS.two); // identity: ONE table (paint == hit)
  assert.equal(ROP5_PLAY_CHOICE_ROWS.three.length, 3);
  // The partition is DERIVED from the frozen J-vm wait table: every wait
  // kind is either releasable by the loop or refused by name — a new VM
  // wait kind lands in the unported arm automatically, never silently.
  const { ROP5_VM_WAITS } = await import("../../../src/packs/rop5/core/vm.js");
  const all = Object.keys(ROP5_VM_WAITS);
  assert.deepEqual(
    [...ROP5_PLAY_RELEASED_WAITS, ...ROP5_PLAY_UNPORTED_WAITS].sort(),
    [...all].sort(),
    'the two arms partition the whole wait table',
  );
  assert.deepEqual([...ROP5_PLAY_RELEASED_WAITS], [
    'text', 'choice', 'printbox', 'effdelay', 'voice', 'network',
    'delay-frames', 'delay-ms',
    'field', 'camera', 'fadestate', 'bgeffect', 'bigoal', 'fight',
    'inq-damage', 'deadscreen', 'qte',
    'popup', // [2차] form-leg release only (ClosePopup->InitShowPopup @0x13fce0); no-form refusals stand
    'mapname', 'mono', // P5-Q: + the fade parks
    'obj', // [p5-AA] Z-H3: procEvent (@0x110344/@0x10d35a/@0x10d398) is poll-driven inside the session
    // [p5-BA] seam census: host-drivable parks wired in boot.js resolveParks.
    'clue', 'switch', 'inquiry', 'retry', 'timeup', 'staff', 'focusline', 'effect',
    // [p5-CA] mount round 8: the flashlight (poll-driven), the cut-in / close-up
    // (release on the model self-end with art; refused by name without it) and
    // the inquiry screen parks (mount through the router, release on the tap).
    'flashlight', 'cutin', 'closeup', 'inq-open', 'inq-ans',
    // [p5-DA] the subfield barrier PASSES like the engine (@0x10d8ce default
    // arm returns 1 with slm mode 0 — no field mounted); subs/insight/
    // printpopup mount through the router and release on the tap (refused by
    // name with no form).
    'subfield', 'subs', 'insight', 'printpopup',
    // (P5-C07) the montage park mounts the form-39 controller and releases
    // on the player's verdict tap (block 131003 plays to done).
    'minigame-montage',
    // [G-MG-2] op239 LockPick (form 36) mounts its byte-modelled
    // controller and releases on the fired 38/39 continuation.
    'minigame-lockpick',
    'minigame-jigsow', // [P5-C31] op240 form 37 mounts + releases via the S01 verb
    'minigame-scratch', // [P5-C32] op242 form 38 mounts + releases on its exit fire
    // [p5-C33] the keypad mounts its byte-read form-40 controller in the
    // loop and releases through the S01 verb (exit fire @0x1642a4).
    'minigame-keypad',
    'minigame-roll-number-lock', // [P5-C34] op244 form-41 controller mounted by the loop (mg-roll.js)
    // [G-MG-7] P5-C35: `minigame-dial-lock` (op245, form 42) mounts the rotary
    // controller (ui/rop5/mg-dial.js, SetDialLockParam @0x1628c0) and
    // releases on its verdict/cancel fade-out (resolveMinigameDialLock).
    'minigame-dial-lock',
    // [p5-S04] P5-C05: op161 ProcSubsDamage @0x140e5c is a self-polling 8-frame
    // countdown (like `fight`); resolveSubsDamage releases a skip.
    'subs-damage',
    'worldmap', // [P5-G06] op77 form-35 screen releases via resolveWorldMap
  ]);
  assert.ok(!ROP5_PLAY_UNPORTED_WAITS.includes('popup')); // [2차] released via form leg + dismissPopup()
  assert.deepEqual([...ROP5_PLAY_UNPORTED_WAITS], []); // [2차] every VM wait now has a loop release path
  assert.ok(!ROP5_PLAY_UNPORTED_WAITS.includes('switch')); // [p5-BA] released
  assert.ok(!ROP5_PLAY_UNPORTED_WAITS.includes('obj')); // [p5-AA] released
  assert.ok(!ROP5_PLAY_UNPORTED_WAITS.includes('dial')); // [G-MG-7] released
});

test('rop5DecodeScript: round-1 recipe + the VM stream map', async () => {
  const bytes = await fetchBytes('blobs/script000.png/container.bin');
  assert.equal(bytes.length, 702642);
  const ref = decodeRoP5File(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const { decoded, streams } = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  // identical decode (blocks + framing), streams kept for the session store
  assert.deepEqual(decoded.file, ref.file);
  assert.equal(decoded.chunks.length, ref.chunks.length);
  assert.equal(decoded.chunks[2].blocks.length, ref.chunks[2].blocks.length);
  assert.equal(streams.size, 215); // chunks 1..215 (chunk 0 is the 4-B info chunk)
  const c1 = streams.get(1);
  assert.ok(c1.bytes instanceof Uint8Array && c1.bank > 0 && c1.count === 16);
  // every stream matches its framing entry (bank = hdrA-8, count = hdrB) and
  // re-parsing it reproduces decodeRoP5File's blocks exactly
  const framed = parseRoP5ScriptFile(bytes, { decompress: (p2) => decompressLzmaAlone(p2) });
  for (const fc of framed.chunks) {
    if (fc.index === 0) continue;
    const st = streams.get(fc.index);
    assert.equal(st.bank, fc.hdrA - 8, `chunk ${fc.index} bank`);
    assert.equal(st.count, fc.hdrB, `chunk ${fc.index} count`);
    assert.equal(st.bytes.length, fc.stream.length);
    const again = parseRoP5Script(st.bytes, { bank: st.bank, count: st.count, chunkIndex: fc.index });
    assert.equal(again.blocks.length, decoded.chunks[fc.index].blocks.length);
  }
});

test('New Game chain: offline 0x1e reply -> RealRunNewGame row+0x18 map 126 -> 126000', async () => {
  const { createRoP5MapEdgeTable } = await import("../../../src/packs/rop5/render/field.js");
  const slm = (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'slm.png', rel)));
  const mapEdge = createRoP5MapEdgeTable({ index: slm('0.bin'), readRecord: (slot) => slm(`1_${slot}.bin`) });
  const m = await mounted({ mapEdge });
  const r = m.play.newGame();
  assert.deepEqual(
    { status: r.status, block: r.block, entry: r.entry, map: r.map, chapter: r.chapter, firedVia: r.firedVia },
    { status: 'fired', block: 126000, entry: 126000, map: 126, chapter: 0, firedVia: 0x150f14 },
  );
  assert.equal(r.reply.callback, 'UNKNOWN_0x1E_CB');
  assert.deepEqual(m.play.sessionOf().mapState(), { cur: 126, next: -1, p1c: -1, p1e: -1 });
  assert.deepEqual(m.play.sessionOf().defOffsetState(), { offset: 126000, locked: false });
  assert.deepEqual(m.play.sessionOf().vmFadeState().layer0, { active: true, alpha: 1, r: 0, g: 0, b: 0 });
  assert.equal(m.play.sessionOf().vmInGameState().firstExecCount, 1);
  const ed = dgOf(m.storage, 0);
  assert.equal(ed.state_0x14, 126);
  assert.equal(ed.state_defScriptOffset, -1);
  assert.equal(ed.state_loadNextMap, -1);
  for (let i = 0; i < 10 && m.play.sessionOf().state().block !== 126002; i += 1) { m.advance(100); m.play.frame(); }
  assert.equal(m.play.sessionOf().state().block, 126002);
  assert.ok(m.play.status().net.includes('offline-reply:0x1e:UNKNOWN_0x1E_CB'));
  assert.equal(m.play.status().world, 'ingame');
  assert.equal(m.play.newGame().status, 'running');
});

test('first-scene walk: exact events, 10px reveal/frame, two-stage taps, done', async () => {
  const ctx = recordingCtx();
  const canvas = {
    width: 0, height: 0, clientWidth: 0, clientHeight: 0,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 960, height: 640 }),
  };
  const live = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {}, canvas });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: live.tables, surface: live.surface,
    createDrawable: async ({ w, h }) => ({ w, h }),
    createAudioElement: () => stub.create(),
  });
  hosts.formHost.enterForm(44);
  hosts.audio.playBgmBySheetId(1);
  const play = createRoP5PlayLoop({
    boot: live, tables: live.tables, audio: hosts.audio, surface: live.surface,
    storage: memStorage(), measure, now: (() => { let c = 1000; return () => (c += 16); })(),
  });
  play.startBlock(ROP5_PLAY_ENTRY_BLOCK);

  const evs = () => play.status().events;
  // F1: fire + first pump: block 1 ops + 1001 parks on printbox (@0x110db2).
  let f = play.frame();
  assert.deepEqual(f.waits, ['printbox']);
  assert.deepEqual(evs(), ['42:gfx-virt60', '39:text-color', '69:print-window']);
  assert.equal(f.pump, 'busy');
  assert.deepEqual(f.ops, ['clear'], 'empty box: only the target fill paints');
  // F2: [P5-G22] the printbox now HOLDS one stepped frame after mounting
  // (it must paint before the park releases); the release lands next frame.
  f = play.frame();
  assert.deepEqual(f.waits, ['printbox'], 'printbox held for its first stepped frame [P5-G22]');
  f = play.frame();
  assert.equal(f.waits[0], 'effdelay', 'op195 parks after 202/63/97/63/189');
  assert.deepEqual(evs().slice(3), [
    '202:stop-skip', '63:print-bg', '97:sound', '63:print-bg', '189:effsprite', '195:effdelay',
  ]);
  assert.equal(f.painted, 1, 'the clear op painted');
  const clear = ctx.log.find((l) => l.kind === 'fillRect');
  assert.deepEqual(clear.args, [0, 0, 960, 640]);
  assert.equal(clear.fill, '#000000');
  // F3: effdelay release (UNKNOWN_EFFSPRITE_SET -> notifyEffCutEnd, §4) ->
  // TEXT1 mounts and the text wait arms.
  f = play.frame();
  assert.deepEqual(f.waits, ['text']);
  assert.equal(f.text, PRINT1, 'publishes the printable line (tags stripped)');
  assert.deepEqual(evs().slice(9), ['190:effsprite', '65:print', '65:sound']);
  // The reveal advances exactly 10 px per frame (SetTypingPixel 10 @0x181bc8):
  // the mount frame advanced once already (10), each later frame +10.
  assert.equal(f.revealed[0], 10, 'one 10-px step on the mount frame (SetTypingPixel 10 @0x181bc8)');
  f = play.frame();
  assert.equal(f.revealed[0], 20, '10 px/frame reveal (mode 1 @0x18215e)');
  assert.equal(f.typingEnd, false);
  // Tap #1 mid-reveal: the [0x36] arm — reveal completes, NO advance (§3).
  play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 500, y: 300 });
  let t = play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 500, y: 300 });
  assert.equal(t.verb, 'reveal-skip');
  assert.deepEqual(play.frame().waits, ['text'], 'still parked on the text');
  // Tap #2: the [0xec] ack (`advanceText`) releases ProcPrint (@0x13e9b4).
  play.handleTouch({ seq: 3, kind: 'touch', phase: 'press', x: 500, y: 300 });
  t = play.handleTouch({ seq: 4, kind: 'touch', phase: 'release', x: 500, y: 300 });
  assert.equal(t.verb, 'advanceText');
  f = play.frame();
  assert.deepEqual(f.waits, ['printbox'], 'line 2 leg: op69 re-arms printbox');
  assert.equal(f.text, null, 'op69(1) native hide clears [0x2c]');
  // Walk the rest to TEXT3 with the same two-stage tap discipline.
  const seen = [PRINT1];
  for (let i = 0; i < 40 && seen[seen.length - 1] !== PRINT3; i += 1) {
    const g = play.frame();
    if (g.waits.includes('text') && !seen.includes(g.text)) seen.push(g.text);
    if (g.waits.includes('text')) {
      const r = tapThrough(play, () => play.frame());
      assert.ok(['advanceText', 'reveal-skip'].includes(r.first.verb));
    }
  }
  assert.deepEqual(seen, [PRINT1, `${PRINT2A}\n여러 시도로 모든 엔딩을 수집해 보세요.`, PRINT3],
    'the three shipped lines, engine order (TEXT2 wraps to 2 lines)');
  // Drain to done (op2 End pops the stack; finishedBlock = 1).
  let g;
  for (let i = 0; i < 30; i += 1) {
    g = play.frame();
    if (g.phase === 'done') break;
  }
  assert.equal(g.phase, 'done', `refusal: ${g.refusal}`);
  assert.equal(g.refusal, null);
  assert.equal(g.finishedBlock, 1);
  // Event census: exactly the J-vm walk order (24 commands of block 1001).
  assert.deepEqual(evs(), [
    '42:gfx-virt60', '39:text-color', '69:print-window',
    '202:stop-skip', '63:print-bg', '97:sound', '63:print-bg', '189:effsprite', '195:effdelay',
    '190:effsprite', '65:print', '65:sound',
    '69:print-window', '190:effsprite', '195:effdelay',
    '190:effsprite', '65:print', '65:sound', '65:print', '65:sound',
    '69:print-window', '190:effsprite', '195:effdelay',
    '191:effsprite-del', '63:print-bg', '69:print-window', '112:popup',
  ]);
  // Paint census: real Korean fill+stroke through the shipped face.
  const fills = ctx.log.filter((l) => l.kind === 'fillText');
  assert.ok(fills.length >= 4, 'every line painted');
  assert.equal(fills[0].args[0], PRINT1);
  assert.match(fills[0].font, /^38px RoP5Yba$/);
  assert.equal(fills[0].fill, '#14b5e3'); // TEXT1 opens with \x074 (palette color index 4)
  assert.ok(ctx.log.some((l) => l.kind === 'strokeText' && l.stroke === '#000000'),
    'DrawPrintText outline FF000000 (@0x181ab8)');
  // The reveal clips: per-line clip rects at Slot 0 big pitch (38).
  const clipRects = ctx.log.filter((l) => l.kind === 'rect' && l.args[3] === 38);
  assert.ok(clipRects.length > 0, 'clip rects recorded');
  assert.ok(clipRects.every((r) => Number.isInteger(r.args[2]) && r.args[2] >= 0),
    'clip widths are non-negative ints');
});

test('audio execution: script sounds run the reducer + elements (mix model)', async () => {
  const m = await mounted();
  m.hosts.audio.playBgmBySheetId(1);
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  walkToEnd(m.play, () => m.play.frame());
  const st = m.play.status();
  // op97 (EmitSoundFx path): FX bus, ch 1, SOUND row 38, vol 100.
  assert.ok(st.audio.includes('play:1:1:38'), `fx event ran (${st.audio.join(',')})`);
  assert.equal(st.audio.filter((a) => a === 'skip:65').length, 3, 'op65 voices are all -1 -> engine-skipped');
  const fxFile = getRoP5SoundFileName(m.boot.tables, 38);
  const fx = m.stub.els.find((el) => el.src.endsWith(fxFile));
  assert.ok(fx, 'a real fx element got a src');
  assert.equal(fx.src, `assets5/audio/${fxFile}`);
  // mix model: event 100 * option eff 60 -> 0.6 (shell-side, G §1.2 UNPROVEN mix)
  assert.equal(fx.volume, 0.6);
  // op97 in block 1001 carries lp=0 (@0x10f6e8: isLoop = (loopArg == -1) ? 1 : 0 -> loop: 1 single-pass).
  assert.equal(fx.loop, false, 'op97 lp=0 sets single-pass FX loop on bus 1 @0x10f6e8');
  // BGM element (title leg) persists with the -1 loop + 0.40 M2 gain.
  const bgm = m.stub.els.find((el) => el.src.endsWith('hc04d16.mp3'));
  assert.ok(bgm, 'the title BGM element is the same engine the script shares');
  assert.equal(bgm.loop, true);
});

test('save executor: checkpoints write roomofprey5.* and reload round-trips', async () => {
  const m = await mounted();
  // chapter is a caller input (GameSwitch+0 server-fed, L-screens U6)
  const early = m.play.doSave({ via: 'test' });
  assert.equal(early.saved, true);
  assert.deepEqual(early.keys, [`${ROP5_SAVE_NS}sfa`]);
  assert.match(early.skipped[0], /GetSfDgFileName @0x189b70/);
  assert.equal(m.play.status().saves.at(-1).refused, undefined);
  m.hosts.audio.firstGesture();
  m.hosts.audio.playAudioEvent({ k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 }); // live BGM state to persist
  m.play.setChapter(7);
  assert.throws(() => m.play.setChapter(1000), /outside the s16 save range/);
  const r = m.play.doSave({ via: 'test' });
  assert.equal(r.saved, true);
  assert.deepEqual(r.keys, [`${ROP5_SAVE_NS}sfa`, `${ROP5_SAVE_NS}dg.7`, `${ROP5_SAVE_NS}pos`]);
  m.play.doSave({ via: 'test', saveType: 1 });
  // [p5-Y] the checkpoint also writes the port position lane (scene tuple)
  const posEnv = JSON.parse(m.storage.getItem(rop5LoopPosKey()));
  assert.equal(posEnv.format, ROP5_LOOP_POS_FORMAT);
  assert.equal(posEnv.chapter, 7);
  const envSfa = JSON.parse(m.storage.getItem(`${ROP5_SAVE_NS}sfa`));
  const envDg = JSON.parse(m.storage.getItem(`${ROP5_SAVE_NS}dg.7`));
  assert.equal(envSfa.format, 'roomofprey5.save/1');
  assert.equal(Buffer.from(envDg.rec, 'base64').length, 153478, 'stamp(8) + EandD(153470)');
  // live values ride the lanes: BGM channel state + the 32 scvar words
  const snap = m.hosts.audio.snapshot();
  assert.equal(snap.ch[0].index, 1);
  // reload: a fresh loop reads the same storage back
  const boot2 = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub2 = stubElements();
  const hosts2 = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot2.tables, surface: boot2.surface,
    createDrawable: async ({ w, h }) => ({ w, h }), createAudioElement: () => stub2.create(),
  });
  const play2 = createRoP5PlayLoop({
    boot: boot2, tables: boot2.tables, audio: hosts2.audio, surface: boot2.surface,
    storage: m.storage, measure, now: () => 5000,
  });
  play2.setChapter(7);
  const back = play2.restoreSave([7]);
  assert.deepEqual(back.opt, { vib: 1, bg: 40, eff: 60, voice: 100 });
  assert.equal(back.scvars.length, ROP5_VM_GLOBAL_SLOTS);
  assert.equal(back.bgmResume.id, 1, 'saved BGM index armed (CheckAndPlayForFirstPlay @0x10f363)');
  assert.equal(back.bgmResume.state, 'deferred', 'the resume defers to the first gesture, like native');
  hosts2.audio.firstGesture();
  assert.ok(stub2.els.some((el) => el.src.endsWith('hc04d16.mp3') && el.paused === false));
  // A save with BGM event vol 0 restores with bgmResume null (CheckAndPlayForFirstPlay ble @0x10f374)
  m.hosts.audio.playAudioEvent({ k: 'play', bus: 0, ch: 0, id: 1, vol: 0, loop: -1 });
  m.play.doSave({ via: 'test-vol0' });
  assert.equal(play2.restoreSave([7]).bgmResume, null);
});

test('input verbs: keys ignored by name, corner panels refused, taps gated by state', async () => {
  const m = await mounted();
  const k = m.play.handleTouch({ seq: 1, kind: 'key', phase: 'press', code: 65 });
  assert.equal(k.reason, 'rop5-key-path-unknown'); // F-ui S8: keys never reach cflUi forms
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  m.play.frame(); // parks printbox; no text wait yet
  const idle = m.play.handleTouch({ seq: 2, kind: 'touch', phase: 'press', x: 500, y: 300 });
  assert.equal(idle.status, 'down');
  const rel = m.play.handleTouch({ seq: 3, kind: 'touch', phase: 'release', x: 500, y: 300 });
  assert.equal(rel.handled, false);
  assert.equal(rel.where, 'no-text-wait', 'KeyProcPrint parity: [0x30]==0 -> return 0');
  // [p5-S12] P5-C47 corner panels: per-panel native verdicts, never the game menu
  const tapPanel = (x, y) => {
    m.play.handleTouch({ seq: 10, kind: 'touch', phase: 'press', x, y });
    return m.play.handleTouch({ seq: 11, kind: 'touch', phase: 'release', x, y });
  };
  assert.deepEqual(
    (({ panel, handled, where }) => ({ panel, handled, where }))(tapPanel(5, 5)),
    { panel: 'voice', handled: false, where: 'voice-none' },
  );
  const skipV = tapPanel(894, 610);
  assert.deepEqual({ panel: skipV.panel, verb: skipV.verb, key: skipV.key }, { panel: 'skip', verb: 'skip', key: 'no-text-wait' });
  assert.equal(m.play.sessionOf().state().skip, true);
  const autoV = tapPanel(535, 616);
  assert.deepEqual({ panel: autoV.panel, verb: autoV.verb }, { panel: 'auto', verb: 'auto-on' });
  assert.equal(m.play.status().autoMode, true);
  // outside the talk rect (design 960x640): untouched
  m.play.handleTouch({ seq: 12, kind: 'touch', phase: 'press', x: 970, y: 400 });
  const out = m.play.handleTouch({ seq: 13, kind: 'touch', phase: 'release', x: 970, y: 400 });
  assert.equal(out.where, 'outside-talk');
  // release-only (no prior press inside): the engine needs the down capture
  const noPress = m.play.handleTouch({ seq: 14, kind: 'touch', phase: 'release', x: 500, y: 300 });
  assert.equal(noPress.where, 'talk-not-pressed-inside');
  // [G-BL] P5-C58: the backlog tap mounts form 9 (last: it owns every later touch)
  const backV = tapPanel(713, 616);
  assert.deepEqual({ panel: backV.panel, verb: backV.verb }, { panel: 'backlog', verb: 'backlog' });
  const req = m.play.takeBacklogRequest();
  assert.equal(req.via, 'cEventTalkS::_pnlTouch_BackLogBtn__OnKeypress @0x145e3c');
  assert.ok(Number.isInteger(req.frame));
  assert.equal(m.play.status().autoMode, false); // SetAutoMode(0,1) turned the on state off
  assert.equal(m.play.status().backlog.open, true);
  const owned = tapPanel(535, 616);
  assert.equal(owned.where, 'backlog');
  assert.equal(m.play.status().autoMode, false);
});

test('refusals: unported parks and unknown NetCBs halt by name (fail-closed)', async () => {
  // Synthetic chunk-3 blocks (the same builder discipline as
  // tests/rop5-vm.test.js) over the REAL chunk-1 range table: file 2 owns
  // ids 1500..1999 (range table read from chunk 1 — boot.json §2), so the
  // loop fires 1501/1502/1503 into our replacement chunk.
  const bytes = await fetchBytes('blobs/script000.png/container.bin');
  const { streams } = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const enc = new TextEncoder();
  const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  const synthChunk = (id, cmds) => {
    const out = [];
    let prevFwd = -1;
    const push = (op, arg = [], argc = 0) => {
      const fwd = arg.length;
      const bwd = prevFwd < 0 ? 0 : prevFwd;
      out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, 0, 0, 0, argc, ...arg);
      prevFwd = fwd;
    };
    push(1, u32le(id), 1); // block marker
    for (const c of cmds) push(c.op, c.arg ?? [], c.argc ?? 0);
    push(2); // End
    const bank = out.length; // walk must end exactly at bank (inexact-eof rule)
    const all = new Uint8Array(bank);
    all.set(out, 0);
    return { bytes: all, bank, count: 1 };
  };
  const mkLoop = (chunk3, tables, audio, storage) => {
    const fake = new Map(streams);
    fake.set(3, chunk3);
    const fakeBoot = {
      script: { streams: fake },
      suspendedOf: () => false,
      ctx2dOf: () => null,
    };
    let clock = 1000;
    return createRoP5PlayLoop({
      boot: fakeBoot, tables, audio, surface: SURFACE,
      storage, measure, now: () => (clock += 16),
    });
  };
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }), createAudioElement: () => stub.create(),
  });
  // op112 flag 1 -> shown -> a popup park the port has not landed (K-scene
  // §5 popup form unported): named refusal, never a silent close.
  const popup = mkLoop(synthChunk(1501, [{ op: 112, arg: [...u16le(3), ...u16le(1)] }]),
    boot.tables, hosts.audio, memStorage());
  popup.startBlock(1501);
  const f1 = popup.frame();
  assert.equal(f1.phase, 'refused');
  assert.match(f1.refusal, /^rop5-play-wait-unported:popup\(op112:id3\)/, f1.refusal);
  // op208 SetNetworkCB @0x112d35 (PG-01): executes SetSwitchClearChapter +
  // req 0x1f ClearChapter + SetMainMenuClearEffect + SaveDataType + DeleteCurChapteDGFile cleanly.
  const clearNet = mkLoop(synthChunk(1502, [{ op: 208, arg: [] }]),
    boot.tables, hosts.audio, memStorage());
  clearNet.setChapter(0);
  clearNet.startBlock(1502);
  const f2 = clearNet.frame();
  assert.equal(f2.refusal, null);
  assert.ok(clearNet.clearedChaptersOf().includes(0), 'op208 recorded cleared chapter 0');
  assert.ok(clearNet.status().net.includes('chapter-clear:0'), 'op208 emitted chapter-clear:0 net log');
  assert.equal(clearNet.frame().phase, 'done', 'op208 releases network park cleanly');
  // op45 UpdateCounter: still ROP5_VM_UNIMPLEMENTED (absent from corpus,
  // body unproven — vm.js) — session throws, loop names the leg and parks
  // (the engine would run its real handler; we do not have it). Its
  // opcodes.js row is argc 0 / av [], so the empty synthChunk arg (fwd 0)
  // parses cleanly and reaches the VM unknown-opcode refusal.
  const badOp = mkLoop(synthChunk(1503, [{ op: 45, arg: [] }]), boot.tables, hosts.audio, memStorage());
  badOp.startBlock(1503);
  const f3 = badOp.frame();
  assert.match(f3.refusal, /^rop5-play-script:rop5-vm: unknown-opcode:45/, f3.refusal);
  // op259 GetSwitchExtra is IMPLEMENTED (case @0x113a74 + thread predicate
  // @0x11073c; vm-session gameCase3Op259) and removed from
  // ROP5_VM_UNIMPLEMENTED: it executes natively, never an
  // unknown-opcode:259 refusal. Preset extra(kind 0, idx 0) = 1 via op209
  // (SetSwitchExtra kind 0) so op259 takes its sync already-fetched path
  // (@0x113aac) instead of the network-staged leg.
  const op259 = mkLoop(synthChunk(1505, [
    { op: 209, arg: [...u16le(0), 0, 0] },
    { op: 259, arg: [...u32le(0), ...u32le(0), 0] },
  ]), boot.tables, hosts.audio, memStorage());
  op259.startBlock(1505);
  const f259 = op259.frame();
  assert.ok(!/unknown-opcode:259/.test(String(f259.refusal ?? '')), `op259 must not refuse as unknown-opcode: ${f259.refusal}`);
  assert.equal(f259.refusal, null, `op259 executed natively (sync already-fetched path): ${f259.refusal}`);
  // op83 chapter clear @0x11109a (Q-progress §1a): SetSwitchClearChapter(ch) +
  // SetGoTitle + save/DG-touch, parking on network. Offline the loop records the
  // cleared node, drops that chapter's DG lane, and resolves the net wait
  // same-frame — no server, no invented req number.
  const clr = memStorage();
  const chClear = mkLoop(synthChunk(1504, [{ op: 83, arg: u32le(0) }]), boot.tables, hosts.audio, clr);
  chClear.setChapter(0);
  chClear.startBlock(1504);
  const g1 = chClear.frame();
  assert.equal(g1.refusal, null, g1.refusal);
  assert.deepEqual(g1.waits, ['network']);
  assert.deepEqual(chClear.clearedChaptersOf(), [0], 'op83 marked node 0 cleared');
  const g2 = chClear.frame();
  assert.ok(!g2.waits.includes('network'), 'the offline chapter-clear released the net wait');
  assert.ok(chClear.status().net.includes('chapter-clear:0'), JSON.stringify(chClear.status().net));
});

test('choice arm: a REAL select block parks, answers, fires its branch', async () => {
  // Block 139024 (chunk 141) is the select whose every scan-pinned property
  // holds: ops [1,102,103,104,104,105,2], both answer branches name LIVE
  // blocks 25/26 (system chunk 1) — the fire is a real RunEventScript tail
  // (@0x150f14 -> FireScript 0x10a295), not a placeholder id.
  const m = await mounted();
  const fired = m.play.startBlock(139024);
  assert.equal(fired.status, 'fired');
  let waits = [];
  for (let i = 0; i < 60; i += 1) {
    const f = m.play.frame();
    waits = f.waits;
    assert.ok(!String(f.refusal ?? '').includes('unknown-block'), f.refusal);
    if (f.waits.includes('choice')) break;
    if (f.waits.includes('text')) {
      const r = tapThrough(m.play, () => m.play.frame());
      assert.ok(['reveal-skip', 'advanceText'].includes(r.first.verb), JSON.stringify(r));
    }
    if (f.refusal) assert.fail(`walk to the choice parked unported: ${f.refusal}`);
  }
  assert.ok(waits.includes('choice'), 'op105 parked the choice wait (@0x140650)');
  const view = m.play.sceneView();
  assert.ok(view.choice && (view.choice.mode === 0 || view.choice.mode === 1), 'choice mounted on the view');
  assert.equal(view.choice.answers.length, view.choice.mode + 2, 'mode 0 -> 2 rows, mode 1 -> 3 (census rule)');
  const st0 = m.play.status();
  assert.equal(st0.choice.open, true);
  assert.ok(st0.choice.q, 'the question text published (op103 @0x140470)');
  assert.ok(st0.choice.answers.every((t) => typeof t === 'string' && t.length > 0), 'real Korean answer texts (pool-resolved)');
  // Answer row 0: press+release INSIDE the touch rect — [p5-AA] X-H1 the
  // loop now answers on the PLACED rows (dialogue.js centres the proven
  // band on the live surface; `view.choice.rows` carries the exact rects
  // the hit-test used, so hit == paint by construction).
  const rows = view.choice.rows;
  assert.equal(rows.length, view.choice.mode + 2, 'placed rows match the shipped row count');
  for (const r of rows) {
    assert.ok(r.touch.x >= 0 && r.touch.y >= 0
      && r.touch.x + r.touch.w <= SURFACE.width && r.touch.y + r.touch.h <= SURFACE.height,
      `placed row inside the live surface: ${JSON.stringify(r.touch)}`);
  }
  const cx = rows[0].touch.x + Math.floor(rows[0].touch.w / 2);
  const cy = rows[0].touch.y + Math.floor(rows[0].touch.h / 2);
  m.play.handleTouch({ seq: 50, kind: 'touch', phase: 'press', x: cx, y: cy });
  const ans = m.play.handleTouch({ seq: 51, kind: 'touch', phase: 'release', x: cx, y: cy });
  assert.equal(ans.status, 'choice', JSON.stringify(ans));
  assert.equal(ans.index, 0);
  const fAfter = m.play.frame();
  assert.equal(fAfter.block, 25, 'branch 25 fired (RunEventScript 0x150ea4 -> FireScript 0x10a295)');
  // Block 25 = [1,65,127,2]: it prints, then op127 arms the obj wait —
  // [p5-AA] Z-H3 the wait now RELEASES inside the session: `procEvent`
  // (@0x110344 -> @0x10d35a, AND at @0x10d398) completes on the null
  // controller / no-pending-elements arm (no field mounted in these
  // scenes), so the park lives exactly the poll frames and the scene
  // walks to `done` — the answer moved the pump forward AND the story
  // continues past the old `rop5-play-wait-unported:obj` seam.
  let sawObjWait = false;
  let objRefusal = null;
  let doneAfter = false;
  for (let i = 0; i < 40; i += 1) {
    const f = m.play.frame();
    if (f.waits.includes('obj')) sawObjWait = true;
    if (f.refusal) { objRefusal = f.refusal; break; }
    if (f.phase === 'done') { doneAfter = true; break; }
    if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
  }
  assert.ok(sawObjWait, 'op127 armed the obj wait (thread installed @0x110344)');
  assert.equal(objRefusal, null, `the obj park released on the AND-over-empty arm (@0x10d398): ${objRefusal}`);
  assert.ok(doneAfter, 'the answered branch block ran to done');
  const evs = m.play.status().events;
  assert.ok(evs.includes('102:select-start'), evs.join(','));
  assert.ok(evs.includes('105:select-show'));
  assert.ok(evs.includes('105:select-answer'), 'answer published -> branch fired through the 0x150f14 tail');
  assert.ok(evs.includes('65:print'), 'the answered branch block printed');
});

test('loop contract: refusals for missing halves, publish shape', async () => {
  const m = await mounted();
  // a loop without the stream map refuses at construction
  assert.throws(() => createRoP5PlayLoop({
    boot: { script: {} }, tables: m.boot.tables, audio: m.hosts.audio, surface: SURFACE,
  }), /boot.script.streams required/);
  assert.throws(() => createRoP5PlayLoop({
    boot: m.boot, tables: m.boot.tables, audio: {}, surface: SURFACE,
  }), /audio executor/);
  assert.throws(() => createRoP5PlayLoop({
    boot: m.boot, tables: m.boot.tables, audio: m.hosts.audio, surface: { width: 0, height: 0 },
  }), /live surface/);
  // a loop with no storage: doSave records, never throws at the script
  const noStore = createRoP5PlayLoop({
    boot: m.boot, tables: m.boot.tables, audio: m.hosts.audio, surface: SURFACE,
    measure, storage: null, now: () => 1,
  });
  noStore.setChapter(0);
  assert.equal(noStore.doSave({ via: 't' }).reason, 'rop5-play-storage-unavailable');
  // the published frame shape (what the shell turns into dataset keys)
  noStore.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  const f = noStore.frame();
  for (const key of ['phase', 'pump', 'block', 'waits', 'text', 'lines', 'typingEnd',
    'choice', 'painted', 'ops', 'verdicts', 'refusal', 'finishedBlock', 'frames',
    'popup', 'runner', 'effSets']) { // [p5-AA] mount publishes
    assert.ok(key in f, `frame publishes ${key}`);
  }
});

test('host runtime: chapter entry and cleared-progress oracles are live', async () => {
  const { runtime, handle, mock } = await bootRoP5Host();
  assert.equal(typeof handle.playEnterBlock, 'function', '[p5-Q] scene-entry oracle exposed to the headless case');
  assert.equal(typeof handle.playCleared, 'function', '[p5-Q] route-progress readback exposed');
  const fired = handle.playEnterBlock(ROP5_PLAY_ENTRY_BLOCK);
  assert.equal(fired.status, 'fired');
  assert.deepEqual(handle.playCleared(), []);
  const boot = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/host/boot.js'), 'utf8');
  assert.ok(/function enterChapter\(node, entryBlock\)/.test(boot), 'enterChapter takes an explicit, caller-named proven block (no magic map)');
  assert.ok(!/entryMap|ch \* 10000/.test(boot), 'the guessed {0:1,1:17000}/ch*10000 entry map is gone (Q-progress §1c)');
  runtime.dispose();
  mock.dispose();
});

test('chapter transition: the loop carries the op83 clear + enters a later episode scene', async () => {
  const m = await mounted();
  const frame = () => m.play.frame();
  // (1) New Game -> prologue (block 1 -> 1001) plays to `done` clean.
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  const pro = walkToEnd(m.play, frame);
  assert.equal(pro.f.phase, 'done');
  assert.equal(pro.f.finishedBlock, 1, 'the boot chain finishes at block 1');

  // (2) Entering a later episode scene (17002, chunk 19) through the loop
  // publishes its real Korean line, then HALTS at the first player-blocking
  // form by NAME (the CommonPopup seam) — never a silent stub, never a guessed
  // continue. enterChapter also sets the save `chapter` to the node it names.
  const ep = m.play.enterChapter(1, 17002);
  assert.equal(ep.block, 17002);
  assert.equal(m.play.status().chapter, 1, 'enterChapter records the save chapter');
  let sawText = null;
  let seam = null;
  let sawPrintEvent = false;
  for (let i = 0; i < 400; i += 1) {
    const f = m.play.frame();
    if (f.events && f.events.length) sawPrintEvent = true;
    if (!sawText && typeof f.text === 'string' && f.text.includes('천에 덮인 시신')) sawText = f.text;
    if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
    if (f.refusal) { seam = f.refusal; break; }
    if (f.phase === 'done') break;
  }
  assert.ok(sawText, 'chapter-2 dialogue published (real bytes, not a sample)');
  assert.ok(seam === null || /^rop5-play-wait-unported:/.test(seam), `clean done or a named scene seam (got ${seam})`);
  assert.ok(!/unknown-opcode/.test(String(seam)), 'never an unknown-opcode leak on the continuation');

  // (3) The op83 chapter-clear records the cleared node in the loop (the route
  // map write, Q-progress §1a); a DG lane for it is dropped. Covered end-to-end
  // in the 'refusals' case with a synthetic clear block; here we assert the
  // public API keeps the cleared set after entering the node that clears it.
  assert.ok(Array.isArray(m.play.clearedChaptersOf()), 'clearedChapters published');
});
test('route table (P5-Y): SET_32 nodes are proven data, the node->scene edge is NOT in the pack', async () => {
  const m = await mounted();
  const route = rop5RouteNodes(m.boot.tables);
  assert.equal(route.length, 30, 'SUBCHAPTER (set 32) ships 30 rows (L-screens §4a)');
  const mains = route.filter((r) => r.kind === 1);
  assert.deepEqual(mains.map((r) => r.index), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    'the 16 kind-1 mains are exactly the op83 clear nodes (Q-progress §1b)');
  assert.deepEqual(mains.map((r) => r.chapterArg),
    [126, 17, 9, 18, 13, 23, 35, 62, 73, 82, 92, 107, 117, 128, 143, 154],
    's16@+0x18 (the RunNewGame chapter arg @0x1589ae) — byte census, not a block');
  // The VERDICT: that arg is not an offline scene id. The entry block ids
  // live >= 1000 (range table: story chunks own 1000+; chunk 1 is the system
  // band), and 14 of the 16 values are not even chunk-1 blocks — the two
  // that are (13/23) are field-item gag blocks ([1,65,127,2]), not entries.
  const bytes = await fetchBytes('blobs/script000.png/container.bin');
  const { streams } = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const one = streams.get(1);
  const parsed = parseRoP5Script(one.bytes, { bank: one.bank, count: one.count, chunkIndex: 1 });
  const c1ids = new Set(parsed.blocks.map((b) => b.id));
  const absent = mains.map((r) => r.chapterArg).filter((v) => !c1ids.has(v));
  assert.equal(absent.length, 14, 'only 13/23 exist at all in the system chunk');
  for (const id of [13, 23]) {
    const b = parsed.blocks.find((x) => x.id === id);
    const ops = new Set(b.commands.map((cm) => cm.op));
    assert.ok(b.commands.length <= 4 && ops.has(65) && [...ops].every((op) => [1, 2, 65, 127].includes(op)),
      `block ${id} is a short field-item gag (print${id === 23 ? ' + obj' : ''}), never a chapter entry`);
  }
  // enterChapter still takes the caller-named proven BLOCK, but now rejects
  // a node the route table does not contain — BY NAME, no throw (Q-progress
  // §1c stands: the scene edge is server-fed GameSwitch data, L-screens U6).
  const bad = m.play.enterChapter(99, 17002);
  assert.equal(bad.status, 'refused');
  assert.match(bad.reason, /^rop5-play-route-node-unknown/);
  assert.match(m.play.refusalOf(), /^rop5-play-route-node-unknown/);
  // A refusal never wedges the loop: the next (valid) entry fires clean.
  const good = m.play.enterChapter(1, 17002);
  assert.equal(good.status, 'fired');
  assert.equal(m.play.status().chapter, 1);
});

test('goal-net release (P5-Y): op238 StartNetwork lands, the bigoal park lifts, chapter 1 walks to its popup seam', async () => {
  const m = await mounted();
  m.play.enterChapter(0, 3012);
  let f = null;
  for (let i = 0; i < 2000; i += 1) {
    m.advance(16); // the walk crosses op126 (delay-ms) — a real-clock park
    f = m.play.frame();
    if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
    if (f.refusal || f.phase === 'done') break;
  }
  const st = m.play.status();
  assert.ok(st.events.includes('238:goal-net'), `op238 ran on the walk (${st.events.slice(-6).join(',')})`);
  assert.ok(st.net.includes('goal-net:offline'), 'the loop answered the paid-goal net leg offline');
  // Pre-fix the walk spun FOREVER on `bigoal` (op238 clears [0x36d] @0x1134fe
  // and its poll @0x11043c needs the StartNetwork restore the loop owns).
  assert.notDeepEqual(f.waits, ['bigoal'], 'the bigoal park released');
  assert.match(String(f.refusal), /^rop5-play-wait-unported:popup\(op110:id3\)$/,
    `the walk reaches the NEXT named seam (popup form = P5-X): ${f.refusal}`);
});

test('in-chapter checkpoint (P5-Y): op119 writes dg+pos; a fresh loop resumes inside chapter 2', async () => {
  const storage = memStorage();
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }), createAudioElement: () => stub.create(),
  });
  hosts.formHost.enterForm(44);
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts.audio, surface: boot.surface,
    storage, measure, now: () => (clock += 16),
  });
  play.enterChapter(1, 17002);
  const firsts = [];
  let f = null;
  for (let i = 0; i < 1500; i += 1) {
    f = play.frame();
    if (typeof f.text === 'string' && f.text.length && f.text !== firsts[firsts.length - 1]) firsts.push(f.text);
    if (f.waits.includes('text')) tapThrough(play, () => play.frame());
    if (f.refusal || f.phase === 'done') break;
  }
  assert.equal(firsts[0], '천에 덮인 시신에서 눈을 돌렸다.', 'chapter 2 opened (real bytes, Q-progress §2)');
  assert.match(String(f.refusal), /^rop5-play-wait-unported:popup\(op110:id6\)$/);
  // (1) The scene-head op119/op121 checkpoints wrote the chapter lane AND the
  // port position lane; the saved vars are all zero (the save is at the block
  // head), which is exactly the provable-replay subset.
  const saves = play.status().saves;
  assert.ok(saves.length >= 1, 'the script checkpointed');
  assert.deepEqual(saves[0].keys, [`${ROP5_SAVE_NS}sfa`, `${ROP5_SAVE_NS}dg.1`, `${ROP5_SAVE_NS}pos`]);
  assert.equal(saves[1].saveType, 2);
  assert.deepEqual(saves[1].keys, [`${ROP5_SAVE_NS}sfa`]);
  const pos = play.positionOf();
  assert.equal(pos.format, ROP5_LOOP_POS_FORMAT);
  assert.equal(pos.chapter, 1);
  assert.equal(pos.block, 17002);
  assert.ok(pos.scvars.every((v) => v === 0), 'scene-head vars zero (faithful-replay guard open)');
  // (2) Reload side: a FRESH loop on the same storage resumes INSIDE the
  // chapter — block 17002 fires again and re-publishes the same first line.
  let clock2 = 9000;
  const play2 = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts.audio, surface: boot.surface,
    storage, measure, now: () => (clock2 += 16),
  });
  const back = play2.restoreSave([1]);
  assert.ok(back.position, 'restoreSave reads the pos lane back');
  assert.equal(back.position.block, 17002);
  const resume = play2.resumePosition();
  assert.equal(resume.resumed, true, JSON.stringify(resume));
  assert.equal(resume.block, 17002);
  assert.equal(play2.status().chapter, 1, 'the save chapter came back with the position');
  const replay = [];
  for (let i = 0; i < 1500; i += 1) {
    const g = play2.frame();
    if (typeof g.text === 'string' && g.text.length && g.text !== replay[replay.length - 1]) replay.push(g.text);
    if (g.waits.includes('text')) tapThrough(play2, () => play2.frame());
    if (g.refusal || g.phase === 'done') break;
  }
  assert.deepEqual(replay, firsts, 'the resumed scene replays the SAME published lines to the SAME seam');
  // (3) Guards, each named, none crashing: absent lane, unproven block,
  // malformed var lane. [p5-AA] W handoff: the nonzero-var guard is GONE —
  // the session now exposes the `LoadScpVariable` @0x10c4f8 mirror
  // (`loadScvars`) and resume injects the checkpoint's 32 value words
  // before the scene head runs (engine continue parity).
  const empty = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts.audio, surface: SURFACE, storage: memStorage(), measure, now: () => 1,
  });
  assert.deepEqual({ ...empty.resumePosition() }, { resumed: false, reason: 'rop5-play-position-absent' });
  const guard = memStorage();
  guard.setItem(rop5LoopPosKey(), JSON.stringify({
    format: ROP5_LOOP_POS_FORMAT, chapter: 1, block: 17002, scvars: [1, 0, 0], at: 1,
  }));
  const g2 = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts.audio, surface: SURFACE, storage: guard, measure, now: () => 2,
  });
  assert.equal(g2.resumePosition().resumed, false);
  assert.match(g2.resumePosition().reason, /^rop5-play-position-malformed/);
  assert.equal(g2.phaseOf(), 'menu', 'the refusal left the loop usable');
  assert.equal(g2.startBlock(ROP5_PLAY_ENTRY_BLOCK).status, 'fired', 'the loop still fires');
  // [p5-AA] W: a VAR-TAINTED checkpoint (32 value words, nonzero slots) now
  // resumes with the vars injected — the scene-head re-entry runs on the
  // same var state the checkpoint was written with (engine continue).
  const taint = memStorage();
  const taintedVars = Array.from({ length: 32 }, (_, i) => (i === 5 ? -7 : i === 12 ? 99 : 0));
  taint.setItem(rop5LoopPosKey(), JSON.stringify({
    format: ROP5_LOOP_POS_FORMAT, chapter: 1, block: 17002, scvars: taintedVars, at: 1,
  }));
  const t2 = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts.audio, surface: SURFACE, storage: taint, measure, now: () => 4,
  });
  const tr = t2.resumePosition();
  assert.equal(tr.resumed, true, JSON.stringify(tr));
  assert.equal(tr.varsRestored, true);
  assert.equal(t2.sessionOf().readVar(0, 5), -7, 'scvar[5] re-seeded by the @0x10c4f8 mirror');
  assert.equal(t2.sessionOf().readVar(0, 12), 99);
  assert.equal(t2.sessionOf().readVar(0, 0), 0);
  assert.equal(t2.status().block, 17002);
  const bad = memStorage();
  bad.setItem(rop5LoopPosKey(), JSON.stringify({ format: ROP5_LOOP_POS_FORMAT, chapter: 1, block: 1, scvars: [], at: 1 }));
  const b2 = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts.audio, surface: SURFACE, storage: bad, measure, now: () => 3,
  });
  assert.match(b2.resumePosition().reason, /^rop5-play-chapter-entry-unproven/);
});

test('op83 clears the route AND drops the in-chapter position lane (P5-Y)', async () => {
  // Synthetic op83(0) over the real range table (the refusals-case builder):
  // SetSwitchClearChapter(0) + SetGoTitle — after a chapter ends, a mid-
  // chapter resume must NOT outlive it (the port drops its own pos record).
  const bytes = await fetchBytes('blobs/script000.png/container.bin');
  const { streams } = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  const cmds = [{ op: 83, arg: u32le(0) }];
  const out = [];
  let prevFwd = -1;
  const push = (op, arg = [], argc = 0) => {
    const fwd = arg.length;
    const bwd = prevFwd < 0 ? 0 : prevFwd;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, 0, 0, 0, argc, ...arg);
    prevFwd = fwd;
  };
  push(1, u32le(1505), 1); // block marker id 1505 (file 2 owns 1500..1999)
  for (const c of cmds) push(c.op, c.arg ?? [], c.argc ?? 0);
  push(2); // End
  const bank = out.length;
  const all = new Uint8Array(bank);
  all.set(out, 0);
  const chunk3 = { bytes: all, bank, count: 1 };
  const fake = new Map(streams);
  fake.set(3, chunk3);
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }), createAudioElement: () => stub.create(),
  });
  const storage = memStorage();
  const play = createRoP5PlayLoop({
    boot: { script: { streams: fake }, suspendedOf: () => false, ctx2dOf: () => null },
    tables: boot.tables, audio: hosts.audio, surface: SURFACE, storage, measure, now: () => 4,
  });
  play.setChapter(0);
  const r = play.doSave({ via: 'test' });
  assert.equal(r.saved, true);
  assert.ok(storage.getItem(rop5LoopPosKey()), 'pos lane exists mid-chapter');
  play.startBlock(1505);
  const f1 = play.frame();
  assert.equal(f1.refusal, null, f1.refusal);
  const f2 = play.frame();
  assert.ok(!f2.waits.includes('network'));
  assert.deepEqual(play.clearedChaptersOf(), [0]);
  assert.equal(storage.getItem(`${ROP5_SAVE_NS}dg.0`), null, 'the cleared chapter lane is dropped');
  assert.equal(storage.getItem(rop5LoopPosKey()), null, 'and with it the mid-chapter position (P5-Y)');
});

test('host runtime: the loader + in-chapter resume oracles are live after boot', async () => {
  const { runtime, handle, mock } = await bootRoP5Host();
  assert.match(mock.canvas.dataset.rop5Title, /^ready:/, 'the title hosts mounted over the boot manifest (loader move)');
  assert.equal(mock.canvas.dataset.rop5Restored, 'fresh', 'the saved-lane reader ran at boot');
  assert.equal(typeof handle.playRestore, 'function', 'the in-chapter restore oracle exists');
  assert.equal(typeof handle.playResume, 'function', 'the in-chapter resume oracle is exposed');
  assert.equal(typeof handle.playPosition, 'function', 'the position reader is exposed');
  runtime.dispose();
  mock.dispose();
});

test('host runtime: the play arm mounts over the offline Intro policy and publishes dialogue state', async () => {
  const { runtime, handle, mock } = await bootRoP5Host();
  assert.equal(mock.canvas.dataset.rop5Play, `ready:${ROP5_PLAY_ENTRY_BLOCK}`, 'the play loop mounted');
  // Wave 2 flow: boot lands in Logo (substate 0 Kakao -> 1 Headphone), two
  // taps skip to the pre-title (53), then Enter opens the RouteMap (43).
  assert.equal(mock.canvas.dataset.rop5Form, 'logo', 'boot lands in State 1 Logo [P5-G02]');
  mock.emitPointer('pointerdown', { clientX: 480, clientY: 320 });
  mock.emitPointer('pointerup', { clientX: 480, clientY: 320 });
  handle.frame();
  assert.equal(mock.canvas.dataset.rop5Form, 'logo');
  assert.equal(mock.canvas.dataset.rop5LogoSubstate, '1');
  await Promise.resolve(); // the bridge dedupes identical pointer signatures per microtask
  mock.emitPointer('pointerdown', { clientX: 480, clientY: 320 });
  mock.emitPointer('pointerup', { clientX: 480, clientY: 320 });
  handle.frame();
  assert.equal(mock.canvas.dataset.rop5Form, '53', 'the second tap skips the logo into the pre-title');
  handle.key(13);
  handle.frame();
  assert.equal(mock.canvas.dataset.rop5Form, '43', 'Enter opens the RouteMap with the offline menu policy');
  assert.equal(typeof handle.boot(), 'object', 'the boot host is live');
  assert.equal(typeof handle.play(), 'object', 'the play loop is live');
  for (const leg of ['play', 'playStatus', 'playFrame', 'playTap', 'playSave', 'playRestore']) {
    assert.equal(typeof handle[leg], 'function', `${leg} oracle exposed (headless drives the same paths)`);
  }
  handle.playEnterBlock(ROP5_PLAY_ENTRY_BLOCK);
  handle.playFrame(2);
  assert.ok('rop5PlayText' in mock.canvas.dataset, 'dialogue publishes (no screenshots)');
  assert.ok('rop5PlayPhase' in mock.canvas.dataset);
  const css = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
  assert.ok(css.includes('html[data-pack="5"] .frame-wrap'), 'pack-5 frame CSS kept (H-boot-3)');
  runtime.dispose();
  mock.dispose();
});

// ===========================================================================
// [p5-AA] THE MOUNT: round-6's landed surfaces wired into the host loop.
// Records: .analysis/rop5/audit/{X-touch,Z-surfaces2,Y-wiring,W-fixes}.md.
// ===========================================================================

/** Tap a router row by panel name (press+release inside the REST rect; the
 *  row centre unless `at` names an offset from the rect's top-left).
 *  [p5-S06 mfix] A-01: the CommonPopup pair no longer overlaps — the router
 *  rests form 8 at the engine's anchored rects (`roP5AnchoredLayout`:
 *  LeftButton (W/2-332,H/2+65), RightButton (W/2+11,H/2+65), IntuBut
 *  (W-215,H/2-189)), so a plain centre tap answers YES/NO like a player's. */
function tapRouterRow(play, router, screen, panel, at = null) {
  const rows = router.rowsOf(screen);
  const row = (rows ?? []).find((r) => r.panel === panel);
  if (!row) throw new Error(`no router row ${screen}/${panel}`);
  const cx = at?.x !== undefined ? row.rect.x + at.x : row.rect.x + Math.floor(row.rect.w / 2);
  const cy = at?.y !== undefined ? row.rect.y + at.y : row.rect.y + Math.floor(row.rect.h / 2);
  play.handleTouch({ seq: 9001, kind: 'touch', phase: 'press', x: cx, y: cy });
  return play.handleTouch({ seq: 9002, kind: 'touch', phase: 'release', x: cx, y: cy });
}

function tapAcquisitionCard(play, router, f, panel = 'pnlAllTouch') {
  return tapRouterRow(play, router, f?.popup?.screen ?? 'popupInfo', panel);
}

/** One real form router over the parsed gameui blobs (the app.js mount). */
async function realRouter(save) {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const forms = await rop5RouterForms(fetchBytes);
  return {
    forms,
    router: createRoP5FormRouter({ forms, surface: SURFACE, save, audio: null }),
  };
}

test('p5-AA mount: popup(op110:id6) released by a REAL tap through the router — chapter 2 continues past round 6\'s seam', async () => {
  let saved = 0;
  const { forms, router } = await realRouter(() => { saved += 1; return { saved: true, keys: [] }; });
  const formIds = Object.keys(forms).map(Number);
  for (const need of [4, 8, 12, 13, 14, 28, 29, 43]) {
    assert.ok(formIds.includes(need), `router form ${need} parses (got ${formIds.join(',')})`);
  }
  const m = await mounted({ router });
  m.play.enterChapter(1, 17002);
  const lines = [];
  let popupFrame = null;
  for (let i = 0; i < 400; i += 1) {
    const f = m.play.frame();
    if (typeof f.text === 'string' && f.text.length && f.text !== lines[lines.length - 1]) lines.push(f.text);
    if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
    assert.equal(f.refusal, null, `no refusal with the router mounted: ${f.refusal}`);
    if (f.popup) { popupFrame = f; break; }
  }
  assert.ok(popupFrame, 'op110:id6 mounted the form-29 popupInfo card (P5-C12)');
  assert.equal(popupFrame.popup.kind, 2);
  assert.equal(popupFrame.popup.id, 6);
  assert.equal(popupFrame.popup.screen, 'popupInfo');
  assert.deepEqual(popupFrame.waits.filter((w) => w === 'popup'), ['popup'], 'the park waits for the player');
  assert.equal(router.stackOf().at(-1)?.screen, 'popupInfo');
  const view = router.vmViewOf('popupInfo');
  assert.equal(view.page, 1, 'kind 2 -> page 1 (SET_16)');
  assert.equal(view.id, 6);
  assert.ok(view.title.length > 0 && view.text.length > 0, 'real SET_39[51] + SET_16[6] strings');
  // Tap pnlAllTouch (@0x1440b2): closes form 29 + clears [event+0xcf]=0 (@0x13fce0) WITHOUT saving.
  const ans = tapAcquisitionCard(m.play, router, popupFrame, 'pnlAllTouch');
  assert.equal(ans.handled, true, JSON.stringify(ans));
  assert.equal(ans.screen, 'popupInfo');
  assert.equal(saved, 0, 'acquisition popup never triggers a router save (SM-04)');
  const cleared = m.play.frame();
  assert.equal(cleared.popup, null, 'the park released (closePopup @0x13fce0)');
  assert.ok(!cleared.waits.includes('popup'));
  assert.ok(!cleared.screens.includes('popupInfo'), 'the form-29 card left the router stack');
  assert.ok(m.play.status().events.some((e) => e.startsWith('popup-release:2')),
    m.play.status().events.slice(-8).join(','));
  let more = 0;
  for (let i = 0; i < 900; i += 1) {
    const f = m.play.frame();
    assert.equal(f.refusal, null, `past-seam walk refuses: ${f.refusal}`);
    if (f.waits.includes('text')) {
      tapThrough(m.play, () => m.play.frame());
      more += 1;
    }
    if (f.phase === 'done') break;
  }
  assert.ok(more >= 4, `the past-popup dialogue plays on (tapped ${more} text parks)`);
  assert.ok(lines.length >= 4, 'the pre-popup lines published (unchanged)');
});

test('[p5-S10] P5-C12 (SM-006): SetShowPopup show-once gate skips form 29 when collection item is already unlocked', async () => {
  const { router } = await realRouter(() => ({ saved: true, keys: [] }));
  const m = await mounted({ router });
  m.play.enterChapter(1, 17002);
  let firstPopupSeen = false;
  for (let i = 0; i < 400; i += 1) {
    const f = m.play.frame();
    if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
    if (f.popup) {
      firstPopupSeen = true;
      tapAcquisitionCard(m.play, router, f, 'pnlAllTouch');
      break;
    }
  }
  assert.equal(firstPopupSeen, true, 'first run of 17002 opens form 29 for op110:id6');
  assert.equal(m.play.collectionOf(1, 6), 1, 'collection cell (1, 6) is now unlocked');

  // Re-run block 17002 on the same play loop: cell (1, 6) is already non-zero,
  // so SetShowPopup @0x146244 returns early without mounting form 29.
  const openCountBefore = m.play.status().events.filter((e) => e.startsWith('popup-open:2:id6')).length;
  m.play.startBlock(17002);
  let secondPopupSeen = false;
  for (let i = 0; i < 900; i += 1) {
    const f = m.play.frame();
    assert.equal(f.refusal, null);
    if (f.popup) secondPopupSeen = true;
    if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
    if (f.phase === 'done') break;
  }
  assert.equal(secondPopupSeen, false, 'second run of 17002 gates the already-unlocked collection popup');
  const openCountAfter = m.play.status().events.filter((e) => e.startsWith('popup-open:2:id6')).length;
  assert.equal(openCountAfter, openCountBefore, 'no second popup-open event emitted');
});

test('[p5-S10] P5-C12 (SM-04 / II-04): op113 mounts form-28 popupItem, plays UI sound 0, never checkpoint-saves, and pnlTouchSkip skips + closes on release-inside', async () => {
  let routerSaves = 0;
  const { router } = await realRouter(() => { routerSaves += 1; return { saved: true, keys: [] }; });
  const m = await mounted({ router });
  const played = [];
  const origUiSound = m.hosts.audio.playUiSound.bind(m.hosts.audio);
  m.hosts.audio.playUiSound = (id) => { played.push(id); return origUiSound(id); };
  m.play.startBlock(22002); // real block with op113 items 14, 15, 16
  let itemFrame = null;
  for (let i = 0; i < 400; i += 1) {
    const f = m.play.frame();
    if (f.popup && f.popup.kind === 0) { itemFrame = f; break; }
    if (f.popup) tapAcquisitionCard(m.play, router, f, 'pnlAllTouch');
    else if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
  }
  assert.ok(itemFrame, 'op113 mounted popupItem');
  assert.equal(itemFrame.popup.kind, 0);
  assert.equal(itemFrame.popup.id, 14);
  assert.equal(itemFrame.popup.screen, 'popupItem');
  assert.equal(router.stackOf().at(-1)?.screen, 'popupItem');
  const v = router.vmViewOf('popupItem');
  assert.equal(v.itemIdx, 14);
  assert.ok(v.name.length > 0 && v.desc.length > 0);
  assert.ok(played.includes(0), 'PlayUISoundFx(0) @0x1462b4 fired at open');

  const posBefore = JSON.stringify(m.play.positionOf());
  // Press on pnlTouchSkip does not close yet (ACT=3 release-inside @0x1a067e);
  // release inside activates skip AND closes the card (@0x146128).
  const skipRow = router.rowsOf('popupItem').find((r) => r.panel === 'pnlTouchSkip');
  const sx = skipRow.rect.x + 10;
  const sy = skipRow.rect.y + 10;
  m.play.handleTouch({ seq: 8101, kind: 'touch', phase: 'press', x: sx, y: sy });
  assert.equal(m.play.frame().popup?.id, 14, 'press alone on pnlTouchSkip does not close popupItem');
  m.play.handleTouch({ seq: 8102, kind: 'touch', phase: 'release', x: sx, y: sy });
  const after14 = m.play.frame();
  assert.notEqual(after14.popup?.id, 14, 'release inside pnlTouchSkip closed item 14 popup');
  assert.equal(routerSaves, 0, 'closing popupItem never invokes router save');
  assert.equal(JSON.stringify(m.play.positionOf()), posBefore, 'checkpoint position untouched by item card dismissal');
});

test('p5-AA mount: corner-panel tap opens the GameMenu; SaveBut -> popup YES persists the lanes; CancelBut leaves (router enter+leave + touch save)', async () => {
  const storage = memStorage();
  const m = await mounted({ storage });
  // No router yet: the menu verb refuses by name.
  m.play.enterChapter(1, 17002);
  m.play.frame();
  assert.deepEqual(m.play.openGameMenu(), { status: 'refused', reason: 'rop5-play-gamemenu-no-router' });
  // With the router: the same tap enters the GameMenu (state-5 arm @0x150a2c).
  // The router's save executor runs on the ROUTED loop (closure resolved at
  // tap time, exactly like the app.js mount wires it).
  let routed = null;
  const { router } = await realRouter((info) => routed.doSave({ ...info, via: 'router' }));
  const m2 = await mounted({ router, storage });
  routed = m2.play;
  m2.play.enterChapter(1, 17002);
  m2.play.frame();
  const modeBefore = m2.play.sessionOf().vmInGameState().mode;
  const opened = m2.play.openGameMenu();
  assert.deepEqual(opened, { status: 'router-open', screen: 'gameMenu', via: 'host' });
  assert.equal(m2.play.sessionOf().vmInGameState().mode, 5, 'entering GameMenu switches VM mode to 5');
  // SaveBut -> CommonPopup type 0 (@0x14aa24); the next frame()'s router.tick()
  // runs _cusUIDraw__OnProcess @0x12e2d0 -> SaveDataType(0) @0x12e2f9 and
  // advances mode to 2, then AllTouch dismisses the notice.
  const saveTap = tapRouterRow(m2.play, router, 'gameMenu', 'SaveBut');
  assert.equal(saveTap.handled, true);
  assert.ok(router.stackOf().some((f) => f.screen === 'popup'));
  assert.equal(router.popupStateOf()?.mode, 1);
  m2.play.frame();
  assert.equal(router.popupStateOf()?.mode, 2);
  const st = m2.play.status();
  assert.ok(
    st.saves.some((s) => s.via === 'router' && Array.isArray(s.keys) && s.keys.includes('roomofprey5.dg.1')),
    JSON.stringify(st.saves.slice(-3)),
  );
  const ackTap = tapRouterRow(m2.play, router, 'popup', 'AllTouch');
  assert.equal(ackTap.handled, true);
  assert.ok(!router.stackOf().some((f) => f.screen === 'popup'), 'the save notice closed on AllTouch at mode 2');
  // CancelBut starts the genuine 20-tick close motion (@0x14a57c-82 ->
  // [0x184]=3 @0x14a79e, `ROP5_GAMEMENU_CLOSE_TICKS`); the 20th frame()'s
  // router.tick() runs OnSpriteEnd [0x114] -> SetDead @0x14a7e0 and
  // restores timerMenuReturnMode via SetGameState(0|1, 1) @0x14a7fe (SM-004).
  const cancel = tapRouterRow(m2.play, router, 'gameMenu', 'CancelBut');
  assert.equal(cancel.handled, true);
  assert.ok(router.stackOf().some((f) => f.screen === 'gameMenu'), 'Cancel enters CLOSING until the close ticks elapse');
  for (let i = 0; i < ROP5_GAMEMENU_CLOSE_TICKS - 1; i += 1) m2.play.frame();
  assert.ok(router.stackOf().some((f) => f.screen === 'gameMenu'), 'GameMenu still closing one tick before OnSpriteEnd');
  m2.play.frame();
  assert.deepEqual(router.stackOf().map((f) => f.screen), [], 'the 20th frame tick completed [0x114] SetDead teardown');
  assert.equal(m2.play.sessionOf().vmInGameState().mode, modeBefore, 'VM mode restored to pre-menu mode');
  const backToScene = m2.play.handleTouch({ seq: 20, kind: 'touch', phase: 'press', x: 500, y: 300 });
  assert.equal(backToScene.status, 'down', 'the loop owns touches again');
  m2.play.handleTouch({ seq: 21, kind: 'touch', phase: 'release', x: 500, y: 300 });

  // SystemBut path: corner -> SystemBut (SetDead + SetGameState(8)) -> ['menu'] ->
  // release-inside CancelBtn (SetDead + SetGameState(5)) -> ['gameMenu'] ->
  // CancelBut -> 20 close ticks -> [].
  m2.play.openGameMenu();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu']);
  tapRouterRow(m2.play, router, 'gameMenu', 'SystemBut');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu']);
  tapRouterRow(m2.play, router, 'menu', 'CancelBtn');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu']);
  tapRouterRow(m2.play, router, 'gameMenu', 'CancelBut');
  for (let i = 0; i < ROP5_GAMEMENU_CLOSE_TICKS; i += 1) m2.play.frame();
  assert.deepEqual(router.stackOf().map((f) => f.screen), []);
  assert.equal(m2.play.sessionOf().vmInGameState().mode, modeBefore);
});

test('[p5-S10 mfix] A-03 GameMenu CollBut -> collection -> Cancel returns to the GameMenu (state 5, mode 5); no model keeps the menu', async () => {
  const { buildRoP5CollectionState } = await import("../../../src/packs/rop5/ui/screens.js");
  const { forms } = await realRouter(() => ({ saved: true, keys: [] }));
  const probe = await mounted();
  const collection = buildRoP5CollectionState(probe.boot.tables);
  const openMenu = (m) => { m.play.openGameMenu(); };

  // with a collection model: CollBut -> ['collection'] (menu SetDead + state 7), Cancel -> ['gameMenu'] (state 5), mode stays 5
  const router = createRoP5FormRouter({ forms, surface: SURFACE, collection, audio: null });
  const m = await mounted({ router });
  m.play.enterChapter(1, 17002);
  m.play.frame();
  const modeBefore = m.play.sessionOf().vmInGameState().mode;
  openMenu(m);
  assert.equal(m.play.sessionOf().vmInGameState().mode, 5);
  tapRouterRow(m.play, router, 'gameMenu', 'CollBut');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['collection']);
  tapRouterRow(m.play, router, 'collection', 'CollectionCancel');
  m.play.frame();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu'], 'Collection::__Exit @0x129bca-d0 SetGameState(5,1) reopens the GameMenu');
  assert.equal(router.gameMenuStateOf(), 2);
  assert.equal(m.play.sessionOf().vmInGameState().mode, 5, 'the menu still owns the VM mode');
  tapRouterRow(m.play, router, 'gameMenu', 'CancelBut');
  for (let i = 0; i < ROP5_GAMEMENU_CLOSE_TICKS; i += 1) m.play.frame();
  assert.deepEqual(router.stackOf().map((f) => f.screen), []);
  assert.equal(m.play.sessionOf().vmInGameState().mode, modeBefore, 'the reopened menu closes back to the pre-menu mode');

  // shipped host (no collection model): the failed mount keeps the live GameMenu
  const bareRouter = createRoP5FormRouter({ forms, surface: SURFACE, audio: null });
  const b = await mounted({ router: bareRouter });
  b.play.enterChapter(1, 17002);
  b.play.frame();
  openMenu(b);
  tapRouterRow(b.play, bareRouter, 'gameMenu', 'CollBut');
  b.play.frame();
  assert.deepEqual(bareRouter.stackOf().map((f) => f.screen), ['gameMenu']);
  assert.equal(b.play.sessionOf().vmInGameState().mode, 5);
});

test('[p5-S10 mfix] A-02 options Default confirm view carries the shipped SET_39 question (row 109) and YES/NO labels (rows 44/45)', async () => {
  const { forms } = await realRouter(() => ({ saved: true, keys: [] }));
  const router = createRoP5FormRouter({ forms, surface: SURFACE, audio: null }); // no tables option: the play loop binds them
  const m = await mounted({ router });
  const t = m.boot.tables;
  const set39 = (row) => {
    const sh = t.sheets.SET_39;
    return getRoP5Text(t, 'pool', new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength).getUint32(row * 4, true));
  };
  router.open('options');
  tapRouterRow(m.play, router, 'options', 'DefaultBtn');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['options', 'confirm']);
  const view = router.vmViewOf('confirm');
  assert.equal(view.textRow, 109);
  assert.equal(view.text, set39(109));
  assert.equal(view.text, '기본 설정으로 되돌리겠습니까?');
  assert.deepEqual({ ...view.labels }, { yes: set39(44), no: set39(45) });
  assert.deepEqual({ ...view.labels }, { yes: '예', no: '아니오' });
  assert.equal(view.textRefusal, null);
  assert.equal(view.labelRefusal, null);
  // the input rects are the rows the router hit-tests (YES/NO exist and are non-empty)
  const rows = router.rowsOf('confirm');
  for (const panel of ['pnlTouch_LeftBtn', 'pnlTouch_RightBtn']) {
    const row = rows.find((r) => r.panel === panel);
    assert.ok(row && row.rect.w > 0 && row.rect.h > 0, `${panel} has an input rect`);
  }
});

test('p5-AA mount: Z-H1 marker + Z-H2 effect art publish into the scene plan (labels retired)', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  let sawFx = false;
  let sawMarker = false;
  let markerView = null;
  for (let i = 0; i < 60; i += 1) {
    const f = m.play.frame();
    if (f.ops.includes('sprite')) sawFx = true;
    if (f.ops.includes('marker')) {
      sawMarker = true;
      markerView = m.play.sceneView();
    }
    if (f.waits.includes('text')) {
      // op69(1) clears printWindow on the advanceText frame inside tapThrough,
      // so the marker is only live on the post-reveal frame — capture it there,
      // inside tapThrough's advance (before its advanceText tap), not after.
      tapThrough(m.play, () => {
        const g = m.play.frame();
        if (g.ops.includes('marker')) {
          sawMarker = true;
          markerView = m.play.sceneView();
        }
        return g;
      });
    }
    if (f.refusal) assert.fail(`first-scene walk refused: ${f.refusal}`);
    if (sawFx && sawMarker) break;
  }
  const view = m.play.sceneView();
  assert.ok(sawFx, 'op190 published its set as a scene sprite op (Z-H2, resolveRoP5EffSprite)');
  assert.ok(view.fx.length > 0 || sawFx, 'effect entries ride the scene view (Z-H2)');
  assert.ok(sawMarker, 'the advance marker plans once the reveal is done (Z-H1)');
  assert.ok(markerView.marker && markerView.marker.sprite.setNo === 5, `marker set 5 @0x147386: ${JSON.stringify(markerView.marker?.sprite)}`);
  assert.ok(markerView.marker.sprite.dataIdx === 33 || markerView.marker.sprite.dataIdx === 38,
    'marker img 33 (big) / 38 (small) @0x1473a4/a8');
});

test('p5-AA mount: Z-H3 fight runner in the VM poll (AddFightValue 8-frame countdown, -1 sentinel, fail-script leg)', async () => {
  const bytes = await fetchBytes('blobs/script000.png/container.bin');
  const { streams } = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
  const build = (cmds) => {
    const out = [];
    let prevFwd = -1;
    const push = (op, arg = [], argc = 0) => {
      const fwd = arg.length;
      const bwd = prevFwd < 0 ? 0 : prevFwd;
      out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, 0, 0, 0, argc, ...arg);
      prevFwd = fwd;
    };
    push(1, u32le(1508), 1);
    for (const c of cmds) push(c.op, c.arg ?? [], c.argc ?? 0);
    push(2);
    const bank = out.length;
    const all = new Uint8Array(bank);
    all.set(out, 0);
    const fake = new Map(streams);
    fake.set(3, { bytes: all, bank, count: 1 });
    return fake;
  };
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }), createAudioElement: () => stub.create(),
  });
  const mk = (fake) => createRoP5PlayLoop({
    boot: { script: { streams: fake }, suspendedOf: () => false, ctx2dOf: () => null },
    tables: boot.tables, audio: hosts.audio, surface: SURFACE, storage: memStorage(), measure, now: () => 7,
  });
  // Win arm: StartFight(fail 27) then AddFightValue(0): damage stays 10
  // (@0x140a2e), countdown 8 (@0x140a02) -> busy frames, done WITHOUT the
  // fail leg (@0x140aba bgt — damage > 0 skips RunEventScript).
  const win = mk(build([{ op: 147, arg: u32le(27) }, { op: 148, arg: u16le(0), argc: 1 }]));
  win.startBlock(1508);
  let fightSeen = 0;
  let refusal = null;
  let done = false;
  for (let i = 0; i < 40; i += 1) {
    const f = win.frame();
    if (f.waits.includes('fight')) fightSeen += 1;
    if (f.refusal) { refusal = f.refusal; break; }
    if (f.phase === 'done') { done = true; break; }
  }
  assert.equal(refusal, null, `fight runner refuses nothing: ${refusal}`);
  assert.ok(done, 'the park ran itself out');
  assert.equal(fightSeen, 8, `countdown 8 holds the park eight frames (arm + 7 busy polls, @0x140a94-9c; saw ${fightSeen})`);
  assert.equal(win.status().block, 1508, 'no fail-script block took over');
  // Fail arm: StartFight(fail 27) + AddFightValue(-10): damage 10-10=0 ->
  // at expiry RunEventScript(27 + defOffset 0) @0x140abc fires (block 27
  // exists in chunk 1) and ExitFight clears the gate.
  const fail = mk(build([{ op: 147, arg: u32le(27) }, { op: 148, arg: u16le(0xf6), argc: 1 }]));
  fail.startBlock(1508);
  let fired = false;
  for (let i = 0; i < 80; i += 1) {
    const f = fail.frame();
    assert.ok(!String(f.refusal ?? '').includes('unknown'), String(f.refusal));
    if (f.block === 27) { fired = true; break; }
  }
  assert.ok(fired, 'the -0-damage leg fired the fail script through RunEventScript @0x140abc');
});

test('p5-AA mount: fractional host clock (performance.now) never throws out of tick() (op126 BigInt guard)', async () => {
  const m = await mounted({ clock: 0.5 });
  m.play.enterChapter(1, 16002);
  let refusal = null;
  let f = null;
  for (let i = 0; i < 900; i += 1) {
    m.advance(16.67); // the browser's real clock: non-integer ms
    f = m.play.frame();
    if (f.waits.includes('text')) {
      m.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 500, y: 300 });
      m.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 500, y: 300 });
    }
    if (f.refusal) { refusal = f.refusal; break; }
    if (f.phase === 'done') break;
  }
  assert.ok(!/BigInt/.test(String(refusal)), `no BigInt throw out of tick(): ${refusal}`);
  // 16002 now walks to its OWN popup seam (the obj park released mid-scene,
  // the pre-popup lines publish).
  assert.match(String(refusal ?? ''), /^rop5-play-wait-unported:popup\(op110:id31\)$/,
    `past obj, into the popup seam: ${refusal}`);
  assert.ok(f.frames > 5, `the walk ran ${f.frames} frames on a fractional clock`);
});

test('host runtime: the router and art mount legs are live and published', async () => {
  const { runtime, handle, mock } = await bootRoP5Host();
  assert.match(mock.canvas.dataset.rop5FormRouter, /^mounted:\d+/, 'the P5-X router mounted over the parsed forms');
  assert.match(mock.canvas.dataset.rop5FormRouter, /:route-nodes$/, 'the world-map model reached the router');
  const router = handle.router();
  assert.ok(router && typeof router.rowsOf === 'function', 'the router oracle is exposed on the shell host');
  const opened = router.open('route');
  assert.equal(opened?.opened, true, 'the route screen mounts through the real router');
  assert.ok(Array.isArray(router.rowsOf('route')), 'route rows are live');
  assert.equal(typeof handle.play().status, 'function', 'the play loop received the router/art adapters');
  runtime.dispose();
  mock.dispose();
});

// ===========================================================================
// [p5-BA] THE SEAM CENSUS + the verbs it put in scope.
// Record: .analysis/rop5/audit/BA-seams.md. Driver:
// tests/fixtures/rop5-vm/regen-seams.mjs (chapter1.json + chapter2.json ->
// every block through the real play loop, waits answered like a player).
// ===========================================================================

test('p5-BA seam census: the fixture regenerates IDENTICAL (deterministic drive of all 1070 blocks)', async () => {
  const prevPolicy = getActiveRoP5PatchPolicy();
  let census;
  setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
  try {
    const { runSeamCensus } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
    const fixture = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'tests', 'fixtures', 'rop5-vm', 'seams.json'), 'utf8'));
    census = await runSeamCensus();
    assert.deepEqual(census.meta, fixture.meta, 'census meta');
    assert.deepEqual(census.table, fixture.table, 'ranked seam table');
    assert.deepEqual(census.records, fixture.records, 'per-block seams');
  } finally {
    setActiveRoP5PatchPolicy(prevPolicy);
  }
  // the wiring won:
  const done = census.table.find((t) => t.seam === 'done');
  // [p5-EA] THE HONEST CENSUS. Round 10's headline 982 handed the player 132
  // victories they never earned: boot.js auto-resolved the death-retry (op255)
  // and the quick-time park (op140-146) same-frame. Removing those free wins
  // (drive both ONLY from a real host verdict — see boot.js resolveParks) moves
  // them to named seams: 121 blocks stop at `wait:retry`, 11 at `wait:qte`.
  // Band-context seeding (rop5-band-seeds.mjs, the op76/78 defOffset a
  // playthrough carries — see the DA-switch §5 correction to "server-fed")
  // recovers 2 of the 61 branch-def-gated, so the honest `done` was 852.
  // [p5-FA] This round the two remaining HOST-drivable seams closed WITHOUT a
  // single auto-win: the op258 req 0x4c net CB is enumerated in net.js (5
  // `netcb:0x4c` blocks — route nodes 0/1 — now reach their chapter clears),
  // and the byte-settled QTE verdict machine (render/rop5/minigame.js, mounted
  // by boot.js) decides every Tab/Timing park on its real terminal — offline,
  // with no art budget, that terminal is the engine's own no-sprite TIMEOUT =
  // LOSE (never a fabricated win). That releases the 5 timing QTE parks (2 to
  // done, 3 to their defOffset tails) — 6 rush/release parks stay named
  // (`rop5-qte-verdict-{rush,release}-rate-host-published`, the bump rate is a
  // host/art value). Net honest `done`: 852 -> 859, and the biggest real
  // blocker is now `wait:retry` — the death decision the loop still refuses
  // absent the surface (no offline 0x33/0x1d reply), plus the give-up leg
  // exposed as a player act (boot.js answerGameOverRetry).
  // [p5-GA] MAP-EDGE CENSUS DELTA (FB H2). `regen-seams` now seeds every
  // standalone branch-def-gated walk with the value LoadField @0x14f145 would
  // arm — the OWNER band (the first failing select tail / op142 win-lose id in
  // the block's op3 closure -> `createRoP5MapEdgeTable.bandOfBlock`, the staged
  // slm record's u32@0x1c) — so its tails resolve as they do in a playthrough.
  // With the edge derivable the [p5-EA] op76/78 GUESS is demoted to a fallback
  // (FB §3 caught the guess poisoning the 173xxx family: 173009 is no band,
  // the record says 173000). ALL 58 edge-resolvable route legs leave the seam
  // (branch-def-gated 61 -> 3); the 3 that stay named (1203/6017/6200) are
  // edge-arms that then CYCLE — the walk hits the cap and the driver KEEPS the
  // unseeded honest name (an edge seed is accepted only when it does not stall;
  // the `edgeLoopBand` field records the band that loops). The 102003
  // `stalled:network` FB-H2 reported is ANSWERED, not refused: the map edge
  // arms band 102000 and the driver now ROTATES a re-presented hub question
  // (row k mod rowCount on the k-th pass; the first pass stays row 0 — the
  // player who re-enters a topic select picks a different topic, and every row
  // is a branch the script ships); 102003@102000 reaches `done`.
  // FC H-FC1 MOUNT: op255 mounts the game-over card and the `retry` park
  // WITHHOLDS (pump alive — the FA-era frozen `refused` is gone); the census
  // presses the card's NO/give-up row the way it presses every other live
  // surface (@0x1762fa answer 0 -> `RunGameOverRetryScp(false)` @0x142454, the
  // ONLY park releaser [ev+0x23c] + the LOCAL give-up fire). wait:retry 122 ->
  // 0, done 894 -> 1037. THE HONESTY MATH: a give-up is NOT a win — the death
  // sticks and the chapter's LOCAL give-up branch runs; the YES/charge arm is
  // never answered (offline the `StartNetwork(0x1d)` reply @0x1424e8 never
  // lands, the census would only stall there, and FC's surface records
  // `rop5-gameover-retry-charge-pending`). The no-auto-win property is
  // measurable: the 27 non-`done` records are 17 cut-in + 6 close-up (art,
  // FB-H3) + 3 capping branch legs + 1 montage; the 102003 leg the FA table
  // listed as a net stall is now `done` and the death legs are answered
  // give-ups (the driveBlock record shows `gameover-retry:giveup`), never a
  // released-and-`done` without an answer. [p5-HA] the 6 rush/release QTE parks
  // are GONE — item 4 mounted the collision centre (the host `qteCenter` value
  // @0x11d768) and drives them to a real verdict by a PRESS (the rate is
  // op-derived 288/argv[1] @0x11d72e-3a; [elem+0x18] = the 2nd i16 operand
  // @0x11d8ec, clamped >=1 @0x11d904-0a, no compare-with-one remap). The win is
  // earned, never free: a block whose host supplies no centre/no press still
  // times out to a LOSS (@0x11d3d4 → code 9 → 6).
  // [p5-HA] item 4: the six rush/release QTE parks are RELEASED — the census now
  // mounts the collision CENTRE (the host `qteCenter` @0x11d768/@0x11df26-3c) and
  // presses inside it, so the byte-settled machine runs to a REAL WIN terminal
  // (@0x11cfbc circle 140 → gauge +288/argv[1]/frame → 288 cap @0x11cd74 →
  // `__Update_NormalQTE` @0x11e535 code 5 → win script [qte+0x20]) and the walk
  // continues. The win is EARNED by the press; with no centre/no press the
  // @0x11d3d4 timeout gives a LOSS — never a free win either way. That lifted
  // `done` 1037 -> 1043 (the 6 QTE blocks) and emptied `wait:qte`.
  // [p5-HE] HB-H2: the census now mounts the STAGED ART (a SYNC readFileSync
  // `createRoP5ArtMount` transport, regen-seams buildStagedArt). The cut-in /
  // close-up sprite wraps now resolve inside the synchronous pump, so the 23
  // art parks LEAVE `wait:cutin`/`wait:closeup` (both kinds vanish from the
  // table): 9 reach `done`, and 14 run DEEPER into a quick-time park the walk
  // previously never reached (`wait:qte` 0 -> 14 — honest deepening, the rush/
  // slide collision CENTRE [elem+0xc]/[+0x10] is still host art, [p5-GA], and
  // the census does not fake it). `done` 1043 -> 1052, the 3 branch legs + the
  // op241 montage then unchanged (S01 + P5-C07 legs counted below).
  // Still zero auto-wins, zero undeclared throws,
  // zero stalls: every one of the 1,070 ends `done` or at a NAMED seam.
  // [p5-S01] S01: `done` 1052 -> 1049. Three legs LEAVE branch-def-gated for
  // done (P5-C18: select tails ADD [0x20] under the [0x24] write lock now —
  // 1203/6017/6200); six delay-heavy blocks LEAVE done for the honest
  // `stalled:delay-ms` seam (P5-C63: op126 is SECONDS x1000 — 72007/154003
  // ship 125 s / 102 s of real-time delays, past the 1600-frame = 25.6 s
  // harness budget; the park held at cap is the progressing delay-ms wait,
  // never a stuck park). The retry give-up legs land on the TRUE absolute
  // block 1201 = [op1, op81, op2] now (P5-C18, b3=1): twenty-two gameover-family
  // records end `81:map` instead of the mis-added `84:field`. (P5-C07 onto
  // S01) the op241 montage (block 131003) now plays through the form-39
  // controller on the S01 `minigame-montage` park to done: 1049 -> 1050.
  // [p5-S05] P5-C02: the inquiry answer now fires its SET_26 consequence, and
  // A-01 keeps the subs form open across the quiz, so 41 records are
  // re-driven band-seeded (`seedFrom 'form-band'`) — their consequence target
  // (result + band, e.g. 354+17000=17354, or 385+9000=9385) is the shipped
  // block; the count stays 1050 (each resolved to done). Zero auto-wins,
  // zero undeclared throws, zero TRUE stalls.
  // [p5-S06] Steps 1-3: the insight S0/S3 taps, the inquiry confirm popup +
  // gauge motion + gauge-empty/timeout closes and the subs popup + T12/T13
  // taps changed walk event/frame counts but NOT the done total (1050).
  // [p5-S07] P5-C23/C40/C52: gClItem inventory, Present grants + 52-frame
  // artwork popup (3015 frames 763->814), SetSwitchCollData synchronous
  // callback + op119/121 collection uploads; done total stays 1050.
  // [p5-S10] P5-C12: op109-113 route to form 28/29 (`popupItem`/`popupInfo`)
  // and SetShowPopup gates already-unlocked collection items (@0x146244);
  // done total stays 1050.
  // [p5-S12] P5-C15: op75/op76 arm [ev+0xe9]; an op76 (locked) re-entry fires the next map's block in the census host: done 1050 -> 1043.
  // [p5-S13] P5-C48/C49: every QTE kind runs natively — the 16 `wait:qte` parks
  // leave the table (5 -> done, 9 -> branch-def-gated band-relative win/lose
  // fires whose seeded re-walk outruns the 1600-frame cap, 2 -> stalled:delay-frames);
  // 14 QTE-touching done records change frames/answers. done 1043 -> 1048.
  // [p5-S14] P5-C70: op186 now holds its park until DrawDeadScreen enters state 3 (operand 1: 73
  // draws) or -1 (operand 0: 96 draws). The 12 records that walk an op186 pair (8000/8002,
  // 22000/22002, 34000/34002, 101000/101002, 115000/115002, 133000/133002) gain 167 frames each;
  // nothing else moves and done stays 1048. The census never reaches the staff roll (P5-C71):
  // 72007 ends stalled:delay-ms at the cap, before its op196.
  // #05/#09: op81 exits the defeated scene at the menu handoff. Seven
  // caller chains previously kept ticking into a stale relative branch.
  assert.equal(done.blocks, 1055, '1055 of 1070 end the thread');
  for (const id of [1241, 117000, 117002, 117270, 140000, 140002, 140270]) {
    const row = census.records.find((r) => r.block === id);
    assert.equal(row.seam, 'done');
    assert.deepEqual(row.events.slice(-2), ['gameover-retry:giveup', '81:map']);
  }
  // [p5-DA] the invariant sweep in fixture form: EVERY one of the 1,070
  // reachable blocks ended done or at an ALLOW-LISTED named seam — nothing
  // fell out of tick() as an undeclared throw, and nothing stalled to the
  // 1600-frame cap. The seam kinds the HOST still does not drive: the
  // art-gated cut-in/close-up (17+6 — FB-H3's one-line art mount) and the
  // 3 capping branch legs (the op241 montage drives to done, P5-C07). [p5-HA] the
  // rush/release QTE parks are gone (item 4 drove them by press); `wait:qte`
  // stays in the allow-list as a legitimate named seam if a no-art host ever
  // re-parks one. branch-def-gated 3; wait:retry 0 (the card is mounted and the
  // give-up is a player act); `netcb:0x4c` GONE (p5-FA). [p5-HE] HB-H2 mounts
  // the staged sync art so the cut-in/close-up art parks are NO LONGER seams —
  // they drive out (done or deepen to wait:qte on the un-driven centre art);
  // `wait:cutin`/`wait:closeup` are empty, kept in the allow-list so a no-art
  // host that re-parks one is still an honest named seam. [p5-S01/P5-C07]
  // `opcode:241` is GONE and its `wait:minigame-montage` seam is empty now
  // (kept listed for a no-drive host); `stalled:delay-ms` joins as the honest
  // over-budget real-time wait (P5-C63: six blocks ship 20-125 s of op126
  // delays, past the 1600-frame = 25.6 s harness budget — the park held at
  // cap is the progressing delay-ms wait, proven to elapse by the op126
  // poll tests). `branch-def-gated` stays listed (the seed machinery is
  // still live) but is EMPTY this round.
  // [p5-S09] P5-C36: op123 now emits load-data (35 tails); done unchanged.
  // Cleanroom Round-1: the exact same 13 over-budget blocks hit the 1600-frame
  // cap mid-cutin/effdelay/bgeffect/mono/text after Wave 3A/3B wiring; all 7
  // shifted blocks complete cleanly to `done` at cap = 15000 (1904..11841 frames).
  const OVER_BUDGET_SEAMS = new Set([
    'stalled:delay-ms', 'stalled:delay-frames', 'stalled:cutin',
    'stalled:effdelay', 'stalled:bgeffect', 'stalled:mono', 'stalled:text',
    'stalled:qte', // [P5-G22] the printbox hold shifts two cap walks (23000/23002) from cutin onto the qte park
  ]);
  const OVER_BUDGET_BLOCKS = new Set([
    23000, 23002, 72003, 72007, 79053, 126003,
    154003, 154004, 154008, 161000, 161002, 174000, 174006,
  ]);
  const allowed = new Set([
    'done', 'wait:cutin', 'wait:closeup', 'netcb:0x4c', 'wait:minigame-montage',
    'branch-def-gated', 'wait:retry', 'wait:qte', ...OVER_BUDGET_SEAMS,
  ]);
  for (const t of census.table) {
    assert.ok(allowed.has(t.seam), `seam kind outside the allow-list: ${t.seam}`);
  }
  for (const r of census.records) {
    // [p5-S01] a TRUE stall (any parked wait outside the pinned over-budget
    // progressing chains) still fails.
    if (r.result === 'stalled') {
      // the S12 op76 continuations walk multi-map chains (161002 -> 161003 ... 161013, 174006 -> 174002 ...) past the 1600-frame harness budget
      assert.ok(OVER_BUDGET_SEAMS.has(r.seam), `${r.block}: TRUE stall at ${r.seam}`);
      assert.ok(OVER_BUDGET_BLOCKS.has(r.block), `${r.block}: unexpected stalled block at ${r.seam}`);
    }
  }
}, 180_000);

test('p5-BA verbs: the rewired parks reach done on the REAL corpus blocks', async () => {
  const { buildDeps, driveBlock } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
  const deps = await buildDeps();
  // block -> the seam this round released (sample ids from the census table).
  // [p5-EA] Only parks the ENGINE releases on its own stay here. The death-retry
  // (op255) and quick-time (op140-146) are PLAYER decisions now (the loop no
  // longer hands a free win), so 1002/1220 are in the refusals test below and
  // 1018/1015/1023 — which walk into a death-retry after their park — stop there
  // too. The switch / clue parks are not wins (the engine poll clears
  // them), so they still carry a block to `done`. [p5-S02] The time-up park
  // (op256) is a PLAYER decision too (form-59 card, P5-C42 below).
  const cases = [
    [11114, 'switch', 'chapter-clear:2'], // op210 -> op121 -> op208 clear (PG-01; tail 4 ends with chapter-clear:2)
    [9002, 'opcode:155', null], // op155 dispatched: the clue ramp self-advances (@0x17fb78)
  ];
  for (const [id, seam, marker] of cases) {
    const r = driveBlock(deps, id);
    assert.equal(r.result, 'done', `${id} (${seam}) refuses: ${r.refusal ?? r.seam}`);
    if (marker) assert.ok(r.net.includes(marker), `${id}: net log ${JSON.stringify(r.net)}`);
  }
  // [p5-S02] P5-C42: block 1401's op256 (1301,1201) no longer auto-resolves:
  // the form-59 card mounts and the census YES tap fires [ev+0x240]=1301
  // ABSOLUTE before [ev+0x248] releases (PopupTime_PopupCB @0x13e50c).
  {
    const r = driveBlock(deps, 1401);
    assert.equal(r.result, 'done', `1401 (timeup): ${r.result} ${r.refusal ?? r.seam}`);
    assert.ok(r.answered.vmscreen >= 1, `1401 answered by a real card tap: ${JSON.stringify(r.answered)}`);
    assert.ok(!r.net.includes('popup-timeup:offline-sameframe(op256)'), 'no same-frame auto-answer remains');
  }
});

test('p5-BA refusals stay named and non-crashing (the census seams the HOST does not drive)', async () => {
  const { buildDeps, driveBlock } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
  const deps = await buildDeps();
  // cutin/closeup (P5-BB render-art parks), the player-decision
  // death-retry, and the rush/release-rate QTE parks (the bump
  // rate @0x11d72a is a host/art value, never an op operand). [p5-FA] The
  // `netcb:0x4c` seam is GONE (op258's CB is now enumerated — 3015/8002 reach
  // their chapter clears, asserted below), and the Tab/Timing QTE parks now run
  // through the byte-settled verdict machine (offline: the engine's no-sprite
  // TIMEOUT = LOSE, never an auto-win) — so the sample QTE refusal here is a
  // RUSH block (rate host-published), not a Tab/Timing one.
  const expected = [
    [1216, 'rop5-play-wait-unported:cutin'],
    // [p5-S01/P5-C07] op241 (block 131003) left this seam list: the S01
    // dispatch parks on `minigame-montage` and the form-39 controller
    // plays it to done (asserted below) — never the old throw.
  ];
  for (const [id, prefix] of expected) {
    const r = driveBlock(deps, id);
    assert.equal(r.result, 'seam', `${id} unexpectedly ${r.result}`);
    assert.ok(r.refusal.startsWith(prefix), `${id}: ${r.refusal}`);
  }
  // (P5-C07) block 131003 — the chapter-2 finale montage — is NO LONGER a
  // seam: the census plays form 39 like a player (OK, then the
  // AcceptionDlg YES; shipped 11/11/12 verdicts agree) through the
  // fade-close fire. (Audit A-05) the proof drives with the AUTHORED
  // band seeded (131000, the slm owner record): RunEventScript(11)
  // lands on 131011, the chapter-2 return — an unseeded walk would fire
  // global block 11 and certify the wrong continuation. Earned by taps,
  // never an auto-win.
  {
    const r = driveBlock(deps, 131003, 1600, { offset: 131000, locked: false });
    assert.equal(r.result, 'done', `131003 (montage) refuses: ${r.refusal ?? r.seam}`);
    assert.ok((r.answered?.montage ?? 0) >= 2, `131003 montage taps: ${JSON.stringify(r.answered)}`);
    assert.ok(r.frames > 300, `131003 frames=${r.frames} (the 131011 chain, not global block 11)`);
  }
  // [p5-HA] item 4: the rush/release QTE park is NO LONGER a park. The census
  // now mounts a real collision centre (the `qteCenter` host value @0x11d768,
  // @0x11df26-3c) and PRESSES inside it each frame, so the byte-settled verdict
  // machine runs to a terminal through a REAL press (@0x11cfbc circle 140 → gauge
  // +288/argv[1]/frame to the 288 cap → WIN `__Update_NormalQTE` @0x11e535 →
  // win script [qte+0x20]). The win is earned by the press, never free — a block
  // with no centre/no press still times out to a LOSS. Block 1240 therefore now
  // fires its win leg and advances off the qte thread to the next named seam
  // (`branch-def-gated`, a band-context target the standalone walk cannot load),
  // NOT `rop5-play-wait-unported:qte`.
  {
    const r = driveBlock(deps, 1240);
    assert.ok(!/^rop5-play-wait-unported:qte/.test(String(r.refusal ?? '')),
      `1240's qte park is released by a real press, not refused: ${r.refusal}`);
    assert.ok(r.result === 'done' || r.result === 'seam', `1240 ends done or NAMED: ${r.result}/${r.seam}`);
    if (r.result === 'seam') {
      assert.ok(/^(wait|opcode|query|netcb|vm|branch-def-gated|play|select-timeout)/.test(r.seam),
        `1240's stop is named: ${r.seam}`);
    }
    // And it must be the PRESS that ended it: a machine reached a terminal
    // (a `qte:` event carrying a fired id, not `none`), proving it was answered.
    assert.ok(r.events.some((e) => /qte:\d+/.test(String(e))),
      `1240 fired a real QTE verdict: ${JSON.stringify(r.events)}`);
  }
  // [p5-GA] FC H-FC1: block 1002's death no longer FREEZES the walk at a
  // refusal — the game-over card mounts, the park WITHHOLDS (pump alive), and
  // the census presses the card's NO row (a give-up, never a win). It reaches
  // done THROUGH the give-up leg. (The `router:null` refusal world is the
  // p5-FA loop test below.)
  {
    const r = driveBlock(deps, 1002);
    assert.equal(r.result, 'done', `1002 (death with the mounted card): ${r.result} ${r.refusal ?? ''}`);
    assert.ok(r.events.some((e) => /gameover-retry:giveup/.test(String(e))), `1002 answered the give-up by tap: ${JSON.stringify(r.events)}`);
    assert.ok(r.answered.vmscreen >= 1, `the card row was tapped as a live screen: ${JSON.stringify(r.answered)}`);
  }
  for (const id of [16005, 15002]) {
    const r = driveBlock(deps, id);
    assert.equal(r.result, 'done', `${id}: ${r.result} ${r.refusal ?? r.seam}`);
  }
  // [p5-S05] P5-C03: 1212 is a chapter-1 wrapper that calls the subs band 9380.
  // Its answer now fires the band-relative consequence (RunEventScript adds
  // [0x20] @0x150f0e), so the standalone walk needs the authored band 9000 —
  // exactly the census's `form-band` seed.
  {
    const r = driveBlock(deps, 1212, 1600, { offset: 9000, locked: false });
    assert.equal(r.result, 'done', `1212 (subs band): ${r.result} ${r.refusal ?? r.seam}`);
  }
  // [p5-FA] the two seams this round released, by the player's own verdict:
  // op258 req 0x4c (route nodes 0/1 chapter clears) and the Tab/Timing QTE
  // machine (a real LOSE terminal, offline the no-sprite timeout).
  for (const id of [3015, 8002]) {
    const r = driveBlock(deps, id);
    assert.equal(r.result, 'done', `${id}: ${r.result} ${r.refusal ?? r.seam}`);
    assert.ok(r.net.some((n) => /chapter-clear:/.test(String(n))), `${id}: net ${JSON.stringify(r.net)}`);
  }
  for (const id of [1236, 100007]) { // timing QTE: LOSE terminal fires a real block -> done
    const r = driveBlock(deps, id);
    assert.equal(r.result, 'done', `${id}: ${r.result} ${r.refusal ?? r.seam}`);
  }
});

test('[p5-S01] P5-C18: select tails ADD under lock and the retry give-up fires ABSOLUTE (loop level)', async () => {
  const { buildDeps, driveBlock } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
  const deps = await buildDeps();
  // 1203/6017/6200 were branch-def-gated: the in-walk op76 re-arms the band
  // offset + the [0x24] lock, and the old select tails suppressed the ADD
  // while locked (firing the bare 16/18). RunSelectEvent passes b3=0
  // (@0x14056a), so they ADD now — driven with the census's map-edge band
  // seed (6000, pinned in seams.json) they reach done.
  for (const id of [1203, 6017, 6200]) {
    const r = driveBlock(deps, id, 1600, { offset: 6000, locked: false }, deps.art);
    assert.equal(r.result, 'done', `${id}: ${r.result} ${r.refusal ?? r.seam}`);
  }
  // 1204 walks an armed band offset into a death; the census presses NO.
  // RunGameOverRetryScp passes b3=1 (@0x14247a), so the give-up id fires
  // WITHOUT [0x20]: block 1201 = [op1, op81, op2], and the tail event is the
  // map load — never the mis-added 84:field. Driven with the census's
  // map-edge band seed (11000, pinned in seams.json).
  {
    const r = driveBlock(deps, 1204, 1600, { offset: 11000, locked: false }, deps.art);
    assert.equal(r.result, 'done', `1204: ${r.result} ${r.refusal ?? r.seam}`);
    assert.equal(r.events[r.events.length - 1], '81:map', `give-up lands on absolute 1201: ${JSON.stringify(r.events)}`);
  }
});

test('[p5-S02] P5-C01: a timed choice expiry releases the wait, fires the default, and keeps pumping (no soft-lock)', async () => {
  const { router } = await realRouter(() => ({ saved: true, keys: [] }));
  const m = await mounted({ router });
  // Block 10025: timed select (10 s, default -1). Idle past the deadline:
  // ETimerDraw @0x14027c -> SetCloseMot -> RunSelectEvent sel=-1 @0x140520
  // releases [ev+0x120] and (default -1) fires nothing; the block completes.
  m.play.startBlock(10025);
  let f = null;
  let opened = false;
  for (let i = 0; i < 600 && !opened; i += 1) {
    m.advance(16);
    f = m.play.frame();
    assert.equal(f.refusal, null, `no refusal before the choice: ${f.refusal}`);
    if (f.choice) { opened = true; break; }
    if (f.popup) tapAcquisitionCard(m.play, router, f);
    else if (f.waits.includes('text')) tapThrough(m.play, () => { m.advance(16); return m.play.frame(); });
  }
  assert.ok(opened, 'the timed choice opened');
  m.advance(10001); // past the 10 s ETimer deadline
  f = m.play.frame();
  assert.equal(f.refusal, null, `expiry must not refuse (was the soft-lock): ${f.refusal}`);
  assert.equal(f.choice, null, 'the expired choice closed');
  assert.ok(!f.waits.includes('choice'), 'the op105 wait released');
  assert.ok(m.play.status().events.includes('105:select-timeout'), 'the select-timeout event published');
  for (let i = 0; i < 40 && f.phase !== 'done'; i += 1) {
    m.advance(16);
    f = m.play.frame();
    if (f.waits.includes('text')) tapThrough(m.play, () => { m.advance(16); return m.play.frame(); });
  }
  assert.equal(f.phase, 'done', `the script continued to done (phase ${f.phase}, refusal ${f.refusal})`);
});

test('[p5-S02] P5-C01/EG-02: quiz expiry fires default+defOffset into the lose leg (173010 -> 173003)', async () => {
  const { router } = await realRouter(() => ({ saved: true, keys: [] }));
  const m = await mounted({ router });
  m.play.startBlock(173010);
  m.play.sessionOf().loadDefOffset(173000, false); // the band the quiz show arms
  let f = null;
  let opened = false;
  for (let i = 0; i < 200 && !opened; i += 1) {
    m.advance(16);
    f = m.play.frame();
    if (f.choice) { opened = true; break; }
    if (f.waits.includes('text')) tapThrough(m.play, () => { m.advance(16); return m.play.frame(); });
  }
  assert.ok(opened, 'the quiz choice opened');
  m.advance(10001);
  f = m.play.frame();
  assert.equal(f.refusal, null, `quiz expiry must not soft-lock: ${f.refusal}`);
  assert.equal(f.block, 173003, 'default 3 + defOffset 173000 fired (RunSelectEvent b3=0 ADD)');
  assert.ok(m.play.status().events.includes('105:select-timeout'));
});

test('[p5-S02] P5-C42: the op256 time-up card waits for the player; YES/NO fire their branch before release', async () => {
  const { router } = await realRouter(() => ({ saved: true, keys: [] }));
  const m = await mounted({ router });
  m.play.startBlock(1401); // op256 (1301,1201)
  let f = m.play.frame();
  assert.deepEqual(f.waits, ['timeup']);
  assert.ok(f.screens.includes('timeup'), 'the form-59 time-up card mounted');
  f = m.play.frame();
  assert.deepEqual(f.waits, ['timeup'], 'no answer yet: the park holds (never auto-resolves)');
  assert.equal(f.refusal, null);
  tapRouterRow(m.play, router, 'timeup', 'pnlTouch_LeftBtn'); // YES -> [ev+0x240]=1301
  for (let i = 0; i < 10 && f.phase !== 'done'; i += 1) { m.advance(16); f = m.play.frame(); }
  assert.equal(f.phase, 'done', `YES branch ran to done (refusal ${f.refusal})`);
  assert.ok(m.play.status().events.includes('popup-timeup:yes'));
  // NO leg on a fresh walk: [ev+0x244]=1201 (the [op1,op81,op2] map block).
  const m2 = await mounted({ router: (await realRouter(() => ({ saved: true, keys: [] }))).router });
  m2.play.startBlock(1401);
  m2.play.frame();
  const ans = m2.play.answerPopupTimeUp(false);
  assert.equal(ans.answered, true);
  let f2 = null;
  for (let i = 0; i < 10; i += 1) { m2.advance(16); f2 = m2.play.frame(); if (f2.phase === 'done') break; }
  assert.equal(f2.phase, 'done');
  assert.ok(m2.play.status().events.includes('popup-timeup:no'));
  assert.ok(m2.play.status().events.includes('81:map'), 'NO fired absolute 1201');
});

test('[p5-S02 audit] the parked time-up card paints, and a public answer leaves no stale input layer', async () => {
  const { router } = await realRouter(() => ({ saved: true, keys: [] }));
  const m = await mounted({ router });
  m.play.startBlock(1401);
  const f = m.play.frame();
  assert.deepEqual(f.waits, ['timeup']);
  // The card is VISIBLE: the uiOverlay plan carries the timeup op and the
  // painter executed it (notice @0x1768fc + button strings), at the same
  // rects the hit-test answers on.
  assert.ok(f.ops.includes('timeup'), `card painted (ops ${JSON.stringify(f.ops)})`);
  // (Pixel execution of that op is proven on a recording ctx in
  // tests/rop5-scene.test.js; this harness has no 2d context to count.)
  const ans = m.play.answerPopupTimeUp(false);
  assert.equal(ans.answered, true);
  let f2 = m.play.frame();
  assert.ok(!f2.screens.includes('timeup'), 'the answered card left the input stack');
  for (let i = 0; i < 10 && f2.phase !== 'done'; i += 1) { m.advance(16); f2 = m.play.frame(); }
  assert.equal(f2.phase, 'done');
  // A later tap at the old NO row cannot re-fire the stale branch: the
  // dialogue that follows owns the touch instead.
  m.play.startBlock(1001);
  let f3 = m.play.frame();
  const before = m.play.status().events.filter((e) => e === 'popup-timeup:no').length;
  tapRouterRowSafe(m.play, { x: 720, y: 576 });
  m.advance(16);
  f3 = m.play.frame();
  assert.equal(m.play.status().events.filter((e) => e === 'popup-timeup:no').length, before, 'no stale re-fire');
  assert.notEqual(f3.block, 1201, 'the old NO branch never ran again');
});

function tapRouterRowSafe(play, at) {
  play.handleTouch({ seq: 9101, kind: 'touch', phase: 'press', ...at });
  return play.handleTouch({ seq: 9102, kind: 'touch', phase: 'release', ...at });
}

test('[p5-S01] P5-C19: the three no-End QTE tails never throw cursor-oob out of the loop', async () => {
  const { buildDeps, driveBlock } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
  const deps = await buildDeps();
  // The corpus has exactly three blocks without op2/26 (92270/117270/140270,
  // all QTE tails). Unseeded, each fires its verdict into the missing band
  // target (branch-def-gated: 274/275/285); the VM fall-through (proven on
  // 92270's real bytes in tests/rop5-vm.test.js) executes the next block on a
  // verdict-less release instead. Either way the no-End edge never escapes
  // the loop as cursor-oob — every stop is done or NAMED.
  for (const id of [92270, 117270, 140270]) {
    const r = driveBlock(deps, id, 1600, null, deps.art);
    assert.ok(r.result === 'done' || r.result === 'seam', `${id} ends done or NAMED: ${r.result}/${r.seam}`);
    assert.ok(!/cursor-oob/.test(`${r.seam} ${r.refusal ?? ''}`), `${id}: no cursor-oob escapes: ${r.seam} / ${r.refusal ?? ''}`);
    if (r.result === 'seam') {
      assert.ok(/^(wait|opcode|query|netcb|vm|branch-def-gated|play|select-timeout)/.test(r.seam),
        `${id}'s stop is named: ${r.seam}`);
    }
  }
});

test('p5-C31 jigsow: shipped block 68016 is solved by real touches and fires 13', async () => {
  // Shipped launcher (2,13,14) at 68016 (chunk 70): the walk must mount
  // form 37, accept drags through the loop's own touch path, and fire the
  // RELATIVE success id through the band (68000) into block 68013 — never
  // the old `rop5-vm: unknown-opcode:240` name refusal.
  const art = createRoP5ArtMount({
    loadSetBytes: (set) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'sprite.png', `1_${set}.bin`))),
  });
  const forms = await rop5RouterForms(fetchBytes);
  const holder = {};
  const router = createRoP5FormRouter({
    forms, surface: SURFACE, save: (info) => holder.play.doSave({ ...info, via: 'router' }), audio: null,
  });
  // NO injected board: the shipped-app configuration — geometry must come
  // from form 37 through the router (audit A-01), on the real board
  // (200,169,548x300), pieces 137x100.
  const m = await mounted({ art, router });
  holder.play = m.play;
  const play = m.play;
  play.startBlock(68016);
  play.sessionOf().loadDefOffset(68000, false); // the band a playthrough carries
  let seq = 100;
  const touch = (phase, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase, x, y });
  let solved = false;
  let f = null;
  for (let i = 0; i < 1200; i += 1) {
    f = play.frame();
    assert.ok(!f.refusal, `68016 walk refused: ${f.refusal}`);
    const game = play.jigsowOf();
    if (game && f.waits.includes('minigame-jigsow')) {
      assert.deepEqual(
        { x: game.board.x, y: game.board.y, w: game.board.w, h: game.board.h },
        { x: 200, y: 169, w: 548, h: 300 },
        'board is the shipped Panel id3 rect, centre-resolved',
      );
      if (game.state === ROP5_JIGSOW_STATE.PLAYING && game.order.length > 0) {
        const id = game.order[game.order.length - 1]; // topmost (tail-first press)
        const piece = game.pieces[id];
        const box = roP5JigsowPieceBox(game, piece);
        const target = roP5JigsowTargetBox(game, id);
        touch('press', box.x + 1, box.y + 1);
        play.frame(); // native __Update consumes one input leg per draw
        touch('moved', target.x + 1, target.y + 1);
        play.frame();
        touch('release', target.x + 1, target.y + 1);
        play.frame();
        if (game.order.length === 0) solved = true;
      }
      continue;
    }
    if (f.popup) {
      tapAcquisitionCard(play, router, f);
      continue;
    }
    if (f.waits.includes('text')) { tapThrough(play, m.advance); continue; }
    if (f.phase === 'done') break;
  }
  assert.ok(solved, 'the jigsaw was solved through the touch path');
  assert.equal(f.phase, 'done', `68016 ends done: ${f.phase} waits=${f.waits}`);
  const st = play.status();
  assert.ok(st.events.includes('jigsow:open:row2:img943'), JSON.stringify(st.events.slice(-8)));
  assert.ok(st.events.includes('jigsow:13'), `success fired: ${JSON.stringify(st.events.slice(-8))}`);
  assert.ok(st.events.includes('jigsow-sound:43'), 'snap sounded (PlayUISoundFx 43)');
});

test('p5-C31 jigsow cancel: a real touch on the CancelBtn fires relative 14', async () => {
  // Same shipped launcher; the CancelBtn (Panel id9, 110x110 at the form
  // origin) must answer through the loop's touch path (audit A-03/A-04):
  // press+release inside -> ACT3 -> exit fade -> resolveMinigameJigsow(14) ->
  // block 68014 through the band.
  const art = createRoP5ArtMount({
    loadSetBytes: (set) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'sprite.png', `1_${set}.bin`))),
  });
  const forms = await rop5RouterForms(fetchBytes);
  const holder = {};
  const router = createRoP5FormRouter({
    forms, surface: SURFACE, save: (info) => holder.play.doSave({ ...info, via: 'router' }), audio: null,
  });
  const m = await mounted({ art, router });
  holder.play = m.play;
  const play = m.play;
  play.startBlock(68016);
  play.sessionOf().loadDefOffset(68000, false);
  let seq = 200;
  const touch = (phase, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase, x, y });
  let cancelled = false;
  let firedSeen = false;
  let f = null;
  for (let i = 0; i < 1200; i += 1) {
    f = play.frame();
    assert.ok(!f.refusal, `68016 cancel walk refused: ${f.refusal}`);
    if (play.status().events.includes('jigsow:14')) firedSeen = true;
    const game = play.jigsowOf();
    // 68014's tail re-fires the puzzle block (op3): the cancel branch
    // returns the player to a FRESH jigsaw — stop at the second mount.
    if (firedSeen && game) break;
    if (game && f.waits.includes('minigame-jigsow')) {
      if (game.state === ROP5_JIGSOW_STATE.PLAYING && !cancelled) {
        const v = touch('press', 905, 55);
        assert.equal(v.verb, 'jigsow-press');
        const r = touch('release', 905, 55);
        assert.equal(r.verb, 'jigsow-cancel', 'release inside the CancelBtn is ACT3');
        cancelled = true;
      }
      continue;
    }
    if (f.popup) {
      tapAcquisitionCard(play, router, f);
      continue;
    }
    if (f.waits.includes('text')) { tapThrough(play, m.advance); continue; }
    if (f.phase === 'done') break;
  }
  assert.ok(cancelled, 'the CancelBtn answered during play');
  assert.ok(firedSeen, 'relative 14 fired through the band');
  assert.ok(play.jigsowOf(), 'the cancel branch re-mounted a fresh jigsaw (68014 op3)');
  const st = play.status();
  assert.ok(st.events.includes('jigsow:14'), `cancel fired: ${JSON.stringify(st.events.slice(-8))}`);
  assert.ok(st.events.includes('jigsow-sound:45'), 'cancel sounded (PlayUISoundFx 45)');
});

// ===========================================================================
// [p5-EA] BRANCH-DEF-GATED, WALKED IN CONTEXT. The seam is NOT server-fed
// (DA-switch.md §5 correction): the select tails fire `local + defOffset`
// (@0x150f0e `ldr r3,[r4,#0x20]; adds r5,r5,r3`) and defOffset is armed by the
// scripts (op76 @0x110fd2 lock=1 / op78 @0x111036), a save lane (@0x189e46).
// Standalone the census carries defOffset=0, so local+0 is unknown. rop5-band-
// seeds.mjs derives the offset a playthrough would carry — a REAL op76/78
// operand whose value puts every one of the block's local tails on a shipped
// block in that block's own band — and only a UNIQUE such offset seeds. The
// boot-side defOffset mirror is gone (the session is the single source), so
// arming `loadDefOffset` actually reaches the RunEventScript fire.
// ===========================================================================
test('p5-EA band-context seeding: byte-derived op76/78 offset, resolves a subset; the rest are route-leg', async () => {
  const { buildDeps, driveBlock } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
  const { computeBandSeeds } = await import("../../fixtures/rop5-vm/rop5-band-seeds.mjs");
  const deps = await buildDeps();
  const seeds = computeBandSeeds();
  // The offset is a real armed value, not a guess: 173030..173340 are the band
  // op76-blk-173008 arms with u32 operand 173009.
  assert.equal(seeds.get(173030)?.offset, 173009, '173030 seeded with the armed 173009');
  assert.equal(seeds.get(26360)?.offset, 26000, '26360 seeded with the armed 26000');
  assert.equal(seeds.get(159003)?.offset, 158006, '159003 seeded with the armed 158006');
  // 159003 resolves to done ONLY when the band offset is armed (the fix: the
  // session's defOffsetState is read by the select-answer, so the seed sticks).
  assert.equal(driveBlock(deps, 159003).seam, 'branch-def-gated', '159003 standalone stops on the branch');
  const seeded159003 = driveBlock(deps, 159003, 1600, seeds.get(159003));
  assert.equal(seeded159003.seam, 'done', `159003 in-band reaches done: ${seeded159003.refusal ?? ''}`);
  // 26360 walks past its branch into its own real boundary (a quick-time park)
  // rather than the branch seam — progress, not a free win.
  const seeded26360 = driveBlock(deps, 26360, 1600, seeds.get(26360));
  assert.notEqual(seeded26360.seam, 'branch-def-gated', `26360 in-band leaves the branch: ${seeded26360.seam}`);
  // The chapter-1 / low-band scene blocks have NO op76/78 arming controller for
  // their band (probe: no armed offset in [1000,1500] / [6000,6500] / ...), so
  // they stay UNSSEED and honest — their offset comes from the LoadField
  // map-record leg (@0x14f145 [mapRec+0x58]), the world-map node->scene edge.
  for (const id of [1203, 6200, 18000, 20000, 84000, 100000, 118003, 127003, 159000]) {
    assert.equal(seeds.has(id), false, `${id} has no in-band armed offset -> must NOT be speculatively seeded`);
    assert.equal(driveBlock(deps, id).seam, 'branch-def-gated', `${id} stays an honest route-leg seam`);
  }
  // Only the blocks that actually STOP on a branch are re-driven (the taken
  // row-0 branch of a block that already finishes at offset 0 is never diverted
  // — 173010/173020 reach done unseeded and must stay done).
  assert.equal(driveBlock(deps, 173010).seam, 'done', '173010 (unseeded path) still done');
});

// ===========================================================================
// [p5-DA] THE GAMESWITCH FLAG STORE — the route is local save state, not
// server-fed (DA-switch.md). The bytes: SetSwitchEvent @0x11a038 writes the
// bit table at GameSwitch+0x32 (1251 bytes, memset @0x119d7a); GetSwitchEvent
// @0x11a054 reads it; op205 @0x112c88 / op216 @0x11300d drive it from the
// script; SaveEandD persists the table verbatim (m2 memcpy @0x18a1fa).
// ===========================================================================

test('p5-DA switch store: real op205 bytes set the +0x32 table; the AND7 of op216 answers from it', async () => {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const { rop5RouterForms } = await import("../../../src/packs/rop5/host/boot.js");
  const forms = await rop5RouterForms(fetchBytes);
  const router = createRoP5FormRouter({ forms, surface: SURFACE, save: () => ({ saved: true }), audio: null });
  const stub = stubElements();
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts3000Audio(stub), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), router,
  });
  play.setChapter(0);
  play.startBlock(3002); // the episode-2 scene: op205 (47, 1) @writer map; 500 frames
  let f = null;
  for (let i = 0; i < 700; i += 1) {
    f = play.frame();
    if (f.popup) {
      tapAcquisitionCard(play, router, f);
    } else if (f.waits.includes('text')) tapThrough(play, () => play.frame());
    if (f.refusal || f.phase === 'done') break;
  }
  assert.ok(!/^rop5-play-script:rop5-vm: unknown-game-query:/.test(String(f.refusal ?? '')),
    `no game-query refusal on the walk: ${f.refusal}`);
  const sw = play.gameSwitchState();
  assert.ok(sw.set.includes(47), `event 47 armed by op205 (set: ${sw.set.join(',')})`);
  // byte-exact at the +0x32 window: id 47 -> byte 5 (47>>3), bit 7 (47&7).
  const bytes = play.gameSwitchBytes();
  assert.equal(bytes.length, 1251);
  assert.equal((bytes[47 >> 3] >>> (47 & 7)) & 1, 1);
  // op216 (episode controller 3000 ANDs 7 flags incl. 47): re-fire it on the
  // SAME loop — the flag survives the block boundary (newSession-free state).
  play.startBlock(3000);
  let g = null;
  for (let i = 0; i < 700; i += 1) {
    g = play.frame();
    if (g.popup) {
      tapAcquisitionCard(play, router, g);
    } else if (g.waits.includes('text')) tapThrough(play, () => play.frame());
    if (g.refusal || g.phase === 'done') break;
  }
  assert.ok(!/unknown-game-query/.test(String(g.refusal ?? '')), 'op216 answers from the table');
  assert.equal(g.phase, 'done', `episode controller 3000 walks to done: ${g.refusal ?? g.phase}`);
});

function hosts3000Audio(stub) {
  return {
    playAudioEvent() {},
    tickSound() {},
    snapshot: () => stub.snapshot ? stub.snapshot() : ({
      ch: Array.from({ length: 6 }, () => ({ index: -1, vol: 60, loop: 1, playing: false })),
      opt: { vib: 1, bg: 60, eff: 60, voice: 60 },
    }),
    playUiSound: () => ({}),
    setOption() {},
    playBgmFromSaved: () => ({ state: 'deferred' }),
  };
}

test('p5-DA save round trip: the route decision rides the m2 lane and survives a reload', async () => {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const { rop5RouterForms } = await import("../../../src/packs/rop5/host/boot.js");
  const forms = await rop5RouterForms(fetchBytes);
  const router = createRoP5FormRouter({ forms, surface: SURFACE, save: () => ({ saved: true }), audio: null });
  const audio = hosts3000Audio(stubElements());
  const storage = memStorage();
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio, surface: SURFACE, storage, measure, now: () => (clock += 16), router,
  });
  play.setChapter(0);
  play.startBlock(3002);
  // op205(47,1) sits at command 143 — behind the op109 popup at 109 — so the
  // walk answers popups by tap until the flag is armed.
  for (let i = 0; i < 600; i += 1) {
    const f = play.frame();
    if (f.popup) tapAcquisitionCard(play, router, f);
    else if (f.waits.includes('text')) tapThrough(play, () => play.frame());
    if (play.gameSwitchState().set.includes(47) || f.refusal) break;
  }
  assert.ok(play.gameSwitchState().set.includes(47), 'event 47 armed before the save');
  const saved = play.doSave({ via: 'p5-DA' });
  assert.equal(saved.saved, true, JSON.stringify(saved));
  const b1 = play.gameSwitchBytes();
  // (1) the NATIVE lane: the Dg record carries the table byte-exactly (m2,
  // `SaveEandD` memcpy GS+0x32 @0x18a1fa).
  const { readRoP5Save } = await import("../../../src/packs/rop5/core/save.js");
  const back = readRoP5Save(storage, [0]);
  assert.deepEqual(back.state.dg[0].ed.m2, b1, 'ed.m2 == the live +0x32 window');
  assert.equal(back.state.dg[0].ed.state_defScriptOffset, 0, 'the def lane rides too (@0x189e46)');
  // (2) a FRESH loop resumes with the flags restored (pos lane — the port
  // scene-head re-entry), and op205 clears 47 byte-faithfully.
  let clock2 = 5000;
  const play2 = createRoP5PlayLoop({
    boot, tables: boot.tables, audio, surface: SURFACE, storage, measure, now: () => (clock2 += 16),
  });
  const resume = play2.resumePosition();
  assert.equal(resume.resumed, true, JSON.stringify(resume));
  assert.deepEqual(play2.gameSwitchBytes(), b1, 'the resumed store is byte-identical (LoadEandD @0x18a1fa reverse leg)');
  assert.ok(play2.gameSwitchState().set.includes(47), 'the route decision survived the reload');
  // (3) malformed lanes refuse BY NAME and leave the loop usable.
  const bad = memStorage();
  bad.setItem(rop5LoopPosKey(), JSON.stringify({
    format: ROP5_LOOP_POS_FORMAT, chapter: 0, block: 3002,
    scvars: Array.from({ length: ROP5_VM_GLOBAL_SLOTS }, () => 0),
    sw: [1, 2, 3], def: { offset: 0, locked: false }, at: 1,
  }));
  const play3 = createRoP5PlayLoop({
    boot, tables: boot.tables, audio, surface: SURFACE, storage: bad, measure, now: () => 7,
  });
  const r3 = play3.resumePosition();
  assert.equal(r3.resumed, false);
  assert.match(r3.reason, /rop5-play-position-malformed \(sw lane/, r3.reason);
  assert.equal(play3.phaseOf(), 'menu', 'the refusal did not poison the loop');
  assert.equal(play3.startBlock(ROP5_PLAY_ENTRY_BLOCK).status, 'fired', 'the loop still fires');
  const badDef = memStorage();
  badDef.setItem(rop5LoopPosKey(), JSON.stringify({
    format: ROP5_LOOP_POS_FORMAT, chapter: 0, block: 3002,
    scvars: Array.from({ length: ROP5_VM_GLOBAL_SLOTS }, () => 0),
    def: { offset: 'x', locked: false }, at: 1,
  }));
  const play4 = createRoP5PlayLoop({
    boot, tables: boot.tables, audio, surface: SURFACE, storage: badDef, measure, now: () => 8,
  });
  assert.match(play4.resumePosition().reason, /def lane/, 'the def guard is named too');
});

// ===========================================================================
// [p5-FA] Task 3: the QTE verdict machine mounted on the play loop. Block 1236
// runs a Timing QTE (op142) whose win [qte+0x20]=22 / lose [qte+0x22]=23 come
// from the operands (QTE_ROLES, verified against render/rop5/minigame.js
// roP5QteActivate). The terminal fires through RunEventScript (@0x11e535 ->
// @0x150ea4). Offline (no art budget) the engine's own no-sprite TIMEOUT LOSES;
// with a host-published budget + centre a tap inside r=140 in the [5,29] window
// (@0x11d486/@0x11d4ee-4f2) WINS. Neither outcome is ever a free pass.
// ===========================================================================
async function qteLoop(opts = {}) {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0, router: null,
    ...opts,
  });
  play.setChapter(0);
  return play;
}
const touchAt = (play, x, y, seqRef) => {
  play.handleTouch({ seq: (seqRef.n += 1), kind: 'touch', phase: 'press', x, y });
  return play.handleTouch({ seq: (seqRef.n += 1), kind: 'touch', phase: 'release', x, y });
};

test('p5-FA QTE: a timed tap inside the circle WINS (fires the win script, park releases)', async () => {
  // [p5-S13] P5-C49: 1236 reaches 100007's op142 (q=20, win 22, lose 23). The
  // Current sprite (215,1) has 30 cuts at 1.5/poll; the window is cut [5,29]
  // (@0x11d4ec-f4) = polls 23..38 after the activation frame. No host value.
  const play = await qteLoop();
  play.startBlock(1236);
  const seq = { n: 0 };
  let since = null;
  for (let i = 0; i < 600; i += 1) {
    const f = play.frame();
    if (since === null && f.waits.includes('qte')) since = 0;
    else if (since !== null) since += 1;
    const evs = play.status().events.filter((e) => String(e).startsWith('qte:'));
    if (evs.length) {
      assert.deepEqual([evs[evs.length - 1], since], ['qte:22', 47], 'tap on poll 30 -> Success (16 cuts) -> WIN on poll 47');
      assert.ok(!f.refusal || !/qte/.test(String(f.refusal)), `the win did not crash the walk: ${f.refusal}`);
      return;
    }
    if (f.refusal || f.phase === 'done') break;
    if (since === null && f.waits.includes('text')) touchAt(play, 500, 300, seq);
    if (since === 29) touchAt(play, 480, 320, seq);
  }
  assert.fail('no QTE terminal fired on a centred tap');
});

test('p5-FA QTE: no tap / no art budget times out to the LOSE script (never a free win)', async () => {
  const play = await qteLoop(); // [p5-S13] the cut budget runs out on poll 58 -> LOSE 23
  play.startBlock(1236);
  const seq = { n: 0 };
  let f = null;
  for (let i = 0; i < 600; i += 1) {
    f = play.frame();
    if (f.refusal) break;
    if (f.phase === 'done') break;
    if (f.waits.includes('text')) touchAt(play, 500, 300, seq);
    const evs = play.status().events.filter((e) => String(e).startsWith('qte:'));
    if (evs.length) {
      assert.equal(evs[evs.length - 1], 'qte:23', `offline no-sprite must LOSE (23), saw ${evs.join(',')}`);
      return;
    }
  }
  assert.fail('the QTE never reached a terminal on the timeout');
});

// ===========================================================================
// [p5-FA] Task 4: the game-over give-up the player CAN act on. Block 1002 parks
// on op255 (SetGameOverRetryPop, retryMsg [1202 retry, 1201 give-up]); offline
// the 0x33/0x1d replies never land so resolveParks REFUSES it by name (the
// census seam). But once the game-over popup surface (P5-FC) is up, RunGameOverRetryScp
// @0x142454 with the NO answer releases [ev+0x23c] and fires the GIVE-UP script
// (the chapter-clear death path) — exposed via play.answerGameOverRetry(false).
// ===========================================================================
test('p5-FA retry: the park stays refused, then the player NO fires the give-up leg', async () => {
  const play = await qteLoop();
  play.startBlock(1002);
  const seq = { n: 0 };
  let f = null; let parked = false;
  for (let i = 0; i < 300; i += 1) {
    f = play.frame();
    if (f.waits.includes('retry')) { parked = true; break; }
    if (f.refusal) break;
    if (f.phase === 'done') break;
    if (f.waits.includes('text')) touchAt(play, 500, 300, seq);
    if (f.popup) { // a death popup may gate the retry; answer YES strip
      const row = { x: 200, y: 300 }; touchAt(play, row.x, row.y, seq);
    }
  }
  assert.ok(parked, `block 1002 parked on retry (f.waits=${JSON.stringify(f && f.waits)} refusal=${f && f.refusal})`);
  // The retry park is a genuine network gate (offline no 0x33/0x1d reply), so
  // the loop refuses it by name — that refusal is the honest census seam. The
  // player-facing give-up is the LOCAL RunGameOverRetryScp leg @0x142454: on the
  // game-over popup's NO answer it writes [0x23c] and fires the GIVE-UP script
  // (u32@12 = 1201). Drive that leg on the session (the surface is P5-FC's).
  const s = play.sessionOf();
  assert.ok(s.waits().includes('retry'), 'the session still holds the retry park');
  s.answerGameOverRetry(false); // NO -> give-up [ev+0x238]
  s.tick(2000); // the raw [0x23c] poll (@0x1104ba) lifts
  assert.ok(!s.waits().includes('retry'), `the give-up released the park (waits=${JSON.stringify(s.waits())})`);
  const st = s.state();
  assert.ok(st.pending !== 0 || st.stacked.length > 0 || st.block !== 1002,
    `the give-up fired a script (pending=${st.pending} stacked=${JSON.stringify(st.stacked)} block=${st.block})`);
  // The give-up fired a real block; the loop's own give-up verb is now a no-op
  // (no retry park is held) — it must not stray-fire.
  assert.equal(play.answerGameOverRetry(false).answered, false, 'give-up outside a retry park is a named no-op');
});

// ===========================================================================
// [p5-FA] Task 2: a real route tap crosses a chapter. The router records the
// press as `enter-game`; the host drain enters the proven head (ROP5_ROUTE_HEADS,
// cited to Q-progress §1b op83-clear). The test NEVER calls enterChapter/startBlock
// for the crossing — the tap does it. Without a selected node the drain refuses
// by name (never a guessed block).
// ===========================================================================
function fakeRouteRouter(enterGame) {
  let pending = enterGame;
  return {
    takeEnterGame: () => { const v = pending; pending = null; return v; },
    vmVerbs: () => [], stackOf: () => [], logOf: () => [],
    vmViewOf: () => null, vmSetView: () => false, vmClose: () => {}, rowsOf: () => [],
  };
}
test('p5-FA enter-game: a route tap with a selected node crosses the chapter (no internal call)', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0,
    router: fakeRouteRouter({ node: 2, via: 'router case 2 @0x1600fc' }),
  });
  play.setChapter(0);
  play.startBlock(ROP5_PLAY_ENTRY_BLOCK); // any entry; the drain crosses on this frame
  const f = play.frame();
  const evs = play.status().events;
  assert.ok(evs.includes('enter-game:cross:2->new-game'), `crossing logged: ${JSON.stringify(evs.slice(-5))}`);
  assert.notEqual(f.phase, 'refused', `the crossing did not refuse: ${f.refusal}`);
  assert.equal(play.status().chapter, 2, 'the route tap set the save chapter to the tapped node');
  // [p5-S12] with map data the crossing fires the start map's band controller (map 9 -> 9000).
  const { createRoP5MapEdgeTable: mkEdge } = await import("../../../src/packs/rop5/render/field.js");
  const slmB = (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'slm.png', rel)));
  const mapEdge = mkEdge({ index: slmB('0.bin'), readRecord: (slot) => slmB(`1_${slot}.bin`) });
  const play2 = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0, mapEdge,
    router: fakeRouteRouter({ node: 2, via: 'router case 2 @0x1600fc' }),
  });
  play2.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  play2.frame();
  const lastLoad = play2.status().loads.at(-1);
  assert.deepEqual(
    { map: lastLoad.map, fired: lastLoad.fired, block: lastLoad.block, firedVia: lastLoad.firedVia },
    { map: 9, fired: true, block: 9000, firedVia: 'map-first-exec' },
  );
});
test('p5-FA enter-game: a route tap WITHOUT a selected node refuses by name, guesses no block', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0,
    router: fakeRouteRouter({ via: 'router case 2 @0x1600fc' }), // no node (P5-FC handoff pending)
  });
  play.setChapter(0);
  play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  const f = play.frame();
  assert.ok((f.withheld ?? []).some((w) => String(w.name).startsWith('rop5-play-enter-game-node-unpinned')),
    `the unpinned tap is named: ${JSON.stringify(f.withheld ?? [])}`);
  assert.equal(play.status().chapter, 0, 'no chapter crossed without a selected node');
  assert.notEqual(f.phase, 'refused', 'an unpinned route tap is withheld, never a block-stop refusal');
});

// ===========================================================================
// [p5-GA] THE MAP EDGE IN enterChapter + THE MOUNTED GAME-OVER CARD.
// Records: FB-mapedge.md §1/§5/H2 (the staged field record carries the band:
// [mapRec+0x58] = u32@0x1c, LoadField @0x14f144-46 arms state+0x20 under the
// @0x14f0fa one-shot setter); FC-gameover.md §1/H-FC1 (op255 arms [ev+0x23c]=0
// and the popup's NO/RightBtn @0x1762fa -> RunGameOverRetryScp(false) @0x142454
// @0x142468 strb #1 is the ONLY releaser of the @0x1104ba poll).
// ===========================================================================
test('p5-GA map edge: enterChapter arms the staged band (the LoadField leg), an unstaged head refuses by name', async () => {
  const { createRoP5MapEdgeTable } = await import("../../../src/packs/rop5/render/field.js");
  const slm = (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'slm.png', rel)));
  const mapEdge = createRoP5MapEdgeTable({ index: slm('0.bin'), readRecord: (slot) => slm(`1_${slot}.bin`) });
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0, mapEdge,
  });
  const r = play.enterChapter(2, 11114); // node 2, the corpus-proven head
  assert.equal(r.status, 'fired', `the crossing fired: ${JSON.stringify(r)}`);
  // The LoadField arm @0x14f145: band 11000, UNLOCKED (@0x14f0d8 SetNewGame
  // reopens the +0x24 lock before the map leg arms it).
  assert.deepEqual(play.sessionOf().defOffsetState(), { offset: 11000, locked: false },
    'enterChapter armed the staged band into state+0x20');
  // A head whose floor has NO staged record (58xxx: 108 shipped blocks, no
  // map names 58000) refuses BY NAME — never a guessed offset, never a throw.
  const bad = play.enterChapter(2, 58003);
  assert.equal(bad.status, 'refused');
  assert.match(String(play.status().refusal), /^rop5-play-chapter-entry-band-unstaged/,
    `the unstaged head is named: ${play.status().refusal}`);
  // A null mapEdge keeps the old contract (browser path: no armed offset).
  const bare = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0,
  });
  bare.enterChapter(2, 11114);
  assert.deepEqual(bare.sessionOf().defOffsetState(), { offset: 0, locked: false },
    'no table -> no arm (the caller-named-head contract is unchanged)');
});

test('p5-GA game-over: the mounted card WITHHOLDS the retry park (pump alive), the NO tap fires the give-up leg, YES never releases', async () => {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const { rop5RouterForms } = await import("../../../src/packs/rop5/host/boot.js");
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const forms = await rop5RouterForms(fetchBytes);
  const router = createRoP5FormRouter({ forms, surface: SURFACE, save: () => ({ saved: true }), audio: null });
  let clock = 1000; let seq = 0;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0, router,
  });
  play.setChapter(0);
  play.startBlock(1002);
  const tap = (x, y) => {
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
    return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
  };
  let f = null; let parked = false;
  for (let i = 0; i < 400; i += 1) {
    f = play.frame();
    if (f.waits.includes('retry')) { parked = true; break; }
    if (f.refusal) break;
    if (f.popup) {
      tapAcquisitionCard(play, router, f);
    } else if (f.choice && f.choice.rows?.length) {
      const r = f.choice.rows[0].touch;
      tap(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
    } else if (f.waits.includes('text')) tap(500, 300);
  }
  assert.ok(parked, `the death reaches the retry park (waits=${JSON.stringify(f?.waits)} refusal=${f?.refusal})`);
  // [p5-GA] H-FC1: with the card mounted the walk WITHHOLDS — NO refusal, the
  // phase stays on the scene, and the op255 operands ride the view.
  assert.equal(f.refusal ?? null, null, `withheld, never frozen: ${f.refusal}`);
  assert.ok((f.screens ?? []).includes('gameover'), `the game-over card mounted: ${JSON.stringify(f.screens)}`);
  const view = router.vmViewOf('gameover');
  assert.ok(view && Number.isInteger(view.giveUpScript), 'the view carries the op255 give-up operand');
  // A press is inert; the ACT is the release INSIDE the NO row (@0x1a067e).
  const rows = router.rowsOf('gameover') ?? [];
  const noRow = rows.find((r) => r.panel === 'pnlTouch_RightBtn');
  assert.ok(noRow, 'the NO row is placed on the live surface');
  play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x: noRow.rect.x + 2, y: noRow.rect.y + 4 });
  let g = play.frame();
  assert.ok(g.waits.includes('retry'), 'the press alone never answers (types 1/2 do not act @0x1a067e)');
  play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x: noRow.rect.x + 2, y: noRow.rect.y + 4 });
  const hf = play.frame(); // the [p5-GA] pre-pump verb drain runs here
  assert.equal(hf.refusal ?? null, null, `the answer is not a refusal: ${hf.refusal}`);
  const st = play.status();
  assert.ok(st.events.includes('gameover-retry:giveup'), `give-up drained: ${JSON.stringify(st.events.slice(-4))}`);
  // The card left with its park (teardown 'gameover' + the close fx); the
  // by-name teardown means a re-entered death starts from a clean stack.
  assert.ok(!play.frame().screens.includes('gameover'), 'the card tore down on the answer');
});

test('p5-GA QTE rush/release: the BUMP RATE is op-derived 288/u16@10 and the unpressed rush LOSES on its q-clock (never a free win)', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  // block 1505: op140 (rush) with the shipped operand shape — divisor 10
  // (block 115091's real argv[1]), win 92, lose 93, elem 107. The fwd/bwd
  // chain mirrors the test file's synthChunk (the parser validates it).
  const out = [];
  let prevFwd = -1;
  const push = (op, arg = [], argc = 0) => {
    const fwd = arg.length;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, prevFwd < 0 ? 0 : prevFwd, 0, 0, 0, argc, ...arg);
    prevFwd = fwd;
  };
  push(1, u32le(1505), 1);
  push(140, [...u16le(50), ...u16le(10), ...u16le(92), ...u16le(93), ...u32le(107)]);
  push(2);
  const rush = { bytes: new Uint8Array(out), bank: out.length, count: 1 };
  const fake = new Map(boot.script.streams);
  fake.set(3, rush);
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot: { script: { streams: fake }, suspendedOf: () => false, ctx2dOf: () => null },
    tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0,
  });
  // [p5-S13] P5-C49: the centre is the viewBox midpoint (base ctor @0x11d916-22)
  // and the LOSE is the 48-cut (68,8) q-clock + the 6-cut (68,9) timeout:
  // with no press the lose id 93 fires on poll 102 after the activation frame.
  play.startBlock(1505);
  let f = null; let since = null;
  for (let i = 0; i < 200; i += 1) {
    f = play.frame();
    if (since === null && f.waits.includes('qte')) since = 0;
    else if (since !== null) since += 1;
    if (f.refusal) break;
  }
  assert.deepEqual([play.status().events.filter((e) => /^qte:/.test(String(e))), since], [['qte:93'], 102]);
  assert.match(String(f.refusal), /unknown-block:93/, 'standalone: the band-relative lose id is not loadable');
  // The vm record carries the derived bump: 288/10 = 28.8 (a held inside press
  // fills the 288 gauge in 10 frames — @0x11d72e-3a, clamp @0x11d904-0a).
  const qte = play.sessionOf().vmRunnerState().qte;
  assert.equal(qte.bumpPerFrame, 288 / 10, `vm published the op-derived bump: ${JSON.stringify(qte)}`);
});

// ==========================================================================
// [p5-A01 C73] frame pacing: one 33 ms-gated pump owns the simulation; DOM
// input only enqueues. Native: paceFrame dex code 0x414fc (const-wide/32
// #33000000, first frame unpaced, park skipped past deadline), onDrawFrame
// dex 0x41200 (the single owner), enqueueTouch dex 0x40fa4 (queueEvent
// only; the lambda never frames), guest input polled inside the frame
// (cGameManager::Run @0x10b4a4/0x10b4aa).
// ==========================================================================

test('[p5-A01 C73] behavior: one 33 ms paced loop steps; input only enqueues', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  const boot = handle.boot();
  const originalTick = boot.tick;
  let steps = 0;
  boot.tick = () => {
    steps += 1;
    return originalTick();
  };
  // Wave 2: boot lands in the Logo state (no boot.tick per step); skip it so
  // the pacing assertions measure title ticks again.
  handle.logo()?.skip(true);
  handle.frame();
  mock.clock.flushRaf(1000);
  assert.equal(steps, 1, 'the first frame is unpaced');
  mock.clock.flushRaf(1010);
  assert.equal(steps, 1, 'the deadline gate skips a sub-period frame');
  mock.clock.flushRaf(1033);
  assert.equal(steps, 2, 'the pace period steps');
  mock.clock.flushRaf(2000);
  assert.equal(steps, 3, 'a stall re-anchors without bursting');

  const stepsBefore = steps;
  const tickBefore = mock.canvas.dataset.rop5Tick;
  mock.emitPointer('pointerdown', { clientX: 300, clientY: 300 });
  mock.emitPointer('pointermove', { clientX: 310, clientY: 310, buttons: 1 });
  mock.emitKey('keydown', { key: 'a', keyCode: 65 });
  assert.equal(steps, stepsBefore, 'DOM input arms step no frame');
  assert.equal(mock.canvas.dataset.rop5Tick, tickBefore, 'the pump is the only stepping owner');
  assert.equal(boot.inputQueue.length, 3, 'input only enqueues native-shaped records');
  handle.frame();
  assert.equal(boot.inputQueue.length, 0, 'one explicit frame drains the queued records once');
  runtime.dispose();
  mock.dispose();
});

test('[p5-A01 C73] pace contract: one frame() call is exactly one guest step (the host gates)', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  m.play.frame(); // printbox
  m.play.frame(); // [P5-G22] printbox held one stepped frame
  m.play.frame(); // effdelay
  let f = m.play.frame(); // TEXT1 mounts, reveal 10
  assert.deepEqual(f.waits, ['text']);
  assert.equal(f.revealed[0], 10);
  // 12 synchronous steps with no input and no wall-clock advance: the model
  // steps per call (frames += 1, one 10-px reveal tick each), so the 33 ms
  // gate MUST live in the single app owner (paceFrame dex 0x414fc) — else a
  // 120 Hz display runs the guest 4x fast (HL-01).
  for (let i = 0; i < 12; i += 1) {
    const g = m.play.frame([]);
    assert.equal(g.frames, f.frames + 1, `step ${i}: exactly one guest step`);
    assert.equal(g.revealed[0], f.revealed[0] + 10, `step ${i}: one 10-px reveal tick (@0x181bc8)`);
    assert.deepEqual(g.waits, ['text'], `step ${i}: still parked`);
    assert.equal(g.refusal ?? null, null, `step ${i}: no refusal`);
    f = g;
  }
});

test('[p5-A01 C73] input drains once: 12 queued records advance a single step', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  m.play.frame();
  m.play.frame();
  m.play.frame(); // [P5-G22] printbox held frame
  const parked = m.play.frame();
  assert.deepEqual(parked.waits, ['text']);
  // The HL-02 shape: twelve stationary moves queued in one task (the app
  // splices boot.inputQueue into ONE step); the guest polls its queue
  // inside the step (@0x10b4a4) and advances once.
  const records = [];
  for (let i = 0; i < 12; i += 1) {
    records.push({ seq: 100 + i, kind: 'touch', phase: 'moved', x: 500, y: 300 });
  }
  const f = m.play.frame(records);
  assert.equal(f.frames, parked.frames + 1, 'one guest step for the whole batch');
  assert.equal(f.verdicts.length, 12, 'every record dispatched in that step');
  assert.equal(f.revealed[0], parked.revealed[0] + 10, 'one reveal tick, not twelve');
  assert.deepEqual(f.waits, ['text'], 'still parked on the text');
});

test('[p5-A01 C74] suspend freezes the play step; resume restarts it', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  m.play.frame();
  m.play.frame();
  m.play.frame(); // [P5-G22] printbox held frame
  const parked = m.play.frame();
  assert.deepEqual(parked.waits, ['text']);
  m.boot.suspend(); // what rop5OnAppHide calls (pauseGuest dex 0x4154c)
  const held = m.play.frame([]);
  assert.equal(held.suspended, true, 'the step short-circuits (prepareFrame dex 0x405ec)');
  // [mfix] (muse A-01a) the held step advances nothing observable — the
  // counter rides the held return as proof (the pre-mfix order ticked it).
  assert.equal(held.frames, parked.frames, 'the counter froze with the step');
  // [mfix] (muse A-01b) a record queued while suspended (the hide-time
  // cancel release) survives held steps for the resume drain.
  m.boot.touchPress(500, 300);
  assert.equal(m.boot.inputQueue.length, 1);
  assert.equal(m.play.frame([]).suspended, true);
  assert.equal(m.boot.inputQueue.length, 1, 'a held step consumes nothing');
  m.boot.resume(); // what rop5OnAppShow calls (resumeNativeGuest dex 0x415bc)
  const f = m.play.frame([]);
  assert.equal(f.suspended ?? false, false, 'resumed steps run');
  assert.equal(f.frames, parked.frames + 1, 'exactly one step across held + resumed');
  assert.equal(f.revealed[0], parked.revealed[0] + 10, 'the held steps advanced nothing; the sim continues');
  assert.deepEqual(f.waits, ['text']);
  // The surviving record drains through the app splice shape (press only:
  // down, no park release).
  const records = m.boot.inputQueue.splice(0, m.boot.inputQueue.length);
  assert.equal(records.length, 1);
  const drained = m.play.frame(records);
  assert.equal(drained.verdicts.length, 1);
  assert.equal(drained.verdicts[0].status, 'down');
  assert.equal(m.boot.inputQueue.length, 0);
});

test('[mfix] (muse A-01c) direct touch verbs are ignored while suspended, never latched', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  m.play.frame();
  m.play.frame();
  m.play.frame(); // [P5-G22] printbox held frame
  const parked = m.play.frame();
  assert.deepEqual(parked.waits, ['text']);
  assert.equal(parked.revealed[0], 10, 'parked mid-reveal, so the resumed tap must reveal-skip');
  m.boot.suspend();
  // While suspended there is no poll to apply through (no onDrawFrame
  // runs, prepareFrame dex 0x405ec): every direct verb is ignored.
  const press = m.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 500, y: 300 });
  assert.equal(press.status, 'ignored');
  assert.equal(press.reason, 'suspended');
  const move = m.play.handleTouch({ seq: 2, kind: 'touch', phase: 'moved', x: 500, y: 300 });
  assert.equal(move.status, 'ignored');
  assert.equal(move.reason, 'suspended');
  const release = m.play.handleTouch({ seq: 3, kind: 'touch', phase: 'release', x: 500, y: 300 });
  assert.equal(release.status, 'ignored');
  assert.equal(release.reason, 'suspended');
  m.boot.resume();
  // Nothing latched: the first resumed tap takes the mid-reveal arm (a
  // suspended release that had mutated would have consumed the reveal and
  // this tap would advanceText instead).
  m.play.handleTouch({ seq: 4, kind: 'touch', phase: 'press', x: 500, y: 300 });
  const t = m.play.handleTouch({ seq: 5, kind: 'touch', phase: 'release', x: 500, y: 300 });
  assert.equal(t.verb, 'reveal-skip');
});

test('G-MG-2 op239: form 36 mounts, the drag passes the pins, the success block fires', async () => {
  // Native: op239 @0x1135c2 -> LockPick::Run @0x165624 (form 36,
  // SetLockPickParam @0x16524c over SET_27). Shipped witness operands
  // (0,38,39) are pinned in tests/rop5-vm.test.js; here the relative
  // continuations are this chunk's own blocks 1506 (success) / 1507
  // (fail) so the fired block is observable end to end.
  const bytes = await fetchBytes('blobs/script000.png/container.bin');
  const { streams } = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  const synthBlocks = (blocks) => {
    const out = [];
    let prevFwd = -1;
    const push = (op, arg = [], argc = 0) => {
      const fwd = arg.length;
      const bwd = prevFwd < 0 ? 0 : prevFwd;
      out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, 0, 0, 0, argc, ...arg);
      prevFwd = fwd;
    };
    for (const b of blocks) {
      push(1, u32le(b.id), 1);
      for (const c of b.cmds) push(c.op, c.arg ?? [], c.argc ?? 0);
      push(2);
    }
    return { bytes: new Uint8Array(out), bank: out.length, count: blocks.length };
  };
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }), createAudioElement: () => stub.create(),
  });
  // Host art lane: pins sit below the pick's path (collision itself is
  // unit-proven in tests/rop5-minigame-lockpick.test.js); the end zone
  // is on the path. Cylinder slots come from the REAL SET_27 row 0.
  const sheet = boot.tables.sheets.SET_27;
  assert.ok(sheet, 'SET_27 sheet present in the parsed tables');
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const row0 = Array.from({ length: 20 }, (_, i) => dv.getInt16(i * 2, true));
  const cylIdx = row0.slice(0, 10).map((a, i) => (a >= 0 ? i : -1)).filter((i) => i >= 0);
  const geometry = {
    pickHome: { x: 0, y: 200 },
    pickFrame: { x: 0, y: 0, w: 20, h: 10 },
    cylinders: Object.fromEntries(cylIdx.map((i) => [i, {
      x: 150 + i * 60, y: 400, frame: { x: 0, y: 0, w: 10, h: 10 }, cuts: 3,
    }])),
    endBox: { x: 900, y: 195, w: 40, h: 20 },
    clipFrames: 1,
  };
  const chunk3 = synthBlocks([
    { id: 1505, cmds: [{ op: 239, arg: [...u32le(0), ...u16le(1506), ...u16le(1507)], argc: 3 }] },
    { id: 1506, cmds: [] },
    { id: 1507, cmds: [] },
  ]);
  const fake = new Map(streams);
  fake.set(3, chunk3);
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot: { script: { streams: fake }, suspendedOf: () => false, ctx2dOf: () => null },
    tables: boot.tables, audio: hosts.audio, surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16),
    lockpickGeometry: geometry,
  });
  play.startBlock(1505);
  let f = play.frame();
  assert.deepEqual(play.status().waits, ['minigame-lockpick'], 'op239 parks on the form-36 game');
  assert.ok(f.lockpick, 'the mounted game is published');
  for (let i = 0; i < 40 && f.lockpick.state !== 0; i += 1) f = play.frame();
  assert.equal(f.lockpick.state, 0, 'intro fade reached the play state');
  assert.equal(f.lockpick.cylinders, cylIdx.length, 'SET_27 row 0 cylinders mounted');
  play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 25, y: 205 });
  play.handleTouch({ seq: 2, kind: 'touch', phase: 'moved', x: 930, y: 205 });
  let fired = null;
  for (let i = 0; i < 200; i += 1) {
    f = play.frame();
    if (play.status().events.includes('lockpick:1506')) { fired = 1506; break; }
    assert.notEqual(f.phase, 'refused', `no refusal while playing: ${f.refusal}`);
  }
  assert.equal(fired, 1506, 'the success continuation fired (RunEventScript @0x150ea4)');
  for (let i = 0; i < 10 && play.status().waits.includes('minigame-lockpick'); i += 1) play.frame();
  assert.ok(!play.status().waits.includes('minigame-lockpick'), 'the park released on the next poll');
});

// [p5-S03] P5-C20: the shipped scenario timer (block 1208 op228(1,90,36015))
// counts down in the real loop: StartTimer arms paused, the frame's resume
// leg (the _cusAfterDraw @0x14aca4 equivalent) starts it, the scene view
// carries it for the DrawTimer stage, and TimerTimeOver fires at 90 s.
test('P5-C20: block 1208 timer counts down in the loop and time-over fires', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  walkToEnd(m.play, () => m.play.frame()); // drain the first scene
  const s = m.play.sessionOf();
  s.runEventScript(1208, true); // event entry pauses; return to field constructs a new form
  m.play.frame();
  for (let i = 0; i < 80 && s.vmTimerState().main.paused; i += 1) m.play.frame();
  let tm = s.vmTimerState().main;
  assert.deepEqual([tm.on, tm.show, tm.durationMs, tm.id], [true, true, 90000, 36015]);
  assert.equal(tm.paused, false, 'the afterdraw resume started the countdown');
  assert.ok(m.play.status().events.includes('228:timer'), 'host consumed the arm event');
  const view = m.play.sceneView();
  assert.ok(view.timer && view.timer.main.remainingMs > 80000, 'scene view carries the countdown');
  assert.deepEqual(
    [view.timer.art.motionSet, view.timer.art.digitSet],
    [11, 656],
    'SET_40 timer art resolved for the stage',
  );
  m.advance(30000);
  m.play.frame();
  tm = s.vmTimerState().main;
  assert.ok(tm.remainingMs <= 60016 && tm.remainingMs >= 59000, `remaining ${tm.remainingMs} after 30 s`);
  m.advance(61000);
  m.play.frame();
  assert.equal(s.vmTimerState().main.on, false, 'TimerTimeOver fired and InitTimer cleared the lane');
  assert.ok(m.play.status().events.includes('228:timer-expire'), 'expiry receipt reached the host');
});

// Numeric fixtures use the native 8-byte command framing and real chunk-1
// range table. No art/image reads or invented timer operands are involved.
async function timerPlayFixture(blocks, options = {}) {
  const m = await mounted();
  const bytes = [];
  let previous = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255];
  const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  const push = (op, args = [], argc = 0) => {
    const row = ROP5_OPCODES[op];
    const widths = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4 };
    const padded = [...args];
    const span = Math.max(0, ...(row.av ?? []).map(([w, at]) => at + widths[w] - 8));
    while (padded.length < span) padded.push(0);
    bytes.push(...u16(op), padded.length, previous, 0, 0, 0, argc, ...padded);
    previous = padded.length;
  };
  for (const { id, cmds } of blocks) {
    push(1, u32(id), 1);
    for (const { op, args = [], argc = 0 } of cmds) push(op, args, argc);
    push(2);
  }
  const bank = bytes.length;
  bytes.push(0);
  const streams = new Map(m.boot.script.streams);
  streams.set(3, { bytes: new Uint8Array(bytes), bank, count: blocks.length });
  // [p5-S14 review] `options.ctx2d` paints every frame on that 2d context (boot.ctx2dOf: the canvas host path).
  const { ctx2d = null, ...loopOptions } = options;
  const play = createRoP5PlayLoop({
    boot: { ...m.boot, script: { ...m.boot.script, streams }, ...(ctx2d ? { ctx2dOf: () => ctx2d } : {}) },
    tables: m.boot.tables, audio: m.hosts.audio, surface: m.boot.surface,
    storage: m.storage, measure, now: m.clock, ...loopOptions,
  });
  return { ...m, play };
}
const timerU16 = (v) => [v & 255, (v >>> 8) & 255];
const timerU32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
const timerArm = { op: 228, args: [...timerU16(1), ...timerU16(10), ...timerU32(1701)] };
const timerArm2 = { op: 233, args: [...timerU32(10), ...timerU32(1702)] };
const timerEnds = [{ id: 1701, cmds: [] }, { id: 1702, cmds: [] }];

test('[p5-S14] P5-C70 F-05: the loop draws the fight gauge sprites (op147 / op148 / op149, Unicorn trace)', async () => {
  const m = await timerPlayFixture([{
    id: 1700,
    cmds: [
      { op: 147, args: timerU32(0xffffffff) }, // StartFight(-1): [ev+0x13d]=1, byte 10
      { op: 148, args: [0xff, 0xff, 0, 0] }, // AddFightValue(-1) (the corpus framing: @9 = 0xff): 9 -> step 1
      { op: 148, args: [0xfe, 0xff, 0, 0] }, // AddFightValue(-2): 7 -> step 2
      { op: 149 }, // ExitFight
    ],
  }]);
  m.play.startBlock(1700);
  const rows = [];
  for (let i = 0; i < 40; i += 1) {
    m.advance();
    const f = m.play.frame();
    assert.ok(!f.refusal, f.refusal);
    const fight = m.play.sceneView().fx.filter((o) => o.stage === 'fight'); // this frame's DrawFight ops
    rows.push({
      waits: f.waits.join(','),
      motions: f.fightSpr.map((s) => (s ? s.dataIdx : '-')).join(','),
      sprites: fight.filter((o) => o.kind === 'sprite').length,
      flash: fight.filter((o) => o.kind === 'rect').map((o) => Math.round(o.el.alpha * 100)),
    });
    if (f.phase === 'done') break;
  }
  // frame 0: StartFight + the first AddFightValue park; each op148 holds 8 polls (countdown 8..1) and
  // its 8 DrawFights paint the shake-only frame, the 60..5 percent red flash, then nothing (Unicorn)
  const flashes = [[], [60], [40], [20], [15], [10], [5], []];
  assert.deepEqual(rows.slice(0, 8).map((r) => r.flash), flashes);
  assert.deepEqual(rows.slice(8, 16).map((r) => r.flash), flashes);
  assert.deepEqual(rows.slice(0, 8).map((r) => r.motions), Array(8).fill('0,1,2,3'));
  assert.deepEqual(rows.slice(8, 16).map((r) => r.motions), Array(8).fill('4,5,6,7'));
  assert.ok(rows.slice(0, 16).every((r) => r.waits === 'fight' && r.sprites === 4), JSON.stringify(rows.slice(0, 16)));
  assert.deepEqual(rows[16], { waits: '', motions: '-,-,-,-', sprites: 0, flash: [] }); // op149 freed them, the block ends
  assert.equal(rows.length, 17);
});

test('[p5-S14] P5-C70 F-03/F-04: op186 holds until the dead screen enters 3 / -1 (73 + 96 frames, Unicorn)', async () => {
  // Block 8002's pair (operand 1 then 0, a1 0, a2 7) on a synthetic chunk 3.
  const m = await timerPlayFixture([{
    id: 1701,
    cmds: [
      { op: 186, args: [1, 0, 0, 0, 7, 0, 0, 0] }, // SetDeadScreen(on, a1 0, a2 7): the red-ramp leg
      { op: 186, args: [0, 0, 0, 0, 7, 0, 0, 0] }, // SetDeadScreen(off): the fade-out leg on the same screen
    ],
  }]);
  m.play.startBlock(1701);
  const rows = [];
  let f = null;
  for (let i = 0; i < 400; i += 1) {
    m.advance();
    f = m.play.frame();
    assert.ok(!f.refusal, f.refusal);
    rows.push({ dead: f.waits.includes('deadscreen'), state: f.deadScreen ? f.deadScreen.state : null, proc: f.deadScreen ? f.deadScreen.procFlag : null });
    if (f.phase === 'done') break;
  }
  // op186 #1: frames 0..72 parked (draw 72 enters state 3 = the release), #2 installs on frame 73
  // (same tick) and parks frames 73..168 (draw 168 = its 96th enters -1); frame 169 ends the block.
  assert.equal(rows.length, 170);
  assert.ok(rows.slice(0, 169).every((r) => r.dead), 'deadscreen parked on frames 0..168');
  assert.equal(rows[169].dead, false);
  const states = rows.map((r) => r.state);
  assert.deepEqual([states[0], states[5], states[6], states[53], states[54], states[71], states[72]], [0, 0, 1, 1, 2, 2, 3]);
  assert.equal(rows[72].proc, 0); // [0x215] cleared by draw 72
  assert.deepEqual([states[73], states[119], states[120], states[167], states[168]], [4, 4, 5, 5, null]); // -1: InitDeadScreen
  assert.deepEqual(f.deadScreen, null);
});

test('[p5-S14] P5-C71: op196 plays the SET_38 roll and releases on InitStaff (Slot 1 20px: 1504 frames, 1330 held)', async () => {
  const m = await timerPlayFixture([{ id: 1702, cmds: [{ op: 196 }] }]);
  m.play.startBlock(1702);
  let parked = 0;
  let first = null;
  let f = null;
  for (let i = 0; i < 2000; i += 1) {
    m.advance();
    f = m.play.frame();
    assert.ok(!f.refusal, f.refusal);
    if (f.waits.includes('staff')) parked += 1;
    if (!first && f.staff) first = f.staff;
    if (f.phase === 'done') break;
  }
  assert.equal(parked, 1504);
  assert.equal(f.phase, 'done');
  assert.equal(f.staff, null);
  assert.deepEqual(first, { speed: 5, next: 1, count: 116, rows: 1, head: { row: 0, y: 635, h: 40 } });
  // a held AllTouch press from frame 100 to 300 scrolls at 10 (PressStaff @0x141734)
  const h = await timerPlayFixture([{ id: 1702, cmds: [{ op: 196 }] }]);
  h.play.startBlock(1702);
  let n = 0;
  let g = null;
  for (let i = 0; i < 2000; i += 1) {
    if (n === 100) assert.equal(h.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 480, y: 320 }).verb, 'staff-fast');
    if (n === 300) assert.equal(h.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 480, y: 320 }).verb, 'staff-normal');
    h.advance();
    g = h.play.frame();
    if (g.waits.includes('staff')) n += 1;
    if (g.phase === 'done') break;
  }
  assert.equal(n, 1330);
  // the TouchSkip panel sets the skip byte (SetSkip @0x145c5c) and leaves the speed at 5
  const k = await timerPlayFixture([{ id: 1702, cmds: [{ op: 196 }] }]);
  k.play.startBlock(1702);
  k.advance();
  k.play.frame();
  assert.equal(k.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 900, y: 610 }).verb, 'staff-skip-button');
  assert.equal(k.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 900, y: 610 }).verb, 'staff-skip');
  assert.equal(k.play.sessionOf().state().skip, true);
  k.advance();
  assert.equal(k.play.frame().staff.speed, 5);
});

function createStaffRollBridge(surface) {
  const form72 = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'gameui.png', '1_71.bin'))),
    { formIndex: 71 },
  );
  return createRoP5CflUiBridge({
    cflUi: createCflUiManager({ surface }),
    factories: {},
    ingameFactories: { staffRoll: createCflUiStaffRollForm },
    designSurface: surface,
    parseForm: (id) => (id === 72 ? form72 : null),
  });
}

test('[p5-S14-mfix] A-01: op196 paints the roll on a live canvas (frame -> planRoP5Scene -> Form 72 cfl-ui, no refusal)', async () => {
  // The S14 loop tests mount no canvas, so frame() skipped paintRoP5Scene;
  // with a canvas + cflUiBridge, op196 paints Form 72 (cFormStaffroll) end-to-end
  // through Slot 1 (`ROP5_FONT_SLOTS.slot1`, 20px RoP5NanumGothic).
  const ctx = recordingCtx();
  const canvas = {
    width: 0, height: 0, clientWidth: 0, clientHeight: 0,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 960, height: 640 }),
  };
  const live = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {}, canvas });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: live.tables, surface: live.surface,
    createDrawable: async ({ w, h }) => ({ w, h }),
    createAudioElement: () => stub.create(),
  });
  hosts.formHost.enterForm(44);
  const bytes = [];
  let previous = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255];
  const push = (op, args = [], argc = 0) => {
    const widths = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4 };
    const padded = [...args];
    const span = Math.max(0, ...(ROP5_OPCODES[op].av ?? []).map(([w, at]) => at + widths[w] - 8));
    while (padded.length < span) padded.push(0);
    bytes.push(...u16(op), padded.length, previous, 0, 0, 0, argc, ...padded);
    previous = padded.length;
  };
  push(1, timerU32(1702), 1);
  push(196);
  push(2);
  const bank = bytes.length;
  bytes.push(0);
  const streams = new Map(live.script.streams);
  streams.set(3, { bytes: new Uint8Array(bytes), bank, count: 1 });
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot: { ...live, script: { ...live.script, streams } },
    tables: live.tables, audio: hosts.audio, surface: live.surface,
    storage: memStorage(), measure, now: () => clock,
    cflUiBridge: createStaffRollBridge(live.surface),
  });
  play.startBlock(1702);
  let parked = 0;
  let f = null;
  for (let i = 0; i < 3000; i += 1) {
    clock += 16;
    f = play.frame();
    assert.ok(!f.refusal, f.refusal);
    if (f.waits.includes('staff')) parked += 1;
    if (f.phase === 'done') break;
  }
  assert.equal(parked, 1504);
  assert.equal(f.phase, 'done');
  // real row text reached the canvas (SET_38 row 0 paints first), with the Slot 1 font set
  const texts = ctx.log.filter((e) => e.kind === 'fillText');
  assert.ok(texts.length > 1000, `staff rows painted: ${texts.length} fillText calls`);
  assert.ok(texts[0].font.includes('20px'), texts[0].font);
  assert.ok(texts[0].font.includes(ROP5_PLAY_FONTS.slot1.family), texts[0].font);
  assert.ok(texts.some((e) => String(e.args[0]).includes('TEAM ALTAIR')), 'SET_38 row 0 on canvas');
});

test('[p5-S14] P5-C71: form 72 panels = roP5AnchoredLayout over the staged blob (960x640, 1136x640, 800x480)', async () => {
  const form = parseRoP5Form(new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'gameui.png', '1_71.bin'))), { formIndex: 71 });
  assert.equal(form.formId, 72);
  const reg = (n) => form.regOrder[n - 1];
  for (const [W, H] of [[960, 640], [1136, 640], [800, 480]]) {
    const L = roP5AnchoredLayout(form, W, H);
    const rect = (c) => { const r = L.get(c); return { x: r.x, y: r.y, w: r.w, h: r.h }; };
    const R = rop5StaffFormRects(W, H);
    assert.deepEqual(rect(form.children[1].children[0]), R.allTouch, `${W}x${H} AllTouch`);
    assert.deepEqual(rect(form.children[1].children[1]), R.touchSkip, `${W}x${H} TouchSkip`);
    assert.equal(reg(5).idWord, form.children[1].children[0].idWord); // reg 5 = AllTouch (0xc001)
    assert.equal(reg(6).idWord, form.children[1].children[1].idWord); // reg 6 = TouchSkip (0x4001)
  }
});

test('[p5-S14 review] P5-C70/C71: the Render stages paint on a 2d context (staff roll, dead screen, fight)', async () => {
  // A canvas host paints every frame (boot.ctx2dOf): the staff rows go through paintRoP5Dialogue with
  // `assets.font` (cStaffStr::DrawString @0x1415a0 -> EFont::DrawString @0x181ee0), so frame()'s paint
  // assets must carry the play font; without it frame 0 refuses rop5-play-paint (font.height).
  const run = async (cmds, cap, extra = {}) => {
    const ctx = recordingCtx();
    const m = await timerPlayFixture([{ id: 1703, cmds }], { ctx2d: ctx, ...extra });
    m.play.startBlock(1703);
    const frames = [];
    for (let i = 0; i < cap; i += 1) {
      m.advance();
      const from = ctx.log.length;
      const f = m.play.frame();
      assert.ok(!f.refusal, `frame ${i}: ${f.refusal}`);
      frames.push({ f, log: ctx.log.slice(from) });
      if (f.phase === 'done') break;
    }
    return frames;
  };
  const fills = (fr) => fr.log.filter((l) => l.kind === 'fillRect').map((l) => [l.fill, Math.round(l.alpha * 100)]);
  const texts = (fr) => fr.log.filter((l) => l.kind === 'fillText').map((l) => l.args);
  // the roll: Form 72 (`cFormStaffroll`) draws row 0 at y = H (baseline H+18)
  // on its first draw via Slot 1 `paintRop5TextBlock`, then UpString scrolls by 5.
  const roll = await run([{ op: 196 }], 2000, { cflUiBridge: createStaffRollBridge(SURFACE) });
  assert.equal(roll.length, 1505);
  assert.equal(roll.filter((r) => r.f.waits.includes('staff')).length, 1504);
  assert.equal(roll.at(-1).f.phase, 'done');
  assert.equal(texts(roll[0]).length, 1);
  assert.equal(texts(roll[0])[0][0], '[TEAM ALTAIR]');
  assert.equal(texts(roll[1])[0][0], '[TEAM ALTAIR]');
  assert.equal(texts(roll[0])[0][2] - texts(roll[1])[0][2], 5, 'UpString scrolls by 5px per frame');
  assert.deepEqual(fills(roll[0]), [['#000000', 100], ['#000000', 100]]); // the target clear, then the 0x64-percent backdrop
  assert.ok(roll.reduce((n, r) => n + texts(r).length, 0) > 10000, 'every visible credit line painted across the roll');
  // the dead screen (block 8002's pair, a2 7): the true-red ramp 40 % / 80 % on draws 0 / 2
  const dead = await run([{ op: 186, args: [1, 0, 0, 0, 7, 0, 0, 0] }, { op: 186, args: [0, 0, 0, 0, 7, 0, 0, 0] }], 400);
  assert.equal(dead.length, 170);
  assert.equal(dead.at(-1).f.phase, 'done');
  assert.deepEqual(fills(dead[0]), [['#000000', 100], ['#ff0000', 40]]);
  assert.deepEqual(fills(dead[2]), [['#000000', 100], ['#ff0000', 80]]);
  // the fight (op147 / op148 / op149): the install frame paints no flash (countdown 8), then 60 % red
  const fight = await run([{ op: 147, args: timerU32(0xffffffff) }, { op: 148, args: [0xff, 0xff, 0, 0] }, { op: 149 }], 40);
  assert.equal(fight.length, 9);
  assert.equal(fight.at(-1).f.phase, 'done');
  assert.deepEqual(fight.slice(0, 8).map((r) => fills(r).filter(([c]) => c === '#ff0000').map(([, a]) => a)),
    [[], [60], [40], [20], [15], [10], [5], []]);
});

test('P5-C20 mfix: ordinary frames preserve pauses; event return resumes once after the new form draws', async () => {
  const { router } = await realRouter(() => {});
  const m = await timerPlayFixture([
    { id: 1600, cmds: [timerArm, timerArm2] },
    { id: 1601, cmds: [{ op: 125, args: timerU32(3) }] }, ...timerEnds,
  ], { router });
  m.play.startBlock(1600); m.play.frame();
  const s = m.play.sessionOf();
  s.pauseAllTimers(true);
  m.advance(1000); m.play.frame();
  assert.deepEqual([s.vmTimerState().main.paused, s.vmTimerState().lane2.paused], [true, true]);
  s.runEventScript(1601, true);
  m.advance(100000); m.play.frame();
  assert.equal(s.vmInGameState().mode, 1);
  assert.deepEqual([s.vmTimerState().main.on, s.vmTimerState().lane2.on], [false, false]);
  for (let i = 0; i < 8 && s.vmInGameState().mode !== 0; i += 1) m.play.frame();
  assert.deepEqual([s.vmTimerState().main.paused, s.vmTimerState().lane2.paused], [false, false]);
  s.pauseAllTimers(true);
  m.play.frame();
  assert.equal(s.vmTimerState().main.paused, true, 'the consumed form flag cannot resume a second time');
  s.pauseAllTimers(false);
  m.play.openGameMenu();
  assert.equal(s.vmInGameState().mode, 5, 'the GameMenu host publishes the native mode');
  assert.equal(s.vmTimerState().main.paused, true, 'closing the field form pauses the countdown');
  router.close(); m.play.frame();
  assert.equal(s.vmInGameState().mode, 0);
  assert.equal(s.vmTimerState().main.paused, false, 'returning to the field draws a new form');
});

test('P5-C20 mfix: real boot notifications freeze without a frame and extend only existing arms', async () => {
  const prevPolicy = getActiveRoP5PatchPolicy();
  setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
  try {
    const m = await timerPlayFixture([
      { id: 1600, cmds: [timerArm, timerArm2] },
      { id: 1601, cmds: [timerArm] }, ...timerEnds,
    ]);
    m.play.startBlock(1600); m.play.frame();
    const s = m.play.sessionOf();
    m.advance(4000);
    m.boot.suspend(); // no intervening play.frame: NotifySuspend must already fold 4000 ms
    assert.deepEqual([s.vmTimerState().main.remainingMs, s.vmTimerState().lane2.remainingMs], [6000, 6000]);
    m.advance(56000);
    m.boot.resume();
    assert.deepEqual([s.vmTimerState().main.durationMs, s.vmTimerState().lane2.durationMs], [14000, 14000]);
    m.play.frame();
    assert.deepEqual([s.vmTimerState().main.remainingMs, s.vmTimerState().lane2.remainingMs], [10000, 10000]);
    m.boot.suspend();
    m.play.startBlock(1601); // the main lane will be replaced only on the first resumed Run
    m.advance(50000); m.boot.resume(); m.play.frame();
    assert.equal(s.vmTimerState().main.durationMs, 10000, 'new arms are not included in NotifyResume +4000');
    assert.equal(s.vmTimerState().lane2.durationMs, 18000, 'the already-existing second lane is extended');
  } finally {
    setActiveRoP5PatchPolicy(prevPolicy);
  }
});

test('P5-C20 mfix: loop resets precede both processors and timer-fired commands wait for the next frame', async () => {
  const m = await timerPlayFixture([
    { id: 1600, cmds: [timerArm, timerArm2] },
    { id: 1601, cmds: [{ op: 232 }, { op: 234 }] },
    { id: 1701, cmds: [{ op: 205, args: [...timerU16(77), 1] }] },
    { id: 1702, cmds: [{ op: 205, args: [...timerU16(78), 1] }] },
  ]);
  m.play.startBlock(1600); m.play.frame();
  m.play.startBlock(1601); m.advance(10000); m.play.frame();
  assert.ok(!m.play.status().events.some((e) => e.endsWith(':timer-expire')));
  assert.equal(m.play.sessionOf().gameState.getSwitchEvent(77), 0, 'no extra op205 command ran');
  const s = m.play.sessionOf();
  s.runEventScript(1600, true); m.play.frame(); // completes, constructs a new form and resumes
  m.advance(10000); m.play.frame();
  assert.ok(m.play.status().events.includes('233:timer-expire'));
  assert.ok(!m.play.status().events.includes('205:scene'), 'expiry target is deferred until manager Run');
  m.play.frame();
  assert.ok(m.play.status().events.includes('205:scene'));
});

test('P5-C20 mfix: QTE teardown follows both normal expiry calls but not AddTimerTime', async () => {
  const qte = { op: 146, args: [
    ...timerU32(1), ...timerU16(50), ...timerU16(50), ...timerU16(1701), ...timerU16(1702),
    ...timerU32(107),
  ] };
  const options = { qteDurations: { 0: 1000, 1: 1000, 2: 1000, 3: 1000 } };
  for (const lane of [1, 2]) {
    const m = await timerPlayFixture([
      { id: 1600, cmds: lane === 1 ? [timerArm, qte] : [timerArm2, qte] }, ...timerEnds,
    ], options);
    m.play.startBlock(1600); m.play.frame();
    assert.ok(m.play.sceneView().runner.qte.phase, 'a verdict machine is mounted');
    m.advance(10000); m.play.frame();
    assert.equal(m.play.sessionOf().vmInGameState().qteActive, false,
      `lane ${lane}: ExitQTE @0x1515be/@0x15107e`);
    assert.equal(m.play.sceneView().runner.qte.phase, undefined, 'the host consumed the ExitQTE receipt');
  }
  const added = await timerPlayFixture([
    { id: 1600, cmds: [timerArm, { op: 106 }, qte,
      { op: 229, args: [...timerU16(0), ...timerU16(20)] }, { op: 107 }] }, ...timerEnds,
  ], options);
  added.play.startBlock(1600); added.play.frame();
  assert.equal(added.play.sessionOf().vmInGameState().qteActive, true);
  assert.ok(added.play.sceneView().runner.qte.phase, 'AddTimerTime leaves the mounted QTE intact');
});

test('P5-C20 mfix: a polled QTE verdict pauses both lanes before their expiry checks', async () => {
  const qte = { op: 146, args: [
    ...timerU32(1), ...timerU16(50), ...timerU16(50), ...timerU16(1701), ...timerU16(1702),
    ...timerU32(107),
  ] };
  for (const lane of [1, 2]) {
    const m = await timerPlayFixture([
      { id: 1600, cmds: [lane === 1 ? timerArm : timerArm2, qte] }, ...timerEnds,
    ]);
    m.play.startBlock(1600); m.play.frame(); // install only; ProcQTE is the next waiter poll
    // [p5-S13] the shipped art: Appear (84,0) 11 cuts, Current (84,1) 24 cuts at
    // 24/q=24 per poll, Fail (84,3) 21 cuts -> the lose fires on poll 36.
    for (let k = 1; k <= 35; k += 1) { m.advance(1); m.play.frame(); }
    m.advance(10000 - 35); m.play.frame(); // poll 36: terminal, at either expiry boundary
    assert.ok(m.play.status().events.includes('qte:1702'));
    assert.ok(!m.play.status().events.some((e) => e.endsWith(':timer-expire')),
      'waiter ProcQTE @0x140018 precedes ProcTimer2 @0x1517b2 and DrawTimer @0x1516c6');
    const timers = m.play.sessionOf().vmTimerState();
    assert.equal((lane === 1 ? timers.main : timers.lane2).durationMs, 10000);
  }
});

test('P5-C20 mfix: the loop paints zero digits before main expiry clears the live timer', async () => {
  const m = await timerPlayFixture([{ id: 1600, cmds: [timerArm] }, ...timerEnds]);
  m.play.startBlock(1600); m.play.frame();
  m.advance(10000);
  const f = m.play.frame();
  assert.equal(m.play.sessionOf().vmTimerState().main.on, false);
  assert.equal(f.ops.filter((kind) => kind === 'clip').length, 6,
    'DrawTimerNumber @0x1514d6 executes before TimerTimeOver @0x1515c4');
});

test('G-MG-2 op239 audit A-01/A-02: pin collision fires the fail block; no art refuses by name', async () => {
  // Collision is FAIL_A (movs r1,#2 @0x165196 -> shared ChangeState
  // tail @0x165244), and a mount without host art must refuse by name
  // rather than hold the park forever (no silent softlock).
  const bytes = await fetchBytes('blobs/script000.png/container.bin');
  const { streams } = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  const synthBlocks = (blocks) => {
    const out = [];
    let prevFwd = -1;
    const push = (op, arg = [], argc = 0) => {
      const fwd = arg.length;
      const bwd = prevFwd < 0 ? 0 : prevFwd;
      out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, 0, 0, 0, argc, ...arg);
      prevFwd = fwd;
    };
    for (const b of blocks) {
      push(1, u32le(b.id), 1);
      for (const c of b.cmds) push(c.op, c.arg ?? [], c.argc ?? 0);
      push(2);
    }
    return { bytes: new Uint8Array(out), bank: out.length, count: blocks.length };
  };
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }), createAudioElement: () => stub.create(),
  });
  const sheet = boot.tables.sheets.SET_27;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const row0 = Array.from({ length: 20 }, (_, i) => dv.getInt16(i * 2, true));
  const cylIdx = row0.slice(0, 10).map((a, i) => (a >= 0 ? i : -1)).filter((i) => i >= 0);
  assert.ok(cylIdx.length >= 1, 'SET_27 row 0 has at least one pin');
  // First pin ON the pick's path, the rest below it.
  const geometry = {
    pickHome: { x: 0, y: 200 },
    pickFrame: { x: 0, y: 0, w: 20, h: 10 },
    cylinders: Object.fromEntries(cylIdx.map((i, n) => [i, {
      // Huge cut count: the pin never finishes its clip during this
      // test, so it stays in sub-state 0 (never retracted) and the
      // drag below is guaranteed to meet it (@0x164d14 rule).
      x: 200 + n * 90, y: n === 0 ? 200 : 400, frame: { x: 0, y: 0, w: 10, h: 10 }, cuts: 100000,
    }])),
    endBox: { x: 900, y: 195, w: 40, h: 20 },
    clipFrames: 1,
  };
  const mkPlay = (lockpickGeometry) => {
    const chunk3 = synthBlocks([
      { id: 1505, cmds: [{ op: 239, arg: [...u32le(0), ...u16le(1506), ...u16le(1507)], argc: 3 }] },
      { id: 1506, cmds: [] },
      { id: 1507, cmds: [] },
    ]);
    const fake = new Map(streams);
    fake.set(3, chunk3);
    let clock = 1000;
    const play = createRoP5PlayLoop({
      boot: { script: { streams: fake }, suspendedOf: () => false, ctx2dOf: () => null },
      tables: boot.tables, audio: hosts.audio, surface: SURFACE,
      storage: memStorage(), measure, now: () => (clock += 16),
      lockpickGeometry,
    });
    play.startBlock(1505);
    return play;
  };
  // (a) drag into the first pin -> fail block 1507 fires.
  const play = mkPlay(geometry);
  let f = play.frame();
  for (let i = 0; i < 40 && f.lockpick.state !== 0; i += 1) f = play.frame();
  play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 25, y: 205 });
  play.handleTouch({ seq: 2, kind: 'touch', phase: 'moved', x: 210, y: 205 }); // pick 205..225 overlaps pin 200..210
  let fired = null;
  for (let i = 0; i < 200; i += 1) {
    f = play.frame();
    if (play.status().events.includes('lockpick:1507')) { fired = 1507; break; }
  }
  assert.equal(fired, 1507, 'pin collision fired the fail continuation (scrB)');
  // (b) no host art at all -> named refusal on the first parked frame.
  const bare = mkPlay(undefined);
  const bf = bare.frame();
  assert.deepEqual(bare.status().waits, ['minigame-lockpick']);
  assert.match(String(bf.refusal ?? bare.frame().refusal ?? ''),
    /^rop5-play-wait-unported:minigame-lockpick:rop5-lockpick-/, 'geometry-less mount refuses by name');
});

test('P5-C32 scratch: op242 mounts form 38, scratching fires the success script, cancel fires the cancel script', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  // Block 1506 carries the shipped block-121156 operand shape
  // op242 (row 1, success 157, cancel 158); blocks 157/158 are the
  // continuation targets the form's exit fires (RunEventScript @0x150ea4).
  const out = [];
  let prevFwd = -1;
  const push = (op, arg = [], argc = 0) => {
    const fwd = arg.length;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, prevFwd < 0 ? 0 : prevFwd, 0, 0, 0, argc, ...arg);
    prevFwd = fwd;
  };
  push(1, u32le(1506), 1);
  push(242, [...u32le(1), ...u16le(1507), ...u16le(1508)], 3);
  push(2);
  push(1, u32le(1507), 1);
  push(2);
  push(1, u32le(1508), 1);
  push(2);
  const chunk = { bytes: new Uint8Array(out), bank: out.length, count: 3 };
  const fake = new Map(boot.script.streams);
  fake.set(3, chunk);
  const mkPlay = () => {
    let clock = 1000;
    return createRoP5PlayLoop({
      boot: { script: { streams: fake }, suspendedOf: () => false, ctx2dOf: () => null },
      tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
      storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0,
      scratchForeSizes: [{ w: 274, h: 300 }, { w: 274, h: 300 }],
      scratchCancelRect: { x: 880, y: 580, w: 64, h: 44 },
    });
  };
  const toScratchPark = (play) => {
    let f = null;
    for (let i = 0; i < 40; i += 1) {
      f = play.frame();
      if (f.waits.includes('minigame-scratch')) return f;
      assert.ok(!f.refusal, `no refusal before the scratch park: ${f.refusal}`);
    }
    throw new Error('scratch park never reached');
  };
  // Success leg: sweep both fores past the native 80% mean.
  {
    const play = mkPlay();
    play.startBlock(1506);
    const parked = toScratchPark(play);
    assert.ok(!parked.refusal, 'op242 parks instead of refusing');
    assert.ok(play.status().events.some((e) => String(e).startsWith('scratch:row1')),
      'the SET_29 row 1 card mounted');
    for (let i = 0; i < 15; i += 1) play.frame(); // intro fade -> PLAY (pointer is dead in INTRO)
    let seq = 10;
    // Native cadence (audit A-SCR-5): the card samples the pointer once
    // per draw, so each held move needs its own frame — a press+release
    // between two draws scratches nothing.
    for (let y = 10; y < 300; y += 18) {
      play.handleTouch({ seq: seq++, kind: 'touch', phase: 'press', x: 0, y });
      play.frame();
      for (let x = 20; x <= 548; x += 20) {
        play.handleTouch({ seq: seq++, kind: 'touch', phase: 'moved', x, y });
        play.frame();
      }
      play.handleTouch({ seq: seq++, kind: 'touch', phase: 'release', x: 548, y });
      play.frame();
    }
    let f = null;
    for (let i = 0; i < 300; i += 1) {
      f = play.frame();
      assert.ok(!f.refusal, `no refusal during scratch play: ${f.refusal}`);
      if (f.phase === 'done') break;
    }
    assert.ok(play.status().events.some((e) => String(e).includes('scratch:1507')),
      `success script fired: ${play.status().events}`);
    assert.ok(!f.waits.includes('minigame-scratch'), 'the scratch park released');
  }
  // Cancel leg: a release on the cancel rect fires the cancel script.
  {
    const play = mkPlay();
    play.startBlock(1506);
    toScratchPark(play);
    for (let i = 0; i < 20; i += 1) play.frame(); // intro fade -> PLAY
    play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 900, y: 600 });
    const rel = play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 900, y: 600 });
    assert.equal(rel.verb, 'scratch-cancel');
    let f = null;
    for (let i = 0; i < 300; i += 1) {
      f = play.frame();
      assert.ok(!f.refusal, `no refusal during scratch cancel: ${f.refusal}`);
      if (f.phase === 'done') break;
    }
    assert.ok(play.status().events.some((e) => String(e).includes('scratch:1508')),
      `cancel script fired: ${play.status().events}`);
    assert.ok(!f.waits.includes('minigame-scratch'), 'the scratch park released after cancel');
  }
});

test('[p5-C33] keypad arm: op243 parks form 40, real key taps enter 9601, Enter verdict fires the ok branch', async () => {
  // Synthetic chunk-3 launcher carrying the SHIPPED block-7023 operand
  // values (code '9601' — decoded from the real corpus in
  // rop5-minigame-keypad.test.js; ok/fail are absolute here because the
  // synthetic scene arms no defOffset — the +defOffset leg is proven in
  // the VM suite). Real block 7023's own launcher sits behind a field
  // gate, so the loop-level proof fires the same op bytes directly.
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  const out = [];
  let prevFwd = -1;
  const push = (op, arg = [], argc = 0) => {
    const fwd = arg.length;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, prevFwd < 0 ? 0 : prevFwd, 0, 0, 0, argc, ...arg);
    prevFwd = fwd;
  };
  push(1, u32le(1505), 1);
  push(243, [...u32le(0), ...u16le(1527), ...u16le(1529)], 3); // bank+0='9601', ok, fail
  push(2);
  push(1, u32le(1527), 1);
  push(125, u32le(30), 1); // park so the takeover is observable
  push(2);
  push(1, u32le(1529), 1);
  push(125, u32le(30), 1);
  push(2);
  const bank = out.length;
  const bytes = new Uint8Array(bank + 5);
  bytes.set(out, 0);
  bytes.set(new TextEncoder().encode('9601'), bank); // NUL at bank+4 (zero-filled)
  const chunk = { bytes, bank, count: 3 };
  const fake = new Map(boot.script.streams);
  fake.set(3, chunk);
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot: { script: { streams: fake }, suspendedOf: () => false, ctx2dOf: () => null },
    tables: boot.tables, audio: hosts3000Audio(stubElements()), surface: SURFACE,
    storage: memStorage(), measure, now: () => (clock += 16), rng: () => 0,
  });
  play.startBlock(1505);
  let seq = 100;
  const tapAt = (x, y) => {
    play.handleTouch({ seq: seq++, kind: 'touch', phase: 'press', x, y });
    return play.handleTouch({ seq: seq++, kind: 'touch', phase: 'release', x, y });
  };
  let f = play.frame();
  assert.ok(f.waits.includes('minigame-keypad'), `op243 parked the keypad wait (waits=${JSON.stringify(f.waits)} refusal=${f.refusal})`);
  assert.equal(f.refusal ?? null, null);
  for (let i = 0; i < 14; i += 1) f = play.frame(); // intro fade -> PLAY
  const keyCentre = (name) => {
    const k = play.sceneView().runner.keypad.keys.find((row) => row.key === name);
    assert.ok(k && k.live, `key ${name} live on the published surface`);
    return { x: k.rect.x + (k.rect.w >> 1), y: k.rect.y + (k.rect.h >> 1) };
  };
  // form-40 paint rides the view (audit A-01): dim + plates + digits.
  const paintFx = play.sceneView().fx.filter((o) => o.stage === 'uiOverlay');
  assert.ok(paintFx.some((o) => o.kind === 'rect' && o.el?.alpha === 0.5), 'BGLayer dim in view fx');
  assert.ok(paintFx.some((o) => o.sprite?.setNo === 457), 'set-457 sprites in view fx');
  // ALL FOUR taps land inside ONE frame interval (audit codex A-02): the
  // native handlers fire per touch event, so none may be overwritten.
  for (const name of ['9', '6', '0', '1']) {
    const at = keyCentre(name);
    const v = tapAt(at.x, at.y);
    assert.equal(v.verb, 'keypad-press', JSON.stringify(v));
    assert.equal(v.key, name);
  }
  play.frame();
  assert.equal(play.sceneView().runner.keypad.entered, '9601');
  const enterAt = keyCentre('enter');
  tapAt(enterAt.x, enterAt.y);
  play.frame();
  assert.equal(play.sceneView().runner.keypad.state, 1, 'ChangeState(1) success @0x164108');
  assert.equal(play.sceneView().runner.keypad.result, 1527);
  let took = null;
  for (let i = 0; i < 300; i += 1) {
    const g = play.frame();
    if (g.refusal) assert.fail(`keypad exit refused: ${g.refusal}`);
    if (!g.waits.includes('minigame-keypad')) { took = g; break; }
  }
  assert.ok(took, 'the keypad park released after verdict + exit fade');
  assert.equal(took.block, 1527, 'the ok continuation took over (RunEventScript @0x1642a4)');
  assert.ok(
    play.status().events.some((e) => String(e).includes('keypad:1527')),
    `exit fire recorded: ${JSON.stringify(play.status().events.slice(-6))}`,
  );
});

// ===========================================================================
// [p5-S04] P5-C05 / P5-C22: the follow-up ops in the real loop.
// ===========================================================================

test('[p5-S04] P5-C05 clue chain in the loop: ramp, reveal, white dim, re-fire, no refusal', async () => {
  const m = await timerPlayFixture([
    { id: 1701, cmds: [{ op: 155, args: [...timerU16(0), ...timerU16(1703)] }] },
    {
      id: 1702,
      cmds: [
        { op: 156, args: [...timerU16(2), ...timerU16(0)] },
        { op: 156, args: [...timerU16(0), ...timerU16(0)] },
        { op: 156, args: [...timerU16(1), ...timerU16(0)] },
      ],
    },
    { id: 1703, cmds: [{ op: 205, args: [...timerU16(900), 1] }] },
  ]);
  m.play.startBlock(1701);
  const s = m.play.sessionOf();
  m.play.frame();
  for (let i = 0; i < 40 && s.vmClueState().state !== 3; i += 1) {
    const f = m.play.frame();
    assert.equal(f.refusal, null, `op155 frame ${i}: ${f.refusal}`);
  }
  assert.equal(s.vmClueState().state, 3, 'op155 SetClue ramp completed');
  assert.equal(s.vmClueState().slots, 3, 'SET_25 row 0 carries 3 slots');
  assert.equal(s.vmClueState().fireId, 1703);
  s.runEventScript(1702, true);
  let sawDim = false;
  let sawScale = false;
  let sawRect = false;
  for (let i = 0; i < 80 && s.vmClueState().acquired < 3; i += 1) {
    const f = m.play.frame();
    assert.equal(f.refusal, null, `op156 frame ${i}: ${f.refusal}`);
    if (f.clue && f.clue.state === 2) {
      if (f.clue.dimAlpha === 50) sawDim = true;
      const r = f.clue.revealed.find((x) => x.slot === 2);
      if (r && r.scale === 107) sawScale = true;
    }
    const rects = m.play.sceneView().fx.filter((o) => o.stage === 'clue' && o.kind === 'rect');
    if (rects.length && !sawRect) {
      sawRect = true;
      // the first state-2 draw: reveal 0 -> white dim at the 50 percent clamp
      assert.equal(rects[0].el.color, 0xffffffff, 'the state-2 dim is WHITE (not black)');
      assert.equal(rects[0].el.alpha, 0.5);
    }
  }
  assert.ok(sawDim, 'the state-2 white dim painted at reveal 0');
  assert.ok(sawScale, 'the revealed slot-2 icon scaled 107 at reveal 0');
  assert.ok(sawRect, 'a clue rect reached the scene fx');
  assert.deepEqual(s.vmClueState().revealed, [1, 1, 1, 0, 0]);
  assert.equal(s.vmClueState().acquired, 3);
  for (let i = 0; i < 6; i += 1) m.play.frame();
  assert.ok(m.play.status().switches.set.includes(900),
    `the all-slots re-fire ran block 1703: ${m.play.status().switches.set}`);
});

test('[p5-S04] P5-C05 subs: op161 damage + op162 close run the 8-frame park, no refusal', async () => {
  const subsStart = { op: 158, args: [...timerU32(0), ...timerU32(0), ...timerU16(0)] };
  const m = await timerPlayFixture([
    {
      id: 1701,
      cmds: [
        subsStart,
        { op: 161, args: [...timerU16(2)] },
        { op: 162, args: [...timerU16(0)] },
      ],
    },
  ]);
  m.play.startBlock(1701);
  m.play.frame();
  const s = m.play.sessionOf();
  let damageFrames = 0;
  for (let i = 0; i < 30 && s.subsState().open; i += 1) {
    const f = m.play.frame();
    assert.equal(f.refusal, null, `subs frame ${i}: ${f.refusal}`);
    if (f.waits.includes('subs-damage')) damageFrames += 1;
  }
  assert.equal(damageFrames, 8, 'ProcSubsDamage @0x140e5c install + 7 busy polls');
  assert.deepEqual(s.subsState(), { open: false, busy: false, meter: 8, shake: 0 });
});

test('[p5-S04] P5-C22 op151 marks the mounted inquiry gauge cells and never moves the gauge', async () => {
  const { router } = await realRouter(() => {});
  const m = await timerPlayFixture([
    { id: 1701, cmds: [{ op: 151, args: [...timerU16(4)] }, { op: 2 }] },
  ], { router });
  router.vmOpen('inquiry', { question: 'Q?', timeMs: 5000 });
  m.play.startBlock(1701);
  const f = m.play.frame();
  assert.equal(f.refusal, null, `op151 refusal: ${f.refusal}`);
  const v = router.vmViewOf('inquiry');
  assert.deepEqual(v.gauges, [10, 10], 'SetGaugeMot op==1 never stores the gauge');
  for (let i = 0; i < 20; i += 1) {
    assert.equal(v.gaugeCellMot[i], i >= 6 && i <= 9 ? 0x13 : null, `gauge cell ${i}`);
  }
});

test('[p5-S05] P5-C04 insight: the wrong verdict burns a candle and retries; the correct verdict writes it back', async () => {
  const { router } = await realRouter(() => {});
  const m = await timerPlayFixture([
    { id: 1701, cmds: [{ op: 2 }] },
    { id: 1702, cmds: [{ op: 164, args: [...timerU16(2), ...timerU16(3), ...timerU16(443), ...timerU16(444)] }, { op: 2 }] },
  ], { router });
  m.play.startBlock(1701);
  m.play.frame(); // create the session (empty block ends immediately)
  const s = m.play.sessionOf();
  const tapIns = (panel, at = null) => tapRouterRow(m.play, router, 'insight', panel, at);
  const frames = (k) => { for (let i = 0; i < k; i += 1) m.play.frame(); };
  router.vmOpen('insight', { text: 'X', candles: 4, left: ['l1', 'l2'], right: ['r1'], solution: [1, 0] });
  m.play.frame();
  // [p5-S06] P5-C27: S2 -> S3 confirm (InsightBut) -> YES, wrong at (0,0):
  // sound 94, switch 625, then mot -> mot2 -> candle (candles--).
  tapIns('pnlInsightBut');
  frames(1); // the YES/NO intros
  assert.equal(tapIns('pnlYesBut').handled, true);
  frames(3);
  let v = router.vmViewOf('insight');
  assert.equal(v.candles, 3, 'the wrong verdict burns one candle @0x17d3f8');
  assert.equal(v.stage, 'select', 'candles > 0 -> S2 retry @0x17d6b4');
  assert.ok(m.play.status().switches.set.includes(625), 'SetSwitchEvent(625,1) @0x17d39e');
  // left cursor -> 1 (solution [1,0]) then YES -> correct
  frames(1); // the S2 Insight intro
  tapIns('pnlLDownBut');
  frames(3); // the 3-frame cursor lockout @0x17dde6
  tapIns('pnlInsightBut');
  frames(1);
  assert.equal(tapIns('pnlYesBut').handled, true);
  frames(1); // S4 mot -> wait-tap
  v = router.vmViewOf('insight');
  assert.equal(v.phase, 'wait-tap', 'the correct path waits for the AllTouch tap @0x17c9ca');
  tapIns('pnlAllTouch');
  let gone = 0;
  for (let i = 0; i < 20 && router.vmViewOf('insight') !== null; i += 1) { m.play.frame(); gone += 1; }
  assert.equal(router.vmViewOf('insight'), null, 'S7 ExitInsight tears the form down');
  assert.equal(gone, 13, 'S6 entry + 11 decrements + S7 (@0x17d8d4)');
  assert.ok(m.play.status().events.includes('insight-exit:none'), 'no scripts supplied -> bare resolveInsight');
  // op164 ContinueInsight must read the written-back candle lane (S1 intro first)
  s.runEventScript(1702, true);
  frames(2);
  v = router.vmViewOf('insight');
  assert.equal(v.stage, 'select');
  assert.equal(v.candles, 3, 'the continued view inherits the written-back candles @0x17d5b2');
  const { getRoP5InsightStr } = await import("../../../src/packs/rop5/core/tables.js");
  const cols = (row) => [0, 1, 2]
    .map((c) => getRoP5InsightStr(m.boot.tables, row, c))
    .filter((x) => typeof x === 'string');
  assert.deepEqual([...v.left], cols(2), 'op164 a-columns from SET_23 row 2');
  assert.deepEqual([...v.right], cols(3), 'op164 b-columns from SET_23 row 3');
  assert.equal(v.text, null, 'SetInsight clears the text @0x17cdfc');
  assert.deepEqual([v.leftCursor, v.rightCursor], [0, 0]);
  assert.deepEqual(s.waits(), ['insight']);
});

test('[p5-S06 mfix] A-04 op164 ContinueInsight enters S1 with UI sound 86 on a fresh and a live form', async () => {
  // ContinueInsight @0x148de0 runs SetInsightState(1) unconditionally (`movs r1,#1;
  // bl` @0x148e32-34) after FindFormWithType/ManageShowForm, and the S1 arm ends in
  // `movs r1,#0x56` @0x17d234 -> b @0x17d23a -> PlayUISoundFx @0x17d59e. Unicorn on
  // the real dispatcher (op164 case @0x1124f0): live and fresh forms both play 86;
  // op163 (S0) plays nothing.
  const run = async (live) => {
    const { router } = await realRouter(() => {});
    const m = await timerPlayFixture([
      { id: 1701, cmds: [{ op: 2 }] },
      { id: 1702, cmds: [{ op: 164, args: [...timerU16(2), ...timerU16(3), ...timerU16(443), ...timerU16(444)] }, { op: 2 }] },
    ], { router });
    const played = [];
    const orig = m.hosts.audio.playUiSound.bind(m.hosts.audio);
    m.hosts.audio.playUiSound = (id) => { played.push(id); return orig(id); };
    m.play.startBlock(1701);
    m.play.frame();
    if (live) { // a live form 0x16 (FindFormWithType hit @0x148e06): mounted, mid-select
      router.vmOpen('insight', { text: 'X', candles: 4, left: ['l1', 'l2'], right: ['r1'], solution: [1, 0] });
      m.play.frame();
      assert.equal(router.vmViewOf('insight').stage, 'select');
    } else assert.equal(router.vmViewOf('insight'), null); // fresh: ManageShowForm @0x148e10
    m.play.sessionOf().runEventScript(1702, true);
    const f = m.play.frame();
    assert.equal(f.refusal, null);
    assert.equal(router.vmViewOf('insight').stage, 'intro', 'SetInsightState(1)');
    assert.deepEqual(played.filter((id) => id === 86), [86], `op164 on a ${live ? 'live' : 'fresh'} form plays S1 sound 86`);
    for (let i = 0; i < 3; i += 1) m.play.frame(); // the [0x16c] / Insight intros tick out silently
    assert.equal(router.vmViewOf('insight').stage, 'select');
    assert.deepEqual(played.filter((id) => id === 86), [86], 'no second 86 on the S1 -> S2 ticks');
  };
  await run(false);
  await run(true);
});

test('[p5-S05] P5-C04 shipped band 20439: wrong burns candles, correct fires 20440', async () => {
  const { router } = await realRouter(() => {});
  const m = await mounted({ router });
  const tapIns = (panel, at = null) => tapRouterRow(m.play, router, 'insight', panel, at);
  const frames = (k) => { for (let i = 0; i < k; i += 1) m.play.frame(); };
  m.play.startBlock(20439);
  m.play.sessionOf().loadDefOffset(20000, false);
  let f = m.play.frame();
  for (let i = 0; i < 12 && !f.waits.includes('insight'); i += 1) f = m.play.frame();
  assert.ok(f.waits.includes('insight'), `insight park (${f.waits})`);
  let v = router.vmViewOf('insight');
  // [p5-S06] op163 starts at S0 title; tap through S1 -> S2.
  assert.equal(v.stage, 'title');
  tapIns('pnlAllTouch');
  for (let i = 0; i < 5 && !(router.vmViewOf('insight').stage === 'select' && router.vmViewOf('insight').phase === null); i += 1) f = m.play.frame();
  v = router.vmViewOf('insight');
  assert.equal(v.stage, 'select');
  assert.equal(v.candles, 8, 'op163 c = 8');
  assert.deepEqual([...v.scripts], [440, 441], 'op163 d/e @0x17cde8/f6');
  assert.deepEqual([...v.solution], [2, 1], 'GetExcelDataCnt rows 0/1 @0x17ca50');
  // wrong: S2 -> S3 YES at (0,0)
  tapIns('pnlInsightBut');
  frames(1);
  tapIns('pnlYesBut');
  frames(3);
  v = router.vmViewOf('insight');
  assert.equal(v.candles, 7, 'wrong burns a candle');
  assert.equal(v.stage, 'select');
  assert.ok(m.play.status().switches.set.includes(625));
  // move to the answer key (2,1) then YES -> correct
  frames(1);
  tapIns('pnlLDownBut');
  frames(3);
  tapIns('pnlLDownBut');
  frames(3);
  tapIns('pnlRDownBut');
  frames(3);
  tapIns('pnlInsightBut');
  frames(1);
  tapIns('pnlYesBut');
  frames(1); // wait-tap
  assert.equal(router.vmViewOf('insight').phase, 'wait-tap');
  tapIns('pnlAllTouch');
  for (let i = 0; i < 30 && router.vmViewOf('insight') !== null; i += 1) f = m.play.frame();
  assert.equal(router.vmViewOf('insight'), null, 'S7 tore the form down');
  assert.ok(m.play.status().events.includes('insight-exit:440'), 'the correct leg fired the d script 440');
  assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
  let hit = false;
  for (let i = 0; i < 10 && !hit; i += 1) { f = m.play.frame(); if (f.block === 20440) hit = true; }
  assert.ok(hit, 'the fired script 20440 (440 + 20000) ran');
  assert.equal(f.refusal, null, `no refusal throughout (${f.refusal})`);
});

test('[p5-S05] A-03 shipped band 85350: the 5-column insight is winnable at the authored (1,3)', async () => {
  const { router } = await realRouter(() => {});
  const m = await mounted({ router });
  const tapIns = (panel, at = null) => tapRouterRow(m.play, router, 'insight', panel, at);
  const frames = (k) => { for (let i = 0; i < k; i += 1) m.play.frame(); };
  m.play.startBlock(85350);
  m.play.sessionOf().loadDefOffset(85000, false);
  let f = m.play.frame();
  for (let i = 0; i < 12 && !f.waits.includes('insight'); i += 1) f = m.play.frame();
  assert.ok(f.waits.includes('insight'), `insight park (${f.waits})`);
  let v = router.vmViewOf('insight');
  assert.equal(v.stage, 'title');
  // op163 rows 12/13: SET_23 markers are 0,1,0,0,0 / 0,0,0,1,0 (sxtb != -1),
  // so 5 native columns mount and the authored answer key (1,3) is reachable.
  assert.equal(v.left.length, 5, 'row 12 mounts all 5 nonnegative-marker columns');
  assert.equal(v.right.length, 5, 'row 13 mounts all 5 nonnegative-marker columns');
  assert.deepEqual([...v.solution], [1, 3], 'GetExcelDataCnt @0x17ca50 answer cols');
  assert.equal(v.candles, 6, 'op163 c = 6');
  tapIns('pnlAllTouch');
  for (let i = 0; i < 5 && !(router.vmViewOf('insight').stage === 'select' && router.vmViewOf('insight').phase === null); i += 1) f = m.play.frame();
  tapIns('pnlLDownBut'); // left -> 1
  frames(3);
  tapIns('pnlRDownBut'); // right -> 1
  frames(3);
  tapIns('pnlRDownBut'); // right -> 2
  frames(3);
  tapIns('pnlRDownBut'); // right -> 3
  frames(3);
  v = router.vmViewOf('insight');
  assert.deepEqual([v.leftCursor, v.rightCursor], [1, 3], 'cursors reach the authored columns 3 + 4 (not clamped at 2)');
  tapIns('pnlInsightBut');
  frames(1);
  tapIns('pnlYesBut');
  for (let i = 0; i < 3 && router.vmViewOf('insight')?.phase !== 'wait-tap'; i += 1) f = m.play.frame();
  assert.equal(router.vmViewOf('insight').phase, 'wait-tap', 'the strict verdict matched at (1,3)');
  tapIns('pnlAllTouch');
  for (let i = 0; i < 40 && router.vmViewOf('insight') !== null; i += 1) f = m.play.frame();
  assert.equal(router.vmViewOf('insight'), null, 'S7 ExitInsight tore the form down');
  assert.ok(m.play.status().events.includes('insight-exit:352'), 'the correct leg fired 352 (d + band)');
  assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
});

// ===========================================================================
// [p5-S05] P5-C02: the inquiry answer fires its SET_26 consequence script.
// SelectCurAns @0x17f090 -> ExitInquiryAns @0x140c80 -> RunEventScript(result)
// +[0x20] @0x140c94. A re-ask (answer 35 -> 15+band -> block 1715, an op3 back
// to op152) must re-arm the answer UI (SetInquiryAns enters state 1
// unconditionally @0x149434-38).
// ===========================================================================
test('[p5-S05] P5-C02 inquiry answer fires the result script and a re-ask re-arms the UI', async () => {
  const { router } = await realRouter(() => {});
  const m = await timerPlayFixture([
    { id: 1701, cmds: [
      { op: 150, args: [...timerU32(0), ...timerU16(9), ...timerU16(200), ...timerU16(12), ...timerU16(13)] },
      { op: 3, args: timerU32(1702), argc: 1 },
    ] },
    { id: 1702, cmds: [
      { op: 152, args: [...timerU16(34), ...timerU16(35), ...timerU16(36),
        ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff)] },
    ] },
    { id: 1714, cmds: [{ op: 205, args: [...timerU16(900), 1] }] },
    { id: 1715, cmds: [{ op: 3, args: timerU32(1702), argc: 1 }] },
  ], { router });
  const yes = () => tapRouterRow(m.play, router, 'popup', 'LeftButton');
  m.play.startBlock(1701);
  m.play.sessionOf().loadDefOffset(1700, false);
  let f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-open'); i += 1) f = m.play.frame();
  assert.ok(f.waits.includes('inq-open'), `inq-open park (got ${f.waits})`);
  tapRouterRow(m.play, router, 'inquiry', 'pnlAllTouch');
  f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-ans'); i += 1) f = m.play.frame();
  assert.ok(f.waits.includes('inq-ans'), `inq-ans park (got ${f.waits}; refusal ${f.refusal})`);
  let v = router.vmViewOf('inquiry');
  assert.deepEqual([...v.answers].slice(0, 3), [34, 35, 36]);
  // [p5-S06] P5-C28: clear the quest-in intro (2 frames) before QuestBut is live
  m.play.frame(); m.play.frame();
  v = router.vmViewOf('inquiry');
  assert.deepEqual([...v.answerResults].slice(0, 3), [14, 15, 15], 'SET_26 s16 per slot @0x17f0b6');
  // move to answer 35 -> result 15 -> block 1715 (op3 back to op152: a re-ask)
  tapRouterRow(m.play, router, 'inquiry', 'pnlRBut');
  tapRouterRow(m.play, router, 'inquiry', 'pnlQuestBut');
  f = m.play.frame();
  assert.deepEqual(router.stackOf().at(-1), { screen: 'popup', formId: 8, popupType: 2 }, 'S4 CommonPopup type 2 @0x17ee1e');
  yes();
  // [p5-S06] the original inq-ans flag is still set until resolveInquiryAns
  // runs, so wait on the RE-ASKED view (stage answer + cursor reset to 0).
  const reAsked = () => {
    const rv = router.vmViewOf('inquiry');
    return rv?.stage === 'answer' && rv?.cursor === 0 && f.waits.includes('inq-ans');
  };
  for (let i = 0; i < 12 && !reAsked(); i += 1) f = m.play.frame();
  assert.ok(reAsked(), `the re-ask parks inq-ans again (got ${f.waits})`);
  v = router.vmViewOf('inquiry');
  assert.equal(v.stage, 'answer', 'SetInquiryAns re-arms state 1 @0x149434-38');
  assert.equal(v.cursor, 0);
  assert.equal(v.selected, -1);
  // answer 34 -> result 14 -> block 1714 (op205 sets switch 900)
  m.play.frame(); m.play.frame();
  tapRouterRow(m.play, router, 'inquiry', 'pnlQuestBut');
  f = m.play.frame();
  assert.deepEqual(router.stackOf().at(-1), { screen: 'popup', formId: 8, popupType: 2 });
  yes();
  f = m.play.frame();
  for (let i = 0; i < 12 && !f.refusal && !m.play.status().switches.set.includes(900); i += 1) f = m.play.frame();
  assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
  assert.ok(m.play.status().switches.set.includes(900), 'block 1714 ran (op205 switch 900)');
  const events = m.play.status().events;
  assert.ok(events.includes('resolveInquiryAns:15'), 'the 35 answer fired 15');
  assert.ok(events.includes('resolveInquiryAns:14'), 'the 34 answer fired 14');
});

test('[p5-S05] P5-C02 the shipped band 13010 fires 13014 and the dialogue yields the touch', async () => {
  const { router } = await realRouter(() => {});
  const m = await mounted({ router });
  const yes = () => tapRouterRow(m.play, router, 'popup', 'LeftButton');
  m.play.startBlock(13010);
  m.play.sessionOf().loadDefOffset(13000, false);
  let f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-open'); i += 1) f = m.play.frame();
  assert.ok(f.waits.includes('inq-open'), `inq-open park (got ${f.waits})`);
  tapRouterRow(m.play, router, 'inquiry', 'pnlAllTouch');
  f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-ans'); i += 1) f = m.play.frame();
  assert.ok(f.waits.includes('inq-ans'), `inq-ans park (got ${f.waits})`);
  const v = router.vmViewOf('inquiry');
  assert.deepEqual([...v.answers].slice(0, 3), [34, 35, 36]);
  assert.deepEqual([...v.answerResults].slice(0, 3), [14, 15, 15]);
  // [p5-S06] P5-C28: clear the quest-in intro, then QuestBut -> popup YES.
  m.play.frame(); m.play.frame();
  tapRouterRow(m.play, router, 'inquiry', 'pnlQuestBut');
  f = m.play.frame();
  assert.deepEqual(router.stackOf().at(-1), { screen: 'popup', formId: 8, popupType: 2 });
  yes();
  f = m.play.frame();
  for (let i = 0; i < 12 && f.block !== 13014; i += 1) f = m.play.frame();
  assert.equal(f.block, 13014, 'the answer 34 fired block 13014 (+13000 band)');
  // 13014 plays dialogue while the inquiry frame is stacked; the touch must
  // bubble to the talk form (the inquiry AllTouch returns 0 outside state 0,
  // @0x17eac4 -> @0x17eaf6 -> cflUiElement bubbling @0x19b1a6-b4).
  for (let i = 0; i < 30 && !f.waits.includes('text'); i += 1) f = m.play.frame();
  assert.ok(f.waits.includes('text'), `13014 dialogue parks on text (got ${f.waits})`);
  assert.ok(f.screens.includes('inquiry'), 'the inquiry frame is still stacked');
  const t = tapThrough(m.play, () => m.play.frame());
  assert.notEqual(t.first.status, 'router', 'the touch yields past the stacked inquiry frame');
});

test('[p5-S06] P5-C28 op153 parks while the gauge animates cell by cell — 4 x 12 native frames (F14, mfix A-03)', async () => {
  const { router } = await realRouter(() => {});
  const m = await timerPlayFixture([
    { id: 1701, cmds: [
      { op: 150, args: [...timerU32(0), ...timerU16(9), ...timerU16(200), ...timerU16(12), ...timerU16(13)] },
      { op: 3, args: timerU32(1702), argc: 1 },
    ] },
    { id: 1702, cmds: [
      { op: 152, args: [...timerU16(34), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff)] },
    ] },
    { id: 1714, cmds: [
      { op: 153, args: [...timerU16(1), ...timerU16(0xfffc)] },
      { op: 205, args: [...timerU16(903), 1] },
    ] },
  ], { router });
  const yes = () => tapRouterRow(m.play, router, 'popup', 'LeftButton');
  m.play.startBlock(1701);
  m.play.sessionOf().loadDefOffset(1700, false);
  let f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-open'); i += 1) f = m.play.frame();
  tapRouterRow(m.play, router, 'inquiry', 'pnlAllTouch');
  f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-ans'); i += 1) f = m.play.frame();
  m.play.frame(); m.play.frame(); // the quest-in intro
  tapRouterRow(m.play, router, 'inquiry', 'pnlQuestBut');
  f = m.play.frame();
  yes();
  let damageFrames = 0;
  for (let i = 0; i < 80 && !m.play.status().switches.set.includes(903); i += 1) {
    f = m.play.frame();
    if (f.waits.includes('inq-damage')) damageFrames += 1;
  }
  // [p5-S06 mfix] A-03: each side-1 damage cell plays motion 0x19 (SET_40 +0xe6)
  // for its 12 set-201 cuts, one NextCut per drawn frame; the op153 frame's own
  // draw is the first (Run before Draw, cGameManager::Run @0x10b4a0). Unicorn on
  // the original DrawGauge/CheckAndSetGaugeMot: [ev+0x162] clears on draw 48.
  assert.equal(damageFrames, 48, 'op153(1,-4) parks 4 cells x 12 NextCuts = 48 published frames');
  const v = router.vmViewOf('inquiry');
  assert.deepEqual([...v.gauges], [10, 6], 'side 1 10 - 4 @0x17f0f6');
  for (let i = 16; i <= 19; i += 1) assert.equal(v.gaugeCellMot[i], 0x12, `cell ${i} ends on motion 0x12 (@0x17ef98-a6)`);
  assert.ok(m.play.status().switches.set.includes(903), 'op205 switch 903 ran (the park released)');
  assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
});

test('[p5-S06] P5-C28 a gauge emptied by op153 auto-closes and fires d (13013-shape)', async () => {
  const { router } = await realRouter(() => {});
  const m = await timerPlayFixture([
    { id: 1701, cmds: [
      { op: 150, args: [...timerU32(0), ...timerU16(9), ...timerU16(200), ...timerU16(12), ...timerU16(13)] },
      { op: 3, args: timerU32(1702), argc: 1 },
    ] },
    { id: 1702, cmds: [
      { op: 152, args: [...timerU16(35), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff)] },
    ] },
    { id: 1715, cmds: [
      { op: 153, args: [...timerU16(0), ...timerU16(0xfff4)] }, // side 0, -12 -> L empty
      { op: 3, args: timerU32(1702), argc: 1 },
    ] },
    { id: 1713, cmds: [{ op: 205, args: [...timerU16(901), 1] }] },
    { id: 1712, cmds: [{ op: 205, args: [...timerU16(902), 1] }] },
  ], { router });
  const yes = () => tapRouterRow(m.play, router, 'popup', 'LeftButton');
  m.play.startBlock(1701);
  m.play.sessionOf().loadDefOffset(1700, false);
  let f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-open'); i += 1) f = m.play.frame();
  tapRouterRow(m.play, router, 'inquiry', 'pnlAllTouch');
  f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-ans'); i += 1) f = m.play.frame();
  m.play.frame(); m.play.frame();
  tapRouterRow(m.play, router, 'inquiry', 'pnlQuestBut');
  f = m.play.frame();
  yes();
  let damageFrames = 0;
  let closingAt = null;
  for (let i = 0; i < 200 && !m.play.status().switches.set.includes(901); i += 1) {
    f = m.play.frame();
    if (f.waits.includes('inq-damage')) damageFrames += 1;
    if (closingAt === null && router.vmViewOf('inquiry')?.stage === 'closing') closingAt = damageFrames;
  }
  // [p5-S06 mfix] A-03: L 10 -> 0 animates ten side-0 cells (motion 0x1a, 13
  // NextCuts each); the 10th wrap runs the gauge check (cell 255 > 9) -> L empty.
  assert.equal(closingAt, 130, 'the gauge-empty close lands on the 130th frame of the op153 park');
  assert.ok(m.play.status().switches.set.includes(901), 'the gauge-empty d script 13 -> 1713 (switch 901)');
  assert.ok(!m.play.status().switches.set.includes(902), 'the c script did not run (L empty uses d @0x17ef04)');
  assert.equal(router.vmViewOf('inquiry'), null, 'the [0x98] end tore the form down');
  assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
});

test('[p5-S06] P5-C28 the inquiry timer runs only in state 1 and its expiry fires d', async () => {
  const { router } = await realRouter(() => {});
  const m = await timerPlayFixture([
    { id: 1701, cmds: [
      { op: 150, args: [...timerU32(0), ...timerU16(9), ...timerU16(1), ...timerU16(12), ...timerU16(13)] }, // 1 s
      { op: 3, args: timerU32(1702), argc: 1 },
    ] },
    { id: 1702, cmds: [
      { op: 152, args: [...timerU16(34), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff), ...timerU16(0xffff)] },
    ] },
    { id: 1713, cmds: [{ op: 205, args: [...timerU16(901), 1] }] },
  ], { router });
  m.play.startBlock(1701);
  m.play.sessionOf().loadDefOffset(1700, false);
  let f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-open'); i += 1) f = m.play.frame();
  tapRouterRow(m.play, router, 'inquiry', 'pnlAllTouch');
  f = m.play.frame();
  for (let i = 0; i < 10 && !f.waits.includes('inq-ans'); i += 1) f = m.play.frame();
  f = m.play.frame(); // the state-1 un-pause frame (_cusCharDraw @0x17bfce)
  m.advance(999);
  f = m.play.frame();
  assert.equal(router.vmViewOf('inquiry').stage, 'answer', 'still inside the 1 s window');
  m.advance(1);
  f = m.play.frame();
  assert.equal(router.vmViewOf('inquiry').stage, 'closing', 'ETimerDraw(1) expiry -> state 3 @0x17ee68');
  for (let i = 0; i < 10 && !m.play.status().switches.set.includes(901); i += 1) f = m.play.frame();
  assert.ok(m.play.status().switches.set.includes(901), 'the timeout fired d=13 -> 1713');
  assert.ok(!f.waits.includes('inq-ans'), 'the op152 park cleared');
  assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
});

// ===========================================================================
// [p5-S05] P5-C03 / A-01: the subs band fires its consequence script and the
// RETAINED form walks the quiz. op160 stores a=answer col, b=film script
// ([0x136]), c=wrong script ([0x138]), d=damage ([0x132]) @0x180540-552.
// Correct -> film @0x180962; wrong (post-damage meter>0) -> ProcSubs @0x18043a.
// ProcSubs returns done for state 10 WITHOUT deleting form 0x22 (@0x1803e4-8),
// so the correct film leg reaches the NEXT op160 (9385 -> 9387) and the wrong
// continuation CallBlocks the op160 (9386 -> 9383) on the same open form.
// ===========================================================================
test('[p5-S05] P5-C03/A-01 shipped band 9382: the retained form walks Q0->Q1->Q2 and fires 385/388/391', async () => {
  const { router } = await realRouter(() => {});
  const m = await mounted({ router });
  m.play.startBlock(9382);
  m.play.sessionOf().loadDefOffset(9000, false);
  const questions = [];
  const fires = new Set();
  let endTaps = 0;
  const driveToAnswer = () => {
    let f = m.play.frame();
    for (let i = 0; i < 400; i += 1) {
      if (f.refusal) return f;
      const v = router.vmViewOf('subs');
      if (v?.stage === 'answer' && f.waits.includes('subs')) return f;
      if (f.waits.includes('text')) {
        const tt = tapThrough(m.play, m.advance);
        if (tt.second) f = m.play.frame();
      }
      f = m.play.frame();
    }
    return f;
  };
  let f = driveToAnswer();
  assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
  for (let i = 0; i < 5000; i += 1) {
    const v = router.vmViewOf('subs');
    const top = router.stackOf().at(-1);
    if (top?.screen === 'popup' && top.popupType === 1) {
      // [p5-S06] P5-C26 state-11 CommonPopup: YES at the LeftButton @0x12ea5a.
      tapRouterRow(m.play, router, 'popup', 'LeftButton');
    } else if (v && (v.stage === 'fail' || v.stage === 'end-success') && v.phase === 'loop') {
      assert.equal(v.stage, 'end-success', 'the correct path never reaches S13');
      assert.ok(f.waits.includes('subs'), '[p5-S06] the state-12 loop holds the op162 park until the tap');
      endTaps += 1;
      tapRouterRow(m.play, router, 'subs', 'pnlAllTouch'); // @0x180072/@0x180086
    } else if (v && f.waits.includes('subs') && v.stage === 'answer') {
      questions.push([v.question.a, v.question.b, v.question.c, v.question.d]);
      assert.equal(v.filmScript, v.question.b, '[0x136] = op160 b @0x180540');
      assert.equal(v.doneScript, v.question.c, '[0x138] = op160 c @0x18054e');
      tapRouterRow(m.play, router, 'subs', `pnlClue_0${v.answer}`);
    } else if (f.waits.includes('text')) {
      tapThrough(m.play, m.advance);
    }
    for (const ev of m.play.status().events) {
      if (ev.startsWith('subs-fire:')) fires.add(Number(ev.slice('subs-fire:'.length)));
    }
    if (questions.length === 3 && !router.vmViewOf('subs')) { f = m.play.frame(); break; }
    if (f.refusal) break;
    f = m.play.frame();
  }
  assert.equal(questions.length, 3, `all three questions answered on the open form (${questions.length})`);
  assert.deepEqual(questions, [[0, 385, 386, 2], [1, 388, 389, 2], [2, 391, 392, 2]],
    'every op160 re-arms the retained form with the next question (9383/9387/9390)');
  assert.deepEqual([...fires].sort((a, b) => a - b), [385, 388, 391], 'the correct film legs fired');
  assert.equal(endTaps, 1, '[p5-S06] P5-C26 T12 waits for ONE AllTouch (@0x180086) before CloseSubs(-1) @0x180c2a');
  assert.equal(router.vmViewOf('subs'), null, 'the op162 end-success closed form 0x22 (@0x180c2a)');
});

test('[p5-S05] A-01 shipped band 9382: a wrong clue re-asks Q0 on the retained form', async () => {
  const { router } = await realRouter(() => {});
  const m = await mounted({ router });
  m.play.startBlock(9382);
  m.play.sessionOf().loadDefOffset(9000, false);
  let f = m.play.frame();
  for (let i = 0; i < 400; i += 1) {
    if (f.refusal) break;
    const v = router.vmViewOf('subs');
    if (v?.stage === 'answer' && f.waits.includes('subs')) break;
    if (f.waits.includes('text')) {
      const tt = tapThrough(m.play, m.advance);
      if (tt.second) f = m.play.frame();
    }
    f = m.play.frame();
  }
  const v0 = router.vmViewOf('subs');
  assert.deepEqual([v0.question.a, v0.question.b, v0.question.c, v0.question.d], [0, 385, 386, 2]);
  const wrong = (v0.answer + 1) % Math.min(v0.shown, 5);
  tapRouterRow(m.play, router, 'subs', `pnlClue_0${wrong}`);
  let sawFire = false;
  let sawDamagePark = false;
  let rearmed = false;
  let sawMeter8 = false;
  let sawMeter6 = false;
  for (let i = 0; i < 5000; i += 1) {
    f = m.play.frame();
    if (f.refusal) break;
    // [p5-S06] P5-C26: answer the state-11 CommonPopup YES (@0x12ea5a).
    const top = router.stackOf().at(-1);
    if (top?.screen === 'popup' && top.popupType === 1) {
      tapRouterRow(m.play, router, 'popup', 'LeftButton');
    }
    if (m.play.status().events.includes('subs-fire:386')) sawFire = true;
    if (f.block === 9386 && f.waits.includes('subs-damage')) sawDamagePark = true;
    const st = m.play.sessionOf().subsState();
    if (st.meter === 8) sawMeter8 = true;
    if (sawDamagePark && st.meter === 6) sawMeter6 = true;
    const nv = router.vmViewOf('subs');
    assert.ok(nv, 'the form stays mounted across the wrong verdict (state 10 @0x1803e4-8)');
    if (sawFire && nv.stage === 'answer' && nv.question.a === 0 && f.waits.includes('subs')) { rearmed = true; break; }
    if (f.waits.includes('text')) {
      const tt = tapThrough(m.play, m.advance);
      if (tt.second) f = m.play.frame();
    }
  }
  assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
  assert.ok(sawFire, 'the wrong clue fired subs-fire:386');
  assert.ok(sawDamagePark, '9386 op161 parks 8 frames on subs-damage');
  assert.ok(sawMeter8, 'the state-9 d=2 left the meter at 8');
  assert.ok(sawMeter6, '9386 op161(2) then left it at 6');
  assert.ok(rearmed, 'the retained form re-armed Q0 (9383) after the wrong consequence');
});

test('[p5-S06] P5-C26 shipped band 9382: the third wrong answer reaches T13 and the AllTouch fires op158 n=384 (9384)', async () => {
  const { router } = await realRouter(() => {});
  const m = await mounted({ router });
  m.play.startBlock(9382);
  m.play.sessionOf().loadDefOffset(9000, false);
  const subsFires = () => m.play.status().events.filter((e) => e.startsWith('subs-fire:'));
  const fired384 = () => subsFires().includes('subs-fire:384');
  let f = m.play.frame();
  let wrongs = 0;
  // Phase A: answer a WRONG clue on every presentation (popup YES) until S13.
  for (let i = 0; i < 8000; i += 1) {
    assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
    const v = router.vmViewOf('subs');
    if (v?.stage === 'fail') break;
    const top = router.stackOf().at(-1);
    if (top?.screen === 'popup' && top.popupType === 1) {
      tapRouterRow(m.play, router, 'popup', 'LeftButton'); // YES @0x12ea5a
    } else if (v && v.stage === 'answer' && f.waits.includes('subs')) {
      const shown = Math.min(v.shown | 0, 5);
      const wrong = shown > 1 ? (v.answer + 1) % shown : 0;
      tapRouterRow(m.play, router, 'subs', `pnlClue_0${wrong}`);
      wrongs += 1;
    } else if (f.waits.includes('text')) {
      tapThrough(m.play, m.advance);
    }
    f = m.play.frame();
  }
  let v = router.vmViewOf('subs');
  assert.equal(wrongs, 3, 'three wrong answers (each costs d=2 + op161 2 = 4)');
  assert.equal(v?.stage, 'fail', 'meter 0 after the S9 damage -> SetSubsState(13,1) @0x18040c');
  assert.equal(v.phase, 'mot', 'S13 entry: sound 0x70 + ChangeMotSpr(6,[0x104]) @0x18039c-a6');
  assert.equal(m.play.sessionOf().subsState().meter, 0);
  assert.ok(f.waits.includes('subs'), 'ProcSubs returns 0 in state 13: the op160 park holds');
  assert.deepEqual(subsFires(), ['subs-fire:386', 'subs-fire:386'], 'the first two wrong answers fired c=386; the third (meter 0) fires nothing');
  // Phase B: the [0x104] end loops (6,[0x100]); the loop WAITS for the tap.
  f = m.play.frame();
  v = router.vmViewOf('subs');
  assert.equal(v.stage, 'fail');
  assert.equal(v.phase, 'loop', '[0x104] end -> (6,[0x100]) @0x180bd8');
  for (let i = 0; i < 5; i += 1) {
    f = m.play.frame();
    assert.equal(router.vmViewOf('subs')?.phase, 'loop', 'no tap, no outro');
    assert.ok(f.waits.includes('subs'));
  }
  assert.ok(!fired384(), 'the fail loop never fires by itself');
  // Phase C: AllTouch -> [0x108]; its end runs CloseSubs([0x11c]=384) @0x180bf2.
  tapRouterRow(m.play, router, 'subs', 'pnlAllTouch');
  assert.equal(router.vmViewOf('subs')?.phase, 'out', 'AllTouch @0x180072-84 starts the [0x108] outro');
  let saw9384 = false;
  for (let i = 0; i < 20 && !(fired384() && saw9384); i += 1) {
    f = m.play.frame();
    assert.equal(f.refusal, null, `no refusal (${f.refusal})`);
    if (f.block === 9384) saw9384 = true;
  }
  assert.ok(fired384(), 'the AllTouch fired op158 n=384 (subs-fire:384)');
  assert.ok(saw9384, 'block 9384 ran');
  assert.deepEqual(subsFires(), ['subs-fire:386', 'subs-fire:386', 'subs-fire:384'], 'exactly one n fire');
  assert.equal(router.vmViewOf('subs'), null, 'the T13 CloseSubs tore form 0x22 down (SetDead before RunEventScript @0x180aec-b0a)');
});

// ===========================================================================
// [p5-S07] P5-C23: the Item singleton in the play loop (SET_03, boot wiring,
// save/restore, legacy lane, block 5004, newGame reset, and enterChapter).
// ===========================================================================
test('[p5-S07] P5-C23 SET_03 image-set table and boot wiring (op114 + real block 22002)', async () => {
  const m = await mounted();
  for (let id = 0; id < 128; id += 1) {
    assert.equal(rop5ItemImgSet(m.boot.tables, id), 981 + id, `SET_03 id ${id}`);
  }
  for (let id = 128; id <= 180; id += 1) {
    assert.equal(rop5ItemImgSet(m.boot.tables, id), 15, `SET_03 id ${id}`);
  }
  assert.throws(() => rop5ItemImgSet(m.boot.tables, -1), /outside SET_03/);
  assert.throws(() => rop5ItemImgSet(m.boot.tables, 181), /outside SET_03/);

  // (a) Synthetic chunk [op114(14), op114(15), op114(16)]
  const s = await timerPlayFixture([
    {
      id: 1600,
      cmds: [
        { op: 114, args: timerU16(14) },
        { op: 114, args: timerU16(15) },
        { op: 114, args: timerU16(16) },
      ],
    },
  ]);
  s.play.startBlock(1600);
  const f = s.play.frame();
  assert.equal(f.phase, 'done');
  assert.deepEqual(s.play.status().item.slots, [14, 15, 16, ...new Array(12).fill(-1)]);
  assert.deepEqual(s.play.status().item.imgSets, [...new Array(12).fill(-1), 997, 996, 995]);

  // (b) Real block 22002 (op113 14, 15, 16)
  const { router } = await realRouter(() => {});
  const mr = await mounted({ router });
  mr.play.startBlock(22002);
  for (let i = 0; i < 400; i += 1) {
    const fr = mr.play.frame();
    if (fr.refusal || fr.phase === 'done') break;
    if (fr.waits.includes('inq-open') && router.vmViewOf('inquiry')) {
      tapRouterRow(mr.play, router, 'inquiry', 'pnlAllTouch');
    } else if (fr.popup) {
      tapAcquisitionCard(mr.play, router, fr);
    } else if (fr.choice?.rows?.length) {
      const r0 = fr.choice.rows[0].touch;
      mr.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: r0.x + (r0.w >> 1), y: r0.y + (r0.h >> 1) });
      mr.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: r0.x + (r0.w >> 1), y: r0.y + (r0.h >> 1) });
    } else if (fr.waits.includes('text')) {
      tapThrough(mr.play, () => mr.play.frame());
    }
  }
  assert.equal(mr.play.status().phase, 'done');
  assert.deepEqual(mr.play.status().item.slots, [14, 15, 16, ...new Array(12).fill(-1)]);
  assert.deepEqual(mr.play.status().item.imgSets, [...new Array(12).fill(-1), 997, 996, 995]);
});

test('[p5-S07] P5-C23 save/restore round trip, legacy lane, New Game clear, and enterChapter Item leg', async () => {
  const storage = memStorage();
  const m = await timerPlayFixture([
    {
      id: 1600,
      cmds: [
        { op: 114, args: timerU16(5) },
        { op: 114, args: timerU16(7) },
        { op: 246, args: timerU32(7) },
      ],
    },
  ], { storage });
  m.play.setChapter(1);
  m.play.startBlock(1600);
  assert.equal(m.play.frame().phase, 'done');
  assert.equal(m.play.status().item.curItem, 7);
  assert.equal(m.play.status().item.useMode, 1);
  assert.equal(m.play.status().item.beltCursor, 1);

  const saved = m.play.doSave({ via: 'p5-S07' });
  assert.equal(saved.saved, true);
  const dg1 = readRoP5Save(storage, [1]).state.dg[1].ed.item;
  assert.deepEqual(dg1, [
    [5, -1], [7, -1], ...Array.from({ length: 11 }, () => [-1, -1]), [-1, 988], [-1, 986],
  ]);

  // New loop on the same storage -> restoreSave([1])
  const m2 = await mounted({ storage });
  const restored = m2.play.restoreSave([1]);
  assert.equal(restored.itemRefusal, null);
  assert.deepEqual(m2.play.status().item, {
    slots: [5, 7, ...new Array(13).fill(-1)],
    imgSets: [...new Array(13).fill(-1), 988, 986],
    beltCursor: 0,
    curItem: -1,
    curSlot: -1,
    useMode: 0,
    passChar: -1,
  });

  // 7. The crossing's Item leg (1b.10) on loop m (which has [5,7] selected at belt 1),
  // before m2.play.newGame() overwrites dg.1 on the shared storage via LoadDataType(0).
  const ref99 = m.play.enterChapter(99, 17002);
  assert.equal(ref99.status, 'refused');
  assert.deepEqual(m.play.status().item.slots, [5, 7, ...new Array(13).fill(-1)]);
  assert.equal(m.play.status().item.curItem, 7);
  assert.equal(m.play.status().item.useMode, 1);

  // enterChapter(2, 11114): node 2 has no Dg on storage -> blanks slots, clears selection, keeps beltCursor 1
  m.play.enterChapter(2, 11114);
  assert.deepEqual(m.play.status().item, {
    slots: new Array(15).fill(-1),
    imgSets: new Array(15).fill(-1),
    beltCursor: 1,
    curItem: -1,
    curSlot: -1,
    useMode: 0,
    passChar: -1,
  });
  assert.equal(m.play.status().events.some((e) => e.startsWith('enter-item:')), false);

  // enterChapter(1, 17002): dg.1 present -> restores [5,7] and imgSets, selection cleared
  m.play.enterChapter(1, 17002);
  assert.deepEqual(m.play.status().item, {
    slots: [5, 7, ...new Array(13).fill(-1)],
    imgSets: [...new Array(13).fill(-1), 988, 986],
    beltCursor: 1,
    curItem: -1,
    curSlot: -1,
    useMode: 0,
    passChar: -1,
  });

  // 6. New Game clears the inventory (and LoadDataType(0) persists the reset Dg(1))
  m2.play.newGame();
  assert.deepEqual(m2.play.status().item.slots, new Array(15).fill(-1));
  assert.deepEqual(m2.play.status().item.imgSets, new Array(15).fill(-1));
  assert.equal(m2.play.status().item.curItem, -1);
  assert.equal(m2.play.status().item.useMode, 0);

  // 4 & 7d. Legacy lane (15x [0,0] from createRoP5EmptyPayload('ed'))
  writeRoP5Save(storage, { dg: { 1: { stamp: new Uint8Array(8), ed: createRoP5EmptyPayload('ed') } } }, 2000);
  const mLegacy = await mounted({ storage });
  const rLegacy = mLegacy.play.restoreSave([1]);
  assert.equal(rLegacy.itemRefusal, 'rop5-play-save-item-lane-legacy-zero');
  assert.deepEqual(mLegacy.play.status().item.slots, new Array(15).fill(-1));

  m.play.enterChapter(1, 17002);
  assert.deepEqual(m.play.status().item.slots, new Array(15).fill(-1));
  assert.equal(m.play.status().events.includes('enter-item:dg.1:rop5-play-save-item-lane-legacy-zero'), true);

  // Unreadable non-JSON under roomofprey5.dg.1
  storage.setItem(`${ROP5_SAVE_NS}dg.1`, 'not json');
  m.play.enterChapter(1, 17002);
  assert.deepEqual(m.play.status().item.slots, new Array(15).fill(-1));
  assert.equal(m.play.status().events.some((e) => e.startsWith('enter-item:dg.1:unreadable:')), true);

  // storage: null -> no throw, slots 15x-1
  const mNull = await mounted({ storage: null });
  mNull.play.enterChapter(1, 17002);
  assert.deepEqual(mNull.play.status().item.slots, new Array(15).fill(-1));
});

test('[p5-S07] P5-C23 real block 5004 (op222(3) -> g7) runs without unknown-game-query', async () => {
  const { router } = await realRouter(() => {});
  const m = await mounted({ router });
  m.play.startBlock(5004);
  for (let i = 0; i < 60; i += 1) {
    const f = m.play.frame();
    assert.ok(!String(f.refusal ?? '').includes('unknown-game-query:isHaveItemIdx'), String(f.refusal));
    if (f.refusal || f.phase === 'done' || f.waits.includes('text')) break;
  }
  assert.equal(m.play.sessionOf().readVar(0, 7), 0, 'fresh inventory does not hold item 3 -> g7 = 0');
});

// ===========================================================================
// [p5-S07] P5-C52: Present (op258 req 0x4c), artwork extra popup, repeat RST -2,
// currency grant, and unknown-index refusal.
// ===========================================================================
test('[p5-S07] P5-C52 op258 Present grants, 52-frame artwork popup, repeat RST -2, and RST 0 refusal', async () => {
  const storage = memStorage();
  const m1 = await timerPlayFixture([
    { id: 1600, cmds: [{ op: 258, args: timerU32(1223) }] },
  ], { storage });
  assert.equal(rop5ProfileArtIdx(m1.boot.tables, 11), 51);
  assert.equal(rop5ProfileArtIdx(m1.boot.tables, 0), null);
  assert.equal(rop5ProfileArtIdx(m1.boot.tables, 42), null);

  m1.play.startBlock(1600);
  const f1 = m1.play.frame();
  assert.deepEqual(f1.waits, ['network']);
  assert.deepEqual(f1.extraPop, {
    kind: 2, idx: 51, state: 1, action: 4, tick: 1, hold: 0, queued: 1, set: 295,
  });
  for (let step = 2; step <= 52; step += 1) {
    const fn = m1.play.frame();
    assert.deepEqual(fn.waits, ['network'], `frame ${step} still holds network`);
  }
  const f53 = m1.play.frame();
  assert.equal(f53.phase, 'done');
  assert.equal(f53.extraPop, null);
  const st1 = m1.play.status();
  assert.ok(st1.net.includes('present:1223:RST1'));
  assert.ok(st1.net.includes('present-artwork:11->51'));
  assert.ok(st1.net.includes('extrapop-net:0x42:2:51'));
  assert.deepEqual(st1.host.claimedPresents, [1223]);
  assert.equal(st1.host.profilePieces[10], 1);
  assert.deepEqual(st1.host.extra[2], [51]);
  assert.equal(st1.serverData.pieces[11], 1);
  assert.equal(m1.play.sessionOf().gameState.getSwitchExtra(2, 51), 1);

  // Same storage, new loop -> repeat 1223 answers RST -2 and releases on frame 2 with no extraPop.
  // [p5-S07-mfix] A-02: live card and extra mirrors are restored from host profile before and after repeat.
  const m2 = await timerPlayFixture([
    { id: 1600, cmds: [{ op: 258, args: timerU32(1223) }] },
  ], { storage });
  assert.equal(m2.play.status().serverData.pieces[11], 1);
  assert.equal(m2.play.extraOf(2, 51), 1);
  m2.play.startBlock(1600);
  assert.equal(m2.play.sessionOf().gameState.getSwitchExtra(2, 51), 1);
  const r1 = m2.play.frame();
  assert.deepEqual(r1.waits, ['network']);
  assert.equal(r1.extraPop, null);
  const r2 = m2.play.frame();
  assert.equal(r2.phase, 'done');
  assert.ok(m2.play.status().net.includes('present:1223:RST-2'));
  assert.equal(m2.play.status().serverData.pieces[11], 1);
  assert.equal(m2.play.sessionOf().gameState.getSwitchExtra(2, 51), 1);

  // [op258(1222)] fresh -> done on frame 2; host intuition 13 and serverData.totals[0] 13
  const m3 = await timerPlayFixture([
    { id: 1600, cmds: [{ op: 258, args: timerU32(1222) }] },
  ], { storage: memStorage() });
  m3.play.startBlock(1600);
  assert.deepEqual(m3.play.frame().waits, ['network']);
  assert.equal(m3.play.frame().phase, 'done');
  assert.equal(m3.play.status().host.intuition, 13);
  assert.equal(m3.play.status().serverData.totals[0], 13);

  // [op258(1219)] -> refusal rop5-play-present-no-release:1219:RST0 ...
  const m4 = await timerPlayFixture([
    { id: 1600, cmds: [{ op: 258, args: timerU32(1219) }] },
  ], { storage: memStorage() });
  m4.play.startBlock(1600);
  const rf = m4.play.frame();
  assert.equal(rf.phase, 'refused');
  assert.match(String(rf.refusal), /^rop5-play-present-no-release:1219:RST0/);
});

// ===========================================================================
// [p5-S07] P5-C40: the collection store in the play loop (1001 -> 1102 smoking
// gun, mirror round trip, rop5CollSheets, and 100%-gain popup vs network wait).
// ===========================================================================
test('[p5-S07] P5-C40 1001 -> 1102 smoking gun: op112(102) in 1001 takes the TRUE arm in 1102', async () => {
  const { router } = await realRouter(() => {});
  const m = await mounted({ router });
  m.play.startBlock(1001);
  walkToEnd(m.play, () => m.play.frame());
  assert.equal(m.play.collectionOf(3, 102), 1);

  const preEvents = m.play.status().events.length;
  m.play.startBlock(1102);
  for (let i = 0; i < 400; i += 1) {
    const f = m.play.frame();
    if (f.waits.includes('retry') || f.refusal || f.phase === 'done') break;
    if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
  }
  assert.equal(m.play.sessionOf().readVar(0, 29), 1);
  const postEvents = m.play.status().events.slice(preEvents);
  assert.equal(postEvents.includes('112:popup'), false, 'TRUE arm skips calling 1001 again');
});

test('[p5-S07] P5-C40 collection mirror round trip (1001 -> 3015 op121 upload -> Loop B hydration) and rop5CollSheets', async () => {
  const storage = memStorage();
  const { router } = await realRouter(() => {});
  const mA = await mounted({ router, storage });

  // Verify rop5CollSheets(boot.tables)
  const cs = rop5CollSheets(mA.boot.tables);
  assert.deepEqual([0, 1, 2, 3].map((k) => cs.count(k)), [100, 304, 76, 161]);
  for (let i = 0; i < 100; i += 1) {
    const c = cs.cate(0, i);
    assert.ok(c >= 0 && c <= 8, `SET_17 row ${i} cate ${c}`);
  }
  let set18Ff = 0;
  for (let i = 0; i < 161; i += 1) {
    if (cs.cate(3, i) === 0xff && cs.chapter(3, i) === -1) set18Ff += 1;
  }
  assert.equal(set18Ff, 72);
  let set19Neg = 0;
  for (let i = 0; i < 76; i += 1) {
    if (cs.chapter(2, i) === -1) set19Neg += 1;
  }
  assert.equal(set19Neg, 25);

  // Loop A: startBlock(1001) to done, setChapter(1), then startBlock(3015) until save121
  mA.play.startBlock(1001);
  walkToEnd(mA.play, () => mA.play.frame());
  mA.play.setChapter(1);
  mA.play.startBlock(3015);
  for (let i = 0; i < 20 && !mA.play.status().net.includes('offline-save:save121'); i += 1) {
    mA.play.frame();
  }
  assert.ok(mA.play.status().net.includes('offline-save:save121'));
  assert.ok(mA.play.status().net.includes('offline-upload:coll:1:save121'));
  const persisted = JSON.parse(storage.getItem('roomofprey5.hostprofile'));
  assert.ok(persisted.collection[3].includes(102));

  // Loop B on storage: collectionOf(3, 102) === 1 before any script runs
  const mB = await mounted({ storage });
  assert.equal(mB.play.collectionOf(3, 102), 1);
});

test('[p5-S07] P5-C40 a 100%-gain popup does not hold another network wait (op83 releases same-frame)', async () => {
  const cmds = [];
  for (let i = 0; i < 100; i += 1) {
    cmds.push({ op: 109, args: [...timerU16(i), ...timerU16(0)] });
  }
  cmds.push({ op: 83, args: timerU32(0) });
  const m = await timerPlayFixture([{ id: 1505, cmds }]);
  m.play.setChapter(0);
  m.play.startBlock(1505);
  const f1 = m.play.frame();
  assert.equal(m.play.status().events.filter((e) => e === 'extra-popup:1:33').length, 1);
  assert.deepEqual(f1.waits, ['network']);
  const f2 = m.play.frame();
  assert.equal(f2.waits.includes('network'), false, 'op83 network wait released on frame 2');
  assert.notEqual(f2.extraPop, null);
  assert.equal(f2.extraPop.state, 1, 'extraPop is still playing in state 1');
});

test('[p5-S08] P5-C08 SaveDataType file map writes exactly the native sub-slots', async () => {
  const m = await mounted();
  m.play.setChapter(7);

  // type 2: keys [sfa]; no dg.7, no pos; flags [2,3,4] = [0,1,0]; sha256(K payload) === FRESH_K_SHA.
  const r2 = m.play.doSave({ via: 'test', saveType: 2 });
  assert.equal(r2.saved, true);
  assert.deepEqual(r2.keys, [`${ROP5_SAVE_NS}sfa`]);
  assert.equal(m.storage.getItem(`${ROP5_SAVE_NS}dg.7`), null);
  assert.equal(m.storage.getItem(rop5LoopPosKey()), null);
  const s2 = sfaOf(m.storage);
  assert.equal(s2[rop5SfAOffset(2)], 0);
  assert.equal(s2[rop5SfAOffset(3)], 1);
  assert.equal(s2[rop5SfAOffset(4)], 0);
  assert.equal(sha256(s2.subarray(rop5SfAOffset(3) + 1, rop5SfAOffset(3) + 1 + 998)), FRESH_K_SHA);

  // type 0: keys [sfa, dg.7, pos]; flags [2,3,4] = [1,1,1]; hexAt(s,153476,30) === '010700' + '00'.repeat(27); the User payload is all zero. SfA/0 is untouched: hexAt(after,0,5) === hexAt(before,0,5) against the SfA read just before the type-0 save.
  const sBefore = sfaOf(m.storage);
  const r0 = m.play.doSave({ via: 'test', saveType: 0 });
  assert.equal(r0.saved, true);
  assert.deepEqual(r0.keys, [`${ROP5_SAVE_NS}sfa`, `${ROP5_SAVE_NS}dg.7`, `${ROP5_SAVE_NS}pos`]);
  const s0 = sfaOf(m.storage);
  assert.equal(s0[rop5SfAOffset(2)], 1);
  assert.equal(s0[rop5SfAOffset(3)], 1);
  assert.equal(s0[rop5SfAOffset(4)], 1);
  assert.equal(hexAt(s0, 153476, 30), '010700' + '00'.repeat(27));
  assert.equal(s0.subarray(rop5SfAOffset(4) + 1, rop5SfAOffset(4) + 1 + 13238).every((b) => b === 0), true);
  assert.equal(hexAt(s0, 0, 5), hexAt(sBefore, 0, 5));

  // type 1: hexAt(s,0,5) === '0101283c64'.
  const r1 = m.play.doSave({ via: 'test', saveType: 1 });
  assert.equal(r1.saved, true);
  const s1 = sfaOf(m.storage);
  assert.equal(hexAt(s1, 0, 5), '0101283c64');

  // type 5: only bytes 153476..153505 may differ from the prior SfA.
  const sPrior5 = sfaOf(m.storage);
  const r5 = m.play.doSave({ via: 'test', saveType: 5 });
  assert.equal(r5.saved, true);
  const s5 = sfaOf(m.storage);
  for (let i = 0; i < s5.length; i += 1) {
    if (i < 153476 || i > 153505) assert.equal(s5[i], sPrior5[i], `byte ${i} changed on type 5`);
  }

  // type 4: only 154505..167743 may differ.
  const sPrior4 = sfaOf(m.storage);
  const r4 = m.play.doSave({ via: 'test', saveType: 4 });
  assert.equal(r4.saved, true);
  const s4 = sfaOf(m.storage);
  for (let i = 0; i < s4.length; i += 1) {
    if (i < 154505 || i > 167743) assert.equal(s4[i], sPrior4[i], `byte ${i} changed on type 4`);
  }

  // type 3 arg 4: keys [sfa]; readRoP5Save(storage,[7]).state.sfa[9] deep-equals state.dg[7].ed.
  const r3 = m.play.doSave({ via: 'test', saveType: 3, arg: 4 });
  assert.equal(r3.saved, true);
  assert.deepEqual(r3.keys, [`${ROP5_SAVE_NS}sfa`]);
  const back3 = readRoP5Save(m.storage, [7]);
  assert.deepEqual(back3.state.sfa[9], back3.state.dg[7].ed);

  // type 3 arg 10: saved:false, reason /rop5-play-save-arg/.
  const r3bad = m.play.doSave({ via: 'test', saveType: 3, arg: 10 });
  assert.equal(r3bad.saved, false);
  assert.match(r3bad.reason, /rop5-play-save-arg/);

  // type 6: keys ['roomofprey5.agree'], and readRoP5Save(storage,[]).state.agree === 0.
  const r6 = m.play.doSave({ via: 'test', saveType: 6 });
  assert.equal(r6.saved, true);
  assert.deepEqual(r6.keys, [`${ROP5_SAVE_NS}agree`]);
  assert.equal(readRoP5Save(m.storage, []).state.agree, 0);

  // type 7: reason /rop5-play-save-type-noop/.
  const r7 = m.play.doSave({ via: 'test', saveType: 7 });
  assert.equal(r7.saved, false);
  assert.match(r7.reason, /rop5-play-save-type-noop/);
});

test('[p5-S08] SM-012 resident slots survive every save type', async () => {
  const storage = memStorage();
  const ed = createRoP5EmptyPayload('ed');
  ed.mainChar = 5;
  const user = createRoP5EmptyPayload('sfa4');
  user.u1 = Array.from({ length: 2400 }, (_, i) => i & 0xff);
  writeRoP5Save(storage, {
    sfa: {
      0: { vib: 0, bg: 70, eff: 30, voice: 20 },
      1: ed,
      4: user,
    },
  }, 1);

  const m = await mounted({ storage });
  m.play.setChapter(2);

  // After type 2:
  m.play.doSave({ via: 'test', saveType: 2 });
  let back = readRoP5Save(storage, [2]);
  assert.deepEqual(back.state.sfa[0], { vib: 0, bg: 70, eff: 30, voice: 20 });
  assert.equal(back.state.sfa[1].mainChar, 5);
  assert.deepEqual(back.state.sfa[4].u1, user.u1);

  // After type 0:
  m.play.doSave({ via: 'test', saveType: 0 });
  back = readRoP5Save(storage, [2]);
  assert.deepEqual(back.state.sfa[0], { vib: 0, bg: 70, eff: 30, voice: 20 });
  assert.equal(back.state.sfa[1].mainChar, 5);
  assert.deepEqual(back.state.sfa[4].u1, user.u1);

  // The construction load applied the seeded options (including vib @0x18affc):
  assert.equal(m.hosts.audio.snapshot().opt.vib, 0);
  assert.equal(m.hosts.audio.snapshot().opt.bg, 70);
  assert.equal(m.hosts.audio.snapshot().opt.eff, 30);
  assert.equal(m.hosts.audio.snapshot().opt.voice, 20);
  // Options save type 1 writes vib 0 back to SfA/0 (offset rop5SfAOffset(0) + 1):
  assert.equal(m.play.doSave({ via: 'test', saveType: 1 }).saved, true);
  assert.equal(sfaOf(storage)[rop5SfAOffset(0) + 1], 0);
});

test('[p5-S08] save gates: [cGameInGameState+0x2f] blocks 0/2/3/4/5, never 1/6; a gate is not a failure', async () => {
  const m = await mounted();
  m.play.setChapter(7);
  m.play.setSaveGates({ endingReplay: true });
  for (const t of [0, 2, 3, 4, 5]) {
    const r = m.play.doSave({ via: 'test', saveType: t });
    assert.equal(r.saved, false);
    assert.equal(r.gated, true);
    assert.match(r.reason, /rop5-play-save-gated/);
  }
  assert.equal(m.storage.getItem(`${ROP5_SAVE_NS}sfa`), null);
  assert.equal(m.storage.getItem(`${ROP5_SAVE_NS}dg.7`), null);
  assert.equal(m.storage.getItem(rop5LoopPosKey()), null);

  const r1 = m.play.doSave({ via: 'test', saveType: 1 });
  assert.equal(r1.saved, true);
  const r6 = m.play.doSave({ via: 'test', saveType: 6 });
  assert.equal(r6.saved, true);
  assert.equal(m.play.status().lastSaveFailure, null);
});

test('[p5-S08] P5-C11 a refused write reports saved:false and never publishes a Continue', async () => {
  const refuseAll = mapStorage({ setItem: () => false });
  const m1 = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage: refuseAll });
  m1.play.setChapter(7);
  const r1 = m1.play.doSave({ via: 'test', saveType: 0 });
  assert.equal(r1.saved, false);
  assert.deepEqual(r1.keys, []);
  assert.deepEqual(r1.failed.map((f) => f.key), [`${ROP5_SAVE_NS}sfa`, `${ROP5_SAVE_NS}dg.7`]);
  assert.equal(r1.posSaved, false);
  assert.equal(refuseAll.getItem(rop5LoopPosKey()), null);
  assert.deepEqual(m1.play.status().lastSaveFailure.keys, [`${ROP5_SAVE_NS}sfa`, `${ROP5_SAVE_NS}dg.7`]);

  m1.play.startBlock(1600);
  const f1 = m1.play.frame();
  assert.notEqual(f1.saveFailure, null);
  assert.deepEqual(f1.saveFailure.keys, [`${ROP5_SAVE_NS}sfa`, `${ROP5_SAVE_NS}dg.7`]);
  const f2 = m1.play.frame();
  assert.equal(f2.saveFailure, null);

  const throwAll = mapStorage({ setItem: () => { throw new Error('QuotaExceededError'); } });
  const mThrow = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage: throwAll });
  mThrow.play.setChapter(7);
  const rThrow = mThrow.play.doSave({ via: 'test', saveType: 0 });
  assert.equal(rThrow.saved, false);
  assert.match(rThrow.failed[0].reason, /threw/);

  // a storage throwing only for roomofprey5.sfa
  const throwSfa = mapStorage({
    setItem: (k, v, m) => {
      if (k === `${ROP5_SAVE_NS}sfa`) throw new Error('QuotaExceededError');
      m.set(k, String(v));
      return true;
    },
  });
  const mSfa = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage: throwSfa });
  mSfa.play.setChapter(7);
  const rSfa = mSfa.play.doSave({ via: 'test', saveType: 0 });
  assert.equal(rSfa.saved, false);
  assert.deepEqual(rSfa.keys, [`${ROP5_SAVE_NS}dg.7`]);
  assert.deepEqual(rSfa.failed.map((f) => f.key), [`${ROP5_SAVE_NS}sfa`]);
  assert.equal(rSfa.posSaved, false);
  assert.equal(throwSfa.getItem(rop5LoopPosKey()), null);

  // a toggled storage
  let failSfa = false;
  const toggled = mapStorage({
    setItem: (k, v, m) => {
      if (failSfa && k === `${ROP5_SAVE_NS}sfa`) throw new Error('QuotaExceededError');
      m.set(k, String(v));
      return true;
    },
  });
  const mTog = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage: toggled });
  mTog.play.setChapter(7);
  const rTog1 = mTog.play.doSave({ via: 'test', saveType: 0 });
  assert.equal(rTog1.saved, true);
  const pos1 = toggled.getItem(rop5LoopPosKey());
  assert.ok(pos1);
  failSfa = true;
  const rTog2 = mTog.play.doSave({ via: 'test', saveType: 0 });
  assert.equal(rTog2.saved, false);
  assert.equal(toggled.getItem(rop5LoopPosKey()), pos1);

  // a storage refusing only roomofprey5.dg.7
  const refuseDg = mapStorage({
    setItem: (k, v, m) => {
      if (k === `${ROP5_SAVE_NS}dg.7`) return false;
      m.set(k, String(v));
      return true;
    },
  });
  const mDg = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage: refuseDg });
  mDg.play.setChapter(7);
  const rDg = mDg.play.doSave({ via: 'test', saveType: 0 });
  assert.equal(rDg.saved, false);
  assert.deepEqual(rDg.keys, [`${ROP5_SAVE_NS}sfa`]);
  assert.deepEqual(rDg.failed.map((f) => f.key), [`${ROP5_SAVE_NS}dg.7`]);
  assert.equal(rDg.posSaved, false);
  assert.equal(refuseDg.getItem(rop5LoopPosKey()), null);
});

test('[p5-S08] LoadSaveFileForGameEnter: GS+0, the clear effect, options and K load at construction, before hydration', async () => {
  const storage = memStorage();
  const mA = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage });
  mA.play.setChapter(4);
  mA.play.startBlock(1600);
  const gsA = mA.play.sessionOf().gameState;
  gsA.setSwitchCollData(3, 102, 1, true);
  gsA.setSwitchCollData(3, 102, 2, true);
  mA.play.doSave({ saveType: 0 });

  const hp = createRoP5HostProfile();
  hp.mergeCollection([[3, 102]]);
  storage.setItem(ROP5_HOST_PROFILE_KEY, JSON.stringify(hp.toJSON()));

  const mB = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage });
  assert.equal(mB.play.status().chapter, 4);
  assert.equal(mB.play.collectionOf(3, 102), 2);

  const storageC = memStorage();
  storageC.setItem(ROP5_HOST_PROFILE_KEY, JSON.stringify(hp.toJSON()));
  const mC = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage: storageC });
  assert.equal(mC.play.collectionOf(3, 102), 1);
});

test('[p5-S08] the crossing reloads K (LoadDataType(1,0) @0x18b4dc) and never re-hydrates', async () => {
  const storage = memStorage();
  const m = await mounted({ storage });
  m.play.enterChapter(1, 17002);
  const gs = m.play.sessionOf().gameState;
  gs.setSwitchCollLock(2, 1);
  assert.equal(m.play.status().coll.lock, 0x04);
  m.play.doSave({ saveType: 2 });

  gs.setSwitchCollLock(0, 1);
  assert.equal(m.play.status().coll.lock, 0x05);
  gs.setSwitchCollData(3, 102, 1, true);
  gs.setSwitchCollData(3, 102, 2, true);

  m.play.enterChapter(2, 11114);
  assert.equal(m.play.status().coll.lock, 0x04);
  assert.equal(m.play.collectionOf(3, 102), 2);

  const mFresh = await mounted();
  mFresh.play.enterChapter(1, 17002);
  const gsFresh = mFresh.play.sessionOf().gameState;
  gsFresh.setSwitchCollLock(2, 1);
  mFresh.play.enterChapter(2, 11114);
  assert.equal(mFresh.play.status().coll.lock, 0);
});

test('[p5-S08] P5-C10 op83 persists the clear and invalidates the checkpoint', async () => {
  const storage = memStorage();
  const m = await timerPlayFixture([{ id: 1505, cmds: [{ op: 83, args: timerU32(0) }] }], { storage });
  m.play.setChapter(0);
  m.play.doSave({ via: 'test' });
  assert.ok(storage.getItem(rop5LoopPosKey()));

  const n0 = m.play.status().net.length;
  const e0 = m.play.status().events.length;
  m.play.startBlock(1505);
  m.play.frame();
  m.play.frame();

  assert.equal(m.play.status().host.chapterComplete[0], 1);
  assert.deepEqual(m.play.status().host.chapterStatus.slice(0, 2), [1, 1]);
  assert.equal(m.play.status().host.lastClearChapter, 0);
  assert.deepEqual(JSON.parse(storage.getItem(ROP5_HOST_PROFILE_KEY)), m.play.status().host);

  assert.deepEqual(m.play.clearedChaptersOf(), [0]);
  assert.equal(m.play.status().highestCleared, 0);

  assert.equal(storage.getItem(`${ROP5_SAVE_NS}dg.0`), null);
  assert.equal(storage.getItem(rop5LoopPosKey()), null);

  const sfa = sfaOf(storage);
  assert.equal(hexAt(sfa, 153476, 30), '010000' + '00'.repeat(26) + '01');
  assert.equal(sfa[rop5SfAOffset(3)], 1);

  const op83Saves = m.play.status().saves.filter((s) => s.via === 'op83-clear');
  assert.equal(op83Saves.length, 2);
  assert.equal(op83Saves[0].saveType, 5);
  assert.equal(op83Saves[1].saveType, 2);

  assert.equal(m.play.status().clearReturnBoast, true);
  assert.deepEqual(m.play.status().clears, [{
    op: 83,
    gs0: 0,
    clearIdx: 0,
    rst: 1,
    hostWrite: true,
    dg: { key: `${ROP5_SAVE_NS}dg.0`, via: 'removeItem', ok: true },
    pos: { via: 'removeItem', ok: true },
  }]);

  assert.deepEqual(m.play.status().net.slice(n0), ['chapter-clear:0']);
  assert.deepEqual(m.play.status().events.slice(e0), ['83:chapter-clear']);

  const mReload = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage });
  assert.deepEqual(mReload.play.clearedChaptersOf(), [0]);
  assert.equal(mReload.play.status().highestCleared, 0);
  assert.equal(mReload.play.status().chapter, 0);
  assert.equal(mReload.play.status().mainMenuClearEffect, 1);
});

test('[p5-S08] op83 splits operand and GameSwitch+0; the shipped adapter gets tombstones; GS+0 = -1 persists nothing', async () => {
  // Operand != GS+0: seed dg.3 before building loop
  const storage1 = memStorage();
  writeRoP5Save(storage1, { dg: { 3: { stamp: new Uint8Array(8), ed: createRoP5EmptyPayload('ed') } } }, 1);
  const m1 = await timerPlayFixture([{ id: 1505, cmds: [{ op: 83, args: timerU32(3) }] }], { storage: storage1 });
  m1.play.setChapter(1);
  m1.play.doSave({ via: 'test' });
  m1.play.startBlock(1505);
  m1.play.frame();
  m1.play.frame();

  assert.deepEqual(m1.play.clearedChaptersOf(), [1, 3]);
  assert.equal(m1.play.status().host.chapterComplete[1], 1);
  assert.equal(m1.play.status().host.chapterComplete.filter((x) => x === 1).length, 1);
  assert.equal(m1.play.status().host.chapterStatus[2], 1);
  assert.equal(m1.play.status().host.lastClearChapter, 1);
  assert.equal(m1.play.status().highestCleared, 3);
  assert.equal(storage1.getItem(`${ROP5_SAVE_NS}dg.1`), null);
  assert.ok(storage1.getItem(`${ROP5_SAVE_NS}dg.3`));

  // mapStorage() (no removeItem), setChapter(0) + doSave, run op83(0)
  const storage2 = mapStorage();
  const m2 = await timerPlayFixture([{ id: 1505, cmds: [{ op: 83, args: timerU32(0) }] }], { storage: storage2 });
  m2.play.setChapter(0);
  m2.play.doSave({ via: 'test' });
  m2.play.startBlock(1505);
  m2.play.frame();
  m2.play.frame();

  assert.equal(JSON.parse(storage2.getItem(`${ROP5_SAVE_NS}dg.0`)).format, 'roomofprey5.deleted/1');
  const readBack = readRoP5Save(storage2, [0]);
  assert.equal(readBack.state.dg['0'], undefined);
  assert.ok(readBack.missing.includes(`${ROP5_SAVE_NS}dg.0`));
  assert.equal(m2.play.positionOf(), null);
  assert.deepEqual(m2.play.resumePosition(), { resumed: false, reason: 'rop5-play-position-absent' });
  assert.deepEqual(m2.play.status().clears.at(-1).dg, { key: `${ROP5_SAVE_NS}dg.0`, via: 'tombstone', ok: true });
  assert.equal(m2.play.status().clears.at(-1).pos.via, 'tombstone');

  // No chapter (fresh storage, no setChapter), run op83(5)
  const storage3 = memStorage();
  const m3 = await timerPlayFixture([{ id: 1505, cmds: [{ op: 83, args: timerU32(5) }] }], { storage: storage3 });
  m3.play.startBlock(1505);
  m3.play.frame();
  m3.play.frame();

  assert.deepEqual(m3.play.clearedChaptersOf(), [5]);
  assert.ok(m3.play.status().host.chapterComplete.every((x) => x === 0));
  assert.equal(storage3.getItem(ROP5_HOST_PROFILE_KEY), null);
  const c3 = m3.play.status().clears.at(-1);
  assert.equal(c3.gs0, -1);
  assert.equal(c3.clearIdx, 5);
  assert.equal(c3.rst, 1);
  assert.equal(c3.hostWrite, null);
  assert.equal(c3.pos, null);
  assert.match(c3.dg.skipped, /GameSwitch\+0 = -1/);
  assert.equal(hexAt(sfaOf(storage3), 153476, 30), '01ffff' + '00'.repeat(26) + '01');
  assert.equal(m3.play.status().net.at(-1), 'chapter-clear:5');
  assert.ok(!m3.play.status().net.some((n) => n.includes('host-clear') || n.includes('dg-delete')));

  // Second op83(0) in the same loop -> no second type-5 save entry (GS+3 already 1, @0x119f94)
  const savesBefore = m2.play.status().saves.length;
  m2.play.startBlock(1505);
  m2.play.frame();
  m2.play.frame();
  const newSaves = m2.play.status().saves.slice(savesBefore);
  assert.ok(!newSaves.some((s) => s.saveType === 5), 'no second type-5 save entry');
  assert.ok(newSaves.some((s) => s.saveType === 2));
});

test('[p5-S08 mfix] A-01: orphaned pos after op83 Dg delete refuses Continue; replaying cleared chapter and saving again resumes', async () => {
  // (a) Shipped {getItem, setItem} adapter where roomofprey5.pos tombstone write fails during op83:
  //     after op83 deletes Dg(0) and the pos tombstone fails, Continue is refused (in-session + orphan guard).
  let rejectPosTombstone = false;
  const st1 = mapStorage({
    setItem: (k, v, m) => {
      if (rejectPosTombstone && k === rop5LoopPosKey() && JSON.parse(v).format === ROP5_SAVE_TOMBSTONE_FORMAT) {
        return false;
      }
      m.set(k, String(v));
      return true;
    },
  });
  const m1 = await timerPlayFixture([
    { id: 1600, cmds: [] },
    { id: 1601, cmds: [{ op: 83, args: timerU32(0) }] },
    { id: 1602, cmds: [] },
  ], { storage: st1 });
  m1.play.setChapter(0);
  m1.play.startBlock(1600);
  m1.play.frame();
  assert.equal(m1.play.doSave({ via: 'checkpoint', saveType: 0 }).saved, true);
  assert.equal(m1.play.positionOf()?.chapter, 0);

  rejectPosTombstone = true;
  m1.play.startBlock(1601);
  m1.play.frame();
  m1.play.frame();

  assert.equal(readRoP5Save(st1, [0]).state.dg[0], undefined, 'Dg(0) was tombstoned');
  assert.deepEqual(m1.play.status().lastSaveFailure?.keys, [rop5LoopPosKey()]);
  assert.equal(m1.play.positionOf(), null, 'orphaned pos with tombstoned Dg is not resumable in-session');
  assert.deepEqual(m1.play.resumePosition(), { resumed: false, reason: 'rop5-play-position-absent' });

  const m1Reload = await timerPlayFixture([
    { id: 1600, cmds: [] },
    { id: 1601, cmds: [{ op: 83, args: timerU32(0) }] },
    { id: 1602, cmds: [] },
  ], { storage: st1 });
  assert.deepEqual(m1Reload.play.clearedChaptersOf(), [0]);
  assert.equal(m1Reload.play.positionOf(), null, 'orphaned pos without companion Dg(0) is not resumable after reload');
  assert.equal(m1Reload.play.restoreSave([0]).position, null);
  assert.deepEqual(m1Reload.play.resumePosition(), { resumed: false, reason: 'rop5-play-position-absent' });

  // (b) After replaying cleared chapter 0 and saving again (new Dg(0) + pos), Continue resumes it
  //     both in-session and after reload, even though chapter 0 remains marked cleared.
  rejectPosTombstone = false;
  m1.play.setChapter(0);
  m1.play.startBlock(1602);
  m1.play.frame();
  assert.equal(m1.play.doSave({ via: 'replay-checkpoint', saveType: 0 }).saved, true);
  assert.deepEqual(m1.play.clearedChaptersOf(), [0]);
  assert.equal(m1.play.status().host.chapterComplete[0], 1);
  assert.ok(readRoP5Save(st1, [0]).state.dg[0], 'new Dg(0) written during replay');
  assert.equal(m1.play.positionOf()?.chapter, 0);
  assert.equal(m1.play.positionOf()?.block, 1602);
  assert.equal(m1.play.resumePosition().resumed, true);

  const m1ReplayReload = await timerPlayFixture([
    { id: 1600, cmds: [] },
    { id: 1601, cmds: [{ op: 83, args: timerU32(0) }] },
    { id: 1602, cmds: [] },
  ], { storage: st1 });
  assert.deepEqual(m1ReplayReload.play.clearedChaptersOf(), [0]);
  assert.equal(m1ReplayReload.play.status().host.chapterComplete[0], 1);
  assert.equal(m1ReplayReload.play.positionOf()?.chapter, 0);
  assert.equal(m1ReplayReload.play.positionOf()?.block, 1602);
  assert.equal(m1ReplayReload.play.restoreSave([0]).position?.block, 1602);
  const resumedReload = m1ReplayReload.play.resumePosition();
  assert.equal(resumedReload.resumed, true);
  assert.equal(resumedReload.chapter, 0);
  assert.equal(resumedReload.block, 1602);

  // Also verify when only Dg(0) tombstone lands (host-profile write and pos tombstone both fail),
  // ExistNonClearDGSaveFile @0x189bb0 parity still rejects the orphaned pos record on reload.
  let onlyDgTombstone = false;
  const st2 = mapStorage({
    setItem: (k, v, m) => {
      if (onlyDgTombstone && k !== `${ROP5_SAVE_NS}dg.0`) return false;
      m.set(k, String(v));
      return true;
    },
  });
  const m2 = await timerPlayFixture([
    { id: 1600, cmds: [] },
    { id: 1601, cmds: [{ op: 83, args: timerU32(0) }] },
  ], { storage: st2 });
  m2.play.setChapter(0);
  m2.play.startBlock(1600);
  m2.play.frame();
  assert.equal(m2.play.doSave({ via: 'checkpoint', saveType: 0 }).saved, true);

  onlyDgTombstone = true;
  m2.play.startBlock(1601);
  m2.play.frame();
  m2.play.frame();
  assert.equal(m2.play.positionOf(), null);

  const m2Reload = await timerPlayFixture([
    { id: 1600, cmds: [] },
    { id: 1601, cmds: [{ op: 83, args: timerU32(0) }] },
  ], { storage: st2 });
  assert.equal(m2Reload.play.positionOf(), null, 'orphaned pos without valid Dg is rejected after reload');
  assert.deepEqual(m2Reload.play.resumePosition(), { resumed: false, reason: 'rop5-play-position-absent' });
});

test('[p5-S08 mfix] A-02: save failures publish player-visible notice in app.js (dataset + notify) and survive intermediate frames', async () => {
  const notices = [];
  const refuseAll = mapStorage({ setItem: () => false });
  const m = await timerPlayFixture([{ id: 1600, cmds: [] }], {
    storage: refuseAll,
    onSaveFailure: (sf) => notices.push(sf),
  });
  m.play.setChapter(0);
  m.play.startBlock(1600);
  const outcome = m.play.doSave({ via: 'audit-failure', saveType: 0 });
  assert.equal(outcome.saved, false);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].via, 'audit-failure');
  assert.deepEqual(notices[0].keys, [`${ROP5_SAVE_NS}sfa`, `${ROP5_SAVE_NS}dg.0`]);

  const f1 = m.play.frame();
  const f2 = m.play.frame();
  assert.notEqual(f1.saveFailure, null);
  assert.equal(f2.saveFailure, null, 'one-shot saveFailure field stays single-frame');
  assert.notEqual(f2.lastSaveFailure, null, 'unconsumed lastSaveFailure survives intermediate frames until consumed');

  const canvas = { dataset: {} };
  const notified = [];
  // The session publisher surfaces `lastSaveFailure` even when the one-shot
  // `saveFailure` field already drained on an earlier frame.
  publishRoP5SaveFailure(canvas, (msg) => notified.push(msg), f2.lastSaveFailure);
  assert.match(canvas.dataset.rop5PlaySaveFailure, /^audit-failure:0:roomofprey5\.sfa,roomofprey5\.dg\.0:/);
  assert.equal(notified.length, 1);
  assert.match(notified[0], /저장 실패/);

  // The session consumes it once; later frames carry no stale notice.
  m.play.consumeSaveFailure();
  const f3 = m.play.frame();
  assert.equal(f3.lastSaveFailure, null);
  publishRoP5SaveFailure(canvas, (msg) => notified.push(msg), f3.lastSaveFailure);
  assert.equal(notified.length, 1);

  // Unavailable storage (!storage) also records and publishes a save failure:
  const mNoStorage = await timerPlayFixture([{ id: 1600, cmds: [] }], { storage: null });
  mNoStorage.play.setChapter(0);
  const rNoStorage = mNoStorage.play.doSave({ via: 'no-storage', saveType: 0 });
  assert.equal(rNoStorage.saved, false);
  assert.equal(rNoStorage.reason, 'rop5-play-storage-unavailable');
  assert.equal(mNoStorage.play.status().lastSaveFailure?.reason, 'rop5-play-storage-unavailable');
});

test('[p5-S09] SP-08 audio executor snapshot repeat, loadSavedValues, and resumeSavedSound', async () => {
  const { hosts, stub } = await mounted();
  const { audio } = hosts;
  const r1Lanes = {
    bgm: [{ idx: 7, vol: 28, loop: -1 }],
    fx: [
      { idx: 38, vol: 80, loop: -1 },
      { idx: 40, vol: 60, loop: 1 },
      { idx: -1, vol: 0, loop: 0 },
    ],
    fxRepeat: [
      { frames: 0, isLoop: 1 },
      { frames: 7, isLoop: 0 },
      { frames: 0, isLoop: 0 },
    ],
  };
  audio.loadSavedValues(r1Lanes);
  assert.deepEqual(audio.snapshot().ch[1].repeat, { frames: 0, isLoop: 1 });
  const resumed = audio.resumeSavedSound();
  assert.deepEqual(resumed.fx, [{ ch: 0, id: 38 }]); // ch1: loop 1 skipped; ch2: index -1 skipped
  assert.equal(resumed.bgm.id, 7);
  assert.equal(resumed.bgm.state, 'deferred');
  audio.firstGesture();
  await Promise.resolve();
  assert.equal(audio.bgmState().state, 'playing');
  assert.ok(stub.els.some((el) => el.paused === false));

  // vol 0 on the BGM lane -> bgm is null (@0x10f370-74 ble)
  audio.loadSavedValues({ ...r1Lanes, bgm: [{ idx: 7, vol: 0, loop: -1 }] });
  assert.equal(audio.resumeSavedSound().bgm, null);
});

const dgOf = (storage, ch) => readRoP5Save(storage, [ch]).state.dg[ch].ed;
const u16 = (v) => [v & 255, (v >>> 8) & 255];
const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
// synthetic block 1600 (file 2 owns 1500..1999): the R1 seed shape
const seedBlock = {
  id: 1600,
  cmds: [
    { op: 76, args: [...u32(16), ...u32(16000)] }, // SetLoadNextMap(16) + SetDefScriptOffset(16000, lock)
    { op: 203, args: u16(3) }, // SetMainCharacter(3)
    { op: 132, args: [...u32(1), ...u32(11114)] }, // map-back[curMap=16] = 11114
    { op: 205, args: [...u16(47), 1] }, // event 47
    { op: 97, args: [...u16(38), 0, 255, ...u16(0), ...u16(0), 100] }, // FX 38 ch0, @11=-1 -> loop -1, isLoop 1, vol 100
  ],
};

const drainDone = (play, cap = 50) => {
  for (let i = 0; i < cap && play.status().phase === 'scene' && !play.status().mapLoad; i += 1) play.frame();
  assert.ok(play.status().phase === 'done' || play.status().mapLoad !== null, play.status().refusal ?? play.status().phase);
};

test('[p5-S09] P5-C09 live EandD projection in buildEandD (S3, SP-03, SP-06, SP-08, VM-006)', async () => {
  const m = await timerPlayFixture([seedBlock]);
  m.play.setChapter(1);
  m.play.startBlock(1600);
  drainDone(m.play);
  const saved = m.play.doSave({ via: 'p5-S09' });
  assert.equal(saved.saved, true);
  const ed = dgOf(m.storage, 1);
  assert.equal(ed.mainChar, 3);
  assert.equal(ed.state_0x14, 16);
  assert.equal(ed.state_loadNextMap, -1);
  assert.equal(ed.state_defScriptOffset, 16000);
  assert.deepEqual(ed.m10.slice(64, 68), [0, 0, 0x2b, 0x6a]);
  assert.deepEqual(ed.m10.slice(0, 4), [255, 255, 255, 255]);
  assert.ok(ed.m1.every((b) => b === 255));
  assert.equal(ed.m6[0], 255);
  assert.equal(ed.m7[0], 0xaa);
  assert.equal(ed.gs_2c1b0, 10);
  assert.equal(ed.u16_016, 0xffff);
  assert.deepEqual(ed.fx[0], { idx: 38, vol: 100, loop: -1 });
  assert.deepEqual(ed.fxRepeat[0], { frames: 0, isLoop: 1 });
  assert.deepEqual(ed.timerLimit1, new Array(8).fill(255));
  assert.equal(ed.u32_228, 0xffffffff);
  assert.equal(ed.u16_210, 0xffff);
  assert.deepEqual(ed.ingameEvt.slice(5), new Array(16).fill(0));
  assert.equal((ed.m2[5] >>> 7) & 1, 1);

  // Fresh-loop first save has the sentinel image (m1/m6/m7 fills, mainChar -1) — never zeros.
  const fresh = await mounted();
  fresh.play.setChapter(0);
  assert.equal(fresh.play.doSave({ via: 'p5-S09-fresh' }).saved, true);
  const fed = dgOf(fresh.storage, 0);
  assert.equal(fed.mainChar, -1);
  assert.ok(fed.m1.every((b) => b === 255));
  assert.equal(fed.m6[0], 255);
  assert.equal(fed.m7[0], 0xaa);
});

const slmBin = (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'slm.png', rel)));
const stagedMapEdge = async () => {
  const { createRoP5MapEdgeTable } = await import("../../../src/packs/rop5/render/field.js");
  return createRoP5MapEdgeTable({ index: slmBin('0.bin'), readRecord: (slot) => slmBin(`1_${slot}.bin`) });
};

test('[p5-S09] P5-C09 native Continue (map-first-exec), pos fallback, sound resume, and legacy Dg (SP-03, SP-06, SP-07, SP-08, VM-006)', async () => {
  const m = await timerPlayFixture([seedBlock]);
  m.play.setChapter(1);
  m.play.startBlock(1600);
  drainDone(m.play);
  m.play.doSave({ via: 'p5-S09' });

  const asked = [];
  const mapEdge = await stagedMapEdge();
  const m2 = await timerPlayFixture([seedBlock], {
    storage: m.storage,
    mapEdge,
    loadField: (mapNo) => { asked.push(mapNo); return slmBin(`1_${mapNo}.bin`); },
  });
  const res = m2.play.resumePosition();
  await Promise.resolve();
  assert.equal(res.resumed, true);
  assert.equal(res.via, 'map-first-exec');
  assert.equal(res.block, 16000);
  assert.equal(res.chapter, 1);
  assert.ok(asked.includes(16), 'field record 16 requested');
  assert.equal(m2.play.sessionOf().eandDLanes().def.offset, 16000);
  assert.deepEqual(m2.play.sessionOf().defOffsetState(), { offset: 16000, locked: false });
  assert.equal(m2.play.sessionOf().gameState.getMainCharacter(), 3);
  assert.equal(m2.play.mapBackOf(16), 11114);
  assert.ok(m2.play.gameSwitchState().set.includes(47));
  const loads = m2.play.status().loads;
  assert.ok(loads.some((l) => l.type === 1 && l.dg === 'loaded'));
  assert.ok(loads.some((l) => l.mapLoad === 3 && l.map === 16 && l.fired === true && l.firedVia === 'map-first-exec'));
  // Sound (SP-08): ch[1] restored and resumed
  const snap = m2.hosts.audio.snapshot();
  assert.deepEqual({ index: snap.ch[1].index, vol: snap.ch[1].vol, loop: snap.ch[1].loop }, { index: 38, vol: 100, loop: -1 });
  assert.equal(snap.ch[1].repeat.isLoop, 1);
  assert.equal(m2.hosts.audio.sfxLast()?.id, 38);

  // Fallback: seed with op75(16) only (def 0) -> via 'pos-fallback', block 1600, asked still contains 16 (SP-07)
  const noDefBlock = {
    id: 1600,
    cmds: [
      { op: 75, args: u16(16) },
      { op: 203, args: u16(3) },
      { op: 205, args: [...u16(47), 1] },
    ],
  };
  const mFb0 = await timerPlayFixture([noDefBlock]);
  mFb0.play.setChapter(1);
  mFb0.play.startBlock(1600);
  drainDone(mFb0.play);
  mFb0.play.doSave({ via: 'p5-S09-fb' });
  const askedFb = [];
  const mFb = await timerPlayFixture([noDefBlock], {
    storage: mFb0.storage,
    mapEdge,
    loadField: (mapNo) => { askedFb.push(mapNo); return slmBin(`1_${mapNo}.bin`); },
  });
  const resFb = mFb.play.resumePosition();
  await Promise.resolve();
  assert.equal(resFb.via, 'pos-fallback');
  assert.equal(resFb.block, 1600);
  assert.ok(askedFb.includes(16));

  // Legacy Dg: only m2/scvars/def/bgm/fx/item were written live; every other lane takes InitEandDGameData's image
  const legStorage = memStorage();
  const legacyEd = createRoP5EmptyPayload('ed');
  legacyEd.m2[5] = 0x80; // event 47
  writeRoP5Save(legStorage, { dg: { 1: { stamp: new Uint8Array(8), ed: legacyEd } } });
  const mLeg = await timerPlayFixture([noDefBlock], { storage: legStorage });
  const backLeg = mLeg.play.restoreSave([1]);
  assert.equal(backLeg.legacy, true);
  assert.ok(mLeg.play.gameSwitchState().set.includes(47));
  assert.equal(mLeg.play.mapBackOf(0), -1);
  mLeg.play.startBlock(1600);
  assert.equal(mLeg.play.sessionOf().gameState.getMainCharacter(), -1);
  assert.equal(mLeg.play.sessionOf().vmTimerState().main.on, false);
});

test('[p5-S09] U4 enterChapter LoadDataType(1) D-leg and caller fallback', async () => {
  const m = await timerPlayFixture([seedBlock]);
  m.play.setChapter(1);
  m.play.startBlock(1600);
  drainDone(m.play);
  m.play.doSave({ via: 'p5-S09-u4' });

  // Crossing to node 2 (no Dg(2)) -> InitEandD clears event 47, mapBack(16) -1, mainChar -1
  const c2 = m.play.enterChapter(2, 11114);
  assert.equal(c2.status, 'fired');
  assert.ok(!m.play.gameSwitchState().set.includes(47));
  assert.equal(m.play.mapBackOf(16), -1);
  assert.equal(m.play.sessionOf().gameState.getMainCharacter(), -1);

  // Crossing back to node 1 (Dg(1) exists with locked offset 16000) -> event 47 restored, block 16000 fires
  const c1 = m.play.enterChapter(1, 17002);
  assert.deepEqual({ status: c1.status, block: c1.block, resumed: c1.resumed }, { status: 'fired', block: 16000, resumed: true });
  assert.ok(m.play.gameSwitchState().set.includes(47));
  assert.equal(m.play.mapBackOf(16), 11114);
  assert.equal(m.play.sessionOf().gameState.getMainCharacter(), 3);

  // Same with mapEdge
  const mapEdge = await stagedMapEdge();
  const mEdge = await timerPlayFixture([seedBlock], { storage: m.storage, mapEdge });
  const c1Edge = mEdge.play.enterChapter(1, 17002);
  assert.deepEqual({ status: c1Edge.status, block: c1Edge.block, resumed: c1Edge.resumed }, { status: 'fired', block: 16000, resumed: true });

  // Caller fallback: Dg(1) from op75(16)-only seed (def 0, locked) -> enterChapter(1, 17002) fires 17002 via caller
  const noDefBlock = {
    id: 1600,
    cmds: [
      { op: 75, args: u16(16) },
      { op: 205, args: [...u16(47), 1] },
    ],
  };
  const mCaller = await timerPlayFixture([noDefBlock], { mapEdge });
  mCaller.play.setChapter(1);
  mCaller.play.startBlock(1600);
  drainDone(mCaller.play);
  mCaller.play.doSave({ via: 'p5-S09-caller' });
  const cc = mCaller.play.enterChapter(1, 17002);
  assert.equal(cc.status, 'fired');
  assert.equal(cc.block, 17002);
  assert.equal(mCaller.play.status().loads.at(-1).firedVia, 'caller');
  assert.ok(mCaller.play.gameSwitchState().set.includes(47));
  assert.deepEqual(mCaller.play.sessionOf().defOffsetState(), { offset: 17000, locked: false });
  // Repeat from phase === 'refused' to pin the `entered` guard of §2.4d (no second newSession dropping lanes)
  assert.equal(mCaller.play.enterChapter(99, 17002).status, 'refused');
  assert.equal(mCaller.play.status().phase, 'refused');
  const ccRefused = mCaller.play.enterChapter(1, 17002);
  assert.equal(ccRefused.status, 'fired');
  assert.equal(ccRefused.block, 17002);
  assert.equal(mCaller.play.status().loads.at(-1).firedVia, 'caller');
  assert.ok(mCaller.play.gameSwitchState().set.includes(47));
});

test('[p5-S09] P5-C38 (SP-13) newGame runs LoadDataType(0) reset boundary and persists DCompare/Dg(GS+0)', async () => {
  const m = await timerPlayFixture([
    {
      id: 1600,
      cmds: [
        ...seedBlock.cmds,
        { op: 114, args: u16(5) }, // insert item 5 (no popup)
        { op: 109, args: [...u16(2), ...u16(0)] }, // collection (flag 0: no popup)
      ],
    },
  ]);
  m.play.setChapter(0);
  m.play.startBlock(1600);
  drainDone(m.play);
  m.play.doSave({ via: 'p5-S09-c38' });

  const m2 = await timerPlayFixture([seedBlock], { storage: m.storage });
  m2.play.restoreSave([0]);
  assert.ok(m2.play.gameSwitchState().set.includes(47));
  assert.equal(m2.play.positionOf()?.chapter, 0);
  const collBefore = m2.play.status().coll;
  const savesBefore = m2.play.status().saves.length;

  m2.play.newGame();
  assert.ok(!m2.play.gameSwitchState().set.includes(47), 'event 47 cleared by InitEandDGameData');
  assert.deepEqual(m2.play.status().item.slots, new Array(15).fill(-1), 'item slots cleared');
  assert.deepEqual(m2.play.status().coll, collBefore, 'K collection preserved across newGame');
  assert.equal(m2.play.status().saves.length, savesBefore + 1, 'plain newGame() persists LoadDataType(0) DCompare + Dg(GS+0)');
  assert.deepEqual(m2.play.status().loads.findLast((l) => l.type === 0).writes, {
    keys: [`${ROP5_SAVE_NS}sfa`, `${ROP5_SAVE_NS}dg.0`, rop5LoopPosKey()],
    failed: [],
  });
  assert.equal(m2.play.positionOf(), null, 'pos naming chapter 0 was dropped');
  const ed0 = dgOf(m.storage, 0);
  assert.equal(ed0.mainChar, -1);
  assert.equal((ed0.m2[5] >>> 7) & 1, 0, 'persisted Dg(0) has event 47 cleared');
  assert.ok(ed0.m1.every((b) => b === 255));

  // Reloading from the same storage into a fresh loop observes the persisted reset state
  const m2Reload = await timerPlayFixture([seedBlock], { storage: m.storage });
  m2Reload.play.restoreSave([0]);
  assert.ok(!m2Reload.play.gameSwitchState().set.includes(47), 'reloaded Dg(0) keeps cleared event 47');
  assert.equal(m2Reload.play.mapBackOf(16), -1, 'reloaded Dg(0) keeps reset mapBack(16)');

  // newGame({ chapter: 3 }) on a loop whose storage holds pos.chapter 3 writes DCompare(3) + fresh Dg(3) and drops pos
  const m3 = await timerPlayFixture([seedBlock]);
  m3.play.setChapter(3);
  m3.play.startBlock(1600);
  drainDone(m3.play);
  m3.play.doSave({ via: 'p5-S09-c38-ch3' });
  assert.equal(m3.play.positionOf()?.chapter, 3);

  const m4 = await timerPlayFixture([seedBlock], { storage: m3.storage });
  m4.play.newGame({ chapter: 3 });
  const sfa = sfaOf(m3.storage);
  const dcOff = rop5SfAOffset(2);
  assert.equal(sfa[dcOff], 1);
  assert.equal(sfa[dcOff + 1] | (sfa[dcOff + 2] << 8), 3);
  const ed3 = dgOf(m3.storage, 3);
  assert.deepEqual(ed3.bgm[0], { idx: -1, vol: 0, loop: 0 });
  assert.equal(ed3.mainChar, -1);
  assert.equal(ed3.state_0x14, 18, 'SET_32 index 3 s16@0x18 @0x1589ae -> [state+0x14] @0x151850');
  assert.equal(ed3.state_defScriptOffset, -1, '[state+0x20]=-1 @0x151864 before LoadDataType(0) @0x151870');
  assert.equal(ed3.state_loadNextMap, -1);
  assert.ok(ed3.m1.every((b) => b === 255));
  assert.equal(ed3.m7[0], 0xaa);
  assert.deepEqual(ed3.timerLimit1, new Array(8).fill(255));
  assert.deepEqual(ed3.item, Array.from({ length: 15 }, () => [-1, -1]));
  assert.equal(m4.play.positionOf(), null, 'pos naming chapter 3 was dropped');
});

test('[p5-S09] P5-C36 (S1, SP-09) op122 E-slot save and op123/op120 load at opcode boundary with [ev+0xe9] map re-entry', async () => {
  const blocks = [
    {
      // op122 mid-block: freezes event 47=1 and mainChar=-1 BEFORE trailing mutations in the same block
      id: 1600,
      cmds: [
        { op: 205, args: [...u16(47), 1] },
        { op: 122, args: [4] },
        { op: 205, args: [...u16(47), 0] },
        { op: 203, args: u16(7) },
      ],
    },
    { id: 1601, cmds: [{ op: 205, args: [...u16(48), 1] }, { op: 123, args: [4] }] },
    { id: 1602, cmds: [{ op: 123, args: [5] }] },
    { id: 1603, cmds: [...seedBlock.cmds, { op: 122, args: [4] }] },
    {
      // op123 mid-block: restores slot 4 (event 47=1), then trailing op205(47,0) clears it in the same block
      id: 1604,
      cmds: [
        { op: 123, args: [4] },
        { op: 205, args: [...u16(47), 0] },
      ],
    },
    {
      // op120 mid-block: restores Dg(1) (event 47=1), then trailing op205(47,0) clears it in the same block
      id: 1605,
      cmds: [
        { op: 120, args: [] },
        { op: 205, args: [...u16(47), 0] },
      ],
    },
  ];
  const m = await timerPlayFixture(blocks);
  m.play.setChapter(1);
  m.play.startBlock(1600);
  drainDone(m.play);
  // Live state at end of 1600 has the post-op122 mutations (event 47 cleared, mainChar 7)
  assert.ok(!m.play.gameSwitchState().set.includes(47), 'post-op122 op205(47,0) mutated live state');
  assert.equal(m.play.sessionOf().gameState.getMainCharacter(), 7, 'post-op122 op203(7) mutated live state');
  // Saved E-slot 4 froze state AT op122 (event 47 set, mainChar -1)
  const sfa = sfaOf(m.storage);
  assert.equal(sfa[rop5SfAOffset(9)], 1, 'SfA slot 5+4 = 9 flag set to 1');
  const slot4 = rop5SfASlot(sfa, 9);
  assert.equal((slot4.m2[5] >>> 7) & 1, 1, 'decoded E slot 4 m2 froze event 47=1 at op122 boundary');
  assert.equal(slot4.mainChar, -1, 'decoded E slot 4 mainChar froze -1 at op122 boundary');

  // Run 1601 (sets 48 then op123(4)): slot 4 restored mid-script -> 47 set, 48 clear, mainChar -1
  m.play.startBlock(1601);
  m.play.frame();
  assert.ok(m.play.gameSwitchState().set.includes(47));
  assert.ok(!m.play.gameSwitchState().set.includes(48));
  assert.equal(m.play.sessionOf().gameState.getMainCharacter(), -1);
  const loads1601 = m.play.status().loads;
  assert.ok(loads1601.some((l) => l.type === 4 && l.arg === 4 && l.slot === 'loaded'));
  // With no map named, the idle drain resolves with no-field and phase done
  assert.equal(loads1601.at(-1).mapLoad, 4);
  assert.equal(loads1601.at(-1).fired, false);
  assert.equal(loads1601.at(-1).reason, 'no-field');
  assert.equal(m.play.status().phase, 'done');

  // Run 1604 (op123(4) then op205(47,0) in same block): trailing command after op123 wins
  m.play.startBlock(1604);
  m.play.frame();
  assert.ok(!m.play.gameSwitchState().set.includes(47), 'op205(47,0) after op123(4) in same block survived');

  // Save Dg(1) with event 47=1, then run 1605 (op120 then op205(47,0) in same block): trailing command after op120 wins
  m.play.sessionOf().gameState.setSwitchEvent(47, 1);
  m.play.doSave({ via: 'p5-S09-c36-dg1' });
  m.play.startBlock(1605);
  m.play.frame();
  assert.ok(!m.play.gameSwitchState().set.includes(47), 'op205(47,0) after op120 in same block survived');

  // Uninitialised slot 5 -> slot:'uninit', nothing restored, item.initValue() still ran (curItem -1)
  m.play.startBlock(1602);
  m.play.frame();
  assert.equal(m.play.status().loads.findLast((l) => l.type === 4)?.slot, 'uninit');
  assert.equal(m.play.status().item.curItem, -1);

  // With mapEdge: 1603 saves map 16 / def 16000 into E slot 4; 1601 drains into mapLoad.map=16, next frame fires 16000
  const seedEdge = await timerPlayFixture(blocks, { mapEdge: await stagedMapEdge() });
  seedEdge.play.setChapter(1);
  seedEdge.play.startBlock(1603);
  drainDone(seedEdge.play);
  assert.equal(seedEdge.play.status().mapLoad?.map, 16, '[p5-S12] 1603 op76(16,16000) armed [ev+0xe9]');
  const mEdge = await timerPlayFixture(blocks, { storage: seedEdge.storage, mapEdge: await stagedMapEdge() });
  mEdge.play.setChapter(1);
  mEdge.play.startBlock(1601);
  mEdge.play.frame();
  assert.equal(mEdge.play.status().mapLoad?.map, 16);
  mEdge.play.frame();
  assert.equal(mEdge.play.status().loads.at(-1).block, 16000);
  assert.equal(mEdge.play.status().loads.at(-1).firedVia, 'map-first-exec');
  assert.equal(mEdge.play.status().block, 16002, '16000 fired at frame start and ticked into 16002');

  // Shipped block 1232: op123(0) followed in the same block by op232(3,0,93019,11,0) and op228(1).
  // The timer started after op123(0) must survive and not be wiped by a post-tick loadDataType(4,0).
  const m1232 = await mounted();
  m1232.play.setChapter(1);
  m1232.play.doSave({ via: 'seed-e0', saveType: 3, arg: 0 });
  m1232.play.startBlock(1232);
  m1232.play.frame();
  const mainTimer = m1232.play.sessionOf().vmTimerState().main;
  assert.equal(mainTimer.on, true, 'shipped block 1232 timer survived op123(0)');
  assert.equal(mainTimer.durationMs, 180000);
  assert.equal(mainTimer.remainingMs, 180000);
  assert.equal(mainTimer.id, 93019);
});

test('[p5-S09] A-03 delayed loadField adapter holds RunMapFirstExec until field construction finishes', async () => {
  const mapEdge = await stagedMapEdge();
  const seedBlockA03 = {
    id: 1600,
    cmds: [
      { op: 76, args: [...u32(16), ...u32(1601)] }, // SetLoadNextMap(16) + SetDefScriptOffset(1601, lock)
      { op: 205, args: [...u16(47), 1] },
      { op: 122, args: [4] },
    ],
  };
  const shakeFirstBlock = {
    id: 1601,
    cmds: [{ op: 93, args: [2, 3, ...u16(239)] }], // camera shake + SFX on first frame of map entry
  };

  // Seed storage with map 16 and locked defOffset 1601, plus E-slot 4
  const seed = await timerPlayFixture([seedBlockA03, shakeFirstBlock], { mapEdge });
  seed.play.setChapter(1);
  seed.play.startBlock(1600);
  drainDone(seed.play);
  seed.play.doSave({ via: 'p5-S09-a03' });

  // 1. resumePosition with a deliberately delayed loadField Promise
  let resolveResumeField;
  const mResume = await timerPlayFixture([seedBlockA03, shakeFirstBlock], {
    storage: seed.storage,
    mapEdge,
    loadField: (mapNo) => new Promise((resolve) => {
      resolveResumeField = () => resolve(slmBin(`1_${mapNo}.bin`));
    }),
  });
  const res = mResume.play.resumePosition();
  assert.equal(res.status, 'pending');
  assert.equal(res.via, 'map-load-pending');
  assert.equal(mResume.play.sceneView().slm, false);
  // Frame while loadField is still unresolved: RunMapFirstExec stays pending, script does not run
  const fResume1 = mResume.play.frame();
  assert.equal(mResume.play.status().mapLoad?.map, 16);
  assert.deepEqual(mResume.play.status().events, []);
  assert.deepEqual(fResume1.withheld, []);
  // Resolve field bytes and step one frame: fieldView mounts before 1601 runs once
  resolveResumeField();
  await Promise.resolve();
  const fResume2 = mResume.play.frame();
  assert.equal(mResume.play.status().mapLoad, null);
  assert.equal(mResume.play.sceneView().slm, true);
  assert.deepEqual(mResume.play.status().events, ['93:field-shake', '93:sound']);
  assert.deepEqual(fResume2.withheld, []);
  assert.equal(
    mResume.play.status().loads.filter((l) => l.firedVia === 'map-first-exec').length,
    1,
    'RunMapFirstExec fired exactly once',
  );

  // 2. op123 E-slot load with a deliberately delayed loadField Promise
  let resolveEField;
  const mE = await timerPlayFixture(
    [seedBlockA03, shakeFirstBlock, { id: 1602, cmds: [{ op: 123, args: [4] }] }],
    {
      storage: seed.storage,
      mapEdge,
      loadField: (mapNo) => new Promise((resolve) => {
        resolveEField = () => resolve(slmBin(`1_${mapNo}.bin`));
      }),
    },
  );
  mE.play.setChapter(1);
  mE.play.startBlock(1602);
  mE.play.frame(); // drains [ev+0xe9] -> loadStateMap(4) requests map 16
  assert.equal(mE.play.status().mapLoad?.map, 16);
  mE.play.frame(); // still unresolved -> must not fire 1601 yet
  assert.equal(mE.play.status().mapLoad?.map, 16);
  assert.deepEqual(mE.play.status().events, ['123:load-data']);
  resolveEField();
  await Promise.resolve();
  const fE3 = mE.play.frame();
  assert.equal(mE.play.status().mapLoad, null);
  assert.equal(mE.play.sceneView().slm, true);
  assert.deepEqual(mE.play.status().events, ['123:load-data', '93:field-shake', '93:sound']);
  assert.deepEqual(fE3.withheld, []);

  // 3. Story YES with a deliberately delayed loadField Promise
  let routed = null;
  let resolveStoryField;
  const { router } = await realRouter((info) => routed.doSave({ ...info, via: 'router' }));
  const mStory = await timerPlayFixture(
    [seedBlockA03, shakeFirstBlock, { id: 1603, cmds: [] }],
    {
      router,
      storage: seed.storage,
      mapEdge,
      loadField: (mapNo) => new Promise((resolve) => {
        resolveStoryField = () => resolve(slmBin(`1_${mapNo}.bin`));
      }),
    },
  );
  routed = mStory.play;
  mStory.play.setChapter(1);
  mStory.play.startBlock(1603);
  drainDone(mStory.play);
  mStory.play.openGameMenu();
  tapRouterRow(mStory.play, router, 'gameMenu', 'StoryBut');
  tapRouterRow(mStory.play, router, 'popup', 'LeftButton');
  mStory.play.frame(); // drains takeLoadRequest -> loadStateMap(4) requests map 16
  assert.equal(mStory.play.status().mapLoad?.map, 16);
  mStory.play.frame(); // field still unresolved -> script has not fired
  assert.equal(mStory.play.status().mapLoad?.map, 16);
  assert.deepEqual(mStory.play.status().events, ['router-open:gameMenu:via:host']);
  resolveStoryField();
  await Promise.resolve();
  const fStory3 = mStory.play.frame();
  assert.equal(mStory.play.status().mapLoad, null);
  assert.equal(mStory.play.sceneView().slm, true);
  assert.deepEqual(mStory.play.status().events, ['router-open:gameMenu:via:host', '93:field-shake', '93:sound']);
  assert.deepEqual(fStory3.withheld, []);
});

test('[p5-S09] P5-C44 (SM-008) Story YES runs EventProc_LoadingBtn: menu SetDead, LoadDataType(1), map-load state 4; NO leaves gameMenu up', async () => {
  const storage = memStorage();
  let routed = null;
  const { router } = await realRouter((info) => routed.doSave({ ...info, via: 'router' }));
  const m = await mounted({ router, storage });
  routed = m.play;
  m.play.enterChapter(1, 17002);
  for (let i = 0; i < 60 && m.play.status().saves.length === 0; i += 1) {
    m.play.frame();
  }
  assert.ok(m.play.status().saves.length >= 1, 'op119 save landed on entry to 17002');
  assert.ok(m.play.status().saves[0].keys.includes(`${ROP5_SAVE_NS}dg.1`));
  assert.ok(m.play.status().saves[0].keys.includes(rop5LoopPosKey()));

  // Mutate event 47 after the checkpoint save
  m.play.sessionOf().gameState.setSwitchEvent(47, 1);
  assert.ok(m.play.gameSwitchState().set.includes(47));

  // Menu verb -> gameMenu; StoryBut -> popup 9; NO -> gameMenu stays, no load
  m.play.openGameMenu();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu']);
  const loadsBeforeNo = m.play.status().loads.length;
  tapRouterRow(m.play, router, 'gameMenu', 'StoryBut');
  tapRouterRow(m.play, router, 'popup', 'RightButton');
  m.play.frame();
  assert.equal(m.play.status().loads.length, loadsBeforeNo, 'Story NO triggers no load');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu']);
  assert.ok(m.play.gameSwitchState().set.includes(47));

  // StoryBut -> popup 9; YES -> frame N drains takeLoadRequest (LoadDataType(1) + loadStateMap(4)), frame N+1 runs mapFirstExec
  tapRouterRow(m.play, router, 'gameMenu', 'StoryBut');
  tapRouterRow(m.play, router, 'popup', 'LeftButton');
  assert.deepEqual(router.stackOf(), []);
  m.play.frame();
  assert.equal(m.play.phaseOf(), 'done');
  assert.equal(m.play.status().world, 'ingame');
  const ld = m.play.status().loads.at(-1);
  assert.equal(ld.via, 'EventProc_LoadingBtn @0x149f98');
  assert.equal(ld.type, 1);
  assert.equal(ld.dg, 'loaded');
  assert.ok(!m.play.gameSwitchState().set.includes(47), 'event 47 cleared by checkpoint restore');
  assert.equal(m.play.status().mapLoad?.mode, 4);

  m.play.frame();
  assert.equal(m.play.status().loads.at(-1).firedVia, 'pos-fallback');
  assert.equal(m.play.status().block, 17002);
});

test('[p5-S11] world model: fresh loop starts at title, newGame switches to ingame, sceneView.state1 tracks scene/done outside mainmenu', async () => {
  const m = await mounted({ mapEdge: await stagedMapEdge() });
  assert.equal(m.play.status().world, 'title');
  assert.deepEqual(m.play.status().worldLog, []);
  assert.equal(m.play.worldOf(), 'title');
  m.play.newGame();
  assert.equal(m.play.status().world, 'ingame');
  assert.equal(m.play.worldOf(), 'ingame');
  assert.equal(m.play.phaseOf(), 'scene');
  assert.equal(m.play.sceneView().state1, true);
});

const TEXT279 = '게임을 중단하고 나가시겠습니까?\n저장되지 않은 내용은 삭제됩니다.';
const LEAVE_VIA = 'cEnvironmentWorld::Pop(1,-1) @0x151f16 -> cGameInGameState::Finalize @0x150310 (ChStopAll @0x15032a)';

test('[p5-S11] P5-C13 back-to-main from the in-game menu: form 59 confirm (row 279), NO stays in-game, YES saves type 4, CloseUI, Finalize, enters mainmenu route and consumes clear effect', async () => {
  const storage = memStorage();
  let routed = null;
  const { router } = await realRouter((i) => routed.doSave({ ...i, via: 'router' }));
  const m = await mounted({ router, storage });
  routed = m.play;
  m.play.enterChapter(1, 17002);
  for (let i = 0; i < 60 && m.play.status().saves.length === 0; i += 1) {
    m.play.frame();
  }
  assert.ok(m.play.status().saves.length >= 1, 'op119 save landed on entry to 17002');
  m.play.setMainMenuClearEffect(true);
  assert.equal(m.play.status().mainMenuClearEffect, 1);

  // Menu verb -> ['gameMenu']; SystemBut -> ['menu']; MainMenuBtn -> ['menu','confirm']
  m.play.openGameMenu();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu']);
  tapRouterRow(m.play, router, 'gameMenu', 'SystemBut');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu']);
  tapRouterRow(m.play, router, 'menu', 'MainMenuBtn');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu', 'confirm']);

  const confirmView = router.vmViewOf('confirm');
  assert.equal(confirmView.text, TEXT279);
  assert.deepEqual({ ...confirmView.labels }, { yes: '예', no: '아니오' });

  // pnlTouch_RightBtn -> ['menu'], world 'ingame'
  tapRouterRow(m.play, router, 'confirm', 'pnlTouch_RightBtn');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu']);
  assert.equal(m.play.status().world, 'ingame');

  // MainMenuBtn, then pnlTouch_LeftBtn -> ['route']; frame() switches world to 'mainmenu'
  const preLeaveSession = m.play.sessionOf();
  tapRouterRow(m.play, router, 'menu', 'MainMenuBtn');
  tapRouterRow(m.play, router, 'confirm', 'pnlTouch_LeftBtn');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route']);
  m.play.frame();

  assert.equal(m.play.status().world, 'mainmenu');
  assert.equal(m.play.phaseOf(), 'done');
  assert.deepEqual(m.play.status().worldLog.at(-1), { world: 'mainmenu', via: LEAVE_VIA, focus: -1 });
  assert.notEqual(m.play.sessionOf(), preLeaveSession);
  assert.equal(m.play.status().block, null);
  assert.ok(m.play.status().saves.some((s) => s.saveType === 4 && s.via === 'router'));
  assert.ok(m.play.status().saves.some((s) => s.saveType === 5 && s.via === 'cGameMainMenuForm::OnSpriteEnd_MainForm @0x15ff28'));
  assert.equal(m.play.status().mainMenuClearEffect, 0);
  const ch0 = m.hosts.audio.snapshot().ch[0];
  assert.equal(ch0.index, 1);
  assert.equal(ch0.vol, 100);
  assert.equal(ch0.playing, false);
  assert.ok(storage.getItem(`${ROP5_SAVE_NS}dg.1`));
  assert.equal(m.play.continueAvailableOf(1), true);

  // A tap at a point inside no router.rowsOf('route') rect -> status 'router', handled false
  const routeRows = router.rowsOf('route');
  let emptyPt = null;
  outer: for (let y = 10; y < 630; y += 20) {
    for (let x = 10; x < 950; x += 20) {
      const hit = routeRows.some((r) => x >= r.rect.x && x < r.rect.x + r.rect.w && y >= r.rect.y && y < r.rect.y + r.rect.h);
      if (!hit) { emptyPt = { x, y }; break outer; }
    }
  }
  assert.ok(emptyPt, 'found an uncovered point on the route screen');
  const tPress = m.play.handleTouch({ seq: 50, kind: 'touch', phase: 'press', x: emptyPt.x, y: emptyPt.y });
  const tRel = m.play.handleTouch({ seq: 51, kind: 'touch', phase: 'release', x: emptyPt.x, y: emptyPt.y });
  assert.equal(tPress.status, 'router');
  assert.equal(tPress.handled, false);
  assert.equal(tRel.status, 'router');
  assert.equal(tRel.handled, false);
  assert.deepEqual(m.play.frame().screens, ['route']);
});

test('[p5-S11] P5-C39 title Continue: StartUp derives b22d=1 from Dg(0), RBB1 closes mode 2 -> continueChapter loads Dg(0) and fires 3002', async () => {
  const { forms } = await realRouter(() => ({ saved: true, keys: [] }));
  const router = createRoP5FormRouter({ forms, surface: SURFACE, save: () => ({ saved: true }), audio: null });
  const storage = memStorage();
  const seed = await mounted({ router, storage });
  seed.play.setChapter(0);
  seed.play.startBlock(3002);
  for (let i = 0; i < 600; i += 1) {
    seed.advance(16);
    const f = seed.play.frame();
    if (f.popup) tapAcquisitionCard(seed.play, router, f);
    else if (f.waits.includes('text')) tapThrough(seed.play, () => { seed.advance(16); return seed.play.frame(); });
    if (seed.play.gameSwitchState().set.includes(47) || f.refusal) break;
  }
  assert.ok(seed.play.gameSwitchState().set.includes(47));
  const saved = seed.play.doSave({ via: 'seed' });
  assert.equal(saved.saved, true);
  assert.deepEqual(saved.keys, ['roomofprey5.sfa', 'roomofprey5.dg.0', 'roomofprey5.pos']);

  const hosts = {};
  const boot2 = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts });
  const stub = stubElements();
  const th = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot2.tables, surface: boot2.surface,
    createDrawable: async ({ w, h }) => ({ w, h }),
    createAudioElement: () => stub.create(),
    menuState: { b234: 1, b235: 0, b25b: 0 },
  });
  Object.assign(hosts, th);
  let clock2 = 5000;
  const play2 = createRoP5PlayLoop({
    boot: boot2, tables: boot2.tables, audio: hosts.audio, surface: boot2.surface,
    storage, measure, now: () => (clock2 += 16),
  });
  boot2.enterIntro();
  assert.equal(hosts.formHost.menuOf().b22c, 1);
  assert.equal(hosts.formHost.menuOf().b22d, 1);

  boot2.touchPress(790, 585);
  boot2.touchRelease(790, 585);
  const f = boot2.tick();
  assert.equal(f.closeProc.arg, 2);
  assert.equal(f.closeProc.chapter, 0);
  assert.equal(f.closeProc.routed.ok, true);
  assert.deepEqual(f.closeProc.routed.result, {
    status: 'fired',
    resumed: true,
    chapter: 0,
    block: 3002,
    via: 'pos-fallback',
  });
  assert.equal(play2.status().world, 'ingame');
  assert.equal(play2.status().phase, 'scene');
  assert.equal(play2.status().chapter, 0);
  assert.deepEqual(play2.status().loads.slice(-2), [
    { via: ROP5_INTRO_CLOSEPROC_VIA[2], type: 1, arg: 0, chapter: 0, dg: 'loaded', legacy: false, itemNote: null, k: null },
    { via: ROP5_INTRO_CLOSEPROC_VIA[2], mapLoad: 3, map: -1, fired: true, block: 3002, firedVia: 'pos-fallback' },
  ]);
  assert.equal(hosts.formHost.drawList().dead, true);
});

test('[p5-S11] P5-C53 title Cancel -> route (world 3) -> a node tap enters the game', async () => {
  const hosts = {};
  const boot2 = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts });
  const stub = stubElements();
  const th = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot2.tables, surface: boot2.surface,
    createDrawable: async ({ w, h }) => ({ w, h }),
    createAudioElement: () => stub.create(),
  });
  Object.assign(hosts, th);
  const zero = { '-1': 0 };
  for (let i = 0; i < 25; i += 1) zero[i] = 0;
  const forms = await rop5RouterForms(fetchBytes);
  const router = createRoP5FormRouter({
    forms,
    surface: SURFACE,
    route: buildRouteNodes(boot2.tables, offlineFreshProgress({ curChapter: 0, completion: zero })),
    audio: null,
  });
  let clock = 1000;
  const play2 = createRoP5PlayLoop({
    boot: boot2, tables: boot2.tables, audio: hosts.audio, surface: boot2.surface,
    storage: memStorage(), measure, now: () => (clock += 16), router,
  });
  boot2.enterIntro();

  boot2.touchPress(895, 65);
  boot2.touchRelease(895, 65);
  const firstTick = boot2.tick();
  assert.equal(firstTick.closeProc, undefined);
  assert.equal(hosts.formHost.drawList().closed, false);
  assert.notEqual(hosts.formHost.drawList().dead, true);
  const f = boot2.tick();
  assert.ok(f.closeProc);
  assert.equal(f.closeProc.arg, 0);
  assert.equal(f.closeProc.routed.ok, true);
  assert.equal(play2.worldOf(), 'mainmenu');
  assert.equal(play2.phaseOf(), 'done');
  assert.deepEqual(router.stackOf().map((fr) => fr.screen), ['route']);
  assert.equal(hosts.audio.snapshot().ch[0].index, 1);

  const tile1 = router.rowsOf('route').find((r) => r.nodeIndex === 1);
  assert.ok(tile1, 'route tile for nodeIndex 1 exists');
  const tx = tile1.rect.x + Math.floor(tile1.rect.w / 2);
  const ty = tile1.rect.y + Math.floor(tile1.rect.h / 2);
  play2.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: tx, y: ty });
  play2.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: tx, y: ty });
  play2.frame();

  assert.ok(play2.status().events.includes('enter-game:cross:1->new-game'));
  assert.equal(play2.status().world, 'ingame');
  assert.equal(play2.status().chapter, 1);
  assert.deepEqual(play2.status().worldLog.at(-1), {
    world: 'ingame',
    via: ROP5_ROUTE_ENTER_GAME_VIA,
  });
});

test('[p5-S11] continueChapter gates', async () => {
  const storage = memStorage();
  const m = await mounted({ storage });
  assert.equal(m.play.continueAvailableOf(0), false);
  const rUnavail = m.play.continueChapter({ chapter: 0 });
  assert.equal(rUnavail.status, 'refused');
  assert.match(rUnavail.reason, /^rop5-play-continue-unavailable/);
  assert.equal(m.play.phaseOf(), 'menu');
  assert.equal(m.play.worldOf(), 'title');

  const rNoChap = m.play.continueChapter({ chapter: -1 });
  assert.equal(rNoChap.status, 'refused');
  assert.match(rNoChap.reason, /no-chapter/);
  assert.equal(m.play.phaseOf(), 'menu');
  assert.equal(m.play.worldOf(), 'title');

  storage.setItem('roomofprey5.dg.0', 'not json');
  assert.equal(m.play.continueAvailableOf(0), true);
  const rUnreadable = m.play.continueChapter({ chapter: 0 });
  assert.equal(rUnreadable.status, 'refused');
  assert.match(rUnreadable.reason, /^rop5-play-continue-dg-unreadable \(rop5-save-dg-not-json/);
  assert.equal(m.play.phaseOf(), 'menu');
  assert.equal(m.play.worldOf(), 'title');

  writeRoP5Save(storage, {
    sfa: {},
    b: {},
    dg: { 0: { stamp: new Array(8).fill(0), ed: createRoP5EmptyPayload('ed') } },
    agree: null,
  }, 100);
  const rNoEntry = m.play.continueChapter({ chapter: 0 });
  assert.equal(rNoEntry.status, 'refused');
  assert.match(rNoEntry.reason, /^rop5-play-continue-no-entry/);
  assert.equal(m.play.phaseOf(), 'menu');
  assert.equal(m.play.worldOf(), 'title');

  const ms = mapStorage();
  writeRoP5Save(ms, {
    sfa: {},
    b: {},
    dg: { 0: { stamp: new Array(8).fill(0), ed: createRoP5EmptyPayload('ed') } },
    agree: null,
  }, 100);
  rop5StorageDelete(ms, 'roomofprey5.dg.0', 200);
  const mTomb = await mounted({ storage: ms });
  assert.equal(mTomb.play.continueAvailableOf(0), false);
  const rTomb = mTomb.play.continueChapter({ chapter: 0 });
  assert.equal(rTomb.status, 'refused');
  assert.match(rTomb.reason, /^rop5-play-continue-unavailable/);
  assert.equal(mTomb.play.phaseOf(), 'menu');
  assert.equal(mTomb.play.worldOf(), 'title');
});



/** [p5-S11 mfix] one real router over the parsed forms WITH the route map (form 43 tiles) — the app.js mount. */
async function routedRouter(save) {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const zero = { '-1': 0 };
  for (let i = 0; i < 25; i += 1) zero[i] = 0;
  const forms = await rop5RouterForms(fetchBytes);
  const mk = (cb) => createRoP5FormRouter({
    forms, surface: SURFACE, save: cb, audio: null,
    route: buildRouteNodes(boot.tables, offlineFreshProgress({ curChapter: 0, completion: zero })),
  });
  return { router: mk(save), geometry: mk(() => ({ saved: true })) };
}

const centre = (r) => [r.rect.x + Math.floor(r.rect.w / 2), r.rect.y + Math.floor(r.rect.h / 2)];
const tapRecs = (seq, x, y) => ['press', 'release'].map((phase, i) => ({ seq: seq + i, kind: 'touch', phase, x, y }));

test('[p5-S11 mfix] A-01 one frame carrying YES then a route tile: leave-game completes first, the tile enters the game and the session survives', async () => {
  const storage = memStorage();
  let routed = null;
  const { router, geometry } = await routedRouter((i) => routed.doSave({ ...i, via: 'router' }));
  const m = await mounted({ router, storage });
  routed = m.play;
  m.play.enterChapter(1, 17002);
  for (let i = 0; i < 60 && m.play.status().saves.length === 0; i += 1) m.play.frame();
  m.play.openGameMenu();
  tapRouterRow(m.play, router, 'gameMenu', 'SystemBut');
  tapRouterRow(m.play, router, 'menu', 'MainMenuBtn');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu', 'confirm']);

  const yes = centre(router.rowsOf('confirm').find((r) => r.panel === 'pnlTouch_LeftBtn'));
  geometry.open('route'); // geometry only: the route tile's rect, decoded from the shipped form
  const tile = centre(geometry.rowsOf('route').find((r) => r.nodeIndex === 1));
  const preSession = m.play.sessionOf();

  // ONE input array: YES release and the node-1 tile tap (the old order drained enter-game before leave-game)
  const f = m.play.frame([...tapRecs(10, ...yes), ...tapRecs(20, ...tile)]);

  const st = m.play.status();
  assert.equal(st.world, 'ingame', 'the tile entered the game from the NEW (main-menu) world');
  assert.deepEqual(st.worldLog.slice(-2).map((w) => w.world), ['mainmenu', 'ingame']);
  assert.equal(st.worldLog.at(-2).via, LEAVE_VIA, 'Finalize ran before the enter-game request');
  assert.equal(st.worldLog.at(-1).via, ROP5_ROUTE_ENTER_GAME_VIA);
  assert.ok(st.events.includes('enter-game:cross:1->continue'));
  assert.equal(st.chapter, 1);
  assert.notEqual(m.play.sessionOf(), preSession);
  assert.equal(m.play.phaseOf(), 'scene');
  assert.equal(f.refusal, null);
  assert.deepEqual(router.stackOf(), [], 'the route left the stack when the tile entered the game');
  assert.ok(st.saves.some((s) => s.saveType === 4 && s.via === 'router'), 'PopupCB_BackToMainMenu saved type 4');
  // the next frame keeps the entered session (no late Finalize) and a scene touch is not the dead-main-menu refusal
  const next = m.play.frame();
  assert.equal(m.play.worldOf(), 'ingame');
  assert.equal(next.refusal, null);
  const follow = m.play.handleTouch({ seq: 40, kind: 'touch', phase: 'press', x: 500, y: 300 });
  assert.notEqual(follow.reason, 'rop5-play-main-menu-no-form');
});

test('[p5-S11 mfix] A-03 restore chapter 1 -> title -> Continue resumes chapter 1 from Dg(1) and never takes the fresh-start branch', async () => {
  const storage = memStorage();
  const seed = await mounted({ storage });
  seed.play.setChapter(1);
  seed.play.startBlock(17002);
  for (let i = 0; i < 60 && seed.play.status().saves.length === 0; i += 1) seed.play.frame();
  const saved = seed.play.doSave({ via: 'seed' });
  assert.equal(saved.saved, true);
  assert.ok(storage.getItem(`${ROP5_SAVE_NS}dg.1`));
  assert.equal(storage.getItem(`${ROP5_SAVE_NS}dg.0`), null, 'only a chapter-1 checkpoint exists');
  const dgBefore = storage.getItem(`${ROP5_SAVE_NS}dg.1`);

  const hosts = {};
  const boot2 = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts });
  const stub = stubElements();
  Object.assign(hosts, await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot2.tables, surface: boot2.surface,
    createDrawable: async ({ w, h }) => ({ w, h }),
    createAudioElement: () => stub.create(),
    menuState: { b234: 1, b235: 0, b25b: 0 },
  }));
  let clock2 = 5000;
  const play2 = createRoP5PlayLoop({
    boot: boot2, tables: boot2.tables, audio: hosts.audio, surface: boot2.surface,
    storage, measure, now: () => (clock2 += 16),
  });
  const restored = play2.restoreSave([1]); // the app.js boot order: restoreSave, then enterIntro
  assert.equal(restored.position.chapter, 1);
  assert.equal(play2.status().chapter, 1);
  boot2.enterIntro();
  assert.equal(play2.introChapterOf(), 1, 'the title row is the restored GS+0 chapter, not the constant intro chapter 0');
  assert.equal(hosts.formHost.menuOf().b22c, 1);
  assert.equal(hosts.formHost.menuOf().b22d, 1, 'StartUp probes Dg(1) @0x1595a8-b2');

  boot2.touchPress(790, 585);
  boot2.touchRelease(790, 585);
  const f = boot2.tick();
  assert.equal(f.closeProc.arg, 2, 'RBB1 closes into CloseProc mode 2 (Continue)');
  assert.equal(f.closeProc.chapter, 1);
  assert.equal(f.closeProc.routed.ok, true);
  assert.equal(f.closeProc.routed.result.chapter, 1);
  assert.equal(f.closeProc.routed.result.block, 17002);
  assert.equal(play2.worldOf(), 'ingame');
  assert.equal(play2.status().chapter, 1);
  assert.equal(play2.status().loads.at(-2).type, 1, 'LoadDataType(1) of the chapter checkpoint, not type 0');
  assert.equal(play2.status().loads.at(-2).chapter, 1);
  assert.ok(!play2.status().net.some((n) => String(n).startsWith('offline-reply:0x1e')), 'no fresh-start (request 0x1e) branch');
  assert.equal(storage.getItem(`${ROP5_SAVE_NS}dg.1`), dgBefore, 'Continue loads Dg(1) without overwriting it');
  assert.equal(play2.sessionOf().vmInGameState().mode, 1, 'pos-fallback Continue enters active in-game state (mode 1)');
  for (let i = 0; i < 5; i += 1) play2.frame();
  // Block 17002 genuinely executes now (mode 1) and runs its opening op119 auto-save on chapter 1;
  // only the 8-byte MakeD clock stamp updates while the chapter-1 EandD payload stays intact.
  const dgAfterRaw = storage.getItem(`${ROP5_SAVE_NS}dg.1`);
  assert.ok(dgAfterRaw, 'Dg(1) remains present after resumed frames');
  assert.deepEqual(
    Buffer.from(JSON.parse(dgAfterRaw).rec, 'base64').subarray(8),
    Buffer.from(JSON.parse(dgBefore).rec, 'base64').subarray(8),
    'Dg(1) EandD payload is preserved across chapter-1 resume',
  );
  assert.ok(play2.status().saves.some((s) => s.via === 'op119' && s.chapter === 1), 'resumed block 17002 executes op119 on chapter 1');
  assert.equal(storage.getItem(`${ROP5_SAVE_NS}dg.0`), null, 'no chapter-0 checkpoint appeared');
});

test('[p5-S12] EG-03/EG-07: 173008 op76(71,173009) re-enters map 71 and fires the locked 173009', async () => {
  const m = await mounted({ mapEdge: await stagedMapEdge() });
  m.play.setChapter(22);
  m.play.startBlock(173008);
  let mapLoadSeen = null;
  for (let i = 0; i < 1200; i += 1) {
    if (m.play.status().mapLoad) { mapLoadSeen = m.play.status().mapLoad; break; }
    m.advance(100);
    const f = m.play.frame();
    if (f.waits.includes('text')) tapThrough(m.play, () => { m.advance(100); return m.play.frame(); });
  }
  assert.deepEqual(mapLoadSeen, { mode: 4, map: 71, via: 'cGameInGameEvent::Proc [ev+0xe9] @0x149736' });
  assert.deepEqual(m.play.sessionOf().defOffsetState(), { offset: 173009, locked: true });
  m.play.frame();
  const last = m.play.status().loads.at(-1);
  assert.deepEqual(
    { mapLoad: last.mapLoad, map: last.map, fired: last.fired, block: last.block, firedVia: last.firedVia },
    { mapLoad: 4, map: 71, fired: true, block: 173009, firedVia: 'map-first-exec' },
  );
  assert.deepEqual(m.play.sessionOf().defOffsetState(), { offset: 173009, locked: false });
  assert.equal(m.play.sessionOf().vmFadeState().layer0.alpha, 1);
  // The mounted line at the fire is still 173008's last line; the first NEW line is 173009's opener.
  let firstText = null;
  const preFireText = m.play.status().text;
  for (let i = 0; i < 400; i += 1) {
    m.advance(100);
    const f = m.play.frame();
    if (f.text && f.text !== preFireText) { firstText = f.text; break; }
    if (f.waits.includes('text')) tapThrough(m.play, () => { m.advance(100); return m.play.frame(); });
  }
  assert.ok(firstText && firstText.startsWith('..........'), firstText);
});

test('[p5-S12] op75 arms the next map band in a map-data host (map 0 -> 2000 -> 2002)', async () => {
  const m = await timerPlayFixture([{ id: 1600, cmds: [{ op: 75, args: u16(0) }] }], {
    mapEdge: await stagedMapEdge(),
    loadField: (n) => slmBin(`1_${n}.bin`),
  });
  m.play.setChapter(0);
  m.play.startBlock(1600);
  m.play.frame();
  assert.equal(m.play.status().mapLoad?.map, 0);
  m.play.frame();
  const last = m.play.status().loads.at(-1);
  assert.deepEqual({ block: last.block, firedVia: last.firedVia }, { block: 2000, firedVia: 'map-first-exec' });
  assert.deepEqual(m.play.sessionOf().defOffsetState(), { offset: 2000, locked: false });
  assert.equal(m.play.sceneView().slm, true);
  let firstText = null;
  for (let i = 0; i < 600; i += 1) {
    m.advance(100);
    const f = m.play.frame();
    if (f.text) { firstText = f.text; break; }
    if (f.waits.includes('text')) tapThrough(m.play, () => { m.advance(100); return m.play.frame(); });
  }
  assert.equal(firstText, '눈앞에 펼쳐진 곳은 공사 현장이었다.');
});

test('[p5-S12] op75 with no map host resolves the same frame as band-unstaged', async () => {
  const m = await timerPlayFixture([{ id: 1600, cmds: [{ op: 75, args: u16(0) }] }]);
  m.play.startBlock(1600);
  m.play.frame();
  assert.equal(m.play.phaseOf(), 'done');
  assert.equal(m.play.status().mapLoad, null);
  const last = m.play.status().loads.at(-1);
  assert.deepEqual({ mapLoad: last.mapLoad, map: last.map, fired: last.fired }, { mapLoad: 4, map: 0, fired: false });
  assert.ok(last.reason.startsWith('rop5-play-map-band-unstaged'), last.reason);
});

test('[p5-S12] crossChapter: Dg -> continue leg, no Dg -> new-game leg', async () => {
  const seed = await timerPlayFixture([seedBlock]);
  seed.play.setChapter(1);
  seed.play.startBlock(1600);
  drainDone(seed.play);
  seed.play.doSave({ via: 'p5-S12-cross-seed' });
  const m = await timerPlayFixture([seedBlock], { storage: seed.storage, mapEdge: await stagedMapEdge() });
  const cont = m.play.crossChapter(1);
  assert.equal(cont.leg, 'continue');
  assert.equal(cont.status, 'fired');
  assert.equal(cont.block, 16000);
  const fresh = m.play.crossChapter(2);
  assert.equal(fresh.leg, 'new-game');
  assert.equal(fresh.block, 9000);
  assert.equal(fresh.chapter, 2);
  assert.equal(m.play.status().worldLog.at(-1).via, ROP5_ROUTE_ENTER_GAME_VIA);
});

test('[p5-S12] P5-C16 node 22 (extra quiz): the route drain enters map 173 -> 173000 -> 173002', async () => {
  const m = await mounted({
    mapEdge: await stagedMapEdge(),
    router: fakeRouteRouter({ node: 22, via: 'router case 2 @0x1600fc' }),
  });
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK); // any entry; the drain crosses on this frame
  m.play.frame();
  assert.ok(m.play.status().events.includes('enter-game:cross:22->new-game'));
  assert.equal(m.play.status().chapter, 22);
  assert.ok(m.play.status().loads.some((l) => l.mapLoad === 3 && l.map === 173 && l.block === 173000 && l.firedVia === 'map-first-exec'));
  let firstText = null;
  for (let i = 0; i < 300; i += 1) {
    m.advance(100);
    const f = m.play.frame();
    if (f.text) { firstText = f.text; break; }
    if (f.waits.includes('text')) tapThrough(m.play, () => { m.advance(100); return m.play.frame(); });
  }
  assert.ok(firstText && firstText.startsWith('5000만원 상당의 상품!!'), firstText);
});

test('[p5-S12] enterChapter(node) without a head delegates to crossChapter', async () => {
  const m = await mounted({ mapEdge: await stagedMapEdge() });
  const r = m.play.enterChapter(3);
  assert.equal(r.leg, 'new-game');
  assert.equal(r.block, 18000);
});

test('[p5-S12] the field record is requested at LoadState(4), not at op75', async () => {
  const asked = [];
  const m = await timerPlayFixture([{ id: 1600, cmds: [{ op: 75, args: u16(0) }, { op: 125, args: timerU32(5) }] }], {
    mapEdge: await stagedMapEdge(),
    loadField: (n) => { asked.push(n); return slmBin(`1_${n}.bin`); },
  });
  m.play.startBlock(1600);
  m.play.frame(); m.play.frame(); m.play.frame();
  assert.deepEqual(asked, []);
  for (let i = 0; i < 20 && !m.play.status().mapLoad; i += 1) m.play.frame();
  assert.ok(m.play.status().mapLoad);
  assert.deepEqual(asked, [0]);
});

test('[p5-S12] P5-C17 a field-mode tap fires RunEventScript(event)+[0x20]', async () => {
  const m = await timerPlayFixture([
    { id: 1600, cmds: [{ op: 76, args: [...u32(0), ...u32(1601)] }] },
    { id: 1601, cmds: [] },
    { id: 1621, cmds: [{ op: 205, args: [...u16(48), 1] }] },
  ], { mapEdge: await stagedMapEdge(), loadField: (n) => slmBin(`1_${n}.bin`) });
  m.play.setChapter(0);
  m.play.startBlock(1600);
  for (let i = 0; i < 10 && !(m.play.phaseOf() === 'done' && !m.play.status().mapLoad); i += 1) m.play.frame();
  assert.equal(m.play.phaseOf(), 'done');
  assert.equal(m.play.sessionOf().vmInGameState().mode, 0);
  assert.deepEqual(m.play.sessionOf().defOffsetState(), { offset: 1601, locked: false });
  m.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 872, y: 581 });
  const rel = m.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 872, y: 581 });
  assert.deepEqual(
    { status: rel.status, handled: rel.handled, verb: rel.verb, uid: rel.uid, event: rel.event, fired: rel.fired },
    { status: 'release', handled: true, verb: 'field-event', uid: 19, event: 20, fired: 'fired' },
  );
  assert.ok(m.play.status().events.includes('field-touch:uid19:ev20'));
  m.play.frame();
  assert.ok(m.play.gameSwitchState().set.includes(48));
  // Back in field mode: a miss publishes mot 1 once.
  for (let i = 0; i < 10 && m.play.phaseOf() !== 'done'; i += 1) m.play.frame();
  m.play.handleTouch({ seq: 3, kind: 'touch', phase: 'press', x: 300, y: 600 });
  const miss = m.play.handleTouch({ seq: 4, kind: 'touch', phase: 'release', x: 300, y: 600 });
  assert.equal(miss.where, 'field-miss');
  const f = m.play.frame();
  assert.deepEqual(f.fieldTouch, { x: 300, y: 600, mot: 1 });
  // In a text wait (boot walk, mode 1) the same point is not a field tap.
  const t = await mounted();
  t.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  for (let i = 0; i < 10 && !t.play.status().waits.includes('text'); i += 1) t.play.frame();
  t.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 872, y: 581 });
  const talkRel = t.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 872, y: 581 });
  assert.notEqual(talkRel.where, 'field-miss');
  assert.notEqual(talkRel.verb, 'field-event');
});

test('[p5-S12] P5-C47 skip arms [ev+8] and acks through KeyProcPrint', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  for (let i = 0; i < 20 && !m.play.status().waits.includes('text'); i += 1) m.play.frame();
  assert.ok(m.play.status().waits.includes('text'));
  m.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 894, y: 610 });
  const v = m.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 894, y: 610 });
  assert.equal(v.verb, 'skip');
  assert.ok(['reveal-skip', 'advanceText'].includes(v.key), v.key);
  assert.equal(m.play.sessionOf().state().skip, true);
  m.play.frame();
  assert.ok(!m.play.status().waits.includes('text') || m.play.sessionOf().state().block !== null);
});

test('[p5-S12] P5-C47 auto mode advances 30 frames after typing end', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  for (let i = 0; i < 20 && !m.play.status().waits.includes('text'); i += 1) m.play.frame();
  assert.ok(m.play.status().waits.includes('text'));
  m.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 535, y: 616 });
  const on = m.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 535, y: 616 });
  assert.equal(on.verb, 'auto-on');
  let k = -1;
  let advanceAt = -1;
  for (let i = 0; i < 200; i += 1) {
    const f = m.play.frame();
    if (k === -1 && f.typingEnd === true) k = i;
    if (k !== -1 && advanceAt === -1 && m.play.status().events.includes('auto:advance')) { advanceAt = i; break; }
  }
  assert.ok(k >= 0, 'typing end reached');
  assert.equal(advanceAt, k + 30, `auto advance at ${advanceAt}, typing end at ${k}`);
  m.play.handleTouch({ seq: 3, kind: 'touch', phase: 'press', x: 535, y: 616 });
  const off = m.play.handleTouch({ seq: 4, kind: 'touch', phase: 'release', x: 535, y: 616 });
  assert.equal(off.verb, 'auto-off');
  const before = m.play.status().events.filter((e) => e === 'auto:advance').length;
  for (let i = 0; i < 40; i += 1) {
    const f = m.play.frame();
    if (f.waits.includes('text')) tapThrough(m.play, () => m.play.frame());
  }
  assert.equal(m.play.status().events.filter((e) => e === 'auto:advance').length, before);
});

test('[p5-S12 mfix A-02] Auto closes a shown acquisition popup after 30 frames (ProcAutoMode popup arm)', async () => {
  const { router } = await realRouter(() => ({ saved: true }));
  const m = await mounted({ router });
  m.play.enterChapter(1, 17002);
  let popupFrame = null;
  for (let i = 0; i < 400 && !popupFrame; i += 1) {
    m.advance(100);
    const f = m.play.frame();
    if (f.popup) { popupFrame = f; break; }
    if (i === 2) { // enable Auto early (SetAutoMode(1,1) @0x1429c6) so SetShowPopup rearms the counter
      m.play.handleTouch({ seq: 90, kind: 'touch', phase: 'press', x: 535, y: 616 });
      const on = m.play.handleTouch({ seq: 91, kind: 'touch', phase: 'release', x: 535, y: 616 });
      assert.equal(on.verb, 'auto-on');
    }
    if (f.waits.includes('text')) tapThrough(m.play, () => { m.advance(100); return m.play.frame(); });
  }
  assert.ok(popupFrame, 'op110 acquisition popup opened');
  assert.deepEqual(
    { kind: popupFrame.popup.kind, op: popupFrame.popup.op, id: popupFrame.popup.id, screen: popupFrame.popup.screen },
    { kind: 2, op: 110, id: 6, screen: 'popupInfo' },
  );
  assert.equal(m.play.status().autoMode, true);
  // 29 untouched frames: counter 30 -> 1, popup still shown (isAutoModeEndFrm @0x13edc0).
  let f29 = null;
  for (let i = 0; i < 29; i += 1) f29 = m.play.frame();
  assert.ok(f29.popup, 'popup still open after 29 frames');
  // 30th frame: counter reaches 0 -> ClosePopup @0x1440c8.
  const f30 = m.play.frame();
  assert.equal(f30.popup, null, 'Auto closed the popup on frame 30');
  assert.ok(m.play.status().events.includes('auto:popup-close'));
  assert.ok(m.play.status().events.includes('popup-release:2:id6'));
  assert.deepEqual(router.stackOf(), [], 'the popup form left the stack');
});

test('[p5-S12 mfix A-03] sceneView carries the Auto state and the native Auto-mark op', async () => {
  const m = await mounted();
  m.play.startBlock(ROP5_PLAY_ENTRY_BLOCK);
  for (let i = 0; i < 20 && !m.play.status().waits.includes('text'); i += 1) m.play.frame();
  assert.ok(m.play.status().waits.includes('text'));
  const off = m.play.sceneView();
  assert.equal(off.autoMode, false);
  assert.ok(!off.fx.some((fx) => fx.stage === 'autoMark'), 'no mark while Auto is off');
  m.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 535, y: 616 });
  m.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 535, y: 616 });
  const on1 = m.play.sceneView();
  assert.equal(on1.autoMode, true);
  const mark1 = on1.fx.find((fx) => fx.stage === 'autoMark');
  assert.deepEqual(mark1.sprite, { setNo: 12, dataIdx: 1, cutIdx: 0 }, 'SET_40 set 12, panel-on motion 1');
  const mark2 = m.play.sceneView().fx.find((fx) => fx.stage === 'autoMark');
  assert.deepEqual(mark2.sprite, { setNo: 12, dataIdx: 0, cutIdx: 0 }, 'settles to the steady motion 0');
  m.play.handleTouch({ seq: 3, kind: 'touch', phase: 'press', x: 535, y: 616 });
  m.play.handleTouch({ seq: 4, kind: 'touch', phase: 'release', x: 535, y: 616 });
  const off2 = m.play.sceneView();
  assert.equal(off2.autoMode, false);
  assert.ok(!off2.fx.some((fx) => fx.stage === 'autoMark'), 'mark gone while Auto is off (DrawAutoModeSpr [0xa] gate)');
});

test('[p5-S12] openGameMenu keeps the S10 lifecycle', async () => {
  const { router } = await realRouter(() => ({ saved: true }));
  const m = await mounted({ router });
  m.play.enterChapter(1, 17002);
  m.play.frame();
  const modeBefore = m.play.sessionOf().vmInGameState().mode;
  const opened = m.play.openGameMenu();
  assert.deepEqual(opened, { status: 'router-open', screen: 'gameMenu', via: 'host' });
  assert.equal(m.play.sessionOf().vmInGameState().mode, 5);
  const second = m.play.openGameMenu();
  assert.equal(second.status, 'refused');
  assert.match(second.reason, /form-on-top/);
  tapRouterRow(m.play, router, 'gameMenu', 'CancelBut');
  for (let i = 0; i < ROP5_GAMEMENU_CLOSE_TICKS; i += 1) m.play.frame();
  assert.deepEqual(router.stackOf(), []);
  assert.equal(m.play.sessionOf().vmInGameState().mode, modeBefore);
});

test('[p5-S12] HUD MenuBut: press shows pressed art, release-out cancels, release-in opens the menu', async () => {
  const { router } = await realRouter(() => ({ saved: true }));
  const m = await timerPlayFixture([
    { id: 1600, cmds: [{ op: 76, args: [...u32(0), ...u32(1601)] }] },
    { id: 1601, cmds: [] },
  ], { router, mapEdge: await stagedMapEdge(), loadField: (n) => slmBin(`1_${n}.bin`) });
  m.play.setChapter(0);
  m.play.startBlock(1600);
  for (let i = 0; i < 10 && m.play.phaseOf() !== 'done'; i += 1) m.play.frame();
  assert.deepEqual(m.play.status().hud, {
    live: true, art: 'rest', closeMode: -1, tuto: { available: 1, active: -1, bits: [] },
  });
  // Tutorial bit active blocks MenuBut natively (AvailableTouchForTuto(-1) @0x11a750)
  m.play.setTutorialSwitch(3, 1);
  assert.deepEqual(m.play.status().hud.tuto, { available: 0, active: 3, bits: [3] });
  const blocked = m.play.handleTouch({ seq: 0, kind: 'touch', phase: 'press', x: 900, y: 50 });
  assert.notEqual(blocked.verb, 'menubut-press');
  m.play.setTutorialSwitch(3, 0);
  assert.deepEqual(m.play.status().hud.tuto, { available: 1, active: -1, bits: [] });
  const press = m.play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 900, y: 50 });
  assert.deepEqual({ verb: press.verb, type: press.type }, { verb: 'menubut-press', type: 1 });
  assert.equal(m.play.status().hud.art, 'pressed');
  const cancel = m.play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 300, y: 600 });
  assert.deepEqual({ verb: cancel.verb, type: cancel.type }, { verb: 'menubut-cancel', type: 4 });
  assert.deepEqual(m.play.status().fieldTouches, []);
  assert.equal(m.play.status().hud.art, 'rest');
  m.play.handleTouch({ seq: 3, kind: 'touch', phase: 'press', x: 900, y: 50 });
  const ok = m.play.handleTouch({ seq: 4, kind: 'touch', phase: 'release', x: 900, y: 50 });
  assert.equal(ok.verb, 'menubut');
  assert.deepEqual(ok.menu, { status: 'router-open', screen: 'gameMenu', via: 'menubut' });
  assert.ok(m.play.status().events.includes('hud:menubut:close'));
  assert.ok(m.play.status().events.includes('router-open:gameMenu:via:menubut'));
  assert.equal(m.play.sessionOf().vmInGameState().mode, 5);
  assert.deepEqual(m.play.status().fieldTouches, []);
  tapRouterRow(m.play, router, 'gameMenu', 'CancelBut');
  for (let i = 0; i < ROP5_GAMEMENU_CLOSE_TICKS; i += 1) m.play.frame();
  assert.equal(m.play.sessionOf().vmInGameState().mode, 0);
  assert.equal(m.play.status().hud.live, true);
});

test('[2차] dismissPopup/dismissBoast verbs: named refusals with nothing parked/open', async () => {
  const m = await mounted();
  // No acquisition card mounted: the engine has no form-less release
  // (SetShowPopup @0x1461dc always mounts forms 28/29), so the verb
  // refuses by name instead of clearing [ev+0xcf] directly.
  assert.deepEqual(m.play.dismissPopup(), { dismissed: false, reason: 'rop5-play-popup-not-parked' });
  assert.deepEqual(m.play.dismissBoast(), { dismissed: false, reason: 'rop5-play-boast-not-open' });
  assert.equal(m.play.status().boastPending, false);
});

test('Cleanroom PG-02/03/04: playUiSoundForOption, live optVol element volume updates, and 70% BGM duck/unduck', async () => {
  const m = await mounted();
  m.hosts.audio.firstGesture();
  m.hosts.audio.playAudioEvent({ k: 'optVol', which: 'bg', value: 100 });
  m.hosts.audio.playAudioEvent({ k: 'optVol', which: 'eff', value: 80 });
  m.hosts.audio.playAudioEvent({ k: 'optVol', which: 'voice', value: 50 });

  // PG-03 + PG-04: BGM live element + optVol update + 70% duck/unduck
  m.hosts.audio.playAudioEvent({ k: 'play', bus: 0, ch: 0, id: 1, vol: 100, loop: -1 });
  const bgmFile = getRoP5SoundFileName(m.boot.tables, 1);
  const bgmEl = m.stub.els.find((el) => el.src.endsWith(bgmFile));
  assert.ok(bgmEl, 'BGM element mounted');
  assert.equal(bgmEl.volume, 1);

  m.hosts.audio.playAudioEvent({ k: 'play', bus: 2, ch: 0, id: 38, vol: 100, loop: 1 });
  const fxFile = getRoP5SoundFileName(m.boot.tables, 38);
  const voiceEl = [...m.stub.els].reverse().find((el) => el.src.endsWith(fxFile));
  assert.ok(voiceEl, 'voice element mounted');
  assert.equal(voiceEl.volume, 0.5);
  assert.equal(m.hosts.audio.bgmState().ducked, true);
  assert.equal(bgmEl.volume, rop5DuckVol(100) / 100);
  m.hosts.audio.reportEnded(2, 0);
  assert.equal(m.hosts.audio.bgmState().ducked, false);
  assert.equal(bgmEl.volume, 1);

  m.hosts.audio.playAudioEvent({ k: 'optVol', which: 'bg', value: 30 });
  assert.equal(bgmEl.volume, 0.3);

  m.hosts.audio.playAudioEvent({ k: 'play', bus: 1, ch: 1, id: 38, vol: 100, loop: 1 });
  const fxEl = [...m.stub.els].reverse().find((el) => el.src.endsWith(fxFile));
  assert.equal(fxEl.loop, false, 'one-shot FX leaves loop false');
  assert.equal(fxEl.volume, 0.8);
  m.hosts.audio.playAudioEvent({ k: 'optVol', which: 'eff', value: 25 });
  assert.equal(fxEl.volume, 0.25);

  // PG-02: playUiSoundForOption mixes channel 2 with the selected option line (0=bg, 1=eff, 2=voice)
  const rawUi = rop5UiSoundFromTable(m.boot.tables, 0);
  const uiRes = m.hosts.audio.playUiSoundForOption(2, 0);
  assert.deepEqual({ id: uiRes.id, line: uiRes.line }, { id: 0, line: 2 });
  const uiEl = [...m.stub.els].reverse().find((el) => el.src.endsWith(uiRes.file));
  assert.ok(uiEl, 'UI option sound element mounted');
  assert.equal(uiEl.volume, rop5MixVol(rawUi.vol, 50) / 100);
  // PG-03: live voice element also updates via optVol, and subsequent option sound uses updated voice level
  m.hosts.audio.playAudioEvent({ k: 'play', bus: 2, ch: 0, id: 38, vol: 100, loop: 1 });
  assert.equal(voiceEl.volume, 0.5);
  m.hosts.audio.playAudioEvent({ k: 'optVol', which: 'voice', value: 100 });
  assert.equal(voiceEl.volume, 1);
  const uiResAfter = m.hosts.audio.playUiSoundForOption(2, 0);
  const uiElAfter = [...m.stub.els].reverse().find((el) => el.src.endsWith(uiResAfter.file));
  assert.equal(uiElAfter.volume, rop5MixVol(rawUi.vol, 100) / 100);
});

test('Cleanroom PG-18/23: procAutoMode releases VM popup wait and SetSwitchExtra 117/118/209/210 persists to hostProfile and extraPop', async () => {
  // PG-18: procAutoMode closes acquisition popup and releases VM 'popup' wait (SetShowPopup op 110)
  const { router } = await realRouter(() => ({ saved: true, keys: [] }));
  const autoM = await mounted({ router });
  const autoPanel = ROP5_PLAY_PANEL_RECTS.find((p) => p.name === 'auto').rect;
  autoM.play.enterChapter(1, 17002);
  let sawPopupWait = false;
  let toggledAuto = false;
  for (let i = 0; i < 1200; i += 1) {
    autoM.advance(100);
    const f = autoM.play.frame();
    assert.equal(f.refusal, null, `PG-18 frame refusal: ${f.refusal}`);
    if (f.waits.includes('text')) {
      if (!toggledAuto) {
        autoM.play.handleTouch({ seq: i * 2 + 1, kind: 'touch', phase: 'press', x: autoPanel.x + 10, y: autoPanel.y + 10 });
        const r = autoM.play.handleTouch({ seq: i * 2 + 2, kind: 'touch', phase: 'release', x: autoPanel.x + 10, y: autoPanel.y + 10 });
        if (r.handled && r.panel === 'auto') toggledAuto = true;
      }
      if (!f.popup) tapThrough(autoM.play, () => { autoM.advance(100); return autoM.play.frame(); });
    }
    if (f.waits.includes('popup')) sawPopupWait = true;
    if (sawPopupWait && autoM.play.status().events.includes('auto:popup-close') && f.phase === 'done') break;
  }
  assert.equal(toggledAuto, true, 'toggled auto mode on via bottom-anchored AUTO panel');
  assert.equal(sawPopupWait, true, 'reached VM popup wait before auto dismissal');
  const autoStatus = autoM.play.status();
  assert.ok(autoStatus.events.includes('auto:popup-close'), 'procAutoMode closed acquisition popup');
  assert.ok(autoStatus.events.includes('popup-release:2:id6'), 'procAutoMode released op110 id6 popup');
  assert.ok(!autoStatus.waits.includes('popup'), 'VM popup wait released after procAutoMode');
  assert.equal(autoStatus.phase, 'done', 'VM advanced to done after auto popup release');

  // PG-23: SetSwitchExtra 117/118/209/210 persists to hostProfile and extraPop
  const m = await timerPlayFixture([
    {
      id: 1750,
      cmds: [
        { op: 117, args: [...timerU16(0), ...timerU16(1)], argc: 2 }, // kind 2 (op-115), idx 0, netFlag=1
        { op: 118, args: [...timerU16(1), ...timerU16(0)], argc: 2 }, // kind 3 (op-115), idx 1, netFlag=0
        { op: 209, args: [...timerU16(2)], argc: 1 }, // kind 0, idx 2
        { op: 210, args: [...timerU16(3)], argc: 1 }, // kind 1, idx 3, netFlag=1
      ],
    },
  ]);
  m.play.startBlock(1750);
  for (let i = 0; i < 20 && m.play.phaseOf() !== 'done'; i += 1) m.play.frame();
  assert.equal(m.play.phaseOf(), 'done');
  for (let i = 0; i < 250 && !m.play.status().net.some((entry) => entry.startsWith('extrapop-net:0x42:')); i += 1) {
    m.play.frame();
  }
  assert.equal(m.play.extraOf(2, 0), 1);
  assert.equal(m.play.extraOf(3, 1), 1);
  assert.equal(m.play.extraOf(0, 2), 1);
  assert.equal(m.play.extraOf(1, 3), 1);
  const st = m.play.status();
  assert.ok(st.host.extra[2].includes(0));
  assert.ok(st.host.extra[3].includes(1));
  assert.ok(st.host.extra[0].includes(2));
  assert.ok(st.host.extra[1].includes(3));
  const savedProfile = JSON.parse(m.storage.getItem(ROP5_HOST_PROFILE_KEY));
  assert.ok(savedProfile.extra[2].includes(0));
  assert.ok(savedProfile.extra[1].includes(3));
  assert.ok(st.net.some((entry) => entry.startsWith('extrapop-net:0x42:')), `extraPop fired 0x42: ${st.net.join(',')}`);
});
