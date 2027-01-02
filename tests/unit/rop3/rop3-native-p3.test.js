// Consolidated unit suite (7 source files): tests/unit/rop3/rop3-native-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { checkMapEdgeRoP3, cursorCollisionRectRoP3, cursorInitRoP3, cursorMoveToRoP3, cursorRefreshRoP3, cursorSetItemRoP3, cursorStartPointRoP3, cursorUseItemId, edgeGateOpenRoP3, hitTestRoP3, itemUseRefusalRoP3, rectsOverlapInclusiveRoP3, resolveRoP3WorldInput, resolveWorldTapRoP3, ROP3_CURSOR_CLAMP, ROP3_CURSOR_COLLISION, ROP3_CURSOR_LIMITS, ROP3_CURSOR_TYPE, ROP3_DIR, ROP3_DP, ROP3_EDGE_BAND, ROP3_EDGE_NONE, ROP3_EDGE_PRIORITY, ROP3_EVENT_NON_INTERACTIVE, ROP3_EVENT_NONE, ROP3_TRIGGER_ENTRY, ROP3_TRIGGER_OK, rop3CameraState, rop3MapViewRect, screenToWorldRoP3, useItemIdEqRoP3, worldInputEnabledRoP3, worldToScreenRoP3 } from '../../../src/packs/rop3/domain/cursor.js';
import * as P from '../../../src/packs/rop3/domain/particles.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { createRoP3EvtSpr, getSwitchCharRop3, getSwitchMissionRop3, rop3ChangeMotEvtSpr, rop3DrawEffSpriteFrame, rop3EvtSprNames, rop3FreeAllEvtSpr, rop3LoadEvtSpr, rop3MiniMapIdxS8 } from '../../../src/packs/rop3/domain/state.js';
import { ROP3_CHUNKS, RoP3GameSession, rop3MapGetMapFileIdx, rop3ShowCharArrayIdx } from '../../../src/packs/rop3/application/vm.js';
import * as W3 from '../../../src/packs/rop3/domain/world.js';
import { describeHudTitleBannerDraw, ROP3_HUD_BANNER } from '../../../src/packs/rop3/presentation/render/hud.js';
import { createRoP3MainMenuAnim, describeRoP3MainMenuNative, rop3DmAnchorTopLeft, rop3MainMenuSetSelMot } from '../../../src/packs/rop3/presentation/render/main-menu.js';
import { overlayResourceNames3, planRoomSprites3, spriteResourceNames3 } from '../../../src/packs/rop3/presentation/render/room.js';
import { ROP3_SELECT_BAR, rop3SelectDrawPlan, rop3SelectPopup, rop3SelectTouch } from '../../../src/packs/rop3/presentation/render/select-bar.js';
import { createLoadedMotionState3, createMotionState3, drawSpriteCell3, EFFECT_MODE, NARROW_OPS, nativeRoomDrawOrder3, PART_ANCHOR, ROOM_DRAW_FLAGS, sortByNativeDrawOrder3, stepSprite3 } from '../../../src/packs/rop3/presentation/render/sprite.js';
import { rop3Cells, rop3DrawGlyph, rop3DrawWalk } from '../../../src/packs/rop3/presentation/render/textbox.js';
import { changeTitleSprMot, describeRoP3TitleUDGra, initialRoP3TitleState, titleKeyPress } from '../../../src/packs/rop3/presentation/render/title.js';
import { getMaxFrame3, parObjNames, parseSpriteRecord3, rop3IsSecondSetRoom, rop3RoomSpritePair } from '../../../src/packs/rop3/domain/data/sprites.js';
import { ANCHOR_CENTER, applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { createRop3CollectionFrontHost } from '../../../src/packs/rop3/adapters/collection-front.js';
import { createRop3FrameLoopHost } from '../../../src/packs/rop3/adapters/frame-loop.js';
import { createRop3HostState } from '../../../src/packs/rop3/adapters/state.js';
import { createRop3WorldInputHost } from '../../../src/packs/rop3/adapters/world-input.js';
import { loadWorld, newSession } from '../../fixtures/rop3-routes/lib.mjs';
import { replayParticleCase } from '../../helpers/rop3-particle-replay.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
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

// --- tests/rop3-parity-room-objects.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-room-objects", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

/** [rop3-parity-room] Room objects: Objects_drawObject @0x83abc /
 *  Objects_setMotion @0x83694 / Objects_setShow @0x83680 under Unicorn
 *  (tools/rop-audit/rop3-objects-cpu.py) replayed through the room planner
 *  (src/packs/rop3/presentation/render/room.js planRoomSprites3 with the native options the
 *  boot.js painter passes).
 *
 *  Pins:
 *   - the frame step lives INSIDE Objects_drawObject: an object Map_drawMap's
 *     cull walk skips is never called, so it keeps its frame (advanceOnly);
 *   - a hidden object ([+0xa] = 0) returns before the draw: no draw, no step;
 *   - kind-3 frames live on the base sprite RESOURCE (+0x44 of the 0x48-stride
 *     table): placements of one resource share it and each drawn one steps it;
 *   - kind-1 frames live on the record (+0x1a), stepped on even MainFrame
 *     counters only;
 *   - Objects_setMotion writes action/hold and zeroes the frames;
 *   - an out-of-range kind-3 action returns before the draw (@0x83d54);
 *   - SP_drawSprite stores back the CLAMPED frame (no port first-frame
 *     substitution). */

const FIX = new URL('./fixtures/rop3-parity-room-objects/native-vectors.json', __TESTS_URL);
const fixture = JSON.parse(fs.readFileSync(FIX, 'utf8'));
const sj = JSON.parse(fs.readFileSync(new URL('../public/assets3/sprites.json', __TESTS_URL), 'utf8'));
const defs = new Map(sj.sprites.filter((s) => s.kind === 'definition').map((s) => [s.name, Uint8Array.from(Buffer.from(s.payloadHex, 'hex'))]));
const CHILDREN = Array.from({ length: 256 }, () => ({ width: 8, height: 8 }));

const room = {
  sprites: fixture.sprites.map(([resourceId, x, y]) => ({ resourceId, x, y })),
  objects: { default: [], bottom: [], top: fixture.overlays.map(([b, x, y], j) => ({ offset: j, resourceIndex: b, x, y })) },
  imageResources: fixture.overlays.map(([b]) => b),
};

function replay(c) {
  const motionStates = new Map();
  const motion = new Map();
  const shown = new Map();
  let gen = 0;
  const out = [];
  const spKey = (i) => `sp:${i}:${room.sprites[i].resourceId}`;
  const ovKey = (j) => { const o = room.objects.top[j]; return `ov:top:${o.offset}:${o.y}:${o.resourceIndex}`; };
  const opts = (extra) => ({
    parseDefinition: (n) => defs.get(n) ?? null,
    containerChildren: () => CHILDREN,
    motionStates,
    objectMotion: (k, i) => motion.get(`${k}:${i}`) ?? null,
    objectShown: (k, i) => shown.get(`${k}:${i}`) !== 0,
    sharedSpriteCell: true,
    ...extra,
  });
  for (const step of c.steps) {
    const log = [];
    if (step[0] === 'motion') {
      const [, kind, idx, action, hold] = step;
      motion.set(`${kind}:${idx}`, { action, hold: hold & 0xff, gen: (gen += 1) });
      // the reset lands the next time the painter plans the object
      planRoomSprites3(room, opts({ advance: false }));
    } else if (step[0] === 'show') {
      shown.set(`${step[1]}:${step[2]}`, step[3]);
    } else {
      const [, frameNo, drawn] = step;
      const before = new Map([...motionStates].map(([k, v]) => [k, v.cell]));
      const plans = planRoomSprites3(room, opts({ advance: true, frameCount: frameNo, advanceOnly: new Set(drawn.map(([k, i]) => `${k}:${i}`)) }));
      // the native draw log, in the walk order, for the drawn + shown + in-range objects
      const drawnSet = new Set(drawn.map(([k, i]) => `${k}:${i}`));
      for (const [kind, idx] of drawn) {
        const key = kind === 3 ? spKey(idx) : ovKey(idx);
        const plan = plans.find((p) => p.key === key);
        if (!plan || plan.drawnCell === null || plan.drawnCell === undefined) continue;
        const act = motion.get(`${kind}:${idx}`)?.action ?? 0;
        const cellKey = kind === 3 ? `res3:${room.sprites[idx].resourceId}` : key;
        // the frame argument of the FIRST draw of a counter this frame (a
        // later placement of a shared resource reads the stepped counter: its
        // returned frame and the final +0x44 pin that)
        const first = !log.some((e) => e.cellKey === cellKey);
        const arg = first ? (((before.get(cellKey) ?? 0) << 24) >> 24) : null;
        log.push({ entry: [kind, idx, act, arg, plan.drawnCell], cellKey });
        assert.ok(drawnSet.has(`${kind}:${idx}`));
      }
    }
    const recs = [];
    room.sprites.forEach((s, i) => {
      const m = motion.get(`3:${i}`);
      recs.push([3, i, shown.get(`3:${i}`) ?? 1, m?.action ?? 0, motionStates.get(spKey(i))?.hold ?? 1]);
    });
    room.objects.top.forEach((o, j) => {
      const m = motion.get(`1:${j}`);
      const st = motionStates.get(ovKey(j));
      recs.push([1, j, shown.get(`1:${j}`) ?? 1, m?.action ?? 0, st?.hold ?? 1, st?.cell ?? 0]);
    });
    const res = {};
    for (const s of room.sprites) res[String(s.resourceId)] = motionStates.get(`res3:${s.resourceId}`)?.cell ?? 0;
    out.push([recs, res, log.map((e) => e.entry)]);
  }
  return out;
}

const nativeView = (t) => {
  const [[recs, res], log] = t;
  // kind-3 records: [+0x1a] is written only by Objects_setMotion (always 0)
  // and never read by the kind-3 draw — compare show/action/hold.
  const seen = new Set();
  const view = log.map(([kind, idx, act, arg, ret]) => {
    const k = kind === 3 ? `r${fixture.sprites[idx][0]}` : `o${idx}`;
    const first = !seen.has(k);
    seen.add(k);
    return [kind, idx, act, first ? arg : null, ret];
  });
  return [recs.map((r) => (r[0] === 3 ? r.slice(0, 5) : r)), res, view];
};

test('Objects_drawObject / setMotion / setShow: planner state + draw log == native, every step (400 cases)', () => {
  let steps = 0;
  for (const [ci, c] of fixture.cases.entries()) {
    const js = replay(c);
    for (let i = 0; i < c.steps.length; i += 1) {
      assert.deepEqual(js[i], nativeView(c.trace[i]), `case ${ci} step ${i} ${JSON.stringify(c.steps[i])}`);
      steps += 1;
    }
  }
  assert.ok(steps > 10000, `${steps} steps`);
});

test('the fixture exercises culling, hiding, shared resources and resets', () => {
  let culledKept = 0; let sharedDouble = 0; let hidden = 0; let resets = 0;
  for (const c of fixture.cases) {
    c.steps.forEach((s, i) => {
      if (s[0] === 'motion') resets += 1;
      if (s[0] === 'show' && s[3] === 0) hidden += 1;
      if (s[0] !== 'frame') return;
      const drawn = s[2];
      if (drawn.length < 7) culledKept += 1;
      const log = c.trace[i][1];
      if (log.filter((e) => e[0] === 3 && (e[1] === 0 || e[1] === 2)).length === 2) sharedDouble += 1;
    });
  }
  assert.ok(culledKept > 1000 && sharedDouble > 200 && hidden > 200 && resets > 400, JSON.stringify({ culledKept, sharedDouble, hidden, resets }));
});

test('SP_drawSpriteEff per-part override (@0x8ac54-0x8ac90): effect/alpha -1 keep the part, else the effect path', async () => {
  const { rop3SpriteEffPart } = await import("../../../src/packs/rop3/presentation/render/room.js");
  const narrow = { op: 'drawImage', child: 2, left: 10, top: 20, x: 14, y: 24, width: 8, height: 8, mode: 0x10 };
  const wide = { op: 'drawEffect', child: 3, left: 0, top: 0, scale: 5, alpha255: 0x80, angle: 0, effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: 0x80 } };
  // both -1: the plain path (@0x8ab08), parts untouched
  assert.equal(rop3SpriteEffPart(narrow, -1, -1), narrow);
  assert.equal(rop3SpriteEffPart(wide, -1, -1), wide);
  // particle: effect -1 + alpha -> narrow = DM_DrawEffect blend 0 (@0x8aed8), alpha (@0x8ae08)
  const n1 = rop3SpriteEffPart(narrow, -1, 0x40);
  assert.equal(n1.op, 'drawEffect'); assert.equal(n1.scale, 0); assert.equal(n1.alpha255, 0x40); assert.equal(n1.effectParams.arg7, 0x40);
  // ... wide keeps its own blend (@0x8ace0), takes the alpha (@0x8acb4)
  const w1 = rop3SpriteEffPart(wide, -1, 0x40);
  assert.equal(w1.scale, 5); assert.equal(w1.alpha255, 0x40); assert.equal(w1.effectParams.arg7, 0x40);
  // reverse object: effect 0x11, alpha 0xff
  const n2 = rop3SpriteEffPart(narrow, 0x11, 0xff);
  assert.equal(n2.scale, 0x11); assert.equal(n2.alpha255, 0xff);
  const w2 = rop3SpriteEffPart(wide, 0x11, 0xff);
  assert.equal(w2.scale, 0x11); assert.equal(w2.alpha255, 0xff);
  // effect given, alpha -1: narrow alpha defaults to 0xff (@0x8ae04), wide keeps its alpha byte (@0x8acc0)
  assert.equal(rop3SpriteEffPart(narrow, 0x11, -1).alpha255, 0xff);
  assert.equal(rop3SpriteEffPart(wide, 0x11, -1).alpha255, 0x80);
});

