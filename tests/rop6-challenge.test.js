/** P6-AS step-5 H-BE1..H-BE4 proofs: the challenge feeds match the bytes
 *  (BE-challenges, re-derived: const 18 @0x1513c0-62, op111 kind 1 @0x14abda,
 *  max-guard bge @0x1511b8, threshold blt @0x1511d0, rewardable/newread legs,
 *  grade guards @0x150d3c-52, 2-bit geometry @0x150146-4a, newread one-way
 *  @0x150f96-9c). Grades rise ONLY via the server (SetChallengeGrade
 *  @0x150d10, no local caller) — the port invents NO grade writer: grades
 *  stay fresh 0 offline and op212 reads the leg-1 pool through defGs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { createRoP6Session } from '../src/game/rop6/vm.js';
import {
  createRoP6GameSwitch,
  rop6ChallengeCntOff,
  rop6Challenge2BitRead,
  rop6Challenge2BitWrite,
  ROP6_CHALLENGE_ROWS,
} from '../src/game/rop6/save.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

function cntOf(gs, id) {
  const at = rop6ChallengeCntOff(id);
  return new DataView(gs.challenge.buffer, gs.challenge.byteOffset + at, 4).getInt32(0, true);
}

test('challenge: leg-1/3/4 2-bit accessors (MSB-first, bases, OOB, newread one-way)', () => {
  assert.equal(ROP6_CHALLENGE_ROWS, 99, 'GetXlsCount(CHALLENGE) @0x150c88');
  const gs = createRoP6GameSwitch({});
  for (const base of [0, 0x353, 0x386]) assert.equal(rop6Challenge2BitRead(gs.challenge, base, 20), 0, 'fresh zeros');
  rop6Challenge2BitWrite(gs.challenge, 0, 0, 1);
  rop6Challenge2BitWrite(gs.challenge, 0, 1, 2);
  rop6Challenge2BitWrite(gs.challenge, 0, 2, 3);
  rop6Challenge2BitWrite(gs.challenge, 0, 3, 1);
  assert.equal(gs.challenge[0], 0x6d, 'MSB-first pairs: 01|10|11|01 (rsb#3/lsl#1 @0x150146-4a)');
  for (const bad of [-1, 99, 100, 1.5]) {
    assert.throws(() => rop6Challenge2BitRead(gs.challenge, 0, bad), 'OOB read fails closed');
    assert.throws(() => rop6Challenge2BitWrite(gs.challenge, 0, bad, 1), 'OOB write fails closed');
  }
  rop6Challenge2BitWrite(gs.challenge, 0x386, 5, 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 1, 'newread sets');
  rop6Challenge2BitWrite(gs.challenge, 0x386, 5, 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 1, 'current>0 && val==1 silent-keeps (@0x150f96-9c)');
  rop6Challenge2BitWrite(gs.challenge, 0x386, 5, 0);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 0, 'the guard does not block val 0');
  rop6Challenge2BitWrite(gs.challenge, 0x386, 5, 2);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 2, 'the guard does not block val 2 (native cmp val,#1/beq)');
});

test('challenge: addChallengeCnt legs (tiers, max-guard, crossed, delta, OOB, grade index)', () => {
  const t20 = [10, 200, 450]; // SET_19 row 20, live in the loop; explicit here
  const gs = createRoP6GameSwitch({});
  for (let i = 0; i < 9; i += 1) {
    const r = gs.addChallengeCnt(20, 1, t20);
    assert.equal(r.crossed, false, `feed ${i + 1}/9 stays under next=10`);
  }
  const cross = gs.addChallengeCnt(20, 1, t20);
  assert.equal(cross.crossed, true, '10th feed crosses');
  assert.equal(cntOf(gs, 20), 10, 'counter word lands in leg 2');
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 20), 1, 'newread leg set');
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x353, 20), 1, 'rewardable leg set');
  assert.equal(gs.getChallengeGrade(20), 0, 'grades stay 0 (no grade writer exists)');
  gs.addChallengeCnt(20, 440, t20);
  assert.equal(cntOf(gs, 20), 450, 'counter reaches max');
  const kept = gs.addChallengeCnt(20, 1, t20);
  assert.equal(kept.kept, 'at-max', 'cur>=max returns WITHOUT writing (bge @0x1511b8)');
  assert.equal(cntOf(gs, 20), 450, 'counter untouched at max');
  assert.equal(kept.crossed, undefined, 'no cross at max');
  const gs2 = createRoP6GameSwitch({});
  const none = gs2.addChallengeCnt(20, 1, [-1, -1, -1]);
  assert.equal(none.kept, 'no-tier', 'all-(-1) row keeps');
  assert.equal(cntOf(gs2, 20), 0, '... without writing');
  for (const bad of [-1, 200, 99.5]) assert.ok(gs2.addChallengeCnt(bad, 1, t20).refused, `id ${bad} refuses`);
  const bare = gs2.addChallengeCnt(150, 3, null);
  assert.equal(bare.next, 3, 'id>=99 counter-only (tiers null): the word still lands');
  assert.equal(bare.crossed, false, '... with no tier legs');
  const zero = gs2.addChallengeCnt(20, 0, t20);
  assert.deepEqual([zero.cur, zero.next, zero.crossed], [0, 0, false], 'delta==0 passthrough shape');
  const gs3 = createRoP6GameSwitch({}); // server-set grade simulation (test surgery only)
  rop6Challenge2BitWrite(gs3.challenge, 0, 20, 1);
  assert.equal(gs3.getChallengeGrade(20), 1, 'grade reads back faithfully');
  gs3.addChallengeCnt(20, 199, t20);
  assert.equal(cntOf(gs3, 20), 199, 'counter under the grade-1 tier');
  assert.equal(rop6Challenge2BitRead(gs3.challenge, 0x353, 20), 0, '... no cross at 199 (next=tiers[1]=200)');
  const g2 = gs3.addChallengeCnt(20, 1, t20);
  assert.equal(g2.crossed, true, '200th count crosses the grade-1 tier');
});

test('challenge: grades stay 0 offline; OOB reads -1', () => {
  const gs = createRoP6GameSwitch({});
  gs.addChallengeCnt(32, 5, [-1, 1, -1]);
  assert.equal(cntOf(gs, 32), 5, 'counter feeds');
  assert.equal(gs.getChallengeGrade(32), 0, 'grade still 0 after crossings');
  for (const bad of [-1, 99, 250]) assert.equal(gs.getChallengeGrade(bad), -1, `grade id ${bad} -> -1 (@0x150d44/@0x150d4c)`);
});

async function bootLoop() {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return { b, loop: createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE }) };
}
function driveToEnd(loop, collect) {
  for (let i = 0; i < 30000; i += 1) {
    const r = loop.tick();
    for (const e of loop.events()) if (collect) collect(e);
    const waits = loop.waits();
    if (waits.includes('choice')) loop.answerChoice(0);
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    else if (waits.includes('itempop')) loop.closePopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') return r;
  }
  assert.fail('drive timed out');
  return null;
}

test('challenge LIVE: op199(68) first feed crosses on live SET_19 tiers (pop + post emit)', async () => {
  const { b, loop } = await bootLoop();
  const kinds = [];
  loop.startBlock(233095); // [1,64x5,199(id 68),195,195,2]; row 68 = [-1,-1,1]
  const r = driveToEnd(loop, (e) => { if (e.k === 'challenge-pop' || e.k === 'challenge-server-post') kinds.push(`${e.k}:${e.id}`); });
  assert.equal(r.status, 'done', `233095 drains (${r.status})`);
  assert.deepEqual(kinds, ['challenge-pop:68', 'challenge-server-post:68'], 'crossed legs emit pop then server-post');
  assert.equal(cntOf(b.gameSwitch, 68), 1, 'counter[68] == 1');
  assert.equal(rop6Challenge2BitRead(b.gameSwitch.challenge, 0x386, 68), 1, 'newread[68] set');
  assert.equal(rop6Challenge2BitRead(b.gameSwitch.challenge, 0x353, 68), 1, 'rewardable[68] set');
  assert.equal(b.gameSwitch.getChallengeGrade(68), 0, 'grade[68] stays 0');
});

test('challenge LIVE: item-got feeds challenge CONSTANT 18, first-got only (H-BE1)', async () => {
  const { b, loop } = await bootLoop();
  loop.startBlock(233092); // [1,80,64,108(idx 179),195,2]
  const r = driveToEnd(loop, null);
  assert.equal(r.status, 'done', `233092 drains (${r.status})`);
  assert.equal(cntOf(b.gameSwitch, 18), 1, 'first-got insert feeds id 18 (r1 const @0x1513c0)');
  assert.equal(cntOf(b.gameSwitch, 179), 0, '... NOT the item index (the old spray is gone)');
  loop.startBlock(233092);
  const r2 = driveToEnd(loop, null);
  assert.equal(r2.status, 'done', 'second insert drains');
  assert.equal(cntOf(b.gameSwitch, 18), 1, 'already-got insert feeds nothing (@0x151396 leg)');
});

test('challenge LIVE SF2: the op199 cross lands in the host toast queue (ShowChallPop @0x1a1bad), drained per frame', async () => {
  const { loop } = await bootLoop();
  assert.equal(typeof loop.challengeQueue, 'function', 'the loop exports the toast-queue verb (ExtraPopManager::AddExtraPop @0x1e1a04)');
  loop.startBlock(233095); // [1,64x5,199(id 68),195,195,2]; row 68 = [-1,-1,1]: first feed crosses
  const r = driveToEnd(loop, null);
  assert.equal(r.status, 'done', `233095 drains (${r.status})`);
  const q = loop.challengeQueue();
  assert.deepEqual(q.pops, [{ id: 68 }], 'the exact tier hit queued a toast (cur == tier)');
  assert.equal(q.posts.length, 1, 'the server post queued alongside the pop');
  assert.equal(q.posts[0].id, 68);
  assert.match(q.posts[0].refusal, /^rop6-challenge-post-offline/, 'task 0x29 is dead offline (no bridge route), named, never sent');
  const q2 = loop.challengeQueue();
  assert.deepEqual(q2.pops, [], 'the drain cleared the pops');
  assert.deepEqual(q2.posts, [], 'the drain cleared the posts');
});

test('challenge LIVE SF2: a non-crossing feed queues nothing (at-max is silent)', async () => {
  const { loop } = await bootLoop();
  loop.startBlock(233095);
  assert.equal(driveToEnd(loop, null).status, 'done');
  loop.challengeQueue?.();
  loop.startBlock(233095); // second feed: cur 1 >= maxT 1 -> at-max, no cross
  assert.equal(driveToEnd(loop, null).status, 'done', 'the second feed drains');
  const q = loop.challengeQueue();
  assert.deepEqual(q.pops, [], 'no pop without a cross');
  assert.deepEqual(q.posts, [], 'no post without a cross');
});

test('challenge: op111 bakes kind 1, op112 kind 2 (H-BE4)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  // [p6-HUB] G2: the VALUE is constant 1 on the device (theater `movs r3,#1`
  // @0x19ba2c op112 / @0x19ba54 op111; ORIG `movs r3,#1` @0x14abbc) — the
  // (b != 0) normalize is the STACK server-tail flag, never the value.
  for (const [id, want] of [[112150, [1, 15, 1, null]], [8420, [2, 16, 1, null]]]) {
    const captured = [];
    const sess = createRoP6Session({
      chunks: b.chunks,
      gs: b.gameSwitch,
      gameState: { setSwitchExtra: (...a) => { captured.push(a); } },
    });
    sess.fireBlock(id);
    for (let i = 0; i < 12 && captured.length === 0; i += 1) sess.tick(1000 + i * 16);
    assert.deepEqual(captured[0], want, `block ${id} calls setSwitchExtra(kind,idx,value,counts) = ${JSON.stringify(want)} (movs r1 @0x14abda/@0x14abb6; counts=null sans host)`);
  }
});
