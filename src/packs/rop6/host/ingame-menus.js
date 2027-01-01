// @ts-check
/**
 * Pack-6 in-game menus host: the pause menu (rows + mode children), the
 * inventory (form 14 router/show/taps), the choice rows, the HUD finger and
 * the VPF in-game device-art lane (menu rail, options/mission/summary/
 * collection/costume modes, the character portrait).
 *
 * State lives on `hostState.ingame` (menu/menuMode/inven/choice/fieldIdle);
 * the live play/mode/boot/tick refs ride the deps getters.
 */

import { getRoP6Text } from '../core/tables.js';
import { rop6BuildCostumeStoreFromGs, rop6HandleCostumeTapWithPopup, syncRop6FormStack } from './state.js';
import { hasRop6EntryModal, openRop6CostumeTabGuide, openRop6EntryModal } from './entry-modal.js';
import { mountRoP6MenuScreen, ROP6_INGAMEMENU_CHROME_BLOBS, roP6InGameMenuOpenMode, rop6InGameMenuRailPlan } from '../ui/menus.js';
import { roP6SpriteSlots7, roP6MenuRowSteady, roP6MenuChromeSteady } from '../render/spritestate.js';
import { rop6HandleMenuLiveTap, rop6HandleMenuModePreChild, rop6ResolveSaveLoadCorner, rop6ChoiceFillColor, rop6ChoicePlanFor, paintRop6ModeOptionSprites, rop6PaintImageNumber } from '../render/play-overlay.js';
import { roP6ChoiceRows, roP6HitChoice, roP6ChoiceForm, ROP6_CHOICE_ART } from '../ui/dialogue.js';
import { mountRoP6Hud, showRoP6Hud, tapRoP6Hud, stepRoP6Hud, hitsRoP6Hud } from '../ui/hud.js';
import { mountRoP6Inven, showRoP6Inven, tapRoP6Inven, stepRoP6Inven, ROP6_INVEN_FORM_INDEX, invenDetail } from '../ui/inventory-screen.js';
import { routeRoP6CollectionIntent } from '../ui/collection.js';
import { planRoP6MissionPaint, paintRoP6MissionPlan } from '../render/mission-paint.js';
import { planRoP6SummaryPaint, paintRoP6SummaryPlan } from '../render/summary-paint.js';
import { planRoP6CollectionPaint, paintRoP6CollectionPlan, paintRoP6CollectionScrollbar, paintRoP6CollectionModeCounts } from '../render/collection-paint.js';
import { describeRoP6Frame, freshRoP6Fx, paintRoP6Frame } from '../render/sprite.js';
import { planRoP6CostumePaint, paintRoP6CostumePlan } from '../render/costume-paint.js';
import { optionOps } from '../render/options-paint.js';
import {
  rop6PaintHudArt, rop6PaintInvenArt, rop6PaintTalkControls,
  rop6PaintTimerArt,
} from '../render/ui-art-host.js';
import { ROP6_SUMMARY_RECTS, rop6AdjustFormTree } from '../ui/summary.js';
import { mountRoP6TalkextrasForm } from '../ui/talk-extras.js';
import { ROP6_TXT_ANSWER_COLOR, ROP6_TXT_ANSWER_COLOR_SELECTED_BEFORE } from '../render/text-painter.js';
import { roP6SelectRowArt } from './boot.js';
import { withRoP6Clip } from '../render/frame.js';

function installInvenRouter(c) {
  const { canvas, rop6HostState, rop6ItemPopEnsure, rop6PopupOpen, rop6UiSound } = c;
  const rop6InvenArmUse = (intent, stepArmed) => {
    rop6HostState.ingame.invenPref.selected = intent.slot;
    const use = stepArmed(); // -> rop6-inven-use {slot, item, script}
    if (!use || use.type !== 'rop6-inven-use') return { intent: use };
    const r = c.play.invenUse(use.slot, use.script);
    // [p6-CH round 11] H-LX1-3 UI-ARM (T): SetState(7) leg-1 arms
    // [Item+0x29]=1,[0x2a]=slot @0x1aa544-4e (the loop did), then script
    // -1 closes WITHOUT disarming (SetIngameState(0) tail @0x1aa276 —
    // never invenClose() here: that is the leg-0 disarm @0x1aa268-72).
    // A fired script leaves the form open (no close call @0x1aa576).
    canvas.dataset.rop6InvenTap = `use:${use.slot}:${r.fired ?? 'armed'}`;
    // [p6-CH round 12] close-reset: the device re-opens at SetState(2),
    // which clears [0x47a] (@0x1aa342-4a) — drop the stale pref so the
    // next show is ani 2, not 3 (PP wall 1: slot-1 reselect).
    if (use.script === -1) { rop6HostState.ingame.invenPref.selected = -1; return { intent: use, result: { ...r, closed: true } }; }
    return { intent: use, result: r };
  };
  const rop6InvenArmPass = (intent, stepArmed) => {
    rop6HostState.ingame.invenPref.selected = intent.slot;
    const pass = stepArmed(); // -> rop6-inven-pass {slot, item, script, char}
    if (!pass || pass.type !== 'rop6-inven-pass') return { intent: pass };
    const r = c.play.invenPass(pass.slot, pass.script, pass.char); // [p6-AO round 10 step b] the slot feeds [Item+0x28] (@0x15985a-62)
    // [p6-CH round 11] H-LX1-3: PASS shares leg-1 (joins @0x1aa5ac):
    // same arm, script -1 closes without disarming (@0x1aa276 tail).
    canvas.dataset.rop6InvenTap = `pass:${pass.slot}:${r.fired ?? 'armed'}`;
    // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
    // @0x1aa342-4a): stale pref must not reshow as ani 3.
    if (pass.script === -1) { rop6HostState.ingame.invenPref.selected = -1; return { intent: pass, result: { ...r, closed: true } }; }
    return { intent: pass, result: r };
  };
  const rop6InvenMergeFailPopup = (intent, row) => {
    // The merge-fail OnlyText (SET_07 row 13 @0x159a98-0xb6,
    // fire-and-forget) through G1 with the shipped row text.
    const s07 = c.boot.tables?.sheets?.SET_07;
    let text = '';
    try {
      const off = new DataView(s07.rows.buffer, s07.rows.byteOffset, s07.rows.byteLength).getUint32(row * s07.stride, true);
      text = getRoP6Text(c.boot.tables, off);
    } catch { text = ''; }
    rop6PopupOpen({ kind: 'only', text, title: null, short: 0, hideCancel: true });
    canvas.dataset.rop6InvenTap = `add:${intent.from}+${intent.to}:fail-popup`;
  };
  const rop6InvenMergeItemPop = (r) => {
    // [p6-CH round 13] merge-pop show (device SetState(4) @0x1aa2a0:
    // ShowForm<ItemPop> id 15 @0x1aa2bc, StartPop(0) @0x1aa2c4,
    // [0xd4]=1 @0x1aa2ca, [0xce]=queue head @0x1aa2ce-da). Modal over
    // the inven; its _pnlTAll tap (talkextras ROP6_ITEMPOP_CELLS.tap)
    // closes via the itempop-inven leg -> SetState(5) fires [0x4b4]
    // (T @0x1aa28a-9a). Non--1 SET_12 results mirror the [0x4a4] queue
    // head first with extras held on the pop for later hold taps.
    try {
      const s12 = c.boot.tables?.sheets?.SET_12;
      const mdv = new DataView(s12.rows.buffer, s12.rows.byteOffset + r.row * s12.stride, s12.stride);
      const results = [mdv.getInt16(4, true), mdv.getInt16(6, true), mdv.getInt16(8, true)].filter((v) => v !== -1);
      const mres = results[0];
      if (mres !== undefined && rop6ItemPopEnsure(mres, 0) && rop6HostState.overlays.itempop) {
        rop6HostState.overlays.itempop.pop.fromInven = true;
        rop6HostState.overlays.itempop.pop.remainingItems = results.slice(1);
        const mels = rop6HostState.overlays.itempop.mount ? rop6HostState.overlays.itempop.mount.elements || [] : [];
        const mtall = mels.find((el) => el.name === '_pnlTAll');
        const madj = mtall && rop6HostState.overlays.itempop.mount.adj ? rop6HostState.overlays.itempop.mount.adj.get(mtall.offset) : null;
        const mrc = madj || (mtall ? mtall.rect : null);
        canvas.dataset.rop6ItemPopHits = mrc ? `_pnlTAll:${mrc.x},${mrc.y},${mrc.w},${mrc.h}` : 'none';
      }
    } catch { /* expected: a merge-pop show never breaks the merge */ }
  };
  const rop6InvenAdd = (intent) => {
    const r = c.play.invenMerge(intent.from, intent.to);
    if (r.popup && r.popup.row !== undefined) {
      rop6InvenMergeFailPopup(intent, r.popup.row);
    } else if (r.popup && r.popup.itempop) {
      canvas.dataset.rop6InvenTap = `add:${intent.from}+${intent.to}:itempop:${r.mergeScript}`;
      rop6InvenMergeItemPop(r);
    } else if (r.silent) {
      canvas.dataset.rop6InvenTap = `add:${intent.from}+${intent.to}:silent`;
    } else {
      canvas.dataset.rop6InvenTap = `add:${intent.from}+${intent.to}:fired:${r.fired}`;
    }
    return { intent, result: r };
  };
  const rop6InvenCloseTap = (intent, result) => {
    // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
    // @0x1aa342-4a): stale pref must not reshow as ani 3.
    rop6HostState.ingame.invenPref.selected = -1;
    rop6UiSound('inven_press_cancel_btn'); // [p6-AUA] O-11: InvenGame::SetState -> PlayUISoundFx @T 0x1aa516 (row 21, id 457)
    canvas.dataset.rop6InvenTap = 'close';
    return { intent, result };
  };
  const rop6InvenRoute = (intent, st) => {
    if (!intent) return { intent: null };
    if (!c.play) return { intent, refusal: 'rop6-menu-no-play' };
    const stepArmed = () => stepRoP6Inven(st).intent; // the sprite-end lands here (ani.state 6)
    switch (intent.type) {
      case 'rop6-inven-select':
        // [p6-CH round 11] H-LX1-3: select does NOT arm (T SetSelectedItem
        // @0x1a9fa1 carries zero cursor writes, full 304 B scanned) — the
        // arm rides USE/PASS through SetState(7) @0x1aa544-4e.
        rop6HostState.ingame.invenPref.selected = intent.slot;
        canvas.dataset.rop6InvenTap = `select:${intent.slot}`;
        return { intent };
      case 'rop6-inven-option':
        rop6HostState.ingame.invenPref.type = intent.mode;
        canvas.dataset.rop6InvenTap = `option:${intent.mode}`;
        return { intent };
      case 'rop6-inven-use-armed':
        return rop6InvenArmUse(intent, stepArmed);
      case 'rop6-inven-pass-armed':
        return rop6InvenArmPass(intent, stepArmed);
      case 'rop6-inven-add':
        return rop6InvenAdd(intent);
      case 'rop6-inven-gogame': {
        const close = stepArmed(); // -> rop6-inven-close (ani kind 0)
        if (!close || close.type !== 'rop6-inven-close') return { intent: close };
        const r = c.play.invenClose();
        c.rop6SyncForm('inven', false);
        return rop6InvenCloseTap(close, r);
      }
      case 'rop6-inven-close': {
        const r = c.play.invenClose();
        c.rop6SyncForm('inven', false);
        return rop6InvenCloseTap(intent, r);
      }
      case 'rop6-inven-use': {
        const r = c.play.invenUse(intent.slot, intent.script);
        // [p6-CH round 11] H-LX1-3: script -1 closes, arm survives (T tail
        // @0x1aa276); a fired script leaves the form open (@0x1aa576).
        canvas.dataset.rop6InvenTap = `use:${intent.slot}:${r.fired ?? 'armed'}`;
        // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
        // @0x1aa342-4a): stale pref must not reshow as ani 3.
        if (intent.script === -1) { rop6HostState.ingame.invenPref.selected = -1; c.rop6SyncForm('inven', false); return { intent, result: { ...r, closed: true } }; }
        return { intent, result: r };
      }
      case 'rop6-inven-pass': {
        const r = c.play.invenPass(intent.slot, intent.script, intent.char); // [p6-AO round 10 step b] the slot feeds [Item+0x28] (@0x15985a-62)
        // [p6-CH round 11] H-LX1-3: PASS shares leg-1 — same close rule.
        canvas.dataset.rop6InvenTap = `pass:${intent.slot}:${r.fired ?? 'armed'}`;
        // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
        // @0x1aa342-4a): stale pref must not reshow as ani 3.
        if (intent.script === -1) { rop6HostState.ingame.invenPref.selected = -1; c.rop6SyncForm('inven', false); return { intent, result: { ...r, closed: true } }; }
        return { intent, result: r };
      }
      // [p6-AO round 10 step b] the dead `rop6-inven-pass-drag` case is
      // dropped (no emitter in src/ or tests/ — the pass char rides the
      // `rop6-inven-pass` intent from stepRoP6Inven @inven.js:856-861).
      default:
        return { intent };
    }
  };
    // [P6-C03] The select rows the device mounts: the form follows the op100 flag — ShowSelect (T @0x1b563c)
    // mounts form 4 for flag 0 (@0x1b569c), form 5 for flag 1 (@0x1b56ea), none otherwise
    // (dialogue.roP6ChoiceForm) — never answers.length. The rows are the ANCHORED _pnlTAns{n} twins (Sel2
    // (0,175,1350,85)/(0,296,1350,85)), half-open (BeenHit @0x247d64). No form = no rows = every tap misses.
  Object.assign(c, { rop6InvenRoute });
}

