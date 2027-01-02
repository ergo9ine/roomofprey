#!/usr/bin/env node

// Original-script local return routes through the real boot/VM and extracted
// app handlers. Not a native CPU, browser, pixel or full-story oracle.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { decodeBranchTable, readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Modular Pack-3 host lane sources the fast audits read (no monolithic entrypoint). */
export const ROP3_HOST_LANE_FILES = Object.freeze([
  'src/packs/rop3/adapters/minigames.js',
  'src/packs/rop3/adapters/input-router.js',
  'src/packs/rop3/adapters/room-paint.js',
  'src/packs/rop3/adapters/frame-loop.js',
  'src/packs/rop3/adapters/session-bridge.js',
]);

/**
 * Read the modular host lane sources for seam extraction.
 * @param {string} root
 * @param {readonly string[]} [files]
 * @returns {string[]}
 */
export function readRop3HostLaneSources(root, files = ROP3_HOST_LANE_FILES) {
  return files.map((file) => readFileSync(resolve(root, file), 'utf8'));
}

/**
 * @param {string | string[]} source
 * @param {string[]} extraSources
 * @returns {string[]}
 */
function normalizeHostSources(source, extraSources) {
  return Array.isArray(source) ? source : [source, ...extraSources];
}

/**
 * Render one session-adapter property as method-shorthand text so the
 * historical `const rop3Session=({...});` hash surface stays recognizable
 * across the modular arrow-function lane style.
 * @param {string} source
 * @param {any} property
 * @returns {string}
 */
function renderAdapterProperty(source, property) {
  if (property.method) return source.slice(...property.range);
  const name = property.key?.name ?? property.key?.value;
  /** @type {any} */
  const value = property.value;
  const params = (value?.params ?? []).map((param) => source.slice(...param.range)).join(', ');
  if (value?.body?.type === 'BlockStatement') return `${name}(${params}) ${source.slice(...value.body.range)}`;
  return `${name}(${params}) { return ${source.slice(...value.body.range)}; }`;
}

/**
 * Extract named host functions and session-adapter methods from one or more
 * modular lane sources (or synthetic source strings supplied by tests).
 * @param {string | string[]} source
 * @param {string[]} extraSources
 * @param {Set<string>} names
 * @param {Set<string>} methods
 * @param {string} label - error prefix, e.g. 'return'
 * @returns {{ source: string, hashes: Record<string, string> }}
 */
export function extractSessionHostSeams(source, extraSources, names, methods, label) {
  const found = new Map(), adapters = new Map();
  const add = (where, name, text) => {
    assert.equal(where.has(name), false, `Duplicate ${label} seam ${name}`);
    where.set(name, text);
  };
  for (const text of normalizeHostSources(source, extraSources)) {
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) add(found, node.id.name, text.slice(...node.range));
      if (node.type === 'Property' && methods.has(node.key?.name)
        && (node.method || node.value?.type === 'ArrowFunctionExpression' || node.value?.type === 'FunctionExpression')) {
        add(adapters, node.key.name, renderAdapterProperty(text, node));
      }
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) { for (const child of value) if (child?.type) walk(child); }
        else if (value?.type) walk(value);
      }
    };
    walk(parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  }
  for (const name of names) assert.ok(found.has(name), `Missing ${label} seam ${name}`);
  for (const name of methods) assert.ok(adapters.has(name), `Missing ${label} adapter ${name}`);
  const adapterText = `const rop3Session=({${[...adapters.values()].join(',\n')}});`;
  return {
    source: [...found.values(), adapterText].join('\n'),
    hashes: Object.fromEntries([...found, ...adapters].map(([name, text]) => [name, sha(text.replace(/\r\n/g, '\n'))])),
  };
}

/**
 * Read the linked-text bank next to the audit module's repository checkout.
 * Callers auditing a different root must pass the root's parsed JSON.
 * @returns {any | null}
 */
export function readDefaultRop3LinkedText() {
  try { return JSON.parse(readFileSync(resolve(HERE, '../../public/assets3/linked-text.json'), 'utf8')); } catch { return null; }
}

/**
 * Seed the real lane's `t/T_MINI` / `t/T_TOUCH_MINI` bank. Callers may pass
 * parsed/prefetched data; otherwise the injected fetchJson is used, with the
 * repository's staged linked-text bank as the last resort. A failure is left
 * on `canvas.dataset.rop3MiniTextError` so mounts fail their text-bank gate.
 * @param {any} c
 * @param {{ linkedText?: any, miniTexts?: any, fetchJson?: any }} [options]
 * @returns {Promise<void>}
 */
