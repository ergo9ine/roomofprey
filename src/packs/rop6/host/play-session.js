// @ts-check
/**
 * Pack-6 play session host: play-loop creation, the inspect-mode QA facade, the
 * resume (RS) lanes, the owed entry fire pump, and the scene entry verbs that
 * used to live at the head of `startRoP6`. State the frame pump also reads
 * (owed fire, resume slots, swap/sound counters) lives on `hostState`; the
 * live play/mode/title refs ride the deps getters so one owner stays in index.
 */

import { ROP6_RB_CROSS_LOG_CAP } from '../core/session-resilience.js';
import { createRoP6SkipAuto, mountRoP6TalkextrasForm, roP6BannerTap, roP6CommonTap, roP6OnlySkipTap } from '../ui/talk-extras.js';
import { mountRoP6Hud, showRoP6Hud, tapRoP6Hud, stepRoP6Hud } from '../ui/hud.js';
import { mountRoP6Inven, showRoP6Inven, tapRoP6Inven, stepRoP6Inven, ROP6_INVEN_FORM_INDEX, keyRoP6Inven, dragRoP6Inven, ROP6_INVEN_KEY } from '../ui/inventory-screen.js';
import { roP6InGameMenuOpenMode } from '../ui/menus.js';
import { ROP6_EPISODE_ENTRY_RECTS } from '../ui/screens.js';
import { ROP6_SCREENRATE_CELLS } from '../ui/screen-rate.js';
import { rop6SyncBootFullViewOption } from '../render/play-overlay.js';
import { layoutRoP6DeviceText } from '../render/text.js';
import { createRoP6PlayLoop } from './boot.js';
import { publishRop6LandingStatus } from './session-boot.js';
import { rop6IsContinueVia } from './state.js';

/**
 * @param {any} deps
 */
export function createRop6PlaySessionHost(deps) {
  const c = {
    ...deps,
    get play() { return deps.getPlay(); },
    set play(value) { deps.setPlay(value); },
    get mode() { return deps.getMode(); },
    set mode(value) { deps.setMode(value); },
    get titleHosts() { return deps.getTitleHosts(); },
  };
  installQxQteGeom(c);
  installOwedEntryFire(c);
  installResume(c);
  installGameStartAudio(c);
  installPlayEntry(c);
  installEnsurePlay(c);
  return c;
}

/**
 * @param {any} c
 */
function installQxQteGeom(c) {
  c.rop6QxQteGeom = () => ({ surfaceW: c.design.w, surfaceH: c.design.h, cx: c.design.w / 2, cy: c.design.h / 2 });
}

/**
 * [p6-FA8B] The deferred verb fire: a player-driven ShowField fire whose
 * record is resident but whose art is still streaming returns named-pending
 * from the verb. The fire is owed, not dropped: the frame pump retries the
 * SAME verb once per frame until it fires, resolves elsewhere, refuses, or the
 * budget passes. The budget mirrors the loop's hold budget (~19.8 s).
 * @param {any} c
 */
function installOwedEntryFire(c) {
  const { canvas, rop6GuestStopped } = c;
  const ROP6_OWED_FIRE_BUDGET_MS = 20000;
  c.rop6DeferEntryFire = (via, map, done, retry = null) => {
    c.hostState.tk.owedEntryFire = { at: Date.now(), via, map, done, retry };
    c.canvas.dataset.rop6EntryFire = `pending-art:${map}:${via}`;
  };
  // Warm the owed moment's art from record bytes already in hand (starts the
  // set/image stream now instead of at the fire). The verb poll itself also
  // requests as a side effect, so this is an accelerator, never a requirement.
  c.rop6WarmOwedArt = () => {
    try {
      const needM = c.play && typeof c.play.swapNeed === 'function' ? c.play.swapNeed() : null;
      if (!Number.isInteger(needM) || needM < 0) return false;
      c.rop6PreloadRecord(needM);
      const cb = c.rop6CeFieldBytes.get(needM);
      if (!(cb instanceof Uint8Array)) return false;
      c.rop6FaFieldArt(needM, cb, null);
      return true;
    } catch { return false; }
  };
  c.rop6PumpOwedEntryFire = () => {
    const s = c.hostState.tk.owedEntryFire;
    if (!s || !c.play || !c.gate.isCurrent(c.token)) return;
    if (rop6GuestStopped()) { canvas.dataset.rop6EntryFire = `held:${s.map}:${s.via}`; return; } // [p6-HL] P6-C14: owed fire is held, never dropped, while stopped
    if (typeof c.play.swapNeed === 'function') {
      try { if (c.play.swapNeed() === null) { c.hostState.tk.owedEntryFire = null; c.canvas.dataset.rop6EntryFire = 'resolved-elsewhere'; return; } } catch { /* expected: fall through to the verb poll */ }
    }
    if (Date.now() - s.at > ROP6_OWED_FIRE_BUDGET_MS) {
      c.hostState.tk.owedEntryFire = null;
      c.canvas.dataset.rop6EntryFire = `timeout-art:${s.map}:${s.via}`;
      return;
    }
    let r = null;
    try { r = s.retry ? s.retry() : c.play.mapFirstScript(); } catch (err) {
      c.hostState.tk.owedEntryFire = null;
      c.canvas.dataset.rop6EntryFire = `refused:${c.refusalOf(err)}`;
      return;
    }
    if (r && r.pending) { if (r.record) c.rop6PreloadRecord(r.map); c.canvas.dataset.rop6EntryFire = `pending-art:${r.map}:${s.via}`; return; }
    c.hostState.tk.owedEntryFire = null;
    if (r && r.refusal) { c.canvas.dataset.rop6EntryFire = `refused:${String((r.refusal && r.refusal.name) || r.refusal).slice(0, 80)}`; return; }
    try { s.done(r); } catch (err) {
      c.canvas.dataset.rop6EntryFire = `refused:${c.refusalOf(err)}`;
      return;
    }
    c.canvas.dataset.rop6EntryFire = `fired:${r && r.fired}:${s.via}`;
  };
}

/** [P6-STATUS] every play landing replaces a stale boot loading line. @param {any} c */
function rop6PublishPlayStatus(c) {
  publishRop6LandingStatus(c.notify, 'play');
}

/**
 * Open the native HUD age clock and mint a fresh ingame guide token for this play entry.
 * Reset the field idle counter so a stale count never carries into the new session.
 * A later controlled HUD paint lazily creates the token when an entry path skipped this note.
 * @param {any} c
 * @returns {void}
 */
function rop6NotePlayEntryFx(c) {
  const tk = typeof c.getTkRun === 'function' ? c.getTkRun() : c.tkRun;
  const at = Number.isInteger(tk) && tk >= 0 ? tk : 0;
  const ingame = c.hostState?.ingame && typeof c.hostState.ingame === 'object' ? c.hostState.ingame : null;
  if (ingame) ingame.entryGuideToken = {};
  if (ingame) ingame.fieldIdle = 0;
  if (c.vpfOpenedAt && typeof c.vpfOpenedAt === 'object') c.vpfOpenedAt.hud = at;
  try {
    void c.assetsHost?.warmIngameGuide?.(c.play);
  } catch { /* expected: ingame guide warming is best effort */ }
}