function installChoice(c) {
  const { canvas, rop6FetchForm, rop6UiSound } = c;
    const rop6PpChoiceRows = () => {
      const ch = c.play && c.play.published && c.play.published.choice ? c.play.published.choice : null;
      if (!ch || !ch.open) return null;
      const formId = roP6ChoiceForm(ch);
      if (formId === null) return null;
      const f = rop6FetchForm(formId - 1);
      if (!f || f.st !== 'ready' || !f.form) return null;
      try {
        // [p6-VPF] F8: rows tap at the ANCHORED twins (x=0 device band).
        const rows = roP6ChoiceRows(f.form, { formBytes: f.bytes });
        return rows && rows.length ? rows : null;
      } catch { return null; }
    };
    // [P6-C03] CHOICE-01/04: a release over row n is EventSelect::ChangeAnsMot(n) (T @0x1b57b0) through the
    // loop's releaseChoiceRow — an unhighlighted row only HIGHLIGHTS ([+0x31] = n, "select_first_select" s446
    // @0x1b5838), the highlighted row CONFIRMS ([+0x33] = 1, "select_second_select" s450 @0x1b58b2) and the
    // branch fires 24 loop frames later at _sgTalkBack's motion-2 end; a locked select refuses silently
    // (@0x1b57b6-bc). A release over NO row answers nothing: the DOWN hit-test misses and
    // cflUi::ProcessInputEvent_Touch clears the capture (@0x23df7c -> @0x23dfde-e4), so the UP reaches no
    // handler — no state, no sound, no fire (the old row-0 answer was the CHOICE-04 divergence).
    // Native ChangeAnsMot requires CheckAreaTouchTypeState == 3 (release inside the captured element):
    // only a release inside the same row captured at DOWN dispatches releaseChoiceRow.
    const rop6PpChoiceEpochNote = (ch, idx, r) => { // [P6-C03] ChangeAnsMot highlight leg: SAns_idx Show(1) (appear), the old row's Ans Show(1)+ChangeState(1)
      const prev = c.state.choice.epoch && c.state.choice.epoch.start === ch.start ? c.state.choice.epoch : null;
      const ansAt = prev ? { ...prev.ansAt } : {};
      if (Number.isInteger(r.prevHighlighted) && r.prevHighlighted >= 0 && r.prevHighlighted !== idx) ansAt[r.prevHighlighted] = r.frame;
      c.state.choice.epoch = { start: ch.start, sansRow: idx, sansAt: r.frame, ansAt };
    };
    const rop6PpChoiceMiss = (rows, dx, dy) => {
      canvas.dataset.rop6Choice = `miss:${Math.round(dx)},${Math.round(dy)}${rows ? '' : ':no-rows'}`;
      canvas.dataset.rop6ChoiceSfx = '';
      return null;
    };
    const rop6PpAnswerChoiceAt = (dx, dy) => {
      const play = c.play;
      const ch = play && play.published && play.published.choice ? play.published.choice : null;
      const rows = rop6PpChoiceRows();
      const idx = rows ? roP6HitChoice(rows, dx, dy) : null;
      const cap = c.state.choice.capture;
      c.state.choice.capture = null;
      const validCapture = cap && ch && cap.start === ch.start && cap.row !== null && cap.row === idx;
      if (idx == null || !validCapture) return rop6PpChoiceMiss(rows, dx, dy);
      const branch = ch && Array.isArray(ch.answers) && ch.answers[idx] ? ch.answers[idx].branch : '?';
      const r = play.releaseChoiceRow(idx);
      if (r && r.sfx) rop6UiSound(r.sfx);
      canvas.dataset.rop6ChoiceSfx = r && r.sfx ? r.sfx : '';
      canvas.dataset.rop6Choice = `${idx}:hit:${branch}:${r && r.leg ? r.leg : String((r && r.verb) || 'no-verb')}`;
      if (r && r.leg === 'highlight' && ch) rop6PpChoiceEpochNote(ch, idx, r);
      return r;
    };
    // [p6-PP] H8: production play openers. The device's z: the talk window
    // (form 2, fullscreen) eats every tap during dialogue, so HUD twins
    // live only at the exploration frontier (no waits, scene live, field
    // shown and idle-stable); the select/QTE stay modal. MenuBut (mot 4)
    // opens the in-game menu, ItemBut (mot 0) the inventory; cancel
    // closes; submenu rows open their mode through AX's router module
    // entry (the same roP6InGameMenuOpenMode QA's shell verb calls) and
    // the mode child takes taps until a close returns to the rows
    // (device InGameMenu::__ChangeMode @0x178b20 + parent-owned close). Save/Load
    // has NO opener: the device's twins are hidden with no shower (AZ
    // re-read @menus.js:280).
    // [p6-VPF] VPF3: surface-local guest ticks (1 tick = 1 rop6TkTickBody
    // execution = 1 device ProcessTick pump @0x246e14). Each surface opens
    // fresh (cut 0, like a fresh ChangeState on device); local = global -
    // openedAt. (The VPF1 tapped/touched history evaporated: ProcessTick
    // auto-advances every visible sprite to state 1 without taps.)
    const rop6VpfTickFor = (surface) => Math.max(0, c.tkRun - (c.vpfOpenedAt[surface] ?? 0));
    const rop6VpfTickNote = () => {
      canvas.dataset.rop6VpfTick = `g:${c.tkRun} menu@${c.vpfOpenedAt.menu} mode@${c.vpfOpenedAt.mode} choice@${c.vpfOpenedAt.choice} backlog@${c.vpfOpenedAt.backlog} title@${c.vpfOpenedAt.title ?? 0} hud@${c.vpfOpenedAt.hud ?? 0}`;
    };
    // [p6-PERF] PH-08: the form mount (a full element walk) is pure in the
    // fetched form object, so it is built once per form and reused across
    // ticks AND taps; the show (live slots/selection) still runs per call.
  Object.assign(c, { rop6PpChoiceRows, rop6PpChoiceMiss, rop6PpChoiceEpochNote, rop6PpAnswerChoiceAt, rop6VpfTickFor, rop6VpfTickNote });
}

function installHud(c) {
  const { assetsHost, canvas, rop6FetchForm, rop6HostState, rop6TalkAutoToggle, rop6TalkTap, rop6UiSound } = c;
    const rop6PpInvenMountFor = (f) => {
      if (c.invenMountCache.form !== f.form || c.invenMountCache.info !== assetsHost.infoBytes) {
        c.invenMountCache = { form: f.form, info: assetsHost.infoBytes, mount: mountRoP6Inven(f.form, f.bytes, assetsHost.infoBytes) };
      }
      return c.invenMountCache.mount;
    };
    const rop6PpHudShow = () => {
      const f = rop6FetchForm(0);
      if (!c.play || f.st !== 'ready' || !assetsHost.infoBytes) return null;
      const mount = mountRoP6Hud(f.form, f.bytes, assetsHost.infoBytes);
      if (!mount || mount.refusal) return null;
      try {
        return showRoP6Hud({ mount, ...c.play.hudInputs(), mot: c.play.menuState().mot, tables: c.boot?.tables ?? null });
      } catch { return null; }
    };
    const rop6PpHudPublishHits = (st) => {
      // [p6-PP] H8: the frontier finger reads the twin rects (new key —
      // published on every frontier tap, hit or miss, so the driver taps
      // device-exact twins, never guessed points).
      try {
        canvas.dataset.rop6HudHits = (st && !st.refusal && Array.isArray(st.hits))
          ? st.hits.slice(0, 12).map((h) => `${h.name || h.role || '?'}:${h.x},${h.y},${h.w},${h.h}`).join(';') : 'none';
      } catch { canvas.dataset.rop6HudHits = 'none'; }
    };
    const rop6PpHudToggleSound = () => {
      // [p6-ING] G4: ChangeItemToggleBut @0x1af2c5 tails PlayUISoundFx
      // @0x18e774 with `ingame_press_item_tog_btn` (SET_03 row 8, id 446)
      // on EVERY tap — no item gate, with or without items held.
      try {
        const tg = c.titleHosts.audio.playUISound('ingame_press_item_tog_btn');
        rop6HostState.overlays.ingSounds += 1;
        canvas.dataset.rop6HudSound = `${rop6HostState.overlays.ingSounds}:${tg.op}:ingame_press_item_tog_btn${Number.isInteger(tg.id) ? `:${tg.id}` : ''}`;
      } catch { canvas.dataset.rop6HudSound = 'refused'; }
    };
    const rop6PpHudMotClose = (mot) => {
      const st2 = rop6PpHudShow();
      if (!st2 || st2.refusal) return;
      let s2 = null;
      try { s2 = stepRoP6Hud(st2); } catch { s2 = null; }
      if (!s2 || !s2.intent || s2.intent.type !== 'rop6-hud-close') return;
      let closed = null;
      try { closed = c.play.closeIngameMenu(); } catch { closed = null; }
      if (closed && closed.state === 4) c.rop6PpMenuOpen();
      else if (closed && closed.state === 2) c.rop6PpInvenOpen(1);
      canvas.dataset.rop6HudTap = `mot${mot}:${closed ? `state${closed.state ?? 'x'}${closed.fired != null ? `:fired${closed.fired}` : ''}` : 'close-threw'}`;
    };
    const rop6PpHudTapAt = (dx, dy) => {
      const st = rop6PpHudShow();
      rop6PpHudPublishHits(st);
      if (!st || st.refusal || !Array.isArray(st.hits)) return null;
      const hit = [...st.hits].reverse().find((h) => dx >= h.x && dx < h.x + h.w && dy >= h.y && dy < h.y + h.h);
      if (!hit) return null;
      let t = null;
      try { t = tapRoP6Hud(st, dx, dy); } catch { return null; }
      const it = t ? t.intent : null;
      try {
        if (it && it.type === 'rop6-hud-mot') c.play.openIngameMenu(it.mot);
        else if (it && it.type === 'rop6-hud-toggle') {
          c.play.setItemUseFlag(it.open ? 0 : 1);
          rop6PpHudToggleSound();
        }
      } catch { /* expected: arm refused, fall through unrouted */ }
      // [p6-AUA] IngameGame::SetIngameCloseMot(mot) T @0x1af37c ends in PlayUISoundFx: mot 0 "ingame_press_inven_btn" @T 0x1af474,
      // 2 "ingame_press_talk_btn" @T 0x1af4de, 4 "ingame_press_menu_btn" @T 0x1af45a; ChangeItemToggleBut (both legs) plays
      // "ingame_press_item_tog_btn" @T 0x1af312.
      if (it && it.type === 'rop6-hud-mot') rop6UiSound({ 0: 'ingame_press_inven_btn', 2: 'ingame_press_talk_btn', 4: 'ingame_press_menu_btn' }[it.mot]);
      canvas.dataset.rop6HudTap = it ? it.type : 'none';
      if (it && it.type === 'rop6-hud-mot') rop6PpHudMotClose(it.mot);
      return hit.name || hit.role;
    };
    const rop6PpTalkTapAt = (dx, dy) => {
      // [P6-UI-09] BackLog 29 is the topmost form while open: the talk strip
      // beneath it must not answer (the old lane let a backlog tap also hit
      // Skip and trap the player).
      if (rop6HostState.overlays.backlog.screen) return 'backlog';
      // rop6TalkTap applies the skip/backlog verbs itself (setSkip(1) +
      // the mono leg, openBacklog + the form-29 mount); the host only
      // collapses the auto sprite-end into the toggle. A pending mount
      // advances (the prefetch below arms it at play entry).
      // [p6-PP] H5: the talk finger reads the shown cell rects (new key —
      // published on every talk tap so the driver strikes real cells).
      try {
        const tm6 = rop6HostState.overlays.talk && rop6HostState.overlays.talk.mount ? rop6HostState.overlays.talk.mount : null;
        const els6 = tm6 && Array.isArray(tm6.elements) ? tm6.elements.filter((el) => (tm6.shown || []).includes(el.name)) : [];
        // The engine hit-tests ANCHORED rects (fnUiAdjustAreaByAnchor
        // @0x1b387c), so the publish reads the mount's adj map first —
        // authored rects would mislead the finger (roP6TalkextrasCell).
        canvas.dataset.rop6TalkHits = els6.length ? els6.slice(0, 12).map((el) => {
          const a6 = tm6.adj ? tm6.adj.get(el.offset) : null;
          const r6 = a6 || el.rect;
          return r6 ? `${el.name}:${r6.x},${r6.y},${r6.w},${r6.h}` : null;
        }).filter(Boolean).join(';') || 'none' : 'none';
      } catch { canvas.dataset.rop6TalkHits = 'none'; }
      let out = null;
      try { out = rop6TalkTap(dx, dy); } catch { return 'tap'; }
      if (!out || out.refusal) return 'tap';
      if (out.k === 'talk-backlog') {
        canvas.dataset.rop6TalkTap = 'backlog';
        return 'cell';
      }
      if (out.k === 'talk-skip') {
        canvas.dataset.rop6TalkTap = `skip:${c.play.published && c.play.published.skip ? 'on' : 'off'}`;
        return 'cell';
      }
      if (out.k === 'talk-auto') {
        try { rop6TalkAutoToggle(); } catch { /* expected: auto refused */ }
        canvas.dataset.rop6TalkTap = `auto:${c.play.published && c.play.published.auto ? 'on' : 'off'}`;
        return 'cell';
      }
      return 'tap';
    };
  Object.assign(c, { rop6PpInvenMountFor, rop6PpHudShow, rop6PpHudPublishHits, rop6PpHudToggleSound, rop6PpHudMotClose, rop6PpHudTapAt, rop6PpTalkTapAt });
}

