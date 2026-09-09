/** S07-V02 (round 4, reproduce-original): A profile detail heading forces
 *  white instead of inheriting the process font pen.
 *
 *  Native libroomofprey2.arm32:
 *   - CharDscMenu_Render @0x2ebd8 -> CharDscMenu_drawText @0x2e90c calls
 *     KeywordMenu_drawTitle @0x2e960 BEFORE its first HF_SetColor(0xffffff) @0x2e968.
 *   - KeywordMenu_drawTitle @0x594e8 has no color setter and inherits the active pen.
 *   - If entering from Title without rendering CharInfo, Title_Render @0x38910
 *     leaves 0x333333 in the global HF pen; the profile heading inherits #333333
 *     and the body is painted white.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { describeRoP2CollectionDraw } from '../src/render/rop2/collection.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const A2 = (f) => path.join(ROOT, 'public', 'assets2', f);

const content = loadRoP2Content(JSON.parse(fs.readFileSync(A2('content.json'), 'utf8')));

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-V02 native words: CharDscMenu_drawText calls KeywordMenu_drawTitle before HF_SetColor(0xffffff)', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // CharDscMenu_drawText @0x2e960 calls KeywordMenu_drawTitle @0x594e8
  assert.equal(branchTarget(bin, 0x2e960), 0x594e8, 'bl KeywordMenu_drawTitle @0x2e960 in CharDscMenu_drawText');
  // CharDscMenu_drawText @0x2e964 sets white (mvn r0, #0xff000000) and calls HF_SetColor @0x52c50
  assert.equal(bin.readUInt32LE(0x2e964), 0xe3e004ff, 'mvn r0, #0xff000000 @0x2e964');
  assert.equal(branchTarget(bin, 0x2e968), 0x52c50, 'bl HF_SetColor @0x2e968 after KeywordMenu_drawTitle');
});

test('S07-V02 unit: describeRoP2CollectionDraw inherits headingColor for profile detail while desc stays white', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'profile',
    detail: { number: 0, title: '휘말림', subject: '프로필 1', body: '평범한 대학생.', sw: 2 },
    headingColor: '#333333',
  });

  const numTitle = plan.draws.find((d) => d.kind === 'num-title');
  assert.ok(numTitle, 'found num-title op');
  assert.equal(numTitle.color, '#333333', 'profile detail num-title inherits headingColor #333333');

  const desc = plan.draws.find((d) => d.kind === 'desc');
  assert.ok(desc, 'found desc op');
  assert.equal(desc.color, '#ffffff', 'profile detail body remains white #ffffff');
});

test('S07-V02 control: ending and keyword detail headings stay white even if headingColor provided', () => {
  const endPlan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'end',
    detail: { number: 0, title: '엔딩 1', subject: '엔딩', body: '탈출 성공.', sw: 1 },
    headingColor: '#333333',
  });
  const endTitle = endPlan.draws.find((d) => d.kind === 'num-title');
  assert.equal(endTitle.color, '#ffffff', 'end detail num-title stays white #ffffff');

  const kwPlan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'keyword',
    detail: { number: 0, title: '열쇠', subject: '아이템', body: '잠긴 문을 연다.', sw: 2 },
    headingColor: '#333333',
  });
  const kwTitle = kwPlan.draws.find((d) => d.kind === 'num-title');
  assert.equal(kwTitle.color, '#ffffff', 'keyword detail num-title stays white #ffffff');
});

test('S07-V02 host integration: unpainted profile detail entry inherits process pen #333333 and publishes white body pen', () => {
  const sharedHfPen = { color: '#333333' }; // Seeded by Title_Render @0x38910
  const drawnTexts = [];
  const mockCtx = {
    canvas: { width: 240, height: 400 },
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    fillRect() {},
    drawImage() {},
    fillText(text, x, y) {
      drawnTexts.push({ text: String(text), x, y, style: this.fillStyle });
    },
    measureText() { return { width: 0 }; },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
  };

  // Seam with Ryu Tae-hyeon (char 0) unlocked and profile 0 unlocked
  const game = {
    mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [],
    collSwitch: new Uint8Array(64),
  };
  game.collSwitch[0] = 2; // profile 0 unlocked (sw = 2)

  const hub = createRoP2CollectionHubAdapter({
    ctx: mockCtx,
    hfPen: sharedHfPen,
    content: () => content,
    session: {
      saveGameState: () => game,
    },
  });

  hub.mount();
  // Fast navigate to profile detail without painting CharInfo:
  hub.handleKey('down'); // row 1: 캐릭터 파일
  hub.handleKey('OK');   // view = 'char'
  hub.handleKey('OK');   // view = 'profile' (character 0)
  hub.handleKey('OK');   // view = 'detail' (profile 0)

  assert.equal(hub.status().view, 'detail', 'hub is in detail view');
  assert.equal(hub.status().detailKind, 'profile', 'detail kind is profile');

  // Paint the profile detail frame
  const painted = hub.paint({ scheduled: true });
  assert.ok(painted, 'profile detail painted');

  // Assert heading inherited #333333
  const headingPrefix = drawnTexts.find((t) => t.text === '01.');
  assert.ok(headingPrefix, 'found heading prefix 01.');
  assert.equal(headingPrefix.style, '#333333', 'heading prefix inherited process pen #333333');

  // The shared HF pen after painting the white body must be updated to #ffffff
  assert.equal(sharedHfPen.color, '#ffffff', 'shared HF pen updated to white (#ffffff) after body paint');
});
