/** RoP2 player-facing MINIGAME surface drivers (SCENARIOS owner, RoP2 P2 job).
 *
 *  The mounted minigame surface (contract create ctx -> src/render/rop2/
 *  minigame.js painter -> routed real input -> resolveMinigame) is the ONLY
 *  thing under test. The launch seam is the INSPECT-only route console the
 *  host already exposes (`#rop2-loader-enter` scene facade + `#rop2-dispatch-run`
 *  native checkAndDoEvent facade): it drives the pack VM to a REAL op20 handoff,
 *  then the rAF pump mounts the contract surface. With the route pick queue
 *  EMPTY the pump parks the session on `wait === 'minigame'` instead of
 *  auto-resolving it, so the surface owns input exactly like play.
 *
 *  Launch sites are DERIVED, never guessed: a Node scan of the staged
 *  `public/assets2/maps.json` decodes every function chunk and records each
 *  opcode-20 site as {scene, chunk, slot, backImgIdx}. `assertRoP2LaunchSite`
 *  re-checks the cited site at runtime, so a movement of the corpus data fails
 *  the case instead of silently launching a different slot.
 *
 *  Play drivers use REAL input ONLY: held key presses (`pressRoP2PhoneKey`,
 *  keydown … keyup across a native frame) through the host's
 *  native keypad alias table (Enter -> KEY.OK, arrows -> KEY.UP/DOWN/LEFT/
 *  RIGHT, '0'..'9' -> their char codes) or `tapCanvasLogical` on the mounted
 *  zones. Every verdict is the module's own; resolveMinigame (SUC/FAIL switch
 *  write + origin re-entry) is triggered by the module reaching done, never by
 *  the driver. No VM mutation, no auto-win.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readRoP2Mini, rop2Game2State } from './rop2-host-play.mjs';
import { rop2PlayOpeningToMap0 } from './rop2-opening-play.mjs';
import { poll } from './helpers.mjs';
import { loadRoP2Scenario, decodeRoP2Function } from '../../src/packs/rop2/domain/scenario.js';
import { parseRoP2ConditionChunk } from '../../src/packs/rop2/domain/cond.js';
import { ROP2_GEOMETRY } from '../../src/packs/rop2/domain/opcode.js';
import { SUC_SWITCH, FAIL_SWITCH } from '../../src/packs/rop2/domain/minigames/contract.js';
import { PUZZLE_START } from '../../src/packs/rop2/application/minigames/index.js';

const root = new URL('../..', import.meta.url);
/** A phone key is HELD across at least one native frame: MiniGame_KeyReleased
 *  @0x64104 empties `_iKeyCode` at the key-up, so a key released before the
 *  next 50 ms frame's KeyProc is lost (the hold of a real keypress). */
export const ROP2_KEY_HOLD_MS = 120;
export function pressRoP2PhoneKey(page, key) {
  return page.keyboard.press(key, { delay: ROP2_KEY_HOLD_MS });
}
const MAPS_PATH = fileURLToPath(new URL('public/assets2/maps.json', root));
let siteCache = null;

function hexToBytes(hex) {
  return Uint8Array.from(String(hex).match(/../g) ?? [], (h) => Number.parseInt(h, 16));
}

/** Decode every function chunk and every condition chunk once: each op20
 *  function site is joined to the condition chunks (native EVENT ids) that
 *  reference it, so the launcher can name a real `checkAndDoEvent` event. */
function op20Sites() {
  if (siteCache) return siteCache;
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_PATH, 'utf8')));
  const sites = [];
  let chunks = 0;
  let decodeFailures = 0;
  for (const scene of scenario.byScene.values()) {
    const funcCount = scene.functions?.chunks?.length ?? 0;
    const opFuncs = [];
    for (const chunk of scene.functions?.chunks ?? []) {
      chunks += 1;
      let ins;
      try { ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id }); }
      catch { decodeFailures += 1; continue; }
      for (const i of ins) {
        if (i.opcode === 20) opFuncs.push({ func: chunk.id, slot: i.operands[0], backImgIdx: i.operands[1] });
      }
    }
    // condition chunks -> referenced function ids (flatten every branch arm).
    const refs = [];
    for (const cond of scene.conditions?.chunks ?? []) {
      let nodes;
      try { nodes = parseRoP2ConditionChunk(hexToBytes(cond.hex), funcCount, { mapId: scene.sceneId, chunkId: cond.id }, ROP2_GEOMETRY); }
      catch { continue; }
      const ids = [];
      const walk = (list) => { for (const n of list) { if (n.kind === 'branch') n.branches.forEach(walk); else if (n.kind === 'func') ids.push(n.id); } };
      walk(nodes);
      for (const id of ids) refs.push({ event: cond.id, func: id });
    }
    for (const site of opFuncs) {
      const event = refs.find((r) => r.func === site.func)?.event ?? null;
      sites.push({ scene: scene.sceneId, func: site.func, event, slot: site.slot, backImgIdx: site.backImgIdx });
    }
  }
  siteCache = sites;
  scanStats = { chunks, decodeFailures, sites: sites.length };
  return sites;
}

let scanStats = null;

/** Corpus walk stats: how many function chunks were decoded and how many
 *  op20 sites exist (records the "all N chunks, 0 failures" claim). */
export function roP2CorpusStats() {
  op20Sites();
  return { ...scanStats };
}

/** Every staged op20 launch site for `slot` (real corpus data). */
export function roP2LaunchSites(slot) {
  return op20Sites().filter((s) => s.slot === slot);
}

/** EVERY staged op20 site in the corpus (decoded once from maps.json). */
export function roP2AllLaunchSites() {
  return op20Sites();
}

/** Binary forensic: every ARM/Thumb BL that targets `MiniGame_LoadMiniGame`
 *  @0x67ce0 in the shipped RoP2 ELF. op20 is the ONLY caller (the launcher can
 *  never be reached with a slot id the scripts do not carry). Returns
 *  `{ present:false }` when the analysis binary is absent. */
