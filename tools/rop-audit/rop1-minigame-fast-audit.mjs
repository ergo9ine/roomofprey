#!/usr/bin/env node

// Deterministic, non-browser rule comparisons against a directly reviewed ARM
// binary. This is a partial parity audit, not a claim of whole-game fidelity.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const NATIVE_SHA256 = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const DEFAULT_NATIVE = '.analysis/rop4/native/libroomofprey1.arm32';
const TOOL_ROOT = dirname(fileURLToPath(import.meta.url));
const AUDITED_ROOTS = new Set();

export function nativePuzzleCell(x, y) {
  // MiniGame_checkTouchPoint @0x53220..0x53268 admits both upper edges.
  // @0x53598..0x535cc computes 3 * (dy / 26) + dx / 26 without clamping.
  if (x >= 82 && x <= 160 && y >= 148 && y <= 226) {
    return { kind: 'cell', cell: Math.trunc((y - 148) / 26) * 3 + Math.trunc((x - 82) / 26) };
  }
  if (x >= 105 && x <= 138 && y >= 240 && y <= 254) return { kind: 'confirm' };
  return null;
}

export function nativePuzzleMove(board, cell) {
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) {
    throw new RangeError('Native out-of-board accesses require a memory-layout audit; do not invent an outcome');
  }
  // Direct control-flow translation of MiniGame_Puz_MovCheck @0x52f38.
  let other = -1;
  if (cell > 0 && board[cell - 1] === 99) {
    if (Math.trunc(cell / 3) === Math.trunc((cell - 1) / 3)) other = cell - 1;
  } else if (cell <= 7 && board[cell + 1] === 99) {
    if (Math.trunc(cell / 3) === Math.trunc((cell + 1) / 3)) other = cell + 1;
  } else if (cell > 2 && board[cell - 3] === 99) {
    other = cell - 3;
  } else if (cell <= 5 && board[cell + 3] === 99) {
    other = cell + 3;
  }
  const next = [...board];
  if (other !== -1) [next[cell], next[other]] = [next[other], next[cell]];
  return next;
}

/**
 * Classify one native-vs-port puzzle touch disagreement against the single
 * declaration exported by src/minigames/puzzle.js (Approved ROP1-B179):
 * the OK zone rectangle (native x 105..138, y 240..254 inclusive; drawn frame
 * x 104..136, y 239..252) and the grid right edge (native 160, port 158).
 * Returns the approved id when the point is exactly that declared difference.
 * A null the port returns inside its own cell grid or OK frame is a
 * regression, so this throws instead of letting the audit pass it silently;
 * the older ROP1-B102/B05 bottom-row divergence stays a plain mismatch.
 */
export function classifyPuzzleTouchDivergence(point, expected, actual, declaration) {
  if (!declaration || declaration.id !== 'ROP1-B179') {
    throw new Error('puzzle approved-correction declaration is missing');
  }
  const { x, y } = point;
  const inNativeConfirm = x >= declaration.native_confirm.left && x <= declaration.native_confirm.right
    && y >= declaration.native_confirm.top && y <= declaration.native_confirm.bottom;
  const inPortConfirm = x >= declaration.port_confirm.left && x <= declaration.port_confirm.right
    && y >= declaration.port_confirm.top && y <= declaration.port_confirm.bottom;
  if (expected?.kind === 'confirm' && actual === null && inNativeConfirm && !inPortConfirm) return declaration.id;
  if (expected === null && actual?.kind === 'confirm' && inPortConfirm && !inNativeConfirm) return declaration.id;
  if (expected?.kind === 'cell' && expected.cell <= 8 && actual === null
    && x > declaration.port_cell_right && x <= declaration.native_cell_right) return declaration.id;
  // Fail closed where this approval governs the edge: the drawn-grid right
  // band (x > 158 up to the native 160) and the OK zone rectangle. Inside the
  // port's own cell grid or OK frame a null is a regression; native's bottom
  // row (y=225) maps into the port's row 3 and is the older ROP1-B102/B05
  // divergence, so that stays a plain mismatch.
  const nativeDefined = expected?.kind === 'confirm' || (expected?.kind === 'cell' && expected.cell <= 8);
  if (nativeDefined && actual === null) {
    const insidePortCellGrid = expected.kind === 'cell'
      && x >= declaration.port_cell_left && x <= declaration.port_cell_right
      && y >= declaration.port_cell_top && y <= declaration.port_cell_bottom;
    if (insidePortCellGrid || (expected.kind === 'confirm' && inPortConfirm)) {
      throw new Error(`Undeclared native-accepted puzzle point (${x},${y}) rejected by the port: native ${JSON.stringify(expected)}; declare an approved correction or fix the port`);
    }
  }
  return null;
}

