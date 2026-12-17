/** RoP4 EventMgr, UI half: the default-button choreography every script op starts with, the text-box arrows and the
 *  choice box, on a frame host (src/ui/rop4/framehost.js BaseFrame).
 *
 *  `EventMgr::onFunction @0x8add8` stores the op (`strh r1,[em,#0xc8]` @0x8ade8) and, before dispatching it, runs
 *  `SetDefSkip @0x7f4ec` and `SetTextNextBut(0) @0x7efac` (@0x8adf4 / @0x8ae04).  SetDefSkip is what creates the
 *  TALK UI scene (1 = TALK WINDOW, 2 = TALK_QUARRAL) and lays out its default components:
 *    family A (ops 0x37..0x39, 0x3d..0x4e, 0x6a, 0x6b and, outside scenes 1/2, every other op): scene 1,
 *      hand = comp 6, info = comp 0x1a, skip = comp 0xe;
 *    family B (ops 0x3a..0x3c, 0x68, 0x69): scene 2, hand = comp 7, info = comp 0x15, skip = comp 0x11;
 *    any other op inside scene 1 / 2 keeps the scene and uses that scene's three components;
 *  the scene is (re)created when the frame is not on it already (UI_ChangeUIScene + GameFrame::UI_SetFullScreenPosition
 *  @0x93e7c); then skip / info actions go to 0, the hand gets action 1; the select ops (0x68..0x6b) end with
 *  skip single off + info single on, every other op with the hand single on and the skip single on (info single off)
 *  unless the skip button is already single (then only a pressed action 1 is reset).  Verified frame by frame
 *  against the guest (tests/rop4-parity-select.test.js: the UI component state after every call).
 *
 *  `SetTextNextBut(n) @0x7efac`: the page-end arrows (n = 0 hide both, 1 = comp 3 / 0x13 blinking, 2 = comp 5 / 0x12).
 *
 *  Pure: no DOM.  `frame` is a BaseFrame; `view` = { s2, s4, s6, s8, viewX, viewY, viewW, viewH } (Scene::InitVar).
 */
import { uiSetFullScreenPosition } from './fullscreen.js';
import { createSelectBox, selHasQuestion } from '../core/select.js';
import {
  createTextBox, initTextBox, setTextBox as tbSetTextBox, tickTextBox, keyPressedInTextBox, isTalkState,
  setTextSpeed, setTalkerMotion, pauseText, pauseInit, talkPlacement,
} from '../core/textbox.js';
import { drawSDKString } from '../render/efont.js';
import { EFONT_OUT_COLOR_TYPES } from '../core/efont-metrics.js';
import { createFaceMachine, realCharImgIdx, SLOT } from './facemachine.js';
import { createBattleHost } from './battlehost.js';
import { createQteHost } from './qtehost.js';
import { createRouteHost } from './routehost.js';
import { applyRoP4Patch } from '../core/patches/policy.js';

const ENC_CSTRING = 0x41;
/** DrawTextBackGround jump table @0x84558 (op - 0x3f): the ops that fill the opaque black bar. */
const BAR_OPS = new Set([0x3f, 0x41, 0x42, 0x43, 0x45, 0x49, 0x6a, 0x6b]);
const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const hexOf = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

const SELECT_OPS = (op) => ((op - 0x68) >>> 0) <= 3;

export class EventMgrUi {
  constructor({ frame, view, getString, now, sinks = {}, env = {} }) {
    this.frame = frame;
    this.env = env; // resources: def(id), container(name, sub), costume(k, c), charSet(), hero(), charName(id) -> CP949 bytes
    this.patchPolicy = env.patchPolicy ?? null;
    this.lcd = env.lcd ?? { w: 400, h: 240 };
    this.view = view;
    this.getString = getString;
    this.now = now;
    this.sinks = sinks;
    this.op = -1; // +0xc8
    this.lock = -1; // +0x35c (InitTextBox: -1)
    this.nonKeyFrm = 0; // GameFrame +0x94 (SetNonKeyFrm @0x93de4 stores 8)
    this.select = null;
    this.skipping = false; // +0x7c5
    this.busy = true; // +0xbb: TickEvent @0x8935c's verdict of the last PreRender (the port mounts the frame only while the script runs)
    this.talker = 0xff; // +0x398
    this.lastTalker = 0xff; // +0x32e
    this.f358 = 0;
    this.f368 = 0; // +0x368
    this.f36a = 0; // +0x36a
    this.f36c = 0; // +0x36c
    this.closeImg = null; // +0x74c: the cut-in / close-up picture (GrpMgr::LoadGbm)
    // [P4-C30] true while the VM owns the cut-in of ops 64 / 70 (vm-rop4 op 64 + tickCutin: +0x35c, +0x358, the release, the skip):
    // this frame draws the picture and hands its keys to `sinks.cutinKey` / `sinks.cutinSkip` (startVmCutin .. cutinRelease)
    this.vmCutin = false;
    this.defMotComp = -1; // +0x7be (s16): the pressed default button
    this.menuGate = 0; // +0x7c4: > 0 keeps the info button from opening the character menu
    this.tb = createTextBox(); // the dialogue text machine (textbox4.js)
    initTextBox(this.tb);
    // the alpha-line text of ops 55..57 (SetPrintAlphaLine @0x807c8): n +0x374, current line +0x375, y +0x376, per line: string id
    // +0x384 + 2i, string length +0x378 + 4i, frame counter +0x38a + i, state +0x38d + i (0 idle, 1 fade-in / typing, 2 shown,
    // 3 fade-out, 4 done), hold frames +0x390 and the token0 mode flag +0x391
    this.al = { n: 0, cur: 0, y: 0, ids: [-1, -1, -1], len: [0, 0, 0], cnt: [0, 0, 0], st: [0, 0, 0], hold: 0, flag: 0 };
    this.counter = 0; // +0xc4 (the counted wait of op 65, EventMgr::onFunction @0x8b27c)
    this.icons = []; // SetIconImg @0x8024c: the queued icon entries { child, x, y } (count +0x7b2, at most 3)
    this.efont = { fore: 0xffffff, back: 0x222222 }; // EFont +4 / +8
    this.fm = createFaceMachine(this); // the speaker portraits (facemachine.js)
    // the talker motion cells +0x39c / +0x39e ARE slot A's motion / drawn-motion halfwords (SetTalkerMotion @0x7ddfc, PauseText @0x7f150)
    const slotA = this.fm.A;
    for (const [name, idx] of [['motion', SLOT.mot], ['motionB', SLOT.mot2]]) {
      Object.defineProperty(this.tb, name, { get: () => slotA[idx], set: (v) => { slotA[idx] = (v << 16) >> 16; }, enumerable: true });
    }
    this.textOps = []; // the glyph runs of the last DrawText (MX draw list), for the painter
    this.battle = createBattleHost(this); // the battle lane (src/game/rop4/battle4.js, ops 58 / 59 / 60)
    this.qte = createQteHost(this); // the QTE object (src/game/rop4/qte4.js, op 38)
    this.route = createRouteHost(this); // the route select (op 41, src/ui/rop4/routehost.js)
  }

  /** GameFrame::SetNonKeyFrm @0x93de4 (reached from SetDefSkip / SetDefBack). */
  setNonKeyFrm() { this.nonKeyFrm = 8; }

