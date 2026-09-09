/** GAME-PACK 4 (RoP4) select/choice tests: ops 104-107 (SetSelect @0x874e4).
 *
 * What this proves, all from the RoP4 guest (never ported from RoP2):
 *  - op identity per address: 104 = 3-bar choice, no question; 105 = 2-bar
 *    choice, no question; 106 = 3-bar choice + question body; 107 = 2-bar
 *    choice + question body (widths 5/4/7/6; sb/maxsel 3/2/3/2; question iff
 *    the `bls @0x876d8` SetTextBox path is taken, i.e. 106/107).
 *  - trailing operands are NOT per-option switch ids (RoP2's shape does not
 *    apply): the single trailing byte is the switch GROUP BASE; answers
 *    latch `(base<<2)+index := 1` (SetSelectOkKey @0x85990) and cond 10
 *    tests `(base<<2)+index == 1` (@0x8bd78-8a8). Evidence: 38/38 tested
 *    corpus groups equal 4x their site's last byte; middle trailing bytes
 *    are consecutive scene-string ids (option text), e.g. scene-48 strings
 *    0..3 read as one question + three options verbatim.
 *  - wait model from RoP4's own guest: StopSkip @0x7e72c clears fast-forward
 *    on entry, TickMovie case @0x86f68 holds while IsSelectPopup @0x7e914 —
 *    the port parks the shared `select` wait until the host answers. Timer
 *    byte 0 is UNSIGNED seconds with 0 = untimed (corpus domain {0,10,20});
 *    the park has no clock, so ticks never release it: the countdown and
 *    its expiry belong to the choice box (select4.js; an untouched box never
 *    runs out, a highlighted one answers its bar, tests/rop4-select-timer*.test.js),
 *    whose answer reaches the VM like a tap (commitSelect4 + releaseSelect4).
 *  - a REAL choice end to end over real corpus bytes (scene-53 F12 select +
 *    scene-86-C1-grammar cond): answer 0/1 dispatches different chunks with
 *    different bank strings; answer 2 (the untested last slot) dispatches
 *    nothing — the branch the answer implies, observably taken.
 * All four ops have corpus sites (5/11/5/35), so every layout is
 * regression-tested from data. Anything unimplemented still halts with its
 * native case address.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import {
  ROP4_FUNCTION_ROUTES,
  ROP4_SELECT_SWITCH_GUARD,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';
import { getSwitchSelect4, setSwitchSelect4 } from '../src/game/rop4/state4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const proofFile = fileURLToPath(new URL('./fixtures/rop4-select/select-proof.json', import.meta.url));

function loadFixture() {
  return JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
}

/** Real scene bank reused whole (established textUnitMap pattern). */
function bankOf(sceneId) {
  const scenario = loadRoP4Scenario(loadFixture());
  return scenario.byScene.get(sceneId).strings;
}

/** Synthetic map: funcs/conds supplied as hex, strings supplied whole. */
function synthMap(id, funcHexes, condHexes, strings) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: funcHexes.length, chunks: funcHexes.map((hex, i) => ({ id: i, hex })) },
    conditions: { count: condHexes.length, chunks: condHexes.map((hex, i) => ({ id: i, hex })) },
    strings,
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

/** Byte-exact bank proof (same bar as the dialogue tests: strict CP949). */
function decodeBankEntryExact(entry) {
  const bytes = Uint8Array.from(Buffer.from(entry.hex, 'hex'));
  const nul = bytes.indexOf(0);
  assert.equal(nul, bytes.length - 1, `string ${entry.id}: NUL-terminated, no interior NUL`);
  const decoded = new TextDecoder('euc-kr', { fatal: true }).decode(bytes.subarray(0, nul));
  assert.equal(decoded, entry.text, `string ${entry.id}: served text is the strict CP949 decode`);
  return decoded;
}

