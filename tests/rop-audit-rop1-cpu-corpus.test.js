import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { entryCommands, ROOM_BOOT } from '../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { uiCommands } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { readMapStrings, textCommands } from '../tools/rop-audit/rop1-text-cpu-audit.mjs';
import { alphaCases, alphaCommands, nativeAlpha565, rgb565 } from '../tools/rop-audit/rop1-alpha-cpu-audit.mjs';
import { forkSession } from '../tools/rop-audit/rop1-route-branches-review.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from '../tools/rop-audit/rop1-all-endings-review.mjs';

const root = resolve(import.meta.dirname, '..');
const { python } = JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
function cpu(commands, extra = []) {
  const r = spawnSync(python, [resolve(root, 'tools/rop-audit/rop1_native_cpu.py'), '--root', root, '--job-stdin', ...extra],
    { input: JSON.stringify({ commands }), encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(r.error, undefined); assert.equal(r.signal, null); return { ...JSON.parse(r.stdout), exit: r.status };
}
test('native CPU returns real initialization and pins original bytes plus runtime', () => {
  const r = cpu([{ call: 'AndroidInit_initGlobal' }, { call: 'DM_Initialize' }, { frame: 'boot' }]);
  assert.equal(r.status, 'CALLS_RETURNED'); assert.equal(r.exit, 0); assert.equal(r.calls.length, 2);
  assert.equal(r.observations[2].format, 'RGB565LE'); assert.deepEqual(r.runtime_before, r.runtime_after);
  assert.equal(r.runtime_before.unicorn, '2.1.4'); assert.equal(r.runtime_before.pyelftools, '0.33');
  assert.match(r.guest_sha256, /^efbedbec/);
  assert.equal(Object.values(r.host_trace.by_name).reduce((a, b) => a + b, 0), r.host_trace.total);
  assert.ok(r.host_trace.recorded <= 10000); assert.match(r.host_trace.ordered_sha256, /^[0-9a-f]{64}$/);
});
test('CPU refuses unknown or data-symbol execution instead of treating it as a successful stub', () => {
  for (const name of ['NotAnOriginalSymbol', '_lcdG']) { const r = cpu([{ call: name }]); assert.equal(r.exit, 2); assert.match(r.error, /non-function/); }
});

test('late native observers invalidate cached code, without replaying old calls or changing storage', () => {
  const boot = ROOM_BOOT.map(call => ({ call }));
  const tail = [{ call: 'OptionMenu_FirstSetting' }, { call: 'OptionMenu_ReadFile' },
    { call: 'MX_desEncrypt', args: [{ hex: '0102030405060708' }, 8] },
    { call: 'MX_desDecrypt', args: [{ hex: '0102030405060708' }, 8] }];
  const names = ['MX_desEncrypt', 'MX_desDecrypt', 'OptionMenu_SaveFile'];
  const control = cpu([...boot, ...tail]), watched = cpu([...boot, ...names.map(watch => ({ watch })), ...tail]);
  assert.equal(control.exit, 0); assert.equal(watched.exit, 0);
  assert.deepEqual(watched.observed_calls.map(c => c.name),
    ['OptionMenu_SaveFile', 'MX_desEncrypt', 'MX_desDecrypt', 'MX_desEncrypt', 'MX_desDecrypt']);
  assert.deepEqual(watched.observed_calls.filter(c => c.name.startsWith('MX_des')).map(c => c.args[1]), [10, 10, 8, 8]);
  assert.deepEqual(watched.storage_events, control.storage_events);
  assert.deepEqual(watched.observations.filter(o => o.call), control.observations);
  assert.deepEqual(watched.runtime_before, watched.runtime_after);
});
test('CPU command API cannot overwrite code or exceed native data object bounds', () => {
  for (const target of [{ symbol: 'DM_Initialize', hex: '00000000' }, { symbol: '_lcdG', offset: 65536, hex: '00' }]) {
    const r = cpu([{ write: target }]); assert.equal(r.exit, 2); assert.match(r.error, /outside declared native object/);
  }
});
test('instruction exhaustion is INCOMPLETE, never a returned call', () => {
  const r = cpu([{ call: 'DM_Initialize' }], ['--instruction-limit', '1']); assert.equal(r.exit, 2); assert.match(r.error, /budget\/timeout/);
});
test('original pointer faults and malformed repeated commands remain visible', () => {
  let r = cpu([{ call: 'HF_GetLineCount', args: [0, 1000, 218] }]); assert.equal(r.exit, 2); assert.match(r.error, /Invalid memory/);
  r = cpu([{ repeat: 5001, commands: [] }]); assert.equal(r.exit, 2); assert.match(r.error, /repeat count/);
});
test('bounded Token ABI arguments are parsed by original ARM and reject empty/oversized data', () => {
  const r = cpu([{ call: 'Token_getByte', args: [{ token_hex: '81fe' }] }, { call: 'Token_isEnd', args: [{ token_hex: '00' }] }]);
  assert.equal(r.exit, 0); assert.deepEqual(r.observations.map(o => o.r0), [129, 0]);
  for (const token_hex of ['', '00'.repeat(1025)]) {
    const bad = cpu([{ call: 'Token_getByte', args: [{ token_hex }] }]);
    assert.equal(bad.exit, 2); assert.match(bad.error, /1\.\.1024/);
  }
});
test('original collision treats signed extents literally: negative one can hit while unsigned expansion changes the region', () => {
  const probes = [[132, 183, 14, 14, 141, 192, -1, -1], [146, 183, 14, 14, 141, 192, -1, -1],
    [146, 183, 14, 14, 141, 192, 255, 255], [105, 84, 14, 14, 119, 96, -20, -13], [105, 84, 14, 14, 119, 96, 236, 243]];
  const r = cpu(probes.map(args => ({ call: 'checkCollision', args })));
  assert.equal(r.exit, 0); assert.deepEqual(r.observations.map(o => o.r0), [1, 0, 1, 0, 1]);
});
test('every room entry dispatches original onMsgMapLoaded before active-owner frames, with monotonic clock', () => {
  const c = entryCommands([43, 48]), load = c.findIndex(r => r.call === 'onMsgLoadMap');
  assert.equal(c[load + 1].call, 'onMsgMapLoaded'); assert.equal(c.filter(r => r.frame).length, 24);
  const times = c.filter(r => r.clock_ms).map(r => r.clock_ms); assert.ok(times.every((t, i) => !i || t > times[i - 1]));
});
test('native minigame loader initializes once and OK release follows render-owned key consumption', () => {
  for (let id = 0; id < 7; id++) {
    const c = uiCommands(id); assert.ok(c.some(r => r.call === 'onMsgLoadMap'));
    assert.equal(c.filter(r => r.call === 'MiniGame_Initialize').length, 0);
    assert.ok(c.findIndex(r => r.frame === `mini-${id}-play-0`) < c.findIndex(r => r.call === 'MiniGame_KeyReleased'));
    assert.equal(c.filter(r => r.frame).length, 7);
  }
});
test('all3960 original map strings remain byte-bound, NUL terminated and passed to native H3', () => {
  const rows = readMapStrings(root); assert.equal(rows.length, 3960); assert.equal(new Set(rows.map(r => r.key)).size, 3960);
  const c = textCommands(rows.slice(0, 1)), draw = c.find(r => r.call === 'HF_DrawTextAnchorH3');
  assert.equal(draw.args[8], rows[0].byteLength); assert.equal(draw.args[5].hex, rows[0].hex);
});
test('alpha controls enumerate all256 values of six pairs, retaining zero-alpha early return', () => {
  const rows = alphaCases(); assert.equal(rows.length, 1536); assert.equal(alphaCommands(rows).filter(r => r.call === 'DM_FillRectAlphaRGB').length, 1536);
  assert.equal(nativeAlpha565([255, 255, 255], [0, 0, 0], 0), 65535);
  assert.equal(nativeAlpha565([0, 0, 0], [128, 128, 128], 255), rgb565([127, 127, 127]));
});
test('earned-state forks preserve prototype and isolate mutable state, not inject flags/items', async () => {
  const m = await loadMiniExitModules(root), s = new m.core.GameSession({ ...m.originalContext, clearCount: 0 }), f = forkSession(s);
  assert.equal(Object.getPrototypeOf(s), Object.getPrototypeOf(f)); assert.equal(s.mapsById, f.mapsById);
  assert.notEqual(s.profile, f.profile); f.profile.endings[0] = 255; assert.notEqual(s.profile.endings[0], 255);
  assert.doesNotMatch(readFileSync(resolve(root, 'tools/rop-audit/rop1-route-branches-review.mjs'), 'utf8'), /\.enterMap\(|\.loadMap\(|setSwitch\w*\(/);
});
test('18 ending plans earn actual ending instructions and exact profile bits from fresh profiles', async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix } = await readEndingPlans(root);
  let count = 0;
  for (let id = 0; id < 18; id++) { const r = replayEnding(m, corpus, id, plans.get(id), prefix);
    assert.equal(r.review, null, JSON.stringify({ id, review: r.review })); assert.ok(r.executed.some(i => i.opcode === 54 && i.operands[0] === id)); count += r.rows.length; }
  assert.equal(count, 5207);
});
test('all CPU corpus CLIs refuse unknown, duplicate and existing output paths', () => {
  for (const name of ['title', 'scene', 'text', 'ui', 'alpha', 'object-collision']) {
    const p = resolve(root, `tools/rop-audit/rop1-${name}-cpu-audit.mjs`);
    for (const args of [['--output', p], ['--bogus', '1'], ['--root', root, '--root', root]]) {
      const r = spawnSync(process.execPath, [p, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(r.status, 2);
    }
  }
});
