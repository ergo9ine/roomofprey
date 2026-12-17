#!/usr/bin/env node

// Original APK lifecycle/input bridge + native mini owners vs mounted web owners.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { readPack1Dex, readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { extractClockHost, readClockContract } from './rop1-clock-lifecycle-fast-audit.mjs';
import { HOST_NAMES, ENTRY, GAS_SOURCE, loadMiniExitModules, createMiniExitDom, createMiniExitDomFactory, createMiniExitHost } from './rop1-mini-exit-fast-audit.mjs';
import { nativeLockHit } from './rop1-input-fast-audit.mjs';
import { NativeSteamClock, readSteamClockContract } from './rop1-steam-clock-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';

const HERE=dirname(fileURLToPath(import.meta.url)),ROOTS=new Set();
const sha=x=>createHash('sha256').update(x).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const CAUSES=Object.freeze({cancel:'P1-STEAM-INTERRUPT-STATE-DROP',held:'P1-STEAM-INTERRUPT-STATE-DROP',
  cooling:'P1-STEAM-HIDDEN-CLOCK-FREEZE',lock:'P1-LOCK-HIDDEN-HOLD-RETAINED'});

export function readDexMembers(dex){
  assert.equal(dex.subarray(0,8).toString('hex'),'6465780a30333800');
  assert.equal(dex.readUInt32LE(32),dex.length);assert.equal(dex.readUInt32LE(40),0x12345678);
  const str=id=>{assert.ok(Number.isInteger(id)&&id>=0&&id<dex.readUInt32LE(56));let p=dex.readUInt32LE(dex.readUInt32LE(60)+4*id);
    while(dex[p++]&128){}const end=dex.indexOf(0,p);assert.ok(end>=p);return dex.toString('utf8',p,end);};
  const type=id=>{assert.ok(Number.isInteger(id)&&id>=0&&id<dex.readUInt32LE(64));return str(dex.readUInt32LE(dex.readUInt32LE(68)+4*id));};
  const method=id=>{const p=dex.readUInt32LE(92)+8*id,proto=dex.readUInt32LE(76)+12*dex.readUInt16LE(p+2),args=dex.readUInt32LE(proto+8);
    return {id,owner:type(dex.readUInt16LE(p)),name:str(dex.readUInt32LE(p+4)),returns:type(dex.readUInt32LE(proto+4)),
      parameters:args?Array.from({length:dex.readUInt32LE(args)},(_,i)=>type(dex.readUInt16LE(args+4+2*i))):[]};};
  const methods=Array.from({length:dex.readUInt32LE(88)},(_,i)=>method(i)),definitions=[];
  for(let i=0;i<dex.readUInt32LE(96);i++){
    const p=dex.readUInt32LE(100)+32*i;let q=dex.readUInt32LE(p+24);if(!q)continue;
    const uleb=()=>{let value=0;for(let j=0;j<5;j++){const b=dex[q++];value+=(b&127)*2**(7*j);if(!(b&128))return value;}throw new Error('Invalid DEX uleb');};
    const counts=[uleb(),uleb(),uleb(),uleb()];for(let f=0;f<counts[0]+counts[1];f++){uleb();uleb();}
    for(const count of counts.slice(2)){let id=0;for(let j=0;j<count;j++){
      id+=uleb();const access=uleb(),code=uleb();definitions.push({...methods[id],access,code,
        registers:code?dex.readUInt16LE(code):0,ins:code?dex.readUInt16LE(code+2):0,
        units:code?Array.from({length:dex.readUInt32LE(code+12)},(_,k)=>dex.readUInt16LE(code+16+2*k)):[]});
    }}
  }
  const fields=Array.from({length:dex.readUInt32LE(80)},(_,id)=>{const p=dex.readUInt32LE(84)+8*id;
    return {id,owner:type(dex.readUInt16LE(p)),type:type(dex.readUInt16LE(p+2)),name:str(dex.readUInt32LE(p+4))};});
  return {methods,definitions,fields,type};
}

