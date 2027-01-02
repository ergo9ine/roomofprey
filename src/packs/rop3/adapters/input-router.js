// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) host input router.
 *
 * Owns the dialogue page walk, the logical tap router (pre-game surfaces,
 * terminal waits, EventMgr wait legs, minigame, HUD band and world), the
 * pointer softkey dispatch, and the keydown/keyup owners. Extracted from
 * `src/packs/rop3/index.js` lines 9199-10104 (Wave 3 Stage 3C-1c, Lane 4/4).
 *
 * Every mutable host field is read/written through `c.state` (the canonical
 * `createRop3HostState` schema in `./state.js`); every cross-lane owner is
 * called dynamically on `c` / `c.rop3`, so this lane never imports
 * `../index.js` or a sibling lane and can be installed in any order.
 *
 * Every ARM `@0x...` provenance comment, `ORIGINAL-BUG` note and
 * `canvas.dataset.rop3*` key is preserved verbatim.
 */

import { pointTimePressKey as rop3MiniPointTimeKey } from '../application/minigames/touch.js';
import { isMovingPaperMot } from '../presentation/render/menu.js';
import {
  layoutRoP3Text, rop3DialogueLinesPerPage, rop3WrapWidthForDialogue, rope3DialoguePage,
} from '../presentation/render/text.js';
import { TOUCH_PRESS } from '../domain/data/touch-layout.js';
import {
  handleBlockedSaveTouch, isRoP3SkipPoint, ROP3_NB_NATIVE_KEY, ROP3_OPT_NATIVE_KEY,
  rop3SkipEntryAllows,
} from './state.js';

/** Browser key -> native keypad alias. */
const ROP3_BROWSER_KEY_TO_NATIVE = Object.freeze({
  Escape: 'CLR', Backspace: 'CLR', Enter: 'OK', ' ': 'OK', 5: 'OK',
  ArrowUp: 'up', 8: 'up', ArrowDown: 'down', 2: 'down', ArrowLeft: 'left', 4: 'left', ArrowRight: 'right', 6: 'right',
});

/** Native phone keypad codes the title's MainMenu_KeyPressed accepts. */
const ROP3_NATIVE_PHONE_KEYS = Object.freeze({
  '0': 0x30, '1': 0x31, '2': 0x32, '3': 0x33, '4': 0x34,
  '5': 0x35, '6': 0x36, '7': 0x37, '8': 0x38, '9': 0x39,
  '*': 0x2a, '#': 0x23,
});

/** Raw keys the item QuickMenu element accepts while its bag owns the frame. */
const ROP3_ITEM_RAW_KEYS = new Set(['0', '1', '7', '9', '*', '#']);

/** [P3-C23] keypad root keys the GameFrame_KeyProc hudKey seam latches. */
const ROP3_ROOM_SHORTCUT_KEY = Object.freeze({ '1': 0x31, '3': 0x33, '7': 0x37, '9': 0x39, '*': 0x2a });

/* ------------------------------ shared reads ------------------------------ */

/**
 * The live Pack-3 adapter set (`saves` / `menu` / `hud` / `title` / ...).
 * @param {any} c
 * @returns {any}
 */
function rop3AdapterHost(c) {
  return c.state.session.host;
}

/**
 * The one shell record shared by the host lanes (`{ menu, leaf, ... }`).
 * @param {any} c
 * @returns {any}
 */
function rop3ShellOf(c) {
  return c.state.shell.shell;
}

/**
 * The boot controller's live VM session.
 * @param {any} c
 * @returns {any}
 */
function rop3Vm(c) {
  return c.rop3.session;
}

/**
 * LoadFrame's main-menu handoff window (LoadFrame_setLoadWhat 0x6d750 ->
 * LoadFrame_SetElementFunc 0x6d6f4 installs MainFrame_NullKey/NullPoint).
 * A non-empty handoff string means the loader still owns every input.
 * @param {any} c
 * @returns {boolean}
 */
function rop3HandoffPending(c) {
  const handoff = c.state.session.pendingMainMenuHandoff;
  return typeof handoff === 'string' && handoff.length > 0;
}

/**
 * The quit-to-main-menu loadWhat5 latch, mirrored on the adapter set exactly
 * like the original closure pair (`rop3PendingLoadWhat5` / host).
 * @param {any} c
 * @returns {boolean}
 */
function rop3LoadWhat5Pending(c) {
  return Boolean(c.state.session.pendingLoadWhat5 || rop3AdapterHost(c)?.pendingLoadWhat5);
}

/**
 * The QuickSave notice state (`_iSaveStep` projection), 1 when absent.
 * @param {any} host
 * @returns {number}
 */
function rop3QuickSaveState(host) {
  return host?.saves?.status?.()?.quickSaveState ?? 1;
}

/**
 * True while the item QuickMenu surface owns the shell leaf.
 * @param {any} shell
 * @returns {boolean}
 */
function rop3ItemQmOpen(shell) {
  return Boolean(shell?.leaf?.kind === 'item' && shell.leaf.qm);
}

/**
 * The QuickSave tap verdict shared by the tap legs. `defer` selects the
 * deferred-notice spelling the in-game branch used.
 * @param {any} r
 * @param {any} __opts
 * @returns {string}
 */
function rop3QuickSaveVerdict(r, __opts = {}) {
  const { defer = false } = __opts ?? {};
  if (r?.closed === true) return 'ok-close';
  if (defer && r?.deferred === true) return 'ok-defer';
  if (r?.consumed === true) return `ok-hold:${r.step}`;
  return 'none';
}

/**
 * The `saves.handleKey` ledger spelling (`close` or the live step).
 * @param {any} r
 * @param {any} saves
 * @returns {string}
 */
function rop3SaveLedgerVerdict(r, saves) {
  if (r?.closed === true) return 'close';
  return saves.saveStep ?? 'none';
}

/**
 * Consume one keydown: prevent the browser default and publish the native
 * routing verdict under the `rop3SoftkeyTap` audit key.
 * @param {any} c
 * @param {any} event
 * @param {string} keyLabel
 * @param {string} verdict
 * @returns {void}
 */
function consumeRop3Key(c, event, keyLabel, verdict) {
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop3SoftkeyTap = `key:${keyLabel}:${verdict}`;
}

/* --------------------------- dialogue paging ---------------------------- */

/**
 * The VM publishes ONE dialogue wait per string and knows nothing of pages;
 * the host owns the page turn at the ladder width for the dialogue's own
 * mode/opcode. The tracked page is keyed to the live dialogue text so a
 * fresh text starts at page 0.
 * @param {any} snap
 * @returns {string | null}
 */
function rop3DialogueKey(snap) {
  const d = snap?.dialogue;
  return d ? `${snap.mapId}:${d.mode}:${d.textId}` : null;
}

/**
 * Reset the tracked dialogue page walk to its cold state.
 * @param {any} c
 * @returns {void}
 */
function resetRoP3DialoguePaging(c) {
  const paging = c.state.dialogue;
  paging.key = null;
  paging.pageIndex = 0;
  paging.pageCount = 0;
  paging.hasMore = false;
}

/**
 * Start the page walk for a fresh dialogue key.
 * @param {any} c
 * @param {string} key
 * @returns {void}
 */
function beginRoP3DialoguePaging(c, key) {
  const paging = c.state.dialogue;
  paging.key = key;
  paging.pageIndex = 0;
  paging.pageCount = 0;
  paging.hasMore = false;
}

/**
 * Resolve one dialogue page through the committed render-layer paging API
 * (`src/packs/rop3/presentation/render/text.js` owns tokenizing/wrap/split; this never
 * re-implements line breaking). Host lanes cannot import the boot controller,
 * so the boot controller's three-call composition is resolved here directly.
 * @param {string} rawText
 * @param {number} pageIndex
 * @param {any} __opts
 * @returns {any} the page view, or null when the text is not pageable
 */
function resolveRop3DialoguePageView(rawText, pageIndex, __opts) {
  const { mode = 0, opcode = null } = __opts ?? {};
  if (typeof rawText !== 'string' || rawText.length === 0) return null;
  const width = rop3WrapWidthForDialogue({ mode, opcode, textAuto: false, battleFace: false });
  const layout = layoutRoP3Text(rawText, { width, maxLines: rop3DialogueLinesPerPage(opcode) });
  return rope3DialoguePage(layout, pageIndex);
}

/**
 * Resolve (and cache) the live dialogue's page view; a null view means no
 * pageable text (the painter draws nothing and the tap closes).
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
function syncRoP3DialoguePaging(c, snap) {
  const key = rop3DialogueKey(snap);
  if (!key) { resetRoP3DialoguePaging(c); return null; }
  if (c.state.dialogue.key !== key) beginRoP3DialoguePaging(c, key);
  const d = snap.dialogue;
  const view = resolveRop3DialoguePageView(d.rawText, c.state.dialogue.pageIndex, { mode: d.mode ?? 0, opcode: d.opcode ?? null });
  if (!view) return null;
  c.state.dialogue.pageIndex = view.pageIndex;
  c.state.dialogue.pageCount = view.pageCount;
  c.state.dialogue.hasMore = view.hasMore;
  return view;
}

/**
 * One OK tap over a dialogue: turn the page while one remains, else ask
 * the VM to advance (native closes only at the whole string). Never
 * skips to the end, never closes early; the caller repaints.
 * @param {any} c
 * @returns {'none'|'skipping'|'dwell'|'reveal'|'page'|'close'}
 */