  /** EventMgr::SetDefSkip @0x7f4ec. */
  setDefSkip() {
    const f = this.frame;
    const op = this.op;
    if (op === 0x16) return;
    const scene = f.UI_GetSceneIndex();
    const fb = (scene === 1 || scene === 2) ? 0 : 1; // r11: the frame is on neither TALK scene
    let target; let H; let I; let K; let change;
    const famA = () => { target = 1; H = 6; I = 0x1a; K = 0xe; change = fb !== 0 || scene !== 1; };
    const famB = () => { target = 2; H = 7; I = 0x15; K = 0x11; change = fb !== 0 || scene !== 2; };
    if (((op - 0x37) >>> 0) <= 2 || ((op - 0x3d) >>> 0) <= 0x11 || op === 0x6a || op === 0x6b) famA();
    else if (((op - 0x3a) >>> 0) <= 2 || ((op - 0x68) >>> 0) <= 1) famB();
    else if (fb) famA();
    else if (scene === 2) { famB(); change = false; } else { famA(); change = false; } // @0x7f814: the scene keeps its own components
    if (change) {
      f.UI_ChangeUIScene(target);
      uiSetFullScreenPosition(f, target, this.view);
    }
    f.UI_SetComponentAction(K, 0, false);
    f.UI_SetComponentAction(I, 0, false);
    f.UI_SetComponentAction(H, 1, false);
    if (SELECT_OPS(op)) { // @0x7f640-0x7f690
      f.UI_GetComponentSingle(H);
      f.UI_SetComponentAction(I, 0, false);
      if (f.UI_GetComponentSingle(H)) f.UI_SetComponentSingle(H, true);
      f.UI_SetComponentSingle(K, false);
      f.UI_SetComponentSingle(I, true);
      this.setNonKeyFrm();
      return;
    }
    f.UI_SetComponentSingle(H, true); // @0x7f6a0
    f.UI_SetComponentAction(H, 1, false);
    if (!f.UI_GetComponentSingle(K)) {
      f.UI_SetComponentSingle(I, false);
      f.UI_SetComponentSingle(K, true);
      f.UI_SetComponentAction(K, 0, false);
    } else if (f.UI_GetComponentAction(K) === 1) {
      f.UI_SetComponentAction(K, 0, false);
    }
  }

  /** EventMgr::SetTextNextBut(n) @0x7efac. */
  setTextNextBut(n) {
    const f = this.frame;
    const op = this.op;
    if (op === 0x4a) return;
    if (this.tb.lock > 0) return; // [+0x35c] counted boxes show no arrow
    if (((op - 0x37) >>> 0) <= 2) return;
    if (SELECT_OPS(op)) return;
    const s1 = f.UI_GetSceneIndex() === 1;
    const showArrow = (comp) => {
      if (f.UI_GetComponentSingle(comp)) return;
      f.UI_SetComponentSingle(comp, true);
      f.UI_SetComponentAction(comp, 1, true);
    };
    if (n === 0) {
      if (s1) { f.UI_SetComponentSingle(3, false); f.UI_SetComponentSingle(5, false); } else { f.UI_SetComponentSingle(0x13, false); f.UI_SetComponentSingle(0x12, false); }
    } else if (n === 1) {
      if (s1) { f.UI_SetComponentSingle(5, false); showArrow(3); } else { f.UI_SetComponentSingle(0x12, false); showArrow(0x13); }
    } else if (s1) { f.UI_SetComponentSingle(3, false); showArrow(5); } else { f.UI_SetComponentSingle(0x13, false); showArrow(0x12); }
  }

  /** The prologue of EventMgr::onFunction @0x8adf4-0x8ae04: the op is stored, then SetDefSkip + SetTextNextBut(0). */
  beginOp(op) {
    this.op = op;
    this.setDefSkip();
    this.setTextNextBut(0);
  }

  /** Operand byte count of GetTextScriptToken @0x88430 (jump table @0x88440, ops 0x37..0x4f; 0 = no token read). */
  static TEXT_TOKEN_WIDTH = Object.freeze([3, 4, 5, 7, 0, 0, 2, 0, 3, 2, 0, 3, 3, 0, 3, 2, 2, 3, 2, 2, 5, 0, 0, 1, 2]);

  /** EventMgr::onFunction @0x8add8 for the text ops (0x37..0x4f): the op is stored, SetDefSkip + SetTextNextBut(0) run
   *  (@0x8adf4 / @0x8ae04), then SetTextScript. `bytes` = the op's operand bytes (Interpreter::Token). */
  onFunction(op, bytes) {
    this.beginOp(op);
    if (op === 0x44) { this.fm.releaseAllFaceData(); return 1; } // case @0x8b3b0: ReleaseAllFaceData, no token read
    if (op === 0x41) { this.counter = (bytes?.[0] ?? 0) & 0xff; return 0; } // case @0x8b27c (op 65): the token byte -> `[+0xc4]` (word), yield
    if (op === 0x19) { this.battle.check([bytes?.[0] ?? 0]); return 0; } // case @0x8b214: LoadEyePlay(s8 token)
    if (op === 0x26) { this.qte.start(Array.from({ length: 6 }, (_, i) => (bytes?.[i] ?? 0) & 0xff)); return 0; } // case @0x8b6e4: StopSkip, QTE::QTE, QTE::init
    if (op === 0x3c) { this.battle.start(Array.from({ length: 5 }, (_, i) => (bytes?.[i] ?? 0) & 0xff)); return 0; } // case @0x8b3c0: BattleStart
    if (op === 0x3b) { this.battle.end(bytes?.[0] ?? 0); return 0; } // case @0x8b028: BattleEnd
    if (op === 0x29) { this.skipping = false; this.route.start(bytes); return 0; } // case @0x8b6bc: StopSkip @0x7e72c, LoadRouteSelect @0x87774
    return this.setTextScript(op, bytes);
  }

  /** The UI half of EventMgr::SetTextScript @0x89ec8: the token bytes land at +0xd6.. (`this.tok`), the TALK page is
   *  (re)created, then the per-op arm (jump table @0x89f3c) and the park gate @0x89fd0. */
  setTextScript(op, bytes) {
    const w = EventMgrUi.TEXT_TOKEN_WIDTH[op - 0x37] ?? 0;
    const tok = this.tok = Array.from({ length: Math.max(w, 5) }, (_, i) => (bytes?.[i] ?? 0) & 0xff);
    const f = this.frame;
    if (op === 0x3a) return this.battle.two(tok) ? 1 : 0; // @0x89ee8: SetTextBox_BattleTwo, before the TALK page is (re)created
    f.UI_ChangeUIScene(1);
    uiSetFullScreenPosition(f, 1, this.view);
    if (op !== 0x4f && op !== 0x4a && this.skipping) return 0; // @0x89f20: the skip flag +0x7c5 bypasses every other arm
    const tb = this.tb;
    switch (op) {
      case 0x3d: // @0x8a2d4 (op 61): centred box
        this.setTextBox(tok[0], 2);
        tb.maxLines = 5;
        tb.lock = tok[1];
        if (tok[1] === 1) { tb.lock = 0; this.f358 = 1; } else this.f358 = 0;
        break;
      case 0x47: // @0x8a2d4 (op 71): the same arm
        this.setTextBox(tok[0], 2);
        tb.maxLines = 5;
        tb.lock = tok[1];
        if (tok[1] === 1) { tb.lock = 0; this.f358 = 1; } else this.f358 = 0;
        break;
      case 0x48: // @0x8a204 (op 72)
        tb.maxLines = 3;
        this.setTextBox(tok[1], tok[0] + 5);
        tb.lock = tok[2];
        if (tok[2] === 1) { tb.lock = 0; this.f358 = 1; } else this.f358 = 0;
        break;
      case 0x49: // @0x8a0f0 (op 73)
        this.talker = tok[0]; // [+0x398]
        this.fm.setPrintPDir(s8(tok[0]));
        this.setTextBox(tok[1], 0);
        this.parkGate(op);
        break;
      case 0x3f: case 0x45: // @0x8a284 (ops 63 / 69): the cut-in / close-up picture, the speaker, then the text
        if (op === 0x45) this.loadCloseImage(tok[0]); else this.loadCutInImage(tok[0]);
        this.talker = tok[1];
        this.fm.setPrintPDir(s8(tok[1]));
        this.setTextBox(tok[2], 0);
        this.parkGate(op);
        break;
      case 0x40: case 0x46: // @0x89fa0 (ops 64 / 70): the picture alone, held `token1` frames (1 = until a key)
        if (op === 0x46) this.loadCloseImage(tok[0]); else this.loadCutInImage(tok[0]);
        tb.lock = tok[1];
        if (tok[1] === 1) { tb.lock = 0; this.f358 = 1; } else this.f358 = 0;
        break;
      case 0x4f: // @0x8a078 (op 79): counted-box parameters, no string
        this.textParams(tok);
        break;
      case 0x37: case 0x38: case 0x39: // @0x8a308 (ops 55..57): SetPrintAlphaLine @0x807c8
        this.setPrintAlphaLine(tok);
        break;
      case 0x4a: // @0x8a010 (op 74): SetTextPopup(token0, token1, 4) @0x80540, then the popup bar components @0x8a024-0x8a074
        this.setTextPopup(tok[0], tok[1]);
        f.UI_SetComponentActivated(0x18, true);
        f.UI_SetComponentAction(0x18, this.popupFlag() === 1 ? 1 : 0, false); // @0x8a040-0x8a05c / @0x8a348: the appear animation only with option byte +0x1c == 1
        f.UI_SetComponentActivated(0x19, true);
        break;
      case 0x4b: { // @0x8a0a4 (op 75): SetIconImg(token0, UM_ByteToInt16(tok, 1), UM_ByteToInt16(tok, 3)) @0x8024c
        if (this.icons.length <= 2) this.icons.push({ child: tok[0], x: s16(tok[1] | (tok[2] << 8)), y: s16(tok[3] | (tok[4] << 8)) }); // `cmp [+0x7b2],#2; bgt` @0x80290
        break;
      }
      case 0x42: // @0x8a244 / @0x8a3b8 (op 66): SetTextBoxWithFace(text = token2, char = GetRealCharImgIdx(token0), raw = token0, expr = token1)
        this.talker = tok[0];
        this.fm.setTextBoxWithFace(tok[2], realCharImgIdx(tok[0]), s8(tok[0]), s8(tok[1]));
        this.parkGate(op);
        break;
      case 0x43: // @0x8a244 / @0x8a254 (op 67): SetTextBoxCenterFace
        this.talker = tok[0];
        this.fm.setTextBoxCenterFace(tok[2], realCharImgIdx(tok[0]), s8(tok[0]), s8(tok[1]));
        this.parkGate(op);
        break;
      case 0x3e: // @0x8a2c4 (op 62): SetChrFaceOut
        this.fm.setChrFaceOut();
        break;
      case 0x4e: { // @0x8a1c8 (op 78): metrics via getGraphics, SetTextBox(token0, 1)
        const h = this.lcd?.h ?? 240;
        this.f360 = h - 0x13;
        this.setTextBox(tok[0], 1);
        tb.maxLines = Math.trunc(this.f360 / 9);
        break;
      }
      default:
        throw new RangeError(`rop4 eventmgr: text op 0x${op.toString(16)} is not ported on the frame host yet`);
    }
    return 0;
  }

