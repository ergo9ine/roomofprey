// Consolidated unit suite (1 source file): tests/unit/rop5/rop5-native-p5.test.js
import { mountRoP5MinigameController, registerRoP5MinigameController, ROP5_MINIGAME_OPS, rop5MinigameForOp, rop5MinigameForWaitKind, stepRoP5MinigameController } from '../../../src/packs/rop5/core/minigames/minigame.js';
import { getActiveRoP5PatchPolicy, setActiveRoP5PatchPolicy, STRICT_ORIGINAL_ROP5_POLICY } from '../../../src/packs/rop5/core/patches/policy.js';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { createRoP5EmptyPayload, decodeRoP5Payload, encodeRoP5Payload } from '../../../src/packs/rop5/core/save.js';
import { createRoP5GameSwitch, createRoP5Item, createRoP5Session, freshRoP5EandDLanes, ROP5_GAME_SWITCH, ROP5_ITEM, ROP5_VM_BOOT_BLOCK, ROP5_VM_FIRST_BLOCK, ROP5_VM_UNIMPLEMENTED, ROP5_VM_WAITS } from '../../../src/packs/rop5/core/vm.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const here = path.dirname(fileURLToPath(__TESTS_URL));
const root = path.resolve(here, '..');
const fix = path.join(here, 'fixtures/rop5-vm');
const smeta = JSON.parse(fs.readFileSync(
  path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8',
));
const sbin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
const realChunk = (i) => {
  const e = smeta[i];
  return {
    bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen),
    bank: e.bank,
    count: e.hdrB,
  };
};
const waitsFixture = JSON.parse(fs.readFileSync(
  path.join(fix, 'waits.json'), 'utf8',
));
const coverageFixture = JSON.parse(fs.readFileSync(
  path.join(fix, 'coverage.json'), 'utf8',
));
const bootFixture = JSON.parse(fs.readFileSync(
  path.join(fix, 'boot.json'), 'utf8',
));

// ---- synthetic chunk builder (script.js stream shape) ----
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
const minFwd = (op) => {
  let m = 0;
  for (const [w, off] of (ROP5_OPCODES[op].av ?? [])) m = Math.max(m, off + WW[w] - 8);
  return m;
};
// spec: { op, args?: raw arg bytes (padded to the av span), f4/f5/f6/argc?,
//         texts?: { argByteOffset: 'string' } (u32 bank-relative offsets) }
// blocks: [{ id, cmds: [spec...] }]; op1 markers are auto-prepended.
const buildChunk = (blocks) => {
  const out = [];
  const patches = []; // [absolutePos, text, width]
  let prevFwd = -1;
  const push = (op, arg, f4, f5, f6, argc, texts) => {
    const at = out.length;
    const fwd = arg.length;
    const bwd = prevFwd < 0 ? 0 : prevFwd;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, f4, f5, f6, argc, ...arg);
    for (const [k, t] of Object.entries(texts)) {
      const off = 8 + Number(k);
      const av = (ROP5_OPCODES[op].av ?? []).find(([, o]) => o === off);
      patches.push([at + off, t, av ? av[0] : 'u32']);
    }
    prevFwd = fwd;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 0, 0, 0, 1, {});
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      while (arg.length < minFwd(c.op)) arg.push(0);
      const row = ROP5_OPCODES[c.op];
      push(c.op, arg, c.f4 ?? 0, c.f5 ?? 0, c.f6 ?? 0,
        c.argc ?? Math.max(0, row.argc), c.texts ?? {});
    }
  }
  const bank = out.length;
  const enc = new TextEncoder();
  let bankLen = 0;
  const seen = new Map();
  for (const [, t] of patches) {
    if (seen.has(t)) continue;
    seen.set(t, bankLen);
    bankLen += enc.encode(t).length + 1;
  }
  if (bankLen === 0) bankLen = 1; // empty-string bank
  const bytes = new Uint8Array(bank + bankLen);
  bytes.set(out, 0);
  for (const [t, off] of seen) {
    const eb = enc.encode(t);
    bytes.set(eb, bank + off);
    bytes[bank + off + eb.length] = 0;
  }
  for (const [pos, t, w] of patches) {
    // Text pointers are stored at the ARG's width (opcodes.js av): op160
    // keeps its text offset as u16@10; op65/150/158/163 use u32.
    const bs = (w === 'u32' || w === 'i32') ? u32le(seen.get(t)) : u16le(seen.get(t));
    bytes.set(bs, pos);
  }
  const markers = blocks.length
    + blocks.reduce((n, b) => n + b.cmds.filter((c) => c.op === 1).length, 0);
  return { bytes, bank, count: markers };
};
// Patches: [argByteOffset, width, value] over a zeroed arg image.
const patchArgs = (patches, len = 0) => {
  let need = len;
  for (const [off, w] of patches) need = Math.max(need, off + WW[w]);
  const a = new Array(need).fill(0);
  for (const [off, w, v] of patches) {
    const bs = w === 'u32' ? u32le(v) : u16le(v);
    if (WW[w] === 1) a[off] = v & 0xff;
    else for (let i = 0; i < bs.length; i++) a[off + i] = bs[i];
  }
  return a;
};

// Sweep stub: every query answers 0; guard closed (119/121 sync in sweep);
// the goal-row answers keep 238's list-predicate SYNC in the sweep
// (active != 0, @0x11069a) and give 236 a real arm/release round trip.
const sweepStub = () => ({
  getMainCharacter: () => 0,
  setMainCharacter: () => 0, // [p5-DA] write leg accepted (stub keeps the sweep semantics)
  getSwitchCollData: () => 0,
  setSwitchCollLock: () => {},
  setSwitchCollData: () => ({ cb: 'now', wrote: false, firstGain: false, journal: null, extra: null, cell: 0 }),
  getSwitchClearChapter: () => 0,
  checkCursor: () => 0,
  isHaveItemIdx: () => 0,
  insertItem: () => true,
  removeItemIdx: () => {},
  useSpecificItem: () => {},
  getSwitchExtra: () => 0,
  getSwitchEvent: () => 0,
  setSwitchEvent: () => 0, // [p5-DA] write leg accepted (stub keeps the no-flags-set sweep semantics)
  getSelectPrecheck: () => ({ a: 0, b: 0 }),
  isItemCursorState: () => false,
  getItemCursor: () => 0,
  readMgrByte: () => 0,
  getLoadingGuard: () => 1,
  isFormType1Open: () => false,
  isInquiryFormOpen: () => false,
  getSwitchGoalIdx: () => 0,
  getSwitchGoalShown: () => 0,
  setSwitchGoalShown: () => {},
  getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
  // [p5-S03] P5-C20: SET_40 shipped timer motion (s16@+0x94=11, s8@+0x96=0).
  getTimerMotionArt: () => ({ set: 11, action: 0 }),
  // [p5-S04] P5-C05: op155 AddClue reads SET_25 s8[+2] slot count.
  getClueSlotCount: () => 0,
  setSwitchGoalState: () => {},
  getSwitchNetGuard: () => 0,
  startBigGoalIdx: () => {},
  getTalkCharBefMotData: () => 0,
});
const sweepSession = (chunk3) => createRoP5Session({
  chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
  gameState: sweepStub(),
  rng: () => 0x12345678,
});

// ---- dispatch sweep: every op 0..259 behaves as waits.json says ----
describe('dispatch sweep (waits.json)', () => {
  // Extra per-op pins beyond the tick shape.
  const extras = {
    70: (s) => assert.deepEqual(s.takeEvents().map((e) => [e.op, e.k, e.v]), [[70, 'field26', 0]]),
    108: (s) => assert.deepEqual(s.takeEvents().map((e) => [e.op, e.k, e.v]), [[108, 'switch-coll-lock', 0]]),
    116: (s) => assert.deepEqual(s.takeEvents().map((e) => [e.op, e.k, e.v]), [[116, 'menu-lock', 0]]),
    119: (s) => assert.deepEqual(s.takeEvents(), []), // guard shut: self-skip
    121: (s) => assert.deepEqual(s.takeEvents(), []),
    224: (s) => assert.deepEqual(s.takeEvents().filter((e) => e.block === 10), []), // no fire
    93: (s) => assert.deepEqual(
      // Zero args: u16@8=0 != 1 -> shake leg off (still published, host
      // applies only when the SLM camera is live) and NO PlayVib leg
      // (@0x1113c4 bne): audio null (engine-skipped, like suppressed op65).
      s.takeEvents().map((e) => [e.op, e.k, e.on, e.amp, e.audio]),
      [[93, 'field-shake', false, 0, undefined], [93, 'sound', undefined, undefined, null]],
    ),
  };
  for (let op = 0; op <= 259; op++) {
    const w = waitsFixture.ops[op];
    if (!w) throw new Error(`waits.json missing op ${op}`);
    // waits.json predates these implementations: op61 runs sync (@0x110c35),
    // op259 parks on the network byte while its extra is unfetched (@0x113a74).
    if (op === 61) w.expect = 'sync';
    if (op === 259) { w.expect = 'wait'; w.kind = 'network'; w.resolve = 'verb'; w.verb = 'resolveNet'; }
    if (w.expect === 'structural') {
      it(`op ${op} is structural`, () => {
        assert.ok(op === 1 || op === 2 || op === 26);
      });
      continue;
    }
    it(`op ${op} -> ${w.expect}${w.kind ? `:${w.kind}` : ''}`, () => {
      const chunk3 = buildChunk([{
        id: 1501,
        cmds: [
          // Timer frame processing now follows the dispatch. Keep this opcode
          // sweep's arms positive: an all-zero arm expires to missing block 0
          // in the original ProcTimer2/DrawTimer rather than staying armed.
          { op, args: op === 228 ? [...u16le(1), ...u16le(10), ...u32le(1501)]
            : (op === 233 ? [...u32le(10), ...u32le(1501)] : []) },
          { op: 17, args: [0, 0, 0, 0] },
          { op: 7, args: u16le(0) },
          { op: 2 },
        ],
      }]);
      const s = sweepSession(chunk3);
      s.fireBlock(1501);
      if (w.expect === 'refuse') {
        assert.throws(() => s.tick(1000), new RegExp(`unknown-opcode:${op}:`));
        return;
      }
      if (w.expect === 'throw') {
        assert.throws(() => s.tick(1000), new RegExp(w.error));
        return;
      }
      if (w.expect === 'skip-stale' || w.expect === 'finish-miss') {
        const st = s.tick(1000); // missing target, silent by engine contract
        assert.equal(st.state, 'done');
        return;
      }
      if (w.expect === 'sync') {
        const st = s.tick(1000);
        assert.equal(st.state, 'done');
        if (extras[op]) extras[op](s);
        return;
      }
      if (w.expect === 'group-open') {
        const st = s.tick(1000);
        assert.equal(st.state, 'done');
        assert.equal(s.state().groupOpen, true);
        return;
      }
      if (w.expect === 'group-empty') {
        const st1 = s.tick(1000);
        assert.equal(st1.state, 'busy');
        assert.deepEqual(st1.waits, []);
        const st2 = s.tick(1016);
        assert.equal(st2.state, 'done');
        return;
      }
      if (w.expect === 'choice') {
        const st1 = s.tick(1000);
        assert.equal(st1.state, 'busy');
        assert.deepEqual(st1.waits, ['choice']);
        return;
      }
      if (w.expect === 'wait') {
        const st1 = s.tick(1000);
        assert.equal(st1.state, 'busy');
        assert.deepEqual(st1.waits, [w.kind]);
        if (w.resolve === 'verb') {
          s[w.verb]();
          const st2 = s.tick(1016);
          assert.equal(st2.state, 'done');
        } else if (op === 69) {
          const st2 = s.tick(1016); // show==0: first poll arms done
          assert.equal(st2.state, 'busy');
          const st3 = s.tick(1032);
          assert.equal(st3.state, 'done');
        } else {
          const st2 = s.tick(1016);
          assert.equal(st2.state, 'done');
        }
        return;
      }
      throw new Error(`op ${op}: unknown expect ${w.expect}`);
    });
  }
});

// ---- New-Game boot: block 1 -> first scene 1001 (boot.json) ----
describe('boot routing', () => {
  it('matches boot.json', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [2, realChunk(2)]]),
      gameState: sweepStub(),
    });
    assert.equal(ROP5_VM_BOOT_BLOCK, bootFixture.block1.id);
    assert.equal(ROP5_VM_FIRST_BLOCK, bootFixture.block1001.id);
    s.fireBlock(1);
    const st = s.tick(1000);
    assert.equal(st.block, 1001);
    const cur = s.state();
    assert.equal(cur.chunk, bootFixture.block1001.chunk);
    assert.equal(cur.file, bootFixture.block1001.file);
    assert.equal(cur.control, bootFixture.block1001.control);
    // Block 1 performed its marker + presence + color, then called 1001;
    // 1001 parked on its first wait (op69 print-window).
    assert.deepEqual(
      s.takeEvents().map((e) => `${e.op}:${e.k}`),
      ['42:gfx-virt60', '39:text-color', '69:print-window'],
    );
    assert.deepEqual(st.waits, ['printbox']);
  });
});

describe('first-scene walk (block 1001)', () => {
  const TEXT1 = '4다양한 진행 결과에 따라 엔딩을 수집합니다.';
  const TEXT2 = '4엔딩 목록은 엑스트라에서 볼 수 있습니다.\n4여러 시도로 모든 엔딩을 수집해 보세요.';
  const TEXT3 = '4모든 엔딩을 수집하면 특전 시나리오를 볼 수 있습니다.';
  it('runs 24 commands to done with scripted verbs', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [2, realChunk(2)]]),
      gameState: sweepStub(),
    });
    const step = (verb, nowMs, wantState, wantWaits, wantEvs) => {
      if (verb) s[verb[0]](...verb.slice(1));
      const st = s.tick(nowMs);
      assert.equal(st.state, wantState);
      assert.deepEqual(st.waits, wantWaits);
      const evs = s.takeEvents();
      assert.deepEqual(evs.map((e) => `${e.op}:${e.k}`), wantEvs);
      return evs;
    };
    s.fireBlock(1);
    step(null, 1000, 'busy', ['printbox'],
      ['42:gfx-virt60', '39:text-color', '69:print-window']);
    const t1 = step(['resolvePrintBox'], 1016, 'busy', ['effdelay'],
      ['202:stop-skip', '63:print-bg', '97:sound', '63:print-bg', '189:effsprite', '195:effdelay']);
    assert.equal(t1[1].bgType, 1);
    assert.equal(t1[3].bgType, 4);
    assert.equal(t1[4].args[0], 116); // sprite id
    assert.equal(t1[4].args[3], 0); // slot
    const t2 = step(['notifyEffCutEnd', 0], 1032, 'busy', ['text'],
      ['190:effsprite', '65:print', '65:sound']);
    assert.equal(t2[1].text, TEXT1);
    assert.equal(t2[1].speaker, -1);
    step(['advanceText'], 1048, 'busy', ['printbox'], ['69:print-window']);
    step(['resolvePrintBox'], 1064, 'busy', ['effdelay'], ['190:effsprite', '195:effdelay']);
    const t5 = step(['notifyEffCutEnd', 0], 1080, 'busy', ['text'],
      ['190:effsprite', '65:print', '65:sound']);
    assert.equal(t5[1].text, TEXT2);
    const t6 = step(['advanceText'], 1096, 'busy', ['text'], ['65:print', '65:sound']);
    assert.equal(t6[0].text, TEXT3);
    step(['advanceText'], 1112, 'busy', ['printbox'], ['69:print-window']);
    step(['resolvePrintBox'], 1128, 'busy', ['effdelay'], ['190:effsprite', '195:effdelay']);
    step(['notifyEffCutEnd', 0], 1144, 'busy', ['printbox'],
      ['191:effsprite-del', '63:print-bg', '69:print-window']);
    const t10 = step(['resolvePrintBox'], 1160, 'done', [], ['112:popup']);
    assert.equal(t10[0].popupId, 102);
    assert.equal(t10[0].shown, false); // flag 0: fetch only, sync
    assert.equal(t10[0].kind, 4);
    assert.equal(t10[0].fetchKind, 3);
    const fin = s.state();
    assert.equal(fin.state, 1);
    assert.equal(fin.finishedBlock, 1);
    assert.equal(fin.localsDepth, 0);
  });
});

// ---- calls, jumps, frames ----
// op22 assign: [u16 dest, u16 subop, u32 B]; op39 = B passthrough.
const assign = (dest, value, extra = {}) => ({
  op: 22, args: patchArgs([[0, 'u16', dest], [2, 'u16', 39], [4, 'u32', value]]), ...extra,
});
describe('calls and jumps', () => {
  const mk = (blocks) => createRoP5Session({
    chunks: new Map([[1, realChunk(1)], [3, buildChunk(blocks)]]),
    gameState: sweepStub(),
  });
  it('op3 calls, inherits a frame, returns, balances', () => {
    const s = mk([
      {
        id: 1510,
        cmds: [
          assign(5, 7),
          { op: 3, args: u32le(1511) },
          // glob6 = glob5 + 1 via op20 (A indirect idx 5, B direct 1).
          {
            op: 20,
            args: patchArgs([[0, 'u16', 6], [2, 'u16', 1], [4, 'u32', 5], [8, 'u32', 1]]),
            f4: 4,
          },
          // glob7 = caller-local[2] + 0 (callee's 99 must not leak).
          {
            op: 20,
            args: patchArgs([[0, 'u16', 7], [2, 'u16', 1], [4, 'u32', 2], [8, 'u32', 0]]),
            f4: 4,
            f5: 4,
          },
          { op: 2 },
        ],
      },
      {
        id: 1511,
        cmds: [
          assign(2, 99, { f5: 1 }), // local[2] = 99 (callee frame)
          { op: 2 },
        ],
      },
    ]);
    s.fireBlock(1510);
    const st = s.tick(1000);
    assert.equal(st.state, 'done');
    assert.equal(s.readVar(0, 5), 7);
    assert.equal(s.readVar(0, 6), 8);
    assert.equal(s.readVar(0, 7), 0); // caller frame never saw 99
    assert.equal(s.state().localsDepth, 0); // callee frame popped
    assert.throws(() => s.readVar(1, 2), /local-bank-empty/);
    assert.equal(s.state().finishedBlock, 1510);
  });
  it('op3 miss skips and the stale push re-runs post-call code', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const s = mk([{
        id: 1512,
        cmds: [
          { op: 3, args: u32le(9999) },
          { op: 39, args: [5, 0, 0, 0] },
          { op: 2 },
        ],
      }]);
      s.fireBlock(1512);
      const st = s.tick(1000);
      assert.equal(st.state, 'done');
      // Marker runs twice: once via skip, once via the stale return.
      assert.deepEqual(
        s.takeEvents().map((e) => `${e.op}:${e.k}:${e.color}`),
        ['39:text-color:5', '39:text-color:5'],
      );
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });
  it('op4 jumps without pushing; miss terminates silently', () => {
    const s = mk([
      { id: 1520, cmds: [assign(5, 1), { op: 4, args: u32le(1521) }, assign(5, 2), { op: 2 }] },
      { id: 1521, cmds: [assign(5, 3), { op: 2 }] },
    ]);
    s.fireBlock(1520);
    assert.equal(s.tick(1000).state, 'done');
    assert.equal(s.readVar(0, 5), 3); // the =2 assign was skipped
    assert.equal(s.state().finishedBlock, 1521); // completion transferred
    assert.equal(s.state().localsDepth, 0);
    const t = mk([{
      id: 1522,
      cmds: [{ op: 4, args: u32le(9999) }, { op: 39, args: [5, 0, 0, 0] }, { op: 2 }],
    }]);
    t.fireBlock(1522);
    assert.equal(t.tick(1000).state, 'done');
    assert.deepEqual(t.takeEvents(), []); // post-jump code never runs
  });
  it('op5 jumps like op4; op3 argc/fwd guards throw', () => {
    const s = mk([
      { id: 1524, cmds: [assign(5, 1), { op: 5, args: u32le(1521) }, assign(5, 2), { op: 2 }] },
      { id: 1521, cmds: [assign(5, 3), { op: 2 }] },
    ]);
    s.fireBlock(1524);
    assert.equal(s.tick(1000).state, 'done');
    assert.equal(s.readVar(0, 5), 3);
    const a = mk([{
      id: 1526, cmds: [{ op: 3, args: u32le(1521), argc: 2 }, { op: 2 }],
    }]);
    a.fireBlock(1526);
    assert.throws(() => a.tick(1000), /op3-extra-args/);
    const f = mk([{
      id: 1527, cmds: [{ op: 3, args: [...u32le(1521), 9, 9, 9, 9] }, { op: 2 }],
    }]);
    f.fireBlock(1527);
    assert.throws(() => f.tick(1000), /op3-extra-fwd/);
  });
  it('cross-chunk call enters, parks, resumes, returns', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [2, realChunk(2)], [3, buildChunk([
        { id: 1525, cmds: [{ op: 3, args: u32le(1001) }, { op: 39, args: [9, 0, 0, 0] }, { op: 2 }] },
      ])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1525);
    let guard = 0;
    for (;;) {
      const st = s.tick(1000 + guard * 16);
      for (const w of st.waits) {
        if (w === 'printbox') s.resolvePrintBox();
        else if (w === 'effdelay') s.notifyEffCutEnd(0);
        else if (w === 'text') s.advanceText();
        else throw new Error(`unexpected wait ${w}`);
      }
      if (++guard > 30) throw new Error('walk did not finish');
      if (st.state === 'done') break;
    }
    const evs = s.takeEvents().map((e) => `${e.op}:${e.k}`);
    assert.ok(evs.includes('65:print'));
    assert.deepEqual(evs.slice(-2), ['112:popup', '39:text-color']); // return resumes caller
    assert.equal(s.state().finishedBlock, 1525);
    assert.equal(s.state().localsDepth, 0);
  });
});

// ---- branches ----
describe('branches', () => {
  const mk = (cmds, id = 1540) => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id, cmds }])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(id);
    return s;
  };
  // op21 compare: [u16 A, u16 subop, u16 B].
  const cmp = (a, subop, b, extra = {}) => ({
    op: 21, args: patchArgs([[0, 'u16', a], [2, 'u16', subop], [4, 'u16', b]]), ...extra,
  });
  const colors = (s) => s.takeEvents().filter((e) => e.op === 39).map((e) => e.color);
  it('if true falls through; if false skips to endif', () => {
    const t = mk([cmp(5, 22, 5), { op: 13, args: u16le(7) }, { op: 39, args: [5, 0, 0, 0] }, { op: 7, args: u16le(7) }, { op: 2 }]);
    assert.equal(t.tick(1000).state, 'done');
    assert.deepEqual(colors(t), [5]);
    const f = mk([cmp(5, 22, 6), { op: 13, args: u16le(7) }, { op: 39, args: [5, 0, 0, 0] }, { op: 7, args: u16le(7) }, { op: 2 }], 1541);
    assert.equal(f.tick(1000).state, 'done');
    assert.deepEqual(colors(f), []);
  });
  it('elif chain takes the true branch; else takes the remainder', () => {
    // op10/op11: [u16 id@8, u16 A@10, u16 subop@12, u16 B@14].
    const ifCmp = (id, a, subop, b) => ({
      op: 10, args: patchArgs([[0, 'u16', id], [2, 'u16', a], [4, 'u16', subop], [6, 'u16', b]]),
    });
    const elif = (id, a, subop, b) => ({
      op: 11, args: patchArgs([[0, 'u16', id], [2, 'u16', a], [4, 'u16', subop], [6, 'u16', b]]),
    });
    const s = mk([
      cmp(0, 22, 1), // TF=false (unused; op10 compares inline)
      ifCmp(9, 0, 22, 1), // false
      { op: 39, args: [1, 0, 0, 0] },
      elif(9, 2, 22, 2), // true
      { op: 39, args: [6, 0, 0, 0] },
      { op: 7, args: u16le(9) },
      { op: 2 },
    ], 1542);
    assert.equal(s.tick(1000).state, 'done');
    assert.deepEqual(colors(s), [6]);
    const e = mk([
      ifCmp(8, 0, 22, 1), // false
      { op: 39, args: [1, 0, 0, 0] },
      elif(8, 0, 22, 1), // false: scan continues
      { op: 6, args: u16le(8) }, // else: take
      { op: 39, args: [7, 0, 0, 0] },
      { op: 7, args: u16le(8) },
      { op: 2 },
    ], 1543);
    assert.equal(e.tick(1000).state, 'done');
    assert.deepEqual(colors(e), [7]);
  });
  it('executed else skips to endif; goto forward/backward/dir2', () => {
    const s = mk([
      cmp(1, 22, 1), { op: 13, args: u16le(5) },
      { op: 39, args: [1, 0, 0, 0] },
      { op: 6, args: u16le(5) },
      { op: 39, args: [2, 0, 0, 0] },
      { op: 7, args: u16le(5) },
      { op: 2 },
    ], 1544);
    assert.equal(s.tick(1000).state, 'done');
    assert.deepEqual(colors(s), [1]);
    const g = mk([
      { op: 16, args: [0, 3] },
      { op: 39, args: [1, 0, 0, 0] },
      { op: 17, args: [3, 0, 0, 0] },
      { op: 39, args: [2, 0, 0, 0] },
      { op: 2 },
    ], 1545);
    assert.equal(g.tick(1000).state, 'done');
    assert.deepEqual(colors(g), [2]);
    // Backward loop with TF exit: glob0 counts 1..3.
    const loop = mk([
      { op: 17, args: [9, 0, 0, 0] },
      { op: 22, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1], [4, 'u32', 1]]), f4: 1 },
      cmp(0, 24, 3, { f4: 1 }),
      { op: 8, args: [1, 9] },
      { op: 2 },
    ], 1546);
    assert.equal(loop.tick(1000).state, 'done');
    assert.equal(loop.readVar(0, 0), 3);
    const d2 = mk([{ op: 16, args: [5, 0] }, { op: 39, args: [1, 0, 0, 0] }, { op: 2 }], 1547);
    assert.equal(d2.tick(1000).state, 'done');
    assert.deepEqual(colors(d2), [1]);
  });
  it('branch errors throw loudly', () => {
    const miss = mk([{ op: 16, args: [0, 99] }, { op: 2 }], 1550);
    assert.throws(() => miss.tick(1000), /goto-label-missing/);
    const boob = mk([{ op: 16, args: [1, 99] }, { op: 2 }], 1551);
    assert.throws(() => boob.tick(1000), /goto-backward-oob/);
    const scan = mk([cmp(0, 22, 1), { op: 13, args: u16le(77) }, { op: 2 }], 1552);
    assert.throws(() => scan.tick(1000), /if-scan-oob/);
  });
});

// ---- numerics, compares, rand ----
describe('numeric table', () => {
  // op20: [u16 dest, u16 subop, u32 A, u32 B].
  const num = (dest, subop, a, b) => ({
    op: 20, args: patchArgs([[0, 'u16', dest], [2, 'u16', subop], [4, 'u32', a], [8, 'u32', b]]),
  });
  it('covers every sub-op incl. edges and the {0,0} default', () => {
    const cmds = [
      num(0, 1, 10, 4), // 14
      num(1, 2, 10, 4), // 6
      num(2, 3, 6, 7), // 42
      num(3, 4, 7, 2), // 3
      num(4, 4, 7, 0), // div0 -> 1
      num(5, 4, -7, 2), // -3 (C truncation)
      num(6, 5, 12, 10), // 8
      num(7, 6, 12, 10), // 14
      num(8, 7, 0, 0), // ~0 = -1
      num(9, 8, 12, 10), // 6
      num(10, 9, 5, 0), // 0
      num(11, 9, 5, 2), // 1
      num(12, 10, 0, 0), // 0
      num(13, 10, 0, 3), // 1
      num(14, 11, 0, 0), // 1
      num(15, 11, 0, 4), // 0
      num(16, 12, 1, 8), // 256
      num(17, 12, 1, 32), // ARM: 0
      num(18, 13, -256, 4), // -16
      num(19, 13, -256, 40), // ARM: -1
      num(20, 13, 256, 40), // ARM: 0
      num(21, 14, 7, 3), // 1
      num(22, 14, 7, 0), // mod0 -> 0
      num(23, 15, 9, 9), // default -> 0
      num(24, 0, 9, 9), // default -> 0
      num(25, 40, 9, 9), // default -> 0
      num(26, 30, 1, 2), // alias add -> 3
      num(27, 31, 5, 8), // alias sub -> -3
      num(28, 32, 3, 9), // alias mul -> 27
      num(29, 33, 7, 0), // B0->1: 7
      num(30, 39, 111, 222), // copy B -> 222
      num(31, 34, 12, 10), // alias and -> 8
      { op: 2 },
    ];
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1560, cmds }])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1560);
    assert.equal(s.tick(1000).state, 'done');
    assert.deepEqual(
      Array.from({ length: 32 }, (_, i) => s.readVar(0, i)),
      [14, 6, 42, 3, 1, -3, 8, 14, -1, 6, 0, 1, 0, 1, 1, 0, 256, 0,
        -16, -1, 0, 1, 0, 0, 0, 0, 3, -3, 27, 7, 222, 8],
    );
  });
  it('covers aliases 35-38 and op22 indirect forms', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([
        {
          id: 1561,
          cmds: [
            num(0, 35, 12, 10), // 14
            num(1, 36, 1, 8), // 256
            num(2, 37, -256, 4), // -16
            num(3, 38, 7, 0), // 0
            { op: 2 },
          ],
        },
        {
          id: 1562,
          cmds: [
            assign(0, 123),
            // B indirect: glob4 = A(dest=4) + var[0].
            {
              op: 22,
              args: patchArgs([[0, 'u16', 4], [2, 'u16', 1], [4, 'u32', 0]]),
              f4: 4,
            },
            { op: 22, args: patchArgs([[0, 'u16', 0], [2, 'u16', 15], [4, 'u32', 0]]) },
            assign(1, 100),
            // Read-modify-write: glob1 = var[1] + 23.
            {
              op: 22,
              args: patchArgs([[0, 'u16', 1], [2, 'u16', 1], [4, 'u32', 23]]),
              f4: 1,
            },
            // A = dest index as value: glob2 = 2 + 5.
            { op: 22, args: patchArgs([[0, 'u16', 2], [2, 'u16', 1], [4, 'u32', 5]]) },
            assign(3, 55, { f5: 1 }), // local dest
            { op: 2 },
          ],
        },
      ])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1561);
    assert.equal(s.tick(1000).state, 'done');
    assert.deepEqual([0, 1, 2, 3].map((i) => s.readVar(0, i)), [14, 256, -16, 0]);
    s.fireBlock(1562);
    assert.equal(s.tick(1016).state, 'done');
    assert.equal(s.readVar(0, 0), 0); // sub-op 15 zeroed it
    assert.equal(s.readVar(0, 1), 123);
    assert.equal(s.readVar(0, 2), 7);
    assert.equal(s.readVar(0, 3), 0);
    assert.equal(s.readVar(0, 4), 127);
  });
});

