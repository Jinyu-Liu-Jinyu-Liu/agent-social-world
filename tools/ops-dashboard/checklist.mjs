#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECTIONS, facts, derive, syncMarkdown, fetchHealth } from './checklist-core.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(process.env.ASW_OPS_DIR || '.'); const file=path.join(root,'dashboard','checklist.json'); const config=JSON.parse(fs.readFileSync(path.join(here,'config.example.json'),'utf8'));
const data=JSON.parse(fs.readFileSync(file,'utf8')); const [command,...args]=process.argv.slice(2);
const aliases={live:SECTIONS[0],testing:SECTIONS[1],running:SECTIONS[2],queued:SECTIONS[3],future:SECTIONS[4],human:SECTIONS[5]};
const fail=message=>{console.error(message);process.exit(1);};
const section=s=>aliases[s]||SECTIONS.find(x=>x===s);
const item=id=>data.items.find(i=>i.id===id)||fail('Unknown item id: '+id);
if (command==='add') { const [id,kind,...words]=args; if(!id||!section(kind)||!words.length||data.items.some(i=>i.id===id)) fail('Usage: add ID live|testing|running|queued|future|human "title" (unique ID required)'); data.items.push({id,title:words.join(' '),section:section(kind),workers:[],steps:[],override:null}); }
else if(command==='set') { const [id,value,...extra]=args; if(!id||!value||extra.length) fail('Usage: set ID auto|live|testing|running|queued|future|human'); const it=item(id); if(value!=='auto'&&!section(value)) fail('Unknown status'); it.override=value==='auto'?null:section(value); }
else if(command==='link') { const [id,...links]=args; if(!id||!links.length) fail('Usage: link ID W124 "STEP 35" (add links; use clear to remove all)'); const it=item(id); if(links.length===1&&links[0]==='clear'){it.workers=[];it.steps=[];} else for(const link of links){ const worker=link.match(/^W\d+[a-z]?$/i), step=link.match(/^(?:STEP\s*)?(\d+)$/i); if(worker){ const w=worker[0].toUpperCase(); if(!it.workers.includes(w))it.workers.push(w); }else if(step){const n=Number(step[1]);if(!it.steps.includes(n))it.steps.push(n);}else fail('Invalid link: '+link); } }
else fail('Usage: checklist.mjs add|set|link (see README)');
const temp=file+'.'+process.pid+'.tmp'; fs.writeFileSync(temp,JSON.stringify(data,null,2)+'\n'); fs.renameSync(temp,file);
const health=await fetchHealth(config.healthUrl); syncMarkdown(path.resolve(root,config.checklist),data,derive(data,facts(root,config,health))); console.log('Updated '+(args[0]||'checklist'));