// Small fail-closed Dalvik evaluator for the reviewed, successful v6 Java paths:
// GameSurface touch/fit/surface/pause/resume plus FixedRenderGeometry math.
// Android objects, GL, queues and JNI are explicit doubles. No DEX/JVM/CPU claim.
//
// Reviewed v6 method set (pack-1 classes.dex 0decbbdf...; every id below is
// executed by auditDexBridge or the mini-lifecycle test):
//   FixedRenderGeometry <init>(159) fit(160) touchX(161) touchY(162);
//   Lambda1 pause ctor/run (171/172), Lambda2 key ctor/run (173/174),
//   Lambda3 touch ctor/run (175/176); nestmates pause(177) queueKey(178) resume(179);
//   cancelActiveTouches(181), lambda$pause(187), lambda$queueKey(188),
//   lambda$queueTouch(189), onDrawFrame(190), onMeasure(191), onSizeChanged(194),
//   onSurfaceChanged(195), onSurfaceCreated(196), onTouchEvent(197),
//   pauseGuestForActivity(198), performClick(199), queueKey(201), queueTouch(202),
//   resumeGuestForActivity(204), resumeGuestOnGlThreadIfNeeded(205);
//   MainActivity onPause(242) onResume(243) onWindowFocusChanged(244).
// Deliberately NOT evaluated (fail-closed when reached):
//   dispatchKeyEvent(222)/toWipiKey(249) use packed-switch; the key mapping is
//   pinned by rop2-parity-input and key delivery gates by the queueKey rows.
//   Lambda0(169/170) + lambda$onDrawFrame$1(186) run only when frame() returns
//   true; the frame double returns false. The onSurfaceCreated create branch,
//   fail() and every throw path stay unreached: const-string/throw/
//   move-exception are unimplemented by design.
const F32VIEW=new DataView(new ArrayBuffer(4));
const f32bits=i=>{F32VIEW.setInt32(0,i);return F32VIEW.getFloat32(0);};
export function createDexBridgeFactory(dex){
  const table=readDexMembers(dex),defs=new Map(table.definitions.map(m=>[m.id,m]));
  const allowed=new Set([159,160,161,162,171,172,173,174,175,176,177,178,179,181,187,188,189,190,191,
    194,195,196,197,198,199,201,202,204,205,242,243,244]);
  // Decode immutable input once per audit; every instance still has fresh Java
  // fields, queues, traces and step budget. Nothing is cached across audit runs.
  for(const id of allowed){const d=defs.get(id);Object.freeze(d.units);Object.freeze(d);}
  return ()=>{
  const queued=[],native=[],calls=[],visited=new Set();let steps=0;
  const object=type=>({type,fields:new Map()});
  const surface=object('Lio/github/kimd0/modernroomofprey/MainActivity$GameSurface;');
  const view={width:240,height:400},holder={fixed:null},measured={w:null,h:null};
  const sparse=()=>({type:'Landroid/util/SparseArray;',entries:new Map()});
  const sortedKeys=m=>[...m.entries.keys()].sort((x,y)=>x-y);
  // Ready-surface preset: started with native created, first buffer accepted,
  // no failure/pause, empty gesture. Tests mutate fields for the gated paths.
  // Field ids are the v6 GameSurface layout (57..67) and MainActivity.gameSurface (73).
  for(const [id,value]of [[66,1],[65,1],[61,0],[60,1],[59,0],[63,0],[64,0],[57,0]])surface.fields.set(id,value);
  surface.fields.set(58,sparse());
  const activity=object('Lio/github/kimd0/modernroomofprey/MainActivity;');
  surface.fields.set(67,activity);activity.fields.set(73,surface);
  const sig=id=>{const m=table.methods[id];assert.ok(m);return m.owner+'->'+m.name;};
  const external=(id,args)=>{
    const m=table.methods[id];calls.push({id,name:sig(id)});
    if(m.owner==='Lio/github/kimd0/modernroomofprey/NativeBridge;'){
      assert.ok([252,254,256,257,258,260,261,262,263].includes(id),'Unreviewed native call');
      native.push({name:m.name,args});return m.name==='frame'?0:undefined;
    }
    if(m.owner==='Landroid/view/MotionEvent;'){
      const [e,index]=args;
      assert.ok(e&&Array.isArray(e.pointers)&&e.pointers.length>=1&&e.pointers.length<=10,'Bounded test pointer set');
      const at=i=>{assert.ok(Number.isInteger(i)&&i>=0&&i<e.pointers.length,'Pointer index bounds');const p=e.pointers[i];
        assert.ok(p&&Number.isInteger(p.id)&&p.id>=0&&p.id<=0x7fffffff,'Pointer id bounds');
        assert.ok(typeof p.x==='number'&&Number.isFinite(p.x)&&typeof p.y==='number'&&Number.isFinite(p.y),'Finite pointer coordinates');
        return p;};
      switch(m.name){case 'getActionMasked':return e.action;case 'getActionIndex':return e.index;case 'getPointerCount':return e.pointers.length;
        case 'getPointerId':return at(index).id;case 'getX':return at(index).x;case 'getY':return at(index).y;
        default:assert.fail('Unreviewed MotionEvent operation');}
    }
    if(m.owner==='Ljava/lang/Math;'){
      // Wide (double) pairs occupy two registers; the doubles below read the
      // even slots, matching the v6 fit/touchX/touchY call shapes.
      if(id===522||id===526){assert.ok(args.every(Number.isInteger),'Integer Math domain');return id===522?Math.max(args[0],args[1]):Math.min(args[0],args[1]);}
      if(id===525)return Math.min(args[0],args[1]);
      if(id===524){assert.equal(args.length,4);return Math.min(args[0],args[2]);}
      if(id===535){const a=args[0];assert.ok(Number.isFinite(a)&&a>=0,'Reviewed nonnegative round domain');return Math.floor(a+0.5);}
      assert.fail('Unreviewed Math.'+m.name);
    }
    if(id===200){assert.equal(args.length,2);queued.push(args[1]);return;}
    if(m.owner==='Landroid/util/SparseArray;'){
      const entries=args[0]?.entries;assert.ok(entries instanceof Map,'SparseArray receiver');
      const key=args[1];if(id!==68&&id!==73)assert.ok(Number.isInteger(key),'SparseArray integer key');
      switch(id){case 68:entries.clear();return;case 69:return entries.has(key)?entries.get(key):null;
        case 71:entries.set(key,args[2]);return;case 72:entries.delete(key);return;case 73:return entries.size;
        case 70:case 74:{const keys=sortedKeys(args[0]);
          assert.ok(Number.isInteger(key)&&key>=0&&key<keys.length,'SparseArray index bounds');
          return id===70?keys[key]:entries.get(keys[key]);}
        default:assert.fail('Unreviewed SparseArray operation');}
    }
    if(id===183||id===185){const v=id===183?view.height:view.width;assert.ok(Number.isInteger(v)&&v>=0,'View size domain');return v;}
    if(id===184)return holder;
    if(id===84){assert.equal(args[0],holder,'Fixed size on the surface holder');
      assert.ok(Number.isInteger(args[1])&&Number.isInteger(args[2]),'Fixed size integers');holder.fixed=[args[1],args[2]];return;}
    if(id===209){assert.ok(Number.isInteger(args[1])&&Number.isInteger(args[2]),'Measured size integers');
      measured.w=args[1];measured.h=args[2];return;}
    if(id===86){const s=args[0];assert.ok(Number.isInteger(s)&&s>=0&&s<2**30,'Supplied decoded MeasureSpec size');return s;}
    if(id===228)return object('Ljava/io/File;');
    if(id===284){assert.ok(args[0]?.type==='Ljava/io/File;','File receiver');return 'files';}
    if(id===203)return;
    if([4,5,6,54,55,56,192,193,224,554].includes(id))return;
    if(m.owner==='Ljavax/microedition/khronos/opengles/GL10;'&&[1219,1220,1221,1222].includes(id))return;
    assert.fail('Unreviewed external '+sig(id));
  };
  const run=(id,args=[])=>{
    if(!allowed.has(id))return external(id,args);
    const d=defs.get(id);assert.ok(d?.units.length);assert.equal(args.length,d.ins);visited.add(id);
    const r=Array(d.registers).fill(0),u=d.units;args.forEach((v,i)=>{r[d.registers-d.ins+i]=v;});
    let pc=0,last;const s16=v=>v<<16>>16;
    for(;;){assert.ok(pc>=0&&pc<u.length);assert.ok(++steps<100000,'Dalvik step limit');
      const ins=u[pc],op=ins&255,a=ins>>>8&15,b=ins>>>12,aa=ins>>>8;
      if(op===0x01||op===0x07){r[a]=r[b];pc++;}
      else if(op===0x08){r[aa]=r[u[pc+1]];pc+=2;}
      else if(op===0x0a||op===0x0b){r[aa]=last;pc++;}
      else if(op===0x0c){assert.ok(last!==undefined,'Reviewed move-result-object domain');r[aa]=last;pc++;}
      else if(op===0x0e)return;
      else if(op===0x0f||op===0x11)return r[aa];
      else if(op===0x12){r[a]=b<<28>>28;pc++;}
      else if(op===0x13){r[aa]=s16(u[pc+1]);pc+=2;}
      // Reviewed const/high16 uses in the evaluated set are float literals
      // (<init> 0.5 scale half; onDrawFrame 1.0/0.25 clear colors).
      else if(op===0x15){r[aa]=f32bits(u[pc+1]<<16);pc+=2;}
      else if(op===0x1f){const t=table.type(u[pc+1]);
        if(t.startsWith('['))assert.ok(Array.isArray(r[a]),'Reviewed [I check-cast domain');
        else assert.ok(r[a]!==null&&typeof r[a]==='object','Reviewed object check-cast domain');pc+=2;}
      else if(op===0x22){r[aa]=object(table.type(u[pc+1]));pc+=2;}
      else if(op===0x24){const n=u[pc+2];assert.equal(table.type(u[pc+1]),'[I','Reviewed [I filled-new-array domain');
        assert.ok(b<=5);last=[n&15,n>>>4&15,n>>>8&15,n>>>12,a].slice(0,b).map(i=>r[i]);pc+=3;}
      else if(op===0x28)pc+=aa<<24>>24;
      else if(op===0x29)pc+=s16(u[pc+1]);
      else if([0x32,0x33,0x34,0x35].includes(op))pc+=(op===0x32?r[a]===r[b]:op===0x33?r[a]!==r[b]:op===0x34?r[a]<r[b]:r[a]>=r[b])?s16(u[pc+1]):2;
      else if([0x38,0x39,0x3c,0x3d].includes(op))pc+=(op===0x38?!r[aa]:op===0x39?!!r[aa]:op===0x3c?r[aa]>0:r[aa]<=0)?s16(u[pc+1]):2;
      else if(op===0x44){const n=u[pc+1],arr=r[n&255],index=r[n>>>8];
        assert.ok(Array.isArray(arr),'Reviewed aget array domain');
        assert.ok(Number.isInteger(index)&&index>=0&&index<arr.length,'Reviewed aget index domain');r[a]=arr[index];pc+=2;}
      else if([0x52,0x54,0x55].includes(op)){assert.ok(r[b]?.fields);r[a]=r[b].fields.get(u[pc+1])??0;pc+=2;}
      else if([0x59,0x5b,0x5c].includes(op)){assert.ok(r[b]?.fields);r[b].fields.set(u[pc+1],r[a]);pc+=2;}
      else if([0x6e,0x6f,0x70,0x71,0x72].includes(op)){
        const ids=[u[pc+2]&15,u[pc+2]>>>4&15,u[pc+2]>>>8&15,u[pc+2]>>>12,a];assert.ok(b<=5);
        last=run(u[pc+1],ids.slice(0,b).map(i=>r[i]));pc+=3;
      }else if(op===0x76){const first=u[pc+2];
        last=run(u[pc+1],Array.from({length:aa},(_,i)=>r[first+i]));pc+=3;
      }else if(op===0x82){assert.ok(Number.isInteger(r[b]),'Reviewed int-to-float domain');r[a]=Math.fround(r[b]);pc++;}
      else if(op===0x83){assert.ok(Number.isInteger(r[b]),'Reviewed int-to-double domain');r[a]=r[b];pc++;}
      else if(op===0x84){assert.ok(Number.isInteger(r[b]),'Reviewed long-to-int domain');r[a]=r[b]|0;pc++;}
      else if(op===0x87){const v=r[b];r[a]=Number.isNaN(v)?0:v>0x7fffffff?0x7fffffff:v<-0x80000000?-0x80000000:Math.trunc(v);pc++;}
      else if(op===0x90){r[aa]=(r[u[pc+1]&255]+r[u[pc+1]>>>8])|0;pc+=2;}
      else if(op===0xa9){r[aa]=Math.fround(r[u[pc+1]&255]/r[u[pc+1]>>>8]);pc+=2;}
      else if(op===0xb1){r[a]=(r[a]-r[b])|0;pc++;}
      else if(op===0xc7||op===0xc8||op===0xc9){r[a]=Math.fround(op===0xc7?r[a]-r[b]:op===0xc8?r[a]*r[b]:r[a]/r[b]);pc++;}
      else if(op===0xcd||op===0xce){r[a]=op===0xcd?r[a]*r[b]:r[a]/r[b];pc++;}
      else if(op===0xd8){r[aa]=(r[u[pc+1]&255]+(u[pc+1]>>>8<<24>>24))|0;pc+=2;}
      else assert.fail(`Unreviewed Dalvik opcode ${op.toString(16)} at ${id}:${pc.toString(16)}`);
    }
  };
  const drain=()=>{while(queued.length){const o=queued.shift(),d=table.definitions.filter(d=>d.owner===o.type&&d.name==='run');assert.equal(d.length,1);run(d[0].id,[o]);}};
  const setGeometry=(w,h,lw=240,lh=400)=>{
    assert.ok([w,h,lw,lh].every(v=>Number.isInteger(v)&&v>0),'Reviewed positive geometry domain');
    const g=object('Lio/github/kimd0/modernroomofprey/FixedRenderGeometry;');
    run(159,[g,w,h,lw,lh]);surface.fields.set(62,g);return g;};
  setGeometry(240,400);
  const gl=object('Ljavax/microedition/khronos/opengles/GL10;');
  return {table,native,calls,visited,surface,activity,run,drain,view,holder,measured,setGeometry,
    touch(action,{index=0,pointers=[{id:0,x:90,y:150}]}={}){
      assert.ok(Number.isInteger(action)&&action>=0&&action<=12);
      assert.ok(Array.isArray(pointers)&&pointers.length>=1&&pointers.length<=10);
      assert.ok(Number.isInteger(index)&&index>=0&&index<pointers.length);
      const value=run(197,[surface,{action,index,pointers}]);drain();return value;
    },
    pause(){run(242,[activity]);drain();},resume(){run(243,[activity]);run(190,[surface,gl]);},
  };};
}
export function createDexBridge(dex){return createDexBridgeFactory(dex)();}