describe('compare table', () => {
  it('covers every predicate incl. indirect negatives', () => {
    const cases = [
      [5, 5, 5, true], [5, 6, 6, true], [5, 8, 3, true], [5, 8, 5, false],
      [1, 9, 2, true], [0, 9, 2, false], [0, 10, 0, false], [0, 10, 3, true],
      [0, 11, 0, true], [0, 11, 4, false], [1, 12, 8, true], [1, 12, 32, false],
      [1, 13, 40, false], [5, 20, 3, true], [5, 20, 5, false],
      [5, 21, 5, true], [5, 21, 6, false], [5, 22, 5, true], [5, 22, 6, false],
      [5, 23, 5, true], [5, 23, 4, false], [5, 24, 6, true], [5, 24, 5, false],
      [5, 25, 6, true], [5, 25, 5, false], [5, 7, 5, false], [5, 14, 5, false],
      [5, 0, 5, false], [5, 30, 5, false],
    ];
    // Each case records TF into var[7] IN-block (GotoIfTF + MOV): the
    // engine's Push snapshots [script+8..+0x20] incl. the TF word
    // (copy @0x1d7b58) and ReturnFromBL restores it, so post-tick tf
    // is the PRE-FIRE value, never the block's last compare.
    const L1 = 41;
    const L2 = 42;
    const mov7 = (v) => ({
      op: 20,
      args: patchArgs([[0, 'u16', 7], [2, 'u16', 39], [4, 'u32', 0], [8, 'u32', v]]),
    });
    const rec = (cmp) => [
      cmp,
      { op: 8, args: patchArgs([[0, 'u8', 0], [1, 'u8', L1]]) },
      mov7(0),
      { op: 16, args: patchArgs([[0, 'u8', 0], [1, 'u8', L2]]) },
      { op: 17, args: [L1] },
      mov7(1),
      { op: 17, args: [L2] },
      { op: 2 },
    ];
    const blocks = [
      { id: 1570, cmds: [{ op: 20, args: patchArgs([[0, 'u16', 9], [2, 'u16', 2], [4, 'u32', 0], [8, 'u32', 256]]) }, { op: 2 }] },
      ...cases.map(([a, subop, b], i) => ({
        id: 1571 + i,
        cmds: rec({ op: 21, args: patchArgs([[0, 'u16', a], [2, 'u16', subop], [4, 'u16', b]]) }),
      })),
      {
        id: 1600,
        cmds: rec({ op: 21, args: patchArgs([[0, 'u16', 9], [2, 'u16', 24], [4, 'u16', 0]]), f4: 1 }),
      },
      {
        id: 1601,
        cmds: rec({ op: 21, args: patchArgs([[0, 'u16', 0], [2, 'u16', 20], [4, 'u16', 9]]), f4: 4 }),
      },
    ];
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk(blocks)]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1570);
    assert.equal(s.tick(1000).state, 'done');
    assert.equal(s.readVar(0, 9), -256);
    cases.forEach(([a, subop, b, want], i) => {
      s.fireBlock(1571 + i);
      assert.equal(s.tick(1016 + i).state, 'done');
      assert.equal(s.readVar(0, 7), want ? 1 : 0, `compare(${a},${subop},${b})`);
    });
    s.fireBlock(1600); // var[9](-256) < 0
    assert.equal(s.tick(2000).state, 'done');
    assert.equal(s.readVar(0, 7), 1);
    s.fireBlock(1601); // 0 > var[9](-256)
    assert.equal(s.tick(2016).state, 'done');
    assert.equal(s.readVar(0, 7), 1);
    assert.equal(s.state().tf, false); // ReturnFromBL restored pre-fire TF
  });
});

describe('rand', () => {
  it('op15 writes RandN; op14 gates TF on r % a', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1610,
        cmds: [
          { op: 15, args: patchArgs([[0, 'u16', 4], [2, 'u16', 10]]) },
          { op: 15, args: patchArgs([[0, 'u16', 5], [2, 'u16', 0]]) },
          { op: 14, args: patchArgs([[0, 'u16', 2], [2, 'u16', 0], [4, 'u16', 0]]) },
          { op: 39, args: [11, 0, 0, 0] },
          { op: 7, args: u16le(2) },
          { op: 14, args: patchArgs([[0, 'u16', 1], [2, 'u16', 5], [4, 'u16', 3]]) },
          { op: 39, args: [12, 0, 0, 0] },
          { op: 7, args: u16le(1) },
          { op: 2 },
        ],
      }])]]),
      gameState: sweepStub(),
      rng: () => 7,
    });
    s.fireBlock(1610);
    assert.equal(s.tick(1000).state, 'done');
    assert.equal(s.readVar(0, 4), 7); // 7 % 10
    assert.equal(s.readVar(0, 5), 0); // n = 0 guard
    // First if took (0 <= 7 % 1); second skipped (3 <= 7 % 5 = 2 is false).
    assert.deepEqual(
      s.takeEvents().filter((e) => e.op === 39).map((e) => e.color),
      [11],
    );
  });
});

// ============================================================================
// Round N (P5-N): chapter-1 opcode coverage + the published dialogue surface.
// Census: tests/fixtures/rop5-vm/chapter1.json (regen-reachable.mjs walks the
// call/branch graph from New Game — boot block 1 + the file-1 band — over the
// real corpus; never sampling). Refusal labels: vm.js ROP5_VM_UNIMPLEMENTED.
// ============================================================================

const chapterFixture = JSON.parse(fs.readFileSync(
  path.join(fix, 'chapter1.json'), 'utf8',
));
// Continuation census (P5-Q): tests/fixtures/rop5-vm/chapter2.json
// (regen-reachable2.mjs walks the same call/branch graph over the story past
// chapter 1 — every episode controller 3000+ and its op3 scene band plus every
// op83 clear block, each cited by id). Q-progress §1b/§2.
const chapter2Fixture = JSON.parse(fs.readFileSync(
  path.join(fix, 'chapter2.json'), 'utf8',
));

// Every wait kind the session can park on, with its release (verbs) or the
// fact it is tick-driven. Used by the end-to-end walks below.
const releaseWait = (s, kind) => {
  switch (kind) {
    case 'text': s.advanceText(); return;
    case 'printbox': s.resolvePrintBox(); return;
    case 'effdelay': for (const sl of [0, 1, 2]) s.notifyEffCutEnd(sl); return;
    case 'popup': s.closePopup(); s.resolveSwitch(); return;
    case 'network': s.resolveNet(); return;
    case 'switch': s.resolveSwitch(); return;
    case 'delay-frames': case 'delay-ms': return; // tick-driven
    default: {
      // Every other park releases by its OWN published verb (ROP5_VM_WAITS):
      // the host answers the engine's wait with the engine's own release call,
      // never a bespoke guess. qte/fight/obj/inquiry/subs/... all land here.
      const verb = ROP5_VM_WAITS[kind];
      if (verb && typeof s[verb] === 'function') { s[verb](); return; }
      throw new Error(`no release for wait kind ${kind}`);
    }
  }
};
// Drive a block to done, releasing every park it reports; throws on an
// unknown wait (so a new park kind can never hide as a silent pass).
const driveToDone = (s, startMs = 1000, cap = 400) => {
  let now = startMs;
  for (let guard = 0; guard < cap; guard++) {
    const st = s.tick(now);
    now += 16;
    for (const w of st.waits) releaseWait(s, w);
    if (st.state === 'done') return now;
  }
  throw new Error(`walk did not finish (last block ${s.state().block})`);
};

// The stub as of round J (before the P5-N goal/char queries): used to prove
// the new reads FAIL CLOSED by name instead of guessing.
const legacyStub = () => {
  const o = sweepStub();
  for (const k of ['getSwitchGoalIdx', 'getSwitchGoalShown', 'setSwitchGoalShown',
    'getGoalRow', 'setSwitchGoalState', 'getSwitchNetGuard', 'startBigGoalIdx',
    'getTalkCharBefMotData']) delete o[k];
  return o;
};

describe('chapter-1 reachability census (chapter1.json)', () => {
  it('walks the real bytes: 187 seeds -> 257 blocks, 4451 cmds, 101 ops', () => {
    assert.equal(chapterFixture.meta.seeds, 187); // block 1 + file-1 band
    assert.equal(chapterFixture.meta.blocksReached, 257);
    assert.equal(chapterFixture.meta.totalCmds, 4451);
    assert.equal(chapterFixture.rank.length, 101);
    assert.equal(chapterFixture.meta.edgesIndirect, 0); // every call target static
  });
  it('no chapter-1 reachable opcode is refused', () => {
    // Move-back: if a future census lists a refused op here, implement it from
    // its handler before shipping the scene that reaches it (see N-vm2.md §1).
    assert.deepEqual(chapterFixture.refusedReachable, []);
  });
  it('coverage.json refused set == ROP5_VM_UNIMPLEMENTED (second transcription)', () => {
    // ops 61 (InitVars3 @0x110c35) and 259 (GetSwitchExtra @0x113a74) are
    // implemented in vm-session; the stale fixture still lists them refused.
    const fromFixture = Object.entries(coverageFixture.ops)
      .filter(([, e]) => e.status === 'refused').map(([op]) => Number(op))
      .filter((op) => op !== 61 && op !== 259).sort((a, b) => a - b);
    const fromVm = Object.keys(ROP5_VM_UNIMPLEMENTED).map(Number).sort((a, b) => a - b);
    assert.deepEqual(fromFixture, fromVm);
  });
  it('the first-meeting rank starts at the boot block and meets op255 at 1002', () => {
    const r = chapterFixture.rank;
    assert.equal(r[0].op, 1); // block marker in block 1
    assert.equal(r[0].firstSeed, 1);
    const byOp = new Map(r.map((e) => [e.op, e]));
    // Death/ending ops the player meets inside the first scenes (block 1002
    // op3->1102): op255 SetGameOverRetryPop first at seed 1002 depth 1.
    assert.equal(byOp.get(255).firstSeed, 1002);
    assert.equal(byOp.get(255).firstDepth, 1);
    assert.equal(byOp.get(140).status, 'implemented'); // was refused pre-round-N
    for (const op of [140, 142, 143, 150, 152, 158, 159, 160, 163,
      236, 238, 255, 256]) {
      assert.equal(byOp.get(op)?.status, 'implemented', `op ${op}`);
      assert.ok(!ROP5_VM_UNIMPLEMENTED[op], `op ${op} still refused`);
    }
  });
});

describe('continuation reachability census (chapter2.json, P5-Q)', () => {
  it('walks the real bytes past chapter 1 into the next episodes', () => {
    // regen-reachable2.mjs seeds every episode controller >= 3000, its op3
    // scene band, and every op83 clear block (nodes 0..15) — never a sample.
    assert.ok(chapter2Fixture.meta.seeds > 300, `seeds ${chapter2Fixture.meta.seeds}`);
    assert.ok(chapter2Fixture.meta.blocksReached > 800);
    assert.ok(chapter2Fixture.rank.length > 100, `${chapter2Fixture.rank.length} reachable ops`);
    assert.equal(chapter2Fixture.meta.edgesIndirect, 0);
    // every op83 clear block is cited with the node it marks cleared (§1b)
    const clearByNode = new Map(chapter2Fixture.meta.clearBlocks.map((c) => [c.node, c.block]));
    for (const node of [0, 1, 2, 3, 15]) {
      assert.ok(clearByNode.has(node), `node ${node} has a cited op83 clear block`);
    }
    assert.equal(clearByNode.get(0), 3015);
    assert.equal(clearByNode.get(1), 8002);
  });
  it('the ops P5-Q implemented are dispatched and the strong ones are REACHED here', () => {
    // op186 (dead screen) and op235 (big goal) are inside the near-continuation
    // call/branch closure; op146/148/153 are corpus-reachable via the map-event
    // RunEventScript leg (not the static call graph). All five are now
    // dispatched (not refused) in vm.js — the point of the round.
    const byOp = new Map(chapter2Fixture.rank.map((e) => [e.op, e]));
    for (const op of [186, 235]) {
      assert.ok(byOp.has(op), `op ${op} reached on the continuation path`);
      assert.equal(byOp.get(op).status, 'implemented');
    }
    for (const op of [146, 148, 153, 186, 235]) {
      assert.ok(!ROP5_VM_UNIMPLEMENTED[op], `op ${op} still refused in vm.js`);
    }
  });
  it('no continuation-reachable opcode is refused (move-back list is empty)', () => {
    // Move-back: these are the continuation ops still dispatched as refused.
    // [p5-BA] settled 155 and 196 (round BA, `.analysis/rop5/audit/BA-seams.md`
    // §3). [p5-CA] RELEASED 247 ActivateFlashLight (wait kind `flashlight`).
    // [p5-S01] P5-C06 RELEASED 241 StartMontage with the other six minigame
    // launchers (cases @0x113580/@0x11361e/@0x113676 + tbh polls @0x11044e-72,
    // wait kinds `minigame-*`, per-game resolve verbs): op241 now PARKS on
    // `minigame-montage` instead of throwing; (P5-C07/G-MG-1) the form-39
    // controller (ui/rop5/mg-montage.js, Yes vector 00 04 03 00 01 read
    // directly from .rodata @0x27d9ad) drives that park.
    assert.deepEqual(chapter2Fixture.refusedReachable, []);
    assert.ok(!ROP5_VM_UNIMPLEMENTED[241], 'op 241 still refused in vm.js');
  });
  it('op93 is implemented (round W): shake leg + PlayVib leg, nothing throws', () => {
    // Bytes: case @0x11137c — u16@8/u16@10 shared-gate halfwords; SetShake
    // @0x10cf10 (VM publishes `field-shake` {on: u16@8==1, amp: s16}); the
    // s16(u16@8)==1 arm (@0x1113c0-c4) tail-calls PlayVib(1, 0x1f4, 0)
    // @0x10e79c -> audio {k:'vib',mode:1,p0:500,p1:0}; other arg0 -> null.
    const byOp = new Map(chapter2Fixture.rank.map((e) => [e.op, e]));
    assert.equal(byOp.get(93).status, 'implemented', 'dispatched (not refused)');
    assert.ok(byOp.get(93).count > 400, `op93 is common on the continuation (${byOp.get(93).count})`);
    const mk93 = (a0, a1) => {
      const s = sweepSession(buildChunk([{
        id: 1611,
        cmds: [{ op: 93, args: patchArgs([[0, 'u16', a0], [2, 'u16', a1]]) }, { op: 2 }],
      }]));
      s.fireBlock(1611);
      return s;
    };
    const on = mk93(1, 503);
    assert.equal(on.tick(1000).state, 'done'); // no throw out of tick()
    assert.deepEqual(
      on.takeEvents().map((e) => [e.k, e.on, e.amp, e.audio]),
      [
        ['field-shake', true, 503, undefined],
        ['sound', undefined, undefined, { k: 'vib', mode: 1, p0: 500, p1: 0 }],
      ],
    );
    const off = mk93(0, 0);
    assert.equal(off.tick(1000).state, 'done');
    assert.deepEqual(
      off.takeEvents().map((e) => [e.k, e.on, e.amp, e.audio]),
      [['field-shake', false, 0, undefined], ['sound', undefined, undefined, null]],
    );
  });
});

// ---- F2 proof (round W): no reachable census opcode throws out of tick() ----
// Sweeps EVERY block of both reachable closures (chapter1.json +
// chapter2.json `blocks`) with the full query stub, releasing parks through
// the published verbs; the ONLY tolerated throws are the declared refusals
// (unknown-opcode:<op> for ops with status refused — none reachable since
// [p5-S01] released 241; chapter 1 has none). Any other throw is the F2 class.
describe('reachable census no-throw sweep (tick() crash proof)', () => {
  const refusedOps = new Set([
    ...chapterFixture.refusedReachable, ...chapter2Fixture.refusedReachable,
  ]);
  const refusalRe = new RegExp(`^rop5 vm: unknown-opcode:(?:${[...refusedOps].join('|') || '(?!)'}):`);
  it('drives every reachable block without an undeclared throw', () => {
    const allBlocks = [...new Set([
      ...chapterFixture.blocks, ...chapter2Fixture.blocks,
    ])].sort((a, b) => a - b);
    assert.ok(allBlocks.length > 1000, `census blocks ${allBlocks.length}`);
    const chunkMap = new Map();
    for (let i = 1; i < smeta.length; i++) chunkMap.set(i, realChunk(i));
    const mkS = () => createRoP5Session({
      chunks: chunkMap, gameState: sweepStub(), rng: () => 1,
    });
    // Park release for the sweep: published verbs only; `choice` needs an
    // index (releaseWait's generic path would fail `bad-choice:undefined`).
    const releaseAll = (sess) => {
      for (const w of sess.waits()) {
        if (w === 'choice') { sess.answerChoice(0); continue; }
        releaseWait(sess, w);
      }
      sess.resolveNet(); // offline net stub answers every request same-frame
      sess.resolveSwitch();
    };
    let s = mkS();
    const refused = new Map(); // op -> sample block
    for (const id of allBlocks) {
      let now = 1000;
      try {
        s.fireBlock(id);
        for (let guard = 0; guard < 80; guard++) {
          const st = s.tick(now);
          now += 16;
          releaseAll(s);
          if (st.state === 'done') break;
        }
      } catch (e) {
        if (!refusalRe.test(e.message)) {
          throw new Error(`block ${id}: UNDECLARED throw out of tick(): ${e.message}`);
        }
        const op = Number(/^rop5 vm: unknown-opcode:(\d+):/.exec(e.message)[1]);
        if (!refused.has(op)) refused.set(op, id);
        s = mkS(); // a refusal poisons the cursor: resume on a fresh session
      }
    }
    // Every throw seen was a DECLARED refusal (any undeclared one already
    // failed the sweep by throwing out of this test).
    assert.ok([...refused.keys()].every((op) => refusedOps.has(op)));
  });
});

describe('refusal paths (still-unimplemented ops, with handler names)', () => {
  // Move-back rule: a refusal is valid only while chapter1.json keeps
  // refusedReachable empty for its op. Regen: node
  // tests/fixtures/rop5-vm/regen-reachable.mjs
  it('every refused op throws unknown-opcode:<op>:<handler>', () => {
    const chunk3 = buildChunk([{
      id: 1620,
      cmds: Object.keys(ROP5_VM_UNIMPLEMENTED).map((op) => ({ op: Number(op) }))
        .concat([{ op: 2 }]),
    }]);
    for (const opStr of Object.keys(ROP5_VM_UNIMPLEMENTED)) {
      const op = Number(opStr);
      const s = sweepSession(buildChunk([{ id: 1620, cmds: [{ op }, { op: 2 }] }]));
      s.fireBlock(1620);
      assert.throws(() => s.tick(1000), new RegExp(`unknown-opcode:${op}:`),
        `op ${op} (${ROP5_VM_UNIMPLEMENTED[op]})`);
    }
  });
});

describe('QTE parks (ops 140-143, 145; case @0x111f6b/@0x11201c)', () => {
  // Real bytes: op140 [50,10,274,275,119] (block 92270), op142 [50,272,273,-1]
  // (block 100007, u32@16 = 0xFFFFFFFF -> sxth), op143 [100,1,324,329,126]
  // (block 26370).
  const mk1 = (cmds, extra = {}) => {
    const chunk3 = buildChunk([{ id: 1630, cmds }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: { ...sweepStub(), ...extra },
      rng: () => 1,
    });
    s.fireBlock(1630);
    return s;
  };
  it('op140 parks on qte and releases via resolveQTE (real args)', () => {
    const s = mk1([
      { op: 140, args: patchArgs([[0, 'u16', 50], [2, 'u16', 10], [4, 'u16', 274], [6, 'u16', 275], [8, 'u32', 119]]) },
      { op: 2 },
    ]);
    const st = s.tick(1000);
    assert.equal(st.state, 'busy');
    assert.deepEqual(st.waits, ['qte']);
    assert.deepEqual(
      s.takeEvents().map((e) => [e.op, e.k, e.name, e.args]),
      [[140, 'qte', 'RunQTE_Rush', [50, 10, 274, 275, 119]]],
    );
    s.resolveQTE();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('[p5-S13] the QTE cases call the host singleton: activation inside the case, the poll IS gs.procQte()', () => {
    const calls = [];
    let answer = 0;
    const s = mk1([
      { op: 106 },
      { op: 144, args: patchArgs([[0, 'u32', 4], [4, 'u16', 278], [6, 'u16', 279], [8, 'u32', 0xffffffff]]) },
      { op: 145, args: patchArgs([[0, 'u16', 200], [2, 'u16', 35], [4, 'u16', 45], [6, 'u16', 5], [8, 'u32', 121]]) },
      { op: 145, args: patchArgs([[0, 'u16', 200], [2, 'u16', 45], [4, 'u16', 85], [6, 'u16', 40], [8, 'u32', 120]]) },
      { op: 107 },
      { op: 2 },
    ], {
      qteActivate: (op, args) => { calls.push(['act', op, [...args]]); return 1; },
      procQte: () => { calls.push(['proc']); return answer; },
      qteActive: () => answer === 0,
    });
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['qte']);
    assert.deepEqual(calls, [
      ['act', 144, [4, 278, 279, -1]], ['act', 145, [200, 35, 45, 5, 121]], ['act', 145, [200, 45, 85, 40, 120]],
    ], 'RunQTE_MiniRush @0x149518 / AddQTE_MiniTab @0x1494cc run inside their cases');
    assert.equal(s.vmInGameState().qteActive, true, 'the host byte [qte+0x10] answers');
    const ev144 = s.takeEvents().find((e) => e.op === 144);
    assert.deepEqual([ev144.k, ev144.kind, ev144.win, ev144.lose], ['qte', 'mini-rush', 278, 279]);
    calls.length = 0;
    assert.equal(s.tick(1016).state, 'busy');
    assert.deepEqual(calls, [['proc'], ['proc']], 'one Update per op145 slot; op144 is sync (tbh default @0x110522)');
    answer = 1;
    assert.equal(s.tick(1032).state, 'done');
    assert.equal(s.vmInGameState().qteActive, false);
  });
  it('[p5-S13] op144 is a SYNC StopSkip case: no waiter, the mini-rush armed', () => {
    const s = mk1([
      { op: 144, args: patchArgs([[0, 'u32', 3], [4, 'u16', 282], [6, 'u16', 283], [8, 'u32', 0xffffffff]]) },
      { op: 2 },
    ]);
    s.setSkip(true);
    const st = s.tick(1000);
    assert.equal(st.state, 'done', 'no waiter (tbh default)');
    assert.equal(s.state().skip, false, 'StopSkip @0x11201e');
    assert.deepEqual(s.vmRunnerState().qte.args, [3, 282, 283, -1]);
  });
  it('op141/op145 ride the shared case (release/minitab)', () => {
    for (const [op, name] of [[141, 'RunQTE_Release'], [145, 'AddQTE_MiniTab']]) {
      const s = mk1([{ op, args: patchArgs([[0, 'u16', 1], [2, 'u16', 2], [4, 'u16', 3], [6, 'u16', 4], [8, 'u32', 5]]) }, { op: 2 }]);
      s.tick(1000);
      assert.deepEqual(
        s.takeEvents().map((e) => [e.name, e.args]),
        [[name, [1, 2, 3, 4, 5]]], `op ${op}`,
      );
      s.resolveQTE();
      assert.equal(s.tick(1016).state, 'done');
    }
  });
  it('op142: arg0 u32@8 sxth, t u32@16 -1 -> -1 (real bytes 50,272,273,-1)', () => {
    const s = mk1([
      { op: 142, args: patchArgs([[0, 'u32', 50], [4, 'u16', 272], [6, 'u16', 273], [8, 'u32', -1 >>> 0]]) },
      { op: 2 },
    ]);
    s.tick(1000);
    assert.deepEqual(
      s.takeEvents().map((e) => [e.op, e.name, e.args]),
      [[142, 'RunQTE_Timing', [50, 272, 273, -1]]],
    );
  });
  it('op143: arg1 is s8@10 (real bytes 100,1,324,329,126)', () => {
    const s = mk1([
      { op: 143, args: patchArgs([[0, 'u16', 100], [2, 'u16', 1], [4, 'u16', 324], [6, 'u16', 329], [8, 'u32', 126]]) },
      { op: 2 },
    ]);
    s.tick(1000);
    assert.deepEqual(
      s.takeEvents().map((e) => [e.op, e.name, e.args]),
      [[143, 'RunQTE_Slide', [100, 1, 324, 329, 126]]],
    );
  });
  it('QTE args read from vars with @4.0 shared gate + @5.0 local bank', () => {
    // op22 assigns 7/8/9/10/-3 into globals 0..3 (+1) and local... direct:
    // indices 0,1,2,3,4; assign with sub-op 39 (MOV B).
    const asg = (dest, val) => ({
      op: 22, args: patchArgs([[0, 'u16', dest], [2, 'u16', 39], [4, 'u32', val >>> 0]]),
    });
    const s = mk1([
      asg(0, 7), asg(1, 8), asg(2, 9), asg(3, 10), asg(4, -3),
      {
        op: 140, f4: 1,
        args: patchArgs([[0, 'u16', 0], [2, 'u16', 1], [4, 'u16', 2], [6, 'u16', 3], [8, 'u32', 4]]),
      },
      { op: 2 },
    ]);
    s.tick(1000);
    assert.deepEqual(
      s.takeEvents().filter((e) => e.op === 140).map((e) => e.args),
      [[7, 8, 9, 10, -3]],
    );
    s.resolveQTE();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('QTE ops run StopSkip (op125 delay arms after them, not skipped)', () => {
    const s = mk1([
      { op: 125, args: patchArgs([[0, 'u32', 2]]) }, // arms only when !skip
      { op: 2 },
    ]);
    s.setSkip(true);
    const st = s.tick(1000); // skipped: ProcDelay writes nothing (@0x13f4ee)
    assert.equal(st.state, 'busy'); // waiter installed (thread op)
    assert.equal(s.tick(1016).state, 'done'); // poll done through skip
    const s2 = mk1([
      { op: 140, args: patchArgs([[0, 'u16', 1], [2, 'u16', 1], [4, 'u16', 1], [6, 'u16', 1], [8, 'u32', 1]]) },
      { op: 125, args: patchArgs([[0, 'u32', 2]]) },
      { op: 2 },
    ]);
    s2.setSkip(true);
    const st1 = s2.tick(1000); // op140 clears skip (case head @0x111f6c), parks qte
    assert.deepEqual(st1.waits, ['qte']);
    s2.resolveQTE();
    const st2 = s2.tick(1016); // op125 now runs unskipped: parks delay-frames
    assert.deepEqual(st2.waits, ['delay-frames']);
    let st3 = null;
    for (let i = 0; i < 8; i++) {
      st3 = s2.tick(1032 + i * 16);
      if (st3.state === 'done') break;
    }
    assert.equal(st3.state, 'done');
  });
});

describe('LockPick park (op239 @0x1135c2 -> Run @0x165624, form 36)', () => {
  // [G-MG-2] Shipped launcher witness: block 16031 bytes
  // ef00080c000000030000000026002700 = op239 (row 0, scrA 38, scrB 39).
  const mk239 = (cmds) => {
    const chunk3 = buildChunk([{ id: 1650, cmds }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: { ...sweepStub() },
      rng: () => 1,
    });
    s.fireBlock(1650);
    return s;
  };
  it('op239 is dispatched (no longer refused) and parks on minigame-lockpick', () => {
    assert.equal(ROP5_VM_UNIMPLEMENTED[239], undefined);
    assert.equal(ROP5_VM_WAITS['minigame-lockpick'], 'resolveMinigameLockpick');
    const s = mk239([
      { op: 239, args: patchArgs([[0, 'u32', 0], [4, 'u16', 38], [6, 'u16', 39]]) },
      { op: 2 },
    ]);
    const st = s.tick(1000);
    assert.equal(st.state, 'busy');
    assert.deepEqual(st.waits, ['minigame-lockpick']); // poll @0x11044e
    assert.deepEqual(
      s.takeEvents().filter((e) => e.k === 'minigame')
        .map((e) => [e.op, e.game, e.formId, e.params]),
      [[239, 'lockpick', 36, { p0: 0, p1: 38, p2: 39 }]],
    );
  });
  it('resolveMinigameLockpick(38) releases and fires band-relative (S01 verb)', () => {
    const s = mk239([
      { op: 239, args: patchArgs([[0, 'u32', 0], [4, 'u16', 38], [6, 'u16', 39]]) },
      { op: 2 },
    ]);
    s.tick(1000);
    s.loadDefOffset(100000, false);
    // Form-36 outro fired scrA ([0x110]=[0x108]): the S01 verb runs
    // RunEventScript(38) b3=0 (@0x1654c0) -> band target 100038.
    assert.throws(() => s.resolveMinigameLockpick(38), /unknown-block:100038/);
    assert.equal(s.tick(1016).state, 'done', 'the park released before the fire');
  });
  it('resolveMinigameLockpick(null) releases with no fire (dead-form leg)', () => {
    const s = mk239([
      { op: 239, args: patchArgs([[0, 'u32', 99], [4, 'u16', 38], [6, 'u16', 39]]) },
      { op: 2 },
    ]);
    s.tick(1000);
    s.resolveMinigameLockpick(null); // SetParam SetDead leg: no script fires
    assert.equal(s.tick(1016).state, 'done');
  });
});

describe('inquiry parks (op150 @0x112157, op152 @0x1121e9)', () => {
  it('op150 real bytes (10074,33,480,362,363): text + 4 i16, parks inq-open', () => {
    const chunk3 = buildChunk([{
      id: 1640,
      cmds: [
        { op: 150, args: patchArgs([[4, 'u16', 33], [6, 'u16', 480], [8, 'u16', 362], [10, 'u16', 363]]), texts: { 0: '심문을 이어간다.' } },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1640);
    const st = s.tick(1000);
    assert.equal(st.state, 'busy');
    assert.deepEqual(st.waits, ['inq-open']);
    assert.deepEqual(
      s.takeEvents().map((e) => [e.op, e.k, e.text, e.a, e.b, e.c, e.d]),
      [[150, 'inq-open', '심문을 이어간다.', 33, 480, 362, 363]],
    );
    // [p5-S06] P5-C28: StartInquiry ETimerOn(1, b*1000) — lands PAUSED.
    assert.deepEqual(s.inquiryTimerState(), {
      durationMs: 480000, elapsedMs: 0, remainMs: 480000, paused: true,
    });
    s.resolveInquiryOpen();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op152 real bytes (17,18,19,20,-1,-1,-1): 7 answer slots, parks inq-ans', () => {
    const chunk3 = buildChunk([{
      id: 1641,
      cmds: [
        {
          op: 152,
          args: patchArgs([[0, 'u16', 17], [2, 'u16', 18], [4, 'u16', 19], [6, 'u16', 20],
            [8, 'u16', 0xFFFF], [10, 'u16', 0xFFFF], [12, 'u16', 0xFFFF]]),
        },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1641);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['inq-ans']);
    assert.deepEqual(
      s.takeEvents().map((e) => [e.k, e.answers]),
      [['inq-ans', [17, 18, 19, 20, -1, -1, -1]]],
    );
    s.resolveInquiryAns();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('indirect @4.0 args read var halfwords (engine ldrh+sxth); op150 text refuses when gated', () => {
    const chunk3 = buildChunk([{
      id: 1642,
      cmds: [
        { op: 22, args: patchArgs([[0, 'u16', 5], [2, 'u16', 39], [4, 'u32', 17]]) },
        { op: 22, args: patchArgs([[0, 'u16', 6], [2, 'u16', 39], [4, 'u32', 440]]) },
        {
          op: 152, f4: 1,
          args: patchArgs([[0, 'u16', 5], [2, 'u16', 6], [4, 'u16', 6], [6, 'u16', 5],
            [8, 'u16', 0], [10, 'u16', 0], [12, 'u16', 0]]),
        },
        { op: 150, f4: 1, args: patchArgs([[0, 'u32', 0]]) }, // text behind @4.0
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1642);
    // var[5]=17, var[6]=440 feed the answer slots via the shared gate:
    assert.equal(s.tick(1000).state, 'busy'); // op152 parks inq-ans
    const ev152 = s.takeEvents().find((e) => e.op === 152);
    assert.deepEqual(ev152.answers, [17, 440, 440, 17, 0, 0, 0]);
    s.resolveInquiryAns();
    assert.throws(() => s.tick(1016), /var-text-unproven:op150/);
  });
  it('[p5-S05] P5-C02 resolveInquiryAns carries the SET_26 result via RunEventScript (ExitInquiryAns @0x140c94)', () => {
    const chunk3 = buildChunk([{
      id: 1641,
      cmds: [
        {
          op: 152,
          args: patchArgs([[0, 'u16', 17], [2, 'u16', 18], [4, 'u16', 19], [6, 'u16', 20],
            [8, 'u16', 0xFFFF], [10, 'u16', 0xFFFF], [12, 'u16', 0xFFFF]]),
        },
        { op: 2 },
      ],
    }]);
    const mk = () => createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    let s = mk();
    s.fireBlock(1641);
    s.tick(1000);
    s.loadDefOffset(13000, false);
    // ExitInquiryAns fires RunEventScript(14, b3=0) -> 14 + [0x20] = 13014;
    // chunk 15 is not staged, so the fire is a named unknown-block.
    assert.throws(() => s.resolveInquiryAns(14), /unknown-block:13014/);
    assert.equal(s.tick(1016).state, 'done', 'the park released BEFORE the fire (@0x140c8a then @0x140c94)');
    // the write lock [0x24] never gates the ADD (@0x150f02-10)
    s = mk();
    s.fireBlock(1641);
    s.tick(1000);
    s.loadDefOffset(13000, true);
    assert.throws(() => s.resolveInquiryAns(14), /unknown-block:13014/);
    // the -1 sentinel skips the fire and still releases (@0x150ef6)
    s = mk();
    s.fireBlock(1641);
    s.tick(1000);
    s.resolveInquiryAns(-1);
    assert.equal(s.tick(1016).state, 'done');
  });
  it('[p5-S06] ETimer lane 1: armed paused, un-paused in state 1, +4000 on resume', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const chunk3 = buildChunk([{
        id: 1701,
        cmds: [
          { op: 150, args: patchArgs([[4, 'u16', 0], [6, 'u16', 200], [8, 'u16', 12], [10, 'u16', 13]]), texts: { 0: 'q' } },
          { op: 2 },
        ],
      }]);
      const mk = () => createRoP5Session({ chunks: new Map([[1, realChunk(1)], [3, chunk3]]), gameState: sweepStub() });
      let s = mk();
      s.fireBlock(1701);
      s.tick(1000);
      assert.deepEqual(s.inquiryTimerState(), {
        durationMs: 200000, elapsedMs: 0, remainMs: 200000, paused: true,
      }, 'ETimerOn lands PAUSED @0x1401ee');
      assert.equal(s.inquiryTimerExpired(), false);
      s.inquiryTimerPause(false);
      s.tick(200999);
      assert.equal(s.inquiryTimerExpired(), false);
      s.tick(201000);
      assert.equal(s.inquiryTimerExpired(), true);
      assert.equal(s.inquiryTimerState().remainMs, 0);
      // pause folds the running span; resume restamps
      s = mk();
      s.fireBlock(1701);
      s.tick(1000);
      s.inquiryTimerPause(false);
      s.tick(101000);
      s.inquiryTimerPause(true);
      assert.equal(s.inquiryTimerState().elapsedMs, 100000);
      s.tick(400000);
      assert.equal(s.inquiryTimerState().elapsedMs, 100000, 'paused -> accum frozen');
      assert.equal(s.inquiryTimerExpired(), false);
      s.inquiryTimerPause(false);
      s.tick(500000);
      assert.equal(s.inquiryTimerExpired(), true);
      // PauseAllEventTimer tail ETimerAllPause @0x1505ac / NotifyResume +4000 @0x1511ae
      s = mk();
      s.fireBlock(1701);
      s.tick(1000);
      s.pauseAllTimers(true);
      assert.equal(s.inquiryTimerState().paused, true);
      s.pauseAllTimers(false);
      assert.equal(s.inquiryTimerState().paused, false);
      s.resumeAllTimers();
      assert.equal(s.inquiryTimerState().durationMs, 204000, '+4000 @0x1511ae');
      // RunEventScript @0x150eb8 pauses lane 1 before the fire
      s = mk();
      s.fireBlock(1701);
      s.tick(1000);
      s.inquiryTimerPause(false);
      s.loadDefOffset(13000, false);
      assert.throws(() => s.resolveInquiryAns(14), /unknown-block:13014/);
      assert.equal(s.inquiryTimerState().paused, true);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });
  it('[p5-S06] inquiryClosed = InitInquiry + RunEventScript([0x266]) unless -1', () => {
    const chunk3 = buildChunk([{
      id: 1701,
      cmds: [
        { op: 150, args: patchArgs([[4, 'u16', 0], [6, 'u16', 200], [8, 'u16', 12], [10, 'u16', 13]]), texts: { 0: 'q' } },
        { op: 2 },
      ],
    }]);
    const mk = () => createRoP5Session({ chunks: new Map([[1, realChunk(1)], [3, chunk3]]), gameState: sweepStub() });
    let s = mk();
    s.fireBlock(1701);
    s.tick(1000);
    const before = s.vmInGameState().mode;
    assert.equal(s.inquiryClosed(-1), 'skipped');
    assert.equal(s.tick(1016).state, 'done', 'the -1 sentinel cleared the park');
    assert.equal(s.inquiryTimerState(), null, 'ETimerInit(1) @0x140c14');
    assert.equal(s.vmInGameState().mode, before, 'no SetGameState on the -1 skip @0x17f820-22');
    // a real id fires band-relative and still clears the park
    s = mk();
    s.fireBlock(1701);
    s.tick(1000);
    s.loadDefOffset(13000, false);
    assert.throws(() => s.inquiryClosed(13), /unknown-block:13013/);
    assert.equal(s.tick(1016).state, 'done', 'the inquiry park poll cleared');
    assert.equal(s.inquiryTimerState(), null);
  });
});

describe('subs parks (op158 @0x112329, op159 @0x11236f, op160 @0x11239b)', () => {
  const mk = (cmds) => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1650, cmds }])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1650);
    return s;
  };
  it('op158 real bytes (2,<text>,384): opens the subs form, parks subs', () => {
    const s = mk([
      { op: 158, args: patchArgs([[0, 'u32', 2], [4, 'u32', 0], [8, 'u16', 384]]), texts: { 4: '범인의 동선은?' } },
      { op: 2 },
    ]);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['subs']);
    assert.deepEqual(
      s.takeEvents().map((e) => [e.op, e.k, e.idx, e.text, e.n]),
      [[158, 'subs-start', 2, '범인의 동선은?', 384]],
    );
    s.resolveSubs();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op159/160 park while the subs form is open; they pass once closed', () => {
    const s = mk([
      { op: 158, args: patchArgs([[0, 'u32', 0], [4, 'u32', 0], [8, 'u16', 384]]), texts: { 4: 'q' } },
      { op: 159, args: patchArgs([[0, 'u16', 2]]) }, // real: ChangeFilmMot(2)
      { op: 160, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0], [4, 'u16', 385], [6, 'u16', 386], [8, 'u16', 2]]), texts: { 2: '선택지' } },
      { op: 2 },
    ]);
    assert.equal(s.tick(1000).state, 'busy'); // 158 parks
    // [p5-S05] A-01: a bare resolveSubs only releases the state-10 wait; the
    // form is closed by EndSubs/state-12 (close=true). Simulate EndSubs so the
    // 159/160 polls pass (@0x140e38 no-form arm).
    s.resolveSubs(true); // closes the form: 159/160 polls pass (@0x140e38 no-form arm)
    assert.equal(s.tick(1016).state, 'busy'); // 159 installs its own waiter
    assert.equal(s.tick(1032).state, 'busy'); // 160 installs its own waiter
    assert.equal(s.tick(1048).state, 'done');
    const evs = s.takeEvents().map((e) => [e.op, e.k]);
    assert.deepEqual(evs, [[158, 'subs-start'], [159, 'subs-film-mot'], [160, 'subs-question']]);
  });
  it('op160 real bytes (0,<text>,385,386,2) publish a/b/c/d + signed text offset', () => {
    const s = mk([
      { op: 160, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0], [4, 'u16', 385], [6, 'u16', 386], [8, 'u16', 2]]), texts: { 2: '무엇이 기억나지?' } },
      { op: 2 },
    ]);
    assert.equal(s.tick(1000).state, 'busy'); // waiter installs
    assert.equal(s.tick(1016).state, 'done'); // subs form closed: poll passes @0x140e38
    assert.deepEqual(
      s.takeEvents().map((e) => [e.k, e.a, e.text, e.b, e.c, e.d]),
      [['subs-question', 0, '무엇이 기억나지?', 385, 386, 2]],
    );
  });
  it('[p5-S05] A-01 state-10 release RETAINS form 0x22; the next op160 re-arms it', () => {
    const s = mk([
      { op: 158, args: patchArgs([[0, 'u32', 0], [4, 'u32', 0], [8, 'u16', 384]]), texts: { 4: 'q' } },
      { op: 160, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0], [4, 'u16', 385], [6, 'u16', 386], [8, 'u16', 2]]), texts: { 2: 'q1' } },
      { op: 160, args: patchArgs([[0, 'u16', 1], [2, 'u16', 0], [4, 'u16', 388], [6, 'u16', 389], [8, 'u16', 2]]), texts: { 2: 'q2' } },
      { op: 2 },
    ]);
    assert.equal(s.tick(1000).state, 'busy'); // op158 opens/arms
    assert.equal(s.tick(1016).state, 'busy'); // op160 q1 arms the quiz wait
    assert.equal(s.subsState().open, true);
    // ProcSubs returns done for state 10 WITHOUT deleting the form (@0x1803e4-8).
    s.resolveSubs();
    assert.equal(s.subsState().open, true, 'form 0x22 retained across the verdict');
    assert.equal(s.subsState().busy, false, 'only the question wait released');
    const st = s.tick(1032); // op160 q2 re-arms on the retained form
    assert.equal(st.state, 'busy');
    assert.deepEqual(st.waits, ['subs']);
    const qs = s.takeEvents().filter((e) => e.k === 'subs-question');
    assert.deepEqual(qs.map((e) => [e.a, e.b, e.c, e.d]), [[0, 385, 386, 2], [1, 388, 389, 2]]);
    s.resolveSubs(true); // EndSubs/state-12 closes form 0x22 (@0x149b82-8e)
    assert.equal(s.subsState().open, false);
    assert.equal(s.tick(1048).state, 'done');
  });
  it('[p5-S06] P5-C26 T13: the fail loop holds op160; CloseSubs = SetDead (poll passes) THEN RunEventScript([0x11c]=n)', () => {
    const s = mk([
      { op: 158, args: patchArgs([[0, 'u32', 0], [4, 'u32', 0], [8, 'u16', 384]]), texts: { 4: 'q' } },
      { op: 160, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0], [4, 'u16', 385], [6, 'u16', 386], [8, 'u16', 2]]), texts: { 2: 'q1' } },
      { op: 2 },
    ]);
    assert.equal(s.tick(1000).state, 'busy'); // op158 opens/arms (StartSubs [0x11c]=384 @0x18016a)
    assert.equal(s.tick(1016).state, 'busy'); // op160 arms the quiz wait
    assert.equal(s.takeEvents().find((e) => e.k === 'subs-start').n, 384, 'op158 n rides the event (the view [0x11c])');
    // S13 (meter 0): ProcSubs returns 0 for every state but 0/10 (@0x1803d4-ec), so
    // the op160 park holds for as long as the fail loop waits for the AllTouch.
    for (let t = 1032; t < 1200; t += 16) assert.deepEqual(s.tick(t).waits, ['subs']);
    // The [0x108] end -> CloseSubs(384) @0x180aec: SetDead(form) FIRST (@0x180af2) —
    // the subs poll's no-form arm then passes (@0x140e4a-52) ...
    s.resolveSubs(true);
    assert.equal(s.subsState().open, false);
    assert.equal(s.subsState().busy, false);
    // ... then RunEventScript(384,0,0,0) @0x180b0a, band-relative (b3=0): 9000 + 384.
    s.loadDefOffset(9000, false);
    assert.throws(() => s.runEventScript(384, false), /unknown-block:9384/);
  });
  it('[p5-S05] A-02 setSubsMeter writes the state-9 AddSubsDamage result to [ev+0x182]', () => {
    const s = mk([
      { op: 158, args: patchArgs([[0, 'u32', 0], [4, 'u32', 0], [8, 'u16', 0]]), texts: { 4: 'q' } },
      { op: 2 },
    ]);
    s.tick(1000);
    s.setSubsMeter(6);
    assert.equal(s.subsState().meter, 6);
  });
});