test('SP_drawSprite/SP_drawSpriteEff return the CLAMPED frame for a zeroed cell word (Unicorn), stored back by the caller', async () => {
  const { resolveRuntimeTarget3 } = await import("../../../src/packs/rop3/presentation/render/sprite.js");
  assert.ok(fixture.spZeroWordReturn.length >= 40);
  for (const [maxFrame, frame, dir, ret, retEff] of fixture.spZeroWordReturn) {
    assert.equal(ret, retEff, 'both draws return the same frame');
    // action 0's dir 0 has cellCount maxFrame+1 but NO parsed cells (every
    // word zero); action 1 holds the blob-offset-0 cell the zero word reads
    const rec = {
      header: { actionCount: 2 },
      actions: [
        { empty: false, dirCount: 1, dirs: [{ cellCount: (maxFrame + 1) & 0xff, cells: [] }] },
        { empty: false, dirCount: 1, dirs: [{ cellCount: 1, cells: [{ blobOffset: 0, parts: [], partCount: 0 }] }] },
      ],
    };
    const rt = resolveRuntimeTarget3(rec, 0, dir, frame);
    assert.equal(rt.drawnCell, ret, `maxFrame ${maxFrame} frame ${frame} dir ${dir}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-room-particles.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-room-particles", async () => {
/** RoP3 (pack 3) native-parity pins — the cursor particle burst (room-draw /
 *  world-input area): ParticleOpen @0x86080 over "p/P_CUR" (Cursor_loadRes
 *  @0x374c8), ParticleGenerate @0x85a14 (Cursor_pressOkKey @0x35be8),
 *  ParticleOnIdle @0x85a78 (Map_drawMap @0x763cc) and every internal_* helper,
 *  drawing through Cursor_drawParticle @0x35310.
 *
 *  Golden vectors: tests/fixtures/rop3-parity-room-particles/native-vectors.json
 *  from tools/rop-audit/rop3-particle-cpu.py (Unicorn, 300 cases: the real
 *  p/P_CUR record and seeded synthetic records). After EVERY call the set
 *  header, every emitter record, the whole particle array and the callback log
 *  must equal src/packs/rop3/domain/particles.js.
 *
 *  FIXED: the OK press particle burst was never modelled nor painted (the
 *  world3 replay logged a 'particles' marker only).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-particles', 'native-vectors.json'), 'utf8'));

test('native words: the particle routines and their tables', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256);
  assert.equal(u32(0x763cc), 0xeb003da9, 'Map_drawMap: bl ParticleOnIdle');
  assert.equal(u32(0x35be8), 0xeb013f89, 'Cursor_pressOkKey: bl ParticleGenerate');
  assert.equal(u32(0x86020), 0x431bde83, 'the /1000000 magic of the accel terms');
  // sin_table @0xa8198 / cos_table @0xa81e0 (in .data: file offset = VA - 0x1000)
  for (let i = 0; i < 72; i += 1) {
    assert.equal(BIN.readInt8(0xa8198 - 0x1000 + i), P.ROP3_SIN_TABLE[i], `sin_table[${i}]`);
    assert.equal(BIN.readInt8(0xa81e0 - 0x1000 + i), P.ROP3_COS_TABLE[i], `cos_table[${i}]`);
  }
});

test('particle3 replays every native particle vector exactly', () => {
  assert.ok(VEC.cases.length >= 300);
  let draws = 0;
  for (const c of VEC.cases) {
    const trace = replayParticleCase(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    if (dig !== c.digest) assert.fail(`${c.label}: trace differs from the guest`);
    for (const t of trace) draws += t[2].length;
  }
  assert.ok(draws > 20000, `compared ${draws} Cursor_drawParticle calls`);
});

const A3 = path.join(ROOT, 'public', 'assets3');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(A3, 'manifest.json'), 'utf8'));
const PARTICLES = JSON.parse(fs.readFileSync(path.join(A3, 'particles.json'), 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

test('[P3-C10] particles.json carries p/P_CUR and the 16 cond-18 configs po/PAR_PO_00..15 byte-exact', () => {
  const names = Object.keys(PARTICLES.records).sort();
  assert.deepEqual(names, ['p/P_CUR', ...Array.from({ length: 16 }, (_, i) => `po/PAR_PO_${String(i).padStart(2, '0')}`)]);
  for (const n of names) {
    const rec = MANIFEST.records.find((r) => r.name === n);
    const bytes = Buffer.from(PARTICLES.records[n], 'hex');
    assert.equal(bytes.length, rec.size, `${n} size`);
    assert.equal(sha(bytes), rec.sha256, `${n} is the VFS record`);
    if (n.startsWith('po/')) {
      assert.equal(bytes.length, 53, `${n}: 1 type byte + one 0x34 emitter`);
      assert.equal(bytes[0], 0, `${n}: type 0`);
      assert.ok(P.particleOpen(Uint8Array.from(bytes)), `${n} opens`);
    }
  }
});

test('[P3-C10] native words: makeParObj, the kind-5 arm, Objects_drawParticle, the first-draw reset', () => {
  const W = [
    [0x4ba08, 0xeb00e1ae, 'cond 18: bl Objects_makeParObj'], [0x8410c, 0xe5c5200a, 'show := 1'],
    [0x84150, 0xeb0007ca, 'bl ParticleOpen'], [0x84178, 0xeb000625, 'first burst: bl ParticleGenerate'],
    [0x841d4, 0xeb001e27, 'bl SP_loadSpResS (_cSprPar + idx*0x44)'], [0x841f0, 0xe5c3200a, '[map+0xa] += 1'],
    [0x8ba4c, 0xe5cb3038, 'SP_loadSprite: cell +0x40 := 0'],
    [0x83e20, 0xe5d33005, 'option[5] gate'], [0x83e3c, 0xe5d3300a, 'show [rec+0xa] gate'],
    [0x83e8c, 0xeb0006f9, 'bl ParticleOnIdle'], [0x83e90, 0xe250c000, 'live count != 0 -> done'],
    [0x83ec8, 0xea0006d1, 'b ParticleGenerate (regenerate)'],
    [0x83fa8, 0xe2515000, 'drawParticle: emitter != 0 -> no draw'], [0x84030, 0xeb001bb0, 'bl SP_drawSpriteEffSimple'],
    [0x84040, 0xe2833001, 'frame + 1'], [0x84044, 0xe5c43040, 'strb [cell,#0x40]'], [0x8af4c, 0xe5c40000, 'clamped frame written back'],
    [0x850a8, 0xe1c023f8, 'ParticleTimeReset: strd 0,0 -> [set+0x38]'], [0x51f00, 0xeb00c858, 'GameFrame_Process: bl Objects_makeParTimeReset'],
    [0x50344, 0xe5c03004, 'GameFrame_SetFirstDraw: [gf+4] := 1'], [0x51f1c, 0xe5c03004, '[gf+4] := 0'],
    [0x75858, 0xeb003897, 'Map_drawMap par walk (reverse arm)'], [0x758b0, 0xeb003881, 'Map_drawMap par walk'],
  ];
  for (const [va, w, why] of W) assert.equal(u32(va), w, `@0x${va.toString(16)} ${why}`);
});

/** The LCG of tests/rop3-particle-replay.mjs (the generator's UM_Rand model). */
function lcgEnv(seed, clock0) {
  const st = { rng: seed >>> 0, n: 0, clock: BigInt(clock0) };
  st.rand = (lo, hi) => { st.rng = (Math.imul(st.rng, 1664525) + 1013904223) >>> 0; st.n += 1; const v = st.rng >>> 16; const m = (hi - lo + 1) >>> 0; return (lo + (m === 0 ? v : v % m)) | 0; };
  st.now = () => st.clock;
  return st;
}
const MAXF = { 'po/SPR_PO_00': 0, 'po/SPR_PO_01': 0, 'po/SPR_PO_04': 49, 'po/SPR_PO_05': 33, 'po/SPR_PO_07': 0 };
function runPars(seed, clock0, pars, frames) {
  const env = lcgEnv(seed, clock0);
  const recs = []; const make = [];
  for (const [x, y, po, spr] of pars) {
    const nm = parObjNames(po, spr);
    const n0 = env.n;
    const r = P.parObjMake(env, Uint8Array.from(Buffer.from(PARTICLES.records[nm.config], 'hex')), x, y);
    r.def = nm.definition; r.show = 1; recs.push(r);
    make.push([env.n - n0, env.rng]);
  }
  const trace = [];
  for (const fr of frames) {
    env.clock += BigInt(fr.dt);
    for (const [i, ox, oy, effect] of fr.calls) {
      if ('show' in fr) recs[i].show = fr.show;
      const n0 = env.n; const d = []; let g = 0;
      if (recs[i].show) g = P.parObjDraw(env, recs[i], { ox, oy, effect, maxFrame: MAXF[recs[i].def] }, (q) => d.push([q.x, q.y, q.frame, q.alpha, q.effect]));
      trace.push([env.n - n0, g, recs[i].frame, d]);
    }
  }
  return { make, digest: crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16), end: env.rng, draws: trace.reduce((a, t) => a + t[3].length, 0), regens: trace.reduce((a, t) => a + t[1], 0), first: trace[0] };
}
const rep = (k, f) => Array.from({ length: k }, () => f);

test('[P3-C10] parObjMake / parObjDraw replay the original makeParObj + kind-5 arm (Unicorn traces)', () => {
  const a = runPars(12345, 1000, [[140, 140, 0, 0]], rep(60, { dt: 50, calls: [[0, -10, 5, -1]] }));
  assert.deepEqual(a.make, [[30, 3662258255]]);
  assert.deepEqual([a.digest, a.end, a.draws, a.regens], ['0cf1911f860712d4', 2588992529, 534, 0]);
  assert.deepEqual(a.first[3].slice(0, 3), [[226, 145, 0, 210, -1], [224, 165, 0, 210, -1], [221, 136, 0, 210, -1]]);
  const b = runPars(777, 0, [[100, 200, 4, 4]], rep(60, { dt: 50, calls: [[0, 0, 0, -1], [0, 0, 0, 17]] })); // drawMap then the effdraw (dt 0)
  assert.deepEqual(b.make, [[4, 1845045837]]);
  assert.deepEqual([b.digest, b.end, b.draws, b.regens], ['9e8aff17cef8e20e', 1649060598, 477, 0]);
  const c = runPars(99, 0, [[30, 40, 5, 5], [200, 90, 12, 1], [120, 300, 15, 7]], rep(100, { dt: 50, calls: [[0, 3, -4, -1], [1, 3, -4, -1], [2, 3, -4, -1]] }));
  assert.deepEqual(c.make, [[560, 2116549011], [320, 2411714259], [10, 2720595397]]);
  assert.deepEqual([c.digest, c.end, c.draws, c.regens], ['649eb65446e31875', 2628154609, 12796, 10]);
  const d = runPars(4242, 5000, [[49, 59, 9, 0]], [{ dt: 50, calls: [[0, 0, 0, -1]] }, { dt: 50, calls: [[0, 0, 0, -1]] }, { dt: 50, show: 0, calls: [[0, 0, 0, -1]] }]);
  assert.deepEqual(d.make, [[250, 4061067628]]);
  assert.deepEqual([d.digest, d.end, d.draws], ['0d74f44b5218db0a', 791472834, 109]);
  assert.deepEqual(parObjNames(9, 0), { config: 'po/PAR_PO_09', definition: 'po/SPR_PO_00', container: 'po/MGR_PO_00' });
});

test('[P3-C10] ParticleTimeReset zeroes the set clock (the next idle sees dt 0)', () => {
  const env = lcgEnv(1, 0);
  const r = P.parObjMake(env, Uint8Array.from(Buffer.from(PARTICLES.records['po/PAR_PO_00'], 'hex')), 0, 0);
  env.clock = 500n; P.parObjDraw(env, r, {});
  assert.notEqual(Buffer.from(r.set.hdr.subarray(0x38, 0x40)).readBigInt64LE(), 0n);
  P.particleTimeReset(r.set);
  assert.equal(Buffer.from(r.set.hdr.subarray(0x38, 0x40)).readBigInt64LE(), 0n);
  P.particleTimeReset(null); // no set: no-op
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-select.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-select", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

/** Pack-3 (RoP3) choice select native parity — EventMgr_setSelect @0x430c8,
 * EventMgr_drawSelect @0x491e0 / drawSelectBar @0x42b54 and
 * EventMgr_checkTouchSelect @0x41dc4 run under unicorn for EVERY corpus
 * select (tools/rop-audit/rop3-select-cpu.py ->
 * tests/fixtures/rop3-parity-select/native-vectors.json), replayed through
 * src/packs/rop3/presentation/render/select-bar.js and the select adapter.
 *
 * Findings fixed:
 *   S1 the select opens with NO row highlighted: setSelect stores the cursor
 *      = row count (@0x4328c-0x43298). The first tap on a row only moves the
 *      cursor there (strhne @0x41f10); the second tap posts OK (-5). An OK key
 *      on "none" is ignored (@0x497b4); up/down from "none" lands on row 0
 *      (strh 0 @0x4984c). The port opened on row 0, so ONE tap committed.
 *   S2 the row painter is drawSelectBar: per row a 0x32302d body + 0x404040
 *      check box, the cursor row a 0xa69d90 drop shadow (blend 3), a
 *      0x5a554e-bordered 0xa69d90 body, the CMEff check sprite and a 0x5b5b5b
 *      check box; label text 0x48423f at (x+0x1d, y+6) wrapped at w-0x27.
 *      The port painted the dialogue sheet/divider/white text of
 *      drawTextFrame instead — and in production painted NOTHING: its row
 *      heights waited on a "factor byte" that is HEIGHT_HAN (GOT+0x7b4 =
 *      11, set once by HF_Initialize @0x63ba4).
 *   S3 the close fade (phase 1..7) reads the a1/a2/a3 byte tables @0x9fd90 /
 *      @0x9fd98 / @0x9fda0 (blink fill colour, cursor-row alpha, other rows).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-select', 'native-vectors.json'), 'utf8'));
const GLYPHS = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
const font = fs.existsSync(GLYPHS) ? createBitmapFont(JSON.parse(fs.readFileSync(GLYPHS, 'utf8'))) : null;
const [W, H] = V.source.lcd;
const SHOW_Y = V.source.showY;

test('guest words behind S1..S3', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), V.source.sha256);
  const pins = [
    [0x4328c, 0x03a02002, 'moveq r2,#2 (2-row select: cursor = 2 = none)'],
    [0x43294, 0x13a02003, 'movne r2,#3 (3-row select: cursor = 3 = none)'],
    [0x43298, 0xe1c720b0, 'strh r2,[r7] (_evtNtPopup cursor)'],
    [0x41f10, 0x11c830b0, 'strhne r3,[r8] (a tap on another row moves the cursor)'],
    [0x4984c, 0xe1c870b0, 'strh r7(=0),[r8] (up/down from none -> row 0)'],
    [0x42bc8, 0xe1d380d0, 'ldrsb r8,[r3] (HEIGHT_HAN, GOT+0x7b4) = the row-height factor'],
    [0x42c10, 0xe59fc1f0, 'ldr ip,=0xa69d90 (cursor row fill / shadow)'],
    // [SB-06 C19] the live STimer words the shipped seam now carries
    [0x4331c, 0xe1d220df, 'setSelect: ldrsb r2,[r2,#0xf] (show = operand 1)'],
    [0x43324, 0xe3520001, 'setSelect: cmp r2,#1'],
    [0x4332c, 0x03a02001, 'setSelect: moveq r2,#1'],
    [0x43330, 0xebfffdb0, 'setSelect: bl EventMgr_STimerOn'],
    [0x42a3c, 0xe5c56451, 'STimerOn: strb r6,[em,#0x451] (show)'],
    [0x42a44, 0xe3560000, 'STimerOn: cmp r6,#0'],
    [0x42a64, 0xea006720, 'STimerOn: b GM_LoadImage(i/IMG_STIMER)'],
    [0x49394, 0xe1d321fa, 'drawSelect: ldrsh r2,[r3,#0x1a] (seconds)'],
    [0x493e8, 0xe240003b, 'drawSelect: sub r0,r0,#0x3b (CX-0x3b)'],
    [0x493f4, 0xebfffe5a, 'drawSelect: bl EventMgr_drawSTimer'],
    [0x48dcc, 0xe5d53451, 'drawSTimer: ldrb r3,[r5,#0x451] (show gate)'],
    [0x48dd8, 0xe5953460, 'drawSTimer: ldr r3,[r5,#0x460] (loaded gate)'],
    [0x48de0, 0x1a00004d, 'drawSTimer: bne drawn arm'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
  const tbl = (va) => Array.from({ length: 7 }, (_, k) => BIN[va + k]);
  assert.deepEqual(tbl(0x9fd90), [...ROP3_SELECT_BAR.fade.a1]);
  assert.deepEqual(tbl(0x9fd98), [...ROP3_SELECT_BAR.fade.a2]);
  assert.deepEqual(tbl(0x9fda0), [...ROP3_SELECT_BAR.fade.a3]);
});

function textHash(texts) {
  const set = new Set();
  const ctx = {
    fillStyle: '',
    fillRect(x, y, w = 1, h = 1) {
      const c = this.fillStyle.slice(1);
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) set.add(`${x + dx},${y + dy},${c}`);
    },
  };
  for (const t of texts) {
    for (const g of rop3DrawWalk(rop3Cells(t.label), { x: t.x, y: t.y, width: t.width, pauseSkip: 0x7f, baseColor: '#48423f' }).glyphs) {
      rop3DrawGlyph(ctx, font, g.char, g.x, g.y, g.color);
    }
  }
  const px = [...set].map((q) => q.split(',')).map(([x, y, c]) => [+x, +y, c])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
  return crypto.createHash('sha1').update(px.map((q) => q.join(',')).join(';')).digest('hex');
}

test('S1: every corpus select opens at the native popup words (x, y arm, rows, cursor = none)', () => {
  assert.ok(V.selects.length >= 60);
  for (const s of V.selects) {
    const p = rop3SelectPopup({ op: s.op, labels: s.labels, lcdW: W, lcdH: H, showY: SHOW_Y });
    assert.deepEqual([p.x, p.y, p.rows, p.width, p.cursorNone], [s.popup.x, s.popup.y, s.popup.rows, s.popup.width, s.popup.cursor], `op${s.op} ${JSON.stringify(s.labels)}`);
  }
});

test('S2/S3: drawSelect call lists (cursor none/0..n-1, fade phases 1..7) and label pixels equal the guest', (t) => {
  for (const s of V.selects) {
    const p = rop3SelectPopup({ op: s.op, labels: s.labels, lcdW: W, lcdH: H, showY: SHOW_Y });
    for (const [k, d] of Object.entries(s.draws)) {
      const phase = k.startsWith('p') ? Number(k.slice(1)) : 0;
      const cursor = k.startsWith('p') ? 0 : Number(k);
      const plan = rop3SelectDrawPlan(p, s.labels, { cursor, phase, timerSeconds: s.popup.timer, CX: W >> 1 });
      assert.deepEqual(plan.calls, d.calls, `op${s.op} ${k} ${JSON.stringify(s.labels)}`);
      if (font) assert.equal(textHash(plan.texts), d.pix, `op${s.op} ${k} label pixels`);
    }
  }
  if (!font) t.diagnostic('font-glyphs.json not staged — label pixels skipped');
});

test('S1: checkTouchSelect over a grid — move on another row, OK on the cursor row, misses inert', () => {
  let n = 0;
  for (const s of V.selects) {
    const p = rop3SelectPopup({ op: s.op, labels: s.labels, lcdW: W, lcdH: H, showY: SHOW_Y });
    for (const [cur, x, y, after, ok] of s.touch) {
      const r = rop3SelectTouch(p, s.labels, cur, x, y);
      assert.deepEqual([r.cursor, r.ok], [after, ok === 1], `op${s.op} cursor ${cur} tap (${x},${y})`);
      n += 1;
    }
  }
  assert.ok(n > 10000, `${n} grid taps`);
});

test('S1: the adapter honours "none": first tap moves, second confirms; OK on none ignored; up/down from none -> row 0', async () => {
  const { createRoP3SelectAdapter } = await import("../../../src/packs/rop3/presentation/ui/select.js");
  const calls = [];
  let selected = 3; // setSelect @0x43298: cursor = row count
  const session = {
    selectState: () => ({ options: [{ labelText: '가' }, { labelText: '나' }, { labelText: '다' }], selected, closePhase: 0, id: 's', opcode: 87 }),
    selectShift: (d) => { calls.push(['shift', d]); selected = Math.max(0, Math.min(2, selected + d)); return {}; },
    selectConfirm: (row, id) => { calls.push(['confirm', row, id]); return {}; },
    selectBack: () => true,
  };
  const a = createRoP3SelectAdapter({ publish: () => {}, session, deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }) });
  a.mount();
  assert.equal(a.handleKey('OK'), 'ignored', 'OK on none (@0x497b4)');
  assert.equal(a.handlePointer(100, 290), 'move', 'first tap on row 0 only moves the cursor');
  assert.equal(selected, 0);
  assert.equal(a.handlePointer(100, 290), 'confirm', 'second tap posts OK');
  selected = 3;
  assert.equal(a.handleKey('up'), 'shift:first');
  assert.equal(selected, 0, 'up from none lands row 0 (strh 0 @0x4984c)');
  assert.deepEqual(calls, [['shift', -3], ['confirm', 0, 's'], ['shift', -3]]);
});

test('STimer: drawSTimer @0x48d64 call list + timeout replay the guest (limits 3..65 s, shown/unshown, a pause window, close phase)', async () => {
  const fsm = await import('node:fs');
  const pathm = await import('node:path');
  const { rop3STimerDraw } = await import("../../../src/packs/rop3/presentation/render/select-bar.js");
  const { rop3STimerSeconds } = await import("../../../src/packs/rop3/domain/select-timer.js");
  const F = pathm.resolve(pathm.dirname(fileURLToPath(__TESTS_URL)), 'fixtures/rop3-parity-select/stimer-vectors.json');
  const V = JSON.parse(fsm.readFileSync(F, 'utf8'));
  assert.deepEqual(V.image, { name: 'i/IMG_STIMER', w: 80, h: 11 });
  let rows = 0;
  for (const c of V.cases) {
    let pausedAt = null;
    let resumedAt = null;
    for (const [t, calls] of c.rows) {
      if (c.pauseAt !== null && pausedAt === null && t >= c.pauseAt) pausedAt = t;
      if (pausedAt !== null && resumedAt === null && t >= c.pauseAt + 2000) resumedAt = t;
      const elapsed = pausedAt === null ? t : (resumedAt === null ? pausedAt : t - resumedAt + pausedAt);
      const d = rop3STimerDraw({ x: c.x, y: c.y, limitMs: c.secs * 1000, elapsedMs: elapsed, totalSec: c.secs, show: c.show, loaded: c.show === 1, closePhase: c.close, digitW: V.image.w / 10, digitH: V.image.h });
      assert.deepEqual(d.calls, calls, `secs ${c.secs} show ${c.show} (${c.x},${c.y}) pause ${c.pauseAt} close ${c.close} t ${t}`);
      rows += 1;
    }
  }
  assert.ok(rows > 8000);
  // floor seconds: a 10 s select shows 9 one millisecond in and expires with < 1 s left
  assert.equal(rop3STimerSeconds(10000, 1), 9);
  assert.equal(rop3STimerSeconds(10000, 9001), 0);
});

test('STimer: the right softkey (GameMenu over the select) pauses the clock; the next row-cursor frame resumes it', async () => {
  const fsm = await import('node:fs');
  const BIN = fsm.readFileSync(new URL('../.analysis/rop3/native/guest3.arm32', __TESTS_URL));
  // EventMgr_KeyPressed: ldr r4,[_evtNtPopup,#0x1c]; cmp r4,#0; bne; mov r0,#1; bl EventMgr_STimerPause; ... b GameMenu_OnMsgOpen
  assert.equal(BIN.readUInt32LE(0x49818), 0xe3a00001, 'mov r0,#1 @0x49818');
  assert.equal(((BIN.readUInt32LE(0x4981c) & 0xffffff) << 8 >> 6) + 0x4981c + 8, 0x4288c, 'bl EventMgr_STimerPause @0x4981c');
  const { RoP3GameSession } = await import("../../../src/packs/rop3/application/vm.js");
  const { ROP3_PACK } = await import("../../../src/game/registry.js");
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] }, functions: { count: 1, chunks: [{ id: 0, position: 0, length: 6, hex: '570a01020305' }] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50); // resume frame
  s.advanceGameTime(3000);
  assert.equal(s.select.timerElapsedMs, 3000);
  assert.equal(s.pauseSelectTimer(), true);
  s.advanceGameTime(50); // the menu closed: this frame resumes, accrues nothing
  assert.equal(s.select.timerElapsedMs, 3000);
  s.advanceGameTime(100);
  assert.equal(s.select.timerElapsedMs, 3100);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-title-menu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-title-menu", async () => {
/** Pack-3 (검은방 3) native-parity pins — TITLE + MAIN MENU + HUD banner dim.
 *
 *  Native: .analysis/rop3/native/guest3.arm32 (text segment: file offset ==
 *  vaddr). Each pinned behaviour quotes the instruction words it rests on.
 *   1. Title entry state (Title_SetElementFunc / _isTouchPhone) and the
 *      motion-byte key dispatch (Title_KeyPressed @0x3ff44).
 *   2. Title_drawUDGra: four MULTIPLY blits + two black bars.
 *   3. MainMenu_Render @0x70c4c: gbm rows (no text), alpha-0x7f unselected
 *      rows, the _cSprMM select sprite, the backdrop (GameMenu_drawBg).
 *   4. GameFrame_drawTitle dim: mode-3 multiply, edge colour 0x918a84.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const w = (va) => ELF.readUInt32LE(va);

test('title entry + key dispatch are the guest words', () => {
  assert.equal(w(0x3fb38), 0xe3e00000, 'Title_SetElementFunc: mvn r0,#0 -> setPressMot(-1)');
  assert.equal(w(0x6da7c), 0xe3a00001, 'MainFrame_IsTouchPhone: mov r0,#1 -> _isTouchPhone = 1');
  assert.deepEqual(initialRoP3TitleState(), { motion: 0, titleCell: 0, pressMot: -1, pressCell: 0, flag: 1 });
  assert.equal(w(0x3ff58), 0xe2432001, 'sub r2,r3,#1 (motion-1)');
  assert.equal(w(0x3ff5c), 0xe3520003, 'cmp r2,#3 -> motion 1..4 = changeSprMot(5)');
  assert.equal(w(0x3ff64), 0xe3530000, 'cmp r3,#0 -> motion 0 = changeSprMot(1)');
  const s0 = initialRoP3TitleState();
  const s1 = titleKeyPress(s0);
  assert.equal(s1.event, null);
  assert.deepEqual([s1.state.motion, s1.state.pressMot], [1, 3], 'intro skip shows the TOUCH variant (+3)');
  const s5 = titleKeyPress({ ...s1.state, motion: 3 });
  assert.deepEqual([s5.state.motion, s5.state.pressMot], [5, 5]);
  assert.equal(titleKeyPress(s5.state).event, 'goNext');
  assert.deepEqual(changeTitleSprMot(s0, 1).pressMot, 3);
});

test('Title_drawUDGra: four blend-3 blits, alpha 0xff, two CY-0xa0 bars', () => {
  assert.equal(w(0x3fc54), 0xe3a09003, 'mov sb,#3 -> [sp,#0x24] = the blend slot (SP_drawSprite p8>>2 slot @0x8b120)');
  assert.equal(w(0x3fc58), 0xe3a0b0ff, 'mov fp,#0xff -> alpha');
  const ud = describeRoP3TitleUDGra();
  assert.equal(ud.filter((d) => d.kind === 'gm-image' && d.blend === 3 && d.alpha255 === 255).length, 4);
  assert.deepEqual(ud.filter((d) => d.kind === 'clear').map((d) => [d.y, d.h]), [[0, 40], [360, 40]]);
});

test('MainMenu_Render: gbm rows, unselected at change255Alpha(0x32), select sprite, backdrop', () => {
  assert.equal(w(0x70c88), 0xe283300c, 'logo y = CY+0xc');
  assert.equal(w(0x70c8c), 0xe3a07012, 'logo anchor 0x12');
  assert.equal(w(0x70d14), 0xe2833004, 'row gbm child = order[i]+4');
  assert.equal(w(0x70d2c), 0xe3a00032, 'DM_change255Alpha(0x32) -> 0x7f');
  assert.equal(w(0x70d34), 0xe3a0e010, 'flip 0x10');
  assert.equal(w(0x70d3c), 0xe3a02011, 'anchor 0x11');
  assert.equal(w(0x70d94), 0xe286601d, 'row stride 0x1d');
  assert.equal(w(0x6f724), 0xe244403c, '_iMMSY = CY-0x3c');
  assert.equal(w(0x70e10), 0xe28aa00b, 'select sprite y + 0xb');
  assert.equal(w(0x70e7c), 0xe3a0100c, 'corner gbm child 0xc');
  assert.equal(w(0x70e88), 0xe3a0c024, 'corner anchor 0x24 at (W, H)');
  assert.equal(w(0x55bc4), 0xe3a02006, 'GameMenu_drawBg backdrop SPR_TITLE action 6');
  const maxFrame = (key, action) => (key === 'TITLE' ? 31 : (action & 1 ? 0 : 2));
  const anim = createRoP3MainMenuAnim(2, 0);
  assert.equal(anim.selMot, 4, 'setSelMot(curSel*2)');
  const plan = describeRoP3MainMenuNative(2, anim, maxFrame);
  const rows = plan.draws.filter((d) => d.kind === 'gbm' && d.child >= 4 && d.child <= 8);
  assert.deepEqual(rows.map((d) => [d.child, d.y, d.alpha255 ?? 255]),
    [[4, 140, 0x7f], [5, 169, 0x7f], [6, 198, 255], [7, 227, 0x7f], [8, 256, 0x7f]]);
  assert.equal(plan.draws.some((d) => d.kind === 'text-outline' || d.kind === 'mm-row'), false, 'rows are art, never text');
  const spr = plan.draws.find((d) => d.sprite === 'MMSPR');
  assert.deepEqual([spr.action, spr.y, spr.flags], [4, 209, 0x12]);
  assert.deepEqual(plan.draws.at(-1), { kind: 'gbm', record: 'i/MGR_MM', child: 0xc, x: 240, y: 400, anchor: 0x24 });
  assert.deepEqual(plan.draws.slice(0, 3).map((d) => d.kind), ['clear', 'sprite', 'udgra']);
  // select-in (even action) hands over to its loop (odd) after the overrun
  let a = plan.next;
  for (let i = 0; i < 4; i += 1) a = describeRoP3MainMenuNative(2, a, maxFrame).next;
  assert.equal(a.selMot, 5);
  assert.equal(rop3MainMenuSetSelMot(a, 0).selMot, 0);
  assert.deepEqual(rop3DmAnchorTopLeft(240, 400, 62, 18, 0x24), [178, 382]);
});

test('GameFrame_drawTitle dim: mode 3 (multiply), colours 0x564c42 / edge 0x918a84', () => {
  assert.equal(w(0x4f9ec), 0xe3a0e003, 'mov lr,#3 -> DM_FillRectBlendingRGB mode 3');
  assert.equal(w(0x4fbd0), 0x564c42);
  assert.equal(w(0x4fbd4), 0x918a84);
  assert.equal(ROP3_HUD_BANNER.dimColorEdge, '#918a84');
  const op0 = describeHudTitleBannerDraw({ step: 0, lcd: { W: 240, H: 400, CX: 120, CY: 200 } })[0];
  assert.deepEqual([op0.color, op0.mode], ['#918a84', 3]);
  assert.equal(describeHudTitleBannerDraw({ step: 9, lcd: { W: 240, H: 400, CX: 120, CY: 200 } })[0].color, '#564c42');
});

test('MissionData_drawBase: gbm + byte-in-percent line + four multiply strips, text only when a2 != 0', async () => {
  const { describeRoP3MissionPopDraw, paintRoP3MissionPop, rop3Change255Alpha } = await import("../../../src/packs/rop3/presentation/render/mission-popup.js");
  const P = await import("../../../src/packs/rop3/presentation/render/prim565.js");
  assert.equal(w(0x346c4), 0xe3a0e021, 'anchor 0x21');
  assert.equal(w(0x346c8), 0xe3a01010, 'i/MGR_CM child 0x10');
  assert.equal(w(0x3493c), 0x796747);
  assert.equal(w(0x34940), 0xbab9b7);
  assert.equal(w(0x34944), 0x989794);
  assert.equal(w(0x34948), 0x75726f);
  assert.equal(w(0x3494c), 0x4c4944);
  assert.equal(w(0x34728), 0xe3a07003, 'mov r7,#3 -> blend mode 3');
  assert.equal(rop3Change255Alpha(0x32), 0x7f);
  const ops = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2: 0, id: 3 });
  assert.deepEqual(ops.map((o) => o.kind), ['gbm', 'fillAlpha', 'fillBlendAlpha', 'fillBlendAlpha', 'fillBlendAlpha', 'fillBlendAlpha']);
  assert.deepEqual(ops.slice(2).map((o) => [o.x, o.w]), [[130, 2], [132, 3], [135, 4], [139, 0x65]]);
  assert.equal(ops[1].pct, 0xff, 'the alpha BYTE feeds the percent slot (wraps to 138/255)');
  assert.equal(describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2: 0x32, id: 3 }).filter((o) => o.kind === 'text').length, 2);
  // Painting equals the primitives applied in order on a 565 framebuffer.
  const fbA = P.rop3ArrayFb565(240, 400, new Uint16Array(240 * 400).fill(0x8410));
  const fbB = P.rop3ArrayFb565(240, 400, new Uint16Array(240 * 400).fill(0x8410));
  paintRoP3MissionPop(fbA, ops.filter((o) => o.kind !== 'gbm'), {});
  P.dmFillRectAlphaRGB(fbB, 130, 17, 0x6e, 1, 0xff, 0x796747);
  for (const [x, ww, c] of [[130, 2, 0xbab9b7], [132, 3, 0x989794], [135, 4, 0x75726f], [139, 0x65, 0x4c4944]]) {
    P.dmFillRectBlendingAlphaRGB3(fbB, x, 18, ww, 0x10, 3, 0xff, c);
  }
  assert.deepEqual(fbA.data, fbB.data);
});

test('UDGra blit 4 (180°, flip 0x10) resolves to flip 0x0c = H+V mirror (not a wild read on pack 3)', () => {
  // GM_DrawImageBlendingRotateClip @0x5b27c: sb = index of the flip in the
  // rodata table {0x10, 8, 4, 0x0c} @0xa000c (copied to sp+0x4c); at 180/270
  // `mvneq sb,sb / addeq sb,sb,#0x50 / ldrbeq r4,[sb,sp]` reads table[3-idx].
  assert.deepEqual([...ELF.subarray(0xa000c, 0xa0010)], [0x10, 8, 4, 0x0c]);
  assert.equal(w(0x5b33c), 0x01e09009, 'mvneq sb, sb');
  assert.equal(w(0x5b340), 0x02899050, 'addeq sb, sb, #0x50');
  const ud = describeRoP3TitleUDGra();
  assert.deepEqual([ud[3].flip, ud[3].angle], [0x10, 180], 'flip index 0 -> table[3] = 0x0c (both mirrors), the port 180 fold');
});

test('StartMenu_Render: paper-gated HF rows (dim 0x5f5b54 / white+0x4d4942 outline), CM effect at (CX-0x22, y-12), title gbm', async () => {
  const { describeRoP3StartMenuNative, rop3StartMenuInputOpen, ROP3_STARTMENU_NATIVE: N } = await import("../../../src/packs/rop3/presentation/render/start-menu.js");
  const { createPaperMachine } = await import("../../../src/packs/rop3/presentation/render/menu.js");
  assert.equal(w(0x8ebd8), 0xe3530011, 'cmp r3,#0x11 (paper settled gate)');
  assert.equal(w(0x8ec08), 0xe2499019, 'sub sb,sb,#0x19 (row y0 = CY-0x19)');
  assert.equal(w(0x8ec0c), 0xe2432022, 'sub r2,r3,#0x22 (CM effect x = CX-0x22)');
  assert.equal(w(0x8ed80), 0x005f5b54);
  assert.equal(w(0x8ed84), 0x004d4942);
  assert.equal(w(0x8f058), 0xe3a0000f, 'StartMenu_OnMsgOpen(1): changePaperState(0xf)');
  assert.equal(w(0x6fed0), 0xe2433050, 'MainMenu_drawTitle y = CY-0x50');
  const paper = createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x0f);
  const maxFrame = (key, a) => (key === 'GMP' ? 2 : key === 'CMEFF' ? 3 : 31);
  let st = { curSel: 1, mainSel: 0, bgCell: 0, frame: 1, paper, cm: { action: 1, cell: 0 } };
  let plan = describeRoP3StartMenuNative(st, maxFrame, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(plan.draws.some((d) => d.kind === 'hftext'), false, 'no rows while the paper slides in');
  assert.equal(rop3StartMenuInputOpen(paper.paperMot), false, 'StartMenu_KeyPressed ignores keys while the paper moves');
  for (let i = 0; i < 3; i += 1) { plan = describeRoP3StartMenuNative({ ...st, ...plan.next, paper }, maxFrame, ['a', 'b', 'c', 'd', 'e']); }
  assert.equal(paper.paperMot, 0x11, '0xf settles to 0x11 (PAPER_CHAIN @0x55300)');
  const texts = plan.draws.filter((d) => d.kind === 'hftext');
  assert.deepEqual(texts.map((t) => [t.y, t.color, t.outline ?? null]),
    [[175, N.dim, null], [199, N.sel, N.outline], [223, N.dim, null], [247, N.dim, null], [271, N.dim, null]]);
  const cm = plan.draws.find((d) => d.sprite === 'CMEFF');
  assert.deepEqual([cm.x, cm.y, cm.action], [86, 187, 1]);
  assert.deepEqual(plan.draws.find((d) => d.kind === 'gbm'), { kind: 'gbm', record: 'i/MGR_MM', child: 4, x: 10, y: 120, anchor: 9 });
  // the CM cell holds on its last frame (@0x78b24)
  let cmCell = 0;
  for (let i = 0; i < 6; i += 1) { const p = describeRoP3StartMenuNative({ ...st, paper, cm: { action: 1, cell: cmCell } }, maxFrame, []); cmCell = p.next.cm.cell; }
  assert.equal(cmCell, 3);
  st = null;
});

test('MenuFrame_drawPopupMsg: i/MGR_GUI child 0x16 four-quadrant frame at y=(H-19)/2, black centred text', async () => {
  const { describeRoP3PopupMsgDraw, rop3PopupMsgY } = await import("../../../src/packs/rop3/presentation/ui/popup.js");
  assert.equal(w(0x78508), 0xe3a01016, 'Gbm child 0x16');
  assert.equal(w(0x774c8), 0xe2844004, 'h = rows*(HEIGHT_HAN+4) + 4');
  assert.equal(rop3PopupMsgY(400), 190);
  const plan = describeRoP3PopupMsgDraw({ gbmW: 120, gbmH: 30, text: 'x' });
  assert.deepEqual(plan.draws.slice(0, 4).map((d) => [d.left, d.top, d.mirrorX, d.mirrorY]),
    [[0, 190, false, false], [120, 190, true, false], [0, 220, false, true], [120, 220, true, true]]);
  assert.deepEqual(plan.draws[4], { kind: 'text', text: 'x', x: 120, y: 194, color: '#000000', anchor: 1 });
});

test('GameMenu in-game frame: wash, paper at CY, strip at (CX,0), caption record/y/gate, main paper, SysMenu leaf', async () => {
  const M = await import("../../../src/packs/rop3/presentation/render/menu.js");
  assert.equal(w(0x55b58), 0xe3a06028, 'wash percent 0x28 (states other than 1/2)');
  assert.equal(w(0x5370c), 0xe2444046, 'drawTitle(0) y = CY-0x46');
  assert.equal(w(0x53768), 0xe244403e, 'drawTitle(1) y = H-0x3e');
  assert.equal(w(0x53724), 0xe3520802, 'cmp tab,#2 (<<16): tabs 0..2 -> _cGUIImage');
  assert.equal(w(0x550e8), 0xe28ee007, 'drawMainPaper y = H+7');
  assert.equal(w(0x5702c), 0xe353000d, 'SysMenu_Render gate: paper 0xd');
  assert.equal(w(0x5707c), 0xe2432025, 'SysMenu CM effect x = CX-0x25');
  assert.equal(w(0x571dc) >>> 12, 0xe59fc, 'outline literal load'); // ldr ip,=0x4e4842
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  assert.equal(M.describeGameMenuTitleNative({ tab: 1, state: 3, frm: 0, paperMot: 0x11, isMain: true, lcd }).record, 'i/MGR_GUI');
  assert.equal(M.describeGameMenuTitleNative({ tab: 4, state: 3, frm: 0, paperMot: 0x0d, isMain: false, lcd }).y, 130);
  assert.equal(M.describeGameMenuTitleNative({ tab: 4, state: 3, frm: 0, paperMot: 9, isMain: false, lcd }), null, 'gated off while the paper moves (9)');
  assert.equal(M.describeGameMenuTitleNative({ tab: 0, state: 4, frm: 1, paperMot: -1, isMain: true, lcd }).alpha255, 127);
  const box = { tab: 0 };
  const ui = M.createGmUiMachine({ tab: () => box.tab });
  const paper = M.createPaperMachine({});
  ui.changeGmUiState(1); paper.changePaperState(-1);
  const maxFrame = () => 3;
  const f = M.describeRoP3GameMenuFrame({ ui, paper, tab: 0, isMain: true, maxFrame, lcd });
  assert.deepEqual(f.draws[0], { kind: 'fillAlpha', x: 0, y: 0, w: 240, h: 400, pct: 20, color: 0 });
  assert.ok(f.draws.some((d) => d.sprite === 'GMP' && d.action === 0x11 && d.y === 407), 'drawMainPaper on the strip');
  let ev = [];
  for (let i = 0; i < 6; i += 1) ev = ev.concat(M.describeRoP3GameMenuFrame({ ui, paper, tab: 0, isMain: true, maxFrame, lcd }).events);
  assert.ok(ev.includes('opened'), 'the open animation lands in state 3 after its native frames');
  const sys = M.describeRoP3SysLeaf({ paperMot: 0x0d, curSel: 1, labels: ['a', 'b', 'c', 'd'], cm: { action: 0, cell: 0 }, maxFrame, lcd });
  assert.deepEqual(sys.draws.filter((d) => d.kind === 'hftext').map((d) => [d.y, d.color, d.outline ?? null]),
    [[201, 0x5f5b54, null], [223, 0xffffff, 0x4e4842], [245, 0x5f5b54, null], [267, 0x5f5b54, null]]);
  assert.deepEqual(sys.draws.find((d) => d.sprite === 'CMEFF') && [sys.draws.find((d) => d.sprite === 'CMEFF').x, sys.draws.find((d) => d.sprite === 'CMEFF').y], [83, 211]);
  const saving = M.describeRoP3SysLeaf({ paperMot: 0x0d, curSel: 0, cm: { action: 0, cell: 0 }, saving: { text: 's' }, maxFrame, lcd });
  assert.deepEqual(saving.draws[0], { kind: 'fillBlend', x: 8, y: 217, w: 0xe1, h: 0x27, mode: 3, color: 0xdfdfdf });
  assert.deepEqual([saving.draws[1].y, saving.draws[1].color, saving.draws[1].outline], [231, 0xb7b7b7, 0x494949]);
});

test('QuickSave_Render in-room band: mode 3 0x6e685c at (CX-0x70, CY-0x17, 0xe1, 0x28), text 0xdbd6cf/0x494949', async () => {
  const { describeRoP3QuickSaveBand } = await import("../../../src/packs/rop3/presentation/render/menu.js");
  assert.equal(w(0x53330), 0xe2422017, 'sub r2,r2,#0x17');
  assert.equal(w(0x533c4), 0x006e685c);
  assert.equal(w(0x533cc), 0x00dbd6cf);
  const ops = describeRoP3QuickSaveBand({ text: 't', lcd: { W: 240, H: 400, CX: 120, CY: 200 } });
  assert.deepEqual(ops[0], { kind: 'fillBlend', x: 8, y: 177, w: 0xe1, h: 0x28, mode: 3, color: 0x6e685c });
  assert.deepEqual([ops[1].y, ops[1].color, ops[1].outline, ops[1].anchor], [192, 0xdbd6cf, 0x494949, 1]);
});

test('HelpMenu / QuitGame leaves: native geometry, paging, scrollbar and the 아니오 default', async () => {
  const M = await import("../../../src/packs/rop3/presentation/render/menu.js");
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  assert.equal(w(0x52d08), 0xe3a0000a, 'HelpMenu_OnMsgOpen paper 0xa');
  assert.equal(w(0x56d80), 0x13a0200e, 'HelpMenu_Render in-game gate 0xe');
  assert.equal(w(0x56dd0), 0xe2488023, 'help title y = CY-0x23');
  assert.equal(w(0x56e44), 0xe3a09009, 'page dots anchor 9');
  assert.equal(w(0x52864), 0xe245506a, 'page text x = CX-0x6a');
  assert.equal(w(0x52708), 0xe5c23000, 'QuitGame_OnMsgOpen: strb 0 -> _isYesNoLSel (아니오)');
  assert.equal(w(0x52714), 0xe3a0000a, 'QuitGame paper 0xa');
  assert.equal(w(0x56b64), 0xe28aa040, 'yes/no y = CY+0x40');
  const help = M.describeRoP3HelpLeaf({ paperMot: 0x0e, page: 1, scroll: 0, title: 't', pageText: 'x', lineCount: 12, lcd });
  assert.deepEqual(help[0], { kind: 'hftext', text: 't', x: 113, y: 165, color: 0xffffff, outline: 0x555555, anchor: 1 });
  assert.deepEqual(help.filter((d) => d.record === 'i/MGR_CM' && d.y === 188).map((d) => [d.x, d.child]).slice(0, 3), [[40, 7], [60, 8], [80, 7]]);
  assert.deepEqual(help.find((d) => d.kind === 'hfpage'), { kind: 'hfpage', text: 'x', x: 14, y: 218, w: 0xc6, from: 0, lines: 6, color: 0xffffff });
  assert.equal(M.rop3HelpPageScroll(12), 3, '(12-1-6)/2 + 1');
  assert.deepEqual(M.describeRoP3ScrollBar({ x: 223, y: 237, count: 4, index: 2, h: 0x4f }).map((d) => [d.kind, d.child ?? d.color, d.x, d.y]),
    [['gbm', 0x0d, 217, 226], ['rect', 0x4a4640, 223, 237], ['gbm', 9, 216, 255], ['gbm', 0x0a, 217, 314]]);
  assert.equal(M.describeRoP3HelpLeaf({ paperMot: 0x0e, page: 7, lcd }).some((d) => d.record === 'i/IMG_GAMEINFO_HELP'), true);
  assert.equal(M.describeRoP3HelpLeaf({ paperMot: 0x0e, page: 6, pageText: 'p', lcd }).some((d) => d.text === 'v.1.0.2' && d.color === 0x383428), true);
  const q = M.describeRoP3QuitLeaf({ paperMot: 0x0e, yesSel: 0, body: 'b', yes: '예', no: '아니오', cm: { action: 3, cell: 0 }, maxFrame: () => 2, lcd });
  assert.deepEqual(q.draws.filter((d) => d.kind === 'hftext').map((d) => [d.text, d.x, d.color, d.outline ?? null]), [['예', 65, 0x4d4942, null], ['아니오', 161, 0xffffff, 0x494949]]);
  assert.deepEqual([q.draws.at(-1).x, q.draws.at(-1).y], [134, 258]);
});

/* -------- OptMainMenu + Sound / Graphics / Speed pages (Unicorn vectors) -------- */

test('option pages: render lists, keys, taps and opens replay the guest (rop3-optmenu-cpu.py)', async () => {
  const O = await import("../../../src/packs/rop3/presentation/render/option-menu.js");
  const { isMovingPaperMot } = await import("../../../src/packs/rop3/presentation/render/menu.js");
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-title-menu', 'optmenu-vectors.json'), 'utf8'));
  // The Android build's sound page is on/off: MainFrame_Initialize sets
  // _isSndVolOnOffMode = 1 (@0x6e68c mov r6,#1; @0x6e6d8 strb r6,[r5]).
  assert.equal(w(0x6e68c), 0xe3a06001);
  assert.equal(w(0x6e6d8), 0xe5c56000);
  assert.equal(w(0x53e60), 0xe2211001, 'keyLR on/off arm: eor r1,r1,#1');
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const text = (id) => `T:0:${id}`;
  const maxFrame = () => 3;
  // Native call list -> comparable ops (HF/fg pens folded in).
  const nativeOps = (calls) => {
    let pen = null; let fg = null; const out = [];
    for (const c of calls) {
      const [n, ...a] = c;
      if (n === 'HF_SetColor') pen = a[0];
      else if (n === 'DM_SetFgColor') fg = a[0];
      else if (n === 'DM_FillRectRGB') out.push(['rect', a[1], a[2], a[3], a[4], a[5]]);
      else if (n === 'DM_FillRect') out.push(['rect', a[1], a[2], a[3], a[4], fg, 'fg']);
      else if (n === 'HF_DrawText') out.push(['text', a[1], a[2], a[3], pen]);
      else if (n === 'HF_DrawTextOutline') out.push(['text', a[1], a[2], a[3], pen, a[4]]);
      else if (n === 'HF_DrawText2') out.push(['page', a[1], a[2], a[3], a[4], pen]);
      else if (n === 'CMEff') out.push(['cm', a[0], a[1], a[2]]);
      else if (n === 'Constant_drawBorderRect') out.push(['border', ...a.slice(0, 7)]);
      else if (n === 'DM_FillRectBlendingRGB') out.push(['blend', a[1], a[2], a[3], a[4], a[5], a[6]]);
      else if (n === 'Gbm_DrawGbmImg') out.push(['gbm', a[1], a[2], a[3], a[4]]);
      else if (n === 'DM_DrawEffect') out.push(['fx', ...a.slice(0, 6)]);
      else throw new Error(`unmapped native call ${n}`);
    }
    return out;
  };
  const portOps = (draws) => draws.map((d) => {
    if (d.kind === 'rect') return d.fg ? ['rect', d.x, d.y, d.w, d.h, d.color, 'fg'] : ['rect', d.x, d.y, d.w, d.h, d.color];
    if (d.kind === 'hftext') return Number.isInteger(d.outline) ? ['text', d.x, d.y, d.text, d.color, d.outline] : ['text', d.x, d.y, d.text, d.color];
    if (d.kind === 'hfpage') return ['page', d.x, d.y, d.w, d.text, d.color];
    if (d.kind === 'sprite') return ['cm', d.slot, d.x, d.y];
    if (d.kind === 'border') return ['border', d.x, d.y, d.w, d.h, d.t, d.color, d.pct];
    if (d.kind === 'fillBlend') return ['blend', d.x, d.y, d.w, d.h, d.mode, d.color];
    if (d.kind === 'gbm' && d.flip) return ['fx', d.child, d.x, d.y, d.flip, d.alpha255, d.anchor];
    if (d.kind === 'gbm') return ['gbm', d.child, d.x, d.y, d.anchor];
    throw new Error(`unmapped port op ${d.kind}`);
  });
  for (const r of V.renders) {
    // MainFrame_Initialize @0x6e68c/@0x6e6d8 sets _isSndVolOnOffMode = 1 on the
    // shipped build: the vector's sound rows are the compact CY-12+22*i ladder.
    const st = O.createRoP3OptState({ sel: r.sel, inGame: r.inGame === 1, onoff: 1 });
    st.page = r.page;
    st.cur[r.page] = r.cur;
    const draws = r.page === 'main'
      ? O.describeRoP3OptMain({ st, paperMot: r.paper, maxFrame, lcd, text })
      : O.describeRoP3OptSub({ st, paperMot: r.paper, maxFrame, lcd, text });
    assert.deepEqual(portOps(draws), nativeOps(r.calls), `render ${r.page} inGame:${r.inGame} paper:${r.paper} cur:${r.cur} sel:${r.sel}`);
  }
  // Keys + taps: cursor, cells, CMEff slots and the side-effect trace.
  const IGNORE = new Set(['MainFrame_ElementAt', 'stuSetPage', 'stuAttachPage', 'MainFrame_initTouchPoint']);
  const sameCalls = (port, native, label) => {
    const nat = native.filter((c) => !IGNORE.has(c[0]));
    assert.deepEqual(port.map((c) => c[0]), nat.map((c) => c[0]), `${label}: call names`);
    port.forEach((c, i) => { if (c.length > 1) assert.equal(c[1], nat[i][1], `${label}: ${c[0]} arg`); });
  };
  assert.equal(w(0x558c4), 0xe3a0000f, 'OptMainMenu_OnMsgOpen(1) out of game: mov r0,#0xf @0x558c4');
  assert.equal(w(0x558a0), 0xe3a00011, 'OptMainMenu_OnMsgOpen(0) out of game: mov r0,#0x11 @0x558a0');
  assert.equal(w(0x558b0), 0xe3a01005, 'OptMainMenu_OnMsgOpen(1) out of game: 5 rows @0x558b0');
  assert.equal(w(0x55890), 0xe3a00015, 'OptMainMenu stuSetPage(0x15) @0x55890');
  assert.equal(w(0x53c28), 0xe3a00017, 'OptSndMenu stuSetPage(0x17) @0x53c28');
  assert.equal(w(0x52fd8), 0xe3a00018, 'OptGrpMenu stuSetPage(0x18) @0x52fd8');
  assert.equal(w(0x52ea0), 0xe3a00019, 'OptSpdMenu stuSetPage(0x19) @0x52ea0');
  assert.deepEqual(O.ROP3_OPT_TD_PAGES_OUT, { main: 0x15, snd: 0x17, grp: 0x18, spd: 0x19 });
  for (const v of V.inputs) {
    const st = O.createRoP3OptState({ sel: v.sel, inGame: v.inGame !== 0 });
    st.page = v.page;
    st.cur[v.page] = v.cur;
    st.cm = v.cm.map((c) => [...c]);
    const label = `${v.kind} ${v.page} inGame:${v.inGame ?? 1} cur:${v.cur} ${v.kind === 'key' ? `key:${v.key} paper:${v.paper}` : `act:${v.act}`}`;
    const calls = v.kind === 'key'
      ? O.rop3OptKey(st, v.key, { paperMot: v.paper, isMoving: isMovingPaperMot })
      : O.rop3OptTap(st, v.act);
    assert.equal(st.cur[v.page], v.out.cur, `${label}: cursor`);
    assert.deepEqual(st.sel, v.out.sel, `${label}: _iOptionSel`);
    assert.deepEqual(st.cm, v.out.cm, `${label}: _cEffSprMot`);
    sameCalls(calls, v.calls, label);
  }
  for (const v of V.opens) {
    const st = O.createRoP3OptState({ sel: v.sel, inGame: v.inGame !== 0 });
    st.cur[v.page] = 2;
    st.cm = Array.from({ length: 5 }, () => [0x13, 2]);
    const calls = v.page === 'main' ? O.rop3OptOpenMain(st, v.arg === 1) : O.rop3OptOpenSub(st, v.page);
    const label = `open ${v.page}(${v.arg}) inGame:${v.inGame ?? 1}`;
    assert.equal(st.cur[v.page], v.out.cur, `${label} cursor`);
    assert.deepEqual(st.cm, v.out.cm, `${label} CMEff`);
    sameCalls(calls, v.calls, label);
  }
  assert.ok(V.renders.length === 108 && V.inputs.length === 1188 && V.opens.length === 30 && V.inputs.some((v) => v.inGame === 0 && v.kind === 'touch'));
});

/* ---------------- QuickMenu (HUD '3' item bag) — Unicorn vectors ---------------- */

test('QuickMenu: Render draw lists, the eight-state keys, taps, setState/OnMsgOpen replay the guest (rop3-quickmenu-cpu.py)', async () => {
  const Q = await import("../../../src/packs/rop3/presentation/render/quick-menu.js");
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-title-menu', 'quickmenu-vectors.json'), 'utf8'));
  assert.equal(w(0x6da7c), 0xe3a00001, 'MainFrame_IsTouchPhone: mov r0,#1 (touch carousel + GUI 0x1c)');
  assert.equal(w(0x5111c), 0xeb00e326, 'GameFrame_KeyProc 3 arm: bl QuickMenu_OnMsgOpen');
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const pm = (a, b) => ((a % b) + b) % b;
  const DIS = (item) => (pm(item, 3) === 0 ? -1 : pm(item * 7, 11));
  const REC = { '&_cQMImage': 'i/MGR_QUICK', '&_cCMImage': 'i/MGR_CM', '&_cGUIImage': 'i/MGR_GUI', '&_cItemImage': 'i/MGR_I' };
  const ch255 = Q.rop3Change255Alpha;
  function nativeOps(calls) {
    let pen = null; let fg = null; const out = [];
    for (const [n, ...a] of calls) {
      if (n === 'Map_drawMap' || n === 'MainFrame_KeyPressed') continue;
      if (n === 'HF_SetColor') pen = a[0];
      else if (n === 'DM_SetFgColor') fg = a[0];
      else if (n === 'DM_FillRectAlphaRGB') out.push(['fillAlpha', a[1], a[2], a[3], a[4], a[5], a[6]]);
      else if (n === 'SP_drawSprite') out.push(['sprite', a[2], a[4], a[5], a[6], a[7]]);
      else if (n === 'DM_FillRectBlendingAlphaRGB') out.push(['fba', a[1], a[2], a[3], a[4], a[5], a[6], a[7]]);
      else if (n === 'Gbm_DrawGbmImg') out.push(['gbm', REC[a[0]], a[1], a[2], a[3], a[4]]);
      else if (n === 'DM_DrawEffect' || n === 'GM_DrawEffect') out.push(['fx', REC[a[0][0]], a[0][1], a[1], a[2], a[3], a[7], a[8], a[10]]);
      else if (n === 'Item_drawItemIcon') { if (a[2] >= 0) out.push(['fx', 'i/MGR_I', a[2], a[0], a[1], 0x10, 0, ch255(a[3]), 0x12]); }
      else if (n === 'DM_FillRect') out.push(['rect', a[1], a[2], a[3], a[4], fg]);
      else if (n === 'HF_DrawText' || n === 'ItemData_DrawText') out.push(['text', a[1], a[2], a[3], pen, null, 0]);
      else if (n === 'HF_DrawTextAnchorH') out.push(['text', a[1], a[2], a[3], pen, null, a[5]]);
      else if (n === 'HF_DrawTextOutline' || n === 'ItemData_DrawOutlineTextAnchor') out.push(['text', a[1], a[2], a[3], pen, a[4], a[5]]);
      else if (n === 'ItemData_DrawOutlineText') out.push(['text', a[1], a[2], a[3], pen, a[4], 0]);
      else if (n === 'ItemData_DrawTextAnchor') out.push(['page', a[1], a[2], a[3], a[4], pen]);
      else if (n === 'CMEff') out.push(['cm', a[0], a[1], a[2]]);
      else if (n === 'MenuFrame_drawScrollBar') out.push(['scroll', a[0], a[1], a[2], a[3], a[4]]);
      else if (n === 'EventMgr_drawEvtPopup') out.push(['evt']);
      else throw new Error('unmapped ' + n);
    }
    return out;
  }
  function portOps(draws) {
    return draws.map((d) => {
      if (d.kind === 'fillAlpha') return ['fillAlpha', d.x, d.y, d.w, d.h, d.pct, d.color];
      if (d.kind === 'sprite' && d.sprite === 'GMP') return ['sprite', d.action, d.cell, d.x, d.y, d.flags];
      if (d.kind === 'sprite') return ['cm', d.slot, d.x, d.y];
      if (d.kind === 'fillBlendAlpha') return ['fba', d.x, d.y, d.w, d.h, d.mode, d.alpha, d.color];
      if (d.kind === 'gbm' && Number.isInteger(d.flip)) return ['fx', d.record, d.child, d.x, d.y, d.flip, d.blend, d.alpha255, d.anchor];
      if (d.kind === 'gbm') return ['gbm', d.record, d.child, d.x, d.y, d.anchor];
      if (d.kind === 'rect') return ['rect', d.x, d.y, d.w, d.h, d.color];
      if (d.kind === 'hftext') return ['text', d.x, d.y, d.text, d.color, Number.isInteger(d.outline) ? d.outline : null, d.anchor];
      if (d.kind === 'hfpage') return ['page', d.x, d.y, d.w, d.text, d.color];
      if (d.kind === 'scrollbar') return ['scroll', d.x, d.y, d.count, d.index, d.h];
      if (d.kind === 'evtPopup') return ['evt'];
      throw new Error('unmapped port ' + d.kind);
    });
  }
  const mkq = (v) => ({ ...v, bag: [...v.bag], cm: v.cm.map((c) => [...c]) });
  const ctxOf = (v) => ({
    lcd, nt: v.nt === 1, maxFrame: () => 3, disasmOf: DIS, charAt: (i) => (i * 2 + 1) & 0xff,
    text: (b, id) => `T:${b}:${id}`, itemName: (i) => `N:${i}`, itemDsc: (i) => `D:${i}`, charName: (i) => `C:${i}`, charJob: (i) => `J:${i}`,
  });
  const OUTF = ['cur0', 'sel', 'count4', 'held6', 'init8', 'state', 'anim', 'disasm', 'mergeItem', 'partner', 'menuCur', 'passCur', 'loop', 'frame'];
  const stateOf = (q) => Object.fromEntries(OUTF.map((k) => [k, q[k]]));
  const nstate = (o) => Object.fromEntries(OUTF.map((k) => [k, o[k]]));
  function fail(tag, a, b) { assert.deepEqual(a, b, tag); }
  for (const r of V.renders) {
    const q = mkq(r.in);
    const { draws, calls } = Q.describeRoP3QuickMenu(q, ctxOf(r.in));
    const p = portOps(draws); const n = nativeOps(r.calls);
    assert.deepEqual(p, n, `render st${r.in.state} ${JSON.stringify({ ...r.in, bag: undefined, cm: undefined })}`);
    const keys = r.calls.filter((c) => c[0] === 'MainFrame_KeyPressed').map((c) => c[1]);
    if (JSON.stringify(keys) !== JSON.stringify(calls.map((c) => c[1]))) fail('render keys', calls, keys);
    const so = stateOf(q); const no = nstate(r.out);
    if (JSON.stringify(so) !== JSON.stringify(no)) fail(`render state st${r.in.state}`, so, no);
  }
  const SEM = new Set(['MainFrame_ElementAt', 'MainFrame_ElementPointXY', 'stuSetPage', 'stuAttachPage', 'MainFrame_initTouchPoint']);
  for (const v of V.inputs) {
    const q = mkq(v.in); q.chars = v.in.chars;
    const ctx = ctxOf(v.in);
    const calls = v.kind === 'key' ? Q.rop3QmKey(q, v.key, ctx) : Q.rop3QmTap(q, v.act, ctx);
    const so = stateOf(q); const no = nstate(v.out);
    const nat = v.calls.filter((c) => !SEM.has(c[0])).map((c) => c[0]);
    const prt = calls.filter((c) => !c[0].startsWith('_')).map((c) => c[0]);
    const tag = `${v.kind} ${v.key ?? v.act} st${v.in.state}`;
    assert.deepEqual(so, no, tag); assert.deepEqual(prt, nat, tag); assert.deepEqual(q.cm, v.out.cm, tag);
  }
  for (const v of V.opens) {
    const q = mkq(v.in); q.chars = v.in.chars;
    const ctx = ctxOf(v.in);
    const calls = v.fn === 'setState' ? Q.rop3QmSetState(q, v.args[0], v.args[1], ctx) : Q.rop3QmOpen(q, v.args[0], v.args[1], ctx);
    const so = stateOf(q); const no = nstate(v.out);
    const nat = v.calls.filter((c) => !SEM.has(c[0])).map((c) => c[0]);
    const prt = calls.filter((c) => !c[0].startsWith('_')).map((c) => c[0]);
    const tag = `${v.fn}(${v.args})`;
    assert.deepEqual(so, no, tag); assert.deepEqual(prt, nat, tag); assert.deepEqual(q.cm, v.out.cm, tag);
  }
  assert.ok(V.renders.length >= 100 && V.inputs.length >= 500 && V.opens.length >= 50);
});

/* ---------------- options record, frame rate, graphics readers ---------------- */

test('options "o_g": the native 11-byte record (ten cells + SMS byte), load/save/migration through the saves adapter', async () => {
  const S3 = await import("../../../src/packs/rop3/domain/saves.js");
  const { createRoP3SavesAdapter } = await import("../../../src/packs/rop3/presentation/ui/saves.js");
  // GameData_saveOptData @0x4e228: memcpy(buf, _iOptionSel, #0xa) @0x4e254,
  // buf[10] = _iDidAgreeSmsCnt @0x4e27c, MX_sdSaveData("o_g", buf, #0xb) @0x4e28c.
  assert.equal(w(0x4e254), 0xe3a0200a, 'mov r2,#0xa (ten cells)');
  assert.equal(w(0x4e27c), 0xe5cd300e, 'strb r3,[sp,#0xe] (SMS byte at offset 10)');
  assert.equal(w(0x4e28c), 0xe3a0200b, 'mov r2,#0xb (11 bytes)');
  assert.equal(w(0x4dbcc), 0xe3a0200b, 'GameData_loadOptData reads #0xb');
  assert.equal(w(0x4f17c), 0xeafffc29, 'GameData_saveType(4) -> b GameData_saveOptData');
  assert.equal(S3.OPT_SAVE_BYTES, 11);
  const sel = [0, 1, 0, 1, 0, 1, 2, 0, 1, 0];
  const bytes = S3.encodeOptSave({ sel, didAgreeSmsCnt: 3 });
  assert.deepEqual([...bytes], [...sel, 3]);
  assert.deepEqual(S3.decodeOptSave(bytes), { sel, didAgreeSmsCnt: 3 });
  assert.throws(() => S3.decodeOptSave(new Uint8Array(7)), RangeError);
  // OptMainMenu_setFirst @0x53d50 with the on/off arm @0x53e00 (cell 0 := 1).
  assert.deepEqual(S3.OPT_FIRST_CELLS, [1, 1, 1, 1, 1, 1, 4, 1, 0, 1]);
  assert.deepEqual(S3.migrateLegacyOptionLane([0, 0, 1, 2, 1, 0, 1]), [0, 0, 1, 1, 1, 1, 2, 1, 0, 0]);
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const saves = createRoP3SavesAdapter({ storage, publish: () => {} });
  const { ROP3_PACK } = await import("../../../src/game/registry.js");
  store.set(ROP3_PACK.storage.profileKey, JSON.stringify({ format: ROP3_PACK.storage.profileFormat, version: 1, options: [5, 1, 0, 3, 0, 1, 0], endings: [0, 0, 0, 0] }));
  const first = saves.loadOptData();
  assert.equal(first.via, 'migrated', 'the pre-native 7-row lane migrates once');
  assert.deepEqual(first.sel, [1, 1, 0, 1, 1, 1, 3, 1, 0, 1]);
  assert.ok(store.has('roomofprey3.save.o_g'), 'the first load writes the native record back');
  assert.equal(saves.saveOptData({ sel, didAgreeSmsCnt: 0 }), true);
  const again = saves.loadOptData();
  assert.equal(again.via, 'o_g');
  assert.deepEqual(again.sel, sel);
});

test('frame rate: GameFrame_SetElementFunc applies 1000/_iOptionSpeed[cell 6]; ShowNotify/setTimer restore 50 ms', async () => {
  const { ROP3_OPTION_SPEED } = await import("../../../src/packs/rop3/presentation/render/option-menu.js");
  assert.equal(w(0x503b8), 0xeb00b955, 'SetElementFunc: bl MyTimer_setFrameRateDefault');
  assert.equal(w(0x7e8d4), 0xe3a00ffa, 'MyTimer_setFrameRate: period = 0x3e8 / fps');
  assert.equal(w(0x7e934), 0xe3a00014, 'setFrameRateMenu: 20 fps');
  assert.equal(w(0x7ea38), 0xeaffffbd, 'MyTimer_setTimer tails setFrameRateMenu');
  assert.deepEqual([...ROP3_OPTION_SPEED], [...ELF.subarray(0xa80f8 - 0x1000, 0xa80fd - 0x1000)], '_iOptionSpeed_Set1 @0xa80f8 (RW segment: file = va - 0x1000)');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'frame-loop.js'), 'utf8');
  // [P3-S21-12] the pump runs on the native one-shot deadline: the kernel's
  // 10 ms early window (timerLoop @0x9a7d4/@0x9a8f4) dispatches when
  // now+10 > deadline; MyTimer_setTimerAfterPaint re-arms from the frame start.
  assert.ok(app.includes('const mainFrameDue = (now + 10) > pumpState._hostPumpDeadline;'), 'the pump runs on the MyTimer deadline');
  assert.ok(app.includes('frame.periodMs = Math.trunc(1000 / fps);'));
});