export function roP2MinigameLauncherSites() {
  const binPath = fileURLToPath(new URL('../../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
  if (!fs.existsSync(binPath)) return { present: false, target: 0x67ce0, arm: [], thumb: [] };
  const buf = fs.readFileSync(binPath);
  const e_phoff = buf.readUInt32LE(0x1c);
  const e_phentsize = buf.readUInt16LE(0x2a);
  const e_phnum = buf.readUInt16LE(0x2c);
  const segs = [];
  for (let i = 0; i < e_phnum; i += 1) {
    const off = e_phoff + i * e_phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    segs.push({ p_offset: buf.readUInt32LE(off + 4), p_vaddr: buf.readUInt32LE(off + 8), p_filesz: buf.readUInt32LE(off + 16) });
  }
  const TARGET = 0x67ce0;
  const arm = [];
  const thumb = [];
  for (const s of segs) {
    for (let off = s.p_offset; off + 4 <= s.p_offset + s.p_filesz; off += 2) {
      const va = s.p_vaddr + (off - s.p_offset);
      if ((off - s.p_offset) % 4 === 0) {
        const word = buf.readUInt32LE(off);
        if ((word >>> 28) === 0xE && ((word >>> 24) & 0xf) === 0xB) {
          let imm = word & 0xffffff; if (imm & 0x800000) imm -= 0x1000000;
          if (va + 8 + (imm << 2) === TARGET) arm.push(va);
        }
      }
      const hw1 = buf.readUInt16LE(off);
      if ((hw1 & 0xf800) === 0xf000 && off + 4 <= buf.length) {
        const hw2 = buf.readUInt16LE(off + 2);
        if ((hw2 & 0xd000) === 0xd000) {
          const sBit = (hw1 >> 10) & 1;
          const j1 = (hw2 >> 13) & 1;
          const j2 = (hw2 >> 11) & 1;
          const i1 = (~(j1 ^ sBit)) & 1;
          const i2 = (~(j2 ^ sBit)) & 1;
          let imm = (sBit << 24) | (i1 << 23) | (i2 << 22) | ((hw1 & 0x3ff) << 12) | ((hw2 & 0x7ff) << 1);
          if (imm & 0x8000000) imm -= 0x10000000;
          if (va + 4 + imm === TARGET) thumb.push(va);
        }
      }
    }
  }
  return { present: true, target: TARGET, arm, thumb };
}

/** Assert the cited {scene,event,slot} resolves to a REAL op20 site: the event
 *  chunk must reference a function whose op20 operand is `slot`. */
export function assertRoP2LaunchSite({ scene, chunk, slot }) {
  const site = op20Sites().find((s) => s.scene === scene && s.event === chunk && s.slot === slot);
  assert.ok(site, `rops2 launch site scene ${scene} event ${chunk} -> slot ${slot} is not a derived op20 dispatch of the staged pack`);
  return site;
}

/** The native SUC/FAIL switch pair for a slot (contract tables). */
export function roP2VerdictSwitch(slot) {
  return { suc: SUC_SWITCH[slot], fail: FAIL_SWITCH[slot] };
}

/** Boot ?game=2&inspect=1 through the harness 새 게임 control to first-room
 *  idle. The opening PLAYS through the pump (1bfaa24), so it is PLAYED by
 *  input here: rop2PlayOpeningToMap0 answers the 49 textboxes, the untimed
 *  op65 select (row 0) and the three popups. This lane is desktop-context —
 *  the mapper is the mouse canvas click, never a touchscreen tap. */
async function clickRoP2CanvasLogical(ctx, lx, ly, label) {
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable`);
  await ctx.page.mouse.click(box.x + (lx * box.width) / 240, box.y + (ly * box.height) / 400);
  ctx.record({ click: label, logical: { x: lx, y: ly } });
}

export async function bootRoP2InspectIdle(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'rop2SurfaceBoot', url: `${base}/?game=2&inspect=1` });
  await poll(page, async () => {
    const st = await rop2Game2State(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
    return st.game === '2' && st.state === 'title' && st.startBtn
      ? { ok: true, value: st }
      : { ok: false, detail: `title: ${JSON.stringify({ game: st.game, state: st.state, start: st.startBtn })}` };
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
  await page.click('#rop2-start');
  await rop2PlayOpeningToMap0(ctx, { tap: (x, y, l) => clickRoP2CanvasLogical(ctx, x, y, l) });
  return { page, base };
}

/** Drive the route console to a real op20 handoff for `slot` and wait for the
 *  mounted contract surface. `scene`/`chunk` are the derived launch site passed
 *  through the native facades (loader scene entry -> checkAndDoEvent chunk). */
export async function mountRoP2Minigame(ctx, { scene, chunk, trigger = 0, slot, family, extraDispatches = [] }) {
  const { page } = ctx;
  assertRoP2LaunchSite({ scene, chunk, slot });
  for (const step of extraDispatches) {
    await page.fill('#rop2-loader-scene', String(step.scene ?? scene));
    await page.click('#rop2-loader-enter');
    await page.waitForTimeout(300);
    await page.fill('#rop2-dispatch-trigger', String(step.trigger ?? trigger));
    await page.fill('#rop2-dispatch-event', String(step.chunk));
    await page.click('#rop2-dispatch-run');
    await page.waitForTimeout(400);
  }
  await page.fill('#rop2-loader-scene', String(scene));
  await page.click('#rop2-loader-enter');
  await page.waitForTimeout(300);
  await page.fill('#rop2-dispatch-trigger', String(trigger));
  await page.fill('#rop2-dispatch-event', String(chunk));
  await page.click('#rop2-dispatch-run');
  const mounted = await poll(page, async () => {
    const s = await readRoP2Mini(page);
    assert.ok(!s.err, `minigame mount error: ${s.err}`);
    return s.slot === String(slot) && s.mountState === 'wait:minigame'
      ? { ok: true, value: s }
      : { ok: false, detail: JSON.stringify({ slot: s.slot, family: s.family, mount: s.mountState, err: s.err }) };
  }, { timeoutMs: 20000, intervalMs: 100, describe: `slot ${slot} contract surface mounted` });
  assert.equal(mounted.family, family, `slot ${slot} family`);
  assert.equal(mounted.state.popup, 'intro', 'the module starts on the native intro card (SetPop(0))');
  return mounted;
}

/** Dismiss the shared popup gate (intro / result cards accept ONLY OK/CLR). */
export async function dismissRoP2Card(ctx) {
  await pressRoP2PhoneKey(ctx.page, 'Enter');
}

/** Play Digi (slot 2 static / 3 generated) to a real verdict: dismiss intro,
 *  type the three answer digits as REAL keypad keys, submit with OK, dismiss
 *  the result card. The digits are the caller's (for slot 2, the .data static
 *  from minigames/contract.js ANSWER_FIELDS.digi.staticValue — never invented). */
export async function playRoP2Digi(ctx, digits) {
  const { page } = ctx;
  await dismissRoP2Card(ctx);
  await poll(page, async () => {
    const s = await readRoP2Mini(page);
    return s.state?.popup === 'play' ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 6000, intervalMs: 60, describe: 'digi intro dismissed (play)' });
  for (const d of digits) {
    await pressRoP2PhoneKey(page, String(d));
    await page.waitForTimeout(120);
  }
  await pressRoP2PhoneKey(page, 'Enter');
  await poll(page, async () => {
    const s = await readRoP2Mini(page);
    return (s.state?.popup === 'success' || s.state?.popup === 'failure')
      ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: 'digi verdict card' });
  await dismissRoP2Card(ctx);
}

/** Play Balance (slots 6/9) to a real success by steering the sweep with the
 *  host-published cursor `pos` (the mirror republishes the module's own
 *  integer pos each frame): LEFT while it drifts positive, RIGHT while it
 *  drifts negative keeps the cursor in the hold zone until the module's own
 *  timer expires. Real arrow keys only; the verdict is the module's. */
export async function playRoP2Balance(ctx, { slot, label = 'balance' } = {}) {
  const { page } = ctx;
  await dismissRoP2Card(ctx); // intro card resumes the countdown (SetPop(-1) + TimerPause(0))
  await poll(page, async () => {
    const s = await readRoP2Mini(page);
    return s.state?.popup === 'play' ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: intro dismissed (play)` });
  for (let i = 0; i < 900; i += 1) {
    const s = await readRoP2Mini(page);
    assert.ok(!s.err, `minigame error: ${s.err}`);
    if (s.outcome === 'success' || s.outcome === 'failure') return s;
    if (s.state?.popup === 'success' || s.state?.popup === 'failure') {
      await dismissRoP2Card(ctx); // result gate -> done -> resolveMinigame
      await page.waitForTimeout(90);
      continue;
    }
    const pos = s.state?.pos;
    if (typeof pos === 'number') {
      if (pos > 0) await pressRoP2PhoneKey(page, 'ArrowLeft');
      else if (pos < 0) await pressRoP2PhoneKey(page, 'ArrowRight');
    }
    await page.waitForTimeout(50);
  }
  throw new Error(`${label}: slot ${slot} never reached a verdict`);
}

