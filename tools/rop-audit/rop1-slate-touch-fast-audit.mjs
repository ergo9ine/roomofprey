#!/usr/bin/env node

// Personally reviewed original APK/ARM input vs actual mounted slate controls.
// Original dimensions, controlled raster/layout/clock, no CPU/browser execution.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
import { parse } from 'espree';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readPack1ApkMember, readPack1Dex } from './rop1-opening-resource-fast-audit.mjs';
import { readMiniLifecycleContract, createDexBridgeFactory } from './rop1-mini-lifecycle-fast-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { HOST_NAMES, ENTRY, loadMiniExitModules, createMiniExitDomFactory, createMiniExitHost } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';

const HERE=dirname(fileURLToPath(import.meta.url)),ROOTS=new Set();
const sha=x=>createHash('sha256').update(x).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const CAUSES=Object.freeze({drag:'P1-SLATE-EXTRA-DRAG',edge:'P1-SLATE-TOUCH-EDGE',preload:'P1-SLATE-PRELOAD-HEIGHT',
  adapter:'P1-SLATE-COORDINATE-FLOOR',queue:'P1-LOCK-TOUCH-RENDER-QUEUE'});
export const VFS_SHA='5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b';
export const GROUP_SHA='cbbc2b72fd5c707ef50542b7ffc401ea513ac5fe8bb2b52e67f551a876b62920';

export function readSlateGeometry(vfs){
  assert.equal(sha(vfs),VFS_SHA,'Unreviewed original VFS');let p=0,index=0,record;const seen=new Set();
  while(p<vfs.length){assert.ok(p+8<=vfs.length);const hash=vfs.readUInt32LE(p),size=vfs.readUInt32LE(p+4);
    assert.ok(size>0&&p+8+size<=vfs.length);assert.ok(!seen.has(hash));seen.add(hash);
    if(hash===0x997ce7b7)record={index,hash,payload_offset:p+8,size};p+=8+size;index++;
  }
  assert.equal(index,522);assert.equal(p,vfs.length);assert.deepEqual(record,{index:27,hash:0x997ce7b7,payload_offset:105382,size:30600});
  let nameHash=5381;for(const c of Buffer.from('i/_IMG_M_3'))nameHash=(Math.imul(nameHash,33)+c)>>>0;assert.equal(nameHash,record.hash);
  const bytes=vfs.subarray(record.payload_offset,record.payload_offset+record.size);assert.equal(sha(bytes),GROUP_SHA);
  assert.equal(bytes.readUInt32LE(),9);p=4;const children=[];
  for(let i=0;i<9;i++){assert.ok(p+4<=bytes.length);const size=bytes.readUInt32LE(p);p+=4;assert.ok(size>=6&&p+size<=bytes.length);
    const b=bytes.subarray(p,p+size),type=b[0],palette=b[1],w=b.readInt16LE(2),h=b.readInt16LE(4),depth=type&15;
    assert.ok([4,8,20].includes(type)&&palette>0&&palette<=2**depth);assert.ok(w>0&&h>0&&w<=240&&h<=400);
    assert.equal(size,6+2*palette+Math.ceil(w*depth/8)*h);
    children.push({index:i,offset:p,size,type,palette,w,h,sha256:sha(b)});p+=size;
  }
  assert.equal(p,bytes.length);const base=children[2],layers=[3,5,7].map(i=>children[i]);
  return {vfs_sha256:sha(vfs),records:index,record:{...record,sha256:sha(bytes)},children,
    base:{x:(240-base.w)>>1,y:(400-base.h)>>1,w:base.w,h:base.h},
    layers:layers.map(l=>({w:l.w,h:l.h})),limits:layers.map(l=>({x:base.w-l.w,y:base.h-l.w}))};
}

