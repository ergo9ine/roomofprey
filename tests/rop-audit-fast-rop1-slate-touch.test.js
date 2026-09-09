import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'espree';
import { readSlateGeometry, readSlateTouchContract, nativeSlateHit, nativeSlatePosition, NativeSlateTouch,
  auditSlateGeometry, extractSlatePointAdapter, auditSlateAdapter, replaySlateTouch, classifySlate, runSlateTouchAudit, CAUSES, VFS_SHA, GROUP_SHA }
  from '../tools/rop-audit/rop1-slate-touch-fast-audit.mjs';
import { readPack1ApkMember, readPack1Dex } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { createMiniExitDomFactory, loadMiniExitModules, HOST_NAMES } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root=resolve(import.meta.dirname,'..'),tool=resolve(root,'tools/rop-audit/rop1-slate-touch-fast-audit.mjs');
const apk=readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')),vfs=readPack1ApkMember(apk,'assets/data.vfs.mp3');
const result=await runSlateTouchAudit(root,{measureSource:false}),g=result.geometry;
const row=name=>{const r=result.rows.find(x=>x.name===name);assert.ok(r);return r;};
const observation=(r,label)=>{const o=r.observations.find(x=>x.label===label);assert.ok(o);return o;};

test('unsealed execution remains incomplete and same-root ESM reuse is refused',async()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  await assert.rejects(runSlateTouchAudit(root),/fresh process.*ESM/);
});

test('APK VFS and slate group are independently byte-bound before consulting port metadata',()=>{
  assert.equal(vfs.length,3871981);assert.equal(g.vfs_sha256,VFS_SHA);assert.equal(g.records,522);
  assert.deepEqual(g.record,{index:27,hash:0x997ce7b7,payload_offset:105382,size:30600,sha256:GROUP_SHA});
  assert.deepEqual(readSlateGeometry(vfs),g);
});

test('unreviewed APK/VFS bytes and member paths are refused without extraction',()=>{
  assert.throws(()=>readPack1ApkMember(apk,'assets/../data.vfs.mp3'),/Unreviewed APK member/);
  const bad=Buffer.from(vfs);bad[105390]^=1;assert.throws(()=>readSlateGeometry(bad),/Unreviewed original VFS/);
  assert.throws(()=>readSlateGeometry(vfs.subarray(0,-1)),/Unreviewed original VFS/);
});

test('all nine original dimensions include unequal layer widths and heights',()=>{
  assert.deepEqual(g.children.map(c=>[c.w,c.h]),[[7,7],[7,7],[120,146],[43,24],[43,24],[51,49],[51,49],[97,94],[97,94]]);
  assert.deepEqual(g.layers,[{w:43,h:24},{w:51,h:49},{w:97,h:94}]);
  assert.equal(g.children[0].offset,8);assert.equal(g.children.at(-1).offset+g.children.at(-1).size,g.record.size);
  assert.ok(g.children.every(c=>/^[a-f0-9]{64}$/.test(c.sha256)));
});

test('original initialization centers the picture and uses layer WIDTH for both limits',()=>{
  assert.deepEqual(g.base,{x:60,y:127,w:120,h:146});
  assert.deepEqual(g.limits,[{x:77,y:103},{x:69,y:95},{x:23,y:49}]);
  const n=new NativeSlateTouch(g);assert.deepEqual(n.positions,g.limits);assert.equal(n.selectedLayer,0);
  n.positions[0].x=0;assert.equal(g.limits[0].x,77);
});

test('native input dispatch, inclusive comparisons, loader and geometry calls are binary-bound',()=>{
  const b=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')),c=readSlateTouchContract(b);
  assert.equal(c.reviewed.length,24);assert.equal(c.resource_name,'i/_IMG_M_3');assert.match(c.move_event,/21 returns/);
  assert.match(c.geometry,/real layer width and height/);b[500]^=1;assert.throws(()=>readSlateTouchContract(b),/Unreviewed native binary/);
});

