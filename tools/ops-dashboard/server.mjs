import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { timingSafeEqual, createHash } from 'node:crypto';
import { bootstrap, loadRegistry, register, readChecklist, writeChecklist, readNotes, writeNotes, readRequests, writeRequests } from './registry.mjs';
import { SECTIONS } from './checklist-core.mjs';
import { coordinate, viewCoordination, coordinationNotes } from './coordination.mjs';
import { fileURLToPath } from 'node:url';
import { facts, derive, syncMarkdown } from './checklist-core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const configPath = path.resolve(arg('--config', path.join(here, 'config.example.json')));
const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const root = path.resolve(arg('--ops-dir', process.env.ASW_OPS_DIR || cfg.projectRoot || '.'));
const aswRoot = root;
const projects = bootstrap(aswRoot, cfg, path.join(root,'dashboard','checklist.json'), process.env.BOARD_SCAN_ROOT === '' ? null : process.env.BOARD_SCAN_ROOT);
const projectConfig = project => Object.fromEntries(['runs','orders','events','integration','board','state','checklist'].map(key => [key, project.sources[key] || '.agent-board-missing-source']));
const host = arg('--host', '127.0.0.1');
const port = Number(arg('--port', cfg.port || 4545));
const remote = host !== '127.0.0.1' && host !== 'localhost' && host !== '::1';
if(remote && !process.env.BOARD_TOKEN) throw Error('非回环监听需要设置 BOARD_TOKEN');
const tokenHash = remote ? createHash('sha256').update(process.env.BOARD_TOKEN).digest() : null;
delete process.env.BOARD_TOKEN;
const page = fs.readFileSync(path.join(here, 'index.html'));
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const entries = f => { try { return fs.readdirSync(f, { withFileTypes: true }); } catch { return []; } };
// Source text is untrusted. Avoid displaying lines that might contain credentials or connection information.
const clean = (s = '') => /(?:配对码|验证码|密码|密钥|凭证|secret|password|passwd|credential|authorization|cookie|api[_ -]?key|connection[_ -]?string|token\s*[:=]|env\s*[:=]|\b[A-Z0-9]{4}-[A-Z0-9]{4}\b)/i.test(s) ? '[sensitive content hidden]' : s.replace(/`/g, '').replace(/https?:\/\/\S+|\b(?:postgres(?:ql)?|redis|mongodb(?:\+srv)?):\/\/\S+/gi, '[URL hidden]').replace(/\b(?:token|secret|password|passwd|api[_-]?key|authorization|cookie|credential|connection[_ -]?string|dbhost|env)\b\s*[:=]\s*\S+/gi, '[redacted]').replace(/\b(?:sk|ghp|github_pat|xox[baprs])[-_][A-Za-z0-9_-]+/gi, '[redacted]').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 240);
const fields = s => Object.fromEntries([...s.matchAll(/(?:^|\s)(model|effort|tier|started|ended|rc)=((?:\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)|\S+)/g)].map(m => [m[1], m[2]]));
const parseDate = s => s ? new Date(s.replace(' ', 'T')) : null;
const dateKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const boardSummaries = p => { const map = {}; let running = false; for (const line of read(p('board')).split('\n')) { if (line.startsWith('## ')) running = line === '## Running'; if (!running || !line.startsWith('|')) continue; const parts = line.split('|').map(x => x.trim()); if (parts.length >= 5 && parts[1] !== 'run' && !parts[1].startsWith('---')) map[parts[1]] = clean(parts[4]); } return map; };
function checklist(text) {
  const sections = []; let section;
  for (const line of text.split('\n')) {
    if (/^##\s+/.test(line)) { section = {name: clean(line.replace(/^##\s+/, '')), total: 0, done: 0}; sections.push(section); }
    const item = line.match(/^\s*[-*]\s+(?:\[([ xX])\]\s*)?/);
    if (section && item) { section.total++; if (item[1] && item[1].toLowerCase() === 'x' || !item[1] && new RegExp(cfg.liveSectionPattern || '已上线', 'i').test(section.name)) section.done++; }
  }
  const usable = sections.filter(s => s.total);
  let weighted = 0, weights = 0;
  for (const s of usable) { s.percent = Math.round(100*s.done/s.total); const specified = cfg.checklistWeights?.[s.name]; s.weight = typeof specified === 'number' && specified >= 0 ? specified : s.total; weighted += s.weight*s.done/s.total; weights += s.weight; }
  return {sections: usable, percent: weights ? Math.round(weighted/weights*100) : null};
}
const cfgBase = cfg; const projectHealth = new Map();
let health = {status:'checking', commit:null, dbOk:null, latestMigration:null, checkedAt:null};
async function updateHealth() {
 await Promise.all(loadRegistry().projects.map(async project => { const url=project.sources.healthUrl;if(!url)return;let value;
  try {const response=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'});if(!response.ok)throw Error('health');const j=await response.json();value={status:j.ok===true&&j.dbOk===true?'healthy':'unhealthy',commit:typeof j.commit==='string'&&/^[a-f0-9]{7,64}$/i.test(j.commit)?j.commit:null,dbOk:typeof j.dbOk==='boolean'?j.dbOk:null,latestMigration:typeof j.latestMigration==='string'&&/^[a-z0-9_-]{1,128}$/i.test(j.latestMigration)?j.latestMigration:null,checkedAt:new Date().toISOString()};}
  catch {value={status:'unavailable',commit:null,dbOk:null,latestMigration:null,checkedAt:new Date().toISOString()};} projectHealth.set(project.id,value);
 }));broadcast();
}
let machine = {load: null, memory: null};
function updateMachine() { execFile('sysctl', ['-n','vm.loadavg'], {timeout:4000}, (e,out) => { if (!e) machine.load = clean(out); broadcast(); }); execFile('memory_pressure', [], {timeout:4000, maxBuffer:65536}, (e,out) => { if (!e) machine.memory = clean(out.match(/System-wide memory free percentage:\s*\d+%/i)?.[0] || out.match(/(?:memory pressure|System-wide memory)[^\n]*/i)?.[0] || 'unavailable'); broadcast(); }); }
function snapshot(project) {
  const root = project.opsDir; const cfg = {...projectConfig(project), checklistWeights:project.id==='asw' ? cfgBase.checklistWeights : {}}; const p = key => path.resolve(root,cfg[key]); const health = projectHealth.get(project.id) || {status:'unavailable',commit:null,dbOk:null,latestMigration:null,checkedAt:null};
  const summaries = boardSummaries(p); const now = new Date();
  const runs = entries(p('runs')).filter(d => d.isDirectory()).map(d => {
    const dir = path.join(p('runs'), d.name); const meta = fields(read(path.join(dir,'meta'))); const status = fields(read(path.join(dir,'status'))); const start = parseDate(meta.started); const end = parseDate(status.ended); const done = status.rc !== undefined; const summary = done ? read(path.join(dir,'last.md')).split('\n').find(x => x.trim()) : summaries[d.name];
    return {id:clean(d.name), name:clean(d.name.replace(/-\d{8}-\d{6}$/, '')), model:clean(meta.model || 'unknown'), effort:clean(meta.effort || ''), tier:clean(meta.tier || ''), started:meta.started || null, ended:status.ended || null, rc:done ? Number(status.rc) : null, elapsed:start && !isNaN(start) ? Math.max(0, Math.round(((end && !isNaN(end) ? end : now)-start)/1000)) : null, summary:clean(summary || (done ? 'No report available' : 'Running')), stage:done ? 'integrating' : 'running'};
  }).sort ( (a,b) => (b.started || '').localeCompare(a.started || ''));
  const orderList = entries(p('orders')).filter(x => x.isFile() && /^W\d/i.test(x.name) && /\.md$/i.test(x.name)).map(x => x.name.replace(/\.md$/i,''));
  const normalize = s => s.toLowerCase().replace(/[-_]/g,'').replace(/followup(\d+)/g,'f$1');
  const existing = new Set(runs.map(r => normalize(r.name)));
  const queued = orderList.filter(name => !existing.has(normalize(name))).map(name => ({id:name, name, model:'—', effort:'', tier:'', elapsed:null, summary:'等待运行 · No matching run', stage:'queued'}));
  const steps = read(p('integration')).split('\n').map(line => line.match(/^STEP\s+(\d+)\s+(OK|FAIL)\b(?:\s+([a-f\d]{7,64}))?\s*(.*)/i)).filter(Boolean).map(m => ({number:Number(m[1]), result:m[2].toUpperCase(), hash:m[3] || null, summary:clean(m[4]), live: health.status !== 'unavailable' && health.commit && m[3] && (health.commit.startsWith(m[3]) || m[3].startsWith(health.commit)) ? 'exact' : 'unknown'})).reverse();
  const data = readChecklist(project);
  const coordination = viewCoordination(project);
  const items = derive(data, facts(root,cfg,health)).map(item=>({...item,claim:coordination.claims[item.id]||null,history:coordination.history[item.id]||[]}));
  if (!project.readOnly && project.sources.checklist) syncMarkdown(p('checklist'),data,items);
  const sections = data.sections.map(name => ({name, items:items.filter(i=>i.status===name)}));
  let totalWeight=0, liveWeight=0; for (const section of data.sections) { const group=items.filter(i=>i.section===section); const configured=cfg.checklistWeights?.[section]; const weight=typeof configured==='number' && configured>=0 ? configured : group.length; if(group.length) { totalWeight+=weight; liveWeight+=weight*group.filter(i=>i.status===data.sections[0]).length/group.length; } }
  const checklistView = {sections, percent:totalWeight ? Math.round(100*liveWeight/totalWeight) : null};
  const latest = read(p('state')).split(/^##\s+/m).pop() || '';
  return {updatedAt:now.toISOString(), health, machine, counts:{running:runs.filter(r=>r.rc===null).length, finishedToday:runs.filter(r=>r.ended && r.ended.startsWith(dateKey(now))).length, failed:runs.filter(r=>r.rc!==null && r.rc!==0).length, queued:queued.length}, runs, queued, steps, checklist:checklistView, events:read(p('events')).split('\n').filter(Boolean).slice(-30).reverse().map(clean), latestState:clean(latest.split('\n').find(x=>x.trim()) || ''), notes:[...readNotes(project),...coordinationNotes(project)].sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,30).map(n=>({text:clean(n.text),at:n.at,agent:n.agent||null})), participants:coordination.participants};
}
const clients = new Set(); let timer;
function broadcast() { clearTimeout(timer); timer = setTimeout(() => { const state = allSnapshots(); if (!clients.size) return; const data = `data: ${JSON.stringify(state)}\n\n`; for (const res of clients) res.write(data); }, 150); }
function allSnapshots() { const current=loadRegistry().projects; const states=Object.fromEntries(current.map(project=>[project.id,snapshot(project)])); return {...states.asw, projects:current, states}; }
const authorized = req => { if (!tokenHash) return true; const value = (req.headers.authorization || '').replace(/^Bearer\s+/i,'') || new URL(req.url, 'http://localhost').searchParams.get('token') || '';  const a = createHash('sha256').update(value).digest(); return timingSafeEqual(a,tokenHash); };
const aliases={live:SECTIONS[0],testing:SECTIONS[1],running:SECTIONS[2],queued:SECTIONS[3],future:SECTIONS[4],human:SECTIONS[5]};
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
function mutate(project, action, body, key) {
 if(project.readOnly) throw fail('项目为只读',403);
 const data=readChecklist(project);
 if(action==='add') { const section=aliases[body.status] || SECTIONS.find(s=>s===body.status); if(!section || typeof body.title!=='string' || !body.title.trim() || body.title.length>2000) throw fail('状态或标题无效'); const id='item-'+createHash('sha256').update(key).digest('hex').slice(0,16); let item=data.items.find(i=>i.id===id); if(!item){item={id,title:body.title.trim(),section,workers:[],steps:[],override:null};data.items.push(item);writeChecklist(project,data);} return item; }
 if(action==='note') {if(typeof body.text!=='string' || !body.text.trim() || body.text.length>4000) throw fail('进度内容无效'); const notes=readNotes(project); let note=notes.find(n=>n.key===key); if(!note){note={key,text:body.text.trim(),at:new Date().toISOString()};notes.push(note);writeNotes(project,notes);} return note;}
 const item=data.items.find(i=>i.id===body.item); if(!item) throw fail('条目不存在',404);
 if(action==='set') {const status=body.status==='auto'?null:(aliases[body.status] || SECTIONS.find(s=>s===body.status)); if(status===undefined) throw fail('状态无效'); item.override=status;}
 else if(action==='link') {if(!Array.isArray(body.links) || !body.links.length) throw fail('链接无效'); item.workers ||= []; item.steps ||= []; for(const link of body.links){if(typeof link!=='string')throw fail('链接无效');const worker=link.match(/^W\d+[a-z]?$/i),step=link.match(/^STEP\s+(\d+)$/i);if(worker){const w=worker[0].toUpperCase();if(!item.workers.includes(w))item.workers.push(w);}else if(step){const n=Number(step[1]);if(!item.steps.includes(n))item.steps.push(n);}else if(link==='clear' && body.links.length===1){item.workers=[];item.steps=[];}else throw fail('链接无效');}}
 else throw fail('操作不存在',404); writeChecklist(project,data); return item;
}
function send(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));}
const server = http.createServer(async (req,res) => { res.setHeader('Cache-Control','no-store'); res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('X-Content-Type-Options','nosniff'); res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"); if (!authorized(req)) return send(res,403,{error:{message:'无权访问',retryable:false}}); const url = new URL(req.url,'http://localhost');
 try {
 if(req.method==='GET' && url.pathname==='/') {res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page);}
 if(req.method==='GET' && url.pathname==='/events') {res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive'});res.write(`data: ${JSON.stringify(allSnapshots())}\n\n`);clients.add(res);req.on('close',()=>clients.delete(res));return;}
 if(req.method==='GET' && url.pathname==='/api/projects') return send(res,200,{projects:loadRegistry().projects});
 const match=url.pathname.match(/^\/api\/projects\/([a-z0-9_-]+)(?:\/(add|set|link|note|join|claim|release|beat|handoff))?$/);
 if(req.method==='GET' && match && !match[2]) {const project=loadRegistry().projects.find(p=>p.id===match[1]);if(!project)throw fail('项目不存在',404);return send(res,200,{project,state:snapshot(project)});}
 if(req.method==='POST' && (url.pathname==='/api/projects' || match?.[2])) {
  if(req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) throw fail('来源不允许',403);
  const key=req.headers['idempotency-key'];if(typeof key!=='string'||!key.trim()||key.length>200)throw fail('需要幂等键'); let raw=''; for await(const chunk of req){raw+=chunk;if(raw.length>65536)throw fail('请求过大',413);} let body;try{body=JSON.parse(raw);}catch{throw fail('JSON 无效');} if(!body || typeof body!=='object' || Array.isArray(body))throw fail('请求无效');
  const requestId=createHash('sha256').update(key).digest('hex'); const fingerprint=createHash('sha256').update(url.pathname+'\n'+raw).digest('hex');const requests=readRequests();if(requests[requestId]) {if(requests[requestId].fingerprint!==fingerprint)throw fail('幂等键已用于其他请求',409);return send(res,200,requests[requestId].result);}
  let result;if(url.pathname==='/api/projects'){try{result={project:register(body)};}catch(error){throw fail(error.message,error.status || 400);}}else{const project=loadRegistry().projects.find(p=>p.id===match[1]);if(!project)throw fail('项目不存在',404);if(['join','claim','release','beat','handoff'].includes(match[2])){const resultData=coordinate(project,match[2],body,requestId,fingerprint,readChecklist(project).items);if(match[2]==='join'){const state=snapshot(project);const sections=state.checklist.sections;const open=sections.filter(s=>s.name!==SECTIONS[0]).flatMap(s=>s.items);const docs=project.handoffs || project.sources.handoffs || [];result={...resultData,briefing:{goal:project.goal || project.sources.goal || readChecklist(project).title,sections:sections.map(s=>({name:s.name,count:s.items.length})),openItems:open.map(i=>({id:i.id,title:i.title,status:i.status,owner:i.claim?.agent || null,history:i.history})),freeItems:open.filter(i=>!i.claim).map(i=>({id:i.id,title:i.title,status:i.status})),notes:state.notes,events:state.events,handoffPaths:(Array.isArray(docs)?docs:[]).filter(x=>typeof x==='string').map(x=>path.resolve(project.opsDir,x)),participants:state.participants}};}else result={result:resultData};}else result={result:mutate(project,match[2],body,requestId)};}
  requests[requestId]={fingerprint,result};writeRequests(requests);broadcast();return send(res,200,result);
 }
 throw fail('接口不存在',404);
 } catch(error){return send(res,error.status || 500,{error:{message:error.status?error.message:'操作失败',retryable:!error.status}});}
});
server.listen(port,host,()=>console.log(`Dashboard listening on http://${host}:${server.address().port}/`));
const p = key => path.resolve(aswRoot,cfg[key]);
for (const target of [p('runs'), p('orders'), p('events'), p('integration'), p('board'), path.join(root,'dashboard','checklist.json'), p('state')]) { try { fs.watch(target, {recursive: fs.statSync(target).isDirectory()}, broadcast).on('error',()=>{}); } catch {} }
setInterval(broadcast,5000); setInterval(updateHealth,60000); setInterval(updateMachine,15000); setInterval(()=>{for (const c of clients) c.write(': heartbeat\n\n');},25000); if(loadRegistry().projects.some(p=>p.sources.healthUrl)) updateHealth(); updateMachine();
