import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { CLOCK_RECORDS, clockState, clockView, createClockSession, nativeChapterOff, nativeClockPoll,
  nativeROffNoScore, nativeTimePlus, nativeTimerDelta, readGameClockContract, runClockOp, runGameClockAudit, setupClockScene } from '../tools/rop-audit/rop3-gameclock-fast-audit.mjs';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { dimensionRenderer, readReturnRecord } from '../tools/rop-audit/rop3-return-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const read = (p) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', p)));
const fixture = { skip: ![ELF, ...CLOCK_RECORDS.map((p) => resolve(ROOT, '.analysis/rop3/analysis/records', p.file)),
  ...['manifest.json', 'maps.json', 'shell-records.json', 'linked-text.json', 'sprites.json'].map((p) => resolve(ROOT, 'public/assets3', p))].every(existsSync) && 'Original Pack3 clock fixtures unavailable' };

test('Clock oracle pins both selected expiry branches, callback ordering and strict-negative TimePlus', fixture, () => {
  const c = readGameClockContract(readFileSync(ELF)); assert.equal(c.eventBit, 44); assert.equal(c.expiryEvent, 3);
  assert.equal(c.reviewed.length, 17); assert.ok(c.reviewed.every((r) => /^[a-f0-9]{64}$/.test(r.sha256)));
});

test('Clock oracle refuses a changed original binary', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x51348] ^= 1;
  assert.throws(() => readGameClockContract(bytes), /Unreviewed native binary/);
});

test('Native R selection masks expired chapter, then R expiry invokes chapter-off terminus', () => {
  const g = clockState({ chapter: 1000, chapterElapsed: 1100, r: 2000, rElapsed: 1999 }); nativeClockPoll(g);
  assert.equal(g.timeout, false); assert.equal(g.chapter.limit, 1000);
  g.r.elapsed = 2000; nativeClockPoll(g);
  assert.equal(g.timeout, true); assert.equal(g.chapter.limit, 0); assert.equal(g.r.limit, 2000);
  assert.deepEqual(g.calls, [[255, 3]]);
});

test('Native alarm threshold is strict and missed handler preserves both alarm fields', () => {
  const g = clockState({ chapter: 5000, chapterElapsed: 3000, alarm: 2, event: 7 });
  nativeClockPoll(g); assert.deepEqual(g.calls, []);
  g.chapter.elapsed += 1; nativeClockPoll(g);
  assert.deepEqual([g.alarm, g.event], [2, 7]); assert.deepEqual(g.calls, [[255, 7]]);
});

test('Native alarm callback sees old fields; positive rearm survives only below sampled remaining', () => {
  for (const [rearm, wanted] of [[0, -1], [1, 1], [2, -1], [3, -1]]) {
    const g = clockState({ chapter: 5000, chapterElapsed: 3500, alarm: 2, event: 7 });
    nativeClockPoll(g, { callback(state, event) {
      assert.deepEqual([state.alarm, state.event, event], [2, 7, 7]); state.alarm = rearm; state.event = 9; return true;
    } });
    assert.equal(g.alarm, wanted); assert.equal(g.event, wanted === -1 ? -1 : 9);
  }
});

test('Native successful alarm never falls through to expiry in the same poll', () => {
  const g = clockState({ chapter: 1000, chapterElapsed: 1001, alarm: 0, event: 7 });
  nativeClockPoll(g, { callback: () => true }); assert.equal(g.alarm, -1); assert.equal(g.timeout, false);
  nativeClockPoll(g); assert.equal(g.timeout, true); assert.deepEqual(g.calls, [[255, 7], [255, 3]]);
});

test('Minigame mode suppresses native alarm AND expiry, including elapsed clocks', () => {
  for (const config of [{ chapter: 1000 }, { r: 1000 }, { chapter: 1000, r: 1000 }]) for (const alarm of [-1, 1]) {
    const g = clockState({ ...config, chapterElapsed: 2000, rElapsed: 2000, alarm, event: alarm === -1 ? -1 : 7 });
    const before = clockView(g); nativeClockPoll(g, { mode: 1 }); assert.deepEqual(clockView(g), before);
  }
});

test('Native chapter-off clears an armed alarm even without a chapter resource', () => {
  const g = clockState({ r: 2000, alarm: 5, event: 7 }); nativeChapterOff(g);
  assert.deepEqual([g.alarm, g.event], [-1, -1]); assert.equal(g.rOn, true); assert.equal(g.r.limit, 2000);
});

test('Native RTimerOff(0) retains stored time; active-clock projection does not claim a persistence audit', () => {
  const g = clockState({ r: 600000, rElapsed: 599050 }); nativeROffNoScore(g);
  assert.equal(g.rOn, false); assert.equal(g.r.loaded, false); assert.deepEqual([g.r.limit, g.r.elapsed], [600000, 599050]);
  assert.equal(clockView(g).activeRLimit, 0);
});

test('Native TimePlus always adjusts chapter; signed8 wrap uses the full zero/nonzero sign partition', () => {
  for (const sign of [1, 127, 128, 255]) assert.equal(nativeTimerDelta(0x1080, sign), -128);
  assert.equal(nativeTimerDelta(0xffff, 0), 1); assert.equal(nativeTimerDelta(0x7fff, 255), -1);
  const g = clockState({ chapter: 1000, r: 2000 }); nativeTimePlus(g, 1, 1);
  assert.deepEqual([g.chapter.limit, g.r.limit], [2000, 2000]); assert.equal(g.rOn, true);
});

