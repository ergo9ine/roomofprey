/**
 * Approved ROP1-B172 (S02-V02) provenance contract.
 *
 * The VM's pack-1 corrections execute instructions that are not shipped map
 * bytes: Map 22 function 0's trailing op 32(0) -> 32(100) at offset 48 and
 * function 25's at offset 62 (EvtObject_SetDoorState 0x3a1f4; EventMgr_setObjScript
 * 0x384ac maps operand 100 to door 0 state 0), Approved ROP1-B199's two Map 5
 * function 17 opcode-33 zone writes (Objects_setShow 0x5a5d4 kind 6, index 7 ->
 * shown and index 9 -> hidden), and Approved ROP1-B208's inserted Map 4
 * function 4 op 32(100) before the shipped fade at offset 8. src/game/vm.js
 * declares those exact sites once in APPROVED_CORRECTED_INSTRUCTION_SITES. The
 * audit tool must accept a corrected record only when the shipped instruction
 * it replaces (or precedes) is present at the same map/chunk/offset/opcode; any
 * other operand or position stays a provenance failure. Approved ROP1-B272
 * (S02-06) declares wholly synthetic o37(255, 250) wrong-item functions with
 * synthetic: true and no shipped boundary, and Approved ROP1-B270 (S02-04)
 * declares a wholly synthetic o33(6, 4, 0) zone re-hide on Map 3 under the
 * same flag; only the exact declared map/chunk/offset/opcode/operands are
 * accepted. Approved ROP1-B275 (S12-V01, S12-01) declares five first-entry
 * op56(id,1) write suppressions with suppressWrite: true (maps 27/28/30/31,
 * keywords 45/74/75/76/77); they produce no corrected record, the shipped
 * boundary stays valid, the production decoder keeps the instructions (with
 * their frame yields) and marks them while the clear count is 0. Approved
 * ROP1-B383 / B384 / B385 (round 37 review ruling) are declared in
 * APPROVED_SIDE_EFFECTS (src/game/vm.js) as state / zone / cursor side
 * effects after shipped anchors; they change no instruction and add no
 * instruction-count difference, so instruction provenance is unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const audit = await import(pathToFileURL(resolve(root, 'tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs')).href);
const vm = await import(pathToFileURL(resolve(root, 'src/game/vm.js')).href);
const m = await audit.loadVmBoundaryModules(root);
const corpus = audit.readVmCorpus(root, m);
const mapsJson = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8'));

function shippedFunction(mapId, chunkId) {
  const map = mapsJson.maps.find((entry) => entry.id === mapId);
  return Buffer.from(map.functions.chunks.find((entry) => entry.id === chunkId).hex, 'hex');
}

function shippedSite(site) {
  return m.script.decodeFunctionChunk(shippedFunction(site.map, site.chunk))
    .find((ins) => ins.offset === site.offset);
}

test('Pack 1 declares exactly the approved corrected instruction sites', () => {
  assert.ok(Array.isArray(vm.APPROVED_CORRECTED_INSTRUCTION_SITES), 'the corrected-site list is exported from vm.js');
  const sites = vm.APPROVED_CORRECTED_INSTRUCTION_SITES;
  assert.deepEqual(sites.map((site) => [site.map, site.chunk, site.offset, site.opcode, site.approved]), [
    [4, 4, 8, 32, 'ROP1-B208'],
    [5, 17, 21, 33, 'ROP1-B199'],
    [5, 17, 25, 33, 'ROP1-B199'],
    [22, 0, 48, 32, 'ROP1-B172'],
    [22, 25, 62, 32, 'ROP1-B172'],
    ...[18, 23, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49].map((map) => [map, 90, 0, 37, 'ROP1-B272']),
    [3, 90, 0, 33, 'ROP1-B270'],
    [27, 5, 108, 56, 'ROP1-B275'],
    [28, 1, 4, 56, 'ROP1-B275'],
    [30, 2, 5, 56, 'ROP1-B275'],
    [31, 2, 3, 56, 'ROP1-B275'],
    [31, 2, 6, 56, 'ROP1-B275'],
    [1, 90, 0, 2, 'ROP1-B277'],
    [1, 90, 5, 37, 'ROP1-B277'],
    [25, 0, 7, 32, 'ROP1-B276'],
    [25, 1, 7, 32, 'ROP1-B276'],
    [25, 2, 7, 32, 'ROP1-B276'],
  ]);
  // Approved ROP1-B383 / B384 / B385: no inserted-instruction declaration.
  // They are side effects (APPROVED_SIDE_EFFECTS below), not instruction
  // sites, so they must not appear here and add no instruction-count change.
  assert.equal(sites.some((site) => site.approved === 'ROP1-B383' || site.approved === 'ROP1-B384' || site.approved === 'ROP1-B385'), false,
    'side-effect corrections are not declared as instruction sites');

  const session = new vm.GameSession({ mapsJson, spritesJson: m.spritesJson });
  const nextCycle = new vm.GameSession({ mapsJson, spritesJson: m.spritesJson, clearCount: 1 });
  for (const site of sites) {
    if (site.synthetic === true) {
      const decoded = session.decodeFunction(session.mapsById.get(site.map), site.chunk);
      // Approved ROP1-B277 declares two instructions of one synthetic chunk;
      // the decoded length must equal the declared instruction count.
      const declaredCount = sites.filter((other) => other.synthetic === true
        && other.map === site.map && other.chunk === site.chunk).length;
      assert.equal(decoded.length, declaredCount,
        `synthetic map ${site.map} chunk ${site.chunk} decodes its declared instructions`);
      const ins = decoded.find((item) => item.offset === site.offset);
      assert.ok(ins && ins.opcode === site.opcode, `the production decoder executes synthetic map ${site.map} chunk ${site.chunk} at offset ${site.offset}`);
      assert.deepEqual(Array.from(ins.operands), [...site.correctedOperands],
        `the production decoder executes synthetic map ${site.map} chunk ${site.chunk}`);
      continue;
    }
    const shipped = shippedSite(site);
    assert.ok(shipped, `shipped map ${site.map} chunk ${site.chunk} has offset ${site.offset}`);
    const decoded = session.decodeFunction(session.mapsById.get(site.map), site.chunk);
    if (site.insert === true) {
      assert.equal(shipped.opcode, site.beforeOpcode);
      assert.deepEqual(Array.from(shipped.operands), [...site.beforeOperands]);
      const inserted = decoded.find((ins) => ins.offset === site.offset);
      assert.equal(inserted.opcode, site.opcode);
      assert.deepEqual(Array.from(inserted.operands), [...site.correctedOperands],
        `the production decoder executes approved site ${site.approved} map ${site.map} chunk ${site.chunk} offset ${site.offset} opcode ${site.opcode} before the shipped ${site.beforeOpcode}`);
      assert.equal(decoded.length,
        m.script.decodeFunctionChunk(shippedFunction(site.map, site.chunk)).length + 1,
        'the correction inserts exactly one instruction');
      assert.equal(decoded.filter((ins) => ins.offset === site.offset).length, 2,
        'the inserted instruction shares the shipped offset of the instruction it precedes');
      continue;
    }
    assert.equal(shipped.opcode, site.opcode);
    assert.deepEqual(Array.from(shipped.operands), [...site.originalOperands]);
    if (site.suppressWrite === true) {
      // Approved ROP1-B275 + S12-01: the production decoder keeps exactly
      // this registration (with its frame yield) at both clear counts and
      // marks it to skip only the store at clear count 0.
      const shippedLength = m.script.decodeFunctionChunk(shippedFunction(site.map, site.chunk)).length;
      assert.equal(decoded.length, shippedLength,
        'the correction never drops the shipped stream (S12-01 keeps the yield)');
      const suppressed = decoded.find((ins) => ins.offset === site.offset && ins.opcode === site.opcode);
      assert.ok(suppressed, `the production decoder keeps map ${site.map} chunk ${site.chunk} registration at clear count 0`);
      assert.deepEqual(Array.from(suppressed.operands), [...site.originalOperands]);
      assert.equal(suppressed.b275SuppressWrite, true,
        `map ${site.map} chunk ${site.chunk} registration is marked to skip its store at clear count 0`);
      const kept = nextCycle.decodeFunction(nextCycle.mapsById.get(site.map), site.chunk);
      assert.equal(kept.length, shippedLength, 'at clear count 1 the shipped stream runs as-is');
      const keptSite = kept.find((ins) => ins.offset === site.offset && ins.opcode === site.opcode);
      assert.ok(keptSite, 'the registration executes at clear count 1');
      assert.deepEqual(Array.from(keptSite.operands), [...site.originalOperands]);
      assert.equal(keptSite.b275SuppressWrite, undefined,
        'at clear count 1 the registration writes normally');
      continue;
    }

    const corrected = decoded.find((ins) => ins.offset === site.offset);
    assert.deepEqual(Array.from(corrected.operands), [...site.correctedOperands],
      `the production decoder executes map ${site.map} chunk ${site.chunk} corrected operands`);
    assert.equal(decoded.length, m.script.decodeFunctionChunk(shippedFunction(site.map, site.chunk)).length,
      'the correction only changes operands, never the instruction stream');
  }
});

test('Pack 1 side effects declare exactly the approved state corrections and add no instruction', () => {
  assert.ok(Array.isArray(vm.APPROVED_SIDE_EFFECTS), 'the side-effect list is exported from vm.js');
  const sides = vm.APPROVED_SIDE_EFFECTS;
  assert.deepEqual(sides.map((side) => [side.map, side.chunk, side.anchorOffset, side.anchorOpcode, [...side.anchorOperands], side.approved, side.kind]),
    [[7, 0, 0, 41, [5], 'ROP1-B383', 'door'],
     [7, 1, 0, 41, [5], 'ROP1-B383', 'door'],
     [15, 3, 99, 33, [6, 6, 0], 'ROP1-B384', 'zone'],
     [15, 4, 99, 33, [6, 6, 0], 'ROP1-B384', 'zone'],
     [47, 1, 0, 30, [0, 1], 'ROP1-B385', 'door']]);
  assert.deepEqual(sides.map((side) => [side.doorIndex ?? side.zoneKind, side.doorState ?? side.zoneVisible, side.zoneIndex ?? null]),
    [[5, 0, null], [5, 0, null], [6, 0, 7], [6, 0, 7], [0, 0, null]]);
  const session = new vm.GameSession({ mapsJson, spritesJson: m.spritesJson });
  for (const side of sides) {
    const shipped = m.script.decodeFunctionChunk(shippedFunction(side.map, side.chunk));
    const anchor = shipped.find((ins) => ins.offset === side.anchorOffset);
    assert.ok(anchor, `shipped map ${side.map} chunk ${side.chunk} has anchor offset ${side.anchorOffset}`);
    assert.equal(anchor.opcode, side.anchorOpcode);
    assert.deepEqual([...anchor.operands], [...side.anchorOperands]);
    const decoded = session.decodeFunction(session.mapsById.get(side.map), side.chunk);
    assert.equal(decoded.length, shipped.length,
      `side effect map ${side.map} chunk ${side.chunk} adds no instruction (no instruction-count difference)`);
    assert.deepEqual(decoded.map((ins) => [ins.offset, ins.opcode, [...ins.operands]]),
      shipped.map((ins) => [ins.offset, ins.opcode, [...ins.operands]]),
      `side effect map ${side.map} chunk ${side.chunk} leaves the shipped stream unchanged`);
  }
});

test('The audit provenance check accepts a declared correction only in place of its shipped site', () => {
  assert.equal(typeof audit.instructionProvenanceSites, 'function');
  const valid = audit.instructionProvenanceSites(corpus.sites);
  for (const site of vm.APPROVED_CORRECTED_INSTRUCTION_SITES) {
    if (site.synthetic === true) {
      const corrected = { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode,
        operands: [...site.correctedOperands] };
      assert.ok(valid.has(JSON.stringify(corrected)), `Approved ${site.approved} synthetic site is accepted`);
      assert.equal(valid.has(JSON.stringify({ ...corrected, operands: [site.correctedOperands[0] + 1, site.correctedOperands[1]] })), false,
        'a fabricated operand on the declared site is rejected');
      assert.equal(valid.has(JSON.stringify({ ...corrected, operands: [...site.correctedOperands, 0] })), false,
        'an extra operand on the declared site is rejected');
      assert.equal(valid.has(JSON.stringify({ ...corrected, opcode: 31 })), false,
        'a changed opcode on the declared site is rejected');
      assert.equal(valid.has(JSON.stringify({ ...corrected, chunk: site.chunk + 1 })), false,
        'a changed chunk on the declared site is rejected');
      assert.equal(valid.has(JSON.stringify({ ...corrected, map: 99 })), false,
        'a changed map on the declared site is rejected');
      continue;
    }
    if (site.suppressWrite === true) {
      // Approved ROP1-B275 + S12-01: a write suppression declares no
      // corrected record; the shipped boundary itself stays valid and
      // nothing else is admitted.
      const boundary = { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode,
        operands: [...site.originalOperands] };
      assert.ok(valid.has(JSON.stringify(boundary)), 'the shipped site is still valid');
      assert.equal(valid.has(JSON.stringify({ ...boundary, operands: [] })), false,
        'a suppression with different operands is rejected');
      assert.equal(valid.has(JSON.stringify({ ...boundary, opcode: 55 })), false,
        'a suppression with a different opcode is rejected');
      continue;
    }
    const boundary = site.insert === true
      ? { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.beforeOpcode,
        operands: [...site.beforeOperands] }
      : { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode,
        operands: [...site.originalOperands] };
    const corrected = { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode,
      operands: [...site.correctedOperands] };
    assert.ok(valid.has(JSON.stringify(boundary)), 'the shipped site is still valid');
    assert.ok(valid.has(JSON.stringify(corrected)), `Approved ${site.approved} corrected site is accepted`);

    // Fail closed: the same site with any other operand, opcode or chunk stays invalid.
    assert.equal(valid.has(JSON.stringify({ ...corrected, operands: [site.correctedOperands[0] + 1] })), false,
      'a fabricated operand on the declared site is rejected');
    assert.equal(valid.has(JSON.stringify({ ...corrected, operands: [...site.correctedOperands, 0] })), false,
      'an extra operand on the declared site is rejected');
    assert.equal(valid.has(JSON.stringify({ ...corrected, opcode: site.opcode === 32 ? 31 : 32 })), false,
      'a changed opcode on the declared site is rejected');
    // Approved ROP1-B276 declares consecutive chunks 0..2 at the same offset,
    // so the shifted-chunk record of one site is the corrected record of the
    // next declared site, and map 25 chunk 3 ships op 32(100) at the same
    // offset; only assert rejection when no such legitimate record exists.
    const chunkShiftIsDeclared = vm.APPROVED_CORRECTED_INSTRUCTION_SITES.some((other) => other.map === site.map
      && other.chunk === site.chunk + 1 && other.offset === site.offset && other.opcode === site.opcode
      && JSON.stringify([...other.correctedOperands]) === JSON.stringify([...site.correctedOperands]));
    const shiftedIsShipped = m.script
      .decodeFunctionChunk(shippedFunction(site.map, site.chunk + 1))
      .some((ins) => ins.offset === site.offset && ins.opcode === site.opcode
        && ins.operands.length === site.correctedOperands.length
        && site.correctedOperands.every((value, index) => ins.operands[index] === value));
    if (!chunkShiftIsDeclared && !shiftedIsShipped) {
      assert.equal(valid.has(JSON.stringify({ ...corrected, chunk: site.chunk + 1 })), false,
        'a changed chunk on the declared site is rejected');
    }

    // A corrected record without its shipped boundary is not admitted.
    const withoutBoundary = audit.instructionProvenanceSites(corpus.sites
      .filter((entry) => JSON.stringify(entry) !== JSON.stringify(boundary)));
    assert.equal(withoutBoundary.has(JSON.stringify(corrected)), false,
      'the correction is accepted only in place of the shipped boundary');
  }
  assert.equal(valid.has(JSON.stringify({ map: 22, chunk: 0, offset: 49, opcode: 32, operands: [100] })), false,
    'an unshipped offset is rejected');
  // An insertion is accepted only at its exact position: moving it is invalid.
  assert.equal(valid.has(JSON.stringify({ map: 4, chunk: 4, offset: 10, opcode: 32, operands: [100] })), false,
    'a moved Map 4 insertion is rejected');
  assert.equal(valid.has(JSON.stringify({ map: 4, chunk: 4, offset: 8, opcode: 32, operands: [101] })), false,
    'a different inserted operand is rejected');
});