test('picture and selector right/bottom edges are included in the original',()=>{
  for(const [x,y]of [[60,127],[180,127],[60,273],[180,273]])assert.deepEqual(nativeSlateHit(g,x,y),{kind:'move'});
  for(let i=0;i<3;i++)for(const [dx,dy]of [[0,0],[7,0],[0,7],[7,7]])
    assert.deepEqual(nativeSlateHit(g,62+9*i+dx,262+dy),{kind:'select',layer:i});
  assert.deepEqual(nativeSlateHit(g,70,265),{kind:'move'});assert.equal(nativeSlateHit(g,181,200),null);
});

test('cancel has inclusive bounds, separate from picture and selector priority',()=>{
  for(const [x,y]of [[188,368],[238,368],[188,398],[238,398]])assert.deepEqual(nativeSlateHit(g,x,y),{kind:'cancel'});
  for(const [x,y]of [[187,380],[239,380],[200,367],[200,399]])assert.equal(nativeSlateHit(g,x,y),null);
});

test('absolute touch centers use actual heights, independently of the width-based y limits',()=>{
  assert.deepEqual([0,1,2].map(i=>nativeSlatePosition(g,i,120,180)),[{x:39,y:41},{x:35,y:29},{x:12,y:6}]);
  for(let i=0;i<3;i++){assert.deepEqual(nativeSlatePosition(g,i,0,0),{x:0,y:0});assert.deepEqual(nativeSlatePosition(g,i,239,399),g.limits[i]);}
});

test('native helpers reject unreviewed coordinates, layers and event types',()=>{
  for(const p of [[-1,5],[240,5],[5,-1],[5,400],[1.5,50]])assert.throws(()=>nativeSlateHit(g,...p));
  assert.throws(()=>nativeSlatePosition(g,3,100,180));assert.throws(()=>nativeSlatePosition(g,0,100.5,180));
  const n=new NativeSlateTouch(g);assert.throws(()=>n.event(22,100,180));assert.throws(()=>n.event(19,0,180));
});

test('DOWN waits for Render; UP/CANCEL do not clear the stored slate point',()=>{
  const n=new NativeSlateTouch(g),before=n.snapshot();assert.equal(n.event(19,120,180),true);
  assert.deepEqual(n.snapshot(),before);assert.equal(n.event(20,120,180),false);assert.deepEqual(n.pending,{x:120,y:180});
  n.render();assert.deepEqual(n.positions[0],{x:39,y:41});assert.equal(n.pending,null);
});

test('MOVE21 neither replaces a pending point nor moves an already rendered layer',()=>{
  const n=new NativeSlateTouch(g);n.event(19,120,180);assert.equal(n.event(21,160,230),false);
  n.render();const before=n.snapshot();n.event(21,30,80);n.render();assert.deepEqual(n.snapshot(),before);
  n.event(20,30,80);n.event(21,160,230);n.render();assert.deepEqual(n.snapshot(),before);
});

test('only the first positive-x DOWN before Render is kept; next frame accepts a new tap',()=>{
  const n=new NativeSlateTouch(g);n.event(19,100,180);n.event(20,100,180);assert.equal(n.event(19,160,230),false);
  n.render();assert.deepEqual(n.positions[0],{x:19,y:41});assert.equal(n.event(19,160,230),true);n.render();
  assert.deepEqual(n.positions[0],{x:77,y:91});
});

test('selection never moves the selected layer and cancel returns without a success flag',()=>{
  const n=new NativeSlateTouch(g),before=n.snapshot().positions;n.event(19,74,265);n.render();
  assert.equal(n.selectedLayer,1);assert.deepEqual(n.positions,before);n.event(19,238,398);n.render();assert.equal(n.result,'return');
  assert.equal(n.event(19,100,180),false);
});