test('TimePlus zero does nothing special; strictly negative unarmed limit fires bit44/event3', () => {
  const g = clockState({ chapter: 1000 }); nativeTimePlus(g, 1, 0); assert.equal(g.chapter.limit, 0); assert.equal(g.timeout, false);
  nativeTimePlus(g, 1, 0); assert.equal(g.chapter.limit, 0); assert.equal(g.timeout, true); assert.deepEqual(g.calls, [[255, 3]]);
});

test('TimePlus armed-negative path has a distinct post-handler rule and retains missed alarms', () => {
  for (const hit of [false, true]) {
    const g = clockState({ chapter: 1000, alarm: 5, event: 7 }); nativeTimePlus(g, 2, 0, () => hit);
    assert.equal(g.chapter.limit, -1000); assert.equal(g.timeout, false); assert.deepEqual([g.alarm, g.event], [5, 7]);
  }
  const g = clockState({ chapter: 1000, alarm: 5, event: 7 });
  nativeTimePlus(g, 2, 0, (s) => { s.alarm = 0; return true; }); assert.deepEqual([g.alarm, g.event], [-1, -1]);
});

test('Clock reference rejects unreviewed domains and malformed callback results', () => {
  for (const elapsed of [NaN, Infinity, 1.5, 0x80000000]) assert.throws(() => nativeClockPoll(clockState({ chapter: 1000, chapterElapsed: elapsed })));
  for (const raw of [-1, 65536, 0.1]) assert.throws(() => nativeTimerDelta(raw, 0));
  assert.throws(() => nativeClockPoll(clockState(), { mode: 2 }));
  assert.throws(() => nativeClockPoll(clockState({ chapter: 1000, alarm: 1 })), /u8 event/);
  assert.throws(() => nativeClockPoll(clockState({ chapter: 1000, chapterElapsed: 1001, alarm: 1, event: 7 }), { callback: () => undefined }));
});

test('Actual VM clock helper arms ordinary timers and retains a matching positive TimePlus control', () => {
  const s = createClockSession(RoP3GameSession, ROP3_PACK, { chapter: 1000 });
  assert.equal(s.game.timer2.paused, true); runClockOp(s, 32, [1, 0, 1]); assert.equal(s.game.timer2.limitMs, 2000);
  s.pauseRoP3Timers(false); s.advanceGameClock(50); assert.equal(s.game.timer2.elapsedMs, 50);
});

test('Pinned clock scenes compare every original script chunk and text, rejecting altered staging', fixture, () => {
  const maps = read('maps.json');
  for (const pin of CLOCK_RECORDS) {
    const scene = maps.scenes.find((s) => s.id === pin.scene), bytes = readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', pin.file));
    const r = readReturnRecord(bytes, pin, scene); assert.ok(r.functions.length > 9); assert.ok(r.texts.length);
    const changed = structuredClone(scene); changed.functions.chunks[0].hex += '00';
    assert.throws(() => readReturnRecord(bytes, pin, changed), /Staged script chunks/);
  }
});

test('Original scene74 setup explicitly answers dialogue/popups and stops at idle before clock playback', fixture, async () => {
  const boot = await createRoP3Boot({ renderer: dimensionRenderer(read('manifest.json')), fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
  const setup = await setupClockScene(boot, 74); assert.equal(setup.inputs.filter((i) => i.type === 'dialogue-confirm').length, 34);
  assert.equal(setup.inputs.filter((i) => i.type === 'popup-confirm').length, 1);
  assert.equal(boot.session.wait, null); assert.equal(boot.session.game.rTimer.elapsedMs, 0);
});

test('Integrated clock audit separates controls, synthetic callbacks, injected verdicts and original routes; never certifies unsealed run', fixture, async () => {
  const r = await runGameClockAudit(ROOT, { measureSource: false }); assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.cases, 132441); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  for (const id of ['timeplus-signed-byte-control', 'minigame-alarm-expiry-suppression-control', 'original-scene-alarm-controls']) {
    assert.equal(r.checks.find((c) => c.id === id).mismatches, 0); // no assertion that known defects must persist
  }
  assert.deepEqual(r.traces.map((t) => t.scene), [22, 23, 74]);
  assert.equal(r.traces[2].samples.at(-1).elapsedMs, 599150, 'wall time includes the two 50ms resume frames');
  assert.equal(r.traces[2].samples.at(-1).resumeFrames, 2, 'TimerOn and the first alarm each leave a paused clock');
  assert.equal(r.traces[2].journal.length, 2); assert.ok(r.traces[2].journal.every((j) => j.hit));
  assert.equal(Object.keys(r.witnesses).length, 10);
  assert.deepEqual(r.witnesses['timeplus-target'].expected, { chapterLimit: 2000, activeRLimit: 2000, rOn: true, alarm: [-1, -1], timeout: false, calls: [] });
  assert.equal(r.witnesses['controlled-r-minigame-return'].input.slot, 7); // counted domain case, not an extra route
  assert.equal(r.traces[2].samples.at(-1).storedRClock.native.limit, 600000);
  assert.equal(r.traces[2].samples.at(-1).storedRClock.native.elapsed, 599050);
  assert.equal(r.traces[2].samples.at(-1).storedRClock.web.elapsed, 599050);
  assert.match(r.not_checked.join(' '), /unused slot5/); await assert.rejects(runGameClockAudit(ROOT), /fresh process/);
});

test('Clock CLI rejects malformed arguments and never overwrites prior evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-gameclock-fast-audit.mjs');
  for (const args of [['--unknown'], ['--root']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { cwd: ROOT, windowsHide: true, encoding: 'utf8' }); assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop3-gameclock-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, windowsHide: true, encoding: 'utf8' });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-gameclock-`)); rmSync(dir, { recursive: true, force: true });
  }
});
