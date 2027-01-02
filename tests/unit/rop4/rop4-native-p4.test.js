// Consolidated unit suite (12 source files): tests/unit/rop4/rop4-native-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { getSwitchEnd, setSwitchEndOn } from '../../../src/platform/classic/profile.js';
import { getSwitchEvent, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { createRoP4Boot, isTimedWait4 } from '../../../src/packs/rop4/adapters/boot.js';
import { initCameraVar4 } from '../../../src/packs/rop4/domain/camera.js';
import { colAniOf, ncolAniOf } from '../../../src/packs/rop4/domain/map-file.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/domain/opcode.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/domain/patches/policy.js';
import { decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/domain/scenario.js';
import { createRoP4CameraFx, getMenuFlags4, getSwitchKeyword4, ROP4_ENDING_LAYOUT } from '../../../src/packs/rop4/domain/state.js';
import { expired, formatMMSSCC, remainingMs, ROP4_TIMER4, startTimer4, timer4GlyphColumns } from '../../../src/packs/rop4/domain/timer.js';
import { createTitleFlow, enterGameFromSave, evalScene0Entry, ROP4_FRAME_CLASSES, ROP4_GALLERY_CELLS, ROP4_GALLERY_TABS, ROP4_GAMESTART_BUTTONS, ROP4_MENUFRAME_ENTRIES, ROP4_NEWLOAD_SLOTS, ROP4_OPTION_BGM_INDEX, ROP4_OPTION_BYTES, ROP4_OPTION_ROW_COUNT, ROP4_OPTION_ROWS, ROP4_OPTION_SFX_INDEX, ROP4_SYSTEM_MENU, ROP4_VERBS, sanitizeRoP4OptionRow, setRoP4OptionByte, toggleRoP4SoundOption } from '../../../src/packs/rop4/application/title-flow.js';
import { assertRoP4RouteWidths, ROP4_FUNCTION_ROUTES, ROP4_ROOM_EPISODES, ROP4_SHOWTITLE_SEQS, ROP4_WAIT_SLOTS, RoP4GameSession, rop4ShowTitleMotion } from '../../../src/packs/rop4/application/vm.js';
import { ROP4_CURSOR_SLOTS } from '../../../src/packs/rop4/presentation/render/cursor-draw.js';
import { compositeTimerHudPostRender } from '../../../src/packs/rop4/presentation/render/effect-sprites.js';
import { expandStagedChild } from '../../../src/packs/rop4/presentation/render/images.js';
import { createCp949Encoder, createMxFont, synthesizeMxModeGlyph } from '../../../src/packs/rop4/presentation/render/mx-text.js';
import { createObjects4, drawObjects4, makeObjectEnv4 } from '../../../src/packs/rop4/presentation/render/object-runtime.js';
import { SEL_TIMER_STRIP, STIMER_COLON, STIMER_DOT, stimerCells4, stimerExpired4, stimerFields4, stimerRead4, stimerShown4 } from '../../../src/packs/rop4/domain/select-timer.js';
import { paintShowTitleCard565, ROP4_SHOWTITLE_CONTAINER, showTitleCardOps } from '../../../src/packs/rop4/presentation/render/show-title.js';
import { loadRoP4SpriteDef, parseRoP4SpriteDef } from '../../../src/packs/rop4/presentation/render/sprite-def.js';
import { buildRoP4TimerHud, paintRoP4TimerHud, ROP4_TIMER_HUD, timerHudText } from '../../../src/packs/rop4/presentation/render/timer-hud.js';
import { Fb565, prepareImage } from '../../../src/packs/rop4/presentation/render/ui565.js';
import { spDrawEff, spriteResource } from '../../../src/packs/rop4/presentation/render/ui-sprite.js';
import { ROP4_BG_DIMS } from '../../../src/packs/rop4/domain/data/bg-dimensions.js';
import { EventMgrUi } from '../../../src/packs/rop4/presentation/ui/event-manager.js';
import { BaseFrame, createFrameHost } from '../../../src/packs/rop4/presentation/ui/frame-controller.js';
import { corpusOps } from '../../../tools/rop-audit/rop4-vm-cases.mjs';
import { makeBattle } from '../../helpers/rop4-battle-env.js';
import { bootHost, settle, waitFor } from '../../helpers/rop4-host-stub.js';
import { idleSlotSeed } from '../../helpers/rop4-idle-seed.js';
import { nodeAssets } from '../../helpers/rop4-ui-assets.js';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

// --- tests/rop4-room-objects-oneshot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-room-objects-oneshot", async () => {
/** RoP4 room objects: play-once (stop = 0) latch of Objects::DrawObject @0xbbb34.
 *  kind 1 (colAni, arm @0xbbd68) holds the last frame (stop = -1, frame = max);
 *  kind 2 (ncolAni, arm @0xbbc18) latches stop = -1 only and keeps looping.
 *  Pinned from the original ARM DrawObjects under Unicorn (scene 1, colAni[4], ncolAni[0]).
 */


const A4 = path.join(fileURLToPath(new URL('../', __TESTS_URL)), 'public', 'assets4');
const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
// native [stop, frame] per DrawObjects call (tools/rop-audit World, scene 1)
const NAT_COL4 = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5]];
const NAT_NC0 = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [-1, 6], [-1, 1], [-1, 2], [-1, 3], [-1, 4], [-1, 5], [-1, 6], [-1, 1], [-1, 2]];

function run(colAniGate) {
  const scenario = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));
  const maps = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
  const mapByFile = new Map(maps.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));
  const rec = scenario.scenes[1];
  const mapFile = mapByFile.get(rec.header.mapFile);
  const [bw, bh] = ROP4_BG_DIMS.get(rec.header.bg & 0xff);
  const fx = createRoP4CameraFx();
  initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: bw, imgH: bh });
  const loadDef = (id) => {
    for (const d of ['defs', path.join('rest', 'defs')]) {
      const f = path.join(A4, d, `df${id}_0.json`);
      if (fs.existsSync(f)) return parseRoP4SpriteDef(new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(f, 'utf8')).payloadB64, 'base64')));
    }
    return null;
  };
  const rt = createObjects4({
    colAni: colAniOf(mapFile), ncolAni: ncolAniOf(mapFile), counts: [6, 2, 12, 1, 1],
    bits: { showCol: () => 1, motCol: () => 0, showNc: () => 1, motNc: () => 0 },
  });
  rt.col[4].stop = 0; rt.col[4].frame = 0;
  rt.ncol[0].stop = 0; rt.ncol[0].frame = 0;
  const fb = new Fb565(400, 240, new Uint16Array(400 * 240));
  const env = makeObjectEnv4({
    fb, cvar: { colAni: colAniGate, par: 1, flags: 0 },
    defOf: (k, i) => loadDef((k === 1 ? 938 : 1361) + i),
    docOf: (n) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `${n}.json`), 'utf8')),
    imageCache: new Map(),
  });
  const col = []; const nc = [];
  for (let f = 0; f < 14; f += 1) {
    env.gfx.reset();
    drawObjects4(rt, fx, { offX: fx.viewX - fx.curX, offY: fx.viewY - fx.curY, right: fx.curX + fx.viewW, bottom: fx.curY + fx.viewH, kindArg: -1, alpha: 0xff }, env);
    col.push([s8(rt.col[4].stop), rt.col[4].frame & 0xff]);
    nc.push([s8(rt.ncol[0].stop), rt.ncol[0].frame & 0xff]);
  }
  return { col, nc };
}

test('rop4 room objects: play-once colAni holds its last frame, ncolAni keeps looping (native pin)', () => {
  const r = run(1);
  assert.deepEqual(r.col, NAT_COL4);
  assert.deepEqual(r.nc, NAT_NC0);
});

test('rop4 room objects: the [g+0x18] gate applies to ncolAni only', () => {
  const r = run(0);
  assert.deepEqual(r.col, NAT_COL4, 'colAni ignores the gate');
  assert.deepEqual(r.nc, Array(14).fill([0, 0]), 'ncolAni frozen and undrawn when the gate is 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-secondpass-pins.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-secondpass-pins", async () => {
// Pack-4 second-pass pins (2026-10-22): battle teardown frame attribution,
// MXFont face bake identity, cursor sprite bindings + pixels.
// Every expectation is derived from the shipped ELF words or from re-running
// the guest code (tools/rop-audit/rop4-font-cpu.py), never from port output.

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const w32 = (a) => ELF.readUInt32LE(a); // .text file offset == vaddr
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const A4 = path.join(ROOT, 'public', 'assets4');

/* ---- (c) battle per-state teardown frames: state 4 = 5, state 5 = 10 ---- */

test('battle frames: ELF words arm state4 with timer 5 and state5 with timer 10', () => {
  // BattleEnd @0x898ac (skip byte [0x7c5] == 0 arm): mov r2,#5 -> [0x31b]; strb 4 -> [0x320]
  assert.equal(w32(0x898f0), 0xe3a02005, 'BattleEnd: mov r2,#5');
  assert.equal(w32(0x898f8), 0xe5c0231b, 'BattleEnd: strb r2,[r0,#0x31b] (timer = 5)');
  assert.equal(w32(0x898fc), 0xe5c03320, 'BattleEnd: strb r3,[r0,#0x320] (state = 4)');
  // DrawBattle @0x89604: decrement body @0x89648, state jump table @0x8967c;
  // state-4 entry @0x89694 -> @0x89788: mov r3,#0xa -> [0x31b]; mov r3,#5 -> [0x320].
  // (The "5" at @0x897a8 is the NEXT STATE, not a frame count — the old H4 cite
  // "@0x89788 -> 5" read it backwards, and @0x89738 is the state-5 release tail.)
  assert.equal(w32(0x8967c), 0x908ff103, 'DrawBattle: addls pc,pc,r3,lsl #2');
  assert.equal(w32(0x89694), 0xea00003b, 'DrawBattle: jt[4] -> @0x89788');
  assert.equal(w32(0x89698), 0xea000026, 'DrawBattle: jt[5] -> @0x89738 (release tail)');
  assert.equal(w32(0x897a0), 0xe3a0300a, 'DrawBattle @0x89788: mov r3,#0xa');
  assert.equal(w32(0x897a4), 0xe5c4331b, 'DrawBattle @0x89788: strb r3,[r4,#0x31b] (timer = 10)');
  assert.equal(w32(0x897a8), 0xe3a03005, 'DrawBattle @0x89788: mov r3,#5 (next state)');
  assert.equal(w32(0x897ac), 0xe5c43320, 'DrawBattle @0x89788: strb r3,[r4,#0x320] (state = 5)');
  // The intro arm @0x8969c likewise arms state 1 with 10 (not a teardown state).
  assert.equal(w32(0x8969c), 0xe3a0300a, 'DrawBattle state0 expiry: mov r3,#0xa');
  assert.equal(w32(0x896a0), 0xe5c4331b, 'DrawBattle state0 expiry: timer = 10');
});

test('battle frames: port walks state4 in 5 draws then state5 in 10 draws to release', () => {
  const log = [];
  const t = makeBattle(log);
  t.view.w16(6, 400); t.view.w16(8, 240);
  const m = t.b.m;
  m.w16(0x32a, 0xffff); // not talk state: DrawBattleFace returns before its own timer cell
  m.w8(0x320, 4); // busy = teardown slide
  m.w8(0x31b, 5); // timer as armed by BattleEnd
  m.w8(0x321, 7); // result
  for (let i = 0; i < 4; i += 1) t.b.drawBattle();
  assert.equal(m.u8(0x320), 4, 'still state 4 after 4 draws');
  assert.equal(m.u8(0x31b), 1);
  t.b.drawBattle();
  assert.equal(m.u8(0x320), 5, 'state 5 on the 5th draw');
  assert.equal(m.u8(0x31b), 10, 'state 5 armed with 10');
  for (let i = 0; i < 9; i += 1) t.b.drawBattle();
  assert.equal(m.u8(0x320), 5, 'still state 5 after 9 more draws');
  assert.equal(m.u8(0x31b), 1);
  t.b.drawBattle();
  assert.equal(m.s8(0x320), -1, 'released on the 10th state-5 draw');
  assert.ok(log.some((e) => e[0] === 'Mdel'), 'SetMapDelete ran');
  assert.ok(log.some((e) => e[0] === 'E' && e[1] === 'cde' && e[3] === 7), 'CheckAndDoEvent(-1, result)');
});

test('battle frames: BattleEnd arms timer 5 only when the skip byte is 0', () => {
  const t1 = makeBattle([]);
  t1.b.m.w8(0x31b, 9);
  t1.b.battleEnd(3); // [0x7c5] == 0
  assert.equal(t1.b.m.u8(0x31b), 5, 'timer cell holds the armed 5 (ReleaseBattle does not clear it)');
  assert.equal(t1.b.m.s8(0x320), -1, 'native BattleEnd releases immediately after arming');
  const t2 = makeBattle([]);
  t2.b.m.w8(0x7c5, 1); // skip
  t2.b.m.w8(0x31b, 9);
  t2.b.battleEnd(3);
  assert.equal(t2.b.m.u8(0x31b), 9, 'skip arm (@0x898c8 bne) never writes the timer');
});

/* ---- (b) MXFont face: guest-baked atlas identity ---- */

test('mxfont face: font-mx.json is the guest MX_fntDrawString bake of this ELF', () => {
  // Reproduced independently on 2026-10-22: running
  // `tools/rop-audit/rop4-font-cpu.py <tmp>` (guest MX_fntOpen @0x428ec /
  // MX_fntDrawString @0x449dc under Unicorn over df1683/df1684/df1685) yields
  // a parsed-identical document; this pin keeps the shipped atlas honest.
  const raw = fs.readFileSync(path.join(A4, 'font-mx.json'));
  assert.equal(sha256(raw), 'bac48091971487974f9fb62655f9b110d0b6cb539081cc482f6e0ff28c075613');
  const j = JSON.parse(raw.toString('utf8'));
  assert.equal(j.source.binSha256, sha256(ELF), 'bake source is the shipped guest ELF');
  assert.deepEqual(j.source.records, ['df1683_0', 'df1684_0', 'df1685_0']);
  assert.deepEqual(Object.fromEntries(Object.entries(j.modes).map(([k, v]) => [k, Object.keys(v).length])),
    { 0: 3567, 1: 1313, 3: 1313 });
  assert.deepEqual(j.modes['0']['41'], [0, 0, 7, 9, '1020a1444f914182', '0000000000000000'], "glyph 'A' bitmap");
  assert.equal(j.advance['41'], 7, "advance of 'A' from MX_fntDrawString return");
  assert.equal(j.height, 11);
});

test('mxfont synthesis: mode-1/3 glyphs synthesized from mode 0 are bit-exact (1313/1313) and cover the 11 UI syllables missing from the bake', () => {
  const j = JSON.parse(fs.readFileSync(path.join(A4, 'font-mx.json'), 'utf8'));
  const parse = (raw) => ({
    dx: raw[0], dy: raw[1], w: raw[2], h: raw[3],
    fore: Uint8Array.from(Buffer.from(raw[4] ?? '', 'hex')), bold: Uint8Array.from(Buffer.from(raw[5] ?? '', 'hex')),
  });
  for (const mode of [1, 3]) {
    const keys = Object.keys(j.modes[String(mode)]);
    assert.equal(keys.length, 1313, `mode ${mode} baked-entry count`);
    for (const key of keys) {
      const synth = synthesizeMxModeGlyph(mode, parse(j.modes['0'][key]));
      const baked = parse(j.modes[String(mode)][key]);
      assert.deepEqual(
        [synth.dx, synth.dy, synth.w, synth.h, [...synth.fore], [...synth.bold]],
        [baked.dx, baked.dy, baked.w, baked.h, [...baked.fore], [...baked.bold]],
        `mode ${mode} glyph ${key} synthesis parity`,
      );
    }
  }
  // The 11 syllables the bake missed in modes 1/3 (갱 깁 륨 및 봇 웁 웨 켭 킵 킷 홍):
  // present in mode 0, absent in modes 1/3 — createMxFont must synthesize non-empty glyphs.
  const font = createMxFont(j);
  const hasBit = (bytes) => [...bytes].some((b) => b !== 0);
  for (const code of [0xb0bb, 0xb1e9, 0xb7fd, 0xb9d7, 0xbabf, 0xbff3, 0xbffe, 0xc4d5, 0xc5b5, 0xc5b6, 0xc8ab]) {
    const hex = code.toString(16);
    assert.ok(j.modes['0'][hex] && !j.modes['1'][hex] && !j.modes['3'][hex], `${hex} is a bake gap in modes 1/3 only`);
    const g1 = font.glyph(1, code);
    const g3 = font.glyph(3, code);
    assert.ok(g1 && g1.w > 0 && hasBit(g1.fore), `${hex} synthesized mode-1 fore is non-empty`);
    assert.ok(g3 && g3.w > 0 && hasBit(g3.fore) && hasBit(g3.bold), `${hex} synthesized mode-3 fore+bold are non-empty`);
  }
});

/* ---- (b) cursor art: LoadRes bindings + decoded pixels ---- */

test('cursor art: Cursor::LoadRes @0x60508 binds def 1879-1881 over img 1876-1878', () => {
  assert.equal(w32(0x6051c), 0xe3a04e75, 'mov r4,#0x750 (1872 base)');
  assert.equal(w32(0x60528), 0xe2842007, 'slot0 def = 1872+7 = 1879');
  assert.equal(w32(0x60530), 0xe2843004, 'slot0 img = 1872+4 = 1876');
  assert.equal(w32(0x60534), 0xeb01aad6, 'bl SP_LoadSpriteRes @0xcb094');
  assert.equal(w32(0x60540), 0xe2842008, 'slot1 def = 1880');
  assert.equal(w32(0x60544), 0xe2843005, 'slot1 img = 1877');
  assert.equal(w32(0x60558), 0xe2842009, 'slot2 def = 1881');
  assert.equal(w32(0x6054c), 0xe2843006, 'slot2 img = 1878');
  assert.deepEqual(ROP4_CURSOR_SLOTS.map((s) => [s.def, s.img]), [[1879, 1876], [1880, 1877], [1881, 1878]]);
});

test('cursor art: the three staged defs decode and paint real pixels', () => {
  const wantPx = [127, 133, 573]; // action 0 frame 0 at (200,120) on a zero surface
  for (const [i, s] of ROP4_CURSOR_SLOTS.entries()) {
    const raw = new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(path.join(A4, 'defs', `df${s.def}_0.json`), 'utf8')).payloadB64, 'base64'));
    const def = parseRoP4SpriteDef(raw);
    const spr = spriteResource(def, s.img);
    const px = new Uint16Array(400 * 240);
    const fb = new Fb565(400, 240, px);
    const oenv = makeObjectEnv4({
      fb, defOf: () => null, imageCache: new Map(),
      docOf: (n) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `${n}.json`), 'utf8')),
    });
    const fr = { value: 0 };
    spDrawEff(oenv.gfx, def, (child, sub) => oenv.images.handle(spr.containers[child], sub), 0, 0, fr, 200, 120, -1, -1, false);
    const n = px.reduce((a, v) => a + (v !== 0 ? 1 : 0), 0);
    assert.equal(n, wantPx[i], `slot ${i} def${s.def}/img${s.img} action0 pixels`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-select-timer-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-select-timer-host", async () => {
/** Pack-4 timed choice on the live app host (startRoP4 on the DOM stub; P4-C14, P4-C31).
 *
 *  The original's choice-box clock (EventMgr STimer; DrawSTimer @0x85a3c) is armed by SetSelect and paused at once (STimerPause(1)
 *  @0x875d4 / @0x876fc); only a highlighted bar starts it (DrawSelect @0x85f9c-@0x85fb4 -> STimerPause(0) @0x86104). A box nobody
 *  touched never runs out and never answers. Once a bar is highlighted the clock runs; when it reaches the limit while the box waits
 *  (state 1) DrawSTimer answers the bar highlighted then (@0x85b10-@0x85b28 -> SetSelectOkKey @0x85f10), like an OK release; moving
 *  the highlight does not restart it; ops 104 / 105 run the same clock without drawing it. The cursor can never go back to -1
 *  (Menu::SetCurSel @0xab6fc accepts every bar a release can name), so the original has no expiry with nothing highlighted. Nothing
 *  else paints a select clock (DrawSTimer's only caller is DrawSelect, bl @0x85fc0). Frame-exact against the original run under
 *  unicorn: tests/rop4-select-timer.test.js.
 *
 *  Crafted ops (operand order of GetFuncByteToken @0x874a4): op107 [timer 1 s, stimMode 1, question 1, options 2 / 3, group base 8],
 *  op105 [timer 1 s / 5 s, options 2 / 3, group base 8]; bar k latches switch (8 << 2) + k. The box runs on the page's clock (real
 *  time here), so the waits are wall-clock.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */


const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();
const host = () => env.host();

const LIMIT_MS = 1000;
const OP107 = '6b010101020308';
const OP105 = '6901020308';
const GROUP = 8;
const STRINGS = {
  count: 4,
  entries: [{ id: 1, text: 'Q', hex: '51' }, { id: 2, text: 'A', hex: '41' }, { id: 3, text: 'B', hex: '42' }, { id: 4, text: 'L', hex: '4c' }],
};
const craft = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex }] }, conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: STRINGS,
});
/** A crafted room whose entry chunk runs at once (no publish edge: the event frame is not asked for). */
function park(id, hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(id, craft(id, hex));
  s.loadMap(id);
}
const results = (mark) => boot().session.effects.slice(mark).filter((e) => e?.type === 'selectResult').map((e) => [e.index, e.switchIndex]);
const box = () => host().surfaces().select;
const centre = (r) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
/** One finger: press, one native frame, release, one native frame. */
async function tap(x, y) {
  canvas.firePointer('pointerdown', x, y);
  host().surfaceTick(1);
  await settle(20);
  canvas.firePointer('pointerup', x, y);
  host().surfaceTick(1);
  await settle(20);
}
/** Mount the parked choice's box (its publish edge) and let it open (state 0 -> 1 by its own animation). */
async function opened(op) {
  host().syncSurfaces();
  await waitFor(() => canvas.dataset.rop4Event === `select:${op}`, `the op${op} box mounted`, 5000);
  await waitFor(() => { host().surfaceTick(1); return box()?.state === 1; }, 'the box opened', 5000);
  return box();
}
/** Native frames about every 25 ms of wall clock until `pred` (returns the ms it took) or `ms` passed (returns null). */
async function pumpUntil(pred, ms) {
  const t0 = Date.now();
  for (;;) {
    host().surfaceTick(1);
    if (pred()) return Date.now() - t0;
    if (Date.now() - t0 > ms) return null;
    await settle(25);
  }
}
/** The closing animation released the script, the event frame closed and the resume tail published the crafted room. */
async function ended(scene) {
  await waitFor(() => { host().surfaceTick(1); return boot().session.wait !== 'select'; }, 'the closing animation released the script', 5000);
  await waitFor(() => canvas.dataset.rop4Event === undefined && canvas.dataset.rop4Scene === String(scene), 'the script ended and its tail published', 5000);
}

test('Continue lands at room idle with no event frame up', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  assert.equal(canvas.dataset.rop4Event, undefined);
  assert.equal(host().surfaces().select, null);
});

test('P4-C31: no countdown is painted while a timed choice waits without its box (the box is the only painter, bl @0x85fc0)', async () => {
  park(146, '6905020308'); // op105, 5 s: natively never a visible clock (variant 0)
  assert.equal(boot().session.wait, 'select');
  for (let i = 0; i < 3; i += 1) host().surfaceTick(1);
  canvas.firePointer('pointerdown', 200, 150);
  host().surfaceTick(1);
  canvas.firePointer('pointerup', 200, 150);
  await settle(40);
  assert.equal(canvas.dataset.rop4SelectTimer, undefined, 'no page-side countdown (the base painted a seconds digit here)');
  const b = await opened(105);
  assert.equal(canvas.dataset.rop4SelectTimer, undefined);
  assert.deepEqual(b.timer, { limit: 5000, acc: 0, paused: 1, variant: 0 }, 'the box: 5 s, paused, never drawn (104 / 105)');
  const mark = boot().session.effects.length;
  const p = centre(b.bars[0]);
  await tap(p.x, p.y);
  await tap(p.x, p.y);
  assert.deepEqual(results(mark), [[0, GROUP << 2]], 'answered by touch: highlight, then the highlighted bar');
  await ended(146);
});

test('an untouched timed box never starts its clock: past the limit it still waits with the cursor at -1 (STimerPause(1) @0x875d4)', async () => {
  park(147, OP107);
  const b = await opened(107);
  assert.deepEqual([b.cur, b.timer], [-1, { limit: LIMIT_MS, acc: 0, paused: 1, variant: 1 }], 'armed paused, run time 0');
  const mark = boot().session.effects.length;
  const t = await pumpUntil(() => boot().session.wait !== 'select', LIMIT_MS + 1200);
  assert.equal(t, null, 'never released');
  assert.deepEqual(results(mark), [], 'no answer');
  assert.deepEqual([box().state, box().cur, box().timer.paused, box().timer.acc], [1, -1, 1, 0], 'still waiting, the clock never ran');
});

test('the first highlight starts the clock; when it runs out the highlighted bar is answered (DrawSTimer @0x85f10)', async () => {
  const mark = boot().session.effects.length;
  const p = centre(box().bars[1]); // the box of the previous test
  await tap(p.x, p.y);
  assert.deepEqual([box().state, box().cur, box().timer.paused], [1, 1, 0], 'bar 1 highlighted, the clock runs (STimerPause(0) @0x86104)');
  assert.deepEqual(results(mark), [], 'a highlight never answers');
  const t = await pumpUntil(() => results(mark).length > 0, LIMIT_MS + 2000);
  assert.ok(t !== null && t >= LIMIT_MS - 100 && t <= LIMIT_MS + 1000, `answered when the clock ran out (${t} ms after the highlight)`);
  assert.deepEqual(results(mark), [[1, (GROUP << 2) + 1]], 'switch (8 << 2) + 1');
  await ended(147);
});

