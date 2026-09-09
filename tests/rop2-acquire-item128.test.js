/** RoP2 op31 grant of an item id >= 128 shows the acquisition card (F2).
 *
 * Native path (`libroomofprey2.arm32`): the op31 operand arrives as u8
 * (`ldrb` @0x3b09c), `EventMgr_increaseItem @0x3afec` bounds it UNSIGNED
 * (`cmp #0xc7; bls`) then sign-extends for `Item_insertItem` — which masks
 * straight back to u8 (`and r4,#0xff` @0x56ee0, `strh` @0x56eec) — and for
 * `setEvtPopup(0,0,s8)` (`strh` @0x39e00). The type-0 paint arm reads that
 * halfword back UNSIGNED (`ldrb [+0x18]` @0x3a13c/@0x3a148), so id 128 paints
 * icon frame 128 + CSV row 128; `DrawItemIcon` (@0x5679c `subs r4,r2,#0`)
 * only rejects negatives.
 *
 * The port stored the subject as s8 (-128) in the acquire journal AND the
 * popup record, so the strict catalog lookup threw (`item -128 has no name`),
 * the host adapter published `rop2AcqError`, and the blocking popup painted
 * nothing. Reachable: scene 115 cond 2 dispatches function chunk 3, whose
 * last instruction is op31[128] — the only >127 op31 site in the corpus.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { FUNCTION_WIDTHS_ROP2, ROP2_GEOMETRY } from '../src/game/rop2/opcode.js';
import { parseRoP2ConditionChunk } from '../src/game/rop2/cond.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { describeRoP2AcquisitionDraw } from '../src/render/rop2/acquisition.js';
import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const word = (va) => BIN.readUInt32LE(va);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const drawContent = { ...content, itemById: (id) => content.itemById.get(id) ?? null };
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));

const freshSession = () => {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  if (typeof s.newGame === 'function') s.newGame();
  return s;
};
const grant = (s, id) => {
  const ins = { opcode: 31, operands: Uint8Array.from([id]), offset: 0 };
  const rc = s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
  return rc;
};
const bytesOf = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
function decodeFunctions(hex) {
  const b = bytesOf(hex);
  const ops = [];
  let p = 0;
  while (p < b.length) {
    const op = b[p++];
    const w = FUNCTION_WIDTHS_ROP2[op];
    if (w === undefined || p + w > b.length) return { ops, eof: false };
    ops.push([op, ...b.slice(p, p + w)]);
    p += w;
  }
  return { ops, eof: true };
}

test('F2 guest words: u8 operand in, u8 insert, strh param, ldrb paint readers', () => {
  assert.equal(word(0x3b09c), 0xe5d4000e, 'op31 entry: ldrb r0,[r4,#0xe] — operand arrives u8');
  assert.equal(word(0x3afec), 0xe35000c7, 'increaseItem: cmp r0,#0xc7');
  assert.equal(word(0x3aff4), 0x9a000000, 'bls — UNSIGNED bound, >199 skips everything');
  assert.equal(word(0x3affc), 0xe1a04c00, 'lsl r4,r0,#0x18 (sign-extend hi)');
  assert.equal(word(0x3b000), 0xe1a04c44, 'asr r4,r4,#0x18 (sign-extend lo)');
  assert.equal(word(0x56ee0), 0xe20440ff, 'insertItem: and r4,r4,#0xff — back to u8');
  assert.equal(word(0x56eec), 0xe18340b2, 'strh — the bag slot holds u8 128');
  assert.equal(word(0x39e00), 0xe1c5a1b8, 'setEvtPopup: strh sl,[r5,#0x18] — param halfword');
  assert.equal(word(0x3a13c), 0xe5d72018, 'type-0 icon: ldrb r2,[r7,#0x18] — u8 128');
  assert.equal(word(0x3a148), 0xe5d70018, 'type-0 name: ldrb r0,[r7,#0x18] — u8 128');
  assert.equal(word(0x5679c), 0xe2524000, 'DrawItemIcon: subs r4,r2,#0 — only negatives rejected');
  assert.equal(word(0x567b8), 0xe1a01004, 'mov r1,r4 — 128 forwarded as the frame');
  assert.equal(word(0x569fc), 0xe1a01000, 'getName passes the row through');
  assert.equal(word(0x56a00), 0xe3a02006, 'col 6');
  assert.equal(word(0x56a04), 0xe3a00002, 'CSV 2 (d/DI_2)');
});

test('F2 reachability: scene 115 cond 2 -> func 3 -> op31[128], the only >127 op31 site', () => {
  const s115 = mapsJson.scenes.find((s) => s.id === 115);
  assert.ok(s115, 'scene 115 exists');
  const f3 = s115.functions.chunks.find((c) => c.id === 3);
  const d = decodeFunctions(f3.hex);
  assert.equal(d.eof, true, 'chunk 3 walks to exact EOF on FUNCTION_WIDTHS_ROP2');
  assert.deepEqual(d.ops[d.ops.length - 1], [31, 128], 'chunk 3 ends with op31[128]');
  const c2 = s115.conditions.chunks.find((c) => c.id === 2);
  const nodes = parseRoP2ConditionChunk(
    bytesOf(c2.hex), s115.functions.chunks.length, { mapId: 115, chunkId: 2 }, ROP2_GEOMETRY,
  );
  const funcs = [];
  const walk = (n) => {
    if (!n) return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.kind === 'func') funcs.push(n.id);
    (n.branches ?? []).forEach(walk);
  };
  walk(nodes);
  assert.ok(funcs.includes(3), `cond 2 dispatches func 3 (refs ${JSON.stringify(funcs)})`);
  // Corpus-wide: no other op31 operand exceeds 127.
  const sites = [];
  let walked = 0;
  for (const s of mapsJson.scenes) {
    for (const c of s.functions.chunks) {
      const dd = decodeFunctions(c.hex);
      assert.equal(dd.eof, true, `scene ${s.id} chunk ${c.id} walks to exact EOF`);
      walked += 1;
      dd.ops.forEach((o) => { if (o[0] === 31 && o[1] > 127) sites.push([s.id, c.id, o[1]]); });
    }
  }
  assert.equal(walked, 2595, 'all function chunks walked');
  assert.deepEqual(sites, [[115, 3, 128]], 'scene 115 chunk 3 is the only >127 op31 site');
});

test('F2 grant: op31[128] stores the u8 subject in bag, journal and popup', () => {
  const s = freshSession();
  assert.equal(grant(s, 128), 0, 'parks (returns 0)');
  assert.equal(s.wait, 'popup', 'blocks on the acquisition popup');
  assert.deepEqual(s.game.itemSlots, [128], 'bag holds u8 128 (insertItem and #0xff @0x56ee0)');
  const acq = s.effects.filter((e) => e.type === 'acquire');
  assert.equal(acq.length, 1);
  assert.equal(acq[0].packed, 128, 'journal carries packed u8 128, not s8 -128');
  assert.equal(acq[0].inserted, true);
  assert.equal(s.popup?.type, 0);
  assert.equal(s.popup?.itemId, 128, 'popup subject is u8 128 (the ldrb readers @0x3a13c/@0x3a148 see 128)');
  const sfx = s.effects.filter((e) => e.type === 'sound');
  assert.ok(sfx.some((e) => e.a === 0 && e.b === 0), 'SM_PlayEff(0,0) still fires');
  s.dismissPopup();
  assert.equal(s.wait, 'yield', 'dismiss parks on yield (EventMgr_closeEvtPopup @0x39780 does not run the interpreter)');
  s.tick(50);
  assert.equal(s.wait, null, 'next frame tick resumes to idle');
});

test('F2 card: the item-128 popup paints subject + icon frame 128 (no throw)', () => {
  const s = freshSession();
  grant(s, 128);
  const item128 = content.itemById.get(128);
  assert.ok(item128?.name, 'catalog has item 128');
  assert.equal(item128.iconIdx, 128);
  const plan = describeRoP2AcquisitionDraw(s.popup, drawContent, 3);
  assert.equal(plan.typeKey, 'item');
  assert.deepEqual(plan.draws.map((d) => d.kind), ['popup-frame', 'icon', 'text', 'text', 'arrow', 'arrow']);
  const icon = plan.draws.find((d) => d.kind === 'icon');
  assert.deepEqual([icon.bank, icon.child, icon.anchor], ['I', 128, 0x12]);
  assert.equal(plan.draws[2].text, item128.name, 'gold subject is the item-128 name');
  assert.equal(plan.draws[2].color, '#e8ad4a');
  assert.equal(plan.draws[3].text, '아이템입수', 'white message t/T_GM[18]');
});

test('F2 host: the adapter paints the item-128 card and a tap dismisses it', () => {
  const s = freshSession();
  grant(s, 128);
  const published = {};
  const calls = [];
  const adapter = createRoP2AcquisitionAdapter({
    publish: (k, v) => { published[k] = v; },
    ctx: {
      globalAlpha: 1,
      save() {}, restore() {},
      fillRect(...a) { calls.push(['fillRect', ...a]); },
      drawImage(img, ...rest) { calls.push(['drawImage', img.tag, ...rest]); },
      fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
    },
    assets: () => ({
      banks: {
        I: { 128: { width: 19, height: 16, tag: 'I128' } },
        GUI: { 13: { width: 13, height: 7, tag: 'G13' }, 14: { width: 5, height: 3, tag: 'G14' } },
      },
    }),
    content: () => drawContent,
    session: { popupState: () => s.popup, popupDismiss: () => s.dismissPopup() },
  });
  adapter.mount();
  const audit = adapter.paint();
  assert.ok(audit, 'paint returns an audit (nothing swallowed)');
  assert.equal(published.rop2AcqError ?? '', '', 'no rop2AcqError published');
  assert.equal(published.rop2Acq, 'open');
  assert.deepEqual(
    calls.find((c) => c[0] === 'drawImage' && c[1] === 'I128'),
    ['drawImage', 'I128', 68, 161],
    'item icon 19x16 centred on (77,169) via anchor 0x12',
  );
  assert.equal(adapter.handlePointer(120, 200), 'dismiss', 'tap dismisses the card');
  assert.equal(s.wait, 'yield', 'dismiss parks on yield (deferred resumption)');
  s.tick(50);
  assert.equal(s.wait, null, 'next frame tick resumes to idle');
});

test('F2 band edges: 199 still carries u8, 200+ stays a silent yield, 0 unchanged', () => {
  const hi = freshSession();
  grant(hi, 199);
  assert.equal(hi.wait, 'popup');
  assert.deepEqual(hi.game.itemSlots, [199]);
  assert.equal(hi.effects.filter((e) => e.type === 'acquire')[0].packed, 199, 'no s8 wrap at the top of the band');
  assert.equal(hi.popup?.itemId, 199);
  const over = freshSession();
  assert.equal(grant(over, 200), 0, 'operand 200: one-frame yield (the @0x3eb4c epilogue)');
  assert.equal(over.wait, 'yield', '>199 parks no popup — a bare yield');
  assert.deepEqual(over.game.itemSlots, [], 'nothing inserted past the cmp #0xc7 bound');
  assert.equal(over.effects.filter((e) => e.type === 'acquire').length, 0, 'no journal entry past the bound');
  assert.equal(over.popup, null, 'no popup past the bound');
  const lo = freshSession();
  grant(lo, 0);
  assert.equal(lo.popup?.itemId, 0, 'id 0 (coin) unchanged');
  assert.equal(lo.effects.filter((e) => e.type === 'acquire')[0].packed, 0);
  const plan = describeRoP2AcquisitionDraw(lo.popup, drawContent, 0);
  assert.equal(plan.draws.find((d) => d.kind === 'icon').child, 0);
});
