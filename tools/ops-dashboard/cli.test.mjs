import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
test('add, link, set and auto update JSON and generated Markdown',()=>{
 const dir=fs.mkdtempSync(path.join(here,'.cli-test-'));
 try {
  for(const name of ['checklist.mjs','checklist-core.mjs']) fs.copyFileSync(path.join(here,name),path.join(dir,name));
  fs.writeFileSync(path.join(dir,'config.example.json'),JSON.stringify({projectRoot:'.',runs:'runs',orders:'orders',integration:'integration.log',checklist:'generated.md',healthUrl:'http://127.0.0.1:1/health'}));
  fs.mkdirSync(path.join(dir,'dashboard')); const sections=['✅ 已上线','🧪 已测好、等合并上线','🔄 在做','⏳ 已排队','🧊 以后再做','需要人来做'];
  fs.writeFileSync(path.join(dir,'dashboard','checklist.json'),JSON.stringify({title:'Test',sections,items:[]}));
  const cli=(...args)=>{const r=spawnSync(process.execPath,[path.join(dir,'checklist.mjs'),...args],{encoding:'utf8',timeout:15000,env:{...process.env,ASW_OPS_DIR:dir}});assert.equal(r.status,0,r.stderr);};
  cli('add','demo','queued','测试条目'); cli('link','demo','W124','STEP 35'); cli('set','demo','human');
  let data=JSON.parse(fs.readFileSync(path.join(dir,'dashboard','checklist.json'),'utf8')); assert.deepEqual(data.items[0].workers,['W124']); assert.deepEqual(data.items[0].steps,[35]); assert.match(fs.readFileSync(path.join(dir,'generated.md'),'utf8'),/## 需要人来做\n- 测试条目/);
  cli('set','demo','auto'); data=JSON.parse(fs.readFileSync(path.join(dir,'dashboard','checklist.json'),'utf8')); assert.equal(data.items[0].override,null);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