test('graphics cells 3..5: the native readers gate the fgi/bgi layers, the _cTObj and _cParObj draws', async () => {
  const W3 = await import("../../../src/packs/rop3/domain/world.js");
  assert.equal(w(0x73750), 0xe5d33003, 'Map_drawFgi: ldrb [_iOptionSel,#3]');
  assert.equal(w(0x72da0), 0xe5d33004, 'Map_drawBgi: ldrb [_iOptionSel,#4]');
  assert.equal(w(0x83b0c), 0xe5d33003, 'Objects_drawObject _cTObj gate: cell 3');
  assert.equal(w(0x83e20), 0xe5d33005, 'Objects_drawObject _cParObj gate: cell 5');
  const world = W3.createRoP3World({});
  const lists = { top: [{ idx: 0, x: 10, y: 10 }], par: 2, col: () => [0, 0, 4, 4] };
  const kinds = (opts) => W3.peekDrawMap(world, 0, lists, opts).filter((o) => o.op === 'object').map((o) => o.kind);
  const on = kinds({ fgiOption: 1, bgiOption: 1 });
  assert.ok(on.includes(1) && on.includes(5));
  assert.equal(kinds({ topObjects: 0 }).includes(1), false, 'cell 3 off: no kind-1 overlays');
  assert.equal(kinds({ parObjects: 0 }).includes(5), false, 'cell 5 off: no particle objects');
});

test('[P3-C27] main-menu Help/Options: selMain rows 1/2, out-of-game opens, HelpMenu keys and taps (Unicorn)', async () => {
  const M = await import("../../../src/packs/rop3/presentation/render/menu.js");
  const O = await import("../../../src/packs/rop3/presentation/render/option-menu.js");
  const { createRoP3HostAdapters } = await import("../../../src/packs/rop3/presentation/ui/index.js?__m=3");
  const bt = (va) => {
    const word = w(va);
    assert.equal((word & 0x0e000000), 0x0a000000, `branch word at 0x${va.toString(16)}`);
    let off = (word & 0xffffff) << 2;
    if (off & 0x2000000) off -= 0x4000000;
    return va + 8 + off;
  };
  // MainMenu_selMain @0x70f3c: row 1 -> HelpMenu_OnMsgOpen(1), row 2 -> OptMainMenu_OnMsgOpen(1)
  assert.equal(w(0x70f8c), 0xe3a00001);
  assert.equal(bt(0x70f90), 0x52cdc, 'row 1 -> HelpMenu_OnMsgOpen @0x52cdc');
  assert.equal(w(0x70f94), 0xe3a00001);
  assert.equal(bt(0x70f98), 0x557a8, 'row 2 -> OptMainMenu_OnMsgOpen @0x557a8');
  // HelpMenu_OnMsgOpen @0x52cdc (_bInGame 0): paper 0xf, stuSetPage(0x14), Render gate 0x11, -16 -> MainMenu_OnMsgOpen(0)
  assert.equal(w(0x52d6c), 0xe3a0000f);
  assert.equal(bt(0x52d70), 0x52184, 'bl GameMenu_changePaperState(0xf) @0x52d70');
  assert.equal(w(0x52d5c), 0xe3a00014);
  assert.equal(M.ROP3_HELP_TD_PAGE_OUT, 0x14);
  assert.equal(w(0x56d88), 0x03a02011, 'HelpMenu_Render out-of-game gate: moveq r2,#0x11 @0x56d88');
  assert.equal(bt(0x595c0), 0x712e0, 'HelpMenu_freeRes out of game -> MainMenu_OnMsgOpen(0) @0x595c0');
  // HelpMenu_checkTouchPoint @0x528d0 words
  assert.equal(w(0x52904), 0xe281101b);
  assert.equal(w(0x5290c), 0xe2844022);
  assert.equal(w(0x52914), 0x01a02001);
  assert.equal(w(0x52918), 0x01a0c004);
  assert.equal(w(0x52988), 0xe2833018);
  assert.equal(w(0x529e8), 0xe3e0000f);
  assert.equal(w(0x529a8), 0xe283301a);
  assert.equal(w(0x529f4), 0xe3e00001);
  assert.equal(w(0x529c8), 0xe2833019);
  assert.equal(w(0x529dc), 0xe3e00000);

  // rop3HelpTap table (Unicorn: out of game cursor 3, in game cursor 3)
  assert.deepEqual(M.rop3HelpTap(15000, { page: 3, inGame: false }), { kind: 'key', key: -16 });
  assert.deepEqual(M.rop3HelpTap(15001, { page: 3, inGame: false }), { kind: 'key', key: -1 });
  assert.deepEqual(M.rop3HelpTap(15002, { page: 3, inGame: false }), { kind: 'key', key: -2 });
  assert.deepEqual(M.rop3HelpTap(15003, { page: 3, inGame: false }), { kind: 'page', page: 0 });
  assert.deepEqual(M.rop3HelpTap(15006, { page: 3, inGame: false }), { kind: 'none' });
  assert.deepEqual(M.rop3HelpTap(15010, { page: 3, inGame: false }), { kind: 'page', page: 7 });
  for (let a = 15011; a <= 15015; a += 1) {
    assert.deepEqual(M.rop3HelpTap(a, { page: 3, inGame: false }), { kind: 'none' });
  }
  assert.deepEqual(M.rop3HelpTap(15004, { page: 3, inGame: true }), { kind: 'key', key: -16 });
  assert.deepEqual(M.rop3HelpTap(15005, { page: 3, inGame: true }), { kind: 'key', key: -2 });
  assert.deepEqual(M.rop3HelpTap(15006, { page: 3, inGame: true }), { kind: 'key', key: -1 });
  assert.deepEqual(M.rop3HelpTap(15007, { page: 3, inGame: true }), { kind: 'page', page: 0 });
  assert.deepEqual(M.rop3HelpTap(15010, { page: 3, inGame: true }), { kind: 'none' });
  assert.deepEqual(M.rop3HelpTap(15014, { page: 3, inGame: true }), { kind: 'page', page: 7 });
  for (let a = 15000; a <= 15003; a += 1) {
    assert.deepEqual(M.rop3HelpTap(a, { page: 3, inGame: true }), { kind: 'none' });
  }

  // rop3HelpKey (Unicorn keys)
  const h = { page: 0, scroll: 2 };
  assert.deepEqual(M.rop3HelpKey(h, -3), { kind: 'page', page: 7 });
  assert.deepEqual(h, { page: 7, scroll: 0 });
  assert.deepEqual(M.rop3HelpKey(h, -4), { kind: 'page', page: 0 });
  assert.deepEqual(M.rop3HelpKey(h, 0x36), { kind: 'page', page: 1 });
  assert.deepEqual(M.rop3HelpKey(h, 0x34), { kind: 'page', page: 0 });
  for (const k of [-5, 0x35, 0x31]) {
    assert.deepEqual(M.rop3HelpKey(h, k), { kind: 'none' });
  }
  assert.deepEqual(M.rop3HelpKey(h, -1, { lines: 12, step: 2 }), { kind: 'scroll', scroll: 3 });
  assert.deepEqual(M.rop3HelpKey(h, -2, { lines: 12, step: 2 }), { kind: 'scroll', scroll: 0 });
  h.scroll = 1;
  assert.deepEqual(M.rop3HelpKey(h, 0x38, { lines: 12, step: 2 }), { kind: 'scroll', scroll: 2 });
  assert.deepEqual(M.rop3HelpKey(h, -4, { lines: 12, step: 2 }), { kind: 'page', page: 1 });
  assert.equal(h.scroll, 0);

  // describeRoP3TitleLeafFrame: paper 0xf slide -> settled 0x11 (help & opt)
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const maxFrame = () => 3;
  const paper = M.createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x0f);
  const f0 = M.describeRoP3TitleLeafFrame({
    leaf: { kind: 'help', page: 0, scroll: 0, title: '도움말', pageText: '본문', step: 2 },
    paper, mainSel: 1, bgCell: 0, frameNo: 0, maxFrame, lcd, helpLines: 4,
  });
  assert.equal(f0.draws.some((d) => d.record === 'i/MGR_MM'), false, 'no MainMenu_drawTitle while paper is 0xf');
  assert.equal(f0.draws.some((d) => d.kind === 'hftext'), false, 'no help content while paper is 0xf');
  const gmp0 = f0.draws.find((d) => d.sprite === 'GMP');
  assert.ok(gmp0 && gmp0.action === 0x0f && gmp0.y === 188);
  let settled = f0;
  for (let i = 0; i < 16 && paper.paperMot !== 0x11; i += 1) {
    settled = M.describeRoP3TitleLeafFrame({
      leaf: { kind: 'help', page: 0, scroll: 0, title: '도움말', pageText: '본문', step: 2 },
      paper, mainSel: 1, bgCell: 0, frameNo: i + 1, maxFrame, lcd, helpLines: 4,
    });
  }
  assert.equal(paper.paperMot, 0x11);
  assert.deepEqual(settled.draws.find((d) => d.record === 'i/MGR_MM'), {
    kind: 'gbm', record: 'i/MGR_MM', child: 5, x: 10, y: 120, anchor: 9,
  });
  const helpTitle = settled.draws.find((d) => d.kind === 'hftext' && d.text === '도움말');
  assert.ok(helpTitle && helpTitle.x === 113 && helpTitle.y === 153);

  const optSt = O.createRoP3OptState({ inGame: false });
  const optFrame = M.describeRoP3TitleLeafFrame({
    leaf: { kind: 'opt', st: optSt, text: (id) => `T:${id}` },
    paper, mainSel: 2, bgCell: 0, frameNo: 0, maxFrame, lcd,
  });
  const firstRect = optFrame.draws.find((d) => d.kind === 'rect');
  assert.ok(firstRect && firstRect.x === 12 && firstRect.y === 173);
  assert.equal(optFrame.draws.filter((d) => d.kind === 'hftext').length, 5, '5 row labels');

  // Host lane source pins
  const bridgeSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'session-bridge.js'), 'utf8');
  const collSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'collection-front.js'), 'utf8');
  assert.match(bridgeSrc, /if \(target === 'help' \|\| target === 'optmain'\) \{ c\.rop3OpenTitleLeaf\(target === 'help' \? 'help' : 'opt'\); return; \}/);
  let releaseLeaf;
  const leafPromise = new Promise((resolve) => { releaseLeaf = resolve; });
  let audioPolls = 0;
  const testLeaf = { kind: 'help', paper: { changePaperState() {} } };
  const hostCtx = {
    canvas: { dataset: {} },
    state: createRop3HostState(),
    gate: { isCurrent: () => true },
    token: 1,
    rop3: { stepMainFrame() {}, session: {} },
    rop3TitleLeafSlice: () => leafPromise,
    drainRoP3Audio: () => {},
    rop3PublishWorld3Dispatch: () => {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: () => {},
    rop3ResetWorldNav: () => {},
  };
  hostCtx.state.shell.shell.titleLeaf = testLeaf;
  hostCtx.state.session.host = {
    audio: { poll() { audioPolls += 1; }, noteGesture() {} },
    saves: {}, gameover: { status: () => ({}) }, credits: { status: () => ({}) }, title: { tick: () => {} },
  };
  createRop3FrameLoopHost(hostCtx);
  // [S19-05/V02] rop3GameSlice reads the live boot object at its top (MainFrame_Process and the
  // deferred LoadFrame leg) and the real title-leaf owner runs inside the production frame loop.
  let sliceSettled = false;
  const p = hostCtx.rop3GameSlice().then(() => { sliceSettled = true; });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(audioPolls, 0, 'audio.poll() not called while titleLeaf paint promise is pending');
  assert.equal(sliceSettled, false, 'rop3GameSlice is unsettled while titleLeaf paint promise is pending');
  releaseLeaf();
  await p;
  assert.equal(sliceSettled, true, 'rop3GameSlice settles after titleLeaf paint completes');
  assert.equal(audioPolls, 1, 'audio.poll() called exactly once after titleLeaf paint completes');
  assert.ok(collSrc.includes("c.rop3BankAct('td/T_D_MM', ROP3_HELP_TD_PAGE_OUT"));
  assert.ok(collSrc.includes('ROP3_OPT_TD_PAGES_OUT[st.page]'));
  assert.ok(collSrc.includes('paper.changePaperState(0x0f); // HelpMenu_OnMsgOpen'));

  // Title adapter: rows 1 and 2 activate help and optmain cleanly
  const calls = [];
  const title = createRoP3HostAdapters({
    session: {
      titleActivate: (t) => calls.push(t),
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleReadData: () => ({ hasKg: false }),
    },
    publish: () => {},
  }).title;
  title.mount();
  title.handleKey('OK'); // -> menu
  title.handleKey('down'); // -> row 1 (help)
  assert.equal(title.handleKey('OK'), 'activate:help');
  assert.deepEqual(calls, ['help']);
  assert.equal(title.status().seamBlocked, false);
  title.handleKey('down'); // -> row 2 (optmain)
  assert.equal(title.handleKey('OK'), 'activate:optmain');
  assert.deepEqual(calls, ['help', 'optmain']);
  assert.equal(title.status().seamBlocked, false);
});

