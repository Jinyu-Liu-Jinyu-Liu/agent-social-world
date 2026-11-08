import { test } from 'node:test';
import assert from 'node:assert/strict';
import { derive, render, SECTIONS, queuedOrders } from './checklist-core.mjs';
const item={id:'x',title:'示例',section:SECTIONS[3],workers:['W124'],steps:[34],override:null};
const f=(runs,number,step='OK')=>({runs,orders:['W124_inventory.md'],steps:new Map([[34,{number:34,result:step,hash:'abcdef1234'}]]),liveNumber:number});
const run=(rc)=>[{id:'W124-work-20261107-120000',rc,started:'2026-11-07 12:00:00'}];
test('statuses follow worker, integration, production, queue and override evidence',()=>{
  assert.equal(derive({items:[item]},f(run(null),35))[0].status,SECTIONS[2]);
  assert.equal(derive({items:[item]},f(run(0),35))[0].status,SECTIONS[0]);
  assert.equal(derive({items:[item]},f(run(0),null))[0].status,SECTIONS[1]);
  assert.equal(derive({items:[item]},f(run(0),35,'FAIL'))[0].status,SECTIONS[1]);
  assert.equal(derive({items:[item]},f([],null))[0].status,SECTIONS[3]);
  assert.equal(derive({items:[{...item,override:SECTIONS[4]}]},f(run(null),35))[0].status,SECTIONS[4]);
  assert.notEqual(derive({items:[item]},f(run(1),35))[0].status,SECTIONS[0]);
  const text=render({title:'清单',sections:SECTIONS},derive({items:[item]},f(run(0),35))); assert.match(text,/## ✅ 已上线\n- 示例/);
});
test('all linked workers and all linked steps must succeed',()=>{
  const combined={...item,workers:['W124','W125'],steps:[34,35]};
  assert.notEqual(derive({items:[combined]},f(run(0),35))[0].status,SECTIONS[0]);
});

test('queue includes only recent primary orders without a corresponding run and SHIP workers are running',()=>{
  const now=Date.now(), recent=now-1000, old=now-3*60*60*1000-1;
  const orders=['W1_topic.md','W2_topic.md','W3_topic.md','W4_followup_38.md','W5_start.md','SHIP_W6.md','RESUME_W7.md','W8_topic.md','W9_topic.md'].map(name=>({name,mtimeMs:name.startsWith('W8_')?old:recent}));
  assert.deepEqual(queuedOrders(orders,['W2-different-topic-20261108-010000','[REDACTED]-worktree-20261108-010000','W90-other'],now),['W1_topic','W9_topic']);
  const result=derive({items:[{...item,workers:['W124-worktree']}]},f([{id:'SHIP-W124-worktree-20261108-010000',rc:null,started:'2026-11-08 01:00:00'}],null))[0];
  assert.equal(result.status,SECTIONS[2]); assert.equal(result.running.length,1);
});