/**
 * @param {any} c
 * @param {number} block
 */
function rop6PublishLegacyRunning(c, block) {
  c.mode = 'play';
  c.canvas.dataset.rop6State = 'play';
  rop6PublishPlayStatus(c);
  c.canvas.dataset.rop6Play = `running:${block}`;
  c.canvas.dataset.rop6Block = String(block);
  rop6NotePlayEntryFx(c);
}

/**
 * @param {any} c
 * @param {any} tail
 * @param {any} fr
 * @param {string} via
 */
function rop6PublishResumeRunning(c, tail, fr, via) {
  c.mode = 'play';
  c.canvas.dataset.rop6State = 'play';
  rop6PublishPlayStatus(c);
  rop6NotePlayEntryFx(c);
  c.canvas.dataset.rop6Play = `running:${fr.fired}`;
  c.canvas.dataset.rop6Block = String(fr.fired);
  c.canvas.dataset.rop6ResumeLane = `device:${tail.id}:${fr.band}->${fr.fired}:${fr.via}${fr.staleField !== undefined ? `:stale${fr.staleField}` : ''}`;
  c.canvas.dataset.rop6EntryVia = String(via);
}

/**
 * @param {any} ld
 * @returns {string}
 */
function rop6CheckpointDPublish(ld) {
  if (!ld.loaded) return `refused:${String(ld.refusal).slice(0, 80)}`;
  if (ld.init) return `init:${ld.epi}`;
  if (ld.bytes > 0) return `loaded:${ld.epi}:${ld.bytes}`;
  return `nod:${ld.epi}`;
}

/**
 * Land the saved map's record, then run the ShowField moment. A failed fetch
 * resumes the legacy way, NAMED.
 * @param {any} c
 * @param {any} tail
 * @param {string} via
 * @param {number} legacyBlock
 */
function rop6LandResumeRecord(c, tail, via, legacyBlock) {
  c.rop6SlmRecord(tail.id).then((bb) => {
    const state = c.hostState.play;
    if (!c.gate.isCurrent(c.token) || !c.play || !state.rsPending || state.rsPending.tail !== tail) return;
    state.rsPending = null;
    const u8rs = bb instanceof Uint8Array ? bb : new Uint8Array(bb);
    const pr = c.play.preloadFieldBytes(u8rs, tail.id);
    if (pr && pr.refusal) throw new Error(pr.refusal);
    c.rop6Resident.add(tail.id); // [p6-SFB] INT2(b): the RS-landed record IS resident (the backstop must not refetch it)
    c.rop6CeFieldBytes.set(tail.id, u8rs); // [p6-SFB] INT2(c): the RS-landed record feeds the H-CE10 location like the preload lane
    c.rop6CeFeedSlmNames(); // [p6-SFB] INT2(c): re-resolve on the continued map
    try { c.rop6FaFieldArt(tail.id, u8rs, null); } catch { /* expected: the verb hold still waits */ } // [p6-FA8B] warm the entry art from the landed bytes
    const lane2 = c.rop6RsFire(tail, via);
    if (lane2 !== 'fired' && lane2 !== 'owed-art') throw new Error('rop6-continue-not-fired');
  }).catch((error) => {
    if (!c.gate.isCurrent(c.token) || !c.play) return;
    c.hostState.play.rsPending = null;
    c.canvas.dataset.rop6ResumeLane = `legacy:record-${String(c.refusalOf(error)).slice(0, 60)}`;
    try {
      const r = c.play.startBlock(legacyBlock);
      if (r.status === 'running') rop6PublishLegacyRunning(c, legacyBlock);
    } catch { /* expected: the hub stays; the lane names why */ }
  });
}

/**
 * [p6-RS] The device Continue: both Continue legs run StartGame(newGame 0) —
 * no map arm — so the shown map is the SAVED Map+8 and the first script is that
 * map's BAND fired by the state-5 ShowField moment, never the port's saved
 * block. Returns the lane taken: 'fired' | 'restored' | 'pending' | 'legacy'.
 * @param {any} c
 */
function installResume(c) {
  // [P6-C02] THE CHECKPOINT INSTALL: Load case 1 as one loop verb
  // (boot.js loadCheckpoint): InitNonSaveGameData(0), the K install,
  // SetCurEpisodeIdx(row) (EpisodeMenu leg only), then the selected D file's
  // GameSwitch payload, script bank, countdown and Item span, or InitDData
  // when the episode has no file. The record's Map words and position ride
  // back for the ShowField moment below (one read, one record).
  c.rop6CheckpointLoad = (epi) => {
    let ld;
    try {
      ld = typeof c.play.loadCheckpoint === 'function'
        ? c.play.loadCheckpoint(Number.isInteger(epi) ? { epi } : {})
        : { loaded: false, refusal: 'rop6-continue-no-checkpoint-verb' };
    } catch (err) {
      ld = { loaded: false, refusal: `rop6-continue-load-threw:${c.refusalOf(err)}` };
    }
    c.canvas.dataset.rop6ContinueD = rop6CheckpointDPublish(ld);
    if (ld.loaded) {
      c.hostState.play.resumeTimer = null; // LoadTimerData @0x1f0378 ran inside the verb: the boot-time carry is spent
      if (ld.timerCarried) c.canvas.dataset.rop6TimerLoad = JSON.stringify(ld.timer).slice(0, 160);
    }
    return ld;
  };
  c.rop6RsFire = (tail, via) => {
    // [P6-C02] the bank / Item / countdown legs ran in loadCheckpoint (Load case 1); this is Map+8 + the ShowField moment
    const r = c.play.continueSaved(tail);
    if (r.pending) {
      // [p6-FA8B] art-pending (record resident, art streaming): the moment is
      // owed — the frame pump re-fires the same verb when the host reports
      // resident. Record-pending keeps the old path below.
      if (r.art) {
        c.rop6WarmOwedArt();
        c.rop6DeferEntryFire(via, r.map, (fr) => {
          rop6PublishResumeRunning(c, tail, fr, via);
        }, () => c.play.continueSaved(tail));
        return 'owed-art';
      }
      return 'pending';
    }
    if (r.refusal) {
      c.canvas.dataset.rop6ResumeLane = `legacy:${String(r.refusal).slice(0, 72)}`;
      return 'legacy';
    }
    rop6PublishResumeRunning(c, tail, r, via);
    return 'fired';
  };
  c.rop6RsContinue = (via, epi = null) => {
    const state = c.hostState.play;
    state.rsLegacyPos = null;
    if (state.rsForced) return 'legacy';
    let legacyBlock = state.resumeBlock; // [P6-C09] the record-fetch fallback resumes the SELECTED file's block, never another episode's
    // [P6-C09] the EpisodeMenu leg names the ROW (Load(1,row)); the hub leg none (Load(1,-1) = the K-lane episode)
    const ld = c.rop6CheckpointLoad(epi);
    const tail = ld.loaded ? (ld.map ?? null) : null;
    const pos = ld.loaded && ld.position && typeof ld.position === 'object' ? ld.position : null;
    if (pos) {
      state.rsLegacyPos = { ...pos, timer: null }; // [P6-C02] the countdown already landed (the verb's LoadTimerData)
      if (Number.isInteger(pos.block) && pos.block >= 1000) legacyBlock = pos.block;
    }
    if (!tail) {
      c.canvas.dataset.rop6ResumeLane = 'legacy:no-map-tail';
      return 'legacy';
    }
    if (via === 'episode-continue') {
      // The episode entry fires through its own fireStart (mapFirstScript =
      // the same ShowField moment): restore Map+8 only, warm the record.
      const r = c.play.continueSaved(tail, { restoreOnly: true });
      if (r.refusal) { c.canvas.dataset.rop6ResumeLane = `legacy:${String(r.refusal).slice(0, 72)}`; return 'legacy'; }
      if (!r.resident) c.rop6PreloadRecord(tail.id);
      c.rop6WarmOwedArt(); // [p6-FA8B] warm the entry target's art now (bytes in hand): the fireStart verb holds for residency, and warming here keeps that hold short
      c.canvas.dataset.rop6ResumeLane = `restored:${tail.id}${r.resident ? '' : ':fetching'}`;
      return 'restored';
    }
    const lane = c.rop6RsFire(tail, via);
    if (lane !== 'pending') return lane; // 'fired' | 'legacy' | 'owed-art' ([p6-FA8B] owed: the pump fires)
    // Land the saved map's record, then run the moment (the hub keeps painting
    // meanwhile; the device's records are resident from boot, so it never
    // waits here). The record FILE comes from the [p6-ID] resolver
    // (rop6SlmRecord: 0.bin child index i carries map id ids[i]; index != id
    // from 312), never a guessed 1_<id>.bin — the same lane the residency
    // preload uses.
    state.rsPending = { tail, via };
    c.canvas.dataset.rop6ResumeLane = `pending:${tail.id}`;
    rop6LandResumeRecord(c, tail, via, legacyBlock);
    return 'pending';
  };
}