function installMenuOpen(c) {
  const { canvas, rop6DrainSaveLoadConfirm, rop6FetchForm, rop6HostState, rop6PopupMountReady, rop6UiSound, rop6UiSoundLinked } = c;
  const rop6PpMenuMount = (f) => {
    rop6HostState.ingame.menu = {
      screen: mountRoP6MenuScreen(f.form, {
        formBytes: f.bytes,
        createArg: c.play && typeof c.play.menuCreateArg === 'function' ? c.play.menuCreateArg() : 0,
      }),
    }; // [p6-VPF] F2: rows tap ANCHORED
    // [p6-VPF] F2: the blob's 7 state slots per row/chrome sprite for
    // the art lane (roP6SpriteSlots7); steady = slot 1 everywhere (VPF3).
    rop6HostState.ingame.menu.slots = new Map();
    for (const r of rop6HostState.ingame.menu.screen.rows) {
      for (const off of [r.offAct, r.offNoAct, r.offSel]) {
        if (Number.isInteger(off) && !rop6HostState.ingame.menu.slots.has(off)) {
          try { rop6HostState.ingame.menu.slots.set(off, roP6SpriteSlots7(f.bytes, off)); } catch { /* expected: unreadable sprite refuses at paint */ }
        }
      }
    }
    for (const off of [ROP6_INGAMEMENU_CHROME_BLOBS.bg, ROP6_INGAMEMENU_CHROME_BLOBS.cancelArt, ROP6_INGAMEMENU_CHROME_BLOBS.saveArt, ROP6_INGAMEMENU_CHROME_BLOBS.loadArt]) {
      try { rop6HostState.ingame.menu.slots.set(off, roP6SpriteSlots7(f.bytes, off)); } catch { /* expected: unreadable sprite refuses at paint */ }
    }
    c.vpfOpenedAt.menu = c.tkRun; // [p6-VPF] VPF3: the menu's loops open fresh (cut 0)
    c.menuActive = rop6HostState.ingame.menu.screen.menu ? rop6HostState.ingame.menu.screen.menu.curMode : 0;
    c.menuArtSt = 'loading';
    canvas.dataset.rop6MenuArt = 'loading';
  };
  const rop6PpMenuPublishHits = () => {
    // [p6-PP] H8: the menu finger reads the row + Cancel rects (new key).
    try {
      const rs6 = rop6HostState.ingame.menu.screen.rows.map((r) => `row${r.index}:${r.rect.x},${r.rect.y},${r.rect.w},${r.rect.h}`);
      const cc6 = rop6HostState.ingame.menu.screen.cancel;
      canvas.dataset.rop6MenuHits = [...rs6, cc6 ? `cancel:${cc6.rect.x},${cc6.rect.y},${cc6.rect.w},${cc6.rect.h}` : 'cancel-absent'].join(';');
    } catch { canvas.dataset.rop6MenuHits = 'none'; }
  };
  const rop6PpMenuOpen = () => {
    const f = rop6FetchForm(16); // form 17 = InGameMenu
    // [P6-UI-07/32] pre-warm the CommonPop mount the Pause Load confirm opens;
    // a cold mount must queue (never fall through to play-overlay's load:direct).
    rop6PopupMountReady();
    rop6FetchForm(2);
    // [p6-PP] H8: the device's __Init creates all five sub-menus up front
    // (@0x178db0-@0x178df8); the port pre-warms their streams here so a
    // row tap mounts instead of refusing form-missing.
    for (const fi of [17, 18, 19, 20, 21]) { try { rop6FetchForm(fi); } catch { /* expected: pre-warm never breaks the open */ } }
    if (f.st !== 'ready' || !f.form) { canvas.dataset.rop6MenuScreen = 'blobs-pending'; return null; }
    try {
      rop6PpMenuMount(f);
    } catch { rop6HostState.ingame.menu = null; return null; }
    // rop6MenuScreen, not rop6Menu: the frame pump owns rop6Menu (the
    // close-mode byte, written every frame).
    canvas.dataset.rop6MenuScreen = `open:${rop6HostState.ingame.menu.screen.rows.length}`;
    rop6PpMenuPublishHits();
    c.rop6SyncForm('pause-menu', true, { kind: 'InGameMenu' });
    rop6DrainSaveLoadConfirm(); // [P6-UI-32] an escape/queued confirm opens as soon as form 3 is warm
    return rop6HostState.ingame.menu;
  };
  const rop6PpMenuTapAt = (dx, dy) => {
    if (!rop6HostState.ingame.menu) return;
    // [p6-PP] H8: a mode child takes taps until a close returns to rows.
    if (rop6HostState.ingame.menuMode) { c.rop6PpMenuModeTapAt(dx, dy); return; }
    try {
      const tap = rop6HandleMenuLiveTap({
        menuWrap: rop6HostState.ingame.menu,
        dx,
        dy,
        collectionOpen: false,
        onModeSelect: (rowMode, t) => {
          if (t?.change?.changed) rop6UiSound(t.change.sound || 'ingame_menu_left_tab');
          c.rop6PpMenuOpenMode(rowMode);
        },
        onCancelTap: () => {
          rop6UiSoundLinked(16, 'm_pnlTouch_CancelBtn');
        },
        onSaveLoadTap: (kind) => {
          rop6UiSoundLinked(16, kind === 'save' ? 'm_pnlTouch_SaveBtn' : 'm_pnlTouch_LoadBtn');
        },
        onChildTap: () => {},
      });
      if (tap.kind === 'none' || tap.kind === 'base') {
        canvas.dataset.rop6MenuRow = `miss:${tap.hit ?? 'none'}`;
      }
    } catch { /* expected: live tap never breaks menu */ }
  };
  // [p6-PP] H8: the submenu mode child. Open runs AX's router module
  // entry (the row->mode pairing is the modules' orderJoin,
  // menus.js:23); a refusal stays on the rows BY NAME (mode 0
  // unavailable, form pending, pool missing). Mode taps mirror the hub
  // legs for the same screens; the menu Cancel band backs out of the
  // mode (parent-owned close) while the mode's own close twin does
  // the same.
  const rop6FlushDirtyPauseOptions = () => {
    const modeState = rop6HostState.ingame.menuMode;
    if (!modeState || modeState.driver !== 'OptionMenu') return false;
    const inner = modeState.screen?.screen;
    const scr = inner && typeof inner.bytes === 'function' && typeof modeState.screen?.bytes !== 'function' ? inner : modeState.screen;
    const isDirty = typeof scr?.dirty === 'function' ? scr.dirty() : Boolean(scr?.dirty);
    if (isDirty && c.play && typeof c.play.saveOpt === 'function') {
      try { c.play.saveOpt(scr.bytes()); } catch { /* expected: storage failure never blocks close */ }
      return true;
    }
    return false;
  };
  const rop6PpMenuModeClose = () => {
    rop6FlushDirtyPauseOptions();
    rop6HostState.ingame.menuMode = null;
    canvas.dataset.rop6MenuMode = '';
    canvas.dataset.rop6MenuModeTap = '';
    canvas.dataset.rop6MenuModeRefused = '';
    c.rop6SyncForm('pause-mode', false);
    if (rop6HostState.ingame.menu) canvas.dataset.rop6MenuScreen = `open:${rop6HostState.ingame.menu.screen.rows.length}`;
  };
  Object.assign(c, { rop6PpMenuMount, rop6PpMenuPublishHits, rop6PpMenuOpen, rop6PpMenuTapAt, rop6PpMenuModeClose, rop6FlushDirtyPauseOptions, flushDirtyOptions: rop6FlushDirtyPauseOptions });
}

/**
 * Map a pause menu mode to its first-entry guide kind.
 * The costume guide applies only while the character screen shows the costume tab.
 * @param {any} menuMode
 * @returns {string|null}
 */
export function rop6PauseModeGuideKind(menuMode) {
  if (menuMode?.driver === 'CollectionMenu') return 'collection';
  if (menuMode?.driver === 'MissionMenu') return 'mission';
  if (menuMode?.driver === 'CharacterMenu' && menuMode.screen?.mode === 1) return 'costume';
  return null;
}

/**
 * @param {any} c
 */
function installMenuRouter(c) {
  const { assetsHost, canvas, patchPolicy, rop6AttachCostumeCatalog, rop6CeFeedSlmNames, rop6CeMissionLocationText, rop6CouponNetEnsure, rop6FetchForm, rop6HostState, rop6PopupMountReady } = c;
  // [p6-PP] H8: the production router call. The shell verb
  // (shell._rop6Router.openMode) installs only under ?inspect=1, so the
  // production finger mirrors its deps assembly (H-AX8 @app.js:26438)
  // and calls the same AX module entry with the same inputs — one
  // module path for QA and the player. If AX re-shapes deps(), mirror
  // the change here (see HANDOFFS in PP-production-path.md).
  const rop6PpMenuRouterDeps = () => {
    const d = c.play.surfaceDeps();
    const loc = rop6CeMissionLocationText();
    rop6PopupMountReady();
    if (c.play && typeof c.play.costumeCatalogForPaint === 'function' && !c.play.costumeCatalogForPaint()) rop6AttachCostumeCatalog();
    const f20 = rop6FetchForm(19);
    const f22 = rop6FetchForm(21); // Form 22 OptionMenu bytes (ui/menus.js reads deps.optionFormBytes)
    const cosStore = rop6BuildCostumeStoreFromGs(c.boot.gameSwitch, d.costume?.charCount ?? 1);
    const catalog = c.play && typeof c.play.costumeCatalogForPaint === 'function' ? c.play.costumeCatalogForPaint() : (d.costume?.catalog ?? null);
    return {
      ...d,
      patchPolicy,
      mission: { ...(d.mission ?? {}), ...(loc ? { locationText: loc } : {}) },
      costume: {
        mode: 0, // pause CharacterMenu opens in the Info tab
        ...(d.costume ?? {}),
        store: cosStore,
        catalog,
        tables: c.boot.tables,
        formBytes: f20.st === 'ready' ? f20.bytes : null,
        net: rop6CouponNetEnsure(),
        popupMount: rop6HostState.overlays.popupMount,
        patchPolicy,
      },
      optionFormBytes: f22.st === 'ready' ? f22.bytes : null,
      infoBytes: assetsHost?.infoBytes ?? null,
      forms: (id) => { const f = rop6FetchForm(id - 1); return f.st === 'ready' ? f.form : null; },
    };
  };
  const rop6PpMenuModeHitsSummary = () => {
    const rc = ROP6_SUMMARY_RECTS;
    return [...rc.tabs.map((r, i) => `tab${i}:${r.x},${r.y},${r.w},${r.h}`),
      `prev:${rc.scrollPrev.x},${rc.scrollPrev.y},${rc.scrollPrev.w},${rc.scrollPrev.h}`,
      `next:${rc.scrollNext.x},${rc.scrollNext.y},${rc.scrollNext.w},${rc.scrollNext.h}`,
      `cancel:${rc.cancel.x},${rc.cancel.y},${rc.cancel.w},${rc.cancel.h}`].join(';');
  };
  const rop6PpMenuModeHitsCharacter = (screen) => {
    const bands = [];
    for (const part of [0, 1]) {
      for (const b of screen.rowBands(part)) bands.push(`p${part}r${b.row}:${b.left},${b.y},${b.right - b.left},${b.h}`);
    }
    return [...bands, 'cancel:64,53'].join(';');
  };
  const ROP6_MENU_MODE_HITS = {
    MissionMenu: (screen) => `badge:${screen.badge ?? 0}`,
    SummaryMenu: () => rop6PpMenuModeHitsSummary(),
    CharacterMenu: (screen) => rop6PpMenuModeHitsCharacter(screen),
    CollectionMenu: () => 'mode:915,396;row:29,209;cancel:10,10', // Form 21, the same mount as the hub: CC's hub-proven cells.
    OptionMenu: () => 'tab:482,43;row:640,400;cancel:64,53', // Form 22, the same mount as the hub: B4's hub-proven cells.
  };
  const rop6PpMenuPublishModeHits = (out) => {
    try {
      canvas.dataset.rop6MenuMode = `${out.driver}:${out.formId}`;
      const hits = ROP6_MENU_MODE_HITS[out.driver];
      if (hits) canvas.dataset.rop6MenuModeHits = hits(out.screen);
    } catch { /* expected: the record never breaks the open */ }
  };
  const rop6PpMenuOpenMode = (row) => {
    if (hasRop6EntryModal(rop6HostState)) return { refusal: 'rop6-entry-guide-active' };
    let out = null;
    try {
      rop6CeFeedSlmNames();
      out = roP6InGameMenuOpenMode(row, rop6PpMenuRouterDeps());
      canvas.dataset.rop6Router = out.refusal ? `refused:${String(out.refusal).slice(0, 60)}` : `mode:${out.mode}:${out.driver}`;
    } catch (err) {
      canvas.dataset.rop6MenuRow = `row${row}:threw:${String((err && err.message) || err).slice(0, 120)}`;
      canvas.dataset.rop6MenuModeRefused = String((err && err.stack) || err).split('\n').slice(0, 3).join(' | ').slice(0, 200);
      return null;
    }
    if (!out || out.refusal || !out.screen) {
      canvas.dataset.rop6MenuRow = `row${row}:refused:${String((out && out.refusal) || 'no-screen').slice(0, 60)}`;
      return null;
    }
    if (typeof c.rop6FlushDirtyPauseOptions === 'function') c.rop6FlushDirtyPauseOptions();
    rop6HostState.ingame.menuMode = { row, driver: out.driver, screen: out.screen };
    c.menuArtSt = 'loading'; // [p6-VPF] F3: the mode's art lane restarts (the judge polls off 'loading')
    canvas.dataset.rop6MenuArt = 'loading';
    c.vpfOpenedAt.mode = c.tkRun; // [p6-VPF] VPF3: the mode's loops open fresh (cut 0)
    c.menuActive = row;
    canvas.dataset.rop6MenuRow = `row${row}:mode:${out.driver}`;
    c.rop6SyncForm('pause-mode', true, { kind: out.driver });
    rop6PpMenuPublishModeHits(out);
    // Form 36 first-entry guide for this pause visit when the mode carries one.
    const guideKind = rop6PauseModeGuideKind(rop6HostState.ingame.menuMode);
    if (guideKind) {
      openRop6EntryModal(
        rop6HostState,
        canvas,
        c.boot?.tables ?? null,
        c.play,
        guideKind,
        rop6HostState.ingame.menuMode,
      );
    }
    return rop6HostState.ingame.menuMode;
  };
  Object.assign(c, { rop6PpMenuRouterDeps, rop6PpMenuModeHitsSummary, rop6PpMenuModeHitsCharacter, ROP6_MENU_MODE_HITS, rop6PpMenuOpenMode });
}