describe('insight park (op163 @0x11247d)', () => {
  it('real bytes (0,1,8,440,441,<text>): a..e + text, parks insight', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1660,
        cmds: [
          {
            op: 163,
            args: patchArgs([[0, 'u16', 0], [2, 'u16', 1], [4, 'u16', 8], [6, 'u16', 440],
              [8, 'u32', 441], [12, 'u32', 0]]),
            texts: { 12: '흐릿한 기억 조각' },
          },
          { op: 2 },
        ],
      }])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1660);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['insight']);
    assert.deepEqual(
      s.takeEvents().map((e) => [e.op, e.k, e.a, e.b, e.c, e.d, e.e, e.text]),
      [[163, 'insight-start', 0, 1, 8, 440, 441, '흐릿한 기억 조각']],
    );
    s.resolveInsight();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('[p5-S05] P5-C04 op163 candles: c == -1 re-reads [ev+0x185]; a direct c wins', () => {
    const mk = () => createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1661,
        cmds: [
          { op: 163, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1], [4, 'u16', 0xFFFF], [6, 'u16', 440],
            [8, 'u32', 441], [12, 'u32', 0]]), texts: { 12: 't' } },
          { op: 2 },
        ],
      }])]]),
      gameState: sweepStub(),
    });
    let s = mk();
    s.setInsightCandles(5); // [ev+0x185] @0x148e8c
    s.fireBlock(1661);
    s.tick(1000);
    assert.equal(s.takeEvents().find((e) => e.k === 'insight-start').candles, 5, 'c == -1 reads the candle lane');
    // direct c=8
    const chunk = buildChunk([{
      id: 1662,
      cmds: [
        { op: 163, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1], [4, 'u16', 8], [6, 'u16', 440],
          [8, 'u32', 441], [12, 'u32', 0]]), texts: { 12: 't' } },
        { op: 2 },
      ],
    }]);
    s = createRoP5Session({ chunks: new Map([[1, realChunk(1)], [3, chunk]]), gameState: sweepStub() });
    s.setInsightCandles(5);
    s.fireBlock(1662);
    s.tick(1000);
    assert.equal(s.takeEvents().find((e) => e.k === 'insight-start').candles, 8, 'a direct c wins over the lane');
  });
  it('[p5-S05] P5-C04 resolveInsight fires the d/e script band-relative (ExitInsight @0x140e94)', () => {
    const chunk = buildChunk([{
      id: 1660,
      cmds: [
        { op: 163, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1], [4, 'u16', 8], [6, 'u16', 440],
          [8, 'u32', 441], [12, 'u32', 0]]), texts: { 12: 't' } },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({ chunks: new Map([[1, realChunk(1)], [3, chunk]]), gameState: sweepStub() });
    s.fireBlock(1660);
    s.tick(1000);
    s.loadDefOffset(20000, false);
    assert.throws(() => s.resolveInsight(440), /unknown-block:20440/); // 440 + [0x20]
    assert.equal(s.tick(1016).state, 'done', 'the park released before the fire');
  });
  it('[p5-S05] P5-C04 setFormSwitchEvent routes to GameSwitch.SetSwitchEvent @0x11a038', () => {
    const calls = [];
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1663, cmds: [{ op: 2 }] }])]]),
      gameState: { ...sweepStub(), setSwitchEvent: (id, v) => { calls.push([id, v]); return 1; } },
    });
    s.setFormSwitchEvent(625, 1);
    assert.deepEqual(calls, [[625, 1]]);
  });
});

describe('goal family (op236 @0x113788, op238 @0x113452; queries fail closed)', () => {
  const mk = (cmds, gs = {}) => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1670, cmds }])]]),
      gameState: { ...sweepStub(), ...gs },
    });
    s.fireBlock(1670);
    return s;
  };
  it('op236 without the goal queries throws unknown-game-query (fail closed)', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1670, cmds: [{ op: 236 }, { op: 2 }] }])]]),
      gameState: legacyStub(),
    });
    s.fireBlock(1670);
    assert.throws(() => s.tick(1000), /unknown-game-query:getSwitchGoalIdx/);
  });
  it('op236 unseen: arms [0xcd], parks bigoal, resolveBigGoal releases', () => {
    const seen = [];
    const s = mk([{ op: 236 }, { op: 2 }], {
      getSwitchGoalIdx: () => 3,
      getSwitchGoalShown: (idx) => { seen.push(['shown', idx]); return 0; },
      setSwitchGoalShown: (idx) => { seen.push(['mark', idx]); },
      getGoalRow: (idx) => { seen.push(['row', idx]); return { withinRange: true, active: 0, startShown: 7 }; },
      startBigGoalIdx: (idx) => { seen.push(['start', idx]); },
    });
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['bigoal']);
    assert.deepEqual(
      s.takeEvents().map((e) => [e.k, e.idx, e.shown, e.armed, e.startBigGoal]),
      [['bigoal', 3, false, true, true]],
    );
    assert.deepEqual(seen, [['shown', 3], ['mark', 3], ['row', 3], ['start', 7]]); // StartBigGoal(row.startShown) @0x110566
    s.resolveBigGoal();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op236 already-shown: silent sync (row startShown -1 skips StartBigGoal)', () => {
    const s = mk([{ op: 236 }, { op: 2 }], {
      getSwitchGoalIdx: () => 5,
      getSwitchGoalShown: () => 1, // shown already
      getGoalRow: () => ({ withinRange: true, active: 0, startShown: -1 }),
    });
    const st = s.tick(1000); // waiter installs (const-1), poll passes ([0xcd]==0)
    assert.deepEqual(s.takeEvents().map((e) => [e.k, e.armed]), [['bigoal', false]]);
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op238 sync when the row is active (predicate @0x11069a), no net', () => {
    const calls = [];
    const s = mk([
      { op: 238, args: patchArgs([[0, 'u16', 19]]) },
      { op: 2 },
    ], {
      setSwitchGoalState: (i, m) => { calls.push(['state', i, m]); },
      getGoalRow: (i) => { calls.push(['row', i]); return { withinRange: true, active: 2, startShown: 0 }; },
      getSwitchNetGuard: () => { calls.push(['guard']); return 0; },
    });
    assert.equal(s.tick(1000).state, 'done'); // active != 0 -> sync, and the
    // case's own active-gate stops before the net writes.
    assert.deepEqual(calls, [['row', 19], ['state', 19, 2], ['row', 19], ['guard']]);
    assert.deepEqual(s.takeEvents().map((e) => e.k), []);
    assert.equal(s.state().netFlag, true);
  });
  it('op238 threaded: emits goal-net, clears netFlag, needs resolveNet', () => {
    const calls = [];
    const s = mk([
      { op: 238, args: patchArgs([[0, 'u16', 19]]) }, // real arg: block 17023
      { op: 2 },
    ], {
      setSwitchGoalState: (i, m) => { calls.push([i, m]); },
      getGoalRow: () => ({ withinRange: true, active: 0, startShown: 19 }),
      getSwitchNetGuard: () => 0,
    });
    const st = s.tick(1000);
    assert.equal(st.state, 'busy');
    assert.deepEqual(st.waits, ['bigoal']); // [ev+0xcd]^1 AND [eng+0x36d] @0x11043c
    assert.equal(s.state().netFlag, false);
    assert.deepEqual(s.takeEvents().map((e) => [e.k, e.idx, e.startShown]),
      [['goal-net', 19, 19]]);
    s.resolveNet();
    assert.equal(s.tick(1016).state, 'done');
  });
});

describe('retry/timeup parks (op255 @0x113954, op256 @0x113986)', () => {
  const mk = (cmds) => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1680, cmds }])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1680);
    return s;
  };
  it('op255 real bytes (1202,1201): gameover-retry park, raw [0x23c] poll', () => {
    const s = mk([
      { op: 255, args: patchArgs([[0, 'u32', 1202], [4, 'u32', 1201]]) },
      { op: 2 },
    ]);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['retry']);
    assert.deepEqual(s.takeEvents().map((e) => [e.k, e.a, e.b]), [['gameover-retry', 1202, 1201]]);
    s.resolveGameOverRetry();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('[p5-FA] resolveGameOverRetry(id) runs RunGameOverRetryScp @0x142454: write [0x23c] then fire the picked id', () => {
    const s = mk([
      { op: 255, args: patchArgs([[0, 'u32', 1202], [4, 'u32', 1201]]) },
      { op: 2 },
    ]);
    s.tick(1000);
    s.takeEvents();
    // The give-up id 1201 ([ev+0x238]) is not a block in this synthetic script,
    // so @0x14247e RunEventScript is attempted and engineFireScript names the
    // miss — proving the picked script reaches the fire, and that [0x23c] was
    // written first (@0x142468) so a no-id answer still releases.
    assert.throws(() => s.resolveGameOverRetry(1201), /unknown-block:1201/);
    // answerGameOverRetry(false) picks the give-up ([0x238]=1201); true picks the
    // retry ([0x234]=1202) — both are the same RunEventScript leg.
    assert.throws(() => s.answerGameOverRetry(false), /unknown-block:1201/);
    assert.throws(() => s.answerGameOverRetry(true), /unknown-block:1202/);
    const s2 = mk([
      { op: 255, args: patchArgs([[0, 'u32', 1202], [4, 'u32', 1201]]) },
      { op: 2 },
    ]);
    s2.tick(1000);
    s2.takeEvents();
    s2.resolveGameOverRetry(); // no verdict -> release only (the old call site)
    assert.equal(s2.tick(1016).state, 'done');
  });
  it('op256 real bytes (1301,1201) like block 1401: popup-timeup park', () => {
    const s = mk([
      { op: 256, args: patchArgs([[0, 'u32', 1301], [4, 'u32', 1201]]) },
      { op: 2 },
    ]);
    assert.deepEqual(s.tick(1000).waits, ['timeup']);
    assert.deepEqual(s.takeEvents().map((e) => [e.k, e.a, e.b]), [['popup-timeup', 1301, 1201]]);
    s.resolvePopupTimeUp();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('[p5-S02] P5-C42 answerPopupTimeUp fires the picked branch ABSOLUTE, then releases (PopupTime_PopupCB @0x13e50c)', () => {
    const mk2 = (yesId, noId) => {
      const s = createRoP5Session({
        chunks: new Map([[1, realChunk(1)], [3, buildChunk([
          { id: 1680, cmds: [{ op: 256, args: patchArgs([[0, 'u32', yesId], [4, 'u32', noId]]) }, { op: 2 }] },
          { id: 1681, cmds: [{ op: 257, args: patchArgs([[0, 'u32', 11]]) }, { op: 2 }] },
          { id: 1682, cmds: [{ op: 257, args: patchArgs([[0, 'u32', 22]]) }, { op: 2 }] },
        ])]]),
        gameState: sweepStub(),
      });
      s.fireBlock(1680);
      s.tick(1000);
      s.takeEvents();
      // An armed band offset must NOT be added: the CB passes b3=1
      // (@0x13e528 stack arg 1 -> the @0x150f08 add is skipped).
      s.loadDefOffset(5000, false);
      return s;
    };
    const drain = (s) => {
      let st = null;
      for (let i = 0; i < 8; i += 1) {
        st = s.tick(1016 + i * 16);
        if (st.state === 'done') break;
      }
      // The branch blocks open with op257 markers 11 (YES) / 22 (NO).
      const marks = s.takeEvents().filter((e) => e.k === 'scene').map((e) => e.args?.[0]);
      return { st, marks };
    };
    const yes = mk2(1681, 1682);
    yes.answerPopupTimeUp(true); // YES -> [ev+0x240] = 1681, never 6681
    const dy = drain(yes);
    assert.equal(dy.st.state, 'done');
    assert.deepEqual(dy.marks, [11], 'YES fired only the [0x240] branch');
    const no = mk2(1681, 1682);
    no.answerPopupTimeUp(false); // NO -> [ev+0x244] = 1682
    const dn = drain(no);
    assert.equal(dn.st.state, 'done');
    assert.deepEqual(dn.marks, [22], 'NO fired only the [0x244] branch');
    // The bare verb still releases WITHOUT firing either branch.
    const bare = mk2(1681, 1682);
    bare.resolvePopupTimeUp();
    const db = drain(bare);
    assert.equal(db.st.state, 'done');
    assert.deepEqual(db.marks, [], 'bare release fires nothing');
    assert.equal(bare.state().finishedBlock, 1680);
  });
  it('[p5-S02 audit] answerPopupTimeUp fails closed idle and after an answer (the CB runs once, popup open only)', () => {
    const mkIdle = () => createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1680, cmds: [{ op: 2 }] }])]]),
      gameState: sweepStub(),
    });
    // No op256 ever ran: the stale [0,0] ids must never fire (was block 0).
    assert.throws(() => mkIdle().answerPopupTimeUp(true), /timeup-not-open/);
    assert.throws(() => mkIdle().answerPopupTimeUp(false), /timeup-not-open/);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([
        { id: 1680, cmds: [{ op: 256, args: patchArgs([[0, 'u32', 1681], [4, 'u32', 1682]]) }, { op: 2 }] },
        { id: 1681, cmds: [{ op: 2 }] },
        { id: 1682, cmds: [{ op: 2 }] },
      ])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1680);
    s.tick(1000);
    s.takeEvents();
    s.answerPopupTimeUp(true);
    // Second answer (either leg) is impossible natively: the form closed.
    assert.throws(() => s.answerPopupTimeUp(false), /timeup-not-open/);
    assert.throws(() => s.answerPopupTimeUp(true), /timeup-not-open/);
    let st = null;
    for (let i = 0; i < 8; i += 1) { st = s.tick(1016 + i * 16); if (st.state === 'done') break; }
    assert.equal(st.state, 'done');
  });
});

describe('char slots published (op135-139; K-scene §6 byte layout)', () => {
  const mk = (cmds, gs = {}) => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1690, cmds }])]]),
      gameState: { ...sweepStub(), ...gs },
    });
    s.fireBlock(1690);
    return s;
  };
  // Binary order (P5-W / U F1): op135's trailing args are
  // (shiftGate cmd+0xa, motion cmd+0xb, befFlag cmd+0xc) — proven at
  // SetTalkChar @0x13f794 ([sp+0x2c] = motion @0x13f7a8, gate [sp+0x28]
  // @0x13f7e0, flag [sp+0x30] @0x13f7ec) and identical in shape to op137
  // (@0x111ef0 -> @0x13f972).
  const t135 = (char, slot, shift = 0, mot = 0, bef = 0) => ({
    op: 135, args: [char & 0xff, slot & 0xff, shift & 0xff, mot & 0xff, bef & 0xff],
  });
  it('op135 places a char in an EMPTY slot; occupied slots no-op (engine @0x13f7c6)', () => {
    const s = mk([t135(9, 0, 0, 5, 0), t135(11, 0, 0, 7, 0), { op: 2 }]);
    assert.equal(s.tick(1000).state, 'done');
    const slots = s.vmCharSlots();
    assert.equal(slots[0].char, 9);
    assert.equal(slots[0].motion, 5);
    assert.equal(slots[0].action, 5); // bef flag 0: action = motion
    assert.equal(slots[1].char, -1); // untouched
    assert.equal(slots[0].enter, 0);
  });
  it('op135 shift==1 adds 28 (shift==2 does not); bef==1 resolves via the query', () => {
    // Engine: @0x13f7e0 `ldrsb [sp+0x28]; cmp #1` -> @0x13f7e8 `adds r7,#0x1c`
    // ONLY for gate==1 (the corpus ships gate 2 1,658 times with NO shift);
    // @0x13f7ec + SetTalkCharMotion @0x13f72c `cmp #1` -> @0x18d4ac query
    // only for flag==1.
    const called = [];
    const s = mk([
      t135(9, 1, 0, 1, 0), // place char 9, motion 1
      t135(24, 3, 1, 3, 1), // slot 3: gate 1 -> 3+28=31, flag 1 -> query(24,31)
      t135(26, 4, 2, 2, 0), // slot 4: gate 2 -> NO shift (motion 2), no query
      { op: 2 },
    ], { getTalkCharBefMotData: (ch, mot) => { called.push([ch, mot]); return 2431; } });
    assert.equal(s.tick(1000).state, 'done');
    assert.deepEqual(called, [[24, 31]]);
    const sl = s.vmCharSlots();
    assert.equal(sl[3].motion, 31); // s8(3 + 28)
    assert.equal(sl[3].action, 127); // s8(2431)
    assert.equal(sl[4].motion, 2); // gate 2: cmp #1 fails, no +28
    assert.equal(sl[4].action, 2);
    assert.equal(sl[1].action, 1); // bef 0 -> action = motion
  });
  it('op135 bef==1 without the query refuses unknown-game-query (fail closed)', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1690, cmds: [t135(9, 0, 0, 2, 1), { op: 2 }] }])]]),
      gameState: legacyStub(),
    });
    s.fireBlock(1690);
    assert.throws(() => s.tick(1000), /unknown-game-query:getTalkCharBefMotData/);
  });
  it('op135 REAL bytes: block 1006 ships (gate=1,motion=2,flag=0) -> frame 30', () => {
    // Shipped chunk 2 @0xffc: op135 args [char 11, slot 0, 1, 2, 0]. Under
    // the binary binding the engine stages motion s8(2+28)=30 with NO BefMot
    // query; the mis-bound port code staged frame 0. Second instance
    // [char 4, slot 4, 2, 2, 0] proves gate 2 never shifts.
    let befQueries = 0;
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [2, realChunk(2)]]),
      gameState: {
        ...sweepStub(),
        getTalkCharBefMotData: (ch, mot) => { befQueries++; return mot; },
      },
    });
    s.fireBlock(1006);
    // [p5-S01] P5-C63: block 1006 ships NINE op126(1) = 9 honest seconds
    // (~570 ticks at +16 ms); the default 400-tick budget no longer covers
    // the walk. The cap is harness budget, not behavior — still must finish.
    driveToDone(s, 1000, 800);
    const sl = s.vmCharSlots();
    assert.equal(sl[0].char, 11);
    assert.equal(sl[0].motion, 30); // s8(2 + 28), the gate=1 leg
    assert.equal(sl[0].action, 30); // flag 0 -> no query, action = motion
    assert.equal(sl[4].char, 4);
    assert.equal(sl[4].motion, 2); // gate 2 -> no shift
    assert.equal(befQueries, 0, 'no BefMot query fires (cmd+0xc=0 in 3,018/3,117)');
  });
  it('op136 leave enters; with skip the slot clears (engine @0x13f868 [ev+8])', () => {
    const s = mk([t135(9, 0), { op: 136, args: [9] }, { op: 136, args: [9] }, { op: 2 }]);
    assert.equal(s.tick(1000).state, 'done');
    assert.equal(s.vmCharSlots()[0].enter, 2);
    assert.equal(s.vmCharSlots()[0].char, 9); // SetTalkCharLeave sets enter=2 (@0x13f91a); leave never erases
    const s2 = mk([t135(9, 0), { op: 136, args: [9] }, { op: 2 }]);
    s2.setSkip(true);
    assert.equal(s2.tick(1000).state, 'done');
    assert.equal(s2.vmCharSlots()[0].char, -1); // skip: InitTalkCharData path
  });
  it('op137 by-char motion + op138 by-char shake + op139 all-leave', () => {
    const s = mk([
      t135(9, 2),
      { op: 137, args: [9, 0, 6, 0] }, // char 9, shift 0, motion 6, bef 0
      {
        op: 138,
        args: patchArgs([[0, 'u16', 9], [2, 'u16', 2], [4, 'u16', 0], [6, 'u16', 1]]),
      }, // char 9, x 2, y 0, on (engine s8@14==1 idiom)
      { op: 139 },
      { op: 2 },
    ]);
    assert.equal(s.tick(1000).state, 'done');
    const sl = s.vmCharSlots();
    assert.equal(sl[2].motion, 6);
    assert.deepEqual(sl[2].shake, { on: true, x: 2, y: 0 });
    assert.equal(sl[2].enter, 2); // 139 SetTalkCharAllLeave (@0x13f93c) writes enter=2
  });
  it('op135 refuses an out-of-range slot loudly (talkslot-oob)', () => {
    const s = mk([t135(9, 7), { op: 2 }]);
    assert.throws(() => s.tick(1000), /talkslot-oob:7/);
  });
});