export function readSlateTouchContract(bytes){
  const n=readReviewedNative(bytes),w=a=>n.read(a,4).readUInt32LE();
  const branch=(a,t)=>{const v=w(a);assert.equal((v>>>25)&7,5);assert.equal((a+8+((v&0xffffff)<<8>>6))>>>0,t);};
  for(const [a,t]of [[0x653bc,0x2ec74],[0x2eca0,0x2eb20],[0x2ec54,0x56964],[0x5699c,0x4d980],[0x569a8,0x4d9a8],
    [0x530b8,0x52c20],[0x530c0,0x533f0],[0x530e8,0x5317c],[0x531d4,0x4db3c],[0x534c0,0x4db3c],
    [0x53570,0x4db3c],[0x5357c,0x5364c],[0x53758,0x5308c],[0x53094,0x4df48],[0x54d90,0x4e014],
    [0x54da0,0x5503c],[0x5503c,0x53040],[0x4dccc,0x4db3c],[0x558b0,0x55ecc],[0x56020,0x55964],
    [0x5622c,0x56474],[0x56484,0x3f4dc],[0x55f98,0x3f178],[0x55fb8,0x3f178],[0x55fd4,0x3f178],
    [0x54c24,0x54234],[0x3f4b0,0x3f1e0],[0x3f4c0,0x40d18]])branch(a,t);
  for(const [a,v]of [[0x56964,0xe3500013],[0x5696c,0xe3500014],[0x56974,0xe3500002],[0x5697c,0xe3500003],
    [0x56980,0x112fff1e],[0x4e15c,0xe3520000],[0x4e164,0xe8bd8070],[0x3f170,0xe1d000f4],
    [0x3f180,0xe1d000f2],[0x53184,0xe3a0a007],[0x531c8,0xe2833087],[0x531cc,0xe2822002],
    [0x534b8,0xe282200b],[0x53568,0xe2822014],[0x52cd0,0xca000009],[0x52cf4,0xa3a00001]])
    assert.equal(w(a),v,`ARM @${a.toString(16)}`);
  const nameAddress=(0x766b0+w(0x564fc))>>>0;assert.equal(n.read(nameAddress,11).toString('ascii'),'i/_IMG_M_3\0');
  const spans=[[0x56964,0x48],[0x65380,0x54],[0x2ec10,0x48],[0x2ec74,0x30],[0x4e140,0x9c],[0x4e0c8,0x58],
    [0x4db3c,0x3c],[0x4dc94,0x70],[0x52c20,0x1d8],[0x53040,0xb8],[0x5317c,0x7c],[0x5349c,0x60],
    [0x5354c,0x4c],[0x5364c,0x110],[0x533f0,0x5c],[0x55ecc,0x158],[0x55964,0x38],[0x3f140,0x48],
    [0x56474,0x30],[0x6840c,0x34],[0x40d18,0x50],[0x3f1e0,0xb0],[0x3f454,0xb0],[0x54c20,0x18]];
  return {native_sha256:n.sha256,name_address:nameAddress,resource_name:'i/_IMG_M_3',
    move_event:'active non-IME onHandleEvent handles19/20/2/3 only;21 returns without changing the pending point',
    geometry:'inclusive base/selector/cancel bounds; center uses real layer width and height; initial y limit uses WIDTH',
    reviewed:spans.map(([address,size])=>({address,size,sha256:sha(n.read(address,size))}))};
}