test('moving the highlight keeps the clock: the bar highlighted when it runs out is answered, a limit after the FIRST highlight', async () => {
  park(148, OP107);
  const b = await opened(107);
  const mark = boot().session.effects.length;
  const p1 = centre(b.bars[1]);
  await tap(p1.x, p1.y);
  const t0 = Date.now();
  await pumpUntil(() => false, LIMIT_MS / 2);
  const p0 = centre(b.bars[0]);
  await tap(p0.x, p0.y);
  assert.deepEqual([box().cur, box().timer.paused, results(mark)], [0, 0, []], 'bar 0 highlighted, the clock still running, no answer');
  await pumpUntil(() => results(mark).length > 0, LIMIT_MS + 2000);
  const t = Date.now() - t0;
  assert.ok(t >= LIMIT_MS - 100 && t < LIMIT_MS + 400, `answered a limit after the first highlight, not after the move (${t} ms)`);
  assert.deepEqual(results(mark), [[0, GROUP << 2]], 'switch (8 << 2) + 0');
  await ended(148);
});

test('op105 (quarrel page) runs the same clock without drawing it and answers the highlighted bar', async () => {
  park(149, OP105);
  const b = await opened(105);
  assert.deepEqual(b.timer, { limit: LIMIT_MS, acc: 0, paused: 1, variant: 0 });
  const mark = boot().session.effects.length;
  const p = centre(b.bars[0]);
  await tap(p.x, p.y);
  const t = await pumpUntil(() => results(mark).length > 0, LIMIT_MS + 2000);
  assert.ok(t !== null && t >= LIMIT_MS - 100 && t <= LIMIT_MS + 1000, `answered when the clock ran out (${t} ms)`);
  assert.deepEqual(results(mark), [[0, GROUP << 2]]);
  await ended(149);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-select-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-select-timer", async () => {
/** RoP4 select countdown and its expiry: EventMgr::DrawSTimer @0x85a3c (the clock model src/render/rop4/select-timer.js) inside
 *  the choice box (src/game/rop4/select4.js on the event frame), checked against the shipped game run under unicorn.
 *
 *  Expected values: libroomofprey4.arm32 booted to the first room's free roam (tools/rop-audit/rop4_game_oracle.py),
 *  EventMgr::onFunction(op, token) with a hand-fed operand token (the harness of tools/rop-audit/rop4-select-cpu.py), frames stepped
 *  with GameImpl::update + SDKCanvas::paint at 33 ms, pointer events between frames; per frame the df2120 DrawImageClip cells, the
 *  EvtPopup / STimer cells and the calls of SetSelectOkKey / SetSelectSwitch / STimerPause / CloseEvtPopup (P4-B-S07 design, §1.4):
 *   U1 op107 [10, 1, 3, 4, 5, 8] untouched: state 1 from f8, cursor -1, paused, run time 0 through f419 (13.8 s); no answer; every
 *      state-1 frame draws 00:10.00 at x 152 161 170 177 186 195 202 211, y 19.
 *   U2 op105 [10, 4, 5, 8] untouched (quarrel page): state 1 from f5, the same, and no cell ever.
 *   U3 op107, bar 1 at f14 / f15 (187, 99): the clock starts in f15; 00:09.96 at f16 ... 00:00.00 at f318; in f319 SetSelectOkKey
 *      answers bar 1 (switch 33, KeyPressedInTextBox); CloseEvtPopup at f331.
 *   U4 op105, bar 0 at f14 / f15 (177, 188): no cell ever; switch 32 in f319; CloseEvtPopup at f331.
 *   U5 op107, bar 1 at f14 / f15, (5, 5) at f20 / f21 (nothing), bar 0 at f26 / f27 (SE 0x66a, no STimerPause): switch 32 in f319
 *      (the f15 clock), state 3 at f328, CloseEvtPopup at f331.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const word = (a) => BIN.readUInt32LE(a) >>> 0;
const hex = (n) => `0x${n.toString(16)}`;
function branchTarget(at) {
  const w = word(at);
  assert.ok([0x0a, 0x0b].includes((w >>> 24) & 0xf), `@${hex(at)} is not a B / BL`);
  let imm = (w & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

test('native words: the clock is armed paused, started by the first highlight, drawn and expired only by DrawSTimer', () => {
  const pins = [
    [0x8049c, 0xe3a01000, 'STimerOn: mov r1,#0 (STimerPause(0) inside)'],
    [0x875cc, 0xe3a01001, 'SetSelect 104 / 105: mov r1,#1'],
    [0x875e0, 0xe584373c, 'SetSelect 104 / 105: str r3(0),[r4,#0x73c]'],
    [0x876f8, 0xe3a01001, 'SetSelect 106 / 107: mov r1,#1'],
    [0x87704, 0xe584a73c, 'SetSelect 106 / 107: str sl(0),[r4,#0x73c]'],
    [0x85f90, 0xe1d031f8, 'DrawSelect: ldrsh r3,[r0,#0x18] (seconds)'],
    [0x85f98, 0xda000009, 'DrawSelect: ble (untimed: no DrawSTimer)'],
    [0x85fa4, 0xe3700801, 'DrawSelect: cmn r0,#0x10000 (cursor -1?)'],
    [0x85fa8, 0x0a000002, 'DrawSelect: beq (cursor -1: the clock is left as it is)'],
    [0x85fac, 0xe5d53740, 'DrawSelect: ldrb r3,[r5,#0x740] (paused?)'],
    [0x85fb4, 0x1a000050, 'DrawSelect: bne @0x860fc (paused: start it)'],
    [0x86100, 0xe3a01000, 'DrawSelect: mov r1,#0'],
    [0x85a54, 0xe5d43740, 'DrawSTimer: ldrb r3,[r4,#0x740] (paused: elapsed = run time)'],
    [0x85a78, 0xe1560003, 'DrawSTimer: cmp r6,r3 (elapsed vs limit)'],
    [0x85a84, 0x21a07009, 'DrawSTimer: movhs r7,sb (run out: the fields read 0)'],
    [0x85b04, 0xe2411001, 'DrawSTimer: sub r1,r1,#1 (state - 1)'],
    [0x85b08, 0xe3510001, 'DrawSTimer: cmp r1,#1'],
    [0x85b0c, 0x9a000017, 'DrawSTimer: bls @0x85b70 (state 1 / 2: draw)'],
    [0x85b70, 0xe5d41741, 'DrawSTimer: ldrb r1,[r4,#0x741] (variant)'],
    [0x85b78, 0x0affffe4, 'DrawSTimer: beq @0x85b10 (no variant: no cells)'],
    [0x85b90, 0xe242201c, 'DrawSTimer: sub r2,r2,#0x1c (anchor x)'],
    [0x85b94, 0xe08220c0, 'DrawSTimer: add r2,r2,r0,asr #1 (+ d6 >> 1)'],
    [0x85b98, 0xe28aa013, 'DrawSTimer: add sl,sl,#0x13 (anchor y)'],
    [0x85cd0, 0xe3a0c00a, "DrawSTimer: mov ip,#0xa (the ':' column)"],
    [0x85df0, 0xe3a0c00b, "DrawSTimer: mov ip,#0xb (the '.' column)"],
    [0x85d2c, 0xe2877007, 'DrawSTimer: add r7,r7,#7 (after the colon)'],
    [0x85e58, 0xe2877007, 'DrawSTimer: add r7,r7,#7 (after the dot)'],
    [0x85b10, 0xe1560003, 'DrawSTimer: cmp r6,r3 (run out?)'],
    [0x85b14, 0x3a000004, 'DrawSTimer: blo (not yet)'],
    [0x85b24, 0xe3530001, 'DrawSTimer: cmp r3,#1 (EvtPopup state 1)'],
    [0x85b28, 0x0a0000f7, 'DrawSTimer: beq @0x85f0c (answer)'],
    [0x865ec, 0xe3700801, 'onReleasedComponent: cmn r0,#0x10000 (cursor still -1 after SetCurSel?)'],
    [0x865f0, 0x0a00004f, 'onReleasedComponent: beq @0x86734 (only then a paused clock resumes)'],
    [0x86744, 0xe3a01000, 'onReleasedComponent: mov r1,#0'],
    [0xab6fc, 0xe1d030f2, 'Menu::SetCurSel: ldrsh r3,[r0,#2] (max)'],
    [0xab700, 0xe1530001, 'Menu::SetCurSel: cmp r3,r1'],
    [0xab704, 0xd3a00000, 'Menu::SetCurSel: movle r0,#0 (refused only when max <= v)'],
    [0xab70c, 0xe1c010b0, 'Menu::SetCurSel: strh r1,[r0] (the cursor)'],
    [0x8044c, 0xe3a01001, 'GotoCharacterMenu: mov r1,#1 (the info button pauses the clock)'],
  ];
  for (const [a, w, why] of pins) assert.equal(word(a), w, `${why} @${hex(a)}`);
  const calls = [
    [0x804b0, 0x803d4, 'STimerOn -> STimerPause'],
    [0x875c8, 0x80488, 'SetSelect 104 / 105 -> STimerOn'],
    [0x875d4, 0x803d4, 'SetSelect 104 / 105 -> STimerPause(1)'],
    [0x876f0, 0x80488, 'SetSelect 106 / 107 -> STimerOn'],
    [0x876fc, 0x803d4, 'SetSelect 106 / 107 -> STimerPause(1)'],
    [0x85f9c, 0xab740, 'DrawSelect -> Menu::GetCurSel'],
    [0x86104, 0x803d4, 'DrawSelect -> STimerPause(0)'],
    [0x85fc0, 0x85a3c, 'DrawSelect -> DrawSTimer (its only caller)'],
    [0x85f10, 0x85990, 'DrawSTimer -> SetSelectOkKey (the expiry answer)'],
    [0x865dc, 0xab6fc, 'onReleasedComponent -> Menu::SetCurSel'],
    [0x86748, 0x803d4, 'onReleasedComponent -> STimerPause(0)'],
    [0x80450, 0x803d4, 'GotoCharacterMenu -> STimerPause(1)'],
    ...[0x85c64, 0x85ccc, 0x85d18, 0x85d88, 0x85dec, 0x85e3c, 0x85ea0, 0x85f00].map((a, i) => [a, 0x9adb4, `DrawSTimer cell ${i} -> DrawImageClip`]),
  ];
  for (const [a, to, why] of calls) assert.equal(branchTarget(a), to, `${why} @${hex(a)}`);
});

test('the clock model against the unicorn readouts: frozen while paused, MM:SS.CC while running, the gates', () => {
  const VIEW = { s2: 0, s4: 0, s6: 360 }; // Scene::InitVar of the oracle's room: S+6 = W - 40 = 360
  const paused = stimerRead4({ limit: 10000, base: 1234, acc: 0, paused: 1 }, 999999);
  assert.deepEqual(paused, { elapsed: 0, remain: 10000 }, 'paused: the full limit, whatever the clock says');
  assert.deepEqual(stimerCells4(stimerFields4(paused, 10000), VIEW).map((c) => [c.col, c.x, c.y]),
    [[0, 152, 19], [0, 161, 19], [STIMER_COLON, 170, 19], [1, 177, 19], [0, 186, 19], [STIMER_DOT, 195, 19], [0, 202, 19], [0, 211, 19]],
    'U1: 00:10.00 at the anchor (360 >> 1) - 0x1c = 152, y 0x13, +0 +9 +18 +25 +34 +43 +50 +59');
  const cols = (run) => stimerCells4(stimerFields4(stimerRead4({ limit: 10000, base: 5000, acc: 0, paused: 0 }, 5000 + run), 10000), VIEW).map((c) => c.col);
  const frames = [ // U3: ms since the highlight frame f15 -> the native cells of f16, f46, f47, f100, f200, f300, f316, f317, f318, f319
    [33, [0, 0, 10, 0, 9, 11, 9, 6]], [1023, [0, 0, 10, 0, 8, 11, 9, 7]], [1056, [0, 0, 10, 0, 8, 11, 9, 4]],
    [2805, [0, 0, 10, 0, 7, 11, 1, 9]], [6105, [0, 0, 10, 0, 3, 11, 8, 9]], [9405, [0, 0, 10, 0, 0, 11, 5, 9]],
    [9933, [0, 0, 10, 0, 0, 11, 0, 6]], [9966, [0, 0, 10, 0, 0, 11, 0, 3]], [9999, [0, 0, 10, 0, 0, 11, 0, 0]],
    [10032, [0, 0, 10, 0, 0, 11, 0, 0]],
  ];
  for (const [run, want] of frames) assert.deepEqual(cols(run), want, `${run} ms after the highlight`);
  assert.equal(stimerCells4({ mm: 0, ss: 0, cs: 0 }, { s2: 0, s4: 0, s6: 280 })[0].x, 112, 'the anchor follows the live view width (S+6)');
  assert.deepEqual([SEL_TIMER_STRIP.w / SEL_TIMER_STRIP.cols, SEL_TIMER_STRIP.h], [9, 14], 'df2120: 12 cells of 9 x 14');
  assert.deepEqual([0, 1, 2, 3].map((st) => stimerShown4(st, 1)), [false, true, true, false], 'drawn in state 1 / 2 only');
  assert.equal(stimerShown4(1, 0), false, 'no variant byte (104 / 105): never drawn');
  const run = (ms) => stimerRead4({ limit: 10000, base: 0, acc: 0, paused: 0 }, ms);
  assert.equal(stimerExpired4(run(9999), 10000, 1), false, 'f318: not yet');
  assert.equal(stimerExpired4(run(10032), 10000, 1), true, 'f319: answered');
  assert.equal(stimerExpired4(run(10032), 10000, 2), false, 'already answered (state 2)');
  assert.equal(stimerExpired4(stimerRead4({ limit: 10000, base: 0, acc: 0, paused: 1 }, 1e9), 10000, 1), false, 'paused: never');
});

// ---- the box on the frame host (the GameFrame state-2 stand-in of tests/rop4-parity-select.test.js)
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'scenario.json'), 'utf8'));
const STRINGS = new Map(SCEN.scenes.find((sc) => sc.id === 163).strings.entries.map((e) => {
  const b = Uint8Array.from(Buffer.from(e.hex, 'hex'));
  const z = b.indexOf(0);
  return [e.id, z < 0 ? b : b.subarray(0, z)];
}));
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };

class BoxFrame extends BaseFrame {
  constructor(host, id) {
    super(host, id);
    this.log = [];
    this.em = new EventMgrUi({
      frame: this, view: VIEW, now: () => host.now(), getString: (sid) => STRINGS.get(sid),
      sinks: {
        se: (sid) => this.log.push(['se', sid]),
        switchWrite: (idx, val) => this.log.push(['switch', idx, val]),
        questionKey: () => this.log.push(['qkey']),
        closed: () => this.log.push(['close']),
      },
    });
  }

  onReleasedComponent(i, j) { this.em.onReleasedComponent(i, j); }
  uiOnSpriteEndFrame(i, a) { this.em.uiOnSpriteEndFrame(i, a); }
  keyReleased(code) { if (!this.em.keyReleased(code)) super.keyReleased(code); }
  preRender(g) { this.em.preRender(g); }
  postRender(g) { this.em.postRender(g); this.em.drawDefSingle(g); }
}

/** Open op with its operand bytes, inject [frame, kind, x, y] pointer events before each frame, step `frames` frames (33 ms each). */
function play(op, bytes, events, frames) {
  const assets = nodeAssets();
  const host = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, factories: { 2: (h, id) => new BoxFrame(h, id) } });
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  const frame = host.frame;
  const S = frame.em.openSelect(op, bytes);
  frame.log.length = 0;
  const out = [];
  for (let f = 0; f < frames; f += 1) {
    for (const [at, kind, x, y] of events) if (at === f) host.pointer(kind, x, y);
    const ops = host.step();
    out.push({
      f, state: S.state, cur: S.cur, paused: S.paused, acc: S.acc >>> 0,
      cells: ops.filter((o) => o.op === 'region' && o.rec === 'df2120_0').map((o) => [o.sx / 9, o.x, o.y]),
      log: frame.log.splice(0),
    });
    if (S.state === -1) break;
  }
  return out;
}
const OP107 = [0x6b, [10, 1, 3, 4, 5, 8]];
const OP105 = [0x69, [10, 4, 5, 8]];
const FROZEN = [[0, 152, 19], [0, 161, 19], [10, 170, 19], [1, 177, 19], [0, 186, 19], [11, 195, 19], [0, 202, 19], [0, 211, 19]];
const switches = (run) => run.flatMap((r) => r.log.filter((l) => l[0] === 'switch').map((l) => [r.f, l[1]]));
const firstAt = (run, tag) => run.find((r) => r.log.some((l) => l[0] === tag))?.f ?? null;

test('U1: an untouched op107 box never runs out: 00:10.00 frozen, cursor -1, paused, no answer through f419', () => {
  const run = play(...OP107, [], 420);
  assert.equal(run.length, 420);
  assert.equal(run.findIndex((r) => r.state === 1), 8, 'state 1 (waiting) from f8');
  assert.ok(run.slice(0, 8).every((r) => r.cells.length === 0), 'no cells while the box opens (state 0)');
  for (const r of run.slice(8)) assert.deepEqual(r.cells, FROZEN, `f${r.f}: 00:10.00, frozen`);
  assert.deepEqual(switches(run), [], 'no SetSelectOkKey, no switch');
  assert.deepEqual([run[419].state, run[419].cur, run[419].paused, run[419].acc], [1, -1, 1, 0]);
});

test('U2: an untouched op105 box (quarrel page) never runs out and never draws its clock', () => {
  const run = play(...OP105, [], 420);
  assert.equal(run.findIndex((r) => r.state === 1), 5, 'state 1 from f5');
  assert.ok(run.every((r) => r.cells.length === 0), 'variant 0: no cell (@0x85b70-@0x85b78)');
  assert.deepEqual(switches(run), []);
  assert.deepEqual([run[419].state, run[419].cur, run[419].paused, run[419].acc], [1, -1, 1, 0]);
});

test('U3: the first highlight starts the clock; at the limit DrawSTimer answers the highlighted bar', () => {
  const run = play(...OP107, [[14, 'press', 187, 99], [15, 'release', 187, 99]], 420);
  assert.deepEqual(run[15].log, [['se', 0x66a]], 'f15: the release highlights bar 1 (SE 0x66a)');
  assert.deepEqual([run[15].cur, run[15].paused], [1, 0], 'f15: DrawSelect started the clock (STimerPause(0) @0x86104)');
  const at = (f) => run[f].cells.map((c) => c[0]);
  assert.deepEqual(at(15), [0, 0, 10, 1, 0, 11, 0, 0]);
  assert.deepEqual(at(16), [0, 0, 10, 0, 9, 11, 9, 6]);
  assert.deepEqual(at(46), [0, 0, 10, 0, 8, 11, 9, 7]);
  assert.deepEqual(at(100), [0, 0, 10, 0, 7, 11, 1, 9]);
  assert.deepEqual(at(318), [0, 0, 10, 0, 0, 11, 0, 0]);
  assert.deepEqual(switches(run), [[319, 33]], 'f319: switch (8 << 2) + 1');
  assert.deepEqual(run[319].log, [['switch', 33, 1], ['qkey']], 'SetSelectOkKey, then KeyPressedInTextBox (op107)');
  assert.equal(run[319].state, 2);
  assert.equal(firstAt(run, 'close'), 331, 'CloseEvtPopup at f331');
});

test('U5: moving the highlight keeps the running clock; the bar highlighted at the limit is answered', () => {
  const run = play(...OP107, [[14, 'press', 187, 99], [15, 'release', 187, 99], [20, 'press', 5, 5], [21, 'release', 5, 5],
    [26, 'press', 184, 67], [27, 'release', 184, 67]], 420);
  assert.deepEqual([run[21].cur, run[21].log], [1, []], 'a release outside the bars changes nothing');
  assert.deepEqual([run[27].cur, run[27].paused, run[27].log], [0, 0, [['se', 0x66a]]], 'f27: bar 0 highlighted, the clock runs on');
  assert.ok(run.slice(15).every((r) => r.cur !== -1), 'the cursor never returns to -1');
  assert.deepEqual(switches(run), [[319, 32]], 'f319 (the f15 clock): switch (8 << 2) + 0');
  assert.equal(run.findIndex((r) => r.state === 3), 328, 'closing from f328');
  assert.equal(firstAt(run, 'close'), 331);
});

