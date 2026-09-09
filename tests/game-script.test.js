/** Bounded native script decoder tests (decoder only, no execution semantics). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BinaryReader } from '../src/core/binary.js';
import {
  Token,
  parseScript,
  decodeFunctions,
  decodeFunctionChunk,
  decodeConditions,
  parseConditionChunk,
  functionWidth,
  conditionWidth,
  ScriptDecodeError,
  UnsupportedOpcodeError,
  FUNCTION_WIDTHS,
  CONDITION_WIDTHS,
  FUNCTION_OPCODE_MAX,
  CONDITION_CODE_MAX,
  SCRIPT_CUMULATIVE_LIMIT,
  MAX_CONDITION_DEPTH,
  MAX_CONDITION_NODES,
  BRANCH_MARKER,
} from '../src/game/script.js';

const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const ops = (list) => list.map((i) => Array.from(i.operands));

test('opcode width tables are exact and complete', () => {
  assert.equal(FUNCTION_WIDTHS.length, 60);
  assert.equal(CONDITION_WIDTHS.length, 16);
  assert.deepEqual(Array.from(FUNCTION_WIDTHS), [
    2, 4, 4, 5, 0, 1, 4, 4, 0, 0,
    1, 2, 1, 3, 1, 2, 0, 2, 1, 1,
    1, 2, 1, 1, 3, 1, 1, 0, 0, 0,
    2, 6, 1, 3, 1, 3, 2, 2, 1, 1,
    0, 1, 0, 0, 5, 2, 1, 2, 1, 1,
    7, 5, 1, 2, 1, 2, 2, 2, 2, 2,
  ]);
  assert.deepEqual(Array.from(CONDITION_WIDTHS), [2, 2, 3, 7, 2, 2, 1, 1, 1, 1, 2, 3, 3, 1, 1, 0]);
  assert.equal(functionWidth(0, {}), 2);
  assert.equal(functionWidth(59, {}), 2);
  assert.equal(conditionWidth(0, {}), 2);
  assert.equal(conditionWidth(15, {}), 0);
  assert.throws(() => functionWidth(60, {}), UnsupportedOpcodeError);
  assert.throws(() => functionWidth(-1, {}), UnsupportedOpcodeError);
  assert.throws(() => conditionWidth(16, {}), UnsupportedOpcodeError);
  assert.ok(new UnsupportedOpcodeError({ kind: 'function' }) instanceof ScriptDecodeError);
  assert.ok(new ScriptDecodeError() instanceof RangeError);
});

test('Token is a bounds-checked unsigned byte cursor', () => {
  const token = new Token(Uint8Array.of(0xff, 0x80, 0x00), 'probe');
  assert.equal(token.current, 0);
  assert.equal(token.end, 3);
  assert.equal(token.isEnd(), false);
  assert.equal(token.getByte(), 255);
  assert.equal(token.getUint8(), 128);
  assert.deepEqual(Array.from(token.get(1)), [0]);
  assert.equal(token.isEnd(), true);
  assert.equal(token.getPos(), 3);
  assert.throws(() => token.getByte(), RangeError);
  assert.throws(() => token.get(1), RangeError);

  token.setOffset(1, 2);
  assert.equal(token.current, 1);
  assert.equal(token.end, 2);
  assert.equal(token.remaining, 1);
  token.setStartOffset(0);
  assert.equal(token.current, 0);
  assert.equal(token.end, 2);
  assert.throws(() => token.setOffset(2, 1), RangeError);
  assert.throws(() => token.setOffset(0, 99), RangeError);
  assert.throws(() => token.setOffset(-1, 1), RangeError);
  assert.throws(() => token.setStartOffset(99), RangeError);
  assert.throws(() => new Token([1, 2, 3]), TypeError);
});

test('parseScript splits u8/u16le tables with cumulative int16 limit', () => {
  const reader = new BinaryReader(Uint8Array.of(0x02, 0x03, 0x01, 0xaa, 0xbb, 0xcc, 0xdd));
  const parsed = parseScript(reader, 1, 'Cond');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.offset, 0);
  assert.equal(parsed.dataOffset, 3);
  assert.equal(parsed.length, 4);
  assert.equal(parsed.consumed, 7);
  assert.deepEqual(parsed.chunks.map((c) => [c.id, c.position, c.length]), [[0, 0, 3], [1, 3, 1]]);
  assert.deepEqual(Array.from(parsed.chunks[0].bytes), [0xaa, 0xbb, 0xcc]);

  const wide = new BinaryReader(Uint8Array.of(0x01, 0x03, 0x00, 0x0e, 0x05, 0x0f));
  const wideParsed = parseScript(wide, 2, 'Func');
  assert.equal(wideParsed.count, 1);
  assert.equal(wideParsed.chunks[0].length, 3);
  assert.equal(wideParsed.consumed, 6);

  assert.deepEqual(parseScript(new BinaryReader(Uint8Array.of(0x00)), 1).chunks, []);
  assert.throws(() => parseScript(new BinaryReader(Uint8Array.of(0x00)), 3), /lengthWidth/);
  assert.throws(() => parseScript({}, 1), TypeError);
  assert.throws(() => parseScript(new BinaryReader(Uint8Array.of(0x02, 0x05)), 1), RangeError);
  assert.throws(() => parseScript(new BinaryReader(Uint8Array.of(0x01, 0x05, 0xaa)), 1), RangeError);

  const over = new BinaryReader(Uint8Array.of(0x02, 0x00, 0x4e, 0xe0, 0x32));
  assert.throws(() => parseScript(over, 2), /32767/);
  assert.equal(SCRIPT_CUMULATIVE_LIMIT, 32767);

  const edge = new Uint8Array(3 + 32767);
  edge[0] = 0x01;
  edge[1] = 0xff;
  edge[2] = 0x7f;
  const edgeParsed = parseScript(new BinaryReader(edge), 2);
  assert.equal(edgeParsed.length, 32767);
  assert.equal(edgeParsed.consumed, 3 + 32767);
});

test('parseScript works on buffer subarrays and copies payloads', () => {
  const backing = Uint8Array.of(0x99, 0x99, 0x01, 0x02, 0x0a, 0x0b);
  const view = backing.subarray(2);
  const parsed = parseScript(new BinaryReader(view), 1);
  assert.equal(parsed.chunks.length, 1);
  assert.deepEqual(Array.from(parsed.chunks[0].bytes), [0x0a, 0x0b]);
  backing[4] = 0xff;
  assert.deepEqual(Array.from(parsed.chunks[0].bytes), [0x0a, 0x0b]);
});

test('map105 opening example decodes to the verified shape', () => {
  const { nodes, consumed } = decodeConditions(
    hex('ff020604f701fd070100fd070101'), 2, { mapId: 105, chunkId: 0 },
  );
  assert.equal(consumed, 14);
  assert.equal(nodes.length, 1);
  const [branch] = nodes;
  assert.equal(branch.kind, 'branch');
  assert.equal(branch.byteOffset, 0);
  assert.equal(branch.branchCount, 2);
  assert.deepEqual(branch.lengths, [6, 4]);
  assert.deepEqual(branch.byteLengths, [6, 4]);
  const kinds = (list) => list.map((n) => n.kind);
  assert.deepEqual(kinds(branch.branches[0]), ['cond', 'cond', 'func']);
  assert.deepEqual(kinds(branch.branches[1]), ['cond', 'func']);
  const [c7, c1, f0] = branch.branches[0];
  assert.equal(c7.code, 7);
  assert.deepEqual(Array.from(c7.operands), [1]);
  assert.equal(c1.code, 1);
  assert.deepEqual(Array.from(c1.operands), [7, 1]);
  assert.equal(f0.id, 0);
  const [c1b, f1] = branch.branches[1];
  assert.equal(c1b.code, 1);
  assert.equal(f1.id, 1);

  const decoded = decodeFunctions(hex('2e010e050f01010e05110903256e17'), { mapId: 105, chunkId: 1 });
  assert.equal(decoded.consumed, 15);
  assert.deepEqual(decoded.instructions.map((i) => i.opcode), [46, 14, 15, 14, 17, 37]);
  assert.deepEqual(ops(decoded.instructions), [[1], [5], [1, 1], [5], [9, 3], [110, 23]]);
  assert.deepEqual(decoded.instructions.map((i) => i.byteOffset), [0, 2, 4, 7, 9, 12]);
});

test('empty streams are valid and report exact consumption', () => {
  assert.deepEqual(decodeFunctions(new Uint8Array(0)).instructions, []);
  assert.equal(decodeFunctions(new Uint8Array(0)).consumed, 0);
  assert.deepEqual(decodeConditions(new Uint8Array(0), 2).nodes, []);
  assert.equal(decodeConditions(new Uint8Array(0), 2).consumed, 0);
  assert.deepEqual(decodeFunctionChunk(new Uint8Array(0)), []);
  assert.deepEqual(parseConditionChunk(new Uint8Array(0), 0), []);
});

test('truncated streams throw contextual ScriptDecodeError', () => {
  assert.throws(() => decodeFunctions(hex('2e'), { mapId: 7, chunkId: 3 }), ScriptDecodeError);
  assert.throws(() => decodeFunctions(hex('2e')), RangeError);
  const error = (() => {
    try {
      decodeConditions(hex('fe'), 5, { mapId: 7, chunkId: 3 });
    } catch (err) {
      return err;
    }
    throw new Error('unreachable');
  })();
  assert.ok(error instanceof ScriptDecodeError);
  assert.ok(error instanceof RangeError);
  assert.equal(error.mapId, 7);
  assert.equal(error.chunkId, 3);
  assert.ok(error.cause instanceof RangeError);
  assert.throws(() => decodeConditions(hex('ff'), 2), ScriptDecodeError);
  assert.throws(() => decodeConditions(hex('ff01'), 2), ScriptDecodeError);
  assert.throws(() => decodeConditions(hex('ff01050001'), 2), ScriptDecodeError);
});

test('unknown opcodes decode as 0-operand instructions taking 0x389b8 tail', () => {
  // Pin moved 2026-09-20: move-back-means native EventMgr_onFunctions 0x388b8 cmp r0,#0x3b; addls; b 0x389b8
  const decoded = decodeFunctions(hex('1c3c'), { mapId: 9, chunkId: 9 });
  assert.equal(decoded.instructions.length, 2);
  assert.equal(decoded.instructions[0].opcode, 0x1c);
  assert.equal(decoded.instructions[1].opcode, 0x3c);
  assert.deepEqual(Array.from(decoded.instructions[1].operands), []);
  const chunk = decodeFunctionChunk(hex('ff'));
  assert.equal(chunk.length, 1);
  assert.equal(chunk[0].opcode, 0xff);
  assert.deepEqual(Array.from(chunk[0].operands), []);
});

test('function references allow equality to functionCount (native ble 0x39130)', () => {
  // Pin moved 2026-09-20: move-back-means native EventMgr_doInterpreteEvent 0x39108 cmp sl, r3; 0x39110 ble 0x39130
  assert.equal(decodeConditions(hex('02'), 2, { mapId: 1, chunkId: 1 }).nodes[0].kind, 'func');
  assert.equal(decodeConditions(hex('02'), 2, { mapId: 1, chunkId: 1 }).nodes[0].id, 2);
  const cond5 = decodeConditions(hex('05'), 2);
  assert.equal(cond5.nodes[0].kind, 'cond');
  assert.equal(cond5.nodes[0].code, 249);
  assert.deepEqual(decodeConditions(hex('0001'), 2).nodes.map((n) => n.id), [0, 1]);
});

test('functionCount is a native u8 and dispatch keeps native priority', () => {
  assert.throws(() => decodeConditions(new Uint8Array(0), 256), /functionCount/);
  assert.throws(() => decodeConditions(new Uint8Array(0), -1), /functionCount/);
  assert.throws(() => decodeConditions(new Uint8Array(0), 1.5), /functionCount/);
  assert.deepEqual(decodeConditions(new Uint8Array(0), 255).nodes, []);
  // Threshold regression: raw 239 with functionCount 250 is a valid function
  // reference (239 <= 250), not condition 15; equality 250 is also valid (native ble 0x39130).
  const ref = decodeConditions(hex('ef'), 250, { mapId: 4, chunkId: 4 });
  assert.equal(ref.nodes.length, 1);
  assert.equal(ref.nodes[0].kind, 'func');
  assert.equal(ref.nodes[0].id, 239);
  // Pin moved 2026-09-20: move-back-means native EventMgr_doInterpreteEvent 0x39108 cmp sl, r3; 0x39110 ble 0x39130
  const eqRef = decodeConditions(hex('fa'), 250);
  assert.equal(eqRef.nodes[0].kind, 'func');
  assert.equal(eqRef.nodes[0].id, 250);
  // Above the bound, 253 still decodes as condition 1; 255 still branches.
  const cond = decodeConditions(hex('fd0701'), 250);
  assert.equal(cond.nodes[0].code, 1);
  assert.deepEqual(Array.from(cond.nodes[0].operands), [7, 1]);
  const branch = decodeConditions(hex('ff010100'), 250);
  assert.equal(branch.nodes[0].kind, 'branch');
});

test('branch child offsets and errors stay root-chunk relative', () => {
  // FF 01 01 00: marker@0, count@1, length@2, payload [00] starts at byte 3.
  const { nodes } = decodeConditions(hex('ff010100'), 2);
  assert.equal(nodes[0].byteOffset, 0);
  assert.equal(nodes[0].branches[0][0].kind, 'func');
  assert.equal(nodes[0].branches[0][0].byteOffset, 3);
  // Nested: outer payload holds an inner branch; inner refs sit at bytes 6,7.
  const nested = decodeConditions(hex('ff0105ff01020001'), 2);
  const outer = nested.nodes[0];
  assert.equal(outer.byteOffset, 0);
  const inner = outer.branches[0][0];
  assert.equal(inner.kind, 'branch');
  assert.equal(inner.byteOffset, 3);
  assert.deepEqual(inner.branches[0].map((n) => n.byteOffset), [6, 7]);
  // Errors inside branches report root-relative offsets, not substream ones.
  // Pin moved 2026-09-20: move-back-means branch payload length overflow triggers ScriptDecodeError
  const error = (() => {
    try {
      decodeConditions(hex('ff010500'), 250, { mapId: 8, chunkId: 8 });
    } catch (err) {
      return err;
    }
    throw new Error('unreachable');
  })();
  assert.ok(error instanceof ScriptDecodeError);
  assert.equal(error.byteOffset, 3);
});

test('decoders never touch Node Buffer (browser-safe)', () => {
  const funcBytes = Uint8Array.of(0x2e, 0x01, 0x0e, 0x05);
  const condBytes = Uint8Array.of(
    0xff, 0x02, 0x06, 0x04, 0xf7, 0x01, 0xfd, 0x07,
    0x01, 0x00, 0xfd, 0x07, 0x01, 0x01,
  );
  const realBuffer = globalThis.Buffer;
  globalThis.Buffer = undefined;
  try {
    assert.equal(typeof Buffer, 'undefined');
    const decoded = decodeFunctions(funcBytes, { mapId: 105, chunkId: 1 });
    assert.deepEqual(decoded.instructions.map((i) => i.opcode), [46, 14]);
    const { nodes } = decodeConditions(condBytes, 2, { mapId: 105, chunkId: 0 });
    assert.equal(nodes[0].kind, 'branch');
    assert.deepEqual(nodes[0].lengths, [6, 4]);
    const parsed = parseScript(new BinaryReader(Uint8Array.of(0x01, 0x02, 0xaa, 0xbb)), 1);
    assert.equal(parsed.chunks.length, 1);
    // Diagnostic hex paths also avoid Buffer, on success and on failure.
    // Pin moved 2026-09-20: move-back-means native EventMgr_onFunctions 0x388b8 unknown opcodes decode as 0-operand
    const bad = decodeFunctions(Uint8Array.of(0x3c), { mapId: 9, chunkId: 9 });
    assert.equal(bad.instructions[0].opcode, 0x3c);
  } finally {
    globalThis.Buffer = realBuffer;
  }
  assert.ok(typeof Buffer === 'function');
});

test('branch nesting depth and total nodes are capped', () => {
  const nested = (depth) => {
    let inner = Uint8Array.of(0x00);
    for (let level = 0; level < depth; level++) {
      const outer = new Uint8Array(3 + inner.length);
      outer[0] = BRANCH_MARKER;
      outer[1] = 0x01;
      outer[2] = inner.length;
      outer.set(inner, 3);
      inner = outer;
    }
    return inner;
  };
  assert.equal(decodeConditions(nested(5), 1).consumed, 16);
  assert.throws(() => decodeConditions(nested(MAX_CONDITION_DEPTH + 8), 1), /depth/);
  assert.throws(
    () => decodeConditions(new Uint8Array(MAX_CONDITION_NODES + 2000).fill(0x00), 1),
    /node count/,
  );
});

test('decoders work on subarrays and never mutate input', () => {
  const backing = Uint8Array.of(0x09, 0x09, 0x2e, 0x07, 0x09);
  const view = backing.subarray(2, 4);
  const decoded = decodeFunctions(view, { mapId: 1, chunkId: 1 });
  assert.equal(decoded.instructions.length, 1);
  assert.equal(decoded.instructions[0].opcode, 46);
  backing[3] = 0x00;
  assert.deepEqual(Array.from(decoded.instructions[0].operands), [7]);
  assert.deepEqual(Array.from(view), [0x2e, 0x00]);

  const condBacking = Uint8Array.of(0x77, 0xfd, 0x07, 0x01, 0x77);
  const condView = condBacking.subarray(1, 4);
  const { nodes } = decodeConditions(condView, 2);
  assert.equal(nodes[0].code, 1);
  condBacking[2] = 0x00;
  assert.deepEqual(Array.from(nodes[0].operands), [7, 1]);
});

test('full native corpus decodes to exact EOF with verified counts', async (t) => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const primary = fileURLToPath(new URL('../public/assets/maps.json', import.meta.url));
  void root;
  const fallback = fileURLToPath(new URL('../.analysis/script-audit/maps.json', import.meta.url));
  const corpusFile = [primary, fallback].find((path) => fs.existsSync(path));
  if (!corpusFile) {
    t.skip('maps.json corpus not present in public/assets or .analysis/script-audit');
    return;
  }
  const { maps } = JSON.parse(fs.readFileSync(corpusFile, 'utf8'));
  let functionChunks = 0;
  let instructions = 0;
  let conditionChunks = 0;
  let functionRefs = 0;
  for (const map of maps) {
    const functionCount = map.functions.chunks.length;
    let position = 0;
    for (const chunk of map.functions.chunks) {
      assert.equal(chunk.position, position, `map ${map.id} function chunk ${chunk.id} position`);
      assert.equal(Buffer.from(chunk.hex, 'hex').length, chunk.length);
      position += chunk.length;
      functionChunks += 1;
      const decoded = decodeFunctions(hex(chunk.hex), { mapId: map.id, chunkId: chunk.id });
      assert.equal(decoded.consumed, chunk.length);
      instructions += decoded.instructions.length;
    }
    assert.equal(position, map.functions.length);
    position = 0;
    for (const chunk of map.conditions.chunks) {
      assert.equal(chunk.position, position, `map ${map.id} condition chunk ${chunk.id} position`);
      assert.equal(Buffer.from(chunk.hex, 'hex').length, chunk.length);
      position += chunk.length;
      conditionChunks += 1;
      const { nodes, consumed } = decodeConditions(hex(chunk.hex), functionCount, {
        mapId: map.id, chunkId: chunk.id,
      });
      assert.equal(consumed, chunk.length);
      const walk = (list) => {
        for (const node of list) {
          if (node.kind === 'func') {
            assert.ok(node.id < functionCount);
            functionRefs += 1;
          } else if (node.kind === 'branch') {
            node.branches.forEach(walk);
          }
        }
      };
      walk(nodes);
    }
    assert.equal(position, map.conditions.length);
  }
  assert.equal(functionChunks, 1017);
  assert.equal(instructions, 9540);
  assert.equal(conditionChunks, 564);
  assert.equal(functionRefs, 1351);
  assert.ok(FUNCTION_OPCODE_MAX === 59 && CONDITION_CODE_MAX === 15);
});