function rop3AdvanceDialogueTap(c) {
  const session = rop3Vm(c);
  const live = session.snapshot();
  if (live.wait !== 'dialogue' || !live.dialogue) return 'none';
  if (live.skipping === true) return 'skipping'; // keys ignored while skip holds
  // [rop3-parity-vm] counted box: keyPressedInTextBox @0x48c28 ignores OK
  // (even the reveal-complete) while the [em+0x80] dwell is > 0.
  if (Number.isInteger(live.dialogue.dwell) && live.dialogue.dwell > 0) return 'dwell';
  // [p3-G2] OK-to-complete the typing (audit dialogue-typewriter-missing):
  // EventMgr_keyPressedInTextBox @0x48c44 — while EventMgr_isProceedTalk
  // @0x417bc says (+0x98 < +0x9c) the FIRST OK jumps the cursor to the
  // page end (@0x48c88 ldr r3,[r4,#0x9c] / @0x48c8c str r3,[r4,#0x98])
  // and is SWALLOWED (pop @0x48c90) — no page turn, no close. The
  // cursor jump itself lives in boot (completeDialogueReveal).
  const rop3Key = c.rop3.completeDialogueReveal(); // [rop3-parity-dialogue] the native box owns pages too
  if (rop3Key === 'reveal') {
    c.canvas.dataset.rop3DialogueReveal = 'completed';
    return 'reveal';
  }
  const view = rop3Key === 'close' ? null : syncRoP3DialoguePaging(c, live);
  if (view && view.hasMore) {
    c.state.dialogue.pageIndex += 1;
    c.canvas.dataset.rop3DialogueTurn = `${c.state.dialogue.pageIndex + 1}/${c.state.dialogue.pageCount}`;
    return 'page';
  }
  // keyPressedInTextBox @0x48c84 (initTextBox) and @0x48ccc (initBattleTextBox
  // when [em+0x74] is set @0x48c70) both clear the box and leave the next
  // instruction for the following tickEvent (@0x4bf08/@0x4bf6c).
  if (typeof session.acknowledgeDialogueClose === 'function') {
    session.acknowledgeDialogueClose();
  } else {
    session.advanceDialogue();
  }
  resetRoP3DialoguePaging(c);
  return 'close';
}

/* ----------------------------- tap routing ------------------------------ */

/**
 * The pre-game QuickSave notice owner (SysMenu_checkTouchPoint 0x55cf8).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function routeRop3PreGameSaveTap(c, lx, ly) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  if (rop3QuickSaveState(host) === 0 && shell.leaf?.kind === 'sys') {
    // A manual notice leaves SysMenu_checkTouchPoint @0x55cf8 live:
    // the scan runs through the same SysMenu element (and its inherited
    // title touch bank) and dispatches SysMenu_select(curSel).
    return `leaf:${c.rop3PreGameSysTap(lx, ly)}`;
  }
  if (host.saves.saveStep === 4) return handleBlockedSaveTouch(host.saves, c.patchPolicy ?? null);
  const r = host.saves.tap();
  return `quicksave:${rop3QuickSaveVerdict(r)}`;
}

/**
 * The pre-game shell surface owners in native precedence order.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
function routeRop3PreGameSurfaceTap(c, lx, ly) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  if (shell.front) return `front:${host.front.handlePointer(lx, ly) ?? 'none'}`;
  if (shell.collection) return `collection:${c.handleRoP3CollectionTap(lx, ly)}`;
  if (shell.titleLeaf) return `title-leaf:${c.rop3DeferTitleLeafTap(lx, ly)}`; // [P3-C27] Render-tail act
  if (shell.leaf?.kind === 'timeline') return `leaf:${c.rop3NbTap(lx, ly)}`;
  if (shell.leaf?.kind === 'sys') return `leaf:${c.rop3PreGameSysTap(lx, ly)}`;
  if (shell.menu) return `menu:${c.rop3GameMenuTap(lx, ly)}`;
  return null;
}

/**
 * Route a pre-game (title / shell / collection / save notice) tap.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function routeRoP3PreGameTap(c, lx, ly) {
  if (rop3LoadWhat5Pending(c)) return 'consume-no-owner';
  const host = rop3AdapterHost(c);
  if (host.saves?.quickSavePopup
    && (rop3QuickSaveState(host) !== 0 || rop3ShellOf(c).leaf?.kind === 'sys')) {
    return routeRop3PreGameSaveTap(c, lx, ly);
  }
  const surface = routeRop3PreGameSurfaceTap(c, lx, ly);
  if (surface !== null) return surface;
  if (host.saves?.quickSavePopup && !host.saves.quickSavePopup.deferred) {
    const isManual = typeof host.saves?.status === 'function' && host.saves.status()?.quickSaveState === 0;
    if (isManual) {
      // [S07-R2-12] Manual save notice belongs strictly to SysMenu (SysMenu_checkTouchPoint @0x55cf8).
      // Outside of SysMenu, it must not intercept pointer input.
      return `title:${host.title.handlePointer(lx, ly) ?? 'none'}`;
    }
    if (host.saves.saveStep === 4) return handleBlockedSaveTouch(host.saves, c.patchPolicy ?? null);
    const r = host.saves.tap();
    return `quicksave:${rop3QuickSaveVerdict(r, { defer: true })}`;
  }
  return `title:${host.title.handlePointer(lx, ly) ?? 'none'}`;
}

/**
 * Whether the in-game QuickSave notice owns the tap frame: a scripted save
 * (state 1) always does; a manual notice (state 0) only through SysMenu.
 * @param {any} host
 * @param {any} shell
 * @returns {boolean}
 */
function rop3InGameSaveOwnsTap(host, shell) {
  if (!host.saves?.quickSavePopup) return false;
  return !(rop3QuickSaveState(host) === 0 && shell.leaf?.kind !== 'sys');
}

/**
 * The in-game QuickSave notice tap leg (QuickSave_checkTouchPoint 0x52444 /
 * SysMenu_checkTouchPoint 0x55cf8 ownership split).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null} null when the notice does not own this frame
 */
function routeRop3InGameSaveTap(c, lx, ly) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  if (!rop3InGameSaveOwnsTap(host, shell)) return null;
  // [p3-G3] quicksave-done-popup-tap-trap: QuickSave_checkTouchPoint
  // @0x52444-@0x52454 is literally `mvn r0,#4 (= -5 OK); bl
  // MainFrame_KeyPressed @0x6da88; b MainFrame_initTouchPoint @0x6e1d8`
  // — ANY point is the OK key (the only dismiss path on a touch phone).
  // The port swallowed every tap (the DONE popup soft-locked touch-only
  // players); the tap now rides the machine's own OK leg.
  // [P3-C33 / A-01] SysMenu_checkTouchPoint @0x55cf8 takes a tap only at step 1
  // (anywhere = OK, @0x55dd0-@0x55e18) and step 0. Step 4 (the 0x14 noSave refusal)
  // branches to @0x55d94/MainFrame_initTouchPoint and ignores canvas taps; only an OK
  // re-select (@0x56800-@0x5680c) closes it.
  // A manual notice (state 0) is SysMenu's: SysMenu_checkTouchPoint
  // @0x55cf8 is only reached from SysMenu_Render @0x5700c. After a tab
  // change (SysMenu_KeyPressed @0x59738 -> GameMenu_LeftRight @0x56318
  // -> GameMenu_select @0x55c68) CharMenu_Render @0x33f34 owns the frame
  // and its CharMenu_checkTouchPoint @0x33c0c dispatches CLR for act
  // 15004 without reading or clearing _iSaveStep (0x33ce4 -> 0x33e00).
  // The scripted QuickSave (state 1) keeps its QuickSave_checkTouchPoint
  // @0x52444 ownership anywhere.
  // [S08-V01-HELP-OWNER] SysMenu_select @0x567b8/@0x567a8 opens Help/Quit
  // through *_OnMsgOpen, which installs its own element callbacks via
  // MainFrame_ElementAt (HelpMenu_OnMsgOpen @0x52d48): the subleaf owns
  // touch from then on, while the native save word stays frozen
  // (SysMenu_Render @0x5700c stops running, so neither ProcessSave nor
  // the touch check runs). Route the tap through the active subleaf
  // instead of latching another System OK into the save machine.
  const sysSubLeafOwnsTap = Boolean(shell?.leaf?.kind === 'sys' && shell.leaf.subLeaf);
  if (sysSubLeafOwnsTap) {
    // HelpMenu_Render @0x56d80-@0x56d98 and QuitGame_Render
    // @0x56adc-@0x56ae8 return before their touch check while the
    // in-game paper is still moving (paper != 0xe), so the act
    // MainFrame_PointPress stored through stuOnEvent @0x6e498 stays
    // pending and the first settled render consumes it
    // (@0x56ee8/@0x56efc, QuitGame @0x56c84). Queue every Help/Quit
    // press, not only the settled ones: the subleaf tap gate
    // (rop3SysSubLeafTap) keeps it until its own render opens.
    return `shell:${c.rop3DeferShellTap(lx, ly)}`;
  }
  if (host.saves.saveStep === 4) return handleBlockedSaveTouch(host.saves, c.patchPolicy ?? null);
  return routeRop3ManualSaveTap(c, lx, ly, host, shell);
}

/**
 * [S15-07 / S08-V01] Manual save: SysMenu_checkTouchPoint 0x55cf8 runs AFTER
 * SysMenu_ProcessSave 0x5703c, so a tap during steps 3/2 or step 1 is retained
 * (MainFrame_setTouchPoint 0x6e0f4) and the render tail consumes it.
 * Scripted QuickSave keeps the immediate QuickSave_checkTouchPoint 0x52444 / -5 swallow.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @param {any} host
 * @param {any} shell
 * @returns {string}
 */
function routeRop3ManualSaveTap(c, lx, ly, host, shell) {
  const tapX = lx ?? null;
  const tapY = ly ?? null;
  let act = -1;
  if (tapX !== null && tapY !== null && typeof c.rop3LeafBankAct === 'function' && shell?.leaf?.kind === 'sys') {
    act = c.rop3LeafBankAct('sys', tapX, tapY)?.act ?? -1;
  }
  const r = host.saves.tap(tapX, tapY, act);
  // [S08-V01-STALE-ACT] This press latched a fresh point, so it
  // supersedes any older shell act (stuOnEvent @0x8fc5c overwrites the
  // live act on every press; the shell route cannot run while the
  // popup stands, so a queued shell act is always older): drop it so
  // the render consumes the touch once.
  if (r?.deferred === true) c.state.shell.shellPendingTap = null;
  if (r?.closed === true) c.publishRoP3VmState();
  return `quicksave:${rop3QuickSaveVerdict(r, { defer: true })}`;
}

