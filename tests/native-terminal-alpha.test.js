import test from 'node:test';
import assert from 'node:assert/strict';
import { stageAndCommitTerminalPlan } from '../src/ui/native-terminal-compositor.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { gameOverPlan, paintGameOverPlan } from '../src/render/native-gameover.js';

// Deterministic tiny pixel doubles; the production facade and alpha blend run.
function setup(run) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const writes = [], draws = [], presented = [];
  const stage = { width:240, height:400 };
  const ctx = { canvas:stage, globalAlpha:1,
    fillRect() {},
    getImageData(x,y,w,h) {
      const data = new Uint8ClampedArray(w*h*4);
      for (let i=3;i<data.length;i+=4) data[i]=255;
      return {data,width:w,height:h};
    },
    putImageData(image,x,y) { writes.push({data:[...image.data],x,y}); },
    drawImage(source,...at) { draws.push({source,at,alpha:this.globalAlpha}); },
  };
  stage.getContext = () => ctx;
  const image = {width:1,height:1,getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray([255,255,255,255])})})};
  const renderer = {ctx:{globalAlpha:0.7,drawImage:(...args)=>presented.push(args)},font:null};
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>stage}});
  try { run({image,renderer,ctx,writes,draws,presented}); }
  finally {
    if (previous) Object.defineProperty(globalThis,'document',previous);
    else delete globalThis.document;
  }
}

test('terminal facade honors native alpha on its private frame before one visible commit',()=>setup(({image,renderer,writes,draws,presented})=>{
  const status=stageAndCommitTerminalPlan(renderer,{},null,
    facade=>facade.drawAnchored(image,5,6,9,128/255,true),()=>true);
  assert.equal(status,'painted');
  assert.deepEqual(writes,[{data:[120,124,120,255],x:5,y:6}]);
  assert.equal(draws.length,0);
  assert.equal(presented.length,1);
  assert.equal(renderer.ctx.globalAlpha,0.7);
}));

test('real flower plan reaches the staged native blend, not Canvas source-over',()=>setup(({image,renderer,writes,draws,presented})=>{
  const controller=createNativeGameOver({kind:1,rec0MaxFrames:36});
  const first=controller.step('first-frame');
  const plan=gameOverPlan(first.display);
  const assets={rem0:Array.from({length:8},()=>image)};
  assert.equal(stageAndCommitTerminalPlan(renderer,assets,plan,paintGameOverPlan,()=>true),'painted');
  assert.equal(writes.length,1);
  assert.deepEqual(writes[0].data,[0,4,0,255]);
  assert.equal(draws.length,0);
  assert.equal(presented.length,1);
}));

for (const [alpha,nativeAlpha] of [[0.5,false],[1,true]]) {
  test(`ordinary or opaque terminal art retains its existing path: ${alpha}/${nativeAlpha}`,()=>setup(({image,renderer,writes,draws,presented})=>{
    assert.equal(stageAndCommitTerminalPlan(renderer,{},null,
      facade=>facade.drawAnchored(image,5,6,9,alpha,nativeAlpha),()=>true),'painted');
    assert.equal(writes.length,0); assert.equal(draws.length,1);
    assert.equal(draws[0].alpha,alpha); assert.equal(presented.length,1);
  }));
}

test('native read failure and stale ownership never publish a partial private frame',()=>setup(({image,renderer,presented})=>{
  const broken={...image,getContext(){throw new Error('unavailable raster');}};
  assert.equal(stageAndCommitTerminalPlan(renderer,{},null,
    facade=>facade.drawAnchored(broken,5,6,9,0.5,true),()=>true),'failed');
  assert.equal(presented.length,0);
  let checks=0;
  assert.equal(stageAndCommitTerminalPlan(renderer,{},null,
    facade=>facade.drawAnchored(image,5,6,9,0.5,true),()=>++checks===1),'stale');
  assert.equal(presented.length,0);
}));