export function createLifecycleHost(root,host,m,id,{createDom=null}={}){
  const env=createDom?createDom():createMiniExitDom(root),doc=env.dom.document,events=new Map(),registrations=[];
  doc.hidden=false;doc.addEventListener=(type,fn)=>{if(!events.has(type))events.set(type,[]);events.get(type).push(fn);registrations.push('document:'+type);};
  const add=env.dom.window.addEventListener.bind(env.dom.window);
  env.dom.window.addEventListener=(type,fn,options)=>{registrations.push('window:'+type);return add(type,fn,options);};
  let h;try{h=createMiniExitHost(host,m,env,id,{gasMs:60000,beforeMount(c){
    // createRop1AuditContext installed the real chrome-frame visibility
    // lifecycle against c.doc/c.win before this hook ran, so these are only
    // controlled owner values, never a second source-extracted listener pass.
    c.window=env.dom.window;c.audioOwner.snapshot=()=>({ok:false});c.audioOwner.pauseBgm=()=>{};
    c.pendingAppTimerResume=null;c.shouldSkipVisibleBlurForFocusLoss=()=>false;
    c.pack1HostBoundary=null;
    // This lifecycle fixture drives hide/show directly. The production busy
    // frame delivery would queue a synthetic DOM pointerup into the shim;
    // leaving it unset is the same no-delivery seam the previous harness used.
    c.pack1FrameDelivery=null;if(c.runtime)c.runtime.pack1FrameDelivery=null;if(c.ports)c.ports.pack1FrameDelivery=null;
  }});}catch(e){env.restore();throw e;}
  return {...h,registrations,
    visibility(hidden){doc.hidden=hidden;for(const fn of events.get('visibilitychange')??[])fn();},
    dispatch(surface,type){if(surface==='window')env.dom.window.emit(type,{});else for(const fn of events.get(type)??[])fn();},
    close(){try{h.close();}finally{env.restore();}},
  };
}