test('rop4 select routes: 104-107 run from the shared SetSelect case @0x8b420', () => {
  for (const op of [104, 105, 106, 107]) {
    const route = ROP4_FUNCTION_ROUTES[op];
    assert.equal(route.addr, 0x8b420, `op${op} shares the SetSelect case`);
    assert.equal(route.route, 'run', `op${op} runs`);
  }
  assert.equal(ROP4_SELECT_SWITCH_GUARD, 0x190);
  // Widths the script-core job proved twice (flag arithmetic + corpus walk).
  assert.deepEqual(
    [104, 105, 106, 107].map((op) => FUNCTION_WIDTHS_ROP4[op]),
    [5, 4, 7, 6],
  );
});

test('rop4 select fingerprint: exact operand domains over all 56 corpus sites', () => {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const all = [...raw.scenes, ...(raw.systemBanks || [])];
  const sites = [];
  for (const s of all) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[op];
        const ops = [...b.subarray(i, i + n)];
        i += n;
        if (op >= 104 && op <= 107) sites.push({ scene: s.id, chunk: c.id, op, ops });
      }
    }
  }
  assert.equal(sites.length, 56);
  const byOp = (o) => sites.filter((s) => s.op === o);
  assert.deepEqual([104, 105, 106, 107].map(byOp).map((l) => l.length), [5, 11, 5, 35]);
  // Timer byte (operand 0): unsigned seconds, 0 = untimed. Domain {0,10,20}:
  // never signed, never 128..255 — RoP2's rule is not ported.
  for (const s of sites) {
    assert.ok([0, 10, 20].includes(s.ops[0]), `op${s.op} scene${s.scene} timer ${s.ops[0]}`);
  }
  // 104 [T,A,B,C,D]: 3 options are consecutive text ids; D is the group base.
  assert.deepEqual(byOp(104).map((s) => s.ops[0]), [10, 10, 10, 10, 10]);
  for (const s of byOp(104)) {
    assert.deepEqual([s.ops[2], s.ops[3]], [s.ops[1] + 1, s.ops[1] + 2]);
  }
  assert.deepEqual(byOp(104).map((s) => s.ops[4]).sort((a, b) => a - b), [15, 17, 23, 24, 25]);
  // 105 [T,A,B,C]: two option ids (not always consecutive: scene-86 F10 is
  // [10,145,150,16], F19 [10,237,230,20]); C is the group base.
  for (const s of byOp(105)) {
    assert.notEqual(s.ops[1], s.ops[2]);
  }
  // 106 [T,F,Q,A,B,C,D]: F in {0,1}; Q..C consecutive; D is the group base.
  for (const s of byOp(106)) {
    assert.ok([0, 1].includes(s.ops[1]), `op106 flag ${s.ops[1]}`);
    assert.deepEqual([s.ops[3], s.ops[4], s.ops[5]], [s.ops[2] + 1, s.ops[2] + 2, s.ops[2] + 3]);
  }
  assert.deepEqual(byOp(106).map((s) => s.ops[6]).sort((a, b) => a - b), [0, 3, 12, 27, 30]);
  // 107 [T,F,Q,A,B,C]: F in {0,1}; A/B are option ids (scene-53 F13 breaks
  // consecutiveness: [0,0,213,241,215,9]); C is the group base.
  for (const s of byOp(107)) {
    assert.ok([0, 1].includes(s.ops[1]), `op107 flag ${s.ops[1]}`);
    assert.notEqual(s.ops[3], s.ops[4]);
  }
  // The group base (last byte) lives in a small switch domain (max 55
  // corpus-wide) while option ids roam the string domain — the split the
  // group test below proves functionally (38 groups = 4x their last byte).
  for (const s of sites) {
    assert.ok(s.ops[s.ops.length - 1] <= 55, `op${s.op} scene${s.scene} base ${s.ops[s.ops.length - 1]}`);
  }
});

