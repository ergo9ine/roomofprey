#!/usr/bin/env node

// Personally reviewed Pack1 ARM -> bounded independent clock/phase oracle.
// Actual mounted view/controller/host, controlled foreground scheduler. No CPU/browser.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { extractHostFunctions } from './rop1-audio-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { HOST_NAMES, ENTRY, GAS_SOURCE, loadMiniExitModules, createMiniExitDom, createMiniExitHost }
  from './rop1-mini-exit-fast-audit.mjs';

const HERE=dirname(fileURLToPath(import.meta.url)),ROOTS=new Set();
const sha=x=>createHash('sha256').update(x).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const HEAT_ELAPSED=[0,1,399,400,401,499,500,999,1000,1499,1500,3999,4000,4001,10000];
const COOL_ELAPSED=[0,1,499,500,1499,1500,2999,3000,3001,9999,10000,10001];
const RELEASE_HEAT=[0,399,400,401,499,500,999,1000,1499,1500,3999,4000];
export const CAUSES=Object.freeze({input:'P1-STEAM-INPUT-STALE-CLOCK',gap:'P1-STEAM-FRAME-GAP-DROP',phase:'P1-STEAM-SUCCESS-PHASE'});

function clock(t){assert.ok(Number.isSafeInteger(t)&&t>=10000&&t<=100000000,'Bounded positive, monotone native clock required');}
function heatValue(h){assert.ok(Number.isInteger(h)&&h>=0&&h<=4000,'Heat outside reviewed domain');}
function elapsedValue(t){assert.ok(Number.isSafeInteger(t)&&t>=0&&t<=100000,'Elapsed outside reviewed domain');}
function region(i){assert.ok(Number.isInteger(i)&&i>=0&&i<6);}

export function readSteamClockContract(bytes){
  const n=readReviewedNative(bytes),w=a=>n.read(a,4).readUInt32LE();
  const branch=(a,t)=>{const v=w(a);assert.equal((v>>>25)&7,5);assert.equal((a+8+((v&0xffffff)<<8>>6))>>>0,t);};
  for(const [a,t] of [[0x54020,0x620bc],[0x53f88,0x620bc],[0x543ac,0x620bc],[0x543dc,0x620bc],
    [0x54408,0x620bc],[0x53d54,0x620bc],[0x53fa8,0x53fc4],[0x54d1c,0x543cc],
    [0x546b0,0x543ac],[0x54798,0x543ac],[0x54dbc,0x542ac],[0x54ddc,0x53c10],
    [0x54e50,0x5535c],[0x553f4,0x5288c],[0x55570,0x55000],[0x53ea4,0x53860],
    [0x53d50,0x53cb4],[0x620c8,0x690b8],[0x690c4,0x1c9c8]])branch(a,t);
  for(const [a,v] of [[0x53f94,0xe1c406f8],[0x53fa4,0xe3510002],[0x53fbc,0xe1c303f8],
    [0x53fd4,0xe1c303f8],[0x54084,0xe0522000],[0x54088,0xe0c33001],[0x5408c,0xe1c520f0],
    [0x543f8,0xe1c322d0],[0x54424,0xe1c820f8],[0x54d18,0xe3520e19],
    [0x53df0,0xe183a0f6],[0x53df4,0xe18380fc],[0x53e64,0xe18300f6],[0x53e6c,0xe18300fc],
    [0x53ef4,0xe18380fc],[0x53ef8,0xe18380f1],[0x553f8,0xe2400001],[0x55430,0xe5cae09e]])assert.equal(w(a),v);
  assert.equal(0x528a0+w(0x52928),0x766b0);
  assert.equal(w(0x766b0+w(0x5292c)),0x6e620);
  assert.equal(w(0x766b0+w(0x53f10)),0x6e618);
  const thresholds=Array.from({length:5},(_,i)=>Number(n.read(0x6e620+8*i,8).readBigInt64LE()));
  const check=[...n.read(0x6e618,4)];assert.deepEqual(thresholds,[0,500,1000,1500,4000]);assert.deepEqual(check,[0,1,2,5]);
  // PLT PC1c9d0 +59000 +e1c =767ec. Bind the imported function, not its guessed name.
  for(const [a,v] of [[0x1c9c8,0xe28fc600],[0x1c9cc,0xe28cca59],[0x1c9d0,0xe5bcfe1c]])assert.equal(w(a),v);
  const sections=Array.from({length:bytes.readUInt16LE(48)},(_,i)=>{const p=bytes.readUInt32LE(32)+i*bytes.readUInt16LE(46);
    return {type:bytes.readUInt32LE(p+4),offset:bytes.readUInt32LE(p+16),size:bytes.readUInt32LE(p+20),link:bytes.readUInt32LE(p+24),stride:bytes.readUInt32LE(p+36)};});
  const imports=[];for(const s of sections.filter(s=>s.type===9))for(let p=s.offset;p<s.offset+s.size;p+=s.stride){
    if(bytes.readUInt32LE(p)!==0x767ec)continue;
    const info=bytes.readUInt32LE(p+4),syms=sections[s.link],strings=sections[syms.link];
    const at=strings.offset+bytes.readUInt32LE(syms.offset+(info>>>8)*syms.stride);
    imports.push({type:info&255,name:bytes.toString('ascii',at,bytes.indexOf(0,at))});
  }assert.deepEqual(imports,[{type:22,name:'ftime'}]);
  const spans=[[0x5288c,0xa4],[0x53f20,0x18c],[0x53cbc,0x244],[0x543ac,0xa8],[0x546a0,0x108],
    [0x54c68,0x3c],[0x54d14,0x10],[0x54d4c,12],[0x54d88,0xe8],[0x5535c,0x218],
    [0x620bc,16],[0x690b8,0x34],[0x1c9c8,12]];
  return {native_sha256:n.sha256,thresholds,check,clock:'ftime seconds*1000 + millitm; no per-frame delta clamp',
    reviewed:spans.map(([address,size])=>({address,size,sha256:sha(n.read(address,size))}))};
}

