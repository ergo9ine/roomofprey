/**
 * rop6-solve / sim — one deterministic play session driven ONLY through the
 * public `play` facade verbs of `src/game/rop6/boot.js` (the same verbs the
 * production touch layer drives): `fieldScreenTap`, `fieldPan`, `invenUse`,
 * `invenMerge` + `invenMergePopClose`, `answerChoice`, `advanceText`,
 * `closePopup`, `resolvePrintPopup`, `qteTouch`, `minigameInput`,
 * `talentPress`, `openIngameMenu` + `closeIngameMenu`, `invenClose`.
 * It never reaches into the session, never calls a resolve verb, never sets a
 * verdict (trap 4): a verdict park is released only by `hands.mjs` input that
 * the committed models judge.
 *
 * A Sim is a REPLAYABLE value: `new Sim(env)` + the same `setup` + the same
 * macro-action path gives the same state every time (LCG rng, monotonic clock
 * — trap 5: never a pinned constant). The search forks by replay.
 *
 * MACRO ACTIONS (`act`) and the DSL v1 steps they record:
 *   {k:'tap', uid}          [invenClose when armed] [pan] tap      -> disarm? pan? tap
 *   {k:'use', item, uid}    [pan] arm item (invenUse) then tap     -> pan? use
 *   {k:'use', item}         arm only (a use script fired, or no target)
 *   {k:'pass', item, char}  invenPass (the PASS to pass slot char)  -> pass (v1.1)
 *   {k:'pass', item, char, uid}  [pan] PASS then tap with the pass-armed cursor -> pan? pass(+uid) (SV3)
 *   {k:'merge', x, y}       invenMerge + invenMergePopClose        -> merge
 *   {k:'choice', row}       answerChoice                           -> choice
 *   {k:'qte', outcome}      hands.playQte{Win,Lose}                -> qte
 *   {k:'minigame', outcome} hands.playMinigame{Win,Cancel}         -> minigame
 *   {k:'talent', answer}    talentPress (0 TRUE / 1 LIE)           -> talent (v1.1)
 *   {k:'talent', answer:2}  the countdown X leg (no press: the model answers 2 by itself) -> talent (v1.1)
 *   {k:'talent-swipe'}      talentSwipe (the op147 talk-stop, > 99 px) -> talent-swipe (v1.1)
 *   {k:'talent-skip'}       let the stop window pass unswiped      -> talent-skip (v1.1)
 *   {k:'menu', mode}        openIngameMenu + closeIngameMenu       -> menu {mode} (v1.1)
 *   {k:'row', row}          startEpisode + map 0 + mapFirstScript  -> menu {row} (v1; opt-in)
 *   {k:'episode', epi}      the FALSE arm: startEpisode(epi,-1) + hub map + mapFirstScript -> menu {episode} (v1.1;
 *                           opt-in: entering the hub is what LISTS an episode's first mission row — epi 1's hub
 *                           prologue 31 -> 31002 -> 32 -> 32002 op220 lists goal 120)
 *   {k:'disarm'}            invenClose (the leg-0 disarm)          -> disarm (v1.1)
 * and, inside `settle`, every player tap a text / popup wait needs is an
 * explicit `{a:'advance'}` step.
 *
 * THE RE-OPENED INVENTORY (SV3 fix, reverify:SV3 MF1): a script that runs op251 leaves the inventory OPEN when it
 * ends (`this.inven`). The armed tap of a use / pass action whose fired script did that is refused
 * (`use-tap:<uid>:inven-reopened` / `pass-tap:<uid>:inven-reopened`: GoGame, the only way back to the field with
 * that arm, drops it); in an OK-type inventory (op251 with u16@8 != 0, no GoGame) the field, the drag and the HUD are
 * out of reach (`tap|pan|menu|disarm:...inven-open-ok-type`) until a press in it (use / pass / a merge that fires).
 *
 * STATE: `key()` is the state identity the search dedupes on, `atoms()` the
 * persistent progress facts the novelty test counts, `checkpoint()` /
 * `Sim.fromCheckpoint()` the carried store a player's save would carry.
 *
 * TALENT (SV4): the loop runs the Talent form clock (`talentUi: true`, the
 * production semantics — `src/game/rop6/talent-ui.js` through the play facade:
 * `talentView`, `talentPress`, `talentSwipe`, ticks). Answers are searched like
 * any other choice (candidates 0/1, the stop swipe/skip, the countdown 2 last);
 * no answer is ever resolved by fiat — every press/swipe goes through the clock
 * and the clock's fires release through the committed `resolveTalent` /
 * `talentRetryFire` legs exactly as the device's QuitSelectState/QuitGameStart
 * do. The state key carries NO talent field: converging legs share it and the
 * first-visited (shortest = minimal-penalty) arrival wins the dedupe, which
 * also cuts the automatic retry cycles (fewer stages is strictly worse).
 */
import { createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';
import { rop6MakeLcg } from '../../../src/packs/rop6/core/vm.js';
import { createRoP6TickClock } from '../../../src/packs/rop6/core/stepper.js';
import { planTap, liveTapPoints, liveHitMatchesUid } from './env.mjs';
import * as hands from './hands.mjs';

export const SIM_SEED = 0x2f6e2b1;
const TICK_BUDGET = 40000;
/** The talk-stop swipe the solver emits (design px): the finger must leave its press point by MORE than 99 px on
 *  either axis (`_pnlTAll__OnKeypress` @0x1acf38-48 / @0x1acfaa-ba) — 140 clears it the way TL's own tests do. */
export const TALENT_SWIPE_PX = 140;
/**
 * The loop's ms clock (SV3, master TK). Every wait the solver makes counts GUEST TICKS (one `loop.tick()` = one
 * cGameManager::Run frame; the settle budget, the hands' model ticks), never wall time. The only reader of the ms
 * clock is the VM's op121 delay; production feeds it TK's tick clock, +33 ms per guest tick
 * (`createRoP6TickClock`: 1000/30 through __aeabi_idiv @0x297a56-68), so an op121 delay lasts the device's number of
 * frames. The op121 UNIT is settled by TK1-clock.md F1: EventDelay::SetDelayT (THEATER @0x1b061c) stores the operand
 * x 1000 (`mov.w r7,#0x3e8` @0x1b0624, `umull` @0x1b0654, `mla` @0x1b0660), so the 973 shipped delays are 1-5 SECONDS
 * on the device; master's vm.js still stores them as ms, branch vd applies F1. The solver is ready for it: a 1 s wait is
 * 31 ticks of this clock inside the 40,000-tick settle budget (the row-1 story and New Game plans are bit-identical on
 * a vd vm.js overlay). `env.simClock = 'loop-default'` keeps the loop's own default clock for comparison.
 */
function simClock(env) {
  return env.simClock === 'loop-default' ? undefined : createRoP6TickClock().now;
}

const fnv = (bytes) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
};

