import test from 'node:test';
import assert from 'node:assert/strict';
import { BEHAVIOR_JOBS, behaviorJobArgs, inspectBehaviorArtifact, runBehaviorBatch } from '../tools/rop-audit/rop1-behavior-pixel-batch.mjs';
const fp='a'.repeat(64);
const report=()=>({pack:1,full_pack_parity:'NOT_PROVEN',status:'CHECKED_DOMAINS_MATCH',
  source_before:{fingerprint:fp},source_after:{fingerprint:fp},native_unchanged:true});
test('parallel behavior manifest is fixed, unique, and covers the separate observed owners',()=>{
  assert.equal(BEHAVIOR_JOBS.length,14);assert.equal(new Set(BEHAVIOR_JOBS.map(j=>j.name)).size,14);
  assert.ok(BEHAVIOR_JOBS.every(j=>/^rop1-[a-z-]+\.mjs$/.test(j.tool)));
  assert.deepEqual(BEHAVIOR_JOBS.slice(0,3).map(j=>j.name),['entry','mini-actions','mini-idle']);
  assert.ok(behaviorJobArgs(BEHAVIOR_JOBS[0],'out').includes('--shot-frames'));
  assert.throws(()=>behaviorJobArgs({name:'arbitrary'},'out'));
  assert.throws(()=>behaviorJobArgs(BEHAVIOR_JOBS.find(j=>j.name==='cursor-camera'),'out',{'cursor-camera':'old.json'}));
});
test('scoped matching and known differences retain distinct status and exit contracts',()=>{
  assert.equal(inspectBehaviorArtifact(report(),0,fp).accepted_scoped_result,true);
  const diff={...report(),status:'DIFFERENCES_FOUND'};
  assert.equal(inspectBehaviorArtifact(diff,1,fp).accepted_scoped_result,true);
  assert.equal(inspectBehaviorArtifact(diff,1,fp).status,'DIFFERENCES_FOUND');
  for(const [r,code] of [[diff,0],[report(),1],[{...report(),native_unchanged:false},0],
    [{...report(),source_after:{fingerprint:'b'.repeat(64)}},0],[{...report(),failures:['missing case']},0],
    [{...report(),status:'REVIEW_REQUIRED'},0]])assert.equal(inspectBehaviorArtifact(r,code,fp).accepted_scoped_result,false);
  assert.throws(()=>inspectBehaviorArtifact({...report(),pack:2},0,fp));
  assert.throws(()=>inspectBehaviorArtifact({...report(),full_pack_parity:'PASS'},0,fp));
});
test('batch rejects invalid workers and arbitrary cache keys before launching or creating output',async()=>{
  for(const workers of [0,5,1.5,NaN])await assert.rejects(runBehaviorBatch('.',`scratch/invalid-behavior-${process.pid}`,workers));
  await assert.rejects(runBehaviorBatch('.',`scratch/invalid-behavior-${process.pid}`,1,{unreviewed:'missing.json'}),/Unsupported cache/);
  await assert.rejects(runBehaviorBatch('..',`scratch/invalid-behavior-${process.pid}`,1),/own checkout/);
});