/** Wait for resolveRoP2Minigame's async exit leg (ExitMiniGame → origin
 *  re-entry runToIdle → renderRoom await) to PUBLISH the verdict, then assert
 *  the published outcome + the REAL SUC switch it set. The result-card dismiss
 *  only raises the module's done flag; the outcome lands one repaint chain
 *  later, so a one-shot read races it (the '' !== 'success' red). */
export async function waitForRoP2Verdict(ctx, label) {
  const s = await poll(ctx.page, async () => {
    const q = await readRoP2Mini(ctx.page);
    assert.ok(!q.err, `${label}: minigame error: ${q.err}`);
    return q.outcome === 'success' || q.outcome === 'failure'
      ? { ok: true, value: q } : { ok: false, detail: `outcome ${JSON.stringify(q.outcome)} done ${q.done}` };
  }, { timeoutMs: 15_000, intervalMs: 60, describe: `${label}: verdict published` });
  assert.equal(s.done, '1', `${label}: done`);
  return s;
}

export async function assertRoP2MiniSuccess(ctx, { slot, label = 'minigame' } = {}) {
  const s = await waitForRoP2Verdict(ctx, label);
  assert.equal(s.outcome, 'success', `${label}: outcome`);
  const { suc } = roP2VerdictSwitch(slot);
  assert.equal(s.switchSet, '1', `${label}: the SUC switch lane wrote the bit`);
  assert.equal(s.switchId, String(suc), `${label}: slot ${slot} success = event switch ${suc}`);
  return s;
}

/** Assert a played-out FAILURE verdict left the slot's SUC switch CLEAR. Slots
 *  1/3 have FAIL[slot]=0xFF (no bit latches), so a wrong answer must publish
 *  outcome 'failure' with switchSet '0' — the failure path of the SUC lane. */
export async function assertRoP2MiniFailureClearsSuc(ctx, { slot, label = 'minigame' } = {}) {
  const s = await waitForRoP2Verdict(ctx, label);
  assert.equal(s.outcome, 'failure', `${label}: outcome`);
  assert.equal(s.switchSet, '0', `${label}: FAIL[${slot}]=0xFF latches no bit — the SUC switch stays clear`);
  return s;
}

/* ---- native route-console driving (reach a launch site from a real run) ----
 *
 *  The inspect route console's loader/dispatch/mix/use controls ARE the pack's
 *  own facades (`routeEnter` = loadMap, `routeDispatch` = checkAndDoEvent,
 *  `routeMix` = combineSlots, `routeUse` = selectUseSlot). A case can therefore
 *  assemble a genuine in-engine run state — set the event bits and inventory a
 *  story route would set — and then reach an op20 handoff that a fresh run
 *  cannot. Every step publishes its own bank; nothing here writes a switch. */

/** Read the route console's published step cursor/verdict. */
async function routeInfo(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    return { seq: d.rop2RouteSeq ?? '', error: d.rop2RouteError ?? '', wait: d.rop2RouteWait ?? '', bank: d.rop2BankJson ?? '' };
  });
}