test('[P3-C27 A-01] HelpMenu_setText synchronously updates line count and maxScroll on open and key/tap page change', async () => {
  const M = await import("../../../src/packs/rop3/presentation/render/menu.js");
  const MM = await import("../../../src/packs/rop3/presentation/render/main-menu.js");
  const T = await import("../../../src/packs/rop3/presentation/render/text.js");
  const { createBitmapFont } = await import("../../../src/platform/classic/font.js");
  const bt = (va) => {
    const word = w(va);
    assert.equal((word & 0x0e000000), 0x0a000000, `branch word at 0x${va.toString(16)}`);
    let off = (word & 0xffffff) << 2;
    if (off & 0x2000000) off -= 0x4000000;
    return va + 8 + off;
  };
  // Native: HelpMenu_OnMsgOpen @0x52dac, HelpMenu_KeyPressed @0x595e0 and HelpMenu_checkTouchPoint @0x5296c
  // all call HelpMenu_setText @0x527fc -> MenuFrame_initPageText @0x781ac -> HF_GetLineCount @0x63250,
  // storing lines @0x782f0, scroll := 0 @0x78250, and maxScroll @0x7828c synchronously before MenuFrame_keyPageText @0x77fec.
  assert.equal(bt(0x52dac), 0x527fc, 'HelpMenu_OnMsgOpen -> HelpMenu_setText(0) @0x52dac');
  assert.equal(bt(0x595e0), 0x527fc, 'HelpMenu_KeyPressed -3/-4/0x34/0x36 -> HelpMenu_setText @0x595e0');
  assert.equal(bt(0x5296c), 0x527fc, 'HelpMenu_checkTouchPoint page act -> HelpMenu_setText @0x5296c');
  assert.equal(bt(0x528b8), 0x781ac, 'HelpMenu_setText -> MenuFrame_initPageText @0x528b8');
  assert.equal(bt(0x782ec), 0x63250, 'MenuFrame_initPageText -> HF_GetLineCount @0x782ec');
  assert.equal(w(0x782f0), 0xe1c600b0, 'strh r0,[r6] (_pageText.lines @0x782f0)');
  assert.equal(w(0x78250), 0xe1c321ba, 'strh r2,[r3,#0x1a] (_pageText.scroll := 0 @0x78250)');
  assert.equal(w(0x7828c), 0xe1c601b8, 'strh r0,[r6,#0x18] (_pageText.maxScroll @0x7828c)');

  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/content.json'), 'utf8'));
  const helpEntries = content.textBanks['t/T_HELP_Android'].entries;
  const lineCounts = [0, 1, 2, 3, 4, 5, 6, 7].map((p) => T.rope3LineCount(helpEntries[p + 1] ?? '', 0xc6));
  assert.deepEqual(lineCounts, [6, 10, 26, 35, 15, 8, 5, 7], 'Unicorn HF_GetLineCount(..., 0xc6) for t/T_HELP_Android pages 0..7');

  const setText = (st, page) => {
    const next = ((page % 8) + 8) % 8;
    st.page = next;
    st.scroll = 0;
    st.lines = lineCounts[next];
    st.maxScroll = M.rop3HelpPageScroll(st.lines, { step: 6 });
    return st;
  };
  const h = setText({ page: 0, scroll: 0, lines: 0 }, 3);
  assert.deepEqual({ page: h.page, lines: h.lines, maxScroll: h.maxScroll, scroll: h.scroll }, { page: 3, lines: 35, maxScroll: 5, scroll: 0 });
  // Rapid Right (-4) then Up (-1) without an intervening paint frame:
  assert.deepEqual(M.rop3HelpKey(h, -4, { step: 6, setText }), { kind: 'page', page: 4 });
  assert.deepEqual(M.rop3HelpKey(h, -1, { step: 6, setText }), { kind: 'scroll', scroll: 2 });
  assert.deepEqual({ page: h.page, lines: h.lines, maxScroll: h.maxScroll, scroll: h.scroll }, { page: 4, lines: 15, maxScroll: 2, scroll: 2 });

  const font = {
    font: createBitmapFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/font-glyphs.json'), 'utf8'))),
    layout: T.layoutRoP3Text,
    drawPage: T.drawRoP3Page,
  };
  const px = new Set();
  const ctx = {
    globalAlpha: 1,
    fillStyle: '#fff',
    fillRect(x, y, rw, rh) {
      for (let yy = Math.max(0, y | 0); yy < Math.min(400, (y + rh) | 0); yy += 1) {
        for (let xx = Math.max(0, x | 0); xx < Math.min(240, (x + rw) | 0); xx += 1) px.add(yy * 240 + xx);
      }
    },
  };
  MM.paintRoP3HfPage(ctx, { text: helpEntries[h.page + 1], x: 14, y: 206, w: 0xc6, from: h.scroll * 6, lines: 6, color: 0xffffff }, font);
  assert.equal(px.size, 1173, 'page 4 at scroll 2 paints 1173 body pixels (never blank from=30)');

  const menusSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'menus-shell.js'), 'utf8');
  const nbSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'notebook.js'), 'utf8');
  const collSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'collection-front.js'), 'utf8');
  assert.ok(menusSrc.includes('leaf.help = c.rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0);'));
  assert.ok(nbSrc.includes('setText: c.rop3HelpSetText'));
  assert.ok(nbSrc.includes("if (r.kind === 'page') {") && nbSrc.includes('c.rop3HelpSetText(h, r.page);'));
  assert.match(collSrc, /leaf\.help\.page === plan\.page && Number\.isInteger\(r\??\.helpLines\)/);

  const makeSliceCtx = (leaf, paintMock) => {
    const c = {
      canvas: { dataset: {} },
      state: createRop3HostState(),
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0, 1, 0, 0], // step = 6
      rop3HelpLines: () => 6,
      rop3ShellText: () => '',
      rop3: { paintTitleLeafFrame: paintMock },
    };
    c.state.shell.shell.titleLeaf = leaf;
    createRop3CollectionFrontHost(c);
    return c;
  };

  // Happy path: paint resolves helpLines: 35
  const leaf = { kind: 'help', help: { page: 3, lines: 6, scroll: 0, maxScroll: 0 }, paper: {}, mainSel: 0 };
  const sliceCtx = makeSliceCtx(leaf, async () => ({ helpLines: 35, paperMot: 1 }));
  await sliceCtx.rop3TitleLeafSlice();
  assert.equal(leaf.help.lines, 35, 'lines updated from awaited paint result');
  assert.equal(leaf.help.maxScroll, 5, 'maxScroll updated from awaited paint result');

  // (a) page changed before resolving -> lines/maxScroll stay 6/0
  const leafA = { kind: 'help', help: { page: 3, lines: 6, scroll: 0, maxScroll: 0 }, paper: {}, mainSel: 0 };
  const sliceCtxA = makeSliceCtx(leafA, async () => {
    leafA.help.page = 4;
    return { helpLines: 35, paperMot: 1 };
  });
  await sliceCtxA.rop3TitleLeafSlice();
  assert.equal(leafA.help.lines, 6, 'page changed: lines stay unmutated (6)');
  assert.equal(leafA.help.maxScroll, 0, 'page changed: maxScroll stays unmutated (0)');

  // (b) paint resolves without helpLines -> lines/maxScroll stay 6/0
  const leafB = { kind: 'help', help: { page: 3, lines: 6, scroll: 0, maxScroll: 0 }, paper: {}, mainSel: 0 };
  const sliceCtxB = makeSliceCtx(leafB, async () => ({ paperMot: 1 }));
  await sliceCtxB.rop3TitleLeafSlice();
  assert.equal(leafB.help.lines, 6, 'missing helpLines: lines stay unmutated (6)');
  assert.equal(leafB.help.maxScroll, 0, 'missing helpLines: maxScroll stays unmutated (0)');

  // (c) rop3Shell.titleLeaf cleared before resolving -> lines/maxScroll stay 6/0
  const leafC = { kind: 'help', help: { page: 3, lines: 6, scroll: 0, maxScroll: 0 }, paper: {}, mainSel: 0 };
  let sliceCtxC;
  sliceCtxC = makeSliceCtx(leafC, async () => {
    sliceCtxC.state.shell.shell.titleLeaf = null;
    return { helpLines: 35, paperMot: 1 };
  });
  await sliceCtxC.rop3TitleLeafSlice();
  assert.equal(leafC.help.lines, 6, 'titleLeaf cleared: lines stay unmutated (6)');
  assert.equal(leafC.help.maxScroll, 0, 'titleLeaf cleared: maxScroll stays unmutated (0)');
});

test('[SB-13] the start paper honours the menu speed (GameMenu_changePaperState @0x52198/@0x521c4; Unicorn 0xf -> 0x11)', async () => {
  const { createRoP3Boot } = await import("../../../src/packs/rop3/adapters/boot.js");
  const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3', p), 'utf8'));
  const boot = await createRoP3Boot({ renderer: { ctx: { canvas: { width: 240, height: 400 } }, loadImage: async () => ({ width: 0, height: 0 }) },
    fetchJson: async (p) => read(p), href: 'http://localhost/?game=3' });
  boot.openStartMenu(true); assert.equal(boot.startPaperMot(), 0x0f); assert.equal(boot.startMenuReady(), false);
  boot.openStartMenu(true, { skipAnim: () => true }); assert.equal(boot.startPaperMot(), 0x11); assert.equal(boot.startMenuReady(), true);
  boot.openStartMenu(true); assert.equal(boot.startPaperMot(), 0x11, 'the supplier is kept for the lazy and collection opens');
  boot.openStartMenu(true, { skipAnim: () => false }); assert.equal(boot.startPaperMot(), 0x0f);
});

test('[P3-C43] Map_drawMap(drawCursor): only GameFrame_Render passes 1; the bag passes 0 every frame and hides the cursor at open', () => {
  assert.deepEqual([w(0x758e4), w(0x758e8), w(0x758ec), w(0x7633c)], [0xe59d205c, 0xe3520000, 0x1a000292, 0xebfefeb3], 'the drawCursor gate -> Cursor_drawCursor');
  assert.equal(w(0x51e08), 0xe3a00001, 'GameFrame_Render: Map_drawMap(1)');
  for (const a of [0x89b78, 0x5915c, 0x87870, 0x86bdc, 0x58fe4]) assert.equal(w(a), 0xe3a00000, `@0x${a.toString(16)}: Map_drawMap(0)`);
  assert.deepEqual([w(0x89de0), w(0x89dec)], [0xe5d32022, 0xe5d33012], 'OnMsgOpen gate: SHOW / TYPE');
  assert.deepEqual([w(0x89e3c), w(0x89e40), w(0x34ffc)], [0xe3a00000, 0xebfeac68, 0xe5c30022], 'Cursor_setShow(0): strb r0,[cursor,#0x22]');
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-title-menu', 'quickmenu-vectors.json'), 'utf8'));
  const draws = V.renders.flatMap((r) => r.calls.filter((c) => c[0] === 'Map_drawMap'));
  assert.equal(draws.length, 112);
  assert.ok(draws.every((c) => c[1] === 0), 'every QuickMenu_Render vector: Map_drawMap(0)');
  const shows = V.opens.flatMap((o) => o.calls.filter((c) => c[0] === 'Cursor_setShow'));
  assert.equal(shows.length, 8);
  assert.ok(shows.every((c) => c[1] === 0), 'every OnMsgOpen vector: Cursor_setShow(0)');
});

