/** GAME-PACK 4 (RoP4) minigame surface — the host-side component op34 mounts.
 *
 * Native ground (all `libroomofprey4.arm32`; every address pins a claim):
 * - Launch: op34 case `@0x8b814` width 4 hands
 *   `{gameIdx @ev+0xd6, strTok @ev+0xd7, winEvt @ev+0xd8, loseEvt @ev+0xd9}`
 *   where d8 is WIN and d9 is LOSE (the opposite of the recon SUC/FAIL
 *   labels). TickEvent `@0x8935c` constructs the MiniGame object, resolves
 *   strTok via getString `@0xa00c8`, calls MiniGame::Initialize `@0xb26d0`
 *   (pairs TimerPause(0) `@0x91cd8`), sets `[ev+#0xf4] := 1`.
 * - Verdict: MiniGame::Result `@0xafc1c` latches exactly once (`[this+0xe]`)
 *   and forwards the bool unchanged to FinishMiniGame `@0x89810`, which
 *   dispatches CheckAndDoEvent(ev, trigger 0xFF, bool ? ev+0xf5 : ev+0xf6)
 *   with ev+0xf5 <- d8 / ev+0xf6 <- d9, after TimerPause(1) and FreeMiniGame
 *   (-> `[ev+#0xf4] := 2`, UI 0x13 re-enable). Verdicts write NO bank.
 * - Tick: EventMgr::Process `@0x8acd8` ticks MiniGame::Process `@0xb0818`
 *   every frame (`@0x8ada8`); the QTE poll `@0x8ad50` runs BEFORE the
 *   minigame tick `@0x8ada8` (see `./qte.js` POLL_ORDER_QTE_FIRST).
 *
 * What this module is: the op34 mount point. `mountMinigame(launch)` takes
 * the exact op34 hand-off (`{gameIdx, prompt, winEvt: d8, loseEvt: d9,
 * data}`), builds the host session via `launchMinigame` WITHOUT altering
 * the host contract, renders board state as pure data via `describe()`
 * (cells, gap, budgets, cursors — never pixels, never images), routes input
 * to the session's own injectors, and samples the one-shot verdict
 * TRANSITION via `takeResult()` exactly once. The commit to the script
 * (`vm.resolveMinigame(bool)`, the FinishMiniGame tail) is the app host's
 * call, made once with the sampled bool.
 *
 * PLAY-MIRROR (deliberate seam — read before "simplifying"): the host
 * sessions auto-fire Result during play (BlockPuzzle processTick,
 * Synchro cap, DoorBlock submit, Lock turn, KeyPad attempt all latch the
 * session), while the VM's `resolveMinigame` models Result+Finish together
 * and its latch guard (`bxne lr` analogue) turns a second resolve into a
 * silent no-op that never dispatches. So interactive play happens on the
 * surface-owned session built here, and the VM-parked session is latched
 * exactly once by the host's single `resolveMinigame(bool)` commit with the
 * sampled bool. `mirrorLaunchOf(liveSession)` recovers equivalent launch
 * args from a freshly parked VM session (mount-time only: unlatched and
 * unplayed — anything else throws fail-closed). Both sessions carry the
 * same `{gameIdx, prompt, d8, d9}` routing, so the sampled dispatch
 * `{trigger 0xFF, event: bool ? d8 : d9}` is the dispatch the commit fires.
 *
 * Preserved shapes (do NOT smooth — each is asserted in the test):
 * - MicroScope (2/3) has no IN-GAME verdict: `MiniGame::Result` has no
 *   caller in the family, so `resolve()` on the host session throws. Its
 *   native end is the scenario clock's `FinishMiniGame(false)` arm
 *   (@0x928d4/@0x92924, H1/timer4 lane) — the surface's clock hook is
 *   `loseToClock()` (session.finish(false) -> the d9 dispatch the host
 *   commits through `resolveMinigame(false)`); `close()` ->
 *   `closeWithoutVerdict()` stays as the port's no-dispatch close and has
 *   NO native counterpart (P4-D). Advances wrap: focus limit 2 (idx 2) /
 *   3 (idx 3), the next advance RESETS the viewer (`@0xacff4-@0xacffc`,
 *   no sfx), pans only in states 2/3 (sfx 0x68c).
 * - DoorBlock FSM6 / Result(0) `@0xafe08` and Lock FSM3 / Result(0)
 *   `@0xafc90` are DEAD (no writer sets the FSM): the surface exposes no
 *   path to `tryEnterFsm6`/`tryEnterFsm3`, which throw.
 * - KeyPad (7/8/9): the session's OPEN injectors are routed — mode 0
 *   `injectKeyBit` (12-cell bit map) and mode 1 `injectWheelBit` (multi-tap
 *   encoder) — via `pressBit(bit)` / `pressCell(cell)` (the `@0xad3ec`
 *   touch-bit -> code table, binary-verified). The session's own
 *   `injectPad`/`injectWheel`/`injectTouch` still throw UNKNOWN (the
 *   `@0xb1e14` band immediates are not tabulated); `submit(code)` keeps the
 *   stub's exact-match verdict path.
 *
 * UNFITTED geometry (deliberate — device pass required, do NOT fit here):
 * - Block touch bands (`bandMapY`/`bandMapX @0xb21f0`): tile-centre bytes
 *   coincide numerically with the band edges, so a naive centre sits ON a
 *   boundary (`>` is strict: `py == oy+0x20` maps to band 1, not 2).
 *   No rounding rule is baked in. The surface exposes `pressTile(a, b)`
 *   driving `moveTile` directly; the raw `pressTouch(px, py, ox, oy)` is
 *   exposed UNSHIFTED for the device pass only. The HOST tap router below
 *   (`routeRoP4MinigameTap`) is a labelled host-chrome grid: a tap hits the
 *   pressed TILE and drives `pressTile(a, b)` — the native band-map
 *   inequality is deliberately NOT approximated.
 * - Synchro 3x3 touch bands `@0xb1f44` (FSM2 only): digit-tile centres not
 *   decoded. The surface exposes `pressDigit(d)` driving `injectDigit`
 *   directly; the host router maps its 3x3 chrome grid to digit 1..9.
 * - KeyPad 3x3(+bottom-row) pad bands vs key-art centres are UNCHECKED:
 *   the host router's 12-cell grid is host chrome (labelled port geometry,
 *   like the route/item-popup bars), feeding the native bit table verbatim.
 *
 * Pure mapping: no DOM, no VM import (the render layer never imports the
 * game VM — cf. `src/render/rop3/minigame.js` importing only puzzle logic).
 * Host logic comes from `src/game/rop4/minigame-host.js` only.
 * Fail-closed: bad shapes throw, never a partial view.
 */