function installMenuModeTap(c) {
  const { canvas, rop6ApplyOptionIntent, rop6CollectionHosts, rop6CollectionSound, rop6CostumeSound, rop6EnterMainMenu, rop6HostState, rop6PopupOpen, rop6PpMenuModeClose, rop6PpMenuOpenMode, rop6SummarySound, rop6UiSound, rop6UiSoundLinked } = c;
    const rop6PpMenuModeTapMission = (scr, dx, dy) => {
      const t = scr.tap(dx, dy);
      canvas.dataset.rop6MenuModeTap = t ? t.intent : 'none';
    };
    const rop6PpMenuModeTapSummary = (scr, dx, dy) => {
      const t = scr.tap(dx, dy);
      rop6SummarySound(t); // [p6-AUA] O-11: same form-19 twin sounds in the pause menu
      canvas.dataset.rop6MenuModeTap = (t && (t.cell || t.kind)) || 'none';
      if (t && t.kind === 'close') rop6PpMenuModeClose();
    };
    const rop6PpMenuModeTapCharacter = (scr, dx, dy) => {
      const t = rop6HandleCostumeTapWithPopup(scr, dx, dy, {
        gs: c.boot.gameSwitch,
        onSound: rop6CostumeSound,
        onClose: rop6PpMenuModeClose,
        onDataset: (tapVal) => { canvas.dataset.rop6MenuModeTap = tapVal; },
      });
      if (rop6HostState.ingame.menuMode?.screen === scr) {
        openRop6CostumeTabGuide(
          rop6HostState,
          canvas,
          c.boot?.tables ?? null,
          c.play,
          rop6HostState.ingame.menuMode,
          t,
        );
      }
    };
    const rop6PpMenuModeTapCollectionRoute = (scr, intent) => {
      if (intent.kind === 'none') return;
      // Route every non-none intent (including cancel -> audio.restoreBgm() and trophy claim -> medal popup).
      try {
        const pr = routeRoP6CollectionIntent(scr, intent, rop6CollectionHosts());
        if (pr && typeof pr.then === 'function') {
          pr.then((o) => {
            if (o && o.refusal) canvas.dataset.rop6MenuModeRefused = String(o.refusal).slice(0, 60);
            if (o && o.medal) {
              canvas.dataset.rop6MenuModeTap = `medal:${o.medal.id}:${o.medal.grade}`;
              rop6PopupOpen({ kind: 'medal', grade: o.medal.grade, small: o.medal.body, curPoint: Number(c.rop6CiCash?.() ?? 0), title: o.medal.title, short: 0, hideCancel: false });
            }
          }).catch((err) => { canvas.dataset.rop6MenuModeRefused = String((err && err.message) || err).slice(0, 60); });
        }
      } catch (err) {
        canvas.dataset.rop6MenuModeRefused = String((err && err.message) || err).slice(0, 60);
      }
    };
    const rop6PpMenuModeTapCollection = (scr, dx, dy) => {
      const cands = scr.state.artOpen
        ? [scr.tapArtwork(dx, dy)]
        : [scr.tapRow(dx, dy), scr.tapTab(dx, dy), scr.tapMode(dx, dy), scr.tapCancel(dx, dy)];
      const intent = cands.find((cand) => cand && cand.kind !== 'none')
        ?? cands.find((cand) => cand && cand.kind === 'none' && cand.why !== 'hit-elsewhere')
        ?? { kind: 'none', why: 'hit-elsewhere' };
      canvas.dataset.rop6MenuModeTap = intent.kind === 'none' ? `none:${intent.why ?? ''}` : `${intent.kind}:${intent.id ?? intent.mode ?? ''}`;
      rop6CollectionSound(intent); // [p6-AUA] O-11: same tab/mode/cancel sounds in the pause menu
      rop6PpMenuModeTapCollectionRoute(scr, intent);
      if (intent.kind === 'cancel') rop6PpMenuModeClose();
    };
    const rop6PpMenuModeTapOptions = (scr, dx, dy) => {
      // The H-CE1 adaptor returns {hit, intents} (menus.js:429), not
      // the bare intents array the standalone screen taps to.
      const t = scr.tap(dx, dy);
      const intents = Array.isArray(t) ? t : ((t && t.intents) || []);
      let closed = false;
      let exitMain = false;
      for (const it of intents) {
        const r = rop6ApplyOptionIntent(it, scr);
        if (r && r.closed) closed = true;
        if (r && r.exitMain) exitMain = true;
      }
      if (exitMain) {
        rop6PpMenuModeClose();
        rop6HostState.ingame.menu = null;
        c.rop6SyncForm('pause-menu', false);
        canvas.dataset.rop6MenuScreen = 'closed';
        canvas.dataset.rop6MenuModeTap = 'exit-main';
        rop6EnterMainMenu();
      } else {
        canvas.dataset.rop6MenuModeTap = intents.map((it) => it.type).join('+') || 'miss';
        if (closed) rop6PpMenuModeClose();
      }
    };
    const ROP6_MENU_MODE_TAP = {
      MissionMenu: rop6PpMenuModeTapMission,
      SummaryMenu: rop6PpMenuModeTapSummary,
      CharacterMenu: rop6PpMenuModeTapCharacter,
      CollectionMenu: rop6PpMenuModeTapCollection,
      OptionMenu: rop6PpMenuModeTapOptions,
    };
    const rop6PpMenuModeTapAt = (dx, dy) => {
      if (hasRop6EntryModal(rop6HostState)) return;
      const m = rop6HostState.ingame.menuMode;
      if (!m) return;
      const scr = m.screen;
      const handled = rop6HandleMenuModePreChild({
        menuWrap: rop6HostState.ingame.menu,
        modeState: m,
        dx,
        dy,
        onModeClose: rop6PpMenuModeClose,
        onModeOpen: rop6PpMenuOpenMode,
        onRowSound: (snd) => rop6UiSound(snd),
        onSaveLoadSound: (kind) => rop6UiSoundLinked(16, kind === 'save' ? 'm_pnlTouch_SaveBtn' : 'm_pnlTouch_LoadBtn'),
      });
      if (handled) return;
      try {
        const tap = ROP6_MENU_MODE_TAP[m.driver];
        if (tap) tap(scr, dx, dy);
      } catch { /* expected: a mode tap never breaks the menu */ }
    };
    // [p6-PP] H8: the production inventory (form 14). Opens on the HUD
    // ItemBut close (state 2 = USE type); taps + the sprite-end step run
    // through the SAME rop6InvenRoute the shell drives (select/use/pass/
    // merge/close), so a finger and QA share every leg.
    // [p6-PP] H8 round 11: the inventory finger key — slots as live
    // thirds over _pnlTDrag + origin (zone = row*3+col per
    // GetItemZoneIdx @0x1589f0); filled slots carry their item id as
    // slot{N}i{item} so the driver arms the right one.
  Object.assign(c, { rop6PpMenuModeTapAt });
}

function installInven(c) {
  const { assetsHost, canvas, rop6FetchForm, rop6HostState, rop6InvenRoute, rop6LeaveInvenOnFire, rop6PpInvenMountFor, rop6UiSound } = c;
    const rop6PpInvenSlotHits = (st, base) => {
      const z = st && st.mount && st.mount.cells ? st.mount.cells._pnlTDrag : null;
      if (!z || !st.origin || !Number.isInteger(st.origin.x)) return;
      const zx = z.x + st.origin.x, zy = z.y + st.origin.y;
      const cw = Math.trunc(z.w / 3), ch = Math.trunc(z.h / 3);
      if (!(cw > 0 && ch > 0)) return;
      for (let i = 0; i < 9; i += 1) {
        const item = st.rows && st.rows[i] && Number.isInteger(st.rows[i].item) ? st.rows[i].item : -1;
        if (item === -1) continue;
        const col = i % 3, row = (i / 3) | 0;
        base.push(`slot${i}i${item}:${zx + col * cw},${zy + row * ch},${col < 2 ? cw : z.w - col * cw},${row < 2 ? ch : z.h - row * ch}`);
      }
    };
    const rop6PpInvenHitsPublish = (st) => {
      try {
        const base = (st && Array.isArray(st.hits) ? st.hits.slice(0, 16) : []).map((h) => `${h.name || h.role || '?'}:${h.x},${h.y},${h.w},${h.h}`);
        rop6PpInvenSlotHits(st, base);
        canvas.dataset.rop6InvenHits = base.join(';') || 'none';
      } catch { canvas.dataset.rop6InvenHits = 'none'; }
    };
    const rop6PpInvenShow = (type) => {
      const f = rop6FetchForm(ROP6_INVEN_FORM_INDEX);
      if (!c.play || f.st !== 'ready' || !assetsHost.infoBytes) return null;
      const mount = rop6PpInvenMountFor(f);
      if (!mount || mount.refusal) return null;
      const ist = c.play.itemState();
      try {
        return showRoP6Inven({
          mount, tables: c.boot.tables, slots: ist.slots,
          selected: rop6HostState.ingame.invenPref.selected, type: type ?? rop6HostState.ingame.invenPref.type,
          passCount: ist.pass.count, passChars: ist.pass.chars,
        });
      } catch { return null; }
    };
    const rop6PpInvenOpen = (type) => {
      const st = rop6PpInvenShow(type);
      if (!st || st.refusal) { canvas.dataset.rop6Inven = 'blobs-pending'; return null; }
      rop6HostState.ingame.inven = { type: st.type };
      canvas.dataset.rop6Inven = `shown:${st.rows.filter((r) => r.item !== -1).length}`;
      // [p6-PP] H8: the inventory finger reads the slot + close rects (new key).
      rop6PpInvenHitsPublish(st);
      return st;
    };
    const rop6PpInvenTapAt = (dx, dy) => {
      if (!rop6HostState.ingame.inven) return;
      const st = rop6PpInvenShow(rop6HostState.ingame.inven.type);
      if (!st || st.refusal) return;
      let t = null;
      try { t = tapRoP6Inven(st, dx, dy); } catch { return; }
      // [p6-AUA] inventory sounds: UseItem / PassItem / AddItem each END in PlayUISoundFx("inven_press_uap_btn") (tails
      // @T 0x1aa74e / 0x1aa6e8 / 0x1aa8e2); a slot pick that changes the selection plays "inven_press_item_slot"
      // (_pnlTItemDrag__OnKeypress @T 0x1aacd6). The close button's "inven_press_cancel_btn" (SetState @T 0x1aa516) is open.
      {
        const ty = t && t.intent ? t.intent.type : null;
        if (ty === 'rop6-inven-select') rop6UiSound('inven_press_item_slot');
        else if (ty === 'rop6-inven-use-armed' || ty === 'rop6-inven-pass-armed' || ty === 'rop6-inven-add') rop6UiSound('inven_press_uap_btn');
      }
      if (t && t.intent && t.intent.type === 'rop6-inven-select') {
        rop6HostState.ingame.invenPref.selected = t.intent.slot;
        canvas.dataset.rop6InvenTap = `select:${t.intent.slot}`;
      } else {
        // The router steps the SAME state (the armed ani lives on it),
        // so one route completes the whole tap (use/pass/close fire here).
        let r = null;
        try { r = rop6InvenRoute(t ? t.intent : null, st); } catch { r = null; }
        // [p6-PP] H8 round 11: honour the USE-arm close (result.closed —
        // T tail @0x1aa276, the arm survives; CH's router returns it) as
        // well as the GoGame close leg.
        if (r && ((r.intent && r.intent.type === 'rop6-inven-close') || (r.result && r.result.closed))) {
          rop6HostState.ingame.inven = null;
          canvas.dataset.rop6Inven = 'closed';
          return;
        }
        // [p6-HT] a FIRED USE / PASS / rc-0 merge script leaves the form (T):
        // RunEventScript @0x1c8f8c -> RunSavedScriptNum @0x1c8f54 -> FireScript
        // + IngameMain::SetIngameState(1) (`movs r1,#1; bl` @0x1c8f72-74) ->
        // FreeIngameState(2|3) @0x1c87f8 (tbb @0x1c8802 -> @0x1c880e) finds
        // form 0xe (`cmp r2,#0xe` @0x1c8878) -> cflUiForm::SetDead @0x248c74.
        // No disarm on this leg (the arm @0x1aa546-4e survives for the script
        // and later taps); the script's own op251 re-opens the form (the
        // ingame-state leg in rop6SurfacesFrame). Left open, the form ate the
        // script's text taps and GoGame disarmed (map 20 unleavable).
        if (r && r.result && Number.isInteger(r.result.fired)) {
          rop6LeaveInvenOnFire(r.result.fired);
          return;
        }
      }
      // [p6-PP] H8 round 11: re-publish the finger key after every tap that
      // leaves the form open (the USE twin shows for the selected slot).
      rop6PpInvenHitsPublish(rop6PpInvenShow(rop6HostState.ingame.inven.type));
    };
    // [p6-PP] H8: the play-overlay paints (device-exact twin geometry,
    // stand-in fills; shipped text where the module carries it). HUD twins
    // show at the frontier, talk cells during text, the select rows during
    // choice, the menu/inventory while open. The field-idle counter gates
    // the frontier tap (transient empties never fire).
  Object.assign(c, { rop6PpInvenSlotHits, rop6PpInvenHitsPublish, rop6PpInvenShow, rop6PpInvenOpen, rop6PpInvenTapAt });
}

/**
 * Test whether a play runtime field transition is still owed.
 * A hold of either kind or a positive pending cross or a cross status is busy.
 * A throwing transition read is busy so callers fail closed.
 * @param {any} play
 * @returns {boolean}
 */
export function rop6PlayFieldTransitionBusy(play) {
  try {
    if (!play) return true;
    if (play.status === 'cross') return true;
    if (play.holdField?.()) return true;
    if ((play.ingameArm?.() ?? play.crossState?.()?.pending ?? 0) > 0) return true;
  } catch { /* expected: a throwing transition read counts as busy */ return true; }
  return false;
}

/**
 * Test whether the ingame guide may open beside a controlled HUD paint.
 * The sole caller paints the HUD only with no waits and a loaded field
 * at done or idle 30 and with no menu or inventory open.
 * A pending field hold or pending cross or a cross status keeps it closed.
 * Blocking menuMode and popup and backlog overlays still keep it closed.
 * @param {any} c
 * @param {any} hostState
 * @returns {boolean}
 */
export function rop6IngameEntryGuideReady(c, hostState) {
  if (!c.play || c.mode !== 'play') return false;
  const ingame = hostState?.ingame;
  if (!ingame || typeof ingame !== 'object') return false;
  if (ingame.menuMode) return false;
  const overlays = hostState?.overlays;
  if (overlays?.popup || overlays?.popupPending || overlays?.popupOpt) return false;
  if (overlays?.backlog?.screen) return false;
  if (rop6PlayFieldTransitionBusy(c.play)) return false;
  return true;
}