/** Deep copy of plain flag-store data (typed arrays, arrays, plain objects, scalars). */
function cloneData(v) {
  if (v === null || typeof v !== 'object') return v;
  if (ArrayBuffer.isView(v)) return v.slice();
  if (Array.isArray(v)) return v.map(cloneData);
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = cloneData(x);
  return out;
}

export class Sim {
  /**
   * @param {object} env createSolveEnv() result
   * @param {object} [opts] `gs` (a prebuilt flag store), `inv` (27-byte inventory), `seed`
   */
  constructor(env, { gs = null, inv = null, seed = SIM_SEED } = {}) {
    this.env = env;
    // HARNESS CAUTION (MC1 §9.1): createRoP6PlayLoop builds its session on `boot.gameSwitch`, so two loops on
    // ONE store leak event bits and the op196 Talk code [GS+0x330] (headSeq) into each other. Every Sim owns
    // its store: a fresh one (env.freshGameSwitch) or a caller-built one (a save / a checkpoint copy) — never
    // the env boot's shared store.
    if (gs && env.boot && gs === env.boot.gameSwitch) throw new Error('Sim: refusing the boot\'s shared gameSwitch (a solve must start from its own store)');
    this.gs = gs ?? env.freshGameSwitch();
    this.loop = createRoP6PlayLoop({
      boot: { chunks: env.chunks, gameSwitch: this.gs, entry: env.boot.entry, ctx2dOf: () => null },
      tables: env.tables,
      surface: env.surface,
      storage: null, // autosaves are best-effort named refusals; the flow never reads them back
      rng: rop6MakeLcg(seed >>> 0),
      now: simClock(env),
      sprites: env.sprites,
      talentUi: true, // SV4: the Talent form clock (the production semantics) — belts play, never fresh-hold
      // the rush/release/timing geometry the models resolve scale/rate/window from — pinned to the
      // staged widget frames (set-27/28 img0 = 288x288 -> radius 144), read synchronously (no I/O)
      qteGeomFor: (spec) => (spec.kind === 'rush' || spec.kind === 'release' || spec.kind === 'timing'
        ? { surfaceW: 1280, surfaceH: 768, radius: 144, widgetH: 288 } : null),
    });
    if (inv) this.loop.restoreInventory(inv);
    this.steps = []; // recorded DSL steps (player-visible)
    this.seed = []; // host/setup steps (never part of a plan)
    this.awaiting = []; // steps still missing their `expect`
    this.recording = true;
    this.home = null; // field the solve started in
    this.ticks = 0;
    this.actions = 0;
    this.mapEvents = []; // ChangeMap targets seen (op72/73 args[0])
    this.stale = 0;
    this.lastRefusal = null;
    this.cleared = 0;
    this.itemGot = 0;
    this.rowsFired = new Set(); // ladder rows whose mission tap already ran (a row fires once per path)
    this.episodesFired = new Set(); // episode-hub entries already taken (a hub entry fires once per path)
    // The inventory an op251 left OPEN (SV3 fix, reverify:SV3 MF1): 1 = the USE type (GoGame shown), 0 = the OK type
    // (no GoGame), null = none. op251 = SetIngameState(u16@8 != 0 ? 3 : 2) (THEATER case @0x19ad0e-1e) ->
    // LoadIngameState tbh @0x1c8cd4 cases 2/3 -> ShowForm<InvenGame>(0xe) @0x1c8d72 + SetInvenType(state == 2)
    // @0x1c8d76-88. While it is open the field takes no tap (IngameGame::_cusAfter__OnProcess runs cSlm::InputProc
    // @0x1aef3a only when [IngameMain+0x14] == 0, @0x1aef2a-30) and the script that opened it has ended (every one of
    // the 449 shipped op251 ends its arm). It is left only by a press in it (USE / Ok / PASS: the leg re-arms the
    // selected slot @0x1aa544-4e, then SetIngameState(0) @0x1aa276-7c or the fired script's SetIngameState(1)
    // @0x1c8f72-74), a merge whose script fires, or GoGame — leg 0, which DROPS the arm ([Item+0x29] = 0, [Item+0x2a]
    // = 0xff @0x1aa268-72) and is shown for the USE type only (SetInvenType: member +0x2a8 shown iff type 1,
    // @0x1a9594-98 / @0x1a95e6-e8; the same code as ORIGINAL @0x15872c, where CH-hud-inven.md pins it as GoGame).
    this.inven = null;
    this.reopens = 0; // op251 re-opens seen (diagnosis)
  }

  /** A store nothing has written yet: every event bit 0 and the Talk code [GS+0x330] -1 (fresh -1 @0x15356a). */
  static storeIsClean(gs) {
    if (!gs || (gs.headSeq | 0) !== -1) return false;
    const ev = gs.events;
    for (let i = 0; i < ev.length; i += 1) if (ev[i]) return false;
    return true;
  }