export function nativeHeldHeat(before,elapsed){
  heatValue(before);elapsedValue(elapsed);const age=before+elapsed;
  return age>400?Math.min(4000,age):before;
}
export function nativeGrace(stage){assert.ok([-1,0,1,2].includes(stage));return stage===2?10000:3000;}
export function nativeStage(heat){heatValue(heat);return heat>=1500?2:heat>=1000?1:heat>=500?0:-1;}
export function nativeCool({heat,delay,stamp},now){
  heatValue(heat);assert.ok([0,3000,10000].includes(delay));clock(now);
  assert.ok(stamp===0||(Number.isSafeInteger(stamp)&&stamp>=10000&&stamp<=now));
  if(heat===0||stamp===0)return {heat,delay,stamp};
  const elapsed=now-stamp;elapsedValue(elapsed);
  if(delay>0)return elapsed<delay?{heat,delay,stamp}:{heat,delay:0,stamp:now};
  const cooled=Math.max(0,heat-elapsed);return {heat:cooled,delay,stamp:cooled===0?0:now};
}

export class NativeSteamClock {
  constructor(){this.heat=Array(6).fill(0);this.stages=Array(6).fill(0);this.delay=Array(6).fill(0);
    this.release=Array(6).fill(0);this.selected=0;this.held=false;this.pressStamp=0;this.popup=-1;this.lastTime=0;}
  at(now){clock(now);assert.ok(now>=this.lastTime,'Backwards time excluded');this.lastTime=now;}
  press(index,now){this.at(now);region(index);assert.equal(this.popup,-1);assert.equal(this.held,false);
    this.selected=index;this.held=true;this.pressStamp=now-this.heat[index];}
  releaseKey(now){this.at(now);assert.equal(this.popup,-1);assert.equal(this.held,true);
    this.held=false;this.pressStamp=0;this.release[this.selected]=now;this.delay[this.selected]=nativeGrace(this.stages[this.selected]);}
  frame(now){this.at(now);
    if(this.popup===-1&&this.held){const age=now-this.pressStamp;elapsedValue(age);
      if(age>400)this.heat[this.selected]=Math.min(4000,age);}
    // MiniGame_Process reads LAST render's stages, BEFORE cooling/current Render.
    if([0,1,2,5].every(i=>this.stages[i]===2)){this.popup=2;this.held=false;}
    if(this.popup!==2)for(let i=0;i<6;i++){
      if(this.held&&i===this.selected)continue;
      const c=nativeCool({heat:this.heat[i],delay:this.delay[i],stamp:this.release[i]},now);
      this.heat[i]=c.heat;this.delay[i]=c.delay;this.release[i]=c.stamp;
    }
    this.stages=this.heat.map(nativeStage);
    return this;
  }
}