test('[SB-19] OptMainMenu row 4 emits changeNetState(1, 0x1e) with the state argument (@0x55780-@0x55798)', async () => {
  const O = await import("../../../src/packs/rop3/presentation/render/option-menu.js");
  assert.deepEqual(
    O.rop3OptSelect(O.createRoP3OptState({ inGame: false }), 4),
    [['SM_ReleaseMenuSnd'], ['NetMenu_setConnType', 7], ['NetMenu_changeNetState', 1, 0x1e]],
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-vm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-vm", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

/** RoP3 function/condition VM parity lock (the pack-3 "vm" audit area).
 *
 *  Every rule is pinned to `.analysis/rop3/native/guest3.arm32` (the APK
 *  guest library, full symbols): the native words are read from the ELF and
 *  decoded with tiny ARM encoders, then the SAME rule is driven through the
 *  real `RoP3GameSession`:
 *
 *   1. the onFunctions return arms (r5 = 0 always-yield, r5 = 1 continue,
 *      `b 0x4ae44` = the skip epilogue that yields unless skipping) for the
 *      ops the port used to continue through: 14/15/16/17 (setEffectImage
 *      @0x4ab48 return -> @0x4b2dc), 21 (@0x4b244), 59 (@0x4afa0), 101/93/
 *      99/102 (setSwitch arm @0x4aecc -> @0x4aed4), 13 with n <= 0, the 0xFF
 *      escape whose SECOND byte is 0 (@0x4b51c);
 *   2. op95 stops the skip first (@0x450a0);
 *   3. Item_insertItem stores the UNSIGNED id (@0x6953c) — op38 146 is 146;
 *      removeItem / increaseItem refuse ids > 199 (@0x45a40 / @0x45a54);
 *   4. EventMgr_setCursorType @0x45d4c (ops 10/12) — slot search + hand
 *      cursor / Cursor_changeItem / useChar, never "cursorType = b0";
 *   5. op19's s8 %100 + the _switchTimeLineChar tail (@0x4c8e4), op26's
 *      _switchShowChar tail (@0x4c864), the ShowCharArrayIdx table @0x9fec4;
 *   6. the op62 title banner holds 22 frames (drawTitle `cmp r2,#0x14`
 *      @0x4f9a8, -1 at v = 21 @0x4fa34);
 *   7. op53 b1 == 1 is a close-up held until the OK key (KeyPressed
 *      @0x497dc-0x497f4); op48/54/55 with the dwell byte != 1 are COUNTED
 *      boxes that close themselves and ignore OK while [em+0x80] > 0
 *      (tickMovie @0x49f40-0x49f6c, keyPressedInTextBox @0x48c28);
 *   8. a finished script stays busy while the op3 moving camera runs
 *      (tickEvent @0x4bf78);
 *   9. the camera/cursor move ops replay the Unicorn vectors of
 *      tools/rop-audit/rop3-camera-cpu.py (independent oracle for
 *      src/packs/rop3/domain/world.js);
 *  10. the condition dispatcher: cmp #0x12 + PC+8 table @0x4b560, default
 *      @0x4b5d8 FALSE; doInterpreteEvent's `rsb r0,r5,#-2` code mapping
 *      (@0x4bafc) and first-pushing-branch-wins rule (@0x4bbe8);
 *  11. [P3-C23] the situation banner: GameFrame_setSituDraw @0x5034c /
 *      checkSitu @0x50690 ([gf+7]/[gf+8] + _isSituOn), op105's
 *      GameData_setSwitchSitu @0x4f3cc id<=59 guard + each-map mirror over
 *      Map_getMapFileIdx @0x72620 (the ROOM, folded +0x1c), the map-load
 *      checkSituSwOn @0x771c0, the SetElementFunc re-arm @0x50488 and the
 *      KeyProc 0x2a arm @0x5106c (every expectation was produced by the
 *      native routines in Unicorn first).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;
const VECTORS = path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-vm', 'camera-vectors.json');

// .text/.rodata live in the first PT_LOAD (VA == file offset below 0xa57f0).
const word = (va) => ELF.readUInt32LE(va);
const B = (from, to) => (0xea000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const BL = (from, to) => (0xeb000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const MOV_R5 = (imm) => (0xe3a05000 | imm) >>> 0;
const EPILOGUE = 0x4ae44;
const FN_TABLE = 0x4ac88; // `addls pc,pc,r0,lsl #2` @0x4ac80 -> PC+8
const tableTarget = (op) => {
  const w = word(FN_TABLE + 4 * op);
  return FN_TABLE + 4 * op + 8 + (((w & 0xffffff) << 8) >> 6);
};

function session({ funcs, conds = ['00'], strings = [] }) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: strings.length, entries: strings.map((text, id) => ({ id, text })) },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}
const sounds = (g) => g.effects.filter((e) => e.type === 'sound' && e.a === 7).length; // op92 0x07 marker
const idle = (g) => g.wait === null && g.funcQueue.length === 0;
function framesToIdle(g, cap = 200) {
  let n = 0;
  while (!idle(g) && n < cap) { g.tick(); n += 1; }
  return n;
}

// ---------------------------------------------------------------- words

test('native words: the onFunctions return arms the port continued through', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(word(0x4ae48), 0xe5d35017, '@0x4ae48 ldrb r5,[r3,#0x17] — the epilogue returns the SKIP byte');
  assert.equal(word(0x4ae50), 0x13a05001, '@0x4ae50 movne r5,#1');
  for (const op of [14, 15, 16, 17]) assert.equal(tableTarget(op), 0x4b2d4, `op${op} -> setEffectImage arm`);
  assert.equal(word(0x4b2e0), 0x01a05000, '@0x4b2e0 moveq r5,r0 — a 0 return from setEffectImage yields');
  assert.equal(word(0x4b2e4), 0x1afffed6, '@0x4b2e4 bne 0x4ae44 — non-zero takes the epilogue');
  assert.equal(word(0x4ac48), 0xe3a00000, '@0x4ac48 op14 freeAllSpr -> mov r0,#0');
  assert.equal(word(0x4ac3c), 0xe3a00000, '@0x4ac3c op15 changeMotEvtSpr -> mov r0,#0');
  assert.equal(word(0x4ab80), BL(0x4ab80, 0x4187c), '@0x4ab80 op16 bl EventMgr_stopSkip');
  assert.equal(word(0x4ac0c), 0xe5c40501, '@0x4ac0c strb r0,[r4,#0x501] (ops 16 b2==0 / 17)');
  assert.equal(tableTarget(21), 0x4b238);
  assert.equal(word(0x4b244), B(0x4b244, EPILOGUE), '@0x4b244 op21 b 0x4ae44');
  assert.equal(tableTarget(59), 0x4af6c);
  assert.equal(word(0x4afa0), B(0x4afa0, EPILOGUE), '@0x4afa0 op59 b 0x4ae44');
  for (const op of [93, 99, 101, 102]) assert.equal(tableTarget(op), 0x4aecc, `op${op} -> setSwitch epilogue arm`);
  assert.equal(word(0x4aed4), B(0x4aed4, EPILOGUE), '@0x4aed4 b 0x4ae44');
  for (const op of [94, 95, 98, 100, 103, 106]) assert.equal(tableTarget(op), 0x4aebc, `op${op} -> mov r5,#0 arm`);
  assert.equal(word(0x4aec4), MOV_R5(0));
  assert.equal(tableTarget(13), 0x4b2ec);
  assert.equal(word(0x4b308), B(0x4b308, EPILOGUE), '@0x4b308 op13 b 0x4ae44 (n <= 0 still yields)');
  assert.equal(word(0x4b51c), 0xe31000ff, '@0x4b51c tst r0,#0xff — the SECOND escape byte');
  assert.equal(word(0x4ac84), B(0x4ac84, EPILOGUE), '@0x4ac84 out-of-range op -> epilogue');
});

test('native words: op95 stopSkip, the bag u8 store, the >199 guards, op19/op26 tails', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(word(0x450a0), BL(0x450a0, 0x4187c), '@0x450a0 op95 bl EventMgr_stopSkip');
  assert.equal(word(0x6953c), 0xe20440ff, '@0x6953c Item_insertItem and r4,r4,#0xff');
  assert.equal(word(0x45a40), 0xe35000c7, '@0x45a40 removeItem cmp r0,#0xc7');
  assert.equal(word(0x45a54), 0xe35000c7, '@0x45a54 increaseItem cmp r0,#0xc7');
  assert.equal(word(0x4b2a0), 0xe1d430de, '@0x4b2a0 op19 ldrsb r3,[r4,#0xe] (SIGNED %100)');
  assert.equal(word(0x4c8e4), B(0x4c8e4, 0x4c870), '@0x4c8e4 setHeroChar tail b setSwitchTimeCharOn');
  assert.equal(word(0x4c864), B(0x4c864, 0x4c7b4), '@0x4c864 setSwitchPassChar tail b setSwitchShowCharOn');
  assert.deepEqual([...ELF.subarray(0x9fec4, 0x9fece)], [0, 255, 1, 255, 2, 255, 255, 255, 255, 3], 'ShowCharArrayIdx @0x9fec4');
  assert.deepEqual([0, 1, 2, 3, 4, 9, 10, 255].map(rop3ShowCharArrayIdx), [0, -1, 1, -1, 2, 3, -1, -1]);
  assert.equal(tableTarget(26), 0x4b18c);
  assert.equal(word(0x4b1b0), 0xe3a01001, '@0x4b1b0 op26 -> setSwitchPassChar(id, 1)');
  assert.equal(tableTarget(27), 0x4b144);
  assert.equal(word(0x4b168), 0xe3a01000, '@0x4b168 op27 -> setSwitchPassChar(id, 0)');
});

test('native words: setCursorType, title, close-up, counted textbox', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(tableTarget(10), 0x4b374);
  assert.equal(tableTarget(12), 0x4b374);
  assert.equal(word(0x4b37c), MOV_R5(1), '@0x4b37c ops 10/12 continue');
  assert.equal(word(0x45e44), B(0x45e44, 0x361ac), '@0x45e44 op12 b0==0 -> b Cursor_changeHandCursor');
  assert.equal(word(0x45e78), B(0x45e78, 0x36174), '@0x45e78 op12 b0==1 -> b Cursor_changeItem');
  assert.equal(word(0x45eb4), BL(0x45eb4, 0x4cb18), '@0x45eb4 op10 bl GameData_setUseChar');
  assert.equal(word(0x4f9a8), 0xe3520014, '@0x4f9a8 drawTitle cmp r2,#0x14');
  assert.equal(word(0x4fa3c), 0xe5c6341c, '@0x4fa3c strb -1,[em,#0x41c]');
  assert.equal(word(0x497e0), 0xe3530035, '@0x497e0 KeyPressed cmp ev[8],#0x35 (op53)');
  assert.equal(word(0x497f4), 0xe5c7007c, '@0x497f4 strb r0,[r7,#0x7c] — OK clears the hold');
  assert.equal(word(0x48c28), 0xda000000, '@0x48c28 keyPressedInTextBox ble — OK only when [0x80] <= 0');
  assert.equal(word(0x4a6e0), 0xe3530001, '@0x4a6e0 op48/54 cmp b1,#1 (tap box vs counted)');
  assert.equal(word(0x49f5c), 0xa2433001, '@0x49f5c subge — the dwell drains once revealed');
  assert.equal(word(0x4bf78), BL(0x4bf78, 0x7271c), '@0x4bf78 tickEvent bl Map_isCameraMoving after the script');
});

test('native words: the condition dispatcher (19 codes, default FALSE, code = -2 - byte)', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(word(0x4b55c), 0xe3500012, '@0x4b55c cmp r0,#0x12');
  assert.equal(word(0x4b564), B(0x4b564, 0x4b5d8), '@0x4b564 out-of-range -> default');
  assert.equal(word(0x4b5d8), 0xe3a00000, '@0x4b5d8 mov r0,#0 (FALSE)');
  assert.equal(word(0x4bafc), 0xe0650000, '@0x4bafc rsb r0,r5,r0 (r0 = -2 - byte)');
  assert.equal(word(0x4bbec), 0x0affffee, '@0x4bbec beq — the next branch only while nothing was pushed');
});

// ---------------------------------------------------------------- behaviour

test('one-frame yields: op14/15/16/17/21/59/101 and the no-popup 93/99/102', () => {
  const cases = {
    op14: '0e', op15: '0f010100', op16b2zero: '1001000004', op16: '1001000104', op17: '111701000517010005',
    op21: '15', op59: '3b00', op101: '650a', op13zero: '0d00',
  };
  for (const [label, hex] of Object.entries(cases)) {
    const g = session({ funcs: [`${hex}5c07`] });
    g.enterMap(0);
    assert.equal(g.error, null, label);
    assert.equal(sounds(g), 0, `${label}: the marker after it waits a frame`);
    assert.equal(g.wait, 'yield', label);
    g.tick();
    assert.equal(sounds(g), 1, `${label}: resumes on the next frame`);
  }
  // the switch family without a popup: the second write of the same value
  for (const [label, hex] of Object.entries({ op93: '5d0302', op99: '630502', op102: '6604' })) {
    const g = session({ funcs: [`${hex}5c07${hex}5c07`] });
    g.enterMap(0);
    framesToIdle(g); // first write (popup for 99/102 is dismissed below)
    while (g.wait === 'popup') { if (g.popup !== null) { g.dismissPopup(); g.tick(); } else framesToIdle(g); }
    assert.equal(sounds(g), 2, label);
    const yields = g.effects.filter((e) => e.type === 'sound' && e.a === 7).length;
    assert.equal(yields, 2);
  }
  // while skipping the epilogue arms keep interpreting
  const s = session({ funcs: ['5c00', '155c07'], conds: ['00', '01'] });
  s.enterMap(0);
  framesToIdle(s);
  s.skipping = true;
  s.dispatchEvent(255, 1);
  assert.equal(sounds(s), 1, 'op21 continues while skipping');
});

test('the 0xFF escape: second byte 0 yields, otherwise continues', () => {
  const g = session({ funcs: ['ff07005c07'] });
  g.enterMap(0);
  assert.equal(sounds(g), 0);
  g.tick();
  assert.equal(sounds(g), 1);
  const h = session({ funcs: ['ff00015c07'] });
  h.enterMap(0);
  assert.equal(sounds(h), 1);
});

test('op95 stops the skip (@0x450a0)', () => {
  const g = session({ funcs: ['5c00', '5f05'], conds: ['00', '01'] });
  g.enterMap(0);
  framesToIdle(g);
  g.skipping = true;
  g.dispatchEvent(255, 1);
  assert.equal(g.skipping, false);
});

test('native words: setSwitchChar value-1 listUp mirror + value-2 mission-3 tails', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(word(0x4ef80), 0xe350000b, '@0x4ef80 cmp r0,#0xb — the setter guard gates both tails');
  assert.equal(word(0x4efb0), 0xe3550001, '@0x4efb0 cmp r5,#1');
  assert.equal(word(0x4efb4), 0x0a000005, '@0x4efb4 beq 0x4efd0 (the listUp arm)');
  assert.equal(word(0x4efb8), 0xe3550002, '@0x4efb8 cmp r5,#2');
  assert.equal(word(0x4efbc), 0x1afffff5, '@0x4efbc bne return — the arms are exclusive');
  assert.equal(word(0x4efc0), 0xe3a00003, '@0x4efc0 mov r0,#3');
  assert.equal(word(0x4efc4), 0xe3a01001, '@0x4efc4 mov r1,#1');
  assert.equal(word(0x4efcc), B(0x4efcc, 0x4eda4), '@0x4efcc b GameData_setMissionSwitch');
  assert.equal(word(0x4efd4), BL(0x4efd4, 0x4c95c), '@0x4efd4 bl GameData_getSwitchListUpChar');
  assert.equal(word(0x4efdc), 0xe3500401, '@0x4efdc cmp (slot<<24),#0x1000000 — the !=1 guard');
  assert.equal(word(0x4eff0), B(0x4eff0, 0x4caec), '@0x4eff0 b GameData_setSwitchListUpChar');
  assert.equal(word(0x4caf0), 0xe350000b, '@0x4caf0 setSwitchListUpChar cmp r0,#0xb');
});

test('op93/94 char-switch tails: value 1 mirrors listUp (guarded), value 2 completes mission 3', () => {
  // op94 [0,1] silent (scene-0 shape): bank + listUp mirror, no popup, no mission.
  const g = session({ funcs: ['5e0001'] });
  g.enterMap(0);
  assert.equal(getSwitchCharRop3(g.game, 0), 1);
  assert.deepEqual(g.game.listUpCharBytes, [0x40, 0, 0, 0], 'listUp row 0 mirrored (2-bit MSB-first)');
  assert.equal(g.effects.filter((e) => e.type === 'popup').length, 0);
  assert.equal(getSwitchMissionRop3(g.game, 3), 0, 'value 1 never touches mission 3');
  // op93 [7,2] (scene-63 shape): bank + mission 3, no popup (popup needs
  // value 1), no listUp change.
  const h = session({ funcs: ['5d0702'] });
  h.enterMap(0);
  assert.equal(getSwitchCharRop3(h.game, 7), 2);
  assert.equal(getSwitchMissionRop3(h.game, 3), 1, 'mission 3 awarded');
  assert.deepEqual(h.game.missionPushLog, [3], 'through GameData_setMissionSwitch');
  assert.ok(h.effects.some((e) => e.type === 'missionSwitch' && e.id === 3 && e.value === 1));
  assert.deepEqual(h.game.listUpCharBytes, [0, 0, 0, 0], 'value 2 never touches listUp');
  assert.equal(h.effects.filter((e) => e.type === 'popup').length, 0);
  // the listUp !=1 guard: a row already 1 keeps its byte.
  const k = session({ funcs: ['5e0101'] }); // op94 [1,1]
  k.game.listUpCharBytes = [0x10, 0, 0, 0]; // row 1 already 1
  k.enterMap(0);
  assert.equal(getSwitchCharRop3(k.game, 1), 1);
  assert.deepEqual(k.game.listUpCharBytes, [0x10, 0, 0, 0]);
  // the equal-skip runs NEITHER the write NOR the tails a second time.
  const s = session({ funcs: ['5e06025e0602'] }); // op94 [6,2] twice
  s.enterMap(0);
  assert.equal(s.effects.filter((e) => e.type === 'charReg').length, 1);
  assert.deepEqual(s.game.missionPushLog, [3]);
  // past the native id <= 0xb setter guard the tails stay silent.
  const m = session({ funcs: ['5e0c015e0c02'] }); // op94 [12,1] then [12,2]
  m.enterMap(0);
  assert.deepEqual(m.game.listUpCharBytes, [0, 0, 0, 0], 'no listUp mirror past row 11');
  assert.equal(getSwitchMissionRop3(m.game, 3), 0, 'no mission past row 11');
});

test('items: op38 stores the UNSIGNED id; ids > 199 are refused by op36/op37', () => {
  const g = session({ funcs: ['2692269224c8', '5c07'], conds: ['00', 'f99201'] }); // insert 146, 146; remove 200
  g.enterMap(0);
  framesToIdle(g);
  assert.deepEqual(g.game.itemSlots, [146, 146], 'bag holds 146, never -110; op36 200 removes nothing');
  assert.equal(g.dispatchEvent(255, 1), true, 'cond 5 haveItem(146) matches the stored u8');
  const h = session({ funcs: ['25c85c07'] });
  h.enterMap(0);
  assert.equal(h.game.itemSlots.length, 0);
  assert.equal(h.wait, 'yield', 'op37 > 199: no popup, skip epilogue');
  assert.equal(h.effects.filter((e) => e.type === 'popup').length, 0);
});

test('op19 / op26: the timeline-char and show-char tails', () => {
  const g = session({ funcs: ['13041a09'] });
  g.enterMap(0);
  framesToIdle(g);
  assert.equal(g.game.heroChar, 4);
  assert.equal(g.game.timelineCharBytes[2], 1, 'setSwitchTimeCharOn(4) -> idx 2');
  assert.equal(g.game.showCharBytes[3], 1, 'setSwitchShowCharOn(9) -> idx 3');
});

test('op10/op12 = EventMgr_setCursorType, not "cursorType := b0"', () => {
  // hero 2, bag [62]; op12(1,62) arms the item through Cursor_changeItem
  const g = session({ funcs: ['1302263e0c013e', '0c0000', '0c0107', '1a051a07' + '0a053e'], conds: ['00', '01', '02', '03'] });
  g.enterMap(0);
  framesToIdle(g);
  assert.equal(g.game.cursorType, 1, 'Cursor_changeItem -> type 1');
  assert.equal(g.game.useData[0], 62, 'GameData_changeUseItem strh id');
  assert.equal(g.game.useDataChar, 2, 'a 1-item bag skips the useChar mirror (@0x4f6f8 beq); never the item id');
  g.game.useDataChar = 9;
  g.dispatchEvent(255, 1);
  framesToIdle(g);
  assert.equal(g.game.cursorType, 0, 'op12(0,0): the hand cursor (setCursorMot 0)');
  assert.equal(g.game.useDataChar, 2, 'initUseChar re-homes on the hero');
  assert.equal(g.game.useData[0], 62, 'the hand cursor never touches _useData+0');
  g.dispatchEvent(255, 2);
  framesToIdle(g);
  assert.equal(g.game.cursorType, 0, 'op12(1, item not in the bag) changes nothing');
  g.dispatchEvent(255, 3); // pass chars 5 and 7, then op10(5, 62)
  framesToIdle(g);
  assert.equal(g.game.useDataChar, 5, 'op10: GameData_setUseChar(listed char)');
  assert.equal(g.game.cursorType, 1);
});

test('op62: the banner resumes the script on the 22nd frame', () => {
  const g = session({ funcs: ['3e5c07'] });
  g.enterMap(0);
  assert.equal(g.wait, 'title');
  let n = 0;
  while (sounds(g) === 0 && n < 60) { g.tick(); n += 1; }
  assert.equal(n, 22);
});

test('op53: dwell 1 holds for the OK key; other dwells hold n frames (>= 1)', () => {
  const g = session({ funcs: ['3509015c07'] });
  g.enterMap(0);
  assert.equal(g.wait, 'closeUp');
  for (let i = 0; i < 10; i += 1) g.tick();
  assert.equal(sounds(g), 0, 'no frame clock releases it');
  g.releaseCloseUp();
  assert.equal(sounds(g), 0);
  g.tick();
  assert.equal(sounds(g), 1, 'the frame after the OK frees it and resumes');
  const h = session({ funcs: ['3509005c07'] });
  h.enterMap(0);
  h.tick();
  assert.equal(sounds(h), 1, 'b1 = 0: one yield frame');
});

test('[P3-C22] loadCloseImage words', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  const eq = (va, w) => assert.equal(word(va), w, `@0x${va.toString(16)}`);
  eq(0x4a4d8, 0xebfff978); eq(0x4a4ec, 0xeb00487e); eq(0x4a500, 0xeb0040a9);
  eq(0x4a504, 0xebffc698); eq(0x4a508, 0xe3a00000); eq(0x4a50c, 0xeb00ab38);
  eq(0x4a514, 0xe3a01001); eq(0x4a520, 0xebffc7fc);
  eq(0x4a744, 0xebffff58); eq(0x4a76c, 0xeaffdd3f); eq(0x4a5e0, 0xebffffb1);
  eq(0x4a578, 0xe5d22017); eq(0x4a580, 0x1a00001e);
});

test('[P3-C22] op52/op53 load: one extra Map_drawMap(0), a fresh closeUpLoad, nothing under skip', () => {
  const g = session({ funcs: [''], strings: ['t'] });
  let draws = 0;
  g.world3Hooks = { drawLists: () => { draws += 1; return {}; } };
  g.enterMap(0);
  const d0 = draws;
  g.execute({ id: 0, pc: 0 }, { opcode: 53, operands: [9, 1], offset: 0 });
  assert.equal(draws - d0, 1, 'op53 load runs one Map_drawMap(0) (@0x4a50c)');
  assert.equal(g.wait, 'closeUp');
  assert.equal(g.closeUpLoad.image, 9);
  assert.equal(g.closeUpLoad.seq, 1);
  assert.deepEqual(g.closeUpLoad.frame[0], { op: 'fill', x: 0, y: 0, w: 240, h: 400, color: 0 });
  const L = g.closeUpLoad;
  g.tick();
  assert.equal(draws - d0, 2, "the hold frame's own EventMgr_Render draw (@0x4c294)");
  assert.equal(g.closeUpLoad, L, 'the VM keeps the load record across the hold');
  g.releaseCloseUp();
  g.tick();
  assert.equal(g.wait !== 'closeUp', true);
  assert.equal(g.closeUpLoad, L, 'the VM keeps the record; the host gate decides visibility');

  g.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [7, 255, 0], offset: 0 });
  assert.equal(draws - d0, 3, 'op52 load runs one Map_drawMap(0)');
  assert.equal(g.wait, 'dialogue');
  assert.equal(g.dialogue.opcode, 52);
  assert.equal(g.closeUpLoad.image, 7);
  assert.equal(g.closeUpLoad.seq, 2);
  assert.notEqual(g.closeUpLoad, L, 'a fresh load object per op52/op53');

  g.advanceDialogue();
  g.setSkipEvent(true);
  const d1 = draws;
  g.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [8, 255, 0], offset: 0 });
  assert.equal(g.execute({ id: 0, pc: 0 }, { opcode: 53, operands: [8, 1], offset: 0 }), 1);
  assert.equal(draws, d1, 'nothing is loaded under skip (@0x4a580)');
  assert.equal(g.closeUpLoad.image, 7, 'the previous load survives a skipped op52/op53');

  g._world3InDraw = true;
  g._loadCloseImage(3);
  assert.equal(g._world3InDraw, true, 'a nested load never clears the outer in-draw flag');
});

test('[P3-C22] closeUpLoad is transient: cleared by resetRoP3Run', () => {
  const g = session({ funcs: ['3509015c07'] });
  g.enterMap(0);
  assert.ok(g.closeUpLoad, 'op53 loaded a close-up');
  g.resetRoP3Run();
  assert.equal(g.closeUpLoad, null, 'reset clears the transient load');
});

test('counted textbox (op48/54/55, dwell != 1): ignores OK, closes itself', () => {
  const g = session({ funcs: ['3000145c07'], strings: ['text'] });
  g.enterMap(0);
  assert.equal(g.wait, 'dialogue');
  g.advanceDialogue();
  assert.equal(g.wait, 'dialogue', 'OK is ignored while [em+0x80] > 0');
  let n = 0;
  while (sounds(g) === 0 && n < 60) { g.tick(); n += 1; }
  assert.equal(n, 20, 'closes itself after the 20-frame dwell (reveal complete)');
  let probe = false;
  const h = session({ funcs: ['36001e5c07'], strings: ['text'] }); // op54 dwell 30
  h.dialogueRevealProbe = () => probe;
  h.enterMap(0);
  for (let i = 0; i < 40; i += 1) h.tick();
  assert.equal(h.wait, 'dialogue', 'the dwell only drains once the text is revealed');
  probe = true;
  n = 0;
  while (sounds(h) === 0 && n < 60) { h.tick(); n += 1; }
  assert.equal(n, 30);
  const tap = session({ funcs: ['3000015c07'], strings: ['text'] });
  tap.enterMap(0);
  tap.advanceDialogue();
  assert.equal(sounds(tap), 0, 'the OK key clears the textbox without running the next action (@0x48c84)');
  tap.tick();
  assert.equal(sounds(tap), 1, 'dwell 1 is the tap box: resumes on the next EventMgr frame (@0x4bf6c)');
});

test('a finished script stays busy while the op3 moving camera runs (tickEvent @0x4bf78)', () => {
  const g = session({ funcs: ['0313010000055c07'] }); // op3 x=275 y=0 speed 5 (continues), marker
  g.enterMap(0);
  assert.equal(g.wait, 'screenFx', 'the event is held');
  const n = framesToIdle(g);
  assert.ok(n >= 1 && n < 50, `lands within a few frames (${n})`);
  assert.equal(W3.mapIsCameraMoving(g.world3), 0);
});

// ---------------------------------------------------------------- camera vectors

test('camera/cursor move ops replay the Unicorn vectors (world3.js, 850 corpus + 400 random)', (t) => {
  if (!fs.existsSync(VECTORS)) return t.skip('camera vectors not generated');
  const d = JSON.parse(fs.readFileSync(VECTORS, 'utf8'));
  const s8 = (v) => ((v & 0xff) << 24) >> 24;
  const s16 = (v) => ((v & 0xffff) << 16) >> 16;
  const le16 = (o, i) => s16(o[i] | (o[i + 1] << 8));
  const { CAM, CUR } = W3;
  const run = (c, mode) => {
    let skip = false;
    let scr = 0;
    const w = W3.createRoP3World({ env: { skip: () => skip, curScrCheck: () => { scr += 1; } } });
    W3.mapLoad(w, c.map[0], c.map[1]);
    const r16 = (b, o) => s16(b[o] | (b[o + 1] << 8));
    const w16 = (b, o, v) => { b[o] = v & 0xff; b[o + 1] = (v >> 8) & 0xff; };
    w16(w.cur, CUR.MIN_X, 40); w16(w.cur, CUR.MAX_X, r16(w.cam, CAM.SHOW_W) - 40);
    w16(w.cur, CUR.MIN_Y, 20); w16(w.cur, CUR.MAX_Y, r16(w.cam, CAM.SHOW_H) - 20);
    if (c.init) { w16(w.cam, CAM.CAM_X, c.init.camX); w16(w.cam, CAM.CAM_Y, c.init.camY); }
    W3.cursorMoveCenter(w, 0);
    if (c.init) { w16(w.cur, CUR.X, c.init.curX); w16(w.cur, CUR.Y, c.init.curY); }
    w.cur[CUR.MSTEP] = 5;
    const C = w.cam;
    const K = w.cur;
    const tup = (flag) => [w.cameraState, r16(C, 0x14), r16(C, 0x16), r16(C, 0x18), r16(C, 0x1a), r16(C, 0x1c),
      r16(C, 0x1e), r16(C, 0x20), r16(C, 0x22), C[0x70], C[0x71], C[0x75], C[0x77], C[0x78], s8(C[0x79]), C[0x7a],
      C[0x7b], C[0x7c], r16(C, 0x7e), r16(C, 0x82), s8(C[0x84]), r16(K, 0xa), r16(K, 0xc), r16(K, 0xe), r16(K, 0x10),
      K[0x21], s8(K[0x24]), scr, flag];
    const ops = [];
    for (const o of c.ops) {
      skip = mode === 'all';
      const op = o[0];
      const a = o.slice(1);
      const epi = () => (skip ? 1 : 0);
      let ret;
      if (op === 1) { W3.mapSetEvtDirectCamera(w, le16(a, 0), le16(a, 2)); ret = epi(); }
      else if (op === 2 || op === 3) { W3.mapSetEvtSmoothCamera(w, le16(a, 0), le16(a, 2), s8(a[4]), op === 3 ? 1 : 0); ret = op === 3 ? 1 : epi(); }
      else if (op === 4) { W3.mapSetZoomIn(w, le16(a, 0), le16(a, 2), s8(a[4])); ret = epi(); }
      else if (op === 5) { W3.mapSetZoomOut(w, s8(a[0])); ret = epi(); }
      else if (op === 6) { W3.mapSetFlashLight(w, s8(a[0]) === 1 ? 1 : 0); ret = 1; }
      else if (op === 7) { W3.mapSetFlashLightZoom(w, s8(a[0]) === 1 ? 1 : 0, s8(((s8(a[1]) % 100) + 256) & 0xff)); ret = epi(); }
      else if (op === 8) { W3.cursorMoveDirectX(w, le16(a, 0)); W3.cursorMoveDirectY(w, le16(a, 2)); ret = epi(); }
      else if (op === 9) { W3.cursorSetNextMove(w, 1, le16(a, 0), le16(a, 2), s8(a[4])); ret = epi(); }
      else { W3.cursorMoveCenter(w, 0); ret = 1; }
      const rec = [ret, tup(ret), []];
      if (ret === 0) {
        for (let i = 0; i < d.source.cap; i += 1) {
          if (W3.mapIsCameraMoving(w)) W3.mapProcMovingCamera(w); // EventMgr_Render @0x4c018
          const busy = W3.rop3MapWaitPoll(w, op, skip) ? 1 : 0; // tickMovie / movieSkip
          rec[2].push(tup(busy));
          if (!busy) break;
        }
      }
      ops.push(rec);
    }
    skip = false;
    const tail = [];
    for (let i = 0; i < d.source.cap && W3.mapIsCameraMoving(w); i += 1) { W3.mapProcMovingCamera(w); tail.push(tup(1)); }
    const idleFrames = [];
    for (let i = 0; i < 2; i += 1) { W3.mapProcCamera(w); idleFrames.push(tup(0)); }
    return { ops, tail, idle: idleFrames };
  };
  let bad = 0;
  let first = null;
  for (const c of d.cases) {
    for (const mode of ['none', 'all']) {
      const got = JSON.stringify(run(c, mode));
      if (got !== JSON.stringify(c.traces[mode])) { bad += 1; first = first ?? `${c.label} ${mode}`; }
    }
  }
  assert.equal(d.corpusCount, 850);
  assert.equal(bad, 0, `first mismatch: ${first}`);
});

// ---------------------------------------------------------------- follow-ups

test('op35 wrap-time holds the native 139 frames; op29/35 clock cells walk drawEvtEffSeeTime exactly', (t) => {
  if (!fs.existsSync(VECTORS)) return t.skip('vectors not generated');
  const d = JSON.parse(fs.readFileSync(VECTORS, 'utf8'));
  assert.ok(d.seeTime.length >= 10);
  for (const v of d.seeTime) {
    const hex = v.op.toString(16).padStart(2, '0') + v.operands.map((b) => b.toString(16).padStart(2, '0')).join('') + '0d7f';
    let r = 0;
    const rng = (lo, hi) => { r += 7; return lo + (Math.abs(r) % (hi - lo + 1)); }; // the harness UM_Random 7,14,..
    const map = {
      id: 0, imageId: 0, doors: [],
      conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
      functions: { count: 2, chunks: [{ id: 0, hex: '5c00' }, { id: 1, hex }] },
      strings: { count: 0, entries: [] },
    };
    const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 280 }]]), gamePack: ROP3_PACK, clearCount: 0, rng });
    s.enterMap(0);
    while (s.wait !== null) s.tick();
    s.game.seeTime = { state: 0xff, counter: 0, hour: 0, min: 0, sec: 0, toHour: 0, toMin: 0 };
    s.dispatchEvent(255, 1);
    const cells = () => { const c = s.game.seeTime; return [c.state, c.counter, c.hour, c.min, c.sec]; };
    const frames = [cells()];
    let resume = null;
    for (let k = 1; k < 400; k += 1) {
      s.tick();
      if (resume === null && !(s.wait === 'screenFx' && s.screenFx?.seeTime)) { resume = k; if (v.op === 35) break; }
      if (frames.length < v.frames.length) frames.push(cells()); else if (v.op === 29) break;
    }
    assert.deepEqual(frames, v.frames, `op${v.op} ${JSON.stringify(v.operands)} cells`);
    if (v.op === 35) assert.equal(resume, v.resumeFrame, 'the script resumes on the native frame');
  }
});

test('opcode bytes 107..254 take the native default arm: zero operands, yield unless skipping', () => {
  const g = session({ funcs: ['6b5c07'] });
  g.enterMap(0);
  assert.equal(g.error, null);
  assert.equal(sounds(g), 0);
  g.tick();
  assert.equal(sounds(g), 1);
  const h = session({ funcs: ['5c00', 'c85c07'], conds: ['00', '01'] });
  h.enterMap(0);
  framesToIdle(h);
  h.skipping = true;
  h.dispatchEvent(255, 1);
  assert.equal(sounds(h), 1, 'while skipping the epilogue keeps interpreting');
});

test('_iCameraState survives a map load (only Map_initGlobal / setCameraState write it): native residual walk', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  // Map_loadMap @0x770c0 callocs the block (bl @0x77108) and never calls
  // Map_setCameraState; the state's only other writer is Map_initGlobal
  // @0x71598, reached solely from AndroidInit_initGlobal @0x31e84.
  assert.equal(word(0x71598), 0xe59f2054, '@0x71598 Map_initGlobal loads the GOT+0x8f8 state slot');
  const g = session({ funcs: ['5c00'] });
  g.enterMap(0);
  W3.mapSetCameraState(g.world3, 4);
  g.enterMap(0);
  assert.equal(g.world3.cameraState, 4, 'the carried state reaches the fresh block');
  if (!fs.existsSync(VECTORS)) return undefined;
  const d = JSON.parse(fs.readFileSync(VECTORS, 'utf8'));
  const s8 = (v) => ((v & 0xff) << 24) >> 24;
  const s16 = (v) => ((v & 0xffff) << 16) >> 16;
  let bad = 0;
  for (const r of d.residuals) {
    const w = W3.createRoP3World({ env: {} });
    W3.mapLoad(w, r.map[0], r.map[1]);
    const C = w.cam;
    const K = w.cur;
    const r16 = (b, o) => s16(b[o] | (b[o + 1] << 8));
    const w16 = (b, o, v) => { b[o] = v & 0xff; b[o + 1] = (v >> 8) & 0xff; };
    w16(K, 2, 40); w16(K, 4, r16(C, 0xc) - 40); w16(K, 6, 20); w16(K, 8, r16(C, 0xe) - 20);
    W3.cursorMoveCenter(w, 0);
    K[0x24] = 5;
    w.cameraState = r.state;
    const tup = () => [w.cameraState, r16(C, 0x14), r16(C, 0x16), r16(C, 0x18), r16(C, 0x1a), r16(C, 0x1c), r16(C, 0x1e),
      r16(C, 0x20), r16(C, 0x22), C[0x70], C[0x71], C[0x75], C[0x77], C[0x78], s8(C[0x79]), C[0x7a], C[0x7b], C[0x7c],
      r16(C, 0x7e), r16(C, 0x82), s8(C[0x84]), r16(K, 0xa), r16(K, 0xc), r16(K, 0xe), r16(K, 0x10), K[0x21], s8(K[0x24]),
      0, 0, ...[0x76, 0xcc, 0xe0, 0xe1, 0x6c, 0x6d, 0x72, 0x86, 0xcf].map((o) => C[o])];
    const fr = [tup()];
    let zero = 0;
    for (let i = 0; i < 40; i += 1) {
      W3.mapProcCamera(w);
      fr.push(tup());
      if (s8(w.cameraState) === 0) { zero += 1; if (zero >= 2) break; }
    }
    if (JSON.stringify(fr) !== JSON.stringify(r.frames)) bad += 1;
  }
  assert.equal(bad, 0, 'every carried state 0..22 x 3 map sizes walks the native frames');
  return undefined;
});

test('the corpus never presents an out-of-range opcode (decode stays exact-EOF)', () => {
  const mapsFile = path.join(ROOT, 'public', 'assets3', 'maps.json');
  if (!fs.existsSync(mapsFile)) return;
  const m = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
  let oor = 0;
  let n = 0;
  for (const sc of m.scenes) {
    for (const ch of sc.functions?.chunks ?? []) {
      const g = session({ funcs: [ch.hex] });
      for (const ins of g.decodeFunction(g.mapsById.get(0), 0)) { n += 1; if (ins.outOfRange) oor += 1; }
    }
  }
  assert.ok(n > 30000, `walked ${n} instructions`);
  assert.equal(oor, 0);
});

// ------------------------------------------- [P3-C23] the situation banner

/** Scene-keyed maps carrying their ROOM (SCR header byte 3), like boot.js
 *  builds them; `funcs` default to the instant op92 0x07 marker. */
function situSession(scenes) {
  const maps = scenes.map(({ id, roomId, conds = ['00'], funcs = ['5c07'] }) => ({
    id, roomId, header: { room: roomId }, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 1, entries: [{ id: 0, text: 'text' }] },
  }));
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
}
/** on:mode:count:(G = a GameFrame frame may draw the strip | E = EventMgr frame). */
const sv = (s) => { const v = s.situView(); return [v.on, v.mode, v.count, v.gameFrame ? 'G' : 'E'].join(':'); };
/** drawGameSituation x = s16(-([8] * W/9)), W = i/MGR_GUI[6].width 42 (IHDR) -> 4 px a frame. */
const slideX = (s) => { const v = s.situView(); return v.mode ? -((v.count & 0xff) * Math.trunc(42 / 9)) + 0 : null; };
const ticks = (s, n) => { for (let i = 0; i < n; i += 1) s.tick(); };
const timer = (elapsedMs) => ({ limitMs: 60000, elapsedMs, paused: false, loaded: true, style: 0 });

test('[P3-C23] native words: setSituDraw/checkSitu/drawGameSituation, setSwitchSitu, checkSituSwOn, the re-arms and the 0x2a arm', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  const got = (va) => ELF.readUInt32LE(va - 0x1000); // RW PT_LOAD: VA 0xa67f0 at file 0xa57f0
  // GameFrame_setSituDraw @0x5034c
  assert.equal(word(0x50354), 0xe1a05000, '@0x50354 mov r5,r0');
  assert.equal(word(0x5036c), 0xe5c35000, '@0x5036c strb r5,[r3] — _isSituOn := on on EVERY call');
  assert.equal(word(0x50374), 0xe3a03009, '@0x50374 off arm mov r3,#9');
  assert.equal(word(0x50378), 0xe5c05007, '@0x50378 strb r5(=0),[r0,#7]');
  assert.equal(word(0x5037c), 0xe5c03008, '@0x5037c strb r3(=9),[r0,#8]');
  assert.equal(word(0x50384), 0xe5d03007, '@0x50384 ldrb r3,[r0,#7]');
  assert.equal(word(0x5038c), 0x13a03009, '@0x5038c movne r3,#9 — [8]=9 only when [7] != 0');
  assert.equal(word(0x50390), 0x15c03008, '@0x50390 strbne r3,[r0,#8]');
  assert.equal(word(0x50394), 0xe3a03001, '@0x50394 mov r3,#1');
  assert.equal(word(0x50398), 0xe5c03007, '@0x50398 strb r3,[r0,#7]');
  assert.equal(word(0x503a4), 0x7a0, 'setSituDraw literal: the _isSituOn GOT slot');
  assert.equal(word(0x511f4), 0x7a0, 'KeyProc literal: the same _isSituOn slot');
  assert.equal(word(0x52098), 0x7a0, 'GameFrame_initGlobal literal: the same slot');
  assert.equal(word(0x52034), 0xe3a02000, '@0x52034 initGlobal mov r2,#0');
  assert.equal(word(0x52048), 0xe5c02000, '@0x52048 initGlobal strb r2,[r0] (process start only)');
  assert.equal(got(0xa70a0), 0xbcbbc, 'GOT+0x7a0 -> _isSituOn @0xbcbbc');
  // GameFrame_checkSitu @0x50690
  assert.equal(word(0x506a0), 0xe3530001, '@0x506a0 cmp [7],#1');
  assert.equal(word(0x506a8), 0xe3530002, '@0x506a8 cmp [7],#2');
  assert.equal(word(0x506c0), 0xe3a03002, '@0x506c0 park mov r3,#2');
  assert.equal(word(0x506d4), 0xe2433001, '@0x506d4 sub r3,r3,#1');
  assert.equal(word(0x506e4), 0x0afffff5, '@0x506e4 beq 0x506c0 — park on reaching 0');
  // GameFrame_drawGameSituation @0x50ac8 -> drawUIBack(x, y, 0)
  assert.equal(word(0x50ae4), 0xe3a01006, '@0x50ae4 mov r1,#6');
  assert.equal(word(0x50ae8), BL(0x50ae8, 0x5a3b4), '@0x50ae8 bl Gbm_getWidth (read BEFORE the gate)');
  assert.equal(word(0x50aec), 0xe5d53007, '@0x50aec ldrb r3,[r5,#7] — the mode gate');
  assert.equal(word(0x50b1c), 0xe5d52008, '@0x50b1c ldrb r2,[r5,#8] — the count');
  assert.equal(word(0x50b5c), 0x38e38e39, '@0x50b5c the /9 magic');
  assert.equal(word(0x50b14), 0xe0c12193, '@0x50b14 smull');
  assert.equal(word(0x50b20), 0xe06000c1, '@0x50b20 rsb r0,r0,r1,asr #1 — W/9 toward zero');
  assert.equal(word(0x50b28), 0xe0000092, '@0x50b28 mul r0,r2,r0');
  assert.equal(word(0x50b30), 0xe2600000, '@0x50b30 rsb r0,r0,#0 — x = -(count*step)');
  assert.equal(word(0x50b2c), 0xe1d314be, '@0x50b2c ldrh r1,[_lcdG,#0x4e] (H)');
  assert.equal(word(0x50b38), 0xe2411012, '@0x50b38 sub r1,r1,#0x12 — y = H - 18');
  assert.equal(word(0x50b48), 0xe3a02000, '@0x50b48 mov r2,#0 — drawUIBack mode 0');
  assert.equal(word(0x50b50), B(0x50b50, 0x50710), '@0x50b50 b GameFrame_drawUIBack');
  assert.equal(word(0x50744), B(0x50744, 0x507d4), 'drawUIBack table slot 0 -> @0x507d4');
  assert.equal(word(0x50ac0), 0xc8c, 'mode-0 flag GOT offset');
  assert.equal(got(0xa758c), 0xb3357, 'GOT+0xc8c -> _isTouchPhone @0xb3357 (NOT _isSndVolOnOffMode @0xb3356)');
  assert.equal(word(0x507f8), 0x13a0101d, '@0x507f8 movne r1,#0x1d (touch build)');
  assert.equal(word(0x507fc), 0x03a01006, '@0x507fc moveq r1,#6');
  assert.equal(word(0x507d8), 0xe3a0c009, '@0x507d8 mov ip,#9 — anchor TOP|LEFT');
  assert.equal(word(0x50804), BL(0x50804, 0x5a41c), '@0x50804 bl Gbm_DrawGbmImg');
  assert.equal(word(0x6da7c), 0xe3a00001, 'MainFrame_IsTouchPhone @0x6da7c mov r0,#1');
  // GameFrame_Render / GameFrame_Process order
  assert.equal(word(0x51e10), BL(0x51e10, 0x50cc8), '@0x51e10 drawGameBotUI');
  assert.equal(word(0x51e14), BL(0x51e14, 0x50ac8), '@0x51e14 drawGameSituation (its only caller)');
  assert.equal(word(0x51e24), BL(0x51e24, 0x50710), '@0x51e24 drawUIBack(0,7,3)');
  assert.equal(word(0x51e30), BL(0x51e30, 0x5129c), '@0x51e30 drawTimer');
  assert.equal(word(0x51eac), BL(0x51eac, 0x50ed8), '@0x51eac KeyProc');
  assert.equal(word(0x51eb4), BL(0x51eb4, 0x50690), '@0x51eb4 checkSitu');
  assert.equal(word(0x51edc), BL(0x51edc, 0x50690), '@0x51edc checkSitu (touch path)');
  // GameData_setSwitchSitu @0x4f3cc / setEachSituSwitch @0x4f374 / checkSituSwOn @0x4f43c
  assert.equal(word(0x4f3d0), 0xe350003b, '@0x4f3d0 cmp id,#0x3b');
  assert.equal(word(0x4f3e0), 0x9a000000, '@0x4f3e0 bls — ids > 59 return untouched');
  assert.equal(word(0x4f3fc), 0xe3540001, '@0x4f3fc cmp value,#1');
  assert.equal(word(0x4f378), 0xe3500036, '@0x4f378 cmp idx,#0x36');
  assert.equal(word(0x4f388), 0xda000000, '@0x4f388 ble — idx > 54 skips bank AND banner');
  assert.equal(word(0x4f3b4), B(0x4f3b4, 0x5034c), '@0x4f3b4 b setSituDraw(0)');
  assert.equal(word(0x4f3c0), B(0x4f3c0, 0x5034c), '@0x4f3c0 b setSituDraw(1)');
  assert.equal(word(0x4f440), BL(0x4f440, 0x72620), '@0x4f440 bl Map_getMapFileIdx');
  assert.equal(word(0x4f44c), BL(0x4f44c, 0x4cf48), '@0x4f44c bl GameData_getEachSituSwitch');
  assert.equal(word(0x4f454), B(0x4f454, 0x5034c), '@0x4f454 b setSituDraw');
  assert.equal(word(0x771c0), BL(0x771c0, 0x4f43c), '@0x771c0 Map_loadMap -> checkSituSwOn (its only caller)');
  // Map_eventSceneInfo stores the ROOM; Map_getMapFileIdx folds > 99
  assert.equal(word(0x722c8), 0xe5d01003, '@0x722c8 ldrb r1,[scr,#3] (header.room)');
  assert.equal(word(0x722e0), 0xe5c21004, '@0x722e0 strb r1,[map,#4]');
  assert.equal(word(0x72658), 0xe3530063, '@0x72658 cmp r3,#0x63');
  assert.equal(word(0x72684), 0xe280001c, '@0x72684 add r0,r0,#0x1c');
  assert.equal(word(0x726a0), 0x51eb851f, '@0x726a0 the /100 magic');
  // GameFrame_SetElementFunc @0x503a8 re-arm + its event-end / load / menu callers
  assert.equal(word(0x503f0), 0x1a000023, '@0x503f0 bne 0x50484 when _isSituOn');
  assert.equal(word(0x50488), BL(0x50488, 0x5034c), '@0x50488 bl setSituDraw(1)');
  for (const a of [0x4bf60, 0x4bfc8, 0x4bfd0, 0x49d34]) assert.equal(word(a), BL(a, 0x503a8), `@0x${a.toString(16)} bl SetElementFunc (event end)`);
  for (const a of [0x4c480, 0x56740, 0x87ee4, 0x86d28, 0x87154]) assert.equal(word(a), B(a, 0x503a8), `@0x${a.toString(16)} b SetElementFunc`);
  // GameFrame_KeyProc 0x2a arm + the touch key + op105
  assert.equal(word(0x5102c), B(0x5102c, 0x5106c), 'KeyProc table slot 0x3a (key 0x2a) -> @0x5106c');
  assert.equal(word(0x51070), BL(0x51070, 0x500dc), '@0x51070 TimerPause(1)');
  assert.equal(word(0x51078), BL(0x51078, 0x4fde4), '@0x51078 RTimerPause(1)');
  assert.equal(word(0x5108c), 0x1a000051, '@0x5108c bne 0x511d8 when _isSituOn');
  assert.equal(word(0x511d8), 0xe3a01004, '@0x511d8 mov r1,#4');
  assert.equal(word(0x511dc), 0xe3e00000, '@0x511dc mvn r0,#0');
  assert.equal(word(0x511e0), BL(0x511e0, 0x4be10), '@0x511e0 bl EventMgr_checkAndDoEvent(-1, 4)');
  assert.equal(ROP3_CHUNKS.KEY_PROC, 4);
  assert.equal(word(0x4f880), 0xe3a0002a, '@0x4f880 checkTouchPoint act 15006 -> mov r0,#0x2a');
  assert.equal(word(0x4ae7c), BL(0x4ae7c, 0x4f3cc), '@0x4ae7c op105 bl setSwitchSitu');
  assert.equal(word(0x4ae80), 0xe3a05000, '@0x4ae80 op105 mov r5,#0 — one-frame yield');
  return undefined;
});

test('[P3-C23] Map_getMapFileIdx folds the ROOM byte: > 99 -> (r % 100) + 0x1c (Unicorn)', () => {
  assert.deepEqual([0, 5, 27, 99, 100, 105, 121, 127].map(rop3MapGetMapFileIdx), [0, 5, 27, 99, 28, 33, 49, 55]);
});

test('[P3-C23] op105 mirrors the each-map bit and arms the banner; the slide runs only on GameFrame frames (Unicorn sequence B)', () => {
  const s = situSession([{ id: 0, roomId: 105, funcs: ['690201'] }]);
  assert.equal(sv(s), '0:0:0:G', 'fresh process: mainFrame is .bss');
  s.enterMap(0);
  assert.equal(s.wait, 'yield', 'op105 r5 = 0 @0x4ae80');
  assert.equal(sv(s), '1:1:9:E', 'the load arm hid it with count 9; op105(2,1) arms it and keeps 9');
  assert.deepEqual(s.game.swSituBytes, [4]);
  assert.deepEqual(s.game.eachMapSituBytes, [0, 0, 0, 0, 2, 0, 0], 'room 105 -> file index 33');
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(sv(s), '1:1:9:E', 'the yield frame ends the event (SetElementFunc re-arm) — still an EventMgr frame');
  const xs = [];
  for (let i = 0; i < 11; i += 1) {
    s.tick();
    xs.push(slideX(s));
    assert.equal(s.situView().gameFrame, true, `GameFrame frame ${i + 1}`);
  }
  assert.deepEqual(xs, [-32, -28, -24, -20, -16, -12, -8, -4, 0, 0, 0]);
  ticks(s, 40);
  assert.equal(sv(s), '1:2:0:G', 'idle frames never re-arm');
});

test('[P3-C23] the each-map bit follows the ROOM (no scene aliasing) through checkSituSwOn at every map load', () => {
  const s = situSession([{ id: 0, roomId: 105, funcs: ['690201'] }, { id: 1, roomId: 105 }, { id: 2, roomId: 5 }, { id: 3, roomId: 33 }]);
  s.enterMap(0);
  ticks(s, 13);
  assert.equal(sv(s), '1:2:0:G');
  s.enterMap(1);
  assert.equal(sv(s), '1:1:9:G', 'scene 1 is room 105 too: armed, and a load completes in a GameFrame frame (x = -36 drawable)');
  s.tick();
  assert.equal(sv(s), '1:1:8:G');
  s.enterMap(2);
  assert.equal(sv(s), '0:0:9:G', 'room 5 is not aliased onto room 105 (105 % 100)');
  s.enterMap(3);
  assert.equal(sv(s), '1:1:9:G', 'room 33 shares file index 33 with room 105 (the native +0x1c fold)');
});

test('[P3-C23] an in-tick map load (op61) shows the strip at count 9 on the load frame', () => {
  const s = situSession([{ id: 0, roomId: 105, conds: ['00', '01'], funcs: ['690201', '3d01'] }, { id: 1, roomId: 105 }]);
  s.enterMap(0);
  ticks(s, 13);
  assert.equal(sv(s), '1:2:0:G');
  assert.equal(s.dispatchEvent(255, 1), true);
  assert.equal(sv(s), '1:2:0:E');
  assert.equal(s.wait, 'yield');
  assert.equal(s.pendingMapId, 1);
  assert.equal(s.mapId, 0);
  s.tick(); // EventMgr_tickEvent @0x4bfa0 -> LoadFrame_setLoadWhat(4): request only
  assert.equal(s.mapId, 0, 'the request frame keeps the old room');
  assert.equal(s.wait, 'loader', 'the loader owns the next Process');
  s.tick(); // LoadFrame_Process @0x6d8cc -> Finalize @0x6d894 -> SetElementFunc
  assert.equal(s.mapId, 1);
  assert.equal(sv(s), '1:1:9:G', 'LoadFrame_Finalize -> SetElementFunc in the Process phase: the same frame renders GameFrame');
  s.tick();
  assert.equal(sv(s), '1:1:8:G');
});

test('[P3-C23] op105 guards: id > 59 touches nothing, value != 1 clears and hides (Unicorn at room 5)', () => {
  const s = situSession([{ id: 0, roomId: 5, conds: ['00', '01', '02', '03', '04'], funcs: ['5c07', '693c01', '693b01', '690302', '690301690400'] }]);
  s.enterMap(0);
  s.tick();
  assert.equal(sv(s), '0:0:9:G');
  s.dispatchEvent(255, 1); // op105(60,1)
  s.tick();
  assert.deepEqual(s.game.swSituBytes, []);
  assert.deepEqual(s.game.eachMapSituBytes, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(sv(s), '0:0:9:E');
  s.dispatchEvent(255, 2); // op105(59,1)
  s.tick();
  assert.deepEqual(s.game.swSituBytes, [0, 0, 0, 0, 0, 0, 0, 8]);
  assert.deepEqual(s.game.eachMapSituBytes, [32, 0, 0, 0, 0, 0, 0]);
  assert.equal(sv(s), '1:1:9:E');
  s.dispatchEvent(255, 3); // op105(3,2)
  s.tick();
  assert.deepEqual(s.game.swSituBytes, [0, 0, 0, 0, 0, 0, 0, 8]);
  assert.deepEqual(s.game.eachMapSituBytes, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(sv(s), '0:0:9:E');
  s.dispatchEvent(255, 4); // op105(3,1) op105(4,0)
  ticks(s, 2);
  assert.deepEqual(s.game.swSituBytes, [8, 0, 0, 0, 0, 0, 0, 8]);
  assert.deepEqual(s.game.eachMapSituBytes, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(sv(s), '0:0:9:E');
});

test('[P3-C23] event end re-arms the slide (tickEvent @0x4bfd0 -> SetElementFunc @0x50488), instant and parked', () => {
  const s = situSession([{ id: 0, roomId: 1, conds: ['00', '01', '02', '', '03'], funcs: ['690001', '68000001', '38ff005c07', '5c07'] }]);
  s.enterMap(0);
  ticks(s, 13);
  assert.equal(sv(s), '1:2:0:G');
  assert.equal(s.dispatchEvent(255, 1), true, 'op104 is instant');
  assert.equal(sv(s), '1:1:9:G');
  s.tick();
  assert.equal(sv(s), '1:1:8:G');
  ticks(s, 12);
  s.dispatchEvent(255, 2); // op56 dialogue then op92
  assert.equal(s.wait, 'dialogue');
  assert.equal(sv(s), '1:2:0:E');
  ticks(s, 5);
  assert.equal(sv(s), '1:2:0:E', 'no checkSitu step under an event');
  s.advanceDialogue();
  assert.equal(s.wait, null);
  assert.equal(sv(s), '1:2:0:E', 'the event stays active until the next EventMgr frame');
  s.tick();
  assert.equal(sv(s), '1:1:8:G');
});

test('[P3-C23] situKey = GameFrame_KeyProc 0x2a: TimerPause/RTimerPause, then chunk 4 only while _isSituOn', () => {
  // situ off: the pause still happens; checkAndDoEvent is not reached
  const off = situSession([{ id: 0, roomId: 1 }]);
  off.enterMap(0);
  off.game.timer2 = timer(1000);
  assert.deepEqual(off.situKey(), { verdict: 'off', fired: false });
  assert.equal(off.game.eventKind, 0, 'no checkAndDoEvent: the trigger byte is untouched');
  assert.equal(off.game.timer2.paused, true);
  assert.equal(off.game.timer2.elapsedMs, 1000);
  off.tick(50);
  assert.equal(off.game.timer2.paused, false);
  assert.equal(off.game.timer2.elapsedMs, 1000, 'the resume edge restamps (@0x51f3c)');
  off.tick(50);
  assert.equal(off.game.timer2.elapsedMs, 1050);
  // KeyProc entry gate: the title banner (bit 7 of [em+0x41c] clear)
  off.game.titleBannerStep = 3;
  assert.equal(off.situKey().verdict, 'gated:banner');
  assert.equal(off.game.timer2.paused, false, 'a gated key does nothing');
  // situ on with a chunk 4 (the T7 room after it parks)
  const on = situSession([{ id: 0, roomId: 1, conds: ['00', '01', '02', '', '03'], funcs: ['690001', '68000001', '38ff005c07', '5c07'] }]);
  on.enterMap(0);
  ticks(on, 13);
  on.game.timer2 = timer(1000);
  assert.deepEqual(on.situKey(), { verdict: 'chunk4', fired: true });
  assert.equal(on.game.eventKind, 255, 'checkAndDoEvent(-1, 4)');
  assert.equal(on.game.timer2.paused, true);
  assert.equal(sv(on), '1:1:9:G', 'the instant chunk-4 event ends through SetElementFunc');
  // situ on, empty chunk 4: the trigger byte is stored BEFORE the lookup (@0x4be24)
  const nofire = situSession([{ id: 0, roomId: 1, conds: ['00', '', '', '', ''], funcs: ['690101'] }]);
  nofire.enterMap(0);
  nofire.tick();
  assert.equal(nofire.situKey().verdict, 'nofire');
  assert.equal(nofire.game.eventKind, 255);
  // a parked event owns the frame
  on.dispatchEvent(255, 2);
  assert.equal(on.wait, 'dialogue');
  assert.equal(on.situKey().verdict, 'busy');
});

test('[P3-C23] a fresh-process arm parks without a slide (setSituDraw(1) keeps count 0; Unicorn sequence A)', () => {
  const s = situSession([{ id: 0, roomId: 1 }]);
  s._situSetDraw(1);
  assert.deepEqual(s.gameFrameSitu, { on: 1, mode: 1, count: 0 });
  s._situCheck();
  assert.deepEqual(s.gameFrameSitu, { on: 1, mode: 2, count: 0 });
});

test('[P3-C23/A-01] a cursor OK animation that dispatches a busy event inside GameFrame_Render Map_drawMap(1) keeps gameFrame=true for that frame, then suppresses on the next EventMgr frame', () => {
  const s = situSession([{ id: 0, roomId: 1, conds: ['00', '', '', '', '01'], funcs: ['690101', '38ff00'] }]);
  s.enterMap(0);
  ticks(s, 15);
  assert.equal(sv(s), '1:2:0:G');
  // Checkpoint right before the cursor OK animation finishes inside Map_drawMap(1) (@0x51e0c -> @0x35e10 -> @0x35d5c -> @0x4beb8 -> @0x4be10)
  W3.cursorSetCursorMot(s.world3, 0x64, 1, 0);
  new DataView(s.world3.cur.buffer, s.world3.cur.byteOffset, s.world3.cur.byteLength).setInt16(W3.CUR.EVENT, 4, true);
  s.world3.cur[W3.CUR.ARMED] = 1;
  s.tick();
  assert.equal(s.world3LastDispatch?.dispatched, true);
  assert.equal(s.world3LastDispatch?.eventId, 4);
  assert.equal(s.wait, 'dialogue', 'the dispatched event parked in dialogue on its first tickEvent (@0x4be3c)');
  assert.equal(s._frameWasEvent, false, 'this frame started in GameFrame_Render');
  assert.equal(sv(s), '1:2:0:G', 'GameFrame_Render @0x51e0c->@0x51e14 still finishes drawing the strip on the transition frame');
  // Next frame is owned by EventMgr_Render: the strip is suppressed
  s.tick();
  assert.equal(s.wait, 'dialogue');
  assert.equal(sv(s), '1:2:0:E', 'subsequent EventMgr frames suppress the strip');
});

// ---------------------------------------------------------------- [P3-C05] effect sprites

const cstr = (va) => { let s = ''; for (let a = va; ELF[a] !== 0; a += 1) s += String.fromCharCode(ELF[a]); return s; };

test('[P3-C05] native words: setEffectImage arms, loadEvtSpr/changeMot/freeAll, the drawEffSprite walk and its two Render sites', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  for (const [va, w, why] of [
    [0x4ab5c, 0xe3530003, 'setEffectImage cmp r3,#3 (op - 14)'], [0x4ab60, 0x908ff103, 'addls pc,pc,r3,lsl #2'],
    [0x4ab68, 0xea000035, 'op14 -> 0x4ac44'], [0x4ab6c, 0xea000028, 'op15 -> 0x4ac14'], [0x4ab70, 0xea000000, 'op16 -> 0x4ab78'], [0x4ab74, 0xea000013, 'op17 -> 0x4abc8'],
    [0x4ab80, 0xebffdb3d, 'op16 bl EventMgr_stopSkip'], [0x4abac, 0xebffff97, 'op16 bl loadEvtSpr'], [0x4abb8, 0x0a000012, 'op16 b2 == 0 -> [0x501] = 1'], [0x4abbc, 0xe3a00000, 'op16 b2 != 0 -> 0'],
    [0x4abf0, 0xebffff86, 'op17 loadEvtSpr(b0..b3)'], [0x4ac04, 0xebffff81, 'op17 loadEvtSpr(b4..b7)'], [0x4ac08, 0xe3a00001, 'mov r0,#1'], [0x4ac0c, 0xe5c40501, 'strb r0,[em+0x501]'],
    [0x4ac38, 0xebffd88d, 'op15 bl changeMotEvtSpr'], [0x4ac3c, 0xe3a00000, 'op15 -> 0'], [0x4ac44, 0xebffff18, 'op14 bl freeAllSpr'], [0x4ac48, 0xe3a00000, 'op14 -> 0'],
    [0x4aa30, 0xe5d06500, 'ldrb count [em+0x500]'], [0x4aa40, 0xe3560401, 'cmp s8 count,#1'], [0x4aa44, 0xda000001, 'ble: load, else refuse'],
    [0x4aa84, 0xe3530e19, 'cmp lcdH,#0x190'], [0x4aa88, 0xa3570009, 'cmpge id,#9 (_400 sprite)'], [0x4aab8, 0xe3a03048, 'slot stride 0x48'],
    [0x4aad8, 0xeb003f10, 'bl Gbm_CreateImage (container)'], [0x4aae8, 0xe5860474, 'str image,[slot+0x474]'],
    [0x4aaec, 0xe2851004, 'add r1,r5,#4 (slot+0xc)'], [0x4aaf8, 0xeb010236, 'bl SP_loadSprite'],
    [0x8b3e0, 0xe58d1038, 'SP_loadSprite str r1,[sp,#0x38]'], [0x8ba34, 0xe59db038, 'SP_loadSprite ldr fp,[sp,#0x38]'],
    [0x8ba48, 0xe3a03000, 'SP_loadSprite mov r3,#0'], [0x8ba4c, 0xe5cb3038, 'SP_loadSprite strb r3,[fp,#0x38] (zeroes slot+0x44)'],
    [0x4aafc, 0xe5c68472, 'b3 -> +0x472 pos'], [0x4ab00, 0xe5c67473, 'b0 -> +0x473 id'], [0x4ab04, 0xe5c6a470, 'b1 -> +0x470 motion'], [0x4ab08, 0xe5c69471, 'b2 -> +0x471 play'], [0x4ab14, 0xe5c43500, 'count + 1'],
    [0x40e9c, 0xe1500c45, 'cmp id, s8 [+0x473]'], [0x40ea4, 0x05c41470, 'motion'], [0x40ea8, 0x05c454b4, 'cell := 0'], [0x40eac, 0x05c42471, 'play'],
    [0x40eb0, 0xe1500c4c, 'cmp id, s8 [+0x4bb]'], [0x40eb4, 0x05c314b8, 'slot 1 motion'], [0x40ebc, 0x05c314fc, 'slot 1 cell := 0'], [0x40ec0, 0x05c324b9, 'slot 1 play'],
    [0x4a8c8, 0x0a000005, 'freeAllSpr: count 0 -> return'], [0x4a8d0, 0xebffffd7, 'freeEvtSpr(0)'], [0x4a8d8, 0xebffffd5, 'freeEvtSpr(1)'], [0x4a8e0, 0xe5c43500, 'count := 0'],
    [0x4a854, 0xe5932474, 'freeEvtSpr: live image only'], [0x4a87c, 0xeb003ed0, 'bl Gbm_ReleaseImage'], [0x8f724, 0xe5843000, 'UM_knlFree nulls the image'],
    [0x4a904, 0xebffffe8, 'releaseRes bl freeAllSpr'], [0x77240, 0xebff4daa, 'Map_releaseMap bl releaseRes'], [0x6d974, 0xebff8d00, 'LoadFrame map change bl changeFreeRes'],
    [0x4a97c, 0xe5c32500, 'initValue count := 0'], [0x4a988, 0xebffffd8, 'initValue bl releaseRes (count already 0)'],
    [0x43eb4, 0xe1a09005, 'y := 0'], [0x43eb8, 0xe1a0b005, 'x := 0'], [0x43ec0, 0xe5943474, 'ldr image'], [0x43ec8, 0x0a00004f, 'free slot -> next'],
    [0x43ed4, 0xe35304ff, 'play == -1'], [0x43ed8, 0x0a00004b, '-> next'], [0x43ee8, 0xe3520005, 'cmp pos,#5'], [0x43eec, 0x908ff102, 'six position arms'], [0x43ef0, 0xea000009, 'other pos: keep x/y'],
    [0x43f2c, 0xe3530402, 'play == 2'], [0x43f30, 0x0a000046, '-> draw SP_getMaxFrame cell'], [0x43f7c, 0xe3a0c012, 'flags 0x12'], [0x43f94, 0xeb011bef, 'bl SP_drawSprite'], [0x43f98, 0xe5c404b4, 'store the drawn cell'],
    [0x43fa8, 0xe3570002, 'play 2: no advance'], [0x43fac, 0x0a000016, '-> next'], [0x43fb8, 0xe28aa001, 'cell + 1'], [0x43fc0, 0xe5c4a4b4, 'store'], [0x43fc4, 0x1a000010, 'play != 0 -> next'],
    [0x43ff0, 0xeb011a4e, 'bl SP_getMaxFrame'], [0x43ffc, 0xe15a0c00, 's8 cell vs s8 max'], [0x44000, 0xc3a01002, 'movgt r1,#2'], [0x44004, 0xc5c41471, 'play := 2'], [0x44008, 0xc5c37501, '[em+0x501] := 0'],
    [0x44010, 0xe3550002, 'two slots'], [0x44014, 0xe2844048, 'stride'], [0x44088, 0xeb011a28, 'play 2: SP_getMaxFrame'], [0x440d8, 0xeb011b9e, 'play 2: SP_drawSprite'], [0x440dc, 0xe5c404b4, 'play 2: store'],
    [0x440e4, 0xe3a09000, 'pos 0 y'], [0x440e8, 0xe1a0b009, 'pos 0 x'], [0x440fc, 0xe1d2b4bc, 'pos 1 x = W'], [0x44110, 0xe1d294be, 'pos 2 y = H'], [0x44120, 0xe1d294be, 'pos 3 y = H'], [0x44124, 0xe1d2b4bc, 'pos 3 x = W'],
    [0x44134, 0xe1d294ba, 'pos 4 y = CY'], [0x44138, 0xe1d2b4b8, 'pos 4 x = CX'], [0x43f18, 0xe1d2b4b8, 'pos 5 x = CX'],
    [0x3f644, 0xe1a0e8ce, 'DM_Initialize CY = H>>1'], [0x3f648, 0xe1a050cc, 'CX = W>>1'], [0x3f650, 0xe1c634be, 'H +0x4e'], [0x3f65c, 0xe1c6e4ba, 'CY +0x4a'], [0x3f660, 0xe1c6c4bc, 'W +0x4c'], [0x3f664, 0xe1c654b8, 'CX +0x48'],
    [0x8a940, 0xe7d30002, 'SP_getMaxFrame count byte'], [0x8a944, 0xe2400001, '- 1'], [0x8afc4, 0xe1590c40, 'SP_drawSprite cmp cell,max'], [0x8afcc, 0xc3a02001, 'overrun -> cell 0'],
    [0x44ed4, 0xebfffbed, 'drawScreenEffect bl drawEffSprite'], [0x44edc, 0xeafffdb1, 'then drawEvtEffSeeTime'], [0x4c034, 0xe5d63017, 'Render reads the skip byte'], [0x4c03c, 0x1a000081, 'no draw while skipping'],
    [0x4c0f0, 0xe5d33074, '[em+0x74]'], [0x4c0f8, 0x0a00008d, '== 0 -> @0x4c334'], [0x4c334, 0xebffd516, 'bl isTalkState'], [0x4c33c, 0x1affff6e, 'talk: skip A'], [0x4c340, 0xebffe2e2, 'A: drawScreenEffect before drawCloseUp'],
    [0x4c124, 0xe5d33074, '[em+0x74]'], [0x4c12c, 0x1a000056, '!= 0 -> B'], [0x4c130, 0xebffd597, 'bl isTalkState'], [0x4c138, 0x1a000053, 'talk -> B'], [0x4c28c, 0xebffe30f, 'B: drawScreenEffect after drawCloseUp'], [0x4c408, 0xebffe90f, 'bl drawCloseUp'],
    [0x49db4, 0xea00006d, 'tickMovie op14 class none'], [0x49db8, 0xea00006c, 'op15'], [0x49dbc, 0xea00006b, 'op16'], [0x49dc0, 0xea00006a, 'op17'],
    [0x499c0, 0xea00005e, 'movieSkip op14 -> 0'], [0x499c4, 0xea00005d, 'op15 -> 0'], [0x499c8, 0xea000081, 'op16 -> [0x501] test'], [0x499cc, 0xea000080, 'op17 -> [0x501] test'], [0x49bd8, 0xe5d30501, 'ldrb [em+0x501]'],
  ]) assert.equal(word(va), w >>> 0, `@0x${va.toString(16)}: ${why}`);
  assert.deepEqual([cstr(0x9fe50), cstr(0x9fe40), cstr(0x9fb68), cstr(0x9feb8)], ['i/MGR_EVT_', 's/SPR_EVT_', '%s%02d', '%s%02d_400']);
  return undefined;
});

test('[P3-C05] the drawEffSprite walk: one-shot end, loop, hidden, load cell reset, clamp, positions, x/y carry, third load', () => {
  const es = createRoP3EvtSpr();
  const max = { 's/SPR_EVT_01': 2, 's/SPR_EVT_05': 5 }; // anything else: unstaged (-1)
  const walk = () => rop3DrawEffSpriteFrame(es, { lcdW: 240, lcdH: 400, maxFrame: (name) => max[name] ?? -1 });
  assert.equal(rop3LoadEvtSpr(es, [1, 0, 0, 4]), 0);
  es.flag = 1; // op16 b2 == 0
  const cells = []; const plays = []; const flags = [];
  for (let k = 0; k < 5; k += 1) { cells.push(walk()[0].cell); plays.push(es.slots[0].play); flags.push(es.flag); }
  assert.deepEqual(cells, [0, 1, 2, 2, 2], 'play 0: +1 per frame, then SP_getMaxFrame\'s cell (@0x44050)');
  assert.deepEqual(plays, [0, 0, 2, 2, 2], 's8(cell+1) > max -> play 2 (@0x44004)');
  assert.deepEqual(flags, [1, 1, 0, 0, 0], '[em+0x501] := 0 on that frame (@0x44008)');
  assert.deepEqual(walk()[0], { slot: 0, id: 1, name: 's/SPR_EVT_01', container: 'i/MGR_EVT_01', motion: 0, cell: 2, x: 120, y: 200 });
  rop3ChangeMotEvtSpr(es, 1, 0, 1);
  const loop = []; for (let k = 0; k < 7; k += 1) loop.push(walk()[0].cell);
  assert.deepEqual(loop, [0, 1, 2, 0, 1, 2, 0], 'play 1 loops: the overrun cell draws/stores 0 (@0x8afc4)');
  rop3ChangeMotEvtSpr(es, 1, 0, 0xff);
  assert.deepEqual(walk(), [], 'play -1 is skipped (@0x43ed4)');
  assert.equal(rop3FreeAllEvtSpr(es), true);
  assert.deepEqual([es.count, es.slots[0].loaded, es.slots[0].id, es.slots[0].frame], [0, false, 1, 0], 'free keeps the bytes');
  assert.equal(rop3FreeAllEvtSpr(es), false, 'count 0: nothing (@0x4a8c8)');
  es.slots[0].frame = 3; rop3LoadEvtSpr(es, [5, 0, 0, 4]);
  assert.equal(es.slots[0].frame, 0, 'SP_loadSprite zeroes slot+0x44 (@0x8ba48/@0x8ba4c)');
  assert.equal(walk()[0].cell, 0, 'a reused slot restarts at cell 0 on load');
  assert.equal(es.slots[0].frame, 1, 'then advances to 1 after the first draw');
  es.slots[0].frame = 200; assert.equal(walk()[0].cell, 0, 's8 -56 is out of range: cell 0');
  rop3FreeAllEvtSpr(es); rop3LoadEvtSpr(es, [7, 0, 0, 4]); es.flag = 1;
  assert.deepEqual([walk()[0].cell, es.slots[0].play, es.flag], [0, 2, 0], 'an unstaged record (max -1) ends on its first frame');
  const pos = [];
  for (let p = 0; p < 6; p += 1) { rop3FreeAllEvtSpr(es); rop3LoadEvtSpr(es, [1, 0, 1, p]); const d = walk()[0]; pos.push([d.x, d.y]); }
  assert.deepEqual(pos, [[0, 0], [240, 0], [0, 400], [240, 400], [120, 200], [120, 0]], '@0x440e4/@0x440f0/@0x44104/@0x44118/@0x4412c/@0x43f0c');
  rop3FreeAllEvtSpr(es); rop3LoadEvtSpr(es, [1, 0, 1, 4]); rop3LoadEvtSpr(es, [5, 0, 1, 6]);
  assert.deepEqual(walk().map((d) => [d.slot, d.x, d.y]), [[0, 120, 200], [1, 120, 200]], 'pos 6 keeps slot 0\'s x/y (@0x43ef0)');
  es.slots[0].loaded = false; es.slots[1].pos = 0xff;
  assert.deepEqual(walk().map((d) => [d.slot, d.x, d.y]), [[1, 0, 0]], 'a free slot 0 leaves the initial 0/0');
  assert.equal(rop3LoadEvtSpr(es, [9, 0, 0, 4]), -1, 'a third load is refused (@0x4aa44)');
  assert.equal(es.count, 2);
});

test('[P3-C05] loadEvtSpr names: i/MGR_EVT_%02d, s/SPR_EVT_%02d, _400 for id 9 on a >= 400 px LCD', () => {
  assert.deepEqual(rop3EvtSprNames(9, 400), { container: 'i/MGR_EVT_09', sprite: 's/SPR_EVT_09_400' });
  assert.deepEqual(rop3EvtSprNames(9, 320), { container: 'i/MGR_EVT_09', sprite: 's/SPR_EVT_09' });
  assert.deepEqual(rop3EvtSprNames(23, 400), { container: 'i/MGR_EVT_23', sprite: 's/SPR_EVT_23' });
  assert.deepEqual(rop3EvtSprNames(0xff, 400), { container: 'i/MGR_EVT_-1', sprite: 's/SPR_EVT_-1' });
});

test('[P3-C07] native words: drawEvtEffSeeTime geometry, the eight GM_DrawEffectClip draws, the warp fill', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  for (const [va, w, why] of [
    [0x44edc, 0xeafffdb1, 'drawScreenEffect: b drawEvtEffSeeTime'], [0x445dc, 0xe5d325d4, 'ldrb state'], [0x445e8, 0xe3710001, 'cmn #1'],
    [0x445ec, 0x0a000194, 'state -1 draws nothing'], [0x445f8, 0xe193e0b0, 'ldrh image w'], [0x44ec4, 0xba2e8ba3, '/11 magic'],
    [0x4460c, 0xe1a0e1ae, 'lsr #3'], [0x44610, 0xe19360b1, 'ldrh image h'], [0x44618, 0xca00018b, 'state > 9 -> CY - h/2'],
    [0x44c58, 0xe04558c6, 'y = CY - (h >> 1)'], [0x44624, 0xe1d354ba, 'ldrh CY'], [0x44628, 0xe2855045, 'CY + 0x45'],
    [0x44638, 0xe353000c, 'cmp state,#12'], [0x4463c, 0x908ff103, 'addls pc'], [0x446d4, 0xe2488026, 'x0 = CX - 38'],
    [0x446f0, 0xe3530009, 'hour > 9'], [0x44730, 0xd3a02000, 'else tens 0'], [0x447f0, 0xe2811004, 'dW + 4'],
    [0x44e20, 0xe3a03001, 'state 0: S ones 1'], [0x44e14, 0xe3a03002, 'state 1: 2'], [0x44dec, 0xe3a03003, 'state 2: 3'],
    [0x44e0c, 0xe2855001, 'state 1 y+1'], [0x44de4, 0xe2855002, 'state 2 y+2'], [0x44dcc, 0xe0855c42, 'state 10 y += sec'], [0x446a0, 0xe0825005, 'state 12 y += sec'],
    [0x44d20, 0xe88d5000, 'fill colour 0'], [0x44d24, 0xebffe562, 'bl DM_FillRectRGB (whole LCD)'],
    [0x44768, 0xe3a06064, 'scale 100'], [0x44774, 0xe3a0b010, 'flags 0x10'], [0x44778, 0xe3a0e0ff, 'alpha 0xff'], [0x4478c, 0xe3a0c005, 'mode 5'], [0x447a8, 0xe3a0e009, 'anchor 9'],
    [0x447b4, 0xeb005d69, 'H tens'], [0x44878, 0xeb005d38, 'H ones'], [0x4490c, 0xeb005d13, 'colon'], [0x449b0, 0xeb005cea, 'M tens'],
    [0x44a60, 0xeb005cbe, 'M ones'], [0x44aec, 0xeb005c9b, 'colon'], [0x44b78, 0xeb005c78, 'S tens'], [0x44c00, 0xeb005c56, 'S ones'],
    [0x5bddc, 0xe3570000, 'GM blend 0'], [0x5bde0, 0x035200ff, 'alpha 0xff'], [0x5be3c, 0xeafffc62, '-> GM_DrawImageRotateClip plain'],
    [0x42b2c, 0xea0066ee, 'setEvtEffSeeTime b GM_LoadImage'], [0x42ad4, 0xea006704, 'setEvtEffWrapTime b GM_LoadImage'],
  ]) assert.equal(word(va), w >>> 0, `@0x${va.toString(16)}: ${why}`);
});

test('[P3-C07] seeTimeFrame records the bytes drawEvtEffSeeTime reads: op29 face 0/1/2, op35 warp 10 (sec 3..0) / 11 / 12 (sec 0..3)', () => {
  const runs = (hex) => {
    const g = session({ funcs: [hex] });
    g.enterMap(0);
    const seq = [];
    for (let i = 0; i < 400 && !idle(g); i += 1) {
      g.tick();
      const f = g.seeTimeFrame;
      if (f) seq.push(f.state === 11 ? '11' : `${f.state}:${f.hour}:${f.min}:${f.sec}`);
    }
    const out = [];
    for (const s of seq) { if (out.length && out.at(-1)[0] === s) out.at(-1)[1] += 1; else out.push([s, 1]); }
    return out;
  };
  const face = runs('1d0118000d281d001800'); // op29[1,24,0] op13[40] op29[0,24,0]
  assert.deepEqual(face.slice(0, 2), [['0:24:0:0', 13], ['1:24:0:0', 13]], 'states 0/1: 13 frames each (@0x44c30)');
  assert.equal(face[2][0], '2:24:0:0');
  assert.ok(face[2][1] >= 14, 'state 2 holds until op29(0)');
  assert.deepEqual(runs('231800091e5c07'), [ // op35[24,0,9,30] op92[7]
    ['10:24:0:3', 12], ['10:24:0:2', 12], ['10:24:0:1', 12], ['10:24:0:0', 13], ['11', 41],
    ['12:9:30:0', 12], ['12:9:30:1', 12], ['12:9:30:2', 12], ['12:9:30:3', 13],
  ], 'the 139-frame warp (Unicorn: identical cell sequence)');
});

test('[P3-C08] ops 20/21 own the [em+0x452] latch; tick() redraws only on live-map event frames (H-2)', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(tableTarget(20), 0x4b248); assert.equal(tableTarget(21), 0x4b238);
  assert.equal(word(0x4b24c), 0xe3a05001, 'op20 returns 1 (never yields)');
  assert.equal(word(0x4b25c), 0xe5c45452); assert.equal(word(0x4b26c), 0xe3520411); assert.equal(word(0x4b270), 0xca000074);
  assert.equal(word(0x4b280), 0xe18410b2); assert.equal(word(0x4b284), 0xe5c43456);
  assert.equal(word(0x4b454), 0xe3520064); assert.equal(word(0x4b458), 0xa3a02064); assert.equal(word(0x4b45c), 0xe18420b3); assert.equal(word(0x4b464), 0xe5c43456);
  assert.equal(word(0x4b240), 0xe5c32452); assert.equal(word(0x4b244), B(0x4b244, EPILOGUE));
  assert.equal(word(0x4c4f8), 0xebff52c4, 'EventMgr_initGlobal memset: the only other writer');
  const fx = (g) => (g.world3EffFrame ? g.world3EffFrame.map((o) => (o.op === 'effMapImg' ? `img/${o.blend}/${o.alpha}` : o.op)) : null);
  const g = session({ funcs: ['14110d0215'] }); // 20(17) 13(2) 21
  g.enterMap(0);
  assert.deepEqual(g.snapshot().effDraw, { on: 1, effect: 17, alpha: 255 });
  g.tick(); assert.deepEqual(fx(g), ['img/17/255'], 'the delay frame redraws');
  g.tick(); assert.deepEqual([g.snapshot().effDraw.on, fx(g), g.wait], [0, null, 'yield'], 'op21 clears before Render reads the byte');
  g.tick(); assert.equal(fx(g), null);
  const h = session({ funcs: ['4c0114110d01154c00'] }); // 76(1) 20(17) 13(1) 21 76(0)
  h.enterMap(0);
  h.tick(); assert.deepEqual([h.offscreenMode, h.snapshot().effDraw.on, fx(h)], [2, 1, null], 'drawOffScreen replaces the live map: no redraw (H-2)');
  for (const [b0, exp] of [[50, { on: 1, effect: 0, alpha: 50 }], [0x7f, { on: 1, effect: 0, alpha: 100 }], [0x12, { on: 1, effect: 0, alpha: 18 }], [0x80, { on: 1, effect: -128, alpha: 255 }], [0, { on: 1, effect: 0, alpha: 255 }]]) {
    const k = session({ funcs: ['0d01'] }); // the entry function is a 1-frame delay: it never touches the latch
    k.enterMap(0);
    assert.equal(k.execute({ id: 0, pc: 0 }, { opcode: 20, operands: [b0], offset: 0 }), 1);
    assert.deepEqual(k.snapshot().effDraw, exp, `op20(${b0})`);
    k.execute({ id: 0, pc: 0 }, { opcode: 21, operands: [], offset: 0 });
    assert.deepEqual(k.snapshot().effDraw, { ...exp, on: 0 }, 'op21 keeps +0x454/+0x456');
    k.execute({ id: 0, pc: 0 }, { opcode: 20, operands: [b0], offset: 0 });
    k.enterMap(0); k.resetRoP3Run(); k.endEventToIdle();
    assert.deepEqual(k.snapshot().effDraw, exp, 'no map load, run reset or event end clears the latch (process RAM)');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-room-paint-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-room-paint-faithful", async () => {
/** GAME-PACK 3 (RoP3) ROOM PAINT FIDELITY AUDIT & TEST SUITE
 *
 * Ground truth from libroomofprey3.arm32 (guest3.arm32) under .analysis/rop3/native/.
 * READ-ONLY audit: no git commit, no src/ edits this round.
 * Never open/view images.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-room-paint-faithful', 'census.json'), 'utf8'));
const MAPS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
const SPRITES_JSON = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'public', 'assets3', 'sprites.json'), 'utf8'));
const GUEST_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');

const guestBytes = fs.existsSync(GUEST_PATH) ? fs.readFileSync(GUEST_PATH) : null;
const u32 = (buf, off) => buf.readUInt32LE(off);

// Map of definition name -> Uint8Array wire bytes from served pack
const defsMap = new Map();
for (const s of SPRITES_JSON.sprites || []) {
  if (s.kind === 'definition' && typeof s.payloadHex === 'string') {
    defsMap.set(s.name, Buffer.from(s.payloadHex, 'hex'));
  }
}

function parsedRecord(name) {
  const bytes = defsMap.get(name);
  if (!bytes) throw new Error(`missing definition bytes for ${name}`);
  return parseSpriteRecord3(bytes, name);
}

/* =========================================================================
 * 1. Native Ground Truth Pins (libroomofprey3.arm32 / guest3.arm32)
 * ========================================================================= */

test('rop3 room paint: native draw family addresses pinned in guest3.arm32', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');

  // Ground truth addresses in guest3.arm32 (.symtab / disasm verified):
  const ADDRESSES = {
    SP_drawSprite: 0x08af58,
    SP_drawSpriteEff: 0x08a99c,
    SP_drawSpriteEffSimple: 0x08aef8,
    DM_DrawImage: 0x039a78,
    DM_DrawImageMirror: 0x039bc4,
    DM_DrawEffect: 0x03da44,
    DM_DrawEffectClip: 0x03dafc,
    GM_DrawEffect: 0x05bfd0,
    GM_DrawEffectClip: 0x05bd60,
    GM_CalcAnchor: 0x05ad74,
    GM_CalcAnchorR: 0x05add8,
    GM_DrawImageRotateClip: 0x05afcc,
    GM_DrawImageBlendingRotateClip: 0x05b27c,
    GM_DrawImageRotateExClip: 0x05b560,
    GM_DrawGrayRotateExClip: 0x05bb40,
    GM_DrawGammaRotateExClip: 0x05b85c,
    GM_DrawImageMirrorClip565: 0x062498,
    GM_DrawImageMirrorClip565R: 0x05fdc8,
    GM_DrawImageBlendingClip565: 0x0607b0,
    GM_DrawImageBlendingClip565R: 0x05e088,
    GM_DrawImageStretchClip565: 0x05db68,
    GM_DrawImageStretchClip565R: 0x05d640,
    GM_DrawGrayStretchClip565: 0x05caf8,
    GM_DrawGrayStretchClip565R: 0x05c784,
    GM_Initialize: 0x05a7d4,
    DM_SetBlendingTable565: 0x03b6c4,
    DM_ProcPixelBlending: 0x0386e4,
    Objects_drawObject: 0x083abc,
    Map_drawMap: 0x0751f4,
  };

  // Verify function entry instructions for key roots
  // SP_drawSprite @ 0x8af58: push {r4, r5, r6, r7, r8, sb, sl, fp, lr} (0xe92d4ff0)
  assert.equal(u32(guestBytes, ADDRESSES.SP_drawSprite), 0xe92d4ff0, 'SP_drawSprite entry');
  // SP_drawSpriteEff @ 0x8a99c: push {r4, r5, r6, r7, r8, sb, sl, fp, lr} (0xe92d4ff0)
  assert.equal(u32(guestBytes, ADDRESSES.SP_drawSpriteEff), 0xe92d4ff0, 'SP_drawSpriteEff entry');
  // DM_DrawEffect @ 0x3da44: sub sp, sp, #8 (0xe24dd008)
  assert.equal(u32(guestBytes, ADDRESSES.DM_DrawEffect), 0xe24dd008, 'DM_DrawEffect entry');
  // GM_DrawEffectClip @ 0x5bd60: push {r4, r5, r6, r7, r8, sb, sl, fp} (0xe92d0ff0)
  assert.equal(u32(guestBytes, ADDRESSES.GM_DrawEffectClip), 0xe92d0ff0, 'GM_DrawEffectClip entry');
  // GM_CalcAnchor @ 0x5ad74: str r4, [sp, #-4]! (0xe52d4004)
  assert.equal(u32(guestBytes, ADDRESSES.GM_CalcAnchor), 0xe52d4004, 'GM_CalcAnchor entry');
  // GM_CalcAnchorR @ 0x5add8: push {r4, r5} (0xe92d0030)
  assert.equal(u32(guestBytes, ADDRESSES.GM_CalcAnchorR), 0xe92d0030, 'GM_CalcAnchorR entry');
  // Objects_drawObject @ 0x83abc: push {r4, r5, r6, r7, r8, sb, sl, fp, lr} (0xe92d4ff0)
  assert.equal(u32(guestBytes, ADDRESSES.Objects_drawObject), 0xe92d4ff0, 'Objects_drawObject entry');
  // Map_drawMap @ 0x751f4: push {r4, r5, r6, r7, r8, sb, sl, fp, lr} (0xe92d4ff0)
  assert.equal(u32(guestBytes, ADDRESSES.Map_drawMap), 0xe92d4ff0, 'Map_drawMap entry');
});

test('rop3 room paint: anchor word 0x12, GM_CalcAnchorR no-op and GM_CalcAnchor centering', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');

  // SP_drawSprite passes anchor 0x12 for narrow parts @ 0x8b294: mov r0, #0x12 (0xe3a00012)
  assert.equal(u32(guestBytes, 0x8b294), 0xe3a00012, 'SP_drawSprite narrow anchor 0x12');
  // SP_drawSprite passes anchor 0x12 for narrow mirrors @ 0x8b210: mov r1, #0x12 (0xe3a01012)
  assert.equal(u32(guestBytes, 0x8b210), 0xe3a01012, 'SP_drawSprite mirror anchor 0x12');
  // SP_drawSprite passes anchor 0x12 for wide parts @ 0x8b108: mov r0, #0x12 (0xe3a00012)
  assert.equal(u32(guestBytes, 0x8b108), 0xe3a00012, 'SP_drawSprite wide anchor 0x12');

  // GM_CalcAnchorR @ 0x5add8 tests only bits 8, 0x20, 1, 4 across all angles:
  // tst r4, #8 (0xe3140008), tst r4, #0x20 (0xe3140020), tst r4, #1 (0xe3140001), tst r4, #4 (0xe3140004)
  // Word 0x12 = bits 0x10 and 0x02. None match! -> NO-OP -> TOP-LEFT for 100% wide parts.
  const anchorRBytes = guestBytes.subarray(0x5add8, 0x5af28);
  assert.ok(anchorRBytes.includes(Buffer.from([0x08, 0x00, 0x14, 0xe3])), 'tst r4, #8 present in GM_CalcAnchorR');
  assert.ok(anchorRBytes.includes(Buffer.from([0x20, 0x00, 0x14, 0xe3])), 'tst r4, #0x20 present in GM_CalcAnchorR');
  assert.ok(anchorRBytes.includes(Buffer.from([0x01, 0x00, 0x14, 0xe3])), 'tst r4, #1 present in GM_CalcAnchorR');
  assert.ok(anchorRBytes.includes(Buffer.from([0x04, 0x00, 0x14, 0xe3])), 'tst r4, #4 present in GM_CalcAnchorR');

  // GM_CalcAnchor @ 0x5ad74 tests bits 0x10 and 2:
  // 0x5ad7c: tst ip, #0x10 (0xe31c0010) -> x -= w >> 1
  // 0x5ad88: tst ip, #2 (0xe31c0002) -> y -= h >> 1
  assert.equal(u32(guestBytes, 0x5ad7c), 0xe31c0010, 'GM_CalcAnchor tst ip, #0x10');
  assert.equal(u32(guestBytes, 0x5ad88), 0xe31c0002, 'GM_CalcAnchor tst ip, #2');
});

test('rop3 room paint: 18 identity blend modes and mirror fold table pinned in guest3', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');

  // 18 identity blend modes at 0x9fbec
  const modes = Array.from(guestBytes.subarray(0x9fbec, 0x9fbec + 18));
  assert.deepEqual(modes, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    '18 identity blend modes in guest3.arm32 @ 0x9fbec');

  // Mirror fold table at 0xa000c: [16, 8, 4, 12]
  const foldTable = Array.from(guestBytes.subarray(0xa000c, 0xa000c + 4));
  assert.deepEqual(foldTable, [0x10, 0x08, 0x04, 0x0c],
    'mirror fold table in guest3.arm32 @ 0xa000c');
});

test('rop3 room paint: loader hold=1 and overlay half-rate gate pinned in guest3', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');

  // Objects_loadObject writes hold=1:
  // Overlays loop @ 0x84598-0x845a0: mov ip, #1 (0xe3a0c001), strb ip, [r2, #1] (0xe5c2c001)
  assert.equal(u32(guestBytes, 0x84598), 0xe3a0c001, 'Objects_loadObject overlay hold=1 mov');
  assert.equal(u32(guestBytes, 0x845a0), 0xe5c2c001, 'Objects_loadObject overlay hold=1 strb');
  // Sprites loop @ 0x84978: strb r7, [r2, #1] (0xe5c27001 where r7=1)
  assert.equal(u32(guestBytes, 0x84978), 0xe5c27001, 'Objects_loadObject sprite hold=1 strb');

  // Objects_drawObject kind-1 overlay gate @ 0x83c1c-0x83c28:
  // bl MainFrame_Get @ 0x84df8, ldr r3, [r0, #0x28], tst r3, #1 (counter & 1)
  assert.equal(u32(guestBytes, 0x83c24), 0xe3130001, 'Objects_drawObject tst r3, #1 (counter & 1 gate)');
});