test('geometry scans the complete logical screen and all original picture center points',()=>{
  assert.equal(result.rules.hit.checked,240*400);assert.equal(result.rules.position.checked,121*147*3);
  assert.equal(result.rules.position.differences,0);assert.equal(result.rules.hit.differences,
    Object.values(result.rules.hit.by_expected).reduce((s,n)=>s+n,0));
  for(const e of result.rules.hit.examples)assert.notDeepEqual(e.expected,e.actual);
});

test('independent matching geometry produces no differences and a shifted center is detected',()=>{
  const correct={slateHitFromPoint:(x,y)=>nativeSlateHit(g,x,y),slateAbsolutePos:({touchX,touchY,layerW})=>
    nativeSlatePosition(g,g.layers.findIndex(l=>l.w===layerW),touchX,touchY)};
  const equal=auditSlateGeometry(g,correct);assert.equal(equal.hit.differences,0);assert.equal(equal.position.differences,0);
  const bad=auditSlateGeometry(g,{...correct,slateAbsolutePos:a=>({...correct.slateAbsolutePos(a),x:-1})});
  assert.equal(bad.position.differences,53361);assert.equal(classifySlate(bad,[]).review_required,true);
});

test('all96 mounted input plans have unique identities and separate observation accounting',()=>{
  assert.equal(result.rows.length,96);assert.equal(new Set(result.rows.map(r=>r.name)).size,96);
  assert.deepEqual(Object.fromEntries(Object.entries(result.summary.categories).map(([k,v])=>[k,v.rows])),{control:24,adapter:12,edge:36,drag:12,queue:6,preload:6});
  assert.equal(result.summary.frame_ticks,222);assert.equal(result.summary.observed_samples,420);
  for(const r of result.rows){assert.equal(r.equal,r.mismatches===0);assert.equal(r.mismatches,r.observations.filter(o=>!o.equal).length);}
});

test('approved ROP1-B44 keeps the real port limits while the APK oracle stays explicit',()=>{
  const b44=result.approved.b44;
  assert.equal(b44.marker,'Approved ROP1-B44 (S14-02)');assert.equal(b44.doc,'docs/rop1-original-bug-fixes.md');
  assert.deepEqual(b44.native_limits,g.limits);assert.deepEqual(b44.port_limits,[{x:77,y:122},{x:69,y:97},{x:23,y:52}]);
  assert.deepEqual(b44.y_delta,[19,2,3]);
  for(const layer of [0,1,2]){
    const r=row(`tap-${layer}-0`),initial=observation(r,'initial');
    assert.deepEqual(initial.actual.positions,b44.port_limits);
    assert.deepEqual(initial.expected.positions,b44.port_limits);
    assert.deepEqual(initial.native_expected.positions,b44.native_limits);
    assert.deepEqual(initial.b44_delta,[{layer:0,native_y:103,port_y:122},{layer:1,native_y:95,port_y:97},{layer:2,native_y:49,port_y:52}]);
  }
});

test('all delivered APK events preserve type, coordinates and pointer identity through the actual bridge',()=>{
  for(const r of result.rows){assert.equal(r.inputs.reduce((s,v)=>s+v.delivered,0),r.bridge_calls.length);
    r.inputs.forEach((v,i)=>{
      assert.ok(v.delivered===0||v.delivered===1);
      if(v.delivered===0){assert.equal(v.event,null);assert.equal(v.type,'pointermove');assert.equal(v.native_accepted,false);return;}
      assert.deepEqual(v.event,{name:'touch',args:[v.type==='pointerdown'?19:v.type==='pointermove'?21:20,v.x,v.y,0]});
      if(v.type!=='pointerdown')assert.equal(v.native_accepted,false);
    });}
  assert.equal(result.bridge.guest_sha256,result.native.native_sha256);
});

