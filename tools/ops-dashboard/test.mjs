import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
test('a non-loopback listener refuses to start without a token',()=>{
 const dir=fs.mkdtempSync(path.join(here,'.server-test-'));try{
  const cfg=path.join(dir,'config.json');fs.writeFileSync(cfg,JSON.stringify({projectRoot:dir}));const env={...process.env,BOARD_HOME:path.join(dir,'home'),BOARD_SCAN_ROOT:''};delete env.BOARD_TOKEN;
  const result=spawnSync(process.execPath,[path.join(here,'server.mjs'),'--config',cfg,'--host','0.0.0.0','--port','0'],{env,encoding:'utf8',timeout:5000});assert.notEqual(result.status,0);assert.match(result.stderr,/BOARD_TOKEN/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