  // ---- observation -------------------------------------------------------
  fieldNo() { return this.loop.fieldState().fieldNo; }
  slots() { return this.loop.itemState().slots; }
  cursor() {
    const it = this.loop.itemState();
    const c = it.cursor;
    const armed = c.useFlag !== 0 && c.armedSlot !== 0xff && c.armedSlot < it.slots.length;
    // a28 = [Item+0x28]: the pass char a PASS wrote (PassItem @0x159844), 0xff after a USE (@0x1598cc) — what op208's
    // CheckPassChar @0x198b50 compares
    return { useFlag: c.useFlag, armedSlot: c.armedSlot, armed, armedItem: armed ? it.slots[c.armedSlot] : -1, a28: c.a28 ?? 0xff };
  }
  /** The HUD/pass words that change what the player can do (SV3, master HT): the stored pass chars (GS+0x3206c/d =
   *  `flags68`, written by op194 SetSwitchPassChar) and the Back word [Event+0x10] (op127). '' while both are fresh,
   *  so a state without them keeps its SV2 identity. */
  hudSig() {
    const f = this.gs.flags68;
    const back = this.loop.hudInputs().backFlag | 0;
    const p0 = f ? f[0] : 0xff;
    const p1 = f ? f[1] : 0xff;
    return p0 === 0xff && p1 === 0xff && back === -1 ? '' : `p${p0}.${p1}k${back}`;
  }
  waitsNow() { return this.loop.waits(); }
  expectNow() {
    const e = {
      block: this.loop.block,
      map: this.fieldNo(),
      waits: this.loop.waits().join(','),
      item: this.slots().slice(),
    };
    if (e.block === null || e.block === undefined) delete e.block; // nothing fired yet (a carried checkpoint): no label to assert
    return e;
  }
  /** Names of the global var slots when the facade exposes them (handoff hunk). */
  varsSig() {
    const rv = this.loop.readVar;
    if (typeof rv !== 'function') return '';
    const out = [];
    for (let i = 0; i < 32; i += 1) { const v = rv('global', i); if (v) out.push(`${i}=${v}`); }
    return out.join(',');
  }
  /** The state identity (quiescent or decision node). */
  key() {
    const l = this.loop;
    const fs = l.fieldState();
    const d = l.defOffsetState();
    const c = this.cursor();
    const gs = this.gs;
    const hud = this.hudSig();
    return [
      fs.fieldNo, d.defOffset, d.defLocked ? 1 : 0,
      this.slots().join(','), c.armed ? (c.a28 !== 0xff ? `${c.armedItem}@${c.a28}` : c.armedItem) : -1,
      fnv(gs.events), gs.headSeq | 0,
      this.rowsFired.size ? [...this.rowsFired].sort((a, b) => a - b).join('.') : '',
      this.episodesFired.size ? `e${[...this.episodesFired].sort((a, b) => a - b).join('.')}` : '',
      this.varsSig(),
      this.decisionKey(),
      ...(hud ? [hud] : []),
      // an OK-type inventory left open (no GoGame) takes away the field and the HUD: a different state. The USE type
      // offers the same actions as the field (GoGame first), so it keeps the state's identity.
      ...(this.inven === 0 ? ['inv0'] : []),
    ].join('|');
  }
  decisionKey() {
    const l = this.loop;
    const w = l.waits();
    if (!w.length) return '';
    if (w.includes('choice')) return `c${l.published.choice?.answers?.length ?? 0}:${l.block}`;
    const v = l.verdictState();
    if (v.qte) return `q:${v.qte.kind}:${l.block}`;
    if (v.minigame) return `m:${v.minigame.game}:${l.block}`;
    // SV4: a talent question and a talk-stop window share the waits+block with each other — and a skipped stop
    // shares them with the question behind it (same leg, no fire between) — so the key would merge them and a
    // skip's own result would dupe against its parent: the search could never get past a skipped stop (row 136).
    // Mark the pending talent decision (:tq open question, :ts armed window, :ta live form otherwise). Stages stay
    // OUT: a retried question prunes against its fresh twin (fewer stages is strictly worse — sound).
    let tm = '';
    const tv = typeof l.talentView === 'function' ? l.talentView() : null;
    if (tv && tv.alive) tm = tv.select && tv.select.phase === 'open' ? ':tq' : (tv.talk && tv.talk.stop && tv.talk.stop.armed && !tv.talk.stop.act ? ':ts' : ':ta');
    return `w:${w.join('+')}:${l.block}${tm}`;
  }
  /** Novelty atoms: persistent, player-visible progress facts. */
  atoms() {
    const l = this.loop;
    const out = [];
    const ev = this.gs.events;
    for (let i = 0; i < ev.length; i += 1) {
      const b = ev[i];
      if (!b) continue;
      for (let j = 0; j < 8; j += 1) if (b & (0x80 >> j)) out.push(`b${i * 8 + j}`); // MSB-first (@0x1501da)
    }
    const slots = this.slots();
    const cnt = new Map();
    for (const s of slots) cnt.set(s, (cnt.get(s) ?? 0) + 1);
    for (const [s, n] of cnt) { out.push(`i${s}`); if (n > 1) out.push(`i${s}x${n}`); }
    out.push(`m${l.fieldState().fieldNo}`);
    out.push(`o${l.defOffsetState().defOffset}`);
    const hs = this.gs.headSeq | 0;
    if (hs !== -1) out.push(`h${hs}`);
    // SV3: a stored pass char (op194) and an armed Back word (op127) are progress the HUD shows (novelty atoms)
    const f = this.gs.flags68;
    if (f) for (let s = 0; s < 2; s += 1) if (f[s] !== 0xff) out.push(`p${f[s]}`);
    const back = l.hudInputs().backFlag | 0;
    if (back !== -1) out.push(`k${back}`);
    const vs = this.varsSig();
    if (vs) for (const t of vs.split(',')) out.push(`v${t}`);
    const dk = this.decisionKey();
    if (dk) out.push(`d${dk}`);
    return out;
  }

  // ---- recording ---------------------------------------------------------
  emit(step) {
    if (!this.recording) return step;
    this.steps.push(step);
    this.awaiting.push(step);
    return step;
  }
  stamp() {
    if (!this.awaiting.length) return;
    const e = this.expectNow();
    for (const s of this.awaiting) {
      s.expect = { ...(s.expect ?? {}), ...e, item: e.item.slice() };
      // a pan / disarm fires nothing: the block label is the previous step's, not a fact about this step
      if (s.a === 'pan' || s.a === 'disarm') delete s.expect.block;
    }
    this.awaiting.length = 0;
  }

  // ---- frame pump --------------------------------------------------------
  /** One loop frame + the host duties (record supply for a held ChangeMap). */
  tickOnce() {
    const l = this.loop;
    const r = l.tick();
    this.ticks += 1;
    for (const e of l.events()) {
      if (e.k === 'map' && Number.isInteger(e.args?.[0])) this.mapEvents.push(e.args[0]);
      else if (e.k === 'chapter-clear') this.cleared += 1;
      else if (e.k === 'item-got') this.itemGot += 1;
      else if (e.k === 'ingame-state' && (e.v === 2 || e.v === 3)) { this.inven = e.v === 2 ? 1 : 0; this.reopens += 1; } // vm.js case 251
    }
    if (r.staleField !== undefined) this.stale += 1;
    if (r.holdField !== undefined && r.holdField !== null) this.supplyRecord(r.holdField);
    return r;
  }
  /** Tick once; on a loop refusal stamp the pending steps and name it (settle's tail, shared by the talent wait legs). */
  tickChecked() {
    const r = this.tickOnce();
    if (r.status === 'refused') {
      this.stamp();
      this.lastRefusal = r.refusal?.name ?? 'refused';
      return { end: 'dead', why: `refused:${this.lastRefusal}` };
    }
    return r;
  }
  /** The host's ShowField fetch: register the armed map's record (+ its sprite sets). */
  supplyRecord(mapNo) {
    const bytes = this.env.slmBytes(mapNo);
    if (!bytes) return false; // no record ships: the loop's hold expires into the named stale leg
    this.env.ensureSprites(bytes);
    const r = this.loop.preloadFieldBytes(bytes, mapNo);
    return !r.refusal;
  }

