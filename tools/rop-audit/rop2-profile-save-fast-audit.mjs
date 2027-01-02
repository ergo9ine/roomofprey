#!/usr/bin/env node

// Original option-file contracts + actual web boot/menu/save boundaries on the
// real modular host lanes. No browser, user storage, native CPU/DES, or
// network/consent actions.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { applyRoP2OptionIntents, dispatchRoP2OptionIntent } from '../../src/packs/rop2/adapters/options.js';
import { persistRoP2Profile } from '../../src/packs/rop2/adapters/save-flows.js';
import { restoreRop2SavedProfile } from '../../src/packs/rop2/adapters/session.js';
import { readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';
import { createEndSaveHost, extractEndSaveHost } from './rop2-collection-save-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = b => createHash('sha256').update(b).digest('hex');
export const BOOT_OPTIONS = Object.freeze([1, 1, 1, 4, 0, 1, 0]);
export const ANDROID_MAX = Object.freeze([2, 2, 2, 5, 2, 2, 2]);
const ending30 = b => b.map((v, i) => i === 3 ? v & 63 : v);

export function readProfileContract(bytes) {
  const native = readReviewedRop2Native(bytes), w = a => native.read(a, 4).readUInt32LE();
  const branch = (at, target) => { const word = w(at); assert.equal((word >>> 25) & 7, 5);
    assert.equal((at + 8 + ((word & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const pair of [[0x5c1a4, 0x468c4], [0x468f0, 0x46954], [0x46954, 0x4681c],
    [0x46938, 0x1d56c], [0x4688c, 0x40290], [0x468a4, 0x46690], [0x41500, 0x416a8],
    [0x41520, 0x1d56c], [0x41714, 0x41524], [0x46778, 0x46690], [0x46a74, 0x469b0]]) branch(...pair);
  for (const [at, expected] of [[0x5c114, 0xe3a05001], [0x5c12c, 0xe5c35000],
    [0x466bc, 0xe3530007], [0x466ec, 0xe5cd300f], [0x46920, 0xe3560007],
    [0x4692c, 0xe3a02004], [0x46948, 0xe5c32000], [0x4683c, 0xe3a01004],
    [0x416d4, 0x03a03003], [0x41518, 0xe3a02004], [0x4675c, 0xe3530008]]) assert.equal(w(at), expected);
  const literal = at => { const word = w(at); assert.equal((word >>> 16) & 15, 15); assert.ok(word & 0x800000);
    return w(at + 8 + (word & 0xfff)); };
  const got = 0x466a8 + literal(0x46694); assert.equal(got, 0x8bd58);
  const slots = [0x46698, 0x466c4, 0x466d8, 0x5c124].map(at => got + literal(at));
  assert.deepEqual(slots.map(w), [0xa1854, 0xa1464, 0xa33cb, 0x97fbe]);
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => w(0x8d324 + i * 4)), [6, 2, 2, 5, 2, 2, 2, 0]);
  assert.deepEqual([...native.read(0x8d488, 5)], [7, 10, 13, 16, 19]);
  const spans = [[0x46690, 148], [0x46724, 100], [0x46788, 148], [0x4681c, 168],
    [0x468c4, 172], [0x46970, 492], [0x414d4, 116], [0x416a8, 112], [0x5c108, 172],
    [0x40290, 48], [0x8d324, 32], [0x8d488, 5], ...slots.map(at => [at, 4])];
  return { native, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}
function bytesOf(list, length) {
  assert.ok(Array.isArray(list) && list.length === length);
  for (let i = 0; i < list.length; i++) assert.ok(Number.isInteger(list[i]) && list[i] >= 0 && list[i] <= 255);
  return list;
}
export function nativeProfileRecord({ options, endings, smsAgreeCount = 0 }) {
  bytesOf(options, 7); bytesOf(endings, 4); bytesOf([smsAgreeCount], 1);
  return Buffer.from([...options, ...endings, smsAgreeCount]);
}
export function nativeProfileDecode(bytes) {
  assert.ok(bytes instanceof Uint8Array && bytes.length === 12);
  return { options: [...bytes.subarray(0, 7)], endings: [...bytes.subarray(7, 11)], smsAgreeCount: bytes[11] };
}
export function nativeCollectionProfile(stored, endings) {
  bytesOf(endings, 4); assert.ok(stored === null || (stored instanceof Uint8Array && stored.length === 12));
  // Android MainFrame_Initialize forces on/off mode1. The unreachable mode0
  // seeds differ: setFirst uses4, SaveEndSwitch uses3; never conflate them.
  const out = stored === null ? nativeProfileRecord({ options: BOOT_OPTIONS, endings: [0, 0, 0, 0] }) : Buffer.from(stored);
  out.set(endings, 7); return out;
}
export function androidOptionVectors() {
  return ANDROID_MAX.reduce((rows, max) => rows.flatMap(row => Array.from({ length: max }, (_, v) => [...row, v])), [[]]);
}
export function nativeOptionCycle(values, row, direction) {
  bytesOf(values, 7); assert.ok(Number.isInteger(row) && row >= 0 && row < 7); assert.ok(['left', 'right'].includes(direction));
  values.forEach((v, i) => assert.ok(v < ANDROID_MAX[i]));
  const next = [...values]; next[row] = row === 0 ? 1 - values[row] : (values[row] + (direction === 'left' ? ANDROID_MAX[row] - 1 : 1)) % ANDROID_MAX[row];
  // Row5 vibration (1=ON, 0=OFF): native SM_Vibrator gate 0x7197c..0x71984
  // loads _isVibrator, compares to 0 and returns without vibrating when OFF.
  const feedback = row === 0 || ((row === 1 || row === 2) && next[row] === 1) ? [{ type: 'menuSfx' }]
    : row === 5 && next[row] === 1 ? [{ type: 'vibrate', ms: 500 }] : [];
  return { values: next, feedback };
}

/**
 * Extract the real profile boot/save declarations from the modular host files.
 * Accepts a single (combined) source string or the per-lane source object.
 * @param {string | { saveFlowsSrc?: string, optionsSrc?: string, sessionSrc?: string, sessionBridgeSrc?: string }} source
 * @returns {{ base: any, boot: string, functions: string, hashes_lf: Record<string, string> }}
 */
export function extractProfileHost(source) {
  const names = ['persistRoP2Profile', 'applyRoP2OptionIntents', 'dispatchRoP2OptionIntent', 'restoreRop2SavedProfile'];
  const texts = typeof source === 'string' ? [source]
    : [source?.saveFlowsSrc, source?.optionsSrc, source?.sessionSrc, source?.sessionBridgeSrc]
      .filter(text => typeof text === 'string');
  const found = new Map(names.map(name => [name, []]));
  for (const text of texts) {
    const walk = (node) => {
      if (!node?.type) return;
      if (node.type === 'FunctionDeclaration' && found.has(node.id?.name)) found.get(node.id.name).push({ text, node });
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(walk); else if (value?.type) walk(value);
      }
    };
    walk(parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  }
  const declarations = names.map((name) => {
    const list = found.get(name);
    assert.equal(list.length, 1, `Expected unique ${name} declaration`);
    return [name, list[0].text.slice(...list[0].node.range), list[0].node];
  });
  const boots = [];
  const walkBoot = (node) => {
    if (!node?.type) return;
    if (node.type === 'TryStatement') {
      const decl = node.block.body[0]?.declarations?.[0], call = decl?.init?.callee;
      if (decl?.id?.name === 'savedProfile' && call?.property?.name === 'loadProfile'
        && call.object?.object?.name === 'host' && call.object?.property?.name === 'saves') boots.push(node);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walkBoot); else if (value?.type) walkBoot(value);
    }
  };
  walkBoot(declarations.find(([name]) => name === 'restoreRop2SavedProfile')[2]);
  assert.equal(boots.length, 1, 'Expected unique actual Pack2 profile boot try/catch');
  const byName = Object.fromEntries(declarations.map(([name, text]) => [name, text]));
  const bridgeSource = typeof source === 'string' ? source : (source?.sessionBridgeSrc ?? texts.join('\n'));
  return { base: extractEndSaveHost(bridgeSource), boot: byName.restoreRop2SavedProfile,
    functions: [byName.persistRoP2Profile, byName.applyRoP2OptionIntents, byName.dispatchRoP2OptionIntent].join('\n'),
    hashes_lf: Object.fromEntries(declarations.map(([name, text]) => [name, sha(text.replace(/\r\n/g, '\n'))])) };
}
export function createProfileHost(extracted, modules) {
  const h = createEndSaveHost(extracted?.base, modules), audio = [], canvas = { dataset: {} };
  const host = { saves: h.saves, audio: {
    handle(e) { assert.equal(e.type, 'options'); assert.equal(e.row, 0); audio.push({ kind: 'master', value: e.value }); },
    setBgmEnabled(enabled) { audio.push({ kind: 'bgm', enabled }); },
  } };
  const c = h.c;
  c.canvas = canvas;
  c.state.session.host = host;
  const saveFlows = modules?.saveFlows ?? { persistRoP2Profile };
  const optionsHost = modules?.optionsHost ?? { applyRoP2OptionIntents, dispatchRoP2OptionIntent };
  const sessionHost = modules?.sessionHost ?? { restoreRop2SavedProfile };
  c.dispatchRoP2OptionIntent = (intent, opts) => optionsHost.dispatchRoP2OptionIntent(c, intent, opts);
  c.applyRoP2OptionIntents = (persisted7) => optionsHost.applyRoP2OptionIntents(c, persisted7);
  c.persistRoP2Profile = () => saveFlows.persistRoP2Profile(c);
  const overrideSession = modules?.overrideSession;
  const baseSession = typeof overrideSession === 'function' ? overrideSession(h.session) : (overrideSession ?? h.session);
  c.rop2.session = typeof extracted?.overrideImport === 'function'
    ? new Proxy(baseSession, { get(target, prop) {
      if (prop === 'importRoP2Profile') return extracted.overrideImport;
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    } })
    : baseSession;
  const clearObservations = () => { audio.length = 0; h.events.length = 0; h.storage.writes.length = 0; canvas.dataset = {}; };
  return { ...h, canvas, audio,
    resetLive(options = BOOT_OPTIONS, endings = [0, 0, 0, 0]) { h.session.setRoP2Options([...options, 0]); h.session.profile.endings = [...endings]; clearObservations(); },
    seed(profile, via = 'sob') {
      assert.ok(['sob', 'profile'].includes(via)); const record = nativeProfileRecord(profile);
      h.storage.setItem(h.keys.sobKey, JSON.stringify({ format: 'roomofprey2-native-sob-v1', sob: record.toString('hex') }));
      h.storage.removeItem(h.keys.profileKey);
      if (via === 'profile') h.storage.setItem(h.keys.profileKey, JSON.stringify({ format: modules.registry.ROP2_PACK.storage.profileFormat,
        version: 1, options: [...profile.options], endings: [...profile.endings] }));
      clearObservations(); return record;
    },
    clearProfile() { h.storage.removeItem(h.keys.sobKey); h.storage.removeItem(h.keys.profileKey); clearObservations(); },
    readSob() { const raw = h.storage.getItem(h.keys.sobKey); return raw ? Buffer.from(JSON.parse(raw).sob, 'hex') : null; },
    boot() { sessionHost.restoreRop2SavedProfile(c); return { options: h.session.getRoP2Options().slice(0, 7), endings: [...h.session.profile.endings],
      applied: canvas.dataset.rop2OptionsApplied ?? null, error: canvas.dataset.rop2SaveError ?? null, audio: [...audio] }; },
    persist() { return saveFlows.persistRoP2Profile(c); }, clearObservations };
}
function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }

export async function runProfileAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop2-collection-save-fast-audit.mjs', 'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map(f => resolve(HERE, f))];
  const hashes = files.map(f => sha(readFileSync(f))), proof = readProfileContract(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32')));
  const [core, registry, saves, gameover, codec, options, cadence, hostState, sessionBridge, saveFlows, optionsHost, sessionHost] = await Promise.all(['src/packs/rop2/application/vm.js', 'src/game/registry.js', 'src/packs/rop2/adapters/ui/saves.js',
    'src/packs/rop2/adapters/ui/game-over.js', 'src/packs/rop2/domain/saves.js', 'src/packs/rop2/domain/options.js', 'src/packs/rop2/domain/cadence.js',
    'src/packs/rop2/adapters/state.js', 'src/packs/rop2/adapters/session-bridge.js', 'src/packs/rop2/adapters/save-flows.js',
    'src/packs/rop2/adapters/options.js', 'src/packs/rop2/adapters/session.js'].map(f => import(pathToFileURL(resolve(root, f)).href)));
  const extracted = extractProfileHost({
    saveFlowsSrc: readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'save-flows.js'), 'utf8'),
    optionsSrc: readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'options.js'), 'utf8'),
    sessionSrc: readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'session.js'), 'utf8'),
    sessionBridgeSrc: readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'session-bridge.js'), 'utf8'),
  });
  const hostModules = { core, registry, saves, gameover, options, cadence, hostState, sessionBridge, saveFlows, optionsHost, sessionHost };
  const h = createProfileHost(extracted, hostModules), checks = [], vectors = androidOptionVectors();
  const add = (id, scope, classification = 'in_scope') => { const row = { id, scope, classification, cases: 0, mismatches: 0, examples: [] }; checks.push(row);
    return (expected, actual, context) => { row.cases++; if (JSON.stringify(expected) !== JSON.stringify(actual)) { row.mismatches++;
      if (row.examples.length < 4) row.examples.push({ context, expected, actual }); } }; };
  const raw = add('sob-codec-bytes', 'Each of12 bytes x256, independent encode and decode; raw codec only, not applying invalid options');
  for (let offset = 0; offset < 12; offset++) for (let value = 0; value < 256; value++) {
    const b = nativeProfileRecord({ options: BOOT_OPTIONS, endings: [1, 2, 4, 8] }); b[offset] = value;
    const p = nativeProfileDecode(b); raw(b.toString('hex'), Buffer.from(codec.encodeOptionSave(p)).toString('hex'), { offset, value, phase: 'encode' });
    raw(p, codec.decodeOptionSave(b), { offset, value, phase: 'decode' });
  }
  const transitions = add('option-menu-transitions', 'All320 Android option vectors x7 rows x2 directions; values, feedback and dirty12-byte save');
  const clean = add('option-menu-clean-close', 'All320 vectors, no change means no write');
  const normal = add('profile-normal-save', 'All320 Android option vectors through actual app persist -> export -> save adapter; SMS0');
  const boot = add('profile-boot-valid', 'All320 option vectors x SOB-only and mirrored transport, actual app boot and row0/1 audio handoff; no hardware outputs');
  for (const values of vectors) {
    const state = options.synchOptions(options.createRoP2Options([...values, 0]));
    clean({ changed: false, bytes: null }, options.ifChangeThenSave(state, [1, 2, 4, 8]), { values });
    for (let row = 0; row < 7; row++) for (const direction of ['left', 'right']) {
      const expected = nativeOptionCycle(values, row, direction), out = options.cycleOption(state, row, direction), saved = options.ifChangeThenSave(out.state, [1, 2, 4, 8]);
      transitions({ ...expected, changed: true, bytes: nativeProfileRecord({ options: expected.values, endings: [1, 2, 4, 8] }).toString('hex') },
        { values: [...out.state.values.slice(0, 7)], feedback: out.feedback, changed: saved.changed, bytes: saved.bytes ? Buffer.from(saved.bytes).toString('hex') : null }, { values, row, direction });
    }
    h.resetLive(values, [1, 2, 4, 8]); h.persist();
    normal(nativeProfileRecord({ options: values, endings: [1, 2, 4, 8] }).toString('hex'), h.readSob()?.toString('hex'), { values });
    for (const via of ['sob', 'profile']) {
      h.resetLive(); h.seed({ options: values, endings: [1, 2, 4, 8] }, via); const observed = h.boot();
      boot({ options: values, endings: [1, 2, 4, 8], applied: values.join(','), error: null,
        audio: [{ kind: 'master', value: values[0] }, { kind: 'bgm', enabled: values[1] !== 0 }] }, observed, { values, via });
    }
  }
  const collection = add('collection-stored-options', 'All320 stored x320 live valid vectors; native patches ending bytes7..10 ONLY; supplied differing states');
  const liveControl = add('collection-live-options-control', 'The same102400 calls must leave live option RAM unchanged');
  const missing = add('collection-absent-sob', 'All320 live vectors, absent SOB uses original defaults not live values; conditional file absence');
  h.resetLive(); assert.equal(h.saves.saveRun(), true); // Existing valid at/ia; their unrelated fields are outside this audit.
  for (const storedValues of vectors) for (const liveValues of vectors) {
    h.resetLive(liveValues, [2, 4, 8, 16]); const stored = h.seed({ options: storedValues, endings: [1, 2, 4, 8] });
    assert.equal(h.saves.flushCollectionSave(), true);
    collection(nativeCollectionProfile(stored, [2, 4, 8, 16]).toString('hex'), h.readSob()?.toString('hex'), { storedValues, liveValues });
    liveControl(liveValues, h.session.getRoP2Options().slice(0, 7), { storedValues, liveValues });
  }
  for (const values of vectors) {
    h.resetLive(values, [2, 4, 8, 16]); h.clearProfile(); assert.equal(h.saves.flushCollectionSave(), true);
    missing(nativeCollectionProfile(null, [2, 4, 8, 16]).toString('hex'), h.readSob()?.toString('hex'), { values });
  }
  const endings = add('boot-ending-restore', '4 ending bytes x256 xzero/pre-existing valid live bank; compare assigned IDs0..29, not reserved bits; repeat boot is a supplied conditional boundary');
  const reserved = add('boot-reserved-ending-bits', 'Raw byte copy including unused ending bits30/31, zero initial bank; not an assigned-ending gameplay failure', 'unused_bits');
  for (let slot = 0; slot < 4; slot++) for (let value = 0; value < 256; value++) {
    const stored = [0, 0, 0, 0]; stored[slot] = value;
    for (const current of [[0, 0, 0, 0], [255, 255, 255, 63]]) {
      h.resetLive(BOOT_OPTIONS, current); h.seed({ options: BOOT_OPTIONS, endings: stored }); const out = h.boot(); assert.equal(out.error, null);
      endings(ending30(stored), ending30(out.endings), { slot, value, current });
      if (current.every(v => v === 0)) reserved(stored, out.endings, { slot, value });
    }
  }
  const firstLive = add('first-boot-live-defaults', 'Actual app ignores adapter via=default value3 and keeps original Android live sound1; all applied rows checked');
  const firstFile = add('first-boot-default-file', 'Native missing-file ReadFile -> setFirst -> saveFile; web actual boot storage boundary');
  const firstHost = createProfileHost(extracted, hostModules);
  const first = firstHost.boot(); // Fresh storage: no at, ia, sob or JSON profile.
  firstLive({ options: [...BOOT_OPTIONS], endings: [0, 0, 0, 0], applied: BOOT_OPTIONS.join(','), error: null,
    audio: [{ kind: 'master', value: 1 }, { kind: 'bgm', enabled: true }] }, first, {});
  firstFile(nativeProfileRecord({ options: BOOT_OPTIONS, endings: [0, 0, 0, 0] }).toString('hex'), firstHost.readSob()?.toString('hex') ?? null, {});
  const sms = add('sms-collection-preservation', 'All256 existing SMS bytes, current port intentionally persists0 by existing network-consent exclusion', 'policy_excluded');
  for (let count = 0; count < 256; count++) {
    h.resetLive(); const stored = h.seed({ options: BOOT_OPTIONS, endings: [0, 0, 0, 0], smsAgreeCount: count });
    assert.equal(h.saves.flushCollectionSave(), true); sms(nativeCollectionProfile(stored, [0, 0, 0, 0]).toString('hex'), h.readSob()?.toString('hex'), { count });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((f, i) => sha(readFileSync(f)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  const inScope = checks.filter(c => c.classification === 'in_scope');
  return { schema_version: 1, pack: 2, audit_kind: 'option-profile-save-boot',
    status: !sealed ? 'INCOMPLETE' : inScope.some(c => c.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_profile_story_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])),
    native_sha256: proof.native.sha256, reviewed_native: proof.reviewed, host_methods_lf: { ...extracted.base.hashes_lf, ...extracted.hashes_lf },
    android_option_vectors: vectors.length, checks, cases: checks.reduce((n, c) => n + c.cases, 0), mismatches: checks.reduce((n, c) => n + c.mismatches, 0),
    in_scope_cases: inScope.reduce((n, c) => n + c.cases, 0), in_scope_mismatches: inScope.reduce((n, c) => n + c.mismatches, 0), duration_ms: Math.round(performance.now() - started),
    not_checked: ['No original CPU/DES/filesystem or actual user storage; no SMS/network operation',
      'Menu reducer values/feedback/dirty-save and actual app profile boot/save only; no full option UI routing or rendered output',
      'Audio boundary is a recording double; frame speed/vibration/map/text consumers and hardware effects not certified here',
      'Collection save inputs may have differing live/saved options; normal story reachability of that divergence not proven',
      'Boot with pre-existing endings is a supplied boundary; native ReadFile has a direct Initialize caller, not a proven repeated normal-load route',
      'Reserved ending bits30/31 and intentionally excluded SMS are separate from in-scope findings',
      'Malformed/out-of-range profile files, JSON/SOB conflicts, write errors, full story and Pack1/2/3/4 coverage remain incomplete'] };
}
async function main() {
  const args = process.argv.slice(2), seen = new Set(); let root = process.cwd(), output;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; if (!['--root', '--output'].includes(flag) || seen.has(flag) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-profile-save-fast-audit.mjs [--root path] [--output new-file.json]');
    seen.add(flag); const value = resolve(args[++i]); if (flag === '--root') root = value; else output = value;
  }
  if (output && existsSync(output)) throw new Error(`EEXIST: evidence is not overwritten: ${output}`);
  const r = await runProfileAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