test('unmodified DEX suppresses MOVE without DOWN and after UP with zero-event deltas',()=>{
  const bare=row('move-only-0');
  assert.equal(bare.bridge_calls.length,0);assert.deepEqual(bare.inputs.map(i=>[i.type,i.delivered]),[['pointermove',0]]);
  for(const r of result.rows.filter(r=>r.category==='drag')){
    const release=r.inputs.findIndex(i=>i.type==='pointerup'||i.type==='pointercancel');
    assert.ok(release>=0);const after=r.inputs.slice(release+1);
    assert.ok(after.length===1&&after.every(i=>i.type==='pointermove'&&i.delivered===0&&i.event===null));
  }
  const tap=row('tap-0-0');
  assert.deepEqual(tap.inputs.map(i=>[i.type,i.delivered]),[['pointerdown',1],['pointerup',1]]);
});

test('raw map22 item43 entry and native opcode19 are bound independently of the test input path',()=>{
  assert.equal(result.census.maps,71);assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.entry,{id:3,map:22,event:8,item:43,flags:[],chunk:20,offset:7});
});

test('normal taps, unpressed moves, outside taps and interior cancel are positive controls',()=>{
  const controls=result.rows.filter(r=>r.category==='control');assert.equal(controls.length,24);assert.ok(controls.every(r=>r.equal));
  for(let layer=0;layer<3;layer++){
    const r=row(`other-control-${layer}-0`);assert.equal(r.final.actual.result,'return');assert.equal(r.host_resolves.length,1);
    assert.deepEqual(r.host_resolves[0].result,{id:3,outcome:'return'});
  }
});

test('drag traces start from matching DOWN and record differences before possibly equal final positions',()=>{
  for(const r of result.rows.filter(r=>r.category==='drag')){
    assert.equal(observation(r,'down').equal,true);const release=observation(r,'release');
    assert.deepEqual(observation(r,'move-after-release').actual,release.actual);
    assert.deepEqual(observation(r,'move-after-release').expected,release.expected);
  }
  const r=row('drag-0-inside-pointerup');assert.deepEqual(observation(r,'down').expected.positions[0],{x:39,y:41});
  assert.deepEqual(observation(r,'move-0').expected.positions[0],{x:39,y:41});
});

test('pending-art rows observe unchanged reference geometry and a matching retap after actual loading',()=>{
  for(const r of result.rows.filter(r=>r.category==='preload')){
    const first=observation(r,'before-art');assert.deepEqual(observation(r,'after-art').expected,first.expected);
    assert.deepEqual(observation(r,'settled-art').expected,first.expected);assert.equal(observation(r,'retap-after-art').equal,true);
    assert.equal(first.at_ms,observation(r,'after-art').at_ms);
  }
});

test('real nested frame adapter is extracted exactly once and kept distinct from native coordinates',()=>{
  const a=extractSlatePointAdapter(readFileSync(resolve(root,'src/minigames/view.js'),'utf8'));
  assert.equal(a.source_lf_sha256,result.frame_adapter_lf_sha256);
  assert.match(a.coordinate_helper_lf_sha256,/^[a-f0-9]{64}$/);
  assert.throws(()=>extractSlatePointAdapter('function unrelated(){}'),/Review changed frame adapter/);
  const plain=p=>JSON.parse(JSON.stringify(p));
  assert.deepEqual(plain(a.point(120,180)),{x:120,y:180});
  assert.deepEqual(plain(a.point(120.75,180.5)),{x:120,y:180});
  assert.deepEqual(plain(a.point(239.9,399.9)),{x:239,y:399});
});

test('adapter census covers only actual picture move targets and labels axis differences',()=>{
  assert.equal(result.rules.adapter.checked,(121*147-3*8*8)*3);
  assert.equal(result.rules.adapter.differences,Object.values(result.rules.adapter.by_axis).reduce((s,n)=>s+n,0));
  for(const e of result.rules.adapter.examples)assert.notDeepEqual(e.expected,e.actual);
  const r=row('adapter-0-0');assert.deepEqual(r.final.expected.positions[0],{x:42,y:41});
});

test('an exact-coordinate adapter removes roundoff without changing native center rules',()=>{
  const web={slateAbsolutePos:({touchX,touchY,layerW})=>nativeSlatePosition(g,g.layers.findIndex(l=>l.w===layerW),touchX,touchY)};
  assert.equal(auditSlateAdapter(g,web,{point:(x,y)=>({x,y})}).differences,0);
});

