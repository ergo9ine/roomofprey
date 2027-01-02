#!/usr/bin/env node

// Actual fresh-game entry and mounted minigame view; no browser or native CPU.
// The DOM, canvas, clock and image transport are explicit controlled doubles.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { parse } from 'espree';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { createRop1AuditContext, extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { loadRoomModules } from './rop1-room-effects-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { stepNpcScene } from './rop1-npc-fast-audit.mjs';
import { createDexBridgeFactory } from './rop1-mini-lifecycle-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = x => createHash('sha256').update(x).digest('hex');
const plain = x => JSON.parse(JSON.stringify(x));
export const APK_SHA = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
export const DEX_SHA = '0decbbdf1525efd726c209acd914986126024fbfd881625c27d316d00f2fd639';
export const CANDIDATE_IDS = Object.freeze(['opening-session-orphan-skipless', 'host-status-line-opening-hints',
  'minigame-timer-text-fallback-before-strip-decode', 'legacy-css-fallback-caps-frame-360px']);

export function readOpeningResourceContract(bytes) {
  const native = readReviewedNative(bytes), word = at => native.read(at, 4).readUInt32LE();
  const branch = (at, target) => { const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const [a,b] of [[0x3d184,0x34b70],[0x34b84,0x5e558],[0x34b98,0x63c7c],
    [0x55038,0x3d240],[0x5506c,0x55728],[0x5572c,0x55070],
    [0x3d284,0x3d298],[0x3d294,0x3d2a0],[0x37c44,0x37d80],[0x37d80,0x37a5c],
    [0x37ab8,0x37bac],[0x4d884,0x4d734]]) branch(a,b);
  const clipCalls = [0x3d3f8,0x3d444,0x3d47c,0x3d4d8,0x3d528,0x3d560,0x3d5bc,0x3d608];
  clipCalls.forEach(a => branch(a,0x340fc));
  for (const [a,w] of [[0x3d27c,0xe5940034],[0x3d46c,0xe3a0c063],[0x3d550,0xe3a0c05a],
    [0x37bbc,0xe5832000],[0x4d86c,0xe3a00069]]) assert.equal(word(a),w,`ARM word ${a.toString(16)}`);
  assert.equal(native.read(0x6e4a8,10).toString('ascii'),'i/_IMG_TN\0');
  assert.equal((0x3d180+word(0x3d188))>>>0,0x766b0,'TimerOn GOT base');
  assert.equal((0x766b0+word(0x3d18c))>>>0,0x6e4a8,'TimerOn argument names the actual timer strip');
  const spans = [[0x3d144,0x44],[0x34b70,0x44],[0x3d240,0x3cc],[0x55000,0x9c],[0x55728,8],
    [0x37a5c,0x164],[0x37c28,0x38],[0x37d80,0x24],[0x4d82c,0x5c]];
  return { native_sha256:native.sha256, clip_calls:clipCalls,
    reviewed:spans.map(([address,size])=>({address,size,sha256:sha(native.read(address,size))})) };
}