  /** SetTextScript op 79 @0x8a078: `[+0x368] = token0 != 0` (a speaker box closes by itself), `[+0x36a] = [+0x36c] = token1` (frames
   *  of the countdown TickMovie @0x87030 runs once the page is fully shown). */
  textParams(tok) {
    this.f368 = (tok[0] & 0xff) !== 0 ? 1 : 0;
    this.f36a = tok[1] & 0xff; this.f36c = tok[1] & 0xff;
  }

  /** The option byte at `_cVar + 0x1c` (cVar options[10], booted 1): the popup bar animates only when it is 1 (@0x8a044, @0x858fc, @0x89a9c). */
  popupFlag() { return this.frame.host.options?.[10] ?? 0; }

  /** EventMgr::SetTextPopup(id, id2, 4) @0x80540: the title string and the subtitle id (+0x32c); no line count, no max-lines cell. */
  setTextPopup(id, id2) {
    const bytes = this.getString(id);
    const tb = this.tb;
    tb.op = this.op;
    if (!bytes) { tb.id = -1; return; }
    tb.bytes = bytes; // [+0x330]
    tb.id = id; tb.mode = 4; tb.id2 = id2; // +0x32a, +0x322, +0x32c
    tb.size = bytes.length; // +0x338
    tb.wrap = this.view.viewW - 0x32; // +0x364 = S.0xe - 0x32
    tb.page = 0; tb.lock = -1; tb.full = 0; tb.start = 0; // +0x344, +0x35c, +0x324, +0x334
    pauseInit(tb); // @0x7e8b0
    this.drainText();
  }

  // ---- the alpha-line text of ops 55..57 ----
  /** EventMgr::InitPrintAlphaLine @0x851b0: the box closes (+0x32a = -1) and every alpha-line cell is zeroed. */
  initPrintAlphaLine() {
    const a = this.al;
    this.tb.id = -1;
    a.n = 0; a.hold = 0;
    a.cnt.fill(0); a.st.fill(0); a.ids.fill(-1); a.len.fill(0);
  }

  /** EventMgr::SetDrawCurAlphaL(i) @0x80784: line i becomes the current one and its string goes into the text box (mode 0xb). */
  setDrawCurAlphaL(i) {
    this.al.cur = i;
    this.setTextBox(this.al.ids[i], 0xb);
  }

  /** EventMgr::SetPrintAlphaEachLine(i, state) @0x8079c. */
  setPrintAlphaEachLine(i, state) {
    const a = this.al;
    if (a.st[i] === state) return;
    a.cnt[i] = 0;
    a.st[i] = state;
    if (state === 1) this.setDrawCurAlphaL(i);
  }

  /** EventMgr::SetPrintAlphaLine @0x807c8 (ops 0x37..0x39: n = op - 0x36 lines; tokens: mode flag, hold frames, one string id per line). */
  setPrintAlphaLine() {
    const a = this.al;
    const tok = this.tok;
    const n = (this.op - 0x36) & 0xff;
    a.flag = tok[0]; a.hold = tok[1]; a.n = n;
    for (let i = 0; i < n; i += 1) {
      a.ids[i] = tok[2 + i];
      const bytes = this.getString(tok[2 + i]);
      a.len[i] = bytes ? bytes.length : 0;
      this.setPrintAlphaEachLine(i, i === 0 ? 1 : 0);
    }
    const v = this.view;
    a.y = (v.viewY + (v.viewH >> 1) - (((11 * n) + 5 * (n - 1)) >> 1)) & 0xffff; // @0x808a0-0x808c0
  }

  /** EventMgr::SetNextAlphaLine @0x85234 (an OK key / a finished fade-in): the current line advances one state, then the next line starts. */
  setNextAlphaLine() {
    const a = this.al;
    let cur = s8(a.cur);
    const st = a.st[cur] ?? 0;
    if (st === 3) { this.initPrintAlphaLine(); cur = s8(a.cur); } // @0x852bc
    else if (st < 3) {
      if (st === 2 && cur > 0 && cur === s8(a.n) - 1
        && applyRoP4Patch(this.patchPolicy, 'ROP4-B19', 'eventmgr.alphaLineFadeAll', { n: s8(a.n), cur })) {
        for (let j = 0; j <= cur; j += 1) this.setPrintAlphaEachLine(j, 3);
      } else {
        this.setPrintAlphaEachLine(cur, s8(st + 1));
      }
      cur = s8(a.cur);
    }
    if (s8(a.n) - 1 > cur) this.setPrintAlphaEachLine(cur + 1, 1); // @0x85280
  }

  /** The TickMovie arm of ops 0x37..0x39 @0x86e88 (after the camera check): TickTextBox, then busy until every line is done (state 4). */
  tickAlphaLine(release, busy) {
    if (this.camera?.isEffOn?.()) this.camera.procCamera?.();
    this.tb.op = this.op;
    tickTextBox(this.tb); this.drainText();
    const a = this.al;
    const n = s8(a.n);
    if (n <= 0) return release();
    let done = true;
    for (let i = 0; i < n; i += 1) if ((a.st[i] & 0xff) !== 4) done = false;
    return done ? release() : busy();
  }

