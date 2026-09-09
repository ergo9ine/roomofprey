/**
 * S06-R30-02/S05-V01/S06-V04/S17-01 (pack-1 status-line sweep): a room
 * change, the ending-credits start and a blocked room edge write no
 * port-only sentence into the aria-live #status line in pack 1; packs
 * 2-6 keep theirs.
 *
 * Native (EventMgr_tickEvent 0x39618 -> LoadFrame_setLoadWhat(7),
 * LoadFrame_Process 0x4d6d4 loader 7 -> onMsgLoadMap; LoadFrame_Process
 * 0x4d800 loader 10 -> GameOver_StepLoad 0x3e1b8 + GameOver_Render
 * 0x3eafc; Cursor_doingOkKey 0x309e4 edge branch 0x30a64): none of
 * these paths emits text.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { installHostInputState } from './helpers/host-input-source.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });

function attach(c, names) {
  vm.createContext(c);
  installHostInputState(c);
  for (const name of names) {
    const node = ast.body.map((n) => (n.type === 'ExportNamedDeclaration' ? n.declaration : n))
      .find((n) => n?.type === 'FunctionDeclaration' && n.id.name === name);
    assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), c);
  }
  return c;
}
const noop = () => {};

function fixture(pack) {
  const notices = [];
  const session = { gamePack: { id: pack }, snapshot: () => ({ mapId: 42 }) };
  const c = attach({
    session, request: 1, gate: { isCurrent: (token) => token === 1 },
    GAME_PACK: { id: pack }, ensureTrack: noop, notify: (message) => notices.push(String(message)),
  }, ['processEffects']);
  return { c, session, notices };
}

test('mapLoad writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = fixture(1);
  p1.c.processEffects([{ type: 'mapLoad', mapId: 42, targetMapId: 43 }], 1);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on a room change');

  const p2 = fixture(2);
  p2.c.processEffects([{ type: 'mapLoad', mapId: 42, targetMapId: 43 }], 1);
  assert.deepEqual(p2.notices, ['맵을 이동합니다…'], 'pack 2 still announces the room change');
});

test('credits writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = fixture(1);
  p1.c.processEffects([{ type: 'credits', mapId: 33, gameOverId: 2 }], 1);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on credits start');

  const p2 = fixture(2);
  p2.c.processEffects([{ type: 'credits', mapId: 33, gameOverId: 2 }], 1);
  assert.deepEqual(p2.notices, ['엔딩 크레딧을 표시합니다.'], 'pack 2 still announces credits');
});

test('edgeBlocked writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = fixture(1);
  p1.c.processEffects([{ type: 'edgeBlocked', mapId: 42, edge: 1 }], 1);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on a blocked edge');

  const p2 = fixture(2);
  p2.c.processEffects([{ type: 'edgeBlocked', mapId: 42, edge: 1 }], 1);
  assert.deepEqual(p2.notices, ['그 쪽으로는 갈 수 없습니다.'], 'pack 2 still announces the blocked edge');
});