  /**
   * Run the loop until the player has a decision or the scene is quiet,
   * answering every TEXT / POPUP wait with the tap a player makes (recorded
   * as `advance`). Returns:
   *   {end:'quiet'}                 scene finished, nothing pending
   *   {end:'choice', rows}          a choice awaits a row tap
   *   {end:'qte'|'minigame', ...}   a verdict park awaits the player's input
   *   {end:'talent'}                an open talent question awaits a press (or the countdown)
   *   {end:'talent-stop'}           an armed talk-stop window awaits a swipe (or the line's end)
   *   {end:'dead', why}             refused / budget / unplayable
   *   {end:'map', to}               (stopOnMap) the shown field changed
   */
  settle(opts = {}) {
    const r = this._settle(opts);
    this.end = r;
    return r;
  }
  _settle({ stopOnMap = false, home = this.home } = {}) {
    const l = this.loop;
    for (let n = 0; n < TICK_BUDGET; n += 1) {
      const r = this.tickOnce();
      if (r.status === 'refused') {
        this.stamp();
        this.lastRefusal = r.refusal?.name ?? 'refused';
        return { end: 'dead', why: `refused:${this.lastRefusal}` };
      }
      if (stopOnMap && home !== null && this.fieldNo() !== home && this.fieldNo() !== null) {
        this.stamp();
        return { end: 'map', to: this.fieldNo() };
      }
      // SV4: a talent question is a decision the moment its timer panel is up (the press is SelectTrueLieBut
      // @0x1ac1f8, gated on the panel @0x1ac1fc-204), and an armed talk-stop window is a decision too (swipe it or
      // let the line play) — both read off the form as the player sees it (talentView). The pre-TL
      // `talentShadow() > 4` check is stale (clock state 5 is "between questions") and never fired on shipped data.
      const tv = typeof l.talentView === 'function' ? l.talentView() : null;
      if (tv && tv.select && tv.select.phase === 'open') {
        const t = l.verdictState().talent;
        if (t && !t.resolved) { this.stamp(); return { end: 'talent' }; }
      }
      const stop = tv && tv.talk && tv.talk.stop;
      if (tv && stop && stop.armed && !stop.act) { this.stamp(); return { end: 'talent-stop' }; }
      const waits = l.waits();
      if (waits.includes('choice')) {
        const rows = l.published.choice?.answers?.length ?? 0;
        this.stamp();
        if (rows > 0) return { end: 'choice', rows };
        return { end: 'dead', why: 'choice-no-rows (no timeout verb on the facade)' };
      }
      if (waits.includes('text') || waits.includes('itempop') || waits.includes('printpopup')) {
        this.stamp();
        const wait = waits.includes('text') ? 'text' : waits.includes('itempop') ? 'itempop' : 'printpopup';
        this.emit(wait === 'text' ? { a: 'advance' } : { a: 'advance', wait });
        if (wait === 'text') l.advanceText();
        else if (wait === 'itempop') l.closePopup();
        else l.resolvePrintPopup();
        continue;
      }
      if (r.status === 'seam') {
        this.stamp();
        const kind = r.refusal?.kind;
        if (kind === 'verdict') {
          const v = l.verdictState();
          if (v.qte) return { end: 'qte', kind: v.qte.kind };
          if (v.minigame) return { end: 'minigame', game: v.minigame.game };
          return { end: 'dead', why: `verdict-seam-no-model:${r.refusal?.name}` };
        }
        return { end: 'dead', why: `seam:${r.refusal?.name ?? '?'}` };
      }
      if (r.status === 'done' || r.status === 'idle') { // idle = nothing ever ran in this loop (a carried checkpoint)
        this.stamp();
        return { end: 'quiet' };
      }
    }
    this.stamp();
    return { end: 'dead', why: 'tick-budget' };
  }

  // ---- setup (host verbs, never part of a plan) -------------------------
  /** Apply an ordered list of host setup verbs. `drain` settles silently. */
  setup(list) {
    const l = this.loop;
    const was = this.recording;
    for (const s of list) {
      if (s.loadField !== undefined) {
        const bytes = this.env.slmBytes(s.loadField);
        if (!bytes) throw new Error(`setup: no record for map ${s.loadField}`);
        this.env.ensureSprites(bytes);
        const r = l.loadFieldBytes(bytes, s.loadField);
        if (r.refusal) throw new Error(`setup: loadField ${s.loadField}: ${r.refusal}`);
      } else if (s.mapFirst) {
        const r = l.mapFirstScript();
        if (r.refusal) throw new Error(`setup: mapFirstScript: ${r.refusal}`);
      } else if (s.startBlock !== undefined) {
        const r = l.startBlock(s.startBlock);
        if (r.status === 'refused') throw new Error(`setup: startBlock ${s.startBlock}: ${r.refusal?.name}`);
      } else if (s.startEpisode) {
        const r = l.startEpisode(s.startEpisode);
        if (r.refusal) throw new Error(`setup: startEpisode: ${r.refusal}`);
        if (s.startEpisode.goalIdx !== undefined && s.startEpisode.goalIdx !== null) this.rowsFired.add(s.startEpisode.goalIdx);
      } else if (s.drain) {
        this.recording = false;
        const r = this.settle({});
        this.awaiting.length = 0;
        this.recording = was;
        if (r.end === 'dead') throw new Error(`setup: drain ended dead (${r.why})`);
        if (r.end !== 'quiet') throw new Error(`setup: drain ended at a ${r.end} decision (name the answer in the setup list)`);
      } else if (s.choice !== undefined) {
        l.answerChoice(s.choice);
      } else if (s.items) {
        // a staged hand (host seed; use ONLY in tests that name it) — never part of a plan
        throw new Error('setup: items seed is not supported (seed through a real block: startBlock)');
      }
      this.seed.push(s);
    }
  }

