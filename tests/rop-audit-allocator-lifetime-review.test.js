import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {reviewAllocatorLifetimeStream} from '../tools/rop-audit/rop1-allocator-lifetime-review.mjs';
const A=0x1000000,B=0x30000000,S='rop1-apk-v4-allocator-lifetime-v1';
const rows=[
 [S,1,'allocate',B,9,16,1,'guest:malloc','guest:malloc','allocated',null],
 [S,2,'allocate',B+16,0,8,2,'guest:calloc','guest:calloc','allocated',null],
 [S,3,'free',B,9,16,1,'guest:free','guest:malloc','freed',null],
 [S,4,'allocate',B,8,8,3,'guest:malloc','guest:malloc','allocated',null],
 [S,5,'free',B+16,0,8,2,'guest:free','guest:calloc','freed',null],
 [S,6,'free',B+16,null,null,2,'guest:free',null,'noop','already-freed-base'],
 [S,7,'free',0,null,null,null,'guest:free',null,'noop','null'],
 [S,8,'free',B+1,null,null,null,'guest:free',null,'noop','not-live-base'],
 [S,9,'allocate',null,A,null,null,'guest:malloc',null,'failed','request-too-large'],
];
function fixture(events=rows){
 const bytes=Buffer.from(events.map(r=>JSON.stringify(r)+'\n').join(''));
 const heap={allocator:'apk-v4-first-fit-8',base:B,limit_bytes:A,configured_arena_bytes:A,profile_arena_bytes:A,
  configured_capacity_matches_profile:true,alignment_bytes:8,max_request_bytes:A-7,lifetime_digest_schema:S,
  lifetime_sha256:createHash('sha256').update(bytes).digest('hex'),used_bytes:8,free_bytes:A-8,peak_used_bytes:24,
  peak_address_extent_bytes:24,largest_free_bytes:A-8,free_block_count:1,allocation_count:3,live_allocation_count:1,
  free_count:2,null_free_count:1,invalid_free_count:2,failed_allocation_count:1,reused_allocation_count:1,reused_bytes:8,
  event_count:9,receipt_limit:2,receipt_count:2};
 return{bytes,heap};
}
test('all events replay first-fit split/coalesce, dirty address reuse, noops and rejected size',()=>{
 const{bytes,heap}=fixture();const r=reviewAllocatorLifetimeStream(bytes,heap);
 assert.equal(r.event_count,9);assert.equal(r.live_allocations[0].lifetime,3);assert.equal(r.receipt_prefix.length,2);
 assert.equal(r.full_pack_parity,false);assert.equal(r.guest_execution_proven,false);
});
for(const[name,mutate]of[
 ['event omitted',r=>r.splice(2,1)],['event repeated',r=>r.splice(2,0,r[1])],
 ['lifetime reused',r=>r[3][6]=1],['wrong current freed lifetime',r=>r[4][6]=3],
 ['wrong size',r=>r[0][4]=17],['wrong rounded extent',r=>r[0][5]=24],
 ['non-first free address',r=>r[3][3]=B+24],['wrong allocation owner',r=>r[2][8]='guest:calloc'],
 ['missing owner',r=>r[0][7]=''],['wrong invalid-free reason',r=>r[7][10]='null'],
 ['fitting request reported failed',r=>{r[8][4]=8;r[8][5]=8;r[8][10]='no-fitting-free-block';}],
 ['wrong stream schema',r=>r[0][0]='other'],['extra row field',r=>r[0].push(1)],
])test(name+' is rejected even with the new raw SHA',()=>{
 const events=structuredClone(rows);mutate(events);const{bytes,heap}=fixture(events);
 assert.throws(()=>reviewAllocatorLifetimeStream(bytes,heap));
});
test('each derived final count/extent is independently checked',()=>{
 const{bytes,heap}=fixture();
 for(const k of ['used_bytes','free_bytes','peak_used_bytes','peak_address_extent_bytes','largest_free_bytes',
  'free_block_count','allocation_count','live_allocation_count','free_count','null_free_count','invalid_free_count',
  'failed_allocation_count','reused_allocation_count','reused_bytes','event_count','receipt_count'])
  assert.throws(()=>reviewAllocatorLifetimeStream(bytes,{...heap,[k]:heap[k]+1}),undefined,k);
});
test('truncated final line and corrupt raw SHA cannot be substituted',()=>{
 const{bytes,heap}=fixture(); assert.throws(()=>reviewAllocatorLifetimeStream(bytes.subarray(0,-1),heap));
 const truncated=bytes.subarray(0,-1);
 assert.throws(()=>reviewAllocatorLifetimeStream(truncated,{...heap,lifetime_sha256:createHash('sha256').update(truncated).digest('hex')}),/newline/);
});

test('actual pure Python allocator journals agree across 5000 random events and exhaustion',()=>{
 const code=`import sys,json,random
sys.path.insert(0,'tools/rop-audit')
from rop1_apk_v4_allocator import ApkV4FirstFitAllocator,HeapExhausted
a=ApkV4FirstFitAllocator(0x30000000,receipt_limit=10000)
r=random.Random(417)
for _ in range(5000):
    live=list(a.live_allocations)
    if live and r.random()<0.48:a.deallocate(r.choice(live))
    else:a.allocate(r.randrange(0,8193))
for p in list(a.live_allocations):a.deallocate(p)
a.allocate(0x1000000-7)
try:a.allocate(8)
except HeapExhausted:pass
else:raise AssertionError('exhaustion expected')
print(json.dumps({'heap':a.heap_evidence(),'rows':[x.stream_fields() for x in a.receipts]}))`;
 const raw=execFileSync(process.execPath,['scripts/run-python.mjs','-B','-c',code],
  {cwd:path.resolve(import.meta.dirname,'..'),windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});
 const v=JSON.parse(raw),bytes=Buffer.from(v.rows.map(r=>JSON.stringify(r)+'\n').join(''));
 const result=reviewAllocatorLifetimeStream(bytes,v.heap);
 assert.equal(result.event_count,v.rows.length);assert.equal(result.failed_allocation_count,1);
 assert.equal(result.used_bytes,A);assert.equal(result.free_block_count,0);
});