export function extractMiniLifecycleHost(source=readRop1HostSources()){
  const host=extractHostFunctions(source,[...HOST_NAMES,'onAppHidden','onAppVisible','pauseTimerForAppHide','resumeTimerAfterAppShow']);
  const clock=extractClockHost(source);return {...host,lifecycle:clock.pieces.lifecycle,lifecycle_lf_sha256:clock.piece_hashes_lf.lifecycle};
}

export function readArm64Host(bytes){
  assert.equal(sha(bytes),'06975fac9585a37b00875767bbff84fcf5dc27d17dc2491119b7a830a139e0f4','Unreviewed ARM64 bridge');
  assert.equal(bytes.subarray(0,6).toString('hex'),'7f454c460201');assert.equal(bytes.readUInt16LE(18),183);
  const q=p=>Number(bytes.readBigUInt64LE(p)),segments=[],sections=[];
  for(let i=0;i<bytes.readUInt16LE(56);i++){const p=q(32)+i*bytes.readUInt16LE(54);
    if(bytes.readUInt32LE(p)===1)segments.push({offset:q(p+8),va:q(p+16),size:q(p+32)});}
  const read=(a,size)=>{assert.ok(Number.isSafeInteger(a)&&Number.isInteger(size)&&size>0);const s=segments.find(s=>a>=s.va&&a+size<=s.va+s.size);
    assert.ok(s,'Host ELF range not file-backed');return bytes.subarray(s.offset+a-s.va,s.offset+a-s.va+size);};
  for(let i=0;i<bytes.readUInt16LE(60);i++){const p=q(40)+i*bytes.readUInt16LE(58);sections.push({type:bytes.readUInt32LE(p+4),offset:q(p+24),size:q(p+32),link:bytes.readUInt32LE(p+40),stride:q(p+56)});}
  const imports=[];for(const s of sections.filter(s=>s.type===4))for(let p=s.offset;p<s.offset+s.size;p+=s.stride){
    assert.equal(s.stride,24);const info=bytes.readBigUInt64LE(p+8),syms=sections[s.link],strings=sections[syms.link];
    const nameAt=strings.offset+bytes.readUInt32LE(syms.offset+Number(info>>32n)*syms.stride);
    imports.push({address:q(p),type:Number(info&0xffffffffn),name:bytes.toString('utf8',nameAt,bytes.indexOf(0,nameAt))});
  }
  return {read,imports,sha256:sha(bytes)};
}

export function readMiniLifecycleContract(bytes,hostBytes){
  const clock=readClockContract(bytes),steam=readSteamClockContract(bytes),n=clock.native,h=readArm64Host(hostBytes);
  const w=a=>n.read(a,4).readUInt32LE(),hw=a=>h.read(a,4).readUInt32LE();
  const branch=(a,t)=>{const v=w(a);assert.equal((v>>>25)&7,5);assert.equal((a+8+((v&0xffffff)<<8>>6))>>>0,t);};
  for(const [a,t]of [[0x53bf0,0x4dfdc],[0x4e004,0x4d9d0],[0x4e120,0x53040],[0x4e12c,0x53f20],
    [0x4e1fc,0x53040],[0x4e208,0x53ff0],[0x530e0,0x53354],[0x53094,0x4df48],
    [0x5699c,0x4d980],[0x569a8,0x4d9a8],[0x54ffc,0x52b38]])branch(a,t);
  assert.equal(w(0x766b0+w(0x4e00c)),0x4e140);assert.equal(w(0x766b0+w(0x4e010)),0x4e0c8);
  assert.equal(w(0x4d9a4),w(0x4d9f8));assert.equal(w(0x4d9cc),w(0x4d9fc));
  assert.equal(w(0x4d9e4),0xe58c0000);assert.equal(w(0x4d9ec),0xe5821000);
  assert.equal(w(0x53b88),0xe5c32006);assert.equal(w(0x52b4c),0xe5d32006);
  assert.equal(w(0x52b58),0xe3710001);assert.equal(w(0x52b5c),0x012fff1e);
  const hb=(a,t)=>{const v=hw(a);assert.equal((v>>>26)&31,5);assert.equal(a+((v&0x3ffffff)<<6>>4),t);};
  for(const [a,t]of [[0x1a89a8,0x1aaca4],[0x1a8b38,0x1aad8c],[0x1a8bf0,0x1aae0c],[0x1a8ca8,0x1aae8c],
    [0x1a8d60,0x1aaf0c],[0x1aacf0,0x1a9f94],[0x1aade4,0x1a9f94],[0x1aae64,0x1a9f94],[0x1aaee4,0x1a9f94],[0x1aaf64,0x1a9f94],
    [0x1bc080,0x395090]])hb(a,t);
  const adrpAdd=a=>{const v=hw(a),add=hw(a+4);assert.equal((v&0x9f000000)>>>0,0x90000000);assert.equal((add&0xffc00000)>>>0,0x91000000);
    assert.equal(v&31,(add>>>5)&31);const imm=((v>>>5&0x7ffff)*4+(v>>>29&3))<<11>>11;
    return (a&~4095)+imm*4096+(add>>>10&4095);};
  const slots=[
    {name:'nativeTouchHandleEvent',adr:0x1afdfc,store:0x1afe10,load:0x1aace0,slot:0x34},
    {name:'nativeFocusLost',adr:0x1afe2c,store:0x1afe4c,load:0x1aadbc,slot:0x3c},
    {name:'nativeFocusGained',adr:0x1afe50,store:0x1afe6c,load:0x1aae3c,slot:0x40},
    {name:'nativePauseApp',adr:0x1afe70,store:0x1afe8c,load:0x1aaebc,slot:0x44},
    {name:'nativeResumeApp',adr:0x1afe90,store:0x1afeac,load:0x1aaf3c,slot:0x48},
  ];
  for(const s of slots){const name='Java_co_kr_eamobile_CletEntry_'+s.name;const address=adrpAdd(s.adr);
    assert.equal(h.read(address,name.length+1).toString('ascii'),name+'\0');
    assert.equal((hw(s.store)&0xffc00000)>>>0,0xb9000000);assert.equal((hw(s.store)>>>10&4095)*4,s.slot);
    assert.equal((hw(s.load)&0xffc00000)>>>0,0xb9400000);assert.equal((hw(s.load)>>>10&4095)*4,s.slot);
    s.string_address=address;
  }
  assert.equal(h.read(0x12766c,6).toString('ascii'),'ftime\0');
  assert.equal(adrpAdd(0x1bc06c),0x12766c);
  const timeImport=h.imports.filter(x=>x.address===0x3b1f48);assert.equal(timeImport.length,1);
  assert.deepEqual(timeImport[0],{address:0x3b1f48,type:1026,name:'_ZNSt6__ndk16chrono12system_clock3nowEv'});
  const nativeSpans=[[0x53b08,0x104],[0x4d980,0x80],[0x4dfdc,0x38],[0x4e0c8,0x160],
    [0x65380,0x50],[0x2ec74,0x30],[0x2eb20,0x13c],[0x56964,0x48],[0x53040,0xb8],[0x53354,0x9c],
    [0x52b38,0xe8],[0x535d4,0x78],[0x54f74,0x8c],[0x557e0,0x30],
    [0x654a8,0xf0],[0x22d68,0xdc],[0x68cd4,0x54],[0x68ed8,0x28],[0x55d74,0xcc]];
  const hostSpans=[[0x1a8948,228],[0x1a8afc,0x2e0],[0x1aaca4,0x70],[0x1aad8c,0x200],
    [0x1afdfc,0xb4],[0x1b18f4,0x1d0],[0x1a9f94,0x1d4],[0x1bc06c,0xb8],[0x1b1cdc,0x74],[0x395090,16]];
  return {guest_sha256:n.sha256,host_sha256:h.sha256,slots,time_import:timeImport[0],
    steam,clock_owner_slots:clock.slots.mini,
    reviewed_native:nativeSpans.map(([address,size])=>({address,size,sha256:sha(n.read(address,size))})),
    reviewed_host:hostSpans.map(([address,size])=>({address,size,sha256:sha(h.read(address,size))}))};
}