  /** EventMgr::DrawAlphaLine @0x852d4 (PostRender, ops 0x37..0x39): every line up to the current one, 16 px apart, fading per state. */
  drawAlphaLine(g) {
    const a = this.al;
    if (a.ids[0] === -1) return; // @0x852e8
    let n = s8(a.n);
    if (n <= 0 || (a.cur & 0x80) !== 0) return;
    const v = this.view;
    const x = v.viewX + (v.viewW >> 1);
    let y = s16(a.y);
    const wrap = this.tb.wrap;
    const draw = (i, alpha, start, end) => {
      const bytes = this.getString(a.ids[i]);
      if (!bytes) return;
      this.efont.fore = 0xffffff; // EFont::SetColor(0xffffff) @0x853c4
      g.push({
        op: 'text', x, y, w: wrap, id: null, enc: ENC_CSTRING, hex: hexOf(bytes), alpha,
        args: [start, 0, end, 1, this.efont.fore, this.efont.back, 0, 0, 1],
      });
    };
    for (let i = 0; i < n;) {
      const st = a.st[i];
      if (st === 2) { // @0x853d4: shown, full alpha; the last line's hold ends the show (@0x85740)
        draw(i, 0xff, this.tb.start, a.len[i]);
        a.cnt[i] = (a.cnt[i] + 1) & 0xff;
        if (!(s8(a.hold) > s8(a.cnt[i]))) {
          if (i === n - 1) { // @0x85740: every line goes to the fade-out (SetPrintAlphaEachLine(j, 3), loop @0x8575c)
            for (let j = 0; j < n; j += 1) this.setPrintAlphaEachLine(j, 3);
            return;
          }
        }
      } else if (st === 3) { // @0x855b4: fade-out, 30 per frame, ten frames
        draw(i, Math.max(0, s16(0xff - 0x1e * s8(a.cnt[i]))) & 0xff, this.tb.start, a.len[i]);
        a.cnt[i] = (a.cnt[i] + 1) & 0xff;
        if (s8(a.cnt[i]) > 9) { // @0x85670
          if (n > 0) { this.setPrintAlphaEachLine(0, 4); this.initPrintAlphaLine(); }
          return;
        }
      } else if (st === 1) { // @0x854b8: fade-in (flag 1) or typing at alpha 0x78 (flag 0)
        let alpha; let end; let cond;
        if (a.flag === 1) {
          alpha = Math.min(s16(0x1e * s8(a.cnt[i])), 0xff) & 0xff;
          end = s16(a.len[i]);
        } else {
          alpha = 0x78;
          end = s16(this.tb.cur + this.tb.start);
        }
        draw(i, alpha, 0, end);
        if (a.flag === 1) {
          a.cnt[i] = (a.cnt[i] + 1) & 0xff;
          cond = s16(n > 1 ? s8(a.hold) : 10) <= s8(a.cnt[i]); // @0x856c0-0x85708
        } else cond = this.tb.cur + this.tb.start >= a.len[i];
        if (cond) this.setNextAlphaLine();
      }
      // @0x85374: the next line, while it is still below the line count and not past the current one
      n = s8(a.n);
      i += 1;
      if (i >= n || i > s8(a.cur)) return;
      y = (y + 0x10) & 0xffff;
    }
  }

  /** The park gate @0x89fd0 / @0x8a118: UI component 0 activates; speaker ops set the name-box components. */
  parkGate(op) {
    const f = this.frame;
    const rel = op - 0x3f;
    if (rel < 0 || rel > 0xb) return;
    const bit = 1 << rel;
    if (bit & 0x459) {
      f.UI_SetComponentActivated(0, true); // @0x8a118
      if (((op - 0x42) >>> 0) > 1) { // @0x8a13c: only the speaker arms (0x49 / 0x45 / 0x3f with a speaker) go on
        if (op !== 0x49 && op !== 0x45 && op !== 0x3f) return;
        if (this.talker === 0xff) return; // @0x8a150
      }
      // @0x8a15c: the name box of the speaker's side (A.side == 1: component 1 on, 2 off; else 2 on, 1 off)
      const right = (((this.fm.A[SLOT.side] << 16) >> 16) === 1);
      f.UI_SetComponentActivated(right ? 2 : 1, false);
      const c = right ? 1 : 2;
      f.UI_SetComponentActivated(c, true);
      f.UI_SetComponentAction(c, this.lastTalker === this.talker ? 0 : 1, false); // @0x8a19c-0x8a1b8 (+0x32e vs +0x398)
    }
  }

  // ---- the dialogue text box ----
  /** EventMgr::LoadCutInImage @0x81de4 (GrpMgr::LoadGbm(0x257 + id)) / LoadCloseImage @0x81e08 (0x213 + id): FreeCloseImage first. */
  loadCutInImage(id) { this.closeImg = this.env.single(0x257 + id); }
  loadCloseImage(id) { this.closeImg = this.env.single(0x213 + id); }

  /** [P4-C30] The cut-in of op 64 / 70 whose park the VM owns (vm-rop4 op 64 + tickCutin, frame-exact against TickMovie @0x86da4 and
   *  MovieSkip @0x86a78): EventMgr::onFunction raises the TALK page and loads the picture (SetDefSkip / SetTextNextBut(0), SetTextScript
   *  @0x89fa0 -> LoadCutInImage @0x81de4 / LoadCloseImage @0x81e08), then the VM's cells take over; this frame draws them (PreRender
   *  @0x8aa70-@0x8aad8) and hands its keys on. `park` = the VM's `{ flag, left }`. The VM parks only with +0x7c5 down (SetTextScript's
   *  skip check @0x89f20 bypasses the arm otherwise), so the frame's copy of that cell is down too. */
  startVmCutin(op, bytes, park) {
    this.skipping = false;
    const r = this.onFunction(op, bytes);
    this.vmCutin = op === 0x40 || op === 0x46;
    if (this.vmCutin) this.cutinSync(park);
    return r;
  }

  /** [P4-C30] The VM's +0x358 / +0x35c after this frame's TickMovie (vm-rop4 `cutin`), mirrored before the frame draws. */
  cutinSync(park) {
    if (!this.vmCutin || !park) return;
    this.f358 = (park.flag | 0) !== 0 ? 1 : 0;
    this.tb.lock = park.left | 0;
  }

  /** [P4-C30] The VM ended its cut-in: the frame ends its half the same way. 'free': the count ran out, or the let-go key hold counted
   *  past 0 (@0x86db0-@0x86dc0; `lock` = the stored +0x35c: 0, or -1 after a hold) -> FreeCloseImage @0x87268 -> @0x86df0 -> @0x86d30
   *  (RemoveUI(op), op := -1, +0xca := op). 'skip': MovieSkip @0x86a78 -> InitTextBox (FreeCloseImage first) -> @0x86d60-@0x86d70
   *  (RemoveUI(op), op := -1, +0xca kept). RemoveUI is the empty slot for 0x40 / 0x46 (@0x80140 / @0x80158 -> @0x80224).
   *  @returns true when this frame was showing that cut-in. */
  cutinRelease(via, lock = 0) {
    const op = this.op;
    const mine = this.vmCutin && (op === 0x40 || op === 0x46);
    this.vmCutin = false;
    if (!mine) return false;
    if (via === 'skip') {
      this.initTextBoxUi();
      this.removeUI(op);
      this.op = -1;
      return true;
    }
    this.f358 = 0;
    this.tb.lock = lock | 0;
    this.closeImg = null;
    this.removeUI(op);
    this.opPrev = op;
    this.op = -1;
    return true;
  }

  /** EventMgr::DrawCloseUp @0x83b58: the picture of ops 63 / 64 centred on the playfield, the others hang from its middle. */
  drawCloseUp(g) {
    const img = this.closeImg;
    if (!img) return;
    const v = this.view;
    const x = v.viewX + (v.viewW >> 1);
    if (this.op === 0x3f || this.op === 0x40) g.drawImage(img, x, v.viewY + (v.viewH >> 1), 0x12); // @0x83bdc
    else g.drawImage(img, x, v.viewY + (v.viewH >> 1) - ((img.h + 0x29) >> 1), 0xa); // @0x83b84: (height + 41) / 2 above the middle
  }

  /** EventMgr::SetTextBox(id, mode) @0x805e4. */
  setTextBox(id, mode) {
    const bytes = this.getString(id);
    this.tb.op = this.op;
    tbSetTextBox(this.tb, { bytes: bytes ?? null, id, mode, view: this.view });
    this.drainText();
  }

  /** The text machine's UI side effects: EventMgr::SetTextNextBut(n) calls of SetCurLineLength / PauseText. */
  drainText() {
    const ev = this.tb.events.splice(0, this.tb.events.length);
    for (const e of ev) if (e.t === 'nextbut') this.setTextNextBut(e.n);
  }

  /** EventMgr::InitTextBox @0x8579c UI part (`UICore::getSceneIndex == 1 -> UI_SetComponentActivated(0, false)` @0x85854). */
  initTextBoxUi() {
    initTextBox(this.tb);
    this.frame.host.cVar.procCount = 0; // `str r5(=0),[GOT 0xf1dc8 + 0xc]` @0x857d8: ProcFrameCount restarts (as InitBattleTextBox @0x81d80 does)
    this.closeImg = null; // FreeCloseImage @0x81c7c (first call of InitTextBox @0x857a8)
    this.lastTalker = this.talker; // `strb [+0x398],[+0x32e]` @0x85804
    this.talker = 0xff; // `strb -1,[+0x398]` @0x85808
    this.lock = this.tb.lock;
    if (this.frame.UI_GetSceneIndex() === 1) this.frame.UI_SetComponentActivated(0, false);
  }