  // ---- macro actions -----------------------------------------------------
  /** Execute one macro action and settle. Returns `{ ok, end, ... }`. */
  act(a) {
    this.actions += 1;
    const l = this.loop;
    switch (a.k) {
      case 'tap': return this.actTap(a);
      case 'use': return this.actUse(a);
      case 'pass': return this.actPass(a);
      case 'merge': return this.actMerge(a);
      case 'choice': {
        const r = l.answerChoice(a.row);
        if (typeof r.verb !== 'string' || !r.verb.startsWith('choice:')) return { ok: false, end: 'dead', why: `choice:${String(r.verb)}` };
        this.emit({ a: 'choice', row: a.row });
        return { ok: true, ...this.settle({}) };
      }
      case 'qte': return this.actVerdict('qte', a);
      case 'minigame': return this.actVerdict('minigame', a);
      case 'talent': return this.actTalent(a);
      case 'talent-swipe': return this.actTalentSwipe();
      case 'talent-skip': return this.actTalentSkip();
      case 'row': return this.actRow(a);
      case 'episode': return this.actEpisode(a);
      case 'menu': {
        // the HUD Talk / Back live on the state-0 form (IngameGame, form 1): an open OK-type inventory has no way
        // there; a USE-type one is left by GoGame first, which drops an arm (recorded like the tap's disarm)
        if (this.inven === 0) return { ok: false, end: 'dead', why: 'menu:inven-open-ok-type' };
        if (this.inven === 1 && this.cursor().armed) { l.invenClose(); this.emit({ a: 'disarm' }); this.stamp(); }
        this.inven = null;
        const o = l.openIngameMenu(a.mode ?? 2);
        if (!o.armed) return { ok: false, end: 'dead', why: 'menu-not-armed' };
        const c = l.closeIngameMenu();
        if (c.fired === null || c.fired === undefined) return { ok: false, end: 'dead', why: 'menu-close-fires-nothing' };
        this.emit({ a: 'menu', mode: a.mode ?? 2 });
        return { ok: true, ...this.settle({}) };
      }
      case 'disarm': {
        if (this.inven === 0) return { ok: false, end: 'dead', why: 'disarm:inven-open-ok-type' }; // GoGame is not shown
        l.invenClose();
        this.inven = null;
        this.emit({ a: 'disarm' });
        this.stamp();
        this.end = { end: 'quiet' };
        return { ok: true, end: 'quiet' };
      }
      default: return { ok: false, end: 'dead', why: `unknown-action:${a.k}` };
    }
  }

  /**
   * The mission-row tap (EpisodeMenu @0x188d10 -> StartGame(1,1,epi,row) @0x177784): the TRUE arm
   * stores Map+0x18 = SET_16[row].word+8, shows map 0 and RunMapFirstScript fires it RAW. Only a row
   * the device LISTS NOW (GetClearGoalState != 0, armed by real op220/223 play) is offered.
   */
  actRow(a) {
    const l = this.loop;
    const row = this.env.ladder().find((r) => r.goalIdx === a.row);
    if (!row) return { ok: false, end: 'dead', why: `row:not-on-the-ladder:${a.row}` };
    if (l.getClearGoalState(row.goalIdx) === 0) return { ok: false, end: 'dead', why: `row:not-listed:${a.row}` };
    const se = l.startEpisode({ epiNum: row.epi, goalIdx: row.goalIdx });
    if (se.refusal) return { ok: false, end: 'dead', why: `row:${se.refusal}` };
    const b0 = this.env.slmBytes(0);
    if (!b0) return { ok: false, end: 'dead', why: 'row:no-map-0-record' };
    this.env.ensureSprites(b0);
    const lr = l.loadFieldBytes(b0, 0);
    if (lr.refusal) return { ok: false, end: 'dead', why: `row:${lr.refusal}` };
    const mf = l.mapFirstScript();
    if (mf.refusal) return { ok: false, end: 'dead', why: `row:${mf.refusal}` };
    this.inven = null; // a new scene (StartGame) — no inventory is left open
    this.rowsFired.add(row.goalIdx);
    this.emit({ a: 'menu', row: row.goalIdx });
    return { ok: true, ...this.settle({}) };
  }

  /**
   * The episode-hub entry (the FALSE arm of the episode menu: CONTINUE @0x187230 and NEW-START @0x1877ec pass
   * goalIdx -1 with enable 0, hub map from SET_15, slot -1 — boot.js startEpisode; on the THEATER blob
   * IngameMain::StartGame @0x1c8e4c from EpisodeMenu::OnSpriteEnd_CheckClose @0x1d99b0/@0x1d9a10 (r1 = 1 @0x1d99ae).
   * A new scene: StartGame tails SetIngameState(5) -> ShowField -> RunMapFirstScript fires the hub band RAW, and
   * the hub prologue is what LISTS the episode's first mission row (epi 1: FALSE arm -> map 31 -> 31002
   * ChangeMap(32) -> 32002 op220 SetGoalState(120,1) -> GameSwitch::GetClearGoalState @0x1a3244 (THEATER) reads
   * nonzero: row 120 listed).
   * Only an episode whose hub record ships is offered (candidates gate); the fire refuses BY NAME otherwise.
   */
  actEpisode(a) {
    const l = this.loop;
    const se = l.startEpisode({ epiNum: a.epi, goalIdx: -1 });
    if (se.refusal) return { ok: false, end: 'dead', why: `episode:${se.refusal}` };
    const hub = se.hubMap;
    if (hub === null || hub === undefined) return { ok: false, end: 'dead', why: `episode:no-hub:${a.epi}` };
    const bytes = this.env.slmBytes(hub);
    if (!bytes) return { ok: false, end: 'dead', why: `episode:no-record:${hub}` };
    this.env.ensureSprites(bytes);
    const lr = l.loadFieldBytes(bytes, hub);
    if (lr.refusal) return { ok: false, end: 'dead', why: `episode:${lr.refusal}` };
    const mf = l.mapFirstScript();
    if (mf.refusal) return { ok: false, end: 'dead', why: `episode:${mf.refusal}` };
    this.inven = null; // a new scene (StartGame) — no inventory is left open
    this.episodesFired.add(a.epi);
    this.emit({ a: 'menu', episode: a.epi });
    return { ok: true, ...this.settle({}) };
  }

  /** pan + hit point for a uid at the CURRENT camera (null = untappable). */
  tapPlan(uid) {
    const fs = this.loop.fieldState();
    const info = this.env.fieldInfo(fs.fieldNo);
    if (!info || info.error) return null;
    const view = this.loop.fieldView();
    if (!view) return null;
    const p = planTap(info, uid, view.cam);
    const live = typeof this.loop.fieldLiveObject === 'function' ? (o) => this.loop.fieldLiveObject(o) : null;
    if (p && !live) return p;
    // [K-REG] a record plan is trusted only while its world point still hits
    // the uid through the LIVE hit test (the leg fieldScreenTap resolves): fa
    // MF4 runtime retargets move areas without touching the record, so the
    // point can go stale while the uid stays tappable elsewhere (map 70 uid8
    // after a dial press). A stale plan falls through to the live scan below.
    if (p && liveHitMatchesUid(view, p.at.x + p.cam.x, p.at.y + p.cam.y, uid, live)) return p;
    // [p6-INT6] record-silent but live-tappable (fa MF4 runtime areas, e.g. map 6 uid14 post-USE-4):
    // plan from the live view's verified points through the same camera projection. The live
    // resolver is the loop's own fieldLiveObject (boot.js): roP6FieldLiveObject reads the
    // visible/motion/cut/alpha fields off whatever it returns, so the mapped object
    // satisfies the patch contract exactly (idempotent over the mapped object).
    const pts = liveTapPoints(view, uid, live);
    if (!pts.length) return null;
    return planTap({ tap: new Map([[uid, { points: pts }]]), maxCamX: info.maxCamX, maxCamY: info.maxCamY }, uid, view.cam);
  }

