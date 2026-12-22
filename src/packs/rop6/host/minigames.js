// @ts-check
/**
 * Pack-6 in-play minigame host: the MG finger (lockpick/jigsaw/scratch/keypad/
 * rollNumber/dialLock/passDecode), the VPF2 device-art lane (form art, shop
 * sprite ops, talent art helpers) and the scratch pointer controller.
 *
 * State lives on the shared host state; the live play/tick refs ride the
 * explicit getters in the deps bag so the host keeps one owner per value.
 */

import { BoundedAssetCache } from '../../../platform/adapters/resource-scope.js';
import { describeRoP6NextCut, parseRoP6SpriteSet } from '../render/sprite.js';
import { rop6UiFormElements, roP6KeypadCellKey } from '../ui/binder.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from '../ui/summary.js';
import { formHitAt } from '../ui/hittest.js';
import { roP6TutorialRow } from '../core/timer.js';
import {
  roP6ElementSkin, planRoP6ElementArt, planRoP6FormArt, createRoP6GroupClock,
  roP6KeypadVisible, roP6DialVisible, roP6RollVisible, roP6ScratchVisible,
  roP6LockpickVisible, roP6PassDecodeVisible, roP6TalentVisible,
  createRoP6DialDigits, stepRoP6DialDigits, planRoP6LockpickWidgets,
  planRoP6KeypadDigits, planRoP6RollWheels, planRoP6PassDecodeWidgets,
  planRoP6PassDecodeKeySprites, planRoP6TalentTimer, planRop6JigsawArt, paintRop6JigsawArt,
  planRop6TalentStopAct, paintRoP6InplayList, roP6ShopIconData,
  ROP6_DIAL_FACE_IMG, ROP6_SCRATCH_BG, ROP6_SCRATCH_SET, ROP6_INPLAY_IMAGE_SETS,
  ROP6_PASSDECODE_TRY_SET, ROP6_PASSDECODE_TRY_GLYPHS,
} from '../render/inplay-art.js';
import { rop6CachedFormArt } from '../render/ui-art-host.js';

const ROP6_VPF2_MG_PREWARM_SETS = Object.freeze({
  lockpick: Object.freeze([22]),
  keypad: Object.freeze([24, 142]),
  rollNumber: Object.freeze([25, 142]),
  dialLock: Object.freeze([26, 142]),
  scratch: Object.freeze([142]),
  jigsaw: Object.freeze([23, 31, 142]),
  passDecode: Object.freeze([794, 142]),
});

// Keep general Talent prewarm to lean interactive UI button timer and STOP sets
// at about 9.25 MiB with rgba bytes counted twice. Oversized fullscreen backs
// cards and heartbeat sets 137..140, 144 and 155 stay out to avoid overflowing
// rop6PortraitImgCache at 52.8 MiB from the 160 MiB budget at 0.33. Live Talent
// art near 35.4 MiB fits the cap with the general prewarm.
// Warm the stop cue sets only when a talk stop line starts. Set 150 has two
// one-pixel tags in image set 169 and set 151 has the STOP effect and arrow
// with 17 images in image set 170. Both add about 3.09 MiB for about 12.34 MiB
// combined at that point and stay out of the general prewarm.
const ROP6_VPF2_TALENT_PREWARM_SETS = Object.freeze([
  141, 142, 143, 145, 146, 147, 148, 149, 152, 245, 246,
]);
const ROP6_VPF2_TALENT_STOP_CUE_SETS = Object.freeze([150, 151]);

/** Form 42 keys answer only in mode 0 while the touch panel stays hidden in every other mode. @param {any} snap */
const rop6PassDecodeKeysInactive = (snap) => !!snap && snap.game === 'passDecode' && snap.mode !== 0;

/**
 * The ONE tracked scratch finger (native cflInputSingleTouchParser+0xc).
 * The model paints from its own raster; this controller only samples the
 * latest accepted press/move once per guest frame (__Update 0x1f9ac6,
 * GetLatestSpecificEvent(7) 0x1f9826) and never dabs on release/cancel.
 * @param {any} deps
 */
export function createRop6ScratchController(deps) {
  /** @type {any} */
  let pointer = null;

  const liveSnapshot = () => {
    const snap = deps.snapshot();
    return snap && snap.game === 'scratch' && !snap.done && !snap.refused ? snap : null;
  };

  return {
    /** Native TDown 0x1f990e: only the first id is tracked; a second down while tracked is ignored (0x27b786). */
    onDown(point, pointerId) {
      if (!deps.guestInputAllowed()) return false;
      const snap = liveSnapshot();
      if (!snap || !deps.getRaster()) return false;
      const mount = deps.mount();
      const area = mount && deps.rectOf(mount, 'm_pnlScratchArea');
      if (!area) return false;
      const tracked = pointer;
      if (tracked && tracked.held) return false;
      // A released finger leaves its latest queued move for the next guest
      // frame (GetLatestSpecificEvent(7) @0x1f9826).
      const queued = tracked && tracked.raster === deps.getRaster() ? tracked.move : null;
      pointer = { id: pointerId, raster: deps.getRaster(), area, mount, down: point, press: point, move: queued, moves: 0, held: true };
      return true;
    },

    /** Native move 0x1f9826 keeps only the owner's latest accepted point. */
    onMove(point, pointerId) {
      if (!deps.guestInputAllowed()) return false;
      const finger = pointer;
      if (!finger || !finger.held || finger.id !== pointerId) return false;
      finger.move = point;
      return true;
    },

    /** T OnDraw calls __Update 0x1f9ac6: sample the queued press/move, then paint the mask. */
    onFrame() {
      const finger = pointer;
      if (!finger) return false;
      const snap = liveSnapshot();
      if (snap && deps.getRaster() === finger.raster) {
        if (finger.press) {
          deps.feed('scratchPress', finger.press.x - finger.area.x, finger.press.y - finger.area.y);
          finger.press = null;
        }
        if (finger.move) {
          deps.feed('scratchMove', finger.move.x - finger.area.x, finger.move.y - finger.area.y);
          finger.move = null;
          finger.moves += 1;
        }
      } else {
        finger.press = null; finger.move = null;
      }
      if (!finger.held) pointer = null;
      deps.paint();
      return true;
    },

    /** Release: the cancel twin needs release-inside; otherwise finish with no release dab. */
    onTapRelease(mount, down, up) {
      const finger = pointer;
      const snap = liveSnapshot();
      if (finger && (!snap || deps.getRaster() !== finger.raster)) {
        finger.held = false;
        return 'minigame:scratch:done';
      }
      const cancel = deps.rectOf(mount, 'm_pnlTouch_CancelBtn');
      const inRect = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
      if (cancel && inRect(down, cancel) && inRect(up, cancel)) {
        deps.soundLinked(9, 'm_pnlTouch_CancelBtn'); // [p6-AUA] O-11: form 10 -> minigame_scratch_close_btn (T @0x246d06)
        deps.feed('cancel'); // T Scratch cancel @0x1f9799 (lose-pending, no gate)
        if (finger) finger.held = false;
        return 'minigame:scratch:cancel';
      }
      const area = deps.rectOf(mount, 'm_pnlScratchArea');
      if (finger) finger.held = false;
      if (!area) return 'minigame:scratch:no-area';
      // Native TUp sets 0x400, never a dab (@0x27b5b4), and never flushes: a
      // queued move is sampled only by the next guest frame's __Update.
      return `minigame:scratch:moves:${finger ? finger.moves : 0}`;
    },

    /** Cancel retires the tracked finger but defers its queued move to the next onFrame(). */
    cancel(pointerId) {
      const finger = pointer;
      if (!finger || !finger.held || finger.id !== pointerId) return false;
      finger.held = false;
      return true;
    },

    isActive() { return pointer !== null; },
    getPointer() { return pointer; },
    clear() { pointer = null; },
  };
}

/**
 * @param {any} c
 */
function installMinigameForms(c) {
  const { assetsHost, memBudget, rop6FetchForm } = c;
    const ROP6_MG_FORM = { lockpick: 8, jigsaw: 9, scratch: 10, keypad: 11, rollNumber: 12, dialLock: 13, passDecode: 42 }; // [p6-MG] T IDE words (u32 0x9f3048=42 passDecode; 0x9f30bc..=13/12/11/10/9/8 dial/roll/key/scratch/jigsaw/pick)
    const ROP6_MG_ROLL_DRAG_PX = 31; // [p6-MG] roll drag quantum: |accum|>0x1f fires one step (T OnKeypress_RollArea @0x1fe074)
    const ROP6_MG_DIAL_RING_LO = 60; // [p6-MG] dial press/move ring band px (T pool 60.0 @0x1fb524; press gate @0x1fb20a, move gate @0x1fb3d0)
    const ROP6_MG_DIAL_RING_HI = 160; // [p6-MG] (T pool 160.0 @0x1fb528; press gate @0x1fb218, move gate @0x1fb3de)
    // [p6-C24] scratch geometry (17.5px subdivision quantum @0x1f9aa4, the two
    // 100x300 FG tiles, the 80% average) lives in render/rop6/scratch.js,
    // owned by the minigame model; this layer only feeds area-local points.
    const ROP6_MG_FORM8_OFF = { x: 640, y: 384 }; // [p6-MG] form-8 anchor shift, blob -> design (bg -392,-15 -> 248,369 probed; lanes 4+ wobble to 639, sub-finger)
    const rop6MgMounts = new BoundedAssetCache({
      maxBytes: Math.floor(memBudget * 0.02),
      maxEntries: 16,
    }); // [p6-MG] formId -> mount (parse+names+adjust, cached)
    const rop6MgMount = (formId) => { // [p6-MG] mount a minigame form (talkextras pattern: fetch-once, names, anchor adjust, adjusted clone)
      if (rop6MgMounts.has(formId)) return rop6MgMounts.get(formId);
      const f = rop6FetchForm(formId - 1);
      if (!f || f.st !== 'ready' || !assetsHost.infoBytes) return null;
      let elements = null;
      try { elements = rop6UiFormElements(f.bytes, assetsHost.infoBytes, f.form); } catch { return null; }
      const byName = new Map();
      for (const el of elements) byName.set(el.name, el);
      let adj = null;
      let formAdj = null;
      let adjRefusal = null;
      try {
        adj = rop6AdjustFormTree(f.form, f.bytes);
        formAdj = rop6CloneFormAdjusted(f.form, adj);
      } catch (err) { adjRefusal = err && err.message ? err.message : String(err); }
      let cached = null;
      try { cached = rop6CachedFormArt(f, assetsHost.infoBytes); } catch { cached = null; }
      const clipOf = (name) => cached?.byName?.get(name)?.clipRect ?? null;
      const mount = { formId, form: f.form, elements, byName, adj, formAdj, adjRefusal, clipOf };
      rop6MgMounts.set(formId, mount);
      return mount;
    };
    const rop6MgRect = (mount, name) => { // [p6-MG] one named cell's ANCHORED runtime rect (authored fallback on adjRefusal)
      const el = mount && mount.byName ? mount.byName.get(name) : null;
      if (!el) return null;
      const a = mount.adj ? mount.adj.get(el.offset) : null;
      return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : { x: el.rect.x, y: el.rect.y, w: el.rect.w, h: el.rect.h };
    };
    const rop6MgForm8Off = () => { // [P6-UI-16] form-8's LIVE anchor delta (blob -> design), read from the mount
      // The ad-hoc 640,384 shift double-applied once rop6AdjustFormTree landed.
      // The mounted m_pnlBackGround is the authored rect moved by the same
      // anchor lane the finger frame uses, so its delta IS the shift.
      const m8 = rop6MgMount(8);
      const bgEl = m8?.byName?.get('m_pnlBackGround');
      const bgM = m8 ? rop6MgRect(m8, 'm_pnlBackGround') : null;
      if (bgEl && bgEl.rect && bgM) return { x: Math.round(bgM.x - bgEl.rect.x), y: Math.round(bgM.y - bgEl.rect.y) };
      return { x: 639, y: 383 };
    };
    const rop6MgHitNamed = (mount, x, y) => { // [p6-MG] engine hit walk on the adjusted clone with AUTHORED id-words (BeenHit skips bit15 @T 0x247d7c-82): form 42's authored-hidden touch twins (m_pnlTouch_CancelBtn/TutorialBtn, 0xc001) are never shown natively (no Show leg in PassDecode OnConstruct/__Init/__ChangeState; input rides the m_sg* twins bound ev2 @T 0x173efe), while every other form's touch panels author 0x4001 and hit as-is
      if (!mount || !mount.form) return null;
      let hit = null;
      try { hit = formHitAt(mount.formAdj || mount.form, Math.trunc(x), Math.trunc(y)); } catch { return null; }
      if (!hit || !('control' in hit) || !hit.control) return null;
      const found = (mount.elements || []).find((el) => el.offset === hit.control.offset);
      if (!found) return null;
      return { name: found.name, rect: rop6MgRect(mount, found.name), offset: found.offset };
    };
  Object.assign(c, { ROP6_MG_FORM, ROP6_MG_ROLL_DRAG_PX, ROP6_MG_DIAL_RING_LO, ROP6_MG_DIAL_RING_HI, ROP6_MG_FORM8_OFF, rop6MgMounts, rop6MgMount, rop6MgRect, rop6MgForm8Off, rop6MgHitNamed });
}