export async function seedRop3MiniTexts(c, { linkedText = null, miniTexts = null, fetchJson = null } = {}) {
  if (miniTexts) { c.state.art.miniTexts = miniTexts; return; }
  try {
    const bank = linkedText ?? (typeof fetchJson === 'function' ? await fetchJson('linked-text.json') : readDefaultRop3LinkedText());
    if (bank) c.state.art.miniTexts = c.parseRoP3MiniTexts(bank);
  } catch (error) {
    c.canvas.dataset.rop3MiniTextError = String(error?.message ?? error);
  }
}

/**
 * Build the shared Pack-3 host context used by the live audit runners. All
 * mutable state comes from the real `createRop3HostState`; missing cross-lane
 * methods resolve to inert no-ops exactly like the extracted-harness proxies
 * did, while every owned seam executes the real modular lane.
 * @param {{ boot: any, renderer: any, fetchJson?: any, lanes?: any, events?: any[] }} args
 * @returns {{ c: any, canvas: any, events: any[] }}
 */
export function createRop3AuditContext({ boot, renderer, fetchJson = null, lanes = null, events = [] }) {
  const hostLanes = lanes ?? requireRop3HostLanes();
  if (!hostLanes?.state?.createRop3HostState || !hostLanes?.minigames?.createRop3MinigamesHost
    || !hostLanes?.frameLoop?.createRop3FrameLoopHost || !hostLanes?.sessionBridge?.createRop3SessionBridgeHost) {
    throw new Error('Pack-3 audit host requires the modular host lanes (state/minigames/frameLoop/sessionBridge)');
  }
  const canvas = { dataset: {}, width: 240, height: 400 }, noop = () => {};
  const c = { canvas, renderer, rop3: boot, patchPolicy: null, gate: { isCurrent: () => true }, token: 1 };
  if (fetchJson) c.fetchJson = fetchJson;
  c.state = hostLanes.state.createRop3HostState({ patchPolicy: null });
  c.state.session.gameStarted = true;
  c.state.art.content = { textBanks: {} };
  // The real lanes read `c.*` dynamically; a missing cross-lane seam is an
  // inert no-op (room/menu/audio/UI owners are outside these audits).
  const proxy = new Proxy(c, {
    get(target, key, receiver) {
      if (key in target) return Reflect.get(target, key, receiver);
      if (typeof key === 'symbol') return undefined;
      return noop;
    },
  });
  if (hostLanes.roomPaint?.createRop3RoomPaintHost) hostLanes.roomPaint.createRop3RoomPaintHost(proxy);
  hostLanes.minigames.createRop3MinigamesHost(proxy);
  hostLanes.frameLoop.createRop3FrameLoopHost(proxy);
  hostLanes.sessionBridge.createRop3SessionBridgeHost(proxy);
  c.notify = (message) => { events.push({ type: 'notify', message }); };
  return { c: proxy, canvas, events };
}

/**
 * Load the modular host lane modules for the live runners.
 * @param {(path: string) => Promise<any>} load
 * @returns {Promise<any>}
 */
export async function loadRop3HostLanes(load) {
  const [state, minigames, frameLoop, roomPaint, sessionBridge] = await Promise.all([
    'src/packs/rop3/adapters/state.js', 'src/packs/rop3/adapters/minigames.js', 'src/packs/rop3/adapters/frame-loop.js',
    'src/packs/rop3/adapters/room-paint.js', 'src/packs/rop3/adapters/session-bridge.js',
  ].map(load));
  return { state, minigames, frameLoop, roomPaint, sessionBridge };
}

/**
 * Synchronous fallback lane loader for callers that do not preload the host
 * modules (Node >=22.13 `require(esm)` shares the import cache). Audit CLIs
 * always pass root-accurate lanes from `loadRop3HostLanes`.
 * @returns {any}
 */
export function requireRop3HostLanes() {
  const requireFromHere = createRequire(import.meta.url);
  const lane = (name) => requireFromHere(`../../src/packs/rop3/adapters/${name}.js`);
  return {
    state: lane('state'), minigames: lane('minigames'), frameLoop: lane('frame-loop'),
    roomPaint: lane('room-paint'), sessionBridge: lane('session-bridge'),
  };
}
export const RETURN_RECORDS = Object.freeze([
  { scene: 39, file: '0753-6c7ac093.bin', size: 3676, sha256: '82d2b074ce7d81411fdc0c4533dbe1cafbf2f07ca1223fd184bf1d82490c8245' },
  { scene: 27, file: '0741-6c7ac070.bin', size: 3038, sha256: 'fa665dec7103a216ebbccaf74f26d9548aeb4c015257b6b7e87453f685781b7b' },
]);

