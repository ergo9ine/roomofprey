/** Pack-4 native pins of the collection wiring (tests/rop4-parity-collection-wiring.test.js rests on these words): the instruction words of
 *  libroomofprey4.arm32 (text file offset == address) for the current-room cells [_cGVar+4] / [_cGVar+6], the ending replay's context byte
 *  [_cGVar+0xf] and the replay's end (op 27's [evmgr+0xb9] -> ChangeFrame(3, 6)). A re-derivation from a different binary fails loudly. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ELF = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const bin = fs.readFileSync(ELF);
const word = (a) => bin.readUInt32LE(a);

const WORDS = [
  // the current room: Map::LoadSceneInfo @0xab44c stores the s8 header byte [5] into [_cGVar+4] (strh) - the MiniMap / Keyword frames read it
  [0xab488, 0xe1d120d5, 'Map::LoadSceneInfo ldrsb r2,[r1,#5]: the scene header entry byte, SIGNED'],
  [0xab48c, 0xe1c320b4, 'Map::LoadSceneInfo strh r2,[r3,#4]: [_cGVar+4] = the current room'],
  // [_cGVar+4] / [_cGVar+6] come back from a save (FS_LoadDGameData) and clear on a new game (FS_InitDGameData); [+6] has ONE in-game writer
  [0x8d9b4, 0xe1c500b4, 'FS_LoadDGameData strh r0,[r5,#4]'],
  [0x8d9c4, 0xe5c53006, 'FS_LoadDGameData strb r3,[r5,#6]'],
  [0x8f91c, 0xe5c64006, 'FS_InitDGameData strb r4,[r6,#6]'],
  [0x8f934, 0xe1c640b4, 'FS_InitDGameData strh r4,[r6,#4]'],
  [0x88f3c, 0xe5c42006, 'EventMgr::RunEpBuyEvent strb r2,[r4,#6]: [_cGVar+6] := [evmgr+0x7b4], the retired purchase popup only'],
  // the ending replay: CollectDetail::onReleasedComponent comp 13 (caller 8, not in a game) @0x54308-0x5431c
  [0x54314, 0xe1c320b2, 'CollectDetail comp 13: strh r2,[r3,#2] -> [_cGVar+2] = the ending scene'],
  [0x54318, 0xe5c3400f, 'CollectDetail comp 13: strb r4(1),[r3,#0xf] -> [_cGVar+0xf] = 1'],
  [0x5431c, 0xeb010e29, 'CollectDetail comp 13: bl GameImpl::ChangeFrame(2, 2) = the GameFrame'],
  // the readers of the context byte
  [0xa7bb4, 0xe5d4300f, 'Scene::ObjectAutoSet ldrb r3,[r4,#0xf]'],
  [0xa7bbc, 0x0a000000, 'Scene::ObjectAutoSet beq: the object / situ loaders run only with the byte 0'],
  [0x8bc80, 0xe5d3000f, 'EventMgr::onCondition case 4: ldrb r0,[r3,#0xf]'],
  [0x8043c, 0xe5d4300f, 'EventMgr::GotoCharacterMenu ldrb r3,[r4,#0xf]'],
  [0x9730c, 0xe5d6700f, 'GameFrame::SelectMenu ldrb r7,[r6,#0xf]: the side bar arms lock while the byte is set'],
  // the end of the replay: EventMgr::CurScrCheck @0x88e20 / TickEvent @0x8948c: [evmgr+0xb9] (op 27) -> ChangeFrame(3, 6), [_cGVar+0xf] := 0
  [0x88e70, 0xe5d530b9, 'EventMgr::CurScrCheck ldrb r3,[r5,#0xb9]'],
  [0x88e88, 0xe3a01006, 'EventMgr::CurScrCheck mov r1,#6 (ChangeFrame idx)'],
  [0x88e8c, 0xe5c3200f, 'EventMgr::CurScrCheck strb r2(0),[r3,#0xf]: the context byte clears'],
  [0x88e94, 0xea003b4b, 'EventMgr::CurScrCheck b GameImpl::ChangeFrame(3, 6)'],
  [0x8948c, 0xe5d420b9, 'EventMgr::TickEvent ldrb r2,[r4,#0xb9]'],
];

test('collection wiring: the native instruction words the page-side seams rest on', () => {
  for (const [addr, expected, what] of WORDS) assert.equal(word(addr), expected, `${what} @0x${addr.toString(16)}`);
});

test('the op 27 effect of the VM names the same flag byte the replay end reads', async () => {
  const { RoP4GameSession } = await import('../src/game/rop4/vm-rop4.js');
  assert.equal(typeof RoP4GameSession, 'function');
  const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'game', 'rop4', 'vm-rop4.js'), 'utf8');
  assert.match(src, /flagByte: 0xb9, via: 'StopSound'/, 'op 27 -> [evmgr+0xb9]');
});
