// S13-R9-01: Dry uses integer millisecond samples for both input callbacks and
// render frames.
// Native evidence (libroomofprey1.arm32):
// - MIDASKernelManager::currentTime (0x690b8) / MC_knlCurrentTime (0x620bc):
//   0x690c8 loads uint16 millitm; 0x690cc..0x690e0 returns seconds*1000 + millitm (int64).
// - MiniGame_KeyPressed (0x53ff0): 0x54020 samples MC_knlCurrentTime, 0x5403c stores
//   _lMouseCTime, and 0x54080..0x5408c subtracts integer heat[sel].
// - MiniGame_KeyReleased (0x53f20): 0x53f88..0x53f94 stamps integer releaseTime[sel].
// - MiniGame_KeyProc (0x542ac): 0x543ac..0x543c0 (>400 gate at 0x54d18) and
//   0x543dc..0x54424 sample MC_knlCurrentTime and write integer heat[sel].
// - MiniGame_Dry_getBackMotion (0x5288c, DRY_RELEASE_TIME 0x6e620): returns
//   motions 1/2/3 (stages 0/1/2) at exact integer thresholds 500/1000/1500ms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { native565SurfaceFor } from '../src/render/native-presentation.js';
import { miniHost } from './helpers/s21-mini-host.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ALL_SPRITES = JSON.parse(
  readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'),
).sprites;

function runNativeDryClockOracle() {
  const py = [
    'import io, json, struct, sys, zipfile',
    'from pathlib import Path',
    'root = Path.cwd()',
    "sys.path[:0] = [str(root / '.analysis/native-audit/deps'), str(root / '.analysis/rop1/unicorn-runtime')]",
    'from elftools.elf.elffile import ELFFile',
    'from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE',
    'from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_LR, UC_ARM_REG_PC, UC_ARM_REG_SP',
    "with zipfile.ZipFile(root / 'roomofprey1_64bit_v6.apk') as apk:",
    "    elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))",
    'u = Uc(UC_ARCH_ARM, UC_MODE_ARM)',
    'u.mem_map(0, 0x100000); u.mem_map(0x1000000, 0x200000); u.mem_map(0x3000000, 0x10000)',
    'for seg in elf.iter_segments():',
    "    if seg['p_type'] == 'PT_LOAD': u.mem_write(seg['p_vaddr'], seg.data())",
    "syms = {s.name: s['st_value'] for s in elf.get_section_by_name('.symtab').iter_symbols() if s.name}",
    'def rd(a, fmt="I"): return struct.unpack("<" + fmt, u.mem_read(a, struct.calcsize(fmt)))[0]',
    'def wr(a, v, fmt="I"):',
    '    n = struct.calcsize(fmt)',
    '    u.mem_write(a, struct.pack("<" + fmt, (v & ((1 << (8 * n)) - 1)) if fmt.isupper() else v))',
    'ext = {}',
    'for sec in elf.iter_sections():',
    "    if sec['sh_type'] != 'SHT_REL': continue",
    "    st = elf.get_section(sec['sh_link'])",
    '    for rel in sec.iter_relocations():',
    "        k = rel['r_info_type']",
    '        if k not in (2, 21, 22): continue',
    "        s = st.get_symbol(rel['r_info_sym']); addr = s['st_value']",
    '        if not addr:',
    '            if s.name not in ext: ext[s.name] = 0x3001000 + len(ext) * 4',
    '            addr = ext[s.name]',
    "        if k == 2: addr += rd(rel['r_offset'])",
    "        wr(rel['r_offset'], addr)",
    'ftime_queue = [(100, 100), (100, 600), (100, 600), (100, 600), (101, 100), (101, 100), (101, 100), (101, 600), (101, 600), (101, 600), (101, 601)]',
    'def on_ftime():',
    '    tp = u.reg_read(UC_ARM_REG_R0); sec, ms = ftime_queue.pop(0)',
    '    wr(tp, sec, "i"); wr(tp + 4, ms, "H"); return 0',
    'hooks = {ext["ftime"]: on_ftime}',
    'def hook(uc, addr, size, _):',
    '    if addr in hooks:',
    '        res = hooks[addr]()',
    '        if res is not None:',
    '            uc.reg_write(UC_ARM_REG_R0, res & 0xffffffff)',
    '            uc.reg_write(UC_ARM_REG_R1, (res >> 32) & 0xffffffff)',
    '        uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))',
    'u.hook_add(UC_HOOK_CODE, hook)',
    'def call(name, *args):',
    '    u.reg_write(UC_ARM_REG_SP, 0x11fff00); u.reg_write(UC_ARM_REG_LR, 0x3000000)',
    '    for r, a in zip((UC_ARM_REG_R0, UC_ARM_REG_R1), args): u.reg_write(r, a & 0xffffffff)',
    '    u.emu_start(syms[name], 0x3000000, timeout=2000000, count=100000)',
    '    return u.reg_read(UC_ARM_REG_R0) | (u.reg_read(UC_ARM_REG_R1) << 32)',
    'dry = 0x1000000; info = 0x1001000',
    'wr(syms["_iIDMiniDry"], dry); wr(syms["_iIDMiniInfo"], info)',
    'wr(info + 12, 255, "B"); wr(syms["_iCurMiniIdx"], 1, "B")',
    'got = 0x54000 + 8 + rd(0x54094); wr(rd(got + rd(0x54098)), -9999, "i")',
    'call("MiniGame_KeyPressed", -5)',
    'stages = []',
    'for _ in range(3):',
    '    call("MiniGame_KeyProc")',
    '    h = rd(dry + 8, "q")',
    '    m = call("MiniGame_Dry_getBackMotion", h & 0xffffffff, (h >> 32) & 0xffffffff) & 0xffffffff',
    '    wr(dry + 0x9e, (m - 1) & 0xff, "B")',
    '    stages.append({"heat": h, "stage": m - 1})',
    'call("MiniGame_KeyReleased", -5)',
    'print(json.dumps({"stages": stages, "releasedAt": rd(dry + 0x68, "q"), "delay": rd(dry + 0x38, "q")}))',
  ].join('\n');
  const env = { ...process.env, PYTHONIOENCODING: 'utf-8' };
  delete env.PYTHONPATH;
  const res = spawnSync(process.execPath, ['scripts/run-python.mjs', '-c', py], {
    cwd: ROOT, env, encoding: 'utf8', timeout: 30000, windowsHide: true,
  });
  assert.equal(res.status, 0, `${res.error ?? ''}\n${res.stderr}`);
  return JSON.parse(res.stdout);
}