/* =========================================================================
 * 2. Census Count Pins (All 448 Definitions & 50 Rooms)
 * ========================================================================= */

test('rop3 room paint census: exact definition and part counts pinned against fixture', () => {
  assert.equal(CENSUS.totalDefinitions, 448);
  assert.equal(CENSUS.totalParts, 79610);
  assert.equal(CENSUS.wideDefinitions, 168);
  assert.equal(CENSUS.wideParts, 16887);
  assert.equal(CENSUS.narrowMirrorDefinitions, 34);
  assert.equal(CENSUS.narrowMirrorParts, 25127);
  assert.equal(CENSUS.wideFlipDefinitions, 31);
  assert.equal(CENSUS.wideFlipParts, 3178);
  assert.equal(CENSUS.wideAngleDefinitions, 11);
  assert.equal(CENSUS.wideAngleParts, 201);
  assert.equal(CENSUS.non255AlphaDefinitions, 122);
  assert.equal(CENSUS.non255AlphaParts, 13047);
  assert.equal(CENSUS.nonzeroBlendDefinitions, 144);
  assert.equal(CENSUS.nonzeroBlendParts, 6090);
  assert.equal(CENSUS.blend16Parts, 0);

  // Families
  assert.equal(CENSUS.families.sao.wideDefs, 26);
  assert.equal(CENSUS.families.sao.wideParts, 1313);
  assert.equal(CENSUS.families.sao.nonzeroBlendDefs, 21);
  assert.equal(CENSUS.families.sao.non255AlphaDefs, 22);

  assert.equal(CENSUS.families.sno.wideDefs, 67);
  assert.equal(CENSUS.families.sno.wideParts, 1385);
  assert.equal(CENSUS.families.sno.narrowMirrorDefs, 20);

  assert.equal(CENSUS.families.s.wideDefs, 67);
  assert.equal(CENSUS.families.s.wideParts, 14099);
  assert.equal(CENSUS.families.s.narrowMirrorParts, 25098);

  // 50 rooms reachability
  assert.equal(CENSUS.rooms.withWide.length, 36, '36/50 rooms carry wide parts');
  assert.equal(CENSUS.rooms.withMirror.length, 19, '19/50 rooms carry mirrors');
  assert.equal(CENSUS.rooms.withAlpha.length, 30, '30/50 rooms carry non-255 alpha');
  assert.equal(CENSUS.rooms.withBlend.length, 31, '31/50 rooms carry non-zero blend');
});

