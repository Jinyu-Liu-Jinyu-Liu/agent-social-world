import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
test('real data is available and updated, and non-loopback mode requires a token', {skip: !process.env.ASW_OPS_DIR}, async () => {
  const port = 46542; const child = spawn(process.execPath, [path.join(here, 'server.mjs'), '--config', path.join(here, 'config.example.json'), '--host', '0.0.0.0', '--port', String(port)], {stdio:['ignore','pipe','pipe']});
  try {
    const url = await new Promise((resolve,reject) => { let output=''; const timeout = setTimeout(()=>reject(Error('startup timeout')),10000); child.once('exit', code=>reject(Error(`server exited ${code}`))); child.stdout.on('data', chunk=>{output+=chunk; const match=output.match(/Dashboard listening on (\S+)/); if(match) {clearTimeout(timeout); resolve(match[1].replace('0.0.0.0','127.0.0.1'));}}); });
    const u = new URL(url); const base = `http://127.0.0.1:${port}`;
    assert.equal((await fetch(base)).status,403);
    const page = await fetch(url); assert.equal(page.status,200); assert.match(await page.text(),/工作看板/);
    const response = await fetch(`${base}/events${u.search}`); assert.equal(response.status,200);
    const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer='';
    async function next() { while (!buffer.includes('\n\n')) {const result=await reader.read(); if(result.done) throw Error('stream ended'); buffer+=decoder.decode(result.value,{stream:true});} const i=buffer.indexOf('\n\n'); const frame=buffer.slice(0,i); buffer=buffer.slice(i+2); return frame.startsWith('data: ') ? JSON.parse(frame.slice(6)) : next(); }
    const data = await next(); assert.ok(data.runs.length>0); assert.ok(data.steps.length>0); assert.ok(data.checklist.sections.length>0); assert.ok(data.counts.running>=0); assert.equal(typeof data.runs[0].name,'string');
    const second = await Promise.race([next(),new Promise((_,reject)=>setTimeout(()=>reject(Error('no update')),8000))]); assert.ok(second.updatedAt>=data.updatedAt); await reader.cancel();
  } finally { child.kill(); }
});
