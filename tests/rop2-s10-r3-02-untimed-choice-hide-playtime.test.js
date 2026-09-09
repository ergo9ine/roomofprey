/** S10-02 — Resuming an untimed choice retains the hidden playtime interval.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_setSelect @0x3c690 (0x3c6c4..0x3c6dc):
 *     a zero timer operand sets SEL+0x18 = -1 and arms STimer with limit -1000,
 *     producing a valid untimed selection that never expires.
 *   - EventMgr_OnMsgEvent @0x39b9c (0x39bb8..0x39be8):
 *     installs MainFrame_GameShowNotifySM @0x5bfe8 and MainFrame_GameHideNotifySM
 *     @0x5c01c, which only resume/stop audio and never call GameFrame_PlaytimePause
 *     @0x42f98 or GameFrame_TimerPause @0x430c0 (unlike GameFrame_HideNotify @0x43158).
 *   - GameFrame_PlaytimePause @0x42f98 (0x42fd4..0x42ff8) and
 *     MIDASKernelManager::currentTime @0x80a14:
 *     because playtime stays unpaused across an EventMgr hide, the entire wall-clock
 *     interval spent backgrounded during an untimed choice is banked into _lPlayTime.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP2KeyLatch, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { APP_SRC, extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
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
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function createUntimedChoiceHideHarness({ startClock = 100000 } = {}) {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });
  const s = boot.session;

  // Reach first-play untimed choice SCR_M_00 F24+431 (body 118, timer 0) honestly.
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  assert.equal(s.mapId, 0);
  assert.equal(s.dialogue?.textId, 118);
  assert.equal(s.select?.timerTotalSec, 0, 'SCR_M_00 F24+431 is an untimed choice');
  assert.equal(s.select?.timerLimitMs, -1000);

  let clock = startClock;
  const rop2 = {
    session: s,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: startClock,
    collSaveBusy: false,
  };
  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    String,
    gate: { isCurrent: () => true },
    token: 's10-02',
    canvas,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => {
      const fn = s[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2HostBoundary: { flush() {} },
    rop2Host: {
      title: { hideNotify() {}, showNotify() {}, networkHide() {} },
      audio: { suspend() {}, resume() {} },
      gameover: { status: () => ({ mounted: false, playtimePaused: false }) },
    },
    rop2Menu: { isOpen: () => false, networkHide() {} },
    rop2Qm: { open: false },
    rop2OptOverlay: null,
    rop2KeyLatch: createRoP2KeyLatch(),
    rop2TakeTouchPoint,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: startClock,
    rop2WorldSaveStep: 0,
    rop2GameSlice: () => true,
    rop2OptOverlay: null,
    rop2ResumeInputFrameDone: () => {},
    getRoP2FrameSliceMs: () => 50,
    setRoP2FrameSliceMs: () => {},
    rop2ApplyNetworkCadence: () => {},
  };

  const fns = [
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'rop2OnAppHide',
    'rop2OnAppShow',
    'rop2ResumeInputFrameDone',
    'rop2FrameOwnerOnce',
  ].map((name) => extractFunction(APP_SRC, name));
  vm.runInNewContext(
    `${fns.join('\n\n')}
    this.hide = rop2OnAppHide;
    this.show = rop2OnAppShow;
    this.frame = rop2FrameOwnerOnce;`,
    sandbox,
  );

  return {
    session: s,
    canvas,
    setClock: (ms) => { clock = ms; },
    hide: () => sandbox.hide(),
    show: async () => {
      sandbox.show();
      await sandbox.frame(clock);
    },
  };
}

test('S10-02: ELF pins EventMgr_setSelect timer=0 -> -1/-1000 and sound-only EventMgr hide/show callbacks', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_setSelect @0x3c6c4..0x3c6e0: timer==0 sets limit=-1000 (0x83000000 >> 21) and SEL+0x18=-1.
  assert.equal(u32(0x3c6c8), 0xe3530000, '0x3c6c8: cmp r3, #0');
  assert.equal(u32(0x3c6dc), 0xe1a00ac0, '0x3c6dc: asr r0, r0, #0x15 (-1000)');
  assert.equal(u32(0x3c6e0), 0xe3e01000, '0x3c6e0: mvn r1, #0 (-1)');

  // MainFrame_GameShowNotifySM @0x5bfe8 and MainFrame_GameHideNotifySM @0x5c01c only touch audio.
  assert.equal(u32(0x5c008) >>> 24, 0xea, 'GameShowNotifySM @0x5c008 tail-calls SM_PlayBg');
  assert.equal(u32(0x5c038) >>> 24, 0xea, 'GameHideNotifySM @0x5c038 tail-calls SM_StopSound');

  // Contrast: GameFrame_HideNotify @0x43158 explicitly calls PlaytimePause(1) @0x42f98.
  assert.equal(blTarget(0x43164), 0x42f98, '0x43164: bl GameFrame_PlaytimePause');
});

test('S10-02: hiding and resuming fresh-play untimed choice SCR_M_00 F24+431 accrues the 10-second hidden playtime interval without throwing', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const h = await createUntimedChoiceHideHarness({ startClock: 100000 });
  const { session: s, canvas } = h;
  const playBefore = s.game.playTimeMs;

  h.setClock(100000);
  h.hide();
  assert.equal(canvas.dataset.rop2Hidden, '1');

  h.setClock(110000);
  await h.show();
  assert.equal(canvas.dataset.rop2Hidden, '0');
  assert.equal(s.wait, 'select', 'untimed choice remains pending on resume');
  assert.equal(s.select.confirmed, false, 'untimed choice never expires across hide');
  assert.equal(s.game.playTimeMs - playBefore, 10000, '10-second hidden interval is retained in playtime');
  assert.equal(s.select.timerElapsedMs, 0, 'untimed choice elapsed stays 0 across hide');
  assert.equal(s.select.displaySeconds, -1, 'untimed choice keeps sentinel displaySeconds = -1');

  assert.doesNotThrow(() => s.advanceSelectClock(10000, { commit: false }), 'commit:false selection clock must guard untimed choices');
  assert.equal(s.select.timerElapsedMs, 0, 'untimed choice does not accumulate countdown elapsed ms');
});
