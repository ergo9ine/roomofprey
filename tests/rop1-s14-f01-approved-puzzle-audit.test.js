import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as audit from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import * as puzzle from '../src/minigames/puzzle.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NATIVE = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');

// Native MiniGame_checkTouchPoint ID2 branch 0x53220..0x532a0:
// 0x53240 add r2,r3,#0x4e -> touch x <= baseX+100 (160), inclusive;
// 0x53260 add ip,r2,#0x4e -> touch y <= baseY+99 (226), inclusive;
// 0x53284/0x5328c push (baseY+113, baseX+45, 33, 14) into
// MainFrame_isPointInZone 0x4db3c, which adds width/height (0x4db4c, 0x4db5c)
// and compares inclusively: native OK zone x 105..138, y 240..254.
// Approved ROP1-B179 ends the port cell zone at the drawn grid edge x=158 and
// tests the drawn OK frame (104,239,33,14) with strict upper bounds.
test('Approved ROP1-B179 declares the native OK zone and grid right edge once', () => {
  const declared = puzzle.PUZZLE_APPROVED_ROP1_B179;
  assert.equal(declared.id, 'ROP1-B179');
  assert.equal(declared.native_cell_right, 160);
  assert.equal(declared.port_cell_right, 158);
  assert.deepEqual({ ...declared.native_confirm }, { left: 105, top: 240, right: 138, bottom: 254 });
  assert.deepEqual({ ...declared.port_confirm }, { left: 104, top: 239, right: 136, bottom: 252 });
});

test('declared points are approved corrections and an undeclared null fails closed', () => {
  const declared = puzzle.PUZZLE_APPROVED_ROP1_B179;
  const classify = audit.classifyPuzzleTouchDivergence;
  // (160,174): the native cell gate still accepts cell 6; the port rejects the
  // 2px band right of the drawn tiles (x 159..160) under ROP1-B179.
  assert.deepEqual(audit.nativePuzzleCell(160, 174), { kind: 'cell', cell: 6 });
  assert.equal(puzzle.puzzleHitFromPoint(160, 174), null);
  assert.equal(classify({ x: 160, y: 174 }, { kind: 'cell', cell: 6 }, null, declared), 'ROP1-B179');
  // (104,239): the drawn OK frame corner is outside the native zone but the
  // port confirms there.
  assert.equal(audit.nativePuzzleCell(104, 239), null);
  assert.deepEqual(puzzle.puzzleHitFromPoint(104, 239), { kind: 'confirm' });
  assert.equal(classify({ x: 104, y: 239 }, null, { kind: 'confirm' }, declared), 'ROP1-B179');
  // (137,240): native OK zone pixel one column right of the drawn frame.
  assert.deepEqual(audit.nativePuzzleCell(137, 240), { kind: 'confirm' });
  assert.equal(puzzle.puzzleHitFromPoint(137, 240), null);
  assert.equal(classify({ x: 137, y: 240 }, { kind: 'confirm' }, null, declared), 'ROP1-B179');
  // Shared points are not declared differences: both sides agree, and a null
  // the port would return at such a point is a regression, not a correction.
  assert.deepEqual(audit.nativePuzzleCell(158, 174), { kind: 'cell', cell: 5 });
  assert.deepEqual(puzzle.puzzleHitFromPoint(158, 174), { kind: 'cell', cell: 5 });
  assert.equal(classify({ x: 158, y: 174 }, { kind: 'cell', cell: 5 }, { kind: 'cell', cell: 5 }, declared), null);
  assert.throws(
    () => classify({ x: 158, y: 174 }, { kind: 'cell', cell: 5 }, null, declared),
    /Undeclared native-accepted puzzle point \(158,174\)/,
  );
  assert.throws(
    () => classify({ x: 120, y: 245 }, { kind: 'confirm' }, null, declared),
    /Undeclared native-accepted puzzle point \(120,245\)/,
  );
});

test('finite-domain audit records Approved ROP1-B179 instead of crashing', {
  skip: !existsSync(NATIVE) && 'local reviewed ARM binary is not available',
}, async () => {
  // Production path: the same audit the landing check runs. At the base it
  // threw "Cannot read properties of null (reading 'cell')" at (160,174).
  const result = await audit.runFastAudit(ROOT, { measureSource: false });
  const approved = result.checks.find((row) => row.id === 'puzzle-approved-rop1-b179');
  assert.ok(approved, 'declared-correction row must exist');
  assert.equal(approved.mismatches, 0);
  // 130 cell-gate points in the x 159..160 band (native cells 0..8) plus 140
  // OK-zone points outside the drawn frame.
  assert.equal(approved.cases, 270);
  const shared = result.checks.find((row) => row.id === 'puzzle-shared-point-moves');
  assert.ok(shared, 'shared-point parity probe must exist');
  assert.equal(shared.cases, 2);
  assert.equal(shared.mismatches, 0);
  assert.equal(result.findings.some((finding) => finding.id === 'puzzle-right-edge-clamp'), false);
  assert.equal(result.findings.some((finding) => finding.id === 'puzzle-shared-point-move'), false);
  const correction = result.approved_corrections.find((entry) => entry.id === 'ROP1-B179');
  assert.ok(correction, 'the audit must record the declared correction');
  assert.deepEqual(correction.reproduction, {
    point: { x: 160, y: 174 },
    native: { kind: 'cell', cell: 6 },
    port: null,
    native_board_after: [6, 0, 5, 1, 4, 2, 3, 7, 99],
    port_board_after: null,
  });
});