const inside=(x,y,r)=>x>=r.x&&y>=r.y&&x<=r.x+r.w&&y<=r.y+r.h;
export function nativeSlateHit(g,x,y){
  assert.ok(Number.isInteger(x)&&x>=0&&x<240&&Number.isInteger(y)&&y>=0&&y<400);
  if(inside(x,y,g.base)){for(let i=0;i<3;i++)if(inside(x,y,{x:g.base.x+2+9*i,y:g.base.y+135,w:7,h:7}))return {kind:'select',layer:i};
    return {kind:'move'};}
  return inside(x,y,{x:188,y:368,w:50,h:30})?{kind:'cancel'}:null;
}
export function nativeSlatePosition(g,layer,x,y){
  assert.ok(Number.isInteger(layer)&&layer>=0&&layer<3);assert.ok(Number.isInteger(x)&&Number.isInteger(y));
  const l=g.layers[layer],limit=g.limits[layer];return {x:Math.max(0,Math.min(limit.x,x-g.base.x-(l.w>>1))),
    y:Math.max(0,Math.min(limit.y,y-g.base.y-(l.h>>1)))};
}
export class NativeSlateTouch {
  constructor(g){this.g=g;this.positions=g.limits.map(l=>({...l}));this.selectedLayer=0;this.pending=null;this.result=null;}
  event(type,x,y){assert.ok([19,20,21].includes(type));assert.ok(Number.isInteger(x)&&x>0&&x<240&&Number.isInteger(y)&&y>=0&&y<400);
    if(type!==19||this.result||this.pending)return false;this.pending={x,y};return true;}
  render(){if(!this.pending||this.result)return;const p=this.pending;this.pending=null;const hit=nativeSlateHit(this.g,p.x,p.y);
    if(hit?.kind==='select')this.selectedLayer=hit.layer;
    else if(hit?.kind==='move')this.positions[this.selectedLayer]=nativeSlatePosition(this.g,this.selectedLayer,p.x,p.y);
    else if(hit?.kind==='cancel')this.result='return';
  }
  snapshot(){return {positions:this.positions.map(p=>({...p})),selectedLayer:this.selectedLayer,popup:-1,result:this.result};}
}

export function auditSlateGeometry(g,web){
  const hit={checked:0,differences:0,by_expected:{},examples:[]},position={checked:0,differences:0,examples:[]};
  for(let y=0;y<400;y++)for(let x=0;x<240;x++){
    const expected=nativeSlateHit(g,x,y),actual=web.slateHitFromPoint(x,y);hit.checked++;
    if(!same(expected,actual)){hit.differences++;const k=expected?.kind??'outside';hit.by_expected[k]=(hit.by_expected[k]??0)+1;
      if(hit.examples.length<8)hit.examples.push({x,y,expected,actual});}
    if(inside(x,y,g.base))for(let layer=0;layer<3;layer++){
      const expected=nativeSlatePosition(g,layer,x,y),l=g.layers[layer],actual=web.slateAbsolutePos({touchX:x,touchY:y,layerW:l.w,layerH:l.h,limit:g.limits[layer]});
      position.checked++;if(!same(expected,actual)){position.differences++;if(position.examples.length<8)position.examples.push({x,y,layer,expected,actual});}
    }
  }return {hit,position};
}

export function extractSlatePointAdapter(source){
  const names=['pointFromFrameEvent','nativeLogicalCoordinate'],found={},walk=node=>{if(!node||typeof node!=='object')return;
    if(node.type==='FunctionDeclaration'&&names.includes(node.id?.name)){assert.ok(!found[node.id.name],'Review changed frame adapter');found[node.id.name]=source.slice(...node.range);}
    for(const value of Object.values(node))if(Array.isArray(value))value.forEach(walk);else if(value&&typeof value==='object')walk(value);
  };walk(parse(source,{ecmaVersion:'latest',sourceType:'module',range:true}));
  for(const name of names)assert.ok(found[name],name==='pointFromFrameEvent'?'Review changed frame adapter':`Review changed ${name} adapter`);
  // The real Pack1 ID3 mount enables nativeKeyRender, so pointFromFrameEvent
  // uses the product's nativeLogicalCoordinate (truncate + clamp), never an
  // identity stand-in. Bind the extracted functions themselves.
  const fn=vm.runInNewContext(`${found.nativeLogicalCoordinate}\n${found.pointFromFrameEvent}\npointFromFrameEvent`,
    {frame:{getBoundingClientRect:()=>({left:0,top:0,width:240,height:400})},WALL_LOGICAL_W:240,WALL_LOGICAL_H:400,pack1NativeTouchCoordinates:true});
  return {source_lf_sha256:sha(found.pointFromFrameEvent.replace(/\r\n/g,'\n')),
    coordinate_helper_lf_sha256:sha(found.nativeLogicalCoordinate.replace(/\r\n/g,'\n')),point:(x,y)=>fn({clientX:x,clientY:y})};
}
export function auditSlateAdapter(g,web,adapter){
  const out={checked:0,differences:0,by_axis:{x:0,y:0,both:0},examples:[]};
  for(let y=0;y<400;y++)for(let x=0;x<240;x++)if(nativeSlateHit(g,x,y)?.kind==='move')for(let layer=0;layer<3;layer++){
    const p=adapter.point(x,y),l=g.layers[layer],expected=nativeSlatePosition(g,layer,x,y);
    const actual=web.slateAbsolutePos({touchX:p.x,touchY:p.y,layerW:l.w,layerH:l.h,limit:g.limits[layer]});out.checked++;
    if(!same(expected,actual)){out.differences++;const axis=expected.x!==actual.x?(expected.y!==actual.y?'both':'x'):'y';out.by_axis[axis]++;
      if(out.examples.length<8)out.examples.push({x,y,layer,converted:{x:p.x,y:p.y},expected,actual});}
  }return out;
}