function installMinigameSnapshot(c) {
  const { refusalOf, rop6DsSet, rop6MgForm8Off } = c;
    const rop6MgSnapshot = () => { // [p6-MG] read the live machine through the documented minigameInput callback (this = state; read-only)
      const play = c.play;
      if (!play || typeof play.minigameInput !== 'function') return null;
      let vs = null;
      try { vs = play.verdictState(); } catch { return null; }
      const mg = vs ? vs.minigame : null;
      if (!mg || !mg.game) return null;
      c.state.lastGame = mg.game;
      let snap = null;
      try {
        play.minigameInput(/** @this {any} */ function () {
          const st = this || {};
          const out = { game: mg.game, done: !!st.done, refused: st.refused || mg.refused || null, verdictScp: st.verdictScp ?? null };
          try { if (typeof st.read === 'function') Object.assign(out, st.read()); } catch { /* expected: a read refusal still publishes the shell */ }
          if (Array.isArray(st.wheels)) out.wheels = st.wheels.slice(); // rollNumber has no read()
          if (typeof st.progress === 'number') out.progress = st.progress;
          if (mg.game === 'scratch') c.state.scratchRaster = st.scratchRaster || null; // [p6-C24] paint reads the model's mask through here (never serialized into the snapshot)
          if (typeof st.mode === 'number' && out.mode === undefined) out.mode = st.mode;
          if (out.game === 'lockpick') { // [P6-MG] the model frames boxes in form-8 blob coords; the finger frame is design
            const off8 = rop6MgForm8Off(); // [P6-UI-16] live anchor delta (no static 640,384 double-shift)
            const sh = (r) => (r ? { x: r.x + off8.x, y: r.y + off8.y, w: r.w, h: r.h } : r);
            if (typeof out.pos === 'number') out.pos = out.pos + off8.x;
            if (typeof out.posY === 'number') out.posY = out.posY + off8.y;
            out.pickFat = sh(out.pickFat); out.pickThin = sh(out.pickThin); out.endZone = sh(out.endZone);
            if (Array.isArray(out.pins)) out.pins = out.pins.map((p) => ({ ...p, box: sh(p.box), x: Number.isFinite(p.x) ? p.x + off8.x : undefined, y: Number.isFinite(p.y) ? p.y + off8.y : undefined }));
          }
          snap = out;
        });
      } catch { snap = snap || { game: mg.game, done: !!mg.done, refused: mg.refused || null, verdictScp: null }; }
      return snap;
    };
    const rop6MgFeed = (action, ...args) => { // [p6-MG] feed one verb; a terminal harvest freezes the sticky record (scp + game)
      const play = c.play;
      let r = null;
      try { r = play.minigameInput(action, ...args); } catch (err) { return { error: refusalOf(err) }; }
      const hit = r && Array.isArray(r.resolved) ? r.resolved.find((e) => e && e.kind === 'minigame') : null;
      if (hit && !hit.refusal) {
        c.state.terminal = JSON.stringify({ game: c.state.lastGame, done: true, verdictScp: hit.scp, terminal: true });
        rop6DsSet('rop6MinigameLive', c.state.terminal);
      }
      return r;
    };
  Object.assign(c, { rop6MgSnapshot, rop6MgFeed });
}

function installMinigameKeyTaps(c) {
  const { ROP6_MG_FORM, rop6DsSet, rop6MgFeed, rop6MgHitNamed, rop6UiSound, rop6UiSoundLinked } = c;
    const rop6MgKeyCellId = (name) => { // [p6-MG] touch cell OR skin twin -> digit id 0..11 (O join + T derived stores @0x1fe75e / @0x1fc636)
      const direct = roP6KeypadCellKey(name);
      if (direct) return direct.key;
      let m = /^m_spr(?:KeyPush|MorseKey)_([0-9]|Star|Sharp)$/.exec(name || '');
      if (m) { const t = roP6KeypadCellKey(`m_pnlTouch_Key${m[1]}`); return t ? t.key : null; }
      m = /^m_pnlKeyPushed?_([0-9]|Star|Sharp)$/.exec(name || '');
      if (m) { const t = roP6KeypadCellKey(`m_pnlTouch_Key${m[1]}`); return t ? t.key : null; }
      return null;
    };
    // [p6-MG] the PassDecode tutorial twin: m_sgTutorialBtn__OnAction
    // @T 0x1fc598 -> Tutorial::Run(45, 0, NULL, 1) @T 0x1a56ec. With b=1 the
    // Run lane shows form 36 over SET_08[45] whenever switchId <= 199
    // (cmp #0xc7 @0x1a5728; no done gate on the b=1 path). The port's Run
    // record is the sceneFx op240 shape boot.js writes for VM op240;
    // record the run on host state (dataset + return leg) and drive that
    // lane when the play facade exposes sceneFx. Verdict-inert: the
    // machine is never fed.
    const rop6MgTutorialBtn = (game) => {
      rop6UiSoundLinked(ROP6_MG_FORM[game] - 1, 'm_pnlTouch_TutorialBtn'); // generic SG button sound (minigame_passdecoder_help_btn via the linked twin)
      const row = roP6TutorialRow(c.boot?.tables, 45);
      if (!row || row.switchId < 0 || row.switchId > 199) return `minigame:${game}:tutorial-refused`;
      const play = c.play;
      const gs = play && typeof play.gameSwitch === 'function' ? play.gameSwitch() : null;
      const prev = gs && typeof gs.getSwitchTutorial === 'function' ? gs.getSwitchTutorial(row.switchId) : 0;
      const fx = play && play.sceneFx ? play.sceneFx : null;
      if (fx) {
        fx.op240Tutorial = { source: 'op240', id: row.id, formId: row.formId, switchId: row.switchId, steps: row.steps, state: prev, shown: true, completed: false, step: 0, frame: play.frame ?? 0 };
        fx.op240Paused = true;
      }
      c.state.tutorialRun = { id: 45, switchId: row.switchId, steps: row.steps, formId: row.formId, shown: true };
      if (typeof rop6DsSet === 'function') { try { rop6DsSet('rop6MinigameTutorial', `45:${row.switchId}`); } catch { /* expected: publish never breaks the tap */ } }
      return `minigame:${game}:tutorial`;
    };
    const rop6MgTapKeys = (game, mount, down, up, snap) => { // [p6-MG] keypad/passDecode: release-inside (type 3 @0x248cc4; T TBBs judge on r0==2) on a cell
      const dn = rop6MgHitNamed(mount, down.x, down.y);
      const un = rop6MgHitNamed(mount, up.x, up.y);
      const dnn = dn ? dn.name : null;
      const unn = un ? un.name : null;
      if (!unn || dnn !== unn) return `minigame:${game}:release-outside`;
      if (unn.startsWith('m_pnlTouch_Key') && rop6PassDecodeKeysInactive(snap)) return 'minigame:passDecode:inactive';
      // [p6-AUA] the pad sounds (release-inside, PlayUISoundFx): keypad number / back / enter @T 0x1fef44 / 0x1ff00e / 0x1ff1b8,
      // passDecode OnKeyPress_KeyPad id 0..11 / 12 / 13 @T 0x1fd578 / 0x1fd5b2 / 0x1fd59c; the cancel twin plays its linked
      // sprite group's *_close_btn (forms 11 / 42).
      const mgSnd = (leg) => rop6UiSound(`minigame_${game === 'keypad' ? 'keypad' : 'passdecoder'}_${leg}_btn`);
      if (unn === 'm_pnlTouch_KeyBack') { mgSnd('back'); rop6MgFeed('back'); return `minigame:${game}:back`; }
      if (unn === 'm_pnlTouch_KeyEnter') {
        mgSnd('enter');
        rop6MgFeed('enter'); // the judged-lose retry sound fires in-model via onSfx (boot-tick lane)
        return `minigame:${game}:enter`;
      }
      if (unn === 'm_pnlTouch_CancelBtn' || unn === 'm_sgCancelBtn') { rop6UiSoundLinked(ROP6_MG_FORM[game] - 1, 'm_pnlTouch_CancelBtn'); rop6MgFeed('cancel'); return `minigame:${game}:cancel`; } // T cancels: keypad @0x1ff171 / pass @0x1fcdec (lose-pending, no gate)
      if (unn === 'm_pnlTouch_TutorialBtn' || unn === 'm_sgTutorialBtn') return rop6MgTutorialBtn(game);
      const id = rop6MgKeyCellId(unn);
      if (id === null || id === undefined) return `minigame:${game}:miss`;
      mgSnd('number'); // [p6-AUA]
      rop6MgFeed(game === 'keypad' ? 'digit' : 'keyPress', id); // T routes ids 0..11 to the digit legs (@0x1fef2c keypad; @0x1fd5b4 passDecode)
      return `minigame:${game}:key:${id}`;
    };
  Object.assign(c, { rop6MgKeyCellId, rop6MgTapKeys });
}

