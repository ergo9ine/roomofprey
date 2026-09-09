/** P6-AS step-4 proofs: the (offset,lock) settlement holds on every chapter
 *  entry (AV3a DEFECT 1, AV3a-gate6-routes.md section 4).
 *
 *  Settled from the bytes this step: NO scene/menu/chapter path stores
 *  [Event+4]/[Event+8] (StartGame @0x177784, goal arm @0x176408, IngameClose
 *  @0x15e13c, ExitEvent @0x15f324, ChangeMap @0x15f2f8, RunMapFirstScript
 *  @0x177a28, RunEventScript @0x17799c + tail @0x177964, LoadIngameState
 *  case-5, Load @0x19c920 — every one verified storeless), so startEpisode
 *  resets nothing and RunMapFirstScript clears the slot ONLY (@0x177a4e);
 *  chapters self-clear via op74 (SetScriptOffset(off,0) @0x14a382-84); op73
 *  locks (r2=#1 @0x14a3f0); op235/236 re-arm the record band while unlocked
 *  (@0x1764ae-@0x1764c6). The first fire of a chapter goes through the armed
 *  slot (RAW @0x177a42-44) and is therefore immune to a stale lock; the
 *  1010..1103 ladder carries NO row whose +8 is 68003, so a first-fire of
 *  68003 is unconditionally wrong (68003 only ever fires as a band-fire
 *  inside row 119's own play).
 *
 *  Counting rules for the row-231 gate case (AV3a section 5 verbatim):
 *  blocks = distinct crossState().path targets (cross-log blocks); lines =
 *  k:'print' events carrying Hangul; taps = wait-answering player verbs
 *  (advanceText + answerChoice + popup resolves — field taps are drive
 *  inputs, counted separately); frames = loop.tick() calls from the start.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

async function boot() {
  return createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
}

function newLoop(b) {
  return createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
}

// SLM resolution by CARRIED uid (u16@+0x0e — AR-routes2 section 1 / AV3a
// section 7: identity-to-311-then-i+1, so 1_<n>.bin is NOT field n past 311;
// uid 322 lives in 1_321.bin). loadFieldBytes refuses a uid mismatch by name.
const SLM_BY_UID = new Map();
{
  const dir = path.join(ASSETS6, 'blobs', 'slm.png');
  for (const f of fs.readdirSync(dir)) {
    if (!/^1_\d+\.bin$/.test(f)) continue;
    const raw = fs.readFileSync(path.join(dir, f));
    if (raw.length > 0x10) SLM_BY_UID.set(raw.readUInt16LE(0x0e), new Uint8Array(raw));
  }
}

const hasHangul = (t) => typeof t === 'string' && [...t].some((ch) => {
  const c = ch.codePointAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
});

async function type0Rows() {
  const b = await boot();
  const loop = newLoop(b);
  const rows = [];
  for (let i = 0; i < 278; i += 1) {
    const r = loop.epiGoalRow(i);
    assert.equal(r.refusal, undefined, `SET_16 row ${i} must read`);
    if (r.type === 0) rows.push([i, r.firstScript]);
  }
  return rows;
}

test('firstscript: every type-0 row fires its own +8 from a fresh session (never 68003)', async () => {
  const rows = await type0Rows();
  assert.equal(rows.length, 94, 'SET_16 carries 94 type-0 rows');
  for (const [idx, expected] of rows) {
    assert.notEqual(expected, 68003, `row ${idx}: no +8 in the ladder is 68003`);
    const b = await boot();
    const loop = newLoop(b);
    const se = loop.startEpisode({ goalIdx: idx });
    assert.equal(se.refusal, null, `row ${idx}: startEpisode refuses: ${se.refusal}`);
    const lf = loop.loadFieldBytes(SLM_BY_UID.get(0), 0);
    assert.equal(lf.refusal, undefined, `row ${idx}: field 0 refuses: ${lf.refusal}`);
    const mf = loop.mapFirstScript();
    assert.equal(mf.refusal, undefined, `row ${idx}: mapFirstScript refuses: ${mf.refusal}`);
    assert.equal(mf.fired, expected, `row ${idx}: first fire ${mf.fired} is not its own +8 ${expected}`);
    assert.notEqual(mf.fired, 68003, `row ${idx}: first fire hijacked to 68003`);
  }
});

test('firstscript: the same 94 first-fires in sequence in one session (+8 order)', async () => {
  const rows = (await type0Rows()).sort((a, b) => a[1] - b[1]);
  const b = await boot();
  const loop = newLoop(b);
  const lf = loop.loadFieldBytes(SLM_BY_UID.get(0), 0);
  assert.equal(lf.refusal, undefined, `field 0 refuses: ${lf.refusal}`);
  for (const [idx, expected] of rows) {
    const se = loop.startEpisode({ goalIdx: idx });
    assert.equal(se.refusal, null, `row ${idx}: startEpisode refuses: ${se.refusal}`);
    const mf = loop.mapFirstScript();
    assert.equal(mf.refusal, undefined, `row ${idx}: mapFirstScript refuses: ${mf.refusal}`);
    assert.equal(mf.fired, expected, `row ${idx}: sequential first fire ${mf.fired} is not its own +8 ${expected}`);
    assert.notEqual(mf.fired, 68003, `row ${idx}: sequential first fire hijacked to 68003`);
  }
});

test('firstscript: row 231 reaches ending 311003 (18 blocks / 101 lines / 105 taps / 1403 frames)', async () => {
  const b = await boot();
  const loop = newLoop(b);
  loop.startEpisode({ goalIdx: 231 });
  loop.loadFieldBytes(SLM_BY_UID.get(0), 0);
  loop.mapFirstScript();
  const seenObjects = new Set();
  let frames = 0;
  let waitTaps = 0;
  let fieldTaps = 0;
  let hangulLines = 0;
  let r = null;
  for (let i = 0; i < 60000; i += 1) {
    r = loop.tick();
    frames += 1;
    for (const e of loop.events()) {
      if (e.k === 'map') {
        const bb = SLM_BY_UID.get(e.args?.[0]);
        if (bb) loop.loadFieldBytes(bb, e.args?.[0]);
      }
      if (e.k === 'print' && hasHangul(e.text)) hangulLines += 1;
    }
    const waits = loop.waits();
    if (waits.includes('choice')) { loop.answerChoice(0); waitTaps += 1; }
    if (waits.includes('text')) { loop.advanceText(); waitTaps += 1; }
    else if (waits.includes('printpopup')) { loop.resolvePrintPopup(); waitTaps += 1; }
    else if (waits.includes('itempop')) { loop.closePopup(); waitTaps += 1; }
    assert.notEqual(r.status, 'seam', `row 231 must take zero verdicts (parked at frame ${frames})`);
    assert.notEqual(r.status, 'refused', `row 231 must never refuse (at frame ${frames})`);
    if (r.status === 'done') {
      if (loop.block === 311003) break;
      const fs2 = loop.fieldState();
      assert.equal(fs2.loaded, true, `row 231: done with no field at frame ${frames}`);
      const tap = fs2.objects
        .filter((x) => !seenObjects.has(`${fs2.fieldNo}:${x.uid}`))
        .sort((x, y) => x.uid - y.uid)[0];
      if (!tap) {
        const mh = loop.mapFirstScript();
        assert.equal(mh.refusal, undefined, `row 231: drained re-fire refuses: ${mh.refusal}`);
        continue;
      }
      seenObjects.add(`${fs2.fieldNo}:${tap.uid}`);
      const ft = loop.fieldTap({ objectId: tap.uid });
      fieldTaps += 1;
      assert.equal(ft.refusal, undefined, `row 231: field tap refuses: ${ft.refusal}`);
    }
  }
  assert.equal(loop.block, 311003, 'row 231 ends at 311003');
  const targets = loop.crossState().path.map((s) => Number(s.slice(s.lastIndexOf(':') + 1)));
  assert.deepEqual(
    [...new Set(targets)].sort((x, y) => x - y),
    [1090, 307000, 307005, 307006, 307020, 307030, 307040, 307050, 307060, 307070,
      308000, 309000, 309003, 309004, 309005, 310000, 311000, 311003],
    'row 231 visits exactly the gate 18 blocks',
  );
  assert.equal(hangulLines, 101, `row 231 publishes 101 Hangul lines (${hangulLines})`);
  assert.equal(waitTaps, 105, `row 231 answers 105 wait taps (${waitTaps}; field taps ${fieldTaps} separate)`);
  // [p6-AO step b] 1004, not round-9's 1002: block 309005's op248
  // (chunk 280, cmdIdx 42 of 47, unconditional — the block carries no
  // 10/11/3/4/5/6/7 gate or chain op at all) flipped from O248
  // SetIngameState-sync (HEAD vm.js case @0x14a540) to T248
  // ReturnScriptCosData costume-NET park (T16 send @0x19a816 + 'costume'
  // waiter, loop net-pump released): one park/release round-trip = +2
  // frames. Same 18 blocks / 101 lines / 105 taps — timing only.
  // [p6-VD] 1004 -> 1296, timing only (same blocks/lines/taps): the row
  // crosses 10 op121 waits of 1 s and 1 of 2 s (operand = SECONDS, SetDelayT
  // @0x1b061c x1000: 31 / 61 polls of the 33 ms clock instead of 1 -> +10 x 30
  // + 60 = +360) and 68 op120 waits (ProcDelayFrm @0x1b0774: N polls, not
  // N+1 -> -68): 1004 + 360 - 68 = 1296.
  // [p6-FAN] gap 5: +107 (blocks/lines/taps UNCHANGED: 18 / 101 / 105): the
  // row crosses 24 cover parks (op167/168 wait leg @0x19881a pre-step poll):
  // 131 cover-wait ticks instead of 24 same-tick releases: 131 - 24 = +107.
  // [p6-INT6] merge: composed 1296 + 107 = 1403 (VD ticks + FAN cover holds;
  // measured on this tree: 24 cover parks / 131 cover ticks).
  assert.equal(frames, 1403, `row 231 runs 1403 frames from its start (${frames})`);
  assert.equal(loop.crossState().staleFires, 0, 'row 231 fires no stale leg');
});