export function readReturnContract(bytes) {
  const native = readReviewedRop3Native(bytes);
  const branch = (at, target) => {
    const w = native.read(at, 4).readUInt32LE(); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target);
  };
  assert.equal(decodeBranchTable(native.read(0x49d7c, 103 * 4), 0x49d7c)[56], 0x49fdc);
  branch(0x49fdc, 0x41794); branch(0x49fe8, 0x48384); branch(0x49ff4, 0x49f94);
  assert.equal(native.read(0x49f94, 4).readUInt32LE(), 0xe3a00001); // BUSY
  assert.equal(native.read(0x483c4, 4).readUInt32LE(), 0xe3a00001);
  assert.equal(native.read(0x483d4, 4).readUInt32LE(), 0xe3a00001); // text tick never dismisses
  branch(0x4a7d8, 0x41c70); // op56 uses ordinary mode0 setTextBox
  assert.equal(native.read(0x41d2c, 4).readUInt32LE(), 0xe3e02000); // no auto-count: -1
  assert.equal(native.read(0x41d38, 4).readUInt32LE(), 0xe5842080);
  branch(0x49844, 0x48c0c); branch(0x48c84, 0x48b8c); // OK route -> close text
  branch(0x49ff8, 0x41a04); branch(0x4a0a8, 0x41a30); // popup/select holds
  branch(0x7d570, 0x4eef4); branch(0x7d578, 0x4fde4); branch(0x7d580, 0x500dc);
  branch(0x7d5a0, 0x6d750);
  assert.equal(native.read(0x7e584, 4).readUInt32LE(), 0xe3a00d7d); // slot7:8000ms
  assert.equal(native.read(0x7e594, 4).readUInt32LE(), 0xe3a02004); // gain4
  const spans = [[0x49d48, 932], [0x41794, 40], [0x48384, 100], [0x4964c, 556], [0x48c0c, 208], [0x7d538, 156],
    [0x4823c, 328], [0x41c70, 236], [0x4a7ac, 48]]; // Last two are the reviewed mode0 branch spans, not whole functions.
  return { native, pressStep: 4, durationMs: 8000, successBit: native.read(0xa8114 + 7, 1)[0], failureBit: native.read(0xa8124 + 7, 1)[0],
    reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

export function readReturnRecord(bytes, pin, staged) {
  assert.equal(sha(bytes), pin.sha256, 'Unreviewed original return script'); assert.equal(bytes.length, pin.size);
  assert.equal(staged.header.room, bytes[3]); assert.equal(staged.header.music, bytes[4]);
  let at = 7;
  const take = (n) => { assert.ok(Number.isSafeInteger(n) && n >= 0 && at + n <= bytes.length, 'Original script bounds'); const b = bytes.subarray(at, at + n); at += n; return b; };
  const banks = [];
  for (let bank = 0; bank < 2; bank += 1) {
    const width = bytes[bank]; assert.ok(width === 1 || width === 2, 'Reviewed script length width');
    const count = take(1)[0], lengths = Array.from({ length: count }, () => width === 1 ? take(1)[0] : take(2).readUInt16LE());
    const chunks = lengths.map((length, id) => { const offset = at, b = take(length); return { id, offset, hex: b.toString('hex') }; });
    const source = bank === 0 ? staged.conditions : staged.functions;
    assert.deepEqual(chunks.map((c) => c.hex), source.chunks.map((c) => c.hex), 'Staged script chunks must equal original records'); banks.push(chunks);
  }
  const count = take(1)[0], lengths = [...take(count)], decoder = new TextDecoder('euc-kr', { fatal: true });
  const texts = lengths.map((n) => { const b = take(n); assert.equal(b.at(-1), 0, 'Original inline text terminator'); return decoder.decode(b.subarray(0, -1)); });
  assert.equal(at, bytes.length, 'Original script exact EOF');
  assert.deepEqual(texts, staged.strings.entries.map((s) => s.text), 'Staged return dialogue must equal original record');
  return { ...pin, room: bytes[3], conditions: banks[0], functions: banks[1], texts };
}

export function extractReturnHost(source, extraSources = []) {
  return extractSessionHostSeams(source, extraSources,
    new Set(['resolveRoP3Minigame', 'rop3MiniStep', 'rop3MiniTextFn', 'rop3MiniRoomEnv', 'rop3MiniKeyForEvent', 'rop3RenderRoomWithBand']),
    new Set(['minigameResolve']), 'return');
}

export function dimensionRenderer(manifest) {
  const loads = [], calls = [], noop = () => {};
  const ctx = { canvas: { width: 240, height: 400 }, save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, rect: noop, clip: noop, fillRect: noop,
    drawImage(image, ...args) { calls.push({ src: image.src ?? null, args }); },
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }, putImageData: noop };
  return { ctx, loads, calls, async loadImage(src, format) {
    const candidates = manifest.images.filter((i) => src.endsWith(i.src)); assert.equal(candidates.length, 1, 'Unique staged image metadata');
    const im = candidates[0]; loads.push({ src, format, width: im.width, height: im.height });
    // Transparent dimension-only art; .px avoids browser temp canvases in the
    // actual wide-part renderer. These pixels are NOT fidelity evidence.
    return { src, width: im.width, height: im.height, px: new Uint8ClampedArray(im.width * im.height * 4) };
  } };
}