// Read bounded, pinned APK members in memory; never extract paths to disk.
export function readPack1ApkMember(apk,name) {
  assert.equal(sha(apk),APK_SHA,'Unreviewed Pack1 APK');
  const members={
    'classes.dex':{size:2110052,sha256:DEX_SHA},
    'lib/arm64-v8a/libmidas_bridge.so':{size:3877880,sha256:'06975fac9585a37b00875767bbff84fcf5dc27d17dc2491119b7a830a139e0f4'},
    'assets/guest/libroomofprey1.arm32':{size:951498,sha256:'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930'},
    'assets/data.vfs.mp3':{size:3871981,sha256:'5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b'},
  };
  assert.ok(Object.hasOwn(members,name),'Unreviewed APK member');const expected=members[name];
  let end=-1;
  for(let p=apk.length-22;p>=Math.max(0,apk.length-65557);p--) if(apk.readUInt32LE(p)===0x06054b50
    &&p+22+apk.readUInt16LE(p+20)===apk.length){end=p;break;}
  assert.ok(end>=0,'ZIP end missing');assert.equal(apk.readUInt16LE(end+4),0);assert.equal(apk.readUInt16LE(end+6),0);
  const count=apk.readUInt16LE(end+10),dir=apk.readUInt32LE(end+16);assert.notEqual(count,65535);
  let p=dir;const matches=[];
  for(let i=0;i<count;i++) {
    assert.equal(apk.readUInt32LE(p),0x02014b50);const n=apk.readUInt16LE(p+28),extra=apk.readUInt16LE(p+30),comment=apk.readUInt16LE(p+32);
    if(apk.subarray(p+46,p+46+n).toString('utf8')===name) matches.push({flags:apk.readUInt16LE(p+8),method:apk.readUInt16LE(p+10),
      compressed:apk.readUInt32LE(p+20),size:apk.readUInt32LE(p+24),local:apk.readUInt32LE(p+42)});
    p+=46+n+extra+comment;
  }
  assert.equal(matches.length,1);assert.equal(p,dir+apk.readUInt32LE(end+12));const e=matches[0];
  assert.equal(e.flags&1,0);assert.ok([0,8].includes(e.method));assert.equal(e.size,expected.size);
  assert.equal(apk.readUInt32LE(e.local),0x04034b50);
  const begin=e.local+30+apk.readUInt16LE(e.local+26)+apk.readUInt16LE(e.local+28);
  const packed=apk.subarray(begin,begin+e.compressed);
  const data=e.method===8?inflateRawSync(packed,{maxOutputLength:e.size}):Buffer.from(packed);
  assert.equal(data.length,e.size);assert.equal(sha(data),expected.sha256);
  return data;
}
export function readPack1Dex(apk){return readPack1ApkMember(apk,'classes.dex');}
export function readFitDex(apk) {
  const dex=readPack1Dex(apk);
  // Reviewed exact v6 fit bodies: FixedRenderGeometry holds the scale/margin
  // math (<init>), the double-precision rounded fit, and the view-split touch
  // projections; onMeasure builds it once from the first positive measure and
  // onSurfaceChanged arms the buffer only on a size match.
  const bodies={
    init:{id:159,code:247340,units:54,hex:'70102a0202003d032b003d0429003d0527003d0625005923280059242200592524005926230082338255a900030582448266a901040671200d0210000a0059202700c805c7531505003fc85359232500c806c764c854592426000e00220286001a03260e7020c50132002702'},
    fit:{id:160,code:247192,units:65,hex:'3d073b003c08030028378370526228008322ce208382526422008344ce4271400c0210320b00526228008322cd027120170232000b02842271200e0227000a07121271200a0272000a07526622008363cd037120170243000b00840671200e0268000a0671200a0262000a0624206b0567000c061106120624206b0566000c061106'},
    touchX:{id:161,code:247032,units:31,hex:'523024001211b110523228008222c82471200a0251000a058255c95452352500c75452332700c934874371200e0230000a03120471200a0234000a030f03'},
    touchY:{id:162,code:247112,units:31,hex:'523023001211b110523222008222c82471200a0251000a058255c95452352600c75452332700c934874371200e0230000a03120471200a0234000a030f03'},
    measure:{id:191,code:249836,units:58,hex:'7110560006000a007110560007000a0154523e00390218003d0016003d011400220245001303f0001304900170549f0002315b523e006e10b80005000c0272305400020154523e00390206006f30360065070e0054563e006e30a00006010c061207440706071210440606006e30d10075060e00'},
    changed:{id:195,code:250000,units:52,hex:'54233e00121038030c00523128003314080052332200333504000103280212035c233c0055233c0038031f0055233d0039031b0055234100390303002815542343006e10e40003000c036e101c0103000c037140040154335c2042000e000d037020b60032000e00'},
  };
  for(const b of Object.values(bodies)){
    assert.equal(dex.subarray(b.code+16,b.code+16+b.units*2).toString('hex'),b.hex,'Reviewed v6 fit body '+b.id);
    assert.equal(dex.readUInt32LE(b.code+12),b.units,'Reviewed v6 fit size '+b.id);
  }
  // onMeasure logical constants: const/16 #240 @249888, const/16 #400 @249892.
  assert.equal(dex.subarray(249888,249892).toString('hex'),'1303f000');
  assert.equal(dex.subarray(249892,249896).toString('hex'),'13049001');
  const str=id=>{let q=dex.readUInt32LE(dex.readUInt32LE(60)+id*4);while(dex[q++]&128){}let z=q;while(dex[z])z++;return dex.subarray(q,z).toString('utf8');};
  const type=id=>str(dex.readUInt32LE(dex.readUInt32LE(68)+id*4));
  const methodRef=(id,owner,name,returns,parameters)=>{
    const method=dex.readUInt32LE(92)+id*8;
    assert.equal(type(dex.readUInt16LE(method)),owner);assert.equal(str(dex.readUInt32LE(method+4)),name);
    const proto=dex.readUInt32LE(76)+dex.readUInt16LE(method+2)*12;assert.equal(type(dex.readUInt32LE(proto+4)),returns);
    const params=dex.readUInt32LE(proto+8);assert.equal(dex.readUInt32LE(params),parameters.length);
    assert.deepEqual(parameters.map((_,i)=>type(dex.readUInt16LE(params+4+2*i))),parameters);
  };
  methodRef(525,'Ljava/lang/Math;','min','F',['F','F']);
  methodRef(524,'Ljava/lang/Math;','min','D',['D','D']);
  methodRef(535,'Ljava/lang/Math;','round','J',['D']);
  methodRef(526,'Ljava/lang/Math;','min','I',['I','I']);
  methodRef(522,'Ljava/lang/Math;','max','I',['I','I']);
  const classData=className=>{let data=0;
    for(let i=0;i<dex.readUInt32LE(96);i++){const at=dex.readUInt32LE(100)+i*32;
      if(type(dex.readUInt32LE(at))===className)data=dex.readUInt32LE(at+24);}
    assert.ok(data);let q=data;
    const uleb=()=>{let value=0;for(let i=0;i<5;i++){const b=dex[q++];value+=(b&127)*2**(7*i);if(!(b&128))return value;}throw new Error('Invalid DEX uleb');};
    const counts=[uleb(),uleb(),uleb(),uleb()];for(let i=0;i<counts[0]+counts[1];i++){uleb();uleb();}
    const methods=[];for(const count of counts.slice(2)){let id=0;for(let i=0;i<count;i++){id+=uleb();uleb();const code=uleb();methods.push({id,code});}}
    return methods;};
  const geometry=classData('Lio/github/kimd0/modernroomofprey/FixedRenderGeometry;');
  assert.deepEqual(geometry.filter(x=>[159,160,161,162].includes(x.id)),
    [{id:159,code:247340},{id:160,code:247192},{id:161,code:247032},{id:162,code:247112}]);
  const surface=classData('Lio/github/kimd0/modernroomofprey/MainActivity$GameSurface;');
  assert.deepEqual(surface.filter(x=>x.id===191),[{id:191,code:249836}]);
  assert.deepEqual(surface.filter(x=>x.id===195),[{id:195,code:250000}]);
  assert.equal(str(dex.readUInt32LE(dex.readUInt32LE(92)+191*8+4)),'onMeasure');
  assert.equal(str(dex.readUInt32LE(dex.readUInt32LE(92)+195*8+4)),'onSurfaceChanged');
  return {apk_sha256:APK_SHA,dex_sha256:DEX_SHA,code_offset:250000,
    reviewed_fit_sha256:sha(dex.subarray(247192+16,247192+16+65*2)),
    geometry_init:247340,fit:247192,touchX:247032,touchY:247112,on_measure:249836,
    logical:[240,400],min_method:'java/lang/Math.min(FF)F',min_double_method:'java/lang/Math.min(DD)D',
    round_method:'java/lang/Math.round(D)J',touch_clamps:[239,399]};
}