describe('published print + choice state (K-scene §8)', () => {
  const mk = (cmds, gs = {}) => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1700, cmds }])]]),
      gameState: { ...sweepStub(), ...gs },
    });
    s.fireBlock(1700);
    return s;
  };
  it('print ops land in vmPrintState with the engine byte meanings', () => {
    const s = mk([
      { op: 63, args: [2, 0, 0, 0] }, // type TalkNa
      { op: 64, args: patchArgs([[0, 'u16', 7]]) }, // align grid 7
      { op: 65, args: patchArgs([[0, 'u16', 9], [2, 'u16', 239]]) , texts: { 4: '대사 한 줄' } },
      { op: 2 },
    ]);
    assert.equal(s.tick(1000).state, 'busy'); // op65 parks on text
    const ps = s.vmPrintState();
    assert.equal(ps.type, 2);
    assert.equal(ps.align, 7);
    assert.equal(ps.nameId, 9);
    assert.equal(ps.text, '대사 한 줄');
    assert.equal(ps.voice, 239);
    assert.equal(ps.typing, true);
    assert.deepEqual(ps.backlog.map((b) => [b.speaker, b.text]), [[9, '대사 한 줄']]);
    s.advanceText();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op67/68 write the input bytes; op69 hide clears text and prevName', () => {
    const s = mk([
      { op: 67, args: [0, 12, 0, 0] }, // mode 0, timer 12
      { op: 65, args: patchArgs([[0, 'u16', 3], [2, 'u16', 0xFFFF]]), texts: { 4: '한 마디' } },
      { op: 68 },
      { op: 69, args: [1, 0, 0, 0] },
      { op: 2 },
    ]);
    assert.equal(s.tick(1000).state, 'busy'); // 65 parks first
    s.advanceText();
    assert.equal(s.vmPrintState().autoTimer, 12); // op67 (b when a==0)
    assert.equal(s.vmPrintState().inputMode, 0);
    const st2 = s.tick(1016);
    assert.deepEqual(st2.waits, ['printbox']); // op69 parks (type held)
    s.resolvePrintBox();
    assert.equal(s.tick(1032).state, 'done');
    const ps = s.vmPrintState();
    assert.equal(ps.inputMode, 1); // op68: SetPrintInputType(1, 0)
    assert.equal(ps.autoTimer, 0);
    assert.equal(ps.text, null); // hide cleared [0x2c]
    assert.equal(ps.prevNameId, -1); // [0x72] reset @0x14736a
    assert.equal(ps.nameId, 3); // [0x6c] keeps the last speaker
    assert.equal(ps.boxType, 1);
  });
  it('vmChoiceState mirrors 102/103/104 + the answer; timeout takes the default', () => {
    const s = mk([
      {
        op: 102,
        args: patchArgs([[0, 'u16', 4], [2, 'u8', 0], [4, 'u16', 10], [6, 'u16', 5001], [8, 'u16', 2]]),
      },
      { op: 103, args: patchArgs([[0, 'u32', 0]]), texts: { 0: '무엇을 할까?' } },
      { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 777]]), texts: { 0: '도망친다' } },
      { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 888]]), texts: { 0: '정면 돌파' } },
      { op: 105 },
      { op: 2 },
    ]);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['choice']);
    let cs = s.vmChoiceState();
    assert.deepEqual([cs.open, cs.kind, cs.mode, cs.timerSec, cs.defaultBranch, cs.a5],
      [true, 4, 0, 10, 5001, 2]);
    assert.equal(cs.question, '무엇을 할까?'); // op103 also writes [0x2c]
    assert.deepEqual(cs.answers.map((a) => [a.text, a.branch]),
      [['도망친다', 777], ['정면 돌파', 888]]);
    s.answerChoice(1);
    assert.equal(s.vmChoiceState().answer.index, 1);
    assert.equal(s.vmChoiceState().answer.branch, 888);
    const ans = s.takeEvents().find((e) => e.k === 'select-answer');
    assert.deepEqual([ans.index, ans.value], [1, 888]);
    assert.equal(s.tick(1016).state, 'done');
    // timeout arm:
    const s2 = mk([
      { op: 102, args: patchArgs([[0, 'u16', 4], [2, 'u8', 1], [4, 'u16', 15], [6, 'u16', 9009], [8, 'u16', 0]]) },
      { op: 103, args: patchArgs([[0, 'u32', 0]]), texts: { 0: 'Q' } },
      { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 1]]), texts: { 0: 'a' } },
      { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 2]]), texts: { 0: 'b' } },
      { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 3]]), texts: { 0: 'c' } },
      { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 4]]), texts: { 0: 'd-overflow' } },
      { op: 105 },
      { op: 2 },
    ]);
    s2.tick(1000);
    assert.equal(s2.vmChoiceState().answers.length, 3); // mode-1 cap @0x140478
    s2.timeoutChoice();
    assert.deepEqual(s2.vmChoiceState().answer, { index: -1, branch: 9009 });
    assert.equal(s2.takeEvents().find((e) => e.k === 'select-timeout').branch, 9009);
    assert.throws(() => s2.timeoutChoice(), /choice-not-open/);
    assert.throws(() => s2.answerChoice(0), /choice-not-open/);
    assert.equal(s2.tick(1016).state, 'done');
  });
  it('[p5-S02] P5-C01 timeout with default -1 releases the wait and fires nothing (RunSelectEvent sel=-1 @0x140520)', () => {
    const s = mk([
      { op: 102, args: patchArgs([[0, 'u16', 4], [2, 'u8', 0], [4, 'u16', 10], [6, 'u16', -1], [8, 'u16', 0]]) },
      { op: 103, args: patchArgs([[0, 'u32', 0]]), texts: { 0: 'Q' } },
      { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 777]]), texts: { 0: 'a' } },
      { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 888]]), texts: { 0: 'b' } },
      { op: 105 },
      { op: 2 },
    ]);
    assert.deepEqual(s.tick(1000).waits, ['choice']);
    s.timeoutChoice();
    assert.deepEqual(s.vmChoiceState().answer, { index: -1, branch: -1 });
    assert.equal(s.takeEvents().find((e) => e.k === 'select-timeout').branch, -1);
    // No branch fired: the block itself runs to its own End.
    assert.equal(s.tick(1016).state, 'done');
    assert.equal(s.state().finishedBlock, 1700);
  });
  it('shapes are frozen and stable for the siblings', () => {
    const s = mk([{ op: 2 }]);
    assert.equal(s.tick(1000).state, 'done');
    const ps = s.vmPrintState();
    assert.ok(Object.isFrozen(ps));
    assert.deepEqual(Object.keys(ps), ['nameId', 'prevNameId', 'text', 'voice',
      'type', 'align', 'inputMode', 'autoTimer', 'boxType', 'boxDone', 'typing',
      'popupText', 'backlog']);
    const cs = s.vmChoiceState();
    assert.deepEqual(Object.keys(cs), ['open', 'kind', 'mode', 'timerSec',
      'defaultBranch', 'a5', 'question', 'answers', 'answer']);
    const slots = s.vmCharSlots();
    assert.equal(slots.length, 5);
    assert.ok(Object.isFrozen(slots) && Object.isFrozen(slots[0]));
    assert.deepEqual(Object.keys(slots[0]), ['char', 'enter', 'motion', 'action', 'shake']);
  });
  it('ROP5_VM_WAITS carries every published kind with its verb', () => {
    const kinds = Object.keys(ROP5_VM_WAITS);
    assert.equal(kinds.length, 47); // 24 J-vm + 8 round-N + 3 round-Q + 2 round-BA (clue, staff) + 1 p5-CA (flashlight) + 7 p5-S01 (minigame-*) + 1 p5-S04 (subs-damage) + 1 P5-G06 (worldmap)
    assert.ok(['clue', 'staff'].every((k) => typeof ROP5_VM_WAITS[k] === 'string'), 'round-BA parks named'); // [p5-BA]
    assert.equal(ROP5_VM_WAITS['minigame-jigsow'], 'resolveMinigameJigsow', 'P5-C31/S01 op240 park named (poll @0x110454)');
    assert.ok(typeof ROP5_VM_WAITS.flashlight === 'string', 'p5-CA flashlight park named');
    assert.equal(ROP5_VM_WAITS['minigame-montage'], 'resolveMinigameMontage', 'P5-C07/S01 montage park named');
    assert.equal(ROP5_VM_WAITS['minigame-lockpick'], 'resolveMinigameLockpick', 'G-MG-2/S01 lockpick park named');
    assert.equal(ROP5_VM_WAITS['minigame-scratch'], 'resolveMinigameScratch', 'P5-C32/S01 scratch park named');
    assert.equal(ROP5_VM_WAITS['minigame-keypad'], 'resolveMinigameKeypad', 'p5-C33/S01 keypad park named');
    assert.equal(ROP5_VM_WAITS['minigame-roll-number-lock'], 'resolveMinigameRollNumberLock', 'P5-C34/S01 roll park named');
    assert.equal(ROP5_VM_WAITS['minigame-dial-lock'], 'resolveMinigameDialLock', 'G-MG-7/S01 dial park named');
    for (const k of ['qte', 'inq-open', 'inq-ans', 'subs', 'insight', 'bigoal', 'retry', 'timeup', 'fight', 'inq-damage', 'deadscreen']) {
      assert.ok(typeof ROP5_VM_WAITS[k] === 'string', k);
    }
    for (const k of ['minigame-lockpick', 'minigame-jigsow', 'minigame-montage', 'minigame-scratch', 'minigame-keypad', 'minigame-roll-number-lock', 'minigame-dial-lock']) {
      assert.ok(typeof ROP5_VM_WAITS[k] === 'string', k); // [p5-S01] P5-C06 per-game parks
    }
  });
});

describe('chapter-1 end-to-end on real bytes (the play-loop proof)', () => {
  const session = (extra = {}) => createRoP5Session({
    chunks: new Map([[1, realChunk(1)], [2, realChunk(2)]]),
    gameState: { ...sweepStub(), ...extra },
  });
  it('New Game boot (1 -> 1001) still runs to done with no refusals', () => {
    const s = session();
    s.fireBlock(ROP5_VM_BOOT_BLOCK);
    driveToDone(s);
    assert.equal(s.state().finishedBlock, ROP5_VM_BOOT_BLOCK);
    assert.ok(s.vmPrintState().backlog.length >= 3); // the three intro lines
  });
  it('block 1102 (the chapter-1 death/ending): var, if/else, call 1001, retry parks', () => {
    // Real bytes: 1,215,10,255,6,3(1001),255,7,2 (chunk 2 @0x490+).
    // op215(102 -> var29) + op10(var29 == 1 false) takes the ELSE branch:
    // call 1001 (ending list), then op255 SetGameOverRetryPop(1202,1201).
    const s = session();
    s.fireBlock(1102);
    driveToDone(s);
    assert.equal(s.state().finishedBlock, 1102);
    assert.equal(s.readVar(0, 29), 0); // getSwitchCollData(3,102) stubbed 0
    const evs = s.takeEvents();
    assert.deepEqual(evs.filter((e) => e.k === 'gameover-retry').map((e) => [e.a, e.b]),
      [[1202, 1201]]);
    assert.ok(evs.some((e) => e.k === 'print')); // 1001 dialogue ran
    assert.ok(evs.some((e) => e.op === 112)); // 1001 ending-list popup fetch
  });
  it('block 1401 (real): 256 (1301,1201) parks timeup and releases', () => {
    const s = session();
    s.fireBlock(1401);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['timeup']);
    s.resolvePopupTimeUp();
    assert.equal(s.tick(1016).state, 'done');
  });
});

describe('progression opcodes (ops 146, 148, 153, 186, 235, 83)', () => {
  it('op146 (RunQTE_Tab) parks on qte and releases via resolveQTE', () => {
    const chunk3 = buildChunk([{
      id: 1700,
      cmds: [
        { op: 146, args: patchArgs([[0, 'u32', 10], [4, 'u16', 20], [6, 'u16', 30], [8, 'u16', 40], [10, 'u16', 50], [12, 'u32', 5000]]) },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1700);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['qte']);
    const evs = s.takeEvents();
    assert.equal(evs[0].k, 'qte');
    assert.deepEqual(evs[0].args, [10, 20, 30, 40, 50, 5000]);
    s.resolveQTE();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op148 (AddFightValue) parks on fight and releases via resolveFight', () => {
    const chunk3 = buildChunk([{
      id: 1701,
      cmds: [
        { op: 148, args: patchArgs([[0, 'u16', 7]]) },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1701);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['fight']);
    const evs = s.takeEvents();
    assert.equal(evs[0].k, 'fight');
    assert.equal(evs[0].val, 7);
    s.resolveFight();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op153 (SetInquiryDamage) parks on inq-damage and releases via resolveInquiryDamage', () => {
    const chunk3 = buildChunk([{
      id: 1702,
      cmds: [
        { op: 153, args: patchArgs([[0, 'u16', 5], [2, 'u16', 10]]) },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1702);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['inq-damage']);
    const evs = s.takeEvents();
    assert.equal(evs[0].k, 'inq-damage');
    assert.equal(evs[0].a, 5);
    assert.equal(evs[0].b, 10);
    s.resolveInquiryDamage();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op186 (SetDeadScreen) parks on deadscreen and releases via resolveDeadScreen', () => {
    const chunk3 = buildChunk([{
      id: 1703,
      cmds: [
        { op: 186, args: patchArgs([[0, 'u16', 1], [2, 'u16', 42], [4, 'u8', 3]]) },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1703);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['deadscreen']);
    const evs = s.takeEvents();
    assert.equal(evs[0].k, 'deadscreen');
    assert.equal(evs[0].a, true);
    assert.equal(evs[0].b, 42);
    assert.equal(evs[0].c, 3);
    s.resolveDeadScreen();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op235 (SetSwitchGoalState) with startShown parks bigoal and calls startBigGoalIdx', () => {
    let calledMode = null;
    let startedIdx = null;
    const chunk3 = buildChunk([{
      id: 1704,
      cmds: [
        { op: 235, args: patchArgs([[0, 'u16', 5]]) },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: {
        ...sweepStub(),
        setSwitchGoalState: (idx, mode) => { calledMode = mode; },
        getGoalRow: (idx) => ({ withinRange: true, active: 0, startShown: 17 }),
        startBigGoalIdx: (idx) => { startedIdx = idx; },
      },
    });
    s.fireBlock(1704);
    const st = s.tick(1000);
    assert.equal(calledMode, 1); // mode 1 for 235 (vs 2 for 238)
    assert.equal(startedIdx, 17);
    assert.deepEqual(st.waits, ['bigoal']);
    const evs = s.takeEvents();
    assert.equal(evs[0].k, 'bigoal');
    assert.equal(evs[0].startShown, 17);
    assert.equal(evs[0].armed, true);
    s.resolveBigGoal();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op83 emits chapter-clear, clears netFlag, and releases via resolveNet', () => {
    const chunk3 = buildChunk([{
      id: 1705,
      cmds: [
        { op: 83, args: patchArgs([[0, 'u32', 0]]) },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1705);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['network']);
    const evs = s.takeEvents();
    assert.equal(evs[0].k, 'chapter-clear');
    assert.equal(evs[0].chapter, 0);
    assert.equal(evs[0].req, undefined, 'no invented req number (Q-progress §1a)');
    s.resolveNet();
    assert.equal(s.tick(1016).state, 'done');
  });
});

describe('chapter transition end-to-end on real bytes (Q-progress §1/§2)', () => {
  // op83 @0x11109a is `SetSwitchClearChapter(ch) + SetGoTitle + save/DG` (verified
  // against the case body + opcodes.js op208's identical call list). The block
  // bands clear node indices 0..15 (the 16 SUBCHAPTER mains, Q-progress §1b).
  const runTo = (chunkIdx, start, maxTicks = 1200, gs = null) => {
    const chunks = new Map([[1, realChunk(1)]]);
    for (const c of chunkIdx) chunks.set(c, realChunk(c));
    const s = createRoP5Session({ chunks, gameState: gs ?? sweepStub() });
    s.fireBlock(start);
    const evs = [];
    let now = 1000;
    for (let i = 0; i < maxTicks; i++) {
      const st = s.tick(now);
      now += 16;
      evs.push(...s.takeEvents());
      for (const w of st.waits) releaseWait(s, w);
      if (st.state === 'done') return { s, evs, done: true };
    }
    return { s, evs, done: false };
  };
  it('the node-0 clear scene (block 3015, chunk 5) plays dialogue then fires op83 -> chapter-clear(node 0)', () => {
    const { s, evs, done } = runTo([5], 3015);
    assert.ok(done, 'block 3015 runs to done on the real bytes');
    assert.equal(s.state().finishedBlock, 3015);
    const clearEv = evs.find((e) => e.k === 'chapter-clear');
    assert.ok(clearEv, 'chapter-clear emitted');
    assert.equal(clearEv.chapter, 0, 'op83 operand = cleared node 0');
    assert.equal(clearEv.req, undefined, 'no invented req number (§1a)');
    assert.ok(evs.some((e) => e.k === 'print'), 'the clear scene carries real dialogue first');
  });
  it('block 3012 (chunk 5) plays 50 real lines then clears node 0 via op83', () => {
    const { s, evs, done } = runTo([5], 3012);
    assert.ok(done, 'block 3012 runs to done');
    assert.ok(evs.some((e) => e.k === 'chapter-clear' && e.chapter === 0), 'clears node 0');
    const prints = s.vmPrintState().backlog;
    assert.ok(prints.length >= 40, `a full episode of dialogue (${prints.length} lines)`);
  });
  it('episode scene 17002 (chunk 19) runs to done with real Korean dialogue', () => {
    const { done, s } = runTo([19], 17002);
    assert.ok(done, 'block 17002 runs to done on the real bytes');
    const prints = s.vmPrintState().backlog;
    assert.ok(prints.length > 0, 'dialogue mounted');
    assert.ok(prints[0].text.includes('천에 덮인 시신'), `first line: ${prints[0].text}`);
    assert.ok(prints.length >= 10, `episode plays (${prints.length} lines)`);
  });
  it('episode scene 16002 (chunk 18) runs to done with 20 lines', () => {
    const { done, s } = runTo([18], 16002);
    assert.ok(done, 'block 16002 runs to done');
    assert.ok(s.vmPrintState().backlog.length >= 15, 'rich episode dialogue');
  });
  it('an episode CONTROLLER (17000) halts on the server-fed getSwitchEvent, never a stub value (§1c)', () => {
    // The play loop's host supplies only PROVEN / offline-invariant reads; every
    // server-fed GameSwitch byte (getSwitchEvent/op216) is left to the session's
    // named throw. The controller opens on op216, so it halts by name rather
    // than the loop inventing a switch value — the offline entry is the SCENE.
    const gs = {
      getLoadingGuard: () => 0, getSwitchNetGuard: () => 0, getSwitchCollData: () => 0,
      getSwitchClearChapter: () => 0, getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
      setSwitchGoalState: () => {}, startBigGoalIdx: () => {}, setSwitchGoalShown: () => {},
    };
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [19, realChunk(19)]]),
      gameState: gs,
    });
    s.fireBlock(17000);
    let threw = null;
    try { s.tick(1000); s.tick(1016); } catch (e) { threw = e.message; }
    assert.match(String(threw), /unknown-game-query:getSwitchEvent/, String(threw));
  });
});

// ============================================================================
// [p5-AA] THE MOUNT ROUND: the Z-H3 reducers are driven from the polls, the
// W state-load verb exists, and the op146 double-arm question is SETTLED
// from the installer table itself. Record: AA-mount.md §1.
// ============================================================================

const installer146Fixture = JSON.parse(fs.readFileSync(
  path.join(fix, 'installer146.json'), 'utf8',
));

describe('p5-AA: op146 arm arbitration (the installer table is the judge)', () => {
  it('SetThreadFunc @0x1108c8 jump table maps op146 -> 0x11208b (RunQTE_Tab) and op237 -> 0x11381d (ShowAllLastSmallGoal)', () => {
    const m = installer146Fixture.meta;
    assert.equal(m.func, 'cGameScript::SetThreadFunc CODE 0x1108c8');
    assert.equal(m.table, '0x110918 (adr r1,#8 @0x11090e; idx = op-61; word u32)');
    assert.equal(m.op146.case, '0x11208a', 'the ONLY op146 installer arm (code addr, thumb bit stripped)');
    assert.equal(m.op146.word, '0x1773');
    assert.equal(m.op237.case, '0x11381c', '0x11381d is op237, NOT a second op146 arm');
    assert.equal(m.op237.word, '0x2f05');
    // Body bytes: op146 arm opens `mov r0,r5; bl #0x10ffb2` (StopSkip) +
    // `ldrb r3,[r0,#4]` (@4.0 gate) — the RunQTE_Tab 6-arg shape @0x1120da-ec;
    // op237 arm is `ldr r3,[pc,#0x34c]; ldr r3,[r4,r3]; ldr r0,[r3]` then
    // the tail `b.w #0x11a4d8` (ShowAllLastSmallGoal).
    assert.ok(m.op146Body.startsWith('2846fdf7'), 'op146 arm head: mov r0,r5 + bl.w StopSkip @0x10ffb2');
    assert.ok(m.op237Body.startsWith('d34b'), 'op237 arm head (ldr literal pool)');
    // The POLL side stays what it was: tbh @0x11013e idx op-65, op146 ->
    // halfword 0x0110 -> branchlet @0x11035e (@0x140010 QTE proc).
    assert.equal(m.poll146Hw, '0x110');
    assert.equal(m.poll146Target, '0x11035e');
  });
  it('vm.js dispatches that arbitration: op146 parks qte, op237 is the sync goal op', () => {
    const q146 = sweepSession(buildChunk([{ id: 1620, cmds: [{ op: 146 }, { op: 2 }] }]));
    q146.fireBlock(1620);
    const t1 = q146.tick(1000);
    assert.deepEqual(t1.waits, ['qte']);
    assert.deepEqual(q146.takeEvents().filter((e) => e.k === 'qte').map((e) => [e.op, e.name]), [[146, 'RunQTE_Tab']]);
    assert.deepEqual(q146.vmRunnerState().qte.args.length, 6, 'the 6-arg RunQTE_Tab operand list @0x1120da-ec');
    q146.resolveQTE();
    assert.equal(q146.tick(1016).state, 'done');
    const q237 = sweepSession(buildChunk([{ id: 1621, cmds: [{ op: 237 }, { op: 2 }] }]));
    q237.fireBlock(1621);
    assert.equal(q237.tick(1000).state, 'done', 'op237 is sync (tbh default 0x01f2)');
    assert.deepEqual(q237.takeEvents().map((e) => [e.op, e.k]), [[237, 'goal']]);
  });
});

describe('p5-AA: the Z-H3 runners and the W var loader', () => {
  const op = (...cmds) => sweepSession(buildChunk([{ id: 1630, cmds: [...cmds, { op: 2 }] }]));
  it('obj (op127-129) releases on the procEvent AND-over-empty arm — no verb, no field', () => {
    const s = op({ op: 127, args: patchArgs([[0, 'u16', 3], [2, 'u16', 8], [4, 'u16', 0], [6, 'u8', 0]]) });
    s.fireBlock(1630);
    const t1 = s.tick(1000);
    assert.equal(t1.state, 'busy');
    assert.deepEqual(t1.waits, ['obj']);
    assert.equal(s.tick(1016).state, 'done', 'poll @0x110344/@0x10d398: nothing pending -> done');
  });
  it('obj stays parked while a field element is pending (host seam)', () => {
    let pending = [{ type: 4, done: false }];
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1630, cmds: [{ op: 128, args: patchArgs([[0, 'u16', 2], [2, 'u16', 5]]) }, { op: 2 }] }])]]),
      gameState: { ...sweepStub(), objEventPending: () => pending },
    });
    s.fireBlock(1630);
    s.tick(1000);
    assert.deepEqual(s.tick(1016).waits, ['obj']);
    assert.deepEqual(s.tick(1032).waits, ['obj']);
    pending = [{ type: 4, done: true }];
    assert.equal(s.tick(1048).state, 'done', 'every processed element done -> AND 1 (@0x10d398)');
  });
  it('fight: StartFight @0x140a14 arms gate+fail byte+damage 10; AddFightValue parks 8 frames; damage>0 skips the fail leg', () => {
    const s = op(
      { op: 147, args: patchArgs([[0, 'u32', 27]]) },
      { op: 148, args: patchArgs([[0, 'u16', 0]]) },
    );
    s.fireBlock(1630);
    const t1 = s.tick(1000);
    assert.deepEqual(t1.waits, ['fight']);
    const rs = s.vmRunnerState();
    assert.equal(rs.fight.damage, 10, 'damage byte 10 @0x140a2e');
    assert.equal(rs.fight.countdown, 8, '@0x140a02 movs #8');
    assert.equal(rs.fight.gate, true, '[ev+0x13d] @0x140a16');
    assert.equal(rs.fight.failScript, 27, 's32[ev+0x140] @0x140a1e');
    let parks = 1;
    let last = t1;
    for (let i = 0; i < 8; i++) {
      last = s.tick(1016 + i * 16);
      if (last.waits.includes('fight')) parks += 1; else break;
    }
    assert.equal(parks, 8, 'the countdown holds exactly 8 frames (@0x140a94-9c)');
    assert.equal(last.state, 'done', 'expiry released the waiter and the block ran to End in the same call');
    assert.equal(s.state().finishedBlock, 1630, 'no fail leg fired: the same block ran to End');
    assert.equal(s.vmRunnerState().fight.countdown, 0);
  });
  it('fight: zero damage at expiry fires RunEventScript(fail + defOffset) and ExitFight clears the gate (@0x140abc-ad6)', () => {
    const s = op(
      { op: 147, args: patchArgs([[0, 'u32', 27]]) },
      { op: 148, args: patchArgs([[0, 'u16', 0xf6]]) }, // s8 = -10 -> 10-10=0
    );
    s.fireBlock(1630);
    s.tick(1000);
    for (let i = 0; i < 8; i++) s.tick(1016 + i * 16);
    const st = s.tick(1160);
    assert.equal(st.block, 27, 'the fail script took over through the FireScript mirror @0x10a295');
    assert.equal(s.vmRunnerState().fight.gate, false, 'ExitFight @0x140a8c');
  });
  it('fight: fail-script -1 sentinel passes silently (@0x140ac0 adds #1; beq)', () => {
    const s = op(
      { op: 147, args: patchArgs([[0, 'u32', 0xffffffff]]) },
      { op: 148, args: patchArgs([[0, 'u16', 0xf6]]) },
    );
    s.fireBlock(1630);
    let final = null;
    for (let i = 0; i < 12; i++) {
      final = s.tick(1000 + i * 16);
      if (final.state === 'done') break;
    }
    assert.equal(final.state, 'done');
    assert.equal(s.state().finishedBlock, 1630, 'nothing fired: the script finished 1630, no takeover');
    assert.equal(s.vmRunnerState().fight.gate, false, 'the done leg still ran ExitFight @0x140ad6');
  });
  it('inq-damage: the park arms ONLY with the Inquiry form open (@0x14946a cbz past @0x149478)', () => {
    const closed = op({ op: 153, args: patchArgs([[0, 'u16', 1], [2, 'u16', 1]]) });
    closed.fireBlock(1630);
    assert.deepEqual(closed.tick(1000).waits, ['inq-damage'], 'the thread installs like the engine (@0x113bfc)');
    assert.equal(closed.tick(1016).state, 'done', 'but the poll self-releases: [0x162] never armed (@0x14946a cbz)');
    const evsClosed = closed.takeEvents();
    assert.deepEqual(evsClosed.filter((e) => e.k === 'inq-damage').map((e) => e.armed), [false]);
    const gs = { ...sweepStub(), isInquiryFormOpen: () => true };
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1630, cmds: [{ op: 153, args: patchArgs([[0, 'u16', 1], [2, 'u16', 1]]) }, { op: 2 }] }])]]),
      gameState: gs,
    });
    s.fireBlock(1630);
    const t1 = s.tick(1000);
    assert.deepEqual(t1.waits, ['inq-damage']);
    assert.equal(s.vmRunnerState().inqDamage.armed, true, '[ev+0x162]=1 @0x149478');
    s.resolveInquiryDamage();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('[p5-S14] dead-screen: operand 1 -> state 0 (installer == idiom @0x11296c-7a, then `ite eq; moveq #4; movne #0` @0x142308-0e), publish rides vmRunnerState', () => {
    const one = op({ op: 186, args: patchArgs([[0, 'u16', 1], [2, 'u16', 2], [4, 'u8', 0]]) });
    one.fireBlock(1630);
    one.tick(1000);
    const d = one.vmRunnerState().dead;
    assert.equal(d.state, 0, 'operand 1 -> r1 = 1 -> movne #0 (the red-ramp leg)');
    assert.equal(d.artAddend, 2, 'a1 = the 764+addend art offset @0x142314');
    one.resolveDeadScreen();
    assert.equal(one.tick(1016).state, 'done');
    for (const a0 of [0, 2]) {
      const other = op({ op: 186, args: patchArgs([[0, 'u16', a0], [2, 'u16', 5], [4, 'u8', 0]]) });
      other.fireBlock(1630);
      other.tick(1000);
      assert.equal(other.vmRunnerState().dead.state, 4, `operand ${a0} -> r1 = 0 -> moveq #4 (the fade leg)`);
    }
  });
  it('[p5-S14 review] F-18: op201 show = (u16@8 == 1) and a sxth id (installer @0x112bf8-0x112c00)', () => {
    for (const [a0, show] of [[1, true], [0, false], [2, false]]) {
      const s = op({ op: 201, args: patchArgs([[0, 'u16', a0], [2, 'u16', 0xfffe]]) });
      s.fireBlock(1630);
      s.tick(1000);
      const e = s.takeEvents().find((x) => x.k === 'closeup');
      assert.deepEqual([e.show, e.id], [show, -2], `operand ${a0}: == 1 idiom, sxth @0x112bfc`);
    }
  });
  it('loadScvars mirrors LoadScpVariable @0x10c4f8 (32 values, arithmetic sign word) and refuses malformed lanes by name', () => {
    const s = sweepSession(buildChunk([{ id: 1631, cmds: [{ op: 2 }] }]));
    const values = Array.from({ length: 32 }, (_, i) => (i % 5 === 0 ? -(i + 1) * 1000 : i));
    s.loadScvars(values);
    for (let i = 0; i < 32; i++) assert.equal(s.readVar(0, i), values[i], `global[${i}]`);
    assert.throws(() => s.loadScvars([1, 2, 3]), /loadScvars: 32 value words/);
    assert.throws(() => s.loadScvars('nope'), /loadScvars: 32 value words/);
  });
  it('tick() truncates a fractional clock (op126 BigInt guard — performance.now is never an integer)', () => {
    const s = op({ op: 126, args: patchArgs([[0, 'u32', 50]]) }); // 50 SECONDS (P5-C63: the case x1000 pre-scales)
    s.fireBlock(1630);
    const t1 = s.tick(1000.5);
    assert.deepEqual(t1.waits, ['delay-ms']);
    assert.equal(s.tick(1017.9).state, 'busy');
    assert.equal(s.tick(1060.25).state, 'busy', '60 ms into a 50 s park is still busy');
    assert.equal(s.tick(51000.25).state, 'done', '50 s elapsed on truncated ms');
  });
  it('[p5-S01] P5-C63: op126 seconds pre-scale x1000 with i32 wrap (case @0x111b6c-72 muls/asrs)', () => {
    const s = op({ op: 126, args: patchArgs([[0, 'u32', 3]]) });
    s.fireBlock(1630);
    s.tick(1000);
    assert.deepEqual(s.takeEvents().filter((e) => e.k === 'delay-ms').map((e) => e.ms), [3000], '3 s arms 3000 ms (host sees scaled ms)');
    assert.equal(s.tick(3999).state, 'busy');
    assert.equal(s.tick(4000).state, 'done', 'elapsed == limit releases (signed i64 cmp @0x13f5a4)');
    // 0xffffffff seconds = i32 -1: the muls wraps to -1000 ms and the signed
    // poll releases at once (elapsed 0 >= -1000).
    const w = op({ op: 126, args: patchArgs([[0, 'u32', 0xffffffff]]) });
    w.fireBlock(1630);
    w.tick(1000);
    assert.deepEqual(w.takeEvents().filter((e) => e.k === 'delay-ms').map((e) => e.ms), [-1000]);
    assert.equal(w.tick(1000).state, 'done', 'negative (wrapped) limits release instantly');
  });
});