import {
  VERDICT_TRIGGER,
  launchMinigame,
  bandMapX,
  bandMapY,
  blockPuzzleSolved,
} from '../../game/rop4/minigame-host.js';

/** op34 hand-off field names, in ev order d6/d7/d8/d9. */
export const OP34_HANDOFF = Object.freeze({
  gameIdxCell: 0xd6,
  strTokCell: 0xd7,
  winEvtCell: 0xd8,
  loseEvtCell: 0xd9,
});

/** Lifecycle mirror names for ev+0xf4: 0 pre-construct, 1 live, 2 freed. */
export const MINIGAME_LIFECYCLE = Object.freeze({ PRE: 0, LIVE: 1, FREED: 2 });

function requireSession(session) {
  if (session === null || typeof session !== 'object' || !Number.isInteger(session.gameIdx)) {
    throw new TypeError('rop4 minigame surface: host session with integer gameIdx required');
  }
  return session;
}

function familyOf(gameIdx) {
  if (gameIdx === 0 || gameIdx === 1) return 'block';
  if (gameIdx === 2 || gameIdx === 3) return 'microscope';
  if (gameIdx === 4) return 'doorblock';
  if (gameIdx === 5 || gameIdx === 6) return 'synchro';
  if (gameIdx >= 7 && gameIdx <= 9) return 'keypad';
  if (gameIdx === 10) return 'lock';
  throw new RangeError(`rop4 minigame surface: gameIdx out of range 0..10: ${gameIdx}`);
}

/**
 * Pure view model from live host state. Data only — cells, gap bands,
 * budgets, cursors, prompts — no pixels, no images. `state` is one of
 * 'live' | 'resolved' | 'closed' (MicroScope only).
 */