/**
 * Terminal waits own their painted surfaces; each has its own press rule.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
function routeRop3TerminalTap(c, snap, lx, ly) {
  const host = rop3AdapterHost(c);
  if (snap.wait === 'gameover') {
    c.ensureRoP3GameOverMount();
    return `gameover:${host.gameover.handlePointer(lx, ly) ?? 'none'}`;
  }
  if (snap.wait === 'credits') {
    c.ensureRoP3CreditsMount();
    return `credits:${host.credits.handlePointer(lx, ly) ?? 'none'}`;
  }
  return null;
}

/**
 * EventMgr_checkTouchPoint 0x49878 zone test FIRST: the left softkey is
 * 0x23, but EventMgr_Proc 0x49948 applies it once. Two DOWNs before that
 * Proc keep the first positive X.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function routeRop3SkipTap(c, lx, ly) {
  return c.queueRoP3EventTouch(lx, ly, 'skip') ? 'skip:latched' : 'skip:busy';
}

/**
 * A dialogue DOWN: every key is ignored while _bSkipEvent holds (0x37914),
 * otherwise the point is latched for the next EventMgr_Proc.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function routeRop3DialogueTap(c, snap, lx, ly) {
  if (snap.skipping === true) {
    // Every key is ignored while _bSkipEvent holds (@0x37914): the
    // tap is consumed and the skip tick owns progress.
    return 'skip:consume';
  }
  // [S05-02] Native MainFrame_ElementPointXY @0x6e298 / setTouchPoint @0x6e0f4:
  // Touch down latches the first coordinate while pendingX > 0; it performs NO textbox action at DOWN.
  // EventMgr_Proc @0x49924 -> checkTouchPoint @0x49878 delivers KeyPressed(-5) during the next Process phase.
  const pending = c.state.frame.dialogueTouchPending ?? c.rop3?.dialogueTouchPending ?? null;
  // One EventMgr point: a skip/popup/close-up/select X > 0 already
  // holds the slot (MainFrame_setTouchPoint @0x6e120).
  const eventHeld = typeof c.rop3EventPointHeld === 'function' && c.rop3EventPointHeld();
  if (eventHeld || (pending && pending.lx > 0)) return 'dialogue:busy';
  c.state.frame.eventTouchPending = null;
  c.state.frame.selectTouchPending = null;
  const pt = { lx: Math.trunc(lx), ly: Math.trunc(ly) };
  c.state.frame.dialogueTouchPending = pt;
  if (c.rop3) c.rop3.dialogueTouchPending = pt;
  return 'dialogue:latched';
}

/**
 * [p3-G3] select-tap-commits-row-zero + select-right-softkey-opens-menu
 * + select-surface-never-mounted: the tap answers through the MOUNTED
 * select surface. EventMgr_checkTouchPoint 0x49878 (select-live):
 * answered guard (0x4989c), RIGHT softkey zone FIRST (0x498ac
 * bl MainFrame_checkPointSoftKey2 0x6dde8 -> 0x498d0 `mvn r0,#0xf`
 * injects -16 -> the EventMgr_KeyPressed 0x49804 arm pauses the
 * clocks and opens GameMenu_OnMsgOpen(0,1) 0x59108 with the SELECT
 * LEFT PARKED), then EventMgr_checkTouchSelect 0x41dc4 walks the row
 * rects: a NON-cursor row MOVES the cursor (0x41f10 strhne), the
 * CURSOR row injects -5 (confirm 0x41f20), a row miss is an inert
 * consume. respondSelect(0) from any point is gone.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function routeRop3SelectTap(c, snap, lx, ly) {
  const shell = rop3ShellOf(c);
  if (shell.menu !== null || shell.leaf !== null) {
    // The parked select under an open GameMenu: the shell owns input.
    if (shell.menu) return `shell:${c.rop3DeferShellTap(lx, ly)}`;
    if (shell.leaf?.kind === 'item') return `shell:${c.rop3DeferQmTap(lx, ly)}`;
    if (shell.leaf?.nb) return `shell:${c.rop3DeferNbTap(lx, ly)}`;
    return `shell:${rop3AdapterHost(c).menu.handlePointer(lx, ly) ?? 'none'}`;
  }
  c.syncRoP3SelectMount(snap);
  // [S01-04] Native EventMgr_OnMsgEvent @0x41f54 -> MainFrame_setTouchPoint @0x6e0f4:
  // Latch signed16 coordinates; refuse replacement while pendingX > 0.
  // EventMgr_Proc @0x49924 polls touch and consumes via EventMgr_checkTouchPoint @0x49878,
  // calling rop3Host.select.handlePointer before clearing with initTouchPoint @0x6e1d8.
  const selectHeld = typeof c.rop3EventPointHeld === 'function' && c.rop3EventPointHeld();
  if (selectHeld || (c.state.frame.selectTouchPending?.lx ?? 0) > 0) return 'select:busy';
  c.state.frame.eventTouchPending = null;
  c.state.frame.dialogueTouchPending = null;
  if (c.rop3) c.rop3.dialogueTouchPending = null;
  c.state.frame.selectTouchPending = { lx: Math.trunc(lx), ly: Math.trunc(ly) };
  return 'select:latched';
}

/**
 * Over the QuickMenu the notice is EventMgr_isNtPopup: the bag's own
 * checkTouchPoint answers it (-5 -> Item_checkGetItemList, 0x87ba0).
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function routeRop3PopupTap(c, snap, lx, ly) {
  const shell = rop3ShellOf(c);
  if (rop3ItemQmOpen(shell)) return `shell:${rop3AdapterHost(c).menu.handlePointer(lx, ly) ?? 'none'}`;
  if (c.rop3.session.popupAckedThisFrame?.() === true) return 'popup:ack-wait';
  return c.queueRoP3EventTouch(lx, ly, 'popup') ? 'popup:latched' : 'popup:busy';
}

/**
 * EventMgr wait legs: popup notice and op53 close-up hold.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
function routeRop3EventWaitTap(c, snap, lx, ly) {
  if (snap.wait === 'popup') return routeRop3PopupTap(c, snap, lx, ly);
  if (snap.wait === 'closeUp') {
    // [rop3-parity-vm] op53 close-up hold: the OK arm @0x497dc-0x497f4
    // runs from EventMgr_Proc, not from the pointer callback.
    return c.queueRoP3EventTouch(lx, ly, 'closeUp') ? 'closeUp:latched' : 'closeUp:busy';
  }
  return null;
}

/**
 * MiniGame_checkTouchPoint 0x7d0f0: the popup gate or the slot's
 * stu walk; at most ONE injected key per touch.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function routeRop3MinigameTap(c, lx, ly) {
  if (!c.state.mini.active) c.mountRoP3Minigame();
  const mini = c.state.mini.active;
  if (!mini) return 'minigame-unmounted';
  const act = mini.stu ? mini.stu.onEvent(TOUCH_PRESS, lx, ly) : -1;
  // [S14-02] MainFrame_setTouchPointTime @0x6e3b8: 0x6e3dc-0x6e3ec reads
  // signed _tPointX and returns while it is > 0, so only the first
  // admitted DOWN since the frame's MainFrame_initTouchPoint fills x/y
  // and reaches the act==15000 KeyPressed(-5) at 0x6e42c-0x6e448.
  // stuOnEvent still runs for every admitted DOWN (0x6e498).
  const firstPress = !((mini.touchPointX | 0) > 0);
  if (firstPress) mini.touchPointX = lx;
  // [P3-C39] slots 8/9: MainFrame_PointPress @0x6e464 -> stuOnEvent (@0x6e498) -> nBASE_PointPress =
  // MainFrame_setTouchPointTime @0x6e3b8, which sends MiniGame_KeyPressed(-5) AT THE PRESS for act 15000
  // (@0x6e440/@0x6e448). The frame's checkTouchPoint still runs (routine @0x7d1d0 is a no-op in play;
  // the popup preamble closes INTRO/RESULT exactly once — KeyPressed latches only on NOKEY @0x7d75c).
  const pressKey = firstPress ? rop3MiniPointTimeKey(mini.slot, act) : null;
  if (pressKey !== null) c.rop3MiniStep({ type: 'key', key: pressKey });
  const out = c.rop3MiniStep({ type: 'touch', act }); // consumed by the next frame's checkTouchPoint @0x7d0f0
  // v6 admission (mid 197): the DOWN is tracked however the guest
  // answers it, so the later UP has a gesture to close (a resolve
  // inside the step leaves nothing mounted to track).
  if (out === 'loader') return 'minigame:loading';
  return pressKey !== null ? 'minigame:touch:press' : 'minigame:touch';
}

/**
 * _eventManager+0x370 (op62/op48 GameFrame_loadTitleImg 0x3ec18) is the
 * SIGNED map-title banner counter: while the title wait owns the frame
 * EVERY tap is swallowed by the GameFrame_KeyProc 0x44d58 acceptance
 * gate ABOVE the key jump table — an inert consume, never a world
 * dispatch or a cursor move. The rAF pump frees the banner (and the
 * wait) at step 25. This is H6's banner arm: the resolver's generic
 * busy gate can only name `busy`, never the banner gate.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function routeRop3BannerTap(c, lx, ly) {
  c.rop3PublishWorldGate('banner');
  c.canvas.dataset.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'banner', mapId: c.rop3.session.mapId });
  c.canvas.dataset.rop3WorldVerb = 'refused:banner';
  return 'consume-gated:banner';
}

/**
 * [P3-C42] The HUD band (T_D_IG page 0) exists only on the GameFrame element:
 * QuickMenu_setState 0x87ef0 stuSetPage()s it away (stuSetPage 0x90154 =
 * stuClear + attach), MissionMenu/MiniMap set 0xa/0xc, and the GameMenu
 * rebinds the stu bank to td/T_D_GM (GameMenu_LoadRes 0x590dc, back only at
 * GameFrame_loadFromGameMenu 0x4f92c). While any shell surface is up its own
 * pages answer EVERY tap — the band is never asked, not even as a miss fallback.
 * GameFrame_PointPress 0x6e464 hands every tap (HUD hit, miss or inert) to the
 * press seam (stuOnEvent 0x6e498 + MainFrame_setTouchPoint 0x6e0f4).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string | Promise<string>}
 */
function routeRop3WorldTap(c, lx, ly) {
  const shell = rop3ShellOf(c);
  const host = rop3AdapterHost(c);
  const hud = (shell.menu || shell.leaf) ? null : host.hud?.handlePointer(lx, ly);
  if (hud && hud.startsWith('key:')) return `hud:${hud}`;
  // GameMenu Render tail: only a settled sheet consumes a stored act
  // (every *_Render returns before its checkTouchPoint while the paper
  // moves); a moving sheet retains the queued act in stu slot.
  if (shell.menu) return `shell:${c.rop3DeferShellTap(lx, ly)}`;
  if (shell.leaf?.kind === 'item') return `shell:${c.rop3DeferQmTap(lx, ly)}`;
  if (shell.leaf?.nb) return `shell:${c.rop3DeferNbTap(lx, ly)}`;
  if (shell.leaf) return `shell:${host.menu.handlePointer(lx, ly) ?? 'none'}`;
  return c.handleRoP3WorldTap(lx, ly);
}

