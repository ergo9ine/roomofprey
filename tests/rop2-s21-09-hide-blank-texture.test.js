/** S21-09 — Pre-hide frame must not overwrite the blank resume texture after show.
 *
 *  Native ground truth (libroomofprey2.arm32 & classes.dex):
 *   - Java_co_kr_eamobile_CletEntry_nativeLoop @0x7cdec locks midas_mutex (0x981e0)
 *     at 0x7ce04 across timerLoop (0x7ce10) and updateScreen (0x7ce18), unlock 0x7ce24.
 *   - Java_co_kr_eamobile_CletEntry_nativePauseApp @0x7cf58 and nativeResumeApp @0x7cfbc
 *     lock the exact same midas_mutex at 0x7cf70 and 0x7cfbc.
 *   - Because pause and resume are mutually exclusive with timerLoop/updateScreen,
 *     a pre-hide frame cannot interleave with pause/resume.
 *   - On resume, nativeResumeApp recreates the LCD texture blank (NULL buffer at 0x81a88).
 *     At the same-ms timer admission boundary, the first resumed loop performs no guest render,
 *     leaving the display blank until the next admitted guest flush.
 *   - Input delivery resumes via the Java GL-frame gate (resumeGuestOnGlThreadIfNeeded),
 *     which holds input until the first resumed frame completes.
 *
 *  In the port, an asynchronous resource load awaiting rop2RepaintChain previously
 *  allowed rop2OnAppHide and rop2OnAppShow to run mid-frame. When the pre-hide frame
 *  settled, it called renderer.present() (overwriting the blank resume texture) and
 *  called rop2ResumeInputFrameDone() in its finally block (prematurely releasing the input hold).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

function readU32LE(buf, addr) {
  return buf.readUInt32LE(addr);
}

function extractAppFunctions(src, fnNames) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(fnNames);
  const found = {};
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found[node.id.name] = src.slice(node.start, node.end);
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  for (const name of fnNames) {
    assert.ok(found[name], `Function ${name} not found in src/app.js`);
  }
  return found;
}

test('S21-09 ELF words: nativeLoop and pause/resume are serialized under midas_mutex', () => {
  // Java_co_kr_eamobile_CletEntry_nativeLoop @0x7cdec
  // 0x7ce04: bl pthread_mutex_lock -> ebfe820b
  assert.equal(readU32LE(BIN, 0x7ce04), 0xebfe820b, '0x7ce04: bl pthread_mutex_lock');
  // 0x7ce10: bl timerLoop -> eb000f0c
  assert.equal(readU32LE(BIN, 0x7ce10), 0xeb000f0c, '0x7ce10: bl timerLoop');
  // 0x7ce18: bl updateScreen -> eb000e75
  assert.equal(readU32LE(BIN, 0x7ce18), 0xeb000e75, '0x7ce18: bl updateScreen');
  // 0x7ce24: b pthread_mutex_unlock -> eafe8275
  assert.equal(readU32LE(BIN, 0x7ce24), 0xeafe8275, '0x7ce24: b pthread_mutex_unlock');

  // Java_co_kr_eamobile_CletEntry_nativePauseApp @0x7cf58
  // 0x7cf70: bl pthread_mutex_lock -> ebfe81b0
  assert.equal(readU32LE(BIN, 0x7cf70), 0xebfe81b0, '0x7cf70: bl pthread_mutex_lock');

  // Java_co_kr_eamobile_CletEntry_nativeResumeApp @0x7cfbc
  // 0x7cfbc: bl pthread_mutex_lock -> ebfe819d
  assert.equal(readU32LE(BIN, 0x7cfbc), 0xebfe819d, '0x7cfbc: bl pthread_mutex_lock');
});

test('S21-09: pre-hide frame does not present over blank resume texture or clear input hold after show', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const fns = extractAppFunctions(appSrc, [
    'rop2ResumeInputFrameDone',
    'rop2OnAppHide',
    'rop2OnAppShow',
    'rop2FrameOwnerOnce',
  ]);

  let resolveRepaint;
  const pendingRepaint = new Promise((resolve) => { resolveRepaint = resolve; });

  let presentCalls = 0;
  const sandbox = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2FrameBusy: false,
    rop2GameStarted: true,
    rop2Mini: null,
    rop2AppHidden: false,
    rop2ResumeInputHeld: false,
    rop2HostBoundary: null,
    rop2OptOverlay: null,
    rop2FrameDue: 1000,
    rop2FrameLastSample: 950,
    getRoP2FrameSliceMs: () => 50,
    setRoP2FrameSliceMs: () => {},
    hostCtx: { gameTickMs: 50 },
    rop2GameSlice: () => true,
    rop2PaintFrame: () => {},
    rop2RepaintChain: pendingRepaint,
    renderer: {
      present: () => { presentCalls += 1; },
      presentation: { invalidate: () => {} },
    },
    rop2Host: {
      audio: { suspend() {}, resume() {}, handle() {} },
      title: { hideNotify() {}, showNotify() {} },
    },
    canvas: { dataset: {} },
    Date: { now: () => 1000 },
    rop2: {
      session: { snapshot: () => ({ wait: null, queue: [] }), clearHostClockPrecharges() {} },
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      playtimePaused: false,
      appHidden: false,
    },
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
  };

  const script = new vm.Script([
    fns.rop2ResumeInputFrameDone,
    fns.rop2OnAppHide,
    fns.rop2OnAppShow,
    fns.rop2FrameOwnerOnce,
  ].join('\n'));

  const ctx = vm.createContext(sandbox);
  script.runInContext(ctx);

  // Start frame before hide (rop2FrameOwnerOnce awaits rop2RepaintChain)
  const framePromise = sandbox.rop2FrameOwnerOnce(1000);

  // Hide and show while the frame's repaint chain is in flight
  sandbox.rop2OnAppHide();
  assert.equal(sandbox.rop2AppHidden, true);

  sandbox.rop2OnAppShow();
  assert.equal(sandbox.rop2AppHidden, false);
  assert.equal(sandbox.rop2ResumeInputHeld, true);

  // Settle the repaint chain
  resolveRepaint();
  await framePromise;

  // ORIGINAL-BUG P2-S21-R4-09: the stale pre-hide frame must not present over the blank resume texture
  assert.equal(presentCalls, 0, 'stale pre-hide frame should not present after show');

  // Resumed input hold must belong to the resumed host-frame attempt, not cleared by the pre-hide frame
  assert.equal(sandbox.rop2ResumeInputHeld, true, 'rop2ResumeInputHeld must remain true until post-resume frame completes');
});

test('S21-09: rop2FrameOwnerOnce executes without ReferenceError when rop2AppHidden is undefined in extracted scope', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const fns = extractAppFunctions(appSrc, [
    'rop2ResumeInputFrameDone',
    'rop2FrameOwnerOnce',
  ]);

  const sandbox = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2FrameBusy: false,
    rop2FrameDue: 1000,
    rop2FrameLastSample: 950,
    getRoP2FrameSliceMs: () => 50,
    rop2GameSlice: () => true,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    renderer: { present: () => {} },
    Date: { now: () => 1000 },
    rop2ResumeInputHeld: true,
    // rop2AppHidden is intentionally undefined in this sandbox
  };

  const script = new vm.Script([
    fns.rop2ResumeInputFrameDone,
    fns.rop2FrameOwnerOnce,
  ].join('\n'));

  const ctx = vm.createContext(sandbox);
  script.runInContext(ctx);

  await assert.doesNotReject(async () => {
    await sandbox.rop2FrameOwnerOnce(1000);
  });
  assert.equal(sandbox.rop2ResumeInputHeld, false, 'rop2ResumeInputHeld cleared when not hidden and visibilityGen matches');
});

