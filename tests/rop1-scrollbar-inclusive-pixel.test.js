import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { paintScrollbar, paintNativeMenu } from '../src/render/native-menu.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

// Original CharSelMenu first Render at153405: both arrows are RGB56519017.
// Independent literal inclusive spans; no call to the product arrow generator.
const rows = [
  [114,177,177],[115,177,177],[116,176,178],[117,176,178],
  [118,175,179],[119,175,179],[120,175,179],
  [216,175,179],[217,175,179],[218,175,179],[219,176,178],
  [220,176,178],[221,177,177],[222,177,177],
];
const arrow = new Set(rows.flatMap(([y,x0,x1]) => Array.from({length:x1-x0+1},(_,i)=>y*240+x0+i)));
assert.equal(arrow.size,46);
const bar = { x:175,y:117,len:88,totalPages:2,currentPage:1 };
function background(ctx) { ctx.fillStyle='rgb(230,230,230)';ctx.fillRect(0,0,240,400); }
function different(ctx,page=1) {
  const pixels=ctx.getImageData(0,0,240,400).data;let count=0;
  for(let p=0;p<96000;p++) {
    const x=p%240,y=Math.floor(p/240),track=x>=176&&x<=178&&y>=124&&y<212;
    const thumb=track&&y>=124+44*(page-1)&&y<168+44*(page-1);
    const expected=arrow.has(p)?19017:thumb?21130:track?65535:59196;
    const word=((pixels[4*p]>>3)<<11)|((pixels[4*p+1]>>2)<<5)|(pixels[4*p+2]>>3);
    if(word!==expected)count++;
    assert.equal(pixels[4*p+3],255);
  }
  return count;
}

test('Pack1 scrollbar includes zero-length arrow tips and endpoints at exact RGB565; legacy stays unchanged',()=>{
  const env=createSoftwareCanvas(process.cwd());
  try {
    for(const page of [1,2]) for(const nativeInclusiveLines of [false,true]) {
      const ctx=env.createCanvas(240,400).getContext('2d');background(ctx);
      paintScrollbar(ctx,{...bar,currentPage:page},{nativeInclusiveLines});
      assert.equal(different(ctx,page),nativeInclusiveLines?0:24);
    }
  } finally { env.restore(); }
});

const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
const node=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='commitMenuComposition');
const pointCommit=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='commitSecondaryRenderPoint');
assert.ok(node);
assert.ok(pointCommit);
test('actual menu commit activates inclusive scrollbar only for Pack1 and rejects stale paint',()=>{
  const env=createSoftwareCanvas(process.cwd());
  try {
    for(const pack of [1,2,3,4,5,6]) {
      const ctx=env.createCanvas(240,400).getContext('2d'),live={open:true,epoch:7,rev:3,tab:0};
      const c={GAME_PACK:{id:pack},nativeTitleReturnOwnsInput:()=>false,gate:{isCurrent:t=>t===8},
        nativeMenu:{snapshot:()=>live},menuAcquireGen:2,menuAcquireQueue:[],secondary:null,
        menuPaintIdentity:{epoch:7,rev:2,seq:0},stampMenuPaintIdentity(){},
        paintNativeMenu,renderer:{ctx,present(){},drawSpriteParts(){background(ctx);},drawAnchored(){}},
        itemMenuRenderPoint: () => null, charSelRenderPoint: () => null,
        notify(error){throw Error(error);}};
      vm.createContext(c);vm.runInContext(source.slice(...node.range)+'\n'+source.slice(...pointCommit.range),c);
      const assets={noteImages:[],noteParts:Array(81).fill({}),rmni:Array(10).fill({}),rmnt:[{}],rpt1:Array(10).fill({})};
      const prepared={...live,acquireGen:2,acquireHead:null,secondary:null,assets,
        ops:{tab:0,draws:[{op:'scrollbar',...bar},{op:'cancel',child:9,x:240,y:400,anchor:0x24}]}};
      assert.equal(c.commitMenuComposition(prepared,8),'painted');
      assert.equal(different(ctx),pack===1?0:24,`pack${pack}`);
      const before=Buffer.from(ctx.getImageData(0,0,240,400).data);live.rev++;
      assert.equal(c.commitMenuComposition(prepared,8),'stale');
      assert.deepEqual(Buffer.from(ctx.getImageData(0,0,240,400).data),before);
    }
  } finally { env.restore(); }
});
