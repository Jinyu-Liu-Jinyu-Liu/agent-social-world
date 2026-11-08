import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
test('page renders Chinese labels and translates runtime events without executing untrusted text',()=>{
 const html=fs.readFileSync(path.join(here,'index.html'),'utf8'); const script=html.split('<script>')[1].split('</script>')[0];
 const nodes={}; const context={document:{getElementById:id=>nodes[id]??=( {innerHTML:'',textContent:''} )},location:{search:''},EventSource:class{},console}; vm.createContext(context);vm.runInContext(script,context);
 vm.runInContext(`render({health:{status:'healthy',commit:'abcdef123',dbOk:true,latestMigration:'ab123'},counts:{running:1,finishedToday:1,failed:0,queued:0},machine:{load:'{ 1 2 3 }',memory:'System-wide memory free percentage: 55%'},runs:[{name:'W124-test',model:'gpt-6',effort:'high',tier:'default',elapsed:65,rc:null,summary:'<script>bad</script>'}],queued:[],steps:[{number:35,result:'OK',hash:'abc1234',live:'exact',summary:'English'}],checklist:{percent:50,sections:[{name:'🔄 在做',items:[{id:'item-1',title:'任务',status:'🔄 在做',workers:['W124'],steps:[35],running:[],claim:{agent:'<img src=x>'}}]}]},events:['20:00:00 FINISHED W124-test rc=0 ended=2026-11-07 20:00:00 — review report'],updatedAt:'2026-11-07T20:00:00Z'})`,context);
 assert.match(nodes.checklist.innerHTML,/已认领：&lt;img src=x&gt;/);assert.doesNotMatch(nodes.checklist.innerHTML,/<img/);assert.match(nodes.events.innerHTML,/W124-test 已结束（成功）/);assert.doesNotMatch(nodes.events.innerHTML,/FINISHED|review report/);assert.match(nodes.metrics.innerHTML,/正常/);assert.doesNotMatch(nodes.metrics.innerHTML,/healthy|memory|unknown|FAIL/);assert.match(nodes.kanban.innerHTML,/1分/);assert.doesNotMatch(nodes.kanban.innerHTML,/<script>|Running|Integrating/);assert.match(nodes.steps.innerHTML,/成功/);assert.doesNotMatch(nodes.steps.innerHTML,/English|Unknown/);
 assert.ok(html.indexOf('项目清单')<html.indexOf('工作看板'));assert.doesNotMatch(html,/>[^<]*(?:Dashboard|Kanban|Recent events|Live operations)[^<]*</);
});
test('archived checklist has sections and items',()=>{const data=JSON.parse(fs.readFileSync(path.join(here,'../../docs/project/checklist.json'),'utf8'));assert.ok(data.sections.length);assert.ok(data.items.length);});