function installPaintBasics(c) {
  const { assetsHost, canvas, rop6DsSet, rop6FetchForm, rop6HostState, rop6PpHudShow, rop6UiArtHost } = c;
    const rop6PpTalkMountReady = () => {
      if (c.talkMount && !c.talkMount.refusal) return c.talkMount;
      const f = rop6FetchForm(1); // form 2 = the talk window
      if (f.st !== 'ready' || !assetsHost.infoBytes) return null;
      try {
        c.talkMount = mountRoP6TalkextrasForm(f.bytes, assetsHost.infoBytes, 2);
      } catch { return null; }
      return c.talkMount && !c.talkMount.refusal ? c.talkMount : null;
    };
    const rop6PpHudPaint = () => {
      const st = rop6PpHudShow();
      if (!st || st.refusal) return;
      let hits = [];
      try { hits = hitsRoP6Hud(st); } catch { return; }
      try { rop6DsSet('rop6HudHits', hits.slice(0, 12).map((h) => `${h.name || h.role || '?'}:${h.x},${h.y},${h.w},${h.h}`).join(';') || 'none'); } catch { /* expected: a publish never breaks the paint */ }
      // HUD loops run on the HUD form's own age (opened at its first paint
      // or at play entry), not the global run clock: a long title stay must
      // not phase-shift the HUD blink/rest cuts.
      if (c.vpfOpenedAt && c.vpfOpenedAt.hud == null) c.vpfOpenedAt.hud = c.tkRun;
      const hudTick = typeof c.rop6VpfTickFor === 'function' ? c.rop6VpfTickFor('hud') : c.tkRun;
      const hudRes = rop6PaintHudArt(rop6UiArtHost(), { st, tick: hudTick });
      rop6DsSet('rop6HudArt', `${hudRes.drawn}/${hudRes.total}`);
      // Form 36 first-entry guide opens at the first controlled HUD paint.
      if (rop6IngameEntryGuideReady(c, rop6HostState)) {
        const ingameState = rop6HostState.ingame;
        if (!ingameState.entryGuideToken || typeof ingameState.entryGuideToken !== 'object') {
          ingameState.entryGuideToken = {};
        }
        openRop6EntryModal(
          rop6HostState,
          canvas,
          c.boot?.tables ?? null,
          c.play,
          'ingame',
          ingameState.entryGuideToken,
        );
      }
    };
    const rop6CtTimerFrame = () => {
      if (!c.play || typeof c.play.timerState !== 'function') return;
      try {
        if (!rop6HostState.ingame.menu && !rop6HostState.ingame.inven && c.play.waits().length === 0 && c.play.fieldState().loaded && c.play.status === 'done') c.play.timerHudDraw();
        const ts = c.play.timerState();
        rop6PaintTimerArt(rop6UiArtHost(), { slots: ts.slots, tick: c.tkRun });
        rop6DsSet('rop6Timer', ts.slots.filter((s) => s && s.armed).map((s) => `${s.idx}:${s.paused ? 'P' : 'R'}${s.on ? '+' : '-'}:${s.remainingMs}:${s.script}`).join('|'));
        rop6DsSet('rop6TimerFired', ts.fired ? `${ts.fired.idx}:${ts.fired.script}@${ts.fired.frame}` : '');
      } catch (error) {
        canvas.dataset.rop6TimerErr = String(error && error.message ? error.message : error).slice(0, 160);
        canvas.dataset.rop6TimerTrace = '[rop6-ct] countdown frame';
      }
    };
    const rop6PpTalkPaint = () => {
      const mount = rop6PpTalkMountReady();
      if (!mount) return;
      rop6PaintTalkControls(rop6UiArtHost(), { mount, autoOn: !!(c.play?.published?.auto), tick: c.tkRun });
    };
  Object.assign(c, { rop6PpTalkMountReady, rop6PpHudPaint, rop6CtTimerFrame, rop6PpTalkPaint });
}

function installChoicePaint(c) {
  const { canvas, ctx2d, rop6DsSet, rop6FetchForm, rop6PpChoiceRows, rop6TxtDraw, rop6TxtFormRect, rop6VpfSteadyBlit, rop6VpfTickFor, rop6VpfTickNote } = c;
    const rop6PpChoiceArtDraw = (f, art, adj, rows, plan) => {
      // [p6-J2] the row-art load state rides the oracle (mirror of the
      // menuArt lane): the lane polls it before sampling art pixels, so a
      // still-loading choice is never judged as missing art.
      let choiceArtSt = (!adj || !art) ? 'loading' : 'ready';
      if (!adj || !art) return choiceArtSt;
      const sx = canvas.width / 1280;
      const sy = canvas.height / 768;
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        for (const r of rows) {
          const p = plan[r.index];
          if (!p || !p.sprite) continue;
          const off = (p.sprite === 'sans' ? art.sans : art.ans)[r.index];
          if (!Number.isInteger(off)) continue;
          const o = adj.get(off);
          if (!o) { if (choiceArtSt === 'ready') choiceArtSt = `refused:rop6-choice-art-origin:${off}`; continue; }
          let slots = null;
          try { slots = roP6SpriteSlots7(f.bytes, off); } catch { slots = null; }
          const bs = rop6VpfSteadyBlit(slots, p.state, { x: o.x, y: o.y }, p.tick);
          if (bs !== 'ready' && choiceArtSt === 'ready') choiceArtSt = bs;
        }
      } finally {
        ctx2d.restore();
      }
      return choiceArtSt;
    };
    const rop6PpChoiceTextDraw = (ch, rows, plan, formId) => {
      const rop6TxtAns = []; // [p6-TXT]
      const ROP6_SELECT_INK_HIGHLIGHT = 0xffffffff; // DrawSelectAns @0x1b3cb4-c0 (mov.w r2,#-1) — the row == [+0x31]
      for (const r of rows) {
        const p = plan[r.index];
        if (!p || !p.sprite || p.alpha <= 0) continue;
        const a = ch.answers && ch.answers[r.index];
        // [p6-TXT] RC2-03: the answer paints in the VISIBLE _pnlAns{n} row of
        // form 4/5 (EventSelect::DrawSelectAns theater @0x1b3c20: slot 0,
        // DrawString(w>>1, h>>1, w, 0x12) @0x1b3c9a-aa; ink 0xffd5e1e3, white
        // 0xffffffff for the highlighted row @0x1b3cb4-c0), not on the touch
        // band; [p6-VPF] F8: directly on the row art, no fill.
        const ans = a && a.text ? rop6TxtFormRect(formId, `_pnlAns${r.index}`) : null;
        if (!ans) continue;
        const fillInk = rop6ChoiceFillColor(p, ROP6_SELECT_INK_HIGHLIGHT, ROP6_TXT_ANSWER_COLOR_SELECTED_BEFORE, ROP6_TXT_ANSWER_COLOR);
        const rr = rop6TxtDraw(null, { text: a.text, slot: 0, x: ans.x + (ans.w >> 1), y: ans.y + (ans.h >> 1), w: ans.w, align: 0x12, fill: fillInk, alpha: p.alpha }, ans);
        if (rr) rop6TxtAns.push({ i: r.index, g: rr.glyphs, box: rr.box, panel: ans, s: rr.text.slice(0, 40) });
      }
      return rop6TxtAns;
    };
    const rop6PpChoicePaint = () => {
      const ch = c.play && c.play.published && c.play.published.choice ? c.play.published.choice : null;
      const rows = rop6PpChoiceRows();
      if (!ch || !ch.open || !rows) return;
      // [p6-VPF] VPF3: the choice loops open fresh (cut 0); the token
      // (block + answer count) edges each new choice.
      const ctok = `${c.play.block}/${ch.answers.length}`;
      if (c.state.choice.token !== ctok) { c.state.choice.token = ctok; c.vpfOpenedAt.choice = c.tkRun; }
      const ctick = rop6VpfTickFor('choice');
      rop6VpfTickNote();
      // [p6-VPF] F8: the rows paint their REAL _sgAns{n} art at the anchored
      // rects (off-view right, like the device) — the bordered stand-in
      // fills are gone. Texts stay on the proven path (slot 0 0xffd5e1e3).
      const formId = roP6ChoiceForm(ch); // [P6-C03] by the op100 flag (ShowSelect @0x1b563c), never answers.length
      if (formId === null) return;
      const f = rop6FetchForm(formId - 1);
      const art = ROP6_CHOICE_ART[formId];
      let adj = null;
      if (f && f.st === 'ready' && f.bytes) {
        try { adj = rop6AdjustFormTree(f.form, f.bytes); } catch { adj = null; }
      }
      // [P6-C03] the row art plan: ChangeAnsMot's highlight swap + the confirm close
      // (boot.roP6SelectRowArt over [+0x31] / choiceClose() / the highlight epoch).
      const close = typeof c.play.choiceClose === 'function' ? c.play.choiceClose() : null;
      const epoch = c.state.choice.epoch && c.state.choice.epoch.start === ch.start ? c.state.choice.epoch : null;
      const plan = rop6ChoicePlanFor(ch, rows, { close, epoch, frame: c.play.frame, ctick }, roP6SelectRowArt);
      rop6DsSet('rop6ChoiceArtPlan', plan.map((p) => (p.sprite ? `${p.row}:${p.sprite}:${p.state}:${p.tick}:${p.alpha}` : `${p.row}:hidden`)).join(';'));
      canvas.dataset.rop6ChoiceArt = rop6PpChoiceArtDraw(f, art, adj, rows, plan);
      rop6DsSet('rop6TxtChoice', JSON.stringify(rop6PpChoiceTextDraw(ch, rows, plan, formId)));
    };
  Object.assign(c, { rop6PpChoiceArtDraw, rop6PpChoiceTextDraw, rop6PpChoicePaint });
}

function installMenuPaint(c) {
  const { canvas, ctx2d, rop6DsSet, rop6HostState, rop6PpCss, rop6PpRect, rop6PpText, rop6Txt, rop6TxtDraw, rop6TxtFontReady, rop6VpfSteadyBlit, rop6VpfTickFor, rop6VpfTickNote } = c;
    const rop6PpMenuArtFail = (err) => {
      c.menuArtSt = `threw:${String((err && err.message) || err).slice(0, 80)}`;
      rop6DsSet('rop6MenuArt', c.menuArtSt);
      try { ctx2d.restore(); } catch { /* expected: balance the transform stack */ }
    };
    const rop6PpMenuPaint = () => {
      if (!rop6HostState.ingame.menu) return;
      ctx2d.fillStyle = 'rgba(10,12,16,0.82)';
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      const sx6 = canvas.width / 1280;
      const sy6 = canvas.height / 768;
      // [P6-UI-08] InGameMenu::Draw @0x1785b4 paints the ACTIVE CHILD first and
      // the form chrome (left rail + Save/Load + X) OVER it. The old early
      // return hid the rail whenever Mission/Char/Coll/Option opened. The
      // Collection full-screen artwork viewer stays child-only (native hides
      // the menu panel then).
      if (rop6HostState.ingame.menuMode) {
        try { c.rop6VpfModePaint(sx6, sy6); } catch (err) { rop6PpMenuArtFail(err); }
        const artState = rop6HostState.ingame.menuMode.screen && rop6HostState.ingame.menuMode.screen.state;
        const artFull = rop6HostState.ingame.menuMode.driver === 'CollectionMenu' && !!(artState && (artState.artOpen || artState.artFade));
        if (!artFull) {
          try { rop6VpfMenuArtPaint(sx6, sy6); } catch (err) { rop6PpMenuArtFail(err); }
        }
        return;
      }
      // [p6-VPF] F2: device art rows at the ANCHORED rects — steady
      // hold-last-cut frames (faces + Korean badges baked in the art). The
      // English stand-in labels are gone (the device has none). Art-pending
      // sprites paint anchored interim fills; the oracle tells ready.
      try { rop6VpfMenuArtPaint(sx6, sy6); } catch (err) { rop6PpMenuArtFail(err); }
    };
    const rop6BlitMenuSaveLoadCorner = (scr6, blit6) => {
      const corner = rop6ResolveSaveLoadCorner(rop6HostState.ingame.menu);
      let slDrawn = 0;
      if (corner && scr6.chrome) {
        if (corner.saveShown && scr6.chrome.saveArt && blit6(ROP6_INGAMEMENU_CHROME_BLOBS.saveArt, corner.saveState, scr6.chrome.saveArt, null) === 'ready') slDrawn += 1;
        if (corner.loadShown && scr6.chrome.loadArt && blit6(ROP6_INGAMEMENU_CHROME_BLOBS.loadArt, corner.loadState, scr6.chrome.loadArt, null) === 'ready') slDrawn += 1;
      }
      rop6DsSet('rop6SaveLoadCorner', corner ? `${slDrawn}/2` : 'hidden:createArg1');
    };
    // [p6-VPF] F2: the menu art body (split so a throw reports BY NAME on
    // the oracle instead of dying in the overlay-paint swallow).
    const rop6VpfMenuArtPaint = (sx6, sy6) => {
      const scr6 = rop6HostState.ingame.menu.screen;
      const slots6 = rop6HostState.ingame.menu.slots ?? new Map();
      // [P6-UI-08] the shipped 1_16 rail ink measures 1.04:1 over the charcoal
      // plate; the host overlays the legible rail/Save/Load captions from the
      // canonical plan and skips the corner labels while the corner is hidden.
      const corner6 = rop6ResolveSaveLoadCorner(rop6HostState.ingame.menu);
      const rail6 = rop6InGameMenuRailPlan({ rows: scr6.rows, chrome: scr6.chrome, activeMode: c.menuActive });
      // [p6-VPF] VPF3: every visible sprite rests at state 1 (slot 1) —
      // ProcessTick @0x246e7a auto-advances the appears without taps.
      const tick6 = rop6VpfTickFor('menu');
      rop6VpfTickNote();
      const chrome6 = roP6MenuChromeSteady();
      let artSt6 = 'ready';
      const interim6 = [];
      const railLabel6 = [];
      ctx2d.save();
      ctx2d.setTransform(sx6, 0, 0, sy6, 0, 0);
      try {
        const settled6 = c.rop6VpfSettledBlit ?? rop6VpfSteadyBlit;
        const blit6 = (off, state, origin, interim) => {
          // Every menu sprite rests at state 1 on the menu age: settle the
          // construct-appear -> steady clock instead of stepping slot 1 at
          // the raw age (the trace lane settles identically).
          const st = settled6(slots6.get(off), state, origin, tick6);
          if (st !== 'ready') {
            if (st !== 'loading' && artSt6 === 'ready') artSt6 = st;
            else if (artSt6 === 'ready') artSt6 = 'loading';
            if (interim) interim6.push(interim);
          }
          return st;
        };
        if (scr6.chrome && scr6.chrome.bg) blit6(ROP6_INGAMEMENU_CHROME_BLOBS.bg, chrome6.bg.state, scr6.chrome.bg, null);
        for (const r of scr6.rows) {
          const steady = roP6MenuRowSteady(r.mode, c.menuActive);
          const isAct = steady.sprite === 'Act';
          blit6(isAct ? r.offAct : r.offNoAct, steady.state, isAct ? r.artAct : r.artNoAct, r.rect);
        }
        {
          const act = scr6.rows.find((r) => r.mode === c.menuActive);
          // The Sel shows on the active row ALWAYS (device shows it from
          // appear-end @0x1ca090; the Sel starts at state 1 via the
          // Construct fallback @0x24708e-9e — slot 0 is none).
          if (act && act.artSel) blit6(act.offSel, chrome6.sel.state, act.artSel, null);
        }
        if (scr6.chrome && scr6.chrome.cancelArt) blit6(ROP6_INGAMEMENU_CHROME_BLOBS.cancelArt, chrome6.cancel.state, scr6.chrome.cancelArt, scr6.cancel ? scr6.cancel.rect : null);
        rop6BlitMenuSaveLoadCorner(scr6, blit6);
        rop6VpfMenuRailPaint(rail6, corner6, railLabel6);
      } finally {
        ctx2d.restore();
      }
      rop6VpfMenuRailText(railLabel6);
      rop6VpfMenuInterim(interim6);
      if (artSt6 !== c.menuArtSt) {
        c.menuArtSt = artSt6;
        canvas.dataset.rop6MenuArt = artSt6;
      }
    };
    const rop6VpfMenuRailPaint = (rail6, corner6, railLabel6) => {
      for (const op of rail6.ops) {
        if (op.area === 'save' && !(corner6 && corner6.saveShown)) continue;
        if (op.area === 'load' && !(corner6 && corner6.loadShown)) continue;
        // [P6-UI-08] The native rail art bakes its caption into the BOTTOM
        // band. Mask only that strip: the planned plate rect keeps every
        // icon above uncovered (save/load carry their own 92x28 plate).
        const plateH = op.plateH ?? (op.area === 'save' || op.area === 'load' ? 28 : 32);
        const plateW = Math.min(op.w, op.area === 'save' || op.area === 'load' ? 92 : 122);
        const plateY = op.plateY ?? (op.y - plateH / 2);
        ctx2d.fillStyle = rop6PpCss(op.bg);
        ctx2d.fillRect(op.x - plateW / 2, plateY, plateW, plateH);
        railLabel6.push(op);
      }
    };
    const rop6VpfMenuRailText = (railLabel6) => {
      for (const op of railLabel6) { // text under identity: the txt/canvas helpers own the design scale
        if (rop6Txt && rop6TxtFontReady()) rop6TxtDraw(null, { text: op.str, slot: op.slot ?? 0, x: op.x, y: op.y, w: op.w, align: op.mode, alpha: op.alpha ?? 100, fill: op.color }, null);
        else rop6PpText(op.str, op.x, op.y, 22, op.color, 'center');
      }
    };
    const rop6VpfMenuInterim = (interim6) => {
      for (const r of interim6) {
        rop6PpRect(r, 'rgba(70,78,96,0.6)', true);
        rop6PpRect(r, '#8a93a6', false);
      }
    };
    // [p6-VPF] F3: the open mode's form bytes + cascade (forms 18..22 ride
    // the menu prefetch; null while pending).
  Object.assign(c, { rop6PpMenuArtFail, rop6PpMenuPaint, rop6BlitMenuSaveLoadCorner, rop6VpfMenuRailPaint, rop6VpfMenuRailText, rop6VpfMenuInterim, rop6VpfMenuArtPaint });
}