/**
 * [p6-AUA] the game start (IngameMain::StartGame T 0x1c8e4c -> ChStopAll
 * 0x1c8e6a; the menus' own close legs run ChStopAll too): every way into play
 * ends the menu music, and the rop6Sound oracle counts the controller plays
 * from here on (title/hub music and dialogue voices ride the same log).
 * @param {any} c
 */
function installGameStartAudio(c) {
  c.rop6GameStartAudio = () => {
    const audio = c.titleHosts && c.titleHosts.audio;
    if (!audio) return;
    try {
      c.hostState.play.soundLastCount = 0;
      if (typeof audio.markSoundBase === 'function') audio.markSoundBase();
      audio.stopAll();
    } catch { /* expected: the audio host's stop is best-effort */ }
  };
}

/**
 * [p6-AJ] THE STARTGAME GOAL LANE (?episode=E&goal=G): SET_16 row G word +8
 * is the first-script id, [GS+6] gets the episode, and the 0x17780e
 * SetIngameState(5) tail re-shows the field -> RunMapFirstScript fires the
 * slot RAW. A fresh store armed this way needs no startBlock: the fire IS the
 * entry. Returns true when the lane handled entry (caller returns).
 * @param {any} c
 * @param {URLSearchParams} q6
 * @returns {boolean}
 */
function rop6EnterPlayGoalLane(c, q6) {
  const state = c.hostState.play;
  const goalRaw = q6.get('goal');
  const goalQ = Number(goalRaw);
  const epiRaw = q6.get('episode');
  const epiQ = epiRaw === null ? null : Number(epiRaw);
  // The episode word alone arms for any entry (the [GS+6] StartGame leg) —
  // SetSwitchClear(-1) reads it back, so a forced closing block needs it.
  if (!state.resumeFromSave && Number.isInteger(epiQ) && epiQ >= 0 && epiQ <= 0xc7) c.play.startEpisode({ epiNum: epiQ });
  // THE GOAL LANE runs ONLY for an explicit ?goal= AND no forced ?block=
  // (a caller-named scene stays a caller-named scene).
  if (state.resumeFromSave || q6.get('block') !== null || goalRaw === null
    || !Number.isInteger(goalQ) || goalQ < 0 || !c.play.fieldState().loaded) return false;
  const se = c.play.startEpisode({ goalIdx: goalQ });
  const mf = se.refusal ? { refusal: se.refusal } : c.play.mapFirstScript();
  if (mf && mf.pending) { // [p6-FA8B] art-pending: the frame pump fires when the host reports resident
    c.rop6WarmOwedArt();
    c.rop6DeferEntryFire('epigoal', mf.map, () => {
      c.mode = 'play';
      c.canvas.dataset.rop6State = 'play';
      rop6PublishPlayStatus(c);
      c.canvas.dataset.rop6Play = `running:${c.play.block}`;
      c.canvas.dataset.rop6Block = String(c.play.block);
      c.canvas.dataset.rop6EntryLane = `epigoal:${goalQ}->${c.play.block}`;
    });
    c.canvas.dataset.rop6EntryLane = `epigoal-pending-art:${mf.map}`;
    return true;
  }
  if (!mf.refusal) {
    c.mode = 'play';
    c.canvas.dataset.rop6State = 'play';
    rop6PublishPlayStatus(c);
    c.canvas.dataset.rop6Play = `running:${c.play.block}`;
    c.canvas.dataset.rop6Block = String(c.play.block);
    c.canvas.dataset.rop6EntryLane = `epigoal:${goalQ}->${mf.fired}`;
    return true;
  }
  c.canvas.dataset.rop6EntryLane = `epigoal-refused:${String(mf.refusal).slice(0, 64)}`;
  return false;
}

/**
 * [p6-Q]/[p6-TL]/[p6-CT]/[p6-FAN] the caller-named / resumed startBlock leg.
 * @param {any} c
 * @param {string} via
 * @param {URLSearchParams} q6
 */
function rop6EnterPlayLegacy(c, via, q6) {
  const state = c.hostState.play;
  // [p6-TL] a caller-named MID-BAND scene (?block=N&offset=B) arms the script
  // offset its scene head would have set (op74 SetScriptOffset), relative
  // legs resolve scp + offset @0x177990. Harness entry only.
  const tlOff = q6.get('block') !== null && q6.get('offset') !== null ? Number(q6.get('offset')) : NaN;
  if (!state.resumeFromSave && Number.isInteger(tlOff) && tlOff >= 0) c.play.loadDefOffset(tlOff, false);
  // [P6-C09] a Continue that fell back to the legacy lane resumes the SELECTED
  // file's position (block, countdown, cover), never the boot record's; once.
  const lp = rop6IsContinueVia(via) ? state.rsLegacyPos : null;
  state.rsLegacyPos = null;
  const lpOk = Boolean(lp) && Number.isInteger(lp.block) && lp.block >= 1000;
  const entryBlock = lpOk ? lp.block : state.resumeBlock;
  const entryTimer = lpOk ? (lp.timer ?? null) : state.resumeTimer;
  const entryCover = lpOk ? { cover: lp.cover, coverSnap: lp.coverSnap } : state.resumeCover;
  // [p6-CT] the carried countdown restarts PAUSED first (LoadTimerData @0x1b3a90; consumed once)
  if ((lpOk || state.resumeFromSave) && entryTimer && typeof c.play.timerLoad === 'function') {
    c.canvas.dataset.rop6TimerLoad = JSON.stringify(c.play.timerLoad(entryTimer)).slice(0, 160);
    if (!lpOk) state.resumeTimer = null;
  }
  const r = c.play.startBlock(entryBlock);
  if (r.status !== 'running') throw new Error(`entry refused: ${r.refusal && r.refusal.name}`);
  // [p6-FAN] gap 4: Continue inside a cover (SetEffect_bySaveData @0x1a6ba4) —
  // after startBlock (which resets the lane), before the first tick paints.
  if (entryCover && typeof c.play.restoreCoverSnap === 'function') c.play.restoreCoverSnap(entryCover);
  rop6PublishLegacyRunning(c, entryBlock);
}

