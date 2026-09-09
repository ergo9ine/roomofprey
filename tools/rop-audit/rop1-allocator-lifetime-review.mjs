// Independent interval replay of the complete allocator journal. No guest,
// Python allocator import, state repair, pointer normalization or event omission.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const STREAM = 'rop1-apk-v4-allocator-lifetime-v1';
const ARENA = 0x1000000, MAX_REQUEST = ARENA - 7;
const hash = b => createHash('sha256').update(b).digest('hex');
const uint = n => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff;
const owner = s => typeof s === 'string' && Buffer.byteLength(s) > 0 && Buffer.byteLength(s) <= 128;

export function reviewAllocatorLifetimeStream(bytes, heap) {
  assert.ok(Buffer.isBuffer(bytes)); assert.ok(bytes.length > 0 && bytes.length <= 64 * 1024 * 1024);
  assert.equal(heap.allocator, 'apk-v4-first-fit-8');
  assert.equal(heap.base, 0x30000000); assert.equal(heap.limit_bytes, ARENA);
  assert.equal(heap.configured_arena_bytes, ARENA); assert.equal(heap.profile_arena_bytes, ARENA);
  assert.equal(heap.configured_capacity_matches_profile, true);
  assert.equal(heap.alignment_bytes, 8); assert.equal(heap.max_request_bytes, MAX_REQUEST);
  assert.equal(heap.lifetime_digest_schema, STREAM); assert.equal(hash(bytes), heap.lifetime_sha256);
  const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
  assert.ok(text.endsWith('\n'), 'Complete last event newline required');
  const lines = text.slice(0,-1).split('\n'); assert.ok(lines.length <= 300000);
  const free = [[heap.base, ARENA]], live = new Map(), last = new Map();
  let used=0, peak=0, high=0, allocated=0, freed=0, nulls=0, invalid=0, failed=0, reused=0, reusedBytes=0;
  const receiptPrefix=[];
  assert.ok(Number.isInteger(heap.receipt_limit) && heap.receipt_limit>=0 && heap.receipt_limit<=10000);
  for (let i=0;i<lines.length;i++) {
    const row=JSON.parse(lines[i]); assert.equal(JSON.stringify(row),lines[i],'Canonical complete event bytes');
    assert.ok(Array.isArray(row)); assert.equal(row.length,11);
    const [schema,seq,op,address,requested,extent,lifetime,eventOwner,allocationOwner,result,reason]=row;
    assert.equal(schema,STREAM); assert.equal(seq,i+1,'No missing/repeated/reordered events'); assert.ok(owner(eventOwner));
    if(i<heap.receipt_limit)receiptPrefix.push(row);
    if(op==='allocate') {
      assert.ok(uint(requested));
      const rounded=Math.max(8,Math.ceil(requested/8)*8);
      const slot=free.findIndex(([,n])=>n>=rounded);
      if(result==='failed') {
        assert.equal(address,null); assert.equal(extent,requested>MAX_REQUEST?null:rounded); assert.equal(lifetime,null);
        assert.equal(allocationOwner,null);
        assert.equal(reason,requested>MAX_REQUEST?'request-too-large':'no-fitting-free-block');
        assert.ok(requested>MAX_REQUEST || slot===-1,'A fitting allocation cannot fail'); failed++; continue;
      }
      assert.equal(result,'allocated'); assert.equal(reason,null); assert.equal(allocationOwner,eventOwner);
      assert.ok(requested<=MAX_REQUEST && slot>=0);
      assert.ok(uint(address)); assert.equal(address,free[slot][0],'Address-ordered first-fit, not arbitrary free space');
      assert.equal(extent,rounded); assert.equal(lifetime,++allocated,'New lifetime for every successful allocation');
      assert.equal(live.has(address),false);
      const reusedExtent=Math.min(extent,Math.max(0,heap.base+high-address));
      if(reusedExtent){reused++;reusedBytes+=reusedExtent;}
      live.set(address,{requested,extent,lifetime,owner:eventOwner}); last.set(address,lifetime);
      if(free[slot][1]===extent)free.splice(slot,1);else free[slot]=[address+extent,free[slot][1]-extent];
      used+=extent;peak=Math.max(peak,used);high=Math.max(high,address+extent-heap.base);
    } else {
      assert.equal(op,'free'); assert.ok(uint(address));
      const old=live.get(address);
      if(!old){
        assert.equal(requested,null);assert.equal(extent,null);assert.equal(allocationOwner,null);assert.equal(result,'noop');
        assert.equal(lifetime,last.get(address)??null);
        assert.equal(reason,address===0?'null':last.has(address)?'already-freed-base':'not-live-base');
        if(address===0)nulls++;else invalid++;
      } else {
        assert.equal(result,'freed');assert.equal(reason,null);
        assert.deepEqual([requested,extent,lifetime,allocationOwner],[old.requested,old.extent,old.lifetime,old.owner]);
        live.delete(address);freed++;used-=extent;
        free.push([address,extent]);free.sort((a,b)=>a[0]-b[0]);
        for(let at=0;at+1<free.length;){
          assert.ok(free[at][0]+free[at][1]<=free[at+1][0],'Free interval overlap');
          if(free[at][0]+free[at][1]===free[at+1][0]){free[at][1]+=free[at+1][1];free.splice(at+1,1);}else at++;
        }
      }
    }
    assert.ok(used>=0 && used<=ARENA);
  }
  const parts=[...free.map(([p,n])=>[p,n,'free']),...live.entries()].map(row=>
    typeof row[1]==='number'?row:[row[0],row[1].extent,'live']).sort((a,b)=>a[0]-b[0]);
  let cursor=heap.base;for(const[p,n]of parts){assert.equal(p,cursor,'Complete arena partition');cursor+=n;}
  assert.equal(cursor,heap.base+ARENA);
  const expected={used_bytes:used,free_bytes:ARENA-used,peak_used_bytes:peak,peak_address_extent_bytes:high,
    largest_free_bytes:free.reduce((max,[,n])=>Math.max(max,n),0),free_block_count:free.length,
    allocation_count:allocated,live_allocation_count:live.size,free_count:freed,null_free_count:nulls,
    invalid_free_count:invalid,failed_allocation_count:failed,reused_allocation_count:reused,
    reused_bytes:reusedBytes,event_count:lines.length,receipt_count:Math.min(lines.length,heap.receipt_limit)};
  for(const[k,v]of Object.entries(expected))assert.equal(heap[k],v,'Final heap counter: '+k);
  return {status:'ALL_LIFETIME_EVENTS_INDEPENDENTLY_REPLAYED',stream_sha256:hash(bytes),stream_bytes:bytes.length,
    ...expected,receipt_prefix:receiptPrefix,live_allocations:[...live].map(([address,v])=>({address,...v})),
    allocator_semantics_only:true,guest_execution_proven:false,full_pack_parity:false};
}