test('rop4 op107 open: parks select with question, options, timer and group base', () => {
  // Exact scene-53 F12 bytes: op107 [0,0,213,214,215,9].
  const session = freshSession([synthMap(900, ['6b0000d5d6d709'], ['00'], bankOf(53))]);
  const snap = session.loadMap(900);
  assert.equal(snap.wait, 'select');
  assert.deepEqual(snap.queue, [{ id: 0, pc: 1, length: 1 }]);
  const sel = session.select;
  assert.equal(sel.opcode, 107);
  assert.equal(sel.timerSec, 0);
  assert.equal(sel.groupBase, 9);
  assert.equal(sel.question.textId, 213);
  assert.deepEqual(sel.options.map((o) => o.textId), [214, 215]);
  // Answer slots are arithmetic from the ONE base byte — no trailing ids.
  assert.deepEqual(sel.options.map((o) => o.switchIndex), [36, 37]);
  const fx = session.effects.find((e) => e.type === 'select');
  assert.equal(fx.opcode, 107);
  assert.equal(fx.timerSec, 0);
  assert.equal(fx.question.textId, 213);
  // Options emit the byte-exact bank strings (independently re-decoded).
  const bank = bankOf(53);
  for (const o of sel.options) {
    const exact = decodeBankEntryExact(bank.entries.find((e) => e.id === o.textId));
    assert.equal(o.rawText, exact);
  }
  assert.equal(sel.question.rawText, decodeBankEntryExact(bank.entries.find((e) => e.id === 213)));
  // Tick stays parked: no frame-count auto-release exists for selects.
  session.tick();
  session.tick();
  assert.equal(session.snapshot().wait, 'select');
  // The select owns its body text: dialogue advance throws while it waits
  // (the wait-kind gate fires first, exactly as in the shared machine).
  assert.throws(() => session.advanceDialogue(), /not waiting for dialogue \(wait=select\)/);
});

test('rop4 op104/105/106 opens: bar counts, timers, bases from real bytes', () => {
  // op104 scene-86 F6 [10,122,123,124,15]: 3 bars, 10s timer, base 15.
  const s104 = freshSession([synthMap(901, ['680a7a7b7c0f'], ['00'], bankOf(86))]);
  assert.equal(s104.loadMap(901).wait, 'select');
  assert.deepEqual(s104.select.options.map((o) => o.textId), [122, 123, 124]);
  assert.deepEqual(s104.select.options.map((o) => o.switchIndex), [60, 61, 62]);
  assert.equal(s104.select.question, null);
  assert.equal(s104.select.timerSec, 10);
  assert.equal(s104.select.groupBase, 15);
  // op105 scene-86 F0 head [10,65,66,13]: 2 bars, 10s timer, base 13.
  const s105 = freshSession([synthMap(902, ['690a41420d'], ['00'], bankOf(86))]);
  assert.equal(s105.loadMap(902).wait, 'select');
  assert.deepEqual(s105.select.options.map((o) => o.textId), [65, 66]);
  assert.deepEqual(s105.select.options.map((o) => o.switchIndex), [52, 53]);
  assert.equal(s105.select.question, null);
  // op106 scene-48 F7 [0,0,0,1,2,3,3]: 3 bars + question 0, untimed, base 3.
  const s106 = freshSession([synthMap(903, ['6a00000001020303'], ['00'], bankOf(48))]);
  assert.equal(s106.loadMap(903).wait, 'select');
  assert.deepEqual(s106.select.options.map((o) => o.textId), [1, 2, 3]);
  assert.deepEqual(s106.select.options.map((o) => o.switchIndex), [12, 13, 14]);
  assert.equal(s106.select.question.textId, 0);
  assert.equal(s106.select.timerSec, 0);
  // The scene-48 bank reads as one question + three options verbatim.
  const bank48 = bankOf(48);
  assert.equal(bank48.entries.find((e) => e.id === 0).text, decodeBankEntryExact(bank48.entries.find((e) => e.id === 0)));
});

