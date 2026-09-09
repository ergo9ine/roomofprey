/** Freeze the pack-1 ending-3 cold-replay route (ANALYSIS ONLY).
 *
 * Run once: node tests/fixtures/rop1-routes/freeze.mjs
 *
 * Drives a FRESH GameSession through the legal facade (startNewGame, drain,
 * loadMap, drain) and records the opening bank, the per-step bank oracles and
 * the terminal into ending-3.json. The route is then cold-replayed by
 * tests/rop1-frozen-route.test.js via _replay.mjs — the freeze records, the
 * replay verifies; a replay that compared the route to itself would prove
 * nothing, so the test re-derives every bank from a fresh engine run and
 * asserts the real terminal (gameover wait + pending id + parked op18
 * instruction + map + profile bank + ending bit).
 *
 * Why ending 3: it is ALREADY CERTIFIABLE (browser chain pins map 107 /
 * gameover kind 3 / exact text '엔딩3 [남겨진 자]'), its terminal func M107/F0
 * is referenced from the entry chunk with an EMPTY pred list (no ladder to
 * climb, no producer-list satisfiability claims — writer-present is NOT
 * gate-satisfiable and this route never says it is), and the terminal sits in
 * the entered scene, so the whole route is [opening, one loader enter].
 * A mismatch against the chain pin means the replay is wrong, not the ending.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newSession, drain, bankView, loadInputs } from './_replay.mjs';
import { loadWorld, endingSites } from './lib.mjs';

const HERE = new URL('.', import.meta.url);
const ENDING = 3;
const SCENE = 107;

const inputs = loadInputs();

// Static anchor (content, not behavior): the single op54[3] terminal site.
const world = loadWorld();
const sites = endingSites(world).get(ENDING) ?? [];
if (sites.length !== 1) throw new Error(`ending 3: expected exactly one op54 site, got ${sites.length}`);
const site = sites[0];
console.log(`site: M${site.scene}/F${site.funcChunk}@${site.byteOffset}`);

// Live drive: fresh session, opening to idle, one loader enter, drain.
const session = newSession(inputs);
const picks = [];
session.startNewGame();
const openBoundary = drain(session, picks);
const openingBank = bankView(session);
console.log(`opening: boundary=${openBoundary} map=${openingBank.mapId} profile=[${openingBank.profileEndings}]`);

const beforeMap = session.mapId;
session.loadMap(SCENE);
const endBoundary = drain(session, picks);
const stepBank = bankView(session);
console.log(`step 1: enter ${SCENE}: boundary=${endBoundary} map=${stepBank.mapId} wait=${stepBank.wait} profile=[${stepBank.profileEndings}]`);

// Terminal: parked op18 handoff behind the op54 unlock.
const head = session.funcQueue[0];
const ins = head && head.instructions[head.pc - 1];
const doc = {
  ending: ENDING,
  title: '남겨진 자',
  route: 'ending-3 frozen route',
  subtitle: '엔딩3 [남겨진 자]',
  kind: 'op54 ending-bit unlock + op18 gameover handoff (id 3)',
  status: 'VERIFIED-MODEL',
  site: { scene: site.scene, funcChunk: site.funcChunk, byteOffset: site.byteOffset },
  trigger: ['entry chunk 0 of scene 107 (loader enter; no live hotspot needed)'],
  bankBit: {
    bankBytes: 3,
    lsbFirst: true,
    byte: 0,
    mask: 8,
    addressing: 'byte=id>>3 bit=id&7 (profile getSwitchEnd/setSwitchEndOn)',
  },
  prefix: {
    id: 'startNewGame-enter-107',
    note: 'startNewGame (map 105 -> drains to map 0 idle) -> one loader enter into scene 107 -> entry chunk 0 runs M107/F0 straight through op54[3] to the op18 gameover handoff. No selects, no minigames, no timer on this path (picks empty).',
  },
  facade: 'GameSession legal verbs only: startNewGame (Loader case 6), loadMap (loader-frame scene entry — the single documented hop; the in-engine move is op25 @mapLoad, unused here), advanceDialogue, dismissPopup, tick (+didRender for animation/title waits). No direct switch writes; every bit change is a VM opcode.',
  navigation: {
    navigated: false,
    inEngineTransitions: 0,
    facadeEnters: 1,
    note: 'Single-scene terminal: the op54 site sits in the entered scene behind an empty entry gate, so no walk is needed. The 1 loader enter is the whole route.',
  },
  picks,
  openingBank,
  steps: [
    { n: 0, beforeMap, action: { opening: true }, bank: openingBank },
    { n: 1, beforeMap, action: { enter: SCENE }, bank: stepBank },
  ],
  terminal: {
    kind: 'gameover',
    mapId: session.mapId,
    funcChunk: head.id,
    opOffset: ins.offset,
    gameoverId: session.pendingRequest?.id,
    profileEndings: [...session.profile.endings],
  },
};

if (session.wait !== 'gameover') throw new Error(`freeze: terminal wait is ${session.wait}, expected gameover`);
if (doc.terminal.gameoverId !== 3) throw new Error(`freeze: gameover id is ${doc.terminal.gameoverId}, chain pins kind 3`);
if (doc.terminal.mapId !== 107) throw new Error(`freeze: terminal map is ${doc.terminal.mapId}, chain pins 107`);
if (doc.terminal.profileEndings.join(',') !== '8,0,0') {
  throw new Error(`freeze: profile bank is [${doc.terminal.profileEndings}], expected [8,0,0] (bit 3 only)`);
}

fs.writeFileSync(new URL('ending-3.json', HERE), JSON.stringify(doc, null, 1) + '\n');
console.log(`froze ending-3.json: steps=${doc.steps.length} terminal=F${doc.terminal.funcChunk}@${doc.terminal.opOffset} gameover=${doc.terminal.gameoverId} profile=[${doc.terminal.profileEndings}]`);