const OPENING_HOST_NAMES=Object.freeze(['enterGame','gameTouchClock','nativeUseDataForSession','notify','minigameTimerStrip','minigameAssets','mountMinigame',
  'pauseTimer','resumeTimer','shouldResumeTimer','timerRemainingMs','stopTimer',
  'miniTimerPaintIsCurrent','retainMiniTimerSurface','consumeMiniTimerPaint','handleMiniTimerPaint']);
const OPENING_TIMER_NAMES=Object.freeze(['mgTimerStripDecoded','mgTimerStripTask']);

function openingModuleText(entry,index){
  const text=typeof entry==='string'?entry:entry?.text;
  if(typeof text!=='string')throw new TypeError(`extractOpeningResourceHost source[${index}] requires a string or { name, text }`);
  return text;
}

function walkOpeningAst(node,visit){
  if(!node||typeof node!=='object'||typeof node.type!=='string')return;
  visit(node);
  for(const [key,value]of Object.entries(node)){
    if(key==='loc'||key==='range'||key==='start'||key==='end')continue;
    if(Array.isArray(value))value.forEach(child=>walkOpeningAst(child,visit));
    else if(value&&typeof value==='object'&&typeof value.type==='string')walkOpeningAst(value,visit);
  }
}

export function extractOpeningResourceHost(source=readRop1HostSources()) {
  const h=extractHostFunctions(source,[...OPENING_HOST_NAMES]);
  if(Array.isArray(source)){
    const declarations=[];let openingImports=0;
    for(const [index,entry]of source.entries()){
      const text=openingModuleText(entry,index);
      const ast=parse(text,{ecmaVersion:'latest',sourceType:'module'});
      openingImports+=ast.body.filter(n=>n.type==='ImportDeclaration'&&String(n.source.value).endsWith('opening.js')).length;
      walkOpeningAst(ast,node=>{
        if(node.type!=='Property'||node.computed)return;
        const name=node.key?.name;
        if(!OPENING_TIMER_NAMES.includes(name))return;
        // state.js creates the minigame bucket: mgTimerStripDecoded/Task: null.
        assert.equal(node.value?.type,'Literal');assert.equal(node.value.value,null);
        declarations.push(text.slice(node.start,node.end));
      });
    }
    assert.equal(openingImports,0,'Production host sources must not import ./game/opening.js');
    assert.equal(declarations.length,2,'Review the state.js minigame timer-cache owner');
    return {...h,opening_import:null,timer_cache_declarations:declarations};
  }
  const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
  const openings=ast.body.filter(n=>n.type==='ImportDeclaration'&&n.source.value==='./game/opening.js');
  assert.equal(openings.length,0);
  const decls=ast.body.filter(n=>n.type==='VariableDeclaration').flatMap(n=>n.declarations).filter(n=>OPENING_TIMER_NAMES.includes(n.id.name));
  assert.equal(decls.length,2);for(const d of decls)assert.equal(d.init.value,null);
  return {...h,opening_import:null,timer_cache_declarations:decls.map(d=>source.slice(...d.range))};
}

export function makeOpeningHost(host,m,route=0) {
  const profile=m.profile.createProfile();if(route)m.profile.setSwitchEndOn(profile,1);
  const notices=[],noop=()=>{},statusEl={set textContent(v){notices.push(v);},get textContent(){return notices.at(-1)??'';}};
  let token=0;
  const c=createRop1AuditContext({
    manifest:m.manifest,sprites:m.sprites,maps:new Map(m.mapsJson.maps.map(x=>[x.id,x])),
    bitmapFont:m.bitmapFont,catalogs:m.catalogs,mapsJsonRaw:m.originalContext.mapsJson,spritesJsonRaw:m.originalContext.spritesJson,
    imageDimensions:m.originalContext.imageDimensions,characterData:m.originalContext.characterData,GAME_PACK:m.registry.ROP1_PACK,
    profile,screen:'title',INSPECT:false,halt:null,noticeSeq:0,
    gate:{issue:()=>++token,isCurrent:t=>t===token},request:0,quickSaveGen:0,quickSaveState:null,terminalOccurrence:0,
    session:null,retainedNativeUseData:[-1,-1,-1],lastSnap:null,lastMapId:null,pageIndex:0,pagesCache:{},lastGeometry:null,
    pendingActions:[],menuRepaintWanted:null,gameFrame:0,lastDialogueKey:null,lastPlacedMapId:null,revealShown:0,paused:false,
    playtimeMs:0,lastPlaytimeTick:0,armedUseSlot:null,armedCombineSlot:null,transferDraft:null,useCursorArmed:false,
    lastPanelSig:null,lastTick:0,performance:{now:()=>100000},Date:{now:()=>100000},
    dialogueKeyOf:s=>s.dialogue?`${s.mapId}:${s.dialogue.textId}`:null,
    dom:{status:statusEl},
    ports:{portraits:{reset:noop},placedSprites:{reset:noop},
      minimapController:{forceClose:noop,isOpen:()=>false}},
    api:{detachChoiceOwner:noop,hideFrameError:noop,stopTimer:noop,destroyMinigame:noop,closeNativeMenuSilent:noop,
      closeTitleMenuSilent:noop,destroyTerminalPresentations:noop,closeRankingOverlay:noop,closeExitOverlay:noop,
      syncChrome:noop,ensureTrack:noop,buildInspector:noop,trackKeyFor:()=>null,
      pauseWithBoundary:e=>{throw e;},reportError:e=>{throw e;}},
  },m.hostModules??null);
  // Boot-captured DOM handles are lane lookups too; this fixture only needs
  // the title/game chrome words to be writable objects.
  Object.assign(c.dom,{titleBtn:{},startBtn:{},newcycleBtn:{},pauseBtn:{},nextBtn:{},live:{textContent:''}});
  return {ctx:c,notices};
}