test('rop4 select open clears stale latches (MakeSelectedData @0x90a2c)', () => {
  const session = freshSession([synthMap(900, ['6b0000d5d6d709'], ['00'], bankOf(53))]);
  setSwitchSelect4(session.game, 37, 1); // stale latch inside group [36..39]
  setSwitchSelect4(session.game, 60, 1); // outside latch: untouched
  session.loadMap(900);
  assert.equal(getSwitchSelect4(session.game, 37), 2);
  assert.equal(getSwitchSelect4(session.game, 36), 0);
  assert.equal(getSwitchSelect4(session.game, 60), 1);
  const fx = session.effects.find((e) => e.type === 'select');
  assert.deepEqual(fx.cleared, [37]);
});

test('rop4 select stops fast-forward (StopSkip @0x7e72c)', () => {
  const session = freshSession([synthMap(900, ['6b0000d5d6d709'], ['00'], bankOf(53))]);
  session.setSkipEvent(true);
  const snap = session.loadMap(900);
  assert.equal(snap.wait, 'select');
  assert.equal(session.skipping, false);
});

test('rop4 real choice: answer 0 takes chunk 1 with bank string 0', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const session = freshSession([synthMap(
    proof.entry.mapId,
    [proof.entry.selectChunkHex, proof.branches.answer0.funcHex, proof.branches.answer1.funcHex],
    ['00', proof.branches.condChunkHex],
    bankOf(53),
  )]);
  session.loadMap(proof.entry.mapId);
  const idle = session.respondSelect(0);
  assert.equal(idle.wait, null);
  assert.equal(getSwitchSelect4(session.game, proof.branches.answer0.switchIndex), 1);
  assert.equal(getSwitchSelect4(session.game, 37), 0);
  assert.equal(getSwitchSelect4(session.game, 38), 0);
  const result = session.effects.find((e) => e.type === 'selectResult');
  assert.deepEqual([result.index, result.switchIndex, result.latched], [0, 36, true]);
  // The C1 branch the answer implies: cond10(9,0) true -> func 1.
  session.dispatchEvent(255, 1);
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  assert.deepEqual(snap.queue, [{ id: 1, pc: 1, length: 1 }]);
  assert.equal(session.dialogue.textId, proof.branches.answer0.expectTextId);
  const bank = bankOf(53);
  assert.equal(
    session.dialogue.rawText,
    decodeBankEntryExact(bank.entries.find((e) => e.id === proof.branches.answer0.expectTextId)),
  );
});

test('rop4 real choice: answer 1 takes chunk 2 with bank string 1', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const session = freshSession([synthMap(
    proof.entry.mapId,
    [proof.entry.selectChunkHex, proof.branches.answer0.funcHex, proof.branches.answer1.funcHex],
    ['00', proof.branches.condChunkHex],
    bankOf(53),
  )]);
  session.loadMap(proof.entry.mapId);
  session.respondSelect(1);
  assert.equal(getSwitchSelect4(session.game, proof.branches.answer1.switchIndex), 1);
  assert.equal(getSwitchSelect4(session.game, 36), 0);
  // The C1 branch the answer implies: cond10(9,1) true -> func 2.
  session.dispatchEvent(255, 1);
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  assert.deepEqual(snap.queue, [{ id: 2, pc: 1, length: 1 }]);
  assert.equal(session.dialogue.textId, proof.branches.answer1.expectTextId);
  assert.notEqual(
    session.dialogue.textId,
    proof.branches.answer0.expectTextId,
    'the two answers take observably different branches',
  );
});

test('rop4 real choice: the reserved last slot is unreachable (SetCurSel @0xab6fc bound)', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const session = freshSession([synthMap(
    proof.entry.mapId,
    [proof.entry.selectChunkHex, proof.branches.answer0.funcHex, proof.branches.answer1.funcHex],
    ['00', proof.branches.condChunkHex],
    bankOf(53),
  )]);
  session.loadMap(proof.entry.mapId);
  // op107 builds 2 bars (cursor < maxsel 2): bar 2 rejects like the native
  // SetCurSel guard, so group slot 38 can never latch from play.
  assert.throws(() => session.respondSelect(2), /out of range for 2 options/);
  assert.equal(getSwitchSelect4(session.game, proof.branches.answer2.switchIndex), 0);
  assert.equal(session.snapshot().wait, 'select');
});

