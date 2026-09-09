// Actual app preflight + actual decoder/painter. No APK execution or whole-game credit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas, sha } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { loadManifest, groupChildren } from '../src/resources/assets.js';
import { Renderer } from '../src/render/renderer.js';
import { validateStartupSplashItems, validateStartupSplashDecoded, composeStartupSplashFrame } from '../src/render/native-startup-splash.js';

const root=resolve(import.meta.dirname,'..');
const actual=extractHostFunctions(readFileSync(resolve(root,'src/app.js'),'utf8'),['preflightStartupSplashArt']).source;
const manifest=loadManifest(JSON.parse(readFileSync(resolve(root,'public/assets/manifest.json'),'utf8')));
function host(pack,loadImage,splashLive=()=>true){
 const context=vm.createContext({GAME_PACK:{id:pack},manifest,groupChildren,validateStartupSplashItems,
  validateStartupSplashDecoded,renderer:{loadImage},splashLive});
 vm.runInContext(actual,context);return token=>context.preflightStartupSplashArt(token);
}
const decoded=groupChildren(manifest,'p/RMH').slice(4,6).map(x=>({width:x.width,height:x.height}));

test('actual Pack1 splash preflight opts both original children into native gamma decoding',async()=>{
 const calls=[];const result=await host(1,(url,format,options)=>{calls.push({url,format,options});return decoded[calls.length-1];})('boot');
 assert.equal(calls.length,2);assert.ok(calls.every(x=>x.format==='png'&&x.options?.discardGamma===true));
 assert.equal(result.ea,decoded[0]);assert.equal(result.mobile,decoded[1]);
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} splash preflight preserves the previous gamma policy`,async()=>{
 const calls=[];await host(pack,(url,format,options)=>{calls.push({url,format,options});return decoded[calls.length-1];})('boot');
 assert.equal(calls.length,2);assert.ok(calls.every(x=>x.options?.discardGamma!==true));
});

test('actual splash preflight still rejects a superseded owner after decoding',async()=>{
 let loads=0;await assert.rejects(host(1,()=>decoded[loads++],()=>false)('stale'),/startup-splash superseded/);
 assert.equal(loads,2);
});

test('actual splash preflight still propagates a decode failure without a composed result',async()=>{
 await assert.rejects(host(1,()=>Promise.reject(new Error('controlled decoder failure')))('boot'),/controlled decoder failure/);
});

test('actual Pack1 app loader and painter match the recorded original splash RGB565; legacy decode is a negative control',async()=>{
 // Original ARM HandsOn counter0, raw SHA in native-first.json of
 // scratch/rop1-audit-results/id6-normal-aligned-91c6e2c9f-20261004-v1.
 const native='353fca9a7fef5ea2485d5ec3ea501cad90ba49954301709c3e9c0d703fc8a885';
 const old='ab3c8ccf6bf2e58b7c5bef863acce98e175d84ce6732997369d570ab07220cc0';
 const env=createSoftwareCanvas(root);
 try{
  for(const [pack,expected] of [[1,native],[2,old]]){
   const renderer=new Renderer(env.createCanvas(240,400));
   const art=await host(pack,(...args)=>renderer.loadImage(...args))('boot');
   const canvas=composeStartupSplashFrame(globalThis.document,art.ea,art.mobile);
   const rgba=canvas.getContext('2d').getImageData(0,0,240,400).data,words=Buffer.alloc(192000);
   for(let p=0;p<96000;p++){assert.equal(rgba[p*4+3],255);words.writeUInt16LE((rgba[p*4]>>3)<<11|(rgba[p*4+1]>>2)<<5|(rgba[p*4+2]>>3),p*2);}
   assert.equal(sha(words),expected);
  }
 }finally{env.restore();}
});