/* =========================================================================
 * 3. Defect Audits (Green With "fix means" Lines)
 * ========================================================================= */

test('defect 1 FIXED: drawSpriteCell3 places 100/100 non-grey wide parts CENTRED (guest3.arm32 leaf anchor 0x12 -> GM_CalcAnchor @0x5ad74)', () => {
  // sao/SPR_AO_00 (Room 0 overlay) cell 0 part 0: 100/100 scale, angle 0, blend 7, alpha 255.
  // guest3.arm32 verification: GM_DrawImageBlendingRotateClip @0x5b27c passes hardcoded anchor 0x12
  // (@0x5b3a4) to GM_DrawImageBlendingClip565 @0x607b0, which invokes GM_CalcAnchor @0x5ad74
  // (@0x60860), centring at (partX - w>>1, partY - h>>1) = (175, 125).
  const rec = parsedRecord('sao/SPR_AO_00');
  const images = [{ children: [{ width: 40, height: 40 }] }];
  const frame = drawSpriteCell3(rec, images, { action: 0, dir: 0, cell: 0, x: 202, y: 185 });
  const p0 = frame.parts[0];

  assert.equal(p0.op, 'drawEffect');
  assert.equal(p0.x, 202 - 7); // 195 (partX)
  assert.equal(p0.y, 185 - 40); // 145 (partY)

  assert.equal(p0.left, 175, 'FIXED: 100/100 non-grey wide part is centred');
  assert.equal(p0.top, 125, 'FIXED: 100/100 non-grey wide part is centred');
  assert.equal(p0.left, p0.x - (p0.boxW >> 1), 'left = partX - w>>1 (centred)');
  assert.equal(p0.top, p0.y - (p0.boxH >> 1), 'top = partY - h>>1 (centred)');
  assert.equal(p0.scale, 7, 'p8>>2 = 7 the blend slot');
});

test('defect 2 FIXED: drawSpriteCell3 wide part alpha is the p7 byte (never hardcoded 255)', () => {
  // sao/SPR_AO_01 has non-255 alpha parts (p7 < 255). FIXED: alpha255 = p7.
  const rec = parsedRecord('sao/SPR_AO_01');

  // Find a cell with p7 < 255
  let foundAlpha = null;
  for (const act of rec.actions) {
    for (const dr of act.dirs) {
      for (const c of dr.cells) {
        for (const p of c.parts) {
          if (p.wide && p.p7 < 255) {
            foundAlpha = { cell: c.index, p7: p.p7 };
            break;
          }
        }
        if (foundAlpha) break;
      }
      if (foundAlpha) break;
    }
    if (foundAlpha) break;
  }
  assert.ok(foundAlpha, 'sao/SPR_AO_01 carries p7 < 255');

  const images = [{ children: [{ width: 20, height: 20 }] }];
  const frame = drawSpriteCell3(rec, images, { action: 0, dir: 0, cell: foundAlpha.cell });
  const widePart = frame.parts.find((p) => p.op === 'drawEffect');
  assert.ok(widePart);

  assert.equal(widePart.alpha255, foundAlpha.p7, 'FIXED: alpha255 = p7 verbatim (@0x8b0b0/0x8b104)');
  assert.equal(widePart.alpha255, widePart.effectParams.arg7, 'alpha255 mirrors effectParams.arg7');
  assert.notEqual(widePart.alpha255, 255, 'p7 < 255 is not coerced opaque');
  // move back means: alpha255 === 255 unconditionally (13,047 corpus wide
  // parts render as harsh opaque blocks instead of their native alpha).
});

test('defect 3 FIXED: drawSpriteCell3 carries angle, transposed, boxW, boxH on wide parts', () => {
  // Wide parts with rotation (angle 90/180/270) need a transposed footprint and
  // the 180/270 mirror fold. FIXED: all geometry fields are emitted.
  const rec = parsedRecord('s/SPR_TITLE');
  const images = [{ children: Array(20).fill({ width: 30, height: 40 }) }];
  const frame = drawSpriteCell3(rec, images, { action: 0, dir: 0, cell: 0 });
  const widePart = frame.parts.find((p) => p.op === 'drawEffect');
  assert.ok(widePart);

  assert.equal(widePart.angle, widePart.effectParams.arg6, 'angle = p6<<1 (@0x8b0d4)');
  assert.equal(widePart.transposed, widePart.angle === 90 || widePart.angle === 270,
    'transposed iff 90/270');
  assert.equal(widePart.boxW, 30, 'post-transpose footprint width (100/100 = source)');
  assert.equal(widePart.boxH, 40, 'post-transpose footprint height');
  assert.equal(widePart.mode, EFFECT_MODE[widePart.effectParams.p8 & 3], 'mode = p8&3');
  assert.equal(widePart.scale, widePart.effectParams.p8 >> 2, 'scale = p8>>2 blend slot');
  // move back means: angle/transposed/boxW/boxH are undefined (rotated and
  // 180/270-mirrored wide parts paint upside-down/backwards untransposed).
});

test('defect 4 FIXED: planRoomSprites3 emits Y-sorted sprites before Y-sorted overlays', () => {
  // Room 0: 4 sprites (sno/SPR_NO_00..03), 1 top overlay (sao/SPR_AO_00).
  // Native order (Map_drawMap @0x75340 before @0x75604): def list (sprites,
  // s16-Y sorted) BEFORE top list (overlays, s16-Y sorted).
  const r0 = MAPS.maps.find((m) => m.id === 0);
  assert.ok(r0, 'Room 0 exists in maps.json');

  const deps = {
    parseDefinition: (name) => defsMap.get(name) || null,
    containerChildren: () => [{ width: 20, height: 20 }],
  };

  const roomPlans = planRoomSprites3(r0, deps);

  assert.equal(roomPlans.length, 5);
  const spritePlans = roomPlans.filter((p) => p.key.startsWith('sp:'));
  const overlayPlans = roomPlans.filter((p) => p.key.startsWith('ov:'));
  assert.equal(spritePlans.length, 4);
  assert.equal(overlayPlans.length, 1);
  assert.deepEqual(roomPlans.map((p) => (p.key.startsWith('sp:') ? 'sp' : 'ov')),
    ['sp', 'sp', 'sp', 'sp', 'ov'], 'FIXED: all sprites before all overlays');
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const spriteY = spritePlans.map((p) => s16(r0.sprites[Number(p.key.split(':')[1])].y));
  const sorted = (a) => a.every((v, i) => i === 0 || a[i - 1] <= v);
  assert.ok(sorted(spriteY), `FIXED: sprites Y-ascending (${spriteY.join(',')})`);
  // move back means: roomPlans[0].key starts 'ov:' (overlays first, unsorted) —
  // overlays render BEHIND sprites instead of in front.
});

test('defect 5 FIXED: planRoomSprites3 seeds placed objects with the loader hold=1 (looping)', () => {
  // Native Objects_loadObject writes hold=1 for every placed object
  // (@0x84598-0x845a0 overlays, @0x84950-0x84978 sprites). FIXED: the planner
  // seeds createLoadedMotionState3().
  assert.equal(createMotionState3().hold, 0, 'scripted reset value stays hold 0 (play-once)');
  assert.equal(createLoadedMotionState3().hold, 1, 'loader default hold = 1 (endless loop)');
  const r0 = MAPS.maps.find((m) => m.id === 0);
  const states = new Map();
  const plans = planRoomSprites3(r0, {
    parseDefinition: (name) => defsMap.get(name) || null,
    containerChildren: () => [{ width: 20, height: 20 }],
    motionStates: states,
  });
  assert.ok(plans.length > 0);
  assert.ok([...states.values()].every((st) => st.hold === 1),
    'FIXED: every seeded placement has hold=1');
  // move back means: createMotionState3() seeds hold 0 -> animations play once
  // and permanently freeze on the last cell.
});

test('defect 6 FIXED: planRoomSprites3 wires the kind-1 overlay half-rate gate to frameCount', () => {
  // Native Objects_drawObject @0x83c1c-0x83c28 gates the kind-1 overlay
  // advance on `MainFrame_Get()->counter & 1` (advance when bit0 clear).
  // FIXED: planRoomSprites3 takes frameCount and derives
  // gateOpen = (frameCount & 1) === 0.
  const wire = Uint8Array.from([
    0x00, 0x01, 0x01, 0x03, // flags/table, 1 action, 1 dir, 3 cells
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 0: one narrow part
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 1
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 2
  ]);
  const room = {
    imageResources: [0, 1],
    sprites: [],
    objects: { default: [], top: [{ offset: 0, resourceIndex: 1, x: 0, y: 0 }], bottom: [] },
  };
  const deps = (frameCount, motionStates) => ({
    parseDefinition: (name) => (name === 'sao/SPR_AO_00' ? wire : null),
    containerChildren: (name) => (name === 'iao/MGR_AO_00' ? [{ width: 10, height: 10 }] : []),
    motionStates, advance: true, frameCount,
  });
  const states = new Map();
  const cellAt = (frameCount) => planRoomSprites3(room, deps(frameCount, states))[0]?.drawnCell;
  assert.equal(cellAt(0), 0, 'even frame: gate open -> draws cell 0 then advances');
  assert.equal(cellAt(1), 1, 'odd frame: gate closed -> draws cell 1, no advance');
  assert.equal(cellAt(2), 1, 'even frame: still cell 1 (the odd frame did not advance)');
  assert.equal(cellAt(3), 2, 'even-frame advance landed on cell 2 for the next odd frame');
  // move back means: gateOpen defaults true always -> the sequence would be
  // 0,1,2,3 (overlays animate at 2x native speed).
});

test('defect 7 FIXED: planRoomSprites3 carries every wide-part field into plan.parts', () => {
  const r0 = MAPS.maps.find((m) => m.id === 0);
  const deps = {
    parseDefinition: (name) => defsMap.get(name) || null,
    containerChildren: () => [{ width: 40, height: 40 }],
  };
  const plans = planRoomSprites3(r0, deps);
  const overlayPlan = plans.find((p) => p.definition === 'sao/SPR_AO_00');
  assert.ok(overlayPlan);

  const part = overlayPlan.parts[0];
  assert.equal(part.op, 'drawEffect');
  assert.equal(part.scale, 7, 'FIXED: scale (blend slot p8>>2) carried');
  assert.equal(part.alpha255, 255, 'FIXED: alpha255 (p7) carried');
  assert.ok(part.effectParams, 'FIXED: effectParams carried');
  assert.equal(part.angle, 0, 'FIXED: angle carried');
  assert.equal(part.transposed, false, 'FIXED: transposed carried');
  assert.equal(part.boxW, 40, 'FIXED: boxW carried');
  assert.equal(part.boxH, 40, 'FIXED: boxH carried');
  assert.equal(part.left, 175, 'FIXED: native centred box carried (not stripped to x/y)');
  assert.equal(part.top, 125, 'FIXED: native centred box carried');
  // move back means: scale/alpha255/effectParams/angle/boxW/boxH are undefined,
  // so no downstream painter could rasterize a wide part natively.
});

test('defect 8 FIXED: boot.js renderRoom plans and paints sprites/overlays with DRAWN counts', () => {
  // Source inspection (the pixel proof lives in
  // tests/rop3-room-paint-built.test.js, which bootstraps the real renderRoom):
  // renderRoom now calls planRoomSprites3, blits wide parts through the shared
  // 565 rasterizer, mirrors narrow parts, and returns spritesDrawn/partsDrawn.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');
  assert.match(src, /planRoomSprites3\(/, 'FIXED: renderRoom plans room sprites');
  assert.match(src, /blitRop3SpritePart\(ctx, part, surface, \{ paintWidePartOp, tag: 'room' \}\)/,
    'FIXED: wide parts blit through blitRop3SpritePart with the shared rasterizer and the room tag');
  const drawSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'presentation', 'render', 'rop3-draw.js'), 'utf8');
  const blitStart = drawSrc.indexOf('export function blitRop3SpritePart');
  assert.ok(blitStart >= 0, 'FIXED: blitRop3SpritePart is defined in rop3-draw.js');
  const blitEnd = drawSrc.indexOf('\n}\n', blitStart);
  assert.ok(blitEnd > blitStart, 'FIXED: blitRop3SpritePart body is bounded in rop3-draw.js');
  const blitBody = drawSrc.slice(blitStart, blitEnd);
  assert.match(blitBody, /leaf565: part\.leaf565 \?\? ROP3_LEAF565/,
    'FIXED: blitRop3SpritePart injects pack 3\'s blending leaf (GM_RevisionAlpha565) when the part has none');
  // [P3-S21-08] the advance is gated by animateNow (the advanceToken replay
  // rule); a direct oracle call without a token still advances.
  assert.match(src, /if \(animateNow\) roomTick \+= 1/, 'FIXED: renderRoom animates on an explicit tick');
  assert.match(src, /spritesDrawn/, 'FIXED: renderRoom publishes the drawn sprite count');
  assert.match(src, /partsDrawn/, 'FIXED: renderRoom publishes the drawn part count');
  assert.match(blitBody, /drawImageMirror/, 'FIXED: narrow mirror parts blit mirrored (mode 4 = V)');
  // move back means: renderRoom returns only background + raw placement counts
  // and paints ZERO sprites (empty rooms).
});

test('defect 9 FIXED: the room host publishes DRAWN counts so phone cases stop reading metadata', () => {
  // The headless cases rop3-first-room-sprites / rop3-boot-first-room read the
  // canvas dataset. boot.renderRoom now returns real painted counts, and the
  // app.js publish DIFF (recorded in .analysis/rop3/room-paint-build.md) routes
  // them to d.rop3Sprites / d.rop3Parts; the headless DIFF asserts them.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');
  assert.match(src, /spritesDrawn,\n\s*partsDrawn,/,
    'FIXED: renderRoom returns the DRAWN counts (not metadata)');
  const buildDoc = fs.readFileSync(
    path.join(ROOT, '.analysis', 'rop3', 'room-paint-build.md'), 'utf8');
  assert.match(buildDoc, /d\.rop3Sprites = String\(room\.spritesDrawn/,
    'DIFF recorded: app.js publishes the drawn sprite count');
  assert.match(buildDoc, /d\.rop3Parts = String\(room\.partsDrawn/,
    'DIFF recorded: app.js publishes the drawn part count');
  assert.match(buildDoc, /headless DIFF/, 'headless DIFF recorded in the build analysis');
  // move back means: the host publishes raw placement metadata while the canvas
  // has zero sprites (the fake-pass mechanism).
});

test('[P3-C10] the po/ par sprite records parse and pair: SP_getMaxFrame (motion 0, dir 0) and the MGR_PO containers', () => {
  const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
  const expect = { 'po/SPR_PO_00': 0, 'po/SPR_PO_01': 0, 'po/SPR_PO_02': 0, 'po/SPR_PO_03': 0, 'po/SPR_PO_04': 49, 'po/SPR_PO_05': 33, 'po/SPR_PO_06': 0, 'po/SPR_PO_07': 0 };
  for (const [name, mf] of Object.entries(expect)) {
    assert.equal(getMaxFrame3(parsedRecord(name), 0, 0), mf, `${name}: SP_getMaxFrame = count - 1`);
  }
  for (let i = 0; i < 8; i += 1) {
    const name = `po/MGR_PO_${String(i).padStart(2, '0')}`;
    const rec = MAN.records.find((r) => r.name === name);
    assert.ok(rec, `${name} is a VFS record`);
  }
  const mgr4 = (SPRITES_JSON.sprites || []).filter((s) => s.name === 'po/MGR_PO_04');
  assert.ok(mgr4.length >= 1, 'po/MGR_PO_04 is staged with image children');
});

/* =========================================================================
 * [P3-C09] second-set rooms (signed room byte 100..127) shift kind-3 sprites by +230
 * ========================================================================= */

test('[P3-C09] Map_isSecondSetFile @0x726a4 = s8(map+4) > 99; Objects_loadObject is its only caller (two +230 sites)', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');
  const W = (a) => u32(guestBytes, a);
  assert.deepEqual([W(0x722c8), W(0x722e0)], [0xe5d01003, 0xe5c21004], 'Map_eventSceneInfo: SCR[3] -> map+4');
  assert.deepEqual([W(0x726b8), W(0x726bc), W(0x726c0), W(0x726c4)], [0xe1d300d4, 0xe3500063, 0xd3a00000, 0xc3a00001]);
  assert.deepEqual([W(0x84798), W(0x8479c), W(0x847a4), W(0x847c4)], [0xebffb7c1, 0xe3500000, 0x128440e6, 0x118340b6], 'pool: addne r4,#0xe6 + strhne');
  assert.deepEqual([W(0x848a4), W(0x848a8), W(0x848b8), W(0x848bc)], [0xebffb77e, 0xe3500000, 0x128330e6, 0x11c930b4], 'placements: addne r3,#0xe6 + strhne [desc,#4]');
  const callers = [];
  for (let a = 0; a + 4 <= 0xa57f0; a += 4) {
    const w = u32(guestBytes, a);
    if ((w & 0x0f000000) !== 0x0b000000 || (w >>> 28) === 0xf) continue; // ARM BL (cond != 0xf)
    if (a + 8 + (((w & 0xffffff) << 8) >> 6) === 0x726a4) callers.push(a);
  }
  assert.deepEqual(callers, [0x84798, 0x848a4]);
});

test('[P3-C09] rop3IsSecondSetRoom / rop3RoomSpritePair: +230 exactly once for signed room bytes 100..127', () => {
  for (const [room, want] of [[0, false], [99, false], [100, true], [121, true], [127, true], [128, false], [255, false], [-1, false], [undefined, false]]) {
    assert.equal(rop3IsSecondSetRoom(room), want, `room ${room}`);
  }
  assert.deepEqual(rop3RoomSpritePair(0, 100), { image: 'ino/MGR_NO_230', definition: 'sno/SPR_NO_230' });
  assert.deepEqual(rop3RoomSpritePair(0, 99), { image: 'ino/MGR_NO_00', definition: 'sno/SPR_NO_00' });
  assert.deepEqual(rop3RoomSpritePair(129, 121), { image: 'ino/MGR_NO_359', definition: 'sno/SPR_NO_359' });
  assert.deepEqual(spriteResourceNames3(8, 100), { definition: 'sno/SPR_NO_238', container: 'ino/MGR_NO_238' });
  assert.deepEqual(spriteResourceNames3(8), { definition: 'sno/SPR_NO_08', container: 'ino/MGR_NO_08' });
});

test('[P3-C09] planRoomSprites3 names the +230 twins in rooms 100/101 (Unicorn Objects_loadObject: MGR_NO_230..238 / 239..243)', () => {
  const deps = { parseDefinition: (n) => defsMap.get(n) || null, containerChildren: () => [{ width: 20, height: 20 }] };
  const plans = (id) => planRoomSprites3(MAPS.maps.find((m) => m.id === id), deps).filter((p) => p.key.startsWith('sp:'));
  assert.deepEqual(plans(100).map((p) => [p.key, p.definition]), [
    ['sp:0:0', 'sno/SPR_NO_230'], ['sp:5:5', 'sno/SPR_NO_235'], ['sp:6:6', 'sno/SPR_NO_236'], ['sp:4:4', 'sno/SPR_NO_234'],
    ['sp:1:1', 'sno/SPR_NO_231'], ['sp:7:7', 'sno/SPR_NO_237'], ['sp:2:2', 'sno/SPR_NO_232'], ['sp:8:8', 'sno/SPR_NO_238'],
    ['sp:3:3', 'sno/SPR_NO_233']]);
  assert.deepEqual(plans(101).map((p) => [p.key, p.definition]), [
    ['sp:5:12', 'sno/SPR_NO_242'], ['sp:4:13', 'sno/SPR_NO_243'], ['sp:2:11', 'sno/SPR_NO_241'],
    ['sp:1:10', 'sno/SPR_NO_240'], ['sp:0:9', 'sno/SPR_NO_239'], ['sp:3:12', 'sno/SPR_NO_242']]);
  for (const p of [...plans(100), ...plans(101)]) assert.equal(p.container, p.definition.replace('sno/SPR_', 'ino/MGR_'));
  assert.deepEqual(plans(0).map((p) => p.definition).sort(), ['sno/SPR_NO_00', 'sno/SPR_NO_01', 'sno/SPR_NO_02', 'sno/SPR_NO_03'], 'first set unchanged');
  let n = 0;
  const rooms = new Set();
  for (const room of MAPS.maps.filter((m) => m.id > 99)) {
    for (const p of planRoomSprites3(room, deps).filter((q) => q.key.startsWith('sp:'))) {
      n += 1;
      rooms.add(room.id);
      assert.ok(Number(p.definition.slice(11)) >= 230, `room ${room.id} ${p.key}: ${p.definition}`);
    }
  }
  assert.deepEqual([n, rooms.size], [143, 17], 'every second-set placement plans a staged +230 twin');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-room-play-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-room-play-faithful", async () => {
/** Pack-3 ROOM PLAY LOGIC faithfulness — world tap, stepped cursor, zone cond
 *  eval per tap, door/edge crossing/banners, map ops and deferred load, scene-enter
 *  tails, busy/re-entry guards, and the hotspot consume path.
 *
 *  READ-ONLY job: pins native words (with addresses) from `libroomofprey3.arm32`
 *  (= `guest3.arm32`), compares with port (`cursor3.js`, `cond.js`, `vm-rop3.js`,
 *  `app.js` world-tap region). DEFECT pins are GREEN by design with "fix means"
 *  lines.
 *
 *  Native binary: `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 *  Fixture: `tests/fixtures/rop3-room-play-faithful/native-words.json`.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop3-room-play-faithful', 'native-words.json'), 'utf8'));
const NATIVE_LIB = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.readFileSync(NATIVE_LIB);
const u32 = (va) => BIN.readUInt32LE(va);
const hx = (n) => `0x${(n >>> 0).toString(16).padStart(8, '0')}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const gotWord = (va) => BIN.readUInt32LE(va - 0x1000); // RW PT_LOAD: file = VA - 0x1000

function freshRoP3() {
  return new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

function navMaps() {
  const mk = (id) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
    functions: { count: 0, chunks: [] },
    strings: { entries: [] },
  });
  return [mk(92), mk(93), mk(95)];
}

function freshNavRoP3() {
  const s = new RoP3GameSession({
    maps: navMaps(), sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(92);
  return s;
}

/* ================= 1. native spot words (fixture vs binary) ================= */

test('fixture spot words match the shipped guest3 binary', () => {
  for (const [vaHex, words] of Object.entries(FIXTURE.words)) {
    const va = parseInt(vaHex, 16);
    words.forEach((want, i) => {
      assert.equal(hx(u32(va + 4 * i)), want, `native ${vaHex}+${4 * i} (fixture pin)`);
    });
  }
});

/* ================= 2. PC+8 jump tables ================= */

test('PC+8 applied: onFunctions dispatch @0x4ac80 -> base 0x4ac88, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x4ac7c)), '0xe350006a', 'cmp r0, #0x6a (106 opcodes)');
  assert.equal(hx(u32(0x4ac80)), '0x908ff100', 'addls pc, pc, r0, lsl #2');
  assert.equal(hx(u32(0x4ac84)), '0xea00006e', 'DEFAULT b @0x4ae44');
  assert.equal(branchTarget(0x4ac80 + 8 + 39 * 4), 0x4b00c, 'op39 -> 0x4b00c (setObjScript)');
});

test('PC+8 applied: setObjScript dispatch @0x45738 -> base 0x45740, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x45728)), '0xe2402027', 'sub r2, r0, #0x27 (sub 39)');
  assert.equal(hx(u32(0x45734)), '0xe3520004', 'cmp r2, #4');
  assert.equal(hx(u32(0x45738)), '0x908ff102', 'addls pc, pc, r2, lsl #2');
  assert.equal(hx(u32(0x4573c)), '0xea000018', 'DEFAULT b @0x457a4');
  assert.equal(branchTarget(0x45738 + 8 + 0 * 4), 0x457a8, 'case 0 (op39) -> 0x457a8 (Objects_setMotion)');
  assert.equal(branchTarget(0x45738 + 8 + 1 * 4), 0x45810, 'case 1 (op40) -> 0x45810 (Objects_setDoorState)');
  assert.equal(branchTarget(0x45738 + 8 + 2 * 4), 0x458a4, 'case 2 (op41) -> 0x458a4 (Objects_setDoorExist)');
  assert.equal(branchTarget(0x45738 + 8 + 4 * 4), 0x45754, 'case 4 (op43) -> 0x45754 (Objects_setShow)');
});

test('PC+8 applied: tickMovie dispatch @0x49d74 -> base 0x49d7c, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x49d70)), '0xe3530066', 'cmp r3, #0x66');
  assert.equal(hx(u32(0x49d74)), '0x908ff103', 'addls pc, pc, r3, lsl #2');
  assert.equal(hx(u32(0x49d78)), '0xea00007c', 'DEFAULT b @0x49f70');
});