  /** EventMgr::InitBattleTextBox @0x81d2c, text-machine part: the box is reset like InitTextBox (no last-talker copy) and the
   *  default component 0 goes off; the frame counter `_cVar + 0xc` restarts. */
  initBattleTextBoxUi() {
    initTextBox(this.tb);
    this.closeImg = null; // FreeCloseImage @0x81c7c
    this.talker = 0xff; // `strb -1,[+0x398]`
    this.lock = this.tb.lock;
    this.frame.host.cVar.procCount = 0;
    this.frame.UI_SetComponentActivated(0, false);
  }

  /** EventMgr::KeyPressedInTextBox @0x85874. */
  keyPressedInTextBox() {
    this.tb.op = this.op;
    this.tb.flag1c = this.popupFlag(); // `ldrsb [GOT 0xf1dc8 + 0x1c]` @0x858fc
    const r = keyPressedInTextBox(this.tb, { patchPolicy: this.patchPolicy });
    this.drainText();
    if (r === 'close') this.initTextBoxUi();
    else if (r === 'component18') this.frame.UI_SetComponentAction(0x18, 2, false); // @0x85970 (r3 = [+0x328] = 0 on this path, `bne @0x858e4`): the popup bar's disappear animation (NOT a replay: its sprite end closes the box) (UI_OnSpriteEndFrame @0x89abc)
    else if (r === 'battle') this.battle.initBattleTextBox(); // @0x85964: InitBattleTextBox
    this.lock = this.tb.lock;
    return r;
  }

  /** EventMgr::TickMovie text arm: TickTextBox @0x84a50 while a box is up. */
  tickText() {
    if (!isTalkState(this.tb)) return;
    this.tb.op = this.op;
    tickTextBox(this.tb);
    this.drainText();
  }

  /** EventMgr::RemoveUI(op) @0x8010c (jump table @0x80128, ops 0x3a..0x4e): the UI the op raised goes away. */
  removeUI(op) {
    const f = this.frame;
    switch (op) {
      case 0x3a: f.UI_SetComponentSingle(2, false); break;
      case 0x3d: case 0x3f: case 0x42: case 0x43: case 0x45: case 0x49: // @0x801a0
        f.UI_SetComponentActivated(1, false); f.UI_SetComponentActivated(2, false); f.UI_SetComponentActivated(0, false); break;
      case 0x41: f.UI_SetComponentActivated(0, false); break; // @0x801dc
      case 0x4a: f.UI_SetComponentActivated(0x18, false); f.UI_SetComponentActivated(0x19, false); break; // @0x801f8
      case 0x4e: this.icons.length = 0; break; // FreeIconImg @0x800e4: the icon count +0x7b2 := 0 (the image is not a UI component)
      default: break;
    }
  }

  /** EventMgr::TickMovie @0x86ac8, text arms (jump table @0x86afc): the per-frame wait of a text op.
   *  Returns true while the script stays blocked (busy), false once the op released (RemoveUI(op), op = -1: the
   *  interpreter continues, EventMgr::TickEvent @0x893d8 -> Interpreter::tick). */
  /** EventMgr::MovieSkip @0x86758 (jump table @0x86778), the text arms: a skippable text op closes its box at once
   *  (`InitTextBox` @0x86a78) and answers 1; the others answer 0 and run on normally. The choice ops 0x68..0x6b answer 0
   *  as well (@0x86918..@0x86924 -> @0x8697c), so TickMovie falls through to its select arm, which clears the flag on an
   *  open box or releases a closed one. */
  movieSkip() {
    const op = this.op;
    switch (op) {
      case 0x3d: case 0x3f: case 0x40: case 0x42: case 0x43: case 0x45: case 0x46: case 0x47: case 0x48: case 0x49: case 0x4a: case 0x4e:
        this.initTextBoxUi();
        return true;
      case 0x37: case 0x38: case 0x39: // @0x86a40: InitPrintAlphaLine @0x851b0, release
        this.initPrintAlphaLine();
        return true;
      case 0x41: // @0x869d4: `[+0xc4] := 0`, release
        this.counter = 0;
        return true;
      case 0x3e: // @0x86a84: the slide counter jumps to 4 and the faces are released
        this.fm.A[SLOT.fade] = 4;
        this.fm.releaseAllFaceData();
        return true;
      case 0x68: case 0x69: case 0x6a: case 0x6b: // @0x86918..@0x86924 -> @0x8697c: the box stays, TickMovie's select arm @0x86f68 decides
      case 0x44: case 0x4b: case 0x4c: case 0x4d: case 0x4f: case 0x3b: case 0x26: return false; // @0x8697c
      case 0x29: return this.route.movieSkip(); // @0x86aa0: `+0x1d8 != 0xff`
      case 0x19: return this.battle.eyeActive; // @0x869ec: `ldrb r0,[+0xf7]` (the card keeps drawing, the op releases)
      case 0x3a: // @0x86a4c: DrawText(getGraphics()) once, then the box is closed at once
        this.drawText(this.frame.host.gfx);
        return true;
      case 0x3c: return (this.battle.bt.m.u8(0x320) <= 1); // @0x86a64: the battle intro (state 0 / 1) is skipped, later states stay
      default:
        throw new RangeError(`rop4 eventmgr: MovieSkip arm of op 0x${(op & 0xffff).toString(16)} is not ported on the frame host yet`);
    }
  }