function newCheck(id,domain){return {id,domain,cases:0,mismatches:0,examples:[]};}
function compare(row,expected,actual,input){row.cases++;if(!same(expected,actual)){row.mismatches++;if(row.examples.length<3)row.examples.push({input,expected,actual});}}
const cell=(heat,delay,stamp)=>({heat,delay,stamp:heat===0?null:stamp??0});
export function compareSteamRules(Mini){
  const warm=newCheck('backdated-hold','initial heat 0..4000 x 15 elapsed values; supplied cell0'),
    release=newCheck('painted-stage-grace','6 cells x 4 independently supplied last stages x 12 heat boundaries'),
    cool=newCheck('grace-and-decay','heat 0..4000 x delay 0/3000/10000 x 12 elapsed values; supplied cell0');
  const s=new Mini({id:1});s.dispatch({type:'confirm'});
  for(let h=0;h<=4000;h++)for(const dt of HEAT_ELAPSED){
    s.heat.fill(0);s.releasedAt.fill(null);s.decayDelay.fill(0);s.heat[0]=h;
    s.dispatch({type:'press',index:0,atMs:100000});s.tick(100000+dt);
    compare(warm,nativeHeldHeat(h,dt),s.heat[0],{heat:h,elapsed:dt});
  }
  for(let index=0;index<6;index++)for(const stage of [-1,0,1,2])for(const h of RELEASE_HEAT){
    s.heat.fill(0);s.stages.fill(-1);s.heat[index]=h;s.stages[index]=stage;
    s.dispatch({type:'press',index,atMs:100000});s.dispatch({type:'release',atMs:100123});
    compare(release,{heat:h,delay:nativeGrace(stage),stamp:100123},
      {heat:s.heat[index],delay:s.decayDelay[index],stamp:s.releasedAt[index]},{index,stage,heat:h});
  }
  s.holding=null;
  for(let h=0;h<=4000;h++)for(const delay of [0,3000,10000])for(const dt of COOL_ELAPSED){
    s.heat.fill(0);s.releasedAt.fill(null);s.decayDelay.fill(0);s.heat[0]=h;s.releasedAt[0]=100000;s.decayDelay[0]=delay;
    const e=nativeCool({heat:h,delay,stamp:100000},100000+dt);s.tick(100000+dt);
    compare(cool,cell(e.heat,e.delay,e.stamp),cell(s.heat[0],s.decayDelay[0],s.releasedAt[0]),{heat:h,delay,elapsed:dt});
  }
  return [warm,release,cool];
}