test('PC+8 applied: KeyProc dispatch @0x50f3c -> base 0x50f44, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x50f34)), '0xe2803010', 'add r3, r0, #0x10');
  assert.equal(hx(u32(0x50f38)), '0xe3530049', 'cmp r3, #0x49');
  assert.equal(hx(u32(0x50f3c)), '0x908ff103', 'addls pc, pc, r3, lsl #2');
  assert.equal(hx(u32(0x50f40)), '0xea000054', 'DEFAULT b @0x51098');
});

test('PC+8 applied: GameFrame_checkTouchPoint actCode dispatch @0x4f84c -> base 0x4f854', () => {
  assert.equal(hx(u32(0x4f840)), '0xe2400dea', 'sub r0, r0, #0x3a80');
  assert.equal(hx(u32(0x4f844)), '0xe2400018', 'sub r0, r0, #0x18 (total -15000)');
  assert.equal(hx(u32(0x4f848)), '0xe3500006', 'cmp r0, #6');
  assert.equal(hx(u32(0x4f84c)), '0x908ff100', 'addls pc, pc, r0, lsl #2');
  assert.equal(hx(u32(0x4f850)), '0xea000008', 'DEFAULT b @0x4f878');
});

test('PC+8 applied: Cursor_moveAndCheck dir dispatch @0x36c84 -> base 0x36c8c', () => {
  assert.equal(hx(u32(0x36c80)), '0xe3500003', 'cmp r0, #3');
  assert.equal(hx(u32(0x36c84)), '0x908ff100', 'addls pc, pc, r0, lsl #2');
  assert.equal(hx(u32(0x36c88)), '0xea000013', 'DEFAULT b @0x36cdc');
  assert.equal(branchTarget(0x36c84 + 8 + 0 * 4), 0x36d24, 'dir 0 (UP) -> 0x36d24');
  assert.equal(branchTarget(0x36c84 + 8 + 1 * 4), 0x36c9c, 'dir 1 (DOWN) -> 0x36c9c');
  assert.equal(branchTarget(0x36c84 + 8 + 2 * 4), 0x36d68, 'dir 2 (LEFT) -> 0x36d68');
  assert.equal(branchTarget(0x36c84 + 8 + 3 * 4), 0x36ce0, 'dir 3 (RIGHT) -> 0x36ce0');
});

/* ================= 3. The 19 States of RoP3 Room Play ================= */

test('State 1: idle tap -> move cursor (geometry exact from Map_initVar @0x71600)', () => {
  const view = rop3MapViewRect(240, 400);
  assert.deepEqual(ROP3_DP, { x: 0, y: 45, w: 240, h: 280 });
  const pt = screenToWorldRoP3(120, 200, view);
  assert.deepEqual(pt, { x: 120, y: 215 }); // y = 200 - 45 + camY(60) = 215
  const cur = cursorInitRoP3(view, -1);
  const moved = cursorMoveToRoP3(cur, { x: 0, y: 0 }, view, pt.x, pt.y, {});
  assert.equal(moved.cursor.x, 120);
  assert.equal(moved.cursor.y, 215);
});

test('State 2: tap hotspot (sprite) -> trigger 2 dispatch (Cursor_doingOkKey @0x35d5c)', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  const world = {
    objects: [{ x: 120, y: 200, eventId: 5, enabled: true, rect: { x: -8, y: -7, w: 18, h: 16 } }],
  };
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 120, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world, cameraState: 0,
  });
  assert.equal(verdict.type, 'hotspot');
  assert.equal(verdict.trigger, ROP3_TRIGGER_OK); // trigger 2
  assert.equal(verdict.eventId, 5);
});

test('State 3: tap zone whose cond is false -> silent (checkEvent @0x4bc80 returns 0)', () => {
  const s = freshRoP3();
  // dispatchEvent with non-existent / empty chunk returns false without error
  const res = s.dispatchEvent(2, 999);
  assert.equal(res, false);
  assert.equal(s.effects.length, 0);
  assert.equal(s.wait, null);
});

test('State 4: edge band open -> moveEdge(255, dir) (gate-first LEFT->RIGHT->UP->DOWN)', () => {
  const view = rop3MapViewRect(240, 400);
  assert.deepEqual(ROP3_EDGE_PRIORITY, [2, 3, 0, 1]); // LEFT, RIGHT, UP, DOWN
  const cur = cursorInitRoP3(view, -1);
  const world = {
    edgeMap: [1, 2, 3, 4], // all open
  };
  // Tap near left edge (x <= 15)
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 10, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world, cameraState: 0,
  });
  assert.equal(verdict.type, 'edge');
  assert.equal(verdict.dir, ROP3_DIR.LEFT);
  assert.equal(verdict.trigger, ROP3_TRIGGER_ENTRY); // 255
  assert.equal(verdict.eventId, 3);
});

test('State 5: edge band closed -> fall through to door/zone beneath', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  const world = {
    edgeMap: [0, 0, 0, 0], // all closed (s8 <= 0)
    doors: [{ x: 5, y: 195, w: 20, h: 20, eventId: 10, imageIndex: -1, state: 1 }],
  };
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 10, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world, cameraState: 0,
  });
  assert.equal(verdict.type, 'hotspot');
  assert.equal(verdict.kind, 'door');
  assert.equal(verdict.eventId, 10);
});

test('State 6: tap while banner animates -> consume-gated (gate _eventManager[0x41c] & 0x80)', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, 0); // bannerStep 0 = bit 7 NOT set
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: 0 }, logicalX: 120, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world: {}, cameraState: 0,
  });
  assert.equal(verdict.type, 'consume-gated');
  assert.equal(verdict.reason, 'banner');
});

test('State 7: tap while camera pans -> consume-gated (Map_getCameraState @0x7254c != 0)', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 120, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world: {}, cameraState: 1,
  });
  assert.equal(verdict.type, 'consume-gated');
  assert.equal(verdict.reason, 'camera');
});

test('State 8: tap outside show rect -> consume-outside-map (Y-first abort @0x36520)', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  // Y < 45 is outside show rect [45, 325]
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 120, logicalY: 20,
    cursor: cur, camera: { x: 0, y: 0 }, view, world: {}, cameraState: 0,
  });
  assert.equal(verdict.type, 'consume-outside-map');
});

test('State 9: tap during dialogue/select/popup -> VM re-entry throws event busy', () => {
  const s = freshRoP3();
  s.wait = 'dialogue';
  assert.throws(() => s.dispatchEvent(2, 1), /event busy/);
  s.wait = 'select';
  assert.throws(() => s.dispatchEvent(2, 1), /event busy/);
  s.wait = 'popup';
  assert.throws(() => s.dispatchEvent(2, 1), /event busy/);
});

test('State 10: tap during fade/effect wait -> native BUSY byte locks out input', () => {
  // Native tickMovie @0x4a01c returns 1 (BUSY) on the finishing frame
  assert.equal(hx(u32(0x4a01c)), '0xe3a00001', 'mov r0, #1 (BUSY return on procEvt finish)');
  assert.equal(hx(u32(0x4a020)), '0xe8bd8070', 'pop {r4, r5, r6, pc}');
});

test('State 11: door transition via op61 + deferred load -> setLoadWhat(4) + changeLoadRes @0x50d48', () => {
  const s = freshNavRoP3();
  s.execute({ id: 0, pc: 0 }, { opcode: 61, operands: [93], offset: 0 });
  assert.equal(s.pendingMapId, 93);
  assert.equal(s.wait, 'yield');
  s.tick(); // tickEvent end: LoadFrame_setLoadWhat(4) @0x4bfa0 requests the loader
  assert.equal(s.mapId, 92, 'the request frame does not load');
  assert.equal(s.wait, 'loader');
  s.tick(); // LoadFrame_Process/Finalize: changeLoadRes @0x50d48 + onMsgMapLoaded
  assert.equal(s.mapId, 93);
});

test('State 12: scene-enter cursor reset -> Cursor_initValue @0x37200 centers cursor using DPX/DPY', () => {
  const view = rop3MapViewRect(240, 400);
  const start = cursorStartPointRoP3(view);
  assert.equal(start.x, 0 + 0 + (240 >> 1)); // 120
  assert.equal(start.y, 60 + 45 + (280 >> 1)); // 245 (camY=60, DPY=45, ShowH=280)
});

test('State 13: scene-enter _useData re-home -> GameData_initUseData @0x4f678', () => {
  // Native initUseData disarms item cursor, zeroes tuple to -1, re-homes actor
  assert.equal(hx(u32(0x4f698)), '0xe3e00000', 'mvn r0, #0 (-1)');
  assert.equal(hx(u32(0x4f69c)), '0xe1a01000', 'mov r1, r0 (-1)');
  assert.equal(branchTarget(0x4f6a0), 0x35a68, 'bl Cursor_setItemCursor(-1, -1)');
  assert.equal(hx(u32(0x4f6b4)), '0xe5c32002', 'strb r2, [r3, #2] (_useData[2] = -1)');
  assert.equal(hx(u32(0x4f6b8)), '0xe1c320b0', 'strh r2, [r3] (_useData[0] = -1)');
  assert.equal(hx(u32(0x4f6c0)), '0xe5c32003', 'strb r2, [r3, #3] (_useData[3] = curPlayerIdx)');
});

test('State 14: stepped cursor (key) vs touch -> 5px/press, clamps [8, mapW-10]/[7, mapH-9]', () => {
  assert.equal(ROP3_CURSOR_CLAMP.xLo, 8);
  assert.equal(ROP3_CURSOR_CLAMP.xHi, -10);
  assert.equal(ROP3_CURSOR_CLAMP.yLo, 7);
  assert.equal(ROP3_CURSOR_CLAMP.yHi, -9);
  // Cursor_initValue step byte = 5 @0x37220
  assert.equal(hx(u32(0x37218)), '0xe3a03005', 'mov r3, #5');
  assert.equal(hx(u32(0x3721c)), '0xe5956000', 'ldr r6, [r5]');
  assert.equal(hx(u32(0x37220)), '0xe5c63000', 'strb r3, [r6] (step 5)');
});

test('State 15: edge/tap math at 240x400 -> DP {0, 45, 240, 280} derived live from lcdH-310>>1', () => {
  assert.equal(hx(u32(0x71638)), '0xe3a0cf46', 'mov ip, #0x118 (280)');
  assert.equal(hx(u32(0x7164c)), '0xc24ccf4d', 'subgt ip, ip, #0x134');
  assert.equal(hx(u32(0x71650)), '0xc24cc002', 'subgt ip, ip, #2 (total -310)');
  assert.equal(hx(u32(0x71654)), '0xc1a0c78c', 'lslgt ip, ip, #0xf');
  assert.equal(hx(u32(0x7165c)), '0xc1a0482c', 'lsrgt r4, ip, #0x10 ((400-310)/2 = 45)');
});

test('State 16: softkey band never steals room taps -> stuGetActCode @0x8fdb8', () => {
  assert.equal(branchTarget(0x4f82c), 0x8fdb8, 'bl stuGetActCode');
  assert.equal(hx(u32(0x4f838)), '0xe3700001', 'cmn r0, #1 (actCode == -1)');
  assert.equal(branchTarget(0x4f83c), 0x4f8bc, 'beq 0x4f8bc (world tap branch)');
});

test('State 17: double tap -> no gesture timer; each press scans at current cursor', () => {
  // KeyPressed checks _iKeyCode == -9999 @0x50584, KeyReleased clears it @0x51260
  assert.equal(hx(u32(0x50574)), '0xe3e03c27', 'mvn r3, #0x2700');
  assert.equal(hx(u32(0x5057c)), '0xe243300e', 'sub r3, r3, #0xe (-9999)');
  assert.equal(hx(u32(0x50584)), '0xe1520003', 'cmp r2, r3');
});

test('State 18: door-state replay @0x4eae0 -> Objects_setDoorState @0x84c4c', () => {
  assert.equal(branchTarget(0x4585c), 0x84c4c, 'bl Objects_setDoorState');
  assert.equal(branchTarget(0x458a0), 0x4d3b4, 'b GameData_setSwitchDoor');
});

test('State 19: hotspot consume path -> op39 kind 3 writes [record, #0x17], Objects_getEvtObjCol reads it', () => {
  // Writer: Objects_setMotion @0x83694 kind 3 writes action @0x836ec
  assert.equal(hx(u32(0x836a8)), '0xe3500003', 'cmp r0, #3 (kind 3)');
  assert.equal(hx(u32(0x836ec)), '0xe5c12017', 'strb r2, [r1, #0x17] (action byte write)');
  // Reader: Objects_getEvtObjCol @0x83800 kind 3 reads action @0x839c0, 0x839f8, 0x83a38, 0x83a80
  assert.equal(hx(u32(0x839c0)), '0xe1d711d7', 'ldrsb r1, [r7, #0x17] (action byte read for ColH)');
  assert.equal(hx(u32(0x839f8)), '0xe1d711d7', 'ldrsb r1, [r7, #0x17] (action byte read for ColW)');
  assert.equal(hx(u32(0x83a38)), '0xe1d711d7', 'ldrsb r1, [r7, #0x17] (action byte read for ColY)');
  assert.equal(hx(u32(0x83a80)), '0xe1d711d7', 'ldrsb r1, [r7, #0x17] (action byte read for ColX)');
});

/* ================= 4. DEFECT PINS (GREEN with "fix means") ================= */

test('DEFECT D1 FIXED: VM op39 kind-3 sprite motion write lands; hotspot dies with the pickup', () => {
  const s = new RoP3GameSession({
    maps: navMaps(), sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  // Execute op39 with kind=3, index=1, action=1, hold=0
  s.execute({ id: 0, pc: 0 }, { opcode: 39, operands: [3, 1, 1, 0], offset: 0 });
  // vm-rop3.js case 39 now records g.spriteMotions[index] = action for kind 3
  // (Objects_setMotion @0x836ec `strb r2,[record+0x17]`), the byte
  // Objects_getEvtObjCol @0x83800 kind 3 reads back as the collision action.
  assert.equal(s.game.spriteMotions[1], 1, 'op39 kind 3 must land the action byte');
  assert.equal(s.spriteMotion(1), 1, 'session reader exposes the live action');
  // Move-back-means: the pre-D1 port only handled u8(operands[0]) === 1
  // (topObjMot), so this assertion was `s.game.spriteMotions[1] === undefined`
  // and the host pinned `rec?.collision?.[0]` in src/app.js:17729, leaving a
  // picked-up hotspot clickable across taps. Reverting the kind-3 arm turns
  // this test red again.
  s.enterMap(92);
  assert.equal(s.game.spriteMotions[1], undefined, 'enterMap re-inits objects (loader action 0), as Objects_loadObject does');
  assert.equal(s.spriteMotion(1), 0, 'reader defaults a cleared row to action 0');
});

test('DEFECT D2 FIXED: resolveRoP3WorldInput consumes a tap while the VM is in wait/delay', () => {
  const s = freshRoP3();
  s.wait = 'delay';
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  const verdict = resolveRoP3WorldInput({
    session: s, logicalX: 120, logicalY: 200, view,
    objects: [], camera: { x: 0, y: 0 }, cursor: cur, cameraState: 0,
  });
  // The EventMgr busy byte owns the frame: the tap is an inert consume, never
  // a dispatch or a cursor move (src/app.js:17786 DIFF drops the same tap
  // before the world resolver in the native shape).
  assert.equal(verdict.type, 'consume-gated');
  assert.equal(verdict.reason, 'busy');
  assert.equal(verdict.verb, null);
  // Move-back-means: pre-D2 the port admitted the tap (verdict.type === 'move'
  // here) and either fired prematurely or threw `event busy` from the
  // dispatched chunk. Removing the `session.wait !== null` gate in
  // cursor3.js resolveRoP3WorldInput turns this red again.
});

test('DEFECT D3 PIN (green): census map-change-transition was UNCOMPARED; now verified at 0x50d48', () => {
  // Verified GameFrame_changeLoadRes @0x50d48
  assert.equal(branchTarget(0x50d60), 0x770c0, '1. Map_loadMap');
  assert.equal(branchTarget(0x50d64), 0x37200, '2. Cursor_initValue');
  assert.equal(branchTarget(0x50d68), 0x50670, '3. GameFrame_InitValue');
  assert.equal(branchTarget(0x50d70), 0x4f678, '4. GameData_initUseData');
});

/* ================= 5. Phone-case blindness pins ================= */

test('phone-case blindness: rop3-world-tap-object-event cannot see hotspot consume (second tap)', () => {
  const caseFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  // Case only taps once and asserts lit > 200 + dispatched
  assert.ok(caseFile.includes('rop3-world-tap-object-event'));
  assert.ok(!caseFile.includes('rop3WorldTapObjectSecondTap') && !caseFile.includes('acquire-once'));
});

test('phone-case blindness: rop3-world-tap-door-transition cannot see native changeLoadRes driver words', () => {
  const caseFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  assert.ok(!caseFile.includes('0x50d48') && !caseFile.includes('changeLoadRes'));
  assert.ok(!caseFile.includes('0x4f678') && !caseFile.includes('initUseData'));
});

test('phone-case blindness: rop3-world-tap-banner-gate cannot see camera or fade swallow', () => {
  const caseFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const bannerIdx = caseFile.indexOf('rop3WorldTapBannerGate');
  const doorIdx = caseFile.indexOf('rop3WorldTapDoorTransition');
  const bannerCase = caseFile.slice(bannerIdx, doorIdx);
  assert.ok(!bannerCase.includes('cameraState') && !bannerCase.includes('tickMovie'));
});

test('phone-case blindness: rop3-world-tap-edge-cross cannot see closed edge fall-through', () => {
  const caseFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  assert.ok(caseFile.includes('rop3-world-tap-edge-cross'));
  assert.ok(!caseFile.includes('edgeGateClosed') && !caseFile.includes('fallthrough'));
});

/* ================= 6. [P3-C31] _iMiniMapIdx stamp & readers ================= */

test('[P3-C31] Map_eventSceneInfo @0x722c0 stores SCR[5] into _iMiniMapIdx on every Map_loadMap, before setEventData', () => {
  assert.equal(u32(0x722fc), 0xe59f1028, 'ldr r1,[pc,#0x28] -> literal @0x7232c');
  assert.equal(u32(0x7232c), 0x834, 'GOT slot +0x834');
  assert.equal(gotWord(0xa6900 + 0x834), 0xbe365, '_iMiniMapIdx');
  assert.equal(gotWord(0xa6900 + 0x188), 0xbe424, '_iCurMiniIdx: a DIFFERENT byte');
  assert.equal(gotWord(0xa6900 + 0x714), 0xbe430, '_iBackImgIdx');
  assert.equal(u32(0x72300), 0xe7933001, 'ldr r3,[r3,r1]');
  assert.equal(u32(0x72304), 0xe5d01005, 'ldrb r1,[r0,#5]: SCR byte 5, unsigned');
  assert.equal(u32(0x72308), 0xe5c31000, 'strb r1,[r3]: the raw byte');
  assert.equal(branchTarget(0x77140), 0x722c0, 'Map_loadMap -> Map_eventSceneInfo');
  assert.equal(branchTarget(0x771a8), 0x4c484, '... then EventMgr_setEventData');
  assert.equal(branchTarget(0x771c0), 0x4f43c, '... then GameData_checkSituSwOn');
  assert.equal(u32(0x7d0a8), 0xe5c25000, 'LoadMiniGame strb slot -> _iCurMiniIdx');
  assert.equal(u32(0x7d0b0), 0xe5c36000, 'LoadMiniGame strb back -> _iBackImgIdx');
});

test('[P3-C31] _iMiniMapIdx: 17 GOT+0x834 users, four strb writers, every reader ldrsb except the raw save', () => {
  const sites = [];
  for (let va = 0; va + 4 <= 0xa57f0; va += 4) {
    const w = u32(va);
    if ((w & 0x0f7f0000) !== 0x051f0000) continue; // ldr rX,[pc,#±imm]
    const imm = w & 0xfff;
    const lit = (va + 8 + (((w >>> 23) & 1) ? imm : -imm)) >>> 0;
    if (lit + 4 <= 0xa57f0 && u32(lit) === 0x834) sites.push(va);
  }
  assert.deepEqual(sites, [0x4d8e4, 0x4df8c, 0x4e44c, 0x4fc3c, 0x6bb90, 0x6c3a4, 0x715ac, 0x722fc, 0x74b3c,
    0x8662c, 0x869b4, 0x86bf8, 0x86cd0, 0x86e8c, 0x86ee8, 0x8e77c, 0x8ef60]);
  assert.equal(u32(0x4d8fc), 0xe5ca5000, 'initDGameData: strb r5(0),[sl]');
  assert.equal(u32(0x4dfac), 0xe5cce000, 'loadDGameData: strb lr(record+0x19),[ip]');
  assert.equal(u32(0x715d0), 0xe5c12000, 'Map_initGlobal: strb r2(0),[r1]');
  assert.equal(u32(0x72308), 0xe5c31000, 'Map_eventSceneInfo: strb r1(SCR[5]),[r3]');
  for (const va of [0x4fc44, 0x6bba8, 0x6c3b8, 0x74b54, 0x86634, 0x869c0, 0x86c00, 0x86ce4, 0x86e94, 0x86eb4, 0x86ef0, 0x86f58, 0x8e78c, 0x8ef68]) {
    assert.equal((u32(va) & 0xfff00fff) >>> 0, 0xe1d000d0, `ldrsb @${hx(va)}`);
  }
  assert.equal(u32(0x4e464), 0xe5dcb000, 'saveDGameData: ldrb (raw)');
  assert.equal(u32(0x4e4b8), 0xe5cdb025, '... strb [sp,#0x25] = dg_u+0x19');
});

test('[P3-C31] every shipped scene stamps its own SCR[5] (raw) before its entry script; 255 reads -1 in exactly ten scenes', () => {
  const world = loadWorld();
  const census = new Map();
  const sentinel = [];
  for (const [id, scene] of world.scenario.byScene) {
    const s = newSession(world);
    s.game.miniMapIdx = 0x5a; // no scene carries 90: proves the load overwrote it
    const seen = [];
    const evalQ = s.evaluateAndQueue.bind(s);
    s.evaluateAndQueue = (...a) => { seen.push(s.game.miniMapIdx); return evalQ(...a); };
    s.loadMap(id);
    assert.equal(s.mapId, id);
    assert.equal(s.game.miniMapIdx, scene.header.b5, `scene ${id}`);
    if (seen.length > 0) assert.equal(seen[0], scene.header.b5, `scene ${id}: stamped before checkEvent(-1,0)`);
    census.set(scene.header.b5, (census.get(scene.header.b5) ?? 0) + 1);
    if (rop3MiniMapIdxS8(s.game) === -1) sentinel.push(id);
  }
  assert.deepEqual(sentinel, [120, 132, 205, 208, 209, 210, 211, 212, 215, 216]);
  assert.deepEqual([...census.keys()].sort((a, b) => a - b), [...Array.from({ length: 43 }, (_, i) => i), 44, 255]);
  assert.equal(census.get(0), 23);
  assert.equal(census.get(255), 10);
  const at = (id) => world.scenario.byScene.get(id).header.b5;
  assert.deepEqual([0, 1, 2, 27, 41, 63, 165].map(at), [0, 0, 1, 14, 10, 7, 44]);
});

test('[P3-C31] the stamp precedes the entry chunk; an empty scene stamps; a header-less map leaves the cell; the ldrsb view', () => {
  const mk = (id, b5, entry) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    ...(b5 === undefined ? {} : { header: { room: 0, b5 } }),
    conditions: entry ? { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] } : { count: 0, chunks: [] },
    functions: entry ? { count: 1, chunks: [{ id: 0, position: 0, length: 2, hex: '1601' }] } : { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  });
  const s = new RoP3GameSession({
    maps: [mk(1, 0x0d, true), mk(2, 0xff, false), mk(3, undefined, true)], sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: ROP3_PACK, clearCount: 0,
  });
  assert.equal(s.game.miniMapIdx, 0, 'Map_initGlobal @0x715d0: 0');
  const seen = [];
  const evalQ = s.evaluateAndQueue.bind(s);
  s.evaluateAndQueue = (...a) => { seen.push(s.game.miniMapIdx); return evalQ(...a); };
  s.enterMap(1);
  assert.equal(seen[0], 13, 'stamped before the entry chunk runs');
  s.enterMap(2);
  assert.equal(s.game.miniMapIdx, 0xff, 'the zero-count scene path stamps too (raw 255)');
  assert.equal(rop3MiniMapIdxS8(s.game), -1);
  s.enterMap(3);
  assert.equal(s.game.miniMapIdx, 0xff, 'no SCR header: nothing to stamp, nothing invented');
  assert.deepEqual([rop3MiniMapIdxS8({ miniMapIdx: 44 }), rop3MiniMapIdxS8({ miniMapIdx: 0x80 }), rop3MiniMapIdxS8({})], [44, -128, 0]);
});

test('[P3-C09] the kind-3 hit boxes of rooms 100/101 come from the +230 records (Unicorn Objects_getEvtObjCol)', async () => {
  const { createRoP3Boot } = await import("../../../src/packs/rop3/adapters/boot.js");
  const A3 = path.join(ROOT, 'public', 'assets3');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(A3, n), 'utf8'));
  const renderer = { ctx: { canvas: { width: 240, height: 400 } }, loadImage: async () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) }) };
  // Unicorn: the real Objects_loadObject + SP_loadSprite + Objects_getEvtObjCol(c, 3, i) with map+4 = the scene's
  // room byte and [desc+0x17] = the entry script's motion; world [x, y, w, h] (w/h 0: no box).
  const NATIVE = {
    42: { motions: [0, 0, 0, 0, 1, 0, 1, 0, 0], hit: { 0: [56, 121, 16, 10], 2: [167, 115, 33, 85], 4: [277, 106, 21, 67], 8: [29, 171, 34, 32] } },
    41: { motions: [0, 0, 0, 0, 0, 1], hit: { 1: [254, 117, 12, 12], 3: [133, 169, 18, 23], 5: [149, 68, 18, 23] } },
  };
  for (const [sceneId, nat] of Object.entries(NATIVE)) {
    const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
    boot.enterScene(Number(sceneId)); // a fresh boot per scene: the entry leaves a screenFx wait
    const { col } = boot.session.world3Hooks.drawLists();
    nat.motions.forEach((m, i) => {
      assert.equal(boot.session.spriteMotion(i), m, `scene ${sceneId} sprite ${i}: entry motion`);
      const box = col(3, i);
      if (nat.hit[i]) assert.deepEqual(box, nat.hit[i], `scene ${sceneId} sprite ${i}`);
      else assert.deepEqual([box[2], box[3]], [0, 0], `scene ${sceneId} sprite ${i}: no box`);
    });
  }
});

test('[P3-C09] the modular world-input lane hit-tests second-set placements through rop3RoomSpritePair', async () => {
  const { loadRoP3Scenario } = await import("../../../src/packs/rop3/domain/scenario.js");
  const A3 = path.join(ROOT, 'public', 'assets3');
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(A3, 'maps.json'), 'utf8')));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(A3, 'sprites.json'), 'utf8'));
  const hits = (mapId, motions) => {
    const c = {
      state: createRop3HostState(),
      rop3: { pack3: { scenario, spritesJson }, session: { mapId, game: { spriteMotions: {} }, spriteMotion: (i) => motions[i] } },
    };
    createRop3WorldInputHost(c);
    const list = c.rop3WorldObjects();
    return list.map((o, i) => [i, o.rect.w > 0 ? [o.x + o.rect.x, o.y + o.rect.y, o.rect.w, o.rect.h] : null]).filter(([, r]) => r);
  };
  assert.deepEqual(hits(42, [0, 0, 0, 0, 1, 0, 1, 0, 0]), [[0, [56, 121, 16, 10]], [2, [167, 115, 33, 85]], [4, [277, 106, 21, 67]], [8, [29, 171, 34, 32]]]);
  assert.deepEqual(hits(41, [0, 0, 0, 0, 0, 1]), [[1, [254, 117, 12, 12]], [3, [133, 169, 18, 23]], [5, [149, 68, 18, 23]]]);
  assert.deepEqual(hits(1, [0, 0, 0, 0]), [[1, [105, 154, 12, 12]], [2, [190, 10, 36, 40]], [3, [69, 105, 15, 15]]], 'first set unchanged');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
