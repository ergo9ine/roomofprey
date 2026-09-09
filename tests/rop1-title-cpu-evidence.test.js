import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readTitleEvidence } from '../tools/rop-audit/rop1-title-cpu-audit.mjs';
test('title parent/native evidence hashes the exact bytes that were parsed, with one read',()=>{
  const first=Buffer.from('{"counter":1}\n'),second=Buffer.from('{"counter":2}\n');let reads=0;
  const r=readTitleEvidence('fixture',()=>++reads===1?first:second);
  assert.equal(reads,1);assert.deepEqual(r.value,{counter:1});
  assert.equal(r.sha256,createHash('sha256').update(first).digest('hex'));
  assert.notEqual(r.sha256,createHash('sha256').update(second).digest('hex'));
});
test('invalid or interrupted title evidence is not replaced by a later valid read',()=>{
  let reads=0;
  assert.throws(()=>readTitleEvidence('fixture',()=>++reads===1?Buffer.from('{'):Buffer.from('{}')));
  assert.equal(reads,1);
});