function installVpfCore(c) {
  const { ctx2d, rop6FetchForm, rop6PaintCtxOf, rop6VpfImageEnsure, rop6VpfImages, rop6VpfSpriteEnsure } = c;
    const rop6VpfModeForm = (row) => {
      const f = rop6FetchForm(17 + row);
      if (!f || f.st !== 'ready' || !f.form || !f.bytes) return null;
      let adj = null;
      try { adj = rop6AdjustFormTree(f.form, f.bytes); } catch { return null; }
      // Kind-3 cflUiSprite leaves carry a single (set, data) pair, not the
      // 7-slot SpriteGroup table: index every node's kind by blob offset so
      // the slots reader never over-reads past a Kind-3 record.
      const kindByOff = new Map();
      const walkKinds = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Number.isInteger(node.offset) && Number.isInteger(node.kind)) kindByOff.set(node.offset, node.kind);
        if (Array.isArray(node.children)) for (const child of node.children) walkKinds(child);
        if (node.form && node.form !== node) walkKinds(node.form);
      };
      walkKinds(f.form);
      return { bytes: f.bytes, form: f.form, adj, kindByOff };
    };
    const rop6VpfModeOrigin = (mf, off) => {
      const a = mf && mf.adj ? mf.adj.get(off) : null;
      return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
    };
    // [P0-03] Per-row blit origin: the caller's planned (x, y) wins whenever
    // finite (rows/bullets stack by row); the anchored form origin is only
    // the fallback for ops that cite no position of their own.
    function rop6VpfModeBlitAt(mf, off, x, y) {
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : (rop6VpfModeOrigin(mf, off) || { x: 0, y: 0 });
    }
    const rop6VpfModeSlots = (mf, off) => {
      // Kind-3 cflUiSprite: ONE (set, data) pair at rec+20/+22 (forms.js
      // decodeLeafTail kind 3: spriteSetId s16@+0x14, spriteIndex s16@+0x16),
      // read as u16 LE here. roP6SpriteSlots7 would over-read 24 bytes past
      // the record into adjacent controls.
      if (mf?.kindByOff?.get(off) === 3) {
        const bytes = mf.bytes;
        if (!bytes || !(off >= 0) || off + 24 > bytes.length) return null;
        const set = bytes[off + 20] | (bytes[off + 21] << 8);
        const data = bytes[off + 22] | (bytes[off + 23] << 8);
        return [{ set, data }];
      }
      try { return roP6SpriteSlots7(mf.bytes, off); } catch { return null; }
    };
    // Kind-3 slots arrays have length 1 (single sprite at index 0), so the
    // steady state is 0; multi-slot SpriteGroups keep the plan's state
    // (`o.state`, default 1). roP6SpriteGroupSlotForState stays unchanged.
    const rop6VpfModeSlotState = (slots, o) => (Array.isArray(slots) && slots.length === 1 ? 0 : (o?.state ?? 1));
    // [p6-VPF] F3: blit one sprite-SET frame's parts at (x, y) (for paint
    // ops that cite (set, frame) directly, e.g. mission bullets).
    // Returns 'ready' | 'loading' | 'refused:<name>'.
    const rop6VpfFrameBlit = (set, frame, x, y, alpha) => {
      const rec = rop6VpfSpriteEnsure(set);
      if (rec.st !== 'ready') return rec.st === 'refused' ? `refused:${rec.why ?? 'sprite-set'}` : 'loading';
      const fr = rec.parsed.frames[frame];
      if (!fr || !Array.isArray(fr.parts)) return `refused:rop6-spritestate-no-frame:${frame}`;
      const imageSet = rec.parsed.header.imageSetNo;
      for (const p of fr.parts) rop6VpfImageEnsure(imageSet, p.image);
      const px = rop6PaintCtxOf(ctx2d);
      const keepAlpha = ctx2d.globalAlpha;
      if (Number.isInteger(alpha) && alpha >= 0 && alpha < 100) px.globalAlpha = alpha / 100;
      try {
        const images = new Map();
        for (const p of fr.parts) {
          const r = rop6VpfImages.get(`${imageSet}/${p.image}`);
          if (!r || r.st !== 'ready') return r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading';
          images.set(p.image, { w: r.im.w, h: r.im.h });
        }
        // Canonical planner + painter: part flips, frame.linkIdx, part.link
        // and part fx all honored (the old bare drawImage loop dropped them).
        const planned = describeRoP6Frame(rec.parsed, frame, { pt: { x, y }, fx: freshRoP6Fx(), images });
        if (!planned) return `refused:rop6-spritestate-no-frame:${frame}`;
        paintRoP6Frame(px, { parts: planned.parts }, {
          image: (i) => {
            const r = rop6VpfImages.get(`${imageSet}/${i}`);
            return r && r.st === 'ready' ? { width: r.im.w, height: r.im.h, rgba: r.im.rgba } : null;
          },
        });
      } finally {
        px.globalAlpha = keepAlpha;
      }
      return 'ready';
    };
    // [p6-VPF] F3: form 22 tab sprite offsets (1_21.bin; all al=0x0).
    const ROP6_VPF_OPTION_TABS = Object.freeze([
      { noAct: 312, act: 360 }, { noAct: 564, act: 612 }, { noAct: 816, act: 864 }, { noAct: 1068, act: 1116 },
    ]);
    // [p6-VPF] F3: one align rule for the mode texts: the plan's device
    // MODE byte wins (0x14 right, 0x10/0x11 left, else 0x12 center); without
    // it the decoded align rides (mission passes {h,v} objects, options
    // plain strings). The old object-identity check painted every mission
    // left/right text centered.
    const rop6VpfAlignByte = (o) => {
      const oo = o || {};
      if (Number.isInteger(oo.mode)) {
        if ((oo.mode & 0x04) !== 0) return 0x14;
        if ((oo.mode & 0x02) !== 0) return 0x12;
        return 0x11;
      }
      const a = oo.align;
      const h = typeof a === 'string' ? a : (a && typeof a.h === 'string' ? a.h : 'center');
      return h === 'right' ? 0x14 : h === 'left' ? 0x11 : 0x12;
    };
    const rop6VpfAlignFallback = (byte) => (byte === 0x14 ? 'right' : byte === 0x11 ? 'left' : 'center');
    // [p6-VPF] F3: OptionMenu (form 22) — bg + contents + tab art (VPF3:
    // state 1; the Sel shower is unproven, so no Sel) + optionOps
    // texts/markers.
  Object.assign(c, { rop6VpfModeForm, rop6VpfModeOrigin, rop6VpfModeBlitAt, rop6VpfModeSlots, rop6VpfModeSlotState, rop6VpfFrameBlit, ROP6_VPF_OPTION_TABS, rop6VpfAlignByte, rop6VpfAlignFallback });
}

function installVpfOptions(c) {
  const { ctx2d, rop6DsSet, rop6HostState, rop6PpCss, rop6PpOptionsStrings, rop6PpRect, rop6PpText, rop6Txt, rop6TxtDraw, rop6VpfAlignByte, rop6VpfModeOrigin, rop6VpfModeSlots, rop6VpfSteadyBlit, rop6VpfTickFor, rop6VpfTickNote } = c;
    const rop6VpfModeOptionsPaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const scr = rop6HostState.ingame.menuMode.screen;
      // [p6-VPF] F3: the router hands the H-CE1 ADAPTOR (menus.js: the inner
      // screen rides .screen; .snapshot/.tab are NOT on the adaptor). Tab art
      // follows the inner snapshot; texts ride the adaptor's own paint().
      const inner = scr && scr.screen ? scr.screen : null;
      const shot = inner && typeof inner.snapshot === 'function' ? inner.snapshot() : null;
      const tab = shot && Number.isInteger(shot.tab) ? shot.tab : 0;
      let ops = null;
      try {
        ops = typeof scr.paint === 'function' ? scr.paint({ mode: 'ingame' }) : optionOps({ shot, strings: rop6PpOptionsStrings(), view: { mode: 'ingame' } });
      } catch { /* expected: settling options mode */ return 'loading'; }
      let st = 'ready';
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        st = paintRop6ModeOptionSprites({
          mf,
          tab,
          ops,
          mtick,
          blitSteady: rop6VpfSteadyBlit,
          modeSlots: rop6VpfModeSlots,
          modeOrigin: rop6VpfModeOrigin,
        });
      } finally {
        ctx2d.restore();
      }
      for (const op of ops) {
        const oo = op;
        if (op.t === 'text' && rop6Txt && Number.isInteger(op.slot)) rop6TxtDraw(null, { text: op.str, slot: op.slot, x: op.cx, y: op.cy, w: oo.w ?? 0, align: rop6VpfAlignByte(op), fill: op.color }, null);
        else if (op.t === 'text') rop6PpText(op.str, op.cx, op.cy, op.size, op.color, op.align);
        else if (op.t === 'marker') rop6PpRect(op, rop6PpCss(op.color), false);
      }
      rop6DsSet('rop6OptionsPaint', `menu:tab${tab}:${ops.length}`);
      return st;
    };
    // [p6-VPF] F3: max frame width in px (the mission indent rule needs
    // image dims; null while any part image is pending).
  Object.assign(c, { rop6VpfModeOptionsPaint });
}