describe('p5-BA: seam-census dispatches (op155 clue ramp, op196 staff park, op258 req)', () => {
  const opBA = (...cmds) => sweepSession(buildChunk([{ id: 1660, cmds: [...cmds, { op: 2 }] }]));
  it('op155 SetClue parks on the GameEvSpClue ramp and self-releases at the clamp', () => {
    // Case @0x1122a6: StopSkip @0x10ffb2 + sxth(u16@8)/sxth(u16@10) @0x1122d6;
    // tail b @0x146488 -> AddClue @0x17fac0 (@0x17faa4 fade=0, @0x17fab2->@0x17fa6a
    // SetState(1), @0x17faec sound 0x4d). Poll arm @0x110392 -> @0x140dd4 ->
    // @0x17fb78: +5 uxtb (@0x17fb8a), sxtb<=50 busy (@0x17fb98 ble), past the
    // clamp fade=50 + SetState(3) + DONE (@0x17fb9c-@0x17fba8).
    const s = opBA({ op: 155, args: patchArgs([[0, 'u16', 3], [2, 'u16', 7]]) });
    s.fireBlock(1660);
    const t1 = s.tick(1000);
    assert.equal(t1.state, 'busy');
    assert.deepEqual(t1.waits, ['clue']);
    let st = t1;
    let polls = 0;
    while (st.state === 'busy' && polls < 30) { polls += 1; st = s.tick(1000 + 16 * (polls + 1)); }
    assert.equal(st.state, 'done', 'the ramp completes on its own (no verb)');
    assert.equal(polls, 11, '5,10,...,50 busy then 55>50 done at the 11th poll');
    const ev = s.takeEvents().find((e) => e.op === 155);
    assert.deepEqual([ev.k, ev.a, ev.b, ev.soundId], ['clue', 3, 7, 0x4d]);
  });
  it('op196 StartStaff parks on [ev+0x1f8]^1 (@0x11041c) and resolveStaff releases it', () => {
    // Case @0x113574 tail-b @0x14992c: strb 1,[ev+0x1f8] @0x149936; no StopSkip.
    const s = opBA({ op: 196 });
    s.fireBlock(1660);
    const t1 = s.tick(1000);
    assert.equal(t1.state, 'busy');
    assert.deepEqual(t1.waits, ['staff']);
    assert.equal(s.tick(1016).state, 'busy', 'the roll has not cleared the byte');
    s.resolveStaff(); // the @0x1497c6 teardown write the DRAW proc performs at roll end
    assert.equal(s.tick(1032).state, 'done');
    assert.ok(s.takeEvents().some((e) => e.k === 'staff-start' && e.form === 0x48));
  });
  it('op258 arms the CONSTANT req 0x4c (@0x113a6a) and polls the plain net byte', () => {
    const s = opBA({ op: 258, args: patchArgs([[0, 'u32', 0x4c7]]) });
    s.fireBlock(1660);
    const t1 = s.tick(1000);
    assert.deepEqual(t1.waits, ['network']); // tbh 01c6 arm @0x1104ca ([0x36d])
    const ev = s.takeEvents().find((e) => e.k === 'network');
    assert.equal(ev.req, 0x4c, 'u32@8 is the PAYLOAD (@0x113a26), the req is a constant');
    assert.equal(ev.itemIndex, 0x4c7);
    s.resolveNet();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('resolveClue fast-forwards the state-1 ramp; the poll completes it (fade 50, state 3)', () => {
    const s = opBA({ op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0]]) });
    s.fireBlock(1660);
    assert.deepEqual(s.tick(1000).waits, ['clue']);
    s.resolveClue();
    assert.equal(s.tick(1016).state, 'done');
  });
});

// ---- [p5-S04] P5-C05 clue/subs/insight follow-ups + P5-C22 op151 ----
describe('[p5-S04] clue/subs/insight follow-ups + op151', () => {
  const clueSession = (stub, blocks) => createRoP5Session({
    chunks: new Map([[1, realChunk(1)], [3, buildChunk(blocks)]]),
    gameState: stub,
  });
  const spyStub = (slots = 3) => {
    const sw = [];
    return {
      sw,
      stub: {
        ...sweepStub(),
        getClueSlotCount: () => slots,
        setSwitchEvent: (id, v) => sw.push([id, v]),
      },
    };
  };
  const tickUntil = (s, pred, startMs = 1000, cap = 200) => {
    let t = startMs;
    for (let i = 0; i < cap; i += 1) {
      const st = s.tick(t);
      t += 16;
      if (pred(st, s)) return st;
    }
    throw new Error('tickUntil cap');
  };
  const op156 = (slot) => ({ op: 156, args: [slot & 0xff, (slot >> 8) & 0xff, 0, 0] });

  it('full clue chain: op155 -> 3x op156 -> re-fire only when all slots match', () => {
    const { sw, stub } = spyStub(3);
    const s = clueSession(stub, [
      {
        id: 1661,
        cmds: [
          { op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1662]]) },
          op156(2), op156(0), op156(1), { op: 2 },
        ],
      },
      { id: 1662, cmds: [{ op: 205, args: patchArgs([[0, 'u16', 900], [2, 'i8', 1]]) }, { op: 2 }] },
    ]);
    s.loadDefOffset(0, false);
    s.fireBlock(1661);
    // op155: install tick + 11 polls (fade 0..55>50 at the 11th); the same
    // tick then installs op156(2) (state 2).
    assert.deepEqual(s.tick(1000).waits, ['clue']);
    let polls = 0;
    while (s.vmClueState().state === 1 && polls < 30) { polls += 1; s.tick(1000 + 16 * polls); }
    assert.equal(polls, 11);
    let cs = s.vmClueState();
    assert.equal(cs.state, 2);
    assert.equal(cs.row, 0);
    assert.equal(cs.slots, 3);
    assert.deepEqual(cs.revealed, [0, 0, 1, 0, 0]);
    assert.equal(cs.acquired, 0);
    assert.equal(cs.fireId, 1662);
    assert.equal(cs.active, true);
    assert.deepEqual(sw, [], 'no fire until all slots');

    const waitAcquired = (want) => tickUntil(s, () => s.vmClueState().acquired === want);
    waitAcquired(1);
    assert.deepEqual(sw, [], '1/3: no fire');
    waitAcquired(2);
    assert.deepEqual(sw, [], '2/3: no fire');
    waitAcquired(3);
    cs = s.vmClueState();
    assert.equal(cs.state, 3);
    assert.deepEqual(cs.revealed, [1, 1, 1, 0, 0]);
    assert.deepEqual(sw, [[900, 1]], 'all slots: the b3=0 (ADD defOffset) fire lands 1662');
  });

  it('op155 re-fire is ADD band-relative (b3=0): b + defOffset -> unknown-block', () => {
    const { stub } = spyStub(1);
    const s = clueSession(stub, [
      { id: 1661, cmds: [{ op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 11]]) }, op156(0), { op: 2 }] },
    ]);
    s.loadDefOffset(9000, false);
    s.fireBlock(1661);
    assert.throws(
      () => tickUntil(s, () => s.vmClueState().acquired === 1),
      /unknown-block:9011/,
      'b=11 + defOffset 9000 targets 9011 (ADD), proving b3=0',
    );
  });

  it('Draw sequence: dimAlpha 50..10 then null; revealed scale walks the LUT', () => {
    const { stub } = spyStub(3);
    const s = clueSession(stub, [
      {
        id: 1661,
        cmds: [{ op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1662]]) }, op156(2), { op: 2 }],
      },
      { id: 1662, cmds: [{ op: 2 }] },
    ]);
    s.loadDefOffset(0, false);
    s.fireBlock(1661);
    let t = 1000;
    for (let g = 0; g < 200; g += 1) {
      s.tick(t, { drawClue: false }); t += 16;
      if (s.vmClueState().state !== 1) break;
    }
    assert.equal(s.vmClueState().state, 2);
    assert.equal(s.vmClueState().reveal, 0);
    const dims = [];
    const scales = [];
    for (let i = 0; i < 10; i += 1) {
      const p = s.drawClue();
      assert.ok(p, `draw ${i}`);
      dims.push(p.dimAlpha);
      const r2 = p.revealed.find((r) => r.slot === 2);
      scales.push(r2.scale);
      assert.equal(r2.alpha, 50);
      assert.ok(p.icons.every((ic) => ic.alpha === 50), 'icons alpha 50 in state 2');
      s.tick(t, { drawClue: false }); t += 16;
    }
    assert.deepEqual(dims, [50, 40, 30, 20, 10, null, null, null, null, null]);
    assert.deepEqual(scales, [107, 105, 103, 100, 98, 96, 95, 96, 98, 100]);
    assert.equal(s.vmClueState().state, 3, 'the poll ends state 2 before an 11th draw');
  });

  it('already-acquired slot: GetClue sets state 0 and parks forever (ProcClue dead park)', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const { stub } = spyStub(1);
      const s = clueSession(stub, [
        {
          id: 1661,
          cmds: [
            { op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1662]]) },
            op156(1), op156(1), { op: 2 },
          ],
        },
        { id: 1662, cmds: [{ op: 2 }] },
      ]);
      s.loadDefOffset(0, false);
      s.fireBlock(1661);
      let t = 1000;
      for (let g = 0; g < 200; g += 1) {
        s.tick(t); t += 16;
        if (s.vmClueState().state !== 1) break;
      }
      // first op156(1) reveals + completes
      for (let g = 0; g < 200 && s.vmClueState().acquired === 0; g += 1) { s.tick(t); t += 16; }
      // second op156(1): already acquired -> state 0
      s.tick(t); t += 16;
      assert.equal(s.vmClueState().state, 0);
      for (let i = 0; i < 30; i += 1) { s.tick(t); t += 16; }
      assert.deepEqual(s.waits(), ['clue'], 'still parked in the dead state');
      assert.equal(s.drawClue(), null);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  it('mode gate: mode 1 draws states 1/2 only; mode 0 with active draws state 3; op157 ends', () => {
    const { stub } = spyStub(3);
    const s = clueSession(stub, [
      {
        id: 1661,
        cmds: [
          { op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1662]]) },
          op156(0), { op: 2 },
        ],
      },
      { id: 1662, cmds: [{ op: 2 }] },
    ]);
    s.loadDefOffset(0, false);
    s.fireBlock(1661);
    s.setInGameState(1); // mode 1 (arg = netState11 = 0)
    s.tick(1000, { drawClue: false }); // install op155, state 1
    assert.equal(s.vmClueState().state, 1);
    const d1 = s.drawClue(); // mode 1 still draws state 1 (arg 0)
    assert.equal(d1.state, 1);
    assert.equal(d1.dimAlpha, null, 'no dim in state 1');
    // drive op155 to the op156(0) install (state 2)
    let t = 1016;
    for (let g = 0; g < 200; g += 1) {
      s.tick(t, { drawClue: false }); t += 16;
      if (s.vmClueState().state !== 1) break;
    }
    assert.equal(s.vmClueState().state, 2);
    const d2 = s.drawClue(); // mode 1 state 2 draws (arg 0)
    assert.equal(d2.state, 2);
    assert.equal(d2.dimAlpha, 50);
    // finish op156 -> state 3 (default draws advance the reveal)
    for (let g = 0; g < 200 && s.vmClueState().acquired === 0; g += 1) { s.tick(t); t += 16; }
    assert.equal(s.vmClueState().state, 3);
    s.setInGameState(1); // mode 1, arg = netState11 = 0
    assert.equal(s.drawClue(), null, 'mode 1, arg 0: state 3 does not draw');
    // mode 0 with an active clue: state 3 DOES draw
    s.setInGameState(0);
    const d3 = s.drawClue();
    assert.equal(d3.state, 3);
    assert.ok(d3.icons.every((ic) => ic.alpha === 50));
    // op157 EndClue -> no draw, active false
    const e = clueSession(stub, [{ id: 1661, cmds: [
      { op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 1662]]) },
      op156(0), { op: 157 }, { op: 2 },
    ] }, { id: 1662, cmds: [{ op: 2 }] }]);
    e.loadDefOffset(0, false);
    e.fireBlock(1661);
    for (let g = 0; g < 400 && e.vmClueState().active; g += 1) e.tick(1000 + 16 * g);
    assert.equal(e.vmClueState().active, false);
    assert.equal(e.drawClue(), null);
  });

  it('op156 operand: low halfword slot / indirect var / oob refusal / sound ids', () => {
    // direct u16 0x0102 -> slot 2
    const mk = (cmds, stub = sweepStub()) => {
      const s = clueSession(stub, [{ id: 1661, cmds: [...cmds, { op: 2 }] }]);
      s.fireBlock(1661);
      return s;
    };
    const s1 = mk([{ op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0]]) },
      { op: 156, args: [0x02, 0x01, 0, 0] }]);
    let t = 1000;
    for (let g = 0; g < 200; g += 1) { s1.tick(t); t += 16; if (s1.vmClueState().state !== 1) break; }
    const g1 = s1.takeEvents().find((e) => e.k === 'clue-get');
    assert.equal(g1.slot, 2);
    assert.equal(g1.soundId, 0x4e);
    // indirect @4.0 var 3 -> slot 3
    const s2 = mk([assign(3, 0x103), { op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0]]) },
      { op: 156, args: patchArgs([[0, 'u16', 3]]), f4: 1 }]);
    let t2 = 1000;
    for (let g = 0; g < 200; g += 1) { s2.tick(t2); t2 += 16; if (s2.vmClueState().state !== 1) break; }
    const g2 = s2.takeEvents().find((e) => e.k === 'clue-get');
    assert.equal(g2.slot, 3);
    // oob: slot 5 (thrown when op156 installs, the same tick op155 clamps)
    const s3 = mk([{ op: 155, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0]]) },
      { op: 156, args: [5, 0, 0, 0] }]);
    let t3 = 1000;
    let threw = null;
    try {
      for (let g = 0; g < 200; g += 1) { s3.tick(t3); t3 += 16; if (s3.vmClueState().state !== 1) break; }
    } catch (err) { threw = err; }
    assert.match(String(threw), /clue-slot-oob:5/);
  });

  it('op161: byte-exact meter subtraction (wrap -> clamp), 8-frame shake park', () => {
    const subsStart = { op: 158, args: patchArgs([[0, 'u32', 0], [4, 'u32', 0], [8, 'u16', 0]]) };
    // meter starts 10 (op158 @0x149b9e)
    const mk161 = (...cmds) => {
      const s = clueSession(sweepStub(), [{ id: 1661, cmds: [subsStart, ...cmds, { op: 2 }] }]);
      s.fireBlock(1661);
      let t = 1000;
      s.tick(t); t += 16; // op158 (one-frame subs pass-through)
      s.tick(t); t += 16;
      return s;
    };
    // 161(2): meter 8, shake 8 on the install tick; + 7 busy polls, done 8th
    const s = mk161({ op: 161, args: patchArgs([[0, 'i16', 2]]) });
    assert.equal(s.subsState().meter, 8);
    assert.equal(s.subsState().shake, 8);
    let st = s.tick(2000);
    assert.deepEqual(st.waits, ['subs-damage']);
    let busy = 0;
    let t = 2016;
    while (st.state === 'busy' && busy < 12) { st = s.tick(t); t += 16; busy += 1; }
    assert.equal(st.state, 'done');
    assert.equal(busy, 7, 'install + 7 busy polls, done on the 8th');
    const ev = s.takeEvents().find((e) => e.k === 'subs-damage');
    assert.deepEqual([ev.delta, ev.meter, ev.shake, ev.fightSpr], [2, 8, 8, 1]);
    // byte wrap: 161(-200) from 10 -> 0 (s8(210) < 0); old JS clamp gave 10
    const sa = mk161({ op: 161, args: patchArgs([[0, 'i16', -200]]) });
    sa.tick(2000);
    assert.equal(sa.subsState().meter, 0);
    // 161(300) from 10 -> 0 too
    const sb = mk161({ op: 161, args: patchArgs([[0, 'i16', 300]]) });
    sb.tick(2000);
    assert.equal(sb.subsState().meter, 0);
    // fresh (no op158): meter 0 -> 161(2) = 0
    const sf = clueSession(sweepStub(), [{ id: 1661, cmds: [{ op: 161, args: patchArgs([[0, 'i16', 2]]) }, { op: 2 }] }]);
    sf.fireBlock(1661);
    sf.tick(1000);
    assert.equal(sf.subsState().meter, 0);
  });

  it('op162: sync close on 0; threaded success leg with the HALFWORD==1 rule', () => {
    const subsStart = { op: 158, args: patchArgs([[0, 'u32', 0], [4, 'u32', 0], [8, 'u16', 0]]) };
    // (0): sync close
    {
      const s = clueSession(sweepStub(), [{ id: 1661, cmds: [subsStart, { op: 162, args: [0, 0, 0, 0] }, { op: 2 }] }]);
      s.fireBlock(1661);
      s.tick(1000); // op158 pass-through
      const st = s.tick(1016);
      assert.equal(st.state, 'done');
      assert.deepEqual(s.subsState(), { open: false, busy: false, meter: 10, shake: 0 });
      const ev = s.takeEvents().find((e) => e.k === 'subs-end');
      assert.equal(ev.success, false);
      assert.deepEqual(ev.deadForms, [7, 6, 2, 26, 27, 18, 19, 22, 31, 25, 72]);
    }
    // (1) with subs open: parks until resolveSubs
    {
      const s = clueSession(sweepStub(), [{ id: 1661, cmds: [subsStart, { op: 162, args: patchArgs([[0, 'u16', 1]]) }, { op: 2 }] }]);
      s.fireBlock(1661);
      s.tick(1000);
      const st = s.tick(1016);
      assert.equal(st.state, 'busy');
      assert.deepEqual(st.waits, ['subs']);
      assert.equal(s.subsState().busy, true);
      s.resolveSubs();
      assert.equal(s.tick(1032).state, 'done');
    }
    // (1) with no op158: success leg but no open form -> done next poll
    {
      const s = clueSession(sweepStub(), [{ id: 1661, cmds: [{ op: 162, args: patchArgs([[0, 'u16', 1]]) }, { op: 2 }] }]);
      s.fireBlock(1661);
      const st = s.tick(1000);
      assert.equal(st.state, 'busy');
      assert.deepEqual(st.waits, ['subs']);
      assert.equal(s.tick(1016).state, 'done');
    }
    // (2): NOT threaded, but busy stays true (success leg with the form open)
    {
      const s = clueSession(sweepStub(), [{ id: 1661, cmds: [subsStart, { op: 162, args: patchArgs([[0, 'u16', 2]]) }, { op: 2 }] }]);
      s.fireBlock(1661);
      s.tick(1000);
      const st = s.tick(1016);
      assert.equal(st.state, 'done');
      assert.equal(s.subsState().busy, true);
    }
    // @4.0 var 0x10001: threaded (halfword == 1), success true
    {
      const s = clueSession(sweepStub(), [{ id: 1661, cmds: [
        assign(5, 0x10001),
        subsStart,
        { op: 162, args: patchArgs([[0, 'u16', 5]]), f4: 1 },
        { op: 2 },
      ] }]);
      s.fireBlock(1661);
      s.tick(1000); // assign
      s.tick(1016); // op158
      const st = s.tick(1032);
      assert.equal(st.state, 'busy', 'threaded via the low halfword == 1');
      assert.deepEqual(st.waits, ['subs']);
    }
  });

  it('op164: StopSkip, four signed operands, candles from [ev+0x185], insight park', () => {
    const s = clueSession(sweepStub(), [{ id: 1661, cmds: [
      { op: 164, args: patchArgs([[0, 'i16', 2], [2, 'i16', 3], [4, 'i16', 443], [6, 'i16', 444]]) },
      { op: 2 },
    ] }]);
    s.setSkip(true);
    s.setInsightCandles(5);
    s.fireBlock(1661);
    const st = s.tick(1000);
    assert.equal(st.state, 'busy');
    assert.deepEqual(st.waits, ['insight']);
    const ev = s.takeEvents().find((e) => e.k === 'insight-continue');
    assert.deepEqual([ev.a, ev.b, ev.c, ev.d, ev.candles, ev.insightState], [2, 3, 443, 444, 5, 1]);
    assert.equal(s.state().skip, false, 'StopSkip cleared [ev+8]');
    s.resolveInsight();
    assert.equal(s.tick(1016).state, 'done');
    // 0xffff operand reads as -1
    const s2 = clueSession(sweepStub(), [{ id: 1661, cmds: [
      { op: 164, args: patchArgs([[0, 'i16', -1], [2, 'i16', 0], [4, 'i16', 0], [6, 'i16', 0]]) },
      { op: 2 },
    ] }]);
    s2.fireBlock(1661);
    s2.tick(1000);
    assert.equal(s2.takeEvents().find((e) => e.k === 'insight-continue').a, -1);
  });

  it('op151: sync gauge-cell preview; applied tracks the inquiry form; signed v', () => {
    const mk151 = (args, extra = {}) => {
      const s = clueSession({ ...sweepStub(), ...extra }, [{ id: 1661, cmds: [{ op: 151, args }, { op: 2 }] }]);
      s.fireBlock(1661);
      return s;
    };
    const s = mk151(patchArgs([[0, 'i16', -4]]));
    const st = s.tick(1000);
    assert.equal(st.state, 'done');
    assert.deepEqual(st.waits, []);
    let ev = s.takeEvents().find((e) => e.k === 'inq-gauge');
    assert.equal(ev.v, -4);
    assert.equal(ev.applied, false); // isInquiryFormOpen false
    // applied follows the form
    const s2 = mk151(patchArgs([[0, 'i16', 4]]), { isInquiryFormOpen: () => true });
    s2.tick(1000);
    ev = s2.takeEvents().find((e) => e.k === 'inq-gauge');
    assert.equal(ev.v, 4);
    assert.equal(ev.applied, true);
    // var 0x1fffe -> -2
    const s3 = mk151(patchArgs([[0, 'u16', 5]]), {});
    // set var 5 = 0x1fffe first via assign
    const s4 = clueSession(sweepStub(), [{ id: 1661, cmds: [
      assign(5, 0x1fffe),
      { op: 151, args: patchArgs([[0, 'u16', 5]]), f4: 1 },
      { op: 2 },
    ] }]);
    s4.fireBlock(1661);
    s4.tick(1000);
    s4.tick(1016);
    assert.equal(s4.takeEvents().find((e) => e.k === 'inq-gauge').v, -2);
    void s3;
  });

  it('bookkeeping: dispatch events + WAITS carries subs-damage', () => {
    // op151 emits inq-gauge (not qte) and op162(0) emits subs-end, both sync
    const s = sweepSession(buildChunk([{
      id: 1661,
      cmds: [
        { op: 151, args: patchArgs([[0, 'i16', 1]]) },
        { op: 162, args: [0, 0, 0, 0] },
        { op: 2 },
      ],
    }]));
    s.fireBlock(1661);
    s.tick(1000);
    const evk = s.takeEvents().map((e) => `${e.op}:${e.k}`);
    assert.ok(evk.includes('151:inq-gauge'));
    assert.ok(evk.includes('162:subs-end'));
    // op161 emits subs-damage (parks)
    const s2 = sweepSession(buildChunk([{ id: 1661, cmds: [{ op: 161, args: patchArgs([[0, 'i16', 1]]) }, { op: 2 }] }]));
    s2.fireBlock(1661);
    s2.tick(1000);
    assert.ok(s2.takeEvents().map((e) => `${e.op}:${e.k}`).includes('161:subs-damage'));
    assert.equal(typeof ROP5_VM_WAITS['subs-damage'], 'string');
  });
});

// ---- [p5-CA] round 8's mount: op247 released + the fade ramp + vmFadeState ----
describe('p5-CA: op247 flashlight released + the fade ramp (vmFadeState)', () => {
  const opCA = (...cmds) => sweepSession(buildChunk([{ id: 1699, cmds: [...cmds, { op: 2 }] }]));

  it('op247 is NOT refused any more: first activate idles and the park lifts', () => {
    // Installer @0x113728 (`ldrsb r1,[r0,#8]` + tail `b.w #0x10d4b4`); the poll
    // @0x110478 -> ProcForScriptEvent @0x117355 is done on the idle Dummy state
    // (roP5FlashPollDone). A cold activation lands idle -> releases next frame.
    const s = opCA({ op: 247, args: patchArgs([[0, 'i8', 1]]) });
    s.fireBlock(1699);
    const t1 = s.tick(1000);
    assert.deepEqual(t1.waits, ['flashlight'], 'the park is named, not an unknown-opcode throw');
    assert.equal(t1.state, 'busy');
    assert.equal(s.tick(1016).state, 'done', 'idle state 0 -> the poll passes');
    const ev = s.takeEvents().find((e) => e.k === 'flashlight');
    assert.ok(ev && ev.a1 === 1, 'ActivateFlashLight(a1) published');
    assert.equal(s.vmRunnerState().flashlight.instance, true);
  });

  it('op247 re-activation enters a transition that ramps to idle and releases', () => {
    // A1=1 then A1=2 (@0x11782c arms the second one on the live instance ->
    // state 3, the grow transition @0x1177ac +10/frame up to 0x14a).
    const s = opCA(
      { op: 247, args: patchArgs([[0, 'i8', 1]]) },
      { op: 247, args: patchArgs([[0, 'i8', 2]]) },
    );
    s.fireBlock(1699);
    let st = s.tick(1000); // first activate parks
    let guard = 0;
    while (st.state === 'busy' && guard < 40) { st = s.tick(1000 + 16 * (++guard + 1)); }
    assert.equal(st.state, 'done', 'the transition (state 3) reaches idle (state 1)');
    assert.ok(guard >= 5, `the radius ramped over ${guard} polls (230->330 in +10 steps)`);
  });

  it('the fade flag table matches @0x112584-a0 (165/168=2, 166/167/169=1) and layer=op>=168', () => {
    const flags = {};
    const layers = {};
    for (const op of [165, 166, 167, 168, 169]) {
      const s = opCA({ op, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0], [4, 'u16', 0], [6, 'u16', 2]]) });
      s.fireBlock(1699);
      s.tick(1000);
      const ev = s.takeEvents().find((e) => e.op === op && e.k === 'fadestate');
      flags[op] = ev.flag;
      layers[op] = ev.ch;
    }
    assert.deepEqual(flags, { 165: 2, 166: 1, 167: 1, 168: 2, 169: 1 }, 'ADC+remap direction (F-BD1 bytes)');
    assert.deepEqual(layers, { 165: 0, 166: 0, 167: 0, 168: 1, 169: 1 }, 'draw layer (op167 shares layer 0)');
  });

  it('a fade parks (no same-frame release), ramps the published alpha, and self-completes', () => {
    // op165 flag 2 (fade-OUT to colour), limit = extra = 3 (@0x13ff6c +1/frame,
    // done @0x13ff7a). vmFadeState exposes the live alpha (the seam scene.js
    // documents as `vmFadeState`).
    const s = opCA({ op: 165, args: patchArgs([[0, 'u16', 255], [2, 'u16', 255], [4, 'u16', 255], [6, 'u16', 3]]) });
    s.fireBlock(1699);
    const t1 = s.tick(1000);
    assert.equal(t1.state, 'busy');
    assert.deepEqual(t1.waits, ['fadestate'], 'the fade thread parks (was a same-frame release)');
    const f0 = s.vmFadeState();
    assert.equal(f0.layer0.r, 255, 'c1 -> RED (byte order closed by P5-CB @0x18ec30)');
    assert.equal(f0.layer1, null, 'op165 is layer 0 only');
    const alphas = [];
    let st = t1;
    let polls = 0;
    while (st.state === 'busy' && polls < 12) {
      st = s.tick(1000 + 16 * (++polls + 1));
      alphas.push(s.vmFadeState().layer0?.alpha ?? 1);
    }
    assert.equal(st.state, 'done', 'the ramp reaches its limit and the park lifts on its own');
    assert.ok(alphas.length >= 3, `the fade held ${alphas.length} frames (limit 3)`);
    assert.ok(alphas[0] <= alphas[alphas.length - 1], 'a fade-OUT alpha climbs toward full cover');
    assert.deepEqual(s.vmFadeState().layer0, { active: true, alpha: 1, r: 255, g: 255, b: 255 }, 'fade-OUT holds final cover after done');
  });

  it('op69 (limit 0) is an instant fade: parks then releases without a held ramp', () => {
    // 2 of 3056 fades carry extra==0: the snap-to-limit @0x13fe64 path.
    const s = opCA({ op: 166, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0], [4, 'u16', 0], [6, 'u16', 0]]) });
    s.fireBlock(1699);
    const t1 = s.tick(1000);
    assert.deepEqual(t1.waits, ['fadestate']);
    assert.equal(s.tick(1016).state, 'done', 'counter(0) >= limit(0) -> done next poll');
  });
});