test('a clamped second touch can conceal the shared queue difference and is not forced to fail',()=>{
  const r=row('burst-1-select-then-position');assert.deepEqual(r.inputs.filter(i=>i.type==='pointerdown').map(i=>i.native_accepted),[true,false]);
  assert.equal(r.final.expected.selectedLayer,2);assert.deepEqual(r.final.expected.positions,result.approved.b44.port_limits);
  assert.deepEqual(r.final.native_expected.positions,g.limits);
  assert.equal(r.equal,r.observations.every(o=>o.equal));
});

test('shared DOM factory preserves optional raster sources while default audits keep no-op painting',()=>{
  const create=createMiniExitDomFactory(root),rasters=new Map([['fixture',{w:2,h:1,data:Uint8ClampedArray.from([1,2,3,4,5,6,7,8])}]]);
  const a=create();try{const canvas=a.dom.document.createElement('canvas');canvas.getContext('2d').drawImage({src:'fixture'});
    assert.equal(canvas._drawnSrc,null);}finally{a.restore();}
  const b=create({rasterSources:rasters,preserveImageDraw:true});try{const c=b.dom.document.createElement('canvas'),ctx=c.getContext('2d');
    ctx.drawImage({src:'fixture'});assert.deepEqual([...ctx.getImageData().data],[1,2,3,4,5,6,7,8]);}finally{b.restore();}
});

test('replay never assigns web positions, selection, limits, popup or results directly',()=>{
  const ast=parse(readFileSync(tool,'utf8'),{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(n=>n.declaration??n).find(n=>n.id?.name==='replaySlateTouch');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')assert.ok(!['positions','selectedLayer','limits','popup','result'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['dispatch','finish','openPopup','setDigits','step'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});

test('actual mounted reversed deltas are detected independently and marked for review',async()=>{
  const m=await loadMiniExitModules(root),Base=m.mini.MiniGameSession;
  class Reversed extends Base {dispatch(a){return super.dispatch(a?.type==='slateMove'?{...a,dx:-(a.dx??0),dy:-(a.dy??0)}:a);}}
  const host=extractHostFunctions(readFileSync(resolve(root,'src/app.js'),'utf8'),HOST_NAMES);
  const r=await replaySlateTouch(root,host,{...m,mini:{...m.mini,MiniGameSession:Reversed}},readPack1Dex(apk),g);
  for(let layer=0;layer<3;layer++)assert.equal(r.rows.find(x=>x.name===`tap-${layer}-0`).equal,false);
  assert.equal(classifySlate(result.rules,r.rows).review_required,true);
});

test('classification is observation-based and the shared queue is not counted as a new cause',()=>{
  assert.deepEqual(result.causes,classifySlate(result.rules,result.rows));
  const clean={hit:{differences:0},position:{differences:0}};
  assert.deepEqual(classifySlate(clean,result.rows.map(r=>({...r,equal:true}))),{additional:[],previously_reported:[],review_required:false});
  assert.deepEqual(classifySlate(clean,[{category:'queue',equal:false}]),{additional:[],previously_reported:[CAUSES.queue],review_required:false});
});

test('scope discloses raster doubles, conditional loading, supplied routes and no full-pack certificate',()=>{
  for(const re of [/No native CPU/,/transparent raster/,/no complete DPR/,/non-IME/,/Original C0/,/earned by view inputs/,
    /duration on real connections/,/previously reported shared/,/completion percentage/,/NOT_PROVEN/])
    assert.ok(result.not_checked.some(s=>re.test(s)),String(re));
});

test('CLI rejects unknown, duplicate or missing options and refuses output overwrite',()=>{
  for(const args of [['--bad'],['--root'],['--root',root,'--root',root],['--output',tool]]){
    const before=readFileSync(tool),r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,2);assert.match(r.stderr,/Usage|overwrite/);assert.deepEqual(readFileSync(tool),before);
  }
});