function installVpfMissionSummary(c) {
  const { ctx2d, rop6HostState, rop6PpCss, rop6PpText, rop6Txt, rop6TxtDraw, rop6VpfAlignByte, rop6VpfAlignFallback, rop6VpfFrameBlit, rop6VpfImages, rop6VpfModeBlitAt, rop6VpfModeOrigin, rop6VpfModeSlots, rop6VpfModeSlotState, rop6VpfSpriteEnsure, rop6VpfSpriteSets, rop6VpfSteadyBlit, rop6VpfTickFor, rop6VpfTickNote } = c;
    const rop6VpfFrameWidth = (set, frame) => {
      const rec = rop6VpfSpriteSets.get(set);
      if (!rec || rec.st !== 'ready') return null;
      const fr = rec.parsed.frames[frame];
      if (!fr || !Array.isArray(fr.parts) || fr.parts.length === 0) return null;
      const imageSet = rec.parsed.header.imageSetNo;
      let x0 = Infinity;
      let x1 = -Infinity;
      for (const p of fr.parts) {
        const r = rop6VpfImages.get(`${imageSet}/${p.image}`);
        if (!r || r.st !== 'ready') return null;
        if (p.dx < x0) x0 = p.dx;
        if (p.dx + r.im.w > x1) x1 = p.dx + r.im.w;
      }
      return x1 - x0;
    };
    // [p6-VPF] F3: MissionMenu (form 18) — bg art + the mission plan
    // (title/subs/hints from the mount). The sub indent follows the +0x144
    // rule (maxW(set 138 frames 0,1) + 8) once bullet art lands.
    const rop6VpfModeMissionPaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const screen = rop6HostState.ingame.menuMode.screen;
      let st = 'ready';
      const fold = (s) => { if (s !== 'ready' && st === 'ready') st = s; };
      const queuedText = []; // texts paint under identity (manual-scale helpers)
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        const settledM = c.rop6VpfSettledBlit ?? rop6VpfSteadyBlit;
        const bgO = rop6VpfModeOrigin(mf, 88);
        fold(bgO ? settledM(rop6VpfModeSlots(mf, 88), 1, bgO, mtick) : 'refused:rop6-vpf-mode-origin:88');
        const mbO = rop6VpfModeOrigin(mf, 172);
        fold(mbO ? settledM(rop6VpfModeSlots(mf, 172), 1, mbO, mtick) : 'refused:rop6-vpf-mode-origin:172');
        rop6VpfSpriteEnsure(138);
        rop6VpfSpriteEnsure(94);
        const w0 = rop6VpfFrameWidth(138, 0);
        const w1 = rop6VpfFrameWidth(138, 1);
        const indent = w0 !== null && w1 !== null ? Math.max(w0, w1) + 8 : null;
        // [P6-UI-20] plan the header/sub rows on the ANCHORED form-18 rects
        // (the authored hint/row rectangles overlap by authorship; the mount's
        // adjusted tree is the native container geometry).
        const rectOf = (off) => mf.adj?.get(off) || null;
        let plan = null;
        try {
          plan = planRoP6MissionPaint(screen, { alpha: 100, indent, rectOf });
        } catch { fold('loading'); return st; }
        const target = {
          text: (str, x, y, o) => { queuedText.push({ str, x, y, o: o || {} }); },
          blit: (set, frame, x, y, o) => { fold(rop6VpfFrameBlit(set, frame, x, y, o ? o.alpha : 100)); },
          blitBlob: (off, x, y, o) => {
            const slots = rop6VpfModeSlots(mf, off);
            // Device container clip (DrawContainerImpl @0x244a2c): the plan's
            // container clip rides o.clip and must bound the steady blit.
            withRoP6Clip(ctx2d, o?.clip ?? null, () => fold(rop6VpfSteadyBlit(slots, rop6VpfModeSlotState(slots, o), rop6VpfModeBlitAt(mf, off, x, y), mtick)));
          },
        };
        const art = {
          image: (set, frame) => {
            const r = rop6VpfSpriteSets.get(set);
            if (!r || r.st !== 'ready') return null;
            const fr = r.parsed.frames[frame];
            if (!fr || !fr.parts.length) return null;
            const p0 = fr.parts[0];
            const im = rop6VpfImages.get(`${r.parsed.header.imageSetNo}/${p0.image}`);
            return im && im.st === 'ready' ? { w: im.im.w, h: im.im.h } : null;
          },
          blob: (off) => (rop6VpfModeSlots(mf, off) ? {} : null),
        };
        paintRoP6MissionPlan(plan, target, art);
      } finally {
        ctx2d.restore();
      }
      for (const t of queuedText) {
        const oo = t.o || {};
        const ab = rop6VpfAlignByte(oo);
        rop6VpfWithScaledClip(ctx2d, oo.clip, sx, sy, () => {
          if (rop6Txt && Number.isInteger(oo.slot)) rop6TxtDraw(null, { text: t.str, slot: oo.slot, x: t.x, y: t.y, w: oo.w ?? 0, align: ab, fill: oo.color, alpha: oo.alpha, shadow: oo.shadow }, null);
          else rop6PpText(t.str, t.x, t.y, 24, typeof oo.color === 'number' ? rop6PpCss(oo.color) : '#f2f4f8', rop6VpfAlignFallback(ab));
        });
      }
      return st;
    };
  Object.assign(c, { rop6VpfFrameWidth, rop6VpfModeMissionPaint });
}

/**
 * [p6-VPF] F3: SummaryMenu (form 19) — chrome art (film/top/bottom/
 * bookmark BG, bookmark tabs Act/NoAct, scroll buttons, cancel) + the
 * filmstrip stills (set,img 0 at the 512x384 fit boxes) + the four
 * centered strings (theater guest styles). Gaps show the dark overlay
 * (no device bg handle is proven behind the film area).
 * @param {any} c
 */
function installVpfSummary(c) {
  const { ctx2d, rop6HostState, rop6PaintCtxOf, rop6PpCss, rop6PpText, rop6Txt, rop6TxtDraw, rop6VpfAlignByte, rop6VpfAlignFallback, rop6VpfImageEnsure, rop6VpfModeBlitAt, rop6VpfModeSlots, rop6VpfModeSlotState, rop6VpfSteadyBlit, rop6VpfTickFor, rop6VpfTickNote } = c;
    const rop6VpfModeSummaryPaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const screen = rop6HostState.ingame.menuMode.screen;
      let st = 'ready';
      const fold = (s) => { if (s !== 'ready' && st === 'ready') st = s; };
      const queuedText = [];
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        let plan = null;
        try {
          plan = planRoP6SummaryPaint(screen);
        } catch { fold('loading'); return st; }
        const target = {
          text: (str, x, y, o) => { queuedText.push({ str, x, y, o: o || {} }); },
          still: (set, x, y, w, h) => {
            const r = rop6VpfImageEnsure(set, 0);
            if (!r || r.st !== 'ready') {
              fold(r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading');
              return;
            }
            rop6PaintCtxOf(ctx2d).drawImage({ width: r.im.w, height: r.im.h, rgba: r.im.rgba }, x, y, w, h);
          },
          blitBlob: (off, x, y, o) => {
            const slots = rop6VpfModeSlots(mf, off);
            // Device container clip (DrawContainerImpl @0x244a2c): the plan's
            // container clip rides o.clip and must bound the steady blit.
            withRoP6Clip(ctx2d, o?.clip ?? null, () => fold(rop6VpfSteadyBlit(slots, rop6VpfModeSlotState(slots, o), rop6VpfModeBlitAt(mf, off, x, y), mtick)));
          },
          // [P6-UI-18] the film backing fill honours the ARGB alpha byte (the
          // CSS conversion keeps RGB only, so sub-opaque backings need globalAlpha).
          fillRect: (x, y, w, h, argb) => {
            const a = (argb >>> 24) / 255;
            ctx2d.fillStyle = rop6PpCss(argb);
            if (a < 1) {
              ctx2d.save();
              ctx2d.globalAlpha = a;
              ctx2d.fillRect(x, y, w, h);
              ctx2d.restore();
            } else ctx2d.fillRect(x, y, w, h);
          },
        };
        const art = {
          still: (set) => {
            if (!Number.isInteger(set) || set < 0) return null;
            const r = rop6VpfImageEnsure(set, 0);
            return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : null;
          },
          blob: (off) => (rop6VpfModeSlots(mf, off) ? {} : null),
        };
        paintRoP6SummaryPlan(plan, target, art);
      } finally {
        ctx2d.restore();
      }
      for (const t of queuedText) {
        const oo = t.o || {};
        const ab = rop6VpfAlignByte(oo);
        rop6VpfWithScaledClip(ctx2d, oo.clip, sx, sy, () => {
          if (rop6Txt && Number.isInteger(oo.slot)) rop6TxtDraw(null, { text: t.str, slot: oo.slot, x: t.x, y: t.y, w: oo.w ?? 0, align: ab, fill: oo.color, alpha: oo.alpha, shadow: oo.shadow }, null);
          else rop6PpText(t.str, t.x, t.y, 24, typeof oo.color === 'number' ? rop6PpCss(oo.color) : '#f2f4f8', rop6VpfAlignFallback(ab));
        });
      }
      return st;
    };
  Object.assign(c, { rop6VpfModeSummaryPaint });
}

/**
 * Apply a design-space clip rectangle in canvas pixels around identity-transform text painting.
 * @param {any} ctx2d
 * @param {any} clip
 * @param {number} sx
 * @param {number} sy
 * @param {() => void} fn
 */
function rop6VpfWithScaledClip(ctx2d, clip, sx, sy, fn) {
  if (!clip || !Number.isFinite(clip.x) || !Number.isFinite(clip.y) || !Number.isFinite(clip.w) || !Number.isFinite(clip.h) || clip.w <= 0 || clip.h <= 0) {
    fn();
    return;
  }
  withRoP6Clip(ctx2d, { x: clip.x * sx, y: clip.y * sy, w: clip.w * sx, h: clip.h * sy }, fn);
}

/**
 * Resolve a host object suitable for `rop6PaintImageNumber` inside in-game VPF painters.
 * @param {any} c
 */
function rop6VpfImageNumHost(c) {
  if (typeof c.rop6UiArtHost === 'function') return c.rop6UiArtHost();
  return {
    ctx2d: c.ctx2d,
    paintCtx: () => c.rop6PaintCtxOf(c.ctx2d),
    ensureImage: c.rop6VpfImageEnsure,
  };
}

/**
 * Paint one VPF image strip with optional clip and 9-arg srcRect.
 * @param {any} c
 * @param {(s: string) => void} fold
 * @param {{ set: number, cut: number, x: number, y: number, w: number, h: number, opts?: any }} args
 */
function rop6VpfDrawStrip(c, fold, args) {
  if (!Number.isInteger(args.set) || args.set < 0) return;
  const r = c.rop6VpfImageEnsure(args.set, args.cut | 0);
  if (!r || r.st !== 'ready') {
    fold(r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading');
    return;
  }
  withRoP6Clip(c.ctx2d, args.opts?.clip ?? null, () => {
    const img = { width: r.im.w, height: r.im.h, rgba: r.im.rgba };
    const sr = Array.isArray(args.opts?.srcRect) && args.opts.srcRect.length >= 4 ? args.opts.srcRect : null;
    if (sr) c.rop6PaintCtxOf(c.ctx2d).drawImage(img, sr[0], sr[1], sr[2], sr[3], args.x, args.y, args.w, args.h);
    else c.rop6PaintCtxOf(c.ctx2d).drawImage(img, args.x, args.y, args.w, args.h);
  });
}

/**
 * Build the Collection plan `target` + `art` adapters for in-game VPF rendering.
 * @param {any} c
 * @param {{ mf: any, mtick: number, fold: (s: string) => void, queuedText: any[], screen: any }} ctx
 */
function rop6VpfCollectionBindings(c, ctx) {
  const { ctx2d, rop6PaintCtxOf, rop6PpCss, rop6VpfImageEnsure, rop6VpfModeBlitAt, rop6VpfModeSlots, rop6VpfModeSlotState, rop6VpfSteadyBlit } = c;
  const { mf, mtick, fold, queuedText, screen } = ctx;
  const imgHost = rop6VpfImageNumHost(c);
  const settledC = c.rop6VpfSettledBlit ?? rop6VpfSteadyBlit;
  const extraCtx = {
    setFill: (kind) => { ctx2d.fillStyle = kind === 'scroll-thumb' ? '#8a93a6' : kind === 'tab-mark' ? '#ffd479' : '#f2f4f8'; },
    fillRect: (x, y, w, h) => { ctx2d.fillRect(x, y, w, h); },
    text: (str, x, y, w, h, role) => { queuedText.push({ str, x, y, o: { w, area: role, mode: 0x12, color: 0xffffffff, slot: 1 } }); },
  };
  const paintScrollbar = () => { try { paintRoP6CollectionScrollbar(extraCtx, screen); } catch { /* expected: a cold scrollbar never breaks the list */ } };
  const paintModeCounts = () => { try { paintRoP6CollectionModeCounts(extraCtx, screen); } catch { /* expected: cold counts never break the list */ } };
  const target = {
    text: (str, x, y, o) => { queuedText.push({ str, x, y, o: o || {} }); },
    fillRect: (x, y, w, h, fill, o) => {
      withRoP6Clip(ctx2d, o?.clip ?? null, () => {
        if (typeof fill === 'string') ctx2d.fillStyle = fill;
        else if (typeof fill === 'number') ctx2d.fillStyle = rop6PpCss(fill);
        ctx2d.fillRect(x, y, w, h);
      });
    },
    scrollbar: () => paintScrollbar(),
    modeCounts: () => paintModeCounts(),
    strip: (...args) => {
      const [set, cut, x, y, w, h, o] = args;
      rop6VpfDrawStrip(c, fold, { set, cut, x, y, w, h, opts: o });
    },
    imageNumber: (spec) => {
      const drawn = rop6PaintImageNumber(ctx2d, spec, { host: imgHost });
      if (drawn === 0 && spec && String(spec.str ?? spec.value ?? '')) fold('loading');
    },
    artwork: (set, cut) => {
      const r = rop6VpfImageEnsure(set, cut);
      if (!r || r.st !== 'ready') {
        fold(r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading');
        return;
      }
      rop6PaintCtxOf(ctx2d).drawImage({ width: r.im.w, height: r.im.h, rgba: r.im.rgba }, 0, 0, 1280, 768);
    },
    blitBlob: (off, x, y, o) => {
      const slots = rop6VpfModeSlots(mf, off);
      const blit = o?.settle === true ? settledC : rop6VpfSteadyBlit;
      const useTick = Number.isInteger(o?.tick) ? o.tick : mtick;
      withRoP6Clip(ctx2d, o?.clip ?? null, () => fold(blit(slots, rop6VpfModeSlotState(slots, o), rop6VpfModeBlitAt(mf, off, x, y), useTick)));
    },
  };
  const art = {
    strip: (set, cut) => {
      if (!Number.isInteger(set) || set < 0) return null;
      const r = rop6VpfImageEnsure(set, cut | 0);
      return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : null;
    },
    artwork: (set, cut) => {
      if (!Number.isInteger(set) || set < 0) return null;
      const r = rop6VpfImageEnsure(set, cut);
      return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : null;
    },
    blob: (off) => (rop6VpfModeSlots(mf, off) ? {} : null),
  };
  return { target, art, paintScrollbar, paintModeCounts };
}

/**
 * [p6-VPF] F3: CollectionMenu (form 21) — content BG + tab art + the
 * visible rows' template art (BG/bound/gauge/medals/reward/buttons/
 * new-marks) + row strings at the rebased cells (theater styles) +
 * rates + artwork fullscreen. Rows paint at the (377,86) container
 * origin (row 0 == template at scroll 0).
 * @param {any} c
 */

function installVpfCollection(c) {
  const { ctx2d, rop6HostState, rop6PpCss, rop6PpText, rop6Txt, rop6TxtDraw, rop6VpfAlignByte, rop6VpfAlignFallback, rop6VpfTickFor, rop6VpfTickNote } = c;
    const rop6VpfModeCollectionPaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const screen = rop6HostState.ingame.menuMode.screen;
      let st = 'ready';
      const fold = (s) => { if (s !== 'ready' && st === 'ready') st = s; };
      const queuedText = [];
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        let plan = null;
        try {
          plan = planRoP6CollectionPaint(screen);
        } catch { fold('loading'); return st; }
        const { target, art, paintScrollbar, paintModeCounts } = rop6VpfCollectionBindings(c, { mf, mtick, fold, queuedText, screen });
        paintRoP6CollectionPlan(plan, target, art);
        const extraPlanned = (plan.ops || []).some((op) => op && (op.t === 'scrollbar' || op.t === 'modeCounts' || op.t === 'collectionScrollbar' || op.t === 'collectionModeCounts' || op.area === 'scrollbar-thumb' || op.name === 'sbarUpper' || op.name === 'sbarLower' || (typeof op.area === 'string' && op.area.startsWith('count-'))));
        if (!extraPlanned) { paintScrollbar(); paintModeCounts(); }
      } finally {
        ctx2d.restore();
      }
      for (const t of queuedText) {
        const oo = t.o || {};
        if (oo.boxRect && Number.isFinite(oo.boxRect.x) && Number.isFinite(oo.boxRect.y) && (oo.boxStyle === 'claim-slate' || oo.fallbackBox)) {
          const bx = oo.boxRect;
          const bw = Math.max(0, bx.w | 0);
          const bh = Math.max(0, bx.h | 0);
          rop6VpfWithScaledClip(ctx2d, oo.clip, sx, sy, () => {
            ctx2d.save();
            ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
            ctx2d.fillStyle = oo.boxActive ? '#2c3a4e' : '#1a202c';
            ctx2d.fillRect(bx.x | 0, bx.y | 0, bw, bh);
            ctx2d.strokeStyle = '#607288';
            ctx2d.lineWidth = 1;
            ctx2d.strokeRect((bx.x | 0) + 0.5, (bx.y | 0) + 0.5, Math.max(0, bw - 1), Math.max(0, bh - 1));
            ctx2d.restore();
          });
        }
        const ab = rop6VpfAlignByte(oo);
        const fill6 = typeof oo.area === 'string' && oo.area.endsWith('-claim') ? 0xfff4fbff : oo.color;
        rop6VpfWithScaledClip(ctx2d, oo.clip, sx, sy, () => {
          if (rop6Txt && Number.isInteger(oo.slot)) rop6TxtDraw(null, { text: t.str, slot: oo.slot, x: t.x, y: t.y, w: oo.w ?? 0, align: ab, fill: fill6, alpha: oo.alpha, shadow: oo.shadow }, null);
          else rop6PpText(t.str, t.x, t.y, 24, typeof fill6 === 'number' ? rop6PpCss(fill6) : '#f2f4f8', rop6VpfAlignFallback(ab));
        });
      }
      return st;
    };
  Object.assign(c, { rop6VpfModeCollectionPaint });
}