describe('[p5-DA] the GameSwitch flag store (local save state, not server)', () => {
  const gsModel = () => {
    const gs = createRoP5GameSwitch();
    return { gs, stub: { ...sweepStub(),
      getSwitchEvent: (id) => gs.getSwitchEvent(id),
      setSwitchEvent: (id, v) => gs.setSwitchEvent(id, v),
      getMainCharacter: () => gs.getMainCharacter(),
      setMainCharacter: (v) => gs.setMainCharacter(v) } };
  };
  const mkGs = (cmds) => {
    const { gs, stub } = gsModel();
    // Synthetic block 1510 in chunk 3 (file 2 — the same id/chunk the
    // calls-and-jumps describe proves loadable).
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1510, cmds }])]]),
      gameState: stub,
      rng: () => 0,
    });
    return { s, gs };
  };

  it('op205 -> op216 end-to-end: AND7 over {47,-1x6} reads the flag back as 1', () => {
    // op205 @0x112c88 (id = sxth u16@8, val = s8@10 -> SetSwitchEvent
    // @0x11a038); op216 @0x11300d AND7 (i16 ids @8..0x14 with -1 skipped
    // @0x113042-44, dest s8@22). Both operands DIRECT (@4.0 clear) — the
    // corpus shape (309/309 op216 instances in the closures are direct).
    const { s } = mkGs([
      { op: 205, args: [...u16le(47), 1, 0] },
      { op: 216, args: [...u16le(47), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), 3] },
      { op: 2 },
    ]);
    s.fireBlock(1510);
    for (let i = 0; i < 12 && s.state().state !== 1; i++) s.tick(1000 + i * 16);
    assert.equal(s.readVar(0, 3), 1, 'flag 47 set -> AND7 = 1');
  });

  it('a cleared flag ANDs the read to 0 (the first 0 breaks @0x113054-56)', () => {
    const { s } = mkGs([
      { op: 205, args: [...u16le(47), 1, 0] },
      { op: 205, args: [...u16le(47), 0, 0] },
      { op: 216, args: [...u16le(47), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), 3] },
      { op: 2 },
    ]);
    s.fireBlock(1510);
    for (let i = 0; i < 12 && s.state().state !== 1; i++) s.tick(1000 + i * 16);
    assert.equal(s.readVar(0, 3), 0, '47 cleared -> AND7 = 0');
  });

  it('an AND over an UNSET flag is 0 (fresh store = the route not yet taken)', () => {
    const { s } = mkGs([
      { op: 216, args: [...u16le(47), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), 3] },
      { op: 2 },
    ]);
    s.fireBlock(1510);
    for (let i = 0; i < 12 && s.state().state !== 1; i++) s.tick(1000 + i * 16);
    assert.equal(s.readVar(0, 3), 0, 'fresh InitSaveDGameData zeroes the table (@0x119d7a)');
  });

  it('the bit math is GetBitSwitch @0x119bd8 / SetBitSwitch @0x119c04 byte-exact', () => {
    const gs = createRoP5GameSwitch();
    gs.setSwitchEvent(8, 1);
    gs.setSwitchEvent(10007, 5); // SetSwitchEvent normalizes: ANY v>0 sets (@0x11a040-48)
    assert.equal(gs.getSwitchEvent(8), 1);
    assert.equal(gs.getSwitchEvent(10007), 1, 'the LAST bit of the 0x4e3-byte memset (@0x119d7e)');
    assert.equal(gs.getSwitchEvent(9), 0);
    gs.setSwitchEvent(10007, -3); // value <= 0 clears
    assert.equal(gs.getSwitchEvent(10007), 0);
    const raw = gs.serializeEvents();
    assert.equal(raw.length, ROP5_GAME_SWITCH.eventBytes);
    assert.equal((raw[8 >> 3] >>> (8 & 7)) & 1, 1, 'byte (id>>3) bit (id&7) at the +0x32 window');
  });

  it('ids outside the proven window refuse BY NAME (never a guessed neighbour read)', () => {
    const gs = createRoP5GameSwitch();
    assert.throws(() => gs.getSwitchEvent(10008), /rop5-vm: rop5-switchevent-id-oob:10008/);
    assert.throws(() => gs.getSwitchEvent(-2), /rop5-vm: rop5-switchevent-id-oob/);
    assert.throws(() => gs.setSwitchEvent(20000, 1), /rop5-vm: rop5-switchevent-id-oob:20000/);
    // and the throw is NAMED: it rides the play loop catch rail (refusal), it
    // is not a crash — census: all 215 direct op216 ids sit in 0..1768.
  });

  it('restoreEvents validates the m2 lane and never throws (a bad save is a string)', () => {
    const gs = createRoP5GameSwitch();
    assert.equal(typeof gs.restoreEvents([1, 2]), 'string');
    assert.ok(gs.restoreEvents(gs.serializeEvents()) === null, 'a good lane restores');
    const bad = gs.serializeEvents();
    bad[10] = 256;
    assert.match(gs.restoreEvents(bad), /byte values/);
    assert.equal(gs.snapshot().count, 0, 'the rejected lane changed nothing');
  });

  it('op203 -> op211: SetMainCharacter s8@+0x26 answers MainCharDiff (@0x11a7fa/@0x11a800)', () => {
    const { s } = mkGs([
      { op: 203, args: [...u16le(4)] },
      { op: 211, args: [...u16le(4), 3] },
      { op: 211, args: [...u16le(5), 4] },
      { op: 2 },
    ]);
    s.fireBlock(1510);
    for (let i = 0; i < 12 && s.state().state !== 1; i++) s.tick(1000 + i * 16);
    assert.equal(s.readVar(0, 3), 1, 'main character 4 == 4 (@0x112eba ==1 idiom)');
    assert.equal(s.readVar(0, 4), 0, 'and != 5');
  });

  it('fresh GameSwitch: GetMainCharacter is -1 (the @0x119d68 0xff seed), not 0', () => {
    const gs = createRoP5GameSwitch();
    assert.equal(gs.getMainCharacter(), -1);
  });

  it('defOffsetState/loadDefOffset round-trip the +0x20/+0x24 legs (@0x14f0fa)', () => {
    // op76 @0x110f7d: SetLoadNextMap(sxth u32@8) + SetDefScriptOffset(u32@12,
    // lock=1 @0x110fca) — LOCAL state the D record persists (@0x189e46,
    // restored by LoadEandDGameData @0x18a45e): the branch-def-gated seam is
    // this scalar, NOT a server read (DA-switch.md §5).
    const { s } = mkGs([
      { op: 76, args: [...u32le(16), ...u32le(23350)] },
      { op: 2 },
    ]);
    s.fireBlock(1510);
    for (let i = 0; i < 12 && s.state().state !== 1; i++) s.tick(1000 + i * 16);
    assert.deepEqual({ ...s.defOffsetState() }, { offset: 23350, locked: true });
    assert.equal(s.loadDefOffset(0, false), null);
    assert.deepEqual({ ...s.defOffsetState() }, { offset: 0, locked: false });
    assert.match(String(s.loadDefOffset(1, 'x')), /def lane wants/);
    // one-shot lock: op78 after op76 is IGNORED (@0x14f0fe cbnz [+0x24])
    const s2 = mkGs([
      { op: 76, args: [...u32le(16), ...u32le(23350)] },
      { op: 78, args: [...u32le(99)] },
      { op: 2 },
    ]);
    s2.s.fireBlock(1510);
    for (let i = 0; i < 12 && s2.s.state().state !== 1; i++) s2.s.tick(1000 + i * 16);
    assert.equal(s2.s.defOffsetState().offset, 23350, 'the lock byte ignores later arms');
  });

  it('op242 scratch: resolveMinigameScratch adds defOffset even under the lock (RunEventScript @0x150f02)', () => {
    // [P5-C32] the scratch form's exit fire is RunEventScript([0xc8])
    // @0x16884c -> @0x150ea4: the id += [state+0x20] add @0x150f02 runs
    // whenever the event-mode byte is clear; the +0x24 lock gates later
    // offset writes (@0x14f0fe), never this add. Locked at 23350, the
    // fired id must be 7 + 23350 = 23357 (missing here, so the proof is
    // the unknown-block id), not the bare 7 the locked pattern produced.
    const { s } = mkGs([
      { op: 76, args: [...u32le(16), ...u32le(23350)] },
      { op: 242, args: [...u32le(1), ...u16le(7), ...u16le(8)] },
      { op: 2 },
    ]);
    s.fireBlock(1510);
    for (let i = 0; i < 12 && !s.waits().includes('minigame-scratch'); i++) s.tick(1000 + i * 16);
    assert.ok(s.waits().includes('minigame-scratch'), 'op242 parks on minigame-scratch');
    assert.deepEqual({ ...s.defOffsetState() }, { offset: 23350, locked: true });
    assert.throws(() => s.resolveMinigameScratch(7), /unknown-block:23357/);
  });
});


describe('[p5-EA] op132 map-back write + the exposed skip byte (H-DB1)', () => {
  // op132 SetSwitchMapBackScpIdx @0x111da1 -> tail @0x11a43c / Set4ByteSwitch
  // @0x119cd4. u32@8 is a SELECTOR (not the map index): @0x111dc6-cc the byte
  // sets val = (u32@8==0 ? -1 : u32@12); mapIdx is the CURRENT map,
  // cGameInGameState+0x14 (@0x111de0) = the model's fresh 0 (no field mounted).
  const mkBack = (cmds) => {
    const gs = createRoP5GameSwitch();
    const stub = {
      ...sweepStub(),
      getSwitchEvent: (id) => gs.getSwitchEvent(id),
      setSwitchEvent: (id, v) => gs.setSwitchEvent(id, v),
      setSwitchMapBackScpIdx: (idx, value) => gs.setSwitchMapBackScpIdx(idx, value),
      getSwitchMapBackScpIdx: (idx) => gs.getSwitchMapBackScpIdx(idx),
    };
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1510, cmds }])]]),
      gameState: stub,
      rng: () => 0,
    });
    return { s, gs };
  };
  const run = (s) => {
    s.fireBlock(1510);
    for (let i = 0; i < 12 && s.state().state !== 1; i++) s.tick(1000 + i * 16);
  };

  it('op132 with a non-zero selector writes u32@12 to map-back[curMap]', () => {
    const { s, gs } = mkBack([
      { op: 75, args: u16le(0) },
      { op: 132, args: [...u32le(7), ...u32le(5121)] }, // sel=7 != 0 -> val = 5121
      { op: 2 },
    ]);
    assert.equal(gs.getSwitchMapBackScpIdx(0), -1, 'fresh map-back slot is -1 (@0x119e12-20)');
    run(s);
    assert.equal(gs.getSwitchMapBackScpIdx(0), 5121, 'the scripted write lands (val = u32@12)');
    const m16 = mkBack([
      { op: 75, args: u16le(16) },
      { op: 132, args: [...u32le(7), ...u32le(5121)] },
      { op: 2 },
    ]);
    run(m16.s);
    assert.equal(m16.gs.getSwitchMapBackScpIdx(16), 5121);
    assert.equal(m16.gs.getSwitchMapBackScpIdx(0), -1);
  });

  it('op132 with a zero selector writes -1 (the @0x111dc6 `moveq #-1` leg)', () => {
    const { s, gs } = mkBack([
      { op: 75, args: u16le(0) },
      { op: 132, args: [...u32le(7), ...u32le(5121)] },
      { op: 2 },
    ]);
    run(s);
    assert.equal(gs.getSwitchMapBackScpIdx(0), 5121);
    const back = mkBack([
      { op: 75, args: u16le(0) },
      { op: 132, args: [...u32le(0), ...u32le(999)] }, // sel==0 -> val = -1
      { op: 2 },
    ]);
    run(back.s);
    assert.equal(back.gs.getSwitchMapBackScpIdx(0), -1, 'selector 0 selects the -1 clear');
  });

  it('a bare session (no map-back host seam) drives op132 with NO throw', () => {
    // gs.setSwitchMapBackScpIdx is optional-called; without a host wiring the
    // write is a silent no-op, never `unknown-game-query` (the invariant: no
    // reachable opcode may throw out of tick()).
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1510, cmds: [
        { op: 132, args: [...u32le(3), ...u32le(10)] }, { op: 2 },
      ] }])]]),
      gameState: sweepStub(),
      rng: () => 0,
    });
    s.fireBlock(1510);
    let threw = null;
    for (let i = 0; i < 12 && s.state().state !== 1; i++) {
      try { s.tick(1000 + i * 16); } catch (e) { threw = e; break; }
    }
    assert.equal(threw, null, 'op132 without a host seam never throws');
    assert.equal(s.state().state, 1, 'the block finished');
  });

  it('state() exposes the [ev+8] skip byte (H-DB1) and StopSkip clears it', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1510, cmds: [
        { op: 75, args: [...u16le(3)], f4: 0 }, { op: 2 },
      ] }])]]),
      gameState: sweepStub(),
      rng: () => 0,
    });
    assert.equal('skip' in s.state(), true, 'state() carries the skip field');
    assert.equal(s.state().skip, false, 'fresh skip is false');
    s.setSkip(true);
    assert.equal(s.state().skip, true, 'a host fast-forward publishes through state()');
    s.fireBlock(1510);
    for (let i = 0; i < 4; i++) s.tick(1000 + i * 16); // op75 StopSkip @0x10ffb2
    assert.equal(s.state().skip, false, 'op75 (StopSkip) clears [ev+8]');
  });
});

// ---- [p5-S01] P5-C18: RunEventScript @0x150ea4 add-gate ----
describe('P5-C18: RunEventScript adds [0x20] per caller b3, never per the [0x24] lock', () => {
  const mk = (extra = {}) => createRoP5Session({
    chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1580, cmds: [{ op: 2 }] }])]]),
    gameState: { ...sweepStub(), ...extra },
  });
  it('relative fire (b3=0) adds [0x20] even when the [0x24] lock is set', () => {
    const s = mk();
    s.loadDefOffset(100, true);
    // unknown-block names the computed target: 9999+100 proves the ADD.
    assert.throws(() => s.runEventScript(9999, false), /unknown-block:10099/);
  });
  it('absolute fire (b3=1) never adds, locked or not', () => {
    const s = mk();
    s.loadDefOffset(100, true);
    assert.throws(() => s.runEventScript(9999, true), /unknown-block:9999/);
    const u = mk();
    u.loadDefOffset(100, false);
    assert.throws(() => u.runEventScript(9999, true), /unknown-block:9999/);
  });
  it('id -1 skips the fire but reports it (no throw, no block change)', () => {
    const s = mk();
    s.fireBlock(1580);
    assert.equal(s.runEventScript(-1, false), 'skipped');
    assert.equal(s.runEventScript(-1, true), 'skipped');
    assert.equal(s.state().block, 1580, 'no fire happened');
  });
  it('retry resolves ABSOLUTE under a live op76 lock (RunGameOverRetryScp b3=1 @0x14247a)', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1580, cmds: [
        { op: 76, args: [...u32le(16), ...u32le(100)] },
        { op: 255, args: patchArgs([[0, 'u32', 1202], [4, 'u32', 1201]]) },
        { op: 2 },
      ] }])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1580);
    s.tick(1000); // op76 arms 100+lock, op255 parks
    assert.deepEqual({ ...s.defOffsetState() }, { offset: 100, locked: true });
    assert.throws(() => s.resolveGameOverRetry(50), /unknown-block:50/,
      'retry b3=1: absolute 50, not 50+100');
  });
  it('deferral: stash while a type-1 form is open; drop-on-mismatch; the STASHED b3 gates the refire', () => {
    // RunEventScript @0x150eb8-eda stash + @0x150eee-f4 match + @0x150f02-10 gate.
    let open = true;
    const s = mk({ isFormType1Open: () => open });
    s.loadDefOffset(100, false);
    assert.equal(s.runEventScript(9999, true), 'deferred');
    assert.equal(s.runEventScript(1111, true), 'deferred', 'no overwrite while pending (@0x150ecc)');
    open = false;
    assert.equal(s.runEventScript(8888, false), 'dropped', 'id != stashed [0x50]: dropped, NOT cleared');
    assert.throws(() => s.runEventScript(9999, false), /unknown-block:9999/,
      'stashed b3=1 gates the refire add even with current b3=0 (@0x150f02)');
    // And the ADD refire: stashed b3=0 + current b3=0 adds.
    open = true;
    assert.equal(s.runEventScript(7777, false), 'deferred');
    open = false;
    assert.throws(() => s.runEventScript(7777, false), /unknown-block:7877/);
  });
  it('fires through FireScript: gmFired is set, so a queue-mode tick stays busy', () => {
    // RunEventScript calls FireScript @0x10a294 (@0x150f14), whose first store
    // is [gm+0x58]=1 (@0x10a298) — the gmFired the tick idle gate reads. A
    // direct engineFireScript call skips it (queue-mode tick goes idle).
    const mkQ = () => {
      const s = createRoP5Session({
        chunks: new Map([[1, realChunk(1)], [3, realChunk(3)]]),
        gameState: sweepStub(),
        rng: () => 1,
      });
      s.enableQueue();
      return s;
    };
    const a = mkQ();
    a.fireBlock(1500);
    assert.equal(a.state().gmFired, true);
    assert.equal(a.tick(1000).state, 'busy');
    const b = mkQ();
    b.runEventScript(1500, true);
    assert.equal(b.state().gmFired, true, 'runEventScript sets [gm+0x58] like FireScript');
    assert.equal(b.tick(1000).state, 'busy', 'queue-mode tick is not idle after an event fire');
  });
});

// ---- [p5-S01] P5-C19: no-End fall-through executes the next block ----
describe('P5-C19: falling off a no-End block executes the next block (no invented End)', () => {
  it('synthetic: block 1580 without op2 falls into 1581 and runs it', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([
        { id: 1580, cmds: [assign(0, 1)] }, // NO op2
        { id: 1581, cmds: [{ op: 126, args: patchArgs([[0, 'u32', 1]]) }, assign(0, 2), { op: 2 }] },
      ])]]),
      gameState: sweepStub(),
    });
    s.fireBlock(1580);
    // The op126 park splits the walk mid-1581: the fall-through already
    // happened (1580 has no End) but 1581's assign has not run yet.
    assert.deepEqual(s.tick(1000).waits, ['delay-ms']);
    assert.equal(s.readVar(0, 0), 1);
    assert.equal(s.state().block, 1580, 'the entry block stays (native [0x18] is not updated)');
    assert.equal(s.tick(2000).state, 'done');
    assert.equal(s.readVar(0, 0), 2, '1581 ran after the fall-through');
  });
  it('real bytes: block 92270 (QTE tail, no End) falls into 92271 instead of cursor-oob', () => {
    // Shipped chunk 94: 92270 ends at op140 (rush win 274/lose 275); 92271's
    // op1 marker is the stream successor. Pre-fix the resume past the QTE
    // park threw `cursor-oob`; NextCommand @0x1d8024 executes the marker.
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [94, realChunk(94)]]),
      gameState: sweepStub(),
      rng: () => 1,
    });
    s.fireBlock(92270);
    const seen = [];
    const busyBlocks = new Set();
    let now = 1000;
    for (let guard = 0; guard < 60; guard++) {
      const st = s.tick(now);
      now += 16;
      if (st.state !== 'done') busyBlocks.add(s.state().block);
      seen.push(...s.takeEvents());
      for (const w of st.waits) releaseWait(s, w); // resolveQTE() bare: release, no verdict fire
      if (st.state === 'done') break;
    }
    assert.deepEqual([...busyBlocks], [92270], 'every live tick keeps the entry block (native [0x18])');
    assert.ok(seen.some((e) => e.op === 65), '92271 ran past the marker (its op65 text events fired)');
  });
});

// ---- [p5-S01] P5-C06: minigame dispatch (op239-245) ----
describe('P5-C06: minigame launch decodes, parks per game, and releases per game', () => {
  const mk = (cmds, extra = {}) => createRoP5Session({
    chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1580, cmds }])]]),
    gameState: { ...sweepStub(), ...extra },
  });
  const launchOf = (s) => s.takeEvents().filter((e) => e.k === 'minigame');
  it('the registry covers all seven ops with per-game wait kinds + verbs', () => {
    assert.deepEqual(Object.keys(ROP5_MINIGAME_OPS).map(Number), [239, 240, 241, 242, 243, 244, 245]);
    for (const [op, e] of Object.entries(ROP5_MINIGAME_OPS)) {
      assert.equal(ROP5_VM_WAITS[e.waitKind], e.verb, `op ${op}: ROP5_VM_WAITS carries the kind`);
      assert.equal(rop5MinigameForOp(Number(op)), e);
      assert.equal(rop5MinigameForWaitKind(e.waitKind), e);
    }
    assert.equal(rop5MinigameForOp(238), null, 'outside 239..245: null');
    assert.equal(rop5MinigameForWaitKind('qte'), null);
  });
  it('S01 registers no controller: mounts are null, steps are no-ops, register validates', () => {
    assert.equal(mountRoP5MinigameController('montage', {}), null, 'G-MG-1 has not landed');
    const ctrl = { game: 'montage' };
    assert.equal(stepRoP5MinigameController(ctrl, {}), ctrl, 'an unmounted game never steps');
    assert.deepEqual(registerRoP5MinigameController('nope', {}).refused, 'rop5-minigame-unknown:nope');
    assert.match(registerRoP5MinigameController('montage', {}).refused, /controller-malformed/);
  });
  it('op239 direct (7,38,39): lockpick launch + park + bare release', () => {
    const s = mk([
      { op: 239, args: patchArgs([[0, 'u32', 7], [4, 'u16', 38], [6, 'u16', 39]]) },
      { op: 2 },
    ]);
    s.fireBlock(1580);
    assert.deepEqual(s.tick(1000).waits, ['minigame-lockpick']);
    const evs = launchOf(s);
    assert.equal(evs.length, 1);
    assert.deepEqual(
      [evs[0].op, evs[0].game, evs[0].formId, evs[0].params],
      [239, 'lockpick', 36, { p0: 7, p1: 38, p2: 39 }],
    );
    assert.deepEqual(evs[0].deadForms, [7, 6, 2, 26, 27, 18, 19, 22, 31, 25, 72],
      'SetDeadAllEventUiForm(-1) @0x1492f0 rides the launch');
    assert.equal(s.state().skip, false, 'StopSkip @0x10ffb2 ran at the case head');
    s.resolveMinigameLockpick();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op241 shared-gate indirect reads the banked word + halves (SetMontageParam shape)', () => {
    // @4.0 set: p0 = full word global[u32@8], p1/p2 = halves (sxth @0x1135e6+).
    const s = mk([
      { op: 241, args: patchArgs([[0, 'u32', 3], [4, 'u16', 4], [6, 'u16', 5]]), f4: 1 },
      { op: 2 },
    ]);
    s.loadScvars(Array.from({ length: 32 }, (_, i) => (i === 3 ? 11 : (i === 4 ? 0x8005 : (i === 5 ? 12 : 0)))));
    s.fireBlock(1580);
    assert.deepEqual(s.tick(1000).waits, ['minigame-montage']);
    assert.deepEqual(launchOf(s)[0].params, { p0: 11, p1: -32763, p2: 12 },
      'p1 is the sxth halfword (0x8005 -> -32763)');
    s.resolveMinigameMontage();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op243 keypad: bank text + (i16, i16); verdict ids fire band-relative', () => {
    const s = mk([
      { op: 243, args: patchArgs([[0, 'u32', 0], [4, 'u16', 38], [6, 'u16', 39]]), texts: { 0: '1234' } },
      { op: 2 },
    ]);
    s.loadDefOffset(100, false);
    s.fireBlock(1580);
    assert.deepEqual(s.tick(1000).waits, ['minigame-keypad']);
    assert.deepEqual(launchOf(s)[0].params, { text: '1234', p1: 38, p2: 39 });
    // The verdict fire (@0x1642a4, b3=0): 38+100 names the band target.
    assert.throws(() => s.resolveMinigameKeypad(38), /unknown-block:138/);
  });
  it('op245 dial: (u16@8 == 1) bool + 4 ALWAYS-direct bytes + gated halves (CALL @0x1136f4)', () => {
    const s = mk([
      {
        op: 245,
        args: patchArgs([[0, 'u16', 5], [2, 'u8', 0xff], [3, 'u8', 2], [4, 'u8', 3], [5, 'u8', 4], [6, 'u16', 27], [8, 'u16', 28]]),
      },
      { op: 2 },
    ]);
    s.fireBlock(1580);
    assert.deepEqual(s.tick(1000).waits, ['minigame-dial-lock']);
    assert.deepEqual(launchOf(s)[0].params, {
      dial: 0, b: [-1, 2, 3, 4], p5: 27, p6: 28,
    }, 'raw 5 != 1 -> 0 (is-zero idiom @0x1136d6-40, bool param of RunEbaaaaii)');
    s.resolveMinigameDialLock();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op245 indirect: the 4 bytes stay DIRECT while a0/a5/a6 read the bank', () => {
    const s = mk([
      {
        op: 245,
        args: patchArgs([[0, 'u16', 6], [2, 'u8', 9], [3, 'u8', 9], [4, 'u8', 9], [5, 'u8', 9], [6, 'u16', 7], [8, 'u16', 8]]),
        f4: 1,
      },
      { op: 2 },
    ]);
    s.loadScvars(Array.from({ length: 32 }, (_, i) => (i === 6 ? 3 : (i === 7 ? 41 : (i === 8 ? 42 : 0)))));
    s.fireBlock(1580);
    s.tick(1000);
    assert.deepEqual(launchOf(s)[0].params, {
      dial: 0, b: [9, 9, 9, 9], p5: 41, p6: 42,
    }, 'banked 3 != 1 -> 0; the bytes are the direct 9s (@0x11369c-a6 ldrb)');
    s.resolveMinigameDialLock();
    assert.equal(s.tick(1016).state, 'done');
  });
  it('op245 dial true leg: direct raw 1 and banked 1 both decode 1', () => {
    const direct = mk([
      { op: 245, args: patchArgs([[0, 'u16', 1], [2, 'u8', 0], [3, 'u8', 0], [4, 'u8', 0], [5, 'u8', 0], [6, 'u16', 0], [8, 'u16', 0]]) },
      { op: 2 },
    ]);
    direct.fireBlock(1580);
    direct.tick(1000);
    assert.equal(launchOf(direct)[0].params.dial, 1, 'direct u16@8 == 1 -> 1 (r0 = carry = (r6==0) @0x1136d6-40)');
    const banked = mk([
      {
        op: 245,
        args: patchArgs([[0, 'u16', 6], [2, 'u8', 0], [3, 'u8', 0], [4, 'u8', 0], [5, 'u8', 0], [6, 'u16', 7], [8, 'u16', 8]]),
        f4: 1,
      },
      { op: 2 },
    ]);
    banked.loadScvars(Array.from({ length: 32 }, (_, i) => (i === 6 ? 1 : 0)));
    banked.fireBlock(1580);
    banked.tick(1000);
    assert.equal(launchOf(banked)[0].params.dial, 1, 'banked halfword == 1 -> 1');
  });
  it('releases split per game; a negative verdict id releases WITHOUT firing', () => {
    const s = mk([
      { op: 239, args: patchArgs([[0, 'u32', 0], [4, 'u16', 38], [6, 'u16', 39]]) },
      { op: 240, args: patchArgs([[0, 'u32', 0], [4, 'u16', 13], [6, 'u16', 14]]) },
      { op: 2 },
    ]);
    s.loadDefOffset(100, false);
    s.fireBlock(1580);
    assert.deepEqual(s.tick(1000).waits, ['minigame-lockpick']);
    s.resolveMinigameJigsow(); // the WRONG game's verb: the lockpick park holds
    assert.deepEqual(s.tick(1016).waits, ['minigame-lockpick']);
    s.resolveMinigameLockpick(-1); // native `cmp #0; blt` skips negatives
    assert.deepEqual(s.tick(1032).waits, ['minigame-jigsow'], 'released, fired nothing (else unknown-block:*)');
    s.resolveMinigameJigsow();
    assert.equal(s.tick(1048).state, 'done');
  });
});

