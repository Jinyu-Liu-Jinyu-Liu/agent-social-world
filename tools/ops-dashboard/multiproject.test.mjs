import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { bootstrap, loadRegistry, register, readChecklist } from './registry.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const fixture=()=>fs.mkdtempSync(path.join(here,'.board-test-'));
test('registry discovers matching runs as read-only and rejects invalid IDs',()=>{
 const dir=fixture();process.env.BOARD_HOME=path.join(dir,'home');try{
  const root=path.join(dir,'scan');const run=path.join(root,'other','runs','run-1');fs.mkdirSync(run,{recursive:true});fs.writeFileSync(path.join(run,'status'),'rc=0');fs.writeFileSync(path.join(run,'last.md'),'报告');
  const cfg={runs:'runs',orders:'orders',events:'events',integration:'integration',board:'board',state:'state',checklist:'checklist.md'};
  const result=bootstrap(path.join(dir,'asw'),cfg,path.join(dir,'asw.json'),root);assert.equal(result.projects.length,2);const other=result.projects.find(p=>p.id!=='asw');assert.equal(other.readOnly,true);assert.equal(other.opsDir,path.join(root,'other'));assert.deepEqual(readChecklist(other).items,[]);assert.equal(loadRegistry().projects.length,2);assert.throws(()=>register({id:'../bad',name:'坏',opsDir:dir}));
 }finally{delete process.env.BOARD_HOME;fs.rmSync(dir,{recursive:true,force:true});}
});
test('API and CLI support projects, idempotent writes, isolation and non-loopback authentication',async()=>{
 const dir=fixture();const home=path.join(dir,'home');const root=path.join(dir,'ops');fs.mkdirSync(root);const config=path.join(dir,'config.json');const check=path.join(here,'checklist.json');
 fs.writeFileSync(config,JSON.stringify({projectRoot:root,runs:'runs',orders:'orders',events:'events',integration:'integration',board:'board',state:'state',checklist:'generated.md',port:0}));
 // Point ASW at a fixture source by pre-registering it, so the real checklist is never written.
 fs.mkdirSync(home);fs.writeFileSync(path.join(home,'projects.json'),JSON.stringify({projects:[{id:'asw',name:'测试项目',goal:'协调项目',handoffs:['HANDOFF.md','AGENTS.md'],opsDir:root,readOnly:false,sources:{checklistJson:path.join(dir,'check.json'),checklist:'generated.md'}}]}));fs.writeFileSync(path.join(dir,'check.json'),JSON.stringify({title:'测试',sections:['✅ 已上线','🧪 已测好、等合并上线','🔄 在做','⏳ 已排队','🧊 以后再做','需要人来做'],items:[]}));
 const token=randomBytes(24).toString('hex'); const child=spawn(process.execPath,[path.join(here,'server.mjs'),'--config',config,'--host','0.0.0.0','--port','0'],{env:{...process.env,BOARD_HOME:home,BOARD_SCAN_ROOT:'',BOARD_TOKEN:token},stdio:['ignore','pipe','pipe']});
 try{const address=await new Promise((resolve,reject)=>{let output='';const t=setTimeout(()=>reject(Error('startup timeout')),8000);child.on('exit',code=>reject(Error(`exit ${code}`)));child.stdout.on('data',chunk=>{output+=chunk;const m=output.match(/Dashboard listening on (\S+)/);if(m){clearTimeout(t);resolve(m[1].replace('0.0.0.0','127.0.0.1'));}});child.stderr.on('data',x=>{output+=x;});});const u=new URL(address),base=u.origin;
  assert.equal((await fetch(base+'/api/projects')).status,403);assert.equal((await fetch(base+'/api/projects/asw/note',{method:'POST'})).status,403);
  const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json','Idempotency-Key':'one'};const post=(url,body,h=headers)=>fetch(base+url,{method:'POST',headers:h,body:JSON.stringify(body)});
  const body={status:'running',title:'任务 <script>test</script>'};let res=await post('/api/projects/asw/add',body);assert.equal(res.status,200);const item=(await res.json()).result;res=await post('/api/projects/asw/add',body);assert.equal((await res.json()).result.id,item.id);res=await post('/api/projects/asw/add',{...body,title:'不同'});assert.equal(res.status,409);
  res=await post('/api/projects/asw/set',{item:item.id,status:'auto'},{...headers,'Idempotency-Key':'two'});assert.equal(res.status,200);
  res=await post('/api/projects/asw/note',{text:'进度'},{...headers,'Idempotency-Key':'three'});assert.equal(res.status,200);
  res=await post('/api/projects',{id:'new',name:'新项目',opsDir:root},{...headers,'Idempotency-Key':'four'});assert.equal(res.status,200);
  const cli=(...args)=>spawnSync(path.join(here,'board'),[...args,'--url',base,'--token',token,'--json'],{encoding:'utf8',timeout:8000});let c=cli('projects');assert.equal(c.status,0,c.stderr);assert.equal(JSON.parse(c.stdout).projects.length,2);c=cli('link','asw',item.id,'W139','STEP 35');assert.equal(c.status,0,c.stderr);c=cli('add','new','queued','新任务');assert.equal(c.status,0,c.stderr);const newId=JSON.parse(c.stdout).result.id;c=cli('set','new',newId,'testing');assert.equal(c.status,0,c.stderr);c=cli('note','new','完成测试');assert.equal(c.status,0,c.stderr);c=cli('register','cli-project','--name','命令行项目','--ops-dir',root);assert.equal(c.status,0,c.stderr);c=cli('set','new','missing','auto');assert.notEqual(c.status,0);assert.equal(JSON.parse(c.stderr).error.retryable,false);
  c=cli('join','asw','--agent','甲','--kind','codex');assert.equal(c.status,0,c.stderr);let brief=JSON.parse(c.stdout).briefing;assert.equal(brief.goal,'协调项目');assert.equal(brief.freeItems[0].id,item.id);assert.equal(brief.notes[0].text,'进度');assert.deepEqual(brief.handoffPaths,[path.join(root,'HANDOFF.md'),path.join(root,'AGENTS.md')]);
  c=cli('claim','asw',item.id,'--agent','甲');assert.equal(c.status,0,c.stderr);c=cli('join','asw','--agent','乙','--kind','claude');assert.equal(c.status,0,c.stderr);brief=JSON.parse(c.stdout).briefing;assert.equal(brief.openItems[0].owner,'甲');assert.equal(brief.freeItems.length,0);c=cli('claim','asw',item.id,'--agent','乙');assert.notEqual(c.status,0);assert.match(c.stderr,/甲/);
  c=cli('beat','asw','--agent','甲','--item',item.id,'--note','进行中');assert.equal(c.status,0,c.stderr);c=cli('handoff','asw',item.id,'--from','甲','--to','乙','--note','请继续');assert.equal(c.status,0,c.stderr);c=cli('release','asw',item.id,'--agent','乙');assert.equal(c.status,0,c.stderr);
  const reg=JSON.parse(fs.readFileSync(path.join(home,'projects.json'),'utf8'));reg.projects.find(p=>p.id==='new').readOnly=true;fs.writeFileSync(path.join(home,'projects.json'),JSON.stringify(reg));res=await post('/api/projects/new/note',{text:'不应写入'},{...headers,'Idempotency-Key':'readonly'});assert.equal(res.status,403);
  res=await fetch(base+'/api/projects/asw',{headers:{Authorization:`Bearer ${token}`}});const state=await res.json();assert.equal(state.state.checklist.sections.flatMap(s=>s.items).length,1);assert.deepEqual(state.state.checklist.sections.flatMap(s=>s.items)[0].steps,[35]);assert.equal(state.state.notes.length,2);assert.equal(state.state.participants.length,2);assert.equal(state.state.checklist.sections.flatMap(s=>s.items)[0].history.find(h=>h.type==='handoff').note,'请继续');
  const stream=await fetch(base+'/events?token='+token);const reader=stream.body.getReader();const first=await reader.read();const frame=JSON.parse(new TextDecoder().decode(first.value).slice(6));assert.ok(frame.states.asw);assert.ok(frame.states.new);await reader.cancel();
 }finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
