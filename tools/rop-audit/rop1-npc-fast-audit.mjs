#!/usr/bin/env node

// Native packed NPC bank, actual checkpoint APIs and map-entry owner.
// Not a native CPU, raster or New-Game-to-ending reachability certificate.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { checkpointContext, checkpointMemory } from './rop1-checkpoint-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = value => createHash('sha256').update(value).digest('hex');
export const NPC_BYTES = 143;
export const NPC_MAP_IDS = Object.freeze([...Array.from({ length: 52 }, (_, i) => i), ...Array.from({ length: 19 }, (_, i) => i + 100)]);
export const NPC_CORPUS_SHA = 'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419';

export function readNpcContract(bytes) {
  const native = readReviewedNative(bytes), word = at => native.read(at, 4).readUInt32LE();
  for (const [at, expected] of [[0x3bae8, 0xe3500033], [0x3baec, 0xc2400030], [0x3baf0, 0xe1a00180],
    [0x3bb24, 0xe20520ff], [0x3c090, 0xe3500034], [0x3c094, 0xda000000], [0x3a754, 0xe586a000],
    [0x3bf2c, 0xe3a0208f], [0x3bf30, 0xe285004f], [0x3bdb8, 0xe3a0208f], [0x3bdbc, 0xe285104f]]) {
    assert.equal(word(at), expected, `Reviewed NPC instruction @${at.toString(16)}`);
  }
  const branch = (at, target) => { const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const p of [[0x385d4, 0x39a58], [0x385f0, 0x3baf8], [0x3bb08, 0x3bae8],
    [0x3bb30, 0x3b630], [0x3badc, 0x3b5f8], [0x3c09c, 0x3bae8], [0x3c0c4, 0x3bac8],
    [0x3c0d4, 0x39a58], [0x50a40, 0x3c070], [0x3bf38, 0x1c680], [0x3bdc4, 0x1c680]]) branch(...p);
  const literal = at => { const w = word(at); assert.equal((w >>> 16) & 15, 15); assert.ok(w & 0x800000); return word(at + 8 + (w & 0xfff)); };
  const got = 0x3be94 + literal(0x3be7c); assert.equal(got, 0x766b0);
  assert.equal(literal(0x3bf28), 0x24c); assert.equal(literal(0x3bdb4), 0x24c); assert.equal(word(got + 0x24c), 0x8bc40);
  assert.equal(0x3bb20 + literal(0x3bb0c), got); assert.equal(literal(0x3bb10), 0x24c);
  assert.equal(0x3badc + literal(0x3bac8), got); assert.equal(literal(0x3bacc), 0x24c);
  assert.equal(0x3c08c + literal(0x3c078), got); assert.equal(literal(0x3c07c), 0x8f4);
  assert.equal(literal(0x385d8), 0x8f4); assert.equal(word(got + 0x8f4), 0x8bdad); // _curMapNum, not a neighboring global
  const spans = [[0x3b5f8, 140], [0x3bac8, 116], [0x3c070, 124], [0x3a688, 256], [0x385b4, 64],
    [0x39a58, 40], [0x4ee5c, 36], [0x50a34, 16], [0x3bf28, 20], [0x3bdb4, 20], [0x3bc80, 36], [got + 0x24c, 4], [got + 0x8f4, 4]];
  return { native, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

/** Nonnegative signed-map domain only. Values outside the 143-byte bank
 * and the eight reviewed per-map slots are refused, never wrapped. */
export function npcAddress(mapId, index) {
  assert.ok(Number.isInteger(mapId) && mapId >= 0 && mapId <= 127);
  assert.ok(Number.isInteger(index) && index >= 0 && index < 8);
  const cell = (mapId > 51 ? mapId - 48 : mapId) * 8 + index;
  assert.ok(cell < NPC_BYTES * 4, 'NPC address outside reviewed bank');
  return { cell, byte: cell >> 2, shift: (3 - (cell & 3)) * 2 };
}
export function nativeNpcRead(bank, mapId, index) {
  assert.ok(bank instanceof Uint8Array && bank.length === NPC_BYTES);
  const a = npcAddress(mapId, index); return (bank[a.byte] >> a.shift) & 3;
}
export function nativeNpcWrite(bank, mapId, index, motion) {
  assert.ok(bank instanceof Uint8Array && bank.length === NPC_BYTES);
  // Native setSwitch does not generally mask an arbitrary u8 before OR.
  // Every one of the 361 shipped op30 operands is0..3. Other values are
  // outside this model, not silently normalized to a fictitious oracle.
  assert.ok(Number.isInteger(motion) && motion >= 0 && motion <= 3);
  const a = npcAddress(mapId, index); bank[a.byte] = (bank[a.byte] & ~(3 << a.shift)) | (motion << a.shift);
}
export function projectNpcBank(npc) {
  const bank = new Uint8Array(NPC_BYTES);
  for (const [map, slots] of Object.entries(npc)) for (const [slot, value] of Object.entries(slots)) nativeNpcWrite(bank, Number(map), Number(slot), value);
  return bank;
}
export function nativeNpcEntry(bank, mapId, count) {
  assert.ok(bank instanceof Uint8Array && bank.length === NPC_BYTES);
  assert.ok(Number.isInteger(count) && count >= 0 && count <= 8); npcAddress(mapId, 0);
  return Array.from({ length: count }, (_, i) => mapId > 52 ? 0 : nativeNpcRead(bank, mapId, i));
}

export function verifyMapRecord(bytes, map, expectedSha, decoder) {
  assert.equal(sha(bytes), expectedSha, `Original map hash ${map.path}`); assert.equal(bytes.length, map.byteLength);
  // Independently walk the original header to bind the sprite count/table;
  // do not let edited JSON offsets select arbitrary convenient raw bytes.
  let cursor = 0;
  const u8 = () => { assert.ok(cursor < bytes.length, 'Truncated original map'); return bytes[cursor++]; };
  const u16 = () => u8() | (u8() << 8);
  const skip = n => { cursor += n; assert.ok(cursor <= bytes.length, 'Truncated original map'); };
  assert.equal(u8(), map.musicId); assert.equal(u8(), map.imageId);
  skip(u8()); skip(u8()); skip(u8());
  for (let group = 0; group < 3; group++) skip(u8() * 5);
  skip(u8() * 6); skip(u8());
  const count = u8(), placements = [];
  for (let i = 0; i < count; i++) {
    const offset = cursor, resourceId = u8(), x = u16(), y = u16(), eventId = x & 0x8000 ? u8() : null;
    placements.push({ offset, resourceId, x: x & 0x7fff, y, eventId });
  }
  assert.deepEqual(placements, map.sprites); assert.equal(cursor, map.conditions.offset);
  for (const section of [map.conditions, map.functions]) {
    assert.equal(bytes[section.offset], section.count); assert.equal(section.count, section.chunks.length);
    assert.equal(section.dataOffset, section.offset + 1 + section.count * section.lengthWidth);
    let position = 0;
    for (const [id, c] of section.chunks.entries()) {
      assert.equal(c.id, id); assert.equal(c.position, position);
      const table = section.offset + 1 + id * section.lengthWidth;
      assert.equal(section.lengthWidth === 1 ? bytes[table] : bytes.readUInt16LE(table), c.length);
      assert.equal(bytes.subarray(section.dataOffset + position, section.dataOffset + position + c.length).toString('hex'), c.hex);
      position += c.length;
    }
    assert.equal(position, section.length);
  }
  assert.equal(map.functions.offset, map.conditions.dataOffset + map.conditions.length);
  return map.functions.chunks.flatMap(c => decoder.decodeFunctionChunk(bytes.subarray(map.functions.dataOffset + c.position,
    map.functions.dataOffset + c.position + c.length), { mapId: map.id, chunkId: c.id })
    .filter(i => i.opcode === 30).map(i => ({ mapId: map.id, chunkId: c.id, offset: i.offset, operands: [...i.operands] })));
}

function readCorpus(root, decoder) {
  const read = name => JSON.parse(readFileSync(resolve(root, `public/assets/${name}.json`), 'utf8'));
  const mapsJson = read('maps'), manifest = read('manifest'), spritesJson = read('sprites'), records = [], sites = [];
  assert.deepEqual(mapsJson.maps.map(m => m.id), NPC_MAP_IDS);
  for (const map of mapsJson.maps) {
    const matches = manifest.records.filter(r => r.name === map.path); assert.equal(matches.length, 1);
    assert.match(map.path, /^mf\/_FILE_M_\d{2,3}$/);
    const bytes = readFileSync(resolve(root, '.analysis/rop1/analysis/records', map.path.replace('/', '_') + '.bin'));
    sites.push(...verifyMapRecord(bytes, map, matches[0].sha256, decoder));
    records.push({ name: map.path, sha256: sha(bytes) });
  }
  assert.equal(sha(records.map(r => `${r.name}:${r.sha256}`).join('\n')), NPC_CORPUS_SHA);
  const imageDimensions = {};
  for (const r of manifest.records.filter(r => r.name?.startsWith('mt/_IMG_M_'))) {
    const im = manifest.images.find(i => i.id === r.imageIds[0]); if (im) imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  return { context: { mapsJson, spritesJson, imageDimensions }, records, sites };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
function emptyMap(id, sprites = [], hex = '') {
  return { id, musicId: 0, imageId: 0, name: 'controlled NPC fixture', floor: '', sprites, doors: [],
    conditions: { chunks: [{ id: 0, hex: hex ? '00' : '' }, { id: 1, hex: '' }] },
    functions: { chunks: hex ? [{ id: 0, hex }] : [] }, strings: { entries: [] } };
}
function isolated(core, map) {
  return new core.GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } } });
}
export function stepNpcScene(session) {
  if (session.wait === 'dialogue') session.advanceDialogue();
  else if (session.wait === 'popup') session.dismissPopup();
  else if (session.wait === 'select') session.respondSelect(0);
  else { assert.ok(!['minigame', 'gameover', 'credits', 'blocked'].includes(session.wait), 'Unexpected NPC-route terminal'); session.didRender(); session.tick(); }
}

