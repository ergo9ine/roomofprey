/** S21-19 — the ending's collection save hands off without an acknowledgement.
 *
 * NATIVE EventMgr_setSwitch opcode 70 @0x3a964-0x3a97c = stopSkip +
 * setSwitchEndOn + QuikSave_OnMsgOpen(1); opcode 24 then sets the return byte
 * [em+0x45a] (0x3efc0) and EventMgr_tickEvent @0x3fabc-0x3fad0 installs
 * LoadFrame_setLoadWhat(5) as soon as the queue empties, without consulting
 * saveStep or waiting for a key. QuikSave_Render @0x465e4 runs
 * SysMenu_ProcessSave @0x46514 first: render1 step 3->2, render2 performs the
 * ending-bank write, shows the 완료 message and sets step 1 (0x46560-0x46598),
 * and that same render's EventMgr_Render installs the loader. The completed
 * popup is therefore presented once and the loader takes the next frame.
 *
 * The test extracts and executes the production host functions
 * rop2CollectionQuikSaveOpen / rop2CollectionSaveAdvance /
 * rop2ConsumeMenuHandoff from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';
import { saveFlowSelect, saveFlowTick } from '../src/ui/rop2/secondary.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function extractFunctions(names) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && names.includes(node.id?.name)) {
      if (found.has(node.id.name)) throw new Error(`duplicate ${node.id.name}`);
      found.set(node.id.name, source.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return [...found.values()].join('\n');
}

function makeEnv() {
  const popups = [];
  const scope = {
    rop2RunFxSeen: 0,
    rop2GameStarted: true,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2: { session: { effects: [] } },
    canvas: { dataset: {} },
    saveFlowSelect,
    saveFlowTick,
    publishRoP2SavePopup: (popup) => { popups.push(popup); },
    rop2Host: { saves: { flushCollectionSave: () => true } },
    persistRoP2Profile: () => {},
    saved: 0,
    returned: 0,
    rop2ReturnToMainMenu: () => { scope.returned += 1; scope.rop2CollSaveStep = 0; },
  };
  scope.rop2Host.saves.flushCollectionSave = () => { scope.saved += 1; return true; };
  const code = extractFunctions(['rop2CollectionQuikSaveOpen', 'rop2CollectionSaveAdvance', 'rop2ConsumeMenuHandoff']);
  const factory = new Function('scope', `with (scope) {
    ${code}
    return { rop2CollectionQuikSaveOpen, rop2CollectionSaveAdvance, rop2ConsumeMenuHandoff };
  }`);
  return { scope, popups, fn: factory(scope) };
}

test('S21-19 the completed collection save releases the op24 loadWhat-5 handoff without a key', () => {
  const env = makeEnv();
  env.scope.rop2.session.effects.push({ type: 'quicksavePrompt', mapId: 116 }, { type: 'mapLoad', loadWhat: 5, mapId: 0 });
  assert.equal(env.fn.rop2ConsumeMenuHandoff(), false, 'op70 opens the collection modal');
  assert.equal(env.scope.rop2CollSaveStep, 3, 'QuikSave_OnMsgOpen seeds saveStep 3 (저장중)');
  assert.equal(env.fn.rop2ConsumeMenuHandoff(), false, 'the modal owns the frame while pending');
  env.fn.rop2CollectionSaveAdvance();
  assert.equal(env.scope.rop2CollSaveStep, 2, 'first render: ProcessSave 3->2, no write yet');
  assert.equal(env.scope.saved, 0);
  assert.equal(env.fn.rop2ConsumeMenuHandoff(), false, 'the modal still owns the frame');
  env.fn.rop2CollectionSaveAdvance();
  assert.equal(env.scope.rop2CollSaveStep, 1, 'second render: ending-bank write + 완료 + step 1');
  assert.equal(env.scope.saved, 1);
  assert.equal(env.fn.rop2ConsumeMenuHandoff(), false, 'the completed popup gets its one presentation frame');
  assert.equal(env.scope.returned, 0);
  // The APK's tail does not wait for QuikSave_KeyPressed: the pending op24
  // loadWhat-5 now returns to the main menu with no input.
  assert.equal(env.fn.rop2ConsumeMenuHandoff(), true, 'the op24 handoff runs without an ack');
  assert.equal(env.scope.returned, 1);
  assert.equal(env.scope.rop2CollSaveStep, 0, 'the modal is gone when the loader owns the frame');
});