/**
 * The in-game tap owners in native precedence order; the first matching
 * owner consumes the tap and publishes its verdict.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {string | Promise<string>}
 */
function routeRoP3InGameTap(c, snap, lx, ly) {
  const host = rop3AdapterHost(c);
  if (host.menu.status().popup) return `quicksave:${host.menu.handlePointer(lx, ly) ?? 'none'}`;
  const saveVerdict = routeRop3InGameSaveTap(c, lx, ly);
  if (saveVerdict !== null) return saveVerdict;
  const terminal = routeRop3TerminalTap(c, snap, lx, ly);
  if (terminal !== null) return terminal;
  if (isRoP3SkipPoint(lx, ly) && rop3SkipEntryAllows(snap)) return routeRop3SkipTap(c, lx, ly);
  if (snap.wait === 'dialogue') return routeRop3DialogueTap(c, snap, lx, ly);
  if (snap.wait === 'select') return routeRop3SelectTap(c, snap, lx, ly);
  const waitVerdict = routeRop3EventWaitTap(c, snap, lx, ly);
  if (waitVerdict !== null) return waitVerdict;
  if (snap.wait === 'minigame') return routeRop3MinigameTap(c, lx, ly);
  // [rop3-host-r4]
  if (snap.wait === 'screenFx' || snap.wait === 'delay' || snap.wait === 'yield') {
    // EventMgr_Render @0x4c02c early-exits while tickEvent == 0 (a fade /
    // screen effect / delay owns the interpreter): the touch never reaches
    // the textbox or the world. Consume it with NO state change.
    return 'consume-fade';
  }
  if (snap.wait === 'title') return routeRop3BannerTap(c, lx, ly);
  return routeRop3WorldTap(c, lx, ly);
}

/**
 * The shared logical tap router (canvas pointer, margin clamp and deferred
 * replay all land here). Returns after the first owner answers.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<void>}
 */
async function routeRoP3LogicalTap(c, lx, ly) {
  try { rop3AdapterHost(c).audio.noteGesture(); } catch { /* expected: autoplay retry is best-effort */ }
  let snap;
  try { snap = rop3Vm(c).snapshot(); } catch { /* expected: a torn-down VM has no snapshot */ return; }
  if (snap.error) return;
  const res = c.state.session.gameStarted
    ? routeRoP3InGameTap(c, snap, lx, ly)
    : routeRoP3PreGameTap(c, lx, ly);
  const verdict = typeof (/** @type {any} */ (res))?.then === 'function' ? await res : res;
  c.canvas.dataset.rop3SoftkeyTap = `${lx},${ly}:${verdict}`;
}

/* --------------------------- pointer softkey ---------------------------- */

/**
 * Pack-3 presenter owns DOWN as well as the MOVE/UP path in
 * eventLogicalPoint. Without it, the CSS quad projection stays.
 * @param {any} c
 * @param {PointerEvent} event
 * @returns {Promise<void>}
 */
async function handleRoP3SoftkeyTap(c, event) {
  const canvas = c.canvas;
  if (typeof canvas.rop3DisplayPoint === 'function') {
    const point = c.eventLogicalPoint(event);
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    await routeRoP3LogicalTap(c, point.x, point.y);
    return;
  }
  const rect = canvas.getBoundingClientRect?.();
  if (!rect || !rect.width || !rect.height) return;
  const clamped = c.clampTouchToFrame(
    ((event.clientX - rect.left) * 240) / rect.width,
    ((event.clientY - rect.top) * 400) / rect.height,
  );
  if (!clamped) return;
  await routeRoP3LogicalTap(c, clamped.x, clamped.y);
}

/**
 * Shared tap-run wrapper (single serialized dispatch): live/fault gates,
 * primary button filter, gesture admission and error surface.
 * @param {any} c
 * @param {PointerEvent} event
 * @returns {void}
 */
function runRoP3SoftkeyTap(c, event) {
  if (c.state.session.nativeFaulted) return;
  if (!c.rop3InputLive()) return;
  if (rop3HandoffPending(c)) return; // LoadFrame MainFrame_Null touch/key owner
  if (!c.isPrimaryPointerButton(event)) return;
  const p = c.eventLogicalPoint(event);
  if (!p) return;
  const result = c.state.input.gesture.pointerDown(event, p.x, p.y);
  for (const entry of result.flushed) c.rop3DeliverTouchUp(entry);
  if (!result.admitted) return;
  if (c.state.input.softkeyTapBusy) return;
  c.state.input.softkeyTapBusy = true;
  handleRoP3SoftkeyTap(c, event)
    .catch(/** @param {any} error @returns {any} */ (error) => {
      c.canvas.dataset.rop3SoftkeyError = String((/** @type {any} */ (error))?.message ?? error);
      c.canvas.dataset.rop3WorldInput = String((/** @type {any} */ (error))?.message ?? error);
    })
    .finally(() => { c.state.input.softkeyTapBusy = false; });
}

/* ---------------------------- keyboard owners ---------------------------- */

/**
 * The raw-key pre-game owners (digits / '*' / '#').
 * @param {any} c
 * @param {any} event
 * @param {string} key
 * @returns {void}
 */
function handleRoP3RawPreGameKeydown(c, event, key) {
  if (rop3LoadWhat5Pending(c)) { consumeRop3Key(c, event, String(key), 'none'); return; }
  if (consumeRop3PreGameSysDigit(c, event, key)) return;
  if (consumeRop3PreGameQuickSave(c, event, key)) return;
  const verdict = routeRop3RawPreGameOwner(c, key);
  if (verdict !== null) consumeRop3Key(c, event, String(key), verdict);
}

/**
 * SysMenu_KeyPressed 0x59754 tails to GameMenu_LeftRight 0x56318 with no
 * _iSaveStep test. Digits belong to the open SysMenu, and rop3PreGameSysKey
 * parks the manual notice on the way out.
 * @param {any} c
 * @param {any} event
 * @param {string} key
 * @returns {boolean} true when consumed
 */
function consumeRop3PreGameSysDigit(c, event, key) {
  const shell = rop3ShellOf(c);
  if (shell.leaf?.kind !== 'sys' || shell.leaf.subLeaf) return false;
  if (key !== '1' && key !== '3') return false;
  consumeRop3Key(c, event, key, c.rop3PreGameSysKey(key));
  return true;
}

/**
 * A parked notice (deferred) is not the key owner. Unmapped digits follow
 * the mapped branch's same guard.
 * @param {any} c
 * @param {any} event
 * @param {string} key
 * @returns {boolean} true when consumed
 */
function consumeRop3PreGameQuickSave(c, event, key) {
  const host = rop3AdapterHost(c);
  if (!host.saves?.quickSavePopup || host.saves.quickSavePopup.deferred === true) return false;
  const r = host.saves.handleKey(key);
  consumeRop3Key(c, event, String(key), `quicksave:${rop3SaveLedgerVerdict(r, host.saves)}`);
  return true;
}

/**
 * The pre-game leaf digit arm: moving papers win, TimeLine latches every
 * phone keypad code, other pre-game leaves keep the strip arm.
 * @param {any} c
 * @param {any} leaf
 * @param {string} key
 * @returns {string}
 */
function routeRop3RawPreGameLeafDigit(c, leaf, key) {
  if (isMovingPaperMot(leaf.paper?.paperMot)) return 'paper-moving';
  // S12-06: TimeLine_KeyPressed latches 1/3 for TimeLine_KeyProc
  // (@0x541c8, 0x5a0bc); other pre-game leaves keep the strip arm.
  if (leaf.kind === 'timeline') return c.rop3PreGameTimeLineKey(key);
  return c.rop3GameMenuTabSelect(key === '3', `key:${key}`);
}

/**
 * S12-06: TimeLine_KeyPressed 0x541c8 stores EVERY phone keypad code,
 * including the digits/hash the browser does not map to a menu action.
 * @param {any} c
 * @param {any} leaf
 * @param {string} key
 * @returns {string}
 */
function routeRop3TimeLineRawDigit(c, leaf, key) {
  if (isMovingPaperMot(leaf.paper?.paperMot)) return 'paper-moving';
  const code = key === '*' ? 0x2a : key === '#' ? 0x23 : (/** @type {any} */ (ROP3_NB_NATIVE_KEY))[key];
  return `leaf:${c.rop3NbKey(code, `key:${key}`)}`;
}

// NetMenu state 30 takes '1' (0x31) as OK (@0x83238); the main menu takes '#' (0x23) as SurveyMain (@0x71114).
/**
 * The title MainMenu_KeyPressed digit owner.
 * @param {any} host
 * @param {string} key
 * @returns {string | null}
 */
function routeRop3TitleNativeDigit(host, key) {
  const code = (/** @type {any} */ (ROP3_NATIVE_PHONE_KEYS))[key];
  if (code === undefined) return null;
  const res = host.title.nativeKey(code);
  if (res !== 'none' && res !== null && res !== undefined) return `title:${res}`;
  return null;
}

/**
 * The raw-key pre-game leaf owners (front / options title leaf / leaf digits
 * / TimeLine phone digits).
 * @param {any} c
 * @param {any} shell
 * @param {string} key
 * @param {boolean} digit13
 * @param {boolean} phoneDigit
 * @returns {string | null}
 */
function routeRop3RawPreGameLeafOwner(c, shell, key, digit13, phoneDigit) {
  if (shell.front && key === '1') return `front:${rop3AdapterHost(c).front.handleKey(0x31)}`;
  if (shell.titleLeaf?.kind === 'opt' && digit13) {
    return c.rop3TitleLeafKeyNative(key === '3' ? 0x33 : 0x31, `key:${key}`);
  }
  if (shell.leaf && !shell.leaf.subLeaf && digit13) return routeRop3RawPreGameLeafDigit(c, shell.leaf, key);
  if (shell.leaf?.kind === 'timeline' && !shell.leaf.subLeaf && phoneDigit) {
    return routeRop3TimeLineRawDigit(c, shell.leaf, key);
  }
  return null;
}

/**
 * The raw-key pre-game collection / menu strip owners.
 * @param {any} c
 * @param {any} shell
 * @param {string} key
 * @param {boolean} digit13
 * @param {boolean} phoneDigit
 * @returns {string | null}
 */
