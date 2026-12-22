// Scripted sessions corresponding to pack5_ui_oracle.py's EXTRA_RUNNERS.
// The game supplies UI form data, hit targets, animation frames and assets.
import { createRoP5Session } from '../../src/packs/rop5/core/vm.js';
import { roP5BeginFade } from '../../src/packs/rop5/render/scene.js';
import { openFormProbe } from './rop5_form_probe.mjs';

const PROLOGUE_TEXT = '이것은 강제 줄바꿈 테스트를 위한 긴 한국어 문장입니다. '
  + '\x076강조 텍스트\x0b를 포함하여 두 줄 이상으로 감싸지도록 충분히 길게 작성합니다.\n'
  + '창이 실제로 열리고 타이핑이 끝난 뒤에도 계속 이어지는 문장으로 두 번째 줄까지 확실히 넘어가도록 합니다.';

async function systemMenu(p) {
  await p.open(13, 'systemMenu');
  p.begin();
  return [await p.frame(10, 10), await p.frame(45, 35)];
}

async function quickTime(p) {
  const qte = await p.open(1, 'qte', p.models.idleQte);
  p.begin();
  const frames = [await p.frame(45, 45)];
  for (const mode of ['rush', 'timing', 'slide']) {
    qte.setState({ mode, active: true, ringScale: 1, direction: 0 });
    frames.push(await p.frame(frames.at(-1).tick + 5, 5));
    qte.setState({ mode: 'idle', active: false });
  }
  return frames;
}

async function prologue(p, h) {
  const chunks = h.handle.boot().script.streams;
  const vm = createRoP5Session({ chunks });
  vm.setInGameState(3);
  const hud = await p.open(1, 'hud');
  hud.beginDialogue();
  await p.open(2, 'talk', { text: PROLOGUE_TEXT });
  // FireScript(0) names no block in this release. The native loader ignores
  // that miss. Keep the VM idle without suppressing errors from real blocks.
  if (chunks.has(0)) vm.fireBlock(0);
  p.pump.foreground = true;
  p.begin();
  const frames = [];
  for (let i = 1; i <= 4; i += 1) {
    p.advance(1, false);
    vm.tick(h.clockNow());
    p.pump.present = false;
    p.advance(10);
    p.pump.present = true;
    if (i % 2 === 0) {
      p.tap(480, 320);
      p.advance(5);
    }
    // State 3 retains its black transition until the first scene starts.
    // Small-goal notifications only appear during active scene playback.
    if (vm.vmInGameState().mode === 3) {
      p.surface.setFade(roP5BeginFade({ layer: 1, flag: 2, c1: 0, c2: 0, c3: 0, extra: 0 }));
    }
    frames.push(await p.frame(i * 11, 0));
    p.surface.present();
  }
  return frames;
}

const sessions = Object.freeze({
  ingame_qte_all_modes: quickTime,
  ingame_system_menu_13: systemMenu,
  session_ingame_vm_prologue: prologue,
});
export const SESSION_SCENARIO_NAMES = Object.freeze(Object.keys(sessions));
export async function runSessionProbe(h, name) {
  const p = await openFormProbe(h);
  return sessions[name](p, h);
}