function installMinigameWheelTaps(c) {
  const { ROP6_MG_DIAL_RING_HI, ROP6_MG_DIAL_RING_LO, ROP6_MG_ROLL_DRAG_PX, rop6MgFeed, rop6MgForm8Off, rop6MgHitNamed, rop6MgRect, rop6UiSoundLinked } = c;
    const rop6MgTapRoll = (mount, down, up, trail) => { // [p6-MG] rollNumber: the pressed strip captures the gesture (user id = wheel @0x1fdaa8)
      const dn = rop6MgHitNamed(mount, down.x, down.y);
      const un = rop6MgHitNamed(mount, up.x, up.y);
      const dnn = dn ? dn.name : null;
      const unn = un ? un.name : null;
      const isCancel = (nm) => nm === 'm_pnlTouch_CancelBtn' || nm === 'm_sgCancelBtn';
      if (isCancel(unn) && isCancel(dnn)) {
        rop6UiSoundLinked(11, 'm_pnlTouch_CancelBtn'); // [p6-AUA] O-11: form 12 -> minigame_rolllock_close_btn (T @0x246d06)
        rop6MgFeed('cancel'); // T RollNumber cancel @0x1fe389 (lose-pending, no gate)
        return 'minigame:rollNumber:cancel';
      }
      const wheelOf = (nm) => {
        let m = /^m_pnlTouch_RollNumberArea_([0-3])$/.exec(nm || '');
        if (m) return +m[1];
        m = /^m_pnlRollNumberArea_([0-3])$/.exec(nm || '');
        return m ? +m[1] : -1;
      };
      let wi = wheelOf(dnn);
      if (wi < 0) wi = wheelOf(unn);
      if (wi < 0) return 'minigame:rollNumber:miss';
      const span = trail.length > 1 ? trail[trail.length - 1].y - trail[0].y : 0;
      if (Math.abs(span) >= ROP6_MG_ROLL_DRAG_PX) { // drag: up=+1 (dir 2 @0x1fe330), down=-1 (dir 3 @0x1fe2fa), one step per 31px (@0x1fe074)
        const dir = span < 0 ? 1 : -1;
        const steps = Math.trunc(Math.abs(span) / ROP6_MG_ROLL_DRAG_PX);
        const termBefore = c.state.terminal;
        for (let s = 0; s < steps; s += 1) {
          rop6MgFeed('roll', wi, dir); // rolling sound fires in-model via onSfx
          if (c.state.terminal !== termBefore) break;
        }
        return `minigame:rollNumber:w${wi}:${dir > 0 ? '+' : ''}${dir * steps}`;
      }
      const area = rop6MgRect(mount, `m_pnlRollNumberArea_${wi}`); // draw-area centre = the half split (A1, record MG1 §3)
      const cy = area ? area.y + area.h / 2 : 383;
      const dir = up.y < cy ? 1 : -1;
      rop6MgFeed('roll', wi, dir); // rolling sound fires in-model via onSfx
      return `minigame:rollNumber:w${wi}:tap${dir > 0 ? '+' : ''}${dir}`;
    };
    const rop6MgTapDial = (mount, down, up, trail) => { // [p6-MG] dialLock: press on the ring arms, moves rotate, lift commits (T +0x5c/+0x64/+0x60 @0x1fb176/@0x1fb264/@0x1fb14c)
      const dn = rop6MgHitNamed(mount, down.x, down.y);
      const un = rop6MgHitNamed(mount, up.x, up.y);
      const dnn = dn ? dn.name : null;
      const unn = un ? un.name : null;
      if ((unn === 'm_pnlTouch_CancelBtn' || unn === 'm_sgCancelBtn') && (dnn === 'm_pnlTouch_CancelBtn' || dnn === 'm_sgCancelBtn')) {
        rop6UiSoundLinked(12, 'm_pnlTouch_CancelBtn'); // [p6-AUA] O-11: form 13 -> minigame_diallock_close_btn (T @0x246d06)
        rop6MgFeed('cancel'); // T DialLock cancel @0x1fb5d1 (lose-pending, no gate)
        return 'minigame:dialLock:cancel';
      }
      const dc = rop6MgRect(mount, 'm_pnlDialArea');
      if (!dc) return 'minigame:dialLock:no-dial';
      const cx = dc.x + dc.w / 2;
      const cy = dc.y + dc.h / 2;
      const dist = (p) => Math.hypot(p.x - cx, p.y - cy);
      if (dist(down) < ROP6_MG_DIAL_RING_LO || dist(down) > ROP6_MG_DIAL_RING_HI) return 'minigame:dialLock:press-outside-ring';
      rop6MgFeed('press'); // +0x1d9 arm @0x1fb3ae (model: pressed latch; intro-gated)
      const phi = (p) => Math.atan2(-(p.y - cy), p.x - cx); // clockwise-negative (crossZ>0 negates @0x1fb482-8a; cross @0x1faa08)
      let total = 0; // [p6-MG] batch the gesture's rotation into ONE rotate() (the model discards sub-detent per-call deltas; the device accumulates them in [+0x160] @0x1fb55a — handoff AW)
      for (let i = 1; i < trail.length; i += 1) {
        const p0 = trail[i - 1];
        const p1 = trail[i];
        if (dist(p1) < ROP6_MG_DIAL_RING_LO || dist(p1) > ROP6_MG_DIAL_RING_HI) {
          if (total !== 0) rop6MgFeed('rotate', (total * 180) / Math.PI); // rotation already swept still sheds (only the commit is skipped); shed sound fires in-model via onSfx
          return 'minigame:dialLock:move-outside-ring'; // move-outside unarms (@0x1fb35c); no commit
        }
        total += Math.atan2(Math.sin(phi(p1) - phi(p0)), Math.cos(phi(p1) - phi(p0)));
      }
      if (total !== 0) rop6MgFeed('rotate', (total * 180) / Math.PI); // 7.2-degree detents shed in the model (@0x1fb4a6); shed sound fires in-model via onSfx
      rop6MgFeed('enter'); // lift commits the wheel (ProcChange(b=1) @0x1fb158; last wheel memcmp-compares @0x1a6bf4)
      return `minigame:dialLock:commit:${trail.length - 1}`;
    };
    const rop6MgTapPick = (down, up, trail) => { // [p6-MG] lockpick: raw stream (form 8 binds no touch cells; T press/move/release @0x1f6c96/@0x1f6cc2/@0x1f6caa)
      const off8 = rop6MgForm8Off(); // [P6-UI-16] live anchor delta
      rop6MgFeed('press', Math.trunc(down.x) - off8.x, Math.trunc(down.y) - off8.y); // design -> blob frame; fat-box grab sound fires in-model via onSfx (T leg @0x1f6e1c)
      for (let i = 1; i < trail.length; i += 1) rop6MgFeed('dragTo', Math.trunc(trail[i].x) - off8.x); // rightward ratchet (model; T @0x1f6cde-6fa)
      rop6MgFeed('lift'); // unlatch (T strb 0,[+0x230] @0x1f6cac)
      return 'minigame:lockpick:stroke'; // [P6-UI-R3] form 8 has 0 cancel controls natively: never a cancel leg
    };
    // The scratch pointer controller owns the ONE tracked finger (native
    // cflInputSingleTouchParser+0xc); these delegates keep the host call shape.
  Object.assign(c, { rop6MgTapRoll, rop6MgTapDial, rop6MgTapPick });
}

function installMinigameTapAt(c) {
  const { ROP6_MG_FORM, refusalOf, rop6MgFeed, rop6MgMount, rop6MgRect, rop6MgSnapshot, rop6MgTapDial, rop6MgTapKeys, rop6MgTapPick, rop6MgTapRoll, rop6PpTakeTrail, rop6ToDesign, rop6UiSoundLinked } = c;
    const rop6MgScratchDown = (point, id) => c.scratchCtrl.onDown(point, id); // native press @0x1f990e
    const rop6MgScratchMove = (point, id) => c.scratchCtrl.onMove(point, id); // native move @0x1f9826
    const rop6MgScratchFrame = () => c.scratchCtrl.onFrame(); // T OnDraw calls __Update @0x1f9ac6
    const rop6MgTapScratch = (mount, down, up) => c.scratchCtrl.onTapRelease(mount, down, up);
    const rop6MgTapJigsaw = (mount, down, up, trail) => { // [P6-UI-03] form 9: release-inside the cancel twin cancels; else the drag stream
      const cancel = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
      const inRect = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
      if (cancel && inRect(down, cancel) && inRect(up, cancel)) {
        rop6UiSoundLinked(ROP6_MG_FORM.jigsaw - 1, 'm_pnlTouch_CancelBtn'); // [p6-AUA] O-11: form 9 -> minigame_jigsaw_close_btn
        rop6MgFeed('cancel'); // T MiniGame_Jigsaw cancel (lose-pending, no gate)
        return 'minigame:jigsaw:cancel';
      }
      rop6MgFeed('press', down.x, down.y); // piece-grab sound fires in-model via onSfx (MiniGame_Jigsaw OnKeypress press leg)
      for (let i = 1; i < trail.length; i += 1) rop6MgFeed('dragTo', trail[i].x, trail[i].y); // intermediate samples keep the piece under the finger
      rop6MgFeed('dragTo', up.x, up.y); // the release point is the last drag sample
      rop6MgFeed('lift'); // snap sound fires in-model via onSfx (the 14px both-axis snap)
      return 'minigame:jigsaw:move';
    };
    const rop6MgTapAt = (ux, uy) => { // [p6-MG] route one release (+ its trail) to the live minigame; returns the tap leg for rop6Fire
      const snap = rop6MgSnapshot();
      if (!snap || !snap.game) return 'minigame:no-machine';
      if (snap.done) return `minigame:${snap.game}:done`;
      if (snap.refused) return `minigame:${snap.game}:refused`;
      const raw = rop6PpTakeTrail() || [];
      const trail = raw.map(rop6ToDesign); // CSS -> design (PP H8: taps ride design)
      const down = trail.length ? trail[0] : { x: ux, y: uy };
      const up = { x: ux, y: uy };
      const game = snap.game;
      try {
        if (game === 'keypad' || game === 'passDecode') {
          const mount = rop6MgMount(ROP6_MG_FORM[game]);
          if (!mount) return `minigame:${game}:forms-pending`;
          return rop6MgTapKeys(game, mount, down, up, snap);
        }
        if (game === 'rollNumber') {
          const mount = rop6MgMount(ROP6_MG_FORM.rollNumber);
          if (!mount) return 'minigame:rollNumber:forms-pending';
          return rop6MgTapRoll(mount, down, up, trail);
        }
        if (game === 'dialLock') {
          const mount = rop6MgMount(ROP6_MG_FORM.dialLock);
          if (!mount) return 'minigame:dialLock:forms-pending';
          return rop6MgTapDial(mount, down, up, trail);
        }
        if (game === 'lockpick') return rop6MgTapPick(down, up, trail);
        if (game === 'scratch') {
          const mount = rop6MgMount(ROP6_MG_FORM.scratch);
          if (!mount) return 'minigame:scratch:forms-pending';
          return rop6MgTapScratch(mount, down, up);
        }
        if (game === 'jigsaw') {
          const mount = rop6MgMount(ROP6_MG_FORM.jigsaw);
          if (!mount) return 'minigame:jigsaw:forms-pending';
          return rop6MgTapJigsaw(mount, down, up, trail);
        }
        return `minigame:${game}:no-path`;
      } catch (err) { return `minigame:${game}:refused:${refusalOf(err)}`; }
    };
  Object.assign(c, { rop6MgScratchDown, rop6MgScratchMove, rop6MgScratchFrame, rop6MgTapScratch, rop6MgTapJigsaw, rop6MgTapAt });
}

/** [p6-MG] Live drag helpers shared by the down/move/up installers. @param {any} c */
function installMinigameLiveHelpers(c) {
  const { rop6MgHitNamed, rop6MgRect, rop6MgSnapshot } = c;
    const liveSnap = () => {
      const snap = rop6MgSnapshot();
      if (!snap || !snap.game || snap.done || snap.refused) return null;
      return snap;
    };
    const liveMatches = (ld, pointerId) => {
      if (!ld) return false;
      if (pointerId === undefined || pointerId === null) return true;
      if (ld.pointerId === undefined || ld.pointerId === null) return true;
      return ld.pointerId === pointerId;
    };
    const liveInRect = (p, r) => !!r && p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
    const liveIsCancel = (name) => name === 'm_pnlTouch_CancelBtn' || name === 'm_sgCancelBtn';
    const liveCancelAt = (mount, dp) => {
      const hit = rop6MgHitNamed(mount, dp.x, dp.y);
      if (hit && liveIsCancel(hit.name)) return hit.name;
      if (liveInRect(dp, rop6MgRect(mount, 'm_pnlTouch_CancelBtn'))) return 'm_pnlTouch_CancelBtn';
      if (liveInRect(dp, rop6MgRect(mount, 'm_sgCancelBtn'))) return 'm_sgCancelBtn';
      return null;
    };
    const liveRollWheelOf = (name) => {
      let m = /^m_pnlTouch_RollNumberArea_([0-3])$/.exec(name || '');
      if (m) return +m[1];
      m = /^m_pnlRollNumberArea_([0-3])$/.exec(name || '');
      return m ? +m[1] : -1;
    };
  Object.assign(c, { liveSnap, liveMatches, liveInRect, liveIsCancel, liveCancelAt, liveRollWheelOf });
}