export async function replaySlateTouch(root,host,m,dex,g){
  if(!m.presentation)m.presentation=await import(pathToFileURL(resolve(root,'src/packs/rop1/presentation/render/native-presentation.js')).href);
  const rows=[],createDom=createMiniExitDomFactory(root),createBridge=createDexBridgeFactory(dex);
  const kids=g.children.map(c=>({url:`audit-slate://${c.index}`}));
  // Raster bytes are a transparent fixture. Only dimensions come from the APK;
  // this executes the actual async loader but makes NO image fidelity claim.
  const imageDims=new Map(g.children.map(c=>[kids[c.index].url,{w:c.w,h:c.h}]));
  const rasterSources=new Map(g.children.map(c=>[kids[c.index].url,{w:c.w,h:c.h,data:new Uint8ClampedArray(c.w*c.h*4)}]));
  // Read the port's real limit function, not the APK oracle. Approved ROP1-B44
  // (S14-02) deliberately subtracts each piece HEIGHT for the y limit, whereas
  // the original MiniGame_Initialize subtracts its width. Keep both sides and
  // report the approved difference instead of replacing either one.
  const portLimits=m.mini.slateLimitsFromAssets(m.mini.slateChildDims(m.assets.groupChildren(m.manifest,'i/_IMG_M_3')));
  const approvedLimits=g.layers.map(l=>({x:g.base.w-l.w,y:g.base.h-l.h}));
  assert.deepEqual(portLimits,approvedLimits,'Port slate limits must keep Approved ROP1-B44');
  const portGeometry={...g,limits:portLimits.map(l=>({...l}))};
  const b44={marker:'Approved ROP1-B44 (S14-02)',doc:'docs/rop1-original-bug-fixes.md',
    native_limits:g.limits.map(l=>({...l})),port_limits:portLimits.map(l=>({...l})),
    y_delta:portLimits.map((l,i)=>l.y-g.limits[i].y)};
  // The only permitted model difference is the approved B44 y limit: an APK
  // clamp at its width-based limit versus the port clamp at its height-based
  // limit. Anything else would be an unrelated state divergence.
  const b44Delta=(port,native)=>{if(same(port,native))return null;
    assert.equal(port.selectedLayer,native.selectedLayer);assert.equal(port.popup,native.popup);assert.equal(port.result,native.result);
    const changed=[];port.positions.forEach((p,i)=>{assert.equal(p.x,native.positions[i].x);
      if(p.y!==native.positions[i].y){assert.equal(native.positions[i].y,g.limits[i].y);
        assert.ok(p.y>=native.positions[i].y&&p.y<=portLimits[i].y);
        changed.push({layer:i,native_y:native.positions[i].y,port_y:p.y});}
    });return changed;};
  const run=async(name,category,layer,artState,plan)=>{
    const env=createDom({imageDims,rasterSources,preserveImageDraw:true});
    const origCreate=env.dom.document.createElement.bind(env.dom.document);
    env.dom.document.createElement=tag=>{const el=origCreate(tag);if(tag==='canvas'){const ctx=el.getContext('2d'),origGet=ctx.getImageData.bind(ctx);ctx.getImageData=(x,y,w,h)=>!el._drawnSrc?ctx.createImageData(w||el.width,h||el.height):origGet(x,y,w,h);}return el;};
    let h;
    try{
      h=createMiniExitHost(host,m,env,3,{nativeRgb565Presentation: false,beforeMount:c=>{c.childItems=name=>name==='i/_IMG_M_3'?kids:[];}});
      h.click('확인');h.advance(50);const frame=h.walk(e=>e.tagName==='CANVAS'&&e.className.split(' ').includes('mg-slate'))[0];assert.ok(frame);
      // The shared exit fixture permits only full-surface writes. Slate's
      // real composition writes a 120x146 rectangle at (60,127), so observe
      // that operation locally before resolving its async transparent art.
      const targetCanvas=m.presentation?.native565RasterCanvas?.(frame)??frame;
      frame._lastPut=null;
      const targetCtx=targetCanvas.getContext('2d');
      targetCtx.putImageData=(pixels,x=0,y=0)=>{
        if(x===g.base.x&&y===g.base.y){
          assert.equal(pixels.width,g.base.w);assert.equal(pixels.height,g.base.h);
          assert.equal(pixels.data.length,g.base.w*g.base.h*4);
          frame._lastPut=new Uint8ClampedArray(pixels.data);
        }
      };
      if(targetCanvas!==frame)frame.getContext('2d').putImageData=()=>{};
      targetCtx.getImageData=(x,y,width,height)=>{
        assert.equal(x,0);assert.equal(y,0);assert.equal(width,240);assert.equal(height,400);
        return targetCtx.createImageData(width,height);
      };
      const n=new NativeSlateTouch(portGeometry),apk=new NativeSlateTouch(g),bridge=createBridge();
      assert.deepEqual(h.mounted.session.limits,portLimits,'mounted session uses the real port slateLimits');
      const settle=async()=>{env.dom.flushImages();await new Promise(resolve=>setImmediate(resolve));
        assert.equal(frame._lastPut?.length,g.base.w*g.base.h*4,'actual async slate art must be ready');};
      if(artState==='ready')await settle();else assert.equal(frame._lastPut,null);
      const nativeEvent=(type,x,y)=>{const port=n.event(type,x,y),original=apk.event(type,x,y);
        assert.equal(port,original,'Approved B44 limits must not change input acceptance');return port;};
      const nativeRender=()=>{n.render();apk.render();};
      if(layer!==0){h.click(`네모 ${layer+1}`);nativeEvent(19,g.base.x+5+9*layer,g.base.y+138);nativeRender();h.advance(50);}
      const base=h.now(),row={name,category,layer,art_state:artState,inputs:[],observations:[],frame_ticks:0};
      const sample=label=>{const s=h.mounted.session.snapshot();const actual={positions:s.positions,selectedLayer:s.selectedLayer,popup:s.popup,result:s.result?.outcome??null};
        const expected=n.snapshot(),native_expected=apk.snapshot();
        const v={label,at_ms:h.now()-base,expected,native_expected,b44_delta:b44Delta(expected,native_expected),actual,
          equal:same(expected,actual)};row.observations.push(v);return v;};
      const input=(type,x,y)=>{frame.dispatchEvent({type,pointerId:7,bubbles:true,clientX:x,clientY:y});
        const action={pointerdown:0,pointermove:2,pointerup:1,pointercancel:3}[type];assert.notEqual(action,undefined);
        const beforeEvents=bridge.native.length;bridge.touch(action,{pointers:[{id:0,x,y}]});
        const delivered=bridge.native.slice(beforeEvents);assert.ok(delivered.length<=1,'One reviewed event emits at most one native touch');
        let ev=null,accepted=false;
        if(delivered.length){ev=delivered[0];assert.equal(ev.name,'touch');
          const want=action===0?19:action===2?21:20;assert.deepEqual(ev.args,[want,x,y,0]);
          accepted=nativeEvent(...ev.args.slice(0,3));}
        row.inputs.push({type,x,y,at_ms:h.now()-base,event:ev,delivered:delivered.length,native_accepted:accepted,
          web_positions:h.mounted.session.snapshot().positions,native_positions:n.snapshot().positions});};
      const tick=label=>{assert.equal(h.pending(),h.mounted.session.result?0:1);h.advance(50);nativeRender();row.frame_ticks++;return sample(label);};
      const tap=(x,y,label)=>{input('pointerdown',x,y);input('pointerup',x,y);return tick(label);};
      sample('initial');await plan({input,tick,tap,sample,settle,wait:ms=>h.advance(ms,{mini:false})});
      row.final=sample('final');row.mismatches=row.observations.filter(x=>!x.equal).length;row.equal=row.mismatches===0;
      row.bridge_calls=bridge.native;row.host_resolves=h.resolves;rows.push(row);
    }finally{try{h?.close();}finally{env.restore();}}
  };
  for(const layer of [0,1,2]){
    for(const [i,p]of [[80,150],[120,200],[170,240],[60,127]].entries())await run(`tap-${layer}-${i}`,'control',layer,'ready',a=>a.tap(...p,'tap'));
    for(const [i,p]of [[123,180],[120,201],[123,201],[120,230]].entries())await run(`adapter-${layer}-${i}`,'adapter',layer,'ready',a=>a.tap(...p,'integer-frame-tap'));
    const edges=[[180,180],[100,273],[180,273],[69,265],[78,265],[87,265],[65,269],[74,269],[83,269],[238,380],[200,398],[238,398]];
    for(const [i,p]of edges.entries())await run(`edge-${layer}-${i}`,'edge',layer,'ready',a=>{a.tap(120,180,'seed');a.tap(...p,'edge');});
    for(const start of ['inside','outside'])for(const end of ['pointerup','pointercancel'])await run(`drag-${layer}-${start}-${end}`,'drag',layer,'ready',a=>{
      a.input('pointerdown',...(start==='inside'?[120,180]:[30,80]));a.tick('down');
      for(const [i,p]of [[100,180],[160,230],[30,80],[230,390]].entries()){a.input('pointermove',...p);a.tick(`move-${i}`);}
      a.input(end,230,390);a.tick('release');a.input('pointermove',120,200);a.tick('move-after-release');
    });
    await run(`move-only-${layer}`,'control',layer,'ready',a=>{a.input('pointermove',100,180);a.tick('move-without-down');});
    for(const mode of ['positions','select-then-position'])await run(`burst-${layer}-${mode}`,'queue',layer,'ready',a=>{
      a.wait(1);a.input('pointerdown',...(mode==='positions'?[100,180]:[65+9*((layer+1)%3),265]));a.wait(7);a.input('pointerup',100,180);
      a.wait(8);a.input('pointerdown',160,230);a.wait(7);a.input('pointerup',160,230);a.tick('both-before-first-render');a.tick('settled');
    });
    for(const [i,p]of [[120,180],[100,200]].entries())await run(`preload-${layer}-${i}`,'preload',layer,'pending',async a=>{
      a.tap(...p,'before-art');await a.settle();a.sample('after-art');a.tick('settled-art');a.tap(...p,'retap-after-art');
    });
    for(const [i,p]of [[200,380],[10,10],[180,274]].entries())await run(`other-control-${layer}-${i}`,'control',layer,'ready',a=>a.tap(...p,'outside-or-cancel'));
  }
  return {rows,approved:{b44},dom_shim_lf_sha256:createDom.shim_sha256};
}

