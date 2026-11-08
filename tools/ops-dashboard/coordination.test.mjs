import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {coordinate,viewCoordination,LEASE_MS,OFFLINE_MS} from './coordination.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
test('claims, heartbeat, expiry, handoff and retry are persisted',()=>{
 const dir=fs.mkdtempSync(path.join(here,'.coord-test-'));process.env.BOARD_HOME=dir;
 try {const p={id:'demo'},items=[{id:'one'},{id:'two'}],t=100000000;let n=0;const act=(action,body,now=t,key=String(++n))=>coordinate(p,action,body,key,JSON.stringify({action,body}),items,now);
  act('join',{agent:'A',kind:'claude'});act('join',{agent:'B',kind:'codex'});assert.throws(()=>act('claim',{agent:'C',item:'one'}),/先加入/);
  const original=act('claim',{agent:'A',item:'one'},t,'claim-key');assert.deepEqual(act('claim',{agent:'A',item:'one'},t+500,'claim-key'),original);assert.throws(()=>act('claim',{agent:'B',item:'one'},t+1),/A/);assert.equal(viewCoordination(p,t+OFFLINE_MS-1).participants[0].online,true);assert.equal(viewCoordination(p,t+OFFLINE_MS).participants[0].online,false);assert.equal(viewCoordination(p,t+OFFLINE_MS).claims.one.agent,'A');
  act('beat',{agent:'A',item:'one',note:'进度'},t+OFFLINE_MS);assert.equal(viewCoordination(p,t+LEASE_MS).claims.one.agent,'A');assert.throws(()=>act('release',{agent:'B',item:'one'},t+LEASE_MS),/A/);
  const transfer=act('handoff',{from:'A',to:'B',item:'one',note:'继续'},t+LEASE_MS,'transfer');assert.equal(transfer.claim.agent,'B');assert.deepEqual(act('handoff',{from:'A',to:'B',item:'one',note:'继续'},t+LEASE_MS+1,'transfer'),transfer);assert.equal(viewCoordination(p,t+LEASE_MS).history.one.at(-1).note,'继续');
  assert.throws(()=>act('beat',{agent:'A',item:'one'},t+LEASE_MS+1),/B/);act('release',{agent:'B',item:'one'},t+LEASE_MS+1);act('claim',{agent:'A',item:'two'},t+LEASE_MS+2);assert.throws(()=>act('beat',{agent:'A',item:'two'},t+LEASE_MS*2+2),/结束/);assert.equal(viewCoordination(p,t+LEASE_MS*2+2).claims.two,undefined);assert.equal(act('claim',{agent:'B',item:'two'},t+LEASE_MS*2+2).claim.agent,'B');
 }finally{delete process.env.BOARD_HOME;fs.rmSync(dir,{recursive:true,force:true});}
});