/** [p6-MG] Live drag press: feed the initial press as the finger lands. @param {any} c */
function installMinigameLiveDown(c) {
  const { ROP6_MG_DIAL_RING_HI, ROP6_MG_DIAL_RING_LO, ROP6_MG_FORM, liveCancelAt, liveRollWheelOf, liveSnap, rop6MgFeed, rop6MgForm8Off, rop6MgHitNamed, rop6MgMount, rop6MgRect } = c;
    const liveDownKeys = (game, dp, pointerId, snap) => {
      const mount = rop6MgMount(ROP6_MG_FORM[game]);
      if (!mount || game !== 'passDecode') return false;
      const hit = rop6MgHitNamed(mount, dp.x, dp.y);
      const nm = hit ? hit.name : null;
      if (!nm || !nm.startsWith('m_pnlTouch_Key')) return false;
      if (rop6PassDecodeKeysInactive(snap)) {
        c.liveDrag = { game, pointerId, passKeyOnly: true, passKeyInactive: true };
        return false;
      }
      c.pressedPassKey = nm.slice(14);
      c.liveDrag = { game, pointerId, passKeyOnly: true };
      return false;
    };
    const liveDownLockpick = (dp, pointerId) => {
      const off8 = rop6MgForm8Off();
      rop6MgFeed('press', Math.trunc(dp.x) - off8.x, Math.trunc(dp.y) - off8.y); // grab sound fires in-model via onSfx
      c.liveDrag = { game: 'lockpick', pointerId, off8 };
      return true;
    };
    const liveDownJigsaw = (dp, pointerId) => {
      const mount = rop6MgMount(ROP6_MG_FORM.jigsaw);
      if (!mount) return false;
      if (liveCancelAt(mount, dp)) {
        c.liveDrag = { game: 'jigsaw', pointerId, mount, cancelDown: true };
        return true;
      }
      rop6MgFeed('press', dp.x, dp.y); // piece-grab sound fires in-model via onSfx
      c.liveDrag = { game: 'jigsaw', pointerId, mount, cancelDown: false };
      return true;
    };
    const liveDownDial = (dp, pointerId) => {
      const mount = rop6MgMount(ROP6_MG_FORM.dialLock);
      if (!mount) return false;
      if (liveCancelAt(mount, dp)) {
        c.liveDrag = { game: 'dialLock', pointerId, mount, cancelDown: true };
        return true;
      }
      const dc = rop6MgRect(mount, 'm_pnlDialArea');
      if (!dc) return false;
      const cx = dc.x + dc.w / 2;
      const cy = dc.y + dc.h / 2;
      const dist = Math.hypot(dp.x - cx, dp.y - cy);
      if (dist < ROP6_MG_DIAL_RING_LO || dist > ROP6_MG_DIAL_RING_HI) return false;
      rop6MgFeed('press');
      const phi0 = Math.atan2(-(dp.y - cy), dp.x - cx);
      c.liveDrag = { game: 'dialLock', pointerId, mount, cx, cy, lastPhi: phi0, carryDeg: 0, outside: false, steps: 0 };
      return true;
    };
    const liveDownRoll = (dp, pointerId) => {
      const mount = rop6MgMount(ROP6_MG_FORM.rollNumber);
      if (!mount) return false;
      if (liveCancelAt(mount, dp)) {
        c.liveDrag = { game: 'rollNumber', pointerId, mount, cancelDown: true };
        return true;
      }
      const hit = rop6MgHitNamed(mount, dp.x, dp.y);
      const wheelIdx = liveRollWheelOf(hit ? hit.name : null);
      if (wheelIdx < 0) return false;
      c.liveDrag = { game: 'rollNumber', pointerId, mount, wheelIdx, accumY: 0, steps: 0, lastY: dp.y, cancelDown: false };
      return true;
    };
    const rop6MgLiveDown = (dp, pointerId) => {
      const snap = liveSnap();
      if (!snap || snap.game === 'scratch') return false;
      if (snap.game === 'lockpick') return liveDownLockpick(dp, pointerId);
      if (snap.game === 'jigsaw') return liveDownJigsaw(dp, pointerId);
      if (snap.game === 'dialLock') return liveDownDial(dp, pointerId);
      if (snap.game === 'rollNumber') return liveDownRoll(dp, pointerId);
      if (snap.game === 'passDecode' || snap.game === 'keypad') return liveDownKeys(snap.game, dp, pointerId, snap);
      return false;
    };
  Object.assign(c, { rop6MgLiveDown });
}

/** [p6-MG] Live drag move: stream drags to the model as the finger moves. @param {any} c */
function installMinigameLiveMove(c) {
  const { ROP6_MG_DIAL_RING_HI, ROP6_MG_DIAL_RING_LO, ROP6_MG_FORM, ROP6_MG_ROLL_DRAG_PX, liveMatches, liveSnap, rop6MgFeed, rop6MgForm8Off, rop6MgHitNamed, rop6MgMount } = c;
    const liveMovePassKey = (ld, dp) => {
      if (ld.passKeyInactive) return true;
      const mount = rop6MgMount(ROP6_MG_FORM.passDecode);
      const hit = mount ? rop6MgHitNamed(mount, dp.x, dp.y) : null;
      const nm = hit ? hit.name : null;
      if (nm && nm.startsWith('m_pnlTouch_Key') && rop6PassDecodeKeysInactive(liveSnap())) {
        c.pressedPassKey = null;
        return true;
      }
      c.pressedPassKey = nm && nm.startsWith('m_pnlTouch_Key') ? nm.slice(14) : null;
      return true;
    };
    const liveMoveLockpick = (ld, dp) => {
      if (!ld.off8) ld.off8 = rop6MgForm8Off();
      rop6MgFeed('dragTo', Math.trunc(dp.x) - ld.off8.x);
      return true;
    };
    const liveMoveJigsaw = (ld, dp) => {
      if (ld.cancelDown) return true;
      rop6MgFeed('dragTo', dp.x, dp.y);
      return true;
    };
    const liveDialShed = (ld) => {
      if (Math.abs(ld.carryDeg) < 7.2) return;
      const k = Math.trunc(ld.carryDeg / 7.2);
      const shed = k * 7.2;
      ld.carryDeg -= shed;
      ld.steps += Math.abs(k);
      rop6MgFeed('rotate', shed); // shed sound fires in-model via onSfx
    };
    const liveMoveDial = (ld, dp) => {
      if (ld.cancelDown || ld.outside) return true;
      const dist = Math.hypot(dp.x - ld.cx, dp.y - ld.cy);
      if (dist < ROP6_MG_DIAL_RING_LO || dist > ROP6_MG_DIAL_RING_HI) {
        ld.outside = true;
        return true;
      }
      const phi = Math.atan2(-(dp.y - ld.cy), dp.x - ld.cx);
      const dPhi = Math.atan2(Math.sin(phi - ld.lastPhi), Math.cos(phi - ld.lastPhi));
      ld.lastPhi = phi;
      ld.carryDeg += (dPhi * 180) / Math.PI;
      liveDialShed(ld);
      return true;
    };
    const liveMoveRoll = (ld, dp) => {
      if (ld.cancelDown) return true;
      ld.accumY += dp.y - ld.lastY;
      ld.lastY = dp.y;
      while (Math.abs(ld.accumY) >= ROP6_MG_ROLL_DRAG_PX) {
        const dir = ld.accumY < 0 ? 1 : -1;
        ld.accumY += dir * ROP6_MG_ROLL_DRAG_PX;
        ld.steps += 1;
        const tb = c.state.terminal;
        rop6MgFeed('roll', ld.wheelIdx, dir); // rolling sound fires in-model via onSfx
        if (c.state.terminal !== tb) break;
      }
      return true;
    };
    const rop6MgLiveMove = (dp, pointerId) => {
      const ld = c.liveDrag;
      if (!liveMatches(ld, pointerId)) return false;
      if (ld.passKeyOnly) return liveMovePassKey(ld, dp);
      if (ld.game === 'lockpick') return liveMoveLockpick(ld, dp);
      if (ld.game === 'jigsaw') return liveMoveJigsaw(ld, dp);
      if (ld.game === 'dialLock') return liveMoveDial(ld, dp);
      if (ld.game === 'rollNumber') return liveMoveRoll(ld, dp);
      return false;
    };
  Object.assign(c, { liveDialShed, rop6MgLiveMove });
}

/** [p6-MG] Live drag release: commit on lift (passDecode falls through to the tap path). @param {any} c */
function installMinigameLiveUp(c) {
  const { ROP6_MG_FORM, liveCancelAt, liveDialShed, liveMatches, liveSnap, rop6MgFeed, rop6MgRect, rop6UiSoundLinked } = c;
    const liveUpPassKey = (ld) => {
      c.pressedPassKey = null;
      if (ld.passKeyInactive) return 'minigame:passDecode:inactive';
      if (rop6PassDecodeKeysInactive(liveSnap())) return 'minigame:passDecode:inactive';
      return null;
    };
    const liveUpLockpick = () => {
      rop6MgFeed('lift');
      return 'minigame:lockpick:stroke';
    };
    const liveUpJigsawCancel = (ld, dp) => {
      if (!liveCancelAt(ld.mount, dp)) return 'minigame:jigsaw:cancel-miss';
      rop6UiSoundLinked(ROP6_MG_FORM.jigsaw - 1, 'm_pnlTouch_CancelBtn');
      rop6MgFeed('cancel');
      return 'minigame:jigsaw:cancel';
    };
    const liveUpJigsaw = (ld, dp) => {
      if (ld.cancelDown) return liveUpJigsawCancel(ld, dp);
      rop6MgFeed('dragTo', dp.x, dp.y);
      rop6MgFeed('lift'); // snap sound fires in-model via onSfx
      return 'minigame:jigsaw:move';
    };
    const liveUpDialCancel = (ld, dp) => {
      if (!liveCancelAt(ld.mount, dp)) return 'minigame:dialLock:cancel-miss';
      rop6UiSoundLinked(12, 'm_pnlTouch_CancelBtn');
      rop6MgFeed('cancel');
      return 'minigame:dialLock:cancel';
    };
    const liveUpDial = (ld, dp) => {
      if (ld.cancelDown) return liveUpDialCancel(ld, dp);
      if (ld.outside) return 'minigame:dialLock:move-outside-ring';
      liveDialShed(ld);
      rop6MgFeed('enter');
      return `minigame:dialLock:commit:${ld.steps}`;
    };
    const liveUpRollCancel = (ld, dp) => {
      if (!liveCancelAt(ld.mount, dp)) return 'minigame:rollNumber:cancel-miss';
      rop6UiSoundLinked(11, 'm_pnlTouch_CancelBtn');
      rop6MgFeed('cancel');
      return 'minigame:rollNumber:cancel';
    };
    const liveUpRollTap = (ld, dp) => {
      const area = rop6MgRect(ld.mount, `m_pnlRollNumberArea_${ld.wheelIdx}`);
      const cy = area ? area.y + area.h / 2 : 383;
      const dir = dp.y < cy ? 1 : -1;
      rop6MgFeed('roll', ld.wheelIdx, dir); // rolling sound fires in-model via onSfx
      return `minigame:rollNumber:w${ld.wheelIdx}:tap${dir > 0 ? '+' : ''}${dir}`;
    };
    const liveUpRoll = (ld, dp) => {
      if (ld.cancelDown) return liveUpRollCancel(ld, dp);
      if (ld.steps > 0) return `minigame:rollNumber:w${ld.wheelIdx}:drag:${ld.steps}`;
      return liveUpRollTap(ld, dp);
    };
    const rop6MgLiveUp = (dp, pointerId) => {
      const ld = c.liveDrag;
      if (!liveMatches(ld, pointerId)) return null;
      c.liveDrag = null;
      if (ld.passKeyOnly) return liveUpPassKey(ld);
      if (ld.game === 'lockpick') return liveUpLockpick();
      if (ld.game === 'jigsaw') return liveUpJigsaw(ld, dp);
      if (ld.game === 'dialLock') return liveUpDial(ld, dp);
      if (ld.game === 'rollNumber') return liveUpRoll(ld, dp);
      return null;
    };
    const rop6MgLiveCancel = (pointerId) => {
      const ld = c.liveDrag;
      if (!liveMatches(ld, pointerId)) return false;
      c.liveDrag = null;
      if (ld.passKeyOnly) c.pressedPassKey = null;
      if (ld.game === 'lockpick') rop6MgFeed('lift');
      if (ld.game === 'jigsaw' && !ld.cancelDown) rop6MgFeed('lift');
      return true;
    };
  Object.assign(c, { rop6MgLiveUp, rop6MgLiveCancel });
}

/** [p6-MG] Live drag move+release installers, grouped for the host wiring. @param {any} c */
function installMinigameLiveMoveUp(c) {
  installMinigameLiveMove(c);
  installMinigameLiveUp(c);
}