export function describe(session) {
  requireSession(session);
  const family = familyOf(session.gameIdx);
  const head = {
    family,
    gameIdx: session.gameIdx,
    prompt: session.prompt ?? null,
    winEvt: session.winEvt,
    loseEvt: session.loseEvt,
    lifecycle: session.lifecycle,
    resolveCount: session.resolveCount,
    state: session.finished ? (session.dispatches.length > 0 ? 'resolved' : 'closed') : 'live',
  };
  switch (family) {
    case 'block':
      return {
        ...head,
        board: [...session.board],
        gap: { a: session.gapA(), b: session.gapB() },
        moves: session.moves,
        inputLock: session.inputLock,
        fsm: session.fsm,
        wonFlag: session.wonFlag,
        solved: session.isSolved(),
      };
    case 'doorblock':
      return {
        ...head,
        window: session.window.map((w) => ({ ...w })),
        cursor: session.cursor,
        remaining: session.remaining,
        progress: session.progress,
        fsm: session.fsm,
      };
    case 'lock':
      return {
        ...head,
        groups: session.groups.map((g) => ({ ...g })),
        groupIdx: session.groupIdx,
        groupCount: session.groupCount,
        wheelDigit: session.wheelDigit,
        accTens: session.accTens,
        fsm: session.fsm,
      };
    case 'synchro':
      return {
        ...head,
        answerLength: session.answer.length,
        entered: [...session.entered],
        len: session.len,
        roundsCompleted: session.roundsCompleted,
        lives: session.lives,
        fsm: session.fsm,
        savedRecord: session.savedRecord,
      };
    case 'microscope':
      return {
        ...head,
        variant: session.variant,
        pattern: [...session.pattern],
        cellCode: session.cellCode,
        focus: session.focus,
        scrollX: session.scrollX,
      };
    case 'keypad':
      return {
        ...head,
        answerSet: session.answer !== null,
        mode: session.mode, // 0 = digit pad, 1 = multi-tap wheel (idx 7)
        typed: session.typed ?? null,
        wheelLength: Array.isArray(session._wheelBuf) ? session._wheelBuf.length : 0,
        wheelText: Array.isArray(session._wheelBuf) ? session._wheelBuf.join('') : '',
      };
    default:
      throw new RangeError(`rop4 minigame surface: gameIdx out of range 0..10: ${session.gameIdx}`);
  }
}

/**
 * Recover equivalent op34 launch args from a freshly parked live session
 * (mount-time only). Throws fail-closed on latched or already-played
 * sessions: DoorBlock/Lock/Synchro/MicroScope/KeyPad mid-play state is not
 * reconstructible from the constructor's data-in (cursor/progress, wheel
 * digits, entered prefix, focus/scroll), so mounting late is refused rather
 * than guessed. Block recovers its pattern-table row by inverting the
 * transposed init copy (`board[ip+3k] = row[3ip+k] @BlockPuzzleSession`)
 * and carries the remaining budget via `moves`.
 */
export function mirrorLaunchOf(live) {
  requireSession(live);
  if (live._latched || live.resolveCount !== 0 || live.finished) {
    throw new Error('rop4 minigame surface: mirror requires an unlatched session (mount at op34 park time)');
  }
  const base = {
    gameIdx: live.gameIdx,
    prompt: live.prompt ?? null,
    winEvt: live.winEvt,
    loseEvt: live.loseEvt,
  };
  const family = familyOf(live.gameIdx);
  switch (family) {
    case 'block': {
      if (live.fsm !== 1) throw new Error('rop4 minigame surface: mirror requires a live (FSM1) block session');
      if (!Array.isArray(live.board) || live.board.length !== 9 || !live.board.includes(0)) {
        throw new TypeError('rop4 minigame surface: block mirror requires a 9-cell board holding the gap');
      }
      const row = [];
      for (let j = 0; j < 9; j += 1) {
        const ip = Math.floor(j / 3);
        const k = j % 3;
        row.push(live.board[ip + 3 * k]);
      }
      return { ...base, data: { row, moves: live.moves } };
    }
    case 'doorblock': {
      if (live.progress !== 0 || live.cursor !== 0 || live.fsm !== 1) {
        throw new Error('rop4 minigame surface: mirror requires an unplayed DoorBlock session');
      }
      return { ...base, data: { window: live.window.map((w) => ({ ...w })) } };
    }
    case 'lock': {
      if (live.groupIdx !== 0 || live.wheelDigit !== 0 || live.accTens !== 0 || live.fsm !== 1) {
        throw new Error('rop4 minigame surface: mirror requires an unplayed Lock session');
      }
      const password = live.groups.map((g) => `${g.dir ?? g.raw}${g.d1}${g.d2}`).join('');
      return { ...base, data: { password } };
    }
    case 'synchro': {
      if (live.entered.length !== 0 || live.roundsCompleted !== 0 || live.lives !== 5 || live.len !== 3) {
        throw new Error('rop4 minigame surface: mirror requires an unplayed Synchro session');
      }
      return { ...base, data: { answer: [...live.answer], live: live.live } };
    }
    case 'microscope': {
      if (live.focus !== 0 || live.scrollX !== 0) {
        throw new Error('rop4 minigame surface: mirror requires an unplayed MicroScope session');
      }
      return { ...base, data: { variant: live.variant } };
    }
    case 'keypad': {
      return { ...base, data: { answer: live.answer } };
    }
    default:
      throw new RangeError(`rop4 minigame surface: gameIdx out of range 0..10: ${live.gameIdx}`);
  }
}

