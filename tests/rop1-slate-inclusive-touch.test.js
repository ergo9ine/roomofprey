// ARM rectangle contracts, not a substitute for the saved native RAW replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { slateBoxRect, slateHitFromPoint } from '../src/minigames/slate.js';

// MiniGame_checkTouchPoint 0x53184/0x5349c/0x5354c passes width/height7
// to MainFrame_isPointInZone 0x4db3c: reject only x>left+w / y>top+h.
// Approved ROP1-B131 (S14-02, round 14): minigame hit tests match drawn art with strict upper bounds.
for (let layer=0;layer<3;layer++) {
  test(`Approved ROP1-B131 (S14-02): slate selector ${layer} matches drawn 7x7 art with strict upper bounds`,()=>{
    const r=slateBoxRect(layer);
    assert.deepEqual(r,{x:62+layer*9,y:262,w:7,h:7},'draw dimensions stay 7x7');
    for(let y=r.y-1;y<=r.y+r.h+1;y++)for(let x=r.x-1;x<=r.x+r.w+1;x++) {
      const inside=x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h;
      assert.deepEqual(slateHitFromPoint(x,y),inside?{kind:'select',layer}:{kind:'move'},`${x},${y}`);
    }
  });
}

test('Approved ROP1-B131 (S14-02): x78,y262 is outside selector layer 1 and moves picture',()=>{
  assert.deepEqual(slateHitFromPoint(77,262),{kind:'select',layer:1});
  assert.deepEqual(slateHitFromPoint(78,262),{kind:'move'});
  assert.deepEqual(slateHitFromPoint(86,262),{kind:'select',layer:2});
  assert.deepEqual(slateHitFromPoint(87,262),{kind:'move'});
});

// MiniGame_checkTouchRegion 0x52d9c obtains image2 dimensions 120x146;
// Approved ROP1-B131 applies strict upper bounds matching drawn art.
test('Approved ROP1-B131 (S14-02): slate picture matches 120x146 art and rejects x180/y273',()=>{
  for(const [x,y]of [[60,127],[179,127],[60,272],[179,272],[179,200],[120,272]])
    assert.deepEqual(slateHitFromPoint(x,y),{kind:'move'},`${x},${y}`);
  for(const [x,y]of [[59,127],[60,126],[180,127],[179,126],[59,272],[60,273],[180,272],[179,273]])
    assert.equal(slateHitFromPoint(x,y),null,`${x},${y}`);
});

// 0x533f8 calls MainFrame_checkPointCancel; zone (188,368,50,30);
// Approved ROP1-B131 applies strict upper bounds matching drawn art.
test('Approved ROP1-B131 (S14-02): slate cancel matches 50x30 art and rejects x238/y398',()=>{
  for(const [x,y]of [[188,368],[237,368],[188,397],[237,397],[237,380],[200,397]])
    assert.deepEqual(slateHitFromPoint(x,y),{kind:'cancel'},`${x},${y}`);
  for(const [x,y]of [[187,368],[188,367],[238,368],[237,367],[187,397],[188,398],[238,397],[237,398]])
    assert.equal(slateHitFromPoint(x,y),null,`${x},${y}`);
});

test('invalid coordinates remain rejected',()=>{
  for(const [x,y]of [[NaN,262],[78,NaN],[Infinity,262],[78,-Infinity],['78',262],[78,null]])
    assert.equal(slateHitFromPoint(x,y),null);
});