export async function replayOpening(host,m,corpus) {
  const rows=[];
  for(const route of [0,1]) for(const skipFirstDelay of [false,true]) {
    const h=makeOpeningHost(host,m,route);await h.ctx.enterGame(route);const s=h.ctx.session;
    assert.ok(s instanceof m.core.GameSession);assert.equal(s.mapId,null);assert.equal(s.wait,'loader');
    assert.deepEqual(s.pendingLoader,{kind:6,reason:'new-game',originMapId:null,targetMapId:105,route});
    assert.deepEqual(s.drainEffects(),[],'Title callback reserves loader6 without executing C0');
    const reserved=plain(s.snapshot());
    // The next actual public VM tick initializes C0 and services its first
    // EventMgr Render: delay5 becomes4. This is not a host RAF timing claim.
    s.tick();
    assert.equal(s.mapId,105);assert.equal(s.wait,'delay');assert.equal(s.delayTicks,4);
    assert.deepEqual(s.drainEffects().filter(e=>e.type==='frameBoundary').map(e=>[e.kind,e.phase,e.targetMapId]),
      [[6,'initialized',105]]);
    const initial=plain(s.snapshot()),maps=[105],dialogues=[],popups=[],waits={};let steps=0;
    if(skipFirstDelay)s.setSkipEvent(true);
    while(!(s.mapId===0&&s.wait===null)&&steps<12000) {
      const v=s.snapshot();assert.equal(v.error,null);assert.ok([105,106,0].includes(v.mapId));
      waits[v.wait??'idle']=(waits[v.wait??'idle']??0)+1;
      if(v.wait==='dialogue')dialogues.push({map:v.mapId,chunk:v.funcId,text:v.dialogue.textId});
      if(v.wait==='popup')popups.push({map:v.mapId,keyword:v.popup?.keywordId??v.popup?.id??null});
      // Do not acknowledge a dialogue while skip owns it: its actual tick must drain it.
      if(s.skipping)s.tick();else stepNpcScene(s);
      steps++;if(s.mapId!==maps.at(-1))maps.push(s.mapId);
    }
    assert.ok(steps<12000,'Opening stalled');assert.equal(s.error,null);assert.deepEqual(maps,[105,106,0]);
    const expected=corpus.sites.filter(i=>[105,106].includes(i.map)&&i.chunk===1-route&&[34,35,37,39].includes(i.opcode))
      .map(i=>({map:i.map,chunk:i.chunk,text:i.operands.at(-1)}));
    if(!skipFirstDelay)assert.deepEqual(dialogues,expected,'Every original opening dialogue in order');
    const old=new m.opening.OpeningSession({...m.originalContext,clearCount:route});old.startNewGame();
    assert.equal(old.delayTicks,5,'Direct legacy bootstrap does not service a Render');old.setSkipEvent(true);old.tick();
    const live=new m.core.GameSession(m.originalContext);live.startNewGame({route});
    assert.equal(live.delayTicks,5,'Direct VM bootstrap retains delay5');live.setSkipEvent(true);live.tick();
    rows.push({route,skip_first_delay:skipFirstDelay,steps,maps,wait_counts:waits,dialogues,popups,
      reserved:{map:reserved.mapId,wait:reserved.wait,loader:reserved.pendingLoader},
      initial:{map:initial.mapId,wait:initial.wait,delay:initial.delayTicks},final:{map:s.mapId,wait:s.wait,skipping:s.skipping},
      original_dialogue_count:expected.length,boot_notices:h.notices,
      first_skip_tick:{legacy:{map:old.mapId,chunk:old.funcId,wait:old.wait,delay:old.delayTicks},
        production:{map:live.mapId,chunk:live.snapshot().funcId,wait:live.wait,delay:live.delayTicks}},
      scope:'Actual enterGame reservation, one public VM loader-initialization tick, and unmodified original C0/scripts; subsequent synthetic acknowledgements/paint receipts, unlocked profile supplied for route1; no native execution or host frame timing claim'});
  }return rows;
}