function sampleTransition(session, consumed) {
  if (consumed.taken) return null;
  if (session.resolveCount === 0) return null;
  if (session.dispatches.length !== 1) {
    throw new Error(`rop4 minigame surface: expected exactly one latched dispatch, saw ${session.dispatches.length}`);
  }
  consumed.taken = true;
  const dispatch = session.dispatches[0];
  if (dispatch.trigger !== VERDICT_TRIGGER) {
    throw new Error(`rop4 minigame surface: verdict trigger must be 0xFF, saw ${dispatch.trigger}`);
  }
  return { bool: dispatch.bool, event: dispatch.event, trigger: dispatch.trigger };
}

/**
 * Mount the surface on op34 launch args. Builds the play-mirror session via
 * the host's own `launchMinigame` (contract unchanged), routes input to the
 * session injectors, and samples the one-shot verdict TRANSITION
 * synchronously with the latching input (the RoP3-op96 trap: never sample
 * post-drain — `takeResult()` consumes the single dispatch once, then
 * returns null).
 *
 * Returns `{ session, describe(), input, takeResult(), isResolved() }`
 * where `input` is per-family (block/doorblock/lock/synchro/microscope/
 * keypad — see below) and every terminal input carries `result` (the
 * sampled transition or null when still playing).
 */
