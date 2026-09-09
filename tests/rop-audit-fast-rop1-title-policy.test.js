import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { networkMenuPlan } from '../src/render/native-network-menu.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { CANDIDATE_IDS, HOST_NAMES, loadTitlePolicyModules, nativeNetworkAnchors, nativeRankEntryState,
  nativeSplashStep, nativeTitleMove, readTitlePolicyContract, replayAdSites, replayNetworkGeometry,
  replayTitleEntry, replayTitleKeyMatrix, replayTitleOverlays, runTitlePolicyAudit, titlePolicyHost } from '../tools/rop-audit/rop1-title-policy-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const TOOL = resolve(ROOT, 'tools/rop-audit/rop1-title-policy-fast-audit.mjs');
const nativeFixture = { skip: !existsSync(ELF) && 'Original Pack1 ELF unavailable' };
const host = extractHostFunctions(readFileSync(resolve(ROOT, 'src/app.js'), 'utf8'), HOST_NAMES);
const modules = await loadTitlePolicyModules(ROOT);

test('Native title policy proof pins26 spans and shared latch/state plus distinct rank-read globals', nativeFixture, () => {
  const p = readTitlePolicyContract(readFileSync(ELF)); assert.equal(p.reviewed.length, 26);
  assert.equal(p.globals.titleLatchInit, 0x82a0d); assert.equal(p.globals.titleLatchRender, p.globals.titleLatchInit);
  assert.equal(p.globals.netStateWrite, 0x8f962); assert.equal(p.globals.netStateRead, p.globals.netStateWrite);
  assert.equal(p.globals.mustRankRead, 0x77ef0); assert.equal(p.globals.mustRead, 0x77ef1); assert.equal(p.globals.lcd, 0x8b948);
  for (const address of [0x51f54, 0x5de7c, 0x5e23c, 0x490cc, 0x4e3f8, 0x586f8, 0x587e8, 0x58a74, 0x69740]) {
    assert.ok(p.reviewed.some(s => s.address === address && /^[a-f0-9]{64}$/.test(s.sha256)));
  }
});

test('Changed ELF bytes anywhere refuse reuse of the manually reviewed contract', nativeFixture, () => {
  for (const at of [16, 0x5e128, 0x5873c, 0x766b0]) {
    const b = Buffer.from(readFileSync(ELF)); b[at] ^= 1; assert.throws(() => readTitlePolicyContract(b), /Unreviewed native binary/);
  }
});

test('Native title keys are phone2/up and8/down with wrap, not the PC-numpad policy', () => {
  for (const count of [3, 5]) for (let selection = 0; selection < count; selection++) {
    assert.equal(nativeTitleMove(selection, count, 50), (selection + count - 1) % count);
    assert.equal(nativeTitleMove(selection, count, -1), nativeTitleMove(selection, count, 50));
    assert.equal(nativeTitleMove(selection, count, -2), nativeTitleMove(selection, count, 56));
  }
  for (const args of [[0, 4, 50], [5, 5, 50], [0, 5, 2]]) assert.throws(() => nativeTitleMove(...args));
});

test('Native rank entry reads the post-load byte; counter increments then wraps after1001', () => {
  assert.equal(nativeRankEntryState(0), 0);
  for (let flag = 1; flag <= 255; flag++) assert.equal(nativeRankEntryState(flag), 5);
  for (const bad of [-1, 256, NaN, 1.5]) assert.throws(() => nativeRankEntryState(bad));
  assert.equal(nativeSplashStep(0), 1); assert.equal(nativeSplashStep(50), 51);
  assert.equal(nativeSplashStep(1000), 1001); assert.equal(nativeSplashStep(1001), 0);
  for (const bad of [-1, 1002, 0.5]) assert.throws(() => nativeSplashStep(bad));
});

test('Original no-game network anchors derive from center and retain separate state0/confirm layouts', () => {
  assert.deepEqual(nativeNetworkAnchors(120, 200, 0, 0), [['net:best-record', 120, 159], ['net:0', 120, 189], ['rtcm:13', 120, 261]]);
  assert.deepEqual(nativeNetworkAnchors(160, 240, 2, 1), [['net:2', 160, 199], ['rtcm:11', 130, 266], ['rtcm:12', 190, 266], ['underline', 190, 279]]);
  assert.throws(() => nativeNetworkAnchors(120, 200, 5, 0)); assert.throws(() => nativeNetworkAnchors(120, 200, 1, 2));
});

