import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { HOST_NAMES, createMenuReturnHost, openMenuThroughProcess, loadMenuModules, nativeHelpClose, nativeQuitInstall, probeQuitSaveGate,
  readMenuReturnContract, replayHelpReturn, replayTitleOptions, runMenuReturnAudit } from '../tools/rop-audit/rop1-menu-return-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const TOOL = resolve(ROOT, 'tools/rop-audit/rop1-menu-return-fast-audit.mjs');
const nativeFixture = { skip: !existsSync(ELF) && 'Original Pack1 ELF unavailable' };
const source = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES), modules = await loadMenuModules(ROOT);
const idle = { error: null, wait: null, queue: [], pendingMapId: null, pendingRequest: null, select: null };

test('Menu proof pins21 spans, distinct help/quit/state GOT objects, reset gate, audio and save callers', nativeFixture, () => {
  const p = readMenuReturnContract(readFileSync(ELF)); assert.equal(p.reviewed.length, 21);
  assert.equal(p.quitAddress, 0x8bc08); assert.equal(p.helpAddress, 0x8f990);
  assert.equal(p.quitStateAddress, 0x90ed1); assert.notEqual(p.quitStateAddress, p.quitAddress + 3);
  for (const at of [0x5b958, 0x49b6c, 0x499c8, 0x4a0dc, 0x5b80c, 0x51508, 0x51554, 0x5a908, 0x51ee4, 0x5b8d4]) {
    assert.ok(p.reviewed.some(s => s.address === at && /^[a-f0-9]{64}$/.test(s.sha256)));
  }
});

test('Native proof refuses any changed ELF, not only changed sampled instructions', nativeFixture, () => {
  for (const at of [16, 0x5b814, 0x51f24, 0x766b0]) {
    const b = Buffer.from(readFileSync(ELF)); b[at] ^= 1;
    assert.throws(() => readMenuReturnContract(b), /Unreviewed native binary/);
  }
});

test('Original reinstallation retains all four selections; reset initializes0; title close has no quit selection', () => {
  for (let sel = 0; sel < 4; sel++) {
    assert.equal(nativeQuitInstall(sel, false), sel); assert.equal(nativeQuitInstall(sel, true), 0);
    for (const key of [-5, 53, -16]) {
      assert.deepEqual(nativeHelpClose('ingame', sel, key), { destination: 'quit', selection: sel });
      assert.deepEqual(nativeHelpClose('nogame', sel, key), { destination: 'title-main', selection: null });
    }
  }
  for (const bad of [-1, 4, 0.5, NaN]) assert.throws(() => nativeQuitInstall(bad, false));
  assert.throws(() => nativeQuitInstall(2, 0)); assert.throws(() => nativeHelpClose('title', 2, 53));
  assert.throws(() => nativeHelpClose('ingame', 2, 5), 'Web normalized5 is not native ASCII53');
});

test('Host extractor requires each actual helper once and LF-normalizes its source seals', () => {
  assert.equal(Object.keys(host.hashes_lf).length, HOST_NAMES.length);
  const lf = extractHostFunctions(source.replace(/\r\n/g, '\n'), HOST_NAMES);
  assert.deepEqual(host.hashes_lf, lf.hashes_lf);
  assert.throws(() => extractHostFunctions(source, [...HOST_NAMES, 'missingAuditMethod']), /missing/i);
});

test('menu fixture consumes one real Process before confirmation and preserves timer ownership', () => {
  const h = createMenuReturnHost(host, modules), c = h.ctx, timer = c.timerRun;
  assert.equal(c.openNativeMenu(4), true);
  assert.equal(c.nativeMenu.isOpen(), false);
  assert.equal(c.timerRun, timer);
  assert.equal(c.timerRun.running, true);
  assert.equal(c.pendingNativeMenuOpen.session, h.session);
  assert.equal(h.events.filter(e => e.type === 'pauseTimer').length, 0);
  h.process();
  assert.equal(c.nativeMenu.isOpen(), true);
  assert.equal(c.nativeMenu.snapshot().tab, 4);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.remainingMs, 60000 - c.gameTickMs);
  assert.equal(c.gameFrame, 1);
  assert.equal(c.pendingNativeMenuOpen, null);
  assert.equal(h.events.filter(e => e.type === 'pauseTimer').length, 1);
  assert.deepEqual(h.events.filter(e => e.type === 'supplied-render'), [{ type: 'supplied-render', frame: 1, menu: true }]);
  assert.equal(c.nativeMenu.confirm().effect, 'open-saves-fallback');
});

test('menu fixture rejects an omitted Process and never promotes pending admission to an open menu', () => {
  const h = createMenuReturnHost(host, modules);
  h.process = () => {};
  assert.throws(() => openMenuThroughProcess(h, 4), /Process consumes the queued input/);
  assert.equal(h.ctx.nativeMenu.isOpen(), false);
  assert.equal(h.ctx.timerRun.running, true);
});