export function classifySlate(geometry,rows){
  const different=rows.filter(r=>!r.equal),additional=[],previously_reported=[];
  if(geometry.hit.differences||different.some(r=>r.category==='edge'))additional.push(CAUSES.edge);
  if(different.some(r=>r.category==='drag'))additional.push(CAUSES.drag);
  if(different.some(r=>r.category==='preload'))additional.push(CAUSES.preload);
  if((geometry.adapter?.differences??0)>0||different.some(r=>r.category==='adapter'))additional.push(CAUSES.adapter);
  if(different.some(r=>r.category==='queue'))previously_reported.push(CAUSES.queue);
  return {additional,previously_reported,review_required:geometry.position.differences>0||different.some(r=>r.category==='control')};
}
function fingerprint(root){return JSON.parse(execFileSync(process.execPath,[resolve(HERE,'source-fingerprint.mjs'),'--root',root,'--pack','1'],
  {encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024}));}
export async function runSlateTouchAudit(root,{measureSource=true}={}){
  root=resolve(root);if(ROOTS.has(root))throw new Error('Use a fresh process for the same root; ESM cache');ROOTS.add(root);
  const start=performance.now(),names=['rop1-slate-touch-fast-audit.mjs','rop1-mini-lifecycle-fast-audit.mjs','rop1-opening-resource-fast-audit.mjs',
    'rop1-clock-lifecycle-fast-audit.mjs','rop1-steam-clock-fast-audit.mjs','rop1-mini-exit-fast-audit.mjs','rop1-minigame-fast-audit.mjs',
    'rop1-input-fast-audit.mjs','rop1-audio-fast-audit.mjs','rop1-room-effects-fast-audit.mjs','rop1-vm-boundaries-fast-audit.mjs',
    'rop1-npc-fast-audit.mjs','rop1-dialogue-choice-fast-audit.mjs','rop1-cursor-fast-audit.mjs','rop1-checkpoint-fast-audit.mjs',
    'rop1-room-visibility-fast-audit.mjs','source-fingerprint.mjs'];
  const hashes=names.map(n=>sha(readFileSync(resolve(HERE,n)))),before=measureSource?fingerprint(root):null;
  const apk=readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')),dex=readPack1Dex(apk),guest=readPack1ApkMember(apk,'assets/guest/libroomofprey1.arm32');
  assert.deepEqual(guest,readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  const native=readSlateTouchContract(guest),bridge=readMiniLifecycleContract(guest,readPack1ApkMember(apk,'lib/arm64-v8a/libmidas_bridge.so'));
  const geometry=readSlateGeometry(readPack1ApkMember(apk,'assets/data.vfs.mp3')),m=await loadMiniExitModules(root);
  m.presentation=await import(pathToFileURL(resolve(root,'src/packs/rop1/presentation/render/native-presentation.js')).href);
  const web=await import(pathToFileURL(resolve(root,'src/packs/rop1/domain/minigames/slate.js')).href),corpus=readVmCorpus(root,m),e=ENTRY[3];
  assert.deepEqual(corpus.sites.find(s=>s.opcode===19&&s.operands[0]===3),{map:e.map,chunk:e.chunk,offset:e.offset,opcode:19,operands:[3]});
  const children=m.assets.groupChildren(m.manifest,'i/_IMG_M_3');assert.deepEqual(children.map(c=>[c.width,c.height]),geometry.children.map(c=>[c.w,c.h]));
  for(let i=0;i<9;i++)assert.equal(children[i].occurrences.find(o=>o.recordName==='i/_IMG_M_3').sourceSha256,geometry.children[i].sha256);
  const host=extractHostFunctions(readRop1HostSources(root),HOST_NAMES),rules=auditSlateGeometry(geometry,web);
  const adapter=extractSlatePointAdapter(readFileSync(resolve(root,'src/packs/rop1/presentation/minigames/view.js'),'utf8'));rules.adapter=auditSlateAdapter(geometry,web,adapter);
  const playback=await replaySlateTouch(root,host,m,dex,geometry),after=measureSource?fingerprint(root):null,rows=playback.rows;
  const unchanged=names.every((n,i)=>sha(readFileSync(resolve(HERE,n)))===hashes[i])&&sha(readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')))===sha(apk);
  const sealed=Boolean(before&&after&&before.fingerprint===after.fingerprint&&unchanged),causes=classifySlate(rules,rows);
  const summary={mounted_traces:rows.length,different_traces:rows.filter(r=>!r.equal).length,frame_ticks:rows.reduce((s,r)=>s+r.frame_ticks,0),
    observed_samples:rows.reduce((s,r)=>s+r.observations.length,0),different_samples:rows.reduce((s,r)=>s+r.mismatches,0),
    categories:Object.fromEntries([...new Set(rows.map(r=>r.category))].map(c=>{const a=rows.filter(r=>r.category===c);return [c,{rows:a.length,differences:a.filter(r=>!r.equal).length}];}))};
  const differs=rules.hit.differences+rules.position.differences+rules.adapter.differences+summary.different_traces>0;
  return {schema_version:1,pack:1,audit_kind:'slate-apk-input-delivery-touch-bounds-and-preload-dimensions',
    status:!sealed?'INCOMPLETE':causes.review_required?'REVIEW_REQUIRED':differs?'DIFFERENCES_FOUND':'CHECKED_DOMAINS_MATCH',full_pack_parity:'NOT_PROVEN',
    source_before:before,source_after:after,tools_unchanged:unchanged,tool_sha256:Object.fromEntries(names.map((n,i)=>[n,hashes[i]])),
    apk_sha256:sha(apk),native,bridge,geometry,host_function_lf_sha256:host.hashes_lf,frame_adapter_lf_sha256:adapter.source_lf_sha256,
    census:{maps:corpus.maps,raw_map_digest:corpus.raw_map_digest,entry:e},rules,summary,causes,...playback,
    not_checked:['No native CPU/Android/browser/physical-device execution, actual OS scheduling, CSS hit-testing, final pixels/sound or fresh-game whole route; full_pack_parity stays NOT_PROVEN',
      'Original image dimensions and resource identities are APK/VFS-bound; transparent raster buffers, layout, Android/GL/JNI and clock are explicit doubles, not visual fidelity proof',
      'Logical integer240x400 geometry is a finite coordinate census; mounted frame coordinates use the real adapter at supplied1:1 dimensions; no complete DPR/fractional/multitouch audit',
      'Native MOVE21 is ignored on the reviewed active non-IME path; callbacks/Render are supplied atomic steps, not a measured physical gesture cadence',
      'Original C0/item43 use/map22F20 opcode19 are unchanged; starting room and inventory are supplied rather than earned by full story play',
      'Mounted positions/selection/popups/results are earned by view inputs; selection setup and initial instructions acknowledgement are paired controls, not full Android startup',
      'Pending-art input is explicitly supplied before resolving the actual load promises; occurrence and duration on real connections are not measured',
      'First pending coordinate before Render is the previously reported shared touch rule, not another new bug; key-repeat/latch, art rendering and success reachability are outside this tool',
      'Frame counts exclude setup and art callbacks; checkpoints may repeat observations, and mismatches are not separate bugs or a completion percentage'],
    duration_ms:Math.round(performance.now()-start)};
}

async function main(){let root=process.cwd(),output;const seen=new Set(),args=process.argv.slice(2);for(let i=0;i<args.length;i++){
  const key=args[i];if(!['--root','--output'].includes(key)||seen.has(key)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Usage: --root PATH --output NEW.json');
  seen.add(key);const value=args[++i];if(key==='--root')root=value;else output=value;}
  if(output&&existsSync(output))throw new Error('Refusing to overwrite existing evidence');const r=await runSlateTouchAudit(root);
  if(output)writeFileSync(output,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(output?{output,status:r.status,rules:r.rules,summary:r.summary,causes:r.causes,duration_ms:r.duration_ms}:r,null,2));
  process.exitCode=r.status==='CHECKED_DOMAINS_MATCH'?0:r.status==='DIFFERENCES_FOUND'?1:2;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack);process.exitCode=2;});