  doPanAndTap(uid) {
    const l = this.loop;
    const p = this.tapPlan(uid);
    if (!p) return { ok: false, end: 'dead', why: `untappable:${uid}` };
    if (p.pan) {
      // a drag is field input too: none while an OK-type inventory is open; a USE-type one is left by GoGame first
      if (this.inven === 0) return { ok: false, end: 'dead', why: `pan:${uid}:inven-open-ok-type` };
      this.inven = null;
      const r = l.fieldPan(p.pan.dx, p.pan.dy);
      if (r.refusal) return { ok: false, end: 'dead', why: `pan:${r.refusal}` };
      this.emit({ a: 'pan', dx: p.pan.dx, dy: p.pan.dy, expect: { cam: { ...r.cam } } });
      this.stamp(); // a pan changes only the camera: its expect is the state right now
    }
    return { ok: true, plan: p };
  }

  actTap(a) {
    const l = this.loop;
    // an OK-type inventory an op251 left open has no GoGame: no field tap until a press in it leaves it (MF1)
    if (this.inven === 0) return { ok: false, end: 'dead', why: `tap:${a.uid}:inven-open-ok-type` };
    if (this.cursor().armed) {
      // a plain tap with an item armed would be an ARMED tap (the cursor is part of the state):
      // the player drops the arm first (inventory close = the leg-0 disarm @0x1aa268-72)
      l.invenClose();
      this.emit({ a: 'disarm' });
      this.stamp();
    }
    this.inven = null; // a USE-type inventory left open: GoGame (the disarm above, or a no-op one with nothing armed)
    const pt = this.doPanAndTap(a.uid);
    if (!pt.ok) return pt;
    const r = l.fieldScreenTap(pt.plan.at.x, pt.plan.at.y);
    if (r.refusal || r.objectId !== a.uid) return { ok: false, end: 'dead', why: `tap:${a.uid}:${r.refusal ?? `hit-${r.objectId}`}` };
    this.emit({ a: 'tap', uid: a.uid, at: { x: pt.plan.at.x, y: pt.plan.at.y } });
    return { ok: true, ...this.settle({}) };
  }

  useScriptOf(item) {
    const s11 = this.env.tables.sheets.SET_11;
    if (!s11 || item < 0 || item >= s11.count) return -1;
    const v = new DataView(s11.rows.buffer, s11.rows.byteOffset + item * s11.stride, s11.stride).getUint32(8, true);
    return v === 0xffffffff ? -1 : v;
  }
  /** The PASS script of an item (SET_11 u32@+0xc, -1 none: 137 of 282 items ship one). */
  passScriptOf(item) {
    const s11 = this.env.tables.sheets.SET_11;
    if (!s11 || item < 0 || item >= s11.count) return -1;
    const v = new DataView(s11.rows.buffer, s11.rows.byteOffset + item * s11.stride, s11.stride).getUint32(0xc, true);
    return v === 0xffffffff ? -1 : v;
  }

  /**
   * The inventory PASS (InvenGame::SetState(7) pass leg @0x15973c, PassItem @0x159844): hand item `a.item` to the
   * pass character in slot `a.char` — any slot the inventory shows (`_sgPassBut<c>`, c < CheckCntExistPassChar();
   * SV3: no CheckNShowPassTxt gate, that rule only picks the pass text). PassItem writes [Item+0x28] =
   * GetPassCharIndex(c) and arms the cursor like a USE; the item's PASS script (SET_11 u32@+0xc) fires.
   * With `a.uid` the armed cursor then taps that object (an op208 dispatch reads the char): a fired PASS script runs
   * first as its own step and the tap follows (the arm survives a fired script, like a USE whose press fired one —
   * UNLESS that script re-opened the inventory: op251, see `this.inven`; the only field exit then is GoGame, which
   * drops the arm, so the armed tap is refused, `pass-tap:<uid>:inven-reopened`); with no PASS script the inventory
   * closes keeping the arm (app.js `rop6-inven-pass`, T tail @0x1aa276) and the tap is part of the same step.
   */
  actPass(a) {
    const l = this.loop;
    const slot = this.slots().lastIndexOf(a.item);
    if (slot < 0) return { ok: false, end: 'dead', why: `pass:item-not-held:${a.item}` };
    const shown = Math.min(2, l.itemState().pass?.count ?? 0);
    if (!(Number.isInteger(a.char) && a.char >= 0 && a.char < shown)) return { ok: false, end: 'dead', why: `pass:no-slot:${a.char}` };
    const script = this.passScriptOf(a.item);
    let pt = null;
    if (a.uid !== undefined) {
      pt = this.doPanAndTap(a.uid);
      if (!pt.ok) return pt;
    }
    const r = l.invenPass(slot, script, a.char);
    if (r.armed === false) return { ok: false, end: 'dead', why: `pass:not-armed:${a.item}` };
    this.inven = null; // the press leaves the form (script -1: SetIngameState(0) @0x1aa276-7c; fired: state 1 @0x1c8f72-74)
    if (a.uid === undefined || script !== -1) {
      this.emit({ a: 'pass', item: a.item, char: a.char });
      const s = this.settle({});
      if (a.uid === undefined || s.end !== 'quiet') return { ok: true, ...s };
      if (this.inven !== null) return { ok: false, end: 'dead', why: `pass-tap:${a.uid}:inven-reopened` };
      const t = l.fieldScreenTap(pt.plan.at.x, pt.plan.at.y);
      if (t.refusal || t.objectId !== a.uid) return { ok: false, end: 'dead', why: `pass-tap:${a.uid}:${t.refusal ?? `hit-${t.objectId}`}` };
      this.emit({ a: 'tap', uid: a.uid, at: { x: pt.plan.at.x, y: pt.plan.at.y } });
      return { ok: true, ...this.settle({}) };
    }
    const t = l.fieldScreenTap(pt.plan.at.x, pt.plan.at.y);
    if (t.refusal || t.objectId !== a.uid) return { ok: false, end: 'dead', why: `pass-tap:${a.uid}:${t.refusal ?? `hit-${t.objectId}`}` };
    this.emit({ a: 'pass', item: a.item, char: a.char, uid: a.uid, at: { x: pt.plan.at.x, y: pt.plan.at.y } });
    return { ok: true, ...this.settle({}) };
  }

