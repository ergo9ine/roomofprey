/** [p6-ING] The in-game inventory toggle + game-over restart (record
 *  `.analysis/rop6/audit/ING1-inventory-gameover.md`): shipped-byte pins the
 *  browser cases stand on.
 *
 *  - the talent-cancel pause modal's text is SET_07 row 98 (the [Xls+0x18]
 *    id-block entry ActionCancelBut @0x1ad750 reads at +0x188), resolved live
 *    through the shipped xlsx — the mechanism is pinned by the known rows 9..13;
 *  - the HUD toggle's `ingame_press_item_tog_btn` resolves in SET_03 (row 8,
 *    id 446) while the modal's two taps are device-silent (both names absent
 *    from all 203 SET_03 rows -> ui-unknown @0x13e0ec);
 *  - a REAL death (map-8 interrogation, five failed stages -> the op142 a4
 *    game over 8354 -> op116 save -> op77 ExitEvent done) and the device
 *    Continue from its save (band-8000 refire on map 8, the RS shape).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { parseRoP6Tables, getRoP6Text } from '../src/game/rop6/tables.js';
import { createRoP6AudioController } from '../src/game/rop6/audio.js';
import { readRoP6Save, serializeRoP6Save, createRoP6GameSwitch, ROP6_SAVE_NS } from '../src/game/rop6/save.js';
import { createRoP6SlmResolver } from '../src/render/rop6/field.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const XLSX = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin'))));
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
const field = (m) => {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
};

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

const set07id = (row) => {
  const set = XLSX.sheets.SET_07;
  return new DataView(set.rows.buffer, set.rows.byteOffset, set.rows.byteLength).getUint32(row * set.stride, true);
};

test('ing: the cancel-modal text is SET_07 row 98 (id-block +0x188), "임기응변 게임 복귀"', () => {
  // the mechanism, pinned by the known inven rows first (CH-hud-inven):
  assert.equal(set07id(9), 205362);
  assert.equal(getRoP6Text(XLSX, set07id(9)), '도구를 선택하세요.');
  assert.equal(set07id(13), 205440);
  assert.equal(getRoP6Text(XLSX, set07id(13)), '조합할 수 없습니다.');
  // the ActionCancelBut @0x1ad750 read ([[Xls]+0x18]+0x188 -> row 98):
  assert.equal(set07id(98), 207807);
  assert.equal(getRoP6Text(XLSX, set07id(98)), '임기응변 게임 복귀');
});

test('ing: the toggle tap resolves its UI sound; the modal taps are device-silent', () => {
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: () => true, createAudioElement: () => null });
  const tog = ctl.playUISound('ingame_press_item_tog_btn');
  assert.equal(tog.op, 'ui-play', `the toggle sound plays (${JSON.stringify(tog)})`);
  assert.equal(tog.id, 446, 'SET_03 row 8 id');
  assert.equal(tog.slot, 2, 'SET_03 row 8 slot');
  for (const name of ['talent_cancel_btn', 'talent_popup_cancel']) {
    const r = ctl.playUISound(name);
    assert.equal(r.op, 'ui-unknown', `${name} is absent from SET_03 -> silent @0x13e0ec (${JSON.stringify(r)})`);
  }
});

/** The talent-ui harness shape (tests/rop6-talent-ui.test.js playMap8): answer
 *  the map-8 interrogation by the T ids the talk lane publishes. */
async function playMap8(key, { maxTicks = 60000, stopWhen = null, storage = null } = {}) {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true, storage });
  assert.equal(loop.loadDefOffset(8000, false), null, '8482[1] op74 SetScriptOffset(8000)');
  assert.equal(loop.startBlock(8350).status, 'running');
  const presses = [];
  let cur = null;
  let i = 0;
  let last = null;
  for (; i < maxTicks; i += 1) {
    const r = loop.tick();
    last = r;
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      const ans = key[cur.T];
      if (ans !== undefined) { presses.push({ T: cur.T, ans, r: loop.talentPress(ans).status, i }); cur.pressed = true; }
    }
    if (stopWhen && stopWhen(loop, r, presses)) break;
    if (r.status === 'done' && !(v && v.alive) && presses.length) break;
    if (r.status === 'refused' || r.status === 'seam') break;
  }
  return { loop, presses, ticks: i, last };
}

// the TL wrong key, every cycle: Q4 TRUE is the slip (8390 -> 8391 -> 8394 -> 8398 -> CALL 8356).
const KEY_WRONG = { 361: 0, 371: 0, 381: 0, 391: 0, 394: 0, 397: 1 };

test('ing: the sixth fail with no stage left dies at 8354 (op116 save, op77 done); Continue refires band 8000', async () => {
  const storage = memStorage();
  // HARNESS-ONLY (the TL offset=8000 precedent): the ?block=8350 entry never
  // crossed ChangeMap(8), so the device's Map+8 = 8 is minted into the store
  // up front; the death scene's op116 carries it forward (on device op116
  // rewrites the D file with the live Map+8 = 8 — same bytes).
  // [P6-C09] the seed is the D file of the episode this ?block=8350 harness plays in: it never starts an episode, so
  // the live [GS+0xa] is the fresh -1 (d_-01) and the death scene's op116 (A-only: every D file untouched, K lane =
  // the live episode) carries THAT file's Map leg forward — a seed in another episode's file would be a different file.
  const gs = createRoP6GameSwitch({});
  const pos = new TextEncoder().encode(JSON.stringify({ block: 8350, frame: 0 }));
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(gs, pos, 0, { map: { id: 8, sub: -1 } })));
  const { loop, presses, last } = await playMap8(KEY_WRONG, { storage });
  assert.equal(presses.length, 36, `six wrong cycles pressed 36 times (${presses.length})`);
  const path6 = loop.crossState().path;
  assert.ok(path6.includes('verdict:talent:8354'), `the fifth fail ran the a4 game over (${path6.slice(-4).join('>')})`);
  assert.equal(last.status, 'done', `8354 drains to done (${JSON.stringify(last && last.refusal)})`);
  assert.equal(loop.lastSave && loop.lastSave.saved, true, 'the game over autosaved (op116)');
  assert.deepEqual(loop.lastSave.map, { id: 8, sub: -1 }, 'the save carries map 8');
  // a reload: a fresh loop over the restored store, field 1 up front, map 8 resident.
  const saved = readRoP6Save(storage);
  assert.deepEqual(saved.map, { id: 8, sub: -1 }, 'the envelope carries [Map+8, Map+0xc]');
  const b2 = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE, gameSwitch: saved.gs });
  const loop2 = createRoP6PlayLoop({ boot: b2, tables: b2.tables, surface: SURFACE, storage });
  loop2.preloadFieldBytes(field(8), 8);
  const c = loop2.continueSaved(saved.map);
  assert.equal(c.refusal, undefined, `the continue fires (${JSON.stringify(c)})`);
  assert.equal(c.fired, 8000, 'RunMapFirstScript fires the BAND of the saved map');
  assert.equal(c.via, 'map-first-band', 'the band leg, never the saved block');
  assert.equal(c.fieldNo, 8, 'Map::ShowField showed Map+8 = 8');
  assert.equal(c.band, 8000);
  assert.equal(loop2.block, 8000);
});