test('queued menu refuses replaced timer ownership and out-of-scope effects fail closed', () => {
  const h = createMenuReturnHost(host, modules), c = h.ctx;
  assert.equal(c.openNativeMenu(4), true);
  c.timerRun = { ...c.timerRun };
  h.process();
  assert.equal(c.nativeMenu.isOpen(), false);
  assert.equal(c.pendingNativeMenuOpen, null);
  assert.equal(h.events.filter(e => e.type === 'pauseTimer').length, 0);
  assert.throws(() => c.processEffects([{ type: 'timer', minutes: 99, running: true }], 1), /controlled menu selection effects/);
});

test('Help replay executes outer Quit entry, topic/page input and every close path; title is a no-quit control', () => {
  for (const close of ['confirm', 'cancel', 'host-cancel']) for (const phase of ['ingame', 'nogame']) {
    const r = replayHelpReturn(host, modules, { topic: 3, page: 4, close, phase });
    assert.equal(r.equal, JSON.stringify(r.expected) === JSON.stringify(r.actual));
    assert.equal(r.before.topic, 3); assert.equal(r.before.page, 4);
    if (phase === 'nogame') { assert.equal(r.equal, true); assert.equal(r.next_confirm_effect, null); }
    else {
      assert.equal(r.actual.destination, 'quit'); assert.equal(r.expected.selection, 2);
      assert.deepEqual(r.next_confirm_effect, { type: 'quit-action', index: r.actual.selection });
    }
  }
});

test('Controlled retained/reset variants prove the help detector without requiring the game bug to persist', () => {
  const opening = /openSecondary\('help', \{ phase: 'ingame', returnTo: \{ type: 'quit', sel: [^}]+\} \}\)/g;
  assert.equal([...host.source.matchAll(opening)].length, 1);
  for (const sel of [0, 2]) {
    const controlled = { ...host, source: host.source.replace(opening,
      `openSecondary('help', { phase: 'ingame', returnTo: { type: 'quit', sel: ${sel} } })`) };
    for (const close of ['confirm', 'cancel', 'host-cancel']) {
      const r = replayHelpReturn(controlled, modules, { topic: 7, page: 2, close });
      assert.equal(r.actual.selection, sel); assert.equal(r.equal, sel === 2);
    }
  }
});

test('Approved ROP1-B96 (S16-03): warm title options keep the live clip and its position', () => {
  for (const close of ['confirm', 'cancel', 'host-cancel']) {
    const r = replayTitleOptions(host, modules, { volume: 5, bgmOff: 0, warm: true, muted: false, close });
    // Native OptionMenu_OnMsgOpen 0x5a930 frees the clip (res_freeBGMSound
    // 0x5c62c), which the audit still reports as its expected rule. The
    // approved improvement keeps the live Pack1 player instead.
    assert.equal(r.equal, false);
    assert.equal(r.expected.releasedAtEntry, true);
    assert.equal(r.actual.releasedAtEntry, false);
    assert.equal(r.actual.noPlayerCreatedOnEntry, true);
    assert.equal(r.actual.newPlayersOnClose, 0);
    assert.equal(r.before.length, 1); assert.equal(r.before[0].time, 37);
    assert.deepEqual(r.entry, r.before); assert.deepEqual(r.during, r.before);
    assert.equal(r.after.length, 1); assert.equal(r.after[0].time, 37);
    assert.equal(r.after[0].pauses, 0);
    assert.equal(r.storage_writes, 1);
  }
});

test('Approved ROP1-B96 (S16-03): restoring the unconditional options free matches the native audit', () => {
  const guard = 'if (kind === \'options\' && !keepOptionsClip) stopBgmPlayback({ nativeFree: true });';
  assert.equal(host.source.split(guard).length, 2);
  const controlled = { ...host, source: host.source.replace(guard, "if (kind === 'options') stopBgmPlayback({ nativeFree: true });") };
  const r = replayTitleOptions(controlled, modules, { volume: 5, bgmOff: 0, warm: true, muted: false });
  assert.equal(r.equal, true); assert.equal(r.actual.releasedAtEntry, true);
  assert.equal(r.actual.newPlayersOnClose, 1); assert.equal(r.after[0].time, 37);
  assert.deepEqual(r.after[1].playTimes, [0]);
});