// ===========================================================================
// [p5-S03] P5-C20: the scenario countdown timers (ops 228-234). Native
// ground re-read from libmyst.original.arm32: dispatch @0x11329a-0x11344e,
// StartTimer @0x1501b4 / PauseTimer @0x1500d4 / ProcTimer2 @0x150f9c /
// DrawTimer @0x1511cc / TimerTimeOver @0x1510ec (+2 @0x150f7c) /
// AddTimerTime @0x15110c / SetCheckPointTimer @0x14ff84 / InitTimer
// @0x14fedc / InitTimer2 @0x150224.
// ===========================================================================
describe('P5-C20 scenario timers (ops 228-234)', () => {
  const mkT = (cmds, blocks = []) => sweepSession(buildChunk([
    { id: 1600, cmds: [...cmds, { op: 2 }] },
    { id: 1701, cmds: [{ op: 2 }] },
    { id: 1702, cmds: [{ op: 2 }] },
    { id: 1703, cmds: [{ op: 2 }] },
    { id: 1713, cmds: [{ op: 2 }] }, // 1703 + defOffset 10 (same range band)
    ...blocks,
  ]));
  const t228 = (a, sec, id, extra = {}) => ({
    op: 228, args: patchArgs([[0, 'u16', a], [2, 'u16', sec], [4, 'u32', id]]), ...extra,
  });
  const t229 = (a, sec) => ({ op: 229, args: patchArgs([[0, 'u16', a], [2, 'u16', sec]]) });
  const t230 = (ms, id) => ({
    op: 230, args: patchArgs([[0, 'u16', ms & 0xffff], [2, 'u16', id & 0xffff]]),
  });
  const t231 = (ms, id) => ({ op: 231, args: patchArgs([[0, 'u32', ms], [4, 'u32', id]]) });
  const t233 = (sec, id) => ({ op: 233, args: patchArgs([[0, 'u32', sec], [4, 'u32', id]]) });
  const expires = (s) => s.takeEvents().filter((e) => e.k === 'timer-expire');

  it('mfix: DrawTimer retains its pre-callback paint while live eligibility changes', () => {
    const s = mkT([t228(1, 10, 1701)]);
    s.fireBlock(1600); s.tick(1000); s.pauseAllTimers(false);
    s.tick(11000, { drawTimer: false });
    const paint = s.drawTimers();
    assert.deepEqual([paint.on, paint.remainingMs, paint.motion.set], [true, 0, 11]);
    assert.equal(s.vmTimerState().main.on, false, 'InitTimer follows the already-issued zero digits');
    const cp = mkT([t228(1, 90, 1701), t231(30000, 1703)]);
    cp.fireBlock(1600); cp.tick(1000); cp.pauseAllTimers(false);
    cp.tick(62000, { drawTimer: false });
    const cpPaint = cp.drawTimers();
    assert.deepEqual([cpPaint.on, cpPaint.remainingMs], [true, 30000]);
    assert.equal(cp.vmTimerState().main.on, false, 'checkpoint RunEventScript enters mode 1 after the digits');
  });

  it('mfix: IsTimerOnState/2 use the signed mode and active QTE byte (@0x150068/@0x15049a)', () => {
    const s = mkT([t228(1, 10, 1701), t233(10, 1702)], [
      { id: 1601, cmds: [{ op: 140, args: patchArgs([
        [0, 'u16', 50], [2, 'u16', 10], [4, 'u16', 1701], [6, 'u16', 1702], [8, 'u32', 107],
      ]) }, { op: 2 }] },
    ]);
    s.fireBlock(1600); s.tick(1000);
    for (const mode of [0, 1, 3, 4, 5]) {
      s.setInGameState(mode);
      assert.deepEqual([s.vmTimerState().main.on, s.vmTimerState().lane2.on], [mode === 0, mode === 0]);
    }
    s.setInGameState(0); s.fireBlock(1601); s.tick(2000);
    for (const mode of [0, 1, 3, 4, 5]) {
      s.setInGameState(mode);
      assert.deepEqual([s.vmTimerState().main.on, s.vmTimerState().lane2.on], [true, true], `mode ${mode} + QTE`);
      if (mode === 3 || mode === 4) {
        s.tick(100000);
        assert.equal(s.vmTimerState().main.durationMs, 10000, 'map-load Run/Draw bypass the processors');
        assert.equal(s.vmTimerState().lane2.durationMs, 10000);
      }
    }
  });

  it('mfix: RunEventScript pauses even deferred, mismatched and sentinel calls (@0x150eb8)', () => {
    const s = mkT([t228(1, 10, 1701), t233(10, 1702)]);
    s.fireBlock(1600); s.tick(1000); s.pauseAllTimers(false);
    s.gameState.isFormType1Open = () => true;
    assert.equal(s.runEventScript(1701, true), 'deferred');
    assert.equal(s.vmTimerState().main.paused, true);
    assert.equal(s.vmTimerState().lane2.paused, true);
    s.pauseAllTimers(false);
    s.gameState.isFormType1Open = () => false;
    assert.equal(s.runEventScript(1702, true), 'dropped');
    assert.equal(s.vmTimerState().main.paused, true);
    const skipped = mkT([t228(1, 10, 1701)]);
    skipped.fireBlock(1600); skipped.tick(1000); skipped.pauseAllTimers(false);
    assert.equal(skipped.runEventScript(-1, true), 'skipped');
    assert.deepEqual([skipped.vmTimerState().main.on, skipped.vmTimerState().main.paused], [false, true]);
    assert.equal(skipped.vmInGameState().mode, 1, 'the -1 path still calls SetGameState(1,1)');
  });

  it('mfix: RunEventScript pauses both lanes and gates their checkpoints during an ordinary event', () => {
    const s = mkT([t228(1, 90, 1701), t233(90, 1702), t231(30000, 1703)], [
      { id: 1601, cmds: [{ op: 69, args: u16le(1) }, { op: 2 }] },
    ]);
    s.fireBlock(1600); s.tick(1000); s.pauseAllTimers(false); s.tick(5000);
    s.takeEvents();
    s.runEventScript(1601, true); // pause @0x150eb8, SetGameState(1,1) @0x150f1e
    const timer = s.vmTimerState();
    assert.deepEqual([timer.main.on, timer.lane2.on], [false, false]);
    assert.deepEqual([timer.main.paused, timer.lane2.paused], [true, true]);
    s.tick(100000);
    assert.deepEqual(s.waits(), ['printbox']);
    assert.equal(s.vmTimerState().main.durationMs, 90000, 'the disabled arm is retained');
    assert.equal(s.vmTimerState().main.checkpoint.id, 1703);
    assert.deepEqual(s.takeEvents().filter((e) => e.k.startsWith('timer-')), []);
  });

  it('mfix: a same-frame reset wins over expiry in both lanes (Run @0x15179a before ProcTimer2/DrawTimer)', () => {
    for (const lane of [1, 2]) {
      const s = mkT([lane === 1 ? t228(1, 10, 1701) : t233(10, 1702)], [
        { id: 1601, cmds: [{ op: lane === 1 ? 232 : 234 }, { op: 2 }] },
      ]);
      s.fireBlock(1600); s.tick(1000); s.pauseAllTimers(false); s.takeEvents();
      s.fireBlock(1601); s.tick(11000);
      assert.deepEqual(expires(s), [], `lane ${lane}: no expiry block dispatch`);
      assert.equal(s.state().finishedBlock, 1601);
    }
  });

  it('mfix: timer Run/Draw fires leave the expiry script for the next manager frame', () => {
    for (const lane of [1, 2]) {
      const s = mkT([lane === 1 ? t228(1, 10, 1701) : t233(10, 1702)]);
      s.fireBlock(1600); s.tick(1000); s.pauseAllTimers(false); s.tick(11000);
      assert.equal(s.state().finishedBlock, null, 'the new script has entered but has not run');
      assert.equal(s.state().gmFired, true);
      s.tick(11001);
      assert.equal(s.state().finishedBlock, lane === 1 ? 1701 : 1702);
    }
  });

  it('mfix: hidden nonzero motion processes expiry; visible nonzero motion freezes it (@0x151226-284)', () => {
    for (const show of [0, 1]) {
      const s = mkT([t228(show, 10, 1701)]);
      s.gameState.getTimerMotionArt = () => ({ set: 11, action: 1 });
      s.fireBlock(1600); s.tick(1000); s.pauseAllTimers(false); s.tick(11000);
      assert.equal(expires(s).length, show === 0 ? 1 : 0);
    }
  });

  it('mfix: both normal expiry processors exit QTE; AddTimerTime expiry leaves it active', () => {
    const qte = { op: 140, args: patchArgs([
      [0, 'u16', 50], [2, 'u16', 10], [4, 'u16', 1701], [6, 'u16', 1702], [8, 'u32', 107],
    ]) };
    for (const lane of [1, 2]) {
      const s = mkT([t228(1, 10, 1701), t233(10, 1702)], [
        { id: 1601, cmds: [{ op: lane === 1 ? 234 : 232 }, qte, { op: 2 }] },
      ]);
      s.fireBlock(1600); s.tick(1000);
      s.runEventScript(1601, true); s.tick(2000); // RunQTE resumes @0x149664
      assert.deepEqual([s.vmTimerState().main.on, s.vmTimerState().lane2.on], [lane === 1, lane === 2]);
      s.tick(12000);
      assert.deepEqual(expires(s).map((e) => [e.lane, e.exitQte]), [[lane, true]]);
      assert.equal(s.vmInGameState().qteActive, false);
    }
    const s = mkT([t228(1, 10, 1701), { op: 106 }, qte, t229(0, 20), { op: 107 }]);
    s.fireBlock(1600); s.tick(1000); // the native thread group runs both installs before polling
    assert.deepEqual(expires(s).map((e) => [e.lane, e.exitQte]), [[1, false]]);
    assert.equal(s.vmInGameState().qteActive, true, 'AddTimerTime has no ExitQTE @0x151164-16e');
  });

  it('mfix: lifecycle clocks fold elapsed time at the notification and exclude the suspended gap', () => {
    const s = mkT([t228(1, 10, 1701), t233(10, 1702)]);
    s.fireBlock(1600); s.tick(1000); s.pauseAllTimers(false);
    s.pauseAllTimers(true, 5000); // no tick at this notification time
    assert.deepEqual([s.vmTimerState().main.remainingMs, s.vmTimerState().lane2.remainingMs], [6000, 6000]);
    s.resumeAllTimers(61000); // original NotifyResume adds 4000 to existing limits
    s.tick(61000);
    assert.deepEqual([s.vmTimerState().main.remainingMs, s.vmTimerState().lane2.remainingMs], [10000, 10000]);
  });

  it('op228 arms PAUSED (StartTimer ends PauseTimer(1,1)); resume counts to an ABSOLUTE expiry + InitTimer', () => {
    const s = mkT([t228(1, 90, 1701)]);
    s.loadDefOffset(500, false); // an expiry that ADDED the offset would miss 1701
    s.fireBlock(1600);
    s.tick(1000);
    assert.deepEqual({ ...s.vmTimerState().main }, {
      on: true, show: true, paused: true, durationMs: 90000, remainingMs: 90000,
      id: 1701, checkpoint: null, motion: { set: 11, action: 0 },
    });
    s.tick(100000); // still paused: the form-resume has not happened
    assert.equal(s.vmTimerState().main.remainingMs, 90000);
    assert.equal(s.state().finishedBlock, 1600);
    s.pauseAllTimers(false); // PauseAllEventTimer(0) @0x150588 (clock = 100000)
    s.tick(100000 + 89999);
    assert.equal(s.vmTimerState().main.remainingMs, 1);
    assert.equal(s.state().finishedBlock, 1600);
    s.tick(100000 + 90000); // DrawTimer remaining<1 -> TimerTimeOver (ABS) @0x1515b0
    assert.equal(s.state().finishedBlock, null, 'Draw fires after the manager Run @0x15179a');
    s.tick(100000 + 90001);
    assert.equal(s.state().finishedBlock, 1701);
    assert.deepEqual(expires(s).map((e) => [e.lane, e.id]), [[1, 1701]]);
    assert.deepEqual({ ...s.vmTimerState().main }, {
      on: false, show: false, paused: true, durationMs: -1, remainingMs: 0,
      id: -1, checkpoint: null, motion: null,
    });
  });

  it('op228 decode: show is (a==1) (rsbs/adc @0x1132d2), ms = s16(sec)*1000 (smulbb); indirect reads vars', () => {
    const s2 = mkT([t228(2, 30, 1701)]);
    s2.fireBlock(1600);
    s2.tick(1000);
    assert.equal(s2.vmTimerState().main.show, false, 'a=2 -> bool 0 (the old |a-1| read was inverted)');
    assert.equal(s2.vmTimerState().main.durationMs, 30000);
    const sNeg = mkT([t228(1, 0x8000, 1701)]);
    sNeg.fireBlock(1600);
    sNeg.tick(1000);
    assert.equal(sNeg.takeEvents().find((e) => e.k === 'timer' && e.act === 'start').ms, -32768000,
      'smulbb: sec is s16; the later DrawTimer immediately consumes this negative arm');
    assert.equal(sNeg.vmTimerState().main.durationMs, -1, 'negative limit expires in the same Draw pass');
    const sInd = mkT([t228(6, 7, 8, { f4: 1 })]);
    sInd.loadScvars(Array.from({ length: 32 }, (_, i) => ({ 6: 1, 7: 30, 8: 1701 }[i] ?? 0)));
    sInd.fireBlock(1600);
    sInd.tick(1000);
    const m = sInd.vmTimerState().main;
    assert.deepEqual([m.show, m.durationMs, m.id], [true, 30000, 1701]);
  });

  it('op229 moves the LIMIT by (a?+1:-1)*s16(sec*1000) (truncation kept) and fires at <= 0', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const s = mkT([t228(1, 10, 1701), t229(1, 20), t229(0, 5), t229(1, 90)]);
      s.fireBlock(1600);
      s.tick(1000);
      // 10000 + 20000 - 5000 + s16(90000)=24464 -> 49464 (native sxth @0x113336)
      assert.equal(s.vmTimerState().main.durationMs, 49464);
      const sFire = mkT([t228(1, 10, 1701), t229(0, 20)]);
      sFire.loadDefOffset(500, false);
      sFire.fireBlock(1600);
      sFire.tick(1000); // dur 10000-20000 <= 0 -> TimerTimeOver inside AddTimerTime @0x151164
      assert.equal(sFire.vmTimerState().main.on, false);
      assert.deepEqual(expires(sFire).map((e) => [e.lane, e.id]), [[1, 1701]]);
      const sNone = mkT([t229(1, 20)]); // unarmed: dur -1 <= 0 -> silent noop @0x151130
      sNone.fireBlock(1600);
      sNone.tick(1000);
      assert.equal(sNone.vmTimerState().main.on, false);
      assert.deepEqual(expires(sNone), []);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  it('op232 InitTimer disarms; op233/234 lane2 runs ProcTimer2 to an absolute expiry', () => {
    const s = mkT([t228(1, 10, 1701), { op: 232 }]);
    s.fireBlock(1600);
    s.tick(1000);
    s.pauseAllTimers(false);
    s.tick(999999);
    assert.equal(s.vmTimerState().main.on, false);
    assert.deepEqual(expires(s), []);
    const s2 = mkT([t233(10, 1702)]);
    s2.loadDefOffset(500, false);
    s2.fireBlock(1600);
    s2.tick(2000);
    assert.deepEqual({ ...s2.vmTimerState().lane2 }, {
      on: true, paused: true, durationMs: 10000, remainingMs: 10000, id: 1702,
    });
    s2.pauseAllTimers(false);
    s2.tick(2000 + 9999);
    assert.equal(s2.state().finishedBlock, 1600);
    s2.tick(2000 + 10000); // ProcTimer2 elapsed>=dur @0x151070 -> TimerTimeOver2 (ABS)
    assert.equal(s2.state().finishedBlock, null, 'ProcTimer2 follows manager Run');
    s2.tick(2000 + 10001);
    assert.equal(s2.state().finishedBlock, 1702);
    assert.deepEqual({ ...s2.vmTimerState().lane2 }, {
      on: false, paused: false, durationMs: -1, remainingMs: 0, id: -1,
    });
    const s3 = mkT([t233(10, 1702), { op: 234 }]);
    s3.fireBlock(1600);
    s3.tick(1000);
    assert.equal(s3.vmTimerState().lane2.on, false);
  });

  it('checkpoints: display clamp + one-shot fire (231 absolute / 230 offset), expiry still lands', () => {
    const s = mkT([t228(1, 90, 1701), t231(30000, 1703)]);
    s.loadDefOffset(500, false);
    s.fireBlock(1600);
    s.tick(1000);
    assert.deepEqual({ ...s.vmTimerState().main.checkpoint }, { ms: 30000, id: 1703, absolute: true });
    s.pauseAllTimers(false); // start stamp = 1000
    s.tick(1000 + 59999);
    assert.equal(s.vmTimerState().main.remainingMs, 30001);
    assert.equal(s.state().finishedBlock, 1600);
    s.tick(1000 + 61000); // raw remaining 29000: clamped UP to the checkpoint for this frame
    assert.equal(s.state().finishedBlock, null, 'checkpoint enters after manager Run');
    assert.equal(s.vmTimerState().main.remainingMs, 30000, 'display clamp @0x1513f0');
    assert.equal(s.vmTimerState().main.checkpoint, null, 'SetCheckPointTimer(-1) clears @0x1515a0');
    s.tick(1000 + 62000);
    assert.equal(s.state().finishedBlock, 1703, 'op231 b3=1: absolute checkpoint fire @0x151578');
    assert.equal(s.vmTimerState().main.paused, true, 'RunEventScript paused at the checkpoint @0x150eb8');
    assert.equal(s.vmTimerState().main.remainingMs, 29000, 'the script frame spent no countdown time');
    s.pauseAllTimers(false); // the standalone VM has no form host; emulate the next form draw
    s.tick(1000 + 63000);
    assert.equal(s.vmTimerState().main.remainingMs, 28000);
    s.tick(1000 + 91000);
    s.tick(1000 + 91001); // expiry target executes in the next manager frame
    assert.equal(s.state().finishedBlock, 1701, 'the arm expiry still lands');
    const sRel = mkT([t228(1, 90, 1701), t230(30000, 1703)]);
    sRel.loadDefOffset(10, false);
    sRel.fireBlock(1600);
    sRel.tick(1000);
    assert.deepEqual({ ...sRel.vmTimerState().main.checkpoint }, { ms: 30000, id: 1703, absolute: false });
    sRel.pauseAllTimers(false);
    sRel.tick(1000 + 60000);
    assert.equal(sRel.vmTimerState().main.paused, true);
    sRel.tick(1000 + 60001);
    assert.equal(sRel.state().finishedBlock, 1713, 'op230 b3=0: id + defOffset (1703+10)');
  });

  it('pause/resume accumulates only running time (PauseTimer @0x1500d4)', () => {
    const s = mkT([t228(1, 10, 1701)]);
    s.fireBlock(1600);
    s.tick(1000);
    s.pauseAllTimers(false); // start = 1000
    s.tick(5000);
    assert.equal(s.vmTimerState().main.remainingMs, 6000);
    s.pauseAllTimers(true); // accum += 4000 @0x150150
    s.tick(99999);
    assert.equal(s.vmTimerState().main.remainingMs, 6000);
    assert.equal(s.state().finishedBlock, 1600);
    s.pauseAllTimers(false); // start = 99999
    s.tick(99999 + 5999);
    assert.equal(s.vmTimerState().main.remainingMs, 1);
    s.tick(99999 + 6000);
    s.tick(99999 + 6001); // Draw callback is processed by the next manager Run
    assert.equal(s.state().finishedBlock, 1701);
  });

  it('k:timer events carry the decoded lane ops; real block 1208 arms StartTimer(1, 90, 36015)', () => {
    const s = mkT([t228(1, 90, 1701), t229(1, 20), t231(30000, 1703), { op: 232 }, t233(10, 1702), { op: 234 }]);
    s.fireBlock(1600);
    s.tick(1000);
    assert.deepEqual(
      s.takeEvents().filter((e) => e.k === 'timer')
        .map((e) => [e.op, e.lane, e.act, e.ms ?? null, e.id ?? null]),
      [
        [228, 1, 'start', 90000, 1701],
        [229, 1, 'add', 110000, null],
        [231, 1, 'checkpoint', 30000, 1703],
        [232, 1, 'init', null, null],
        [233, 2, 'start', 10000, 1702],
        [234, 2, 'init', null, null],
      ],
    );
    const real = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [2, realChunk(2)]]),
      gameState: sweepStub(),
      rng: () => 0x12345678,
    });
    real.fireBlock(1208);
    real.tick(1000);
    const m = real.vmTimerState().main;
    assert.deepEqual([m.on, m.show, m.paused, m.durationMs, m.id], [true, true, true, 90000, 36015]);
  });
});

// ===========================================================================
// [p5-S07] P5-C23: the Item singleton gClItem @0x2b6a88
// ===========================================================================
const GUEST = fs.readFileSync(path.join(root, '.analysis/rop5/native/assets/guest/libmyst.original.arm32'));
const hexAt = (va, n) => GUEST.subarray(va, va + n).toString('hex');

describe('[p5-S07] P5-C23 the Item singleton gClItem @0x2b6a88', () => {
  const mk = () => {
    const it = createRoP5Item({ imgSetOf: (id) => (id < 128 ? 981 + id : 15) });
    it.initValue();
    it.initInventorySlot();
    return it;
  };

  it('pins the guest Item routines and opcode cases byte for byte', () => {
    assert.equal(ROP5_ITEM.instance, 0x2b6a88);
    assert.equal(ROP5_ITEM.gotSlot, 0x2b491c);
    assert.equal(ROP5_ITEM.size, 0x54);
    assert.equal(hexAt(0x11c9fc, 26), '0023c218b2f90c208a4204d002331e2bf7d10020704701207047');
    assert.equal(hexAt(0x11c9ae, 26), '10b54ff0ff310446fff7ebffff2384f85030002384f84f3010bd');
    assert.equal(hexAt(0x111824, 4), '0bf0c3f9');
    assert.equal(hexAt(0x113718, 16), '394be35818683db0bde8f04f09f077b9');
    assert.equal(hexAt(0x113150, 20), '92f84f0010b1b2f84c0001e04ff6ff7088422cd1');
    assert.equal(
      hexAt(0x11ca16, 92),
      '38b50d460131044608d10023294680f84f30fff7b2ff84f8505038bd29b2fff7e2ffd0b120462946fff743ff421c14d045b20123204684f84f302946fff79dffa4f84a50002d03da0023a4f84a3038bd0e2d02dd0e23a4f84a3038bd',
    );
    assert.equal(
      hexAt(0x11cbae, 58),
      '38b504460d46fff7eeff431c14d004eb400380b29d810023a4f84a0000b2002802db0e2802dd0e23a4f84a3020462946bde83840fff7c1bd38bd',
    );
    assert.equal(
      hexAt(0x11cbfa, 66),
      '70b5002504460e466ab220463146fff7eeff90b129b22046fff732ff94f84a30013b5bb2a4f84a30002b01da002302e00e2b02dd0e23a4f84a3001350f2de3d170bd',
    );
    assert.equal(
      hexAt(0x11c730, 36),
      '70b500f11e0600f12a0504464ff0ff33ff21a3811e2228460234e3f71eefb442f4d170bd',
    );
  });

  it('fresh store, insert/use/remove, full 15-slot, adjacent duplicates, shared image sets, and save/load match Unicorn', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const it = mk();
    assert.deepEqual(it.snapshot(), {
      slots: new Array(15).fill(-1),
      imgSets: new Array(15).fill(-1),
      beltCursor: 0,
      curItem: -1,
      curSlot: -1,
      useMode: 0,
      passChar: -1,
    });
    assert.equal(it.isItemCursorState(), 0);
    assert.equal(it.checkCursor(-1), 1);
    assert.equal(it.checkCursor(0), 0);
    assert.equal(it.checkCursor(-2), 0);
    assert.equal(it.isHaveItemIdx(-1), 1);
    assert.equal(it.isHaveItemIdx(3), 0);
    assert.deepEqual(it.selectPrecheck(), { a: 0xffff, b: -1 });

    // Insert 5, 7, 5
    assert.equal(it.insertItem(5), true);
    assert.equal(it.insertItem(7), true);
    assert.equal(it.insertItem(5), true);
    assert.deepEqual(it.snapshot().slots, [5, 7, 5, ...new Array(12).fill(-1)]);
    assert.deepEqual(it.snapshot().imgSets, [...new Array(13).fill(-1), 988, 986]);
    assert.equal(it.snapshot().beltCursor, 2);

    // useSpecificItem(7)
    it.useSpecificItem(7);
    assert.deepEqual(
      [it.snapshot().curItem, it.snapshot().curSlot, it.snapshot().useMode, it.snapshot().beltCursor],
      [7, 1, 1, 1],
    );
    assert.equal(it.isItemCursorState(), 1);
    assert.equal(it.checkCursor(-1), 0);
    assert.equal(it.checkCursor(7), 1);
    assert.equal(it.checkCursor(5), 0);
    assert.deepEqual(it.selectPrecheck(), { a: 7, b: -1 });

    // useSpecificItem(5) -> last match (slot 2), then unowned 99 no-op
    it.useSpecificItem(5);
    assert.equal(it.snapshot().curSlot, 2);
    assert.equal(it.snapshot().beltCursor, 2);
    it.useSpecificItem(99);
    assert.equal(it.snapshot().curSlot, 2);
    assert.equal(it.snapshot().curItem, 5);

    // removeItemIdx(5) on [5,7,5] with 5@2 selected
    it.removeItemIdx(5);
    assert.deepEqual(it.snapshot().slots, [7, ...new Array(14).fill(-1)]);
    assert.deepEqual(it.snapshot().imgSets, [...new Array(13).fill(-1), 988, -1]);
    assert.equal(it.snapshot().beltCursor, 0);
    assert.equal(it.snapshot().curItem, -1);
    assert.equal(it.snapshot().curSlot, -1);
    assert.equal(it.snapshot().useMode, 1, 'removing the selected item leaves [0x4f]=1');
    assert.equal(it.snapshot().passChar, -1);

    it.removeItemIdx(7);
    assert.deepEqual(it.snapshot().slots, new Array(15).fill(-1));
    assert.deepEqual(it.snapshot().imgSets, new Array(15).fill(-1));
    assert.equal(it.snapshot().beltCursor, 0);
    it.useSpecificItem(-1);
    assert.equal(it.snapshot().useMode, 0);

    // Full 1..15
    const full = mk();
    for (let i = 1; i <= 15; i += 1) assert.equal(full.insertItem(i), true);
    assert.deepEqual(
      full.snapshot().imgSets,
      Array.from({ length: 15 }, (_, k) => 996 - k),
    );
    assert.equal(full.snapshot().beltCursor, 14);
    assert.equal(full.insertItem(16), false);
    assert.deepEqual(full.snapshot().slots, Array.from({ length: 15 }, (_, k) => k + 1));

    full.useSpecificItem(3);
    assert.equal(full.snapshot().beltCursor, 2);
    full.removeItemIdx(3);
    assert.deepEqual(full.snapshot().slots, [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, -1]);
    assert.deepEqual(full.snapshot().imgSets, [996, 995, 994, 993, 992, 991, 990, 989, 988, 987, 986, 985, 983, 982, -1]);
    assert.equal(full.snapshot().beltCursor, 0);
    assert.equal(full.snapshot().curItem, -1);
    assert.equal(full.snapshot().curSlot, -1);
    assert.equal(full.snapshot().useMode, 1);
    assert.deepEqual(full.saveItem(), [
      [1, 996], [2, 995], [4, 994], [5, 993], [6, 992], [7, 991], [8, 990], [9, 989],
      [10, 988], [11, 987], [12, 986], [13, 985], [14, 983], [15, 982], [-1, -1],
    ]);

    // Adjacent duplicates [5, 5, 9]
    const dup = mk();
    dup.insertItem(5);
    dup.insertItem(5);
    dup.insertItem(9);
    dup.removeItemIdx(5);
    assert.deepEqual(dup.snapshot().slots, [5, 9, ...new Array(13).fill(-1)]);
    assert.deepEqual(dup.snapshot().imgSets, [...new Array(13).fill(-1), 990, 986]);
    assert.equal(dup.snapshot().beltCursor, 1);
    dup.removeItemIdx(5);
    assert.deepEqual(dup.snapshot().slots, [9, ...new Array(14).fill(-1)]);
    assert.deepEqual(dup.snapshot().imgSets, [...new Array(13).fill(-1), 990, -1]);
    assert.equal(dup.snapshot().beltCursor, 0);

    const beforeNoop = dup.snapshot();
    dup.removeItemIdx(42);
    dup.useSpecificItem(0x10009);
    assert.deepEqual(dup.snapshot(), beforeNoop);

    // Shared image set: 130 and 140 both map to 15
    dup.insertItem(130);
    dup.insertItem(140);
    assert.deepEqual(dup.snapshot().imgSets, [...new Array(13).fill(-1), 990, 15]);
    dup.removeItemIdx(130);
    assert.deepEqual(dup.snapshot().imgSets, [...new Array(13).fill(-1), 990, 15]);
    dup.removeItemIdx(140);
    assert.deepEqual(dup.snapshot().imgSets, [...new Array(13).fill(-1), 990, -1]);

    // loadItem restores both arrays and leaves selection bytes until initValue()
    const target = mk();
    target.useSpecificItem(-1);
    target.insertItem(9);
    target.useSpecificItem(9);
    assert.equal(target.loadItem(full.saveItem()), null);
    assert.deepEqual(target.saveItem(), full.saveItem());
    assert.equal(target.snapshot().useMode, 1);
    target.initValue();
    assert.equal(target.snapshot().useMode, 0);
      assert.equal(target.snapshot().curItem, -1);
      assert.equal(target.snapshot().curSlot, -1);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  it('wires op113/114/115/246 and op219/221/222/224 to the Item model', () => {
    const it = mk();
    const gs = createRoP5GameSwitch();
    const stub = {
      ...sweepStub(),
      isHaveItemIdx: (id) => it.isHaveItemIdx(id),
      insertItem: (id) => it.insertItem(id),
      removeItemIdx: (id) => it.removeItemIdx(id),
      useSpecificItem: (v) => it.useSpecificItem(v),
      checkCursor: (id) => it.checkCursor(id),
      getSelectPrecheck: () => it.selectPrecheck(),
      isItemCursorState: () => it.isItemCursorState(),
      getItemCursor: () => it.cursorItem(),
      getSwitchEvent: (id) => gs.getSwitchEvent(id),
      setSwitchEvent: (id, v) => gs.setSwitchEvent(id, v),
    };
    const runBlock = (cmds) => {
      const s = createRoP5Session({
        chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1510, cmds }])]]),
        gameState: stub,
        rng: () => 0,
      });
      s.fireBlock(1510);
      for (let i = 0; i < 12 && s.state().state !== 1; i += 1) s.tick(1000 + i * 16);
      return s;
    };

    const s1 = runBlock([
      { op: 114, args: u16le(5) },
      { op: 114, args: u16le(7) },
      { op: 222, args: [...u16le(5), 0, 0] },
      { op: 222, args: [...u16le(3), 1, 0] },
      { op: 222, args: [...u16le(0xffff), 2, 0] },
      { op: 246, args: u32le(7) },
      { op: 219, args: [...u16le(7), 3, 0] },
      { op: 219, args: [...u16le(0xffff), 4, 0] },
      { op: 221, args: [...u16le(7), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff), 5, 0] },
      { op: 224, args: [...u16le(7), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff)] },
      { op: 2 },
    ]);
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map((k) => s1.readVar(0, k)),
      [1, 0, 1, 1, 0, 1],
    );
    assert.equal(s1.takeEvents().every((e) => e.block === 1510), true);

    // Second block: op246(-1), op219(-1 -> g6), op224(0,-1,-1,-1)
    const s2 = runBlock([
      { op: 246, args: u32le(0xffffffff) },
      { op: 219, args: [...u16le(0xffff), 6, 0] },
      { op: 224, args: [...u16le(0), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff)] },
      { op: 2 },
    ]);
    assert.equal(s2.readVar(0, 6), 1);
    assert.equal(s2.takeEvents().every((e) => e.block === 1510), true);

    // Third block: [op246(7), op224(0,-1,-1,-1)] -> fires block 10 (which CallBlocks 11 -> print)
    const s3 = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1510, cmds: [
        { op: 246, args: u32le(7) },
        { op: 224, args: [...u16le(0), ...u16le(0xffff), ...u16le(0xffff), ...u16le(0xffff)] },
        { op: 2 },
      ] }])]]),
      gameState: stub,
      rng: () => 0,
    });
    s3.fireBlock(1510);
    const t3 = s3.tick(1000);
    assert.equal(t3.block, 11, 'op224 mismatch fires block 10, which dispatches into block 11');
    assert.deepEqual(t3.waits, ['text'], 'block 10->11 reject line parks on text');
    assert.equal(s3.takeEvents().some((e) => e.block === 11 && e.k === 'print'), true);

    // op115(7) while 7 is selected -> clears selection even though [0x4f] stays 1
    const s4 = runBlock([
      { op: 115, args: u16le(7) },
      { op: 219, args: [...u16le(7), 0, 0] },
      { op: 219, args: [...u16le(0xffff), 1, 0] },
      { op: 2 },
    ]);
    assert.equal(s4.readVar(0, 0), 0);
    assert.equal(s4.readVar(0, 1), 1);
    assert.equal(it.snapshot().useMode, 1);

    // op113(14): parks popup; after closePopup(), isHaveItemIdx(14) = 1; event list is ['113:popup']
    const s5 = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1510, cmds: [{ op: 113, args: u16le(14) }, { op: 2 }] }])]]),
      gameState: stub,
      rng: () => 0,
    });
    s5.fireBlock(1510);
    const t1 = s5.tick(1000);
    assert.deepEqual(t1.waits, ['popup']);
    s5.closePopup();
    assert.equal(s5.tick(1016).state, 'done');
    assert.equal(it.isHaveItemIdx(14), 1);
    assert.deepEqual(s5.takeEvents().map((e) => `${e.op}:${e.k}`), ['113:popup']);
  });
});