test('Nominal splash traverses real host/controller/Renderer.render and retires before installing the title owner', async () => {
  const r = await replayTitleEntry(host, modules);
  assert.equal(r.web_stop_reason, 'handoff'); assert.equal(r.native_rule_finish_tick, 51); assert.equal(r.web_finish_tick, 51);
  assert.equal(r.atTitle.screen, 'title'); assert.equal(r.atTitle.view, 'title'); assert.equal(r.atTitle.retired, true);
  assert.equal(r.atTitle.titleRenders.length, 1);
  assert.equal(r.first_title_request_observed, r.atTitle.players > 0 || r.atTitle.rendererRequests.length > 0);
});

test('Controlled readiness changes finish ticks; native rule completion is independent of web lifetime', async () => {
  for (const [input, tick] of [[{ titleTick: 80 }, 80], [{ artTick: 20 }, 71], [{ paintTick: 20 }, 71], [{ artTick: 20, titleTick: 90 }, 90]]) {
    const r = await replayTitleEntry(host, modules, input);
    assert.equal(r.native_rule_finish_tick, 51); assert.equal(r.web_finish_tick, tick);
    assert.equal(r.same_rule_handoff_tick, false); assert.equal(r.atTitle.retired, true);
  }
  const held = await replayTitleEntry(host, modules, { artTick: 160 });
  assert.equal(held.native_rule_finish_tick, 51); assert.equal(held.web_finish_tick, null); assert.equal(held.web_stop_reason, 'tick-limit');
  assert.equal(held.trace.length, 160); assert.equal(held.atTitle.retired, false);
  await assert.rejects(() => replayTitleEntry(host, modules, { titleTick: -1 }));
});

test('A controlled real-renderer BGM request is detected; renderTitle composition remains an explicit double', async () => {
  const draw = /bgm: null,/g; assert.equal([...host.source.matchAll(draw)].length, 1);
  const changed = { ...host, source: host.source.replace(draw, 'bgm: 8,') };
  const r = await replayTitleEntry(changed, modules);
  assert.equal(r.first_title_request_observed, true); assert.deepEqual(r.atTitle.rendererRequests, [8]);
  assert.equal(r.atTitle.titleRenders[0].bgm, 8);
});

test('Actual activation hooks reject untrusted controls, accept pointerup/click repeatedly and honor mute', async () => {
  const h = titlePolicyHost(host, modules), c = h.ctx; assert.equal(c.buildTitleMenu(), true);
  assert.equal(c.installFirstGestureHooks(c.audioOwner), false, 'Duplicate hook registration refused');
  h.activate('click', false); assert.equal(h.players.length, 0);
  h.activate('pointerup', true); assert.equal(h.players.length, 1);
  h.activate('click', true); assert.equal(h.players.length, 1, 'Same playing key coalesces');
  const muted = await replayTitleEntry(host, modules, { muted: true, action: 'activation' });
  assert.equal(muted.afterAction.players.length, 0);
});

test('Early splash activation does not consume a one-shot opportunity; late activation and main transition request BGM8', async () => {
  for (const input of [{ action: 'activation' }, { earlyActivation: true, action: 'activation' }, { action: 'dismiss' }]) {
    const r = await replayTitleEntry(host, modules, input);
    assert.equal(r.afterAction.players.length, 1); assert.deepEqual(r.afterAction.players[0].playTimes, [0]);
    assert.equal(r.afterAction.view, input.action === 'dismiss' ? 'main' : 'title');
  }
});

test('Stale splash token cannot advance or hand off through the actual host gate', () => {
  const h = titlePolicyHost(host, modules), c = h.ctx; c.enterStartupSplash(1); c.splashArt = {}; c.splashTitleReady = true;
  c.commitSplashPaint(1); c.gate = { isCurrent: () => false };
  assert.equal(c.splashOwnerTick(1), 'stale'); assert.equal(c.handoffSplashToTitle(1), false);
  assert.equal(c.splash.counter, 0); assert.equal(c.screen, 'splash');
});

test('Key matrix covers every main/new selection, normalized numeric labels and independent arrow controls', () => {
  const rows = replayTitleKeyMatrix(modules); assert.equal(rows.length, 48);
  for (const r of rows) {
    assert.equal(r.equal, r.expected === r.actual);
    if (String(r.raw).startsWith('Arrow')) assert.equal(r.equal, true);
  }
  const nativeMapped = { ...modules, title: { ...modules.title, keyForEvent: e => String(e.key) === '2' ? 'up'
    : String(e.key) === '8' ? 'down' : modules.title.keyForEvent(e) } };
  assert.ok(replayTitleKeyMatrix(nativeMapped).every(r => r.equal), 'Native-mapped control is accepted, not forced to differ');
});