export function nativeTimerDraws(ms,{armed=true,image=true}={}) {
  assert.ok(Number.isInteger(ms)&&ms>=0&&ms<=255*60000,'Reviewed nonnegative timer domain only');
  if(!armed||!image)return [];
  const minute=Math.floor(ms/60000)%60,second=Math.floor(ms/1000)%60,hundredth=Math.floor(ms/10)%100;
  const sx=[Math.floor(minute/10)*9,minute%10*9,99,Math.floor(second/10)*9,second%10*9,90,Math.floor(hundredth/10)*9,hundredth%10*9];
  return [178,187,196,199,208,217,222,231].map((x,i)=>[sx[i],0,9,11,x,6,9,11]);
}

export async function replayMountedTimer(root,host,m) {
  const {createPack1NativeRandom}=await import(pathToFileURL(resolve(root,'src/packs/rop1/domain/native-random.js')).href);
  // The real host joins the timer-strip decode to each family's LoadRes-equivalent art paint
  // (minigameAssets().timerStripReady), so the replay needs real family art: software canvases
  // decode the shipped PNGs; only the clock, the strip transport and the capture hooks are doubles.
  const {createRasterMiniEnvironment}=await import('./rop1-ui-cpu-audit.mjs');
  const {Rop1Fb565}=await import(pathToFileURL(resolve(root,'src/packs/rop1/presentation/render/fb565.js')).href);
  const origBlit = Rop1Fb565.prototype.blitImage;
  const origDrawTextLine = Rop1Fb565.prototype.drawTextLine;
  let activeOps = null;
  const originals=new Map(['document','window','Image'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const rows=[];let handle=null,env=null;
  try {
    Rop1Fb565.prototype.blitImage = function (img, x, y, opts = {}) { if (activeOps && img?.timerAudit === true) { const o = opts ?? {}; activeOps.push({ kind: 'image', timer: true, args: [o.sx ?? 0, o.sy ?? 0, o.sw ?? img.width, o.sh ?? img.height, Math.trunc(x), Math.trunc(y), o.dw ?? o.sw ?? img.width, o.dh ?? o.sh ?? img.height] }); } return origBlit.call(this, img, x, y, opts); };
    Rop1Fb565.prototype.drawTextLine = function (font, text, x, y, opts = {}) { if (activeOps && Math.trunc(x) === 178 && Math.trunc(y) === 6) { activeOps.push({ kind: 'text', text, x: 178, y: 17, color: opts?.color ?? '#fff' }); } return origDrawTextLine.call(this, font, text, x, y, opts); };
    for(let id=0;id<7;id++)for(const scenario of ['resolved-renderer','pending-renderer','rejected-renderer','predecoded-host','no-timer']) {
      env=createRasterMiniEnvironment(root);const ops=[],create=env.dom.document.createElement;let displayAdapterCalls=0;activeOps=ops;
      env.dom.document.createElement=tag=>{const e=create(tag);if(tag==='canvas'){
        const ctx=e.getContext('2d'),draw=ctx.drawImage.bind(ctx);
        ctx.fillText=(text,x,y)=>ops.push({kind:'text',text,x,y,color:ctx.fillStyle});
        ctx.drawImage=(image,...args)=>{ops.push({kind:'image',timer:image?.timerAudit===true,args});return draw(image,...args);};
        // attachRop1Display is invoked by the real minigames lane after the
        // presentation commit; count the actual adapter entry, no pixels.
        e.closest=()=>{displayAdapterCalls++;return null;};e.style=e.style??{};
      }return e;};
      const record=m.assets.singleImage(m.manifest,'i/_IMG_TN');assert.deepEqual([record.width,record.height],[107,11]);
      const strip=env.raster.createCanvas(107,11);strip.timerAudit=true;
      const renderer=new m.renderer.Renderer(env.raster.createCanvas(240,400));
      let resolveImage;const delayed=new Promise(r=>{resolveImage=r;});
      const transport=scenario==='pending-renderer'?delayed:scenario==='rejected-renderer'?Promise.reject(new Error('supplied decode failure')):Promise.resolve(strip);
      transport.catch(()=>{});renderer.cache.set(record.src,transport);
      const container=new env.support.El('div'),empty=()=>{};
      // The real modular lanes own the timer-strip cache, mountMinigame and the
      // timer receipts; only the clock, renderer-cache promise and audio/layout
      // hosts are supplied doubles.
      const c=createRop1AuditContext({
        manifest:m.manifest,bitmapFont:m.bitmapFont,sprites:m.sprites,renderer,
        mgTimerStripDecoded:scenario==='predecoded-host'?strip:null,mgTimerStripTask:null,
        session:new m.core.GameSession({...m.originalContext,nativeRandom:createPack1NativeRandom()}),
        request:1,gameFrame:0,mg:null,timerRun:{running:scenario!=='no-timer',minutes:scenario==='no-timer'?0:1,endsAt:159990,remainingMs:0},
        timerExpired:false,pendingRoomTimerResume:null,pendingNativeMenuOpen:null,
        screen:'game',halt:null,paused:false,secondary:null,lastPanelSig:null,
        gate:{issue:()=>1,isCurrent:token=>token===1},Date:{now:()=>100000},performance:{now:()=>100000},
        dom:{canvas:renderer.canvas,panelMinigame:container,frameWrap:{},panels:{}},
        ports:{paintOwner:{busy:()=>false},minimapController:{isOpen:()=>false}},
        api:{ensureTrack:empty,playEffectSound:empty,closeNativeMenuSilent:empty,
          syncChrome:empty,onMiniExit:empty,pauseWithBoundary:e=>{throw e;},reportError:e=>{throw e;},
          quickSaveOwnsInput:()=>false,frameErrorOwnsGameplay:()=>false,getAudioOwner:()=>({stopBgm:empty})},
      },m.hostModules??null);
      const take=()=>{const copy=ops.splice(0);return {text:copy.filter(x=>x.kind==='text'&&x.x===178&&x.y===17),
        clips:copy.filter(x=>x.kind==='image'&&x.timer).map(x=>x.args)};};
      c.api.mountMinigame(id);handle=c.state.minigame.mg?.view;assert.ok(handle,'Actual host did not mount view');
      const initial=take();await env.raster.settle();handle.controller.sync();const afterImport=take();
      await env.raster.settle();handle.controller.sync();const afterPromise=take();
      if(scenario==='pending-renderer')resolveImage(strip);
      if(scenario==='rejected-renderer')renderer.cache.set(record.src,Promise.resolve(strip));
      await env.raster.settle();handle.controller.sync();const afterRecovery=take();
      const expected=nativeTimerDraws(59990,{armed:scenario!=='no-timer'});
      for(const stage of [initial,afterImport,afterPromise,afterRecovery])for(const draw of stage.clips)assert.ok(expected.some(x=>JSON.stringify(x)===JSON.stringify(draw)),'Unexpected timer clip');
      rows.push({id,scenario,popup:handle.session.snapshot().popup,remaining_ms:scenario==='no-timer'?null:59990,
        initial,after_import:afterImport,after_promise:afterPromise,after_recovery:afterRecovery,
        host_timer:plain(c.timerRun),native_successful_load_draws:expected,display_adapter_calls:displayAdapterCalls,
        scope:'Actual mountMinigame -> view and timer helpers over decoded family art; controlled clock/renderer cache promise and layout/audio doubles; draw commands, not presented frames'});
      handle.destroy();handle=null;env.restore();env=null;
    }
  }finally{activeOps=null;Rop1Fb565.prototype.blitImage=origBlit;Rop1Fb565.prototype.drawTextLine=origDrawTextLine;try{handle?.destroy();}finally{env?.restore();for(const[k,v]of originals)if(v)Object.defineProperty(globalThis,k,v);else delete globalThis[k];}}
  return {rows,dom_shim_lf_sha256:{raster_environment:'tools/rop-audit/rop1-ui-cpu-audit.mjs createRasterMiniEnvironment'}};
}

export function reviewHostChrome(css,html) {
  const clean=css.replace(/\/\*[\s\S]*?\*\//g,''),match=/(?:^|\n)\.frame-wrap\s*\{([^}]+)\}/.exec(clean);assert.ok(match);
  const widths=match[1].split(';').map(x=>/^\s*width\s*:\s*(.+)$/.exec(x)).filter(Boolean).map(x=>x[1].trim());
  assert.deepEqual(widths,['min(92vw, calc((100vh - 24px) * 0.6), 360px)','min(100vw, calc(100vh * 0.6))','min(100vw, calc(100svh * 0.6))']);
  assert.match(clean,/@supports\s*\(width: min\(100vw, calc\(100dvh \* 0\.6\)\)\)\s*\{\s*\.frame-wrap\s*\{\s*width: min\(100vw, calc\(100dvh \* 0\.6\)\);/);
  const status=/html:not\(\[data-inspect="1"\]\) #status\s*\{([^}]+)\}/.exec(clean);assert.ok(status);
  assert.match(status[1],/clip:\s*rect\(0 0 0 0\)/);assert.match(status[1],/width:\s*1px/);assert.match(status[1],/height:\s*1px/);
  assert.match(html,/<p id="status"[^>]+aria-live="polite"/);
  return {base_width_declarations:widths,base_legacy_winning_declaration:widths[1],status_normal:'1px clipped aria-live',
    reviewed_rules_lf_sha256:sha((match[0]+status[0]).replace(/\r\n/g,'\n')),
    css_lf_sha256:sha(css.replace(/\r\n/g,'\n')),html_lf_sha256:sha(html.replace(/\r\n/g,'\n'))};
}

export function replayFit(frameShell, dex) {
  // Execute pinned v6 methods rather than hand-coding a fresh logical fit.
  // Fresh Android buffers cover the supplied viewport; the logical content
  // inside them initially agrees with the browser's current-layout box.
  // Retained-buffer histories below are documented adaptations, not parity.
  const createBridge = createDexBridgeFactory(dex);
  const rows = [[240,400],[390,844],[1280,800],[1080,1920],[1920,1080],[320,568]].map(([w,h]) => {
    const b = createBridge();
    b.surface.fields.delete(62);
    b.run(191, [b.surface, w, h]);
    const g = b.surface.fields.get(62), scale = g.fields.get(39);
    const native = { width: Math.fround(240 * scale), height: Math.fround(400 * scale),
      marginX: g.fields.get(37), marginY: g.fields.get(38) };
    const actual = frameShell.frameSizeForViewport(w,h,h);
    const boxError = Math.max(Math.abs(native.width-actual.width),Math.abs(native.height-actual.height));
    const marginError = Math.max(Math.abs(native.marginX-actual.marginX),Math.abs(native.marginY-actual.marginY));
    assert.ok(boxError < 0.0002, 'Fresh-buffer logical content differs beyond float32 rounding');
    assert.ok(marginError < 0.0002, 'Fresh-buffer margins differ beyond float32 rounding');
    return { viewport:[w,h], native, actual, native_view:[b.measured.w,b.measured.h], native_buffer:b.holder.fixed,
      box_error:boxError, margin_error:marginError, max_numeric_error:Math.max(boxError,marginError),
      scope:'Actual DEX 159/160/191, fresh-buffer logical content only; browser resize policy is tested separately' };
  });
  const history = [[540,800],[320,568],[568,320],[1080,1600],[320,568]];
  const b = createBridge();
  b.surface.fields.delete(62);
  rows[0].browser_adaptation = history.map(([w,h]) => {
    b.run(191, [b.surface,w,h]);
    const g = b.surface.fields.get(62), view = [b.measured.w,b.measured.h];
    const origin = [(w-view[0])/2,(h-view[1])/2];
    const point = [86,250];
    const nativePoint = [b.run(161,[g,point[0]-origin[0],view[0]]),b.run(162,[g,point[1]-origin[1],view[1]])];
    const actual = frameShell.frameSizeForViewport(w,h,h);
    const browserPoint = [Math.max(0,Math.min(239,Math.trunc((point[0]-actual.marginX)*240/actual.width))),
      Math.max(0,Math.min(399,Math.trunc((point[1]-actual.marginY)*400/actual.height)))];
    return { viewport:[w,h], native_view:view, native_buffer:b.holder.fixed, native_point:nativePoint,
      browser_box:[actual.width,actual.height], browser_point:browserPoint,
      policy:'BROWSER_ADAPTIVE_CURRENT_LAYOUT', parity_required:false,
      scope:'Actual DEX retained-buffer resize/rotation/pixel-density history; browser intentionally follows current layout' };
  });
  assert.deepEqual(rows[0].browser_adaptation[1].native_view,[320,474]);
  assert.deepEqual(rows[0].browser_adaptation[1].native_point,[57,171]);
  assert.deepEqual(rows[0].browser_adaptation[1].native_buffer,[540,800]);
  return rows;
}

export function classifyOpeningResource(opening,timer,chrome) {
  assert.equal(opening.length,4);assert.equal(new Set(opening.map(x=>`${x.route}:${x.skip_first_delay}`)).size,4);
  assert.ok(opening.every(x=>[0,1].includes(x.route)&&typeof x.skip_first_delay==='boolean'));
  const scenarios=['resolved-renderer','pending-renderer','rejected-renderer','predecoded-host','no-timer'];
  assert.equal(timer.rows.length,35);assert.equal(new Set(timer.rows.map(x=>`${x.id}:${x.scenario}`)).size,35);
  for(const r of timer.rows){assert.ok(Number.isInteger(r.id)&&r.id>=0&&r.id<7&&scenarios.includes(r.scenario));
    for(const k of ['initial','after_import','after_promise','after_recovery'])assert.ok(Array.isArray(r[k]?.text)&&Array.isArray(r[k]?.clips));}
  assert.ok(opening.every(x=>JSON.stringify(x.maps)==='[105,106,0]'&&x.final?.map===0&&x.final.wait===null));
  const legacyDiff=opening.some(x=>JSON.stringify(x.first_skip_tick.legacy)!==JSON.stringify(x.first_skip_tick.production));
  // Since 708952ba the real host joins the strip decode to the family's first complete art paint, so a
  // strip that is merely slow or already cached never produces a font draw. A font draw before the strip
  // is available (decode still pending/ok) is the old premise; a font draw after a FAILED decode is not.
  const stages=['initial','after_import','after_promise','after_recovery'];
  const decodable=timer.rows.filter(x=>['resolved-renderer','pending-renderer','predecoded-host'].includes(x.scenario));
  const fallback=decodable.some(x=>stages.some(k=>x[k].text.length>0));
  const joined=decodable.every(x=>x.after_recovery.clips.length>0&&x.after_recovery.clips.length%8===0)
    &&timer.rows.filter(x=>x.scenario==='no-timer').every(x=>stages.every(k=>x[k].text.length===0&&x[k].clips.length===0))
    &&timer.rows.filter(x=>x.scenario==='pending-renderer').every(x=>x.initial.clips.length+x.after_import.clips.length+x.after_promise.clips.length===0);
  assert.equal(chrome.status_normal,'1px clipped aria-live');assert.equal(chrome.base_legacy_winning_declaration,'min(100vw, calc(100vh * 0.6))');
  return [{id:CANDIDATE_IDS[0],classification:legacyDiff?'LEGACY_TEST_ENGINE_DIFFERENCE_NOT_PRODUCTION_SKIPLESS':'REVIEW_REQUIRED'},
    {id:CANDIDATE_IDS[1],classification:'ACCESSIBILITY_OR_INSPECT_CHROME_NOT_NORMAL_VISIBLE_HINT'},
    {id:CANDIDATE_IDS[2],classification:fallback?'DRAW_COMMAND_DIFFERENCE_DISPLAYED_DURATION_UNPROVEN':joined?'PREMISE_REFUTED_STRIP_DECODE_JOINED_TO_FAMILY_ART_PAINT':'REVIEW_REQUIRED',cause:fallback?'P1-MINI-TIMER-ASYNC-FALLBACK':null},
    {id:CANDIDATE_IDS[3],classification:'PREMISE_REFUTED_LATER_VH_DECLARATION_OVERRIDES_CAP'}];
}

function fingerprint(root){return JSON.parse(execFileSync(process.execPath,[resolve(HERE,'source-fingerprint.mjs'),'--root',root,'--pack','1'],{encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024}));}
export async function runOpeningResourceAudit(root,{measureSource=true,apkPath=resolve(root,'roomofprey1_64bit_v6.apk')}={}) {
  root=resolve(root);if(ROOTS.has(root))throw new Error('Use a fresh process for the same root; ESM cache');ROOTS.add(root);
  const start=performance.now(),names=['rop1-opening-resource-fast-audit.mjs','rop1-input-fast-audit.mjs','rop1-room-effects-fast-audit.mjs',
    'rop1-minigame-fast-audit.mjs','rop1-vm-boundaries-fast-audit.mjs','rop1-cursor-fast-audit.mjs','rop1-dialogue-choice-fast-audit.mjs',
    'rop1-audio-fast-audit.mjs','rop1-npc-fast-audit.mjs','rop1-checkpoint-fast-audit.mjs','source-fingerprint.mjs',
    'rop1-mini-lifecycle-fast-audit.mjs','rop1-normal-touch-contract.mjs'];
  const hashes=names.map(n=>sha(readFileSync(resolve(HERE,n)))),before=measureSource?fingerprint(root):null;
  const native=readOpeningResourceContract(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'))),dex=readFitDex(readFileSync(apkPath));
  const m=await loadRoomModules(root);
  for(const[k,p]of Object.entries({opening:'src/platform/classic/opening.js',miniView:'src/packs/rop1/presentation/minigames/view.js',miniSession:'src/packs/rop1/domain/minigames/session.js',profile:'src/platform/classic/profile.js',
    registry:'src/game/registry.js',frameShell:'src/ui/frame-shell.js',hud:'src/platform/classic/native-hud.js'}))m[k]=await import(pathToFileURL(resolve(root,p)).href);
  m.hostModules=await loadRop1AuditHostModules(root);
  const host=extractOpeningResourceHost(readRop1HostSources(root)),corpus=readVmCorpus(root,m);
  const opening=await replayOpening(host,m,corpus),timer=await replayMountedTimer(root,host,m);
  const chrome=reviewHostChrome(readFileSync(resolve(root,'public/styles.css'),'utf8'),readFileSync(resolve(root,'public/index.html'),'utf8'));
  const fit=replayFit(m.frameShell,readPack1Dex(readFileSync(apkPath))),candidates=classifyOpeningResource(opening,timer,chrome),after=measureSource?fingerprint(root):null;
  const unchanged=names.every((n,i)=>sha(readFileSync(resolve(HERE,n)))===hashes[i])&&sha(readFileSync(apkPath))===APK_SHA;
  const sealed=before&&after&&before.fingerprint===after.fingerprint&&unchanged;
  const foundDifference=candidates.some(x=>x.classification==='DRAW_COMMAND_DIFFERENCE_DISPLAYED_DURATION_UNPROVEN'||x.classification==='LEGACY_TEST_ENGINE_DIFFERENCE_NOT_PRODUCTION_SKIPLESS');
  return {schema_version:1,pack:1,audit_kind:'opening-production-route-timer-resource-and-fit',status:sealed?(foundDifference?'DIFFERENCES_FOUND':'REVIEW_REQUIRED'):'INCOMPLETE',full_pack_parity:'NOT_PROVEN',
    source_before:before,source_after:after,tools_and_apk_unchanged:unchanged,tool_sha256:Object.fromEntries(names.map((n,i)=>[n,hashes[i]])),native,dex,
    host_function_lf_sha256:host.hashes_lf,opening_import:host.opening_import,timer_cache_declarations:host.timer_cache_declarations,
    summary:{maps:corpus.maps,raw_map_digest:corpus.raw_map_digest,opening_routes:opening.length,mounted_timer_rows:timer.rows.length,fit_rows:fit.length,
      initial_font_rows:timer.rows.filter(r=>r.initial.text.length>0).length,initial_native_clip_rows:timer.rows.filter(r=>r.initial.clips.length>0).length,
      recovered_strip_rows:timer.rows.filter(r=>r.after_recovery.clips.length>0).length},candidates,
    opening,timer,chrome,fit,not_checked:['No native CPU, browser, phone, final pixels/audio, OS cadence or assistive output execution',
      'Initial synchronous canvas writes may be replaced before presentation; no minimum displayed-frame count or sub-second duration claimed',
      'Minigame timer states/image promises are supplied; every game family is mounted but full gameplay/normal timer reachability is not certified',
      'Opening uses actual C0/scripts and actual enterGame, but inputs/paint acknowledgements and route1 unlock are supplied; no full-game completion',
      'Equal viewport pure math and narrow CSS declaration order only; ancient min()/calc() rejection, safe areas, rotation and actual layout remain outside scope',
      'Resource pixel/audio identity, all remaining opening visual seams, endings and Packs1/2/3/4 exhaustive completion remain unproven'],duration_ms:Math.round(performance.now()-start)};
}
async function main(){let root=process.cwd(),output,apkPath;const seen=new Set(),args=process.argv.slice(2);for(let i=0;i<args.length;i++){
  const key=args[i];if(!['--root','--output','--apk'].includes(key)||seen.has(key)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Usage: --root PATH --apk PACK1.apk --output NEW.json');
  seen.add(key);const value=args[++i];if(key==='--root')root=value;else if(key==='--apk')apkPath=value;else output=value;}
  if(output&&existsSync(output))throw new Error('Refusing to overwrite existing evidence');const r=await runOpeningResourceAudit(root,{apkPath:apkPath??resolve(root,'roomofprey1_64bit_v6.apk')});
  if(output)writeFileSync(output,JSON.stringify(r,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(output?{output,status:r.status,summary:r.summary,duration_ms:r.duration_ms}:r,null,2));process.exitCode=r.status==='DIFFERENCES_FOUND'?1:2;}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack);process.exitCode=2;});
