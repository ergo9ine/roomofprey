#!/usr/bin/env node

// Real mounted view + the repository's DOM/clock test double. No browser, APK
// CPU emulation, native DOM hit-testing, pixel rendering or playable-route claim.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { parse } from 'espree';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';

const TOOL_ROOT = dirname(fileURLToPath(import.meta.url));
const NATIVE_PATH = '.analysis/rop4/native/libroomofprey1.arm32';
const SHIM_PATH = 'tests/minigames-view.test.js';
const AUDITED_ROOTS = new Set();
const sha = (value) => createHash('sha256').update(value).digest('hex');
const SHIM_NAMES = ['docState', 'El', 'CanvasEl', 'makeDom', 'walk', 'byClass', 'clock'];

export function extractDomHarness(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const found = new Map();
  for (const node of ast.body) {
    const name = node.type === 'VariableDeclaration' && node.declarations.length === 1
      ? node.declarations[0].id.name : node.id?.name;
    if (!SHIM_NAMES.includes(name)) continue;
    if (found.has(name)) throw new Error(`Duplicate DOM harness declaration ${name}`);
    found.set(name, source.slice(...node.range));
  }
  for (const name of SHIM_NAMES) if (!found.has(name)) throw new Error(`Missing DOM harness ${name}; review this seam again`);
  return {
    source: [...found.values()].join('\n'),
    hashes: Object.fromEntries([...found].map(([name, body]) => [name, sha(body.replace(/\r\n/g, '\n'))])),
  };
}

export function nativeLockHit(x, y, selected) {
  if (!Number.isInteger(selected) || selected < 0 || selected > 2) throw new RangeError('Lock selection must be 0..2');
  // MiniGame_checkTouchPoint: 0x53140/0x53464/0x53514 return on a
  // column hit BEFORE 0x53610 (up) / 0x5378c (down). Inclusive 0x4db3c.
  const inside = (left, top, w, h) => x >= left && x <= left + w && y >= top && y <= top + h;
  for (let index = 0; index < 3; index += 1) {
    if (inside(101 + 15 * index, 178, 12, 21)) return { kind: 'digit', index };
  }
  if (inside(101 + 15 * selected, 167, 12, 15)) return { kind: 'up', index: selected, dir: 'up' };
  if (inside(101 + 15 * selected, 204, 12, 15)) return { kind: 'down', index: selected, dir: 'down' };
  if (inside(106, 243, 33, 14)) return { kind: 'confirm' };
  return null;
}

export function nativeSlateStep(heldMs) {
  if (!Number.isFinite(heldMs) || heldMs < 0) throw new RangeError('Non-negative finite hold time required');
  // MiniGame_Sla_Move 0x52eac: unsigned <=500 -> one, >500 -> three.
  return heldMs > 500 ? 3 : 1;
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(TOOL_ROOT, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  }));
}

