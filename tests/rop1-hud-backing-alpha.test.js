import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';
import { leftBackingRows, centerBackingRows, rightBackingRows, ROP1_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const env = createSoftwareCanvas(process.cwd());
after(() => env.restore());
function make(width = 240, height = 400) {
  const canvas = env.createCanvas(width, height), ctx = canvas.getContext('2d');
  const renderer = new Renderer(canvas); // construction initializes/clears its logical surface
  canvas.width = width; canvas.height = height;
  ctx.fillStyle = 'rgb(248,252,248)'; ctx.fillRect(0, 0, width, height);
  return { canvas, ctx, renderer, pixel: (x, y) => Array.from(ctx.getImageData(x,y,1,1).data) };
}

test('Pack1 backing matches the observed native white25388, not Canvas25420', () => {
  const h = make(); h.renderer.paintHudBacking(rightBackingRows(), { nativeRgb565: true });
  assert.deepEqual(h.pixel(188,385), [96,100,96,255]);
  assert.equal((96>>3)<<11 | (100>>2)<<5 | (96>>3), 25388);
  assert.deepEqual(h.pixel(187,385), [248,252,248,255], 'rounded edge is unchanged');
  assert.deepEqual(h.pixel(180,390), [248,252,248,255]);
});

test('all65536 RGB565 destinations use the original alpha150 integer contract', () => {
  const h = make(256,256), data = h.ctx.createImageData(256,256);
  for (let word=0;word<65536;word++) data.data.set([(word>>11)<<3,((word>>5)&63)<<2,(word&31)<<3,255],word*4);
  h.ctx.putImageData(data,0,0);
  h.renderer.paintHudBacking([{x:0,y:0,w:256,h:256}], { nativeRgb565: true });
  const result=h.ctx.getImageData(0,0,256,256).data;
  for(let word=0;word<65536;word++) assert.deepEqual(Array.from(result.slice(word*4,word*4+4)),
    [(((word>>11)*105)>>8)<<3,((((word>>5)&63)*105)>>8)<<2,(((word&31)*105)>>8)<<3,255],String(word));
});

test('left center right geometry shades each included pixel once, without expanding corners', () => {
  const h=make(), rows=[...leftBackingRows(),...centerBackingRows(),...rightBackingRows()];
  h.renderer.paintHudBacking(rows,{nativeRgb565:true});
  const rgba=h.ctx.getImageData(0,0,240,400).data;
  for(let y=384;y<400;y++)for(let x=0;x<240;x++){
    const hits=rows.filter(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h).length;
    assert.ok(hits<=1);assert.deepEqual(Array.from(rgba.slice((y*240+x)*4,(y*240+x)*4+4)),hits?[96,100,96,255]:[248,252,248,255]);
  }
});

for(const kind of ['menu','skip']) test(`Pack1 ${kind} caller opts into native backing without moving its label`,()=>{
  const h=make(),draws=[];h.renderer.drawAnchored=(...args)=>draws.push(args);
  h.renderer.paintHudTextRight(kind,Array.from({length:6},(_,id)=>({id})),ROP1_HUD_DESCRIPTOR);
  assert.deepEqual(h.pixel(188,385),[96,100,96,255]);
  assert.equal(draws.length,1);assert.equal(draws[0][0].id,kind==='menu'?2:5);
});

test('Pack1 idle full bottom applies native backing to all three panels',()=>{
  const h=make();h.renderer.drawAnchored=()=>{};h.renderer.drawNativeScreenImageClip=()=>{};
  h.renderer.paintHudFullBottom([],{},ROP1_HUD_DESCRIPTOR);
  for(const x of [10,120,220])assert.deepEqual(h.pixel(x,395),[96,100,96,255]);
});

test('direct default and nonPack1 fallback callers retain Canvas alpha',()=>{
  const h=make();h.renderer.paintHudBacking(rightBackingRows());
  assert.deepEqual(h.pixel(188,385),[102,104,102,255]);
  for(const id of [3,4,5,6]){
    const other=make();other.renderer.drawAnchored=()=>{};
    other.renderer.paintHudTextRight('skip',[],{...ROP1_HUD_DESCRIPTOR,id});
    assert.deepEqual(other.pixel(188,385),[102,104,102,255]);
  }
});

test('Pack2 specialized HUD never calls the Pack1 backing branch',()=>{
  const h=make(),calls=[];h.renderer.paintHudBacking=()=>{throw new Error('Pack1 backing in Pack2');};
  h.renderer.paintRoP2Band=(...args)=>calls.push(args);h.renderer.drawAnchored=()=>{};
  const hud={id:2,skipLabel:{child:0,x:211,y:392,anchor:9}};
  h.renderer.paintHudFullBottom([],null,hud);h.renderer.paintHudTextRight('menu',[],hud);h.renderer.paintHudTextRight('skip',[],hud);
  assert.equal(calls.length,2);
});