function installCostumePortrait(c) {
  const { ctx2d, rop6PaintCtxOf, rop6PortraitImgCache, rop6SpriteMap, rop6Vpf2EnsureImage, rop6Vpf2EnsureSet } = c;
    const rop6CostumeLayerImageSet = (p) => {
      // [P6-UI-21] roP6CostumeRestFrame resolves matchedSet from cos.matches[].imgSet,
      // which is already the layer imageSetNo (e.g. 172/173), not a sprite-set id.
      return Number.isInteger(p?.matchedSet) && p.matchedSet >= 0 ? p.matchedSet : null;
    };
    const rop6WarmCostumePortraitLayers = (layers) => {
      let ready = 0;
      for (const p of layers) {
        if (!p || p.skipped || !Array.isArray(p.parts)) continue;
        if (!rop6SpriteMap.get(p.baseSet)) rop6Vpf2EnsureSet(p.baseSet);
        const iset = rop6CostumeLayerImageSet(p);
        if (iset === null) continue;
        for (const pt of p.parts) {
          const k = `${iset}:${pt.image}`;
          if (rop6PortraitImgCache.get(k)) ready += 1;
          else rop6Vpf2EnsureImage(iset, pt.image);
        }
      }
      return ready;
    };
    const rop6DrawCostumePortraitLayer = (p, ox, oy, pctx) => {
      if (!p || p.skipped || !Array.isArray(p.parts)) return 0;
      const iset = rop6CostumeLayerImageSet(p);
      if (iset === null) return 0;
      const flip = p.flip ? -1 : 1;
      let drawn = 0;
      for (const pt of p.parts) {
        const r = rop6PortraitImgCache.get(`${iset}:${pt.image}`);
        const iw = r?.w ?? r?.width;
        const ih = r?.h ?? r?.height;
        if (!r?.rgba || !Number.isFinite(iw) || !Number.isFinite(ih)) continue;
        const x = ox + flip * (p.anchorX | 0) + flip * (p.cut.dx | 0) + (pt.dx | 0) + (pt.revAdjX | 0);
        const y = oy + (p.anchorY | 0) + (p.cut.dy | 0) + (pt.dy | 0) + (pt.revAdjY | 0);
        pctx.drawImage({ width: iw, height: ih, rgba: r.rgba }, x, y, iw, ih);
        drawn += 1;
      }
      return drawn;
    };
    const rop6WarmCostumeBaseSets = (screen) => {
      for (const l of screen.catalogModel?.layers ?? []) if (Number.isInteger(l?.baseSet)) rop6Vpf2EnsureSet(l.baseSet);
    };
    const rop6VpfCharacterPortrait = (screen) => {
      try {
        if (!screen || typeof screen.previewPlan !== 'function') return 0;
        // [P6-UI-21] previewPlan skips a layer when its base set is cold;
        // warm the catalog's base sets first so the plan can be composed.
        rop6WarmCostumeBaseSets(screen);
        const plans = screen.previewPlan({ spriteSetOf: (set) => rop6SpriteMap.get(set) ?? null });
        const layers = plans && Array.isArray(plans.layers) ? plans.layers : [];
        if (!rop6WarmCostumePortraitLayers(layers)) return 0;
        const pctx = rop6PaintCtxOf(ctx2d);
        ctx2d.save();
        ctx2d.beginPath();
        ctx2d.rect(130, 6, 332, 724);
        ctx2d.clip();
        ctx2d.fillStyle = '#0e131a';
        ctx2d.fillRect(130, 6, 332, 724);
        ctx2d.translate(295, 720);
        ctx2d.scale(0.84, 0.84);
        let drawn = 0;
        try {
          // The rest frame spans y=-32..715 around (290,716); the 0.84
          // transform maps it inside the clipped panel above the rate bar.
          for (const p of layers) drawn += rop6DrawCostumePortraitLayer(p, 0, 0, pctx);
        } finally {
          ctx2d.restore();
        }
        return drawn;
      } catch { return 0; } // expected: a cold catalog/cache never breaks the menu paint
    };
    // [p6-VPF] F3: CharacterMenu (form 20) — costume-tab chrome art (content
    // BG, tabs, bounds, arrows, buttons, rate BG, char arrows, cancel) +
    // strip art when the listing carries it (catalog-fed only; the menu
    // router feeds no catalog, so menu mode stays chrome — recorded).
  Object.assign(c, { rop6CostumeLayerImageSet, rop6WarmCostumePortraitLayers, rop6DrawCostumePortraitLayer, rop6WarmCostumeBaseSets, rop6VpfCharacterPortrait });
}

function installVpfCostume(c) {
  const { ctx2d, rop6HostState, rop6PpCss, rop6PpText, rop6Txt, rop6TxtDraw, rop6VpfAlignByte, rop6VpfAlignFallback, rop6VpfCharacterPortrait, rop6VpfImageEnsure, rop6VpfModeBlitAt, rop6VpfModeSlots, rop6VpfModeSlotState, rop6VpfSteadyBlit, rop6VpfTickFor, rop6VpfTickNote } = c;
    const rop6VpfModeCostumePaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const screen = rop6HostState.ingame.menuMode.screen;
      let st = 'ready';
      const fold = (s) => { if (s !== 'ready' && st === 'ready') st = s; };
      const queuedText = [];
      const imgHost = rop6VpfImageNumHost(c);
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        let plan = null;
        try {
          plan = planRoP6CostumePaint(screen);
        } catch { fold('loading'); return st; }
        const target = {
          text: (str, x, y, o) => { queuedText.push({ str, x, y, o: o || {} }); },
          strip: (...args) => {
            const [set, cut, x, y, w, h, o] = args;
            rop6VpfDrawStrip(c, fold, { set, cut, x, y, w, h, opts: o });
          },
          imageNumber: (spec) => {
            const drawn = rop6PaintImageNumber(ctx2d, spec, { host: imgHost });
            if (drawn === 0 && spec && String(spec.str ?? spec.value ?? '')) fold('loading');
          },
          blitBlob: (off, x, y, o) => {
            const slots = rop6VpfModeSlots(mf, off);
            withRoP6Clip(ctx2d, o?.clip ?? null, () => fold(rop6VpfSteadyBlit(slots, rop6VpfModeSlotState(slots, o), rop6VpfModeBlitAt(mf, off, x, y), mtick)));
          },
        };
        const art = {
          strip: (set, cut) => {
            if (!Number.isInteger(set) || set < 0) return null;
            const r = rop6VpfImageEnsure(set, cut);
            return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : null;
          },
          blob: (off) => (rop6VpfModeSlots(mf, off) ? {} : null),
        };
        paintRoP6CostumePlan(plan, target, art);
        rop6VpfCharacterPortrait(screen);
      } finally {
        ctx2d.restore();
      }
      for (const t of queuedText) {
        const oo = t.o || {};
        if (oo.area === 'rate') {
          ctx2d.save();
          ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
          ctx2d.fillStyle = '#141a22';
          ctx2d.fillRect(180, 732, 288, 36);
          ctx2d.restore();
        }
        const ab = rop6VpfAlignByte(oo);
        rop6VpfWithScaledClip(ctx2d, oo.clip, sx, sy, () => {
          if (rop6Txt && Number.isInteger(oo.slot)) rop6TxtDraw(null, { text: t.str, slot: oo.slot, x: t.x, y: t.y, w: oo.w ?? 0, align: ab, fill: oo.color, alpha: oo.alpha, shadow: oo.shadow }, null);
          else rop6PpText(t.str, t.x, t.y, 24, typeof oo.color === 'number' ? rop6PpCss(oo.color) : '#f2f4f8', rop6VpfAlignFallback(ab));
        });
      }
      return st;
    };
    // [p6-VPF] F3: dispatch the open mode to its form paint. Each driver
    // paint owns the transform (blits under design scale, rects/texts via
    // the manual-scale helpers under identity).
  Object.assign(c, { rop6VpfModeCostumePaint });
}

function installVpfModePaint(c) {
  const { rop6DsSet, rop6HostState, rop6VpfModeCollectionPaint, rop6VpfModeCostumePaint, rop6VpfModeForm, rop6VpfModeMissionPaint, rop6VpfModeOptionsPaint, rop6VpfModeSummaryPaint } = c;
    const ROP6_VPF_MODE_PAINT = {
      OptionMenu: (mf, sx, sy) => rop6VpfModeOptionsPaint(mf, sx, sy),
      MissionMenu: (mf, sx, sy) => rop6VpfModeMissionPaint(mf, sx, sy),
      SummaryMenu: (mf, sx, sy) => rop6VpfModeSummaryPaint(mf, sx, sy),
      CollectionMenu: (mf, sx, sy) => rop6VpfModeCollectionPaint(mf, sx, sy),
      CharacterMenu: (mf, sx, sy) => rop6VpfModeCostumePaint(mf, sx, sy),
    };
    const rop6VpfModePaint = (sx, sy) => {
      const m = rop6HostState.ingame.menuMode;
      const mf = rop6VpfModeForm(m.row);
      const paint = ROP6_VPF_MODE_PAINT[m.driver];
      let st = 'loading';
      if (mf && paint) st = paint(mf, sx, sy);
      else if (mf) st = `refused:rop6-vpf-mode-paint-missing:${m.driver}`;
      if (st !== c.menuArtSt) {
        c.menuArtSt = st;
        rop6DsSet('rop6MenuArt', st);
      }
    };
  Object.assign(c, { rop6VpfModePaint });
}

function installInvenPaint(c) {
  const { canvas, rop6DsSet, rop6HostState, rop6PpInvenShow, rop6UiArtHost } = c;
    const rop6PpInvenPaint = () => {
      if (!rop6HostState.ingame.inven) return;
      const st = rop6PpInvenShow(rop6HostState.ingame.inven.type);
      if (!st || st.refusal) return;
      let detail = null;
      try { detail = invenDetail(st); } catch { detail = null; }
      const rop6TxtInv = rop6PaintInvenArt(rop6UiArtHost(), { st, detail, tick: c.tkRun });
      rop6DsSet('rop6TxtInven', JSON.stringify(rop6TxtInv));
    };
    const rop6PpFieldIdleTick = () => {
      const idle = c.mode === 'play' && c.play && c.play.waits().length === 0
        && c.play.fieldState().loaded && !rop6PlayFieldTransitionBusy(c.play);
      c.state.fieldIdle = idle ? (c.state.fieldIdle || 0) + 1 : 0;
      const dataset = canvas && canvas.dataset ? canvas.dataset : null;
      if (!dataset) return;
      if (c.state.fieldIdle === 0) {
        if (dataset.rop6FieldIdle) dataset.rop6FieldIdle = '';
      } else if (c.state.fieldIdle % 30 === 0 && dataset.rop6FieldIdle !== String(c.state.fieldIdle)) {
        dataset.rop6FieldIdle = String(c.state.fieldIdle);
      }
    };
  Object.assign(c, { rop6PpInvenPaint, rop6PpFieldIdleTick });
}

/**
 * @param {any} deps
 */
export function createRop6IngameMenusHost(deps) {
  const c = deps;
  c.state = deps.hostState.ingame;
  c.vpfOpenedAt = { menu: 0, mode: 0, choice: 0, backlog: 0, title: null, hud: null };
  c.menuActive = 0;
  c.invenMountCache = { form: null, info: null, mount: null };
  c.talkMount = null;
  c.menuArtSt = 'idle';
  c.rop6HostState = deps.rop6HostState ?? deps.hostState;
  c.rop6SyncForm = (key, active, spec) => syncRop6FormStack(c.rop6HostState.formStack, key, active, spec);
  installInvenRouter(c);
  installChoice(c);
  installHud(c);
  installMenuOpen(c);
  installMenuRouter(c);
  installMenuModeTap(c);
  installInven(c);
  installPaintBasics(c);
  installChoicePaint(c);
  installMenuPaint(c);
  installVpfCore(c);
  installVpfOptions(c);
  installVpfMissionSummary(c);
  installVpfSummary(c);
  installVpfCollection(c);
  installCostumePortrait(c);
  installVpfCostume(c);
  installVpfModePaint(c);
  installInvenPaint(c);
  c.flushDirtyOptions = c.rop6FlushDirtyPauseOptions;
  return c;
}