/**
 * [p6-AS step 7] H-CI1: the scene entry the hub's continue/episode legs run.
 * @param {any} c
 */
function installPlayEntry(c) {
  c.rop6EnterPlay = (via, epi = null) => {
    if (!c.play) return 'refused';
    try {
      c.rop6ReleaseTitleArt(); // MEM-03: free title raster & drawables immediately on gameplay transition
      c.rop6GameStartAudio(); // [p6-AU] StartGame calls ChStopAll before anything else: the hub music ends with the menu
      c.canvas.dataset.rop6EntryVia = String(via);
      // [p6-RS] the Continue legs run the DEVICE continue first; 'legacy'
      // (pre-RS envelope / unshowable tail / ?block) falls through below.
      const rsLane = rop6IsContinueVia(via) ? c.rop6RsContinue(via, epi) : 'legacy';
      if (rsLane !== 'legacy') return rsLane;
      const q6 = new URLSearchParams(location.search);
      if (rop6EnterPlayGoalLane(c, q6)) return undefined;
      // [p6-Q] New Game starts the RESUMED scene (the autosaved block) when a
      // save was read, else the milestone; the gameSwitch is the restored flag store.
      rop6EnterPlayLegacy(c, via, q6);
      return 'started';
    } catch (error) {
      c.canvas.dataset.rop6Play = `refused:${c.refusalOf(error)}`;
      return 'refused';
    }
  };
}

/**
 * @param {any} c
 * @param {any} play
 */
function rop6LoadBootField(c, play) {
  // [p6-AC] apply the record up front (sync, before the first tick).
  const f1 = c.assetsHost.getField1Bytes();
  if (!f1) return;
  const lf = play.loadFieldBytes(f1, 1);
  c.canvas.dataset.rop6Field = lf.refusal ? `refused:${String(lf.refusal).slice(0, 80)}` : `ready:${lf.fieldNo}:${lf.band}:${play.fieldState().objects.length}`;
  c.rop6CeFeedSlmNames(); // [p6-CE] the H-CE10 feed re-resolves on the shown map
}

/**
 * [p6-AO] THE FIELD RESIDENCY LANE: warm the frontier plus the SAVED map's
 * record (the device's records are resident from boot).
 * @param {any} c
 */
function rop6PreloadPlayResidency(c) {
  c.rop6PreloadFrontier();
  const state = c.hostState.play;
  if (state.rsTail && state.rsTail.id >= 0 && !state.rsForced) c.rop6PreloadRecord(state.rsTail.id); // [p6-RS] warm the SAVED map's record
}

/**
 * Actual mono narration win0 line widths at a passed wrap width.
 * @param {any} c
 * @returns {((text: string, width: number) => number[])|null}
 */
function rop6MeasureMonoLines(c) {
  if (!c.rop6Txt || typeof c.rop6Txt.advance !== 'function' || typeof c.rop6Txt.space !== 'function') return null;
  return (text, width) => {
    const options = {
      slot: 0, maxWidth: width, advance: c.rop6Txt.advance(0), space: c.rop6Txt.space(0), patchPolicy: c.patchPolicy,
    };
    const plan = layoutRoP6DeviceText(new globalThis.TextEncoder().encode(text), options);
    return plan.lines.map((line) => line.width);
  };
}

/**
 * Whether the live host owns a goal banner or a queued banner whose form 6 is loading or ready.
 * Form index 5 carries form 6. A refused or absent form returns false.
 * @param {any} c
 * @returns {boolean}
 */
function rop6GoalBannerActive(c) {
  const overlays = c.rop6HostState?.overlays;
  if (!overlays) return false;
  if (overlays.banner) return true;
  if (!overlays.queue?.banner?.length) return false;
  const st = c.rop6FetchForm?.(5)?.st;
  return st === 'loading' || st === 'ready';
}

/**
 * [p6-AS step 7] H-CI1: startNewGame splits in two. rop6EnsurePlay builds the
 * loop (creation + shell verbs + field-1 + the residency lane + the costume
 * catalog; IDEMPOTENT — the hub mounts over the SAME loop the entries play
 * through). rop6EnterPlay runs the scene entry (the goal lane + the
 * resumed/caller-named startBlock).
 * @param {any} c
 */
function installEnsurePlay(c) {
  c.rop6EnsurePlay = () => {
    if (c.play) return c.play;
    try {
      c.hostState.play.swapSeen = ''; // [p6-AO] a fresh walk, a fresh swap log
      c.canvas.dataset.rop6Swap = ''; // [p6-AS] the log's dataset goes with it
      c.canvas.dataset.rop6Swaps = '';
      // [p6-AJ] the loop gets the title-hosts' AUDIO: every sound emit's
      // byte-built action executes on the real controller and the injected
      // elements, refused plays record nothing and never throw (AA §6).
      const measureMonoLines = rop6MeasureMonoLines(c);
      const play = createRoP6PlayLoop({
        boot: c.boot,
        tables: c.boot.tables,
        surface: c.boot.surface,
        storage: c.rop6Rb.storage.handle(),
        crossLogCap: ROP6_RB_CROSS_LOG_CAP,
        audio: c.titleHosts ? c.titleHosts.audio : null,
        sprites: c.rop6SpriteMap,
        now: c.rop6TkClock.now,
        talentUi: true,
        qteGeomFor: c.rop6QxQteGeom,
        artReady: c.rop6FaArtReady,
        tutorialPause: true,
        patchPolicy: c.patchPolicy,
        measureMonoLines,
        holdMotionParks: true, // [P0-09] live host only (default loops stay instant)
        goalBannerActive: () => rop6GoalBannerActive(c), // [p6-banner-gate] live goal waits follow the host banner
        holdUnshownField: true,
      });
      c.play = play;
      rop6SyncBootFullViewOption(play, c.rop6ApplyFullView);
      installInspectFacades(c);
      rop6LoadBootField(c, play);
      rop6PreloadPlayResidency(c);
      c.rop6AttachCostumeCatalog();
      return play;
    } catch (error) {
      c.canvas.dataset.rop6Play = `refused:${c.refusalOf(error)}`;
      return null;
    }
  };
}

/**
 * @param {any} c
 */
function installInspectFacades(c) {
  if (!c.inspect || !c.shell) return;
  installMenuFacade(c);
  installEpisodeFacade(c);
  installTalentFingerFacade(c);
  installScreenRateFacade(c);
  installSurfacesFacade(c);
  installOptionsFacade(c);
  installAudioMissionFacade(c);
  installHubFacade(c);
  installShopHudFacade(c);
  installInvenFacade(c);
  installRouterSaveFacade(c);
  installCouponConsoleFacade(c);
}