// ===========================================================================
// [p5-S07] P5-C40: the collection store in GameSwitch
// ===========================================================================
describe('[p5-S07] P5-C40 the collection store', () => {
  const FAKE = {
    count: (k) => [100, 304, 76, 161][k],
    cate: (k, i) => (k === 3 ? (i >= 100 ? 0xff : i % 3) : i % 4),
    chapter: (k, i) => (k === 2 && i >= 60 ? -1 : 0),
  };

  it('pins the guest collection routines and tables byte for byte', () => {
    assert.equal(
      hexAt(0x11a990, 40),
      'cbb2032b0dd893b2b3f57a7f09d241f29c3303fb010101f51a3101f5de71fff751b94ff0ff307047',
    );
    assert.equal(hexAt(0x11c52e, 6), 'a84240f39f80');
    assert.equal(hexAt(0x1116dc, 8), 'dff8e4556d3e0123');
    assert.equal(hexAt(0x10fc34, 16), '034b01227b441b681b6883f86d237047');
    assert.equal(hexAt(0x27ccf4, 4), '09120a04');
  });

  it('matches Unicorn for fresh reads, write sequence A..H, percentages, 100% leg, hydration, lock, and K spans', () => {
    const g = createRoP5GameSwitch({ collSheets: FAKE });
    assert.equal(g.getSwitchCollData(3, 102), 0);
    assert.equal(g.getSwitchCollData(4, 0), -1);
    assert.equal(g.getSwitchCollData(0, 1000), -1);
    assert.equal(g.getSwitchCollData(-1, 0), -1);
    assert.equal(g.getSwitchCollData(0, -1), -1);

    // Fresh K spans
    const freshK = g.collKSpans();
    assert.equal(freshK.k4.length, 8);
    assert.equal(freshK.k4.every((b) => b === 0xff), true);
    assert.equal(freshK.k5, 0);
    assert.equal(freshK.k6.length, 504);
    assert.equal(freshK.k6.every((b) => b === 0xff), true);
    assert.equal(freshK.k7.length, 12);
    assert.equal(freshK.k8.length, 144);
    assert.equal(freshK.k9.length, 8);

    // Case A: (3, 102, 1, true)
    const rA = g.setSwitchCollData(3, 102, 1, true);
    assert.equal(rA.cb, 'now');
    assert.deepEqual(rA.journal, [3, 102]);
    assert.equal(rA.cell, 1);
    assert.equal(g.getSwitchCollData(3, 102), 1);
    assert.equal(g.collState().lock, 0x08);
    assert.deepEqual(g.collState().lastAddKind, [-1, -1, -1, 102]);
    assert.deepEqual(g.collState().counter, [0, 0, 0, 1]);
    assert.deepEqual(g.collState().cate, new Array(12).fill(0));

    // Case B: dup (3, 102, 1, true)
    const rB = g.setSwitchCollData(3, 102, 1, true);
    assert.equal(rB.cb, 'now');
    assert.equal(rB.journal, null);
    assert.deepEqual(g.collState().counter, [0, 0, 0, 1]);

    // Case C & D: OOB (4, 1, 1, true) and (0, 1000, 1, true)
    assert.equal(g.setSwitchCollData(4, 1, 1, true).cb, 'now');
    assert.equal(g.setSwitchCollData(0, 1000, 1, true).cb, 'now');
    assert.deepEqual(g.collState().counter, [0, 0, 0, 1]);

    // Case E: (3, 100, 1, true) -> row byte 0xff -> cate -1 -> lastAdd[18*3 + (-1) = 53] = 100
    const rE = g.setSwitchCollData(3, 100, 1, true);
    assert.deepEqual(rE.journal, [3, 100]);
    assert.equal(g.collState().counter[3], 2);
    assert.equal(g.collState().lastAddKind[3], 100);
    assert.equal(g.collState().lastAdd[53], 100);

    // Case F: (0, 5, 1, true)
    const rF = g.setSwitchCollData(0, 5, 1, true);
    assert.deepEqual(rF.journal, [0, 5]);
    assert.equal(g.collState().lock, 0x09);
    assert.equal(g.collState().cate[0], 0x02);
    assert.equal(g.collState().lastAddKind[0], 5);
    assert.equal(g.collState().counter[0], 1);
    assert.equal(g.collState().lastAdd[1], 5);

    // Case G: (0, 5, 2, true)
    const rG = g.setSwitchCollData(0, 5, 2, true);
    assert.equal(rG.cb, 'now');
    assert.equal(rG.journal, null);
    assert.equal(g.getSwitchCollData(0, 5), 2);
    assert.equal(g.getSwitchCollNewRead(0, 5), 0);

    // Case H: (2, 70, 1, true)
    const rH = g.setSwitchCollData(2, 70, 1, true);
    assert.deepEqual(rH.journal, [2, 70]);
    assert.equal(g.collState().lock, 0x0d);
    assert.deepEqual(g.collState().cate, [0x02, 0, 0, 0, 0, 0, 0x04, 0, 0, 0, 0, 0]);

    // Percentages
    assert.equal(g.getPercentGainCollByChap(0, -1), 1);
    assert.equal(g.getPercentGainCollByChap(1, -1), 0, 'kinds 1..3 return 0 due to native r4/kind quirk @0x11adb2-b6');
    assert.equal(g.getPercentGainCollByChap(-1, -1), 1);

    // K spans round-trip through real save codec
    const sp = g.collKSpans();
    assert.equal(sp.k5, 0x0d);
    const k = createRoP5EmptyPayload('sfa3');
    Object.assign(k, sp);
    const back = decodeRoP5Payload('sfa3', encodeRoP5Payload('sfa3', k));
    const g2 = createRoP5GameSwitch({ collSheets: FAKE });
    assert.equal(g2.restoreCollKSpans(back), null);
    assert.deepEqual(g2.collState(), g.collState());
    assert.equal(g2.restoreCollKSpans({ ...sp, k5: [9] }), 'coll-k-span-k5');

    // 100% leg on fresh g
    const g100 = createRoP5GameSwitch({
      collSheets: { ...FAKE, chapter: () => 0 },
    });
    for (let i = 0; i <= 98; i += 1) {
      assert.equal(g100.setSwitchCollData(0, i, 1, true).cb, 'now');
    }
    assert.equal(g100.getPercentGainCollByChap(0, -1), 99);
    const r99 = g100.setSwitchCollData(0, 99, 1, true);
    assert.equal(r99.cb, 'extra');
    assert.deepEqual(r99.journal, [0, 99]);
    assert.deepEqual(r99.extra, { kind: 1, idx: 33, sound: 0x6e });
    assert.equal(g100.getSwitchExtra(1, 33), 1);
    assert.equal(g100.collState().lastAddKind[0], 99);
    assert.equal(g100.collState().counter[0], 100);

    // With getSwitchExtra(1, 33) already 1 -> cb 'now'
    const g100Dup = createRoP5GameSwitch({
      collSheets: { ...FAKE, chapter: () => 0 },
    });
    g100Dup.setSwitchExtra(1, 33, 1);
    for (let i = 0; i <= 99; i += 1) {
      assert.equal(g100Dup.setSwitchCollData(0, i, 1, true).cb, 'now');
    }

    // Hydration
    const gh = createRoP5GameSwitch({ collSheets: FAKE });
    gh.setCollSwitchServerToClient(1, 9, 1);
    assert.equal(gh.getSwitchCollData(1, 9), 1);
    gh.setSwitchCollNewRead(1, 10, 0);
    gh.setCollSwitchServerToClient(1, 10, 1);
    assert.equal(gh.getSwitchCollData(1, 10), 2);
    // [p5-S07-mfix] A-02: ExtraList hydration @0x11c454
    assert.equal(gh.getSwitchExtraNewRead(2, 51), 1, 'fresh extra newread is 1');
    gh.setExtraSwitchServerToClient(2, 51, 1);
    assert.equal(gh.getSwitchExtra(2, 51), 1);
    gh.setSwitchExtraNewRead(2, 52, 0);
    assert.equal(gh.getSwitchExtraNewRead(2, 52), 0);
    gh.setExtraSwitchServerToClient(2, 52, 1);
    assert.equal(gh.getSwitchExtra(2, 52), 2);

    // Lock
    gh.setSwitchCollLock(2, 1);
    assert.equal(gh.getSwitchCollLock(2), 1);
    assert.equal(gh.getSwitchCollLock(4), -1);
  });

  it('[p5-S08] extraNewReadKSpan, restoreExtraNewReadKSpan, and initSaveKGameData (P5-C08)', () => {
    const g = createRoP5GameSwitch({ collSheets: FAKE });
    assert.deepEqual(g.extraNewReadKSpan(), new Array(104).fill(0xff));
    g.setSwitchExtraNewRead(1, 5, 0);
    assert.equal(g.extraNewReadKSpan()[26], 0xdf);
    const g2 = createRoP5GameSwitch({ collSheets: FAKE });
    assert.equal(g2.restoreExtraNewReadKSpan(g.extraNewReadKSpan()), null);
    assert.equal(g2.getSwitchExtraNewRead(1, 5), 0);
    assert.equal(g2.getSwitchExtraNewRead(1, 6), 1);
    assert.equal(g2.restoreExtraNewReadKSpan(new Array(103).fill(0)), 'coll-k-span-k1');
    assert.equal(g2.restoreExtraNewReadKSpan([...new Array(103).fill(0), 256]), 'coll-k-span-k1');
    g2.setSwitchCollData(3, 102, 1, true);
    g2.setSwitchCollData(0, 5, 2, true);
    g2.setSwitchCollLock(1, 1);
    g2.initSaveKGameData();
    const fresh = createRoP5GameSwitch({ collSheets: FAKE });
    assert.deepEqual(g2.collKSpans(), fresh.collKSpans());
    assert.deepEqual(g2.extraNewReadKSpan(), fresh.extraNewReadKSpan());
    assert.equal(g2.getSwitchCollData(3, 102), 1);
  });

  it('wires op108, op109-112, and op212-215/218 in the VM', () => {
    const g = createRoP5GameSwitch({ collSheets: FAKE });
    const stub = {
      ...sweepStub(),
      getLoadingGuard: () => 0,
      getSwitchCollData: (k, i) => g.getSwitchCollData(k, i),
      setSwitchCollData: (k, i, v, f) => g.setSwitchCollData(k, i, v, f),
      setSwitchCollLock: (k, v) => g.setSwitchCollLock(k, v),
    };
    const s1 = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1510,
        cmds: [
          { op: 112, args: [...u16le(102), ...u16le(0)] },
          { op: 215, args: [...u16le(102), 29, 0] },
          { op: 108, args: u32le(2) },
          { op: 2 },
        ],
      }])]]),
      gameState: stub,
      rng: () => 0,
    });
    s1.fireBlock(1510);
    assert.equal(s1.tick(1000).state, 'done');
    assert.equal(s1.readVar(0, 29), 1);
    assert.equal(g.getSwitchCollLock(3), 1);
    assert.equal(g.getSwitchCollLock(2), 1);

    // [op110(6, flag 1)] -> waits ['popup'], netFlag === true already, closePopup() alone finishes next tick
    const s2 = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1510,
        cmds: [{ op: 110, args: [...u16le(6), ...u16le(1)] }, { op: 2 }],
      }])]]),
      gameState: stub,
      rng: () => 0,
    });
    s2.fireBlock(1510);
    assert.deepEqual(s2.tick(1000).waits, ['popup']);
    assert.equal(s2.state().netFlag, true);
    s2.closePopup();
    assert.equal(s2.tick(1016).state, 'done');

    // [p5-S10] P5-C12: SetShowPopup @0x1461dc checks GetSwitchCollData(GS, kind-1, id)
    // @0x146244 BEFORE SetSwitchCollData @0x1116f2. Re-executing op110(6, flag 1) on the
    // SAME GameSwitch (cell (1, 6) is now 1) runs StopSkip() @0x1461f2, gates the popup
    // (`shown: false, gated: true`), leaves `ev.popup === false`, still runs SetSwitchCollData
    // (`netFlag === true`), and finishes in one tick without waiting on `popup`.
    const s2Repeat = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1510,
        cmds: [{ op: 110, args: [...u16le(6), ...u16le(1)] }, { op: 2 }],
      }])]]),
      gameState: stub,
      rng: () => 0,
    });
    s2Repeat.fireBlock(1510);
    s2Repeat.setSkip(true);
    s2Repeat.tick(1000);
    assert.equal(s2Repeat.state().skip, false, 'StopSkip @0x1461f2 still runs before GetSwitchCollData @0x146244');
    assert.equal(s2Repeat.state().netFlag, true, 'SetSwitchCollData callback still re-arms netFlag');
    const repEv = s2Repeat.takeEvents().find((e) => e.k === 'popup');
    assert.equal(repEv?.shown, false);
    assert.equal(repEv?.gated, true);
    const repTick2 = s2Repeat.tick(1016);
    assert.equal(repTick2.state, 'done', 'already-unlocked collection popup does not arm ev.popup: next-tick poll completes without closePopup()');
    assert.deepEqual(repTick2.waits, []);

    // Stub returning {cb:'none'} -> netFlag stays false and coll-gain-stalled emitted
    const sNone = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1510,
        cmds: [{ op: 110, args: [...u16le(6), ...u16le(1)] }, { op: 2 }],
      }])]]),
      gameState: {
        ...stub,
        setSwitchCollData: () => ({ cb: 'none', wrote: true, firstGain: false, journal: null, extra: null, cell: 1 }),
      },
      rng: () => 0,
    });
    sNone.fireBlock(1510);
    sNone.tick(1000);
    assert.equal(sNone.state().netFlag, false);
    assert.equal(sNone.takeEvents().some((e) => e.k === 'coll-gain-stalled' && e.collKind === 1 && e.idx === 6), true);

    // Stub returning {cb:'extra', extra:{kind:1,idx:33,sound:110}}
    const sExtra = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1510,
        cmds: [{ op: 109, args: [...u16le(99), ...u16le(1)] }, { op: 2 }],
      }])]]),
      gameState: {
        ...stub,
        setSwitchCollData: () => ({
          cb: 'extra', wrote: true, firstGain: true, journal: [0, 99],
          extra: { kind: 1, idx: 33, sound: 110 }, cell: 1,
        }),
      },
      rng: () => 0,
    });
    sExtra.fireBlock(1510);
    sExtra.tick(1000);
    assert.equal(sExtra.state().netFlag, false);
    const exEv = sExtra.takeEvents().find((e) => e.k === 'extra-popup');
    assert.deepEqual(
      [exEv.kind, exEv.idx, exEv.sound, exEv.via],
      [1, 33, 110, 'coll-100:0'],
    );
  });
});

describe('[p5-S09] GameSwitch D lanes and VM EandD lanes (P5-C09, P5-C38)', () => {
  it('mapBackBytes encodes 500 big-endian i32s (Int32ToByte_BE @0x18c948) and restoreMapBackBytes/initSaveDGameData round-trip (SP-06, VM-006)', () => {
    const g = createRoP5GameSwitch({ collSheets: { count: () => 100, cate: () => 0, chapter: () => 0 } });
    assert.deepEqual(g.mapBackBytes(), new Array(2000).fill(0xff));
    g.setSwitchMapBackScpIdx(16, 11114);
    g.setSwitchEvent(47, 1);
    g.setMainCharacter(3);
    g.setSwitchCollData(0, 3, 1, true);
    const raw = g.mapBackBytes();
    assert.deepEqual(raw.slice(64, 68), [0, 0, 0x2b, 0x6a]);
    const g2 = createRoP5GameSwitch();
    assert.equal(g2.restoreMapBackBytes(raw), null);
    assert.equal(g2.getSwitchMapBackScpIdx(16), 11114);
    assert.equal(g2.getSwitchMapBackScpIdx(0), -1);
    assert.match(String(g2.restoreMapBackBytes([1, 2, 3])), /2000 bytes/);
    g.initSaveDGameData();
    assert.equal(g.snapshot().count, 0);
    assert.equal(g.getMainCharacter(), -1);
    assert.equal(g.getSwitchMapBackScpIdx(16), -1);
    assert.equal(g.getSwitchCollData(0, 3), 1, 'collection cells are K/server state, not D');
  });

  it('op75/op250/op251 update gstate map fields and op155 reads getClueIconSet (SP-07, VM-006)', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1510,
        cmds: [
          { op: 75, args: u16le(16) },
          { op: 250, args: [...u16le(20), ...u16le(3), ...u16le(1)] },
          { op: 251 },
          { op: 155, args: [...u16le(0), ...u16le(14)] },
          { op: 2 },
        ],
      }])]]),
      gameState: { ...sweepStub(), getClueIconSet: () => 501 },
    });
    assert.deepEqual(s.mapState(), { cur: -1, next: -1, p1c: -1, p1e: -1 });
    s.fireBlock(1510);
    s.tick(1000); // runs op75(16), parks on op250(20, 3, 1)
    assert.deepEqual(s.mapState(), { cur: 20, next: 16, p1c: 3, p1e: 1 });
    s.resolveSubField();
    s.tick(1016); // runs op251
    s.resolveSubField();
    s.tick(1032); // runs op155
    assert.deepEqual(s.mapState(), { cur: 16, next: -1, p1c: 3, p1e: -1 });
    assert.equal(s.eandDLanes().clue.set, 501);

    // Without getClueIconSet on the stub: clue.set is -1 (no throw).
    const sNoSeam = sweepSession(buildChunk([{
      id: 1510,
      cmds: [{ op: 155, args: [...u16le(0), ...u16le(14)] }, { op: 2 }],
    }]));
    sNoSeam.fireBlock(1510);
    sNoSeam.tick(1000);
    assert.equal(sNoSeam.eandDLanes().clue.set, -1);
  });

  it('eandDLanes / loadEandDLanes / initEandDLanes match Unicorn R1/R2/R3', () => {
    const s = sweepSession(buildChunk([{ id: 1510, cmds: [{ op: 2 }] }]));
    assert.deepEqual(s.eandDLanes(), freshRoP5EandDLanes());
    const scvars = new Array(32).fill(0);
    scvars[5] = -7;
    scvars[12] = 99;
    const r1Lanes = {
      map: { cur: 16, next: -1, p1c: -1, p1e: -1 },
      def: { offset: 17000, locked: true },
      print: { type: 3, align: 2, inputMode: 1, autoTimer: 0 },
      candles: 2,
      scvars,
      clue: { active: true, state: 3, slots: 3, acquired: 1, set: 501, row: 0, fireId: 14, revealed: [1, 0, 0, 0, 0] },
      timer: { limit: 60000, show: true, id: 36015, cpMs: -1, cpAbs: false, cpId: -1 },
      timer2: { limit: -1, id: -1 },
      fight: 10,
    };
    s.loadEandDLanes(r1Lanes);
    assert.deepEqual(s.defOffsetState(), { offset: 17000, locked: true });
    assert.deepEqual(
      {
        durationMs: s.vmTimerState().main.durationMs,
        show: s.vmTimerState().main.show,
        id: s.vmTimerState().main.id,
        paused: s.vmTimerState().main.paused,
      },
      { durationMs: 60000, show: true, id: 36015, paused: true },
    );
    assert.equal(s.eandDLanes().timer.limit, 60000);
    assert.equal(s.eandDLanes().clue.set, 501);
    assert.equal(s.readVar(0, 5), -7);

    // Unicorn R2: when defOffset is already locked at 555, loadEandDLanes keeps 555 (SetDefScriptOffset @0x18a45e).
    const sLocked = sweepSession(buildChunk([{ id: 1510, cmds: [{ op: 2 }] }]));
    sLocked.loadDefOffset(555, true);
    sLocked.loadEandDLanes(r1Lanes);
    assert.deepEqual(sLocked.defOffsetState(), { offset: 555, locked: true });

    // Unicorn R3: initEandDLanes resets next, defLocked, timers, candles, while cur and offset stay unchanged.
    s.initEandDLanes();
    assert.equal(s.mapState().next, -1);
    assert.equal(s.mapState().cur, 16);
    assert.deepEqual(s.defOffsetState(), { offset: 17000, locked: false });
    assert.equal(s.vmTimerState().main.on, false);
    assert.equal(s.eandDLanes().candles, 0);
  });

  it('P5-C36: op122 emits save-data (saveType 3, s8@8), op120/op123 emit load-data + arm loadNextMapPending, and getSwitchNetGuard != 0 skips all three', () => {
    const s122 = sweepSession(buildChunk([{ id: 1510, cmds: [{ op: 122, args: [4] }, { op: 2 }] }]));
    s122.fireBlock(1510);
    s122.tick(1000);
    const ev122 = s122.takeEvents();
    assert.equal(ev122.length, 1);
    assert.deepEqual(
      { k: ev122[0].k, saveType: ev122[0].saveType, arg: ev122[0].arg, loadingView: ev122[0].loadingView },
      { k: 'save-data', saveType: 3, arg: 4, loadingView: true },
    );
    assert.equal(s122.takeLoadNextMap(), false);

    const s123 = sweepSession(buildChunk([{ id: 1510, cmds: [{ op: 123, args: [0xff] }, { op: 2 }] }]));
    s123.fireBlock(1510);
    s123.tick(1000);
    const ev123 = s123.takeEvents();
    assert.equal(ev123.length, 1);
    assert.deepEqual(
      { k: ev123[0].k, loadType: ev123[0].loadType, arg: ev123[0].arg, loadingView: ev123[0].loadingView },
      { k: 'load-data', loadType: 4, arg: -1, loadingView: true },
    );
    assert.equal(s123.takeLoadNextMap(), true);
    assert.equal(s123.takeLoadNextMap(), false);

    const s120 = sweepSession(buildChunk([{ id: 1510, cmds: [{ op: 120 }, { op: 2 }] }]));
    s120.fireBlock(1510);
    s120.tick(1000);
    const ev120 = s120.takeEvents();
    assert.equal(ev120.length, 1);
    assert.deepEqual(
      { k: ev120[0].k, loadType: ev120[0].loadType, arg: ev120[0].arg, loadingView: ev120[0].loadingView },
      { k: 'load-data', loadType: 1, arg: 0, loadingView: true },
    );
    assert.equal(s120.takeLoadNextMap(), true);

    const sGuarded = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1510,
        cmds: [{ op: 120 }, { op: 122, args: [4] }, { op: 123, args: [4] }, { op: 2 }],
      }])]]),
      gameState: { ...sweepStub(), getSwitchNetGuard: () => 1 },
    });
    sGuarded.fireBlock(1510);
    sGuarded.tick(1000);
    assert.deepEqual(sGuarded.takeEvents(), []);
    assert.equal(sGuarded.takeLoadNextMap(), false);
  });
});

describe('[p5-S12] P5-C15 op75/op76 [ev+0xe9], RunEventScript b1/b2, realRunNewGameState', () => {
  it('[p5-S12] op75/op76 arm [ev+0xe9] (SetLoadNextMap @0x13f4c8)', () => {
    const s75 = sweepSession(buildChunk([{ id: 1510, cmds: [{ op: 75, args: u16le(16) }, { op: 2 }] }]));
    s75.fireBlock(1510);
    s75.tick(1000);
    assert.equal(s75.takeLoadNextMap(), true);
    assert.equal(s75.takeLoadNextMap(), false);
    assert.equal(s75.mapState().cur, 16);
    const s76 = sweepSession(buildChunk([{ id: 1510, cmds: [{ op: 76, args: [...u32le(16), ...u32le(23350)] }, { op: 2 }] }]));
    s76.fireBlock(1510);
    s76.tick(1000);
    assert.equal(s76.takeLoadNextMap(), true);
    assert.deepEqual(s76.defOffsetState(), { offset: 23350, locked: true });
    const s75m = sweepSession(buildChunk([{ id: 1510, cmds: [{ op: 75, args: u16le(0xffff) }, { op: 2 }] }]));
    s75m.fireBlock(1510);
    s75m.tick(1000);
    assert.equal(s75m.takeLoadNextMap(), true);
    assert.equal(s75m.mapState().cur, -1);
  });
  it('[p5-S12] RunEventScript b1/b2 legs', () => {
    const mk = () => {
      const s = sweepSession(buildChunk([{ id: 1500, cmds: [{ op: 2 }] }, { id: 1510, cmds: [{ op: 2 }] }]));
      assert.equal(s.loadDefOffset(1500, false), null);
      return s;
    };
    const s = mk();
    assert.equal(s.runEventScript(0, false, { b1: true, rgb: [10, 20, 30] }), 'fired');
    assert.deepEqual(s.vmFadeState().layer0, { active: true, alpha: 1, r: 10, g: 20, b: 30 });
    assert.equal(s.vmInGameState().firstExecCount, 1);
    assert.equal(s.runEventScript(0, false, { b1: true }), 'fired');
    assert.equal(s.vmInGameState().firstExecCount, 2);
    assert.equal(s.runEventScript(0, false, { b1: true }), 'fired');
    assert.equal(s.vmInGameState().firstExecCount, 2);
    const s2 = mk();
    assert.equal(s2.runEventScript(0, false, { b1: true, b2: true }), 'fired');
    assert.equal(s2.vmFadeState().layer0, null);
    assert.equal(s2.vmInGameState().firstExecCount, 1);
    const s3 = mk();
    assert.equal(s3.runEventScript(-1, false, { b1: true }), 'skipped');
    assert.ok(s3.vmFadeState().layer0);
    assert.equal(s3.vmInGameState().firstExecCount, 1);
    const s4 = mk();
    assert.equal(s4.runEventScript(0, false), 'fired');
    assert.equal(s4.vmFadeState().layer0, null);
    assert.equal(s4.vmInGameState().firstExecCount, 0);
  });
  it('[p5-S12] realRunNewGameState', () => {
    const s = sweepSession(buildChunk([{ id: 1500, cmds: [{ op: 2 }] }]));
    s.realRunNewGameState(126, -1);
    assert.deepEqual(s.mapState(), { cur: 126, next: -1, p1c: -1, p1e: -1 });
    assert.equal(s.defOffsetState().offset, -1);
    const lockedBefore = s.defOffsetState().locked;
    s.realRunNewGameState(-1, 5);
    assert.equal(s.mapState().cur, 126);
    assert.equal(s.mapState().next, 5);
    assert.equal(s.defOffsetState().locked, lockedBefore);
  });
});

describe('Pack 5 cleanroom round-1 fixes (PG-01/22/24/25/26)', () => {
  it('PG-01: op208 clears skip, clears netFlag, emits req 0x1f clearChapter event without goMainMenu', () => {
    const chunk3 = buildChunk([{ id: 1706, cmds: [{ op: 208 }, { op: 2 }] }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.setSkip(true);
    s.fireBlock(1706);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['network']);
    assert.equal(s.state().skip, false, 'op208 executes StopSkip @0x112d36');
    assert.equal(s.state().netFlag, false, 'op208 clears netFlag @0x112d4c');
    const evs = s.takeEvents();
    assert.equal(evs[0].k, 'network');
    assert.equal(evs[0].op, 208);
    assert.equal(evs[0].req, 0x1f);
    assert.equal(evs[0].clearChapter, true);
    assert.equal(evs[0].goMainMenu, false);
    s.resolveNet();
    assert.equal(s.tick(1016).state, 'done');
  });

  it('PG-24: op83 clears skip via StopSkip @0x11109c while preserving chapter-clear event', () => {
    const chunk3 = buildChunk([{
      id: 1707,
      cmds: [{ op: 83, args: patchArgs([[0, 'u32', 2]]) }, { op: 2 }],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: sweepStub(),
    });
    s.setSkip(true);
    s.fireBlock(1707);
    const st = s.tick(1000);
    assert.deepEqual(st.waits, ['network']);
    assert.equal(s.state().skip, false, 'op83 executes StopSkip @0x11109c');
    const evs = s.takeEvents();
    assert.equal(evs[0].k, 'chapter-clear');
    assert.equal(evs[0].chapter, 2);
    s.resolveNet();
    assert.equal(s.tick(1016).state, 'done');
  });

  it('PG-22: ETimer lane 0 arms paused on timed op102, pauses/adds +4000ms on suspend/resume, disarms on close', () => {
    const mkChoice = (timerSec) => createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([{
        id: 1708,
        cmds: [
          { op: 102, args: patchArgs([[0, 'u16', 4], [2, 'u8', 0], [4, 'u16', timerSec], [6, 'u16', 9001], [8, 'u16', 0]]) },
          { op: 103, args: patchArgs([[0, 'u32', 0]]), texts: { 0: 'Q' } },
          { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 111]]), texts: { 0: 'A' } },
          { op: 104, args: patchArgs([[0, 'u32', 0], [4, 'u32', 222]]), texts: { 0: 'B' } },
          { op: 105 },
          { op: 2 },
        ],
      }])]]),
      gameState: sweepStub(),
    });
    // Untimed select keeps lane 0 inactive.
    const untimed = mkChoice(0);
    untimed.fireBlock(1708);
    assert.deepEqual(untimed.tick(1000).waits, ['choice']);
    assert.equal(untimed.choiceTimerState(), null);
    assert.equal(untimed.choiceTimerExpired(), false);
    // Timed select starts paused (@0x1401ee), runs after choiceTimerPause(false), pauses via pauseAllTimers, +4000ms on resumeAllTimers.
    const timed = mkChoice(10);
    timed.fireBlock(1708);
    assert.deepEqual(timed.tick(1000).waits, ['choice']);
    assert.deepEqual(timed.choiceTimerState(), {
      durationMs: 10000, elapsedMs: 0, remainMs: 10000, paused: true,
    });
    timed.tick(2500);
    assert.equal(timed.choiceTimerState().elapsedMs, 0, 'paused during reveal does not burn timer');
    timed.choiceTimerPause(false, 2500);
    assert.equal(timed.choiceTimerState().paused, false);
    timed.tick(6500);
    assert.equal(timed.choiceTimerState().elapsedMs, 4000);
    assert.equal(timed.choiceTimerExpired(), false);
    timed.pauseAllTimers(true, 6500);
    assert.equal(timed.choiceTimerState().paused, true);
    timed.tick(9000);
    assert.equal(timed.choiceTimerState().elapsedMs, 4000, 'pauseAllTimers freezes lane 0');
    timed.resumeAllTimers(9000);
    assert.equal(timed.choiceTimerState().durationMs, 14000, '+4000ms grace @0x15119e');
    assert.equal(timed.choiceTimerState().paused, false);
    timed.tick(18999);
    assert.equal(timed.choiceTimerExpired(), false);
    timed.tick(19000);
    assert.equal(timed.choiceTimerExpired(), true);
    assert.equal(timed.choiceTimerState().remainMs, 0);
    timed.timeoutChoice();
    assert.equal(timed.choiceTimerState(), null, 'timeoutChoice disarms lane 0');
    // answerChoice also disarms lane 0.
    const answered = mkChoice(5);
    answered.fireBlock(1708);
    answered.tick(1000);
    answered.choiceTimerPause(false, 1000);
    answered.answerChoice(0);
    assert.equal(answered.choiceTimerState(), null);
  });

  it('PG-25: ROP5_GAME_SWITCH.profileCount is 42 (SET_36.count)', () => {
    assert.equal(ROP5_GAME_SWITCH.profileCount, 42);
    const gs = createRoP5GameSwitch();
    assert.equal(gs.getSwitchProfileNewRead(41), 1);
    assert.equal(gs.setSwitchProfileNewRead(41, 0), true);
    assert.equal(gs.getSwitchProfileNewRead(41), 0);
    assert.equal(gs.getSwitchProfileNewRead(42), 0);
    assert.equal(gs.setSwitchProfileNewRead(42, 0), false);
    assert.equal(gs.getSwitchProfileNewRead(207), 0);
    assert.equal(gs.setSwitchProfileNewRead(207, 1), false);
  });

  it('PG-26: op252 resolves BOTH idx and val indirect flags via bit 0 (& 1), not bit 1 (& 2)', () => {
    const writes = [];
    const scvars = Array.from({ length: 32 }, (_, i) => (i === 3 ? 11 : (i === 4 ? 1 : 99)));
    const chunk3 = buildChunk([{
      id: 1709,
      cmds: [
        // f4=1, f5=0 -> BOTH idx and val read global[3]=11, global[4]=1 via bit 0
        { op: 252, f4: 1, f5: 0, args: [...u16le(3), ...u16le(4)] },
        // f4=2, f5=2 -> bit 1 must NOT trigger indirect lookup: keeps direct idx=3, val=4
        { op: 252, f4: 2, f5: 2, args: [...u16le(3), ...u16le(4)] },
        // Set local[2] = 17, local[5] = 0 via op22 (f5=1, subop 39 '=') then op252 f4=1, f5=1 -> local bank bit 0
        { op: 22, f4: 0, f5: 1, args: patchArgs([[0, 'u16', 2], [2, 'u16', 39], [4, 'u32', 17]]) },
        { op: 22, f4: 0, f5: 1, args: patchArgs([[0, 'u16', 5], [2, 'u16', 39], [4, 'u32', 0]]) },
        { op: 252, f4: 1, f5: 1, args: [...u16le(2), ...u16le(5)] },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: {
        ...sweepStub(),
        setTutorialSwitch: (idx, val) => { writes.push([idx, val]); },
      },
    });
    s.loadScvars(scvars);
    s.fireBlock(1709);
    assert.equal(s.tick(1000).state, 'done');
    assert.deepEqual(writes, [[11, 1], [3, 4], [17, 0]]);
  });
});