/** Poll one route-console step to completion; throw on the console's own error. */
async function waitRoP2RouteStep(ctx, beforeSeq, label) {
  const { page } = ctx;
  const info = await poll(page, async () => {
    const st = await routeInfo(page);
    return st.seq !== String(beforeSeq) ? { ok: true, value: st } : { ok: false, detail: `routeSeq ${st.seq}` };
  }, { timeoutMs: 40000, intervalMs: 50, describe: `${label}: route step settles` });
  assert.ok(!info.error, `${label}: route step error: ${info.error}`);
  let bank = null;
  try { bank = JSON.parse(info.bank); } catch { bank = null; }
  return { ...info, bank };
}

/** Loader-frame scene entry (native loadMap facade). */
export async function enterRoP2Scene(ctx, scene, label) {
  const { page } = ctx;
  const before = (await routeInfo(page)).seq;
  await page.fill('#rop2-loader-scene', String(scene));
  await page.click('#rop2-loader-enter');
  return waitRoP2RouteStep(ctx, before, label);
}

/** native checkAndDoEvent step (dispatch condition chunk `event`). */
export async function dispatchRoP2Event(ctx, { trigger = 0, event }, label) {
  const { page } = ctx;
  const before = (await routeInfo(page)).seq;
  await page.fill('#rop2-dispatch-trigger', String(trigger));
  await page.fill('#rop2-dispatch-event', String(event));
  await page.click('#rop2-dispatch-run');
  return waitRoP2RouteStep(ctx, before, label);
}

/** native combineSlots via the two held inventory slots. */
export async function combineRoP2Route(ctx, slotA, slotB, label) {
  const { page } = ctx;
  const before = (await routeInfo(page)).seq;
  await page.fill('#rop2-mix-a', String(slotA));
  await page.fill('#rop2-mix-b', String(slotB));
  await page.click('#rop2-mix-go');
  return waitRoP2RouteStep(ctx, before, label);
}

/** native selectUseSlot (arms the item cursor on `slot`). */
export async function useRoP2Route(ctx, slot, label) {
  const { page } = ctx;
  const before = (await routeInfo(page)).seq;
  await page.fill('#rop2-use-slot', String(slot));
  await page.click('#rop2-use-go');
  return waitRoP2RouteStep(ctx, before, label);
}

/** native CharSelMenu OK (acting AS `charId`, re-homing _useData+3). */
export async function charMenuRoP2Route(ctx, charId, label) {
  const { page } = ctx;
  const before = (await routeInfo(page)).seq;
  await page.fill('#rop2-char-id', String(charId));
  await page.click('#rop2-char-go');
  return waitRoP2RouteStep(ctx, before, label);
}

/** QA checkpoint IMPORT (the game's own save-loader seam, `#rop2-qs-load`).
 *  The envelope is the pack's exportCheckpoint payload a real route prefix
 *  produced; this is a resume-a-save, never a VM write. */
export async function loadRoP2Checkpoint(ctx, envelope, label) {
  const { page } = ctx;
  const before = (await routeInfo(page)).seq;
  await page.fill('#rop2-qs-json', JSON.stringify(envelope));
  await page.click('#rop2-qs-load');
  return waitRoP2RouteStep(ctx, before, label);
}

/** Preload numeric select picks for the NEXT route step (the pump consumes
 *  them when a select appears — a real choice, never a fabricated answer). */
export async function setRoP2RoutePicks(ctx, picks) {
  const { page } = ctx;
  await page.fill('#rop2-route-picks', picks.join(','));
  await page.click('#rop2-picks-set');
  const n = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2RoutePicks ?? '');
  assert.equal(String(n), String(picks.length), `route picks armed (${n})`);
}

/** Decode one native event-switch bit from a published route bank. */
export function roP2EventBit(bank, id) {
  return ((bank?.events?.[id >> 3] ?? 0) >> (id & 7)) & 1;
}

/** Read the game's OWN QA checkpoint envelope (exportCheckpoint). The RoP2
 *  checkpoint embeds the full run state — including the persisted answer store
 *  (`rop2.state.analogKey0/digitKey0`) generated at event bit 50. READ-ONLY
 *  observation; requires room idle (the export gate). */