export function auditDexBridge(dex){
  const rows=[],createBridge=createDexBridgeFactory(dex),table=readDexMembers(dex);
  const touch=(event,x=90,y=150,id=0)=>({name:'touch',args:[event,x,y,id]});
  // Bare actions on a fresh bridge: only DOWN(0) opens a gesture. Every other
  // action is consumed without delivery (CANCEL finds no tracked touch).
  for(const action of Array.from({length:13},(_,i)=>i)){
    const b=createBridge();b.touch(action);
    const expected=action===0?[touch(19)]:[];
    rows.push({name:'action-'+action,expected,actual:b.native,equal:same(expected,b.native)});
  }
  // Entry gates: DOWN is dropped unless started && !failed && bufferReady &&
  // !activityPauseRequested && geometry present (v6 field ids 66/61/60/59/62).
  for(const [field,value]of [[66,0],[61,1],[60,0],[59,1]]){
    const b=createBridge();b.surface.fields.set(field,value);b.touch(0);
    rows.push({name:'touch-guard-'+field,expected:[],actual:b.native,equal:b.native.length===0});
  }
  {const b=createBridge();b.surface.fields.delete(62);b.touch(0);
    rows.push({name:'touch-guard-geometry',expected:[],actual:b.native,equal:b.native.length===0});}
  const gesture=(name,steps,expected)=>{const b=createBridge();steps(b);
    rows.push({name,expected,actual:b.native,equal:same(expected,b.native)});};
  gesture('gesture-down-up',b=>{b.touch(0);b.touch(1);},[touch(19),touch(20)]);
  gesture('gesture-down-cancel',b=>{b.touch(0);b.touch(3);},[touch(19),touch(20)]);
  gesture('gesture-down-move',b=>{b.touch(0);b.touch(2);},[touch(19),touch(21)]);
  gesture('move-without-down',b=>{b.touch(2);},[]);
  gesture('up-without-down',b=>{b.touch(1);},[]);
  gesture('two-finger-cap',b=>{b.touch(0,{pointers:[{id:2,x:80,y:140}]});
    b.touch(5,{index:1,pointers:[{id:2,x:80,y:140},{id:7,x:106,y:172}]});
    b.touch(5,{index:2,pointers:[{id:2,x:80,y:140},{id:7,x:106,y:172},{id:9,x:10,y:10}]});
  },[touch(19,80,140,2),touch(19,106,172,7)]);
  gesture('move-tracks-only-registered',b=>{b.touch(0,{pointers:[{id:2,x:80,y:140}]});
    b.touch(2,{pointers:[{id:2,x:81,y:141},{id:9,x:10,y:10}]});
  },[touch(19,80,140,2),touch(21,81,141,2)]);
  gesture('up-releases-tracking',b=>{b.touch(0);b.touch(1);b.touch(2);},[touch(19),touch(20)]);
  gesture('pause-cancels-active-touch',b=>{b.touch(0);b.pause();},
    [touch(19),touch(20),{name:'pause',args:[]},{name:'surfaceDestroyed',args:[]}]);
  {const b=createBridge();b.pause();b.pause();b.resume();b.resume();
    const expected=['pause','surfaceDestroyed','surfaceCreated','resume','frame','frame'];
    rows.push({name:'pause-resume-idempotence',expected,actual:b.native.map(x=>x.name),equal:same(expected,b.native.map(x=>x.name))});}
  // Surface recreation: a recreated surface pauses + destroys a started guest,
  // the matching surfaceChanged re-arms the buffer, and the next frame
  // recreates + resumes before drawing.
  {const b=createBridge();const gl={type:'GL10',fields:new Map()};
    b.run(196,[b.surface,gl,gl]);b.run(195,[b.surface,gl,240,400]);b.run(190,[b.surface,gl]);
    const expected=[{name:'pause',args:[]},{name:'surfaceDestroyed',args:[]},
      {name:'surfaceChanged',args:[240,400,'files','files']},{name:'surfaceCreated',args:[]},
      {name:'resume',args:[]},{name:'frame',args:[]}];
    rows.push({name:'surface-recreation-order',expected,actual:b.native,equal:same(expected,b.native)});}
  // onDrawFrame renders the guest frame only when started && bufferReady &&
  // no activity pause is requested.
  for(const [name,field,value]of [['draw-gate-started',66,0],['draw-gate-buffer',60,0],['draw-gate-pause',59,1]]){
    const b=createBridge();b.surface.fields.set(field,value);
    b.run(190,[b.surface,{type:'GL10',fields:new Map()}]);
    rows.push({name,expected:[],actual:b.native,equal:b.native.length===0});
  }
  // onMeasure builds the fixed geometry once from the first positive measure,
  // pins the holder buffer and measures the double-precision rounded fit.
  {const b=createBridge();b.surface.fields.delete(62);b.run(191,[b.surface,540,800]);
    const g=b.surface.fields.get(62),actual={native:b.native,measured:[b.measured.w,b.measured.h],
      fixed:b.holder.fixed,geometry:{width:g.fields.get(40),height:g.fields.get(34),
        logicalWidth:g.fields.get(36),logicalHeight:g.fields.get(35),scale:g.fields.get(39),
        marginX:g.fields.get(37),marginY:g.fields.get(38)}};
    const expected={native:[],measured:[540,800],fixed:[540,800],
      geometry:{width:540,height:800,logicalWidth:240,logicalHeight:400,scale:2,marginX:30,marginY:0}};
    rows.push({name:'measure-creates-geometry',expected,actual,equal:same(expected,actual)});}
  {const b=createBridge();b.surface.fields.delete(62);b.run(191,[b.surface,0,800]);
    const actual={native:b.native,measured:[b.measured.w,b.measured.h],geometry:b.surface.fields.get(62)??null};
    const expected={native:[],measured:[null,null],geometry:null};
    rows.push({name:'measure-degenerate',expected,actual,equal:same(expected,actual)});}
  // onSurfaceChanged delivers to the bridge only when the callback size
  // matches the fixed buffer, with no failure and a created native peer.
  {const b=createBridge();b.setGeometry(540,800);b.run(195,[b.surface,{type:'GL10',fields:new Map()},240,400]);
    const actual={native:b.native,bufferReady:b.surface.fields.get(60)};
    rows.push({name:'surface-changed-size-mismatch',expected:{native:[],bufferReady:0},actual,equal:same({native:[],bufferReady:0},actual)});}
  for(const [name,field]of [['surface-changed-failed',61],['surface-changed-no-native',65]]){
    const b=createBridge();b.surface.fields.set(field,field===61?1:0);
    b.run(195,[b.surface,{type:'GL10',fields:new Map()},240,400]);
    rows.push({name,expected:[],actual:b.native,equal:b.native.length===0});
  }
  // queueKey delivers through started && !failed && !guestPaused &&
  // !activityPauseRequested; the pause request gates keys but not touch UP flushes.
  {const b=createBridge();b.run(201,[b.surface,2,19,0]);b.drain();
    const expected=[{name:'key',args:[2,19,0]}];
    rows.push({name:'key-delivery',expected,actual:b.native,equal:same(expected,b.native)});}
  for(const [name,field]of [['key-pause-gate',59],['key-guest-paused-gate',63]]){
    const b=createBridge();b.surface.fields.set(field,1);b.run(201,[b.surface,2,19,0]);b.drain();
    rows.push({name,expected:[],actual:b.native,equal:b.native.length===0});
  }
  // Touch entry has no guestPaused check: the DOWN is queued, then dropped at
  // the lambda gate, so a paused guest observes nothing.
  {const b=createBridge();b.surface.fields.set(63,1);b.touch(0);
    rows.push({name:'touch-dropped-while-guest-paused',expected:[],actual:b.native,equal:b.native.length===0});}
  {const f=createBridge();f.run(244,[f.activity,0]);f.run(244,[f.activity,1]);
    rows.push({name:'window-focus-is-not-activity-pause',expected:[],actual:f.native,equal:f.native.length===0});}
  gesture('size-change-cancels-touch',b=>{b.touch(0);b.run(194,[b.surface,240,400,240,400]);b.drain();},[touch(19),touch(20)]);
  const methods=table.definitions.filter(d=>[159,160,161,162,171,172,173,174,175,176,177,178,179,181,187,188,189,190,191,
    194,195,196,197,198,199,201,202,204,205,242,243,244].includes(d.id));
  return {rows,reviewed:methods.map(d=>({id:d.id,owner:d.owner,name:d.name,code:d.code,units:d.units.length,
    sha256:sha(dex.subarray(d.code,d.code+16+2*d.units.length))})),
    fields:table.fields.filter(f=>f.id>=57&&f.id<=67||f.id===73)};
}