const nativeView=n=>({heat:[...n.heat],stages:[...n.stages],delay:[...n.delay],holding:n.held?n.selected:null,popup:n.popup});
const webView=s=>({heat:[...s.heat],stages:[...s.stages],delay:[...s.decayDelay],holding:s.holding?.index??null,popup:s.popup});
export async function replaySteamClocks(root,host,m){
  const env=createMiniExitDom(root),rows=[];let h;
  const run=(name,category,params,plan)=>{
    h=createMiniExitHost(host,m,env,1,{gasMs:60000});h.click('확인');h.advance(50);
    const base=h.now(),n=new NativeSteamClock();n.frame(base);
    const row={name,category,params,frame_ticks:0,samples:0,mismatches:0,examples:[],inputs:[],checkpoints:[],native_success_ms:null,web_success_ms:null};
    const digest=createHash('sha256');
    const sample=()=>{
      const expected=nativeView(n),actual=webView(h.mounted.session),at_ms=h.now()-base;
      row.samples++;digest.update(JSON.stringify({at_ms,expected,actual})+'\n');
      if(!same(expected,actual)){row.mismatches++;if(row.examples.length<3)row.examples.push({at_ms,expected,actual});}
      if(n.popup===2&&row.native_success_ms===null)row.native_success_ms=at_ms;
      if(h.mounted.session.popup===2&&row.web_success_ms===null)row.web_success_ms=at_ms;
      assert.equal(h.pending(),1,'Single mounted scheduler subscription');
      return {at_ms,expected,actual};
    };
    const gap=ms=>{assert.ok(Number.isInteger(ms)&&ms>0);h.advance(ms-1,{mini:false});h.advance(1);n.frame(h.now());row.frame_ticks++;sample();};
    const key=(type,index=0)=>{
      // Timed keyboard cases use the real view keydown/up mapping for ASCII5.
      // Multi-cell phase plans use real pointer controls at a frame boundary;
      // the reference is supplied the corresponding selected cell, not screen coordinates.
      if(type==='pointerdown'){
        const b=h.walk(e=>e.getAttribute?.('aria-label')===`김 ${index+1}`)[0];assert.ok(b);
        const col=index%2,row=Math.floor(index/2);
        const x=90+col*60,y=151+row*48;
        b.dispatchEvent({type,pointerId:7,bubbles:true,clientX:x,clientY:y,rop1GuestPoint:{x,y}});n.press(index,h.now());
      }else{
        h.container.children[0].dispatchEvent({type,key:'5',code:'Digit5',pointerId:7,bubbles:true,preventDefault(){},stopPropagation(){}});
        if(type==='keydown')n.press(index,h.now());else n.releaseKey(h.now());
      }
      const s=h.mounted.session;
      row.inputs.push({at_ms:h.now()-base,type,index,native_press_stamp:n.held?n.pressStamp-base:null,
        web_press_stamp:s.holding?.startMs??null,native_release_stamp:n.release[index]?n.release[index]-base:null,web_release_stamp:s.releasedAt[index]});
      assert.equal(s.holding!==null,n.held,'The actual view must accept the intended input');
    };
    const api={gap,key,wait:ms=>h.advance(ms,{mini:false}),at:()=>h.now()-base,
      frames:(count,period=50)=>{for(let i=0;i<count;i++)gap(period);},
      mark:label=>row.checkpoints.push({label,...sample(),gas_remaining_ms:h.ctx.timerRemainingMs(),web_clock_ms:h.mounted.controller.now()})};
    sample();plan(api);row.final=sample();row.trace_sha256=digest.digest('hex');row.equal=row.mismatches===0;
    rows.push(row);h.close();h=null;
  };
  try{
    for(const period of [45,50,55,71,100,166])for(const offset of [0,1,Math.floor(period/2),period-1]){
      run(`press-${period}-${offset}`,'input',{period,offset},a=>{
        a.wait(offset);a.key('keydown');a.gap(period-offset);a.frames(Math.ceil(1600/period)-1,period);a.mark('heated');
      });
    }
    for(const offset of [0,1,25,49])run(`release-${offset}`,'input',{period:50,offset},a=>{
      a.key('keydown');a.frames(20);a.wait(offset);a.key('keyup');a.gap(50-offset);
      a.frames(61);a.mark('after-grace-and-one-cooling-pass');
    });
    for(const mode of ['held','cooling'])for(const delta of [250,251,1000,9000])run(`${mode}-gap-${delta}`,'gap',{mode,delta},a=>{
      a.key('keydown');a.frames(20);
      if(mode==='cooling'){a.key('keyup');a.frames(60);}
      a.mark('before-gap');a.gap(delta);a.mark('after-gap');
    });
    // Baselines earn all state by aligned input and repeatedly cross both grace lengths.
    for(const duration of [350,1000,1500,4000])run(`aligned-reheat-${duration}`,'control',{duration},a=>{
      a.key('keydown');a.frames(duration/50);a.key('keyup');a.frames(20);a.key('keydown');a.frames(10);
      a.key('keyup');a.frames(285);a.mark('cooled-to-zero');
    });
    for(const period of [50,100,125,250])run(`success-phase-${period}`,'phase',{period},a=>{
      for(const index of [0,1,2]){a.key('pointerdown',index);a.frames(Math.ceil(1600/period),period);a.key('pointerup',index);}
      a.key('pointerdown',5);a.frames(1500/period,period);a.mark('first-all-four-stages-two');a.gap(period);a.mark('following-render');
    });
  }finally{if(h)h.close();env.restore();}
  return {rows,dom_shim_lf_sha256:env.shim_sha256};
}

export function classifySteamClocks(rows){return Object.entries(CAUSES).filter(([kind])=>rows.some(r=>r.category===kind&&!r.equal)).map(([,id])=>id);}
function fingerprint(root){return JSON.parse(execFileSync(process.execPath,[resolve(HERE,'source-fingerprint.mjs'),'--root',root,'--pack','1'],
  {encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024}));}