export async function runNpcAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const start = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop1-checkpoint-fast-audit.mjs', 'rop1-minigame-fast-audit.mjs', 'rop1-audio-fast-audit.mjs', 'source-fingerprint.mjs'].map(p => resolve(HERE, p))];
  const toolHashes = files.map(f => sha(readFileSync(f))), native = readNpcContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const [core, state, saves, decoder, actions] = await Promise.all(['src/packs/rop1/application/vm.js', 'src/platform/classic/state.js', 'src/packs/rop1/application/saves.js', 'src/platform/classic/script.js', 'src/packs/rop1/application/player-actions.js'].map(f => import(pathToFileURL(resolve(root, f)).href)));
  const corpus = readCorpus(root, decoder), maps = corpus.context.mapsJson.maps;
  const checks = [], routes = [], addCheck = (id, scope) => { const row = { id, scope, cases: 0, mismatches: 0, examples: [] }; checks.push(row);
    return (expected, actual, input) => { row.cases++; if (JSON.stringify(expected) !== JSON.stringify(actual)) { row.mismatches++; if (row.examples.length < 4) row.examples.push({ input, expected, actual }); } }; };
  const context = checkpointContext(), s = new core.GameSession(context), memory = checkpointMemory(); s.enterMap(110);
  const saved = addCheck('npc-checkpoint-byte-domains', '142 mapped bytes x256 values, four adjacent2-bit cells at a time; spare byte142 held zero; synthetic idle map110, not joint/story reachability');
  for (const [mapIndex, mapId] of NPC_MAP_IDS.entries()) for (let half = 0; half < 2; half++) for (let value = 0; value < 256; value++) {
    s.game.npcSwitches = {};
    for (let i = 0; i < 4; i++) state.writeNpcSwitch(s.game, mapId, half * 4 + i, (value >> ((3 - i) * 2)) & 3);
    const expected = new Uint8Array(NPC_BYTES); expected[mapIndex * 2 + half] = value;
    saves.saveGame(memory, saves.QUICK_SLOT, s); const next = saves.loadGame(memory, saves.QUICK_SLOT, context).session;
    saved(Buffer.from(expected).toString('hex'), Buffer.from(projectNpcBank(next.game.npcSwitches)).toString('hex'), { mapId, half, value }); memory.writes.length = 0;
  }
  const op = addCheck('all-corpus-op30-sites', 'Each original3-byte instruction isolated in actual VM; surrounding event conditions deliberately not executed');
  for (const site of corpus.sites) {
    const [index, motion] = site.operands, map = emptyMap(site.mapId, [], Buffer.from([30, index, motion]).toString('hex'));
    const session = isolated(core, map), bank = new Uint8Array(NPC_BYTES); nativeNpcWrite(bank, site.mapId, index, motion); session.enterMap(map.id);
    op({ live: motion, packed: Buffer.from(bank).toString('hex') }, { live: session.game.spriteMotions[index], packed: Buffer.from(projectNpcBank(session.game.npcSwitches)).toString('hex') }, site);
  }
  const entry = addCheck('npc-entry-restoration', '161 actual placed-sprite positions x4 prior values, actual enterMap/resolveSceneLayout over blank entry scripts; supplied prior state, not earned routes');
  for (const record of maps) for (let index = 0; index < record.sprites.length; index++) for (let motion = 0; motion < 4; motion++) {
    const map = emptyMap(record.id, record.sprites), session = isolated(core, map), bank = new Uint8Array(NPC_BYTES);
    state.writeNpcSwitch(session.game, record.id, index, motion); nativeNpcWrite(bank, record.id, index, motion); session.enterMap(record.id);
    entry(nativeNpcEntry(bank, record.id, record.sprites.length), actions.resolveSceneLayout(map, session.snapshot()).sprites.map(s => s.seq), { mapId: record.id, index, motion });
  }
  const reentry = addCheck('original-cutscene100-reentry', 'Both route flags; actual original100->5 script generates prior NPC motion, then explicit enterMap100; normal-play reentry reachability NOT established');
  const convergence = addCheck('cutscene100-first-write-control', 'First original op30 after explicit reentry resets0; supplied dialogue confirmations/paint receipts, not raster/native timing');
  for (const route of [0, 1]) {
    const session = new core.GameSession({ ...corpus.context, clearCount: route }); session.enterMap(100);
    const initial = { wait: session.wait, motion: session.game.spriteMotions[0] ?? 0 }, writes = []; let steps = 0;
    for (; steps < 4000 && session.mapId === 100; steps++) {
      writes.push(...session.drainEffects().filter(e => e.type === 'spriteMotion')); stepNpcScene(session);
    }
    assert.equal(session.mapId, 5, 'Original cutscene did not reach its decoded destination');
    const bank = projectNpcBank(session.game.npcSwitches), stored = session.game.npcSwitches[100]?.[0];
    session.enterMap(100); const actual = actions.resolveSceneLayout(maps.find(m => m.id === 100), session.snapshot()).sprites.map(s => s.seq);
    const atEntry = { wait: session.wait, alpha: session.alpha, black: session.black, sequences: actual };
    reentry(nativeNpcEntry(bank, 100, 2), actual, { route, stored }); session.drainEffects();
    let firstWrite = null, resetSteps = 0;
    for (; resetSteps < 2000 && !firstWrite; resetSteps++) { stepNpcScene(session); firstWrite = session.drainEffects().find(e => e.type === 'spriteMotion') ?? null; }
    assert.ok(firstWrite, 'Original cutscene first NPC reset was not reached');
    convergence({ index: 0, motion: 0, live: 0 }, { index: firstWrite.spriteIndex, motion: firstWrite.motion, live: session.game.spriteMotions[0] }, { route });
    routes.push({ route, initial, steps, writes, exitMap: 5, stored, atEntry, nativeEntry: nativeNpcEntry(bank, 100, 2), firstWrite, resetSteps });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((f, i) => sha(readFileSync(f)) === toolHashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 1, audit_kind: 'npc-packed-bank-and-entry-boundaries',
    status: !sealed ? 'INCOMPLETE' : checks.some(c => c.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_npc_story_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, native_sha256: native.native.sha256, reviewed_native: native.reviewed,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, toolHashes[i]])), original_records: corpus.records,
    census: { maps: maps.length, function_chunks: maps.reduce((n, m) => n + m.functions.chunks.length, 0), sites: corpus.sites,
      max_placed_sprites: Math.max(...maps.map(m => m.sprites.length)), motion_values: [...new Set(corpus.sites.map(s => s.operands[1]))].sort(),
      mapped_bytes: 142, spare_byte: 142, aliases_among_shipped_maps: NPC_MAP_IDS.length - new Set(NPC_MAP_IDS.map(id => npcAddress(id, 0).byte)).size },
    checks, routes, cases: checks.reduce((n, c) => n + c.cases, 0), mismatches: checks.reduce((n, c) => n + c.mismatches, 0), duration_ms: Math.round(performance.now() - start),
    not_checked: ['No native CPU, DES/filesystem, pixels/audio, physical input or full host save menu test',
      'Packed-bank sweep is bytewise with spare byte zero, not all joint states or every reachable checkpoint',
      'Original instructions isolated for361 sites; no claim all surrounding conditions/branches were traversed',
      'Entry sweep supplies prior state and blank C0; original100 run uses supplied route flag, acknowledgements and paint receipts',
      'Reentry100 is an explicit VM call after original100->5, NOT proof a normal player can revisit or see a wrong frame',
      'Native writer values outside shipped0..3 and negative/out-of-bank addresses are excluded, not masked into a false model',
      'Profile/options, other persistence/lifecycle paths and complete Pack1/2/3/4 coverage remain incomplete'] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop1-npc-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runNpcAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