test('Muted/off controls do not play; ROP1-B10 failed storage keeps the approved live clip', () => {
  const muted = replayTitleOptions(host, modules, { volume: 0, bgmOff: 0, warm: true, muted: true });
  assert.equal(muted.equal, true); assert.equal(muted.actual.newPlayersOnClose, 0);
  // Approved ROP1-B96 (S16-03) also keeps a warm live clip when the persisted
  // BGM row is off but the player still exists; no new playback is created.
  const off = replayTitleOptions(host, modules, { volume: 0, bgmOff: 1, warm: true, muted: false });
  assert.equal(off.equal, false); assert.equal(off.actual.releasedAtEntry, false);
  assert.equal(off.actual.newPlayersOnClose, 0); assert.equal(off.before[0].time, 37);
  const both = replayTitleOptions(host, modules, { volume: 0, bgmOff: 1, warm: true, muted: true });
  assert.equal(both.equal, true); assert.equal(both.actual.newPlayersOnClose, 0);
  for (const close of ['confirm', 'cancel', 'host-cancel']) {
    const r = replayTitleOptions(host, modules, { volume: 4, bgmOff: 0, warm: true, muted: false, failStorage: true, close });
    // OptionMenu_KeyPressed 0x5b31c..0x5b348 ignores the write result and
    // returns through MenuFrame. ROP1-B10 adds one truthful notice afterwards,
    // and the approved improvement keeps the already-playing clip.
    assert.deepEqual(r.actual, { releasedAtEntry: false, noPlayerCreatedOnEntry: true,
      noGestureRestartInside: false, activeKind: null, newPlayersOnClose: 0, freshStartAtZero: true });
    assert.equal(r.storage_writes, 0);
    assert.equal(r.after.length, 1);
    assert.equal(r.after[0].time, 37);
    assert.deepEqual(r.notices.filter(e => e.type === 'notice'), [{ type: 'notice', text: '설정을 저장하지 못했습니다' }]);
  }
});

test('Busy snapshots fail outer entry and unconfirmed choice opens only reference tabs, not Quit', async () => {
  for (const extra of [{ wait: 'dialogue' }, { wait: 'delay' }, { error: { message: 'controlled' } }, { queue: [{ id: 0 }] }]) {
    const r = await probeQuitSaveGate(host, modules, { ...idle, ...extra });
    assert.equal(r.opened, false); assert.equal(r.saveEntry, 'not-reached');
  }
  const r = await probeQuitSaveGate(host, modules, { ...idle, wait: 'select', select: { id: 'controlled-select', confirmed: false } });
  assert.equal(r.opened, true); assert.equal(r.choiceRef, true); assert.equal(r.quitOpened, false);
  assert.notEqual(r.outerEffect, 'open-saves-fallback'); assert.equal(r.saveEntry, 'not-reached');
});

test('Injected idle+pending flags reach refusal; plain idle passes only the pre-write boundary', async () => {
  const normal = await probeQuitSaveGate(host, modules, idle);
  assert.equal(normal.quitOpened, true); assert.equal(normal.saveEntry, 'passed-eligibility-boundary');
  for (const extra of [{ pendingMapId: 4 }, { pendingRequest: { type: 'controlled' } }, { pendingMapId: 4, pendingRequest: { type: 'controlled' } }]) {
    const r = await probeQuitSaveGate(host, modules, { ...idle, ...extra });
    assert.equal(r.quitOpened, true); assert.equal(r.saveEntry, 'refused-before-saving');
    assert.equal(r.saveEligibility.ok, false); assert.ok(r.notices.some(e => e.type === 'notice'));
  }
});

test('Counted real replay remains INCOMPLETE without source seals and never promotes synthetic gates to reachability', nativeFixture, async () => {
  const r = await runMenuReturnAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.summary.help_cases, r.help_web_page_counts.reduce((a, b) => a + b, 0) * 6);
  assert.equal(r.summary.help_mismatches, r.help.filter(x => !x.equal).length);
  assert.equal(r.summary.options_cases, 147); assert.equal(r.summary.options_mismatches, r.options.filter(x => !x.equal).length);
  assert.equal(r.summary.gate_cases, 64);
  assert.equal(r.summary.gate_menu_refused + r.summary.gate_reference_without_quit
    + r.summary.gate_quit_save_refused + r.summary.gate_save_boundary_passed, r.summary.gate_cases);
  assert.equal(new Set(r.save_entry_gates.map(x => JSON.stringify(x.input))).size, 64);
  for (const row of [...r.help, ...r.options]) assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
  assert.ok(r.not_checked.some(s => s.includes('counterfactual snapshots')));
  assert.ok(r.not_checked.some(s => s.includes('not certified reachable')));
  await assert.rejects(() => runMenuReturnAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI rejects malformed flags before auditing and never overwrites prior evidence', () => {
  for (const args of [['--pack', '1'], ['--root'], ['--root', ROOT, '--root', ROOT], ['--output', '--root']]) {
    const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-menu-return-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserved');
    const r = spawnSync(process.execPath, [TOOL, '--root', join(dir, 'missing'), '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserved');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.match(dir.split(sep).at(-1), /^rop1-menu-return-audit-/);
    rmSync(dir, { recursive: true, force: true });
  }
});
