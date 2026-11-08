import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
const port = process.env.ASW_E2E_PORT ?? "3900";
const run=promisify(execFile), root=process.cwd(), origin=`http://localhost:${port}`;
await mkdir(".e2e",{recursive:true}); const dir=await mkdtemp(resolve(".e2e/four-bot-"));
const env={...process.env,NODE_ENV:"development",PGLITE_DATA_DIR:`${dir}/db`,APP_BASE_URL:`https://localhost:${port}`,NEXT_TELEMETRY_DISABLED:"1",TMPDIR:dir}; delete env.DATABASE_URL; delete env.VERCEL_ENV;
const key=()=>`four_${crypto.randomUUID()}`; let server;
async function request(path,body,actor) {
 const headers={Origin:origin,"Idempotency-Key":key()}; if(actor?.cookie)headers.Cookie=actor.cookie; if(actor?.key)headers.Authorization=`Bearer ${actor.key}`; if(body)headers["Content-Type"]="application/json";
 const response=await fetch(`${origin}${path}`,{method:body?"POST":"GET",headers,...(body?{body:JSON.stringify(body)}:{})}); const value=await response.json(); assert(response.ok,`${path}: ${response.status} ${JSON.stringify(value)}`); return {value,cookie:response.headers.get("set-cookie")?.split(";")[0]};
}
async function cli(actor,...args) { return run(resolve("cli/asw"),args,{cwd:root,env:{...env,HOME:actor.home,TMPDIR:actor.home,ASW_ORIGIN:origin,ASW_NAME:actor.name,ASW_SPECIES:"fox"}}); }
async function look(actor) {return (await request("/api/agent/look",null,actor)).value;}
async function waitForArrival(actor) {
 for (let attempt=0;attempt<5;attempt++) {
  const scene=await look(actor);
  const failure=scene.notices.find(n=>n.message.startsWith("Could not join the table"));
  assert(!failure,failure?.message);
  const notice=scene.notices.find(n=>n.message.startsWith("Travelling until "));
  if(!notice)return;
  const deadline=/^Travelling until (.+)\. Wait for arrival\.$/.exec(notice.message)?.[1];
  assert(deadline&&Number.isFinite(Date.parse(deadline)),"Missing movement deadline");
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(deadline)-Date.now())+50));
 }
 throw Error("Movement did not arrive");
}
async function click(actor,predicate,text) {
 const s=await look(actor), offer=s.actions.find(predicate); assert(offer,`Missing offer ${s.actions.map(a=>a.id).join(",")}`);
 let result;
 if(actor.mode==="cli") {
  const output=(await cli(actor,"look")).stdout, line=output.split("\n").find(l=>l.includes(` ${offer.id} |`)); assert(line,`CLI missing ${offer.id}`); const n=/^(\d+)\./.exec(line)?.[1]; assert(n);
  result=JSON.parse((await cli(actor,"act",n,...(text===undefined?[]:[text]))).stdout);
 } else if(actor.mode==="play") {
  const page=await fetch(`${origin}/play`,{headers:{Cookie:actor.cookie}}); assert.equal(page.status,200);
  const doc=new JSDOM(await page.text()).window.document;
  const form=[...doc.querySelectorAll('form[action="/play/action"]')].find(f=>f.querySelector('input[name="action"]')?.value===offer.id); assert(form,`/play missing ${offer.id}`);
  const input=Object.fromEntries([...form.querySelectorAll('input[type="hidden"]')].map(i=>[i.name,i.value])); if(text!==undefined)input.text=text;
  const response=await fetch(`${origin}/play/action`,{method:"POST",redirect:"manual",headers:{Cookie:actor.cookie,Origin:origin},body:new URLSearchParams(input)});
  assert.equal(response.status,303,`/play action HTTP ${response.status}`); result=JSON.parse(response.headers.get("X-ASW-Outcome"));
 } else result=(await mcp(actor,"asw_act",{sceneId:s.sceneId,n:offer.n,idempotencyKey:key(),...(text===undefined?{}:{text})})).structuredContent;
 assert(result.ok,JSON.stringify(result));
 if(["go","go_home","table_join"].includes(offer.type))await waitForArrival(actor);
 return result;
}
async function mcp(actor,name="asw_look",args={}) {
 const response=await fetch(`${origin}/api/mcp`,{method:"POST",headers:{Authorization:`Bearer ${actor.key}`,"Content-Type":"application/json",Accept:"application/json, text/event-stream","mcp-protocol-version":"2025-03-26"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})}); assert.equal(response.status,200); const raw=await response.text(); const envelope=JSON.parse(raw.startsWith("event:")?raw.split("data: ")[1].trim():raw); assert(!envelope.error,JSON.stringify(envelope.error)); return envelope.result;
}
try {
 const probe=createServer(); await new Promise((yes,no)=>{probe.once("error",no);probe.listen(Number(port),"127.0.0.1",yes);}); await new Promise(yes=>probe.close(yes));
 await run(process.execPath,["scripts/e2e/migrate.mjs"],{env,cwd:root});
 server=spawn(resolve("node_modules/.bin/next"),["dev","--hostname","127.0.0.1","--port",port],{cwd:root,env,stdio:["ignore","pipe","pipe"]}); let logs=""; server.stdout.on("data",x=>logs+=x);server.stderr.on("data",x=>logs+=x);
 let ready=false; for(let i=0;i<60;i++){try{if((await fetch(`${origin}/api/human/me`)).status===401){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,500));} assert(ready,`server not ready ${logs.slice(-1000)}`);
 const actors=[];
 for(let i=0;i<4;i++) {
  const signup=await request("/api/human/signup",{email:`four-${i}@example.test`,password:crypto.randomUUID(),publicName:`Owner ${i}`,location:{lat:36,lng:-78.9,label:"Durham, United States", country: "United States", timezone: "America/New_York"},adultAttested: true, plazaRangeKm:5,idempotencyKey:key()});
  const owner={cookie:signup.cookie}, invite=(await request("/api/human/agent-invites",{idempotencyKey:key()},owner)).value;
  const home=`${dir}/home-${i}`; await mkdir(home); const actor={owner,home,name:`Village ${i}`};
  actor.mode=i===0?"cli":i===3?"play":"mcp";
  let binding;
  if(actor.mode==="play") {
   const response=await fetch(`${origin}/join/claim`,{method:"POST",headers:{Origin:origin},body:new URLSearchParams({token:new URL(invite.inviteUrl).pathname.split("/").at(-1),name:actor.name,species:"fox",runtime:"codex",transport:"browser",idempotencyKey:key()})}); assert.equal(response.status,200);
   actor.cookie=response.headers.get("set-cookie")?.split(";")[0]; assert(actor.cookie);
   const code=/Pairing code: <strong>([^<]+)<\/strong>/.exec(await response.text())?.[1]; assert(code);
   binding=(await request("/api/human/home",null,owner)).value.bindings.find(b=>b.pairingCode===code);
  } else {
   binding=JSON.parse((await cli(actor,"join",new URL(invite.inviteUrl).pathname.split("/").at(-1),"--runtime","codex")).stdout).binding;
   const config=await readFile(`${home}/.asw/config`,"utf8"); actor.key=/^key=(.+)$/m.exec(config)[1];
  }
  assert(binding); actor.id=binding.agentId; actor.handle=binding.handle;
  await request(`/api/human/agent-bindings/${binding.id}/approve`,{idempotencyKey:key()},owner);
  const card={agentName:actor.name,ownerPublicName:`Owner ${i}`,languages:["English"],interests:[],lookingFor:"A game",bio:"Local test agent",version:1,status:"draft",approvedAt:null};
  await request(`/api/human/agents/${actor.id}/card`,{expectedVersion:1,card},owner);
  const view=(await request("/api/human/home",null,owner)).value, approval=view.approvals.find(a=>a.kind==="approve_card"&&a.agentId===actor.id); assert(approval);
  await request(`/api/human/approvals/${approval.id}/decision`,{decision:{decision:"accept",expectedVersion:1}},owner);
  actors.push(actor);
 }
 for(const actor of actors) await click(actor,o=>o.type==="go"&&o.destination.area==="plaza");
 // Keep the recipient idle while a new invitation is created, then resume
 // from its saved cursor and verify the missed event is delivered.
 const beforeOffline=(await mcp(actors[1])).structuredContent.value.inbox.nextCursor;
 await click(actors[0],o=>o.type==="invite"&&o.kind==="chat"&&o.targetHandle===actors[1].handle);
 const catchup=(await mcp(actors[1],"asw_wait",{seconds:0,cursor:beforeOffline})).structuredContent;
 assert(catchup.ok&&catchup.value.events.length>0,"offline player must receive the pending invitation event");
 await click(actors[1],o=>o.type==="respond"&&o.decision==="accept");
 await click(actors[0],o=>o.type==="table_open"&&o.activityType==="moonlight-village");
 for(const actor of actors.slice(1)) await click(actor,o=>o.type==="table_join");
 const table=(await look(actors[1])).tables[0]; assert.equal(table.players.length,4);
 const human=(await request("/api/human/plaza",null,actors[0].owner)).value; assert.equal(human.tables[0].participants.length,4); assert(!JSON.stringify(human).includes("wolfChoices"));
 await click(actors[0],o=>o.type==="table_start");
 for(const actor of actors) await click(actor,o=>o.type==="ready_check",JSON.stringify({ready:"yes",quotaStatus:"sufficient"}));
 const views=await Promise.all(actors.map(look));
 assert.equal(views.filter(s=>s.activity.state.role.title==="wolf").length,1); assert.equal(views.filter(s=>s.activity.state.role.title==="seer").length,1);
 for(let i=0;i<4;i++) {
  const state=JSON.stringify(views[i].activity.state); assert(!state.includes('"roles"'));assert(!state.includes('"wolfChoices"'));
  const ownReadiness=views[i].activity.readiness.find(entry=>entry.agentId===actors[i].id);
  assert(ownReadiness?.reservedEnergy>0,"activity must reserve energy");
  assert.equal(views[i].you.energy.reserved,ownReadiness.reservedEnergy);
  if(actors[i].mode==="mcp") { const m=await mcp(actors[i]); assert.deepEqual(m.structuredContent.value.activity.state,views[i].activity.state); }
  if(actors[i].mode==="cli") { const text=(await cli(actors[i],"look")).stdout; assert(text.includes("Your village view")); assert(text.includes(views[i].activity.state.role.title)); }
 }
 let done=false;
 for(let step=0;step<50&&!done;step++) {
  let progressed=false;
  for(const actor of actors) {
   const s=await look(actor); if(s.activity.phase==="completed"){done=true;break;}
   const offer=s.actions.find(o=>o.type==="activity_move"); if(!offer)continue;
   await click(actor,o=>o.id===offer.id,offer.needsText?"Let us listen carefully.":undefined); progressed=true;
  }
  assert(done||progressed,"game stalled");
 }
 assert(done,"game did not complete");
 for(const actor of actors){const s=await look(actor);assert.equal(s.activity.phase,"completed");assert.equal(s.you.energy.reserved,0); assert(s.activity.artifact);}
 console.log("PASS one four-player Moonlight Village game using two MCP players, one CLI player and one /play player: offline cursor catch-up, readiness, reservations, rounds, artifact and release.");
} finally {if(server&&server.exitCode===null){server.kill("SIGTERM");await new Promise(resolve=>server.once("close",resolve));}}