test('rop4 select groups: no cond-10 test ever addresses a reserved slot', async () => {
  const { parseRoP4ConditionChunk } = await import('../src/game/rop4/cond.js');
  const { ROP4_GEOMETRY } = await import('../src/game/rop4/opcode.js');
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const all = [...raw.scenes, ...(raw.systemBanks || [])];
  // Group base -> widest bar count among same-scene writers (3 for 104/106).
  const groups = new Map();
  for (const s of all) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[op];
        const ops = [...b.subarray(i, i + n)];
        i += n;
        if (op >= 104 && op <= 107) {
          const key = `${s.id}:${ops[ops.length - 1]}`;
          const bars = (op === 104 || op === 106) ? 3 : 2;
          groups.set(key, Math.max(groups.get(key) ?? 0, bars));
        }
      }
    }
  }
  assert.equal(groups.size, 38);
  const orphans = [];
  const overflows = [];
  for (const s of all) {
    const functionCount = s.functions.chunks.length;
    for (const c of s.conditions.chunks) {
      let nodes;
      try {
        nodes = parseRoP4ConditionChunk(
          Buffer.from(c.hex, 'hex'), functionCount,
          { mapId: s.id, chunkId: c.id }, ROP4_GEOMETRY,
        );
      } catch { continue; }
      const walk = (list) => {
        for (const node of list) {
          if (node.kind === 'cond' && node.code === 10) {
            const bars = groups.get(`${s.id}:${node.operands[0]}`);
            if (bars === undefined) orphans.push([s.id, c.id, node.operands[0], node.operands[1]]);
            else if (node.operands[1] > bars - 1) overflows.push([s.id, c.id, node.operands[0], node.operands[1]]);
          } else if (node.kind === 'branch') {
            node.branches.forEach(walk);
          }
        }
      };
      walk(nodes);
    }
  }
  // The single orphan is scene-7 C11's group 54: zero writers corpus-wide,
  // so it reads false under a fresh bank — a dead branch, not a missed base.
  assert.deepEqual(orphans, [[7, 11, 54, 1], [7, 11, 54, 0]]);
  assert.deepEqual(overflows, []);
});

test('rop4 select answers: two-phase begin/finish mirrors the native commit', () => {
  const session = freshSession([synthMap(900, ['6b0000d5d6d709'], ['00'], bankOf(53))]);
  session.loadMap(900);
  const liveId = session.select.id;
  session.beginSelectConfirm(1, liveId);
  // Committed but retained: the switch is latched, the wait still parks.
  assert.equal(getSwitchSelect4(session.game, 37), 1);
  assert.equal(session.snapshot().wait, 'select');
  assert.equal(session.select.confirmed, true);
  // A second confirm — valid index or not — rejects and preserves everything.
  assert.throws(() => session.beginSelectConfirm(0, liveId), /already confirmed/);
  assert.throws(() => session.respondSelect(0), /already confirmed/);
  assert.equal(getSwitchSelect4(session.game, 37), 1);
  assert.equal(session.snapshot().wait, 'select');
  const idle = session.finishSelectResume(liveId);
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.ok(session.effects.some((e) => e.type === 'selectResume'));
});

test('rop4 select answers fail closed: range, identity, and empty waits', () => {
  const session = freshSession([synthMap(902, ['690a41420d'], ['00'], bankOf(86))]);
  session.loadMap(902); // 2-bar op105: indices 0..1 only (SetCurSel @0xab6fc bound)
  assert.throws(() => session.respondSelect(2), /out of range for 2 options/);
  assert.throws(() => session.respondSelect(-1), /out of range for 2 options/);
  assert.equal(session.snapshot().wait, 'select');
  assert.throws(() => session.finishSelectResume('stale-id'), /stale choice id/);
  assert.throws(() => session.beginSelectConfirm(0, 'stale-id'), /stale choice id/);
  const fresh = freshSession([synthMap(906, ['11'], ['00'], bankOf(86))]);
  fresh.loadMap(906); // inert op17 drains to idle: no select waits anywhere
  assert.equal(fresh.snapshot().wait, null);
  assert.throws(() => fresh.respondSelect(0), /not waiting for selection/);
});