export async function readRoP2Checkpoint(ctx, label) {
  const { page } = ctx;
  await poll(page, async () => {
    const st = await rop2Game2State(page);
    return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
  }, { timeoutMs: 12000, intervalMs: 80, describe: `${label}: room idle before QA save` });
  await page.click('#rop2-qs-save');
  return poll(page, async () => {
    const raw = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2QsEnvelope ?? '');
    let env = null;
    try { env = JSON.parse(raw); } catch { env = null; }
    return env?.checkpoint?.rop2?.state
      ? { ok: true, value: env.checkpoint }
      : { ok: false, detail: raw.slice(0, 160) };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: QA checkpoint envelope` });
}

/** The persisted answer store from a QA checkpoint (`digitKey0`/`analogKey0`). */
export async function readRoP2AnswerStore(ctx, label) {
  const cp = await readRoP2Checkpoint(ctx, label);
  const s = cp.rop2.state;
  return { digitKey0: [...s.digitKey0], analogKey0: [...s.analogKey0], mapId: cp.mapId, events: [...(s.eventBytes ?? [])] };
}

/** Assert a SUCCESS verdict whose SUC bit the origin-room entry CONSUMES (the
 *  slot-3 case: scene 49 C0 alt0 is gated on bit 54 and its function clears 54
 *  while setting 222). The transient SUC write is proven by the consumption
 *  arm: 222 becomes 1 ONLY when bit 54 was 1 at origin re-entry, so a success
 *  that never wrote 54 leaves 222 clear. This is the strongest observable the
 *  host exposes (it reads the SUC bit after the re-entry). */
export async function assertRoP2MiniSuccessConsumed(ctx, { slot, consumedBit, label = 'minigame' } = {}) {
  const s = await waitForRoP2Verdict(ctx, label);
  assert.equal(s.outcome, 'success', `${label}: outcome`);
  await settleRoP2AfterVerdict(ctx, `${label}:settle`);
  const { suc } = roP2VerdictSwitch(slot);
  const store = await readRoP2AnswerStore(ctx, `${label}:post`);
  const bit = (id) => ((store.events[id >> 3] ?? 0) >> (id & 7)) & 1;
  assert.equal(bit(suc), 0, `${label}: SUC[${slot}]=${suc} was written then consumed by the origin-room entry (native C0) — post-reentry it is clear`);
  assert.equal(bit(consumedBit), 1, `${label}: origin-room entry took its bit-${suc} arm (bit ${consumedBit} set) — proof SUC ${suc} was written`);
  return { s, consumedBit, suc };
}

/** Dispatch a route event and wait for the MOUNTED minigame surface (the pump
 *  parks on wait='minigame'); used at the END of an assembled run state. */
export async function dispatchRoP2EventToMinigame(ctx, { trigger = 0, event, slot, family }, label) {
  const { page } = ctx;
  await page.fill('#rop2-dispatch-trigger', String(trigger));
  await page.fill('#rop2-dispatch-event', String(event));
  await page.click('#rop2-dispatch-run');
  const mounted = await poll(page, async () => {
    const s = await readRoP2Mini(page);
    assert.ok(!s.err, `${label}: minigame mount error: ${s.err}`);
    return s.slot === String(slot) && s.mountState === 'wait:minigame'
      ? { ok: true, value: s }
      : { ok: false, detail: JSON.stringify({ slot: s.slot, family: s.family, mount: s.mountState, err: s.err }) };
  }, { timeoutMs: 20000, intervalMs: 100, describe: `${label}: slot ${slot} contract surface mounted` });
  assert.equal(mounted.family, family, `${label}: slot ${slot} family`);
  assert.equal(mounted.state.popup, 'intro', `${label}: the module starts on the native intro card`);
  return mounted;
}

/** Poll the mounted session back to room idle. */
export async function waitRoP2Idle(ctx, label, timeoutMs = 25000) {
  return poll(ctx.page, async () => {
    const st = await rop2Game2State(ctx.page);
    return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
  }, { timeoutMs, intervalMs: 100, describe: `${label}: room idle` });
}

/** Settle the room AFTER a minigame verdict by real keypad input only. The
 *  verdict hands control back to the launching chunk's continuation
 *  (MiniGame close -> the SUC/FAIL arm's VM tail: delays, dialogue pages, an
 *  op46 map ride), so the room is not idle when the card closes; a QA
 *  checkpoint import refuses a busy room (`importCheckpoint: room busy`).
 *  Pump-owned waits (delay/fade/…) are waited out; dialogue/popup pages
 *  take one held OK each (the phone keypad's OK, never a skip). */
export async function settleRoP2AfterVerdict(ctx, label, { timeoutMs = 150000 } = {}) {
  const { page } = ctx;
  const trace = [];
  const t0 = Date.now();
  let idleReads = 0;
  while (Date.now() - t0 < timeoutMs) {
    const st = await rop2Game2State(page);
    const state = String(st.state ?? '');
    if (state === 'idle') {
      idleReads += 1;
      // the dataset mirror publishes a freshly parked wait on the next pump
      // slice: two idle reads apart before settling.
      if (idleReads >= 2) return { trace, state };
      await page.waitForTimeout(180);
      continue;
    }
    idleReads = 0;
    if (trace[trace.length - 1] !== state) trace.push(state);
    if (state === 'wait:dialogue' || state === 'wait:popup') {
      await pressRoP2PhoneKey(page, 'Enter');
      await page.waitForTimeout(100);
      continue;
    }
    if (state === 'wait:select' || state === 'wait:minigame' || state === 'gameover' || state === 'title') {
      throw new Error(`${label}: post-verdict continuation parked on ${state} (trace ${trace.join(' > ')})`);
    }
    await page.waitForTimeout(150);
  }
  throw new Error(`${label}: room did not settle after the verdict within ${timeoutMs}ms (trace ${trace.join(' > ')})`);
}

/** Play Digi (slots 2/3) to a real verdict with an explicit digit triple.
 *  `dismiss:false` is for a caller that already dismissed the intro card and
 *  read the module's published answer (the answer appears only in play). */
export async function playRoP2DigiDigits(ctx, digits, label, { dismiss = true } = {}) {
  if (dismiss) await dismissRoP2Card(ctx);
  await poll(ctx.page, async () => {
    const s = await readRoP2Mini(ctx.page);
    return s.state?.popup === 'play' ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: digi intro dismissed (play)` });
  for (const d of digits) {
    await pressRoP2PhoneKey(ctx.page, String(d));
    await ctx.page.waitForTimeout(120);
  }
  await pressRoP2PhoneKey(ctx.page, 'Enter');
  await poll(ctx.page, async () => {
    const s = await readRoP2Mini(ctx.page);
    return (s.state?.popup === 'success' || s.state?.popup === 'failure')
      ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: digi verdict card` });
  await dismissRoP2Card(ctx);
}

/** Play a Timing slot (4/8) DELIBERATELY WRONG: press a real keypad digit that
 *  is never the expected glyph, so the module's own HP/penalty verdict must
 *  reach `failure` (never a fabricated outcome). */
export async function playRoP2TimingWrong(ctx, { label = 'timing-wrong' } = {}) {
  const { page } = ctx;
  await page.evaluate(() => { try { document.activeElement?.blur?.(); } catch { /* focus */ } });
  for (let i = 0; i < 260; i += 1) {
    const s = await readRoP2Mini(page);
    assert.ok(!s.err, `${label}: minigame error: ${s.err}`);
    if (s.outcome === 'success' || s.outcome === 'failure') return s;
    const st = s.state;
    if (st && (st.popup === 'intro' || st.popup === 'success' || st.popup === 'failure')) {
      await pressRoP2PhoneKey(page, 'Enter');
    } else if (st && st.popup === 'play' && Array.isArray(st.command)
      && Number.isInteger(st.pos) && st.pos < st.command.length
      && Array.isArray(st.flags) && st.flags[st.pos] === 1) {
      const v = st.command[st.pos];
      await pressRoP2PhoneKey(page, String(v === 1 ? 2 : 1));
    }
    await page.waitForTimeout(90);
  }
  throw new Error(`${label}: timing never reached a verdict`);
}

/** Assert a FAILURE verdict wrote the slot's FAIL switch (when the table has
 *  one) and left the SUC switch clear. Polls because the host resolves async. */
export async function assertRoP2MiniFailureSwitch(ctx, { slot, label = 'minigame' } = {}) {
  const { suc, fail } = roP2VerdictSwitch(slot);
  assert.notEqual(fail, 0xFF, `${label}: slot ${slot} has no FAIL switch`);
  const s = await poll(ctx.page, async () => {
    const v = await readRoP2Mini(ctx.page);
    assert.ok(!v.err, `${label}: minigame error: ${v.err}`);
    return v.outcome === 'failure' && v.switchId === `fail:${fail}`
      ? { ok: true, value: v }
      : { ok: false, detail: JSON.stringify({ outcome: v.outcome, switchId: v.switchId }) };
  }, { timeoutMs: 12000, intervalMs: 80, describe: `${label}: FAIL switch ${fail} written` });
  assert.notEqual(s.switchId, String(suc), `${label}: SUC ${suc} stays clear on failure`);
  return s;
}

/** Play Ana (slots 0/1) to a real verdict with an explicit 4-digit answer:
 *  dismiss the intro, walk the four rows (DOWN), spin each wheel to the target
 *  digit with real RIGHT keys, submit on OK. `dismiss:false` is for a caller
 *  that already dismissed the intro and read the published answer. */
export async function playRoP2AnaDigits(ctx, digits, label, { dismiss = true } = {}) {
  assert.equal(digits.length, 4, `${label}: ana needs 4 digits`);
  if (dismiss) await dismissRoP2Card(ctx);
  await poll(ctx.page, async () => {
    const s = await readRoP2Mini(ctx.page);
    return s.state?.popup === 'play' ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: ana intro dismissed (play)` });
  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i < digits[row]; i += 1) {
      await pressRoP2PhoneKey(ctx.page, 'ArrowRight');
      await ctx.page.waitForTimeout(70);
    }
    if (row < 3) { await pressRoP2PhoneKey(ctx.page, 'ArrowDown'); await ctx.page.waitForTimeout(90); }
  }
  await pressRoP2PhoneKey(ctx.page, 'Enter');
  await poll(ctx.page, async () => {
    const s = await readRoP2Mini(ctx.page);
    return (s.state?.popup === 'success' || s.state?.popup === 'failure')
      ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: ana verdict card` });
  await dismissRoP2Card(ctx);
}

/** Assemble the scene-49 lock puzzle from a fresh run, entirely in-engine:
 *  entry event 0 (bit 215) -> event 9 (func19: bits 216/217 + the op65 select
 *  whose option 0 writes select switch 24, then op21[12] grants item 69) ->
 *  event 5 (item 68) -> event 7 twice (func13 sets bit 220; with item 70 armed
 *  func15 latches event bit 50 = generate the persisted answers, and bit 221).
 *  Returns the run bank before the launch dispatch. */
export async function assembleRoP2Scene49Answers(ctx, label) {
  await enterRoP2Scene(ctx, 49, `${label}:enter49`);
  await setRoP2RoutePicks(ctx, [0]);
  const nine = await dispatchRoP2Event(ctx, { event: 9 }, `${label}:ev9`);
  assert.equal(roP2EventBit(nine.bank, 217), 1, `${label}: event 9 set bit 217`);
  const five = await dispatchRoP2Event(ctx, { event: 5 }, `${label}:ev5`);
  assert.ok(five.bank.inventory.includes(68), `${label}: event 5 granted item 68 (${JSON.stringify(five.bank.inventory)})`);
  const sevenA = await dispatchRoP2Event(ctx, { event: 7 }, `${label}:ev7a`);
  assert.equal(roP2EventBit(sevenA.bank, 220), 1, `${label}: event 7 (bit 217) set bit 220`);
  const slot68 = sevenA.bank.inventory.indexOf(68);
  const slot69 = sevenA.bank.inventory.indexOf(69);
  assert.ok(slot68 >= 0 && slot69 >= 0, `${label}: items 68+69 held (${JSON.stringify(sevenA.bank.inventory)})`);
  const mixed = await combineRoP2Route(ctx, slot68, slot69, `${label}:combine`);
  assert.ok(mixed.bank.inventory.includes(70), `${label}: combine 68+69 produced item 70 (${JSON.stringify(mixed.bank.inventory)})`);
  const slot70 = mixed.bank.inventory.indexOf(70);
  const used = await useRoP2Route(ctx, slot70, `${label}:use70`);
  assert.equal(used.bank.cursorType, 1, `${label}: item 70 armed the cursor`);
  assert.equal(used.bank.useData[0], 70, `${label}: useData type is 70`);
  const sevenB = await dispatchRoP2Event(ctx, { event: 7 }, `${label}:ev7b`);
  assert.equal(roP2EventBit(sevenB.bank, 50), 1, `${label}: func15 latched answer-store bit 50`);
  assert.equal(roP2EventBit(sevenB.bank, 221), 1, `${label}: func15 latched slot-3 launch bit 221`);
  return sevenB;
}

/** Reach the slot-4 launch (SCR_M_41 func 12 via event 2 alt4 on bit 180) from
 *  the ending-4 fast route's own checkpoint prefix (map 24, inventory
 *  [16,26,36] — the surviving envelope that still carries items 16 and 36),
 *  then replay its in-engine map-41 steps through the native facades. The bit
 *  chain is 171 -> 178 -> {176 -> 177 -> 179} -> 180 (scene-41 C0/cond 2/9);
 *  the launches need item 16/36/50/51 armed and actor 7 exactly as the route
 *  does (51 is granted in-engine by scene-41 event 10; actor 7 comes from a
 *  scene-62 native-entry detour first — its cond-1 func 2 op22 writes).
 *  Returns the bank just before the launch dispatch. */
export async function assembleRoP2Scene41Slot4(ctx, envelope, label) {
  await loadRoP2Checkpoint(ctx, envelope, `${label}:load`);
  // Actor 7 is not on the checkpoint's roster ([1,2,3]) and no scene-41 step
  // can enable it — the roster lives in the op22 pass-char bank @0xa1460.
  // Detour through scene 62's NATIVE entry chain via the loader facade: with
  // bit 259 clear (the checkpoint's state) cond 0 takes func 0, a dialogue
  // ride to scene 63 and back that sets bit 259; the re-entry then runs the
  // unconditional cond-1 func 2, whose op22 writes roster 1,3,4,5,7,8
  // (actor 7 included) before its op46 ride leaves the session idle in scene
  // 64. Inventory (16/26/36) is untouched. The roster is ASSERTED, never
  // assumed — any regen drift fails here, loudly.
  await enterRoP2Scene(ctx, 62, `${label}:enter62`);
  const afterDetour = await readRoP2RouteBank(ctx.page);
  assert.ok(afterDetour.bank && Array.isArray(afterDetour.bank.roster) && afterDetour.bank.roster.includes(7),
    `${label}: scene-62 entry enabled actor 7 (roster ${JSON.stringify(afterDetour.bank && afterDetour.bank.roster)})`);
  await enterRoP2Scene(ctx, 41, `${label}:enter41`);
  const ten = await dispatchRoP2Event(ctx, { event: 10 }, `${label}:ev10`);
  const slotOf = (bank, type) => bank.inventory.indexOf(type);
  assert.ok(slotOf(ten.bank, 51) >= 0, `${label}: event 10 granted item 51 (${JSON.stringify(ten.bank.inventory)})`);
  await useRoP2Route(ctx, slotOf(ten.bank, 16), `${label}:use16`);
  const seven = await dispatchRoP2Event(ctx, { event: 7 }, `${label}:ev7`);
  await dispatchRoP2Event(ctx, { event: 9 }, `${label}:ev9`);
  await useRoP2Route(ctx, slotOf(seven.bank, 36), `${label}:use36`);
  await charMenuRoP2Route(ctx, 7, `${label}:char7`);
  const twoA = await dispatchRoP2Event(ctx, { event: 2 }, `${label}:ev2a`);
  assert.equal(roP2EventBit(twoA.bank, 176), 1, `${label}: bit 176 latched`);
  const twoB = await dispatchRoP2Event(ctx, { event: 2 }, `${label}:ev2b`);
  assert.equal(roP2EventBit(twoB.bank, 177), 1, `${label}: bit 177 latched`);
  const twoC = await dispatchRoP2Event(ctx, { event: 2 }, `${label}:ev2c`);
  assert.equal(roP2EventBit(twoC.bank, 179), 1, `${label}: bit 179 latched`);
  await useRoP2Route(ctx, slotOf(twoC.bank, 51), `${label}:use51`);
  const nine = await dispatchRoP2Event(ctx, { event: 9 }, `${label}:ev9b`);
  assert.equal(roP2EventBit(nine.bank, 180), 1, `${label}: func32 latched slot-4 launch bit 180`);
  return nine;
}

/** Reach the slot-5 launch (SCR_M_50 func 10 via event 3 alt7 on bits 236+237)
 *  entirely from the staged corpus, no checkpoint: scene 50 entry grants item
 *  44 (op32); event 6 grants item 73; event 11 latches 237; scene 51 event 7
 *  grants item 72; then the scene-51 op65-free bit chain 44(actor6) -> 234 ->
 *  72 -> 235 -> 73 -> 236; back in scene 50, event 3 alt7 -> op20 slot 5. */
export async function assembleRoP2Scene50Slot5(ctx, label) {
  // Scene 6 C0 enables characters 5/6/7 (op22 @0x3ec30) — the roster the
  // scene-51 bit-234 gate (cond 6 useCharEq 6) needs. A real map load.
  await enterRoP2Scene(ctx, 6, `${label}:enter6`);
  await enterRoP2Scene(ctx, 50, `${label}:enter50`);
  const six = await dispatchRoP2Event(ctx, { event: 6 }, `${label}:ev6`);
  const slotOf = (bank, type) => bank.inventory.indexOf(type);
  assert.ok(slotOf(six.bank, 73) >= 0, `${label}: event 6 granted item 73 (${JSON.stringify(six.bank.inventory)})`);
  const eleven = await dispatchRoP2Event(ctx, { event: 11 }, `${label}:ev11`);
  assert.equal(roP2EventBit(eleven.bank, 237), 1, `${label}: event 11 latched bit 237`);
  await enterRoP2Scene(ctx, 51, `${label}:enter51`);
  const seven = await dispatchRoP2Event(ctx, { event: 7 }, `${label}:ev7`);
  assert.ok(slotOf(seven.bank, 72) >= 0, `${label}: scene-51 event 7 granted item 72 (${JSON.stringify(seven.bank.inventory)})`);
  await useRoP2Route(ctx, slotOf(seven.bank, 44), `${label}:use44`);
  await charMenuRoP2Route(ctx, 6, `${label}:char6`);
  const eightA = await dispatchRoP2Event(ctx, { event: 8 }, `${label}:ev8a`);
  assert.equal(roP2EventBit(eightA.bank, 234), 1, `${label}: func25 latched bit 234`);
  await useRoP2Route(ctx, slotOf(eightA.bank, 72), `${label}:use72`);
  const eightB = await dispatchRoP2Event(ctx, { event: 8 }, `${label}:ev8b`);
  assert.equal(roP2EventBit(eightB.bank, 235), 1, `${label}: func27 latched bit 235`);
  await useRoP2Route(ctx, slotOf(eightB.bank, 73), `${label}:use73`);
  const eightC = await dispatchRoP2Event(ctx, { event: 8 }, `${label}:ev8c`);
  assert.equal(roP2EventBit(eightC.bank, 236), 1, `${label}: func29 latched slot-5 launch bit 236`);
  await enterRoP2Scene(ctx, 50, `${label}:back50`);
  const back = await readRoP2RouteBank(ctx.page);
  assert.equal(roP2EventBit(back.bank, 236), 1, `${label}: bit 236 survives`);
  assert.equal(roP2EventBit(back.bank, 237), 1, `${label}: bit 237 survives`);
  return back;
}

/** Reach the slot-7 launch (SCR_M_109 func 6 via event 3 alt3 on bit 368)
 *  entirely from the staged corpus, no checkpoint: scene 109 entry grants item
 *  126; scene 115 event 2 uses 126 -> grants item 128; back in scene 109,
 *  event 7 uses 128 -> func14 latches 368; event 3 alt3 -> op20 slot 7. */
export async function assembleRoP2Scene109Slot7(ctx, label) {
  await enterRoP2Scene(ctx, 109, `${label}:enter109`);
  // The bag is the guest's u8 byte (insertItemRoP2 stores `type & 0xff`):
  // item 128 reads 128. A legacy s8 bank (-128) folds with `& 0xff`.
  const slotOf = (bank, type) => bank.inventory.findIndex((v) => Number.isInteger(v) && v >= 0 ? v === type : (v & 0xff) === type);
  let bank = (await readRoP2RouteBank(ctx.page)).bank;
  assert.ok(slotOf(bank, 126) >= 0, `${label}: scene-109 entry granted item 126 (${JSON.stringify(bank.inventory)})`);
  await enterRoP2Scene(ctx, 115, `${label}:enter115`);
  await useRoP2Route(ctx, slotOf(bank, 126), `${label}:use126`);
  const two = await dispatchRoP2Event(ctx, { event: 2 }, `${label}:ev2`);
  bank = two.bank;
  assert.ok(slotOf(bank, 128) >= 0, `${label}: scene-115 event 2 granted item 128 (${JSON.stringify(bank.inventory)})`);
  await enterRoP2Scene(ctx, 109, `${label}:back109`);
  bank = (await readRoP2RouteBank(ctx.page)).bank;
  await useRoP2Route(ctx, slotOf(bank, 128), `${label}:use128`);
  const seven = await dispatchRoP2Event(ctx, { event: 7 }, `${label}:ev7`);
  assert.equal(roP2EventBit(seven.bank, 368), 1, `${label}: func14 latched slot-7 launch bit 368`);
  return seven;
}

/** Read the last published route bank (parsed). */
export async function readRoP2RouteBank(page) {
  const st = await routeInfo(page);
  let bank = null;
  try { bank = JSON.parse(st.bank); } catch { bank = null; }
  return { ...st, bank };
}

/** Mount a slot and assert the host published NO switch yet (the verdict lane
 *  must be untouched until the module reaches done). For an infallible slot
 *  (FAIL=0xFF) this is the "stays clear" side of the proof. */
export async function assertSlotSwitchClearBeforeVerdict(ctx, { slot, event, family, label }) {
  await dispatchRoP2EventToMinigame(ctx, { event, slot, family }, label);
  const pre = await readRoP2Mini(ctx.page);
  assert.equal(pre.switchSet, '', `${label}: host published no switch while the intro card is up`);
  assert.equal(pre.switchId, '', `${label}: switch id empty before the verdict`);
  return pre;
}

/** Play Clock (slot 5): dismiss the intro, then ANY key in play exits with a
 *  real success (KeyProc @0x68270, FAIL[5]=0xFF so it can never fail). */
export async function playRoP2Clock(ctx, label = 'clock') {
  await dismissRoP2Card(ctx);
  await poll(ctx.page, async () => {
    const s = await readRoP2Mini(ctx.page);
    return s.state?.popup === 'play' ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: clock intro dismissed (play)` });
  await pressRoP2PhoneKey(ctx.page, 'Enter');
  await poll(ctx.page, async () => {
    const s = await readRoP2Mini(ctx.page);
    return s.outcome === 'success' || s.outcome === 'failure'
      ? { ok: true, value: s } : { ok: false, detail: `outcome ${s.outcome}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: clock keyboard exit` });
}