function arrayEqual(a, b) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function readReviewedNative(bytes) {
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== NATIVE_SHA256) throw new Error(`Unreviewed native binary ${sha256}; derive the oracle again before accepting it`);
  if (bytes.toString('hex', 0, 6) !== '7f454c460101' || bytes.readUInt16LE(18) !== 40) {
    throw new Error('Expected a little-endian ARM ELF32');
  }
  const segments = [];
  const phoff = bytes.readUInt32LE(28);
  const stride = bytes.readUInt16LE(42);
  for (let index = 0; index < bytes.readUInt16LE(44); index += 1) {
    const entry = phoff + index * stride;
    if (bytes.readUInt32LE(entry) === 1) {
      segments.push({ offset: bytes.readUInt32LE(entry + 4), va: bytes.readUInt32LE(entry + 8), size: bytes.readUInt32LE(entry + 16) });
    }
  }
  const read = (va, length) => {
    const segment = segments.find((s) => va >= s.va && va + length <= s.va + s.size);
    if (!segment) throw new Error(`Native range 0x${va.toString(16)}+${length} is not file-backed`);
    const offset = segment.offset + va - segment.va;
    return bytes.subarray(offset, offset + length);
  };
  return { sha256, read };
}

function fingerprint(root) {
  const run = spawnSync(process.execPath, [resolve(TOOL_ROOT, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  });
  if (run.status !== 0) throw new Error(`Source fingerprint failed: ${run.stderr || run.error || run.status}`);
  return JSON.parse(run.stdout);
}

export async function runFastAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  // Node caches transitive ESM imports. A second run in this process could
  // fingerprint changed files while exercising the previous module objects.
  if (AUDITED_ROOTS.has(root)) throw new Error('Use a fresh process for each audit of the same root; cached modules are not fresh evidence');
  const started = performance.now();
  const before = measureSource ? fingerprint(root) : null;
  const native = readReviewedNative(readFileSync(resolve(root, DEFAULT_NATIVE)));
  AUDITED_ROOTS.add(root);
  const [rules, constants, puzzle, inputs] = await Promise.all([
    'src/packs/rop1/domain/minigames/session.js', 'src/packs/rop1/domain/minigames/constants.js', 'src/packs/rop1/domain/minigames/puzzle.js', 'src/packs/rop1/domain/minigames/input.js',
  ].map((file) => import(pathToFileURL(resolve(root, file)).href)));
  const checks = [];
  const findings = [];
  const approvedCorrections = [];
  const check = (id, scope, evidence) => {
    const row = { id, scope, native_evidence: evidence, cases: 0, mismatches: 0, examples: [] };
    checks.push(row);
    return (matches, example) => {
      row.cases += 1;
      if (!matches) {
        row.mismatches += 1;
        if (row.examples.length < 3) row.examples.push(example());
      }
    };
  };
  const make = (id) => {
    const session = rules.createMiniGame(id);
    session.dispatch({ type: 'confirm' });
    return session;
  };

  const flags = [...native.read(0x6e6a4, 7)];
  const flagCheck = check('success-flags', 'All seven native table entries', 'MINIGAME_SUC_SWITCH @0x6e6a4');
  flags.forEach((flag, id) => flagCheck(constants.successFlagFor(id, 'success') === flag,
    () => ({ id, expected: flag, actual: constants.successFlagFor(id, 'success') })));

  const breakThresholds = [...native.read(0x6e66c, 3)];
  const wallMotion = check('wall-motion', 'All valid hit counters 0..15', 'MiniGame_Break_getWallMotion @0x52840; BREAK_CNT @0x6e66c');
  for (let count = 0; count <= 15; count += 1) {
    const expected = 1 + breakThresholds.filter((threshold) => count > threshold).length;
    wallMotion(constants.breakMotion(count) === expected, () => ({ count, expected, actual: constants.breakMotion(count) }));
  }
  const wall = check('wall-hit', '6 selected regions x 16 counters x 32 peer broken/unbroken equivalence classes; after input and process, not phase timing',
    'MiniGame_Process @0x53c48..0x53c7c; MiniGame_KeyProc @0x54994..0x549bc caps at BREAK_CNT[2]+1 (15)');
  for (let index = 0; index < 6; index += 1) {
    for (let count = 0; count <= 15; count += 1) {
      for (let mask = 0; mask < 32; mask += 1) {
        const session = make(0);
        let bit = 0;
        session.counters = Array.from({ length: 6 }, (_, cell) => cell === index ? count : ((mask >> bit++) & 1) * 15);
        const expected = [...session.counters];
        expected[index] = Math.min(15, count + 1);
        const expectedPopup = expected.every((value) => value === 15) ? 2 : -1;
        session.dispatch({ type: 'hit', index });
        wall(arrayEqual(session.counters, expected) && session.popup === expectedPopup,
          () => ({ index, count, mask, expected, expectedPopup, actual: session.snapshot() }));
      }
    }
  }

  const heatTable = native.read(0x6e620, 40);
  const heatThresholds = [1, 2, 3].map((index) => Number(heatTable.readBigInt64LE(index * 8)));
  const heatCheck = check('steam-motion', 'Every integer heat value 0..4000 ms', 'MiniGame_Dry_getBackMotion @0x5288c; DRY_RELEASE_TIME @0x6e620');
  for (let heat = 0; heat <= 4000; heat += 1) {
    const expected = heatThresholds.filter((value) => heat >= value).length - 1;
    heatCheck(constants.dryStage(heat) === expected, () => ({ heat, expected, actual: constants.dryStage(heat) }));
  }
  const dryIndices = [...native.read(0x6e618, 4)];
  const steam = check('steam-win-stages', 'All 4^6 render-stage combinations; does not prove frame scheduling',
    'MiniGame_Process @0x53cd4..0x53d38, @0x53e9c; DRY_CHECK_IDX @0x6e618');
  for (let mask = 0; mask < 4096; mask += 1) {
    const session = make(1);
    session.heat = Array.from({ length: 6 }, (_, index) => [0, ...heatThresholds][(mask >> (index * 2)) & 3]);
    const expectedPopup = dryIndices.every((index) => ((mask >> (index * 2)) & 3) === 3) ? 2 : -1;
    session.didRender();
    steam(session.popup === expectedPopup, () => ({ mask, expectedPopup, actual: session.snapshot() }));
  }

  const puzzleSuccess = check('puzzle-answer', 'All 9! valid board permutations, including unreachable parity',
    'MiniGame_Puz_SucCheck @0x52930..0x52970: eight strictly increasing signed-byte comparisons');
  const puzzleMoves = check('puzzle-moves', 'Every cell action on all 9! board permutations',
    'MiniGame_Puz_MovCheck @0x52f38..0x53030; MiniGame_Puz_change @0x52ef0');
  const board = [0, 1, 2, 3, 4, 5, 6, 7, 99];
  const puzzleSession = make(2);
  let permutations = 0;
  let reachable = 0;
  const visitBoard = () => {
    permutations += 1;
    let inversions = 0;
    for (let a = 0; a < 9; a += 1) {
      for (let b = a + 1; b < 9; b += 1) if (board[a] !== 99 && board[b] !== 99 && board[a] > board[b]) inversions += 1;
    }
    if (inversions % 2 === 0) reachable += 1;
    for (let cell = 0; cell < 9; cell += 1) {
      const expected = nativePuzzleMove(board, cell);
      puzzleSession.board = [...board];
      puzzleSession.popup = -1;
      puzzleSession.effects = [];
      puzzleSession.dispatch({ type: 'move', cell });
      puzzleMoves(arrayEqual(puzzleSession.board, expected) && puzzleSession.popup === -1,
        () => ({ board: [...board], cell, expected, actual: puzzleSession.snapshot() }));
    }
    const expectedPopup = board.slice(0, 8).every((value, index) => value < board[index + 1]) ? 2 : 3;
    puzzleSession.board = [...board];
    puzzleSession.popup = -1;
    puzzleSession.effects = [];
    puzzleSession.dispatch({ type: 'confirm' });
    puzzleSuccess(puzzleSession.popup === expectedPopup, () => ({ board: [...board], expectedPopup, actual: puzzleSession.popup }));
  };
  const permute = (from) => {
    if (from === board.length) return visitBoard();
    for (let index = from; index < board.length; index += 1) {
      [board[from], board[index]] = [board[index], board[from]];
      permute(from + 1);
      [board[from], board[index]] = [board[index], board[from]];
    }
  };
  permute(0);

  const approved = check('puzzle-approved-rop1-b179',
    'Every logical point whose native/port disagreement is exactly the Approved ROP1-B179 geometry; declared corrections, not mismatches',
    'src/minigames/puzzle.js PUZZLE_APPROVED_ROP1_B179; MiniGame_checkTouchPoint @0x53220..0x532a0 + MainFrame_isPointInZone @0x4db3c');
  const declared = puzzle.PUZZLE_APPROVED_ROP1_B179;
  const declaredExamples = [];
  const touch = check('puzzle-screen-touch', 'All 240 x 400 integer logical-screen points; Approved ROP1-B179 points are declared corrections',
    'MiniGame_checkTouchPoint @0x53220..0x532a0 and @0x53598..0x535cc');
  let nativeOutOfBoard = 0;
  let definedCellMappingDifferences = 0;
  for (let y = 0; y < 400; y += 1) {
    for (let x = 0; x < 240; x += 1) {
      const expected = nativePuzzleCell(x, y);
      const actual = puzzle.puzzleHitFromPoint(x, y);
      if (expected?.kind === 'cell' && expected.cell > 8) nativeOutOfBoard += 1;
      let matches = JSON.stringify(expected) === JSON.stringify(actual);
      if (!matches) {
        // Approved ROP1-B179 moves the drawn OK frame and ends the cell zone at
        // the drawn grid edge; an undeclared null still throws here.
        const approvedId = classifyPuzzleTouchDivergence({ x, y }, expected, actual, declared);
        if (approvedId) {
          approved(true, () => ({ x, y, expected, actual }));
          if (declaredExamples.length < 3) declaredExamples.push({ x, y, expected, actual });
          matches = true;
        }
      }
      if (!matches && expected?.kind === 'cell' && expected.cell <= 8) definedCellMappingDifferences += 1;
      touch(matches, () => ({ x, y, expected, actual }));
    }
  }
  const reproPoint = { x: 160, y: 174 };
  const nativeHit = nativePuzzleCell(reproPoint.x, reproPoint.y);
  const portHit = puzzle.puzzleHitFromPoint(reproPoint.x, reproPoint.y);
  // ELF symbol PUZ_ARR is nine bytes at VA 0x6e654.
  const originalBoard = [...native.read(0x6e654, 9)];
  if (!arrayEqual(originalBoard, [6, 0, 5, 1, 4, 2, 3, 7, 99])) {
    throw new Error(`Unreviewed initial puzzle table: ${originalBoard}`);
  }
  // The former 'puzzle-right-edge-clamp' finding compared this point by
  // dispatching the clamped port cell; Approved ROP1-B179 ends the cell zone
  // at the drawn grid edge (158), so the native-only point is a declared
  // correction instead of a finding (and must not crash the audit).
  const declaredAtRepro = classifyPuzzleTouchDivergence(reproPoint, nativeHit, portHit, declared);
  if (declaredAtRepro !== declared.id) {
    throw new Error(`Puzzle repro point ${JSON.stringify(reproPoint)} is no longer the declared ${declared.id} correction`);
  }
  approvedCorrections.push({
    id: declaredAtRepro,
    source: 'src/minigames/puzzle.js PUZZLE_APPROVED_ROP1_B179',
    native_cell_right: declared.native_cell_right,
    port_cell_right: declared.port_cell_right,
    native_confirm: { ...declared.native_confirm },
    port_confirm: { ...declared.port_confirm },
    points: checks.find((row) => row.id === 'puzzle-approved-rop1-b179').cases,
    examples: declaredExamples,
    reproduction: {
      point: reproPoint,
      native: nativeHit,
      port: portHit,
      native_board_after: nativePuzzleMove(originalBoard, nativeHit.cell),
      port_board_after: null,
    },
  });

  // The right-edge family stays covered by a real native-vs-port parity probe
  // on points both sides accept: the last drawn column and an interior cell.
  const shared = check('puzzle-shared-point-moves',
    'Last drawn column (158,174) and interior (140,180): same cell and same board after one move',
    'MiniGame_checkTouchPoint @0x53220..0x53268; MiniGame_Puz_MovCheck @0x52f38..0x53030');
  for (const point of [{ x: 158, y: 174 }, { x: 140, y: 180 }]) {
    const sharedNative = nativePuzzleCell(point.x, point.y);
    const sharedPort = puzzle.puzzleHitFromPoint(point.x, point.y);
    const valid = sharedNative?.kind === 'cell' && sharedNative.cell <= 8
      && sharedPort?.kind === 'cell' && sharedPort.cell === sharedNative.cell;
    let portAfter = null;
    let nativeAfter = null;
    if (valid) {
      const session = make(2);
      session.dispatch({ type: 'move', cell: sharedPort.cell });
      portAfter = [...session.board];
      nativeAfter = nativePuzzleMove(originalBoard, sharedNative.cell);
    }
    const matches = valid && arrayEqual(portAfter, nativeAfter);
    shared(matches, () => ({ point, native: sharedNative, port: sharedPort, native_after: nativeAfter, port_after: portAfter }));
    if (!matches) {
      findings.push({
        id: 'puzzle-shared-point-move', severity: 'minor', minigame_id: 2,
        title_ko: '슬라이딩 퍼즐이 양쪽이 모두 받아들이는 지점에서 원본과 다른 칸을 움직임',
        reproduction: { point, native: sharedNative, port: sharedPort, native_after: nativeAfter, port_after: portAfter },
      });
    }
  }

  const slate = check('slate-clamp', 'Every integer axis position on all 3 layers x deltas -3,-1,0,1,3; port-provided limits, not native geometry',
    'MiniGame_Sla_MoveCurX @0x5297c; MiniGame_Sla_MoveCurY @0x529ec');
  for (let layer = 0; layer < 3; layer += 1) {
    for (const axis of ['x', 'y']) {
      const session = make(3);
      const limit = session.limits[layer][axis];
      for (let position = 0; position <= limit; position += 1) {
        for (const delta of [-3, -1, 0, 1, 3]) {
          session.positions[layer][axis] = position;
          session.dispatch({ type: 'slateMove', layer, [axis === 'x' ? 'dx' : 'dy']: delta });
          const expected = position + delta < 0 ? 0 : position + delta > limit ? limit : position + delta;
          slate(session.positions[layer][axis] === expected,
            () => ({ layer, axis, position, delta, expected, actual: session.positions[layer][axis] }));
        }
      }
    }
  }

  const lockAnswers = [0x6e670, 0x6e674, 0x6e678].map((va) => [...native.read(va, 3)]);
  const lock = check('lock-answers', 'All 1000 codes for each of IDs 4,5,6 (3000)',
    'MiniGame_Lock_Suc @0x52a5c..0x52b1c; LOCK_ANSWER_1/2/3 @0x6e670/74/78');
  const lockMove = check('lock-digit-transition', 'Every code x 3 columns x up/down for IDs 4,5,6',
    'MiniGame_Lock_ReleaseTouch @0x52b38..0x52be8: +/-1 modulo 10');
  for (let id = 4; id <= 6; id += 1) {
    const session = make(id);
    for (let number = 0; number < 1000; number += 1) {
      const digits = [Math.trunc(number / 100), Math.trunc(number / 10) % 10, number % 10];
      const expectedPopup = arrayEqual(digits, lockAnswers[id - 4]) ? 2 : 3;
      session.popup = -1;
      session.digits = [...digits];
      session.effects = [];
      session.dispatch({ type: 'confirm' });
      lock(session.popup === expectedPopup, () => ({ id, digits, expectedPopup, actual: session.popup }));
      for (let index = 0; index < 3; index += 1) {
        for (const dir of ['up', 'down']) {
          session.popup = -1;
          session.digits = [...digits];
          session.effects = [];
          session.dispatch({ type: 'digit', index, dir });
          const expected = [...digits];
          expected[index] = (digits[index] + (dir === 'up' ? 1 : 9)) % 10;
          lockMove(arrayEqual(session.digits, expected), () => ({ id, digits, index, dir, expected, actual: session.digits }));
        }
      }
    }
  }
  // S24-06: host mapping (approved host keyboard). The APK MiniGame_KeyProc
  // 0x548b0..0x548d0 maps ASCII '1'..'9' to cells 0..8, drawn with cell 0
  // top-left (PUZ_X 0x6e660). The port maps browser Digit/Numpad codes by
  // PC-numpad position (7/8/9 top row, 1/2/3 bottom), so a certified
  // native digit is translated to the adapter digit of the same cell at the
  // one call site, as in rop1-native-cycle-review.mjs (declared, self-inverse).
  const keyCheck = check('puzzle-number-keys', 'Native ASCII 1..9 -> cells 0..8 (S24-06 host digits)', 'MiniGame_KeyProc @0x548b0..0x548d0');
  for (let digit = 1; digit <= 9; digit += 1) {
    const nativeCell = digit - 1;
    const hostDigit = ((2 - Math.floor(nativeCell / 3)) * 3 + (nativeCell % 3)) + 1;
    const actual = inputs.puzzleKeyAction({ key: String(hostDigit) });
    keyCheck(actual?.kind === 'cell' && actual.cell === nativeCell, () => ({ digit, nativeCell, hostDigit, actual }));
  }
  const after = measureSource ? fingerprint(root) : null;
  const sourceStable = Boolean(before && after && before.fingerprint === after.fingerprint);
  return {
    schema_version: 1,
    audit_kind: 'rop1-minigame-native-derived-finite-domains',
    status: !sourceStable ? 'INCOMPLETE' : checks.some((row) => row.mismatches > 0) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after,
    native_binary: DEFAULT_NATIVE, native_sha256: native.sha256,
    runner_sha256: createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
    fingerprint_tool_sha256: createHash('sha256').update(readFileSync(resolve(TOOL_ROOT, 'source-fingerprint.mjs'))).digest('hex'),
    oracle_kind: 'independent ARM control-flow transcription and native data bytes; not native CPU execution',
    state_seeding: 'synthetic exhaustive rule fixtures, not end-to-end player routes',
    duration_ms: Math.round(performance.now() - started),
    puzzle_permutations: permutations, puzzle_reachable_permutations: reachable,
    cases: checks.reduce((sum, row) => sum + row.cases, 0),
    mismatches: checks.reduce((sum, row) => sum + row.mismatches, 0),
    puzzle_defined_cell_mapping_differences: definedCellMappingDifferences,
    approved_corrections: approvedCorrections,
    checks, findings,
    not_checked: [
      'Native CPU execution, actual pixels and font rasterization, audio, DOM event ordering, time/frame scheduling and host/VM return paths',
      'Steam hold/keyup/grace/decay lifecycle and slate acceleration/touch geometry',
      `${nativeOutOfBoard} puzzle edge coordinates dispatch indices outside 0..8 natively; subsequent native memory effects are not emulated`,
      'Fractional CSS-scaled pointer coordinates and non-default logical screen sizes',
    ],
  };
}

async function main() {
  let root = process.cwd();
  let output;
  const args = process.argv.slice(2);
  for (let index = 0; index < args.length; index += 1) {
    if (!['--root', '--output'].includes(args[index]) || !args[index + 1]) throw new Error('usage: rop1-minigame-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[index++];
    if (option === '--root') root = resolve(args[index]);
    else output = resolve(args[index]);
  }
  const report = await runFastAudit(root);
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json);
  process.exitCode = report.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 2; });
}