test('S13-R9-01: production Dry mount with fractional performance.now() matches native stage thresholds and steam draw', async (t) => {
  const native = runNativeDryClockOracle();
  assert.deepEqual(native, {
    stages: [
      { heat: 500, stage: 0 },
      { heat: 1000, stage: 1 },
      { heat: 1500, stage: 2 },
    ],
    releasedAt: 101601,
    delay: 10000,
  });

  const perfDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let perfNow = 100005.9;
  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => perfNow },
  });
  t.after(() => {
    if (perfDescriptor) Object.defineProperty(globalThis, 'performance', perfDescriptor);
    else delete globalThis.performance;
  });

  const h = await miniHost(t, 1);
  const origAssets = h.c.minigameAssets();
  h.c.minigameAssets = () => ({
    ...origAssets,
    sprite: (name) => ALL_SPRITES.find((entry) => entry.name === name) ?? origAssets.sprite(name),
  });

  const loading = h.c.mountMinigame(1);
  // Publish art/resources at a fractional timestamp so setReady() anchors on performance.now().
  perfNow = 100010.8;
  await h.release();
  await loading;

  const ctl = h.c.mg.controller;
  const session = h.c.mg.session;
  const frameCanvas = h.c.mg.view.currentCanvas();
  const ctx = native565SurfaceFor(frameCanvas, { enabled: true })?.ctx ?? frameCanvas.getContext('2d');
  const steamDraws = [];
  const origPutImageData = ctx.putImageData.bind(ctx);
  ctx.putImageData = (img, x, y) => {
    if (x > 0) steamDraws.push({ x, y });
    return origPutImageData(img, x, y);
  };

  // Dismiss instruction popup with fractional key/render timestamps.
  perfNow = 100020.4;
  ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  perfNow = 100050.9;
  ctl.step();
  ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(session.popup, -1);

  // Hold OK at 100100.75ms -> native integer sample 100100ms.
  perfNow = 100100.75;
  ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });

  // Examine frames at 100600.1ms, 101100.1ms, and 101600.1ms -> exact 500/1000/1500ms thresholds.
  const expectedCoords = [
    { x: 80, y: 134 },
    { x: 71, y: 127 },
    { x: 62, y: 127 },
  ];
  const frameTimes = [100600.1, 101100.1, 101600.1];
  for (let i = 0; i < frameTimes.length; i += 1) {
    steamDraws.length = 0;
    perfNow = frameTimes[i];
    ctl.step();
    assert.equal(session.heat[0], native.stages[i].heat, `frame ${i} heat must match native`);
    assert.equal(session.stages[0], native.stages[i].stage, `frame ${i} stage must match native`);
    assert.deepEqual(
      steamDraws,
      [expectedCoords[i]],
      `frame ${i} must draw the visible steam sprite on the exact threshold frame`,
    );
  }
  assert.equal(Number.isInteger(session.holding.startMs), true, 'hold anchor must be quantized to integer ms');

  // Release at 101601.75ms -> integer release timestamp and hot 10000ms grace.
  perfNow = 101601.75;
  ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(Number.isInteger(session.releasedAt[0]), true, 'release timestamp must be integer ms');
  assert.equal(session.releasedAt[0], 101601 - 100050);
  assert.equal(session.decayDelay[0], native.delay);
});