test('rop4 select guard: base 100 answers drop at the 0x190 bound, observably', () => {
  // op107 [0,0,100,101,102,100]: options read real strings 101/102/100, but the
  // group base 100 puts switches at 400..402, past SetSelectSwitch's guard.
  const session = freshSession([synthMap(904, ['6b000064656664'], ['00'], bankOf(53))]);
  assert.equal(session.loadMap(904).wait, 'select');
  assert.deepEqual(session.select.options.map((o) => o.textId), [101, 102]);
  const idle = session.respondSelect(0);
  assert.equal(idle.wait, null);
  const result = session.effects.find((e) => e.type === 'selectResult');
  assert.deepEqual([result.switchIndex, result.latched], [400, false]);
  assert.equal(getSwitchSelect4(session.game, 400), 0);
});

test('rop4 select bytes: unknown strings halt instead of showing neighbours', () => {
  // op105 [10,65,99,13]: the middle option id 99 is not served (the group
  // base 13 is served); the missing OPTION text halts. The base byte itself
  // is never a string read — it is switch-only.
  const bank = bankOf(86);
  const tiny = {
    count: 3,
    entries: bank.entries.filter((e) => [65, 66, 13].includes(e.id)),
  };
  const session = freshSession([synthMap(905, ['690a41630d'], ['00'], tiny)]);
  assert.throws(() => session.loadMap(905), /unknown string 99/);
});

/** Real scene-53 F12 rig (see the F12 tests below): full positional chunk
 * table with the F12 bytes at funcs[0]; entry '00'-false opens them. */
function realF12Session917() {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const rec = scenario.byScene.get(53);
  const F = (id) => rec.functions.chunks.find((c) => c.id === id).hex;
  const chunks = [];
  for (let id = 0; id < 14; id += 1) chunks.push({ id, hex: F(id) });
  chunks[0] = { id: 0, hex: F(12) };
  return freshSession([{
    id: 917, imageId: 0, doors: [],
    functions: { count: chunks.length, chunks },
    conditions: {
      count: 2,
      chunks: [
        { id: 0, hex: '00' },
        { id: 29, hex: rec.conditions.chunks.find((c) => c.id === 29).hex },
      ],
    },
    strings: rec.strings,
  }]);
}

/** Pump ticks + dialogue advances until a dialogue/showTitle/select park, idle, or halt. */
function pumpToDialogue(session) {
  for (let i = 0; i < 400; i += 1) {
    const snap = session.snapshot();
    const w = snap.wait;
    if (w === 'dialogue' || w === 'showTitle' || w === 'select' || w === 'route') return;
    if (w === null && snap.queue.length === 0) return;
    if (w === 'itemPopup') session.dismissItemPopup();
    else session.tick();
    if (session.error) return;
  }
}

test('rop4 real F12: scene-53 chunk-12 bytes open the op107 select', () => {
  // The wall job's deliverable: with op37 (@0x8b788) and op19 (@0x8b15c
  // slot @0x87ad0) landed, the REAL scene-53 F12 bytes
  // `107(0,0,213,214,215,9) 35(29)` run to the select wait. Scaffolding:
  // entry '00'-false lands on funcs[0] (which carries the F12 bytes); the
  // remaining slots carry the scene's real chunks positionally so the real
  // C29's function references resolve (C29 refs func 11 in one arm).
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const rec = scenario.byScene.get(53);
  const F = (id) => rec.functions.chunks.find((c) => c.id === id).hex;
  const chunks = [];
  for (let id = 0; id < 14; id += 1) chunks.push({ id, hex: F(id) });
  chunks[0] = { id: 0, hex: F(12) };
  const session = freshSession([{
    id: 917, imageId: 0, doors: [],
    functions: { count: chunks.length, chunks },
    conditions: {
      count: 2,
      chunks: [
        { id: 0, hex: '00' },
        { id: 29, hex: rec.conditions.chunks.find((c) => c.id === 29).hex },
      ],
    },
    strings: rec.strings,
  }]);
  assert.equal(session.loadMap(917).wait, 'select');
  assert.deepEqual(session.select.options.map((o) => o.textId), [214, 215]);
  assert.deepEqual(session.select.options.map((o) => o.switchIndex), [36, 37]);
  assert.equal(session.select.question.textId, 213);
  assert.equal(session.select.groupBase, 9);
});