export async function setupOriginalPressRoute(boot) {
  boot.enterScene(39); const s = boot.session, inputs = [];
  for (let steps = 0; steps < 1000; steps += 1) {
    if (s.error) throw s.error;
    if (s.wait === 'minigame') { assert.equal(s.pendingRequest.slot, 7); return { steps, inputs, request: { ...s.pendingRequest } }; }
    if (s.wait === 'dialogue') { inputs.push({ type: 'dialogue-confirm', textId: s.dialogue?.textId }); s.advanceDialogue(); }
    else { assert.ok(!['select', 'popup', 'gameover', 'credits'].includes(s.wait), 'Unreviewed setup wait'); s.tick(50); }
  }
  throw new Error('Original scene39 did not reach slot7');
}

function observeSession(s) {
  const calls = [];
  for (const name of ['advanceDialogue', 'respondSelect', 'dismissPopup', 'tick']) {
    const actual = s[name]; assert.equal(typeof actual, 'function');
    s[name] = function (...args) {
      calls.push({ method: name, args, map: this.mapId, wait: this.wait, textId: this.dialogue?.textId ?? null,
        opcode: this.dialogue?.opcode ?? null, selectBase: this.select?.switchBase ?? null });
      return actual.apply(this, args);
    };
  }
  return calls;
}

