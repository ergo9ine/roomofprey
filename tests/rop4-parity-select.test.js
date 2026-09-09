/** Pack-4 (RoP4) choice box (ops 104-107): the EventMgr select state machine replayed against vectors produced
 *  by running the shipped game under unicorn (tools/rop-audit/rop4-select-cpu.py ->
 *  tests/fixtures/rop4-parity-select/select-vectors.json): real GameImpl::update + SDKCanvas::paint frames of the
 *  first room, EventMgr::SetSelect with a hand-fed operand token on a fresh TALK scene, pointer / key events injected
 *  between frames like the platform layer.  Guest: .analysis/rop4/native/libroomofprey4.arm32.
 *
 *  Findings fixed (each cited to its instructions):
 *   S1 a tap used to COMMIT the answer (resolveRoP4SelectSlot + commitSelect4 + releaseSelect4 in one go) and the
 *      box opened with bar 0 as the cursor.  Natively nothing is highlighted when the box opens (SetSelect
 *      SetCurSel(-1) @0x87618 / @0x8774c), the FIRST tap on a bar only moves the cursor (SoundMgr 0x66a @0x865d0,
 *      Menu::SetCurSel @0x865dc, SetSelectSelMot @0x865f8) and the SECOND tap on the highlighted bar answers
 *      (`cmp r5,r0 -> @0x8670c`: SE 0x656 + KeyReleased(0x10) -> SetSelectOkKey @0x85990).
 *   S2 taps are ignored while the box is opening (EvtPopup state 0, `cmp r7,#1; bne` @0x865a8) and the box is
 *      only a UI scene: the bars are components 15..18 (TALK page) / 15..16 (quarrel page), the hit areas are
 *      their collision rectangles (UICore::Event_GetConditionTouch), not text bands.
 *   S3 the countdown starts PAUSED (STimerPause(1) @0x875d4 / @0x876fc), runs once a bar is highlighted
 *      (DrawSelect @0x85fac -> STimerPause(0) @0x86104) and the shown clock is `MM:SS.cc` from the df2120 strip
 *      (8 DrawImageClip calls @0x85c64..@0x85f00); expired while waiting for a tap (state 1) the highlighted bar is
 *      ANSWERED (`bl SetSelectOkKey @0x85f10` behind `[SEL+0x1c] == 1` @0x85b24); the old comment that the box never
 *      auto-answers mixed up EvtPopup+0x1c with an EventMgr cell.
 *   S4 the answer is written at the tap (SetSelectSwitch @0x85a0c), but the script only resumes when the closing
 *      animation has finished (states 2 -> 3 -> 4, UI_OnSpriteEndFrame @0x89a60-0x89a8c; DrawSelect state 4 ->
 *      CloseEvtPopup @0x8617c clears IsSelectPopup, TickMovie @0x86f68 then releases).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createFrameHost, BaseFrame } from '../src/ui/rop4/framehost.js';
import { selOptionCount, selComponent } from '../src/game/rop4/select4.js';
import { EventMgrUi } from '../src/ui/rop4/eventmgr.js';
import { nodeAssets } from './helpers/rop4-ui-assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-select');
const V = JSON.parse(fs.readFileSync(path.join(FIX, 'select-vectors.json'), 'utf8'));
const word = (a) => BIN.readUInt32LE(a);
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'scenario.json'), 'utf8'));
// the first room's string bank = Interpreter::Strings of the scene the oracle runs in (a new game starts in scene 163)
const STRINGS = new Map(SCEN.scenes.find((sc) => sc.id === 163).strings.entries.map((e) => {
  const b = Uint8Array.from(Buffer.from(e.hex, 'hex'));
  const z = b.indexOf(0); // Interpreter::Strings::getString hands out a C string (strlen = GetTextSize)
  return [e.id, z < 0 ? b : b.subarray(0, z)];
}));

// Scene::InitVar @0xa7a04 view struct of the oracle's room (324x240 map on the 360x240 playfield): S+2/+4/+6/+8 and the view rect
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };

/** A GameFrame stand-in: the UI scene + the EventMgr UI half (default buttons, arrows, choice box), nothing else. */
class SelectFrame extends BaseFrame {
  constructor(host, id) {
    super(host, id);
    this.log = [];
    this.em = new EventMgrUi({
      frame: this, view: VIEW, now: () => host.now(), getString: (id) => STRINGS.get(id),
      sinks: {
        se: (id) => this.log.push(['se', id]),
        switchWrite: (idx, val) => this.log.push(['switch', idx, val]),
        question: (id) => this.log.push(['question', id, 0]),
        questionKey: () => this.log.push(['qkey']),
        closed: () => this.log.push(['close']),
      },
    });
  }

