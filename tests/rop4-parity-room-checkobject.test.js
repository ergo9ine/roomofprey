/** Cursor::CheckObject @0x5ea0c against the ARM code (tools/rop-audit/rop4-room-cpu.py
 *  checkobj): random colAni / zone / door object bits, cursor points around the object rects;
 *  the cursor block (event cell, style byte, SetBeforeCursor / ChangeFootCursor cells) after the
 *  call must match src/game/rop4/checkobject4.js byte for byte.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { extendRoP4State, setObjSwitch4, setObjMotion4 } from '../src/game/rop4/state4.js';
import { buildObjectTables4, createObjects4, objectBitsFor4, objectBit4 } from '../src/game/rop4/objstate4.js';
import { checkObject4 } from '../src/game/rop4/checkobject4.js';
import { cursor4FromHex, cursor4ToHex, cw16 } from '../src/game/rop4/cursormove4.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'checkobject-vectors.json'), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
const mapByFile = new Map(mapsJson.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));

const defCache = new Map();
function loadDef(id) {
  if (defCache.has(id)) return defCache.get(id);
  let def = null;
  for (const dir of ['defs', path.join('rest', 'defs')]) {
    const f = path.join(A4, dir, `df${id}_0.json`);
    if (fs.existsSync(f)) {
      def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(f, 'utf8')).payloadB64, 'base64')));
      break;
    }
  }
  defCache.set(id, def);
  return def;
}

test('rop4 parity room checkobject: the cursor hit scan matches the ARM code', () => {
  let steps = 0; const kinds = {};
  for (const c of V.cases) {
    if (c.error) continue;
    const tables = buildObjectTables4(mapByFile.get(c.mapFile));
    const game = {};
    extendRoP4State(game);
    c.bits.showCol.forEach((v, i) => setObjSwitch4(game, 0x38d, objectBit4(c.mapFile, 20, i), v));
    c.bits.motCol.forEach((v, i) => setObjMotion4(game, 0x550, objectBit4(c.mapFile, 20, i), v));
    c.bits.zone.forEach((v, i) => setObjSwitch4(game, 0x1131, objectBit4(c.mapFile, 40, i), v));
    c.bits.doorExist.forEach((v, i) => setObjSwitch4(game, 0x1598, objectBit4(c.mapFile, 10, i), v));
    c.bits.doorState.forEach((v, i) => setObjSwitch4(game, 0x14b6, objectBit4(c.mapFile, 10, i), v));
    const rt = createObjects4({ colAni: tables.colAni, ncolAni: tables.ncolAni, counts: tables.counts, bits: objectBitsFor4(game, c.mapFile) });
    const ctx = { tables, game, mapFile: c.mapFile, rt, defOf: (kind, imgIdx) => loadDef((kind === 1 ? 938 : 1361) + imgIdx) };
    for (const [si, s] of c.steps.entries()) {
      const blk = cursor4FromHex(s.before);
      const r = checkObject4(blk, ctx);
      assert.equal(cursor4ToHex(blk, 0x110), s.after, `scene ${c.scene} step ${si} (${s.x},${s.y})`);
      kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
      steps += 1;
    }
  }
  void cw16;
  assert.ok(steps > 800, `${steps} steps`);
  for (const k of ['gate', 'door', 'colAni', 'zone', 'none']) assert.ok(kinds[k] > 10, `${k} hit ${kinds[k]}x`);
});
