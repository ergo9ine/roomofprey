/** P6-AS step 8 net proofs: the guest's GameUtilNetwork wired to the offline
 *  server module. StartNetwork builds URL = base + '/' + SET_05[task].path
 *  with the per-task send legs (TBH @0x195962); the response runs the
 *  OnHttpSuccess model (result_code dispatch, per-task legs, the common
 *  tail @0x19822a, the error bands); OnHttpFail @0x194799 covers transport
 *  failure. Tables: AV23-gate7-guest-net.md (wired from); the op->task map
 *  + T17/T34 legs were re-derived this step (cites in net.js). Every test
 *  drives REAL modules + REAL staged bytes (xlsx SET_05, the script corpus,
 *  the offline server); fake servers appear ONLY for the error bands the
 *  bridge never emits (-12/-602/-701/-702/-703/-506/-509/-405/-6/-1005/
 *  -1102/-1104/-1107/-1110/-1116/-1120/-1121/-1122/transport-fail).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot } from '../src/game/rop6/boot.js';
import { createRoP6GameSwitch } from '../src/game/rop6/save.js';
import { parseRoP6Script } from '../src/game/rop6/script.js';
import { createRoP6OfflineServer } from '../src/game/rop6/offline-server.js';
import { createRoP6Console } from '../src/game/rop6/console.js';
import {
  ROP6_NET_TABLE,
  ROP6_SCRIPT_NET_TASKS,
  roP6NetTableFromTables,
  roP6NetParams,
  roP6NetSnapshots,
  roP6GameScriptNetCB,
  createRoP6Net,
  createRoP6ConsoleHooks,
} from '../src/game/rop6/net.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

async function boot() {
  return createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
}

function countMarkers(raw) {
  const s = raw.stream;
  let n = 0;
  let at = 0;
  while (at < raw.bank) {
    if ((s[at] | (s[at + 1] << 8)) === 1) n += 1;
    at += 8 + s[at + 2];
  }
  return n;
}

// ---------------------------------------------------------------------------
// the NetTable pin = the live SET_05 bytes, row for row
// ---------------------------------------------------------------------------

test('net: the NetTable pin equals the staged SET_05 read (92 x 8 B: path + method)', async () => {
  const b = await boot();
  const live = roP6NetTableFromTables(b.tables);
  assert.equal(ROP6_NET_TABLE.length, 92);
  assert.equal(live.length, 92);
  for (let i = 0; i < 92; i += 1) {
    assert.deepEqual(
      { task: ROP6_NET_TABLE[i].task, path: ROP6_NET_TABLE[i].path, post: ROP6_NET_TABLE[i].post },
      live[i],
      `NetTable row ${i} matches the live xlsx read`,
    );
  }
});

test('net: the NetTable rows AV23 §3 pins (shared paths, GET flags, the shop/ prefix)', () => {
  const at = (i) => ROP6_NET_TABLE[i];
  assert.equal(at(15).path, 'costume/wear');
  assert.equal(at(16).path, 'costume/wear');
  assert.equal(at(17).path, 'costume/update');
  assert.equal(at(18).path, 'costume/status');
  for (const i of [22, 23, 24, 25, 26]) assert.equal(at(i).path, 'shop/purchaseItem');
  assert.equal(at(27).path, 'shop/beginIapTransaction');
  assert.equal(at(28).path, 'shop/endIapTransaction');
  for (const i of [5, 6, 12, 13, 19, 31, 37, 38, 45, 46, 49]) assert.equal(at(i).post, false, `task ${i} is a bare GET (flag 0 skips the TBH @0x195894)`);
  assert.equal(at(40).post, true, 'task 40 giftbox/receiveAll is POST with the default empty-map leg @0x1959c6');
  assert.equal(roP6NetParams(40, {}), '');
  assert.equal(roP6NetParams(19, {}), '', 'GET tasks build no params');
});

test('net: the script op -> task map (every movs r1 + bl StartScriptNetwork site, re-derived)', () => {
  assert.deepEqual(ROP6_SCRIPT_NET_TASKS, {
    79: 34, 197: 34, 114: 36, 116: 36, 198: 36, 223: 35, 246: 16, 247: 16, 248: 16, 249: 17, 250: 17,
  });
});

// ---------------------------------------------------------------------------
// the transport: URL building, the null-base drop, refusals, OnHttpFail
// ---------------------------------------------------------------------------

test('net: StartNetwork builds base + path with the per-task method + params', () => {
  const net = createRoP6Net({});
  const get = net.start(49, { cb: null });
  assert.equal(get.url, 'https://vip-myst2-gs.433live.kr:12011/ping/status');
  assert.equal(get.method, 'GET');
  assert.equal(get.params, '');
  assert.equal(get.result, 0);
  const post = net.start(21, { cb: null });
  assert.equal(post.url, 'https://vip-myst2-gs.433live.kr:12011/shop/status');
  assert.equal(post.method, 'POST');
  assert.equal(post.params, 'o=2&s=12');
  const t34 = net.start(34, { cb: null, args: { t_ep_i: 1, c_ep_i: 0, c_ms_i: 5 } });
  assert.match(t34.params, /t_ep_i=1&c_ep_i=0&c_ms_i=5/, 'the T34 triple rides the params (@0x196084)');
});

test('net: a null base is the silent drop @0x1979ca (no request, no CB)', () => {
  const net = createRoP6Net({});
  net.setBase(null);
  const r = net.start(34, { cb: 'script', args: { t_ep_i: 1, c_ep_i: 0 } });
  assert.deepEqual(r.applied, ['drop:null-base(@0x1979ca)']);
  assert.equal(r.cb, null);
  assert.equal(r.result, null);
});

test('net: an unknown task refuses by name and never throws', () => {
  const net = createRoP6Net({});
  const r = net.start(999, { cb: 'script' });
  assert.equal(r.failed, true);
  assert.deepEqual(r.skipped, ['unknown-task:999']);
});

test('net: OnHttpFail @0x194799 on transport throw (popup, NO CB, NO state change)', () => {
  const boom = { request() { throw new Error('cut'); }, serialize: () => '{}', load: () => true, state: {} };
  const net = createRoP6Net({ server: boom });
  const r = net.start(34, { cb: 'script', args: { t_ep_i: 1, c_ep_i: 0 } });
  assert.equal(r.failed, true);
  assert.equal(r.cb, null);
  assert.ok(r.popup && r.popup.kind.startsWith('fail:'), 'the fail popup owes, nothing else moved');
  assert.equal(net.sd.point, 0);
});

test('net: OnHttpFail on unparseable / result_code-less bodies (unreachable on the bridge)', () => {
  const bad = { request: () => ({ code: 200, body: 'not json{{' }), serialize: () => '{}', load: () => true, state: {} };
  const net = createRoP6Net({ server: bad });
  assert.equal(net.start(1, { cb: null }).popup.kind, 'fail:bad-json');
  const noresult = { request: () => ({ code: 200, body: '{"RST":1}' }), serialize: () => '{}', load: () => true, state: {} };
  const net2 = createRoP6Net({ server: noresult });
  assert.equal(net2.start(1, { cb: null }).popup.kind, 'fail:no-result-code');
});

// ---------------------------------------------------------------------------
// the chains that make the game progress (AV23 §4)
// ---------------------------------------------------------------------------

test('net: the login chain on a fresh state (T1/T7/T2/T4 -> T19 -> T31 -> T37)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const chain = net.runLoginChain();
  assert.equal(chain.ok, true, 'every login exchange returns 0 on the bridge');
  assert.deepEqual(chain.steps.map((s) => s.task), [1, 7, 2, 4, -4, 19, 31, 37]);
  assert.equal(net.sd.uuid, 'offline', 'T1 SetCharData @0x19855c');
  assert.equal(net.sd.tokens.access, 'myst2-offline-access', 'T7 token saver @0x197f70 (nested token object @0x7b2554)');
  assert.equal(net.sd.tokens.refresh, 'myst2-offline-refresh');
  assert.equal(net.sd.screenRate, 1, 'T4 result_switch:1 is BAKED in the bridge (file offset 0x11e001 — the brief\'s "absent" is refuted): the ScreenRate flag SETS by design');
  assert.equal(net.sd.syncFlag, 0, 'T7 forcibly_sync_flag absent — the delete path never runs');
  assert.equal(net.sd.agreeVer, 0, 'SaveUseAgreeVer takes the [mgr+0x30]==0 leg (@0x17e618)');
  assert.equal(Object.keys(net.sd.purchaseItems).length, 64, 'T19 bulk sync parses all 64 episode_items (nested episode_status)');
  assert.equal(net.sd.purchaseItems[0].cvFlag, 1);
  assert.deepEqual(net.sd.syncDown.ci, [], 'fresh T37: syncInit=0 -> the c_i:[] empty leg (no blobs, no restores)');
  assert.ok(net.exchanges.at(-1).skipped.includes('t37:ms_i(absent)'), 'the 17-field tail skips what the bridge omits (M9)');
  // [parity6b] On the DEVICE (THEATER) T19 leg every episode_items row
  // lands SetEpiState(arrayIndex,(s8)episode_switch,1) @0x1ec538; the
  // bridge sends switch 2 for uncleared rows (rEpisodeStatus), so a
  // fresh login syncs all rows to 2. (The old pin followed the O leg,
  // whose loop has no such call — refuted on T bytes this round.)
  for (let i = 0; i < 24; i += 1) assert.equal(gs.getEpiState(i), 2, `fresh login syncs EpiState row ${i} to the bridge switch (T @0x1ec538)`);
});

test('net: THE CHAPTER DOOR — T34(c_ep_i=0,t_ep_i=1) -> echo -> SetEpiState(1,2) -> chain T31', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, persist: () => { persists += 1; } });
  const r = net.clearChapter(0, 5);
  assert.equal(r.task, 34);
  assert.equal(r.exchange.result, 0);
  assert.match(r.exchange.params, /t_ep_i=1&c_ep_i=0&c_ms_i=5/);
  assert.ok(r.exchange.applied.includes('t34:door(idx=1,sw=2)'), 'SetEpiState(1,2,0) @0x19a940');
  assert.equal(gs.getEpiState(1), 2);
  assert.equal(persists, 1, 'Save(2,-1,-1) @0x19a952 persists once');
  assert.ok(r.chained, 'GameScript_NetCB(34) chains StartScriptNetwork(31) (@0x14857a movs r1,#0x1f)');
  assert.equal(r.chained.task, 31);
  assert.equal(r.chained.result, 0);
  assert.equal(r.released, true, 'CB(31,0) releases the clear park');
});

test('net: the door stays closed with no episode armed (t_ep_i=-1 -> the guest skips the write via beq @0x19a932 but still Saves @0x19a952)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let saves = 0;
  const net = createRoP6Net({ gs, tables: b.tables, persist: () => { saves += 1; } });
  const r = net.clearChapter(-1, -1);
  assert.match(r.exchange.params, /t_ep_i=-1&c_ep_i=-1/);
  assert.ok(r.exchange.skipped.includes('t34:door-closed(idx=-1)'));
  for (let i = 0; i < 24; i += 1) assert.equal(gs.getEpiState(i), 0);
  assert.equal(saves, 1, 'AV27 C1: the closed leg still Saves (only guard @0x19a930-32; @0x19a934-40 is the write sequence)');
  assert.ok(r.exchange.applied.includes('t34:persist'));
  assert.equal(r.released, true, 'the park still releases (CB(31,0)) — only the unlock is refused');
});

test('net: a FREE purchase — shop init, a buy echo, and the IAP grant at price 0', () => {
  const net = createRoP6Net({});
  const st = net.start(21, { cb: null });
  assert.equal(st.result, 0);
  assert.ok(st.applied.includes('t21:pointItems=5'), 'the bridge sends 5 point_items (@0x198c6c loop)');
  assert.ok(st.skipped.includes('t21:season_pass_status(absent)'), 'the bridge sends no season_pass_status');
  assert.ok(st.applied.includes('t21:alignPointInfo(amount-asc)'), 'THEATER AlignPointInfo @0x1ec922 sorts by point_amount');
  assert.deepEqual(net.sd.pointItems.map((p) => p.amount), [3000, 10000, 30000, 50000, 80000], 'bridge amounts already ascend');
  assert.ok(st.skipped.includes('t21:episode_pack_status(absent -> tail)'), 'missing object tails @0x1ec970 (T) — no zero-call');
  assert.deepEqual(net.sd.fullVoice, {}, 'no full-voice leg on T21 in either build reaches the bridge body');
  const buy = net.purchase({ task: 22, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5 });
  assert.equal(buy.result, 0);
  assert.match(buy.params, /g_i=1&c_i=2&t=3&i=4&cl_ms_i=5/);
  assert.equal(net.sd.point, 0, 'the shop echo grants nothing (AV23 §4c)');
  const begin = net.beginIap(2);
  assert.equal(begin.result, 0);
  assert.match(net.sd.txn.id, /^\d+$/, 'transaction_id formats via %d @0x19a6c4 -> SD+0x340');
  assert.equal(net.sd.txn.product, 'myst2.local.points.30000', 'product_id @0x7b2b00 -> ServerData+0x344 @0x198ed2');
  const end = net.endIap();
  assert.equal(end.result, 0);
  assert.equal(net.sd.point, 31500, 'the FREE IAP grant lands via result_point (30000 + 1500 bonus)');
});

test('net: sync up/down round trip — the port sends g_i + s, the bridge stores, down restores the CLEAR pool (AV28 F3)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  gs.setGoalState(7, 1, 0);
  gs.setGoalState(9, 2, 0);
  gs.setSwitchSummary(5, null);
  gs.setSwitchSummary(500, null);
  const net = createRoP6Net({ gs, tables: b.tables });
  assert.equal(roP6NetSnapshots(gs), 's=5^500&g_i=7|1^9|2');
  const up = net.syncUp();
  assert.equal(up.exchange.result, 0, 'a well-formed sync/up never 4001s');
  // Zero BOTH goal pools between up and down: the down leg must RESTORE
  // the clear pool (InitGoalStateSToCE @0x152368 -> GS+0x31663), not ride
  // residue — and must leave the @0x31374 pool alone.
  gs.goalStates.fill(0);
  gs.clearGoals.fill(0);
  assert.equal(gs.getClearGoalState(7), 0);
  const down = net.syncDown();
  assert.equal(down.result, 0);
  assert.ok(down.applied.includes('t37:ms_i->clearGoals'));
  assert.ok(down.applied.includes('t37:s->summaryBits'));
  assert.equal(gs.getClearGoalState(7), 1, 'ms_i restores the GS+0x31663 pool (the menu listing gate)');
  assert.equal(gs.getClearGoalState(9), 2);
  assert.equal(gs.getGoalState(7), 0, 'the @0x31374 pool is untouched by the down leg');
  assert.equal(gs.getGoalState(9), 0);
  assert.equal(gs.getSwitchSummary(5), 1);
  assert.equal(gs.getSwitchSummary(500), 1);
  // The c_i/s_s/t_s groups are NEVER emitted (no proven guest mapping —
  // absence, which the gate skips, is the honest shape).
  assert.ok(!up.exchange.params.includes('c_i=') && !up.exchange.params.includes('s_s=') && !up.exchange.params.includes('t_s='));
});

test('net: T37 persist carries the THEATER Save(7)+Save(6)+Save(9) slot trio (P6-C01 audit-fix, codex A-04)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const saves = [];
  const net = createRoP6Net({ gs, tables: b.tables, persist: (s) => saves.push(s) });
  const down = net.syncDown();
  assert.equal(down.result, 0);
  // THEATER task-37 tail (dispatch @0x1eb366 -> 0x1ecc5e): Save(7)
  // @0x1ee360, Save(6) @0x1ee36e, Save(9) @0x1ee37c — A{6,5,3} =
  // tutorial/challenge/k. Save(9) is what persists the K unlocks the
  // sync just applied; the old two-Save list dropped them.
  assert.deepEqual(saves, [['tutorial', 'challenge', 'k']]);
});

test('net: T42 claim skips the missing rank/switch (H-AV24-3) — grade(22) stays 0, the CB still fires', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, persist: () => { persists += 1; } });
  const r = net.claimQuest(22);
  assert.equal(r.result, 0, 'quest/reward answers 0 (result_point echo only)');
  assert.ok(r.skipped.includes('t42:updated_rank(absent)'), 'the bridge never sends updated_rank');
  assert.ok(r.skipped.includes('t42:updated_reward_switch(absent)'));
  assert.equal(gs.getChallengeGrade(22), 0, 'no grant invented — 395002 stays dead (L3)');
  assert.equal(persists, 1, 'the result-0 Save(6) tail @0x199204 still runs');
  assert.ok(r.applied.some((a) => a.startsWith('t42:complete(22)')), 'CompleteChallenge(22) @0x19921e still runs');
  assert.equal(r.cb.cb, 'CollectionMenu::NetworkCB', 'the always-fires NetCB @0x16986c (no result_code check)');
});

test('net: T41 is upload-only with a NULL CB (the tail skips the invoke @0x198240-48)', () => {
  const net = createRoP6Net({});
  const r = net.uploadQuest('1|2|3', 4, 5);
  assert.equal(r.result, 0);
  assert.equal(r.cb, null);
  assert.ok(r.skipped.includes('cb:null(code 41)'));
  assert.ok(r.skipped.includes('t41:server_applied_qinfo(absent)'));
});

test('net: T19 writes EpiState per row on THEATER (parity6b @0x1ec538; was the O-derived never-writes pin — task 22\u2019s LIVE leg, not T19\u2019s — the T19 conclusion stands)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  // [parity6b] Renamed in substance: on THEATER bytes the T19 loop DOES
  // write EpiState per row (@0x1ec538) — the old title's O conclusion
  // is refuted; kept the slot, flipped the pins.
  gs.setEpiState(3, 1, 0);
  const r = net.start(19, { cb: null });
  assert.equal(r.result, 0);
  assert.ok(r.applied.includes('t19:epiState(writes=64)'), 'all 64 bridge rows write (switch parses on every row)');
  assert.equal(gs.getEpiState(3), 2, 'bridge switch 2 overrides the preset 1 (answer=1 writes when old<=1)');
  assert.equal(gs.getEpiState(63), 2, 'the last bridge row (idx 63) lands too');
});

test('net: task-22 result-0 writes SetEpiState(epi,2)+Save (the @0x199e5e block is LIVE — AV28 F2)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, persist: () => { persists += 1; } });
  const r = net.purchase({ task: 22, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5, epiIdx: 2 });
  assert.equal(r.result, 0);
  assert.ok(r.applied.includes('t22:epi(2)=2'), 'tbh case 0 @0x198e80 -> SetEpiState @0x199e76');
  assert.equal(gs.getEpiState(2), 2, 'the purchase opens the episode (state 2)');
  assert.equal(persists, 1, 'Save(2,-1,-1) @0x199e88');
  assert.ok(r.applied.includes('t22:persist'));
  // Tasks 23-26 keep their own case legs: echo only, no EpiState write
  // (the 6-caller census AV23/AV28 §3c has no other writer in the band).
  // T23 DOES persist (Save(8,-1,-1) @0x19980c via the b @0x1997fc exit);
  // T24-26 save nothing.
  const legs = [];
  for (const t of [23, 24, 25, 26]) {
    const rr = net.purchase({ task: t, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5, epiIdx: 3 });
    assert.equal(rr.result, 0);
    assert.ok(!rr.applied.some((a) => a.includes('epi(')), `task ${t} writes no EpiState`);
    legs.push(rr);
  }
  assert.equal(gs.getEpiState(3), 0);
  assert.ok(legs[0].applied.includes('t23:persist'), 'tbh case 1 @0x199e16 -> Save(8,-1,-1) @0x19980c');
  assert.equal(persists, 2, 'T22 Save(2) + T23 Save(8); T24-26 save nothing');
  // No episode on the request ([NetData+4] unmapped): skip by name, never throw.
  const noEpi = net.purchase({ task: 22, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5 });
  assert.equal(noEpi.result, 0);
  assert.ok(noEpi.skipped.includes('t22:no-epiIdx'));
  const hostless = createRoP6Net({ tables: b.tables, persist: () => { persists += 1; } });
  const noGs = hostless.purchase({ task: 22, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5, epiIdx: 1 });
  assert.ok(noGs.skipped.includes('t22:SetEpiState(hostless)'));
});

// ---------------------------------------------------------------------------
// the error bands (scripted fake servers — the bridge never emits these)
// ---------------------------------------------------------------------------

function scriptedServer(script) {
  // script: bodies consumed FIFO per request (entries may carry an
  // optional `match(url, params)` gate — a non-matching head is skipped
  // past once). Exhausted -> plain-OK bodies.
  const seen = [];
  return {
    seen,
    request(url, params) {
      seen.push({ url, params });
      let next = null;
      while (script.length) {
        const head = script[0];
        if (head.match && !head.match(url, params)) break;
        next = head;
        script.shift();
        break;
      }
      return { code: 200, body: next ? next.body : '{"result_code":0,"message_desc":""}' };
    },
    serialize: () => '{"fake":1}',
    load: () => true,
    state: {},
  };
}

test('net: ONLY result -12 reissues (queue-push + task 8 + the tail pump @0x19825e)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const server = scriptedServer([
    { body: '{"result_code":-12}' }, // the T36 attempt fails
    { body: '{"result_code":0,"access_token":"a","refresh_token":"r"}' }, // T8 refresh answers
    { body: '{"result_code":0,"message_desc":""}' }, // the pumped reissue answers
  ]);
  const net = createRoP6Net({ gs, tables: b.tables, server });
  const r = net.syncUp();
  assert.equal(r.exchange.result, -12);
  assert.ok(r.exchange.applied.includes('reissue:queued(task36)'));
  assert.ok(r.exchange.applied.includes('reissue:task8'));
  assert.equal(r.released, false, 'the -12 CB (r3=-1) releases nothing — the park holds');
  assert.equal(server.seen.length, 3, 'attempt + task8 + pumped reissue');
  assert.match(server.seen[1].url, /auth\/refreshToken/);
  assert.match(server.seen[2].url, /sync\/up/);
  assert.equal(server.seen[2].params, server.seen[0].params, 'the reissue resends the SAME params');
  const t8 = net.exchanges.find((e) => e.task === 8);
  assert.ok(t8.applied.includes('t8:unblock'), 'T08 clears [mgr+0x30] @0x19913a');
  assert.ok(t8.skipped.includes('t8:token(absent -> save-skipped)'), 'top-level tokens are NOT read (nested token{} only)');
  assert.equal(net.sd.reissueBlocked, false, 'the T8 answer clears the -12 arm');
});

test('net: popup choices — 4/0/1 release a parked script exchange, 2/3/7 hold it', () => {
  const server = scriptedServer([{ body: '{"result_code":4107,"message_desc":"no grant"}' }]);
  let persists = 0;
  const net = createRoP6Net({ server, persist: () => { persists += 1; } });
  const r = net.start(42, { cb: 'script', args: { qi: 22 } });
  assert.equal(r.result, 4107);
  assert.ok(r.popup, 'the positive result owes a popup @0x198448 + tail');
  assert.equal(r.cb.code, 42, 'the NetCB STILL fires via the tail (with the error result)');
  assert.equal(persists, 0, '4107 never reaches the T42 leg: no Save(6), no Complete (the result-0-only tail)');
  assert.ok(!r.applied.some((a) => a.startsWith('t42:complete')), 'no CompleteChallenge on 4107');
  assert.ok(r.applied.some((a) => a.startsWith('t42:medal(qi=22)')), 'the medal intent rides the error-path CB fire');
  const v = roP6GameScriptNetCB(42, 4107, -1);
  assert.equal(v.released, false, 'r3=-1 releases nothing (@0x148584) — the loop stops BY NAME');
  assert.equal(net.popupChoice(2).released, false, 'choice 2 holds the park (r3=2 releases nothing)');
  // Re-owe the popup (choice 2 consumed it) and release via choice 4.
  net.sd.popup = { ...r.popup };
  const c4 = net.popupChoice(4);
  assert.equal(c4.released, true, 'choice 4 = CB-invoke(4) + SetIngameState(9) releases (@0x148590-9a)');
  assert.equal(net.sd.scriptResume1ac, true, '[script+0x1ac] = 1 (mirrored — the slot is unmodelled)');
  net.sd.popup = { ...r.popup };
  assert.equal(net.popupChoice(0).released, true, 'choice 0 releases (r3 in {0,1} @0x148584)');
  net.sd.popup = { ...r.popup };
  assert.equal(net.popupChoice(1).released, true);
});

test('net: GameScript_NetCB — 34 chains 31, r3==4 sets [0x1ac], other r3 holds', () => {
  assert.deepEqual(roP6GameScriptNetCB(34, 0, -1), { released: false, chain: 31 });
  assert.deepEqual(roP6GameScriptNetCB(31, 0, -1), { released: true, chain: 0 });
  assert.deepEqual(roP6GameScriptNetCB(36, 0, -1), { released: true, chain: 0 });
  assert.deepEqual(roP6GameScriptNetCB(36, -12, -1), { released: false, chain: 0 });
  assert.deepEqual(roP6GameScriptNetCB(36, 4101, 4), { released: true, chain: 0, resume1ac: true });
  assert.deepEqual(roP6GameScriptNetCB(36, 4101, 1), { released: true, chain: 0 });
  assert.deepEqual(roP6GameScriptNetCB(36, 4101, 7), { released: false, chain: 0 });
});

test('net: the -702 leg zeroes the T42 claim record (ResetChallengeCnt @0x19a608)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  gs.addChallengeCnt(15, 5, [1, 3, 10]);
  gs.setChallengeGrade(15, 2);
  gs.setChallRewardable(15, 1);
  const server = scriptedServer([{ body: '{"result_code":-702}' }]);
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, server, persist: () => { persists += 1; } });
  const r = net.claimQuest(15);
  assert.equal(r.result, -702);
  assert.ok(r.applied.includes('e702:reset(15)'));
  assert.equal(gs.getChallengeGrade(15), 0);
  assert.equal(gs.getChallRewardable(15), 0);
  assert.equal(gs.getChallengeCounter(15), 0);
  assert.equal(persists, 1, 'the -702 exit Save(6) @0x199ff2 still runs (no CompleteChallenge on this path)');
  assert.ok(r.popup && r.popup.kind === 'e702', 'the -702 exit owes the popup @0x198448');
  assert.ok(!r.applied.some((a) => a.startsWith('t42:complete')), 'no CompleteChallenge on -702');
  assert.ok(r.applied.some((a) => a.startsWith('t42:medal(qi=15)')), 'the medal intent rides the error-path CB fire');
});

test('net: T30 withdraw gates the wipe on hooks.onWithdraw (default: record-only, NEVER auto-wipes)', () => {
  const net = createRoP6Net({});
  let wiped = 0;
  const r = net.withdraw();
  assert.equal(r.result, 4104, 'the bridge refuses withdrawals (always-4104 static)');
  assert.equal(wiped, 0);
  const net2 = createRoP6Net({ hooks: { onWithdraw: () => { wiped += 1; } } });
  net2.withdraw();
  assert.equal(wiped, 0, '4104 is not a grant — the hook fires only on the success leg');
});

// ---------------------------------------------------------------------------
// T17: the request-driven costume apply (AV23 R4)
// ---------------------------------------------------------------------------

test('net: T17 applies SetCosBuyState(char,slot,h,2) iff h>=1 (no response fields read)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const r = net.start(17, { cb: null, args: { op: 250, char: 1, h: 5, b: 7 } });
  assert.equal(r.result, 0);
  assert.equal(r.params, 'h=5&b=7', 'the T17 send leg (S@0x196bf4)');
  assert.ok(r.applied.includes('t17:buy(1,0,5)=2:ok'), 'call-1 = SetCosBuyState(char,0,h,2) @0x199880');
  assert.equal(gs.getCosBuyState(1, 0, 5), 2, 'value 2 = owned (coheres with T250\'s buy<=1 send gate)');
  assert.ok(r.skipped.includes('t17:call-2-cross-char-refused(@0x199884-needs-i64-packing)'));
  const r2 = net.start(17, { cb: null, args: { op: 249, char: 2, h: 9, b: 1 } });
  assert.ok(r2.applied.includes('t17:buy(2,1,9)=2:ok'), 'op249 drives the slot-1 call (@0x1998e6, r2=1)');
  assert.equal(gs.getCosBuyState(2, 1, 9), 2);
});

test('net: T17 with h<1 skips the apply (the i64>=1 gates @0x199834/@0x1998a0)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const r = net.start(17, { cb: null, args: { op: 250, char: 1, h: 0, b: 7 } });
  assert.ok(r.skipped.includes('t17:gate(h<1)'));
  assert.equal(gs.getCosBuyState(1, 0, 0), 2, 'stubbed always-2 read @0x1a2e44 (movs r0,#2; bx lr) — nothing was applied');
});

// ---------------------------------------------------------------------------
// the console hooks (EB-console.md §3) driven through the module
// ---------------------------------------------------------------------------

test('net: console hooks without tables fail not-ready WITHOUT writing (fail-closed)', () => {
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs });
  const hooks = createRoP6ConsoleHooks({ net, gs, tables: null });
  assert.deepEqual(hooks.applyClear('all'), { ok: false, reason: 'not-ready' });
  assert.equal(gs.getEpiState(0), 0, 'nothing written');
});

test('net: console clear-all opens every story + collection, keeps points', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  net.beginIap(0);
  net.endIap();
  assert.equal(net.sd.point, 3000 + 0, 'a 3000-pack grant to prove points are kept');
  const hooks = net.consoleHooks();
  assert.deepEqual(hooks.applyClear('all'), { ok: true });
  for (let i = 0; i < 24; i += 1) assert.equal(gs.getEpiState(i), 3, `row ${i} cleared`);
  assert.equal(gs.getClearGoalState(0), 2, 'type-0 goals completed');
  assert.equal(gs.getSwitchExtra(0, 0), 1, 'collection elements opened (#4-12 run on flag=all)');
  assert.equal(net.sd.point, 3000, 'points kept');
  assert.equal(net.server.state.cleared.filter(Boolean).length, 64, 'the server ladder marks all cleared');
  assert.ok(typeof gs.netServer === 'string' && gs.netServer.length > 0, 'the snapshot carries for the envelope');
  const st = hooks.getStatus();
  assert.equal(st.p1.done6, 6, 'done6 = nonzero of cleared[0..6]');
  assert.equal(st.p1.episode, 5);
  assert.equal(st.p1.points, 3000);
  assert.equal(st.p2, null, 'Part 2 = null (the V0..V7 map is EA-owned — ST_FB, the null-snapshot shape)');
});

test('net: console clear-2 completes mains [0,2) + groups [0,2), keeps collections', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const hooks = net.consoleHooks();
  assert.deepEqual(hooks.applyClear(2), { ok: true });
  assert.equal(gs.getEpiState(0), 3);
  assert.equal(gs.getEpiState(1), 3);
  assert.equal(gs.getEpiState(2), 0, 'part 3 untouched');
  assert.equal(gs.getEpiState(6), 3, 'specials of group 0 (rows 6-8) completed');
  assert.equal(gs.getEpiState(9), 3, 'specials of group 1 (rows 9-11) completed');
  assert.equal(gs.getEpiState(12), 0, 'specials of group 2 untouched');
  assert.equal(gs.getSwitchExtra(0, 0), 0, 'collections KEPT on clear-n (the @0x1e0ce0 fork skips #4-12)');
  assert.equal(hooks.applyClear(7).ok, false, 'clear 7 is not all|1..6');
});

test('net: the console module drives clear-all through the hooks end to end', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const con = createRoP6Console(net.consoleHooks());
  assert.equal(con.open({ token: 'coupon' }).opened, true, 'the coupon token latches the console (@0x1dc928-38)');
  const r = con.submit('clear all');
  assert.match(r.body, /수집 요소를 열었습니다/, 'the clear-all body renders after the hook applies');
  assert.equal(gs.getEpiState(5), 3, 'the hook wrote through the module');
  assert.equal(con.open({ token: 'coupon' }).opened, true, 'the execute re-arms the latch — re-open per command');
  const st = con.submit('status');
  assert.match(st.body, /현재 에피소드: 6번/, 'Part-1 episode line renders from the hook values (curEp 5 -> 6번)');
});

// ---------------------------------------------------------------------------
// H-AV24-3's census expectation: cnt(22) max = 533 (encoded, not capped)
// ---------------------------------------------------------------------------

async function op106ProfileIds() {
  // op106 SetSwitchCharProfile @0x151aa0: the profile id is u16@8 (AV24's
  // op106.mjs convention — u16(cmd.args, 0)). Static over all 367 chunks.
  const b = await boot();
  const byId = new Map();
  let sites = 0;
  for (const [idx, c] of b.chunks) {
    if (idx === 0 || !c.stream) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.bank, count: countMarkers(c), chunkIndex: idx });
    const dv = new DataView(c.stream.buffer, c.stream.byteOffset, c.stream.length);
    for (const blk of blocks) {
      if (blk.id == null) continue;
      for (const cmd of blk.commands) {
        if (cmd.op !== 106) continue;
        sites += 1;
        const id = dv.getUint16(cmd.at + 8, true);
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(blk.id);
      }
    }
  }
  return { sites, byId };
}

test('net: H-AV24-3 — the corpus carries 597 op106 profile ids (0..596, 0 missing, 0 over)', async () => {
  const { sites, byId } = await op106ProfileIds();
  assert.equal(sites, 613, 'AV24 L1: 613 op106 sites');
  assert.equal(byId.size, 597, 'AV24 L1: 597 distinct profile ids');
  const missing = [];
  for (let i = 0; i < 597; i += 1) if (!byId.has(i)) missing.push(i);
  assert.deepEqual(missing, [], '0..596 all present');
  assert.deepEqual([...byId.keys()].filter((i) => i > 596), [], 'nothing over 596');
});

test('net: H-AV24-3 — the 64 AV24-dead profile ids pin cnt(22) max at 533 (encoded, never a code cap)', async () => {
  // The dead list is AV24 §3's (260/261 thin-single-site + 535..596
  // dead-band-only, each closed per-channel in the record): the port
  // pins the LIST (cited) and verifies every dead id's sites sit where
  // AV24 says (thin/dead-band); the channel-closure proof stays AV24's.
  // 597 - 64 = 533 < 597 (challenge 22's bar) — the max EMERGES from
  // faithful op106 + dead links, and no code caps any counter.
  const DEAD = [260, 261];
  for (let i = 535; i <= 596; i += 1) DEAD.push(i);
  assert.equal(DEAD.length, 64);
  const { byId } = await op106ProfileIds();
  const deadBand = (blk) => (blk >= 223000 && blk < 224000) || (blk >= 378000 && blk < 379000) || (blk >= 391000 && blk < 392000);
  for (const id of DEAD) {
    const sites = byId.get(id);
    assert.ok(sites && sites.length, `dead id ${id} has corpus sites`);
    const thin = sites.length <= 2;
    const bandOnly = sites.every(deadBand);
    assert.ok(thin || bandOnly, `dead id ${id}: thin (<=2 sites) or dead-band-only, got ${JSON.stringify(sites.slice(0, 6))}`);
  }
  assert.equal(597 - DEAD.length, 533, 'cnt(22) max = 533 < 597: the L1 dead link, encoded as data');
  // And the L3 dead link holds at runtime: even a successful claim
  // response grants no grade (T42 skip-on-missing, proven above too).
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  net.claimQuest(22);
  assert.equal(gs.getChallengeGrade(22), 0);
});

// ---------------------------------------------------------------------------
// Round 10: the jump-table ground truth (T07/T08 nested tokens, the T21
// true shape, the re-derived error partition — every constant a cmp)
// ---------------------------------------------------------------------------

test('net: T8 saves the NESTED token object (a top-level token read is fiction)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const server = scriptedServer([
    { body: '{"result_code":0,"token":{"access_token":"a8","refresh_token":"r8","client_reset_sec":3600}}' },
  ]);
  const net = createRoP6Net({ gs, tables: b.tables, server });
  const r = net.start(8, { cb: null });
  assert.equal(r.result, 0);
  assert.equal(net.sd.tokens.access, 'a8', 'SetAccessRefreshTokenAndSave @0x195340 via T08 @0x199132');
  assert.equal(net.sd.tokens.refresh, 'r8');
  assert.equal(net.sd.tokens.resetSec, 3600);
  assert.ok(r.applied.includes('t8:access_token'));
  assert.ok(r.applied.includes('t8:refresh_token'));
  assert.ok(r.applied.includes('t8:client_reset_sec=3600'));
  assert.ok(r.applied.includes('t8:unblock'), 'strb [mgr+0x30]=0 @0x19913a');
});

test('net: T21 season + EPISODE-pack true shape on THEATER (parity6b — full-voice leg is O-only @0x198dd0)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const server = scriptedServer([
    { body: '{"result_code":0,"point_status":{"point_items":[]},"season_pass_status":{"season_pass_status_code":2,"season_pass_item_info":{"item_idx":7,"item_price":100,"item_discount_percent":10}},"episode_pack_status":{"episode_pack_status_code":3,"episode_pack_item_info":{"item_idx":9,"item_price":200,"item_discount_percent":20}},"full_voice_pack_status":{"purchasable":1,"info":{"item_price":999,"item_discount_percent":99}}}' },
    { body: '{"result_code":0,"point_status":{"point_items":[]},"episode_pack_status":{"episode_pack_status_code":1}}' },
  ]);
  const net = createRoP6Net({ gs, tables: b.tables, server });
  const r = net.start(21, { cb: null });
  assert.equal(r.result, 0);
  assert.ok(r.skipped.includes('t21:point_items(empty -> skip-loop)'));
  assert.equal(net.sd.seasonPass, 2, '[GetSeasonPassInfo(0)+0x1c] = status_code @0x19a8ec');
  assert.deepEqual(net.sd.seasonPassItem, { idx: 7, price: 100, discount: 10 });
  assert.equal(net.sd.episodePack, 3, 'strb code,[GetEpisodePackInfo()+1] @0x1eca08');
  assert.deepEqual(net.sd.episodePackItem, { idx: 9, price: 200, discount: 20 }, 'SetPurchaseItemInfo(2,...) @0x1ec9f4 mirror');
  assert.deepEqual(net.sd.fullVoice, {}, 'the T leg never reads full_voice_pack_status (no SetFullVoiceInfo callsite)');
  assert.ok(r.applied.includes('t21:season(code=2,idx=7,price=100,disc=10)'));
  assert.ok(r.applied.includes('t21:episodePack(code=3,idx=9,price=200,disc=20)'));
  const r2 = net.start(21, { cb: null });
  assert.ok(r2.skipped.includes('t21:episode_pack_item_info(absent -> tail)'), 'missing item_info tails @0x1ec99c');
  assert.equal(net.sd.episodePack, 3, 'the tailed leg writes nothing');
});

test('net: THEATER-only leg additions (parity6b) — T7 policy pair, T11 portability keys+decode, T18 update_costume', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const packed = (3 << 20) | (1 << 12) | 77; // char 3, slot 1, h 77
  const server = scriptedServer([
    { body: '{"result_code":0,"token":{"access_token":"a","refresh_token":"r","client_reset_sec":1},"info":{},"cpa":{"cpa_1":0,"cpa_2":0,"cpa_3":0},"policy_addition_enable":1,"policy_addition_url":"https://policy.example/x"}' },
    { body: `{"result_code":0,"account_portability_id":"pid-1","account_portability_email":"${Buffer.from('a@b.kr').toString('base64')}"}` },
    { body: `{"result_code":0,"costume_status":{"costume_items":[{"item_local_idx":5,"item_price":10,"item_discount_percent":0}]},"update_costume":[{"costume_item_idx":${packed},"costume_switch":2}]}` },
  ]);
  const persists = [];
  const net = createRoP6Net({ gs, tables: b.tables, server, persist: (s) => { persists.push(s); } });
  const r7 = net.start(7, { cb: null });
  assert.equal(net.sd.policyUrl, 'https://policy.example/x', 'T policy_addition pair @0x1ebe22/@0x1ebe3a (O leg ends at brandshop)');
  assert.ok(r7.applied.includes('t7:policyUrl=(set)'));
  const r11 = net.start(11, { cb: null });
  assert.deepEqual(net.sd.portability, { id: 'pid-1', email: 'a@b.kr' }, 'id raw @0x1989e0, email base64_decode @0x198a2e (fn @0x1cf5f5)');
  assert.ok(r11.applied.includes('t11:portability'));
  const r18 = net.start(18, { cb: null, args: { c: 3 } });
  assert.ok(r18.applied.includes('t18:updateCostume(ok=1,oob=0)'), 'SetCosBuyState(3,1,77,2) @0x1ec39e from packed idx');
  assert.deepEqual(persists, [8], 'Save(8,-1,-1) @0x1ec3ba after the update loop');
});

test('net: error band A — -602/-701/-703/-506/-509 legs (scripted)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  gs.addChallengeCnt(11, 5, [1, 3, 10]);
  gs.addChallengeCnt(12, 5, [1, 3, 10]);
  const server = scriptedServer([
    { body: '{"result_code":-602,"result_point":777}' },
    { body: '{"result_code":-701,"server_rank":2,"server_reward_switch":1,"server_current_value":9}' },
    { body: '{"result_code":-703,"server_rank":1,"server_reward_switch":0}' },
    { body: '{"result_code":-506}' },
    { body: '{"result_code":-509}' },
    { body: '{"result_code":-509}' },
  ]);
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, server, persist: () => { persists += 1; } });
  net.sd.couponCount = 5;
  const r1 = net.start(42, { cb: null, args: { qi: 11 } });
  assert.equal(net.sd.point, 777, '-602 -> [SD+0x3c] @0x199f52');
  assert.equal(r1.popup.kind, 'e602', 'the -602 leg exits via the popup @0x198448');
  const r2 = net.start(42, { cb: null, args: { qi: 11 } });
  assert.equal(gs.getChallengeGrade(11), 2, '-701 server_rank @0x199fa2');
  assert.equal(gs.getChallRewardable(11), 1, '-701 server_reward_switch @0x199fc2');
  assert.ok(r2.skipped.includes('e701:server_current_value=9(recorded-no-counter-api)'));
  assert.equal(r2.popup.kind, 'e701');
  const r3 = net.start(42, { cb: null, args: { qi: 12 } });
  assert.equal(gs.getChallengeGrade(12), 1, '-703 shares the @0x199f72 leg');
  assert.equal(gs.getChallRewardable(12), 0);
  assert.ok(r3.skipped.includes('e703:server_current_value(absent)'));
  assert.equal(persists, 2, 'Save(6) @0x199ff2 on each of -701/-703');
  const r4 = net.start(21, { cb: null });
  assert.equal(net.sd.couponCount, 0, '-506 zeroes [SD+0x54] @0x199ffa');
  assert.equal(r4.popup.kind, 'e506');
  const r5 = net.start(25, { cb: null, args: { g_i: 3 } });
  assert.deepEqual(net.sd.episodeVoice, { epi: 3, bought: 1 }, '-509/task25 sets [GetEpisodeInfo+0x12] @0x198538');
  assert.equal(r5.popup.kind, 'e509');
  const r6 = net.start(24, { cb: null });
  assert.ok(!r6.applied.some((a) => a.includes('episodeVoice')), '-509 off task 25 marks nothing');
  assert.equal(r6.popup.kind, 'e509');
});

test('net: error band B — the -11xx/-1005/-405/-6 legs (scripted)', async () => {
  const b = await boot();
  const server = scriptedServer([
    { body: '{"result_code":-1102}' },
    { body: '{"result_code":-1102}' },
    { body: '{"result_code":-1107}' },
    { body: '{"result_code":-1104}' },
    { body: '{"result_code":-1110}' },
    { body: '{"result_code":-1116}' },
    { body: '{"result_code":-1120}' },
    { body: '{"result_code":-1122}' },
    { body: '{"result_code":-405,"server_episode_switch":3}' },
    { body: '{"result_code":-6}' },
    { body: '{"result_code":-1005}' },
    { body: '{"result_code":-1001}' },
  ]);
  const net = createRoP6Net({ tables: b.tables, server });
  const r1 = net.start(22, { cb: 'x', args: { epiIdx: 1 } });
  assert.ok(r1.skipped.includes('e1102:far(@0x19a84c-unread)'));
  assert.equal(r1.popup, null, 'the refused far leg joins the tail with no popup invented');
  assert.ok(r1.cb && r1.cb.code === 22, 'the CB still fires via the tail');
  const r2 = net.start(23, { cb: null });
  assert.equal(r2.popup.kind, 'e1102');
  const r3 = net.start(21, { cb: null });
  assert.ok(r3.skipped.includes('e1107:far(unread)'));
  assert.equal(r3.popup, null);
  const r4 = net.start(21, { cb: null });
  assert.ok(r4.skipped.includes('e1104:far(unread)'));
  assert.equal(r4.popup, null);
  const r5 = net.start(28, { cb: null });
  assert.ok(r5.skipped.includes('e1110:task28-sidecalls(@0x1d193c/@0x13ff3c-unread)'));
  assert.equal(r5.popup.kind, 'e1110');
  const r6 = net.start(21, { cb: null });
  assert.equal(r6.popup.kind, 'e1116');
  const r7 = net.start(21, { cb: 'x' });
  assert.equal(r7.popup, null, '-1120 joins the tail @0x198236 with NO popup');
  assert.ok(r7.cb && r7.cb.code === 21);
  const r8 = net.start(21, { cb: null });
  assert.equal(net.sd.fullVoiceBuyable, false, '-1122 SetFullVoiceBuyable(0) @0x14fde4');
  assert.ok(r8.applied.includes('e1122:buyable=0'));
  assert.equal(r8.popup.kind, 'e1122');
  const r9 = net.start(32, { cb: null });
  assert.ok(r9.skipped.includes('e405:server_episode_switch=3(recorded:SetEpiState-refused-idx-unread)'));
  assert.equal(r9.popup.kind, 'e405');
  const r10 = net.start(7, { cb: null });
  assert.ok(r10.skipped.includes('e6:task7-call(@0x14ef28-unread)'));
  assert.equal(r10.popup.kind, 'e6');
  const r11 = net.start(23, { cb: null });
  assert.ok(r11.skipped.includes('e1005:rollback-refused(far-guards-unread)'));
  assert.equal(r11.popup.kind, 'e1005');
  const r12 = net.start(21, { cb: null });
  assert.equal(r12.popup.kind, 'default');
  assert.equal(net.sd.reissueBlocked, false, '-1001 sets NO flag (DB F7 refuted: -1001 -> popup, no [mgr+0x30] write)');
});