function steamState(s,native){
  return {heat:[...s.heat],stages:[...s.stages],holding:native?(s.held?s.selected:null):s.holding?.index??null,popup:s.popup,
    delay:s.heat.map((v,i)=>v===0?0:(native?s.delay:s.decayDelay)[i]),
    cooling:s.heat.map((v,i)=>v>0&&(native?s.release[i]!==0:s.releasedAt[i]!==null))};
}

// QA-11: v6 pauseGuestForActivity cancels tracked touches before pause, so
// bridge.pause() itself emits touch 20 (UP) in order ahead of pause. Forward
// only those actually-emitted pre-pause 20 events (the caller passes just
// the slice emitted by that one pause) to the steam reference, at the pause
// stamp. A keyboard hold emits no bridge touch here and stays held in the
// reference, retaining the distinct strict ROP1-B113 behaviour; the web
// pointer flush on app hide is the healthy runtime behaviour this mirrors.
export function forwardBridgePauseTouches(events,steam,nowMs){
  if(!steam)return 0;
  let forwarded=0;
  for(const ev of events??[]){
    if(ev?.name==='pause')break;
    if(ev?.name==='touch'&&ev.args?.[0]===20){steam.releaseKey(nowMs);forwarded++;}
  }
  return forwarded;
}

// Explicitly paired owner callbacks, not OS event scheduling. Native first lock
// touch changes one digit; after HideNotify clears dir=-1 all repeat calls return.
// No native repeat-cadence oracle is used or asserted by these interrupted rows.
export async function replayMiniLifecycle(root,host,m,dex){
  const rows=[],createDom=createMiniExitDomFactory(root),createBridge=createDexBridgeFactory(dex);let h;
  const run=(id,name,category,params,plan)=>{
    h=createLifecycleHost(root,host,m,id,{createDom});const bridge=createBridge();
    try{
      h.click('확인');h.advance(50);const base=h.now(),n=id===1?new NativeSteamClock():null;if(n)n.frame(base);
      const row={name,id,category,params,frame_ticks:0,samples:0,mismatches:0,examples:[],checkpoints:[],inputs:[]};
      const digest=createHash('sha256');let expectedDigits=[0,0,0];
      const sample=()=>{const s=h.mounted.session;
        const expected=n?steamState(n,true):{digits:[...expectedDigits],popup:-1},actual=n?steamState(s,false):{digits:[...s.digits],popup:s.popup};
        const v={at_ms:h.now()-base,expected,actual};row.samples++;digest.update(JSON.stringify(v)+'\n');
        if(!same(expected,actual)){row.mismatches++;if(row.examples.length<3)row.examples.push(v);}return v;
      };
      const frames=count=>{assert.ok(Number.isInteger(count)&&count>=0);for(let i=0;i<count;i++){
        assert.equal(h.pending(),1);h.advance(50);if(n)n.frame(h.now());row.frame_ticks++;sample();
      }};
      const pointer=(type,dir='up')=>{
        const element=type==='pointerdown'?h.walk(e=>e.getAttribute?.('aria-label')===(id===1?'김 1':`자릿수 1 ${dir==='up'?'올리기':'내리기'}`))[0]:h.container.children[0];
        assert.ok(element);
        const action=type==='pointerdown'?0:type==='pointercancel'?3:1,prior=bridge.native.length;
        const point=id===1?{id:0,x:90,y:150}:{id:0,x:106,y:dir==='up'?172:208};
        // Native lock and dryer cells (731b6076) queue the RAW frame coordinate
        // of the pointer event until Render, so the web event must carry the
        // same interior target that the APK bridge delivers below (an event
        // without clientX/Y yields no point).
        element.dispatchEvent({type,pointerId:7,bubbles:true,clientX:point.x,clientY:point.y});
        if(id!==1)assert.deepEqual(nativeLockHit(point.x,point.y,0),{kind:dir,index:0,dir});
        bridge.touch(action,{pointers:[point]});
        const delivered=bridge.native.slice(prior);assert.equal(delivered.length,1);
        const event=delivered[0].args[0];
        if(n){if(event===19)n.press(0,h.now());else if(event===20)n.releaseKey(h.now());else assert.fail('Unexpected original touch event');}
        else if(event===19)expectedDigits=[dir==='up'?1:9,0,0];
        row.inputs.push({at_ms:h.now()-base,type,android_action:action,bridge_event:event,
          native_release_stamp:n?.release[0]?n.release[0]-base:null,web_release_stamp:n?h.mounted.session.releasedAt[0]:null});
      };
      const hide=(route,duration)=>{
        row.checkpoints.push({label:'before-hide',...sample()});
        const from=bridge.native.length;bridge.pause();
        forwardBridgePauseTouches(bridge.native.slice(from),n,h.now());
        if(route==='visibility')h.visibility(true);else h.dispatch('document','pagehide');
        assert.equal(h.pending(),0);assert.equal(h.mounted.controller.active,false);
        const beforeClock=h.mounted.controller.now(),beforeHidden=JSON.stringify(h.mounted.session.snapshot());
        h.advance(duration);assert.equal(h.pending(),0);assert.equal(h.mounted.controller.now(),beforeClock);
        assert.equal(JSON.stringify(h.mounted.session.snapshot()),beforeHidden,'No hidden mini frames');
        row.checkpoints.push({label:'hidden',...sample(),web_clock_ms:h.mounted.controller.now()});
        // ID1 Hide/Show does not clear key/time/heat. IDs4/5 Hide clears held
        // direction; so subsequent original repeat calls cannot change digits.
        bridge.resume();if(route==='visibility')h.visibility(false);else h.dispatch('document','pageshow');
        assert.equal(h.pending(),1);assert.equal(h.mounted.controller.active,true);
        row.inputs.push({at_ms:h.now()-base,type:'paired-hide-show',route,duration});
      };
      sample();plan({frames,pointer,hide,mark:label=>row.checkpoints.push({label,...sample(),web_clock_ms:h.mounted.controller.now()})});
      row.final=sample();row.trace_sha256=digest.digest('hex');row.equal=row.mismatches===0;
      row.bridge_calls=bridge.native;row.registration_order=h.registrations;rows.push(row);
    }finally{h.close();h=null;}
  };
  try{
    for(const warm of [400,500,1000,1500])for(const type of ['pointerup','pointercancel']){
      run(1,`steam-${type}-${warm}`,type==='pointercancel'?'cancel':'control',{warm},a=>{
        a.pointer('pointerdown');a.frames(warm/50);a.pointer(type);a.mark('after-release');a.frames(301);a.mark('after-cooling-window');
      });
    }
    for(const route of ['visibility','page'])for(const mode of ['held','cooling'])for(const warm of [500,1000,1500])for(const duration of [0,3000,10000]){
      run(1,`steam-${mode}-${route}-${warm}-${duration}`,mode,{route,warm,duration},a=>{
        a.pointer('pointerdown');a.frames(warm/50);if(mode==='cooling')a.pointer('pointerup');
        a.hide(route,duration);a.frames(1);a.mark('first-resume-frame');a.frames(20);a.mark('one-second-after-first-resume');
        a.frames(301);a.mark('after-cooling-window');
      });
    }
    for(const id of [4,5])for(const route of ['visibility','page'])for(const dir of ['up','down'])for(const releaseFirst of [false,true])for(const duration of [0,5000]){
      run(id,`lock${id}-${route}-${dir}-${releaseFirst?'released':'held'}-${duration}`,releaseFirst?'control':'lock',{route,dir,releaseFirst,duration},a=>{
        a.pointer('pointerdown',dir);a.frames(10);if(releaseFirst)a.pointer('pointerup',dir);
        a.hide(route,duration);a.frames(1);a.mark('first-resume-frame');a.frames(30);a.mark('1500ms-after-first-resume');
      });
    }
  }finally{if(h)h.close();}
  return {rows,dom_shim_lf_sha256:createDom.shim_sha256};
}

