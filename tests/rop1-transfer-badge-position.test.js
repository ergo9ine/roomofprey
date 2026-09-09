// Original saved V8 rows6/14/25/35 isolate this sole defect: 124/124/110/112
// RGB565 words, all gray0xdefb ink vs black, exact same glyph translated +4X.
// Direct ARM proof4a0c3d19... and saved fullframe proofcde1e1fd... are recorded
// in scratch evidence, not runtime dependencies. Literal masks below come from
// native framebuffer words, NEVER from the production font/painter under test.
// These are renderer-leaf controls, not a new full-game/native/Android capture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { createBitmapFont } from '../src/render/font.js';
import { createSoftwareCanvas, sha } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
const ROOT=resolve(import.meta.dirname,'..'), W=240,H=400,N=96000;
const BADGE_SHA='3bdd51f7ec0ae1e2e79b43f7daa52061f5d93715fca79fae10ca5e455f6f8882';
const KIM=[
  '....#####...#...#######.....#....#',
  '........#...#......#.....#######.#',
  '........#...#.....#.#.....#...#..##',
  '.......#....#...##...##....###...#',
  '....###.....#...............#....#',
  '............#.............########',
  '.....########..#########.........#',
  '.....#......#......#.......#',
  '.....#......#......#.......#',
  '.....########......#.......#######',
];
const IM=[
  '.....###....#....#.....#......#',
  '....#...#...#....#.....#...#######',
  '....#...#...#....#...###.....#.#',
  '....#...#...#...#.#....#....#...#',
  '.....###....#..#...#...#....#...#',
  '............#..........#.....###',
  '.....########.................#',
  '.....#......#...#.............#',
  '.....#......#...#.........#########',
  '.....########...########',
];
const HEO=[
  '......#.....#..#####..#...#####...#',
  '...#######..#......#..#...#...#...#',
  '.....#.#....#......#..##..#...#...#',
  '....#...#.###.....#...#...#...#...#',
  '....#...#...#..###....#...#####...#',
  '....#...#...#.........#...........#',
  '....#...#...#....#####',
  '....#...#...#...#.....#....#',
  '.....###....#...#.....#....#',
  '............#....#####.....########',
];
const CASES=[
  {row:6,name:'김주환',ink:101,wrong:124,mask:KIM,native:'6068c586c02874bfa9b1438de1548a3a64529885149379462546698b4aa4c23d'},
  {row:14,name:'김주환',ink:101,wrong:124,mask:KIM},
  {row:25,name:'임선호',ink:91,wrong:110,mask:IM},
  {row:35,name:'허강민',ink:99,wrong:112,mask:HEO},
];
const pack=(r,g,b)=>((r>>3)<<11)|((g>>2)<<5)|(b>>3);
function actualWords(renderer){
  const data=renderer.ctx.getImageData(0,0,W,H).data, words=new Uint16Array(N);
  for(let i=0;i<N;i++)words[i]=pack(data[i*4],data[i*4+1],data[i*4+2]);
  return words;
}
function oracle(mask,background,icon){
  const words=Uint16Array.from(background);
  // Icon pixels come directly from the pinned original asset, not a blitter.
  for(let y=0;y<12;y++)for(let x=0;x<10;x++){
    const i=(y*10+x)*4;if(!icon[i+3])continue;
    assert.equal(icon[i+3],255);words[(55+y)*W+4+x]=pack(icon[i],icon[i+1],icon[i+2]);
  }
  for(let y=0;y<mask.length;y++)for(let x=0;x<mask[y].length;x++)
    if(mask[y][x]==='#')words[(56+y)*W+14+x]=0xdefb;
  return words;
}
async function control(run){
  const env=createSoftwareCanvas(ROOT,{gammaControl:true});
  try{
    const font=createBitmapFont(JSON.parse(readFileSync(resolve(ROOT,'public/assets/font.json'))));
    const renderer=new Renderer(env.createCanvas(W,H),{font});
    // Use the same explicit font setter seam as the real renderer initialization.
    renderer.font=font;
    const record=env.manifest.records.find(r=>r.name==='p/_IMG_G_UI');
    const entry=env.manifest.images.find(r=>r.id===record.imageIds[0]);
    assert.equal(entry.id,BADGE_SHA);assert.deepEqual([entry.width,entry.height],[10,12]);
    assert.equal(sha(readFileSync(resolve(ROOT,'public',entry.src.slice(1)))),BADGE_SHA);
    const image=await renderer.loadImage(entry.src,entry.format);await env.settle();
    const iconCanvas=env.createCanvas(10,12);iconCanvas.getContext('2d').drawImage(image,0,0);
    const icon=iconCanvas.getContext('2d').getImageData(0,0,10,12).data;
    const base=env.createCanvas(W,H),ctx=base.getContext('2d');
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
    // Unrelated full-frame canaries: no crop or mask in the final comparison.
    ctx.fillStyle='rgb(40,84,136)';ctx.fillRect(0,97,W,230);
    ctx.fillStyle='rgb(176,52,88)';ctx.fillRect(0,360,W,40);
    const bg=ctx.getImageData(0,0,W,H).data,background=new Uint16Array(N);
    for(let i=0;i<N;i++)background[i]=pack(bg[i*4],bg[i*4+1],bg[i*4+2]);
    renderer.paintMap=()=>renderer.ctx.drawImage(base,0,0);
    const resolved=name=>({state:{badge:{name}},showMap:{background:{url:'unit:unchanged-base'}},
      geometry:{},background:base,badgeImage:image});
    await run({renderer,background,icon,image,resolved});
  }finally{env.restore();}
}