test('U4: op105 runs the same clock invisibly and answers the highlighted bar at the limit', () => {
  const run = play(...OP105, [[14, 'press', 177, 188], [15, 'release', 177, 188]], 420);
  assert.deepEqual([run[15].cur, run[15].paused], [0, 0], 'f15: bar 0 highlighted, the clock started');
  assert.ok(run.every((r) => r.cells.length === 0), 'no cell ever');
  assert.deepEqual(switches(run), [[319, 32]], 'f319: switch (8 << 2) + 0');
  assert.equal(firstAt(run, 'close'), 331);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-showtitle-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-showtitle-paint", async () => {
/** [P4-C27] op81's title card on the page (B-S10 design): the leaf calls of render/rop4/showtitle.js against the original's draw list,
 *  their 565 paint, and the boot drains that park the card as a frame-clock wait.
 *
 *  Native (B-S10 design, section 1): DrawShowTitle @0x8290c draws `SP_DrawSprite_Res(+0x190, action, 0, &frame, viewX, viewY + viewH, 0x12, -1, -1)`
 *  @0x82990 and, on the action motion + 1, `SetColor(0xdcd3b5)` + `DrawText(viewX + 13, viewY + viewH - 20, room name)` @0x82a84-@0x82ac0.
 *  Expected values: the original under unicorn (B-S10 Appendix B), scene 163's free-roam room (view: viewX 18, viewY 0, viewH 240):
 *  scenario A (`51 1003`, room 69, motion 0x16) frames f0 / f1 / f4 / f5 / f6 / f15 / f16 / f18, scenario F (room 2, motion 13) f4 / f6;
 *  the opening's own op81 (scene 163 F28, f364..f382) for the drain walk.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const fetchPub = async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', p), 'utf8'));
const children = JSON.parse(fs.readFileSync(path.join(A4, 'images', 'df1500_0.json'), 'utf8')).children;
const content = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8'));
const font = createMxFont(JSON.parse(fs.readFileSync(path.join(A4, 'font-mx.json'), 'utf8')));
const encode = createCp949Encoder(font);
const VIEW = { x: 18, y: 0, h: 240 };

const R = (op, child, w, h, t, x, y, alpha, mode) => ({ op, rec: 'df1500_0', child, sx: 0, sy: 0, w, h, t, x, y, anchor: 18, alpha, mode });
const BAND = (a) => [R('region', 1, 202, 115, 0, 119, 183, a, 3), R('region', 0, 227, 1, 0, 131, 214, a, 4), R('rot', 0, 227, 1, 2, 24, 187, a, 4)];
// [entry, action, frame, the original's leaf records (anchor 18 = 0x12), its text (x, y, hex, the end arg) or null]
const GUEST = [
  [69, 0, 0, [R('region', 1, 202, 115, 0, 94, 208, 70, 3), R('region', 0, 227, 1, 0, -18, 214, 100, 4), R('rot', 0, 227, 1, 2, 24, 281, 100, 4)], null],
  [69, 0, 1, [R('region', 1, 202, 115, 0, 119, 183, 110, 3), R('region', 0, 227, 1, 0, 0, 214, 150, 4), R('rot', 0, 227, 1, 2, 24, 249, 150, 4)], null],
  [69, 22, 0, [...BAND(255), R('region', 10, 21, 21, 0, 47, 199, 80, 4)], null],
  [69, 22, 1, [...BAND(255), R('region', 10, 21, 21, 0, 45, 199, 180, 4)], null],
  [69, 23, 0, [...BAND(255), R('region', 10, 21, 21, 0, 44, 199, 255, 4)], [31, 220, 'bab4bdc7', 4]],
  [69, 23, 9, [...BAND(255), R('region', 10, 21, 21, 0, 44, 199, 255, 4)], [31, 220, 'bab4bdc7', 4]],
  [69, 24, 0, [R('region', 1, 202, 115, 0, 119, 183, 200, 3), R('region', 0, 227, 1, 0, 93, 214, 200, 4), R('rot', 0, 227, 1, 2, 24, 203, 200, 4),
    R('region', 10, 21, 21, 0, 42, 199, 200, 4)], null],
  [69, 24, 2, [R('region', 1, 202, 115, 0, 100, 204, 80, 3), R('region', 0, 227, 1, 0, -6, 214, 80, 4), R('rot', 0, 227, 1, 2, 24, 263, 80, 4),
    R('region', 10, 21, 21, 0, 33, 199, 80, 4)], null],
  [2, 13, 0, [...BAND(255), R('region', 2, 17, 24, 0, 41, 198, 80, 4), R('region', 7, 11, 19, 0, 55, 200, 80, 4)], null],
  [2, 14, 0, [...BAND(255), R('region', 2, 17, 24, 0, 39, 198, 255, 4), R('region', 7, 11, 19, 0, 53, 200, 255, 4)],
    [31, 220, 'bcf6b0e6c0e7b9e8c1f631', 11]],
];

async function cardDef() {
  return (await loadRoP4SpriteDef(fetchPub, 'df1536_0')).def;
}

test('[P4-C27] the card\'s leaf calls equal the original\'s draw list (spDrawEff over df1536_0 / df1500_0, the name on m + 1)', async () => {
  const def = await cardDef();
  for (const [entry, action, frame, parts, text] of GUEST) {
    const name = text === null ? null : encode(content.rooms[entry].name);
    const ops = showTitleCardOps({ def, children, action, frame, view: VIEW, name });
    assert.deepEqual(ops.filter((o) => o.op !== 'text'), parts, `room ${entry} action ${action} frame ${frame}`);
    const t = ops.filter((o) => o.op === 'text');
    if (text === null) {
      assert.deepEqual(t, []);
    } else {
      assert.equal(t.length, 1);
      // the args the original passed: [start 0, count 0, end = size, mode 0, fcolor 0xdcd3b5, bcolor (EFont state, never inked by a
      // mode-0 DrawText), sb 0, fp 0, b3 0]
      assert.deepEqual([t[0].x, t[0].y, t[0].w, t[0].hex], [text[0], text[1], 1000, text[2]]);
      assert.deepEqual([...t[0].args.slice(0, 5), ...t[0].args.slice(6)], [0, 0, text[3], 0, 0xdcd3b5, 0, 0, 0]);
    }
  }
});

test('[P4-C27] the card paints its parts and the name on a 565 surface; a scaled-rotate leaf is refused', async () => {
  const def = await cardDef();
  const imageOf = (sub) => prepareImage(children[sub]);
  const fb = new Fb565(400, 240);
  const ops = showTitleCardOps({ def, children, action: 23, frame: 0, view: VIEW, name: encode(content.rooms[69].name) });
  const done = paintShowTitleCard565(fb, ops, { imageOf, font });
  assert.equal(done.parts, 4);
  assert.ok(done.glyphs > 0, 'the room name drew');
  assert.ok(fb.data.some((v) => v !== 0), 'pixels were written');
  assert.deepEqual([fb.alpha, fb.blendMode], [0xff, 0], 'the leaf state is restored');
  assert.throws(() => paintShowTitleCard565(new Fb565(400, 240), [{ ...ops[0], op: 'rot2', pctW: 50, pctH: 50 }], { imageOf, font }), /rot2/);
  assert.throws(() => paintShowTitleCard565(new Fb565(400, 240), [ops[4]], { imageOf, font: null }), /MX font/);
  assert.equal(ROP4_SHOWTITLE_CONTAINER, 'df1500_0');
});

test('[P4-C27] op81\'s card is a frame-clock wait', () => {
  assert.equal(isTimedWait4('showTitle'), true);
  for (const w of ['yield', 'delay', 'tone', 'screen', 'cutin', 'camera', 'cursor']) assert.equal(isTimedWait4(w), true, w);
  for (const w of [null, 'dialogue', 'select', 'route', 'gameover', 'minigame']) assert.equal(isTimedWait4(w), false, String(w));
});

test('[P4-C27] EG-001: the opening parks its F28 card for the native-period pump, draws the original\'s 19 frames, then idles', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  let run = await boot.drainOpening({ holdTimed: true }); // the lines / boxes are eaten (scripted), the frame-clock waits park
  let ticks = 0;
  while (boot.session.wait !== 'showTitle') {
    assert.equal(run.wall, null, 'no wall on the way');
    assert.notEqual(run.idle, true, 'the opening reached idle without parking op81\'s card');
    boot.session.tick();
    run = boot.runToIdle({ holdTimed: true });
    ticks += 1;
    assert.ok(ticks < 5000, 'the opening walk ends');
  }
  assert.equal(boot.session.mapId, 163);
  const parked = boot.runToIdle({ holdTimed: true });
  assert.deepEqual([parked.parked, parked.timed, parked.steps], ['showTitle', true, 0], 'a live drain parks the card, never answers it');
  // f364: the tick that ran op112 and op81 drew the card's first frame; f365..f382 the 18 others; f383 releases and F28 ends
  const draws = [[boot.session.showTitleDraw4.action, boot.session.showTitleDraw4.frame]];
  for (let f = 1; f < 19; f += 1) {
    boot.session.tick();
    assert.equal(boot.session.wait, 'showTitle', `f${364 + f}`);
    draws.push([boot.session.showTitleDraw4.action, boot.session.showTitleDraw4.frame]);
  }
  assert.deepEqual(draws, [
    [0, 0], [0, 1], [0, 2], [0, 3], [22, 0], [22, 1],
    [23, 0], [23, 1], [23, 2], [23, 3], [23, 4], [23, 5], [23, 6], [23, 7], [23, 8], [23, 9],
    [24, 0], [24, 1], [24, 2],
  ]);
  boot.session.tick();
  assert.equal(boot.session.wait, null, 'f383: the release ends F28');
  assert.equal(boot.session.showTitleDraw4, null);
  assert.equal(boot.runToIdle({ holdTimed: true }).idle, true, 'the room is idle');
});

test('[P4-C27] a scripted drain ticks the card through (its 19 Draws) instead of answering it', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  const draw = boot.session.drawShowTitle4.bind(boot.session);
  let draws = 0;
  boot.session.drawShowTitle4 = () => {
    const d = draw();
    if (d !== null) draws += 1;
    return d;
  };
  const run = await boot.drainOpening();
  assert.equal(draws, 19, 'the drain ran the card\'s 19 Draws (no advanceShowTitle shortcut)');
  assert.equal(run.idle, true);
  assert.equal(run.wall, null);
  const card = boot.session.effects.filter((e) => e?.type === 'showTitle');
  assert.deepEqual(card.map((e) => [e.mapId, e.entry, e.motion]), [[163, 69, 0x16]]);
  assert.equal(boot.session.game.showTitleBusy4, 0xff);
});

test('[U-B08-2] drainScene forwards holdTimed: the ending replay parks its first frame-clock wait for the live pump', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  const held = boot.drainScene(23, { holdDialogue: true, holdSelect: true, holdTimed: true });
  assert.deepEqual([held.idle, held.parked, held.wait, held.steps], [false, 'delay', 'delay', 0], 'the replay\'s first op16 parks for the pump');
  assert.equal(isTimedWait4(held.parked), true);
  const eaten = (await createRoP4Boot({ fetchJson })).drainScene(23, { holdDialogue: true, holdSelect: true });
  assert.deepEqual([eaten.wait, eaten.held], ['dialogue', true], 'without holdTimed the same replay eats its delays up to the first line');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-showtitle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-showtitle", async () => {
/** GAME-PACK 4 (RoP4) op81 (showtitle) + op6 (zoom-out) reversal pins.
 *
 * Native ground (all `libroomofprey4.arm32`, re-derived via r4dis this session):
 * - op81: case `@0x8b314` (width 0 — no token read in the 14 B extent):
 *   `StopSkip @0x7e72c`, then `LoadShowTitle @0x81058` (arms `[evmgr+#0x18c] := 0`
 *   via `ChangeStateShowTitle @0x7e854`, motion `GetShowTitleMotionEs @0x7e7fc`
 *   over the live 12-stride node table into `+0x18e`), yields the cleared skip
 *   flag. `TickMovie` case 81 `@0x86fb4` holds while `+0x18c != 0xff` — a
 *   DIFFERENT park from op97's `+0x764`. Releasers: `FreeShowTitle @0x80a28`
 *   (Draw completion `@0x82a6c/@0x82a78`) and MovieSkip case 81 `@0x86a0c`.
 *   Verdict: STATE the VM must bank (`+0x18c`, reader `@0x86fb4`).
 * - op6: case `@0x8b5ac` (width 1, s8 via `ldrsb [evmgr+#0xd6] @0x8b5c0`):
 *   `Camera::SetZoomOut @0xa7434` on `[global+#0x98]`, yields the skip flag.
 *   `TickMovie` case 6 `@0x87194` polls render-side `IsEffOn @0xa79c4`
 *   (same arm as ops 0/2/4/5/8): DISCLOSED COLLAPSE like ops 0-5/89/91.
 *   Verdict: EFFECT, no VM cell (reader reads camera-object state only).
 * - op81 takes NO operand (434/434 sites bare `0x51`): its input is the
 *   scene-header byte-5 node id (`[_cGVar+4]`, writer `@0xab48c`) — an in-range
 *   node value proves nothing about op81, there is no operand position for it.
 * - op6 operand is s8: full corpus 515 sites {0:1, 1:126, 2:1, 5:387};
 *   reachable 208 sites / 201 chunks {0:1, 1:53, 5:154}. Ids 0/1 take the
 *   `SetRadius @0xa73a8` default arm `@0xa740c` (still consumed): no range halt.
 *
 * GREEN NOW: census pins recomputed live over `rop4-scenario` + `closure.json`
 * against `tests/fixtures/rop4-showtitle/census.json` (operand domains, 131/213
 * + 52/201 unblock with union 183, zero op80/op111 in newly-draining chunks so
 * no new scene or ending becomes reachable).
 * RED BY DESIGN: behavior pins for the §7 VM diff in
 * `.analysis/rop4/spec-scene/showtitle.md` — each currently fails on the
 * fail-closed halt (`unsupported function opcode 81/6` with the case address)
 * and goes green the moment the diff lands. Not weakened to match the halt.
 */


const ROOT = fileURLToPath(new URL('.', __TESTS_URL));
const readJSON = (rel) => JSON.parse(fs.readFileSync(new URL(rel, __TESTS_URL), 'utf8'));
const census = readJSON('./fixtures/rop4-showtitle/census.json');
const scenario = readJSON('./fixtures/rop4-scenario/scenario.json');
const closure = readJSON('./fixtures/rop4-entry-edges/closure.json');

/** Base-51 implemented set (pre-diff; the census is measured against this). */
const BASE_OPS = new Set([
  0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12,
  14, 16, 17, 26, 28, 33, 35, 55, 56, 57, 58, 61, 63,
  66, 67, 69, 71, 72, 73, 74, 75, 76, 77,
  78, 79, 80, 89, 90, 91, 97, 101, 104, 105, 106, 107, 108, 109, 110, 111, 112,
]);

function opsOf(hex) {
  const bytes = Buffer.from(hex, 'hex');
  const out = [];
  let i = 0;
  while (i < bytes.length) {
    const op = bytes[i];
    i += 1;
    out.push({ op, raw: bytes.subarray(i, i + FUNCTION_WIDTHS_ROP4[op]) });
    i += FUNCTION_WIDTHS_ROP4[op];
  }
  return out;
}

const s16le = (raw) => {
  const w = raw[0] | (raw[1] << 8);
  return w > 32767 ? w - 65536 : w;
};

/** Synthetic single-chunk map carrying the scene-header entry cell. */
function synthMap(id, funcHex, entry = 0) {
  return {
    id,
    imageId: 0,
    entry,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/* ------------------------- green: native pins ------------------------- */

test('rop4 showtitle: native case addresses + committed widths', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[81].addr, 0x8b314);
  assert.equal(ROP4_FUNCTION_ROUTES[6].addr, 0x8b5ac);
  assert.equal(FUNCTION_WIDTHS_ROP4[81], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[6], 1);
  assert.deepEqual(census.op81, {
    width: 0, case: '0x8b314', totalSites: 434, allBare: true, reachSites: 213, reachChunks: 213,
  });
});

test('rop4 showtitle: op81 is bare 0x51 at every site (no operand domain exists)', () => {
  let total = 0;
  let bare = 0;
  for (const bank of [...scenario.scenes, ...scenario.systemBanks]) {
    for (const chunk of bank.functions.chunks) {
      for (const { op, raw } of opsOf(chunk.hex)) {
        if (op === 81) {
          total += 1;
          if (raw.length === 0) bare += 1;
        }
      }
    }
  }
  assert.equal(total, 434);
  assert.equal(bare, total);
});

test('rop4 showtitle: op6 s8 domain (full + reachable) matches the fixture', () => {
  const full = {};
  let total = 0;
  for (const bank of [...scenario.scenes, ...scenario.systemBanks]) {
    for (const chunk of bank.functions.chunks) {
      for (const { op, raw } of opsOf(chunk.hex)) {
        if (op === 6) {
          total += 1;
          const s8 = raw[0] > 127 ? raw[0] - 256 : raw[0];
          full[s8] = (full[s8] ?? 0) + 1;
        }
      }
    }
  }
  assert.equal(total, 515);
  assert.deepEqual(full, { 0: 1, 1: 126, 2: 1, 5: 387 });
  const byId = new Map([...scenario.scenes, ...scenario.systemBanks].map((b) => [b.id, b]));
  const reach = new Set([...closure.scenes, ...closure.banks]);
  const rdom = {};
  let rsites = 0;
  const rchunks = new Set();
  for (const bid of reach) {
    const bank = byId.get(bid);
    if (!bank) continue;
    for (const chunk of bank.functions.chunks) {
      const ops = opsOf(chunk.hex);
      if (!ops.some((o) => o.op === 6)) continue;
      rchunks.add(`${bid}:${chunk.id}`);
      for (const { op, raw } of ops) {
        if (op !== 6) continue;
        rsites += 1;
        const s8 = raw[0] > 127 ? raw[0] - 256 : raw[0];
        rdom[s8] = (rdom[s8] ?? 0) + 1;
      }
    }
  }
  assert.equal(rsites, 208);
  assert.deepEqual(rdom, { 0: 1, 1: 53, 5: 154 });
  assert.equal(rchunks.size, 201);
  assert.deepEqual(census.op6.reachDomain, { 0: 1, 1: 53, 5: 154 });
});

test('rop4 showtitle: unblock counts (131/213, 52/201, union 183)', () => {
  const byId = new Map([...scenario.scenes, ...scenario.systemBanks].map((b) => [b.id, b]));
  const reach = new Set([...closure.scenes, ...closure.banks]);
  const neu = new Set([...BASE_OPS, 81, 6]);
  let u81 = 0;
  let u6 = 0;
  let both = 0;
  let bothU = 0;
  for (const bid of reach) {
    const bank = byId.get(bid);
    if (!bank) continue;
    for (const chunk of bank.functions.chunks) {
      const opl = opsOf(chunk.hex).map((o) => o.op);
      const has81 = opl.includes(81);
      const has6 = opl.includes(6);
      if (!has81 && !has6) continue;
      if (has81 && has6) both += 1;
      if (!opl.every((o) => neu.has(o))) continue;
      if (has81) u81 += 1;
      if (has6) u6 += 1;
      if (has81 && has6) bothU += 1;
    }
  }
  assert.equal(u81, 131);
  assert.equal(u6, 52);
  assert.equal(both, 11);
  assert.equal(bothU, 0);
  assert.equal(u81 + u6 - bothU, 183);
  assert.deepEqual(census.unblock, {
    base: 51, with: [81, 6], op81Of213: 131, op6Of201: 52,
    bothChunks: 11, bothUnblocked: 0, union: 183,
    newOp80Hops: [], newOp111Ends: [], newScene: false, newEnding: false,
  });
});

test('rop4 showtitle: no new scene or ending (zero op80/op111 in newly-draining chunks)', () => {
  const byId = new Map([...scenario.scenes, ...scenario.systemBanks].map((b) => [b.id, b]));
  const reach = new Set([...closure.scenes, ...closure.banks]);
  const neu = new Set([...BASE_OPS, 81, 6]);
  const hops = [];
  const ends = [];
  for (const bid of reach) {
    const bank = byId.get(bid);
    if (!bank) continue;
    for (const chunk of bank.functions.chunks) {
      const ops = opsOf(chunk.hex);
      const opl = ops.map((o) => o.op);
      if ((!opl.includes(81) && !opl.includes(6)) || !opl.every((o) => neu.has(o))) continue;
      for (const { op, raw } of ops) {
        if (op === 80) hops.push([bid, chunk.id, s16le(raw)]);
        if (op === 111) ends.push([bid, chunk.id, raw[0]]);
      }
    }
  }
  assert.deepEqual(hops, []);
  assert.deepEqual(ends, []);
});

test('rop4 showtitle: op81 input is header byte 5, not an operand (scene 23 sole -1, max 73)', () => {
  const entries = scenario.scenes.map((s) => s.header.entry);
  assert.equal(Math.min(...entries), -1);
  assert.equal(Math.max(...entries), 73);
  assert.deepEqual(scenario.scenes.filter((s) => s.header.entry < 0).map((s) => s.id), [23]);
  assert.deepEqual(census.entryDomain, {
    note: 'scene-header byte 5 (NOT an op81 operand): scenetables census',
    min: -1, max: 73, soleMinusOne: [23],
  });
});

/* ------------------------- red by design (diff §7) ------------------------- */

test('rop4 showtitle RED: routes 81/6 run (currently fail-closed)', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[81].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[6].route, 'run');
});

test('rop4 showtitle RED: showTitleBusy wait slot +0x18c (reader @0x86fb4)', () => {
  assert.equal(ROP4_WAIT_SLOTS.showTitleBusy, 0x18c);
});

test('rop4 showtitle RED: op81 parks showTitle banking +0x18c := 0', () => {
  const session = freshSession([synthMap(400, '51', 3)]);
  const snap = session.loadMap(400);
  assert.equal(snap.wait, 'showTitle');
  assert.equal(session.game.showTitleBusy4, 0);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'showTitle'),
    {
      type: 'showTitle', mapId: 400, opcode: 81, operands: [],
      entry: 3, motion: 13, via: 'LoadShowTitle', // [P4-C27] room 3 has episode 5: 3 * (5 - 1) + 1
    },
  );
  assert.equal(session.snapshot().queue.length, 1);
  assert.equal(session.tick().wait, 'showTitle');
});

test('rop4 showtitle RED: advanceShowTitle models FreeShowTitle (@0x80a28) and drains', () => {
  const session = freshSession([synthMap(401, '51', 3)]);
  session.loadMap(401);
  const idle = session.advanceShowTitle();
  assert.equal(session.game.showTitleBusy4, 0xff);
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
});

test('rop4 showtitle RED: skipping releases showTitle (MovieSkip case 81 @0x86a0c)', () => {
  const session = freshSession([synthMap(402, '51', 3)]);
  session.loadMap(402);
  session.setSkipEvent(true);
  const snap = session.tick();
  assert.equal(session.game.showTitleBusy4, 0xff);
  assert.equal(snap.wait, null);
  assert.equal(snap.status, 'done');
});

test('rop4 showtitle RED: op81 entry outside 0..74 halts naming @0x7e7fc', () => {
  const bad = freshSession([synthMap(403, '51', -1)]);
  assert.throws(() => bad.loadMap(403), /0x7e7fc/);
});

test('rop4 showtitle RED: op6 arms SetZoomOut and parks on IsEffOn (all domain bytes)', () => {
  // H1 `camera-effect-ops-collapse`: the callee arms state 10 with
  // [+0xc8] := u8(id), [+0xbc] := 0, [+0xc3] := 0, [+0xc1] := 1
  // (@0xa7470-0xa748c); TickMovie-6 -> @0x87194 holds while IsEffOn; the
  // pump (@0xa8a30) walks [+0xbc] +1/frame toward s8(+0xc8) (terminus
  // [+0xc3] := 0 + SetCameraEffOff @0xa8a7c-88) — a zoomId of n parks
  // n+1 pumps + the release frame. The SKIP dispatch takes @0xa7458-b:
  // only [+0xc3] := 0, RETURN, continue (the epilogue's flag read).
  for (const [hex, zoomId] of [['0605', 5], ['0601', 1], ['0600', 0], ['0602', 2]]) {
    const session = freshSession([synthMap(410 + zoomId, hex, 0)]);
    const snap = session.loadMap(410 + zoomId);
    assert.equal(snap.wait, 'camera', 'the zoom-out ramp parks');
    assert.deepEqual(
      [session.game.cameraFx4.state, session.game.cameraFx4.zoomTarget, session.game.cameraFx4.effOn, session.game.cameraFx4.zoomBusy],
      [10, zoomId, 1, 0]);
    let frames = 0;
    while (session.snapshot().wait === 'camera' && frames < 12) { session.tick(); frames += 1; }
    assert.equal(session.snapshot().wait, null);
    assert.ok(frames >= 1 && frames <= 6, `zoomId ${zoomId} drains in ${frames} frames`);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'zoomOut'),
      {
        type: 'zoomOut', mapId: 410 + zoomId, opcode: 6, operands: [zoomId > 127 ? zoomId - 256 : zoomId],
        zoomId, via: 'SetZoomOut',
      },
    );
    assert.equal(session.snapshot().status, 'done');
  }
});

/* ------------------------- [P4-C27] the card frame for frame (B-S10) ------------------------- */

// The original under unicorn (B-S10 design Appendix B): in scene 163's free-roam room the chunk `51 1003` (op81, op16(3)) is set
// through EventMgr::SetEventData and dispatched with CheckAndDoEvent(-1, 1) (op81 runs in the call), frames stepped with
// GameImpl::update + SDKCanvas::paint. Each frame's EventMgr::PostRender runs DrawShowTitle once: f0..f18 draw the (action, frame)
// below, f18's Draw frees the card (FreeShowTitle @0x82a78), f19's TickMovie-81 releases and op16 runs. The opening's own op81
// (scene 163 F28, room 69) draws the same 19 frames in f364..f382. Port: loadMap is the dispatch, tick k is f(k - 1).
const CARD_69 = [
  [0, 0], [0, 1], [0, 2], [0, 3], [22, 0], [22, 1],
  [23, 0], [23, 1], [23, 2], [23, 3], [23, 4], [23, 5], [23, 6], [23, 7], [23, 8], [23, 9],
  [24, 0], [24, 1], [24, 2],
];
// [+0x18c, +0x18d, +0x1d0] after each of those frames (the same run)
const CELLS_69 = [
  [0, 0, 1], [0, 0, 2], [0, 0, 3], [1, 22, 0], [1, 22, 1], [1, 23, 0],
  [1, 23, 1], [1, 23, 2], [1, 23, 3], [1, 23, 4], [1, 23, 5], [1, 23, 6], [1, 23, 7], [1, 23, 8], [1, 23, 9], [1, 24, 0],
  [1, 24, 1], [1, 24, 2], [0xff, 0, 0],
];

test('[P4-C27] op81 holds for the 19 DrawShowTitle frames of the original and releases in the 20th (room 69, motion 0x16)', () => {
  const session = freshSession([synthMap(420, '511003', 69)]);
  assert.equal(session.loadMap(420).wait, 'showTitle');
  assert.deepEqual(session.showTitle4, { action: 0, frame: 0, motion: 0x16, entry: 69 });
  assert.equal(session.showTitleDraw4, null, 'no frame has drawn yet');
  const draws = [];
  const cells = [];
  for (let f = 0; f < 19; f += 1) {
    assert.equal(session.tick().wait, 'showTitle', `f${f}`);
    const d = session.showTitleDraw4;
    draws.push([d.action, d.frame]);
    assert.equal(d.text, d.action === 23, `f${f}: the room name on the action motion + 1 only (@0x829c0)`);
    assert.deepEqual([d.motion, d.entry], [0x16, 69]);
    cells.push([session.game.showTitleBusy4, session.showTitle4.action, session.showTitle4.frame]);
  }
  assert.deepEqual(draws, CARD_69);
  assert.deepEqual(cells, CELLS_69);
  assert.equal(session.tick().wait, 'delay', 'f19: TickMovie-81 releases and op16 runs in the same frame');
  assert.equal(session.showTitleDraw4, null, 'the release frame draws no card');
});

test('[P4-C27] the motion is GetShowTitleMotionEs over the room table (room 2 -> 13, room 0 -> 19): actions 0, m, m + 1, m + 2', () => {
  for (const [entry, motion] of [[2, 13], [0, 19], [69, 0x16]]) {
    assert.equal(rop4ShowTitleMotion(entry), motion);
    const session = freshSession([synthMap(421, '51', entry)]);
    session.loadMap(421);
    const seen = [];
    for (let f = 0; f < 19; f += 1) {
      assert.equal(session.tick().wait, 'showTitle');
      seen.push(session.showTitleDraw4.action);
    }
    assert.deepEqual([...new Set(seen)], [0, motion, motion + 1, motion + 2]);
    assert.deepEqual([0, motion, motion + 1, motion + 2].map((a) => seen.filter((x) => x === a).length), [4, 2, 10, 3]);
    assert.equal(session.game.showTitleBusy4, 0xff);
    assert.equal(session.tick().status, 'done');
  }
});

test('[P4-C27] the room and card tables equal the shipped data and the original\'s memory', async () => {
  const content = readJSON('../public/assets4/content.json');
  assert.deepEqual(content.rooms.map((r) => r.id), [...Array(75).keys()]);
  assert.deepEqual([...ROP4_ROOM_EPISODES], content.rooms.map((r) => r.episode));
  // byte 0 of the 75 rows at [[_cGVar+0xa8]+0x3c], read from the running original (Appendix B)
  assert.deepEqual([...ROP4_ROOM_EPISODES], [
    7, 7, 5, 5, 2, 4, 2, 1, 0, 1, 7, 6, 6, 5, 5, 4, 5, 5, 4, 5, 4, 3, 3, 3, 2, 7, 6, 4, 4, 4, 3, 3, 3, 2, 1, 1, 2, 0,
    7, 7, 7, 6, 6, 6, 5, 5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1, 0, 6, 5, 4, 3, 0, 1, 6, 3, 0, 6, 6, 6, 4, 2,
  ]);
  const fetchPub = async (p) => JSON.parse(fs.readFileSync(new URL(`../public${p}`, __TESTS_URL), 'utf8'));
  const { def } = await loadRoP4SpriteDef(fetchPub, 'df1536_0');
  assert.deepEqual([...ROP4_SHOWTITLE_SEQS], def.actions.map((a) => a.subs[0].seqs.length));
});

test('[P4-C27] a skip ends the card in its frame (MovieSkip-81) and that frame draws no card', () => {
  const session = freshSession([synthMap(424, '511003', 69)]);
  session.loadMap(424);
  for (let f = 0; f < 5; f += 1) session.tick(); // f0..f4
  assert.deepEqual([session.showTitleDraw4.action, session.showTitleDraw4.frame], [22, 0]);
  session.setSkipEvent(true); // the skip key released before f5 (the host's pulse)
  const snap = session.tick();
  session.setSkipEvent(false);
  assert.equal(session.game.showTitleBusy4, 0xff, 'FreeShowTitle @0x86a0c');
  assert.equal(session.showTitleDraw4, null, 'PostRender returns while the skip byte is up (@0x8a488)');
  assert.deepEqual([snap.wait, snap.status], [null, 'done'], 'op16 is skipped off and the script ends in that frame (the original\'s f5)');
});