export function classifyMiniLifecycle(rows){return [...new Set(rows.filter(r=>!r.equal&&Object.hasOwn(CAUSES,r.category)).map(r=>CAUSES[r.category]))];}
function fingerprint(root){return JSON.parse(execFileSync(process.execPath,[resolve(HERE,'source-fingerprint.mjs'),'--root',root,'--pack','1'],
  {encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024}));}
export async function runMiniLifecycleAudit(root,{measureSource=true}={}){
  root=resolve(root);if(ROOTS.has(root))throw new Error('Use a fresh process for the same root; ESM cache');ROOTS.add(root);
  const start=performance.now(),names=['rop1-mini-lifecycle-fast-audit.mjs','apk_host_elf.py','rop1-opening-resource-fast-audit.mjs',
    'rop1-clock-lifecycle-fast-audit.mjs','rop1-steam-clock-fast-audit.mjs','rop1-mini-exit-fast-audit.mjs','rop1-minigame-fast-audit.mjs',
    'rop1-input-fast-audit.mjs','rop1-audio-fast-audit.mjs','rop1-room-effects-fast-audit.mjs','rop1-vm-boundaries-fast-audit.mjs',
    'rop1-npc-fast-audit.mjs','rop1-dialogue-choice-fast-audit.mjs','rop1-cursor-fast-audit.mjs','rop1-checkpoint-fast-audit.mjs',
    'rop1-room-visibility-fast-audit.mjs','source-fingerprint.mjs'];
  const hashes=names.map(n=>sha(readFileSync(resolve(HERE,n)))),before=measureSource?fingerprint(root):null;
  const apk=readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')),dex=readPack1Dex(apk);
  const guest=readPack1ApkMember(apk,'assets/guest/libroomofprey1.arm32'),hostBytes=readPack1ApkMember(apk,'lib/arm64-v8a/libmidas_bridge.so');
  assert.deepEqual(guest,readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')),'APK embeds the audited guest');
  const native=readMiniLifecycleContract(guest,hostBytes),java=auditDexBridge(dex),m=await loadMiniExitModules(root);
  const host=extractMiniLifecycleHost(readRop1HostSources(root)),corpus=readVmCorpus(root,m);
  for(const id of [1,4,5]){const e=ENTRY[id];assert.deepEqual(corpus.sites.find(s=>s.opcode===19&&s.operands[0]===id),
    {map:e.map,chunk:e.chunk,offset:e.offset,opcode:19,operands:[id]});}
  assert.deepEqual(corpus.sites.find(s=>s.map===17&&s.chunk===26&&s.opcode===22),GAS_SOURCE);
  const playback=await replayMiniLifecycle(root,host,m,dex),rows=playback.rows,after=measureSource?fingerprint(root):null;
  const unchanged=names.every((n,i)=>sha(readFileSync(resolve(HERE,n)))===hashes[i])&&sha(readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')))===sha(apk);
  const sealed=Boolean(before&&after&&before.fingerprint===after.fingerprint&&unchanged);
  const summary={dex_rows:java.rows.length,dex_differences:java.rows.filter(r=>!r.equal).length,mounted_traces:rows.length,
    different_traces:rows.filter(r=>!r.equal).length,frame_ticks:rows.reduce((s,r)=>s+r.frame_ticks,0),
    observed_samples:rows.reduce((s,r)=>s+r.samples,0),different_samples:rows.reduce((s,r)=>s+r.mismatches,0)};
  return {schema_version:1,pack:1,audit_kind:'apk-dex-arm64-native-mini-interrupt-lifecycle',
    status:sealed?(summary.dex_differences+summary.different_traces?'DIFFERENCES_FOUND':'CHECKED_DOMAINS_MATCH'):'INCOMPLETE',
    full_pack_parity:'NOT_PROVEN',source_before:before,source_after:after,tools_unchanged:unchanged,
    tool_sha256:Object.fromEntries(names.map((n,i)=>[n,hashes[i]])),apk_sha256:sha(apk),dex_sha256:sha(dex),native,java,
    host_function_lf_sha256:host.hashes_lf,lifecycle_lf_sha256:host.lifecycle_lf_sha256,
    census:{maps:corpus.maps,raw_map_digest:corpus.raw_map_digest,entries:[1,4,5].map(i=>ENTRY[i]),supplied_gas_source:GAS_SOURCE},
    summary,causes:classifyMiniLifecycle(rows),...playback,
    not_checked:['No Android/native CPU/browser/physical-device execution, final pixels/sound or full fresh-game route; full_pack_parity remains NOT_PROVEN',
      'DEX evaluator runs only reviewed successful methods; Android objects, GL, JNI and queue delivery are explicit doubles. Exceptions, races, IME and general DEX semantics are not certified',
      'APK Java ACTION_CANCEL and UP both emit20. Corresponding web pointercancel/up are supplied; identical OS generation/order/frequency is NOT claimed',
      'Hide/show rows pair Android Activity pause/resume with web visibility/page handlers; onWindowFocusChanged does not call pause. Window focus loss alone is NOT equated with nativeFocusLost',
      'Native reference is directly reviewed callback semantics plus the previous steam oracle, not host ARM64 or guest ARM32 emulation',
      'Inputs are frame-aligned 50ms, with bounded monotone time constant in each callback. Hidden spans have no mini frames; original ftime bridge reaches system_clock::now, but clock changes and actual FPS are not measured',
      'Native selected cell0 and lock arrow action are supplied to the oracle; no new full hit-geometry/pointer-edge/physical-coordinate proof',
      'Mounted state is earned by real view inputs. Original room C0/trigger stays unchanged; prior bits, inventory, explicit room and initial gas source are supplied',
      'Lock warmup is500ms (before repeats); native Hide clears direction, so subsequent repeats cannot change digits. Uninterrupted IDs4/5 repeat cadence and ID6 are separate audits',
      'Inactive zero-heat delay/stamp is normalized; sample counts include duplicate checkpoints, not bugs, full gameplay paths or coverage percentages',
      'Layout/canvas/audio/image transport are doubles; mini art absent; source changes outside this run and Packs1/2/3/4 exhaustive parity are not certified'],
    duration_ms:Math.round(performance.now()-start)};
}

async function main(){let root=process.cwd(),output;const seen=new Set(),args=process.argv.slice(2);for(let i=0;i<args.length;i++){
  const key=args[i];if(!['--root','--output'].includes(key)||seen.has(key)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Usage: --root PATH --output NEW.json');
  seen.add(key);const value=args[++i];if(key==='--root')root=value;else output=value;}
  if(output&&existsSync(output))throw new Error('Refusing to overwrite existing evidence');const r=await runMiniLifecycleAudit(root);
  if(output)writeFileSync(output,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(output?{output,status:r.status,summary:r.summary,causes:r.causes,duration_ms:r.duration_ms}:r,null,2));
  process.exitCode=r.status==='CHECKED_DOMAINS_MATCH'?0:r.status==='DIFFERENCES_FOUND'?1:2;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack);process.exitCode=2;});