function installMinigamePublish(c) {
  const { ROP6_MG_DIAL_RING_HI, ROP6_MG_DIAL_RING_LO, ROP6_MG_FORM, canvas, rop6DsSet, rop6MgMount, rop6MgRect } = c;
    const rop6MgRectPart = (mount, name, label) => {
      const r = rop6MgRect(mount, name);
      if (r) return `${label}:${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`;
      return null;
    };
    const rop6MgPublishKeys = (game, snap, parts) => {
      const mount = rop6MgMount(ROP6_MG_FORM[game]);
      if (!mount) return;
      const keysInactive = rop6PassDecodeKeysInactive(snap);
      for (const nm of ['m_pnlTouch_Key1', 'm_pnlTouch_Key2', 'm_pnlTouch_Key3', 'm_pnlTouch_Key4', 'm_pnlTouch_Key5', 'm_pnlTouch_Key6', 'm_pnlTouch_Key7', 'm_pnlTouch_Key8', 'm_pnlTouch_Key9', 'm_pnlTouch_KeyStar', 'm_pnlTouch_Key0', 'm_pnlTouch_KeySharp', 'm_pnlTouch_KeyBack', 'm_pnlTouch_KeyEnter', 'm_pnlTouch_CancelBtn']) {
        if (keysInactive && nm.startsWith('m_pnlTouch_Key')) continue;
        const part = rop6MgRectPart(mount, nm, nm.slice(11)); // [p6-MG] 'm_pnlTouch_' is 11 chars
        if (part) parts.push(part);
      }
      if (game === 'passDecode') {
        const part = rop6MgRectPart(mount, 'm_pnlTouch_TutorialBtn', 'TutorialBtn');
        if (part) parts.push(part);
      }
    };
    const rop6MgPublishRoll = (parts) => {
      const mount = rop6MgMount(ROP6_MG_FORM.rollNumber);
      if (!mount) return;
      for (let i = 0; i < 4; i += 1) {
        const part = rop6MgRectPart(mount, `m_pnlTouch_RollNumberArea_${i}`, `W${i}`);
        if (part) parts.push(part);
      }
      const cc = rop6MgRectPart(mount, 'm_pnlTouch_CancelBtn', 'CancelBtn');
      if (cc) parts.push(cc);
    };
    const rop6MgPublishDial = (parts) => {
      const mount = rop6MgMount(ROP6_MG_FORM.dialLock);
      if (!mount) return;
      const dc = rop6MgRect(mount, 'm_pnlDialArea');
      if (dc) parts.push(`C:${Math.round(dc.x + dc.w / 2)},${Math.round(dc.y + dc.h / 2)},${ROP6_MG_DIAL_RING_LO},${ROP6_MG_DIAL_RING_HI}`);
      const cc = rop6MgRectPart(mount, 'm_pnlTouch_CancelBtn', 'CancelBtn');
      if (cc) parts.push(cc);
    };
    const rop6MgPublishScratch = (parts) => {
      const mount = rop6MgMount(ROP6_MG_FORM.scratch);
      if (!mount) return;
      const a = rop6MgRectPart(mount, 'm_pnlScratchArea', 'area');
      if (a) parts.push(a);
      const cc = rop6MgRectPart(mount, 'm_pnlTouch_CancelBtn', 'CancelBtn');
      if (cc) parts.push(cc);
    };
    const rop6MgPublishPick = (snap, parts) => {
      if (snap.pickFat) parts.push(`pick:${Math.round(snap.pickFat.x)},${Math.round(snap.pickFat.y)},${Math.round(snap.pickFat.w)},${Math.round(snap.pickFat.h)}`);
      if (snap.endZone) parts.push(`end:${Math.round(snap.endZone.x)},${Math.round(snap.endZone.y)},${Math.round(snap.endZone.w)},${Math.round(snap.endZone.h)}`);
      parts.push(`pins:${Array.isArray(snap.pins) ? snap.pins.length : 0}`);
      // [P6-UI-R3] form 8 has 0 cancel controls natively: nothing to publish.
    };
    const rop6MgPublishJigsaw = (snap, parts) => {
      const mount = rop6MgMount(ROP6_MG_FORM.jigsaw);
      if (mount) {
        const b = rop6MgRectPart(mount, 'm_pnlPuzzleArea', 'board');
        if (b) parts.push(b);
        const g = rop6MgRectPart(mount, 'm_pnlPlayGround', 'playground');
        if (g) parts.push(g);
        const cc = rop6MgRectPart(mount, 'm_pnlTouch_CancelBtn', 'CancelBtn');
        if (cc) parts.push(cc);
      }
      parts.push(`pieces:${Number.isInteger(snap.count) ? snap.count : (Array.isArray(snap.pieces) ? snap.pieces.length : 0)}`);
    };
    const ROP6_MG_PUBLISH = {
      keypad: (snap, parts) => rop6MgPublishKeys('keypad', snap, parts),
      passDecode: (snap, parts) => rop6MgPublishKeys('passDecode', snap, parts),
      rollNumber: (snap, parts) => rop6MgPublishRoll(parts),
      dialLock: (snap, parts) => rop6MgPublishDial(parts),
      scratch: (snap, parts) => rop6MgPublishScratch(parts),
      lockpick: (snap, parts) => rop6MgPublishPick(snap, parts),
      jigsaw: (snap, parts) => rop6MgPublishJigsaw(snap, parts),
    };
    const rop6MgPublish = (snap) => { // [p6-MG] publish the finger's targets + live state (PP dataset precedent: choice hits, QTE scalars)
      if (!snap) { canvas.dataset.rop6MinigameHits = ''; return; }
      const game = snap.game;
      const parts = [];
      try {
        const pub = ROP6_MG_PUBLISH[game];
        if (pub) pub(snap, parts);
      } catch { /* expected: hits publish never breaks the scene */ }
      rop6DsSet('rop6MinigameHits', parts.join(';'));
      try { rop6DsSet('rop6MinigameLive', JSON.stringify(snap)); } catch { rop6DsSet('rop6MinigameLive', ''); }
    };
  Object.assign(c, { rop6MgRectPart, rop6MgPublishKeys, rop6MgPublishRoll, rop6MgPublishDial, rop6MgPublishScratch, rop6MgPublishPick, rop6MgPublishJigsaw, ROP6_MG_PUBLISH, rop6MgPublish });
}

function installVpf2Core(c) {
  const { fetchBytes6, rop6FetchForm, rop6PortraitImgCache, rop6SpriteMap } = c;
    const rop6Vpf2Clocks = createRoP6GroupClock();
    const rop6Vpf2Empty = { drew: () => false, drewAny: () => false, covered: () => false, skip: () => false, drawn: 0, parts: 0, missing: false };
    const rop6Vpf2EnsureSet = (set) => { // [p6-VPF2] fetch-once sprite sets into rop6SpriteMap (idempotent)
      if (!Number.isInteger(set) || set < 0 || rop6SpriteMap.has(set)) return;
      rop6SpriteMap.set(set, null);
      fetchBytes6(`blobs/sprite.png/1_${set}.bin`).then((b) => {
        const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
        const parsed = parseRoP6SpriteSet(u8, set);
        rop6SpriteMap.set(set, parsed);
        if (c.vpf2.wantedPrewarm.has(set) && typeof c.rop6Vpf2WarmParsedSet === 'function') c.rop6Vpf2WarmParsedSet(set, parsed);
      }).catch(() => { /* expected: a failed sprite fetch clears the pending entry so a later paint can retry */ rop6SpriteMap.delete(set); });
    };
    const rop6Vpf2EnsureImage = (iset, img) => { // [p6-VPF2] decode-once images into rop6PortraitImgCache (idempotent)
      const boot = c.boot;
      if (!Number.isInteger(iset) || !Number.isInteger(img) || !boot.assets) return;
      const k = `${iset}:${img}`;
      if (rop6PortraitImgCache.has(k)) return;
      rop6PortraitImgCache.set(k, null);
      boot.assets.loadImage(iset, img).then((im) => rop6PortraitImgCache.set(k, im)).catch(() => { rop6PortraitImgCache.delete(k); });
    };
    const rop6Vpf2Host = () => ({ // [p6-VPF2] the executor host over the shared caches
      sets: rop6SpriteMap,
      images: rop6PortraitImgCache,
      ensureSet: rop6Vpf2EnsureSet,
      ensureImage: rop6Vpf2EnsureImage,
      imageSetOf: (s) => {
        const p = rop6SpriteMap.get(s) ?? null;
        return p ? p.header.imageSetNo : null;
      },
      makeCanvas: (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; },
      frame: c.vpf2.frame,
      scratch: c.vpf2.scratchCv,
    });
    const rop6Vpf2Skin = (mount, formId, name) => { // [p6-VPF2] one element's (set,data) pairs from the staged form bytes
      const el = mount && mount.byName ? mount.byName.get(name) : null;
      if (!el || !Number.isInteger(el.offset)) return null;
      const f = rop6FetchForm(formId - 1);
      if (!f || f.st !== 'ready' || !f.bytes) return null;
      try { return roP6ElementSkin(f.bytes, el.offset); } catch { return null; }
    };
    const rop6Vpf2Cover = (res) => { // [p6-VPF2] drew-keys + ink boxes -> the stand-in retirement tests
      const boxes = res && Array.isArray(res.boxes) ? res.boxes : [];
      const keys = new Set();
      for (const b of boxes) if (b && b.key) keys.add(b.key);
      const covered = (x, y) => {
        for (const b of boxes) {
          if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return true;
        }
        return false;
      };
      return {
        drew: (k) => keys.has(k),
        drewAny: (ks) => Array.isArray(ks) && ks.some((k) => keys.has(k)),
        covered,
        skip: (k, x, y) => (k ? keys.has(k) : false) || covered(x, y),
        drawn: res ? res.drawn : 0,
        parts: res ? res.parts : 0,
        missing: !!(res && res.missing),
      };
    };
  Object.assign(c, { rop6Vpf2Clocks, rop6Vpf2Empty, rop6Vpf2EnsureSet, rop6Vpf2EnsureImage, rop6Vpf2Host, rop6Vpf2Skin, rop6Vpf2Cover });
}

function installVpf2Prewarm(c) {
  const { rop6SpriteMap, rop6Vpf2EnsureImage, rop6Vpf2EnsureSet } = c;
    // Refresh bypasses the prewarmed mark so a new stop line can re-request cue images that were evicted.
    const rop6Vpf2WarmParsedSet = (setNo, parsed, refresh = false) => {
      if (!parsed || (!refresh && c.vpf2.prewarmedSets.has(setNo))) return;
      c.vpf2.prewarmedSets.add(setNo);
      const iset = parsed?.header?.imageSetNo;
      if (!Number.isInteger(iset) || iset < 0) return;
      const imgs = new Set();
      for (const fr of parsed.frames || []) for (const p of fr?.parts || []) {
        if (p && Number.isInteger(p.image) && p.image >= 0) imgs.add(p.image);
      }
      for (const img of imgs) rop6Vpf2EnsureImage(iset, img);
    };
    const rop6Vpf2PrewarmSets = (sets, refresh = false) => {
      for (const set of sets || []) {
        c.vpf2.wantedPrewarm.add(set);
        const parsed = rop6SpriteMap.get(set) ?? null;
        if (parsed) rop6Vpf2WarmParsedSet(set, parsed, refresh);
        else {
          // Clearing the mark here lets the fetch callback warm a set that was evicted after an earlier warm.
          if (refresh) c.vpf2.prewarmedSets.delete(set);
          rop6Vpf2EnsureSet(set);
        }
      }
    };
    const rop6Vpf2PrewarmMg = (game, snap) => {
      const key = `mg:${game}:${snap?.variant || ''}:${c.play?.block || 0}`;
      if (c.vpf2.prewarmedParks.has(key)) return;
      c.vpf2.prewarmedParks.add(key);
      const sets = [...(ROP6_VPF2_MG_PREWARM_SETS[game] || [])];
      if (game === 'keypad' && snap?.variant === 'morse') sets.push(877);
      rop6Vpf2PrewarmSets(sets);
      if (game === 'passDecode') {
        for (const img of new Set(Object.values(ROP6_PASSDECODE_TRY_GLYPHS))) rop6Vpf2EnsureImage(ROP6_PASSDECODE_TRY_SET, img);
      }
      if (game === 'dialLock') rop6Vpf2EnsureImage(ROP6_INPLAY_IMAGE_SETS[26], ROP6_DIAL_FACE_IMG);
      if (game === 'scratch') {
        for (const img of [0, 1, 2, 3]) rop6Vpf2EnsureImage(ROP6_SCRATCH_SET, img);
      }
    };
    // Only the last talk stop line is tracked here. The optional view keeps older callers on general prewarm alone.
    let talentStopLine = null;
    const rop6Vpf2PrewarmTalent = (v) => {
      const block = c.play?.block || 0;
      const key = `talent:${block}`;
      if (!c.vpf2.prewarmedParks.has(key)) {
        c.vpf2.prewarmedParks.add(key);
        rop6Vpf2PrewarmSets(ROP6_VPF2_TALENT_PREWARM_SETS);
      }
      if (!v) return;
      const stop = v.talk?.stop || null;
      if (!stop) { talentStopLine = null; return; }
      const k = Number.isFinite(stop.k) ? stop.k : 0;
      const startsLine = !talentStopLine || talentStopLine.block !== block || k < talentStopLine.k;
      talentStopLine = { block, k };
      if (stop.act || !startsLine) return;
      rop6Vpf2PrewarmSets(ROP6_VPF2_TALENT_STOP_CUE_SETS, true);
    };
  Object.assign(c, { rop6Vpf2WarmParsedSet, rop6Vpf2PrewarmSets, rop6Vpf2PrewarmMg, rop6Vpf2PrewarmTalent });
}

