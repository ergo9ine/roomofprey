import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { mainframeCommands } from '../tools/rop-audit/rop1-mainframe-cpu-audit.mjs';
import { spriteClipCommands } from '../tools/rop-audit/rop1-sprite-clip-cpu-audit.mjs';
import { runEntryPixelAudit } from '../tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs';

const root = resolve(import.meta.dirname, '..');
function fixture(run) {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240,400), renderer = new Renderer(canvas);
    const image = (w,h,color) => { const c = env.createCanvas(w,h), ctx = c.getContext('2d'); ctx.fillStyle=color; ctx.fillRect(0,0,w,h); return c; };
    const background = image(206,206,'#000'), part = image(2,2,'#fff');
    const sprite = { nativeLcdClip:true, x:0, y:206, parts:[{image:0,x:0,y:0}] };
    const paint = (s = sprite, options = {}) => { renderer.clear(); renderer.paintMap(viewportGeometry(206,206),background,[[part]],[s],[],options); };
    const pixel = (x,y) => [...canvas.getContext('2d').getImageData(x,y,1,1).data];
    run({renderer,background,part,sprite,paint,pixel});
  } finally { env.restore(); }
}
test('Placed sprite stays clipped to the room rect at rest (ROP1-B380); legacy shapes match', () => fixture(({sprite,paint,pixel}) => {
  paint(); assert.deepEqual(pixel(17,303),[0,0,0,255]);
  paint({...sprite,nativeLcdClip:false}); assert.deepEqual(pixel(17,303),[0,0,0,255]);
  const {nativeLcdClip,...legacy} = sprite; paint(legacy); assert.deepEqual(pixel(17,303),[0,0,0,255]);
}));
test('LCD sprite opt-in does not widen cursor clipping or move background clipping', () => fixture(({paint,pixel,part,renderer,background}) => {
  paint({nativeLcdClip:true,x:0,y:206,parts:[]},{cursor:{kind:'sprite',images:[part],parts:[{image:0,x:0,y:0}],x:0,y:206}});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
  // A displaced room background still cannot leak beyond the still show rect.
  renderer.clear(); const geometry = {...viewportGeometry(206,206),originY:98};
  background.getContext('2d').fillStyle='#fff'; background.getContext('2d').fillRect(0,0,206,206);
  renderer.paintMap(geometry,background,[],[],[],{});
  assert.deepEqual(pixel(17,302),[255,255,255,255]); assert.deepEqual(pixel(17,303),[0,0,0,255]);
}));
test('Pack1 focus keeps the clipped sprite margin black in hold, spot, and cancel phases (ROP1-B380)', () => fixture(({paint,pixel,part}) => {
  // Each phase uses radius60 (hold counter0, spot, cancel counter5) with the
  // focus centre at world (59,206) -> screen (76,303), so the margin pixel
  // (17,303) at distance59 sits on the alpha-200 band (DM_MaskShape 0x3473c
  // LCD extents, band 0x34a30). Sprite checks stay black under both flags
  // (B380 sprite clip); the LCD cursor edge below distinguishes the masks.
  for (const focusSpot of [
    { phase:'hold', counter:0, x:59, y:206 },
    { phase:'spot', x:59, y:206 },
    { phase:'cancel', counter:5, x:59, y:206 },
  ]) {
    paint(undefined,{focusSpot,nativeFocusLcdClip:true});
    assert.deepEqual(pixel(17,303),[0,0,0,255],`${focusSpot.phase} sprite LCD`);
    paint(undefined,{focusSpot});
    assert.deepEqual(pixel(17,303),[0,0,0,255],'sprite clipped before the map-only mask (B380)');
    paint(undefined,{focusSpot,nativeFocusLcdClip:false});
    assert.deepEqual(pixel(17,303),[0,0,0,255],'explicit legacy mask; sprite clipped (B380)');
    // Independent LCD cursor pixel in the margin (not clipped by B380):
    // full-LCD mask dims it to the band, room mask leaves it white.
    const empty={nativeLcdClip:true,x:0,y:206,parts:[]};
    const cursor={kind:'sprite',images:[part],parts:[{image:0,x:0,y:0}],x:0,y:206};
    paint(empty,{focusSpot,nativeFocusLcdClip:true,nativeCursorBoundary:true,cursor});
    assert.deepEqual(pixel(17,303),[48,52,48,255],`${focusSpot.phase} cursor dimmed by LCD mask`);
    paint(empty,{focusSpot,nativeFocusLcdClip:false,nativeCursorBoundary:true,cursor});
    assert.deepEqual(pixel(17,303),[255,255,255,255],`${focusSpot.phase} cursor white under room mask`);
  }
}));
test('Clipped sprite margin stays black under LCD focus edge bands (ROP1-B380)', () => fixture(({paint,pixel,part}) => {
  // Original band alpha=200 at distance59 inside radius60, but the sprite
  // margin pixel is already clipped to the room rect, so it stays black.
  const focusSpot={phase:'hold',counter:0,x:59,y:206};
  paint(undefined,{focusSpot,nativeFocusLcdClip:true});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
  paint(undefined,{focusSpot});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
  // Same geometry, LCD cursor proves the mask distinction the sprite
  // black alone cannot: [48,52,48] under LCD, [255,255,255] under room.
  const empty={nativeLcdClip:true,x:0,y:206,parts:[]};
  const cursor={kind:'sprite',images:[part],parts:[{image:0,x:0,y:0}],x:0,y:206};
  paint(empty,{focusSpot,nativeFocusLcdClip:true,nativeCursorBoundary:true,cursor});
  assert.deepEqual(pixel(17,303),[48,52,48,255]);
  paint(empty,{focusSpot,nativeFocusLcdClip:false,nativeCursorBoundary:true,cursor});
  assert.deepEqual(pixel(17,303),[255,255,255,255]);
}));
test('LCD focus opt-in does not widen the cursor or cover rendering', () => fixture(({paint,pixel,part}) => {
  const focusSpot={phase:'spot',spotX:0,spotY:206,x:0,y:206};
  paint({nativeLcdClip:true,x:0,y:206,parts:[]},{focusSpot,nativeFocusLcdClip:true,
    cursor:{kind:'sprite',images:[part],parts:[{image:0,x:0,y:0}],x:0,y:206}});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
  paint(undefined,{covered:true,focusSpot,nativeFocusLcdClip:true});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
}));
test('persistent cover and caller-owned clip remain authoritative over ordinary sprites', () => fixture(({paint,pixel,renderer}) => {
  paint(undefined,{covered:true}); assert.deepEqual(pixel(17,303),[0,0,0,255]);
  renderer.ctx.save(); renderer.ctx.beginPath(); renderer.ctx.rect(0,0,240,303); renderer.ctx.clip();
  paint(); assert.deepEqual(pixel(17,303),[0,0,0,255]); renderer.ctx.restore();
}));
test('failed flipped-background and sprite paints restore every owned context', () => fixture(({paint,renderer}) => {
  const ctx=renderer.ctx,save=ctx.save.bind(ctx),restore=ctx.restore.bind(ctx),draw=ctx.drawImage.bind(ctx);
  let depth=0,calls=0,failAt=0;
  ctx.save=()=>{depth++;save();};ctx.restore=()=>{depth--;restore();};
  ctx.drawImage=(...args)=>{if(calls++===failAt)throw new Error('fixture decode failure');return draw(...args);};
  assert.throws(()=>paint(undefined,{flipH:true}),/fixture decode failure/);assert.equal(depth,0);
  calls=0;failAt=1;
  assert.throws(()=>paint(),/fixture decode failure/);assert.equal(depth,0);
}));
test('original packed path clips using framebuffer info, not a room rectangle', () => {
  const n = readReviewedNative(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  const branch = (at,target) => { const w=n.read(at,4).readUInt32LE(); assert.equal(w>>>24,0xeb); assert.equal(at+8+((w<<8)>>8)*4,target); };
  branch(0x5d1b8,0x3f094); // special placed banks -> Gbm_DrawGbmImg
  branch(0x46818,0x31ca8); // GM_DrawImageMirrorClip565 -> DM_GET_FRAME_BUFFER_INFO
  branch(0x46884,0x3f698); // clip helper, supplied framebuffer extents
  assert.equal(n.read(0x31ce4,4).readUInt32LE(),0xe88400a0);
});
test('counter and sprite CPU plans contain real process calls and no state writes', () => {
  const n = readReviewedNative(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  for (const [at,word] of [[0x4e408,0xe3530ffa],[0x4e40c,0xe2833001],[0x4e410,0xe5803000],
    [0x4e418,0xda000002],[0x4e420,0xe3a03000],[0x4e424,0xe5803000]])
    assert.equal(n.read(at,4).readUInt32LE(),word,`MainFrame compare-before-increment ${at.toString(16)}`);
  const counter = mainframeCommands();
  assert.equal(counter.filter(c=>c.call==='MainFrame_Process').length,1004);
  assert.equal(counter.filter(c=>c.read).length,6);
  assert.ok(counter.every(c=>!c.write && !c.frame));
  const clips = spriteClipCommands();
  assert.equal(clips.filter(c=>c.frame).length,36);
  assert.deepEqual(clips.filter(c=>c.call==='onMsgLoadMap').map(c=>c.args[0]),[20,107,115]);
  assert.ok(clips.every(c=>!c.write));
});
test('entry capture rejects missing, duplicate, fractional and out-of-range screenshot frames before any CPU work', async () => {
  const output=resolve(root,`scratch/invalid-entry-shot-${process.pid}-${Date.now()}.json`);
  for (const shotFrames of [[],[0,0],[-1],[12],[1.5],[NaN]])
    await assert.rejects(runEntryPixelAudit(root,output,{shotFrames}),/Invalid screenshot frames/);
});
