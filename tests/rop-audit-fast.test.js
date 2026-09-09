import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  nativePuzzleCell,
  nativePuzzleMove,
  readReviewedNative,
  runFastAudit,
} from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NATIVE = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');

test('native-derived touch oracle preserves inclusive, unclamped edges', () => {
  assert.deepEqual(nativePuzzleCell(82, 148), { kind: 'cell', cell: 0 });
  assert.deepEqual(nativePuzzleCell(159, 173), { kind: 'cell', cell: 2 });
  assert.deepEqual(nativePuzzleCell(160, 173), { kind: 'cell', cell: 3 });
  assert.deepEqual(nativePuzzleCell(160, 174), { kind: 'cell', cell: 6 });
  assert.deepEqual(nativePuzzleCell(82, 226), { kind: 'cell', cell: 9 });
  assert.deepEqual(nativePuzzleCell(160, 226), { kind: 'cell', cell: 12 });
  for (const point of [[81, 148], [82, 147], [161, 148], [82, 227]]) {
    assert.equal(nativePuzzleCell(...point), null);
  }
  assert.deepEqual(nativePuzzleCell(105, 240), { kind: 'confirm' });
  assert.deepEqual(nativePuzzleCell(138, 254), { kind: 'confirm' });
  assert.equal(nativePuzzleCell(139, 254), null);
  assert.equal(nativePuzzleCell(138, 255), null);
});

test('native-derived move oracle has no row wrapping and does not mutate its input', () => {
  const board = [6, 0, 5, 1, 4, 2, 3, 7, 99];
  assert.deepEqual(nativePuzzleMove(board, 6), board);
  assert.deepEqual(nativePuzzleMove(board, 5), [6, 0, 5, 1, 4, 99, 3, 7, 2]);
  assert.deepEqual(nativePuzzleMove(board, 7), [6, 0, 5, 1, 4, 2, 3, 99, 7]);
  assert.deepEqual(board, [6, 0, 5, 1, 4, 2, 3, 7, 99]);
  const wrapped = [0, 1, 99, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(nativePuzzleMove(wrapped, 3), wrapped);
  for (const cell of [-1, 9, 12, 1.5]) {
    assert.throws(() => nativePuzzleMove(board, cell), /memory-layout audit/);
  }
});

test('an unreviewed binary cannot silently reuse the reviewed oracle', () => {
  assert.throws(() => readReviewedNative(Buffer.alloc(1024)), /Unreviewed native binary/);
});

test('finite-domain audit enumerates every declared case without claiming complete parity', {
  skip: !existsSync(NATIVE) && 'local reviewed ARM binary is not available',
}, async () => {
  // No source certification in this fixture-level test: a live unrelated editor
  // must not make a deterministic rule test flaky. The CLI measures both ends.
  const result = await runFastAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.source_after, null);
  assert.equal(result.puzzle_permutations, 362880);
  assert.equal(result.puzzle_reachable_permutations, 181440);
  const checks = Object.fromEntries(result.checks.map((check) => [check.id, check]));
  assert.equal(checks['puzzle-answer'].cases, 362880);
  assert.equal(checks['puzzle-moves'].cases, 3265920);
  assert.equal(checks['puzzle-screen-touch'].cases, 96000);
  assert.equal(checks['steam-win-stages'].cases, 4096);
  assert.equal(checks['lock-answers'].cases, 3000);
  assert.equal(checks['lock-digit-transition'].cases, 18000);
  assert.equal(result.cases, result.checks.reduce((sum, check) => sum + check.cases, 0));
  assert.equal(result.mismatches, result.checks.reduce((sum, check) => sum + check.mismatches, 0));
  assert.ok(result.not_checked.length > 0);
  assert.match(result.runner_sha256, /^[0-9a-f]{64}$/);
  // Findings may legitimately change after a game fix; do not pin a known
  // game bug as a permanent test requirement. The oracle edges are pinned above.
  await assert.rejects(runFastAudit(ROOT, { measureSource: false }), /fresh process/);
});