function installVpf2Jigsaw(c) {
  const { canvas, ctx2d, rop6DsSet, rop6MgRect, rop6PaintCtxOf, rop6Vpf2Cover, rop6Vpf2EnsureSet, rop6Vpf2Host } = c;
    const rop6Vpf2PaintJigsaw = (snap, mount) => { // [P6-UI-03] form-9 device art: BGSkinArea card + set-31 pieces + cancel twin
      const jplan = planRop6JigsawArt(snap, {
        bg: rop6MgRect(mount, 'm_pnlBGSkinArea'),
        cancel: rop6MgRect(mount, 'm_pnlTouch_CancelBtn'),
        board: rop6MgRect(mount, 'm_pnlPuzzleArea'),
        playground: rop6MgRect(mount, 'm_pnlPlayGround'),
      }, c.vpf2.frame);
      for (const s of jplan.missingSets) rop6Vpf2EnsureSet(s);
      const jsx = canvas.width / 1280;
      const jsy = canvas.height / 768;
      let jres = null;
      ctx2d.save();
      ctx2d.setTransform(jsx, 0, 0, jsy, 0, 0);
      try {
        jres = paintRop6JigsawArt(rop6PaintCtxOf(ctx2d), jplan, rop6Vpf2Host());
      } finally {
        ctx2d.restore();
      }
      rop6DsSet('rop6Vpf2Mg', `jigsaw:${jres.drawn}/${jres.parts}${jres.missing ? '/loading' : ''}`);
      const jcover = rop6Vpf2Cover(jres); // [p6-VPF2]
      try { rop6DsSet('rop6Vpf2MgKeys', (jres.boxes || []).map((b) => b.key).filter(Boolean).join(',').slice(0, 400)); } catch { /* expected: readback never breaks paint */ }
      return jcover;
    };
    const rop6Vpf2MgVisible = (game, snap) => {
      const visible = {
        keypad: () => roP6KeypadVisible(snap),
        dialLock: () => roP6DialVisible(snap),
        rollNumber: () => roP6RollVisible(),
        scratch: () => roP6ScratchVisible(),
        lockpick: () => roP6LockpickVisible(snap),
        passDecode: () => roP6PassDecodeVisible(snap),
      }[game];
      return visible ? visible() : null;
    };
  Object.assign(c, { rop6Vpf2PaintJigsaw, rop6Vpf2MgVisible });
}

function installVpf2Art(c) {
  const { ROP6_MG_FORM8_OFF, rop6DsSet, rop6MgRect } = c;
    const rop6Vpf2AddKeypad = (snap, mount, _ctx, sprites) => {
      const kd = planRoP6KeypadDigits(
        snap,
        rop6MgRect(mount, 'm_pnlNumberDrawArea'),
        rop6MgRect(mount, 'm_pnlNumberBaseArea0'),
        rop6MgRect(mount, 'm_pnlNumberBaseArea1'),
        snap.variant || 'normal',
        rop6MgRect(mount, 'm_pnlBGSkinArea'),
      );
      for (const s of kd.sprites) sprites.push(s);
    };
    const rop6Vpf2AddRoll = (snap, mount, _ctx, sprites) => {
      const play = c.play;
      let duo = false;
      try { play.minigameInput(/** @this {any} */ function () { duo = !!(this && this.rollDuo); }); } catch { duo = false; }
      const panels = [0, 1, 2, 3].map((i) => rop6MgRect(mount, `m_pnlRollNumberArea_${i}`));
      const rw = planRoP6RollWheels({ wheels: snap.wheels, duo, mode: snap.mode }, panels);
      for (const s of rw.sprites) sprites.push(s);
    };
    const rop6Vpf2AddDial = (snap, mount, ctx, sprites, specials) => {
      const park = ctx.park;
      if (c.vpf2.dial.key !== park) { c.vpf2.dial.key = park; c.vpf2.dial.m = createRoP6DialDigits(); }
      else if (c.vpf2.dial.m && c.vpf2.dial.m.lastWheelIdx > (snap.wheelIdx | 0)) c.vpf2.dial.m = createRoP6DialDigits();
      const dd = stepRoP6DialDigits(c.vpf2.dial.m, { count: snap.count, wheelIdx: snap.wheelIdx, r5: snap.r5, done: !!snap.done }, ctx.getSet);
      for (const d of dd.digits) {
        const r = rop6MgRect(mount, `m_pnlNumberArea_${snap.count}Digit_${d.wheel * 2 + d.digit}`);
        if (r) sprites.push({ key: `dd${d.wheel}_${d.digit}`, set: d.set, data: d.data, cut: d.cut, x: Math.trunc(r.x), y: Math.trunc(r.y) });
      }
      const dc = rop6MgRect(mount, 'm_pnlDialArea');
      if (dc && Number.isFinite(snap.angle150)) {
        specials.push({
          kind: 'dialface', key: 'dialface', iset: ROP6_INPLAY_IMAGE_SETS[26], img: ROP6_DIAL_FACE_IMG,
          cx: dc.x + dc.w / 2, cy: dc.y + dc.h / 2, deg: Math.round(snap.angle150),
        });
      }
    };
    const rop6Vpf2AddLockpick = (snap, mount, ctx, sprites) => {
      if (!c.vpf2.bgChecked) { // the snapshot shifts blob +640/+384; the mount must agree (MG1 probed bg -392,-15 -> 248,369)
        c.vpf2.bgChecked = true;
        try {
          const bgEl = mount.byName ? mount.byName.get('m_pnlBackGround') : null;
          const bgM = rop6MgRect(mount, 'm_pnlBackGround');
          if (bgEl && bgM && (Math.abs(bgM.x - (bgEl.rect.x + ROP6_MG_FORM8_OFF.x)) > 1 || Math.abs(bgM.y - (bgEl.rect.y + ROP6_MG_FORM8_OFF.y)) > 1)) {
            rop6DsSet('rop6Vpf2Drift', `lockpick:${bgEl.rect.x},${bgEl.rect.y}:${Math.round(bgM.x)},${Math.round(bgM.y)}`);
          }
        } catch { /* expected: a probe never breaks paint */ }
      }
      const park = ctx.park;
      if (c.vpf2.fx8.key !== park) { c.vpf2.fx8.key = park; c.vpf2.fx8.latched = false; c.vpf2.fx8.n = 0; }
      if (snap.mode === 4 && snap.counter === 100) { c.vpf2.fx8.latched = false; c.vpf2.fx8.n = 0; }
      if (!c.vpf2.fx8.latched && snap.mode === 0) { c.vpf2.fx8.latched = true; c.vpf2.fx8.n = 0; }
      const f234 = c.vpf2.fx8.latched ? (c.vpf2.fx8.n % 18) : null;
      if (c.vpf2.fx8.latched) c.vpf2.fx8.n += 1;
      const kh = rop6MgRect(mount, 'm_sprKeyHole_Succeeded') || rop6MgRect(mount, 'm_sprKeyHole_Normal');
      const lp = planRoP6LockpickWidgets(snap, kh, f234);
      for (const s of lp.sprites) sprites.push(s);
    };
    const rop6Vpf2AddPassDecode = (snap, mount, _ctx, sprites, specials) => {
      const numRects = [0, 1, 2].map((i) => rop6MgRect(mount, `m_pnlCurInputNum${i}`));
      const rn0 = rop6MgRect(mount, 'm_pnlRecordNum0');
      const rn1 = rop6MgRect(mount, 'm_pnlRecordNum1');
      const pitch = rn0 && rn1 ? rn1.x - rn0.x : 41;
      const pd = planRoP6PassDecodeWidgets(
        snap, numRects, rop6MgRect(mount, 'm_pnlTryCountArea'),
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => rop6MgRect(mount, `m_pnlRecordArea${i}`)), pitch,
      );
      for (const s of pd.sprites) sprites.push(s);
      for (const s of pd.specials) specials.push(s);
      const pkeys = planRoP6PassDecodeKeySprites((n) => rop6MgRect(mount, n), c.pressedPassKey);
      for (const s of pkeys.sprites) sprites.push(s);
    };
    const rop6Vpf2AddScratch = (snap, mount, _ctx, sprites, specials) => {
      const skey = `scratch:${c.play.block}`;
      const area = rop6MgRect(mount, 'm_pnlScratchArea');
      if (!area) return;
      const ax = Math.trunc(area.x);
      const ay = Math.trunc(area.y);
      for (const t of ROP6_SCRATCH_BG) specials.push({ kind: 'rawimg', key: `scbg${t.img}`, iset: ROP6_SCRATCH_SET, img: t.img, x: ax + t.x, y: ay });
      // [p6-C24] the FG holes come from the model's ONE raster (same mask the
      // progress reads); a fresh park's new raster object rebuilds the tiles.
      if (!snap.done) specials.push({ kind: 'scratchfg', key: skey, area: { x: ax, y: ay, w: Math.trunc(area.w), h: Math.trunc(area.h) }, raster: c.state.scratchRaster });
    };
    const ROP6_VPF2_ADD = {
      keypad: rop6Vpf2AddKeypad,
      rollNumber: rop6Vpf2AddRoll,
      dialLock: rop6Vpf2AddDial,
      lockpick: rop6Vpf2AddLockpick,
      passDecode: rop6Vpf2AddPassDecode,
      scratch: rop6Vpf2AddScratch,
    };
  Object.assign(c, { rop6Vpf2AddKeypad, rop6Vpf2AddRoll, rop6Vpf2AddDial, rop6Vpf2AddLockpick, rop6Vpf2AddPassDecode, rop6Vpf2AddScratch, ROP6_VPF2_ADD });
}

function installVpf2Paint(c) {
  const { ROP6_MG_FORM, ROP6_VPF2_ADD, canvas, ctx2d, rop6DsSet, rop6MgRect, rop6PaintCtxOf, rop6SpriteMap, rop6Vpf2Clocks, rop6Vpf2Cover, rop6Vpf2Empty, rop6Vpf2EnsureSet, rop6Vpf2Host, rop6Vpf2MgVisible, rop6Vpf2PaintJigsaw, rop6Vpf2Skin } = c;
    const rop6Vpf2PaintForm = (game, snap, mount, formId) => {
      const getSet = (s) => rop6SpriteMap.get(s) ?? null;
      const ctx = {
        formId,
        park: `${game}:${c.play.block}`,
        elements: mount.elements,
        rectOf: (n) => rop6MgRect(mount, n),
        skinOf: (n) => rop6Vpf2Skin(mount, formId, n),
        clipOf: mount.clipOf,
        clocks: rop6Vpf2Clocks,
        getSet,
      };
      const vis = rop6Vpf2MgVisible(game, snap);
      if (!vis) return rop6Vpf2Empty;
      const fa = planRoP6FormArt(ctx, vis);
      for (const s of fa.missingSets) rop6Vpf2EnsureSet(s);
      const sprites = [...fa.sprites];
      const specials = [];
      const add = ROP6_VPF2_ADD[game];
      if (add) add(snap, mount, ctx, sprites, specials);
      const sx = canvas.width / 1280;
      const sy = canvas.height / 768;
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      let res = null;
      try {
        res = paintRoP6InplayList(rop6PaintCtxOf(ctx2d), sprites, specials, rop6Vpf2Host());
      } finally {
        ctx2d.restore();
      }
      rop6DsSet('rop6Vpf2Mg', `${game}:${res.drawn}/${res.parts}${res.missing ? '/loading' : ''}`);
      const vpf2cover = rop6Vpf2Cover(res); // [p6-VPF2]
      try { rop6DsSet('rop6Vpf2MgKeys', (res.boxes || []).map((b) => b.key).filter(Boolean).join(',').slice(0, 400)); } catch { /* expected: readback never breaks paint */ } // [p6-VPF2]
      return vpf2cover;
    };
    const rop6Vpf2PaintMg = (game, snap, mount) => { // [p6-VPF2] device art under the MG overlay; returns the cover tester
      try {
        if (!snap || !game || !mount || !ctx2d) return rop6Vpf2Empty;
        c.rop6Vpf2PrewarmMg(game, snap);
        const formId = ROP6_MG_FORM[game];
        if (!formId) return rop6Vpf2Empty;
        c.vpf2.frame += 1;
        if (game === 'jigsaw') return rop6Vpf2PaintJigsaw(snap, mount);
        return rop6Vpf2PaintForm(game, snap, mount, formId);
      } catch { return rop6Vpf2Empty; }
    };
  Object.assign(c, { rop6Vpf2PaintForm, rop6Vpf2PaintMg });
}