  tickMovie() {
    const op = this.op;
    // @0x86d54-0x86d78: the MovieSkip release RemoveUIs the op and clears +0xc8 only; +0xca (the previous op) is stored by the
    // normal release paths alone (@0x86d3c-0x86d48 / @0x8708c), so SetTextBox_BattleTwo @0x89eb0 still sees the older value
    if (this.skipping && this.movieSkip()) { this.removeUI(op); this.op = -1; return false; }
    const release = () => { this.removeUI(op); this.opPrev = op; this.op = -1; return false; }; // @0x86d30
    const busy = () => { if (this.skipping) this.skipping = false; return true; }; // @0x86e10
    switch (op) {
      case 0x3a: case 0x3d: case 0x47: case 0x48: // arm @0x86f20
        if (this.camera?.isEffOn?.()) this.camera.procCamera?.();
        if (this.f358 === 0) { // @0x86cd4
          if (!isTalkState(this.tb)) return release();
          this.tb.op = op;
          tickTextBox(this.tb); this.drainText();
          const t = this.tb;
          if (t.cur + t.start >= t.size) t.lock -= 1; // `ldrge r3,[+0x35c]; subge #1` @0x86d08-0x86d14
          if (t.lock > 0) return busy();
          this.initTextBoxUi();
          return release();
        }
        if (!isTalkState(this.tb)) return release();
        this.tb.op = op;
        tickTextBox(this.tb); this.drainText();
        return busy();
      case 0x37: case 0x38: case 0x39: // arm @0x86e88: the alpha lines
        return this.tickAlphaLine(release, busy);
      case 0x41: // arm @0x87104: the counted wait, one frame per decrement
        this.counter -= 1;
        return this.counter > 0 ? busy() : release();
      case 0x3f: case 0x42: case 0x43: case 0x45: case 0x49: case 0x4a: case 0x4e: // arm @0x86fc4
        if (!isTalkState(this.tb)) return release();
        this.tb.op = op;
        tickTextBox(this.tb); this.drainText();
        if ((op === 0x49 || op === 0x42 || op === 0x43) && this.f368 !== 0) { // @0x86ffc: a counted speaker box turns its own pages
          const t = this.tb;
          if (t.cur !== t.plen && s8(t.pauseState) !== 1) return busy(); // @0x87008-0x8702c: only once the page is shown (or paused)
          this.f36c = (this.f36c - 1) & 0xffff; // @0x87030
          if (s16(this.f36c) > 0) return busy();
          this.f36c = this.f36a; // reload (`strh [+0x36a],[+0x36c]` @0x87064)
          this.keyPressedInTextBox(); // @0x87068
          if (this.tb.id === -1) return release(); // @0x87074: the last page closed the box
        }
        return busy();
      case 0x40: case 0x46: // arm @0x86da4: the held picture counts its frames down (or waits for a key)
        if (this.vmCutin) return busy(); // [P4-C30] the VM counts +0x35c and ends the park (vm-rop4 tickCutin -> cutinRelease)
        if (this.f358 !== 0) return busy(); // @0x86d88
        this.tb.lock -= 1;
        if (this.tb.lock <= 0) { this.closeImg = null; return release(); } // @0x87268 FreeCloseImage, then the release
        return busy();
      case 0x3e: // arm @0x86dfc: the faces slide out, then every face slot is released
        if (this.fm.A[SLOT.fade] > 3) { // `cmp r2,#3; bgt @0x8723c`
          this.fm.A[SLOT.fade] = 4;
          this.fm.releaseAllFaceData();
          return release();
        }
        return busy();
      case 0x19: // arm @0x870d0: op 25 holds while the compare card lives ([+0xf7] != 0)
        return this.battle.eyeActive ? busy() : release();
      case 0x26: // arm @0x8715c: op 38 holds while the QTE object lives ([+0xba] != 0)
        return this.qte.active ? busy() : release();
      case 0x29: // arm @0x86d7c: the route select holds the script until FreeRouteSelect (+0x1d8 == 0xff)
        return this.route.tickMovie() ? busy() : release();
      case 0x3b: { // arm @0x86fa0: the BattleEnd teardown window (+0x320 = 4 / 5) holds, anything else releases
        const b = this.battle.bt.m.u8(0x320);
        return (((b - 4) >>> 0) <= 1) ? busy() : release();
      }
      case 0x3c: // arm @0x86e2c: op 60 holds while the intro runs (+0x320 <= 1)
        return (this.battle.bt.m.u8(0x320) <= 1) ? busy() : release();
      case 0x68: case 0x69: case 0x6a: case 0x6b: // arm @0x86f68
        if (!this.select?.isOpen()) return release();
        this.skipping = false; // @0x86f8c: strbne 0,[+0x7c5]
        this.tickText();
        return true;
      case 0x44: case 0x4b: case 0x4c: case 0x4d: case 0x4f: // @0x86d30: released at once
        return release();
      default:
        throw new RangeError(`rop4 eventmgr: TickMovie arm of op 0x${(op & 0xffff).toString(16)} is not ported on the frame host yet`);
    }
  }

  /** EventMgr::DrawTextBackGround @0x8450c, called by PreRender (@0x8ab1c, before the UI components) and by the PostRender battle arm
   *  after DrawBattleFace (@0x8a6c4, battlehost `mark('tbg')`): the black bar, then the shared tail (drawBattleBar). */
  drawTextBackGround(g) {
    if (!isTalkState(this.tb)) { // IsTalkState @0x7e6c4 == 0
      if (this.op !== 0x41) return; // @0x84530-@0x84540: no box, no tail; only op 0x41 keeps the bar without a box
      this.fillBar(g); // @0x8460c, falls into the tail
    } else if (this.op === 0x4e) { // jump table entry @0x84594 -> @0x84734
      const v = this.view;
      g.fillRectBlend(v.s2, v.s4, v.s6, v.s8, 3, 0xff4b4a4a); // DrawFillRectBlendingAlphaRGB @0x84778; @0x8477c-@0x84788 rejoin the tail
    } else if (BAR_OPS.has(this.op)) {
      this.fillBar(g); // jump table @0x84558 -> the bar @0x8460c, which falls into the tail @0x84688
    } // [P4-C32] every other op (0x3a of op 58 included: op - 0x3f out of the table, `b @0x84688` @0x84554) goes straight to the tail
    this.drawBattleBar(g);
  }

  /** [P4-C32] DrawTextBackGround's shared tail @0x84688-@0x84730 (Block B): while a battle runs (`ldrb [em,#0x318]` / `beq` return
   *  @0x84688-@0x84690; BattleStart @0x83330 sets it, ReleaseBattle @0x80c90 clears it) and no quarrel select is up (`ldrb [em,#0x31a]`
   *  / `bne` return @0x84694-@0x8469c; SetSelect @0x87540 sets it for ops 0x68 / 0x69, DrawSelect @0x8618c and ReleaseBattle clear it):
   *  the bar again (scene 1: comp 0's Y @0x847ac, else comp 4's @0x846cc; setColor(0xff000000) @0x846e0, fillRect @0x84718) and
   *  UI_DrawSingleComponent(g, 4) (tail call @0x84730 -> @0x49964). The owners are read, not a copy: the battle lane holds +0x318
   *  (battlehost `active` = bt.m +0x318), the select box holds +0x31a (select4 `f31a`); the battle lane's own +0x31a byte is refreshed
   *  only inside its calls (battlehost `pull`), stale at the PreRender call. */
  drawBattleBar(g) {
    if (!this.battle.active) return;
    if (this.select?.f31a) return;
    this.fillBar(g);
    this.frame.UI_DrawSingleComponent(g, 4);
  }

  /** @0x8460c: opaque black bar under the dialogue (scene 1: UI comp 0, else comp 4). */
  fillBar(g) {
    const f = this.frame;
    const { s2, s6, s8 } = this.view;
    const comp = f.UI_GetSceneIndex() === 1 ? 0 : 4;
    const y0 = f.UI_GetComponentPositionY(comp, true);
    g.setColor(0xff000000 | 0);
    g.fillRect(s2, y0 + 0x2a, s6 + s2, (s8 - 0x2a) - y0);
  }

  /** EventMgr::DrawText @0x842a0 -> DrawTextFrame @0x83e40 (talk modes without a face / name box): the text run + arrows. */
  drawText(g) {
    const tb = this.tb;
    if (!isTalkState(tb)) return;
    if (tb.mode === 4) { this.drawPopupText(g); return; } // @0x844c4 / @0x841f0-0x8413c
    const pl = talkPlacement(tb, this.view, 400);
    if (!pl) return;
    if (pl.flag) this.drawNameBoxArm(g); // DrawTextFrame @0x83e68: the speaker's name box (modes 0 / 1 / 9)
    this.efont.fore = 0xffffff; // `EFont::SetColor(0xffffff)` @0x83f08
    const bytes = tb.bytes;
    const end = tb.start + tb.cur;
    const d = drawSDKString(bytes, {
      x: pl.x, y: pl.y, width: pl.w, start: tb.start, end, mode: pl.i4, fcolor: this.efont.fore, bcolor: this.efont.back,
      sb: 0, fp: 0, b3: 1, pauseCount: tb.pauseCount, mx: { mode: 0, fore: this.efont.fore, bold: this.efont.back },
    });
    this.textOps = d.ops;
    g.push({
      op: 'text', x: pl.x, y: pl.y, w: pl.w, id: null, enc: ENC_CSTRING, hex: hexOf(bytes),
      args: [tb.start, 0, end, pl.i4, this.efont.fore, this.efont.back, 0, 0, 1],
    });
    for (const e of d.events) {
      if (e.t === 'speed') setTextSpeed(tb, e.n);
      else if (e.t === 'look') setTalkerMotion(tb, e.n);
      else if (e.t === 'pause') pauseText(tb, 1, e.idx);
    }
    this.drainText();
    this.drawTextNextBut(g);
  }

  /** DrawText mode 4 (the op 74 popup), DrawTextFrame @0x841f0 / @0x8403c: once the bar component 0x18 rests (action 0) the title is
   *  drawn outlined (colour type 2) centred at the bar's x + 0x5a, y = S4 + S8 / 2 - 0x1d, the subtitle (+0x32c, colour type 3) 0x15
   *  lower; then the page-end arrows. */
  drawPopupText(g) {
    const f = this.frame;
    const v = this.view;
    const tb = this.tb;
    const y = (((v.s4 + (v.s8 >> 1) - 0x1d) & 0xffff) << 16) >> 16;
    const x = ((f.UI_GetComponentPositionX(0x18, true) + 0x5a) << 16) >> 16;
    if ((f.UI_GetComponentAction(0x18) & 0xff) === 0) {
      const line = (id, type, yy) => {
        this.setOutColorType(type);
        const bytes = this.getString(id);
        if (!bytes) return;
        g.push({
          op: 'text', x, y: yy, w: this.lcd.w, id: null, enc: ENC_CSTRING, hex: hexOf(bytes),
          args: [0, 0, bytes.length, 1, this.efont.fore, this.efont.back, 1, 0, 0], // DrawOutText3 @0x7d8ec: sb 1, fp 0, b3 0
        });
      };
      line(tb.id, 2, y);
      line(tb.id2, 3, (y + 0x15) & 0xffff);
    }
    this.drawTextNextBut(g);
  }

