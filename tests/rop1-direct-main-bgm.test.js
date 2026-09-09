// Actual title return and AudioOwner; media IO is doubled, not physical audio.
// END10 native at1582525: stop/free BG03, load/play BG08 exactly once.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parse} from 'acorn';
import {createNativeTitleMenu} from '../src/ui/native-title-menu.js';
import {loadManifest,bgmAudio} from '../src/resources/assets.js';
import {extractHostFunctions} from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
const constants=['NATIVE_EFFECT_HANDLES'].map(name=>{
 const nodes=ast.body.map(n=>n.type==='ExportNamedDeclaration'?n.declaration:n).filter(n=>n?.type==='VariableDeclaration'&&n.declarations.some(d=>d.id.name===name));
 assert.equal(nodes.length,1);return source.slice(nodes[0].start,nodes[0].end);
}).join('\n');
const functions=extractHostFunctions(source,['createAudioGuard','isAutoplayBlockError','releaseAudioElement','mediaErrorOf','createAudioOwner','ensureTrack','backToTitle','titleTrackKeyForView','syncTitleDestinationMusic']).source;
const manifest=loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json',import.meta.url),'utf8')),{base:'/'});
const noop=()=>{};
function fixture({track=3,enabled=true,muted=false,menuAvailable=true}={}){
 const calls=[];let now=100000;
 const c={GAME_PACK:{id:1},screen:'game',session:{},request:1,quickSaveGen:0,manifest,bgmAudio,muted:false,bgmEnabled:true,playingBgmKey:null,bgmPlayOk:false,
  gate:{isCurrent:t=>t===c.request,issue:()=>c.request+1},Date:{now:()=>now},performance:{now:()=>now},
  detachChoiceOwner:noop,nativeUseDataForSession:()=>[-1,-1,-1],hideFrameError:noop,paintOwner:{reset:noop},
  portraits:{reset:noop},placedSprites:{reset:noop},stopTimer:noop,destroyMinigame:noop,closeNativeMenuSilent:noop,
  minimapController:{forceClose:noop},titleBtn:{},startBtn:{},nextBtn:{},pauseBtn:{},liveEl:{},INSPECT:false,
  notify:noop,syncChrome:noop,refreshTitleMount:noop,requestTitlePaint:noop,drawTitle:async()=>{},reportError:e=>{throw e;},
  buildTitleMenu(){c.titleMenu=menuAvailable?createNativeTitleMenu({hasCheckpoint:false,endings:[],deferTitleDismiss:true}):null;},
 };
 vm.createContext(c);vm.runInContext(functions+'\n'+constants,c);
 c.audioOwner=c.createAudioOwner({notify:noop,noticeSeqOf:()=>0,createPlayer(src){
  calls.push({clock:now,op:'load',src});return{src,currentTime:37,paused:true,
   play(){this.paused=false;calls.push({clock:now,op:'play',src});return Promise.resolve();},
   pause(){this.paused=true;calls.push({clock:now,op:'stop',src});},
   removeAttribute(name){assert.equal(name,'src');this.src='';calls.push({clock:now,op:'free',src});},load(){},
  };
 }});
 c.ensureTrack(`bgm:${track}`,c.request);calls.length=0;now=1582525;c.bgmEnabled=enabled;c.muted=muted;
 return{c,calls};
}
const expected=(track,...ops)=>ops.map(op=>({clock:1582525,op,src:bgmAudio(manifest,track).src}));
test('loader5 direct main replaces BG3 with exactly one BG08 player',()=>{
 const f=fixture({track:3});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu.state.view,'main');
 assert.deepEqual(f.calls,[...expected(3,'stop','free'),...expected(8,'load','play')]);
});
// Approved ROP1-B94 (S16-01): MenuFrame_SetElementFunc 0x51f24 reloads clip 8.
// Pack 1 keeps a live BG08 (LoadFrame_Finalize 0x4d688 still installs MenuFrame).
test('loader5 direct main keeps a live BG08 player',()=>{
 const f=fixture({track:8});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu.state.view,'main');
 assert.deepEqual(f.calls,[]);
 assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:8');
});
test('ordinary TitleFrame return still loads its one BG08 player',()=>{
 const f=fixture();f.c.backToTitle();assert.equal(f.c.titleMenu.state.view,'title');
 assert.deepEqual(f.calls,[...expected(3,'stop','free'),...expected(8,'load','play')]);
});
test('loader5 direct main while BGM disabled never starts BG08',()=>{
 const f=fixture({enabled:false});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu.state.view,'main');assert.deepEqual(f.calls,expected(3,'stop','free'));
});
test('loader5 direct main preserves user mute without starting BG08',()=>{
 const f=fixture({muted:true});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu.state.view,'main');assert.equal(f.calls.some(e=>e.op==='play'),false);
});
test('missing menu assets retain the existing title audio fallback',()=>{
 const f=fixture({menuAvailable:false});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu,null);assert.deepEqual(f.calls,[...expected(3,'stop','free'),...expected(8,'load','play')]);
});
