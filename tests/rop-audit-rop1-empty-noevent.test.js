import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TARGET_KEYS, ZONE_EVENT, emptyNoeventContract, selectEmptyNoevents, isolationFixture, emptyNoeventCommands, compareEmptyNoevents } from '../tools/rop-audit/rop1-empty-noevent-review.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { collisionCases, COLLISION_CALLS } from '../tools/rop-audit/rop1-object-collision-cpu-audit.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readAssetVfs } from '../tools/rop-audit/rop1-assets-fast-audit.mjs';
const root = resolve(import.meta.dirname, '..');
const fixture = (async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  // Unit-test doubles are NOT native evidence; the CLI obtains new ARM outputs.
  const geometry = { original_map_digest: corpus.raw_map_digest, rows: collisionCases(m, corpus, m.mapsJson.maps.map(m => m.id)).map(c => {
    const k = `${c.map}/${c.index}/${c.motion}`, empty = TARGET_KEYS.includes(k), p = m.mapsJson.maps.find(m => m.id === c.map).sprites[c.index];
    return { ...c, equal: !empty, native_zero_extent: empty, native: empty ? { x: p.x, y: p.y, w: 0, h: 0 } : { x: 33, y: 129, w: -1, h: -1 } };
  }) };
  const records = readAssetVfs(readPack1ApkMember(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), 'assets/data.vfs.mp3'));
  const selected = selectEmptyNoevents(m, corpus, geometry, records), cases = selected.map(c => isolationFixture(m, c));
  return { m, corpus, geometry, records, selected, cases };
})();
function fakeNative(cases) {
  let ci = -1, c, visible, x, y;
  const result = { status: 'CALLS_RETURNED', calls: [], observations: [], observed_calls: [] };
  for (const cmd of emptyNoeventCommands(cases)) {
    if (cmd.read) {
      const buf = Buffer.alloc(cmd.read.size);
      for (const [i, p] of c.map_record.sprites.entries()) {
        const at = i * 44; buf.writeInt16LE(p.x, at); buf.writeInt16LE(p.y, at + 2); buf.writeInt32LE(p.resourceId, at + 4);
        buf[at + 16] = Number(visible && i === c.index); buf.writeInt32LE(p.eventId ?? -999, at + 28);
        if (i === c.index) buf.writeInt32LE(c.motion, at + 36);
      }
      result.observations.push({ read: cmd.read, hex: buf.toString('hex') }); continue;
    }
    const args = cmd.args ?? []; let r0 = 0;
    if (cmd.call === 'onMsgLoadMap') c = cases[++ci];
    if (cmd.call === 'Objects_setShow' && args[0] === 5 && args[1] === c.index) visible = args[2] === 1;
    if (cmd.call === 'Cursor_moveDirectX') x = args[0];
    if (cmd.call === 'Cursor_moveDirectY') y = args[0];
    if (COLLISION_CALLS.includes(cmd.call)) r0 = (args[0] === 5 ? c.native : c.zone)[['x', 'y', 'w', 'h'][COLLISION_CALLS.indexOf(cmd.call)]];
    if (cmd.call === 'checkCollision') r0 = Number(c.lane === 'known-blocker-control');
    if (cmd.call === 'getCursorX') r0 = x;
    if (cmd.call === 'getCursorY') r0 = y;
    if (cmd.call === 'getCursorColX') r0 = x - 4;
    if (cmd.call === 'getCursorColY') r0 = y - 4;
    if (cmd.call === 'getCursorColW' || cmd.call === 'getCursorColH') r0 = 14;
    if (cmd.call === 'Cursor_getCurEvtNum') r0 = visible && c.lane === 'known-blocker-control' ? -999 : ZONE_EVENT;
    r0 >>>= 0;
    result.calls.push({ name: cmd.call, args, args_at_return: [r0, 0, 0, 0] }); result.observations.push({ call: cmd.call, r0 });
  }
  return result;
}
test('all 16 unresolved cases are tied to complete 0/1-frame original records, with a separate negative-extent blocker', async () => {
  const { selected } = await fixture;
  assert.deepEqual(selected.filter(c => c.lane === 'empty-target').map(c => c.key), TARGET_KEYS);
  assert.equal(selected.filter(c => c.resource_proof.frame_count === 0).length, 6);
  assert.equal(selected.filter(c => c.lane === 'empty-target' && c.resource_proof.frame_count === 1).length, 10);
  assert.equal(selected.at(-1).key, '32/3/0'); assert.deepEqual([selected.at(-1).native.w, selected.at(-1).native.h], [-1, -1]);
});
test('actual web selection passes the supplied zone with the eventless sprite shown or hidden', async () => {
  const { cases } = await fixture;
  assert.equal(cases.length, 17); assert.ok(cases.every(c => c.points.length === 9));
  assert.ok(cases.flatMap(c => c.points).every(p => p.model_shown.eventId === ZONE_EVENT && p.model_hidden.eventId === ZONE_EVENT));
  assert.ok(cases.every(c => c.points.every(p => p.world.x >= c.cursor_bounds.min_x && p.world.x <= c.cursor_bounds.max_x
    && p.world.y >= c.cursor_bounds.min_y && p.world.y <= c.cursor_bounds.max_y)));
});
test('CPU fixtures use original setup and full selection, never patch code or dispatch a synthetic story', async () => {
  const { cases } = await fixture, commands = emptyNoeventCommands(cases.slice(0, 4));
  assert.equal(commands.filter(c => c.call === 'Cursor_CheckObject').length, 72);
  assert.ok(commands.every(c => !c.write && !c.watch && c.call !== 'Cursor_doingOkKey'));
  assert.throws(() => emptyNoeventCommands([])); assert.throws(() => emptyNoeventCommands(cases.slice(0, 5)));
});
test('complete observations distinguish zero-size non-occlusion and known blocking control', async () => {
  const { cases } = await fixture, chosen = [cases[0], cases.at(-1)], rows = compareEmptyNoevents(chosen, fakeNative(chosen));
  assert.ok(rows.flatMap(r => r.states.flatMap(s => s.points)).every(p => p.contract_equal));
  assert.equal(rows[0].states.flatMap(s => s.points).filter(p => !p.model_equal).length, 0);
  assert.equal(rows[1].states.flatMap(s => s.points).filter(p => !p.model_equal).length, 9);
});
test('missing, duplicate, reordered and unexpected trace records fail closed', async () => {
  const { cases } = await fixture, chosen = [cases[0]];
  for (const mutate of [n => n.calls.pop(), n => n.observations.reverse(), n => n.observations.push(n.observations.at(-1)),
    n => n.observed_calls.push({ name: 'Cursor_doingOkKey' }), n => { n.status = 'INCOMPLETE'; },
    n => { n.calls[0].args_at_return[0] = NaN; n.observations[0].r0 = NaN; }]) {
    const native = fakeNative(chosen); mutate(native); assert.throws(() => compareEmptyNoevents(chosen, native));
  }
});
test('actual object resource, event, visibility and motion must match supplied state', async () => {
  const { cases } = await fixture, chosen = [cases[0]];
  for (const offset of [4, 16, 28, 36]) {
    const native = fakeNative(chosen), read = native.observations.find(o => o.read), b = Buffer.from(read.hex, 'hex');
    b[chosen[0].index * 44 + offset] ^= 1; read.hex = b.toString('hex'); assert.throws(() => compareEmptyNoevents(chosen, native));
  }
});
test('an unexpected selected event remains a mismatch rather than being forced into a pass', async () => {
  const { cases } = await fixture, chosen = [cases[0]], native = fakeNative(chosen);
  native.calls.find(c => c.name === 'Cursor_getCurEvtNum').args_at_return[0] = 123;
  native.observations.find(c => c.call === 'Cursor_getCurEvtNum').r0 = 123;
  assert.equal(compareEmptyNoevents(chosen, native)[0].states[0].points[0].contract_equal, false);
});
test('duplicate geometry keys, modified raw resources and unsupported later frames cannot close the domain', async () => {
  const { m, corpus, geometry, records } = await fixture;
  const duplicate = structuredClone(geometry); duplicate.rows.push(duplicate.rows[0]); assert.throws(() => selectEmptyNoevents(m, corpus, duplicate, records));
  const bytes = records.map(r => ({ ...r, bytes: Buffer.from(r.bytes) })), target = bytes.find(r => r.sha256 === m.sprites.get('os/_SPR_ANI_01').sha256);
  target.bytes[6] = 0; assert.throws(() => selectEmptyNoevents(m, corpus, geometry, bytes));
  const sprites = new Map(m.sprites), def = structuredClone(sprites.get('os/_SPR_ANI_01'));
  def.parsed.sequences[0].frames.push(structuredClone(def.parsed.sequences[0].frames[0])); sprites.set(def.name, def);
  assert.throws(() => selectEmptyNoevents({ ...m, sprites }, corpus, geometry, records));
});
test('native zero-extent and motion-indexed getter contracts are hash-pinned', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  assert.equal(emptyNoeventContract(bytes).spans.length, 5); const bad = Buffer.from(bytes); bad[0] ^= 1;
  assert.throws(() => emptyNoeventContract(bad));
});