test('native ARM passes DPX+width(child0)+7 without adding icon-left4 to the text coordinate',()=>{
  const n=readReviewedNative(readFileSync(resolve(ROOT,'.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(n.sha256,'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930');
  for(const [at,hex]of[
    [0x4f5d0,'040084e2'], // icon separately: add r0,r4,#4
    [0x4f5d8,'dc00a0e3'], // HF_SetColor RGB220
    [0x4f604,'0010a0e3'], // MI_getWidth child0
    [0x4f608,'0070a0e1'], // r7=DPX
    [0x4f624,'087087e0'], // r7+=child0 width10, not icon x4
    [0x4f634,'071087e2'], // r1=textX=r7+7
    [0x4f638,'0030a0e1'], // name source in r3
    [0x4f63c,'042085e2'], // r2=textY=DPY+4
    [0x4f648,'1cecffea'], // tail ItemData_DrawText
  ])assert.equal(n.read(at,4).toString('hex'),hex,`original ARM @${at.toString(16)}`);
  const branch=n.read(0x4f648,4).readUInt32LE();
  assert.equal(0x4f648+8+((branch<<8)>>8)*4,0x4a6c0);
  assert.equal(0+10+7,17);assert.notEqual(4+10+7,17);
});

test('actual composed renderer draws badge icon4/55 first and original name17/56 once before HUD',()=>control(async({renderer,image,resolved})=>{
  const calls=[],text=renderer.drawRunText.bind(renderer),anchored=renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored=(...args)=>{calls.push(['icon',...args]);return anchored(...args);};
  renderer.drawRunText=(...args)=>{calls.push(['name',...args]);return text(...args);};
  renderer.paintHudOuter=()=>calls.push(['hud']);
  const plan=resolved('김주환');plan.hud={outer:true};
  renderer.paintComposedScene(plan);
  assert.deepEqual(calls.map(c=>c[0]),['icon','name','hud']);
  assert.deepEqual(calls[0].slice(1),[image,4,55,9]);
  assert.deepEqual(calls[1].slice(1),['김주환',17,56,'rgb(220,220,220)','left']);
}));

test('all four literal original name rasters match every96k composed words and leave unrelated pixels unchanged',()=>control(async({renderer,background,icon,resolved})=>{
  for(const c of CASES){
    const expected=oracle(c.mask,background,icon);
    assert.equal(c.mask.join('').split('#').length-1,c.ink);
    renderer.paintComposedScene(resolved(c.name));
    const actual=actualWords(renderer);assert.deepEqual(actual,expected,`saved-row${c.row} literal native name`);
    for(let i=0;i<N;i++){
      const x=i%W,y=Math.floor(i/W),owned=(x>=4&&x<14&&y>=55&&y<67)||(x>=14&&x<85&&y>=54&&y<70);
      if(!owned)assert.equal(actual[i],background[i],`outside preservation row${c.row} pixel${i}`);
    }
  }
}));

test('old +4X coordinate is rejected by the original oracle with exact124/124/110/112 errors and no other changes',()=>control(async({renderer,background,icon,resolved})=>{
  const text=renderer.drawRunText.bind(renderer);
  renderer.drawRunText=(name,x,...rest)=>text(name,x+4,...rest);
  let total=0;
  for(const c of CASES){
    const expected=oracle(c.mask,background,icon);renderer.paintComposedScene(resolved(c.name));
    const wrong=actualWords(renderer);let changed=0;
    for(let i=0;i<N;i++)if(wrong[i]!==expected[i]){
      changed++;const x=i%W,y=Math.floor(i/W);assert.ok(x>=14&&x<85&&y>=54&&y<70);
    }
    assert.equal(changed,c.wrong);assert.notDeepEqual(wrong,expected);total+=changed;
  }
  assert.equal(total,470);
}));