test('rop4 real F12: answer 0 takes real F7 (dialogue string 157)', () => {
  const session = realF12Session917();
  session.loadMap(917);
  session.respondSelect(0);
  assert.equal(getSwitchSelect4(session.game, 36), 1);
  assert.equal(getSwitchSelect4(session.game, 37), 0);
  pumpToDialogue(session);
  // Real C29 routes group-9 answer 0 to F7 (not the synthetic proof's F1):
  // no halt anywhere on the path.
  assert.equal(session.error, null);
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  assert.equal(snap.queue[0].id, 7);
  assert.equal(session.dialogue.textId, 157);
  const bank = bankOf(53);
  assert.equal(
    session.dialogue.rawText,
    decodeBankEntryExact(bank.entries.find((e) => e.id === 157)),
  );
});

test('rop4 timed select park (P4-C14): no clock in the VM; the box expiry reaches it as an ordinary answer', () => {
  // scene 7 F7's real op107 [10, 1, 47, 48, 49, 53]: a painted 10 s countdown, group base 53
  const session = freshSession([synthMap(901, ['6b0a012f303135'], ['00'], bankOf(7))]);
  session.loadMap(901);
  assert.equal(session.wait, 'select');
  assert.deepEqual([session.select.timerSec, session.select.stimMode], [10, 1]);
  // a clock far past the limit releases nothing: an untouched box never runs out (STimerPause(1) @0x875d4 / @0x876fc) and the
  // expiry of a highlighted one is the box's own (DrawSTimer @0x85b10-@0x85b28)
  for (let i = 0; i < 40; i += 1) session.tick(1_000_000 + i * 1000);
  assert.equal(session.wait, 'select');
  assert.equal(session.effects.filter((e) => e.type === 'selectResult').length, 0);
  assert.throws(() => session.commitSelect4(-1, session.select.id), RangeError, 'nothing highlighted is never an answer');
  // the box's answer (SetSelectOkKey @0x85f10 -> the switchWrite sink, then CloseEvtPopup -> the closed sink)
  const committed = session.commitSelect4(1, session.select.id);
  assert.deepEqual([committed.index, committed.switchIndex, committed.latched], [1, (53 << 2) + 1, true]);
  session.releaseSelect4(committed.selectId);
  assert.notEqual(session.wait, 'select');
});

test('rop4 real F12: answer 1 takes real F9 (dialogue string 170)', () => {
  const session = realF12Session917();
  session.loadMap(917);
  session.respondSelect(1);
  assert.equal(getSwitchSelect4(session.game, 37), 1);
  assert.equal(getSwitchSelect4(session.game, 36), 0);
  pumpToDialogue(session);
  // Real C29 routes group-9 answer 1 to F9: a different chunk AND a
  // different bank string than answer 0 — the branch is observable.
  assert.equal(session.error, null);
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  assert.equal(snap.queue[0].id, 9);
  assert.equal(session.dialogue.textId, 170);
  assert.notEqual(session.dialogue.textId, 157, 'the two answers take observably different branches');
  const bank = bankOf(53);
  assert.equal(
    session.dialogue.rawText,
    decodeBankEntryExact(bank.entries.find((e) => e.id === 170)),
  );
});