function installTalentArt(c) {
  const { canvas, ctx2d, rop6DsSet, rop6MgMount, rop6MgRect, rop6PaintCtxOf, rop6SpriteMap, rop6Vpf2Clocks, rop6Vpf2Cover, rop6Vpf2Empty, rop6Vpf2EnsureSet, rop6Vpf2Host, rop6Vpf2Skin } = c;
    const rop6Vpf2TalentRing = (v) => { // host ring: +1/painted frame, reset on open-edge or digit-edge (30 cuts = 1 s @0x1ac402)
      const tkey = `talent:${c.play.block}`;
      const rg = c.vpf2.ring;
      if (rg.key !== tkey) { rg.key = tkey; rg.phase = null; rg.digit = null; rg.ring = 0; }
      const sel = v.select;
      if (sel && sel.phase === 'open') {
        if (rg.phase !== 'open' || rg.digit !== sel.digit) rg.ring = 0;
        else rg.ring = (rg.ring + 1) % 30;
        rg.phase = 'open';
        rg.digit = sel.digit;
      } else {
        rg.phase = sel ? sel.phase : null;
        rg.digit = sel ? sel.digit : null;
      }
      return rg;
    };
    const rop6Vpf2TalentSprites = (v, mount, getSet) => {
      const fa = planRoP6FormArt({
        formId: 23,
        elements: mount.elements,
        rectOf: (n) => rop6MgRect(mount, n),
        skinOf: (n) => rop6Vpf2Skin(mount, 23, n),
        clipOf: mount.clipOf,
        clocks: rop6Vpf2Clocks,
        getSet,
      }, roP6TalentVisible(v));
      for (const s of fa.missingSets) rop6Vpf2EnsureSet(s);
      const sprites = [...fa.sprites];
      const rg = rop6Vpf2TalentRing(v);
      const sel = v.select;
      const tt = planRoP6TalentTimer(sel ? { select: { ...sel, ring: rg.ring } } : null, rop6MgRect(mount, '_pnlLimitTime'));
      for (const s of tt.sprites) sprites.push(s);
      // [P6-UI-15] the native STOP graphic (set 152 data 0, DrawTalkStopAct
      // @0x1aca18) replaces the orange sans stand-in once it draws.
      const sa = planRop6TalentStopAct(v, { x: 640, y: 384 }, v.talk?.stopActCut ?? c.tkRun);
      for (const s of sa.missingSets) rop6Vpf2EnsureSet(s);
      for (const s of sa.sprites) sprites.push(s);
      if (Number.isInteger(v.beat) && v.beat > 0) {
        const beatData = Math.max(0, Math.min(3, v.beat - 1));
        rop6Vpf2EnsureSet(155);
        const beatCuts = getSet(155)?.spriteDatas?.[beatData]?.cuts?.length || 30;
        sprites.unshift({
          key: 'talentBeat', set: 155, data: beatData,
          cut: c.vpf2.frame % beatCuts, x: 640, y: 384,
        });
      }
      return sprites;
    };
    const rop6Vpf2PaintTalent = (v) => { // [p6-VPF2] form-23 device art; returns the cover tester
      try {
        if (!v || !v.alive || !ctx2d) return rop6Vpf2Empty;
        const mount = rop6MgMount(23);
        if (!mount) return rop6Vpf2Empty;
        c.rop6Vpf2PrewarmTalent(v);
        c.vpf2.frame += 1;
        const getSet = (s) => rop6SpriteMap.get(s) ?? null;
        const sprites = rop6Vpf2TalentSprites(v, mount, getSet);
        const sx = canvas.width / 1280;
        const sy = canvas.height / 768;
        ctx2d.save();
        ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
        let res = null;
        try {
          res = paintRoP6InplayList(rop6PaintCtxOf(ctx2d), sprites, [], rop6Vpf2Host());
        } finally {
          ctx2d.restore();
        }
        rop6DsSet('rop6Vpf2Tl', `${res.drawn}/${res.parts}${res.missing ? '/loading' : ''}`);
        const vpf2cover = rop6Vpf2Cover(res); // [p6-VPF2]
        try { rop6DsSet('rop6Vpf2TlKeys', (res.boxes || []).map((b) => b.key).filter(Boolean).join(',').slice(0, 600)); } catch { /* expected: readback never breaks paint */ } // [p6-VPF2]
        return vpf2cover;
      } catch { return rop6Vpf2Empty; }
    };
  Object.assign(c, { rop6Vpf2TalentRing, rop6Vpf2TalentSprites, rop6Vpf2PaintTalent });
}

/**
 * Step one Shop slot `_Icon` one-shot appear animation on `clocks`, holding at
 * the final settled cut (`cuts.length - 1`) once appear completes.
 * @param {Map<string, any>} clocks
 * @param {string} key
 * @param {any} parsedSet
 * @param {number} data
 * @returns {number}
 */
function stepShopIconAppearCut(clocks, key, parsedSet, data) {
  const spriteData = parsedSet?.spriteDatas?.[data];
  const cuts = spriteData?.cuts;
  if (!Array.isArray(cuts) || cuts.length === 0) return 0;
  const last = cuts.length - 1;
  let entry = clocks.get(key);
  if (!entry) {
    entry = { cut: 0, tick: 0 };
    clocks.set(key, entry);
  }
  if (entry.cut >= last) return last;
  const adv = describeRoP6NextCut(spriteData, { cutIdx: entry.cut, tick: entry.tick });
  if (adv.wrapped) {
    entry.cut = last;
    entry.tick = 0;
  } else {
    entry.cut = Math.min(last, adv.state.cutIdx);
    entry.tick = adv.state.tick;
  }
  return entry.cut;
}

function installShopArt(c) {
  const { ctx2d, rop6FetchForm, rop6PaintCtxOf, rop6SpriteMap, rop6Vpf2Clocks, rop6Vpf2EnsureSet, rop6Vpf2Host } = c;
    const ROP6_VPF2_SHOP_FORM = { shop: 30, cashshop: 26, postbox: 27 };
    // Fresh shop mounts replay group and icon appears on per-screen clocks.
    const shopClocksByScreen = new WeakMap();
    const rop6Vpf2ShopClocksFor = (kind, hs) => {
      if (kind !== 'shop' || !hs?.screen || typeof hs.screen !== 'object') return null;
      let clocks = shopClocksByScreen.get(hs.screen);
      if (!clocks) {
        clocks = createRoP6GroupClock();
        shopClocksByScreen.set(hs.screen, clocks);
      }
      return clocks;
    };
    const rop6Vpf2ShopBlit = (pctx, clip5, list, host) => { // [P6-UI-05] paint only inside the CTA label well
      if (!clip5) return paintRoP6InplayList(pctx, list, [], host);
      pctx.save();
      pctx.beginPath();
      pctx.rect(clip5.x, clip5.y, clip5.w, clip5.h);
      pctx.clip();
      try {
        return paintRoP6InplayList(pctx, list, [], host);
      } finally {
        pctx.restore();
      }
    };
    const rop6Vpf2ShopClip = (op) => (op.clip && [op.clip.x, op.clip.y, op.clip.w, op.clip.h].every((n) => Number.isFinite(n)) && op.clip.w > 0 && op.clip.h > 0 ? op.clip : null);
    const rop6Vpf2ShopSprite = (kind, op, el, ctx, blitList) => {
      const { formId, at, getSet } = ctx;
      const clocks = ctx.clocks ?? rop6Vpf2Clocks;
      const f = rop6FetchForm(formId - 1);
      if (!f || f.st !== 'ready' || !f.bytes || !Number.isInteger(el.offset)) return false;
      let skin = null;
      try { skin = roP6ElementSkin(f.bytes, el.offset); } catch { return false; }
      for (const slot of (skin.slots || []).slice(0, 2)) if (slot && slot.set >= 0) rop6Vpf2EnsureSet(slot.set);
      c.vpf2.frame += 1;
      const art = planRoP6ElementArt(clocks, `${kind}:${op.name}`, (el.kind === 4 || el.kind === 'SpriteGroup') ? 4 : 3, skin, true, getSet);
      if (!art) return false;
      let res = blitList([{ key: op.name, set: art.set, data: art.data, cut: art.cut, x: at.x, y: at.y }]);
      // [P6-UI-31] An animated frame with zero parts must not drop the
      // loaded artwork and let paintCiDrawOp fall back to its solid box.
      if (res.drawn === 0 && art.cut !== 0) res = blitList([{ key: op.name, set: art.set, data: art.data, cut: 0, x: at.x, y: at.y }]);
      return res.drawn > 0 || Boolean(getSet(art.set));
    };
    const rop6Vpf2PaintShopOp = (kind, hs, op) => { // [p6-VPF2] one shop sprite op -> device art; true = blitted, caller skips the gray fill
      try {
        if (!op || op.op !== 'sprite' || !op.rect || !Number.isInteger(op.set) || !Number.isInteger(op.frame) || !ctx2d) return false;
        const formId = ROP6_VPF2_SHOP_FORM[kind] || 0;
        if (!formId) return false;
        const els = hs && hs.screen && Array.isArray(hs.screen.elements) ? hs.screen.elements : null;
        const el = els ? els.find((e) => e.name === op.name) : null;
        const at = { x: Math.trunc(op.rect.x), y: Math.trunc(op.rect.y) };
        const host = rop6Vpf2Host();
        const getSet = (s) => rop6SpriteMap.get(s) ?? null;
        const pctx = rop6PaintCtxOf(ctx2d);
        const clip5 = rop6Vpf2ShopClip(op);
        const blitList = (list) => rop6Vpf2ShopBlit(pctx, clip5, list, host);
        const clocks = rop6Vpf2ShopClocksFor(kind, hs);
        if (el && (el.kind === 4 || el.kind === 'SpriteGroup' || el.kind === 3 || el.kind === 'Sprite')) {
          return rop6Vpf2ShopSprite(kind, op, el, { formId, at, getSet, clocks }, blitList);
        }
        if (op.name && op.name.indexOf('_Icon') >= 0) { // slot icon panels (kind-9): one-shot appear on (set, iconImg+1), holding at settled final cut
          rop6Vpf2EnsureSet(op.set);
          c.vpf2.frame += 1;
          const data = roP6ShopIconData(op.frame);
          const cut = stepShopIconAppearCut(clocks ?? rop6Vpf2Clocks, `${kind}:${op.name}:${op.set}:${data}`, getSet(op.set), data);
          const res = blitList([{ key: op.name, set: op.set, data, cut, x: at.x, y: at.y }]);
          return res.drawn > 0;
        }
        return false;
      } catch { return false; }
    };
    // [p6-C24] paint derives FG alpha from the model's raster, fed by the
    // latest held pointer move once per guest tick in rop6MgScratchFrame.
  Object.assign(c, { ROP6_VPF2_SHOP_FORM, rop6Vpf2ShopBlit, rop6Vpf2ShopClip, rop6Vpf2ShopSprite, rop6Vpf2PaintShopOp });
}