/**
 * @param {any} c
 */
function installMenuFacade(c) {
  const { shell } = c;
  shell._rop6Menu = {
    open: (mot) => (c.play ? c.play.openIngameMenu(mot) : { refusal: 'rop6-menu-no-play' }),
    close: () => (c.play ? c.play.closeIngameMenu() : { refusal: 'rop6-menu-no-play' }),
    state: () => (c.play ? c.play.menuState() : null),
    episode: (arg) => (c.play ? c.play.startEpisode(arg) : { refusal: 'rop6-menu-no-play' }),
    hubMap: (epi) => (c.play ? c.play.epiHubMap(epi) : { refusal: 'rop6-menu-no-play' }),
    bigGoal: (epi) => (c.play ? c.play.bigGoalIdx(epi) : null) };
}

/**
 * @param {any} c
 */
function installEpisodeFacade(c) {
  const { assetsHost, canvas, rop6EpState, rop6EpisodePublish, rop6EpisodeRebuild, rop6FetchMenuForms, rop6HostState, rop6ReadContinueEpi, rop6ReadContinueEpis, shell } = c;
  // [p6-AS] H-AX3: the episode screen + MainMenu continue verbs over
  // the LIVE loop (clearStateOf/bigGoalIdxOf read the session, the
  // intents route to play.startEpisode, fireStart runs the armed
  // slot/band through mapFirstScript). Every verb rebuilds, so the
  // listing tracks played rows; no static rects (runtime geometry).
  rop6FetchMenuForms();
  shell._rop6Episode = {
    ready: () => (assetsHost.menuForms ? true : (assetsHost.menuFormsFailed || 'pending')),
    continueEpi: () => rop6ReadContinueEpi(),
    continueEpis: () => rop6ReadContinueEpis(), // [P6-C09]
    clearStateOf: (g) => (c.play ? c.play.getClearGoalState(g) : -1),
    selectEpisode: (i) => { rop6HostState.hub.episodeSelected = i; const w = rop6EpisodeRebuild(); rop6EpisodePublish(w); return w ? w.selected : null; },
    listed: (epi) => {
      const w = rop6EpisodeRebuild();
      if (!w) return { refusal: 'rop6-episode-forms-pending' };
      rop6EpisodePublish(w);
      const row = w.model.rows[epi];
      if (!row) return { refusal: `rop6-episode-row-unknown:${String(epi)}` };
      return row.listedMissions.map((m) => ({ goalIdx: m.goalIdx, ordinal: m.ordinal, itemState: m.itemState, firstScript: m.firstScript }));
    },
    missionRows: () => {
      const w = rop6EpisodeRebuild();
      if (!w) return { refusal: 'rop6-episode-forms-pending' };
      rop6EpisodePublish(w);
      return w.missionRows();
    },
    tapMissionRow: (x, y) => {
      const w = rop6EpisodeRebuild();
      if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
      const out = w.tapMissionRow(x, y);
      rop6EpisodePublish(rop6EpisodeRebuild());
      return out;
    },
    // [p6-AX round 10] the side pages (1/2) over the LIVE loop: the
    // mount rebuilds per verb, so the shell-held [0x258] page is
    // re-applied after every rebuild (setSidePage resets the scroll,
    // like SetFirstItem(0) @0x18ad4a). The unlock tap purchases
    // through play.net (task 22 at bridge price 0); the Start tap
    // arms the side's FALSE leg (hub + slot -1), completed by
    // fireStart like any row start.
    setSidePage: (p) => {
      const rop6EpPrev = rop6HostState.hub.episodeSidePage; // [p6-EP]
      rop6HostState.hub.episodeSidePage = (p === 1 || p === 2) ? p : 0;
      if (rop6HostState.hub.episodeSidePage !== rop6EpPrev) rop6EpState.sc.setFirstItem(0); // [p6-EP] a page change = SetFirstItem(0) (THEATER @0x1dad06)
      const w = rop6EpisodeRebuild();
      if (!w || !w.episode) return { sidePage: rop6HostState.hub.episodeSidePage, refusal: 'rop6-episode-forms-pending' };
      return w.episode.setSidePage(rop6HostState.hub.episodeSidePage);
    },
    sideListed: (epi) => {
      const w = rop6EpisodeRebuild();
      if (!w) return { refusal: 'rop6-episode-forms-pending' };
      const row = w.model.rows[epi];
      if (!row) return { refusal: `rop6-episode-row-unknown:${String(epi)}` };
      return (row.sideMissions ?? []).map((m) => ({ epi: m.epi, itemState: m.itemState, hub: m.hub, title: m.title }));
    },
    sideRows: () => {
      const w = rop6EpisodeRebuild();
      if (!w || !w.episode) return { refusal: 'rop6-episode-forms-pending' };
      w.episode.setSidePage(rop6HostState.hub.episodeSidePage);
      return w.episode.sideRows();
    },
    tapSideRow: (x, y) => {
      const w = rop6EpisodeRebuild();
      if (!w || !w.episode) return { started: false, unlocked: false, refusal: 'rop6-episode-forms-pending' };
      w.episode.setSidePage(rop6HostState.hub.episodeSidePage);
      const out = w.episode.tapSideRow(x, y, { session: c.play });
      rop6EpisodePublish(rop6EpisodeRebuild());
      return out;
    },
    tapEpisodeEntry: (kind) => {
      const w = rop6EpisodeRebuild();
      if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
      const out = w.tapEpisodeEntry(kind);
      rop6EpisodePublish(rop6EpisodeRebuild());
      // [p6-AS step 7] H-CI1: entry-continue arms the episode (the
      // mode-4 StartGame(0,0,epi,-1) intent @0x188262-70) — the Load
      // tail @0x177808 is the resumed startBlock (same as the hub's
      // continue). Entry-new arms only; fireStart completes it.
      // [p6-RS] for a save carrying the Map leg the continue only
      // RESTORES Map+8 here (LoadDData @0x1f0398) and play starts at
      // fireStart (the state-5 ShowField moment fires the saved map's
      // band, RS1-resume.md); a save without the leg still starts the
      // resumed block here (rop6ResumeLane legacy:no-map-tail).
      if (out.started && kind === 'continue') c.rop6EnterPlay('episode-continue', out.start ? out.start.epiNum : null); // [P6-C09] Load(1,row) @0x1d99fe
      return out;
    },
    continueCell: () => {
      const w = rop6EpisodeRebuild();
      if (!w || !w.mainmenu || !w.mainmenu.continueCell) return { refusal: 'rop6-episode-forms-pending' };
      return w.mainmenu.continueCell.rect;
    },
    tapMainMenuContinue: (x, y) => {
      const w = rop6EpisodeRebuild();
      if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
      const out = w.tapMainMenuContinue(x, y);
      rop6EpisodePublish(rop6EpisodeRebuild());
      return out;
    },
    fireStart: () => {
      // [p6-AS step 7] H-CI1: firing the armed slot STARTS play (the
      // RunMapFirstScript tail @0x177ae6) — mode follows the fire.
      if (!c.play) return { refusal: 'rop6-menu-no-play' };
      const r = c.play.mapFirstScript();
      if (r && r.pending) { // [p6-INT7] the shell's fire owes the same art-pending hold as the real start (V-FA8B / episode-wiring)
        c.rop6WarmOwedArt();
        c.rop6DeferEntryFire('episode-firestart', r.map, (fr) => {
          c.rop6GameStartAudio();
          c.mode = 'play';
          canvas.dataset.rop6State = 'play';
          rop6PublishPlayStatus(c);
          canvas.dataset.rop6Play = `running:${fr.fired}`;
          canvas.dataset.rop6Block = String(fr.fired);
          canvas.dataset.rop6EntryVia = 'episode-firestart';
        });
        return r;
      }
      if (!r.refusal && r.fired !== undefined && r.fired !== null) {
        c.rop6GameStartAudio(); // [p6-AUA] the shell's fire is a game start too (ChStopAll T @0x1d996e / @0x1c8e6a)
        c.mode = 'play';
        canvas.dataset.rop6State = 'play';
        rop6PublishPlayStatus(c);
        canvas.dataset.rop6Play = `running:${r.fired}`;
        canvas.dataset.rop6Block = String(r.fired);
        canvas.dataset.rop6EntryVia = 'episode-firestart';
      }
      return r;
    },
    // [p6-AS step 7] H-CI1: the AX §10.3 static entry rects, live
    // (canvas taps on mode 'episode' resolve through these — the
    // hub case taps entry-new off this read, never a baked rect).
    entryRects: () => JSON.parse(JSON.stringify(ROP6_EPISODE_ENTRY_RECTS)) };
}