  open(op, bytes) { return this.em.openSelect(op, bytes); }
  onReleasedComponent(i, j) { this.em.onReleasedComponent(i, j); }
  uiOnSpriteEndFrame(i, a) { this.em.uiOnSpriteEndFrame(i, a); }
  keyReleased(code) { if (!this.em.keyReleased(code)) super.keyReleased(code); }
  preRender(g) { this.em.preRender(g); }
  // GameFrame::PostRender state 2 @0x96294: EventMgr::PostRender (@0x96494), then DrawDefSingle (@0x96338)
  postRender(g) { this.em.postRender(g); this.em.drawDefSingle(g); }
}

function makeHost() {
  const assets = nodeAssets();
  const host = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, factories: { 2: (h, id) => new SelectFrame(h, id) } });
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  return host;
}

/** Active / single components of the frame's UI scene: [index, activated, single, action]. */
const compsOf = (frame) => frame.ui.comps.flatMap((c, i) => (c.activated || c.single ? [[i, c.activated ? 1 : 0, c.single ? 1 : 0, c.action & 0xff]] : []));
const cellsOf = (S, frame) => ({
  state: S.state, cur: S.cur, max: S.max, secs16: S.secs16, f16: S.f16, f17: S.f17,
  limit: S.limit >>> 0, acc: S.acc >>> 0, paused: S.paused, variant: S.variant, open: S.isOpen() ? 1 : 0,
  scene: frame.UI_GetSceneIndex(), comps: compsOf(frame),
});
const nativeCells = (c) => ({
  state: c.state, cur: c.cur, max: c.max, secs16: c.secs16, f16: c.f16, f17: c.f17,
  limit: c.limit >>> 0, acc: c.acc >>> 0, paused: c.paused, variant: c.variant, open: c.open, scene: c.scene, comps: c.comps,
});
const plain = (o) => JSON.parse(JSON.stringify(o));

/** Replay one oracle scenario; returns the list of mismatches (first few). */
function replay(sc) {
  const host = makeHost();
  const frame = host.frame;
  const S = frame.open(sc.op, sc.bytes);
  const bad = [];
  const cmp = (tag, got, want) => {
    if (JSON.stringify(got) === JSON.stringify(want) || bad.length >= 3) return;
    let detail = `\n  port   ${JSON.stringify(got).slice(0, 400)}\n  native ${JSON.stringify(want).slice(0, 400)}`;
    if (Array.isArray(got) && Array.isArray(want)) { // draw lists: report the first differing op
      let k = 0;
      while (k < Math.min(got.length, want.length) && JSON.stringify(got[k]) === JSON.stringify(want[k])) k += 1;
      detail = `\n  op ${k} of ${got.length} (native ${want.length}):\n  port   ${JSON.stringify(got[k])}\n  native ${JSON.stringify(want[k])}`;
    }
    bad.push(`${sc.name} ${tag}${detail}`);
  };
  const o = { ...sc.open };
  cmp('open cells', cellsOf(S, frame), nativeCells(o));
  cmp('open log', frame.log.splice(0), o.log);
  for (const fr of sc.frames) {
    for (const pre of fr.pre) {
      const [kind, a, b] = pre.ev;
      if (kind === 'press' || kind === 'release' || kind === 'drag') host.pointer(kind, a, b);
      else if (kind === 'keyr') host.key('release', a);
      else if (kind === 'keyp') host.key('press', a);
      cmp(`f${fr.f} pre ${kind} cells`, cellsOf(S, frame), nativeCells(pre.cells));
      cmp(`f${fr.f} pre ${kind} log`, frame.log.splice(0), pre.log);
    }
    // the black text bar (DrawTextBackGround fill) is validated by tests/rop4-parity-dialogue.test.js; the vectors of this
    // scenario set keep leaf sprites / texts only
    const ops = plain(host.step()).filter((o) => o.op !== 'fill' && o.op !== 'fillA' && o.op !== 'fillBlend');
    cmp(`f${fr.f} cells`, cellsOf(S, frame), nativeCells(fr.cells));
    cmp(`f${fr.f} log`, frame.log.splice(0), fr.log);
    cmp(`f${fr.f} ops`, ops, fr.ops);
    if (bad.length >= 3) break;
    // CloseEvtPopup was the last frame the select owns: the guest GameFrame then leaves the event state (UI scene 0, map HUD), which
    // is not the choice box (TickMovie releases the script @0x86f68)
    if (fr.log.some((l) => l[0] === 'close')) break;
  }
  return bad;
}