function routeRop3RawPreGameCollectionOwner(c, shell, key, digit13, phoneDigit) {
  // S12-06: the ACTIVE collection element owns every key
  // (MainFrame_KeyPressed @0x6da88 dispatches the unchanged code;
  // KeywordMenu_OnMsgOpen @0x6ca10 installs KeywordMenu_KeyPressed
  // @0x6b958 in both game modes). It stores 0x31/0x33 at @0x6b9a0
  // with no immediate-action branch (@0x6ba8c/@0x6ba94 return), and
  // KeywordMenu_KeyProc @0x6cdfc clears them out-of-game (@0x6cf4c/
  // @0x6cf54 -> @0x6d028, _bInGame test @0x6d038 falls to the @0x6cf88
  // clear): no tab switch. So 1/3 reach the open KeywordMenu before
  // the parent strip's digit-drop arm below.
  if (shell.collection && shell.collection.view === 'KeywordMenu' && digit13) {
    return `collection:${c.rop3CollKey((/** @type {any} */ (ROP3_NB_NATIVE_KEY))[key], `key:${key}`)}`;
  }
  // GameMenu_KeyPressed @0x563a8: the digit aliases are dead on this
  // touch build (0x563c0 `bne` over the remap; table @0x564f0/@0x564f8
  // -> @0x5651c return), so '1'/'3' are consumed with no effect on the
  // strip. LEFT/RIGHT and the keypad 4/6 keep the tab arm @0x56548.
  if (shell.menu && digit13) return 'menu:digit-dropped';
  if (shell.collection && phoneDigit) {
    const code = key === '*' ? 0x2a : key === '#' ? 0x23 : (/** @type {any} */ (ROP3_NB_NATIVE_KEY))[key];
    return `collection:${c.rop3CollKey(code, `key:${key}`)}`;
  }
  return null;
}

/**
 * The raw-key pre-game owner chain (front / title leaf / leaves / collection
 * / menu strip / title MainMenu).
 * @param {any} c
 * @param {string} key
 * @returns {string | null}
 */
function routeRop3RawPreGameOwner(c, key) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  const digit13 = key === '3' || key === '1';
  const phoneDigit = key === '0' || key === '7' || key === '9' || key === '*' || key === '#';
  const leafVerdict = routeRop3RawPreGameLeafOwner(c, shell, key, digit13, phoneDigit);
  if (leafVerdict !== null) return leafVerdict;
  const collectionVerdict = routeRop3RawPreGameCollectionOwner(c, shell, key, digit13, phoneDigit);
  if (collectionVerdict !== null) return collectionVerdict;
  if (!shell.front && !shell.collection && !shell.titleLeaf && !shell.leaf) {
    return routeRop3TitleNativeDigit(host, key);
  }
  return null;
}

/**
 * The raw-key in-game minigame owner: the mounted surface gets the raw key
 * (RoP2 mount parity — its minigame branch owns the raw key path).
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
function consumeRop3MinigameRawKey(c, event) {
  if (!c.state.mini.active) c.mountRoP3Minigame();
  const mini = c.state.mini.active;
  const mgKey = mini ? c.rop3MiniKeyForEvent(event) : null;
  if (mgKey === null) return;
  const out = c.rop3MiniStep({ type: 'key', key: mgKey });
  consumeRop3Key(c, event, String(event.key), `minigame${out === 'loader' ? ':loading' : ''}`);
}

/**
 * [UD-1] while a SCRIPTED save notice stands the QuickSave element owns
 * EVERY key (QuickSave_KeyPressed 0x53020 ignores the code): digits/'*'/'#'
 * never fall through to the skip or hudKey legs under it.
 * @param {any} c
 * @param {any} event
 * @param {string} key
 * @returns {boolean} true when consumed
 */
function consumeRop3SavedRawKey(c, event, key) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  if (!host.saves?.quickSavePopup) return false;
  // ORIGINAL-BUG P3-S15-R2-01: a manual notice is not modal for
  // whichever element owns the frame. SysMenu_KeyPressed @0x59730
  // hands 1/3 to GameMenu_LeftRight @0x56318, and CharMenu_KeyPressed
  // @0x33ed0-@0x33ef0 (only _bInGame is tested) forwards the next
  // digit the same way, leaving _iSaveStep at 1. Scripted
  // QuickSave_KeyPressed @0x53020 still owns every key.
  const manualOwner = rop3QuickSaveState(host) === 0 && Boolean(shell.menu);
  if (manualOwner) {
    const owner = shell.leaf?.kind ?? 'menu';
    const out = host.menu.handleKey(key);
    consumeRop3Key(c, event, String(key), `leaf:${owner}:${out ?? 'none'}`);
    return true;
  }
  const r = host.saves.handleKey(key);
  if (r?.closed === true) c.publishRoP3VmState();
  consumeRop3Key(c, event, String(key), `quicksave:${rop3SaveLedgerVerdict(r, host.saves)}`);
  return true;
}

/**
 * QuickMenu_KeyPressed 0x89a4c state switch 0x89a74: notice states 4..7
 * ignore the key value (4 -> setState(2), 5..7 -> setState(0)). Phone key 0
 * (0x30) has no GameFrame arm but must still reach the active bag, where it
 * dismisses a failure page.
 * @param {any} c
 * @param {any} event
 * @param {string} key
 * @returns {boolean} true when consumed
 */
function consumeRop3ItemZeroKey(c, event, key) {
  if (key !== '0' || !rop3ItemQmOpen(rop3ShellOf(c))) return false;
  c.rop3QmKeyNative(0x30, 'key:0');
  consumeRop3Key(c, event, '0', 'leaf:item');
  return true;
}

/**
 * EventMgr_KeyPressed 0x49740-0x49750: '#' over a notice popup
 * acknowledges it through EventMgr_closeEvtPopup 0x419d8, the same
 * result as OK. An item QuickMenu owns its own notice keys.
 * @param {any} c
 * @param {any} snap
 * @param {any} event
 * @param {string} key
 * @returns {boolean} true when consumed
 */
function consumeRop3PopupHashKey(c, snap, event, key) {
  if (key !== '#' || snap.wait !== 'popup' || snap.skipping === true || rop3ItemQmOpen(rop3ShellOf(c))) return false;
  if (c.rop3.session.popupAckedThisFrame?.() === true) {
    consumeRop3Key(c, event, '#', 'popup:ack-wait');
    return true;
  }
  c.rop3.session.dismissPopup();
  void c.rop3RepaintAfterTap().catch(() => { /* expected: repaint best-effort */ });
  c.publishRoP3VmState();
  consumeRop3Key(c, event, '#', 'popup');
  return true;
}

// EventMgr_KeyPressed @0x49670/@0x49754-@0x49778: the game-over
// input guard reads em+0x503 — once freeGameOver wrote 0xff during
// the black cleanup draw, the EventMgr owns input even though
// opcode 18 stays held until the next frame, and '#' arms
// _bSkipEvent (@0x49774) instead of reaching the terminal owner.
// The port retires the adapter at the end of the black cleanup
// slice, so a retired adapter releases '#' to the skip arm below;
// every other key still lands on the (inert) terminal owner,
// exactly like the native swallow.
/**
 * The raw-key terminal owner plus the '#' skip arm.
 * @param {any} c
 * @param {any} snap
 * @param {any} event
 * @param {string} key
 * @returns {string | null | undefined} verdict to publish; null when the '#'
 * skip arm already consumed the key; undefined when no terminal arm applies
 */
function routeRop3TerminalRawKey(c, snap, event, key) {
  const host = rop3AdapterHost(c);
  const releasedSkip = key === '#' && snap.wait === 'gameover'
    && snap.skipping !== true && host.gameover?.status?.().inputRetired === true;
  if (snap.wait === 'gameover' && !releasedSkip) {
    // EventMgr_keyStaff @0x41858 / QuickSave_KeyPressed @0x53020: the
    // terminal owners accept EVERY native keypad key (neither tests the
    // code in its phase), not only the mapped subset.
    c.ensureRoP3GameOverMount();
    return host.gameover.handleKey(key) ?? null;
  }
  if (snap.wait === 'credits') {
    c.ensureRoP3CreditsMount();
    return host.credits.handleKey(key) ?? null;
  }
  // EventMgr_KeyPressed @0x49740-@0x49778 arms _bSkipEvent on key
  // 0x23 (the '#' phone key) for every non-select event wait; only
  // skip/gameover/staff/select/notice-popup gates divert it. A
  // cleanup-retired gameover releases '#' here too (see above).
  if (releasedSkip || (key === '#' && rop3SkipEntryAllows(snap) && !rop3ItemQmOpen(rop3ShellOf(c)))) {
    try { c.rop3.session.setSkipEvent(true); } catch { /* expected: skip arm seam best-effort */ }
    c.state.input.skipTaps += 1;
    c.publishRoP3VmState();
    c.canvas.dataset.rop3Skip = `skip:0x23:${c.state.input.skipTaps}`;
    resetRoP3DialoguePaging(c);
    consumeRop3Key(c, event, '#', 'skip:0x23');
    return null;
  }
  return undefined;
}

// [p3-G3] gamemenu-digit-aliases-and-cancel-guard (the strip's
// GameMenu_KeyPressed @0x563a8 drops '1'/'3' on this touch build:
// @0x563c0 `cmp r3,#0; bne 0x563dc` skips the remap and the table
// @0x564f0/@0x564f8 returns at @0x5651c; the key is still
// dispatched to the element and comes back inert) and
// room-idle-keyboard-inert
// (GameFrame_KeyProc @0x50ed8: '1' @0x5112c initUseChar +
// Cursor_changeCursor(0), '3' @0x51104 QuickMenu, '7' @0x510f0
// MissionMenu, '9' @0x51144 MiniMap, [P3-C23] '*' @0x5106c the
// situation key 0x2a — the latter four ride the SAME hudKey seam
// the band taps drive, under the same KeyProc acceptance gate the
// world taps use).
// QuickMenu_InvenKey @0x897fc has no 0x37/0x39 arm: keys 7/9 are
// consumed by the ACTIVE element (the bag) and never open the
// MissionMenu/MiniMap. MissionMenu/MiniMap leaves keep their own
// 0x37/0x39 KeyPressed (nb) and GameFrame's '3' toggles the bag.
// [S12-11] GameMenu_KeyPressed @0x563b8: touch phone disables 1/3 tab shortcuts on main strip.
// S12-05: in-game notebook leaves accept shortcut 0 (illustration close-up) and 1/3 (tab switch).
// S12-06: TimeLine_KeyPressed @0x541c8 / KeywordMenu_KeyPressed @0x6b9a0 store EVERY
// admitted code; unused 7/9/*/# occupy the latch and block competitors until Proc.
// S08-11: GameMenu_LeftRight is the OptMainMenu/SysMenu 1/3 arm too: a mounted
// Options/System main sheet or parent strip forwards 1/3 into menu.handleKey.
/**
 * The notebook / GameMenu strip digit and cancel arm gate.
 * @param {any} shell
 * @param {string} key
 * @returns {boolean}
 */