  actUse(a) {
    const l = this.loop;
    const slots = this.slots();
    const slot = slots.lastIndexOf(a.item); // GetSlotIdxByItemIdx: the LAST slot holding the id
    if (slot < 0) return { ok: false, end: 'dead', why: `use:item-not-held:${a.item}` };
    const script = this.useScriptOf(a.item);
    let pt = null;
    if (a.uid !== undefined) {
      pt = this.doPanAndTap(a.uid);
      if (!pt.ok) return pt;
    }
    const u = l.invenUse(slot, script);
    if (u.armed === false) return { ok: false, end: 'dead', why: `use:not-armed:${a.item}` };
    this.inven = null; // the press (USE / Ok) leaves the form (script -1: SetIngameState(0) @0x1aa276-7c; fired: state 1)
    if (script !== -1) {
      // the USE press itself fired a script: it runs first (its own step), the target tap is separate
      this.emit({ a: 'use', item: a.item });
      const s = this.settle({});
      if (a.uid === undefined || s.end !== 'quiet') return { ok: true, ...s };
      // MF1: the script re-opened the inventory (op251): every tap now goes to it and its only field exit, GoGame,
      // drops the arm (leg 0 @0x1aa268-72) — the armed tap cannot be made (map 17: USE 19 -> 17015, USE 75 -> 17016)
      if (this.inven !== null) return { ok: false, end: 'dead', why: `use-tap:${a.uid}:inven-reopened` };
      const r = l.fieldScreenTap(pt.plan.at.x, pt.plan.at.y);
      if (r.refusal || r.objectId !== a.uid) return { ok: false, end: 'dead', why: `use-tap:${a.uid}:${r.refusal ?? `hit-${r.objectId}`}` };
      this.emit({ a: 'tap', uid: a.uid, at: { x: pt.plan.at.x, y: pt.plan.at.y } });
      return { ok: true, ...this.settle({}) };
    }
    if (a.uid === undefined) {
      this.emit({ a: 'use', item: a.item });
      this.stamp();
      this.end = { end: 'quiet' };
      return { ok: true, end: 'quiet' };
    }
    const r = l.fieldScreenTap(pt.plan.at.x, pt.plan.at.y);
    if (r.refusal || r.objectId !== a.uid) return { ok: false, end: 'dead', why: `use-tap:${a.uid}:${r.refusal ?? `hit-${r.objectId}`}` };
    this.emit({ a: 'use', item: a.item, uid: a.uid, at: { x: pt.plan.at.x, y: pt.plan.at.y } });
    return { ok: true, ...this.settle({}) };
  }

  actMerge(a) {
    const l = this.loop;
    const slots = this.slots();
    const i = slots.indexOf(a.x);
    let j = slots.indexOf(a.y);
    if (a.x === a.y) j = slots.indexOf(a.y, i + 1);
    if (i < 0 || j < 0 || i === j) return { ok: false, end: 'dead', why: `merge:not-held:${a.x}+${a.y}` };
    const m = l.invenMerge(i, j);
    if (m.silent || m.rc === -1 || m.rc === null) return { ok: false, end: 'dead', why: `merge:refused:${a.x}+${a.y}` };
    this.emit({ a: 'merge', x: a.x, y: a.y });
    let fired = m.fired ?? null;
    if (m.popup && m.popup.itempop) fired = l.invenMergePopClose().fired ?? null; // the ItemPop close fires the recipe's script
    if (fired !== null) this.inven = null; // a fired merge script leaves the form (state 1); its own op251 may re-open it
    return { ok: true, ...this.settle({}) };
  }

  actVerdict(kind, a) {
    const l = this.loop;
    const tick = () => this.tickOnce();
    if (kind === 'qte') {
      const r = a.outcome === 'lose' ? hands.playQteLose(l, tick) : hands.playQteWin(l, tick);
      if (!r.ok) return { ok: false, end: 'dead', why: r.why };
      const step = { a: 'qte', kind: r.kind === 'tabRush' ? 'tabrush' : r.kind };
      if (a.outcome === 'lose') step.outcome = 'lose';
      this.emit(step);
      return { ok: true, ...this.settle({}) };
    }
    const r = a.outcome === 'cancel' ? hands.playMinigameCancel(l) : hands.playMinigameWin(l, { scratch: this.env.scratchGeometry ? this.env.scratchGeometry() : null });
    if (!r.ok) return { ok: false, end: 'dead', why: r.why };
    const step = { a: 'minigame', kind: r.kind, input: r.input ?? null };
    if (a.outcome === 'cancel') step.outcome = 'cancel';
    this.emit(step);
    return { ok: true, ...this.settle({}) };
  }

  /** Answer the open talent question: TRUE (0) / LIE (1) through the clock's SelectTrueLieBut, or 2 = the countdown
   *  X leg (no press: the model answers 2 by itself after 9 ring cycles and QuitSelectState fires the X script). */
  actTalent(a) {
    const l = this.loop;
    if (a.answer === 2) {
      // the fire is the cross `verdict:talent:*` the band lane chases (the clock's answered count is NOT on the
      // player-visible view — talentView exposes only phase/pair/stages — and the cross log is append-only, so the
      // fire tick is never missed even if the same tick already runs the next question's intro)
      const n0 = l.crossState().path.length;
      for (let i = 0; i < 2000; i += 1) {
        const r = this.tickChecked();
        if (r.end === 'dead') return { ok: false, ...r };
        if (l.crossState().path.length !== n0) break; // exactly one question resolved (QuitSelectState fired it)
      }
      const path = l.crossState().path;
      const tail = path.at(-1);
      if (path.length === n0) return { ok: false, end: 'dead', why: 'talent:timeout-inert' };
      if (!tail || !tail.startsWith('verdict:talent:')) return { ok: false, end: 'dead', why: `talent:timeout-cross:${tail}` };
      this.emit({ a: 'talent', answer: 2 });
      return { ok: true, ...this.settle({}) };
    }
    const r = l.talentPress(a.answer);
    if (r.status !== 'pressed') return { ok: false, end: 'dead', why: `talent:${r.status}` };
    this.emit({ a: 'talent', answer: a.answer });
    return { ok: true, ...this.settle({}) };
  }

  /** Swipe the armed talk-stop window (the STOP act fires the op147 stop script); the vector clears the device's
   *  > 99 px rule on one axis. */
  actTalentSwipe() {
    const r = this.loop.talentSwipe(0, TALENT_SWIPE_PX);
    if (r.status !== 'stopped') return { ok: false, end: 'dead', why: `talent:swipe:${r.status}` };
    this.emit({ a: 'talent-swipe', dx: 0, dy: TALENT_SWIPE_PX });
    return { ok: true, ...this.settle({}) };
  }