test('[P4-C27] a continuation over a parked card runs one TickMovie-81 pass (tickParkOnce4, the B-S03 park hand-off)', () => {
  const mk = () => freshSession([{
    id: 422, imageId: 0, entry: 69, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '51' }, { id: 1, hex: '1003' }] },
    conditions: { count: 3, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '00' }, { id: 2, hex: '01' }] },
    strings: { count: 0, entries: [] },
  }]);
  const a = mk();
  a.loadMap(422);
  for (let f = 0; f < 4; f += 1) a.tick(); // f0..f3: phase 1, action 22, frame 0
  assert.equal(a.interpreterStopScript4('test'), true);
  assert.equal(a.checkAndDoEvent4(255, 2), true);
  assert.equal(a.wait, 'showTitle', 'H: the pass holds (+0x18c 1); event 2 waits behind the card');
  let held = 0;
  while (a.tick().wait === 'showTitle') held += 1;
  assert.equal(held, 15, 'H: the card draws its 15 remaining frames; the next frame releases');
  assert.equal(a.wait, 'delay', 'H: event 2\'s op16 runs in the release frame');
  const b = mk();
  b.loadMap(422);
  for (let f = 0; f < 19; f += 1) b.tick(); // f0..f18: the last Draw freed the card
  assert.deepEqual([b.wait, b.game.showTitleBusy4], ['showTitle', 0xff]);
  assert.equal(b.interpreterStopScript4('test'), true);
  assert.equal(b.checkAndDoEvent4(255, 2), true);
  assert.equal(b.wait, 'delay', 'I: the pass releases and op16 runs inside the call');
});