test('S13-R9-01: initial, hide and resume anchors quantize fractional clocks while preserving monotonic guards', () => {
  const scheduler = { requestFrame: () => 1, cancelFrame() {} };

  // 1. Initial ready anchor before any scheduled render step.
  {
    let clock = 100.9;
    const s = new MiniGameSession({ id: 1 });
    s.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(s, {
      nativeDryerInput: true, autoStart: false, now: () => clock, scheduler,
    });
    try {
      clock = 150.75;
      ctl.press(0);
      assert.equal(s.holding.startMs, 50);
      clock = 650.1;
      ctl.step();
      assert.equal(s.heat[0], 500);
      assert.equal(s.stages[0], 0);
    } finally {
      ctl.destroy();
    }
  }

  // 2. Deferred setReady() + first render anchor, ordinary pause/resume and app hide/show.
  {
    let clock = 10.9;
    const s = new MiniGameSession({ id: 1 });
    s.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(s, {
      nativeDryerInput: true, ready: false, autoStart: false, now: () => clock, scheduler,
    });
    try {
      clock = 100.9;
      ctl.setReady();
      clock = 120.9;
      ctl.step();
      clock = 150.75;
      ctl.press(0);
      clock = 650.1;
      ctl.step();
      assert.equal(s.heat[0], 500);
      assert.equal(s.stages[0], 0);

      // Release at fractional time, then app-hide and app-resume across fractional timestamps.
      clock = 651.8;
      ctl.release();
      assert.equal(s.releasedAt[0], 531);
      clock = 700.9;
      ctl.setActive(false, { appNotification: true });
      assert.equal(ctl.now(), 580);
      clock = 1700.4;
      ctl.setActive(true, { appNotification: true });
      ctl.step();
      // Approved ROP1-B379 (S18-01): app Show re-anchors the frame clock, so the 1000ms hidden span (700->1700) never enters nowMs.
      assert.equal(ctl.now(), 580);

      // Monotonic guard: backward clock sample during cooling adds 0 elapsed and never increases heat.
      clock = 1650.9;
      ctl.step();
      assert.equal(ctl.now(), 580);
      assert.equal(s.heat[0], 500);

      // Ordinary pause/resume re-anchors with integer ms and charges exact post-resume threshold.
      clock = 1800.7;
      ctl.pause();
      assert.equal(ctl.now(), 680);
      clock = 5000.9;
      ctl.resume();
      clock = 5100.75;
      ctl.press(1);
      clock = 5600.1;
      ctl.step();
      assert.equal(s.heat[1], 500);
      assert.equal(s.stages[1], 0);
    } finally {
      ctl.destroy();
    }
  }

  // 3. Non-native (semantic) Dry adapter stays unchanged.
  {
    let clock = 100.5;
    const s = new MiniGameSession({ id: 1 });
    s.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(s, {
      nativeDryerInput: false, autoStart: false, now: () => clock, scheduler,
    });
    try {
      ctl.step();
      ctl.press(0);
      for (let i = 0; i < 3; i += 1) {
        clock += 200.25;
        ctl.step();
      }
      assert.equal(s.heat[0], 600.75);
    } finally {
      ctl.destroy();
    }
  }
});
