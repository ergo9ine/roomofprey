#!/usr/bin/env node
// Compare every original VFS payload byte with its retained dump, then rebuild
// every structured Pack1 web data file that has an extractor from those bytes.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { withTempDir } from '../../scripts/lib/node-resources.mjs';
import { buildCatalogs } from '../../scripts/extract_catalogs.mjs';
import { buildFont } from '../../scripts/extract_font.mjs';
import { buildLinkedText } from '../../scripts/extract_linked_text.mjs';
import { buildMinigames } from '../../scripts/extract_minigames.mjs';
import { rtcmCount, getRtcm } from '../../src/resources/native-menu-text.js';
import { getHelpBank } from '../../src/resources/native-help-text.js';
import { TRTI_BANK } from '../../src/resources/linked-text.js';
import { getNetworkBank } from '../../src/resources/native-network-text.js';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { readAssetVfs, nameHash } from './rop1-assets-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function compareBytes(original, served) {
  assert.ok(Buffer.isBuffer(original) && Buffer.isBuffer(served));
  const length = Math.max(original.length, served.length);
  let first = null, differences = 0;
  for (let i = 0; i < length; i++) {
    if (original[i] !== served[i]) { first ??= i; differences++; }
  }
  return { equal: differences === 0, differences, first_different_byte: first,
    original_bytes: original.length, served_bytes: served.length,
    original_sha256: sha(original), served_sha256: sha(served) };
}

export function parseLinkedBank(bytes, name) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length >= 6, `${name}: linked header`);
  const total = bytes.readUInt16LE(0), count = bytes.readUInt16LE(2);
  assert.equal(total, bytes.length, `${name}: linked total size`);
  assert.ok(count > 0 && 4 + count * 2 < bytes.length, `${name}: linked count`);
  const offsets = Array.from({ length: count }, (_, i) => bytes.readUInt16LE(4 + i * 2));
  assert.equal(offsets[0], 4 + count * 2, `${name}: linked first offset`);
  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const entries = offsets.map((start, id) => {
    const end = id + 1 < count ? offsets[id + 1] : total;
    assert.ok(start < end && end <= total, `${name}[${id}]: linked bounds`);
    assert.equal(bytes[end - 1], 0, `${name}[${id}]: NUL`);
    return { id, byte_offset: start, byte_length: end - start - 1,
      text: decoder.decode(bytes.subarray(start, end - 1)) };
  });
  return { name, size: bytes.length, sha256: sha(bytes), count, entries };
}

export function parseNameCatalog(bytes, expectedHashes) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length >= 6, 'Name catalog header');
  const count = bytes.readUInt32LE(0), names = [], seen = new Set();
  assert.equal(count, expectedHashes.size, 'Name catalog count');
  let offset = 4;
  for (let i = 0; i < count; i++) {
    const end = bytes.indexOf(0, offset);
    assert.ok(end > offset, `Name catalog entry ${i} bounds`);
    const entry = bytes.subarray(offset, end);
    assert.ok(entry.every(byte => byte >= 32 && byte <= 126), `Name catalog entry ${i} ASCII`);
    const name = entry.toString('ascii'), hash = nameHash(name);
    assert.ok(expectedHashes.has(hash) && !seen.has(hash), `Name catalog entry ${i} hash`);
    seen.add(hash); names.push(name); offset = end + 1;
  }
  assert.equal(offset, bytes.length, 'Name catalog exact EOF');
  return { count, size: bytes.length, sha256: sha(bytes), names };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