export function mountMinigame(launch) {
  if (launch === null || typeof launch !== 'object') {
    throw new TypeError('rop4 minigame surface: op34 launch {gameIdx, prompt, winEvt, loseEvt, data} required');
  }
  const session = launchMinigame({
    gameIdx: launch.gameIdx,
    prompt: launch.prompt ?? null,
    winEvt: launch.winEvt,
    loseEvt: launch.loseEvt,
    data: launch.data ?? {},
  });
  const family = familyOf(session.gameIdx);
  const consumed = { taken: false };

  const withResult = (out) => {
    const result = sampleTransition(session, consumed);
    return result === null ? out : { ...out, result };
  };

  let input;
  switch (family) {
    case 'block':
      input = {
        // Primary path: drive tiles DIRECTLY past the unfitted touch bands.
        pressTile(a, b) {
          const moved = session.moveTile(a, b);
          return withResult({ moved, latched: session.resolveCount === 1 });
        },
        // Device-pass only: forwarded UNSHIFTED to the binary band map
        // (@0xb21f0 immediates, strict `>` — centres sit ON edges, unfitted).
        pressTouch(px, py, ox, oy) {
          const moved = session.injectTouch(px, py, ox, oy);
          return withResult({ moved, latched: session.resolveCount === 1 });
        },
      };
      break;
    case 'doorblock':
      // No lose-arm path exists: rejects animate (FSM4) and return to play.
      input = {
        next() { return withResult({ ok: session.injectCursorNext() }); },
        prev() { return withResult({ ok: session.injectCursorPrev() }); },
        flip() { return withResult({ ok: session.injectFlip() }); },
        submit() {
          const ok = session.injectSubmit();
          return withResult({ ok, latched: session.resolveCount === 1 });
        },
        region(r) {
          const ok = session.injectTouchRegion(r);
          return withResult({ ok, latched: session.resolveCount === 1 });
        },
      };
      break;
    case 'lock':
      // No lose path exists: wrong turns hold (sfx 0x67d), never FSM3.
      input = {
        digitUp() { return { ok: session.injectDigitUp() }; },
        digitDown() { return { ok: session.injectDigitDown() }; },
        setTens(n) { session.setAccTens(n); return { ok: true }; },
        turnL() {
          const ok = session.injectTurnL();
          return withResult({ ok, latched: session.resolveCount === 1 });
        },
        turnR() {
          const ok = session.injectTurnR();
          return withResult({ ok, latched: session.resolveCount === 1 });
        },
        region(r) {
          const ok = session.injectTouchRegion(r);
          return withResult({ ok, latched: session.resolveCount === 1 });
        },
      };
      break;
    case 'synchro':
      // Synchro touch bands @0xb1f44 left UNFITTED: no band mapper shipped.
      input = {
        pressDigit(d) {
          const ok = session.injectDigit(d);
          return withResult({ ok, latched: session.resolveCount === 1 });
        },
        // Record branch (slot 6) is SEPARATE from resolve: save block
        // [gd+0x1840]+0x25..0x38, FS_SaveMiniGame @0x8de30 — never a verdict.
        save() { return session.saveRecord(); },
      };
      break;
    case 'microscope':
      // No IN-GAME verdict (MiniGame::Result has no caller here). The
      // native end is the scenario clock: its FinishMiniGame(false) arms
      // (@0x928d4/@0x92924, H1/timer4 lane) dispatch d9 — `clockLose()`
      // fires the mirror session's one-shot finish and samples the
      // transition for the host's single `resolveMinigame(false)` commit.
      // `close()` is the port's no-dispatch host close (no native twin).
      input = {
        advance() { return { ok: session.injectAdvance() }; },
        panLeft() { return { ok: session.injectPanLeft() }; },
        panRight() { return { ok: session.injectPanRight() }; },
        clockLose() {
          const fired = session.finish(false);
          return withResult({ ok: fired !== null });
        },
        close() {
          if (consumed.taken) return null;
          const record = session.closeWithoutVerdict();
          if (record === null) return null;
          consumed.taken = true;
          return { ...record };
        },
      };
      break;
    case 'keypad':
      // The session's OPEN injectors are routed: mode 0 digit pad and mode 1
      // multi-tap wheel share the binary-verified @0xad3ec touch-bit table
      // (pressCell indexes the 12 display cells: 1..9, then *, 0, #). The
      // session's pad/wheel/touch band entries still throw UNKNOWN and are
      // NOT exposed; `submit(code)` keeps the stub's exact-match verdict.
      input = {
        submit(code) {
          const dispatch = session.attempt(code);
          if (dispatch === null) return { latched: true, result: null };
          const result = sampleTransition(session, consumed);
          return { latched: true, result };
        },
        pressBit(bit) {
          const fired = session.mode === 0
            ? session.injectKeyBit(bit)
            : session.injectWheelBit(bit);
          return withResult({ ok: fired !== false && fired !== null, latched: session.resolveCount === 1 });
        },
        pressCell(cell) {
          if (!Number.isInteger(cell) || cell < 0 || cell > 11) return { ok: false };
          return input.pressBit(KEYPAD_CELL_BITS[cell]);
        },
      };
      break;
    default:
      throw new RangeError(`rop4 minigame surface: gameIdx out of range 0..10: ${session.gameIdx}`);
  }

  return {
    session,
    family,
    describe() { return describe(session); },
    input,
    isResolved() { return session.resolveCount === 1; },
    takeResult() { return sampleTransition(session, consumed); },
  };
}

/** KeyPad display-cell -> native touch bit (`@0xb1e14` band output /
 *  `KeyPadKeyProc @0xad3ec` bit table): 3x4 pad read row-major
 *  `[1,2,3 / 4,5,6 / 7,8,9 / *,0,#]`. The bits and their codes stay NATIVE
 *  (binary-verified table); only the pixel grid is host chrome. */
export const KEYPAD_CELL_BITS = Object.freeze([
  0x100, 0x200, 0x400,
  0x800, 0x1000, 0x2000,
  0x4000, 0x8000, 0x10000,
  0x20000, 0x80, 0x40000,
]);
export const KEYPAD_CELL_LABELS = Object.freeze(['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#']);

/* ================= host tap router (mounted op34 surface) ==================
 *
 * `rop4MinigameRegions(mount, { w, h })` lays out the family's touch affordance
 * in the live logical frame, and `routeRoP4MinigameTap(mount, { x, y, w, h })`
 * hit-tests one release against it and drives the surface's OWN input (never a
 * second verdict, never a VM cell). The rects are labelled PORT chrome —
 * the same class of host geometry as the route/item-popup bars — because the
 * native `@0xb1e64+` raw coordinate regions and the block band-map centres are
 * UNFITTED device-pass material (see the module header). What stays native is
 * everything the rects map onto: cell -> tile press, cell -> digit, cell ->
 * `@0xad3ec` bit, button -> KeyProc-equivalent injector.
 */
function familyGrid(w, h) {
  const area = { x: 0, y: 38, w, h: h - 38 };
  return area;
}