/**
 * @param {any} c
 */
function installTalentFingerFacade(c) {
  const { shell } = c;
  // [p6-AS step 3] H-AZ1/H-AZ2: the talent finger inputs over the LIVE
  // loop for the ui lane (stage 7 window + op145 pair bit; nulls when
  // unknown — finger() treats them as unstaged/either-pair).
  shell._rop6TalentFinger = {
    stagePair: () => (c.play ? c.play.talentFinger() : { talentStage: null, talentPair: null }) };
}

/**
 * @param {any} c
 */
function installScreenRateFacade(c) {
  const { rop6HostState, rop6ScreenRateTap, shell } = c;
  // [p6-AS step 11] H-AX11: the ScreenRate first-run surface for QA
  // (live gate bytes, live form-31 cell rects, the design-coord
  // tap — the same verb the canvas path routes through).
  shell._rop6ScreenRate = {
    gate: () => (c.play ? c.play.screenRateGate() : null),
    cells: () => {
      const st = rop6HostState.hub.screenRate;
      if (!st || st.refusal || !st.route || !st.route.mount || st.route.mount.refusal) return { refusal: 'rop6-screenrate-pending' };
      const rect = (n) => {
        const el = st.route.mount.byName.get(n);
        return el ? { ...el.rect } : null;
      };
      return {
        touch0: rect(ROP6_SCREENRATE_CELLS.touch0),
        touch1: rect(ROP6_SCREENRATE_CELLS.touch1),
        touchDecision: rect(ROP6_SCREENRATE_CELLS.touchDecision) };
    },
    tap: (x, y) => rop6ScreenRateTap(x, y) };
}

/**
 * @param {any} c
 */
function installSurfacesFacade(c) {
  const { assetsHost, patchPolicy, rop6FetchForm, rop6HostState, rop6ItemPopTap, rop6NarrTap, rop6PopupTap, rop6SkipUiEnsure, rop6TalkAutoToggle, rop6TalkTap, shell } = c;
  // [p6-AS step 6] the surface-wave host verbs (H-CA2/H-CF2/H-CD4/
  // H-CE2): overlay taps in DESIGN coords (the canvas path maps to
  // these), the option intent driver, the mission host. The router
  // (P6-AX) calls _rop6Mission/_rop6Options; QA drives the rest.
  shell._rop6Surfaces = {
    popupTap: (x, y) => rop6PopupTap(x, y),
    talkTap: (x, y, phase) => rop6TalkTap(x, y, phase),
    talkAutoToggle: () => rop6TalkAutoToggle(),
    narrTap: (x, y, phase) => rop6NarrTap(x, y, phase),
    bannerTap: (x, y, phase) => (rop6HostState.overlays.banner ? roP6BannerTap(rop6HostState.overlays.banner.mount, rop6HostState.overlays.banner.banner, x, y, phase) : { refusal: 'rop6-banner-none' }),
    itemPopTap: (x, y, phase) => rop6ItemPopTap(x, y, phase),
    skipUiTap: (x, y, phase) => {
      if (!rop6SkipUiEnsure()) return { refusal: 'rop6-skipui-blobs-pending' };
      const out = roP6OnlySkipTap(rop6HostState.overlays.skipui.mount, x, y, phase);
      if (out.k === 'skipui-staff' && c.play) c.play.setStaffWord(out.value);
      return out;
    },
    commonTap: (x, y, phase = 'release') => {
      const f = rop6FetchForm(6); // form 7 = common wrapper (skip only)
      if (f.st !== 'ready' || !assetsHost.infoBytes) return { refusal: 'rop6-common-blobs-pending' };
      const mount = mountRoP6TalkextrasForm(f.bytes, assetsHost.infoBytes, 7);
      if ('refusal' in mount) return mount;
      const out = roP6CommonTap(mount, rop6HostState.overlays.talk ? rop6HostState.overlays.talk.sa : createRoP6SkipAuto({ patchPolicy }), x, y, phase);
      if (out.k === 'talk-skip' && c.play) c.play.setSkip(1); // @0x15f3e1
      return out;
    },
    state: () => ({
      popup: rop6HostState.overlays.popup ? `${rop6HostState.overlays.popup.kind}:${rop6HostState.overlays.popup.phase}` : null,
      mono: rop6HostState.overlays.mono ? rop6HostState.overlays.mono.mono.win : null,
      banner: rop6HostState.overlays.banner ? rop6HostState.overlays.banner.banner.state : null,
      itempop: rop6HostState.overlays.itempop ? true : null,
      hintShown: [...rop6HostState.overlays.hintShown] }) };
}

/**
 * @param {any} c
 */
function installOptionsFacade(c) {
  const { rop6ApplyOptionIntent, rop6CeOptionsTap, rop6HostState, rop6OptRate, shell } = c;
  shell._rop6Options = {
    apply: (it, screen) => rop6ApplyOptionIntent(it, screen ?? null),
    rate: () => ({ ...rop6OptRate }),
    saveOpt: (bytes) => (c.play ? c.play.saveOpt(bytes) : { saved: false, refusal: 'rop6-menu-no-play' }),
    tap: (x, y) => rop6CeOptionsTap(x, y), // [p6-CE] same path as canvas taps
    screen: () => (rop6HostState.hub.screen && rop6HostState.hub.screen.kind === 'options' ? rop6HostState.hub.screen.screen : null), // [p6-CE] the LIVE screen (openScreen re-creates; QA reads state off the live one)
  };
}

/**
 * @param {any} c
 */