function runPython(script, apk, output, root) {
  return new Promise((done, reject) => {
    const child = spawn(process.env.ROP_AUDIT_PYTHON || 'python', [resolve(root, 'scripts', script), apk, '--output', output],
      { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', bytes => { stdout += bytes.toString('utf8'); if (stdout.length > 1_000_000) child.kill(); });
    child.stderr.on('data', bytes => { stderr += bytes.toString('utf8'); if (stderr.length > 1_000_000) child.kill(); });
    child.on('error', reject);
    child.on('close', (code, signal) => code === 0 && signal === null ? done(stdout.trim()) : reject(new Error(`${script} exit ${code}/${signal}: ${stderr.slice(0, 2000)}`)));
  });
}

function dataSources(jsons, records) {
  const indices = new Set();
  const byName = new Map(records.map(record => [record.name, record]));
  const add = (index, name) => {
    const record = records[index];
    assert.ok(record && record.kind === 'data' && record.name === name, `Data source ${index}/${name}`);
    indices.add(index);
  };
  for (const map of jsons.maps.maps) add(byName.get(map.path)?.index, map.path);
  for (const sprite of jsons.sprites.sprites) add(sprite.recordIndex, sprite.name);
  for (const source of Object.values(jsons.catalogs.sources)) add(source.recordIndex, source.name);
  for (const source of Object.values(jsons.font.source)) add(source.recordIndex, source.name);
  for (const source of Object.values(jsons['linked-text'].sources)) add(source.recordIndex, source.name);
  add(jsons.minigames.source.recordIndex, jsons.minigames.source.name);
  return indices;
}

export async function runByteCorpusAudit(root, output) {
  root = resolve(root); output = resolve(output);
  if (existsSync(output)) throw new Error('Refusing existing output');
  const started = performance.now(), before = fingerprint(root);
  const toolPaths = [fileURLToPath(import.meta.url), 'scripts/inspect_scripts.py', 'scripts/inspect_sprites.py',
    'scripts/extract_catalogs.mjs', 'scripts/extract_font.mjs', 'scripts/extract_linked_text.mjs', 'scripts/extract_minigames.mjs',
    'tools/rop-audit/rop1-assets-fast-audit.mjs', 'tools/rop-audit/rop1-opening-resource-fast-audit.mjs',
    'tools/rop-audit/source-fingerprint.mjs', 'src/resources/native-menu-text.js',
    'src/resources/native-help-text.js', 'src/resources/linked-text.js', 'src/resources/native-network-text.js']
    .map(path => resolve(root, path));
  const toolBefore = toolPaths.map(path => sha(readFileSync(path)));
  const apkPath = resolve(root, 'roomofprey1_64bit_v6.apk'), apk = readFileSync(apkPath);
  const vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3'), records = readAssetVfs(vfs);
  const payloadBytes = records.reduce((sum, record) => sum + record.size, 0);
  assert.equal(vfs.length - payloadBytes, records.length * 8, 'VFS header bytes');
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json')));
  // Served provenance: the assets were extracted from the v4 build, which
  // the served manifest correctly records. v6 equivalence (recorded here,
  // once): the v4 and v6 assets/data.vfs.mp3 members are byte-identical
  // (W5b preservation: all decompressed pack 1-4 assets compare equal),
  // so the vfsSha256 pin below proves the served records match the v6
  // APK on disk too.
  assert.equal(manifest.source.apkSha256, 'fecceae0de26bc20aa2b3c7ab46bab2066c5101f3c8cd19905bbe91254d0e70c');
  assert.equal(manifest.source.vfsSha256, sha(vfs));
  assert.equal(manifest.records.length, records.length);
  const rawDir = resolve(root, '.analysis/records');
  const expectedNames = new Set(), rawSnapshots = new Map();
  const rows = records.map(record => {
    const meta = manifest.records[record.index];
    assert.equal(meta.index, record.index);
    assert.equal(meta.hash, record.hash.toString(16).padStart(8, '0'));
    assert.equal(meta.size, record.size);
    assert.equal(meta.headerOffset, record.headerOffset);
    assert.equal(meta.payloadOffset, record.payloadOffset);
    assert.equal(meta.sha256, record.sha256);
    const name = `${String(record.index).padStart(4, '0')}-${meta.hash}.bin`;
    expectedNames.add(name);
    const path = resolve(rawDir, name);
    const dump = existsSync(path) ? readFileSync(path) : null;
    rawSnapshots.set(name, dump === null ? null : sha(dump));
    const comparison = dump === null ? { equal: false, missing: true } : compareBytes(record.bytes, dump);
    return { index: record.index, name: meta.name, kind: meta.kind, payload_offset: record.payloadOffset,
      ...comparison };
  });
  const initialRawNames = readdirSync(rawDir).sort();
  const extraDumps = initialRawNames.filter(name => !expectedNames.has(name));
  const rawDumpsUnchanged = () => {
    const currentNames = readdirSync(rawDir).sort();
    return currentNames.length === initialRawNames.length
      && currentNames.every((name, i) => name === initialRawNames[i])
      && [...rawSnapshots].every(([name, digest]) => {
        const path = resolve(rawDir, name);
        return digest === null ? !existsSync(path) : existsSync(path) && sha(readFileSync(path)) === digest;
      });
  };
  const rawDifferences = rows.filter(row => !row.equal).length + extraDumps.length;
  if (rawDifferences) {
    const after = fingerprint(root), toolAfter = toolPaths.map(path => sha(readFileSync(path)));
    const toolsUnchanged = toolBefore.every((digest, i) => digest === toolAfter[i]);
    const apkUnchanged = sha(readFileSync(apkPath)) === sha(apk);
    const rawUnchanged = rawDumpsUnchanged();
    const result = { schema_version: 1, pack: 1, audit_kind: 'rop1-apk-vfs-and-derived-json-byte-corpus',
      status: before.fingerprint === after.fingerprint && toolsUnchanged && apkUnchanged && rawUnchanged ? 'DIFFERENCES_FOUND' : 'INCOMPLETE',
      full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after,
      tools_unchanged: toolsUnchanged, apk_unchanged: apkUnchanged, raw_dumps_unchanged: rawUnchanged,
      apk_sha256: sha(apk), vfs_sha256: sha(vfs),
      tool_sha256: Object.fromEntries(toolPaths.map((path, i) => [basename(path), toolBefore[i]])),
      summary: { original_vfs_records: records.length, original_vfs_bytes: vfs.length,
        original_payload_bytes: payloadBytes, original_header_bytes: vfs.length - payloadBytes,
        raw_dump_byte_matches: rows.filter(row => row.equal).length, extra_raw_dumps: extraDumps.length,
        derived_json_byte_matches: 0, derived_json_count: 0, differing_artifacts: rawDifferences },
      raw_records: rows, extra_raw_dumps: extraDumps, derived_json: null,
      not_checked: ['Derived JSON and runtime text comparisons stopped because retained raw bytes differ from the original APK'],
      duration_ms: Math.round(performance.now() - started) };
    writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
    return result;
  }

  const { pythonSummaries, jsons, outputs } = await withTempDir('rop1-byte-corpus-', async (generatedDir) => {
    const paths = { maps: join(generatedDir, 'maps.json'), sprites: join(generatedDir, 'sprites.json') };
    const summaries = await Promise.all([
      runPython('inspect_scripts.py', apkPath, paths.maps, root),
      runPython('inspect_sprites.py', apkPath, paths.sprites, root),
    ]);
    const recordsDir = resolve(root, '.analysis/records'), manifestPath = resolve(root, 'public/assets/manifest.json');
    const fontPaths = Object.fromEntries([['rftc', 461], ['rfte', 462], ['rftk', 463], ['rftt', 464]]
      .map(([key, index]) => [key + 'Path', resolve(rawDir, `${String(index).padStart(4, '0')}-${manifest.records[index].hash}.bin`)]));
    const parsedJsons = {
      maps: JSON.parse(readFileSync(paths.maps)),
      sprites: JSON.parse(readFileSync(paths.sprites)),
      catalogs: buildCatalogs({ recordsDir, manifestPath }).catalogJson,
      font: buildFont(fontPaths).fontJson,
      'linked-text': buildLinkedText({ recordsDir, manifestPath }).linkedJson,
      minigames: buildMinigames({ recordsDir, manifestPath }).json,
    };
    const rebuilt = Object.fromEntries(Object.entries(parsedJsons).map(([name, value]) => [name,
      ['maps', 'sprites'].includes(name) ? readFileSync(paths[name]) : Buffer.from(JSON.stringify(value, null, 2) + '\n')]));
    const comparedOutputs = Object.fromEntries(Object.entries(rebuilt).map(([name, bytes]) => {
      const comparison = compareBytes(bytes, readFileSync(resolve(root, 'public/assets', `${name}.json`)));
      return [name, { ...comparison, regenerated_path: null }];
    }));
    return { pythonSummaries: summaries, jsons: parsedJsons, outputs: comparedOutputs };
  });
  const mapped = dataSources(jsons, manifest.records), derivedDataCount = mapped.size;
  const mapByteCensus = {
    maps: jsons.maps.maps.length,
    function_chunks: jsons.maps.maps.reduce((sum, map) => sum + map.functions.count, 0),
    condition_chunks: jsons.maps.maps.reduce((sum, map) => sum + map.conditions.count, 0),
    function_bytes: jsons.maps.maps.reduce((sum, map) => sum + map.functions.chunks.reduce((n, chunk) => n + chunk.length, 0), 0),
    condition_bytes: jsons.maps.maps.reduce((sum, map) => sum + map.conditions.chunks.reduce((n, chunk) => n + chunk.length, 0), 0),
    scene_strings: jsons.maps.maps.reduce((sum, map) => sum + map.strings.count, 0),
  };
  const runtimeBanks = [
    { name: 't/RTCM', texts: Array.from({ length: rtcmCount() }, (_, i) => ({ text: getRtcm(i) })) },
    { name: 't/RTH_TOUCH', texts: getHelpBank().map(entry => ({ text: entry.text, byte_offset: entry.byteOffset })) },
    { name: 't/RTI', texts: TRTI_BANK.map(text => ({ text })) },
    { name: 't/_T_N', texts: getNetworkBank().map(entry => ({ text: entry.text, byte_offset: entry.byteOffset })) },
  ];
  const runtimeText = runtimeBanks.map(({ name, texts }) => {
    const meta = manifest.records.find(record => record.name === name);
    assert.ok(meta && meta.kind === 'data', `${name}: original data record`);
    const original = parseLinkedBank(records[meta.index].bytes, name);
    const differences = original.entries.flatMap((entry, id) => {
      const web = texts[id];
      return web && entry.text === web.text && (web.byte_offset === undefined || web.byte_offset === entry.byte_offset)
        ? [] : [{ id, byte_offset: entry.byte_offset, original_text: entry.text,
          web_text: web?.text ?? null, web_byte_offset: web?.byte_offset ?? null }];
    });
    if (texts.length !== original.count) differences.push({ count_original: original.count, count_web: texts.length });
    mapped.add(meta.index);
    return { record: meta.index, name, source_sha256: original.sha256, entries: original.count, differences };
  });
  const sourceOnlyNames = ['t/RTH', 't/_T_M', 't/_T_MD', 't/_T_R'];
  const sourceOnlyText = sourceOnlyNames.map(name => {
    const meta = manifest.records.find(record => record.name === name);
    assert.ok(meta && meta.kind === 'data', `${name}: original data record`);
    const bank = parseLinkedBank(records[meta.index].bytes, name);
    mapped.add(meta.index);
    return { record: meta.index, name, source_sha256: bank.sha256, size: bank.size, entries: bank.count,
      status: 'SOURCE_ONLY_NO_WEB_TEXT_PAIR' };
  });
  const alternateCatalog = jsons.catalogs.sources['6'].alternate;
  assert.ok(alternateCatalog && manifest.records[alternateCatalog.recordIndex]?.name === alternateCatalog.name);
  mapped.add(alternateCatalog.recordIndex);
  const unnamed = manifest.records.filter(record => record.kind === 'data' && record.name === null);
  assert.equal(unnamed.length, 1, 'One original name catalog');
  const catalogMeta = unnamed[0];
  const nameCatalog = parseNameCatalog(records[catalogMeta.index].bytes,
    new Set(records.filter(record => record.index !== catalogMeta.index).map(record => record.hash)));
  mapped.add(catalogMeta.index);
  const unmapped = manifest.records.filter(record => record.kind === 'data' && !mapped.has(record.index))
    .map(record => ({ index: record.index, name: record.name, size: record.size }));
  const after = fingerprint(root), toolAfter = toolPaths.map(path => sha(readFileSync(path)));
  const toolsUnchanged = toolBefore.every((digest, i) => digest === toolAfter[i]);
  const apkUnchanged = sha(readFileSync(apkPath)) === sha(apk);
  const rawUnchanged = rawDumpsUnchanged();
  const sealed = before.fingerprint === after.fingerprint && toolsUnchanged && apkUnchanged && rawUnchanged;
  const differences = rows.filter(row => !row.equal).length + extraDumps.length
    + Object.values(outputs).filter(row => !row.equal).length + runtimeText.reduce((sum, bank) => sum + bank.differences.length, 0);
  const status = sealed ? differences ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE';
  const result = { schema_version: 1, pack: 1, audit_kind: 'rop1-apk-vfs-and-derived-json-byte-corpus', status,
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: toolsUnchanged,
    apk_unchanged: apkUnchanged, raw_dumps_unchanged: rawUnchanged,
    apk_sha256: sha(apk), vfs_sha256: sha(vfs),
    tool_sha256: Object.fromEntries(toolPaths.map((path, i) => [basename(path), toolBefore[i]])),
    summary: { original_vfs_records: records.length, original_vfs_bytes: vfs.length,
      original_payload_bytes: payloadBytes, original_header_bytes: vfs.length - payloadBytes,
      raw_dump_byte_matches: rows.filter(row => row.equal).length, extra_raw_dumps: extraDumps.length,
      derived_json_byte_matches: Object.values(outputs).filter(row => row.equal).length,
      derived_json_count: Object.keys(outputs).length, derived_json_data_records: derivedDataCount,
      runtime_text_banks: runtimeText.length,
      runtime_text_entries: runtimeText.reduce((sum, bank) => sum + bank.entries, 0),
      source_only_text_banks: sourceOnlyText.length, name_catalog_entries: nameCatalog.count,
      paired_data_records: derivedDataCount + runtimeText.length,
      source_only_data_records: sourceOnlyText.length + 2,
      accounted_data_records: mapped.size, map_byte_census: mapByteCensus,
      unmapped_data_records: unmapped.length, differing_artifacts: differences },
    raw_records: rows, extra_raw_dumps: extraDumps, derived_json: outputs,
    runtime_text: runtimeText, source_only_text: sourceOnlyText,
    alternate_catalog: { record: alternateCatalog.recordIndex, name: alternateCatalog.name,
      source_sha256: alternateCatalog.sha256, status: 'SOURCE_ONLY_NON_TOUCH_VARIANT' },
    name_catalog: { record: catalogMeta.index, count: nameCatalog.count, size: nameCatalog.size, sha256: nameCatalog.sha256 },
    python_extractors: { scripts: ['inspect_scripts.py', 'inspect_sprites.py'], summaries: pythonSummaries },
    unmapped_data_records: unmapped,
    not_checked: ['Four source-only text banks, the non-touch catalog variant and the VFS name catalog have no paired web gameplay data',
      'Image/audio web payloads and final pixels/sound are checked by separate tools',
      'Byte-identical source data does not prove original ARM behavior or every input/OS path'],
    duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  return result;
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!['--root', '--output'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--'))
      throw new Error('Usage: --root PATH --output NEW_FILE');
    seen.add(key); const value = args[++i]; if (key === '--root') root = value; else output = value;
  }
  assert.ok(output, 'New --output required');
  const result = await runByteCorpusAudit(root, output);
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, duration_ms: result.duration_ms }, null, 2));
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : result.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(error => { console.error(error.stack); process.exitCode = 2; });