function installMinigamePaintScreens(c) {
  const { ROP6_MG_DIAL_RING_HI, ROP6_MG_DIAL_RING_LO, ROP6_MG_FORM, canvas, ctx2d, rop6MgMount, rop6MgRect, rop6PpRect, rop6PpText } = c;
    const rop6MgCellPaint = (r, label) => {
      rop6PpRect(r, 'rgba(220,228,240,0.16)', true);
      rop6PpRect(r, '#8a93a6', false);
      rop6PpText(label, r.x + r.w / 2, r.y + Math.min(r.h / 2, 60), 24, '#f2f4f8');
    };
    const rop6MgPaintKeypad = (game, snap, vpf2, cellPaint) => {
      const mount = rop6MgMount(ROP6_MG_FORM[game]);
      const typed = Array.isArray(snap.input) ? snap.input.map((ch) => (ch === 0 ? '_' : ch)).join('') : '';
      if (c.debugHud) {
        rop6PpText(game === 'keypad' ? `input:${typed} len:${snap.len} mode:${snap.mode}` : `input:${typed} tries:${snap.tries}/${snap.maxTries} mode:${snap.mode}`, 640, 84, 26, '#cfe3ff');
      }
      if (!mount) return;
      for (const nm of ['m_pnlTouch_Key1', 'm_pnlTouch_Key2', 'm_pnlTouch_Key3', 'm_pnlTouch_Key4', 'm_pnlTouch_Key5', 'm_pnlTouch_Key6', 'm_pnlTouch_Key7', 'm_pnlTouch_Key8', 'm_pnlTouch_Key9', 'm_pnlTouch_KeyStar', 'm_pnlTouch_Key0', 'm_pnlTouch_KeySharp']) {
        const r = rop6MgRect(mount, nm);
        if (!r) continue;
        const cell = roP6KeypadCellKey(nm);
        const vpf2suf = nm.slice(14); // [p6-VPF2] 'm_pnlTouch_Key' is 14 chars
        if (!vpf2.drewAny([`m_sprKeyPush_${vpf2suf}`, `m_sprKeyPush_Morse_${vpf2suf}`, `passKey_${vpf2suf}`])) cellPaint(r, cell ? cell.char : '?'); // [p6-VPF2]
      }
      const bk = rop6MgRect(mount, 'm_pnlTouch_KeyBack');
      if (bk && !vpf2.drewAny(['m_sprKeyPush_Back', 'passKey_Back'])) cellPaint(bk, 'BK'); // [p6-VPF2]
      const en = rop6MgRect(mount, 'm_pnlTouch_KeyEnter');
      if (en && !vpf2.drewAny(['m_sprKeyPush_Enter', 'passKey_Enter'])) cellPaint(en, 'EN'); // [p6-VPF2]
      const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
      if (cc && !vpf2.skip('m_sgCancelBtn', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X'); // [p6-VPF2]
    };
    const rop6MgPaintRoll = (snap, vpf2, cellPaint) => {
      const mount = rop6MgMount(ROP6_MG_FORM.rollNumber);
      if (c.debugHud) {
        rop6PpText(`wheels:${Array.isArray(snap.wheels) ? snap.wheels.join('') : '----'}`, 640, 84, 26, '#cfe3ff');
      }
      if (!mount) return;
      for (let i = 0; i < 4; i += 1) {
        const r = rop6MgRect(mount, `m_pnlTouch_RollNumberArea_${i}`);
        if (r && !vpf2.skip(`wheel${i}a`, r.x + r.w / 2, r.y + r.h / 2)) cellPaint(r, Array.isArray(snap.wheels) ? String(snap.wheels[i]) : '?'); // [p6-VPF2]
      }
      const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
      if (cc && !vpf2.skip('m_sgCancelBtn', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X'); // [p6-VPF2]
    };
    const rop6MgPaintDial = (snap, vpf2, cellPaint) => {
      const mount = rop6MgMount(ROP6_MG_FORM.dialLock);
      if (c.debugHud) {
        rop6PpText(`r5:${snap.r5} wheel:${snap.wheelIdx}/${snap.count} dialled:${Array.isArray(snap.dialled) ? snap.dialled.join(',') : ''} mode:${snap.mode}`, 640, 84, 26, '#cfe3ff');
      }
      if (!mount) return;
      const dc = rop6MgRect(mount, 'm_pnlDialArea');
      if (dc && !vpf2.drew('dialface')) { // [p6-VPF2] the face covers the ring guides + centre readout
        const sx = canvas.width / 1280;
        const sy = canvas.height / 768;
        ctx2d.strokeStyle = '#8a93a6';
        ctx2d.lineWidth = Math.max(1, Math.round(2 * Math.min(sx, sy)));
        ctx2d.beginPath();
        ctx2d.ellipse((dc.x + dc.w / 2) * sx, (dc.y + dc.h / 2) * sy, ROP6_MG_DIAL_RING_LO * sx, ROP6_MG_DIAL_RING_LO * sy, 0, 0, Math.PI * 2);
        ctx2d.stroke();
        ctx2d.beginPath();
        ctx2d.ellipse((dc.x + dc.w / 2) * sx, (dc.y + dc.h / 2) * sy, ROP6_MG_DIAL_RING_HI * sx, ROP6_MG_DIAL_RING_HI * sy, 0, 0, Math.PI * 2);
        ctx2d.stroke();
        rop6PpText(`r5 ${snap.r5}`, dc.x + dc.w / 2, dc.y + dc.h / 2, 34, '#ffd479');
      }
      const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
      if (cc && !vpf2.skip('m_sgCancelBtn', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X'); // [p6-VPF2]
    };
    const rop6MgPaintScratch = (snap, vpf2, cellPaint) => {
      const mount = rop6MgMount(ROP6_MG_FORM.scratch);
      if (c.debugHud) {
        const snapProgress = String(snap.progress ?? 0);
        rop6PpText(`cleared:${snapProgress}${snapProgress.endsWith('%') ? '' : '%'}`, 640, 84, 26, '#cfe3ff');
      }
      if (!mount) return;
      const a = rop6MgRect(mount, 'm_pnlScratchArea');
      if (a && !vpf2.drewAny(['scbg0', 'scbg1'])) cellPaint(a, 'RUB'); // [p6-VPF2] the BG halves are the area's base art
      const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
      if (cc && !vpf2.skip('m_sgCancelBtn', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X'); // [p6-VPF2]
    };
  Object.assign(c, { rop6MgCellPaint, rop6MgPaintKeypad, rop6MgPaintRoll, rop6MgPaintDial, rop6MgPaintScratch });
}

function installMinigamePaint(c) {
  const { ROP6_MG_FORM, rop6DsSet, rop6MgCellPaint, rop6MgMount, rop6MgPaintDial, rop6MgPaintKeypad, rop6MgPaintRoll, rop6MgPaintScratch, rop6MgRect, rop6PpText, rop6Vpf2Empty, rop6Vpf2PaintMg } = c;
    const rop6MgPaintPick = (snap, vpf2, cellPaint) => {
      if (c.debugHud) {
        rop6PpText(`pos:${snap.pos} idx:${snap.idx}/${snap.count} mode:${snap.mode}`, 640, 84, 26, '#cfe3ff');
      }
      if (snap.pickFat && !vpf2.drew('pick')) cellPaint(snap.pickFat, 'PICK'); // [p6-VPF2]
      if (snap.endZone && !vpf2.drewAny(['m_sprKeyHole_Normal', 'm_sprKeyHole_Succeeded'])) cellPaint(snap.endZone, 'KEY'); // [p6-VPF2]
      for (const p of Array.isArray(snap.pins) ? snap.pins : []) {
        if (p && p.box && !vpf2.skip(`pin${p.slot}`, p.box.x + p.box.w / 2, p.box.y + p.box.h / 2)) cellPaint(p.box, p.rec7 === 1 ? 'safe' : `p${p.slot}`); // [p6-VPF2]
      }
    };
    const rop6MgPaintJigsaw = (snap, vpf2, cellPaint) => { // [P6-UI-03] stand-in only where the set-31 piece art / cancel group did not draw
      const mount = rop6MgMount(ROP6_MG_FORM.jigsaw);
      if (c.debugHud) {
        rop6PpText(`pieces:${snap.placed ?? 0}/${snap.count ?? 0} mode:${snap.mode}`, 640, 84, 26, '#cfe3ff');
      }
      if (!mount) return;
      const board = rop6MgRect(mount, 'm_pnlPuzzleArea');
      if (board && !vpf2.drew('jigsawBg')) cellPaint(board, 'BOARD');
      for (const p of Array.isArray(snap.pieces) ? snap.pieces : []) {
        if (p && !vpf2.drew(`jigsawPiece${p.id}`)) cellPaint({ x: p.x, y: p.y, w: p.w, h: p.h }, p.placed ? 'OK' : `P${p.id}`);
      }
      const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
      if (cc && !vpf2.skip('jigsawCancel', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X');
    };
    const ROP6_MG_PAINTERS = {
      keypad: (snap, vpf2, cellPaint) => rop6MgPaintKeypad('keypad', snap, vpf2, cellPaint),
      passDecode: (snap, vpf2, cellPaint) => rop6MgPaintKeypad('passDecode', snap, vpf2, cellPaint),
      rollNumber: rop6MgPaintRoll,
      dialLock: rop6MgPaintDial,
      scratch: rop6MgPaintScratch,
      lockpick: rop6MgPaintPick,
      jigsaw: rop6MgPaintJigsaw,
    };
    const rop6MgPaint = (snap) => { // [p6-MG] overlay: title + state + one filled+stroked rect per finger target (fills stand-in; geometry device-exact)
      if (!snap) return;
      const game = snap.game;
      // The lockpick crash sound fires in-model via onSfx at the mode-2
      // transition (no paint-side detection any more).
      const vpf2mount = ROP6_MG_FORM[game] ? rop6MgMount(ROP6_MG_FORM[game]) : null; // [p6-VPF2] device art first (cached mount); the overlay below keeps what art misses
      const vpf2 = vpf2mount ? rop6Vpf2PaintMg(game, snap, vpf2mount) : rop6Vpf2Empty; // [p6-VPF2]
      if (c.debugHud) {
        rop6PpText(`MINIGAME ${game} — block ${c.play.block}`, 640, 40, 30, '#ffd479');
      }
      const painter = ROP6_MG_PAINTERS[game];
      if (painter) painter(snap, vpf2, rop6MgCellPaint);
      rop6DsSet('rop6MinigamePaint', `painted:${game}`);
    };
  Object.assign(c, { rop6MgCellPaint, rop6MgPaintKeypad, rop6MgPaintRoll, rop6MgPaintDial, rop6MgPaintScratch, rop6MgPaintPick, rop6MgPaintJigsaw, ROP6_MG_PAINTERS, rop6MgPaint });
}

/**
 * @param {any} deps
 */
export function createRop6MinigamesHost(deps) {
  const c = deps;
  c.liveDrag = null;
  c.pressedPassKey = null;
  c.state = { terminal: null, scratchRaster: null, lastGame: null, wasLive: false, toast: null };
  c.vpf2 = {
    frame: 0,
    dial: { key: null, m: null },
    fx8: { key: null, latched: false, n: 0 },
    ring: { key: null, phase: null, digit: null, ring: 0 },
    scratchCv: new Map(),
    bgChecked: false,
    wantedPrewarm: new Set(),
    prewarmedSets: new Set(),
    prewarmedParks: new Set(),
  };
  installMinigameForms(c);
  installMinigameSnapshot(c);
  installMinigameKeyTaps(c);
  installMinigameWheelTaps(c);
  installMinigameTapAt(c);
  installMinigameLiveHelpers(c);
  installMinigameLiveDown(c);
  installMinigameLiveMoveUp(c);
  installMinigamePublish(c);
  installVpf2Core(c);
  installVpf2Prewarm(c);
  installVpf2Jigsaw(c);
  installVpf2Art(c);
  installVpf2Paint(c);
  installTalentArt(c);
  installShopArt(c);
  installMinigamePaintScreens(c);
  installMinigamePaint(c);
  c.scratchCtrl = createRop6ScratchController({
    snapshot: () => c.rop6MgSnapshot(),
    getRaster: () => c.state.scratchRaster,
    mount: () => c.rop6MgMount(c.ROP6_MG_FORM.scratch),
    rectOf: (mount, name) => c.rop6MgRect(mount, name),
    feed: (action, ...args) => c.rop6MgFeed(action, ...args),
    soundLinked: (formId, name) => c.rop6UiSoundLinked(formId, name),
    paint: () => { const snap = c.rop6MgSnapshot(); if (snap) c.rop6MgPaint(snap); },
    guestInputAllowed: () => c.guestInputAllowed(),
  });
  return c;
}