export async function runSteamClockAudit(root,{measureSource=true}={}){
  root=resolve(root);if(ROOTS.has(root))throw new Error('Use a fresh process for the same root; ESM cache');ROOTS.add(root);
  const start=performance.now(),names=['rop1-steam-clock-fast-audit.mjs','rop1-mini-exit-fast-audit.mjs','rop1-minigame-fast-audit.mjs',
    'rop1-input-fast-audit.mjs','rop1-audio-fast-audit.mjs','rop1-room-effects-fast-audit.mjs','rop1-vm-boundaries-fast-audit.mjs',
    'rop1-npc-fast-audit.mjs','rop1-dialogue-choice-fast-audit.mjs','rop1-cursor-fast-audit.mjs','rop1-checkpoint-fast-audit.mjs','source-fingerprint.mjs'];
  const hashes=names.map(n=>sha(readFileSync(resolve(HERE,n)))),before=measureSource?fingerprint(root):null;
  const native=readSteamClockContract(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'))),m=await loadMiniExitModules(root);
  const host=extractHostFunctions(readFileSync(resolve(root,'src/app.js'),'utf8'),HOST_NAMES),corpus=readVmCorpus(root,m),e=ENTRY[1];
  const entry=corpus.sites.find(s=>s.opcode===19&&s.operands[0]===1);assert.deepEqual(entry,{map:e.map,chunk:e.chunk,offset:e.offset,opcode:19,operands:[1]});
  assert.deepEqual(corpus.sites.find(s=>s.map===17&&s.chunk===26&&s.opcode===22),GAS_SOURCE);
  const rules=compareSteamRules(m.mini.MiniGameSession),playback=await replaySteamClocks(root,host,m),after=measureSource?fingerprint(root):null;
  const unchanged=names.every((n,i)=>sha(readFileSync(resolve(HERE,n)))===hashes[i]),sealed=Boolean(before&&after&&before.fingerprint===after.fingerprint&&unchanged);
  const summary={rule_cases:rules.reduce((s,r)=>s+r.cases,0),rule_differences:rules.reduce((s,r)=>s+r.mismatches,0),
    mounted_traces:playback.rows.length,different_traces:playback.rows.filter(r=>!r.equal).length,
    frame_ticks:playback.rows.reduce((s,r)=>s+r.frame_ticks,0),
    observed_samples:playback.rows.reduce((s,r)=>s+r.samples,0),different_samples:playback.rows.reduce((s,r)=>s+r.mismatches,0)};
  return {schema_version:1,pack:1,audit_kind:'steam-native-event-time-foreground-frame-gap-process-render-order',
    status:sealed?(summary.rule_differences+summary.different_traces?'DIFFERENCES_FOUND':'CHECKED_DOMAINS_MATCH'):'INCOMPLETE',
    full_pack_parity:'NOT_PROVEN',source_before:before,source_after:after,tools_unchanged:unchanged,
    tool_sha256:Object.fromEntries(names.map((n,i)=>[n,hashes[i]])),native,host_function_lf_sha256:host.hashes_lf,
    census:{maps:corpus.maps,raw_map_digest:corpus.raw_map_digest,steam_entry:entry,supplied_entry:ENTRY[1],supplied_gas_source:GAS_SOURCE},
    summary,causes:classifySteamClocks(playback.rows),rules,...playback,
    not_checked:['No native CPU/browser/phone execution, actual final pixels/sound, mobile delivery/order/frequency or fresh-game full route',
      'Independent oracle assumes positive bounded monotone integer times, constant time within each callback/render; no OS clock jump or 64-bit overflow claim',
      'Rule rows supply state; some independent heat/last-stage combinations are not physically reachable. Inactive zero-heat release stamp is normalized, not reported as a game bug',
      'Mounted rows earn heat/stages/grace/results by real controls; starting map19, bits76/79, item32 and initial gas are supplied; original C0/trigger is unchanged',
      'Original map17/F26 timer5 opcode is supplied through actual VM/host, not reached in whole story; layout/canvas/audio are doubles and mini art is absent',
      'Off-frame clock cases use ASCII5 key callbacks; later lifecycle audit also finds immediate ID1 KeyPressed via setTouchPointTime; identical physical touch delivery is not asserted',
      'Long gaps are foreground scheduler delays without pause/hide callbacks; hidden/blur/pointer-cancel native input delivery, interrupts and full re-entry remain unverified',
      'Success rows supply corresponding native selected cell for web pointer controls; no new pointer geometry proof or native frame-rate/minimum-visible-duration claim',
      'Sample counts include initial/final/checkpoint observations of the same frame; they are not distinct executions, independent bugs or coverage percentages',
      'No game sources changed; Packs1/2/3/4 exhaustive parity remains NOT_PROVEN'],duration_ms:Math.round(performance.now()-start)};
}
async function main(){let root=process.cwd(),output;const seen=new Set(),args=process.argv.slice(2);for(let i=0;i<args.length;i++){
  const key=args[i];if(!['--root','--output'].includes(key)||seen.has(key)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Usage: --root PATH --output NEW.json');
  seen.add(key);const value=args[++i];if(key==='--root')root=value;else output=value;}
  if(output&&existsSync(output))throw new Error('Refusing to overwrite existing evidence');const r=await runSteamClockAudit(root);
  if(output)writeFileSync(output,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(output?{output,status:r.status,summary:r.summary,causes:r.causes,duration_ms:r.duration_ms}:r,null,2));
  process.exitCode=r.status==='CHECKED_DOMAINS_MATCH'?0:r.status==='DIFFERENCES_FOUND'?1:2;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack);process.exitCode=2;});
