import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SECTIONS = ['✅ 已上线','🧪 已测好、等合并上线','🔄 在做','⏳ 已排队','🧊 以后再做','需要人来做'];
export const read = f => { try { return fs.readFileSync(f,'utf8'); } catch { return ''; } };
const list = f => { try { return fs.readdirSync(f); } catch { return []; } };
const matches = (name,id) => new RegExp(`^${id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?:[-_]|$)`,'i').test(name);
// Only recent primary work orders without a run for their work number are queued.
export function queuedOrders(orders, runs, now = Date.now()) {
  const cutoff = now - 3 * 60 * 60 * 1000;
  return orders.filter(({name, mtimeMs}) => {
    const match = name.match(/^(W\d+)_([^/]+)\.md$/i);
    if (!match || /(?:^|_)(?:followup|start)(?:_|$)/i.test(match[2]) || mtimeMs < cutoff || mtimeMs > now) return false;
    const prefix = new RegExp(`^(?:SHIP-)?${match[1]}-`, 'i');
    return !runs.some(run => prefix.test(run));
  }).map(({name}) => name.replace(/\.md$/i, ''));
}
export function facts(root,cfg,health) {
  const runs = list(path.resolve(root,cfg.runs)).map(id => { const dir=path.resolve(root,cfg.runs,id); const meta=read(path.join(dir,'meta')); const status=read(path.join(dir,'status')); const started=meta.match(/\bstarted=(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)/)?.[1]; const rc=status.match(/\brc=(-?\d+)/)?.[1]; return {id,started:started || '',rc:rc===undefined?null:Number(rc)}; }).filter(r=>r.started).sort((a,b)=>b.started.localeCompare(a.started));
  const orders = list(path.resolve(root,cfg.orders)).filter(n=>/\.md$/i.test(n));
  const steps = read(path.resolve(root,cfg.integration)).split('\n').map(line=>line.match(/^STEP\s+(\d+)\s+(OK|FAIL)\b(?:\s+([a-f\d]{7,64}))?/i)).filter(Boolean).map(m=>({number:Number(m[1]),result:m[2].toUpperCase(),hash:m[3]||null}));
  const latest = new Map(); for (const s of steps) latest.set(s.number,s);
  const liveSteps = health?.status==='healthy' && health.commit ? [...latest.values()].filter(s=>s.result==='OK' && s.hash && (s.hash===health.commit || s.hash.length>=7 && health.commit.startsWith(s.hash))) : [];
  return {runs,orders,steps:latest,liveNumber:liveSteps.length?Math.max(...liveSteps.map(s=>s.number)):null};
}
export function derive(data,f) {
  return data.items.map(item=>{
    const links=item.workers||[]; const runsByWorker=links.map(w=>f.runs.filter(r=>matches(r.id,w) || (r.id.toUpperCase().startsWith('SHIP-') && matches(r.id.slice(5),w)))); const active=runsByWorker.flat().filter(r=>r.rc===null); let status=item.section;
    if (active.length) status=SECTIONS[2];
    else if (links.length && runsByWorker.every(r=>r.length && r[0].rc===0)) {
      const stepIds=item.steps||[];
      status=stepIds.length && stepIds.every(n=>f.steps.get(n)?.result==='OK' && f.steps.get(n)?.hash && f.liveNumber!==null && n<=f.liveNumber) ? SECTIONS[0] : SECTIONS[1];
    } else if (links.some((w,i)=>!runsByWorker[i].length && f.orders.some(o=>matches(o,w)))) status=SECTIONS[3];
    if (item.override) status=item.override;
    const running=active.map(r=>({id:r.id,started:r.started}));
    return {...item,status,running};
  });
}
export function render(data,items,now=new Date()) {
  const stamp=new Intl.DateTimeFormat('sv-SE',{timeZone:process.env.TZ||undefined,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(now);
  let text=`# ${data.title}（更新：${stamp}）\n\n状态：✅ 已上线　🧪 已测好、等合并上线　🔄 在做　⏳ 已排队　🧊 以后再做\n`;
  for (const section of data.sections) { text+=`\n## ${section}\n`; for (const item of items.filter(i=>i.status===section)) text+=`- ${item.title}\n`; }
  return text;
}
export function syncMarkdown(file,data,items) {
  const body=render(data,items); const existing=read(file);
  const withoutStamp=s=>s.replace(/（更新：[^）]+）/, '（更新）');
  let sourceNewer=false; try { sourceNewer=fs.statSync(path.join(path.dirname(fileURLToPath(import.meta.url)),'checklist.json')).mtimeMs > fs.statSync(file).mtimeMs; } catch { sourceNewer=true; }
  if (sourceNewer || withoutStamp(existing)!==withoutStamp(body)) { const temp=path.join(path.dirname(fileURLToPath(import.meta.url)),`markdown-${process.pid}.tmp`); fs.writeFileSync(temp,body); fs.renameSync(temp,file); return true; } return false;
}
export async function fetchHealth(url) {
  try { const r=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'}); if(!r.ok) throw Error('health unavailable'); const j=await r.json(); return {status:j.ok===true&&j.dbOk===true?'healthy':'unhealthy',commit:typeof j.commit==='string' && /^[a-f\d]{7,64}$/i.test(j.commit)?j.commit:null,dbOk:typeof j.dbOk==='boolean'?j.dbOk:null,latestMigration:typeof j.latestMigration==='string'&&/^[a-z0-9_-]{1,128}$/i.test(j.latestMigration)?j.latestMigration:null,checkedAt:new Date().toISOString()}; }
  catch {return {status:'unavailable',commit:null,dbOk:null,latestMigration:null,checkedAt:new Date().toISOString()};}
}