test('S1-S4: the choice box replays the guest frame by frame (every scenario)', () => {
  assert.equal(V.frameMs, Math.trunc(1000 / 30), 'the guest choice-box vectors use the native fresh-profile period');
  const names = Object.keys(V.scenes);
  assert.ok(names.length >= 19, `${names.length} scenarios`);
  const bad = [];
  for (const name of names) bad.push(...replay(V.scenes[name]));
  assert.deepEqual(bad.slice(0, 3), [], `${bad.length} mismatches`);
});

test('the native facts the vectors pin (first tap highlights, second answers; countdown; close frame)', () => {
  // two-step tap: cursor -1 at open, tap 1 -> cursor 0 + SE 0x66a, tap 2 -> switch + SE 0x656
  const sc = V.scenes['6b-timed-move-commit'];
  assert.equal(sc.open.cur, -1, 'nothing highlighted when the box opens');
  assert.equal(sc.open.paused, 1, 'the countdown starts paused');
  const logs = sc.frames.flatMap((f) => [...f.pre.flatMap((p) => p.log), ...f.log]);
  assert.deepEqual(logs.filter((l) => l[0] === 'se'), [['se', 0x66a], ['se', 0x656]]);
  assert.deepEqual(logs.filter((l) => l[0] === 'switch'), [['switch', 28, 1]], 'group 7 * 4 + bar 0');
  const closeAt = sc.frames.findIndex((f) => f.log.some((l) => l[0] === 'close'));
  const switchAt = sc.frames.findIndex((f) => f.pre.some((p) => p.log.some((l) => l[0] === 'switch')));
  assert.ok(closeAt - switchAt >= 10, `the box closes ${closeAt - switchAt} frames after the answer (closing animation)`);
  // expiry answers the highlighted bar
  const ex = V.scenes['6b-expiry-after-move'];
  const exLogs = ex.frames.flatMap((f) => f.log);
  assert.ok(exLogs.some((l) => l[0] === 'switch' && l[1] === 29), 'the timer answered bar 1 (7 * 4 + 1)');
  // a paused (never highlighted) countdown never expires
  const pz = V.scenes['6b-paused-never-expires'];
  assert.equal(pz.frames.flatMap((f) => f.log).filter((l) => l[0] === 'switch').length, 0);
  assert.equal(selOptionCount(0x68), 3);
  assert.equal(selOptionCount(0x69), 2);
  assert.equal(selComponent(0x6b, 1), 16);
  assert.equal(selComponent(0x6a, 0), 17);
});

test('guest words behind the select machine (SetSelect, onReleasedComponent, DrawSelect, DrawSTimer)', (t) => {
  if (!BIN) return t.skip('libroomofprey4.arm32 not present');
  const pins = [
    [0x87614, 0xe3e01000, 'SetSelect: mvn r1,#0 (SetCurSel(-1) at open)'],
    [0x87618, 0xeb009037, 'SetSelect: bl Menu::SetCurSel'],
    [0x875d4, 0xebffe37e, 'SetSelect: bl STimerPause(1)'],
    [0x865a4, 0xe3570001, 'onReleasedComponent: cmp r7,#1 (EvtPopup state must be 1)'],
    [0x865b4, 0xe1550840, 'onReleasedComponent: cmp r5,r0,asr#16 (tapped bar == cursor?)'],
    [0x865d0, 0xeb010be7, 'onReleasedComponent: bl SoundMgr::PlaySound (0x66a on a move)'],
    [0x865dc, 0xeb009446, 'onReleasedComponent: bl Menu::SetCurSel'],
    [0x8670c, 0xe3a01e65, 'onReleasedComponent: mov r1,#0x650 (+6 = 0x656 on the answer)'],
    [0x85fac, 0xe5d53740, 'DrawSelect: ldrb [em+0x740] (paused?)'],
    [0x86104, 0xebffe8b2, 'DrawSelect: bl STimerPause(0)'],
    [0x85b24, 0xe3530001, 'DrawSTimer: cmp r3,#1 (EvtPopup state == 1)'],
    [0x85f10, 0xebfffe9e, 'DrawSTimer: bl SetSelectOkKey (expiry answers)'],
    [0x859bc, 0xe582101c, 'SetSelectOkKey: str 2 -> [SEL+0x1c]'],
    [0x89a7c, 0xe2822001, 'UI_OnSpriteEndFrame: add r2,r2,#1 (state + 1)'],
    [0x8617c, 0xebffe240, 'DrawSelect: state 4 -> CloseEvtPopup'],
  ];
  for (const [a, w, why] of pins) assert.equal(word(a) >>> 0, w >>> 0, `${why} @0x${a.toString(16)}`);
});