  /** EFont::SetOutColorType(n) @0x7c068: foreground + outline colour of the next outlined text. */
  setOutColorType(n) {
    const idx = n & 0xff;
    const [f, o] = idx > 6 ? [0x00ffffff, 0] : EFONT_OUT_COLOR_TYPES[idx];
    this.efont.fore = f; this.efont.back = o;
  }

  /** DrawTextFrame name-box arms @0x83e6c-0x84178. */
  drawNameBoxArm(g) {
    const op = this.op;
    const fm = this.fm;
    const rightOf = (slot) => (((slot[SLOT.side] << 16) >> 16) === 1);
    if (((op - 0x42) >>> 0) <= 1) { // @0x841ac: whose box (+0x399) decides which slot's side
      if (fm.owner === 0) this.drawNameBox(g, this.talker, rightOf(fm.A));
      else if (fm.owner === 1) this.drawNameBox(g, this.talker, rightOf(fm.B));
    } else if (op === 0x45 || op === 0x3f || op === 0x49) { // @0x84140
      if (this.talker !== 0xff) this.drawNameBox(g, this.talker, rightOf(fm.A));
    } else if (op === 0x3a) { // @0x83e9c: the BattleTwo speaker (plate side [+0x31d]; 2 = the narrator [+0x31e], right)
      const m = this.battle.bt.m;
      const k = m.u8(0x31d);
      if (k === 2) this.drawNameBox(g, m.u8(0x31e), true); // @0x84274
      else this.drawNameBox(g, k === 0 ? m.u8(0x3b0) : m.u8(0x39a), k === 0); // @0x83eb4: `rsbs ip,(k << 24),#1` -> 1 only for k == 0
    }
  }

  /** EventMgr::DrawNameBox @0x83c10: the speaker's name above the box (hero: colour type 6, others 3). */
  drawNameBox(g, talker, right) {
    const f = this.frame;
    let fx; let rx; let y0;
    if (f.UI_GetSceneIndex() === 1) { // @0x83de8
      fx = f.UI_GetComponentPositionX(1, true); rx = f.UI_GetComponentPositionX(2, true); y0 = f.UI_GetComponentPositionY(0, true);
    } else {
      fx = f.UI_GetComponentPositionX(6, true); rx = f.UI_GetComponentPositionX(5, true); y0 = f.UI_GetComponentPositionY(4, true);
    }
    const x = right ? ((fx << 16) >> 16) + 0x20 : ((rx << 16) >> 16) - 0x20;
    const y = ((y0 & 0xffff) + 0x12) << 16 >> 16;
    this.setOutColorType(talker === (this.env.hero?.() ?? 0) ? 6 : 3); // @0x83cc4: the current hero's name is gold
    let bytes;
    if (talker > 0x63) bytes = this.env.unknownName?.() ?? Uint8Array.from([0x3f, 0x3f, 0x3f]); // the rodata string @0x83dc8
    else if (((talker - 9) >>> 0) <= 7) bytes = this.env.npcName(talker); // SDKUtils::getString(talker + 0x130) @0x83d58
    else bytes = this.env.charName(talker); // the character table @0x83cf0
    g.push({
      op: 'text', x, y, w: this.tb.wrap, id: null, enc: ENC_CSTRING, hex: hexOf(bytes),
      args: [0, 0, bytes.length, 1, this.efont.fore, this.efont.back, 1, 0, 1],
    });
  }

  /** EventMgr::DrawTextNextBut @0x7ee5c. */
  drawTextNextBut(g) {
    const f = this.frame;
    if (f.UI_GetSceneIndex() === 1) { f.UI_DrawSingleComponent(g, 3); f.UI_DrawSingleComponent(g, 5); } else { f.UI_DrawSingleComponent(g, 0x13); f.UI_DrawSingleComponent(g, 0x12); }
  }

  /** EventMgr::DrawDefSingle @0x7eed8 (GameFrame::PostRender state 2, `bl @0x96338`, after EventMgr::PostRender): the default
   *  single-components of the TALK page: scene 2 (quarrel) draws 7 / 0x11 / 0x15, scene 1 draws 6 / 0xe / 0x1a / 0x13 / 0x16. */
  drawDefSingle(g) {
    const f = this.frame;
    const scene = f.UI_GetSceneIndex();
    const list = scene === 2 ? [7, 0x11, 0x15] : scene === 1 ? [6, 0xe, 0x1a, 0x13, 0x16] : [];
    for (const c of list) f.UI_DrawSingleComponent(g, c);
  }

  /** EventMgr::onFunction case 104..107 (jump table @0x8ae14: @0x8afb4..@0x8afc0 -> @0x8b420): `StopSkip @0x7e72c`
   *  (`strb 0,[+0x7c5]` @0x8b424) then SetSelect @0x874e4 (@0x8b434). A skip chain that runs into a choice box arrives
   *  with the flag down. */
  openSelect(op, bytes) {
    this.beginOp(op);
    this.skipping = false; // StopSkip @0x7e72c (bl @0x8b424)
    const sinks = {
      ...this.sinks,
      question: (id) => { this.setTextBox(id, 0); if (this.sinks.question) this.sinks.question(id); },
      questionKey: () => { this.keyPressedInTextBox(); if (this.sinks.questionKey) this.sinks.questionKey(); },
    };
    this.select = createSelectBox({ frame: this.frame, op, bytes, now: this.now, getString: this.getString, view: this.view, sinks, f31a: this.f31a ?? 0 });
    return this.select;
  }

  // ---- frame virtuals (BaseFrame hooks forward here) ----
  /** The skip / info default buttons of the current TALK page (EventMgr::onReleasedComponent @0x864d4-0x86528). */
  defButtons() {
    const scene = this.frame.UI_GetSceneIndex();
    return scene === 1 ? { skip: 0xe, info: 0x1a } : scene === 2 ? { skip: 0x11, info: 0x15 } : { skip: 0, info: 0 };
  }

  /** EventMgr::UI_SetDefMot @0x7ede4: the pressed button goes back to its idle motion. */
  uiSetDefMot() {
    if (this.defMotComp === -1) return;
    this.frame.UI_SetComponentAction(this.defMotComp, 0, false);
    this.defMotComp = -1;
    this.frame.host.touchInitPressed(); // GameImpl::Touch_InitPressed @0x97d18
  }

  /** EventMgr::onPressedComponent @0x7ecd4: skip / info (and in scene 1 the arrows 0x13 / 0x16) show the pressed motion 3. */
  onPressedComponent(i) {
    const f = this.frame;
    const { skip, info } = this.defButtons();
    const scene = f.UI_GetSceneIndex();
    if (scene !== 1 && scene !== 2) return;
    if (i === skip || i === info || (scene === 1 && (i === 0x16 || i === 0x13))) {
      this.defMotComp = i;
      f.UI_SetComponentAction(i, 3, false);
    }
  }

