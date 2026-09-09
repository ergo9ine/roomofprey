/** The collection / notebook frames in the LIVE front-end runtime (src/ui/rop4/frontend.js + collect-device.js): the shipped frame objects are
 *  created instead of ExternalFrame placeholders, every art / image they draw is preloaded, the device seams read and write the front-end
 *  device's Common lanes, and a session hub -> keyword -> detail -> profile -> back is driven through the mirror zones (the page's own input
 *  path) and painted through the 565 draw-list painter (child: null single images included). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { createFrontEnd } from '../src/ui/rop4/frontend.js';
import { createCollectServices } from '../src/ui/rop4/collect-device.js';
import { createRoP4Device } from '../src/ui/rop4/device.js';
import { mirrorEntries } from '../src/ui/rop4/frontmount.js';
import { encodeCp949 } from '../src/resources/rop4/cp949enc.js';
import { saveRoP4Profile, loadRoP4Profile } from '../src/game/rop4/save4.js';
import { encodeCommon4, emptyCommonLanes4 } from '../src/game/rop4/common4.js';

const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', p), 'utf8'));

async function session() {
  const content = await fetchJson('assets4/content.json');
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } };
  const lanes = emptyCommonLanes4();
  lanes.charMirror[0] = 0b01_01_00_00; // characters 0 and 1 collected
  lanes.keyword[0] = 0b01_10_01_10; // keywords 0..3: new, read, new, read
  lanes.profile[0] = 0b01_10_01_00; // profiles 0..2: new, read, new
  saveRoP4Profile(storage, { options: loadRoP4Profile(storage).options, endings: new Array(11).fill(0), common: encodeCommon4(lanes) });
  const device = createRoP4Device({ storage, content, encode: (s) => encodeCp949(s) });
  device.fs.loadCommonDGameData();
  const services = createCollectServices({ device, content });
  const fe = await createFrontEnd({ fetchJson, root: 'assets4', services });
  return { fe, device, storage, content };
}

const tick = (fe, n = 1) => { for (let i = 0; i < n; i += 1) fe.tick(); };
function tapLabel(fe, label, n = 1) {
  const e = mirrorEntries(fe.frame).filter((z) => z.label === label)[0];
  assert.ok(e, `a ${label} zone on ${fe.frameName} (${mirrorEntries(fe.frame).map((z) => z.label).join(', ')})`);
  const x = e.rect.x + (e.rect.w >> 1);
  const y = e.rect.y + (e.rect.h >> 1);
  fe.pointer('press', x, y); tick(fe, 2); fe.pointer('release', x, y);
  tick(fe, n);
}

test('the collection frames are the shipped frame objects (no ExternalFrame), every art of them preloaded', async () => {
  const { fe } = await session();
  assert.deepEqual(fe.missing, [], 'nothing the frames draw is missing from the preload');
  fe.start(0);
  tick(fe, 6);
  assert.equal(fe.frameName, 'MenuFrame');
  for (const [id, name] of [[4, 'CharMenu'], [5, 'ProfileBase'], [6, 'CollectDetail'], [7, 'Keyword'], [8, 'ColEnd'], [9, 'Mission']]) {
    fe.host.cGVar.fc = 7; // CollectDetail reads its caller from cGVar[0xc]
    const f = fe.host.factories[id](fe.host, id);
    assert.equal(f.constructor.name, name, `frame ${id}`);
  }
});

test('hub -> keyword -> cell -> detail -> next entry -> back -> close, driven through the mirror zones and painted', async () => {
  const { fe, device } = await session();
  const rgba = new Uint8ClampedArray(400 * 240 * 4);
  fe.start(0);
  tick(fe, 6);
  fe.host.changeFrame(2, 4);
  tick(fe, 60);
  assert.equal(fe.frameName, 'CharMenu');
  fe.paint(rgba);
  tapLabel(fe, '키워드', 30);
  assert.equal(fe.frameName, 'Keyword', 'comp 5 of the hub is ChangeFrame(5, 7)');
  fe.paint(rgba);
  tapLabel(fe, '항목 2', 4);
  tapLabel(fe, '항목 2', 30);
  assert.equal(fe.frameName, 'CollectDetail', 'the selected cell tapped again opens the detail (ChangeFrame(2, 6))');
  fe.paint(rgba);
  assert.equal(device.lanes.keyword[0], 0b01_10_01_10, 'keyword 1 was already read: the bank is unchanged');
  tapLabel(fe, '다음 항목', 4);
  assert.equal(fe.frame.caller(), 7);
  fe.paint(rgba);
  tapLabel(fe, '돌아가기', 30);
  assert.equal(fe.frameName, 'Keyword', 'the back zone is ReturnFrame onto the keyword list');
  tapLabel(fe, '프로필', 60);
  assert.equal(fe.frameName, 'CharMenu', 'comp 4 of the keyword frame is ChangeFrame(5, 4): SetSecondState onto the hub (frame 4)');
  tapLabel(fe, '프로필', 80);
  assert.equal(fe.frameName, 'ProfileBase', 'the hub profile button (comp 9) slides the paper out, then ChangeFrame(2, 5)');
  fe.paint(rgba);
  tapLabel(fe, '프로필 1', 4);
  tapLabel(fe, '프로필 1', 30);
  assert.equal(fe.frameName, 'CollectDetail', 'a profile cell tapped twice opens its detail (caller 5)');
  assert.equal(fe.host.cGVar.fc, 5);
  assert.equal(device.lanes.profile[0], 0b10_10_01_00, 'profile 0 is read now: the cell wrote 1 (@0xc3f74), the detail page marks it 2 (SetSwitchProfile(id, 2) @0x53f50)');
  tapLabel(fe, '닫기', 30);
  assert.equal(fe.frameName, 'MenuFrame', 'close is TopState (4, 2): back on the bottom frame');
});

test('FS_SaveCommonDGameData persists the lanes the frames wrote; a seen mark alone never touches the file', async () => {
  const { fe, device, storage } = await session();
  const before = JSON.stringify(loadRoP4Profile(storage).common);
  fe.start(0);
  tick(fe, 6);
  fe.host.game.setSwitchKeyword(4, 2); // keyword 4: locked -> read (GameData::SetSwitchKeyword @0x90494)
  assert.equal(JSON.stringify(loadRoP4Profile(storage).common), before, 'a seen mark alone is an in-memory write');
  fe.host.fs.saveCommonDGameData();
  assert.notEqual(JSON.stringify(loadRoP4Profile(storage).common), before, 'the Common record was rewritten from the lanes');
});