function rop3MenuTabKeyApplies(shell, key) {
  const leaf = shell.leaf;
  const notebookArm = Boolean(leaf?.nb) && (
    (['char', 'keyword', 'timeline'].includes(leaf.kind) && key === '0')
    || (['keyword', 'timeline'].includes(leaf.kind) && (key === '7' || key === '9' || key === '*' || key === '#'))
  );
  const stripArm = Boolean(shell.menu) && (key === '1' || key === '3')
    && (!leaf || (!leaf.subLeaf && !leaf.detail));
  return notebookArm || stripArm;
}

/**
 * The room shortcut gate: no shell owner, idle VM, no retiring popup and an
 * empty func queue. The digits ride the EXACT band-softkey route (H14
 * contract app.js:19850 — "the HUD band stays live (its softkeys toggle the
 * shell through the hudKey seam)").
 * @param {any} c
 * @param {any} snap
 * @param {string} key
 * @returns {boolean}
 */
function rop3RoomShortcutApplies(c, snap, key) {
  const shell = rop3ShellOf(c);
  const leafOwnsKey = Boolean(shell.leaf) && !shell.leaf.nb
    && !(key === '3' && shell.leaf.kind === 'item');
  if (shell.menu || leafOwnsKey) return false;
  if (snap.wait !== null && snap.wait !== undefined) return false;
  if (c.rop3.session?._popupRetirePending) return false;
  if (c.rop3.session?.popupAckedThisFrame?.() === true) return false;
  if ((c.rop3.session?.funcQueue?.length ?? 0) !== 0) return false;
  return key === '1' || key === '3' || key === '7' || key === '9' || key === '*';
}

/**
 * The idle-room raw key gate ('0' / '#'): World3 key latch only while no
 * shell surface, wait, retiring popup or queued script owns the frame.
 * @param {any} c
 * @param {any} snap
 * @param {string} key
 * @returns {boolean}
 */
function rop3WorldRawKeyApplies(c, snap, key) {
  const shell = rop3ShellOf(c);
  if (shell.menu || shell.leaf) return false;
  if (snap.wait !== null && snap.wait !== undefined) return false;
  if (c.rop3.session?._popupRetirePending) return false;
  if (c.rop3.session?.popupAckedThisFrame?.() === true) return false;
  if ((c.rop3.session?.funcQueue?.length ?? 0) !== 0) return false;
  return key === '0' || key === '#';
}

/**
 * QuickMenu_KeyPressed 0x89a4c: while the bag owns the frame every raw
 * keypad key goes to QuickMenu_InvenKey, never to a world shortcut
 * ('7' 0x89934 and '9' return without opening anything). '3' is
 * GameFrame's own QuickMenu toggle arm (0x33 0x51104), so it rides the
 * hudKey latch below and closes the bag via QuickMenu_InvenKey 0x89924.
 * QuickMenu failure notices (states 4..7) dismiss on any keypad key,
 * including 0, 7, 9, *, and #.
 * @param {any} c
 * @param {any} snap
 * @param {string} key
 * @returns {string | null}
 */
function routeRop3RawGameOwner(c, snap, key) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  if (shell.leaf?.kind === 'item' && ROP3_ITEM_RAW_KEYS.has(key)) return host.menu.handleKey(key);
  if (rop3MenuTabKeyApplies(shell, key)) return host.menu.handleKey(key);
  if (rop3RoomShortcutApplies(c, snap, key)) {
    // Every room shortcut (including '1') goes through the ONE
    // GameFrame_KeyPressed latch: hudKey queues it while the KeyProc
    // gate is closed and the room tick dispatches it later.
    const k = (/** @type {any} */ (ROP3_ROOM_SHORTCUT_KEY))[key]; // [P3-C23] keypad '*' = 0x2a (KeyProc table slot @0x5102c)
    const out = c.state.session.sessionObj.hudKey(k);
    if (k === 0x31 && typeof out === 'string' && out.startsWith('world:')) return out;
    return `hud:0x${k.toString(16)}`;
  }
  // [p3-G3] room-idle-keyboard-inert: GameFrame_KeyProc @0x50ed8 over
  // the idle room — '0'/'#' latch the World3 key word.
  if (rop3WorldRawKeyApplies(c, snap, key)) {
    rop3WorldKeyDown(c, key);
    return `world:key-latched:${key}`;
  }
  return null;
}

/**
 * Latches a raw world key through World3 (GameFrame_KeyProc 0x50ed8).
 * @param {any} c
 * @param {string} key
 * @returns {void}
 */
function rop3WorldKeyDown(c, key) {
  rop3Vm(c).world3KeyDown(key.charCodeAt(0), performance.now());
}

/**
 * The raw-key in-game owner chain (minigame / saves notice / item zero /
 * popup hash / terminal / element / room / world).
 * @param {any} c
 * @param {any} event
 * @param {string} key
 * @returns {void}
 */
function handleRoP3RawInGameKeydown(c, event, key) {
  let snap;
  try { snap = rop3Vm(c).snapshot(); } catch { /* expected: a torn-down VM has no snapshot */ return; }
  if (snap.error) return;
  if (snap.wait === 'minigame' || c.state.mini.active) { consumeRop3MinigameRawKey(c, event); return; }
  if (consumeRop3SavedRawKey(c, event, key)) return;
  if (consumeRop3ItemZeroKey(c, event, key)) return;
  if (consumeRop3PopupHashKey(c, snap, event, key)) return;
  const terminal = routeRop3TerminalRawKey(c, snap, event, key);
  if (terminal !== undefined) {
    if (terminal !== null) consumeRop3Key(c, event, String(key), terminal);
    return;
  }
  const verdict = routeRop3RawGameOwner(c, snap, key);
  if (verdict !== null && verdict !== undefined) consumeRop3Key(c, event, String(key), verdict);
}

/**
 * The raw-key owner (the mapped aliases do not cover digits / '*' / '#').
 * @param {any} c
 * @param {any} event
 * @param {string} key
 * @returns {void}
 */
function handleRoP3RawKeydown(c, event, key) {
  if (!c.state.session.gameStarted) { handleRoP3RawPreGameKeydown(c, event, key); return; }
  handleRoP3RawInGameKeydown(c, event, key);
}

/**
 * NetMenu state 30 accepts OK (-5) or '1' (0x31) but not numeric '5' (0x35)
 * unless ROP3-B18 is on. ORIGINAL-BUG P3-S08-R2-V02: NetMenu_KeyPressed
 * state 30 0x83234 accepts -5 or 0x31 only; 0x35 falls through to the
 * return 0x82f04. CashMain_KeyPressed 0x70260 and RankMain_KeyPressed
 * 0x70328 accept both -5 and 0x35. GameFrame_KeyProc sends both -5
 * (0x50f70) and 0x35 (0x51058) to 0x511a8, so the in-room alias stays.
 * OptMainMenu_KeyPressed 0x59da0 is a separate jump table and is not this arm.
 * @param {any} c
 * @param {string} key
 * @param {string} mapped
 * @returns {number}
 */
function routeRop3FrontNativeKey(c, key, mapped) {
  if (key === '5') return rop3AdapterHost(c)?.patchOn?.('ROP3-B18', 'rop3OnKey:netMenuDigit5') ? -5 : 0x35;
  return (/** @type {any} */ (ROP3_OPT_NATIVE_KEY))[mapped];
}

/**
 * The mapped-alias pre-game save notice owner.
 * ORIGINAL-BUG P3-S15-R2-01: a manual System save notice leaves
 * SysMenu_KeyPressed 0x59600 live (no _iSaveStep guard in its key table),
 * so arrows/OK/digits still reach the hidden System menu. Only the scripted
 * QuickSave_KeyPressed 0x53020 owns every key.
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function routeRop3MappedPreGameSaveKey(c, mapped) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  if (rop3QuickSaveState(host) === 0 && shell.leaf?.kind === 'sys') return `leaf:${c.rop3PreGameSysKey(mapped)}`;
  const r = host.saves.handleKey(mapped);
  return `quicksave:${rop3SaveLedgerVerdict(r, host.saves)}`;
}

/**
 * The mapped-alias pre-game shell surface owners.
 * @param {any} c
 * @param {string} key
 * @param {string} mapped
 * @returns {string | null}
 */
function routeRop3MappedPreGameSurfaceKey(c, key, mapped) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  // toWipiKey (classes.dex code_item 0x3d634): KEYCODE_5 (12) -> 0x35;
  // KEYCODE_ENTER (66) and KEYCODE_DPAD_CENTER (23) -> -5.
  // ORIGINAL-BUG P3-S08-R2-V02: NetMenu state 30 accepts OK (-5) or '1' (0x31) but not numeric '5' (0x35)
  // NetMenu_KeyPressed state 30 @0x83234 accepts -5 or 0x31 only;
  // 0x35 falls through to the return @0x82f04. CashMain_KeyPressed
  // @0x70260 and RankMain_KeyPressed @0x70328 accept both -5 and 0x35.
  // GameFrame_KeyProc sends both -5 (@0x50f70) and 0x35 (@0x51058) to
  // @0x511a8, so the in-room alias stays. OptMainMenu_KeyPressed
  // @0x59da0 is a separate jump table and is not this arm.
  if (shell.front) return `front:${host.front.handleKey(routeRop3FrontNativeKey(c, key, mapped)) ?? 'none'}`;
  if (shell.collection) return `collection:${c.rop3CollKey((/** @type {any} */ (ROP3_NB_NATIVE_KEY))[mapped], `key:${mapped}`)}`; // the element's KeyPressed
  if (shell.titleLeaf) return c.rop3TitleLeafKey(mapped);
  if (shell.leaf?.kind === 'timeline') return c.rop3PreGameTimeLineKey(mapped);
  if (shell.leaf?.kind === 'sys') return `leaf:${c.rop3PreGameSysKey(mapped)}`;
  if (shell.menu) return `menu:${host.menu.handleKey(mapped)}`;
  return null;
}

/**
 * The mapped-alias pre-game owner chain (load latch / save notice / front /
 * collection / title leaf / leaves / menu / title).
 * @param {any} c
 * @param {string} key
 * @param {string} mapped
 * @returns {string}
 */