export function createReturnHost(host, boot, rules, state, lanes) {
  const { c, canvas, events } = createRop3AuditContext({
    boot, renderer: { ctx: {} }, lanes,
  });
  // The return audit starts in the mounted slot7 play state, exactly like the
  // original extracted host; the real rules reducer owns every transition.
  c.state.mini.active = {
    slot: 7, state: rules.createMiniGame(7, { nowMs: 0 }), art: null, stu: null,
    sfxSent: false, clockMs: 0, env: { roomImage: null, roomMirror: 0 }, loading: false,
    touchPointX: -1, touchReleaseX: -1,
  };
  const actual = {
    state: () => c.state.mini.active?.state ?? null,
    key: (key) => c.rop3MiniStep({ type: 'key', key: c.rop3MiniKeyForEvent({ key }) }),
    tick: (nowMs) => c.rop3MiniStep({ type: 'tick', nowMs, frames: 1 }),
  };
  return { ...actual, dataset: canvas.dataset, events,
    async finish() {
      assert.ok(['success', 'failure'].includes(actual.state()?.popup)); actual.key('Enter');
      // The native seam latches the OK; the next MiniGame_Render frame's
      // PopKeyProc runs ExitMiniGame (slot 7 bypasses the latch: immediate).
      if (actual.state()) actual.tick((actual.state().nowMs ?? 0) + 50);
      assert.equal(actual.state(), null, 'Actual reducer verdict must invoke the real exit handler');
      for (let i = 0; !canvas.dataset.rop3MiniOutcome && i < 1000; i += 1) await Promise.resolve();
      assert.ok(canvas.dataset.rop3MiniOutcome, 'Async room return must settle');
      assert.equal(canvas.dataset.rop3MiniError, undefined, 'Do not interpret harness/render failures as game differences');
    } };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runReturnAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), resolve(HERE, 'rop3-minigame-fast-audit.mjs'), resolve(HERE, 'source-fingerprint.mjs')];
  const hashes = files.map((p) => sha(readFileSync(p))), contract = readReturnContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const load = (p) => import(pathToFileURL(resolve(root, p)).href), read = (p) => JSON.parse(readFileSync(resolve(root, 'public/assets3', p)));
  const [{ createRoP3Boot }, rules, state, opcode] = await Promise.all(['src/packs/rop3/adapters/boot.js', 'src/packs/rop3/domain/minigames/index.js', 'src/packs/rop3/domain/state.js', 'src/packs/rop3/domain/opcode.js'].map(load));
  const lanes = await loadRop3HostLanes(load);
  const manifest = read('manifest.json'), maps = read('maps.json');
  const records = RETURN_RECORDS.map((pin) => readReturnRecord(readFileSync(resolve(root, '.analysis/rop3/analysis/records', pin.file)), pin, maps.scenes.find((s) => s.id === pin.scene)));
  const host = extractReturnHost(readRop3HostLaneSources(root)), routes = [];
  for (const outcome of ['success', 'failure']) {
    const renderer = dimensionRenderer(manifest), boot = await createRoP3Boot({ renderer, fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
    const setup = await setupOriginalPressRoute(boot), live = createReturnHost(host, boot, rules, state, lanes), keys = [], frames = [];
    const key = (k) => { live.key(k); keys.push({ key: k, popup: live.state()?.popup, gauge: live.state()?.gauge }); };
    key('Enter'); // close intro
    assert.equal(live.state().step, contract.pressStep); assert.equal(live.state().timer.durationMs, contract.durationMs);
    for (let now = 50; live.state().popup === 'play' && now <= contract.durationMs; now += 50) {
      if (outcome === 'success') key('Enter');
      if (live.state().popup === 'play') live.tick(now);
      frames.push({ now, gauge: live.state().gauge, popup: live.state().popup });
    }
    assert.equal(live.state().popup, outcome, 'Actual rules reach the target result');
    const s = boot.session, observed = observeSession(s), effectsAt = s.effects.length;
    await live.finish();
    const functionId = outcome === 'success' ? 2 : 1, ops = opcode.decodeRoP3FunctionChunk(records[0].functions[functionId].hex);
    const first = ops.find((o) => o.opcode === 56); assert.ok(first);
    const after = { map: s.mapId, wait: s.wait, renderScene: boot.currentSceneId, textId: s.dialogue?.textId ?? null };
    routes.push({ outcome, setup, keys, frames, result_confirm_key: 'Enter',
      expected_first_player_wait: { map: 39, wait: 'dialogue', opcode: 56, textId: first.operands[1], originalFunction: functionId,
        originalOffset: records[0].functions[functionId].offset + first.offset, text: records[0].texts[first.operands[1]] },
      after, uncommanded_answers: observed.filter((o) => o.method !== 'tick'), tick_count: observed.filter((o) => o.method === 'tick').length,
      dataset: { ...live.dataset }, render: live.events.filter((e) => e.type === 'room-render'), events: live.events,
      loaded_images: renderer.loads, effects: s.effects.slice(effectsAt),
      control: { pending_minigame_cleared: s.pendingRequest?.type !== 'minigame', pending_type: s.pendingRequest?.type ?? null, miniIdx: s.game.miniIdx,
        expected_latch: outcome === 'success' ? String(contract.successBit) : `fail:${contract.failureBit}` } });
  }
  const checks = [
    { id: 'return-player-waits', cases: routes.length, mismatches: routes.filter((r) => r.uncommanded_answers.length > 0).length },
    { id: 'return-render-scene', cases: routes.length, mismatches: routes.filter((r) => r.after.map !== r.after.renderScene).length },
    { id: 'return-verdict-control', cases: routes.length, mismatches: routes.filter((r) => r.dataset.rop3MiniOutcome !== r.outcome || r.dataset.rop3MiniLatched !== r.control.expected_latch || !r.control.pending_minigame_cleared || r.control.miniIdx !== r.setup.request.slot).length },
  ];
  const after = measureSource ? fingerprint(root) : null, unchanged = hashes.every((h, i) => h === sha(readFileSync(files[i])));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'actual-minigame-return-original-scene39', status: !sealed ? 'INCOMPLETE' : checks.some((c) => c.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    native_sha256: contract.native.sha256, reviewed_native: contract.reviewed, original_scripts: RETURN_RECORDS, host_sha256: host.hashes,
    tool_sha256: Object.fromEntries(files.map((p, i) => [p, hashes[i]])), cases: checks.reduce((n, c) => n + c.cases, 0), mismatches: checks.reduce((n, c) => n + c.mismatches, 0), checks, routes,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Local scene39 entry and explicitly answered setup dialogue, not a route from New Game or every reachable saved state',
      'Original CPU/device/browser and native frame timing; success presses have no injected result, but between-key wall time is controlled',
      'Renderer runs real room logic with transparent dimension-only images and no-op Canvas transforms; no pixel or complete sprite fidelity claim',
      'HUD/nav/audio adapters and DOM event propagation are recorded requests, not executed surfaces',
      'All other minigames, actual timer restoration with armed chapter/R clocks, resource errors, lifecycle and asynchronous input races',
    ] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-return-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runReturnAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