function installAudioMissionFacade(c) {
  const { rop6HintTitle, rop6MissionDeps, rop6MissionIndent, shell } = c;
  // [p6-CE] audio-controller call log for QA (the sample-play proof reads it).
  shell._rop6AudioLog = () => (c.titleHosts && c.titleHosts.audio ? c.titleHosts.audio.callsOf() : null);
  shell._rop6Mission = {
    deps: () => rop6MissionDeps(),
    indent: () => rop6MissionIndent(),
    hintTitle: (id) => rop6HintTitle(id) };
}

/**
 * @param {any} c
 */
function installHubFacade(c) {
  const { rop6HostState, rop6HubBack, rop6HubContinue, rop6HubEnsure, rop6HubIntent, rop6HubOpenScreen, rop6HubTap, shell } = c;
  // [p6-AS step 7] H-CI1/H-CH1/H-CH2/H-AX8/H-CG1: the wave-2 host
  // verbs. The hub (canvas taps map to these), the field HUD +
  // inventory over LIVE loop state (intents route to the loop verbs),
  // the router deps assembly (H-AX8), and the save/load legs (H-CG1 —
  // verifier/host verbs, NEVER a player path: the device's Save/Load
  // buttons are dead).
  shell._rop6Hub = {
    state: () => ({
      mode: c.mode, hub: rop6HostState.hub.current && !rop6HostState.hub.current.refusal ? `mounted:${rop6HostState.hub.current.hub.visible.length}` : (rop6HostState.hub.current ? `refused:${rop6HostState.hub.current.refusal}` : 'pending'),
      screen: rop6HostState.hub.screen ? rop6HostState.hub.screen.kind : null,
      voiceAsk: rop6HostState.hub.voiceAsk ? true : null }),
    tap: (x, y) => rop6HubTap(x, y),
    intent: (key) => {
      const m = rop6HubEnsure();
      if (!m || m.refusal) return { refusal: 'rop6-mainmenu-pending' };
      const intents = m.hub.intentsFor(key);
      for (const it of intents) rop6HubIntent(it);
      return { key, intents };
    },
    back: () => rop6HubBack(),
    openScreen: (screen) => rop6HubOpenScreen(screen),
    continue: (epi) => rop6HubContinue(epi),
    // [p6-AS step 7] H-CI1: the scene entry the hub legs run (the AJ
    // goal lane + the resumed/caller-named/milestone startBlock —
    // the pre-existing entry code, now reached THROUGH the hub).
    playEntry: () => c.rop6EnterPlay('hub-entry'),
    answerVoiceAsk: (yes) => {
      const m = rop6HubEnsure();
      if (!m || m.refusal || !rop6HostState.hub.voiceAsk) return { refusal: 'rop6-voice-ask-none' };
      const intents = m.hub.answerVoiceAsk(yes === true);
      rop6HostState.hub.voiceAsk = null;
      if (c.play) c.play.closePopup();
      rop6HubBack();
      for (const it of intents) rop6HubIntent(it);
      return { intents };
    } };
}

/**
 * @param {any} c
 */
function installShopHudFacade(c) {
  const { assetsHost, canvas, rop6CiAnswer, rop6CiCash, rop6CiEnsure, rop6CiLobbyEnsure, rop6CiTap, rop6FetchForm, rop6HostState, shell } = c;
  // [p6-CI] the shop shell verbs (QA drives the same path as canvas
  // taps: open/tap/answer route through rop6CiEnsure/rop6CiTap/
  // rop6CiAnswer exactly like rop6HubTap does).
  shell._rop6Shop = {
    state: () => ({
      screen: rop6HostState.hub.screen ? rop6HostState.hub.screen.kind : null,
      lobby: rop6HostState.hub.lobby,
      cash: rop6CiCash(),
      popup: rop6HostState.hub.screen && rop6HostState.hub.screen.screen ? (rop6HostState.hub.screen.screen.popup?.kind ?? null) : null }),
    open: (kind) => rop6CiEnsure(kind),
    tap: (x, y) => rop6CiTap(x, y),
    answer: (yes) => rop6CiAnswer(yes === true),
    lobby: () => rop6CiLobbyEnsure() };
  shell._rop6Hud = {
    show: () => {
      const f = rop6FetchForm(0); // form 1 = the field HUD
      if (f.st !== 'ready' || !assetsHost.infoBytes) return { refusal: 'rop6-hud-blobs-pending' };
      const mount = mountRoP6Hud(f.form, f.bytes, assetsHost.infoBytes);
      const st = showRoP6Hud({ mount, ...c.play.hudInputs(), mot: c.play.menuState().mot, tables: c.boot?.tables ?? null });
      canvas.dataset.rop6Hud = `shown:${st.visible.length}`;
      return st;
    },
    tap: (x, y) => {
      const st = shell._rop6Hud.show();
      if (st.refusal) return st;
      const t = tapRoP6Hud(st, x, y);
      const it = t.intent;
      // H-CH1: mot -> SetIngameCloseMot (openIngameMenu); toggle ->
      // [Item+0x29] = button^1 (ChangeItemToggleBut @0x15e44c).
      if (it && it.type === 'rop6-hud-mot') c.play.openIngameMenu(it.mot);
      else if (it && it.type === 'rop6-hud-toggle') c.play.setItemUseFlag(it.open ? 0 : 1);
      canvas.dataset.rop6HudTap = it ? it.type : 'none';
      return t;
    },
    step: () => {
      const st = shell._rop6Hud.show();
      if (st.refusal) return st;
      const t = stepRoP6Hud(st);
      if (t.intent && t.intent.type === 'rop6-hud-close') c.play.closeIngameMenu();
      return t;
    } };
}

/**
 * @param {any} c
 */