test('[P4-C27] a second op81 starts its card in the release frame of the first (51 51 1003: 39 frames)', () => {
  const s = freshSession([synthMap(423, '51511003', 69)]);
  s.loadMap(423);
  for (let f = 0; f < 19; f += 1) s.tick(); // f0..f18
  assert.equal(s.game.showTitleBusy4, 0xff);
  assert.equal(s.tick().wait, 'showTitle', 'f19: the release, the second op81 and its first Draw');
  assert.deepEqual([s.showTitleDraw4.action, s.showTitleDraw4.frame], [0, 0]);
  let held = 0;
  while (s.tick().wait === 'showTitle') held += 1;
  assert.equal(held, 18, 'f20..f37 draw; f38 releases');
  assert.equal(s.wait, 'delay');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-skipflag-post.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-skipflag-post", async () => {
// The skip byte [evmgr+0x7c5] AFTER every corpus op (EventMgr::onFunction @0x8add8 under unicorn, once with the byte 0 and once
// with it 1 before the op; the ops-vectors compare only the return class and lanes, so StopSkip ops could hide). Native rows are
// [op, operand bytes, [[ret, post] for skip 0, [ret, post] for skip 1]] in tools/rop-audit/rop4-vm-cases.mjs corpusOps() order.
// Known StopSkip owners: op20 (SetEffectImage slot @0x87a38 -> StopSkip @0x7e72c) and op26 (GameOver @0x8b1fc).


const here = path.dirname(fileURLToPath(__TESTS_URL));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const banks = new Map([...scenario.byScene.values(), ...scenario.bySystem.values()].map((b) => [b.id, b]));
const rows = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-vm-skip', 'skipflag-vectors.json'), 'utf8'));
const hex = (a) => Buffer.from(a).toString('hex');
const DIMS = new Map([[0, { w: 275, h: 206 }]]);

/** The native harness runs every op inside scene 0's EventMgr; BattleEnd (op 58 gauge win / op 59) dispatches scene 0's chunks. */
function opsMap(bank, op, mapFile) {
  if (op !== 58 && op !== 59) {
    return { id: bank.id, imageId: 0, doors: [], functions: bank.functions, conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, strings: bank.strings, mapFile };
  }
  const base = banks.get(0);
  const have = new Set(base.strings.entries.map((e) => e.id));
  return {
    id: bank.id, imageId: 0, doors: [],
    functions: base.functions,
    conditions: { count: base.conditions.count, chunks: base.conditions.chunks.map((c) => (c.id === 0 ? { ...c, hex: '' } : c)) },
    strings: { count: base.strings.count, entries: [...base.strings.entries, ...bank.strings.entries.filter((e) => !have.has(e.id))] },
    mapFile,
  };
}

test('post-op skip byte equals the native one for every corpus instruction and both entry values', () => {
  const corpus = corpusOps();
  assert.equal(rows.length, corpus.length);
  const mapFile = banks.get(0).header.mapFile;
  const bad = {};
  let compared = 0;
  for (let i = 0; i < rows.length; i += 1) {
    const [op, operands, r2] = rows[i];
    const e = corpus[i];
    assert.equal(e.op, op, 'corpus order');
    const bank = banks.get(e.at[0]);
    const instr = decodeRoP4Function(hex([op, ...operands]), { mapId: bank.id, chunkId: e.at[1] });
    for (const skip of [0, 1]) {
      const n = r2[skip];
      if (!n) continue;
      const s = new RoP4GameSession({ maps: [opsMap(bank, op, mapFile)], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
      s.loadMap(bank.id);
      s.wait = null; s.funcQueue.length = 0; s.effects.length = 0;
      const entry = { id: e.at[1], pc: 0, instructions: instr };
      s.funcQueue.push(entry);
      s.skipping = skip === 1;
      try { s.execute(entry, instr[0]); } catch { /* the post byte is read whatever the op threw */ }
      compared += 1;
      if ((s.skipping ? 1 : 0) !== n[1]) (bad[`op${op} skip${skip} native=${n[1]}`] ||= []).push(operands.join(','));
    }
  }
  assert.ok(compared > 15000);
  assert.deepEqual(bad, {});
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-timer-hud-wired.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-timer-hud-wired", async () => {
/** RoP4 in-game stopwatch HUD WIRED — model + paint + VM tick + zero handoff.
 *
 * Owns: this file. Reads (never writes): src/game/rop4/timer4.js,
 * src/render/rop4/timerhud.js, src/render/rop4/effect-sprites.js,
 * src/game/rop4/vm-rop4.js, public/assets4/{defs,images}/**, the analysis
 * manifest. No git, no browser, no image opened (dims/ids/counts only).
 *
 * The read-only audit `tests/rop4-timer-hud-faithful.test.js` pins the native
 * words (draw @0x92214, anchors @0x923c4/@0x924e0, 8 blits, divisors, wall
 * clock @0x97f68, zero handoff @0x921d8). This file proves the BUILD: the
 * model formats by the native divisors, the paint lands the sprite at
 * (W/2-48, 1) and 8 glyph clips from (W/2-46, 6) with the +7 nudges, the VM
 * tick decrements from an INJECTED clock (not per op) and fires
 * CheckAndDoEvent(-1, 3) once then tears the HUD down.
 *
 * ASSET CORRECTION (verified, not assumed): the native asset id IS the
 * `df<id>_<sub>` name (loader @0x73eec formats "/d"+"f"+id+"_"+sub) — proven
 * by the digit strip (id 2120 -> `df2120_0`, the 108x14 4bpp 12-column strip;
 * VFS index 2120 = `df927_0` is an 8x10/14x11 pair, not a strip). So sprite
 * 2133 is `df2133_0` (198 B, 3 actions, parses exact-EOF; the audit's
 * "df939_0" is VFS index 2133 and does NOT parse as a def) and the HUD frame
 * image (base 0x847) is `df2119_0` (the staged "timeron" shell), not
 * `df926_0`. Both `df2119_0` and `df2120_0` are already served.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const analysis = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

const fetchJson = async (url) => {
  assert.ok(url.startsWith('/assets4/'), `loader asked outside the pack: ${url}`);
  const p = path.join(ROOT, 'public', url.slice(1));
  assert.ok(fs.existsSync(p), `staged file absent for ${url}`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};
const stagedChildRaster = (asset, index) => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', `${asset}.json`), 'utf8'));
  const child = doc.children[index];
  assert.ok(child, `${asset} has child ${index}`);
  return { w: child.w, h: child.h, rgba: expandStagedChild(child) };
};
const countOpaque = (rgba, n) => {
  let k = 0;
  for (let i = 0; i < n; i += 1) if (rgba[i * 4 + 3] > 127) k += 1;
  return k;
};

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}
function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/* ---------------- 1. staging + asset identity ---------------- */

test('rop4 timer-hud: sprite def df2133_0 staged byte-verified + exact-EOF (the 36-range and qte extra pins stand)', async () => {
  const { def, bytes, record } = await loadRoP4SpriteDef(fetchJson, 'df2133_0');
  const rec = byName.get('df2133_0');
  assert.ok(rec, 'df2133_0 in the analysis manifest');
  assert.equal(bytes.length, rec.size, 'payload size == manifest size');
  assert.equal(bytes.length, 198, 'df2133_0 is 198 raw bytes');
  assert.equal(sha256(bytes), rec.sha256, 'payload sha256 == manifest sha256');
  assert.deepEqual(record, { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 }, 'record provenance');
  assert.equal(def.consumed, bytes.length, 'exact-EOF');
  assert.equal(def.exactEof, true, 'exactEof flag');
  assert.equal(def.actionCount, 3, 'three actions');
  assert.deepEqual([...def.relImages], [0], 'one relative image (base = the passed id)');
  // The def pins nothing (no pointer to paint); the sprite paint uses its
  // anchor words. The staged manifest records the proof.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'defs', 'manifest.json'), 'utf8'));
  assert.equal(manifest.count, 36, 'the 36-range census never moved');
  assert.equal(manifest.exactEof, '36/36', '36-range exact-EOF intact');
  assert.equal(manifest.totalRawBytes, 107809, '36-range raw bytes intact');
  assert.deepEqual(manifest.extra.ids, [2180], 'the qte extra section never moved');
  assert.equal(manifest.extra.count, 1, 'qte extra count intact');
  assert.deepEqual(manifest.timerSprite.ids, [2133], 'timer def staged in its own section');
  assert.equal(manifest.timerSprite.count, 1, 'timer def count 1');
  assert.equal(manifest.timerSprite.totalRawBytes, 198, 'timer def raw bytes 198');
  assert.equal(manifest.timerSprite.exactEof, '1/1', 'timer def exact-EOF 1/1');
  // df939_0 (VFS index 2133) is NOT a sprite-def: the loader formats the
  // df-name from the id, so the "df939_0" audit name was a VFS-index slip.
  const rec939 = byName.get('df939_0');
  const raw939 = new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec939.index).padStart(4, '0')}-${rec939.hash}.bin`)));
  // NATIVE CORRECTION (tests/rop4-parity-resources.test.js): df939_0 IS a
  // valid sprite-def (colAni def 938+1, flag byte 0xf0: SP_LoadSprite @0xcaad0
  // consumes all 33 bytes incl. the hi-flag per-sequence trailers); the old
  // "does not parse" assertion pinned a parser that ignored those trailers.
  // The slip is still proven: df939_0 is a different record than def 2133.
  assert.notEqual(rec939.sha256, rec.sha256, 'df939_0 is not the bytes of def 2133 (different record)');
  assert.notEqual(raw939.length, bytes.length, 'df939_0 is not the 198-byte def 2133');
});

test('rop4 timer-hud: the staged frame + strip rasters decode with content (ids verified against the native bases)', () => {
  // Strip: id 0x848 = 2120 -> df2120_0, the 12-column 108x14 digit strip.
  const strip = stagedChildRaster('df2120_0', 0);
  assert.deepEqual({ w: strip.w, h: strip.h }, { w: 108, h: 14 }, 'df2120_0 child 0 is 108x14');
  assert.ok(countOpaque(strip.rgba, strip.w * strip.h) > 0, 'the strip renders content');
  // Frame: id 0x847 = 2119 -> df2119_0 (the staged "timeron" shell), NOT df926_0.
  const frame = stagedChildRaster('df2119_0', 0);
  assert.equal(frame.w, 93, 'df2119_0 child 0 width');
  assert.equal(frame.h, 24, 'df2119_0 child 0 height');
  assert.ok(countOpaque(frame.rgba, frame.w * frame.h) > 0, 'the frame renders content');
});

/* ---------------- 2. format: native divisors + truncations ---------------- */

test('rop4 timer-hud: formatMMSSCC by the native divisors (edge 59.99 s, 1 h) and the 8 glyph columns', () => {
  assert.equal(ROP4_TIMER4.hourMs, 3600000, 'hour divisor 0x36ee80');
  assert.equal(ROP4_TIMER4.minuteMs, 60000, 'minute divisor 0xea60');
  assert.equal(ROP4_TIMER4.secondMs, 1000, 'second divisor 0x3e8');
  assert.equal(ROP4_TIMER4.csDiv, 10, 'centisecond divisor 0xa');
  assert.equal(formatMMSSCC(0), '00:00.00');
  assert.equal(formatMMSSCC(1), '00:00.00', '1 ms truncates to 0 cs');
  assert.equal(formatMMSSCC(10), '00:00.01');
  assert.equal(formatMMSSCC(990), '00:00.99');
  assert.equal(formatMMSSCC(1000), '00:01.00');
  assert.equal(formatMMSSCC(59990), '00:59.99', 'edge 59.99 s');
  assert.equal(formatMMSSCC(60000), '01:00.00');
  assert.equal(formatMMSSCC(3661000), '01:01.00');
  // Exactly 1 h strips the hour (the native computes the hour quotient ONLY to
  // subtract it — it is never displayed), so it reads 00:00.00.
  assert.equal(formatMMSSCC(3600000), '00:00.00', 'edge 1 h: the hour is stripped, never shown');
  assert.equal(formatMMSSCC(-5000), '00:00.00', 'negative clamps to 0 (the display arm)');
  assert.equal(timerHudText(12345), '00:12.34');
  assert.deepEqual(timer4GlyphColumns(12345), [0, 0, ROP4_TIMER4.colonColumn, 1, 2, ROP4_TIMER4.dotColumn, 3, 4],
    'MM tens, MM ones, colon, SS tens, SS ones, dot, CC tens, CC ones');
});

/* ---------------- 3. model arm/remain/expire ---------------- */

test('rop4 timer-hud: the model decrements from the injected clock (a state fold, never per op)', () => {
  const t = { accMs: 0, baseMs: 0, runFlag: 0, durSs: 0, expiryEvt: 0 };
  startTimer4(t, 20000, 1000);
  assert.deepEqual(t, { accMs: 20000, baseMs: 1000, runFlag: 1, durSs: -1, expiryEvt: 0 },
    'arm: acc=20000, base=arm stamp, run=1, TimerOff pattern');
  assert.equal(remainingMs(t, 1000), 20000, 'at the arm instant: the full duration');
  assert.equal(remainingMs(t, 11000), 10000, '10 s later: 10 s left');
  assert.equal(remainingMs(t, 21000), 0, 'at expiry: 0');
  assert.equal(remainingMs(t, 21500), -500, 'spent: signed (the paint clamps)');
  assert.equal(expired(t, 20500), false, 'not expired while positive');
  assert.equal(expired(t, 21000), true, 'expired at zero');
  assert.equal(expired(t, 21500), true, 'expired past zero');
  // runFlag 0 is the paused/static arm: expired() is false regardless.
  t.runFlag = 0;
  assert.equal(expired(t, 99000), false, 'a stopped timer never expires');
});

/* ---------------- 4. plan: anchors, cells, nudges, sizes, gates ---------------- */

test('rop4 timer-hud: plan anchors the sprite + 8 glyphs; 800x480 shifts every box by exactly (+200,+120)', () => {
  const a = buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 12345, show: 1, run: 1, stripW: 108, stripH: 14 });
  assert.equal(a.visible, true);
  assert.deepEqual({ ...a.sprite }, { x: 152, y: 1 }, 'sprite at (W/2-48, 1)');
  assert.deepEqual({ baseX: a.baseX, baseY: a.baseY }, { baseX: 154, baseY: 6 }, 'digits base at (W/2-46, 6)');
  assert.equal(a.cellW, 9, 'cell = floor(108/12)');
  assert.equal(a.text, '00:12.34');
  // Exact column x from the native formula base_x + k*cell + nudge.
  assert.deepEqual(a.glyphs.map((g) => g.x), [154, 163, 172, 179, 188, 197, 204, 213],
    'the pinned column x sequence (the +7 nudges after the colon and the dot)');
  assert.deepEqual(a.glyphs.map((g) => g.y), new Array(8).fill(6), 'every glyph sits at base_y');
  assert.deepEqual(a.glyphs.map((g) => g.column), [0, 0, 10, 1, 2, 11, 3, 4], 'source columns MM:SS.CC');
  // The +7 nudges: g3 jumps only +7 past the colon's cell (not +cell), g6 +7 past the dot's cell.
  assert.equal(a.glyphs[3].x - a.glyphs[2].x, 7, 'after the colon: +7 nudge (@0x92658)');
  assert.equal(a.glyphs[3].x - (a.baseX + 3 * a.cellW), -2, 'g3 = base + 2*cell + 7 (not 3*cell)');
  assert.equal(a.glyphs[6].x - a.glyphs[5].x, 7, 'after the dot: +7 nudge (@0x92778)');
  assert.equal(a.glyphs[6].x, a.baseX + 4 * a.cellW + 14, 'g6 = base + 4*cell + 14');
  assert.equal(a.glyphs[7].x, a.baseX + 5 * a.cellW + 14, 'g7 = base + 5*cell + 14');

  const b = buildRoP4TimerHud({ w: 800, h: 480, remainingMs: 12345, show: 1, run: 1, stripW: 108, stripH: 14 });
  assert.deepEqual({ ...b.sprite }, { x: 352, y: 121 }, 'the sprite shifts by (+200,+120)');
  assert.equal(b.baseX - a.baseX, 200, 'glyph boxes shift +200 in x');
  assert.equal(b.baseY - a.baseY, 120, 'glyph boxes shift +120 in y');
  for (let i = 0; i < 8; i += 1) {
    assert.equal(b.glyphs[i].x - a.glyphs[i].x, 200, `glyph ${i} x shifts +200`);
    assert.equal(b.glyphs[i].y - a.glyphs[i].y, 120, `glyph ${i} y shifts +120`);
  }
});

test('rop4 timer-hud: the plan is hidden when show == 0 or run == 0, and never bakes the strip', () => {
  for (const p of [
    { w: 400, h: 240, remainingMs: 5000, show: 0, run: 1 },
    { w: 400, h: 240, remainingMs: 5000, show: 1, run: 0 },
    { w: 400, h: 240, remainingMs: 5000, show: 0, run: 0 },
  ]) {
    const plan = buildRoP4TimerHud(p); // no stripW required while hidden
    assert.equal(plan.visible, false, `hidden for show=${p.show} run=${p.run}`);
    assert.deepEqual(plan.glyphs, [], 'no glyph ops');
    assert.equal(plan.sprite, null, 'no sprite');
  }
  // Visible with no live strip geometry fails closed (never a baked 108/14).
  assert.throws(() => buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 5000, show: 1, run: 1 }),
    /stripW .*never bake 108/, 'missing live stripW names the word');
  assert.throws(() => buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 5000, show: 1, run: 1, stripW: 108 }),
    /stripH .*never bake 14/, 'missing live stripH names the word');
});

/* ---------------- 5. paint ---------------- */

test('rop4 timer-hud: paint writes the frame + 8 glyph columns with content; hidden/blank scores 0', () => {
  const frame = stagedChildRaster('df2119_0', 0);
  const strip = stagedChildRaster('df2120_0', 0);
  const blank = () => ({ width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) });
  const target = blank();
  const plan = buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 12345, show: 1, run: 1, stripW: strip.w, stripH: strip.h });
  const receipt = paintRoP4TimerHud(target, plan, { frame, strip });
  assert.ok(receipt.painted > 0, `painted ${receipt.painted} pixels`);
  let nonZeroAlpha = 0;
  for (let i = 3; i < target.data.length; i += 4) if (target.data[i] !== 0) nonZeroAlpha += 1;
  assert.ok(nonZeroAlpha > 0 && nonZeroAlpha <= receipt.painted, `wrote ${nonZeroAlpha} non-zero RGBA pixels`);
  assert.deepEqual({ ...receipt.sprite }, { x: 152, y: 1 }, 'frame blitted at the anchor');
  assert.equal(receipt.glyphs.length, 8, '8 glyph clips');
  assert.ok(receipt.glyphs.every((g) => g.wrote > 0), 'every glyph column wrote pixels');
  // Every glyph's box is non-empty and distinct.
  assert.deepEqual(receipt.glyphs.map((g) => g.x), plan.glyphs.map((g) => g.x));
  // Hidden plan: 0 painted on a blank canvas.
  const hidden = buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 0, show: 0, run: 1 });
  assert.equal(paintRoP4TimerHud(blank(), hidden, { frame, strip }).painted, 0, 'hidden plan scores 0');
  // The PostRender seam (effect-sprites) is the same paint.
  const seamWords = { w: 400, h: 240, remainingMs: 12345, show: 1, run: 1, stripW: strip.w, stripH: strip.h, assets: { frame, strip } };
  const seam = compositeTimerHudPostRender(blank(), seamWords);
  assert.equal(seam.visible, true);
  assert.equal(seam.receipt.painted, paintRoP4TimerHud(blank(),
    buildRoP4TimerHud(seamWords), { frame, strip }).painted, 'seam paints identically');
});

/* ---------------- 6. VM tick + zero handoff ---------------- */

test('rop4 timer-hud: the VM tick decrements from the injected clock (not per op) and fires event 3 once, tearing down', () => {
  const session = freshSession([synthMap(920, '2c140001')]); // op44: 20 s, show 1
  assert.equal(session.loadMap(920).wait, null, 'op44 continues');
  const t = session.game.insTimer4;
  assert.deepEqual(
    [t.accMs, t.runFlag, t.durSs, t.expiryEvt, session.timerShow4, session.game.timerLatch4],
    // [rop4-parity-saves] TimerOn @0x92964 calls TimerOff @0x92044 first, which stores
    // [gd+0x189c] := 0xff (`mvn r2,#0; strb @0x9206c`): the Unicorn vector
    // (clock-vectors.json 'arm-paused-then-run') records evt 255 after TimerOn, not 0.
    [20000, 1, -1, 0xff, 1, -1],
    'armed: acc 20000, run 1, TimerOff pattern, show 1, latch cleared',
  );
  // No clock injected yet: the timer is frozen (existing unit suites stay green).
  for (let i = 0; i < 30; i += 1) session.tick();
  assert.equal(session.effects.filter((e) => e.type === 'timerExpiry').length, 0, 'no clock => no expiry');
  // A live clock decrements at the read, frame by frame (never per opcode).
  // The first frame with a clock resumes the ARMED-PAUSED timer (native TimerOn arms
  // paused; `AllTimerPause(0)` @0x96850 stamps it at the first state-3 frame).
  session.tick(0);
  const before = t.accMs;
  assert.equal(remainingMs(t, 3000), 17000, 'remaining tracks the injected clock');
  session.tick(3000);
  assert.equal(t.accMs, before, 'the clock advances remaining, not accMs (state fold, not op)');
  session.tick(11000);
  assert.equal(remainingMs(t, 11000), 9000, 'still counting at 11 s');
  assert.equal(session.snapshot().wait, null);
  // Spy the deferred dynamic dispatch.
  const dispatched = [];
  const orig = session.dispatchDynamicEvent.bind(session);
  session.dispatchDynamicEvent = (trigger, eventId) => { dispatched.push([trigger, eventId]); return orig(trigger, eventId); };
  // At 20 s the handoff runs: teardown + deferred CheckAndDoEvent(-1, 3).
  session.tick(20000);
  assert.equal(session.effects.filter((e) => e.type === 'timerExpiry').length, 1, 'exactly one timerExpiry');
  assert.deepEqual(
    [t.accMs, t.runFlag, t.durSs, t.expiryEvt, session.timerShow4, session.game.timerLatch4],
    [0, 0, -1, 0xff, 0, 3],
    'TimerOff teardown: acc 0, run 0, durSs -1, expiryEvt 0xff, show 0, latch = event 3',
  );
  assert.equal(session.rop4PendingGoto, 3, 'the handoff defers CheckAndDoEvent(-1, 3)');
  // The next tick fires it exactly once.
  session.tick(20100);
  assert.deepEqual(dispatched, [[255, 3]], 'CheckAndDoEvent(-1, 3) fired once');
  assert.equal(session.rop4PendingGoto, null, 'pending cleared');
  // Further frames never re-fire.
  session.tick(20200);
  session.tick(30000);
  assert.equal(session.effects.filter((e) => e.type === 'timerExpiry').length, 1, 'the latch keeps it to once');
  assert.deepEqual(dispatched, [[255, 3]], 'no second dispatch');
});

test('rop4 timer-hud: a fresh op44 arm re-arms the handoff (latch cleared), and op44 stop hides the HUD', () => {
  const session = freshSession([synthMap(921, '2c140001')]);
  session.loadMap(921);
  session.tick(0); // first state-3 frame resumes the armed-paused timer (AllTimerPause(0) @0x96850)
  session.tick(21000); // expire + tear down
  assert.equal(session.game.timerLatch4, 3, 'fired');
  session.tick(21100); // flush the deferred dispatch so the room is idle again
  session.loadMap(921); // re-enter -> op44 runs again
  assert.equal(session.game.insTimer4.accMs, 20000, 're-armed');
  assert.equal(session.game.timerLatch4, -1, 'latch cleared by the fresh arm');
  assert.equal(session.timerShow4, 1, 'show re-armed');
  // op44 value 0 = the live stop arm (TimerOff) -> HUD hidden.
  const stop = freshSession([synthMap(922, '2c000000')]);
  stop.loadMap(922);
  stop.game.insTimer4.accMs = 5000;
  stop.timerShow4 = 1;
  stop.loadMap(922);
  assert.equal(stop.timerShow4, 0, 'stop arm hides the HUD');
  // [rop4-parity-saves] the op44 stop arm is `b TimerOff @0x888a0`; TimerOff @0x92044 runs
  // TimerInit @0x9147c first (`strd 0,0,[gd+0x18a0]` @0x91498 zeroes the limit, + stamp,
  // elapsed, show, pause). The old pin ("leaves acc alone") was non-native.
  assert.equal(stop.game.insTimer4.accMs, 0, 'the stop arm is the FULL TimerOff: the limit is zeroed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-titleflow.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-titleflow", async () => {
/** RoP4 title & boot flow (titleflow job, own file only).
 *
 * Reversal: `.analysis/rop4/spec-scene/titleflow.md` + fixtures
 * `tests/fixtures/rop4-titleflow/**` (ChangeFrame catalogue, boot steps,
 * menu tables, df1882_0 UI-scene subset, scene-0 entry decode).
 * Proves the NEW module `src/packs/rop4/application/title-flow.js` (imports no VM):
 * catalogue pins against fixtures, then three drives — New Game to the
 * scene-0 handoff, Continue from the specified minimal save, gallery and
 * back — asserting transitions, handoffs and label sources from the
 * committed catalogs (`public/assets4/content.json`) and save layout
 * (`tests/fixtures/rop4-save/minimal.json`).
 *
 * No image is opened anywhere (hard rule): asserts run on frame ids,
 * sequences, menu entries and state writes only.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const fx = (n) => JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-titleflow', n), 'utf8'));
const framesFx = fx('frames.json');
const transFx = fx('transitions.json');
const menusFx = fx('menus.json');
const uiFx = fx('uiscenes.json');
const bootFx = fx('boot.json');
const s0Fx = fx('scene0entry.json');
const content = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets4', 'content.json'), 'utf8'));
const minimal = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-save', 'minimal.json'), 'utf8'));

/* ---------------- catalogue pins ---------------- */

test('rop4 titleflow: 31-frame catalogue is closed (0..30, no gap)', () => {
  assert.equal(Object.keys(ROP4_FRAME_CLASSES).length, 31);
  assert.equal(framesFx.frames.length, 31);
  for (let id = 0; id <= 30; id += 1) {
    assert.ok(ROP4_FRAME_CLASSES[id], `frame ${id} catalogued`);
    assert.equal(framesFx.frames[id].id, id);
    assert.equal(ROP4_FRAME_CLASSES[id].cls, framesFx.frames[id].class);
  }
  // Spot pins against the CreateFrame stubs (re-read this session).
  assert.deepEqual(ROP4_FRAME_CLASSES[1], { cls: 'TitleFrame', ctor: '0xce40c', uiScene: '25_TITLE' });
  assert.deepEqual(ROP4_FRAME_CLASSES[8], { cls: 'ColEnd', ctor: '0xd511c', uiScene: '8_COLLEC_END', note: 'ending gallery' });
  assert.equal(ROP4_FRAME_CLASSES[11].ctor, ROP4_FRAME_CLASSES[12].ctor, 'NewLoad 11/12 share stub 0x98578');
  assert.equal(ROP4_FRAME_CLASSES[20].ctor, ROP4_FRAME_CLASSES[22].ctor, 'BuyCollection 20/21/22 share a stub');
});

test('rop4 titleflow: 5 navigator verbs with addresses', () => {
  assert.deepEqual(Object.keys(ROP4_VERBS).map(Number), [1, 2, 3, 4, 5]);
  assert.equal(ROP4_VERBS[1].addr, '0x49a38');
  assert.equal(ROP4_VERBS[2].addr, '0x4a728');
  assert.equal(framesFx.verbs.length, 5);
});

test('rop4 titleflow: quicksave/gallery/boot transitions pinned', () => {
  const byPair = new Map(transFx.transitions.map((t) => [`${t.frame},${t.sub}`, t]));
  // op42 + op23 + DoSaveSlot all ChangeFrame(2,0xd).
  assert.deepEqual(byPair.get('2,13').sites, ['0x8b17c', '0x8b6b0', '0xc8180']);
  // Boot enters TitleFrame; splash exits to MenuFrame.
  assert.deepEqual(byPair.get('1,1').sites, ['0x98b94']);
  // Gallery sibling path exists and names the ColEnd readers.
  const gal = byPair.get('5,8');
  assert.ok(gal.sites.length >= 4, 'gallery (5,8) has collection-hub writers');
  assert.deepEqual(gal.sites, ['0x52034', '0x54298', '0xa4f18', '0xc3c48', '0xd45a8'],
    'gallery (5,8) writers: Mission/CollectDetail/Keyword/ProfileBase/ColEnd onReleased (whole-text bl scan)');
  // No frame id outside 0..30 anywhere in the scan.
  assert.equal(transFx.frameRange, 'no frame id outside 0..30 observed at any of the 158 call sites');
});

test('rop4 titleflow: UI scenes carry the title button geometry', () => {
  const byName = Object.fromEntries(uiFx.scenes.map((s) => [s.name, s]));
  assert.equal(byName['25_TITLE'].components.length, 1);
  const main = byName['12_MAIN'];
  assert.equal(main.components[0].name, 'bg');
  assert.equal(main.components[0].frames.length, 7, 'main menu bg has 7 hit frames = 7 entries');
  const gs = byName['13_GAMESTART'].components.find((c) => c.name === 'gamestart_bg');
  assert.equal(gs.frames.length, 4, 'GameStart bg has 4 button frames');
  assert.equal(byName['14_NEW_LOAD'].components.filter((c) => c.name.startsWith('newload_')).length, 3);
  assert.equal(byName['8_COLLEC_END'].components.filter((c) => /^04_c_end\d/.test(c.name)).length, 12);
  assert.equal(ROP4_GALLERY_CELLS, 12);
});

test('rop4 titleflow: scene-0 entry fixture matches the committed scenario', () => {
  const sc = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-scenario', 'scenario.json'), 'utf8'));
  const s0 = sc.scenes.find((s) => s.id === 0);
  assert.deepEqual(s0.header, s0Fx.header);
  assert.equal(s0.conditions.chunks[0].hex, s0Fx.entry.hex);
  assert.equal(s0.functions.chunks[0].hex, s0Fx.funcs.F0.hex);
  assert.equal(s0.functions.chunks[1].hex, s0Fx.funcs.F1.hex);
});

/* ---------------- drive 1: New Game → scene-0 handoff ---------------- */

test('rop4 titleflow drive: New Game reaches the scene-0 handoff', () => {
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  const t0 = flow.boot();
  assert.deepEqual({ frame: t0.verb, sub: t0.frame }, { frame: 1, sub: 1 });
  assert.equal(t0.screen, 'TitleFrame');
  const t1 = flow.tapTitle();
  assert.deepEqual({ frame: t1.verb, sub: t1.frame }, { frame: 1, sub: 0 });
  const t2 = flow.selectMenuEntry(0);
  assert.deepEqual({ frame: t2.verb, sub: t2.frame }, { frame: 1, sub: 10 });
  assert.equal(t2.screen, 'GameStart');
  const t3 = flow.gameStartButton(0, { saveExists: false });
  assert.deepEqual({ frame: t3.verb, sub: t3.frame }, { frame: 2, sub: 11 });
  assert.equal(flow.snapshot().newLoadMode, 'new');
  const handoff = flow.newLoadSlot(0, { occupied: false, locked: false });
  assert.equal(handoff.kind, 'enterGame');
  assert.deepEqual({ frame: handoff.frame, sub: handoff.sub }, { frame: 1, sub: 2 });
  assert.equal(handoff.screen, 'GameFrame');
  assert.equal(handoff.saveMode, 'new');
  // Fresh player owns no episode: default F0 → scene 163.
  const gate = evalScene0Entry({ buy1: false, buy2: false });
  assert.deepEqual(gate, { scene: 163, chunk: 'F0', arm: 'default', op80: 163, hex: '5a010000000050a300' });
});

test('rop4 titleflow drive: buy-guarded arms route to scene 48', () => {
  assert.equal(evalScene0Entry({ buy2: true }).scene, 48);
  assert.equal(evalScene0Entry({ buy1: true, buy2: false }).scene, 48);
  assert.equal(evalScene0Entry({ buy1: true, buy2: false }).chunk, 'F1');
  assert.equal(evalScene0Entry({ buy1: true, buy2: true }).arm, 'cond0(2)', 'slot-2 arm wins (C0 order)');
});

/* ---------------- drive 2: Continue from the minimal save ---------------- */

test('rop4 titleflow drive: Continue loads the minimal save and hands off', () => {
  // Minimal-save shape per save.md §6 (DGame 0x1582 zero base + lanes).
  assert.equal(minimal.sizeHex, '0x1582');
  assert.ok(minimal.dgame['+0x46'].includes('15 param'), 'param lane documented');
  assert.ok(minimal.common['+0x01'].includes('ending'), 'ending lane documented');
  assert.match(minimal.notCovered, /run-only/, 'select bank absent by design');
  const entered = enterGameFromSave({
    paramBytes: [0, 10, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    eventBytes: new Array(0xa3).fill(0),
    situBytes: new Array(8).fill(0),
    endingBytes: new Array(11).fill(0),
  });
  assert.equal(entered.kind, 'enterGame');
  assert.deepEqual({ frame: entered.frame, sub: entered.sub }, { frame: 1, sub: 2 });
  assert.equal(entered.saveMode, 'load');
  assert.equal(entered.banks.param[1], 10, 'cond-8 param cell armed (max corpus threshold 10)');
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  flow.boot();
  flow.tapTitle();
  flow.selectMenuEntry(0);
  const t = flow.gameStartButton(1, { saveExists: false });
  assert.deepEqual({ frame: t.verb, sub: t.frame }, { frame: 2, sub: 12 }, 'Continue opens NewLoad/load');
  const handoff = flow.newLoadSlot(1, { occupied: true, locked: false });
  assert.equal(handoff.saveMode, 'load');
  assert.deepEqual({ frame: handoff.frame, sub: handoff.sub }, { frame: 1, sub: 2 });
  // The scene-0 buy gate stays live after a load (purchase flags are FS-side).
  assert.equal(evalScene0Entry({ buy1: false, buy2: false }).scene, 163);
});

test('rop4 titleflow: save seam fails closed on bad lanes', () => {
  assert.throws(() => enterGameFromSave({ paramBytes: [0, 0] }), /paramBytes must be 15 bytes/);
  assert.throws(() => enterGameFromSave({ endingBytes: new Array(5).fill(0) }), /endingBytes must be 11 bytes/);
});

/* ---------------- drive 3: gallery and back ---------------- */

test('rop4 titleflow drive: gallery from the collection hub and back', () => {
  assert.equal(content.endings.length, 40, 'df1588 serves 40 ending rows');
  for (const e of content.endings) {
    assert.ok('title' in e && 'categoryLabel' in e && 'dsc' in e, 'CollectDetail content keys (cells are sprite-only @0xd2eb0 — titles never label a cell)');
  }
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  flow.boot();
  flow.tapTitle();
  flow.selectMenuEntry(1, { savePresent: true });
  assert.equal(flow.snapshot().screen, 'CharMenu');
  const g = flow.openGallery(2); // CE_TabInit mode 2 = cat{2,3} special
  assert.equal(g.screen, 'ColEnd');
  assert.equal(g.tab, 'e03');
  assert.equal(g.button, 12);
  assert.equal(g.sfx, 201);
  assert.equal(g.cells, 12);
  assert.equal(g.page, 0);
  assert.equal(g.labels, undefined, 'no per-cell titles: the native pages the FILTERED UNLOCKED list ([this,#0x80]), sprites only');
  const all = flow.back();
  assert.equal(all.verb, 3, 'pop returns to the collection hub (ReturnFrame @0x4a138)');
  assert.equal(flow.snapshot().screen, 'CharMenu');
  assert.equal(flow.openGallery(3).tab, 'tep_all', 'mode 3 = the button-9 all-40 tab');
  const ep = flow.galleryEpisodeTab('04_c_tep_e01');
  assert.equal(ep.tab, '04_c_tep_e01');
  const back = flow.back({ toRoot: true });
  assert.equal(back.verb, 4, 'pop-to-root via TopState');
  assert.equal(flow.snapshot().screen, 'MenuFrame');
  assert.deepEqual(flow.snapshot().stack, []);
  // Move BACK means: `g.tab === 'endings'` + `g.labels[0] === endings[0].title`
  // were the pins of the INVENTED tabs/labels (roles profiles/keywords/
  // endings/missions over the CE_GetAttainmentCnt filter arms). ROP4_GALLERY_TABS
  // is now the CE_TabInit contract (button 9..12 -> mode 3/0/1/2, SFX 198..201)
  // and openGallery carries no labels — reviving either re-creates the pack-2
  // relapse the hub-faithful audit named.
});

test('rop4 titleflow: menu guards fail closed & offline policy dispatches local frames', () => {
  const strict = createRoP4PatchPolicy('strict-original');
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  flow.boot();
  flow.tapTitle();
  assert.throws(() => flow.selectMenuEntry(1), /needs a save file/, 'collection hub gated without save');
  assert.throws(() => flow.selectMenuEntry(3, { policy: strict }), /excluded/, 'shop refused in strict-original');
  const shop = flow.selectMenuEntry(3);
  assert.deepEqual({ verb: shop.verb, frame: shop.frame, screen: shop.screen, offlinePolicy: shop.offlinePolicy },
    { verb: 2, frame: 20, screen: 'BuyCollection', offlinePolicy: 'ROP4-D01' });
  flow.back();
  assert.throws(() => flow.selectMenuEntry(9), /unknown entry/, 'no 8th menu entry');
  flow.selectMenuEntry(0);
  assert.throws(() => flow.gameStartButton(2, { policy: strict }), /excluded/, 'minigame page refused in strict-original');
  const mini = flow.gameStartButton(2);
  assert.deepEqual({ verb: mini.verb, frame: mini.frame, screen: mini.screen, offlinePolicy: mini.offlinePolicy },
    { verb: 2, frame: 26, screen: 'MiniGamePage', offlinePolicy: 'ROP4-D01' });
  flow.back();
  const pop = flow.gameStartButton(3);
  assert.equal(pop.popup, 'confirm-delete');
  const wiped = flow.gameStartConfirm(true);
  assert.equal(wiped.action, 'wipe-profile');
  assert.equal(flow.snapshot().wiped, true);
});

test('rop4 titleflow: system menu quit-to-title and option rows', () => {
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  flow.boot();
  const q = flow.systemMenuEntry(3);
  assert.deepEqual({ frame: q.verb, sub: q.frame }, { frame: 1, sub: 0 });
  assert.throws(() => flow.systemMenuEntry(0), /save slots/);
  assert.throws(() => flow.systemMenuEntry(7), /unknown entry/);
  assert.equal(ROP4_SYSTEM_MENU.length, 5);
  assert.equal(ROP4_OPTION_ROWS.length, 5);
  assert.equal(ROP4_MENUFRAME_ENTRIES.length, 7);
  assert.equal(ROP4_GAMESTART_BUTTONS.length, 4);
  assert.equal(ROP4_NEWLOAD_SLOTS.length, 3);
  assert.equal(ROP4_GALLERY_TABS.length, 4);
  assert.equal(bootFx.steps.length, 8, 'boot sequence has 8 pinned steps');
});

test('rop4 titleflow: Option row->byte map is reversed (11 bytes, sound rows proven)', () => {
  // Reversal: `.analysis/rop4/spec-content/options.md` — FileSystem option
  // struct `FS+0x12+i` == Option record `+i` == `Option+0x90+i` mirror.
  assert.equal(ROP4_OPTION_BYTES.length, 11);
  const byFs = new Map(ROP4_OPTION_BYTES.map((b) => [b.fs, b]));
  // BGM/SFX on-off bytes: range {0,1}, default 1, separate writers.
  assert.deepEqual(
    [byFs.get(0x13).rec, byFs.get(0x13).def, byFs.get(0x13).range],
    [0x01, 1, [0, 1]],
  );
  assert.deepEqual(
    [byFs.get(0x14).rec, byFs.get(0x14).def, byFs.get(0x14).range],
    [0x02, 1, [0, 1]],
  );
  assert.match(byFs.get(0x13).writer, /check01_sound_bg/);
  assert.match(byFs.get(0x14).writer, /check07_sound_ef/);
  // Row linkage: all 5 rows proven against Option::SetOptionFrame @0xbe76c + onReleasedComponent @0xbee4c
  // (replayed under Unicorn in tests/rop4-parity-ui-option.test.js).
  assert.deepEqual(ROP4_OPTION_ROWS[0].bytes, [0x12, 0x13, 0x14]);
  assert.equal(ROP4_OPTION_ROWS[0].bytesProven, true);
  assert.deepEqual(ROP4_OPTION_ROWS[1].bytes, [0x16, 0x17, 0x18]);
  assert.equal(ROP4_OPTION_ROWS[1].bytesProven, true);
  assert.deepEqual(ROP4_OPTION_ROWS[2].bytes, [0x1a, 0x1b, 0x1c]);
  assert.equal(ROP4_OPTION_ROWS[2].bytesProven, true);
  assert.deepEqual(ROP4_OPTION_ROWS[3].bytes, [0x15]);
  assert.equal(ROP4_OPTION_ROWS[3].bytesProven, true);
  assert.deepEqual(ROP4_OPTION_ROWS[4].bytes, [0x19]);
  assert.equal(ROP4_OPTION_ROWS[4].bytesProven, true);
  // optionRow carries the record + handler cite.
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  const row = flow.optionRow(0);
  assert.deepEqual(row.bytes, [0x12, 0x13, 0x14]);
  assert.match(row.via, /0xbee4c/);
  assert.throws(() => flow.optionRow(5), /unknown row/);
});

test('rop4 titleflow: sound-row toggle writes record bytes 1/2 with the native {0,1} gate', async () => {
  const { ROP4_OPTION_DEFAULTS } = await import("../../../src/packs/rop4/application/save.js");
  const { ROP4_OPTION_BGM_REC_OFFSET, ROP4_OPTION_SFX_REC_OFFSET } = await import("../../../src/packs/rop4/presentation/ui/audio-host.js");
  // Three spellings of the same lanes stay pinned together.
  assert.equal(ROP4_OPTION_BGM_INDEX, 0x01);
  assert.equal(ROP4_OPTION_SFX_INDEX, 0x02);
  assert.equal(ROP4_OPTION_ROW_COUNT, 11);
  assert.equal(ROP4_OPTION_BGM_INDEX, ROP4_OPTION_BGM_REC_OFFSET);
  assert.equal(ROP4_OPTION_SFX_INDEX, ROP4_OPTION_SFX_REC_OFFSET);
  assert.equal(ROP4_OPTION_DEFAULTS[ROP4_OPTION_BGM_INDEX], 1);
  assert.equal(ROP4_OPTION_DEFAULTS[ROP4_OPTION_SFX_INDEX], 1);

  const muted = toggleRoP4SoundOption([...ROP4_OPTION_DEFAULTS], 'bgm');
  assert.equal(muted[ROP4_OPTION_BGM_INDEX], 0, 'BGM toggle flips record byte 1 (comp-8 frame 0 @0xbf3ac)');
  assert.equal(muted[ROP4_OPTION_SFX_INDEX], 1, 'SFX byte untouched by the BGM toggle');
  const back = toggleRoP4SoundOption(muted, 'bgm');
  assert.deepEqual(back, [...ROP4_OPTION_DEFAULTS], 'toggle twice restores the row');
  const sfxMuted = toggleRoP4SoundOption([...ROP4_OPTION_DEFAULTS], 'sfx');
  assert.equal(sfxMuted[ROP4_OPTION_SFX_INDEX], 0, 'SFX toggle flips record byte 2 (comp-8 frame 1 @0xbf430)');

  // Range gates: the writers only produce {0,1}, so anything else throws.
  assert.throws(() => toggleRoP4SoundOption([...ROP4_OPTION_DEFAULTS], 'level'), /bgm.*sfx/);
  assert.throws(() => toggleRoP4SoundOption([2, 5, 1, 1, 1, 1, 1, 0, 2, 1, 1], 'bgm'), /native \{0,1\}/);
  assert.throws(() => toggleRoP4SoundOption([1, 1], 'bgm'), /11-byte/);
  assert.throws(() => setRoP4OptionByte([...ROP4_OPTION_DEFAULTS], 1, 2), /native range 0\.\.1/);
  assert.deepEqual(
    setRoP4OptionByte([...ROP4_OPTION_DEFAULTS], 0, 4).slice(0, 1),
    [4],
    'level byte keeps its native 0..4 range (writer caps @0xbf0ac/@0xbf3f8)',
  );
  assert.throws(() => setRoP4OptionByte([...ROP4_OPTION_DEFAULTS], 0, 5), /native range 0\.\.4/);
  assert.throws(() => setRoP4OptionByte([...ROP4_OPTION_DEFAULTS], 11, 1), /unknown option index/);
  assert.deepEqual(sanitizeRoP4OptionRow([...ROP4_OPTION_DEFAULTS]), [...ROP4_OPTION_DEFAULTS]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-vm-skip-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-vm-skip-faithful", async () => {
// Skip fast-forward timing and StopSkip ops, pinned to the native EventMgr (real Process+TickEvent under unicorn):
// one MovieSkip/TickMovie release per frame (doScript exits at @0xa0184 after an op returned 0), op20 slot @0x87a38
// and op26 @0x8b200 call StopSkip (@0x7e72c) before parking.


const DIMS = new Map([[0, { w: 275, h: 206 }]]);

function run(funcHex, skipAt, frames = 40) {
  const map = {
    id: 920, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s.loadMap(920);
  const ops = [];
  let frame = 0;
  const orig = s.execute.bind(s);
  s.execute = (e, ins) => { ops.push([frame, ins.opcode]); return orig(e, ins); };
  if (skipAt === 'pre') s.setSkipEvent(true);
  s.dispatchEvent(255, 1);
  if (skipAt === 0) s.setSkipEvent(true);
  for (let f = 1; f <= frames; f += 1) {
    if (s.wait === null && s.funcQueue.length === 0) break;
    frame = f;
    s.tick();
    if (skipAt === f) s.setSkipEvent(true);
  }
  return ops;
}

test('skip: a yield op created while draining is not released in the same frame (native [0,33],[1,33],[2,17],[2,17])', () => {
  assert.deepEqual(run('2101211111' + '11', 'pre'), [[0, 33], [1, 33], [2, 17], [2, 17]]);
});

test('skip: op17 after op16(10)+op33 runs one frame after op33, whenever the skip byte lands', () => {
  const frameOfFirst17 = (at) => run('100a21011111' + '11', at).find((o) => o[1] === 17)[0];
  const frameOf33 = (at) => run('100a21011111' + '11', at).find((o) => o[1] === 33)[0];
  for (const at of [0, 1, 2, 3]) assert.equal(frameOfFirst17(at) - frameOf33(at), 1, `skip after frame ${at}`);
  assert.deepEqual([0, 1, 2, 3].map((at) => frameOfFirst17(at)), [2, 3, 4, 5]);
});

test('op20 StopSkips: the following 5-frame wait is honoured under an entry skip flag (native [0,20],[1,16],[6,17],[6,17])', () => {
  assert.deepEqual(run('140701000410051111', 'pre'), [[0, 20], [1, 16], [6, 17], [6, 17]]);
});

test('op26 StopSkips: the skip flag is cleared when the gameover wait parks', () => {
  const map = {
    id: 920, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '1a' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s.loadMap(920);
  s.setSkipEvent(true);
  s.dispatchEvent(255, 1);
  assert.equal(s.wait, 'gameover');
  assert.equal(s.skipping, false);
});

test('a queued EMPTY function chunk runs the whole function bank (Interpreter::doEvent @0x9fc94, getToken @0x9fa74 returns NULL for start == end)', () => {
  const map = {
    id: 921, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2101' + '11' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s.loadMap(921);
  const ops = [];
  const orig = s.execute.bind(s);
  s.execute = (e, ins) => { ops.push(ins.opcode); return orig(e, ins); };
  s.dispatchEvent(255, 1); // cond chunk 1 queues function 0 = the empty chunk
  for (let f = 0; f < 6 && (s.wait !== null || s.funcQueue.length > 0); f += 1) s.tick();
  assert.deepEqual(ops, [33, 17]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-vm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-vm", async () => {
/** GAME-PACK 4 (RoP4) VM tests: the 121-op route table + wave-2 dispatch.
 *
 * Proves the pack-scoped RoP4 execution layer WITHOUT touching games 1/2/3,
 * vm.js, the registry, or the committed RoP4 decoders:
 *  - the 121-entry route table is complete (every opcode carries its native
 *    `EventMgr::onFunction @0x8add8` case address; widths match the frozen
 *    geometry; 96 ops run, 25 fail closed with the case address named).
 *  - the condition evaluator covers 15 of the 19 codes over real shapes
 *    (cond-3 triple fingerprinted `(22,-1,-1)` from the corpus); the rest —
 *    including zero-site codes 12/13/16/17 — halt with their
 *    `EventMgr::onCondition @0x8ba6c` case address named (cond 1,
 *    charSwitchEq, runs despite zero sites: it is op110's read-back path,
 *    covered synthetically in rop4-switch.test.js).
 *  - DRIVEN OVER REAL SCENE-0 DATA: the Band-B opening entry (C0, a cond-0
 *    `getBuyItem` branch) dispatches F0 (op90 fire-and-forget + op80 scene
 *    transition arming pendingMapId 163), parks on the exact one-frame
 *    `yield` wait (TickMovie DEFAULT @0x86d30 releases it), and the tick
 *    consumes the transition (arrival halts on the unloaded destination);
 *    a first event
 *    (C1 -> F2, the inert op17) dispatches and drains; the C6 multi-func
 *    dispatch runs the new audio head (op109) then fails closed naming the
 *    next unimplemented op (op114 @0x8b3fc, SetSwitch family).
 *  - DRIVEN OVER REAL SCENE-163 (HUB) DATA: the entry (C0 -> F0) runs op90
 *    + op108[stop] + op28[hero 1] + op110[0,1,1] (char-switch 1 := 1),
 *    yields one frame, releases into op16[5]'s delay, then parks op97's
 *    palette tone (SetPTone @0x7de60, +0x764 busy) with the audited cells
 *    and releases on its exact tick into the op77 yields — the full F0
 *    drive to the op35 hold lives in rop4-wait.test.js.
 *  - DRIVEN OVER REAL SCENE-149 DATA: C8 (event 146) runs F5 end to end
 *    (op109 + op1 + op91[FadeInOut] + op16[5] + op80[79]) and arms the hop
 *    to scene 79.
 *  - DRIVEN OVER REAL SCENE-64 DATA: the entry (C0 -> F0, a lone op73
 *    dialogue) parks on the `dialogue` wait with the scene bank's string 0
 *    decoded byte-exact (NUL-terminated CP949, independently re-decoded from
 *    the served hex); tick stays parked; advanceDialogue releases to idle.
 *  - the text/dialogue family (SetTextScript @0x89ec8, case @0x8b04c):
 *    per-op string-id operands fingerprinted from the guest + corpus
  *    adjacency, non-display members (op75 icon, op79 params) yield one frame
  *    per their TickMovie DEFAULT routing, and the zero-site non-text
  *    members of 55-79 (62/70) stay fail-closed with their case address
  *    named (cutin-counter 64 and face-release 68 run since the
  *    lastmile/tier2 landings; battle 59/60 run since the battle86 landing,
  *    covered in rop4-battle.test.js).
 * No invented scenes for the driven paths; everything else is synthetic
 * minimal banks for single-op/single-cond units (unit string banks reuse the
 * real scene-64 served bytes).
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));

function loadFixture() {
  return JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
}

/** Real Band-B scene as a session map record (image 0 = default dims). */
function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

/** Synthetic single-chunk map for isolated op/cond units. */
function synthMap(id, funcHex, condHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function scene0Session() {
  const scenario = loadRoP4Scenario(loadFixture());
  return { scenario, session: freshSession([sceneMap(scenario.byScene.get(0))]) };
}

function scene64Session() {
  const scenario = loadRoP4Scenario(loadFixture());
  return { scenario, session: freshSession([sceneMap(scenario.byScene.get(64))]) };
}

/** Synthetic single-op map reusing the REAL scene-64 string bank bytes. */
function textUnitMap(id, funcHex) {
  const scenario = loadRoP4Scenario(loadFixture());
  const bank = scenario.byScene.get(64).strings;
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: bank,
  };
}

/**
 * Byte-exact bank proof: the entry MUST be NUL-terminated CP949 with no
 * interior NUL (neither the catalog `[u8 len]` framing nor UTF-16BE), decoded
 * here independently from the served hex — never inherited from entry.text.
 */
function decodeBankEntryExact(entry) {
  const bytes = Uint8Array.from(Buffer.from(entry.hex, 'hex'));
  const nul = bytes.indexOf(0);
  assert.equal(nul, bytes.length - 1, `string ${entry.id}: NUL-terminated, no interior NUL`);
  const decoded = new TextDecoder('euc-kr', { fatal: true }).decode(bytes.subarray(0, nul));
  assert.equal(decoded, entry.text, `string ${entry.id}: served text is the strict CP949 decode`);
  return decoded;
}

test('rop4 route table: 121 ops, widths match, 106 run, rest fail closed by address', () => {
  assert.equal(ROP4_FUNCTION_ROUTES.length, 121);
  assert.equal(assertRoP4RouteWidths(FUNCTION_WIDTHS_ROP4), true);
  // Spot-check native case addresses from the @0x8add8 jump-table extraction.
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(17), 0x8b020); // inert continue
  assert.equal(at(26), 0x8b1fc); // gameOverArgless
  assert.equal(at(90), 0x8b2e4); // screen-effect fire-and-forget
  assert.equal(at(108), 0x8b594); // SetParam1 family (BGM stop/play)
  assert.equal(at(109), 0x8b594); // SetParam1 family (effect sound)
  assert.equal(at(28), 0x8b4f8); // SetHeroChar
  assert.equal(at(7), 0x8b594); // SetParam1 family (flash light)
  assert.equal(at(80), 0x8b32c); // s16 store + yield
  assert.equal(at(111), 0x8b770); // SetSwitch family (endingUnlock routing)
  assert.equal(at(33), 0x8b84c); // menu-flag triple + yield
  assert.equal(at(35), 0x8b7fc); // reserved no-op + unconditional yield
  assert.equal(at(88), 0x8b2e4); // SetScreenEffect family (map reverse, fire-and-forget)
  assert.equal(at(89), 0x8b2fc); // SetScreenEffect family (cover in/out)
  assert.equal(at(91), 0x8b46c); // SetScreenEffect-91 (fade in/out)
  assert.equal(at(92), 0x8b2fc); // SetScreenEffect family (flash)
  assert.equal(at(94), 0x8b2fc); // SetScreenEffect family (k=12 UI-flag effect, one-frame yield)
  assert.equal(at(102), 0x8b2fc); // SetScreenEffect family (k=20 camera effect, IsEffOn collapse)
  assert.equal(at(97), 0x8b2fc); // SetScreenEffect family (palette tone)
  assert.equal(at(95), 0x8b2fc); // SetScreenEffect family (screen tail k=13)
  assert.equal(at(101), 0x8b2fc); // SetScreenEffect family (shake)
  assert.equal(at(112), 0x8b4c8); // SetSwitch family (event-bit routing)
  assert.equal(at(73), 0x8b04c); // SetTextScript family (dialogue)
  assert.equal(at(74), 0x8b04c); // SetTextScript family (popup dialogue)
  assert.equal(at(75), 0x8b04c); // SetTextScript case, icon (no display)
  assert.equal(at(79), 0x8b04c); // SetTextScript case, line params (no display)
  assert.equal(at(59), 0x8b028); // BattleEnd (NOT text)
  assert.equal(at(60), 0x8b3c0); // BattleStart (NOT text)
  assert.equal(at(68), 0x8b3b0); // face release (NOT text)
  assert.equal(at(65), 0x8b27c); // counted wait (NOT text)
  assert.equal(at(19), 0x8b15c); // SetEffectImage family (sprite-slot patch)
  assert.equal(at(21), 0x8b15c); // SetEffectImage family (double sprite load)
  assert.equal(at(49), 0x8b0b4); // InsertItem direct (Item::Store + CONTINUE, no popup)
  assert.equal(at(22), 0x8b1a8); // camera work
  assert.equal(at(23), 0x8b17c); // ChangeFrame slot 2 + yield
  assert.equal(at(24), 0x8b238); // ChangeEventCostume + yield
  assert.equal(at(82), 0x8b2fc); // SetScreenEffect family (blind, IsEffOn collapse)
  assert.equal(at(37), 0x8b788); // bit-flag store + continue
  assert.equal(at(116), 0x8b770); // SetSwitch family (param write)
  assert.equal(at(117), 0x8b3fc); // SetSwitch family (profile-bit routing)
  assert.equal(at(44), 0x8b594); // SetParam1 family (ins-timer program)
  assert.equal(at(43), 0x8b65c); // credits roll (StopSkip + LoadStaff)
  assert.equal(at(46), 0x8b0e0); // ins-timer duration program
  assert.equal(at(40), 0x8b770); // SetSwitch family (pass-char clear)
  const running = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op);
  assert.deepEqual(running, [
    0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12,
    13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49,
    50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 63, 64,
    65, 66, 67, 68, 69, 71, 72, 73, 74, 75, 76, 77,
    78, 79, 80, 81, 82, 88, 89, 90, 91, 92, 93, 94, 95, 97, 101, 102, 103,
    104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120,
  ]);
  assert.equal(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed').length, 15);
});

test('rop4 vm: op82 SetBlind arms the cover machine and parks (both flag arms)', () => {
  // `52 01 02 52 00 01` = op82(1,2) then op82(0,1): the two corpus arms
  // (scene 24 F14 + scene 102 F38 carry exactly this pair). Native slot
  // @0x88380 -> Camera::SetBlind @0xa749c: flag!=0 non-skip arms state 7
  // (@0xa7538-44, [+0xc1] := 1 @0xa7528), flag==0 stores [+0xc2] := 0
  // (@0xa750c) then arms state 8 (@0xa7524-30); both converge @0xa74d8 on
  // [+0xbe] := 0, [+0xbc] := u8(t1), [+0xbb] := t1 > 0x14 ? 1 : 20/t1
  // (@0xa74e8/@0xe09dc). TickMovie-82 -> @0x87194 (IsEffOn poll-park, H1
  // `camera-effect-ops-collapse`: the park is MODELLED) and the state-3/5-8
  // countdown @0xa8950/@0xa8d28 walks ONE pump per parked frame (the hold
  // arm `bl @0xa85d8 @0x871c4`). The `b @0xa85d8 @0x9688c` tail is in
  // `GameFrame::Process @0x9678c` STATE 3 only: an event script is state 2
  // (`CheckAndDoEvent @0x88f08` SetGFState(2), Process returns at @0x967d8
  // after `EventMgr::Process`), so it never adds a second pump. Frame
  // numbers proven against the real EventMgr::onFunction/TickMovie/
  // TickEvent under unicorn (rop4-vm-cpu.py events, 'op82-chain'): op82(1,2)
  // at frame 0, op82(0,1) at frame 4, event ends at frame 7. The terminus
  // writes `covered` (@0xa897c-90: state 7 sets, state 8 clears) +
  // SetCameraEffOff @0xa7114, released on the NEXT TickMovie entry.
  const session = freshSession([synthMap(920, '520102520001', '00')]);
  session.enterMap(920);
  assert.equal(session.snapshot().wait, 'camera', 'op82 parks on IsEffOn');
  const cam = session.game.cameraFx4;
  assert.deepEqual([cam.state, cam.count, cam.effOn, cam.step, cam.zoomPhase, cam.covered],
    [7, 2, 1, 10, 0, 0], 'blind-on arms state 7 with the t1 envelope');
  session.tick(); // one pump per frame: count 2 -> 1, still armed
  assert.deepEqual([cam.state, cam.count, cam.effOn], [7, 1, 1]);
  session.tick(); // count 1 -> 0
  assert.deepEqual([cam.state, cam.count, cam.effOn], [7, 0, 1]);
  session.tick(); // third pump lands the terminus: covered := 1 + effOff
  assert.deepEqual([cam.state, cam.effOn, cam.covered], [0, 0, 1], 'state-7 terminus sets covered');
  session.tick(); // release -> op82(0,1): covered pre-write @0xa750c, state 8 armed
  assert.deepEqual([cam.state, cam.count, cam.effOn, cam.step, cam.covered],
    [8, 1, 1, 20, 0], 'blind-off pre-writes covered and arms state 8');
  session.tick(); // count 1 -> 0
  assert.deepEqual([cam.state, cam.count, cam.effOn], [8, 0, 1]);
  session.tick(); // terminus: state 8 clears covered + effOff
  assert.deepEqual([cam.state, cam.effOn, cam.covered], [0, 0, 0]);
  assert.equal(session.snapshot().wait, 'camera', 'the release is the NEXT TickMovie entry');
  session.tick(); // release -> chunk EOF drains to idle (frame 7, the native end)
  assert.equal(session.snapshot().wait, null);
  const fx = session.effects.filter((e) => e.opcode === 82);
  assert.equal(fx.length, 2, 'both op82 sites record');
  assert.deepEqual([fx[0].blind, fx[0].arg, fx[0].via], [true, 2, 'SetBlind']);
  assert.deepEqual([fx[1].blind, fx[1].arg, fx[1].via], [false, 1, 'SetBlind']);
});

test('rop4 vm: op24 ChangeEventCostume records and yields one frame', () => {
  // `18 07 02 04 04 04` = op24(7,2,4,4,4) (scene 58 F0 domain). Native case
  // @0x8b238 -> GameData::ChangeEventCostume @0x91040, `mov r5,#0`
  // unconditional yield; TickMovie-24 -> DEFAULT @0x86d30 releases next tick.
  // Readers are costume sprite loaders only (no cond/TickMovie/op reader):
  // effect, banked no pixel.
  const session = freshSession([synthMap(921, '180702040404', '00')]);
  session.enterMap(921);
  assert.equal(session.snapshot().wait, 'yield', 'op24 yields exactly one frame');
  const fx = session.effects.find((e) => e.opcode === 24);
  assert.ok(fx, 'op24 records its costume effect');
  assert.deepEqual([fx.slot, fx.mode, fx.a, fx.b, fx.c, fx.via], [7, 2, 4, 4, 4, 'ChangeEventCostume']);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie DEFAULT releases op24');
});

test('rop4 vm: op23 ChangeFrame slot 2 yields one frame', () => {
  // `17` = op23() (scene 20 F22, argless). Native case @0x8b17c: StopSkip +
  // ChangeFrame(2, 0xd) @0x97bc8 (the op42-audited callee, slot byte 2 vs
  // op42's 5/6), `mov r5,#0` unconditional yield; TickMovie-23 -> DEFAULT
  // @0x86d30 releases next tick.
  const session = freshSession([synthMap(922, '17', '00')]);
  session.enterMap(922);
  assert.equal(session.snapshot().wait, 'yield', 'op23 yields exactly one frame');
  const fx = session.effects.find((e) => e.opcode === 23);
  assert.ok(fx, 'op23 records its frame effect');
  assert.deepEqual([fx.slot, fx.frame, fx.sub, fx.via], [2, 2, 13, 'ChangeFrame']);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie DEFAULT releases op23');
});

test('rop4 wait model: slots derived from the RoP4 guest, not copied', () => {
  // Latch +0xc8 (strh @0x8ade8 / TickMovie ldrh @0x86ae4), skip +0x7c5,
  // frame counter +0xc4 (arm @0x8b27c / dec @0x87104), gameover busy +0x141
  // (case 26 @0x870c0), tone busy +0x764 (arm @0x7de60 / TickMovie @0x86f10),
  // tone countdown +0x765 (ProcEvt @0x7e42c) and tone mode +0x768 (ProcEvt
  // dispatch), staff busy +0x77c (LoadStaff @0x83630 / TickMovie-43
  // @0x870b0) and screen gate +0x776 (op95 tail @0x7e790 / TickMovie-95
  // @0x86e4c) — none of RoP2's 0x4b4/slot-26 or RoP3's 0x5c9/slot-30.
  assert.deepEqual({ ...ROP4_WAIT_SLOTS }, {
    latch: 0xc8, skip: 0x7c5, frameCounter: 0xc4, gameOverBusy: 0x141,
    toneBusy: 0x764, toneCounter: 0x765, toneMode: 0x768,
    showTitleBusy: 0x18c, battleBusy: 0x320,
    staffBusy: 0x77c, screenGate: 0x776,
  });
});

test('rop4 entry: scene-0 C0 dispatches F0 (op90 + op80 transition to 163)', () => {
  const { session } = scene0Session();
  const snap = session.loadMap(0);
  // C0: cond-0 getBuyItem false on both arms (fresh buyItems) -> func 0.
  assert.equal(snap.mapId, 0);
  assert.equal(snap.wait, 'yield');
  assert.deepEqual(snap.queue, [{ id: 0, pc: 2, length: 2 }]);
  // op90[1,0,0,0,0] fired and continued; op80[163,0] is the scene transition
  // (native case @0x8b32c `strh [GOT+0x328]+2`, the ChangeLoadRes @0x96944
  // pending-scene cell): it arms pendingMapId and yields one frame.
  const kinds = session.effects.map((e) => e.type);
  assert.ok(kinds.includes('mapEnter'));
  const fx = session.effects.find((e) => e.type === 'screenEffect');
  assert.deepEqual([fx.opcode, fx.operands], [90, [1, 0, 0, 0, 0]]);
  const hop = session.effects.find((e) => e.type === 'transition');
  assert.deepEqual([hop.targetMapId, hop.via], [163, 'op80']);
  assert.equal(session.pendingMapId, 163);
  // The tick releases the TickMovie-DEFAULT one-frame yield, drains, and the
  // base postDrain consumes the transition: with only scene 0 loaded the
  // arrival halts naming the missing destination (consumption proved — the
  // session tried to enter 163, it did not stay in 0).
  assert.throws(() => session.tick(), /unknown map 163/);
});

function scene149Session() {
  const scenario = loadRoP4Scenario(loadFixture());
  return { scenario, session: freshSession([sceneMap(scenario.byScene.get(149))]) };
}

test('rop4 first event: C1 dispatches F16 (inert op17) and drains to idle', () => {
  // Scene 149's entry (C0) is empty, so the load settles to idle with no
  // transition armed — scene 0 cannot host this test (its entry always
  // transitions via op80, so no event can ever dispatch there past the
  // first tick; see tests/rop4-nav.test.js).
  const { scenario, session } = scene149Session();
  const entered = session.loadMap(149);
  assert.equal(entered.wait, null);
  assert.deepEqual(entered.queue, []);
  const map = session.mapsById.get(149);
  const chunk = map.conditions.chunks.find((c) => c.id === 1);
  const appended = session.evaluateAndQueue(map, chunk, 1);
  assert.deepEqual(appended.map((e) => e.id), [16]);
  assert.equal(scenario.byScene.get(149).functions.chunks[16].hex, '11');
  session.pump();
  const snap = session.snapshot();
  assert.equal(snap.wait, null);
  assert.deepEqual(snap.queue, []);
  assert.equal(snap.status, 'done');
});

test('rop4 first event: C8 dispatch runs F5 end to end, arming the hop to 79', () => {
  // Same relocation as above: scene 149 idles (empty C0), and its C8 arm
  // (cond-3 event 146 on) queues F5 (`6d1f...` = op109[31] + op1[1,8,2] +
  // op91[1,0,5] + op16[5] + op80[79]). The audio head RUNS (PlaySound
  // 0x652+31, then the movePos — op1 routes to `SetEvtSmoothCamera` arg5=1
  // @0x88c8c: cursorBusy [+0xc6] := 1 @0xa836c, CONTINUE per @0x8b020). The
  // op91 fade is NO LONGER collapsed (H1 `camera-effect-ops-collapse`):
  // SetFadeInOut @0xa7608 arms state 13 with pct [+0xe8] := 100 (in) and
  // rate [+0xe9] := -20 (`__aeabi_idiv(100,5)` negated @0xa76a0-0xa76b0),
  // and TickMovie-91 @0x87194 parks on IsEffOn until the walk @0xa8a8c
  // terminates (ONE pump per frame, the hold arm `bl @0x871c4`: the `b
  // @0x9688c` tail is GameFrame::Process state 3 only, and an event runs in
  // state 2 — `CheckAndDoEvent @0x88f08`). Then the delay drains and op80 arms
  // pendingMapId 79 — no halt anywhere in the chunk. Frames proven against the
  // real EventMgr under unicorn (rop4-vm-cpu.py events, 'c8-f5-scene149'):
  // op109/op1/op91 at frame 0, op16 at frame 7, op80 at frame 12.
  const { scenario, session } = scene149Session();
  session.loadMap(149);
  assert.equal(scenario.byScene.get(149).functions.chunks[5].hex, '6d1f010108025b0100051005504f00');
  setSwitchEvent(session.game, 146, 1);
  assert.equal(session.dispatchEvent(255, 8), true);
  assert.equal(session.snapshot().wait, 'camera', 'op91 arms the fade park (H1 models it)');
  assert.equal(session.game.cameraFx4.cursorBusy, 1, 'op1 @0xa836c raised IsCursorMoving');
  const snd = session.effects.find((e) => e.type === 'sound');
  assert.deepEqual([snd.opcode, snd.soundId, snd.via], [109, 0x652 + 31, 'PlaySound']);
  const mv = session.effects.find((e) => e.type === 'movePos');
  assert.deepEqual([mv.opcode, mv.operands], [1, [1, 8, 2]]);
  assert.equal(session.effects.find((e) => e.type === 'screenEffect').via, 'SetFadeInOut');
  for (let i = 0; i < 6; i += 1) {
    session.tick(); // fade walk: one pump per frame, the terminus lands on frame 6
    assert.equal(session.snapshot().wait, 'camera');
  }
  session.tick(); // frame 7: the release tick runs op16 (native TickMovie release + Interpreter::tick)
  assert.equal(session.snapshot().wait, 'delay', 'fade released; op16 armed the delay');
  for (let i = 0; i < 5; i += 1) session.tick();
  assert.equal(session.pendingMapId, 79);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'transition'),
    { type: 'transition', mapId: 149, targetMapId: 79, via: 'op80' },
  );
  // The tick consumes the transition: with only scene 149 loaded the
  // arrival halts naming the missing destination (consumption proved).
  assert.throws(() => session.tick(), /unknown map 79/);
});

test('rop4 op88: map-reverse effect records and continues (both flag arms)', () => {
  // Native ground: case @0x8b2e4 (`mov r1,r6; bl SetScreenEffect @0x87fec;
  // mov r5,#1` CONTINUE, pinned) via token slot k=6 @0x87f78 (width 1) into
  // the arm @0x882f4: `Camera::SetMapReverse((u8t0 == 1)) @0xa78c8` on the
  // camera object. TickMovie case 88 targets DEFAULT @0x86d30 (pinned): no
  // park, no bank (op90 fire-and-forget precedent). Corpus: 14 sites,
  // token0 in {0,1} (both arms covered here).
  for (const [hex, byte, reverse] of [['5801', 1, true], ['5800', 0, false]]) {
    const session = freshSession([synthMap(912, hex, '00')]);
    assert.equal(session.loadMap(912).wait, null);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'screenEffect'),
      {
        type: 'screenEffect', mapId: 912, opcode: 88, operands: [byte],
        reverse, via: 'SetMapReverse',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op92: flash effect arms the countdown and parks on IsEffOn (all corpus operands)', () => {
  // Native ground: case @0x8b2fc (skip-flag yield, pinned) via token slot
  // k=10 @0x87f88 (width 2) into the arm @0x8823c:
  // `Camera::SetEffFlash(u8t0, s8t1) @0xa7554` on the camera object —
  // non-skip ONLY (@0xa7580 bne -> RETURN): state 3 (@0xa7584), flash mode
  // [+0xba] := s8(t1) @0xa7590, busy [+0xc1] := 1 @0xa7594, countdown
  // [+0xbc] := u8(t0) @0xa7598. TickMovie case 92 -> @0x87194 IsEffOn poll
  // (pinned) — the park is MODELLED (H1 `camera-effect-ops-collapse`): the
  // shared countdown @0xa8950/@0xa8d28 walks ONE pump per parked frame
  // (hold arm `bl @0x871c4`; the `b @0x9688c` tail is GameFrame::Process
  // state 3 only, an event is state 2 — CheckAndDoEvent @0x88f08) and
  // terminates with SetCameraEffOff, released on the next TickMovie entry:
  // the event ends on frame count+2 (real EventMgr under unicorn,
  // rop4-vm-cpu.py ops/events: op92[2,1] 4, op92[5,x] 7); state 3 writes NO
  // covered flag (@0xa897c-90 arms 5-8 only). Corpus: 42 sites over
  // {(2,1),(5,1),(5,0)}.
  for (const [hex, flash, arg1] of [['5c0201', 2, 1], ['5c0501', 5, 1], ['5c0500', 5, 0]]) {
    const session = freshSession([synthMap(913, hex, '00')]);
    assert.equal(session.loadMap(913).wait, 'camera', 'op92 arms the flash ramp');
    const cam = session.game.cameraFx4;
    assert.deepEqual([cam.state, cam.effOn, cam.count, cam.flashMode], [3, 1, flash, arg1]);
    let frames = 0;
    while (session.snapshot().wait === 'camera' && frames < 8) { session.tick(); frames += 1; }
    assert.equal(session.snapshot().wait, null, `countdown ${flash} drains and releases`);
    assert.equal(frames, flash + 2, `parked ${frames} frames for count ${flash} (native: count + 2)`);
    assert.deepEqual([cam.state, cam.effOn, cam.covered], [0, 0, 0], 'state 3 never touches covered');
    assert.deepEqual(
      session.effects.find((e) => e.type === 'screenEffect'),
      {
        type: 'screenEffect', mapId: 913, opcode: 92, operands: [flash, arg1],
        flash, arg1, via: 'SetEffFlash',
      },
    );
  }
});

test('rop4 op19: sprite-slot patch records the SetEffectImage effect and yields one frame', () => {
  // Native ground: shared SetEffectImage @0x87a0c entry (case @0x8b15c),
  // slot 1 @0x87ad0: GetFuncByteToken(3), `bl @0x7de24(s8 t0, s8 t1, s8 t2)`
  // (conditional slot-param patch, no VM reader — effect-class), return 0
  // -> `mov r5,#0` unconditional yield; TickMovie case 19 -> DEFAULT
  // @0x86d30 (both pinned). Corpus scene-bank pairs, e.g. scene 86 chunk 0
  // `19(3,1,0) 19(3,2,0)` ahead of the op105 select.
  for (const [hex, slot, a, b] of [['13030100', 3, 1, 0], ['130f0200', 15, 2, 0], ['13060401', 6, 4, 1]]) {
    const session = freshSession([synthMap(914, hex, '00')]);
    assert.equal(session.loadMap(914).wait, 'yield');
    assert.deepEqual(
      session.effects.find((e) => e.type === 'effectImage'),
      {
        type: 'effectImage', mapId: 914, opcode: 19, operands: [slot, a, b],
        slot, a, b, via: 'SetEffectImage19',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op22: camera work yields the honest one-frame TickMovie-22 park', () => {
  // Native ground: case @0x8b1a8 (width 3): StopSkip @0x7e72c,
  // GetFuncByteToken(3), `bl @0x89224(s8 t0, u8 t1, u8 t2)` (camera block
  // 0x7b4..0x7bc + camera-object dispatch), yield `ldrb r5,[evmgr+#0x7c5]`;
  // TickMovie case 22 @0x870e0 holds while [ev+#0x7ba] != 0 (pinned). H1
  // `camera-effect-ops-collapse` models the park to its exact in-port
  // length: @0x89264 arms [+0x7ba] := 0xff, but every dispatch-time path
  // reaches @0x88f1c, which clears it SYNCHRONOUSLY (@0x7ffcc/@0x7ffd8);
  // StopSkip already ate the skip flag, so the epilogue yields and
  // TickMovie-22 samples the CLEARED byte -> a one-frame `yield`, released
  // by the next TickMovie DEFAULT resume (@0x86d30). The old same-tick
  // continue ate that frame. Corpus: all 5 sites (scene 48 F3 wall + scene 89).
  // [rop4-parity-saves] @0x89224 IS EventMgr::SetEpBuyPop(s8 part, short ev, short ev2): the camera effect carries the part-select
  // verdict (`epBuy`): part 0 (`beq @0x89304`, @0x89274) always runs the event (RunEpBuyEvent @0x88f1c = StopScript +
  // CheckAndDoEvent(-1, ev)); a part > 0 needs its buy flag (GetBuyItem(2, part - 1) @0x892dc), which a fresh install lacks, so the
  // purchase popup (the retired online store) is only the recorded effect and nothing dispatches.
  for (const [hex, mode, a, b] of [['16000306', 0, 3, 6], ['16010406', 1, 4, 6], ['16020506', 2, 5, 6], ['16020102', 2, 1, 2]]) {
    const session = freshSession([synthMap(915, hex, '00')]);
    assert.equal(session.loadMap(915).wait, 'yield', 'op22 yields the TickMovie-22 sample frame');
    assert.equal(session.game.cam22Busy4, 0, '@0x88f1c cleared the busy byte synchronously');
    const bought = mode === 0;
    assert.deepEqual(
      session.effects.find((e) => e.type === 'cameraEffect'),
      {
        type: 'cameraEffect', mapId: 915, opcode: 22, operands: [mode, a, b],
        mode, a, b, via: 'CameraWork22', epBuy: { part: mode, event: a, bought },
      },
    );
    const goto = session.effects.find((e) => e.via === 'RunEpBuyEvent' && e.type === 'eventGoto');
    assert.equal(Boolean(goto), bought, 'only the always-open part 0 runs its event; unbought parts open the (retired) purchase popup');
    if (goto) assert.deepEqual([goto.eventId, goto.trigger], [a, 255], 'CheckAndDoEvent(-1, ev) = trigger 0xFF');
    assert.equal(session.skipping, false);
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op37: bit-flag store records the effect and continues (both on/off arms)', () => {
  // Native ground: case @0x8b788 (width 2): GetFuncByteToken(2),
  // `bl @0x900bc([gd+0x90], u8 t0, u8 t1 != 0)` (ALWAYS the @0x8fea8
  // bitfield-bit set; plus the @0x90080 flag byte iff on and 0 <= t0 <= 4 —
  // no VM reader anywhere, effect-class), `mov r5,#1` CONTINUE; TickMovie
  // case 37 -> DEFAULT @0x86d30, never consulted (both pinned). Scene 53
  // chunk-3 arms, e.g. `37(4,1) 37(2,1) 37(1,1) 37(5,0)`.
  for (const [hex, index, on] of [['250401', 4, true], ['250201', 2, true], ['250101', 1, true], ['250500', 5, false], ['250300', 3, false]]) {
    const session = freshSession([synthMap(916, hex, '00')]);
    assert.equal(session.loadMap(916).wait, null);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'bitFlag'),
      {
        type: 'bitFlag', mapId: 916, opcode: 37, operands: [index, on ? 1 : 0],
        index, on, via: 'op37',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op16: counted frame wait parks delay and ticks down exactly', () => {
  const session = freshSession([synthMap(90, '1003', '00')]);
  const snap = session.loadMap(90);
  assert.equal(snap.wait, 'delay');
  assert.equal(session.delayTicks, 3);
  assert.equal(session.game.frameDelay4, 3);
  session.tick();
  assert.equal(session.delayTicks, 2);
  session.tick();
  session.tick();
  const idle = session.snapshot();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
});

test('rop4 op26: argless gameover parks the typed gameover wait', () => {
  const session = freshSession([synthMap(91, '1a', '00')]);
  const snap = session.loadMap(91);
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null });
  assert.equal(session.effects.filter((e) => e.type === 'gameover').length, 1);
  // Resolution is mapped (never RoP1 kinds — op26 is argless): the host verb
  // models `FreeGameOver @0x809a0` (busy +0x141 := 0xFF, column cleared) and
  // resumes the same chunk. A lone op26 chunk has no scripted tail, so the
  // release drains the queue to idle with no ending effect.
  assert.deepEqual(session.gameoverHold, { column: 0, frame: 0, busy: 0x00 });
  const out = session.resolveGameOver();
  assert.deepEqual(session.gameoverHold, { column: 0, frame: 0, busy: 0xff });
  assert.equal(session.effects.filter((e) => e.type === 'gameoverResolve').length, 1);
  assert.equal(session.effects.filter((e) => e.type === 'ending').length, 0);
  assert.equal(out.wait, null);
  assert.deepEqual(out.queue, []);
  // Outside the hold the verb fails closed, never a silent no-op.
  assert.throws(() => session.resolveGameOver(), /not waiting for game over/);
});

test('rop4 op111: ending unlock writes the profile bit + quicksave seam, then yields', () => {
  const session = freshSession([synthMap(92, '6f05', '00')]);
  const snap = session.loadMap(92);
  assert.equal(snap.wait, 'yield');
  assert.equal(getSwitchEnd(session.getProfile(), 5, ROP4_ENDING_LAYOUT), 1);
  const ending = session.effects.find((e) => e.type === 'ending');
  assert.deepEqual([ending.endingId, ending.isNew], [5, true]);
  assert.ok(session.effects.some((e) => e.type === 'profileSave'));
  assert.ok(session.effects.some((e) => e.type === 'quicksavePrompt'));
  const idle = session.tick();
  assert.equal(idle.wait, null);
  // Out-of-namespace ending ids halt instead of unlocking a neighbour bit.
  const bad = freshSession([synthMap(93, '6fff', '00')]);
  assert.throws(() => bad.loadMap(93), /op111 ending id 255/);
});

test('rop4 conds: getBuyItem / triple / endBit / haveItem / useItemEq / hardFalse', () => {
  const { session } = scene0Session();
  session.loadMap(0);
  const cond = (code, operands) => session.evaluateCondition({ code, operands: Uint8Array.from(operands), offset: 0 }, 0);
  assert.equal(cond(0, [0]), false); // operand 0 -> false (@0x8bbc4 beq)
  assert.equal(cond(0, [2]), false); // fresh flags
  assert.equal(cond(15, []), false); // hardFalse IS the default epilogue
  // defaultSwTriple (22,-1,-1): the corpus shape; -1 arms ignored.
  assert.equal(cond(3, [22, 0, 255, 255, 255, 255]), false);
  setSwitchEvent(session.game, 22, 1);
  assert.equal(cond(3, [22, 0, 255, 255, 255, 255]), true);
  // endBit: out-of-layout ids are false, never a neighbour read.
  assert.equal(cond(5, [40]), false);
  assert.equal(cond(5, [0]), false);
  setSwitchEndOn(session.getProfile(), 0, ROP4_ENDING_LAYOUT);
  assert.equal(cond(5, [0]), true);
  // haveItem over the shared inventory.
  assert.equal(cond(6, [7]), false);
  session.game.itemSlots.push(7);
  assert.equal(cond(6, [7]), true);
  // useItemEq gates on the armed item cursor (@0x8badc/@0x8be64).
  assert.equal(cond(14, [7]), false);
  session.game.cursorType = 1;
  session.game.useData = [7, -1, -1];
  assert.equal(cond(14, [7]), true);
  assert.equal(cond(14, [8]), false);
});

test('rop4 cond18: edge-map setter always true, out-of-range slots halt', () => {
  // Scene 149 idles on entry (empty C0), so no tick is needed and no
  // transition fires — scene 0's entry always transitions via op80.
  const { session } = scene149Session();
  session.loadMap(149);
  assert.equal(session.evaluateCondition({ code: 18, operands: Uint8Array.from([2, 1]), offset: 0 }, 0), true);
  assert.equal(session.game.edgeMap[2], 1);
  assert.throws(
    () => session.evaluateCondition({ code: 18, operands: Uint8Array.from([4, 1]), offset: 0 }, 0),
    /cond 18 edge slot 4/,
  );
});

test('rop4 entry dialogue: scene-64 C0 dispatches F0 (lone op73), parks byte-exact', () => {
  const { scenario, session } = scene64Session();
  const scene = scenario.byScene.get(64);
  assert.equal(scene.functions.chunks[0].hex, '49ff00');
  const snap = session.loadMap(64);
  // op73 [0xff, 0x00]: SetTextBox(string 0, mode 0) @0x8a0f0 -> park path
  // @0x8a118; TickMovie case 73 -> @0x86fc4 stays BUSY until the textbox
  // idles, so the port parks the shared `dialogue` wait.
  assert.equal(snap.wait, 'dialogue');
  assert.deepEqual(snap.queue, [{ id: 0, pc: 1, length: 1 }]);
  const entry = scene.strings.entries.find((e) => e.id === 0);
  const exact = decodeBankEntryExact(entry);
  assert.equal(session.dialogue.textId, 0);
  assert.equal(session.dialogue.rawText, exact);
  const fx = session.effects.find((e) => e.type === 'dialogue');
  assert.deepEqual([fx.opcode, fx.textId, fx.mode], [73, 0, 0]);
  assert.equal(fx.rawText, exact);
  assert.equal(fx.hex, entry.hex);
  // A tick stays parked (native TickMovie returns BUSY = 1); only the host
  // advance releases — never auto-advances.
  const parked = session.tick();
  assert.equal(parked.wait, 'dialogue');
  assert.deepEqual(parked.queue, [{ id: 0, pc: 1, length: 1 }]);
  assert.equal(session.dialogue.rawText, exact);
  const idle = session.advanceDialogue();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
});

test('rop4 text ops: per-op string-id operand routes to the same bank entry', () => {
  // Each row: [op, funcHex, expectedTextId]; the id-operand index is cited
  // per op in vm-rop4.js (SetTextScript slot bodies @0x89ec8 extent).
  const rows = [
    [55, '37000001', 1], // SetPrintAlphaLine: id = token byte 2
    [56, '3800000100', 1], // SetPrintAlphaLine: id = token byte 2
    [57, '390000010000', 1], // SetPrintAlphaLine: id = token byte 2
    [58, '3a00000000000100', 1], // BattleTwo: id = token byte 5
    [61, '3d0101', 1], // SetTextBox(token0, 2)
    [63, '3f000001', 1], // cutin + SetTextBox(token2, 0)
    [66, '42010001', 1], // WithFace -> SetTextBox(token2, 0)
    [67, '43080601', 1], // CenterFace -> SetTextBox(token2, 0)
    [69, '4500ff01', 1], // LoadCloseImage + SetTextBox(token2, 0)
    [71, '470101', 1], // SetTextBox(token0, 2), shared body with op61
    [72, '48020100', 1], // SetTextBox(token1, token0+5)
    [73, '49ff01', 1], // SetTextBox(token1, 0)
    [74, '4a0102', 1], // SetTextPopup(token0, token1, 4)
    [78, '4e01', 1], // SetTextBox(token0, 1)
  ];
  const { scenario } = scene64Session();
  const entry = scenario.byScene.get(64).strings.entries.find((e) => e.id === 1);
  const exact = decodeBankEntryExact(entry);
  for (const [op, hex, textId] of rows) {
    const session = freshSession([textUnitMap(100 + op, hex)]);
    const snap = session.loadMap(100 + op);
    assert.equal(snap.wait, 'dialogue', `op${op} parks dialogue`);
    assert.equal(session.dialogue.textId, textId, `op${op} reads string ${textId}`);
    assert.equal(session.dialogue.rawText, exact, `op${op} emits the byte-exact bank string`);
    const idle = session.advanceDialogue();
    assert.equal(idle.wait, null, `op${op} releases on advance`);
    assert.equal(idle.status, 'done');
  }
  // Out-of-range string ids halt instead of showing a neighbour string.
  const bad = freshSession([textUnitMap(200, '49ff63')]);
  assert.throws(() => bad.loadMap(200), /unknown string 99/);
});

test('rop4 text ops: skipping discards the text and keeps pumping', () => {
  const { scenario } = scene64Session();
  const bank = scenario.byScene.get(64).strings;
  const session = freshSession([{
    id: 201,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '49ff01' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: bank,
  }]);
  session.loadMap(201); // entry runs the inert op17, drains to idle
  assert.equal(session.snapshot().wait, null);
  session.setSkipEvent(true);
  // Native SetTextScript early-outs on the skip flag (@0x89f20 -> @0x8a008):
  // no park, the event drains in the same dispatch.
  assert.equal(session.dispatchEvent(255, 1), true);
  const snap = session.snapshot();
  assert.equal(snap.wait, null);
  assert.deepEqual(snap.queue, []);
  assert.equal(session.dialogue, null);
  const fx = session.effects.find((e) => e.type === 'dialogue');
  assert.deepEqual([fx.opcode, fx.textId, fx.via], [73, 1, 'skip']);
});

test('rop4 non-display text-range ops: op75 icon + op79 params yield one frame', () => {
  // Slot @0x8a0a4 tail-calls SetIconImg @0x8024c (no string, no park);
  // TickMovie case 75 -> DEFAULT @0x86d30 releases on the next tick.
  const icon = freshSession([textUnitMap(202, '4b0100030002')]);
  assert.equal(icon.loadMap(202).wait, 'yield');
  assert.equal(icon.effects.some((e) => e.type === 'iconImage'), true);
  assert.equal(icon.tick().wait, null);
  // Slot @0x8a078 stores line/paging params only; TickMovie case 79 ->
  // DEFAULT @0x86d30: same one-frame yield.
  const params = freshSession([textUnitMap(203, '4f0102')]);
  assert.equal(params.loadMap(203).wait, 'yield');
  assert.equal(params.effects.some((e) => e.type === 'textParams'), true);
  assert.equal(params.tick().wait, null);
});
test('rop4 fail-closed: zero-site conds and non-text 55-79 members name their address', () => {
  const { session } = scene0Session();
  session.loadMap(0);
  // Cond 16 (Map::SetBgiType map-reload arm, @0x8bb0c) has zero corpus sites: native-only width. (Cond 12 timerRemain
  // @0x8bde0 and cond 13 eventTrigger @0x8be44 run since the rop4-parity-vm audit, condfuzz-vector verified.)
  assert.throws(
    () => session.evaluateCondition({ code: 16, operands: new Uint8Array(6), offset: 0 }, 0),
    /unsupported condition code 16/,
  );
  // Zero-site non-text members of 55-79 stay fail-closed with the case address
  // named: face-out 62 and counter-only 70 (both @0x8b04c). Both have zero
  // corpus sites, so only their native read exists. (Op64 cutin-counter runs
  // since the lastmile landing — `cutin` wait, covered in
  // rop4-lastmile.test.js; op68 face-release @0x8b3b0 runs since the tier2
  // landing: effect-slot release + CONTINUE, covered in rop4-tier2.test.js;
  // battle 59/60 run since the battle86 landing, covered in
  // rop4-battle.test.js.)
  const closed = [
    ['3e', 62, '8b04c'],
    ['460001', 70, '8b04c'],
  ];
  for (const [hex, op, addr] of closed) {
    const s = freshSession([synthMap(300 + op, hex, '00')]);
    assert.throws(() => s.loadMap(300 + op), new RegExp(`unsupported function opcode ${op}.*${addr}`));
  }
});

test('rop4 op108: SetPlayBg stop/play/restore records the bgm effect and continues', () => {
  // Case @0x8b594 via SetParam1 @0x88708 (`cmp r4,#0x6c; beq @0x88838`):
  // `ldrsb r1,[evmgr+#0xd6]`, tail to SetPlayBg @0x83558; the shared
  // epilogue `mov r5,#1 @0x8b5a4` keeps pumping (TickMovie never consulted).
  // Corpus: 1462 sites (534 stop, ids 0..21, zero 100s — restore is
  // native-only but still decoded by the same three arms).
  const stop = freshSession([synthMap(310, '6cff', '00')]); // s8 -1 -> stop
  assert.equal(stop.loadMap(310).wait, null);
  assert.deepEqual(
    stop.effects.find((e) => e.type === 'bgm'),
    { type: 'bgm', mapId: 310, opcode: 108, operands: [255], bgmId: -1, mode: 'stop', via: 'SetPlayBg' },
  );
  const play = freshSession([synthMap(311, '6c06', '00')]); // hub-163 byte: play 6
  assert.equal(play.loadMap(311).wait, null);
  assert.deepEqual(
    play.effects.find((e) => e.type === 'bgm'),
    { type: 'bgm', mapId: 311, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  );
  const restore = freshSession([synthMap(312, '6c64', '00')]); // 100 -> restore
  assert.equal(restore.loadMap(312).wait, null);
  assert.equal(restore.effects.find((e) => e.type === 'bgm').mode, 'restore');
  for (const s of [stop, play, restore]) {
    assert.equal(s.snapshot().status, 'done');
    assert.deepEqual(s.snapshot().queue, []);
  }
});

test('rop4 op109: PlaySound records soundId u8+0x652 and continues', () => {
  // Case @0x8b594 via SetParam1 @0x88708 (`cmp r4,#0x6d; beq @0x8880c`):
  // `ldrb r1,[evmgr+#0xd6]; r1 += 0x652`, sound-manager object from
  // `[r3,#0xb0]`, tail-call PlaySound @0xc9574; `mov r5,#1` continues.
  // 4966 corpus sites over bytes 0..63.
  const session = freshSession([synthMap(313, '6d20', '00')]); // hub byte 32
  assert.equal(session.loadMap(313).wait, null);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'sound'),
    { type: 'sound', mapId: 313, opcode: 109, operands: [32], soundId: 0x652 + 32, via: 'PlaySound' },
  );
  assert.equal(session.snapshot().status, 'done');
});

test('rop4 op7: SetFlashLight records the camera flag and continues', () => {
  // Same @0x8b594 case (`cmp r4,#7; beq @0x8884c`): byte==1 selects the
  // flag (`cmp r1,#1; movne/mov eq @0x88858-60`) for Camera::SetFlashLight
  // @0xa78fc on the camera object; host-side only, `mov r5,#1` continues.
  // 33 corpus sites, domain {0,1}.
  const on = freshSession([synthMap(314, '0701', '00')]);
  assert.equal(on.loadMap(314).wait, null);
  assert.deepEqual(
    on.effects.find((e) => e.type === 'flashLight'),
    { type: 'flashLight', mapId: 314, opcode: 7, operands: [1], on: true, via: 'SetFlashLight' },
  );
  const off = freshSession([synthMap(315, '0700', '00')]);
  assert.equal(off.loadMap(315).wait, null);
  assert.equal(off.effects.find((e) => e.type === 'flashLight').on, false);
});

test('rop4 op28: SetHeroChar writes the hero byte and mirrors gd+0x1855', () => {
  // Case @0x8b4f8: `GetFuncByteToken(1)`, `ldrsb r1,[evmgr+#0xd6]`,
  // `mov r5,#1` CONTINUE, `GameData::SetHeroChar @0x901d8` (gd+0 := byte)
  // whose `InitUseChar @0x90020` tail mirrors it to gd+0x1855 — the cell
  // cond 9 reads (`ldrsb [g+0x90]+0x1855 @0x8bd44`). Both banks move.
  // 22 corpus sites, domain {0,1,2,4,6}.
  const session = freshSession([synthMap(316, '1c01', '00')]); // hub-163 byte
  assert.equal(session.loadMap(316).wait, null);
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'heroChar'),
    { type: 'heroChar', mapId: 316, opcode: 28, operands: [1], charId: 1, via: 'SetHeroChar' },
  );
  // The mirror is sign-extended through InitUseChar's ldrb/strb + cond 9's
  // ldrsb: a high byte stays negative on both banks.
  const neg = freshSession([synthMap(317, '1cfe', '00')]);
  neg.loadMap(317);
  assert.equal(neg.game.heroChar, -2);
  assert.equal(neg.game.contextByte, -2);
});

test('rop4 hub entry: scene-163 C0 runs F0 head into the first op97 tone', () => {
  // Real bytes: F0 opens `5a0100000000` (op90) + `6cff` (op108 stop) +
  // `1c01` (op28 hero 1) + `6e000101` (op110 [0,1,1]: char-switch 1 := 1,
  // SetSwitch number 0x6e -> @0x87e30, case @0x8b3fc, one-frame yield) +
  // `1005` (op16 delay 5) + `61...` (op97 [1,0,0,0,0,100,0,1]: SetPTone
  // @0x7de60 via slot @0x88070, case @0x8b2fc). The head parks the tone
  // with the audited cells (+0x764 busy, +0x765 countdown 1) and releases
  // on its exact tick into the op77 yields; the full F0 drive to the op35
  // hold lives in rop4-wait.test.js.
  const scenario = loadRoP4Scenario(loadFixture());
  const session = freshSession([sceneMap(scenario.byScene.get(163))]);
  assert.equal(
    scenario.byScene.get(163).functions.chunks[0].hex.slice(0, 28),
    '5a01000000006cff1c016e000101',
  );
  const snap = session.loadMap(163);
  assert.equal(snap.wait, 'yield');
  const kinds = session.effects.map((e) => e.type);
  // [tick-fix] audit H10 (V2-A4): scene load runs ObjectAutoSet @0xa7ba0 ->
  // CheckSituSwOn @0x935d4 -> SetSituDraw @0x93e1c BEFORE the function head,
  // so enterMap publishes the situDraw effect first (the situ-B consumer the
  // port never modelled). Moving back = the consumer is unmodelled again.
  assert.deepEqual(kinds, ['situDraw', 'mapEnter', 'screenEffect', 'bgm', 'heroChar', 'charSwitch']);
  assert.equal(session.effects.find((e) => e.type === 'bgm').mode, 'stop');
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  // The yield releases into op16[5]'s delay; draining it parks the first
  // tone with the audited cells, and two more ticks observe the busy
  // clear and the release into the op77 face-slot yield.
  assert.equal(session.tick().wait, 'delay');
  for (let i = 0; i < 5; i += 1) session.tick();
  assert.equal(session.snapshot().wait, 'tone');
  assert.deepEqual(
    [session.game.toneBusy4, session.game.toneMode4, session.game.toneLeft4],
    [1, 1, 1],
  );
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.game.toneBusy4, 0);
  assert.equal(session.tick().wait, 'yield');
  assert.equal(session.effects.find((e) => e.type === 'plate').opcode, 77);
  assert.equal(session.plate4?.textId, 0, '[P4-C10] op77(0) raised the caption plate (string 0)');
  assert.equal(session.mapId, 163);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-wait.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-wait", async () => {
/** GAME-PACK 4 (RoP4) wait-contract tests: op97's palette-tone park and the hub tail.
 *
 * Reverses RoP4's per-pack wait contract for the `+0x764` cell (measured from
 * `libroomofprey4.arm32` — never ported from RoP2/RoP3):
 *
 * - SET: op97's slot `@0x88070` (op 97 = 82+15 in `SetScreenEffect @0x87fec`'s
 *   `sub r6,#0x52 / cmp #0x15` table) calls `EventMgr::SetPTone @0x7de60`,
 *   whose non-skip arm `@0x7deb4` writes `+0x764 := 1` (busy), `+0x768 := 1`
 *   (mode) and `+0x765 := s8(token byte 7)` (countdown; forced to 2 when s8
 *   token byte 5 > 100). Case `@0x8b2fc` yields the skip flag. Table pins
 *   (verified by raw word reads this pass): onFunction DEFAULT `@0x8ae10` ->
 *   `0x8b000`, case 97 `@0x8af98` -> `0x8b2fc`, SetScreenEffect slot 15
 *   `@0x88054` -> `@0x88070`.
 * - PARK: `TickMovie @0x86f10` (case 97 pinned) holds while `+0x764 != 0`;
 *   its hold tail `@0x86e68` pumps `EventMgr::ProcEvt @0x7e0e0` once per
 *   frame and returns HOLD.
 * - ADVANCE: ProcEvt's mode-1 arm (`@0x7e2b0` -> `@0x7e42c`) decrements
 *   `+0x765` once per pump (clearers `@0x7e2f0/@0x7e2ec` via `@0x7e2c4`);
 *   the ONLY other `+0x764` writers are the sibling tone setters
 *   (`SetSTone @0x7e018`, `SetMosaic @0x7e770/@0x7e7c4`,
 *   `ChangeSTone @0x7e0a0`, `ChangePTone @0x7df64`), the ctors, and ProcEvt
 *   itself — none on the hub path. The ramp cells (`+0x760/+0x75e/+0x766/
 *   +0x767`, rate `@0xe09dc`) are presentation-side: no park/release
 *   decision reads them, so the port does not step them.
 * - RELEASE: once ProcEvt reads `+0x765 <= 0` it clears `+0x764/+0x768`
 *   (TickMovie still HOLDs that frame); the NEXT TickMovie sees
 *   `+0x764 == 0` and releases via `@0x86d30`. Parked ticks = countdown + 1
 *   with the release observed on the following tick. Skipping releases on
 *   the next tick (`MovieSkip` case 97 -> `@0x869f4` returns nonzero,
 *   pinned); the dispatch-time skip arm `@0x7de7c` sets no busy byte.
 * - op35's tail event-goto (same file): case `@0x8b7fc` yields r5 = 0 and
 *   `TickEvent`'s latch-`0x23` arm (`@0x893F0-41C`, driven per-frame by
 *   `PreRender @0x8a958`) dispatches `CheckAndDoEvent(0xFF, s8(operand))`
 *   on the next frame. All 311 corpus sites are chunk-final tail-gotos
 *   (operands 1..34); the `TickMovie` case-35 `@0x86d88` hold fires only
 *   for operand 0xFF (zero corpus sites — the native-only arm is kept
 *   exactly there).
 *
 * How this differs from the sibling contracts: RoP2 parks slot 26 on
 * `_eventManager[0x4b4]` until `EventMgr_freeStaff @0x3b844` clears it
 * (staff-teardown release); RoP3 parks slot 30 on `0x5c9` cleared at
 * `@0x46120` (launch-table release). RoP4 parks the LATCHED OPCODE's tone
 * cell `+0x764`, cleared by the PER-FRAME ProcEvt countdown pump — a timed
 * fade, not a teardown flag. The latch/skip/frame/gameover cells
 * (+0xc8/+0x7c5/+0xc4/+0x141) are shared machinery, not the contract.
 *
 * The hub drive (scene 163 F0, plan in fixtures/rop4-wait/hub163-f0.json)
 * runs entry to completion: every tone releases on its exact tick, the
 * gated neighbours (33/89/91/101/112 + already-run 76/77/109) execute, and
 * the entry ends at op35's tail-dispatch (operand 24) with the queue
 * drained — the next tick dispatches cond-24 through the shared dynamic
 * helper (keyword 0 unset -> F28, which runs through its op114 keyword
 * latches to the trailing op81 showTitle since greedy2 landed the writer).
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const hubPlanFile = fileURLToPath(new URL('./fixtures/rop4-wait/hub163-f0.json', __TESTS_URL));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

test('rop4 wait contract: route addresses + slot constants are pinned', () => {
  // Native case bodies (onFunction @0x8add8 table, verified by raw reads):
  // 33 -> @0x8b84c, 35 -> @0x8b7fc, 89/97/101 -> @0x8b2fc, 91 -> @0x8b46c,
  // 112 -> @0x8b4c8, 59 -> @0x8b028, 60 -> @0x8b3c0, 25 -> @0x8b214.
  // TickMovie @0x86ac8 table: 97 -> @0x86f10 (tone hold),
  // 35 -> @0x86d88 (unconditional hold), 33/76/77/109/112 -> DEFAULT
  // @0x86d30 (one-frame release), 89/91/101 -> @0x87194 (Camera::IsEffOn),
  // 60 -> @0x86e2c (battle hold while +0x320 <= 1), 59 -> @0x86fa0
  // (transient {4,5} window), 25 -> @0x870d0 (hold while +0xf7 != 0,
  // collapsed: the clearer is Draw-side only), 43 -> @0x8b65c (credits:
  // StopSkip + LoadStaff), 95 -> @0x8b2fc (screen tail, shared case).
  // TickMovie holds: 43 -> @0x870b0 (staff busy +0x77c), 95 -> @0x86e4c
  // (tone busy + gate +0x776).
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(33), 0x8b84c);
  assert.equal(at(35), 0x8b7fc);
  assert.equal(at(89), 0x8b2fc);
  assert.equal(at(91), 0x8b46c);
  assert.equal(at(95), 0x8b2fc);
  assert.equal(at(97), 0x8b2fc);
  assert.equal(at(101), 0x8b2fc);
  assert.equal(at(112), 0x8b4c8);
  assert.equal(at(25), 0x8b214);
  assert.equal(at(43), 0x8b65c);
  assert.equal(at(59), 0x8b028);
  assert.equal(at(60), 0x8b3c0);
  for (const op of [25, 33, 35, 43, 59, 60, 89, 91, 95, 97, 101, 112]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run');
  }
  assert.deepEqual({ ...ROP4_WAIT_SLOTS }, {
    latch: 0xc8,
    skip: 0x7c5,
    frameCounter: 0xc4,
    gameOverBusy: 0x141,
    toneBusy: 0x764,
    toneCounter: 0x765,
    toneMode: 0x768,
    showTitleBusy: 0x18c,
    battleBusy: 0x320,
    staffBusy: 0x77c,
    screenGate: 0x776,
  });
});

test('rop4 op97 unit: parks tone with the audited cells, releases on tick 3 for countdown 1', () => {
  // F0 = op97[flag 1, target 100, countdown 1] + inert op17.
  const session = freshSession([synthMap(700, '61010000000064000111')]);
  const snap = session.loadMap(700);
  assert.equal(snap.wait, 'tone');
  assert.equal(session.game.toneBusy4, 1);
  assert.equal(session.game.toneMode4, 1);
  assert.equal(session.game.toneLeft4, 1);
  const fx = session.effects.find((e) => e.type === 'paletteTone');
  assert.deepEqual([fx.flag, fx.target, fx.countdown, fx.via], [true, 100, 1, 'SetPTone']);
  // Tick 1: ProcEvt @0x7e42c decrements 1 -> 0; TickMovie @0x86e68 HOLDs.
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.game.toneLeft4, 0);
  assert.equal(session.game.toneBusy4, 1);
  // Tick 2: countdown reads <= 0 -> ProcEvt clears busy/mode (@0x7e2c4);
  // the clear is the TRANSITION (sampled here), TickMovie still HOLDs.
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.game.toneBusy4, 0);
  assert.equal(session.game.toneMode4, 0);
  // Tick 3: @0x86f10 sees +0x764 == 0 -> RELEASE via @0x86d30; the inert
  // op runs and the queue drains to idle.
  const idle = session.tick();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
});

test('rop4 op97 unit: countdown 0 releases on tick 2; countdown 10 on tick 12', () => {
  const zero = freshSession([synthMap(701, '61000000000064000011')]);
  assert.equal(zero.loadMap(701).wait, 'tone');
  assert.equal(zero.game.toneLeft4, 0);
  assert.equal(zero.tick().wait, 'tone');
  assert.equal(zero.game.toneBusy4, 0);
  assert.equal(zero.tick().wait, null);
  // Hub-163 bytes (flag 0, countdown 10): parked ticks = 10 + 1 = 11,
  // release observed on the 12th tick.
  const ten = freshSession([synthMap(702, '61000000000064000a11')]);
  assert.equal(ten.loadMap(702).wait, 'tone');
  for (let i = 0; i < 11; i += 1) {
    assert.equal(ten.tick().wait, 'tone', `tick ${i + 1} stays parked`);
  }
  assert.equal(ten.game.toneBusy4, 0);
  const idle = ten.tick();
  assert.equal(idle.wait, null);
  assert.equal(idle.status, 'done');
});

test('rop4 op97 unit: skip at dispatch continues; mid-park skip releases', () => {
  // Skip never survives a map load (enterMap clears it, base vm.js), so the
  // dispatch-time skip arm is driven through an event dispatch: C0 idles,
  // C1 runs the tone op. Native skip arm @0x7de7c sets no busy byte.
  const skipMap = {
    id: 704,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '610100000000640001' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const skipFirst = freshSession([skipMap]);
  assert.equal(skipFirst.loadMap(704).wait, null);
  skipFirst.setSkipEvent(true);
  assert.equal(skipFirst.dispatchEvent(255, 1), true);
  assert.equal(skipFirst.snapshot().wait, null);
  assert.equal(skipFirst.game.toneBusy4, 0);
  assert.equal(skipFirst.effects.find((e) => e.type === 'paletteTone').via, 'skip');
  assert.equal(skipFirst.snapshot().status, 'done');
  // Mid-park skip: MovieSkip case 97 -> @0x869f4 releases on the next tick.
  const parked = freshSession([synthMap(705, '61000000000064000a11')]);
  assert.equal(parked.loadMap(705).wait, 'tone');
  parked.tick();
  assert.equal(parked.game.toneBusy4, 1);
  parked.setSkipEvent(true);
  const idle = parked.tick();
  assert.equal(idle.wait, null);
  assert.equal(parked.game.toneBusy4, 0);
  assert.equal(idle.status, 'done');
});

test('rop4 op97 unit: target above 100 forces the countdown to 2 (native-only arm)', () => {
  // Zero corpus sites arm target 100 (645/645), so this synthetic op
  // (target 101, countdown byte 40) covers the `cmp r3,#0x64; movgt`
  // override `@0x7deb4-c8` alone.
  const session = freshSession([synthMap(706, '61000000000065002811')]);
  assert.equal(session.loadMap(706).wait, 'tone');
  assert.equal(session.game.toneLeft4, 2);
  session.tick();
  session.tick();
  assert.equal(session.game.toneLeft4, 0);
  assert.equal(session.game.toneBusy4, 1);
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.game.toneBusy4, 0);
  assert.equal(session.tick().wait, null);
});

test('rop4 op33 unit: kinds 0-3 bank the menu triple, then yield one frame', () => {
  const expected = { 0: [1, 1, 1], 1: [0, 1, 1], 2: [0, 1, 0], 3: [0, 0, 0] };
  for (const [byte, triple] of Object.entries(expected)) {
    const session = freshSession([synthMap(710 + Number(byte), `210${byte}`)]);
    assert.equal(session.loadMap(710 + Number(byte)).wait, 'yield');
    assert.deepEqual(getMenuFlags4(session.game), triple.map(Number));
    const fx = session.effects.find((e) => e.type === 'menuFlags');
    assert.deepEqual([fx.kind, fx.wrote], [Number(byte), true]);
    assert.equal(session.tick().wait, null);
  }
  // Kind > 3 (@0x8b174: no write, same yield) — native-only, zero corpus
  // sites (domain is exactly {0,1,2,3} over 149 sites).
  const other = freshSession([synthMap(720, '2104')]);
  assert.equal(other.loadMap(720).wait, 'yield');
  assert.deepEqual(getMenuFlags4(other.game), [0, 0, 0]);
  assert.equal(other.effects.find((e) => e.type === 'menuFlags').wrote, false);
  assert.equal(other.tick().wait, null);
});

test('rop4 op35 unit: tail-dispatches the operand event; 0xFF keeps the hold', () => {
  // F0 = op35[1]; C1 = func ref 1; F1 = op80 -> 7 (LE bytes, exact EOF).
  // The case yields unconditionally and the TickEvent latch-0x23 arm fires
  // on the next tick through the shared dynamic helper.
  const dispatchMap = {
    id: 730,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '2301' }, { id: 1, hex: '500700' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const session = freshSession([dispatchMap]);
  const snap = session.loadMap(730);
  assert.equal(snap.wait, 'yield');
  assert.equal(session.rop4PendingGoto, 1);
  const fx = session.effects.find((e) => e.type === 'eventGoto');
  assert.deepEqual([fx.eventId, fx.trigger, fx.opcode], [1, 255, 35]);
  session.tick();
  assert.equal(session.error, null);
  assert.equal(session.pendingMapId, 7);
  assert.equal(session.snapshot().wait, 'yield');
  // A dispatch miss (no chunk 24 here) is the native silent no-op: the
  // eventGoto is recorded, the yield releases, nothing enqueues.
  const missMap = {
    id: 731,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '2318' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const missy = freshSession([missMap]);
  assert.equal(missy.loadMap(731).wait, null);
  missy.setSkipEvent(true);
  assert.equal(missy.dispatchEvent(255, 1), true);
  assert.equal(missy.snapshot().wait, 'yield');
  assert.deepEqual(
    [missy.effects.find((e) => e.type === 'eventGoto').eventId, missy.rop4PendingGoto],
    [24, 24],
  );
  assert.equal(missy.tick().wait, null);
  assert.deepEqual(missy.snapshot().queue, []);
  assert.equal(missy.snapshot().status, 'done');
  // Operand 0xFF keeps the native hold arm exactly (zero corpus sites):
  // ticks stay parked, skipping takes the MovieSkip-35 release path.
  const hold = freshSession([synthMap(732, '23ff')]);
  assert.equal(hold.loadMap(732).wait, 'hold');
  assert.ok(hold.effects.some((e) => e.type === 'reservedHold'));
  for (let i = 0; i < 5; i += 1) {
    const parked = hold.tick();
    assert.equal(parked.wait, 'hold');
    assert.deepEqual(parked.queue, [{ id: 0, pc: 1, length: 1 }]);
  }
  hold.setSkipEvent(true);
  const idle = hold.tick();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
});

test('rop4 camera effects: op89 both cover arms, op91 fade + stopSkip, op101 shake', () => {
  // H1 `camera-effect-ops-collapse`: every park below is the TickMovie
  // @0x87194 IsEffOn hold pumped ONCE per frame (hold arm `bl @0xa85d8
  // @0x871c4`; the `b @0xa85d8 @0x9688c` tail is GameFrame::Process state 3
  // only, an event is state 2 — CheckAndDoEvent @0x88f08 SetGFState(2)),
  // released on the next TickMovie entry after SetCameraEffOff @0xa7114.
  // Per-frame (state, IsEffOn, count) timelines proven against the real
  // Camera::ProcCamera under unicorn (tests/rop4-parity-vm.test.js camera
  // vectors): op89[1,1,1] [5,1,1] [5,1,0] [0,0,255] release on frame 3;
  // op89[0,3,5] ends on frame 7; op91[0,0,1] ends on frame 2; op101[5] frame 7.
  const out = freshSession([synthMap(740, '59010101')]);
  out.game.cameraFx4.coverFrame = 7; // [P4-C28] a stale frame byte of the wipe slot
  assert.equal(out.loadMap(740).wait, 'camera', 'op89(1,1,1) arms SetEffCoverOut state 5');
  // [P4-C28] SP_LoadSpriteRes(+0x28, 0x5f8, 0x5d4) @0xa7e68 on an empty slot: SP_LoadSprite's tail zeroes [cam+0x68] (@0xcad28)
  assert.deepEqual([out.game.cameraFx4.coverLoaded, out.game.cameraFx4.coverFrame], [1, 0]);
  assert.deepEqual([out.game.cameraFx4.state, out.game.cameraFx4.count, out.game.cameraFx4.kind, out.game.cameraFx4.effOn],
    [5, 1, 1, 1], '@0xa7e70-74 + the shared envelope tail @0xa7e84-8c');
  out.tick(); // frame 1: pump 1 -> 0, still armed
  assert.deepEqual([out.game.cameraFx4.state, out.game.cameraFx4.effOn, out.game.cameraFx4.count], [5, 1, 0]);
  out.tick(); // frame 2: the terminus lands: covered := 1
  assert.deepEqual([out.game.cameraFx4.state, out.game.cameraFx4.effOn, out.game.cameraFx4.covered], [0, 0, 1]);
  assert.equal(out.game.cameraFx4.coverLoaded, 0, '[P4-C28] the terminus frees the slot: SP_FreeAll(cam+0x28) @0xa89b0');
  assert.equal(out.tick().wait, null, 'release frame 3');
  assert.deepEqual(
    out.effects.find((e) => e.type === 'screenEffect'),
    { type: 'screenEffect', mapId: 740, opcode: 89, operands: [1, 1, 1], cover: 'out', via: 'SetEffCoverOut' },
  );
  const inn = freshSession([synthMap(741, '59000305')]);
  assert.equal(inn.loadMap(741).wait, 'camera', 'op89(0,3,5) arms SetEffCoverIn state 6');
  assert.deepEqual([inn.game.cameraFx4.state, inn.game.cameraFx4.count, inn.game.cameraFx4.kind, inn.game.cameraFx4.effOn],
    [6, 5, 3, 1], '@0xa7dc0-cc: state 6, [+0xbc] := t2, [+0xc0] := t1, [+0xc1] := 1');
  let frames = 0;
  while (inn.snapshot().wait === 'camera' && frames < 8) { inn.tick(); frames += 1; }
  assert.equal(frames, 7, 'countdown 5: one pump per frame (6 pumps) + release = native frame 7');
  assert.equal(inn.game.cameraFx4.covered, 0, 'state-6 terminus CLEARS covered @0xa897c-90');
  assert.equal(inn.snapshot().wait, null);
  // op91 consumes the skip flag up front (@0x8b46c ldrb/strbne = StopSkip)
  // BEFORE the callee reads it (@0xa7644) — so the setter's skip arm is dead
  // for this caller and the fade ARMS even when skipping (H1 re-read).
  const fade = freshSession([synthMap(742, '5b000001')]);
  fade.setSkipEvent(true);
  assert.equal(fade.loadMap(742).wait, 'camera', 'StopSkip ate the flag first: the fade arms anyway');
  assert.equal(fade.snapshot().skipping, false);
  assert.deepEqual([fade.game.cameraFx4.state, fade.game.cameraFx4.fadePct, fade.game.cameraFx4.fadeRate],
    [13, 1, 100], 'out: [+0xe8] := 1, rate := 100/1 @0xa76a0');
  fade.tick(); // entry pump: 1 + 100 = 101 > 99 -> snap 100, rate 0, terminus latches fadeDark @0xa8af0-00
  assert.deepEqual([fade.game.cameraFx4.fadeDark, fade.game.cameraFx4.effOn], [0, 0], 'dir==0 latches fadeDark 0');
  assert.equal(fade.tick().wait, null, 'release frame');
  const shake = freshSession([synthMap(743, '6505')]);
  assert.equal(shake.loadMap(743).wait, 'camera', 'op101 arms SetEffShake state 4');
  assert.deepEqual([shake.game.cameraFx4.state, shake.game.cameraFx4.count, shake.game.cameraFx4.effOn], [4, 5, 1]);
  shake.rng4 = (lo, hi) => lo; // deterministic: UM_Rand(-5,5)'s floor
  shake.tick();
  assert.equal(shake.game.cameraFx4.shakeX, 0xff - 5 + 1, 'state 4 draws a fresh rand each pump (@0xa8930-48)');
  let sf = 0;
  while (shake.snapshot().wait === 'camera' && sf < 8) { shake.tick(); sf += 1; }
  assert.equal(shake.game.cameraFx4.shakeX, 0, 'terminus snaps the offsets to 0 @0xa8788-9c');
  assert.equal(shake.snapshot().wait, null);
});

test('rop4 op112 unit: event bit latches; -1 skips; above-guard and negative halt', () => {
  const session = freshSession([synthMap(750, '70a50001')]);
  assert.equal(session.loadMap(750).wait, null);
  assert.equal(getSwitchEvent(session.game, 165), 1);
  const fx = session.effects.find((e) => e.type === 'eventSwitch');
  assert.deepEqual([fx.id, fx.value, fx.wrote, fx.via], [165, 1, true, 'SetSwitch70']);
  // s16 -1 takes the @0x87d30 early return: no write, still CONTINUEs.
  // Zero corpus sites (ids run 16..1229), so synthetic-only.
  const skip = freshSession([synthMap(751, '70ffff00')]);
  assert.equal(skip.loadMap(751).wait, null);
  assert.equal(skip.effects.find((e) => e.type === 'eventSwitch').wrote, false);
  // Above the @0x90434 <= 0x513 guard: the native silent drop halts loudly.
  const drop = freshSession([synthMap(752, '70140501')]); // s16(0x14,0x05) = 1300
  assert.throws(() => drop.loadMap(752), /op112 event id 1300 above the native/);
  // Negative ids (other than -1) would floor-map natively: halt, no write.
  const neg = freshSession([synthMap(753, '70feff01')]); // 0xfffe = -2
  assert.throws(() => neg.loadMap(753), /op112 event id -2 is negative/);
});

test('rop4 hub plan: F0 decodes byte-exact to the fixture', () => {
  const scenario = loadScenario();
  const plan = JSON.parse(fs.readFileSync(hubPlanFile, 'utf8'));
  const hex = scenario.byScene.get(163).functions.chunks[0].hex;
  const live = decodeRoP4Function(hex, { mapId: 163, chunkId: 0 }).map((i) => ({
    off: i.offset, op: i.opcode, ops: Array.from(i.operands),
  }));
  assert.deepEqual(live, plan.ops.map(({ off, op, ops }) => ({ off, op, ops })));
});

test('rop4 hub drive: 0 -> 48 -> 163, entry completes at the op35[24] tail', () => {
  const scenario = loadScenario();
  const session = freshSession([
    sceneMap(scenario.byScene.get(0)),
    sceneMap(scenario.byScene.get(48)),
    sceneMap(scenario.byScene.get(163)),
  ]);
  session.game.buyItems = [0, 1];
  session.loadMap(0);
  assert.equal(session.mapId, 0);
  session.tick();
  assert.equal(session.mapId, 48);
  session.tick();
  assert.equal(session.mapId, 163);
  assert.equal(session.pendingMapId, null);
  // Drive the entry: dialogue needs the host advance, the camera effects
  // tick through their parks. The terminus is op35[24] (F0 pc 37/37): an
  // eventGoto recorded, a one-frame yield parked, the dispatch pending for
  // the next tick.
  let ticks = 0;
  let dialogues = 0;
  for (let i = 0; i < 500 && session.rop4PendingGoto !== 24; i += 1) {
    if (session.snapshot().wait === 'dialogue') {
      session.advanceDialogue();
      dialogues += 1;
    } else {
      session.tick();
      ticks += 1;
    }
  }
  // Per-segment loop ticks (arming tick counted once, in its own segment):
  // 6 (op110 yield + delay 5) + 3 (tone C=1) + 2 (op77 yields) +
  // 12 (tone C=10) + 60 (delay 60) + 12 (tone C=10) + 1 (op76) +
  // 3 (tone C=1) + 10 (delay 10) + 10 (delay 10) + 1 (op33) + 10 (delay 10)
  // = 130 to the cover head, then the H1 `camera-effect-ops-collapse`
  // parks (TickMovie @0x87194 pumps IsEffOn ONCE per parked frame — the hold
  // arm @0x871c4; the @0x9688c tail is GameFrame::Process state 3 only — and
  // releases on the NEXT entry after SetCameraEffOff): 3 (op89 out, count 1)
  // + 2 (op91 out, one pump walks 1+100 past the >99 snap) + 7 (op89 in,
  // count 5) + 5 (delay) + 7 (op101, count 5) + 5 (delay) + 5 (delay) +
  // 7 (op91 in, five pumps + terminus + release) + 6 (op91 out) = 47; 4
  // dialogue advances (op66/op73/op66/op73). The op schedule of this very
  // chunk (op89@0 op91@3 op89@5 op16@12 op101@17 op16@24 op109@29, op91@37
  // op91@45 around the dialogues) is the real EventMgr's (unicorn).
  assert.equal(ticks, 177);
  assert.equal(dialogues, 4);
  const snap = session.snapshot();
  assert.equal(session.mapId, 163);
  assert.equal(snap.wait, 'yield');
  assert.deepEqual(snap.queue, [{ id: 0, pc: 37, length: 37 }]);
  assert.equal(snap.status, 'waiting');
  assert.equal(session.rop4PendingGoto, 24);
  // Banks the entry wrote: hero 1 (+ InitUseChar mirror), char-switch 1,
  // menu triple [1,1,1] (op33 kind 0), event 165 (op112 [a5,0,1]).
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  assert.deepEqual(getMenuFlags4(session.game), [1, 1, 1]);
  assert.equal(getSwitchEvent(session.game, 165), 1);
  // Tone cells are clear (all four fades released through ProcEvt).
  assert.equal(session.game.toneBusy4, 0);
  assert.equal(session.game.toneMode4, 0);
  // Effects in script order: the four palette tones carry countdowns
  // 1/10/10/1, the bgm head is stop-then-play-6, sounds are 32/7/16/20.
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'paletteTone').map((e) => e.countdown),
    [1, 10, 10, 1],
  );
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'bgm').map((e) => e.mode),
    ['stop', 'play'],
  );
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'sound').map((e) => e.soundId - 0x652),
    [32, 7, 16, 20],
  );
  const last = session.effects[session.effects.length - 1];
  assert.deepEqual([last.type, last.opcode, last.eventId, last.trigger], ['eventGoto', 35, 24, 255]);
  // The next tick dispatches cond-24 through the shared helper. Keyword 0
  // is unset, so C24 takes the else arm (F28: op109[0] sound + op74
  // dialogue park — NOT F2's lone showTitle).
  session.tick();
  assert.equal(session.error, null);
  assert.equal(session.snapshot().wait, 'dialogue');
  assert.equal(session.dialogue.textId, 62);
  assert.ok(session.effects.some((e) => e.type === 'sound' && e.soundId === 0x652));
  assert.ok(!session.effects.some((e) => e.type === 'showTitle'));
  // F28's writer wall fell with greedy2: the four op114 [0,id,1] keyword
  // latches (SetSwitch number 0x72, arm @0x87d7c) run with one-frame
  // yields, then op112 latches event 166 and the trailing op81 parks the
  // title card. No halt anywhere on the drive.
  let guard = 0;
  while (session.error === null && guard++ < 300) {
    const w = session.snapshot().wait;
    if (w === null || w === 'showTitle') break;
    if (w === 'dialogue') session.advanceDialogue();
    else if (w === 'itemPopup') session.dismissItemPopup();
    else session.tick();
  }
  assert.equal(session.error, null, 'entry + F28 drive never halts');
  for (const id of [0, 1, 2, 3]) {
    assert.equal(getSwitchKeyword4(session.game, id), 1, `F28 latches keyword ${id}`);
  }
  assert.equal(getSwitchEvent(session.game, 166), 1, 'F28 op112 latches event 166');
  assert.equal(session.snapshot().wait, 'showTitle', 'F28 reaches its trailing op81');
  assert.ok(session.effects.some((e) => e.type === 'showTitle'));
});

test('rop4 hub exit: the only onward hop needs events the entry never sets', () => {
  // Scene 163's sole op80 lives in F25 (-> 176); C25 guards it behind
  // cond-3 (167,170,169) + (168,-1,-1). The entry sets event 165 only, so
  // no hop past 163 can fire from the entry — the trigger wiring belongs
  // to the sibling's events4.js (untouched here). The entry now ends at
  // the op35[24] tail-dispatch (not a hold), so the drive loop terminates
  // on the pending goto instead.
  const scenario = loadScenario();
  const record = scenario.byScene.get(163);
  const s16 = (lo, hi) => {
    const word = (lo & 0xff) | ((hi & 0xff) << 8);
    return word > 32767 ? word - 65536 : word;
  };
  const hops = [];
  for (const chunk of record.functions.chunks) {
    for (const item of decodeRoP4Function(chunk.hex, {})) {
      if (item.opcode === 80) hops.push({ chunk: chunk.id, target: s16(item.operands[0], item.operands[1]) });
    }
  }
  assert.deepEqual(hops, [{ chunk: 25, target: 176 }]);
  const session = freshSession([sceneMap(scenario.byScene.get(163))]);
  session.loadMap(163);
  let guard = 0;
  while (session.rop4PendingGoto !== 24 && guard++ < 1000) {
    if (session.snapshot().wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  assert.equal(session.rop4PendingGoto, 24);
  for (const id of [167, 168, 169, 170]) {
    assert.equal(getSwitchEvent(session.game, id), 0);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