export async function runFastAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (AUDITED_ROOTS.has(root)) throw new Error('Use a fresh process for each audit of the same root; ESM modules are cached');
  AUDITED_ROOTS.add(root);
  const started = performance.now();
  const before = measureSource ? fingerprint(root) : null;
  const toolFiles = [fileURLToPath(import.meta.url), resolve(TOOL_ROOT, 'rop1-minigame-fast-audit.mjs'), resolve(TOOL_ROOT, 'source-fingerprint.mjs')];
  const toolHashes = toolFiles.map((file) => sha(readFileSync(file)));
  const native = readReviewedNative(readFileSync(resolve(root, NATIVE_PATH)));
  const shimBytes = readFileSync(resolve(root, SHIM_PATH));
  const shim = extractDomHarness(shimBytes.toString('utf8'));
  const support = vm.runInNewContext(`${shim.source}\n({ ${SHIM_NAMES.join(', ')} })`, { Uint8ClampedArray });
  const originalGlobals = new Map(['document', 'window', 'Image'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const checks = [];
  const addCheck = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] };
    checks.push(row);
    return (input, expected, actual) => {
      row.cases += 1;
      if (JSON.stringify(expected) === JSON.stringify(actual)) return;
      row.mismatches += 1;
      if (row.samples.length < 16) row.samples.push({ input, expected, actual });
    };
  };
  const mod = (path) => import(pathToFileURL(resolve(root, path)).href);
  let view;
  try {
    const dom = support.makeDom({ rasterSources: new Map(), imageDims: new Map() });
    Object.assign(globalThis, { document: dom.document, window: dom.window, Image: dom.FakeImage });
    const [{ mountMiniGame }, { MiniGameSession }, { lockHitFromPoint }] = await Promise.all([
      mod('src/packs/rop1/presentation/minigames/view.js'), mod('src/packs/rop1/domain/minigames/session.js'), mod('src/packs/rop1/domain/minigames/lock.js'),
    ]);
    const mount = (id, popup = 0) => {
      assert.equal(view, undefined, 'Only one mounted fixture may own the DOM double');
      support.docState.capture = null;
      const clock = support.clock(), container = new support.El('div');
      const session = new MiniGameSession({ id });
      // Result popups are explicit fixtures, not solved games or reachable ID3 results.
      session.popup = popup;
      const handle = mountMiniGame(container, { session, now: clock.now, scheduler: clock.scheduler });
      const rootEl = container.children[0];
      const key = (key, repeat = false, type = 'keydown') => rootEl.dispatchEvent({
        type, key, code: /^[0-9]$/.test(key) ? `Digit${key}` : key,
        repeat, bubbles: true, preventDefault() {}, stopPropagation() {},
      });
      view = { handle, session, clock, rootEl, key,
        close() { handle.destroy(); support.docState.capture = null; view = undefined; },
      };
      return view;
    };

    const popupCheck = addCheck('popup-acknowledgement', 'Mounted root keys: IDs 0..6 x popups 0/2/3 x 5/CLR-alias Escape/OK-alias Enter; result popups seeded');
    for (let id = 0; id <= 6; id += 1) for (const popup of [0, 2, 3]) for (const key of ['5', 'Escape', 'Enter']) {
      const v = mount(id, popup);
      v.key(key);
      const s = v.session.snapshot();
      const expected = popup === 0 ? { popup: -1, result: null } : { popup, result: popup === 2 ? 'success' : 'failure' };
      popupCheck({ id, popup, key }, expected, { popup: s.popup, result: s.result?.outcome ?? null });
      v.close();
    }

    const hitCheck = addCheck('lock-touch-priority', 'All 240x400 integer logical points x 3 selected columns; shared lock mapper, not 288000 played games');
    for (let selected = 0; selected < 3; selected += 1) for (let y = 0; y < 400; y += 1) for (let x = 0; x < 240; x += 1) {
      hitCheck({ selected, x, y }, nativeLockHit(x, y, selected), lockHitFromPoint(x, y, selected));
    }
    const frameCheck = addCheck('lock-mounted-frame-overlap', 'Real frame pointerdown handler, one interior overlap point x 3 lock IDs x 3 selections; no browser CSS hit-test claim');
    for (const id of [4, 5, 6]) for (let selected = 0; selected < 3; selected += 1) {
      const v = mount(id, -1);
      v.session.dispatch({ type: 'selectDigit', index: selected });
      v.handle.controller.sync();
      const frame = support.byClass(v.rootEl, 'mg-frame')[0];
      assert.ok(frame);
      frame.dispatchEvent({ type: 'pointerdown', pointerId: 7, clientX: 107 + 15 * selected, clientY: 180, bubbles: true });
      frameCheck({ id, selected, point: [107 + 15 * selected, 180] }, [0, 0, 0], [...v.session.snapshot().digits]);
      v.close();
    }

    const holdCheck = addCheck('lock-id6-extra-touch-repeat', 'ID6 real arrow-cell down + 1600ms synthetic frames; initialized native touch timestamp stays zero for ID6');
    const holdControls = [];
    for (const id of [4, 5, 6]) for (const dir of ['up', 'down']) {
      const v = mount(id, -1);
      v.clock.advance(100);
      const label = `자릿수 1 ${dir === 'up' ? '올리기' : '내리기'}`;
      const arrow = support.walk(v.rootEl, (node) => node.getAttribute?.('aria-label') === label)[0];
      assert.ok(arrow, `Missing ${label}`);
      arrow.dispatchEvent({ type: 'pointerdown', pointerId: 7, bubbles: true });
      const initial = [...v.session.snapshot().digits];
      v.clock.advance(1600);
      const after = [...v.session.snapshot().digits];
      if (id === 6) holdCheck({ id, dir, ms: 1600, initial }, [dir === 'up' ? 1 : 9, 0, 0], after);
      else holdControls.push({ id, dir, initial, after, scope: 'Web positive control only; native repeat cadence NOT checked' });
      v.close();
    }

    const slateCheck = addCheck('slate-held-step', 'Mounted repeat event delta in an explicitly reseeded interior state after 0/500/501/600ms; not a full native time trace');
    const directions = [['ArrowLeft', 'x', -1], ['ArrowRight', 'x', 1], ['ArrowUp', 'y', -1], ['ArrowDown', 'y', 1]];
    for (let layer = 0; layer < 3; layer += 1) for (const [key, axis, sign] of directions) for (const ms of [0, 500, 501, 600]) {
      const v = mount(3, -1);
      v.session.dispatch({ type: 'selectLayer', layer });
      v.session.positions[layer] = { x: 10, y: 10 };
      v.clock.advance(100);
      v.key(key);
      v.clock.advance(ms);
      // This isolates one native processing-step rule, without silently
      // assuming the port and native have equal refresh or OS-repeat cadence.
      v.session.positions[layer] = { x: 10, y: 10 };
      v.key(key, true);
      slateCheck({ layer, key, heldMs: ms }, sign * nativeSlateStep(ms), v.session.snapshot().positions[layer][axis] - 10);
      v.close();
    }

    const latchCheck = addCheck('held-key-latch', 'Second distinct keydown without releasing a held OK/direction key; actual mounted view, native KeyPressed single-key guard');
    for (const [key, startSelected] of [['ArrowLeft', 3], ['ArrowRight', 2], ['ArrowUp', 2], ['ArrowDown', 2]]) {
      const v = mount(1, -1);
      v.session.dispatch({ type: 'select', index: startSelected });
      v.clock.advance(100);
      v.key('5');
      v.clock.advance(100);
      assert.equal(v.session.snapshot().holding?.index, startSelected);
      v.key(key);
      latchCheck({ id: 1, held: '5', second: key }, startSelected, v.session.snapshot().selected);
      v.close();
    }
    const v = mount(3, -1);
    v.clock.advance(100);
    v.key('ArrowLeft');
    v.key('#');
    latchCheck({ id: 3, held: 'ArrowLeft', second: '#' }, 0, v.session.snapshot().selectedLayer);
    v.close();

    const after = measureSource ? fingerprint(root) : null;
    const toolsUnchanged = JSON.stringify(toolHashes) === JSON.stringify(toolFiles.map((file) => sha(readFileSync(file))));
    const shimUnchanged = sha(shimBytes) === sha(readFileSync(resolve(root, SHIM_PATH)));
    const certified = Boolean(before && after && before.fingerprint === after.fingerprint && toolsUnchanged && shimUnchanged);
    return {
      schema_version: 1, pack: 1, audit_kind: 'rop1-native-derived-mounted-input',
      status: !certified ? 'INCOMPLETE' : checks.some((row) => row.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
      full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after,
      native_binary: NATIVE_PATH, native_sha256: native.sha256,
      oracle_kind: 'Main-reviewed ARM control flow and GOT; not native CPU execution',
      tool_sha256: Object.fromEntries(toolFiles.map((file, i) => [file, toolHashes[i]])), tools_unchanged: toolsUnchanged,
      dom_shim: { path: SHIM_PATH, sha256: sha(shimBytes), declarations_lf_sha256: shim.hashes, unchanged: shimUnchanged },
      cases: checks.reduce((sum, row) => sum + row.cases, 0), mismatches: checks.reduce((sum, row) => sum + row.mismatches, 0),
      checks, hold_positive_controls: holdControls, duration_ms: Math.round(performance.now() - started),
      not_checked: [
        'Original APK CPU/device execution, real browser, OS key repeat, exact frame timing and pixels',
        'DOM shim has no CSS hit-testing, document capture ordering, focus, or native button activation; keys target the mounted root',
        'Art I/O is absent; logical input geometry uses the reviewed 240x400 / 120x146 layout',
        'Results 2/3 are explicit fixtures; in particular ID3 result reachability is NOT_PROVEN',
        'Slate late-step tests reseed interior coordinates and do not prove a complete original time trace',
        'Lock IDs 4/5 repeat cadence, fractional/DPR pointer edges, wall/steam out-of-range native memory effects, full host/game routes',
      ],
    };
  } finally {
    view?.close();
    for (const [name, descriptor] of originalGlobals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

async function main() {
  let root = process.cwd(), output;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop1-input-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++];
    if (option === '--root') root = resolve(args[i]);
    else output = resolve(args[i]);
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