/** Play Puzzle (slot 7) to a real success: the board starts at the frozen
 *  MINI_PUZZLE_ARRAY seed, so a deterministic selection sort generates REAL
 *  keypad input (arrows + OK pick-up / OK swap) that the module's own
 *  Puzzle_SucCheck accepts. No board read, no fabricated tiles. */
export async function playRoP2PuzzleSorted(ctx, label = 'puzzle') {
  const { page } = ctx;
  await dismissRoP2Card(ctx);
  await poll(page, async () => {
    const s = await readRoP2Mini(page);
    return s.state?.popup === 'play' ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: puzzle intro dismissed (play)` });
  const tiles = PUZZLE_START.slice();
  let cursor = 0;
  const press = async (k, ms = 55) => { await pressRoP2PhoneKey(page, k); await page.waitForTimeout(ms); };
  const moveTo = async (to) => {
    let r = (cursor / 4) | 0; let c = cursor % 4;
    const tr = (to / 4) | 0; const tc = to % 4;
    while (r < tr) { await press('ArrowDown'); r += 1; cursor += 4; }
    while (r > tr) { await press('ArrowUp'); r -= 1; cursor -= 4; }
    while (c < tc) { await press('ArrowRight'); c += 1; cursor += 1; }
    while (c > tc) { await press('ArrowLeft'); c -= 1; cursor -= 1; }
  };
  for (let i = 0; i < 16; i += 1) {
    const j = tiles.indexOf(i);
    if (j === i) continue;
    await moveTo(j);
    await press('Enter');       // OK: pick up the tile at j
    await moveTo(i);
    await press('Enter');       // OK: swap held(j) with cursor(i)
    const t = tiles[i]; tiles[i] = tiles[j]; tiles[j] = t;
    await page.waitForTimeout(140); // one renderer tick applies the deferred swap
  }
  await poll(page, async () => {
    const s = await readRoP2Mini(page);
    return (s.state?.popup === 'success' || s.state?.popup === 'failure')
      ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: puzzle verdict card` });
  await dismissRoP2Card(ctx);
}