test('ROP1-B09 mounted ranking locks obsolete Yes/No controls on connecting; exit still preserves its selection', () => {
  const [rank, exit] = replayTitleOverlays(host, modules);
  // Network_Connect 0x5750c selects page3; NetMenu_KeyPressed 0x593cc
  // locks Yes/No. The replay's old No activation must not return or restart BGM.
  assert.deepEqual(rank.states, [0, 1, 3, 3]); assert.equal(rank.opened.bgmKey, 'stop');
  assert.equal(rank.after_return.ranking, true); assert.equal(rank.after_return.selection, 3); assert.equal(rank.after_return.bgmKey, 'stop');
  assert.deepEqual(rank.offline_intents, [], 'no fabricated error result, request or charge');
  assert.equal(exit.exit_panel.closesTab, false); assert.equal(exit.exit_panel.deletesSaves, false);
  assert.equal(exit.after_return.exit, false); assert.equal(exit.after_return.selection, 4);
  assert.deepEqual(rank.canvas_logical_size, [240, 400]); assert.deepEqual(exit.canvas_logical_size, [240, 400]);
});

test('All three NewGame ad-entry branches execute for both checkpoint controls, stopping before actual start/save', () => {
  const rows = replayAdSites(host, modules); assert.equal(rows.length, 6);
  for (const row of rows) {
    assert.equal(row.actual_view, row.row === 2 ? 'endings' : 'confirm'); assert.equal(row.storage_writes, 0);
    assert.equal(row.native_ad_api_pair, true); assert.ok(row.actual_intents.every(i => i.type === 'title-dismissed'));
  }
});

test('Network geometry keeps native retry snapshots while live Yes now paints the ROP1-B09 connecting page', () => {
  const rows = replayNetworkGeometry(modules); assert.equal(rows.length, 45);
  const current = rows.filter(r => r.current_logical_center); assert.equal(current.length, 5);
  const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
  const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
  const sprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
  for (const row of rows) {
    assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
    if (row.netState !== 2) {
      if (row.current_logical_center) assert.equal(row.equal, true);
      continue;
    }
    // The legacy replay labels two OK presses as retry. Live input now
    // reaches page3 (NetMenu_Render 0x58c48..0x58c98, bank5/id5 at120,180).
    assert.deepEqual(row.actual, [['net:5', 120, 180]]);
    // Keep the old error-page geometry coverage with an explicit snapshot:
    // NetMenu_Render 0x58a8c..0x58ba4 keeps base+10/+77/+90 on page2.
    const plan = networkMenuPlan({ ...createNativeNetworkMenu().state, netState: 2, sel: row.sel }, sprites,
      { networkText: getNetworkText, rtcm: getRtcm });
    const anchors = plan.ops.filter(op => op.op === 'text' || op.group === 'rmgm')
      .map(op => [op.op === 'text' ? op.textId : 'underline', op.x, op.y]);
    assert.deepEqual(anchors, nativeNetworkAnchors(120, 200, 2, row.sel));
  }
});

test('Unsealed count audit exposes all eight candidate ids, scope limits and derived comparisons', nativeFixture, async () => {
  const r = await runTitlePolicyAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(new Set(r.candidate_ids).size, 8); assert.deepEqual(r.candidate_ids, CANDIDATE_IDS);
  assert.equal(r.summary.title_entry_cases, 9); assert.equal(r.summary.new_menu_ad_entry_contexts, 6);
  assert.equal(r.summary.keypad_differences, r.title_keys.filter(x => !x.equal).length);
  assert.equal(r.summary.rank_entry_flag_cases, 256); assert.equal(r.summary.rank_entry_state_differences, r.rank_entry_flags.filter(x => !x.equal).length);
  assert.equal(r.summary.geometry_differences, r.network_geometry.filter(x => !x.equal).length);
  assert.ok(r.not_checked.some(s => s.includes('do not prove a longer visible logo')));
  assert.ok(r.not_checked.some(s => s.includes('not CSS viewport sizes')));
  await assert.rejects(() => runTitlePolicyAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI refuses malformed flags and refuses existing evidence before opening the audited root', () => {
  for (const args of [['--pack', '1'], ['--root'], ['--root', ROOT, '--root', ROOT], ['--output', '--root']]) {
    const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-title-policy-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserved');
    const r = spawnSync(process.execPath, [TOOL, '--root', join(dir, 'missing'), '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserved');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.match(dir.split(sep).at(-1), /^rop1-title-policy-audit-/);
    rmSync(dir, { recursive: true, force: true });
  }
});