  /** Let the armed talk-stop window pass WITHOUT swiping (the line plays to its end and fires nothing). */
  actTalentSkip() {
    const l = this.loop;
    for (let i = 0; i < TICK_BUDGET; i += 1) {
      const r = this.tickChecked();
      if (r.end === 'dead') return { ok: false, ...r };
      const st = l.talentView()?.talk?.stop;
      if (!st || !st.armed) break; // the window passed (or the line ended) unswiped
    }
    this.emit({ a: 'talent-skip' });
    return { ok: true, ...this.settle({}) };
  }

  /** Replay a macro-action path from the current state. Stops at the first failure. */
  applyPath(path) {
    let last = { ok: true, end: 'quiet' };
    for (const a of path) {
      last = this.act(a);
      if (!last.ok) return { ...last, at: a };
    }
    return last;
  }

  // ---- checkpoints (the carried-store resume the device itself offers) ---
  /**
   * The persistent state of a QUIESCENT scene: the full flag store, the hands
   * (Item::SaveInven's 27-byte shape), the shown field + camera and the armed
   * script offset. It is what a player's save/continue would carry — VM-local
   * variables are NOT part of it (no facade verb reads or writes them), so a
   * chained solve that relies on a cross-map counter is named a limit (SV1).
   */
  checkpoint() {
    const fs = this.loop.fieldState();
    const view = this.loop.fieldView();
    const it = this.loop.itemState();
    const inv = new Uint8Array(27);
    const dv = new DataView(inv.buffer);
    for (let s = 0; s < 9; s += 1) {
      dv.setInt16(s * 3, s < it.slots.length ? it.slots[s] : -1, true);
      inv[s * 3 + 2] = s < it.first.length && it.first[s] === 1 ? 1 : 0;
    }
    const gs = {};
    for (const [k, v] of Object.entries(this.gs)) {
      if (typeof v === 'function') continue;
      gs[k] = cloneData(v);
    }
    const d = this.loop.defOffsetState();
    const c = this.cursor();
    let vars = null;
    if (typeof this.loop.readVar === 'function') {
      vars = [];
      for (let i = 0; i < 32; i += 1) vars.push(this.loop.readVar('global', i));
    }
    return {
      vars,
      rowsFired: [...this.rowsFired],
      episodesFired: [...this.episodesFired],
      gs,
      inv: it.slots.length ? inv : null,
      fieldNo: fs.fieldNo,
      cam: view ? { x: view.cam.x, y: view.cam.y } : { x: 0, y: 0 },
      defOffset: d.defOffset,
      defLocked: !!d.defLocked,
      armedItem: c.armed ? c.armedItem : -1,
      // SV3: a PASS-armed cursor carries its pass char ([Item+0x28]) and slot, so the restore re-arms it the same way
      armedSlot: c.armed ? c.armedSlot : -1,
      armedChar: c.armed && c.a28 !== 0xff ? c.a28 : null,
      inven: this.inven, // an inventory op251 left open (MF1): the restore keeps it (an OK-type one has no GoGame)
      block: this.loop.block,
    };
  }

  /** Can `checkpoint()` carry this state? Not while the HUD Back word [Event+0x10] is armed (SV3): op127 writes it
   *  into the Event singleton (vm.js `ev.stores.obj10`), not the flag store, and no facade verb restores it — such a
   *  state forks / chains by exact replay instead. Nor (SV4) while a Talent form is alive: the form clock (stages,
   *  answered, state, select, talk) lives in the loop closure and no facade verb restores it either. A checkpoint
   *  taken with no live form restores exactly: the next op142 re-starts the clock canonically (StartTalent sets five
   *  stages @0x1adc4c every session; the mid-session resume byte is H-TL7's, and a checkpoint never spans a session). */
  checkpointable() {
    if ((this.loop.hudInputs().backFlag | 0) !== -1) return false;
    return !(this.loop.talentView()?.alive ?? false);
  }

  /** A FRESH gameSwitch holding a COPY of a checkpoint's flag store (nothing shared with `cpGs`). */
  static restoreStore(env, cpGs) {
    const gs = env.freshGameSwitch();
    for (const [k, v] of Object.entries(cpGs)) {
      if (typeof gs[k] === 'function') continue;
      const dst = gs[k];
      if (ArrayBuffer.isView(v) && ArrayBuffer.isView(dst) && dst.length === v.length && dst.constructor === v.constructor) dst.set(v);
      else gs[k] = cloneData(v);
    }
    return gs;
  }

  /** A fresh Sim carrying `cp` (quiescent: no decision pending, nothing running). */
  static fromCheckpoint(env, cp, opts = {}) {
    const gs = Sim.restoreStore(env, cp.gs);
    const sim = new Sim(env, { ...opts, gs, inv: cp.inv });
    if (cp.fieldNo !== null && cp.fieldNo !== undefined) {
      sim.setup([{ loadField: cp.fieldNo }]);
      sim.loop.loadDefOffset(cp.defOffset, cp.defLocked);
      if (cp.cam.x || cp.cam.y) sim.loop.fieldPan(cp.cam.x, cp.cam.y);
    }
    if (cp.vars && typeof sim.loop.writeVar === 'function') cp.vars.forEach((v, i) => sim.loop.writeVar('global', i, v));
    const passSlot = cp.armedChar !== null && cp.armedChar !== undefined ? sim.loop.itemState().pass.chars.findIndex((ch) => (ch & 0xff) === cp.armedChar) : -1;
    if (cp.armedItem >= 0 && passSlot >= 0 && cp.armedSlot >= 0) sim.loop.invenPass(cp.armedSlot, -1, passSlot); // re-arm only (no script)
    else if (cp.armedItem >= 0) sim.loop.useSpecificItem(cp.armedItem);
    for (const r of cp.rowsFired ?? []) sim.rowsFired.add(r);
    for (const e of cp.episodesFired ?? []) sim.episodesFired.add(e);
    sim.inven = cp.inven ?? null;
    sim.home = sim.fieldNo();
    sim.end = { end: 'quiet' };
    return sim;
  }

  /** Forget the recorded steps (the next plan starts HERE: a chained solve's base). */
  rebase() {
    this.steps = [];
    this.awaiting = [];
  }

  /** Materialised plan steps: the recorded steps, with pans kept (the cam is part of the expect). */
  planSteps() {
    return this.steps.map((s) => ({ ...s, expect: s.expect ? { ...s.expect } : undefined }));
  }
}