function installInvenFacade(c) {
  const { assetsHost, boot, canvas, rop6FetchForm, rop6HostState, rop6InvenRoute, shell } = c;
  shell._rop6Inven = {
    show: (opts = {}) => {
      // [p6-AO round 10 step b] CH handoff: form 14 (index 13,
      // 1_13.bin — cBaseFormInven::ID @0x94007c = 14); index 0
      // mounted the form-1 blob and threw on _sgInvenBack.
      const f = rop6FetchForm(ROP6_INVEN_FORM_INDEX);
      if (f.st !== 'ready' || !assetsHost.infoBytes) return { refusal: 'rop6-inven-blobs-pending' };
      const mount = mountRoP6Inven(f.form, f.bytes, assetsHost.infoBytes);
      const ist = c.play.itemState();
      const st = showRoP6Inven({
        mount, tables: boot.tables, slots: ist.slots,
        selected: opts.selected ?? rop6HostState.ingame.invenPref.selected, type: opts.type ?? rop6HostState.ingame.invenPref.type,
        passCount: opts.passCount ?? ist.pass.count, passChars: opts.passChars ?? ist.pass.chars });
      canvas.dataset.rop6Inven = `shown:${st.rows.filter((r) => r.item !== -1).length}`;
      return st;
    },
    tap: (x, y) => {
      const st = shell._rop6Inven.show();
      if (st.refusal) return st;
      const t = tapRoP6Inven(st, x, y);
      return rop6InvenRoute(t.intent, st);
    },
    step: () => {
      const st = shell._rop6Inven.show();
      if (st.refusal) return st;
      const t = stepRoP6Inven(st);
      return rop6InvenRoute(t.intent, st);
    } };
  // [p6-CH] key-driven drag + merge-pop verbs (form 14 = index 13;
  // _pnlTItemDrag__OnKeypress @0x159b8c legs; the SetState(5) fire
  // lands via PopBack_OnSpriteEnd @0x18efd4 = play.invenMergePopClose).
  shell._rop6Inven.open = (opts = {}) => {
    const f = rop6FetchForm(13); // form 14 = the inventory panel
    if (f.st !== 'ready' || !assetsHost.infoBytes) return { refusal: 'rop6-inven-blobs-pending' };
    const mount = mountRoP6Inven(f.form, f.bytes, assetsHost.infoBytes);
    const ist = c.play.itemState();
    const st = showRoP6Inven({
      mount, tables: boot.tables, slots: ist.slots,
      selected: opts.selected ?? rop6HostState.ingame.invenPref.selected, type: opts.type ?? rop6HostState.ingame.invenPref.type,
      passCount: opts.passCount ?? ist.pass.count, passChars: opts.passChars ?? ist.pass.chars,
      passNames: opts.passNames, origin: opts.origin });
    canvas.dataset.rop6Inven = `shown:${st.rows.filter((r) => r.item !== -1).length}`;
    return st;
  };
  shell._rop6Inven.key = (st, key, x, y) => {
    if (!st || st.refusal) return st || { refusal: 'rop6-inven-no-state' };
    const t = keyRoP6Inven(st, key, x, y);
    if (t.intent && t.intent.type === 'rop6-inven-select') {
      rop6HostState.ingame.invenPref.selected = t.intent.slot;
      canvas.dataset.rop6InvenTap = `select:${t.intent.slot}`;
      return { intent: t.intent };
    }
    return rop6InvenRoute(t.intent, st);
  };
  shell._rop6Inven.drag = (st, from, x, y) => {
    if (!st || st.refusal) return st || { refusal: 'rop6-inven-no-state' };
    const t = dragRoP6Inven(st, from, x, y);
    if (t.intent && t.intent.type === 'rop6-inven-select') {
      rop6HostState.ingame.invenPref.selected = t.intent.slot;
      canvas.dataset.rop6InvenTap = `select:${t.intent.slot}`;
      return { intent: t.intent };
    }
    return rop6InvenRoute(t.intent, st);
  };
  shell._rop6Inven.mergePopClose = () => {
    if (!c.play) return { refusal: 'rop6-menu-no-play' };
    const r = c.play.invenMergePopClose();
    canvas.dataset.rop6InvenTap = (r && r.fired !== null && r.fired !== undefined)
      ? `mergefired:${r.fired}` : 'mergepop-empty';
    return r;
  };
  shell._rop6Inven.keys = { ...ROP6_INVEN_KEY };
}

/**
 * @param {any} c
 */
function installRouterSaveFacade(c) {
  const { canvas, rop6CeMissionLocationText, rop6FetchForm, shell } = c;
  shell._rop6Router = {
    // H-AX8: the router's loop-dep surface = the loop getters plus
    // the app's parsed forms (id-1 indexed, like the device's form
    // vector behind FormManager::LoadIngameState @0x177610).
    deps: () => {
      const d = c.play.surfaceDeps();
      const loc = rop6CeMissionLocationText(); // [p6-CE] the slm-desc feed (H-CE10) over the loop's null
      return { ...d, mission: { ...(d.mission ?? {}), ...(loc ? { locationText: loc } : {}) }, forms: (id) => { const f = rop6FetchForm(id - 1); return f.st === 'ready' ? f.form : null; } };
    },
    openMode: (row) => {
      c.rop6CeFeedSlmNames(); // [p6-CE] retry the H-CE10 feed until it lands
      const out = roP6InGameMenuOpenMode(row, shell._rop6Router.deps());
      canvas.dataset.rop6Router = out.refusal ? `refused:${String(out.refusal).slice(0, 60)}` : `mode:${out.mode}:${out.driver}`;
      return out;
    } };
  shell._rop6SaveLoad = {
    save: (opts) => c.play.saveManual(opts ?? {}), // H-CG1 (SaveNetCB @0x178884 legs)
    load: (opts) => c.play.loadManual(opts ?? {}), // H-CG1 (PopupCB_LoadSelect @0x178808 legs)
    lock: (v) => c.play.setSaveLock(v), // [GameUtilSave+0x36]
  };
}

/**
 * @param {any} c
 */
function installCouponConsoleFacade(c) {
  const { assetsHost, canvas, rop6ConsoleDismissDom, rop6ConsoleShow, rop6ConsoleSubmitDom, rop6CouponNetEnsure, rop6CouponPanelTap, rop6EpisodeRebuild, rop6FetchForm, rop6RecommendClose, rop6RecommendOpen, rop6RecommendSubmitDom, rop6RecommendTap, shell } = c;
  // [p6-EB step 2] the coupon-flow console entry verbs (design coords;
  // the canvas path routes through the same fns — one path or QA).
  shell._rop6Coupon = {
    open: () => rop6RecommendOpen(),
    close: (reason) => rop6RecommendClose(reason),
    tap: (x, y) => rop6RecommendTap(x, y),
    panelTap: (x, y) => rop6CouponPanelTap(x, y),
    type: (text) => (c.toolsHost().couponScreen ? c.toolsHost().couponScreen.mount.type(text) : { refusal: 'rop6-recommend-none' }),
    submit: () => rop6RecommendSubmitDom(),
    net: () => (rop6CouponNetEnsure() ? { ready: c.toolsHost().couponNetReady, coupons: c.toolsHost().couponNet.sd.couponCount | 0 } : { refusal: 'rop6-coupon-net-hostless' }),
    forms: () => ({ f28: rop6FetchForm(27).st, f37: rop6FetchForm(36).st, info: !!assetsHost.infoBytes }),
    state: () => ({
      screen: c.toolsHost().couponScreen ? c.toolsHost().couponScreen.kind : null,
      field: c.toolsHost().couponScreen ? c.toolsHost().couponScreen.mount.field.text : null,
      console: canvas.dataset.rop6Console ?? null }),
    // The J1 totals over the live episode model (clear-all proof).
    menuTotals: () => {
      const w = rop6EpisodeRebuild();
      if (!w) return { refusal: 'rop6-episode-forms-pending' };
      let listed = 0;
      for (const r of w.model.rows) listed += (r.listedMissions || []).length;
      const mains = w.model.rows.filter((r) => r.type === 0);
      return {
        listed,
        tabs: w.model.rows.filter((r) => r.type === 0 && r.hasStruct).length,
        mains3: mains.filter((r) => r.epiState === 3).length,
        mains: mains.length };
    } };
  shell._rop6Console = {
    show: (exchange) => rop6ConsoleShow(exchange ?? {}),
    type: (text) => (c.toolsHost().consoleScreen ? c.toolsHost().consoleScreen.type(text) : { refusal: 'rop6-console-none' }),
    submit: () => rop6ConsoleSubmitDom(),
    dismiss: () => rop6ConsoleDismissDom(),
    state: () => (c.toolsHost().consoleScreen ? {
      showing: c.toolsHost().consoleScreen.view.showing,
      armed: c.toolsHost().consoleScreen.view.showing,
      last: c.toolsHost().consoleScreen.view.last } : { showing: false }) };
}
