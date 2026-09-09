import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GameSession} from '../src/game/vm.js';
import {ROP1_PACK} from '../src/game/registry.js';
import {createProfile} from '../src/game/profile.js';
import {insertItem,setSwitchChar} from '../src/game/state.js';
import {loadCatalogs,getCharacterProfile,getProfileName} from '../src/resources/catalogs.js';
import {NativeCursorInput,pickUseSlot,transferItemTo} from '../src/game/player-actions.js';
import {describeCursor} from '../src/render/native-cursor.js';

const read=name=>JSON.parse(readFileSync(new URL(`../public/assets/${name}`,import.meta.url),'utf8'));
const mapsJson=read('maps.json'),spritesJson=read('sprites.json'),manifest=read('manifest.json'),catalogs=loadCatalogs(read('catalogs.json'));
const images=new Map(manifest.images.map(image=>[image.id,image])),imageDimensions={};
for(const record of manifest.records){const match=/^mt\/_IMG_M_(\d+)$/.exec(record.name??''),image=images.get(record.imageIds?.[0]);if(match&&image)imageDimensions[Number(match[1])]={w:image.width,h:image.height};}
const characterData={profileOfRow:row=>getCharacterProfile(catalogs,row),profileName:profile=>getProfileName(catalogs,profile)};
function drain(session){
  for(let i=0;i<2000;i++){
    assert.equal(session.error,null);
    if(!session.busy)return;
    if(session.wait==='dialogue')session.advanceDialogue();
    else if(session.wait==='popup')session.dismissPopup();
    else {session.didRender();session.tick();}
  }
  assert.fail('The actual map bytecode did not reach room idle');
}
function room29(){
  // Explicit room fixture. The assertions exercise normal original bytecode,
  // cursor contact and item-menu APIs; this is not an earned-route certificate.
  const session=new GameSession({mapsJson,spritesJson,imageDimensions,characterData,clearCount:1,profile:createProfile({endings:[2,0,0]}),nativeUseData:[-1,-1,-1]});
  assert.equal(insertItem(session.game,41),true);setSwitchChar(session.game,24,1);
  session.loadMap(29);drain(session);assert.equal(session.mapId,29);
  return session;
}
function cursorTypeCondition(session,value){
  return session.evaluateCondition({code:6,operands:Uint8Array.of(value),offset:0},3);
}

test('actual M29 edge contact selects the original foot branch rather than the item hint',()=>{
  const session=room29();session.touchMoveTo(125,140);
  assert.ok(session.nativeCursorInput instanceof NativeCursorInput);
  assert.equal(cursorTypeCondition(session,0),true);
  assert.equal(cursorTypeCondition(session,1),false);
  pickUseSlot(session,0);
  assert.equal(cursorTypeCondition(session,1),true);
  assert.equal(cursorTypeCondition(session,0),false);
  session.touchMoveTo(66,191);
  assert.equal(session.nativeCursorInput.contact.mode,'foot');
  assert.equal(session.nativeCursorInput.contact.edge,2);
  assert.equal(session.game.cursorType,1,'The armed item bank survives the temporary foot cursor');
  assert.equal(cursorTypeCondition(session,2),true);
  assert.equal(cursorTypeCondition(session,0),false);
  assert.equal(cursorTypeCondition(session,1),false);
  const executed=[],execute=session.execute.bind(session);
  session.execute=(frame,ins)=>{executed.push({func:frame.id,opcode:ins.opcode,operands:[...ins.operands]});return execute(frame,ins);};
  assert.equal(session.moveEdge(2),true);drain(session);
  assert.deepEqual(executed,[{func:8,opcode:37,operands:[255,11]},{func:8,opcode:37,operands:[0,12]},{func:8,opcode:39,operands:[13]}]);
  assert.equal(session.mapId,29);
  assert.deepEqual(session.game.itemSlots,[41]);
  assert.deepEqual(session.game.useData,[41,0,0]);
});

test('normal transfer-menu confirmation restores item mode at the same M29 edge',()=>{
  const session=room29();session.touchMoveTo(66,191);
  assert.equal(session.nativeCursorInput.contact.mode,'foot');
  assert.equal(cursorTypeCondition(session,2),true);
  const transfer=transferItemTo(session,session.snapshot(),catalogs,0,24);
  assert.equal(transfer.profile,8);
  assert.equal(session.nativeCursorInput.contact.mode,'item');
  assert.equal(cursorTypeCondition(session,1),true);
  assert.equal(cursorTypeCondition(session,2),false);
  assert.deepEqual(session.game.useData,[41,0,8]);
  session.tick();session.didRender();
  assert.equal(session.nativeCursorInput.contact.mode,'item','The ordinary Process keeps the menu-written item cursor');
  assert.equal(describeCursor(session.snapshot()).mode,'item','The renderer reads the saved contact without recalculating the edge');
  // No subsequent movement/contact refresh: menu confirmation has just
  // changed the actual cursor type while the edge direction remains armed.
  assert.equal(session.moveEdge(2),true);drain(session);
  assert.equal(session.mapId,27);
  assert.deepEqual(session.game.itemSlots,[]);
  assert.deepEqual(session.game.useData,[-1,-1,-1]);
});

test('the temporary foot cursor override is confined to the Pack1 VM',()=>{
  const session=room29();pickUseSlot(session,0);session.touchMoveTo(66,191);
  assert.equal(cursorTypeCondition(session,2),true);
  // Exercise the existing shared-VM discriminator without loading or
  // inspecting any excluded pack's game data.
  session.gamePack={...ROP1_PACK,id:2};
  assert.equal(cursorTypeCondition(session,1),true);
  assert.equal(cursorTypeCondition(session,2),false);
});
