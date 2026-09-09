/** P4-C10 on the live page (startRoP4 on the DOM stub): a new game walks the opening one native frame at a time and paints the scene 163
 *  caption plate where the original draws it (B-S08 design).
 *
 *  Unicorn (the shipped opening of a fresh install, no input): op77(0) in f12 draws string 0 at (180, 115) for one frame, op77(1) in f13
 *  draws string 1 (61 bytes) at (180, 107) every frame to f97 while ops 97 / 16(60) / 97 run, op76 in f98 closes it; the first dialogue
 *  (op66) comes later. The page paints one frame per walk step (up to four native frames per step on a slow host), so the counts are
 *  lower bounds; the order and the places are exact.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.ImageData = class {
  constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
};
const { bootHost, settle, waitFor } = await import('./helpers/rop4-host-stub.js');
const { RoP4GameSession } = await import('../src/game/rop4/vm-rop4.js');
const env = await bootHost({});
const { canvas } = env;

function dispatchKey(type, k) {
  const ev = {
    type, key: k, code: k === '#' ? 'Digit3' : k, repeat: false, target: null,
    stopped: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  for (const fn of [...(env.docListeners.get(type) ?? [])]) {
    if (ev.stopped) break;
    fn(ev);
  }
  return ev;
}

test('a new game walks the opening frame by frame and paints the op77 plate as the original: string 0 then string 1, closed by op76, before the first line', async () => {
  const paints = []; // [wait, plate] per painted frame
  const plays = [];
  const sfxExecPlaysBefore = [];
  const StubAudio = globalThis.Audio;
  globalThis.Audio = class extends StubAudio {
    constructor(url) { super(url); this.auditUrl = url; }
    play() { plays.push({ phase: canvas.dataset.rop4Phase, src: this.auditUrl ?? this.src ?? null }); return Promise.resolve(); }
  };
  const origExecute = RoP4GameSession.prototype.execute;
  RoP4GameSession.prototype.execute = function (event, ins) {
    if (ins.opcode === 109 && this.mapId === 163) {
      sfxExecPlaysBefore.push({ operand: ins.operands[0], playsBefore: plays.map((p) => p.src) });
    }
    return origExecute.call(this, event, ins);
  };
  let wrapped = false;
  const wrap = () => {
    const b = env.boot();
    if (!b || wrapped) return;
    wrapped = true;
    const paint = b.paintSceneFrame;
    b.paintSceneFrame = async (args) => {
      const r = await paint(args);
      const p = r?.plate ?? null;
      paints.push([b.session.wait, p === null ? null : `${p.textId}:${p.placement.x},${p.placement.y}:${p.start}..${p.end}`]);
      return r;
    };
  };
  const timer = setInterval(wrap, 1);
  try {
    const entering = env.enterGame({ mode: 'new', slot: 1 });
    await waitFor(() => env.boot()?.session?.plate4?.textId === 1 && env.boot()?.session?.wait === 'delay', 'the opening plate is visible', 20000);
    assert.equal(canvas.dataset.rop4Phase, 'funnel', 'the timed opening is still running in funnel phase');
    const okDown = dispatchKey('keydown', 'Enter');
    await settle(20);
    assert.equal(okDown.defaultPrevented, true);
    assert.equal(canvas.dataset.rop4SoftkeyTap, 'key:Enter:mask0x10:plate:press-ignored');
    assert.equal(env.boot().session.plate4?.textId, 1, 'an OK press leaves the plate up');
    const okUp = dispatchKey('keyup', 'Enter');
    await settle(20);
    assert.equal(okUp.defaultPrevented, true);
    assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:plate:ok-ignored');
    assert.equal(env.boot().session.plate4?.textId, 1, 'an OK release is swallowed by the plate (@0x858dc)');
    assert.equal(env.boot().session.wait, 'delay', 'the op16 delay keeps running');
    await entering;
  } finally {
    clearInterval(timer);
    RoP4GameSession.prototype.execute = origExecute;
    globalThis.Audio = StubAudio;
  }
  assert.equal(canvas.dataset.rop4Phase, 'game');
  assert.equal(canvas.dataset.rop4Scene, '163');
  assert.equal(env.boot().session.wait, 'dialogue', 'the room phase opens at the first line (op66)');
  const seq = [];
  for (const [, plate] of paints) if (seq.length === 0 || seq[seq.length - 1] !== plate) seq.push(plate);
  const want = seq.includes('0:180,115:0..12') ? [null, '0:180,115:0..12', '1:180,107:0..61', null] : [null, '1:180,107:0..61', null];
  assert.deepEqual(seq, want, 'no plate, string 0 (one frame), string 1, then none to the first line');
  const shown = paints.filter(([, plate]) => plate === '1:180,107:0..61');
  assert.ok(shown.length >= 21, `string 1 is painted over its 85 frames (${shown.length} paints)`);
  assert.ok(shown.every(([wait]) => ['yield', 'tone', 'delay'].includes(wait)), 'while ops 77 / 97 / 16 / 97 hold the frame clock');
  const fx = env.boot().session.effects.filter((e) => e.type === 'plate' && e.mapId === 163).map((e) => [e.opcode, e.textId, e.up]);
  assert.deepEqual(fx, [[77, 0, true], [77, 1, true], [76, null, false]]);
  // [A-02] Each of the four scene-163 opening op109 cues (32 -> e75a818a.ogg, 7 -> e758f1ac.ogg, 16 -> e75979cc.ogg, 20 -> e7598ad0.ogg)
  // reaches Audio.play during the timed opening (phase 'funnel') before the next cue executes, never queued until wait=dialogue.
  assert.deepEqual(sfxExecPlaysBefore.map((x) => x.operand), [32, 7, 16, 20]);
  assert.ok(sfxExecPlaysBefore[1].playsBefore.includes('/assets4/audio/e75a818a.ogg'), 'op109(32) played before op109(7) executed');
  assert.ok(sfxExecPlaysBefore[2].playsBefore.includes('/assets4/audio/e758f1ac.ogg'), 'op109(7) played before op109(16) executed');
  assert.ok(sfxExecPlaysBefore[3].playsBefore.includes('/assets4/audio/e75979cc.ogg'), 'op109(16) played before op109(20) executed');
  const openingSfx = plays.filter((p) => p.phase === 'funnel').map((p) => p.src);
  for (const wantSrc of ['/assets4/audio/e75a818a.ogg', '/assets4/audio/e758f1ac.ogg', '/assets4/audio/e75979cc.ogg', '/assets4/audio/e7598ad0.ogg']) {
    assert.ok(openingSfx.includes(wantSrc), `${wantSrc} played during the timed opening before the room phase`);
  }
});

test('the skip key (# / 0x40000) during the timed new-game opening releases the op16 delay and closes the plate (@0x86310 -> MovieSkip)', async () => {
  const shell = globalThis.document.getElementById('rop4-shell');
  await shell._rop4Front.show(0);
  delete canvas.dataset.rop4Phase;
  shell._rop4Boot = null;
  const entering = env.enterGame({ mode: 'new', slot: 1 });
  await waitFor(() => env.boot()?.session?.plate4?.textId === 1 && env.boot()?.session?.wait === 'delay', 'the opening plate is visible again', 20000);
  const s = env.boot().session;
  assert.equal(canvas.dataset.rop4Phase, 'funnel');
  const skipUp = dispatchKey('keyup', '#');
  await settle(40);
  assert.equal(skipUp.defaultPrevented, true, 'the skip release is handled during the timed opening');
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:#:skip:0x40000:skip:released-delay');
  assert.equal(s.plate4, null, 'the skip pulse released op16 and ran op97 + op76, closing the plate');
  await entering;
  assert.equal(canvas.dataset.rop4Phase, 'game');
  assert.equal(env.boot().session.wait, 'dialogue');
});