/** Bottom button strip: n equal cells on the frame's last row. */
function buttonRow(id, area, cells) {
  const cols = cells.length;
  return cells.map((c, i) => Object.freeze({
    id: `${id}:${i}`,
    label: c.label,
    action: c.action,
    args: c.args ?? null,
    rect: Object.freeze({
      x: area.x + (i * area.w) / cols,
      y: area.y + area.h - 44,
      w: area.w / cols,
      h: 40,
    }),
  }));
}

export function rop4MinigameRegions(mount, { w, h } = {}) {
  if (!mount || !Number.isInteger(w) || !Number.isInteger(h)) {
    throw new TypeError('rop4 minigame router: mounted surface + live {w,h} required');
  }
  const area = familyGrid(w, h);
  switch (mount.family) {
    case 'block':
    case 'synchro': {
      const cells = [];
      for (let a = 0; a < 3; a += 1) {
        for (let b = 0; b < 3; b += 1) {
          cells.push(mount.family === 'block'
            ? { label: String(a * 3 + b + 1), action: 'tile', args: [a, b] }
            : { label: String(a * 3 + b + 1), action: 'digit', args: [a * 3 + b + 1] });
        }
      }
      const grid = cells.map((c, i) => ({
        ...c,
        rect: Object.freeze({
          x: area.x + (i % 3) * (area.w / 3),
          y: area.y + Math.floor(i / 3) * 52,
          w: area.w / 3,
          h: 52,
        }),
      }));
      return Object.freeze(grid);
    }
    case 'keypad':
      return Object.freeze(KEYPAD_CELL_LABELS.map((label, i) => ({
        id: `keypad:${i}`,
        label,
        action: 'cell',
        args: [i],
        rect: Object.freeze({
          x: area.x + (i % 3) * (area.w / 3),
          y: area.y + Math.floor(i / 3) * 40,
          w: area.w / 3,
          h: 40,
        }),
      })));
    case 'doorblock':
      return buttonRow('door', area, [
        { label: '◀', action: 'region', args: ['prev'] },
        { label: '▶', action: 'region', args: ['next'] },
        { label: 'flip', action: 'region', args: ['flip'] },
        { label: 'OK', action: 'region', args: ['submit'] },
      ]);
    case 'lock':
      return buttonRow('lock', area, [
        { label: 'up', action: 'region', args: ['up'] },
        { label: 'down', action: 'region', args: ['down'] },
        { label: 'L', action: 'region', args: ['L'] },
        { label: 'R', action: 'region', args: ['R'] },
      ]);
    case 'microscope':
      return buttonRow('micro', area, [
        { label: 'pan ◀', action: 'region', args: ['panLeft'] },
        { label: 'advance', action: 'region', args: ['advance'] },
        { label: 'pan ▶', action: 'region', args: ['panRight'] },
      ]);
    default:
      return Object.freeze([]);
  }
}

/** Hit-test one release and drive the surface's input. Returns
 *  `{ handled, reason?, region?, ...inputOut }`: `handled` false with
 *  reason 'outside-regions'/'no-family-input' consumes nothing further
 *  (the caller publishes it); a fired input carries the surface's own out
 *  (with the sampled `result` transition on the terminal press). */
export function routeRoP4MinigameTap(mount, { x, y, w, h } = {}) {
  if (!mount || typeof mount !== 'object' || !mount.input) {
    throw new TypeError('rop4 minigame router: mounted surface required');
  }
  const regions = rop4MinigameRegions(mount, { w, h });
  const hit = regions.find((r) => x >= r.rect.x && x <= r.rect.x + r.rect.w
    && y >= r.rect.y && y <= r.rect.y + r.rect.h);
  if (!hit) return Object.freeze({ handled: false, reason: 'outside-regions', regions });
  const run = () => {
    switch (hit.action) {
      case 'tile': return mount.input.pressTile(hit.args[0], hit.args[1]);
      case 'digit': return mount.input.pressDigit(hit.args[0]);
      case 'cell': return mount.input.pressCell(hit.args[0]);
      case 'region': {
        const arg = hit.args[0];
        if (mount.family === 'microscope') return mount.input[arg]();
        return mount.input.region(arg);
      }
      default: return { ok: false };
    }
  };
  const out = run();
  return Object.freeze({
    ...out,
    handled: true,
    region: hit.id,
    label: hit.label,
    action: hit.action,
  });
}

export { VERDICT_TRIGGER, bandMapX, bandMapY, blockPuzzleSolved };