function routeRop3MappedPreGameKey(c, key, mapped) {
  if (rop3LoadWhat5Pending(c)) return 'none';
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  if (host.saves?.quickSavePopup && (rop3QuickSaveState(host) !== 0 || shell.leaf?.kind === 'sys')) {
    return routeRop3MappedPreGameSaveKey(c, mapped);
  }
  const surface = routeRop3MappedPreGameSurfaceKey(c, key, mapped);
  if (surface !== null) return surface;
  if (host.saves?.quickSavePopup && !host.saves.quickSavePopup.deferred) {
    const isManual = typeof host.saves?.status === 'function' && host.saves.status()?.quickSaveState === 0;
    if (isManual) {
      // [S07-R2-12] Manual save notice belongs strictly to SysMenu (SysMenu_KeyPressed @0x59600).
      // Native Help CLR tails to MainMenu_OnMsgOpen(0) @0x595c0, and MainMenu_KeyPressed
      // handles OK/UD without any save-step gate (0x70ffc, 0x71008, 0x71120).
      // Outside of SysMenu, it must not intercept keys.
      return host.title.handleKey(mapped);
    }
    const r = host.saves.handleKey(mapped);
    return `quicksave:${rop3SaveLedgerVerdict(r, host.saves)}`;
  }
  return host.title.handleKey(mapped);
}

/**
 * The in-game save notice's mapped-key owner.
 * @param {any} c
 * @param {string} mapped
 * @returns {string | null}
 */
function routeRop3MappedInGameSaveKey(c, mapped) {
  // SysMenu_KeyPressed @0x59600-@0x59764: the manual save's CLR tail
  // calls DetailMenu_Close without reading _iSaveStep — the notice is
  // NOT modal for CLR. Only QuickSave_KeyPressed @0x53020 (the
  // scripted collection save) swallows every key. The pending write
  // stays parked until SysMenu_Render drives ProcessSave again
  // (mark the notice deferred so the pump stops ticking it here).
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  const saveState = rop3QuickSaveState(host);
  const savePopup = host.saves.quickSavePopup;
  const manualSys = shell.menu && shell.leaf?.kind === 'sys' && !shell.leaf.subLeaf;
  if (saveState === 0 && shell.menu) { // The manual save's keyboard owner is SysMenu_KeyPressed @0x59600:
    if (manualSys && host.patchOn?.('ROP3-B04', 'rop3OnKey:modalSave', { mapped })) {
      return c.rop3HandleModalManualSaveKey(mapped);
    }
    if (manualSys && mapped === 'CLR') {
      // ORIGINAL-BUG P3-S06-19: SysMenu_KeyPressed @0x59760-64 tail-calls
      // DetailMenu_Close without reading _iSaveStep, so the save notice
      // is not modal for CLR; the pending write is parked off-screen
      // and the next SysMenu_OnMsgOpen entry zeroes it away.
      savePopup.deferred = true;
      return `quicksave:clr:${c.rop3CloseLeaf('key:CLR')}`;
    }
    // ORIGINAL-BUG P3-S15-R2-01: the manual notice is not modal for the
    // System element either: SysMenu_KeyPressed @0x59768 dispatches OK
    // to SysMenu_select(curSel) @0x5674c and @0x5977c sends UP/DOWN to
    // MenuFrame_keyUpDown, so the hidden cursor/row actions still run
    // (the Save row closes at step 1, but Help @0x567b8 opens and
    // leaves _iSaveStep = 1).
    return `menu:${host.menu.handleKey(mapped)}`;
  }
  if (saveState === 0 && savePopup?.deferred) {
    // A deferred manual notice with no element (the CLR bypass left it
    // parked): it is not the active key owner, so drop it and let the
    // room key through.
    host.saves.dismiss?.();
    if (mapped === 'CLR') { c.state.session.sessionObj.hudKey(-16); return 'hud:-16:gamemenu'; }
    return null;
  }
  return `quicksave:${host.saves.handleKey(mapped)?.step ?? 'none'}`;
}

/**
 * The mounted minigame owns the native key path (MiniGame_KeyPressed
 * 0x7d720): raw keypad codes — the INTRO / RESULT popup gate (OK/CLR) and
 * each family's own CLR arm ride on these. Native has no quit button; none
 * is wired here.
 * @param {any} c
 * @param {any} event
 * @returns {string | null} null after consuming (or when the edge is inert)
 */
function routeRop3MappedMinigameKey(c, event) {
  if (!c.state.mini.active) c.mountRoP3Minigame();
  const mini = c.state.mini.active;
  const mgKey = mini ? c.rop3MiniKeyForEvent(event) : null;
  if (mgKey === null) return null;
  const out = c.rop3MiniStep({ type: 'key', key: mgKey });
  consumeRop3Key(c, event, String(event.key), `minigame${out === 'loader' ? ':loading' : ''}`);
  return null;
}

/**
 * [p3-G3] keyboard-dead-in-dialogue-waits: the EventMgr_KeyPressed
 * 0x4964c legs the port never wired — dialogue OK pages/closes, the
 * select up/down pair moves the cursor, select OK commits the CURSOR
 * row, select CANCEL(-16) opens the GameMenu over the parked select
 * (0x49804), popup OK releases. The pump no longer eats the wait
 * first, so these keys are the live path. The VM mutation is
 * synchronous; the repaint rides a `void` continuation (a keydown
 * handler must never await before preventDefault — RoP2 mount
 * parity: its idle-OK leg 16218 dispatches `void rop2IdlePressOk()`).
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function rop3WaitKeyApplies(c, snap) {
  if (snap.wait === 'dialogue' || snap.wait === 'select' || snap.wait === 'popup' || snap.wait === 'closeUp') return true;
  if (c.rop3.session?._popupRetirePending === true || c.rop3.session?._dialogueRetirePending === true) return true;
  if (c.rop3.session?.popupAckedThisFrame?.() === true) return true;
  return (c.rop3.session?.funcQueue?.length ?? 0) > 0;
}

/**
 * The mapped-alias in-game owner chain.
 * @param {any} c
 * @param {any} snap
 * @param {string} key
 * @param {string} mapped
 * @param {any} event
 * @returns {string | null}
 */
function routeRop3MappedInGameKey(c, snap, key, mapped, event) {
  const host = rop3AdapterHost(c);
  const shell = rop3ShellOf(c);
  if (host.menu.status().popup) return host.menu.handleKey(mapped);
  // [rop3-host-r4] The QuickSave modal (saves adapter step machine) is a
  // separate surface from the menu popup: route the key to it first while
  // its popup is open (QuickSave_KeyPressed @0x53020: OK releases).
  if (host.saves.quickSavePopup) return routeRop3MappedInGameSaveKey(c, mapped);
  if (snap.wait === 'gameover') { c.ensureRoP3GameOverMount(); return host.gameover.handleKey(mapped); }
  if (snap.wait === 'credits') { c.ensureRoP3CreditsMount(); return host.credits.handleKey(mapped); }
  if (snap.wait === 'minigame' || c.state.mini.active) return routeRop3MappedMinigameKey(c, event);
  if (shell.menu || shell.leaf) return host.menu.handleKey(mapped);
  if (rop3WaitKeyApplies(c, snap)) return c.rop3WaitKeySync(snap, mapped);
  // [p3-G3] room-idle-keyboard-inert: GameFrame_KeyProc @0x50ed8 over
  // the idle room — direction pair -> Cursor_moveAndCheck @0x36c3c 5 px
  // steps (@0x36d4c moveY(-5) UP / @0x36cc4 moveY(+5) DOWN / @0x36d90
  // moveX(-5) LEFT / @0x36d08 moveX(+5) RIGHT — browser digits keep
  // the host convention: 2 = DOWN, 8 = UP), OK -> Cursor_pressOkKey
  // @0x35afc (edge wins over the latched hotspot), CLR -> -16 arm.
  if (snap.wait === null) return c.rop3RoomIdleKeySync(mapped, key);
  return null;
}

/**
 * The mapped-alias keydown owner (Escape/Backspace/Enter/space/5/arrows/
 * keypad digits).
 * @param {any} c
 * @param {any} event
 * @param {string} mapped
 * @param {string} key
 * @returns {void}
 */
function handleRoP3AliasKeydown(c, event, mapped, key) {
  let snap;
  try { snap = rop3Vm(c).snapshot(); } catch { /* expected: a torn-down VM has no snapshot */ return; }
  if (snap.error) return;
  let verdict;
  try {
    verdict = c.state.session.gameStarted
      ? routeRop3MappedInGameKey(c, snap, key, mapped, event)
      : routeRop3MappedPreGameKey(c, key, mapped);
  } catch (error) {
    c.canvas.dataset.rop3HostError = String((/** @type {any} */ (error))?.message ?? error);
    return;
  }
  if (verdict === null || verdict === undefined) return;
  consumeRop3Key(c, event, mapped, verdict);
}

/**
 * The document keydown owner. Named (not anonymous) so the committed host
 * tests can extract and drive the production routing.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {void}
 */
function handleRoP3Keydown(c, event) {
  if (!c.gate.isCurrent(c.token)) return;
  if (c.state.session.nativeFaulted) return;
  // v6 lambda188 (@0x3cea8) drops key DOWN/UP while a pause is
  // requested: hidden keys never gesture, unlock, or dispatch.
  if (!c.rop3InputLive()) return;
  if (c.isEditableKeyTarget(event.target)) return;
  try { rop3AdapterHost(c).audio.noteGesture(); } catch { /* expected: D-6 keyboard-only autoplay unlock (best-effort) */ }
  // LoadFrame_setLoadWhat @0x6d750 tail-calls LoadFrame_SetElementFunc
  // @0x6d6f4, which installs MainFrame_NullKey for both key handlers
  // immediately (element slots LoadFrame_Process @0x6d8cc,
  // LoadFrame_Render @0x6d77c, MainFrame_NullKey @0x6dadc twice). Until
  // LoadFrame_Process runs on the next Process phase the loader owns
  // input: the key is inert, never delivered to the old save/event owner.
  if (rop3HandoffPending(c)) {
    consumeRop3Key(c, event, String(event.key), 'loader-inert');
    return;
  }
  // [p3-G3] browser-digit-0-quicksave-alias — '0' IS A NATIVE KEYPAD CODE.
  // GameFrame_KeyProc @0x50ed8 caps its table at `cmp r3,#0x49` @0x50f38, so
  // 0x30 '0' -> table idx 64 @0x51044 -> shared default arm @0x51098 ->
  // isDirectionKey @0x4f740 false -> @0x510dc resets the stored key word:
  // '0' is INERT in the room. It is also Digi slot 4's digit-10 input
  // (MiniGame contract.js 0x30 -> 10, a live served family), so it must
  // reach the minigame leg. The native manual save is the GameMenu sys row
  // 'save' @15006 -> SysMenu_select(1) @0x5674c; no browser key carries it
  // (the APK's only QuickSave_OnMsgOpen callers pass r0 = 1).
  // The former in-room F5 browser shortcut bypassed the GameFrame latch and
  // the pending confirm; it is not a web-platform adaptation, so it is gone.
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  const mapped = (/** @type {any} */ (ROP3_BROWSER_KEY_TO_NATIVE))[event.key] ?? null;
  if (!mapped) { handleRoP3RawKeydown(c, event, event.key); return; }
  handleRoP3AliasKeydown(c, event, mapped, event.key);
}

