import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { facts, derive, syncMarkdown } from './checklist-core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const configPath = path.resolve(arg('--config', path.join(here, 'config.example.json')));
const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const root = path.resolve(arg('--ops-dir', process.env.ASW_OPS_DIR || cfg.projectRoot || '.'));
const p = key => path.resolve(root, cfg[key]);
const host = arg('--host', '127.0.0.1');
const port = Number(arg('--port', cfg.port || 4545));
const token = host === '127.0.0.1' || host === 'localhost' ? '' : randomBytes(24).toString('hex');
const page = fs.readFileSync(path.join(here, 'index.html'));
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const entries = f => { try { return fs.readdirSync(f, { withFileTypes: true }); } catch { return []; } };
// Source text is untrusted. Avoid displaying lines that might contain credentials or connection information.
const clean = (s = '') => /(?:配对码|验证码|密码|密钥|凭证|secret|password|passwd|credential|authorization|cookie|api[_ -]?key|connection[_ -]?string|token\s*[:=]|env\s*[:=]|\b[A-Z0-9]{4}-[A-Z0-9]{4}\b)/i.test(s) ? '[sensitive content hidden]' : s.replace(/`/g, '').replace(/https?:\/\/\S+|\b(?:postgres(?:ql)?|redis|mongodb(?:\+srv)?):\/\/\S+/gi, '[URL hidden]').replace(/\b(?:token|secret|password|passwd|api[_-]?key|authorization|cookie|credential|connection[_ -]?string|dbhost|env)\b\s*[:=]\s*\S+/gi, '[redacted]').replace(/\b(?:sk|ghp|github_pat|xox[baprs])[-_][A-Za-z0-9_-]+/gi, '[redacted]').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 240);
const fields = s => Object.fromEntries([...s.matchAll(/(?:^|\s)(model|effort|tier|started|ended|rc)=((?:\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)|\S+)/g)].map(m => [m[1], m[2]]));
const parseDate = s => s ? new Date(s.replace(' ', 'T')) : null;
const dateKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const boardSummaries = () => { const map = {}; let running = false; for (const line of read(p('board')).split('\n')) { if (line.startsWith('## ')) running = line === '## Running'; if (!running || !line.startsWith('|')) continue; const parts = line.split('|').map(x => x.trim()); if (parts.length >= 5 && parts[1] !== 'run' && !parts[1].startsWith('---')) map[parts[1]] = clean(parts[4]); } return map; };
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
let health = {status:'checking', commit:null, dbOk:null, latestMigration:null, checkedAt:null};
async function updateHealth() {
  try { const response = await fetch(cfg.healthUrl, {signal: AbortSignal.timeout(10000), redirect:'error'}); if (!response.ok) throw Error(`HTTP ${response.status}`); const j = await response.json(); health = {status: j.ok === true && j.dbOk === true ? 'healthy' : 'unhealthy', commit: typeof j.commit === 'string' && /^[a-f0-9]{7,64}$/i.test(j.commit) ? j.commit : null, dbOk: typeof j.dbOk === 'boolean' ? j.dbOk : null, latestMigration: typeof j.latestMigration === 'string' && /^[a-z0-9_-]{1,128}$/i.test(j.latestMigration) ? j.latestMigration : null, checkedAt:new Date().toISOString()}; }
  catch { health = {...health, status:'unavailable', checkedAt:new Date().toISOString()}; } broadcast();
}
let machine = {load: null, memory: null};
function updateMachine() { execFile('sysctl', ['-n','vm.loadavg'], {timeout:4000}, (e,out) => { if (!e) machine.load = clean(out); broadcast(); }); execFile('memory_pressure', [], {timeout:4000, maxBuffer:65536}, (e,out) => { if (!e) machine.memory = clean(out.match(/System-wide memory free percentage:\s*\d+%/i)?.[0] || out.match(/(?:memory pressure|System-wide memory)[^\n]*/i)?.[0] || 'unavailable'); broadcast(); }); }
function snapshot() {
  const summaries = boardSummaries(); const now = new Date();
  const runs = entries(p('runs')).filter(d => d.isDirectory()).map(d => {
    const dir = path.join(p('runs'), d.name); const meta = fields(read(path.join(dir,'meta'))); const status = fields(read(path.join(dir,'status'))); const start = parseDate(meta.started); const end = parseDate(status.ended); const done = status.rc !== undefined; const summary = done ? read(path.join(dir,'last.md')).split('\n').find(x => x.trim()) : summaries[d.name];
    return {id:clean(d.name), name:clean(d.name.replace(/-\d{8}-\d{6}$/, '')), model:clean(meta.model || 'unknown'), effort:clean(meta.effort || ''), tier:clean(meta.tier || ''), started:meta.started || null, ended:status.ended || null, rc:done ? Number(status.rc) : null, elapsed:start && !isNaN(start) ? Math.max(0, Math.round(((end && !isNaN(end) ? end : now)-start)/1000)) : null, summary:clean(summary || (done ? 'No report available' : 'Running')), stage:done ? 'integrating' : 'running'};
  }).sort ( (a,b) => (b.started || '').localeCompare(a.started || ''));
  const orderList = entries(p('orders')).filter(x => x.isFile() && /^W\d/i.test(x.name) && /\.md$/i.test(x.name)).map(x => x.name.replace(/\.md$/i,''));
  const normalize = s => s.toLowerCase().replace(/[-_]/g,'').replace(/followup(\d+)/g,'f$1');
  const existing = new Set(runs.map(r => normalize(r.name)));
  const queued = orderList.filter(name => !existing.has(normalize(name))).map(name => ({id:name, name, model:'—', effort:'', tier:'', elapsed:null, summary:'等待运行 · No matching run', stage:'queued'}));
  const steps = read(p('integration')).split('\n').map(line => line.match(/^STEP\s+(\d+)\s+(OK|FAIL)\b(?:\s+([a-f\d]{7,64}))?\s*(.*)/i)).filter(Boolean).map(m => ({number:Number(m[1]), result:m[2].toUpperCase(), hash:m[3] || null, summary:clean(m[4]), live: health.status !== 'unavailable' && health.commit && m[3] && (health.commit.startsWith(m[3]) || m[3].startsWith(health.commit)) ? 'exact' : 'unknown'})).reverse();
  const data = JSON.parse(read(path.join(root,'dashboard','checklist.json')));
  const items = derive(data, facts(root,cfg,health));
  syncMarkdown(p('checklist'),data,items);
  const sections = data.sections.map(name => ({name, items:items.filter(i=>i.status===name)}));
  let totalWeight=0, liveWeight=0; for (const section of data.sections) { const group=items.filter(i=>i.section===section); const configured=cfg.checklistWeights?.[section]; const weight=typeof configured==='number' && configured>=0 ? configured : group.length; if(group.length) { totalWeight+=weight; liveWeight+=weight*group.filter(i=>i.status===data.sections[0]).length/group.length; } }
  const checklistView = {sections, percent:totalWeight ? Math.round(100*liveWeight/totalWeight) : null};
  const latest = read(p('state')).split(/^##\s+/m).pop() || '';
  return {updatedAt:now.toISOString(), health, machine, counts:{running:runs.filter(r=>r.rc===null).length, finishedToday:runs.filter(r=>r.ended && r.ended.startsWith(dateKey(now))).length, failed:runs.filter(r=>r.rc!==null && r.rc!==0).length, queued:queued.length}, runs, queued, steps, checklist:checklistView, events:read(p('events')).split('\n').filter(Boolean).slice(-30).reverse().map(clean), latestState:clean(latest.split('\n').find(x=>x.trim()) || '')};
}
const clients = new Set(); let timer;
function broadcast() { clearTimeout(timer); timer = setTimeout(() => { const state = snapshot(); if (!clients.size) return; const data = `data: ${JSON.stringify(state)}\n\n`; for (const res of clients) res.write(data); }, 150); }
const authorized = req => { if (!token) return true; const value = new URL(req.url, 'http://localhost').searchParams.get('token') || ''; const a = Buffer.from(value), b = Buffer.from(token); return a.length === b.length && timingSafeEqual(a,b); };
const server = http.createServer((req,res) => { res.setHeader('Cache-Control','no-store'); res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('X-Content-Type-Options','nosniff'); res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"); if (!authorized(req)) {res.writeHead(403); return res.end('Forbidden');} const url = new URL(req.url,'http://localhost'); if (url.pathname === '/') {res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); return res.end(page);} if (url.pathname === '/events') {res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive'}); res.write(`data: ${JSON.stringify(snapshot())}\n\n`); clients.add(res); req.on('close',()=>clients.delete(res)); return;} res.writeHead(404); res.end('Not found'); });
server.listen(port,host,()=>console.log(`Dashboard listening on http://${host}:${server.address().port}/${token ? '?token='+token : ''}`));
for (const target of [p('runs'), p('orders'), p('events'), p('integration'), p('board'), path.join(root,'dashboard','checklist.json'), p('state')]) { try { fs.watch(target, {recursive: fs.statSync(target).isDirectory()}, broadcast).on('error',()=>{}); } catch {} }
setInterval(broadcast,5000); setInterval(updateHealth,60000); setInterval(updateMachine,15000); setInterval(()=>{for (const c of clients) c.write(': heartbeat\n\n');},25000); updateHealth(); updateMachine();
