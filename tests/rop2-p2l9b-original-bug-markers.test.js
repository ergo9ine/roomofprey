/** P2L9-MRK-01 / P2L9-MRK-02: restore ORIGINAL-BUG markers dropped by integration:
 *   - P2-S07-R4-02: Collection_Render @0x7467c leaves unselected row 2 grey (0x4c4c4c) in HF pen.
 *   - P2-S18-09: MiniGame_SetElementFunc @0x67d40 installs GameFrame notify pair.
 *   - P2-S02-R2-V01: op48 map-title banner (case 0x30 @0x3ec18 -> GameFrame_loadTitleImg @0x442fc)
 *     is an active EventMgr owner with sound-only notify pair @0x5c01c/@0x5bfe8.
 *
 *  Native libroomofprey2.arm32:
 *   - Collection_Render @0x7467c / ResReQ_Render @0x74cf8
 *   - MiniGame_SetElementFunc @0x67d40 -> MainFrame_ElementAt @0x5b980
 *   - EventMgr_onFunctions @0x3ec18 / EventMgr_OnMsgEvent @0x39b9c
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { timedHost } from './helpers/rop2-s13-r4-host.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('P2L9-MRK-01 / P2L9-MRK-02 native ELF words: Collection_Render leaves 0x4c4c4c, MiniGame_SetElementFunc installs GameFrame notify pair, and EventMgr_OnMsgEvent installs SM pair', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // Collection_Render @0x7467c HF_SetColor and literal 0x4c4c4c @0x7490c
  assert.equal(bin.readUInt32LE(0x7490c), 0x004c4c4c, 'Collection_Render literal @0x7490c == 0x4c4c4c');
  assert.equal(branchTarget(bin, 0x7467c), 0x52c50, 'bl HF_SetColor @0x7467c');
  assert.equal(branchTarget(bin, 0x74cf8), 0x55188, 'bl HF_DrawTextAnchorH2 @0x74cf8 (Saved body before pen reset)');
  assert.equal(branchTarget(bin, 0x74d2c), 0x52c50, 'bl HF_SetColor @0x74d2c (white reset after body)');

  // MiniGame_SetElementFunc @0x67d40 -> bl MainFrame_ElementAt @0x5b980
  assert.equal(branchTarget(bin, 0x67d88), 0x5b980, 'MiniGame_SetElementFunc @0x67d88 bl MainFrame_ElementAt');
  // GameFrame_HideNotify @0x43158 -> SM_StopSound @0x714f4, PlaytimePause @0x42f98, TimerPause @0x430c0
  assert.equal(branchTarget(bin, 0x4315c), 0x714f4, 'GameFrame_HideNotify bl SM_StopSound');
  assert.equal(branchTarget(bin, 0x43164), 0x42f98, 'GameFrame_HideNotify bl PlaytimePause');
  assert.equal(branchTarget(bin, 0x43170), 0x430c0, 'GameFrame_HideNotify b TimerPause');

  // EventMgr_onFunctions case 0x30 @0x3ec18 -> bl GameFrame_loadTitleImg @0x442fc
  assert.equal(branchTarget(bin, 0x3ec24), 0x442fc, 'EventMgr_onFunctions @0x3ec24 bl GameFrame_loadTitleImg');
  // EventMgr_OnMsgEvent @0x39b9c -> bl MainFrame_ElementAt @0x5b980
  assert.equal(branchTarget(bin, 0x39bec), 0x5b980, 'EventMgr_OnMsgEvent @0x39bec bl MainFrame_ElementAt');
});

test('P2L9-MRK-01 / P2L9-MRK-02 markers: collection-hub.js and app.js contain restored ORIGINAL-BUG markers', () => {
  const hubSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop2', 'host', 'collection-hub.js'), 'utf8');
  assert.match(
    hubSrc,
    /\/\/\s*ORIGINAL-BUG\s+P2-S07-R4-02:\s*Collection_Render\s+@0x7467c\s+leaves\s+unselected\s+row\s+2\s+grey\s+\(0x4c4c4c\)\s+in\s+process\s+HF\s+pen\s+for\s+unrendered\s+ResReQ\s+Saved\s+body/,
    'collection-hub.js must carry ORIGINAL-BUG P2-S07-R4-02 marker',
  );

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(
    appSrc,
    /\/\/\s*ORIGINAL-BUG\s+P2-S18-09:\s*MiniGame_SetElementFunc\s+@0x67d40\s+installs\s+the\s+sound-only\s+GameFrame\s+Hide\/Show\s+notify\s+pair;\s+the\s+timed\s+ctx\s+deadline\s+keeps\s+running\s+while\s+hidden/,
    'app.js must carry ORIGINAL-BUG P2-S18-09 marker',
  );

  assert.match(
    appSrc,
    /\/\/\s*ORIGINAL-BUG\s+P2-S02-R2-V01:\s*the\s+op48\s+map-title\s+banner\s+\(wait==='title',\s*EventMgr_onFunctions\s+case\s+0x30\s+@0x3ec18\s+->\s+GameFrame_loadTitleImg\s+@0x442fc\)\s+is\s+an\s+ACTIVE\s+EventMgr\s+owner\s+too:\s*EventMgr_OnMsgEvent\s+@0x39b9c\s+installs\s+the\s+sound-only\s+MainFrame_GameHideNotifySM\s+@0x5c01c\s+\/\s+GameShowNotifySM\s+@0x5bfe8\s+pair,\s+so\s+neither\s+the\s+inherited\s+chapter\s+clock\s+\(GameFrame_getCurRemainTime\s+@0x43058\s+keeps\s+subtracting\s+wall\s+time\)\s+nor\s+GameFrame_PlaytimePause\s+@0x42f98\s+pauses\s+while\s+an\s+op48\s+banner\s+is\s+up\.\s*Charge\s+the\s+hidden\s+interval\s+exactly\s+like\s+every\s+other\s+EventMgr\s+wait\./,
    'app.js must carry ORIGINAL-BUG P2-S02-R2-V01 marker',
  );
});

test('P2L9-MRK-01 production path: Collection hub paint publishes grey #4c4c4c to shared hfPen', () => {
  const hfPen = { color: '#ffffff' };
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, fillRect() {}, fillText() {}, drawImage() {},
    measureText: () => ({ width: 0 }),
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {},
  };
  const content = {
    chars: [{ id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
    charById: new Map([[0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }]]),
    profiles: [{ id: 0, char: 0, subject: '신분', body: '경찰관이다.' }],
    profileById: new Map([[0, { id: 0, char: 0, subject: '신분', body: '경찰관이다.' }]]),
    keywords: [{ id: 0, category: 0, subject: '강성중', dsc: '강성중' }],
    keywordById: new Map([[0, { id: 0, category: 0, subject: '강성중', dsc: '강성중' }]]),
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `엔딩 ${id + 1}`, outline: `엔딩 ${id + 1}`, dsc: `설명 ${id + 1}` })),
    textBanks: {
      't/T_MAINM': {
        entries: {
          0: '처음부터', 1: '이어하기', 2: '옵션', 3: '컬렉션',
          13: '컬렉션', 16: '등장인물', 17: '키워드', 18: '엔딩', 36: '저장했습니다.',
        },
      },
    },
  };
  const hostCtx = {
    ctx,
    canvas,
    hfPen,
    content: () => content,
    session: { game: { charListUp: [] }, snapshot: () => ({}) },
    assets: () => ({ banks: {}, sprites: {} }),
    publish() {},
  };
  const hub = createRoP2CollectionHubAdapter(hostCtx);
  hub.mount();
  hub.paint();
  assert.equal(hfPen.color, '#4c4c4c', 'Collection paint must leave #4c4c4c in hfPen.color');
});

test('P2L9-MRK-01 production path: timed minigame keeps accruing clockMs across hide/show', async () => {
  const e = timedHost({ start: 5000, head: 10000 });
  e.frame();
  assert.equal(e.state.timer.startMs, 5000);
  e.h.onHide();
  e.now = 9000;
  e.h.onShow();
  await e.h.sandbox.rop2FrameOwnerOnce(9000);
  assert.equal(e.h.getMini().clockMs, 9000, 'hidden interval must accrue onto minigame clockMs');
  assert.equal(e.state.timer.paused, false, 'ctx timer is not paused by GameFrame_HideNotify');
});
