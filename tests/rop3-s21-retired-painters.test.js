/** [P3-S21-13] Retired bag/collection painters never write after the handoff.
 *
 *  Native: GameFrame_loadRes @0x50e28-@0x50e38 loads i/MGR_QUICK synchronously
 *  before the game frame is installed; QuickMenu_CLR closes through
 *  GameFrame_SetElementFunc (@0x897fc family) so no deferred bag completion
 *  exists. CollMain_OnMsgOpen @0x8e088 loads its resources before
 *  MainFrame_ElementAt @0x8e0f0 installs the element, and
 *  CollMain_KeyPressed @0x8f140-@0x8f14c frees them then hands off to
 *  StartMenu_OnMsgOpen(0). The browser's image promises are the only window:
 *  the production boot painters therefore re-check the live owner after every
 *  await and before ANY canvas write.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const source = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function freshQ() {
  return {
    bag: Array.from({ length: 16 }, (_, i) => (i === 0 ? 3 : -1)),
    state: 1, sel: 0, cur0: 0, count4: 1, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0,
    cursorItem: -1, cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
}

test('QuickMenu painter: a retired leaf writes no canvas op (isCurrent false after the cold load)', async () => {
  const { boot, renderer } = await bootPack3();
  const paint = (isCurrent) => boot.paintQuickMenu({
    q: freshQ(), snapshot: null, nt: false,
    text: () => '', itemName: () => '', itemDsc: () => '',
    charAt: () => -1, charName: () => '', charJob: () => '',
    isCurrent,
  });
  renderer.ops.length = 0;
  const stale = await paint(() => false);
  assert.equal(stale.retired, true, 'the painter reports the retired frame');
  assert.equal(renderer.ops.length, 0, 'CLR during the first i/MGR_QUICK/i/MGR_I load leaves the restored room untouched');
  const live = await paint(() => true);
  assert.ok(!live.retired);
  assert.ok(renderer.ops.length > 0, 'the live bag still paints its real frame');
});

test('collection painter: a retired page writes no canvas op (collection closed / view changed)', async () => {
  const { boot, renderer } = await bootPack3();
  const describe = () => [['GameMenu_drawBg']]; // forces the out-of-game background/page paint
  const text = () => '';
  renderer.ops.length = 0;
  const stale = await boot.paintCollectionFrame({ describe, text, isCurrent: () => false });
  assert.equal(stale.retired, true);
  assert.equal(renderer.ops.length, 0, 'Back during the first i/MGR_MAP_F/common-art load leaves StartMenu untouched');
  const live = await boot.paintCollectionFrame({ describe, text, isCurrent: () => true });
  assert.ok(!live.retired);
  assert.ok(renderer.ops.length > 0, 'the live collection still paints');
});

test('host wiring: bag leaf identity and collection view generation gate every paint', () => {
  assert.match(source, /isCurrent: \(\) => rop3Shell\.leaf === leaf && leaf\.kind === 'item' && leaf\.qm === q/,
    'the bag painter owns the live leaf');
  assert.match(source, /const gen = cs\.gen \| 0;/,
    'a collection paint captures its view generation');
  assert.match(source, /isCurrent: \(\) => rop3Shell\.collection === cs && \(cs\.gen \| 0\) === gen/,
    'closing or changing the collection view retires the paint');
  assert.match(source, /cs\.gen = \(cs\.gen \| 0\) \+ 1;/,
    'rop3CollSetView advances the generation');
});