/* ----------------------------- keyup owners ------------------------------ */

/**
 * The keyup mapping set (Escape/Backspace/Enter/space/arrows/'*'/'#'/digits).
 * @param {string} key
 * @returns {boolean}
 */
function isRop3MappedKeyup(key) {
  return key === 'Escape' || key === 'Backspace' || key === 'Enter' || key === ' '
    || key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight'
    || key === '*' || key === '#' || (typeof key === 'string' && key.length === 1 && key >= '0' && key <= '9');
}

/**
 * Release-family hold (slots 8/9): the gauge gains while OK is HELD
 * (MiniGame_KeyReleased 0x78ce8 clears the stamp; the press half is
 * MainFrame_setTouchPointTime 0x6e3b8 in the tap leg; the release half here
 * and in rop3DeliverTouchUp is setTouchReleaseTime 0x6e32c). Key-up and
 * pointer-up both release the hold; other families ignore keyup edges entirely.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when the mounted minigame owned the edge
 */
function releaseRop3MinigameKey(c, event) {
  if (!c.state.mini.active) return false;
  const mgKey = c.rop3MiniKeyForEvent(event);
  if (mgKey !== null) c.rop3MiniStep({ type: 'keyup', key: mgKey }); // MiniGame_KeyReleased @0x78ce8 (every slot)
  return true;
}

/**
 * ORIGINAL-BUG P3-S12-R2-09: CharMenu_OnMsgOpen 0x34064, CharInfoMenu 0x32a58,
 * CharDscMenu 0x3214c and GameMenu_OnMsgOpen 0x591d8 install MainFrame_NullKey
 * as the key-release callback, while KeywordMenu 0x6ca10 and TimeLine 0x54f54
 * install active KeyReleased callbacks. Releasing a key under char/sys owners leaves
 * the shared native _iKeyCode latch intact.
 * @param {any} c
 * @param {any} nb
 * @returns {void}
 */
function releaseRop3NotebookKey(c, nb) {
  const view = nb.view;
  if (view === 'keyword' || view === 'keyworddsc' || view === 'timeline') {
    c.rop3NbKeyRelease(); // KeywordMenu_KeyReleased @0x6b7ec / TimeLine_KeyReleased @0x53f2c
  }
  c.clearRop3NotebookHold();
}

/**
 * The idle-room keyup tail: clear the hold and release the World3 latch
 * (GameFrame_KeyReleased 0x511fc clears the one latch).
 * @param {any} c
 * @returns {void}
 */
function releaseRop3IdleWorldKey(c) {
  c.clearRop3NotebookHold();
  let snap = null;
  try { snap = rop3Vm(c)?.snapshot?.(); } catch { /* expected: idle key release only */ }
  if (!c.state.session.gameStarted) return;
  const shell = rop3ShellOf(c);
  if (shell?.menu || shell?.leaf) return;
  if (snap !== null && snap !== undefined && snap.wait !== null && snap.wait !== undefined) return;
  try { c.rop3.session?.world3KeyUp?.(); } catch { /* expected: idle key release only */ } // GameFrame_KeyReleased @0x511fc clears the one latch
}

/**
 * The document keyup owner.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {void}
 */
function handleRoP3Keyup(c, event) {
  if (!c.gate.isCurrent(c.token)) return;
  if (c.state.session.nativeFaulted) return;
  // v6 lambda188 (@0x3cea8): a hidden key UP is dropped, never delivered.
  if (!c.rop3InputLive()) return;
  if (rop3HandoffPending(c)) return; // LoadFrame MainFrame_NullKey owns the edge
  if (!isRop3MappedKeyup(event.key)) return;
  if (releaseRop3MinigameKey(c, event)) return;
  const shell = rop3ShellOf(c);
  if (shell?.collection) { c.rop3CollKeyRelease(); return; }
  if (shell?.leaf?.nb) { releaseRop3NotebookKey(c, shell.leaf.nb); return; }
  releaseRop3IdleWorldKey(c);
}

/* ---------------------------- pointer owners ---------------------------- */

/**
 * Only a TRACKED touch is a release (v6 197 gate): a bare/foreign UP must
 * never clear the keyboard-created GameFrame latch.
 * @param {any} c
 * @param {PointerEvent} event
 * @returns {void}
 */
function handleRoP3PointerUp(c, event) {
  c.rop3ReleaseTrackedTouchHold(event);
}

/**
 * v6 ACTION_CANCEL (mid 181 0x3cad0): a tracked touch answers with a
 * release exactly like a lift; an untracked cancel is silent.
 * @param {any} c
 * @returns {void}
 */
function handleRoP3PointerCancel(c) {
  c.rop3ReleaseTrackedTouchHold();
}

/* ---------------------------- listener install --------------------------- */

/**
 * Bind one listener, tolerating a non-browser host.
 * @param {any} target
 * @param {string} type
 * @param {(event: any) => void} handler
 * @param {any} options
 * @returns {void}
 */
function bindRop3Listener(target, type, handler, options) {
  try {
    target.addEventListener(type, handler, options);
  } catch {
    /* expected: non-browser host */
  }
}

/**
 * Bind the host input boundary (gesture ownership) onto `c.state.input`.
 * @param {any} c
 * @returns {void}
 */
function bindRop3HostBoundary(c) {
  if (typeof c.bindPackHostInput !== 'function') return;
  try {
    c.state.input.hostBoundary = c.bindPackHostInput(
      c.state.input.gesture, c.rop3InputLive, c.eventLogicalPoint, c.rop3DeliverTouchUp,
    );
  } catch {
    /* expected: non-DOM host without the input helper set */
  }
}

/**
 * Attach the pointer/keyboard listeners on the canvas and the document.
 * @param {any} c
 * @returns {void}
 */
function attachRop3InputListeners(c) {
  const canvas = c.canvas;
  const doc = c.doc;
  if (canvas && typeof canvas.addEventListener === 'function') {
    bindRop3Listener(canvas, 'pointerdown', (event) => runRoP3SoftkeyTap(c, event), c.listenerOpts);
    bindRop3Listener(canvas, 'pointerup', (event) => handleRoP3PointerUp(c, event), c.listenerOpts);
    bindRop3Listener(canvas, 'pointercancel', () => handleRoP3PointerCancel(c), c.listenerOpts);
  }
  // The pack branch never calls boot(), so the margin clamp gets the SAME
  // wrapper (the event carries the out-of-frame point; handleRoP3SoftkeyTap
  // folds it onto the native frame edge).
  if (typeof c.setMarginTapHandler === 'function') {
    try {
      c.setMarginTapHandler(/** @param {any} clamped @param {any} event @returns {any} */ (clamped, event) => {
        if (!clamped) return;
        runRoP3SoftkeyTap(c, event);
      });
    } catch {
      /* expected: non-browser host without a margin tap helper */
    }
  }
  if (doc && typeof doc.addEventListener === 'function') {
    bindRop3Listener(doc, 'keydown', (event) => handleRoP3Keydown(c, event), c.captureOpts);
    bindRop3Listener(doc, 'keyup', (event) => handleRoP3Keyup(c, event), c.listenerOpts);
  }
  bindRop3HostBoundary(c);
}

/**
 * Install the Pack-3 input router lane on the shared host context `c`.
 * All mutable host state is read/written through `c.state`; `c.rop3`,
 * `c.canvas`, `c.doc` and the cross-lane methods are used dynamically so
 * the eventual cutover in `src/packs/rop3/index.js` stays a pure call swap.
 * @param {any} c
 * @returns {any} the installed api object (also assigned onto `c`)
 */
export function createRop3InputRouterHost(c) {
  if (!c?.state) throw new Error('createRop3InputRouterHost: host context state is required');
  const api = {
    /** @param {any} snap @returns {string | null} */
    rop3DialogueKey: /** @param {any} snap @returns {any} */ (snap) => rop3DialogueKey(snap),
    /** @param {any} snap @returns {any} */
    syncRoP3DialoguePaging: /** @param {any} snap @returns {any} */ (snap) => syncRoP3DialoguePaging(c, snap),
    /** @returns {'none'|'skipping'|'dwell'|'reveal'|'page'|'close'} */
    rop3AdvanceDialogueTap: () => rop3AdvanceDialogueTap(c),
    /** @param {number} lx @param {number} ly @returns {Promise<void>} */
    routeRoP3LogicalTap: /** @param {any} lx @param {any} ly @returns {any} */ (lx, ly) => routeRoP3LogicalTap(c, lx, ly),
    /** @param {PointerEvent} event @returns {Promise<void>} */
    handleRoP3SoftkeyTap: /** @param {any} event @returns {any} */ (event) => handleRoP3SoftkeyTap(c, event),
    /** @param {PointerEvent} event @returns {void} */
    runRoP3SoftkeyTap: /** @param {any} event @returns {any} */ (event) => runRoP3SoftkeyTap(c, event),
    /** @param {KeyboardEvent} event @returns {void} */
    handleRoP3Keydown: /** @param {any} event @returns {any} */ (event) => handleRoP3Keydown(c, event),
    /** @param {KeyboardEvent} event @returns {void} */
    handleRoP3Keyup: /** @param {any} event @returns {any} */ (event) => handleRoP3Keyup(c, event),
    /** @param {PointerEvent} event @returns {void} */
    handleRoP3PointerUp: /** @param {any} event @returns {any} */ (event) => handleRoP3PointerUp(c, event),
    /** @returns {void} */
    handleRoP3PointerCancel: () => handleRoP3PointerCancel(c),
    /** @returns {void} */
    attachRop3InputListeners: () => attachRop3InputListeners(c),
  };
  Object.assign(c, api);
  return api;
}