  /** EventMgr::onReleasedComponent @0x86480: the default buttons, then the choice bars. */
  onReleasedComponent(i, j) {
    if (this.defMotComp !== -1) this.uiSetDefMot(); // @0x864b0
    const { skip, info } = this.defButtons();
    if (i === skip) { this.keyReleased(0x40000); this.frame.host.touchInitAll(); return true; } // @0x86698
    if (i === info) { // @0x86528: the info button opens the character menu unless +0x7c4 > 0
      if (((this.menuGate << 24) >> 24) <= 0) { this.sinks.gotoMenu?.(); this.frame.host.touchInitAll(); }
      return true;
    }
    if (this.op === 0x29 && this.route.onReleasedComponent(i)) return true; // @0x86644: the route arrows / OK button
    return this.select ? this.select.onReleasedComponent(i, j) : false;
  }
  uiOnSpriteEndFrame(i, a) { // @0x8992c: the battle arm first (@0x89a28), then the select arm
    if (this.battle.uiOnSpriteEndFrame(i, a)) { this.sinks.battleEnded?.(0x14); return true; }
    if (this.op === 0x4a) { // @0x89a90: the popup bar's animations (option byte +0x1c == 1, component 0x18)
      if (this.popupFlag() === 1 && i === 0x18) {
        if (a === 1) { this.frame.UI_SetComponentAction(i, 0, false); this.frame.UI_SetComponentActivated(0x19, true); } // @0x89b08: the text shows now
        else if (a === 2) this.initTextBoxUi(); // @0x89abc: the disappear animation ended
      }
      return true;
    }
    return this.select ? this.select.uiOnSpriteEndFrame(i, a) : false;
  }
  keyReleased(code) {
    // @0x86260-0x86274: every key is ignored while the skip flag +0x7c5 is up or +0x141 (game-over busy) != 0xff
    if (this.skipping || this.battle.bt.m.u8(0x141) !== 0xff) return true;
    if (this.op === 0x29) { this.route.keyRouteSel(code); return true; } // KeyReleased @0x862b8 -> KeyRouteSel @0x82dd4
    if (this.select?.isOpen()) return this.select.keyReleased(code);
    return this.keyReleasedText(code);
  }

  /** EventMgr::Touch_Proc @0x89124 (GameFrame::Touch_Proc state 2, @0x94d94), for the text ops: a latched release
   *  inside the playfield (Cursor::TouchCheckInsideGameFrame @0x5e284: viewX..viewX+viewW, viewY..viewY+viewH inclusive)
   *  is an OK key (KeyReleased(0x10) @0x891e8); the select ops only clear the latches; then Touch_InitTouchAll. */
  touchProc(host) {
    const op = this.op;
    if (op !== 0x29 && op !== 0x16 && this.qte.active) { this.qte.touchProc(); return; } // @0x891a0: QTE::Touch_Proc (clears the latches)
    if (op !== 0x29 && op !== 0x16 && ((op - 0x68) >>> 0) > 3) {
      const r = host.cVar.release;
      const v = this.view;
      if (v.viewX <= r.x && r.x <= v.viewX + v.viewW && v.viewY <= r.y && r.y <= v.viewY + v.viewH) this.keyReleased(0x10);
    }
    host.touchInitAll();
  }

  /** EventMgr::KeyReleased @0x861f0, text arms: an OK key (GameFrame::IsOkKey @0x93dcc: 0x10 / 0x1000) turns the page
   *  (KeyPressedInTextBox @0x85874), the skip key 0x40000 raises the skip flag +0x7c5 (@0x86334). */
  keyReleasedText(code) {
    const op = this.op;
    if (this.route.active || this.staff) return false;
    // @0x8622c-0x86244: while a speaker box is up and +0x368 (op 79 `token0 != 0`) is set, every key is swallowed
    if (isTalkState(this.tb) && (op === 0x49 || op === 0x42 || op === 0x43) && this.f368) return true;
    if (code === 0x10 || code === 0x1000) {
      if (((op - 0x37) >>> 0) <= 2) { this.setNextAlphaLine(); return true; } // KeyPressedAlphaLine @0x852d0 -> SetNextAlphaLine @0x85234
      if (isTalkState(this.tb)) {
        this.keyPressedInTextBox();
        return true;
      }
      if ((op === 0x46 || op === 0x40) && this.f358) { // @0x86438-@0x86454: no box up, the key hold +0x358 is let go
        if (this.vmCutin) this.sinks.cutinKey?.(); // [P4-C30] the VM owns +0x358 (vm-rop4 cutinKey4)
        else this.f358 = 0;
        return true;
      }
      return true;
    }
    if (code === 0x40000) {
      // @0x86328-0x8632c: a battle text box (+0x319 set) goes through InitBattleTextBox @0x81d2c (@0x8646c) before the flag is raised
      if (this.tb.f319) this.battle.initBattleTextBox();
      // [P4-C30] the VM owns +0x7c5 for its cut-in: the host's skip lane raises it and its MovieSkip @0x86a78 ends the park
      if (this.vmCutin && (op === 0x40 || op === 0x46)) { this.sinks.cutinSkip?.(); return true; }
      this.skipping = true; // @0x86334
      return true;
    }
    return false;
  }
  /** EventMgr::PreRender (text part): TickEvent -> TickMovie -> TickTextBox, then DrawTextBackGround. */
  preRender(g) {
    if (this.op >= 0) { if (this.op === 0x29 && this.route.committed) this.route.commit(); else this.tickMovie(); } // TickEvent @0x893f0: a committed route dispatches first
    // TickEvent's verdict (+0xbb): nonzero while a script runs. The VM owns the script and the port mounts this frame only while it
    // does (a release frame continues into the next op, Interpreter::doScript @0xa0300 answering 1), so the cell stays set here.
    this.busy = true;
    // @0x8a95c-0x8a974: a frame whose TickEvent answered 0, or that still holds the skip flag +0x7c5 after it, draws nothing at all
    if (!this.busy || this.skipping) return;
    if (this.route.active) { // @0x8a9a8 black clear, then @0x8a9d0 -> DrawPreRouteSelect @0x8ab90 instead of the room
      g.fillRectArgb(0, 0, this.lcd.w, this.lcd.h, 0xff000000);
      this.route.drawPre(g);
      return;
    }
    // EventMgr::PreRender @0x8aaec-0x8abec: the faces under the box (op 0x3e always; ops 0x42 / 0x43 while a speaker's box is up)
    const op = this.op;
    if (op === 0x3f || op === 0x40 || op === 0x45 || op === 0x46) { // @0x8aa70-0x8aacc: the room dims behind a picture (alpha 0x96)
      const v = this.view;
      g.fillRectArgb(v.s2, v.s4, v.s6, v.s8, 0x96000000);
    }
    this.drawCloseUp(g); // @0x8aad8
    // [P4-C29] @0x8aadc-@0x8aae4 / @0x8abfc: DrawScreenEffect -> DrawEffSprite @0x837d4, the event sprites OVER the cut-in picture and
    // under the faces / the text bar. The VM owns the slots and the frame step (vm-rop4 drawEffSprite4, its gates included); the page's
    // sink pushes that frame's leaf calls and covers (effect-sprites.js evtSprUnitOps). No sink (the parity replays): nothing is pushed.
    this.sinks.evtSprite?.(g);
    if (op === 0x3e || (isTalkState(this.tb) && this.talker !== 0xff && (op === 0x42 || op === 0x43))) this.fm.drawNormalFace(g);
    this.drawTextBackGround(g);
    this.battle.preRender(g); // @0x8ab20: DrawBattleBack while a quarrel select is up ([+0x31a])
  }
  /** EventMgr::Process @0x8acd8 (GameFrame::Process, before the draw): the QTE poll. A finished prompt is reported to
   *  `sinks.qteVerdict({ win, event })` (FreeQTE @0x8482c has run; CheckAndDoEvent(-1, event) is the VM's). */
  process() {
    const v = this.qte.process();
    if (v !== null) this.sinks.qteVerdict?.(v);
  }
  /** EventMgr::PostRender: the battle arm (@0x8a690), DrawText (question / dialogue), QTE::draw (@0x8a778), then DrawSelect. */
  postRender(g) {
    // @0x8a468-0x8a49c: nothing is drawn (no battle arm, DrawText, QTE, select, eye card) unless +0xbb is set, the skip flag +0x7c5
    // is down and +0x141 (the game-over busy cell, 0xff when none runs) is 0xff
    if (!this.busy || this.skipping || this.battle.bt.m.u8(0x141) !== 0xff) return;
    this.postRenderFrame(g);
  }

  postRenderFrame(g) { if (this.route.active) this.route.drawPost(g); this.battle.postRender(g); if (((this.op - 0x37) >>> 0) <= 2) this.drawAlphaLine(g); else this.drawText(g); this.qte.draw(g); if (this.select) this.select.postRender(g); this.battle.postRenderEye(g); }

  /** True while a choice box is up (EvtPopup::IsSelectPopup @0x7e914). */
  get selecting() { return Boolean(this.select?.isOpen()); }
}

export { selHasQuestion };
