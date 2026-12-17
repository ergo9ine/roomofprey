#!/usr/bin/env node

// Personally read ARM lock input/Render counter vs actual mounted web controls.
// Supplied frame schedule and Android events; no browser/native CPU execution.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readPack1ApkMember, readPack1Dex } from './rop1-opening-resource-fast-audit.mjs';
import { readMiniLifecycleContract, createDexBridgeFactory } from './rop1-mini-lifecycle-fast-audit.mjs';
import { extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { nativeLockHit } from './rop1-input-fast-audit.mjs';
import { HOST_NAMES, ENTRY, GAS_SOURCE, loadMiniExitModules, createMiniExitDomFactory, createMiniExitHost } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';

const HERE=dirname(fileURLToPath(import.meta.url)),ROOTS=new Set();
const sha=x=>createHash('sha256').update(x).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const CAUSES=Object.freeze({hold:'P1-LOCK-REPEAT-COUNTER',taps:'P1-LOCK-TOUCH-RENDER-QUEUE',legacy:'P1-LOCK6-HOLD'});

export function readLockHoldContract(bytes){
  const n=readReviewedNative(bytes),w=a=>n.read(a,4).readUInt32LE();
  const branch=(a,t)=>{const v=w(a);assert.equal((v>>>25)&7,5);assert.equal((a+8+((v&0xffffff)<<8>>6))>>>0,t);};
  for(const [a,t]of [[0x4e160,0x4e168],[0x4e1ac,0x620bc],[0x4e1d8,0x52bf8],[0x4e10c,0x620bc],
    [0x54d90,0x4e014],[0x54da0,0x5503c],[0x5503c,0x53040],[0x53094,0x4df48],
    [0x54f80,0x557e0],[0x54f94,0x55000],[0x54fa0,0x55000],[0x54fbc,0x557f4],[0x557fc,0x55000],
    [0x54fe0,0x55804],[0x55808,0x52bf8],[0x5580c,0x54fe4],[0x54ffc,0x52b38]])branch(a,t);
  for(const [a,v]of [[0x4e15c,0xe3520000],[0x4e164,0xe8bd8070],[0x4e1c0,0xe1c200f0],[0x4e1d0,0xe1c340f0],
    [0x4e118,0xe1c300f0],[0x52c0c,0xe3e02000],[0x52c10,0xe1c320b4],
    [0x54fcc,0xe1d320b4],[0x54fd0,0xe1a01802],[0x54fd4,0xe3510862],
    [0x54fd8,0xd2822001],[0x54fdc,0xd1c320b4],[0x54ff0,0xe1d330b4],[0x54ff4,0xe3130003],
    [0x557f8,0xe3520ffa],[0x4df64,0xe5802000],[0x4df68,0xe5812000]])assert.equal(w(a),v,`ARM @${a.toString(16)}`);
  const got=literal=>w(0x766b0+w(literal));
  assert.equal(got(0x4e220),got(0x4dfd4));assert.equal(got(0x4e224),got(0x4e13c));
  const spans=[[0x4df48,0x94],[0x4e0c8,0x160],[0x52b38,0xe8],[0x54d88,0x34],
    [0x54f74,0x8c],[0x557e0,0x30],[0x53040,0x13c],[0x5344c,0x50],[0x534fc,0x50],
    [0x535d4,0x78],[0x5375c,0x68],[0x558c0,0xdc]];
  return {native_sha256:n.sha256,press_clock:got(0x4e220),release_clock:got(0x4e224),
    gate:'elapsed strictly >1000ms; positive press time and release time == -1',
    counter:'signed16 -1..99, advance only after gate, 99 resets to -1, repeat at new counter &3 ==0',
    reviewed:spans.map(([address,size])=>({address,size,sha256:sha(n.read(address,size))}))};
}

export function nativeCounterNext(value){assert.ok(Number.isInteger(value)&&value>=-1&&value<=99);return value<=98?value+1:-1;}
const position=(kind,index)=>({id:0,x:106+15*index,y:kind==='digit'?190:kind==='up'?172:208});
export class NativeLockHold {
  constructor(id){assert.ok([4,5,6].includes(id));this.id=id;this.digits=[0,0,0];this.selected=0;this.direction=null;
    this.counter=-1;this.pressedAt=0;this.releasedAt=0;this.pending=null;this.lastTime=0;this.changes=[];this.resets=[];}
  at(now){assert.ok(Number.isSafeInteger(now)&&now>=10000&&now<=100000000&&now>=this.lastTime);this.lastTime=now;}
  down(point,now){this.at(now);assert.ok(Number.isInteger(point.x)&&point.x>0&&point.x<240&&Number.isInteger(point.y)&&point.y>=0&&point.y<400);
    if(this.pending!==null)return false;this.pending={...point};
    if(this.id!==6){this.pressedAt=now;this.releasedAt=-1;this.counter=-1;}return true;
  }
  up(now){this.at(now);if(this.id!==6)this.releasedAt=now;}
  change(kind,now){assert.ok(['up','down'].includes(this.direction));const i=this.selected;this.digits[i]=(this.digits[i]+(this.direction==='up'?1:9))%10;
    this.changes.push({at:now,kind,index:i,digit:this.digits[i],counter:this.counter});}
  render(now){this.at(now);
    if(this.pending){const hit=nativeLockHit(this.pending.x,this.pending.y,this.selected);assert.ok(hit&&['digit','up','down'].includes(hit.kind),'Only reviewed interior targets');
      if(hit.kind==='digit'){this.selected=hit.index;this.direction=null;}
      else {this.direction=hit.dir;this.change('touch',now);}this.pending=null;
    }
    if(this.pressedAt>0&&this.releasedAt===-1&&now-this.pressedAt>1000){
      this.counter=nativeCounterNext(this.counter);if(this.counter===-1)this.resets.push(now);
      if((this.counter&3)===0&&this.direction!==null)this.change('repeat',now);
    }
    return this;
  }
  snapshot(){return {digits:[...this.digits],selectedDigit:this.selected,popup:-1};}
}

export async function replayLockHold(root,host,m,dex){
  const rows=[],createDom=createMiniExitDomFactory(root),createBridge=createDexBridgeFactory(dex);
  const run=(id,name,category,params,plan)=>{
    const env=createDom();let h;
    try{
      h=createMiniExitHost(host,m,env,id,{gasMs:60000});h.click('확인');h.advance(50);
      const n=new NativeLockHold(id),bridge=createBridge();n.render(h.now());
      // Selection is a normal button click on web and a paired original tap.
      if(params.index!==0){h.click(`자릿수 ${params.index+1}`);n.down(position('digit',params.index),h.now());n.up(h.now());h.advance(50);n.render(h.now());}
      const base=h.now(),webClockBase=h.mounted.controller.now(),row={name,id,category,params,frame_ticks:0,samples:0,mismatches:0,examples:[],inputs:[],checkpoints:[],web_frame_changes:[]};
      let previous=[...h.mounted.session.digits];const digest=createHash('sha256');
      const sample=()=>{const expected=n.snapshot(),s=h.mounted.session,actual={digits:[...s.digits],selectedDigit:s.selectedDigit,popup:s.popup};
        const v={at_ms:h.now()-base,expected,actual};row.samples++;digest.update(JSON.stringify(v)+'\n');
        if(!same(expected,actual)){row.mismatches++;if(row.examples.length<4)row.examples.push(v);}
        if(!same(previous,actual.digits)){row.web_frame_changes.push({at_ms:v.at_ms,digits:actual.digits});previous=[...actual.digits];}return v;
      };
      const frame=(ms=params.period??50)=>{assert.ok(Number.isInteger(ms)&&ms>0&&ms<=250);assert.equal(h.pending(),1);
        h.advance(ms-1,{mini:false});h.advance(1);n.render(h.now());row.frame_ticks++;sample();};
      const pointer=(type,dir=params.dir??'up')=>{
        const label=`자릿수 ${params.index+1} ${dir==='up'?'올리기':'내리기'}`;
        const el=type==='pointerdown'?h.walk(e=>e.getAttribute?.('aria-label')===label)[0]:h.container.children[0];assert.ok(el);
        // Since 731b6076 the native lock cells (ID>=4, nativeKeyRender) queue the
        // RAW frame coordinate of the pointer event until Render
        // (pointFromFrameEvent: clientX/Y over the 240x400 frame rect), exactly like
        // the APK touch bridge delivers it. An event without clientX/clientY yields
        // no point and the web lock never moves, so supply the same interior target
        // that the DEX bridge check below verifies for the native side.
        const action=type==='pointerdown'?0:type==='pointercancel'?3:1,point=position(dir,params.index);
        el.dispatchEvent({type,pointerId:7,bubbles:true,clientX:point.x,clientY:point.y});
        bridge.touch(action,{pointers:[point]});const event=bridge.native.at(-1);assert.equal(event.name,'touch');
        const [nativeType,nativeX,nativeY,nativePointer]=event.args;
        assert.deepEqual(event.args,[action===0?19:20,point.x,point.y,point.id],'Reviewed DEX delivery must preserve the supplied interior target');
        const delivered={id:nativePointer,x:nativeX,y:nativeY};
        const accepted=nativeType===19?n.down(delivered,h.now()):(n.up(h.now()),null);
        row.inputs.push({at_ms:h.now()-base,type,dir,native_accepted:accepted,native_pending:!!n.pending,
          native_digits:[...n.digits],web_digits:[...h.mounted.session.digits],native_press_at:n.pressedAt-base,web_clock_ms:h.mounted.controller.now()-webClockBase});
      };
      sample();plan({frame,pointer,wait:ms=>h.advance(ms,{mini:false}),at:()=>h.now()-base,
        mark:label=>row.checkpoints.push({label,...sample()})});row.final=sample();
      row.native_changes=n.changes.map(c=>({...c,at:c.at-base}));row.native_resets=n.resets.map(t=>t-base);
      row.equal=row.mismatches===0;row.trace_sha256=digest.digest('hex');row.bridge_calls=bridge.native;rows.push(row);
    }finally{try{h?.close();}finally{env.restore();}}
  };
  for(const id of [4,5,6])for(const index of [0,1,2])for(const dir of ['up','down'])for(const period of [45,50,55,100,125,250]){
    run(id,`hold-${id}-${index}-${dir}-${period}`,id===6?'legacy':'hold',{index,dir,period},a=>{
      a.pointer('pointerdown');for(let i=0;i<Math.floor(1000/period)+205;i++)a.frame();
      a.mark('before-release');a.pointer('pointerup');for(let i=0;i<5;i++)a.frame();a.mark('after-release');
    });
  }
  for(const id of [4,5])for(const index of [0,1,2])for(const dir of ['up','down'])for(const mode of ['spaced','two','three','opposite']){
    run(id,`taps-${id}-${index}-${dir}-${mode}`,mode==='spaced'?'control':'taps',{index,dir,period:50,mode},a=>{
      const count=mode==='two'||mode==='opposite'?2:3;
      for(let i=0;i<count;i++){const d=mode==='opposite'&&i===1?(dir==='up'?'down':'up'):dir;
        a.wait(mode==='spaced'||i===0?1:8);a.pointer('pointerdown',d);a.wait(7);a.pointer('pointerup',d);
        if(mode==='spaced')a.frame(42);}
      if(mode!=='spaced')a.frame(50-a.at());
      for(let i=0;i<29;i++)a.frame();a.mark('settled');
    });
  }
  for(const id of [4,5])for(const period of [50,100])for(const at of [1,25,500,999,1000,1001,1099,1100,1101,1250])for(const type of ['pointerup','pointercancel']){
    run(id,`release-${id}-${period}-${at}-${type}`,'release',{index:0,dir:'up',period,at,type},a=>{
      a.pointer('pointerdown');while(a.at()+period<=at)a.frame();const remainder=at-a.at();a.wait(remainder);a.pointer(type);
      a.frame(period-remainder);for(let i=0;i<10;i++)a.frame();a.mark('settled-after-release');
    });
  }
  return {rows,dom_shim_lf_sha256:createDom.shim_sha256};
}

export function classifyLockHold(rows){
  const different=rows.filter(r=>!r.equal),additional=[],previously_reported=[];
  if(different.some(r=>['hold','release'].includes(r.category)))additional.push(CAUSES.hold);
  if(different.some(r=>r.category==='taps'))additional.push(CAUSES.taps);
  if(different.some(r=>r.category==='legacy'))previously_reported.push(CAUSES.legacy);
  return {additional,previously_reported};
}
function fingerprint(root){return JSON.parse(execFileSync(process.execPath,[resolve(HERE,'source-fingerprint.mjs'),'--root',root,'--pack','1'],
  {encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024}));}
export async function runLockHoldAudit(root,{measureSource=true}={}){
  root=resolve(root);if(ROOTS.has(root))throw new Error('Use a fresh process for the same root; ESM cache');ROOTS.add(root);
  const start=performance.now(),names=['rop1-lock-hold-fast-audit.mjs','rop1-mini-lifecycle-fast-audit.mjs','rop1-opening-resource-fast-audit.mjs',
    'rop1-clock-lifecycle-fast-audit.mjs','rop1-steam-clock-fast-audit.mjs','rop1-mini-exit-fast-audit.mjs','rop1-minigame-fast-audit.mjs',
    'rop1-input-fast-audit.mjs','rop1-audio-fast-audit.mjs','rop1-room-effects-fast-audit.mjs','rop1-vm-boundaries-fast-audit.mjs',
    'rop1-npc-fast-audit.mjs','rop1-dialogue-choice-fast-audit.mjs','rop1-cursor-fast-audit.mjs','rop1-checkpoint-fast-audit.mjs',
    'rop1-room-visibility-fast-audit.mjs','source-fingerprint.mjs'];
  const hashes=names.map(n=>sha(readFileSync(resolve(HERE,n)))),before=measureSource?fingerprint(root):null;
  const apk=readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')),dex=readPack1Dex(apk);
  const guest=readPack1ApkMember(apk,'assets/guest/libroomofprey1.arm32'),hostBytes=readPack1ApkMember(apk,'lib/arm64-v8a/libmidas_bridge.so');
  assert.deepEqual(guest,readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  const native=readLockHoldContract(guest),bridge=readMiniLifecycleContract(guest,hostBytes),m=await loadMiniExitModules(root);
  const hostModules=await loadRop1AuditHostModules(root);
  const host={...extractHostFunctions(readRop1HostSources(root),HOST_NAMES),root,hostModules},corpus=readVmCorpus(root,m);
  const entries=[4,5,6].map(i=>ENTRY[i]);for(const e of entries)assert.deepEqual(corpus.sites.find(s=>s.opcode===19&&s.operands[0]===e.id),
    {map:e.map,chunk:e.chunk,offset:e.offset,opcode:19,operands:[e.id]});
  assert.deepEqual(corpus.sites.find(s=>s.map===17&&s.chunk===26&&s.opcode===22),GAS_SOURCE);
  const playback=await replayLockHold(root,host,m,dex),rows=playback.rows,after=measureSource?fingerprint(root):null;
  const unchanged=names.every((n,i)=>sha(readFileSync(resolve(HERE,n)))===hashes[i])&&sha(readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')))===sha(apk);
  const sealed=Boolean(before&&after&&before.fingerprint===after.fingerprint&&unchanged);
  const summary={mounted_traces:rows.length,different_traces:rows.filter(r=>!r.equal).length,frame_ticks:rows.reduce((s,r)=>s+r.frame_ticks,0),
    observed_samples:rows.reduce((s,r)=>s+r.samples,0),different_samples:rows.reduce((s,r)=>s+r.mismatches,0),
    categories:Object.fromEntries([...new Set(rows.map(r=>r.category))].map(c=>{const a=rows.filter(r=>r.category===c);return [c,{rows:a.length,differences:a.filter(r=>!r.equal).length}];}))};
  return {schema_version:1,pack:1,audit_kind:'native-lock-repeat-counter-and-one-pending-touch-per-render',
    status:sealed?(summary.different_traces?'DIFFERENCES_FOUND':'CHECKED_DOMAINS_MATCH'):'INCOMPLETE',full_pack_parity:'NOT_PROVEN',
    source_before:before,source_after:after,tools_unchanged:unchanged,tool_sha256:Object.fromEntries(names.map((n,i)=>[n,hashes[i]])),
    apk_sha256:sha(apk),native,bridge,host_function_lf_sha256:host.hashes_lf,
    census:{maps:corpus.maps,raw_map_digest:corpus.raw_map_digest,entries,supplied_gas_source:GAS_SOURCE},
    summary,causes:classifyLockHold(rows),...playback,
    not_checked:['No native CPU/Android/browser/physical device execution, real frame cadence/input frequency, final pixels/sound or fresh-game full route; full_pack_parity stays NOT_PROVEN',
      'Reference reads actual press callback time, positive bounded monotone integers; each supplied callback/Render is atomic. No OS clock jump, 64-bit overflow or exception/race/IME claim',
      'Frame-aligned hold start, periods45/50/55/100/125/250ms, at least205 eligible frames. No foreground gap>250ms, hiding or off-frame hold-start clock claim',
      'Native loop counts only eligible Render calls and resets99 to -1; web private lockHold counters are NOT directly read/injected. Compare actual digit/selection/popup after scheduled frames',
      'Post-input native/web digits are recorded separately: native touch waits for Render while web steps immediately. Timed bursts are at1/8,16/23,31/38ms within one50ms frame, not a measured player rate',
      'Pointerup/cancel do not clear original pending coordinate; valid positive-x interior points only. No new complete edge/DPR/multitouch hit census',
      'Original C0/trigger/opcode19 are unchanged. Explicit starting room/clearCount and original gas opcode are supplied, not earned by a full story playthrough',
      'DOM/canvas/layout/audio are doubles; mini art is absent. Initial selection is a web button click and corresponding original tap; Android bridge checks apply to subsequent held/tap input events',
      'ID6 repeated hold is an already reported cause, not a new defect. Timed release differences inherit the pre-release repeat phase and are not additional release defects',
      'Sample counts include repeated checkpoints; final equal digits do not erase intermediate differences, and mismatching samples are not distinct bugs or a completion percentage',
      'No game source fixes; remaining mini families/surfaces, normal whole-game paths and Packs1/2/3/4 exhaustive fidelity remain unproven'],duration_ms:Math.round(performance.now()-start)};
}

async function main(){let root=process.cwd(),output;const seen=new Set(),args=process.argv.slice(2);for(let i=0;i<args.length;i++){
  const key=args[i];if(!['--root','--output'].includes(key)||seen.has(key)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Usage: --root PATH --output NEW.json');
  seen.add(key);const value=args[++i];if(key==='--root')root=value;else output=value;}
  if(output&&existsSync(output))throw new Error('Refusing to overwrite existing evidence');const r=await runLockHoldAudit(root);
  if(output)writeFileSync(output,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(output?{output,status:r.status,summary:r.summary,causes:r.causes,duration_ms:r.duration_ms}:r,null,2));
  process.exitCode=r.status==='CHECKED_DOMAINS_MATCH'?0:r.status==='DIFFERENCES_FOUND'?1:2;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack);process.exitCode=2;});
